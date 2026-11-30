const fs = require("node:fs");
const path = require("node:path");
const { app } = require("electron");
const { readJson, readTextOr, writeJsonAtomic } = require("../helpers/json-file.helper");
const { trimHistory } = require("../helpers/history.helper");
const { defaultCommands } = require("../helpers/default-commands.helper");

const file = (name) => path.join(app.getPath("userData"), name);
const runsDir = () => path.join(app.getPath("userData"), "runs");
const outputFile = (id, stream) => path.join(runsDir(), `${id}.${stream}`);

// The app is the only writer of these files, so each is parsed once and kept in memory.
let commandsCache = null;
let historyCache = null;

/** A first launch (no commands file yet) starts with the default commands; an emptied list stays empty. */
function loadCommands() {
  if (!commandsCache && !fs.existsSync(file("commands.json"))) saveCommands(defaultCommands());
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

/** Stores a finished run (newest first); script and output go to their own files, trimmed runs lose theirs. */
const RUN_FILES = ["script", "stdout", "stderr"];

function addRun({ run, script = "", stdout, stderr }) {
  fs.mkdirSync(runsDir(), { recursive: true });
  const contents = { script, stdout, stderr };
  for (const name of RUN_FILES) fs.writeFileSync(outputFile(run.id, name), contents[name]);
  const { kept, removed } = trimHistory([run, ...loadHistory()]);
  saveHistory(kept);
  for (const old of removed) {
    for (const name of RUN_FILES) fs.rmSync(outputFile(old.id, name), { force: true });
  }
}

/** Runs stored before scripts were kept have no script file; their `script` is "". */
function readRunOutput(id) {
  return Object.fromEntries(RUN_FILES.map((name) => [name, readTextOr(outputFile(id, name))]));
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
