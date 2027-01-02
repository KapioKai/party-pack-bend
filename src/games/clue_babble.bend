# src/games/clue_babble.bend — Clue Babble (Charla de Pistas)
import Base
import ../types.bend as T
import ../json.bend as J
import ../util.bend as U

# --- Constants ---
def t_describe() -> U32: 75000
def t_reveal() -> U32: 8000
def t_scoreboard() -> U32: 6000
def pts_guesser() -> U32: 1000
def pts_presenter() -> U32: 800

# --- Deck conversion & fallback ---
def items_to_refs(xs: List<&2, T.PromptItem>, +idx: U32) -> List<&2, T.PromptRef>:
  match xs:
    case Nil{}:
      Nil{}
    case Con{p, t}:
      Con{U.prompt_item_to_ref(p, idx, "", ""), items_to_refs(t, U32.add(idx, 1))}

def fallback_prompt() -> T.PromptRef:
  T.PRef{
    0, "", "",
    "Toaster", "Tostador",
    "Kitchen Appliance", "Electrodoméstico",
    "hot|metal|morning|bread|pop|silver|crisp|kitchen",
    "caliente|metal|mañana|pan|brinca|plateado|crujiente|cocina",
    "thing"
  }

def get_prompt_at_go(is_zero: Bool, prompts: List<&2, T.PromptRef>, +n: U32, +idx: U32) -> T.PromptRef:
  match is_zero:
    case True{}: fallback_prompt()
    case False{}: U.list_get_u32(T.PromptRef, prompts, U32.mod(idx, n), fallback_prompt())

def get_prompt_at(+prompts: List<&2, T.PromptRef>, +idx: U32) -> T.PromptRef:
  +n = U.list_len_u32(T.PromptRef, prompts)
  get_prompt_at_go(U32.is_zero(n), prompts, n, idx)

# --- Player helpers ---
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

def setup_round_kv(kv: List<&2, T.KV>, players: List<&2, T.Player>, +round: U32) -> List<&2, T.KV>:
  +pres_id = player_id_at_mod(players, U.u32_sub_sat(round, 1))
  k1 = U.kv_set_u32(kv, "round", round)
  k2 = U.kv_set(k1, "presenter_id", pres_id)
  k3 = U.kv_set(k2, "winner_name", "")
  k4 = U.kv_set_u32(k3, "refreshes", 0)
  k5 = U.kv_set(k4, "last_guesser_id", "")
  k6 = U.kv_set(k5, "last_guesser_name", "")
  k7 = U.kv_set_u32(k6, "speed_bonus", 0)
  k8 = U.kv_set(k7, "temp_cue", "")
  k9 = U.kv_set_u32(k8, "temp_seq", 0)
  U.kv_set(k9, "assist_name", "")

def fresh_word_pool_go(+m: U32, lang: T.Lang) -> List<&2, String>:
  match lang:
    case T.LangEN{}:
      U.pick_a(List<&2, String>, U32.is_eq(m, 0),
        ["bright", "heavy", "noisy", "smooth", "tiny", "wild", "soft", "sharp"],
        U.pick_a(List<&2, String>, U32.is_eq(m, 1),
          ["home", "party", "school", "street", "night", "water", "travel", "music"],
          ["wood", "glass", "paper", "plastic", "moving", "magic", "funny", "round"]))
    case T.LangES{}:
      U.pick_a(List<&2, String>, U32.is_eq(m, 0),
        ["brillante", "pesado", "ruidoso", "suave", "pequeño", "loco", "blando", "filoso"],
        U.pick_a(List<&2, String>, U32.is_eq(m, 1),
          ["casa", "fiesta", "escuela", "calle", "noche", "agua", "viaje", "música"],
          ["madera", "vidrio", "papel", "plástico", "rápido", "mágico", "chistoso", "redondo"]))

def fresh_word_pool(+idx: U32, lang: T.Lang) -> List<&2, String>:
  fresh_word_pool_go(U32.mod(idx, 3), lang)

# --- Templates & constrained word bank ---
def clue_templates(+lang: T.Lang) -> List<&2, String>:
  match lang:
    case T.LangEN{}:
      ["It feels like ___", "You see it with ___", "It reminds me of ___", "It is a kind of ___"]
    case T.LangES{}:
      ["Se siente como ___", "Lo ves con ___", "Me recuerda a ___", "Es un tipo de ___"]

