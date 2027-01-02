# src/games/slide_sabotage.bend — Slide Sabotage (Sabotaje de Diapositivas)
import Base
import ../types.bend as T
import ../json.bend as J
import ../util.bend as U
import ../ui_scaling.bend as SC

# --- Constants ---
def t_pick_title() -> U32: 25000
def t_present() -> U32: 30000
def t_awards() -> U32: 20000
def t_scoreboard() -> U32: 6000
def total_slides_const() -> U32: 3
def slide_choices_count() -> U32: 4
def react_cap() -> U32: 200
def col_start() -> U32: 35
def col_baseline() -> U32: 20
def col_floor() -> U32: 5
def col_cheer_delta() -> U32: 12
def col_groan_delta() -> U32: 10
def col_decay_interval() -> U32: 1500
def col_decay_step() -> U32: 2
def col_timeline_max() -> U32: 28

# --- CSV & Timeline helpers ---
def split_csv_go(empty: Bool, s: String) -> List<&2, String>:
  match empty:
    case True{}: Nil{}
    case False{}: String.split(s, Chr{44})

def split_csv(+s: String) -> List<&2, String>:
  split_csv_go(String.is_empty(s), s)

def join_csv(xs: List<&2, String>) -> String:
  match xs:
    case Nil{}: ""
    case Con{h, Nil{}}: h
    case Con{h, t}: h ++ "," ++ join_csv(t)

def csv_count(s: String) -> U32:
  U.list_len_u32(String, split_csv(s))

def timeline_trim(+xs: List<&2, String>, +len: U32) -> List<&2, String>:
  U.if_lazy(List<&2, String>, U32.is_gt(len, col_timeline_max()),
    _ => U.list_drop_u32(String, xs, U32.sub(len, col_timeline_max())),
    _ => xs)

def timeline_append(+tl: String, +val: U32) -> String:
  +vs = U32.show(val)
  U.if_lazy(String, String.is_empty(tl),
    _ => vs,
    _ =>
      +next = List.append(&2, String, split_csv(tl), [vs])
      +len = U.list_len_u32(String, next)
      join_csv(timeline_trim(next, len)))

def csv_append_u32(+csv: String, +val: U32) -> String:
  +vs = U32.show(val)
  U.pick_str(String.is_empty(csv), vs, csv ++ "," ++ vs)

def csv_parse_u32s_step(m: Maybe<&2, U32>, rest: List<&2, String>) -> List<&2, String>:
  match m:
    case None{}: rest
    case Some{n}: Con{U32.show(n), rest}

def csv_parse_u32s(xs: List<&2, String>) -> List<&2, String>:
  match xs:
    case Nil{}: Nil{}
    case Con{h, t}:
      csv_parse_u32s_step(U32.read(String.trim(h)), csv_parse_u32s(t))

def csv_to_json_arr(+s: String) -> String:
  J.arr(csv_parse_u32s(split_csv(s)))

def reset_vstats_for_players(players: List<&2, T.Player>, kv: List<&2, T.KV>) -> List<&2, T.KV>:
  match players:
    case Nil{}: kv
    case Con{T.PlayerRec{+pid, _, _, _, _, _, _}, t}:
      k1 = U.kv_set_u32(kv, "vstat_" ++ pid ++ "_c", 0)
      k2 = U.kv_set_u32(k1, "vstat_" ++ pid ++ "_g", 0)
      reset_vstats_for_players(t, k2)

def init_column_kv(kv: List<&2, T.KV>) -> List<&2, T.KV>:
  k1 = U.kv_set_u32(kv, "col_h", col_start())
  k2 = U.kv_set_u32(k1, "peak_h", col_start())
  k3 = U.kv_set_u32(k2, "tick_acc", 0)
  k4 = U.kv_set_u32(k3, "decay_cnt", 0)
  k5 = U.kv_set(k4, "timeline", U32.show(col_start()))
  k6 = U.kv_set(k5, "slide_marks", "0")
  k7 = U.kv_set_u32(k6, "react_seq", 0)
  U.kv_set(k7, "last_react", "")

def slide_cap_key(+s_num: U32) -> String:
  +idx = U.u32_sub_sat(U.u32_clamp(s_num, 1, total_slides_const()), 1)
  "slide_cap_" ++ U32.show(idx)

def record_last_react(+kv: List<&2, T.KV>, +players: List<&2, T.Player>, +pid: String, +rkind: String) -> List<&2, T.KV>:
  +seq = U32.add(U.kv_get_u32(kv, "react_seq", 0), 1)
  +nm = U.if_lazy(String, String.is_empty(pid), _ => "", _ => U.player_name(players, pid))
  +entry = pid ++ "|" ++ nm ++ "|" ++ rkind ++ "|" ++ U32.show(seq)
  k1 = U.kv_set_u32(kv, "react_seq", seq)
  U.kv_set(k1, "last_react", entry)

def bump_voter_stat(+kv: List<&2, T.KV>, +pid: String, +suffix: String) -> List<&2, T.KV>:
  U.if_lazy(List<&2, T.KV>, String.is_empty(pid),
    _ => kv,
    _ =>
      +key = "vstat_" ++ pid ++ suffix
      +next = U.u32_min(U32.add(U.kv_get_u32(kv, key, 0), 1), react_cap())
      U.kv_set_u32(kv, key, next))

def calc_award_pts(+votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +round: U32) -> U32 & U32:
  +cheers = U.kv_get_u32(kv, "cheers", 0)
  +custom = U.kv_get_u32(kv, "customized", 0)
  +p_votes = U.count_votes_choice(votes, round, "presenter", 0)
  +a_votes = U.count_votes_choice(votes, round, "assistant", 0)
  +p_pts = U32.add(U32.mul(U.u32_min(cheers, 8), 100), U32.mul(p_votes, 400))
  +a_bonus = U.pick_u32(U32.is_eq(custom, 1), 200, 0)
  +a_pts = U32.add(U32.mul(a_votes, 400), a_bonus)
  (p_pts, a_pts)

# --- Deck conversion & fallback helpers ---
def items_to_refs(xs: List<&2, T.PromptItem>, +idx: U32) -> List<&2, T.PromptRef>:
  match xs:
    case Nil{}:
      Nil{}
    case Con{p, t}:
      Con{U.prompt_item_to_ref(p, idx, "", ""), items_to_refs(t, U32.add(idx, 1))}

def append_refs(xs: List<&2, T.PromptRef>, ys: List<&2, T.PromptRef>) -> List<&2, T.PromptRef>:
  match xs:
    case Nil{}:
      ys
    case Con{h, t}:
      Con{h, append_refs(t, ys)}

def build_deck_refs(titles: List<&2, T.PromptItem>, slides: List<&2, T.PromptItem>, visuals: List<&2, T.PromptItem>) -> List<&2, T.PromptRef>:
  t_refs = items_to_refs(titles, 0)
  s_refs = items_to_refs(slides, 0)
  v_refs = items_to_refs(visuals, 0)
  append_refs(t_refs, append_refs(s_refs, v_refs))

