# HydroLauncher — Development Guide

## Stack & Architecture
- **Desktop shell**: Tauri v2 (`src-tauri/`) + React 19 + TypeScript + Vite + Tailwind CSS v4 (`src/`).
- **Accounts**: Microsoft OAuth (Xbox Live / XSTS / Minecraft Services, skin & cape management) and offline profiles (`OfflinePlayer:<name>` UUID v3). Note: the shared Rust account struct is still named `OfflineAccount` for backward compatibility.
- **Engines**: Java Edition (Vanilla, Fabric, Forge, NeoForge, Quilt) and the native Rust Horizon engine.
- **Headless CLI**: `hydro-cli` (`src-tauri/src/bin/hydro_cli.rs`), sharing the same data directory and backend services.

## Critical Rules
1. **No hardcoded URLs, paths, or personal data**:
   - External URLs live in `src-tauri/src/config/endpoints.rs`.
   - Storage paths live in `src-tauri/src/storage/paths.rs`.
   - Even in `src/api/mock.ts`, never use real usernames, local developer paths, or external URLs (use `example.invalid`).
2. **Code style & comments**:
   - Keep code comments short, natural, and strictly in **English**.
   - Avoid verbose AI-style prose or narrating obvious code ("We do X because Y so that the user..."). Only comment non-obvious invariants, edge cases, or "why" decisions in 1 concise line.
   - Keep documentation (`README.md`, `CHANGELOG.md`), GitHub templates/workflows, and **git commit messages in English**.
3. **Visual Style (Liquid Glass)**:
   - Muted palette (`#121618` / `#1a2123`, accent `#b4cdb0`) and `WorldBackdrop` (`.hl-world`) with `.deck-surface` glass panels.
   - No neon accents, status pills, borders around individual numbers/versions, blinking dots, generic SVG placeholders, or layout shift when switching tabs/filters.
   - Progress and error notifications use `ToastHost.tsx` via `.hl-toast` (opaque surface, not `.deck-surface`) so underlying panels stay readable.
   - **Never use native `<select>` or `<datalist>`**: always use `src/components/ui/SelectMenu.tsx` (portal-based dropdown).
   - **Keep action bars compact**: 2-3 primary text buttons, secondary actions as `IconButton` with `title` and `aria-label` after a divider.
   - Fonts: local `IBM Plex Sans` and `IBM Plex Mono` in `public/fonts/` (`public/fonts/**` is ignored in `vite.config.ts` `server.watch.ignored` to prevent `EBUSY` on Windows).
4. **Minecraft Launch (`mojang_service.rs`, `java_rules.rs`, `launch_service.rs`)**:
   - `collect_classpath` must include both `details.libraries` and `versions/<id>/<id>.jar`.
   - `evaluate_rules` evaluates rules sequentially (last matching rule wins) and rejects optional features (`is_demo_user`, `has_custom_resolution`, `is_quick_play_*`).
   - `VersionSummary` serializes `version_type` as `"type"`, mapped to `type` in `src/api/types.ts`.
   - Every child process (`java.exe`, installers, `horizon-prepare`, `taskkill`) must use `services::process_ext::hide_console` on Windows so no console window flashes over the launcher.
5. **Log Console & Clipboard**:
   - `theme.css` sets `user-select: none` on `body`, so every log output container must include `select-text cursor-text` and a copy button.
6. **Required Verification After Changes**:
   - Frontend: `npx tsc -b`, `npm run build`, and `npx vitest run`.
   - Backend: `cargo fmt --manifest-path src-tauri/Cargo.toml --all -- --check`, `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`, and `cargo test --manifest-path src-tauri/Cargo.toml`.
