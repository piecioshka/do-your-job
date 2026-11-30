const { dialog, ipcMain } = require("electron");
const { runLabel } = require("../helpers/history.helper");
const { getWindow } = require("./window.feature");
const { clearHistory, loadHistory, readRunOutput } = require("./store.feature");

const withLabel = (run) => ({ ...run, label: runLabel(run) });

/** Asks with a native dialog (Cancel is the default) before runs are deleted. */
async function confirmClear(commandId) {
  const runs = loadHistory().filter((run) => commandId === null || run.commandId === commandId);
  if (runs.length === 0) return false;
  const subject = commandId === null ? "all runs" : `the runs of "${runs[0].commandName}"`;
  const options = {
    type: "warning",
    message: `Clear ${subject}?`,
    detail: `${runs.length} ${runs.length === 1 ? "run" : "runs"} and their output will be deleted.`,
    buttons: ["Clear", "Cancel"],
    defaultId: 1,
    cancelId: 1,
  };
  const window = getWindow();
  const { response } = window ? await dialog.showMessageBox(window, options) : await dialog.showMessageBox(options);
  return response === 0;
}

/** IPC for the run history; `onChange` runs after the history was cleared. */
function registerHistory({ onChange }) {
  ipcMain.handle("history:list", () => loadHistory().map(withLabel));
  ipcMain.handle("history:get", (_event, id) => {
    const run = loadHistory().find((item) => item.id === id);
    return run ? { run: withLabel(run), ...readRunOutput(id) } : null;
  });
  ipcMain.handle("history:clear", async (_event, commandId) => {
    const target = typeof commandId === "string" && commandId ? commandId : null;
    if (!(await confirmClear(target))) return 0;
    const removed = clearHistory(target);
    if (removed > 0) onChange();
    return removed;
  });
}

module.exports = { registerHistory };
