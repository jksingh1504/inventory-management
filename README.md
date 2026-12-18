# ShelfSafe — React Native / Expo Android project

This is a native React Native implementation of the uploaded ShelfSafe web application. It uses React Native views and SQLite; it is **not** a Capacitor wrapper and does not render the web application inside a WebView.

## Implemented in this mobile codebase

- Native first-launch shop setup and business-sector survey (including `Others`, limited to 20 characters).
- Offline-first local SQLite database for shop settings, products and transaction ledger.
- Dashboard, inventory list, search, low-stock and out-of-stock indicators, recent activity and history.
- Product create/edit/remove with photo selection, on-device image resizing/compression (JPEG, max 1600 px, 80% quality), category, SKU/barcode text, purchase/selling prices, expiry date, supplier and notes.
- Stock opening, stock in, customer return, sold, consumed, damaged, expired, lost, supplier return and correction transactions.
- Built-in compatible unit conversion for weight, volume, count and length, plus user-defined units with a base-unit conversion factor.
- SecureStore-backed 4–6 digit PIN lock; the app locks when it moves to the background and can be locked manually.
- Daily 9:00 AM local stock-review notification (requires Android notification permission).
- Password-protected AES backup with HMAC integrity check; backup export through Android share sheet and restore through the system file picker.
- Shop currency setting and local-only privacy model. No inventory API, remote analytics or cloud sync is configured.

## Important scope / limitations

This is a substantial native MVP migration, not yet a verified 1:1 parity port of every web feature. Google sign-in is intentionally not wired because the supplied repository contains no OAuth client IDs or authentication backend. The mobile app uses offline setup instead. More advanced web capabilities—multi-shift reminder scheduling, all product-specific packaging rules, supplier/category administration screens, barcode camera scanning, image deduplication/thumbnail pipeline, configurable stock-health modes, dark theme, automatic backup reminders and the full web app's data schema—still need dedicated native implementation and device testing.

Product photos are selected from the device library, resized to a maximum dimension of 1600 px, compressed to JPEG at 80% quality, and copied into the app's persistent product-images directory. If Android clears app data or a user moves the app database without its image files, photo references may need repair. Backups currently include database rows and settings; they do not bundle the image file bytes. Keep a separate copy of product photos if you need them outside the device.

## Requirements

- Node.js 20.19+ (Node 22 LTS recommended)
- Android Studio and Android SDK for local Android builds, or an Expo/EAS account for cloud builds
- JDK 17 (use the JDK version required by the Expo SDK/Gradle toolchain)

## Install and run

```bash
npm install
npx expo install --fix
npm run typecheck
npx expo start
```

Use Expo Go for basic preview where supported. For SQLite, notifications and other native modules, use an Android development build when Expo Go does not include the required native module version.

## Build an installable APK with EAS

1. Install and sign in to EAS:

   ```bash
   npm install --global eas-cli
   eas login
   eas build:configure
   ```

2. Build the internal-distribution APK:

   ```bash
   npm run build:apk
   ```

3. EAS will provide a build URL. Download the generated `.apk` from that build page and install it on an Android device.

The `preview` profile in `eas.json` is configured with `android.buildType: apk`.

## Build a release APK locally

```bash
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```

The output is normally `android/app/build/outputs/apk/release/app-release.apk`.

## Package identity

- App name: ShelfSafe
- Android application ID: `com.shelfsafe.inventory`
- Expo SDK: 54
- React Native: 0.81

## Data and security notes

All inventory records remain in the on-device SQLite database. The PIN verifier is stored in Android SecureStore. Backup encryption is password based; if the password is lost, the backup cannot be restored. Do not share backup passwords with anyone.
