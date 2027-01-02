# src/games/bluffalo.bend — Bluffalo (3-round lie-bluffing trivia + double-blank finale)
import Base
import ../types.bend as T
import ../json.bend as J
import ../util.bend as U

# --- Constants ---
def write_ms() -> U32: 60000
def vote_ms() -> U32: 25000
def reveal_ms() -> U32: 8000
def board_ms() -> U32: 6000

def round_mult(+round: U32) -> U32:
  U.u32_clamp(round, 1, 3)

def like_slot(+round: U32) -> U32:
  U32.add(900, round)

def is_double_round(+round: U32) -> Bool:
  U32.is_eq(round, 3)

def truth_id(+round: U32) -> String:
  "truth_" ++ U32.show(round)

# --- Tuple & String helpers (keeps destructuring strictly on params) ---
def fst_str(p: String & String) -> String:
  (a, _b) = p
  a

def snd_str(p: String & String) -> String:
  (_a, b) = p
  b

def cap_str_step(c: Char, rest: Unit -> String, zero: Bool) -> String:
  match zero:
    case True{}: SNil{}
    case False{}: SCon{c, rest(Unit{})}

def cap_str(s: String, +rem: U32) -> String:
  match s:
    case SNil{}: SNil{}
    case SCon{c, t}:
      cap_str_step(c, _ => cap_str(t, U32.sub(rem, 1)), U32.is_zero(rem))

# Split "alts||decoys" into (alts, decoys) without nested patterns
def prepend_left(c: Char, res: String & String) -> String & String:
  (l, r) = res
  (SCon{c, l}, r)

def split_dpipe_go(s: String, prev_pipe: Bool) -> String & String:
  match s prev_pipe:
    case SNil{} True{}:
      ("|", "")
    case SNil{} False{}:
      ("", "")
    case SCon{Chr{124}, t} True{}:
      ("", t)
    case SCon{Chr{124}, t} False{}:
      split_dpipe_go(t, True{})
    case SCon{c, t} True{}:
      prepend_left(Chr{124}, prepend_left(c, split_dpipe_go(t, False{})))
    case SCon{c, t} False{}:
      prepend_left(c, split_dpipe_go(t, False{}))

def split_dpipe(s: String) -> String & String:
  split_dpipe_go(s, False{})

def dpipe_left(s: String) -> String:
  fst_str(split_dpipe(s))

def dpipe_right(s: String) -> String:
  snd_str(split_dpipe(s))

def split_pair_list(xs: List<&2, String>) -> String & String:
  match xs:
    case Nil{}: ("", "")
    case Con{a, Nil{}}: (String.trim(a), "")
    case Con{a, Con{b, _}}: (String.trim(a), String.trim(b))

def split_truth_pair(s: String) -> String & String:
  split_pair_list(U.split_pipe(s))

def split_decoy_pair(s: String) -> String & String:
  split_pair_list(String.split(s, Chr{126}))

def truth_first(s: String) -> String:
  fst_str(split_truth_pair(s))

def truth_second(s: String) -> String:
  snd_str(split_truth_pair(s))

# --- Fallback prompts if deck is empty ---
def fallback_single(+idx: U32) -> T.PromptItem:
  +m = U32.mod(idx, 2)
  U.pick_a(T.PromptItem, U32.is_eq(m, 0),
    T.PItem{"bf_fb1", "Scotland's official national animal is the _____.", "El animal nacional oficial de Escocia es el _____.", "unicorn", "unicornio", "||griffin|red stag", "||grifo|ciervo rojo", "single"},
    T.PItem{"bf_fb2", "An octopus actually has _____ hearts inside its body.", "Un pulpo tiene en realidad _____ corazones en su cuerpo.", "three", "tres", "3||two|five", "3||dos|cinco", "single"})

def fallback_double() -> T.PromptItem:
  T.PItem{"bf_fbd", "DOUBLE: The Canary Islands are actually named after _____, not _____.", "DOBLE: Las Islas Canarias se llaman así por los _____, no por los _____.", "dogs|birds", "perros|pájaros", "||goats~fish|horses~parrots", "||cabras~peces|caballos~loros", "double"}

def ensure_nonempty(+primary: List<&2, T.PromptItem>, fallback: List<&2, T.PromptItem>) -> List<&2, T.PromptItem>:
  +len = U.list_len_u32(T.PromptItem, primary)
  U.pick_a(List<&2, T.PromptItem>, U32.is_gt(len, 0), primary, fallback)

def pick_from_deck(+deck: List<&2, T.PromptItem>, +idx: U32, +fb: T.PromptItem) -> T.PromptItem:
  +n = U.list_len_u32(T.PromptItem, deck)
  U.if_lazy(T.PromptItem, U32.is_zero(n), _ => fb, _ => U.list_get_u32(T.PromptItem, deck, U32.mod(idx, n), fb))

# --- Initialization (picks 2 single prompts + 1 double prompt) ---
def init_finish(+single_deck: List<&2, T.PromptItem>, dbl_res: U32 & List<&2, T.PromptItem>) -> T.GameInit:
  (s2, dbl_deck) = dbl_res
  p1 = U.prompt_item_to_ref(pick_from_deck(single_deck, 0, fallback_single(0)), 1, "", "")
  p2 = U.prompt_item_to_ref(pick_from_deck(single_deck, 1, fallback_single(1)), 2, "", "")
  p3 = U.prompt_item_to_ref(pick_from_deck(dbl_deck, 0, fallback_double()), 3, "", "")
  +kv0 = U.kv_set_u32(Nil{}, "round", 1)
  T.GInit{T.GS_Bluffalo{[p1, p2, p3], Nil{}, Nil{}, 0, kv0}, "write", 1, 3, write_ms(), write_ms(), s2}

