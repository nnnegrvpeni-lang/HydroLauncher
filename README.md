# HydroLauncher

[![Release](https://img.shields.io/github/v/release/nnnegrvpeni-lang/HydroLauncher?label=release&color=b4cdb0)](https://github.com/nnnegrvpeni-lang/HydroLauncher/releases/latest)
[![Build](https://img.shields.io/github/actions/workflow/status/nnnegrvpeni-lang/HydroLauncher/release.yml?label=build)](https://github.com/nnnegrvpeni-lang/HydroLauncher/actions/workflows/release.yml)

Desktop Minecraft launcher built with **Tauri v2 + React 19 + Rust** and a Liquid Glass interface. Supports **Minecraft Java Edition** (Vanilla, Fabric, Forge, NeoForge, Quilt) and the native Rust **Horizon** engine on Windows, Linux, and macOS.

---

## Screenshots

![Home — Night theme](screenshots/home-night.png)

| Instances | Mod Catalog (Modrinth) |
| --- | --- |
| ![Instances](screenshots/instances-night.png) | ![Mod Catalog](screenshots/mods-night.png) |

| Instance Mods | Settings |
| --- | --- |
| ![Instance Mods](screenshots/instance-mods-night.png) | ![Settings](screenshots/settings-night.png) |

<details>
<summary>Other themes (Dusk & Day)</summary>

| Dusk | Day |
| --- | --- |
| ![Home — Dusk theme](screenshots/home-sumerki.png) | ![Home — Day theme](screenshots/home-day.png) |

</details>

_Screenshots captured in HydroLauncher 0.2.7._

---

## Features

- **Isolated Instances** — Separate game directory, worlds, mods, shaders, resource packs, screenshots, and launch settings per instance.
- **Java Edition Mod Loaders** — Automatic installation for **Vanilla**, **Fabric**, **Forge**, **NeoForge**, and **Quilt**.
- **Modrinth Integration** — Browse and install mods, shaders, resource packs, and modpacks (`.mrpack`) with dependency resolution, version switching, and update checks.
- **Horizon Engine (Rust)** — Native launcher runtime without JVM, per-tag binary storage, optional automatic nightly updates, and the Horizon catalog (`.hmod`, `.hnmod`, `.hshader`, `.zip`). Engine binaries depend on platform availability in Horizon releases; Java Edition works on all platforms.
- **Microsoft Accounts & Skins** — Full Microsoft OAuth sign-in (Xbox Live / XSTS / Minecraft Services) alongside offline profiles (`OfflinePlayer:<name>` UUID v3), plus an interactive 3D skin preview and skin/cape management.
- **Automatic Java Detection & Download** — Discovers system and managed JDK/JRE installs or downloads a compatible **Adoptium Temurin JRE** automatically.
- **Per-Instance Log Console** — Live stdout/stderr stream and `logs/latest.log` history with copy and clear controls.
- **Quick Play** — Launch directly into saved worlds or servers from the Home page with server ping, online player count, latency, and favorites.
- **Drag & Drop Import** — Drop `.mrpack`, HydroLauncher `.zip` archives, Prism/MultiMC folders or `.zip`s, worlds, resource packs, or `.jar` mods directly into the window.
- **Background Download Queue** — Up to 2 concurrent jobs with per-instance serialization, pause/resume/cancel/retry, and persisted task history (`jobs.json`).
- **Update Channels & SHA-1 Safety** — `stable`, `beta`, and `alpha` release channels with changelog/size preview and protection against overwriting locally modified files.
- **Storage Management** — Breakdown by category and instance plus safe cache/log cleanup without touching worlds or configuration.
- **Worlds & Backups** — World sizes, screenshots, zip backup history, one-click restore, and optional auto-backup before launch with configurable retention.
- **Duplicate & Export** — Duplicate instances or export to `.mrpack` (Modrinth) and full portable `.zip` archives.
- **Custom Instance Artwork** — Per-instance gradient backgrounds and item icons with randomization.
- **System Tray & Crash Reports** — Minimize/close to tray, native exit/crash notifications, and a crash dialog showing exit code and log tail.
- **Themes & Languages** — Dusk, Night, Day, and System theme sync; instant English and Russian UI switching.
- **Update Checker** — Quiet release check on GitHub linking to the latest release page.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Zustand, Lucide Icons
- **Backend:** Tauri v2, Rust, `tokio`, `reqwest`, `serde`
- **Storage:** Atomic JSON persistence (`write temp + rename` with `.bak` recovery and file locks)

---

## Project Structure

```text
HydroLauncher/
├── index.html                        # Vite entry point
├── package.json                      # Frontend scripts and dependencies
├── LICENSE                           # GNU GPL v3.0 only
├── THIRD_PARTY_NOTICES.md            # Third-party attributions (Modrinth icons)
├── public/instance-icons/            # Instance artwork assets (GPL-3.0, Modrinth)
├── src/                              # Frontend (React + TypeScript)
│   ├── api/                          # Tauri IPC wrappers, events, and browser dev mock
│   ├── components/                   # UI components and modals
│   │   ├── ui/                       # Base primitives (Button, Modal, SelectMenu, Switch, ProgressBar, EmptyState)
│   │   ├── TitleBar.tsx              # Custom titlebar, navigation, account switcher
│   │   ├── ToastHost.tsx             # Toast notifications
│   │   ├── DownloadsButton.tsx       # Background jobs popover
│   │   ├── CrashReportModal.tsx      # Crash dialog with log tail
│   │   ├── CreateInstanceModal.tsx   # Custom, Modrinth modpack, and .mrpack import wizard
│   │   ├── InstanceIcon.tsx          # Instance artwork badge
│   │   ├── InstanceIconEditorModal.tsx
│   │   ├── InstanceModsModal.tsx     # Mods, shaders, resource packs, worlds, screenshots, logs
│   │   ├── InstanceSettingsModal.tsx # Per-instance RAM, Java, args, loader, Horizon binaries
│   │   ├── SkinModel3D.tsx           # Interactive 3D skin viewer
│   │   └── VoxelStageCanvas.tsx      # Home voxel island canvas
│   ├── pages/
│   │   ├── HomePage.tsx              # Featured instance & Quick Play
│   │   ├── InstancesPage.tsx         # Instance grid, filters, quick actions
│   │   ├── ModsPage.tsx              # Modrinth & Horizon catalog
│   │   ├── SkinsPage.tsx             # Microsoft skin & cape manager
│   │   └── SettingsPage.tsx          # Profiles, launch defaults, Java, storage
│   ├── stores/                       # Zustand stores
│   ├── utils/                        # Shared utilities and icon definitions
│   ├── i18n/                         # RU/EN localization dictionaries and helpers
│   └── theme.css                     # Theme tokens and Glass styling
│
└── src-tauri/                        # Backend (Rust + Tauri v2)
    ├── Cargo.toml                    # Rust dependencies
    ├── tauri.conf.json               # Tauri app and bundler config
    └── src/
        ├── config/endpoints.rs       # External API URLs and defaults
        ├── storage/                  # AppPaths, bounded archive helpers, atomic JsonStore
        ├── models/                   # Serializable structs and event payloads
        ├── commands/                 # Tauri IPC command handlers
        ├── services/                 # Download, Java, loaders, auth, skins, Horizon, launch
        └── bin/hydro_cli.rs          # Headless hydro-cli binary
```

---

## CLI

`hydro-cli` shares the same data directory and backend services without a GUI window for scripting and diagnostics:

```sh
# Build
cargo build --manifest-path src-tauri/Cargo.toml --bin hydro-cli

# List instances and inspect storage
hydro-cli instances
hydro-cli storage

# Clean cache or logs safely
hydro-cli cleanup cache
hydro-cli cleanup logs

# Detect archive/folder type
hydro-cli inspect path/to/file.zip

# Import an instance, modpack, world, resource pack, or mod
hydro-cli import path/to/pack.mrpack --name "My Pack"
hydro-cli import path/to/world.zip --instance <id-or-name>

# Export a full instance archive
hydro-cli export <id-or-name> backup.zip
```

Flags: `--json` for machine-readable JSON output (including errors on stderr), `--data-dir <path>` for a custom data root, `--name <value>`, and `--instance <id-or-name>`.

---

## Development

### Prerequisites

- [Node.js](https://nodejs.org/) 20+
- [Rust](https://www.rust-lang.org/) (latest stable)
- System dependencies for [Tauri v2](https://v2.tauri.app/start/prerequisites/):
  - Windows: WebView2 and MSVC Build Tools
  - Linux: `libwebkit2gtk-4.1-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `patchelf`
  - macOS: Xcode Command Line Tools

### Run in Dev Mode

```sh
npm install
npm run tauri dev
```

### Checks & Release Build

```sh
# Frontend type check, production build, and unit tests
npx tsc -b
npm run build
npx vitest run

# Backend formatting, lint, and unit tests
cargo fmt --manifest-path src-tauri/Cargo.toml --all -- --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml

# Package installer / release binary
npm run tauri build
```

---

## Releases

Pushing a `v*` tag triggers [`.github/workflows/release.yml`](.github/workflows/release.yml), building:

- **Windows x64**: portable `.exe`, NSIS setup, and MSI installers
- **Linux x86_64**: `.deb` and `.AppImage`
- **macOS**: universal `.dmg` (Apple Silicon & Intel)

Releases include `SHA256SUMS.txt` checksums. See [CHANGELOG.md](CHANGELOG.md) for release notes.

---

## License & Third-Party Notices

HydroLauncher is licensed under **[GNU General Public License v3.0 only](LICENSE)**.

- **Permitted**: free personal or commercial use, source inspection, modification, and redistribution under the same GPL-3.0 terms with source access preserved.
- **Restrictions**: modified versions cannot be relicensed as proprietary or incompatible licenses. Software is provided "AS IS" without warranty.
- **Trademarks & Services**: HydroLauncher is not affiliated with Mojang Studios or Microsoft. Use complies with respective platform terms (Minecraft EULA, Modrinth, Adoptium, Horizon).
- **Instance Artwork**: icons in `public/instance-icons/` come from Modrinth (GPL-3.0). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and `public/instance-icons/LICENSE`.