# --- Clues & guesses extraction (entries stored newest-first, reversed for display) ---
def push_if(hit: Bool, s: String, rest: List<&2, String>) -> List<&2, String>:
  match hit:
    case True{}: Con{s, rest}
    case False{}: rest

def collect_clues_rev(entries: List<&2, T.Entry>, +slot: U32) -> List<&2, String>:
  match entries:
    case Nil{}:
      Nil{}
    case Con{T.EntryRec{_, _, s, txt, _, _, is_clue}, t}:
      push_if(Bool.and(U32.is_eq(s, slot), is_clue), txt, collect_clues_rev(t, slot))

def collect_clues(entries: List<&2, T.Entry>, +slot: U32) -> List<&2, String>:
  List.reverse(&2, String, collect_clues_rev(entries, slot))

def collect_guesses_rev(entries: List<&2, T.Entry>, +slot: U32) -> List<&2, String>:
  match entries:
    case Nil{}:
      Nil{}
    case Con{T.EntryRec{_, pid, s, txt, pname, _, is_clue}, t}:
      hit = Bool.and(U32.is_eq(s, slot), U.bool_not(is_clue))
      item = J.obj([
        J.field_str("player_id", pid),
        J.field_str("player_name", pname),
        J.field_str("text", txt)
      ])
      push_if(hit, item, collect_guesses_rev(t, slot))

def collect_guesses(entries: List<&2, T.Entry>, +slot: U32) -> List<&2, String>:
  List.reverse(&2, String, collect_guesses_rev(entries, slot))

def clue_contains_secret(+clue_txt: String, +secret_txt: String) -> Bool:
  +ns = U.norm_text(U.strip_article(secret_txt))
  +nc = U.norm_text(clue_txt)
  +long_sec = U32.is_ge(U.str_len_u32(ns), 3)
  U.bool_or_lazy(U.text_eq_norm(U.strip_article(clue_txt), U.strip_article(secret_txt)),
    _ => U.bool_and_lazy(long_sec, _ => U.str_contains_norm(nc, ns)))

def plural_pair_eq(+a: String, +b: String) -> Bool:
  U.bool_or_lazy(String.eq(a, b ++ "s"),
    _ => String.eq(a, b ++ "es"))

def guess_matches_secret(+guess_txt: String, +secret_txt: String) -> Bool:
  +ng = U.norm_text(U.strip_article(guess_txt))
  +ns = U.norm_text(U.strip_article(secret_txt))
  +min_ok = Bool.and(U32.is_ge(U.str_len_u32(ng), 3), U32.is_ge(U.str_len_u32(ns), 3))
  U.bool_or_lazy(U.text_eq_norm(U.strip_article(guess_txt), U.strip_article(secret_txt)),
    _ => U.bool_and_lazy(min_ok, _ =>
      U.bool_or_lazy(plural_pair_eq(ng, ns), _ => plural_pair_eq(ns, ng))))

def is_valid_temp_cue(+tp: String) -> Bool:
  Bool.or(String.eq(tp, "hot"), Bool.or(String.eq(tp, "close"), String.eq(tp, "cold")))

# --- Init ---
def init_finish(+players: List<&2, T.Player>, res: U32 & List<&2, T.PromptItem>) -> T.GameInit:
  (s1, shuf) = res
  +deck = items_to_refs(shuf, 0)
  +kv0 = setup_round_kv(U.kv_set_u32(Nil{}, "seq", 0), players, 1)
  +total = calc_total_rounds(U.players_count(players))
  T.GInit{T.GS_ClueBabble{deck, Nil{}, Nil{}, 0, kv0}, "describe", 1, total, t_describe(), t_describe(), s1}

def init(players: List<&2, T.Player>, prompts: List<&2, T.PromptItem>, seed: U32) -> T.GameInit:
  init_finish(players, U.shuffle_prompts(prompts, seed))

# --- Phase transitions ---
def round_note_go(lang: T.Lang, no_win: Bool, +secret: String, +winner: String) -> String:
  match lang:
    case T.LangEN{}:
      U.pick_str(no_win, "Word: " ++ secret ++ " (no winner)", winner ++ " guessed \"" ++ secret ++ "\"!")
    case T.LangES{}:
      U.pick_str(no_win, "Palabra: " ++ secret ++ " (sin ganador)", "¡" ++ winner ++ " adivinó \"" ++ secret ++ "\"!")

def round_note(+lang: T.Lang, +secret: String, +winner: String) -> String:
  round_note_go(lang, String.is_empty(winner), secret, winner)

