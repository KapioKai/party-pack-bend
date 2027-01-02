# src/ui_audio.bend — Pure Bend music director & deterministic SFX cue engine
import Base
import ./json.bend as J
import ./util.bend as U

def is_timed_interactive(+ph: String) -> Bool:
  U.bool_or_lazy(String.eq(ph, "write"), _ =>
    U.bool_or_lazy(String.eq(ph, "vote"), _ =>
      U.bool_or_lazy(String.eq(ph, "guess"), _ =>
        U.bool_or_lazy(String.eq(ph, "draw_champ"), _ =>
          U.bool_or_lazy(String.eq(ph, "draw_challenger"), _ =>
            U.bool_or_lazy(String.eq(ph, "create"), _ =>
              U.bool_or_lazy(String.eq(ph, "answer"), _ =>
                U.bool_or_lazy(String.eq(ph, "steal"), _ =>
                  U.bool_or_lazy(String.eq(ph, "active"), _ =>
                    U.bool_or_lazy(String.eq(ph, "place"), _ =>
                      U.bool_or_lazy(String.eq(ph, "decoy"), _ =>
                        U.bool_or_lazy(String.eq(ph, "clue"), _ => String.eq(ph, "describe")))))))))))))

def theme_name(+gid: String) -> String:
  U.if_lazy(String, String.eq(gid, "quip_clash"), _ => "quip_clash",
    _ => U.if_lazy(String, String.eq(gid, "bluffalo"), _ => "bluffalo",
      _ => U.if_lazy(String, String.eq(gid, "doodle_duel"), _ => "doodle_duel",
        _ => U.if_lazy(String, String.eq(gid, "vibe_scale"), _ => "vibe_scale",
          _ => U.if_lazy(String, String.eq(gid, "slide_sabotage"), _ => "slide_sabotage",
            _ => U.if_lazy(String, String.eq(gid, "clue_babble"), _ => "clue_babble",
              _ => U.if_lazy(String, String.eq(gid, "flea_market"), _ => "flea_market",
                _ => U.if_lazy(String, String.eq(gid, "housemate_chaos"), _ => "housemate_chaos",
                  _ => U.if_lazy(String, String.eq(gid, "sort_sprint"), _ => "sort_sprint",
                    _ => U.if_lazy(String, String.eq(gid, "chores_from_hell"), _ => "chores_from_hell",
                      _ => U.if_lazy(String, String.eq(gid, "dream_deck"), _ => "dream_deck",
                        _ => U.if_lazy(String, String.eq(gid, "maraton"), _ => "maraton",
                          _ => "lobby"))))))))))))

def base_bpm_for(+theme: String) -> U32:
  U.if_lazy(U32, String.eq(theme, "quip_clash"), _ => 118,
    _ => U.if_lazy(U32, String.eq(theme, "bluffalo"), _ => 106,
      _ => U.if_lazy(U32, String.eq(theme, "doodle_duel"), _ => 136,
        _ => U.if_lazy(U32, String.eq(theme, "vibe_scale"), _ => 112,
          _ => U.if_lazy(U32, String.eq(theme, "slide_sabotage"), _ => 122,
            _ => U.if_lazy(U32, String.eq(theme, "clue_babble"), _ => 114,
              _ => U.if_lazy(U32, String.eq(theme, "flea_market"), _ => 128,
                _ => U.if_lazy(U32, String.eq(theme, "housemate_chaos"), _ => 124,
                  _ => U.if_lazy(U32, String.eq(theme, "sort_sprint"), _ => 142,
                    _ => U.if_lazy(U32, String.eq(theme, "chores_from_hell"), _ => 146,
                      _ => U.if_lazy(U32, String.eq(theme, "dream_deck"), _ => 96,
                        _ => U.if_lazy(U32, String.eq(theme, "maraton"), _ => 132,
                          _ => 108))))))))))))

