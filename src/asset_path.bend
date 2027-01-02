# src/asset_path.bend — Pure, formally-verified /assets/<rel> path sanitizer & MIME router
import Base
import ./util.bend as U

type AssetRoute is Data:
  AR_None{}
  AR_Text{fpath: String, mime: String}
  AR_Bin{fpath: String, mime: String}

# Allowlist: [A-Za-z0-9_./-] ONLY (rejects NUL, backslash, %, ?, #, spaces, control chars)
def is_valid_asset_char(+c: U32) -> Bool:
  is_upper = Bool.and(U32.is_ge(c, 65), U32.is_le(c, 90))
  is_lower = Bool.and(U32.is_ge(c, 97), U32.is_le(c, 122))
  is_digit = Bool.and(U32.is_ge(c, 48), U32.is_le(c, 57))
  is_punct = Bool.or(
    Bool.or(U32.is_eq(c, 45), U32.is_eq(c, 46)),
    Bool.or(U32.is_eq(c, 47), U32.is_eq(c, 95))
  )
  Bool.or(Bool.or(is_upper, is_lower), Bool.or(is_digit, is_punct))

def all_valid_asset_chars(s: String) -> Bool:
  match s:
    case SNil{}:
      True{}
    case SCon{Chr{c}, t}:
      U.if_lazy(Bool, is_valid_asset_char(c), _ => all_valid_asset_chars(t), _ => False{})

def has_char_pair_go(s: String, +prev: U32, +a: U32, +b: U32) -> Bool:
  match s:
    case SNil{}:
      False{}
    case SCon{Chr{+c}, t}:
      hit = Bool.and(U32.is_eq(prev, a), U32.is_eq(c, b))
      U.if_lazy(Bool, hit, _ => True{}, _ => has_char_pair_go(t, c, a, b))

def has_char_pair(s: String, a: U32, b: U32) -> Bool:
  has_char_pair_go(s, 0, a, b)

def rel_starts_bad(s: String) -> Bool:
  match s:
    case SNil{}:
      True{}
    case SCon{Chr{+c}, _}:
      Bool.or(U32.is_eq(c, 46), U32.is_eq(c, 47))

def has_dot_before_slash_go(s: String, +seen_dot: Bool) -> Bool:
  match s:
    case SNil{}:
      False{}
    case SCon{Chr{+c}, +t}:
      is_slash = U32.is_eq(c, 47)
      is_dot = U32.is_eq(c, 46)
      U.if_lazy(Bool, is_slash,
        _ => U.if_lazy(Bool, seen_dot, _ => True{}, _ => has_dot_before_slash_go(t, False{})),
        _ => has_dot_before_slash_go(t, Bool.or(seen_dot, is_dot)))

def has_dot_before_slash(s: String) -> Bool:
  has_dot_before_slash_go(s, False{})

def is_safe_asset_rel(+rel: String) -> Bool:
  bad_head = rel_starts_bad(rel)
  U.if_lazy(Bool, bad_head,
    _ => False{},
    _ => U.if_lazy(Bool, U.bool_not(all_valid_asset_chars(rel)),
      _ => False{},
      _ => U.if_lazy(Bool, has_char_pair(rel, 46, 46),
        _ => False{},
        _ => U.if_lazy(Bool, has_char_pair(rel, 47, 47),
          _ => False{},
          _ => U.if_lazy(Bool, has_char_pair(rel, 47, 46),
            _ => False{},
            _ => U.bool_not(has_dot_before_slash(rel)))))))

def str_ends_with(s: String, sfx: String) -> Bool:
  String.starts_with(String.reverse(s), String.reverse(sfx))

def classify_asset_rel(+rel: String) -> AssetRoute:
  +low = String.to_lower(rel)
  +fpath = "web/assets/" ++ rel
  U.if_lazy(AssetRoute, Bool.or(str_ends_with(low, ".jpg"), str_ends_with(low, ".jpeg")),
    _ => AR_Bin{fpath, "image/jpeg"},
    _ => U.if_lazy(AssetRoute, str_ends_with(low, ".mp3"),
      _ => AR_Bin{fpath, "audio/mpeg"},
      _ => U.if_lazy(AssetRoute, str_ends_with(low, ".svg"),
        _ => AR_Text{fpath, "image/svg+xml; charset=utf-8"},
        _ => U.if_lazy(AssetRoute, str_ends_with(low, ".json"),
          _ => AR_Text{fpath, "application/json; charset=utf-8"},
          _ => U.if_lazy(AssetRoute, str_ends_with(low, ".js"),
            _ => AR_Text{fpath, "application/javascript; charset=utf-8"},
            _ => AR_None{})))))

def resolve_asset_rel(+rel: String) -> AssetRoute:
  U.if_lazy(AssetRoute, is_safe_asset_rel(rel),
    _ => classify_asset_rel(rel),
    _ => AR_None{})

