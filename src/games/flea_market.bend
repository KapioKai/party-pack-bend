# src/games/flea_market.bend — Flea Market (haggle, buy, pitch curiosities, and profit!)
import Base
import ../types.bend as T
import ../json.bend as J
import ../util.bend as U

# --- Constants ---
def shop_ms() -> U32: 45000
def pitch_ms() -> U32: 60000
def vote_ms() -> U32: 30000
def reveal_ms() -> U32: 10000
def board_ms() -> U32: 6000
def start_cash() -> U32: 500

# --- Field extractors & string helpers ---
def player_id_of(p: T.Player) -> String:
  match p:
    case T.PlayerRec{id, _, _, _, _, _, _}: id

def get_pid_at(players: List<&2, T.Player>, idx: U32) -> String:
  player_id_of(U.list_get_u32(T.Player, players, idx, U.empty_player()))

def cap_str_step(c: Char, rest: Unit -> String, zero: Bool) -> String:
  match zero:
    case True{}: SNil{}
    case False{}: SCon{c, rest(Unit{})}

def cap_str(s: String, +rem: U32) -> String:
  match s:
    case SNil{}: SNil{}
    case SCon{c, t}:
      cap_str_step(c, _ => cap_str(t, U32.sub(rem, 1)), U32.is_zero(rem))

def pref_idx(p: T.PromptRef) -> U32:
  match p:
    case T.PRef{idx, _, _, _, _, _, _, _, _, _}: idx

def pref_p1(p: T.PromptRef) -> String:
  match p:
    case T.PRef{_, p1, _, _, _, _, _, _, _, _}: p1

def pref_with_tag(p: T.PromptRef, new_tag: String) -> T.PromptRef:
  match p:
    case T.PRef{idx, pa, pb, en, es, se, ss, ee, es2, _}:
      T.PRef{idx, pa, pb, en, es, se, ss, ee, es2, new_tag}

def parse_u32_or(m: Maybe<&2, U32>, defv: U32) -> U32:
  match m:
    case None{}: defv
    case Some{n}: n

def extra_part(s: String, idx: U32, defv: String) -> String:
  U.list_get_u32(String, U.split_pipe(s), idx, defv)

def item_base_price_en(p: T.PromptRef) -> U32:
  +raw = extra_part(U.prompt_extra(p, T.LangEN{}), 0, "200")
  U.u32_clamp(parse_u32_or(U32.read(String.trim(raw)), 200), 100, 400)

def item_q1(p: T.PromptRef, +lang: T.Lang) -> String:
  extra_part(U.prompt_extra(p, lang), 1, U.lang_text(lang, "Who owned it first?", "¿Quién lo tuvo primero?"))

def item_q2(p: T.PromptRef, +lang: T.Lang) -> String:
  extra_part(U.prompt_extra(p, lang), 2, U.lang_text(lang, "What makes it legendary?", "¿Qué lo hace legendario?"))

# --- KV key helpers ---
def k_cash(pid: String) -> String: "cash_" ++ pid
def k_haggled(pid: String) -> String: "haggled_" ++ pid
def k_bought(pid: String) -> String: "bought_" ++ pid
def k_bprice(pid: String) -> String: "base_price_" ++ pid
def k_fact2(pid: String) -> String: "fact2_" ++ pid
def k_price(pid: String, idx: U32) -> String: "price_" ++ pid ++ "_" ++ U32.show(idx)

def has_bought(+kv: List<&2, T.KV>, +pid: String) -> Bool:
  U.bool_not(String.is_empty(U.kv_get(kv, k_bought(pid), "")))

# --- Fallback curiosities ---
def fallback_curiosity(+i: U32) -> T.PromptItem:
  +m = U32.mod(i, 3)
  U.pick_a(T.PromptItem, U32.is_eq(m, 0),
    T.PItem{"fm_fb1", "A heavy ceramic owl that glows at 3 AM", "Un búho de cerámica que brilla a las 3 AM", "owl", "owl", "180|Who carved it?|Why does it glow?", "180|¿Quién lo talló?|¿Por qué brilla?", "curiosity"},
    U.pick_a(T.PromptItem, U32.is_eq(m, 1),
      T.PItem{"fm_fb2", "A tiny brass teapot named Captain Noodle", "Una tetera de latón llamada Capitán Fideo", "teapot", "teapot", "150|What tea did it hold?|Where was it found?", "150|¿Qué té guardaba?|¿Dónde apareció?", "curiosity"},
      T.PItem{"fm_fb3", "A golden compass pointing to tacos", "Una brújula dorada que apunta a los tacos", "compass", "compass", "250|Who enchanted it?|Which taco stand?", "250|¿Quién la encantó?|¿A qué taquería?", "curiosity"}))

def pick_from_deck(+deck: List<&2, T.PromptItem>, +idx: U32, +fb: T.PromptItem) -> T.PromptItem:
  +n = U.list_len_u32(T.PromptItem, deck)
  U.if_lazy(T.PromptItem, U32.is_zero(n), _ => fb, _ => U.list_get_u32(T.PromptItem, deck, U32.mod(idx, n), fb))

