# src/ui_palette.bend — Single-source-of-truth WCAG/APCA world palettes & integer contrast verifier
import Base
import ./json.bend as J
import ./util.bend as U

type RGB is Data:
  RGBColor{r: U32, g: U32, b: U32}

type WorldPalette is Data:
  WPal{
    plaque_bg: RGB,
    plaque_ink: RGB,
    prompt_bg: RGB,
    prompt_ink: RGB,
    accent_bg: RGB,
    accent_ink: RGB,
    muted_ink: RGB,
    topbar_bg: RGB,
    topbar_ink: RGB,
    disabled_bg: RGB,
    disabled_ink: RGB
  }

def bool_and_lazy(b: Bool, rest: Unit -> Bool) -> Bool:
  match b:
    case True{}: rest(Unit{})
    case False{}: False{}

# 17-knot sRGB piecewise-linear transfer table scaled to [0, 10000]
def srgb_knot(+k: U32) -> U32:
  match k:
    case 0: 0
    case 1: 50
    case 2: 144
    case 3: 296
    case 4: 513
    case 5: 782
    case 6: 1169
    case 7: 1620
    case 8: 2159
    case 9: 2789
    case 10: 3515
    case 11: 4342
    case 12: 5271
    case 13: 6308
    case 14: 7454
    case 15: 8714
    case _: 10000

def srgb_lin_bucket(+c: U32, is_top: Bool) -> U32:
  match is_top:
    case True{}:
      rem = U32.sub(c, 240)
      U32.add(8714, U32.div(U32.mul(U32.sub(10000, 8714), rem), 15))
    case False{}:
      +k = U32.div(c, 16)
      rem = U32.mod(c, 16)
      +lo = srgb_knot(k)
      hi = srgb_knot(U32.add(k, 1))
      U32.add(lo, U32.div(U32.mul(U32.sub(hi, lo), rem), 16))

def srgb_lin_10000(+c: U32) -> U32:
  +cc = U.u32_min(c, 255)
  srgb_lin_bucket(cc, U32.is_ge(cc, 240))

# WCAG relative luminance Y in [0, 10000]
def rel_lum_10000(r: U32, g: U32, b: U32) -> U32:
  r_term = U32.mul(2126, srgb_lin_10000(r))
  g_term = U32.mul(7152, srgb_lin_10000(g))
  b_term = U32.mul(722, srgb_lin_10000(b))
  U32.div(U32.add(U32.add(r_term, g_term), b_term), 10000)

# Contrast ratio * 100 (e.g., 450 = 4.50:1, 700 = 7.00:1, 2100 = 21.00:1)
def contrast_ratio_x100(r1: U32, g1: U32, b1: U32, r2: U32, g2: U32, b2: U32) -> U32:
  +l1 = rel_lum_10000(r1, g1, b1)
  +l2 = rel_lum_10000(r2, g2, b2)
  hi = U.u32_max(l1, l2)
  lo = U.u32_min(l1, l2)
  U32.div(U32.mul(U32.add(hi, 500), 100), U32.add(lo, 500))

def contrast_rgb(a: RGB, b: RGB) -> U32:
  match a b:
    case RGBColor{r1, g1, b1} RGBColor{r2, g2, b2}:
      contrast_ratio_x100(r1, g1, b1, r2, g2, b2)

def hex_byte(+n: U32) -> String:
  +cc = U.u32_min(n, 255)
  hi = J.hex_digit(U32.and(U32.shrn(cc, 4n), 15))
  lo = J.hex_digit(U32.and(cc, 15))
  SCon{hi, SCon{lo, SNil{}}}

def rgb_hex(c: RGB) -> String:
  match c:
    case RGBColor{r, g, b}:
      "#" ++ hex_byte(r) ++ hex_byte(g) ++ hex_byte(b)

# Shared high-contrast tinted broadcast chrome neutrals (no pure #000000 or #FFFFFF)
def shared_topbar_bg() -> RGB: RGBColor{14, 18, 34}
def shared_topbar_ink() -> RGB: RGBColor{244, 241, 234}
def shared_disabled_bg() -> RGB: RGBColor{43, 50, 72}
def shared_disabled_ink() -> RGB: RGBColor{226, 232, 240}

