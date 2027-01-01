# src/ui_layout.bend — Overflow-safe, formally verifiable viewport & overlap-free layout solver
import Base
import ./json.bend as J
import ./util.bend as U

type Rect is Data:
  RectBox{x: U32, y: U32, w: U32, h: U32}

type Split2 is Data:
  SplitPair{a: Rect, b: Rect}

type LayoutSpec is Data:
  LSpec{
    vp_w: U32,
    vp_h: U32,
    header: Rect,
    main: Rect,
    footer: Rect,
    left: Rect,
    right: Rect,
    canvas_px: U32,
    btn_h: U32,
    card_cols: U32
  }

def bool_and_lazy(b: Bool, rest: Unit -> Bool) -> Bool:
  match b:
    case True{}: rest(Unit{})
    case False{}: False{}

# Overflow-safe check for mathematical a + b <= limit
def u32_add_le(+a: U32, +b: U32, +limit: U32) -> Bool:
  bool_and_lazy(U32.is_le(a, limit), _ => U32.is_le(b, U32.sub(limit, a)))

def rect_is_empty(r: Rect) -> Bool:
  match r:
    case RectBox{_, _, w, h}:
      U.bool_or_lazy(U32.is_zero(w), _ => U32.is_zero(h))

def rect_inside_go(+ox: U32, +oy: U32, +ow: U32, +oh: U32, +ix: U32, +iy: U32, +iw: U32, +ih: U32) -> Bool:
  x_ge = U32.is_ge(ix, ox)
  y_ge = U32.is_ge(iy, oy)
  x_ok = bool_and_lazy(x_ge, _ => u32_add_le(U32.sub(ix, ox), iw, ow))
  y_ok = bool_and_lazy(y_ge, _ => u32_add_le(U32.sub(iy, oy), ih, oh))
  bool_and_lazy(x_ok, _ => y_ok)

def rect_inside(outer: Rect, inner: Rect) -> Bool:
  match outer inner:
    case RectBox{ox, oy, ow, oh} RectBox{ix, iy, iw, ih}:
      rect_inside_go(ox, oy, ow, oh, ix, iy, iw, ih)

def rect_disjoint_coords(+ax: U32, +ay: U32, +aw: U32, +ah: U32, +bx: U32, +by: U32, +bw: U32, +bh: U32) -> Bool:
  a_empty = U.bool_or_lazy(U32.is_zero(aw), _ => U32.is_zero(ah))
  b_empty = U.bool_or_lazy(U32.is_zero(bw), _ => U32.is_zero(bh))
  any_empty = U.bool_or_lazy(a_empty, _ => b_empty)
  sep_left = u32_add_le(ax, aw, bx)
  sep_right = u32_add_le(bx, bw, ax)
  sep_above = u32_add_le(ay, ah, by)
  sep_below = u32_add_le(by, bh, ay)
  U.bool_or_lazy(any_empty, _ =>
    U.bool_or_lazy(sep_left, _ =>
      U.bool_or_lazy(sep_right, _ =>
        U.bool_or_lazy(sep_above, _ => sep_below))))

def rect_disjoint(a: Rect, b: Rect) -> Bool:
  match a b:
    case RectBox{ax, ay, aw, ah} RectBox{bx, by, bw, bh}:
      rect_disjoint_coords(ax, ay, aw, ah, bx, by, bw, bh)

def split_v_go(+x: U32, +y: U32, +w: U32, +h: U32, +top_h: U32, +gap: U32) -> Split2:
  +ah = U.u32_min(top_h, h)
  +rem = U32.sub(h, ah)
  +g = U.u32_min(gap, rem)
  +bh = U32.sub(rem, g)
  +by = U32.add(U32.add(y, ah), g)
  SplitPair{RectBox{x, y, w, ah}, RectBox{x, by, w, bh}}

def split_v(box: Rect, top_h: U32, gap: U32) -> Split2:
  match box:
    case RectBox{x, y, w, h}:
      split_v_go(x, y, w, h, top_h, gap)

