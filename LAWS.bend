# LAWS.bend — Formal correctness, safety, privacy, and geometry laws for Party Pack Bend
import Base
import ./src/types.bend as T
import ./src/json.bend as J
import ./src/util.bend as U
import ./src/ui_layout.bend as L
import ./src/ui_scene3d.bend as S3
import ./src/ui_client.bend as C
import ./src/games/bluffalo.bend as GB
import ./src/games/vibe_scale.bend as GV
import ./src/games/clue_babble.bend as GC
import ./src/games/doodle_duel.bend as GD
import ./src/games/housemate_chaos.bend as GH
import ./src/games/chores_from_hell.bend as GCF
import ./src/games/sort_sprint.bend as GSS
import ./src/games/dream_deck.bend as GDD
import ./src/games/maraton.bend as GM
import ./src/games/quip_clash.bend as GQC
import ./src/custom_packs.bend as CP
import ./src/maraton_save.bend as MS
import ./src/ui_audio.bend as AU
import ./src/engine.bend as Eng
import ./src/asset_path.bend as AP
import ./src/ui_spiral.bend as SP
import ./src/ui_palette.bend as PAL
import ./src/ui_scaling.bend as SC
import ./src/games/slide_sabotage.bend as GSSab
import ./src/games/flea_market.bend as GFM

# --- 1. Viewport & Non-Overlapping UI (src/ui_layout.bend) ---

law tv_1280x720_valid:
  {L.layout_all_valid(L.compute_tv_layout(1280, 720)) == True{} : Bool}

law tv_1920x1080_valid:
  {L.layout_all_valid(L.compute_tv_layout(1920, 1080)) == True{} : Bool}

law phone_390x844_valid:
  {L.layout_all_valid(L.compute_phone_layout(390, 844)) == True{} : Bool}

law phone_360x640_valid:
  {L.layout_all_valid(L.compute_phone_layout(360, 640)) == True{} : Bool}

law phone_430x932_valid:
  {L.layout_all_valid(L.compute_phone_layout(430, 932)) == True{} : Bool}

law phone_touch_min_48:
  {Bool.and(
    U32.is_eq(L.phone_touch_height(20), 48),
    Bool.and(
      U32.is_eq(L.phone_touch_height(0), 48),
      U32.is_eq(L.phone_touch_height(60), 60)
    )
  ) == True{} : Bool}

def split_pair_disjoint(+outer: L.Rect, s: L.Split2) -> Bool:
  match s:
    case L.SplitPair{+a, +b}:
      Bool.and(L.rect_disjoint(a, b), Bool.and(L.rect_inside(outer, a), L.rect_inside(outer, b)))

law split_v_disjoint_sample:
  {Bool.and(
    split_pair_disjoint(L.RectBox{0, 0, 390, 844}, L.split_v(L.RectBox{0, 0, 390, 844}, 60, 12)),
    Bool.and(
      split_pair_disjoint(L.RectBox{0, 0, 390, 844}, L.split_v(L.RectBox{0, 0, 390, 844}, 9999, 50)),
      split_pair_disjoint(L.RectBox{10, 20, 300, 400}, L.split_v(L.RectBox{10, 20, 300, 400}, 200, 9999))
    )
  ) == True{} : Bool}

law split_h_disjoint_sample:
  {Bool.and(
    split_pair_disjoint(L.RectBox{0, 0, 1280, 600}, L.split_h(L.RectBox{0, 0, 1280, 600}, 780, 16)),
    Bool.and(
      split_pair_disjoint(L.RectBox{0, 0, 1280, 600}, L.split_h(L.RectBox{0, 0, 1280, 600}, 9999, 50)),
      split_pair_disjoint(L.RectBox{10, 20, 400, 300}, L.split_h(L.RectBox{10, 20, 400, 300}, 200, 9999))
    )
  ) == True{} : Bool}

# --- 2. 3D Three.js Stage Pedestal Non-Overlap (src/ui_scene3d.bend) ---

law pedestals_4p_no_overlap:
  {S3.pedestals_disjoint(S3.pedestals_for_count(4)) == True{} : Bool}

law pedestals_8p_no_overlap:
  {S3.pedestals_disjoint(S3.pedestals_for_count(8)) == True{} : Bool}

law pedestals_all_counts_no_overlap:
  {Bool.and(
    S3.pedestals_disjoint(S3.pedestals_for_count(1)),
    Bool.and(
      S3.pedestals_disjoint(S3.pedestals_for_count(2)),
      Bool.and(
        S3.pedestals_disjoint(S3.pedestals_for_count(3)),
        Bool.and(
          S3.pedestals_disjoint(S3.pedestals_for_count(5)),
          Bool.and(
            S3.pedestals_disjoint(S3.pedestals_for_count(6)),
            S3.pedestals_disjoint(S3.pedestals_for_count(7))
          )
        )
      )
    )
  ) == True{} : Bool}

# --- 3. XSS / Safe Rendering (src/ui_client.bend) ---

law html_escape_no_raw_angle:
  for s: String
  {C.has_raw_angle(C.html_escape(s)) == False{} : Bool}

# --- 4. Anti-Reset Input Stability & Payload Guard (src/ui_client.bend) ---

law screen_key_deterministic:
  {C.screen_key_parts("quip_clash", "write", 1, False{}, "0", "en") == C.screen_key_parts("quip_clash", "write", 1, False{}, "0", "en") : String}

law screen_key_distinguishes_phase:
  {String.eq(
    C.screen_key_parts("quip_clash", "write", 1, False{}, "0", "en"),
    C.screen_key_parts("quip_clash", "vote", 1, False{}, "0", "en")
  ) == False{} : Bool}

def repeat_10(s: String) -> String:
  +x = s
  x ++ x ++ x ++ x ++ x ++ x ++ x ++ x ++ x ++ x

def repeat_8001_a() -> String:
  s1 = repeat_10("a")
  s2 = repeat_10(s1)
  +s3 = repeat_10(s2)
  "a" ++ s3 ++ s3 ++ s3 ++ s3 ++ s3 ++ s3 ++ s3 ++ s3

law drawing_limit_rejects_oversize:
  {Bool.and(
    C.drawing_within_limit("{\"w\":320,\"h\":320,\"s\":[[0,1,10,20,30,40]]}"),
    Bool.not(C.drawing_within_limit(repeat_8001_a()))
  ) == True{} : Bool}

# --- 5. Logic & Arithmetic Invariants (src/util.bend) ---

law timer_zero_saturates:
  for dt: U32
  {U.u32_sub_sat(0, dt) == 0 : U32}

law char_utf8_len_pos:
  for code: U32
  {U32.is_gt(U.char_utf8_len(code), 0) == True{} : Bool}

law char_utf8_len_le_4:
  for code: U32
  {U32.is_le(U.char_utf8_len(code), 4) == True{} : Bool}

law utf8_len_singleton_pos:
  for c: Char
  {U32.is_gt(U.utf8_byte_len(SCon{c, SNil{}}), 0) == True{} : Bool}

law utf8_len_bilingual_samples:
  {Bool.and(U32.is_eq(U.utf8_byte_len("¡Hola!"), 7), U32.is_eq(U.utf8_byte_len("ñ𝐀"), 6)) == True{} : Bool}

law norm_text_bilingual_eq:
  {U.text_eq_norm("¡El Gato!", "el gato") == True{} : Bool}

law strip_article_es_en:
  {U.text_eq_norm(U.strip_article("La Piñata!"), U.strip_article("the pinata")) == True{} : Bool}

# --- 6. Gameplay Zero-Secret-Leak Laws ---

def sample_players_2() -> List<&2, T.Player>:
  [
    T.PlayerRec{"p1", "Ana", "tok1", "fox", "#ff5e7e", 0, True{}},
    T.PlayerRec{"p2", "Leo", "tok2", "frog", "#00d9c0", 0, False{}}
  ]

def sample_bluffalo_state() -> T.GameState:
  T.GS_Bluffalo{
    [T.PRef{1, "", "", "The rarest instrument is the _____.", "El instrumento más raro es el _____.", "Xylophone", "Xylophone", "||harp|lute", "||arpa|laúd", "single"}],
    Nil{}, Nil{}, 0, [T.KVPair{"round", "1"}]
  }

law bluffalo_write_hides_truth:
  {Bool.or(
    String.contains(GB.render_view(sample_bluffalo_state(), sample_players_2(), "write", 1, 3, T.LangEN{}, True{}, ""), "Xylophone"),
    String.contains(GB.render_view(sample_bluffalo_state(), sample_players_2(), "write", 1, 3, T.LangEN{}, False{}, "p1"), "Xylophone")
  ) == False{} : Bool}

def sample_vibe_state() -> T.GameState:
  T.GS_VibeScale{
    [T.PRef{0, "p1", "", "Pizza heat", "Nivel de picante", "Mild|Lava", "Suave|Lava", "", "", "write10"}],
    Nil{}, Nil{}, 0, [T.KVPair{"tgt_1_0", "7"}]
  }

law vibe_scale_tv_hides_target:
  {String.contains(GV.render_view(sample_vibe_state(), sample_players_2(), "create", 1, 3, T.LangEN{}, True{}, ""), "\"target\"") == False{} : Bool}

law vibe_scale_guess_hides_target:
  {Bool.or(
    String.contains(GV.render_view(sample_vibe_state(), sample_players_2(), "guess", 1, 3, T.LangEN{}, True{}, ""), "\"target\""),
    String.contains(GV.render_view(sample_vibe_state(), sample_players_2(), "guess", 1, 3, T.LangEN{}, False{}, "p2"), "\"target\"")
  ) == False{} : Bool}

def sample_clue_state() -> T.GameState:
  T.GS_ClueBabble{
    [T.PRef{0, "", "", "Toaster", "Tostador", "Kitchen", "Cocina", "hot|metal", "caliente|metal", "thing"}],
    Nil{}, Nil{}, 0, [T.KVPair{"presenter_id", "p1"}]
  }

law clue_babble_guesser_hides_secret:
  {String.contains(GC.render_view(sample_clue_state(), sample_players_2(), "describe", 1, 2, T.LangES{}, False{}, "p2"), "Tostador") == False{} : Bool}

law clue_babble_tv_hides_secret:
  {String.contains(GC.render_view(sample_clue_state(), sample_players_2(), "describe", 1, 2, T.LangES{}, True{}, ""), "Tostador") == False{} : Bool}

# --- 7. Asset Path Safety & Binary/Text Classification Laws (src/asset_path.bend) ---

def asset_route_is_none(r: AP.AssetRoute) -> Bool:
  match r:
    case AP.AR_None{}: True{}
    case _: False{}

def asset_route_is_bin(r: AP.AssetRoute, fpath: String, mime: String) -> Bool:
  match r:
    case AP.AR_Bin{fp, mm}: Bool.and(String.eq(fp, fpath), String.eq(mm, mime))
    case _: False{}

def asset_route_is_text(r: AP.AssetRoute, fpath: String, mime: String) -> Bool:
  match r:
    case AP.AR_Text{fp, mm}: Bool.and(String.eq(fp, fpath), String.eq(mm, mime))
    case _: False{}

law asset_route_blocks_traversal:
  {Bool.and(
    asset_route_is_none(AP.resolve_asset_route("/assets/../src/main.bend")),
    Bool.and(
      asset_route_is_none(AP.resolve_asset_route("/assets/images/../../README.md")),
      Bool.and(
        asset_route_is_none(AP.resolve_asset_route("/assets/..")),
        Bool.and(
          asset_route_is_none(AP.resolve_asset_route("/assets/.hidden.json")),
          Bool.and(
            asset_route_is_none(AP.resolve_asset_route("/assets/images/.secret.jpg")),
            Bool.and(
              asset_route_is_none(AP.resolve_asset_route("/assets//images/lobby_banner.jpg")),
              Bool.and(
                asset_route_is_none(AP.resolve_asset_route("/assets/foo%2e%2e/bar.jpg")),
                Bool.and(
                  asset_route_is_none(AP.resolve_asset_route("/assets/")),
                  asset_route_is_none(AP.resolve_asset_route("/assets/run.sh"))
                )
              )
            )
          )
        )
      )
    )
  ) == True{} : Bool}

law asset_route_classifies_media:
  {Bool.and(
    asset_route_is_bin(AP.resolve_asset_route("/assets/images/lobby_banner.jpg"), "web/assets/images/lobby_banner.jpg", "image/jpeg"),
    Bool.and(
      asset_route_is_bin(AP.resolve_asset_route("/assets/sfx/reveal_sting.mp3"), "web/assets/sfx/reveal_sting.mp3", "audio/mpeg"),
      Bool.and(
        asset_route_is_text(AP.resolve_asset_route("/assets/images/avatars/avatar_01_axolotl.svg"), "web/assets/images/avatars/avatar_01_axolotl.svg", "image/svg+xml; charset=utf-8"),
        Bool.and(
          asset_route_is_text(AP.resolve_asset_route("/assets/assets_manifest.json"), "web/assets/assets_manifest.json", "application/json; charset=utf-8"),
          asset_route_is_text(AP.resolve_asset_route("/assets/audio_helper.js"), "web/assets/audio_helper.js", "application/javascript; charset=utf-8")
        )
      )
    )
  ) == True{} : Bool}

