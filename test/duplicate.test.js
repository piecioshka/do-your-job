const { test } = require("node:test");
const assert = require("node:assert/strict");
const { duplicateCommand } = require("../src/helpers/commands.helper");

const cmd = (id, name) => ({ id, name, runtime: "bash", interpreter: "", script: "pmset -g", runAsAdmin: true });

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
