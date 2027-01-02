# src/games/chores_from_hell.bend — Game 10: Chores from Hell (Tareas del Caos)
import Base
import ../types.bend as T
import ../json.bend as J
import ../util.bend as U

# --- Constants ---
def total_rounds_val() -> U32: 3
def timer_day_ms() -> U32: 45000
def timer_summary_ms() -> U32: 7000
def timer_board_ms() -> U32: 6000
def off_coop() -> U32: 1000
def off_self() -> U32: 2000
def coop_pts() -> U32: 150
def selfish_pts() -> U32: 350
def selfish_drain() -> U32: 100
def survive_bonus() -> U32: 250

# --- Built-in fallbacks (used only if prompt bank lacks coop/selfish tasks) ---
def fallback_coop() -> List<&2, T.PromptItem>:
  [
    T.PItem{"cf_fc1", "Defuse the overflowing washer", "Desactiva la lavadora con espuma", "Tap in order!", "¡Toca en orden!", "tap_seq", "tap_seq", "coop"},
    T.PItem{"cf_fc2", "Unlock the hallway thermostat", "Desbloquea el termostato", "Type the 4-letter code!", "¡Escribe el código!", "word_code", "word_code", "coop"},
    T.PItem{"cf_fc3", "Relay the spare laundry key", "Pasa la clave del cuarto de lavado", "Coordinate with your buddy!", "¡Coordina con tu compa!", "partner_handoff", "partner_handoff", "coop"},
    T.PItem{"cf_fc4", "Silence the smoke detector chirp", "Calla el detector de humo", "Hit the hush order!", "¡Marca el orden!", "tap_seq", "tap_seq", "coop"}
  ]

def fallback_self() -> List<&2, T.PromptItem>:
  [
    T.PItem{"cf_fs1", "Hide the dirty skillet in the oven", "Esconde el sartén sucio en el horno", "+350 pts", "+350 pts", "350", "350", "selfish"},
    T.PItem{"cf_fs2", "Kick the ice cube under the fridge", "Patea el hielo bajo el refri", "+350 pts", "+350 pts", "350", "350", "selfish"},
    T.PItem{"cf_fs3", "Blame the dog for the spilled popcorn", "Culpa al perro por las palomitas", "+350 pts", "+350 pts", "350", "350", "selfish"}
  ]

def ensure_bucket(xs: List<&2, T.PromptItem>, fb: List<&2, T.PromptItem>) -> List<&2, T.PromptItem>:
  match xs:
    case Nil{}: fb
    case Con{h, t}: Con{h, t}

def safe_mod(+a: U32, +b: U32) -> U32:
  U.pick_u32(U32.is_zero(b), 0, U32.mod(a, b))

def append_refs(a: List<&2, T.PromptRef>, b: List<&2, T.PromptRef>) -> List<&2, T.PromptRef>:
  match a:
    case Nil{}: b
    case Con{h, t}: Con{h, append_refs(t, b)}

def build_refs(ps: List<&2, T.PromptItem>, +idx: U32) -> List<&2, T.PromptRef>:
  match ps:
    case Nil{}:
      Nil{}
    case Con{p, t}:
      Con{U.prompt_item_to_ref(p, idx, "", ""), build_refs(t, U32.add(idx, 1))}

def code_word_table() -> List<&2, String>:
  ["TACO", "LUNA", "SOLO", "KAZU", "BEMO", "RIVA", "PATO", "MESA", "ROJO", "CAFE", "VIVA", "SOPA", "NUBE", "PICO", "FARO", "MANGO"]

def seq_table() -> List<&2, String>:
  ["1,3,2,4", "2,4,1,3", "3,1,4,2", "4,2,3,1", "1,4,2,3", "3,2,4,1"]

def pick_from_table(res: U32 & U32, tbl: List<&2, String>, defv: String) -> U32 & String:
  (s2, r) = res
  (s2, U.list_get_u32(String, tbl, r, defv))

def pick_code_for_seed(seed: U32) -> U32 & String:
  pick_from_table(U.rand_range(seed, 16), code_word_table(), "TACO")

def pick_seq_for_seed(seed: U32) -> U32 & String:
  pick_from_table(U.rand_range(seed, 6), seq_table(), "1,3,2,4")

def family_goal_for(players: List<&2, T.Player>) -> U32:
  U.u32_min(U.u32_max(U32.mul(U.players_count(players), 300), 300), 3000)

# --- Deck Lookup ---
def count_range(prompts: List<&2, T.PromptRef>, +lo: U32, +hi: U32, +acc: U32) -> U32:
  match prompts:
    case Nil{}:
      acc
    case Con{T.PRef{+idx, _, _, _, _, _, _, _, _, _}, t}:
      hit = Bool.and(U32.is_ge(idx, lo), U32.is_lt(idx, hi))
      count_range(t, lo, hi, U.pick_u32(hit, U32.add(acc, 1), acc))

