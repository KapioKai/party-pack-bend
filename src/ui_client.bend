# src/ui_client.bend — Compiled client module exporting pure Bend UI, 3D stage, XSS, and cue helpers to web/ui_bend.mjs
import Base
import ./json.bend as J
import ./util.bend as U
import ./ui_layout.bend as L
import ./ui_scene3d.bend as S3

# --- Exported Layout & 3D Scene Helpers ---
def layout_css_vars(is_tv: Bool, vw: U32, vh: U32) -> String:
  L.layout_css_vars(is_tv, vw, vh)

def scene3d_state(state_json: String, vw: U32, vh: U32) -> String:
  S3.scene3d_json(state_json, vw, vh)

# --- XSS-safe HTML Escaping (universally provable zero raw '<' or '>') ---
def is_angle_code(+code: U32) -> Bool:
  Bool.or(U32.is_eq(code, 60), U32.is_eq(code, 62))

def has_raw_angle_step(hit: Bool, rest: Unit -> Bool) -> Bool:
  match hit:
    case True{}: True{}
    case False{}: rest(Unit{})

def has_raw_angle(s: String) -> Bool:
  match s:
    case SNil{}:
      False{}
    case SCon{Chr{code}, t}:
      has_raw_angle_step(is_angle_code(code), _ => has_raw_angle(t))

def esc_other_go(is_amp: Bool, is_dq: Bool, is_sq: Bool, c: U32, rest: String) -> String:
  match is_amp is_dq is_sq:
    case True{} _ _:
      SCon{Chr{38}, SCon{Chr{97}, SCon{Chr{109}, SCon{Chr{112}, SCon{Chr{59}, rest}}}}}
    case False{} True{} _:
      SCon{Chr{38}, SCon{Chr{113}, SCon{Chr{117}, SCon{Chr{111}, SCon{Chr{116}, SCon{Chr{59}, rest}}}}}}
    case False{} False{} True{}:
      SCon{Chr{38}, SCon{Chr{35}, SCon{Chr{51}, SCon{Chr{57}, SCon{Chr{59}, rest}}}}}
    case False{} False{} False{}:
      SCon{Chr{c}, rest}

def esc_html_go(is_lt: Bool, is_gt: Bool, is_amp: Bool, is_dq: Bool, is_sq: Bool, c: U32, rest: String) -> String:
  match is_lt is_gt:
    case True{} _:
      SCon{Chr{38}, SCon{Chr{108}, SCon{Chr{116}, SCon{Chr{59}, rest}}}}
    case False{} True{}:
      SCon{Chr{38}, SCon{Chr{103}, SCon{Chr{116}, SCon{Chr{59}, rest}}}}
    case False{} False{}:
      esc_other_go(is_amp, is_dq, is_sq, c, rest)

def html_escape_char(+code: U32, rest: String) -> String:
  esc_html_go(
    U32.is_eq(code, 60),
    U32.is_eq(code, 62),
    U32.is_eq(code, 38),
    U32.is_eq(code, 34),
    U32.is_eq(code, 39),
    code,
    rest
  )

def html_escape(s: String) -> String:
  match s:
    case SNil{}:
      SNil{}
    case SCon{Chr{code}, t}:
      html_escape_char(code, html_escape(t))

# --- Drawing Payload Size Guard (<= 8000 UTF-8 bytes) ---
def drawing_within_limit(s: String) -> Bool:
  U32.is_le(U.utf8_byte_len(s), 8000)

# --- Anti-Reset Screen Key ---
def screen_key_parts(gid: String, phase: String, round: U32, my_sub: Bool, cursor: String, lang: String) -> String:
  lang ++ "|" ++ gid ++ "|" ++ phase ++ "|" ++ U32.show(round) ++ "|" ++ U.pick_str(my_sub, "sub1", "sub0") ++ "|" ++ cursor

def find_my_submitted_if(sub: Bool, rest: Unit -> Bool, hit: Bool) -> Bool:
  match hit:
    case True{}: sub
    case False{}: rest(Unit{})

def find_my_submitted(players: List<&2, J.JVal>, +my_pid: String) -> Bool:
  match players:
    case Nil{}:
      False{}
    case Con{+p, t}:
      id = J.get_str(p, "id", "")
      sub = J.get_bool(p, "submitted", False{})
      find_my_submitted_if(sub, _ => find_my_submitted(t, my_pid), String.eq(id, my_pid))

