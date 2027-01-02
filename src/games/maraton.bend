# src/games/maraton.bend — Maratón (classic Mexican trivia-race board game vs La Ignorancia)
import Base
import ../types.bend as T
import ../json.bend as J
import ../util.bend as U

# --- Constants & Pure Helpers (exported for LAWS.bend) ---
def pick_cat_ms() -> U32: 25000
def answer_ms() -> U32: 35000
def steal_ms() -> U32: 18000
def fuzzy_vote_ms() -> U32: 15000
def reveal_ms() -> U32: 10000
def max_turns() -> U32: 80
def max_turns_for(+n: U32) -> U32:
  U.u32_min(U.u32_max(80, U32.mul(n, 6)), 200)

def maraton_solo_points() -> U32: 2
def maraton_options_points() -> U32: 1
def maraton_steal_points() -> U32: 1
def maraton_ignorancia_points() -> U32: 1

def maraton_can_reveal_answer(+phase: String) -> Bool:
  U.bool_or_lazy(String.eq(phase, "reveal"), _ =>
    U.bool_or_lazy(String.eq(phase, "scoreboard"), _ => String.eq(phase, "gameover")))

def maraton_normalize_solo(s: String) -> String:
  U.strip_article(s)

# --- String & parsing helpers ---
def cap_str_step(c: Char, rest: Unit -> String, zero: Bool) -> String:
  match zero:
    case True{}: SNil{}
    case False{}: SCon{c, rest(Unit{})}

def cap_str(s: String, +rem: U32) -> String:
  match s:
    case SNil{}: SNil{}
    case SCon{c, t}:
      cap_str_step(c, _ => cap_str(t, U32.sub(rem, 1)), U32.is_zero(rem))

def split_citation_step(hit: Bool, +s: String, +acc: String, rest: Unit -> String & String) -> String & String:
  match hit:
    case True{}: (String.reverse(acc), String.trim(String.drop(s, 4n)))
    case False{}: rest(Unit{})

def split_citation_go(s: String, +acc: String) -> String & String:
  match s:
    case SNil{}:
      (String.reverse(acc), "")
    case SCon{+c, +t}:
      +full = {SCon{c, t} : String}
      split_citation_step(String.starts_with(full, " || "), full, acc, _ => split_citation_go(t, SCon{c, acc}))

def split_citation(s: String) -> String & String:
  split_citation_go(s, "")

def fst_str(p: String & String) -> String:
  (left, _) = p
  left

def snd_str(p: String & String) -> String:
  (_, right) = p
  right

def citation_aliases(extra: String) -> String:
  fst_str(split_citation(extra))

def citation_source(extra: String) -> String:
  snd_str(split_citation(extra))

def split_comma_go(empty: Bool, s: String) -> List<&2, String>:
  match empty:
    case True{}: Nil{}
    case False{}: String.split(s, Chr{44})

def split_comma(+s: String) -> List<&2, String>:
  split_comma_go(String.is_empty(s), s)

def art_from_tag_go(s: String) -> String:
  match s:
    case SNil{}: ""
    case SCon{Chr{+c}, +t}:
      U.if_lazy(String, U32.is_eq(c, 58), _ => t, _ => art_from_tag_go(t))

def art_from_tag(tag: String) -> String:
  +tg = tag
  U.if_lazy(String, String.starts_with(tg, "/custom_media/"),
    _ => tg,
    _ => U.if_lazy(String, String.starts_with(tg, "img:/custom_media/"),
      _ => String.drop(tg, 4n),
      _ => art_from_tag_go(tg)))

def level_prefix(+lvl: U32) -> String:
  U.pick_str(U32.is_eq(lvl, 1), "l1:", U.pick_str(U32.is_eq(lvl, 2), "l2:", "l3:"))

# --- Category helpers ---
def is_valid_cat(+cat: String) -> Bool:
  U.bool_or_lazy(String.eq(cat, "history"), _ =>
    U.bool_or_lazy(String.eq(cat, "geography"), _ =>
      U.bool_or_lazy(String.eq(cat, "science"), _ =>
        U.bool_or_lazy(String.eq(cat, "arts_sports"), _ =>
          U.bool_or_lazy(String.eq(cat, "general_nature"), _ => String.eq(cat, "mexico_latam"))))))

def cat_by_idx(+m: U32) -> String:
  match m:
    case 0: "history"
    case 1: "geography"
    case 2: "science"
    case 3: "arts_sports"
    case 4: "general_nature"
    case _: "mexico_latam"

def cat_list(mb: T.MaratonBank, +cat: String) -> List<&2, T.PromptItem>:
  match mb:
    case T.MBank{hist, geo, sci, arts, gen, mx}:
      U.pick_a(List<&2, T.PromptItem>, String.eq(cat, "history"), hist,
        U.pick_a(List<&2, T.PromptItem>, String.eq(cat, "geography"), geo,
          U.pick_a(List<&2, T.PromptItem>, String.eq(cat, "science"), sci,
            U.pick_a(List<&2, T.PromptItem>, String.eq(cat, "arts_sports"), arts,
              U.pick_a(List<&2, T.PromptItem>, String.eq(cat, "general_nature"), gen,
                U.pick_a(List<&2, T.PromptItem>, String.eq(cat, "mexico_latam"), mx, Nil{}))))))

def filter_prefix_if(p: T.PromptItem, rest: List<&2, T.PromptItem>, hit: Bool) -> List<&2, T.PromptItem>:
  match hit:
    case True{}: Con{p, rest}
    case False{}: rest

def filter_by_level_prefix(xs: List<&2, T.PromptItem>, +pfx: String) -> List<&2, T.PromptItem>:
  match xs:
    case Nil{}: Nil{}
    case Con{T.PItem{id, en, es, se, ss, ee, es2, +tg}, t}:
      hit = String.starts_with(tg, pfx)
      filter_prefix_if(T.PItem{id, en, es, se, ss, ee, es2, tg}, filter_by_level_prefix(t, pfx), hit)

def fallback_question() -> T.PromptItem:
  T.PItem{
    "m_fb",
    "Which planet is known as the Red Planet?",
    "¿Qué planeta es conocido como el Planeta Rojo?",
    "Mars|Venus|Jupiter|Mercury",
    "Marte|Venus|Júpiter|Mercurio",
    "Red Planet || Source: NASA",
    "Planeta Rojo || Fuente: NASA",
    "l1:art_space"
  }

def k_used(cat: String, lvl: U32) -> String:
  "used_" ++ cat ++ "_" ++ U32.show(lvl)

def pick_question_from(+pool: List<&2, T.PromptItem>, +seed: U32, +used: U32) -> T.PromptItem:
  +len = U.list_len_u32(T.PromptItem, pool)
  U.if_lazy(T.PromptItem, U32.is_zero(len),
    _ => fallback_question(),
    _ => U.list_get_u32(T.PromptItem, pool, U32.mod(U32.add(seed, U32.mul(used, 37)), len), fallback_question()))

def select_question(mb: T.MaratonBank, +cat: String, +lvl: U32, +seed: U32, +used: U32) -> T.PromptItem:
  +full = cat_list(mb, cat)
  +filtered = filter_by_level_prefix(full, level_prefix(lvl))
  +flen = U.list_len_u32(T.PromptItem, filtered)
  +pool = U.pick_a(List<&2, T.PromptItem>, U32.is_gt(flen, 0), filtered, full)
  pick_question_from(pool, seed, used)

