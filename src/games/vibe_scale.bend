# src/games/vibe_scale.bend — Game 4: Vibe Scale (Escala de Vibra)
import Base
import ../types.bend as T
import ../json.bend as J
import ../util.bend as U

# --- Constants ---
def total_rounds_val() -> U32: 3
def timer_create_ms() -> U32: 60000
def timer_guess_ms() -> U32: 25000
def timer_reveal_ms() -> U32: 7000
def timer_board_ms() -> U32: 6000
def max_drawing_chars() -> U32: 10240
def max_clue_chars() -> U32: 140
def off_w10() -> U32: 1000
def off_d10() -> U32: 2000
def off_100() -> U32: 3000

# --- Built-in fallbacks (used only if prompt bank lacks a tag bucket) ---
def fallback_w10() -> List<&2, T.PromptItem>:
  [
    T.PItem{"vs_fw1", "An excuse for arriving late", "Una excusa para llegar tarde", "Totally believable|Absolute sci-fi", "Totalmente creíble|Pura ciencia ficción", "", "", "write10"},
    T.PItem{"vs_fw2", "A pizza topping", "Un ingrediente para pizza", "Delicious classic|Call the food police", "Clásico delicioso|Policía culinaria", "", "", "write10"},
    T.PItem{"vs_fw3", "A gift for your boss", "Un regalo para tu jefe", "Safe & polite|Instant HR meeting", "Seguro y amable|Cita con RH", "", "", "write10"},
    T.PItem{"vs_fw4", "A movie theater snack", "Una botana para el cine", "Silent & sneaky|Wakes the whole room", "Silenciosa|Despierta a toda la sala", "", "", "write10"}
  ]

def fallback_d10() -> List<&2, T.PromptItem>:
  [
    T.PItem{"vs_fd1", "Draw a creature's spookiness", "Dibuja qué tanto miedo da una criatura", "Cuddly plushie|Run for the hills", "Peluche tierno|Corre por tu vida", "", "", "draw10"},
    T.PItem{"vs_fd2", "Draw a hat's fancy factor", "Dibuja qué tan elegante es un sombrero", "Mowing the lawn|Royal gala ready", "Cortar el pasto|Gala de la realeza", "", "", "draw10"},
    T.PItem{"vs_fd3", "Draw a weather forecast", "Dibuja el pronóstico del clima", "Picnic perfection|Stay indoors forever", "Día de parque|No salgas ni a la esquina", "", "", "draw10"},
    T.PItem{"vs_fd4", "Draw a robot's helpfulness", "Dibuja qué tan útil es un robot", "Barely blinks|Runs the whole house", "Apenas parpadea|Controla toda la casa", "", "", "draw10"}
  ]

def fallback_100() -> List<&2, T.PromptItem>:
  [
    T.PItem{"vs_f1", "A chili pepper heat rating", "Qué tanto pica una salsa", "0% Plain milk|100% Volcanic lava", "0% Leche tibia|100% Lava volcánica", "", "", "write100"},
    T.PItem{"vs_f2", "Draw a battery meter metaphor", "Dibuja una metáfora de energía", "0% Completely flat|100% Supercharged", "0% Agotado|100% Supercargado", "", "", "draw100"},
    T.PItem{"vs_f3", "A vacation relaxation meter", "Nivel de relajación en vacaciones", "0% Missed flight|100% Hammock bliss", "0% Vuelo perdido|100% Hamaca eterna", "", "", "write100"},
    T.PItem{"vs_f4", "Draw a volume level", "Dibuja un nivel de volumen", "0% Library whisper|100% Stadium speakers", "0% Susurro|100% Bocinas de estadio", "", "", "draw100"}
  ]

def ensure_bucket(xs: List<&2, T.PromptItem>, fb: List<&2, T.PromptItem>) -> List<&2, T.PromptItem>:
  match xs:
    case Nil{}: fb
    case Con{h, t}: Con{h, t}

def append_items(a: List<&2, T.PromptItem>, b: List<&2, T.PromptItem>) -> List<&2, T.PromptItem>:
  match a:
    case Nil{}: b
    case Con{h, t}: Con{h, append_items(t, b)}

def append_refs(a: List<&2, T.PromptRef>, b: List<&2, T.PromptRef>) -> List<&2, T.PromptRef>:
  match a:
    case Nil{}: b
    case Con{h, t}: Con{h, append_refs(t, b)}

def safe_mod(+a: U32, +b: U32) -> U32:
  U.pick_u32(U32.is_zero(b), 0, U32.mod(a, b))

def safe_div(+a: U32, +b: U32) -> U32:
  U.pick_u32(U32.is_zero(b), 0, U32.div(a, b))

def safe_take_chars(fuel: Nat, s: String) -> String:
  match fuel s:
    case 0n _:
      SNil{}
    case 1n+p SNil{}:
      SNil{}
    case 1n+p SCon{c, t}:
      SCon{c, safe_take_chars(p, t)}

def cap_text(s: String, max_len: U32) -> String:
  safe_take_chars(U32.to_nat(max_len), String.trim(s))

def unwrap_u32(m: Maybe<&2, U32>, defv: U32) -> U32:
  match m:
    case None{}: defv
    case Some{n}: n

# --- Round Mode & Scale Helpers ---
def round_max_scale(+round: U32) -> U32:
  U.pick_u32(U32.is_ge(round, 3), 100, 10)

def prompt_mode_for_round(+round: U32, tag: String) -> String:
  r3 = U.pick_str(String.starts_with(tag, "draw"), "draw", "write")
  U.pick_str(U32.is_eq(round, 1), "write", U.pick_str(U32.is_eq(round, 2), "draw", r3))

def bucket_offset_for_round(+round: U32) -> U32:
  U.pick_u32(U32.is_eq(round, 1), off_w10(), U.pick_u32(U32.is_eq(round, 2), off_d10(), off_100()))

def target_kv_key(round: U32, slot: U32) -> String:
  "tgt_" ++ U32.show(round) ++ "_" ++ U32.show(slot)

