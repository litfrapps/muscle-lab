# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

## Users

General hypertrophy lifters on Android (public indie release distributed via GitHub Releases / Play Store) who log workouts one-handed between sets on the gym floor and track progressive overload over time. Includes returning lifters migrating historical logs from `hypertrophy-lab` v1, Hevy, or Strong.

## Product Purpose

Muscle Lab is a fast, offline-first hypertrophy workout logger and progressive overload tracker (the v2 successor to `hypertrophy-lab`). It exists to let lifters record sets between rest periods without latency, logins, or paywalls, and turn that history into clear weekly volume, muscle coverage, and strength-progression insight.

## Positioning

Strictly local-only by design: zero accounts, zero cloud sync, and zero subscriptions. All workout data lives on-device in SQLite with full user-owned portability via versioned Native Backup JSON and CSV/legacy import-export.

## Operating Context

Used primarily one-handed on Android phones during active gym sessions—often under fatigue, between timed rest intervals, and on screens as narrow as 320 px—and reviewed between sessions for weekly muscle coverage and exercise progression. Built with Expo / React Native (`com.litfrapps.musclelab`); `npm run web` is a local development preview, not a shipping web product.

## Capabilities and Constraints

- **Core workflows:**
  - **Home:** Quick start/resume workout, weekly training days, interactive muscle coverage map and direct/secondary breakdown, weekly working sets, recent Personal Records, and recent Completed Sessions.
  - **Workout:** Start an empty Active Session, manage and launch personal Routines, and log sets live with a persistent mini Active Session bar across tabs.
  - **Exercises:** 120 curated Built-in Exercises plus Custom Exercises, favorites, instant search, and muscle-group/equipment filters.
  - **Progress:** Per-exercise E1RM, load/rep progression charts, all-time PRs, and session history/calendar with completed-session editing.
  - **Settings:** Preferred weight unit (`kg`/`lbs`), default rest duration, sound and haptics toggles, Native Backup v2 export/restore, Legacy Import (`hypertrophy-lab` v1 JSON, Hevy/Strong CSV), and CSV export.
- **Core logging mechanics:** At most one persistent Active Session (survives OS restarts), Ghost Values from the latest matching Completed Session, per-exercise Rest Timers with audio/haptics/notifications, Set categories (`Working`, `Warmup`, `Failure`, `Dropset`), Rep-Typo Guard, and PR detection excluding warmups and first-time lifts.
- **Canonical language:** Follow `GLOSSARY.md` (`Session`, `Active Session`, `Completed Session`, `Routine`, `Exercise Entry`, `Set`, `Effective Volume`, `Direct set share`, `Estimated 1RM`, `Personal Record`, `Native Backup`, `Legacy Import`).
- **Hard constraints:**
  - Strictly offline/local-only—never introduce accounts, cloud sync, telemetry backends, or subscription gates.
  - Built-in Exercise IDs remain frozen for backup and import compatibility; deleting/archiving exercises or routines never breaks historical sessions.
  - Personal routines only (no bundled starter templates).
  - Expo CNG workflow—configure native Android settings via `app.json` / `app.config.js` / config plugins rather than hand-editing `/android`.
- **Open / undecided:** Public release distribution mix (GitHub Releases vs. Google Play Store timing), Play Store listing copy/assets, and whether iOS support will be added later.

## Brand Commitments

- **Name & identifiers:** Muscle Lab (`com.litfrapps.musclelab`, URL scheme `musclelab`).
- **Assets:** `assets/muscle_lab_logo_black.png` (app icon / favicon) and `assets/muscle_lab_logo_transparent.png` (adaptive icon / in-app mark).
- **Voice:** Direct, concise, factual hypertrophy terminology (`GLOSSARY.md`); avoids motivational fluff or unsolicited training prescriptions.

## Evidence on Hand

- `GLOSSARY.md` — canonical domain vocabulary and volume/PR calculation rules.
- `docs/change-notes.md` — dated log of product decisions and implemented changes.
- `assets/muscle_lab_logo_black.png` and `assets/muscle_lab_logo_transparent.png` — tracked brand marks.
- `.scratch/references/muscle-lab-demo-backup-3-months.json` — local gitignored 3-month demo backup (52 sessions, 4 routines, 1,018 sets) for testing analytics.
- **Absences not to fabricate:** No user testimonials, store reviews, ratings, press quotes, pricing tiers, or external benchmark claims exist yet.

## Product Principles

- **Local-first data ownership:** Every workflow runs completely offline with zero accounts, cloud sync, or subscriptions; users can always export, import, and restore their full history.
- **Gym-floor speed:** Minimize taps and cognitive friction while logging between sets, and persist every completed set immediately so interruptions never lose work.
- **Honest training math:** Exclude warmups from volume and PRs, credit primary (1.0) and secondary (0.5) muscles transparently, and display factual counts without invented training targets.
- **Non-destructive history:** Editing, archiving, or deleting exercises and routines preserves past sessions, charts, and backups intact.

## Accessibility & Inclusion

- Minimum 44 px touch targets (52 px for primary CTAs) for reliable one-handed gym-floor use.
- Tabular numerals for all weights, reps, timers, E1RM, and volume readouts; semantic accessibility roles/labels throughout.
- Respect system Reduced Motion preferences and keep all screens usable down to 320 px narrow phone widths.
