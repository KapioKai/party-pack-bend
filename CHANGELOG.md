# Changelog

All notable changes to **TV Slop** (formerly **Party Pack Bend**) from `v1.0.0` through `v8.6.0`. Entries reflect actual repository history (`git log`).

## [8.6.0] - 2027-01-02

- **Formally Proven Bend 2 Runtime Anti-Overlap Rule (`src/ui_layout.bend`, `src/ui_client.bend`, `LAWS.bend`, `PROOF.bend`):** Added a pure, overflow-safe runtime rectangle overlap solver (`BoxItem`, `clamp_box_to_vp`, `boxes_disjoint_gap`, `separate_pair_h`, `separate_pair_v`, `separate_pair_2d`, `separate_pair_mode`, `resolve_box_list` with `4n` fuel, `count_box_overlaps`, `resolve_overlaps_json`) exported as `BendUI.resolve_overlaps` in `web/ui_bend.mjs`. Added 5 formal proofs (`runtime_overlap_clamp_inside_vp`, `runtime_overlap_pinned_invariant`, `runtime_overlap_separates_h`, `runtime_overlap_separates_v`, `runtime_overlap_2d_multi_pass_zero_remaining`) — **`118/118 ALL PROOFS CHECK`**.
- **Live Browser DOM Bridge (`web/js/bend_overlap_guard.js`, `web/app.js`, `src/http.bend`):** RAM-cached `bend_overlap_guard.js` in `core_js_files()` and wired `scheduleBendOverlapGuard` into `applyBendLayout`, `patchLiveAreas`, `mountNow` (lobby + active TV games), and `renderPhone` (lobby + active phone views). Measures live `getBoundingClientRect()` collision groups (TV floating banners vs cards/art, horizontal Vibe Scale pins & phone pills, 2D Clue Babble spiral chips vs center hub, and stage captions vs cast bar), calls `BendUI.resolve_overlaps`, shifts colliding nodes strictly via CSS `translate` (never mutating `transform` animations/tilts), resets cleanly before each pass (`data-bend-shifted="1"`), and publishes `window.__bendOverlapStats`.
- **Root CSS Anti-Overlap Polish (`web/game-themes.css`, `web/tv.html`, `web/phone.html`):** Leveled Dream Deck's `.dream-outcome-banner` (`--stamp-rot: 0deg`) so it clears Card `#4`, stacked Doodle Duel TV reveal badges cleanly above fighters, wrapped Doodle Duel phone fullscreen topbar (`390px`) into 2 readable rows (keeping row 1 action icons at `y <= 46px` and giving `CHAMPION` + prompt title full breathing room on row 2), and tightened Hub ES `Retomar Maratón` saved-game card spacing above the VIP prompt chip. Bumped cache-bust queries to `game-themes.css?v=14` and `app.js?v=16`.
- **Verification & Installer:** Extended `tests/verify_v8_vip_maraton_vibe_perf.py` with live `BendUI.resolve_overlaps` (`2D remaining=0, moved=2, 4.2ms`) and TV/Phone `window.__bendOverlapStats` (`ran=true, remaining=0`) checks. Passed `118/118` Bend proofs, native `party-server` compilation, static guards (`0` violations, balanced braces, `0` blurs), all 7 automated suites (`visual_proof_all_games` `38/38` `overflows=0 errors=0`), visually inspected all 4 refreshed contact sheets, and rebuilt `releases/party-pack-bend-linux-x64-installer.sh`.

## [8.5.0] - 2027-01-02

