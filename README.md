# Party Pack Bend

A self-hosted, bilingual (**English** / **Español `es-MX`**) living-room party game pack powered by [Bend 2](https://bend-lang.com/) on **both** the native HTTP game server and the shared browser UI/3D stage logic, paired with an offline Three.js 3D TV stage and an optional Tauri v2 mobile controller app. Put `/tv` on a big screen and have 2–8 players join from their phones over your home Wi-Fi—no accounts, no internet, and no frontend bundler required.

---

## Quick Start

### 1. Run directly from source (Linux)
```bash
./run.sh          # defaults to port 8080
./run.sh 9000     # custom port
```
`run.sh` automatically compiles `web/ui_bend.mjs` and `party-server` with Bend if missing or stale, prints the LAN URLs for the TV and phones, and starts the server.

### 2. First-time Linux setup
If Bend 2.0.40 is not installed yet:
```bash
./install-linux.sh
./run.sh
```
`install-linux.sh` verifies `clang`, downloads Bend 2.0.40 for Linux `x86_64` or `arm64` with SHA-256 verification, compiles `web/ui_bend.mjs` and `party-server`, checks `web/`, and runs `bend PROOF.bend`.

### 3. Build & use the self-extracting Linux installer
```bash
./scripts/build-linux-installer.sh
```
Produces:
- `dist/party-pack-bend-linux-x64.tar.gz`
- `dist/party-pack-bend-linux-x64-installer.sh`

Includes `party-server`, `src/`, `web/` (incl. `ui_bend.mjs`, `stage3d.js`, `vendor/`), `tests/`, `LAWS.bend`, `PROOF.bend`, `mobile-tauri/` (without `node_modules`/`target`), `run.sh`, `install-linux.sh`, and `README.md`.

On another Linux x64 machine:
```bash
bash party-pack-bend-linux-x64-installer.sh          # extracts to ./party-pack-bend/
bash party-pack-bend-linux-x64-installer.sh --run    # extracts and starts ./run.sh
```

---

## How to Play (TV + Phones)

1. Start the server with `./run.sh`.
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

## Included Games (10 Bilingual Games)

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

---

## Formal Proofs (`LAWS.bend` & `PROOF.bend`)

Run Bend's theorem checker to verify layout non-overlap, 3D stage pedestal spacing, XSS HTML escaping, anti-reset screen-key invariants, bilingual text normalization, and zero-secret-leak game view invariants:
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
  - `src/http.bend` — HTTP/1.1 reader (handles split header/body packets), case-insensitive `Content-Length`, UTF-8-aware URL query decoding, CORS response builders, and strictly whitelisted chunked static/file IO (up to 4 MB, incl. `/ui_bend.mjs`, `/stage3d.js`, `/vendor/three.module.min.js`).
  - `src/prompts.bend` — Loads bilingual prompt JSON banks from `web/prompts/<slug>.json`.
  - `src/engine.bend` — Pure room manager, API router, VIP/token auth, reconnection, 10-game dispatch, and version-gated polling ticks.
  - `src/main.bend` — `TCP.listen` server and 100 ms `TCP.try_accept` loop that ticks active rooms synchronously with zero data races.
  - `src/games/*.bend` — 10 pure, self-contained game state machines.
- **Shared Bend UI (`web/ui_bend.mjs`)**
  - `src/ui_layout.bend`, `src/ui_scene3d.bend`, `src/ui_client.bend` — Compiled to ES module for viewport CSS geometry, 3D stage state, anti-reset screen keys, SFX/speech cues, HTML escaping, and drawing size checks.
- **Offline Web & 3D Clients (`web/`)**
  - `tv.html`, `phone.html`, `app.js`, `style.css`, `stage3d.js`, `vendor/three.module.min.js`, and `prompts/*.json`.
- **Native Mobile Controller (`mobile-tauri/`)**
  - Optional Tauri v2 wrapper packaging the phone client for Android, iOS, or desktop.

---

## HTTP API Summary

- `POST /api/room/create` — Body `{ "lang"?: "en"|"es" }` → `{ ok, room_code, lang }`.
- `POST /api/room/join` — Body `{ "room", "name", "token"? }` → creates player or reconnects by matching `token`.
- `GET /api/state?room=XXXX&role=tv|player&player=ID&ver=N` — Returns `{ ok, unchanged: true, version, timer_ms, timer_total_ms }` when unchanged, or full room + per-viewer `view` JSON.
- `POST /api/action` — Body `{ "room", "player_id", "token", "kind", "payload" }` for global actions (`select_game`, `set_lang`, `start_game`, `back_to_lobby`, `skip_timer`) and active game actions.
