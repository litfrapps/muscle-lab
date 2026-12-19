# 02: Exercise Catalog, Fuzzy Search, Favorites & Custom Exercises

**What to build:** A complete, searchable Exercise library on the `Exercises` tab backed by Muscle Lab's thin repository seam (`MuscleLabRepository`) with both the SQLite adapter (versioned database schema upgrades + foreign keys) and seeded in-memory web preview adapter. Lifters can browse all 317 Built-in Exercises, find any Exercise instantly via typo-tolerant fuzzy search and Muscle Group/equipment/favorites filters, star favorites, create and edit Custom Exercises, and archive Custom Exercises safely on delete.

**Blocked by:** 01: Expo App Shell, Design Tokens & Fast CI

**Status:** done

- [x] All 317 Built-in Exercises are bundled with preserved canonical IDs, Primary Muscle, Secondary Muscles, equipment metadata, bodyweight flags, and search aliases matching legacy Hypertrophy Lab.
- [x] Pure domain fuzzy search supports Damerau-Levenshtein typo tolerance, alias matching, Muscle Group filtering, equipment filtering, and favorites filtering without React Native or SQLite imports.
- [x] `MuscleLabRepository` defines the thin persistence boundary with both a SQLite adapter (using a minimal SQL executor interface wired to `expo-sqlite` on Android and `node:sqlite` in automated tests) and a seeded in-memory web preview adapter.
- [x] Versioned SQLite schema upgrades initialize with foreign keys enabled and default Settings values (`kg` preferred unit, `120s` default rest, sound enabled, haptics enabled).
- [x] Lifters can browse, search, filter, favorite/unfavorite Exercises, create/edit Custom Exercises (name, Primary Muscle, zero or more Secondary Muscles, equipment, bodyweight flag), and archive Custom Exercises on delete from the `Exercises` tab.
- [x] Deleting a Custom Exercise archives it rather than hard-deleting it so it disappears from Exercise pickers while staying intact for historical Exercise Entries and Progress analytics.
- [x] Shared repository contract tests pass identically against both the `node:sqlite` SQLite adapter and the in-memory web adapter, alongside pure domain catalog/search tests.
- [x] Verified in local web preview on mobile and desktop viewports, plus `type-check`, `lint`, and automated tests passing.

## Comments

- User note (2026-12-20): Prune excessive Built-in Exercises down to a more reasonable set of common exercises later when appropriate (do not block or alter Ticket 02's 317-item legacy-ID baseline now).
- Verified via `npm run type-check`, `npm run lint`, `npm test` (32/32 tests including shared SQLite + memory contract & concurrency tests), Codex read-only review (concurrency, exclusive-transaction FK pragma, Unicode normalization, touch targets >= 44px, and WCAG contrast fixes applied), and live Chrome DevTools walkthrough (`390×844` mobile + `1280×800` desktop, 0 console errors/warnings).
