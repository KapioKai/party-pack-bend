# src/ui_custom.bend — Pure client-side custom pack, Last Lash ballot & timer-mode validators
import Base
import ./types.bend as T
import ./json.bend as J
import ./util.bend as U

def timer_mode_factor_pct(+mode: String) -> U32:
  +lm = String.to_lower(String.trim(mode))
  U.if_lazy(U32, String.eq(lm, "relaxed"),
    _ => 150,
    _ => U.pick_u32(String.eq(lm, "turbo"), 65, 100))

def is_non_lobby_gid(g: T.GameId) -> Bool:
  match g:
    case T.G_Lobby{}: False{}
    case _: True{}

def is_valid_custom_game(+gid: String) -> Bool:
  is_non_lobby_gid(T.game_id_from_str(String.to_lower(String.trim(gid))))

def count_valid_custom_items(xs: List<&2, J.JVal>, +acc: U32) -> U32:
  match xs:
    case Nil{}: acc
    case Con{+j, t}:
      +en = String.trim(J.get_str(j, "en", ""))
      +es = String.trim(J.get_str(j, "es", ""))
      +ok = Bool.or(U.bool_not(String.is_empty(en)), U.bool_not(String.is_empty(es)))
      count_valid_custom_items(t, U.pick_u32(ok, U32.add(acc, 1), acc))

def validate_custom_pack_json(+raw: String) -> String:
  +j = J.parse(raw)
  +gid = J.get_str(j, "game_id", "")
  +t_en = String.trim(J.get_str(j, "title_en", ""))
  +t_es = String.trim(J.get_str(j, "title_es", ""))
  +icnt = count_valid_custom_items(J.get_arr(j, "items"), 0)
  U.if_lazy(String, U.bool_not(J.is_ok(j)),
    _ => J.obj([J.field_bool("ok", False{}), J.field_str("error", "bad_json"), J.field_u32("item_count", 0)]),
    _ => U.if_lazy(String, U.bool_not(is_valid_custom_game(gid)),
      _ => J.obj([J.field_bool("ok", False{}), J.field_str("error", "bad_game"), J.field_u32("item_count", 0)]),
      _ => U.if_lazy(String, Bool.and(String.is_empty(t_en), String.is_empty(t_es)),
        _ => J.obj([J.field_bool("ok", False{}), J.field_str("error", "empty_title"), J.field_u32("item_count", 0)]),
        _ => U.if_lazy(String, U32.is_zero(icnt),
          _ => J.obj([J.field_bool("ok", False{}), J.field_str("error", "empty_items"), J.field_u32("item_count", 0)]),
          _ => U.if_lazy(String, U32.is_gt(icnt, 120),
            _ => J.obj([J.field_bool("ok", False{}), J.field_str("error", "too_many_items"), J.field_u32("item_count", icnt)]),
            _ => J.obj([J.field_bool("ok", True{}), J.field_str("error", ""), J.field_u32("item_count", icnt)]))))))

def validate_last_lash_ballot(+gold: String, +silver: String, +bronze: String, +max_medals: U32) -> Bool:
  +hg = U.bool_not(String.is_empty(gold))
  +hs = U.bool_not(String.is_empty(silver))
  +hb = U.bool_not(String.is_empty(bronze))
  +dup_gs = Bool.and(hs, String.eq(gold, silver))
  +dup_gb = Bool.and(hb, String.eq(gold, bronze))
  +dup_sb = Bool.and(Bool.and(hs, hb), String.eq(silver, bronze))
  +too_many_s = Bool.and(hs, U32.is_lt(max_medals, 2))
  +too_many_b = Bool.and(hb, U32.is_lt(max_medals, 3))
  Bool.and(hg,
    Bool.and(U.bool_not(dup_gs),
      Bool.and(U.bool_not(dup_gb),
        Bool.and(U.bool_not(dup_sb),
          Bool.and(U.bool_not(too_many_s), U.bool_not(too_many_b))))))
