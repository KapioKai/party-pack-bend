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

# --- Runtime Anti-Overlap Solver (pure, overflow-safe, provable) ---
type BoxItem is Data:
  BoxRec{id: U32, x: U32, y: U32, w: U32, h: U32, pinned: Bool}

def box_is_pinned(b: BoxItem) -> Bool:
  match b:
    case BoxRec{_, _, _, _, _, p}: p

def box_x(b: BoxItem) -> U32:
  match b:
    case BoxRec{_, x, _, _, _, _}: x

def box_y(b: BoxItem) -> U32:
  match b:
    case BoxRec{_, _, y, _, _, _}: y

def box_id(b: BoxItem) -> U32:
  match b:
    case BoxRec{id, _, _, _, _, _}: id

def box_inside_vp(b: BoxItem, vw: U32, vh: U32) -> Bool:
  match b:
    case BoxRec{_, x, y, w, h, _}:
      rect_inside_go(0, 0, vw, vh, x, y, w, h)

def clamp_box_to_vp(b: BoxItem, +vw: U32, +vh: U32) -> BoxItem:
  match b:
    case BoxRec{id, x, y, +w, +h, p}:
      +max_x = U.u32_sub_sat(vw, w)
      +max_y = U.u32_sub_sat(vh, h)
      nx = U.u32_min(x, max_x)
      ny = U.u32_min(y, max_y)
      BoxRec{id, nx, ny, w, h, p}

def boxes_disjoint_gap(a: BoxItem, b: BoxItem, +gap: U32) -> Bool:
  match a b:
    case BoxRec{_, +ax, +ay, +aw, +ah, _} BoxRec{_, +bx, +by, +bw, +bh, _}:
      a_empty = U.bool_or_lazy(U32.is_zero(aw), _ => U32.is_zero(ah))
      b_empty = U.bool_or_lazy(U32.is_zero(bw), _ => U32.is_zero(bh))
      any_empty = U.bool_or_lazy(a_empty, _ => b_empty)
      # Overflow-safe check: ax + aw + gap <= bx
      sep_left = bool_and_lazy(u32_add_le(ax, aw, bx), _ => u32_add_le(U32.add(ax, aw), gap, bx))
      sep_right = bool_and_lazy(u32_add_le(bx, bw, ax), _ => u32_add_le(U32.add(bx, bw), gap, ax))
      sep_above = bool_and_lazy(u32_add_le(ay, ah, by), _ => u32_add_le(U32.add(ay, ah), gap, by))
      sep_below = bool_and_lazy(u32_add_le(by, bh, ay), _ => u32_add_le(U32.add(by, bh), gap, ay))
      U.bool_or_lazy(any_empty, _ =>
        U.bool_or_lazy(sep_left, _ =>
          U.bool_or_lazy(sep_right, _ =>
            U.bool_or_lazy(sep_above, _ => sep_below))))

def pick_sep_h_coord(+ax: U32, +aw: U32, +bx: U32, +bw: U32, +vw: U32, +gap: U32) -> U32:
  +can_right = bool_and_lazy(u32_add_le(ax, aw, vw), _ =>
    bool_and_lazy(u32_add_le(U32.add(ax, aw), gap, vw), _ =>
      u32_add_le(U32.add(U32.add(ax, aw), gap), bw, vw)))
  +rx = U32.add(U32.add(ax, aw), gap)
  +need_l = U32.add(bw, gap)
  +can_left = bool_and_lazy(u32_add_le(bw, gap, ax), _ => U32.is_ge(ax, need_l))
  +lx = U.u32_sub_sat(ax, need_l)
  +ac2 = U32.add(U32.mul(ax, 2), aw)
  +bc2 = U32.add(U32.mul(bx, 2), bw)
  +prefer_left = U32.is_lt(bc2, ac2)
  U.if_lazy(U32, bool_and_lazy(can_left, _ => can_right),
    _ => U.pick_u32(prefer_left, lx, rx),
    _ => U.if_lazy(U32, can_right,
      _ => rx,
      _ => U.if_lazy(U32, can_left,
        _ => lx,
        _ => U.u32_min(bx, U.u32_sub_sat(vw, bw)))))