def default_coop_ref(idx: U32) -> T.PromptRef:
  T.PRef{idx, "", "", "Fix a household crisis", "Arregla el caos de la casa", "Hurry!", "¡Rápido!", "tap_seq", "tap_seq", "coop"}

def default_self_ref(idx: U32) -> T.PromptRef:
  T.PRef{idx, "", "", "Take a lazy shortcut", "Toma un atajo flojo", "+350 pts", "+350 pts", "350", "350", "selfish"}

def unwrap_coop_ref(m: Maybe<&2, T.PromptRef>, idx: U32) -> T.PromptRef:
  match m:
    case None{}: default_coop_ref(idx)
    case Some{pr}: pr

def unwrap_self_ref(m: Maybe<&2, T.PromptRef>, idx: U32) -> T.PromptRef:
  match m:
    case None{}: default_self_ref(idx)
    case Some{pr}: pr

def task_kind_of(pr: T.PromptRef) -> String:
  +k = String.trim(U.prompt_extra(pr, T.LangEN{}))
  is_code = String.eq(k, "word_code")
  is_handoff = String.eq(k, "partner_handoff")
  U.pick_str(is_code, "word_code", U.pick_str(is_handoff, "partner_handoff", "tap_seq"))

# --- Player Index Helpers ---
def player_idx_go(players: List<&2, T.Player>, +pid: String, +idx: U32) -> U32:
  match players:
    case Nil{}: 0
    case Con{T.PlayerRec{id, _, _, _, _, _, _}, t}:
      U.if_lazy(U32, String.eq(id, pid), _ => idx, _ => player_idx_go(t, pid, U32.add(idx, 1)))

def partner_of(+players: List<&2, T.Player>, +pid: String) -> T.Player:
  +n = U.u32_max(U.list_len_u32(T.Player, players), 1)
  idx = player_idx_go(players, pid, 0)
  pidx = safe_mod(U32.add(idx, 1), n)
  U.list_get_u32(T.Player, players, pidx, U.empty_player())

def prev_player_of(+players: List<&2, T.Player>, +pid: String) -> T.Player:
  +n = U.u32_max(U.list_len_u32(T.Player, players), 1)
  idx = player_idx_go(players, pid, 0)
  pidx = safe_mod(U32.sub(U32.add(idx, n), 1), n)
  U.list_get_u32(T.Player, players, pidx, U.empty_player())

def has_player_id(players: List<&2, T.Player>, +pid: String) -> Bool:
  match players:
    case Nil{}: False{}
    case Con{T.PlayerRec{id, _, _, _, _, _, _}, t}:
      U.bool_or_lazy(String.eq(id, pid), _ => has_player_id(t, pid))

def player_id_of(p: T.Player) -> String:
  match p:
    case T.PlayerRec{id, _, _, _, _, _, _}: id

def player_name_of_rec(p: T.Player) -> String:
  match p:
    case T.PlayerRec{_, nm, _, _, _, _, _}: nm

# --- Feed Helpers (keep last 5 messages) ---
def push_feed(kv: List<&2, T.KV>, msg: String) -> List<&2, T.KV>:
  +k = kv
  f0 = U.kv_get(k, "feed_0", "")
  f1 = U.kv_get(k, "feed_1", "")
  f2 = U.kv_get(k, "feed_2", "")
  f3 = U.kv_get(k, "feed_3", "")
  k1 = U.kv_set(k, "feed_4", f3)
  k2 = U.kv_set(k1, "feed_3", f2)
  k3 = U.kv_set(k2, "feed_2", f1)
  k4 = U.kv_set(k3, "feed_1", f0)
  U.kv_set(k4, "feed_0", msg)

def clear_feed(kv: List<&2, T.KV>) -> List<&2, T.KV>:
  k1 = U.kv_set(kv, "feed_0", "")
  k2 = U.kv_set(k1, "feed_1", "")
  k3 = U.kv_set(k2, "feed_2", "")
  k4 = U.kv_set(k3, "feed_3", "")
  U.kv_set(k4, "feed_4", "")

def push_nonempty(s: String, +rest: List<&2, String>) -> List<&2, String>:
  +ss = s
  U.pick_a(List<&2, String>, String.is_empty(ss), rest, Con{ss, rest})

def get_feed_list(kv: List<&2, T.KV>) -> List<&2, String>:
  +k = kv
  f4 = push_nonempty(U.kv_get(k, "feed_4", ""), Nil{})
  f3 = push_nonempty(U.kv_get(k, "feed_3", ""), f4)
  f2 = push_nonempty(U.kv_get(k, "feed_2", ""), f3)
  f1 = push_nonempty(U.kv_get(k, "feed_1", ""), f2)
  push_nonempty(U.kv_get(k, "feed_0", ""), f1)

