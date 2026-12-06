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
| `npm run screenshots` | Regenerates `docs/screenshots/*.png` from made-up data (see below)                                     |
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
| `scripts/screenshots.js`        | Takes the README screenshots in a hidden window, on made-up data                        |
| `scripts/install-app.sh`        | Builds and installs the app into `/Applications`                                        |
| `electron-builder.json5`        | Packaging config (ad hoc signing)                                                       |

## Default commands

A first launch (no `commands.json` yet) seeds the list from `src/helpers/default-commands.helper.js`: sleep lock status, prevent and allow sleep, keep awake for 1 hour, lock screen, battery status, IP addresses and flush DNS cache. The seed runs only once, so a list the user emptied stays empty.

## How a command runs

- The script is written to a temp file (mode 600, in `$TMPDIR/do-your-job`) and the interpreter runs that file; the file is deleted afterwards. Files older than the app start are removed on startup. The working directory is the user's home and stdin is closed (`/dev/null`).
- A packaged GUI app starts with launchd's minimal `PATH`, so the environment of the user's login shell (`$SHELL -l -c`, 10 s timeout) is laid over the app's own (launchd variables such as `SSH_AUTH_SOCK` stay). A successful read is cached; when it fails, the run gets the app env with a fixed Homebrew-first `PATH` and the next run tries again.
- stdout and stderr are collected up to 1 MB each; the rest is dropped and the history shows `[output truncated]`.
- The same command cannot run twice at once; different commands run in parallel. There is no timeout.
- When a run ends, the app saves a history entry (metadata in `history.json`, stdout and stderr in `runs/<id>.*`, only the last 50 runs are kept) and shows a notification: a successful run shows only its last output line, any other result leads with its status (failed, stopped, signal).

### Run as administrator

`sudo` has no terminal to ask for a password, so admin commands go through `osascript` and `do shell script ... with administrator privileges`, which shows the native password dialog. The app never sees or stores the password.

- Root works only in a directory it creates itself: `/private/var/tmp/do-your-job-<run id>` (`mkdir -m 755`, under `umask 077`). If anything already sits at that path, `mkdir` fails and the run fails with exit code 90 before running anything, so nothing root reads or writes can be planted or swapped by a user process while the password dialog is open.
- The script travels inside the command as base64 and root decodes it into that directory (mode 700); the app writes no script file for admin runs. Every value in the command is shell-quoted; the user id is an integer.
- The command runs in the background in its own process group. stdout and stderr go to `out` and `err` in that directory (`do shell script` would merge them and turn `\n` into `\r`), the job's PID to `pid` (readable, for Stop) and the exit code to `code`. At the end root hands the directory to the user (`chown -R`); the app reads the files (up to 1 MB each) and deletes the directory.
- The cached login-shell `PATH` is given to the job only (`/usr/bin/env PATH=... <command>`); the wrapper itself calls every tool by absolute path (`/bin/mkdir`, `/bin/chmod`, `/usr/bin/base64`, `/usr/sbin/chown`), so a user-writable directory in that `PATH` cannot hijack a root step. `HOME` stays root's.
- The app reads the run files without following symlinks and without blocking (`O_NOFOLLOW | O_NONBLOCK`), and checks the open descriptor: only regular files, and the PID only from a root-owned file.
- Cancelling the dialog (`-128`) is a cancelled run, not an error.

### Stop

- Normal commands: SIGTERM to the process group, SIGKILL after 3 s.
- Admin commands run as root, so Stop runs a second privileged `kill` of the recorded process group. That asks for the password once more; cancelling it (or any failure of that call) leaves the command running. The PID is trusted only from a root-owned file, and only PIDs above 1 are ever killed.
- Quit while commands run asks first. "Stop and quit" stops every run (one password dialog for all admin runs together) and then quits.

## Export and import

- **Export** writes `do-your-job-scripts-YYYY-MM-DD.zip`: one script file per command, named after the command (path separators and control characters replaced, `" (2)"` for repeated names; shell scripts executable), plus `commands.json` with the full list (runtimes, interpreters, admin mode).
- **Import** reads a zip and only adds commands, never replaces existing ones. With `commands.json` it takes the settings from it, and a script file next to it named the way Export names it wins over the script in the JSON, so scripts edited by hand in the archive count. Without `commands.json` every loose script becomes a command: the name from the file name, the runtime from the extension (`.sh`/`.bash`, `.zsh`, `.fish`, `.applescript`, `.py`, `.js` as node). `__MACOSX/` and hidden files are skipped.
- Imported commands get fresh ids. Incomplete ones and exact copies of commands already in the list are left out, and a dialog says how many were added, skipped as invalid and skipped as duplicates.

## Script editor

The editor is a plain `<textarea>` over a highlighted copy of its text (`src/renderer/code-editor.js`), so typing, undo and selection stay native; the line numbers sit in a gutter next to it. Highlighting uses Prism, vendored in `src/renderer/vendor/` (`npm run vendor`, versions in `VERSIONS.json`), with one grammar per runtime.

## Settings

The settings view ends with three sections, in this order: **Data** (every place the app keeps files, each with _Show in Finder_), **Uninstall** and **About** (version and build). App-specific settings (Open at login) go above them.

Uninstall only works in the packaged app: a development run disables the button and the main process refuses. It asks with a native dialog (Cancel is the default), removes the login item, moves every location to the Trash in one dated folder and quits.

## Testing

`npm test` runs `node --test "test/**/*.test.js"`: unit tests of the helpers and the runner. There are no end-to-end tests, by decision: the risky logic (quoting, runtimes, the admin wrapper, the runner) is kept in tested helpers and covered by unit tests. `.husky/pre-push` and CI both run `npm run ci`.

## Screenshots

`npm run screenshots` regenerates `docs/screenshots/<view>.png` (Commands, Edit, History, run details, Settings) without showing a window. The app runs with `APP_HEADLESS=1` and an isolated data folder in `tmp/screenshots-data`, filled with made-up commands, runs and output. The script loads before `index.js` (`NODE_OPTIONS=--require`) and stubs the IPC handlers that would show real paths, the real build or the real login item. The window renders at 2x (`--force-device-scale-factor=2`) with scrollbars hidden, so the images look the same on any display and pointer. Run it after every UI change and commit the new images.