def ensure_nonempty(+primary: List<&2, T.PromptItem>, fallback: List<&2, T.PromptItem>) -> List<&2, T.PromptItem>:
  +len = U.list_len_u32(T.PromptItem, primary)
  U.pick_a(List<&2, T.PromptItem>, U32.is_gt(len, 0), primary, fallback)

def list_concat(-A: Data, a: List<&2, A>, +b: List<&2, A>) -> List<&2, A>:
  match a:
    case Nil{}: b
    case Con{h, t}: Con{h, list_concat(A, t, b)}

# --- Build 3 unique curiosities + initial KV per player ---
def build_player_prefs(+pid: String, +pidx: U32, +deck: List<&2, T.PromptItem>) -> List<&2, T.PromptRef>:
  +base = U32.mul(pidx, 3)
  +r0 = pref_with_tag(U.prompt_item_to_ref(pick_from_deck(deck, base, fallback_curiosity(0)), 0, pid, ""), "item")
  +r1 = pref_with_tag(U.prompt_item_to_ref(pick_from_deck(deck, U32.add(base, 1), fallback_curiosity(1)), 1, pid, ""), "item")
  +r2 = pref_with_tag(U.prompt_item_to_ref(pick_from_deck(deck, U32.add(base, 2), fallback_curiosity(2)), 2, pid, ""), "item")
  {Con{r0, Con{r1, Con{r2, Nil{}}}} : List<&2, T.PromptRef>}

def build_player_kv(+pid: String, +pidx: U32, +deck: List<&2, T.PromptItem>, kv: List<&2, T.KV>) -> List<&2, T.KV>:
  +base = U32.mul(pidx, 3)
  +p0 = item_base_price_en(U.prompt_item_to_ref(pick_from_deck(deck, base, fallback_curiosity(0)), 0, pid, ""))
  +p1 = item_base_price_en(U.prompt_item_to_ref(pick_from_deck(deck, U32.add(base, 1), fallback_curiosity(1)), 1, pid, ""))
  +p2 = item_base_price_en(U.prompt_item_to_ref(pick_from_deck(deck, U32.add(base, 2), fallback_curiosity(2)), 2, pid, ""))
  +k1 = U.kv_set_u32(kv, k_cash(pid), start_cash())
  +k2 = U.kv_set(k1, k_haggled(pid), "0")
  +k3 = U.kv_set(k2, k_bought(pid), "")
  +k4 = U.kv_set_u32(k3, k_price(pid, 0), p0)
  +k5 = U.kv_set_u32(k4, k_price(pid, 1), p1)
  U.kv_set_u32(k5, k_price(pid, 2), p2)

def init_players_loop(ps: List<&2, T.Player>, +pidx: U32, +deck: List<&2, T.PromptItem>, +prefs: List<&2, T.PromptRef>, +kv: List<&2, T.KV>) -> List<&2, T.PromptRef> & List<&2, T.KV>:
  match ps:
    case Nil{}: (prefs, kv)
    case Con{T.PlayerRec{+pid, _, _, _, _, _, _}, t}:
      +p_prefs = build_player_prefs(pid, pidx, deck)
      +next_prefs = list_concat(T.PromptRef, prefs, p_prefs)
      +next_kv = build_player_kv(pid, pidx, deck, kv)
      init_players_loop(t, U32.add(pidx, 1), deck, next_prefs, next_kv)

def init_pack(+s2: U32, res: List<&2, T.PromptRef> & List<&2, T.KV>) -> T.GameInit:
  (all_prefs, kv0) = res
  +kv1 = U.kv_set_u32(kv0, "twist_seed", s2)
  T.GInit{T.GS_FleaMarket{all_prefs, Nil{}, Nil{}, 0, kv1}, "shop", 1, 1, shop_ms(), shop_ms(), s2}

def init_finish(+players: List<&2, T.Player>, shuf: U32 & List<&2, T.PromptItem>) -> T.GameInit:
  (s2, deck) = shuf
  init_pack(s2, init_players_loop(players, 0, deck, Nil{}, Nil{}))

def init(players: List<&2, T.Player>, +prompts: List<&2, T.PromptItem>, seed: U32) -> T.GameInit:
  +raw = U.filter_prompts_tag(prompts, "curiosity")
  +src = ensure_nonempty(raw, prompts)
  init_finish(players, U.shuffle_prompts(src, seed))

# --- Appraisal twists, custom images & 2P House Curiosities ---
def pref_tag(p: T.PromptRef) -> String:
  match p:
    case T.PRef{_, _, _, _, _, _, _, _, _, tg}: tg

def item_image_of(+p: T.PromptRef, +lang: T.Lang) -> String:
  +sub = U.prompt_sub(p, lang)
  +tg = pref_tag(p)
  U.if_lazy(String, String.starts_with(sub, "/custom_media/"),
    _ => sub,
    _ => U.if_lazy(String, String.starts_with(tg, "img:/custom_media/"),
      _ => String.drop(tg, 4n),
      _ => ""))

