// Regenerates the README screenshots without showing a window. Everything in
// them is made up: sample commands, runs and outputs in a scratch data folder
// under tmp/, and stubbed IPC for the paths and build shown in the settings.
//
// Run with: npm run screenshots
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const DATA_DIR = path.join(ROOT, "tmp", "screenshots-data");
const OUTPUT_DIR = path.join(ROOT, "docs", "screenshots");
const WIDTH = 960;
const HEIGHT = 640;

const COMMANDS = [
  {
    id: "c1",
    name: "Update Homebrew",
    runtime: "bash",
    interpreter: "",
    script: "brew update && brew upgrade\nbrew cleanup --prune=7",
    runAsAdmin: false,
  },
  {
    id: "c2",
    name: "Flush DNS cache",
    runtime: "bash",
    interpreter: "",
    script: "dscacheutil -flushcache\nkillall -HUP mDNSResponder",
    runAsAdmin: true,
  },
  {
    id: "c3",
    name: "Clean Xcode DerivedData",
    runtime: "zsh",
    interpreter: "",
    script: 'rm -rf ~/Library/Developer/Xcode/DerivedData/*\necho "DerivedData is empty"',
    runAsAdmin: false,
  },
  {
    id: "c4",
    name: "Toggle Dark Mode",
    runtime: "applescript",
    interpreter: "",
    script:
      'tell application "System Events"\n  tell appearance preferences\n    set dark mode to not dark mode\n  end tell\nend tell',
    runAsAdmin: false,
  },
  {
    id: "c5",
    name: "Pull all repositories",
    runtime: "node",
    interpreter: "",
    script:
      'const { execSync } = require("node:child_process");\nfor (const repo of ["website", "api", "docs"]) {\n  console.log(execSync("git pull", { cwd: `${process.env.HOME}/code/${repo}` }).toString());\n}',
    runAsAdmin: false,
  },
];

const RUNS = [
  {
    command: COMMANDS[0],
    startedAt: "2026-11-30T08:12:04.000Z",
    durationMs: 41230,
    status: "done",
    exitCode: 0,
    stdout:
      "==> Updating Homebrew...\nUpdated 2 taps (homebrew/core and homebrew/cask).\n==> Upgrading 3 outdated packages:\ngit 2.52.0 -> 2.52.1\nnode 24.21.0 -> 24.22.0\nripgrep 15.1.0 -> 15.2.0\n==> Pouring git--2.52.1.arm64_sequoia.bottle.tar.gz\n==> Pouring node--24.22.0.arm64_sequoia.bottle.tar.gz\n==> Pouring ripgrep--15.2.0.arm64_sequoia.bottle.tar.gz\n==> Cleaning up...\nRemoved 3 old versions (184.2MB)\n",
    stderr: "",
  },
  {
    command: COMMANDS[1],
    startedAt: "2026-11-30T07:58:41.000Z",
    durationMs: 820,
    status: "done",
    exitCode: 0,
    stdout: "",
    stderr: "",
  },
  {
    command: COMMANDS[4],
    startedAt: "2026-11-29T17:30:12.000Z",
    durationMs: 6410,
    status: "failed",
    exitCode: 1,
    stdout: "Already up to date.\n",
    stderr: "fatal: unable to access 'https://example.com/api.git/': Could not resolve host: example.com\n",
  },
  {
    command: COMMANDS[2],
    startedAt: "2026-11-29T16:05:55.000Z",
    durationMs: 2970,
    status: "done",
    exitCode: 0,
    stdout: "DerivedData is empty\n",
    stderr: "",
  },
  {
    command: COMMANDS[3],
    startedAt: "2026-11-29T09:14:20.000Z",
    durationMs: 380,
    status: "done",
    exitCode: 0,
    stdout: "",
    stderr: "",
  },
];

const LOCATIONS = [
  "/Applications/Do Your Job.app",
  "~/Library/Application Support/Do Your Job",
  "~/Library/Preferences/pl.piecioshka.do-your-job.plist",
].map((display) => ({ path: display, display }));

