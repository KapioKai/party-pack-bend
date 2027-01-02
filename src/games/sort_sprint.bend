# src/games/sort_sprint.bend — Game 9: Sort Sprint (Carrera de Orden)
import Base
import ../types.bend as T
import ../json.bend as J
import ../util.bend as U

# --- Constants ---
def total_rounds_val() -> U32: 2
def timer_place_ms() -> U32: 15000
def timer_reveal_ms() -> U32: 9000
def timer_board_ms() -> U32: 6000
def deck_offset() -> U32: 1000

# --- Built-in fallbacks (used only if prompt bank is empty) ---
def fallback_prompts() -> List<&2, T.PromptItem>:
  [
    T.PItem{"ss_fb1", "Rank animals by typical weight", "Ordena animales por peso típico", "Lightest|Heaviest", "Más ligero|Más pesado", "Hummingbird|House cat|Golden retriever|Lion|African elephant|Blue whale", "Colibrí|Gato doméstico|Golden retriever|León|Elefante africano|Ballena azul", "sort"},
    T.PItem{"ss_fb2", "Rank planets by distance from the Sun", "Ordena los planetas desde el Sol", "Closest|Farthest", "Más cercano|Más lejano", "Mercury|Venus|Earth|Mars|Jupiter|Neptune", "Mercurio|Venus|Tierra|Marte|Júpiter|Neptuno", "sort"},
    T.PItem{"ss_fb3", "Rank time units", "Ordena unidades de tiempo", "Shortest|Longest", "Más corta|Más larga", "Second|Minute|Hour|Day|Month|Century", "Segundo|Minuto|Hora|Día|Mes|Siglo", "sort"},
    T.PItem{"ss_fb4", "Rank shapes by number of sides", "Ordena figuras por lados", "Fewest|Most", "Menos|Más", "Triangle|Square|Pentagon|Hexagon|Octagon|Dodecagon", "Triángulo|Cuadrado|Pentágono|Hexágono|Octágono|Dodecágono", "sort"}
  ]

def ensure_prompts(prompts: List<&2, T.PromptItem>) -> List<&2, T.PromptItem>:
  match prompts:
    case Nil{}: fallback_prompts()
    case Con{h, t}: Con{h, t}

def safe_mod(+a: U32, +b: U32) -> U32:
  U.pick_u32(U32.is_zero(b), 0, U32.mod(a, b))

# --- Team Helpers ---
def team_code_for_idx(+idx: U32) -> String:
  U.pick_str(U32.is_zero(U32.mod(idx, 2)), "0", "1")

def player_team_go(players: List<&2, T.Player>, +pid: String, +idx: U32) -> String:
  match players:
    case Nil{}:
      ""
    case Con{T.PlayerRec{id, _, _, _, _, _, _}, t}:
      U.if_lazy(
        String,
        String.eq(id, pid),
        _ => team_code_for_idx(idx),
        _ => player_team_go(t, pid, U32.add(idx, 1))
      )

def player_team(players: List<&2, T.Player>, pid: String) -> String:
  player_team_go(players, pid, 0)

def keep_name_if(keep: Bool, nm: String, rest: List<&2, String>) -> List<&2, String>:
  match keep:
    case True{}: Con{nm, rest}
    case False{}: rest

def team_names_go(players: List<&2, T.Player>, +team: String, +idx: U32) -> List<&2, String>:
  match players:
    case Nil{}:
      Nil{}
    case Con{T.PlayerRec{_, nm, _, _, _, _, _}, t}:
      keep_name_if(String.eq(team_code_for_idx(idx), team), nm, team_names_go(t, team, U32.add(idx, 1)))

def team_names(players: List<&2, T.Player>, team: String) -> List<&2, String>:
  team_names_go(players, team, 0)

def active_team_for_round(+round: U32) -> String:
  U.pick_str(U32.is_eq(U32.mod(round, 2), 1), "0", "1")

def team_label(team: String, +lang: T.Lang) -> String:
  U.pick_str(
    String.eq(team, "0"),
    U.lang_text(lang, "Team A", "Equipo A"),
    U.lang_text(lang, "Team B", "Equipo B")
  )

def add_score_team(players: List<&2, T.Player>, +team: String, +delta: U32, +idx: U32) -> List<&2, T.Player>:
  match players:
    case Nil{}:
      Nil{}
    case Con{T.PlayerRec{id, nm, tok, av, col, +sc, vip}, t}:
      hit = String.eq(team_code_for_idx(idx), team)
      next_sc = U.pick_u32(hit, U32.add(sc, delta), sc)
      Con{T.PlayerRec{id, nm, tok, av, col, next_sc, vip}, add_score_team(t, team, delta, U32.add(idx, 1))}

