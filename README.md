<div align="center">

<img src="./icons/app-icon.png" alt="Do Your Job icon" width="160" height="160">

# Do Your Job 💻

**Runs your saved commands from the macOS menu bar.**

Save the commands you run again and again, then start them from the tray icon with one click, no Terminal needed.

<!-- prettier-ignore-start -->
[![github-ci](https://github.com/piecioshka/do-your-job/actions/workflows/ci.yml/badge.svg)](https://github.com/piecioshka/do-your-job/actions/workflows/ci.yml)
![version](https://img.shields.io/badge/version-0.1.0-orange.svg)
[![Platforms](https://img.shields.io/badge/platforms-macOS-lightgrey?logo=apple)](#requirements-)
[![Electron](https://img.shields.io/badge/Electron-45-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](https://piecioshka.mit-license.org)
<!-- prettier-ignore-end -->

</div>

## Features ✨

- ▶️ One click in the menu bar runs a saved command _(no Terminal window)_
- 🧰 Many runtimes _(bash, zsh, sh, fish, AppleScript, JavaScript for Automation, python3, node, or your own interpreter)_
- 🔐 Run as administrator _(the native macOS password dialog, the password is never stored)_
- 🛑 Stop a running command from the tray _(also admin ones, with one more password prompt)_
- 🧭 Your login shell's `PATH` _(Homebrew tools work, even though the app starts without it)_
- 🔔 Notification when a run ends _(name, result and the last line of output)_
- 📜 History of the last 50 runs _(full stdout and stderr, exit code and duration)_
- ✏️ Add, edit, reorder and delete commands in a window _(no config files)_
- 🚀 Open at login _(on by default)_
- 🗂️ Settings that list every place the app keeps files on disk _(each with Show in Finder)_
- 🗑️ Uninstall from the settings _(moves the app and all its data to the Trash in one dated folder)_
- 🏷️ Version and build always visible _(top bar and About)_

## Requirements 💻

- macOS 12 Monterey or later, on Apple Silicon or Intel

## Installation 📦

Download the `*.dmg` for your Mac (`arm64` for Apple Silicon, the one without an architecture for Intel) from the [latest release](https://github.com/piecioshka/do-your-job/releases/latest), open it and drag **Do Your Job** to Applications.

### Opening on macOS

The app is not notarized by Apple, so macOS blocks the first launch:

1. Open **Do Your Job** from Applications, then close the warning.
2. Open **System Settings** > **Privacy & Security**, scroll down and click **Open Anyway** next to Do Your Job.
3. Confirm with **Open**.

Or, from the Terminal:

```bash
xattr -dr com.apple.quarantine "/Applications/Do Your Job.app"
```

macOS remembers the choice, so later launches start normally.

## Contributing 🛠️

Building from source, tests and releases are described in [CONTRIBUTING.md](CONTRIBUTING.md).

## License 📄

[The MIT License](https://piecioshka.mit-license.org) @ 2026
