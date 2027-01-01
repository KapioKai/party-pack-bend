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
  hdr_h = U.u32_clamp(U32.div(vh, 13), 52, 74)
  ftr_h = U.u32_clamp(U32.div(vh, 14), 46, 66)
  build_tv_s1(vw, vh, ftr_h, 8, split_v({RectBox{0, 0, vw, vh} : Rect}, hdr_h, 8))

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

def tv_stage_w(+vw: U32) -> U32:
  pad = U.u32_clamp(U32.div(vw, 40), 16, 48)
  U.u32_sub_sat(vw, U32.mul(pad, 2))

def tv_title_px(+vh: U32) -> U32:
  U.u32_clamp(U32.div(vh, 20), 32, 68)

def tv_prompt_px(+vh: U32) -> U32:
  U.u32_clamp(U32.div(vh, 24), 26, 56)

def tv_answer_px(+vh: U32) -> U32:
  U.u32_clamp(U32.div(vh, 21), 28, 58)

def tv_body_px(+vh: U32) -> U32:
  U.u32_clamp(U32.div(vh, 36), 18, 36)

def tv_meta_px(+vh: U32) -> U32:
  U.u32_clamp(U32.div(vh, 48), 14, 26)

def layout_main_h(ls: LayoutSpec) -> U32:
  match ls:
    case LSpec{_, _, _, main, _, _, _, _, _, _}:
      rect_h(main)

def layout_spec_css_vars(ls: LayoutSpec) -> String:
  match ls:
    case LSpec{vw, +vh, hdr, main, ftr, left, right, canvas_px, btn_h, card_cols}:
      +sh = rect_h(main)
      J.obj([
        J.field_str("--bend-hdr-h", px_str(rect_h(hdr))),
        J.field_str("--bend-main-h", px_str(sh)),
        J.field_str("--bend-ftr-h", px_str(rect_h(ftr))),
        J.field_str("--bend-left-w", px_str(rect_w(left))),
        J.field_str("--bend-right-w", px_str(rect_w(right))),
        J.field_str("--bend-canvas-px", px_str(canvas_px)),
        J.field_str("--bend-btn-h", px_str(btn_h)),
        J.field_str("--bend-card-cols", U32.show(card_cols)),
        J.field_str("--bend-stage-w", px_str(tv_stage_w(vw))),
        J.field_str("--bend-stage-h", px_str(sh)),
        J.field_str("--bend-tv-title-px", px_str(tv_title_px(vh))),
        J.field_str("--bend-tv-prompt-px", px_str(tv_prompt_px(vh))),
        J.field_str("--bend-tv-answer-px", px_str(tv_answer_px(vh))),
        J.field_str("--bend-tv-body-px", px_str(tv_body_px(vh))),
        J.field_str("--bend-tv-meta-px", px_str(tv_meta_px(vh)))
      ])

def pick_layout(is_tv: Bool, vw: U32, vh: U32) -> LayoutSpec:
  match is_tv:
    case True{}: compute_tv_layout(vw, vh)
    case False{}: compute_phone_layout(vw, vh)

def layout_css_vars(is_tv: Bool, vw: U32, vh: U32) -> String:
  layout_spec_css_vars(pick_layout(is_tv, vw, vh))

# --- Adaptive Non-Overlapping TV Card Grid Solver ---
type GridSpec is Data:
  GSpec{
    cols: U32,
    rows: U32,
    cell_w: U32,
    cell_h: U32,
    gap: U32,
    font_px: U32
  }

def grid_cols_for_count(+n: U32) -> U32:
  U.pick_u32(U32.is_le(n, 1), 1,
  U.pick_u32(U32.is_eq(n, 2), 2,
  U.pick_u32(U32.is_eq(n, 3), 3,
  U.pick_u32(U32.is_eq(n, 4), 4,
  U.pick_u32(U32.is_le(n, 6), 3, 4)))))

def grid_cols_for_vp(+vw: U32, +n: U32) -> U32:
  narrow4 = Bool.and(U32.is_lt(vw, 1000), U32.is_eq(n, 4))
  U.pick_u32(narrow4, 2, grid_cols_for_count(n))

def compute_tv_grid(+vw: U32, +vh: U32, +item_count: U32) -> GridSpec:
  +n = U.u32_clamp(item_count, 1, 12)
  +sw = tv_stage_w(vw)
  +sh = layout_main_h(compute_tv_layout(vw, vh))
  avail_h = U.u32_sub_sat(sh, U.u32_clamp(U32.div(vh, 5), 110, 210))
  +gap = U.u32_clamp(U32.div(vw, 80), 12, 24)
  +cols = grid_cols_for_vp(vw, n)
  +rows = U32.div(U32.add(n, U.u32_sub_sat(cols, 1)), cols)
  total_gx = U32.mul(U.u32_sub_sat(cols, 1), gap)
  total_gy = U32.mul(U.u32_sub_sat(rows, 1), gap)
  +cell_w = U32.div(U.u32_sub_sat(sw, total_gx), cols)
  +cell_h = U32.div(U.u32_sub_sat(avail_h, total_gy), rows)
  +font_px = U.u32_clamp(U32.div(cell_h, 7), 18, 38)
  GSpec{cols, rows, cell_w, cell_h, gap, font_px}