law asset_dotdot_prefix_rejected:
  for rest: String
  {asset_route_is_none(AP.resolve_asset_route("/assets/.." ++ rest)) == True{} : Bool}

law asset_double_slash_prefix_rejected:
  for rest: String
  {asset_route_is_none(AP.resolve_asset_route("/assets//" ++ rest)) == True{} : Bool}

# --- 8. Expanded Viewport, Asset, Privacy, Team & Bounds Laws ---

law phone_412x890_valid:
  {L.layout_all_valid(L.compute_phone_layout(412, 890)) == True{} : Bool}

law tv_3840x2160_valid:
  {L.layout_all_valid(L.compute_tv_layout(3840, 2160)) == True{} : Bool}

def asset_backslash_path() -> String:
  "/assets/" ++ SCon{Chr{97}, SCon{Chr{92}, SCon{Chr{98}, ".jpg"}}}

def asset_null_path() -> String:
  "/assets/" ++ SCon{Chr{97}, SCon{Chr{0}, ".jpg"}}

law asset_route_rejects_backslash_and_null:
  {Bool.and(
    asset_route_is_none(AP.resolve_asset_route(asset_backslash_path())),
    Bool.and(
      asset_route_is_none(AP.resolve_asset_route(asset_null_path())),
      asset_route_is_none(AP.resolve_asset_route("/assets/images/"))
    )
  ) == True{} : Bool}

law asset_route_rejects_dot_in_dir:
  {Bool.and(
    asset_route_is_none(AP.resolve_asset_route("/assets/foo.bar/a.jpg")),
    asset_route_is_none(AP.resolve_asset_route("/assets/foo./a.jpg"))
  ) == True{} : Bool}

def sample_doodle_state() -> T.GameState:
  T.GS_DoodleDuel{
    [T.PRef{0, "p1", "p2", "Toast Champion", "Campeón del Pan", "Crisp", "Crujiente", "", "", "title"}],
    [T.EntryRec{"c_0", "p1", 0, "SecretChamp", "77,88,199,211", 1, False{}}],
    Nil{}, 0, Nil{}
  }

law doodle_duel_challenger_hides_champ_drawing:
  {Bool.or(
    String.contains(GD.render_view(sample_doodle_state(), sample_players_2(), "draw_challenger", 1, 2, T.LangEN{}, False{}, "p2"), "77,88,199,211"),
    Bool.or(
      String.contains(GD.render_view(sample_doodle_state(), sample_players_2(), "draw_challenger", 1, 2, T.LangEN{}, True{}, ""), "77,88,199,211"),
      String.contains(GD.render_view(sample_doodle_state(), sample_players_2(), "draw_challenger", 1, 2, T.LangEN{}, False{}, "p2"), "SecretChamp")
    )
  ) == False{} : Bool}

def sample_housemate_state() -> T.GameState:
  T.GS_HousemateChaos{
    [
      T.PRef{1, "", "", "Who ate the pie?", "¿Quién comió el pay?", "", "", "", "", "prompt"},
      T.PRef{100, "p1", "", "SecretSnackSpy", "EspíaDeBotanas", "Hoard chips.", "Esconde papitas.", "", "", "trait"},
      T.PRef{101, "p2", "", "CouchDetective", "DetectiveSofá", "Blame the cat.", "Culpa al gato.", "", "", "trait"}
    ],
    Nil{}, Nil{}, 0, [T.KVPair{"round", "1"}]
  }

law housemate_write_hides_other_traits:
  {Bool.or(
    String.contains(GH.render_view(sample_housemate_state(), sample_players_2(), "write", 1, 2, T.LangEN{}, False{}, "p2"), "SecretSnackSpy"),
    Bool.or(
      String.contains(GH.render_view(sample_housemate_state(), sample_players_2(), "write", 1, 2, T.LangEN{}, True{}, ""), "SecretSnackSpy"),
      String.contains(GH.render_view(sample_housemate_state(), sample_players_2(), "write", 1, 2, T.LangEN{}, False{}, "p1"), "CouchDetective")
    )
  ) == False{} : Bool}

def sample_chores_state() -> T.GameState:
  T.GS_ChoresFromHell{
    [T.PRef{1000, "", "", "Relay spare key", "Pasa la clave", "Ask buddy", "Pregunta", "partner_handoff", "partner_handoff", "coop"}],
    [T.EntryRec{"ct_1_0_1", "p1", 0, "partner_handoff", "TACO", 1000, False{}}],
    Nil{}, 0, [T.KVPair{"fscore", "0"}, T.KVPair{"scount", "0"}]
  }

law chores_handoff_hides_owner_code:
  {Bool.and(
    Bool.not(String.contains(GCF.render_view(sample_chores_state(), sample_players_2(), "day", 1, 3, T.LangEN{}, False{}, "p1"), "TACO")),
    String.contains(GCF.render_view(sample_chores_state(), sample_players_2(), "day", 1, 3, T.LangEN{}, False{}, "p2"), "TACO")
  ) == True{} : Bool}

law chores_unknown_viewer_hides_partner_clue:
  {Bool.and(
    Bool.not(String.contains(GCF.render_view(sample_chores_state(), sample_players_2(), "day", 1, 3, T.LangEN{}, False{}, "ghost"), "TACO")),
    String.contains(GCF.render_view(sample_chores_state(), sample_players_2(), "day", 1, 3, T.LangEN{}, False{}, "ghost"), "\"partner_clue\":null")
  ) == True{} : Bool}

law sort_sprint_team_assignment:
  {Bool.and(
    String.eq(GSS.player_team(sample_players_2(), "p1"), "0"),
    Bool.and(
      String.eq(GSS.player_team(sample_players_2(), "p2"), "1"),
      String.eq(GSS.player_team(sample_players_2(), "ghost"), "")
    )
  ) == True{} : Bool}

law vibe_scale_clamp_bounds:
  {Bool.and(
    U32.is_eq(U.u32_clamp(0, 1, GV.round_max_scale(1)), 1),
    Bool.and(
      U32.is_eq(U.u32_clamp(99, 1, GV.round_max_scale(1)), 10),
      Bool.and(
        U32.is_eq(U.u32_clamp(5, 1, GV.round_max_scale(2)), 5),
        Bool.and(
          U32.is_eq(U.u32_clamp(0, 0, GV.round_max_scale(3)), 0),
          U32.is_eq(U.u32_clamp(250, 0, GV.round_max_scale(3)), 100)
        )
      )
    )
  ) == True{} : Bool}

def ped_h_in_bounds(+h: U32) -> Bool:
  Bool.and(U32.is_ge(h, 60), U32.is_le(h, 240))

law pedestal_height_bounded:
  {Bool.and(
    ped_h_in_bounds(S3.pedestal_height_cm(False{}, 0, 100, False{})),
    Bool.and(
      ped_h_in_bounds(S3.pedestal_height_cm(False{}, 500, 100, True{})),
      Bool.and(
        ped_h_in_bounds(S3.pedestal_height_cm(True{}, 0, 1000, False{})),
        Bool.and(
          ped_h_in_bounds(S3.pedestal_height_cm(True{}, 500, 1000, True{})),
          Bool.and(
            ped_h_in_bounds(S3.pedestal_height_cm(True{}, 1000, 1000, True{})),
            ped_h_in_bounds(S3.pedestal_height_cm(True{}, 9999999, 1000000, True{}))
          )
        )
      )
    )
  ) == True{} : Bool}

# --- 9. Dream Deck (Dixit) Route, Privacy & Scoring Laws ---

law dream_cards_route_safe:
  {Bool.and(
    asset_route_is_text(AP.resolve_asset_route("/dream_cards/card_01.svg"), "web/dream_cards/card_01.svg", "image/svg+xml; charset=utf-8"),
    Bool.and(
      asset_route_is_none(AP.resolve_asset_route("/dream_cards/../src/main.bend")),
      Bool.and(
        asset_route_is_none(AP.resolve_asset_route("/dream_cards/card_01.png")),
        Bool.and(
          asset_route_is_none(AP.resolve_asset_route("/dream_cards/.hidden.svg")),
          asset_route_is_none(AP.resolve_asset_route("/dream_cards//card_01.svg"))
        )
      )
    )
  ) == True{} : Bool}

def sample_dream_cards() -> List<&2, T.PromptRef>:
  [
    T.PRef{0, "card_01", "", "Alpha whisper", "Susurro alfa", "", "", "/dream_cards/card_alpha.svg", "/dream_cards/card_alpha.svg", "card"},
    T.PRef{1, "card_02", "", "Beta whisper", "Susurro beta", "", "", "/dream_cards/card_beta.svg", "/dream_cards/card_beta.svg", "card"},
    T.PRef{2, "card_03", "", "Secret whisper", "Susurro secreto", "", "", "/dream_cards/card_secret.svg", "/dream_cards/card_secret.svg", "card"},
    T.PRef{3, "card_04", "", "Decoy whisper", "Susurro señuelo", "", "", "/dream_cards/card_decoy.svg", "/dream_cards/card_decoy.svg", "card"}
  ]

def sample_dream_clue_state() -> T.GameState:
  T.GS_DreamDeck{
    sample_dream_cards(),
    Nil{},
    Nil{},
    0,
    [
      T.KVPair{"storyteller_id", "p1"},
      T.KVPair{"round", "1"},
      T.KVPair{"hand_p1_0", "0"},
      T.KVPair{"hand_p1_1", "0"},
      T.KVPair{"hand_p1_2", "0"},
      T.KVPair{"hand_p1_3", "0"},
      T.KVPair{"hand_p1_4", "0"},
      T.KVPair{"hand_p1_5", "0"},
      T.KVPair{"hand_p2_0", "1"},
      T.KVPair{"hand_p2_1", "1"},
      T.KVPair{"hand_p2_2", "1"},
      T.KVPair{"hand_p2_3", "1"},
      T.KVPair{"hand_p2_4", "1"},
      T.KVPair{"hand_p2_5", "1"}
    ]
  }

law dream_deck_clue_hides_other_hands:
  {Bool.or(
    String.contains(GDD.render_view(sample_dream_clue_state(), sample_players_2(), "clue", 1, 4, T.LangEN{}, False{}, "p2"), "card_alpha.svg"),
    Bool.or(
      String.contains(GDD.render_view(sample_dream_clue_state(), sample_players_2(), "clue", 1, 4, T.LangEN{}, True{}, ""), "card_alpha.svg"),
      Bool.or(
        String.contains(GDD.render_view(sample_dream_clue_state(), sample_players_2(), "clue", 1, 4, T.LangEN{}, True{}, ""), "card_beta.svg"),
        String.contains(GDD.render_view(sample_dream_clue_state(), sample_players_2(), "clue", 1, 4, T.LangEN{}, False{}, "p1"), "card_beta.svg")
      )
    )
  ) == False{} : Bool}

def sample_dream_decoy_state() -> T.GameState:
  T.GS_DreamDeck{
    sample_dream_cards(),
    [T.EntryRec{"sub_p1", "p1", 1, "2", "0", 2, True{}}],
    Nil{},
    0,
    [
      T.KVPair{"storyteller_id", "p1"},
      T.KVPair{"clue", "A quiet lantern"},
      T.KVPair{"round", "1"},
      T.KVPair{"hand_p2_0", "1"},
      T.KVPair{"hand_p2_1", "1"},
      T.KVPair{"hand_p2_2", "1"},
      T.KVPair{"hand_p2_3", "1"},
      T.KVPair{"hand_p2_4", "1"},
      T.KVPair{"hand_p2_5", "1"}
    ]
  }

law dream_deck_decoy_hides_storyteller_card:
  {Bool.or(
    String.contains(GDD.render_view(sample_dream_decoy_state(), sample_players_2(), "decoy", 1, 4, T.LangEN{}, True{}, ""), "card_secret.svg"),
    String.contains(GDD.render_view(sample_dream_decoy_state(), sample_players_2(), "decoy", 1, 4, T.LangEN{}, False{}, "p2"), "card_secret.svg")
  ) == False{} : Bool}

def sample_dream_vote_state() -> T.GameState:
  T.GS_DreamDeck{
    sample_dream_cards(),
    [
      T.EntryRec{"slot_0", "p1", 1, "2", "0", 2, True{}},
      T.EntryRec{"slot_1", "p2", 1, "3", "0", 3, False{}}
    ],
    Nil{},
    0,
    [
      T.KVPair{"storyteller_id", "p1"},
      T.KVPair{"clue", "A quiet lantern"},
      T.KVPair{"round", "1"}
    ]
  }