- **All-Borderless Phone UI (`web/game-themes.css`, `web/js/canvas_studio.js`, `web/phone.html`):** Scoped a complete borderless reset (`border: 0`, `outline: 0`, zero `!important`) to `body.role-player` covering the phone topbar, header actions, VIP companion cards (`EN LA TV` carousel, live vote bars, disclosures, 3-button remote, player chips, sticky lime CTA), Guest Lobby & 12-tile vote grid, all 12 in-game phone cards, inputs/textareas/selects, Doodle Duel floating docks & swatch indicators, and modals/dialogs. Replaced hard borders with warm tonal elevation and ambient state glows (white + lime glow for `TU VOTO` / leader, warm golden glow for VIP chip, crisp recessed fills for light-card inputs in Quip Clash/Bluffalo/Vibe Scale/Flea Market, and warm cream `#fef3c7` Chores sequence buttons), while keeping `:focus-visible` `#d4ff3f` accessibility outlines. Cleared inline borders/borderColor on Doodle Duel width dots and white swatch in `web/js/canvas_studio.js` (using soft `boxShadow`). Updated `web/phone.html` boot text to `TV Slop` and bumped cache-bust queries (`game-themes.css?v=13`, `app.js?v=15`; `tv.html` `game-themes.css?v=13`).
- **Verification & Installer:** Extended `tests/verify_v8_vip_maraton_vibe_perf.py` with 4-side `0px` border checks across visible VIP and Guest phone UI elements. Passed static checks (`node --check`, `antislop_text_guard.py --check-js`, balanced CSS braces, `0` blurs), all 7 automated suites (`visual_proof_all_games` `38/38` `overflows=0 errors=0`), refreshed Opus-muxed Video 1 (`8089 KB`, `20.6s`, `8` cues) + borderless VIP/Guest phone stills, visually verified all 12 phones (`ui_sheet_3_phones_all12.png`), and rebuilt `releases/party-pack-bend-linux-x64-installer.sh`.

## [8.4.0] - 2027-01-02

