const { Menu, Tray } = require("electron");
const { trayIconPath, appName } = require("../config");
const { showWindow } = require("./window.feature");

let tray = null;

function createTray() {
  tray = new Tray(trayIconPath);
  const contextMenu = Menu.buildFromTemplate([
    { label: `Open ${appName}`, click: () => showWindow() },
    { label: "Settings…", click: () => showWindow("settings") },
    { type: "separator" },
    { role: "about" },
    { role: "quit" },
  ]);
  tray.setToolTip(appName);
  tray.setContextMenu(contextMenu);
  return tray;
}

module.exports = { createTray };