law dream_deck_vote_hides_storyteller_owner:
  {Bool.or(
    String.contains(GDD.render_view(sample_dream_vote_state(), sample_players_2(), "vote", 1, 4, T.LangEN{}, True{}, ""), "\"owner\""),
    Bool.or(
      String.contains(GDD.render_view(sample_dream_vote_state(), sample_players_2(), "vote", 1, 4, T.LangEN{}, True{}, ""), "\"owner_id\""),
      Bool.or(
        String.contains(GDD.render_view(sample_dream_vote_state(), sample_players_2(), "vote", 1, 4, T.LangEN{}, True{}, ""), "\"is_storyteller\""),
        Bool.or(
          String.contains(GDD.render_view(sample_dream_vote_state(), sample_players_2(), "vote", 1, 4, T.LangEN{}, False{}, "p2"), "\"owner\""),
          String.contains(GDD.render_view(sample_dream_vote_state(), sample_players_2(), "vote", 1, 4, T.LangEN{}, False{}, "p2"), "\"owner_id\"")
        )
      )
    )
  ) == False{} : Bool}

law dream_deck_scoring_all_guessed_storyteller_zero:
  {Bool.and(
    U32.is_eq(GDD.dixit_storyteller_points(3, 3), 0),
    Bool.and(
      U32.is_eq(GDD.dixit_guesser_base_points(3, 3, True{}), 200),
      String.eq(GDD.dixit_outcome(3, 3), "all")
    )
  ) == True{} : Bool}

law dream_deck_scoring_none_guessed_storyteller_zero:
  {Bool.and(
    U32.is_eq(GDD.dixit_storyteller_points(0, 3), 0),
    Bool.and(
      U32.is_eq(GDD.dixit_guesser_base_points(0, 3, False{}), 200),
      String.eq(GDD.dixit_outcome(0, 3), "none")
    )
  ) == True{} : Bool}

law dream_deck_scoring_partial_sweet_spot:
  {Bool.and(
    U32.is_eq(GDD.dixit_storyteller_points(1, 3), 300),
    Bool.and(
      U32.is_eq(GDD.dixit_guesser_base_points(1, 3, True{}), 300),
      Bool.and(
        U32.is_eq(GDD.dixit_guesser_base_points(1, 3, False{}), 0),
        Bool.and(
          U32.is_eq(GDD.dixit_decoy_bonus(2), 200),
          String.eq(GDD.dixit_outcome(1, 3), "sweet")
        )
      )
    )
  ) == True{} : Bool}

# --- 10. Maratón & 32-Player Scaling Laws ---

law maraton_scoring:
  {Bool.and(
    U32.is_eq(GM.maraton_solo_points(), 2),
    Bool.and(
      U32.is_eq(GM.maraton_options_points(), 1),
      Bool.and(
        U32.is_eq(GM.maraton_steal_points(), 1),
        U32.is_eq(GM.maraton_ignorancia_points(), 1)
      )
    )
  ) == True{} : Bool}

law maraton_no_leak:
  {Bool.and(
    Bool.not(GM.maraton_can_reveal_answer("pick_cat")),
    Bool.and(
      Bool.not(GM.maraton_can_reveal_answer("answer")),
      Bool.and(
        Bool.not(GM.maraton_can_reveal_answer("steal")),
        GM.maraton_can_reveal_answer("reveal")
      )
    )
  ) == True{} : Bool}

def sample_maraton_state() -> T.GameState:
  T.GS_Maraton{
    T.MBank{Nil{}, Nil{}, Nil{}, Nil{}, Nil{}, Nil{}},
    T.PItem{"m1", "Capital of France?", "¿Capital de Francia?", "Paris|Lyon|Nice|Marseille", "París|Lyon|Niza|Marsella", "City of Light || Source: Britannica", "Ciudad Luz || Fuente: Britannica", "l1:art_capitals"},
    Nil{},
    Nil{},
    0,
    [
      T.KVPair{"turn", "0"},
      T.KVPair{"goal", "10"},
      T.KVPair{"ignorancia", "0"},
      T.KVPair{"ignorancia_won", "0"},
      T.KVPair{"cat", "geography"},
      T.KVPair{"level", "1"},
      T.KVPair{"art", "art_capitals"},
      T.KVPair{"options_shown", "0"},
      T.KVPair{"elim_idx", ""},
      T.KVPair{"perm_idx", "0"},
      T.KVPair{"correct_idx", "0"},
      T.KVPair{"outcome", "solo_hit"},
      T.KVPair{"winner_id", "p1"},
      T.KVPair{"points_awarded", "2"}
    ]
  }

def maraton_view_leaks(v: String) -> Bool:
  +s = v
  Bool.or(
    String.contains(s, "correct_idx"),
    Bool.or(
      String.contains(s, "answer_en"),
      Bool.or(
        String.contains(s, "answer_es"),
        Bool.or(
          String.contains(s, "citation_en"),
          String.contains(s, "citation_es")
        )
      )
    )
  )

law maraton_render_hides_secret:
  {Bool.and(
    Bool.not(maraton_view_leaks(GM.render_view(sample_maraton_state(), sample_players_2(), "pick_cat", 1, 10, T.LangEN{}, True{}, ""))),
    Bool.and(
      Bool.not(maraton_view_leaks(GM.render_view(sample_maraton_state(), sample_players_2(), "answer", 1, 10, T.LangEN{}, False{}, "p1"))),
      Bool.and(
        Bool.not(maraton_view_leaks(GM.render_view(sample_maraton_state(), sample_players_2(), "steal", 1, 10, T.LangEN{}, False{}, "p2"))),
        String.contains(GM.render_view(sample_maraton_state(), sample_players_2(), "reveal", 1, 10, T.LangEN{}, True{}, ""), "\"correct_idx\":0")
      )
    )
  ) == True{} : Bool}

law maraton_normalize:
  {Bool.and(
    String.eq(GM.maraton_normalize_solo("El Antiguo Egipto!"), "antiguo egipto"),
    String.eq(GM.maraton_normalize_solo("The Red Planet"), "red planet")
  ) == True{} : Bool}

law maraton_art_safe:
  {Bool.and(
    asset_route_is_none(AP.resolve_asset_route("/maraton_art/../secret.svg")),
    Bool.and(
      asset_route_is_text(AP.resolve_asset_route("/maraton_art/lobby_card.svg"), "web/maraton_art/lobby_card.svg", "image/svg+xml; charset=utf-8"),
      asset_route_is_none(AP.resolve_asset_route("/maraton_art/evil.js"))
    )
  ) == True{} : Bool}

law room_cap_32p:
  {Bool.and(
    Eng.room_can_join(31),
    Bool.and(
      Bool.not(Eng.room_can_join(32)),
      Bool.and(
        Bool.not(String.eq(Eng.avatar_for(0), Eng.avatar_for(15))),
        Bool.not(String.eq(Eng.color_for(0), Eng.color_for(31)))
      )
    )
  ) == True{} : Bool}

law dream_deck_rounds_32p:
  {Bool.and(
    U32.is_eq(GDD.calc_total_rounds(32), 8),
    Bool.and(
      U32.is_eq(GDD.calc_total_rounds(4), 4),
      U32.is_eq(GDD.calc_total_rounds(2), 4)
    )
  ) == True{} : Bool}

# --- 11. v4.0.0 2-Layer Canvas, Audio Director, Custom Studio, Last Lash & Lobby Sync Laws ---

law canvas_fill_wider_than_contour:
  {Bool.and(
    U32.is_gt(C.canvas_brush_width(False{}, 0), C.canvas_brush_width(True{}, 0)),
    Bool.and(
      U32.is_gt(C.canvas_brush_width(False{}, 1), C.canvas_brush_width(True{}, 1)),
      U32.is_gt(C.canvas_brush_width(False{}, 2), C.canvas_brush_width(True{}, 2))
    )
  ) == True{} : Bool}

def repeat_10001_a() -> String:
  +s3 = repeat_10(repeat_10(repeat_10("a")))
  +s4 = s3 ++ s3 ++ s3 ++ s3 ++ s3 ++ s3 ++ s3 ++ s3 ++ s3 ++ s3
  "a" ++ s4

law canvas_v2_limit_enforced:
  {Bool.and(
    C.canvas_v2_within_limit("{\"w\":320,\"h\":320,\"bg\":[[0,2,10,10,40,40]],\"s\":[[0,1,12,12,30,30]]}"),
    Bool.not(C.canvas_v2_within_limit(repeat_10001_a()))
  ) == True{} : Bool}

law canvas_validate_v2_accepts_bg_only:
  {Bool.and(
    C.canvas_validate_v2_json("{\"w\":320,\"h\":320,\"bg\":[[1,2,20,20,80,80]]}"),
    Bool.not(C.canvas_validate_v2_json("{\"foo\":123}"))
  ) == True{} : Bool}

def bpm_in_range(+gid: String) -> Bool:
  +b = AU.music_bpm_val(gid, "write", 1, 30000)
  Bool.and(U32.is_ge(b, 60), U32.is_le(b, 180))

law audio_all_12_games_valid_theme_and_bpm:
  {Bool.and(
    Bool.and(bpm_in_range("quip_clash"), Bool.and(bpm_in_range("bluffalo"), bpm_in_range("doodle_duel"))),
    Bool.and(
      Bool.and(bpm_in_range("vibe_scale"), Bool.and(bpm_in_range("slide_sabotage"), bpm_in_range("clue_babble"))),
      Bool.and(
        Bool.and(bpm_in_range("flea_market"), Bool.and(bpm_in_range("housemate_chaos"), bpm_in_range("sort_sprint"))),
        Bool.and(bpm_in_range("chores_from_hell"), Bool.and(bpm_in_range("dream_deck"), bpm_in_range("maraton")))
      )
    )
  ) == True{} : Bool}

law audio_hurry_accelerates_bpm:
  {U32.is_gt(
    AU.music_bpm_val("quip_clash", "write", 1, 5000),
    AU.music_bpm_val("quip_clash", "write", 1, 30000)
  ) == True{} : Bool}

law audio_same_state_no_spurious_cues:
  {String.eq(
    C.audio_transition_cues("{\"game_id\":\"quip_clash\",\"phase\":\"write\",\"players\":[]}", "{\"game_id\":\"quip_clash\",\"phase\":\"write\",\"players\":[]}"),
    "[]"
  ) == True{} : Bool}

law audio_action_cues_distinct:
  {Bool.and(
    String.eq(C.audio_action_cue("submit", True{}), "submit_lock"),
    Bool.and(
      String.eq(C.audio_action_cue("tag_in", True{}), "tag_in_roar"),
      String.eq(C.audio_action_cue("submit", False{}), "error_bonk")
    )
  ) == True{} : Bool}

law custom_image_magic_validates_headers:
  {Bool.and(
    String.eq(CP.detect_image_ext([255, 216, 255, 224]), "jpg"),
    Bool.and(
      String.eq(CP.detect_image_ext([137, 80, 78, 71, 13, 10, 26, 10]), "png"),
      Bool.and(
        String.eq(CP.detect_image_ext([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]), "webp"),
        Bool.and(
          String.eq(CP.detect_image_ext([60, 115, 118, 103]), ""),
          String.eq(CP.detect_image_ext(Nil{}), "")
        )
      )
    )
  ) == True{} : Bool}

law js_and_custom_media_routes_safe:
  {Bool.and(
    asset_route_is_text(AP.resolve_asset_route("/js/audio_engine.js"), "web/js/audio_engine.js", "application/javascript; charset=utf-8"),
    Bool.and(
      asset_route_is_bin(AP.resolve_asset_route("/custom_media/cm_deadbeef.jpg"), "custom_packs/media/cm_deadbeef.jpg", "image/jpeg"),
      Bool.and(
        asset_route_is_bin(AP.resolve_asset_route("/custom_media/cm_01234567.png"), "custom_packs/media/cm_01234567.png", "image/png"),
        Bool.and(
          asset_route_is_none(AP.resolve_asset_route("/js/../src/main.bend")),
          Bool.and(
            asset_route_is_none(AP.resolve_asset_route("/custom_media/../packs.json")),
            asset_route_is_none(AP.resolve_asset_route("/custom_media/evil.svg"))
          )
        )
      )
    )
  ) == True{} : Bool}

law timer_mode_scaling_bounded:
  {Bool.and(
    U32.is_gt(CP.scale_timer(60000, "relaxed"), CP.scale_timer(60000, "normal")),
    Bool.and(
      U32.is_gt(CP.scale_timer(60000, "normal"), CP.scale_timer(60000, "turbo")),
      Bool.and(
        U32.is_ge(CP.scale_timer(2000, "turbo"), 4000),
        U32.is_eq(CP.scale_timer(0, "turbo"), 0)
      )
    )
  ) == True{} : Bool}

