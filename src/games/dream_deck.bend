# src/games/dream_deck.bend — Dream Deck (Baraja de Sueños, Dixit-style storytelling card game)
import Base
import ../types.bend as T
import ../json.bend as J
import ../util.bend as U

# --- Constants ---
def clue_ms() -> U32: 60000
def decoy_ms() -> U32: 45000
def vote_ms() -> U32: 40000
def reveal_ms() -> U32: 12000
def board_ms() -> U32: 7000
def hand_size() -> U32: 6

# --- Pure Dixit Scoring Helpers (exported for LAWS.bend) ---
def dixit_storyteller_points(+correct_votes: U32, +total_guessers: U32) -> U32:
  U.if_lazy(U32, U32.is_le(total_guessers, 1),
    _ => U.pick_u32(U32.is_ge(correct_votes, 1), 300, 0),
    _ => U.pick_u32(Bool.or(U32.is_zero(correct_votes), U32.is_eq(correct_votes, total_guessers)), 0, 300))

def dixit_guesser_base_points(+correct_votes: U32, +total_guessers: U32, +guessed_right: Bool) -> U32:
  U.if_lazy(U32, U32.is_le(total_guessers, 1),
    _ => U.pick_u32(guessed_right, 300, 100),
    _ => U.if_lazy(U32, Bool.or(U32.is_zero(correct_votes), U32.is_eq(correct_votes, total_guessers)),
      _ => 200,
      _ => U.pick_u32(guessed_right, 300, 0)))

def dixit_decoy_bonus(+votes_on_own_card: U32) -> U32:
  U32.mul(votes_on_own_card, 100)

def dixit_outcome(+correct_votes: U32, +total_guessers: U32) -> String:
  U.if_lazy(String, U32.is_le(total_guessers, 1),
    _ => U.pick_str(U32.is_ge(correct_votes, 1), "duo_hit", "duo_miss"),
    _ => U.if_lazy(String, U32.is_eq(correct_votes, total_guessers),
      _ => "all",
      _ => U.pick_str(U32.is_zero(correct_votes), "none", "sweet")))

# --- KV key helpers ---
def k_hand(pid: String, slot: U32) -> String:
  "hand_" ++ pid ++ "_" ++ U32.show(slot)

def k_delta(pid: String) -> String:
  "delta_" ++ pid

# --- String & Player helpers ---
def cap_str_step(c: Char, rest: Unit -> String, zero: Bool) -> String:
  match zero:
    case True{}: SNil{}
    case False{}: SCon{c, rest(Unit{})}

def cap_str(s: String, +rem: U32) -> String:
  match s:
    case SNil{}: SNil{}
    case SCon{c, t}:
      cap_str_step(c, _ => cap_str(t, U32.sub(rem, 1)), U32.is_zero(rem))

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

def k_decoy(pid: String) -> String:
  "dec_" ++ pid

def player_idx_of_go(ps: List<&2, T.Player>, +target: String, +idx: U32) -> Maybe<&2, U32>:
  match ps:
    case Nil{}: None{}
    case Con{T.PlayerRec{pid, _, _, _, _, _, _}, t}:
      U.if_lazy(Maybe<&2, U32>, String.eq(pid, target),
        _ => Some{idx},
        _ => player_idx_of_go(t, target, U32.add(idx, 1)))

def in_decoy_window(+st_idx: U32, +p_idx: U32, +pc: U32) -> Bool:
  +dist = U32.mod(U32.sub(U32.add(p_idx, pc), st_idx), pc)
  Bool.and(U32.is_ge(dist, 1), U32.is_le(dist, 7))

def is_decoy_submitter_idx(mst: Maybe<&2, U32>, mp: Maybe<&2, U32>, +pc: U32) -> Bool:
  match mst mp:
    case Some{+st_idx} Some{+p_idx}:
      U.if_lazy(Bool, U32.is_eq(st_idx, p_idx),
        _ => False{},
        _ => U.if_lazy(Bool, U32.is_le(pc, 8),
          _ => True{},
          _ => in_decoy_window(st_idx, p_idx, pc)))
    case _ _: False{}

def is_decoy_submitter(+players: List<&2, T.Player>, +st_id: String, +pid: String) -> Bool:
  +pc = U.players_count(players)
  U.if_lazy(Bool, String.eq(pid, st_id),
    _ => False{},
    _ => is_decoy_submitter_idx(player_idx_of_go(players, st_id, 0), player_idx_of_go(players, pid, 0), pc))

def set_decoy_flags_go(ps: List<&2, T.Player>, +all_ps: List<&2, T.Player>, +st_id: String, kv: List<&2, T.KV>) -> List<&2, T.KV>:
  match ps:
    case Nil{}: kv
    case Con{T.PlayerRec{+pid, _, _, _, _, _, _}, t}:
      +flag = U.pick_str(is_decoy_submitter(all_ps, st_id, pid), "1", "0")
      set_decoy_flags_go(t, all_ps, st_id, U.kv_set(kv, k_decoy(pid), flag))

def calc_total_rounds(+pc: U32) -> U32:
  U.pick_u32(U32.is_le(pc, 2), 4, U.u32_min(pc, 8))

def parse_u32_or(m: Maybe<&2, U32>, defv: U32) -> U32:
  match m:
    case None{}: defv
    case Some{n}: n

def next_cursor_mod(+cur: U32, +n: U32) -> U32:
  U32.mod(U32.add(cur, 1), U.u32_max(n, 1))

# --- Fallback deck (6 dummy cards) ---
def fallback_cards() -> List<&2, T.PromptItem>:
  [
    T.PItem{"card_01", "A tidal lullaby wound by brass", "Una canción de marea con cuerda de latón", "Clockwork whale", "Ballena mecánica", "/dream_cards/card_01.svg", "/dream_cards/card_01.svg", "card"},
    T.PItem{"card_02", "Every step rings like a secret", "Cada escalón suena como un secreto", "Spiral staircase", "Escalera de cristal", "/dream_cards/card_02.svg", "/dream_cards/card_02.svg", "card"},
    T.PItem{"card_03", "Shelter borrowed from the wind", "Un refugio prestado por el viento", "Red umbrella", "Paraguas rojo", "/dream_cards/card_03.svg", "/dream_cards/card_03.svg", "card"},
    T.PItem{"card_04", "A song that bends the hour", "Una melodía que dobla las horas", "Fox violinist", "Zorro violinista", "/dream_cards/card_04.svg", "/dream_cards/card_04.svg", "card"},
    T.PItem{"card_05", "Roots that remember every chapter", "Raíces que recuerdan cada capítulo", "Book tree", "Árbol de libro", "/dream_cards/card_05.svg", "/dream_cards/card_05.svg", "card"},
    T.PItem{"card_06", "A small door into the quiet", "Una puerta pequeña hacia el silencio", "Brass keyhole", "Cerradura de latón", "/dream_cards/card_06.svg", "/dream_cards/card_06.svg", "card"}
  ]

