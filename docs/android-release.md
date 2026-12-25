# Muscle Lab Android releases

**v1.0.0 is pending physical Android verification.** Keep the tag unpublished until both signed builds and the checks below pass. Use an arm64 test phone and a separate test dataset. Export a Native Backup before testing upgrades.

## Configure signing once

1. Reuse the existing release key for every update. For a new app with no release key, run this command outside the repository. Enter passwords interactively.

   ```powershell
   keytool -genkeypair -storetype JKS -keystore muscle-lab.jks -alias muscle-lab -keyalg RSA -keysize 4096 -validity 10000
   ```

2. Back up the JKS and its passwords separately in secure storage outside GitHub. Record the signing certificate fingerprint with `keytool -list -v -keystore muscle-lab.jks`.
3. Configure the four GitHub Actions repository secrets. Keep the JKS, its base64 text and passwords out of the working tree and build logs.

| Secret | Value |
| --- | --- |
| ANDROID_KEYSTORE_BASE64 | Base64 of the binary JKS, on one line |
| ANDROID_STORE_PASSWORD | Keystore password |
| ANDROID_KEY_ALIAS | Signing alias, usually muscle-lab |
| ANDROID_KEY_PASSWORD | Private key password |

With GitHub CLI authenticated, PowerShell can pipe the base64 value directly to the secret. Replace OWNER/REPO with the intended repository.

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path .\muscle-lab.jks).Path)) | gh secret set ANDROID_KEYSTORE_BASE64 --repo OWNER/REPO
```

## Build a candidate

1. Add the exact heading `## v1.0.0` and its release notes in `CHANGELOG.md`, substituting the intended version for future releases.
2. From the trusted release commit, dispatch **Signed Android APK** with the version and **Publish** off. Download `muscle-lab.apk` from the workflow artifact. The workflow checks R8 output, ABI, package, version and signer.
3. Use the previous signed release as the baseline. For the first release, dispatch twice from the same commit to obtain two increasing version codes. This tests an in-place update. For schema changes use the actual previous schema build.
4. Record the phone model, Android version, commit, both version codes, signer fingerprint and results below. Attach evidence to the local ticket without private training data.

## Physical Android gate

- [ ] Install the baseline on a clean test phone. Launch offline. Create a Custom Exercise, favorite it, save a Routine, finish a Session and leave a second Active Session with completed Sets. Force-stop and reopen. Verify the data.
- [ ] Install the candidate over the baseline with `adb install -r muscle-lab.apk`. Verify the same package, certificate, history, Settings, Routine, Exercise and Active Session. Keep app data intact.
- [ ] Allow notifications. Start a Rest Timer and lock the screen. Check the alert time, sound and vibration, including after an extension or reset. Verify no stale notification after skip, discard, finish or confirmed restore.
- [ ] Deny notifications. Lock and unlock during rest. Check the remaining time against a clock, then verify the foreground completion banner, chime and haptic with each setting enabled and disabled. Check that permission prompts do not repeat.
- [ ] On a long Session, test weight decimals, partial input, reps, keyboard focus and scrolling on the last Set. Check the Rep-Typo Guard, a PR and ordinary Set feedback. Export, restore and inspect a Native Backup on the test device.

## Publish after approval

Push the approved stable `vMAJOR.MINOR.PATCH` tag or dispatch from the approved commit with **Publish** on. The workflow serializes releases, uses UTC seconds since 2020-01-01 for the Android version code, and publishes the versioned GitHub Release with `muscle-lab.apk` and `version.json` (used by the Android Settings in-app updater). Keep the same package ID and signing key. Check the release notes and the `releases/latest/download/muscle-lab.apk` and `releases/latest/download/version.json` links.
