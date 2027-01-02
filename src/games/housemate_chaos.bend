# src/games/housemate_chaos.bend — Housemate Chaos (2-episode reality drama + secret traits + boomerang!)
import Base
import ../types.bend as T
import ../json.bend as J
import ../util.bend as U

# --- Constants ---
def write_ms() -> U32: 60000
def vote_ms() -> U32: 30000
def boom_ms() -> U32: 9000
def board_ms() -> U32: 6000

def bravo_slot(+ep: U32) -> U32:
  U32.add(900, ep)

# --- KV keys ---
def k_trait(pid: String) -> String: "trait_" ++ pid
def k_trule(pid: String) -> String: "trait_rule_" ++ pid
def k_elim(ep: U32) -> String: "elim_" ++ U32.show(ep)
def k_bravo_win(ep: U32) -> String: "bravo_win_" ++ U32.show(ep)
def k_cb_active(pid: String) -> String: "cb_active_" ++ pid

# --- String capping & field helpers ---
def cap_str_step(c: Char, rest: Unit -> String, zero: Bool) -> String:
  match zero:
    case True{}: SNil{}
    case False{}: SCon{c, rest(Unit{})}

def cap_str(s: String, +rem: U32) -> String:
  match s:
    case SNil{}: SNil{}
    case SCon{c, t}:
      cap_str_step(c, _ => cap_str(t, U32.sub(rem, 1)), U32.is_zero(rem))

def pref_with_tag(p: T.PromptRef, new_tag: String) -> T.PromptRef:
  match p:
    case T.PRef{idx, pa, pb, en, es, se, ss, ee, es2, _}:
      T.PRef{idx, pa, pb, en, es, se, ss, ee, es2, new_tag}

def list_concat(-A: Data, a: List<&2, A>, +b: List<&2, A>) -> List<&2, A>:
  match a:
    case Nil{}: b
    case Con{h, t}: Con{h, list_concat(A, t, b)}

# --- Fallbacks ---
def fb_prompt(+i: U32) -> T.PromptItem:
  +m = U32.mod(i, 2)
  U.pick_a(T.PromptItem, U32.is_eq(m, 0),
    T.PItem{"hc_fbp1", "Someone replaced the sugar with glitter. Defend yourself!", "Alguien cambió el azúcar por brillantina. ¡Defiéndete!", "", "", "", "", "prompt"},
    T.PItem{"hc_fbp2", "Who hid the TV remote inside the freezer?", "¿Quién escondió el control en el congelador?", "", "", "", "", "prompt"})

def fb_trait() -> T.PromptItem:
  T.PItem{"hc_fbt", "The Secret Napper", "El Campeón de la Siesta", "Insist you were resting your eyes.", "Insiste en que descansabas la vista.", "", "", "trait"}

def fb_comeback() -> T.PromptItem:
  T.PItem{"hc_fbc", "Host of the Secret Podcast", "Anfitrión del Pódcast Secreto", "", "", "", "", "comeback"}

def pick_from_deck(+deck: List<&2, T.PromptItem>, +idx: U32, +fb: T.PromptItem) -> T.PromptItem:
  +n = U.list_len_u32(T.PromptItem, deck)
  U.if_lazy(T.PromptItem, U32.is_zero(n), _ => fb, _ => U.list_get_u32(T.PromptItem, deck, U32.mod(idx, n), fb))

def ensure_nonempty(+primary: List<&2, T.PromptItem>, fallback: List<&2, T.PromptItem>) -> List<&2, T.PromptItem>:
  +len = U.list_len_u32(T.PromptItem, primary)
  U.pick_a(List<&2, T.PromptItem>, U32.is_gt(len, 0), primary, fallback)

# --- Build bilingual traits, comebacks, and episode prompts ---
def assign_player_roles(ps: List<&2, T.Player>, +pidx: U32, +traits: List<&2, T.PromptItem>, +cbs: List<&2, T.PromptItem>, +prefs: List<&2, T.PromptRef>, +kv: List<&2, T.KV>) -> List<&2, T.PromptRef> & List<&2, T.KV>:
  match ps:
    case Nil{}: (prefs, kv)
    case Con{T.PlayerRec{+pid, _, _, _, _, _, _}, t}:
      +tr_item = pick_from_deck(traits, pidx, fb_trait())
      +cb_item = pick_from_deck(cbs, pidx, fb_comeback())
      +tr_ref = pref_with_tag(U.prompt_item_to_ref(tr_item, U32.add(100, pidx), pid, ""), "trait")
      +cb_ref = pref_with_tag(U.prompt_item_to_ref(cb_item, U32.add(200, pidx), pid, ""), "comeback")
      +next_prefs = {Con{tr_ref, Con{cb_ref, prefs}} : List<&2, T.PromptRef>}
      assign_player_roles(t, U32.add(pidx, 1), traits, cbs, next_prefs, kv)

def init_pack(s3: U32, res: List<&2, T.PromptRef> & List<&2, T.KV>) -> T.GameInit:
  (all_prefs, kv0) = res
  +kv1 = U.kv_set_u32(kv0, "round", 1)
  T.GInit{T.GS_HousemateChaos{all_prefs, Nil{}, Nil{}, 0, kv1}, "write", 1, 2, write_ms(), write_ms(), s3}