def split_h_go(+x: U32, +y: U32, +w: U32, +h: U32, +left_w: U32, +gap: U32) -> Split2:
  +aw = U.u32_min(left_w, w)
  +rem = U32.sub(w, aw)
  +g = U.u32_min(gap, rem)
  +bw = U32.sub(rem, g)
  +bx = U32.add(U32.add(x, aw), g)
  SplitPair{RectBox{x, y, aw, h}, RectBox{bx, y, bw, h}}

def split_h(box: Rect, left_w: U32, gap: U32) -> Split2:
  match box:
    case RectBox{x, y, w, h}:
      split_h_go(x, y, w, h, left_w, gap)

def phone_touch_height(h: U32) -> U32:
  U.u32_max(h, 48)

def build_tv_stage(+vw: U32, +vh: U32, header: Rect, main: Rect, footer: Rect, s3: Split2) -> LayoutSpec:
  match s3:
    case SplitPair{left, right}:
      canvas_px = U.u32_min(U.u32_min(vw, vh), 480)
      btn_h = phone_touch_height(52)
      card_cols = U.pick_u32(U32.is_ge(vw, 1200), 5, U.pick_u32(U32.is_ge(vw, 900), 4, 2))
      LSpec{vw, vh, header, main, footer, left, right, canvas_px, btn_h, card_cols}

def build_tv_split_main(+vw: U32, +vh: U32, header: Rect, +main: Rect, footer: Rect) -> LayoutSpec:
  match main:
    case RectBox{+mx, +my, +mw, +mh}:
      # ~62.5% left stage, ~37.5% right rail, overflow-safe
      left_w = U.u32_sub_sat(U32.add(U32.div(mw, 2), U32.div(mw, 8)), 8)
      build_tv_stage(vw, vh, header, RectBox{mx, my, mw, mh}, footer, split_h(RectBox{mx, my, mw, mh}, left_w, 16))

def build_tv_s2(+vw: U32, +vh: U32, header: Rect, s2: Split2) -> LayoutSpec:
  match s2:
    case SplitPair{main, footer}:
      build_tv_split_main(vw, vh, header, main, footer)

def build_tv_s1(+vw: U32, +vh: U32, +ftr_h: U32, +gap_v: U32, s1: Split2) -> LayoutSpec:
  match s1:
    case SplitPair{header, rest}:
      match rest:
        case RectBox{+rx, +ry, +rw, +rh}:
          main_h = U.u32_sub_sat(rh, U32.add(ftr_h, gap_v))
          build_tv_s2(vw, vh, header, split_v(RectBox{rx, ry, rw, rh}, main_h, gap_v))

def compute_tv_layout(+vw: U32, +vh: U32) -> LayoutSpec:
  hdr_h = U.u32_clamp(U32.div(vh, 10), 64, 108)
  ftr_h = U.u32_clamp(U32.div(vh, 12), 52, 88)
  build_tv_s1(vw, vh, ftr_h, 12, split_v({RectBox{0, 0, vw, vh} : Rect}, hdr_h, 12))

def build_phone_stage(+vw: U32, +vh: U32, header: Rect, main: Rect, footer: Rect, s3: Split2) -> LayoutSpec:
  match s3:
    case SplitPair{left, right}:
      canvas_px = U.u32_min(U.u32_sub_sat(vw, 48), 320)
      btn_h = phone_touch_height(52)
      card_cols = U.pick_u32(U32.is_lt(vw, 340), 1, 2)
      LSpec{vw, vh, header, main, footer, left, right, canvas_px, btn_h, card_cols}

def build_phone_split_main(+vw: U32, +vh: U32, header: Rect, main: Rect, footer: Rect) -> LayoutSpec:
  match main:
    case RectBox{+mx, +my, +mw, +mh}:
      # ~66% upper prompt/canvas area, ~34% lower controls
      top_h = U32.add(U32.div(mh, 2), U32.div(mh, 6))
      build_phone_stage(vw, vh, header, RectBox{mx, my, mw, mh}, footer, split_v(RectBox{mx, my, mw, mh}, top_h, 8))

