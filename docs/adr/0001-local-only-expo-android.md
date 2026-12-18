# 0001: Local-Only Expo React Native Android App

Muscle Lab v2 is built from the ground up with Expo, React Native, Expo Router, and TypeScript (`com.litfrapps.musclelab`) as a 100% local-only Android APK with zero cloud database or authentication.

We deliberately dropped Clerk auth, Supabase, sync queues, and tombstones from legacy `hypertrophy-lab` because gym logging must be instant, offline-first, and zero-account. We keep Android Auto Backup (`allowBackup="true"`) enabled as a passive OS safeguard alongside explicit JSON backup/restore.

## Considered Options

- **Kotlin + Jetpack Compose**: smallest APK and native foreground service, but requires rewriting all TypeScript domain math and drops `npm run web` fast verification.
- **Flutter (Dart)**: smooth rendering, but introduces a new language/toolchain with zero TypeScript reuse.
- **Capacitor (WebView)**: fastest port of legacy Next.js UI, but retains WebView scroll, keyboard, and timer friction.
- **Disabling Android Auto Backup (`allowBackup="false"`)**: stricter air-gap, rejected because passive OS backup is a helpful safeguard against phone loss alongside explicit JSON backups.

## Consequences

- Pure domain logic (`E1RM`, `PR`, `Effective Volume`, `Rep-Typo Guard`, importers) stays framework-agnostic TypeScript tested via `node --test`.
- A companion Vercel marketing/download website is strictly deferred until the v1 APK is polished.
