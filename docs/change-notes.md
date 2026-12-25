# Muscle Lab change notes

## 2026-12-26 — Finish Nice-to-Have and remaining minor audit fixes

**User request.** Fix all Nice-to-Have items (`#20`) and the 14 smaller issues left out of the `/ponytail-audit` report, verify everything, commit each change into its own unique commit, and push.

**Implemented.**
- **Domain & persistence polish (`src/domain/progression.ts`, `src/domain/analytics.ts`, `src/domain/exercises.ts`, `src/data/node-sqlite-executor.ts`, `src/data/migrations.ts`, `src/utils/appUpdate.ts`):** Raised `highest` E1RM when a heavy 1–2 rep PR beats it so weaker follow-up sets cannot claim `Rep PR`; skipped `0 kg` sets on weighted exercises in `exerciseRepBrackets`; cached per-exercise search strings in a `WeakMap` and switched `damerauLevenshtein` to 3 rolling 1D rows; serialized all `node-sqlite-executor` queries through `txQueue` with guarded `ROLLBACK`; gave `insertCustomExercise` and Migration 6 explicit column lists; added a 15s `AbortController` timeout to `checkForUpdate()`.
- **Workout, gesture & accessibility polish (`src/components/ActiveSessionView.tsx`, `src/components/InteractivePlateCalculator.tsx`, `src/data/useRest.ts`, `src/components/MiniActiveSessionBar.tsx`, `src/components/SetRow.tsx`, `src/components/ExercisePickerModal.tsx`, `src/components/SessionDetail.tsx`, `src/components/Motion.tsx`, `src/app/(tabs)/exercises.tsx`):** Serialized `handleReorder` against rapid-tap races; cleared `removingId` inside the plate snap-back spring completion callback; synced `useRemaining` on timer start/foreground and canceled `MiniActiveSessionBar`'s repeat pulse on unmount; waited for `keyboardDidHide` before measuring `SetRow`'s category popover; moved `ExercisePickerModal`'s `creating` state into its unmounting content component; aligned `SessionDetail`'s archived-exercise bodyweight fallback with `ActiveSessionView`; guarded `AnimatedNumber` against `duration <= 0` and reduced-motion toggles; rendered built-in exercise cards as non-interactive `<View>`s instead of dead TalkBack buttons.
- **Analytics, Home & Measurements polish (`src/app/measurements.tsx`, `src/components/analytics/AnalyticsOverview.tsx`, `src/components/analytics/TelemetryCharts.tsx`, `src/app/(tabs)/index.tsx`):** Preserved 2-decimal `cm` precision in `openEditEntry`, formatted `<0.1 in` bilateral symmetry cleanly, lazily computed Compare labels + switched Compare pickers to horizontal `FlatList`s, derived Overview's bodyweight summary from non-null bodyweight entries via `measurementSeries`, kept 2-decimal tonnage on `WeeklyVolumeChart`, and memoized Home's weekly calculations.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` passed.

## 2026-12-25 — Fix all 7 Should-Fix findings from `/ponytail-audit`

**User request.** Implement all 7 Should-Fix items (`#13`–`#19`) from the `/ponytail-audit` report.

**Implemented.**
- **#13 Analytics performance (`src/domain/analytics.ts`, `src/components/analytics/AnalyticsOverview.tsx`, `src/app/(tabs)/progress.tsx`):** Added single-pass `buildExerciseSeriesMap` used by `overloadRadar` and `exercisePickerSummaries` (replacing up to 260 full-history scans with 1), added `antagonistRatiosFromCoverage` so Overview computes `muscleCoverage` once per window instead of twice, and gated `progress.tsx`'s 60-second `now` refresh to update only when the local calendar date changes.
- **#14 SQLite batch inserts (`src/data/sqlite-repository.ts`):** Added `insertBatch` (chunking up to 800 bind params per multi-row `INSERT`) across `insertData`, `insertEntries`, `writeRoutine`, and `restoreBackup`, reducing 5-year restores/imports from ~31,600 sequential native calls to ~350.
- **#15 Chart labels, hit columns & heatmap empty state (`src/components/analytics/TelemetryCharts.tsx`, `src/components/analytics/LineTelemetryCharts.tsx`):** Added `padRight = 14` and neighbor-label collision suppression to `WeeklyVolumeChart`, replaced overlapping 44px line-chart touch boxes with partitioned full-height touch columns inside a unified `SvgLineChart`, and fixed `ConsistencyHeatmapView` to show its empty-state message when `totalSessions === 0`.
- **#16 Smooth Settings toggles & scoped effects (`src/app/settings.tsx`):** Separated lightweight preference updates from the heavy `busy` banner using optimistic local state + a serialized persistence queue (eliminating the 44px layout bounce and dropped rapid taps), and decoupled `loadAuxiliaryMeta` from settings changes while scoping the Android notification check to `[soundEnabled, hapticsEnabled]`.
- **#17 Missing domain tests (`src/domain/routines.test.ts`, `src/domain/history.test.ts`, `src/domain/rest.test.ts`, `src/domain/backup.test.ts`, `src/domain/measurements.test.ts`, `src/domain/routines.ts`):** Added unit tests covering `validateRoutine`, `fromSession` (plus trimming whitespace routine names), `routineEntries` prototype safety, `editHistory`/`uniqueIds`/`compareSessionsChronologically` edge cases, `validateRest` & expired `extend`, CSV AM/PM & malformed-quote errors, and extracted measurement form parsers.
- **#18 & #19 Deduplication, dead-code removal & file splits (`src/components/Controls.tsx`, `src/components/SettingsModals.tsx`, `src/components/plateGeometry.ts`, `src/components/analytics/LineTelemetryCharts.tsx`, `src/components/analytics/AnalyticsHistory.tsx`, `src/domain/sessions.ts`, `src/domain/measurements.ts`, `src/app/settings.tsx`, `src/app/calculators.tsx`, `src/app/measurements.tsx`, `src/components/InteractivePlateCalculator.tsx`, `src/domain/appUpdate.ts`, `src/domain/plates.ts`, `src/theme/tokens.ts`, `src/theme/motion.ts`, `src/domain/csv-import.ts`, `src/components/RoutineLauncherModal.tsx`):** Consolidated `SegmentedBar` into `Controls.tsx` (removing `CompactSegment` and `calculators.tsx`'s `segMini`), reused `dateKey`/`sessionVolume` in `AnalyticsHistory`, shared 4 session-mutation validation helpers across SQLite and Memory repos, moved pure measurement form parsers out of `src/app/measurements.tsx` into `src/domain/measurements.ts`, extracted `SettingsModals.tsx`, `LineTelemetryCharts.tsx`, and `plateGeometry.ts` (also fixing a duplicated JSX fragment inside `RestoreBackupModal`), and deleted dead exports/styles/tokens (`DEFAULT_APK_URL`, `addPlateToStack`, `removePlateFromStack`, `tokens`, 4 unused `MOTION_*` tokens, `ui.dialogOverlay`, `ui.modal`, dead `csvSet.unit` branch, and unused `KeyboardAvoidingView` in `RoutineLauncherModal`).

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` passed. Physical Android APK checks and browser visual inspection remain manual.

## 2026-12-25 — Fix all 12 Must-Fix findings from `/ponytail-audit`

**User request.** Run `/ponytail-audit` across the repo and then fix all 12 Must-Fix items.

**Implemented.**
- **#1 Restored accidentally reverted fixes (`src/app/calculators.tsx`, `src/app/settings.tsx`):** Restored commit `84448a0`'s hidden-plate removal branch and stable plate IDs when transitioning from Target to Manual mode (so removing from >10-plate targets subtracts one pair instead of dropping hidden plates, and rapid drag-offs keep matching IDs), and restored commit `e5f7d7e`'s `Unavailable` vs `Not asked` Android notification status label.
- **#2 Pinned Android updater APK host (`src/domain/appUpdate.ts`, `src/domain/appUpdate.test.ts`):** Restricted `parseUpdateManifest` `apkUrl` validation to `https://github.com/litfrapps/muscle-lab/releases/download/.../*.apk`.
- **#3 Hardened SQLite transactions & pragmas (`src/data/expo-sqlite-executor.ts`, `src/data/sqlite-repository.ts`):** Enabled `WAL`, `busy_timeout = 5000`, and `foreign_keys = ON` on DB open and inside every `withExclusiveTransactionAsync` connection, and wrapped remaining standalone write methods (`custom_exercises`, `deleted_builtin_exercises`, `body_measurements`, `rest_durations`) in `withTransaction`.
- **#4 & #5 Workout live timer & finish lockout (`src/components/ActiveSessionView.tsx`, `src/components/ExerciseEntryCard.tsx`, `src/components/SetRow.tsx`):** Isolated the 1-second workout clock into `<ElapsedTimer>`, memoized `ExerciseEntryCard`, `SetRow`, `personalRecords`, row callbacks, and RNGH v3 `usePanGesture` config to stop 1Hz full-screen re-renders and native gesture re-registration; tracked deleted Set IDs and pruned stale `failedMutationsRef` entries so deleting a Set/Exercise during an in-flight edit can never block `FINISH`.
- **#6 Eliminated nested `<Modal>` in `SessionDetail` (`src/components/SessionDetail.tsx`, `src/components/SetRow.tsx`):** Added an optional `modalHost` prop on `SetRow` so Set Type and Rep-Typo Guard render inside `SessionDetail`'s `<Sheet overlay>` instead of mounting native `<Modal>` inside `<Modal>` on Android.
- **#7 & #8 Double-tap guards & Restore error handling (`src/components/Routines.tsx`, `src/components/SessionDetail.tsx`, `src/components/CustomExerciseModal.tsx`, `src/app/measurements.tsx`, `src/app/settings.tsx`):** Added imperative in-flight ref guards + disabled states to routine save/start/delete, session edit/delete, custom exercise save/archive, and measurement delete; stopped `Settings.run()`'s `catch` from closing the Restore modal on pre-restore export failure and separated post-`restoreBackup` screen-sync failures from restore failures.
- **#9 Motion primitive reliability & contrast (`src/components/Motion.tsx`):** Added `disabled` reset effects on `PressScale` and `HoldToConfirmButton`, reset hold fill after `onConfirm`, switched `holdingLabel` to high-contrast `colors.inkPrimary`, and added a snap-back safeguard in `DraggableSheetContainer` if `onClose` declines to unmount or the dismiss spring is interrupted.
- **#10 Plate zoom pill & PR shockwave (`src/components/InteractivePlateCalculator.tsx`, `src/components/SetRow.tsx`):** Moved the `"Tap bar for full view"` `<Pressable>` outside `<GestureDetector gesture={stageTap}>` so taps fire once, and moved `overflow: 'hidden'` onto a dedicated `prSweepClip` wrapper so `SetRow`'s expanding gold `prShockRing` is no longer clipped.
- **#11 Routine drag-to-reorder polish & TalkBack (`src/components/Routines.tsx`):** Switched the Edit Routine list to Gesture Handler's `ScrollView`, reset drag shared values in `useLayoutEffect` after commit (removing the 1-frame snap-back flash), truncated `heightsRef` on length changes, added `moveUp`/`moveDown` accessibility actions for TalkBack, and honored `useReducedMotion()` on Routine modals.
- **#12 Persistence & CSV validation (`src/domain/sessions.ts`, `src/domain/history.ts`, `src/domain/csv-import.ts`, `src/data/sqlite-repository.ts`, `src/data/memory-repository.ts`, `src/domain/backup.test.ts`, `src/domain/history.test.ts`, `src/data/repository.contract.test.ts`):** Enforced trimmed/unique IDs in `editHistory` + mapped SQLite cross-session UNIQUE errors to match Memory, validated ISO timestamps on `startActiveSession`/`finishActiveSession`, stripped leading `T` in CSV `timestamp()` so `YYYY-MM-DDTHH:MMZ` imports cleanly, and preserved Hevy/Strong workout `title` in `routineName`.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` passed. Physical Android APK checks (gesture feel, `expo-sqlite` WAL/FK, TalkBack actions, and updater) remain manual.