def bonus_kv_key(round: U32, slot: U32) -> String:
  "ab_" ++ U32.show(round) ++ "_" ++ U32.show(slot)

def split_labels(pr: T.PromptRef, +lang: T.Lang) -> String & String:
  +parts = U.split_pipe(U.prompt_sub(pr, lang))
  +lo_raw = String.trim(U.list_get_u32(String, parts, 0, ""))
  +hi_raw = String.trim(U.list_get_u32(String, parts, 1, ""))
  lo = U.pick_str(String.is_empty(lo_raw), U.lang_text(lang, "Low", "Bajo"), lo_raw)
  hi = U.pick_str(String.is_empty(hi_raw), U.lang_text(lang, "High", "Alto"), hi_raw)
  (lo, hi)

# --- Deck Construction & Dealing ---
def build_refs(ps: List<&2, T.PromptItem>, +idx: U32) -> List<&2, T.PromptRef>:
  match ps:
    case Nil{}:
      Nil{}
    case Con{p, t}:
      Con{U.prompt_item_to_ref(p, idx, "", ""), build_refs(t, U32.add(idx, 1))}

def keep_ref_if(keep: Bool, pr: T.PromptRef, rest: List<&2, T.PromptRef>) -> List<&2, T.PromptRef>:
  match keep:
    case True{}: Con{pr, rest}
    case False{}: rest

def extract_reserve(prompts: List<&2, T.PromptRef>) -> List<&2, T.PromptRef>:
  match prompts:
    case Nil{}:
      Nil{}
    case Con{T.PRef{+idx, p1, p2, en, es, se, ss, ee, es2, tag}, t}:
      keep_ref_if(U32.is_ge(idx, off_w10()), T.PRef{idx, p1, p2, en, es, se, ss, ee, es2, tag}, extract_reserve(t))

def count_bucket(reserve: List<&2, T.PromptRef>, +lo: U32, +hi: U32, +acc: U32) -> U32:
  match reserve:
    case Nil{}:
      acc
    case Con{T.PRef{+idx, _, _, _, _, _, _, _, _, _}, t}:
      in_b = Bool.and(U32.is_ge(idx, lo), U32.is_lt(idx, hi))
      count_bucket(t, lo, hi, U.pick_u32(in_b, U32.add(acc, 1), acc))

def bucket_len(reserve: List<&2, T.PromptRef>, round: U32) -> U32:
  +base = bucket_offset_for_round(round)
  U.u32_max(count_bucket(reserve, base, U32.add(base, 1000), 0), 1)

def copy_ref_as_slot(pr: T.PromptRef, slot: U32, owner: String) -> T.PromptRef:
  match pr:
    case T.PRef{_, _, _, en, es, se, ss, ee, es2, tag}:
      T.PRef{slot, owner, "", en, es, se, ss, ee, es2, tag}

def default_ref(+round: U32, +slot: U32, +owner: String) -> T.PromptRef:
  U.if_lazy(
    T.PromptRef,
    U32.is_ge(round, 3),
    _ => T.PRef{slot, owner, "", "A vibe check", "Una prueba de vibra", "0% Chill|100% Wild", "0% Tranqui|100% Intenso", "", "", "write100"},
    _ => T.PRef{slot, owner, "", "An everyday vibe", "Una vibra cotidiana", "Low|High", "Bajo|Alto", "", "", U.pick_str(U32.is_eq(round, 2), "draw10", "write10")}
  )

def unwrap_ref_or_default(m: Maybe<&2, T.PromptRef>, round: U32, slot: U32, owner: String) -> T.PromptRef:
  match m:
    case None{}: default_ref(round, slot, owner)
    case Some{pr}: copy_ref_as_slot(pr, slot, owner)

def roll_target_finish(res: U32 & U32, is_100: Bool) -> U32 & U32:
  (s2, +r) = res
  (s2, U.pick_u32(is_100, r, U32.add(r, 1)))

def roll_target(seed: U32, round: U32) -> U32 & U32:
  +is_100 = U32.is_ge(round, 3)
  bound = U.pick_u32(is_100, 101, 10)
  roll_target_finish(U.rand_range(seed, bound), is_100)

def deal_round_cons(
  head: T.PromptRef,
  rest: U32 & List<&2, T.PromptRef> & List<&2, T.KV>
) -> U32 & List<&2, T.PromptRef> & List<&2, T.KV>:
  (sf, rs, kvf) = rest
  (sf, Con{head, rs}, kvf)

def deal_round_seed_kv(
  res_t: U32 & U32,
  round: U32,
  i: U32,
  kv: List<&2, T.KV>
) -> U32 & List<&2, T.KV>:
  (s2, tgt) = res_t
  (s2, U.kv_set_u32(kv, target_kv_key(round, i), tgt))

def deal_refs_go(
  fuel: Nat,
  +i: U32,
  +start: U32,
  +n: U32,
  +round: U32,
  +base: U32,
  +blen: U32,
  +ids: List<&2, String>,
  +reserve: List<&2, T.PromptRef>
) -> List<&2, T.PromptRef>:
  match fuel:
    case 0n:
      Nil{}
    case 1n+p:
      +pi = safe_mod(U32.add(start, i), U.u32_max(n, 1))
      pid = U.list_get_u32(String, ids, pi, "")
      idx = U32.add(base, safe_mod(U32.add(start, i), blen))
      head_ref = unwrap_ref_or_default(U.find_prompt_idx(reserve, idx), round, i, pid)
      Con{head_ref, deal_refs_go(p, U32.add(i, 1), start, n, round, base, blen, ids, reserve)}

def deal_round_seed_pair(sk: U32 & List<&2, T.KV>, +round: U32, i: U32) -> U32 & List<&2, T.KV>:
  (seed, kv) = sk
  deal_round_seed_kv(roll_target(seed, round), round, i, kv)

