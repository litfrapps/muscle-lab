# Muscle Lab — Project Rules

@./AGENTS.md

## 1. Project Summary
- **Name:** Muscle Lab (`com.litfrapps.musclelab`)
- **Purpose:** Fast, local-only hypertrophy workout logger and progressive overload tracker rebuilt from the ground up as the v2 successor to `hypertrophy-lab`, with zero cloud auth or backend dependencies.
- **Target Platform:** Android APK first (distributed via GitHub Releases), with `npm run web` for fast desktop/mobile-viewport UI verification.

## 2. Tech Stack & Key Folders
- **Framework:** Expo + React Native + Expo Router + TypeScript (strict)
- **Persistence:** `expo-sqlite` (normalized tables + versioned migrations behind a repository seam; seeded in-memory web adapter for `npm run web`)
- **UI & Motion:** Custom obsidian/crimson `StyleSheet` primitives (`DESIGN.md` tokens), `react-native-reanimated`, `react-native-gesture-handler`, `expo-haptics`, `expo-audio`, `expo-notifications`, custom `react-native-svg` charts
- **Key folders:**
  - `src/app/` — Expo Router routes and layouts only
  - `src/components/` — custom UI primitives and feature components
  - `src/domain/` — pure TypeScript domain logic (E1RM, PRs, effective volume, rep-typo guard, backup/import) tested via `node --test`
  - `src/data/` — SQLite schema, migrations, repository seam, seeded web adapter, exercise catalog
  - `docs/` — `docs/agents/` skill config and `docs/adr/` architecture decision records
  - `.scratch/` — local Markdown specs and per-ticket vertical slices
- **Domain Docs:** Read `GLOSSARY.md`, `DESIGN.md`, and relevant `docs/adr/` files before designing or modifying features.

## 3. Essential Commands
```bash
npm run web           # Local web preview for fast UI verification
npm run type-check    # TypeScript compiler check (tsc --noEmit)
npm run lint          # Expo ESLint check
npm test              # Node built-in test runner (pure domain & repo tests)
```

## 4. Verification Loop (Required Before Finishing)
Before reporting any coding task as complete:
1. Run `npm run type-check`, `npm run lint`, and `npm test`.
2. For UI, layout, or interactive changes, start `npm run web` and verify the affected flows on `localhost` using `/browser` (checking mobile viewport first, then desktop).
3. Before `git push` on non-trivial changes, run `"" | codex exec review` for a cross-model diff check (uses ChatGPT quota). Use the `research` subagent for broad exploration to keep main chat context lean.