law quip_clash_last_lash_medal_order:
  {Bool.and(
    U32.is_gt(GQC.last_lash_medal_points(3, 3), GQC.last_lash_medal_points(2, 3)),
    U32.is_gt(GQC.last_lash_medal_points(2, 3), GQC.last_lash_medal_points(1, 3))
  ) == True{} : Bool}

def sample_qc_vote_state() -> T.GameState:
  T.GS_QuipClash{
    [T.PRef{0, "p1", "p2", "Funny prompt", "Pregunta", "", "", "", "", "r1"}],
    [
      T.EntryRec{"e0_p1", "p1", 0, "Alpha", "", 1, False{}},
      T.EntryRec{"e0_p2", "p2", 0, "Beta", "", 1, False{}}
    ],
    Nil{},
    0,
    [T.KVPair{"round", "1"}, T.KVPair{"slot", "0"}]
  }

law quip_clash_vote_hides_owner:
  {Bool.or(
    String.contains(GQC.render_view(sample_qc_vote_state(), sample_players_2(), "vote", 1, 3, T.LangEN{}, True{}, ""), "owner_name"),
    String.contains(GQC.render_view(sample_qc_vote_state(), sample_players_2(), "vote", 1, 3, T.LangEN{}, False{}, "p1"), "owner_name")
  ) == False{} : Bool}

law custom_pack_validator_rejects_bad_game:
  {Bool.and(
    String.contains(C.validate_custom_pack_json("{\"game_id\":\"lobby\",\"title_en\":\"Bad\",\"items\":[{\"en\":\"Hi\"}]}"), "\"ok\":false"),
    String.contains(C.validate_custom_pack_json("{\"game_id\":\"quip_clash\",\"title_en\":\"Good\",\"items\":[{\"en\":\"Hi\"}]}"), "\"ok\":true")
  ) == True{} : Bool}

law last_lash_ballot_rejects_dupes:
  {Bool.and(
    C.validate_last_lash_ballot("a", "b", "c", 3),
    Bool.and(
      Bool.not(C.validate_last_lash_ballot("a", "a", "c", 3)),
      Bool.and(
        Bool.not(C.validate_last_lash_ballot("", "b", "c", 3)),
        Bool.not(C.validate_last_lash_ballot("a", "b", "", 1))
      )
    )
  ) == True{} : Bool}

law screen_key_lobby_tracks_selected_game:
  {String.eq(
    C.screen_key("{\"game_id\":\"lobby\",\"phase\":\"lobby\",\"selected_game\":\"quip_clash\",\"lang\":\"en\",\"players\":[]}", "p2"),
    C.screen_key("{\"game_id\":\"lobby\",\"phase\":\"lobby\",\"selected_game\":\"maraton\",\"lang\":\"en\",\"players\":[]}", "p2")
  ) == False{} : Bool}

law pack_id_safety_enforced:
  {Bool.and(
    CP.is_safe_pack_id("pack_deadbeef"),
    Bool.and(
      Bool.not(CP.is_safe_pack_id("../evil")),
      Bool.not(CP.is_safe_pack_id("a"))
    )
  ) == True{} : Bool}

# --- 12. Sync, Leave & Normalized-Name Rejoin Laws ---

def player_maybe_is_id(mp: Maybe<&2, T.Player>, want_id: String) -> Bool:
  match mp:
    case None{}: False{}
    case Some{T.PlayerRec{id, _, _, _, _, _, _}}: String.eq(id, want_id)

def player_maybe_is_none(mp: Maybe<&2, T.Player>) -> Bool:
  match mp:
    case None{}: True{}
    case Some{_}: False{}

def single_vip_id_ok(ps: List<&2, T.Player>, want_id: String) -> Bool:
  match ps:
    case Con{T.PlayerRec{id, _, _, _, _, _, vip}, Nil{}}:
      Bool.and(String.eq(id, want_id), vip)
    case _:
      False{}

law leave_lobby_removes_and_promotes_vip:
  {single_vip_id_ok(Eng.leave_player_from_lobby(sample_players_2(), "p1"), "p2") == True{} : Bool}

law rejoin_by_normalized_name_finds_player:
  {Bool.and(
    player_maybe_is_id(Eng.find_player_by_name(sample_players_2(), "  ana "), "p1"),
    player_maybe_is_none(Eng.find_player_by_name(sample_players_2(), "Nobody"))
  ) == True{} : Bool}

# --- 13. Clue Spiral Layout Laws (src/ui_spiral.bend) ---

law spiral_all_18_slots_in_bounds:
  {SP.all_slots_valid() == True{} : Bool}

law spiral_clears_center_hub:
  {SP.all_slots_clear_hub() == True{} : Bool}

law spiral_descends_downward:
  {SP.outer_descends_below_inner() == True{} : Bool}

# --- 14. Contrast Palette, TV Space-Fill & Adaptive Grid Laws ---

law palette_all_worlds_wcag_aa:
  {PAL.all_worlds_wcag_aa() == True{} : Bool}

law palette_all_plaques_wcag_aaa:
  {PAL.all_plaques_wcag_aaa() == True{} : Bool}

law tv_stage_utilization_ge_78pct:
  {L.bool_and_lazy(L.tv_stage_fills_viewport(1280, 720), _ =>
   L.bool_and_lazy(L.tv_stage_fills_viewport(1920, 1080), _ =>
   L.tv_stage_fills_viewport(3840, 2160))) == True{} : Bool}

def tv_grids_ok_for_vp(+vw: U32, +vh: U32) -> Bool:
  L.bool_and_lazy(L.tv_grid_valid(vw, vh, 2), _ =>
  L.bool_and_lazy(L.tv_grid_valid(vw, vh, 3), _ =>
  L.bool_and_lazy(L.tv_grid_valid(vw, vh, 4), _ =>
  L.bool_and_lazy(L.tv_grid_valid(vw, vh, 5), _ =>
  L.bool_and_lazy(L.tv_grid_valid(vw, vh, 6), _ =>
  L.bool_and_lazy(L.tv_grid_valid(vw, vh, 7), _ =>
  L.bool_and_lazy(L.tv_grid_valid(vw, vh, 8), _ =>
  L.bool_and_lazy(L.tv_grid_valid(vw, vh, 9), _ =>
  L.bool_and_lazy(L.tv_grid_valid(vw, vh, 10), _ =>
  L.bool_and_lazy(L.tv_grid_valid(vw, vh, 11), _ =>
  L.tv_grid_valid(vw, vh, 12)))))))))))

law tv_grid_non_overlapping_all_counts:
  {L.bool_and_lazy(tv_grids_ok_for_vp(1280, 720), _ =>
   tv_grids_ok_for_vp(1920, 1080)) == True{} : Bool}

law tv_adaptive_text_bounds:
  {L.bool_and_lazy(L.tv_adaptive_text_ok(1280, 720), _ =>
   L.tv_adaptive_text_ok(1920, 1080)) == True{} : Bool}

# --- 15. Large-Group Scaling & Slide Sabotage Roman Column Laws ---

law scaling_mode_roundtrip:
  {L.bool_and_lazy(U32.is_eq(SC.scaling_mode_id("brackets"), 0), _ =>
   L.bool_and_lazy(U32.is_eq(SC.scaling_mode_id("teams"), 1), _ =>
   L.bool_and_lazy(U32.is_eq(SC.scaling_mode_id("audience"), 2), _ =>
   L.bool_and_lazy(U32.is_eq(SC.scaling_mode_id("bogus"), 0), _ =>
   L.bool_and_lazy(String.eq(SC.scaling_mode_from_id(0), "brackets"), _ =>
   L.bool_and_lazy(String.eq(SC.scaling_mode_from_id(1), "teams"), _ =>
   L.bool_and_lazy(String.eq(SC.scaling_mode_from_id(2), "audience"), _ =>
   String.eq(SC.scaling_mode_from_id(99), "brackets")))))))) == True{} : Bool}

law scaling_clamp_and_recommend:
  {L.bool_and_lazy(U32.is_eq(SC.clamp_team_count(0), 2), _ =>
   L.bool_and_lazy(U32.is_eq(SC.clamp_team_count(2), 2), _ =>
   L.bool_and_lazy(U32.is_eq(SC.clamp_team_count(3), 4), _ =>
   L.bool_and_lazy(U32.is_eq(SC.clamp_team_count(4), 4), _ =>
   L.bool_and_lazy(U32.is_eq(SC.clamp_team_count(5), 6), _ =>
   L.bool_and_lazy(U32.is_eq(SC.clamp_team_count(32), 6), _ =>
   L.bool_and_lazy(U32.is_eq(SC.recommended_team_count(10), 2), _ =>
   L.bool_and_lazy(U32.is_eq(SC.recommended_team_count(11), 4), _ =>
   L.bool_and_lazy(U32.is_eq(SC.recommended_team_count(20), 4), _ =>
   U32.is_eq(SC.recommended_team_count(32), 6)))))))))) == True{} : Bool}

def team2_balanced(+n: U32) -> Bool:
  +s0 = SC.team_size(n, 2, 0)
  +s1 = SC.team_size(n, 2, 1)
  +sum_ok = U32.is_eq(U32.add(s0, s1), n)
  +diff_ok = U32.is_le(U.u32_abs_diff(s0, s1), 1)
  Bool.and(sum_ok, diff_ok)

law scaling_team_balance_2:
  {L.bool_and_lazy(team2_balanced(2), _ =>
   L.bool_and_lazy(team2_balanced(7), _ =>
   L.bool_and_lazy(team2_balanced(10), _ =>
   L.bool_and_lazy(team2_balanced(15), _ =>
   L.bool_and_lazy(team2_balanced(31), _ =>
   team2_balanced(32)))))) == True{} : Bool}

def team4_balanced(+n: U32) -> Bool:
  +s0 = SC.team_size(n, 4, 0)
  +s1 = SC.team_size(n, 4, 1)
  +s2 = SC.team_size(n, 4, 2)
  +s3 = SC.team_size(n, 4, 3)
  +hi = U.u32_max(U.u32_max(s0, s1), U.u32_max(s2, s3))
  +lo = U.u32_min(U.u32_min(s0, s1), U.u32_min(s2, s3))
  +sum = U32.add(U32.add(s0, s1), U32.add(s2, s3))
  Bool.and(U32.is_eq(sum, n), U32.is_le(U32.sub(hi, lo), 1))

law scaling_team_balance_4:
  {L.bool_and_lazy(team4_balanced(4), _ =>
   L.bool_and_lazy(team4_balanced(9), _ =>
   L.bool_and_lazy(team4_balanced(13), _ =>
   L.bool_and_lazy(team4_balanced(18), _ =>
   L.bool_and_lazy(team4_balanced(31), _ =>
   team4_balanced(32)))))) == True{} : Bool}

def team6_balanced(+n: U32) -> Bool:
  +s0 = SC.team_size(n, 6, 0)
  +s1 = SC.team_size(n, 6, 1)
  +s2 = SC.team_size(n, 6, 2)
  +s3 = SC.team_size(n, 6, 3)
  +s4 = SC.team_size(n, 6, 4)
  +s5 = SC.team_size(n, 6, 5)
  +hi = U.u32_max(U.u32_max(U.u32_max(s0, s1), U.u32_max(s2, s3)), U.u32_max(s4, s5))
  +lo = U.u32_min(U.u32_min(U.u32_min(s0, s1), U.u32_min(s2, s3)), U.u32_min(s4, s5))
  +sum = U32.add(U32.add(U32.add(s0, s1), U32.add(s2, s3)), U32.add(s4, s5))
  Bool.and(U32.is_eq(sum, n), U32.is_le(U32.sub(hi, lo), 1))

law scaling_team_balance_6:
  {L.bool_and_lazy(team6_balanced(6), _ =>
   L.bool_and_lazy(team6_balanced(11), _ =>
   L.bool_and_lazy(team6_balanced(20), _ =>
   L.bool_and_lazy(team6_balanced(25), _ =>
   L.bool_and_lazy(team6_balanced(31), _ =>
   team6_balanced(32)))))) == True{} : Bool}

law scaling_team_idx_oob_zero:
  {L.bool_and_lazy(U32.is_eq(SC.team_size(32, 2, 2), 0), _ =>
   L.bool_and_lazy(U32.is_eq(SC.team_size(32, 4, 4), 0), _ =>
   U32.is_eq(SC.team_size(32, 6, 6), 0))) == True{} : Bool}

def aud_sum_ok(+n: U32, +mid: U32) -> Bool:
  +ac = SC.active_cast_count(n, mid)
  +au = SC.audience_count(n, mid)
  U32.is_eq(U32.add(ac, au), n)