def deal_targets_go(
  fuel: Nat,
  sk: U32 & List<&2, T.KV>,
  +i: U32,
  +round: U32
) -> U32 & List<&2, T.KV>:
  match fuel:
    case 0n:
      sk
    case 1n+p:
      deal_targets_go(p, deal_round_seed_pair(sk, round, i), U32.add(i, 1), round)

def deal_round_finish(
  active: List<&2, T.PromptRef>,
  tk: U32 & List<&2, T.KV>,
  tc: U32
) -> U32 & List<&2, T.PromptRef> & List<&2, T.KV>:
  (sf, kvf) = tk
  (sf, active, U.kv_set_u32(kvf, "turn_cnt", tc))

def deal_round_go(
  +n: U32,
  +round: U32,
  +base: U32,
  +blen: U32,
  ids: List<&2, String>,
  reserve: List<&2, T.PromptRef>,
  kv: List<&2, T.KV>,
  seed: U32
) -> U32 & List<&2, T.PromptRef> & List<&2, T.KV>:
  +tc = U.u32_min(n, 6)
  +start = safe_mod(U32.mul(U.u32_sub_sat(round, 1), 6), U.u32_max(n, 1))
  +fuel = U32.to_nat(tc)
  active = deal_refs_go(fuel, 0, start, n, round, base, blen, ids, reserve)
  deal_round_finish(active, deal_targets_go(fuel, (seed, kv), 0, round), tc)

def init_finish(res: U32 & List<&2, T.PromptRef> & List<&2, T.KV>, reserve: List<&2, T.PromptRef>) -> T.GameInit:
  (sf, active, kvf) = res
  all_prompts = append_refs(active, reserve)
  T.GInit{T.GS_VibeScale{all_prompts, Nil{}, Nil{}, 0, kvf}, "create", 1, total_rounds_val(), timer_create_ms(), timer_create_ms(), sf}

def init_step4(
  shuffled_100: U32 & List<&2, T.PromptItem>,
  w10_refs: List<&2, T.PromptRef>,
  d10_refs: List<&2, T.PromptRef>,
  players: List<&2, T.Player>
) -> T.GameInit:
  (s3, p100) = shuffled_100
  r100 = build_refs(p100, off_100())
  +reserve = append_refs(w10_refs, append_refs(d10_refs, r100))
  +ids = U.player_ids(players)
  n = U.list_len_u32(String, ids)
  blen = bucket_len(reserve, 1)
  init_finish(deal_round_go(n, 1, off_w10(), blen, ids, reserve, Nil{}, s3), reserve)

def init_step3(
  shuffled_d10: U32 & List<&2, T.PromptItem>,
  w10_refs: List<&2, T.PromptRef>,
  p100: List<&2, T.PromptItem>,
  players: List<&2, T.Player>
) -> T.GameInit:
  (s2, pd10) = shuffled_d10
  d10_refs = build_refs(pd10, off_d10())
  init_step4(U.shuffle_prompts(p100, s2), w10_refs, d10_refs, players)

def init_step2(
  shuffled_w10: U32 & List<&2, T.PromptItem>,
  pd10: List<&2, T.PromptItem>,
  p100: List<&2, T.PromptItem>,
  players: List<&2, T.Player>
) -> T.GameInit:
  (s1, pw10) = shuffled_w10
  w10_refs = build_refs(pw10, off_w10())
  init_step3(U.shuffle_prompts(pd10, s1), w10_refs, p100, players)

# --- Required export 1: init ---
def init(players: List<&2, T.Player>, +prompts: List<&2, T.PromptItem>, seed: U32) -> T.GameInit:
  w10 = ensure_bucket(U.filter_prompts_tag(prompts, "write10"), fallback_w10())
  d10 = ensure_bucket(U.filter_prompts_tag(prompts, "draw10"), fallback_d10())
  w100 = U.filter_prompts_tag(prompts, "write100")
  d100 = U.filter_prompts_tag(prompts, "draw100")
  p100 = ensure_bucket(append_items(w100, d100), fallback_100())
  init_step2(U.shuffle_prompts(w10, seed), d10, p100, players)

# --- Lookup Helpers ---
def find_owner_prompt(prompts: List<&2, T.PromptRef>, +pid: String) -> Maybe<&2, T.PromptRef>:
  match prompts:
    case Nil{}:
      None{}
    case Con{T.PRef{+idx, +p1, p2, en, es, se, ss, ee, es2, tag}, t}:
      hit = Bool.and(U32.is_lt(idx, off_w10()), String.eq(p1, pid))
      U.if_lazy(
        Maybe<&2, T.PromptRef>,
        hit,
        _ => Some{T.PRef{idx, p1, p2, en, es, se, ss, ee, es2, tag}},
        _ => find_owner_prompt(t, pid)
      )

def has_entry_owner(entries: List<&2, T.Entry>, +pid: String) -> Bool:
  match entries:
    case Nil{}:
      False{}
    case Con{T.EntryRec{_, ow, _, _, _, _, _}, t}:
      U.bool_or_lazy(String.eq(ow, pid), _ => has_entry_owner(t, pid))

def count_all_entries(entries: List<&2, T.Entry>) -> U32:
  U.list_len_u32(T.Entry, entries)

def find_entry_slot(entries: List<&2, T.Entry>, +slot: U32) -> Maybe<&2, T.Entry>:
  match entries:
    case Nil{}:
      None{}
    case Con{T.EntryRec{id, ow, +s, tx, t2, num, fl}, t}:
      U.if_lazy(
        Maybe<&2, T.Entry>,
        U32.is_eq(s, slot),
        _ => Some{T.EntryRec{id, ow, s, tx, t2, num, fl}},
        _ => find_entry_slot(t, slot)
      )

def slot_author_id(mp: Maybe<&2, T.PromptRef>) -> String:
  match mp:
    case None{}: ""
    case Some{T.PRef{_, p1, _, _, _, _, _, _, _, _}}: p1

def slot_tag(mp: Maybe<&2, T.PromptRef>) -> String:
  match mp:
    case None{}: "write10"
    case Some{T.PRef{_, _, _, _, _, _, _, _, _, tag}}: tag

