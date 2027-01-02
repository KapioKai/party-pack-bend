# src/games/doodle_duel.bend — Game 3: Doodle Duel (Duelo de Garabatos)
import Base
import ../types.bend as T
import ../json.bend as J
import ../util.bend as U

# --- Constants ---
def total_rounds_val() -> U32: 2
def timer_draw_ms() -> U32: 60000
def timer_vote_ms() -> U32: 20000
def timer_reveal_ms() -> U32: 6000
def timer_board_ms() -> U32: 6000
def max_drawing_chars() -> U32: 10240
def max_name_chars() -> U32: 64
def deck_offset() -> U32: 1000

# --- Built-in fallback prompts (used only if prompt bank is empty) ---
def fallback_prompts() -> List<&2, T.PromptItem>:
  [
    T.PItem{"dd_fb1", "The Champion of Burnt Toast", "Campeón del Pan Quemado", "Always calls it artisan", "Siempre dice que es artesanal", "", "", "title"},
    T.PItem{"dd_fb2", "The Champion of Forgetting Passwords", "Campeón de Olvidar Contraseñas", "Tried 1234 already", "Ya intentó 1234 tres veces", "", "", "title"},
    T.PItem{"dd_fb3", "The Champion of Snoozing Alarms", "Campeón de Posponer la Alarma", "Sets 19 alarms every night", "Pone 19 alarmas cada noche", "", "", "title"},
    T.PItem{"dd_fb4", "The Champion of Lost Remotes", "Campeón de Perder el Control", "Checks the fridge first", "Primero busca en el refri", "", "", "title"},
    T.PItem{"dd_fb5", "The Champion of Cold Pizza", "Campeón de la Pizza Fría", "Breakfast of true legends", "Desayuno de leyendas", "", "", "title"},
    T.PItem{"dd_fb6", "The Champion of Air Guitar", "Campeón de Guitarra Invisible", "Uses a broomstick on tour", "Da conciertos con escoba", "", "", "title"}
  ]

def ensure_prompts(prompts: List<&2, T.PromptItem>) -> List<&2, T.PromptItem>:
  match prompts:
    case Nil{}: fallback_prompts()
    case Con{h, t}: Con{h, t}

def safe_mod(+a: U32, +b: U32) -> U32:
  U.pick_u32(U32.is_zero(b), 0, U32.mod(a, b))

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

# --- Deck & Matchup Construction ---
def build_deck_refs(ps: List<&2, T.PromptItem>, +idx: U32) -> List<&2, T.PromptRef>:
  match ps:
    case Nil{}:
      Nil{}
    case Con{p, t}:
      Con{U.prompt_item_to_ref(p, idx, "", ""), build_deck_refs(t, U32.add(idx, 1))}

def copy_prompt_as_slot(p: T.PromptRef, slot: U32, p1: String, p2: String) -> T.PromptRef:
  match p:
    case T.PRef{_, _, _, en, es, se, ss, ee, es2, tag}:
      T.PRef{slot, p1, p2, en, es, se, ss, ee, es2, tag}

def default_ref(slot: U32, p1: String, p2: String) -> T.PromptRef:
  T.PRef{slot, p1, p2, "The Champion of Improvisation", "Campeón de la Improvisación", "Born ready", "Nació listo", "", "", "title"}

def unwrap_deck_prompt(m: Maybe<&2, T.PromptRef>, slot: U32, p1: String, p2: String) -> T.PromptRef:
  match m:
    case None{}: default_ref(slot, p1, p2)
    case Some{pr}: copy_prompt_as_slot(pr, slot, p1, p2)

def get_deck_prompt(deck: List<&2, T.PromptRef>, +pos: U32, +deck_len: U32, slot: U32, p1: String, p2: String) -> T.PromptRef:
  target = U32.add(deck_offset(), safe_mod(pos, deck_len))
  unwrap_deck_prompt(U.find_prompt_idx(deck, target), slot, p1, p2)

def chall_offset(+round: U32, +n: U32) -> U32:
  use_two = Bool.and(U32.is_ge(round, 2), U32.is_ge(n, 3))
  U.pick_u32(use_two, 2, 1)

def cons_matchup(head: T.PromptRef, rest: U32 & List<&2, T.PromptRef>) -> U32 & List<&2, T.PromptRef>:
  (next_pos, ts) = rest
  (next_pos, Con{head, ts})

def deal_matchups_go(
  fuel: Nat,
  +i: U32,
  +start: U32,
  +n: U32,
  +offset: U32,
  +ids: List<&2, String>,
  +deck: List<&2, T.PromptRef>,
  +deck_pos: U32,
  +deck_len: U32
) -> U32 & List<&2, T.PromptRef>:
  match fuel:
    case 0n:
      (deck_pos, Nil{})
    case 1n+p:
      +pi = safe_mod(U32.add(start, i), n)
      p1 = U.list_get_u32(String, ids, pi, "")
      p2 = U.list_get_u32(String, ids, safe_mod(U32.add(pi, offset), n), "")
      head = get_deck_prompt(deck, deck_pos, deck_len, i, p1, p2)
      tail_pair = deal_matchups_go(p, U32.add(i, 1), start, n, offset, ids, deck, U32.add(deck_pos, 1), deck_len)
      cons_matchup(head, tail_pair)

def keep_prompt_if(keep: Bool, pr: T.PromptRef, rest: List<&2, T.PromptRef>) -> List<&2, T.PromptRef>:
  match keep:
    case True{}: Con{pr, rest}
    case False{}: rest

def extract_deck(prompts: List<&2, T.PromptRef>) -> List<&2, T.PromptRef>:
  match prompts:
    case Nil{}:
      Nil{}
    case Con{T.PRef{+idx, p1, p2, en, es, se, ss, ee, es2, tag}, t}:
      keep_prompt_if(U32.is_ge(idx, deck_offset()), T.PRef{idx, p1, p2, en, es, se, ss, ee, es2, tag}, extract_deck(t))

def append_prompts(a: List<&2, T.PromptRef>, b: List<&2, T.PromptRef>) -> List<&2, T.PromptRef>:
  match a:
    case Nil{}: b
    case Con{h, t}: Con{h, append_prompts(t, b)}