law scaling_audience_cap_and_sum:
  {L.bool_and_lazy(U32.is_le(SC.active_cast_count(12, 2), 8), _ =>
   L.bool_and_lazy(U32.is_le(SC.active_cast_count(20, 2), 8), _ =>
   L.bool_and_lazy(U32.is_le(SC.active_cast_count(32, 2), 8), _ =>
   L.bool_and_lazy(aud_sum_ok(4, 2), _ =>
   L.bool_and_lazy(aud_sum_ok(8, 2), _ =>
   L.bool_and_lazy(aud_sum_ok(12, 2), _ =>
   L.bool_and_lazy(aud_sum_ok(20, 2), _ =>
   L.bool_and_lazy(aud_sum_ok(32, 2), _ =>
   L.bool_and_lazy(U32.is_eq(SC.is_active_cast(7, 2), 1), _ =>
   L.bool_and_lazy(U32.is_eq(SC.is_active_cast(8, 2), 0), _ =>
   U32.is_eq(SC.is_active_cast(8, 0), 1))))))))))) == True{} : Bool}

law scaling_suggest_large_group_rules:
  {L.bool_and_lazy(U32.is_eq(SC.suggest_large_group(4, 0), 0), _ =>
   L.bool_and_lazy(U32.is_eq(SC.suggest_large_group(8, 0), 0), _ =>
   L.bool_and_lazy(U32.is_eq(SC.suggest_large_group(9, 0), 1), _ =>
   L.bool_and_lazy(U32.is_eq(SC.suggest_large_group(12, 0), 1), _ =>
   L.bool_and_lazy(U32.is_eq(SC.suggest_large_group(32, 0), 1), _ =>
   L.bool_and_lazy(U32.is_eq(SC.suggest_large_group(12, 1), 0), _ =>
   L.bool_and_lazy(U32.is_eq(SC.suggest_large_group(32, 1), 0), _ =>
   L.bool_and_lazy(U32.is_eq(SC.suggest_large_group(12, 2), 0), _ =>
   U32.is_eq(SC.suggest_large_group(32, 2), 0))))))))) == True{} : Bool}

law slide_column_tier_boundaries:
  {L.bool_and_lazy(U32.is_eq(SC.slide_column_tier(0), 0), _ =>
   L.bool_and_lazy(U32.is_eq(SC.slide_column_tier(19), 0), _ =>
   L.bool_and_lazy(U32.is_eq(SC.slide_column_tier(20), 1), _ =>
   L.bool_and_lazy(U32.is_eq(SC.slide_column_tier(44), 1), _ =>
   L.bool_and_lazy(U32.is_eq(SC.slide_column_tier(45), 2), _ =>
   L.bool_and_lazy(U32.is_eq(SC.slide_column_tier(69), 2), _ =>
   L.bool_and_lazy(U32.is_eq(SC.slide_column_tier(70), 3), _ =>
   L.bool_and_lazy(U32.is_eq(SC.slide_column_tier(89), 3), _ =>
   L.bool_and_lazy(U32.is_eq(SC.slide_column_tier(90), 4), _ =>
   L.bool_and_lazy(U32.is_eq(SC.slide_column_tier(100), 4), _ =>
   L.bool_and_lazy(U32.is_eq(SC.slide_column_tier(101), 5), _ =>
   U32.is_eq(SC.slide_column_tier(140), 5)))))))))))) == True{} : Bool}

law slide_column_clamp_bounds:
  {L.bool_and_lazy(U32.is_eq(SC.clamp_column_height(150), 140), _ =>
   L.bool_and_lazy(U32.is_eq(SC.clamp_column_height(140), 140), _ =>
   L.bool_and_lazy(U32.is_eq(SC.clamp_column_height(100), 100), _ =>
   L.bool_and_lazy(U32.is_eq(SC.clamp_column_height(35), 35), _ =>
   U32.is_eq(SC.clamp_column_height(0), 0))))) == True{} : Bool}

def sample_slide_sab_state() -> T.GameState:
  T.GS_SlideSabotage{
    Nil{},
    Nil{},
    Nil{},
    1,
    [
      T.KVPair{"presenter_id", "p1"},
      T.KVPair{"assistant_id", "p2"},
      T.KVPair{"cheers", "4"},
      T.KVPair{"groans", "1"},
      T.KVPair{"col_h", "72"},
      T.KVPair{"peak_h", "84"},
      T.KVPair{"timeline", "35,47,59,72"},
      T.KVPair{"slide_marks", "0,2"}
    ]
  }

def slide_sab_telemetry_ok() -> Bool:
  +pres = GSSab.render_view(sample_slide_sab_state(), sample_players_2(), "present", 1, 2, T.LangEN{}, True{}, "")
  +awd = GSSab.render_view(sample_slide_sab_state(), sample_players_2(), "awards", 1, 2, T.LangEN{}, True{}, "")
  L.bool_and_lazy(String.contains(pres, "\"column_height\":72"), _ =>
  L.bool_and_lazy(String.contains(pres, "\"peak_height\":84"), _ =>
  L.bool_and_lazy(String.contains(pres, "\"column_tier\":3"), _ =>
  L.bool_and_lazy(String.contains(pres, "\"timeline\":[35,47,59,72]"), _ =>
  L.bool_and_lazy(String.contains(pres, "\"slide_marks\":[0,2]"), _ =>
  L.bool_and_lazy(String.contains(pres, "\"off_the_charts\":false"), _ =>
  L.bool_and_lazy(String.contains(awd, "\"column_height\":72"), _ =>
  L.bool_and_lazy(String.contains(awd, "\"peak_tier\":3"), _ =>
  L.bool_and_lazy(String.contains(awd, "\"slide_marks\":[0,2]"), _ =>
  L.bool_and_lazy(String.contains(awd, "\"voter_stats\":[]"), _ =>
  String.contains(awd, "\"presenter_pts\":400")))))))))))

law slide_sabotage_telemetry_fields:
  {slide_sab_telemetry_ok() == True{} : Bool}

# --- 16. Maratón Accent Folding, Fuzzy Matching, Smart Pinning & Jury Laws ---

law maraton_accent_case_norm:
  {L.bool_and_lazy(U.text_eq_norm("MÉXICO", "mexico"), _ =>
   L.bool_and_lazy(String.eq(U.norm_text("MÉXICO"), "mexico"), _ =>
   L.bool_and_lazy(String.eq(U.norm_text("Cartagena"), "cartagena"), _ =>
   L.bool_and_lazy(String.eq(U.norm_text("ÇàâäãåÊëÎïÔöõÛü"), "caaaaaeeiiooouu"), _ =>
   U.text_eq_norm("Crème Brûlée", "creme brulee"))))) == True{} : Bool}

law maraton_fuzzy_positives:
  {L.bool_and_lazy(U.fuzzy_match_norm("Cartajena", "Cartagena"), _ =>
   L.bool_and_lazy(U.fuzzy_match_norm("Einstien", "Einstein"), _ =>
   L.bool_and_lazy(U.edit_dist_le(1, "einstien", "einstein"), _ =>
   U.fuzzy_match_norm("Einstein", "Albert Einstein")))) == True{} : Bool}

law maraton_fuzzy_negatives:
  {L.bool_and_lazy(Bool.not(U.fuzzy_match_norm("Mars", "Jupiter")), _ =>
   L.bool_and_lazy(Bool.not(U.fuzzy_match_norm("a", "Argentina")), _ =>
   L.bool_and_lazy(Bool.not(U.fuzzy_match_norm("ab", "abcdef")), _ =>
   Bool.not(U.fuzzy_match_norm("Mars", "Mars"))))) == True{} : Bool}

law maraton_pin_last_option:
  {L.bool_and_lazy(GM.is_pin_last_option("All of the above"), _ =>
   L.bool_and_lazy(GM.is_pin_last_option("None of the above"), _ =>
   L.bool_and_lazy(GM.is_pin_last_option("Todas las anteriores"), _ =>
   L.bool_and_lazy(GM.is_pin_last_option("Ninguna de las anteriores"), _ =>
   Bool.not(GM.is_pin_last_option("Jupiter")))))) == True{} : Bool}

def pin_at_slot3(+sub: String, +pidx: U32, +want_raw: U32) -> Bool:
  U32.is_eq(U.list_get_u32(U32, GM.smart_perm_list(sub, pidx), 3, 99), want_raw)

law maraton_smart_perm_pins_slot3:
  {L.bool_and_lazy(pin_at_slot3("All of the above|Mars|Venus|Jupiter", 0, 0), _ =>
   L.bool_and_lazy(pin_at_slot3("All of the above|Mars|Venus|Jupiter", 1, 0), _ =>
   L.bool_and_lazy(pin_at_slot3("All of the above|Mars|Venus|Jupiter", 2, 0), _ =>
   L.bool_and_lazy(pin_at_slot3("All of the above|Mars|Venus|Jupiter", 3, 0), _ =>
   L.bool_and_lazy(pin_at_slot3("All of the above|Mars|Venus|Jupiter", 4, 0), _ =>
   pin_at_slot3("All of the above|Mars|Venus|Jupiter", 5, 0)))))) == True{} : Bool}

law maraton_fuzzy_vote_no_leak:
  {L.bool_and_lazy(Bool.not(GM.maraton_can_reveal_answer("fuzzy_vote")), _ =>
   Bool.not(maraton_view_leaks(GM.render_view(sample_maraton_state(), sample_players_2(), "fuzzy_vote", 1, 10, T.LangEN{}, False{}, "p2")))) == True{} : Bool}

# --- 17. v7 Tutorials, Auto-Skip, Whole-Game Pause, Quip Jinx/Upset & Slide Off-The-Charts Laws ---

law pause_majority_threshold:
  {L.bool_and_lazy(U32.is_eq(Eng.pause_majority_needed(0), 1), _ =>
   L.bool_and_lazy(U32.is_eq(Eng.pause_majority_needed(1), 1), _ =>
   L.bool_and_lazy(U32.is_eq(Eng.pause_majority_needed(2), 2), _ =>
   L.bool_and_lazy(U32.is_eq(Eng.pause_majority_needed(3), 2), _ =>
   L.bool_and_lazy(U32.is_eq(Eng.pause_majority_needed(4), 3), _ =>
   L.bool_and_lazy(U32.is_eq(Eng.pause_majority_needed(5), 3), _ =>
   U32.is_eq(Eng.pause_majority_needed(8), 5))))))) == True{} : Bool}

law tutorial_autoskip_rules:
  {L.bool_and_lazy(Eng.should_show_tutorial(0, T.G_QuipClash{}, False{}), _ =>
   L.bool_and_lazy(Bool.not(Eng.should_show_tutorial(0, T.G_QuipClash{}, True{})), _ =>
   L.bool_and_lazy(Bool.not(Eng.should_show_tutorial(1, T.G_QuipClash{}, False{})), _ =>
   L.bool_and_lazy(Eng.should_show_tutorial(1, T.G_Bluffalo{}, False{}), _ =>
   Bool.not(Eng.should_show_tutorial(2048, T.G_Maraton{}, False{})))))) == True{} : Bool}

def game_bit_distinct_ok() -> Bool:
  +b_all = U32.or(Eng.game_bit(T.G_QuipClash{}),
    U32.or(Eng.game_bit(T.G_Bluffalo{}),
    U32.or(Eng.game_bit(T.G_DoodleDuel{}),
    U32.or(Eng.game_bit(T.G_VibeScale{}),
    U32.or(Eng.game_bit(T.G_SlideSabotage{}),
    U32.or(Eng.game_bit(T.G_ClueBabble{}),
    U32.or(Eng.game_bit(T.G_FleaMarket{}),
    U32.or(Eng.game_bit(T.G_HousemateChaos{}),
    U32.or(Eng.game_bit(T.G_SortSprint{}),
    U32.or(Eng.game_bit(T.G_ChoresFromHell{}),
    U32.or(Eng.game_bit(T.G_DreamDeck{}),
    Eng.game_bit(T.G_Maraton{}))))))))))))
  L.bool_and_lazy(U32.is_eq(b_all, 4095), _ =>
  L.bool_and_lazy(U32.is_eq(Eng.game_bit(T.G_Lobby{}), 0), _ =>
  U32.is_eq(U32.and(Eng.game_bit(T.G_QuipClash{}), Eng.game_bit(T.G_Maraton{})), 0)))

law game_bit_distinct:
  {game_bit_distinct_ok() == True{} : Bool}

def sample_qc_jinx_state() -> T.GameState:
  T.GS_QuipClash{
    [T.PRef{0, "p1", "p2", "Best pizza topping", "Mejor ingrediente", "", "", "", "", "r1"}],
    [
      T.EntryRec{"e0_p1", "p1", 0, "¡Piña!", "", 1, False{}},
      T.EntryRec{"e0_p2", "p2", 0, "pina", "", 1, False{}}
    ],
    [T.VoteItem{"p3", 0, "e0_p1", 0}],
    0,
    [T.KVPair{"round", "1"}, T.KVPair{"slot", "0"}]
  }

