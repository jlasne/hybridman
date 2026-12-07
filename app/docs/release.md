# Release builds

How to build a store release of the app, locally or on CI.

## Version numbers

| Where | Value today | Rule |
|---|---|---|
| `android/app/build.gradle` fallback | versionCode `8`, versionName `1.8` | Used when no Gradle property is passed |
| Gradle properties | `-PversionCode=9 -PversionName=1.9` | Override per build, CI passes these |
| `package.json` `version` | `1.8.0` | Keep in step: `1.8.0` means versionName `1.8` |
| iOS (Xcode project) | MARKETING_VERSION `1.8`, CURRENT_PROJECT_VERSION `8` | Codemagic sets both: version from `package.json`, build number = latest uploaded + 1 |

- versionCode must go up by at least 1 for every upload to Play, even a test track. Play rejects a reused code.
- When you bump the version for good, change `package.json` (CI reads it for Android and iOS) and the fallbacks in
  `build.gradle` and the Xcode project in the same commit.

## Signing: upload key and Play App Signing

Play App Signing is ON with a Google-managed app signing key. We never hold that key.
We sign every AAB with our **upload key**. Play checks the upload key, then re-signs with the app key.

- Upload key file: `hybridman-upload.jks`, alias `hybridman-upload`, valid 10000 days.
- The `.jks` and its passwords live in the founder's password manager and in Codemagic
  (Code signing identities > Android keystores, reference name `hybridman_upload`).
- **Never in git.** `*.jks`, `*.keystore` and `keystore.properties` are gitignored.
- Lost upload key: ask Google for an upload key reset in Play Console (Setup > App signing). The app key is safe with Google, so users keep getting updates.

`android/app/build.gradle` picks the signing source in this order:

1. Codemagic env vars: `CM_KEYSTORE_PATH`, `CM_KEYSTORE_PASSWORD`, `CM_KEY_ALIAS`, `CM_KEY_PASSWORD`
2. `android/keystore.properties` (gitignored), with `storeFile`, `storePassword`, `keyAlias`, `keyPassword`
3. Neither: the release build is **unsigned** (fine for checks, Play refuses it). Debug builds are never affected.

## Build locally

Needs Node 24 for the Capacitor 9 CLI, a JDK 21 and the Android SDK.

```sh
cd app
PATH=/opt/node24/bin:$PATH npm run build
PATH=/opt/node24/bin:$PATH npx cap sync android
```

Option A: env vars for one shell session (nothing written to disk).

```sh
export CM_KEYSTORE_PATH=/path/to/hybridman-upload.jks
export CM_KEY_ALIAS=hybridman-upload
export CM_KEYSTORE_PASSWORD=...   # from the password manager
export CM_KEY_PASSWORD=...
```

Option B: `android/keystore.properties` (gitignored). `storeFile` is relative to `android/` or absolute.

```properties
storeFile=/path/to/hybridman-upload.jks
storePassword=...
keyAlias=hybridman-upload
keyPassword=...
```

Then build:

```sh
cd android
ANDROID_HOME=/opt/android-sdk ./gradlew clean :app:bundleRelease :app:assembleRelease -PversionCode=8 -PversionName=1.8
```

Outputs:

- AAB for Play: `android/app/build/outputs/bundle/release/app-release.aab`
- APK for sideloading on a test phone: `android/app/build/outputs/apk/release/app-release.apk`
- R8 mapping: `android/app/build/outputs/mapping/release/mapping.txt`

Check the signature before uploading. The SHA-256 must match the upload certificate shown in Play Console (Setup > App signing > Upload key certificate):

```sh
keytool -printcert -jarfile android/app/build/outputs/bundle/release/app-release.aab
apksigner verify --print-certs android/app/build/outputs/apk/release/app-release.apk
```

`./gradlew :app:signingReport` shows which signing config the release variant uses (`Config: none` means unsigned).

## Build on CI (Codemagic)

`codemagic.yaml` at the repo root has 3 workflows, all started by hand:

| Workflow | Output | Goes to |
|---|---|---|
| `ios-testflight` | ipa marked internal testing only | TestFlight internal testers. Such a build can never be sent to App Store review or external TestFlight |
| `ios-appstore` | ipa without that mark | App Store Connect. Internal testers get it too; submit it for review by hand |
| `android-release` | signed AAB + `mapping.txt` | Artifacts. Upload by hand until the `google_play` block is turned on |

All 3 run `npm ci`, then `npm run build` (typecheck + Vite), then `cap sync`. The version name comes from
`package.json` (`1.8.0` -> `1.8`).

### One-time setup (founder)

1. **Apple Developer > Identifiers > app.hybridman.muscles:** turn on Push Notifications. Do this before any profile
   exists: Release signs with `aps-environment=production`, and an older profile lacks it.
2. **Codemagic > Team settings > Integrations > Developer Portal:** add the App Store Connect API key, named exactly
   `Hybridman ASC` (key id `5DWHG8JM7P`, issuer `6b7fdd4f-be9b-49b5-909e-761d6eb8b8c7`, upload the `.p8`).
3. **Codemagic > Team settings > Code signing identities > iOS certificates:** generate (or upload) an Apple
   Distribution certificate with that integration. Then **iOS provisioning profiles:** fetch the App Store profile for
   `app.hybridman.muscles` (created after step 1). `ios_signing` only uses what is stored here; it fetches nothing.
4. **Codemagic > Team settings > Code signing identities > Android keystores:** upload the upload `.jks` with its
   password, alias and key password, reference name exactly `hybridman_upload`. Codemagic then exports
   `CM_KEYSTORE_PATH`, `CM_KEYSTORE_PASSWORD`, `CM_KEY_ALIAS`, `CM_KEY_PASSWORD`. The workflow stops if one is missing,
   and checks the AAB is signed.
5. **Codemagic > the app > Environment variables (later):** group `google_play`, variable
   `GCLOUD_SERVICE_ACCOUNT_CREDENTIALS` (secure): the JSON key of a Google Cloud service account invited in Play
   Console with release rights. Only needed when the `google_play` publishing block and its `groups` lines are turned
   on, after the first AAB was uploaded by hand.
6. **First iOS build only:** start `ios-testflight` with the variable `FIRST_UPLOAD=1`. App Store Connect has no build
   yet, so the build number lookup fails; that variable lets it start at 1. Later builds must not set it: a failed
   lookup then stops the build instead of reusing a number.
7. **After the first iOS build:** commit `ios/App/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved`
   from the build (or a Mac) so the Reception package version stays pinned.

- Android versionCode = Codemagic build number + 100, so CI codes start above the 8 used by hand.
- Publish the AAB to the Play internal or closed testing track. Upload `mapping.txt` with it.

## R8 (code shrinking)

Release builds run R8 (`minifyEnabled true`). Keep rules:

- Capacitor and its plugins ship their own rules: plugin classes and `@PluginMethod` methods keep their names, because Capacitor finds them by name.
- The Reception SDK ships its own rules. Its docs say the host app needs none.
- `android/app/proguard-rules.pro` adds a safety net: our own classes, the Capacitor bridge, the Reception public API, and line numbers for crash reports.

After adding a native plugin, build a release and check that its class name appears unchanged in `mapping.txt`.

## Play Console: first release (personal account)

- New personal developer accounts must run a **closed test with at least 12 testers for 14 days in a row** before Play allows a production release.
- Upload the signed AAB to the closed testing track, add the testers, and keep them opted in for the full 14 days.
