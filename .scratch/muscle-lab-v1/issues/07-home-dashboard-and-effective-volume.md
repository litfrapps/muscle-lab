# 07: Home Dashboard & Monday–Sunday Effective Volume

**What to build:** A real, high-contrast `Home` dashboard giving lifters an immediate snapshot of their training week: a prominent Quick Start CTA (or Resume Active Session CTA when one is live), current local Monday–Sunday Effective Volume summary with Muscle Group drill-down, real weekly Session stats and recent Personal Records, recent Completed Sessions, and intentional empty states on first launch.

**Blocked by:** 03: Core Active Session Logger (Start, Log Sets, Finish & Discard), 04: Gym Intelligence (Ghost Values, Rep-Typo Guard & Live PRs)

**Status:** ready-for-agent

- [ ] Pure domain Effective Volume calculation aggregates completed Working Sets, Failure Sets, and Dropsets inside the local calendar half-open week window `[Monday 00:00:00.000, next Monday 00:00:00.000)`—crediting `1.0` per Primary Muscle and `0.5` per Secondary Muscle while excluding Warmup Sets everywhere.
- [ ] `Home` displays a prominent `>= 52px` primary CTA to start a new Active Session (or resume the live Active Session if one exists), plus the `Settings` header trigger.
- [ ] `Home` presents real weekly Effective Volume summary with interactive Muscle Group drill-down, real weekly Session stats (Sessions completed this week, training consistency, recent PR highlights), and recent Completed Sessions using `tabular-nums` numerals.
- [ ] When zero Completed Sessions exist, `Home` renders an intentional empty state guiding the lifter directly to start a Session or open Settings for Legacy Import.
- [ ] Pure domain tests verify Monday/Sunday boundary edge cases (including Sunday 23:59:59.999 and local timezone boundaries), `1.0`/`0.5` Muscle Group weighting, and Warmup Set exclusion.
- [ ] Verified in local web preview on mobile and desktop viewports, plus `type-check`, `lint`, and automated tests passing.
