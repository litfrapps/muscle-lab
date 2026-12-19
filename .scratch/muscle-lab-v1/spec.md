# Muscle Lab v1 Specification

Status: ready-for-agent

## Problem Statement

Lifters tracking hypertrophy training in the gym face recurring friction with cloud-tethered or web-wrapped apps: slow launches when gym signal is poor, mandatory accounts and sync conflicts that risk losing logged Sets, WebView keyboard and scroll bugs during one-handed entry, missing crash resilience when the OS reclaims background processes mid-Session, and fragmented history when bringing over training data from older loggers like legacy Hypertrophy Lab, Hevy, or Strong.

## Solution

Muscle Lab v1 (the initial release of the ground-up v2 rebuild succeeding legacy Hypertrophy Lab per ADR-0001) is a local-only, high-contrast obsidian-and-crimson Android app with a local web preview mode for fast UI verification, engineered for one-handed gym-floor speed. Every valid Set commits immediately to an on-device relational database so OS restarts never lose an Active Session. Lifters get muted Ghost Values from their prior Completed Session, automatic per-Exercise Rest Timers with best-effort local notifications, live Estimated 1RM (E1RM) and Personal Record (PR) recognition, a Rep-Typo Guard, a 317-item Built-in Exercise catalog with Custom Exercises, 12 Starter Templates plus custom Routines, Monday–Sunday Effective Volume tracking, searchable Progress charts with Session editing, full version-2 Native Backup export/restore, and additive Legacy Import from legacy v1 JSON and Hevy/Strong CSV files.

## User Stories

### Active Session & Gym-Floor Logging

1. As a lifter, I want to start an empty Active Session with one tap from Home or the Workout tab, so that I can begin logging immediately without picking a Routine first.
2. As a lifter, I want to start an Active Session from any saved Routine or Starter Template with pre-populated Exercise Entries and target Set counts, so that my planned training loads in one tap.
3. As a lifter, I want at most one Active Session to exist at any time, so that I cannot accidentally fork two conflicting in-progress Sessions.
4. As a lifter, I want every valid Set edit and completion toggle to persist immediately on device, so that an OS background kill, reboot, or crash never loses my Active Session.
5. As a lifter, I want to resume my Active Session directly upon reopening the app or tapping the persistent mini Active Session bar docked on Home, Exercises, and Progress, so that I can check charts or browse Exercises mid-Session without losing my place.
6. As a lifter, I want to see live elapsed Session duration in both the Active Session header and the persistent mini Active Session bar, so that I always know how long I have been training.
7. As a lifter, I want to add Exercises to an Active Session via fast fuzzy search, remove an Exercise Entry, and reorder Exercise Entries, so that I can adapt to busy gym equipment on the fly.
8. As a lifter, I want to add, edit, complete, uncomplete, and delete Sets inside an Exercise Entry using one-handed touch targets at least 44px tall (including Add Set, Complete Set, and Rest Timer `+15s` / `Skip`), so that logging between Sets is fast and error-free.
9. As a lifter, I want to tag each Set as a Working Set, Warmup Set, Failure Set, or Dropset via opaque, high-contrast pills (`Working`, `W`, `F`, `D`), so that preparatory work is excluded from analytics while intense Working Sets are accurately distinguished.
10. As a lifter, I want to enter non-negative decimal weights (allowing `0` for bodyweight Exercises) and positive integer reps with appropriate numeric keypads while partial text remains editable without losing focus or being hidden behind the Android keyboard, so that typing loads feels native and reliable.
11. As a lifter, I want uncompleted Sets to display muted Ghost Values from the most recent Completed Session for the same Exercise and Set index, so that I immediately know the exact weight and reps to beat without extra taps.
12. As a lifter, I want to switch the weight unit (`kg` or `lbs`) on an Exercise Entry without silently altering numbers I already typed, and configure my default unit globally in Settings while preserving the exact unit logged on each Exercise Entry, so that mixed imperial/metric gym equipment stays accurate.
13. As a lifter, I want the Rep-Typo Guard to warn me before committing an implausible rep count (extreme absolute reps or a sharp jump relative to comparable Sets in the same Exercise Entry) with a haptic warning and options to fix or override, so that fat-fingered inputs never corrupt my E1RM or Personal Records.
14. As a lifter, I want an optional Session note collapsed by default to a single subtle row in the Active Session header, so that the logging screen stays uncluttered while still letting me jot down cues or fatigue notes in one tap.
15. As a lifter, I want finishing an Active Session to require at least one completed Set (prompting clearly if none exist), drop uncompleted placeholder Sets, record duration, convert the Active Session atomically into a Completed Session, cancel any active Rest Timer notification, and present a clear completion summary, so that my training history stays clean.
16. As a lifter, I want to discard an Active Session behind a destructive confirmation dialog (also cancelling any scheduled Rest Timer notification), so that accidental starts can be cleared without leaving empty history entries or stale alerts.

