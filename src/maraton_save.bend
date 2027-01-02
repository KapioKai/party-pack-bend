# src/maraton_save.bend — Maratón autosave persistence & TV lobby normalization helpers
import Base
import ./types.bend as T
import ./json.bend as J
import ./util.bend as U
import ./http.bend as H

# --- Pure constants & normalizers (exported for LAWS.bend) ---
def max_saves() -> U32: 5

def saves_file_path() -> String: "data/maraton_autosave.json"

def normalize_hub_view(+s: String) -> String:
  +ls = String.to_lower(String.trim(s))
  U.pick_str(String.eq(ls, "wii"), "wii", "shelf")

def vote_hub_view_for_open(open: Bool) -> String:
  U.pick_str(open, "wii", "shelf")

def normalize_drawer_mode(+s: String) -> String:
  +ls = String.to_lower(String.trim(s))
  U.if_lazy(String, String.eq(ls, "open"),
    _ => "open",
    _ => U.pick_str(String.eq(ls, "closed"), "closed", "auto"))

def clamp_save_goal(+g: U32) -> U32:
  U.if_lazy(U32, U32.is_eq(g, 10),
    _ => 10,
    _ => U.if_lazy(U32, U32.is_eq(g, 21),
      _ => 21,
      _ => 42))

# --- Field accessors ---
def save_id_of(s: T.MaratonSave) -> String:
  match s: case T.MSave{id, _, _, _, _, _, _, _}: id

def save_room_of(s: T.MaratonSave) -> String:
  match s: case T.MSave{_, rc, _, _, _, _, _, _}: rc

# --- List operations ---
def save_matches_room(s: T.MaratonSave, +rc: String) -> Bool:
  match s:
    case T.MSave{_, src, _, _, _, _, _, _}:
      String.eq(String.to_upper(src), String.to_upper(rc))

def save_matches_key(s: T.MaratonSave, +key: String) -> Bool:
  match s:
    case T.MSave{sid, src, _, _, _, _, _, _}:
      +uk = String.to_upper(key)
      Bool.or(String.eq(sid, key), String.eq(String.to_upper(src), uk))

def remove_by_room(saves: List<&2, T.MaratonSave>, +rc: String) -> List<&2, T.MaratonSave>:
  match saves:
    case Nil{}: Nil{}
    case Con{+h, +t}:
      U.if_lazy(List<&2, T.MaratonSave>, save_matches_room(h, rc),
        _ => remove_by_room(t, rc),
        _ => Con{h, remove_by_room(t, rc)})

def remove_by_key(saves: List<&2, T.MaratonSave>, +key: String) -> List<&2, T.MaratonSave>:
  match saves:
    case Nil{}: Nil{}
    case Con{+h, +t}:
      U.if_lazy(List<&2, T.MaratonSave>, save_matches_key(h, key),
        _ => remove_by_key(t, key),
        _ => Con{h, remove_by_key(t, key)})

def tail_saves(saves: List<&2, T.MaratonSave>) -> List<&2, T.MaratonSave>:
  match saves:
    case Nil{}: Nil{}
    case Con{_, t}: t

def head_save(saves: List<&2, T.MaratonSave>) -> Maybe<&2, T.MaratonSave>:
  match saves:
    case Nil{}: None{}
    case Con{h, _}: Some{h}

def find_save_go(saves: List<&2, T.MaratonSave>, +key: String) -> Maybe<&2, T.MaratonSave>:
  match saves:
    case Nil{}: None{}
    case Con{+h, +t}:
      U.if_lazy(Maybe<&2, T.MaratonSave>, save_matches_key(h, key),
        _ => Some{h},
        _ => find_save_go(t, key))

def upsert_save(saves: List<&2, T.MaratonSave>, +new_s: T.MaratonSave) -> List<&2, T.MaratonSave>:
  +rest = remove_by_room(saves, save_room_of(new_s))
  Con{new_s, U.list_take_u32(T.MaratonSave, rest, U.u32_sub_sat(max_saves(), 1))}

def delete_save(+saves: List<&2, T.MaratonSave>, +id_or_code: String) -> List<&2, T.MaratonSave>:
  +k = String.trim(id_or_code)
  U.if_lazy(List<&2, T.MaratonSave>, String.eq(k, "*"),
    _ => Nil{},
    _ => U.if_lazy(List<&2, T.MaratonSave>, String.is_empty(k),
      _ => tail_saves(saves),
      _ => remove_by_key(saves, k)))

