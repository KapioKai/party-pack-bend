# src/games/quip_clash.bend — Quip Clash (3-round head-to-head comedy battle + finale)
import Base
import ../types.bend as T
import ../json.bend as J
import ../util.bend as U

# --- Constants ---
def write_ms() -> U32: 60000
def vote_ms() -> U32: 20000
def reveal_ms() -> U32: 6000
def board_ms() -> U32: 6000

def round_mult(+round: U32) -> U32:
  U.u32_clamp(round, 1, 3)

def last_lash_medal_points(+rank: U32, +mult: U32) -> U32:
  U32.mul(U32.mul(rank, 100), mult)

def normalize_finale_mode(+fm: String) -> String:
  U.pick_str(String.eq(String.to_lower(String.trim(fm)), "last_lash"), "last_lash", "thriplash")

def round_tag(+round: U32) -> String:
  U.pick_str(U32.is_eq(round, 1), "r1", U.pick_str(U32.is_eq(round, 2), "r2", "r3"))

# --- PromptRef & Player field extractors (keeps match strictly on params) ---
def pref_idx(p: T.PromptRef) -> U32:
  match p:
    case T.PRef{idx, _, _, _, _, _, _, _, _, _}: idx

def pref_with_tag(p: T.PromptRef, new_tag: String) -> T.PromptRef:
  match p:
    case T.PRef{idx, pa, pb, en, es, se, ss, ee, es2, _}:
      T.PRef{idx, pa, pb, en, es, se, ss, ee, es2, new_tag}

def player_id_of(p: T.Player) -> String:
  match p:
    case T.PlayerRec{id, _, _, _, _, _, _}: id

def get_pid_at(players: List<&2, T.Player>, idx: U32) -> String:
  player_id_of(U.list_get_u32(T.Player, players, idx, U.empty_player()))

# --- String capping (keeps answers concise and safe) ---
def cap_str_step(c: Char, rest: Unit -> String, zero: Bool) -> String:
  match zero:
    case True{}: SNil{}
    case False{}: SCon{c, rest(Unit{})}

def cap_str(s: String, +rem: U32) -> String:
  match s:
    case SNil{}: SNil{}
    case SCon{c, t}:
      cap_str_step(c, _ => cap_str(t, U32.sub(rem, 1)), U32.is_zero(rem))

# --- Fallback prompts if deck is empty ---
def fallback_normal(+idx: U32) -> T.PromptItem:
  +m = U32.mod(idx, 3)
  U.pick_a(T.PromptItem, U32.is_eq(m, 0),
    T.PItem{"fb_1", "The worst name for a family dentist office", "El peor nombre para un consultorio dental familiar", "", "", "", "", "normal"},
    U.pick_a(T.PromptItem, U32.is_eq(m, 1),
      T.PItem{"fb_2", "A rejected flavor of potato chips", "Un sabor rechazado de papitas", "", "", "", "", "normal"},
      T.PItem{"fb_3", "Something you should never hear your GPS say", "Algo que jamás deberías escuchar decir a tu GPS", "", "", "", "", "normal"}))

def fallback_finale() -> T.PromptItem:
  T.PItem{"fb_f", "FINALE: Three things banned from the moon base", "FINAL: Tres cosas prohibidas en la base lunar", "", "", "", "", "finale"}

def pick_from_deck(+deck: List<&2, T.PromptItem>, +idx: U32, +fb: T.PromptItem) -> T.PromptItem:
  +n = U.list_len_u32(T.PromptItem, deck)
  U.if_lazy(T.PromptItem, U32.is_zero(n), _ => fb, _ => U.list_get_u32(T.PromptItem, deck, U32.mod(idx, n), fb))

def ensure_nonempty(+primary: List<&2, T.PromptItem>, fallback: List<&2, T.PromptItem>) -> List<&2, T.PromptItem>:
  +len = U.list_len_u32(T.PromptItem, primary)
  U.pick_a(List<&2, T.PromptItem>, U32.is_gt(len, 0), primary, fallback)

# --- Build assigned matchups for R1, R2, R3 ---
def build_round_pairs_fb(fuel: Nat, +players: List<&2, T.Player>, +n: U32, +base_p: U32, +k: U32, +offset: U32, +base_slot: U32, +tag: String, +deck: List<&2, T.PromptItem>, +deck_off: U32, +is_fin: Bool) -> List<&2, T.PromptRef>:
  match fuel:
    case 0n: Nil{}
    case 1n+f:
      +i = U32.mod(U32.add(base_p, k), n)
      +p1 = get_pid_at(players, i)
      +j = U32.mod(U32.add(i, offset), n)
      +p2 = get_pid_at(players, j)
      +fb = U.if_lazy(T.PromptItem, is_fin, _ => fallback_finale(), _ => fallback_normal(k))
      +item = pick_from_deck(deck, U32.add(deck_off, k), fb)
      +pref = U.prompt_item_to_ref(item, U32.add(base_slot, k), p1, p2)
      Con{pref_with_tag(pref, tag), build_round_pairs_fb(f, players, n, base_p, U32.add(k, 1), offset, base_slot, tag, deck, deck_off, is_fin)}

def build_round_pairs(fuel: Nat, players: List<&2, T.Player>, n: U32, base_p: U32, k: U32, offset: U32, base_slot: U32, tag: String, deck: List<&2, T.PromptItem>, deck_off: U32) -> List<&2, T.PromptRef>:
  build_round_pairs_fb(fuel, players, n, base_p, k, offset, base_slot, tag, deck, deck_off, False{})

def list_concat(-A: Data, a: List<&2, A>, +b: List<&2, A>) -> List<&2, A>:
  match a:
    case Nil{}: b
    case Con{h, t}: Con{h, list_concat(A, t, b)}

def build_r3_prompts(+players: List<&2, T.Player>, +n: U32, +pair_cnt: U32, +fin_deck: List<&2, T.PromptItem>, +fmode: String) -> List<&2, T.PromptRef>:
  +fitem = pick_from_deck(fin_deck, 0, fallback_finale())
  +fpref = U.prompt_item_to_ref(fitem, 200, "__ALL__", "__ALL__")
  +single_all = {Con{pref_with_tag(fpref, "r3"), Nil{}} : List<&2, T.PromptRef>}
  +off3 = U.pick_u32(U32.is_ge(n, 4), 3, U.pick_u32(U32.is_ge(n, 2), 1, 0))
  +use_single = Bool.or(String.eq(fmode, "last_lash"), U32.is_le(n, 1))
  U.if_lazy(List<&2, T.PromptRef>, use_single,
    _ => single_all,
    _ => build_round_pairs_fb(U32.to_nat(pair_cnt), players, n, 0, 0, off3, 200, "r3", fin_deck, 0, True{}))

