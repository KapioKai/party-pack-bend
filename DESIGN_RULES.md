# TV Slop — Design & UI Style Rules

These rules are the single source of truth for TV Slop's visual design across TV (`1280x720`+) and Mobile Phone (`390x844`+) screens. Follow them for every new game, component, modal, or polish pass.

## 1. Zero Emojis & Monochrome Vector Icons Only (Hard Rule)
- **Never** use Unicode emojis OR multi-color Twemoji-style cartoon SVGs (no colored mini flags, no yellow smiley/frowning faces, no party poppers, no multi-color AI sparkle trios) anywhere in `src/`, `web/`, `web/prompts/`, `LAWS.bend`, or UI copy.
- Every UI icon uses the unified **monochrome 24×24 `currentColor` outline vector set** in `web/js/icons.js` (`fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"` — matching the crisp feel of a free icon font like Lucide/Phosphor). Apply single-color semantic tinting in CSS only where meaningful (e.g., gold/silver/bronze medals).
- Use `globe` for language switchers, `tv_play` for Intro replay, `sliders` for Studio/Options, and thumbs-up/down outlines for `cheer`/`groan`.
- Verify before shipping: scan `src/`, `web/`, and `LAWS.bend` for emoji ranges (`U+1F300–U+1FAFF`, `U+2600–U+27BF`, `U+2300–U+23FF`, `U+2B00–U+2BFF`, `U+FE0F`) and require **0 hits**.

## 2. Three-Tier Button Hierarchy
Never use generic rectangular boxed web buttons. Every interactive control belongs strictly to one of three tiers:

| Tier | Visual Treatment | Where to Use | Touch Target |
|------|------------------|--------------|--------------|
| **Tier 1: Invisible-Surface / Text-Only** | `background: transparent`, `border: 0`, `box-shadow: none`. Subtle translucent pill wash only on hover/active (`rgba(255,255,255,0.08–0.12)`). Active state uses accent text + soft glow (`#d4ff3f`). | Utility, navigation, toggles, topbar actions (`Audio`, `Leave`, `Pause`), VIP 3-button remote bar, disclosure headers, `Stay` / `Clear` / `Close`, `Skip Intro ›`, language switcher. | `>= 44×44px` minimum (`48×48px` ideal on mobile). |
| **Tier 2: Borderless Tonal Surface** | `border: 0`, subtle tonal background elevation, deep soft drop shadow, ambient rim glow for selected/winner/leader states. | Cards, vote tiles, game carousel slides, player chips, modals, recessed inputs/textareas, HUD panels. | Fill natural grid/card area. |
| **Tier 3: Tactile Comic Arcade Button** | `border: 0`, chunky `14px` rounded silhouette, subtle halftone dot sheen, top specular highlight, **color-matched darker 3D physical ledge shadow** (`0 5px 0 <darker-hue>`). Depresses fast on press (`34ms`, `translateY(4px) scale(0.985)`), springs back (`240ms cubic-bezier(0.22, 1.4, 0.36, 1)`). | **Primary CTAs & gameplay answer/vote buttons ONLY** (`Join`, `Start Game`, `Submit`, `Vote`, `Safety Quip`, Last Lash medals, Maratón category/answer choices, Chores sequence taps). | `>= 46px` height. |

## 3. Borderless Surfaces Everywhere
- Both **Phone UI (`body.role-player`)** and **TV UI (`body.role-tv`)** use `border: 0` across cards, tiles, panels, chips, banners, and buttons.
- Create separation with **tonal luminance steps, drop shadows, spacing, and ambient state glows** — never thick black strokes around web-like boxes.
- Keep keyboard/switch accessibility intact with unmistakable `:focus-visible` outlines (`2px solid #d4ff3f; outline-offset: 2px`).
- Never use static `backdrop-filter: blur(` (hurts smart-TV and low-end phone frame rates). Never introduce `!important` hacks.

## 4. Mobile Atmospheric Background
- Phone screens sit on a rich multi-layer studio-night backdrop tinted by each game's `--world-bg`, `--world-accent`, and `--world-accent-2` CSS tokens (from `BendUI.world_palette_css_vars`).
- Layer subtle halftone dots + soft scanlines + slow GPU-only ambient SVG drift rings/stars (`#phone-world-scenery`, `transform`/`opacity` only).
- Automatically hide ambient scenery during fullscreen drawing (`body.is-draw-fullscreen`).

## 5. Motion & Micro-Interactions
- Animate **strictly `transform` and `opacity`** (GPU-composited) inside `@media (prefers-reduced-motion: no-preference)`.
- Use springy easing (`cubic-bezier(0.22, 1.32, 0.36, 1)`) for arrivals and fast press snap (`34ms`) for tactile buttons.
- Stagger sibling entries (`45–55ms` steps via `:nth-child`) on phone option stacks, vote tiles, TV cast chips, and answer cards.
- Celebrate score gains with `.is-score-pop` bump animations and distinct per-game stage transitions (`web/js/transitions.js`).
- Keep the **TV Intro** (`web/js/tv_intro.js`) animated in 1-point perspective comic-doodle SVG style (bored couch character → remote click → CRT static & signal bars → zoom into live hub), always skippable via text-only `Skip Intro ›` / `Escape` / `Space` / `Enter`.
- Always provide an instant, lightweight **signal-tuning CRT SVG loader** before JS hydrates.

## 6. Contrast, Bilingual Copy & Game Naming
- Maintain **WCAG AA (`>= 4.5:1`)** contrast for all world palettes and **WCAG AAA** where enforced on TV answer plaques (`src/ui_palette.bend`).
- Keep **all 12 game brand names in English** across both EN and ES (`Maratón` stays `Maratón`).
- Keep all UI chrome, prompts, intro captions, and errors fully bilingual (`EN` + natural `es-MX`).
- Pass all copy through `python3 scripts/antislop_text_guard.py --check-js` (`0` violations).

## 7. Runtime Anti-Overlap Guarantee (Bend 2)
- Every layout uses the formally proven Bend 2 runtime overlap solver (`src/ui_layout.bend` → `BendUI.resolve_overlaps` → `web/js/bend_overlap_guard.js`).
- Shifts apply strictly via CSS `translate` so animations and comic tilts are never overwritten.
- Never ship a visual change without running `tests/visual_proof_all_games.py` solo (`overflows=0 errors=0`) and inspecting the refreshed contact sheets.
