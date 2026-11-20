const { Menu, dialog, ipcMain } = require("electron");
const {
  RUNTIMES,
  SUDO_HINT,
  SUDO_PATTERN,
  duplicateCommand,
  normalizeCommand,
  validateCommand,
} = require("../helpers/commands.helper");
const { getWindow, showWindow } = require("./window.feature");
const { loadCommands, saveCommands } = require("./store.feature");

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
    const target = loadCommands().find((item) => item.id === id);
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

  function runCommand(id) {
    const target = loadCommands().find((item) => item.id === id);
    if (!target || runner.isRunning(id)) return false;
    runner.run(target);
    return true;
  }

  /** Native context menu for one row of the command list. */
  function showContextMenu(id) {
    const target = loadCommands().find((item) => item.id === id);
    if (!target) return;
    const running = runner.isRunning(id);
    const menu = Menu.buildFromTemplate([
      { label: running ? "Running…" : "Run", enabled: !running, click: () => runCommand(id) },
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

  ipcMain.handle("commands:delete", (_event, id) => deleteCommand(id));
  ipcMain.handle("commands:duplicate", (_event, id) => duplicate(id));
  ipcMain.handle("commands:context-menu", (_event, id) => showContextMenu(id));
  ipcMain.handle("commands:reorder", (_event, ids) => {
    const list = loadCommands();
    const byId = new Map(list.map((item) => [item.id, item]));
    const wanted = [...new Set(Array.isArray(ids) ? ids : [])];
    const ordered = wanted.filter((id) => byId.has(id)).map((id) => byId.get(id));
    const rest = list.filter((item) => !wanted.includes(item.id));
    persist([...ordered, ...rest]);
    return true;
  });

  ipcMain.handle("commands:run", (_event, id) => runCommand(id));
}

module.exports = { registerCommands };