### Automatic Rest Timer & Notifications

17. As a lifter, I want marking a Set complete to start an automatic Rest Timer using my last-used rest duration for that specific Exercise (falling back to my global default of 120 seconds), so that compound and isolation Exercises automatically rest for appropriate durations.
18. As a lifter, I want to adjust an Exercise's rest duration, extend the running Rest Timer (`+15s`), reduce/reset it, or skip it with one tap (minimum 44px controls) and light tactile feedback, so that I stay in control of pacing.
19. As a lifter, I want the Rest Timer to persist its absolute end timestamp and active notification identifier on device rather than relying on an in-memory tick counter, so that remaining time and alert cancellation stay exact across app backgrounding, screen locks, and OS restarts.
20. As a lifter, I want the Rest Timer visible both as an inline animated progress bar on the active Exercise Entry card and mirrored in the persistent mini Active Session bar, so that I see remaining rest regardless of which primary tab I open.
21. As a lifter, I want a best-effort local Android notification scheduled on a dedicated high-priority sound/vibration channel when a Rest Timer starts, and automatically cancelled or replaced when I extend, reset, skip, discard, finish the Session, or restore a Native Backup, so that I get alerted even with my screen locked without stale notifications firing later.
22. As a lifter, I want the app to degrade gracefully to an accurate in-app timer, completion banner, chime, and haptic alert if Android notification permission is denied, so that Rest Timers remain fully usable without nagging.

### Live Progression, E1RM & Personal Records

23. As a lifter, I want completing a qualifying Set to evaluate live Personal Records against all prior Completed Sessions for that Exercise, distinguishing `1RM PR` (heavier 1–2 rep Set) and `Rep PR` (higher Estimated 1RM or higher bodyweight reps), so that overload milestones are recognized immediately.
24. As a lifter, I want Warmup Sets and Exercises with no qualifying prior history (including history containing only Warmup Sets) to never trigger a Personal Record badge, so that PR celebrations remain meaningful.
25. As a lifter, I want immediate gold visual highlighting, a success haptic, and an optional subtle chime (respecting Settings) whenever I hit a Personal Record, so that beating my previous best feels rewarding in the moment.
26. As a lifter, I want non-bodyweight Estimated 1RM computed via the Epley formula rounded to one decimal place (and equal to weight for single-rep Sets) with consistent unit conversion across `kg` and `lbs`, so that cross-unit historical PR comparisons stay exact.

### Routines & Starter Templates

27. As a lifter, I want to browse 12 read-only Starter Templates bundled with the app and launch an Active Session from any of them, so that I can start structured hypertrophy training immediately.
28. As a lifter, I want to create, edit, reorder Exercises within, duplicate (including cloning from a Starter Template), and delete custom Routines where each Exercise stores a target Working Set count, so that my personal training structure is reusable.
29. As a lifter, I want to save the structure of a Completed Session or Active Session as a new custom Routine, so that an improvised Session can become reusable in one step.

### Exercise Catalog & Custom Exercises