# --- Task Building & Dealing ---
def make_payload_for_kind(kind: String, +seed: U32) -> U32 & String:
  U.if_lazy(
    U32 & String,
    String.eq(kind, "tap_seq"),
    _ => pick_seq_for_seed(seed),
    _ => pick_code_for_seed(seed)
  )

def build_coop_entry_finish(
  res: U32 & String,
  tid: String,
  pid: String,
  slot: U32,
  kind: String,
  cidx: U32
) -> U32 & T.Entry:
  (s2, payload_s) = res
  (s2, {T.EntryRec{tid, pid, slot, kind, payload_s, cidx, False{}} : T.Entry})

def build_coop_entry(
  prompts: List<&2, T.PromptRef>,
  +c_coop: U32,
  +next_coop: U32,
  +round: U32,
  +seq_id: U32,
  pid: String,
  +slot: U32,
  seed: U32
) -> U32 & T.Entry:
  +cidx = U32.add(off_coop(), safe_mod(next_coop, U.u32_max(c_coop, 1)))
  pr = unwrap_coop_ref(U.find_prompt_idx(prompts, cidx), cidx)
  +kind = task_kind_of(pr)
  tid = "ct_" ++ U32.show(round) ++ "_" ++ U32.show(slot) ++ "_" ++ U32.show(seq_id)
  build_coop_entry_finish(make_payload_for_kind(kind, seed), tid, pid, slot, kind, cidx)

def build_self_entry(
  +c_self: U32,
  +next_self: U32,
  +round: U32,
  +seq_id: U32,
  pid: String,
  +slot: U32
) -> T.Entry:
  sidx = U32.add(off_self(), safe_mod(next_self, U.u32_max(c_self, 1)))
  sid = "st_" ++ U32.show(round) ++ "_" ++ U32.show(slot) ++ "_" ++ U32.show(seq_id)
  {T.EntryRec{sid, pid, U32.add(100, slot), "selfish", "", sidx, True{}} : T.Entry}

type DealAcc is Data:
  DAcc{seed: U32, es: List<&2, T.Entry>, nc: U32, ns: U32, sq: U32}

def deal_day_state_finish(
  ce: U32 & T.Entry,
  e_self: T.Entry,
  es: List<&2, T.Entry>,
  nc: U32,
  ns: U32,
  sq: U32
) -> DealAcc:
  (s2, e_coop) = ce
  DAcc{s2, Con{e_coop, Con{e_self, es}}, U32.add(nc, 1), U32.add(ns, 1), U32.add(sq, 1)}

def deal_day_state_step(
  prompts: List<&2, T.PromptRef>,
  c_coop: U32,
  c_self: U32,
  +round: U32,
  +pid: String,
  +slot: U32,
  acc: DealAcc
) -> DealAcc:
  match acc:
    case DAcc{seed, es, +nc, +ns, +sq}:
      ce = build_coop_entry(prompts, c_coop, nc, round, sq, pid, slot, seed)
      e_self = build_self_entry(c_self, ns, round, sq, pid, slot)
      deal_day_state_finish(ce, e_self, es, nc, ns, sq)

def deal_day_all(
  players: List<&2, T.Player>,
  +prompts: List<&2, T.PromptRef>,
  +c_coop: U32,
  +c_self: U32,
  +round: U32,
  +slot: U32,
  acc: DealAcc
) -> DealAcc:
  match players:
    case Nil{}:
      acc
    case Con{T.PlayerRec{id, _, _, _, _, _, _}, t}:
      deal_day_all(t, prompts, c_coop, c_self, round, U32.add(slot, 1), deal_day_state_step(prompts, c_coop, c_self, round, id, slot, acc))

def clear_daily_counters(players: List<&2, T.Player>, kv: List<&2, T.KV>) -> List<&2, T.KV>:
  match players:
    case Nil{}:
      kv
    case Con{T.PlayerRec{+id, _, _, _, _, _, _}, t}:
      k1 = U.kv_set_u32(kv, "cp_" ++ id, 0)
      k2 = U.kv_set_u32(k1, "sp_" ++ id, 0)
      clear_daily_counters(t, k2)

def reset_day_kv(players: List<&2, T.Player>, kv: List<&2, T.KV>, nc: U32, ns: U32, sq: U32) -> List<&2, T.KV>:
  k0 = clear_feed(clear_daily_counters(players, kv))
  k1 = U.kv_set_u32(k0, "fscore", 0)
  k2 = U.kv_set_u32(k1, "scount", 0)
  k3 = U.kv_set_u32(k2, "next_coop", nc)
  k4 = U.kv_set_u32(k3, "next_self", ns)
  U.kv_set_u32(k4, "seq_id", sq)

