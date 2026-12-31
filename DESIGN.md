---
name: muscle-lab
description: High-contrast obsidian and crimson local-only hypertrophy workout logger engineered for one-handed speed and legibility in the gym.
theme: dark-only (v1)
colors:
  obsidian-ground: "#08080A"
  surface-recessed: "#101014"
  surface-card: "#141419"
  surface-elevated: "#1C1C23"
  surface-interactive: "#23232C"
  border-subtle: "#22222B"
  border-strong: "#32323F"
  ink-primary: "#F5F5F7"
  ink-secondary: "#A1A1AE"
  ink-muted: "#6E6E7C"
  crimson-primary: "#FF1E27"
  crimson-pressed: "#D9161E"
  pr-gold: "#F5B841"
  complete-green: "#22C55E"
  warmup-amber: "#F59E0B"
  failure-orange: "#FB923C"
  dropset-violet: "#A78BFA"
  danger: "#FF646B"
  anatomy-base: "#464651"
  no-direct-sets: "#747481"
  light-focus: "#FFD1AC"
  moderate-focus: "#FF8056"
typography:
  display-hero:
    fontFamily: "BarlowCondensed-Bold"
    fontSize: "34px"
    lineHeight: 1.08
    letterSpacing: "0.02em"
    fontVariant: "tabular-nums"
  metric-large:
    fontFamily: "BarlowCondensed-Bold"
    fontSize: "28px"
    lineHeight: 1.1
    letterSpacing: "0.01em"
    fontVariant: "tabular-nums"
  screen-title:
    fontFamily: "BarlowCondensed-SemiBold"
    fontSize: "24px"
    lineHeight: 1.15
    letterSpacing: "0.02em"
  section-header:
    fontFamily: "BarlowCondensed-SemiBold"
    fontSize: "16px"
    lineHeight: 1.2
    letterSpacing: "0.06em"
    textTransform: "uppercase"
  body-strong:
    fontFamily: "PlusJakartaSans-SemiBold"
    fontSize: "15px"
    lineHeight: 1.35
  body:
    fontFamily: "PlusJakartaSans-Medium"
    fontSize: "14px"
    lineHeight: 1.45
  numeric-input:
    fontFamily: "PlusJakartaSans-Bold"
    fontSize: "16px"
    lineHeight: 1.2
    fontVariant: "tabular-nums"
  meta:
    fontFamily: "PlusJakartaSans-Medium"
    fontSize: "12px"
    lineHeight: 1.4
  micro:
    fontFamily: "PlusJakartaSans-SemiBold"
    fontSize: "11px"
    lineHeight: 1.35
    letterSpacing: "0.04em"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  card: "16px"
  screen: "16px"
  section: "24px"
  bottom-safe: "32px"
rounded:
  bar: "4px"
  badge: "6px"
  input: "10px"
  control: "12px"
  card: "16px"
  sheet: "22px"
  pill: "999px"
touch-targets:
  minimum: "44px"
  set-check: "44px"
  primary-cta: "52px"
---

# Muscle Lab — Design System & UX Spec

## 1. Aesthetic Direction
- **Precision athletic instrument.** Use a deep obsidian `#08080A` canvas, stepped charcoal surfaces (`#101014` → `#141419` → `#1C1C23`), and neutral 1px dividers. Reserve `#FF1E27` crimson for primary actions, active states, and live overload focus.
- **Avoid tinted fills with matching accent outlines.** Never pair a thin colored border with a faint wash of the same hue on a panel, button, badge, or chip. This includes opaque colors that look translucent. Use neutral charcoal surfaces with an accent label or icon, or a solid accent fill with high-contrast text.
- **Discard confirmation.** Use a neutral panel and a neutral “Keep Logging” button. Put the danger color on the “Discard Session” label without outlining the button or panel in red.
- **No decorative slop:** No background gradients, no ambient radial blurs/glows, no fake glassmorphism, no broken image placeholders, no hard-coded hex values in screens.
- **Typography note (v1 experiment):** `Barlow Condensed` drives athletic headers and large stat numerals; `Plus Jakarta Sans` handles UI legibility. Every weight, rep, E1RM, tonnage, and timer readout MUST set `fontVariant: ['tabular-nums']`. All font families live in one token module so swapping/tuning (or testing `Orbitron` on the wordmark) takes a single edit.

