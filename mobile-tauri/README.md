# Party Pack Bend — Phone Controller (Tauri v2)

Guests do **not** need to install an app to play! However, if you want a standalone native Android APK, iOS IPA, or desktop preview controller wrapping the exact same phone UI (`web/phone.html`, `web/antislop-motion.css`, `web/style.css`, `web/app.js`, Bend-compiled `web/ui_bend.mjs`, and `./assets/audio_helper.js`), use this Tauri v2 project.

## Option 1 — Instant Zero-Install Play (Recommended)

1. Start the server on the host PC connected to the TV:
   ```bash
   ./run.sh
   ```
2. Open the TV stage URL printed by the server on the big screen.
3. Have every player scan the **QR code** on the TV with their phone camera (same Wi-Fi / LAN at `http://<LAN_IP>:8080/`, or via the HTTPS tunnel).
   The phone opens directly in the browser with zero downloads and zero accounts.

## Option 2 — Native Phone Controller with Tauri v2

### Web Asset Sync (`npm run sync-web`)
`scripts/sync-web.sh` uses relative paths only and stages the controller shell into `dist/`:
- `../web/phone.html` → `dist/index.html`
- `../web/antislop-motion.css` → `dist/antislop-motion.css`
- `../web/style.css` → `dist/style.css`
- `../web/app.js` → `dist/app.js`
- `../web/ui_bend.mjs` → `dist/ui_bend.mjs` (when compiled)
- `../web/assets/audio_helper.js` → `dist/assets/audio_helper.js` (when present)

Run `npm run sync-web` whenever any file in `web/` (including `web/assets/audio_helper.js`) changes. Game art, audio, and `assets_manifest.json` stay on the server and are loaded cross-origin from `<server>/assets/` using `party-server`'s `Access-Control-Allow-Origin: *` CORS headers.

### Server URL: Default HTTPS Tunnel & LAN Override
When running inside the Tauri WebView (`window.__TAURI_INTERNALS__` detected):
- **Default HTTPS tunnel:** The **Server** field on the Join screen is pre-filled with **`https://pablo-party.nimblr.me`**, so remote and mobile-data players can connect over TLS immediately.
- **LAN server override:** To play against a local PC on the same Wi-Fi, edit the **Server** input in the Join screen's Server Settings panel to `http://<LAN_IP>:8080` (for example `http://192.168.1.42:8080`) and tap **Save Server**. You can also launch with `?server=http://<LAN_IP>:8080`. The override persists in `localStorage`, shows `→ <url>` once saved, and triggers a fresh cross-origin fetch of `/assets/assets_manifest.json`.
- **Android cleartext HTTP note:** Connecting to the default `https://pablo-party.nimblr.me` tunnel works under Android's default network policy. On Android 9+, overriding the server to a plain `http://<LAN_IP>:8080` LAN URL requires allowing cleartext traffic (e.g., `android:usesCleartextTraffic="true"` or a LAN-scoped `network_security_config.xml`) in the generated `src-tauri/gen/android/` manifest.
- **CSP note:** `app.security.csp` is set to `null` in `src-tauri/tauri.conf.json` so cross-origin server fetches and local LAN servers work without WebView CSP blocks.

Two minimal Rust commands are registered in `src-tauri/src/lib.rs`:
- `get_default_server_url() -> String` (currently returns the legacy placeholder `"http://192.168.1.100:8080"`; the web frontend defaults to `https://pablo-party.nimblr.me` in `web/app.js` and does not currently invoke this command)
- `probe_server(url: String) -> Result<bool, String>` (std TCP connectivity probe with a 1500ms timeout; not currently invoked by `web/app.js`)

### Prerequisites
- Node.js 18+ and npm
- Rust (`rustup`, `cargo`) + Tauri v2 system deps for your OS (on Linux, WebKitGTK 4.1 dev libraries such as `libwebkit2gtk-4.1-dev` and `libgtk-3-dev`)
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
Placeholder RGBA PNG icons (`32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.png` — 32×32, 128×128, 256×256, and 512×512 RGBA) are included in `src-tauri/icons/` so Tauri builds out of the box on Linux and mobile dev builds. For full store bundles (`.icns` / `.ico` / adaptive Android layers), run:
```bash
npx tauri icon src-tauri/icons/icon.png
```
