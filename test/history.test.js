const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  MAX_RUNS,
  MAX_OUTPUT_BYTES,
  trimHistory,
  capOutput,
  lastLine,
  notificationBody,
  runLabel,
} = require("../src/helpers/history.helper");

test("constants", () => {
  assert.equal(MAX_RUNS, 50);
  assert.equal(MAX_OUTPUT_BYTES, 1048576);
});

test("trimHistory keeps the newest 50", () => {
  const entries = Array.from({ length: 52 }, (_, i) => ({ id: String(i) }));
  const { kept, removed } = trimHistory(entries);
  assert.equal(kept.length, 50);
  assert.equal(removed.length, 2);
  assert.deepEqual(kept, entries.slice(0, 50));
  assert.deepEqual(removed, entries.slice(50));
});

test("trimHistory leaves short lists alone", () => {
  const { kept, removed } = trimHistory([{ id: "a" }]);
  assert.equal(kept.length, 1);
  assert.equal(removed.length, 0);
});

test("capOutput truncates over 1 MB", () => {
  const out = capOutput(Buffer.alloc(1048577, 97));
  assert.ok(out.endsWith("\n[output truncated]"));
  assert.equal(out.length, 1048576 + "\n[output truncated]".length);
});

test("capOutput leaves small buffers unchanged", () => {
  assert.equal(capOutput(Buffer.from("hello")), "hello");
});

test("lastLine", () => {
  assert.equal(lastLine("a\nb\n\n  \n"), "b");
  assert.equal(lastLine(""), "");
  const long = lastLine("x".repeat(200));
  assert.equal(long.length, 120);
  assert.ok(long.endsWith("…"));
});

test("notificationBody", () => {
  const base = { id: "1", commandId: "c", commandName: "n", startedAt: "t", durationMs: 1, exitCode: 0, signal: null };
  assert.equal(notificationBody({ ...base, status: "done" }, "ok"), "Done\nok");
  assert.equal(notificationBody({ ...base, status: "done" }, ""), "Done");
  assert.equal(notificationBody({ ...base, status: "failed", exitCode: 2 }, "boom").split("\n")[0], "Failed (exit 2)");
  assert.equal(notificationBody({ ...base, status: "stopped", exitCode: null }, ""), "Stopped");
});

test("notificationBody names the signal of a run that was not stopped", () => {
  const base = { id: "1", commandId: "c", commandName: "n", startedAt: "t", durationMs: 1 };
  assert.equal(
    notificationBody({ ...base, status: "failed", exitCode: null, signal: "SIGSEGV" }, ""),
    "Failed (signal SIGSEGV)",
  );
  assert.equal(notificationBody({ ...base, status: "failed", exitCode: null, signal: null }, "x"), "Failed\nx");
  assert.equal(notificationBody({ ...base, status: "failed", exitCode: 1, signal: null }, ""), "Failed (exit 1)");
});

test("runLabel", () => {
  const base = {
    id: "1",
    commandId: "c",
    commandName: "n",
    startedAt: "t",
    durationMs: 1,
    exitCode: null,
    signal: null,
  };
  assert.equal(runLabel({ ...base, status: "done", exitCode: 0 }), "Done");
  assert.equal(runLabel({ ...base, status: "stopped" }), "Stopped");
  assert.equal(runLabel({ ...base, status: "failed", exitCode: 2 }), "Failed (exit 2)");
  assert.equal(runLabel({ ...base, status: "failed", exitCode: 0 }), "Failed (exit 0)");
  assert.equal(runLabel({ ...base, status: "failed", signal: "SIGSEGV" }), "Failed (signal SIGSEGV)");
  assert.equal(runLabel({ ...base, status: "failed" }), "Failed");
});
