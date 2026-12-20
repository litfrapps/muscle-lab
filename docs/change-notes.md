# Muscle Lab change notes

## 2026-12-21 — Routine exercise drag handle and trash remove button

**User request.** Update the New/Edit Routine modal (reference `06.jpg`) to put a drag/reposition handle on the left, keep `− N Sets +` centered in the middle, and convert Remove to an icon button on the right (choosing X or trash).

**Implemented.**
- Replaced the `↑` and `Remove` buttons in `src/components/Routines.tsx` with a left `GripVertical` drag handle (built with `PanResponder`, locking sheet scroll during drag and deferring reorder until release) and a right `Trash2` icon button (matching `ActiveSessionView`, `ExerciseEntryCard`, and `SetRow`, since `X` is used for closing modals and clearing search).
- Centered the `− N Sets +` stepper in a single non-wrapping row sized to fit down to 320 px width (44 px minimum touch targets, neutral charcoal button with danger icon color per `DESIGN.md`).
- Added an optional `scrollEnabled` prop to `Sheet` in `src/components/Controls.tsx` so dragging locks the modal `ScrollView`.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` (87 tests) passed. Browser verification at `http://localhost:8082` was blocked because Chrome remote debugging (`DevToolsActivePort`) was unavailable; manual browser and physical Android drag testing are pending.

## 2026-12-21 — Fix Ponytail audit nice-to-haves

**User request.** Fix the nice-to-have items (13–15) from `/ponytail-audit`.

**Implemented.**
- Loaded `repository.getFavoriteExerciseIds()` in `src/components/SessionDetail.tsx` and passed them to `ExercisePickerModal` so starred favorites appear when editing completed sessions (item 14).
- Cleared `dbPromise` on rejection in `src/data/expo-sqlite-executor.ts` and added `retry` recovery in `RepositoryProvider`/`ActiveSessionProvider` so transient SQLite startup failures can recover all consumers (item 15).
- Item 13 (stale timer flash on new workouts) was already resolved by keying `ActiveSessionView` on `activeSession.id` in the previous change.

**Pre-push review fixes.** Kept pending session notes until writes succeed and awaited in-flight saves before Finish; serialized `updateSessionNote` through SQLite's transaction queue; made mixed-unit `recentPRs` independent of entry order (ignoring warmup-only units); restricted blur snap-back in `SetRow` to completed sets; bounded native `Animated.timing` rest-bar updates to 450 ms ticks from `useRemaining`; and clamped legacy `defaultRestSeconds` reads to `1–3600` (with Settings `−15s` clamping down into range).

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` (87 tests) passed. Browser QA at `http://localhost:8082` (390×844) confirmed all 5 seeded favorites appear at the top with gold stars and under the Favorites filter inside Progress → Edit Session → Add Exercise with zero console errors. Physical Android testing of SQLite open recovery is pending.

## 2026-12-21 — Fix 5 Ponytail audit should-fixes

**User request.** Fix all 5 should-fix items (8–12) identified by `/ponytail-audit`.

**Implemented.**
- Removed direct dependencies on `react-native-gesture-handler`, `react-native-reanimated`, and `react-native-worklets`: replaced `GestureHandlerRootView` with `View` in `src/app/_layout.tsx` and replaced Reanimated in `src/components/RestControls.tsx` with built-in `Animated.timing` (respecting reduced motion via `AccessibilityInfo`). Note: transitive resolution via Expo Router's drawer layout remains in `package-lock.json` and Android autolinking.
- Made `updateSessionNote` return `Promise<void>` with a direct SQL `UPDATE` (no transaction or 3-table re-hydration) and debounced Session note saves (`300 ms`, flushing on blur, unmount, and before Finish; canceled on Discard).
- Moved duplicated `validateWeightUnit` and `validateSettingsUpdate` into `src/domain/sessions.ts` and imported them in both `sqlite-repository.ts` and `memory-repository.ts`.
- Split the live Active Session logger out of `src/app/(tabs)/workout.tsx` into `src/components/ActiveSessionView.tsx` keyed by `activeSession.id`, initializing `elapsedSeconds` from `session.startedAt` so new sessions start at `00:00`.
- Deleted dead `isSetCompleteable` (and its test) and un-exported `isValidSetCategory` in `src/domain/sessions.ts`.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` (87 tests) passed. Exported both web and Android Expo bundles cleanly without the three removed native packages. Verified Workout start timer, Rest Timer shrinking progress bar, immediate Finish flushing a typed Session note (`Tempo 3-1-1 pause`) into Progress, and desktop layout at `http://localhost:8082` with zero console errors or `useNativeDriver` warnings. Physical Android testing is pending.

## 2026-12-21 — Fix 7 Ponytail audit must-fixes

**User request.** Fix all 7 must-fix items identified by `/ponytail-audit`.

