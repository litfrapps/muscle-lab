# 04: Gym Intelligence (Ghost Values, Rep-Typo Guard & Live PRs)

**What to build:** Real-time progressive overload intelligence layered directly onto the Active Session: muted Ghost Values from the most recent Completed Session, a Rep-Typo Guard catching fat-fingered rep counts before commit, and live Estimated 1RM (E1RM) and Personal Record (`1RM PR` and `Rep PR`) detection with immediate gold visual feedback, haptics, and optional chime.

**Blocked by:** 03: Core Active Session Logger (Start, Log Sets, Finish & Discard)

**Status:** ready-for-agent

- [ ] Uncompleted Sets display muted Ghost Values resolved per Exercise and 0-based Set index from completed Sets in the most recent Completed Session containing that Exercise (using the last matching Exercise Entry if repeated in that Session), converted into the active Exercise Entry's unit when needed, and omitted when no completed Set exists at that index.
- [ ] Pure E1RM calculation uses the Epley formula (`weight * (1 + reps / 30)` rounded to 1 decimal place; equal to `weight` for 1 rep; `0` for non-positive inputs) and rounds cross-unit conversions (`kg` ↔ `lbs`) to 1 decimal place before PR comparison.
- [ ] Completing a qualifying Set evaluates live Personal Records against all prior Completed Sessions for that Exercise: excludes Warmup Sets and Exercises with no qualifying prior non-Warmup history; compares reps strictly for bodyweight Exercises; recognizes `1RM PR` (`reps <= 2` and weight strictly greater than all-time previous best weight) and `Rep PR` (E1RM strictly greater than all-time previous best E1RM); drops a `1RM PR` when its weight does not strictly exceed a `Rep PR` in the same Exercise Entry.
- [ ] Achieving a Personal Record highlights the Set in PR gold (`pr-gold`), fires a success haptic (respecting Settings), and plays a subtle audio chime via `expo-audio` (respecting Settings).
- [ ] Completing a Set or editing reps on a completed Set runs the Rep-Typo Guard before committing completion and PR evaluation: catches absolute extremes (`reps >= 50`, or `reps >= 40` with `weight > 0`) and relative outliers against comparable same-load Sets (`maxOtherReps <= 6 && reps >= 15`, or `reps >= 2.5x maxOtherReps && reps - maxOtherReps >= 8`), firing a warning haptic and letting the lifter fix or explicitly override.
- [ ] Pure domain tests cover legacy Hypertrophy Lab PR, E1RM, unit conversion, Ghost Value, and Rep-Typo Guard edge cases.
- [ ] Verified in local web preview on mobile and desktop viewports, plus `type-check`, `lint`, and automated tests passing.
