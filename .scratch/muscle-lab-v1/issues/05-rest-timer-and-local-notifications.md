# 05: Automatic Rest Timer & Best-Effort Local Notifications

**What to build:** A persisted, timestamp-accurate Rest Timer that automatically starts when a Set is marked complete, remembers each Exercise's preferred rest duration (falling back to the global default of `120s`), renders an inline animated progress bar on the active Exercise Entry card plus mirrored remaining time in the persistent mini Active Session bar, schedules a best-effort high-priority Android local notification, and degrades gracefully when notification permission is denied.

**Blocked by:** 03: Core Active Session Logger (Start, Log Sets, Finish & Discard)

**Status:** ready-for-agent

- [ ] Marking a Set complete automatically starts the Rest Timer using the remembered rest duration for that Exercise (or global default `120s` if unset), persisting both the absolute end timestamp and active notification identifier in storage so app backgrounding, screen locks, and OS restarts preserve exact remaining time.
- [ ] Rest Timer pure state machine computes remaining time from absolute end timestamp and emits explicit schedule, replace, or cancel notification intents for start, extend (`+15s`), adjust/reset, skip, expiry, Session finish, and Session discard.
- [ ] Inline Rest Timer progress bar animates smoothly on the UI thread with `react-native-reanimated` (respecting system Reduced Motion), uses `tabular-nums`, provides `>= 44px` controls for `+15s`, reset/duration adjustment, and `Skip` with light haptic feedback, and mirrors live remaining time in the persistent mini Active Session bar.
- [ ] Adjusting an Exercise's rest duration persists immediately as that Exercise's remembered duration for future Sets and Sessions.
- [ ] On Android, starting or extending the Rest Timer schedules a local notification on a dedicated high-priority sound/vibration channel via `expo-notifications`, and any extend, reset, skip, finish, or discard cancels or replaces the prior scheduled notification so stale alerts never fire.
- [ ] If `POST_NOTIFICATIONS` permission is denied, the app degrades cleanly without nagging to an accurate in-app timer, completion banner, haptic alert, and chime (respecting Settings).
- [ ] Pure domain tests verify Rest Timer timestamp math and notification-intent transitions; repository contract tests verify persisted timer state and per-Exercise rest duration memory across SQLite and in-memory adapters.
- [ ] Verified in local web preview on mobile and desktop viewports, plus `type-check`, `lint`, and automated tests passing.
