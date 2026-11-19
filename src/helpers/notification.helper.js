const { Notification } = require("electron");
const { notifyIconPath } = require("../config");
const { lastLine, notificationBody } = require("./history.helper");

// Electron drops click events of a notification that was garbage collected.
const MAX_ALIVE = 50;
const alive = new Set();

/** Notification for a finished run; clicking it calls `onClick`. */
function notifyRun({ run, stdout, stderr }, onClick) {
  try {
    if (!Notification.isSupported()) {
      console.warn("Notifications are not supported");
      return;
    }
    const notification = new Notification({
      title: run.commandName,
      body: notificationBody(run, lastLine(stdout) || lastLine(stderr)),
      icon: notifyIconPath,
      silent: true,
    });
    const release = () => alive.delete(notification);
    notification.on("click", () => {
      release();
      onClick();
    });
    notification.on("close", release);
    notification.on("failed", release);
    alive.add(notification);
    if (alive.size > MAX_ALIVE) alive.delete(alive.values().next().value);
    notification.show();
  } catch (err) {
    console.error(err);
  }
}

module.exports = { notifyRun };