def init_with_cbs(+players: List<&2, T.Player>, +p_deck: List<&2, T.PromptItem>, +t_deck: List<&2, T.PromptItem>, cb_res: U32 & List<&2, T.PromptItem>) -> T.GameInit:
  (s3, cb_deck) = cb_res
  +ep1 = pref_with_tag(U.prompt_item_to_ref(pick_from_deck(p_deck, 0, fb_prompt(0)), 1, "", ""), "prompt")
  +ep2 = pref_with_tag(U.prompt_item_to_ref(pick_from_deck(p_deck, 1, fb_prompt(1)), 2, "", ""), "prompt")
  +base_prefs = {Con{ep1, Con{ep2, Nil{}}} : List<&2, T.PromptRef>}
  init_pack(s3, assign_player_roles(players, 0, t_deck, cb_deck, base_prefs, Nil{}))

def init_with_traits(+players: List<&2, T.Player>, +all_prompts: List<&2, T.PromptItem>, +p_deck: List<&2, T.PromptItem>, t_res: U32 & List<&2, T.PromptItem>) -> T.GameInit:
  (s2, t_deck) = t_res
  +cb_src = ensure_nonempty(U.filter_prompts_tag(all_prompts, "comeback"), p_deck)
  init_with_cbs(players, p_deck, t_deck, U.shuffle_prompts(cb_src, s2))

def init_with_prompts(+players: List<&2, T.Player>, +all_prompts: List<&2, T.PromptItem>, p_res: U32 & List<&2, T.PromptItem>) -> T.GameInit:
  (s1, +p_deck) = p_res
  +t_src = ensure_nonempty(U.filter_prompts_tag(all_prompts, "trait"), p_deck)
  init_with_traits(players, all_prompts, p_deck, U.shuffle_prompts(t_src, s1))

def init(players: List<&2, T.Player>, +prompts: List<&2, T.PromptItem>, seed: U32) -> T.GameInit:
  +p_src = ensure_nonempty(U.filter_prompts_tag(prompts, "prompt"), prompts)
  init_with_prompts(players, prompts, U.shuffle_prompts(p_src, seed))

# --- Lookup helpers ---
def unwrap_pref(mp: Maybe<&2, T.PromptRef>, fb: T.PromptRef) -> T.PromptRef:
  match mp:
    case Some{p}: p
    case None{}: fb

def episode_prompt(prompts: List<&2, T.PromptRef>, +ep: U32) -> T.PromptRef:
  unwrap_pref(U.find_prompt_idx(prompts, ep), T.PRef{ep, "", "", "House drama!", "¡Drama en la casa!", "", "", "", "", "prompt"})

def find_role_ref(prompts: List<&2, T.PromptRef>, +pid: String, +rtag: String) -> Maybe<&2, T.PromptRef>:
  match prompts:
    case Nil{}: None{}
    case Con{T.PRef{i, +p1, p2, en, es, se, ss, ee, es2, +tg}, t}:
      hit = Bool.and(String.eq(p1, pid), String.eq(tg, rtag))
      U.find_prompt_if(T.PRef{i, p1, p2, en, es, se, ss, ee, es2, tg}, _ => find_role_ref(t, pid, rtag), hit)

def trait_ref_for(+prompts: List<&2, T.PromptRef>, +pid: String) -> T.PromptRef:
  unwrap_pref(find_role_ref(prompts, pid, "trait"), T.PRef{100, pid, "", "Mysterious Roommate", "Roomie Misterioso", "Keep everyone guessing.", "Mantén el misterio.", "", "", "trait"})

def comeback_ref_for(+prompts: List<&2, T.PromptRef>, +pid: String) -> T.PromptRef:
  unwrap_pref(find_role_ref(prompts, pid, "comeback"), T.PRef{200, pid, "", "Master of the Boomerang", "Maestro del Búmeran", "", "", "", "", "comeback"})

def active_comeback_title(+prompts: List<&2, T.PromptRef>, +kv: List<&2, T.KV>, +pid: String, +lang: T.Lang) -> String:
  +is_active = String.eq(U.kv_get(kv, k_cb_active(pid), "0"), "1")
  U.if_lazy(String, is_active, _ => U.prompt_text(comeback_ref_for(prompts, pid), lang), _ => "")

# --- Counts & tallies ---
def count_written(ps: List<&2, T.Player>, +entries: List<&2, T.Entry>, +ep: U32, +acc: U32) -> U32:
  match ps:
    case Nil{}: acc
    case Con{T.PlayerRec{pid, _, _, _, _, _, _}, t}:
      count_written(t, entries, ep, U.pick_u32(U.has_entry_owner_slot(entries, pid, ep), U32.add(acc, 1), acc))

def str_hash_u32_go(s: String, +acc: U32) -> U32:
  match s:
    case SNil{}: acc
    case SCon{Chr{c}, t}:
      str_hash_u32_go(t, U32.add(U32.mul(acc, 31), c))

def str_hash_u32(s: String) -> U32:
  str_hash_u32_go(s, 7)