def find_save(+saves: List<&2, T.MaratonSave>, +id_or_code: String) -> Maybe<&2, T.MaratonSave>:
  +k = String.trim(id_or_code)
  U.if_lazy(Maybe<&2, T.MaratonSave>, String.is_empty(k),
    _ => head_save(saves),
    _ => find_save_go(saves, k))

def saves_equal_summary(a: List<&2, T.MaratonSave>, b: List<&2, T.MaratonSave>) -> Bool:
  match a b:
    case Nil{} Nil{}: True{}
    case Con{T.MSave{i1, r1, g1, t1, ig1, _, _, _}, _} Con{T.MSave{i2, r2, g2, t2, ig2, _, _, _}, _}:
      Bool.and(
        Bool.and(String.eq(i1, i2), String.eq(r1, r2)),
        Bool.and(U32.is_eq(g1, g2), Bool.and(U32.is_eq(t1, t2), U32.is_eq(ig1, ig2)))
      )
    case _ _: False{}

# --- JSON serialization ---
def save_player_json(p: T.MaratonSavePlayer) -> String:
  match p:
    case T.MSPlayer{nm, av, col, sc}:
      J.obj([
        J.field_str("name", nm),
        J.field_str("avatar", av),
        J.field_str("color", col),
        J.field_u32("score", sc)
      ])

def save_players_json_go(ps: List<&2, T.MaratonSavePlayer>) -> List<&2, String>:
  match ps:
    case Nil{}: Nil{}
    case Con{h, t}: Con{save_player_json(h), save_players_json_go(t)}

def find_leader_go(ps: List<&2, T.MaratonSavePlayer>, +best_nm: String, +best_km: U32) -> String & U32:
  match ps:
    case Nil{}: (best_nm, best_km)
    case Con{T.MSPlayer{nm, _, _, +sc}, +t}:
      U.if_lazy(String & U32, U32.is_gt(sc, best_km),
        _ => find_leader_go(t, nm, sc),
        _ => find_leader_go(t, best_nm, best_km))

def pick_leader_vs_ig(+ig: U32, res: String & U32) -> String & U32:
  (p_nm, +p_km) = res
  U.if_lazy(String & U32, U32.is_gt(ig, p_km),
    _ => ("La Ignorancia", ig),
    _ => (p_nm, p_km))

def leader_of_save(ps: List<&2, T.MaratonSavePlayer>, +ig: U32) -> String & U32:
  match ps:
    case Nil{}: (U.pick_str(U32.is_gt(ig, 0), "La Ignorancia", ""), ig)
    case Con{T.MSPlayer{nm, _, _, sc}, t}:
      pick_leader_vs_ig(ig, find_leader_go(t, nm, sc))

def save_full_json_go(id: String, rc: String, goal: U32, turn: U32, ig: U32, used: String, lang: String, +ps: List<&2, T.MaratonSavePlayer>, leader: String & U32) -> String:
  (l_nm, l_km) = leader
  J.obj([
    J.field_str("id", id),
    J.field_str("room_code", rc),
    J.field_u32("goal", goal),
    J.field_u32("turn", turn),
    J.field_u32("ignorancia", ig),
    J.field_str("used_ids", used),
    J.field_str("lang", lang),
    J.field_str("leader_name", l_nm),
    J.field_u32("leader_km", l_km),
    J.field_u32("player_count", U.list_len_u32(T.MaratonSavePlayer, ps)),
    J.field("players", J.arr(save_players_json_go(ps)))
  ])

def save_full_json(s: T.MaratonSave) -> String:
  match s:
    case T.MSave{id, rc, goal, turn, +ig, used, lang, +ps}:
      save_full_json_go(id, rc, goal, turn, ig, used, lang, ps, leader_of_save(ps, ig))

def saves_json_items(saves: List<&2, T.MaratonSave>) -> List<&2, String>:
  match saves:
    case Nil{}: Nil{}
    case Con{h, t}: Con{save_full_json(h), saves_json_items(t)}

def saves_list_json(saves: List<&2, T.MaratonSave>) -> String:
  J.arr(saves_json_items(saves))

def finish_latest_summary(id: String, rc: String, turn: U32, goal: U32, ig: U32, +ps: List<&2, T.MaratonSavePlayer>, leader: String & U32) -> String:
  (l_nm, l_km) = leader
  J.obj([
    J.field_bool("has_save", True{}),
    J.field_str("save_id", id),
    J.field_str("room_code", rc),
    J.field_u32("turn", turn),
    J.field_u32("goal", goal),
    J.field_u32("ignorancia", ig),
    J.field_str("leader_name", l_nm),
    J.field_u32("leader_km", l_km),
    J.field_u32("player_count", U.list_len_u32(T.MaratonSavePlayer, ps)),
    J.field("players_preview", J.arr(save_players_json_go(U.list_take_u32(T.MaratonSavePlayer, ps, 8))))
  ])

