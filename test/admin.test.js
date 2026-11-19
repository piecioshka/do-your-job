const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const {
  shellQuote,
  appleScriptString,
  adminWrapper,
  adminKill,
  osascriptArgs,
  isAdminCancel,
} = require("../src/helpers/admin.helper");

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
});

test("adminKill", () => {
  assert.equal(adminKill([1, 2]), "kill -TERM -- -1 -2 2>/dev/null; sleep 3; kill -KILL -- -1 -2 2>/dev/null; true");
  assert.equal(adminKill([]), "true");
  assert.equal(adminKill(["x", 5]), "kill -TERM -- -5 2>/dev/null; sleep 3; kill -KILL -- -5 2>/dev/null; true");
});

test("isAdminCancel", () => {
  assert.equal(isAdminCancel(1, "execution error: User canceled. (-128)"), true);
  assert.equal(isAdminCancel(1, "execution error: (3)"), false);
  assert.equal(isAdminCancel(0, ""), false);
});

function runWrapper(scriptBody, pathValue) {
  const root = path.join(__dirname, "..", "tmp", "test-admin");
  fs.rmSync(root, { recursive: true, force: true });
  const dir = path.join(root, "my dir");
  fs.mkdirSync(dir, { recursive: true });
  try {
    const script = path.join(dir, "it's.sh");
    fs.writeFileSync(script, scriptBody);
    const files = {
      stdoutFile: path.join(dir, "o ut"),
      stderrFile: path.join(dir, "e'rr"),
      pidFile: path.join(dir, "pid"),
      codeFile: path.join(dir, "code"),
    };
    const cmd = adminWrapper({ command: "/bin/sh", args: [script], path: pathValue, ...files });
    execFileSync("/bin/sh", ["-c", cmd]);
    const read = (f) => fs.readFileSync(f, "utf8");
    return {
      out: read(files.stdoutFile),
      err: read(files.stderrFile),
      pid: read(files.pidFile),
      code: read(files.codeFile),
    };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test("adminWrapper captures output, pid and exit code", () => {
  const r = runWrapper("echo out\necho err >&2\nexit 3\n", "/usr/bin:/bin");
  assert.equal(r.out, "out\n");
  assert.equal(r.err, "err\n");
  assert.equal(r.code, "3\n");
  assert.match(r.pid, /^\d+\n$/);
});

test("adminWrapper passes a PATH containing a space", () => {
  const r = runWrapper('echo "$PATH"\n', "/my dir/bin:/usr/bin:/bin");
  assert.equal(r.out, "/my dir/bin:/usr/bin:/bin\n");
});
