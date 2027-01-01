# src/ui_canvas.bend — Pure 2-layer Champ'd Up-style drawing studio rules & validators
import Base
import ./json.bend as J
import ./util.bend as U

def canvas_max_bytes() -> U32: 10000
def canvas_color_count() -> U32: 10
def canvas_logical_size() -> U32: 320

# Layer 0 = Fill (wide under-layer marker), Layer 1 = Contour (crisp top-layer pen)
def canvas_fill_width(size_idx: U32) -> U32:
  match size_idx:
    case 0: 16
    case 1: 26
    case _: 40

def canvas_contour_width(size_idx: U32) -> U32:
  match size_idx:
    case 0: 3
    case 1: 7
    case _: 13

def canvas_brush_width(is_contour: Bool, size_idx: U32) -> U32:
  match is_contour:
    case True{}: canvas_contour_width(size_idx)
    case False{}: canvas_fill_width(size_idx)

def canvas_v2_within_limit(s: String) -> Bool:
  U32.is_le(U.utf8_byte_len(s), canvas_max_bytes())

def canvas_validate_v2_json(+s: String) -> Bool:
  U.if_lazy(Bool, U.bool_not(canvas_v2_within_limit(s)),
    _ => False{},
    _ =>
      +j = J.parse(s)
      +has_wh = Bool.and(J.has(j, "w"), J.has(j, "h"))
      +has_layers = Bool.or(J.has(j, "s"), J.has(j, "bg"))
      Bool.and(J.is_ok(j), Bool.and(has_wh, has_layers)))