def quip_clash_jinx_ok() -> Bool:
  +v = GQC.render_view(sample_qc_jinx_state(), sample_players_2(), "reveal", 1, 3, T.LangEN{}, True{}, "")
  L.bool_and_lazy(GQC.is_jinx_duel([
    T.EntryRec{"a", "p1", 0, "¡Piña!", "", 1, False{}},
    T.EntryRec{"b", "p2", 0, "  pina  ", "", 1, False{}}
  ]), _ =>
  L.bool_and_lazy(Bool.not(GQC.is_jinx_duel([
    T.EntryRec{"a", "p1", 0, "tacos", "", 1, False{}},
    T.EntryRec{"b", "p2", 0, "pizza", "", 1, False{}}
  ])), _ =>
  L.bool_and_lazy(String.contains(v, "\"is_jinx\":true"), _ =>
  String.contains(v, "\"points\":0"))))

law quip_clash_jinx_norm:
  {quip_clash_jinx_ok() == True{} : Bool}

def sample_qc_upset_state() -> T.GameState:
  T.GS_QuipClash{
    [T.PRef{0, "p1", "p2", "Prompt", "Pregunta", "", "", "", "", "r1"}],
    [
      T.EntryRec{"e0_p1", "p1", 0, "A", "", 1, False{}},
      T.EntryRec{"e0_p2", "p2", 0, "B", "", 1, False{}}
    ],
    [T.VoteItem{"p3", 0, "e0_p2", 0}],
    0,
    [T.KVPair{"round", "1"}, T.KVPair{"slot", "0"}, T.KVPair{"upset_bonus", "1"}, T.KVPair{"upset_winner_id", "p2"}]
  }

def quip_clash_upset_ok() -> Bool:
  +rv = GQC.render_view(sample_qc_upset_state(), sample_players_2(), "reveal", 1, 3, T.LangEN{}, True{}, "")
  L.bool_and_lazy(String.contains(rv, "\"upset_bonus\":true"), _ =>
  L.bool_and_lazy(String.contains(rv, "\"upset_winner_id\":\"p2\""), _ =>
  String.contains(rv, "\"is_jinx\":false")))

law quip_clash_upset_bonus_flag:
  {quip_clash_upset_ok() == True{} : Bool}

law slide_column_off_the_charts_tier5:
  {L.bool_and_lazy(U32.is_eq(SC.slide_column_tier(100), 4), _ =>
   L.bool_and_lazy(U32.is_eq(SC.slide_column_tier(101), 5), _ =>
   L.bool_and_lazy(U32.is_eq(SC.slide_column_tier(125), 5), _ =>
   U32.is_eq(SC.slide_column_tier(140), 5)))) == True{} : Bool}

law slide_column_clamp_140:
  {L.bool_and_lazy(U32.is_eq(SC.clamp_column_height(999), 140), _ =>
   L.bool_and_lazy(U32.is_eq(SC.clamp_column_height(141), 140), _ =>
   L.bool_and_lazy(U32.is_eq(SC.clamp_column_height(140), 140), _ =>
   U32.is_eq(SC.clamp_column_height(112), 112)))) == True{} : Bool}

def sample_slide_sab_otc_state() -> T.GameState:
  T.GS_SlideSabotage{
    Nil{},
    Nil{},
    Nil{},
    2,
    [
      T.KVPair{"presenter_id", "p1"},
      T.KVPair{"assistant_id", "p2"},
      T.KVPair{"cheers", "9"},
      T.KVPair{"groans", "2"},
      T.KVPair{"col_h", "128"},
      T.KVPair{"peak_h", "134"},
      T.KVPair{"timeline", "35,75,112,128"},
      T.KVPair{"slide_marks", "0,2"},
      T.KVPair{"slide_cap_0", "Slide One"},
      T.KVPair{"slide_cap_1", "Slide Two"},
      T.KVPair{"slide_cap_2", ""},
      T.KVPair{"vstat_p1_c", "6"},
      T.KVPair{"vstat_p1_g", "0"},
      T.KVPair{"vstat_p2_c", "3"},
      T.KVPair{"vstat_p2_g", "2"},
      T.KVPair{"last_react", "p2|Leo|groan|11"}
    ]
  }

def slide_sab_otc_ok() -> Bool:
  +awd = GSSab.render_view(sample_slide_sab_otc_state(), sample_players_2(), "awards", 1, 2, T.LangEN{}, True{}, "")
  L.bool_and_lazy(String.contains(awd, "\"column_tier\":5"), _ =>
  L.bool_and_lazy(String.contains(awd, "\"peak_tier\":5"), _ =>
  L.bool_and_lazy(String.contains(awd, "\"off_the_charts\":true"), _ =>
  L.bool_and_lazy(String.contains(awd, "\"slide_captions\":[\"Slide One\",\"Slide Two\",\"\"]"), _ =>
  L.bool_and_lazy(String.contains(awd, "\"top_fan_name\":\"Ana\""), _ =>
  L.bool_and_lazy(String.contains(awd, "\"top_critic_name\":\"Leo\""), _ =>
  String.contains(awd, "\"seq\":11")))))))

law slide_sabotage_off_the_charts_telemetry:
  {slide_sab_otc_ok() == True{} : Bool}

# --- 18. v8 VIP Remote, Lobby Voting & Maratón Autosave Laws ---

law maraton_save_hub_view_norm:
  {L.bool_and_lazy(String.eq(MS.normalize_hub_view("shelf"), "shelf"), _ =>
   L.bool_and_lazy(String.eq(MS.normalize_hub_view("  WII  "), "wii"), _ =>
   L.bool_and_lazy(String.eq(MS.normalize_hub_view("wii"), "wii"), _ =>
   String.eq(MS.normalize_hub_view("carousel"), "shelf")))) == True{} : Bool}

law lobby_vote_auto_view_board:
  {L.bool_and_lazy(String.eq(MS.vote_hub_view_for_open(True{}), "wii"), _ =>
   String.eq(MS.vote_hub_view_for_open(False{}), "shelf")) == True{} : Bool}

law maraton_save_drawer_mode_norm:
  {L.bool_and_lazy(String.eq(MS.normalize_drawer_mode("open"), "open"), _ =>
   L.bool_and_lazy(String.eq(MS.normalize_drawer_mode(" CLOSED "), "closed"), _ =>
   L.bool_and_lazy(String.eq(MS.normalize_drawer_mode("auto"), "auto"), _ =>
   String.eq(MS.normalize_drawer_mode("invalid"), "auto")))) == True{} : Bool}

law maraton_save_goal_clamp:
  {L.bool_and_lazy(U32.is_eq(MS.clamp_save_goal(10), 10), _ =>
   L.bool_and_lazy(U32.is_eq(MS.clamp_save_goal(21), 21), _ =>
   L.bool_and_lazy(U32.is_eq(MS.clamp_save_goal(42), 42), _ =>
   L.bool_and_lazy(U32.is_eq(MS.clamp_save_goal(0), 42), _ =>
   U32.is_eq(MS.clamp_save_goal(99), 42))))) == True{} : Bool}

def sample_game_votes() -> List<&2, T.VoteRec>:
  [
    T.VoteItem{"p1", 0, "maraton", 1},
    T.VoteItem{"p2", 0, "quip_clash", 1},
    T.VoteItem{"p3", 0, "maraton", 1}
  ]

def lobby_game_votes_ok() -> Bool:
  +vs = sample_game_votes()
  +vs_tie = {([T.VoteItem{"p1", 0, "bluffalo", 1}, T.VoteItem{"p2", 0, "maraton", 1}]) : List<&2, T.VoteRec>}
  +vs_upd = Eng.upsert_game_vote(vs, "p1", "quip_clash")
  L.bool_and_lazy(U32.is_eq(Eng.count_game_votes(vs, "maraton"), 2), _ =>
  L.bool_and_lazy(U32.is_eq(Eng.count_game_votes(vs, "quip_clash"), 1), _ =>
  L.bool_and_lazy(U32.is_eq(Eng.count_game_votes(vs, "dream_deck"), 0), _ =>
  L.bool_and_lazy(String.eq(Eng.leading_game(vs, "quip_clash"), "maraton"), _ =>
  L.bool_and_lazy(String.eq(Eng.leading_game(vs_tie, "maraton"), "maraton"), _ =>
  L.bool_and_lazy(String.eq(Eng.leading_game(Nil{}, "vibe_scale"), "vibe_scale"), _ =>
  String.eq(Eng.leading_game(vs_upd, "maraton"), "quip_clash")))))))

law lobby_game_votes_count_and_lead:
  {lobby_game_votes_ok() == True{} : Bool}

def mk_msave(id: String, rc: String, turn: U32) -> T.MaratonSave:
  T.MSave{id, rc, 42, turn, 0, "", "en", Nil{}}

def maraton_save_upsert_cap_ok() -> Bool:
  +s0 = {([
    mk_msave("a", "AAAA", 1),
    mk_msave("b", "BBBB", 2),
    mk_msave("c", "CCCC", 3),
    mk_msave("d", "DDDD", 4),
    mk_msave("e", "EEEE", 5)
  ]) : List<&2, T.MaratonSave>}
  +s1 = MS.upsert_save(s0, mk_msave("f", "FFFF", 6))
  +s2 = MS.upsert_save(s1, mk_msave("c2", "CCCC", 9))
  +s_del = MS.delete_save(s2, "*")
  L.bool_and_lazy(U32.is_eq(U.list_len_u32(T.MaratonSave, s1), MS.max_saves()), _ =>
  L.bool_and_lazy(U32.is_eq(U.list_len_u32(T.MaratonSave, s2), MS.max_saves()), _ =>
  L.bool_and_lazy(String.eq(MS.save_id_of(U.list_get_u32(T.MaratonSave, s2, 0, mk_msave("x", "XXXX", 0))), "c2"), _ =>
  U32.is_eq(U.list_len_u32(T.MaratonSave, s_del), 0))))

law maraton_save_upsert_and_cap:
  {maraton_save_upsert_cap_ok() == True{} : Bool}

# --- 19. v8.6 Runtime Anti-Overlap Solver Proofs ---

def runtime_clamp_ok() -> Bool:
  +b1 = {L.BoxRec{1, 1200, 680, 200, 100, False{}} : L.BoxItem}
  +c1 = L.clamp_box_to_vp(b1, 1280, 720)
  +b2 = {L.BoxRec{2, 500, 900, 80, 40, False{}} : L.BoxItem}
  +c2 = L.clamp_box_to_vp(b2, 390, 844)
  L.bool_and_lazy(L.box_inside_vp(c1, 1280, 720), _ =>
  L.bool_and_lazy(L.box_inside_vp(c2, 390, 844), _ =>
  L.bool_and_lazy(U32.is_eq(L.box_x(c1), 1080), _ =>
  U32.is_eq(L.box_y(c1), 620))))

law runtime_overlap_clamp_inside_vp:
  {runtime_clamp_ok() == True{} : Bool}

def box_same_pos(+a: L.BoxItem, +b: L.BoxItem) -> Bool:
  L.bool_and_lazy(U32.is_eq(L.box_x(a), L.box_x(b)), _ =>
    U32.is_eq(L.box_y(a), L.box_y(b)))

def runtime_pinned_ok() -> Bool:
  +p1 = {L.BoxRec{1, 100, 100, 200, 120, True{}} : L.BoxItem}
  +p2 = {L.BoxRec{2, 150, 130, 180, 100, True{}} : L.BoxItem}
  +m1 = {L.BoxRec{3, 120, 110, 90, 40, False{}} : L.BoxItem}
  +sep_h = L.separate_pair_mode(m1, p1, 1280, 720, 6, 1)
  +sep_v = L.separate_pair_mode(m1, p1, 1280, 720, 6, 2)
  +sep_2d = L.separate_pair_mode(m1, p1, 1280, 720, 6, 0)
  +res = L.resolve_box_list([p1, p2, m1], 1280, 720, 6, 0)
  +rp1 = U.list_get_u32(L.BoxItem, res, 0, m1)
  +rp2 = U.list_get_u32(L.BoxItem, res, 1, m1)
  L.bool_and_lazy(box_same_pos(p1, sep_h), _ =>
  L.bool_and_lazy(box_same_pos(p1, sep_v), _ =>
  L.bool_and_lazy(box_same_pos(p1, sep_2d), _ =>
  L.bool_and_lazy(box_same_pos(p1, rp1), _ =>
  box_same_pos(p2, rp2)))))

law runtime_overlap_pinned_invariant:
  {runtime_pinned_ok() == True{} : Bool}

def all_boxes_inside(xs: List<&2, L.BoxItem>, +vw: U32, +vh: U32) -> Bool:
  match xs:
    case Nil{}: True{}
    case Con{h, t}:
      L.bool_and_lazy(L.box_inside_vp(h, vw, vh), _ => all_boxes_inside(t, vw, vh))

def runtime_sep_h_ok() -> Bool:
  +xs = {([
    L.BoxRec{1, 400, 300, 80, 32, False{}},
    L.BoxRec{2, 400, 300, 80, 32, False{}},
    L.BoxRec{3, 400, 300, 80, 32, False{}}
  ]) : List<&2, L.BoxItem>}
  +res = L.resolve_box_list(xs, 1280, 720, 6, 1)
  L.bool_and_lazy(U32.is_zero(L.count_box_overlaps(res, 6)), _ =>
    all_boxes_inside(res, 1280, 720))