def separate_pair_h(a: BoxItem, b: BoxItem, +vw: U32, +vh: U32, +gap: U32) -> BoxItem:
  match a b:
    case BoxRec{+aid, +ax, +ay, +aw, +ah, +ap} BoxRec{+bid, +bx, +by, +bw, +bh, +bp}:
      skip = U.bool_or_lazy(bp, _ => boxes_disjoint_gap(BoxRec{aid, ax, ay, aw, ah, ap}, BoxRec{bid, bx, by, bw, bh, bp}, gap))
      U.if_lazy(BoxItem, skip,
        _ => BoxRec{bid, bx, by, bw, bh, bp},
        _ =>
          nx = pick_sep_h_coord(ax, aw, bx, bw, vw, gap)
          clamp_box_to_vp(BoxRec{bid, nx, by, bw, bh, bp}, vw, vh))

def pick_sep_v_coord(+ay: U32, +ah: U32, +by: U32, +bh: U32, +vh: U32, +gap: U32) -> U32:
  +can_down = bool_and_lazy(u32_add_le(ay, ah, vh), _ =>
    bool_and_lazy(u32_add_le(U32.add(ay, ah), gap, vh), _ =>
      u32_add_le(U32.add(U32.add(ay, ah), gap), bh, vh)))
  +dy = U32.add(U32.add(ay, ah), gap)
  +need_u = U32.add(bh, gap)
  +can_up = bool_and_lazy(u32_add_le(bh, gap, ay), _ => U32.is_ge(ay, need_u))
  +uy = U.u32_sub_sat(ay, need_u)
  +ac2 = U32.add(U32.mul(ay, 2), ah)
  +bc2 = U32.add(U32.mul(by, 2), bh)
  +prefer_up = U32.is_le(bc2, ac2)
  U.if_lazy(U32, bool_and_lazy(can_up, _ => can_down),
    _ => U.pick_u32(prefer_up, uy, dy),
    _ => U.if_lazy(U32, can_up,
      _ => uy,
      _ => U.if_lazy(U32, can_down,
        _ => dy,
        _ => U.u32_min(by, U.u32_sub_sat(vh, bh)))))

def separate_pair_v(a: BoxItem, b: BoxItem, +vw: U32, +vh: U32, +gap: U32) -> BoxItem:
  match a b:
    case BoxRec{+aid, +ax, +ay, +aw, +ah, +ap} BoxRec{+bid, +bx, +by, +bw, +bh, +bp}:
      skip = U.bool_or_lazy(bp, _ => boxes_disjoint_gap(BoxRec{aid, ax, ay, aw, ah, ap}, BoxRec{bid, bx, by, bw, bh, bp}, gap))
      U.if_lazy(BoxItem, skip,
        _ => BoxRec{bid, bx, by, bw, bh, bp},
        _ =>
          ny = pick_sep_v_coord(ay, ah, by, bh, vh, gap)
          clamp_box_to_vp(BoxRec{bid, bx, ny, bw, bh, bp}, vw, vh))

def pen_depth(+ap: U32, +asize: U32, +bp: U32, +bsize: U32, +gap: U32) -> U32:
  +p_right = U.u32_sub_sat(U32.add(U32.add(ap, asize), gap), bp)
  +p_left = U.u32_sub_sat(U32.add(U32.add(bp, bsize), gap), ap)
  U.u32_min(p_right, p_left)

def try_2d_fallback(+a: BoxItem, +b: BoxItem, +first: BoxItem, +vw: U32, +vh: U32, +gap: U32, +try_h_first: Bool) -> BoxItem:
  U.if_lazy(BoxItem, boxes_disjoint_gap(a, first, gap),
    _ => first,
    _ =>
      +second = U.if_lazy(BoxItem, try_h_first,
        _ => separate_pair_v(a, b, vw, vh, gap),
        _ => separate_pair_h(a, b, vw, vh, gap))
      U.if_lazy(BoxItem, boxes_disjoint_gap(a, second, gap),
        _ => second,
        _ => first))