## 2026-12-25 — Bold & kinetic signature animations (all 5 upgrades)

**User request.** Add all 5 proposed bold/elegant animation upgrades (PR & set-complete moment, rolling telemetry & live bar sweeps, choreographed cockpit transitions & `///` slash wipe, Rest Timer final-5s beat & Hold-to-Discard wipe, and sheet depth scaling) while keeping daily taps crisp and respecting `DESIGN.md` (zero glows/gradients).

**Implemented.**
- **Motion primitives & sheet depth (`src/components/Motion.tsx`):** Added `AnimatedNumber` (cubic ease-out rolling `tabular-nums` numerals), `ChoreoBlock` (staggered cockpit entrance), `HoldToConfirmButton` (Emil Kowalski asymmetric `1.1s` linear fill wipe + `200ms` snap-back with TalkBack activate support), and enhanced `DraggableSheetContainer` with Family/Apple-style depth scale (`0.965 → 1` on enter, `1 → 0.955` on downward drag, subtle `1.012` upward rubber-band stretch). All respect `useReducedMotion()`.
- **PR & Set-Complete signature moment (`src/components/SetRow.tsx`):** Replaced static check icon with an animated SVG stroke-draw checkmark (`strokeDashoffset`), plus a PR-only expanding geometric gold shockwave ring (`scale 0.9 → 1.55`) and angled gold row highlight sweep.
- **Rolling athletic telemetry & live bar sweeps (`src/components/analytics/TelemetryCharts.tsx`, `src/components/MuscleCoverage.tsx`, `src/app/calculators.tsx`, `src/components/InteractivePlateCalculator.tsx`, `src/app/(tabs)/workout.tsx`):** Added baseline-up staggered bar animations (`AnimatedVolumeBar`) + rolling hero readout on `WeeklyVolumeChart`, staggered left-to-right `scaleX` bar sweeps on `MuscleCoverage` period switches, rolling numerals on E1RM & Plate Calculator total load, and staggered count-up stats on `SESSION COMPLETED`.
- **Choreographed cockpit transitions & `///` slash wipe (`src/components/ScreenShell.tsx`, `src/app/(tabs)/progress.tsx`):** Added sequential crimson rule + triple-slash wipe to `SectionRail` and `ChoreoBlock` entrances on Analytics segment switches (`Overview`, `Exercises`, `History`).
- **Rest Timer final-5s beat & Hold-to-Discard (`src/components/RestControls.tsx`, `src/components/Controls.tsx`, `src/components/ActiveSessionView.tsx`):** Added rhythmic per-second scale beat + crimson border/text during the final 5 seconds of Rest Timer, and enabled `HoldToConfirmButton` (`Hold to Discard`) on `ActiveSessionView`'s discard confirmation dialog.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` (164/164) passed. Physical Android release-build feel check and a fresh `/ponytail-audit` session remain for the user.

## 2026-12-25 — App-wide Emil Kowalski design-engineering animations

**User request.** Implement animations across the app using the Emil Kowalski design-engineering philosophy (`emil-design-eng` + `animate-expo`).

**User preferences.**
- **Tactile & livelier** feel: subtle springs on modals, set checks, and panels while staying snappy (`<260ms`).
- Ship all four animation areas in this pass: core tactile primitives & overlays, sliding segmented indicators, gym-floor workout motion, and gesture upgrades (drag-to-dismiss sheets + UI-thread Routine reorder).
- Slide the bottom tab bar's top crimson indicator (`200ms ease-in-out`) while keeping tab screen switches instant (`animation: 'none'`).
- Pair selective `Haptics.selectionAsync()` feedback with sliding segments, tab switches, and gesture snaps (respecting Settings Haptics toggle).

**Implemented.**
- **Motion tokens, haptics & primitives (`src/theme/motion.ts`, `src/utils/haptics.ts`, `src/components/Motion.tsx`):** Added centralized Emil Kowalski curves (`easeOut`, `easeInOut`, `easeSheet`), durations, Apple-style Reanimated spring configs (`tactile`, `check`, `sheet`, `sheetDismiss`, `snap`), shared `projectMomentum` / `rubberband` worklets, `triggerSelectionHaptic`, `PressScale` (`0.97` scale in `120ms` ease-out with `pressRetentionOffset`), `AnimatedDialogCard` (`0.95 → 1` tactile spring + fade), `AnimatedScrim`, origin-aware `AnimatedPopoverCard`, `DraggableSheetContainer` (velocity-projected swipe-to-dismiss with upward rubber-banding and synchronized scrim), and `useSlidingIndicator`. Every animation respects `useReducedMotion()`.
- **Navigation, tab bar & overlays (`src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx`, `src/components/Controls.tsx`, `src/components/MiniActiveSessionBar.tsx`, `src/components/SimulatedDataBanner.tsx`, `src/components/RoutineLauncherModal.tsx`):** Switched stack pushes (`settings`, `measurements`, `calculators`) to reduced-motion-aware native slide with `animationMatchesGesture: true`; locked `<Tabs>` to `animation: 'none'` with a sliding crimson top indicator + selection haptics; upgraded `Action`, `ConfirmDialog`, `AlertDialog`, `RenameSessionDialog`, `RoutineLauncherModal`, and `Sheet` with tactile press/spring/drag-to-dismiss motion; added directional slide+fade enter/exit and subtle live-dot pulse to `MiniActiveSessionBar` and `SimulatedDataBanner`.
- **Sliding segmented indicators (`src/components/analytics/TelemetryCharts.tsx`, `src/app/settings.tsx`, `src/app/calculators.tsx`, `src/components/MuscleCoverage.tsx`):** Added UI-thread sliding pill/underline indicators + selection haptics to `SegmentedBar` (Analytics & Body Measurements), Settings `CompactSegment`, Calculators `E1RM | Plates`, and `MuscleCoverage` period tabs (plus drag-to-dismiss on `MuscleCoverage` and tactile dialogs in Settings and Calculators).
- **Gym-floor workout & Home motion (`src/components/SetRow.tsx`, `src/components/ExerciseEntryCard.tsx`, `src/components/ActiveSessionView.tsx`, `src/components/RestControls.tsx`, `src/app/(tabs)/workout.tsx`, `src/app/(tabs)/index.tsx`):** Added spring completion pop + larger PR pop & PR banner entrance on `SetRow`, origin-aware `SET TYPE` popover scaling from its trigger, `LinearTransition` reflow when adding/deleting sets or reordering exercises, animated Rest Timer picker dialog, celebratory entrance on `SESSION COMPLETED`, and `PressScale` + animated dialogs across Home.
- **Gesture upgrades (`src/components/ExercisePickerModal.tsx`, `src/components/Routines.tsx`):** Upgraded `ExercisePickerModal` to `DraggableSheetContainer` (keeping virtualized `FlatList` rows free of flicker-prone `entering` animations) and replaced `PanResponder` + per-frame React state in `Routines.tsx` with UI-thread Gesture Handler v3 `usePanGesture` + Reanimated neighbor glide and slot-crossing selection haptics.

**Implementation choices.** Attached `DraggableSheetContainer`'s pan gesture to the grabber + header bar so downward swipe-to-dismiss never conflicts with inner `ScrollView` / `FlatList` scrolling; tracked `pressed` state inside `PressScale` so `AnimatedPressable` always receives a static `[resolvedStyle, animatedStyle]` array (Reanimated 4's `createAnimatedComponent` drops function `style` props); switched `ActiveSessionView` from `@react-navigation/native`'s `useIsFocused` to Expo Router's `useFocusEffect` so wake-lock focus tracking matches Expo Router's bundled navigation context; applied `useSafeAreaInsets` inside `Sheet` and `MuscleCoverage` so dimmed scrims cover edge-to-edge; widened `TelemetryCharts` compact `Sets | Tonnage` switch to avoid truncation; and guarded `Routines` drag activation against multi-touch and spliced measured heights on item removal.

**Verified.** `npm run type-check`, `npm run lint` (0 errors, 0 warnings), `npm test` (164/164), and live mobile-viewport (`390×844`) browser inspection across Home, Bottom Tab Bar, Muscle Coverage, Working Sets, Routine Launcher, Analytics, Settings, Calculators, and Active Session (`0` console errors, `0` React/Reanimated/Gesture Handler warnings) all passed. Codex review hit its ChatGPT usage limit (`resets Dec 26, 12:59 AM`); physical Android release-build feel check remains manual.

## 2026-12-25 — Fix web responder warnings on interactive SVG shapes

**User report.** React DOM ignored `onResponderTerminate` on the Analytics Overview muscle map. The user asked to commit and push the fix to GitHub.

**Implementation.** Both muscle maps and the body measurement guide now share `svgPressProps`. On web it uses `onClickCapture` because `react-native-svg` adds native responder props for `onPress` and overwrites `onClick`. Native taps still use `onPress`.

**Verified.** Type-checking, lint and all 164 tests passed. A Node check reproduced the old responder on web paths and lines, verified one click handler and no responder props after the fix, and checked inactive shapes and native prop selection. Browser and device interactions remain unverified.

## 2026-12-25 — Review and split the bundled feature push

**User request.** Review the features pushed together in `07f2d76`, separate them into individual commits and replace the published main branch. The user approved a push with an explicit lease and a local backup.

**Implementation.** Rebuilt the changes from `fd49c28` in dependency order. The first 20 commits end at `cac82cb`, which has the same Git tree as the original bundle. Migration 11 stays together to preserve the schema already installed on devices. The original tip remains on the local branch `backup/pre-split-07f2d76`.

**Review fixes.** Reset screen and session state when switching repositories, preserve hidden plates when removing a pair, keep simulated sessions within the current week at Monday midnight, reject unknown backup import sources while retaining historical keys, and distinguish unavailable notification status from a pending permission request.

**Verified.** Type-checking, lint and all 164 tests passed. A separate check with mocked React hooks reproduced the plate issue and exercised repository switching and the active-session guard. Browser UI and physical Android behavior remain unverified.

## 2026-12-25 — Load Simulated Data sandbox mode

**User request.** Add a "Load simulated data" option in Settings so anyone can explore all Muscle Lab features, then cleanly exit back to their real logs (if any).

**User preferences.**
- Use a pure in-memory sandbox so real SQLite data is never touched and simulated edits vanish cleanly on exit or app restart.
- Show a persistent slim top banner (`SIMULATED DATA · Exit`) across all screens plus an Exit action in Settings.
- Allow entering from Settings (under `Data & backup`) and from Home's empty-state card when 0 sessions are logged.
- Load a rich 12-week dataset anchored to today (50+ sessions, 4 routines, PRs, all set types, notes, custom/deleted exercises, custom rest times, 14 body check-ins, all overload radar bands & rep brackets).
- Block entering simulated mode while a real Active Session is in progress.
- Inherit current user settings (`kg`/`lbs`, `cm`/`in`, etc.) and disable Backup/Restore/CSV Export/Import actions in Settings while exploring simulated data so fake and real data never mix.
- Use `"Load Simulated Data"` / `"Exit"` labels; exit immediately on tap unless a simulated Active Session is running (confirm before discarding it).