def find_top_player_go(ps: List<&2, T.Player>, +votes: List<&2, T.VoteRec>, +slot: U32, +tie_seed: U32, +best_id: String, +best_cnt: U32, +best_h: U32) -> String & U32:
  match ps:
    case Nil{}: (best_id, best_cnt)
    case Con{T.PlayerRec{+pid, _, _, _, _, _, _}, t}:
      +c = U.count_votes_choice(votes, slot, pid, 0)
      +h = U32.mod(U32.add(str_hash_u32(pid), tie_seed), 997)
      +better = Bool.or(U32.is_gt(c, best_cnt), Bool.and(U32.is_eq(c, best_cnt), U32.is_gt(h, best_h)))
      find_top_player_go(t, votes, slot, tie_seed, U.pick_str(better, pid, best_id), U.pick_u32(better, c, best_cnt), U.pick_u32(better, h, best_h))

def count_top_tied(ps: List<&2, T.Player>, +votes: List<&2, T.VoteRec>, +slot: U32, +top_cnt: U32, +acc: U32) -> U32:
  match ps:
    case Nil{}: acc
    case Con{T.PlayerRec{pid, _, _, _, _, _, _}, t}:
      +c = U.count_votes_choice(votes, slot, pid, 0)
      count_top_tied(t, votes, slot, top_cnt, U.pick_u32(Bool.and(U32.is_gt(top_cnt, 0), U32.is_eq(c, top_cnt)), U32.add(acc, 1), acc))

def fst_str(p: String & U32) -> String:
  (a, _b) = p
  a

def snd_u32(p: String & U32) -> U32:
  (_a, b) = p
  b

def first_pid(ps: List<&2, T.Player>) -> String:
  match ps:
    case Nil{}: ""
    case Con{T.PlayerRec{id, _, _, _, _, _, _}, _}: id

def elim_res_for(+ps: List<&2, T.Player>, +votes: List<&2, T.VoteRec>, +ep: U32, +seed: U32) -> String & U32:
  +fid = first_pid(ps)
  +fh = U32.mod(U32.add(str_hash_u32(fid), U32.add(seed, ep)), 997)
  find_top_player_go(ps, votes, ep, U32.add(seed, ep), fid, 0, fh)

def elim_pid_for(+ps: List<&2, T.Player>, +votes: List<&2, T.VoteRec>, +ep: U32) -> String:
  fst_str(elim_res_for(ps, votes, ep, 0))

def bravo_winner_from(res: String & U32) -> String:
  (id, cnt) = res
  U.pick_str(U32.is_gt(cnt, 0), id, "")

def bravo_winner_for(+ps: List<&2, T.Player>, +votes: List<&2, T.VoteRec>, +ep: U32) -> String:
  bravo_winner_from(find_top_player_go(ps, votes, bravo_slot(ep), ep, "", 0, 0))

def award_bravos(ps: List<&2, T.Player>, +votes: List<&2, T.VoteRec>, +bslot: U32, players: List<&2, T.Player>) -> List<&2, T.Player>:
  match ps:
    case Nil{}: players
    case Con{T.PlayerRec{+pid, _, _, _, _, _, _}, t}:
      +bc = U.count_votes_choice(votes, bslot, pid, 0)
      award_bravos(t, votes, bslot, U.add_score(players, pid, U32.mul(bc, 200)))

def maybe_add_bonus(+players: List<&2, T.Player>, +pid: String, +bonus: U32) -> List<&2, T.Player>:
  U.if_lazy(List<&2, T.Player>, String.is_empty(pid), _ => players, _ => U.add_score(players, pid, bonus))

def is_npc_id(+pid: String) -> Bool:
  Bool.or(String.eq(pid, "__NPC1__"), String.eq(pid, "__NPC2__"))

def housemate_name(+players: List<&2, T.Player>, +owner: String, +lang: T.Lang) -> String:
  U.if_lazy(String, String.eq(owner, "__NPC1__"),
    _ => U.lang_text(lang, "Drama Bot", "Don Drama"),
    _ => U.if_lazy(String, String.eq(owner, "__NPC2__"),
      _ => U.lang_text(lang, "Nosy Neighbor", "La Vecina Chismosa"),
      _ => U.player_name(players, owner)))

def npc1_line_go(+m: U32, lang: T.Lang) -> String:
  match lang:
    case T.LangEN{}:
      U.pick_str(U32.is_eq(m, 0), "I was charging my toaster and saw NOTHING. Check the fridge.",
        U.pick_str(U32.is_eq(m, 1), "I literally just got promoted to House Supervisor, so no.", "Plot twist: I have video proof from the smart blender."))
    case T.LangES{}:
      U.pick_str(U32.is_eq(m, 0), "Yo estaba cargando mi tostador y no vi NADA. Revisen el refri.",
        U.pick_str(U32.is_eq(m, 1), "Me acaban de nombrar Jefe de la Casa, así que imposible.", "Giro dramático: tengo video desde la licuadora inteligente."))

def npc1_line(+idx: U32, lang: T.Lang) -> String:
  npc1_line_go(U32.mod(idx, 3), lang)