def finish_round_deal(
  res: U32 & List<&2, T.PromptRef>,
  deck: List<&2, T.PromptRef>,
  kv: List<&2, T.KV>,
  n: U32,
  mc: U32,
  seed: U32
) -> T.GameInit:
  (next_pos, matchups) = res
  all_prompts = append_prompts(matchups, deck)
  kv1 = U.kv_set_u32(kv, "deck_pos", next_pos)
  kv2 = U.kv_set_u32(kv1, "n", n)
  kv3 = U.kv_set_u32(kv2, "matchup_cnt", mc)
  T.GInit{T.GS_DoodleDuel{all_prompts, Nil{}, Nil{}, 0, kv3}, "draw_champ", 1, total_rounds_val(), timer_draw_ms(), timer_draw_ms(), seed}

def init_go(shuffled: U32 & List<&2, T.PromptItem>, players: List<&2, T.Player>) -> T.GameInit:
  (s2, ps) = shuffled
  +deck = build_deck_refs(ps, deck_offset())
  +deck_len = U.u32_max(U.list_len_u32(T.PromptRef, deck), 1)
  +ids = U.player_ids(players)
  +n = U.list_len_u32(String, ids)
  +mc = U.u32_min(n, 8)
  kv0 = U.kv_set_u32(Nil{}, "deck_len", deck_len)
  res = deal_matchups_go(U32.to_nat(mc), 0, 0, n, chall_offset(1, n), ids, deck, 0, deck_len)
  finish_round_deal(res, deck, kv0, n, mc, s2)

# --- Required export 1: init ---
def init(players: List<&2, T.Player>, prompts: List<&2, T.PromptItem>, seed: U32) -> T.GameInit:
  init_go(U.shuffle_prompts(ensure_prompts(prompts), seed), players)

# --- Entry & Matchup Lookup Helpers ---
def entry_id_champ(slot: U32) -> String:
  "c_" ++ U32.show(slot)

def entry_id_chall(slot: U32) -> String:
  "x_" ++ U32.show(slot)

def swap_kv_key(round: U32, slot: U32) -> String:
  "swap_" ++ U32.show(round) ++ "_" ++ U32.show(slot)

def find_champ_slot(prompts: List<&2, T.PromptRef>, +pid: String) -> Maybe<&2, T.PromptRef>:
  match prompts:
    case Nil{}:
      None{}
    case Con{T.PRef{+idx, +p1, p2, en, es, se, ss, ee, es2, tag}, t}:
      hit = Bool.and(U32.is_lt(idx, deck_offset()), String.eq(p1, pid))
      U.if_lazy(
        Maybe<&2, T.PromptRef>,
        hit,
        _ => Some{T.PRef{idx, p1, p2, en, es, se, ss, ee, es2, tag}},
        _ => find_champ_slot(t, pid)
      )

def find_chall_slot(prompts: List<&2, T.PromptRef>, +pid: String) -> Maybe<&2, T.PromptRef>:
  match prompts:
    case Nil{}:
      None{}
    case Con{T.PRef{+idx, p1, +p2, en, es, se, ss, ee, es2, tag}, t}:
      hit = Bool.and(U32.is_lt(idx, deck_offset()), String.eq(p2, pid))
      U.if_lazy(
        Maybe<&2, T.PromptRef>,
        hit,
        _ => Some{T.PRef{idx, p1, p2, en, es, se, ss, ee, es2, tag}},
        _ => find_chall_slot(t, pid)
      )

def has_entry_owner_num(entries: List<&2, T.Entry>, +pid: String, +role_num: U32) -> Bool:
  match entries:
    case Nil{}:
      False{}
    case Con{T.EntryRec{_, ow, _, _, _, num, _}, t}:
      hit = Bool.and(U32.is_eq(num, role_num), String.eq(ow, pid))
      U.bool_or_lazy(hit, _ => has_entry_owner_num(t, pid, role_num))

def count_entries_num(entries: List<&2, T.Entry>, +role_num: U32, +acc: U32) -> U32:
  match entries:
    case Nil{}:
      acc
    case Con{T.EntryRec{_, _, _, _, _, num, _}, t}:
      count_entries_num(t, role_num, U.pick_u32(U32.is_eq(num, role_num), U32.add(acc, 1), acc))

def find_entry_slot_num(entries: List<&2, T.Entry>, +slot: U32, +role_num: U32) -> Maybe<&2, T.Entry>:
  match entries:
    case Nil{}:
      None{}
    case Con{T.EntryRec{id, ow, +s, tx, t2, +num, fl}, t}:
      hit = Bool.and(U32.is_eq(s, slot), U32.is_eq(num, role_num))
      U.if_lazy(
        Maybe<&2, T.Entry>,
        hit,
        _ => Some{T.EntryRec{id, ow, s, tx, t2, num, fl}},
        _ => find_entry_slot_num(t, slot, role_num)
      )

def replace_entry_by_id(entries: List<&2, T.Entry>, +eid: String, +new_e: T.Entry) -> List<&2, T.Entry>:
  match entries:
    case Nil{}:
      [new_e]
    case Con{T.EntryRec{+id, ow, s, tx, t2, num, fl}, +t}:
      U.if_lazy(
        List<&2, T.Entry>,
        String.eq(id, eid),
        _ => Con{new_e, t},
        _ => Con{T.EntryRec{id, ow, s, tx, t2, num, fl}, replace_entry_by_id(t, eid, new_e)}
      )

def replace_prompt_by_idx(prompts: List<&2, T.PromptRef>, +target: U32, +new_p: T.PromptRef) -> List<&2, T.PromptRef>:
  match prompts:
    case Nil{}:
      Nil{}
    case Con{T.PRef{+idx, p1, p2, en, es, se, ss, ee, es2, tag}, +t}:
      U.if_lazy(
        List<&2, T.PromptRef>,
        U32.is_eq(idx, target),
        _ => Con{new_p, t},
        _ => Con{T.PRef{idx, p1, p2, en, es, se, ss, ee, es2, tag}, replace_prompt_by_idx(t, target, new_p)}
      )

def is_swapped_slot(kv: List<&2, T.KV>, round: U32, slot: U32) -> Bool:
  U.bool_not(String.is_empty(U.kv_get(kv, swap_kv_key(round, slot), "")))