# --- Deterministic 24-permutation table for 4 options [0, 1, 2, 3] ---
def perm_list_go(+m: U32) -> List<&2, U32>:
  match m:
    case 0: [0, 1, 2, 3]
    case 1: [0, 1, 3, 2]
    case 2: [0, 2, 1, 3]
    case 3: [0, 2, 3, 1]
    case 4: [0, 3, 1, 2]
    case 5: [0, 3, 2, 1]
    case 6: [1, 0, 2, 3]
    case 7: [1, 0, 3, 2]
    case 8: [1, 2, 0, 3]
    case 9: [1, 2, 3, 0]
    case 10: [1, 3, 0, 2]
    case 11: [1, 3, 2, 0]
    case 12: [2, 0, 1, 3]
    case 13: [2, 0, 3, 1]
    case 14: [2, 1, 0, 3]
    case 15: [2, 1, 3, 0]
    case 16: [2, 3, 0, 1]
    case 17: [2, 3, 1, 0]
    case 18: [3, 0, 1, 2]
    case 19: [3, 0, 2, 1]
    case 20: [3, 1, 0, 2]
    case 21: [3, 1, 2, 0]
    case 22: [3, 2, 0, 1]
    case _: [3, 2, 1, 0]

def perm_list(+pidx: U32) -> List<&2, U32>:
  perm_list_go(U32.mod(pidx, 24))

def find_zero_pos(xs: List<&2, U32>, +pos: U32) -> U32:
  match xs:
    case Nil{}: 0
    case Con{v, t}:
      U.if_lazy(U32, U32.is_zero(v), _ => pos, _ => find_zero_pos(t, U32.add(pos, 1)))

def perm_correct_idx(pidx: U32) -> U32:
  find_zero_pos(perm_list(pidx), 0)

def compute_perm_idx(+seed: U32, +turn: U32) -> U32:
  U32.mod(U32.add(seed, U32.mul(turn, 7)), 24)

# --- Smart "All/None of the above" pinning (keeps pinned option at slot 3 / D) ---
def is_pin_last_option(opt: String) -> Bool:
  +no = U.norm_text(opt)
  U.bool_or_lazy(String.starts_with(no, "all of the above"), _ =>
    U.bool_or_lazy(String.starts_with(no, "none of the above"), _ =>
      U.bool_or_lazy(String.starts_with(no, "todas las anteriores"), _ =>
        String.starts_with(no, "ninguna de las anteriores"))))

def perm3_list_go(+m: U32) -> List<&2, U32>:
  match m:
    case 0: [0, 1, 2]
    case 1: [0, 2, 1]
    case 2: [1, 0, 2]
    case 3: [1, 2, 0]
    case 4: [2, 0, 1]
    case _: [2, 1, 0]

def perm3_list(+pidx: U32) -> List<&2, U32>:
  perm3_list_go(U32.mod(pidx, 6))

def find_pinned_idx(raw: List<&2, String>, +idx: U32) -> U32:
  match raw:
    case Nil{}: 99
    case Con{h, t}:
      U.if_lazy(U32, is_pin_last_option(h),
        _ => idx,
        _ => find_pinned_idx(t, U32.add(idx, 1)))

def other_three(+pin: U32) -> List<&2, U32>:
  match pin:
    case 0: [1, 2, 3]
    case 1: [0, 2, 3]
    case 2: [0, 1, 3]
    case _: [0, 1, 2]

def map_perm3(p3: List<&2, U32>, +others: List<&2, U32>) -> List<&2, U32>:
  match p3:
    case Nil{}: Nil{}
    case Con{i, t}:
      Con{U.list_get_u32(U32, others, i, 0), map_perm3(t, others)}

def append_u32(xs: List<&2, U32>, +last: U32) -> List<&2, U32>:
  match xs:
    case Nil{}: [last]
    case Con{h, t}: Con{h, append_u32(t, last)}

def smart_perm_list(sub_pipe: String, +pidx: U32) -> List<&2, U32>:
  +raw = U.split_pipe(sub_pipe)
  +len = U.list_len_u32(String, raw)
  +pin = find_pinned_idx(raw, 0)
  U.if_lazy(List<&2, U32>, Bool.and(U32.is_eq(len, 4), U32.is_lt(pin, 4)),
    _ => append_u32(map_perm3(perm3_list(U32.mod(pidx, 6)), other_three(pin)), pin),
    _ => perm_list(pidx))

def apply_perm_go(perm: List<&2, U32>, +raw: List<&2, String>) -> List<&2, String>:
  match perm:
    case Nil{}: Nil{}
    case Con{orig_i, t}:
      Con{U.list_get_u32(String, raw, orig_i, ""), apply_perm_go(t, raw)}

def shuffle_options_smart(sub_pipe: String, +perm_sub: String, +pidx: U32) -> List<&2, String>:
  +raw = U.split_pipe(sub_pipe)
  apply_perm_go(smart_perm_list(perm_sub, pidx), raw)

def shuffle_options(+sub_pipe: String, pidx: U32) -> List<&2, String>:
  shuffle_options_smart(sub_pipe, sub_pipe, pidx)

def first_option(sub_pipe: String) -> String:
  U.list_get_u32(String, U.split_pipe(sub_pipe), 0, "")

# --- PromptItem field accessors ---
def q_en(q: T.PromptItem) -> String:
  match q:
    case T.PItem{_, en, _, _, _, _, _, _}: en

def q_es(q: T.PromptItem) -> String:
  match q:
    case T.PItem{_, _, es, _, _, _, _, _}: es

def q_sub_en(q: T.PromptItem) -> String:
  match q:
    case T.PItem{_, _, _, se, _, _, _, _}: se

def q_sub_es(q: T.PromptItem) -> String:
  match q:
    case T.PItem{_, _, _, _, ss, _, _, _}: ss

def q_extra_en(q: T.PromptItem) -> String:
  match q:
    case T.PItem{_, _, _, _, _, ee, _, _}: ee

def q_extra_es(q: T.PromptItem) -> String:
  match q:
    case T.PItem{_, _, _, _, _, _, es2, _}: es2

def q_tag(q: T.PromptItem) -> String:
  match q:
    case T.PItem{_, _, _, _, _, _, _, tg}: tg

# --- Solo answer checking ---
def norm_matches_nonempty(+norm_in: String, +cand: String) -> Bool:
  +nc = maraton_normalize_solo(cand)
  U.if_lazy(Bool, String.is_empty(nc), _ => False{}, _ => String.eq(norm_in, nc))

def any_alias_matches(+norm_in: String, aliases: List<&2, String>) -> Bool:
  match aliases:
    case Nil{}: False{}
    case Con{h, t}:
      U.bool_or_lazy(norm_matches_nonempty(norm_in, h), _ => any_alias_matches(norm_in, t))

def check_solo_answer(+raw_input: String, +q: T.PromptItem) -> Bool:
  +ni = maraton_normalize_solo(raw_input)
  U.if_lazy(Bool, String.is_empty(ni),
    _ => False{},
    _ => U.bool_or_lazy(norm_matches_nonempty(ni, first_option(q_sub_en(q))), _ =>
      U.bool_or_lazy(norm_matches_nonempty(ni, first_option(q_sub_es(q))), _ =>
        U.bool_or_lazy(any_alias_matches(ni, split_comma(citation_aliases(q_extra_en(q)))), _ =>
          any_alias_matches(ni, split_comma(citation_aliases(q_extra_es(q))))))))

def any_alias_fuzzy(+raw_in: String, aliases: List<&2, String>) -> Bool:
  match aliases:
    case Nil{}: False{}
    case Con{h, t}:
      U.bool_or_lazy(U.fuzzy_match_norm(raw_in, h), _ => any_alias_fuzzy(raw_in, t))