30. As a lifter, I want to browse 317 Built-in Exercises with preserved canonical IDs, Primary Muscle, Secondary Muscles, equipment metadata, and bodyweight flags, so that standard hypertrophy Exercises work seamlessly with backups and imports.
31. As a lifter, I want instant typo-tolerant fuzzy search (Damerau-Levenshtein matching plus aliases) combined with Muscle Group, equipment, and favorites filters, so that I can find any Exercise in seconds with one hand.
32. As a lifter, I want to star or unstar favorite Exercises and have favorites surface cleanly via filter or priority, so that my staple Exercises are always at the top.
33. As a lifter, I want to create and edit Custom Exercises with a name, Primary Muscle, zero or more Secondary Muscles, equipment type, and bodyweight toggle, so that gym-specific machines and variations are first-class citizens.
34. As a lifter, I want deleting a Custom Exercise to archive it instead of hard-deleting it, so that it disappears from logging pickers while remaining discoverable in Progress analytics and keeping every historical Exercise Entry and Effective Volume total intact.

### Home Dashboard & Effective Volume

35. As a lifter, I want the Home tab to show a real dashboard with a prominent Quick Start CTA (or Resume Active Session CTA when one is live), current local Monday–Sunday Effective Volume summary, real Session stats (Sessions this week, consistency, recent PRs), and recent Completed Sessions, so that I see my actual training status at a glance.
36. As a lifter, I want to drill into Effective Volume by Muscle Group for the current local Monday–Sunday week (crediting 1.0 per Primary Muscle and 0.5 per Secondary Muscle on qualifying Working, Failure, and Dropsets while excluding Warmup Sets), so that I can balance weekly hypertrophy stimulus across Muscle Groups.
37. As a lifter, I want empty states on Home, Exercises, and Progress when no Completed Sessions exist yet to guide me directly toward starting a Session or importing history, so that first launch feels intentional rather than blank.

### Progress Analytics, Calendar & History Editing

38. As a lifter, I want to search and select any Exercise (including archived Custom Exercises that have history) on the Progress tab to inspect its all-time best PR, Estimated 1RM trend, load/rep progression via a clean SVG chart with tap-to-inspect data points, and chronological Exercise Entry history, so that I can verify progressive overload over time.
39. As a lifter, I want a Session calendar view highlighting days with Completed Sessions and letting me inspect any Completed Session's full Exercise Entries, Sets, duration, and note, so that I can review training adherence and past days quickly.
40. As a lifter, I want to edit or delete a Completed Session (adjusting Sets, weights, reps, categories, notes, or Exercise Entries) and have all Progress charts, Personal Records, Ghost Values, and weekly Effective Volume recompute accurately, so that post-Session corrections are easy.

### Settings, Native Backup, Legacy Import & CSV Export

41. As a lifter, I want a Settings screen reachable from the Home header to configure preferred weight unit (`kg` default, `lbs` switchable), global default Rest Timer duration (`120s` default), sound chime toggle, and haptics toggle, so that the app matches my gym preferences.
42. As a lifter, I want to export a version-2 Native Backup JSON file containing all persisted Sessions, Routines, Custom Exercises (including archived ones), favorite Exercise IDs, per-Exercise rest durations, and Settings, so that I own a complete portable copy of my data.
43. As a lifter, I want to restore a version-2 Native Backup JSON file with strict schema validation and an explicit destructive confirmation explaining that restore replaces all current on-device data atomically (discarding any current Active Session and cancelling its Rest Timer notification), so that switching phones or recovering from loss is safe and predictable.
44. As a lifter, I want to run an additive, duplicate-checked Legacy Import for both legacy Hypertrophy Lab v1 JSON exports and Hevy/Strong CSV files—with a clear pre-import summary showing Sessions, Sets, duplicates skipped, and unmapped Exercises that will be saved as Custom Exercises—so that I can bring over my existing training history without duplicating Sessions, Routines, or Custom Exercises.
45. As a lifter, I want legacy Routines imported without explicit target Set counts to default to 3 target Working Sets per Exercise, so that imported Routines are immediately runnable.
46. As a lifter, I want to export all completed Sets from Completed Sessions as an RFC 4180 CSV spreadsheet compatible with Excel and Google Sheets, so that I can run custom external analysis anytime.

### Delivery, Web Preview & Release Pipeline

