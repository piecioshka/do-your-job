const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const {
  ADMIN_BASE_DIR,
  shellQuote,
  appleScriptString,
  adminRunDir,
  adminWrapper,
  adminKill,
  osascriptArgs,
  isAdminCancel,
} = require("../src/helpers/admin.helper");

const ROOT = path.join(__dirname, "..", "tmp", "test-admin-root");
const RUN_ID = "0b8a1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d";
const UID = process.getuid();

test("shellQuote", () => {
  assert.equal(shellQuote("it's"), "'it'\\''s'");
  const x = "a b'c\"d\\e$f";
  const out = execFileSync("/bin/sh", ["-c", "printf %s " + shellQuote(x)], { encoding: "utf8" });
  assert.equal(out, x);
});

test("appleScriptString", () => {
  assert.equal(appleScriptString('a"b\\c'), '"a\\"b\\\\c"');
});

test("osascriptArgs", () => {
  const args = osascriptArgs("echo 1");
  assert.equal(args[0], "-e");
  assert.equal(args[1], 'do shell script "echo 1" with administrator privileges');
  assert.deepEqual(osascriptArgs("echo 1", { admin: false }), ["-e", 'do shell script "echo 1"']);
});

test("adminKill", () => {
  assert.equal(
    adminKill([2, 3]),
    "kill -TERM -- -2 -3 2>/dev/null; /bin/sleep 3; kill -KILL -- -2 -3 2>/dev/null; true",
  );
  assert.equal(adminKill([]), "true");
  assert.equal(
    adminKill(["x", "6", 5]),
    "kill -TERM -- -5 2>/dev/null; /bin/sleep 3; kill -KILL -- -5 2>/dev/null; true",
  );
});

test("adminKill targets only integers above 1", () => {
  assert.equal(
    adminKill([0, 1, -5, "x", 4242, 1.5, "7; rm -rf /"]),
    "kill -TERM -- -4242 2>/dev/null; /bin/sleep 3; kill -KILL -- -4242 2>/dev/null; true",
  );
  assert.equal(adminKill([0, 1, -5]), "true");
});

test("isAdminCancel", () => {
  assert.equal(isAdminCancel(1, "execution error: User canceled. (-128)"), true);
  assert.equal(isAdminCancel(1, "execution error: (3)"), false);
  assert.equal(isAdminCancel(0, ""), false);
});

test("adminRunDir lives in /private/var/tmp by default", () => {
  assert.equal(ADMIN_BASE_DIR, "/private/var/tmp");
  assert.equal(adminRunDir(RUN_ID), `/private/var/tmp/do-your-job-${RUN_ID}`);
  assert.equal(adminRunDir(RUN_ID, "/x y"), `/x y/do-your-job-${RUN_ID}`);
  assert.throws(() => adminRunDir("../etc"), TypeError);
});

test("adminWrapper rejects a uid that is not a non-negative integer", () => {
  const base = { dir: "/d", scriptFile: "/d/script.sh", script: "", command: "/bin/sh", args: [], path: "/bin" };
  assert.throws(() => adminWrapper({ ...base, uid: "501; rm -rf /" }), TypeError);
  assert.throws(() => adminWrapper({ ...base, uid: -1 }), TypeError);
  assert.throws(() => adminWrapper({ ...base, uid: 1.5 }), TypeError);
});

function wrapperFor(script, { pathValue = "/usr/bin:/bin", baseDir = ROOT } = {}) {
  const dir = adminRunDir(RUN_ID, baseDir);
  const scriptFile = path.join(dir, "script.sh");
  const cmd = adminWrapper({
    dir,
    scriptFile,
    script,
    command: "/bin/sh",
    args: [scriptFile],
    path: pathValue,
    uid: UID,
  });
  return { dir, cmd };
}

function withRoot(fn) {
  fs.rmSync(ROOT, { recursive: true, force: true });
  fs.mkdirSync(ROOT, { recursive: true });
  try {
    return fn();
  } finally {
    fs.rmSync(ROOT, { recursive: true, force: true });
  }
}

function runWrapper(script, options) {
  return withRoot(() => {
    const { dir, cmd } = wrapperFor(script, options);
    const res = spawnSync("/bin/sh", ["-c", cmd], { encoding: "utf8" });
    const read = (name) => fs.readFileSync(path.join(dir, name), "utf8");
    const mode = (name) => fs.statSync(path.join(dir, name)).mode & 0o777;
    return {
      status: res.status,
      out: read("out"),
      err: read("err"),
      pid: read("pid"),
      code: read("code"),
      script: fs.readFileSync(path.join(dir, "script.sh")),
      modes: { dir: mode("."), script: mode("script.sh"), out: mode("out"), pid: mode("pid") },
      owner: fs.statSync(dir).uid,
    };
  });
}

