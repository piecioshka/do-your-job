const fs = require("node:fs");
const path = require("node:path");
const { app } = require("electron");
const { readJson, writeJsonAtomic } = require("../helpers/json-file.helper");
const { trimHistory } = require("../helpers/history.helper");

const file = (name) => path.join(app.getPath("userData"), name);
const runsDir = () => path.join(app.getPath("userData"), "runs");
const outputFile = (id, stream) => path.join(runsDir(), `${id}.${stream}`);

function loadCommands() {
  return readJson(file("commands.json"), []);
}

function saveCommands(list) {
  writeJsonAtomic(file("commands.json"), list);
}

function loadHistory() {
  return readJson(file("history.json"), []);
}

function loadPrefs() {
  return readJson(file("prefs.json"), {});
}

function savePrefs(prefs) {
  writeJsonAtomic(file("prefs.json"), prefs);
}

/** Stores a finished run (newest first); output goes to its own files, trimmed runs lose theirs. */
function addRun({ run, stdout, stderr }) {
  fs.mkdirSync(runsDir(), { recursive: true });
  fs.writeFileSync(outputFile(run.id, "stdout"), stdout);
  fs.writeFileSync(outputFile(run.id, "stderr"), stderr);
  const { kept, removed } = trimHistory([run, ...loadHistory()]);
  writeJsonAtomic(file("history.json"), kept);
  for (const old of removed) {
    fs.rmSync(outputFile(old.id, "stdout"), { force: true });
    fs.rmSync(outputFile(old.id, "stderr"), { force: true });
  }
}

function readText(target) {
  try {
    return fs.readFileSync(target, "utf8");
  } catch {
    return "";
  }
}

function readRunOutput(id) {
  return { stdout: readText(outputFile(id, "stdout")), stderr: readText(outputFile(id, "stderr")) };
}

module.exports = {
  addRun,
  loadCommands,
  loadHistory,
  loadPrefs,
  readRunOutput,
  saveCommands,
  savePrefs,
};