def npc2_line_go(+m: U32, lang: T.Lang) -> String:
  match lang:
    case T.LangEN{}:
      U.pick_str(U32.is_eq(m, 0), "Heard footsteps at 2:14 AM sharp — not naming names, just glaring.",
        U.pick_str(U32.is_eq(m, 1), "I took notes on the hallway curtains. Somebody looks guilty.", "Oh honey, I watched the whole thing from my balcony with popcorn."))
    case T.LangES{}:
      U.pick_str(U32.is_eq(m, 0), "Escuché pasos a las 2:14 AM en punto; no doy nombres, solo miro feo.",
        U.pick_str(U32.is_eq(m, 1), "Tomé notas desde la cortina del pasillo. Alguien se ve culpable.", "Ay cariño, lo vi todo desde mi balcón con palomitas."))

def npc2_line(+idx: U32, lang: T.Lang) -> String:
  npc2_line_go(U32.mod(idx, 3), lang)

def maybe_inject_npcs(+entries: List<&2, T.Entry>, +players: List<&2, T.Player>, +ep: U32, +seed: U32, +lang: T.Lang) -> List<&2, T.Entry>:
  +is_duet = U32.is_eq(U.players_count(players), 2)
  +has_npc = U.has_entry_owner_slot(entries, "__NPC1__", ep)
  +e1 = {T.EntryRec{"hc_" ++ U32.show(ep) ++ "_npc1", "__NPC1__", ep, npc1_line(U32.add(ep, seed), lang), "", ep, False{}} : T.Entry}
  +e2 = {T.EntryRec{"hc_" ++ U32.show(ep) ++ "_npc2", "__NPC2__", ep, npc2_line(U32.add(ep, U32.add(seed, 1)), lang), "", ep, False{}} : T.Entry}
  U.if_lazy(List<&2, T.Entry>, Bool.and(is_duet, U.bool_not(has_npc)),
    _ => list_concat(T.Entry, entries, [e1, e2]),
    _ => entries)

def has_bravo_choice(votes: List<&2, T.VoteRec>, +voter: String, +bslot: U32, +choice: String) -> Bool:
  match votes:
    case Nil{}: False{}
    case Con{T.VoteItem{v, s, ch, _}, t}:
      hit = Bool.and(U32.is_eq(s, bslot), Bool.and(String.eq(v, voter), String.eq(ch, choice)))
      U.bool_or_lazy(hit, _ => has_bravo_choice(t, voter, bslot, choice))

def bravo_choice_of(votes: List<&2, T.VoteRec>, +voter: String, +bslot: U32) -> String:
  match votes:
    case Nil{}: ""
    case Con{T.VoteItem{v, s, ch, _}, t}:
      hit = Bool.and(U32.is_eq(s, bslot), String.eq(v, voter))
      U.if_lazy(String, hit, _ => ch, _ => bravo_choice_of(t, voter, bslot))

def join_alliance(+cur: String, +pair_lbl: String) -> String:
  U.pick_str(String.is_empty(cur), pair_lbl, cur ++ ", " ++ pair_lbl)

def check_alliance_inner(ps2: List<&2, T.Player>, +p1_id: String, +p1_nm: String, +votes: List<&2, T.VoteRec>, +bslot: U32, +players: List<&2, T.Player>, +names: String) -> List<&2, T.Player> & String:
  match ps2:
    case Nil{}: (players, names)
    case Con{T.PlayerRec{+p2_id, +p2_nm, _, _, _, _, _}, t}:
      +ab = has_bravo_choice(votes, p1_id, bslot, p2_id)
      +ba = has_bravo_choice(votes, p2_id, bslot, p1_id)
      +mutual = Bool.and(ab, ba)
      +n_ps = U.if_lazy(List<&2, T.Player>, mutual,
        _ => U.add_score(U.add_score(players, p1_id, 250), p2_id, 250),
        _ => players)
      +n_nm = U.if_lazy(String, mutual,
        _ => join_alliance(names, p1_nm ++ " & " ++ p2_nm),
        _ => names)
      check_alliance_inner(t, p1_id, p1_nm, votes, bslot, n_ps, n_nm)

def unpack_alliance_step(res: List<&2, T.Player> & String, k: List<&2, T.Player> -> String -> List<&2, T.Player> & String) -> List<&2, T.Player> & String:
  (ps, nms) = res
  k(ps, nms)

def apply_alliances(ps1: List<&2, T.Player>, +votes: List<&2, T.VoteRec>, +bslot: U32, +players: List<&2, T.Player>, +names: String) -> List<&2, T.Player> & String:
  match ps1:
    case Nil{}: (players, names)
    case Con{T.PlayerRec{+p1_id, +p1_nm, _, _, _, _, _}, +t}:
      unpack_alliance_step(
        check_alliance_inner(t, p1_id, p1_nm, votes, bslot, players, names),
        p2 => n2 => apply_alliances(t, votes, bslot, p2, n2))

