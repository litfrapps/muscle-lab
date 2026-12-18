# 0002: Normalized SQLite Behind a Thin Repository Seam

On Android, Muscle Lab stores all training data in normalized `expo-sqlite` tables with versioned migrations and foreign keys enabled, accessed through a thin repository interface. Every valid **Set** edit commits immediately to the single `in_progress` **Active Session** row set (enforced at the database level) so OS process kills never lose mid-workout sets, while half-typed numeric text stays in UI state until valid.

For `npm run web` PC preview, we provide a seeded in-memory adapter behind the same repository seam rather than maintaining a parallel browser persistence or migration engine.

## Considered Options

- **Single AsyncStorage JSON blob (like `e-pon`)**: simpler initially, but rewrites the entire history on every set tap, risks Android's 6 MB default AsyncStorage limit over years of lifting, and lacks atomic per-set crash safety.
- **Web SQLite (WASM + COOP/COEP) or full localStorage persistence on web**: adds build complexity and dual-migration maintenance for a preview-only target.

## Consequences

- Domain logic stays pure and testable without React Native or SQLite mocks.
- Automated repository tests can verify schema migrations, single `Active Session` enforcement, and atomic session finish/import transactions directly.