def init_finish(
  res: DealAcc,
  prompts: List<&2, T.PromptRef>,
  players: List<&2, T.Player>,
  kv0: List<&2, T.KV>
) -> T.GameInit:
  match res:
    case DAcc{sf, es, nc, ns, sq}:
      kvf = reset_day_kv(players, kv0, nc, ns, sq)
      T.GInit{T.GS_ChoresFromHell{prompts, es, Nil{}, 0, kvf}, "day", 1, total_rounds_val(), timer_day_ms(), timer_day_ms(), sf}

def init_step3(
  shuffled_self: U32 & List<&2, T.PromptItem>,
  +coop_refs: List<&2, T.PromptRef>,
  +players: List<&2, T.Player>
) -> T.GameInit:
  (s2, ps_self) = shuffled_self
  +self_refs = build_refs(ps_self, off_self())
  +c_coop = U.u32_max(U.list_len_u32(T.PromptRef, coop_refs), 1)
  +c_self = U.u32_max(U.list_len_u32(T.PromptRef, self_refs), 1)
  +all_prompts = append_refs(coop_refs, self_refs)
  kv0 = U.kv_set_u32(U.kv_set_u32(Nil{}, "c_coop", c_coop), "c_self", c_self)
  init_finish(deal_day_all(players, all_prompts, c_coop, c_self, 1, 0, DAcc{s2, Nil{}, 0, 0, 1}), all_prompts, players, kv0)

def init_step2(
  shuffled_coop: U32 & List<&2, T.PromptItem>,
  ps_self: List<&2, T.PromptItem>,
  players: List<&2, T.Player>
) -> T.GameInit:
  (s1, ps_coop) = shuffled_coop
  coop_refs = build_refs(ps_coop, off_coop())
  init_step3(U.shuffle_prompts(ps_self, s1), coop_refs, players)

# --- Required export 1: init ---
def init(players: List<&2, T.Player>, +prompts: List<&2, T.PromptItem>, seed: U32) -> T.GameInit:
  coops = ensure_bucket(U.filter_prompts_tag(prompts, "coop"), fallback_coop())
  selfs = ensure_bucket(U.filter_prompts_tag(prompts, "selfish"), fallback_self())
  init_step2(U.shuffle_prompts(coops, seed), selfs, players)

def bool_eq(a: Bool, b: Bool) -> Bool:
  match a b:
    case True{} True{}: True{}
    case False{} False{}: True{}
    case _ _: False{}

# --- Entry Lookup & Replacement ---
def find_player_entry(entries: List<&2, T.Entry>, +pid: String, +want_self: Bool) -> Maybe<&2, T.Entry>:
  match entries:
    case Nil{}:
      None{}
    case Con{T.EntryRec{id, +ow, sl, tx, t2, num, +fl}, t}:
      hit = Bool.and(String.eq(ow, pid), bool_eq(fl, want_self))
      U.if_lazy(
        Maybe<&2, T.Entry>,
        hit,
        _ => Some{T.EntryRec{id, ow, sl, tx, t2, num, fl}},
        _ => find_player_entry(t, pid, want_self)
      )

def replace_player_entry(entries: List<&2, T.Entry>, +pid: String, +want_self: Bool, +new_e: T.Entry) -> List<&2, T.Entry>:
  match entries:
    case Nil{}:
      [new_e]
    case Con{T.EntryRec{id, +ow, sl, tx, t2, num, +fl}, +t}:
      hit = Bool.and(String.eq(ow, pid), bool_eq(fl, want_self))
      U.if_lazy(
        List<&2, T.Entry>,
        hit,
        _ => Con{new_e, t},
        _ => Con{T.EntryRec{id, ow, sl, tx, t2, num, fl}, replace_player_entry(t, pid, want_self, new_e)}
      )

# --- Summary Calculation ---
def find_max_by_kv(
  players: List<&2, T.Player>,
  +kv: List<&2, T.KV>,
  +prefix: String,
  +best_name: String,
  +best_val: U32
) -> String:
  match players:
    case Nil{}:
      best_name
    case Con{T.PlayerRec{id, nm, _, _, _, _, _}, t}:
      +v = U.kv_get_u32(kv, prefix ++ id, 0)
      +better = U32.is_gt(v, best_val)
      find_max_by_kv(t, kv, prefix, U.pick_str(better, nm, best_name), U.pick_u32(better, v, best_val))

def add_score_all(players: List<&2, T.Player>, +delta: U32) -> List<&2, T.Player>:
  match players:
    case Nil{}: Nil{}
    case Con{T.PlayerRec{id, nm, tok, av, col, sc, vip}, t}:
      Con{T.PlayerRec{id, nm, tok, av, col, U32.add(sc, delta), vip}, add_score_all(t, delta)}

