# PROOF.bend — Machine-checked proofs for all claims in LAWS.bend
import Base
import ./LAWS.bend as Laws
import ./src/util.bend as U
import ./src/ui_client.bend as C

# --- 1. Viewport & Non-Overlapping UI Proofs ---

def Laws.tv_1280x720_valid():
  {==}

def Laws.tv_1920x1080_valid():
  {==}

def Laws.phone_390x844_valid():
  {==}

def Laws.phone_360x640_valid():
  {==}

def Laws.phone_430x932_valid():
  {==}

def Laws.phone_touch_min_48():
  {==}

def Laws.split_v_disjoint_sample():
  {==}

def Laws.split_h_disjoint_sample():
  {==}

# --- 2. 3D Three.js Stage Pedestal Non-Overlap Proofs ---

def Laws.pedestals_4p_no_overlap():
  {==}

def Laws.pedestals_8p_no_overlap():
  {==}

def Laws.pedestals_all_counts_no_overlap():
  {==}

# --- 3. Universal XSS / Safe Rendering Proof ---

def esc_other_no_angle(
  is_amp: Bool,
  is_dq: Bool,
  is_sq: Bool,
  +code: U32,
  -rest: String,
  e_not_angle: {C.is_angle_code(code) == False{} : Bool},
  ih: {C.has_raw_angle(rest) == False{} : Bool}
) -> {C.has_raw_angle(C.esc_other_go(is_amp, is_dq, is_sq, code, rest)) == False{} : Bool}:
  match is_amp is_dq is_sq:
    case True{} _ _:
      ih
    case False{} True{} _:
      ih
    case False{} False{} True{}:
      ih
    case False{} False{} False{}:
      e_sym = Equal.sym(Bool, C.is_angle_code(code), False{}, e_not_angle)
      %e_sym : {C.has_raw_angle_step(_, _ => C.has_raw_angle(rest)) == False{} : Bool}
      ih

def esc_html_no_angle(
  +is_lt: Bool,
  +is_gt: Bool,
  is_amp: Bool,
  is_dq: Bool,
  is_sq: Bool,
  +code: U32,
  -rest: String,
  e_lt: {U32.is_eq(code, 60) == is_lt : Bool},
  e_gt: {U32.is_eq(code, 62) == is_gt : Bool},
  ih: {C.has_raw_angle(rest) == False{} : Bool}
) -> {C.has_raw_angle(C.esc_html_go(is_lt, is_gt, is_amp, is_dq, is_sq, code, rest)) == False{} : Bool}:
  match is_lt is_gt e_lt e_gt:
    case True{} _ _ _:
      ih
    case False{} True{} _ _:
      ih
    case False{} False{} el eg:
      e_angle = Equal.trans(
        Bool,
        Bool.or(U32.is_eq(code, 60), U32.is_eq(code, 62)),
        Bool.or(False{}, U32.is_eq(code, 62)),
        False{},
        Equal.cong(Bool, Bool, x => Bool.or(x, U32.is_eq(code, 62)), U32.is_eq(code, 60), False{}, el),
        eg
      )
      esc_other_no_angle(is_amp, is_dq, is_sq, code, rest, e_angle, ih)

def Laws.html_escape_no_raw_angle(s):
  match s:
    case SNil{}:
      {==}
    case SCon{Chr{+code}, +t}:
      esc_html_no_angle(
        U32.is_eq(code, 60),
        U32.is_eq(code, 62),
        U32.is_eq(code, 38),
        U32.is_eq(code, 34),
        U32.is_eq(code, 39),
        code,
        C.html_escape(t),
        {==},
        {==},
        Laws.html_escape_no_raw_angle(t)
      )

# --- 4. Anti-Reset Input Stability & Payload Guard Proofs ---

def Laws.screen_key_deterministic():
  {==}

def Laws.screen_key_distinguishes_phase():
  {==}

def Laws.drawing_limit_rejects_oversize():
  {==}

# --- 5. Universal Logic & Arithmetic Proofs ---

def absurd(-A: Type, e: Empty) -> A:
  match e:

def cmp_not_eq_t(c: Cmp) -> Type:
  match c:
    case EQ{}: Empty
    case LT{}: Unit
    case GT{}: Unit