def separate_pair_2d(a: BoxItem, b: BoxItem, +vw: U32, +vh: U32, +gap: U32) -> BoxItem:
  match a b:
    case BoxRec{+aid, +ax, +ay, +aw, +ah, +ap} BoxRec{+bid, +bx, +by, +bw, +bh, +bp}:
      +aa = {BoxRec{aid, ax, ay, aw, ah, ap} : BoxItem}
      +bb = {BoxRec{bid, bx, by, bw, bh, bp} : BoxItem}
      skip = U.bool_or_lazy(bp, _ => boxes_disjoint_gap(aa, bb, gap))
      U.if_lazy(BoxItem, skip,
        _ => bb,
        _ =>
          +ox = pen_depth(ax, aw, bx, bw, gap)
          +oy = pen_depth(ay, ah, by, bh, gap)
          +try_h = U32.is_le(ox, oy)
          +first = U.if_lazy(BoxItem, try_h,
            _ => separate_pair_h(aa, bb, vw, vh, gap),
            _ => separate_pair_v(aa, bb, vw, vh, gap))
          try_2d_fallback(aa, bb, first, vw, vh, gap, try_h))

def separate_pair_mode(+a: BoxItem, +b: BoxItem, +vw: U32, +vh: U32, +gap: U32, +mode: U32) -> BoxItem:
  U.if_lazy(BoxItem, U32.is_eq(mode, 1),
    _ => separate_pair_h(a, b, vw, vh, gap),
    _ => U.if_lazy(BoxItem, U32.is_eq(mode, 2),
      _ => separate_pair_v(a, b, vw, vh, gap),
      _ => separate_pair_2d(a, b, vw, vh, gap)))

def rev_boxes_go(xs: List<&2, BoxItem>, acc: List<&2, BoxItem>) -> List<&2, BoxItem>:
  match xs:
    case Nil{}: acc
    case Con{h, t}: rev_boxes_go(t, Con{h, acc})

def rev_boxes(xs: List<&2, BoxItem>) -> List<&2, BoxItem>:
  rev_boxes_go(xs, Nil{})

def clamp_all_boxes(xs: List<&2, BoxItem>, +vw: U32, +vh: U32) -> List<&2, BoxItem>:
  match xs:
    case Nil{}: Nil{}
    case Con{+h, t}:
      nb = U.if_lazy(BoxItem, box_is_pinned(h), _ => h, _ => clamp_box_to_vp(h, vw, vh))
      Con{nb, clamp_all_boxes(t, vw, vh)}

def resolve_against_prefix(prefix: List<&2, BoxItem>, b: BoxItem, +vw: U32, +vh: U32, +gap: U32, +mode: U32) -> BoxItem:
  match prefix:
    case Nil{}: b
    case Con{a, t}:
      resolve_against_prefix(t, separate_pair_mode(a, b, vw, vh, gap, mode), vw, vh, gap, mode)

def resolve_pass(rem: List<&2, BoxItem>, +placed: List<&2, BoxItem>, +vw: U32, +vh: U32, +gap: U32, +mode: U32) -> List<&2, BoxItem>:
  match rem:
    case Nil{}: rev_boxes(placed)
    case Con{+b, t}:
      +nb = U.if_lazy(BoxItem, box_is_pinned(b), _ => b, _ => resolve_against_prefix(placed, clamp_box_to_vp(b, vw, vh), vw, vh, gap, mode))
      resolve_pass(t, Con{nb, placed}, vw, vh, gap, mode)

def resolve_passes(fuel: Nat, boxes: List<&2, BoxItem>, +vw: U32, +vh: U32, +gap: U32, +mode: U32) -> List<&2, BoxItem>:
  match fuel:
    case 0n: boxes
    case 1n+p:
      resolve_passes(p, resolve_pass(boxes, Nil{}, vw, vh, gap, mode), vw, vh, gap, mode)

def resolve_box_list(boxes: List<&2, BoxItem>, +vw: U32, +vh: U32, +gap: U32, +mode: U32) -> List<&2, BoxItem>:
  resolve_passes(4n, clamp_all_boxes(boxes, vw, vh), vw, vh, gap, mode)