def str_hash_go(s: String, +acc: U32) -> U32:
  match s:
    case SNil{}: acc
    case SCon{Chr{c}, t}:
      str_hash_go(t, U32.add(U32.mul(acc, 31), c))

def twist_tag_go(m: U32) -> String:
  match m:
    case 0: "cursed"
    case 1: "royal"
    case 2: "viral"
    case _: "vintage"

def twist_tag_for(+eid: String, +tseed: U32) -> String:
  twist_tag_go(U32.mod(U32.add(str_hash_go(eid, 0), tseed), 4))

def twist_bonus(+tag: String) -> U32:
  U.pick_u32(Bool.or(String.eq(tag, "viral"), String.eq(tag, "royal")), 100, 0)

def maybe_inject_house_items(+entries: List<&2, T.Entry>, +players: List<&2, T.Player>, +lang: T.Lang) -> List<&2, T.Entry>:
  +is_duet = U32.is_eq(U.players_count(players), 2)
  +has_house = U.has_entry_owner_slot(entries, "__HOUSE__", 1)
  +ha = {T.EntryRec{
    "house_a", "__HOUSE__", 1,
    U.lang_text(lang, "Velvet Garden Gnome", "Gnomo de Terciopelo"),
    U.lang_text(lang, "Inherited from a disco-loving pirate.", "Heredado de un pirata fan de la música disco."),
    180, False{}
  } : T.Entry}
  +hb = {T.EntryRec{
    "house_b", "__HOUSE__", 1,
    U.lang_text(lang, "Haunted Cuckoo Toaster", "Tostador Cucú Embrujado"),
    U.lang_text(lang, "Pops out toast strictly at midnight.", "Saca el pan exactamente a medianoche."),
    220, False{}
  } : T.Entry}
  U.if_lazy(List<&2, T.Entry>, Bool.and(is_duet, U.bool_not(has_house)),
    _ => Con{ha, Con{hb, entries}},
    _ => entries)

# --- Prompt lookup helpers ---
def find_player_item(prompts: List<&2, T.PromptRef>, +pid: String, +idx: U32) -> Maybe<&2, T.PromptRef>:
  match prompts:
    case Nil{}: None{}
    case Con{T.PRef{+i, +p1, p2, en, es, se, ss, ee, es2, tg}, t}:
      hit = Bool.and(String.eq(p1, pid), U32.is_eq(i, idx))
      U.find_prompt_if(T.PRef{i, p1, p2, en, es, se, ss, ee, es2, tg}, _ => find_player_item(t, pid, idx), hit)

def filter_player_items_if(p: T.PromptRef, rest: List<&2, T.PromptRef>, eq: Bool) -> List<&2, T.PromptRef>:
  match eq:
    case True{}: Con{p, rest}
    case False{}: rest

def player_items(prompts: List<&2, T.PromptRef>, +pid: String) -> List<&2, T.PromptRef>:
  match prompts:
    case Nil{}: Nil{}
    case Con{T.PRef{i, +p1, p2, en, es, se, ss, ee, es2, tg}, t}:
      filter_player_items_if(T.PRef{i, p1, p2, en, es, se, ss, ee, es2, tg}, player_items(t, pid), String.eq(p1, pid))

def unwrap_pref(mp: Maybe<&2, T.PromptRef>) -> T.PromptRef:
  match mp:
    case Some{p}: p
    case None{}: T.PRef{0, "", "", "Mystery Curiosity", "Curiosidad Misteriosa", "gift", "gift", "200|Who made it?|What does it do?", "200|¿Quién lo hizo?|¿Qué hace?", "item"}

def bought_item_of(+prompts: List<&2, T.PromptRef>, +kv: List<&2, T.KV>, +pid: String) -> T.PromptRef:
  +idx = U.kv_get_u32(kv, k_bought(pid), 0)
  unwrap_pref(find_player_item(prompts, pid, idx))

# --- Counts & auto-buy ---
def count_bought(ps: List<&2, T.Player>, +kv: List<&2, T.KV>, +acc: U32) -> U32:
  match ps:
    case Nil{}: acc
    case Con{T.PlayerRec{pid, _, _, _, _, _, _}, t}:
      count_bought(t, kv, U.pick_u32(has_bought(kv, pid), U32.add(acc, 1), acc))

def count_pitched(ps: List<&2, T.Player>, +entries: List<&2, T.Entry>, +acc: U32) -> U32:
  match ps:
    case Nil{}: acc
    case Con{T.PlayerRec{pid, _, _, _, _, _, _}, t}:
      count_pitched(t, entries, U.pick_u32(U.has_entry_owner_slot(entries, pid, 1), U32.add(acc, 1), acc))

def autobuy_one(+pid: String, +kv: List<&2, T.KV>) -> List<&2, T.KV>:
  +already = has_bought(kv, pid)
  +price = U.kv_get_u32(kv, k_price(pid, 0), 200)
  +cash = U.kv_get_u32(kv, k_cash(pid), start_cash())
  +cost = U.u32_min(price, cash)
  +k1 = U.kv_set(kv, k_bought(pid), "0")
  +k2 = U.kv_set_u32(k1, k_bprice(pid), price)
  +k3 = U.kv_set_u32(k2, k_cash(pid), U.u32_sub_sat(cash, cost))
  U.pick_a(List<&2, T.KV>, already, kv, k3)