def slot_text_val(mp: Maybe<&2, T.PromptRef>, lang: T.Lang) -> String:
  match mp:
    case None{}: U.lang_text(lang, "A vibe check", "Una prueba de vibra")
    case Some{pr}: U.prompt_text(pr, lang)

def entry_clue_text(me: Maybe<&2, T.Entry>, fallback: String) -> String:
  match me:
    case None{}: fallback
    case Some{T.EntryRec{_, _, _, tx, _, _, _}}: tx

def entry_clue_drawing(me: Maybe<&2, T.Entry>) -> String:
  match me:
    case None{}: ""
    case Some{T.EntryRec{_, _, _, _, t2, _, _}}: t2

# --- Scoring ---
def points_for_diff(+diff: U32, max_scale: U32) -> U32:
  p10 = U.pick_u32(
    U32.is_zero(diff),
    1000,
    U.pick_u32(
      U32.is_eq(diff, 1),
      700,
      U.pick_u32(U32.is_eq(diff, 2), 400, U.pick_u32(U32.is_eq(diff, 3), 150, 0))
    )
  )
  p100 = U.pick_u32(
    U32.is_le(diff, 5),
    1000,
    U.pick_u32(
      U32.is_le(diff, 12),
      700,
      U.pick_u32(U32.is_le(diff, 20), 400, U.pick_u32(U32.is_le(diff, 30), 150, 0))
    )
  )
  U.pick_u32(U32.is_eq(max_scale, 100), p100, p10)

def score_votes_cons(
  head: T.VoteRec,
  rest: List<&2, T.VoteRec> & List<&2, T.Player> & U32 & U32
) -> List<&2, T.VoteRec> & List<&2, T.Player> & U32 & U32:
  (vs, ps, sp, ct) = rest
  (Con{head, vs}, ps, sp, ct)

def score_votes_go(
  votes: List<&2, T.VoteRec>,
  +cursor: U32,
  +target: U32,
  +max_scale: U32,
  +players: List<&2, T.Player>,
  +sum_pts: U32,
  +cnt: U32
) -> List<&2, T.VoteRec> & List<&2, T.Player> & U32 & U32:
  match votes:
    case Nil{}:
      (Nil{}, players, sum_pts, cnt)
    case Con{T.VoteItem{+voter, +slot, ch, +val}, t}:
      +is_cur = U32.is_eq(slot, cursor)
      +pts = points_for_diff(U.u32_abs_diff(val, target), max_scale)
      next_item = U.pick_a(T.VoteRec, is_cur, T.VoteItem{voter, slot, U32.show(pts), val}, T.VoteItem{voter, slot, ch, val})
      next_ps = U.if_lazy(List<&2, T.Player>, is_cur, _ => U.add_score(players, voter, pts), _ => players)
      next_sum = U.pick_u32(is_cur, U32.add(sum_pts, pts), sum_pts)
      next_cnt = U.pick_u32(is_cur, U32.add(cnt, 1), cnt)
      score_votes_cons(next_item, score_votes_go(t, cursor, target, max_scale, next_ps, next_sum, next_cnt))

def finish_score_reveal(
  scored: List<&2, T.VoteRec> & List<&2, T.Player> & U32 & U32,
  prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  +cursor: U32,
  kv: List<&2, T.KV>,
  +author_id: String,
  +round: U32,
  total_rounds: U32,
  seed: U32
) -> T.GameStep:
  (next_votes, +ps_scored, sum_pts, cnt) = scored
  avg = safe_div(sum_pts, cnt)
  +author_bonus = U.u32_min(safe_div(avg, 2), 500)
  ps_final = U.if_lazy(
    List<&2, T.Player>,
    U32.is_zero(author_bonus),
    _ => ps_scored,
    _ => U.add_score(ps_scored, author_id, author_bonus)
  )
  kv1 = U.kv_set_u32(kv, bonus_kv_key(round, cursor), author_bonus)
  U.ok_step(T.GS_VibeScale{prompts, entries, next_votes, cursor, kv1}, ps_final, "reveal", round, total_rounds, timer_reveal_ms(), timer_reveal_ms(), seed)

def score_and_enter_reveal(
  +prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  votes: List<&2, T.VoteRec>,
  +cursor: U32,
  +kv: List<&2, T.KV>,
  players: List<&2, T.Player>,
  +round: U32,
  total_rounds: U32,
  seed: U32
) -> T.GameStep:
  mp = U.find_prompt_idx(prompts, cursor)
  author_id = slot_author_id(mp)
  +ms = round_max_scale(round)
  def_tgt = U.pick_u32(U32.is_eq(ms, 100), 50, 5)
  target = U.kv_get_u32(kv, target_kv_key(round, cursor), def_tgt)
  scored = score_votes_go(votes, cursor, target, ms, players, 0, 0)
  finish_score_reveal(scored, prompts, entries, cursor, kv, author_id, round, total_rounds, seed)

# --- Phase Transitions ---
def finish_next_round(
  res: U32 & List<&2, T.PromptRef> & List<&2, T.KV>,
  reserve: List<&2, T.PromptRef>,
  players: List<&2, T.Player>,
  next_round: U32,
  total_rounds: U32
) -> T.GameStep:
  (sf, active, kvf) = res
  all_prompts = append_refs(active, reserve)
  U.ok_step(T.GS_VibeScale{all_prompts, Nil{}, Nil{}, 0, kvf}, players, "create", next_round, total_rounds, timer_create_ms(), timer_create_ms(), sf)

def start_next_round(
  prompts: List<&2, T.PromptRef>,
  kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +next_round: U32,
  total_rounds: U32,
  seed: U32
) -> T.GameStep:
  +reserve = extract_reserve(prompts)
  +ids = U.player_ids(players)
  +n = U.list_len_u32(String, ids)
  +base = bucket_offset_for_round(next_round)
  blen = bucket_len(reserve, next_round)
  finish_next_round(deal_round_go(n, next_round, base, blen, ids, reserve, kv, seed), reserve, players, next_round, total_rounds)