def init_finish(+players: List<&2, T.Player>, +norm_deck: List<&2, T.PromptItem>, +fmode: String, fin_res: U32 & List<&2, T.PromptItem>) -> T.GameInit:
  (s2, fin_deck) = fin_res
  +n = U.players_count(players)
  +pair_cnt = U.u32_min(n, 8)
  +off2 = U.pick_u32(U32.is_ge(n, 3), 2, 1)
  +off1 = U.pick_u32(U32.is_ge(n, 2), 1, 0)
  +base_p1 = {0 : U32}
  +base_p2 = U.pick_u32(U32.is_gt(n, 8), U32.mod(8, n), 0)
  r1 = build_round_pairs(U32.to_nat(pair_cnt), players, n, base_p1, 0, off1, 0, "r1", norm_deck, 0)
  r2 = build_round_pairs(U32.to_nat(pair_cnt), players, n, base_p2, 0, off2, 100, "r2", norm_deck, pair_cnt)
  r3 = build_r3_prompts(players, n, pair_cnt, fin_deck, fmode)
  +all_prefs = list_concat(T.PromptRef, r1, list_concat(T.PromptRef, r2, r3))
  +kv0 = U.kv_set(U.kv_set_u32(Nil{}, "round", 1), "finale_mode", fmode)
  T.GInit{T.GS_QuipClash{all_prefs, Nil{}, Nil{}, 0, kv0}, "write", 1, 3, write_ms(), write_ms(), s2}

def init_with_shuffled(players: List<&2, T.Player>, norm_res: U32 & List<&2, T.PromptItem>, all_prompts: List<&2, T.PromptItem>, fmode: String) -> T.GameInit:
  (s1, +norm_deck) = norm_res
  +fin_raw = U.filter_prompts_tag(all_prompts, "finale")
  +fin_src = ensure_nonempty(fin_raw, norm_deck)
  init_finish(players, norm_deck, fmode, U.shuffle_prompts(fin_src, s1))

def init_cfg(players: List<&2, T.Player>, +prompts: List<&2, T.PromptItem>, seed: U32, finale_mode: String) -> T.GameInit:
  +fmode = normalize_finale_mode(finale_mode)
  +raw_norm = U.filter_prompts_tag(prompts, "normal")
  +norm_src = ensure_nonempty(raw_norm, prompts)
  init_with_shuffled(players, U.shuffle_prompts(norm_src, seed), prompts, fmode)

def init(players: List<&2, T.Player>, +prompts: List<&2, T.PromptItem>, seed: U32) -> T.GameInit:
  init_cfg(players, prompts, seed, "thriplash")

# --- Round prompt filtering & assignment helpers ---
def prompts_for_round_if(p: T.PromptRef, rest: List<&2, T.PromptRef>, eq: Bool) -> List<&2, T.PromptRef>:
  match eq:
    case True{}: Con{p, rest}
    case False{}: rest

def prompts_for_round(prompts: List<&2, T.PromptRef>, +rtag: String) -> List<&2, T.PromptRef>:
  match prompts:
    case Nil{}: Nil{}
    case Con{T.PRef{idx, p1, p2, en, es, se, ss, ee, es2, +tag}, t}:
      prompts_for_round_if(T.PRef{idx, p1, p2, en, es, se, ss, ee, es2, tag}, prompts_for_round(t, rtag), String.eq(tag, rtag))

def is_assigned(p: T.PromptRef, +pid: String) -> Bool:
  match p:
    case T.PRef{_, +p1, p2, _, _, _, _, _, _, _}:
      Bool.or(String.eq(p1, "__ALL__"), Bool.or(String.eq(p1, pid), String.eq(p2, pid)))

def prompts_for_player_if(p: T.PromptRef, rest: List<&2, T.PromptRef>, hit: Bool) -> List<&2, T.PromptRef>:
  match hit:
    case True{}: Con{p, rest}
    case False{}: rest

def prompts_for_player(rprompts: List<&2, T.PromptRef>, +pid: String) -> List<&2, T.PromptRef>:
  match rprompts:
    case Nil{}: Nil{}
    case Con{+p, t}:
      prompts_for_player_if(p, prompts_for_player(t, pid), is_assigned(p, pid))

def expected_for_prompt(p: T.PromptRef, +player_cnt: U32) -> U32:
  match p:
    case T.PRef{_, +p1, p2, _, _, _, _, _, _, _}:
      U.pick_u32(String.eq(p1, "__ALL__"), player_cnt, U.pick_u32(String.eq(p1, p2), 1, 2))

def total_expected_round(rprompts: List<&2, T.PromptRef>, +player_cnt: U32, +acc: U32) -> U32:
  match rprompts:
    case Nil{}: acc
    case Con{p, t}:
      total_expected_round(t, player_cnt, U32.add(acc, expected_for_prompt(p, player_cnt)))

def total_submitted_round(rprompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +acc: U32) -> U32:
  match rprompts:
    case Nil{}: acc
    case Con{T.PRef{idx, _, _, _, _, _, _, _, _, _}, t}:
      total_submitted_round(t, entries, U32.add(acc, U.count_entries_slot(entries, idx, 0)))

def player_all_submitted(p_prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +pid: String) -> Bool:
  match p_prompts:
    case Nil{}: True{}
    case Con{T.PRef{idx, _, _, _, _, _, _, _, _, _}, t}:
      U.if_lazy(Bool, U.has_entry_owner_slot(entries, pid, idx), _ => player_all_submitted(t, entries, pid), _ => False{})

# --- Cursor & voting eligibility helpers ---
def find_next_nonempty_cursor(rprompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +min_cursor: U32, +cur: U32) -> Maybe<&2, U32>:
  match rprompts:
    case Nil{}: None{}
    case Con{T.PRef{idx, _, _, _, _, _, _, _, _, _}, t}:
      +ok_cur = U32.is_ge(cur, min_cursor)
      +has_e = U32.is_gt(U.count_entries_slot(entries, idx, 0), 0)
      +hit = Bool.and(ok_cur, has_e)
      U.if_lazy(Maybe<&2, U32>, hit, _ => Some{cur}, _ => find_next_nonempty_cursor(t, entries, min_cursor, U32.add(cur, 1)))

def count_non_authors(players: List<&2, T.Player>, +p1: String, +p2: String, +acc: U32) -> U32:
  match players:
    case Nil{}: acc
    case Con{T.PlayerRec{+id, _, _, _, _, _, _}, t}:
      is_auth = Bool.or(String.eq(id, p1), String.eq(id, p2))
      count_non_authors(t, p1, p2, U.pick_u32(is_auth, acc, U32.add(acc, 1)))

def has_non_self_entry(entries: List<&2, T.Entry>, +pid: String) -> Bool:
  match entries:
    case Nil{}: False{}
    case Con{T.EntryRec{_, ow, _, _, _, _, _}, t}:
      U.bool_or_lazy(U.bool_not(String.eq(ow, pid)), _ => has_non_self_entry(t, pid))