def autobuy_missing(ps: List<&2, T.Player>, +kv: List<&2, T.KV>) -> List<&2, T.KV>:
  match ps:
    case Nil{}: kv
    case Con{T.PlayerRec{pid, _, _, _, _, _, _}, t}:
      autobuy_missing(t, autobuy_one(pid, kv))

def has_non_self_entry(entries: List<&2, T.Entry>, +pid: String) -> Bool:
  match entries:
    case Nil{}: False{}
    case Con{T.EntryRec{_, ow, _, _, _, _, _}, t}:
      U.bool_or_lazy(U.bool_not(String.eq(ow, pid)), _ => has_non_self_entry(t, pid))

def count_eligible_voters(ps: List<&2, T.Player>, +entries: List<&2, T.Entry>, +acc: U32) -> U32:
  match ps:
    case Nil{}: acc
    case Con{T.PlayerRec{pid, _, _, _, _, _, _}, t}:
      count_eligible_voters(t, entries, U.pick_u32(has_non_self_entry(entries, pid), U32.add(acc, 1), acc))

# --- Scoring on vote -> reveal ---
def calc_final_value(+base_price: U32, +vc: U32) -> U32:
  U32.add(base_price, U32.mul(vc, 350))

def apply_market_scores(es: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +tseed: U32, players: List<&2, T.Player>) -> List<&2, T.Player>:
  match es:
    case Nil{}: players
    case Con{T.EntryRec{+id, +owner, _, _, _, base_price, _}, t}:
      +vc = U.count_votes_choice(votes, 1, id, 0)
      +tw = twist_tag_for(id, tseed)
      +fval = U32.add(calc_final_value(base_price, vc), twist_bonus(tw))
      +cash_left = U.kv_get_u32(kv, k_cash(owner), 0)
      +score_add = U32.add(fval, cash_left)
      apply_market_scores(t, votes, kv, tseed, U.add_score(players, owner, score_add))

# --- Phase transitions ---
def enter_pitch(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +total_rounds: U32, +seed: U32) -> T.GameStep:
  +kv2 = autobuy_missing(players, kv)
  U.ok_step(T.GS_FleaMarket{prompts, entries, votes, 0, kv2}, players, "pitch", 1, total_rounds, pitch_ms(), pitch_ms(), seed)

