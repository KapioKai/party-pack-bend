# src/ui_scene3d.bend — Pure Bend 2 3D Three.js stage & non-overlapping pedestal solver
import Base
import ./json.bend as J
import ./util.bend as U

# Coordinates x_cm, z_cm are shifted by +1000 so origin (0, 0) in meters is (1000, 1000) in U32 cm.
type Pedestal is Data:
  PedRec{
    idx: U32,
    x_cm: U32,
    z_cm: U32,
    h_cm: U32,
    radius_cm: U32,
    color: String,
    name: String,
    score: U32,
    submitted: Bool
  }

type Palette is Data:
  Pal{bg: String, primary: String, accent: String}

type Pos2 is Data:
  P2{x_cm: U32, z_cm: U32}

def bool_and_lazy(b: Bool, rest: Unit -> Bool) -> Bool:
  match b:
    case True{}: rest(Unit{})
    case False{}: False{}

def pedestal_pair_disjoint(a: Pedestal, b: Pedestal) -> Bool:
  match a b:
    case PedRec{_, ax, az, _, ar, _, _, _, _} PedRec{_, bx, bz, _, br, _, _, _, _}:
      +dx = U.u32_abs_diff(ax, bx)
      +dz = U.u32_abs_diff(az, bz)
      +min_d = U32.add(ar, br)
      dist2 = U32.add(U32.mul(dx, dx), U32.mul(dz, dz))
      min2 = U32.mul(min_d, min_d)
      U32.is_ge(dist2, min2)

def pedestal_disjoint_all(+p: Pedestal, ps: List<&2, Pedestal>) -> Bool:
  match ps:
    case Nil{}:
      True{}
    case Con{h, t}:
      bool_and_lazy(pedestal_pair_disjoint(p, h), _ => pedestal_disjoint_all(p, t))

def pedestals_disjoint(ps: List<&2, Pedestal>) -> Bool:
  match ps:
    case Nil{}:
      True{}
    case Con{+h, +t}:
      bool_and_lazy(pedestal_disjoint_all(h, t), _ => pedestals_disjoint(t))

# 8-seat curved amphitheater arc facing camera at +Z.
# Every adjacent pair is >= 140 cm apart (radius = 55 cm -> min distance = 110 cm).
def arc_slot(+slot: U32) -> Pos2:
  match slot:
    case 0: P2{510, 920}
    case 1: P2{645, 845}
    case 2: P2{785, 785}
    case 3: P2{930, 755}
    case 4: P2{1070, 755}
    case 5: P2{1215, 785}
    case 6: P2{1355, 845}
    case _: P2{1490, 920}

def default_color_go(+m: U32) -> String:
  match m:
    case 0: "#ff5e7e"
    case 1: "#00d9c0"
    case 2: "#ffbe0b"
    case 3: "#7c6cff"
    case 4: "#4be88d"
    case 5: "#ff8a4c"
    case 6: "#38bdf8"
    case _: "#f472b6"

def default_color(+idx: U32) -> String:
  default_color_go(U32.mod(idx, 8))

def shift_pos_x(p: Pos2, +x_shift: U32) -> Pos2:
  match p:
    case P2{x, z}:
      P2{U32.add(x, x_shift), z}

def slot_for_index(+idx: U32, +count: U32) -> Pos2:
  +clamped = U.u32_min(count, 8)
  +start = U32.div(U.u32_sub_sat(8, clamped), 2)
  +is_odd = U32.is_eq(U32.mod(clamped, 2), 1)
  +x_shift = U.pick_u32(is_odd, 70, 0)
  shift_pos_x(arc_slot(U32.add(start, idx)), x_shift)

def pedestal_at_pos(pos: Pos2, idx: U32, h_cm: U32, color: String, name: String, score: U32, submitted: Bool) -> Pedestal:
  match pos:
    case P2{x, z}:
      PedRec{idx, x, z, h_cm, 55, color, name, score, submitted}

def pedestals_for_count_go(fuel: Nat, +idx: U32, +total: U32) -> List<&2, Pedestal>:
  match fuel:
    case 0n:
      Nil{}
    case 1n+p:
      +i = idx
      +n = total
      head = pedestal_at_pos(slot_for_index(i, n), i, 80, default_color(i), "P" ++ U32.show(U32.add(i, 1)), 0, False{})
      Con{head, pedestals_for_count_go(p, U32.add(i, 1), n)}

def pedestals_for_count(+n: U32) -> List<&2, Pedestal>:
  +clamped = U.u32_min(n, 8)
  pedestals_for_count_go(U32.to_nat(clamped), 0, clamped)

