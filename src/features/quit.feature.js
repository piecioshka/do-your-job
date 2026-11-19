const { app, dialog } = require("electron");
const { markQuitting } = require("./window.feature");

let quitAllowed = false;

/** Lets the next quit through without asking (the caller has already stopped every run). */
function allowQuit() {
  quitAllowed = true;
}

async function askAndStop(runner, count) {
  const { response } = await dialog.showMessageBox({
    type: "warning",
    message: count === 1 ? "1 command is running" : `${count} commands are running`,
    buttons: ["Stop and quit", "Cancel"],
    defaultId: 0,
    cancelId: 1,
  });
  if (response !== 0) return;
  if (await runner.stopAll()) {
    quitAllowed = true;
    app.quit();
  }
}

/** Asks before quitting while commands run; stops them all first when the user agrees. */
function registerQuitGuard(runner) {
  let asking = false;

  app.on("before-quit", (event) => {
    const count = runner.running().length;
    if (quitAllowed || count === 0) {
      markQuitting();
      return;
    }
    event.preventDefault();
    if (asking) return;
    asking = true;
    askAndStop(runner, count)
      .catch((error) => console.error("Could not stop the running commands:", error))
      .finally(() => {
        asking = false;
      });
  });
}

module.exports = { allowQuit, registerQuitGuard };