47. As a developer and lifter, I want a seeded in-memory web preview mode behind the same repository interface, so that all screens and flows can be verified rapidly in a desktop/mobile browser without maintaining a parallel browser SQLite engine.
48. As a developer and lifter, I want fast commit/PR CI checks (type-check, lint, automated tests) separated from tag-triggered and manually dispatchable signed release APK builds that run full checks, source release notes from the changelog, and publish an `arm64-v8a` R8-minified APK with strictly increasing version codes and a stable release asset filename, so that upgrades install cleanly over older APKs without wiping on-device SQLite data.

## Implementation Decisions

### Platform, Navigation & Visual System

- **Local-Only Expo Android Architecture (ADR-0001):** Build with Expo, React Native, Expo Router, and strict TypeScript under Android package `com.litfrapps.musclelab`. Keep Android Auto Backup (`allowBackup="true"`) enabled as a passive OS safeguard alongside explicit Native Backup export/restore. Never hand-edit native Android/iOS project directories; configure native settings exclusively via Expo app config or config plugins.
- **Navigation Shell:** Implement a 4-tab bottom navigation shell (`Home`, `Workout`, `Exercises`, `Progress`), a `Settings` screen pushed from the `Home` header, and a persistent mini Active Session bar docked directly above the bottom tab bar whenever an Active Session exists and the user is on `Home`, `Exercises`, or `Progress`.
- **Custom Obsidian/Crimson UI Primitives & Charts (ADR-0004):** Dark-only v1 using custom `StyleSheet` primitives driven strictly by centralized design tokens (obsidian ground `#08080A`, stepped charcoal surfaces, 1px borders, `#FF1E27` crimson accent, gold PR highlight, green completion, and opaque amber/orange/violet Set category treatments for `W`, `F`, `D`). Zero Material/Paper wrappers, zero hard-coded hex values in feature screens, zero background gradients or ambient glows.
- **Typography & Tabular Numerals:** Centralize font families (`Barlow Condensed` for display/headers/large metrics, `Plus Jakarta Sans` for body/inputs) in a single token module so future tuning (such as testing `Orbitron` on the wordmark) requires one edit. Enforce `tabular-nums` on every weight, rep, E1RM, tonnage, and Rest Timer readout.
- **Motion, Gestures, Haptics & Audio:** Run UI transitions (`transform` and `opacity`) on the UI thread with `react-native-reanimated` alongside `react-native-gesture-handler`, respecting system Reduced Motion. Render an inline animated Rest Timer progress bar on the active Exercise Entry card and enforce minimum 44px touch targets on primary logging and timer actions (`Add Set`, `Complete Set`, `+15s`, `Skip`). Use `expo-haptics` for Set completion (medium impact), PR achieved (success notification), Rep-Typo Guard / destructive confirms (warning notification), and timer steppers (light impact), plus lean `expo-audio` chimes gated by Settings.
- **SVG Progress Charts:** Build custom `react-native-svg` line/point progression charts with tap-to-inspect callouts for E1RM and load/rep history, omitting heavy pan/zoom gesture engines in v1.

### Persistence & Repository Seam

- **Normalized SQLite Behind One Repository Seam (ADR-0002):** Define a single thin repository contract (`MuscleLabRepository`) covering Active Session lifecycle, per-Set mutations, persisted Rest Timer state (end timestamp + active notification ID), Completed Session CRUD/queries, Routines, Custom Exercises (with archive flag), favorites, per-Exercise rest preferences, Settings, transactional Native Backup replace-all, and transactional additive Legacy Import.
- **SQL Executor Boundary:** Separate the SQLite repository and its versioned database schema upgrade runner from the concrete SQLite binding via a minimal SQL executor interface. Production Android binds `expo-sqlite`; automated tests bind Node's built-in `node:sqlite` (`:memory:`).
- **Database Integrity & Crash Resilience:** Enable SQLite foreign keys and versioned schema upgrades. Enforce at most one `in_progress` Active Session at the database level (via partial unique index). Commit every valid Set mutation (finite weight `>= 0`, positive integer reps `>= 1`) immediately; keep invalid or half-typed numeric input text in local UI state until valid so crashes never corrupt stored numbers or drop committed Sets.
- **Session Finalization Semantics:** Finishing an Active Session requires at least one completed Set (otherwise prompting to complete a Set or discard), removes uncompleted placeholder Sets, records final duration, transitions the Session atomically to `completed`, and clears persisted Rest Timer state.
- **Web Preview Adapter:** Provide a seeded in-memory repository adapter implementing the exact `MuscleLabRepository` contract for local web preview mode, containing realistic Completed Sessions, Routines, Custom Exercises, and PR history for visual QA.