def advance_from_reveal(
  +prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +cursor: U32,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +round: U32,
  +total_rounds: U32,
  +seed: U32
) -> T.GameStep:
  tc = U.u32_max(U.kv_get_u32(kv, "turn_cnt", U.players_count(players)), 1)
  +next_c = U32.add(cursor, 1)
  U.if_lazy(
    T.GameStep,
    U32.is_lt(next_c, tc),
    _ => U.ok_step(T.GS_VibeScale{prompts, entries, votes, next_c, kv}, players, "guess", round, total_rounds, timer_guess_ms(), timer_guess_ms(), seed),
    _ => U.ok_step(T.GS_VibeScale{prompts, entries, votes, 0, kv}, players, "scoreboard", round, total_rounds, timer_board_ms(), timer_board_ms(), seed)
  )

def advance_from_board(
  +prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +round: U32,
  +total_rounds: U32,
  +seed: U32
) -> T.GameStep:
  U.if_lazy(
    T.GameStep,
    U32.is_lt(round, total_rounds),
    _ => start_next_round(prompts, kv, players, U32.add(round, 1), total_rounds, seed),
    _ => U.ok_step(T.GS_VibeScale{prompts, entries, votes, 0, kv}, players, "gameover", round, total_rounds, 0, 0, seed)
  )