# --- Label & Deck Helpers ---
def split_labels(pr: T.PromptRef, +lang: T.Lang) -> String & String:
  +parts = U.split_pipe(U.prompt_sub(pr, lang))
  +lo_raw = String.trim(U.list_get_u32(String, parts, 0, ""))
  +hi_raw = String.trim(U.list_get_u32(String, parts, 1, ""))
  lo = U.pick_str(String.is_empty(lo_raw), U.lang_text(lang, "Lowest", "Menor"), lo_raw)
  hi = U.pick_str(String.is_empty(hi_raw), U.lang_text(lang, "Highest", "Mayor"), hi_raw)
  (lo, hi)

def build_deck_refs(ps: List<&2, T.PromptItem>, +idx: U32) -> List<&2, T.PromptRef>:
  match ps:
    case Nil{}:
      Nil{}
    case Con{p, t}:
      Con{U.prompt_item_to_ref(p, idx, "", ""), build_deck_refs(t, U32.add(idx, 1))}

def copy_prompt_as_slot(pr: T.PromptRef, slot: U32) -> T.PromptRef:
  match pr:
    case T.PRef{_, p1, p2, en, es, se, ss, ee, es2, tag}:
      T.PRef{slot, p1, p2, en, es, se, ss, ee, es2, tag}

def default_cat_ref(slot: U32) -> T.PromptRef:
  T.PRef{slot, "", "", "Rank time units", "Ordena unidades de tiempo", "Shortest|Longest", "Más corta|Más larga", "Second|Minute|Hour|Day|Month|Century", "Segundo|Minuto|Hora|Día|Mes|Siglo", "sort"}

def unwrap_cat(m: Maybe<&2, T.PromptRef>, slot: U32) -> T.PromptRef:
  match m:
    case None{}: default_cat_ref(slot)
    case Some{pr}: copy_prompt_as_slot(pr, slot)

def keep_deck_ref_if(keep: Bool, pr: T.PromptRef, rest: List<&2, T.PromptRef>) -> List<&2, T.PromptRef>:
  match keep:
    case True{}: Con{pr, rest}
    case False{}: rest

def extract_deck(prompts: List<&2, T.PromptRef>) -> List<&2, T.PromptRef>:
  match prompts:
    case Nil{}:
      Nil{}
    case Con{T.PRef{+idx, p1, p2, en, es, se, ss, ee, es2, tag}, t}:
      keep_deck_ref_if(U32.is_ge(idx, deck_offset()), T.PRef{idx, p1, p2, en, es, se, ss, ee, es2, tag}, extract_deck(t))

def build_items_go(fuel: Nat, +i: U32, +en_list: List<&2, String>, +es_list: List<&2, String>) -> List<&2, T.Entry>:
  match fuel:
    case 0n:
      Nil{}
    case 1n+p:
      +rank = U32.add(i, 1)
      +en_item = String.trim(U.list_get_u32(String, en_list, i, "Item " ++ U32.show(rank)))
      es_item = String.trim(U.list_get_u32(String, es_list, i, en_item))
      e = {T.EntryRec{"i_" ++ U32.show(rank), "", i, en_item, es_item, rank, False{}} : T.Entry}
      Con{e, build_items_go(p, rank, en_list, es_list)}

def build_shuffled_items(+pr: T.PromptRef, seed: U32) -> U32 & List<&2, T.Entry>:
  +en_raw = U.prompt_extra(pr, T.LangEN{})
  +es_raw = U.prompt_extra(pr, T.LangES{})
  en_list = U.split_pipe(en_raw)
  es_list = U.split_pipe(es_raw)
  raw_entries = build_items_go(6n, 0, en_list, es_list)
  U.shuffle_entries(raw_entries, seed)

# --- Placed / Unplaced Partition Helpers ---
def keep_entry_if(keep: Bool, e: T.Entry, rest: List<&2, T.Entry>) -> List<&2, T.Entry>:
  match keep:
    case True{}: Con{e, rest}
    case False{}: rest

def placed_entries(entries: List<&2, T.Entry>) -> List<&2, T.Entry>:
  match entries:
    case Nil{}:
      Nil{}
    case Con{T.EntryRec{id, ow, sl, tx, t2, num, +fl}, t}:
      keep_entry_if(fl, T.EntryRec{id, ow, sl, tx, t2, num, fl}, placed_entries(t))

