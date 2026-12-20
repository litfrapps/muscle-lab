# Muscle Lab — Agent Rules

## Project history
- Read [change notes](docs/change-notes.md) before starting work. Follow the user's latest direction when preferences change.
- For every new request, change, or update, add a dated entry or update the relevant entry before finishing. Capture what needed changing, why the user wanted it, what changed, and anything still pending. Distinguish user preferences from implementation choices. Preserve earlier decisions when recording a reversal.

## Expo & React Native
- For UI changes, follow [DESIGN.md](DESIGN.md), especially the guidance on accent colors and borders.
- Prefer `npx expo install <pkg>` over `npm install` for Expo/RN-compatible native packages.
- Never hand-edit `/android` or `/ios` — this repo uses Expo CNG (`expo prebuild`); configure native settings in `app.json`, `app.config.js`, or config plugins.
- Keep non-route code outside `src/app/` (only Expo Router screens and layouts live in `src/app/`).
- Keep pure domain logic (E1RM, PRs, effective volume, rep-typo guard, import/export parsing) free of React Native imports so it runs fast under `node --test`.

## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context repo (`GLOSSARY.md` at root + `docs/adr/`). See `docs/agents/domain.md`.
