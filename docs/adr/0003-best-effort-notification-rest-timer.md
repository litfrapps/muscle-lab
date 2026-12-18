# 0003: Timestamp Rest Timer with Best-Effort Local Notification

The **Rest Timer** tracks an absolute `endTime` timestamp persisted alongside the active notification ID, paired with a scheduled `expo-notifications` alert on a dedicated high-priority sound/vibration Android channel. Resetting, extending (`+15s`), skipping, or finishing a **Session** cancels or replaces the scheduled notification.

If notification permission (`POST_NOTIFICATIONS`) is denied, the app degrades gracefully to an accurate in-app countdown and completion chime/haptic banner.

## Considered Options

- **Custom Kotlin Android Foreground Service (live lock-screen chronometer)**: ideal lock-screen UX, but requires custom native Android code and Expo config-plugin maintenance; deferred to v1.1+.
- **Mandatory `SCHEDULE_EXACT_ALARM` permission prompt on first launch**: adds intrusive Android 13+ system settings friction before proving real-device Doze delays exist.

## Consequences

- In-app countdown accuracy is guaranteed across backgrounding and screen locks because remaining time is computed from `endTime - Date.now()`.
- Physical Android device testing (screen locked, permission granted and denied) must verify whether exact-alarm opt-in is needed later.
