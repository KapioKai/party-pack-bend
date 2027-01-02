# src/ui_spiral.bend — Pure Bend 2 deterministic 18-slot clue spiral layout engine
import Base
import ./util.bend as U

def bool_and_lazy(b: Bool, rest: Unit -> Bool) -> Bool:
  match b:
    case True{}: rest(Unit{})
    case False{}: False{}

def clue_spiral_slot_count() -> U32:
  18

# Coordinates are permille (0..1000) relative to the stage viewport.
# Slot 0 is the Top-Center Hero Spotlight; rings 1..3 spiral around the center hub and descend downward.
def slot_x_pm(i: U32) -> U32:
  match i:
    case 0: 500
    case 1: 760
    case 2: 825
    case 3: 735
    case 4: 500
    case 5: 265
    case 6: 175
    case 7: 240
    case 8: 865
    case 9: 880
    case 10: 665
    case 11: 335
    case 12: 120
    case 13: 135
    case 14: 835
    case 15: 500
    case 16: 165
    case 17: 680
    case _: 500

def slot_y_pm(i: U32) -> U32:
  match i:
    case 0: 120
    case 1: 230
    case 2: 385
    case 3: 565
    case 4: 625
    case 5: 565
    case 6: 385
    case 7: 230
    case 8: 245
    case 9: 525
    case 10: 725
    case 11: 725
    case 12: 525
    case 13: 250
    case 14: 740
    case 15: 815
    case 16: 740
    case 17: 875
    case _: 130

def slot_rot_str(i: U32) -> String:
  match i:
    case 0: "0"
    case 1: "4"
    case 2: "6"
    case 3: "-4"
    case 4: "2"
    case 5: "4"
    case 6: "-6"
    case 7: "-4"
    case 8: "5"
    case 9: "-5"
    case 10: "3"
    case 11: "-3"
    case 12: "5"
    case 13: "-5"
    case 14: "-4"
    case 15: "0"
    case 16: "4"
    case 17: "-2"
    case _: "0"

def slot_scale(i: U32) -> U32:
  match i:
    case 0: 100
    case 1: 98
    case 2: 96
    case 3: 95
    case 4: 95
    case 5: 95
    case 6: 96
    case 7: 96
    case 8: 90
    case 9: 90
    case 10: 88
    case 11: 88
    case 12: 88
    case 13: 88
    case 14: 84
    case 15: 85
    case 16: 84
    case 17: 82
    case _: 100

def slot_ring(i: U32) -> U32:
  match i:
    case 0: 0
    case 1: 1
    case 2: 1
    case 3: 1
    case 4: 1
    case 5: 1
    case 6: 1
    case 7: 2
    case 8: 2
    case 9: 2
    case 10: 2
    case 11: 2
    case 12: 3
    case 13: 3
    case 14: 3
    case 15: 3
    case 16: 3
    case 17: 3
    case _: 0

def slot_in_bounds(+i: U32) -> Bool:
  +x = slot_x_pm(i)
  +y = slot_y_pm(i)
  +sc = slot_scale(i)
  +rg = slot_ring(i)
  x_ok = Bool.and(U32.is_ge(x, 105), U32.is_le(x, 895))
  y_ok = Bool.and(U32.is_ge(y, 100), U32.is_le(y, 900))
  sc_ok = Bool.and(U32.is_ge(sc, 82), U32.is_le(sc, 100))
  rg_ok = Bool.and(U32.is_ge(rg, 0), U32.is_le(rg, 3))
  Bool.and(Bool.and(x_ok, y_ok), Bool.and(sc_ok, rg_ok))

def slot_clears_hub(+i: U32) -> Bool:
  +x = slot_x_pm(i)
  +y = slot_y_pm(i)
  outside = Bool.or(
    Bool.or(U32.is_lt(x, 385), U32.is_gt(x, 615)),
    Bool.or(U32.is_lt(y, 305), U32.is_gt(y, 495))
  )
  Bool.or(U32.is_zero(i), outside)

def all_slots_valid_go(fuel: Nat, +i: U32) -> Bool:
  match fuel:
    case 0n: True{}
    case 1n+p:
      bool_and_lazy(slot_in_bounds(i), _ => all_slots_valid_go(p, U32.add(i, 1)))

def all_slots_valid() -> Bool:
  all_slots_valid_go(18n, 0)

def all_slots_clear_hub_go(fuel: Nat, +i: U32) -> Bool:
  match fuel:
    case 0n: True{}
    case 1n+p:
      bool_and_lazy(slot_clears_hub(i), _ => all_slots_clear_hub_go(p, U32.add(i, 1)))

def all_slots_clear_hub() -> Bool:
  all_slots_clear_hub_go(18n, 0)

def sum_y_range(fuel: Nat, +i: U32, +acc: U32) -> U32:
  match fuel:
    case 0n: acc
    case 1n+p:
      sum_y_range(p, U32.add(i, 1), U32.add(acc, slot_y_pm(i)))

def outer_descends_below_inner() -> Bool:
  U32.is_gt(sum_y_range(6n, 12, 0), sum_y_range(6n, 0, 0))

def slot_json(+i: U32) -> String:
  "{\"slot\":" ++ U32.show(i) ++
  ",\"x_pm\":" ++ U32.show(slot_x_pm(i)) ++
  ",\"y_pm\":" ++ U32.show(slot_y_pm(i)) ++
  ",\"rot\":" ++ slot_rot_str(i) ++
  ",\"scale\":" ++ U32.show(slot_scale(i)) ++
  ",\"ring\":" ++ U32.show(slot_ring(i)) ++ "}"

def clue_spiral_layout_go(fuel: Nat, +i: U32, acc: String) -> String:
  match fuel:
    case 0n: acc
    case 1n+p:
      +item = slot_json(i)
      next_acc = U.pick_str(U32.is_zero(i), item, acc ++ "," ++ item)
      clue_spiral_layout_go(p, U32.add(i, 1), next_acc)

def clue_spiral_layout(clue_count: U32, guess_count: U32) -> String:
  +total = U.u32_min(18, U32.add(U.u32_min(clue_count, 18), U.u32_min(guess_count, 18)))
  U.if_lazy(String, U32.is_zero(total),
    _ => "[]",
    _ => "[" ++ clue_spiral_layout_go(U32.to_nat(total), 0, "") ++ "]")
