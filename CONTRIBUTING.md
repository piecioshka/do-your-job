# Contributing

## Requirements

- macOS
- Node.js from `.nvmrc`

## Setup

```bash
npm install
npm run dev
```

Launch the app from scripts with `env -u ELECTRON_RUN_AS_NODE`: a terminal inside an Electron-based editor (VS Code) passes it on and the app exits at once.

## Scripts

| Command               | What it does                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------ |
| `npm start`           | Runs the app from source                                                                               |
| `npm run dev`         | Runs the app with nodemon and restarts it when `index.js` or a file in `src/` changes                  |
| `npm test`            | Unit tests with the Node test runner (`node --test "test/**/*.test.js"`)                               |
| `npm run ci`          | Everything the CI workflow runs: `format:check` and `test` (also the `pre-push` hook)                  |
| `npm run dist`        | Writes `src/build-info.json` (`predist`) and builds `*.dmg` and `*.zip` into `dist/`                   |
| `npm run install:app` | Builds the app (`--dir`) and replaces `/Applications/Do Your Job.app` (`NO_OPEN=1` skips launching it) |
| `npm run format`      | Formats every file with Prettier                                                                       |

## Architecture

The code is split in three layers, and a file's suffix says which one it belongs to:

- `src/helpers/*.helper.js`: pure functions with no Electron (quoting, runtime invocations, shell env parsing, history trimming, menu templates, JSON files). Unit tested.
- `src/features/*.feature.js`: one feature each, wired to Electron (window, tray, commands, history, settings, login item, quit guard). A feature registers its IPC handlers and talks to the others through the runner and the store.
- `src/features/runner.js`: runs commands and tracks what is running. It emits events the tray, the window and notifications listen to.

| Path                            | What it does                                                                            |
| ------------------------------- | --------------------------------------------------------------------------------------- |
| `index.js`                      | Electron entry point: app name, isolated data folder, wiring of the features            |
| `src/config.js`                 | App name, bundle id, test hooks and paths                                               |
| `src/preload.js`                | Bridge to the renderer (`window.app`); only requires `electron` (renderer sandbox)      |
| `src/renderer/`                 | The page: top bar with the version, Commands, Edit, History and Settings views (hashes) |
| `src/features/store.feature.js` | Storage in `userData`: `commands.json`, `history.json`, `prefs.json`, `runs/`           |
| `scripts/build-info.js`         | Writes the commit and its date to `src/build-info.json` for the packaged app            |
| `scripts/install-app.sh`        | Builds and installs the app into `/Applications`                                        |
| `electron-builder.json5`        | Packaging config (ad hoc signing)                                                       |

## How a command runs

- The script is written to a temp file (mode 600) and the interpreter runs that file; the file is deleted afterwards. The working directory is the user's home.
- A packaged GUI app starts with launchd's minimal `PATH`, so the environment is read once from the user's login shell (`$SHELL -l -c`) and cached; a fixed Homebrew-first `PATH` is the fallback.
- The same command cannot run twice at once; different commands run in parallel. There is no timeout.
- When a run ends, the app saves a history entry (metadata in `history.json`, stdout and stderr in `runs/<id>.*`, only the last 50 runs are kept) and shows a notification.

### Run as administrator

`sudo` has no terminal to ask for a password, so admin commands go through `osascript` and `do shell script ... with administrator privileges`, which shows the native password dialog. The app never sees or stores the password.

- The root wrapper puts the command in the background in its own process group, records its PID in a temp file and redirects stdout and stderr to temp files (`do shell script` would merge them and turn `\n` into `\r`). The app reads the files after the run.
- The cached login-shell `PATH` is injected explicitly; `HOME` stays root's.
- Cancelling the dialog (`-128`) is a cancelled run, not an error.

### Stop

- Normal commands: SIGTERM to the process group, SIGKILL after 3 s.
- Admin commands run as root, so Stop runs a second privileged `kill` of the recorded process group. That asks for the password once more; cancelling it leaves the command running.
- Quit while commands run asks first. "Stop and quit" stops every run (one password dialog for all admin runs together) and then quits.

## Settings

The settings view ends with three sections, in this order: **Data** (every place the app keeps files, each with _Show in Finder_), **Uninstall** and **About** (version and build). App-specific settings (Open at login) go above them.

Uninstall only works in the packaged app: a development run disables the button and the main process refuses. It asks with a native dialog (Cancel is the default), removes the login item, moves every location to the Trash in one dated folder and quits.

## Testing

`npm test` runs `node --test "test/**/*.test.js"`: unit tests of the helpers and the runner. There are no end-to-end tests, by decision: the risky logic (quoting, runtimes, the admin wrapper, the runner) is kept in tested helpers and covered by unit tests. `.husky/pre-push` and CI both run `npm run ci`.