def unplaced_entries(entries: List<&2, T.Entry>) -> List<&2, T.Entry>:
  match entries:
    case Nil{}:
      Nil{}
    case Con{T.EntryRec{id, ow, sl, tx, t2, num, +fl}, t}:
      keep_entry_if(U.bool_not(fl), T.EntryRec{id, ow, sl, tx, t2, num, fl}, unplaced_entries(t))

def append_entries(a: List<&2, T.Entry>, b: List<&2, T.Entry>) -> List<&2, T.Entry>:
  match a:
    case Nil{}: b
    case Con{h, t}: Con{h, append_entries(t, b)}

def insert_entry_at(xs: List<&2, T.Entry>, +pos: U32, +item: T.Entry) -> List<&2, T.Entry>:
  match xs:
    case Nil{}:
      [item]
    case Con{+h, +t}:
      U.if_lazy(
        List<&2, T.Entry>,
        U32.is_zero(pos),
        _ => Con{item, Con{h, t}},
        _ => Con{h, insert_entry_at(t, U32.sub(pos, 1), item)}
      )

def mark_placed(e: T.Entry) -> T.Entry:
  match e:
    case T.EntryRec{id, ow, sl, tx, t2, num, _}:
      T.EntryRec{id, ow, sl, tx, t2, num, True{}}

def entry_item_text(e: T.Entry, lang: T.Lang) -> String:
  match e lang:
    case T.EntryRec{_, _, _, en_t, _, _, _} T.LangEN{}: en_t
    case T.EntryRec{_, _, _, _, es_t, _, _} T.LangES{}: es_t

# --- Initialization ---
def finish_init_deal(
  shuffled_items: U32 & List<&2, T.Entry>,
  cat_ref: T.PromptRef,
  deck: List<&2, T.PromptRef>
) -> T.GameInit:
  (s3, items) = shuffled_items
  all_prompts = {Con{cat_ref, deck} : List<&2, T.PromptRef>}
  kv0 = U.kv_set_u32(Nil{}, "deck_pos", 1)
  T.GInit{T.GS_SortSprint{all_prompts, items, Nil{}, 0, kv0}, "place", 1, total_rounds_val(), timer_place_ms(), timer_place_ms(), s3}

def init_go(shuffled_cats: U32 & List<&2, T.PromptItem>, _players: List<&2, T.Player>) -> T.GameInit:
  (s2, ps) = shuffled_cats
  +deck = build_deck_refs(ps, deck_offset())
  +cat_ref = unwrap_cat(U.find_prompt_idx(deck, deck_offset()), 0)
  finish_init_deal(build_shuffled_items(cat_ref, s2), cat_ref, deck)

# --- Required export 1: init ---
def init(players: List<&2, T.Player>, prompts: List<&2, T.PromptItem>, seed: U32) -> T.GameInit:
  init_go(U.shuffle_prompts(ensure_prompts(prompts), seed), players)

# --- Streak & Scoring ---
def eval_streak_go(
  placed: List<&2, T.Entry>,
  +is_first: Bool,
  +prev_rank: U32,
  +cur_streak: U32,
  +best_streak: U32,
  +in_order_cnt: U32
) -> U32 & U32:
  match placed:
    case Nil{}:
      (best_streak, in_order_cnt)
    case Con{T.EntryRec{_, _, _, _, _, +rank, _}, t}:
      +ok = U.bool_or_lazy(is_first, _ => U32.is_gt(rank, prev_rank))
      +next_cur = U.pick_u32(ok, U.pick_u32(is_first, 1, U32.add(cur_streak, 1)), 1)
      next_best = U.u32_max(best_streak, next_cur)
      next_cnt = U.pick_u32(ok, U32.add(in_order_cnt, 1), in_order_cnt)
      eval_streak_go(t, False{}, rank, next_cur, next_best, next_cnt)