def finish_boomerang(res: List<&2, T.Player> & String, prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, votes: List<&2, T.VoteRec>, kv: List<&2, T.KV>, +ep: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  (p_final, alliance_names) = res
  +k5 = U.kv_set(kv, "alliance_names", alliance_names)
  U.ok_step(T.GS_HousemateChaos{prompts, entries, votes, 0, k5}, p_final, "boomerang", ep, total_rounds, boom_ms(), boom_ms(), seed)

def enter_boomerang_res(er: String & U32, +prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +ep: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  (+elim, +top_cnt) = er
  +was_tie = U32.is_gt(count_top_tied(players, votes, ep, top_cnt, 0), 1)
  +bwin = bravo_winner_for(players, votes, ep)
  +bslot = bravo_slot(ep)
  +p1 = award_bravos(players, votes, bslot, players)
  +p2 = maybe_add_bonus(p1, elim, 300)
  +p3 = maybe_add_bonus(p2, bwin, 400)
  +k1 = U.kv_set(kv, k_elim(ep), elim)
  +k2 = U.kv_set(k1, k_bravo_win(ep), bwin)
  +k2b = U.kv_set(k2, "was_tie_" ++ U32.show(ep), U.pick_str(was_tie, "1", "0"))
  +k3 = U.if_lazy(List<&2, T.KV>, String.is_empty(elim), _ => k2b, _ => U.kv_set(k2b, k_cb_active(elim), "1"))
  +k4 = U.kv_set_u32(k3, "round", ep)
  finish_boomerang(apply_alliances(players, votes, bslot, p3, ""), prompts, entries, votes, k4, ep, total_rounds, seed)

# --- Phase transitions ---
def enter_vote(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +ep: U32, +total_rounds: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  +es2 = maybe_inject_npcs(entries, players, ep, seed, lang)
  +kv2 = U.kv_set_u32(kv, "round", ep)
  U.ok_step(T.GS_HousemateChaos{prompts, es2, votes, 0, kv2}, players, "vote", ep, total_rounds, vote_ms(), vote_ms(), seed)

def enter_boomerang(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +ep: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  enter_boomerang_res(elim_res_for(players, votes, ep, seed), prompts, entries, votes, kv, players, ep, total_rounds, seed)

def advance_from_board(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +ep: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  +next_ep = U32.add(ep, 1)
  U.if_lazy(T.GameStep, U32.is_lt(ep, total_rounds),
    _ => U.ok_step(T.GS_HousemateChaos{prompts, entries, votes, 0, U.kv_set_u32(kv, "round", next_ep)}, players, "write", next_ep, total_rounds, write_ms(), write_ms(), seed),
    _ => U.ok_step(T.GS_HousemateChaos{prompts, entries, votes, 0, kv}, players, "gameover", ep, total_rounds, 0, 0, seed))

def advance_phase(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +ep: U32, +total_rounds: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  U.if_lazy(T.GameStep, String.eq(phase, "write"),
    _ => enter_vote(prompts, entries, votes, kv, players, ep, total_rounds, seed, lang),
    _ => U.if_lazy(T.GameStep, String.eq(phase, "vote"),
      _ => enter_boomerang(prompts, entries, votes, kv, players, ep, total_rounds, seed),
      _ => U.if_lazy(T.GameStep, String.eq(phase, "boomerang"),
        _ => U.ok_step(T.GS_HousemateChaos{prompts, entries, votes, 0, U.kv_set_u32(kv, "round", ep)}, players, "scoreboard", ep, total_rounds, board_ms(), board_ms(), seed),
        _ => U.if_lazy(T.GameStep, String.eq(phase, "scoreboard"),
          _ => advance_from_board(prompts, entries, votes, kv, players, ep, total_rounds, seed),
          _ => U.noop_step(T.GS_HousemateChaos{prompts, entries, votes, 0, kv}, players, phase, ep, total_rounds, 0, 0, seed)))))

# --- Actions ---
def after_submit(+prompts: List<&2, T.PromptRef>, +new_entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +ep: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  +pc = U.players_count(players)
  +got = count_written(players, new_entries, ep, 0)
  +kv2 = U.kv_set_u32(kv, "round", ep)
  U.if_lazy(T.GameStep, Bool.and(U32.is_gt(pc, 0), U32.is_ge(got, pc)),
    _ => enter_vote(prompts, new_entries, votes, kv2, players, ep, total_rounds, seed, lang),
    _ => U.ok_step(T.GS_HousemateChaos{prompts, new_entries, votes, 0, kv2}, players, phase, ep, total_rounds, timer_ms, timer_total_ms, seed))

def handle_submit(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +ep: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_HousemateChaos{prompts, entries, votes, cursor, kv} : T.GameState}
  +txt = cap_str(String.trim(J.get_str(payload, "text", "")), 160)
  U.if_lazy(T.GameStep, String.is_empty(txt),
    _ => U.err_step("EMPTY_ANSWER", "Drop some reality-TV drama first!", "¡Escribe algo de drama primero!", st, players, phase, ep, total_rounds, timer_ms, timer_total_ms, seed),
    _ => after_submit(prompts, U.replace_entry_by_owner_slot(entries, pid, ep, T.EntryRec{"hc_" ++ U32.show(ep) ++ "_" ++ pid, pid, ep, txt, "", ep, False{}}), votes, kv, players, phase, ep, total_rounds, timer_ms, timer_total_ms, seed, lang))

def player_exists(m: Maybe<&2, T.Player>) -> Bool:
  match m:
    case None{}: False{}
    case Some{_}: True{}

def after_vote(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +new_votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +ep: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32) -> T.GameStep:
  +pc = U.players_count(players)
  +got = U.count_votes_slot(new_votes, ep, 0)
  U.if_lazy(T.GameStep, Bool.and(U32.is_gt(pc, 0), U32.is_ge(got, pc)),
    _ => enter_boomerang(prompts, entries, new_votes, kv, players, ep, total_rounds, seed),
    _ => U.ok_step(T.GS_HousemateChaos{prompts, entries, new_votes, 0, kv}, players, phase, ep, total_rounds, timer_ms, timer_total_ms, seed))

def handle_vote(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +ep: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_HousemateChaos{prompts, entries, votes, cursor, kv} : T.GameState}
  +choice = J.get_str(payload, "choice", "")
  +is_duet = U32.is_eq(U.players_count(players), 2)
  +valid = Bool.or(player_exists(U.find_player(players, choice)), Bool.and(is_duet, is_npc_id(choice)))
  +is_self = String.eq(choice, pid)
  +already = U.has_voted_slot(votes, pid, ep)
  U.if_lazy(T.GameStep, U.bool_not(valid),
    _ => U.err_step("BAD_CHOICE", "Invalid housemate choice.", "Compañero inválido.", st, players, phase, ep, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, is_self,
      _ => U.err_step("SELF_VOTE", "You cannot vote yourself out!", "¡No puedes votar por sacarte a ti mismo!", st, players, phase, ep, total_rounds, timer_ms, timer_total_ms, seed),
      _ => U.if_lazy(T.GameStep, already,
        _ => U.err_step("ALREADY_VOTED", "You already voted this episode.", "Ya votaste en este episodio.", st, players, phase, ep, total_rounds, timer_ms, timer_total_ms, seed),
        _ => after_vote(prompts, entries, Con{T.VoteItem{pid, ep, choice, 0}, votes}, kv, players, phase, ep, total_rounds, timer_ms, timer_total_ms, seed))))

def handle_bravo(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +ep: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_HousemateChaos{prompts, entries, votes, cursor, kv} : T.GameState}
  +choice = J.get_str(payload, "choice", "")
  +bslot = bravo_slot(ep)
  +is_duet = U32.is_eq(U.players_count(players), 2)
  +valid = Bool.or(player_exists(U.find_player(players, choice)), Bool.and(is_duet, is_npc_id(choice)))
  +is_self = String.eq(choice, pid)
  +already_b = U.has_voted_slot(votes, pid, bslot)
  U.if_lazy(T.GameStep, U.bool_not(valid),
    _ => U.err_step("BAD_CHOICE", "Invalid housemate.", "Compañero inválido.", st, players, phase, ep, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, is_self,
      _ => U.err_step("SELF_BRAVO", "Give your Bravo star to someone else!", "¡Dale tu estrella Bravo a alguien más!", st, players, phase, ep, total_rounds, timer_ms, timer_total_ms, seed),
      _ => U.if_lazy(T.GameStep, already_b,
        _ => U.err_step("ALREADY_BRAVOED", "You already gave your Bravo star this episode.", "Ya diste tu estrella Bravo en este episodio.", st, players, phase, ep, total_rounds, timer_ms, timer_total_ms, seed),
        _ => U.ok_step(T.GS_HousemateChaos{prompts, entries, Con{T.VoteItem{pid, bslot, choice, 0}, votes}, cursor, kv}, players, phase, ep, total_rounds, timer_ms, timer_total_ms, seed))))

def on_action_hc(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +ep: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +kind: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_HousemateChaos{prompts, entries, votes, cursor, kv} : T.GameState}
  U.if_lazy(T.GameStep, String.eq(kind, "skip_timer"),
    _ => advance_phase(prompts, entries, votes, kv, players, phase, ep, total_rounds, seed, lang),
    _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "submit"), String.eq(phase, "write")),
      _ => handle_submit(prompts, entries, votes, cursor, kv, players, phase, ep, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, payload),
      _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "vote"), String.eq(phase, "vote")),
        _ => handle_vote(prompts, entries, votes, cursor, kv, players, phase, ep, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
        _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "bravo"), String.eq(phase, "vote")),
          _ => handle_bravo(prompts, entries, votes, cursor, kv, players, phase, ep, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
          _ => U.err_step("WRONG_PHASE", "That action is not available right now.", "Esa acción no está disponible ahora.", st, players, phase, ep, total_rounds, timer_ms, timer_total_ms, seed)))))

