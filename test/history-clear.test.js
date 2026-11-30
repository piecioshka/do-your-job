const { test } = require("node:test");
const assert = require("node:assert/strict");
const { partitionRuns } = require("../src/helpers/history.helper");

const runs = [
  { id: "r1", commandId: "a" },
  { id: "r2", commandId: "b" },
  { id: "r3", commandId: "a" },
];

test("partitionRuns removes every run without a command id", () => {
  const { kept, removed } = partitionRuns(runs);
  assert.deepEqual(kept, []);
  assert.deepEqual(
    removed.map((run) => run.id),
    ["r1", "r2", "r3"],
  );
});

test("partitionRuns removes only the runs of the given command, keeping the order", () => {
  const { kept, removed } = partitionRuns(runs, "a");
  assert.deepEqual(
    kept.map((run) => run.id),
    ["r2"],
  );
  assert.deepEqual(
    removed.map((run) => run.id),
    ["r1", "r3"],
  );
});

test("partitionRuns of an unknown command removes nothing", () => {
  const { kept, removed } = partitionRuns(runs, "zzz");
  assert.equal(kept.length, 3);
  assert.equal(removed.length, 0);
});