def check_solo_fuzzy(+raw_input: String, +q: T.PromptItem) -> Bool:
  U.bool_or_lazy(U.fuzzy_match_norm(raw_input, first_option(q_sub_en(q))), _ =>
    U.bool_or_lazy(U.fuzzy_match_norm(raw_input, first_option(q_sub_es(q))), _ =>
      U.bool_or_lazy(any_alias_fuzzy(raw_input, split_comma(citation_aliases(q_extra_en(q)))), _ =>
        any_alias_fuzzy(raw_input, split_comma(citation_aliases(q_extra_es(q)))))))

# --- Player helpers ---
def player_id_of(p: T.Player) -> String:
  match p:
    case T.PlayerRec{id, _, _, _, _, _, _}: id

def active_player_id_go(is_zero: Bool, players: List<&2, T.Player>, +n: U32, +turn: U32) -> String:
  match is_zero:
    case True{}: ""
    case False{}: player_id_of(U.list_get_u32(T.Player, players, U32.mod(turn, n), U.empty_player()))

def active_player_id(+players: List<&2, T.Player>, +turn: U32) -> String:
  +n = U.players_count(players)
  active_player_id_go(U32.is_zero(n), players, n, turn)

def max_player_score(players: List<&2, T.Player>, +acc: U32) -> U32:
  match players:
    case Nil{}: acc
    case Con{T.PlayerRec{_, _, _, _, _, sc, _}, t}:
      max_player_score(t, U.u32_max(acc, sc))

def player_score_of(players: List<&2, T.Player>, +target_id: String) -> U32:
  match players:
    case Nil{}: 0
    case Con{T.PlayerRec{id, _, _, _, _, sc, _}, t}:
      U.if_lazy(U32, String.eq(id, target_id), _ => sc, _ => player_score_of(t, target_id))

# --- Initialization ---
def init_kv(+goal: U32) -> List<&2, T.KV>:
  +k1 = U.kv_set(Nil{}, "turn", "0")
  +k2 = U.kv_set_u32(k1, "goal", goal)
  +k3 = U.kv_set(k2, "ignorancia", "0")
  +k4 = U.kv_set(k3, "ignorancia_won", "0")
  +k5 = U.kv_set(k4, "cat", "")
  +k6 = U.kv_set(k5, "level", "0")
  +k7 = U.kv_set(k6, "art", "")
  +k8 = U.kv_set(k7, "options_shown", "0")
  +k9 = U.kv_set(k8, "elim_idx", "")
  +k10 = U.kv_set(k9, "perm_idx", "0")
  +k11 = U.kv_set(k10, "correct_idx", "0")
  +k12 = U.kv_set(k11, "outcome", "")
  +k13 = U.kv_set(k12, "winner_id", "")
  +k14 = U.kv_set(k13, "points_awarded", "0")
  +k15 = U.kv_set(k14, "fuzzy_text", "")
  +k16 = U.kv_set(k15, "prev_km", "0")
  +k17 = U.kv_set(k16, "new_km", "0")
  +k18 = U.kv_set(k17, "steps_moved", "0")
  U.kv_set(k18, "mover_id", "")

def init_cfg(players: List<&2, T.Player>, mbank: T.MaratonBank, seed: U32, goal: U32) -> T.GameInit:
  _ = players
  +g = U.u32_clamp(goal, 10, 100)
  T.GInit{T.GS_Maraton{mbank, U.empty_prompt(), Nil{}, Nil{}, 0, init_kv(g)}, "pick_cat", 1, g, pick_cat_ms(), pick_cat_ms(), seed}

def init(players: List<&2, T.Player>, mbank: T.MaratonBank, seed: U32) -> T.GameInit:
  init_cfg(players, mbank, seed, 42)

# --- Save / Restore helpers (used_ids stores 18 comma-separated category×level counters) ---
def encode_used_cat_lvl(kv: List<&2, T.KV>, +ci: U32, +lvl: U32) -> String:
  U32.show(U.kv_get_u32(kv, k_used(cat_by_idx(ci), lvl), 0))

def encode_used_ids(+kv: List<&2, T.KV>) -> String:
  s0 = encode_used_cat_lvl(kv, 0, 1)
  s1 = encode_used_cat_lvl(kv, 0, 2)
  s2 = encode_used_cat_lvl(kv, 0, 3)
  s3 = encode_used_cat_lvl(kv, 1, 1)
  s4 = encode_used_cat_lvl(kv, 1, 2)
  s5 = encode_used_cat_lvl(kv, 1, 3)
  s6 = encode_used_cat_lvl(kv, 2, 1)
  s7 = encode_used_cat_lvl(kv, 2, 2)
  s8 = encode_used_cat_lvl(kv, 2, 3)
  s9 = encode_used_cat_lvl(kv, 3, 1)
  s10 = encode_used_cat_lvl(kv, 3, 2)
  s11 = encode_used_cat_lvl(kv, 3, 3)
  s12 = encode_used_cat_lvl(kv, 4, 1)
  s13 = encode_used_cat_lvl(kv, 4, 2)
  s14 = encode_used_cat_lvl(kv, 4, 3)
  s15 = encode_used_cat_lvl(kv, 5, 1)
  s16 = encode_used_cat_lvl(kv, 5, 2)
  s17 = encode_used_cat_lvl(kv, 5, 3)
  String.concat([
    s0, ",", s1, ",", s2, ",",
    s3, ",", s4, ",", s5, ",",
    s6, ",", s7, ",", s8, ",",
    s9, ",", s10, ",", s11, ",",
    s12, ",", s13, ",", s14, ",",
    s15, ",", s16, ",", s17
  ])

def parse_u32_opt(m: Maybe<&2, U32>) -> U32:
  match m:
    case None{}: 0
    case Some{n}: n

def restore_used_go(parts: List<&2, String>, +idx: U32, +kv: List<&2, T.KV>) -> List<&2, T.KV>:
  match parts:
    case Nil{}: kv
    case Con{h, t}:
      U.if_lazy(List<&2, T.KV>, U32.is_ge(idx, 18),
        _ => kv,
        _ =>
          +ci = U32.div(idx, 3)
          +lvl = U32.add(U32.mod(idx, 3), 1)
          +v = parse_u32_opt(U32.read(String.trim(h)))
          restore_used_go(t, U32.add(idx, 1), U.kv_set_u32(kv, k_used(cat_by_idx(ci), lvl), v)))

def restore_used_ids(+used_s: String, +kv: List<&2, T.KV>) -> List<&2, T.KV>:
  U.if_lazy(List<&2, T.KV>, String.is_empty(String.trim(used_s)),
    _ => kv,
    _ => restore_used_go(String.split(used_s, Chr{44}), 0, kv))

def players_to_save_players(ps: List<&2, T.Player>) -> List<&2, T.MaratonSavePlayer>:
  match ps:
    case Nil{}: Nil{}
    case Con{T.PlayerRec{_, nm, _, av, col, sc, _}, t}:
      Con{T.MSPlayer{nm, av, col, sc}, players_to_save_players(t)}

def lookup_saved_score(sps: List<&2, T.MaratonSavePlayer>, +norm_nm: String) -> U32:
  match sps:
    case Nil{}: 0
    case Con{T.MSPlayer{snm, _, _, sc}, t}:
      U.if_lazy(U32, String.eq(U.norm_text(snm), norm_nm),
        _ => sc,
        _ => lookup_saved_score(t, norm_nm))