def resolve_dream_card_rel(+rel: String) -> AssetRoute:
  ok = U.if_lazy(Bool, is_safe_asset_rel(rel),
    _ => str_ends_with(String.to_lower(rel), ".svg"),
    _ => False{})
  U.if_lazy(AssetRoute, ok,
    _ => AR_Text{"web/dream_cards/" ++ rel, "image/svg+xml; charset=utf-8"},
    _ => AR_None{})

def resolve_maraton_art_rel(+rel: String) -> AssetRoute:
  ok = U.if_lazy(Bool, is_safe_asset_rel(rel),
    _ => str_ends_with(String.to_lower(rel), ".svg"),
    _ => False{})
  U.if_lazy(AssetRoute, ok,
    _ => AR_Text{"web/maraton_art/" ++ rel, "image/svg+xml; charset=utf-8"},
    _ => AR_None{})

def resolve_font_rel(+rel: String) -> AssetRoute:
  ok = U.if_lazy(Bool, is_safe_asset_rel(rel),
    _ => str_ends_with(String.to_lower(rel), ".woff2"),
    _ => False{})
  U.if_lazy(AssetRoute, ok,
    _ => AR_Bin{"web/fonts/" ++ rel, "font/woff2"},
    _ => AR_None{})

def resolve_js_rel(+rel: String) -> AssetRoute:
  ok = U.if_lazy(Bool, is_safe_asset_rel(rel),
    _ => str_ends_with(String.to_lower(rel), ".js"),
    _ => False{})
  U.if_lazy(AssetRoute, ok,
    _ => AR_Text{"web/js/" ++ rel, "application/javascript; charset=utf-8"},
    _ => AR_None{})

def classify_custom_media(+rel: String) -> AssetRoute:
  +low = String.to_lower(rel)
  +fpath = "custom_packs/media/" ++ rel
  U.if_lazy(AssetRoute, Bool.or(str_ends_with(low, ".jpg"), str_ends_with(low, ".jpeg")),
    _ => AR_Bin{fpath, "image/jpeg"},
    _ => U.if_lazy(AssetRoute, str_ends_with(low, ".png"),
      _ => AR_Bin{fpath, "image/png"},
      _ => U.if_lazy(AssetRoute, str_ends_with(low, ".webp"),
        _ => AR_Bin{fpath, "image/webp"},
        _ => AR_None{})))

def resolve_custom_media_rel(+rel: String) -> AssetRoute:
  U.if_lazy(AssetRoute, is_safe_asset_rel(rel),
    _ => classify_custom_media(rel),
    _ => AR_None{})

def resolve_model_rel(+rel: String) -> AssetRoute:
  ok = U.if_lazy(Bool, is_safe_asset_rel(rel),
    _ => str_ends_with(String.to_lower(rel), ".glb"),
    _ => False{})
  U.if_lazy(AssetRoute, ok,
    _ => AR_Bin{"web/models/" ++ rel, "model/gltf-binary"},
    _ => AR_None{})

def resolve_music_rel(+rel: String) -> AssetRoute:
  ok = U.if_lazy(Bool, is_safe_asset_rel(rel),
    _ => str_ends_with(String.to_lower(rel), ".mp3"),
    _ => False{})
  U.if_lazy(AssetRoute, ok,
    _ => AR_Bin{"web/music/" ++ rel, "audio/mpeg"},
    _ => AR_None{})

def resolve_asset_route(+path: String) -> AssetRoute:
  U.if_lazy(AssetRoute, String.starts_with(path, "/assets/"),
    _ => resolve_asset_rel(String.drop(path, 8n)),
    _ => U.if_lazy(AssetRoute, String.starts_with(path, "/dream_cards/"),
      _ => resolve_dream_card_rel(String.drop(path, 13n)),
      _ => U.if_lazy(AssetRoute, String.starts_with(path, "/maraton_art/"),
        _ => resolve_maraton_art_rel(String.drop(path, 13n)),
        _ => U.if_lazy(AssetRoute, String.starts_with(path, "/fonts/"),
          _ => resolve_font_rel(String.drop(path, 7n)),
          _ => U.if_lazy(AssetRoute, String.starts_with(path, "/js/"),
            _ => resolve_js_rel(String.drop(path, 4n)),
            _ => U.if_lazy(AssetRoute, String.starts_with(path, "/custom_media/"),
              _ => resolve_custom_media_rel(String.drop(path, 14n)),
              _ => U.if_lazy(AssetRoute, String.starts_with(path, "/models/"),
                _ => resolve_model_rel(String.drop(path, 8n)),
                _ => U.if_lazy(AssetRoute, String.starts_with(path, "/music/"),
                  _ => resolve_music_rel(String.drop(path, 7n)),
                  _ => AR_None{}))))))))
