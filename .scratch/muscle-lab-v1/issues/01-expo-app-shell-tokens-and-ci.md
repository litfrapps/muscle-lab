# 01: Expo App Shell, Design Tokens & Fast CI

**What to build:** A bootable local-only Expo React Native app (`com.litfrapps.musclelab`) styled with Muscle Lab's dark-only obsidian-and-crimson design tokens, centralized athletic typography (`Barlow Condensed` + `Plus Jakarta Sans` with `tabular-nums`), a 4-tab navigation shell (`Home`, `Workout`, `Exercises`, `Progress`) plus a `Settings` route pushed from the `Home` header, working web preview mode, and a fast push/PR CI workflow running type-check, lint, and automated tests.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Expo Router app boots cleanly in local web preview with all 4 bottom tabs (`Home`, `Workout`, `Exercises`, `Progress`) and a `Settings` screen reachable from the `Home` header.
- [x] All colors, spacing, radii, touch-target minimums (`>= 44px`), and typography styles load from a single centralized design token module matching `DESIGN.md` (zero hard-coded hex colors in screens, zero background gradients or ambient glows, dark-only theme, `tabular-nums` ready for numeric readouts).
- [x] `Barlow Condensed` and `Plus Jakarta Sans` load cleanly and live in one token module so font tuning requires a single edit.
- [x] Expo app configuration targets Android package `com.litfrapps.musclelab`, keeps Android Auto Backup (`allowBackup="true"`) enabled per ADR-0001, and avoids hand-edited native directories.
- [x] Essential project scripts (`type-check`, `lint`, `test`, `web`) work cleanly on Windows and Linux.
- [x] Fast commit/PR CI workflow runs `type-check`, `lint`, and automated tests on every push and pull request without invoking Gradle APK builds (ADR-0005).
- [x] Verified in local web preview across mobile viewport first, then desktop viewport, with zero console errors or broken layout overflow.

## Comments

- Verified via `npm run type-check`, `npm run lint`, `npm test` (4/4), `npx expo export --platform web --clear`, read-only Codex review (all findings addressed), and live Chrome DevTools walkthrough (`390×844` mobile + `1280×800` desktop, 0 console errors, all 5 trimmed `.ttf` font assets loaded HTTP 200).