def score_finish(
  res: U32 & U32,
  prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  votes: List<&2, T.VoteRec>,
  kv: List<&2, T.KV>,
  players: List<&2, T.Player>,
  +round: U32,
  total_rounds: U32,
  seed: U32
) -> T.GameStep:
  (+best_streak, in_order_cnt) = res
  streak_bonus = U.pick_u32(U32.is_ge(best_streak, 3), U32.mul(best_streak, 200), 0)
  +team_pts = U32.add(U32.mul(in_order_cnt, 300), streak_bonus)
  team = active_team_for_round(round)
  ps_scored = add_score_team(players, team, team_pts, 0)
  kv1 = U.kv_set_u32(kv, "rv_streak", best_streak)
  kv2 = U.kv_set_u32(kv1, "rv_pts", team_pts)
  U.ok_step(T.GS_SortSprint{prompts, entries, votes, 0, kv2}, ps_scored, "reveal", round, total_rounds, timer_reveal_ms(), timer_reveal_ms(), seed)

def score_and_enter_reveal(
  prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  votes: List<&2, T.VoteRec>,
  kv: List<&2, T.KV>,
  players: List<&2, T.Player>,
  round: U32,
  total_rounds: U32,
  seed: U32
) -> T.GameStep:
  placed = placed_entries(entries)
  score_finish(eval_streak_go(placed, True{}, 0, 0, 0, 0), prompts, entries, votes, kv, players, round, total_rounds, seed)

# --- Placing Items ---
def place_head_item(
  unplaced: List<&2, T.Entry>,
  placed: List<&2, T.Entry>,
  +prompts: List<&2, T.PromptRef>,
  +votes: List<&2, T.VoteRec>,
  +kv: List<&2, T.KV>,
  +players: List<&2, T.Player>,
  +round: U32,
  +total_rounds: U32,
  +seed: U32,
  pos: U32
) -> T.GameStep:
  match unplaced:
    case Nil{}:
      score_and_enter_reveal(prompts, placed, votes, kv, players, round, total_rounds, seed)
    case Con{head, +rest}:
      next_placed = insert_entry_at(placed, pos, mark_placed(head))
      +next_entries = append_entries(next_placed, rest)
      U.if_lazy(
        T.GameStep,
        U32.is_zero(U.list_len_u32(T.Entry, rest)),
        _ => score_and_enter_reveal(prompts, next_entries, votes, kv, players, round, total_rounds, seed),
        _ => U.ok_step(T.GS_SortSprint{prompts, next_entries, votes, 0, kv}, players, "place", round, total_rounds, timer_place_ms(), timer_place_ms(), seed)
      )

def auto_place_end(
  prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  votes: List<&2, T.VoteRec>,
  kv: List<&2, T.KV>,
  players: List<&2, T.Player>,
  round: U32,
  total_rounds: U32,
  seed: U32
) -> T.GameStep:
  +placed = placed_entries(entries)
  unplaced = unplaced_entries(entries)
  end_pos = U.list_len_u32(T.Entry, placed)
  place_head_item(unplaced, placed, prompts, votes, kv, players, round, total_rounds, seed, end_pos)

# --- Round Transitions ---
def finish_next_round(
  shuffled_items: U32 & List<&2, T.Entry>,
  cat_ref: T.PromptRef,
  deck: List<&2, T.PromptRef>,
  kv: List<&2, T.KV>,
  players: List<&2, T.Player>,
  next_pos: U32,
  next_round: U32,
  total_rounds: U32
) -> T.GameStep:
  (s2, items) = shuffled_items
  all_prompts = {Con{cat_ref, deck} : List<&2, T.PromptRef>}
  kv1 = U.kv_set_u32(kv, "deck_pos", next_pos)
  U.ok_step(T.GS_SortSprint{all_prompts, items, Nil{}, 0, kv1}, players, "place", next_round, total_rounds, timer_place_ms(), timer_place_ms(), s2)