def on_action(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, lang: T.Lang, pid: String, kind: String, payload: J.JVal) -> T.GameStep:
  match state:
    case T.GS_HousemateChaos{prompts, entries, votes, cursor, kv}:
      on_action_hc(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case other:
      U.noop_step(other, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)

# --- Tick ---
def on_tick_hc(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +ep: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +dt_ms: U32) -> T.GameStep:
  +is_over = String.eq(phase, "gameover")
  +new_t = U.u32_sub_sat(timer_ms, dt_ms)
  U.if_lazy(T.GameStep, is_over,
    _ => U.noop_step(T.GS_HousemateChaos{prompts, entries, votes, cursor, kv}, players, phase, ep, total_rounds, 0, 0, seed),
    _ => U.if_lazy(T.GameStep, U32.is_zero(new_t),
      _ => advance_phase(prompts, entries, votes, kv, players, phase, ep, total_rounds, seed, lang),
      _ => U.noop_step(T.GS_HousemateChaos{prompts, entries, votes, cursor, kv}, players, phase, ep, total_rounds, new_t, timer_total_ms, seed)))

def on_tick(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, lang: T.Lang, dt_ms: U32) -> T.GameStep:
  match state:
    case T.GS_HousemateChaos{prompts, entries, votes, cursor, kv}:
      on_tick_hc(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, dt_ms)
    case other:
      U.noop_step(other, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)

# --- View rendering (STRICT PRIVACY: NEVER emit other players' traits during write/vote!) ---
def render_vote_entries(es: List<&2, T.Entry>, +prompts: List<&2, T.PromptRef>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +lang: T.Lang) -> List<&2, String>:
  match es:
    case Nil{}: Nil{}
    case Con{T.EntryRec{_, +owner, _, txt, _, _, _}, t}:
      item = J.obj([
        J.field_str("player_id", owner),
        J.field_str("player_name", housemate_name(players, owner, lang)),
        J.field_str("text", txt),
        J.field_str("comeback", active_comeback_title(prompts, kv, owner, lang)),
        J.field_bool("is_npc", is_npc_id(owner))
      ])
      Con{item, render_vote_entries(t, prompts, kv, players, lang)}

def render_boom_entries(ps: List<&2, T.Player>, +votes: List<&2, T.VoteRec>, +ep: U32) -> List<&2, String>:
  match ps:
    case Nil{}: Nil{}
    case Con{T.PlayerRec{+pid, nm, _, _, _, _, _}, t}:
      item = J.obj([
        J.field_str("player_name", nm),
        J.field_u32("votes", U.count_votes_choice(votes, ep, pid, 0)),
        J.field_u32("bravos", U.count_votes_choice(votes, bravo_slot(ep), pid, 0))
      ])
      Con{item, render_boom_entries(t, votes, ep)}

def render_boom_entries_all(+players: List<&2, T.Player>, +votes: List<&2, T.VoteRec>, +ep: U32, +lang: T.Lang) -> List<&2, String>:
  +base = render_boom_entries(players, votes, ep)
  +is_duet = U32.is_eq(U.players_count(players), 2)
  +npc1 = J.obj([
    J.field_str("player_name", U.lang_text(lang, "Drama Bot", "Don Drama")),
    J.field_u32("votes", U.count_votes_choice(votes, ep, "__NPC1__", 0)),
    J.field_u32("bravos", U.count_votes_choice(votes, bravo_slot(ep), "__NPC1__", 0))
  ])
  +npc2 = J.obj([
    J.field_str("player_name", U.lang_text(lang, "Nosy Neighbor", "La Vecina Chismosa")),
    J.field_u32("votes", U.count_votes_choice(votes, ep, "__NPC2__", 0)),
    J.field_u32("bravos", U.count_votes_choice(votes, bravo_slot(ep), "__NPC2__", 0))
  ])
  U.if_lazy(List<&2, String>, is_duet,
    _ => list_concat(String, base, [npc1, npc2]),
    _ => base)

def render_revealed_traits(ps: List<&2, T.Player>, +prompts: List<&2, T.PromptRef>, +lang: T.Lang) -> List<&2, String>:
  match ps:
    case Nil{}: Nil{}
    case Con{T.PlayerRec{+pid, nm, _, _, _, _, _}, t}:
      item = J.obj([
        J.field_str("player_id", pid),
        J.field_str("player_name", nm),
        J.field_str("trait", U.prompt_text(trait_ref_for(prompts, pid), lang)),
        J.field_str("comeback", U.prompt_text(comeback_ref_for(prompts, pid), lang))
      ])
      Con{item, render_revealed_traits(t, prompts, lang)}

def render_write_view(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +ep: U32, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  +pr = U.prompt_text(episode_prompt(prompts, ep), lang)
  +tr = trait_ref_for(prompts, viewer_id)
  +cb = active_comeback_title(prompts, kv, viewer_id, lang)
  +is_duet = U32.is_eq(U.players_count(players), 2)
  U.if_lazy(String, is_tv,
    _ => J.obj([
      J.field_u32("episode", ep),
      J.field_str("prompt", pr),
      J.field_bool("is_duet", is_duet),
      J.field_u32("done_count", count_written(players, entries, ep, 0)),
      J.field_u32("total_count", U.players_count(players))
    ]),
    _ => J.obj([
      J.field_u32("episode", ep),
      J.field_str("prompt", pr),
      J.field_bool("is_duet", is_duet),
      J.field_str("my_trait", U.prompt_text(tr, lang)),
      J.field_str("my_trait_rule", U.prompt_sub(tr, lang)),
      J.field_str("my_comeback", cb)
    ]))

def render_vote_view(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +ep: U32, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  +pr = U.prompt_text(episode_prompt(prompts, ep), lang)
  +round_es = U.entries_for_slot(entries, ep)
  +my_tr = U.if_lazy(String, is_tv, _ => "", _ => U.prompt_text(trait_ref_for(prompts, viewer_id), lang))
  +can_v = U.if_lazy(Bool, is_tv, _ => False{}, _ => U.bool_not(U.has_voted_slot(votes, viewer_id, ep)))
  +b_used = U.if_lazy(Bool, is_tv, _ => False{}, _ => U.has_voted_slot(votes, viewer_id, bravo_slot(ep)))
  +b_ch = U.if_lazy(String, is_tv, _ => "", _ => bravo_choice_of(votes, viewer_id, bravo_slot(ep)))
  J.obj([
    J.field_u32("episode", ep),
    J.field_str("prompt", pr),
    J.field_bool("is_duet", U32.is_eq(U.players_count(players), 2)),
    J.field_str("my_trait", my_tr),
    J.field_bool("can_vote", can_v),
    J.field_bool("my_bravo_used", b_used),
    J.field_str("my_bravo_choice", b_ch),
    J.field("entries", J.arr(render_vote_entries(round_es, prompts, kv, players, lang)))
  ])

def render_boomerang_view(+prompts: List<&2, T.PromptRef>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +ep: U32, +total_rounds: U32, +lang: T.Lang) -> String:
  +elim = U.kv_get(kv, k_elim(ep), "")
  +bwin = U.kv_get(kv, k_bravo_win(ep), "")
  +was_tie = String.eq(U.kv_get(kv, "was_tie_" ++ U32.show(ep), "0"), "1")
  +elim_nm = U.if_lazy(String, String.is_empty(elim), _ => "—", _ => housemate_name(players, elim, lang))
  +elim_tr = U.if_lazy(String, String.is_empty(elim), _ => "", _ => U.prompt_text(trait_ref_for(prompts, elim), lang))
  +cb_title = U.if_lazy(String, String.is_empty(elim), _ => "", _ => U.prompt_text(comeback_ref_for(prompts, elim), lang))
  +bwin_nm = U.if_lazy(String, String.is_empty(bwin), _ => U.lang_text(lang, "Nobody", "Nadie"), _ => housemate_name(players, bwin, lang))
  +ally_nm = U.kv_get(kv, "alliance_names", "")
  +is_finale = U32.is_ge(ep, total_rounds)
  +rev_traits = U.if_lazy(List<&2, String>, is_finale, _ => render_revealed_traits(players, prompts, lang), _ => Nil{})
  J.obj([
    J.field_u32("episode", ep),
    J.field_bool("is_duet", U32.is_eq(U.players_count(players), 2)),
    J.field_bool("was_tie", was_tie),
    J.field_str("eliminated_id", elim),
    J.field_str("eliminated_name", elim_nm),
    J.field_str("eliminated_trait", elim_tr),
    J.field_str("comeback_title", cb_title),
    J.field_str("bravo_winner", bwin_nm),
    J.field_str("alliance_names", ally_nm),
    J.field("revealed_traits", J.arr(rev_traits)),
    J.field("entries", J.arr(render_boom_entries_all(players, votes, ep, lang)))
  ])

def render_view_hc(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +ep: U32, +total_rounds: U32, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  U.if_lazy(String, String.eq(phase, "write"),
    _ => render_write_view(prompts, entries, kv, players, ep, lang, is_tv, viewer_id),
    _ => U.if_lazy(String, String.eq(phase, "vote"),
      _ => render_vote_view(prompts, entries, votes, kv, players, ep, lang, is_tv, viewer_id),
      _ => U.if_lazy(String, String.eq(phase, "boomerang"),
        _ => render_boomerang_view(prompts, votes, kv, players, ep, total_rounds, lang),
        _ => U.render_scoreboard(players, U.pick_str(String.eq(phase, "gameover"), U.lang_text(lang, "Season Finale Standings", "Posiciones de Final de Temporada"), U.lang_text(lang, "Episode " ++ U32.show(ep) ++ " Standings", "Posiciones Episodio " ++ U32.show(ep))), U.lang_text(lang, "Housemate Chaos", "Housemate Chaos")))))

def render_view(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, lang: T.Lang, is_tv: Bool, viewer_id: String) -> String:
  match state:
    case T.GS_HousemateChaos{prompts, entries, votes, _, kv}:
      render_view_hc(prompts, entries, votes, kv, players, phase, round, total_rounds, lang, is_tv, viewer_id)
    case _:
      U.render_scoreboard(players, U.lang_text(lang, "Housemate Chaos", "Housemate Chaos"), "")

# --- Submission badge ---
def has_submitted_hc(+entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +phase: String, +pid: String) -> Bool:
  +ep = U.kv_get_u32(kv, "round", 1)
  U.if_lazy(Bool, String.eq(phase, "write"),
    _ => U.has_entry_owner_slot(entries, pid, ep),
    _ => U.if_lazy(Bool, String.eq(phase, "vote"),
      _ => U.has_voted_slot(votes, pid, ep),
      _ => False{}))

def has_submitted(state: T.GameState, phase: String, pid: String) -> Bool:
  match state:
    case T.GS_HousemateChaos{_, entries, votes, _, kv}:
      has_submitted_hc(entries, votes, kv, phase, pid)
    case _:
      False{}