# Integer-only cm -> decimal meters string formatter (e.g. 720 -> "-2.80", 1140 -> "1.40")
def fmt_two_digits(+n: U32) -> String:
  U.pick_str(U32.is_lt(n, 10), "0" ++ U32.show(n), U32.show(n))

def fmt_pos_cm(+cm: U32) -> String:
  whole = U32.div(cm, 100)
  frac = U32.mod(cm, 100)
  U32.show(whole) ++ "." ++ fmt_two_digits(frac)

def fmt_shifted_cm(+cm: U32) -> String:
  U.pick_str(
    U32.is_ge(cm, 1000),
    fmt_pos_cm(U32.sub(cm, 1000)),
    "-" ++ fmt_pos_cm(U32.sub(1000, cm))
  )

def palette_for_game(+gid: String) -> Palette:
  p12 = U.pick_a(Palette, String.eq(gid, "maraton"), Pal{"#0b3d2e", "#fbbf24", "#e11d48"}, Pal{"#11100f", "#d4ff3f", "#f04e23"})
  p11 = U.pick_a(Palette, String.eq(gid, "dream_deck"), Pal{"#141222", "#f7b731", "#ff6b6b"}, p12)
  p10 = U.pick_a(Palette, String.eq(gid, "chores_from_hell"), Pal{"#1a110e", "#f04e23", "#f7b731"}, p11)
  p9 = U.pick_a(Palette, String.eq(gid, "sort_sprint"), Pal{"#101512", "#24d17e", "#d4ff3f"}, p10)
  p8 = U.pick_a(Palette, String.eq(gid, "housemate_chaos"), Pal{"#181210", "#f04e23", "#f6f1e7"}, p9)
  p7 = U.pick_a(Palette, String.eq(gid, "flea_market"), Pal{"#17130e", "#f7b731", "#f04e23"}, p8)
  p6 = U.pick_a(Palette, String.eq(gid, "clue_babble"), Pal{"#101613", "#24d17e", "#f6f1e7"}, p7)
  p5 = U.pick_a(Palette, String.eq(gid, "slide_sabotage"), Pal{"#18130f", "#f04e23", "#f7b731"}, p6)
  p4 = U.pick_a(Palette, String.eq(gid, "vibe_scale"), Pal{"#111411", "#d4ff3f", "#24d17e"}, p5)
  p3 = U.pick_a(Palette, String.eq(gid, "doodle_duel"), Pal{"#141210", "#f6f1e7", "#f04e23"}, p4)
  p2 = U.pick_a(Palette, String.eq(gid, "bluffalo"), Pal{"#15130f", "#f7b731", "#d4ff3f"}, p3)
  U.pick_a(Palette, String.eq(gid, "quip_clash"), Pal{"#14110f", "#d4ff3f", "#f7b731"}, p2)

def is_confetti_phase(+phase: String) -> Bool:
  U.bool_or_lazy(String.eq(phase, "reveal"), _ =>
    U.bool_or_lazy(String.eq(phase, "boomerang"), _ => String.eq(phase, "gameover")))

def is_podium_phase(+phase: String) -> Bool:
  U.bool_or_lazy(String.eq(phase, "scoreboard"), _ => String.eq(phase, "gameover"))

def max_score_go(players: List<&2, J.JVal>, +acc: U32) -> U32:
  match players:
    case Nil{}:
      acc
    case Con{p, t}:
      sc = J.get_u32(p, "score", 0)
      max_score_go(t, U.u32_max(acc, sc))

def pedestal_height_cm(is_podium: Bool, +score: U32, +max_sc: U32, submitted: Bool) -> U32:
  match is_podium:
    case True{}:
      clamped_sc = U.u32_min(score, 1000000)
      denom = U.u32_max(max_sc, 1)
      U32.add(60, U32.div(U32.mul(clamped_sc, 180), denom))
    case False{}:
      U.pick_u32(submitted, 105, 75)

def ped_to_json(ped: Pedestal, avatar: String) -> String:
  match ped:
    case PedRec{pi, px, pz, ph, pr, pcol, pnm, psc, psub}:
      J.obj([
        J.field_u32("idx", pi),
        J.field_str("x", fmt_shifted_cm(px)),
        J.field_str("z", fmt_shifted_cm(pz)),
        J.field_str("h", fmt_pos_cm(ph)),
        J.field_str("radius", fmt_pos_cm(pr)),
        J.field_str("color", pcol),
        J.field_str("name", pnm),
        J.field_str("avatar", avatar),
        J.field_u32("score", psc),
        J.field_bool("submitted", psub)
      ])

