const MAX_RUNS = 50;
const MAX_OUTPUT_BYTES = 1048576;
const MAX_LAST_LINE = 120;
const TRUNCATED = "\n[output truncated]";

function trimHistory(entries, max = MAX_RUNS) {
  return { kept: entries.slice(0, max), removed: entries.slice(max) };
}

function capOutput(buffer) {
  if (buffer.length <= MAX_OUTPUT_BYTES) return buffer.toString("utf8");
  return buffer.subarray(0, MAX_OUTPUT_BYTES).toString("utf8") + TRUNCATED;
}

function lastLine(text) {
  const lines = text.split("\n").map((line) => line.trim());
  const line = lines.filter(Boolean).pop() || "";
  return line.length > MAX_LAST_LINE ? `${line.slice(0, MAX_LAST_LINE - 1)}…` : line;
}

function notificationBody(run, last) {
  let head = "Stopped";
  if (run.status === "done") head = "Done";
  else if (run.status === "failed") head = `Failed (exit ${run.exitCode})`;
  return last ? `${head}\n${last}` : head;
}

module.exports = { MAX_RUNS, MAX_OUTPUT_BYTES, trimHistory, capOutput, lastLine, notificationBody };