def is_voter_eligible_p(p: T.PromptRef, +players: List<&2, T.Player>, +can_pick: Bool, +pid: String) -> Bool:
  match p:
    case T.PRef{_, +p1, +p2, _, _, _, _, _, _, _}:
      +is_shared = String.eq(p1, "__ALL__")
      +non_auth_cnt = count_non_authors(players, p1, p2, 0)
      +is_auth = Bool.or(String.eq(pid, p1), String.eq(pid, p2))
      +role_ok = Bool.or(is_shared, Bool.or(U32.is_zero(non_auth_cnt), U.bool_not(is_auth)))
      Bool.and(role_ok, can_pick)

def is_voter_eligible(+players: List<&2, T.Player>, +p: T.PromptRef, +slot_entries: List<&2, T.Entry>, +pid: String) -> Bool:
  +can_pick = has_non_self_entry(slot_entries, pid)
  is_voter_eligible_p(p, players, can_pick, pid)

def count_eligible_voters(ps: List<&2, T.Player>, +all_players: List<&2, T.Player>, +p: T.PromptRef, +slot_entries: List<&2, T.Entry>, +acc: U32) -> U32:
  match ps:
    case Nil{}: acc
    case Con{T.PlayerRec{id, _, _, _, _, _, _}, t}:
      ok = is_voter_eligible(all_players, p, slot_entries, id)
      count_eligible_voters(t, all_players, p, slot_entries, U.pick_u32(ok, U32.add(acc, 1), acc))

def is_sweep_entry(+vc: U32, +total_votes: U32) -> Bool:
  Bool.and(U32.is_ge(total_votes, 2), U32.is_eq(vc, total_votes))

def entry_points(+vc: U32, +total_votes: U32, +mult: U32) -> U32:
  base = U32.mul(vc, U32.mul(500, mult))
  bonus = U.pick_u32(is_sweep_entry(vc, total_votes), U32.mul(500, mult), 0)
  U32.add(base, bonus)

def count_rank_votes(votes: List<&2, T.VoteRec>, +slot: U32, +eid: String, +target_rank: U32, +acc: U32) -> U32:
  match votes:
    case Nil{}: acc
    case Con{T.VoteItem{_, s, ch, rk}, t}:
      hit = Bool.and(U32.is_eq(s, slot), Bool.and(String.eq(ch, eid), U32.is_eq(rk, target_rank)))
      count_rank_votes(t, slot, eid, target_rank, U.pick_u32(hit, U32.add(acc, 1), acc))

def sum_medal_points(votes: List<&2, T.VoteRec>, +slot: U32, +eid: String, +mult: U32, +acc: U32) -> U32:
  match votes:
    case Nil{}: acc
    case Con{T.VoteItem{_, s, ch, +rk}, t}:
      hit = Bool.and(U32.is_eq(s, slot), String.eq(ch, eid))
      add_pts = U.pick_u32(hit, last_lash_medal_points(rk, mult), 0)
      sum_medal_points(t, slot, eid, mult, U32.add(acc, add_pts))

def non_bot_entry_if(keep: Bool, e: T.Entry, rest: List<&2, T.Entry>) -> List<&2, T.Entry>:
  match keep:
    case True{}: Con{e, rest}
    case False{}: rest

def non_bot_entries(es: List<&2, T.Entry>) -> List<&2, T.Entry>:
  match es:
    case Nil{}: Nil{}
    case Con{T.EntryRec{id, +ow, s, t1, t2, n, fl}, t}:
      non_bot_entry_if(U.bool_not(String.eq(ow, "__BOT__")), T.EntryRec{id, ow, s, t1, t2, n, fl}, non_bot_entries(t))

def is_jinx_pair(es: List<&2, T.Entry>) -> Bool:
  match es:
    case Con{T.EntryRec{_, _, _, t1, _, _, _}, Con{T.EntryRec{_, _, _, t2, _, _, _}, Nil{}}}:
      U.text_eq_norm(t1, t2)
    case _:
      False{}

def is_jinx_duel(slot_entries: List<&2, T.Entry>) -> Bool:
  is_jinx_pair(non_bot_entries(slot_entries))

def duel_winner_pair_go(es: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +slot: U32) -> String:
  match es:
    case Con{T.EntryRec{id1, ow1, _, _, _, _, _}, Con{T.EntryRec{id2, ow2, _, _, _, _, _}, Nil{}}}:
      +v1 = U.count_votes_choice(votes, slot, id1, 0)
      +v2 = U.count_votes_choice(votes, slot, id2, 0)
      U.pick_str(U32.is_gt(v1, v2), ow1, U.pick_str(U32.is_gt(v2, v1), ow2, ""))
    case _:
      ""

def duel_winner_pair(slot_entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +slot: U32) -> String:
  duel_winner_pair_go(non_bot_entries(slot_entries), votes, slot)

def max_player_score(ps: List<&2, T.Player>, +acc: U32) -> U32:
  match ps:
    case Nil{}: acc
    case Con{T.PlayerRec{_, _, _, _, _, sc, _}, t}:
      max_player_score(t, U.u32_max(acc, sc))

def player_score_val(m: Maybe<&2, T.Player>) -> U32:
  match m:
    case None{}: 0
    case Some{T.PlayerRec{_, _, _, _, _, sc, _}}: sc

def player_score_of(ps: List<&2, T.Player>, pid: String) -> U32:
  player_score_val(U.find_player(ps, pid))

def calc_entry_points(+eid: String, +is_safety: Bool, +votes: List<&2, T.VoteRec>, +slot: U32, +total_votes: U32, +mult: U32, +is_ll: Bool) -> U32:
  +raw = U.if_lazy(U32, is_ll,
    _ => sum_medal_points(votes, slot, eid, mult, 0),
    _ => entry_points(U.count_votes_choice(votes, slot, eid, 0), total_votes, mult))
  U.pick_u32(is_safety, U32.div(raw, 2), raw)

def apply_slot_scores(slot_entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +slot: U32, +total_votes: U32, +mult: U32, +is_ll: Bool, players: List<&2, T.Player>) -> List<&2, T.Player>:
  match slot_entries:
    case Nil{}: players
    case Con{T.EntryRec{id, owner, _, _, _, _, is_safety}, t}:
      +pts = calc_entry_points(id, is_safety, votes, slot, total_votes, mult, is_ll)
      apply_slot_scores(t, votes, slot, total_votes, mult, is_ll, U.add_score(players, owner, pts))

def is_last_lash_kv(+kv: List<&2, T.KV>, +round: U32) -> Bool:
  +fm = normalize_finale_mode(U.kv_get(kv, "finale_mode", "thriplash"))
  Bool.and(String.eq(fm, "last_lash"), U32.is_eq(round, 3))

