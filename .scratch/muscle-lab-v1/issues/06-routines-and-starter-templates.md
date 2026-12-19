# 06: Routines & 12 Starter Templates

**What to build:** Structured training templates and reusable custom Routines on the `Workout` tab. Lifters can browse 12 read-only Starter Templates bundled with the app, create/edit/reorder/delete custom Routines where each Exercise stores a target Working Set count, duplicate a Starter Template into an editable Routine, save any Active Session or Completed Session as a new Routine, and launch an Active Session from any Routine or Starter Template in one tap.

**Blocked by:** 03: Core Active Session Logger (Start, Log Sets, Finish & Discard)

**Status:** done

- [x] All 12 read-only Starter Templates from legacy Hypertrophy Lab are bundled, reference valid canonical Built-in Exercise IDs, and include explicit target Working Set counts per Exercise.
- [x] Lifters can create, edit, reorder Exercises within, duplicate (including cloning any Starter Template), and delete custom Routines with per-Exercise target Working Set counts persisted via `MuscleLabRepository`.
- [x] Launching an Active Session from any Routine or Starter Template pre-populates its ordered Exercise Entries and target number of placeholder Sets (with source Routine name recorded on the Session), while still enforcing at most one Active Session at a time.
- [x] Lifters can save the Exercise and Set structure of an Active Session or Completed Session as a new custom Routine in one step.
- [x] Pure domain tests verify all 12 Starter Templates reference valid Built-in Exercises; repository contract tests verify Routine CRUD, ordering, target Set counts, and Session launch across SQLite and in-memory adapters.
- [x] Verified in local web preview on mobile and desktop viewports, plus `type-check`, `lint`, and automated tests passing.