# World index 0..12 (0 = hub/lobby, 1..12 = 12 party games)
def palette_for_world(+idx: U32) -> WorldPalette:
  match idx:
    case 1:
      # Quip Clash — Royal Cobalt Felt + warm paper plaques & gold accent
      WPal{
        RGBColor{251, 248, 241}, RGBColor{20, 17, 38},
        RGBColor{16, 25, 66},    RGBColor{251, 248, 241},
        RGBColor{250, 204, 21},  RGBColor{20, 17, 38},
        RGBColor{68, 62, 96},
        shared_topbar_bg(),      shared_topbar_ink(),
        shared_disabled_bg(),    shared_disabled_ink()
      }
    case 2:
      # Bluffalo — 1970s Walnut Studio & Brass Console Marquee
      WPal{
        RGBColor{255, 249, 236}, RGBColor{26, 18, 11},
        RGBColor{36, 18, 8},     RGBColor{255, 249, 236},
        RGBColor{245, 158, 11},  RGBColor{26, 18, 11},
        RGBColor{92, 70, 48},
        shared_topbar_bg(),      shared_topbar_ink(),
        shared_disabled_bg(),    shared_disabled_ink()
      }
    case 3:
      # Doodle Duel — Electric Navy Comic Poster, Crisp Cyan & Off-White Paper
      WPal{
        RGBColor{248, 250, 252}, RGBColor{14, 23, 56},
        RGBColor{14, 23, 56},    RGBColor{248, 250, 252},
        RGBColor{34, 211, 238},  RGBColor{14, 23, 56},
        RGBColor{58, 72, 102},
        shared_topbar_bg(),      shared_topbar_ink(),
        shared_disabled_bg(),    shared_disabled_ink()
      }
    case 4:
      # Vibe Scale — Slate-Green Classroom Chalkboard & Chalk Paper
      WPal{
        RGBColor{244, 241, 234}, RGBColor{19, 51, 48},
        RGBColor{19, 51, 48},    RGBColor{244, 241, 234},
        RGBColor{34, 211, 238},  RGBColor{16, 32, 36},
        RGBColor{52, 82, 78},
        shared_topbar_bg(),      shared_topbar_ink(),
        shared_disabled_bg(),    shared_disabled_ink()
      }
    case 5:
      # Slide Sabotage — Charcoal Auditorium Keynote White & Slate Ink
      WPal{
        RGBColor{248, 250, 252}, RGBColor{15, 23, 42},
        RGBColor{18, 30, 59},    RGBColor{248, 250, 252},
        RGBColor{253, 164, 175}, RGBColor{15, 23, 42},
        RGBColor{71, 85, 105},
        shared_topbar_bg(),      shared_topbar_ink(),
        shared_disabled_bg(),    shared_disabled_ink()
      }
    case 6:
      # Clue Babble — Retro Cream, Deep Teal & Warm Amber
      WPal{
        RGBColor{255, 251, 235}, RGBColor{28, 25, 23},
        RGBColor{11, 44, 52},    RGBColor{255, 251, 235},
        RGBColor{45, 212, 191},  RGBColor{17, 24, 28},
        RGBColor{82, 74, 64},
        shared_topbar_bg(),      shared_topbar_ink(),
        shared_disabled_bg(),    shared_disabled_ink()
      }
    case 7:
      # Flea Market — Antique Parchment, Burgundy Damask & Brass Gold
      WPal{
        RGBColor{255, 251, 235}, RGBColor{31, 22, 13},
        RGBColor{56, 16, 28},    RGBColor{255, 251, 235},
        RGBColor{245, 197, 66},  RGBColor{31, 22, 13},
        RGBColor{92, 70, 54},
        shared_topbar_bg(),      shared_topbar_ink(),
        shared_disabled_bg(),    shared_disabled_ink()
      }
    case 8:
      # Housemate Chaos — Velvet Plum Reality Studio & Spotlight Gold
      WPal{
        RGBColor{248, 250, 252}, RGBColor{31, 16, 61},
        RGBColor{31, 16, 61},    RGBColor{248, 250, 252},
        RGBColor{250, 204, 21},  RGBColor{31, 16, 61},
        RGBColor{82, 66, 110},
        shared_topbar_bg(),      shared_topbar_ink(),
        shared_disabled_bg(),    shared_disabled_ink()
      }
    case 9:
      # Sort Sprint — Diamond-Plate Factory Steel & Safety Gold
      WPal{
        RGBColor{248, 250, 252}, RGBColor{17, 16, 15},
        RGBColor{20, 23, 32},    RGBColor{244, 241, 234},
        RGBColor{250, 204, 21},  RGBColor{17, 16, 15},
        RGBColor{71, 85, 105},
        shared_topbar_bg(),      shared_topbar_ink(),
        shared_disabled_bg(),    shared_disabled_ink()
      }
    case 10:
      # Chores From Hell — 1950s Mint Formica, Cream & Espresso Ink
      WPal{
        RGBColor{254, 249, 239}, RGBColor{28, 6, 5},
        RGBColor{15, 47, 47},    RGBColor{254, 249, 239},
        RGBColor{94, 234, 212},  RGBColor{28, 6, 5},
        RGBColor{94, 64, 60},
        shared_topbar_bg(),      shared_topbar_ink(),
        shared_disabled_bg(),    shared_disabled_ink()
      }
    case 11:
      # Dream Deck — Candlelit Twilight Indigo & Parchment Cream
      WPal{
        RGBColor{245, 236, 216}, RGBColor{23, 18, 48},
        RGBColor{23, 18, 48},    RGBColor{245, 236, 216},
        RGBColor{245, 201, 107}, RGBColor{23, 18, 48},
        RGBColor{80, 70, 104},
        shared_topbar_bg(),      shared_topbar_ink(),
        shared_disabled_bg(),    shared_disabled_ink()
      }
    case 12:
      # Maraton — Fiesta Emerald Stadium, Warm Cream & Gold
      WPal{
        RGBColor{255, 248, 231}, RGBColor{11, 44, 42},
        RGBColor{11, 44, 42},    RGBColor{255, 248, 231},
        RGBColor{251, 191, 36},  RGBColor{11, 44, 42},
        RGBColor{48, 84, 78},
        shared_topbar_bg(),      shared_topbar_ink(),
        shared_disabled_bg(),    shared_disabled_ink()
      }
    case _:
      # Hub / Lobby — Warm Charcoal & Cream
      WPal{
        RGBColor{246, 241, 231}, RGBColor{24, 22, 34},
        RGBColor{24, 22, 34},    RGBColor{246, 241, 231},
        RGBColor{250, 204, 21},  RGBColor{24, 22, 34},
        RGBColor{74, 69, 92},
        shared_topbar_bg(),      shared_topbar_ink(),
        shared_disabled_bg(),    shared_disabled_ink()
      }