def init_with_singles(s_res: U32 & List<&2, T.PromptItem>, all_prompts: List<&2, T.PromptItem>) -> T.GameInit:
  (s1, +single_deck) = s_res
  +dbl_raw = U.filter_prompts_tag(all_prompts, "double")
  +dbl_src = ensure_nonempty(dbl_raw, single_deck)
  init_finish(single_deck, U.shuffle_prompts(dbl_src, s1))

def init(players: List<&2, T.Player>, +prompts: List<&2, T.PromptItem>, seed: U32) -> T.GameInit:
  _ = players
  +s_raw = U.filter_prompts_tag(prompts, "single")
  +s_src = ensure_nonempty(s_raw, prompts)
  init_with_singles(U.shuffle_prompts(s_src, seed), prompts)

# --- Round prompt lookup ---
def unwrap_prompt_or(mp: Maybe<&2, T.PromptRef>, round: U32) -> T.PromptRef:
  match mp:
    case Some{p}: p
    case None{}: T.PRef{round, "", "", "", "", "", "", "", "", "single"}

def current_prompt(prompts: List<&2, T.PromptRef>, +round: U32) -> T.PromptRef:
  unwrap_prompt_or(U.find_prompt_idx(prompts, round), round)

def prompt_sub_en(p: T.PromptRef) -> String:
  match p: case T.PRef{_, _, _, _, _, se, _, _, _, _}: se

def prompt_sub_es(p: T.PromptRef) -> String:
  match p: case T.PRef{_, _, _, _, _, _, ss, _, _, _}: ss

def prompt_extra_en(p: T.PromptRef) -> String:
  match p: case T.PRef{_, _, _, _, _, _, _, ee, _, _}: ee

def prompt_extra_es(p: T.PromptRef) -> String:
  match p: case T.PRef{_, _, _, _, _, _, _, _, es, _}: es

def prompt_tag(p: T.PromptRef) -> String:
  match p: case T.PRef{_, _, _, _, _, _, _, _, _, tag}: tag

def custom_image_of(p: T.PromptRef) -> String:
  +tg = prompt_tag(p)
  U.if_lazy(String, String.starts_with(tg, "img:/custom_media/"),
    _ => String.drop(tg, 4n),
    _ => "")

# --- Strict normalized truth matching ---
def eq_stripped(+guess: String, +target: String) -> Bool:
  +ng = U.strip_article(guess)
  +nt = U.strip_article(target)
  Bool.and(U.bool_not(String.is_empty(ng)), String.eq(ng, nt))

def matches_any_alt(alts: List<&2, String>, +guess: String) -> Bool:
  match alts:
    case Nil{}: False{}
    case Con{h, t}:
      U.bool_or_lazy(eq_stripped(guess, h), _ => matches_any_alt(t, guess))

def matches_single_lang(+guess: String, +sub: String, +extra: String) -> Bool:
  +alts = U.split_pipe(dpipe_left(extra))
  U.bool_or_lazy(eq_stripped(guess, sub), _ => matches_any_alt(alts, guess))

def matches_double_pair(+g1: String, +g2: String, +t1: String, +t2: String) -> Bool:
  +straight = Bool.and(eq_stripped(g1, t1), eq_stripped(g2, t2))
  +swapped = Bool.and(eq_stripped(g1, t2), eq_stripped(g2, t1))
  Bool.or(straight, swapped)

def matches_double_lang(+g1: String, +g2: String, +sub: String) -> Bool:
  +t1 = truth_first(sub)
  +t2 = truth_second(sub)
  matches_double_pair(g1, g2, t1, t2)

def is_truth_guess(+p: T.PromptRef, +is_dbl: Bool, +g1: String, +g2: String) -> Bool:
  +se = prompt_sub_en(p)
  +ss = prompt_sub_es(p)
  +ee = prompt_extra_en(p)
  +es = prompt_extra_es(p)
  U.if_lazy(Bool, is_dbl,
    _ => Bool.or(matches_double_lang(g1, g2, se), matches_double_lang(g1, g2, ss)),
    _ => Bool.or(matches_single_lang(g1, se, ee), matches_single_lang(g1, ss, es)))

# --- Building vote options (player lies + house decoys if < 3 + REAL truth, shuffled) ---
def entry_matches_pair(e: T.Entry, +t1: String, +t2: String, +is_dbl: Bool) -> Bool:
  match e:
    case T.EntryRec{_, _, _, +et1, et2, _, _}:
      U.if_lazy(Bool, is_dbl,
        _ => Bool.and(eq_stripped(et1, t1), eq_stripped(et2, t2)),
        _ => eq_stripped(et1, t1))

def entries_have_pair(es: List<&2, T.Entry>, +t1: String, +t2: String, +is_dbl: Bool) -> Bool:
  match es:
    case Nil{}: False{}
    case Con{h, t}:
      U.bool_or_lazy(entry_matches_pair(h, t1, t2, is_dbl), _ => entries_have_pair(t, t1, t2, is_dbl))

def pair_from_decoy(raw: String, +is_dbl: Bool) -> String & String:
  +trimmed = String.trim(raw)
  U.if_lazy(String & String, is_dbl, _ => split_decoy_pair(trimmed), _ => (trimmed, ""))

def add_one_decoy(pair: String & String, +acc: List<&2, T.Entry>, +round: U32, +idx: U32, +is_dbl: Bool, +need: U32) -> U32 & List<&2, T.Entry>:
  (+d1, +d2) = pair
  +empty = String.is_empty(d1)
  +dup = entries_have_pair(acc, d1, d2, is_dbl)
  U.if_lazy(U32 & List<&2, T.Entry>, Bool.or(empty, dup),
    _ => (need, acc),
    _ => (U32.sub(need, 1), Con{T.EntryRec{"house_" ++ U32.show(round) ++ "_" ++ U32.show(idx), "__HOUSE__", round, d1, d2, round, False{}}, acc}))