**Implemented.**
- **Pure simulated dataset generator (`src/domain/simulated-data.ts`, `src/domain/simulated-data.test.ts`):** Built `createSimulatedBackup(baseSettings, now)` generating a schema-validated Native Backup v2 payload anchored to today's local calendar week (including early Monday morning handling), covering 12 active weeks / 12-week streak, 4 routines, 49–52 sessions across all 12 muscle groups, all 4 set categories, recent PRs, all 5 bench rep brackets, all 3 overload radar bands (progressing, plateau, declining), 1 active + 1 archived custom exercise, 1 deleted built-in exercise, 5 favorites, 5 exercise notes, 3 custom rest timers, and 14 weekly body measurements with left/right/even bilateral symmetry, respecting inherited `kg`/`lbs` and `cm`/`in` preferences.
- **Repository & session sandbox swap (`src/data/RepositoryProvider.tsx`, `src/data/ActiveSessionProvider.tsx`, `src/data/useRest.ts`):** Added `isSimulated`, `enterSimulatedMode`, and `exitSimulatedMode` to `RepositoryProvider` (swapping the active `MuscleLabRepository` to a fresh in-memory repository without mutating real storage and rejecting entry if a real Active Session exists), added `resetForRepositorySwitch` to `useRest` (canceling simulated OS rest alerts and guarding stale reloads), and exposed `isSimulated`, `loadSimulatedData`, and `exitSimulatedData` on `ActiveSessionProvider` (invalidating `ActiveSessionView` unmount note flushes before exiting).
- **Persistent banner & UI triggers (`src/components/SimulatedDataBanner.tsx`, `src/app/_layout.tsx`, `src/components/ScreenShell.tsx`, `src/app/(tabs)/workout.tsx`, `src/app/(tabs)/exercises.tsx`, `src/components/ActiveSessionView.tsx`, `src/app/calculators.tsx`, `src/app/settings.tsx`, `src/app/(tabs)/index.tsx`, `DESIGN.md`):** Rendered the slim neutral `SIMULATED DATA · Real logs safe · Exit` top banner above the root stack (adjusting top `SafeAreaView` edges on full-screen views to avoid double status-bar padding), added `Load Simulated Data` / `Exit Simulated Data` to Settings `Data & backup` (disabling export/import/restore rows and labeling the footer `Simulated data` while active), and added a `Load Simulated Data` button to Home's empty-state card.

**Implementation choices.** Swapped the `MuscleLabRepository` instance at the `RepositoryProvider` boundary rather than storing a demo flag or temporary tables inside SQLite so real user logs remain provably untouched even across crashes or force-quits; read fresh settings and active-session state directly from the real repository before entering simulated mode to avoid stale React closure races.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` (163/163) passed. Pending: Codex diff review (stopped early at the user's request before it finished), visual check on `npm run web`, and checking status-bar/banner spacing on a physical Android device.

## 2026-12-25 — Fix React web warning on `SectionRail` SVG accessibility props

**User request.** Fix the React DOM console error reporting unrecognized `importantForAccessibility` on `<svg>` rendered by `SectionRail` on web.

**Implemented.**
- Updated `SectionRail` in `src/components/ScreenShell.tsx` to wrap the decorative hairline and `<Svg>` slashes inside a single `<View>` carrying `aria-hidden`, `accessibilityElementsHidden`, and `importantForAccessibility="no-hide-descendants"`, removing the React Native-only accessibility props from `<Svg>` (where `react-native-svg`'s `WebShape` forwarded them raw to DOM `<svg>`). Audited all other `<Svg>` components across `src/` and confirmed none pass RN-only accessibility props directly.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` passed. Manual browser reload on `npm run web` remains for the user.

## 2026-12-25 — Interactive drag-and-drop Plate Calculator (`/calculators`)

**User request.** Replace the text-only Plate Calculator modal with an interactive drag-and-drop visual barbell plate calculator, designed with `/impeccable` and animated with Emil Kowalski's design-engineering principles.

**User preferences.**
- Move Calculators (`E1RM` | `Plates`) to a dedicated full-screen route (`/calculators`) for roomy dragging instead of a compact Home modal (reversing the earlier modal container placement).
- Use **Thumb-Zone Bumper Dock** layout with **standard IPF/gym plate colors** on Muscle Lab's obsidian canvas, a compact top-right **Gym Plates** drawer (`7/7`), no header text above the bottom bumper rack, and a single-row helper line underneath.
- Tapping the barbell visual smoothly morphs/zooms out from the close-up right sleeve to the full symmetrical barbell (showing mirrored plates on the left side) and back to edit; dragging a loaded plate downward off the sleeve removes a pair; plates auto-sort heaviest-inside.

**Implemented.**
- **Domain helpers & tests (`src/domain/plates.ts`, `src/domain/plates.test.ts`):** Added `MAX_INTERACTIVE_PLATES_PER_SIDE`, `countPlatesPerSide`, bounded `expandPlateBreakdown`, `addPlateToStack`, `removePlateFromStack`, `perSideWeightFromStack`, `totalWeightFromStack`, and `summarizePlateStack`, and floored target weight to hundredths in `calculatePlates` so fractional inputs never round above the requested load.
- **Tokens (`src/theme/tokens.ts`):** Added `platePalette` (knurled barbell steel tones + standard IPF red/blue/yellow/green/white/dark/chrome plate colors) so zero raw hex values live in screens.
- **Interactive Barbell Workbench (`src/components/InteractivePlateCalculator.tsx`):** Built a non-scrolling Reanimated 4 + Gesture Handler 3 workbench with one continuous barbell layer driven on the UI thread (`transform: [{ translateX }, { scale }]` spring `{ duration: 380, dampingRatio: 0.92, reduceMotion: ReduceMotion.System }`) that morphs cleanly between close-up sleeve editing and full symmetrical barbell preview; UI-thread drag-up floating ghost + 4-edge drop-zone detection + tap-to-add fallback on the proportional bumper rack; UI-thread downward drag-off removal with rubber-band upward resistance, velocity/distance threshold, synchronized mirrored left-plate motion, on-stage `↓ Drag down to remove` guide + live `Release to remove` pill, empty-bar-only `DROP PLATES HERE` cue (removing ambiguous `+ DROP`), and haptics; responsive short-screen rack scaling and explicit TalkBack accessibility actions.
- **Full-screen Calculators route (`src/app/calculators.tsx`, `src/app/_layout.tsx`, `src/app/(tabs)/index.tsx`):** Created pushed `/calculators` screen with headerless stack navigation, compact `←` + `E1RM | Plates` + local quick `KG/LB` unit toggle + `Gym Plates` (`7/7`) header, atomic workbench state synced two-way with Target input / E1RM splits / bar presets / Gym Plates drawer (removing newly disabled plates cleanly), wired Home Quick Action to `router.push('/calculators')`, and deleted obsolete `src/components/CalculatorsModal.tsx`.
- **Docs (`DESIGN.md`):** Updated Home Quick Actions summary to reference `/calculators`.

**Implementation choices.** Rendered one unified symmetrical barbell whose camera zooms onto the right sleeve (`zoomProgress: 0 → 1`) rather than crossfading two separate SVGs so zooming out and back in is physically continuous, GPU-only, and interruptible mid-flight; bounded visual expansion to 10 plates per side (`+N` badge for extreme typed targets) and removed plates by stable instance IDs after Codex review caught unbounded expansion and rapid-removal races.

**Verified.** `npm run type-check`, `npm run lint`, `npm test` (161/161), and a focused read-only Codex review (all 9 P1–P3 findings resolved) passed. Visual inspection on `npm run web` and physical Android gesture/haptic feel-checking remain manual.

## 2026-12-25 — Available plate toggles and impossible-load notices in Plate Calculator

**User request.** Add toggles to the Plate Calculator so users can enable/disable which plate sizes are available in their gym (e.g., no 25 kg plates, or 15 kg plates currently in use) and show a clear note whenever the target weight cannot be made with the selected plates.

**User preferences.**
- Let users toggle individual standard plate sizes on/off per unit (`kg`/`lbs`) directly inside the Plate Calculator.
- When an exact target weight is not possible with the enabled plates (or no plates are enabled), display a clear note explaining so instead of implying no plates are needed.

**Implemented.**
- **Domain math (`src/domain/plates.ts`):** Extended `calculatePlates` with an optional `availablePlates` list and switched to bounded exact DP (maximizing load at or below target, minimizing plate count, preferring heavier plates on ties) so disabling plates still finds exact matches on non-canonical plate subsets (e.g., `10 × 2` instead of getting stuck on `15 × 1`). Added `AvailablePlates`, `defaultAvailablePlates`, `cloneAvailablePlates`, `normalizeAvailablePlatesForUnit`, and `parseAvailablePlates`.
- **Persistence & Backup (`src/domain/types.ts`, `src/domain/sessions.ts`, `src/domain/backup.ts`, `src/data/migrations.ts`, `src/data/sqlite-repository.ts`, `src/data/memory-repository.ts`):** Added `availablePlates` to `AppSettings` (SQLite migration 12 `available_plates_json` column, backward-compatible Native Backup v2 default to all standard plates, validated in `validateSettingsUpdate` and backup schema).
- **UI (`src/components/CalculatorsModal.tsx`, `src/app/(tabs)/index.tsx`):** Added `AVAILABLE PLATES` toggle chips (`ui.selectedChip` when enabled, recessed muted strikethrough when disabled, 44 px minimum touch targets, contextual `Reset` link when customized), clear neutral-surface amber notes when no plates are enabled or an exact target isn't possible (labeling partial results `NEAREST UNDER TARGET (PER SIDE)`), and optimistic/serialized persistence wired through Home.
- **Tests (`src/domain/plates.test.ts`, `src/domain/sessions.test.ts`, `src/domain/backup.test.ts`, `src/data/repository.contract.test.ts`):** Covered disabled plates, non-greedy exact combinations, impossible/empty-plate cases, normalization/parsing, settings validation, Native Backup round-trip/defaults, and SQLite/memory repository persistence.

**Implementation choices.** Persisted `availablePlates` per unit inside `AppSettings` rather than ephemeral modal state so gym-specific equipment setups (like lacking 25 kg plates) survive app restarts and Native Backups; kept `calculatePlates` at or below target weight for safety and labeled partial loads explicitly as `"nearest under target"` after Codex diff review.

**Verified.** `npm run type-check`, `npm run lint`, `npm test` (160/160), and `codex exec review --uncommitted` (in-scope P2 copy finding fixed) passed. Visual inspection on web and physical Android testing remain manual.

## 2026-12-25 — Compact Home with Quick Actions column, Routine Launcher, and Calculators modal

**User request.** Bring over the compact stacked Quick Actions column look from `hypertrophy-lab` v1 with non-redundant Muscle Lab workflows, compact/clean up the Home screen using `/impeccable`, and split implementation/review with Codex.

**User preferences.**
- Fold **Recent Personal Records** into Quick Actions as a 4th compact row (showing the latest PR inline and opening the full PR dialog on tap).
- Move the combined **E1RM & Plate Calculator** out of Settings into Home’s **Plate & 1RM Calculator** modal (single source of truth, reversing the earlier placement of E1RM/Plates in Settings).
- Open the **Start a Routine** launcher in read-only mode with a notice and `Resume Active Session` button whenever a workout is already active (preventing accidental overwrites).
- Cap **Recent Completed Sessions** on Home to the latest **3** tappable sessions with a `View all` link directly to **Analytics → History**.

**Implemented.**
- **Modals & Settings cleanup (Codex + polish):**
  - Created `src/components/CalculatorsModal.tsx` extracting the tabbed `E1RM` | `Plates` calculator (tappable `90%`/`85%`/`80%`/`75%` working-load splits feeding into plate loading, per-unit bar presets, standard plate pills, remainder/below-bar feedback, live invalid-input hints, Clear links, unit-change weight reset, and haptics).
  - Created `src/components/RoutineLauncherModal.tsx` with one-tap routine launching, loading/disabled guards, empty-state `Open Workout` action, inline error handling, and an active-session read-only notice + `Resume Active Session` CTA.
  - Removed the duplicate Calculators section, state, imports, and styles from `src/app/settings.tsx`.
