<div align="center">

<img src="./icons/app-icon.png" alt="Do Your Job icon" width="160" height="160">

# Do Your Job 💻

**Runs your saved commands from the macOS menu bar.**

Save the commands you run again and again, then start them from the tray icon with one click.

<!-- prettier-ignore-start -->
[![github-ci](https://github.com/piecioshka/do-your-job/actions/workflows/ci.yml/badge.svg)](https://github.com/piecioshka/do-your-job/actions/workflows/ci.yml)
![version](https://img.shields.io/badge/version-0.1.0-orange.svg)
[![Platforms](https://img.shields.io/badge/platforms-macOS-lightgrey?logo=apple)](#requirements-)
[![Electron](https://img.shields.io/badge/Electron-45-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](https://piecioshka.mit-license.org)
<!-- prettier-ignore-end -->

</div>

<!-- ![TODO: hero screenshot](./screenshots/hero.png) -->

<!--
Section order (all desktop apps follow it):
1. Why Do Your Job? 💡 (optional)
2. How it works 🔍 (optional)
3. Features ✨
4. Screenshots 📸 (optional)
5. App-specific sections, e.g. Muscle memory included 🎹 (optional)
6. Requirements 💻
7. Installation 📦 with "Opening on macOS"
8. After-install sections, e.g. Usage 🖱️, Permissions 🔐, Good to know 📝 (optional)
9. Contributing 🛠️
10. License 📄
Badges: CI, release workflow, version (github/v/release for public repos with releases,
a static badge otherwise), platforms, framework, app-specific ones, MIT license.
-->

## Features ✨

- ▶️ Run saved commands from the menu bar _(more coming soon)_
- 🗂️ Settings that list every place the app keeps files on disk, each with _Show in Finder_
- 🗑️ Uninstall from the settings: moves the app and all its data to the Trash _(in one dated folder)_
- 🏷️ Version (`v0.1.0`) and build always visible _(top bar and About)_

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