def enter_vote(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +total_rounds: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  +es2 = maybe_inject_house_items(entries, players, lang)
  +cnt = U.list_len_u32(T.Entry, U.entries_for_slot(es2, 1))
  U.if_lazy(T.GameStep, U32.is_zero(cnt),
    _ => U.ok_step(T.GS_FleaMarket{prompts, es2, votes, 0, kv}, players, "scoreboard", 1, total_rounds, board_ms(), board_ms(), seed),
    _ => U.ok_step(T.GS_FleaMarket{prompts, es2, votes, 0, kv}, players, "vote", 1, total_rounds, vote_ms(), vote_ms(), seed))

def enter_reveal(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +total_rounds: U32, +seed: U32) -> T.GameStep:
  +round_es = U.entries_for_slot(entries, 1)
  +tseed = U.kv_get_u32(kv, "twist_seed", seed)
  +new_ps = apply_market_scores(round_es, votes, kv, tseed, players)
  U.ok_step(T.GS_FleaMarket{prompts, entries, votes, 0, kv}, new_ps, "reveal", 1, total_rounds, reveal_ms(), reveal_ms(), seed)

def advance_phase(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  U.if_lazy(T.GameStep, String.eq(phase, "shop"),
    _ => enter_pitch(prompts, entries, votes, kv, players, total_rounds, seed),
    _ => U.if_lazy(T.GameStep, String.eq(phase, "pitch"),
      _ => enter_vote(prompts, entries, votes, kv, players, total_rounds, seed, lang),
      _ => U.if_lazy(T.GameStep, String.eq(phase, "vote"),
        _ => enter_reveal(prompts, entries, votes, kv, players, total_rounds, seed),
        _ => U.if_lazy(T.GameStep, String.eq(phase, "reveal"),
          _ => U.ok_step(T.GS_FleaMarket{prompts, entries, votes, 0, kv}, players, "scoreboard", round, total_rounds, board_ms(), board_ms(), seed),
          _ => U.if_lazy(T.GameStep, String.eq(phase, "scoreboard"),
            _ => U.ok_step(T.GS_FleaMarket{prompts, entries, votes, 0, kv}, players, "gameover", round, total_rounds, 0, 0, seed),
            _ => U.noop_step(T.GS_FleaMarket{prompts, entries, votes, 0, kv}, players, phase, round, total_rounds, 0, 0, seed))))))

# --- Actions ---
def handle_haggle(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_FleaMarket{prompts, entries, votes, cursor, kv} : T.GameState}
  +idx = J.get_u32(payload, "idx", 99)
  +bad_idx = U32.is_ge(idx, 3)
  +bought = has_bought(kv, pid)
  +already_h = String.eq(U.kv_get(kv, k_haggled(pid), "0"), "1")
  +cur_p = U.kv_get_u32(kv, k_price(pid, idx), 200)
  +new_p = U.u32_max(50, U32.div(U32.mul(cur_p, 70), 100))
  +kv2 = U.kv_set(U.kv_set_u32(kv, k_price(pid, idx), new_p), k_haggled(pid), "1")
  U.if_lazy(T.GameStep, bad_idx,
    _ => U.err_step("BAD_ITEM", "Invalid item choice.", "Artículo inválido.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, bought,
      _ => U.err_step("ALREADY_BOUGHT", "You already bought your item!", "¡Ya compraste tu artículo!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => U.if_lazy(T.GameStep, already_h,
        _ => U.err_step("ALREADY_HAGGLED", "You can only haggle once!", "¡Solo puedes regatear una vez!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
        _ => U.ok_step(T.GS_FleaMarket{prompts, entries, votes, cursor, kv2}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed))))

def after_buy(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv2: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32) -> T.GameStep:
  +pc = U.players_count(players)
  +got = count_bought(players, kv2, 0)
  U.if_lazy(T.GameStep, Bool.and(U32.is_gt(pc, 0), U32.is_ge(got, pc)),
    _ => enter_pitch(prompts, entries, votes, kv2, players, total_rounds, seed),
    _ => U.ok_step(T.GS_FleaMarket{prompts, entries, votes, 0, kv2}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed))

def handle_buy(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_FleaMarket{prompts, entries, votes, cursor, kv} : T.GameState}
  +idx = J.get_u32(payload, "idx", 99)
  +bad_idx = U32.is_ge(idx, 3)
  +bought = has_bought(kv, pid)
  +price = U.kv_get_u32(kv, k_price(pid, idx), 200)
  +cash = U.kv_get_u32(kv, k_cash(pid), start_cash())
  +cost = U.u32_min(price, cash)
  +k1 = U.kv_set_u32(kv, k_bought(pid), idx)
  +k2 = U.kv_set_u32(k1, k_bprice(pid), price)
  +kv2 = U.kv_set_u32(k2, k_cash(pid), U.u32_sub_sat(cash, cost))
  U.if_lazy(T.GameStep, bad_idx,
    _ => U.err_step("BAD_ITEM", "Invalid item choice.", "Artículo inválido.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, bought,
      _ => U.err_step("ALREADY_BOUGHT", "You already bought your item!", "¡Ya compraste tu artículo!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => after_buy(prompts, entries, votes, kv2, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)))

def after_pitch(+prompts: List<&2, T.PromptRef>, +new_entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv2: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  +pc = U.players_count(players)
  +got = count_pitched(players, new_entries, 0)
  U.if_lazy(T.GameStep, Bool.and(U32.is_gt(pc, 0), U32.is_ge(got, pc)),
    _ => enter_vote(prompts, new_entries, votes, kv2, players, total_rounds, seed, lang),
    _ => U.ok_step(T.GS_FleaMarket{prompts, new_entries, votes, 0, kv2}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed))

def handle_submit(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_FleaMarket{prompts, entries, votes, cursor, kv} : T.GameState}
  +nm_raw = String.trim(J.get_str(payload, "name", ""))
  +nm = cap_str(U.pick_str(String.is_empty(nm_raw), String.trim(J.get_str(payload, "text", "")), nm_raw), 60)
  +f1 = cap_str(String.trim(J.get_str(payload, "fact1", "")), 140)
  +f2 = cap_str(String.trim(J.get_str(payload, "fact2", "")), 140)
  +bp = U.kv_get_u32(kv, k_bprice(pid), 200)
  +new_es = U.replace_entry_by_owner_slot(entries, pid, 1, T.EntryRec{"fm_" ++ pid, pid, 1, nm, f1, bp, False{}})
  +kv2 = U.kv_set(kv, k_fact2(pid), f2)
  U.if_lazy(T.GameStep, String.is_empty(nm),
    _ => U.err_step("EMPTY_NAME", "Give your antique a catchy name!", "¡Ponle un nombre llamativo a tu antigüedad!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => after_pitch(prompts, new_es, votes, kv2, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang))

def after_vote(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +new_votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32) -> T.GameStep:
  +round_es = U.entries_for_slot(entries, 1)
  +elig = count_eligible_voters(players, round_es, 0)
  +got = U.count_votes_slot(new_votes, 1, 0)
  U.if_lazy(T.GameStep, Bool.and(U32.is_gt(elig, 0), U32.is_ge(got, elig)),
    _ => enter_reveal(prompts, entries, new_votes, kv, players, total_rounds, seed),
    _ => U.ok_step(T.GS_FleaMarket{prompts, entries, new_votes, 0, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed))

def handle_vote_entry(me: Maybe<&2, T.Entry>, +prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +choice: String) -> T.GameStep:
  match me:
    case None{}:
      U.err_step("BAD_CHOICE", "Invalid item to invest in.", "Artículo inválido.", T.GS_FleaMarket{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)
    case Some{T.EntryRec{_, owner, _, _, _, _, _}}:
      +st = {T.GS_FleaMarket{prompts, entries, votes, cursor, kv} : T.GameState}
      +is_self = String.eq(owner, pid)
      +already = U.has_voted_slot(votes, pid, 1)
      U.if_lazy(T.GameStep, is_self,
        _ => U.err_step("SELF_VOTE", "You cannot bid on your own antique!", "¡No puedes votar por tu propia antigüedad!", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
        _ => U.if_lazy(T.GameStep, already,
          _ => U.err_step("ALREADY_VOTED", "You already cast your market vote.", "Ya votaste en el mercado.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed),
          _ => after_vote(prompts, entries, Con{T.VoteItem{pid, 1, choice, 0}, votes}, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)))

def handle_vote(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +choice = J.get_str(payload, "choice", "")
  +me = U.find_entry_by_id(U.entries_for_slot(entries, 1), choice)
  handle_vote_entry(me, prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, choice)

def on_action_fm(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +kind: String, +payload: J.JVal) -> T.GameStep:
  +st = {T.GS_FleaMarket{prompts, entries, votes, cursor, kv} : T.GameState}
  U.if_lazy(T.GameStep, String.eq(kind, "skip_timer"),
    _ => advance_phase(prompts, entries, votes, kv, players, phase, round, total_rounds, seed, lang),
    _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "haggle"), String.eq(phase, "shop")),
      _ => handle_haggle(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
      _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "buy"), String.eq(phase, "shop")),
        _ => handle_buy(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
        _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "submit"), String.eq(phase, "pitch")),
          _ => handle_submit(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, payload),
          _ => U.if_lazy(T.GameStep, Bool.and(String.eq(kind, "vote"), String.eq(phase, "vote")),
            _ => handle_vote(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
            _ => U.err_step("WRONG_PHASE", "That action is not available right now.", "Esa acción no está disponible ahora.", st, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed))))))

def on_action(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, lang: T.Lang, pid: String, kind: String, payload: J.JVal) -> T.GameStep:
  match state:
    case T.GS_FleaMarket{prompts, entries, votes, cursor, kv}:
      on_action_fm(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case other:
      U.noop_step(other, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)

# --- Tick ---
def on_tick_fm(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +dt_ms: U32) -> T.GameStep:
  +is_over = String.eq(phase, "gameover")
  +new_t = U.u32_sub_sat(timer_ms, dt_ms)
  U.if_lazy(T.GameStep, is_over,
    _ => U.noop_step(T.GS_FleaMarket{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, 0, 0, seed),
    _ => U.if_lazy(T.GameStep, U32.is_zero(new_t),
      _ => advance_phase(prompts, entries, votes, kv, players, phase, round, total_rounds, seed, lang),
      _ => U.noop_step(T.GS_FleaMarket{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, new_t, timer_total_ms, seed)))

def on_tick(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, lang: T.Lang, dt_ms: U32) -> T.GameStep:
  match state:
    case T.GS_FleaMarket{prompts, entries, votes, cursor, kv}:
      on_tick_fm(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, dt_ms)
    case other:
      U.noop_step(other, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)

# --- View rendering ---
def with_opt_image(+img: String, +fields: List<&2, String>) -> List<&2, String>:
  U.if_lazy(List<&2, String>, String.is_empty(img),
    _ => fields,
    _ => Con{J.field_str("image", img), fields})

def render_shop_items(ps: List<&2, T.PromptRef>, +kv: List<&2, T.KV>, +pid: String, +lang: T.Lang) -> List<&2, String>:
  match ps:
    case Nil{}: Nil{}
    case Con{+p, t}:
      +idx = pref_idx(p)
      +price = U.kv_get_u32(kv, k_price(pid, idx), 200)
      item = J.obj(with_opt_image(item_image_of(p, lang), [
        J.field_u32("idx", idx),
        J.field_str("desc", U.prompt_text(p, lang)),
        J.field_str("emoji", U.prompt_sub(p, lang)),
        J.field_u32("price", price)
      ]))
      Con{item, render_shop_items(t, kv, pid, lang)}

def my_entry_id_of(me: Maybe<&2, T.Entry>) -> String:
  match me:
    case None{}: ""
    case Some{T.EntryRec{id, _, _, _, _, _, _}}: id

def house_item_desc(+id: String, +lang: T.Lang) -> String:
  U.pick_str(String.eq(id, "house_a"),
    U.lang_text(lang, "A porcelain gnome wearing tiny sunglasses", "Un gnomo de porcelana con lentes oscuros"),
    U.lang_text(lang, "A chrome toaster with a wooden owl clock", "Un tostador cromado con reloj de búho"))

def house_item_emoji(+id: String) -> String:
  U.pick_str(String.eq(id, "house_a"), "wizard", "toast")

def house_item_fact2(+id: String, +lang: T.Lang) -> String:
  U.pick_str(String.eq(id, "house_a"),
    U.lang_text(lang, "Whispers stock tips during thunderstorms.", "Susurra consejos de bolsa en las tormentas."),
    U.lang_text(lang, "Refuses to brown sourdough without an apology.", "Se niega a tostar masa madre sin disculpas."))

def render_vote_items(es: List<&2, T.Entry>, +prompts: List<&2, T.PromptRef>, +kv: List<&2, T.KV>, +lang: T.Lang) -> List<&2, String>:
  match es:
    case Nil{}: Nil{}
    case Con{T.EntryRec{+id, +owner, _, name, fact1, price, _}, t}:
      +is_house = String.eq(owner, "__HOUSE__")
      +p = bought_item_of(prompts, kv, owner)
      +desc = U.if_lazy(String, is_house, _ => house_item_desc(id, lang), _ => U.prompt_text(p, lang))
      +emo = U.if_lazy(String, is_house, _ => house_item_emoji(id), _ => U.prompt_sub(p, lang))
      +f2 = U.if_lazy(String, is_house, _ => house_item_fact2(id, lang), _ => U.kv_get(kv, k_fact2(owner), ""))
      +img = U.if_lazy(String, is_house, _ => "", _ => item_image_of(p, lang))
      +hag = U.if_lazy(Bool, is_house, _ => False{}, _ => String.eq(U.kv_get(kv, k_haggled(owner), "0"), "1"))
      item = J.obj(with_opt_image(img, [
        J.field_str("id", id),
        J.field_str("name", name),
        J.field_str("desc", desc),
        J.field_str("emoji", emo),
        J.field_str("fact1", fact1),
        J.field_str("fact2", f2),
        J.field_u32("price", price),
        J.field_bool("haggled", hag),
        J.field_bool("is_house", is_house)
      ]))
      Con{item, render_vote_items(t, prompts, kv, lang)}

def render_reveal_items(es: List<&2, T.Entry>, +prompts: List<&2, T.PromptRef>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +tseed: U32, +players: List<&2, T.Player>, +lang: T.Lang) -> List<&2, String>:
  match es:
    case Nil{}: Nil{}
    case Con{T.EntryRec{+id, +owner, _, name, _, +base_price, _}, t}:
      +is_house = String.eq(owner, "__HOUSE__")
      +p = bought_item_of(prompts, kv, owner)
      +desc = U.if_lazy(String, is_house, _ => house_item_desc(id, lang), _ => U.prompt_text(p, lang))
      +emo = U.if_lazy(String, is_house, _ => house_item_emoji(id), _ => U.prompt_sub(p, lang))
      +oname = U.if_lazy(String, is_house, _ => U.lang_text(lang, "House Antique", "Antigüedad de la Casa"), _ => U.player_name(players, owner))
      +img = U.if_lazy(String, is_house, _ => "", _ => item_image_of(p, lang))
      +hag = U.if_lazy(Bool, is_house, _ => False{}, _ => String.eq(U.kv_get(kv, k_haggled(owner), "0"), "1"))
      +vc = U.count_votes_choice(votes, 1, id, 0)
      +bid_bonus = U32.mul(vc, 350)
      +tw = twist_tag_for(id, tseed)
      +tb = twist_bonus(tw)
      +fval = U32.add(calc_final_value(base_price, vc), tb)
      +cash_left = U.if_lazy(U32, is_house, _ => 0, _ => U.kv_get_u32(kv, k_cash(owner), 0))
      +profit = U.if_lazy(U32, is_house, _ => 0, _ => U.u32_sub_sat(U32.add(fval, cash_left), start_cash()))
      item = J.obj(with_opt_image(img, [
        J.field_str("id", id),
        J.field_str("owner_id", owner),
        J.field_str("name", name),
        J.field_str("desc", desc),
        J.field_str("owner_name", oname),
        J.field_str("emoji", emo),
        J.field_u32("base_price", base_price),
        J.field_u32("bid_bonus", bid_bonus),
        J.field_u32("cash_left", cash_left),
        J.field_bool("haggled", hag),
        J.field_u32("final_value", fval),
        J.field_u32("votes", vc),
        J.field_u32("profit", profit),
        J.field_str("twist_tag", tw),
        J.field_u32("twist_bonus", tb),
        J.field_bool("is_house", is_house)
      ]))
      Con{item, render_reveal_items(t, prompts, votes, kv, tseed, players, lang)}

def render_shop_view(+prompts: List<&2, T.PromptRef>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  +is_duet = U32.is_eq(U.players_count(players), 2)
  U.if_lazy(String, is_tv,
    _ => J.obj([
      J.field_str("stage", "shop"),
      J.field_bool("is_duet", is_duet),
      J.field_u32("done_count", count_bought(players, kv, 0)),
      J.field_u32("total_count", U.players_count(players))
    ]),
    _ => J.obj([
      J.field_bool("is_duet", is_duet),
      J.field_u32("cash", U.kv_get_u32(kv, k_cash(viewer_id), start_cash())),
      J.field_bool("haggled", String.eq(U.kv_get(kv, k_haggled(viewer_id), "0"), "1")),
      J.field("items", J.arr(render_shop_items(player_items(prompts, viewer_id), kv, viewer_id, lang)))
    ]))

def render_pitch_view(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  +is_duet = U32.is_eq(U.players_count(players), 2)
  +p = bought_item_of(prompts, kv, viewer_id)
  +bp = U.kv_get_u32(kv, k_bprice(viewer_id), 200)
  +hag = String.eq(U.kv_get(kv, k_haggled(viewer_id), "0"), "1")
  U.if_lazy(String, is_tv,
    _ => J.obj([
      J.field_str("stage", "pitch"),
      J.field_bool("is_duet", is_duet),
      J.field_u32("done_count", count_pitched(players, entries, 0)),
      J.field_u32("total_count", U.players_count(players))
    ]),
    _ => J.obj([
      J.field_bool("is_duet", is_duet),
      J.field_bool("haggled", hag),
      J.field("my_item", J.obj(with_opt_image(item_image_of(p, lang), [
        J.field_str("desc", U.prompt_text(p, lang)),
        J.field_str("emoji", U.prompt_sub(p, lang)),
        J.field_u32("price", bp),
        J.field_str("q1", item_q1(p, lang)),
        J.field_str("q2", item_q2(p, lang))
      ])))
    ]))

def render_vote_view(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  +round_es = U.entries_for_slot(entries, 1)
  +my_eid = U.if_lazy(String, is_tv, _ => "", _ => my_entry_id_of(U.find_entry_owner_slot(round_es, viewer_id, 1)))
  +can_v = U.if_lazy(Bool, is_tv, _ => False{}, _ => Bool.and(has_non_self_entry(round_es, viewer_id), U.bool_not(U.has_voted_slot(votes, viewer_id, 1))))
  J.obj([
    J.field_u32("cursor", 0),
    J.field_bool("is_duet", U32.is_eq(U.players_count(players), 2)),
    J.field_bool("can_vote", can_v),
    J.field_str("my_entry_id", my_eid),
    J.field("items", J.arr(render_vote_items(round_es, prompts, kv, lang)))
  ])

def render_reveal_view(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +lang: T.Lang) -> String:
  +round_es = U.entries_for_slot(entries, 1)
  +tseed = U.kv_get_u32(kv, "twist_seed", 0)
  J.obj([
    J.field_bool("is_duet", U32.is_eq(U.players_count(players), 2)),
    J.field("items", J.arr(render_reveal_items(round_es, prompts, votes, kv, tseed, players, lang)))
  ])

def render_view_fm(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +lang: T.Lang, +is_tv: Bool, +viewer_id: String) -> String:
  U.if_lazy(String, String.eq(phase, "shop"),
    _ => render_shop_view(prompts, kv, players, lang, is_tv, viewer_id),
    _ => U.if_lazy(String, String.eq(phase, "pitch"),
      _ => render_pitch_view(prompts, entries, kv, players, lang, is_tv, viewer_id),
      _ => U.if_lazy(String, String.eq(phase, "vote"),
        _ => render_vote_view(prompts, entries, votes, kv, players, lang, is_tv, viewer_id),
        _ => U.if_lazy(String, String.eq(phase, "reveal"),
          _ => render_reveal_view(prompts, entries, votes, kv, players, lang),
          _ => U.render_scoreboard(players, U.pick_str(String.eq(phase, "gameover"), U.lang_text(lang, "Final Appraisal", "Valuación Final"), U.lang_text(lang, "Market Standings", "Posiciones del Mercado")), U.lang_text(lang, "Flea Market", "Flea Market"))))))

def render_view(state: T.GameState, players: List<&2, T.Player>, phase: String, _round: U32, _total_rounds: U32, lang: T.Lang, is_tv: Bool, viewer_id: String) -> String:
  match state:
    case T.GS_FleaMarket{prompts, entries, votes, _, kv}:
      render_view_fm(prompts, entries, votes, kv, players, phase, lang, is_tv, viewer_id)
    case _:
      U.render_scoreboard(players, U.lang_text(lang, "Flea Market", "Flea Market"), "")

# --- Submission badge ---
def has_submitted_fm(+entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +kv: List<&2, T.KV>, +phase: String, +pid: String) -> Bool:
  U.if_lazy(Bool, String.eq(phase, "shop"),
    _ => has_bought(kv, pid),
    _ => U.if_lazy(Bool, String.eq(phase, "pitch"),
      _ => U.has_entry_owner_slot(entries, pid, 1),
      _ => U.if_lazy(Bool, String.eq(phase, "vote"),
        _ => U.has_voted_slot(votes, pid, 1),
        _ => False{})))

def has_submitted(state: T.GameState, phase: String, pid: String) -> Bool:
  match state:
    case T.GS_FleaMarket{_, entries, votes, _, kv}:
      has_submitted_fm(entries, votes, kv, phase, pid)
    case _:
      False{}
