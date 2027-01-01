# Game Taste, Thematic Motion & Large-Group Scaling Specification

This document defines the aesthetic philosophy, motion choreography, 12-game visual/gameplay parity audit, and large-group scaling architecture (`9–32` players) for **Party Pack Bend v6.0.0**. It pairs with [TV_PALETTE_AND_LAYOUT_RULES.md](file:///home/antigravity/party-pack-bend/docs/TV_PALETTE_AND_LAYOUT_RULES.md) and [MOBILE_DRAWING_ERGONOMICS.md](file:///home/antigravity/party-pack-bend/docs/MOBILE_DRAWING_ERGONOMICS.md) as the runtime quality contract for TV stages, phones, audio direction, and formal Bend 2 invariants.

---

## 1. What Defines "Taste" in Video Games (Juice vs. Slop)

Great party games feel alive in the first 300 milliseconds without ever becoming noisy or exhausting during a two-hour session. We separate **crafted juice** (intentional tactile response) from **animation slop** (unmotivated bounce, uniform fade-ups, and visual clutter).

### 1.1 Foundational Craft References

| Practitioner / Source | Core Concept | Concrete Application in Party Pack Bend |
| :--- | :--- | :--- |
| **Steve Swink** (*Game Feel*) | Virtual sensation emerges from real-time control, simulated spatial weight, and cohesive polish. | Input confirmations snap within `< 80 ms` on phone buttons and dial drags; the TV reflects lock-in with physical weight (curtain twitch, stamp thud, marble settle). |
| **Vlambeer / Jan Willem Nijman** (*The Art of Screenshake*) | Feedback stacks micro-layers: anticipation, hitstop, directional kick, sound, and brief permanence. | A unanimous *Quip Clash* sweep or *Doodle Duel* KO triggers a short impact pause, directional camera impulse, confetti burst, and synced crowd cue — never random perpetual shaking. |
| **Martin Jonasson & Petri Purho** (*Juice It or Lose It*) | Turning sterile state swaps into expressive squash-and-stretch, easing, dust puffs, and secondary follow-through transforms engagement. | Transition stingers physically *wipe, drop, sweep, or deal* the outgoing world into the next rather than snapping raw DOM nodes. |
| **Masahiro Sakurai** (*Anticipation, Hitstop, Follow-Through*) | Readable wind-up frames, decisive impact freeze (`45–90 ms`), and relaxed recovery give every event unmistakable silhouette and weight. | Heavy reveals (gavel strike, boxing bell, Roman column collapse) hold a deliberate telegraph beat before releasing into crisp overshoot and rest. |
| **Disney's 12 Principles** | Classical animation grammar adapted to interactive 10-foot UI. | Applied selectively (below) to reinforce hierarchy, comedy timing, and material believability. |

### 1.2 Disney's 12 Principles Applied to Party-Game UI

| Principle | Party-Game UI Translation |
| :--- | :--- |
| **1. Squash & Stretch** | Voting chips, stamp seals, and *Doodle Duel* fighters compress briefly on impact (`scale(1.08, 0.91)`) before springing to rest. |
| **2. Anticipation** | Curtain cords pull tight before parting; spotlights pull back before locking on a fighter; the *Bluffalo* drum rolls prior to truth reveal. |
| **3. Staging** | One hero focus per phase (`60-30-10` contrast framing); inactive UI dims or yields space so the couch always knows where to look. |
| **4. Straight Ahead vs. Pose-to-Pose** | Key stage moments (draw, vote, reveal, scoreboard) are strictly pose-to-pose keyframes; particles and sparks run procedurally. |
| **5. Follow Through & Overlapping Action** | Ribbon tails, velvet fringe, and floating vote avatars settle `40–120 ms` after their parent plaque stops moving. |
| **6. Slow In & Slow Out** | Physical curtains and projector reels accelerate and decelerate smoothly; mechanical stamps slam fast and rebound with damped spring curves. |
| **7. Arcs** | *Dream Deck* cards deal on shallow arcs from the shoe; *Housemate Chaos* boomerangs curve across the viewport; *Clue Babble* nodes orbit an Archimedean spiral. |
| **8. Secondary Action** | Chalk dust motes rise when the *Vibe Scale* needle trembles; cracks ripple across the *Slide Sabotage* column when groans spike. |
| **9. Timing** | Covered stage swaps hit at `~320 ms` inside a `~900 ms` total envelope — brisk enough for impatient parties, slow enough to register the world shift. |
| **10. Exaggeration** | Comedic extremes (`3x Thriplash`, `La Ignorancia` trombone drop, column crumbling into rubble) amplify emotional highs and lows. |
| **11. Solid Drawing** | Comic-ink vector icons and 3D-extruded architectural geometry (`#11100f` structural ink, consistent lighting direction, zero flat emoji stickers). |
| **12. Appeal** | Clear silhouettes, warm tinted paper/dark surfaces, and charming team mascots (*Axolotl*, *Capybara*, *Jaguar*, *Quetzal*, *Toucan*, *Ocelot*). |

### 1.3 Anti-Slop Taste Rules (Non-Negotiable)

1. **Purposeful Communication:** Every animation must answer at least one question: *What changed? Who acted? What is the next focal point?* Purely decorative looping bounces on static labels are forbidden.
2. **Restraint & Visual Hierarchy:** Never fire two competing hero animations simultaneously. Ambient stage textures stay calm (`<= 15%` visual contrast swing) so active player actions pop effortlessly at 10 feet.
3. **No Identical Generic `fadeUp` on Everything:** Using one boilerplate `opacity: 0; translateY(16px)` transition across all 12 games destroys identity. Every game transition and reveal speaks the physics of its own venue.
4. **Material Authenticity:** Motion curves match materials:
   - *Heavy velvet curtains* swing with damped weight and subtle bottom-hem lag.
   - *Chalk dust & slate* tremble with fine high-frequency jitter and powdery wipe streaks.
   - *Roman marble pillars* rise solidly, crack sharply, and obey gravity decay when uncheered.
   - *Sweeping arena spotlights* pivot with crisp volumetric beam falloff.
   - *Slide projector shutters* snap mechanically with a crisp frame-gate blink.
5. **Sound-Motion Coupling:** Visual impact peaks align directly to the deterministic SFX cues and tempo emitted by [src/ui_audio.bend](file:///home/antigravity/party-pack-bend/src/ui_audio.bend) (`base_bpm_for`, `swing_for`, `audio_transition_cues`, `audio_action_cue`). Silence during a heavy slam feels broken; an early sound feels laggy.
6. **Modern Web Guidance (60 fps Compositor Discipline):**
   - Prefer **compositor-only** properties (`transform`, `opacity`, `clip-path`). Never animate `width`, `height`, `top`, `left`, `box-shadow`, or `filter: blur()` on full-stage layers.
   - Express physical overshoot with CSS **`linear()`** spring timing functions instead of JavaScript `requestAnimationFrame` tween loops for chrome and stingers.
   - Use **`sibling-index()`** (with progressive fallback CSS custom property `--i`) for clean staggered lists without DOM-query thrashing.
   - Scope `will-change` strictly to actively transitioning layers and clean it up on `animationend` / `transitionend`.
7. **WCAG 2.3.1 & `prefers-reduced-motion` Safety:**
   - Strictly obey **WCAG 2.3.1** (no more than **3 flashes per second** across any large screen area, especially spotlight strobes and *Chores from Hell* crisis sirens).
   - Under `@media (prefers-reduced-motion: reduce)`, collapse translational sweeps, rotation spins, and camera shake into calm `180–260 ms` cross-opacity fades while preserving all color badges, iconography, text cues, and audio feedback.

---

## 2. The 12 Bespoke Thematic Transitions

Every world transition follows a **three-beat envelope** so DOM swaps never flash raw layout shifts:

1. **Cover (`0 ms -> ~320 ms`):** Signature physical motif enters from the venue edges to occlude the outgoing screen.
2. **Midpoint Swap (`~320 ms`):** State & renderer swap occurs invisibly behind full cover while the bilingual stinger label (`trQuipClash` ... `trMaraton`) reads cleanly.
3. **Reveal (`~320 ms -> ~900 ms`):** Motif clears with authentic follow-through physics, handing focus directly to the new hero stage.

> Tempo and SFX cues below match [src/ui_audio.bend](file:///home/antigravity/party-pack-bend/src/ui_audio.bend) verbatim (`base_bpm_for`, `swing_for`, `reveal_cue_for`).

| # | Game ID & Title | Signature Physical Motif | Timing & Easing Curve (`linear()` / Bezier) | Swap / Total | Audio Pairing (`ui_audio.bend`) |
| - | :--- | :--- | :--- | :--- | :--- |
| 1 | `quip_clash` — Quip Clash | **Velvet Proscenium Curtains:** Dual pleated crimson drapes part outward from a center gold-tassel seam with bottom-hem lag. | `cubic-bezier(0.22, 1, 0.36, 1)` cover; weighted damped `linear(0, 0.24, 0.72, 1.03, 0.99, 1)` part. | `320 ms` / `900 ms` | `118 BPM` (swing `14`) · `game_start_sting` → `quip_slam` / `quiplash_fanfare` |
| 2 | `bluffalo` — Bluffalo | **70s Quiz-Show Venetian Slats:** Warm amber/walnut broadcast shutters flip sequentially (`sibling-index()` stagger) into a chrome-rimmed card wall. | `cubic-bezier(0.4, 0, 0.2, 1)` slat snap (`28 ms` stagger per louver). | `310 ms` / `880 ms` | `106 BPM` (swing `22`) · `truth_choir` / `bluff_boing` |
| 3 | `doodle_duel` — Doodle Duel | **Sweeping Arena Spotlights + Comic Slash:** Dual diagonal light cones cross-lock on center while an inked speed-line slash splits the frame diagonally. | Snappy `cubic-bezier(0.16, 1, 0.3, 1)` slash; spring overshoot `linear(0, 0.48, 0.92, 1.07, 0.98, 1)` impact settle. | `300 ms` / `860 ms` | `136 BPM` (swing `0`) · `wrestling_bell` / `tag_in_roar` |
| 4 | `vibe_scale` — Vibe Scale | **Chalkboard Felt Eraser Wipe:** A horizontal powdery wipe with subtle slate grain erases the old board, leaving crisp trembling tick marks behind. | `cubic-bezier(0.37, 0, 0.63, 1)` wipe pass with `30 ms` dust follow-through. | `330 ms` / `900 ms` | `112 BPM` (swing `0`) · `dial_sweep` |
| 5 | `slide_sabotage` — Slide Sabotage | **Projector Shutter Blink & Carousel Click:** Circular iris/gate closes with an optical click, advances slide rail laterally, and flashes open at warm halogen luminance (WCAG 2.3.1 safe, 1 beat). | Crisp mechanical `steps(2, end)` gate snap + `cubic-bezier(0.2, 0.9, 0.3, 1)` slide advance. | `300 ms` / `880 ms` | `122 BPM` (swing `16`) · `projector_click` + `crowd_cheer` / `crowd_groan` |
| 6 | `clue_babble` — Clue Babble | **Archimedean Spiral Vortex Iris:** Concentric teal-gold magnet rings rotate smoothly inward to center and unwind outward to reveal the orbital board. | `cubic-bezier(0.45, 0, 0.15, 1)` twist with mild `8°` angular overshoot. | `340 ms` / `920 ms` | `114 BPM` (swing `12`) · `clue_chime` |
| 7 | `flea_market` — Flea Market | **Big-Top Striped Awning Drop + Gavel Thud:** Circus marquee pennant awning slams down with a brass gavel bounce before cranking upward. | `linear(0, 0.36, 0.88, 1.06, 0.97, 1.01, 1)` awning drop & rebound. | `320 ms` / `920 ms` | `128 BPM` (swing `26`) · `gavel_bang` |
| 8 | `housemate_chaos` — Housemate Chaos | **Reality-TV Confessional Lens Wipe:** Diagonal neon-violet shutter bars sweep in like a quick-cut editing whip-pan with a camera tally dot. | `cubic-bezier(0.7, 0, 0.2, 1)` whip-pan cut with `45 ms` frame hold at midpoint. | `290 ms` / `840 ms` | `124 BPM` (swing `0`) · `boomerang_whoosh` |
| 9 | `sort_sprint` — Sort Sprint | **Conveyor Hazard-Stripe Gate:** Diagonal yellow-slate industrial roller shutters stamp shut horizontally, shift down the belt, and slide open. | Linear-constant industrial drive `cubic-bezier(0.5, 0, 0.5, 1)` + crisp stop detent. | `280 ms` / `820 ms` | `142 BPM` (swing `0`) · `sort_streak` |
| 10 | `chores_from_hell` — Chores from Hell | **50s Sitcom Iris-Out + Kitchen Timer Ring:** Warm retro circular iris closes around the crisis kitchen frame with a playful comic spring reopen. | `cubic-bezier(0.34, 1.32, 0.64, 1)` iris pop (no rapid flashing). | `310 ms` / `890 ms` | `146 BPM` (swing `0`) · `chore_ding` / `selfish_siren` |
| 11 | `dream_deck` — Dream Deck | **Ornate Vellum Card Flip / Velvet Curtain Mist:** Soft midnight indigo vignette folds inward like a book cover turning, releasing gilded card dust arcs. | Unhurried `cubic-bezier(0.25, 0.8, 0.25, 1)` glide for dreamy poise. | `360 ms` / `980 ms` | `96 BPM` (swing `0`) · `dream_harp` |
| 12 | `maraton` — Maratón | **Fiesta Papel Picado Ribbon Sweep:** Layered horizontal festival ribbons and finish-tape chevron sweep left-to-right like runners crossing a kilometer gate. | Buoyant `cubic-bezier(0.22, 1, 0.36, 1)` sweep with `24 ms` per-ribbon overlap. | `310 ms` / `880 ms` | `132 BPM` (swing `10`) · `maraton_trumpet` / `steal_siren` / `ignorancia_trombone` |

---

## 3. 12-Game Gameplay & Visual Parity Audit

Benchmarking Party Pack Bend against its commercial inspirations (**Jackbox Party Pack 7 & 9**, **Dixit**, **Wavelength**, **Taboo**, and **Maratón**) to verify core loop fidelity, comedic timing, and v6.0.0 signature craft targets.

| # | Game | Inspiration Benchmark | Current Baseline | v6.0.0 Craft & Visual Parity Target |
| - | :--- | :--- | :--- | :--- |
| 1 | **Quip Clash** (`quip_clash`) | *Quiplash 3* (JPP7) | Head-to-head prompts, unanimous sweep callouts, **3x Thriplash** and **Last Lash** (Gold/Silver/Bronze medal ballot via `validate_last_lash_ballot`). | **Velvet proscenium curtains** framing the reveal stage, distinct proscenium lighting shift for Round 3 (`Thriplash` vs `Last Lash`), tightened vote-bar slam timing, and full-width audience vote ribbons for large groups. |
| 2 | **Bluffalo** (`bluffalo`) | *Fibbage 4* (JPP9) | Single & double-blank bizarre trivia, liar-fool payouts, safety lie (`lie_for_me`), truth choir cue. | Retro 70s broadcast slat reveals, clear liar-attribution arcs that distinguish *who fooled whom*, and crisp audience bloc voting card on large-group rooms. |
| 3 | **Doodle Duel** (`doodle_duel`) | *Champ'd Up* (JPP7) | Mobile fullscreen drawing studio, underdog tag-ins, champion vs. challenger arena cards with `.dd-fighter-spotlight` and shadow bases. | **Sweeping volumetric arena spotlights** tracking both sides, **hero-scale transparent fighters** standing directly on the ring mat (no cramped card boxes), comic KO hitstop freeze, and tag-in burst particles. |
| 4 | **Vibe Scale** (`vibe_scale`) | *Wavelength* / *Nonsensory* (JPP9) | Secret spectrum target mathematically hidden from TV/guessers in Bend (`vibe_scale_tv_hides_target`, `vibe_scale_guess_hides_target`, `vibe_scale_clamp_bounds`). | **Box-free trembling chalkboard meter** sitting directly on the slate background, chalk-dust needle tremble during deliberation, choreographed target-zone reveal sweep, and live placement chips along the arc. |
| 5 | **Slide Sabotage** (`slide_sabotage`) | *Talking Points* (JPP7) | Live keynote presentation with real-time saboteur slides, cheers/groans counters, presenter & assistant turns. | **Live 3D Roman marble column** flanking the keynote stage with **continuous gravity decay** when applause pauses, **5 visual tiers** (`Cracked` → `Marble` → `Laurel` → `Golden` → `Olympian` using `ssTier0..4`, `column_pillar`, `laurel_wreath`), and a **post-talk SVG approval graph** charting peak, slide markers, cheers, and groans (`ssGraph*`, `chart_curve`). |
| 6 | **Clue Babble** (`clue_babble`) | *Blather 'Round* (JPP7) | Secret word magnet sentences, rival snipes, deterministic 18-slot spiral layout (`src/ui_spiral.bend` + `web/js/clue_wheel.js`). | Tighter **downward Archimedean spiral wheel** with orbital directional chevrons, Hero Slot 0 spotlight highlighting the newest magnet clue, and smooth signature-diff node insertion without full-DOM churn. |
| 7 | **Flea Market** (`flea_market`) | *Bidiots* / *Junktopia* (JPP9) | Haggling weird curiosities, backstory pitching, `x3` appraisal reveals, gavel audio cue. | Big-top awning stinger, crisp bid-ledger hierarchy with dramatic `x3` stamp slam, and uncluttered auction card framing for TV readability. |
| 8 | **Housemate Chaos** (`housemate_chaos`) | *Roomerang* (JPP9) | Secret reality-TV character traits, villa drama prompts, elimination & Boomerang twist. | Neon confessional spotlight framing on the eliminated housemate, whip-pan edit transitions, and clearer trait-reveal badges at `day_summary`. |
| 9 | **Sort Sprint** (`sort_sprint`) | *Quixort* (JPP9) | Co-op/team timeline ordering with streak multipliers (`3+` burning streak). | Conveyor hazard-stripe transition, tactile slot-snap feedback on the belt, and crisp native team-mode mapping when rooms scale past 8 players. |
| 10 | **Chores from Hell** (`chores_from_hell`) | *The Devils and the Details* (JPP7) | Cooperative household crisis tasks balanced against secret selfish bonus greed & crisis siren. | 50s sitcom iris stinger, unmistakable selfish-meter escalation indicator (WCAG 2.3.1 compliant — no harsh strobe), and crisp MVP vs. Most Selfish end cards. |
| 11 | **Dream Deck** (`dream_deck`) | *Dixit* | Poetic storyteller clues, decoy card voting, sweet-spot scoring (some but not all guess right), duet Mind Sync / Phantom mode. | Gilded storybook salon atmosphere, arc-dealt cards on reveal, zoomable full-bleed artwork modal, and harp-synced vote token reveals. |
| 12 | **Maratón** (`maraton`) | *Maratón* (Classic Mexican Board Game) | 42 km race across 6 cited bilingual categories (`1,800` questions), solo `+2 km`, choices `+1 km`, steal `+1 km`, *La Ignorancia* rival AI, custom race goal (`10–100 km`). | Papel picado transition sweep, high-legibility kilometer track that stays crisp even with `20–32` runners (via team compression when Teams Mode is active), and dramatic trombone/trumpet outcome stingers. |

---

## 4. Large-Group Scaling Research (9–32 Players)

Classic living-room party games hit a sharp **readability and downtime cliff** past 8 concurrent players. When 16–32 people join a single room, naive all-play-all turns create slow voting grids, microscopic avatars on a 1080p TV, and disengaged players waiting minutes between prompts.

### 4.1 Comparative Architecture Matrix

| Dimension | Bracketed Heats (`brackets`) | Balanced Teams (`teams`: 2 / 4 / 6) | Cast + Audience Bloc (`audience`) |
| :--- | :--- | :--- | :--- |
| **Core Model** | All players stay individual; engine rotates fair subsets / heats per round. | Players are partitioned into `2`, `4`, or `6` mascot squads (*Axolotl*, *Capybara*, *Jaguar*, *Quetzal*, *Toucan*, *Ocelot*). | `3–8` players form the **Active Cast** on stage; players `9..32` join the collective **Audience Bloc**. |
| **TV Readability (`1080p @ 10 ft`)** | Moderate — requires paginated grids or scrolling scoreboards above 12 players. | **High** — TV renders `2–6` bold team banners and mascot emblems (`team_axolotl` ... `team_ocelot`). | **Highest** — main stage preserves exact 8-player art scale; Audience appears as a single dramatic bloc meter. |
| **Player Downtime** | Moderate-to-High as `N` approaches 32 (waiting for off-heat turns). | **Very Low** — every player contributes answers, cheers, or votes within a squad every round. | **Low** — Audience members vote together on every showdown, cheer/groan in *Slide Sabotage*, and affect live swings. |
| **Network & Reveal Latency** | Scales `O(N)` vote options and tallies unless capped. | Compresses leaderboard and spotlight reveals to `O(K)` (`K ∈ {2, 4, 6}`). | Compresses active stage state to `O(8)` + 1 aggregated audience tally packet. |
| **Social Dynamic** | Classic solo brag rights; ideal for small-medium tournaments. | Classroom, office offsite, family reunion hype; natural couch trash-talk and comeback pacing. | Streamer / watch-party / bar-night energy; loud collective swings without crowding the main stage. |
| **Sweet-Spot Headcount** | `2–8` players (or opt-in solo heats up to `12`). | `9–24` players (`2` teams for `9–12`, `4` teams for `13–20`, `6` teams for `21–32`). | `10–32` players (best when 1–8 core hosts/players are on stage or streaming). |

### 4.2 Auto-Suggestion UX at `>= 9` Players

Rather than silently forcing a mode switch and surprising the host, Party Pack Bend uses a **non-destructive comic recommendation banner** (`renderLargeGroupBanner` in [web/js/custom_studio.js](file:///home/antigravity/party-pack-bend/web/js/custom_studio.js)):

1. **Trigger:** Appears automatically when `players.length >= 9` and `(room_config.group_scaling || 'brackets') === 'brackets'` (or when the backend explicitly asserts `room_config.suggest_large_group === true`).
2. **VIP Phone Controls (1-Tap):**
   - **Switch to `{recommended_team_count}` Teams** — sends `set_room_config` with `{ group_scaling: 'teams', team_count }`.
   - **Cast + Audience** — sends `set_room_config` with `{ group_scaling: 'audience', team_count }`.
   - **Keep All (Brackets)** — dismisses the banner locally for the current room session without blocking `start_game`.
3. **TV Stage Mirroring:** Displays the live recommendation prompt so the entire room understands the pacing trade-off before the VIP taps start.
4. **Custom Studio & Lobby Controls:** Both the Lobby Mode Bar and the Custom Studio **House Rules** fieldset expose the persistent **Group Scaling Rule** (`brackets` / `teams` / `audience`) and conditional **Team Count** buttons (`2` / `4` / `6`, shown whenever `group_scaling === 'teams'`).

### 4.3 Formal Proof Backing (Bend 2 Invariants)

The large-group scaling and Roman column tiering rules are enforced purely and provably inside Bend 2 via [src/ui_scaling.bend](file:///home/antigravity/party-pack-bend/src/ui_scaling.bend), with formal laws in [LAWS.bend](file:///home/antigravity/party-pack-bend/LAWS.bend) and proofs in [PROOF.bend](file:///home/antigravity/party-pack-bend/PROOF.bend):

- **Mode Roundtrip & Bounds:** `scaling_mode_id` / `scaling_mode_from_id` (`scaling_mode_roundtrip`) preserve exact mode identity across `brackets`, `teams`, and `audience`; `clamp_team_count` and `recommended_team_count` (`scaling_clamp_and_recommend`) keep team counts strictly inside `{2, 4, 6}`.
- **Balanced Team Partitioning:** `assign_team` and `team_size` satisfy `scaling_team_balance_2`, `scaling_team_balance_4`, `scaling_team_balance_6`, and `scaling_team_idx_oob_zero`, guaranteeing squad sizes differ by at most `1` with zero out-of-bounds leakage.
- **Active Cast + Audience Partition Safety:** `is_active_cast`, `active_cast_count`, and `audience_count` (`scaling_audience_cap_and_sum`) cap the active stage cast and place every remaining player into the Audience Bloc so total membership equals `player_count` with zero dropped players.
- **Suggestion Trigger Rules:** `suggest_large_group(player_count, mode_id)` (`scaling_suggest_large_group_rules`) triggers non-destructive recommendation prompts accurately for large `brackets` lobbies (`>= 9` players).
- **Slide Sabotage Column & Telemetry Bounds:** `clamp_column_height` and `slide_column_tier` (`slide_column_clamp_bounds`, `slide_column_tier_boundaries`, `slide_sabotage_telemetry_fields`) bound the 3D Roman marble column height and its 5 discrete visual tiers (`Cracked` through `Olympian`).
- **Existing Layout & Timing Bounds:** Composes directly with the proven viewport layout bounds in [src/ui_layout.bend](file:///home/antigravity/party-pack-bend/src/ui_layout.bend) (`tv_stage_fills_viewport`, `tv_grid_valid`) and timer scaling invariants (`Laws.timer_mode_scaling_bounded` in [PROOF.bend](file:///home/antigravity/party-pack-bend/PROOF.bend)).

---

## 5. Verification Checklist

- [ ] Every transition respects the `~320 ms` covered swap / `~900 ms` total envelope (no blank white/black DOM flashes).
- [ ] Every game uses its distinct material motif (zero shared generic `fadeUp` fallbacks across games).
- [ ] Zero large-area flashes above `3 Hz` (WCAG 2.3.1); full `prefers-reduced-motion` crossfade fallback verified.
- [ ] All icons and mascot badges render as crisp multi-layer inline SVGs from [web/js/icons.js](file:///home/antigravity/party-pack-bend/web/js/icons.js) with zero Unicode emojis.
- [ ] All scaling, Slide Sabotage Roman column/graph, and transition stinger strings maintain 100% `en` / `es-MX` parity in [web/js/i18n.js](file:///home/antigravity/party-pack-bend/web/js/i18n.js).
- [ ] Custom Studio & Lobby controls send `{ group_scaling, team_count }` via `set_room_config` cleanly using `el()` DOM APIs with zero XSS sinks.