def swing_for(+theme: String) -> U32:
  U.if_lazy(U32, String.eq(theme, "lobby"), _ => 18,
    _ => U.if_lazy(U32, String.eq(theme, "quip_clash"), _ => 14,
      _ => U.if_lazy(U32, String.eq(theme, "bluffalo"), _ => 22,
        _ => U.if_lazy(U32, String.eq(theme, "flea_market"), _ => 26,
          _ => U.if_lazy(U32, String.eq(theme, "slide_sabotage"), _ => 16,
            _ => U.if_lazy(U32, String.eq(theme, "clue_babble"), _ => 12,
              _ => U.if_lazy(U32, String.eq(theme, "maraton"), _ => 10,
                _ => 0)))))))

def section_for(+ph: String) -> String:
  is_fan = U.bool_or_lazy(String.eq(ph, "scoreboard"), _ => String.eq(ph, "gameover"))
  is_ten = U.bool_or_lazy(String.eq(ph, "vote"), _ =>
    U.bool_or_lazy(String.eq(ph, "guess"), _ =>
      U.bool_or_lazy(String.eq(ph, "steal"), _ =>
        U.bool_or_lazy(String.eq(ph, "awards"), _ =>
          U.bool_or_lazy(String.eq(ph, "bid"), _ => String.eq(ph, "assign"))))))
  is_show = U.bool_or_lazy(String.eq(ph, "reveal"), _ =>
    U.bool_or_lazy(String.eq(ph, "present"), _ =>
      U.bool_or_lazy(String.eq(ph, "boomerang"), _ => String.eq(ph, "day_summary"))))
  is_gr = U.bool_or_lazy(String.eq(ph, "lobby"), _ => String.eq(ph, "pick_cat"))
  U.pick_str(is_fan, "fanfare",
    U.pick_str(is_ten, "tension",
      U.pick_str(is_show, "showdown",
        U.pick_str(is_gr, "groove", "think"))))

def energy_for(+sec: String) -> U32:
  U.if_lazy(U32, String.eq(sec, "hurry"), _ => 96,
    _ => U.if_lazy(U32, String.eq(sec, "showdown"), _ => 84,
      _ => U.if_lazy(U32, String.eq(sec, "fanfare"), _ => 90,
        _ => U.if_lazy(U32, String.eq(sec, "tension"), _ => 74,
          _ => U.if_lazy(U32, String.eq(sec, "think"), _ => 62,
            _ => 56)))))

def music_bpm_val(gid: String, +ph: String, round: U32, +timer_ms: U32) -> U32:
  +theme = U.pick_str(String.eq(ph, "lobby"), "lobby", theme_name(gid))
  +base = base_bpm_for(theme)
  +hurry = Bool.and(is_timed_interactive(ph), Bool.and(U32.is_gt(timer_ms, 0), U32.is_le(timer_ms, 10000)))
  +r_boost = U.pick_u32(U32.is_ge(round, 3), 4, 0)
  U.u32_clamp(U32.add(U32.add(base, r_boost), U.pick_u32(hurry, 16, 0)), 60, 180)

def audio_music_spec(+game_id: String, +phase: String, +round: U32, +timer_ms: U32, +_timer_total_ms: U32) -> String:
  +theme = U.pick_str(String.eq(phase, "lobby"), "lobby", theme_name(game_id))
  +hurry = Bool.and(is_timed_interactive(phase), Bool.and(U32.is_gt(timer_ms, 0), U32.is_le(timer_ms, 10000)))
  +sec = U.pick_str(hurry, "hurry", section_for(phase))
  +bpm = music_bpm_val(game_id, phase, round, timer_ms)
  +energy = energy_for(sec)
  +swing = swing_for(theme)
  +key_shift = U.pick_u32(hurry, 2, U.pick_u32(U32.is_ge(round, 3), 1, 0))
  J.obj([
    J.field_str("theme", theme),
    J.field_str("section", sec),
    J.field_u32("bpm", bpm),
    J.field_u32("energy", energy),
    J.field_u32("swing", swing),
    J.field_u32("key_shift", key_shift)
  ])