const SHOTS = [
  { name: "commands", hash: "#/commands" },
  { name: "edit", hash: "#/commands/c1" },
  { name: "history", hash: "#/history" },
  { name: "history-detail", hash: "#/history/r1" },
  { name: "settings", hash: "#/settings", height: 720 },
];

/** Writes the made-up commands, history and run outputs into a fresh data folder. */
function seedData() {
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
  fs.mkdirSync(path.join(DATA_DIR, "runs"), { recursive: true });
  fs.writeFileSync(path.join(DATA_DIR, "commands.json"), JSON.stringify(COMMANDS, null, 2));
  const history = RUNS.map((item, index) => {
    const id = `r${index + 1}`;
    const files = { script: item.command.script, stdout: item.stdout, stderr: item.stderr };
    for (const [name, text] of Object.entries(files)) {
      fs.writeFileSync(path.join(DATA_DIR, "runs", `${id}.${name}`), text);
    }
    return {
      id,
      commandId: item.command.id,
      commandName: item.command.name,
      runtime: item.command.runtime,
      interpreter: "",
      runAsAdmin: item.command.runAsAdmin,
      startedAt: item.startedAt,
      durationMs: item.durationMs,
      status: item.status,
      exitCode: item.exitCode,
      signal: null,
    };
  });
  fs.writeFileSync(path.join(DATA_DIR, "history.json"), JSON.stringify(history, null, 2));
}

/** Replaces the handlers that would show real paths, the real build or the real login item. */
function stubHandlers(ipcMain, app) {
  const stubs = {
    "app:locations": () => LOCATIONS,
    "app:info": () => ({
      name: "Do Your Job",
      version: app.getVersion(),
      build: "1c09624 (2026-11-30 09:41)",
      canUninstall: true,
    }),
    "login-item:get": () => true,
  };
  for (const [channel, handler] of Object.entries(stubs)) {
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, handler);
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function capture(window, shot) {
  window.setContentSize(WIDTH, shot.height ?? HEIGHT);
  await window.webContents.executeJavaScript(`location.hash = ${JSON.stringify(shot.hash)}`);
  await wait(600);
  const image = await window.webContents.capturePage();
  fs.writeFileSync(path.join(OUTPUT_DIR, `${shot.name}.png`), image.toPNG());
  console.log(`docs/screenshots/${shot.name}.png`);
}

async function shoot() {
  const { app, ipcMain } = require("electron");
  const { showWindow, getWindow } = require("../src/features/window.feature");
  await app.whenReady();
  await wait(300);
  stubHandlers(ipcMain, app);
  showWindow("commands");
  const window = getWindow();
  if (window.webContents.isLoading()) {
    await new Promise((resolve) => window.webContents.once("did-finish-load", resolve));
  }
  await window.webContents.insertCSS("::-webkit-scrollbar { display: none; }");
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  for (const shot of SHOTS) await capture(window, shot);
  app.exit(0);
}

// Electron loads this file through NODE_OPTIONS=--require, before index.js,
// so the app keeps its own app path, version and config. The electron module
// is not ready yet at that point, hence the deferred start.
if (process.versions.electron) {
  setImmediate(() =>
    shoot().catch((error) => {
      console.error(error);
      process.exit(1);
    }),
  );
} else {
  seedData();
  const { spawnSync } = require("node:child_process");
  const electron = require("electron");
  const env = { ...process.env, APP_HEADLESS: "1", APP_DATA_DIR: DATA_DIR, NODE_OPTIONS: `--require ${__filename}` };
  delete env.ELECTRON_RUN_AS_NODE;
  // Retina scale and no classic scrollbars, whatever display and pointer this Mac has.
  const result = spawnSync(electron, ["--force-device-scale-factor=2", ROOT], { env, stdio: "inherit" });
  process.exit(result.status ?? 1);
}
