const path = require("node:path");
const { app } = require("electron");
const { appName, dataDir, headless } = require("./src/config");

app.setName(appName);
if (dataDir) {
  app.setPath("userData", dataDir);
}

// Reloads the window when a file changes; only from source, never in tests.
if (!app.isPackaged && !headless) {
  require("electron-reload")(__dirname);
}

const { broadcast, showWindow } = require("./src/features/window.feature");
const { createTray, updateTrayMenu } = require("./src/features/tray.feature");
const { registerSettings } = require("./src/features/settings.feature");
const { registerCommands } = require("./src/features/commands.feature");
const { registerHistory } = require("./src/features/history.feature");
const { initLoginItem, registerLoginItem } = require("./src/features/login-item.feature");
const { registerQuitGuard } = require("./src/features/quit.feature");
const { Runner } = require("./src/features/runner");
const { addRun, loadCommands } = require("./src/features/store.feature");
const { readLoginEnv } = require("./src/helpers/shell-env.helper");
const { trayMenuItems } = require("./src/helpers/tray-menu.helper");
const { notifyRun } = require("./src/helpers/notification.helper");

// A second copy exits at once; the first one shows its window (`second-instance`).
const isFirstInstance = app.requestSingleInstanceLock();
if (!isFirstInstance) app.exit(0);

async function main() {
  app.dock?.hide();
  // Started now and cached; only a run waits for it.
  readLoginEnv();

  const runner = new Runner({ tempDir: path.join(app.getPath("temp"), "do-your-job"), getEnv: readLoginEnv });
  const routes = { manage: "commands", history: "history", settings: "settings" };
  const handlers = {
    onCommand: (id) => {
      const target = loadCommands().find((item) => item.id === id);
      if (target) runner.run(target);
    },
    onStop: (id) => runner.stop(id),
    onAction: (action) => showWindow(routes[action]),
  };
  const refresh = () => {
    updateTrayMenu(trayMenuItems({ commands: loadCommands(), running: runner.running() }), handlers);
    broadcast("commands:changed");
  };

  registerSettings(runner);
  registerLoginItem();
  registerHistory();
  registerCommands({ runner, onChange: refresh });
  registerQuitGuard(runner);
  initLoginItem();

  runner.on("change", refresh);
  runner.on("finished", (result) => {
    try {
      addRun(result);
    } catch (error) {
      console.error("Could not store the run:", error);
    }
    broadcast("history:changed");
    notifyRun(result, () => showWindow(`history/${result.run.id}`));
  });

  // Tests run without a menu bar icon.
  if (!headless) createTray();
  refresh();

  if (process.platform === "darwin" && !app.isInApplicationsFolder()) {
    console.warn("App is NOT in /Applications/ folder");
  }
}

if (isFirstInstance) {
  app.on("second-instance", () => showWindow());
  app.on("activate", () => showWindow());
  app.on("ready", main);
}