def start_next_round(
  prompts: List<&2, T.PromptRef>,
  +kv: List<&2, T.KV>,
  players: List<&2, T.Player>,
  next_round: U32,
  total_rounds: U32,
  seed: U32
) -> T.GameStep:
  +deck = extract_deck(prompts)
  deck_len = U.u32_max(U.list_len_u32(T.PromptRef, deck), 1)
  +deck_pos = U.kv_get_u32(kv, "deck_pos", 1)
  target = U32.add(deck_offset(), safe_mod(deck_pos, deck_len))
  +cat_ref = unwrap_cat(U.find_prompt_idx(deck, target), 0)
  finish_next_round(build_shuffled_items(cat_ref, seed), cat_ref, deck, kv, players, U32.add(deck_pos, 1), next_round, total_rounds)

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
    _ => U.ok_step(T.GS_SortSprint{prompts, entries, votes, 0, kv}, players, "gameover", round, total_rounds, 0, 0, seed)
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
    _ => advance_from_board(prompts, entries, votes, kv, players, round, total_rounds, seed),
    _ => U.noop_step(T.GS_SortSprint{prompts, entries, votes, 0, kv}, players, phase, round, total_rounds, 0, 0, seed)
  )
  s1 = U.if_lazy(
    T.GameStep,
    String.eq(phase, "reveal"),
    _ => U.ok_step(T.GS_SortSprint{prompts, entries, votes, 0, kv}, players, "scoreboard", round, total_rounds, timer_board_ms(), timer_board_ms(), seed),
    _ => s2
  )
  U.if_lazy(
    T.GameStep,
    String.eq(phase, "place"),
    _ => auto_place_end(prompts, entries, votes, kv, players, round, total_rounds, seed),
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
    case T.GS_SortSprint{prompts, entries, votes, _, kv}:
      advance_phase_go(prompts, entries, votes, kv, players, phase, round, total_rounds, seed)
    case other:
      U.noop_step(other, players, phase, round, total_rounds, 0, 0, seed)

# --- Action Handler ---
def handle_place_action(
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
  pid: String,
  payload: J.JVal
) -> T.GameStep:
  +active = active_team_for_round(round)
  my_team = player_team(players, pid)
  active_count = U.list_len_u32(String, team_names(players, active))
  can_act = U.bool_or_lazy(U32.is_zero(active_count), _ => String.eq(my_team, active))
  +placed = placed_entries(entries)
  unplaced = unplaced_entries(entries)
  +plen = U.list_len_u32(T.Entry, placed)
  raw_pos = J.get_u32(payload, "pos", plen)
  clamped_pos = U.u32_min(raw_pos, plen)
  U.if_lazy(
    T.GameStep,
    can_act,
    _ => place_head_item(unplaced, placed, prompts, votes, kv, players, round, total_rounds, seed, clamped_pos),
    _ => U.err_step("NOT_YOUR_TURN", "Wait for your team's turn!", "¡Espera el turno de tu equipo!", T.GS_SortSprint{prompts, entries, votes, 0, kv}, players, "place", round, total_rounds, timer_ms, timer_total_ms, seed)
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
  pid: String,
  +kind: String,
  payload: J.JVal
) -> T.GameStep:
  s1 = U.if_lazy(
    T.GameStep,
    Bool.and(String.eq(phase, "place"), String.eq(kind, "place")),
    _ => handle_place_action(prompts, entries, votes, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
    _ => U.noop_step(T.GS_SortSprint{prompts, entries, votes, 0, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)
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
  _lang: T.Lang,
  pid: String,
  kind: String,
  payload: J.JVal
) -> T.GameStep:
  match state:
    case T.GS_SortSprint{prompts, entries, votes, _, kv}:
      on_action_go(prompts, entries, votes, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, pid, kind, payload)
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
def placed_place_json(placed: List<&2, T.Entry>, +lang: T.Lang) -> List<&2, String>:
  # STRICT PRIVACY: never emit true_rank during place!
  match placed:
    case Nil{}:
      Nil{}
    case Con{e, t}:
      item = J.obj([J.field_str("text", entry_item_text(e, lang))])
      Con{item, placed_place_json(t, lang)}

def first_item_text(unplaced: List<&2, T.Entry>, lang: T.Lang) -> String:
  match unplaced:
    case Nil{}: ""
    case Con{h, _}: entry_item_text(h, lang)

def render_place_labels(
  labels: String & String,
  active: String,
  active_name: String,
  my_team: String,
  is_my_turn: Bool,
  category: String,
  cur_item: String,
  placed_json: String,
  remaining: U32,
  team_a_json: String,
  team_b_json: String
) -> String:
  (lo, hi) = labels
  J.obj([
    J.field_str("active_team", active),
    J.field_str("active_team_name", active_name),
    J.field_str("my_team", my_team),
    J.field_bool("is_my_turn", is_my_turn),
    J.field_str("category", category),
    J.field_str("low_label", lo),
    J.field_str("high_label", hi),
    J.field_str("current_item", cur_item),
    J.field("placed", placed_json),
    J.field_u32("remaining_count", remaining),
    J.field("team_a_names", team_a_json),
    J.field("team_b_names", team_b_json)
  ])

def render_place(
  prompts: List<&2, T.PromptRef>,
  +entries: List<&2, T.Entry>,
  +players: List<&2, T.Player>,
  round: U32,
  +lang: T.Lang,
  is_tv: Bool,
  viewer_id: String
) -> String:
  +cat = unwrap_cat(U.find_prompt_idx(prompts, 0), 0)
  +active = active_team_for_round(round)
  +my_team = player_team(players, viewer_id)
  active_count = U.list_len_u32(String, team_names(players, active))
  can_act = U.bool_or_lazy(U32.is_zero(active_count), _ => String.eq(my_team, active))
  is_my_turn = Bool.and(U.bool_not(is_tv), can_act)
  placed = placed_entries(entries)
  +unplaced = unplaced_entries(entries)
  render_place_labels(
    split_labels(cat, lang),
    active,
    team_label(active, lang),
    my_team,
    is_my_turn,
    U.prompt_text(cat, lang),
    first_item_text(unplaced, lang),
    J.arr(placed_place_json(placed, lang)),
    U.list_len_u32(T.Entry, unplaced),
    J.str_list(team_names(players, "0")),
    J.str_list(team_names(players, "1"))
  )

def placed_reveal_json(placed: List<&2, T.Entry>, +lang: T.Lang, +is_first: Bool, +prev_rank: U32) -> List<&2, String>:
  match placed:
    case Nil{}:
      Nil{}
    case Con{T.EntryRec{id, ow, sl, tx, t2, +rank, fl}, t}:
      in_ok = U.bool_or_lazy(is_first, _ => U32.is_gt(rank, prev_rank))
      item = J.obj([
        J.field_str("text", entry_item_text(T.EntryRec{id, ow, sl, tx, t2, rank, fl}, lang)),
        J.field_u32("true_rank", rank),
        J.field_bool("in_order", in_ok)
      ])
      Con{item, placed_reveal_json(t, lang, False{}, rank)}

def render_reveal_labels(
  labels: String & String,
  active_name: String,
  category: String,
  placed_json: String,
  streak: U32,
  team_pts: U32
) -> String:
  (lo, hi) = labels
  J.obj([
    J.field_str("active_team_name", active_name),
    J.field_str("category", category),
    J.field_str("low_label", lo),
    J.field_str("high_label", hi),
    J.field("placed", placed_json),
    J.field_u32("longest_streak", streak),
    J.field_u32("team_points", team_pts)
  ])

def render_reveal(
  prompts: List<&2, T.PromptRef>,
  entries: List<&2, T.Entry>,
  +kv: List<&2, T.KV>,
  round: U32,
  +lang: T.Lang
) -> String:
  +cat = unwrap_cat(U.find_prompt_idx(prompts, 0), 0)
  active = active_team_for_round(round)
  placed = placed_entries(entries)
  render_reveal_labels(
    split_labels(cat, lang),
    team_label(active, lang),
    U.prompt_text(cat, lang),
    J.arr(placed_reveal_json(placed, lang, True{}, 0)),
    U.kv_get_u32(kv, "rv_streak", 0),
    U.kv_get_u32(kv, "rv_pts", 0)
  )

def render_board_view(players: List<&2, T.Player>, +round: U32, total_rounds: U32, +lang: T.Lang, +is_final: Bool) -> String:
  title_mid = U.lang_text(lang, "Round " ++ U32.show(round) ++ " Standings", "Tabla de la Ronda " ++ U32.show(round))
  title_fin = U.lang_text(lang, "Sort Sprint — Final Results", "Sort Sprint — Resultados Finales")
  +next_team = team_label(active_team_for_round(U32.add(round, 1)), lang)
  note_mid = U.pick_str(
    U32.is_lt(round, total_rounds),
    U.lang_text(lang, "Next turn: " ++ next_team ++ " steps up!", "¡Siguiente turno: entra el " ++ next_team ++ "!"),
    U.lang_text(lang, "Final results coming up!", "¡Ya vienen los resultados finales!")
  )
  note_fin = U.lang_text(lang, "Order restored!", "¡Orden completado!")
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
    String.eq(phase, "reveal"),
    _ => render_reveal(prompts, entries, kv, round, lang),
    _ => v2
  )
  U.if_lazy(
    String,
    String.eq(phase, "place"),
    _ => render_place(prompts, entries, players, round, lang, is_tv, viewer_id),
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
    case T.GS_SortSprint{prompts, entries, _, _, kv}:
      render_view_go(prompts, entries, kv, players, phase, round, total_rounds, lang, is_tv, viewer_id)
    case _:
      render_board_view(players, round, total_rounds, lang, True{})

# --- Required export 5: has_submitted ---
def has_submitted(_state: T.GameState, _phase: String, _pid: String) -> Bool:
  False{}