def grid_spec_valid(+sw: U32, +sh: U32, +n: U32, gs: GridSpec) -> Bool:
  match gs:
    case GSpec{+cols, +rows, +cell_w, +cell_h, +gap, +font_px}:
      gx = U32.mul(U.u32_sub_sat(cols, 1), gap)
      gy = U32.mul(U.u32_sub_sat(rows, 1), gap)
      c_fit_x = u32_add_le(U32.mul(cols, cell_w), gx, sw)
      c_fit_y = u32_add_le(U32.mul(rows, cell_h), gy, sh)
      c_cap = U32.is_ge(U32.mul(cols, rows), n)
      c_w_pos = U32.is_gt(cell_w, 0)
      c_h_pos = U32.is_gt(cell_h, 0)
      c_font = U32.is_ge(font_px, 18)
      +c0 = {RectBox{0, 0, cell_w, cell_h} : Rect}
      +c_right = {RectBox{U32.add(cell_w, gap), 0, cell_w, cell_h} : Rect}
      +c_down = {RectBox{0, U32.add(cell_h, gap), cell_w, cell_h} : Rect}
      +c_diag = {RectBox{U32.add(cell_w, gap), U32.add(cell_h, gap), cell_w, cell_h} : Rect}
      c_dx = U.bool_or_lazy(U32.is_lt(cols, 2), _ => rect_disjoint(c0, c_right))
      c_dy = U.bool_or_lazy(U32.is_lt(rows, 2), _ => rect_disjoint(c0, c_down))
      c_dd = U.bool_or_lazy(U32.is_lt(cols, 2), _ => U.bool_or_lazy(U32.is_lt(rows, 2), _ => rect_disjoint(c0, c_diag)))
      bool_and_lazy(c_fit_x, _ =>
      bool_and_lazy(c_fit_y, _ =>
      bool_and_lazy(c_cap, _ =>
      bool_and_lazy(c_w_pos, _ =>
      bool_and_lazy(c_h_pos, _ =>
      bool_and_lazy(c_font, _ =>
      bool_and_lazy(c_dx, _ =>
      bool_and_lazy(c_dy, _ => c_dd))))))))

def tv_grid_valid(+vw: U32, +vh: U32, +item_count: U32) -> Bool:
  +n = U.u32_clamp(item_count, 1, 12)
  sw = tv_stage_w(vw)
  sh = layout_main_h(compute_tv_layout(vw, vh))
  grid_spec_valid(sw, sh, n, compute_tv_grid(vw, vh, n))

def tv_stage_fills_viewport(+vw: U32, +vh: U32) -> Bool:
  main_h = layout_main_h(compute_tv_layout(vw, vh))
  U32.is_ge(U32.mul(main_h, 100), U32.mul(vh, 78))

def tv_adaptive_text_ok(+vw: U32, +vh: U32) -> Bool:
  +t = tv_title_px(vh)
  +p = tv_prompt_px(vh)
  +a = tv_answer_px(vh)
  +b = tv_body_px(vh)
  +m = tv_meta_px(vh)
  +t1080 = tv_title_px(1080)
  +p1080 = tv_prompt_px(1080)
  +b1080 = tv_body_px(1080)
  +m1080 = tv_meta_px(1080)
  ok_order = bool_and_lazy(U32.is_ge(t, p), _ =>
             bool_and_lazy(U32.is_ge(a, p), _ =>
             bool_and_lazy(U32.is_ge(p, b), _ =>
             U32.is_ge(b, m))))
  ok_min = bool_and_lazy(U32.is_ge(b, 18), _ =>
           bool_and_lazy(U32.is_ge(p, 26), _ =>
           U32.is_gt(vw, 0)))
  ok_mono = bool_and_lazy(U32.is_le(tv_title_px(720), t1080), _ =>
            bool_and_lazy(U32.is_le(tv_prompt_px(720), p1080), _ =>
            bool_and_lazy(U32.is_le(tv_body_px(720), b1080), _ =>
            bool_and_lazy(U32.is_le(tv_meta_px(720), m1080), _ =>
            U32.is_ge(b1080, 24)))))
  bool_and_lazy(ok_order, _ => bool_and_lazy(ok_min, _ => ok_mono))

def tv_grid_layout_json(gs: GridSpec) -> String:
  match gs:
    case GSpec{cols, rows, cell_w, cell_h, gap, font_px}:
      J.obj([
        J.field_u32("cols", cols),
        J.field_u32("rows", rows),
        J.field_u32("cell_w", cell_w),
        J.field_u32("cell_h", cell_h),
        J.field_u32("gap", gap),
        J.field_u32("font_px", font_px)
      ])

def tv_grid_layout(vw: U32, vh: U32, item_count: U32) -> String:
  tv_grid_layout_json(compute_tv_grid(vw, vh, item_count))