def bool_eq(a: Bool, b: Bool) -> Bool:
  match a b:
    case True{} True{}: True{}
    case False{} False{}: True{}
    case _ _: False{}

def scalar_bool_go(+jv: J.JVal) -> String:
  +b = J.as_bool(jv, False{})
  +b2 = J.as_bool(jv, True{})
  U.pick_str(bool_eq(b, b2), U.pick_str(b, "1", "0"), "")

def scalar_u32_go(+jv: J.JVal) -> String:
  +u = J.as_u32(jv, 4294967295)
  U.if_lazy(String, U32.is_eq(u, 4294967295), _ => scalar_bool_go(jv), _ => U32.show(u))

def scalar_or_empty(+jv: J.JVal) -> String:
  +s = J.as_str(jv, "__NO_STR__")
  U.if_lazy(String, String.eq(s, "__NO_STR__"), _ => scalar_u32_go(jv), _ => s)

def append_key_part(+acc: String, +tag: String, +val: String) -> String:
  U.pick_str(
    String.is_empty(val),
    acc,
    U.pick_str(String.is_empty(acc), tag ++ ":" ++ val, acc ++ ";" ++ tag ++ ":" ++ val)
  )

def add_field_cursor(+acc: String, +v: J.JVal, +key: String, +tag: String) -> String:
  U.pick_str(
    J.has(v, key),
    append_key_part(acc, tag, scalar_or_empty(J.get(v, key))),
    acc
  )

def extract_view_cursor(+v: J.JVal) -> String:
  c1 = add_field_cursor("", v, "cursor", "c")
  c2 = add_field_cursor(c1, v, "slot", "sl")
  +task = J.get_obj(v, "my_task")
  c3 = add_field_cursor(c2, task, "id", "tk")
  c4 = add_field_cursor(c3, v, "slide_num", "sn")
  c5 = add_field_cursor(c4, v, "swapped", "sw")
  c6 = add_field_cursor(c5, v, "haggled", "hg")
  c7 = add_field_cursor(c6, v, "role", "rl")
  c8 = add_field_cursor(c7, v, "is_presenter", "ip")
  c9 = add_field_cursor(c8, v, "is_assistant", "ia")
  +c10 = add_field_cursor(c9, v, "is_storyteller", "ist")
  U.pick_str(String.is_empty(c10), "0", c10)

def screen_key(state_json: String, my_pid: String) -> String:
  +root = J.parse(state_json)
  gid = J.get_str(root, "game_id", "lobby")
  phase = J.get_str(root, "phase", "lobby")
  round = J.get_u32(root, "round", 0)
  lang = J.get_str(root, "lang", "en")
  my_sub = find_my_submitted(J.get_arr(root, "players"), my_pid)
  cursor = extract_view_cursor(J.get_obj(root, "view"))
  screen_key_parts(gid, phase, round, my_sub, cursor, lang)

# --- Web Audio SFX Cues ---
def phase_sfx_cue(+next_phase: String) -> String:
  is_fanfare = String.eq(next_phase, "gameover")
  is_reveal = U.bool_or_lazy(String.eq(next_phase, "reveal"), _ =>
    U.bool_or_lazy(String.eq(next_phase, "boomerang"), _ => String.eq(next_phase, "day_summary")))
  is_buzzer = U.bool_or_lazy(String.eq(next_phase, "buzzer"), _ =>
    U.bool_or_lazy(String.eq(next_phase, "timeout"), _ => String.eq(next_phase, "alarm")))
  is_tick = U.bool_or_lazy(String.eq(next_phase, "scoreboard"), _ =>
    U.bool_or_lazy(String.eq(next_phase, "vote"), _ => String.eq(next_phase, "guess")))
  U.pick_str(is_fanfare, "fanfare",
    U.pick_str(is_reveal, "reveal",
      U.pick_str(is_buzzer, "buzzer",
        U.pick_str(is_tick, "tick", ""))))

def sfx_cue(+prev_phase: String, +next_phase: String, +prev_players: U32, +next_players: U32) -> String:
  phase_changed = U.bool_not(String.eq(prev_phase, next_phase))
  U.pick_str(
    phase_changed,
    phase_sfx_cue(next_phase),
    U.pick_str(U32.is_gt(next_players, prev_players), "join", "")
  )

# --- Bilingual EN / es-MX Host Speech ---
def first_nonempty(+a: String, b: String) -> String:
  U.pick_str(String.is_empty(a), b, a)

