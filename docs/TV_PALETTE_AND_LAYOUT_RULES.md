# TV Palette, Contrast, Typography & Space-Fill Layout Rules

This specification defines the perceptual color, contrast, semantic theming, typography, and 10-foot living-room layout invariants for Party Pack Bend. Every palette pair and stage-geometry bound is verified statically in Bend 2 (`src/ui_palette.bend`, `src/ui_layout.bend`, `LAWS.bend`, and `PROOF.bend`) before any build ships.

---

## 1. WCAG 2.2 Contrast Thresholds

Contrast ratio is defined from linearized sRGB relative luminance `Y` as `(L_lighter + 0.05) / (L_darker + 0.05)`. Inside Bend 2, `src/ui_palette.bend` evaluates this purely in `U32` arithmetic scaled by `100` (`450` = `4.50:1`, `700` = `7.00:1`, `2100` = `21.00:1`):

| Tier | Minimum Ratio | Bend Integer | Scope in Party Pack Bend |
| :--- | :--- | :--- | :--- |
| **AA Large & UI** | `3.0:1` | `300` | Large display text (`>= 24px` regular or `>= 18.67px` bold), active borders, focus indicators, timer arcs |
| **AA Normal Text** | `4.5:1` | `450` | Mandatory floor for all 6 semantic pairs across all 13 worlds (`plaque`, `prompt`, `muted` on `plaque_bg`, `accent`, `topbar`, `disabled`) |
| **AAA Enhanced** | `7.0:1` | `700` | Mandatory floor for primary living-room reading plaques (`plaque_bg`/`plaque_ink`, `prompt_bg`/`prompt_ink`, `topbar_bg`/`topbar_ink`) |

Using integer piecewise-linear interpolation across 17 exact sRGB knots (`0, 16, 32, ..., 240, 255` scaled to `[0, 10000]`), `contrast_ratio_x100(0, 0, 0, 255, 255, 255)` evaluates strictly to `2100` (`21.00:1`) with zero floating-point drift.

---

## 2. APCA Perceptual Polarity

WCAG 2.2 treats foreground/background symmetry identically, whereas the **Accessible Perceptual Contrast Algorithm (APCA)** accounts for human vision sensitivity to spatial frequency, font weight, and **polarity asymmetry**:

- **Dark-on-Light (positive `Lc`, e.g., warm cream plaque with dark ink):** Reads crisper under typical living-room ambient lighting and produces less halation on astigmatic eyes. Recommended for dense answer cards, prompts with multi-line copy, and muted metadata.
- **Light-on-Dark (negative `Lc`, e.g., deep navy prompt banner or topbar with chalk-cream ink):** Prevents a large TV display from acting as a blinding floodlight in a dimly lit room, provided stroke weight and luminance delta are slightly generous.
- **Target thresholds:**
  - **`|Lc| >= 75`:** Body text, answer cards, player prompts, muted captions, topbar telemetry, and disabled labels.
  - **`|Lc| >= 60`:** Bold headlines, badges, stamps, and accent CTAs (`accent_bg` / `accent_ink`).

Every world palette defined in `src/ui_palette.bend` meets both WCAG 2.2 thresholds and APCA perceptual targets (`|Lc| >= 78.9` on all reading, muted, topbar, and disabled pairs; `Lc >= +61.2` on every bold accent pair).

---

## 3. Material Design 3 Semantic Pairing

Raw ad-hoc hex values must never be guessed independently for backgrounds and foregrounds inside templates or renderers. Every surface uses a strict **paired token contract** emitted from a single source of truth (`world_palette_css_vars` in `src/ui_palette.bend`):

| Role Pair | Background Token | Foreground Token | M3 Equivalent |
| :--- | :--- | :--- | :--- |
| Answer & Reading Plaque | `--bend-plaque-bg` | `--bend-plaque-ink` | `surface` / `on-surface` |
| Prompt Banner / Primary Hero | `--bend-prompt-bg` | `--bend-prompt-ink` | `primary-container` / `on-primary-container` |
| Highlight / Action / Winner | `--bend-accent-bg` | `--bend-accent-ink` | `primary` / `on-primary` |
| Secondary / Caption Copy | `--bend-plaque-bg` | `--bend-muted-ink` | `surface` / `on-surface-variant` |
| Persistent Broadcast Chrome | `--bend-topbar-bg` | `--bend-topbar-ink` | `surface-container-low` / `on-surface` |
| Disabled / Locked Controls | `--bend-disabled-bg` | `--bend-disabled-ink` | `surface-variant` / `on-surface` (accessible) |