- **Home redesign & Analytics History deep-link:**
  - Compacted `src/app/(tabs)/index.tsx`: removed the Welcome Card filler line, unwrapped the 2×2 `This week · Mon–Sun` stat grid directly onto the obsidian ground (eliminating nested cards), added the 4-row `Quick Actions` column (`Start a Routine`, `Body Check-in`, `Plate & 1RM Calculator`, `Recent Personal Records`) using neutral charcoal icon wells + crimson icons/chevrons per `DESIGN.md`, capped `Recent Completed Sessions` to 3 tappable rows (with date/set-count screen-reader labels) plus a `View all` footer link to Analytics History, guarded Start Workout taps with an `AlertDialog`, and sequenced routine fetches with a request counter.
  - Updated `src/app/(tabs)/progress.tsx` to read `segment` and `t` route params via render-time sync so Home’s `View all` link jumps straight to `Analytics → History` cleanly.
  - Updated `DESIGN.md` to document the compacted Home Quick Actions layout and streamlined Settings screen.

**Implementation choices.** Kept `CalculatorsModal`, `RoutineLauncherModal`, and `Recent Personal Records` on the same centered dimmed-scrim dialog shell (`surfaceCard` + `borderStrong` + `surfaceElevated` close button) so all Home overlays share consistent visual chrome and Android back-button dismissal.

**Verified.** `impeccable detect --scope layout` (0 findings), `npm run type-check`, `npm run lint`, `npm test` (157/157), and a read-only Codex review (all 4 in-scope findings resolved) passed. Visual inspection on web and physical Android testing remain manual.

## 2026-12-25 — Settings expansion (9 gym-floor, recovery, calculator, and backup features)

**User request.** Implement High-Impact items 1–5 (keep screen awake, restore deleted/archived exercises, backup freshness & pre-restore safety, auto-start rest mode, manage per-exercise rest overrides) and Nice-to-Have items 1–4 (barbell plate calculator, Android rest notification check & test alert, saved tape measurement unit, Body Measurements CSV export), splitting domain/data work with Codex.

**User preferences.**
- Keep Settings compact by placing secondary management lists (custom exercise rest overrides, deleted exercises) in tap-to-open sheets and combining E1RM + Plates into one tabbed calculator card.
- Persist `cm`/`in` tape unit independently from `kg`/`lbs` and sync between Settings and Body Measurements.

**Implemented.**
- **Domain & Persistence (Codex):**
  - Extended `AppSettings` (`src/domain/types.ts`, `src/domain/sessions.ts`) with `keepScreenAwake`, `autoStartRestMode` (`'all' | 'working_only' | 'manual'`), `measurementUnit` (`'cm' | 'in'`), and `lastBackupAt`, backed by SQLite migration 11 (`src/data/migrations.ts`, backfilling `measurement_unit` from `preferred_unit`) and backward-compatible Native Backup v2 defaults (`src/domain/backup.ts`).
  - Added `shouldAutoStartRest` (`src/domain/rest.ts`), exact integer-scaled `calculatePlates` (`src/domain/plates.ts`), and `measurementsCsvExport` (`src/domain/backup.ts`).
  - Added `restoreCustomExercise`, `restoreBuiltinExercise`, `clearRestDuration`, and `clearAllRestDurations` across `src/data/types.ts`, `src/data/sqlite-repository.ts`, and `src/data/memory-repository.ts`, with unit and contract tests.
- **Native Integrations & UI:**
  - Installed `expo-keep-awake` via `npx expo install expo-keep-awake` and wired focus-aware wake lock (`useIsFocused` + `keepScreenAwake`) and `shouldAutoStartRest` into `src/components/ActiveSessionView.tsx`.
  - Added `clearDuration` / `clearAllDurations` to `src/data/useRest.ts`, optional filename prefix to `src/utils/files.ts`, and `getRestNotificationStatus`, `openNotificationSettings`, and `sendTestRestAlert` to `src/utils/restAlert.ts`.
  - Synced `src/app/measurements.tsx` to read and persist `settings.measurementUnit`.
  - Upgraded `src/app/settings.tsx` with `Tape unit`, `Auto-start rest`, `Keep screen awake`, Android `Rest alerts` status + Test/Settings actions, tabbed `E1RM` | `Plates` calculator (tappable working-load `%` chips feed directly into `Plates`), `Last exported` freshness date, `Export Measurements CSV`, `Exercise Rest Times` reset sheet, `Deleted Exercises` restore sheet, and a Current vs. Backup comparison dialog with `Export current data first` before restoring.
  - Updated `DESIGN.md`.

**Implementation choices.** Stored bar weight per unit (`20 kg` / `45 lb` default, `0` option for plate-loaded machines) and cleared calculator inputs on `KG`/`LBS` switch to prevent silent unit mismatches; wrote the fresh export timestamp directly into the exported Native Backup JSON and used honest `"Last shared"` / `"Share sheet opened"` copy on Android where `shareAsync` resolves on dismissal; kept automatic rest starts from recreating cleared exercise rest overrides (`remember: false`); checked Android notification channel importance in addition to app permission; captured the tape unit on check-in editor open to prevent unit-toggle races; guarded async `expo-keep-awake` cleanup on unmount/blur; and gated `keepScreenAwake` on Workout tab focus so leaving the workout releases the wake lock automatically.

**Verified.** `npm run type-check`, `npm run lint`, `npm test` (157/157), and Codex read-only review (all High/Medium/Low findings resolved) passed. Physical Android APK testing (`expo-keep-awake`, Android notification channel/settings deep link) and browser UI inspection remain manual.

## 2026-12-25 — Muscle-based auto-titles and optional renaming for Sessions

**User request.** Replace the long exercise-name list shown on non-Routine Completed Sessions with a concise Primary Muscle auto-title and add optional Session renaming.

**User preferences.**
- Auto-title freestyle Sessions from Primary Muscles trained (`<Muscle> Session`, `<A> & <B>`, `<A>, <B> & <C>`, `Full Body` for 4+ muscles, or `Quick Session` when empty/unmapped), while keeping explicit Routine or custom names when set.
- Allow optional renaming of Sessions, with blank input reverting to the auto-title.

**Implemented.**
- Added `normalizeSessionName`, `sessionAutoTitle`, and `sessionDisplayTitle` in `src/domain/sessions.ts` (ranking Primary Muscles by qualifying completed sets, falling back to completed sets then entries for in-progress Sessions).
- Updated `editHistory` (`src/domain/history.ts`) and `editCompletedSession` (`src/data/sqlite-repository.ts`) to persist normalized `routineName`, and added `updateActiveSessionName` (guarded by `status === 'in_progress'`) across `src/data/types.ts`, `src/data/sqlite-repository.ts`, and `src/data/memory-repository.ts`.
- Added `RenameSessionDialog` in `src/components/Controls.tsx` matching `ConfirmDialog`/`AlertDialog` (neutral charcoal surface, solid crimson `Save`, `withinModal` support, placeholder previewing the auto-title).
- Wired `sessionDisplayTitle` and rename controls across `src/components/ActiveSessionView.tsx` (tappable title + pencil in sticky header), `src/components/SessionDetail.tsx` (quick rename in view mode + title input in edit mode + updated `SaveRoutine` prop), `src/app/(tabs)/index.tsx` (tappable `Recent Completed Sessions` opening `SessionDetail` + weekly popup), and `src/components/analytics/AnalyticsHistory.tsx`.
- Added unit and repository contract tests in `src/domain/sessions.test.ts`, `src/domain/history.test.ts`, and `src/data/repository.contract.test.ts`.

**Implementation choices.** Reused the existing nullable `sessions.routine_name` column (`Session.routineName`) so no SQLite migration or Native Backup v2 schema change is required, and renamed Sessions automatically carry their title into `SaveRoutine` and Analytics History filters.

**Verified.** `npm run type-check`, ESLint on all touched files, and `npm test` (157/157 tests) passed (a pre-existing `react-hooks/set-state-in-effect` lint error in unrelated `src/app/settings.tsx:433` remains untouched). Visual inspection on web and physical Android testing remain manual.

## 2026-12-25 — Remove Hypertrophy Lab v1 migration and rename to CSV Import

**User request.** Remove everything related to migrating from `hypertrophy-lab` v1 before making Muscle Lab public, since the author was the only user of v1.

**User preferences.**
- Keep Hevy, Strong, and Muscle Lab CSV import, removing only `hypertrophy-lab` v1 JSON import and renaming "Legacy Import" to "CSV Import" / "Import Workouts CSV".
- Scrub `hypertrophy-lab` v1 references from app code, UI, and public docs (`CHANGELOG.md`, `PRODUCT.md`, `DESIGN.md`, `GLOSSARY.md`, `GEMINI.md`, `docs/adr/0001-local-only-expo-android.md`) while preserving `docs/change-notes.md` history intact with a new entry.

**Implemented.**
- Replaced `src/domain/legacy.ts` (`planLegacy`) with CSV-only `src/domain/csv-import.ts` (`planCsvImport`), dropping the v1 JSON schema, routine-import path, and `v1-json` source keys, and rejecting JSON files with a clear message pointing to Restore Native Backup.
- Renamed `repository.legacyImport` to `repository.importCsv` across `src/data/types.ts`, `src/data/memory-repository.ts`, and `src/data/sqlite-repository.ts`, and updated `src/domain/backup.ts` so `importKeys` validation stays backward compatible with existing backups without referencing `v1-json`.
- Updated UI copy across `src/app/settings.tsx` (`Import Workouts CSV`, `Hevy, Strong, or Muscle Lab CSV`, `Review CSV Import` with 2×2 `New sessions` / `Total sets` / `Custom exercises` / `Duplicates skipped` stats), `src/app/(tabs)/index.tsx`, and `src/app/(tabs)/progress.tsx`.
- Scrubbed `hypertrophy-lab` v1 and Legacy Import mentions from `src/domain/builtin-exercises.ts`, `CHANGELOG.md`, `PRODUCT.md`, `DESIGN.md`, `GLOSSARY.md`, `GEMINI.md`, and `docs/adr/0001-local-only-expo-android.md`.
- Updated `src/domain/backup.test.ts` and `src/data/repository.contract.test.ts` to cover CSV-only imports, JSON rejection, and 500-ID batching via CSV.