- **42-Tile Winding Perspective Maratón Map (`web/js/maraton_map.js`):** Switched curve sampling to a 512-step perspective-weighted arc-length lookup table (`rawCurvePoint`, `CURVE_CUM_W`, `sampleCurveU`) with tapered radii (`densityFactor = 0.68` for `>30 km`, minimum `6.8px`) so all 43 spaces (`0..42` km at Maratón's default 42 km goal) wind smoothly into the horizon with zero hairpin overlap (`minGapRatio = 1.113`). Upgraded backdrop scenery to a layered Mexican twilight fiesta diorama (`154` SVG paths/polygons: sunset-to-twilight sky, crescent moon, stars, clouds, sunbeams, volcanic peaks, 4-tier stepped Mesoamerican pyramid, colonial pueblo bell tower & church, rolling valley hills, cacti, agave, marigolds, perforated scalloped papel-picado bunting, dimensional roadbed, 3D extruded medallions, and ornate Talavera `42 km` finish arch). Fixed the `+2 KM!` burst badge teleporting to `(0, 0)` by nesting `.maraton-map-burst` inside `.maraton-map-burst-wrap` (`transform-box: fill-box; transform-origin: center;`), and removed inline `backdropFilter`.
- **App-Wide Borderless Buttons (`web/game-themes.css`, `web/antislop-motion.css`):** Extended borderless button styling (`border: 0`, crisp elevation shadows, `:focus-visible` `#d4ff3f` outlines) across TV topbar controls, phone actions, modal controls, game action buttons, option cards, vote cards, Maratón map/category/goal buttons, and Doodle Duel tools — matching high-specificity `body.role-tv:not(...)` and `body.role-player[data-game]` selectors without `!important`. Bumped cache-bust queries in `web/tv.html` and `web/phone.html`.
- **Compact Maratón Outcome Pill & Clean Reveal Stack (`web/game-themes.css`):** Shrunk `.maraton-outcome-banner` to a fit-content borderless pill (`inline-size: fit-content`, `--stamp-rot: -1.2deg`, `331px` on `"¡Luna acertó solo! (+2 km)"`), kept the reveal header row clean (`42 KM · LA IGNORANCIA · GUARDADO` + borderless `Mapa`), and stacked `.maraton-reveal-body`, `.maraton-answer-card`, and `.maraton-citation-plaque` vertically with zero overlap.
- **Verification & Installer:** Updated `verify_v8_vip_maraton_vibe_perf.py` and `record_v8_videos.py` to test Maratón at its default 42 km goal with deterministic burst waiting, geometric non-overlap checks across all 43 spaces, scenery count, borderless buttons, and reveal bounding-box clearance. Passed all 7 automated suites (`visual_proof_all_games` `38/38` `overflows=0 errors=0`), re-recorded Opus-muxed Video 2 (`2870 KB`, `10.4s`, `4` cues), visually verified all refreshed stills, and rebuilt `releases/party-pack-bend-linux-x64-installer.sh`.

## [8.3.0] - 2027-01-02

- **Rebranded to TV Slop:** Updated `appTitle` (EN & ES) in `web/js/i18n.js`, `<title>`/`<meta>`/`#tv-brand-badge` in `web/tv.html` & `web/phone.html`, transition fallback in `web/js/transitions.js`, and redesigned `buildPackCrestSvg` in `web/js/svg_art.js` into a borderless warm comic **`TV SLOP`** crest with a compact rabbit-ears TV mark. Added `channelPrefix` (`CH` / `CANAL`) and `voteGuideTag` (`VOTE GUIDE` / `GUÍA DE VOTO`) (`560 EN / 560 ES` parity, `0` anti-slop violations).
- **Boot & Channel-Change Transitions + TV SFX:** Added `tv_power_on` and `tv_channel_zap` SFX in `web/js/audio_engine.js`. Added initial CRT power-on boot transition (`playTvBootTransition` with horizontal phosphor beam, subtle scanlines, `TV SLOP` lockup, and guaranteed auto-cleanup), directional hero channel-change wipe + borderless `CH XX` OSD (`playChannelChangeTransition`), Carousel↔Vote Board wipe (`playGuideWipeTransition`), and `ArrowLeft`/`ArrowRight` keyboard channel surfing on TV.
- **Full-Screen Carousel, Stitched Infinite-Loop Reel & Borderless UI:** Made the selected game fill the full 1280×720 TV viewport behind shadow-divided top and bottom bars (`web/style.css`). Stitched all 12 canonical tiles edge-to-edge in an endless CSS-`order` loop (`syncInfiniteReel`, zero DOM clones, compositor `translateX` slide) centered on the active game with borderless edge chevrons and bright/top-bar selection emphasis. Made TV lobby header buttons, room pill, drawer toggle, and all 12 Vote Board tiles borderless (`border: 0`, ambient glow only), with `304px` right header clearance so Spanish `Voz No` never touches the room pill.
- **Vote-Only Wii Channels View:** Enforced `tv_hub_view` strictly from `game_vote_open` inside `src/engine.bend` (`apply_lobby_remote`) and `web/app.js`, removing manual `#tv-hub-view-btn` and `#remote-view-btn` toggles so the VIP phone remote now shows a clean 3-button borderless row (`Mostrar QR` / `Ver en TV` / `Abrir votación`).
- **Verification & Installer:** Updated `verify_v8`, `verify_v7`, `visual_proof_all_games`, and `record_v8_videos.py`. Passed `113/113` Bend proofs, native `party-server` build, all 7 automated suites (`visual_proof_all_games` `38/38` `overflows=0 errors=0`), re-recorded Opus-muxed Video 1 (`20.8s`, 8 audio cues), visually verified all refreshed stills (and fixed ES header right spacing), and rebuilt `releases/party-pack-bend-linux-x64-installer.sh` (`26M`).

## [8.2.0] - 2027-01-02

- **Carousel (`shelf`) Default TV Lobby:** Switched default TV lobby view from the 4×3 grid to the panoramic Stage Shelf carousel across `src/types.bend` (`default_room_meta`), `src/maraton_save.bend` (`normalize_hub_view`), `src/engine.bend` (`apply_lobby_remote` fallback & `apply_back_lobby`), and `web/app.js` (`loadHubViewMode`, `saveHubViewMode`, `patchPhoneRemoteDeck`, VIP phone render). Bumped `app.js` cache-bust query to `?v=12` in `web/tv.html` and `web/phone.html`.
- **Automatic Channels (`wii` 4×3) Vote Board:** Added `MS.vote_hub_view_for_open(open: Bool)` in `src/maraton_save.bend` and wired `apply_toggle_game_vote` in `src/engine.bend` so opening game voting automatically switches the TV to the 4×3 Channels Vote Board and clears any open preview modal (`tv_preview_game = ""`), while closing voting automatically returns the TV to the Carousel (`shelf`). Manual `Canales` / `Carrusel` toggle remains available on both TV header and VIP phone remote.
- **Formal Proofs & Verification:** Updated `law maraton_save_hub_view_norm`, added `law lobby_vote_auto_view_board` + `PROOF.bend` proof (`113/113 ALL PROOFS CHECK`), fixed a random article-prefix quirk (`"The A ..."`) in `tests/smoke_test.py` `drive_maraton`, updated `verify_v8`/`verify_v7`/`record_v8_videos.py`, passed all 7 automated suites (`visual_proof_all_games` `38/38`, `overflows=0 errors=0`), re-recorded Opus-muxed Video 1 (`20.4s`, 8 audio cues), visually verified all refreshed stills, and rebuilt `releases/party-pack-bend-linux-x64-installer.sh` (`26M`).

## [8.1.0] - 2027-01-02

- **Opus Taste Overhaul — TV Lobby Console Grade:** Cropped baked-in 15–25 px cream JPG borders via CSS `object-view-box: inset(4.8% 2.8%)` (leaving `web/assets/**` untouched), softened `#tv-3d-stage` bleed-through behind the lobby grid, gave the TV header an opaque bar with unified brand/`EN VIVO` lockup, eliminated double-stacked tile scrims in favor of a single clean bottom plaque scrim and targeted bottom-left hero/modal vignette, unified all 12 tiles with one console bezel + glass sheen + per-style `--tile-accent`, fixed TV CSS specificity so selected (white ring), has-votes (soft lime halo), and vote leader (breathing lime glow + `34px` crown badge) render unmistakably, restructured the vote banner into crisp readable chips (`14px` Fredoka live chip), and turned the hero CTA into a non-button instruction chip.
- **Modern VIP Phone Companion & Guest Vote 16:9 Art Cards:** Redesigned the VIP phone lobby (`#1a1816` tonal surfaces, single sticky lime CTA) with a hero `"En la TV"` carousel, 12-segment progress bar + `N / 12` counter, top-3 live vote bars card, tonal 4-button TV remote row, collapsible `<details>` match options & 12-game art grid, 2-column non-clipping `Jugadores (N / 32)` grid, and clean single-line topbar (hiding lobby `0` score & raw `lobby` string). Upgraded Guest Vote phone tiles to 16:9 cropped matte art with composable inner white `TU VOTO` ring + outer lime leader glow.
- **SVG Wordmark & Visual Polish (`web/js/svg_art.js`):** Fixed `Doodle Duel` diagonal slashes cutting through `D`/`L`, lightened `Vibe Scale` arc fill with crisp cream rim, dropped unreadable compact `ON AIR`/`EN VIVO` badge on `Slide Sabotage`, toned down `Clue Babble` stickers, and normalized optical stroke weights & baselines across all 12 game logos.
- **In-Game Defect Fixes:** Made TV `.topbar-controls` opaque (`0.96`, `#tv-topbar` `z-index: 40`) so Maratón papel-picado and Chores scalloped valance never bleed through controls; scoped `.so-conveyor-rail` so decorative rail height never squashes Sort Sprint crates behind `+ PLACE HERE` buttons; guarded `renderTV` with `tvMountGen` + `cancelActiveTransition()` to prevent stale transition swaps leaving Chores TV blank; normalized backdrop saturation (`clue_babble`, `flea_market`, `sort_sprint`, `chores_from_hell`); fixed Maratón Q&A triple-frame/letterbox (`object-fit: cover`), inline `Mapa` button, `text-wrap: balance`, track `42 km`/`META` separation, start token fanning, and `La Ignorancia` text size; removed duplicate corner `META` label and doubled active token ring on Maratón perspective map while widening `0 KM SALIDA` clearance and road taper; aligned Vibe Scale `1`/`10` labels, target dot directly on the spectrum arc band, and lifted TV reveal chips cleanly above `#tv-cast-bar`; replaced Doodle Duel's checkerboard canvas with warm sketching paper `#fdfbf7`; eliminated all remaining static `backdrop-filter: blur(` declarations (`0` across all CSS).
- **Verification & Opus Re-Audit:** Added 5 EN/ES keys (`558 EN / 558 ES`, `0` anti-slop violations), bumped cache-bust queries to `?v=11`, passed all 7 automated suites (`verify_v8`–`v4`, `smoke_test --all --browser`, `visual_proof_all_games` `38/38`), re-recorded all 3 Opus-muxed v8 videos, received **ready to ship v8.1.0** from `@opus-critic`, and rebuilt `releases/party-pack-bend-linux-x64-installer.sh`.

## [8.0.2] - 2027-01-02

- **Cleaner Lobby Cards & Header:** Removed numeric index badges (`01`–`12`) from all TV and Phone lobby cards and removed the redundant lobby tagline (`"12 original offline party games..."` / `"12 juegos originales..."`) from the TV header. Right-aligned top-corner badges (`NUEVO` / vote counts).
- **Slidable VIP Phone Channel Carousel & Live TV Sync:** Added a native scroll-snap horizontal carousel (`#vip-channel-strip`) inside the VIP phone card with touch swipe, prev/next arrows, 12-dot indicators, and live sync to the TV (Wii Channels selection highlight, Stage Shelf auto-scroll, and live zoomed preview switching). Added prev/next channel buttons to the zoomed TV channel modal (`#wii-modal-prev-btn` / `#wii-modal-next-btn`).
- **Cache Bust & Verification:** Added `vipSwipeChannels`/`prevChannel`/`nextChannel` (`553/553` EN/ES parity), bumped `style.css`/`app.js` queries to `?v=10`, and extended `tests/verify_v8_vip_maraton_vibe_perf.py` to verify zero card numbers/tagline and live swipe + arrow sync.

## [8.0.1] - 2027-01-02

- **Stylized SVG Lobby Titles:** Replaced plain-text game titles on all four lobby surfaces — TV Wii Channels 4×3 grid, TV Stage Shelf carousel rail, Phone VIP game picker, and Phone Guest game-vote grid — with each game's custom stylized SVG wordmark (`buildGameLogoSvg`) while preserving screen-reader labels via `.visually-hidden`.
- **Lobby Wordmark Polish:** Removed the hard top divider on `.wii-channel-plaque` so logos float over the bottom matte artwork scrim, centered Guest Vote tile wordmarks with outer-corner vote count badges (zero text overlap), and bumped `style.css`/`app.js` cache-bust queries to `?v=9`.

## [8.0.0] - 2027-01-02

- **Matte Game Cards (`c6ab9b0`):** Shipped 12 approved zero-gloss matte game cards across the lobby and preview surfaces.
- **VIP Phone TV Remote & Lobby Game Vote:** Added phone-based TV remote controls (`Channels`/`Shelf` view switch, QR drawer toggle, TV preview zoom) and a VIP-activated Lobby Game Vote flow (`vipOpenVote` / `vipCloseVote` / `vipLaunchWinner`).
- **English Brand Titles in Both Locales:** Preserved English game titles across EN and ES (`Quip Clash` through `Dream Deck`, keeping `Maratón`) in `GAME_META`, `gameTitle()`, `I18N.es`, and `buildGameLogoSvg()`, while keeping UI chrome and descriptions in natural `es-MX`.
- **Vibe Scale Needle Alignment:** Fixed the SVG dial pivot to exact `(0, 0)`, used exact floating midpoints on TV `guess` (`5.5` on `1..10`), clamped integer phone sliders after setting `min`/`max`/`step`, synced `input`/`change` and initial needle angle, and rendered player guess pins on the reveal arc.
- **Maratón Map, Hop Animation & Autosave:** Added a winding perspective map (`0 km` large to horizon small), step-by-step parabolic hop animations with SFX, a de-boxed comic progress ribbon, and disk autosave/resume (`data/maraton_autosave.json`).
- **Performance Pass:** Lowered empty-socket timeout to `75ms`, added RAM caching for manifests and helpers, enabled immutable binary caching, added the compact `buildMiniBendState` (~140 B) projection, memoized Bend palettes and layouts, and skipped idle `stage3d.js` updates.

## [v7.0.0] — Unreleased (`feat/v7-hub-tutorials-antislop-perf`)

- **Anti-Slop Writing Guardrail (`scripts/antislop_text_guard.py`):** Added a zero-dependency validator covering banned EN/ES filler vocabulary, non-Maratón comedy-crutch caps (max 3 hits per deck), triple-exclamation spam, short-string double em-dashes, Unicode emoji rejection, and exact `I18N.en` vs. `I18N.es` key and `{placeholder}` parity. Includes optional `--check-js` / `--strict-js` scanning for inline `tr()`/`tf()` fallbacks.
- **Anti-Slop Documentation (`docs/ANTISLOP_WRITING_RULES.md`):** Documented the full EN/ES banned lists, comedy-crutch caps, the 7-entry factual allowlist, Mexican Spanish (`es-MX`) voice guide, and pre-commit commands.
- **Prompt & Copy Cleanup (`web/prompts/*.json`, `web/js/i18n.js`):** Replaced all 68 remaining Unicode emoji tokens in `flea_market.json` (`48`) and `slide_sabotage.json` (`20`) with unique ASCII icon slugs, and rewrote 19 flagged/fluff entries across `flea_market.json`, `housemate_chaos.json`, `sort_sprint.json`, `vibe_scale.json`, `maraton_arts_sports.json`, `maraton_history.json`, `maraton_mexico_latam.json`, and `web/js/i18n.js`.
- **Expanded Bilingual Dictionary (`web/js/i18n.js`):** Grew from `460` to `524` EN/ES keys (`+64` keys) with full parity for:
  - Lobby views and floating room drawer (`hubViewWii`, `hubViewShelf`, `hubBackChannels`, `hubRoomDrawerOpen`, `hubRoomDrawerClose`, `hubTapChannel`).
  - Short tutorials for all 12 games (`tutTitle`, `tutSkip`, `tutAutoSkipped`, `tutPhoneHint`, `tutStepOf`, and `tut_<gid>_1..3`, each 12 words or fewer).
  - Pause controls and group vote pause (`pauseBtn`, `resumeBtn`, `pauseVoteBtn`, `pausedTitle`, `pausedByVip`, `pausedByVote`, `pauseVoteStatus`).
  - *Quip Clash* Jinx and upset bonuses (`qcJinxTitle`, `qcJinxDesc`, `qcUpsetBadge`).
  - *Slide Sabotage* column tier 5 and comedy awards (`ssTier5`, `ssOffChartsStamp`, `ssTopFan`, `ssTopCritic`, `ssSlideMoments`, `ssVoterBreakdown`, `ssPointsAwarded`).

## [v6.0.0] — PR #10 (`758ad63`, `4eb2049`)

- **12 Bespoke Thematic Transitions:** Added game-specific physical transition stingers (curtains, Venetian slats, spotlights, chalkboard wipe, projector shutter, spiral vortex, awning drop, lens whip-pan, conveyor gate, sitcom iris, book flip, papel picado) paired with bilingual stinger keys (`trQuipClash` through `trMaraton`).
- **Slide Sabotage Roman Column & Approval Graph:** Added live audience-driven marble column with 5 visual tiers (`Cracked` to `Olympian`), gravity decay, and a post-talk SVG approval curve charting cheers, groans, and peak moments.
- **Large-Group Scaling (9–32 Players):** Added Brackets, Balanced Teams (`2`/`4`/`6` mascot squads: Axolotl, Capybara, Jaguar, Quetzal, Toucan, Ocelot), and Cast + Audience Bloc modes, plus proactive room-size suggestions.
- **Full-Bleed Canvas & Fuzzy Jury:** Upgraded mobile drawing HUD ergonomics, added *Quip Clash* sealed-letter send feedback, and introduced *Maratón* close-call group verdict voting (`mrFuzzy*`).
- **Documentation & Verification:** Added `docs/GAME_TASTE_MOTION_AND_SCALING.md`, `tests/verify_v6_motion_scaling.py`, and `tests/record_gameplay_videos.py`.

## [v5.0.0] — PR #9 (`19da420`, `a1f3394`)

- **Clue Babble Descending Spiral Wheel:** Replaced flat clue lists with a deterministic 18-slot Archimedean spiral layout (`src/ui_spiral.bend` + `web/js/clue_wheel.js`).
- **Zero-Emoji Broadcast SVGs:** Audited and replaced UI emojis across TV and phone surfaces with crisp vector icons (`tests/verify_v5_design.py`).
- **Ergonomic Fullscreen Mobile Drawing:** Refined two-layer Contour/Fill canvas layout and documented rules in `docs/MOBILE_DRAWING_ERGONOMICS.md`.
- **Formal Contrast & Layout Proofs:** Added Bend WCAG/APCA palette rules and full-space 10-foot TV layout specifications (`docs/TV_PALETTE_AND_LAYOUT_RULES.md`).

## [v4.0.0] — PR #8 (`95426e3`, `16e8547`)

- **Fidelity Pass & Sync/Rejoin Fixes:** Hardened session recovery, host sync, and state updates across games (`tests/verify_v4_features.py`).
- **Custom Studio & House Rules:** Added custom deck browsing, creation/editing, JSON import/export, photo uploads, timer pace presets (`Relaxed`/`Normal`/`Turbo`), and deck codes.
- **Audio Rework:** Rebuilt procedural/Web Audio layering, SFX timing, and music/voice mixing.
- **Duet/Trio & Dynamic Doodle Duel:** Added 1-3 player mode adaptations (`House Bot`, `House Antique`, `House NPC`) and improved *Doodle Duel* weigh-in, tag-in, and naming flow.
- **Modular ES & Bend Refactor:** Split large frontend/backend files into cleaner ES modules and Bend game modules.

## [v3.0.0] — PR #7 (`17b6514`, `dc7b3c1`, `f83ffc6`, `2b1cf2e`)

- **Game 12 — Maratón:** Added 42 km trivia race vs. *La Ignorancia* with 1,800 bilingual cited questions (`6` categories x `300` questions, balanced `100`/`100`/`100` by difficulty), solo `+2 km` / 4-choice `+1 km` / steal `+1 km` rules, `8` bilingual host voice clips, SVG category art, and `tests/validate_maraton_decks.py`.
- **32-Player Scaling & Dynamic Hub:** Expanded lobby capacity to 32 players with dynamic hub layout and expressive offline OFL fonts.
- **Release Packaging:** Rebuilt `v3.0.0` Linux x64 self-extracting installer with Maratón assets and fonts.

## [v2.0.0] — PR #6 (`8632c98`, `71a0042`)

- **Full-Bleed Broadcast Studio Sets:** Redesigned all 11 games with full-bleed stage environments, offline bundled fonts, and a floating TV HUD.

## [v1.2.0] — PR #5 (`532f32b`, `4d8a832`)

- **Bespoke Game-Show UI Overhaul:** Replaced shared generic cards with tailored stage presentations for all 11 games.

## [v1.1.0] — PR #4 (`1dd0d9a`, `bf43294`, `b9e3050`)

- **Game 11 — Dream Deck:** Added Dixit-style storytelling game with 50 surreal SVGs, 8 bilingual host voice clips, Storyteller/Decoy/Sweet-Spot scoring, duet Mind Sync / Phantom mode, and 49 formal proofs (`tests/visual_proof_dream_cards.py`).
- **Android Distribution:** Added signed Android APK QR download support.

## [v1.0.2] — PR #3 (`6ba0f6c`, `3648910`, `d136876`, `759b89c`)

- **Ubuntu Installer & Tunnel UX:** Added `install-ubuntu.sh`, `cloudflared` Quick Tunnel documentation, and 10-game + Tauri playtest fixes.
- **Chores from Hell Art & Proofs:** Redesigned 8 *Chores from Hell* SVGs in Broadcast Print style and reached 42 formal Bend proofs.

## [v1.0.1] — PR #2 (`3ea05ae`, `3d1cbe1`, `00dc26a`, `f04accd`, `00f5b99`, `5fafb8e`, `47fed19`)

- **Broadcast Print Studio & Media Wiring:** Wired `PartyAssets` binary serving, TV/phone visuals, and formal path proofs.
- **Audio & Visual Assets:** Added 93 generated illustrations (66 slides, 10 stages, 10 cards, 6 flea, lobby), 49 SVGs, 24 hand-inked player avatar SVGs, 132 EN/ES voice clips, 10 SFX, and 5 loopable music tracks with auto-ducking.
- **UI/Motion Overhaul:** Shipped 5x2 TV lobby grid, bespoke SVG icons, and refreshed Linux x64 installer.

## [v1.0.0] — Initial Release (`bf59056`, `4e7e764`)

- **10-Game LAN Party Suite in Bend 2:** Launched *Quip Clash*, *Bluffalo*, *Doodle Duel*, *Vibe Scale*, *Slide Sabotage*, *Clue Babble*, *Flea Market*, *Housemate Chaos*, *Sort Sprint*, and *Chores from Hell* with formal Bend proofs.
- **Clients & Packaging:** Shipped Three.js 3D TV stage, Tauri v2 mobile phone app, and self-extracting Linux x64 installer in `releases/`.