def world_idx(+game_id: String) -> U32:
  U.pick_u32(String.eq(game_id, "quip_clash"), 1,
  U.pick_u32(String.eq(game_id, "bluffalo"), 2,
  U.pick_u32(String.eq(game_id, "doodle_duel"), 3,
  U.pick_u32(String.eq(game_id, "vibe_scale"), 4,
  U.pick_u32(String.eq(game_id, "slide_sabotage"), 5,
  U.pick_u32(String.eq(game_id, "clue_babble"), 6,
  U.pick_u32(String.eq(game_id, "flea_market"), 7,
  U.pick_u32(String.eq(game_id, "housemate_chaos"), 8,
  U.pick_u32(String.eq(game_id, "sort_sprint"), 9,
  U.pick_u32(String.eq(game_id, "chores_from_hell"), 10,
  U.pick_u32(String.eq(game_id, "dream_deck"), 11,
  U.pick_u32(String.eq(game_id, "maraton"), 12, 0))))))))))))

def pal_wcag_aa(p: WorldPalette) -> Bool:
  match p:
    case WPal{+pl_bg, pl_ink, pr_bg, pr_ink, ac_bg, ac_ink, mu_ink, tb_bg, tb_ink, d_bg, d_ink}:
      c1 = U32.is_ge(contrast_rgb(pl_bg, pl_ink), 450)
      c2 = U32.is_ge(contrast_rgb(pr_bg, pr_ink), 450)
      c3 = U32.is_ge(contrast_rgb(pl_bg, mu_ink), 450)
      c4 = U32.is_ge(contrast_rgb(ac_bg, ac_ink), 450)
      c5 = U32.is_ge(contrast_rgb(tb_bg, tb_ink), 450)
      c6 = U32.is_ge(contrast_rgb(d_bg, d_ink), 450)
      bool_and_lazy(c1, _ =>
        bool_and_lazy(c2, _ =>
          bool_and_lazy(c3, _ =>
            bool_and_lazy(c4, _ =>
              bool_and_lazy(c5, _ => c6)))))

