const path = require("node:path");
const { app } = require("electron");

const root = app.getAppPath();

module.exports = {
  appName: "Do Your Job",
  bundleId: "pl.piecioshka.do-your-job",
  npmName: "do-your-job",
  /** Test hook: end-to-end runs must never open a window on the developer's screen. */
  headless: process.env.APP_HEADLESS === "1",
  /** Test hook: an isolated data folder (in `tmp/`) instead of the real `userData`. */
  dataDir: process.env.APP_DATA_DIR || null,
  appIconPath: path.join(root, "icons", "app-icon.png"),
  notifyIconPath: path.join(root, "icons", "app-icon.png"),
  trayIconPath: path.join(root, "icons", "trayTemplate.png"), // "Template" suffix: macOS tints it for light and dark menu bars
  preloadPath: path.join(root, "src", "preload.js"),
  rendererPath: path.join(root, "src", "renderer", "index.html"),
};
