const { ipcMain } = require("electron");
const { loadHistory, readRunOutput } = require("./store.feature");

function registerHistory() {
  ipcMain.handle("history:list", () => loadHistory());
  ipcMain.handle("history:get", (_event, id) => {
    const run = loadHistory().find((item) => item.id === id);
    return run ? { run, ...readRunOutput(id) } : null;
  });
}

module.exports = { registerHistory };