def filter_refs_tag_if(p: T.PromptRef, rest: List<&2, T.PromptRef>, eq: Bool) -> List<&2, T.PromptRef>:
  match eq:
    case True{}: Con{p, rest}
    case False{}: rest

def filter_refs_tag(xs: List<&2, T.PromptRef>, +tag: String) -> List<&2, T.PromptRef>:
  match xs:
    case Nil{}:
      Nil{}
    case Con{T.PRef{i, p1, p2, en, es, se, ss, ee, es2, +pt}, t}:
      filter_refs_tag_if(T.PRef{i, p1, p2, en, es, se, ss, ee, es2, pt}, filter_refs_tag(t, tag), String.eq(pt, tag))

def fallback_title_ref_go(m: U32) -> T.PromptRef:
  match m:
    case 0:
      T.PRef{0, "", "", "Why Penguins Run the Economy", "Por qué los pingüinos controlan la economía", "", "", "", "", "title"}
    case 1:
      T.PRef{1, "", "", "How to Park a Grocery Cart", "Cómo estacionar un carrito del súper", "", "", "", "", "title"}
    case _:
      T.PRef{2, "", "", "Turning Naps Into a Startup", "Convierte tu siesta en una startup", "", "", "", "", "title"}

def fallback_title_ref(idx: U32) -> T.PromptRef:
  fallback_title_ref_go(U32.mod(idx, 3))

def fallback_slide_ref_go(m: U32) -> T.PromptRef:
  match m:
    case 0:
      T.PRef{0, "", "", "And Then the Microwave Exploded", "Y entonces explotó el microondas", "", "", "", "", "slide"}
    case 1:
      T.PRef{1, "", "", "Step 2: Panic With Confidence", "Paso 2: Entra en pánico con seguridad", "", "", "", "", "slide"}
    case 2:
      T.PRef{2, "", "", "Notice This Made-Up Graph", "Observen esta gráfica inventada", "", "", "", "", "slide"}
    case _:
      T.PRef{3, "", "", "In Conclusion: Snacks Win", "En conclusión: la botana gana", "", "", "", "", "slide"}

def fallback_slide_ref(idx: U32) -> T.PromptRef:
  fallback_slide_ref_go(U32.mod(idx, 4))

def fallback_visual_ref_go(m: U32) -> T.PromptRef:
  match m:
    case 0:
      T.PRef{0, "", "", "Suspicious Flamingo", "Flamenco sospechoso", "flamingo", "flamingo", "spotlight", "spotlight", "visual"}
    case 1:
      T.PRef{1, "", "", "Runaway Taco", "Taco fugitivo", "taco", "taco", "burst", "burst", "visual"}
    case 2:
      T.PRef{2, "", "", "Executive Broccoli", "Brócoli ejecutivo", "broccoli", "broccoli", "chart", "chart", "visual"}
    case _:
      T.PRef{3, "", "", "Sleepy Octopus", "Pulpo con sueño", "octopus", "octopus", "wave", "wave", "visual"}

def fallback_visual_ref(idx: U32) -> T.PromptRef:
  fallback_visual_ref_go(U32.mod(idx, 4))

def pick_ref_mod_go(is_empty: Bool, xs: List<&2, T.PromptRef>, +len: U32, +idx: U32, fb: T.PromptRef) -> T.PromptRef:
  match is_empty:
    case True{}: fb
    case False{}: U.list_get_u32(T.PromptRef, xs, U32.mod(idx, len), fb)

def pick_ref_mod(+xs: List<&2, T.PromptRef>, +idx: U32, fb: T.PromptRef) -> T.PromptRef:
  +n = U.list_len_u32(T.PromptRef, xs)
  pick_ref_mod_go(U32.is_zero(n), xs, n, idx, fb)

def get_title_ref(prompts: List<&2, T.PromptRef>, +idx: U32) -> T.PromptRef:
  pick_ref_mod(filter_refs_tag(prompts, "title"), idx, fallback_title_ref(idx))

def get_slide_ref(prompts: List<&2, T.PromptRef>, +idx: U32) -> T.PromptRef:
  pick_ref_mod(filter_refs_tag(prompts, "slide"), idx, fallback_slide_ref(idx))

def get_visual_ref(prompts: List<&2, T.PromptRef>, +idx: U32) -> T.PromptRef:
  pick_ref_mod(filter_refs_tag(prompts, "visual"), idx, fallback_visual_ref(idx))

def title_base(+round: U32) -> U32:
  U32.mul(U.u32_sub_sat(round, 1), 3)

def slide_base(+round: U32, +slide_num: U32) -> U32:
  U32.add(U32.mul(U.u32_sub_sat(round, 1), 12), U32.mul(U.u32_sub_sat(slide_num, 1), 4))

def visual_base(+round: U32, +slide_num: U32) -> U32:
  U32.add(U32.mul(U.u32_sub_sat(round, 1), 12), U32.mul(U.u32_sub_sat(slide_num, 1), 4))

def sanitize_motif(+m: String) -> String:
  ok1 = String.eq(m, "chart")
  ok2 = String.eq(m, "burst")
  ok3 = String.eq(m, "wave")
  ok4 = String.eq(m, "grid")
  ok5 = String.eq(m, "spotlight")
  ok = Bool.or(ok1, Bool.or(ok2, Bool.or(ok3, Bool.or(ok4, ok5))))
  U.pick_str(ok, m, "spotlight")

# --- Player rotation helpers ---
def player_id_of(p: T.Player) -> String:
  match p:
    case T.PlayerRec{id, _, _, _, _, _, _}: id

def player_id_at_mod_go(is_zero: Bool, players: List<&2, T.Player>, +n: U32, +idx: U32) -> String:
  match is_zero:
    case True{}: ""
    case False{}: player_id_of(U.list_get_u32(T.Player, players, U32.mod(idx, n), U.empty_player()))

def player_id_at_mod(+players: List<&2, T.Player>, +idx: U32) -> String:
  +n = U.players_count(players)
  player_id_at_mod_go(U32.is_zero(n), players, n, idx)

def calc_total_rounds(+n: U32) -> U32:
  U.u32_min(U.u32_max(n, 1), 4)

def setup_round_kv(kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32) -> List<&2, T.KV>:
  +pres_id = player_id_at_mod(players, U.u32_sub_sat(round, 1))
  +asst_id = player_id_at_mod(players, round)
  k1 = U.kv_set_u32(kv, "round", round)
  k2 = U.kv_set(k1, "presenter_id", pres_id)
  k3 = U.kv_set(k2, "assistant_id", asst_id)
  k4 = U.kv_set_u32(k3, "talk_title_idx", 0)
  k5 = U.kv_set_u32(k4, "cur_slide_idx", 0)
  k6 = U.kv_set_u32(k5, "cur_visual_idx", 0)
  k7 = U.kv_set_u32(k6, "cheers", 0)
  k8 = U.kv_set_u32(k7, "groans", 0)
  k9 = U.kv_set_u32(k8, "customized", 0)
  k10 = U.kv_set(k9, "slide_cap_0", "")
  k11 = U.kv_set(k10, "slide_cap_1", "")
  k12 = U.kv_set(k11, "slide_cap_2", "")
  k13 = reset_vstats_for_players(players, k12)
  init_column_kv(k13)