def count_unique_voters_slot(ps: List<&2, T.Player>, +votes: List<&2, T.VoteRec>, +slot: U32, +acc: U32) -> U32:
  match ps:
    case Nil{}: acc
    case Con{T.PlayerRec{pid, _, _, _, _, _, _}, t}:
      count_unique_voters_slot(t, votes, slot, U.pick_u32(U.has_voted_slot(votes, pid, slot), U32.add(acc, 1), acc))

def join_extra_fields(+t2: String, +t3: String) -> String:
  +e2 = String.is_empty(t2)
  +e3 = String.is_empty(t3)
  U.if_lazy(String, e2,
    _ => U.pick_str(e3, "", t3),
    _ => U.pick_str(e3, t2, t2 ++ " / " ++ t3))

def safety_line_go(+m: U32, lang: T.Lang) -> String:
  match lang:
    case T.LangEN{}:
      U.pick_str(U32.is_eq(m, 0), "A suspiciously confident raccoon",
        U.pick_str(U32.is_eq(m, 1), "Three pigeons in a trench coat",
          U.pick_str(U32.is_eq(m, 2), "Grandma's haunted air fryer",
            U.pick_str(U32.is_eq(m, 3), "Taxes paid exclusively in glitter", "A lukewarm burrito of destiny"))))
    case T.LangES{}:
      U.pick_str(U32.is_eq(m, 0), "Un mapache sospechosamente seguro",
        U.pick_str(U32.is_eq(m, 1), "Tres palomas en una gabardina",
          U.pick_str(U32.is_eq(m, 2), "La freidora embrujada de la abuela",
            U.pick_str(U32.is_eq(m, 3), "Impuestos pagados en brillantina", "Un burrito tibio del destino"))))

def safety_line(+idx: U32, lang: T.Lang) -> String:
  safety_line_go(U32.mod(idx, 5), lang)

def bot_line_go(+m: U32, lang: T.Lang) -> String:
  match lang:
    case T.LangEN{}:
      U.pick_str(U32.is_eq(m, 0), "Wi-Fi that only works when you crouch",
        U.pick_str(U32.is_eq(m, 1), "Socks soaked in iced horchata",
          U.pick_str(U32.is_eq(m, 2), "A motivational poster taped to a toaster",
            U.pick_str(U32.is_eq(m, 3), "Karaoke sung strictly in whispers",
              U.pick_str(U32.is_eq(m, 4), "An unlicensed parrot financial advisor",
                U.pick_str(U32.is_eq(m, 5), "A dentist who only accepts high-fives",
                  U.pick_str(U32.is_eq(m, 6), "Tax forms printed on tortilla chips",
                    U.pick_str(U32.is_eq(m, 7), "A roomba running for city council",
                      U.pick_str(U32.is_eq(m, 8), "Smooth jazz played on squeaky chairs",
                        U.pick_str(U32.is_eq(m, 9), "A trampoline park for tired accountants",
                          U.pick_str(U32.is_eq(m, 10), "Soup served in an old bicycle helmet",
                            "A haunted microwave that judges your leftovers")))))))))))
    case T.LangES{}:
      U.pick_str(U32.is_eq(m, 0), "Un Wi-Fi que solo sirve agachado",
        U.pick_str(U32.is_eq(m, 1), "Calcetines remojados en horchata fría",
          U.pick_str(U32.is_eq(m, 2), "Un póster motivacional en un tostador",
            U.pick_str(U32.is_eq(m, 3), "Karaoke cantado puro en susurros",
              U.pick_str(U32.is_eq(m, 4), "Un loro sin licencia dando finanzas",
                U.pick_str(U32.is_eq(m, 5), "Un dentista que solo cobra con choques de mano",
                  U.pick_str(U32.is_eq(m, 6), "Declaraciones impresas en totopos",
                    U.pick_str(U32.is_eq(m, 7), "Una aspiradora lanzándose a diputada",
                      U.pick_str(U32.is_eq(m, 8), "Jazz suave tocado en sillas que rechinan",
                        U.pick_str(U32.is_eq(m, 9), "Brincolines para contadores desvelados",
                          U.pick_str(U32.is_eq(m, 10), "Sopa servida en un casco de bici",
                            "Un microondas embrujado que juzga tus sobras")))))))))))

def bot_line(+idx: U32, lang: T.Lang) -> String:
  bot_line_go(U32.mod(idx, 12), lang)

def maybe_inject_bot(+entries: List<&2, T.Entry>, +players: List<&2, T.Player>, +slot: U32, +round: U32, +seed: U32, +lang: T.Lang) -> List<&2, T.Entry>:
  +is_duet = U32.is_eq(U.players_count(players), 2)
  +cnt = U.count_entries_slot(entries, slot, 0)
  +has_bot = U.has_entry_owner_slot(entries, "__BOT__", slot)
  +need = Bool.and(is_duet, Bool.and(U32.is_le(cnt, 2), U.bool_not(has_bot)))
  +bseed = U32.add(slot, seed)
  +b1 = bot_line(bseed, lang)
  +b2 = bot_line(U32.add(bseed, 1), lang)
  +b3 = bot_line(U32.add(bseed, 2), lang)
  +bx = U.if_lazy(String, U32.is_eq(round, 3), _ => join_extra_fields(b2, b3), _ => "")
  +be = {T.EntryRec{"bot_" ++ U32.show(slot), "__BOT__", slot, b1, bx, round, False{}} : T.Entry}
  U.if_lazy(List<&2, T.Entry>, need, _ => Con{be, entries}, _ => entries)

def qc_owner_label(+players: List<&2, T.Player>, +owner: String, +lang: T.Lang) -> String:
  U.if_lazy(String, String.eq(owner, "__BOT__"),
    _ => U.lang_text(lang, "House Bot", "Bot de Casa"),
    _ => U.player_name(players, owner))

# --- Phase transitions ---
def current_prompt(+prompts: List<&2, T.PromptRef>, +round: U32, +cursor: U32) -> T.PromptRef:
  +rprompts = prompts_for_round(prompts, round_tag(round))
  U.list_get_u32(T.PromptRef, rprompts, cursor, T.PRef{0, "", "", "", "", "", "", "", "", ""})