def count_overlaps_against(+a: BoxItem, rest: List<&2, BoxItem>, +gap: U32, +acc: U32) -> U32:
  match rest:
    case Nil{}: acc
    case Con{+b, t}:
      both_pinned = bool_and_lazy(box_is_pinned(a), _ => box_is_pinned(b))
      ov = bool_and_lazy(Bool.not(both_pinned), _ => Bool.not(boxes_disjoint_gap(a, b, gap)))
      count_overlaps_against(a, t, gap, U.pick_u32(ov, U32.add(acc, 1), acc))

def count_box_overlaps_go(boxes: List<&2, BoxItem>, +gap: U32, +acc: U32) -> U32:
  match boxes:
    case Nil{}: acc
    case Con{+h, +t}:
      +nacc = count_overlaps_against(h, t, gap, acc)
      count_box_overlaps_go(t, gap, nacc)

def count_box_overlaps(boxes: List<&2, BoxItem>, gap: U32) -> U32:
  count_box_overlaps_go(boxes, gap, 0)

def signed_diff_str(+orig: U32, +cur: U32) -> String:
  U.if_lazy(String, U32.is_ge(cur, orig),
    _ => U32.show(U32.sub(cur, orig)),
    _ => "-" ++ U32.show(U32.sub(orig, cur)))

def build_shifts_go(origs: List<&2, BoxItem>, news: List<&2, BoxItem>, +acc: List<&2, String>) -> List<&2, String>:
  match origs news:
    case Nil{} _: acc
    case _ Nil{}: acc
    case Con{+o, ot} Con{+n, nt}:
      +ox = box_x(o)
      +oy = box_y(o)
      +nx = box_x(n)
      +ny = box_y(n)
      +changed = U.bool_or_lazy(Bool.not(U32.is_eq(ox, nx)), _ => Bool.not(U32.is_eq(oy, ny)))
      +nacc = U.if_lazy(List<&2, String>, changed,
        _ =>
          item = J.obj([
            J.field_u32("id", box_id(n)),
            J.field("dx", signed_diff_str(ox, nx)),
            J.field("dy", signed_diff_str(oy, ny))
          ])
          Con{item, acc},
        _ => acc)
      build_shifts_go(ot, nt, nacc)

def parse_box_list(items: List<&2, J.JVal>) -> List<&2, BoxItem>:
  match items:
    case Nil{}: Nil{}
    case Con{+jv, t}:
      b = {BoxRec{
        J.get_u32(jv, "id", 0),
        J.get_u32(jv, "x", 0),
        J.get_u32(jv, "y", 0),
        J.get_u32(jv, "w", 0),
        J.get_u32(jv, "h", 0),
        J.get_bool(jv, "pinned", False{})
      } : BoxItem}
      Con{b, parse_box_list(t)}

def rev_strs_go(xs: List<&2, String>, acc: List<&2, String>) -> List<&2, String>:
  match xs:
    case Nil{}: acc
    case Con{h, t}: rev_strs_go(t, Con{h, acc})

def resolve_overlaps_json(raw: String) -> String:
  +root = J.parse(raw)
  +vw = U.u32_max(J.get_u32(root, "vw", 1280), 1)
  +vh = U.u32_max(J.get_u32(root, "vh", 720), 1)
  +gap = U.u32_clamp(J.get_u32(root, "gap", 6), 0, 64)
  +mode = J.get_u32(root, "mode", 0)
  +origs = parse_box_list(J.get_arr(root, "rects"))
  +resolved = resolve_box_list(origs, vw, vh, gap, mode)
  +shifts_rev = build_shifts_go(origs, resolved, Nil{})
  +shifts = rev_strs_go(shifts_rev, Nil{})
  +moved = U.list_len_u32(String, shifts)
  +remaining = count_box_overlaps(resolved, gap)
  J.obj([
    J.field_u32("moved", moved),
    J.field_u32("remaining", remaining),
    J.field("shifts", J.arr(shifts))
  ])
