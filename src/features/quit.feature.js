const { app, dialog } = require("electron");
const { markQuitting } = require("./window.feature");

async function askAndStop(runner, count) {
  const { response } = await dialog.showMessageBox({
    type: "warning",
    message: count === 1 ? "1 command is running" : `${count} commands are running`,
    buttons: ["Stop and quit", "Cancel"],
    defaultId: 0,
    cancelId: 1,
  });
  if (response !== 0) return;
  // After stopAll() nothing runs, so the guard below lets this quit through.
  if (await runner.stopAll()) app.quit();
}

/** Asks before quitting while commands run; stops them all first when the user agrees. */
function registerQuitGuard(runner) {
  let asking = false;

  app.on("before-quit", (event) => {
    const count = runner.running().length;
    if (count === 0) {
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

module.exports = { registerQuitGuard };
