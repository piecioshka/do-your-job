const { EventEmitter } = require("node:events");
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { MAX_OUTPUT_BYTES, capOutput } = require("../helpers/history.helper");
const { invocation, scriptExtension } = require("../helpers/runtimes.helper");
const {
  ADMIN_BASE_DIR,
  adminRunDir,
  adminWrapper,
  adminKill,
  osascriptArgs,
  isAdminCancel,
} = require("../helpers/admin.helper");

const KILL_AFTER_MS = 3000;
const PID_POLL_MS = 50;
const PID_WAIT_MS = 2000;
// One byte over the cap, so capOutput still knows the output was cut.
const OUTPUT_LIMIT = MAX_OUTPUT_BYTES + 1;
const SMALL_FILE_LIMIT = 64;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const empty = () => Buffer.alloc(0);

/** Collects at most `limit` bytes of a stream and drops the rest. */
function boundedCollector(limit = OUTPUT_LIMIT) {
  const chunks = [];
  let size = 0;
  return {
    push(chunk) {
      if (size >= limit) return;
      const part = chunk.length > limit - size ? Buffer.from(chunk.subarray(0, limit - size)) : chunk;
      chunks.push(part);
      size += part.length;
    },
    buffer: () => Buffer.concat(chunks),
  };
}

// No symlinks and no blocking open (a planted FIFO would freeze the main thread).
const SAFE_OPEN = fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK;

/**
 * Reads at most `limit` bytes of a regular file (owned by `ownerUid` when given); anything else,
 * including a missing file, reads as empty. The checks run on the open descriptor, not the path.
 */
