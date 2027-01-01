# Party Pack Bend — Phone Controller (Tauri v2)

Guests do **not** need to install an app to play! However, if you want a standalone native Android APK, iOS IPA, or desktop preview controller wrapping the exact same offline phone UI (`web/phone.html`, `web/style.css`, `web/app.js`, and Bend-compiled `web/ui_bend.mjs`), use this Tauri v2 project.

## Option 1 — Instant Zero-Install LAN Play (Recommended)

1. Start the server on the host PC connected to the TV:
   ```bash
   ./run.sh
   ```
2. Open the TV stage URL printed by the server on the big screen.
3. Have every player scan the **QR code** on the TV with their phone camera (same Wi-Fi / LAN).
   The phone opens directly at `http://<LAN_IP>:8080/` with zero downloads and zero accounts.

## Option 2 — Native Phone Controller with Tauri v2

`scripts/sync-web.sh` uses relative paths only and stages:
- `../web/phone.html` → `dist/index.html`
- `../web/style.css` → `dist/style.css`
- `../web/app.js` → `dist/app.js`
- `../web/ui_bend.mjs` → `dist/ui_bend.mjs` (when compiled)

When launched inside Tauri (or standalone), pass `?server=http://<LAN_IP>:8080` or enter your host PC's LAN URL in the controller's Server URL bar. Two minimal Rust commands are exposed from `src-tauri/src/lib.rs`:
- `get_default_server_url() -> String`
- `probe_server(url: String) -> Result<bool, String>` (std TCP connectivity probe with timeout)

`app.security.csp` is `null` so plain local HTTP LAN servers work without TLS friction.

### Prerequisites
- Node.js 18+ and npm
- Rust (`rustup`, `cargo`) + Tauri v2 system deps for your OS
- Built `web/ui_bend.mjs` (compile from repo root with `BEND_NO_TELEMETRY=1 bend src/ui_client.bend -o web/ui_bend.mjs`)

### Install CLI & Test Sync
```bash
cd mobile-tauri
npm install
npm run sync-web
```

### Desktop Controller Preview (390×844)
```bash
npm run dev
# Or build a standalone desktop binary:
npm run desktop:build
```

### Android APK Build (Linux / macOS / Windows)
1. Install Android Studio / Android SDK + NDK and set `ANDROID_HOME` and `NDK_HOME`.
2. Add Rust Android targets:
   ```bash
   rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
   ```
3. Initialize and build:
   ```bash
   npm run android:init
   npm run android:build
   ```

### iOS IPA Build (macOS + Xcode)
1. Install Xcode and CocoaPods / command-line tools.
2. Add Rust iOS targets:
   ```bash
   rustup target add aarch64-apple-ios x86_64-apple-ios aarch64-apple-ios-sim
   ```
3. Initialize and build:
   ```bash
   npm run ios:init
   npm run ios:build
   ```

### Store Icons (Optional)
Placeholder RGBA PNG icons (`32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.png`) are included in `src-tauri/icons/` so Tauri builds out of the box. For full store bundles (`.icns` / `.ico` / adaptive Android layers), run:
```bash
npx tauri icon src-tauri/icons/icon.png
```
