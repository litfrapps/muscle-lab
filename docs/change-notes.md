# Muscle Lab change notes

## 2026-12-21 — Ignore local design assets in Git

**User request.** Ignore the `assets/` folder so its contents are not committed or pushed.

**User preference.** Keep `assets/muscle_lab_logo_black.png` and `assets/muscle_lab_logo_transparent.png` tracked because `app.json` and `src/app/(tabs)/index.tsx` require them for app/APK builds; ignore everything else in `/assets/`.

**Implemented.** Added `/assets/*` with negation rules for those two logo PNGs in `.gitignore` above the `# @generated expo-cli` section.

**Verified.** Confirmed with `git check-ignore --no-index -v` that teaser/PSD files match `/assets/*` and both logo PNGs match their negation rules. `git status --short` shows zero `assets/` entries and `git ls-files assets` still lists both logos.

## 2026-12-21 — Remove prebuilt routines

**User request.** Show only personal routines in Workout, reversing the earlier decision to keep 12 starter templates. Commit pending app, documentation and project rule changes separately. Leave the design assets and reference files untracked.

**Implemented.** Removed the bundled routines and the Starter Templates section. Saved copies, imported routines, workout history and the exercise library remain intact. The templates were bundled in code, so no database changes were needed for removal.

**Verified.** Type-check, lint and 83 tests passed. The SQLite and memory tests check that the routine list starts empty and saved routines can still be edited and launched. Device verification is pending.

**2026-12-21 follow-up.** The user requested a push to GitHub. The ten project commits through `54e74bf` are on `main`. Design assets and references remain local.

## 2026-12-21 — Trim Exercises and verify Hypertrophy Lab imports

**User request.** Remove the CUSTOM tag in reference 02, keep common exercises in the library, and list newly created custom exercises after imports. Check Hypertrophy Lab exports against the supplied backup and verify the workout history in Muscle Lab.

**Implementation choices.** Kept 120 of 317 built-ins covering all muscle groups and 12 starter templates. The edit pencil and bodyweight label remain. The SQLite upgrade and native restore retain referenced former built-ins as editable exercises with their original IDs and muscle data. Imports reuse known exercises and list new ones after saving. Unrecognized names without catalog metadata get an editable muscle estimate. Reference backup JSON is ignored by Git.

**Integrity.** The v1 importer checks declared totals and log ownership, keeps historical names, routine names, exercise notes, source log IDs and original set numbers, and uses sequential display numbers. Lab CSV reads exercise IDs and durations in seconds. Hypertrophy Lab’s Data Management JSON includes saved routines. The dashboard JSON omits the saved routine list. CSV omits routine names, log IDs and separate note fields.

**2026-12-21 follow-up.** The user asked where to download JSON. Hypertrophy Lab disables its Import & Backup menu on both mobile and desktop. Use Home (Dashboard on desktop) → Recent Sessions → Export to Muscle Lab beside Full history. This downloads all loaded sessions without the saved routine list. No app changes requested.

**Verified.** Ran the original exporter locally, compared the supplied v1 file and fresh JSON and CSV imports with SQLite after reopening, then exported and restored a native backup. All 47 sessions, 314 logs and 644 sets matched the workout data in the file. All 52 exercises resolved, including 11 new custom exercises. Repeat imports skipped all 47 sessions. Repeated source records were retained. Type-check, lint and 84 tests passed. Checked import, repeat preview, Exercises and Progress in the mobile-width web preview. Live account completeness and physical Android behavior remain unverified.

## 2026-12-21 — Put Start Workout in the Home weekly grid

**User request.** Replace the standalone Start Session button with Start Workout in the top-left tile. Put a weekly stat beside it and the remaining tiles below so the weekly card is useful directly from Home.

**Implemented.** The tile switches to Resume Workout during a live workout. Training days opens this week’s completed workouts. Muscle coverage lists trained and untrained groups. Working sets shows counts by exercise without counting warmups or adding secondary muscle credit twice. The expandable Effective Volume bars remain immediately below the grid for visual comparisons.

**Implementation choice.** Training days uses the seven-day calendar week. Muscle coverage uses all 13 catalog groups, including those trained indirectly. Neither figure is a prescribed goal.

**Verified.** Type-check, lint, and 78 tests passed. Checked the aligned grid, all three empty-week detail views, and starting and resuming the same workout in the local web preview. Android device verification remains pending.

## 2026-12-20 — Make Home’s “This week · Mon–Sun” card more useful

**User request.** The card currently shows two static counts, Completed Sessions and Training days. Prioritize what lifters can do from the card. A visual redesign is secondary.

**Follow-up preference.** The user often checked the previous app’s “Volume Set” view to compare muscles at a glance. Preserve that visual comparison when considering replacements for Total Workouts, This Week, Exercise Used, and Volume Set.

**Status.** Eight initial interaction ideas and alternative Home metrics are under discussion. No feature has been selected or implemented.

## 2026-12-20 — Remove tinted panels and matching outlines

**User request.** The red discard prompt in `.scratch/references/01.jpg` looked generic and AI-generated. Avoid thin colored outlines around a faint fill of the same color throughout the app, even when the fill is technically opaque.

**Implemented.** The [design guide](../DESIGN.md#1-aesthetic-direction) now records this preference. Discard and archive prompts use charcoal panels with red action text. Selected filters use solid white, favorites use gold stars, and completed sets use green or gold checks. The mini session bar, error messages, and workout summary use neutral surfaces.

**Related fixes.** The workout summary now fits narrow screens. Missing set values get an inline explanation, and custom exercise errors stay visible when the form is scrolled.

**Verified.** Type-check, lint, and 78 tests passed. Checked web previews at 320, 390, and 1366 px. The updated Android APK still needs a build and device check.

## 2026-12-20 — Keep project context across conversations

**User request.** Record what needed changing and why so future sessions can build on earlier feedback.

**Implemented.** [AGENTS.md](../AGENTS.md#project-history) directs future sessions to read and maintain this file. [CHANGELOG.md](../CHANGELOG.md) remains the release history.

## 2026-12-20 — Share project instructions with Gemini CLI

**User request.** Keep Gemini and Codex aligned on change history, coding practices, and response style.

**Implemented.** [GEMINI.md](../GEMINI.md) imports [AGENTS.md](../AGENTS.md) so both tools use the same project history and design rules. The user's global instructions for both tools already include matching Ponytail and ADHD guidance.

**2026-12-21 follow-up.** Fixed UTF-8 em-dash mojibake in global `~/.gemini/GEMINI.md` and updated `AGENTS.md` to reference both `app.json` and `app.config.js` (since `app.config.js` wraps `app.json` for release APK builds). Confirmed `~/.codex/AGENTS.md` and `~/.codex/config.toml` align with Gemini's global rules and trust `muscle-lab`.
