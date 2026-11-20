const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { Runner } = require("../src/features/runner");
const { makeCommand } = require("./helpers/fixtures");
const { tmpDirEach } = require("./helpers/tmp-dir");

const temp = tmpDirEach("runner");
// The fake admin runs as the user, so the per-run dir is owned by the user while it runs.
const adminRoot = tmpDirEach("admin-runner");

function cmd(id, script, extra = {}) {
  return makeCommand({ id, name: id, script, ...extra });
}

function makeRunner(options = {}) {
  return new Runner({
    tempDir: temp(),
    adminBaseDir: adminRoot(),
    adminOwnerUid: process.getuid(),
    getEnv: async () => ({ ...process.env }),
    ...options,
  });
}

const spawnShell = (args, shellCommand) => spawn("/bin/sh", ["-c", shellCommand]);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function pgrep(pattern) {
  return spawnSync("pgrep", ["-f", pattern], { encoding: "utf8" }).stdout.trim();
}

function adminPidFiles() {
  return fs
    .readdirSync(adminRoot())
    .map((name) => path.join(adminRoot(), name, "pid"))
    .filter((file) => fs.existsSync(file));
}

test("runs a successful command and cleans the temp dir", async () => {
  const runner = makeRunner();
  const result = await runner.run(cmd("a", "echo hello"));
  assert.equal(result.run.status, "done");
  assert.equal(result.run.exitCode, 0);
  assert.equal(result.run.commandId, "a");
  assert.equal(result.stdout, "hello\n");
  assert.deepEqual(fs.readdirSync(temp()), []);
});

test("keeps the script, runtime and admin flag of each run", async () => {
  const runner = makeRunner();
  const result = await runner.run(cmd("a", "echo snapshot"));
  assert.equal(result.script, "echo snapshot");
  assert.equal(result.run.runtime, "bash");
  assert.equal(result.run.runAsAdmin, false);
});

test("reports a failing command with stderr", async () => {
  const runner = makeRunner();
  const result = await runner.run(cmd("a", "echo oops >&2; exit 4"));
  assert.equal(result.run.status, "failed");
  assert.equal(result.run.exitCode, 4);
  assert.equal(result.stderr, "oops\n");
});

test("stop ends a running command", async () => {
  const runner = makeRunner();
  const started = Date.now();
  const promise = runner.run(cmd("a", "sleep 30"));
  await wait(200);
  await runner.stop("a");
  const result = await promise;
  assert.equal(result.run.status, "stopped");
  assert.equal(result.run.exitCode, null);
  assert.ok(Date.now() - started < 4000);
});

test("stop kills the whole process group", async () => {
  const runner = makeRunner();
  const promise = runner.run(cmd("a", "sleep 31.5 & wait"));
  await wait(400);
  assert.notEqual(pgrep("sleep 31.5"), "");
  await runner.stop("a");
  await promise;
  await wait(100);
  assert.equal(pgrep("sleep 31.5"), "");
});

test("second run of the same command returns null while running", async () => {
  const runner = makeRunner();
  const first = runner.run(cmd("a", "sleep 0.5"));
  assert.equal(runner.isRunning("a"), true);
  assert.deepEqual(runner.running(), ["a"]);
  assert.equal(await runner.run(cmd("a", "echo again")), null);
  assert.equal(runner.isRunning("a"), true);
  await first;
  assert.equal(runner.isRunning("a"), false);
  assert.deepEqual(runner.running(), []);
});

test("emits change and finished events", async () => {
  const runner = makeRunner();
  const events = [];
  runner.on("change", () => events.push("change"));
  runner.on("finished", (result) => events.push("finished:" + result.run.status));
  await runner.run(cmd("a", "true"));
  assert.deepEqual(events, ["change", "finished:done", "change"]);
});

test("admin run collects output and exit code", async () => {
  const runner = makeRunner({ spawnAdmin: spawnShell });
  const result = await runner.run(cmd("a", "echo hi; exit 2", { runAsAdmin: true }));
  assert.equal(result.run.status, "failed");
  assert.equal(result.run.exitCode, 2);
  assert.equal(result.stdout, "hi\n");
  assert.deepEqual(fs.readdirSync(temp()), []);
  assert.deepEqual(fs.readdirSync(adminRoot()), []);
});

test("admin run never writes the script into the user temp dir", async () => {
  let seen = null;
  const runner = makeRunner({
    spawnAdmin: (args, shellCommand) => {
      seen = fs.readdirSync(temp());
      return spawnShell(args, shellCommand);
    },
  });
  const result = await runner.run(cmd("a", "echo 'it''s' \"$((6*7))\"", { runAsAdmin: true }));
  assert.deepEqual(seen, []);
  assert.equal(result.stdout, "its 42\n");
});

