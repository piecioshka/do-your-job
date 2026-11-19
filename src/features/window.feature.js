const { app, BrowserWindow } = require("electron");
const { appName, headless, preloadPath, rendererPath } = require("../config");

const TOPBAR_HEIGHT = 40;
const TRAFFIC_LIGHT_SIZE = 14;
const TRAFFIC_LIGHT_X = 14;

let window = null;
let quitting = false;

/** Called once a quit really proceeds, so closing the window stops hiding it. */
function markQuitting() {
  quitting = true;
}

function syncDock() {
  if (headless) return;
  if (window?.isVisible()) app.dock?.show();
  else app.dock?.hide();
}

/** Sends an event to the renderer, if the window exists. */
function broadcast(channel) {
  if (window && !window.isDestroyed()) window.webContents.send(channel);
}

function createWindow() {
  window = new BrowserWindow({
    show: !headless,
    width: 960,
    height: 640,
    minWidth: 400,
    minHeight: 400,
    title: appName,
    titleBarStyle: "hidden",
    trafficLightPosition: {
      x: TRAFFIC_LIGHT_X,
      y: (TOPBAR_HEIGHT - TRAFFIC_LIGHT_SIZE) / 2,
    },
    webPreferences: {
      preload: preloadPath,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: !headless,
    },
  });
  window.loadFile(rendererPath);
  // Closing the window keeps the app running in the menu bar.
  window.on("close", (event) => {
    if (!quitting && !headless) {
      event.preventDefault();
      window.hide();
    }
  });
  window.on("hide", syncDock);
  window.on("show", syncDock);
  window.on("closed", () => {
    window = null;
    syncDock();
  });
  return window;
}

function getWindow() {
  return window;
}

/** Shows the window, optionally on a route such as `settings`. */
function showWindow(route) {
  const target = window ?? createWindow();
  if (route) {
    target.webContents.executeJavaScript(`location.hash = ${JSON.stringify(`#/${route}`)}`);
  }
  if (!headless) {
    app.dock?.show();
    target.show();
    target.focus();
  }
}

module.exports = { broadcast, createWindow, getWindow, markQuitting, showWindow };