def add_decoys_next(step_res: U32 & List<&2, T.Entry>, rest_fn: U32 -> List<&2, T.Entry> -> List<&2, T.Entry>) -> List<&2, T.Entry>:
  (next_need, next_acc) = step_res
  rest_fn(next_need, next_acc)

def add_decoys_go(decoys: List<&2, String>, +acc: List<&2, T.Entry>, +round: U32, +idx: U32, +is_dbl: Bool, +need: U32) -> List<&2, T.Entry>:
  match decoys:
    case Nil{}: acc
    case Con{raw, t}:
      U.if_lazy(List<&2, T.Entry>, U32.is_zero(need),
        _ => acc,
        _ => add_decoys_next(add_one_decoy(pair_from_decoy(raw, is_dbl), acc, round, idx, is_dbl, need), n2 => a2 => add_decoys_go(t, a2, round, U32.add(idx, 1), is_dbl, n2)))

def keep_other_slots_if(e: T.Entry, rest: Unit -> List<&2, T.Entry>, eq: Bool) -> List<&2, T.Entry>:
  match eq:
    case True{}: rest(Unit{})
    case False{}: Con{e, rest(Unit{})}

def keep_other_slots(entries: List<&2, T.Entry>, +slot: U32) -> List<&2, T.Entry>:
  match entries:
    case Nil{}: Nil{}
    case Con{T.EntryRec{id, ow, +s, t1, t2, num, fl}, rest}:
      keep_other_slots_if(T.EntryRec{id, ow, s, t1, t2, num, fl}, _ => keep_other_slots(rest, slot), U32.is_eq(s, slot))

def list_concat(-A: Data, a: List<&2, A>, +b: List<&2, A>) -> List<&2, A>:
  match a:
    case Nil{}: b
    case Con{h, t}: Con{h, list_concat(A, t, b)}

def has_truth_entry(es: List<&2, T.Entry>) -> Bool:
  match es:
    case Nil{}: False{}
    case Con{T.EntryRec{_, ow, _, _, _, _, _}, t}:
      U.bool_or_lazy(String.eq(ow, "__TRUTH__"), _ => has_truth_entry(t))

def find_truth_entry_opt(es: List<&2, T.Entry>) -> Maybe<&2, T.Entry>:
  match es:
    case Nil{}: None{}
    case Con{T.EntryRec{id, +ow, s, t1, t2, num, fl}, t}:
      U.if_lazy(Maybe<&2, T.Entry>, String.eq(ow, "__TRUTH__"),
        _ => Some{T.EntryRec{id, ow, s, t1, t2, num, fl}},
        _ => find_truth_entry_opt(t))

def take_non_truth_n(es: List<&2, T.Entry>, +left: U32) -> List<&2, T.Entry>:
  match es:
    case Nil{}: Nil{}
    case Con{T.EntryRec{id, +ow, s, t1, t2, num, fl}, +t}:
      U.if_lazy(List<&2, T.Entry>, U32.is_zero(left),
        _ => Nil{},
        _ => U.if_lazy(List<&2, T.Entry>, String.eq(ow, "__TRUTH__"),
          _ => take_non_truth_n(t, left),
          _ => Con{T.EntryRec{id, ow, s, t1, t2, num, fl}, take_non_truth_n(t, U32.sub(left, 1))}))

def prepend_maybe_entry(mt: Maybe<&2, T.Entry>, lies: List<&2, T.Entry>) -> List<&2, T.Entry>:
  match mt:
    case None{}: lies
    case Some{te}: Con{te, lies}

def cap_vote_keep_truth(+shuf_round: List<&2, T.Entry>, +max_opts: U32, +seed: U32) -> U32 & List<&2, T.Entry>:
  +cnt = U.list_len_u32(T.Entry, shuf_round)
  U.if_lazy(U32 & List<&2, T.Entry>, U32.is_le(cnt, max_opts),
    _ => (seed, shuf_round),
    _ =>
      +lies = take_non_truth_n(shuf_round, U.u32_sub_sat(max_opts, 1))
      +with_t = prepend_maybe_entry(find_truth_entry_opt(shuf_round), lies)
      U.shuffle_entries(with_t, U32.add(seed, 31)))

def prepare_vote_finish(+others: List<&2, T.Entry>, shuf: U32 & List<&2, T.Entry>) -> U32 & List<&2, T.Entry>:
  (s2, shuffled_round) = shuf
  (s2, list_concat(T.Entry, shuffled_round, others))

def prepare_vote_capped(+others: List<&2, T.Entry>, shuf: U32 & List<&2, T.Entry>) -> U32 & List<&2, T.Entry>:
  (s1, shuffled_round) = shuf
  prepare_vote_finish(others, cap_vote_keep_truth(shuffled_round, 10, s1))