def build_phone_s2(+vw: U32, +vh: U32, header: Rect, s2: Split2) -> LayoutSpec:
  match s2:
    case SplitPair{main, footer}:
      build_phone_split_main(vw, vh, header, main, footer)

def build_phone_s1(+vw: U32, +vh: U32, +ftr_h: U32, +gap_v: U32, s1: Split2) -> LayoutSpec:
  match s1:
    case SplitPair{header, rest}:
      match rest:
        case RectBox{+rx, +ry, +rw, +rh}:
          main_h = U.u32_sub_sat(rh, U32.add(ftr_h, gap_v))
          build_phone_s2(vw, vh, header, split_v(RectBox{rx, ry, rw, rh}, main_h, gap_v))

def compute_phone_layout(+vw: U32, +vh: U32) -> LayoutSpec:
  hdr_h = U.u32_clamp(U32.div(vh, 12), 56, 72)
  ftr_h = U.u32_clamp(U32.div(vh, 11), 56, 76)
  build_phone_s1(vw, vh, ftr_h, 8, split_v({RectBox{0, 0, vw, vh} : Rect}, hdr_h, 8))

def layout_all_valid(ls: LayoutSpec) -> Bool:
  match ls:
    case LSpec{+vw, +vh, +hdr, +main, +ftr, +left, +right, +canvas_px, +btn_h, _}:
      +vp = {RectBox{0, 0, vw, vh} : Rect}
      c1 = rect_inside(vp, hdr)
      c2 = rect_inside(vp, main)
      c3 = rect_inside(vp, ftr)
      c4 = rect_disjoint(hdr, main)
      c5 = rect_disjoint(hdr, ftr)
      c6 = rect_disjoint(main, ftr)
      c7 = rect_inside(main, left)
      c8 = rect_inside(main, right)
      c9 = rect_disjoint(left, right)
      c10 = U32.is_le(canvas_px, vw)
      c11 = U32.is_ge(btn_h, 48)
      bool_and_lazy(c1, _ =>
        bool_and_lazy(c2, _ =>
          bool_and_lazy(c3, _ =>
            bool_and_lazy(c4, _ =>
              bool_and_lazy(c5, _ =>
                bool_and_lazy(c6, _ =>
                  bool_and_lazy(c7, _ =>
                    bool_and_lazy(c8, _ =>
                      bool_and_lazy(c9, _ =>
                        bool_and_lazy(c10, _ => c11))))))))))

def rect_h(r: Rect) -> U32:
  match r:
    case RectBox{_, _, _, h}: h

def rect_w(r: Rect) -> U32:
  match r:
    case RectBox{_, _, w, _}: w

def px_str(n: U32) -> String:
  U32.show(n) ++ "px"

def layout_spec_css_vars(ls: LayoutSpec) -> String:
  match ls:
    case LSpec{_, _, hdr, main, ftr, left, right, canvas_px, btn_h, card_cols}:
      J.obj([
        J.field_str("--bend-hdr-h", px_str(rect_h(hdr))),
        J.field_str("--bend-main-h", px_str(rect_h(main))),
        J.field_str("--bend-ftr-h", px_str(rect_h(ftr))),
        J.field_str("--bend-left-w", px_str(rect_w(left))),
        J.field_str("--bend-right-w", px_str(rect_w(right))),
        J.field_str("--bend-canvas-px", px_str(canvas_px)),
        J.field_str("--bend-btn-h", px_str(btn_h)),
        J.field_str("--bend-card-cols", U32.show(card_cols))
      ])

def pick_layout(is_tv: Bool, vw: U32, vh: U32) -> LayoutSpec:
  match is_tv:
    case True{}: compute_tv_layout(vw, vh)
    case False{}: compute_phone_layout(vw, vh)

def layout_css_vars(is_tv: Bool, vw: U32, vh: U32) -> String:
  layout_spec_css_vars(pick_layout(is_tv, vw, vh))