def enter_vote_from_opt(next_c: Maybe<&2, U32>, +prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  match next_c:
    case None{}:
      U.ok_step(T.GS_QuipClash{prompts, entries, votes, 0, U.kv_set_u32(kv, "round", round)}, players, "scoreboard", round, total_rounds, board_ms(), board_ms(), seed)
    case Some{+nc}:
      +slot = pref_idx(current_prompt(prompts, round, nc))
      +es2 = maybe_inject_bot(entries, players, slot, round, seed, lang)
      +kv1 = U.kv_set_u32(U.kv_set_u32(kv, "round", round), "slot", slot)
      +kv2 = U.kv_set(U.kv_set(kv1, "upset_bonus", "0"), "upset_winner_id", "")
      U.ok_step(T.GS_QuipClash{prompts, es2, votes, nc, kv2}, players, "vote", round, total_rounds, vote_ms(), vote_ms(), seed)

def enter_vote_or_board(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32, +lang: T.Lang, +start_cur: U32) -> T.GameStep:
  +rprompts = prompts_for_round(prompts, round_tag(round))
  +next_c = find_next_nonempty_cursor(rprompts, entries, start_cur, 0)
  enter_vote_from_opt(next_c, prompts, entries, votes, kv, players, round, total_rounds, seed, lang)

def enter_reveal(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  +slot = pref_idx(current_prompt(prompts, round, cursor))
  +slot_entries = U.entries_for_slot(entries, slot)
  +total_votes = U.count_votes_slot(votes, slot, 0)
  +is_ll = is_last_lash_kv(kv, round)
  +is_jinx = Bool.and(U.bool_not(is_ll), is_jinx_duel(slot_entries))
  +pre_max_sc = max_player_score(players, 0)
  +scored_ps = U.if_lazy(List<&2, T.Player>, is_jinx,
    _ => players,
    _ => apply_slot_scores(slot_entries, votes, slot, total_votes, round_mult(round), is_ll, players))
  +check_upset = Bool.and(U.bool_not(is_ll), U.bool_not(is_jinx))
  +winner_id = U.if_lazy(String, check_upset, _ => duel_winner_pair(slot_entries, votes, slot), _ => "")
  +has_winner = Bool.and(U.bool_not(String.is_empty(winner_id)), U.bool_not(String.eq(winner_id, "__BOT__")))
  +win_pre_sc = U.if_lazy(U32, has_winner, _ => player_score_of(players, winner_id), _ => 0)
  +is_upset = Bool.and(has_winner, Bool.and(U32.is_gt(pre_max_sc, 0), U32.is_lt(win_pre_sc, pre_max_sc)))
  +new_players = U.if_lazy(List<&2, T.Player>, is_upset, _ => U.add_score(scored_ps, winner_id, 250), _ => scored_ps)
  +kv1 = U.kv_set_u32(U.kv_set_u32(kv, "round", round), "slot", slot)
  +kv2 = U.kv_set(U.kv_set(kv1, "upset_bonus", U.pick_str(is_upset, "1", "0")), "upset_winner_id", U.pick_str(is_upset, winner_id, ""))
  U.ok_step(T.GS_QuipClash{prompts, entries, votes, cursor, kv2}, new_players, "reveal", round, total_rounds, reveal_ms(), reveal_ms(), seed)

def advance_from_board(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  +next_r = U32.add(round, 1)
  U.if_lazy(T.GameStep, U32.is_lt(round, total_rounds),
    _ => U.ok_step(T.GS_QuipClash{prompts, entries, votes, 0, U.kv_set_u32(kv, "round", next_r)}, players, "write", next_r, total_rounds, write_ms(), write_ms(), seed),
    _ => U.ok_step(T.GS_QuipClash{prompts, entries, votes, 0, kv}, players, "gameover", round, total_rounds, 0, 0, seed))

def advance_phase(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  U.if_lazy(T.GameStep, String.eq(phase, "write"),
    _ => enter_vote_or_board(prompts, entries, votes, kv, players, round, total_rounds, seed, lang, 0),
    _ => U.if_lazy(T.GameStep, String.eq(phase, "vote"),
      _ => enter_reveal(prompts, entries, votes, cursor, kv, players, round, total_rounds, seed),
      _ => U.if_lazy(T.GameStep, String.eq(phase, "reveal"),
        _ => enter_vote_or_board(prompts, entries, votes, kv, players, round, total_rounds, seed, lang, U32.add(cursor, 1)),
        _ => U.if_lazy(T.GameStep, String.eq(phase, "scoreboard"),
          _ => advance_from_board(prompts, entries, votes, kv, players, round, total_rounds, seed),
          _ => U.noop_step(T.GS_QuipClash{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, 0, 0, seed)))))

# --- Action handlers ---
def after_submit(+prompts: List<&2, T.PromptRef>, +new_entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  +rprompts = prompts_for_round(prompts, round_tag(round))
  +expected = total_expected_round(rprompts, U.players_count(players), 0)
  +got = total_submitted_round(rprompts, new_entries, 0)
  +kv2 = U.kv_set_u32(kv, "round", round)
  U.if_lazy(T.GameStep, Bool.and(U32.is_gt(expected, 0), U32.is_ge(got, expected)),
    _ => enter_vote_or_board(prompts, new_entries, votes, kv2, players, round, total_rounds, seed, lang, 0),
    _ => U.ok_step(T.GS_QuipClash{prompts, new_entries, votes, cursor, kv2}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed))

def handle_submit_check(mp: Maybe<&2, T.PromptRef>, +prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +slot: U32, +txt1: String, +txt2: String, +is_safety: Bool) -> T.GameStep:
  match mp:
    case None{}:
      U.err_step("BAD_SLOT", "That prompt is not in this round.", "Esa pregunta no es de esta ronda.", T.GS_QuipClash{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)
    case Some{p}:
      +st = {T.GS_QuipClash{prompts, entries, votes, cursor, kv} : T.GameState}
      +assigned = is_assigned(p, pid)
      U.if_lazy(T.GameStep, U.bool_not(assigned),
        _ => U.err_step("NOT_ASSIGNED", "That prompt is not assigned to you.", "Esa pregunta no te fue asignada.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
        _ => U.if_lazy(T.GameStep, String.is_empty(txt1),
          _ => U.err_step("EMPTY_ANSWER", "Write something funny first!", "¡Escribe algo gracioso primero!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
          _ => after_submit(prompts, U.replace_entry_by_owner_slot(entries, pid, slot, T.EntryRec{"e" ++ U32.show(slot) ++ "_" ++ pid, pid, slot, txt1, txt2, round, is_safety}), votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang)))

def handle_submit(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +payload: J.JVal) -> T.GameStep:
  +slot = J.get_u32(payload, "slot", 999)
  +t1 = cap_str(String.trim(J.get_str(payload, "text", "")), 160)
  +t2 = cap_str(String.trim(J.get_str(payload, "text2", "")), 120)
  +t3 = cap_str(String.trim(J.get_str(payload, "text3", "")), 120)
  +joined_extra = join_extra_fields(t2, t3)
  +rprompts = prompts_for_round(prompts, round_tag(round))
  +mp = U.find_prompt_idx(rprompts, slot)
  handle_submit_check(mp, prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, slot, t1, joined_extra, False{})

def handle_safety_quip(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +payload: J.JVal) -> T.GameStep:
  +slot = J.get_u32(payload, "slot", 999)
  +base_i = U32.add(slot, seed)
  +t1 = safety_line(base_i, lang)
  +t2 = safety_line(U32.add(base_i, 1), lang)
  +t3 = safety_line(U32.add(base_i, 2), lang)
  +joined_extra = U.if_lazy(String, U32.is_eq(round, 3), _ => join_extra_fields(t2, t3), _ => "")
  +rprompts = prompts_for_round(prompts, round_tag(round))
  +mp = U.find_prompt_idx(rprompts, slot)
  handle_submit_check(mp, prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, slot, t1, joined_extra, True{})

def after_vote(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +new_votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +p: T.PromptRef, +slot: U32, +slot_entries: List<&2, T.Entry>) -> T.GameStep:
  +elig = count_eligible_voters(players, players, p, slot_entries, 0)
  +got = count_unique_voters_slot(players, new_votes, slot, 0)
  U.if_lazy(T.GameStep, Bool.and(U32.is_gt(elig, 0), U32.is_ge(got, elig)),
    _ => enter_reveal(prompts, entries, new_votes, cursor, kv, players, round, total_rounds, seed),
    _ => U.ok_step(T.GS_QuipClash{prompts, entries, new_votes, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed))

def entry_valid_non_self(me: Maybe<&2, T.Entry>, +pid: String) -> U32:
  # 0 = ok, 1 = missing, 2 = self
  match me:
    case None{}: 1
    case Some{T.EntryRec{_, owner, _, _, _, _, _}}:
      U.pick_u32(String.eq(owner, pid), 2, 0)

def check_opt_medal(slot_entries: List<&2, T.Entry>, +pid: String, +eid: String) -> U32:
  U.if_lazy(U32, String.is_empty(eid),
    _ => 0,
    _ => entry_valid_non_self(U.find_entry_by_id(slot_entries, eid), pid))

def append_vote_if_nonempty(+pid: String, +slot: U32, +eid: String, +rank: U32, +votes: List<&2, T.VoteRec>) -> List<&2, T.VoteRec>:
  U.if_lazy(List<&2, T.VoteRec>, String.is_empty(eid),
    _ => votes,
    _ => Con{T.VoteItem{pid, slot, eid, rank}, votes})

def handle_ranked_vote(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +p: T.PromptRef, +slot: U32, +slot_entries: List<&2, T.Entry>, +gold: String, +silver: String, +bronze: String) -> T.GameStep:
  +st = {T.GS_QuipClash{prompts, entries, votes, cursor, kv} : T.GameState}
  +already = U.has_voted_slot(votes, pid, slot)
  +elig = is_voter_eligible(players, p, slot_entries, pid)
  +cg = entry_valid_non_self(U.find_entry_by_id(slot_entries, gold), pid)
  +cs = check_opt_medal(slot_entries, pid, silver)
  +cb = check_opt_medal(slot_entries, pid, bronze)
  +dup_gs = Bool.and(U.bool_not(String.is_empty(silver)), String.eq(gold, silver))
  +dup_gb = Bool.and(U.bool_not(String.is_empty(bronze)), String.eq(gold, bronze))
  +dup_sb = Bool.and(U.bool_not(String.is_empty(bronze)), String.eq(silver, bronze))
  +has_dup = Bool.or(dup_gs, Bool.or(dup_gb, dup_sb))
  +any_self = Bool.or(U32.is_eq(cg, 2), Bool.or(U32.is_eq(cs, 2), U32.is_eq(cb, 2)))
  +any_bad = Bool.or(U32.is_eq(cg, 1), Bool.or(U32.is_eq(cs, 1), U32.is_eq(cb, 1)))
  +v1 = append_vote_if_nonempty(pid, slot, bronze, 1, votes)
  +v2 = append_vote_if_nonempty(pid, slot, silver, 2, v1)
  +v3 = append_vote_if_nonempty(pid, slot, gold, 3, v2)
  U.if_lazy(T.GameStep, already,
    _ => U.err_step("ALREADY_VOTED", "You already voted on this matchup.", "Ya votaste en este duelo.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, U.bool_not(elig),
      _ => U.err_step("AUTHOR_CANNOT_VOTE", "You wrote one of these answers—sit back and watch!", "Escribiste una de estas respuestas; ¡solo disfruta!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => U.if_lazy(T.GameStep, any_self,
        _ => U.err_step("SELF_VOTE", "Nice try! You cannot vote for your own answer.", "¡Buen intento! No puedes votar por tu propia respuesta.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
        _ => U.if_lazy(T.GameStep, any_bad,
          _ => U.err_step("BAD_CHOICE", "Invalid medal vote choice.", "Opción de voto inválida.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
          _ => U.if_lazy(T.GameStep, has_dup,
            _ => U.err_step("DUP_CHOICE", "Pick different answers for Gold, Silver, and Bronze.", "Elige respuestas distintas para Oro, Plata y Bronce.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
            _ => after_vote(prompts, entries, v3, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, p, slot, slot_entries))))))

def handle_vote_entry(me: Maybe<&2, T.Entry>, +prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +p: T.PromptRef, +slot: U32, +slot_entries: List<&2, T.Entry>, +choice: String, +rank: U32) -> T.GameStep:
  match me:
    case None{}:
      U.err_step("BAD_CHOICE", "Invalid vote choice.", "Opción de voto inválida.", T.GS_QuipClash{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)
    case Some{T.EntryRec{_, owner, _, _, _, _, _}}:
      +st = {T.GS_QuipClash{prompts, entries, votes, cursor, kv} : T.GameState}
      +is_self = String.eq(owner, pid)
      +already = U.has_voted_slot(votes, pid, slot)
      +elig = is_voter_eligible(players, p, slot_entries, pid)
      U.if_lazy(T.GameStep, is_self,
        _ => U.err_step("SELF_VOTE", "Nice try! You cannot vote for your own answer.", "¡Buen intento! No puedes votar por tu propia respuesta.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
        _ => U.if_lazy(T.GameStep, already,
          _ => U.err_step("ALREADY_VOTED", "You already voted on this matchup.", "Ya votaste en este duelo.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
          _ => U.if_lazy(T.GameStep, U.bool_not(elig),
            _ => U.err_step("AUTHOR_CANNOT_VOTE", "You wrote one of these answers—sit back and watch!", "Escribiste una de estas respuestas; ¡solo disfruta!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
            _ => after_vote(prompts, entries, Con{T.VoteItem{pid, slot, choice, rank}, votes}, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, p, slot, slot_entries))))

def handle_vote(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +p = current_prompt(prompts, round, cursor)
  +slot = pref_idx(p)
  +slot_entries = U.entries_for_slot(entries, slot)
  +is_ll = is_last_lash_kv(kv, round)
  +gold = String.trim(J.get_str(payload, "gold", ""))
  +silver = String.trim(J.get_str(payload, "silver", ""))
  +bronze = String.trim(J.get_str(payload, "bronze", ""))
  +use_ranked = Bool.and(is_ll, Bool.or(J.has(payload, "gold"), U.bool_not(String.is_empty(gold))))
  +choice = J.get_str(payload, "choice", "")
  +me = U.find_entry_by_id(slot_entries, choice)
  +rank = U.pick_u32(is_ll, 3, 0)
  U.if_lazy(T.GameStep, use_ranked,
    _ => handle_ranked_vote(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, p, slot, slot_entries, gold, silver, bronze),
    _ => handle_vote_entry(me, prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, p, slot, slot_entries, choice, rank))

def on_action_qc(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +kind: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_QuipClash{prompts, entries, votes, cursor, kv} : T.GameState}
  U.if_lazy(T.GameStep, String.eq(kind, "skip_timer"),
    _ => advance_phase(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, seed, lang),
    _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "submit"), String.eq(phase, "write")),
      _ => handle_submit(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, payload),
      _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "safety_quip"), String.eq(phase, "write")),
        _ => handle_safety_quip(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, payload),
        _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "vote"), String.eq(phase, "vote")),
          _ => handle_vote(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
          _ => U.err_step("WRONG_PHASE", "That action is not available right now.", "Esa acción no está disponible ahora.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)))))

def on_action(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, lang: T.Lang, pid: String, kind: String, payload: J.JVal) -> T.GameStep:
  match state:
    case T.GS_QuipClash{prompts, entries, votes, cursor, kv}:
      on_action_qc(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case other:
      U.noop_step(other, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)

# --- Timer tick ---
def on_tick_qc(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +dt_ms: U32) -> T.GameStep:
  +is_over = String.eq(phase, "gameover")
  +new_t = U.u32_sub_sat(timer_ms, dt_ms)
  U.if_lazy(T.GameStep, is_over,
    _ => U.noop_step(T.GS_QuipClash{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, 0, 0, seed),
    _ => U.if_lazy(T.GameStep, U32.is_zero(new_t),
      _ => advance_phase(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, seed, lang),
      _ => U.noop_step(T.GS_QuipClash{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, new_t, timer_total_ms, seed)))

def on_tick(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, lang: T.Lang, dt_ms: U32) -> T.GameStep:
  match state:
    case T.GS_QuipClash{prompts, entries, votes, cursor, kv}:
      on_tick_qc(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, dt_ms)
    case other:
      U.noop_step(other, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)

# --- View rendering (STRICT privacy: NO owner/owner_name in vote phase!) ---
def render_write_prompts_json(ps: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +round: U32, +pid: String, +lang: T.Lang) -> List<&2, String>:
  match ps:
    case Nil{}: Nil{}
    case Con{+p, t}:
      +idx = pref_idx(p)
      +sub = U.has_entry_owner_slot(entries, pid, idx)
      item = J.obj([
        J.field_u32("slot", idx),
        J.field_str("text", U.prompt_text(p, lang)),
        J.field_bool("submitted", sub),
        J.field_bool("is_triple", U32.is_eq(round, 3))
      ])
      Con{item, render_write_prompts_json(t, entries, round, pid, lang)}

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

def render_reveal_opts_json(es: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +players: List<&2, T.Player>, +slot: U32, +total_votes: U32, +mult: U32, +is_ll: Bool, +is_jinx: Bool, +lang: T.Lang) -> List<&2, String>:
  match es:
    case Nil{}: Nil{}
    case Con{T.EntryRec{+id, +owner, _, txt, txt2, _, +is_safety}, t}:
      +vc = U.count_votes_choice(votes, slot, id, 0)
      +gv = count_rank_votes(votes, slot, id, 3, 0)
      +sv = count_rank_votes(votes, slot, id, 2, 0)
      +bv = count_rank_votes(votes, slot, id, 1, 0)
      +pts = U.if_lazy(U32, is_jinx, _ => 0, _ => calc_entry_points(id, is_safety, votes, slot, total_votes, mult, is_ll))
      item = J.obj([
        J.field_str("id", id),
        J.field_str("text", txt),
        J.field_str("text2", txt2),
        J.field_str("owner_id", owner),
        J.field_str("owner_name", qc_owner_label(players, owner, lang)),
        J.field_u32("votes", vc),
        J.field_u32("gold_votes", gv),
        J.field_u32("silver_votes", sv),
        J.field_u32("bronze_votes", bv),
        J.field_bool("is_safety", is_safety),
        J.field_u32("points", pts)
      ])
      Con{item, render_reveal_opts_json(t, votes, players, slot, total_votes, mult, is_ll, is_jinx, lang)}

def any_sweep(es: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +slot: U32, +total_votes: U32) -> Bool:
  match es:
    case Nil{}: False{}
    case Con{T.EntryRec{id, _, _, _, _, _, _}, t}:
      +vc = U.count_votes_choice(votes, slot, id, 0)
      U.bool_or_lazy(is_sweep_entry(vc, total_votes), _ => any_sweep(t, votes, slot, total_votes))

def find_my_entry_id(es: List<&2, T.Entry>, +pid: String) -> String:
  match es:
    case Nil{}: ""
    case Con{T.EntryRec{id, ow, _, _, _, _, _}, t}:
      U.if_lazy(String, String.eq(ow, pid),
        _ => id,
        _ => find_my_entry_id(t, pid))

def unwrap_shuffled_entries(res: U32 & List<&2, T.Entry>) -> List<&2, T.Entry>:
  (_s, xs) = res
  xs

def render_write_view(+rprompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +players: List<&2, T.Player>, +round: U32, +fmode: String, +is_duet: Bool, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  +mult = round_mult(round)
  +is_triple = U32.is_eq(round, 3)
  U.if_lazy(String, is_tv,
    _ => J.obj([
      J.field_u32("round_mult", mult),
      J.field_str("finale_mode", fmode),
      J.field_bool("is_duet", is_duet),
      J.field_bool("is_triple", is_triple),
      J.field_u32("total_expected", total_expected_round(rprompts, U.players_count(players), 0)),
      J.field_u32("submitted_count", total_submitted_round(rprompts, entries, 0))
    ]),
    _ => J.obj([
      J.field_u32("round_mult", mult),
      J.field_str("finale_mode", fmode),
      J.field_bool("is_duet", is_duet),
      J.field_bool("is_triple", is_triple),
      J.field("prompts", J.arr(render_write_prompts_json(prompts_for_player(rprompts, viewer_id), entries, round, viewer_id, lang)))
    ]))

def render_vote_view(+rprompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +players: List<&2, T.Player>, +round: U32, +cursor: U32, +fmode: String, +is_duet: Bool, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  +p = U.list_get_u32(T.PromptRef, rprompts, cursor, T.PRef{0, "", "", "", "", "", "", "", "", ""})
  +slot = pref_idx(p)
  +raw_es = U.entries_for_slot(entries, slot)
  +shuffled = unwrap_shuffled_entries(U.shuffle_entries(raw_es, U32.add(slot, 7919)))
  +can_v = U.if_lazy(Bool, is_tv, _ => False{}, _ => Bool.and(is_voter_eligible(players, p, raw_es, viewer_id), U.bool_not(U.has_voted_slot(votes, viewer_id, slot))))
  +is_ll = Bool.and(String.eq(fmode, "last_lash"), U32.is_eq(round, 3))
  +is_jinx = Bool.and(U.bool_not(is_ll), is_jinx_duel(raw_es))
  +my_eid = U.if_lazy(String, Bool.and(is_ll, U.bool_not(is_tv)), _ => find_my_entry_id(raw_es, viewer_id), _ => "")
  +base_fields = {[
    J.field_u32("round_mult", round_mult(round)),
    J.field_str("finale_mode", fmode),
    J.field_bool("is_duet", is_duet),
    J.field_bool("is_last_lash", is_ll),
    J.field_bool("is_triple", U32.is_eq(round, 3)),
    J.field_bool("is_jinx", is_jinx),
    J.field_u32("cursor", cursor),
    J.field_str("prompt", U.prompt_text(p, lang)),
    J.field_bool("can_vote", can_v),
    J.field("options", J.arr(render_vote_opts_json(shuffled)))
  ] : List<&2, String>}
  J.obj(U.if_lazy(List<&2, String>, String.is_empty(my_eid),
    _ => base_fields,
    _ => Con{J.field_str("my_entry_id", my_eid), base_fields}))

def render_reveal_view(+rprompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +cursor: U32, +fmode: String, +is_duet: Bool, +lang: T.Lang) -> String:
  +p = U.list_get_u32(T.PromptRef, rprompts, cursor, T.PRef{0, "", "", "", "", "", "", "", "", ""})
  +slot = pref_idx(p)
  +raw_es = U.entries_for_slot(entries, slot)
  +shuffled = unwrap_shuffled_entries(U.shuffle_entries(raw_es, U32.add(slot, 7919)))
  +total_votes = U.count_votes_slot(votes, slot, 0)
  +mult = round_mult(round)
  +is_ll = Bool.and(String.eq(fmode, "last_lash"), U32.is_eq(round, 3))
  +is_jinx = Bool.and(U.bool_not(is_ll), is_jinx_duel(raw_es))
  +sw = U.if_lazy(Bool, Bool.or(is_ll, is_jinx), _ => False{}, _ => any_sweep(shuffled, votes, slot, total_votes))
  +upset_b = Bool.and(U.bool_not(is_jinx), String.eq(U.kv_get(kv, "upset_bonus", "0"), "1"))
  +upset_wid = U.pick_str(upset_b, U.kv_get(kv, "upset_winner_id", ""), "")
  J.obj([
    J.field_u32("round_mult", mult),
    J.field_str("finale_mode", fmode),
    J.field_bool("is_duet", is_duet),
    J.field_bool("is_last_lash", is_ll),
    J.field_bool("is_triple", U32.is_eq(round, 3)),
    J.field_bool("is_jinx", is_jinx),
    J.field_bool("upset_bonus", upset_b),
    J.field_str("upset_winner_id", upset_wid),
    J.field_u32("cursor", cursor),
    J.field_str("prompt", U.prompt_text(p, lang)),
    J.field_bool("is_sweep", sw),
    J.field("options", J.arr(render_reveal_opts_json(shuffled, votes, players, slot, total_votes, mult, is_ll, is_jinx, lang)))
  ])

def render_view_qc(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  +rprompts = prompts_for_round(prompts, round_tag(round))
  +fmode = normalize_finale_mode(U.kv_get(kv, "finale_mode", "thriplash"))
  +is_duet = U32.is_eq(U.players_count(players), 2)
  U.if_lazy(String, String.eq(phase, "write"),
    _ => render_write_view(rprompts, entries, players, round, fmode, is_duet, lang, is_tv, viewer_id),
    _ => U.if_lazy(String, String.eq(phase, "vote"),
      _ => render_vote_view(rprompts, entries, votes, players, round, cursor, fmode, is_duet, lang, is_tv, viewer_id),
      _ => U.if_lazy(String, String.eq(phase, "reveal"),
        _ => render_reveal_view(rprompts, entries, votes, kv, players, round, cursor, fmode, is_duet, lang),
        _ => U.render_scoreboard(players, U.pick_str(String.eq(phase, "gameover"), U.lang_text(lang, "Final Standings", "Posiciones Finales"), U.lang_text(lang, "Round " ++ U32.show(round) ++ " Standings", "Posiciones Ronda " ++ U32.show(round))), U.lang_text(lang, "Quip Clash", "Quip Clash")))))

def render_view(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, _total_rounds: U32, lang: T.Lang, is_tv: Bool, viewer_id: String) -> String:
  match state:
    case T.GS_QuipClash{prompts, entries, votes, cursor, kv}:
      render_view_qc(prompts, entries, votes, cursor, kv, players, phase, round, lang, is_tv, viewer_id)
    case _:
      U.render_scoreboard(players, U.lang_text(lang, "Quip Clash", "Quip Clash"), "")

# --- Submission badge check (uses kv "round" and "slot" saved on transitions) ---
def has_submitted_write(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +round: U32, +pid: String) -> Bool:
  +rprompts = prompts_for_round(prompts, round_tag(round))
  +mine = prompts_for_player(rprompts, pid)
  +cnt = U.list_len_u32(T.PromptRef, mine)
  U.if_lazy(Bool, U32.is_zero(cnt), _ => True{}, _ => player_all_submitted(mine, entries, pid))

def has_submitted_qc(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +phase: String, +pid: String) -> Bool:
  +round = U.kv_get_u32(kv, "round", 1)
  +slot = U.kv_get_u32(kv, "slot", 0)
  U.if_lazy(Bool, String.eq(phase, "write"),
    _ => has_submitted_write(prompts, entries, round, pid),
    _ => U.if_lazy(Bool, String.eq(phase, "vote"),
      _ => U.has_voted_slot(votes, pid, slot),
      _ => False{}))

def has_submitted(state: T.GameState, phase: String, pid: String) -> Bool:
  match state:
    case T.GS_QuipClash{prompts, entries, votes, _, kv}:
      has_submitted_qc(prompts, entries, votes, kv, phase, pid)
    case _:
      False{}