def player_eligible_vote(+pid: String, p1: String, p2: String, +n: U32) -> Bool:
  two_or_less = U32.is_le(n, 2)
  not_artist = Bool.and(U.bool_not(String.eq(pid, p1)), U.bool_not(String.eq(pid, p2)))
  U.bool_or_lazy(two_or_less, _ => not_artist)

def eligible_voter_count(+n: U32) -> U32:
  U.pick_u32(U32.is_le(n, 2), n, U.u32_sub_sat(n, 2))

def count_eligible_votes(votes: List<&2, T.VoteRec>, +slot: U32, +p1: String, +p2: String, +n: U32, +acc: U32) -> U32:
  match votes:
    case Nil{}:
      acc
    case Con{T.VoteItem{v, s, _, _}, t}:
      ok = Bool.and(U32.is_eq(s, slot), player_eligible_vote(v, p1, p2, n))
      count_eligible_votes(t, slot, p1, p2, n, U.pick_u32(ok, U32.add(acc, 1), acc))

def all_voted_slot(votes: List<&2, T.VoteRec>, slot: U32, p1: String, p2: String, +n: U32) -> Bool:
  need = eligible_voter_count(n)
  got = count_eligible_votes(votes, slot, p1, p2, n, 0)
  U32.is_ge(got, need)

def slot_p1(mp: Maybe<&2, T.PromptRef>) -> String:
  match mp:
    case None{}: ""
    case Some{T.PRef{_, p1, _, _, _, _, _, _, _, _}}: p1

def slot_p2(mp: Maybe<&2, T.PromptRef>) -> String:
  match mp:
    case None{}: ""
    case Some{T.PRef{_, _, p2, _, _, _, _, _, _, _}}: p2

def slot_title(mp: Maybe<&2, T.PromptRef>, lang: T.Lang) -> String:
  match mp:
    case None{}: U.lang_text(lang, "Champion Matchup", "Duelo de Campeones")
    case Some{pr}: U.prompt_text(pr, lang)

def slot_sub(mp: Maybe<&2, T.PromptRef>, lang: T.Lang) -> String:
  match mp:
    case None{}: ""
    case Some{pr}: U.prompt_sub(pr, lang)

def entry_name(me: Maybe<&2, T.Entry>, defv: String) -> String:
  match me:
    case None{}: defv
    case Some{T.EntryRec{_, _, _, +tx, _, _, _}}: U.pick_str(String.is_empty(tx), defv, tx)

def entry_drawing(me: Maybe<&2, T.Entry>) -> String:
  match me:
    case None{}: ""
    case Some{T.EntryRec{_, _, _, _, t2, _, _}}: t2

def entry_flag(me: Maybe<&2, T.Entry>) -> Bool:
  match me:
    case None{}: False{}
    case Some{T.EntryRec{_, _, _, _, _, _, fl}}: fl

# --- Scoring & Phase Transitions ---
def score_and_enter_reveal(
  +prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +cursor: U32,
  kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +round: U32,
  total_rounds: U32,
  seed: U32,
  +lang: T.Lang
) -> T.GameStep:
  +mp = U.find_prompt_idx(prompts, cursor)
  +p1 = slot_p1(mp)
  +p2 = slot_p2(mp)
  +is_duet = U32.is_eq(U.players_count(players), 2)
  +cv = U.count_votes_choice(votes, cursor, "champ", 0)
  +xv = U.count_votes_choice(votes, cursor, "challenger", 0)
  +mult = U32.mul(500, round)
  +chall_won = U32.is_gt(xv, cv)
  +duet_tie = Bool.and(is_duet, U32.is_eq(cv, xv))
  +cp = U32.add(U32.mul(cv, mult), U.pick_u32(duet_tie, 250, 0))
  +bonus = U.pick_u32(chall_won, 300, U.pick_u32(duet_tie, 250, 0))
  +uw_flag = chall_won
  +xp = U32.add(U32.mul(xv, mult), bonus)
  ps1 = U.add_score(players, p1, cp)
  ps2 = U.add_score(ps1, p2, xp)
  +c_str = U32.show(cursor)
  kv1 = U.kv_set_u32(kv, "rv_cv_" ++ c_str, cv)
  kv2 = U.kv_set_u32(kv1, "rv_xv_" ++ c_str, xv)
  kv3 = U.kv_set_u32(kv2, "rv_cp_" ++ c_str, cp)
  kv4 = U.kv_set_u32(kv3, "rv_xp_" ++ c_str, xp)
  +kv5 = U.kv_set(kv4, "rv_uw_" ++ c_str, U.pick_str(uw_flag, "1", "0"))
  +ec = find_entry_slot_num(entries, cursor, 1)
  +ex = find_entry_slot_num(entries, cursor, 2)
  +wpid = U.pick_str(chall_won, p2, p1)
  +wv = U.pick_u32(chall_won, xv, cv)
  +w_name = U.pick_str(chall_won, entry_name(ex, ""), entry_name(ec, ""))
  +w_draw = U.pick_str(chall_won, entry_drawing(ex), entry_drawing(ec))
  +w_title = slot_title(mp, lang)
  +prev_wdraw = U.kv_get(kv5, "prev_win_draw_" ++ wpid, "")
  +prev_wvotes = U.kv_get_u32(kv5, "prev_win_votes_" ++ wpid, 0)
  +is_better_win = U.bool_or_lazy(String.is_empty(prev_wdraw), _ => U32.is_ge(wv, prev_wvotes))
  +save_r1 = Bool.and(U32.is_eq(round, 1), Bool.and(U.bool_not(String.is_empty(w_draw)), is_better_win))
  kv6 = U.if_lazy(List<&2, T.KV>, save_r1,
    _ => U.kv_set_u32(U.kv_set(U.kv_set(U.kv_set(kv5, "prev_win_name_" ++ wpid, w_name), "prev_win_draw_" ++ wpid, w_draw), "prev_win_title_" ++ wpid, w_title), "prev_win_votes_" ++ wpid, wv),
    _ => kv5)
  U.ok_step(T.GS_DoodleDuel{prompts, entries, votes, cursor, kv6}, ps2, "reveal", round, total_rounds, timer_reveal_ms(), timer_reveal_ms(), seed)