def fallback_pref() -> T.PromptRef:
  T.PRef{0, "card_01", "", "A tidal lullaby wound by brass", "Una canción de marea con cuerda de latón", "Clockwork whale", "Ballena mecánica", "/dream_cards/card_01.svg", "/dream_cards/card_01.svg", "card"}

def item_id_of(p: T.PromptItem) -> String:
  match p:
    case T.PItem{id, _, _, _, _, _, _, _}: id

def items_to_refs(xs: List<&2, T.PromptItem>, +idx: U32) -> List<&2, T.PromptRef>:
  match xs:
    case Nil{}: Nil{}
    case Con{+p, t}:
      Con{U.prompt_item_to_ref(p, idx, item_id_of(p), ""), items_to_refs(t, U32.add(idx, 1))}

def ensure_deck(+prompts: List<&2, T.PromptItem>) -> List<&2, T.PromptItem>:
  +len = U.list_len_u32(T.PromptItem, prompts)
  U.pick_a(List<&2, T.PromptItem>, U32.is_gt(len, 0), prompts, fallback_cards())

def get_card_at_go(is_zero: Bool, prompts: List<&2, T.PromptRef>, +n: U32, +idx: U32) -> T.PromptRef:
  match is_zero:
    case True{}: fallback_pref()
    case False{}: U.list_get_u32(T.PromptRef, prompts, U32.mod(idx, n), fallback_pref())

def get_card_at(+prompts: List<&2, T.PromptRef>, +idx: U32) -> T.PromptRef:
  +n = U.list_len_u32(T.PromptRef, prompts)
  get_card_at_go(U32.is_zero(n), prompts, n, idx)

def card_id_of(p: T.PromptRef, +fallback_idx: U32) -> String:
  match p:
    case T.PRef{_, +p1, _, _, _, _, _, _, _, _}:
      U.pick_str(String.is_empty(p1), "card_" ++ U32.show(fallback_idx), p1)

# --- Hand dealing & initialization ---
def deal_hand_slots(fuel: Nat, +pid: String, +slot: U32, +n: U32, +cur: U32, kv: List<&2, T.KV>) -> U32 & List<&2, T.KV>:
  match fuel:
    case 0n: (cur, kv)
    case 1n+p:
      +idx = U32.mod(cur, U.u32_max(n, 1))
      +kv2 = U.kv_set_u32(kv, k_hand(pid, slot), idx)
      deal_hand_slots(p, pid, U32.add(slot, 1), n, next_cursor_mod(idx, n), kv2)

def deal_all_hands_k(res: U32 & List<&2, T.KV>, k: U32 -> List<&2, T.KV> -> U32 & List<&2, T.KV>) -> U32 & List<&2, T.KV>:
  (cur2, kv2) = res
  k(cur2, kv2)

def deal_all_hands(ps: List<&2, T.Player>, +n: U32, +cur: U32, kv: List<&2, T.KV>) -> U32 & List<&2, T.KV>:
  match ps:
    case Nil{}: (cur, kv)
    case Con{T.PlayerRec{pid, _, _, _, _, _, _}, t}:
      deal_all_hands_k(deal_hand_slots(6n, pid, 0, n, cur, kv), c => k => deal_all_hands(t, n, c, k))

def init_pack(+refs: List<&2, T.PromptRef>, +players: List<&2, T.Player>, +s2: U32, deal_res: U32 & List<&2, T.KV>) -> T.GameInit:
  (cur, kv0) = deal_res
  +pc = U.players_count(players)
  +st_id = player_id_at_mod(players, 0)
  +k1 = U.kv_set(kv0, "storyteller_id", st_id)
  +k2 = U.kv_set(k1, "clue", "")
  +k3 = U.kv_set(k2, "outcome", "")
  +k4 = U.kv_set_u32(k3, "round", 1)
  +k5 = set_decoy_flags_go(players, players, st_id, k4)
  +tr = calc_total_rounds(pc)
  T.GInit{T.GS_DreamDeck{refs, Nil{}, Nil{}, cur, k5}, "clue", 1, tr, clue_ms(), clue_ms(), s2}

def init_finish(+players: List<&2, T.Player>, shuf: U32 & List<&2, T.PromptItem>) -> T.GameInit:
  (s2, deck) = shuf
  +refs = items_to_refs(deck, 0)
  +n = U.list_len_u32(T.PromptRef, refs)
  init_pack(refs, players, s2, deal_all_hands(players, n, 0, Nil{}))

def init(players: List<&2, T.Player>, +prompts: List<&2, T.PromptItem>, seed: U32) -> T.GameInit:
  +src = ensure_deck(prompts)
  init_finish(players, U.shuffle_prompts(src, seed))

# --- Counting & lookup helpers ---
def count_non_storytellers(ps: List<&2, T.Player>, +st_id: String, +acc: U32) -> U32:
  match ps:
    case Nil{}: acc
    case Con{T.PlayerRec{pid, _, _, _, _, _, _}, t}:
      is_g = U.bool_not(String.eq(pid, st_id))
      count_non_storytellers(t, st_id, U.pick_u32(is_g, U32.add(acc, 1), acc))

def count_decoy_expected(ps: List<&2, T.Player>, +st_id: String) -> U32:
  U.u32_min(count_non_storytellers(ps, st_id, 0), 7)

def count_non_st_submitted_go(ps: List<&2, T.Player>, +all_ps: List<&2, T.Player>, +st_id: String, +entries: List<&2, T.Entry>, +round: U32, +acc: U32) -> U32:
  match ps:
    case Nil{}: acc
    case Con{T.PlayerRec{+pid, _, _, _, _, _, _}, t}:
      hit = U.if_lazy(Bool, is_decoy_submitter(all_ps, st_id, pid), _ => U.has_entry_owner_slot(entries, pid, round), _ => False{})
      count_non_st_submitted_go(t, all_ps, st_id, entries, round, U.pick_u32(hit, U32.add(acc, 1), acc))

def count_non_st_submitted(+ps: List<&2, T.Player>, +st_id: String, +entries: List<&2, T.Entry>, +round: U32, +acc: U32) -> U32:
  count_non_st_submitted_go(ps, ps, st_id, entries, round, acc)