def cmp_not_gt_t(c: Cmp) -> Type:
  match c:
    case GT{}: Empty
    case LT{}: Unit
    case EQ{}: Unit

def lt_ne_eq(e: {LT{} == EQ{} : Cmp}) -> Empty:
  %e : cmp_not_eq_t(_)
  Unit{}

def gt_ne_eq(e: {GT{} == EQ{} : Cmp}) -> Empty:
  %e : cmp_not_eq_t(_)
  Unit{}

def lt_ne_gt(e: {LT{} == GT{} : Cmp}) -> Empty:
  %e : cmp_not_gt_t(_)
  Unit{}

def eq_ne_gt(e: {EQ{} == GT{} : Cmp}) -> Empty:
  %e : cmp_not_gt_t(_)
  Unit{}

def word_cmp_zero_eq_fin(
  -p: Nat,
  +b: Bool,
  -t: Word(p),
  tc: Cmp,
  etc: {tc == Word.cmp(p, Word.zero(p), t) : Cmp},
  e1: {Word.cmp.fin(False{}, b, tc) == EQ{} : Cmp},
  ih: {Word.cmp(p, Word.zero(p), t) == EQ{} : Cmp} -> {t == Word.zero(p) : Word(p)}
) -> {WCon{b, t} == WCon{False{}, Word.zero(p)} : Word(1n+p)}:
  match b tc etc e1:
    case _ LT{} _ e_bad:
      absurd({WCon{b, t} == WCon{False{}, Word.zero(p)} : Word(1n+p)}, lt_ne_eq(e_bad))
    case _ GT{} _ e_bad:
      absurd({WCon{b, t} == WCon{False{}, Word.zero(p)} : Word(1n+p)}, gt_ne_eq(e_bad))
    case True{} EQ{} _ e_bad:
      absurd({WCon{True{}, t} == WCon{False{}, Word.zero(p)} : Word(1n+p)}, lt_ne_eq(e_bad))
    case False{} EQ{} e_eq _:
      ht = ih(Equal.sym(Cmp, EQ{}, Word.cmp(p, Word.zero(p), t), e_eq))
      %ht : {WCon{False{}, t} == WCon{False{}, _} : Word(1n+p)}
      {==}

def word_cmp_zero_eq(+n: Nat, +w: Word(n), e: {Word.cmp(n, Word.zero(n), w) == EQ{} : Cmp}) -> {w == Word.zero(n) : Word(n)}:
  match n w e:
    case 0n WNil{} _:
      {==}
    case 1n+p WCon{b, t} e1:
      word_cmp_zero_eq_fin(p, b, t, Word.cmp(p, Word.zero(p), t), {==}, e1, e_t => word_cmp_zero_eq(p, t, e_t))

def word_cmp_zero_not_gt_fin(
  -p: Nat,
  +b: Bool,
  -t: Word(p),
  tc: Cmp,
  etc: {tc == Word.cmp(p, Word.zero(p), t) : Cmp},
  e1: {Word.cmp.fin(False{}, b, tc) == GT{} : Cmp},
  ih: {Word.cmp(p, Word.zero(p), t) == GT{} : Cmp} -> Empty
) -> Empty:
  match b tc etc e1:
    case _ LT{} _ e_bad:
      lt_ne_gt(e_bad)
    case False{} EQ{} _ e_bad:
      eq_ne_gt(e_bad)
    case True{} EQ{} _ e_bad:
      lt_ne_gt(e_bad)
    case _ GT{} e_gt _:
      ih(Equal.sym(Cmp, GT{}, Word.cmp(p, Word.zero(p), t), e_gt))

def word_cmp_zero_not_gt(+n: Nat, +w: Word(n), e: {Word.cmp(n, Word.zero(n), w) == GT{} : Cmp}) -> Empty:
  match n w e:
    case 0n WNil{} e0:
      eq_ne_gt(e0)
    case 1n+p WCon{b, t} e1:
      word_cmp_zero_not_gt_fin(p, b, t, Word.cmp(p, Word.zero(p), t), {==}, e1, e_t => word_cmp_zero_not_gt(p, t, e_t))