### Pure Domain Modules

- **Framework-Free Domain Layer:** Keep all calculation, catalog, search, Rest Timer state transition, and backup/import parsing modules free of React Native, Expo, and SQLite imports so they execute directly under Node's test runner.
- **Frozen Built-in Catalog & Templates:** Port all 317 Built-in Exercises (preserving canonical IDs, Muscle Groups, equipment, bodyweight flags, and search aliases) and all 12 Starter Templates from legacy Hypertrophy Lab so historical backups and imports resolve reliably.
- **Fuzzy Search & Filtering:** Port Damerau-Levenshtein fuzzy search, token normalization, equipment matching, Muscle Group filters, and favorites filtering for the Exercise catalog. Archived Custom Exercises are excluded from logging pickers and default catalog browsing, while remaining queryable in Progress analytics and historical Sessions.
- **Progression & Volume Rules:**
  - **Estimated 1RM (E1RM) & Units:** Epley formula `weight * (1 + reps / 30)` rounded to 1 decimal place (`weight` when `reps === 1`; `0` for non-positive inputs). Unit conversions use `1 kg = 2.20462 lbs` / `1 lb = 0.453592 kg` rounded to 1 decimal place, and historical comparisons evaluate values after conversion/rounding into the target unit. Switching an Exercise Entry's unit updates its unit label without mutating already-typed numeric Set values.
  - **Personal Records (PR):** Computed strictly against prior Completed Sessions; Warmup Sets and Exercises with no qualifying non-Warmup prior Sets never earn PRs. Bodyweight Exercises compare strictly on reps (`Rep PR`). Loaded Exercises recognize `1RM PR` (`reps <= 2` and weight strictly greater than the all-time previous best weight across qualifying prior Sets) and `Rep PR` (E1RM strictly greater than the all-time previous best E1RM). If both occur in one Exercise Entry, a `1RM PR` is retained only if its weight strictly exceeds the `Rep PR`'s weight; otherwise the `1RM PR` is dominated.
  - **Effective Volume:** Local calendar half-open week window from Monday 00:00:00.000 (inclusive) to the next Monday 00:00:00.000 (exclusive) so Sunday late-night fractional seconds are always counted. Credits 1.0 set to each Exercise's Primary Muscle and 0.5 set to each Secondary Muscle per completed Working Set, Failure Set, or Dropset; excludes Warmup Sets everywhere.
  - **Ghost Values:** Resolved per Exercise and 0-based Set index from the most recent Completed Session containing that Exercise (taking the last matching Exercise Entry if the Exercise appeared more than once in that Session), considering only completed Sets and converting into the current Exercise Entry's unit if needed; if no completed Set exists at that index, no Ghost Value is displayed.
  - **Rep-Typo Guard:** Evaluated when marking a Set complete (or editing reps on an already-completed Set) before committing completion and PR evaluation, with an option to fix or override. Flags absolute extremes (`reps >= 50`, or `reps >= 40` when `weight > 0`) and relative outliers against comparable Sets in the same Exercise Entry (matching weight within `max(0.5, weight * 0.05)`, preferring non-Warmup Sets): triggers when prior max reps `<= 6` and entered reps `>= 15`, or when entered reps `>= 2.5x` prior max reps with an absolute delta `>= 8`.
- **Rest Timer State Machine (ADR-0003):** Model Rest Timer transitions purely around a persisted absolute end timestamp and active notification identifier, emitting explicit schedule, replace, or cancel notification intents. Production wires those intents to `expo-notifications` on a dedicated high-priority Android channel with graceful fallback when `POST_NOTIFICATIONS` is denied. Per-Exercise rest duration persists automatically whenever changed or used. Any timer reset, extend, skip, Session finish, Session discard, or confirmed Native Backup restore cancels stale scheduled notifications.