law runtime_overlap_separates_h:
  {runtime_sep_h_ok() == True{} : Bool}

def runtime_sep_v_ok() -> Bool:
  +card = {L.BoxRec{1, 300, 220, 300, 180, True{}} : L.BoxItem}
  +banner = {L.BoxRec{2, 340, 210, 220, 44, False{}} : L.BoxItem}
  +res = L.resolve_box_list([card, banner], 1280, 720, 6, 2)
  +rc = U.list_get_u32(L.BoxItem, res, 0, banner)
  L.bool_and_lazy(U32.is_zero(L.count_box_overlaps(res, 6)), _ =>
  L.bool_and_lazy(box_same_pos(card, rc), _ =>
    all_boxes_inside(res, 1280, 720)))

law runtime_overlap_separates_v:
  {runtime_sep_v_ok() == True{} : Bool}

def runtime_2d_multi_ok() -> Bool:
  +c1 = {L.BoxRec{1, 500, 240, 220, 140, True{}} : L.BoxItem}
  +c2 = {L.BoxRec{2, 800, 240, 220, 140, True{}} : L.BoxItem}
  +b1 = {L.BoxRec{3, 560, 260, 120, 40, False{}} : L.BoxItem}
  +b2 = {L.BoxRec{4, 570, 265, 120, 40, False{}} : L.BoxItem}
  +res = L.resolve_box_list([c1, c2, b1, b2], 1280, 720, 6, 0)
  +rc1 = U.list_get_u32(L.BoxItem, res, 0, b1)
  +rc2 = U.list_get_u32(L.BoxItem, res, 1, b1)
  +js = L.resolve_overlaps_json("{\"vw\":1280,\"vh\":720,\"gap\":6,\"mode\":0,\"rects\":[{\"id\":1,\"x\":500,\"y\":240,\"w\":220,\"h\":140,\"pinned\":true},{\"id\":2,\"x\":800,\"y\":240,\"w\":220,\"h\":140,\"pinned\":true},{\"id\":3,\"x\":560,\"y\":260,\"w\":120,\"h\":40,\"pinned\":false},{\"id\":4,\"x\":570,\"y\":265,\"w\":120,\"h\":40,\"pinned\":false}]}")
  L.bool_and_lazy(U32.is_zero(L.count_box_overlaps(res, 6)), _ =>
  L.bool_and_lazy(box_same_pos(c1, rc1), _ =>
  L.bool_and_lazy(box_same_pos(c2, rc2), _ =>
  L.bool_and_lazy(all_boxes_inside(res, 1280, 720), _ =>
    U.str_contains_norm(js, "remaining")))))

law runtime_overlap_2d_multi_pass_zero_remaining:
  {runtime_2d_multi_ok() == True{} : Bool}

# --- 20. v8.7 Wall-Clock Tick & 2-Player Quip Clash Duet Laws ---

def wall_clock_tick_ok() -> Bool:
  L.bool_and_lazy(U32.is_eq(U.elapsed_ms_clamped(1000n, 1000n), 0), _ =>
  L.bool_and_lazy(U32.is_eq(U.elapsed_ms_clamped(1000n, 950n), 0), _ =>
  L.bool_and_lazy(U32.is_eq(U.elapsed_ms_clamped(1000n, 1125n), 125), _ =>
    U32.is_eq(U.elapsed_ms_clamped(1000n, 5000n), 1000))))

law wall_clock_tick_clamped_and_monotonic:
  {wall_clock_tick_ok() == True{} : Bool}

def qc_duet_step_phase(st: T.GameStep) -> String:
  match st:
    case T.GStep{_, _, _, _, _, _, nph, _, _, _, _, _, _}: nph

def qc_duet_step_state(st: T.GameStep) -> T.GameState:
  match st:
    case T.GStep{_, _, _, _, ngs, _, _, _, _, _, _, _, _}: ngs

def qc_duet_prompt_count(gs: T.GameState, +rtag: String) -> U32:
  match gs:
    case T.GS_QuipClash{prompts, _, _, _, _}:
      U.list_len_u32(T.PromptRef, GQC.prompts_for_round(prompts, rtag))
    case _: 0

def qc_duet_vote_entry_count(gs: T.GameState, +slot: U32) -> U32:
  match gs:
    case T.GS_QuipClash{_, entries, _, _, _}:
      U.count_entries_slot(entries, slot, 0)
    case _: 0

def qc_duet_all_sub_ok(gi: T.GameInit) -> Bool:
  match gi:
    case T.GInit{+gs0, +ph0, +rd0, +tr0, +tm0, +tt0, +sd0}:
      +ps = sample_players_2()
      +pcnt = qc_duet_prompt_count(gs0, "r1")
      +s1 = GQC.on_action(gs0, ps, ph0, rd0, tr0, tm0, tt0, sd0, T.LangEN{}, "p1", "submit", J.parse("{\"slot\":0,\"text\":\"A\"}"))
      +s2 = GQC.on_action(qc_duet_step_state(s1), ps, qc_duet_step_phase(s1), rd0, tr0, tm0, tt0, sd0, T.LangEN{}, "p2", "submit", J.parse("{\"slot\":0,\"text\":\"B\"}"))
      +s3 = GQC.on_action(qc_duet_step_state(s2), ps, qc_duet_step_phase(s2), rd0, tr0, tm0, tt0, sd0, T.LangEN{}, "p1", "submit", J.parse("{\"slot\":1,\"text\":\"C\"}"))
      +s4 = GQC.on_action(qc_duet_step_state(s3), ps, qc_duet_step_phase(s3), rd0, tr0, tm0, tt0, sd0, T.LangEN{}, "p2", "submit", J.parse("{\"slot\":1,\"text\":\"D\"}"))
      +gs4 = qc_duet_step_state(s4)
      +ph4 = qc_duet_step_phase(s4)
      +ec4 = qc_duet_vote_entry_count(gs4, 0)
      +vv = GQC.render_view(gs4, ps, ph4, rd0, tr0, T.LangEN{}, False{}, "p1")
      +v1 = GQC.on_action(gs4, ps, ph4, rd0, tr0, tm0, tt0, sd0, T.LangEN{}, "p1", "vote", J.parse("{\"choice\":\"bot_0\"}"))
      +v2 = GQC.on_action(qc_duet_step_state(v1), ps, qc_duet_step_phase(v1), rd0, tr0, tm0, tt0, sd0, T.LangEN{}, "p2", "vote", J.parse("{\"choice\":\"bot_0\"}"))
      L.bool_and_lazy(U32.is_eq(pcnt, 2), _ =>
      L.bool_and_lazy(String.eq(ph4, "vote"), _ =>
      L.bool_and_lazy(U32.is_eq(ec4, 3), _ =>
      L.bool_and_lazy(String.contains(vv, "\"can_vote\":true"), _ =>
        String.eq(qc_duet_step_phase(v2), "reveal")))))

def quip_clash_duet_flow_ok() -> Bool:
  +ps = sample_players_2()
  +pitems = {([
    T.PItem{"d1", "Prompt one", "Pregunta uno", "", "", "", "", "normal"},
    T.PItem{"d2", "Prompt two", "Pregunta dos", "", "", "", "", "normal"},
    T.PItem{"d3", "Finale one", "Final uno", "", "", "", "", "finale"}
  ]) : List<&2, T.PromptItem>}
  qc_duet_all_sub_ok(GQC.init(ps, pitems, 42))

law quip_clash_duet_two_prompts_and_bot:
  {quip_clash_duet_flow_ok() == True{} : Bool}

# --- 21. v9.0 3D glTF Model Route Safety Law ---

law model_route_safe_glb_only:
  {Bool.and(
    asset_route_is_bin(AP.resolve_asset_route("/models/tv_intro_scene.glb"), "web/models/tv_intro_scene.glb", "model/gltf-binary"),
    Bool.and(
      asset_route_is_none(AP.resolve_asset_route("/models/../src/main.bend")),
      Bool.and(
        asset_route_is_none(AP.resolve_asset_route("/models/.hidden.glb")),
        asset_route_is_none(AP.resolve_asset_route("/models/evil.js"))
      )
    )
  ) == True{} : Bool}

# --- 22. v9.2 Studio OST Music Route Safety Law ---

law music_route_safe_mp3_only:
  {Bool.and(
    asset_route_is_bin(AP.resolve_asset_route("/music/lobby.mp3"), "web/music/lobby.mp3", "audio/mpeg"),
    Bool.and(
      asset_route_is_bin(AP.resolve_asset_route("/music/stings/quip_slam.mp3"), "web/music/stings/quip_slam.mp3", "audio/mpeg"),
      Bool.and(
        asset_route_is_none(AP.resolve_asset_route("/music/../src/main.bend")),
        Bool.and(
          asset_route_is_none(AP.resolve_asset_route("/music/.hidden.mp3")),
          asset_route_is_none(AP.resolve_asset_route("/music/evil.js"))
        )
      )
    )
  ) == True{} : Bool}

# --- 23. v9.3 Classic Pack Overhaul Laws ---

def law_player_score(ps: List<&2, T.Player>, +pid: String) -> U32:
  match ps:
    case Nil{}: 0
    case Con{T.PlayerRec{id, _, _, _, _, sc, _}, t}:
      U.if_lazy(U32, String.eq(id, pid), _ => sc, _ => law_player_score(t, pid))

def doodle_duet_tie_check(st: T.GameStep) -> Bool:
  match st:
    case T.GStep{_, _, _, _, gs, +ps, _, _, _, _, _, _, _}:
      +rv = GD.render_view(gs, ps, "reveal", 1, 2, T.LangEN{}, True{}, "")
      +no_uw = String.contains(rv, "\"underdog_won\":false")
      +p1_ok = U32.is_eq(law_player_score(ps, "p1"), 750)
      +p2_ok = U32.is_eq(law_player_score(ps, "p2"), 750)
      Bool.and(no_uw, Bool.and(p1_ok, p2_ok))

def doodle_duet_tie_ok() -> Bool:
  +ps = sample_players_2()
  +pr = {T.PRef{0, "p1", "p2", "Test Title", "Titulo", "", "", "", "", "title"} : T.PromptRef}
  +es = {[
    T.EntryRec{"c_0", "p1", 0, "Champ", "{}", 1, False{}},
    T.EntryRec{"x_0", "p2", 0, "Chall", "{}", 2, False{}}
  ] : List<&2, T.Entry>}
  +vs = {[
    T.VoteItem{"p1", 0, "champ", 0},
    T.VoteItem{"p2", 0, "challenger", 0}
  ] : List<&2, T.VoteRec>}
  doodle_duet_tie_check(GD.score_and_enter_reveal([pr], es, vs, 0, Nil{}, ps, 1, 2, 7, T.LangEN{}))

law doodle_duel_duet_tie_not_underdog:
  {doodle_duet_tie_ok() == True{} : Bool}

law audio_doodle_underdog_won_cue:
  {Bool.and(
    String.contains(C.audio_transition_cues("{\"game_id\":\"doodle_duel\",\"phase\":\"vote\",\"view\":{}}", "{\"game_id\":\"doodle_duel\",\"phase\":\"reveal\",\"view\":{\"underdog_won\":true}}"), "tag_in_roar"),
    Bool.and(
      String.contains(C.audio_transition_cues("{\"game_id\":\"doodle_duel\",\"phase\":\"draw_challenger\",\"view\":{}}", "{\"game_id\":\"doodle_duel\",\"phase\":\"vote\",\"view\":{}}"), "wrestling_bell"),
      Bool.and(
        String.contains(C.audio_transition_cues("{\"game_id\":\"quip_clash\",\"phase\":\"vote\",\"view\":{}}", "{\"game_id\":\"quip_clash\",\"phase\":\"reveal\",\"view\":{\"is_jinx\":true}}"), "ignorancia_trombone"),
        Bool.and(
          String.contains(C.audio_transition_cues("{\"game_id\":\"bluffalo\",\"phase\":\"vote\",\"view\":{}}", "{\"game_id\":\"bluffalo\",\"phase\":\"reveal\",\"view\":{\"all_fooled\":true}}"), "bluff_boing"),
          Bool.and(
            String.contains(C.audio_transition_cues("{\"game_id\":\"vibe_scale\",\"phase\":\"guess\",\"view\":{}}", "{\"game_id\":\"vibe_scale\",\"phase\":\"reveal\",\"view\":{\"bullseye_hit\":true}}"), "medal_gold"),
            String.eq(C.audio_action_cue("like", True{}), "clue_chime")
          )
        )
      )
    )
  ) == True{} : Bool}

# --- 24. v9.4 Original Pack Overhaul Laws ---