## 2. Information Architecture
- **4 Bottom Tabs + Raised Center Action (`Home · Workout · (+) · Exercises · Analytics`):**
  - Center raised crimson circular button (`54×54` outer with `3px` cutout ring) starts an empty session from any tab (`+` icon) or switches to a `Play` icon to resume the live **Active Session**.
  1. **Home** — Tappable **Last Workout Recap** card (latest session title, relative day/duration, volume or exercise count, working sets, PR count + lead PR highlight; switches to live Active Session status or onboarding setup when no completed sessions exist), unwrapped 2×2 weekly stats grid (`Weekly volume`, `Muscle coverage`, `Working sets`, `Time trained`), 4-row **Quick Actions** column (`Start a Routine` one-tap launcher modal with active-session guard, `Body Check-in` shortcut with latest weigh-in/date, `Plate & 1RM Calculator` linking to `/calculators`, and `Recent Personal Records` dialog), and latest 3 tappable **Completed Sessions** (with session volume) and a direct link to **Analytics → History** (hamburger menu button in header opens **Settings**).
  2. **Workout** — Start an empty **Session**, launch from saved **Routines**, or resume the live **Active Session**.
  3. **Exercises** — 120 common **Built-in Exercises** + **Custom Exercises**, instant fuzzy search, **Muscle Group** / equipment / favorites filters, and "+ New Exercise". The edit pencil identifies custom exercises without a separate badge.
  4. **Analytics** — 3-segment precision telemetry (**Overview** volume curve, embedded muscle balance & antagonist ratios, 12-week consistency heatmap, rep-range/effort split, overload/stall radar, and Body Measurements preview; **Exercises** multi-metric SVG progression chart with PR pins, rep-bracket bests, and tabular session log; **History** intensity-shaded calendar and routine/muscle-filterable archive). Header button opens **Body Measurements** (`/measurements`) with interactive anatomical tape guides, unit switch (`cm`/`in`), trend charts, bilateral symmetry, and two-date over-time comparisons.
- **Persistent Mini Active-Session Bar:** Whenever an **Active Session** exists and the user is on `Home`, `Exercises`, or `Analytics`, a compact high-contrast bar docks directly above the bottom tab bar showing elapsed time + live **Rest Timer** countdown; tapping returns straight to `Workout`.
- **Settings (pushed from Home hamburger button):** Preferred weight unit (`kg`/`lbs`), saved tape measurement unit (`cm`/`in`), default rest timer stepper & presets + custom per-exercise rest overrides sheet, auto-start rest mode (`All sets`/`Skip warmups`/`Manual`), keep screen awake during Active Sessions, sound chimes & haptic switches, set-delete mode (`Swipe`/`Button`), Android rest notification status & test alert, **Native Backup** export (with freshness date) & pre-restore comparison/export-first safety modal, Sessions & Body Measurements CSV exports, **CSV Import** (Hevy, Strong, and Muscle Lab CSV), **Deleted Exercises** recovery sheet, and **Load Simulated Data** (isolated in-memory 12-week sandbox with a persistent slim top `SIMULATED DATA · Exit` banner that leaves real SQLite logs untouched and disables real backup/import actions while active).

### Muscle coverage
- Home counts groups with direct or secondary work this week. Its detail sheet opens on **Last 7 days** and also offers **This week** and **All time**. The sheet's **Direct work** count includes only groups with at least one direct working set.
- The front and back muscle map and the bars use one scale for direct set share. Gray marks zero, peach marks under 8%, coral marks 8% to under 18%, and crimson marks 18% or more. A white outline marks the selected muscle. Bar length compares direct sets with the leading group.
- Each row expands to show the exercises, direct and secondary counts, tonnage and effective volume. Keep Share and Sets centered above their own columns. Use 10–12 px side padding for the row and its details, with an 18 px chevron and a full-row tap target.

## 3. Gym-Floor Ergonomics (Active Session)
- **One-handed reach:** Primary actions (Add Set, Complete Set check button, Rest Timer `+15s` / `Skip`) stay >= 44px tall and avoid cramming tiny icons near screen edges.
- **Keyboard discipline:** Numeric weight/rep inputs use `decimal-pad` / `number-pad`, keep partial text in local input state until valid, and never leave the active set hidden behind the Android keyboard.
- **Ghost Values:** Uncompleted sets display prior-session weight/reps in muted `ink-muted` so the lifter knows the exact target to beat without extra taps.
- **Set Category Pills (opaque, high-contrast):**
  - `Working` (default neutral numeral), `W` (`warmup-amber`), `F` (`failure-orange`), `D` (`dropset-violet`).
- **Exercise Note:** Collapsed by default to a header icon on each **Exercise Entry** card (adding zero vertical height when empty); tapping expands an inline multiline input for cues, seat pins, or grip notes, and non-empty notes show a compact preview below the header when collapsed. Notes persist per **Exercise** across future **Sessions** while completed sessions keep their snapshot.
- **PR Feedback:** Completing a PR **Set** triggers immediate visual gold highlight (`pr-gold`), tactile success haptic, and subtle chime (respecting Settings).

## 4. Motion & Haptics Rules
- **Thread:** Animate `transform` and `opacity` on the UI thread via `react-native-reanimated`; respect system Reduced Motion (`useReducedMotion`).
- **Tactile feedback (`expo-haptics`):**
  - Set complete: `ImpactFeedbackStyle.Medium`
  - PR achieved: `NotificationFeedbackType.Success`
  - Rep-Typo Guard warning / destructive confirm: `NotificationFeedbackType.Warning`
  - Rest Timer `+15s` / steppers: `ImpactFeedbackStyle.Light`
- **Rest Timer:** Inline animated progress bar on the active **Exercise Entry** card plus mirrored countdown in the persistent mini bar.
