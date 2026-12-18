# 0005: Split Fast CI and Tag-Triggered Signed APK Releases

GitHub Actions uses two separate workflows instead of building Gradle on every commit:
1. `ci.yml` runs on every push and PR (~30s): `npm run type-check`, `npm run lint`, and `npm test`.
2. `release-apk.yml` runs on semver tags (`v*`) and `workflow_dispatch`: runs full checks, derives `versionName` and strictly increasing `versionCode`, builds a signed `arm64-v8a` R8-minified APK, and publishes a versioned GitHub Release with `CHANGELOG.md` notes and a constant asset filename `muscle-lab.apk`.

Because GitHub automatically resolves `/releases/latest/download/muscle-lab.apk` to the newest non-prerelease tag, we do not maintain a separate rolling `latest` tag.

## Considered Options

- **Build APK on every push to `main` (like `e-pon`)**: wastes ~10 minutes of Gradle minutes per doc/refactor commit and risks stale rolling-release overwrites.
- **EAS Build**: adds cloud build queues and quota limits unnecessary for a public/private GitHub Actions release pipeline.

## Consequences

- One release `.jks` keystore must be generated once locally, backed up securely outside GitHub, and stored in 4 repository secrets so future APK updates install cleanly over older versions without wiping SQLite data.
- Before tagging any release that changes SQLite schema, test installing the signed APK directly over the previous release build on a physical device.
