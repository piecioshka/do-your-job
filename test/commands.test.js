const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  RUNTIMES,
  SUDO_HINT,
  normalizeCommand,
  validateCommand,
  needsSudoHint,
} = require("../src/helpers/commands.helper");

const valid = { id: "1", name: "x", runtime: "bash", interpreter: "", script: "ls", runAsAdmin: false };

test("RUNTIMES lists ids and labels in order", () => {
  assert.deepEqual(
    RUNTIMES.map((r) => r.id),
    ["bash", "zsh", "sh", "fish", "applescript", "jxa", "python3", "node", "custom"],
  );
  assert.deepEqual(
    RUNTIMES.map((r) => r.label),
    ["bash", "zsh", "sh", "fish", "AppleScript", "JavaScript for Automation", "python3", "node", "Custom interpreter"],
  );
});

test("validateCommand accepts a valid command", () => {
  assert.deepEqual(validateCommand(valid), []);
});

test("validateCommand reports single problems", () => {
  assert.deepEqual(validateCommand({ ...valid, name: "  " }), ["Name is required"]);
  assert.deepEqual(validateCommand({ ...valid, runtime: "ruby" }), ["Unknown runtime"]);
  assert.deepEqual(validateCommand({ ...valid, runtime: "custom", interpreter: "bin/x" }), [
    "Interpreter must be an absolute path",
  ]);
  assert.deepEqual(validateCommand({ ...valid, script: "" }), ["Script is required"]);
});

test("validateCommand accepts custom with absolute interpreter", () => {
  assert.deepEqual(validateCommand({ ...valid, runtime: "custom", interpreter: "/usr/bin/ruby" }), []);
});

test("validateCommand reports several problems in order", () => {
  assert.deepEqual(validateCommand({ ...valid, name: "", script: "" }), ["Name is required", "Script is required"]);
});

test("normalizeCommand fills defaults and trims the name", () => {
  const cmd = normalizeCommand({ name: " Flush DNS " });
  assert.equal(cmd.name, "Flush DNS");
  assert.equal(cmd.runtime, "bash");
  assert.equal(cmd.runAsAdmin, false);
  assert.equal(cmd.interpreter, "");
  assert.equal(cmd.script, "");
  assert.equal(typeof cmd.id, "string");
  assert.ok(cmd.id.length > 0);
});

test("normalizeCommand keeps a given id", () => {
  assert.equal(normalizeCommand({ id: "abc", name: "x" }).id, "abc");
});

test("needsSudoHint detects sudo only without admin", () => {
  assert.equal(needsSudoHint("sudo pmset -a disablesleep 1", false), true);
  assert.equal(needsSudoHint("sudo pmset -a disablesleep 1", true), false);
  assert.equal(needsSudoHint("echo pseudo", false), false);
  assert.equal(needsSudoHint("ls\n  sudo rm x", false), true);
});

test("SUDO_HINT text", () => {
  assert.equal(SUDO_HINT, "sudo needs a terminal. Turn on Run as administrator and drop sudo.");
});