def to_reveal(+prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32, +lang: T.Lang, +winner_name: String) -> T.GameStep:
  +secret = U.prompt_text(get_prompt_at(prompts, cursor), lang)
  +k1 = U.kv_set(kv, "winner_name", winner_name)
  +k2 = U.kv_set(k1, "last_note", round_note(lang, secret, winner_name))
  U.ok_step(T.GS_ClueBabble{prompts, entries, votes, cursor, k2}, players, "reveal", round, total_rounds, t_reveal(), t_reveal(), seed)

def advance_from_scoreboard(more_rounds: Bool, prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, votes: List<&2, T.VoteRec>, +cursor: U32, kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +seed: U32) -> T.GameStep:
  match more_rounds:
    case True{}:
      +next_r = U32.add(round, 1)
      +kv2 = setup_round_kv(kv, players, next_r)
      U.ok_step(T.GS_ClueBabble{prompts, entries, votes, U32.add(cursor, 1), kv2}, players, "describe", next_r, total_rounds, t_describe(), t_describe(), seed)
    case False{}:
      U.ok_step(T.GS_ClueBabble{prompts, entries, votes, cursor, kv}, players, "gameover", round, total_rounds, 0, 0, seed)

def advance_phase(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  U.if_lazy(T.GameStep, String.eq(phase, "describe"),
    _ => to_reveal(prompts, entries, votes, cursor, kv, players, round, total_rounds, seed, lang, ""),
    _ => U.if_lazy(T.GameStep, String.eq(phase, "reveal"),
      _ => U.ok_step(T.GS_ClueBabble{prompts, entries, votes, cursor, kv}, players, "scoreboard", round, total_rounds, t_scoreboard(), t_scoreboard(), seed),
      _ => U.if_lazy(T.GameStep, String.eq(phase, "scoreboard"),
        _ => advance_from_scoreboard(U32.is_lt(round, total_rounds), prompts, entries, votes, cursor, kv, players, round, total_rounds, seed),
        _ => U.noop_step(T.GS_ClueBabble{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, 0, 0, seed)
      )
    )
  )

# --- Action handlers ---
def commit_add_clue(prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +txt: String) -> T.GameStep:
  +seq = U32.add(U.kv_get_u32(kv, "seq", 0), 1)
  +kv2 = U.kv_set_u32(kv, "seq", seq)
  +ent = {T.EntryRec{"c" ++ U32.show(seq), pid, round, txt, "clue", seq, True{}} : T.Entry}
  U.ok_step(T.GS_ClueBabble{prompts, Con{ent, entries}, votes, cursor, kv2}, players, "describe", round, total_rounds, timer_ms, timer_total_ms, seed)

def handle_add_clue(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +payload: J.JVal) -> T.GameStep:
  +pres_id = U.kv_get(kv, "presenter_id", player_id_at_mod(players, U.u32_sub_sat(round, 1)))
  +txt = String.take(String.trim(J.get_str(payload, "text", "")), 140n)
  +secret = U.prompt_text(get_prompt_at(prompts, cursor), lang)
  +is_secret = clue_contains_secret(txt, secret)
  U.if_lazy(T.GameStep, U.bool_not(String.eq(pid, pres_id)),
    _ => U.err_step("NOT_PRESENTER", "Only the presenter can send clues.", "Solo quien presenta puede enviar pistas.", T.GS_ClueBabble{prompts, entries, votes, cursor, kv}, players, "describe", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, String.is_empty(txt),
      _ => U.err_step("EMPTY_CLUE", "Write a clue first.", "Escribe una pista primero.", T.GS_ClueBabble{prompts, entries, votes, cursor, kv}, players, "describe", round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => U.if_lazy(T.GameStep, is_secret,
        _ => U.err_step("SECRET_IN_CLUE", "Do not send the secret word as a clue!", "¡No envíes la palabra secreta como pista!", T.GS_ClueBabble{prompts, entries, votes, cursor, kv}, players, "describe", round, total_rounds, timer_ms, timer_total_ms, seed),
        _ => commit_add_clue(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, pid, txt)
      )
    )
  )

def finish_guess(is_match: Bool, prompts: List<&2, T.PromptRef>, entries2: List<&2, T.Entry>, votes: List<&2, T.VoteRec>, +cursor: U32, +kv2: List<&2, T.KV>, players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +pres_id: String, +pname: String) -> T.GameStep:
  match is_match:
    case True{}:
      +lg_id = U.kv_get(kv2, "last_guesser_id", "")
      +lg_nm = U.kv_get(kv2, "last_guesser_name", "")
      +has_assist = Bool.and(U.bool_not(String.is_empty(lg_id)), U.bool_not(String.eq(lg_id, pid)))
      +spd = U.u32_min(400, U32.div(U32.mul(timer_ms, 400), t_describe()))
      +p1 = U.add_score(players, pid, U32.add(pts_guesser(), spd))
      +p2 = U.add_score(p1, pres_id, pts_presenter())
      +p3 = U.if_lazy(List<&2, T.Player>, has_assist, _ => U.add_score(p2, lg_id, 250), _ => p2)
      +kv3 = U.kv_set_u32(U.kv_set(kv2, "assist_name", U.pick_str(has_assist, lg_nm, "")), "speed_bonus", spd)
      to_reveal(prompts, entries2, votes, cursor, kv3, p3, round, total_rounds, seed, lang, pname)
    case False{}:
      +kv3 = U.kv_set(U.kv_set(kv2, "last_guesser_id", pid), "last_guesser_name", pname)
      U.ok_step(T.GS_ClueBabble{prompts, entries2, votes, cursor, kv3}, players, "describe", round, total_rounds, timer_ms, timer_total_ms, seed)

def commit_guess(+prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +pres_id: String, +txt: String) -> T.GameStep:
  +secret = U.prompt_text(get_prompt_at(prompts, cursor), lang)
  +is_match = guess_matches_secret(txt, secret)
  +seq = U32.add(U.kv_get_u32(kv, "seq", 0), 1)
  +kv2 = U.kv_set_u32(kv, "seq", seq)
  +pname = U.player_name(players, pid)
  +ent = {T.EntryRec{"g" ++ U32.show(seq), pid, round, txt, pname, seq, False{}} : T.Entry}
  finish_guess(is_match, prompts, Con{ent, entries}, votes, cursor, kv2, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, pres_id, pname)

def handle_guess(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +payload: J.JVal) -> T.GameStep:
  +pres_id = U.kv_get(kv, "presenter_id", player_id_at_mod(players, U.u32_sub_sat(round, 1)))
  +txt = String.take(String.trim(J.get_str(payload, "text", "")), 80n)
  U.if_lazy(T.GameStep, String.eq(pid, pres_id),
    _ => U.err_step("PRESENTER_CANNOT_GUESS", "The presenter cannot guess.", "Quien presenta no puede adivinar.", T.GS_ClueBabble{prompts, entries, votes, cursor, kv}, players, "describe", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, String.is_empty(txt),
      _ => U.err_step("EMPTY_GUESS", "Type a guess first.", "Escribe una respuesta primero.", T.GS_ClueBabble{prompts, entries, votes, cursor, kv}, players, "describe", round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => commit_guess(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, pres_id, txt)
    )
  )

def handle_temp_cue(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String, +payload: J.JVal) -> T.GameStep:
  +pres_id = U.kv_get(kv, "presenter_id", player_id_at_mod(players, U.u32_sub_sat(round, 1)))
  +tp = String.to_lower(String.trim(J.get_str(payload, "temp", "")))
  +next_seq = U32.add(U.kv_get_u32(kv, "temp_seq", 0), 1)
  +kv2 = U.kv_set_u32(U.kv_set(kv, "temp_cue", tp), "temp_seq", next_seq)
  U.if_lazy(T.GameStep, U.bool_not(String.eq(pid, pres_id)),
    _ => U.err_step("NOT_PRESENTER", "Only the presenter can send temperature hints.", "Solo quien presenta puede enviar pistas de cercanía.", T.GS_ClueBabble{prompts, entries, votes, cursor, kv}, players, "describe", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, U.bool_not(is_valid_temp_cue(tp)),
      _ => U.err_step("BAD_TEMP", "Choose hot, close, or cold.", "Elige caliente, tibio o frío.", T.GS_ClueBabble{prompts, entries, votes, cursor, kv}, players, "describe", round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => U.ok_step(T.GS_ClueBabble{prompts, entries, votes, cursor, kv2}, players, "describe", round, total_rounds, timer_ms, timer_total_ms, seed)))

def handle_refresh_bank(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +pid: String) -> T.GameStep:
  +pres_id = U.kv_get(kv, "presenter_id", player_id_at_mod(players, U.u32_sub_sat(round, 1)))
  +refs = U.kv_get_u32(kv, "refreshes", 0)
  +kv2 = U.kv_set_u32(kv, "refreshes", U32.add(refs, 1))
  U.if_lazy(T.GameStep, U.bool_not(String.eq(pid, pres_id)),
    _ => U.err_step("NOT_PRESENTER", "Only the presenter can refresh the word bank.", "Solo quien presenta puede cambiar las palabras.", T.GS_ClueBabble{prompts, entries, votes, cursor, kv}, players, "describe", round, total_rounds, timer_ms, timer_total_ms, seed),
    _ => U.if_lazy(T.GameStep, U32.is_ge(refs, 3),
      _ => U.err_step("NO_REFRESHES", "No refreshes left this round.", "No quedan cambios en esta ronda.", T.GS_ClueBabble{prompts, entries, votes, cursor, kv}, players, "describe", round, total_rounds, timer_ms, timer_total_ms, seed),
      _ => U.ok_step(T.GS_ClueBabble{prompts, entries, votes, cursor, kv2}, players, "describe", round, total_rounds, timer_ms, timer_total_ms, seed)
    )
  )

def dispatch_action(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +votes: List<&2, T.VoteRec>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang, +pid: String, +kind: String, +payload: J.JVal) -> T.GameStep:
  U.if_lazy(T.GameStep, String.eq(kind, "skip_timer"),
    _ => advance_phase(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, seed, lang),
    _ => U.if_lazy(T.GameStep, Bool.and(String.eq(phase, "describe"), String.eq(kind, "add_clue")),
      _ => handle_add_clue(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, payload),
      _ => U.if_lazy(T.GameStep, Bool.and(String.eq(phase, "describe"), String.eq(kind, "guess")),
        _ => handle_guess(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, payload),
        _ => U.if_lazy(T.GameStep, Bool.and(String.eq(phase, "describe"), String.eq(kind, "temp_cue")),
          _ => handle_temp_cue(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, pid, payload),
          _ => U.if_lazy(T.GameStep, Bool.and(String.eq(phase, "describe"), String.eq(kind, "refresh_bank")),
            _ => handle_refresh_bank(prompts, entries, votes, cursor, kv, players, round, total_rounds, timer_ms, timer_total_ms, seed, pid),
            _ => U.err_step("BAD_ACTION", "Action not allowed right now.", "Acción no permitida ahora.", T.GS_ClueBabble{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)
          )
        )
      )
    )
  )

def on_action(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, lang: T.Lang, pid: String, kind: String, payload: J.JVal) -> T.GameStep:
  match state:
    case T.GS_ClueBabble{prompts, entries, votes, cursor, kv}:
      dispatch_action(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case _:
      U.noop_step(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)

# --- Tick handler ---
def tick_go(is_active: Bool, hit_zero: Bool, prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, votes: List<&2, T.VoteRec>, +cursor: U32, kv: List<&2, T.KV>, players: List<&2, T.Player>, +phase: String, +round: U32, +total_rounds: U32, +next_ms: U32, +timer_ms: U32, +timer_total_ms: U32, +seed: U32, +lang: T.Lang) -> T.GameStep:
  match is_active hit_zero:
    case False{} _:
      U.noop_step(T.GS_ClueBabble{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)
    case True{} True{}:
      advance_phase(prompts, entries, votes, cursor, kv, players, phase, round, total_rounds, seed, lang)
    case True{} False{}:
      U.noop_step(T.GS_ClueBabble{prompts, entries, votes, cursor, kv}, players, phase, round, total_rounds, next_ms, timer_total_ms, seed)

def on_tick(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, lang: T.Lang, dt_ms: U32) -> T.GameStep:
  match state:
    case T.GS_ClueBabble{prompts, entries, votes, cursor, kv}:
      +p = phase
      +tm = timer_ms
      +is_active = Bool.and(U.bool_not(String.eq(p, "gameover")), U32.is_gt(tm, 0))
      +next_ms = U.u32_sub_sat(tm, dt_ms)
      tick_go(is_active, U32.is_zero(next_ms), prompts, entries, votes, cursor, kv, players, p, round, total_rounds, next_ms, tm, timer_total_ms, seed, lang)
    case _:
      U.noop_step(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)

# --- JSON View rendering ---
def secret_if_presenter(show: Bool, p: T.PromptRef, +lang: T.Lang) -> String:
  match show:
    case True{}: U.prompt_text(p, lang)
    case False{}: ""

def render_describe(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +lang: T.Lang, is_tv: Bool, +viewer_id: String) -> String:
  +pres_id = U.kv_get(kv, "presenter_id", player_id_at_mod(players, U.u32_sub_sat(round, 1)))
  +is_pres = Bool.and(U.bool_not(is_tv), Bool.and(U.bool_not(String.is_empty(viewer_id)), String.eq(viewer_id, pres_id)))
  +cur_p = get_prompt_at(prompts, cursor)
  # STRICT PRIVACY: secret_word ONLY emitted when viewer_id == presenter_id and is_tv == False
  +secret_word = secret_if_presenter(is_pres, cur_p, lang)
  +category = U.prompt_sub(cur_p, lang)
  +refs = U.kv_get_u32(kv, "refreshes", 0)
  +wbank = U.if_lazy(List<&2, String>, U32.is_zero(refs),
    _ => U.split_pipe(U.prompt_extra(cur_p, lang)),
    _ => fresh_word_pool(U.u32_sub_sat(refs, 1), lang))
  J.obj([
    J.field_str("presenter_id", pres_id),
    J.field_str("presenter_name", U.player_name(players, pres_id)),
    J.field_bool("is_presenter", is_pres),
    J.field_str("category", category),
    J.field_str("secret_word", secret_word),
    J.field_str("temp_cue", U.kv_get(kv, "temp_cue", "")),
    J.field_u32("temp_seq", U.kv_get_u32(kv, "temp_seq", 0)),
    J.field("templates", J.str_list(clue_templates(lang))),
    J.field("word_bank", J.str_list(wbank)),
    J.field_u32("refreshes_left", U.u32_sub_sat(3, refs)),
    J.field("clues", J.str_list(collect_clues(entries, round))),
    J.field("guesses", J.arr(collect_guesses(entries, round)))
  ])

def render_reveal(+prompts: List<&2, T.PromptRef>, entries: List<&2, T.Entry>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +round: U32, +lang: T.Lang) -> String:
  +pres_id = U.kv_get(kv, "presenter_id", player_id_at_mod(players, U.u32_sub_sat(round, 1)))
  +secret = U.prompt_text(get_prompt_at(prompts, cursor), lang)
  +winner = U.kv_get(kv, "winner_name", "")
  +assist = U.kv_get(kv, "assist_name", "")
  +spd = U.kv_get_u32(kv, "speed_bonus", 0)
  J.obj([
    J.field_str("presenter_name", U.player_name(players, pres_id)),
    J.field_str("secret_word", secret),
    J.field_str("winner_name", winner),
    J.field_str("assist_name", assist),
    J.field_u32("speed_bonus", spd),
    J.field("clues", J.str_list(collect_clues(entries, round)))
  ])

def render_view_go(+prompts: List<&2, T.PromptRef>, +entries: List<&2, T.Entry>, +cursor: U32, +kv: List<&2, T.KV>, +players: List<&2, T.Player>, +phase: String, +round: U32, +lang: T.Lang, is_tv: Bool, +viewer_id: String) -> String:
  U.if_lazy(String, String.eq(phase, "describe"),
    _ => render_describe(prompts, entries, cursor, kv, players, round, lang, is_tv, viewer_id),
    _ => U.if_lazy(String, String.eq(phase, "reveal"),
      _ => render_reveal(prompts, entries, cursor, kv, players, round, lang),
      _ => U.render_scoreboard(players, U.lang_text(lang, "Clue Babble", "Clue Babble"), U.kv_get(kv, "last_note", ""))
    )
  )

def render_view(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, lang: T.Lang, is_tv: Bool, viewer_id: String) -> String:
  match state:
    case T.GS_ClueBabble{prompts, entries, _, cursor, kv}:
      render_view_go(prompts, entries, cursor, kv, players, phase, round, lang, is_tv, viewer_id)
    case _:
      U.render_scoreboard(players, U.lang_text(lang, "Clue Babble", "Clue Babble"), "")

def has_submitted(state: T.GameState, phase: String, pid: String) -> Bool:
  match state:
    case T.GS_ClueBabble{_, entries, _, _, kv}:
      +p = phase
      +r = U.kv_get_u32(kv, "round", 1)
      U.if_lazy(Bool, String.eq(p, "describe"),
        _ => U.has_entry_owner_slot(entries, pid, r),
        _ => False{})
    case _:
      False{}