def world_wcag_aa(idx: U32) -> Bool:
  pal_wcag_aa(palette_for_world(idx))

def pal_plaques_aaa(p: WorldPalette) -> Bool:
  match p:
    case WPal{pl_bg, pl_ink, pr_bg, pr_ink, _, _, _, tb_bg, tb_ink, _, _}:
      c1 = U32.is_ge(contrast_rgb(pl_bg, pl_ink), 700)
      c2 = U32.is_ge(contrast_rgb(pr_bg, pr_ink), 700)
      c3 = U32.is_ge(contrast_rgb(tb_bg, tb_ink), 700)
      bool_and_lazy(c1, _ => bool_and_lazy(c2, _ => c3))

def world_plaques_aaa(idx: U32) -> Bool:
  pal_plaques_aaa(palette_for_world(idx))

def all_worlds_wcag_aa() -> Bool:
  bool_and_lazy(world_wcag_aa(0), _ =>
  bool_and_lazy(world_wcag_aa(1), _ =>
  bool_and_lazy(world_wcag_aa(2), _ =>
  bool_and_lazy(world_wcag_aa(3), _ =>
  bool_and_lazy(world_wcag_aa(4), _ =>
  bool_and_lazy(world_wcag_aa(5), _ =>
  bool_and_lazy(world_wcag_aa(6), _ =>
  bool_and_lazy(world_wcag_aa(7), _ =>
  bool_and_lazy(world_wcag_aa(8), _ =>
  bool_and_lazy(world_wcag_aa(9), _ =>
  bool_and_lazy(world_wcag_aa(10), _ =>
  bool_and_lazy(world_wcag_aa(11), _ =>
  world_wcag_aa(12)))))))))))))

def all_plaques_wcag_aaa() -> Bool:
  bool_and_lazy(world_plaques_aaa(0), _ =>
  bool_and_lazy(world_plaques_aaa(1), _ =>
  bool_and_lazy(world_plaques_aaa(2), _ =>
  bool_and_lazy(world_plaques_aaa(3), _ =>
  bool_and_lazy(world_plaques_aaa(4), _ =>
  bool_and_lazy(world_plaques_aaa(5), _ =>
  bool_and_lazy(world_plaques_aaa(6), _ =>
  bool_and_lazy(world_plaques_aaa(7), _ =>
  bool_and_lazy(world_plaques_aaa(8), _ =>
  bool_and_lazy(world_plaques_aaa(9), _ =>
  bool_and_lazy(world_plaques_aaa(10), _ =>
  bool_and_lazy(world_plaques_aaa(11), _ =>
  world_plaques_aaa(12)))))))))))))

def pal_css_vars(p: WorldPalette) -> String:
  match p:
    case WPal{pl_bg, pl_ink, pr_bg, pr_ink, ac_bg, ac_ink, mu_ink, tb_bg, tb_ink, d_bg, d_ink}:
      J.obj([
        J.field_str("--bend-plaque-bg", rgb_hex(pl_bg)),
        J.field_str("--bend-plaque-ink", rgb_hex(pl_ink)),
        J.field_str("--bend-prompt-bg", rgb_hex(pr_bg)),
        J.field_str("--bend-prompt-ink", rgb_hex(pr_ink)),
        J.field_str("--bend-accent-bg", rgb_hex(ac_bg)),
        J.field_str("--bend-accent-ink", rgb_hex(ac_ink)),
        J.field_str("--bend-muted-ink", rgb_hex(mu_ink)),
        J.field_str("--bend-topbar-bg", rgb_hex(tb_bg)),
        J.field_str("--bend-topbar-ink", rgb_hex(tb_ink)),
        J.field_str("--bend-disabled-bg", rgb_hex(d_bg)),
        J.field_str("--bend-disabled-ink", rgb_hex(d_ink))
      ])

def world_palette_css_vars(game_id: String) -> String:
  pal_css_vars(palette_for_world(world_idx(game_id)))