# --- Unpacking helpers for shuffle tuples ---
def init_step3(+players: List<&2, T.Player>, +titles: List<&2, T.PromptItem>, +slides: List<&2, T.PromptItem>, v_res: U32 & List<&2, T.PromptItem>) -> T.GameInit:
  (s3, visuals) = v_res
  +deck = build_deck_refs(titles, slides, visuals)
  +kv0 = setup_round_kv(Nil{}, players, 1)
  +total = calc_total_rounds(U.players_count(players))
  T.GInit{T.GS_SlideSabotage{deck, Nil{}, Nil{}, 1, kv0}, "pick_title", 1, total, t_pick_title(), t_pick_title(), s3}

def init_step2(players: List<&2, T.Player>, +titles: List<&2, T.PromptItem>, raw_v: List<&2, T.PromptItem>, s_res: U32 & List<&2, T.PromptItem>) -> T.GameInit:
  (s2, slides) = s_res
  init_step3(players, titles, slides, U.shuffle_prompts(raw_v, s2))

def init_step1(players: List<&2, T.Player>, raw_s: List<&2, T.PromptItem>, raw_v: List<&2, T.PromptItem>, t_res: U32 & List<&2, T.PromptItem>) -> T.GameInit:
  (s1, titles) = t_res
  init_step2(players, titles, raw_v, U.shuffle_prompts(raw_s, s1))

def init(players: List<&2, T.Player>, +prompts: List<&2, T.PromptItem>, seed: U32) -> T.GameInit:
  +raw_t = U.filter_prompts_tag(prompts, "title")
  +raw_s = U.filter_prompts_tag(prompts, "slide")
  +raw_v = U.filter_prompts_tag(prompts, "visual")
  init_step1(players, raw_s, raw_v, U.shuffle_prompts(raw_t, seed))

# --- Phase transition helpers ---
def award_note(+lang: T.Lang, +p_name: String, +p_pts: U32, +a_name: String, +a_pts: U32) -> String:
  match lang:
    case T.LangEN{}:
      "Presenter " ++ p_name ++ " +" ++ U32.show(p_pts) ++ " | Assistant " ++ a_name ++ " +" ++ U32.show(a_pts)
    case T.LangES{}:
      "Presentador " ++ p_name ++ " +" ++ U32.show(p_pts) ++ " | Asistente " ++ a_name ++ " +" ++ U32.show(a_pts)

def score_finish(prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, votes: List<&2, T.VoteRec>, cursor: U32, kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, total_rounds: U32, seed: U32, lang: T.Lang, +pres_id: String, +asst_id: String, pts: U32 & U32) -> T.GameStep:
  (+p_pts, +a_pts) = pts
  +p1 = U.add_score(players, pres_id, p_pts)
  +p2 = U.add_score(p1, asst_id, a_pts)
  +note = award_note(lang, U.player_name(players, pres_id), p_pts, U.player_name(players, asst_id), a_pts)
  +kv2 = U.kv_set(kv, "last_note", note)
  U.ok_step(T.GS_SlideSabotage{prompts, entries, votes, cursor, kv2}, p2, "scoreboard", round, total_rounds, t_scoreboard(), t_scoreboard(), seed)

