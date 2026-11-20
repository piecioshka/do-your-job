const { app, ipcMain } = require("electron");
const { loadPrefs, savePrefs } = require("./store.feature");

/** Turns "Open at login" on or off; development runs never touch it. */
function setOpenAtLogin(value) {
  if (!app.isPackaged) return;
  app.setLoginItemSettings({ openAtLogin: value });
}

/** First launch of the packaged app turns "Open at login" on. */
function initLoginItem() {
  if (!app.isPackaged) return;
  const prefs = loadPrefs();
  if (prefs.loginItemInitialized) return;
  setOpenAtLogin(true);
  savePrefs({ ...prefs, loginItemInitialized: true });
}

function registerLoginItem() {
  ipcMain.handle("login-item:get", () => app.getLoginItemSettings().openAtLogin);
  ipcMain.handle("login-item:set", (_event, enabled) => {
    setOpenAtLogin(enabled === true);
    return app.getLoginItemSettings().openAtLogin;
  });
}

module.exports = { initLoginItem, registerLoginItem, setOpenAtLogin };