def enter_day_summary(
  prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  votes: List<&2, T.VoteRec>,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  round: U32,
  total_rounds: U32,
  seed: U32
) -> T.GameStep:
  fscore = U.kv_get_u32(kv, "fscore", 0)
  fgoal = family_goal_for(players)
  +survived = U32.is_ge(fscore, fgoal)
  ps_final = U.if_lazy(List<&2, T.Player>, survived, _ => add_score_all(players, survive_bonus()), _ => players)
  mvp = find_max_by_kv(players, kv, "cp_", "", 0)
  slf = find_max_by_kv(players, kv, "sp_", "", 0)
  k1 = U.kv_set(kv, "sum_surv", U.pick_str(survived, "1", "0"))
  k2 = U.kv_set(k1, "sum_mvp", mvp)
  k3 = U.kv_set(k2, "sum_self", slf)
  U.ok_step(T.GS_ChoresFromHell{prompts, entries, votes, 0, k3}, ps_final, "day_summary", round, total_rounds, timer_summary_ms(), timer_summary_ms(), seed)

# --- Round Transitions ---
def finish_next_day(
  res: DealAcc,
  prompts: List<&2, T.PromptRef>,
  +players: List<&2, T.Player>,
  kv: List<&2, T.KV>,
  next_round: U32,
  total_rounds: U32
) -> T.GameStep:
  match res:
    case DAcc{sf, es, nc, ns, sq}:
      kvf = reset_day_kv(players, kv, nc, ns, sq)
      U.ok_step(T.GS_ChoresFromHell{prompts, es, Nil{}, 0, kvf}, players, "day", next_round, total_rounds, timer_day_ms(), timer_day_ms(), sf)

def start_next_day(
  +prompts: List<&2, T.PromptRef>,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +next_round: U32,
  total_rounds: U32,
  seed: U32
) -> T.GameStep:
  +c_coop = U.kv_get_u32(kv, "c_coop", 1)
  +c_self = U.kv_get_u32(kv, "c_self", 1)
  +nc = U.kv_get_u32(kv, "next_coop", 0)
  +ns = U.kv_get_u32(kv, "next_self", 0)
  +sq = U.kv_get_u32(kv, "seq_id", 1)
  finish_next_day(deal_day_all(players, prompts, c_coop, c_self, next_round, 0, DAcc{seed, Nil{}, nc, ns, sq}), prompts, players, kv, next_round, total_rounds)

def advance_from_summary(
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
    _ => start_next_day(prompts, kv, players, U32.add(round, 1), total_rounds, seed),
    _ => U.ok_step(T.GS_ChoresFromHell{prompts, entries, votes, 0, kv}, players, "scoreboard", round, total_rounds, timer_board_ms(), timer_board_ms(), seed)
  )