### Data Portability Contracts

- **Native Backup (Version 2 JSON):** Version-2 JSON archive identifying Muscle Lab, backup version `2`, export timestamp, Settings, favorite Exercise IDs, per-Exercise rest durations, Custom Exercises (including archived records), Routines, and all persisted Sessions (`completed` plus at most one `in_progress`). Restore strictly validates schema version, field types, and the single-`in_progress` Active Session invariant before executing inside one database transaction after explicit user confirmation; any existing local Active Session and scheduled Rest Timer notification are cancelled and replaced atomically.
- **Legacy Import (v1 JSON & Hevy/Strong CSV):**
  - Accepts legacy Hypertrophy Lab v1 JSON exports (Sessions and optional Routines) and RFC 4180 CSV files matching Hevy/Strong headers with alias matching against Built-in Exercises.
  - Additive only: never deletes existing Muscle Lab data. Deduplication keys are scoped by import source (v1 JSON vs CSV) using source Session IDs and deterministic content fingerprints (timestamp + normalized Exercise Entry / Set signature) so re-importing the same file skips already-imported Sessions without cross-source collisions.
  - Re-importing also deduplicates Routines (by normalized name and Exercise/Set structure) and reuses matching existing Custom Exercises (by case-insensitive normalized name) instead of creating duplicates.
  - Unmapped Exercise names auto-create active Custom Exercises (with sensible default Muscle Group metadata editable later) rather than failing or dropping Sets.
  - Legacy Routines missing per-Exercise target Set counts default to 3 target Working Sets.
  - Returns a pre-commit preview summary (new Sessions, Sets, duplicates skipped, new Custom Exercises, new Routines) before committing inside one atomic transaction.
- **CSV Export:** Exports all completed Sets from Completed Sessions as RFC 4180 CSV with escaped fields (`Date`, `Session ID`, `Duration (Seconds)`, `Exercise ID`, `Exercise Name`, `Set Order`, `Weight`, `Unit`, `Reps`, `Category`, `Notes`).

### CI/CD & Release Signing (ADR-0005)

- **Split Workflows:**
  - Fast CI runs on every push and pull request (~30s): type-check, lint, and automated tests.
  - Release APK workflow triggers on semver tags (`v*`) and manual workflow dispatch (accepting an explicit release version/tag input when dispatched manually).
- **Signed Release Pipeline:** Run full type-check, lint, and automated tests before building, derive `versionName` from the release tag/input and a strictly increasing Android `versionCode`, configure release signing from repository secrets without committing keystores, build a signed `arm64-v8a` R8-minified APK, and publish a versioned GitHub Release with notes sourced from the repository changelog and constant asset filename `muscle-lab.apk` (no rolling `latest` tag).

## Testing Decisions

### What Makes a Good Test

Tests verify observable external behavior at module and persistence boundaries—not internal helper structure, React component internals, or private SQL formatting. Every test case encodes a real lifter invariant or regression scenario (such as crash-safe Active Session persistence, Warmup exclusion, PR dominance, cross-unit conversion, duplicate Legacy Import idempotency, and archive-on-delete history preservation) and uses canonical `GLOSSARY.md` terminology.

### Confirmed Testing Seams

1. **Repository Contract Seam (`node --test` — Primary Automated Seam):**
   - A single behavioral contract test suite executed against both adapters implementing `MuscleLabRepository`:
     - **SQLite adapter** bound to Node's built-in `node:sqlite` (`:memory:`), running real versioned database schema upgrades, foreign-key enforcement, single-Active-Session DB constraint checks, crash-safe per-Set commits, persisted Rest Timer state, atomic Active Session → Completed Session finalization (dropping uncompleted Sets), Completed Session editing/deletion, Custom Exercise archive-on-delete, transactional Native Backup replace-all (including invalid multi-Active-Session rejection), and idempotent additive Legacy Import.
     - **Seeded in-memory web adapter**, verifying full behavioral parity with the SQLite contract.
