const { ipcMain } = require("electron");
const { runLabel } = require("../helpers/history.helper");
const { loadHistory, readRunOutput } = require("./store.feature");

const withLabel = (run) => ({ ...run, label: runLabel(run) });

function registerHistory() {
  ipcMain.handle("history:list", () => loadHistory().map(withLabel));
  ipcMain.handle("history:get", (_event, id) => {
    const run = loadHistory().find((item) => item.id === id);
    return run ? { run: withLabel(run), ...readRunOutput(id) } : null;
  });
}

module.exports = { registerHistory };