def build_player_ped_json(+idx: U32, +total: U32, +is_podium: Bool, +max_sc: U32, +pj: J.JVal) -> String:
  +name = J.get_str(pj, "name", "Player")
  +avatar = J.get_str(pj, "avatar", "star")
  +color = J.get_str(pj, "color", default_color(idx))
  +score = J.get_u32(pj, "score", 0)
  +submitted = J.get_bool(pj, "submitted", False{})
  +h_cm = pedestal_height_cm(is_podium, score, max_sc, submitted)
  pos = slot_for_index(idx, total)
  ped_to_json(pedestal_at_pos(pos, idx, h_cm, color, name, score, submitted), avatar)

def players_to_peds_json(players: List<&2, J.JVal>, +idx: U32, +total: U32, +is_podium: Bool, +max_sc: U32) -> List<&2, String>:
  match players:
    case Nil{}:
      Nil{}
    case Con{h, t}:
      is_over = U32.is_ge(idx, 8)
      U.if_lazy(List<&2, String>, is_over,
        _ => Nil{},
        _ => Con{
          build_player_ped_json(idx, total, is_podium, max_sc, h),
          players_to_peds_json(t, U32.add(idx, 1), total, is_podium, max_sc)
        })

def camera_z_cm(+vw: U32, +vh: U32, +phase: String) -> U32:
  # Camera stands on +Z looking at origin (1000 shifted).
  base_z = U.pick_u32(U32.is_lt(vw, vh), 1920, 1740)
  zoom = U.pick_u32(is_confetti_phase(phase), 120, U.pick_u32(is_podium_phase(phase), 80, 0))
  U.u32_sub_sat(base_z, zoom)

def camera_y_cm(+phase: String) -> U32:
  U.pick_u32(is_podium_phase(phase), 1440, U.pick_u32(is_confetti_phase(phase), 1360, 1390))

def spotlight_intensity(+phase: String, +timer_ms: U32, +timer_total_ms: U32) -> String:
  +urgent = bool_and_lazy(U32.is_gt(timer_total_ms, 0), _ => bool_and_lazy(U32.is_gt(timer_ms, 0), _ => U32.is_le(timer_ms, 5000)))
  U.pick_str(is_confetti_phase(phase), "1.80",
    U.pick_str(is_podium_phase(phase), "1.55",
      U.pick_str(urgent, "1.65", "1.15")))

def scene3d_from_pal(+gid: String, +phase: String, +round: U32, +timer_ms: U32, +timer_total_ms: U32, +players: List<&2, J.JVal>, +vw: U32, +vh: U32, pal: Palette) -> String:
  match pal:
    case Pal{bg, primary, accent}:
      +total = U.u32_min(U.list_len_u32(J.JVal, players), 8)
      +confetti = is_confetti_phase(phase)
      +podium = is_podium_phase(phase)
      +max_sc = max_score_go(players, 1)
      +ped_json = J.arr(players_to_peds_json(players, 0, total, podium, max_sc))
      +cam = J.obj([
        J.field_str("x", "0.00"),
        J.field_str("y", fmt_shifted_cm(camera_y_cm(phase))),
        J.field_str("z", fmt_shifted_cm(camera_z_cm(vw, vh, phase)))
      ])
      J.obj([
        J.field_str("game_id", gid),
        J.field_str("phase", phase),
        J.field_u32("round", round),
        J.field_u32("timer_ms", timer_ms),
        J.field_u32("timer_total_ms", timer_total_ms),
        J.field_str("bg", bg),
        J.field_str("primary", primary),
        J.field_str("accent", accent),
        J.field("camera", cam),
        J.field_str("spotlight", spotlight_intensity(phase, timer_ms, timer_total_ms)),
        J.field_bool("confetti", confetti),
        J.field_bool("is_podium", podium),
        J.field("pedestals", ped_json)
      ])

def scene3d_json(state_json: String, vw: U32, vh: U32) -> String:
  +root = J.parse(state_json)
  +gid = J.get_str(root, "game_id", "lobby")
  +phase = J.get_str(root, "phase", "lobby")
  +round = J.get_u32(root, "round", 0)
  +timer_ms = J.get_u32(root, "timer_ms", 0)
  +timer_total_ms = J.get_u32(root, "timer_total_ms", 0)
  +players = J.get_arr(root, "players")
  scene3d_from_pal(gid, phase, round, timer_ms, timer_total_ms, players, vw, vh, palette_for_game(gid))