def apply_saved_scores(ps: List<&2, T.Player>, +sps: List<&2, T.MaratonSavePlayer>) -> List<&2, T.Player>:
  match ps:
    case Nil{}: Nil{}
    case Con{T.PlayerRec{id, +nm, tok, av, col, _, vip}, t}:
      sc = lookup_saved_score(sps, U.norm_text(nm))
      Con{T.PlayerRec{id, nm, tok, av, col, sc, vip}, apply_saved_scores(t, sps)}

def restore_from_save(mbank: T.MaratonBank, players: List<&2, T.Player>, save: T.MaratonSave, seed: U32) -> T.GameInit & List<&2, T.Player>:
  match save:
    case T.MSave{_, _, goal, turn, ig, used_ids, _, sps}:
      +g = U.u32_clamp(goal, 10, 100)
      +nps = apply_saved_scores(players, sps)
      +max_sc = max_player_score(nps, 0)
      +rd = U.u32_min(U32.add(max_sc, 1), g)
      +k0 = init_kv(g)
      +k1 = U.kv_set_u32(k0, "turn", turn)
      +k2 = U.kv_set_u32(k1, "ignorancia", ig)
      +k3 = restore_used_ids(used_ids, k2)
      (T.GInit{T.GS_Maraton{mbank, U.empty_prompt(), Nil{}, Nil{}, 0, k3}, "pick_cat", rd, g, pick_cat_ms(), pick_cat_ms(), seed}, nps)

def extract_save(+room_code: String, lang: T.Lang, +players: List<&2, T.Player>, gstate: T.GameState) -> Maybe<&2, T.MaratonSave>:
  match gstate:
    case T.GS_Maraton{_, _, _, _, _, +kv}:
      +turn = U.kv_get_u32(kv, "turn", 0)
      +goal = U.u32_clamp(U.kv_get_u32(kv, "goal", 42), 10, 100)
      +ig = U.kv_get_u32(kv, "ignorancia", 0)
      +max_sc = max_player_score(players, 0)
      +has_progress = Bool.or(U32.is_gt(turn, 0), Bool.or(U32.is_gt(max_sc, 0), U32.is_gt(ig, 0)))
      U.if_lazy(Maybe<&2, T.MaratonSave>, has_progress,
        _ =>
          +sid = "mr_" ++ String.to_upper(room_code)
          +used = encode_used_ids(kv)
          +lstr = T.lang_to_str(lang)
          Some{T.MSave{sid, String.to_upper(room_code), goal, turn, ig, used, lstr, players_to_save_players(players)}},
        _ => None{})
    case _:
      None{}

