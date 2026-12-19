# 03: Core Active Session Logger (Start, Log Sets, Finish & Discard)

**What to build:** The core one-handed Active Session logging loop on the `Workout` tab with crash-safe on-device persistence. Lifters can start an empty Active Session, add/remove/reorder Exercise Entries via fuzzy search, log/edit/complete/uncomplete/delete Sets tagged with opaque high-contrast category pills (`Working`, `W`, `F`, `D`), toggle `kg`/`lbs` per Exercise Entry without mutating typed numbers, jot an optional collapsed Session note, navigate to `Home`, `Exercises`, or `Progress` with a persistent mini Active Session bar showing elapsed time, and finish atomically into a Completed Session or discard behind confirmation.

**Blocked by:** 02: Exercise Catalog, Fuzzy Search, Favorites & Custom Exercises

**Status:** ready-for-agent

- [ ] Database constraints enforce at most one `in_progress` Active Session at any time; reopening the app resumes the live Active Session with all previously committed Sets intact.
- [ ] Every valid Set edit (finite weight `>= 0` allowing `0` for bodyweight Exercises, positive integer reps `>= 1`) and completion toggle commits immediately to storage, while half-typed or invalid input remains editable in local UI state without crashing or losing focus.
- [ ] Switching an Exercise Entry's unit (`kg` ↔ `lbs`) updates the entry's unit label without altering already-typed Set numbers, and preserves that unit on save.
- [ ] Each Set supports tagging as Working Set, Warmup Set (`W`), Failure Set (`F`), or Dropset (`D`) with opaque high-contrast pills and `>= 44px` touch targets on Add Set and Complete Set actions.
- [ ] Session note is collapsed by default to a single subtle 1-tap trigger in the Active Session header.
- [ ] A persistent mini Active Session bar docks directly above the bottom tab bar on `Home`, `Exercises`, and `Progress` (never on `Workout` or `Settings`) showing live elapsed time and returning directly to `Workout` on tap.
- [ ] Finishing an Active Session requires at least one completed Set (prompting clearly otherwise), drops uncompleted placeholder Sets, records final duration, transitions atomically into a Completed Session, and shows a completion summary; discarding requires destructive confirmation with a warning haptic.
- [ ] Repository contract tests verify single-Active-Session DB enforcement, crash-safe per-Set commits, atomic finish (dropping unfinished Sets), and discard cleanup across both SQLite and in-memory adapters.
- [ ] Verified in local web preview on mobile and desktop viewports, plus `type-check`, `lint`, and automated tests passing.
