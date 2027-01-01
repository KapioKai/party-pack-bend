# LAWS.bend — Formal correctness, safety, privacy, and geometry laws for Party Pack Bend
import Base
import ./src/types.bend as T
import ./src/util.bend as U
import ./src/ui_layout.bend as L
import ./src/ui_scene3d.bend as S3
import ./src/ui_client.bend as C
import ./src/games/bluffalo.bend as GB
import ./src/games/vibe_scale.bend as GV
import ./src/games/clue_babble.bend as GC
import ./src/asset_path.bend as AP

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
  {Bool.and(U32.is_eq(U.utf8_byte_len("¡Hola!"), 7), U32.is_eq(U.utf8_byte_len("ñ🎉"), 6)) == True{} : Bool}

law norm_text_bilingual_eq:
  {U.text_eq_norm("¡El Gato!", "el gato") == True{} : Bool}

law strip_article_es_en:
  {U.text_eq_norm(U.strip_article("La Piñata!"), U.strip_article("the pinata")) == True{} : Bool}

# --- 6. Gameplay Zero-Secret-Leak Laws ---

def sample_players_2() -> List<&2, T.Player>:
  [
    T.PlayerRec{"p1", "Ana", "tok1", "🦊", "#ff5e7e", 0, True{}},
    T.PlayerRec{"p2", "Leo", "tok2", "🐸", "#00d9c0", 0, False{}}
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