def finish_next_round_deal(
  res: U32 & List<&2, T.PromptRef>,
  deck: List<&2, T.PromptRef>,
  kv: List<&2, T.KV>,
  players: List<&2, T.Player>,
  next_round: U32,
  total_rounds: U32,
  n: U32,
  mc: U32,
  seed: U32
) -> T.GameStep:
  (next_pos, matchups) = res
  all_prompts = append_prompts(matchups, deck)
  kv1 = U.kv_set_u32(kv, "deck_pos", next_pos)
  kv2 = U.kv_set_u32(kv1, "n", n)
  kv3 = U.kv_set_u32(kv2, "matchup_cnt", mc)
  U.ok_step(T.GS_DoodleDuel{all_prompts, Nil{}, Nil{}, 0, kv3}, players, "draw_champ", next_round, total_rounds, timer_draw_ms(), timer_draw_ms(), seed)

def start_next_round(
  prompts: List<&2, T.PromptRef>,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +next_round: U32,
  total_rounds: U32,
  seed: U32
) -> T.GameStep:
  +deck = extract_deck(prompts)
  +deck_len = U.u32_max(U.list_len_u32(T.PromptRef, deck), 1)
  +deck_pos = U.kv_get_u32(kv, "deck_pos", 0)
  +ids = U.player_ids(players)
  +n = U.list_len_u32(String, ids)
  +mc = U.u32_min(n, 8)
  +start = safe_mod(U32.mul(U.u32_sub_sat(next_round, 1), 8), U.u32_max(n, 1))
  res = deal_matchups_go(U32.to_nat(mc), 0, start, n, chall_offset(next_round, n), ids, deck, deck_pos, deck_len)
  finish_next_round_deal(res, deck, kv, players, next_round, total_rounds, n, mc, seed)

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
  mc = U.u32_max(U.kv_get_u32(kv, "matchup_cnt", U.players_count(players)), 1)
  +next_c = U32.add(cursor, 1)
  U.if_lazy(
    T.GameStep,
    U32.is_lt(next_c, mc),
    _ => U.ok_step(T.GS_DoodleDuel{prompts, entries, votes, next_c, kv}, players, "vote", round, total_rounds, timer_vote_ms(), timer_vote_ms(), seed),
    _ => U.ok_step(T.GS_DoodleDuel{prompts, entries, votes, 0, kv}, players, "scoreboard", round, total_rounds, timer_board_ms(), timer_board_ms(), seed)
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
    _ => U.ok_step(T.GS_DoodleDuel{prompts, entries, votes, 0, kv}, players, "gameover", round, total_rounds, 0, 0, seed)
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
  +seed: U32,
  +lang: T.Lang
) -> T.GameStep:
  s4 = U.if_lazy(
    T.GameStep,
    String.eq(phase, "scoreboard"),
    _ => advance_from_board(prompts, entries, votes, kv, players, round, total_rounds, seed),
    _ => U.noop_step(T.GS_DoodleDuel{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, 0, 0, seed)
  )
  s3 = U.if_lazy(
    T.GameStep,
    String.eq(phase, "reveal"),
    _ => advance_from_reveal(prompts, entries, votes, cursor, kv, players, round, total_rounds, seed),
    _ => s4
  )
  s2 = U.if_lazy(
    T.GameStep,
    String.eq(phase, "vote"),
    _ => score_and_enter_reveal(prompts, entries, votes, cursor, kv, players, round, total_rounds, seed, lang),
    _ => s3
  )
  s1 = U.if_lazy(
    T.GameStep,
    String.eq(phase, "draw_challenger"),
    _ => U.ok_step(T.GS_DoodleDuel{prompts, entries, votes, 0, kv}, players, "vote", round, total_rounds, timer_vote_ms(), timer_vote_ms(), seed),
    _ => s2
  )
  U.if_lazy(
    T.GameStep,
    String.eq(phase, "draw_champ"),
    _ => U.ok_step(T.GS_DoodleDuel{prompts, entries, votes, 0, kv}, players, "draw_challenger", round, total_rounds, timer_draw_ms(), timer_draw_ms(), seed),
    _ => s1
  )

def advance_phase(
  state: T.GameState,
  players: List<&2, T.Player>,
  phase: String,
  round: U32,
  total_rounds: U32,
  seed: U32,
  lang: T.Lang
) -> T.GameStep:
  match state:
    case T.GS_DoodleDuel{prompts, entries, votes, cursor, kv}:
      advance_phase_go(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, seed, lang)
    case other:
      U.noop_step(other, players, phase, round, total_rounds, 0, 0, seed)

# --- Action Handlers ---
def handle_champ_submit_save(
  +prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +cursor: U32,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +round: U32,
  +total_rounds: U32,
  +timer_ms: U32,
  +timer_total_ms: U32,
  +seed: U32,
  lang: T.Lang,
  pid: String,
  +slot: U32,
  +raw_name: String,
  drawing: String
) -> T.GameStep:
  nm = cap_text(U.pick_str(String.is_empty(String.trim(raw_name)), U.lang_text(lang, "Mystery Champ", "Campeón Misterioso"), raw_name), max_name_chars())
  +eid = entry_id_champ(slot)
  new_e = {T.EntryRec{eid, pid, slot, nm, drawing, 1, False{}} : T.Entry}
  +next_entries = replace_entry_by_id(entries, eid, new_e)
  done = count_entries_num(next_entries, 1, 0)
  need = U.kv_get_u32(kv, "matchup_cnt", U.players_count(players))
  U.if_lazy(
    T.GameStep,
    U32.is_ge(done, need),
    _ => U.ok_step(T.GS_DoodleDuel{prompts, next_entries, votes, 0, kv}, players, "draw_challenger", round, total_rounds, timer_draw_ms(), timer_draw_ms(), seed),
    _ => U.ok_step(T.GS_DoodleDuel{prompts, next_entries, votes, cursor, kv}, players, "draw_champ", round, total_rounds, timer_ms, timer_total_ms, seed)
  )

def handle_champ_submit_slot(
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
  lang: T.Lang,
  pid: String,
  raw_name: String,
  drawing: String
) -> T.GameStep:
  match mp:
    case None{}:
      U.err_step("NO_MATCHUP", "You have no matchup in this round.", "No tienes duelo en esta ronda.", T.GS_DoodleDuel{prompts, entries, votes, cursor, kv}, players, "draw_champ", round, total_rounds, timer_ms, timer_total_ms, seed)
    case Some{T.PRef{slot, _, _, _, _, _, _, _, _, _}}:
      handle_champ_submit_save(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, slot, raw_name, drawing)

def handle_champ_submit(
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
  lang: T.Lang,
  +pid: String,
  +payload: J.JVal
) -> T.GameStep:
  +drawing = J.get_str(payload, "drawing", "")
  too_big = U32.is_gt(U.str_len_u32(drawing), max_drawing_chars())
  U.if_lazy(
    T.GameStep,
    too_big,
    _ => U.err_step("DRAWING_TOO_LARGE", "Drawing is too large (max 10 KB).", "El dibujo es demasiado grande (máx. 10 KB).", T.GS_DoodleDuel{prompts, entries, votes, cursor, kv}, players, "draw_champ", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => handle_champ_submit_slot(find_champ_slot(prompts, pid), prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, J.get_str(payload, "name", ""), drawing)
  )

def handle_tag_in_save(
  +prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +cursor: U32,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +round: U32,
  +total_rounds: U32,
  +timer_ms: U32,
  +timer_total_ms: U32,
  +seed: U32,
  lang: T.Lang,
  +pid: String,
  +slot: U32,
  prev_draw: String
) -> T.GameStep:
  +raw_nm = U.kv_get(kv, "prev_win_name_" ++ pid, "")
  nm = cap_text(U.pick_str(String.is_empty(String.trim(raw_nm)), U.lang_text(lang, "Returning Champ", "Campeón que Regresa"), raw_nm), max_name_chars())
  +eid = entry_id_champ(slot)
  new_e = {T.EntryRec{eid, pid, slot, nm, prev_draw, 1, True{}} : T.Entry}
  +next_entries = replace_entry_by_id(entries, eid, new_e)
  done = count_entries_num(next_entries, 1, 0)
  need = U.kv_get_u32(kv, "matchup_cnt", U.players_count(players))
  U.if_lazy(
    T.GameStep,
    U32.is_ge(done, need),
    _ => U.ok_step(T.GS_DoodleDuel{prompts, next_entries, votes, 0, kv}, players, "draw_challenger", round, total_rounds, timer_draw_ms(), timer_draw_ms(), seed),
    _ => U.ok_step(T.GS_DoodleDuel{prompts, next_entries, votes, cursor, kv}, players, "draw_champ", round, total_rounds, timer_ms, timer_total_ms, seed)
  )

def handle_tag_in_slot(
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
  lang: T.Lang,
  pid: String,
  prev_draw: String
) -> T.GameStep:
  match mp:
    case None{}:
      U.err_step("NO_MATCHUP", "You have no matchup in this round.", "No tienes duelo en esta ronda.", T.GS_DoodleDuel{prompts, entries, votes, cursor, kv}, players, "draw_champ", round, total_rounds, timer_ms, timer_total_ms, seed)
    case Some{T.PRef{slot, _, _, _, _, _, _, _, _, _}}:
      handle_tag_in_save(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, slot, prev_draw)

def handle_tag_in(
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
  lang: T.Lang,
  +pid: String
) -> T.GameStep:
  +prev_draw = U.kv_get(kv, "prev_win_draw_" ++ pid, "")
  +can_tag = Bool.and(U32.is_eq(round, 2), U.bool_not(String.is_empty(prev_draw)))
  U.if_lazy(
    T.GameStep,
    U.bool_not(can_tag),
    _ => U.err_step("NO_PREV_CHAMP", "No previous winning champion available to tag in.", "No hay un campeón ganador previo disponible.", T.GS_DoodleDuel{prompts, entries, votes, cursor, kv}, players, "draw_champ", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => handle_tag_in_slot(find_champ_slot(prompts, pid), prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, prev_draw)
  )

def handle_swap_apply(
  +prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  votes: List<&2, T.VoteRec>,
  cursor: U32,
  +kv: List<&2, T.KV>,
  players: List<&2, T.Player>,
  +round: U32,
  total_rounds: U32,
  timer_ms: U32,
  timer_total_ms: U32,
  seed: U32,
  lang: T.Lang,
  +slot: U32,
  p1: String,
  p2: String
) -> T.GameStep:
  +deck = extract_deck(prompts)
  +deck_len = U.u32_max(U.list_len_u32(T.PromptRef, deck), 1)
  +deck_pos = U.kv_get_u32(kv, "deck_pos", 0)
  +new_pr = get_deck_prompt(deck, deck_pos, deck_len, slot, p1, p2)
  new_title = U.prompt_text(new_pr, lang)
  next_prompts = replace_prompt_by_idx(prompts, slot, new_pr)
  kv1 = U.kv_set(kv, swap_kv_key(round, slot), new_title)
  kv2 = U.kv_set_u32(kv1, "deck_pos", U32.add(deck_pos, 1))
  U.ok_step(T.GS_DoodleDuel{next_prompts, entries, votes, cursor, kv2}, players, "draw_challenger", round, total_rounds, timer_ms, timer_total_ms, U.lcg_next(seed))

def handle_swap_slot(
  mp: Maybe<&2, T.PromptRef>,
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
  lang: T.Lang
) -> T.GameStep:
  match mp:
    case None{}:
      U.err_step("NO_MATCHUP", "No challenger matchup found.", "No se encontró tu duelo de retador.", T.GS_DoodleDuel{prompts, entries, votes, cursor, kv}, players, "draw_challenger", round, total_rounds, timer_ms, timer_total_ms, seed)
    case Some{T.PRef{+slot, +p1, +p2, _, _, _, _, _, _, _}}:
      already = is_swapped_slot(kv, round, slot)
      U.if_lazy(
        T.GameStep,
        already,
        _ => U.err_step("ALREADY_SWAPPED", "You already swapped your title this round.", "Ya cambiaste el título en esta ronda.", T.GS_DoodleDuel{prompts, entries, votes, cursor, kv}, players, "draw_challenger", round, total_rounds, timer_ms, timer_total_ms, seed),
        _ => handle_swap_apply(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, slot, p1, p2)
      )

def handle_chall_submit_save(
  +prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +cursor: U32,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +round: U32,
  +total_rounds: U32,
  +timer_ms: U32,
  +timer_total_ms: U32,
  +seed: U32,
  lang: T.Lang,
  pid: String,
  +slot: U32,
  +raw_name: String,
  drawing: String
) -> T.GameStep:
  nm = cap_text(U.pick_str(String.is_empty(String.trim(raw_name)), U.lang_text(lang, "Mystery Challenger", "Retador Misterioso"), raw_name), max_name_chars())
  +eid = entry_id_chall(slot)
  sw = is_swapped_slot(kv, round, slot)
  new_e = {T.EntryRec{eid, pid, slot, nm, drawing, 2, sw} : T.Entry}
  +next_entries = replace_entry_by_id(entries, eid, new_e)
  done = count_entries_num(next_entries, 2, 0)
  need = U.kv_get_u32(kv, "matchup_cnt", U.players_count(players))
  U.if_lazy(
    T.GameStep,
    U32.is_ge(done, need),
    _ => U.ok_step(T.GS_DoodleDuel{prompts, next_entries, votes, 0, kv}, players, "vote", round, total_rounds, timer_vote_ms(), timer_vote_ms(), seed),
    _ => U.ok_step(T.GS_DoodleDuel{prompts, next_entries, votes, cursor, kv}, players, "draw_challenger", round, total_rounds, timer_ms, timer_total_ms, seed)
  )

def handle_chall_submit_slot(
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
  lang: T.Lang,
  pid: String,
  raw_name: String,
  drawing: String
) -> T.GameStep:
  match mp:
    case None{}:
      U.err_step("NO_MATCHUP", "You have no challenger matchup.", "No tienes duelo de retador.", T.GS_DoodleDuel{prompts, entries, votes, cursor, kv}, players, "draw_challenger", round, total_rounds, timer_ms, timer_total_ms, seed)
    case Some{T.PRef{slot, _, _, _, _, _, _, _, _, _}}:
      handle_chall_submit_save(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, slot, raw_name, drawing)

def handle_chall_submit_check(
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
  lang: T.Lang,
  +pid: String,
  +payload: J.JVal
) -> T.GameStep:
  +drawing = J.get_str(payload, "drawing", "")
  too_big = U32.is_gt(U.str_len_u32(drawing), max_drawing_chars())
  U.if_lazy(
    T.GameStep,
    too_big,
    _ => U.err_step("DRAWING_TOO_LARGE", "Drawing is too large (max 10 KB).", "El dibujo es demasiado grande (máx. 10 KB).", T.GS_DoodleDuel{prompts, entries, votes, cursor, kv}, players, "draw_challenger", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => handle_chall_submit_slot(find_chall_slot(prompts, pid), prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, J.get_str(payload, "name", ""), drawing)
  )

def handle_chall_action(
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
  +lang: T.Lang,
  +pid: String,
  +kind: String,
  payload: J.JVal
) -> T.GameStep:
  on_submit = U.if_lazy(
    T.GameStep,
    String.eq(kind, "submit"),
    _ => handle_chall_submit_check(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, payload),
    _ => U.noop_step(T.GS_DoodleDuel{prompts, entries, votes, cursor, kv}, players, "draw_challenger", round, total_rounds, timer_ms, timer_total_ms, seed)
  )
  U.if_lazy(
    T.GameStep,
    String.eq(kind, "swap"),
    _ => handle_swap_slot(find_chall_slot(prompts, pid), prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang),
    _ => on_submit
  )

def handle_vote_record(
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
  +lang: T.Lang,
  pid: String,
  p1: String,
  p2: String,
  n: U32,
  choice: String
) -> T.GameStep:
  +next_votes = {Con{T.VoteItem{pid, cursor, choice, 0}, votes} : List<&2, T.VoteRec>}
  U.if_lazy(
    T.GameStep,
    all_voted_slot(next_votes, cursor, p1, p2, n),
    _ => score_and_enter_reveal(prompts, entries, next_votes, cursor, kv, players, round, total_rounds, seed, lang),
    _ => U.ok_step(T.GS_DoodleDuel{prompts, entries, next_votes, cursor, kv}, players, "vote", round, total_rounds, timer_ms, timer_total_ms, seed)
  )

def handle_vote_action(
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
  +lang: T.Lang,
  +pid: String,
  payload: J.JVal
) -> T.GameStep:
  +ch = String.to_lower(String.trim(J.get_str(payload, "choice", "")))
  valid_ch = Bool.or(String.eq(ch, "champ"), String.eq(ch, "challenger"))
  +mp = U.find_prompt_idx(prompts, cursor)
  +p1 = slot_p1(mp)
  +p2 = slot_p2(mp)
  +n = U.players_count(players)
  elig = player_eligible_vote(pid, p1, p2, n)
  already = U.has_voted_slot(votes, pid, cursor)
  step_go = U.if_lazy(
    T.GameStep,
    already,
    _ => U.err_step("ALREADY_VOTED", "You already voted on this duel.", "Ya votaste en este duelo.", T.GS_DoodleDuel{prompts, entries, votes, cursor, kv}, players, "vote", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => handle_vote_record(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, p1, p2, n, ch)
  )
  step_elig = U.if_lazy(
    T.GameStep,
    elig,
    _ => step_go,
    _ => U.err_step("CANNOT_VOTE_OWN", "Sit back — you drew in this duel!", "Espera — ¡tú dibujaste en este duelo!", T.GS_DoodleDuel{prompts, entries, votes, cursor, kv}, players, "vote", round, total_rounds, timer_ms, timer_total_ms, seed)
  )
  U.if_lazy(
    T.GameStep,
    valid_ch,
    _ => step_elig,
    _ => U.err_step("INVALID_CHOICE", "Choose champ or challenger.", "Elige campeón o retador.", T.GS_DoodleDuel{prompts, entries, votes, cursor, kv}, players, "vote", round, total_rounds, timer_ms, timer_total_ms, seed)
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
  +lang: T.Lang,
  +pid: String,
  +kind: String,
  +payload: J.JVal
) -> T.GameStep:
  is_champ_sub = Bool.and(String.eq(phase, "draw_champ"), String.eq(kind, "submit"))
  is_tag_in = Bool.and(String.eq(phase, "draw_champ"), String.eq(kind, "tag_in"))
  s3 = U.if_lazy(
    T.GameStep,
    Bool.and(String.eq(phase, "vote"), String.eq(kind, "vote")),
    _ => handle_vote_action(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, payload),
    _ => U.noop_step(T.GS_DoodleDuel{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)
  )
  s2 = U.if_lazy(
    T.GameStep,
    String.eq(phase, "draw_challenger"),
    _ => handle_chall_action(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload),
    _ => s3
  )
  s1b = U.if_lazy(
    T.GameStep,
    is_tag_in,
    _ => handle_tag_in(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid),
    _ => s2
  )
  s1 = U.if_lazy(
    T.GameStep,
    is_champ_sub,
    _ => handle_champ_submit(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, payload),
    _ => s1b
  )
  U.if_lazy(
    T.GameStep,
    String.eq(kind, "skip_timer"),
    _ => advance_phase_go(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, seed, lang),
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
    case T.GS_DoodleDuel{prompts, entries, votes, cursor, kv}:
      on_action_go(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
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
  +lang: T.Lang,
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
      _ => advance_phase(state, players, phase, round, total_rounds, seed, lang),
      _ => U.noop_step(state, players, phase, round, total_rounds, U32.sub(timer_ms, dt_ms), timer_total_ms, seed)
    )
  )

def has_prompt_slot(mp: Maybe<&2, T.PromptRef>) -> Bool:
  match mp:
    case None{}: False{}
    case Some{_}: True{}

# --- View Renderers ---
def render_draw_champ_go(
  prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +round: U32,
  +is_duet: Bool,
  +lang: T.Lang,
  is_tv: Bool,
  +viewer_id: String
) -> String:
  match is_tv:
    case True{}:
      J.obj([
        J.field_str("stage", "champ"),
        J.field_bool("is_duet", is_duet),
        J.field_u32("done_count", count_entries_num(entries, 1, 0)),
        J.field_u32("total_count", U.kv_get_u32(kv, "matchup_cnt", U.players_count(players)))
      ])
    case False{}:
      +mp = find_champ_slot(prompts, viewer_id)
      +assigned = has_prompt_slot(mp)
      +prev_draw = U.kv_get(kv, "prev_win_draw_" ++ viewer_id, "")
      +prev_name = U.kv_get(kv, "prev_win_name_" ++ viewer_id, "")
      +can_tag = Bool.and(assigned, Bool.and(U32.is_eq(round, 2), U.bool_not(String.is_empty(prev_draw))))
      +base_fs = {[
        J.field_str("role", "champ"),
        J.field_bool("assigned", assigned),
        J.field_bool("is_duet", is_duet),
        J.field_str("title", slot_title(mp, lang)),
        J.field_str("subtitle", slot_sub(mp, lang)),
        J.field_bool("can_tag_in", can_tag)
      ] : List<&2, String>}
      J.obj(U.if_lazy(List<&2, String>, can_tag,
        _ => Con{J.field_str("prev_champ_name", prev_name), Con{J.field_str("prev_champ_drawing", prev_draw), base_fs}},
        _ => base_fs))

def render_draw_champ(
  prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  round: U32,
  lang: T.Lang,
  is_tv: Bool,
  viewer_id: String
) -> String:
  render_draw_champ_go(prompts, entries, kv, players, round, U32.is_eq(U.players_count(players), 2), lang, is_tv, viewer_id)

def render_draw_chall_phone(mp: Maybe<&2, T.PromptRef>, kv: List<&2, T.KV>, round: U32, +is_duet: Bool, +lang: T.Lang) -> String:
  match mp:
    case None{}:
      J.obj([
        J.field_str("role", "challenger"),
        J.field_bool("assigned", False{}),
        J.field_bool("is_duet", is_duet),
        J.field_str("title", U.lang_text(lang, "Challenger", "Retador")),
        J.field_str("subtitle", ""),
        J.field_bool("can_swap", False{}),
        J.field_bool("swapped", False{})
      ])
    case Some{T.PRef{+slot, p1, p2, en, es, se, ss, ee, es2, tag}}:
      +pr = {T.PRef{slot, p1, p2, en, es, se, ss, ee, es2, tag} : T.PromptRef}
      +sw = is_swapped_slot(kv, round, slot)
      J.obj([
        J.field_str("role", "challenger"),
        J.field_bool("assigned", True{}),
        J.field_bool("is_duet", is_duet),
        J.field_str("title", U.prompt_text(pr, lang)),
        J.field_str("subtitle", U.prompt_sub(pr, lang)),
        J.field_bool("can_swap", U.bool_not(sw)),
        J.field_bool("swapped", sw)
      ])

def render_draw_chall_go(
  prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  kv: List<&2, T.KV>,
  players: List<&2, T.Player>,
  round: U32,
  +is_duet: Bool,
  lang: T.Lang,
  is_tv: Bool,
  viewer_id: String
) -> String:
  # STRICT PRIVACY: never send champion's drawing or name during draw_challenger
  match is_tv:
    case True{}:
      J.obj([
        J.field_str("stage", "challenger"),
        J.field_bool("is_duet", is_duet),
        J.field_u32("done_count", count_entries_num(entries, 2, 0)),
        J.field_u32("total_count", U.kv_get_u32(kv, "matchup_cnt", U.players_count(players)))
      ])
    case False{}:
      render_draw_chall_phone(find_chall_slot(prompts, viewer_id), kv, round, is_duet, lang)

def render_draw_chall(
  prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  round: U32,
  lang: T.Lang,
  is_tv: Bool,
  viewer_id: String
) -> String:
  render_draw_chall_go(prompts, entries, kv, players, round, U32.is_eq(U.players_count(players), 2), lang, is_tv, viewer_id)

def render_vote(
  prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  +votes: List<&2, T.VoteRec>,
  +cursor: U32,
  players: List<&2, T.Player>,
  +lang: T.Lang,
  is_tv: Bool,
  +viewer_id: String
) -> String:
  # STRICT PRIVACY: no artist names or IDs during vote
  +mp = U.find_prompt_idx(prompts, cursor)
  p1 = slot_p1(mp)
  p2 = slot_p2(mp)
  +n = U.players_count(players)
  +is_duet = U32.is_eq(n, 2)
  +live_cv = U.count_votes_choice(votes, cursor, "champ", 0)
  +live_xv = U.count_votes_choice(votes, cursor, "challenger", 0)
  +elig_cnt = eligible_voter_count(n)
  can_v = Bool.and(
    U.bool_not(is_tv),
    Bool.and(
      player_eligible_vote(viewer_id, p1, p2, n),
      U.bool_not(U.has_voted_slot(votes, viewer_id, cursor))
    )
  )
  +ec = find_entry_slot_num(entries, cursor, 1)
  +ex = find_entry_slot_num(entries, cursor, 2)
  champ_obj = J.obj([
    J.field_str("name", entry_name(ec, U.lang_text(lang, "Mystery Champ", "Campeón Misterioso"))),
    J.field_str("drawing", entry_drawing(ec))
  ])
  chall_obj = J.obj([
    J.field_str("name", entry_name(ex, U.lang_text(lang, "Mystery Challenger", "Retador Misterioso"))),
    J.field_str("drawing", entry_drawing(ex))
  ])
  J.obj([
    J.field_u32("cursor", cursor),
    J.field_bool("is_duet", is_duet),
    J.field_str("title", slot_title(mp, lang)),
    J.field_bool("can_vote", can_v),
    J.field_u32("live_champ_votes", live_cv),
    J.field_u32("live_chall_votes", live_xv),
    J.field_u32("eligible_voters", elig_cnt),
    J.field_bool("champ_tagged_in", entry_flag(ec)),
    J.field("champ", champ_obj),
    J.field("challenger", chall_obj)
  ])

def render_reveal(
  prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  +cursor: U32,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +lang: T.Lang
) -> String:
  +mp = U.find_prompt_idx(prompts, cursor)
  +p1 = slot_p1(mp)
  +p2 = slot_p2(mp)
  +is_duet = U32.is_eq(U.players_count(players), 2)
  +ec = find_entry_slot_num(entries, cursor, 1)
  +ex = find_entry_slot_num(entries, cursor, 2)
  +c_str = U32.show(cursor)
  cv = U.kv_get_u32(kv, "rv_cv_" ++ c_str, 0)
  xv = U.kv_get_u32(kv, "rv_xv_" ++ c_str, 0)
  cp = U.kv_get_u32(kv, "rv_cp_" ++ c_str, 0)
  xp = U.kv_get_u32(kv, "rv_xp_" ++ c_str, 0)
  uw = String.eq(U.kv_get(kv, "rv_uw_" ++ c_str, "0"), "1")
  champ_obj = J.obj([
    J.field_str("name", entry_name(ec, U.lang_text(lang, "Mystery Champ", "Campeón Misterioso"))),
    J.field_str("artist_id", p1),
    J.field_str("artist", U.player_name(players, p1)),
    J.field_str("drawing", entry_drawing(ec)),
    J.field_u32("votes", cv),
    J.field_u32("points", cp)
  ])
  chall_obj = J.obj([
    J.field_str("name", entry_name(ex, U.lang_text(lang, "Mystery Challenger", "Retador Misterioso"))),
    J.field_str("artist_id", p2),
    J.field_str("artist", U.player_name(players, p2)),
    J.field_str("drawing", entry_drawing(ex)),
    J.field_u32("votes", xv),
    J.field_u32("points", xp)
  ])
  J.obj([
    J.field_u32("cursor", cursor),
    J.field_bool("is_duet", is_duet),
    J.field_bool("champ_tagged_in", entry_flag(ec)),
    J.field_str("title", slot_title(mp, lang)),
    J.field_bool("underdog_won", uw),
    J.field("champ", champ_obj),
    J.field("challenger", chall_obj)
  ])

def render_board_view(players: List<&2, T.Player>, +round: U32, total_rounds: U32, +lang: T.Lang, +is_final: Bool) -> String:
  title_mid = U.lang_text(lang, "Round " ++ U32.show(round) ++ " Standings", "Tabla de la Ronda " ++ U32.show(round))
  title_fin = U.lang_text(lang, "Doodle Duel — Final Results", "Doodle Duel — Resultados Finales")
  note_mid = U.pick_str(
    U32.is_lt(round, total_rounds),
    U.lang_text(lang, "Next round: even wilder champions!", "¡Siguiente ronda: campeones más locos!"),
    U.lang_text(lang, "Final scores coming up!", "¡Ya vienen los resultados finales!")
  )
  note_fin = U.lang_text(lang, "Thanks for drawing!", "¡Gracias por dibujar!")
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
  v4 = U.if_lazy(
    String,
    String.eq(phase, "scoreboard"),
    _ => render_board_view(players, round, total_rounds, lang, False{}),
    _ => render_board_view(players, round, total_rounds, lang, True{})
  )
  v3 = U.if_lazy(
    String,
    String.eq(phase, "reveal"),
    _ => render_reveal(prompts, entries, cursor, kv, players, lang),
    _ => v4
  )
  v2 = U.if_lazy(
    String,
    String.eq(phase, "vote"),
    _ => render_vote(prompts, entries, votes, cursor, players, lang, is_tv, viewer_id),
    _ => v3
  )
  v1 = U.if_lazy(
    String,
    String.eq(phase, "draw_challenger"),
    _ => render_draw_chall(prompts, entries, kv, players, round, lang, is_tv, viewer_id),
    _ => v2
  )
  U.if_lazy(
    String,
    String.eq(phase, "draw_champ"),
    _ => render_draw_champ(prompts, entries, kv, players, round, lang, is_tv, viewer_id),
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
    case T.GS_DoodleDuel{prompts, entries, votes, cursor, kv}:
      render_view_go(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, lang, is_tv, viewer_id)
    case _:
      render_board_view(players, round, total_rounds, lang, True{})

# --- Required export 5: has_submitted ---
def has_submitted(state: T.GameState, +phase: String, +pid: String) -> Bool:
  match state:
    case T.GS_DoodleDuel{+prompts, +entries, votes, cursor, _}:
      h2 = U.if_lazy(Bool, String.eq(phase, "vote"), _ => U.has_voted_slot(votes, pid, cursor), _ => False{})
      h1 = U.if_lazy(Bool, String.eq(phase, "draw_challenger"),
        _ => U.bool_or_lazy(U.bool_not(has_prompt_slot(find_chall_slot(prompts, pid))), _ => has_entry_owner_num(entries, pid, 2)),
        _ => h2)
      U.if_lazy(Bool, String.eq(phase, "draw_champ"),
        _ => U.bool_or_lazy(U.bool_not(has_prompt_slot(find_champ_slot(prompts, pid))), _ => has_entry_owner_num(entries, pid, 1)),
        _ => h1)
    case _:
      False{}
