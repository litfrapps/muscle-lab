# 08: Progress Analytics, SVG Charts, Calendar & Session Editing

**What to build:** Complete training history and progressive overload analytics on the `Progress` tab. Lifters can search and inspect any Exercise (including archived Custom Exercises that have historical entries) with its all-time best PR, custom `react-native-svg` E1RM and load/rep progression charts featuring tap-to-inspect points, a Session calendar highlighting training days, full Completed Session detail views, and post-Session editing or deletion that cleanly recomputes all analytics.

**Blocked by:** 03: Core Active Session Logger (Start, Log Sets, Finish & Discard), 04: Gym Intelligence (Ghost Values, Rep-Typo Guard & Live PRs)

**Status:** ready-for-agent

- [ ] Searchable Exercise picker on `Progress` includes all Built-in Exercises, active Custom Exercises, and archived Custom Exercises that have Completed Session history.
- [ ] Selecting an Exercise shows its all-time best Personal Record, chronological Exercise Entry history, and custom `react-native-svg` progression charts (E1RM and top load/reps) with tap-to-inspect data point callouts and zero third-party WebView/Material chart dependencies (ADR-0004).
- [ ] Session calendar highlights every date containing one or more Completed Sessions and lets lifters open any Completed Session to view its date, duration, source Routine name, Session note, Exercise Entries, and Sets.
- [ ] Lifters can edit a Completed Session (updating Sets, weights, reps, categories, notes, or Exercise Entries) or delete a Completed Session behind confirmation, and all Progress charts, Personal Records, Ghost Values, and Effective Volume totals immediately reflect the change.
- [ ] Pure domain tests cover Exercise progression series aggregation and archived Custom Exercise history visibility; repository contract tests verify Completed Session editing, deletion, and cascading cleanup across SQLite and in-memory adapters.
- [ ] Verified in local web preview on mobile and desktop viewports, plus `type-check`, `lint`, and automated tests passing.