def latest_save_summary_json(saves: List<&2, T.MaratonSave>) -> String:
  match saves:
    case Nil{}:
      J.obj([
        J.field_bool("has_save", False{}),
        J.field_str("save_id", ""),
        J.field_str("room_code", ""),
        J.field_u32("turn", 0),
        J.field_u32("goal", 42),
        J.field_u32("ignorancia", 0),
        J.field_str("leader_name", ""),
        J.field_u32("leader_km", 0),
        J.field_u32("player_count", 0),
        J.field("players_preview", "[]")
      ])
    case Con{T.MSave{id, rc, goal, turn, +ig, _, _, +ps}, _}:
      finish_latest_summary(id, rc, turn, goal, ig, ps, leader_of_save(ps, ig))

# --- JSON parsing ---
def keep_player_if(keep: Bool, p: T.MaratonSavePlayer, rest: List<&2, T.MaratonSavePlayer>) -> List<&2, T.MaratonSavePlayer>:
  match keep:
    case True{}: Con{p, rest}
    case False{}: rest

def parse_save_players(xs: List<&2, J.JVal>) -> List<&2, T.MaratonSavePlayer>:
  match xs:
    case Nil{}: Nil{}
    case Con{+j, t}:
      +nm = String.trim(J.get_str(j, "name", ""))
      +av = J.get_str(j, "avatar", "fox")
      +col = J.get_str(j, "color", "#ff5e7e")
      +sc = J.get_u32(j, "score", 0)
      +keep = U.bool_not(String.is_empty(nm))
      keep_player_if(keep, T.MSPlayer{nm, av, col, sc}, parse_save_players(t))

def parse_one_save(+j: J.JVal) -> Maybe<&2, T.MaratonSave>:
  +id = String.trim(J.get_str(j, "id", ""))
  +rc = String.to_upper(String.trim(J.get_str(j, "room_code", "")))
  +goal = clamp_save_goal(J.get_u32(j, "goal", 42))
  +turn = J.get_u32(j, "turn", 0)
  +ig = J.get_u32(j, "ignorancia", 0)
  +used = J.get_str(j, "used_ids", "")
  +lang = U.pick_str(String.starts_with(String.to_lower(J.get_str(j, "lang", "en")), "es"), "es", "en")
  +ps = parse_save_players(J.get_arr(j, "players"))
  +ok = Bool.and(U.bool_not(String.is_empty(id)), U.bool_not(String.is_empty(rc)))
  U.if_lazy(Maybe<&2, T.MaratonSave>, ok,
    _ => Some{T.MSave{id, rc, goal, turn, ig, used, lang, ps}},
    _ => None{})

def cons_maybe_save(ms: Maybe<&2, T.MaratonSave>, rest: List<&2, T.MaratonSave>) -> List<&2, T.MaratonSave>:
  match ms:
    case None{}: rest
    case Some{s}: Con{s, rest}

def parse_saves_list_go(xs: List<&2, J.JVal>) -> List<&2, T.MaratonSave>:
  match xs:
    case Nil{}: Nil{}
    case Con{j, t}:
      cons_maybe_save(parse_one_save(j), parse_saves_list_go(t))

def parse_saves_json(+raw: String) -> List<&2, T.MaratonSave>:
  is_arr = String.starts_with(String.trim_start(raw), "[")
  U.if_lazy(List<&2, T.MaratonSave>, is_arr,
    _ => U.list_take_u32(T.MaratonSave, parse_saves_list_go(J.to_list(J.parse(raw))), max_saves()),
    _ => Nil{})

# --- IO persistence ---
def parse_loaded_saves(res: Bool & String) -> List<&2, T.MaratonSave>:
  (ok, raw) = res
  U.if_lazy(List<&2, T.MaratonSave>, ok,
    _ => parse_saves_json(raw),
    _ => Nil{})

def load_saves() -> IO(List<&2, T.MaratonSave>):
  do IO<List<&2, T.MaratonSave>>:
    res : Bool & String <- H.read_file_text(saves_file_path(), 32n)
    return parse_loaded_saves(res)

def save_all(saves: List<&2, T.MaratonSave>) -> IO(Bool):
  H.write_file_text(saves_file_path(), saves_list_json(saves))
