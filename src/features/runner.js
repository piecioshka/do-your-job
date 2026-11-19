const { EventEmitter } = require("node:events");
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { capOutput } = require("../helpers/history.helper");
const { invocation, scriptExtension } = require("../helpers/runtimes.helper");
const { adminWrapper, adminKill, osascriptArgs, isAdminCancel } = require("../helpers/admin.helper");

const KILL_AFTER_MS = 3000;
const PID_POLL_MS = 50;
const PID_WAIT_MS = 2000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function defaultSpawnAdmin(args) {
  return spawn("/usr/bin/osascript", args);
}

function readText(file) {
  try {
    return fs.readFileSync(file);
  } catch {
    return Buffer.alloc(0);
  }
}

function removeFiles(files) {
  for (const file of files) fs.rmSync(file, { force: true });
}

function waitForClose(child) {
  return new Promise((resolve) => {
    child.once("close", resolve);
    child.once("error", resolve);
  });
}

class Runner extends EventEmitter {
  constructor({ tempDir, getEnv, spawnAdmin = defaultSpawnAdmin }) {
    super();
    this.tempDir = tempDir;
    this.getEnv = getEnv;
    this.spawnAdmin = spawnAdmin;
    this.entries = new Map();
    fs.mkdirSync(tempDir, { recursive: true });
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
    const scriptFile = path.join(this.tempDir, runId + scriptExtension(cmd.runtime));
    const files = [scriptFile];

    const end = (outcome) => {
      removeFiles(files);
      this.entries.delete(cmd.id);
      let result = null;
      if (outcome) {
        const { status, exitCode, stdout, stderr } = outcome;
        const run = {
          id: runId,
          commandId: cmd.id,
          commandName: cmd.name,
          startedAt,
          durationMs: Date.now() - startTime,
          status,
          exitCode,
        };
        result = { run, stdout: capOutput(stdout), stderr: capOutput(stderr) };
      }
      finish();
      if (result) this.safeEmit("finished", result);
      this.safeEmit("change");
      return result;
    };

    let outcome;
    try {
      fs.writeFileSync(scriptFile, cmd.script, { mode: 0o600 });
      const env = await this.getEnv();
      if (entry.stopRequested) {
        outcome = { status: "stopped", exitCode: null, stdout: Buffer.alloc(0), stderr: Buffer.alloc(0) };
      } else {
        const { command, args } = invocation(cmd, scriptFile);
        outcome = entry.admin
          ? await this.runAdmin(entry, { command, args, env, runId, files, scriptFile })
          : await this.runNormal(entry, { command, args, env });
      }
    } catch (error) {
      outcome = {
        status: "failed",
        exitCode: null,
        stdout: Buffer.alloc(0),
        stderr: Buffer.from(String(error.message)),
      };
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

  runNormal(entry, { command, args, env }) {
    return new Promise((resolve) => {
      const out = [];
      const err = [];
      let killTimer = null;
      let settled = false;
      const child = spawn(command, args, { cwd: os.homedir(), env, detached: true });
      entry.child = child;
      child.stdout.on("data", (chunk) => out.push(chunk));
      child.stderr.on("data", (chunk) => err.push(chunk));
      const settle = (status, exitCode, extraErr) => {
        if (settled) return;
        settled = true;
        clearTimeout(killTimer);
        if (extraErr) err.push(Buffer.from(extraErr));
        resolve({ status, exitCode, stdout: Buffer.concat(out), stderr: Buffer.concat(err) });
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
      child.on("error", (error) => settle("failed", null, error.message));
      child.on("close", (code, signal) => {
        if (signal || entry.stopRequested) return settle("stopped", null);
        settle(code === 0 ? "done" : "failed", code);
      });
    });
  }

  async runAdmin(entry, { command, args, env, runId, files, scriptFile }) {
    const base = scriptFile.slice(0, scriptFile.length - path.extname(scriptFile).length);
    const stdoutFile = base + ".out";
    const stderrFile = base + ".err";
    const pidFile = base + ".pid";
    const codeFile = base + ".code";
    files.push(stdoutFile, stderrFile, pidFile, codeFile);
    entry.pidFile = pidFile;
    const shellCommand = adminWrapper({ command, args, path: env.PATH, stdoutFile, stderrFile, pidFile, codeFile });
    const child = this.spawnAdmin(osascriptArgs(shellCommand), shellCommand);
    entry.child = child;
    const osaErr = [];
    child.stderr?.on("data", (chunk) => osaErr.push(chunk));
    const code = await waitForClose(child);
    const osaStderr = Buffer.concat(osaErr).toString("utf8");
    if (isAdminCancel(code, osaStderr)) return null;
    if (entry.dialogKilled && !fs.existsSync(codeFile)) return null;

    const codeText = readText(codeFile).toString("utf8").trim();
    const exitCode = codeText === "" ? (typeof code === "number" ? code : null) : Number(codeText);
    const stdout = readText(stdoutFile);
    let stderr = readText(stderrFile);
    if (codeText === "" && osaStderr) stderr = Buffer.concat([stderr, Buffer.from(osaStderr)]);
    if (entry.stopRequested && (exitCode === 143 || exitCode === 137)) {
      return { status: "stopped", exitCode: null, stdout, stderr };
    }
    return { status: exitCode === 0 ? "done" : "failed", exitCode, stdout, stderr };
  }

  async readPid(entry) {
    const deadline = Date.now() + PID_WAIT_MS;
    for (;;) {
      const text = entry.pidFile ? readText(entry.pidFile).toString("utf8").trim() : "";
      if (/^\d+$/.test(text)) return Number(text);
      if (Date.now() >= deadline) return null;
      await sleep(PID_POLL_MS);
    }
  }

  async killAdmin(pids) {
    const shellCommand = adminKill(pids);
    const child = this.spawnAdmin(osascriptArgs(shellCommand), shellCommand);
    const err = [];
    child.stderr?.on("data", (chunk) => err.push(chunk));
    const code = await waitForClose(child);
    return isAdminCancel(code, Buffer.concat(err).toString("utf8"));
  }

  dismissAdminDialog(entry) {
    entry.dialogKilled = true;
    entry.child?.kill();
  }

  async stop(commandId) {
    const entry = this.entries.get(commandId);
    if (!entry) return;
    entry.stopRequested = true;
    if (!entry.admin) {
      entry.terminate?.();
      return entry.done;
    }
    const pid = await this.readPid(entry);
    if (pid === null) return this.dismissAdminDialog(entry);
    if (await this.killAdmin([pid])) {
      entry.stopRequested = false;
      return;
    }
    return entry.done;
  }

  async stopAll() {
    const entries = [...this.entries.values()];
    if (entries.length === 0) return true;
    const admins = entries.filter((entry) => entry.admin);
    for (const entry of entries) {
      entry.stopRequested = true;
      if (!entry.admin) entry.terminate?.();
    }
    const found = await Promise.all(admins.map(async (entry) => [entry, await this.readPid(entry)]));
    for (const [entry, pid] of found) if (pid === null) this.dismissAdminDialog(entry);
    const pids = found.map(([, pid]) => pid).filter((pid) => pid !== null);
    if (pids.length > 0 && (await this.killAdmin(pids))) {
      for (const entry of admins) entry.stopRequested = false;
      await Promise.all(entries.filter((entry) => !entry.admin).map((entry) => entry.done));
      return false;
    }
    await Promise.all(entries.map((entry) => entry.done));
    return true;
  }
}

module.exports = { Runner };