def count_non_st_voted(ps: List<&2, T.Player>, +st_id: String, +votes: List<&2, T.VoteRec>, +round: U32, +acc: U32) -> U32:
  match ps:
    case Nil{}: acc
    case Con{T.PlayerRec{+pid, _, _, _, _, _, _}, t}:
      hit = U.if_lazy(Bool, String.eq(pid, st_id), _ => False{}, _ => U.has_voted_slot(votes, pid, round))
      count_non_st_voted(t, st_id, votes, round, U.pick_u32(hit, U32.add(acc, 1), acc))

def entry_uses_card(es: List<&2, T.Entry>, +deck_idx: U32) -> Bool:
  match es:
    case Nil{}: False{}
    case Con{T.EntryRec{_, _, _, _, _, num, _}, t}:
      U.bool_or_lazy(U32.is_eq(num, deck_idx), _ => entry_uses_card(t, deck_idx))

def next_unused_card(fuel: Nat, +n: U32, +es: List<&2, T.Entry>, +cur: U32) -> U32:
  match fuel:
    case 0n: U32.mod(cur, U.u32_max(n, 1))
    case 1n+p:
      +idx = U32.mod(cur, U.u32_max(n, 1))
      U.if_lazy(U32, entry_uses_card(es, idx),
        _ => next_unused_card(p, n, es, next_cursor_mod(idx, n)),
        _ => idx)

def find_st_entry_id(es: List<&2, T.Entry>, +round: U32) -> String:
  match es:
    case Nil{}: ""
    case Con{T.EntryRec{id, _, s, _, _, _, fl}, t}:
      U.if_lazy(String, Bool.and(U32.is_eq(s, round), fl),
        _ => id,
        _ => find_st_entry_id(t, round))

def find_vote_choice_if(ch: String, rest: Unit -> String, hit: Bool) -> String:
  match hit:
    case True{}: ch
    case False{}: rest(Unit{})

def find_vote_choice(vs: List<&2, T.VoteRec>, +voter: String, +round: U32) -> String:
  match vs:
    case Nil{}: ""
    case Con{T.VoteItem{v, s, ch, _}, t}:
      find_vote_choice_if(ch, _ => find_vote_choice(t, voter, round), Bool.and(U32.is_eq(s, round), String.eq(v, voter)))

def entry_id_of(me: Maybe<&2, T.Entry>) -> String:
  match me:
    case None{}: ""
    case Some{T.EntryRec{id, _, _, _, _, _, _}}: id

def find_my_entry_id(es: List<&2, T.Entry>, +pid: String, +round: U32) -> String:
  entry_id_of(U.find_entry_owner_slot(es, pid, round))

# --- Opaque shuffle & phantom decoys ---
def retag_opaque_entries(es: List<&2, T.Entry>, +idx: U32, +round: U32) -> List<&2, T.Entry>:
  match es:
    case Nil{}: Nil{}
    case Con{T.EntryRec{_, owner, _, txt, txt2, num, fl}, t}:
      eid = "slot_" ++ U32.show(idx)
      Con{T.EntryRec{eid, owner, round, txt, txt2, num, fl}, retag_opaque_entries(t, U32.add(idx, 1), round)}

def add_phantoms_2p(+round_es: List<&2, T.Entry>, +n: U32, +cur: U32, +round: U32) -> U32 & List<&2, T.Entry>:
  +fuel = U32.to_nat(U.u32_min(U.u32_max(n, 1), 64))
  +p1 = next_unused_card(fuel, n, round_es, cur)
  +e1 = {T.EntryRec{"phantom_1", "", round, U32.show(p1), "", p1, False{}} : T.Entry}
  +es1 = {Con{e1, round_es} : List<&2, T.Entry>}
  +cur1 = next_cursor_mod(p1, n)
  +p2 = next_unused_card(fuel, n, es1, cur1)
  +e2 = {T.EntryRec{"phantom_2", "", round, U32.show(p2), "", p2, False{}} : T.Entry}
  +es2 = {Con{e2, es1} : List<&2, T.Entry>}
  +cur2 = next_cursor_mod(p2, n)
  (cur2, es2)

def enter_vote_finish(+prompts: List<&2, T.PromptRef>, +votes: List<&2, T.VoteRec>, +ncur: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, shuf: U32 & List<&2, T.Entry>) -> T.GameStep:
  (s2, shuffled) = shuf
  +opaque = retag_opaque_entries(shuffled, 0, round)
  U.ok_step(T.GS_DreamDeck{prompts, opaque, votes, ncur, kv}, players, "vote", round, total_rounds, vote_ms(), vote_ms(), s2)

def enter_vote_with_es(+prompts: List<&2, T.PromptRef>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32, ph_res: U32 & List<&2, T.Entry>) -> T.GameStep:
  (ncur, es_all) = ph_res
  enter_vote_finish(prompts, votes, ncur, kv, players, round, total_rounds, U.shuffle_entries(es_all, seed))