# --- Deterministic game-specific transition SFX cues ---
def push_cue_if(cond: Bool, cue: String, rest: List<&2, String>) -> List<&2, String>:
  match cond:
    case True{}: Con{cue, rest}
    case False{}: rest

def reveal_cue_for(+gid: String, +next_v: J.JVal) -> String:
  +outcome = J.get_str(next_v, "outcome", "")
  U.if_lazy(String, String.eq(gid, "quip_clash"),
    _ => U.if_lazy(String, J.get_bool(next_v, "is_jinx", False{}),
      _ => "ignorancia_trombone",
      _ => U.if_lazy(String, J.get_bool(next_v, "is_sweep", False{}),
        _ => "quiplash_fanfare",
        _ => U.pick_str(J.get_bool(next_v, "upset_bonus", False{}), "tag_in_roar", "quip_slam"))),
    _ => U.if_lazy(String, String.eq(gid, "bluffalo"),
      _ => U.pick_str(J.get_bool(next_v, "all_fooled", False{}), "bluff_boing", "truth_choir"),
      _ => U.if_lazy(String, String.eq(gid, "doodle_duel"),
        _ => U.pick_str(J.get_bool(next_v, "underdog_won", False{}), "tag_in_roar", "wrestling_bell"),
        _ => U.if_lazy(String, String.eq(gid, "vibe_scale"),
          _ => U.pick_str(J.get_bool(next_v, "bullseye_hit", False{}), "medal_gold", "dial_sweep"),
          _ => U.if_lazy(String, String.eq(gid, "slide_sabotage"),
            _ => "projector_click",
            _ => U.if_lazy(String, String.eq(gid, "clue_babble"),
              _ => "clue_chime",
              _ => U.if_lazy(String, String.eq(gid, "flea_market"),
                _ => "gavel_bang",
                _ => U.if_lazy(String, String.eq(gid, "housemate_chaos"),
                  _ => "boomerang_whoosh",
                  _ => U.if_lazy(String, String.eq(gid, "sort_sprint"),
                    _ => "sort_streak",
                    _ => U.if_lazy(String, String.eq(gid, "chores_from_hell"),
                      _ => "chore_ding",
                      _ => U.if_lazy(String, String.eq(gid, "dream_deck"),
                        _ => "dream_harp",
                        _ => U.if_lazy(String, String.eq(gid, "maraton"),
                          _ => U.pick_str(String.eq(outcome, "ignorancia"), "ignorancia_trombone",
                            U.pick_str(String.eq(outcome, "stolen"), "steal_siren", "maraton_trumpet")),
                          _ => "quip_slam"))))))))))))

def phase_cue_for(+prev_gid: String, +gid: String, +prev_ph: String, +ph: String, +next_v: J.JVal) -> String:
  +started = Bool.and(String.eq(prev_gid, "lobby"), U.bool_not(String.eq(gid, "lobby")))
  U.if_lazy(String, started,
    _ => "game_start_sting",
    _ => U.if_lazy(String, String.eq(ph, "gameover"),
      _ => "podium_fanfare",
      _ => U.if_lazy(String, String.eq(ph, "scoreboard"),
        _ => "quiplash_fanfare",
        _ => U.if_lazy(String, String.eq(ph, "steal"),
          _ => "steal_siren",
          _ => U.if_lazy(String, Bool.or(String.eq(ph, "reveal"), Bool.or(String.eq(ph, "boomerang"), String.eq(ph, "day_summary"))),
            _ => reveal_cue_for(gid, next_v),
            _ => U.if_lazy(String, Bool.or(String.eq(ph, "vote"), Bool.or(String.eq(ph, "guess"), String.eq(ph, "awards"))),
              _ => U.pick_str(Bool.and(String.eq(gid, "doodle_duel"), String.eq(ph, "vote")), "wrestling_bell", "vote_pop"),
              _ => U.if_lazy(String, Bool.and(String.eq(gid, "slide_sabotage"), String.eq(ph, "present")),
                _ => "projector_click",
                _ => U.if_lazy(String, String.eq(ph, "buzzer"),
                  _ => "buzzer_horn",
                  _ => ""))))))))

