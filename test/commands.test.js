const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  RUNTIMES,
  SUDO_HINT,
  SUDO_PATTERN,
  duplicateCommand,
  normalizeCommand,
  reorderCommands,
  validateCommand,
} = require("../src/helpers/commands.helper");
const { makeCommand } = require("./helpers/fixtures");

const valid = makeCommand();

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

test("every runtime highlight names a grammar in the vendored Prism bundle", () => {
  const { prismjs } = require("../src/renderer/vendor/VERSIONS.json");
  for (const runtime of RUNTIMES) {
    if (runtime.highlight !== null) assert.ok(prismjs.languages.includes(runtime.highlight), runtime.id);
  }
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

// The renderer shows the hint when the pattern matches and Run as administrator is off.
test("SUDO_PATTERN detects sudo as a command, not inside a word", () => {
  assert.equal(SUDO_PATTERN.test("sudo pmset -a disablesleep 1"), true);
  assert.equal(SUDO_PATTERN.test("echo pseudo"), false);
  assert.equal(SUDO_PATTERN.test("ls\n  sudo rm x"), true);
});

test("SUDO_HINT text", () => {
  assert.equal(SUDO_HINT, "sudo needs a terminal. Turn on Run as administrator and drop sudo.");
});

const cmd = (id, name) => makeCommand({ id, name, script: "pmset -g", runAsAdmin: true });

test("duplicateCommand inserts a copy right after the original", () => {
  const list = [cmd("a", "Sleep off"), cmd("b", "Other")];
  const result = duplicateCommand(list, "a");
  assert.deepEqual(
    result.list.map((item) => item.name),
    ["Sleep off", "Sleep off (copy)", "Other"],
  );
  assert.equal(result.list[1], result.copy);
  assert.notEqual(result.copy.id, "a");
  assert.equal(result.copy.script, "pmset -g");
  assert.equal(result.copy.runAsAdmin, true);
  assert.equal(list.length, 2);
});

test("duplicateCommand numbers further copies", () => {
  const list = [cmd("a", "X"), cmd("b", "X (copy)")];
  assert.equal(duplicateCommand(list, "a").copy.name, "X (copy 2)");
  const more = [...list, cmd("c", "X (copy 2)")];
  assert.equal(duplicateCommand(more, "a").copy.name, "X (copy 3)");
});

test("duplicateCommand returns null for an unknown id", () => {
  assert.equal(duplicateCommand([cmd("a", "X")], "nope"), null);
});

const ids = (list) => list.map((item) => item.id);

test("reorderCommands follows the given ids", () => {
  const list = [cmd("a", "A"), cmd("b", "B"), cmd("c", "C")];
  const result = reorderCommands(list, ["c", "a", "b"]);
  assert.deepEqual(ids(result), ["c", "a", "b"]);
  assert.equal(result[0], list[2]);
  assert.deepEqual(ids(list), ["a", "b", "c"]);
});

test("reorderCommands drops duplicates and unknown ids", () => {
  const list = [cmd("a", "A"), cmd("b", "B")];
  assert.deepEqual(ids(reorderCommands(list, ["b", "x", "b", "a", "a"])), ["b", "a"]);
});

test("reorderCommands keeps unlisted commands in their old order at the end", () => {
  const list = [cmd("a", "A"), cmd("b", "B"), cmd("c", "C"), cmd("d", "D")];
  assert.deepEqual(ids(reorderCommands(list, ["c"])), ["c", "a", "b", "d"]);
  assert.deepEqual(ids(reorderCommands(list, [])), ["a", "b", "c", "d"]);
  assert.deepEqual(ids(reorderCommands(list, "not a list")), ["a", "b", "c", "d"]);
});