This guarantees that changing a world's surface color cannot silently orphan a dark-on-dark or pale-on-pale text label. Even disabled states remain legible at `10.27:1` (`Lc -86.7`) so players can read why a locked button is unavailable from across the couch.

---

## 4. 60-30-10 Broadcast Color Rule

Each game world balances visual energy for extended living-room sessions:

1. **60% Dominant Neutral / World Atmosphere:** Deep tinted darks (charcoal, royal cobalt, walnut espresso, chalkboard forest, velvet plum, twilight indigo, fiesta emerald) frame the TV backdrop and stage scrim.
2. **30% Secondary Reading Surfaces:** Tinted paper/parchment/chalk plaques (`#f4f1ea` to `#fffbeb`) and structured cards hold prompts, drawings, and votes.
3. **10% High-Energy Accent:** Saturated gold, cyan, coral, mint, or amber is reserved strictly for active timers, winners, turn indicators, and primary CTAs.

**Hard bans:**
- **No pure `#000000` or pure `#FFFFFF` on large areas:** Pure extremes amplify HDR bloom, OLED halation, and eye fatigue in dim rooms. Every palette uses tinted darks (`#0b2c2a` to `#38101c`) and warm/cool tinted papers (`#f4f1ea` to `#fffbeb`).
- **No vibrating saturated-on-saturated pairs:** Never place red on blue, neon magenta on lime, or orange on cyan for text. Saturated accents always pair with dark espresso/slate/navy ink (`accent_ink`).

---

## 5. Verified 13-World Palette Matrix

Measured with the exact 17-knot integer sRGB verifier in `src/ui_palette.bend` (WCAG ratios shown as `x.xx:1`) and W3 APCA `0.0.98G-4g` polarity estimates (`Lc`):