def advance_phase_go(
  +prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +phase: String,
  +round: U32,
  +total_rounds: U32,
  +seed: U32
) -> T.GameStep:
  s2 = U.if_lazy(
    T.GameStep,
    String.eq(phase, "scoreboard"),
    _ => U.ok_step(T.GS_ChoresFromHell{prompts, entries, votes, 0, kv}, players, "gameover", round, total_rounds, 0, 0, seed),
    _ => U.noop_step(T.GS_ChoresFromHell{prompts, entries, votes, 0, kv}, players, phase, round, total_rounds, 0, 0, seed)
  )
  s1 = U.if_lazy(
    T.GameStep,
    String.eq(phase, "day_summary"),
    _ => advance_from_summary(prompts, entries, votes, kv, players, round, total_rounds, seed),
    _ => s2
  )
  U.if_lazy(
    T.GameStep,
    String.eq(phase, "day"),
    _ => enter_day_summary(prompts, entries, votes, kv, players, round, total_rounds, seed),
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
    case T.GS_ChoresFromHell{prompts, entries, votes, _, kv}:
      advance_phase_go(prompts, entries, votes, kv, players, phase, round, total_rounds, seed)
    case other:
      U.noop_step(other, players, phase, round, total_rounds, 0, 0, seed)

# --- Action Handlers ---
def complete_task_apply(
  new_pair: U32 & T.Entry,
  prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  votes: List<&2, T.VoteRec>,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  round: U32,
  total_rounds: U32,
  timer_ms: U32,
  timer_total_ms: U32,
  +lang: T.Lang,
  +pid: String,
  +nc: U32,
  +sq: U32
) -> T.GameStep:
  (s2, new_e) = new_pair
  next_entries = replace_player_entry(entries, pid, False{}, new_e)
  fscore = U32.add(U.kv_get_u32(kv, "fscore", 0), coop_pts())
  cp_val = U32.add(U.kv_get_u32(kv, "cp_" ++ pid, 0), 1)
  +pname = U.player_name(players, pid)
  msg = U.lang_text(lang, pname ++ " crushed a chore! (+150)", "¡" ++ pname ++ " completó una tarea! (+150)")
  k1 = U.kv_set_u32(kv, "fscore", fscore)
  k2 = U.kv_set_u32(k1, "cp_" ++ pid, cp_val)
  k3 = U.kv_set_u32(k2, "next_coop", U32.add(nc, 1))
  k4 = U.kv_set_u32(k3, "seq_id", U32.add(sq, 1))
  k5 = push_feed(k4, msg)
  ps2 = U.add_score(players, pid, coop_pts())
  U.ok_step(T.GS_ChoresFromHell{prompts, next_entries, votes, 0, k5}, ps2, "day", round, total_rounds, timer_ms, timer_total_ms, s2)

def handle_complete_check(
  me: Maybe<&2, T.Entry>,
  +prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +round: U32,
  +total_rounds: U32,
  +timer_ms: U32,
  +timer_total_ms: U32,
  +seed: U32,
  lang: T.Lang,
  +pid: String,
  +raw_code: String
) -> T.GameStep:
  match me:
    case None{}:
      U.err_step("NO_TASK", "No active chore assigned.", "No tienes tarea activa.", T.GS_ChoresFromHell{prompts, entries, votes, 0, kv}, players, "day", round, total_rounds, timer_ms, timer_total_ms, seed)
    case Some{T.EntryRec{_, _, +slot, +kind, expected, _, _}}:
      code_ok = String.eq(String.to_upper(String.trim(raw_code)), String.to_upper(String.trim(expected)))
      +c_coop = U.kv_get_u32(kv, "c_coop", 1)
      +nc = U.kv_get_u32(kv, "next_coop", 0)
      +sq = U.kv_get_u32(kv, "seq_id", 1)
      U.if_lazy(
        T.GameStep,
        code_ok,
        _ => complete_task_apply(build_coop_entry(prompts, c_coop, nc, round, sq, pid, slot, seed), prompts, entries, votes, kv, players, round, total_rounds, timer_ms, timer_total_ms, lang, pid, nc, sq),
        _ => U.err_step("WRONG_CODE", "Code doesn't match — check carefully!", "¡El código no coincide — revísalo bien!", T.GS_ChoresFromHell{prompts, entries, votes, 0, kv}, players, "day", round, total_rounds, timer_ms, timer_total_ms, seed)
      )

def handle_do_selfish_apply(
  prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  votes: List<&2, T.VoteRec>,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +round: U32,
  total_rounds: U32,
  timer_ms: U32,
  timer_total_ms: U32,
  seed: U32,
  +lang: T.Lang,
  +pid: String,
  my_sc_key: String,
  my_sc: U32
) -> T.GameStep:
  +scount = U32.add(U.kv_get_u32(kv, "scount", 0), 1)
  +drained = U32.is_ge(scount, 2)
  +old_fscore = U.kv_get_u32(kv, "fscore", 0)
  new_fscore = U.pick_u32(drained, U.u32_sub_sat(old_fscore, selfish_drain()), old_fscore)
  sp_val = U32.add(U.kv_get_u32(kv, "sp_" ++ pid, 0), 1)
  +pname = U.player_name(players, pid)
  msg_en = U.pick_str(drained, pname ++ " slacked off! (-100 family)", pname ++ " took a selfish shortcut! (+350)")
  msg_es = U.pick_str(drained, "¡" ++ pname ++ " se hizo pato! (-100 familia)", "¡" ++ pname ++ " tomó un atajo egoísta! (+350)")
  +c_self = U.kv_get_u32(kv, "c_self", 1)
  +ns = U.kv_get_u32(kv, "next_self", 0)
  +sq = U.kv_get_u32(kv, "seq_id", 1)
  slot = player_idx_go(players, pid, 0)
  new_se = build_self_entry(c_self, ns, round, sq, pid, slot)
  next_entries = replace_player_entry(entries, pid, True{}, new_se)
  k0 = U.kv_set_u32(kv, my_sc_key, U32.add(my_sc, 1))
  k1 = U.kv_set_u32(k0, "scount", scount)
  k2 = U.kv_set_u32(k1, "fscore", new_fscore)
  k3 = U.kv_set_u32(k2, "sp_" ++ pid, sp_val)
  k4 = U.kv_set_u32(k3, "next_self", U32.add(ns, 1))
  k5 = U.kv_set_u32(k4, "seq_id", U32.add(sq, 1))
  k6 = push_feed(k5, U.lang_text(lang, msg_en, msg_es))
  ps2 = U.add_score(players, pid, selfish_pts())
  U.ok_step(T.GS_ChoresFromHell{prompts, next_entries, votes, 0, k6}, ps2, "day", round, total_rounds, timer_ms, timer_total_ms, U.lcg_next(seed))

def handle_do_selfish(
  +prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +round: U32,
  +total_rounds: U32,
  +timer_ms: U32,
  +timer_total_ms: U32,
  +seed: U32,
  +lang: T.Lang,
  +pid: String
) -> T.GameStep:
  +my_sc_key = "sc_" ++ U32.show(round) ++ "_" ++ pid
  +my_sc = U.kv_get_u32(kv, my_sc_key, 0)
  +st = {T.GS_ChoresFromHell{prompts, entries, votes, 0, kv} : T.GameState}
  U.if_lazy(
    T.GameStep,
    U32.is_ge(my_sc, 2),
    _ => U.err_step("SELFISH_LIMIT", "You already grabbed enough bonuses today!", "Ya agarraste suficientes bonos hoy.", st, players, "day", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => handle_do_selfish_apply(prompts, entries, votes, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, my_sc_key, my_sc)
  )

def on_action_go(
  +prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +phase: String,
  +round: U32,
  +total_rounds: U32,
  +timer_ms: U32,
  +timer_total_ms: U32,
  +seed: U32,
  +lang: T.Lang,
  +pid: String,
  +kind: String,
  payload: J.JVal
) -> T.GameStep:
  +is_day = String.eq(phase, "day")
  s2 = U.if_lazy(
    T.GameStep,
    Bool.and(is_day, String.eq(kind, "do_selfish")),
    _ => handle_do_selfish(prompts, entries, votes, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid),
    _ => U.noop_step(T.GS_ChoresFromHell{prompts, entries, votes, 0, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)
  )
  s1 = U.if_lazy(
    T.GameStep,
    Bool.and(is_day, String.eq(kind, "complete_task")),
    _ => handle_complete_check(find_player_entry(entries, pid, False{}), prompts, entries, votes, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, J.get_str(payload, "code", "")),
    _ => s2
  )
  U.if_lazy(
    T.GameStep,
    String.eq(kind, "skip_timer"),
    _ => advance_phase_go(prompts, entries, votes, kv, players, phase, round, total_rounds, seed),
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
  lang: T.Lang,
  pid: String,
  kind: String,
  payload: J.JVal
) -> T.GameStep:
  match state:
    case T.GS_ChoresFromHell{prompts, entries, votes, _, kv}:
      on_action_go(prompts, entries, votes, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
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
def seq_csv_to_json(csv: String) -> String:
  +parts = String.split(csv, Chr{44})
  J.arr(parts)

def render_coop_task_json(me: Maybe<&2, T.Entry>, prompts: List<&2, T.PromptRef>, players: List<&2, T.Player>, pid: String, +lang: T.Lang) -> String:
  match me:
    case None{}:
      J.null_s()
    case Some{T.EntryRec{id, _, _, +kind, +payload_s, +cidx, _}}:
      +pr = unwrap_coop_ref(U.find_prompt_idx(prompts, cidx), cidx)
      +is_seq = String.eq(kind, "tap_seq")
      +is_ho = String.eq(kind, "partner_handoff")
      seq_json = U.pick_str(is_seq, seq_csv_to_json(payload_s), "[]")
      code_val = U.pick_str(Bool.or(is_seq, is_ho), "", payload_s)
      target_nm = U.pick_str(is_ho, player_name_of_rec(partner_of(players, pid)), "")
      J.obj([
        J.field_str("id", id),
        J.field_str("title", U.prompt_text(pr, lang)),
        J.field_str("kind", kind),
        J.field("seq", seq_json),
        J.field_str("code", code_val),
        J.field_str("target_name", target_nm),
        J.field_str("hint", U.prompt_sub(pr, lang))
      ])

def render_selfish_task_json(me: Maybe<&2, T.Entry>, prompts: List<&2, T.PromptRef>, lang: T.Lang) -> String:
  match me:
    case None{}:
      J.null_s()
    case Some{T.EntryRec{id, _, _, _, _, +sidx, _}}:
      +pr = unwrap_self_ref(U.find_prompt_idx(prompts, sidx), sidx)
      J.obj([
        J.field_str("id", id),
        J.field_str("title", U.prompt_text(pr, lang)),
        J.field_u32("reward", selfish_pts())
      ])

def render_partner_clue_json(prev_entry: Maybe<&2, T.Entry>, from_name: String) -> String:
  match prev_entry:
    case None{}:
      J.null_s()
    case Some{T.EntryRec{_, _, _, kind, payload_s, _, _}}:
      U.if_lazy(
        String,
        String.eq(kind, "partner_handoff"),
        _ => J.obj([J.field_str("from_name", from_name), J.field_str("code", payload_s)]),
        _ => J.null_s()
      )

def render_day_tv(kv: List<&2, T.KV>, players: List<&2, T.Player>, round: U32) -> String:
  +k = kv
  fscore = U.kv_get_u32(k, "fscore", 0)
  +scount = U.kv_get_u32(k, "scount", 0)
  J.obj([
    J.field_u32("day_num", round),
    J.field_u32("family_score", fscore),
    J.field_u32("family_goal", family_goal_for(players)),
    J.field_u32("selfish_count", scount),
    J.field_bool("selfish_alert", U32.is_ge(scount, 2)),
    J.field("recent_feed", J.str_list(get_feed_list(k)))
  ])

def render_day_phone(
  prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  kv: List<&2, T.KV>,
  players: List<&2, T.Player>,
  round: U32,
  +lang: T.Lang,
  viewer_id: String
) -> String:
  +k = kv
  +ps = players
  +es = entries
  +prs = prompts
  +vid = viewer_id
  fscore = U.kv_get_u32(k, "fscore", 0)
  +scount = U.kv_get_u32(k, "scount", 0)
  +prev_p = prev_player_of(ps, vid)
  prev_id = player_id_of(prev_p)
  prev_nm = player_name_of_rec(prev_p)
  clue_json = U.if_lazy(
    String,
    has_player_id(ps, vid),
    _ => render_partner_clue_json(find_player_entry(es, prev_id, False{}), prev_nm),
    _ => J.null_s()
  )
  J.obj([
    J.field_u32("day_num", round),
    J.field_u32("family_score", fscore),
    J.field_u32("family_goal", family_goal_for(ps)),
    J.field_u32("selfish_count", scount),
    J.field_bool("selfish_alert", U32.is_ge(scount, 2)),
    J.field("my_task", render_coop_task_json(find_player_entry(es, vid, False{}), prs, ps, vid, lang)),
    J.field("selfish_task", render_selfish_task_json(find_player_entry(es, vid, True{}), prs, lang)),
    J.field("partner_clue", clue_json),
    J.field("recent_feed", J.str_list(get_feed_list(k)))
  ])

def render_day_summary(kv: List<&2, T.KV>, players: List<&2, T.Player>, round: U32) -> String:
  +k = kv
  J.obj([
    J.field_u32("day_num", round),
    J.field_bool("survived", String.eq(U.kv_get(k, "sum_surv", "0"), "1")),
    J.field_u32("family_score", U.kv_get_u32(k, "fscore", 0)),
    J.field_u32("family_goal", family_goal_for(players)),
    J.field_u32("selfish_count", U.kv_get_u32(k, "scount", 0)),
    J.field_str("mvp_name", U.kv_get(k, "sum_mvp", "")),
    J.field_str("selfish_name", U.kv_get(k, "sum_self", ""))
  ])

def render_board_view(players: List<&2, T.Player>, +round: U32, total_rounds: U32, +lang: T.Lang, +is_final: Bool) -> String:
  title_mid = U.lang_text(lang, "Day " ++ U32.show(round) ++ " Standings", "Tabla del Día " ++ U32.show(round))
  title_fin = U.lang_text(lang, "Chores from Hell — Final Results", "Chores from Hell — Resultados Finales")
  note_mid = U.pick_str(
    U32.is_lt(round, total_rounds),
    U.lang_text(lang, "Another chaotic day awaits!", "¡Se viene otro día caótico!"),
    U.lang_text(lang, "Final scores coming up!", "¡Ya vienen los resultados finales!")
  )
  note_fin = U.lang_text(lang, "The house barely survived!", "¡La casa sobrevivió de milagro!")
  U.render_scoreboard(players, U.pick_str(is_final, title_fin, title_mid), U.pick_str(is_final, note_fin, note_mid))

def render_view_go(
  +prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +phase: String,
  +round: U32,
  +total_rounds: U32,
  +lang: T.Lang,
  is_tv: Bool,
  viewer_id: String
) -> String:
  v2 = U.if_lazy(
    String,
    String.eq(phase, "scoreboard"),
    _ => render_board_view(players, round, total_rounds, lang, False{}),
    _ => render_board_view(players, round, total_rounds, lang, True{})
  )
  v1 = U.if_lazy(
    String,
    String.eq(phase, "day_summary"),
    _ => render_day_summary(kv, players, round),
    _ => v2
  )
  U.if_lazy(
    String,
    String.eq(phase, "day"),
    _ => U.if_lazy(
      String,
      is_tv,
      _ => render_day_tv(kv, players, round),
      _ => render_day_phone(prompts, entries, kv, players, round, lang, viewer_id)
    ),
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
    case T.GS_ChoresFromHell{prompts, entries, _, _, kv}:
      render_view_go(prompts, entries, kv, players, phase, round, total_rounds, lang, is_tv, viewer_id)
    case _:
      render_board_view(players, round, total_rounds, lang, True{})

# --- Required export 5: has_submitted ---
def has_submitted(state: T.GameState, phase: String, pid: String) -> Bool:
  match state:
    case T.GS_ChoresFromHell{_, _, _, _, kv}:
      U.if_lazy(Bool, String.eq(phase, "day"),
        _ => U32.is_gt(U.kv_get_u32(kv, "cp_" ++ pid, 0), 0),
        _ => False{})
    case _:
      False{}