# --- Shared transition helpers ---
def enter_ignorancia_reveal(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  +ig = U.kv_get_u32(kv, "ignorancia", 0)
  +pts = maraton_ignorancia_points()
  +ig2 = U32.add(ig, pts)
  +k1 = U.kv_set_u32(kv, "ignorancia", ig2)
  +k2 = U.kv_set(k1, "outcome", "ignorancia")
  +k3 = U.kv_set(k2, "winner_id", "")
  +k4 = U.kv_set_u32(k3, "points_awarded", pts)
  +k5 = U.kv_set_u32(k4, "prev_km", ig)
  +k6 = U.kv_set_u32(k5, "new_km", ig2)
  +k7 = U.kv_set_u32(k6, "steps_moved", pts)
  +k8 = U.kv_set(k7, "mover_id", "ignorancia")
  U.ok_step(T.GS_Maraton{mbank, cur_q, entries, votes, cursor, k8}, players, "reveal", round, total_rounds, reveal_ms(), reveal_ms(), seed)

def enter_player_win_reveal(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32, +win_pid: String, +outcome: String, +pts: U32) -> T.GameStep:
  +prev_km = player_score_of(players, win_pid)
  +new_km = U32.add(prev_km, pts)
  +nps = U.add_score(players, win_pid, pts)
  +k1 = U.kv_set(kv, "outcome", outcome)
  +k2 = U.kv_set(k1, "winner_id", win_pid)
  +k3 = U.kv_set_u32(k2, "points_awarded", pts)
  +k4 = U.kv_set_u32(k3, "prev_km", prev_km)
  +k5 = U.kv_set_u32(k4, "new_km", new_km)
  +k6 = U.kv_set_u32(k5, "steps_moved", pts)
  +k7 = U.kv_set(k6, "mover_id", win_pid)
  U.ok_step(T.GS_Maraton{mbank, cur_q, entries, votes, cursor, k7}, nps, "reveal", round, total_rounds, reveal_ms(), reveal_ms(), seed)

def enter_fuzzy_vote(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32, +raw: String) -> T.GameStep:
  +k1 = U.kv_set(kv, "fuzzy_text", raw)
  U.ok_step(T.GS_Maraton{mbank, cur_q, entries, Nil{}, cursor, k1}, players, "fuzzy_vote", round, total_rounds, fuzzy_vote_ms(), fuzzy_vote_ms(), seed)

def enter_steal_or_ignorancia(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  +pc = U.players_count(players)
  U.if_lazy(T.GameStep, U32.is_ge(pc, 2),
    _ => U.ok_step(T.GS_Maraton{mbank, cur_q, entries, Nil{}, cursor, kv}, players, "steal", round, total_rounds, steal_ms(), steal_ms(), seed),
    _ => enter_ignorancia_reveal(mbank, cur_q, entries, Nil{}, cursor, kv, players, round, total_rounds, seed))

def resolve_fuzzy_timeout(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  +turn = U.kv_get_u32(kv, "turn", 0)
  +act_pid = active_player_id(players, turn)
  +approves = U.count_votes_choice(votes, turn, "yes", 0)
  +rejects = U.count_votes_choice(votes, turn, "no", 0)
  +kv_rej = U.kv_set(kv, "outcome", "fuzzy_rejected")
  U.if_lazy(T.GameStep, U32.is_gt(approves, rejects),
    _ => enter_player_win_reveal(mbank, cur_q, entries, votes, cursor, kv, players, round, total_rounds, seed, act_pid, "fuzzy_approved", maraton_solo_points()),
    _ => enter_steal_or_ignorancia(mbank, cur_q, entries, cursor, kv_rej, players, round, total_rounds, seed))

def enter_answer_for(+mbank: T.MaratonBank, +entries: List<&2, T.Entry>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32, +cat: String, +lvl: U32) -> T.GameStep:
  +turn = U.kv_get_u32(kv, "turn", 0)
  +ukey = k_used(cat, lvl)
  +used = U.kv_get_u32(kv, ukey, 0)
  +q = select_question(mbank, cat, lvl, seed, used)
  +art = art_from_tag(q_tag(q))
  +pidx = compute_perm_idx(seed, turn)
  +cidx = find_zero_pos(smart_perm_list(q_sub_en(q), pidx), 0)
  +k1 = U.kv_set_u32(kv, ukey, U32.add(used, 1))
  +k2 = U.kv_set(k1, "cat", cat)
  +k3 = U.kv_set_u32(k2, "level", lvl)
  +k4 = U.kv_set(k3, "art", art)
  +k5 = U.kv_set_u32(k4, "perm_idx", pidx)
  +k6 = U.kv_set_u32(k5, "correct_idx", cidx)
  +k7 = U.kv_set(k6, "options_shown", "0")
  +k8 = U.kv_set(k7, "elim_idx", "")
  +k9 = U.kv_set(k8, "outcome", "")
  +k10 = U.kv_set(k9, "winner_id", "")
  +k11 = U.kv_set(k10, "points_awarded", "0")
  +k12 = U.kv_set(k11, "fuzzy_text", "")
  +k13 = U.kv_set(k12, "prev_km", "0")
  +k14 = U.kv_set(k13, "new_km", "0")
  +k15 = U.kv_set(k14, "steps_moved", "0")
  +k16 = U.kv_set(k15, "mover_id", "")
  U.ok_step(T.GS_Maraton{mbank, q, entries, Nil{}, cursor, k16}, players, "answer", round, total_rounds, answer_ms(), answer_ms(), seed)

def auto_pick_cat(+mbank: T.MaratonBank, +entries: List<&2, T.Entry>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  +turn = U.kv_get_u32(kv, "turn", 0)
  +cat = cat_by_idx(U32.mod(turn, 6))
  +lvl = U32.add(U32.mod(U32.div(turn, 6), 3), 1)
  enter_answer_for(mbank, entries, cursor, kv, players, round, total_rounds, seed, cat, lvl)

def advance_from_reveal(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +total_rounds: U32, +seed: U32) -> T.GameStep:
  +turn = U.kv_get_u32(kv, "turn", 0)
  +goal = U.u32_clamp(U.kv_get_u32(kv, "goal", total_rounds), 10, 100)
  +ig = U.kv_get_u32(kv, "ignorancia", 0)
  +max_sc = max_player_score(players, 0)
  +p_won = U32.is_ge(max_sc, goal)
  +ig_ge = U32.is_ge(ig, goal)
  +t_cap = U32.is_ge(turn, max_turns_for(U.players_count(players)))
  +done = Bool.or(Bool.or(p_won, ig_ge), t_cap)
  +ig_won = Bool.and(ig_ge, U.bool_not(p_won))
  +kv_end = U.kv_set(kv, "ignorancia_won", U.pick_str(ig_won, "1", "0"))
  +next_turn = U32.add(turn, 1)
  +next_rd = U.u32_min(U32.add(max_sc, 1), goal)
  +k1 = U.kv_set_u32(kv, "turn", next_turn)
  +k2 = U.kv_set(k1, "cat", "")
  +k3 = U.kv_set(k2, "level", "0")
  +k4 = U.kv_set(k3, "art", "")
  +k5 = U.kv_set(k4, "options_shown", "0")
  +k6 = U.kv_set(k5, "elim_idx", "")
  +k7 = U.kv_set(k6, "outcome", "")
  +k8 = U.kv_set(k7, "winner_id", "")
  +k9 = U.kv_set(k8, "points_awarded", "0")
  +k10 = U.kv_set(k9, "fuzzy_text", "")
  +k11 = U.kv_set(k10, "prev_km", "0")
  +k12 = U.kv_set(k11, "new_km", "0")
  +k13 = U.kv_set(k12, "steps_moved", "0")
  +k14 = U.kv_set(k13, "mover_id", "")
  U.if_lazy(T.GameStep, done,
    _ => U.ok_step(T.GS_Maraton{mbank, cur_q, entries, votes, cursor, kv_end}, players, "gameover", U.u32_min(U.u32_max(max_sc, 1), goal), goal, 0, 0, seed),
    _ => U.ok_step(T.GS_Maraton{mbank, U.empty_prompt(), entries, Nil{}, cursor, k14}, players, "pick_cat", next_rd, goal, pick_cat_ms(), pick_cat_ms(), seed))

def advance_phase(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  U.if_lazy(T.GameStep, String.eq(phase, "pick_cat"),
    _ => auto_pick_cat(mbank, entries, cursor, kv, players, round, total_rounds, seed),
    _ => U.if_lazy(T.GameStep, String.eq(phase, "answer"),
      _ => enter_steal_or_ignorancia(mbank, cur_q, entries, cursor, kv, players, round, total_rounds, seed),
      _ => U.if_lazy(T.GameStep, String.eq(phase, "fuzzy_vote"),
        _ => resolve_fuzzy_timeout(mbank, cur_q, entries, votes, cursor, kv, players, round, total_rounds, seed),
        _ => U.if_lazy(T.GameStep, String.eq(phase, "steal"),
          _ => enter_ignorancia_reveal(mbank, cur_q, entries, votes, cursor, kv, players, round, total_rounds, seed),
          _ => U.if_lazy(T.GameStep, String.eq(phase, "reveal"),
            _ => advance_from_reveal(mbank, cur_q, entries, votes, cursor, kv, players, total_rounds, seed),
            _ => U.noop_step(T.GS_Maraton{mbank, cur_q, entries, votes, cursor, kv}, players, phase, round, total_rounds, 0, 0, seed))))))

# --- Action handlers ---
def handle_set_goal(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_Maraton{mbank, cur_q, entries, votes, cursor, kv} : T.GameState}
  +turn = U.kv_get_u32(kv, "turn", 0)
  +is_vip = U.player_is_vip(players, pid)
  +new_goal = U.u32_clamp(J.get_u32(payload, "goal", 10), 10, 100)
  +kv2 = U.kv_set_u32(kv, "goal", new_goal)
  U.if_lazy(T.GameStep, U.bool_not(is_vip),
    _ => U.err_step("NOT_VIP", "Only the VIP can change the finish line.", "Solo el VIP puede cambiar la meta.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, U32.is_gt(turn, 0),
      _ => U.err_step("GAME_STARTED", "Goal can only be changed before turn 1.", "La meta solo se cambia antes del turno 1.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => U.ok_step(T.GS_Maraton{mbank, cur_q, entries, votes, cursor, kv2}, players, phase, round, new_goal, timer_ms, timer_total_ms, seed)))

def handle_pick_cat(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_Maraton{mbank, cur_q, entries, votes, cursor, kv} : T.GameState}
  +turn = U.kv_get_u32(kv, "turn", 0)
  +act_pid = active_player_id(players, turn)
  +cat = String.to_lower(String.trim(J.get_str(payload, "cat", "")))
  +lvl = U.u32_clamp(J.get_u32(payload, "level", 1), 1, 3)
  U.if_lazy(T.GameStep, U.bool_not(String.eq(pid, act_pid)),
    _ => U.err_step("NOT_YOUR_TURN", "Wait for your turn to pick a category.", "Espera tu turno para elegir categoría.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, U.bool_not(is_valid_cat(cat)),
      _ => U.err_step("BAD_CATEGORY", "Choose one of the 6 Maratón categories.", "Elige una de las 6 categorías de Maratón.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => enter_answer_for(mbank, entries, cursor, kv, players, round, total_rounds, seed, cat, lvl)))

def handle_show_options(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String) -> T.GameStep:
  +st = {T.GS_Maraton{mbank, cur_q, entries, votes, cursor, kv} : T.GameState}
  +turn = U.kv_get_u32(kv, "turn", 0)
  +act_pid = active_player_id(players, turn)
  +kv2 = U.kv_set(kv, "options_shown", "1")
  U.if_lazy(T.GameStep, U.bool_not(String.eq(pid, act_pid)),
    _ => U.err_step("NOT_YOUR_TURN", "Only the active player can reveal options.", "Solo el jugador activo puede pedir opciones.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.ok_step(T.GS_Maraton{mbank, cur_q, entries, votes, cursor, kv2}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed))

def handle_submit_solo(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_Maraton{mbank, cur_q, entries, votes, cursor, kv} : T.GameState}
  +turn = U.kv_get_u32(kv, "turn", 0)
  +act_pid = active_player_id(players, turn)
  +shown = String.eq(U.kv_get(kv, "options_shown", "0"), "1")
  +raw = cap_str(String.trim(J.get_str(payload, "text", "")), 160)
  U.if_lazy(T.GameStep, U.bool_not(String.eq(pid, act_pid)),
    _ => U.err_step("NOT_YOUR_TURN", "It is not your turn to answer.", "No es tu turno de responder.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, shown,
      _ => U.err_step("OPTIONS_SHOWN", "Options are already shown — pick one!", "Las opciones ya están visibles; ¡elige una!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => U.if_lazy(T.GameStep, String.is_empty(raw),
        _ => U.err_step("EMPTY_ANSWER", "Type your answer first!", "¡Escribe tu respuesta primero!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
        _ => U.if_lazy(T.GameStep, check_solo_answer(raw, cur_q),
          _ => enter_player_win_reveal(mbank, cur_q, entries, votes, cursor, kv, players, round, total_rounds, seed, pid, "solo_hit", maraton_solo_points()),
          _ => U.if_lazy(T.GameStep, Bool.and(check_solo_fuzzy(raw, cur_q), U32.is_ge(U.players_count(players), 2)),
            _ => enter_fuzzy_vote(mbank, cur_q, entries, cursor, kv, players, round, total_rounds, seed, raw),
            _ => enter_steal_or_ignorancia(mbank, cur_q, entries, cursor, kv, players, round, total_rounds, seed))))))

def handle_submit_choice(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_Maraton{mbank, cur_q, entries, votes, cursor, kv} : T.GameState}
  +turn = U.kv_get_u32(kv, "turn", 0)
  +act_pid = active_player_id(players, turn)
  +shown = String.eq(U.kv_get(kv, "options_shown", "0"), "1")
  +idx = J.get_u32(payload, "idx", 99)
  +cidx = U.kv_get_u32(kv, "correct_idx", 0)
  +kv_elim = U.kv_set_u32(kv, "elim_idx", idx)
  U.if_lazy(T.GameStep, U.bool_not(String.eq(pid, act_pid)),
    _ => U.err_step("NOT_YOUR_TURN", "It is not your turn to answer.", "No es tu turno de responder.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, U.bool_not(shown),
      _ => U.err_step("OPTIONS_NOT_SHOWN", "Tap Show Options first.", "Primero toca Ver opciones.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => U.if_lazy(T.GameStep, U32.is_ge(idx, 4),
        _ => U.err_step("BAD_CHOICE", "Choose an option from 0 to 3.", "Elige una opción del 0 al 3.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
        _ => U.if_lazy(T.GameStep, U32.is_eq(idx, cidx),
          _ => enter_player_win_reveal(mbank, cur_q, entries, votes, cursor, kv, players, round, total_rounds, seed, pid, "choice_hit", maraton_options_points()),
          _ => enter_steal_or_ignorancia(mbank, cur_q, entries, cursor, kv_elim, players, round, total_rounds, seed)))))

def handle_pass(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String) -> T.GameStep:
  +st = {T.GS_Maraton{mbank, cur_q, entries, votes, cursor, kv} : T.GameState}
  +turn = U.kv_get_u32(kv, "turn", 0)
  +act_pid = active_player_id(players, turn)
  U.if_lazy(T.GameStep, U.bool_not(String.eq(pid, act_pid)),
    _ => U.err_step("NOT_YOUR_TURN", "Only the active player can pass.", "Solo el jugador activo puede pasar.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => enter_steal_or_ignorancia(mbank, cur_q, entries, cursor, kv, players, round, total_rounds, seed))

def after_steal_miss(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +new_votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +turn: U32) -> T.GameStep:
  +needed = U.u32_sub_sat(U.players_count(players), 1)
  +got = U.count_votes_slot(new_votes, turn, 0)
  U.if_lazy(T.GameStep, U32.is_ge(got, needed),
    _ => enter_ignorancia_reveal(mbank, cur_q, entries, new_votes, cursor, kv, players, round, total_rounds, seed),
    _ => U.ok_step(T.GS_Maraton{mbank, cur_q, entries, new_votes, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed))

def handle_steal(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_Maraton{mbank, cur_q, entries, votes, cursor, kv} : T.GameState}
  +turn = U.kv_get_u32(kv, "turn", 0)
  +act_pid = active_player_id(players, turn)
  +already = U.has_voted_slot(votes, pid, turn)
  +idx = J.get_u32(payload, "idx", 99)
  +elim_s = U.kv_get(kv, "elim_idx", "")
  +is_elim = Bool.and(U.bool_not(String.is_empty(elim_s)), String.eq(U32.show(idx), elim_s))
  +cidx = U.kv_get_u32(kv, "correct_idx", 0)
  U.if_lazy(T.GameStep, String.eq(pid, act_pid),
    _ => U.err_step("ACTIVE_CANNOT_STEAL", "You cannot steal your own turn.", "No puedes robar tu propio turno.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, already,
      _ => U.err_step("ALREADY_TRIED", "You already tried to steal this question.", "Ya intentaste robar esta pregunta.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => U.if_lazy(T.GameStep, U32.is_ge(idx, 4),
        _ => U.err_step("BAD_CHOICE", "Choose an option from 0 to 3.", "Elige una opción del 0 al 3.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
        _ => U.if_lazy(T.GameStep, is_elim,
          _ => U.err_step("ELIMINATED_OPTION", "That option was already eliminated!", "¡Esa opción ya fue eliminada!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
          _ => U.if_lazy(T.GameStep, U32.is_eq(idx, cidx),
            _ => enter_player_win_reveal(mbank, cur_q, entries, Con{T.VoteItem{pid, turn, U32.show(idx), 1}, votes}, cursor, kv, players, round, total_rounds, seed, pid, "stolen", maraton_steal_points()),
            _ => after_steal_miss(mbank, cur_q, entries, Con{T.VoteItem{pid, turn, U32.show(idx), 0}, votes}, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, turn))))))

def handle_fuzzy_vote(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_Maraton{mbank, cur_q, entries, votes, cursor, kv} : T.GameState}
  +turn = U.kv_get_u32(kv, "turn", 0)
  +act_pid = active_player_id(players, turn)
  +already = U.has_voted_slot(votes, pid, turn)
  +approve = J.get_bool(payload, "approve", False{})
  +new_votes = {Con{T.VoteItem{pid, turn, U.pick_str(approve, "yes", "no"), U.pick_u32(approve, 1, 0)}, votes} : List<&2, T.VoteRec>}
  +approves = U.count_votes_choice(new_votes, turn, "yes", 0)
  +rejects = U.count_votes_choice(new_votes, turn, "no", 0)
  +eligible = U.u32_sub_sat(U.players_count(players), 1)
  +maj = U32.add(U32.div(eligible, 2), 1)
  +kv_rej = U.kv_set(kv, "outcome", "fuzzy_rejected")
  U.if_lazy(T.GameStep, String.eq(pid, act_pid),
    _ => U.err_step("ACTIVE_CANNOT_JUDGE", "You cannot judge your own answer.", "No puedes juzgar tu propia respuesta.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, already,
      _ => U.err_step("ALREADY_VOTED", "You already voted on this answer.", "Ya votaste sobre esta respuesta.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => U.if_lazy(T.GameStep, U32.is_ge(approves, maj),
        _ => enter_player_win_reveal(mbank, cur_q, entries, new_votes, cursor, kv, players, round, total_rounds, seed, act_pid, "fuzzy_approved", maraton_solo_points()),
        _ => U.if_lazy(T.GameStep, U32.is_ge(rejects, maj),
          _ => enter_steal_or_ignorancia(mbank, cur_q, entries, cursor, kv_rej, players, round, total_rounds, seed),
          _ => U.if_lazy(T.GameStep, U32.is_ge(U32.add(approves, rejects), eligible),
            _ => U.if_lazy(T.GameStep, Bool.and(U32.is_ge(approves, rejects), U32.is_gt(approves, 0)),
              _ => enter_player_win_reveal(mbank, cur_q, entries, new_votes, cursor, kv, players, round, total_rounds, seed, act_pid, "fuzzy_approved", maraton_solo_points()),
              _ => enter_steal_or_ignorancia(mbank, cur_q, entries, cursor, kv_rej, players, round, total_rounds, seed)),
            _ => U.ok_step(T.GS_Maraton{mbank, cur_q, entries, new_votes, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed))))))

def on_action_m(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +kind: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_Maraton{mbank, cur_q, entries, votes, cursor, kv} : T.GameState}
  U.if_lazy(T.GameStep, String.eq(kind, "skip_timer"),
    _ => advance_phase(mbank, cur_q, entries, votes, cursor, kv, players, phase, round, total_rounds, seed),
    _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "set_goal"), String.eq(phase, "pick_cat")),
      _ => handle_set_goal(mbank, cur_q, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
      _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "pick_cat"), String.eq(phase, "pick_cat")),
        _ => handle_pick_cat(mbank, cur_q, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
        _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "show_options"), String.eq(phase, "answer")),
          _ => handle_show_options(mbank, cur_q, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid),
          _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "submit_solo"), String.eq(phase, "answer")),
            _ => handle_submit_solo(mbank, cur_q, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
            _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "submit_choice"), String.eq(phase, "answer")),
              _ => handle_submit_choice(mbank, cur_q, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
              _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "pass"), String.eq(phase, "answer")),
                _ => handle_pass(mbank, cur_q, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid),
                _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "fuzzy_vote"), String.eq(phase, "fuzzy_vote")),
                  _ => handle_fuzzy_vote(mbank, cur_q, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
                  _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "steal"), String.eq(phase, "steal")),
                    _ => handle_steal(mbank, cur_q, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
                    _ => U.err_step("WRONG_PHASE", "That action is not available right now.", "Esa acción no está disponible ahora.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed))))))))))

def on_action(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, _lang: T.Lang, pid: String, kind: String, payload: J.JVal) -> T.GameStep:
  match state:
    case T.GS_Maraton{mbank, cur_q, entries, votes, cursor, kv}:
      on_action_m(mbank, cur_q, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, kind, payload)
    case other:
      U.noop_step(other, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)

# --- Timer tick ---
def on_tick_m(+mbank: T.MaratonBank, +cur_q: T.PromptItem, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +dt_ms: U32) -> T.GameStep:
  +is_over = String.eq(phase, "gameover")
  +new_t = U.u32_sub_sat(timer_ms, dt_ms)
  U.if_lazy(T.GameStep, is_over,
    _ => U.noop_step(T.GS_Maraton{mbank, cur_q, entries, votes, cursor, kv}, players, phase, round, total_rounds, 0, 0, seed),
    _ => U.if_lazy(T.GameStep, U32.is_zero(new_t),
      _ => advance_phase(mbank, cur_q, entries, votes, cursor, kv, players, phase, round, total_rounds, seed),
      _ => U.noop_step(T.GS_Maraton{mbank, cur_q, entries, votes, cursor, kv}, players, phase, round, total_rounds, new_t, timer_total_ms, seed)))

def on_tick(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, _lang: T.Lang, dt_ms: U32) -> T.GameStep:
  match state:
    case T.GS_Maraton{mbank, cur_q, entries, votes, cursor, kv}:
      on_tick_m(mbank, cur_q, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, dt_ms)
    case other:
      U.noop_step(other, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)

# --- View rendering (STRICT zero secret leak!) ---
def thieves_tried_ids(votes: List<&2, T.VoteRec>, +turn: U32) -> List<&2, String>:
  match votes:
    case Nil{}: Nil{}
    case Con{T.VoteItem{voter, s, _, _}, +t}:
      U.if_lazy(List<&2, String>, U32.is_eq(s, turn),
        _ => Con{voter, thieves_tried_ids(t, turn)},
        _ => thieves_tried_ids(t, turn))

def elim_json_val(+elim_s: String) -> String:
  U.pick_str(String.is_empty(elim_s), "-1", elim_s)

def base_fields(+cur_q: T.PromptItem, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +total_rounds: U32, +is_tv: Bool, +viewer_id: String) -> List<&2, String>:
  +turn = U.kv_get_u32(kv, "turn", 0)
  +goal = U.kv_get_u32(kv, "goal", total_rounds)
  +ig = U.kv_get_u32(kv, "ignorancia", 0)
  +ig_won = String.eq(U.kv_get(kv, "ignorancia_won", "0"), "1")
  +act_pid = active_player_id(players, turn)
  +act_name = U.player_name(players, act_pid)
  +cat = U.kv_get(kv, "cat", "")
  +lvl = U.kv_get_u32(kv, "level", 0)
  +art = U.kv_get(kv, "art", "")
  +opt_shown = String.eq(U.kv_get(kv, "options_shown", "0"), "1")
  +elim_s = U.kv_get(kv, "elim_idx", "")
  +is_act = Bool.and(U.bool_not(is_tv), String.eq(viewer_id, act_pid))
  +can_st = Bool.and(
    Bool.and(U.bool_not(is_tv), String.eq(phase, "steal")),
    Bool.and(
      U.bool_not(String.is_empty(viewer_id)),
      Bool.and(U.bool_not(String.eq(viewer_id, act_pid)), U.bool_not(U.has_voted_slot(votes, viewer_id, turn)))
    )
  )
  +thieves = List.reverse(&2, String, thieves_tried_ids(votes, turn))
  _ = cur_q
  [
    J.field_str("active_pid", act_pid),
    J.field_str("active_name", act_name),
    J.field_u32("turn", turn),
    J.field_u32("goal", goal),
    J.field_u32("ignorancia", ig),
    J.field_bool("ignorancia_won", ig_won),
    J.field_str("cat", cat),
    J.field_u32("level", lvl),
    J.field_str("art", art),
    J.field_bool("options_shown", opt_shown),
    J.field("elim_idx", elim_json_val(elim_s)),
    J.field("thieves_tried", J.str_list(thieves)),
    J.field_bool("can_steal", can_st),
    J.field_bool("is_active", is_act)
  ]

def list_concat_s(a: List<&2, String>, +b: List<&2, String>) -> List<&2, String>:
  match a:
    case Nil{}: b
    case Con{h, t}: Con{h, list_concat_s(t, b)}

def question_fields(+cur_q: T.PromptItem, +phase: String) -> List<&2, String>:
  show_q = U.bool_or_lazy(String.eq(phase, "answer"), _ =>
    U.bool_or_lazy(String.eq(phase, "fuzzy_vote"), _ =>
      U.bool_or_lazy(String.eq(phase, "steal"), _ => String.eq(phase, "reveal"))))
  U.if_lazy(List<&2, String>, show_q,
    _ => [
      J.field_str("question_en", q_en(cur_q)),
      J.field_str("question_es", q_es(cur_q))
    ],
    _ => Nil{})

def option_fields(+cur_q: T.PromptItem, +kv: List<&2, T.KV>, +phase: String) -> List<&2, String>:
  +opt_shown = String.eq(U.kv_get(kv, "options_shown", "0"), "1")
  show_opts = U.bool_or_lazy(String.eq(phase, "steal"), _ =>
    U.bool_or_lazy(String.eq(phase, "reveal"), _ => Bool.and(String.eq(phase, "answer"), opt_shown)))
  +pidx = U.kv_get_u32(kv, "perm_idx", 0)
  +sub_en = q_sub_en(cur_q)
  +sub_es = q_sub_es(cur_q)
  U.if_lazy(List<&2, String>, show_opts,
    _ => [
      J.field("options_en", J.str_list(shuffle_options_smart(sub_en, sub_en, pidx))),
      J.field("options_es", J.str_list(shuffle_options_smart(sub_es, sub_en, pidx)))
    ],
    _ => Nil{})

def find_my_vote_choice(votes: List<&2, T.VoteRec>, +voter: String, +slot: U32) -> String:
  match votes:
    case Nil{}: ""
    case Con{T.VoteItem{v, s, ch, _}, t}:
      U.if_lazy(String, Bool.and(U32.is_eq(s, slot), String.eq(v, voter)),
        _ => ch,
        _ => find_my_vote_choice(t, voter, slot))

def fuzzy_vote_fields(+cur_q: T.PromptItem, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> List<&2, String>:
  +turn = U.kv_get_u32(kv, "turn", 0)
  +act_pid = active_player_id(players, turn)
  +fuzzy_text = U.kv_get(kv, "fuzzy_text", "")
  +official = U.lang_text(lang, first_option(q_sub_en(cur_q)), first_option(q_sub_es(cur_q)))
  +approves = U.count_votes_choice(votes, turn, "yes", 0)
  +rejects = U.count_votes_choice(votes, turn, "no", 0)
  +eligible = U.u32_sub_sat(U.players_count(players), 1)
  +my_vote = find_my_vote_choice(votes, viewer_id, turn)
  +can_v = Bool.and(
    Bool.and(U.bool_not(is_tv), U.bool_not(String.is_empty(viewer_id))),
    Bool.and(U.bool_not(String.eq(viewer_id, act_pid)), String.is_empty(my_vote))
  )
  U.if_lazy(List<&2, String>, String.eq(phase, "fuzzy_vote"),
    _ => [
      J.field_str("fuzzy_text", fuzzy_text),
      J.field_str("official_answer", official),
      J.field_u32("approve_count", approves),
      J.field_u32("reject_count", rejects),
      J.field_u32("votes_needed", eligible),
      J.field_bool("can_vote", can_v),
      J.field_str("my_vote", my_vote)
    ],
    _ => Nil{})

def reveal_fields(+cur_q: T.PromptItem, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +lang: T.Lang) -> List<&2, String>:
  +is_end = U.bool_or_lazy(String.eq(phase, "scoreboard"), _ => String.eq(phase, "gameover"))
  +ig_won = String.eq(U.kv_get(kv, "ignorancia_won", "0"), "1")
  +cidx = U.kv_get_u32(kv, "correct_idx", 0)
  +outcome = U.kv_get(kv, "outcome", "")
  +win_id = U.kv_get(kv, "winner_id", "")
  +pts = U.kv_get_u32(kv, "points_awarded", 0)
  +prev_km = U.kv_get_u32(kv, "prev_km", 0)
  +new_km = U.kv_get_u32(kv, "new_km", 0)
  +steps_moved = U.kv_get_u32(kv, "steps_moved", 0)
  +mover_id = U.kv_get(kv, "mover_id", "")
  +sorted = U.sort_players_desc(players)
  +end_winner = U.pick_str(ig_won, "La Ignorancia", U.first_player_name(sorted))
  +rev_winner = U.player_name(players, win_id)
  +win_name = U.pick_str(is_end, end_winner, rev_winner)
  +core_rev = {([
    J.field_u32("correct_idx", cidx),
    J.field_str("answer_en", first_option(q_sub_en(cur_q))),
    J.field_str("answer_es", first_option(q_sub_es(cur_q))),
    J.field_str("citation_en", citation_source(q_extra_en(cur_q))),
    J.field_str("citation_es", citation_source(q_extra_es(cur_q))),
    J.field_str("outcome", outcome),
    J.field_str("winner_id", win_id),
    J.field_str("winner_name", win_name),
    J.field_u32("points_awarded", pts),
    J.field_u32("prev_km", prev_km),
    J.field_u32("new_km", new_km),
    J.field_u32("steps_moved", steps_moved),
    J.field_str("mover_id", mover_id)
  ]) : List<&2, String>}
  +end_extra = U.if_lazy(List<&2, String>, is_end,
    _ => [
      J.field_str("title", U.pick_str(String.eq(phase, "gameover"), U.lang_text(lang, "Maratón Finish", "Meta Maratón"), U.lang_text(lang, "Maratón Standings", "Posiciones Maratón"))),
      J.field("standings", J.arr(U.standings_json_go(sorted, 1))),
      J.field_str("extra_note", U.pick_str(ig_won, U.lang_text(lang, "La Ignorancia wins!", "¡Ganó La Ignorancia!"), "Maratón"))
    ],
    _ => Nil{})
  U.if_lazy(List<&2, String>, maraton_can_reveal_answer(phase),
    _ => list_concat_s(core_rev, end_extra),
    _ => Nil{})

def custom_image_fields(+kv: List<&2, T.KV>, +phase: String) -> List<&2, String>:
  +show_img = U.bool_or_lazy(String.eq(phase, "answer"), _ =>
    U.bool_or_lazy(String.eq(phase, "fuzzy_vote"), _ =>
      U.bool_or_lazy(String.eq(phase, "steal"), _ => String.eq(phase, "reveal"))))
  +art = U.kv_get(kv, "art", "")
  U.if_lazy(List<&2, String>, Bool.and(show_img, String.starts_with(art, "/custom_media/")),
    _ => [J.field_str("custom_image", art)],
    _ => Nil{})

def render_view_m(+cur_q: T.PromptItem, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +total_rounds: U32, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  +f_base = base_fields(cur_q, votes, kv, players, phase, total_rounds, is_tv, viewer_id)
  +f_q = question_fields(cur_q, phase)
  +f_opt = option_fields(cur_q, kv, phase)
  +f_fv = fuzzy_vote_fields(cur_q, votes, kv, players, phase, lang, is_tv, viewer_id)
  +f_img = custom_image_fields(kv, phase)
  +f_rev = reveal_fields(cur_q, kv, players, phase, lang)
  J.obj(list_concat_s(f_base, list_concat_s(f_q, list_concat_s(f_opt, list_concat_s(f_fv, list_concat_s(f_img, f_rev))))))

def render_view(state: T.GameState, players: List<&2, T.Player>, phase: String, _round: U32, total_rounds: U32, lang: T.Lang, is_tv: Bool, viewer_id: String) -> String:
  match state:
    case T.GS_Maraton{_, cur_q, _, votes, _, kv}:
      render_view_m(cur_q, votes, kv, players, phase, total_rounds, lang, is_tv, viewer_id)
    case _:
      U.render_scoreboard(players, U.lang_text(lang, "Maratón", "Maratón"), "")

# --- Submission badge ---
def has_submitted_m(+votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +phase: String, +pid: String) -> Bool:
  +turn = U.kv_get_u32(kv, "turn", 0)
  +is_vote_p = U.bool_or_lazy(String.eq(phase, "steal"), _ => String.eq(phase, "fuzzy_vote"))
  U.if_lazy(Bool, is_vote_p,
    _ => U.has_voted_slot(votes, pid, turn),
    _ => False{})

def has_submitted(state: T.GameState, phase: String, pid: String) -> Bool:
  match state:
    case T.GS_Maraton{_, _, _, votes, _, kv}:
      has_submitted_m(votes, kv, phase, pid)
    case _:
      False{}