test("adminWrapper captures output, pid and exit code in its own dir", () => {
  const r = runWrapper("echo out\necho err >&2\nexit 3\n");
  assert.equal(r.out, "out\n");
  assert.equal(r.err, "err\n");
  assert.equal(r.code, "3\n");
  assert.match(r.pid, /^\d+\n$/);
  assert.deepEqual(r.modes, { dir: 0o755, script: 0o700, out: 0o600, pid: 0o644 });
  assert.equal(r.owner, UID);
});

test("adminWrapper passes a PATH containing a space", () => {
  const r = runWrapper('echo "$PATH"\n', { pathValue: "/my dir/bin:/usr/bin:/bin" });
  assert.equal(r.out, "/my dir/bin:/usr/bin:/bin\n");
});

test("adminWrapper delivers the script byte-identical (base64)", () => {
  const script = "echo 'single' \"double\" $HOME `date` \\ \n# zażółć 🚀\nprintf '%s' \"$(printf x)\"\n\n";
  const r = runWrapper(script);
  assert.deepEqual(r.script, Buffer.from(script, "utf8"));
  assert.equal(r.code, "0\n");
});

test("adminWrapper refuses to run when the dir already exists", () => {
  withRoot(() => {
    const marker = path.join(ROOT, "ran");
    const { dir, cmd } = wrapperFor(`touch ${shellQuote(marker)}\n`);
    fs.mkdirSync(dir);
    const res = spawnSync("/bin/sh", ["-c", cmd], { encoding: "utf8" });
    assert.equal(res.status, 90);
    assert.match(res.stderr, /already exists/);
    assert.equal(fs.existsSync(marker), false);
    assert.deepEqual(fs.readdirSync(dir), []);
  });
});

test("adminWrapper refuses a planted symlink", () => {
  withRoot(() => {
    const target = path.join(ROOT, "elsewhere");
    fs.mkdirSync(target);
    const { dir, cmd } = wrapperFor("echo hi\n");
    fs.symlinkSync(target, dir);
    const res = spawnSync("/bin/sh", ["-c", cmd], { encoding: "utf8" });
    assert.equal(res.status, 90);
    assert.deepEqual(fs.readdirSync(target), []);
  });
});

test("the AppleScript quoting chain survives real osascript", { skip: !fs.existsSync("/usr/bin/osascript") }, () => {
  const script = 'echo "q\'uo\\"te" $((1+2)) `echo bt`\necho zażółć >&2\nexit 5\n';
  withRoot(() => {
    const { dir, cmd } = wrapperFor(script, { pathValue: '/a "b"/bin:/usr/bin:/bin' });
    const res = spawnSync("/usr/bin/osascript", osascriptArgs(cmd, { admin: false }), { encoding: "utf8" });
    // The job's exit code lands in `code`; the wrapper itself ends with a successful chown.
    assert.equal(res.status, 0, res.stderr);
    assert.equal(fs.statSync(dir).uid, UID);
    const read = (name) => fs.readFileSync(path.join(dir, name), "utf8");
    assert.equal(read("out"), "q'uo\"te 3 bt\n");
    assert.equal(read("err"), "zażółć\n");
    assert.equal(read("code"), "5\n");
    assert.deepEqual(fs.readFileSync(path.join(dir, "script.sh")), Buffer.from(script, "utf8"));
  });
});

test("wrapper tools never resolve through the injected PATH", () => {
  withRoot(() => {
    const bin = path.join(ROOT, "evil bin");
    const marker = path.join(ROOT, "pwned");
    fs.mkdirSync(bin);
    for (const tool of ["chmod", "chown", "mkdir", "base64", "sleep", "cat", "printf", "echo"]) {
      fs.writeFileSync(path.join(bin, tool), `#!/bin/sh\necho ${tool} >> ${shellQuote(marker)}\n`, { mode: 0o755 });
    }
    const pathValue = `${bin}:/usr/bin:/bin`;
    const { dir, cmd } = wrapperFor('echo "$PATH"\n', { pathValue });
    const res = spawnSync("/bin/sh", ["-c", cmd], { encoding: "utf8", env: { ...process.env, PATH: pathValue } });
    assert.equal(res.status, 0, res.stderr);
    assert.equal(fs.existsSync(marker), false, fs.existsSync(marker) ? fs.readFileSync(marker, "utf8") : "");
    assert.equal(fs.readFileSync(path.join(dir, "out"), "utf8"), pathValue + "\n");
    assert.equal(fs.statSync(path.join(dir, "pid")).mode & 0o777, 0o644);
  });
});

test("adminKill uses absolute tool paths", () => {
  assert.match(adminKill([4242]), /\/bin\/sleep 3/);
});
