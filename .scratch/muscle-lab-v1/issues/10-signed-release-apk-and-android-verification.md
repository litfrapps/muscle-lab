# 10: Signed Release APK Pipeline & Android Verification Gate

**What to build:** Production Android release automation per ADR-0005 plus the final end-to-end verification gate before shipping Muscle Lab v1. Tagging a semver release (`v*`) or manually dispatching the release workflow with a version input runs full automated checks, configures Android release signing from repository secrets, builds a signed `arm64-v8a` R8-minified APK with strictly increasing `versionCode`, and publishes a versioned GitHub Release sourced from `CHANGELOG.md` with constant asset filename `muscle-lab.apk`.

**Blocked by:** 07: Home Dashboard & Monday–Sunday Effective Volume, 08: Progress Analytics, SVG Charts, Calendar & Session Editing, 09: Settings, Native Backup (v2 JSON), Legacy Import & CSV Export

**Status:** ready-for-human

- [x] Release workflow triggers on semver tags (`v*`) and manual workflow dispatch (accepting an explicit release tag/version input) and executes full `type-check`, `lint`, and automated tests before starting the Android build.
- [ ] Release pipeline derives `versionName` and a strictly increasing Android `versionCode` cleanly without modifying checked-in source files, configures release keystore signing strictly from repository secrets (zero keystores committed), and outputs an `arm64-v8a` R8-minified APK.
- [ ] Release pipeline publishes a versioned GitHub Release using notes extracted from `CHANGELOG.md` and uploads the constant asset filename `muscle-lab.apk` without maintaining a rolling `latest` tag.
- [x] Repository includes a concise `CHANGELOG.md` initialized for `v1.0.0` and clear keystore/secret setup notes so future upgrades install in place without wiping on-device SQLite data.
- [x] Full web preview E2E verification passes across all 4 tabs, `Settings`, Active Session logging, Rest Timer, Routines, Progress charts/editing, and Backup/Import on mobile and desktop viewports.
- [ ] Physical Android APK smoke checklist is documented and verified before tagging `v1.0.0`: clean install and upgrade-over-install preserving SQLite data, locked-screen Rest Timer notification (permission granted and denied fallback + stale-notification cancellation), Android numeric keyboard focus/scroll, haptics, and chimes.

## Comments

2026-12-20 — Ticket 10 remains open and uncommitted pending physical verification.

- Headless Chrome passed all four tabs and Settings at 390 × 844 and 1366 × 900. Coverage included Exercise creation, archive and Progress search, converted Ghost Values, Rep-Typo Guard, PRs, Rest Timer, Routines, weekly drill-down, chart inspection, calendar edits, deletion, backup, duplicate import and restore.
- Type-check, lint and all 78 tests passed. Isolated Expo Android prebuild generated the expected version and signing configuration. The production Android JavaScript bundle exported successfully.
- Workflow YAML parsing, shell syntax, version guards and changelog extraction passed locally. The signing and publication steps are implemented but remain unchecked until a real run. No Git remote or Android SDK is configured here. No release tag was created.
- Follow [Android release setup and device checks](../../../docs/android-release.md). Record both signed version codes and the device results before tagging v1.0.0.
