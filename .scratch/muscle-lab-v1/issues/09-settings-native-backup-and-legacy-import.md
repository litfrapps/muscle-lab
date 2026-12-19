# 09: Settings, Native Backup (v2 JSON), Legacy Import & CSV Export

**What to build:** Full user preferences and local data portability on the `Settings` screen. Lifters can configure preferred weight unit (`kg` default, `lbs` switchable), global default Rest Timer duration (`120s` default), sound chime toggle, and haptics toggle; export and atomically restore version-2 Native Backup JSON archives behind destructive confirmation; run an additive, source-scoped deduplicated Legacy Import from legacy Hypertrophy Lab v1 JSON or Hevy/Strong CSV files with a pre-import preview; and export all Completed Sessions as an RFC 4180 CSV spreadsheet.

**Blocked by:** 05: Automatic Rest Timer & Best-Effort Local Notifications, 06: Routines & 12 Starter Templates

**Status:** ready-for-agent

- [ ] `Settings` screen persists preferred weight unit (`kg` / `lbs`), global default Rest Timer duration (`120s` default), sound chime toggle, and haptics toggle through `MuscleLabRepository`, and changes take effect immediately across logging, timers, and analytics.
- [ ] Native Backup v2 JSON export produces a validated version-2 archive containing Settings, favorite Exercise IDs, per-Exercise rest durations, Custom Exercises (including archived records), Routines, and all persisted Sessions (`completed` plus at most one `in_progress`).
- [ ] Native Backup v2 restore strictly validates schema version, field shapes, and the single-`in_progress` Active Session invariant, requires explicit destructive confirmation with a warning haptic, cancels any active local Rest Timer notification, and replaces all on-device data inside one atomic transaction.
- [ ] Legacy Import parses both legacy Hypertrophy Lab v1 JSON exports and Hevy/Strong RFC 4180 CSV files with Built-in Exercise alias matching, shows a pre-commit preview summary (new Sessions, Sets, duplicates skipped, new Custom Exercises, new Routines), and commits additively inside one atomic transaction.
- [ ] Legacy Import deduplication is scoped by import source (`v1-json` vs `csv`) so re-importing the same file skips existing Sessions, deduplicates Routines, and reuses existing Custom Exercises (case-insensitive normalized name) without false collisions; unmapped Exercises become Custom Exercises and legacy Routines without Set counts default to 3 target Working Sets.
- [ ] CSV export outputs all completed Sets from Completed Sessions as properly escaped RFC 4180 CSV (`Date`, `Session ID`, `Duration (Seconds)`, `Exercise ID`, `Exercise Name`, `Set Order`, `Weight`, `Unit`, `Reps`, `Category`, `Notes`).
- [ ] Pure domain tests verify Native Backup v2 validation/round-trip, legacy v1 JSON + Hevy/Strong CSV parsing/aliasing/deduping/Custom Exercise creation/3-set defaults, and RFC 4180 CSV escaping; repository contract tests verify atomic replace-all restore (including multi-Active-Session rejection) and idempotent additive Legacy Import across SQLite and in-memory adapters.
- [ ] Verified in local web preview on mobile and desktop viewports, plus `type-check`, `lint`, and automated tests passing.
