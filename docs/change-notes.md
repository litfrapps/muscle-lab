# Muscle Lab change notes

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
