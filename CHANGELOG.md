# Changelog

All notable changes to HydroLauncher are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [0.2.8] — 2026-12-05

### Added
- Background installation job queue: up to 2 concurrent jobs, per-instance serialization, pause/resume/cancel/retry, and persisted `jobs.json` history across restarts.
- Update channels (`stable`, `beta`, `alpha`) with update preview, SHA-1 file verification, and protection against overwriting locally modified mods.
- System RAM-based memory recommendation and detected Java runtime picker in instance settings.
- Storage breakdown report by category/instance and safe cache/log cleanup (`cleanupStorage`).
- Drag-and-drop import with content inspection (`.mrpack`, HydroLauncher `.zip`/folders, Prism/MultiMC folders and `.zip`, worlds, resource packs, and `.jar` mods).
- Headless `hydro-cli` binary supporting `instances`, `storage`, `cleanup`, `inspect`, `import`, and `export` with `--json`, `--data-dir`, `--name`, and `--instance`.
- Microsoft OAuth sign-in (Xbox Live / XSTS / Minecraft Services), CSRF `state` validation, incognito auth window, automatic token refresh, and 3D skin/cape manager (`SkinsPage`).
- `cargo clippy --all-targets -- -D warnings` check in CI and expanded backend/CLI/frontend unit test suites.

### Changed
- Switched default interface language to English (`en`) across backend defaults, UI fallbacks, and system tray menu.

### Fixed
- Positioned `ToastHost` cleanly below the top-right RAM bar on `HomePage` and switched toast cards to an opaque surface so underlying controls never overlap or bleed through.
- Drag-and-drop `.zip` HydroLauncher archives now route to archive import instead of folder import; Prism `.zip` archives are supported cleanly.
- Cached `AppState.settings` resolution and automatic `JobsRegistry` reload on startup and `dataDir` changes.
- Strict single-segment path validation and bounded ZIP extraction across instance, mod, backup, and drop services.
- Correct 32-bit Mojang `VarInt` encoding/decoding, `evaluate_rules` last-matching-rule-wins ordering, legacy Forge/NeoForge profile merging, Minecraft `1.20+` Quick Play gating, and clean process pipe teardown.
- Safe atomic Horizon binary updates, tag isolation during legacy migration, and staged Adoptium JDK downloads without duplicate requests.
- Cross-process advisory file locks in `json_store`, self-deadlock fixes in `modrinth_service` / `horizon_mods_service`, non-blocking `rfd::FileDialog` wrappers via `spawn_blocking`, SemVer pre-release comparisons, IPv6/port validation in `server_ping_service`, and PNG `IHDR` validation in `skin_service`.
- Frontend state and UX fixes across `SelectMenu`, `ModsPage`, `InstanceModsModal`, `InstanceSettingsModal`, `CreateInstanceModal`, `SettingsPage`, `HomePage`, `SkinsPage`, `QuickAccountModal`, `InstancesPage`, `DownloadsButton`, `App.tsx`, Zustand stores, i18n, and dev `mock.ts`.

## [0.2.7] — 2026-11-17

### Added
- Custom per-instance artwork (12 gradient backgrounds and item icons with randomization and deterministic defaults).
- Artwork preserved on create, edit, duplicate, export, and import.

### Changed
- Redesigned Home voxel island scene with pre-baked 2x canvas and hardware-composited parallax.
- Removed expensive backdrop blur from canvas overlay cards while keeping glass transparency and highlights.
- Switched project license from MIT to GNU GPL v3.0 only and documented Modrinth icon attribution in `THIRD_PARTY_NOTICES.md`.
- Enforced `cargo fmt` and `--all-targets` checks in CI.

### Fixed
- Atomic instance slot reservation across launch, deletion, duplication, export/import, mods, and world backups.
- Locked and atomic JSON stores with `.bak` recovery and quarantine for corrupted files.
- Complete install markers, bounded `.mrpack` extraction, safe launch argument quoting, classifier-based native extraction, timeout-guarded Java probing, process-tree termination on stop, and RU/EN localization fixes.

## [0.2.6] — 2026-11-15

### Added
- Linux x86_64 (`.deb`, `.AppImage`) and universal macOS (`.dmg`) release builds.
- Automatic Microsoft Edge WebView2 bootstrapper check in the Windows installer.

### Changed
- Parallelized 3-platform release workflow with automated `SHA256SUMS.txt` digest generation.

## [0.2.5] — 2026-11-15

### Fixed
- Directory removal before updating `instances.json` on delete, runtime locks during destructive actions, quit confirmation when games are running, streaming SHA-1 calculation, and `worlds-cache.json` stamp caching.

### Added
- File-backed `logs/latest.log` and `previous.log`, world backups & auto-backup retention, full `.zip` instance export/import, GitHub issue templates, drag-and-drop import, tray/desktop notifications, and server status ping.

## [0.2.0] — 2026-11-15

### Fixed
- Resilient chunked HTTP downloader with retries, `429`/`5xx` backoff, and SHA-1 verification, parallel modpack downloads, crash classification vs normal exit, window minimize-on-launch restoration, and GitHub API caching.

### Security
- Added CSP, `https`-only external link validation, and centralized `config/endpoints.rs`.

### Added
- System tray icon & menu, Worlds tab, instance duplication, `.mrpack` export, crash report modal, Horizon cache cleanup, RU/EN language switcher, Vitest/Rust unit tests, and GitHub Actions CI.

## [0.1.1] — 2026-11-15

### Added
- Quiet launcher update checker, installed Horizon tag indicator, and automated Windows release workflow (`v*` tags).

### Fixed
- Per-tag Horizon binary/prepared isolation, activity-sorted Home dock, and automatic legacy Horizon migration.

## [0.1.0] — 2026-11-14

Initial public release.

### Added
- Isolated Java Edition (Vanilla, Fabric, Forge, NeoForge, Quilt) and `.mrpack` instances.
- Native Horizon (Rust) engine support.
- Modrinth & Horizon mod catalogs with SWR caching.
- Offline profiles, Adoptium Temurin auto-download, Quick Play, per-instance console, and 3 Liquid Glass themes.

[0.2.8]: https://github.com/nnnegrvpeni-lang/HydroLauncher/releases/tag/v0.2.8
[0.2.7]: https://github.com/nnnegrvpeni-lang/HydroLauncher/releases/tag/v0.2.7
[0.2.6]: https://github.com/nnnegrvpeni-lang/HydroLauncher/releases/tag/v0.2.6
[0.2.5]: https://github.com/nnnegrvpeni-lang/HydroLauncher/releases/tag/v0.2.5
[0.2.0]: https://github.com/nnnegrvpeni-lang/HydroLauncher/releases/tag/v0.2.0
[0.1.1]: https://github.com/nnnegrvpeni-lang/HydroLauncher/releases/tag/v0.1.1
[0.1.0]: https://github.com/nnnegrvpeni-lang/HydroLauncher/releases/tag/v0.1.0
