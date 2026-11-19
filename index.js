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

const { createWindow, showWindow } = require("./src/features/window.feature");
const { createTray } = require("./src/features/tray.feature");
const { registerSettings } = require("./src/features/settings.feature");

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

async function main() {
  registerSettings();
  if (headless) {
    // Tests: no Dock icon, no menu bar icon, no visible window.
    app.dock?.hide();
  } else {
    createTray();
  }
  createWindow();

  if (process.platform === "darwin" && !app.isInApplicationsFolder()) {
    console.warn("App is NOT in /Applications/ folder");
  }
}

app.on("second-instance", () => showWindow());
app.on("activate", () => showWindow());
app.on("ready", main);
