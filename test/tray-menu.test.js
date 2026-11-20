const test = require("node:test");
const assert = require("node:assert/strict");
const { trayMenuItems } = require("../src/helpers/tray-menu.helper");

const labels = (items) => items.map((item) => item.label ?? item.role ?? item.type);

test("empty list shows a disabled placeholder", () => {
  const items = trayMenuItems({ commands: [], running: [] });
  assert.deepEqual(labels(items), [
    "No commands yet",
    "separator",
    "Manage commands…",
    "History…",
    "Settings…",
    "separator",
    "about",
    "quit",
  ]);
  assert.deepEqual(items[0], { type: "command", id: null, label: "No commands yet", enabled: false });
});

test("a running command is disabled and gets a stop item", () => {
  const commands = [
    { id: "a", name: "Disable sleep" },
    { id: "b", name: "Flush DNS" },
  ];
  const items = trayMenuItems({ commands, running: ["b"] });
  assert.deepEqual(labels(items), [
    "Disable sleep",
    "Flush DNS (running…)",
    "separator",
    'Stop "Flush DNS"',
    "separator",
    "Manage commands…",
    "History…",
    "Settings…",
    "separator",
    "about",
    "quit",
  ]);
  assert.equal(items[0].enabled, true);
  assert.equal(items[1].enabled, false);
  assert.deepEqual(items[3], { type: "stop", id: "b", label: 'Stop "Flush DNS"' });
});

test("no stop section when nothing runs", () => {
  const items = trayMenuItems({ commands: [{ id: "a", name: "X" }], running: [] });
  assert.equal(items.filter((item) => item.type === "separator").length, 2);
  assert.equal(
    items.some((item) => item.type === "stop"),
    false,
  );
});

test("admin commands carry an admin sublabel, also while running", () => {
  const commands = [
    { id: "a", name: "Sleep off", runAsAdmin: true },
    { id: "b", name: "Say hi", runAsAdmin: false },
  ];
  const idle = trayMenuItems({ commands, running: [] });
  assert.equal(idle[0].sublabel, "admin");
  assert.equal("sublabel" in idle[1], false);
  const busy = trayMenuItems({ commands, running: ["a"] });
  assert.equal(busy[0].sublabel, "admin");
});
