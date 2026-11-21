const fs = require("node:fs");
const path = require("node:path");
const { Menu, app, dialog, ipcMain, shell } = require("electron");
const { exportEntries, exportFileName } = require("../helpers/export.helper");
const { importSummary, planImport } = require("../helpers/import.helper");
const { createZip, readZip } = require("../helpers/zip.helper");
const {
  RUNTIMES,
  SUDO_HINT,
  SUDO_PATTERN,
  duplicateCommand,
  normalizeCommand,
  reorderCommands,
  validateCommand,
} = require("../helpers/commands.helper");
const { getWindow, showWindow } = require("./window.feature");
const { findCommand, loadCommands, saveCommands } = require("./store.feature");

/** Starts a saved command; false when `id` is unknown. A command that already runs is left alone by the runner. */
function runCommand(runner, id) {
  const target = findCommand(id);
  if (!target) return false;
  runner.run(target);
  return true;
}

/** Saves every command's script to a zip the user picks; false when cancelled or there is nothing to export. */
async function exportCommands() {
  const commands = loadCommands();
  if (commands.length === 0) return false;
  const options = {
    title: "Export scripts",
    defaultPath: path.join(app.getPath("downloads"), exportFileName()),
    filters: [{ name: "Zip archive", extensions: ["zip"] }],
  };
  const window = getWindow();
  const { canceled, filePath } = window
    ? await dialog.showSaveDialog(window, options)
    : await dialog.showSaveDialog(options);
  if (canceled || !filePath) return false;
  fs.writeFileSync(filePath, createZip(exportEntries(commands)));
  shell.showItemInFolder(filePath);
  return true;
}

const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

/** Shows a native message box, attached to the window when it is open. */
function messageBox(options) {
  const window = getWindow();
  return window ? dialog.showMessageBox(window, options) : dialog.showMessageBox(options);
}

/** The files of a zip the user picks; null when cancelled. Errors carry a message for the user. */
async function pickZip() {
  const options = {
    title: "Import scripts",
    defaultPath: app.getPath("downloads"),
    filters: [{ name: "Zip archive", extensions: ["zip"] }],
    properties: ["openFile"],
  };
  const window = getWindow();
  const { canceled, filePaths } = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options);
  if (canceled || filePaths.length === 0) return null;
  if (fs.statSync(filePaths[0]).size > MAX_IMPORT_BYTES) throw new Error("The zip file is too large");
  return readZip(fs.readFileSync(filePaths[0]));
}

/** IPC for the command list; `onChange` runs after every change of the saved list. */
function registerCommands({ runner, onChange }) {
  const persist = (list) => {
    saveCommands(list);
    onChange();
  };

  ipcMain.handle("commands:meta", () => ({
    runtimes: RUNTIMES,
    sudoHint: SUDO_HINT,
    sudoPattern: { source: SUDO_PATTERN.source, flags: SUDO_PATTERN.flags },
  }));
  ipcMain.handle("commands:list", () => loadCommands());
  ipcMain.handle("commands:running", () => runner.running());

  ipcMain.handle("commands:save", (_event, input) => {
    const command = normalizeCommand(input);
    const errors = validateCommand(command);
    if (errors.length > 0) return { ok: false, errors, command };
    const list = loadCommands();
    const index = list.findIndex((item) => item.id === command.id);
    if (index === -1) list.push(command);
    else list[index] = command;
    persist(list);
    return { ok: true, errors: [], command };
  });

  /** Deletes after a native confirmation; a running command is never deleted. */
  async function deleteCommand(id) {
    const target = findCommand(id);
    if (!target || runner.isRunning(id)) return false;
    const options = {
      type: "warning",
      message: `Delete "${target.name}"?`,
      buttons: ["Delete", "Cancel"],
      defaultId: 1,
      cancelId: 1,
    };
    const window = getWindow();
    const { response } = window ? await dialog.showMessageBox(window, options) : await dialog.showMessageBox(options);
    if (response !== 0 || runner.isRunning(id)) return false;
    persist(loadCommands().filter((item) => item.id !== id));
    return true;
  }

  function duplicate(id) {
    const result = duplicateCommand(loadCommands(), id);
    if (!result) return null;
    persist(result.list);
    return result.copy;
  }

  /** Native context menu for one row of the command list. */
  function showContextMenu(id) {
    const target = findCommand(id);
    if (!target) return;
    const running = runner.isRunning(id);
    const menu = Menu.buildFromTemplate([
      { label: running ? "Running…" : "Run", enabled: !running, click: () => runCommand(runner, id) },
      { label: "Edit…", click: () => showWindow(`commands/${id}`) },
      {
        label: "Duplicate",
        click: () => {
          const copy = duplicate(id);
          if (copy) showWindow(`commands/${copy.id}`);
        },
      },
      { type: "separator" },
      { label: "Delete…", enabled: !running, click: () => deleteCommand(id) },
    ]);
    menu.popup({ window: getWindow() ?? undefined });
  }

  /** Adds the commands from a zip (made by Export, or loose scripts) to the end of the list. */
  async function importCommands() {
    let files;
    try {
      files = await pickZip();
    } catch (error) {
      await messageBox({ type: "error", message: "Cannot import this file", detail: error.message });
      return 0;
    }
    if (!files) return 0;
    const plan = planImport(files, loadCommands());
    if (plan.added.length > 0) persist([...loadCommands(), ...plan.added]);
    const { message, detail } = importSummary(plan);
    await messageBox({ type: plan.added.length > 0 ? "info" : "warning", message, detail });
    return plan.added.length;
  }

  ipcMain.handle("commands:delete", (_event, id) => deleteCommand(id));
  ipcMain.handle("commands:duplicate", (_event, id) => duplicate(id));
  ipcMain.handle("commands:context-menu", (_event, id) => showContextMenu(id));
  ipcMain.handle("commands:reorder", (_event, ids) => {
    persist(reorderCommands(loadCommands(), ids));
    return true;
  });

  ipcMain.handle("commands:run", (_event, id) => runCommand(runner, id));
  ipcMain.handle("commands:export", () => exportCommands());
  ipcMain.handle("commands:import", () => importCommands());
}

module.exports = { registerCommands, runCommand };
