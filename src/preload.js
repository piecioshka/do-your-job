// Runs in the renderer sandbox: only `electron`, `events`, `timers` and `url`
// can be required here. Node work belongs to the main process.
const { contextBridge, ipcRenderer } = require("electron");

/** Subscribes to a push event; returns an unsubscribe function. */
function subscribe(channel, callback) {
  const listener = () => callback();
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld("app", {
  info: () => ipcRenderer.invoke("app:info"),
  locations: () => ipcRenderer.invoke("app:locations"),
  revealLocation: (target) => ipcRenderer.invoke("app:reveal-location", target),
  uninstall: () => ipcRenderer.invoke("app:uninstall"),
  commands: {
    meta: () => ipcRenderer.invoke("commands:meta"),
    list: () => ipcRenderer.invoke("commands:list"),
    save: (command) => ipcRenderer.invoke("commands:save", command),
    delete: (id) => ipcRenderer.invoke("commands:delete", id),
    duplicate: (id) => ipcRenderer.invoke("commands:duplicate", id),
    contextMenu: (id) => ipcRenderer.invoke("commands:context-menu", id),
    reorder: (ids) => ipcRenderer.invoke("commands:reorder", ids),
    run: (id) => ipcRenderer.invoke("commands:run", id),
    running: () => ipcRenderer.invoke("commands:running"),
    export: () => ipcRenderer.invoke("commands:export"),
    import: () => ipcRenderer.invoke("commands:import"),
    onChanged: (callback) => subscribe("commands:changed", callback),
  },
  history: {
    list: () => ipcRenderer.invoke("history:list"),
    get: (id) => ipcRenderer.invoke("history:get", id),
    clear: (commandId) => ipcRenderer.invoke("history:clear", commandId ?? null),
    onChanged: (callback) => subscribe("history:changed", callback),
  },
  loginItem: {
    get: () => ipcRenderer.invoke("login-item:get"),
    set: (enabled) => ipcRenderer.invoke("login-item:set", enabled),
  },
});