test("admin run fails without running the script when its dir already exists", async () => {
  const marker = path.join(adminRoot(), "ran");
  const runner = makeRunner({
    spawnAdmin: (args, shellCommand) => {
      const dir = shellCommand.match(/do-your-job-[0-9a-f-]{36}/)[0];
      fs.mkdirSync(path.join(adminRoot(), dir));
      return spawnShell(args, shellCommand);
    },
  });
  const result = await runner.run(cmd("a", `touch '${marker}'`, { runAsAdmin: true }));
  assert.equal(result.run.status, "failed");
  assert.equal(result.run.exitCode, 90);
  assert.match(result.stderr, /already exists, refusing to run/);
  assert.equal(fs.existsSync(marker), false);
});

test("long output is capped while it is collected", async () => {
  const runner = makeRunner();
  const result = await runner.run(cmd("a", "yes | head -c 3000000"));
  assert.equal(result.run.status, "done");
  assert.ok(result.stdout.endsWith("[output truncated]"));
  assert.ok(Math.abs(result.stdout.length - 1048576) < 100);
});

test("long admin output is capped when it is read", async () => {
  const runner = makeRunner({ spawnAdmin: spawnShell });
  const result = await runner.run(cmd("a", "yes | head -c 3000000", { runAsAdmin: true }));
  assert.ok(result.stdout.endsWith("[output truncated]"));
  assert.ok(Math.abs(result.stdout.length - 1048576) < 100);
});

test("a script reading stdin gets EOF", { timeout: 5000 }, async () => {
  const result = await makeRunner().run(cmd("a", "cat; echo after"));
  assert.equal(result.run.status, "done");
  assert.equal(result.stdout, "after\n");
});

test("a signal without Stop is a failed run with the signal name", async () => {
  const result = await makeRunner().run(cmd("a", "kill -USR1 $$"));
  assert.equal(result.run.status, "failed");
  assert.equal(result.run.exitCode, null);
  assert.equal(result.run.signal, "SIGUSR1");
});

test("a finished run has signal null", async () => {
  const result = await makeRunner().run(cmd("a", "exit 3"));
  assert.equal(result.run.signal, null);
});

test("a failing cleanup still ends the run", async () => {
  const runner = makeRunner();
  const originalRm = fs.rmSync;
  const originalError = console.error;
  console.error = () => {};
  fs.rmSync = () => {
    throw new Error("rm boom");
  };
  try {
    await runner.run(cmd("a", "true"));
  } finally {
    fs.rmSync = originalRm;
    console.error = originalError;
  }
  assert.equal(runner.isRunning("a"), false);
  assert.equal(await runner.stopAll(), true);
});

test("leftovers older than the app start are removed on startup", () => {
  fs.mkdirSync(temp(), { recursive: true });
  const old = path.join(temp(), "old.sh");
  const fresh = path.join(temp(), "fresh.sh");
  fs.writeFileSync(old, "x");
  fs.writeFileSync(fresh, "x");
  const past = new Date(Date.now() - 3600 * 1000);
  fs.utimesSync(old, past, past);
  makeRunner({ startedAt: Date.now() - 60 * 1000 });
  assert.deepEqual(fs.readdirSync(temp()), ["fresh.sh"]);
});

test("admin cancel resolves null without finished event", async () => {
  const runner = makeRunner({
    spawnAdmin: () => spawn("/bin/sh", ["-c", "echo 'execution error: User canceled. (-128)' >&2; exit 1"]),
  });
  let finished = 0;
  let changes = 0;
  runner.on("finished", () => finished++);
  runner.on("change", () => changes++);
  const result = await runner.run(cmd("a", "echo hi", { runAsAdmin: true }));
  assert.equal(result, null);
  assert.equal(finished, 0);
  assert.equal(changes, 2);
  assert.equal(runner.isRunning("a"), false);
  assert.deepEqual(fs.readdirSync(temp()), []);
});

test("admin stop ends the run", async () => {
  const runner = makeRunner({ spawnAdmin: spawnShell });
  const promise = runner.run(cmd("a", "exec sleep 31.6", { runAsAdmin: true }));
  await wait(500);
  await runner.stop("a");
  const result = await promise;
  assert.equal(result.run.status, "stopped");
  assert.equal(pgrep("sleep 31.6"), "");
});

test("stopAll stops normal and admin runs with one admin call", async () => {
  let adminCalls = 0;
  const runner = makeRunner({
    spawnAdmin: (args, shellCommand) => {
      adminCalls++;
      return spawnShell(args, shellCommand);
    },
  });
  const normal = runner.run(cmd("n", "sleep 31.7"));
  const admin1 = runner.run(cmd("a1", "exec sleep 31.8", { runAsAdmin: true }));
  const admin2 = runner.run(cmd("a2", "exec sleep 31.9", { runAsAdmin: true }));
  await wait(600);
  const before = adminCalls;
  await runner.stopAll();
  assert.equal(adminCalls - before, 1);
  const results = await Promise.all([normal, admin1, admin2]);
  assert.deepEqual(
    results.map((r) => r.run.status),
    ["stopped", "stopped", "stopped"],
  );
  assert.deepEqual(runner.running(), []);
});

test("stopAll with no runs resolves immediately", async () => {
  await makeRunner().stopAll();
});

test("stop on a command that is not running does nothing", async () => {
  await makeRunner().stop("nope");
});