def pick_zero_sub_by_cmp(w: Word(32n), c: Cmp, ec: {Word.cmp(32n, Word.zero(32n), w) == c : Cmp}) -> {U.pick_u32(Cmp.is_ge(c), U32{Word.sub(32n, Word.zero(32n), w)}, 0) == 0 : U32}:
  match c ec:
    case LT{} _:
      {==}
    case EQ{} eq_c:
      ew = Equal.sym(Word(32n), w, Word.zero(32n), word_cmp_zero_eq(32n, w, eq_c))
      %ew : {U.pick_u32(True{}, U32{Word.sub(32n, Word.zero(32n), _)}, 0) == 0 : U32}
      {==}
    case GT{} gt_c:
      absurd({U.pick_u32(True{}, U32{Word.sub(32n, Word.zero(32n), w)}, 0) == 0 : U32}, word_cmp_zero_not_gt(32n, w, gt_c))

def Laws.timer_zero_saturates(dt):
  match dt:
    case U32{+w}:
      pick_zero_sub_by_cmp(w, Word.cmp(32n, Word.zero(32n), w), {==})

def pick_utf8_pos(b1: Bool, b2: Bool, b3: Bool) -> {U32.is_gt(U.pick_u32(b1, 1, U.pick_u32(b2, 2, U.pick_u32(b3, 3, 4))), 0) == True{} : Bool}:
  match b1 b2 b3:
    case True{} _ _: {==}
    case False{} True{} _: {==}
    case False{} False{} True{}: {==}
    case False{} False{} False{}: {==}

def Laws.char_utf8_len_pos(code):
  match code:
    case U32{+w}:
      pick_utf8_pos(U32.is_lt(U32{w}, 128), U32.is_lt(U32{w}, 2048), U32.is_lt(U32{w}, 65536))

def pick_utf8_le_4(b1: Bool, b2: Bool, b3: Bool) -> {U32.is_le(U.pick_u32(b1, 1, U.pick_u32(b2, 2, U.pick_u32(b3, 3, 4))), 4) == True{} : Bool}:
  match b1 b2 b3:
    case True{} _ _: {==}
    case False{} True{} _: {==}
    case False{} False{} True{}: {==}
    case False{} False{} False{}: {==}

def Laws.char_utf8_len_le_4(code):
  match code:
    case U32{+w}:
      pick_utf8_le_4(U32.is_lt(U32{w}, 128), U32.is_lt(U32{w}, 2048), U32.is_lt(U32{w}, 65536))

def pick_utf8_add0_pos(b1: Bool, b2: Bool, b3: Bool) -> {U32.is_gt(U32.add(0, U.pick_u32(b1, 1, U.pick_u32(b2, 2, U.pick_u32(b3, 3, 4)))), 0) == True{} : Bool}:
  match b1 b2 b3:
    case True{} _ _: {==}
    case False{} True{} _: {==}
    case False{} False{} True{}: {==}
    case False{} False{} False{}: {==}

def Laws.utf8_len_singleton_pos(c):
  match c:
    case Chr{+code}:
      pick_utf8_add0_pos(U32.is_lt(code, 128), U32.is_lt(code, 2048), U32.is_lt(code, 65536))

def Laws.utf8_len_bilingual_samples():
  {==}

def Laws.norm_text_bilingual_eq():
  {==}

def Laws.strip_article_es_en():
  {==}

# --- 6. Gameplay Zero-Secret-Leak Proofs ---

def Laws.bluffalo_write_hides_truth():
  {==}

def Laws.vibe_scale_tv_hides_target():
  {==}

def Laws.vibe_scale_guess_hides_target():
  {==}

def Laws.clue_babble_guesser_hides_secret():
  {==}

def Laws.clue_babble_tv_hides_secret():
  {==}

# --- 7. Asset Path Safety & Binary/Text Classification Proofs ---

def Laws.asset_route_blocks_traversal():
  {==}

def Laws.asset_route_classifies_media():
  {==}

def Laws.asset_dotdot_prefix_rejected(rest):
  {==}

def Laws.asset_double_slash_prefix_rejected(rest):
  {==}

# --- 8. Expanded Viewport, Asset, Privacy, Team & Bounds Proofs ---

def Laws.phone_412x890_valid():
  {==}

def Laws.tv_3840x2160_valid():
  {==}