def enter_vote(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  +round_es = U.entries_for_slot(entries, round)
  +pc = U.players_count(players)
  +n = U.list_len_u32(T.PromptRef, prompts)
  ph_res = U.if_lazy(U32 & List<&2, T.Entry>, U32.is_eq(pc, 2),
    _ => add_phantoms_2p(round_es, n, cursor, round),
    _ => (cursor, round_es))
  enter_vote_with_es(prompts, votes, kv, players, round, total_rounds, seed, ph_res)

# --- Auto-fill missing submissions ---
def ensure_st_clue(+entries: List<&2, T.Entry>, +kv: List<&2, T.KV>, +st_id: String, +round: U32, +lang: T.Lang) -> List<&2, T.Entry> & List<&2, T.KV>:
  +has_st = U.has_entry_owner_slot(entries, st_id, round)
  +d_idx = U.kv_get_u32(kv, k_hand(st_id, 0), 0)
  +new_e = {T.EntryRec{"sub_" ++ st_id, st_id, round, U32.show(d_idx), "0", d_idx, True{}} : T.Entry}
  +es2 = U.replace_entry_by_owner_slot(entries, st_id, round, new_e)
  +def_clue = U.lang_text(lang, "A dream in motion", "Un sueño en movimiento")
  +kv2 = U.kv_set(kv, "clue", def_clue)
  U.if_lazy(List<&2, T.Entry> & List<&2, T.KV>, has_st, _ => (entries, kv), _ => (es2, kv2))

def autofill_decoy_one(+pid: String, +kv: List<&2, T.KV>, +round: U32, +entries: List<&2, T.Entry>) -> List<&2, T.Entry>:
  +has_it = U.has_entry_owner_slot(entries, pid, round)
  +d_idx = U.kv_get_u32(kv, k_hand(pid, 0), 0)
  +new_e = {T.EntryRec{"sub_" ++ pid, pid, round, U32.show(d_idx), "0", d_idx, False{}} : T.Entry}
  U.pick_a(List<&2, T.Entry>, has_it, entries, U.replace_entry_by_owner_slot(entries, pid, round, new_e))

def autofill_decoys_go(ps: List<&2, T.Player>, +all_ps: List<&2, T.Player>, +st_id: String, +kv: List<&2, T.KV>, +round: U32, +entries: List<&2, T.Entry>) -> List<&2, T.Entry>:
  match ps:
    case Nil{}: entries
    case Con{T.PlayerRec{+pid, _, _, _, _, _, _}, t}:
      +next_es = U.if_lazy(List<&2, T.Entry>, is_decoy_submitter(all_ps, st_id, pid),
        _ => autofill_decoy_one(pid, kv, round, entries),
        _ => entries)
      autofill_decoys_go(t, all_ps, st_id, kv, round, next_es)

def autofill_decoys(+ps: List<&2, T.Player>, +st_id: String, +kv: List<&2, T.KV>, +round: U32, +entries: List<&2, T.Entry>) -> List<&2, T.Entry>:
  autofill_decoys_go(ps, ps, st_id, kv, round, entries)

def enter_decoy_pack(+prompts: List<&2, T.PromptRef>, +votes: List<&2, T.VoteRec>, +cursor: U32, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32, res: List<&2, T.Entry> & List<&2, T.KV>) -> T.GameStep:
  (es2, kv2) = res
  U.ok_step(T.GS_DreamDeck{prompts, es2, votes, cursor, kv2}, players, "decoy", round, total_rounds, decoy_ms(), decoy_ms(), seed)

def enter_decoy_auto(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  +st_id = U.kv_get(kv, "storyteller_id", player_id_at_mod(players, 0))
  enter_decoy_pack(prompts, votes, cursor, players, round, total_rounds, seed, ensure_st_clue(entries, kv, st_id, round, lang))

def enter_vote_auto(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  +st_id = U.kv_get(kv, "storyteller_id", player_id_at_mod(players, 0))
  +es2 = autofill_decoys(players, st_id, kv, round, entries)
  enter_vote(prompts, es2, votes, cursor, kv, players, round, total_rounds, seed)

# --- Dixit scoring on vote -> reveal ---
def calc_guesser_delta(+pid: String, +st_eid: String, +correct: U32, +total_g: U32, +round_es: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +round: U32) -> U32:
  +vc_choice = find_vote_choice(votes, pid, round)
  +guessed_right = U.if_lazy(Bool, String.is_empty(st_eid), _ => False{}, _ => String.eq(vc_choice, st_eid))
  +base = dixit_guesser_base_points(correct, total_g, guessed_right)
  +my_eid = find_my_entry_id(round_es, pid, round)
  +decoy_votes = U.if_lazy(U32, String.is_empty(my_eid), _ => 0, _ => U.count_votes_choice(votes, round, my_eid, 0))
  U32.add(base, dixit_decoy_bonus(decoy_votes))

def calc_player_delta(+pid: String, +st_id: String, +st_eid: String, +correct: U32, +total_g: U32, +round_es: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +round: U32) -> U32:
  U.if_lazy(U32, String.eq(pid, st_id),
    _ => dixit_storyteller_points(correct, total_g),
    _ => calc_guesser_delta(pid, st_eid, correct, total_g, round_es, votes, round))

def apply_scores_loop(ps: List<&2, T.Player>, +st_id: String, +st_eid: String, +correct: U32, +total_g: U32, +round_es: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +round: U32, out_ps: List<&2, T.Player>, kv: List<&2, T.KV>) -> List<&2, T.Player> & List<&2, T.KV>:
  match ps:
    case Nil{}: (out_ps, kv)
    case Con{T.PlayerRec{+pid, _, _, _, _, _, _}, t}:
      +d = calc_player_delta(pid, st_id, st_eid, correct, total_g, round_es, votes, round)
      +next_ps = U.add_score(out_ps, pid, d)
      +next_kv = U.kv_set_u32(kv, k_delta(pid), d)
      apply_scores_loop(t, st_id, st_eid, correct, total_g, round_es, votes, round, next_ps, next_kv)

def enter_reveal_pack(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +round: U32, +total_rounds: U32, +seed: U32, res: List<&2, T.Player> & List<&2, T.KV>) -> T.GameStep:
  (new_ps, new_kv) = res
  U.ok_step(T.GS_DreamDeck{prompts, entries, votes, cursor, new_kv}, new_ps, "reveal", round, total_rounds, reveal_ms(), reveal_ms(), seed)

def enter_reveal(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  +st_id = U.kv_get(kv, "storyteller_id", player_id_at_mod(players, 0))
  +round_es = U.entries_for_slot(entries, round)
  +st_eid = find_st_entry_id(round_es, round)
  +correct = U.if_lazy(U32, String.is_empty(st_eid), _ => 0, _ => U.count_votes_choice(votes, round, st_eid, 0))
  +total_g = count_non_storytellers(players, st_id, 0)
  +outcome = dixit_outcome(correct, total_g)
  +kv_out = U.kv_set(kv, "outcome", outcome)
  enter_reveal_pack(prompts, entries, votes, cursor, round, total_rounds, seed, apply_scores_loop(players, st_id, st_eid, correct, total_g, round_es, votes, round, players, kv_out))

# --- Hand replenishment & next round ---
def replenish_apply(+owner: String, +slot_s: String, +n: U32, +cur: U32, kv: List<&2, T.KV>) -> U32 & List<&2, T.KV>:
  +hslot = parse_u32_or(U32.read(slot_s), 0)
  +idx = U32.mod(cur, U.u32_max(n, 1))
  +kv2 = U.kv_set_u32(kv, k_hand(owner, hslot), idx)
  (next_cursor_mod(idx, n), kv2)

def replenish_hands_step(hit: Bool, +owner: String, +slot_s: String, +n: U32, +cur: U32, kv: List<&2, T.KV>) -> U32 & List<&2, T.KV>:
  match hit:
    case True{}: replenish_apply(owner, slot_s, n, cur, kv)
    case False{}: (cur, kv)

def replenish_k(res: U32 & List<&2, T.KV>, k: U32 -> List<&2, T.KV> -> U32 & List<&2, T.KV>) -> U32 & List<&2, T.KV>:
  (ncur, nkv) = res
  k(ncur, nkv)

def replenish_hands(es: List<&2, T.Entry>, +round: U32, +n: U32, +cur: U32, kv: List<&2, T.KV>) -> U32 & List<&2, T.KV>:
  match es:
    case Nil{}: (cur, kv)
    case Con{T.EntryRec{_, +owner, s, _, +slot_s, _, _}, t}:
      hit = Bool.and(U32.is_eq(s, round), Bool.and(U.bool_not(String.is_empty(owner)), U.bool_not(String.is_empty(slot_s))))
      replenish_k(replenish_hands_step(hit, owner, slot_s, n, cur, kv), c => k => replenish_hands(t, round, n, c, k))

def clear_delta_kvs(ps: List<&2, T.Player>, kv: List<&2, T.KV>) -> List<&2, T.KV>:
  match ps:
    case Nil{}: kv
    case Con{T.PlayerRec{pid, _, _, _, _, _, _}, t}:
      clear_delta_kvs(t, U.kv_del(kv, k_delta(pid)))

def next_round_pack(+prompts: List<&2, T.PromptRef>, +players: List<&2, T.Player>, +next_round: U32, +total_rounds: U32, +seed: U32, +next_st: String, rep_res: U32 & List<&2, T.KV>) -> T.GameStep:
  (ncur, kv1) = rep_res
  +kv2 = clear_delta_kvs(players, kv1)
  +kv3 = U.kv_set(kv2, "storyteller_id", next_st)
  +kv4 = U.kv_set(kv3, "clue", "")
  +kv5 = U.kv_set(kv4, "outcome", "")
  +kv6 = U.kv_set_u32(kv5, "round", next_round)
  +kv7 = set_decoy_flags_go(players, players, next_st, kv6)
  U.ok_step(T.GS_DreamDeck{prompts, Nil{}, Nil{}, ncur, kv7}, players, "clue", next_round, total_rounds, clue_ms(), clue_ms(), seed)

def enter_next_round(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  +n = U.list_len_u32(T.PromptRef, prompts)
  +next_round = U32.add(round, 1)
  +next_st = player_id_at_mod(players, round)
  next_round_pack(prompts, players, next_round, total_rounds, seed, next_st, replenish_hands(entries, round, n, cursor, kv))

def enter_next_or_gameover(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  U.if_lazy(T.GameStep, U32.is_ge(round, total_rounds),
    _ => U.ok_step(T.GS_DreamDeck{prompts, entries, votes, cursor, kv}, players, "gameover", round, total_rounds, 0, 0, seed),
    _ => enter_next_round(prompts, entries, cursor, kv, players, round, total_rounds, seed))

def advance_phase(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  U.if_lazy(T.GameStep, String.eq(phase, "clue"),
    _ => enter_decoy_auto(prompts, entries, votes, cursor, kv, players, round, total_rounds, seed, lang),
    _ => U.if_lazy(T.GameStep, String.eq(phase, "decoy"),
      _ => enter_vote_auto(prompts, entries, votes, cursor, kv, players, round, total_rounds, seed),
      _ => U.if_lazy(T.GameStep, String.eq(phase, "vote"),
        _ => enter_reveal(prompts, entries, votes, cursor, kv, players, round, total_rounds, seed),
        _ => U.if_lazy(T.GameStep, String.eq(phase, "reveal"),
          _ => U.ok_step(T.GS_DreamDeck{prompts, entries, votes, cursor, kv}, players, "scoreboard", round, total_rounds, board_ms(), board_ms(), seed),
          _ => U.if_lazy(T.GameStep, String.eq(phase, "scoreboard"),
            _ => enter_next_or_gameover(prompts, entries, votes, cursor, kv, players, round, total_rounds, seed),
            _ => U.noop_step(T.GS_DreamDeck{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, 0, 0, seed))))))

# --- Actions ---
def handle_submit_clue(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_DreamDeck{prompts, entries, votes, cursor, kv} : T.GameState}
  +st_id = U.kv_get(kv, "storyteller_id", player_id_at_mod(players, 0))
  +is_st = String.eq(pid, st_id)
  +card_idx = J.get_u32(payload, "card_idx", 99)
  +bad_card = U32.is_ge(card_idx, hand_size())
  +clue = cap_str(String.trim(J.get_str(payload, "clue", "")), 80)
  +empty_clue = String.is_empty(clue)
  +d_idx = U.kv_get_u32(kv, k_hand(pid, card_idx), card_idx)
  +new_e = {T.EntryRec{"sub_" ++ pid, pid, round, U32.show(d_idx), U32.show(card_idx), d_idx, True{}} : T.Entry}
  +es2 = U.replace_entry_by_owner_slot(entries, pid, round, new_e)
  +kv2 = U.kv_set(kv, "clue", clue)
  U.if_lazy(T.GameStep, U.bool_not(is_st),
    _ => U.err_step("NOT_STORYTELLER", "Only the Storyteller can give the clue.", "Solo el Narrador puede dar la pista.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, bad_card,
      _ => U.err_step("BAD_CARD", "Pick a valid card from your hand.", "Elige una carta válida de tu mano.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => U.if_lazy(T.GameStep, empty_clue,
        _ => U.err_step("EMPTY_CLUE", "Write a clue for your dream card!", "¡Escribe una pista para tu carta!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
        _ => U.ok_step(T.GS_DreamDeck{prompts, es2, votes, cursor, kv2}, players, "decoy", round, total_rounds, decoy_ms(), decoy_ms(), seed))))

def after_decoy(+prompts: List<&2, T.PromptRef>, +es2: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32) -> T.GameStep:
  +st_id = U.kv_get(kv, "storyteller_id", player_id_at_mod(players, 0))
  +needed = count_decoy_expected(players, st_id)
  +got = count_non_st_submitted(players, st_id, es2, round, 0)
  U.if_lazy(T.GameStep, Bool.and(U32.is_gt(needed, 0), U32.is_ge(got, needed)),
    _ => enter_vote(prompts, es2, votes, cursor, kv, players, round, total_rounds, seed),
    _ => U.ok_step(T.GS_DreamDeck{prompts, es2, votes, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed))

def handle_submit_decoy(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_DreamDeck{prompts, entries, votes, cursor, kv} : T.GameState}
  +st_id = U.kv_get(kv, "storyteller_id", player_id_at_mod(players, 0))
  +is_st = String.eq(pid, st_id)
  +eligible = is_decoy_submitter(players, st_id, pid)
  +already = U.has_entry_owner_slot(entries, pid, round)
  +card_idx = J.get_u32(payload, "card_idx", 99)
  +bad_card = U32.is_ge(card_idx, hand_size())
  +d_idx = U.kv_get_u32(kv, k_hand(pid, card_idx), card_idx)
  +new_e = {T.EntryRec{"sub_" ++ pid, pid, round, U32.show(d_idx), U32.show(card_idx), d_idx, False{}} : T.Entry}
  +es2 = U.replace_entry_by_owner_slot(entries, pid, round, new_e)
  U.if_lazy(T.GameStep, is_st,
    _ => U.err_step("STORYTELLER_WAIT", "Wait while other players pick decoys.", "Espera mientras los demás eligen cartas.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, U.bool_not(eligible),
      _ => U.err_step("SPECTATOR", "You are spectating decoys this round — get ready to vote!", "Observas los señuelos esta ronda; ¡prepárate para votar!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => U.if_lazy(T.GameStep, already,
        _ => U.err_step("ALREADY_SUBMITTED", "You already played a decoy card!", "¡Ya jugaste tu carta!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
        _ => U.if_lazy(T.GameStep, bad_card,
          _ => U.err_step("BAD_CARD", "Pick a valid card from your hand.", "Elige una carta válida de tu mano.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
          _ => after_decoy(prompts, es2, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)))))

def after_vote(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +vs2: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32) -> T.GameStep:
  +st_id = U.kv_get(kv, "storyteller_id", player_id_at_mod(players, 0))
  +needed = count_non_storytellers(players, st_id, 0)
  +got = count_non_st_voted(players, st_id, vs2, round, 0)
  U.if_lazy(T.GameStep, Bool.and(U32.is_gt(needed, 0), U32.is_ge(got, needed)),
    _ => enter_reveal(prompts, entries, vs2, cursor, kv, players, round, total_rounds, seed),
    _ => U.ok_step(T.GS_DreamDeck{prompts, entries, vs2, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed))

def handle_vote_entry(me: Maybe<&2, T.Entry>, +prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +choice: String) -> T.GameStep:
  match me:
    case None{}:
      U.err_step("BAD_CHOICE", "Pick a valid card on the table.", "Elige una carta válida de la mesa.", T.GS_DreamDeck{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)
    case Some{T.EntryRec{_, +owner, _, _, _, _, _}}:
      +st = {T.GS_DreamDeck{prompts, entries, votes, cursor, kv} : T.GameState}
      +is_self = Bool.and(U.bool_not(String.is_empty(owner)), String.eq(owner, pid))
      U.if_lazy(T.GameStep, is_self,
        _ => U.err_step("CANNOT_VOTE_SELF", "You cannot vote for your own card!", "¡No puedes votar por tu propia carta!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
        _ => after_vote(prompts, entries, Con{T.VoteItem{pid, round, choice, 0}, votes}, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed))

def handle_vote(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_DreamDeck{prompts, entries, votes, cursor, kv} : T.GameState}
  +st_id = U.kv_get(kv, "storyteller_id", player_id_at_mod(players, 0))
  +is_st = String.eq(pid, st_id)
  +already = U.has_voted_slot(votes, pid, round)
  +choice = String.trim(J.get_str(payload, "choice", ""))
  U.if_lazy(T.GameStep, is_st,
    _ => U.err_step("STORYTELLER_NO_VOTE", "The Storyteller does not vote.", "El Narrador no vota.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, already,
      _ => U.err_step("ALREADY_VOTED", "You already voted!", "¡Ya votaste!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => handle_vote_entry(U.find_entry_by_id(U.entries_for_slot(entries, round), choice), prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, choice)))

def on_action_dd(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +kind: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_DreamDeck{prompts, entries, votes, cursor, kv} : T.GameState}
  U.if_lazy(T.GameStep, String.eq(kind, "skip_timer"),
    _ => advance_phase(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, seed, lang),
    _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "submit_clue"), String.eq(phase, "clue")),
      _ => handle_submit_clue(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
      _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "submit_decoy"), String.eq(phase, "decoy")),
        _ => handle_submit_decoy(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
        _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "vote"), String.eq(phase, "vote")),
          _ => handle_vote(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
          _ => U.err_step("WRONG_PHASE", "That action is not available right now.", "Esa acción no está disponible ahora.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)))))

def on_action(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, lang: T.Lang, pid: String, kind: String, payload: J.JVal) -> T.GameStep:
  match state:
    case T.GS_DreamDeck{prompts, entries, votes, cursor, kv}:
      on_action_dd(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case other:
      U.noop_step(other, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)

# --- Tick ---
def on_tick_dd(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +dt_ms: U32) -> T.GameStep:
  +is_over = String.eq(phase, "gameover")
  +new_t = U.u32_sub_sat(timer_ms, dt_ms)
  U.if_lazy(T.GameStep, is_over,
    _ => U.noop_step(T.GS_DreamDeck{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, 0, 0, seed),
    _ => U.if_lazy(T.GameStep, U32.is_zero(new_t),
      _ => advance_phase(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, seed, lang),
      _ => U.noop_step(T.GS_DreamDeck{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, new_t, timer_total_ms, seed)))

def on_tick(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, lang: T.Lang, dt_ms: U32) -> T.GameStep:
  match state:
    case T.GS_DreamDeck{prompts, entries, votes, cursor, kv}:
      on_tick_dd(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, dt_ms)
    case other:
      U.noop_step(other, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)

# --- View rendering (strict role-filtering & zero secret leaks) ---
def hand_json_go(fuel: Nat, +prompts: List<&2, T.PromptRef>, +kv: List<&2, T.KV>, +pid: String, +slot: U32, +lang: T.Lang) -> List<&2, String>:
  match fuel:
    case 0n: Nil{}
    case 1n+p:
      +d_idx = U.kv_get_u32(kv, k_hand(pid, slot), slot)
      +card = get_card_at(prompts, d_idx)
      item = J.obj([
        J.field_u32("idx", slot),
        J.field_str("card_id", card_id_of(card, d_idx)),
        J.field_str("image", U.prompt_extra(card, lang)),
        J.field_str("whisper", U.prompt_text(card, lang))
      ])
      Con{item, hand_json_go(p, prompts, kv, pid, U32.add(slot, 1), lang)}

def hand_json(+prompts: List<&2, T.PromptRef>, +kv: List<&2, T.KV>, +pid: String, +lang: T.Lang) -> String:
  J.arr(hand_json_go(6n, prompts, kv, pid, 0, lang))

def render_vote_cards_tv(es: List<&2, T.Entry>, +prompts: List<&2, T.PromptRef>, +lang: T.Lang) -> List<&2, String>:
  match es:
    case Nil{}: Nil{}
    case Con{T.EntryRec{id, _, _, _, _, +num, _}, t}:
      +card = get_card_at(prompts, num)
      item = J.obj([
        J.field_str("id", id),
        J.field_u32("num", num),
        J.field_str("card_id", card_id_of(card, num)),
        J.field_str("image", U.prompt_extra(card, lang))
      ])
      Con{item, render_vote_cards_tv(t, prompts, lang)}

def render_vote_cards_player(es: List<&2, T.Entry>, +prompts: List<&2, T.PromptRef>, +lang: T.Lang, +viewer_id: String) -> List<&2, String>:
  match es:
    case Nil{}: Nil{}
    case Con{T.EntryRec{id, +owner, _, _, _, +num, _}, t}:
      +card = get_card_at(prompts, num)
      +is_mine = Bool.and(U.bool_not(String.is_empty(owner)), String.eq(owner, viewer_id))
      item = J.obj([
        J.field_str("id", id),
        J.field_u32("num", num),
        J.field_str("card_id", card_id_of(card, num)),
        J.field_str("image", U.prompt_extra(card, lang)),
        J.field_bool("is_mine", is_mine)
      ])
      Con{item, render_vote_cards_player(t, prompts, lang, viewer_id)}

def voter_badge_of(mp: Maybe<&2, T.Player>, +fallback_id: String) -> String:
  match mp:
    case None{}:
      J.obj([
        J.field_str("id", fallback_id),
        J.field_str("name", fallback_id),
        J.field_str("avatar", "star"),
        J.field_str("color", "#f7b731")
      ])
    case Some{T.PlayerRec{id, nm, _, av, col, _, _}}:
      J.obj([
        J.field_str("id", id),
        J.field_str("name", nm),
        J.field_str("avatar", av),
        J.field_str("color", col)
      ])

def votes_for_entry_json(vs: List<&2, T.VoteRec>, +players: List<&2, T.Player>, +round: U32, +eid: String) -> List<&2, String>:
  match vs:
    case Nil{}: Nil{}
    case Con{T.VoteItem{+voter, s, ch, _}, +t}:
      hit = Bool.and(U32.is_eq(s, round), String.eq(ch, eid))
      U.if_lazy(List<&2, String>, hit,
        _ => Con{voter_badge_of(U.find_player(players, voter), voter), votes_for_entry_json(t, players, round, eid)},
        _ => votes_for_entry_json(t, players, round, eid))

def render_reveal_cards(es: List<&2, T.Entry>, +prompts: List<&2, T.PromptRef>, +votes: List<&2, T.VoteRec>, +players: List<&2, T.Player>, +round: U32, +lang: T.Lang) -> List<&2, String>:
  match es:
    case Nil{}: Nil{}
    case Con{T.EntryRec{+id, +owner, _, _, _, +num, +fl}, t}:
      +card = get_card_at(prompts, num)
      +is_ph = String.is_empty(owner)
      +owner_nm = U.pick_str(is_ph, U.lang_text(lang, "Phantom Card", "Carta Fantasma"), U.player_name(players, owner))
      +v_list = votes_for_entry_json(votes, players, round, id)
      +v_cnt = U.count_votes_choice(votes, round, id, 0)
      item = J.obj([
        J.field_str("id", id),
        J.field_u32("num", num),
        J.field_str("card_id", card_id_of(card, num)),
        J.field_str("image", U.prompt_extra(card, lang)),
        J.field_str("owner_id", owner),
        J.field_str("owner_name", owner_nm),
        J.field_bool("is_storyteller", fl),
        J.field_bool("is_phantom", is_ph),
        J.field("votes", J.arr(v_list)),
        J.field_u32("vote_count", v_cnt)
      ])
      Con{item, render_reveal_cards(t, prompts, votes, players, round, lang)}

def round_deltas_json(ps: List<&2, T.Player>, +kv: List<&2, T.KV>) -> List<&2, String>:
  match ps:
    case Nil{}: Nil{}
    case Con{T.PlayerRec{+id, nm, _, av, col, _, _}, t}:
      item = J.obj([
        J.field_str("id", id),
        J.field_str("name", nm),
        J.field_str("avatar", av),
        J.field_str("color", col),
        J.field_u32("delta", U.kv_get_u32(kv, k_delta(id), 0))
      ])
      Con{item, round_deltas_json(t, kv)}

def render_clue_view(+prompts: List<&2, T.PromptRef>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  +st_id = U.kv_get(kv, "storyteller_id", player_id_at_mod(players, 0))
  +st_name = U.player_name(players, st_id)
  +deck_cnt = U.list_len_u32(T.PromptRef, prompts)
  U.if_lazy(String, is_tv,
    _ => J.obj([
      J.field_str("storyteller_id", st_id),
      J.field_str("storyteller_name", st_name),
      J.field_u32("deck_count", deck_cnt)
    ]),
    _ => J.obj([
      J.field_bool("is_storyteller", String.eq(viewer_id, st_id)),
      J.field_str("storyteller_id", st_id),
      J.field_str("storyteller_name", st_name),
      J.field_u32("deck_count", deck_cnt),
      J.field("hand", hand_json(prompts, kv, viewer_id, lang))
    ]))

def render_decoy_phone_fields(+st_id: String, +st_name: String, +clue: String, +sub_cnt: U32, +need_cnt: U32, +has_sub: Bool, +is_decoy: Bool, +is_st: Bool, +queue_note: String, +hand_str: String) -> String:
  U.if_lazy(String, is_decoy,
    _ => J.obj([
      J.field_bool("is_storyteller", is_st),
      J.field_bool("is_decoy_submitter", is_decoy),
      J.field_str("storyteller_id", st_id),
      J.field_str("storyteller_name", st_name),
      J.field_str("clue", clue),
      J.field_u32("submitted_count", sub_cnt),
      J.field_u32("needed_count", need_cnt),
      J.field_u32("active_decoy_count", need_cnt),
      J.field_str("storyteller_queue_note", queue_note),
      J.field_bool("has_submitted", has_sub),
      J.field("hand", hand_str)
    ]),
    _ => J.obj([
      J.field_bool("is_storyteller", is_st),
      J.field_bool("is_decoy_submitter", is_decoy),
      J.field_str("storyteller_id", st_id),
      J.field_str("storyteller_name", st_name),
      J.field_str("clue", clue),
      J.field_u32("submitted_count", sub_cnt),
      J.field_u32("needed_count", need_cnt),
      J.field_u32("active_decoy_count", need_cnt),
      J.field_str("storyteller_queue_note", queue_note),
      J.field_bool("has_submitted", has_sub)
    ]))

def render_decoy_view(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  +st_id = U.kv_get(kv, "storyteller_id", player_id_at_mod(players, 0))
  +st_name = U.player_name(players, st_id)
  +clue = U.kv_get(kv, "clue", "")
  +sub_cnt = count_non_st_submitted(players, st_id, entries, round, 0)
  +need_cnt = count_decoy_expected(players, st_id)
  +pc = U.players_count(players)
  +q_note = U.if_lazy(String, U32.is_gt(pc, 8),
    _ => U.lang_text(lang, "Rotating decoy window: " ++ U32.show(need_cnt) ++ " submit, everyone votes!", "Ventana rotativa: " ++ U32.show(need_cnt) ++ " envían señuelo, ¡todos votan!"),
    _ => "")
  +is_decoy = is_decoy_submitter(players, st_id, viewer_id)
  +is_st = String.eq(viewer_id, st_id)
  +has_sub = U.has_entry_owner_slot(entries, viewer_id, round)
  U.if_lazy(String, is_tv,
    _ => J.obj([
      J.field_str("storyteller_id", st_id),
      J.field_str("storyteller_name", st_name),
      J.field_str("clue", clue),
      J.field_u32("submitted_count", sub_cnt),
      J.field_u32("needed_count", need_cnt),
      J.field_u32("active_decoy_count", need_cnt),
      J.field_str("storyteller_queue_note", q_note)
    ]),
    _ => render_decoy_phone_fields(st_id, st_name, clue, sub_cnt, need_cnt, has_sub, is_decoy, is_st, q_note, U.if_lazy(String, is_decoy, _ => hand_json(prompts, kv, viewer_id, lang), _ => "[]")))

def render_vote_view(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  +st_id = U.kv_get(kv, "storyteller_id", player_id_at_mod(players, 0))
  +st_name = U.player_name(players, st_id)
  +clue = U.kv_get(kv, "clue", "")
  +v_cnt = count_non_st_voted(players, st_id, votes, round, 0)
  +need_cnt = count_non_storytellers(players, st_id, 0)
  +round_es = U.entries_for_slot(entries, round)
  U.if_lazy(String, is_tv,
    _ => J.obj([
      J.field_str("storyteller_id", st_id),
      J.field_str("storyteller_name", st_name),
      J.field_str("clue", clue),
      J.field_u32("votes_count", v_cnt),
      J.field_u32("needed_count", need_cnt),
      J.field("table_cards", J.arr(render_vote_cards_tv(round_es, prompts, lang)))
    ]),
    _ => J.obj([
      J.field_bool("is_storyteller", String.eq(viewer_id, st_id)),
      J.field_str("storyteller_id", st_id),
      J.field_str("storyteller_name", st_name),
      J.field_str("clue", clue),
      J.field_u32("votes_count", v_cnt),
      J.field_u32("needed_count", need_cnt),
      J.field_bool("has_voted", U.has_voted_slot(votes, viewer_id, round)),
      J.field("table_cards", J.arr(render_vote_cards_player(round_es, prompts, lang, viewer_id)))
    ]))

def render_reveal_view(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +lang: T.Lang) -> String:
  +st_id = U.kv_get(kv, "storyteller_id", player_id_at_mod(players, 0))
  +st_name = U.player_name(players, st_id)
  +clue = U.kv_get(kv, "clue", "")
  +outcome = U.kv_get(kv, "outcome", "")
  +round_es = U.entries_for_slot(entries, round)
  J.obj([
    J.field_str("storyteller_id", st_id),
    J.field_str("storyteller_name", st_name),
    J.field_str("clue", clue),
    J.field_str("outcome", outcome),
    J.field("table_cards", J.arr(render_reveal_cards(round_es, prompts, votes, players, round, lang))),
    J.field("round_deltas", J.arr(round_deltas_json(players, kv)))
  ])

def render_view_dd(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  U.if_lazy(String, String.eq(phase, "clue"),
    _ => render_clue_view(prompts, kv, players, lang, is_tv, viewer_id),
    _ => U.if_lazy(String, String.eq(phase, "decoy"),
      _ => render_decoy_view(prompts, entries, kv, players, round, lang, is_tv, viewer_id),
      _ => U.if_lazy(String, String.eq(phase, "vote"),
        _ => render_vote_view(prompts, entries, votes, kv, players, round, lang, is_tv, viewer_id),
        _ => U.if_lazy(String, String.eq(phase, "reveal"),
          _ => render_reveal_view(prompts, entries, votes, kv, players, round, lang),
          _ => U.render_scoreboard(players, U.pick_str(String.eq(phase, "gameover"), U.lang_text(lang, "Final Dream Scores", "Puntaje Final"), U.lang_text(lang, "Dream Standings", "Posiciones")), U.lang_text(lang, "Dream Deck", "Dream Deck"))))))

def render_view(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, _total_rounds: U32, lang: T.Lang, is_tv: Bool, viewer_id: String) -> String:
  match state:
    case T.GS_DreamDeck{prompts, entries, votes, _, kv}:
      render_view_dd(prompts, entries, votes, kv, players, phase, round, lang, is_tv, viewer_id)
    case _:
      U.render_scoreboard(players, U.lang_text(lang, "Dream Deck", "Dream Deck"), "")

# --- Submission badge ---
def has_submitted_dd(+entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +phase: String, +pid: String) -> Bool:
  +st_id = U.kv_get(kv, "storyteller_id", "")
  +round = U.kv_get_u32(kv, "round", 1)
  +is_spec = String.eq(U.kv_get(kv, k_decoy(pid), "1"), "0")
  U.if_lazy(Bool, String.eq(phase, "clue"),
    _ => Bool.and(String.eq(pid, st_id), U.has_entry_owner_slot(entries, pid, round)),
    _ => U.if_lazy(Bool, String.eq(phase, "decoy"),
      _ => U.bool_or_lazy(String.eq(pid, st_id), _ => U.bool_or_lazy(is_spec, _ => U.has_entry_owner_slot(entries, pid, round))),
      _ => U.if_lazy(Bool, String.eq(phase, "vote"),
        _ => U.bool_or_lazy(String.eq(pid, st_id), _ => U.has_voted_slot(votes, pid, round)),
        _ => False{})))

def has_submitted(state: T.GameState, phase: String, pid: String) -> Bool:
  match state:
    case T.GS_DreamDeck{_, entries, votes, _, kv}:
      has_submitted_dd(entries, votes, kv, phase, pid)
    case _:
      False{}