def audio_transition_cues(+prev_json: String, +next_json: String) -> String:
  U.if_lazy(String, String.eq(prev_json, next_json),
    _ => "[]",
    _ =>
      +pr = J.parse(prev_json)
      +nr = J.parse(next_json)
      +prev_gid = J.get_str(pr, "game_id", "lobby")
      +gid = J.get_str(nr, "game_id", "lobby")
      +prev_ph = J.get_str(pr, "phase", "lobby")
      +ph = J.get_str(nr, "phase", "lobby")
      +prev_pc = U.list_len_u32(J.JVal, J.get_arr(pr, "players"))
      +next_pc = U.list_len_u32(J.JVal, J.get_arr(nr, "players"))
      +pv = J.get_obj(pr, "view")
      +nv = J.get_obj(nr, "view")
      +ph_changed = Bool.or(U.bool_not(String.eq(prev_ph, ph)), U.bool_not(String.eq(prev_gid, gid)))
      +pc_up = U32.is_gt(next_pc, prev_pc)
      +cheer_up = U32.is_gt(J.get_u32(nv, "cheers", 0), J.get_u32(pv, "cheers", 0))
      +groan_up = U32.is_gt(J.get_u32(nv, "groans", 0), J.get_u32(pv, "groans", 0))
      +selfish_up = U32.is_gt(J.get_u32(nv, "selfish_count", 0), J.get_u32(pv, "selfish_count", 0))
      +slide_up = U32.is_gt(J.get_u32(nv, "slide_num", 0), J.get_u32(pv, "slide_num", 0))
      +ph_cue = U.pick_str(ph_changed, phase_cue_for(prev_gid, gid, prev_ph, ph, nv), "")
      c1 = push_cue_if(selfish_up, "selfish_siren", Nil{})
      c2 = push_cue_if(groan_up, "crowd_groan", c1)
      c3 = push_cue_if(cheer_up, "crowd_cheer", c2)
      c4 = push_cue_if(Bool.and(U.bool_not(ph_changed), slide_up), "projector_click", c3)
      c5 = push_cue_if(Bool.and(pc_up, U.bool_not(ph_changed)), "player_join", c4)
      c6 = push_cue_if(U.bool_not(String.is_empty(ph_cue)), ph_cue, c5)
      J.str_list(c6))

def audio_action_cue(+kind: String, ok: Bool) -> String:
  match ok:
    case False{}: "error_bonk"
    case True{}:
      U.if_lazy(String, String.eq(kind, "submit"), _ => "submit_lock",
        _ => U.if_lazy(String, String.eq(kind, "vote"), _ => "vote_pop",
          _ => U.if_lazy(String, String.eq(kind, "like"), _ => "clue_chime",
            _ => U.if_lazy(String, String.eq(kind, "safety_quip"), _ => "bluff_boing",
              _ => U.if_lazy(String, String.eq(kind, "lie_for_me"), _ => "bluff_boing",
                _ => U.if_lazy(String, String.eq(kind, "tag_in"), _ => "tag_in_roar",
                  _ => U.if_lazy(String, String.eq(kind, "swap"), _ => "boomerang_whoosh",
                    _ => U.if_lazy(String, String.eq(kind, "refresh_bank"), _ => "projector_click",
                      _ => U.if_lazy(String, String.eq(kind, "next_slide"), _ => "projector_click",
                        _ => U.if_lazy(String, String.eq(kind, "save_pack"), _ => "chore_ding",
                          _ => U.if_lazy(String, String.eq(kind, "start_game"), _ => "game_start_sting",
                            _ => U.if_lazy(String, String.eq(kind, "select_game"), _ => "ui_tick",
                              _ => "ui_tap"))))))))))))