def slide_sab_cap_and_self_vote_check(otc_pts: U32 & U32) -> Bool:
  (+p_pts, _) = otc_pts
  L.bool_and_lazy(U32.is_eq(p_pts, 800), _ =>
  L.bool_and_lazy(Bool.not(GSSab.is_awards_voter("p1", "p1", "p2", 4)), _ =>
  L.bool_and_lazy(Bool.not(GSSab.is_awards_voter("p2", "p1", "p2", 4)), _ =>
  L.bool_and_lazy(GSSab.is_awards_voter("p3", "p1", "p2", 4), _ =>
  L.bool_and_lazy(GSSab.is_awards_voter("p1", "p1", "p2", 2), _ =>
  U32.is_eq(GSSab.eligible_awards_voters(4), 2))))))

def slide_sab_cap_and_self_vote_ok() -> Bool:
  slide_sab_cap_and_self_vote_check(GSSab.calc_award_pts(Nil{}, [T.KVPair{"cheers", "25"}, T.KVPair{"customized", "0"}], 1))

law slide_sabotage_cheer_cap_and_self_vote:
  {slide_sab_cap_and_self_vote_ok() == True{} : Bool}

law clue_babble_no_substring_leak_and_plural_match:
  {L.bool_and_lazy(GC.clue_contains_secret("toaster oven", "Toaster"), _ =>
   L.bool_and_lazy(Bool.not(GC.clue_contains_secret("hot bread", "Toaster")), _ =>
   L.bool_and_lazy(GC.guess_matches_secret("Toasters", "Toaster"), _ =>
   L.bool_and_lazy(GC.guess_matches_secret("Tostadores", "Tostador"), _ =>
   Bool.not(GC.guess_matches_secret("Banana", "Toaster")))))) == True{} : Bool}

def flea_market_reveal_ok() -> Bool:
  +es = {[T.EntryRec{"fm_p1", "p1", 1, "Glow Owl", "Rare", 180, False{}}] : List<&2, T.Entry>}
  +vs = {[T.VoteItem{"p2", 1, "fm_p1", 0}] : List<&2, T.VoteRec>}
  +kv = {[T.KVPair{"cash_p1", "320"}, T.KVPair{"haggled_p1", "1"}, T.KVPair{"twist_seed", "5"}] : List<&2, T.KV>}
  +st = {T.GS_FleaMarket{Nil{}, es, vs, 0, kv} : T.GameState}
  +rv = GFM.render_view(st, sample_players_2(), "reveal", 1, 1, T.LangEN{}, True{}, "")
  L.bool_and_lazy(String.contains(rv, "\"owner_id\":\"p1\""), _ =>
  L.bool_and_lazy(String.contains(rv, "\"bid_bonus\":350"), _ =>
  L.bool_and_lazy(String.contains(rv, "\"cash_left\":320"), _ =>
  String.contains(rv, "\"haggled\":true"))))

law flea_market_reveal_emits_owner_and_formula:
  {flea_market_reveal_ok() == True{} : Bool}

def step_err_code_eq(st: T.GameStep, +want: String) -> Bool:
  match st:
    case T.GStep{ok, code, _, _, _, _, _, _, _, _, _, _, _}:
      Bool.and(Bool.not(ok), String.eq(code, want))

def housemate_bravo_single_ok() -> Bool:
  +vs = {[T.VoteItem{"p1", 901, "p2", 0}] : List<&2, T.VoteRec>}
  +ps = {[
    T.PlayerRec{"p1", "Ana", "t1", "owl", "#111111", 0, True{}},
    T.PlayerRec{"p2", "Leo", "t2", "fox", "#222222", 0, False{}},
    T.PlayerRec{"p3", "Sol", "t3", "cat", "#333333", 0, False{}}
  ] : List<&2, T.Player>}
  step_err_code_eq(
    GH.handle_bravo(Nil{}, Nil{}, vs, 0, Nil{}, ps, "vote", 1, 2, 10000, 30000, 7, "p1", J.parse("{\"choice\":\"p3\"}")),
    "ALREADY_BRAVOED")

law housemate_bravo_single_per_episode:
  {housemate_bravo_single_ok() == True{} : Bool}

# --- 25. v9.5 Arcade Pack Overhaul Laws ---

def step_is_ok(st: T.GameStep) -> Bool:
  match st:
    case T.GStep{ok, _, _, _, _, _, _, _, _, _, _, _, _}:
      ok

def chores_tap_seq_ok() -> Bool:
  +e = {T.EntryRec{"t1", "p1", 0, "tap_seq", "1,3,2,4", 0, False{}} : T.Entry}
  +ps = sample_players_2()
  +bad = GCF.handle_complete_check(Some{e}, Nil{}, Nil{}, Nil{}, Nil{}, ps, 1, 3, 20000, 45000, 7, T.LangEN{}, "p1", "1,2,3,4")
  +empty = GCF.handle_complete_check(Some{e}, Nil{}, Nil{}, Nil{}, Nil{}, ps, 1, 3, 20000, 45000, 7, T.LangEN{}, "p1", "")
  +good = GCF.handle_complete_check(Some{e}, Nil{}, Nil{}, Nil{}, Nil{}, ps, 1, 3, 20000, 45000, 7, T.LangEN{}, "p1", "1,3,2,4")
  L.bool_and_lazy(step_err_code_eq(bad, "WRONG_CODE"), _ =>
  L.bool_and_lazy(step_err_code_eq(empty, "WRONG_CODE"), _ =>
  step_is_ok(good)))

law chores_tap_seq_rejects_wrong_code:
  {chores_tap_seq_ok() == True{} : Bool}

def sort_sprint_next_team_ok() -> Bool:
  +ps = sample_players_2()
  +r1 = GSS.render_board_view(ps, 1, 4, T.LangEN{}, False{})
  +r2 = GSS.render_board_view(ps, 2, 4, T.LangEN{}, False{})
  L.bool_and_lazy(String.contains(r1, "Team B"), _ =>
  String.contains(r2, "Team A"))

law sort_sprint_next_team_alternates:
  {sort_sprint_next_team_ok() == True{} : Bool}

def sample_players_9() -> List<&2, T.Player>:
  [
    T.PlayerRec{"p1", "A", "t1", "owl", "#111111", 0, True{}},
    T.PlayerRec{"p2", "B", "t2", "fox", "#222222", 0, False{}},
    T.PlayerRec{"p3", "C", "t3", "cat", "#333333", 0, False{}},
    T.PlayerRec{"p4", "D", "t4", "dog", "#444444", 0, False{}},
    T.PlayerRec{"p5", "E", "t5", "bee", "#555555", 0, False{}},
    T.PlayerRec{"p6", "F", "t6", "elk", "#666666", 0, False{}},
    T.PlayerRec{"p7", "G", "t7", "yak", "#777777", 0, False{}},
    T.PlayerRec{"p8", "H", "t8", "koi", "#888888", 0, False{}},
    T.PlayerRec{"p9", "I", "t9", "jay", "#999999", 0, False{}}
  ]

def dream_deck_spectator_ok() -> Bool:
  +ps9 = sample_players_9()
  +kv = {[T.KVPair{"storyteller_id", "p1"}, T.KVPair{"clue", "Mist"}] : List<&2, T.KV>}
  +spec = GDD.render_decoy_view(Nil{}, Nil{}, kv, ps9, 1, T.LangEN{}, False{}, "p9")
  +decoy = GDD.render_decoy_view(Nil{}, Nil{}, kv, ps9, 1, T.LangEN{}, False{}, "p2")
  L.bool_and_lazy(Bool.not(String.contains(spec, "\"hand\"")), _ =>
  L.bool_and_lazy(String.contains(spec, "\"storyteller_queue_note\""), _ =>
  String.contains(decoy, "\"hand\"")))

law dream_deck_spectator_omits_hand:
  {dream_deck_spectator_ok() == True{} : Bool}

# --- 26. v9.6 Party Atmosphere, Avatar Picker & Live Emotes Laws ---

def set_avatar_pair_ok(p1: T.Player, p2: T.Player) -> Bool:
  match p1 p2:
    case T.PlayerRec{id1, _, _, av1, col1, _, vip1} T.PlayerRec{id2, _, _, av2, col2, _, vip2}:
      L.bool_and_lazy(String.eq(id1, "p1"), _ =>
      L.bool_and_lazy(String.eq(av1, "fox"), _ =>
      L.bool_and_lazy(String.eq(col1, "#ff5e7e"), _ =>
      L.bool_and_lazy(vip1, _ =>
      L.bool_and_lazy(String.eq(id2, "p2"), _ =>
      L.bool_and_lazy(String.eq(av2, Eng.avatar_for(5)), _ =>
      L.bool_and_lazy(String.eq(col2, Eng.color_for(7)), _ =>
      Bool.not(vip2))))))))

def set_avatar_only_caller_ok() -> Bool:
  +ps = sample_players_2()
  +ps1 = Eng.update_player_avatar(ps, "p2", 5, 7, True{}, True{})
  p1 = U.list_get_u32(T.Player, ps1, 0, T.PlayerRec{"", "", "", "", "", 0, False{}})
  p2 = U.list_get_u32(T.Player, ps1, 1, T.PlayerRec{"", "", "", "", "", 0, False{}})
  set_avatar_pair_ok(p1, p2)

law set_avatar_updates_only_caller_in_lobby:
  {set_avatar_only_caller_ok() == True{} : Bool}

def lobby_emote_caps_ok() -> Bool:
  +e0 = {Nil{} : List<&2, T.VoteRec>}
  +e1 = Eng.push_lobby_emote(e0, "p1", 1, "honk")
  +e2 = Eng.push_lobby_emote(e1, "p2", 2, "popcorn")
  +e3 = Eng.push_lobby_emote(e2, "p1", 3, "applause")
  +e4 = Eng.push_lobby_emote(e3, "p2", 4, "confetti")
  +e5 = Eng.push_lobby_emote(e4, "p1", 5, "honk")
  +e6 = Eng.push_lobby_emote(e5, "p2", 6, "popcorn")
  +e7 = Eng.push_lobby_emote(e6, "p1", 7, "applause")
  +e8 = Eng.push_lobby_emote(e7, "p2", 8, "confetti")
  +e9 = Eng.push_lobby_emote(e8, "p1", 9, "honk")
  L.bool_and_lazy(String.eq(Eng.normalize_emote_kind("  HONK "), "honk"), _ =>
  L.bool_and_lazy(String.eq(Eng.normalize_emote_kind("popcorn"), "popcorn"), _ =>
  L.bool_and_lazy(String.eq(Eng.normalize_emote_kind("applause"), "applause"), _ =>
  L.bool_and_lazy(String.eq(Eng.normalize_emote_kind("confetti"), "confetti"), _ =>
  L.bool_and_lazy(String.eq(Eng.normalize_emote_kind("airhorn_bad"), ""), _ =>
  L.bool_and_lazy(U32.is_eq(U.list_len_u32(T.VoteRec, e9), 8), _ =>
  U32.is_eq(U.list_len_u32(T.VoteRec, e4), 4)))))))

law lobby_emote_caps_at_eight_and_validates:
  {lobby_emote_caps_ok() == True{} : Bool}

def lobby_emote_phase_ok() -> Bool:
  L.bool_and_lazy(Eng.emote_allowed_phase("lobby"), _ =>
  L.bool_and_lazy(Eng.emote_allowed_phase("gameover"), _ =>
  L.bool_and_lazy(Bool.not(Eng.emote_allowed_phase("write")), _ =>
  L.bool_and_lazy(Bool.not(Eng.emote_allowed_phase("vote")), _ =>
  Bool.not(Eng.emote_allowed_phase("reveal"))))))

law lobby_emote_allowed_lobby_and_gameover_only:
  {lobby_emote_phase_ok() == True{} : Bool}

def head_is_promoted_p2(+cnt: U32, head: T.Player) -> Bool:
  match head:
    case T.PlayerRec{id, _, _, _, _, _, vip}:
      L.bool_and_lazy(U32.is_eq(cnt, 2), _ =>
      L.bool_and_lazy(String.eq(id, "p2"), _ =>
      vip))

def leave_lobby_repromotes_3p_ok() -> Bool:
  +ps3 = {[
    T.PlayerRec{"p1", "Ana", "t1", "fox", "#111111", 0, True{}},
    T.PlayerRec{"p2", "Leo", "t2", "owl", "#222222", 0, False{}},
    T.PlayerRec{"p3", "Mia", "t3", "cat", "#333333", 0, False{}}
  ] : List<&2, T.Player>}
  +res = Eng.leave_player_from_lobby(ps3, "p1")
  head = U.list_get_u32(T.Player, res, 0, T.PlayerRec{"", "", "", "", "", 0, False{}})
  head_is_promoted_p2(U.players_count(res), head)

law leave_lobby_repromotes_vip_deterministically:
  {leave_lobby_repromotes_3p_ok() == True{} : Bool}

