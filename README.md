# Party Pack Bend

A self-hosted, bilingual (**English** / **Español `es-MX`**) living-room party game pack powered by [Bend 2](https://bend-lang.com/) on **both** the native HTTP game server and the shared browser UI/3D stage logic, paired with an offline Three.js 3D TV stage, bundled artwork/audio assets, and an optional Tauri v2 mobile controller app. Put `/tv` on a big screen and have 2–8 players join from their phones over your home Wi-Fi or HTTPS tunnel—no accounts and no frontend bundler required.

> See [`DESIGN_RULES.md`](DESIGN_RULES.md) for the permanent TV Slop visual style guide (zero emojis, 3-tier button system, borderless surfaces, mobile atmospheric backgrounds, perspective comic SVG intro, motion, and Bend anti-overlap rules).

---

## Ubuntu Quick Install (From GitHub)

### 1. Source install (recommended)
```bash
git clone https://github.com/KapioKai/party-pack-bend.git && cd party-pack-bend && ./install-ubuntu.sh && ./run.sh --open
```
`install-ubuntu.sh` (wrapper for `install-linux.sh`) automatically installs any missing Debian/Ubuntu packages (`clang`, `curl`, `ca-certificates`, `tar`, `gzip`), downloads and SHA-256 verifies Bend 2.0.40 into `~/.bend/bin/bend`, symlinks `~/.local/bin/bend`, compiles `web/ui_bend.mjs` and `party-server` (including when `src/**/*.bend` changes), runs `bend PROOF.bend`, installs the `~/.local/bin/party-pack-bend` CLI launcher, and writes a desktop entry at `~/.local/share/applications/party-pack-bend.desktop`.

### 2. Prebuilt Linux x64 self-extracting installer
```bash
curl -fsSL https://raw.githubusercontent.com/KapioKai/party-pack-bend/main/releases/party-pack-bend-linux-x64-installer.sh -o party-pack-bend-installer.sh && bash party-pack-bend-installer.sh --run
```

### 3. Tunnel / Remote Play
When exposing your host through an HTTPS tunnel (for example `https://pablo-party.nimblr.me`):
- **TV stage:** `https://pablo-party.nimblr.me/tv`
- **Phones:** `https://pablo-party.nimblr.me/`
- **Local TV with tunnel QR code:**
  ```bash
  ./run.sh --public-url https://pablo-party.nimblr.me
  ```
  Passing `--public-url` (or `--tunnel`, or setting `PARTY_PUBLIC_URL`) opens/prints the local TV URL with `?public=...` so the QR code on your TV points phones directly to the HTTPS tunnel.
- **Start your own tunnel on a separate Ubuntu PC (zero-login Cloudflare Quick Tunnel):**
  ```bash
  cloudflared tunnel --url http://127.0.0.1:8080
  # then pass the printed URL into:
  ./run.sh --open --public-url https://<printed-subdomain>.trycloudflare.com
  ```
  If you already own a named Cloudflare tunnel configured in `~/.cloudflared/config.yaml`, run `cloudflared tunnel run <tunnel-name>` instead (never commit tunnel credentials to the repo).

---

## Quick Start

### 1. Run directly from source (Linux)
```bash
./run.sh                                          # defaults to LAN port 8080
./run.sh 9000                                     # custom port (backward-compatible)
./run.sh --port 9000 --open                       # custom port + open TV browser
./run.sh --public-url https://pablo-party.nimblr.me --open
```
`run.sh` automatically compiles `web/ui_bend.mjs` and `party-server` with Bend if missing or stale, prints the LAN (and optional tunnel) URLs for the TV and phones, optionally launches `xdg-open` on the TV URL once the server responds, and starts the server.

### 2. First-time Linux setup
If Bend 2.0.40 or build tools are not installed yet:
```bash
./install-ubuntu.sh   # or ./install-linux.sh
./run.sh --open
```

### 3. Build & use the self-extracting Linux installer
```bash
./scripts/build-linux-installer.sh
```
Produces:
- `dist/party-pack-bend-linux-x64.tar.gz`
- `dist/party-pack-bend-linux-x64-installer.sh`

Includes `party-server`, `src/`, `web/` (incl. `ui_bend.mjs`, `stage3d.js`, `assets/`, `vendor/`, `antislop-motion.css`), `tests/`, `LAWS.bend`, `PROOF.bend`, `mobile-tauri/` (without `node_modules`/`target`), `run.sh`, `install-linux.sh`, `install-ubuntu.sh`, and `README.md`.

On another Linux x64 machine:
```bash
bash party-pack-bend-linux-x64-installer.sh          # extracts to ./party-pack-bend/
bash party-pack-bend-linux-x64-installer.sh --run    # extracts and starts ./run.sh
```

---

## How to Play (TV + Phones)

1. Start the server with `./run.sh` (or `./run.sh --open` to launch the TV browser automatically, or `party-pack-bend` after running `./install-ubuntu.sh`).
2. Open the printed **TV stage URL** (`http://<LAN_IP>:8080/tv`) on a TV, projector, or laptop.
3. Click **Create Room** on the TV to get a 4-letter room code and scannable inline QR code.
4. Players scan the QR code or open `http://<LAN_IP>:8080/` on their phones, enter the room code and a name (up to 8 players).
   - Optional native controller: see [`mobile-tauri/README.md`](mobile-tauri/README.md) to build the Android/iOS/desktop Tauri v2 controller app.
5. The **first player to join is the VIP** and can select games, toggle `EN` / `es-MX`, start games (`>= 2` players), and return to the lobby.
6. The TV can also switch languages, select a game in the lobby, toggle SFX/Voice announcer, or skip a timer.

### LAN Firewall (`ufw`)
If phones cannot reach the host computer on your home Wi-Fi, allow the server port:
```bash
sudo ufw allow 8080/tcp
```

---

## Included Games (11 Bilingual Games)

### Classic Pack
| ID | English | Español (`es-MX`) | Players |
| --- | --- | --- | --- |
| `quip_clash` | Quip Clash | Duelo de Ingenio | 2–8 |
| `bluffalo` | Bluffalo | Búfalo de Mentiras | 2–8 |
| `doodle_duel` | Doodle Duel | Duelo de Garabatos | 2–8 |
| `vibe_scale` | Vibe Scale | Escala de Vibra | 2–8 |
| `slide_sabotage` | Slide Sabotage | Sabotaje de Diapositivas | 2–8 |

### Original Pack
| ID | English | Español (`es-MX`) | Players |
| --- | --- | --- | --- |
| `clue_babble` | Clue Babble | Charla de Pistas | 2–8 |
| `flea_market` | Flea Market | Mercado de Curiosidades | 2–8 |
| `housemate_chaos` | Housemate Chaos | Caos de Roomies | 2–8 |
| `sort_sprint` | Sort Sprint | Carrera de Orden | 2–8 |
| `chores_from_hell` | Chores from Hell | Tareas del Caos | 2–8 |
| `dream_deck` | Dream Deck | Baraja de Sueños | 2–8 |

---

## Android App (APK) via QR Code

Players can play instantly in any mobile browser with zero install, **or** install the signed `arm64-v8a` Tauri v2 Android controller APK (`releases/party-pack-bend.apk`):
- On the **TV lobby (`/tv`)**, a scannable **Android App (APK)** QR card sits in the bottom-right corner of the game grid — click it to enlarge for couch scanning.
- On the **Phone join page (`/`)**, tap **Download APK** directly or **Share QR** to show friends.
- Direct endpoint served by `party-server`: `GET /download/party-pack-bend.apk` (also attached on GitHub Releases).

---

## Formal Proofs (`LAWS.bend` & `PROOF.bend`)

Run Bend's theorem checker to verify all **49 formal laws** covering layout non-overlap, 3D stage pedestal spacing, XSS HTML escaping, anti-reset screen-key invariants, bilingual text normalization, safe `/assets/*` & `/dream_cards/*.svg` routing, authentic Dixit scoring, and zero-secret-leak game view invariants:
```bash
BEND_NO_TELEMETRY=1 bend PROOF.bend
```

---

## Architecture

Everything runs from one Bend 2 codebase:

- **Server (`party-server`)**
  - `src/types.bend` — Pure `Data` types for rooms, players, prompts, and the 5-function game contract.
  - `src/json.bend` — Wrapper around `ezjson` plus UTF-8-safe JSON escaping and serializers.
  - `src/util.bend` — Shared pure helpers for LCG PRNG/shuffling, accent-folding text normalization, exact UTF-8 byte length, scoring, and scoreboards.
  - `src/asset_path.bend` — Safe path validation, traversal blocking, and MIME-type mapping for static assets under `web/assets/` and surreal card SVGs under `web/dream_cards/`.
  - `src/http.bend` — HTTP/1.1 reader (handles split header/body packets), case-insensitive `Content-Length`, UTF-8-aware URL query decoding, CORS response builders, and strictly whitelisted chunked static/file IO (up to 64 MB binary streaming for `/assets/*` and `/download/party-pack-bend.apk`).
  - `src/prompts.bend` — Loads bilingual prompt JSON banks from `web/prompts/<slug>.json`.
  - `src/engine.bend` — Pure room manager, API router, VIP/token auth, reconnection, 11-game dispatch, and version-gated polling ticks.
  - `src/main.bend` — `TCP.listen` server and 100 ms `TCP.try_accept` loop that ticks active rooms synchronously with zero data races.
  - `src/games/*.bend` — 11 pure, self-contained game state machines (including `dream_deck.bend`).
- **Shared Bend UI (`web/ui_bend.mjs`)**
  - `src/ui_layout.bend`, `src/ui_scene3d.bend`, `src/ui_client.bend` — Compiled to ES module for viewport CSS geometry, 3D stage state, anti-reset screen keys, SFX/speech cues, HTML escaping, and drawing size checks.
- **Offline Web, Assets & 3D Clients (`web/`)**
  - `tv.html`, `phone.html`, `app.js`, `style.css`, `antislop-motion.css`, `stage3d.js`, `vendor/three.module.min.js`, and `prompts/*.json`.
  - `web/dream_cards/` — 50 hand-crafted surreal vector illustrations (`card_01.svg`–`card_48.svg`, `lobby_card.svg`, `stage_bg.svg`) for Dream Deck.
  - `web/assets/` — Bundled manifest (`assets_manifest.json`), `audio_helper.js`, game artwork & backdrops, 66 Slide Sabotage cards, 24 SVG avatars, SFX, looping music tracks, and bilingual (`en`/`es`) host voice MP3s.
- **Native Mobile Controller (`mobile-tauri/`)**
  - Optional Tauri v2 wrapper packaging the phone client (plus bundled Dream Deck SVGs) for Android, iOS, or desktop.

---

## HTTP API Summary

- `POST /api/room/create` — Body `{ "lang"?: "en"|"es" }` → `{ ok, room_code, lang }`.
- `POST /api/room/join` — Body `{ "room", "name", "token"? }` → creates player or reconnects by matching `token`.
- `GET /api/state?room=XXXX&role=tv|player&player=ID&ver=N` — Returns `{ ok, unchanged: true, version, timer_ms, timer_total_ms }` when unchanged, or full room + per-viewer `view` JSON.
- `POST /api/action` — Body `{ "room", "player_id", "token", "kind", "payload" }` for global actions (`select_game`, `set_lang`, `start_game`, `back_to_lobby`, `skip_timer`) and active game actions.
- `GET /download/party-pack-bend.apk` — Downloads the signed `arm64-v8a` Android controller APK (`application/vnd.android.package-archive`, `Content-Disposition: attachment`).