def prepare_vote_entries(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +round: U32, +lang: T.Lang, +seed: U32) -> U32 & List<&2, T.Entry>:
  +p = current_prompt(prompts, round)
  +is_dbl = is_double_round(round)
  +round_es = U.entries_for_slot(entries, round)
  +others = keep_other_slots(entries, round)
  +sub = U.prompt_sub(p, lang)
  +extra = U.prompt_extra(p, lang)
  +decoys = U.split_pipe(dpipe_right(extra))
  +lie_cnt = U.list_len_u32(T.Entry, round_es)
  +need = U.u32_sub_sat(3, lie_cnt)
  +with_decoys = add_decoys_go(decoys, round_es, round, 0, is_dbl, need)
  +t1 = U.if_lazy(String, is_dbl, _ => truth_first(sub), _ => sub)
  +t2 = U.if_lazy(String, is_dbl, _ => truth_second(sub), _ => "")
  +truth_e = {T.EntryRec{truth_id(round), "__TRUTH__", round, t1, t2, round, False{}} : T.Entry}
  +full = U.if_lazy(List<&2, T.Entry>, has_truth_entry(with_decoys), _ => with_decoys, _ => Con{truth_e, with_decoys})
  prepare_vote_capped(others, U.shuffle_entries(full, seed))

# --- Scoring on vote -> reveal transition ---
def unwrap_is_truth(me: Maybe<&2, T.Entry>) -> Bool:
  match me:
    case None{}: False{}
    case Some{T.EntryRec{_, ow, _, _, _, _, _}}: String.eq(ow, "__TRUTH__")

def is_truth_choice(round_es: List<&2, T.Entry>, +choice: String) -> Bool:
  unwrap_is_truth(U.find_entry_by_id(round_es, choice))

def unwrap_is_assist(me: Maybe<&2, T.Entry>) -> Bool:
  match me:
    case None{}: False{}
    case Some{T.EntryRec{_, ow, _, _, _, _, fl}}:
      Bool.and(U.bool_not(String.eq(ow, "__TRUTH__")), fl)

def is_assist_choice(round_es: List<&2, T.Entry>, +choice: String) -> Bool:
  unwrap_is_assist(U.find_entry_by_id(round_es, choice))

def unwrap_owner(me: Maybe<&2, T.Entry>) -> String:
  match me:
    case None{}: ""
    case Some{T.EntryRec{_, ow, _, _, _, _, _}}: ow

def entry_owner_of(round_es: List<&2, T.Entry>, +choice: String) -> String:
  unwrap_owner(U.find_entry_by_id(round_es, choice))

def apply_vote_scores(votes: List<&2, T.VoteRec>, +round_es: List<&2, T.Entry>, +round: U32, +mult: U32, +players: List<&2, T.Player>) -> List<&2, T.Player>:
  match votes:
    case Nil{}: players
    case Con{T.VoteItem{voter, +s, +ch, _}, t}:
      +is_vote = U32.is_eq(s, round)
      +is_like = U32.is_eq(s, like_slot(round))
      +new_ps = U.if_lazy(List<&2, T.Player>, is_vote,
        _ => U.if_lazy(List<&2, T.Player>, is_truth_choice(round_es, ch),
          _ => U.add_score(players, voter, U32.mul(1000, mult)),
          _ => U.add_score(players, entry_owner_of(round_es, ch), U32.mul(U.pick_u32(is_assist_choice(round_es, ch), 250, 500), mult))),
        _ => U.if_lazy(List<&2, T.Player>, is_like,
          _ => U.add_score(players, entry_owner_of(round_es, ch), 100),
          _ => players))
      apply_vote_scores(t, round_es, round, mult, new_ps)

# --- Phase transitions ---
def enter_vote_finish(+prompts: List<&2, T.PromptRef>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, prep: U32 & List<&2, T.Entry>) -> T.GameStep:
  (s2, new_entries) = prep
  +kv2 = U.kv_set_u32(kv, "round", round)
  U.ok_step(T.GS_Bluffalo{prompts, new_entries, votes, 0, kv2}, players, "vote", round, total_rounds, vote_ms(), vote_ms(), s2)

