# DESIGN.md — Satu Peta (petaFull)

## Design Direction
- **Identity**: Command-center geospatial & traffic monitoring dashboard for Korlantas (`Satu Peta: Sistem Informasi Geospasial`), following the Figma layout (`data-node-id` references in code).
- **Dials**:
  - **ENERGY 2**: High-clarity operational contrast with official Korlantas navy surfaces (`--bg-base: #041531`, `--bg-surface: #082450`, `--bg-elevated: #0f3469`, `--bg-input: #03122b`), subtle borders (`--border-subtle: #1b4b8a`, `--border-strong: #2b6cb0`), Korlantas gold-yellow accent (`--accent: #ffc61b`, `--accent-hover: #ffd44d`, `--accent-text: #09182a`), and semantic data status colors (`--status-ok: #22c55e`, `--status-warn: #f59e0b`, `--status-danger: #ef4444`).
  - **RHYTHM 1**: Dense, single-viewport operational grid on desktop with clear hierarchy; cards, headers, footers, panels, and modals use solid surfaces (`--bg-surface` / `--bg-base`), reserving subtle gradients only for primary CTA or executive report header.
  - **MOTION 1**: Minimal functional transitions (`prefers-reduced-motion: reduce` respected globally; loading spinner only during active fetch).

## Color Tokens (`:root` in `src/index.css`)
- **Surfaces**: `--bg-base: #041531`, `--bg-surface: #082450`, `--bg-elevated: #0f3469`, `--bg-input: #03122b`
- **Borders**: `--border-subtle: #1b4b8a`, `--border-strong: #2b6cb0`
- **Accent**: `--accent: #ffc61b`, `--accent-hover: #ffd44d`, `--accent-text: #09182a`
- **Text**: `--text-primary: #f4f8ff`, `--text-secondary: #b4d6f4`, `--text-muted: #8ab4e8`
- **Status (data only)**: `--status-ok: #22c55e`, `--status-warn: #f59e0b`, `--status-danger: #ef4444`
- **Map Categories**: POI category colors (wisata, ibadah, obvit, gangguan) are restricted to map pins and legend dots, never used for UI panels or buttons.

## Typography
- **Roboto Condensed**: Primary condensed UI font for dense dashboard headers, KPI values (`tabular-nums`), and map controls where horizontal space is constrained.
- **Roboto**: Neutral sans-serif for map popups (`.cctv-pop`) and tabular data.
- **Plus Jakarta Sans**: Optional alternative selectable via the SuperAdmin header settings.
- **Uppercase Kickers**: Used sparingly on compact table headers and section kickers to separate column labels from data rows.

## Radius & Surfaces
- **Controls & Inputs**: `8px` (`rounded-lg`)
- **Cards & Modals**: `12px` (`rounded-xl`)
- **Status Pills & Nav Tabs**: `9999px` (`rounded-full`)
- **Glassmorphism**: Restricted to the loading overlay (`backdrop-blur`) to keep map and modal layers crisp and legible.
