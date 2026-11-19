const { app, ipcMain } = require("electron");
const { loadPrefs, savePrefs } = require("./store.feature");

/** First launch of the packaged app turns "Open at login" on; development runs never touch it. */
function initLoginItem() {
  if (!app.isPackaged) return;
  const prefs = loadPrefs();
  if (prefs.loginItemInitialized) return;
  app.setLoginItemSettings({ openAtLogin: true });
  savePrefs({ ...prefs, loginItemInitialized: true });
}

function removeLoginItem() {
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: false });
}

function registerLoginItem() {
  ipcMain.handle("login-item:get", () => app.getLoginItemSettings().openAtLogin);
  ipcMain.handle("login-item:set", (_event, enabled) => {
    if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: enabled === true });
    return app.getLoginItemSettings().openAtLogin;
  });
}

module.exports = { initLoginItem, registerLoginItem, removeLoginItem };