def Laws.asset_route_rejects_backslash_and_null():
  {==}

def Laws.asset_route_rejects_dot_in_dir():
  {==}

def Laws.doodle_duel_challenger_hides_champ_drawing():
  {==}

def Laws.housemate_write_hides_other_traits():
  {==}

def Laws.chores_handoff_hides_owner_code():
  {==}

def Laws.chores_unknown_viewer_hides_partner_clue():
  {==}

def Laws.sort_sprint_team_assignment():
  {==}

def Laws.vibe_scale_clamp_bounds():
  {==}

def Laws.pedestal_height_bounded():
  {==}

# --- 9. Dream Deck (Dixit) Route, Privacy & Scoring Proofs ---

def Laws.dream_cards_route_safe():
  {==}

def Laws.dream_deck_clue_hides_other_hands():
  {==}

def Laws.dream_deck_decoy_hides_storyteller_card():
  {==}

def Laws.dream_deck_vote_hides_storyteller_owner():
  {==}

def Laws.dream_deck_scoring_all_guessed_storyteller_zero():
  {==}

def Laws.dream_deck_scoring_none_guessed_storyteller_zero():
  {==}

def Laws.dream_deck_scoring_partial_sweet_spot():
  {==}

# --- 10. Maratón & 32-Player Scaling Proofs ---

def Laws.maraton_scoring():
  {==}

def Laws.maraton_no_leak():
  {==}

def Laws.maraton_render_hides_secret():
  {==}

def Laws.maraton_normalize():
  {==}

def Laws.maraton_art_safe():
  {==}

def Laws.room_cap_32p():
  {==}

def Laws.dream_deck_rounds_32p():
  {==}

# --- 11. v4.0.0 2-Layer Canvas, Audio Director, Custom Studio, Last Lash & Lobby Sync Proofs ---

def Laws.canvas_fill_wider_than_contour():
  {==}

def Laws.canvas_v2_limit_enforced():
  {==}

def Laws.canvas_validate_v2_accepts_bg_only():
  {==}

def Laws.audio_all_12_games_valid_theme_and_bpm():
  {==}

def Laws.audio_hurry_accelerates_bpm():
  {==}

def Laws.audio_same_state_no_spurious_cues():
  {==}

def Laws.audio_action_cues_distinct():
  {==}

def Laws.custom_image_magic_validates_headers():
  {==}

def Laws.js_and_custom_media_routes_safe():
  {==}

def Laws.timer_mode_scaling_bounded():
  {==}

def Laws.quip_clash_last_lash_medal_order():
  {==}

def Laws.quip_clash_vote_hides_owner():
  {==}

def Laws.custom_pack_validator_rejects_bad_game():
  {==}

def Laws.last_lash_ballot_rejects_dupes():
  {==}

def Laws.screen_key_lobby_tracks_selected_game():
  {==}

def Laws.pack_id_safety_enforced():
  {==}

# --- 12. Sync, Leave & Normalized-Name Rejoin Proofs ---

def Laws.leave_lobby_removes_and_promotes_vip():
  {==}

def Laws.rejoin_by_normalized_name_finds_player():
  {==}

# --- 13. Clue Spiral Layout Proofs ---

def Laws.spiral_all_18_slots_in_bounds():
  {==}

def Laws.spiral_clears_center_hub():
  {==}

def Laws.spiral_descends_downward():
  {==}

# --- 14. Contrast Palette, TV Space-Fill & Adaptive Grid Proofs ---

def Laws.palette_all_worlds_wcag_aa():
  {==}

def Laws.palette_all_plaques_wcag_aaa():
  {==}

def Laws.tv_stage_utilization_ge_78pct():
  {==}

def Laws.tv_grid_non_overlapping_all_counts():
  {==}

def Laws.tv_adaptive_text_bounds():
  {==}

# --- 15. Large-Group Scaling & Slide Sabotage Roman Column Proofs ---

def Laws.scaling_mode_roundtrip():
  {==}

def Laws.scaling_clamp_and_recommend():
  {==}

def Laws.scaling_team_balance_2():
  {==}

def Laws.scaling_team_balance_4():
  {==}

def Laws.scaling_team_balance_6():
  {==}

def Laws.scaling_team_idx_oob_zero():
  {==}