2. **Pure Domain Seam (`node --test` — Framework-Free Business Rules):**
   - Direct behavioral tests covering: E1RM and unit conversion, `1RM PR` / `Rep PR` / dominance / Warmup / Warmup-only-history / bodyweight rules, Monday–Sunday half-open Effective Volume (1.0 Primary / 0.5 Secondary / Warmup exclusion), Ghost Value resolution (including multi-entry and missing-index edge cases), Rep-Typo Guard absolute and relative thresholds, fuzzy Exercise search + 317 Built-in Exercise / 12 Starter Template catalog invariants, Rest Timer timestamp & notification-intent state transitions, Native Backup v2 validation/round-trip, Legacy Import v1 JSON + Hevy/Strong CSV parsing/aliasing/source-scoped deduping/Custom Exercise & Routine reuse, and CSV export escaping.
3. **UI & Device Verification Boundary (No Jest/RNTL Snapshot Tests in v1):**
   - **Web Preview Verification (automated browser walkthrough against local web preview):** Mobile-viewport-first then desktop walkthrough of all 4 tabs (`Home`, `Workout`, `Exercises`, `Progress`), `Settings`, persistent mini Active Session bar visibility rules, Active Session logging (Ghost Values, opaque Set categories, Rep-Typo Guard, inline animated Rest Timer), Routine creation/launch, Exercise search/Custom Exercise archive + Progress discoverability, Progress SVG chart tap inspection, Session calendar/edit, and Backup/Import UI.
   - **Physical Android APK Checklist (Manual Gate Before `v*` Release Tags):** Signed APK upgrade-over-install preserving existing SQLite data, locked-screen Rest Timer notification (permission granted and denied fallback, plus stale-notification cancellation), Android numeric keyboard scroll/focus ergonomics, haptics, and audio chimes.

### Prior Art

Legacy Hypertrophy Lab already maintains `node --test` suites for core calculations, PR dominance edge cases, Rep-Typo Guard thresholds, Exercise fuzzy search, equipment filtering, favorites, Sessions, and Hevy CSV importing. Relevant v1 domain edge cases will be ported and expanded into Muscle Lab's pure domain and repository contract suites (excluding dropped cloud sync, feedback, and deferred body-metrics suites).

## Out of Scope

### Deferred to v1.1+

- Body Metrics tracking (bodyweight logs, BMI, height conversions).
- Plate calculator and warmup ramp calculator.
- Supersets and circuit grouping inside an Active Session.
- Exercise photos, GIFs, or video demonstrations.
- Automated progressive overload coach recommendations.
- Custom Kotlin Android Foreground Service for a live lock-screen chronometer.
- Light theme toggle.
- Companion Vercel marketing/download website (only after the v1 APK is polished).

### Permanently Dropped

- Cloud authentication (Clerk) and user accounts.
- Remote databases (Supabase), background sync queues, conflict resolution, and tombstones.
- In-app Feedback submission forms and About/marketing pages.

## Further Notes

- **Keystore Custody:** Generate the Android release `.jks` keystore once locally, back it up securely outside GitHub, and configure the 4 signing secrets before cutting the first `v*` tag so every subsequent APK release upgrades cleanly in place without wiping SQLite data.
- **SQLite Upgrade Verification:** Any future release that adds a SQLite schema upgrade must be tested by installing the newly signed APK directly over the previous release APK on a physical Android device.
- **Typography Flexibility:** Because font families live in one centralized token module, experimenting with `Orbitron` on the app wordmark or tuning condensed display metrics can be done safely without touching feature screens.
- **Real-Device Rest Timer Check:** Per ADR-0003, test locked-screen Rest Timer reliability on physical Android hardware under Doze before deciding whether optional `SCHEDULE_EXACT_ALARM` opt-in is warranted in v1.1+.
- **Post-v1 / Later Catalog Curation (User Note):** Prune the excessive 317 Built-in Exercise catalog down to a tighter, curated set of common hypertrophy Exercises when appropriate (after core v1 / Legacy Import are wired so removed legacy IDs resolve cleanly via aliases or Custom Exercises without interfering with Ticket 02).
