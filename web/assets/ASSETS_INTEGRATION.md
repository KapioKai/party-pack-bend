# Party Pack Assets Integration Guide

All visual, voice, and SFX assets live in `web/assets/` and are indexed in `web/assets/assets_manifest.json`.

## What is in `web/assets/`

- `images/lobby_banner.jpg` (1, Nano Banana JPG): 16:9 TV lobby backdrop.
- `images/games/*.jpg` (10, Nano Banana JPG): 16:9 game title cards (`quip_clash`, `bluffalo`, `doodle_duel`, `vibe_scale`, `slide_sabotage`, `clue_babble`, `flea_market`, `housemate_chaos`, `sort_sprint`, `chores_from_hell`).
- `images/stages/*.jpg` (10, Nano Banana JPG): 16:9 per-game full-screen TV stage backgrounds.
- `images/slides/*.jpg` (66, Nano Banana JPG): 16:9 comedy presentation slides for **Slide Sabotage** (with `caption_es` and `caption_en` in `assets_manifest.json`).
- `images/flea/*.jpg` (6, Nano Banana JPG): 1:1 weird antique curiosities for **Flea Market** (with `hint_es` and `hint_en` in `assets_manifest.json`).
- `images/avatars/*.svg` (24, pop-art SVG): 1:1 player avatars.
- `images/housemates/*.svg` (12, pop-art SVG): 1:1 **Housemate Chaos** cast portraits.
- `images/chores/*.svg` (8, pop-art SVG): 16:9 **Chores From Hell** task cards.
- `images/splashes/*.svg` (5, pop-art SVG): 16:9 TV reveal splashes (`splash_01_unanimous`, `splash_02_tie_breaker`, `splash_03_plot_twist`, `splash_04_final_round`, `splash_05_champion`).
- `audio/es/*.mp3` (66) & `audio/en/*.mp3` (66): bilingual neural host + co-host voice lines (`es-MX` and `en-US`).
- `sfx/*.mp3` (10): `player_join`, `button_pop`, `timer_tick`, `timer_urgent`, `times_up_buzzer`, `reveal_sting`, `vote_ding`, `round_start`, `victory_fanfare`, `sad_trombone`.
- `music/*.mp3` (5 seamless stereo loops, -18 LUFS): `lobby_lounge`, `thinking_groove`, `voting_tension`, `comedy_showdown`, `victory_party`.
- `audio_helper.js`: drop-in `window.PartyAssets` browser module (with automatic music ducking while `playVoice` speaks).

## Important Bend 2 Server Note (`src/http.bend` / `src/main.bend`)

`src/http.bend` currently serves only whitelisted text files via `File.read` (UTF-8).
Binary `.jpg` and `.mp3` files MUST be read and sent as raw bytes, because `File.read` corrupts binary files by replacing invalid UTF-8 bytes with `U+FFFD`.

To serve `/assets/*` cleanly in Bend 2:
1. Validate paths starting with `/assets/`: reject `..`, null bytes, or anything outside `[A-Za-z0-9_./-]`, and map `/assets/<rel>` to `web/assets/<rel>`.
2. Map extensions to MIME types:
   - `.jpg` -> `image/jpeg` (binary)
   - `.mp3` -> `audio/mpeg` (binary)
   - `.svg` -> `image/svg+xml; charset=utf-8` (text)
   - `.json` -> `application/json; charset=utf-8` (text)
   - `.js` -> `application/javascript; charset=utf-8` (text)
3. For binary `.jpg`/`.mp3`, open with `File.open(fpath, "rb")` (or `File.open_bytes` if needed) + `File.read_bytes(f, 65536)` in a loop, send the HTTP response headers with exact `Content-Length` (byte count) and `Cache-Control: public, max-age=86400` via `TCP.send`, then send the byte chunks via `TCP.send_bytes`.

## Frontend Usage (`web/tv.html` & `web/app.js`)

```html
<script src="/assets/audio_helper.js"></script>
```

```js
await PartyAssets.init("/assets");
PartyAssets.playVoice("lobby_welcome", lang); // "es" or "en"
PartyAssets.playSfx("reveal_sting");
const cardUrl = PartyAssets.gameCard("quip_clash");
const stageUrl = PartyAssets.stageBg("slide_sabotage");
const slides = PartyAssets.slideCards(); // 66 slides with { id, url, caption_es, caption_en }
const items = PartyAssets.fleaItems();   // 6 items with { id, url, hint_es, hint_en }
const avatars = PartyAssets.avatars();   // 24 avatars
```
