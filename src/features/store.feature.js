const fs = require("node:fs");
const path = require("node:path");
const { app } = require("electron");
const { readJson, readTextOr, writeJsonAtomic } = require("../helpers/json-file.helper");
const { trimHistory } = require("../helpers/history.helper");

const file = (name) => path.join(app.getPath("userData"), name);
const runsDir = () => path.join(app.getPath("userData"), "runs");
const outputFile = (id, stream) => path.join(runsDir(), `${id}.${stream}`);

// The app is the only writer of these files, so each is parsed once and kept in memory.
let commandsCache = null;
let historyCache = null;

function loadCommands() {
  commandsCache ??= readJson(file("commands.json"), []);
  return [...commandsCache];
}

function saveCommands(list) {
  writeJsonAtomic(file("commands.json"), list);
  commandsCache = [...list];
}

function loadHistory() {
  historyCache ??= readJson(file("history.json"), []);
  return [...historyCache];
}

function saveHistory(list) {
  writeJsonAtomic(file("history.json"), list);
  historyCache = [...list];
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
  saveHistory(kept);
  for (const old of removed) {
    fs.rmSync(outputFile(old.id, "stdout"), { force: true });
    fs.rmSync(outputFile(old.id, "stderr"), { force: true });
  }
}

function readRunOutput(id) {
  return { stdout: readTextOr(outputFile(id, "stdout")), stderr: readTextOr(outputFile(id, "stderr")) };
}

/** The saved command with this id, or undefined. */
function findCommand(id) {
  return loadCommands().find((item) => item.id === id);
}

module.exports = {
  addRun,
  findCommand,
  loadCommands,
  loadHistory,
  loadPrefs,
  readRunOutput,
  saveCommands,
  savePrefs,
};