def score_and_to_scoreboard(prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  +pres_id = U.kv_get(kv, "presenter_id", player_id_at_mod(players, U.u32_sub_sat(round, 1)))
  +asst_id = U.kv_get(kv, "assistant_id", player_id_at_mod(players, round))
  score_finish(prompts, entries, votes, cursor, kv, players, round, total_rounds, seed, lang, pres_id, asst_id, calc_award_pts(votes, kv, round))

def slide_cap_text(+prompts: List<&2, T.PromptRef>, +round: U32, +s_num: U32, +idx: U32, +lang: T.Lang) -> String:
  +sb = slide_base(round, s_num)
  U.prompt_text(get_slide_ref(prompts, U32.add(sb, U32.mod(idx, slide_choices_count()))), lang)

def enter_present_start(+prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, votes: List<&2, T.VoteRec>, kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  +cap0 = slide_cap_text(prompts, round, 1, 0, lang)
  +k1 = U.kv_set_u32(kv, "cur_slide_idx", 0)
  +k2 = U.kv_set_u32(k1, "cur_visual_idx", 0)
  +k3 = U.kv_set_u32(k2, "cheers", 0)
  +k4 = U.kv_set_u32(k3, "groans", 0)
  +k5 = U.kv_set(U.kv_set(U.kv_set(k4, "slide_cap_0", cap0), "slide_cap_1", ""), "slide_cap_2", "")
  +k6 = reset_vstats_for_players(players, k5)
  +k7 = init_column_kv(k6)
  U.ok_step(T.GS_SlideSabotage{prompts, entries, votes, 1, k7}, players, "present", round, total_rounds, t_present(), t_present(), seed)

def advance_from_present(is_last: Bool, +prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  match is_last:
    case True{}:
      U.ok_step(T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, "awards", round, total_rounds, t_awards(), t_awards(), seed)
    case False{}:
      +next_s = U32.add(cursor, 1)
      +tl = U.kv_get(kv, "timeline", U32.show(col_start()))
      +col_h = SC.clamp_column_height(U.kv_get_u32(kv, "col_h", col_start()))
      +mark_idx = U.u32_min(csv_count(tl), U32.sub(col_timeline_max(), 1))
      +marks = csv_append_u32(U.kv_get(kv, "slide_marks", "0"), mark_idx)
      +tl2 = timeline_append(tl, col_h)
      +prev_cap_k = slide_cap_key(cursor)
      +prev_cap_cur = U.kv_get(kv, prev_cap_k, "")
      +prev_cap = U.if_lazy(String, String.is_empty(prev_cap_cur),
        _ => slide_cap_text(prompts, round, cursor, U.kv_get_u32(kv, "cur_slide_idx", 0), lang),
        _ => prev_cap_cur)
      +next_cap = slide_cap_text(prompts, round, next_s, 0, lang)
      +k1 = U.kv_set_u32(kv, "cur_slide_idx", 0)
      +k2 = U.kv_set_u32(k1, "cur_visual_idx", 0)
      +k3 = U.kv_set(k2, "slide_marks", marks)
      +k4 = U.kv_set(k3, "timeline", tl2)
      +k5 = U.kv_set(k4, prev_cap_k, prev_cap)
      +k6 = U.kv_set(k5, slide_cap_key(next_s), next_cap)
      U.ok_step(T.GS_SlideSabotage{prompts, entries, votes, next_s, k6}, players, "present", round, total_rounds, t_present(), t_present(), seed)

def advance_from_scoreboard(more_rounds: Bool, prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, votes: List<&2, T.VoteRec>, +cursor: U32, kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  match more_rounds:
    case True{}:
      +next_r = U32.add(round, 1)
      +kv2 = setup_round_kv(kv, players, next_r)
      U.ok_step(T.GS_SlideSabotage{prompts, entries, votes, 1, kv2}, players, "pick_title", next_r, total_rounds, t_pick_title(), t_pick_title(), seed)
    case False{}:
      U.ok_step(T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, "gameover", round, total_rounds, 0, 0, seed)

def advance_phase(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  U.if_lazy(T.GameStep, String.eq(phase, "pick_title"),
    _ => enter_present_start(prompts, entries, votes, kv, players, round, total_rounds, seed, lang),
    _ => U.if_lazy(T.GameStep, String.eq(phase, "present"),
      _ => advance_from_present(U32.is_ge(cursor, total_slides_const()), prompts, entries, votes, cursor, kv, players, round, total_rounds, seed, lang),
      _ => U.if_lazy(T.GameStep, String.eq(phase, "awards"),
        _ => score_and_to_scoreboard(prompts, entries, votes, cursor, kv, players, round, total_rounds, seed, lang),
        _ => U.if_lazy(T.GameStep, String.eq(phase, "scoreboard"),
          _ => advance_from_scoreboard(U32.is_lt(round, total_rounds), prompts, entries, votes, cursor, kv, players, round, total_rounds, seed),
          _ => U.noop_step(T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, 0, 0, seed)
        )
      )
    )
  )

# --- Action handlers ---
def commit_pick_title(+prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, votes: List<&2, T.VoteRec>, kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32, +lang: T.Lang, +tidx: U32) -> T.GameStep:
  +cap0 = slide_cap_text(prompts, round, 1, 0, lang)
  +k1 = U.kv_set_u32(kv, "talk_title_idx", tidx)
  +k2 = U.kv_set_u32(k1, "cur_slide_idx", 0)
  +k3 = U.kv_set_u32(k2, "cur_visual_idx", 0)
  +k4 = U.kv_set_u32(k3, "cheers", 0)
  +k5 = U.kv_set_u32(k4, "groans", 0)
  +k6 = U.kv_set_u32(k5, "customized", 0)
  +k7 = U.kv_set(U.kv_set(U.kv_set(k6, "slide_cap_0", cap0), "slide_cap_1", ""), "slide_cap_2", "")
  +k8 = reset_vstats_for_players(players, k7)
  +k9 = init_column_kv(k8)
  U.ok_step(T.GS_SlideSabotage{prompts, entries, votes, 1, k9}, players, "present", round, total_rounds, t_present(), t_present(), seed)

def handle_pick_title(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +payload: J.JVal) -> T.GameStep:
  +pres_id = U.kv_get(kv, "presenter_id", player_id_at_mod(players, U.u32_sub_sat(round, 1)))
  +is_pres = String.eq(pid, pres_id)
  +tidx = J.get_u32(payload, "title_idx", 99)
  U.if_lazy(T.GameStep, U.bool_not(is_pres),
    _ => U.err_step("NOT_PRESENTER", "Only the presenter can pick the talk title.", "Solo quien presenta puede elegir el título.", T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, "pick_title", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, U32.is_ge(tidx, 3),
      _ => U.err_step("BAD_INDEX", "Invalid title selection.", "Selección de título no válida.", T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, "pick_title", round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => commit_pick_title(prompts, entries, votes, kv, players, round, total_rounds, seed, lang, tidx)
    )
  )

def commit_pick_slide(+prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, votes: List<&2, T.VoteRec>, +cursor: U32, kv: List<&2, T.KV>, players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +idx: U32) -> T.GameStep:
  +cap = slide_cap_text(prompts, round, cursor, idx, lang)
  +k1 = U.kv_set_u32(kv, "cur_slide_idx", idx)
  +k2 = U.kv_set_u32(k1, "customized", 1)
  +k3 = U.kv_set(k2, slide_cap_key(cursor), cap)
  U.ok_step(T.GS_SlideSabotage{prompts, entries, votes, cursor, k3}, players, "present", round, total_rounds, timer_ms, timer_total_ms, seed)

def handle_pick_slide(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +payload: J.JVal) -> T.GameStep:
  +asst_id = U.kv_get(kv, "assistant_id", player_id_at_mod(players, round))
  +idx = J.get_u32(payload, "idx", 99)
  U.if_lazy(T.GameStep, U.bool_not(String.eq(pid, asst_id)),
    _ => U.err_step("NOT_ASSISTANT", "Only the assistant can change slides.", "Solo el asistente puede cambiar las diapositivas.", T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, "present", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, U32.is_ge(idx, slide_choices_count()),
      _ => U.err_step("BAD_INDEX", "Invalid slide caption.", "Título de diapositiva no válido.", T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, "present", round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => commit_pick_slide(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, idx)
    )
  )

def commit_pick_visual(prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, votes: List<&2, T.VoteRec>, +cursor: U32, kv: List<&2, T.KV>, players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +idx: U32) -> T.GameStep:
  +k1 = U.kv_set_u32(kv, "cur_visual_idx", idx)
  +k2 = U.kv_set_u32(k1, "customized", 1)
  U.ok_step(T.GS_SlideSabotage{prompts, entries, votes, cursor, k2}, players, "present", round, total_rounds, timer_ms, timer_total_ms, seed)

def handle_pick_visual(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +asst_id = U.kv_get(kv, "assistant_id", player_id_at_mod(players, round))
  +idx = J.get_u32(payload, "idx", 99)
  U.if_lazy(T.GameStep, U.bool_not(String.eq(pid, asst_id)),
    _ => U.err_step("NOT_ASSISTANT", "Only the assistant can change visuals.", "Solo el asistente puede cambiar las imágenes.", T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, "present", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, U32.is_ge(idx, slide_choices_count()),
      _ => U.err_step("BAD_INDEX", "Invalid visual choice.", "Imagen no válida.", T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, "present", round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => commit_pick_visual(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, idx)
    )
  )

def handle_next_slide(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String) -> T.GameStep:
  +pres_id = U.kv_get(kv, "presenter_id", player_id_at_mod(players, U.u32_sub_sat(round, 1)))
  +asst_id = U.kv_get(kv, "assistant_id", player_id_at_mod(players, round))
  +allowed = Bool.or(String.eq(pid, pres_id), String.eq(pid, asst_id))
  U.if_lazy(T.GameStep, U.bool_not(allowed),
    _ => U.err_step("NOT_ASSISTANT", "Only the presenter or assistant can advance the slide.", "Solo quien presenta o su asistente puede avanzar la diapositiva.", T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, "present", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => advance_from_present(U32.is_ge(cursor, total_slides_const()), prompts, entries, votes, cursor, kv, players, round, total_rounds, seed, lang)
  )

def apply_cheer(prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String) -> T.GameStep:
  +cheers = U.u32_min(U32.add(U.kv_get_u32(kv, "cheers", 0), 1), react_cap())
  +cur_h = SC.clamp_column_height(U.kv_get_u32(kv, "col_h", col_start()))
  +new_h = SC.clamp_column_height(U32.add(cur_h, col_cheer_delta()))
  +cur_peak = SC.clamp_column_height(U.kv_get_u32(kv, "peak_h", cur_h))
  +new_peak = U.u32_max(cur_peak, new_h)
  +new_tl = timeline_append(U.kv_get(kv, "timeline", U32.show(col_start())), new_h)
  +k1 = U.kv_set_u32(kv, "cheers", cheers)
  +k2 = U.kv_set_u32(k1, "col_h", new_h)
  +k3 = U.kv_set_u32(k2, "peak_h", new_peak)
  +k4 = U.kv_set(k3, "timeline", new_tl)
  +k5 = bump_voter_stat(k4, pid, "_c")
  +k6 = record_last_react(k5, players, pid, "cheer")
  U.ok_step(T.GS_SlideSabotage{prompts, entries, votes, cursor, k6}, players, "present", round, total_rounds, timer_ms, timer_total_ms, seed)

def apply_groan(prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String) -> T.GameStep:
  +groans = U.u32_min(U32.add(U.kv_get_u32(kv, "groans", 0), 1), react_cap())
  +cur_h = SC.clamp_column_height(U.kv_get_u32(kv, "col_h", col_start()))
  +new_h = U.u32_max(U.u32_sub_sat(cur_h, col_groan_delta()), col_floor())
  +new_tl = timeline_append(U.kv_get(kv, "timeline", U32.show(col_start())), new_h)
  +k1 = U.kv_set_u32(kv, "groans", groans)
  +k2 = U.kv_set_u32(k1, "col_h", new_h)
  +k3 = U.kv_set(k2, "timeline", new_tl)
  +k4 = bump_voter_stat(k3, pid, "_g")
  +k5 = record_last_react(k4, players, pid, "groan")
  U.ok_step(T.GS_SlideSabotage{prompts, entries, votes, cursor, k5}, players, "present", round, total_rounds, timer_ms, timer_total_ms, seed)

def is_awards_voter(+pid: String, +pres_id: String, +asst_id: String, +n: U32) -> Bool:
  U.pick_a(Bool, U32.is_le(n, 2), True{},
    Bool.and(U.bool_not(String.eq(pid, pres_id)), U.bool_not(String.eq(pid, asst_id))))

def eligible_awards_voters(+n: U32) -> U32:
  U.pick_u32(U32.is_le(n, 2), n, U.u32_sub_sat(n, 2))

def slide_template_go(m: U32) -> String:
  match m:
    case 0: "keynote"
    case 1: "retro"
    case 2: "grid"
    case _: "chalk"

def slide_template_for(+round: U32, +s_num: U32) -> String:
  slide_template_go(U32.mod(U32.add(round, s_num), 4))

def handle_react(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +rkind = String.to_lower(String.trim(J.get_str(payload, "kind", "")))
  +pres_id = U.kv_get(kv, "presenter_id", player_id_at_mod(players, U.u32_sub_sat(round, 1)))
  +is_pres_block = Bool.and(U32.is_gt(U.players_count(players), 2), String.eq(pid, pres_id))
  U.if_lazy(T.GameStep, is_pres_block,
    _ => U.err_step("PRESENTER_CANNOT_REACT", "The presenter cannot react to their own talk.", "Quien presenta no puede reaccionar a su propia charla.", T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, "present", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, String.eq(rkind, "cheer"),
      _ => apply_cheer(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, pid),
      _ => U.if_lazy(T.GameStep, String.eq(rkind, "groan"),
        _ => apply_groan(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, pid),
        _ => U.err_step("BAD_REACTION", "Choose cheer or groan.", "Elige aplauso o abucheo.", T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, "present", round, total_rounds, timer_ms, timer_total_ms, seed)
      )
    )
  )

def finish_vote_award(all_in: Bool, prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, votes2: List<&2, T.VoteRec>, +cursor: U32, kv: List<&2, T.KV>, players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  match all_in:
    case True{}:
      score_and_to_scoreboard(prompts, entries, votes2, cursor, kv, players, round, total_rounds, seed, lang)
    case False{}:
      U.ok_step(T.GS_SlideSabotage{prompts, entries, votes2, cursor, kv}, players, "awards", round, total_rounds, timer_ms, timer_total_ms, seed)

def commit_vote_award(prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, votes: List<&2, T.VoteRec>, +cursor: U32, kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +choice: String) -> T.GameStep:
  +votes2 = {Con{T.VoteItem{pid, round, choice, 1}, votes} : List<&2, T.VoteRec>}
  +all_in = U32.is_ge(U.count_votes_slot(votes2, round, 0), eligible_awards_voters(U.players_count(players)))
  finish_vote_award(all_in, prompts, entries, votes2, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang)

def handle_vote_award(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +payload: J.JVal) -> T.GameStep:
  +pres_id = U.kv_get(kv, "presenter_id", player_id_at_mod(players, U.u32_sub_sat(round, 1)))
  +asst_id = U.kv_get(kv, "assistant_id", player_id_at_mod(players, round))
  +can_v = is_awards_voter(pid, pres_id, asst_id, U.players_count(players))
  +choice = String.to_lower(String.trim(J.get_str(payload, "choice", "")))
  +valid = Bool.or(String.eq(choice, "presenter"), String.eq(choice, "assistant"))
  +already = U.has_voted_slot(votes, pid, round)
  U.if_lazy(T.GameStep, U.bool_not(can_v),
    _ => U.err_step("SELF_VOTE", "Presenters and assistants cannot vote in their own awards.", "Quien presenta y su asistente no pueden votar en sus premios.", T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, "awards", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, already,
      _ => U.err_step("ALREADY_VOTED", "You already voted this round.", "Ya votaste en esta ronda.", T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, "awards", round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => U.if_lazy(T.GameStep, U.bool_not(valid),
        _ => U.err_step("BAD_CHOICE", "Vote for presenter or assistant.", "Vota por presentador o asistente.", T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, "awards", round, total_rounds, timer_ms, timer_total_ms, seed),
        _ => commit_vote_award(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, choice)
      )
    )
  )

def dispatch_action(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +kind: String, +payload: J.JVal) -> T.GameStep:
  U.if_lazy(T.GameStep, String.eq(kind, "skip_timer"),
    _ => advance_phase(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, seed, lang),
    _ => U.if_lazy(T.GameStep, Bool.and(String.eq(phase, "pick_title"), String.eq(kind, "pick_title")),
      _ => handle_pick_title(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, payload),
      _ => U.if_lazy(T.GameStep, Bool.and(String.eq(phase, "present"), String.eq(kind, "pick_slide")),
        _ => handle_pick_slide(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, payload),
        _ => U.if_lazy(T.GameStep, Bool.and(String.eq(phase, "present"), String.eq(kind, "pick_visual")),
          _ => handle_pick_visual(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
          _ => U.if_lazy(T.GameStep, Bool.and(String.eq(phase, "present"), String.eq(kind, "next_slide")),
            _ => handle_next_slide(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid),
            _ => U.if_lazy(T.GameStep, Bool.and(String.eq(phase, "present"), String.eq(kind, "react")),
              _ => handle_react(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
              _ => U.if_lazy(T.GameStep, Bool.and(String.eq(phase, "awards"), String.eq(kind, "vote_award")),
                _ => handle_vote_award(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, payload),
                _ => U.err_step("BAD_ACTION", "Action not allowed right now.", "Acción no permitida ahora.", T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)
              )
            )
          )
        )
      )
    )
  )

def on_action(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, lang: T.Lang, pid: String, kind: String, payload: J.JVal) -> T.GameStep:
  match state:
    case T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}:
      dispatch_action(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case _:
      U.noop_step(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)

# --- Tick handler ---
def apply_decay_step(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +next_ms: U32, +timer_total_ms: U32, +seed: U32, +acc: U32) -> T.GameStep:
  +steps = U32.div(acc, col_decay_interval())
  +rem_acc = U32.mod(acc, col_decay_interval())
  +cur_h = SC.clamp_column_height(U.kv_get_u32(kv, "col_h", col_start()))
  +decay_amt = U32.mul(col_decay_step(), steps)
  +new_h = U.pick_u32(U32.is_gt(cur_h, col_baseline()), U.u32_max(U.u32_sub_sat(cur_h, decay_amt), col_baseline()), cur_h)
  +dropped = U.bool_not(U32.is_eq(new_h, cur_h))
  +dcnt = U32.add(U.kv_get_u32(kv, "decay_cnt", 0), steps)
  +did_tl = U32.is_ge(dcnt, 3)
  +next_dcnt = U.pick_u32(did_tl, U32.mod(dcnt, 3), dcnt)
  +cur_tl = U.kv_get(kv, "timeline", U32.show(col_start()))
  +next_tl = U.if_lazy(String, did_tl, _ => timeline_append(cur_tl, new_h), _ => cur_tl)
  +k1 = U.kv_set_u32(kv, "tick_acc", rem_acc)
  +k2 = U.kv_set_u32(k1, "decay_cnt", next_dcnt)
  +k3 = U.kv_set_u32(k2, "col_h", new_h)
  +k4 = U.kv_set(k3, "timeline", next_tl)
  +chg = Bool.or(dropped, did_tl)
  U.if_lazy(T.GameStep, chg,
    _ => U.ok_step(T.GS_SlideSabotage{prompts, entries, votes, cursor, k4}, players, "present", round, total_rounds, next_ms, timer_total_ms, seed),
    _ => U.noop_step(T.GS_SlideSabotage{prompts, entries, votes, cursor, k4}, players, "present", round, total_rounds, next_ms, timer_total_ms, seed))

def tick_present_decay(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +next_ms: U32, +timer_total_ms: U32, +seed: U32, +dt_ms: U32) -> T.GameStep:
  +acc = U32.add(U.kv_get_u32(kv, "tick_acc", 0), dt_ms)
  U.if_lazy(T.GameStep, U32.is_ge(acc, col_decay_interval()),
    _ => apply_decay_step(prompts, entries, votes, cursor, kv, players, round, total_rounds, next_ms, timer_total_ms, seed, acc),
    _ => U.noop_step(T.GS_SlideSabotage{prompts, entries, votes, cursor, U.kv_set_u32(kv, "tick_acc", acc)}, players, "present", round, total_rounds, next_ms, timer_total_ms, seed))

def tick_go(is_active: Bool, hit_zero: Bool, +prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +next_ms: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +dt_ms: U32) -> T.GameStep:
  match is_active hit_zero:
    case False{} _:
      U.noop_step(T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)
    case True{} True{}:
      advance_phase(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, seed, lang)
    case True{} False{}:
      U.if_lazy(T.GameStep, String.eq(phase, "present"),
        _ => tick_present_decay(prompts, entries, votes, cursor, kv, players, round, total_rounds, next_ms, timer_total_ms, seed, dt_ms),
        _ => U.noop_step(T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, next_ms, timer_total_ms, seed))

def on_tick(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, lang: T.Lang, dt_ms: U32) -> T.GameStep:
  match state:
    case T.GS_SlideSabotage{prompts, entries, votes, cursor, kv}:
      +p = phase
      +tm = timer_ms
      +dt = dt_ms
      +is_active = Bool.and(U.bool_not(String.eq(p, "gameover")), U32.is_gt(tm, 0))
      +next_ms = U.u32_sub_sat(tm, dt)
      tick_go(is_active, U32.is_zero(next_ms), prompts, entries, votes, cursor, kv, players, p, round, total_rounds, next_ms, tm, timer_total_ms, seed, lang, dt)
    case _:
      U.noop_step(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)

# --- JSON View rendering ---
def title_str_at(prompts: List<&2, T.PromptRef>, +idx: U32, +lang: T.Lang) -> String:
  U.prompt_text(get_title_ref(prompts, idx), lang)

def slide_choice_json(prompts: List<&2, T.PromptRef>, +base: U32, +i: U32, +lang: T.Lang) -> String:
  cap = U.prompt_text(get_slide_ref(prompts, U32.add(base, i)), lang)
  J.obj([
    J.field_u32("idx", i),
    J.field_str("caption", cap)
  ])

def pref_tag(p: T.PromptRef) -> String:
  match p:
    case T.PRef{_, _, _, _, _, _, _, _, _, tag}: tag

def visual_image_of(+vr: T.PromptRef, +lang: T.Lang) -> String:
  +s = U.prompt_sub(vr, lang)
  +e = U.prompt_extra(vr, lang)
  +tg = pref_tag(vr)
  U.if_lazy(String, String.starts_with(s, "/custom_media/"),
    _ => s,
    _ => U.if_lazy(String, String.starts_with(e, "/custom_media/"),
      _ => e,
      _ => U.if_lazy(String, String.starts_with(tg, "img:/custom_media/"),
        _ => String.drop(tg, 4n),
        _ => "")))

def visual_choice_json(prompts: List<&2, T.PromptRef>, +base: U32, +i: U32, +lang: T.Lang) -> String:
  +vr = get_visual_ref(prompts, U32.add(base, i))
  +img = visual_image_of(vr, lang)
  +base_fields = {[
    J.field_u32("idx", i),
    J.field_str("emoji", U.prompt_sub(vr, lang)),
    J.field_str("label", U.prompt_text(vr, lang))
  ] : List<&2, String>}
  J.obj(U.if_lazy(List<&2, String>, String.is_empty(img),
    _ => base_fields,
    _ => Con{J.field_str("image", img), base_fields}))

def render_pick_title(+prompts: List<&2, T.PromptRef>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +lang: T.Lang, is_tv: Bool, +viewer_id: String) -> String:
  +pres_id = U.kv_get(kv, "presenter_id", player_id_at_mod(players, U.u32_sub_sat(round, 1)))
  +asst_id = U.kv_get(kv, "assistant_id", player_id_at_mod(players, round))
  +is_pres = Bool.and(U.bool_not(is_tv), Bool.and(U.bool_not(String.is_empty(viewer_id)), String.eq(viewer_id, pres_id)))
  +tb = title_base(round)
  titles = J.str_list([
    title_str_at(prompts, tb, lang),
    title_str_at(prompts, U32.add(tb, 1), lang),
    title_str_at(prompts, U32.add(tb, 2), lang)
  ])
  J.obj([
    J.field_str("presenter_id", pres_id),
    J.field_str("presenter_name", U.player_name(players, pres_id)),
    J.field_str("assistant_id", asst_id),
    J.field_str("assistant_name", U.player_name(players, asst_id)),
    J.field_bool("is_presenter", is_pres),
    J.field("titles", titles)
  ])

def parse_u32_def(m: Maybe<&2, U32>, defv: U32) -> U32:
  match m:
    case None{}: defv
    case Some{n}: n

def last_react_json_parts(parts: List<&2, String>) -> String:
  match parts:
    case Con{pid, Con{nm, Con{kind, Con{seq_s, Nil{}}}}}:
      J.obj([
        J.field_str("id", pid),
        J.field_str("name", nm),
        J.field_str("kind", kind),
        J.field_u32("seq", parse_u32_def(U32.read(seq_s), 0))
      ])
    case _:
      "{}"

def last_react_json(+kv: List<&2, T.KV>) -> String:
  +raw = U.kv_get(kv, "last_react", "")
  U.if_lazy(String, String.is_empty(raw),
    _ => "{}",
    _ => last_react_json_parts(U.split_pipe(raw)))

def voter_stats_go(ps: List<&2, T.Player>, +kv: List<&2, T.KV>) -> List<&2, String>:
  match ps:
    case Nil{}: Nil{}
    case Con{T.PlayerRec{+pid, nm, _, _, _, _, _}, t}:
      +c = U.kv_get_u32(kv, "vstat_" ++ pid ++ "_c", 0)
      +g = U.kv_get_u32(kv, "vstat_" ++ pid ++ "_g", 0)
      +has_any = U32.is_gt(U32.add(c, g), 0)
      +rest = voter_stats_go(t, kv)
      U.if_lazy(List<&2, String>, has_any,
        _ => Con{J.obj([
          J.field_str("id", pid),
          J.field_str("name", nm),
          J.field_u32("cheers", c),
          J.field_u32("groans", g)
        ]), rest},
        _ => rest)

def top_voter_name(ps: List<&2, T.Player>, +kv: List<&2, T.KV>, +suffix: String, +best_v: U32, +best_n: String) -> String:
  match ps:
    case Nil{}: best_n
    case Con{T.PlayerRec{+pid, +nm, _, _, _, _, _}, t}:
      +v = U.kv_get_u32(kv, "vstat_" ++ pid ++ suffix, 0)
      +better = U32.is_gt(v, best_v)
      top_voter_name(t, kv, suffix, U.pick_u32(better, v, best_v), U.pick_str(better, nm, best_n))

def slide_captions_json(+kv: List<&2, T.KV>) -> String:
  J.str_list([
    U.kv_get(kv, "slide_cap_0", ""),
    U.kv_get(kv, "slide_cap_1", ""),
    U.kv_get(kv, "slide_cap_2", "")
  ])

def render_present_finish(+pres_id: String, +asst_id: String, is_pres: Bool, is_asst: Bool, talk_title: String, s_num: U32, cur_slide: String, s_choices: String, v_choices: String, +slide_tpl: String, +next_preview: String, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, pts: U32 & U32) -> String:
  (p_pts, a_pts) = pts
  +col_h = SC.clamp_column_height(U.kv_get_u32(kv, "col_h", col_start()))
  +peak_h = SC.clamp_column_height(U.kv_get_u32(kv, "peak_h", col_h))
  +tl_arr = csv_to_json_arr(U.kv_get(kv, "timeline", U32.show(col_start())))
  +marks_arr = csv_to_json_arr(U.kv_get(kv, "slide_marks", "0"))
  J.obj([
    J.field_str("presenter_id", pres_id),
    J.field_str("presenter_name", U.player_name(players, pres_id)),
    J.field_str("assistant_id", asst_id),
    J.field_str("assistant_name", U.player_name(players, asst_id)),
    J.field_bool("is_presenter", is_pres),
    J.field_bool("is_assistant", is_asst),
    J.field_str("talk_title", talk_title),
    J.field_str("slide_template", slide_tpl),
    J.field_str("next_slide_preview", next_preview),
    J.field_u32("slide_num", s_num),
    J.field_u32("total_slides", total_slides_const()),
    J.field("current_slide", cur_slide),
    J.field("slide_choices", s_choices),
    J.field("visual_choices", v_choices),
    J.field_u32("cheers", U.kv_get_u32(kv, "cheers", 0)),
    J.field_u32("groans", U.kv_get_u32(kv, "groans", 0)),
    J.field_u32("column_height", col_h),
    J.field_u32("peak_height", peak_h),
    J.field_u32("column_tier", SC.slide_column_tier(col_h)),
    J.field_u32("peak_tier", SC.slide_column_tier(peak_h)),
    J.field_bool("off_the_charts", U32.is_gt(peak_h, 100)),
    J.field("timeline", tl_arr),
    J.field("slide_marks", marks_arr),
    J.field("slide_captions", slide_captions_json(kv)),
    J.field("last_react", last_react_json(kv)),
    J.field("voter_stats", J.arr(voter_stats_go(players, kv))),
    J.field_str("top_fan_name", top_voter_name(players, kv, "_c", 0, "")),
    J.field_str("top_critic_name", top_voter_name(players, kv, "_g", 0, "")),
    J.field_u32("presenter_pts", p_pts),
    J.field_u32("assistant_pts", a_pts)
  ])

def render_present(+prompts: List<&2, T.PromptRef>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  +pres_id = U.kv_get(kv, "presenter_id", player_id_at_mod(players, U.u32_sub_sat(round, 1)))
  +asst_id = U.kv_get(kv, "assistant_id", player_id_at_mod(players, round))
  +not_empty_v = U.bool_not(String.is_empty(viewer_id))
  +is_pres = Bool.and(U.bool_not(is_tv), Bool.and(not_empty_v, String.eq(viewer_id, pres_id)))
  +is_asst = Bool.and(U.bool_not(is_tv), Bool.and(not_empty_v, String.eq(viewer_id, asst_id)))
  +t_idx = U32.mod(U.kv_get_u32(kv, "talk_title_idx", 0), 3)
  +talk_title = title_str_at(prompts, U32.add(title_base(round), t_idx), lang)
  +s_num = U.u32_clamp(cursor, 1, total_slides_const())
  +slide_tpl = slide_template_for(round, s_num)
  +show_next = Bool.and(is_asst, U32.is_lt(s_num, total_slides_const()))
  +next_preview = U.if_lazy(String, show_next, _ => slide_cap_text(prompts, round, U32.add(s_num, 1), 0, lang), _ => "")
  +sb = slide_base(round, s_num)
  +vb = visual_base(round, s_num)
  +cs_idx = U32.mod(U.kv_get_u32(kv, "cur_slide_idx", 0), slide_choices_count())
  +cv_idx = U32.mod(U.kv_get_u32(kv, "cur_visual_idx", 0), slide_choices_count())
  +cur_cap = U.prompt_text(get_slide_ref(prompts, U32.add(sb, cs_idx)), lang)
  +cur_vis = get_visual_ref(prompts, U32.add(vb, cv_idx))
  +cur_emoji = U.prompt_sub(cur_vis, lang)
  +cur_motif = sanitize_motif(U.prompt_extra(cur_vis, lang))
  +cur_img = visual_image_of(cur_vis, lang)
  +cur_base = {[
    J.field_str("caption", cur_cap),
    J.field_str("emoji", cur_emoji),
    J.field_str("motif", cur_motif),
    J.field_u32("visual_idx", cv_idx)
  ] : List<&2, String>}
  cur_slide = J.obj(U.if_lazy(List<&2, String>, String.is_empty(cur_img),
    _ => cur_base,
    _ => Con{J.field_str("image", cur_img), cur_base}))
  s_choices = J.arr([
    slide_choice_json(prompts, sb, 0, lang),
    slide_choice_json(prompts, sb, 1, lang),
    slide_choice_json(prompts, sb, 2, lang),
    slide_choice_json(prompts, sb, 3, lang)
  ])
  v_choices = J.arr([
    visual_choice_json(prompts, vb, 0, lang),
    visual_choice_json(prompts, vb, 1, lang),
    visual_choice_json(prompts, vb, 2, lang),
    visual_choice_json(prompts, vb, 3, lang)
  ])
  render_present_finish(pres_id, asst_id, is_pres, is_asst, talk_title, s_num, cur_slide, s_choices, v_choices, slide_tpl, next_preview, kv, players, calc_award_pts(votes, kv, round))

def render_awards_finish(+pres_id: String, +asst_id: String, talk_title: String, can_vote: Bool, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, pts: U32 & U32) -> String:
  (p_pts, a_pts) = pts
  +col_h = SC.clamp_column_height(U.kv_get_u32(kv, "col_h", col_start()))
  +peak_h = SC.clamp_column_height(U.kv_get_u32(kv, "peak_h", col_h))
  +tl_arr = csv_to_json_arr(U.kv_get(kv, "timeline", U32.show(col_start())))
  +marks_arr = csv_to_json_arr(U.kv_get(kv, "slide_marks", "0"))
  J.obj([
    J.field_str("presenter_name", U.player_name(players, pres_id)),
    J.field_str("assistant_name", U.player_name(players, asst_id)),
    J.field_str("talk_title", talk_title),
    J.field_u32("cheers", U.kv_get_u32(kv, "cheers", 0)),
    J.field_u32("groans", U.kv_get_u32(kv, "groans", 0)),
    J.field_u32("column_height", col_h),
    J.field_u32("peak_height", peak_h),
    J.field_u32("column_tier", SC.slide_column_tier(col_h)),
    J.field_u32("peak_tier", SC.slide_column_tier(peak_h)),
    J.field_bool("off_the_charts", U32.is_gt(peak_h, 100)),
    J.field("timeline", tl_arr),
    J.field("slide_marks", marks_arr),
    J.field("slide_captions", slide_captions_json(kv)),
    J.field("last_react", last_react_json(kv)),
    J.field("voter_stats", J.arr(voter_stats_go(players, kv))),
    J.field_str("top_fan_name", top_voter_name(players, kv, "_c", 0, "")),
    J.field_str("top_critic_name", top_voter_name(players, kv, "_g", 0, "")),
    J.field_u32("presenter_pts", p_pts),
    J.field_u32("assistant_pts", a_pts),
    J.field_bool("can_vote", can_vote)
  ])

def render_awards(+prompts: List<&2, T.PromptRef>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +lang: T.Lang, is_tv: Bool, +viewer_id: String) -> String:
  +pres_id = U.kv_get(kv, "presenter_id", player_id_at_mod(players, U.u32_sub_sat(round, 1)))
  +asst_id = U.kv_get(kv, "assistant_id", player_id_at_mod(players, round))
  +t_idx = U32.mod(U.kv_get_u32(kv, "talk_title_idx", 0), 3)
  +talk_title = title_str_at(prompts, U32.add(title_base(round), t_idx), lang)
  +elig = is_awards_voter(viewer_id, pres_id, asst_id, U.players_count(players))
  +can_vote = Bool.and(U.bool_not(is_tv), Bool.and(elig, U.bool_not(U.has_voted_slot(votes, viewer_id, round))))
  render_awards_finish(pres_id, asst_id, talk_title, can_vote, kv, players, calc_award_pts(votes, kv, round))

def render_view_go(+prompts: List<&2, T.PromptRef>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  U.if_lazy(String, String.eq(phase, "pick_title"),
    _ => render_pick_title(prompts, kv, players, round, lang, is_tv, viewer_id),
    _ => U.if_lazy(String, String.eq(phase, "present"),
      _ => render_present(prompts, votes, cursor, kv, players, round, lang, is_tv, viewer_id),
      _ => U.if_lazy(String, String.eq(phase, "awards"),
        _ => render_awards(prompts, votes, kv, players, round, lang, is_tv, viewer_id),
        _ => U.render_scoreboard(players, U.lang_text(lang, "Slide Sabotage", "Slide Sabotage"), U.kv_get(kv, "last_note", ""))
      )
    )
  )

def render_view(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, lang: T.Lang, is_tv: Bool, viewer_id: String) -> String:
  match state:
    case T.GS_SlideSabotage{prompts, _, votes, cursor, kv}:
      render_view_go(prompts, votes, cursor, kv, players, phase, round, lang, is_tv, viewer_id)
    case _:
      U.render_scoreboard(players, U.lang_text(lang, "Slide Sabotage", "Slide Sabotage"), "")

def has_submitted(state: T.GameState, phase: String, pid: String) -> Bool:
  match state:
    case T.GS_SlideSabotage{_, _, votes, _, kv}:
      +p = phase
      +r = U.kv_get_u32(kv, "round", 1)
      U.if_lazy(Bool, String.eq(p, "awards"),
        _ => U.has_voted_slot(votes, pid, r),
        _ => False{}
      )
    case _:
      False{}
