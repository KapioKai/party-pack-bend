# Mobile Drawing Board Ergonomics Specification

This document defines the empirical UX architecture for the Party Pack Bend full-screen mobile drawing studio (`Doodle Duel` and `Vibe Scale` draw mode). Every spatial boundary, target dimension, and multi-stage interaction is grounded in published mobile ergonomics research, platform human interface guidelines, and modern web viewport best practices.

---

## 1. Empirical Studies & Design Standards

### 1.1 Steven Hoober — Mobile Grip, Thumb-Zone & Touch-Accuracy Studies (UXmatters, 2013 & 2017)

Based on over **1,333 direct field observations** of real-world smartphone users (2013) and follow-up touch-accuracy measurements (2017):

- **Grip distribution:**
  - **49%** hold the phone **one-handed** (thumb drives primary taps and sweeps).
  - **36%** **cradle** the phone (one hand supports the chassis while the other hand's finger or thumb draws and taps precisely).
  - **15%** hold **two-handed** (both thumbs operate in alternating arcs).
- **Center accuracy vs. corner precision:** Peak visual clarity and touch targeting precision occur in the **center of the viewport**, where users reliably hit **~7 mm** targets. Toward the extreme corners and outer edges, targeting precision degrades to **~12 mm**, increasing mis-tap risk.
- **Dynamic grip shifting:** Users do **not** keep a single static hold during sketching tasks. Players frequently shift between cradling (for deliberate outline strokes) and one-handed thumb reaches (for quick undo, layer toggling, or color swaps).

**Design implication:** Dedicate the high-accuracy center band entirely to freehand drawing, anchor frequent non-destructive tools inside the lower natural sweep zone, and deliberately isolate destructive wipe controls (`Clear Layer`, `Clear All`) inside the harder-to-reach top band so shifted palms and resting thumbs cannot erase artwork mid-sketch.

### 1.2 Apple Human Interface Guidelines (HIG)

- **Minimum tap target:** **44x44 pt** for every interactive control.
- **Deference:** Content takes visual precedence over chrome. The transparent canvas dominates the screen while persistent toolbars recede into compact, quiet rails.
- **Bottom Toolbar & Modal Sheet progression:** Keep active drawing tools docked at the bottom edge for fast access, and transition focused secondary sub-tasks (fighter naming and reveal weigh-in) into a separate sheet/stage rather than stacking forms alongside the canvas.

### 1.3 Material Design 3 (M3)

- **Recommended touch target:** **48x48 dp** (~9 mm physical target size), meeting both thumb-tap comfort and Hoober's edge-accuracy margins.
- **Adjacent control spacing:** At least **8 dp** separation between neighboring tap targets to eliminate accidental hits during fast timed rounds.
- **Bottom App Bar + Sheet pattern:** Consolidate high-frequency creative tools into a structured bottom rail and separate confirmation/naming actions into a dedicated progressive step.

### 1.4 Modern Web Guidance (Viewport, Gestures & Safe Areas)

- **`100dvh` dynamic viewport units:** Size the studio root to `100dvh` instead of `100vh` so collapsing or expanding iOS Safari and Android Chrome browser chrome never causes canvas jumps or clipped toolbars.
- **Minimal persistent chrome (<12% viewport height):** Keep persistent header chrome single-row and compact so the drawing canvas maximizes usable height on both tall modern phones and shorter viewports.
- **Touch lock directives:** Apply `touch-action: none`, `overscroll-behavior: none`, and `user-select: none` on the drawing stage so rapid strokes never trigger pull-to-refresh, rubber-band page scrolling, pinch-zoom jitter, or text-selection loupes.
- **Hardware safe-area insets:** Apply `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)` padding to keep top controls clear of notches/Dynamic Island cutouts and bottom rails clear of the OS home indicator gesture bar.

---

## 2. Three-Band Ergonomic Layout (`390x844` Reference Viewport)

```text
+--------------------------------------------------+  y = 0 px
|  env(safe-area-inset-top)                        |
+--------------------------------------------------+
| [Prompt v]   [00:42]  [Swap] [Layer] [All] [S][X]|  <= 52 px
|  TOP HARD / RED REACH ZONE                       |  (Destructive wipes
|  Isolated from thumb rest to prevent accidents   |   live here safely)
+--------------------------------------------------+  y ~ 96 px (incl. safe top)
|                                                  |
|   . . . . . . . . . . . . . . . . . . . . . .    |
|  . . . . . . . . . . . . . . . . . . . . . . .   |
|   . . . .  CENTER HIGHEST-ACCURACY ZONE . . .    |
|  . . . . . (~65% viewport height, ~550 px) . .   |  Full width (390 px)
|   . . . . .  ~7 mm touch precision  . . . . .    |  Transparent checkerboard
|  . . . . . . . edge-to-edge canvas . . . . . .   |  touch-action: none
|   . . . . .  100dvh, zero page scroll . . . .    |  overscroll-behavior: none
|  . . . . . . . . . . . . . . . . . . . . . . .   |  user-select: none
|   . . . . . . . . . . . . . . . . . . . . . .    |
|                                                  |
+--------------------------------------------------+
| [================ INK BUDGET 4px ==============] |  4 px strip at canvas edge
+--------------------------------------------------+
| [Fill|Line]  (s)(m)(L)  [Undo] [Flip] [Next ->]  |  Row 1 (>= 44 px targets)
|  (c0)(c1)(c2)(c3)(c4)(c5)(c6)(c7)(c8)(c9)        |  Row 2 (10-color rail)
|  BOTTOM NATURAL / GREEN THUMB ZONE (~118 px)     |  + >= 8 px control spacing
+--------------------------------------------------+
|  env(safe-area-inset-bottom)                     |
+--------------------------------------------------+  y = 844 px
```

### 2.1 Band Rationale Table

| Band | Reachability (Hoober) | Height Budget (`390x844`) | Controls & Content | Target Size & Spacing | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Top Bar** | Hard / Red reach zone | `<= 52 px` + `safe-area-inset-top` (<12% persistent header chrome) | Passive compact prompt chip (tap to expand details or Tag-In card), live countdown pill, optional `Swap Title` trigger, **destructive** `Clear Layer` and `Clear All` buttons, Audio toggle, Leave icon button | Compact icon chips with clear gap separating `Clear` from passive info | Isolating destructive wipes away from the resting palm and drawing thumb prevents accidental canvas loss during frantic sketching. Keeping the prompt collapsed preserves vertical drawing area while remaining one tap away. |
| **Center Canvas** | Highest accuracy (~7 mm precision) | ~65% viewport height (~548–560 px effective), full width (`390 px`) | Edge-to-edge transparent checkerboard drawing canvas supporting 2 layers (`Fill` underneath, `Contour` on top) | Full touch surface; `touch-action: none`, `overscroll-behavior: none`, `user-select: none` | Matches Hoober's peak visual and motor precision zone. The checkerboard communicates transparent cutout output for the TV arena with zero wasted margin or scrolling. |
| **Bottom Rail** | Natural / Green thumb zone | `~118 px` + `safe-area-inset-bottom` | **4 px ink budget meter** directly along the canvas boundary. **Row 1:** `Fill`/`Contour` 2-layer toggle, 3 Brush Size dot buttons, `Undo`, `Flip`, and bottom-right primary progression CTA **`Next: Name ->`**. **Row 2:** 10-color horizontal ink swatch rail | `>= 44x44 pt` (48 dp ideal on Row 1 controls); `>= 8 dp` gaps between adjacent buttons/swatches | Places high-frequency creative switches inside the effortless thumb arc for both one-handed and cradled grips. Anchoring `Next: Name ->` at the bottom-right reinforces natural forward progression. |

---

## 3. Two-Stage Draw -> Name Sheet (Champ'd Up Pattern)

Combining freehand drawing and text entry on the same mobile screen forces the OS virtual keyboard (~300–350 px high) to either crush the canvas into an unusable slit or scroll the artwork out of view. Following the proven **Champ'd Up** two-stage progression keeps both tasks spacious and dramatic:

1. **Stage 1 — Full-Screen Sketching:** Players focus 100% on composing their transparent cutout inside the 3-band studio. Only `Next: Name ->` advances to Stage 2 (preserving Undo history and both `Fill`/`Contour` layers in memory).
2. **Stage 2 — Fighter Weigh-In Naming Sheet:** A focused modal/stage view replaces the canvas toolbar while keeping the keyboard clear of the drawing surface:

```text
+--------------------------------------------------+
|           FIGHTER WEIGH-IN (Stage 2)             |
|                                                  |
|              .------------------.                |
|             /  Live bouncing     \               |
|            |   transparent cutout |              |
|             \  preview on stage  /               |
|              '------------------'                |
|                                                  |
|  [ Fighter Name Input              ] [ Dice ]    |
|                                                  |
|  [ <- Edit Drawing ]     [ LOCK IN FIGHTER! ]    |
+--------------------------------------------------+
|         (Mobile Virtual Keyboard Space)          |
+--------------------------------------------------+
```

- **Live transparent cutout preview:** Renders the composited 2-layer drawing floating with a gentle idle bounce so players see immediately how their character will read on the TV arena.
- **Name input + Random SVG Dice button:** Supports rapid typing or instant one-tap absurd name generation.
- **`<- Edit Drawing` return button:** Jumps straight back to Stage 1 with both layers, brush state, and Undo stack completely intact.
- **`LOCK IN FIGHTER!` primary CTA:** Disabled or gently guarded until a valid name is entered; submits the cutout and transitions smoothly to the waiting/Tag-In state.

---

## 4. Vibe Scale Draw Mode Reuse

When `Vibe Scale` enters visual clue mode, the phone controller reuses the exact same 3-band full-screen studio architecture:

- **Top Hard/Red Band (`<= 52 px`):** Displays the compact secret target badge / expandable spectrum poles instead of the Doodle Duel fighter title, alongside countdown timer, `Clear Layer`, `Clear All`, Audio, and Leave controls.
- **Center Canvas (~65% height):** Identical unobstructed checkerboard/sketch canvas with `touch-action: none`, `overscroll-behavior: none`, and `user-select: none`.
- **Bottom Natural/Green Band (`~118 px + safe-area`):** Identical 2-layer `Fill`/`Contour` toggle, 3 brush sizes, `Undo`, `Flip`, 10-color swatch rail, and 4 px ink budget meter. Because Vibe Scale clues do not require fighter naming, the bottom-right progression CTA submits the drawn clue directly (skipping the Fighter Weigh-In sheet).

---

## 5. Accessibility, Contrast & Reduced Motion

- **Accessible names:** Every icon-only control (Audio, Music, Voice, Leave, Undo, Flip, Clear, Dice, Swatches) supplies an explicit `aria-label` (for example, `Ink color 3`, `Brush size 2`, `Undo`, `Random fighter name`). Decorative inline SVGs carry `aria-hidden="true"` and `focusable="false"`.
- **State semantics:** Toggle controls expose `aria-pressed="true"` or `aria-pressed="false"` (active `Fill`/`Contour` layer, selected brush size, selected color swatch, Audio mute state). Prompt expansion chips expose `aria-expanded`.
- **Non-color redundancy:** Active swatches show a distinct thick ring/scale halo in addition to color fill; `Fill` and `Contour` pair text labels with distinct vector icons; timer urgency combines numeric seconds, shrinking fill width, and warning color shifts.
- **Contrast:** Controls render bold comic-ink silhouettes or `currentColor` strokes with strong luminance contrast against both dark studio chrome and vibrant comic accent buttons.
- **Reduced motion:** Under `@media (prefers-reduced-motion: reduce)`, idle weigh-in cutout bouncing, pulsing countdowns, and animated sheet entrances settle immediately without losing state feedback.
- **Keyboard & focus management:** Opening the Stage 2 Fighter Weigh-In sheet focuses cleanly without hijacking Stage 1 strokes, and returning via `<- Edit Drawing` restores the canvas view deterministically.

---

## 6. Implementation Checklist

- [ ] Root studio container uses `height: 100dvh` with `overflow: hidden` and safe-area inset padding.
- [ ] Top band remains `<= 52 px` (excluding top safe area) and houses `Clear Layer` + `Clear All` isolated from the thumb rest.
- [ ] Center checkerboard canvas spans full width (~65% viewport height) with `touch-action: none`, `overscroll-behavior: none`, and `user-select: none`.
- [ ] Bottom Row 1 hit targets measure `>= 44x44 pt` (`48 dp` target where width allows) with `>= 8 px` spacing between neighbors.
- [ ] Ink budget meter renders as a crisp `4 px` bar right along the canvas edge above the bottom rail.
- [ ] Drawing and typing remain strictly separated via the Stage 2 Fighter Weigh-In sheet (`Doodle Duel`), preserving layers across `<- Edit Drawing`.
- [ ] All icons are inline SVGs from `web/js/icons.js` with zero Unicode emojis and full ARIA coverage.
