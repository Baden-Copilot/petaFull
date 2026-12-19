# DESIGN.md — Satu Peta (petaFull)

## Design Direction
- **Identity**: Command-center geospatial & traffic monitoring dashboard for Korlantas (`Satu Peta: Sistem Informasi Geospasial`), following the Figma layout (`data-node-id` references in code).
- **Dials**:
  - **ENERGY 2**: High-clarity operational contrast (dark navy canvas `#031536` with Korlantas yellow `#ffc61b` / `#f7ca17` primary accents and semantic status colors: green `#0ce772` for positive/online, red `#ff6b64` for negative/offline, sky blue `#169ce9` / `#38bdf8` for map & telemetry controls).
  - **RHYTHM 1**: Dense, single-viewport operational grid on desktop with clear hierarchy; gradients reserved for primary active hierarchy (`BTN_PRIMARY` / active tab / active period), while cards, headers, footers, and secondary controls use solid surfaces.
  - **MOTION 1**: Minimal functional transitions (`prefers-reduced-motion: reduce` respected globally; loading spinner only during active fetch).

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