function readHead(file, limit = OUTPUT_LIMIT, { ownerUid } = {}) {
  let fd;
  try {
    fd = fs.openSync(file, SAFE_OPEN);
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || (ownerUid !== undefined && stat.uid !== ownerUid)) return empty();
    const buffer = Buffer.alloc(limit);
    let size = 0;
    while (size < limit) {
      const read = fs.readSync(fd, buffer, size, limit - size, null);
      if (read === 0) break;
      size += read;
    }
    return buffer.subarray(0, size);
  } catch {
    return empty();
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

/** True for a real directory (not a symlink) owned by `uid`. */
function isDirOwnedBy(dir, uid) {
  try {
    const stat = fs.lstatSync(dir);
    return stat.isDirectory() && stat.uid === uid;
  } catch {
    return false;
  }
}

/** Removes what earlier sessions left behind (a crash between writing and deleting a script). */
function removeLeftovers(dir, startedAt) {
  for (const name of fs.readdirSync(dir)) {
    const file = path.join(dir, name);
    try {
      if (fs.lstatSync(file).mtimeMs < startedAt) fs.rmSync(file, { recursive: true, force: true });
    } catch (error) {
      console.error("Could not remove a leftover run file:", error);
    }
  }
}

function waitForClose(child) {
  return new Promise((resolve) => {
    child.once("close", resolve);
    child.once("error", resolve);
  });
}

class Runner extends EventEmitter {
  /**
   * `adminBaseDir` and `adminOwnerUid` (who owns a per-run admin dir while it runs: root) are test seams.
   * `startedAt` is the app start; temp files older than it are leftovers.
   */
  constructor({
    tempDir,
    getEnv,
    spawnAdmin = (args) => spawn("/usr/bin/osascript", args),
    adminBaseDir = ADMIN_BASE_DIR,
    adminOwnerUid = 0,
    uid = os.userInfo().uid,
    startedAt = Date.now() - process.uptime() * 1000,
  }) {
    super();
    this.tempDir = tempDir;
    this.getEnv = getEnv;
    this.spawnAdmin = spawnAdmin;
    this.adminBaseDir = adminBaseDir;
    this.adminOwnerUid = adminOwnerUid;
    this.uid = uid;
    this.entries = new Map();
    fs.mkdirSync(tempDir, { recursive: true });
    removeLeftovers(tempDir, startedAt);
  }

  isRunning(commandId) {
    return this.entries.has(commandId);
  }

  running() {
    return [...this.entries.keys()];
  }

  async run(cmd) {
    if (this.entries.has(cmd.id)) return null;
    const entry = { cmd, admin: Boolean(cmd.runAsAdmin), stopRequested: false, child: null, pidFile: null };
    let finish;
    entry.done = new Promise((resolve) => (finish = resolve));
    this.entries.set(cmd.id, entry);
    this.safeEmit("change");

    const runId = crypto.randomUUID();
    const startedAt = new Date().toISOString();
    const startTime = Date.now();
    const cleanups = [];

    const end = (outcome) => {
      let result = null;
      try {
        for (const cleanup of cleanups) cleanup();
        if (outcome) {
          const { status, exitCode, signal = null, stdout, stderr } = outcome;
          const run = {
            id: runId,
            commandId: cmd.id,
            commandName: cmd.name,
            runtime: cmd.runtime,
            interpreter: cmd.interpreter || "",
            runAsAdmin: entry.admin,
            startedAt,
            durationMs: Date.now() - startTime,
            status,
            exitCode,
            signal,
          };
          // The script as it was at start, so later edits of the command do not rewrite the past.
          result = { run, script: cmd.script, stdout: capOutput(stdout), stderr: capOutput(stderr) };
        }
      } catch (error) {
        console.error("Could not finish the run:", error);
      } finally {
        this.entries.delete(cmd.id);
        finish();
      }
      if (result) this.safeEmit("finished", result);
      this.safeEmit("change");
      return result;
    };

    let outcome;
    try {
      const env = await this.getEnv();
      if (entry.stopRequested) {
        outcome = { status: "stopped", exitCode: null, stdout: empty(), stderr: empty() };
      } else if (entry.admin) {
        outcome = await this.runAdmin(entry, { cmd, env, runId, cleanups });
      } else {
        outcome = await this.runNormal(entry, { cmd, env, runId, cleanups });
      }
    } catch (error) {
      outcome = { status: "failed", exitCode: null, stdout: empty(), stderr: Buffer.from(String(error.message)) };
    }
    return end(outcome);
  }

  /** A failing listener must never break the run bookkeeping. */
  safeEmit(event, payload) {
    try {
      this.emit(event, payload);
    } catch (error) {
      console.error(`Runner "${event}" listener failed:`, error);
    }
  }

  runNormal(entry, { cmd, env, runId, cleanups }) {
    const scriptFile = path.join(this.tempDir, runId + scriptExtension(cmd.runtime));
    cleanups.push(() => fs.rmSync(scriptFile, { force: true }));
    fs.writeFileSync(scriptFile, cmd.script, { mode: 0o600 });
    const { command, args } = invocation(cmd, scriptFile);
    return new Promise((resolve) => {
      const out = boundedCollector();
      const err = boundedCollector();
      let killTimer = null;
      let settled = false;
      const child = spawn(command, args, {
        cwd: os.homedir(),
        env,
        detached: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
      entry.child = child;
      child.stdout.on("data", (chunk) => out.push(chunk));
      child.stderr.on("data", (chunk) => err.push(chunk));
      const settle = (status, exitCode, { signal = null, extraErr } = {}) => {
        if (settled) return;
        settled = true;
        clearTimeout(killTimer);
        if (extraErr) err.push(Buffer.from(extraErr));
        resolve({ status, exitCode, signal, stdout: out.buffer(), stderr: err.buffer() });
      };
      entry.terminate = () => {
        if (settled || child.pid === undefined) return;
        try {
          process.kill(-child.pid, "SIGTERM");
        } catch {
          return;
        }
        killTimer = setTimeout(() => {
          try {
            process.kill(-child.pid, "SIGKILL");
          } catch {
            // already gone
          }
        }, KILL_AFTER_MS);
      };
      child.on("error", (error) => settle("failed", null, { extraErr: error.message }));
      child.on("close", (code, signal) => {
        if (entry.stopRequested) return settle("stopped", null);
        if (signal) return settle("failed", null, { signal });
        settle(code === 0 ? "done" : "failed", code);
      });
    });
  }

  /**
   * Root creates its own dir under `adminBaseDir`, writes the script, output, pid and exit code there and
   * hands the dir to the user at the end. A cancelled password dialog creates nothing.
   */
  async runAdmin(entry, { cmd, env, runId, cleanups }) {
    const dir = adminRunDir(runId, this.adminBaseDir);
    const scriptFile = path.join(dir, "script" + scriptExtension(cmd.runtime));
    const { command, args } = invocation(cmd, scriptFile);
    entry.pidFile = path.join(dir, "pid");
    entry.adminDir = dir;
    cleanups.push(() => {
      if (isDirOwnedBy(dir, this.uid)) fs.rmSync(dir, { recursive: true, force: true });
    });
    const shellCommand = adminWrapper({
      dir,
      scriptFile,
      script: cmd.script,
      command,
      args,
      path: env.PATH,
      uid: this.uid,
    });
    const child = this.spawnAdmin(osascriptArgs(shellCommand), shellCommand);
    entry.child = child;
    const osaErr = boundedCollector();
    child.stderr?.on("data", (chunk) => osaErr.push(chunk));
    const code = await waitForClose(child);
    const osaStderr = osaErr.buffer().toString("utf8");
    if (isAdminCancel(code, osaStderr)) return null;

    // After a finished run the dir belongs to the user; anything else is not ours to read.
    const own = isDirOwnedBy(dir, this.uid);
    const read = (name, limit) => (own ? readHead(path.join(dir, name), limit) : empty());
    const codeText = read("code", SMALL_FILE_LIMIT).toString("utf8").trim();
    if (entry.dialogKilled && codeText === "") return null;
    const exitCode = /^\d+$/.test(codeText) ? Number(codeText) : typeof code === "number" ? code : null;
    const stdout = read("out");
    let stderr = read("err");
    if (codeText === "" && osaStderr) stderr = Buffer.concat([stderr, Buffer.from(osaStderr)]);
    if (entry.stopRequested && (exitCode === 143 || exitCode === 137)) {
      return { status: "stopped", exitCode: null, stdout, stderr };
    }
    return { status: exitCode === 0 ? "done" : "failed", exitCode, stdout, stderr };
  }

  /** The pid of a running admin job, trusted only from a dir and file owned by root (who created them). */
  async readPid(entry) {
    const deadline = Date.now() + PID_WAIT_MS;
    for (;;) {
      const trusted = entry.pidFile && isDirOwnedBy(entry.adminDir, this.adminOwnerUid);
      const owner = { ownerUid: this.adminOwnerUid };
      const text = trusted ? readHead(entry.pidFile, SMALL_FILE_LIMIT, owner).toString("utf8").trim() : "";
      if (/^\d+$/.test(text) && Number(text) > 1) return Number(text);
      if (Date.now() >= deadline) return null;
      await sleep(PID_POLL_MS);
    }
  }

  /** True when the privileged kill ran; a cancelled dialog or any other failure is false. */
  async killAdmin(pids) {
    const shellCommand = adminKill(pids);
    const child = this.spawnAdmin(osascriptArgs(shellCommand), shellCommand);
    child.stderr?.resume();
    const code = await waitForClose(child);
    return code === 0;
  }

  dismissAdminDialog(entry) {
    entry.dialogKilled = true;
    entry.child?.kill();
  }

  /** Stops one run; false when the admin kill was cancelled or failed (the command keeps running). */
  async stop(commandId) {
    const entry = this.entries.get(commandId);
    return entry ? this.stopEntries([entry]) : true;
  }

  /** Stops every run (one password dialog for all admin runs); false when the admin kill did not happen. */
  async stopAll() {
    return this.stopEntries([...this.entries.values()]);
  }

  /**
   * The one stop routine: normal runs get SIGTERM, admin runs share one privileged kill of the pids read
   * from their dirs, and an admin run without a pid (its password dialog is still open) has its dialog
   * dismissed. When the privileged kill fails, those admin runs keep running and the result is false.
   */
  async stopEntries(entries) {
    if (entries.length === 0) return true;
    const admins = entries.filter((entry) => entry.admin);
    for (const entry of entries) {
      entry.stopRequested = true;
      if (!entry.admin) entry.terminate?.();
    }
    const found = await Promise.all(admins.map(async (entry) => [entry, await this.readPid(entry)]));
    for (const [entry, pid] of found) if (pid === null) this.dismissAdminDialog(entry);
    const pids = found.map(([, pid]) => pid).filter((pid) => pid !== null);
    if (pids.length > 0 && !(await this.killAdmin(pids))) {
      for (const [entry, pid] of found) if (pid !== null) entry.stopRequested = false;
      await Promise.all(entries.filter((entry) => !entry.admin).map((entry) => entry.done));
      return false;
    }
    await Promise.all(entries.map((entry) => entry.done));
    return true;
  }
}

module.exports = { Runner };