def Laws.scaling_audience_cap_and_sum():
  {==}

def Laws.scaling_suggest_large_group_rules():
  {==}

def Laws.slide_column_tier_boundaries():
  {==}

def Laws.slide_column_clamp_bounds():
  {==}

def Laws.slide_sabotage_telemetry_fields():
  {==}

# --- 16. Maratón Accent Folding, Fuzzy Matching, Smart Pinning & Jury Proofs ---

def Laws.maraton_accent_case_norm():
  {==}

def Laws.maraton_fuzzy_positives():
  {==}

def Laws.maraton_fuzzy_negatives():
  {==}

def Laws.maraton_pin_last_option():
  {==}

def Laws.maraton_smart_perm_pins_slot3():
  {==}

def Laws.maraton_fuzzy_vote_no_leak():
  {==}

# --- 17. v7 Tutorials, Auto-Skip, Whole-Game Pause, Quip Jinx/Upset & Slide Off-The-Charts Proofs ---

def Laws.pause_majority_threshold():
  {==}

def Laws.tutorial_autoskip_rules():
  {==}

def Laws.game_bit_distinct():
  {==}

def Laws.quip_clash_jinx_norm():
  {==}

def Laws.quip_clash_upset_bonus_flag():
  {==}

def Laws.slide_column_off_the_charts_tier5():
  {==}

def Laws.slide_column_clamp_140():
  {==}

def Laws.slide_sabotage_off_the_charts_telemetry():
  {==}

# --- 18. v8 VIP Remote, Lobby Voting & Maratón Autosave Proofs ---

def Laws.maraton_save_hub_view_norm():
  {==}

def Laws.maraton_save_drawer_mode_norm():
  {==}

def Laws.maraton_save_goal_clamp():
  {==}

def Laws.lobby_game_votes_count_and_lead():
  {==}

def Laws.maraton_save_upsert_and_cap():
  {==}

def Laws.lobby_vote_auto_view_board():
  {==}

# --- 19. v8.6 Runtime Anti-Overlap Solver Proofs ---

def Laws.runtime_overlap_clamp_inside_vp():
  {==}

def Laws.runtime_overlap_pinned_invariant():
  {==}

def Laws.runtime_overlap_separates_h():
  {==}

def Laws.runtime_overlap_separates_v():
  {==}

def Laws.runtime_overlap_2d_multi_pass_zero_remaining():
  {==}

# --- 20. v8.7 Wall-Clock Tick & 2-Player Quip Clash Duet Proofs ---

def Laws.wall_clock_tick_clamped_and_monotonic():
  {==}

def Laws.quip_clash_duet_two_prompts_and_bot():
  {==}

# --- 21. v9.0 3D glTF Model Route Safety Proof ---

def Laws.model_route_safe_glb_only():
  {==}

# --- 22. v9.2 Studio OST Music Route Safety Proof ---

def Laws.music_route_safe_mp3_only():
  {==}

# --- 23. v9.3 Classic Pack Overhaul Proofs ---

def Laws.doodle_duel_duet_tie_not_underdog():
  {==}

def Laws.audio_doodle_underdog_won_cue():
  {==}

# --- 24. v9.4 Original Pack Overhaul Proofs ---

def Laws.slide_sabotage_cheer_cap_and_self_vote():
  {==}

def Laws.clue_babble_no_substring_leak_and_plural_match():
  {==}

def Laws.flea_market_reveal_emits_owner_and_formula():
  {==}

def Laws.housemate_bravo_single_per_episode():
  {==}

# --- 25. v9.5 Arcade Pack Overhaul Proofs ---

def Laws.chores_tap_seq_rejects_wrong_code():
  {==}

def Laws.sort_sprint_next_team_alternates():
  {==}

def Laws.dream_deck_spectator_omits_hand():
  {==}

# --- 26. v9.6 Party Atmosphere, Avatar Picker & Live Emotes Proofs ---

def Laws.set_avatar_updates_only_caller_in_lobby():
  {==}

def Laws.lobby_emote_caps_at_eight_and_validates():
  {==}

def Laws.lobby_emote_allowed_lobby_and_gameover_only():
  {==}

def Laws.leave_lobby_repromotes_vip_deterministically():
  {==}