def advance_phase_go(
  +prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +cursor: U32,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +phase: String,
  +round: U32,
  +total_rounds: U32,
  +seed: U32
) -> T.GameStep:
  s3 = U.if_lazy(
    T.GameStep,
    String.eq(phase, "scoreboard"),
    _ => advance_from_board(prompts, entries, votes, kv, players, round, total_rounds, seed),
    _ => U.noop_step(T.GS_VibeScale{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, 0, 0, seed)
  )
  s2 = U.if_lazy(
    T.GameStep,
    String.eq(phase, "reveal"),
    _ => advance_from_reveal(prompts, entries, votes, cursor, kv, players, round, total_rounds, seed),
    _ => s3
  )
  s1 = U.if_lazy(
    T.GameStep,
    String.eq(phase, "guess"),
    _ => score_and_enter_reveal(prompts, entries, votes, cursor, kv, players, round, total_rounds, seed),
    _ => s2
  )
  U.if_lazy(
    T.GameStep,
    String.eq(phase, "create"),
    _ => U.ok_step(T.GS_VibeScale{prompts, entries, votes, 0, kv}, players, "guess", round, total_rounds, timer_guess_ms(), timer_guess_ms(), seed),
    _ => s1
  )

def advance_phase(
  state: T.GameState,
  players: List<&2, T.Player>,
  phase: String,
  round: U32,
  total_rounds: U32,
  seed: U32
) -> T.GameStep:
  match state:
    case T.GS_VibeScale{prompts, entries, votes, cursor, kv}:
      advance_phase_go(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, seed)
    case other:
      U.noop_step(other, players, phase, round, total_rounds, 0, 0, seed)

# --- Action Handlers ---
def handle_create_save(
  +prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +cursor: U32,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +round: U32,
  +total_rounds: U32,
  +timer_ms: U32,
  +timer_total_ms: U32,
  +seed: U32,
  +pid: String,
  +slot: U32,
  tag: String,
  raw_text: String,
  drawing: String
) -> T.GameStep:
  mode = prompt_mode_for_round(round, tag)
  +clue = cap_text(raw_text, max_clue_chars())
  is_write = String.eq(mode, "write")
  empty_write = Bool.and(is_write, String.is_empty(clue))
  def_tgt = U.pick_u32(U32.is_ge(round, 3), 50, 5)
  tgt = U.kv_get_u32(kv, target_kv_key(round, slot), def_tgt)
  eid = "e_" ++ U32.show(slot)
  new_e = {T.EntryRec{eid, pid, slot, clue, drawing, tgt, True{}} : T.Entry}
  +next_entries = U.replace_entry_by_owner_slot(entries, pid, slot, new_e)
  done = count_all_entries(next_entries)
  need = U.kv_get_u32(kv, "turn_cnt", U.players_count(players))
  ok_res = U.if_lazy(
    T.GameStep,
    U32.is_ge(done, need),
    _ => U.ok_step(T.GS_VibeScale{prompts, next_entries, votes, 0, kv}, players, "guess", round, total_rounds, timer_guess_ms(), timer_guess_ms(), seed),
    _ => U.ok_step(T.GS_VibeScale{prompts, next_entries, votes, cursor, kv}, players, "create", round, total_rounds, timer_ms, timer_total_ms, seed)
  )
  U.if_lazy(
    T.GameStep,
    empty_write,
    _ => U.err_step("EMPTY_CLUE", "Write a clue before submitting.", "Escribe una pista antes de enviar.", T.GS_VibeScale{prompts, entries, votes, cursor, kv}, players, "create", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => ok_res
  )

def handle_create_slot(
  mp: Maybe<&2, T.PromptRef>,
  prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  votes: List<&2, T.VoteRec>,
  cursor: U32,
  kv: List<&2, T.KV>,
  players: List<&2, T.Player>,
  round: U32,
  total_rounds: U32,
  timer_ms: U32,
  timer_total_ms: U32,
  seed: U32,
  pid: String,
  raw_text: String,
  drawing: String
) -> T.GameStep:
  match mp:
    case None{}:
      U.err_step("NO_SLOT", "No prompt assigned to you this round.", "No tienes consigna en esta ronda.", T.GS_VibeScale{prompts, entries, votes, cursor, kv}, players, "create", round, total_rounds, timer_ms, timer_total_ms, seed)
    case Some{T.PRef{slot, _, _, _, _, _, _, _, _, tag}}:
      handle_create_save(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, pid, slot, tag, raw_text, drawing)

def handle_create_submit(
  +prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +cursor: U32,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +round: U32,
  +total_rounds: U32,
  +timer_ms: U32,
  +timer_total_ms: U32,
  +seed: U32,
  +pid: String,
  +payload: J.JVal
) -> T.GameStep:
  +drawing = J.get_str(payload, "drawing", "")
  too_big = U32.is_gt(U.str_len_u32(drawing), max_drawing_chars())
  U.if_lazy(
    T.GameStep,
    too_big,
    _ => U.err_step("DRAWING_TOO_LARGE", "Drawing is too large (max 10 KB).", "El dibujo es demasiado grande (máx. 10 KB).", T.GS_VibeScale{prompts, entries, votes, cursor, kv}, players, "create", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => handle_create_slot(find_owner_prompt(prompts, pid), prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, pid, J.get_str(payload, "text", ""), drawing)
  )

def handle_guess_record(
  +prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  votes: List<&2, T.VoteRec>,
  +cursor: U32,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +round: U32,
  +total_rounds: U32,
  +timer_ms: U32,
  +timer_total_ms: U32,
  +seed: U32,
  pid: String,
  raw_val: U32
) -> T.GameStep:
  +ms = round_max_scale(round)
  lo = U.pick_u32(U32.is_eq(ms, 100), 0, 1)
  clamped = U.u32_clamp(raw_val, lo, ms)
  +next_votes = {Con{T.VoteItem{pid, cursor, "", clamped}, votes} : List<&2, T.VoteRec>}
  n = U.players_count(players)
  need = U.u32_sub_sat(n, 1)
  got = U.count_votes_slot(next_votes, cursor, 0)
  U.if_lazy(
    T.GameStep,
    U32.is_ge(got, need),
    _ => score_and_enter_reveal(prompts, entries, next_votes, cursor, kv, players, round, total_rounds, seed),
    _ => U.ok_step(T.GS_VibeScale{prompts, entries, next_votes, cursor, kv}, players, "guess", round, total_rounds, timer_ms, timer_total_ms, seed)
  )

def handle_guess_action(
  +prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +cursor: U32,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +round: U32,
  +total_rounds: U32,
  +timer_ms: U32,
  +timer_total_ms: U32,
  +seed: U32,
  +pid: String,
  +payload: J.JVal
) -> T.GameStep:
  mp = U.find_prompt_idx(prompts, cursor)
  is_author = String.eq(slot_author_id(mp), pid)
  already = U.has_voted_slot(votes, pid, cursor)
  has_val = J.has(payload, "value")
  step_go = U.if_lazy(
    T.GameStep,
    has_val,
    _ => handle_guess_record(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, pid, J.get_u32(payload, "value", 0)),
    _ => U.err_step("MISSING_VALUE", "Pick a number on the scale first.", "Elige un número en la escala primero.", T.GS_VibeScale{prompts, entries, votes, cursor, kv}, players, "guess", round, total_rounds, timer_ms, timer_total_ms, seed)
  )
  step_dup = U.if_lazy(
    T.GameStep,
    already,
    _ => U.err_step("ALREADY_GUESSED", "You already locked in your guess.", "Ya enviaste tu respuesta.", T.GS_VibeScale{prompts, entries, votes, cursor, kv}, players, "guess", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => step_go
  )
  U.if_lazy(
    T.GameStep,
    is_author,
    _ => U.err_step("AUTHOR_CANNOT_GUESS", "You wrote this clue — let the others guess!", "Tú diste esta pista — ¡deja que los demás adivinen!", T.GS_VibeScale{prompts, entries, votes, cursor, kv}, players, "guess", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => step_dup
  )

def on_action_go(
  +prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +cursor: U32,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +phase: String,
  +round: U32,
  +total_rounds: U32,
  +timer_ms: U32,
  +timer_total_ms: U32,
  +seed: U32,
  +pid: String,
  +kind: String,
  +payload: J.JVal
) -> T.GameStep:
  s2 = U.if_lazy(
    T.GameStep,
    Bool.and(String.eq(phase, "guess"), String.eq(kind, "guess")),
    _ => handle_guess_action(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
    _ => U.noop_step(T.GS_VibeScale{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)
  )
  s1 = U.if_lazy(
    T.GameStep,
    Bool.and(String.eq(phase, "create"), String.eq(kind, "submit")),
    _ => handle_create_submit(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
    _ => s2
  )
  U.if_lazy(
    T.GameStep,
    String.eq(kind, "skip_timer"),
    _ => advance_phase_go(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, seed),
    _ => s1
  )

# --- Required export 2: on_action ---
def on_action(
  state: T.GameState,
  players: List<&2, T.Player>,
  phase: String,
  round: U32,
  total_rounds: U32,
  timer_ms: U32,
  timer_total_ms: U32,
  seed: U32,
  _lang: T.Lang,
  pid: String,
  kind: String,
  payload: J.JVal
) -> T.GameStep:
  match state:
    case T.GS_VibeScale{prompts, entries, votes, cursor, kv}:
      on_action_go(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, kind, payload)
    case other:
      U.noop_step(other, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)

# --- Required export 3: on_tick ---
def on_tick(
  +state: T.GameState,
  +players: List<&2, T.Player>,
  +phase: String,
  +round: U32,
  +total_rounds: U32,
  +timer_ms: U32,
  +timer_total_ms: U32,
  +seed: U32,
  _lang: T.Lang,
  +dt_ms: U32
) -> T.GameStep:
  is_over = String.eq(phase, "gameover")
  expired = U32.is_le(timer_ms, dt_ms)
  U.if_lazy(
    T.GameStep,
    is_over,
    _ => U.noop_step(state, players, phase, round, total_rounds, 0, timer_total_ms, seed),
    _ => U.if_lazy(
      T.GameStep,
      expired,
      _ => advance_phase(state, players, phase, round, total_rounds, seed),
      _ => U.noop_step(state, players, phase, round, total_rounds, U32.sub(timer_ms, dt_ms), timer_total_ms, seed)
    )
  )

# --- View Renderers ---
def render_create_phone_labels(
  labels: String & String,
  pr: T.PromptRef,
  kv: List<&2, T.KV>,
  +round: U32,
  +ms: U32,
  slot: U32,
  tag: String,
  lang: T.Lang
) -> String:
  (lo, hi) = labels
  def_tgt = U.pick_u32(U32.is_eq(ms, 100), 50, 5)
  tgt = U.kv_get_u32(kv, target_kv_key(round, slot), def_tgt)
  J.obj([
    J.field_bool("assigned", True{}),
    J.field_str("mode", prompt_mode_for_round(round, tag)),
    J.field_u32("max_scale", ms),
    J.field_str("prompt", U.prompt_text(pr, lang)),
    J.field_str("low_label", lo),
    J.field_str("high_label", hi),
    J.field_u32("target", tgt)
  ])

def render_create_phone_slot(
  mp: Maybe<&2, T.PromptRef>,
  kv: List<&2, T.KV>,
  +round: U32,
  +lang: T.Lang
) -> String:
  match mp:
    case None{}:
      J.obj([
        J.field_bool("assigned", False{}),
        J.field_str("mode", U.pick_str(U32.is_eq(round, 2), "draw", "write")),
        J.field_u32("max_scale", round_max_scale(round)),
        J.field_str("prompt", U.lang_text(lang, "Waiting for round...", "Esperando la ronda...")),
        J.field_str("low_label", U.lang_text(lang, "Low", "Bajo")),
        J.field_str("high_label", U.lang_text(lang, "High", "Alto"))
      ])
    case Some{T.PRef{+slot, p1, p2, en, es, se, ss, ee, es2, +tag}}:
      +pr = {T.PRef{slot, p1, p2, en, es, se, ss, ee, es2, tag} : T.PromptRef}
      render_create_phone_labels(split_labels(pr, lang), pr, kv, round, round_max_scale(round), slot, tag, lang)

def render_create(
  prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  kv: List<&2, T.KV>,
  players: List<&2, T.Player>,
  +round: U32,
  lang: T.Lang,
  is_tv: Bool,
  viewer_id: String
) -> String:
  # STRICT PRIVACY: TV and non-owners NEVER receive target during create
  match is_tv:
    case True{}:
      J.obj([
        J.field_str("stage", "create"),
        J.field_str("mode", U.pick_str(U32.is_eq(round, 2), "draw", U.pick_str(U32.is_ge(round, 3), "mix", "write"))),
        J.field_u32("max_scale", round_max_scale(round)),
        J.field_u32("done_count", count_all_entries(entries)),
        J.field_u32("total_count", U.kv_get_u32(kv, "turn_cnt", U.players_count(players)))
      ])
    case False{}:
      render_create_phone_slot(find_owner_prompt(prompts, viewer_id), kv, round, lang)

def render_guess_labels(
  labels: String & String,
  cursor: U32,
  mode: String,
  ms: U32,
  author_name: String,
  is_author: Bool,
  prompt_str: String,
  clue_text: String,
  clue_drawing: String,
  guess_cnt: U32,
  elig_cnt: U32
) -> String:
  (lo, hi) = labels
  # STRICT PRIVACY: NO target anywhere in guess JSON!
  J.obj([
    J.field_u32("cursor", cursor),
    J.field_str("mode", mode),
    J.field_u32("max_scale", ms),
    J.field_str("author_name", author_name),
    J.field_bool("is_author", is_author),
    J.field_str("prompt", prompt_str),
    J.field_str("low_label", lo),
    J.field_str("high_label", hi),
    J.field_str("clue_text", clue_text),
    J.field_str("clue_drawing", clue_drawing),
    J.field_u32("guess_count", guess_cnt),
    J.field_u32("eligible_voters", elig_cnt)
  ])

def render_guess(
  prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  votes: List<&2, T.VoteRec>,
  +cursor: U32,
  +players: List<&2, T.Player>,
  +round: U32,
  +lang: T.Lang,
  is_tv: Bool,
  viewer_id: String
) -> String:
  +mp = U.find_prompt_idx(prompts, cursor)
  +author_id = slot_author_id(mp)
  is_author = Bool.and(U.bool_not(is_tv), String.eq(author_id, viewer_id))
  +me = find_entry_slot(entries, cursor)
  pr = unwrap_ref_or_default(mp, round, cursor, author_id)
  +gc = U.count_votes_slot(votes, cursor, 0)
  +ev = U.u32_sub_sat(U.players_count(players), 1)
  render_guess_labels(
    split_labels(pr, lang),
    cursor,
    prompt_mode_for_round(round, slot_tag(mp)),
    round_max_scale(round),
    U.player_name(players, author_id),
    is_author,
    slot_text_val(mp, lang),
    entry_clue_text(me, U.lang_text(lang, "(no clue)", "(sin pista)")),
    entry_clue_drawing(me),
    gc,
    ev
  )

def keep_guess_json_if(keep: Bool, item: String, rest: List<&2, String>) -> List<&2, String>:
  match keep:
    case True{}: Con{item, rest}
    case False{}: rest

def guess_items_json(votes: List<&2, T.VoteRec>, +cursor: U32, +players: List<&2, T.Player>) -> List<&2, String>:
  match votes:
    case Nil{}:
      Nil{}
    case Con{T.VoteItem{+voter, slot, pts_s, val}, t}:
      item = J.obj([
        J.field_str("player_id", voter),
        J.field_str("player_name", U.player_name(players, voter)),
        J.field_u32("value", val),
        J.field_u32("points", unwrap_u32(U32.read(pts_s), 0))
      ])
      keep_guess_json_if(U32.is_eq(slot, cursor), item, guess_items_json(t, cursor, players))

def any_bullseye_hit(votes: List<&2, T.VoteRec>, +cursor: U32, +target: U32, +ms: U32) -> Bool:
  match votes:
    case Nil{}: False{}
    case Con{T.VoteItem{_, slot, _, val}, t}:
      +hit = Bool.and(U32.is_eq(slot, cursor), U32.is_eq(points_for_diff(U.u32_abs_diff(val, target), ms), 1000))
      U.bool_or_lazy(hit, _ => any_bullseye_hit(t, cursor, target, ms))

def render_reveal_labels(
  labels: String & String,
  cursor: U32,
  mode: String,
  ms: U32,
  author_name: String,
  prompt_str: String,
  clue_text: String,
  clue_drawing: String,
  target: U32,
  guesses_json: String,
  author_bonus: U32,
  bullseye_hit: Bool
) -> String:
  (lo, hi) = labels
  J.obj([
    J.field_u32("cursor", cursor),
    J.field_str("mode", mode),
    J.field_u32("max_scale", ms),
    J.field_str("author_name", author_name),
    J.field_str("prompt", prompt_str),
    J.field_str("low_label", lo),
    J.field_str("high_label", hi),
    J.field_str("clue_text", clue_text),
    J.field_str("clue_drawing", clue_drawing),
    J.field_u32("target", target),
    J.field_bool("bullseye_hit", bullseye_hit),
    J.field("guesses", guesses_json),
    J.field_u32("author_bonus", author_bonus)
  ])

def render_reveal(
  prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +cursor: U32,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +round: U32,
  +lang: T.Lang
) -> String:
  +mp = U.find_prompt_idx(prompts, cursor)
  +author_id = slot_author_id(mp)
  +ms = round_max_scale(round)
  def_tgt = U.pick_u32(U32.is_eq(ms, 100), 50, 5)
  +target = U.kv_get_u32(kv, target_kv_key(round, cursor), def_tgt)
  bonus = U.kv_get_u32(kv, bonus_kv_key(round, cursor), 0)
  +me = find_entry_slot(entries, cursor)
  pr = unwrap_ref_or_default(mp, round, cursor, author_id)
  +bh = any_bullseye_hit(votes, cursor, target, ms)
  render_reveal_labels(
    split_labels(pr, lang),
    cursor,
    prompt_mode_for_round(round, slot_tag(mp)),
    ms,
    U.player_name(players, author_id),
    slot_text_val(mp, lang),
    entry_clue_text(me, U.lang_text(lang, "(no clue)", "(sin pista)")),
    entry_clue_drawing(me),
    target,
    J.arr(guess_items_json(votes, cursor, players)),
    bonus,
    bh
  )

def render_board_view(players: List<&2, T.Player>, +round: U32, total_rounds: U32, +lang: T.Lang, +is_final: Bool) -> String:
  title_mid = U.lang_text(lang, "Round " ++ U32.show(round) ++ " Standings", "Tabla de la Ronda " ++ U32.show(round))
  title_fin = U.lang_text(lang, "Vibe Scale — Final Results", "Vibe Scale — Resultados Finales")
  note_mid = U.pick_str(
    U32.is_lt(round, total_rounds),
    U.pick_str(
      U32.is_eq(round, 1),
      U.lang_text(lang, "Next round: Draw the vibe (1–10)!", "¡Siguiente ronda: dibuja la vibra (1–10)!"),
      U.lang_text(lang, "Final round: 0–100% mega scale!", "¡Ronda final: mega escala de 0 a 100%!")
    ),
    U.lang_text(lang, "Final scores coming up!", "¡Ya vienen los resultados finales!")
  )
  note_fin = U.lang_text(lang, "Peak telepathy achieved!", "¡Telepatía al máximo!")
  U.render_scoreboard(players, U.pick_str(is_final, title_fin, title_mid), U.pick_str(is_final, note_fin, note_mid))

def render_view_go(
  +prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +cursor: U32,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +phase: String,
  +round: U32,
  +total_rounds: U32,
  +lang: T.Lang,
  +is_tv: Bool,
  +viewer_id: String
) -> String:
  v3 = U.if_lazy(
    String,
    String.eq(phase, "scoreboard"),
    _ => render_board_view(players, round, total_rounds, lang, False{}),
    _ => render_board_view(players, round, total_rounds, lang, True{})
  )
  v2 = U.if_lazy(
    String,
    String.eq(phase, "reveal"),
    _ => render_reveal(prompts, entries, votes, cursor, kv, players, round, lang),
    _ => v3
  )
  v1 = U.if_lazy(
    String,
    String.eq(phase, "guess"),
    _ => render_guess(prompts, entries, votes, cursor, players, round, lang, is_tv, viewer_id),
    _ => v2
  )
  U.if_lazy(
    String,
    String.eq(phase, "create"),
    _ => render_create(prompts, entries, kv, players, round, lang, is_tv, viewer_id),
    _ => v1
  )

# --- Required export 4: render_view ---
def render_view(
  state: T.GameState,
  players: List<&2, T.Player>,
  phase: String,
  round: U32,
  total_rounds: U32,
  lang: T.Lang,
  is_tv: Bool,
  viewer_id: String
) -> String:
  match state:
    case T.GS_VibeScale{prompts, entries, votes, cursor, kv}:
      render_view_go(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, lang, is_tv, viewer_id)
    case _:
      render_board_view(players, round, total_rounds, lang, True{})

def has_vs_slot(mp: Maybe<&2, T.PromptRef>) -> Bool:
  match mp:
    case None{}: False{}
    case Some{_}: True{}

# --- Required export 5: has_submitted ---
def has_submitted(state: T.GameState, +phase: String, +pid: String) -> Bool:
  match state:
    case T.GS_VibeScale{prompts, entries, votes, cursor, _}:
      h1 = U.if_lazy(Bool, String.eq(phase, "guess"), _ => U.has_voted_slot(votes, pid, cursor), _ => False{})
      U.if_lazy(Bool, String.eq(phase, "create"),
        _ => U.bool_or_lazy(U.bool_not(has_vs_slot(find_owner_prompt(prompts, pid))), _ => has_entry_owner(entries, pid)),
        _ => h1)
    case _:
      False{}