def enter_vote(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  enter_vote_finish(prompts, votes, kv, players, round, total_rounds, prepare_vote_entries(prompts, entries, round, lang, seed))

def enter_reveal(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  +round_es = U.entries_for_slot(entries, round)
  +new_players = apply_vote_scores(votes, round_es, round, round_mult(round), players)
  +kv2 = U.kv_set_u32(kv, "round", round)
  U.ok_step(T.GS_Bluffalo{prompts, entries, votes, 0, kv2}, new_players, "reveal", round, total_rounds, reveal_ms(), reveal_ms(), seed)

def advance_from_board(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  +next_r = U32.add(round, 1)
  U.if_lazy(T.GameStep, U32.is_lt(round, total_rounds),
    _ => U.ok_step(T.GS_Bluffalo{prompts, entries, votes, 0, U.kv_set_u32(kv, "round", next_r)}, players, "write", next_r, total_rounds, write_ms(), write_ms(), seed),
    _ => U.ok_step(T.GS_Bluffalo{prompts, entries, votes, 0, kv}, players, "gameover", round, total_rounds, 0, 0, seed))

def advance_phase(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  U.if_lazy(T.GameStep, String.eq(phase, "write"),
    _ => enter_vote(prompts, entries, votes, kv, players, round, total_rounds, seed, lang),
    _ => U.if_lazy(T.GameStep, String.eq(phase, "vote"),
      _ => enter_reveal(prompts, entries, votes, kv, players, round, total_rounds, seed),
      _ => U.if_lazy(T.GameStep, String.eq(phase, "reveal"),
        _ => U.ok_step(T.GS_Bluffalo{prompts, entries, votes, 0, U.kv_set_u32(kv, "round", round)}, players, "scoreboard", round, total_rounds, board_ms(), board_ms(), seed),
        _ => U.if_lazy(T.GameStep, String.eq(phase, "scoreboard"),
          _ => advance_from_board(prompts, entries, votes, kv, players, round, total_rounds, seed),
          _ => U.noop_step(T.GS_Bluffalo{prompts, entries, votes, 0, kv}, players, phase, round, total_rounds, 0, 0, seed)))))

# --- Action handlers ---
def count_player_lies_round(ps: List<&2, T.Player>, +entries: List<&2, T.Entry>, +round: U32, +acc: U32) -> U32:
  match ps:
    case Nil{}: acc
    case Con{T.PlayerRec{id, _, _, _, _, _, _}, t}:
      has = U.has_entry_owner_slot(entries, id, round)
      count_player_lies_round(t, entries, round, U.pick_u32(has, U32.add(acc, 1), acc))

def after_submit(+prompts: List<&2, T.PromptRef>, +new_entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  +pc = U.players_count(players)
  +got = count_player_lies_round(players, new_entries, round, 0)
  +kv2 = U.kv_set_u32(kv, "round", round)
  U.if_lazy(T.GameStep, Bool.and(U32.is_gt(pc, 0), U32.is_ge(got, pc)),
    _ => enter_vote(prompts, new_entries, votes, kv2, players, round, total_rounds, seed, lang),
    _ => U.ok_step(T.GS_Bluffalo{prompts, new_entries, votes, 0, kv2}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed))

def entry_matches_pair_other(e: T.Entry, +pid: String, +t1: String, +t2: String, +is_dbl: Bool) -> Bool:
  match e:
    case T.EntryRec{_, ow, _, +et1, +et2, _, _}:
      +other = U.bool_not(String.eq(ow, pid))
      +same = U.if_lazy(Bool, is_dbl,
        _ => Bool.or(Bool.and(eq_stripped(et1, t1), eq_stripped(et2, t2)), Bool.and(eq_stripped(et1, t2), eq_stripped(et2, t1))),
        _ => eq_stripped(et1, t1))
      Bool.and(other, same)

def entries_have_pair_other(es: List<&2, T.Entry>, +pid: String, +t1: String, +t2: String, +is_dbl: Bool) -> Bool:
  match es:
    case Nil{}: False{}
    case Con{h, t}:
      U.bool_or_lazy(entry_matches_pair_other(h, pid, t1, t2, is_dbl), _ => entries_have_pair_other(t, pid, t1, t2, is_dbl))

def handle_submit(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_Bluffalo{prompts, entries, votes, cursor, kv} : T.GameState}
  +p = current_prompt(prompts, round)
  +is_dbl = is_double_round(round)
  +t1 = cap_str(String.trim(J.get_str(payload, "text", "")), 80)
  +t2 = cap_str(String.trim(J.get_str(payload, "text2", "")), 80)
  +missing = Bool.or(String.is_empty(t1), Bool.and(is_dbl, String.is_empty(t2)))
  +is_truth = is_truth_guess(p, is_dbl, t1, t2)
  +round_es = U.entries_for_slot(entries, round)
  +is_dup = entries_have_pair_other(round_es, pid, t1, t2, is_dbl)
  U.if_lazy(T.GameStep, missing,
    _ => U.err_step("EMPTY_ANSWER", "Write a sneaky lie first!", "¡Escribe una mentira ingeniosa primero!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, is_truth,
      _ => U.err_step("TRUTH_REJECTED", "You found the truth! Write a sneaky lie instead.", "¡Encontraste la verdad! Escribe una mentira.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => U.if_lazy(T.GameStep, is_dup,
        _ => U.err_step("DUPLICATE_LIE", "Another player already wrote that lie! Try a sneakier one.", "¡Otro jugador ya escribió esa mentira! Intenta otra.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
        _ => after_submit(prompts, U.replace_entry_by_owner_slot(entries, pid, round, T.EntryRec{"lie_" ++ U32.show(round) ++ "_" ++ pid, pid, round, t1, U.pick_str(is_dbl, t2, ""), round, False{}}), votes, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang))))

def safe_fallback_decoys(+is_dbl: Bool, +lang: T.Lang) -> List<&2, String>:
  match lang:
    case T.LangEN{}:
      U.pick_a(List<&2, String>, is_dbl,
        ["sponge~cheese", "velvet llamas~disco boots", "tin foil~cinnamon", "cardboard~sparkle dust"],
        ["mystery cheese", "velvet llama", "left-handed spoon", "disco potato", "vintage stapler", "cosmic pickle"])
    case T.LangES{}:
      U.pick_a(List<&2, String>, is_dbl,
        ["esponja~queso", "llamas de seda~botas disco", "aluminio~canela", "cartón~brillantina"],
        ["queso misterioso", "llama de seda", "cuchara zurda", "papa disco", "engrapadora retro", "pepino cósmico"])

def check_decoy_pair(pair: String & String, +p: T.PromptRef, +round_es: List<&2, T.Entry>, +is_dbl: Bool, rest: Unit -> Maybe<&2, T.KV>) -> Maybe<&2, T.KV>:
  (+d1, +d2) = pair
  +missing = Bool.or(String.is_empty(d1), Bool.and(is_dbl, String.is_empty(d2)))
  +dup = entries_have_pair(round_es, d1, d2, is_dbl)
  +is_t = is_truth_guess(p, is_dbl, d1, d2)
  +ok = U.bool_not(Bool.or(missing, Bool.or(dup, is_t)))
  U.if_lazy(Maybe<&2, T.KV>, ok,
    _ => Some{T.KVPair{d1, d2}},
    rest)

def find_unused_decoy_pair(decoys: List<&2, String>, +p: T.PromptRef, +round_es: List<&2, T.Entry>, +is_dbl: Bool) -> Maybe<&2, T.KV>:
  match decoys:
    case Nil{}: None{}
    case Con{raw, t}:
      check_decoy_pair(pair_from_decoy(raw, is_dbl), p, round_es, is_dbl, _ => find_unused_decoy_pair(t, p, round_es, is_dbl))

def unwrap_decoy_or(m: Maybe<&2, T.KV>, fb: String & String) -> String & String:
  match m:
    case Some{T.KVPair{d1, d2}}: (d1, d2)
    case None{}: fb

def pick_lie_for_me_pair(+p: T.PromptRef, +round_es: List<&2, T.Entry>, +is_dbl: Bool, +lang: T.Lang, +round: U32, +seed: U32) -> String & String:
  +extra = U.prompt_extra(p, lang)
  +decoys = U.split_pipe(dpipe_right(extra))
  +m1 = find_unused_decoy_pair(decoys, p, round_es, is_dbl)
  +fbs = safe_fallback_decoys(is_dbl, lang)
  +m2 = find_unused_decoy_pair(fbs, p, round_es, is_dbl)
  ult = U.if_lazy(String & String, is_dbl,
    _ => (U.lang_text(lang, "tin hat ", "sombrero ") ++ U32.show(U32.mod(U32.add(seed, round), 99)), U.lang_text(lang, "rubber duck", "hule loco")),
    _ => (U.lang_text(lang, "secret cheese #", "queso secreto #") ++ U32.show(U32.mod(U32.add(seed, round), 99)), ""))
  unwrap_decoy_or(m1, unwrap_decoy_or(m2, ult))

def handle_lie_for_me_commit(pair: String & String, +prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +is_dbl: Bool) -> T.GameStep:
  (d1, d2) = pair
  +new_e = {T.EntryRec{"lie_" ++ U32.show(round) ++ "_" ++ pid, pid, round, d1, U.pick_str(is_dbl, d2, ""), round, True{}} : T.Entry}
  after_submit(prompts, U.replace_entry_by_owner_slot(entries, pid, round, new_e), votes, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang)

def handle_lie_for_me(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String) -> T.GameStep:
  +p = current_prompt(prompts, round)
  +is_dbl = is_double_round(round)
  +round_es = U.entries_for_slot(entries, round)
  pair = pick_lie_for_me_pair(p, round_es, is_dbl, lang, round, seed)
  handle_lie_for_me_commit(pair, prompts, entries, votes, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, is_dbl)

def after_vote(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +new_votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32) -> T.GameStep:
  +pc = U.players_count(players)
  +got = U.count_votes_slot(new_votes, round, 0)
  U.if_lazy(T.GameStep, Bool.and(U32.is_gt(pc, 0), U32.is_ge(got, pc)),
    _ => enter_reveal(prompts, entries, new_votes, kv, players, round, total_rounds, seed),
    _ => U.ok_step(T.GS_Bluffalo{prompts, entries, new_votes, 0, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed))

def handle_vote_entry(me: Maybe<&2, T.Entry>, +prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +choice: String) -> T.GameStep:
  match me:
    case None{}:
      U.err_step("BAD_CHOICE", "Invalid vote choice.", "Opción inválida.", T.GS_Bluffalo{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)
    case Some{T.EntryRec{_, owner, _, _, _, _, _}}:
      +st = {T.GS_Bluffalo{prompts, entries, votes, cursor, kv} : T.GameState}
      +is_self = String.eq(owner, pid)
      +already = U.has_voted_slot(votes, pid, round)
      U.if_lazy(T.GameStep, is_self,
        _ => U.err_step("SELF_VOTE", "You cannot vote for your own lie!", "¡No puedes votar por tu propia mentira!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
        _ => U.if_lazy(T.GameStep, already,
          _ => U.err_step("ALREADY_VOTED", "You already voted this round.", "Ya votaste en esta ronda.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
          _ => after_vote(prompts, entries, Con{T.VoteItem{pid, round, choice, 0}, votes}, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)))

def handle_vote(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +choice = J.get_str(payload, "choice", "")
  +round_es = U.entries_for_slot(entries, round)
  +me = U.find_entry_by_id(round_es, choice)
  handle_vote_entry(me, prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, choice)

def has_liked_choice(votes: List<&2, T.VoteRec>, +voter: String, +lslot: U32, +choice: String) -> Bool:
  match votes:
    case Nil{}: False{}
    case Con{T.VoteItem{v, s, ch, _}, t}:
      hit = Bool.and(U32.is_eq(s, lslot), Bool.and(String.eq(v, voter), String.eq(ch, choice)))
      U.bool_or_lazy(hit, _ => has_liked_choice(t, voter, lslot, choice))

def handle_like_entry(me: Maybe<&2, T.Entry>, +prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +choice: String) -> T.GameStep:
  match me:
    case None{}:
      U.err_step("BAD_CHOICE", "Invalid lie to like.", "Opción inválida.", T.GS_Bluffalo{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)
    case Some{T.EntryRec{_, owner, _, _, _, _, _}}:
      +st = {T.GS_Bluffalo{prompts, entries, votes, cursor, kv} : T.GameState}
      +lslot = like_slot(round)
      +is_self = String.eq(owner, pid)
      +dup = has_liked_choice(votes, pid, lslot, choice)
      U.if_lazy(T.GameStep, is_self,
        _ => U.err_step("SELF_LIKE", "You cannot like your own lie!", "¡No puedes dar me gusta a tu propia mentira!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
        _ => U.if_lazy(T.GameStep, dup,
          _ => U.noop_step(st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
          _ => U.ok_step(T.GS_Bluffalo{prompts, entries, Con{T.VoteItem{pid, lslot, choice, 0}, votes}, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)))

def handle_like(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +choice = J.get_str(payload, "choice", "")
  +round_es = U.entries_for_slot(entries, round)
  +me = U.find_entry_by_id(round_es, choice)
  handle_like_entry(me, prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, choice)

def on_action_bf(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +kind: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_Bluffalo{prompts, entries, votes, cursor, kv} : T.GameState}
  U.if_lazy(T.GameStep, String.eq(kind, "skip_timer"),
    _ => advance_phase(prompts, entries, votes, kv, players, phase, round, total_rounds, seed, lang),
    _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "submit"), String.eq(phase, "write")),
      _ => handle_submit(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, payload),
      _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "lie_for_me"), String.eq(phase, "write")),
        _ => handle_lie_for_me(prompts, entries, votes, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid),
        _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "vote"), String.eq(phase, "vote")),
          _ => handle_vote(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
          _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "like"), String.eq(phase, "vote")),
            _ => handle_like(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
            _ => U.err_step("WRONG_PHASE", "That action is not available right now.", "Esa acción no está disponible ahora.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed))))))

def on_action(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, lang: T.Lang, pid: String, kind: String, payload: J.JVal) -> T.GameStep:
  match state:
    case T.GS_Bluffalo{prompts, entries, votes, cursor, kv}:
      on_action_bf(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case other:
      U.noop_step(other, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)

# --- Timer tick ---
def on_tick_bf(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +dt_ms: U32) -> T.GameStep:
  +is_over = String.eq(phase, "gameover")
  +new_t = U.u32_sub_sat(timer_ms, dt_ms)
  U.if_lazy(T.GameStep, is_over,
    _ => U.noop_step(T.GS_Bluffalo{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, 0, 0, seed),
    _ => U.if_lazy(T.GameStep, U32.is_zero(new_t),
      _ => advance_phase(prompts, entries, votes, kv, players, phase, round, total_rounds, seed, lang),
      _ => U.noop_step(T.GS_Bluffalo{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, new_t, timer_total_ms, seed)))

def on_tick(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, lang: T.Lang, dt_ms: U32) -> T.GameStep:
  match state:
    case T.GS_Bluffalo{prompts, entries, votes, cursor, kv}:
      on_tick_bf(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, dt_ms)
    case other:
      U.noop_step(other, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)

# --- View rendering (STRICT ZERO-LEAK PRIVACY in write and vote!) ---
def my_entry_id_of(me: Maybe<&2, T.Entry>) -> String:
  match me:
    case None{}: ""
    case Some{T.EntryRec{id, _, _, _, _, _, _}}: id

def render_vote_opts_json(es: List<&2, T.Entry>) -> List<&2, String>:
  match es:
    case Nil{}: Nil{}
    case Con{T.EntryRec{id, _, _, txt, txt2, _, _}, t}:
      item = J.obj([
        J.field_str("id", id),
        J.field_str("text", txt),
        J.field_str("text2", txt2)
      ])
      Con{item, render_vote_opts_json(t)}

def voter_names_if(name: String, rest: Unit -> List<&2, String>, hit: Bool) -> List<&2, String>:
  match hit:
    case True{}: Con{name, rest(Unit{})}
    case False{}: rest(Unit{})

def voter_names_for_choice(votes: List<&2, T.VoteRec>, +players: List<&2, T.Player>, +slot: U32, +choice: String) -> List<&2, String>:
  match votes:
    case Nil{}: Nil{}
    case Con{T.VoteItem{voter, s, ch, _}, t}:
      hit = Bool.and(U32.is_eq(s, slot), String.eq(ch, choice))
      voter_names_if(U.player_name(players, voter), _ => voter_names_for_choice(t, players, slot, choice), hit)

def owner_label(+owner: String, +is_truth: Bool, +players: List<&2, T.Player>, +lang: T.Lang) -> String:
  U.if_lazy(String, is_truth,
    _ => U.lang_text(lang, "THE TRUTH", "LA VERDAD"),
    _ => U.if_lazy(String, String.eq(owner, "__HOUSE__"),
      _ => U.lang_text(lang, "House Lie", "Mentira de la Casa"),
      _ => U.player_name(players, owner)))

def render_reveal_opts_json(es: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +players: List<&2, T.Player>, +round: U32, +lang: T.Lang) -> List<&2, String>:
  match es:
    case Nil{}: Nil{}
    case Con{T.EntryRec{+id, +owner, _, txt, txt2, _, +is_flag}, t}:
      +is_truth = String.eq(owner, "__TRUTH__")
      +is_house_assist = Bool.and(U.bool_not(is_truth), is_flag)
      +vc = U.count_votes_choice(votes, round, id, 0)
      +lc = U.count_votes_choice(votes, like_slot(round), id, 0)
      +mult = round_mult(round)
      +fool_pts = U.pick_u32(is_house_assist, 250, 500)
      +pts = U.if_lazy(U32, is_truth,
        _ => U32.mul(vc, U32.mul(1000, mult)),
        _ => U.if_lazy(U32, String.eq(owner, "__HOUSE__"),
          _ => 0,
          _ => U32.add(U32.mul(vc, U32.mul(fool_pts, mult)), U32.mul(lc, 100))))
      +names = voter_names_for_choice(votes, players, round, id)
      item = J.obj([
        J.field_str("id", id),
        J.field_str("text", txt),
        J.field_str("text2", txt2),
        J.field_bool("is_truth", is_truth),
        J.field_bool("is_house_assist", is_house_assist),
        J.field_str("owner_id", owner),
        J.field_str("owner_name", owner_label(owner, is_truth, players, lang)),
        J.field("fooled_names", J.str_list(names)),
        J.field_u32("likes", lc),
        J.field_u32("points", pts)
      ])
      Con{item, render_reveal_opts_json(t, votes, players, round, lang)}

def with_image_field(+p: T.PromptRef, +fields: List<&2, String>) -> List<&2, String>:
  +img = custom_image_of(p)
  U.if_lazy(List<&2, String>, String.is_empty(img),
    _ => fields,
    _ => Con{J.field_str("image", img), fields})

def render_write_view(+p: T.PromptRef, +round: U32, +lang: T.Lang) -> String:
  J.obj(with_image_field(p, [
    J.field_bool("is_double", is_double_round(round)),
    J.field_str("prompt", U.prompt_text(p, lang)),
    J.field_str("prompt_after", ""),
    J.field_str("rejected_hint", "")
  ]))

def liked_ids_for_player(votes: List<&2, T.VoteRec>, +pid: String, +lslot: U32) -> List<&2, String>:
  match votes:
    case Nil{}: Nil{}
    case Con{T.VoteItem{voter, s, ch, _}, t}:
      hit = Bool.and(U32.is_eq(s, lslot), String.eq(voter, pid))
      voter_names_if(ch, _ => liked_ids_for_player(t, pid, lslot), hit)

def truth_id_of_list(es: List<&2, T.Entry>) -> String:
  match es:
    case Nil{}: ""
    case Con{T.EntryRec{id, ow, _, _, _, _, _}, t}:
      U.if_lazy(String, String.eq(ow, "__TRUTH__"),
        _ => id,
        _ => truth_id_of_list(t))

def render_vote_view(+p: T.PromptRef, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +round: U32, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  +round_es = U.entries_for_slot(entries, round)
  +my_eid = U.if_lazy(String, is_tv, _ => "", _ => my_entry_id_of(U.find_entry_owner_slot(round_es, viewer_id, round)))
  +can_v = U.if_lazy(Bool, is_tv, _ => False{}, _ => U.bool_not(U.has_voted_slot(votes, viewer_id, round)))
  +liked = U.if_lazy(List<&2, String>, is_tv, _ => Nil{}, _ => liked_ids_for_player(votes, viewer_id, like_slot(round)))
  J.obj(with_image_field(p, [
    J.field_bool("is_double", is_double_round(round)),
    J.field_str("prompt", U.prompt_text(p, lang)),
    J.field_str("my_entry_id", my_eid),
    J.field("my_liked_ids", J.str_list(liked)),
    J.field_bool("can_vote", can_v),
    J.field("options", J.arr(render_vote_opts_json(round_es)))
  ]))

def render_reveal_view(+p: T.PromptRef, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +players: List<&2, T.Player>, +round: U32, +lang: T.Lang) -> String:
  +is_dbl = is_double_round(round)
  +sub = U.prompt_sub(p, lang)
  +t1 = U.if_lazy(String, is_dbl, _ => truth_first(sub), _ => sub)
  +t2 = U.if_lazy(String, is_dbl, _ => truth_second(sub), _ => "")
  +round_es = U.entries_for_slot(entries, round)
  +tid = truth_id_of_list(round_es)
  +total_votes = U.count_votes_slot(votes, round, 0)
  +truth_votes = U.if_lazy(U32, String.is_empty(tid), _ => 0, _ => U.count_votes_choice(votes, round, tid, 0))
  +all_fooled = Bool.and(U32.is_gt(total_votes, 0), U32.is_zero(truth_votes))
  J.obj(with_image_field(p, [
    J.field_bool("is_double", is_dbl),
    J.field_str("prompt", U.prompt_text(p, lang)),
    J.field_str("truth_text", t1),
    J.field_str("truth_text2", t2),
    J.field_bool("all_fooled", all_fooled),
    J.field("options", J.arr(render_reveal_opts_json(round_es, votes, players, round, lang)))
  ]))

def render_view_bf(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +players: List<&2, T.Player>, +phase: String, +round: U32, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  +p = current_prompt(prompts, round)
  U.if_lazy(String, String.eq(phase, "write"),
    _ => render_write_view(p, round, lang),
    _ => U.if_lazy(String, String.eq(phase, "vote"),
      _ => render_vote_view(p, entries, votes, round, lang, is_tv, viewer_id),
      _ => U.if_lazy(String, String.eq(phase, "reveal"),
        _ => render_reveal_view(p, entries, votes, players, round, lang),
        _ => U.render_scoreboard(players, U.pick_str(String.eq(phase, "gameover"), U.lang_text(lang, "Final Standings", "Posiciones Finales"), U.lang_text(lang, "Round " ++ U32.show(round) ++ " Standings", "Posiciones Ronda " ++ U32.show(round))), U.lang_text(lang, "Bluffalo", "Bluffalo")))))

def render_view(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, _total_rounds: U32, lang: T.Lang, is_tv: Bool, viewer_id: String) -> String:
  match state:
    case T.GS_Bluffalo{prompts, entries, votes, _, _}:
      render_view_bf(prompts, entries, votes, players, phase, round, lang, is_tv, viewer_id)
    case _:
      U.render_scoreboard(players, U.lang_text(lang, "Bluffalo", "Bluffalo"), "")

# --- Submission badge check ---
def has_submitted_bf(+entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +phase: String, +pid: String) -> Bool:
  +round = U.kv_get_u32(kv, "round", 1)
  U.if_lazy(Bool, String.eq(phase, "write"),
    _ => U.has_entry_owner_slot(entries, pid, round),
    _ => U.if_lazy(Bool, String.eq(phase, "vote"),
      _ => U.has_voted_slot(votes, pid, round),
      _ => False{}))

def has_submitted(state: T.GameState, phase: String, pid: String) -> Bool:
  match state:
    case T.GS_Bluffalo{_, entries, votes, _, kv}:
      has_submitted_bf(entries, votes, kv, phase, pid)
    case _:
      False{}
