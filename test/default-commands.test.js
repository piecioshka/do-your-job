const { test } = require("node:test");
const assert = require("node:assert/strict");
const { SUDO_PATTERN, validateCommand } = require("../src/helpers/commands.helper");
const { defaultCommands } = require("../src/helpers/default-commands.helper");

test("every default command is valid", () => {
  for (const cmd of defaultCommands()) assert.deepEqual(validateCommand(cmd), [], cmd.name);
});

test("default commands have unique names and fresh ids", () => {
  const first = defaultCommands();
  const second = defaultCommands();
  assert.equal(new Set(first.map((cmd) => cmd.name)).size, first.length);
  assert.notEqual(first[0].id, second[0].id);
});

test("default commands use Run as administrator instead of sudo", () => {
  for (const cmd of defaultCommands()) assert.equal(SUDO_PATTERN.test(cmd.script), false, cmd.name);
});

test("default commands are plain English without emoji", () => {
  for (const cmd of defaultCommands()) {
    assert.doesNotMatch(`${cmd.name}\n${cmd.script}`, /\p{Extended_Pictographic}/u, cmd.name);
  }
});