| # | World (`game_id`) | Plaque (`bg` / `ink`) | Prompt (`bg` / `ink`) | Accent (`bg` / `ink`) | Muted Ink | Plaque Ratio / Lc | Prompt Ratio / Lc | Accent Ratio / Lc | Muted Ratio / Lc |
| - | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 0 | `hub` / `lobby` | `#f6f1e7` / `#181622` | `#181622` / `#f6f1e7` | `#facc15` / `#181622` | `#4a455c` | `15.73` (`+96.5`) | `15.73` (`-97.9`) | `11.57` (`+78.0`) | `8.12` (`+82.9`) |
| 1 | `quip_clash` | `#fbf8f1` / `#141126` | `#101942` / `#fbf8f1` | `#facc15` / `#141126` | `#443e60` | `17.41` (`+100.9`) | `15.90` (`-101.5`) | `12.06` (`+78.4`) | `9.40` (`+89.0`) |
| 2 | `bluffalo` | `#fff9ec` / `#1a120b` | `#241208` / `#fff9ec` | `#f59e0b` / `#1a120b` | `#5c4630` | `17.60` (`+101.7`) | `17.15` (`-103.1`) | `8.60` (`+61.2`) | `8.43` (`+86.8`) |
| 3 | `doodle_duel` | `#f8fafc` / `#0e1738` | `#0e1738` / `#f8fafc` | `#22d3ee` / `#0e1738` | `#3a4866` | `16.66` (`+101.1`) | `16.66` (`-103.0`) | `9.64` (`+69.0`) | `8.73` (`+87.8`) |
| 4 | `vibe_scale` | `#f4f1ea` / `#133330` | `#133330` / `#f4f1ea` | `#22d3ee` / `#102024` | `#34524e` | `12.01` (`+91.7`) | `12.01` (`-94.0`) | `9.29` (`+68.4`) | `7.62` (`+81.0`) |
| 5 | `slide_sabotage` | `#f8fafc` / `#0f172a` | `#121e3b` / `#f8fafc` | `#fda4af` / `#0f172a` | `#475569` | `16.96` (`+101.4`) | `15.72` (`-102.3`) | `9.39` (`+66.7`) | `7.27` (`+83.2`) |
| 6 | `clue_babble` | `#fffbeb` / `#1c1917` | `#0b2c34` / `#fffbeb` | `#2dd4bf` / `#11181c` | `#524a40` | `16.74` (`+101.8`) | `14.13` (`-101.5`) | `9.59` (`+67.9`) | `8.44` (`+87.3`) |
| 7 | `flea_market` | `#fffbeb` / `#1f160d` | `#38101c` / `#fffbeb` | `#f5c542` / `#1f160d` | `#5c4636` | `17.08` (`+102.0`) | `16.08` (`-102.9`) | `10.93` (`+74.7`) | `8.49` (`+87.6`) |
| 8 | `housemate_chaos` | `#f8fafc` / `#1f103d` | `#1f103d` / `#f8fafc` | `#facc15` / `#1f103d` | `#52426e` | `16.77` (`+100.9`) | `16.77` (`-102.9`) | `11.46` (`+77.5`) | `8.52` (`+87.1`) |
| 9 | `sort_sprint` | `#f8fafc` / `#11100f` | `#141720` / `#f4f1ea` | `#facc15` / `#11100f` | `#475569` | `18.26` (`+102.3`) | `15.78` (`-97.8`) | `12.48` (`+78.8`) | `7.27` (`+83.2`) |
| 10 | `chores_from_hell` | `#fef9ef` / `#1c0605` | `#0f2f2f` / `#fef9ef` | `#5eead4` / `#1c0605` | `#5e403c` | `18.57` (`+102.2`) | `13.64` (`-100.2`) | `13.18` (`+80.9`) | `8.79` (`+87.9`) |
| 11 | `dream_deck` | `#f5ecd8` / `#171230` | `#171230` / `#f5ecd8` | `#f5c96b` / `#171230` | `#504668` | `15.32` (`+93.7`) | `15.32` (`-94.8`) | `11.53` (`+76.8`) | `7.42` (`+78.9`) |
| 12 | `maraton` | `#fff8e7` / `#0b2c2a` | `#0b2c2a` / `#fff8e7` | `#fbbf24` / `#0b2c2a` | `#30544e` | `14.00` (`+97.7`) | `14.00` (`-100.1`) | `8.87` (`+70.3`) | `7.97` (`+84.9`) |

Shared chrome pairs across all 13 worlds:
- **Topbar:** `#0e1222` / `#f4f1ea` -> `16.51:1` (`Lc -98.1`, WCAG AAA)
- **Disabled:** `#2b3248` / `#e2e8f0` -> `10.27:1` (`Lc -86.7`, WCAG AAA)

---

## 6. 10-Foot TV Design Guidelines (Apple tvOS / Google TV)

Viewers sit roughly **10 feet (3 meters)** from a television panel, often with ambient lamp glare or oblique viewing angles:

- **Safe-area margins (~3-5%):** Keep interactive and reading content inset from overscan edges. `tv_stage_w(vw)` reserves `clamp(vw / 40, 16, 48)` per side (`32px` each side = `64px` / `5.0%` total at `1280x720`; `48px` each side = `96px` / `5.0%` total at `1920x1080`).
- **Minimum body text sizes:**
  - `>= 18px` body text at **720p** (`tv_body_px(720) = 20px`)
  - `>= 24px` body text at **1080p** (`tv_body_px(1080) = 30px`)
  - Prompt headlines scale from `30px` (720p) to `45px` (1080p) and `56px` (4K).
- **Tight persistent chrome & stage space-fill (`>= 78%` height):**
  - `hdr_h = clamp(vh / 13, 52, 74)`, `ftr_h = clamp(vh / 14, 46, 66)`, `gap_v = 8`.
  - At `1280x720`: `hdr = 55px`, `ftr = 51px`, `gaps = 16px`, leaving **`main_h = 598px` (`83.0%` of viewport height)**.
  - At `1920x1080`: `hdr = 74px`, `ftr = 66px`, `gaps = 16px`, leaving **`main_h = 924px` (`85.5%` of viewport height)**.
  - At `3840x2160`: `hdr = 74px`, `ftr = 66px`, `gaps = 16px`, leaving **`main_h = 2004px` (`92.7%` of viewport height)**.