**Implementation choices.** Kept SQLite migrations (`migrations.ts` version 5/6) and Native Backup schema `version: 2` untouched so existing on-device databases and personal backups remain fully compatible.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` passed. Visual inspection on web and physical Android testing remain manual.

## 2026-12-25 — Hamburger menu button and Impeccable Settings redesign

**User request.** Change Home's Settings button into a hamburger icon and use `/impeccable` to upgrade the bare Settings screen UI/UX.

**User preferences.**
- Replace the Home header Settings gear icon with a hamburger (`Menu`) icon.
- Upgrade the Settings screen from bare stacked buttons to a structured, cohesive UI matching Muscle Lab's obsidian/crimson design language.

**Implemented.**
- Extracted Home's `SectionRail` (Slash & Rule rail) into `src/components/ScreenShell.tsx`, made `ScreenShell`'s `title` optional (so pushed screens with a native stack header avoid duplicate headers and extra top insets), and switched `src/app/(tabs)/index.tsx`'s top-right icon from `Settings` to `Menu` (`accessibilityLabel="Open menu and settings"`).
- Redesigned and compacted `src/app/settings.tsx` following Impeccable's Operate, Distill, and Layout playbooks plus `DESIGN.md`:
  - **Compact Preferences list:** Removed duplicate card/divider double-spacing and verbose per-row subtitles so `Weight unit` (`KG`/`LBS`), `Default rest` (`MM:SS` stepper capsule + slim `1:00`–`3:00` presets), `Sound chimes`, `Haptics`, and `Set delete` (`Swipe`/`Button`) sit on crisp single-line rows with `>= 44px` hit areas (via `hitSlop`) and reduced-motion-aware Reanimated switches.
  - **Inline E1RM Calculator:** Collapsed to a single `Weight × Reps = Est. 1RM` strip with contextual `Clear` and an expandable 4-column working-load strip (`90%`, `85%`, `80%`, `75%`) only when a valid 1RM is entered.
  - **Unified Data & Backup + Android Updates:** Merged `Data & backup` and `Migration` into one compact 4-row card (`Export Native Backup`, `Export Sessions CSV`, `Import Workout History`, and danger-ink `Restore Native Backup` with clean unboxed icons), kept the Android-only `App updates` row + centered download/install modal, consolidated the local-only session/check-in/version status into one footer strip, and polished the legacy-import sheets with a 2×2 stat grid.
- Updated `DESIGN.md` to reflect the hamburger button and Settings & Tools structure.

**Implementation choices.** Kept the existing `/settings` stack route (preserving Android back navigation and empty-state links from Home and Analytics), removed the duplicate hero title below Android's `Settings` stack bar, and avoided claiming export completion after Android `shareAsync` dismissal.

**Verified.** `impeccable detect --scope layout`, `npm run type-check`, `npm run lint`, and `npm test` (144/144) passed. Visual inspection on web and physical Android testing remain manual.

## 2026-12-25 — Add in-app Android update button matching e-pon

**User request.** Add an in-app update button in Settings matching `e-pon`.

**User preferences.**
- Match `e-pon`'s Android Settings update flow: show installed version/build, check GitHub Releases for a newer APK, prompt with release notes and download progress, and launch Android's package installer directly.

**Implemented.**
- Installed `expo-intent-launcher` via `npx expo install expo-intent-launcher` and added `versionCode: 1` and `REQUEST_INSTALL_PACKAGES` under `expo.android` in `app.json`.
- Added pure manifest parsing and version-code comparison in `src/domain/appUpdate.ts` (targeting `https://github.com/litfrapps/muscle-lab/releases/latest/download/version.json`) with unit tests in `src/domain/appUpdate.test.ts`.
- Added device update service in `src/utils/appUpdate.ts` (`getInstalledVersion`, `checkForUpdate`, `downloadAndInstallUpdate` with progress reporting, failed-download cache cleanup, and `IntentLauncher` APK install).
- Added the Android-only `App Updates` card (`Installed: vX.Y.Z (build N)`, `Check for updates` button, inline up-to-date status, and `AlertDialog` errors) plus the centered `Update available` download/install modal in `src/app/settings.tsx` following `DESIGN.md`.
- Updated `.github/workflows/release-apk.yml` and `docs/android-release.md` so published versioned releases also generate and upload `version.json` alongside `muscle-lab.apk`.

**Implementation choices.** Kept Muscle Lab's tag-triggered versioned release model (`ADR 0005`) using GitHub's `/releases/latest/download/version.json` redirect rather than adding a rolling `latest` tag, with `apkUrl` pointing directly to the exact tagged `muscle-lab.apk` asset; gated the Settings card to Android (`Platform.OS === 'android'`) matching `e-pon` and avoiding web CORS failures.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` (144/144 tests) passed. End-to-end physical Android update test (downloading a signed APK over an older build and granting "Install unknown apps") remains manual once two signed releases are published.

## 2026-12-25 — Polish 5 minor UX & reliability items from audit

**User request.** Implement the 5 recommended minor polish items from the combined audit before committing and pushing.

**Implemented.**
- **Auto-scroll horizontal telemetry charts:** Added `ChartScroll` in `src/components/analytics/TelemetryCharts.tsx` so `WeeklyVolumeChart`, `ExerciseTelemetryChart`, and `MeasurementTrendChart` open scrolled to the latest (rightmost) point when loaded or when the dataset changes.
- **Cancel interrupted routine drags:** Updated `src/components/Routines.tsx` so `onPanResponderTerminate` resets drag state without committing an accidental reorder (`onPanResponderRelease` still commits).
- **Honest untimed duration display:** Returned `timedSessions` from `weeklyStats` (`src/domain/volume.ts`, tested in `src/domain/volume.test.ts`), showed `—` on Home's `Time trained` tile (and partial counts like `across 2 of 3 sessions` in its popup) when imported sessions lack duration (`src/app/(tabs)/index.tsx`), and omitted fake `00:00` durations in `src/components/SessionDetail.tsx`.
- **Expandable overload radar list:** Added a `Show all (N)` / `Show top 6` toggle in `src/components/analytics/AnalyticsOverview.tsx` (resetting when switching Up/Flat/Down bands).
- **Midnight / foreground date refresh:** Added `AppState` foreground listeners + minute timers in `src/app/(tabs)/progress.tsx` and `src/app/(tabs)/index.tsx` so Today/This Week boundaries stay current across midnight without switching tabs.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` (140/140 tests) passed. Physical Android and browser checks remain manual.

## 2026-12-25 — Fix 3 Nice-to-have audit items (#18–#20)

