// Runs in the renderer sandbox: only `electron`, `events`, `timers` and `url`
// can be required here. Node work belongs to the main process.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("app", {
  info: () => ipcRenderer.invoke("app:info"),
  locations: () => ipcRenderer.invoke("app:locations"),
  revealLocation: (target) => ipcRenderer.invoke("app:reveal-location", target),
  uninstall: () => ipcRenderer.invoke("app:uninstall"),
});