test("admin stop kills the whole process group", async () => {
  const runner = makeRunner({ spawnAdmin: spawnShell });
  const plain = runner.run(cmd("a", "sleep 41.7", { runAsAdmin: true }));
  const bg = runner.run(cmd("b", "sleep 41.8 & wait", { runAsAdmin: true }));
  await wait(1200);
  assert.notEqual(pgrep("sleep 41.7"), "");
  await runner.stop("a");
  await runner.stop("b");
  assert.equal((await plain).run.status, "stopped");
  assert.equal((await bg).run.status, "stopped");
  await wait(100);
  assert.equal(pgrep("sleep 41.7"), "");
  assert.equal(pgrep("sleep 41.8"), "");
});

test("stopAll resolves false when the admin kill is cancelled", async () => {
  const cancelled = () => spawn("/bin/sh", ["-c", "echo 'User canceled. (-128)' >&2; exit 1"]);
  let calls = 0;
  const runner = makeRunner({
    spawnAdmin: (args, shellCommand) => (calls++ === 0 ? spawnShell(args, shellCommand) : cancelled()),
  });
  const admin = runner.run(cmd("a", "exec sleep 41.4", { runAsAdmin: true }));
  const normal = runner.run(cmd("n", "sleep 41.5"));
  await wait(600);
  assert.equal(await runner.stopAll(), false);
  assert.equal((await normal).run.status, "stopped");
  assert.equal(runner.isRunning("a"), true);
  // clean up the still-running admin command for real
  process.kill(Number(fs.readFileSync(adminPidFiles()[0], "utf8")), "SIGTERM");
  await admin;
});

test("stop and stopAll give up when the admin kill fails for another reason", async () => {
  const broken = () => spawn("/bin/sh", ["-c", "echo 'execution error: boom (1)' >&2; exit 1"]);
  let calls = 0;
  const runner = makeRunner({
    spawnAdmin: (args, shellCommand) => (calls++ === 0 ? spawnShell(args, shellCommand) : broken()),
  });
  const admin = runner.run(cmd("a", "exec sleep 41.3", { runAsAdmin: true }));
  await wait(600);
  assert.equal(await runner.stop("a"), false);
  assert.equal(await runner.stopAll(), false);
  assert.equal(runner.isRunning("a"), true);
  process.kill(Number(fs.readFileSync(adminPidFiles()[0], "utf8")), "SIGTERM");
  const result = await admin;
  assert.equal(result.run.status, "failed");
});

test("stopAll resolves true when an admin run never gets a pid", async () => {
  const runner = makeRunner({ spawnAdmin: () => spawn("/bin/sleep", ["41.6"]) });
  const admin = runner.run(cmd("a", "echo hi", { runAsAdmin: true }));
  await wait(100);
  assert.equal(await runner.stopAll(), true);
  assert.equal(await admin, null);
  assert.equal(runner.isRunning("a"), false);
});

test("a throwing finished listener does not break bookkeeping", async () => {
  const runner = makeRunner();
  const originalError = console.error;
  console.error = () => {};
  let finishedCount = 0;
  runner.on("finished", () => {
    finishedCount += 1;
    throw new Error("listener boom");
  });
  try {
    const result = await runner.run(cmd("a", "echo hi"));
    assert.equal(result.run.status, "done");
    assert.equal(finishedCount, 1);
    assert.equal(runner.isRunning("a"), false);
    assert.equal(await runner.stopAll(), true);
  } finally {
    console.error = originalError;
  }
});

test("a FIFO planted as an admin output file cannot hang the run", { timeout: 5000 }, async () => {
  const runner = makeRunner({
    spawnAdmin: (args, shellCommand) => {
      const dir = path.join(adminRoot(), shellCommand.match(/do-your-job-[0-9a-f-]{36}/)[0]);
      return spawn("/bin/sh", ["-c", `${shellCommand}; cd '${dir}' && rm out code && mkfifo out code`]);
    },
  });
  const result = await runner.run(cmd("a", "echo hi", { runAsAdmin: true }));
  assert.equal(result.stdout, "");
  assert.deepEqual(fs.readdirSync(adminRoot()), []);
});

test("a pid behind a symlink is not trusted", async () => {
  let pidTarget = null;
  const runner = makeRunner({
    spawnAdmin: (args, shellCommand) => {
      const dir = path.join(adminRoot(), shellCommand.match(/do-your-job-[0-9a-f-]{36}/)[0]);
      pidTarget = path.join(adminRoot(), "real-pid");
      fs.writeFileSync(pidTarget, "4242\n");
      fs.mkdirSync(dir);
      fs.symlinkSync(pidTarget, path.join(dir, "pid"));
      return spawn("/bin/sleep", ["41.2"]);
    },
  });
  const admin = runner.run(cmd("a", "echo hi", { runAsAdmin: true }));
  await wait(100);
  let kills = 0;
  runner.spawnAdmin = () => {
    kills++;
    return spawn("/usr/bin/true");
  };
  assert.equal(await runner.stopAll(), true);
  assert.equal(kills, 0);
  assert.equal(await admin, null);
});