**Implemented.**
- Kept archived custom exercises in `WorkoutScreen`'s lookup map via `listCustomExercises({ includeArchived: true })` so existing routines and active sessions retain muscle labels and bodyweight behavior (`ExercisePickerModal` still hides archived items).
- Synced invalid or blank completed-set inputs back to saved `set.weight`/`set.reps` on blur and before uncompleting in `SetRow`.
- Lowercased CSV `Unit` values with a clean `Invalid CSV weight unit.` error, and rounded/clamped Hevy `end_time - start_time` durations to nonnegative integer seconds in `legacy.ts`.
- Surfaced startup storage and repository load errors in a global alert banner from `ActiveSessionProvider` (removing the duplicate error banner in `ExercisesScreen`).
- Rewrote `recentPRs` in `volume.ts` as a single oldest-to-newest pass with per-exercise best tracking in both `kg` and `lbs`, grouping repeated entries per session and returning up to the 3 newest PRs.
- Aligned the 3600s `defaultRestSeconds` cap in `validateBackup` (`.max(3600)`) and disabled/clamped the Settings `+15s` button at `3600`.
- Excluded archived custom exercises from the `Exercises` subtitle favorite count so it matches the Favorites filter.

**Verified.** Added unit tests in `src/domain/backup.test.ts` and `src/domain/volume.test.ts`. `npm run type-check`, `npm run lint`, and `npm test` (88 tests) passed. Verified Home, Workout (completed-set clear/decimal blur and direct uncomplete snap-back), Exercises (archive favorite count), Settings (`+15s`/`−15s`), and desktop layout at `http://localhost:8082` with zero console or storage errors. Physical Android testing is pending.

## 2026-12-21 — Implement Muscle coverage on Home

**User request.** Implement the approved B map and C rows with the revised spacing and shared focus colors, commit the changes separately and push to GitHub.

**Implemented.** The Muscle coverage tile opens the interactive map and exercise breakdown using completed sessions. Last 7 days opens by default as in the preview and spans today plus the preceding six local dates. This week and All time are also available. Tonnage uses logged weight times reps in the preferred unit. The weekly tile and Effective Volume chart retain secondary credit. The sheet reports direct work separately. The SVG paths and their MIT notice are in `src/components/anatomy.ts`. The comparison and reference screenshots stay local.

**Verified.** Type-check, lint and 86 tests passed. Expo exported the web and Android bundles. Checked the built web app at 320, 390 and 468 px, including the expanded Chest row, All time totals and muscle selection. Physical Android testing is pending.

## 2026-12-21 — Compare three volume distribution designs

**User request.** Keep the visual comparison and interactions from references 03 and 04. Use Impeccable to explore three designs in the browser before choosing one.

**Preview.** The local comparison in `.scratch/volume/index.html` shows A (focus bars), B (interactive front and back muscle map) and C (training split with region filters). The three periods use shared sample data. The seven-day example matches the reference totals of 42 sets and 24,000 kg. The map uses [react-native-body-highlighter](https://github.com/HichamELBSI/react-native-body-highlighter) paths with the MIT notice in `anatomy.js`.

**Implementation choices.** Percentages count direct working sets once. Expanded rows show secondary work separately and credit half a set toward effective volume. “No direct sets” avoids labeling indirectly trained muscles as untouched. Focus bands are illustrative. No design has been selected or applied to the app.

**Verified.** Checked the comparison in Chrome and rendered previews at 320, 390 and 1366 px. Browser checks passed for period changes, exercise details, muscle selection, region filtering, reset, close and reopen.

**2026-12-21 follow-up.** The user chose B for its clear, interactive muscle map and preferred C’s compact share and set rows. They requested a browser preview first. B now opens by default with C’s single-line rows and region colors. The map still shows focus levels. Tapping a row highlights that muscle and expands its exercises. Removed the redundant caption in single-design views to leave more room for rows. Verified the combined layout and interactions at 320 and 390 px. The native app is unchanged pending review.

**2026-12-21 row spacing.** Reference 05 showed the muscle name and chevron against the highlighted edges and a combined heading above misaligned values. The user wanted more inset, less space after Hamstrings and clear numeric columns. B and C now share a grid with separate centered Share and Sets headings, 10–12 px side padding aligned with expanded details, and an 18 px chevron. The whole row remains tappable. Browser checks at 320, 390 and 468 px verified all 13 rows, including a 7–10 px gap after Hamstrings and matching header and value centers.

**2026-12-21 color key.** The user asked what the colors mean in the combined preview. Confirmed the map shows share of direct sets and the bars identify body regions. The focus thresholds are preview choices, not training recommendations. No UI changes requested.

**2026-12-21 focus colors.** The user wanted stronger differences from low to high on the map and a clearer purpose for the bar colors. In B, the map and bars now share a scale based on direct set share. Light is pale peach, moderate is coral and high is crimson. Muscles without direct work stay gray with an empty track. Selection adds a white outline so the focus color stays visible. Bar length still compares direct sets with the leading muscle. C retains its regional colors. Browser checks at 320, 390 and 468 px confirmed that the legend, map and bars agree for all 13 groups across all three periods. Preview only.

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
