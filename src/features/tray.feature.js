const { Menu, Tray } = require("electron");
const { trayIconPath, appName } = require("../config");

let tray = null;

function createTray() {
  tray = new Tray(trayIconPath);
  tray.setToolTip(appName);
  return tray;
}

/** Rebuilds the native menu from `trayMenuItems` output; `handlers` receive the clicked item. */
function updateTrayMenu(items, { onCommand, onStop, onAction }) {
  if (!tray) return;
  const template = items.map((item) => {
    switch (item.type) {
      case "separator":
        return { type: "separator" };
      case "command":
        return { label: item.label, sublabel: item.sublabel, enabled: item.enabled, click: () => onCommand(item.id) };
      case "stop":
        return { label: item.label, click: () => onStop(item.id) };
      case "action":
        return { label: item.label, click: () => onAction(item.action) };
      default:
        return { role: item.role };
    }
  });
  tray.setContextMenu(Menu.buildFromTemplate(template));
}

module.exports = { createTray, updateTrayMenu };