- **Non-overlapping adaptive card grids:** `compute_tv_grid(vw, vh, item_count)` maps `1..12` cards into balanced rows and columns (`1->1`, `2->2`, `3->3`, `4->4` or `2` below `1000px` wide, `5..6->3`, `7..12->4`) with consistent gutters (`clamp(vw / 80, 12, 24)`) and guaranteed `font_px >= 18`.
- **Display vs. reading typography rule:**
  - **Display-only fonts** (condensed, shadowed, hollow, or novelty faces such as `Luckiest Guy`, `Bungee Shade`, or `Rye`) are restricted to **1-3 word logos, show bugs, round headers, and verdict stamps** (e.g., `SWEEP!`, `SOLD!`, `ROUND 2`).
  - **Reading fonts** (open-counter rounded/geometric sans faces such as `Fredoka` and `Outfit`, or crisp solid `Archivo Black` for short bold banners) are mandatory for **all multi-word prompts, answer cards, rules, hints, and player-submitted text** so letterforms never plug up or shimmer at 10 feet.

### Adaptive TV Type Scale Emitted by Bend

| CSS Custom Property | Formula (`vh` in px) | `720p` | `1080p` | `4K (2160p)` |
| :--- | :--- | ---: | ---: | ---: |
| `--bend-tv-title-px` | `clamp(vh / 20, 32, 68)` | `36px` | `54px` | `68px` |
| `--bend-tv-answer-px` | `clamp(vh / 21, 28, 58)` | `34px` | `51px` | `58px` |
| `--bend-tv-prompt-px` | `clamp(vh / 24, 26, 56)` | `30px` | `45px` | `56px` |
| `--bend-tv-body-px` | `clamp(vh / 36, 18, 36)` | `20px` | `30px` | `36px` |
| `--bend-tv-meta-px` | `clamp(vh / 48, 14, 26)` | `15px` | `22px` | `26px` |

---

## 7. Formal Bend 2 Verification

All invariants above are machine-checked by `BEND_NO_TELEMETRY=1 bend PROOF.bend`:

- **`src/ui_palette.bend`**: Implements 17-knot integer sRGB linearization (`srgb_lin_10000`), relative luminance (`rel_lum_10000`), contrast computation (`contrast_ratio_x100`), all 13 `WorldPalette` definitions (`palette_for_world`), and CSS custom property serialization (`world_palette_css_vars`).
- **`src/ui_layout.bend`**: Implements tight TV chrome bounds (`compute_tv_layout`), safe-area stage width (`tv_stage_w`), monotonic 10-foot TV typography helpers (`tv_title_px` through `tv_meta_px`), stage-utilization predicate (`tv_stage_fills_viewport`), typography predicate (`tv_adaptive_text_ok`), and the adaptive non-overlapping card grid solver (`compute_tv_grid`, `tv_grid_valid`, `tv_grid_layout`).
- **`src/ui_client.bend`**: Exports `world_palette_css_vars(game_id)` and `tv_grid_layout(vw, vh, item_count)` alongside `layout_css_vars(is_tv, vw, vh)` into `web/ui_bend.mjs`.
- **`LAWS.bend` & `PROOF.bend`**: Formally prove the five palette and TV layout laws:
  1. `palette_all_worlds_wcag_aa` — All 6 semantic pairs meet `>= 4.50:1` across worlds `0..12`.
  2. `palette_all_plaques_wcag_aaa` — Plaque, prompt, and topbar pairs meet `>= 7.00:1` across worlds `0..12`.
  3. `tv_stage_utilization_ge_78pct` — `main_h` fills `>= 78%` of viewport height at `1280x720`, `1920x1080`, and `3840x2160`.
  4. `tv_grid_non_overlapping_all_counts` — Item counts `2..12` fit cleanly within safe stage bounds with disjoint `RectBox` neighbors and `font_px >= 18` at `1280x720` and `1920x1080`.
  5. `tv_adaptive_text_bounds` — Type hierarchy satisfies `title >= prompt >= body >= meta`, `body >= 18`, `prompt >= 26`, and scales monotonically from `720p` to `1080p`.
