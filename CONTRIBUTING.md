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

## Project structure

| Path                                 | What it does                                                                         |
| ------------------------------------ | ------------------------------------------------------------------------------------ |
| `index.js`                           | Electron entry point: app name, isolated data folder, window, tray and IPC           |
| `src/config.js`                      | App name, bundle id, test hooks and paths                                            |
| `src/features/window.feature.js`     | The window: hidden title bar, traffic lights centered in the 40 px top bar           |
| `src/features/tray.feature.js`       | Menu bar icon and its menu                                                           |
| `src/features/settings.feature.js`   | Settings in the main process: app info, locations, Show in Finder, Uninstall         |
| `src/helpers/app-info.helper.js`     | Pure helpers: bundle path, build info, the list of locations, the dated Trash folder |
| `src/helpers/notification.helper.js` | Native notifications                                                                 |
| `src/preload.js`                     | Bridge to the renderer (`window.app`); only requires `electron` (renderer sandbox)   |
| `src/renderer/`                      | The page: top bar with the version, Home and Settings views (`#/settings`), styles   |
| `scripts/build-info.js`              | Writes the commit and its date to `src/build-info.json` for the packaged app         |
| `scripts/install-app.sh`             | Builds and installs the app into `/Applications`                                     |
| `test/`                              | Tests run by `npm test` (Node test runner)                                           |
| `electron-builder.json5`             | Packaging config (ad hoc signing)                                                    |

## Settings

The settings view ends with three sections, in this order: **Data** (every place the app keeps files, each with _Show in Finder_), **Uninstall** and **About** (version and build). App-specific settings go above them.

Uninstall only works in the packaged app: a development run disables the button and the main process refuses. It asks with a native dialog (Cancel is the default), moves every location to the Trash in one dated folder and quits.

## Testing

`npm test` runs `node --test "test/**/*.test.js"`. There are no end-to-end tests. `.husky/pre-push` and CI both run `npm run ci`.