**User request.** Implement the 3 Nice-to-have items (#18–#20) from the combined audit and summarize which remaining minor findings are worth fixing.

**User preferences.**
- Keep Body Measurements Compare strictly chronological (`Baseline` older than `Compared To`, blocking identical/reversed selections) and render deltas in neutral ink (bulking/cutting agnostic).

**Implemented.**
- **#18 Dead code & unused exports:** Deleted unused `nextSetCategory` (`src/domain/sessions.ts` + its test), unused `scrollEnabled` prop on `Sheet` (`src/components/Controls.tsx`), unused `waistDelta`/`chestDelta` (`src/components/analytics/AnalyticsOverview.tsx`), and unused `initialDrafts.date` (`src/app/measurements.tsx`); un-exported 5 internal-only declarations (`OverloadItem`, `SearchableExercise`, `ExerciseFilterOptions`, `CustomExerciseFormProps`, `bodyMeasurementSchema`).
- **#19 Measurement Compare polish:** Updated `src/app/measurements.tsx` to enforce `olderIdx > newerIdx` with disabled invalid chips, append years when check-ins span multiple years and times on same-day check-ins, and display deltas in neutral `colors.inkPrimary` / `colors.inkMuted`.
- **#20 Release notes & tag verification:** Updated `CHANGELOG.md` `## v1.0.0` to match the real feature set (removing 12 Starter Templates and documenting Analytics, Body Measurements, Swipe/Button set delete, per-exercise notes, E1RM calculator, and local-only privacy), and added a pre-publish tag-to-`GITHUB_SHA` check in `.github/workflows/release-apk.yml`.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` (140/140 tests) passed. Physical Android and browser checks remain manual.

## 2026-12-25 — Fix 9 Should-fix audit items (Ponytail + Codex)

**User request.** Implement the 9 Should-fix findings (#9–#17) from the combined `/ponytail-audit` + Codex audit with Codex, asking clarifying questions on product decisions first and stopping before committing.

**User preferences.**
- Cap initial rendered rows to **10** with a `"Show more"` button across Analytics History, Exercise Session Log, and Body Measurements check-in history.
- Allow blank `Weight` cells in Legacy CSV imports only for bodyweight exercises (infer `0`); reject blank `Weight` on weighted exercises.
- Escape all spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) with a leading `'` in exported CSV text columns while leaving Native Backup JSON untouched.
- Add a Settings toggle (`Set delete · Swipe / Button`, default `Swipe`) so users can opt into a visible delete button on set rows instead of swipe-to-delete.

**Implemented.**
- **#9 Imperial bodyweight precision (Codex + UI):** Added `toKg` in `src/domain/measurements.ts` (3-decimal kg precision for `lbs` inputs) and wired `src/app/measurements.tsx` to use it so `lbs` weigh-ins round-trip without display drift.
- **#10 Monday streak preservation (Codex):** Updated `consistencyHeatmap` in `src/domain/analytics.ts` so an unstarted current week no longer resets `currentWeekStreak` to `0` on Monday morning.
- **#11 Analytics math consistency (Codex + UI):** Added unrounded `convertWeightExact` in `src/domain/progression.ts` and `roundVolume` in `src/domain/volume.ts` across weekly volume, exercise telemetry, muscle coverage, and `AnalyticsHistory.tsx`; unified 4-week rolling-average denominators across `4W`/`12W`/`All`; compared rep brackets in unrounded canonical `kg` with deterministic tie-breakers; shared `compareSessionsChronologically` across `history.ts`, `analytics.ts`, and `volume.ts`; excluded zero-E1RM sessions from weighted overload radar trends.
- **#12 10-row list paging:** Added 10-row initial paging with `"Show more (N remaining)"` buttons in `src/components/analytics/AnalyticsHistory.tsx`, `src/components/analytics/AnalyticsExercises.tsx`, and `src/app/measurements.tsx` (resetting to 10 on filter/exercise changes).
- **#13 Scoped state refreshes:** Added `updateLocalSettings` and `refreshBodyMeasurements` in `src/data/ActiveSessionProvider.tsx` so non-unit Settings toggles (`src/app/settings.tsx`) and check-in edits/deletes (`src/app/measurements.tsx`) no longer re-hydrate the entire workout history.
- **#14 Timestamp-instant session ordering (Codex):** Updated `listCompletedSessions` to sort by `julianday(COALESCE(completed_at, started_at)) DESC, id DESC` in SQLite and `Date.parse(...)` in memory so timezone-offset timestamps order accurately.
- **#15 Legacy CSV import hardening (Codex):** Validated calendar dates strictly and parsed date-only `YYYY-MM-DD` strings at local midnight in `src/domain/legacy.ts`; allowed blank CSV weights only for bodyweight exercises; keyed new content dedupe signatures on normalized source exercise names while continuing to recognize legacy ID-based keys after custom-exercise renames.
- **#16 CSV formula protection (Codex):** Escaped formula-leading text columns (`Session ID`, `Exercise ID`, `Exercise Name`, `Notes`) in `csvExport` (`src/domain/backup.ts`).
- **#17 Visible set-delete toggle & TalkBack fallback (Codex + UI):** Added `showSetDeleteButton` (`AppSettings`, SQLite migration 10, backward-compatible Native Backup v2 default `false`), added `Set delete · Swipe / Button` in `src/app/settings.tsx`, updated `src/components/SetRow.tsx` and `src/components/ExerciseEntryCard.tsx` to render an aligned `Trash2` button and disable swipe when enabled, and moved the swipe-mode TalkBack `delete` accessibility action onto the focusable Set Type trigger with an error-handled callback.
- Added regression tests across `measurements.test.ts`, `analytics.test.ts`, `volume.test.ts`, `backup.test.ts`, and `repository.contract.test.ts`.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` (141/141 tests, including Los Angeles timezone check) passed. Physical Android and browser visual checks remain manual.

## 2026-12-25 — Fix 8 Must-fix audit items (Ponytail + Codex)

**User request.** Run `/ponytail-audit` alongside a read-only Codex audit before committing and pushing, then fix only the 8 Must-fix findings with Codex and stop before committing.

**User preferences.**
- When switching `kg`/`lbs` in Settings during an active workout, automatically convert existing active set weights to preserve physical load (instead of keeping old units or relabeling without conversion).
- Set Android `allowBackup` to `false` in `app.json` to enforce strict local-only privacy (relying on manual Native Backup JSON).
- Stop after verification and Codex review so the user can inspect changes before committing and pushing.

**Implemented.**
- **#1 Active unit conversion (Codex + UI):** Updated `updateExerciseEntryUnit` and `updateSettings` in `src/data/sqlite-repository.ts` and `src/data/memory-repository.ts` so changing `preferredUnit` converts all non-null set weights across the active session atomically inside one transaction (preserving `0` and `null`, rolling back cleanly on error); updated `src/app/settings.tsx` to call `updateSettings` directly and reset live drafts via `refreshActiveSession({ resetDrafts: true })`.
- **#2 Active-session mutation guard (Codex):** Required parent session `status === 'in_progress'` across all 8 active entry/set mutation methods in both SQLite and memory repositories so stale callbacks cannot mutate completed workouts or break backup exports.
- **#3 Finish guard for failed/in-flight set writes:** Updated `src/components/ActiveSessionView.tsx` to track in-flight set updates/deletes and unresolved failed set fields (`pendingUpdatesRef`, per-field `${setId}:${field}` keys in `failedMutationsRef`), blocking Finish until pending writes succeed or every failed field is re-saved/removed.
- **#4 Stale drafts after restore/unit change:** Added `sessionRevision`, `getRestoreRevision()`, and `invalidateAfterRestore()` in `src/data/ActiveSessionProvider.tsx`, keyed `ActiveSessionView` on `${activeSession.id}:${sessionRevision}` in `src/app/(tabs)/workout.tsx`, skipped unmount note flushes when a restore invalidated the mounted session, and invoked `invalidateAfterRestore()` immediately after `restoreBackup` in `src/app/settings.tsx` so failed post-restore refreshes never leave stale workout UI mounted.
- **#5 SQLite parameter-limit batching (Codex):** Batched `IN (...)` queries in `hydrateSessions` (`src/data/sqlite-repository.ts`) into 500-ID chunks so histories exceeding 32,766 entries hydrate and export cleanly in original order.
- **#6 Disable Android cloud backup:** Changed `expo.android.allowBackup` to `false` in `app.json`.
- **#7 Exportable legacy import timestamps (Codex):** Validated generated `startedAt` and `completedAt` against the Native Backup ISO-8601 datetime schema in `src/domain/legacy.ts`, rejecting overflowing durations before import.
- **#8 Plain-English Body Measurement errors (Codex):** Replaced raw Zod `.parse()` errors in `src/domain/measurements.ts` and repository `saveBodyMeasurement` with `safeParse` and human-readable field/range error messages.
- Added/updated regression tests in `src/data/repository.contract.test.ts`, `src/domain/backup.test.ts`, and `src/domain/measurements.test.ts`.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` (128/128 tests) passed; Codex also verified 32,767-entry SQLite export and failed-conversion rollback. Physical Android testing and browser visual checks remain manual.

## 2026-12-25 — Refresh the three-month demo backup

**User request.** Populate Body Measurements and other new features in the existing simulation so they can be inspected after restore.

**Implementation choices.** Updated the local, Git-ignored `.scratch/references/muscle-lab-demo-backup-3-months.json` in place. Added 14 weekly morning check-ins from September 24 through December 24 with weight, body fat, all 13 tape measurements and examples of left, right and even symmetry. Adjusted December sets to show all five bench press rep brackets and all three radar trends. Added five saved exercise notes. Kept all 52 workouts, 1,018 sets and four routines.

**Verified.** Restored and re-exported the file in isolated memory and SQLite repositories. Checked metric and imperial trends, date comparisons, symmetry, 12 active weeks, rep and effort splits, muscle and routine filters, PRs and note reuse. The radar shows 20 progressing, two plateaued and two declining exercises. Device and visual checks remain manual. Export a personal backup before restoring the demo because restore replaces current data.

## 2026-12-24 — Rename Progress tab to Analytics (3-segment telemetry) and add Body Measurements with visual tape guides

**User request.** Decide whether to add an Analytics tab or expand Progress; rename the 4th tab to **Analytics** with a **3-segment bar** (`Overview` | `Exercises` | `History`), upgrade the tab to cleaner "scientific" telemetry visuals, implement all 10 proposed macro/micro/history analytics features, and add a **Body Measurements** tracker with visual guides on how to measure body parts, check-in logging, and over-time comparisons (splitting work with Codex and applying `/impeccable` design guidance).

**User preferences.**
- Keep 4 bottom tabs and rename the 4th tab from `Progress` to `Analytics`.
- Organize `Analytics` with a 3-segment bar (`Overview`, `Exercises`, `History`) and cleaner precision-telemetry visuals.
- Include all 10 proposed analytics capabilities (weekly volume/tonnage curve, muscle balance & antagonist ratios, 12-week consistency heatmap & density, rep-range/effort split, overload/stall radar, multi-metric exercise progression chart, rep-bracket bests, structured session log + smarter picker, compact intensity calendar, and routine/muscle-filterable archive).
- Include Body Measurements with visual anatomical guides on how to measure parts, logging, and over-time comparisons.

**Implemented.**
- **Pure domain modules (Codex):**
  - Added `src/domain/analytics.ts` and `src/domain/analytics.test.ts` (weekly volume & 4-week rolling average, antagonist effective-volume ratios, 12-week consistency heatmap & sets/hour density, rep-range & effort splits, overload/stall radar, multi-metric exercise telemetry with PR pins, 5 rep-bracket bests, picker summaries, monthly calendar totals, and session filtering).
  - Added `src/domain/measurements.ts` and `src/domain/measurements.test.ts` (13 anatomical sites with SVG landmark coordinates and landmark/posture/tape cues, `cm`/`in` conversion, validation bounds, series sorting, two-date comparisons, and bilateral L/R symmetry).
- **Persistence & Backup (Codex):**
  - Added SQLite migration 9 (`body_measurements` table) in `src/data/migrations.ts`, repository CRUD (`listBodyMeasurements`, `saveBodyMeasurement`, `deleteBodyMeasurement`) across `src/data/types.ts`, `src/data/sqlite-repository.ts`, and `src/data/memory-repository.ts` (plus 3 seeded web check-ins), backward-compatible `bodyMeasurements` (default `[]`) in Native Backup v2 (`src/domain/backup.ts`), and `bodyMeasurements` state in `src/data/ActiveSessionProvider.tsx`, with contract and backup tests.
- **Scientific Analytics & Body Measurements UI:**
  - Renamed the 4th tab to `Analytics` (`Activity` icon) in `src/app/(tabs)/_layout.tsx` (preserving `/progress` route compatibility) and registered pushed route `measurements` in `src/app/_layout.tsx`.
  - Built precision SVG telemetry primitives (`src/components/analytics/TelemetryCharts.tsx`) and 3 segments (`AnalyticsOverview.tsx`, `AnalyticsExercises.tsx`, `AnalyticsHistory.tsx`) wired into `src/app/(tabs)/progress.tsx` with a `Body` header trigger; deleted obsolete `src/components/ProgressChart.tsx`.
  - Built `src/app/measurements.tsx` and `src/components/BodyMeasurementGuide.tsx` with `cm`/`in` unit switch, `Trends` / `Compare` / `Guide` views, SVG silhouette tape-line overlays + anatomical protocol cards, inline per-site visual guides inside the Log/Edit Check-in modal, bilateral symmetry breakdown, and two-date comparison table.
  - Updated `DESIGN.md` and `GLOSSARY.md`.

**Implementation choices.** Kept Body Measurements on a dedicated pushed screen (`/measurements`) reachable from both the `ANALYTICS` header and an `Overview` summary card so the 3-segment bar stays roomy on 320 px screens; stored body measurements canonically in `kg` and `cm` for lossless cross-unit comparisons; capped rendered SVG chart windows to the latest 40 points to bound Android SVG bitmap memory.

**Pre-push review fixes (`codex exec review --uncommitted`).** Preserved unchanged canonical values and timestamps when editing a body check-in; used current time-of-day + ID tie-breakers for deterministic same-day check-in ordering; separated save and refresh error handling so a failed refresh never duplicates a newly saved check-in; included up to 3 preceding weeks when computing `4W`/`12W` rolling averages and aligned `periodSessions` `4W`/`12W` boundaries to the same Monday buckets; classified overload radar trends in canonical `kg` so unit switches cannot move radar bands; aligned PR pin chronological ordering with Home's `recentPRs`; passed Analytics' selected window into `MuscleCoverage` Breakdown; bounded chart SVG widths to 40 points; and restored 44 px minimum touch targets on segmented controls and heatmap day steppers.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` (124 tests) passed. Visual inspection on web and physical Android testing remain manual.

## 2026-12-24 — Redesign Home with Slash & Rule rails, Welcome Card, Time trained, centered stat popups, and active tab bar

**User request.** Add red lines/accents similar to `hypertrophy-lab` v1 and a short welcome card at the top via 3 comparison designs (`/impeccable`). After reviewing A/B/C in `.scratch/home/index.html`, the user chose **Slash & Rule** with these adjustments:
- Header shows only the logo, `MUSCLE LAB`, and Settings (move the date out of the header; remove the red line below `MUSCLE LAB`).
- Welcome Card shows `Train Smarter. Build More.` + subtitle + today’s date and a full-width solid crimson `Start Workout` / `Resume Workout` CTA (remove `52 sessions logged`, top card red line, and bottom slashes).
- Replace the weekly grid’s Start Workout slot with **Time trained**, and render weekly stat popups as centered modal dialogs rather than bottom sheets.
- Use Design B’s flush top-border crimson indicator on the active bottom tab.

**Implemented.**
- Added `formatCompactDuration` in `src/domain/sessions.ts` and `totalDurationSeconds` to `weeklyStats` in `src/domain/volume.ts`, with unit tests in `src/domain/sessions.test.ts` and `src/domain/volume.test.ts`.
- Updated `src/app/(tabs)/index.tsx`:
  - Removed `subtitle` from `ScreenShell` so the Home header displays only the brand mark, `MUSCLE LAB`, and Settings button.
  - Added the neutral Welcome Card with `TRAIN SMARTER. BUILD MORE.`, supporting line, moved live date, and full-width solid crimson `Start Workout` / `Resume Workout` CTA.
  - Added `SectionRail` (connecting hairline ending in `#FF1E27` + crisp SVG `///` slashes) above `This week · Mon–Sun`, `Recent Personal Records`, `Recent Completed Sessions`, and the first-run card.
  - Replaced the weekly grid’s Start Workout tile with `Time trained` (`formatCompactDuration`), paired with `Training days`, `Muscle coverage`, and `Working sets` (all with `#FF1E27` chevrons; crimson `Timer` icons on sessions).
  - Converted `WeeklyStat` detail overlays (`Training days`, `Working sets`, `Time trained`) from opaque full-screen `Sheet` to centered dimmed-scrim popup modals (`colors.scrim`, `borderStrong`, tap-outside dismiss, `X` close button, scrollable body).
- Updated `src/app/(tabs)/_layout.tsx` to display a flush `2px` crimson top-edge indicator bar above the active tab.
- Updated `.scratch/home/` to reflect the centered popup modal and `Time trained` default.

**Implementation choices.** Rendered the `///` section slashes via `react-native-svg` (`Polygon`) for consistent geometry across Android and web without transform clipping; kept `MuscleCoverage` on its existing interactive modal.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` passed. Visual inspection on web and physical Android testing remain manual.

## 2026-12-24 — Ignore and untrack `.scratch/` and `.impeccable/`

**User request.** Ignore files that don't need to be pushed to `main` and check the repo for any already-pushed unnecessary files.

**User preference.** Keep local copies on disk, ignore `.scratch/` and `.impeccable/` in `.gitignore`, and untrack the previously pushed `.scratch/muscle-lab-v1/` (11 v1 spec/ticket files) and `.impeccable/config.json` from `main` while keeping project/agent docs (`AGENTS.md`, `GEMINI.md`, `PRODUCT.md`, `DESIGN.md`, `GLOSSARY.md`, `docs/`) tracked.

**Implemented.**
- Replaced `.scratch/references/*backup*.json` with `.scratch/` and added `.impeccable/` in `.gitignore`.
- Untracked `.scratch/muscle-lab-v1/*` and `.impeccable/config.json` via `git rm -r --cached` (local files preserved on disk).

**Verified.** Confirmed `git status --short` is clean, `git check-ignore` matches `.scratch/` and `.impeccable/`, and `npm run type-check`, `npm run lint`, and `npm test` pass.

## 2026-12-24 — Convert inline validation/error notices to popup cards and remove Active Session red dot

**User request.** Turn `"Complete at least one Set before finishing this Session."` and similar inline notices into popup cards matching the destructive confirmation dialogs, and remove the red dot on the top-left of `ACTIVE SESSION`.

**User preferences.**
- Validation guards and action errors (such as trying to finish a session without a completed set) should appear as centered popup cards rather than inline banners inside the layout.
- Remove the crimson status dot to the left of `ACTIVE SESSION` in the Active Session top-left header.

**Implemented.**
- Added a shared `AlertDialog` component in `src/components/Controls.tsx` matching `ConfirmDialog` (neutral charcoal card on `colors.scrim`, neutral `OK` dismiss button, tap-outside dismiss, `withinModal` overlay support) and added an optional `overlay` prop on `Sheet` so modals built on `Sheet` can present `AlertDialog` without stacking native modals.
- Updated `src/components/ActiveSessionView.tsx` to remove the top-left crimson `liveDot` beside `ACTIVE SESSION` and replace the sticky-header `bannerMessage` with `AlertDialog` (including `"Complete at least one Set before finishing this Session."`, dismissing the keyboard first).
- Converted similar inline validation and action-error banners to `AlertDialog` across:
  - `src/app/(tabs)/workout.tsx` — Start Session errors.
  - `src/components/Routines.tsx` — Routine load/start/save validation errors (using `withinModal` inside Routine Details and New/Edit Routine modals, with Android back dismissing dialogs before closing the modal).
  - `src/components/CustomExerciseModal.tsx` — Empty name and save errors (`withinModal` inside `CustomExerciseForm`).
  - `src/app/(tabs)/exercises.tsx` — Non-delete action errors (and wired delete errors into `ConfirmDialog`).
  - `src/components/SessionDetail.tsx` — Completed Session edit validation errors (`withinModal` via `Sheet`'s `overlay`).
  - `src/app/settings.tsx` — Backup, restore, and legacy import errors (keeping non-error status messages intact).

**Implementation choices.** Left the bottom `MiniActiveSessionBar` dot untouched because the request specifically targeted the top-left `ACTIVE SESSION` header; left field-level `SetRow` missing-input highlights, `Rep-Typo Guard` (`Sheet`), and the root storage failure `Retry` view in `ActiveSessionProvider` unchanged.

**Pre-push review fixes.** Triggered swipe-to-delete writes immediately on gesture commit, awaited in-flight set deletions before Finish, and restored swiped rows on failed deletes; routed Android Back to dismiss `CustomExerciseForm` popups before closing modals; bounded `ConfirmDialog`/`AlertDialog` height with scrollable content; synced clean `ExerciseEntryCard` note drafts on external updates (e.g. backup restore); guarded `routineEntries` note lookups with `hasOwnProperty`; and preserved `<15s` rest durations on manual Play.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` (92 tests) passed. Visual inspection on web and physical Android testing remain manual.

## 2026-12-24 — Replace Session note with per-exercise notes

**User request.** Remove the Session note feature and turn it into per-exercise notes so users can add notes to every exercise. Follow-up: make exercise notes persistent across new sessions whenever the user selects the same exercise.

**User preferences.**
- Remove the Session-level note bar from the Active Session header and Completed Session details (reversing the earlier v1 spec choice of a single Session note in the header).
- Let users add, view, and edit notes on every exercise in a workout instead.
- Exercise notes persist per exercise across new sessions and routine launches, while completed sessions keep their historical note snapshot.

**Implemented.**
- Added SQLite migration 8 (`exercise_notes` keyed by `exercise_id`), backward-compatible `exerciseNotes` (default `{}`) in Native Backup v2 (`src/domain/backup.ts`), and `routineEntries` note prefill (`src/domain/routines.ts`).
- Replaced `repository.updateSessionNote` with `repository.updateExerciseEntryNote(entryId, note)` across `src/data/types.ts`, `src/data/sqlite-repository.ts`, and `src/data/memory-repository.ts`: editing an active entry updates both `exercise_entries.note` (historical snapshot) and `exercise_notes` (persistent note); adding an exercise or starting a routine pre-populates the entry from `exercise_notes`; clearing a note removes it from both without altering past completed sessions.
- Normalized empty exercise notes in `editHistory` (`src/domain/history.ts`) and seeded `flat-barbell-bench-press` with a persistent note in `src/data/memory-repository.ts`.
- Removed the Session note bar, state, and styles from `src/components/ActiveSessionView.tsx` and replaced them with per-entry debounced (`300 ms`) note persistence that flushes on blur, unmount, and before Finish, and cancels on entry removal or Discard.
- Added a compact `FileText` header icon button to `src/components/ExerciseEntryCard.tsx` that toggles an inline `TextInput` below the header/rest bar; collapsed cards with a note display a tappable 2-line preview, while empty cards add zero vertical height.
- Removed the Session note display/input from `src/components/SessionDetail.tsx` and added per-exercise `TextInput` fields in Edit Session mode alongside the existing per-exercise note display in view mode.
- Updated `src/data/repository.contract.test.ts`, `src/domain/backup.test.ts`, `DESIGN.md`, and `GLOSSARY.md`.

**Implementation choices.** Kept the legacy `sessions.note` column and `Session.note` field in the backup/import schema so existing Native Backup v2 files and legacy imports stay backward compatible without a destructive migration. Editing a completed session in Progress updates only that session's snapshot without overwriting the current persistent note. Placing the note toggle in the card header keeps empty cards compact, matching the earlier card-compression preference.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` (92 tests) passed. Visual inspection on web and physical Android testing remain manual.

## 2026-12-24 — Move E1RM calculator to Settings and rest progress bar below exercise name

**User request.** Move E1RM out of active workout sessions into Settings as a standalone calculator, and move the red rest countdown progress bar on exercise cards from the bottom to the top right below the exercise name.

**User preferences.**
- Keep live session set rows clean without inline per-set `E1RM` labels; provide E1RM as an on-demand calculator in Settings instead.
- Show the red rest countdown progress bar directly beneath the exercise title/muscle header rather than above the card footer.

**Implemented.**
- Removed inline `E1RM` calculation and display from `src/components/SetRow.tsx`, keeping gold PR feedback (`1RM PR` / `Rep PR`) intact.
- Moved `<RestProgressBar entryId={entry.id} />` in `src/components/ExerciseEntryCard.tsx` to directly below the exercise header row (above the `SET / KG / REPS / DONE` column headers).
- Added an `E1RM Calculator` card in `src/app/settings.tsx` below `Preferences`, using `parseWeightInput`, `parseRepsInput`, `calculateE1RM`, and `settings.preferredUnit` (`kg`/`lbs`) with neutral recessed inputs and tabular `Barlow Condensed` output.
- Added `keyboardShouldPersistTaps="handled"` to `src/components/ScreenShell.tsx` so Settings controls respond on the first tap while calculator inputs are focused.

**Implementation choices.** Kept the calculator inline in `src/app/settings.tsx` following the preferred unit set in Preferences directly above it rather than adding a separate unit toggle or rep-percentage table; left Progress charts and PR detection using `calculateE1RM` unchanged.

**Pending.** Manual visual verification on web and Android remains pending.

## 2026-12-24 — Compress exercise cards, swipe-to-delete sets, set type dropdown, settings-only unit toggle, compact rest accessory

**User request.** Compress Active Session exercise cards so one exercise doesn't cover so much vertical space; replace each set's delete button with swipe-to-delete; remove the per-exercise `kg`/`lb` toggle and keep unit switching in Settings only; replace tap-to-cycle set types with a dropdown similar to `hypertrophy-lab`; and shrink the rest timer into a compact accessory instead of its own dedicated block.

**User preferences.**
- Per-exercise `kg`/`lbs` switching is removed in favor of a single unit toggle in Settings.
- Deleting a set uses a horizontal swipe-to-delete gesture rather than a dedicated right-hand trash button.
- Set category selection uses a descriptive dropdown (`Working Set`, `Warmup Set`, `To Failure`, `Dropset`) instead of cycling on tap.
- Rest controls live as a compact accessory rather than a full-width multi-row section.

**Implemented.**
- Installed direct Expo-compatible dependencies `react-native-reanimated`, `react-native-worklets`, and `react-native-gesture-handler` (`npx expo install`) and wrapped the app root (`src/app/_layout.tsx`) and modal `Sheet` (`src/components/Controls.tsx`) with `GestureHandlerRootView`.
- Rebuilt `src/components/SetRow.tsx`:
  - Removed the right-hand trash button and added UI-thread left swipe-to-delete (`usePanGesture` + `GestureDetector` with `activeOffsetX`/`failOffsetY` axis locking, momentum projection, threshold light haptic via `useAnimatedReaction` + `scheduleOnRN`, solid crimson armed backdrop, reduced-motion support, and `delete` accessibility action).
  - Replaced tap-to-cycle with an anchored `SET TYPE` dropdown modal showing `Working Set`, `Warmup Set`, `To Failure`, and `Dropset` with badges, descriptions, and active checkmark (neutral charcoal surface per `DESIGN.md`).
  - Tightened row height (`38px` visual with `hitSlop={4}`) and spacing.
- Compressed `src/components/ExerciseEntryCard.tsx`:
  - Collapsed title, muscle meta, and unboxed `↑`/`↓`/trash controls onto a single compact header row and removed the per-exercise unit toggle and delete-column spacer.
  - Combined `+ ADD SET` (left) and the compact `RestControls` accessory (right) onto one footer row with a `3px` animated `RestProgressBar` above it when a timer is active.
- Rebuilt `src/components/RestControls.tsx` into a compact inline capsule (`⏱ MM:SS | ▶` when idle; `⏱ MM:SS | +15s | ×` when active) plus a centered neutral Rest Timer duration picker modal (`−15s`/`+15s`, presets `0:45`–`4:00`, `Start Rest`/`Reset Rest`) and Reanimated `RestProgressBar`.
- Removed per-exercise unit switching from `src/components/ActiveSessionView.tsx` and `src/components/SessionDetail.tsx`, and updated the Settings `KG`/`LBS` toggle (`src/app/settings.tsx`) to also update entries in any currently active session while keeping completed session history intact.

**Implementation choices.** Keeping `repository.updateExerciseEntryUnit` in the data layer lets Settings immediately update an in-progress session without changing the database schema or repository contract. Putting the compact rest accessory on the card footer opposite `+ ADD SET` preserves header width for long exercise names down to 320 px screens.

**Pending.** Physical Android device feel-check for swipe-to-delete (flick threshold, mid-flight interrupt, vertical scroll handoff, haptic timing) and visual inspection on web/Android remain manual.

## 2026-12-24 — Capture product truth in PRODUCT.md (/impeccable init)

**User request.** Run `/impeccable init` to record durable product context for future design work.

**User preferences.** Confirmed `android` as the primary platform (Android APK first; `npm run web` is local dev preview only), public indie Android release (GitHub Releases / Play Store) for general hypertrophy lifters as the target audience, strictly offline/local-only with zero accounts, cloud sync, or subscriptions as a binding constraint, and `comp-first` (`"buildPath": "comp"`) for any future landing pages or showcase surfaces (app screens remain code-first).

**Implemented.**
- Created `PRODUCT.md` (schema v1) capturing platform, users, product purpose, positioning, operating context, capabilities/constraints, brand commitments, evidence on hand, product principles, and accessibility baseline without modifying `DESIGN.md`.
- Recorded `"buildPath": "comp"` in `.impeccable/config.json`; skipped live-mode web config because the product platform is `android`.

**Pending.** Public release distribution mix (GitHub Releases vs. Play Store timing), Play Store listing copy/assets, and potential future iOS support remain explicitly marked as open decisions in `PRODUCT.md`.

## 2026-12-24 — Convert destructive confirmations to centered popup dialogs

**User request.** Change the inline "Discard Active Session?" confirmation into a popup instead of showing inside the active layout, and do the same for similar confirmations across the app.

**User preference.** Destructive confirmations should appear as popups rather than inline cards embedded inside the screen or form layout (reversing the earlier inline `ui.confirmation` implementation choice used in Active Session, Routine Details, and Edit Custom Exercise).

**Implemented.**
- Added `colors.scrim` (`rgba(8, 8, 10, 0.78)`) in `src/theme/tokens.ts` and a shared `ConfirmDialog` component in `src/components/Controls.tsx` (neutral charcoal card on dimmed scrim, neutral cancel button, red danger action text without red borders or tinted fills per `DESIGN.md`, tap-outside dismiss, and a `withinModal` overlay mode for dialogs opened from inside an existing modal without stacking native modals).
- Converted all inline confirmations to `ConfirmDialog`:
  - `src/components/ActiveSessionView.tsx` — Discard Active Session popup (dismissing the soft keyboard before opening).
  - `src/components/Routines.tsx` — Delete Routine popup (`withinModal` inside Routine Details, with Android back dismissing the popup first).
  - `src/components/CustomExerciseModal.tsx` — Delete Exercise popup (`withinModal` inside Edit Custom Exercise).
- Unified the remaining destructive `Sheet` confirmations onto `ConfirmDialog` so all destructive prompts look and behave consistently:
  - `src/app/(tabs)/exercises.tsx` — Delete Exercise from the Exercises list.
  - `src/components/SessionDetail.tsx` — Delete Completed Session.
  - `src/app/settings.tsx` — Replace all data (Native Backup restore).

**Implementation choices.** Using an in-modal `StyleSheet.absoluteFill` overlay (`withinModal`) for Routine Details and Edit Custom Exercise avoids stacking two React Native `<Modal>` components on Android/iOS, while unifying Exercises list delete, Completed Session delete, and Backup restore onto `ConfirmDialog` removes redundant `Sheet` headers and keeps destructive styling consistent. Left non-destructive `Rep-Typo Guard` on `Sheet`.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` passed. Visual inspection on web and physical Android testing remain manual.

## 2026-12-24 — In-session custom exercise creation and deleting any exercise

**User request.** Allow creating and adding a custom exercise directly during an active workout session when a built-in exercise isn't found, and allow deleting any exercise including built-in exercises.

**Implemented.**
- Added `isBuiltinExerciseId` and `mergeExerciseCatalog` in `src/domain/exercises.ts` so deleted built-in exercises are marked archived in merged catalogs (hiding them from the Exercises list and all pickers while preserving muscle and bodyweight metadata for past Sessions, Progress charts, Effective Volume, and existing Routines/Active Sessions).
- Added SQLite migration 7 (`deleted_builtin_exercises`), `listDeletedBuiltinExerciseIds` / `deleteBuiltinExercise` in both SQLite and memory repositories, and backward-compatible `deletedBuiltinExerciseIds` (default `[]`) in Native Backup v2 (`src/domain/backup.ts`).
- Exported `CustomExerciseForm` from `src/components/CustomExerciseModal.tsx` (with optional `initialPrimaryMuscle` and `submitLabel`, and unified "Delete Exercise" wording) and embedded it inside `ExercisePickerModal`'s single modal so lifters in an Active Session (or Routine editor) can tap `+ NEW` in the header or `CREATE CUSTOM EXERCISE` in the empty state—pre-filling their search text and selected muscle—to create and immediately add the new custom exercise without leaving the workout.
- Added a `Trash2` delete button with a neutral-panel confirmation sheet (per `DESIGN.md`) to every exercise card—both custom and built-in—in `src/app/(tabs)/exercises.tsx`, and filtered deleted built-in exercises across `useCatalog`, `WorkoutScreen`, `ActiveSessionView`, `Routines`, and `SessionDetail`.

**Implementation choices.** Deleting a built-in exercise soft-hides it via `deleted_builtin_exercises` rather than removing its static metadata so historical workouts, Muscle Coverage, PRs, and legacy imports retain muscle groups and bodyweight flags. Also wired in-picker custom exercise creation into `Routines` (sharing `WorkoutScreen`'s handler) and skipped adding an unrequested "restore deleted built-ins" screen.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` (90 tests) passed. Visual inspection on web and physical Android testing remain manual.

## 2026-12-24 — Compact custom routine cards with routine details modal

**User request.** Compact the custom routine cards on the Workout screen, turn each card into a button that opens routine details, and move all four action buttons (`Start`, `Edit`, `Duplicate`, `Delete`) inside the details view to clean up the cards.

**User preference.** Move all 4 buttons (`Start`, `Edit`, `Duplicate`, `Delete`) inside the details modal rather than keeping a `Start` button on the card, so each routine row stays a single clean tap target.

**Implemented.**
- Replaced each verbose `SurfaceCard` + 4-button row in `src/components/Routines.tsx` with a compact `Pressable` card showing the routine name, a single `N exercises · M sets` tabular count line, and a right `ChevronRight`, grouped with tight `8px` spacing.
- Added a full-screen slide Routine Details modal matching the New/Edit Routine modal layout: pinned routine-name header with `X` dismiss, numbered exercise list with right-aligned target sets separated by subtle charcoal dividers, neutral `Edit` / `Duplicate` / `Delete` actions (`colors.danger` text/icon only, no tinted fill or red border), an inline neutral delete confirmation replacing the stacked `Sheet` modal, and a pinned crimson `START ROUTINE` footer CTA.
- Removed the unused `SurfaceCard` and `Sheet` imports from `src/components/Routines.tsx`.

**Implementation choices.** Matching the Routine Editor's slide modal shell, displaying 1-based exercise indices with single-card dividers, and using an inline confirmation panel (`ui.confirmation`) to avoid stacking a second modal on Android/iOS are implementation choices following `DESIGN.md`.

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` (87 tests) passed. Visual inspection on web and physical Android testing remain manual.

## 2026-12-24 — Remove Home Effective Volume card and refine recent Home sections

**User request.** Remove the redundant Effective Volume section inside the Home tab (reversing the 2026-12-21 decision to keep the expandable Effective Volume bars below the weekly grid, since the `Muscle coverage` tile now opens the full breakdown) and have Codex use `/impeccable` to refine the Recent Personal Records and Recent Completed Sessions sections.

**Implemented.**
- Removed the standalone `Effective Volume` card, its local `expanded` state, and its bar styles from `src/app/(tabs)/index.tsx`, while keeping `effectiveVolume(week, catalog)` for the `Muscle coverage` tile count (`N / 13`).
- Delegated the visual refinement of `Recent Personal Records` and `Recent Completed Sessions` to Codex using Impeccable's Operate and polish guidance:
  - Structured `recentPRs` in `src/domain/volume.ts` to return `{ setId, exerciseName, kind, value }`, distinguishing `Weight PR`, `Rep PR`, and `Est. 1RM PR` without changing PR calculation rules, and updated `src/domain/volume.test.ts`.
  - Redesigned `Recent Personal Records` rows in `src/app/(tabs)/index.tsx` with primary white exercise names, muted PR-type sublabels, right-aligned gold `Barlow Condensed` tabular numerals, subtle charcoal row dividers, and clearer empty-state copy.
  - Refined `WorkoutSummary` (shared with the `Training days` weekly sheet) so titles and set counts sit on the top row, dates and timer-marked durations sit on the second row, long titles wrap to two lines, and subtle dividers separate rows.

**Implementation choices.** Keeping `Muscle coverage` counting direct and secondary work via `effectiveVolume`, structuring `recentPRs` into objects with `Weight PR` / `Rep PR` / `Est. 1RM PR` labels, and adding the `Timer` icon on session durations are implementation choices following `DESIGN.md` (no tinted fills or matching accent outlines; tabular numerals throughout).

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` (87 tests) passed, plus bundled-font glyph-width checks at 320 px width. Visual inspection on web and physical Android testing remain manual.

## 2026-12-24 — Three-month demo backup

**User request.** Create a simulated workout log to inspect analytics and visuals in the app.

**Implementation choices.** Generated a local Native Backup v2 at `.scratch/references/muscle-lab-demo-backup-3-months.json` for September 24 through December 24, 2026. It contains 52 completed sessions, four upper/lower routines, 24 built-in exercises and 1,018 sets in kg. Two lighter weeks break up the progression. The file is ignored by Git and does not change app defaults.

**Verified.** Restored and re-exported the JSON in isolated SQLite and memory repositories. Both preserved the data and produced 27 bench press chart points, three recent PRs and 914 qualifying sets across all 13 groups. On December 24, Last 7 days shows 75 qualifying sets and all four focus levels. Device and visual checks remain manual. Restore replaces all current data, so export a personal backup first.

## 2026-12-21 — Routine exercise drag handle and trash remove button

**User request.** Update the New/Edit Routine modal (reference `06.jpg`) to put a drag/reposition handle on the left, keep `− N Sets +` centered in the middle, and convert Remove to an icon button on the right (choosing X or trash).

**Implemented.**
- Replaced the `↑` and `Remove` buttons in `src/components/Routines.tsx` with a left `GripVertical` drag handle (built with `PanResponder`, locking sheet scroll during drag and deferring reorder until release) and a right `Trash2` icon button (matching `ActiveSessionView`, `ExerciseEntryCard`, and `SetRow`, since `X` is used for closing modals and clearing search).
- Centered the `− N Sets +` stepper in a single non-wrapping row sized to fit down to 320 px width (44 px minimum touch targets, neutral charcoal button with danger icon color per `DESIGN.md`).
- Added an optional `scrollEnabled` prop to `Sheet` in `src/components/Controls.tsx` so dragging locks the modal `ScrollView`.

**2026-12-21 follow-up redesign (`/impeccable`).** The user asked to redesign the New Routine screen because the stacked bordered buttons felt noisy and cramped. Replaced the floating dialog with a full-screen slide modal (`SafeAreaView` + `maxWidth: 620`) featuring a pinned header (`NEW ROUTINE` / `EDIT ROUTINE` + quiet `X` dismiss), a live `EXERCISES` summary (`N exercises · M sets` with tabular numerals), an empty state, stepped `surfaceCard` exercise rows with unboxed `GripVertical` (left) and `Trash2` (right, neutral at rest / danger on press), a single unified recessed `− N set(s) +` stepper capsule in the middle, a neutral `Add Exercise` button, and a pinned bottom footer with `SAVE ROUTINE` (`typography.ctaLabel` on `crimsonPrimary`).

**Verified.** `npm run type-check`, `npm run lint`, and `npm test` (87 tests) passed. Browser verification at `http://localhost:8082` was blocked earlier because Chrome remote debugging (`DevToolsActivePort`) was unavailable; manual browser and physical Android drag testing are pending.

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