def speech_for_phase(+phase: String, +is_es: Bool, +winner: String, +line: String) -> String:
  is_over = String.eq(phase, "gameover")
  is_sb = String.eq(phase, "scoreboard")
  is_rev = U.bool_or_lazy(String.eq(phase, "reveal"), _ =>
    U.bool_or_lazy(String.eq(phase, "boomerang"), _ => String.eq(phase, "day_summary")))
  is_vote = U.bool_or_lazy(String.eq(phase, "vote"), _ =>
    U.bool_or_lazy(String.eq(phase, "guess"), _ =>
      U.bool_or_lazy(String.eq(phase, "bid"), _ =>
        U.bool_or_lazy(String.eq(phase, "assign"), _ => String.eq(phase, "place")))))
  is_write = U.bool_or_lazy(String.eq(phase, "write"), _ =>
    U.bool_or_lazy(String.eq(phase, "create"), _ =>
      U.bool_or_lazy(String.eq(phase, "draw"), _ =>
        U.bool_or_lazy(String.eq(phase, "draw_champ"), _ =>
          U.bool_or_lazy(String.eq(phase, "draw_challenger"), _ =>
            U.bool_or_lazy(String.eq(phase, "sabotage"), _ =>
              U.bool_or_lazy(String.eq(phase, "describe"), _ =>
                U.bool_or_lazy(String.eq(phase, "clue"), _ =>
                  U.bool_or_lazy(String.eq(phase, "decoy"), _ => String.eq(phase, "prep"))))))))))
  is_lobby = String.eq(phase, "lobby")
  over_msg = U.pick_str(
    is_es,
    U.pick_str(String.is_empty(winner), "¡Fin del juego! ¡Gran partida!", "¡Fin del juego! ¡Felicidades, " ++ winner ++ "!"),
    U.pick_str(String.is_empty(winner), "Game over! Great match!", "Game over! Congrats, " ++ winner ++ "!")
  )
  sb_msg = U.pick_str(is_es, "¡Veamos el marcador!", "Time for the scoreboard!")
  rev_msg = U.pick_str(
    is_es,
    U.pick_str(String.is_empty(line), "¡Momento de la verdad!", "¡Momento de la verdad! " ++ line),
    U.pick_str(String.is_empty(line), "Big reveal!", "Big reveal! " ++ line)
  )
  vote_msg = U.pick_str(
    is_es,
    U.pick_str(String.is_empty(line), "¡Hora de votar!", "¡Hora de votar! " ++ line),
    U.pick_str(String.is_empty(line), "Time to vote!", "Time to vote! " ++ line)
  )
  write_msg = U.pick_str(
    is_es,
    U.pick_str(String.is_empty(line), "¡Tomen sus teléfonos y envíen su respuesta!", line),
    U.pick_str(String.is_empty(line), "Grab your phones and send your answer!", line)
  )
  lobby_msg = U.pick_str(is_es, "¡Escanea el código QR para unirte a la fiesta!", "Scan the QR code to join the party!")
  U.pick_str(is_over, over_msg,
    U.pick_str(is_sb, sb_msg,
      U.pick_str(is_rev, rev_msg,
        U.pick_str(is_vote, vote_msg,
          U.pick_str(is_write, write_msg,
            U.pick_str(is_lobby, lobby_msg, ""))))))

def host_speech(state_json: String) -> String:
  +root = J.parse(state_json)
  +phase = J.get_str(root, "phase", "lobby")
  lang = J.get_str(root, "lang", "en")
  is_es = String.starts_with(String.to_lower(lang), "es")
  +v = J.get_obj(root, "view")
  winner = J.get_str(v, "winner_name", "")
  is_rev = String.eq(phase, "reveal")
  secret_fb = U.pick_str(is_rev, J.get_str(v, "secret_word", ""), "")
  is_clue_ph = U.bool_or_lazy(String.eq(phase, "decoy"), _ =>
    U.bool_or_lazy(String.eq(phase, "vote"), _ => String.eq(phase, "reveal")))
  clue_fb = U.pick_str(is_clue_ph, J.get_str(v, "clue", ""), "")
  line = first_nonempty(
    J.get_str(v, "prompt", ""),
    first_nonempty(
      J.get_str(v, "title", ""),
      first_nonempty(clue_fb, secret_fb)
    )
  )
  speech_for_phase(phase, is_es, winner, line)
