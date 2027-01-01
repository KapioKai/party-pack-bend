# src/custom_packs.bend — Custom game modes / episodes, base64 image decoder, and persistence
import Base
import ./types.bend as T
import ./json.bend as J
import ./util.bend as U
import ./http.bend as H

def max_upload_bytes() -> U32: 196608
def max_pack_items() -> U32: 120
def packs_file_path() -> String: "custom_packs/packs.json"
def media_dir_prefix() -> String: "custom_packs/media/"
def media_url_prefix() -> String: "/custom_media/"

type UploadResult is Data:
  UpOk{filename: String, fpath: String, url: String, bytes: List<&2, U32>, resp_json: String}
  UpErr{http_status: String, resp_json: String}

type UpsertResult is Data:
  UR_Ok{pack: T.CustomPack, packs: List<&2, T.CustomPack>, resp_json: String}
  UR_Err{http_status: String, resp_json: String}

# --- Pure timer scaling ---
def scale_timer(+ms: U32, +timer_mode: String) -> U32:
  U.if_lazy(U32, U32.is_zero(ms),
    _ => 0,
    _ => U.if_lazy(U32, String.eq(timer_mode, "relaxed"),
      _ => U32.div(U32.mul(ms, 3), 2),
      _ => U.if_lazy(U32, String.eq(timer_mode, "turbo"),
        _ => U.u32_max(4000, U32.div(U32.mul(ms, 65), 100)),
        _ => ms)))

def normalize_timer_mode(+m: String) -> String:
  +lm = String.to_lower(String.trim(m))
  U.if_lazy(String, String.eq(lm, "relaxed"),
    _ => "relaxed",
    _ => U.pick_str(String.eq(lm, "turbo"), "turbo", "normal"))

def normalize_finale_mode(+m: String) -> String:
  +lm = String.to_lower(String.trim(m))
  U.pick_str(String.eq(lm, "last_lash"), "last_lash", "thriplash")

def normalize_maraton_goal(+g: U32) -> U32:
  U.u32_clamp(U.pick_u32(U32.is_zero(g), 42, g), 10, 100)

# --- Safe ID & game check ---
def is_id_char(+c: U32) -> Bool:
  is_u = Bool.and(U32.is_ge(c, 65), U32.is_le(c, 90))
  is_l = Bool.and(U32.is_ge(c, 97), U32.is_le(c, 122))
  is_d = Bool.and(U32.is_ge(c, 48), U32.is_le(c, 57))
  is_p = Bool.or(U32.is_eq(c, 45), U32.is_eq(c, 95))
  Bool.or(Bool.or(is_u, is_l), Bool.or(is_d, is_p))

def all_id_chars(s: String) -> Bool:
  match s:
    case SNil{}: True{}
    case SCon{Chr{c}, t}:
      U.if_lazy(Bool, is_id_char(c), _ => all_id_chars(t), _ => False{})

def is_safe_pack_id(+s: String) -> Bool:
  +n = U.str_len_u32(s)
  ok_len = Bool.and(U32.is_ge(n, 3), U32.is_le(n, 32))
  U.if_lazy(Bool, ok_len, _ => all_id_chars(s), _ => False{})

def is_non_lobby_gid(g: T.GameId) -> Bool:
  match g:
    case T.G_Lobby{}: False{}
    case _: True{}

def is_playable_game_id(+s: String) -> Bool:
  is_non_lobby_gid(T.game_id_from_str(s))

# --- Random hex & episode code generators ---
def hex_char(+i: U32) -> Char:
  +m = U32.mod(i, 16)
  U.if_lazy(Char, U32.is_lt(m, 10), _ => Chr{U32.add(48, m)}, _ => Chr{U32.add(87, m)})

def gen_hex_n(fuel: Nat, seed: U32, acc: String) -> U32 & String:
  match fuel:
    case 0n: (seed, acc)
    case 1n+p:
      +s2 = U.lcg_next(seed)
      ch = hex_char(U32.mod(U32.shrn(s2, 8n), 16))
      gen_hex_n(p, s2, SCon{ch, acc})

def ep_char_go(m: U32) -> Char:
  match m:
    case 0: Chr{65}
    case 1: Chr{66}
    case 2: Chr{67}
    case 3: Chr{68}
    case 4: Chr{69}
    case 5: Chr{70}
    case 6: Chr{71}
    case 7: Chr{72}
    case 8: Chr{74}
    case 9: Chr{75}
    case 10: Chr{76}
    case 11: Chr{77}
    case 12: Chr{78}
    case 13: Chr{80}
    case 14: Chr{81}
    case 15: Chr{82}
    case 16: Chr{83}
    case 17: Chr{84}
    case 18: Chr{85}
    case 19: Chr{86}
    case 20: Chr{87}
    case 21: Chr{88}
    case 22: Chr{89}
    case _: Chr{90}

def gen_ep_code(seed: U32) -> U32 & String:
  +s1 = U.lcg_next(seed)
  +s2 = U.lcg_next(s1)
  +s3 = U.lcg_next(s2)
  +s4 = U.lcg_next(s3)
  c1 = ep_char_go(U32.mod(U32.shrn(s1, 8n), 24))
  c2 = ep_char_go(U32.mod(U32.shrn(s2, 8n), 24))
  c3 = ep_char_go(U32.mod(U32.shrn(s3, 8n), 24))
  c4 = ep_char_go(U32.mod(U32.shrn(s4, 8n), 24))
  (s4, "EP-" ++ SCon{c1, SCon{c2, SCon{c3, SCon{c4, SNil{}}}}})

# --- Base64 decoder & binary image magic validation ---
def b64_drop_data_url_go(s: String) -> String:
  match s:
    case SNil{}: ""
    case SCon{Chr{+c}, +t}:
      U.if_lazy(String, U32.is_eq(c, 44), _ => t, _ => b64_drop_data_url_go(t))

def strip_data_url(+s: String) -> String:
  +ts = String.trim(s)
  U.if_lazy(String, String.starts_with(ts, "data:"),
    _ => b64_drop_data_url_go(ts),
    _ => ts)

def b64_val(+c: U32) -> U32:
  is_u = Bool.and(U32.is_ge(c, 65), U32.is_le(c, 90))
  is_l = Bool.and(U32.is_ge(c, 97), U32.is_le(c, 122))
  is_d = Bool.and(U32.is_ge(c, 48), U32.is_le(c, 57))
  is_ws = Bool.or(Bool.or(U32.is_eq(c, 32), U32.is_eq(c, 10)), Bool.or(U32.is_eq(c, 13), U32.is_eq(c, 9)))
  U.if_lazy(U32, is_u,
    _ => U32.sub(c, 65),
    _ => U.if_lazy(U32, is_l,
      _ => U32.sub(c, 71),
      _ => U.if_lazy(U32, is_d,
        _ => U32.add(U32.sub(c, 48), 52),
        _ => U.if_lazy(U32, U32.is_eq(c, 43),
          _ => 62,
          _ => U.if_lazy(U32, U32.is_eq(c, 47),
            _ => 63,
            _ => U.if_lazy(U32, U32.is_eq(c, 61),
              _ => 64,
              _ => U.pick_u32(is_ws, 65, 99)))))))

def b64_clean_vals(s: String, +acc: List<&2, U32>, +count: U32, +max_vals: U32) -> Bool & List<&2, U32>:
  match s:
    case SNil{}:
      (True{}, List.reverse(&2, U32, acc))
    case SCon{Chr{c}, +t}:
      +v = b64_val(c)
      U.if_lazy(Bool & List<&2, U32>, U32.is_eq(v, 65),
        _ => b64_clean_vals(t, acc, count, max_vals),
        _ => U.if_lazy(Bool & List<&2, U32>, U32.is_eq(v, 99),
          _ => (False{}, Nil{}),
          _ => U.if_lazy(Bool & List<&2, U32>, U32.is_ge(count, max_vals),
            _ => (False{}, Nil{}),
            _ => b64_clean_vals(t, Con{v, acc}, U32.add(count, 1), max_vals))))

def b64_decode_quad(+v0: U32, +v1: U32, +v2: U32, +v3: U32, +acc: List<&2, U32>) -> Bool & List<&2, U32>:
  bad_head = Bool.or(U32.is_ge(v0, 64), U32.is_ge(v1, 64))
  U.if_lazy(Bool & List<&2, U32>, bad_head,
    _ => (False{}, Nil{}),
    _ => U.if_lazy(Bool & List<&2, U32>, Bool.and(U32.is_eq(v2, 64), U32.is_eq(v3, 64)),
      _ => (True{}, Con{U32.and(U32.or(U32.shln(v0, 2n), U32.shrn(v1, 4n)), 255), acc}),
      _ => U.if_lazy(Bool & List<&2, U32>, U32.is_eq(v3, 64),
        _ => (True{}, Con{U32.and(U32.or(U32.shln(U32.and(v1, 15), 4n), U32.shrn(v2, 2n)), 255), Con{U32.and(U32.or(U32.shln(v0, 2n), U32.shrn(v1, 4n)), 255), acc}}),
        _ => U.if_lazy(Bool & List<&2, U32>, U32.is_ge(v2, 64),
          _ => (False{}, Nil{}),
          _ => (True{}, Con{U32.and(U32.or(U32.shln(U32.and(v2, 3), 6n), v3), 255), Con{U32.and(U32.or(U32.shln(U32.and(v1, 15), 4n), U32.shrn(v2, 2n)), 255), Con{U32.and(U32.or(U32.shln(v0, 2n), U32.shrn(v1, 4n)), 255), acc}}})))))

def b64_quad_step(qr: Bool & List<&2, U32>, rest_fn: List<&2, U32> -> Bool & List<&2, U32>) -> Bool & List<&2, U32>:
  (ok, nacc) = qr
  U.if_lazy(Bool & List<&2, U32>, ok, _ => rest_fn(nacc), _ => (False{}, Nil{}))

def b64_decode_vals(vs: List<&2, U32>, +acc: List<&2, U32>) -> Bool & List<&2, U32>:
  match vs:
    case Nil{}:
      (True{}, List.reverse(&2, U32, acc))
    case Con{v0, Con{v1, Con{v2, Con{v3, t}}}}:
      b64_quad_step(b64_decode_quad(v0, v1, v2, v3, acc), nacc => b64_decode_vals(t, nacc))
    case _:
      (False{}, Nil{})

def b64_finish_clean(res: Bool & List<&2, U32>) -> Bool & List<&2, U32>:
  (ok, vs) = res
  U.if_lazy(Bool & List<&2, U32>, ok,
    _ => b64_decode_vals(vs, Nil{}),
    _ => (False{}, Nil{}))

def b64_decode_bytes(s: String) -> Bool & List<&2, U32>:
  +clean = strip_data_url(s)
  U.if_lazy(Bool & List<&2, U32>, String.is_empty(clean),
    _ => (False{}, Nil{}),
    _ => b64_finish_clean(b64_clean_vals(clean, Nil{}, 0, 262148)))

def detect_image_ext(bytes: List<&2, U32>) -> String:
  match bytes:
    case Con{255, Con{216, Con{255, _}}}:
      "jpg"
    case Con{137, Con{80, Con{78, Con{71, Con{13, Con{10, Con{26, Con{10, _}}}}}}}}:
      "png"
    case Con{82, Con{73, Con{70, Con{70, Con{_, Con{_, Con{_, Con{_, Con{87, Con{69, Con{66, Con{80, _}}}}}}}}}}}}:
      "webp"
    case _:
      ""

# --- Upload request preparation ---
def pack_err_json(code: String, msg: String) -> String:
  J.obj([J.field_bool("ok", False{}), J.field_str("error", code), J.field_str("message", msg)])

def prepare_upload_finish(seed_hex: U32 & String, +bytes: List<&2, U32>, +ext: String) -> UploadResult:
  (_, hx) = seed_hex
  +fname = "cm_" ++ hx ++ "." ++ ext
  +fpath = media_dir_prefix() ++ fname
  +url = media_url_prefix() ++ fname
  +blen = U.list_len_u32(U32, bytes)
  +resp = J.obj([
    J.field_bool("ok", True{}),
    J.field_str("filename", fname),
    J.field_str("url", url),
    J.field_str("ext", ext),
    J.field_u32("bytes", blen)
  ])
  UpOk{fname, fpath, url, bytes, resp}

def prepare_upload_decoded(dec: Bool & List<&2, U32>, entropy: U32) -> UploadResult:
  (ok, +bytes) = dec
  +blen = U.list_len_u32(U32, bytes)
  +ext = detect_image_ext(bytes)
  U.if_lazy(UploadResult, U.bool_not(ok),
    _ => UpErr{"400 Bad Request", pack_err_json("bad_base64", "Invalid or oversized base64 image data (max 192 KB).")},
    _ => U.if_lazy(UploadResult, U32.is_gt(blen, max_upload_bytes()),
      _ => UpErr{"413 Payload Too Large", pack_err_json("too_large", "Image exceeds 192 KB limit.")},
      _ => U.if_lazy(UploadResult, String.is_empty(ext),
        _ => UpErr{"400 Bad Request", pack_err_json("bad_image", "Only valid JPEG, PNG, or WebP images are allowed.")},
        _ => prepare_upload_finish(gen_hex_n(8n, U.lcg_next(entropy), ""), bytes, ext))))

def prepare_upload_json(+j: J.JVal, entropy: U32) -> UploadResult:
  +raw = J.get_str(j, "data", "")
  +alt = J.get_str(j, "base64", "")
  +payload = U.pick_str(String.is_empty(raw), alt, raw)
  U.if_lazy(UploadResult, U.bool_not(J.is_ok(j)),
    _ => UpErr{"400 Bad Request", pack_err_json("bad_json", "Invalid JSON upload payload.")},
    _ => prepare_upload_decoded(b64_decode_bytes(payload), entropy))

def prepare_upload(raw_body: String, entropy: U32) -> UploadResult:
  prepare_upload_json(J.parse(raw_body), entropy)

# --- CustomPack JSON parsing & serialization ---
def cap_str_step(c: Char, rest: Unit -> String, zero: Bool) -> String:
  match zero:
    case True{}: SNil{}
    case False{}: SCon{c, rest(Unit{})}

def cap_str(s: String, +rem: U32) -> String:
  match s:
    case SNil{}: SNil{}
    case SCon{c, t}:
      cap_str_step(c, _ => cap_str(t, U32.sub(rem, 1)), U32.is_zero(rem))

def keep_item_if(keep: Bool, it: T.PromptItem, rest: List<&2, T.PromptItem>) -> List<&2, T.PromptItem>:
  match keep:
    case True{}: Con{it, rest}
    case False{}: rest

def parse_pack_items(xs: List<&2, J.JVal>, +idx: U32, +max_n: U32) -> List<&2, T.PromptItem>:
  match xs:
    case Nil{}: Nil{}
    case Con{+j, t}:
      U.if_lazy(List<&2, T.PromptItem>, U32.is_ge(idx, max_n),
        _ => Nil{},
        _ =>
          +en_raw = cap_str(String.trim(J.get_str(j, "en", "")), 240)
          +es_raw = cap_str(String.trim(J.get_str(j, "es", "")), 240)
          +en = U.pick_str(String.is_empty(en_raw), es_raw, en_raw)
          +es = U.pick_str(String.is_empty(es_raw), en_raw, es_raw)
          +id_raw = String.trim(J.get_str(j, "id", ""))
          +id = U.pick_str(String.is_empty(id_raw), "cp_" ++ U32.show(U32.add(idx, 1)), cap_str(id_raw, 40))
          +sub_en_r = cap_str(String.trim(J.get_str(j, "sub_en", "")), 240)
          +sub_es_r = cap_str(String.trim(J.get_str(j, "sub_es", "")), 240)
          +sub_en = U.pick_str(String.is_empty(sub_en_r), sub_es_r, sub_en_r)
          +sub_es = U.pick_str(String.is_empty(sub_es_r), sub_en_r, sub_es_r)
          +ex_en_r = cap_str(String.trim(J.get_str(j, "extra_en", "")), 300)
          +ex_es_r = cap_str(String.trim(J.get_str(j, "extra_es", "")), 300)
          +ex_en = U.pick_str(String.is_empty(ex_en_r), ex_es_r, ex_en_r)
          +ex_es = U.pick_str(String.is_empty(ex_es_r), ex_en_r, ex_es_r)
          +tag_r = cap_str(String.trim(J.get_str(j, "tag", "")), 80)
          +img_r = cap_str(String.trim(J.get_str(j, "image", "")), 120)
          +tag = U.pick_str(Bool.and(String.is_empty(tag_r), String.starts_with(img_r, "/custom_media/")), "img:" ++ img_r, tag_r)
          +keep = U.bool_not(String.is_empty(en))
          keep_item_if(keep, T.PItem{id, en, es, sub_en, sub_es, ex_en, ex_es, tag}, parse_pack_items(t, U32.add(idx, 1), max_n)))

def parse_one_pack(+j: J.JVal) -> Maybe<&2, T.CustomPack>:
  +id = String.trim(J.get_str(j, "id", ""))
  +code = String.to_upper(String.trim(J.get_str(j, "code", "")))
  +gid = String.to_lower(String.trim(J.get_str(j, "game_id", "")))
  +t_en_r = cap_str(String.trim(J.get_str(j, "title_en", "")), 64)
  +t_es_r = cap_str(String.trim(J.get_str(j, "title_es", "")), 64)
  +t_en = U.pick_str(String.is_empty(t_en_r), t_es_r, t_en_r)
  +t_es = U.pick_str(String.is_empty(t_es_r), t_en_r, t_es_r)
  +author = cap_str(String.trim(J.get_str(j, "author", "")), 32)
  +tm = normalize_timer_mode(J.get_str(j, "timer_mode", "normal"))
  +qf = normalize_finale_mode(J.get_str(j, "quip_finale_mode", "thriplash"))
  +mb = J.get_bool(j, "mix_builtin", True{})
  +mg = normalize_maraton_goal(J.get_u32(j, "maraton_goal", 42))
  +items = parse_pack_items(J.get_arr(j, "items"), 0, max_pack_items())
  +ok = Bool.and(is_safe_pack_id(id), Bool.and(is_playable_game_id(gid), Bool.and(U.bool_not(String.is_empty(t_en)), U32.is_gt(U.list_len_u32(T.PromptItem, items), 0))))
  U.if_lazy(Maybe<&2, T.CustomPack>, ok,
    _ => Some{T.CPack{id, U.pick_str(String.is_empty(code), "EP-0000", code), gid, t_en, t_es, author, tm, qf, mb, mg, items}},
    _ => None{})

def cons_maybe_pack(mp: Maybe<&2, T.CustomPack>, rest: List<&2, T.CustomPack>) -> List<&2, T.CustomPack>:
  match mp:
    case None{}: rest
    case Some{p}: Con{p, rest}

def parse_pack_list_go(xs: List<&2, J.JVal>) -> List<&2, T.CustomPack>:
  match xs:
    case Nil{}: Nil{}
    case Con{j, t}:
      cons_maybe_pack(parse_one_pack(j), parse_pack_list_go(t))

def parse_packs_json(+raw: String) -> List<&2, T.CustomPack>:
  is_arr = String.starts_with(String.trim_start(raw), "[")
  U.if_lazy(List<&2, T.CustomPack>, is_arr,
    _ => parse_pack_list_go(J.to_list(J.parse(raw))),
    _ => Nil{})

def item_has_photo(it: T.PromptItem) -> Bool:
  match it:
    case T.PItem{_, _, _, se, ss, ee, es, tg}:
      U.bool_or_lazy(String.starts_with(se, "/custom_media/"), _ =>
        U.bool_or_lazy(String.starts_with(ss, "/custom_media/"), _ =>
          U.bool_or_lazy(String.starts_with(ee, "/custom_media/"), _ =>
            U.bool_or_lazy(String.starts_with(es, "/custom_media/"), _ =>
              U.bool_or_lazy(String.contains(tg, "/custom_media/"), _ => False{})))))

def items_have_photo(xs: List<&2, T.PromptItem>) -> Bool:
  match xs:
    case Nil{}: False{}
    case Con{h, t}:
      U.bool_or_lazy(item_has_photo(h), _ => items_have_photo(t))

def item_to_json(it: T.PromptItem) -> String:
  match it:
    case T.PItem{id, en, es, se, ss, ee, es2, tg}:
      J.obj([
        J.field_str("id", id),
        J.field_str("en", en),
        J.field_str("es", es),
        J.field_str("sub_en", se),
        J.field_str("sub_es", ss),
        J.field_str("extra_en", ee),
        J.field_str("extra_es", es2),
        J.field_str("tag", tg)
      ])

def items_to_json_list(xs: List<&2, T.PromptItem>) -> List<&2, String>:
  match xs:
    case Nil{}: Nil{}
    case Con{h, t}: Con{item_to_json(h), items_to_json_list(t)}

def pack_summary_json(p: T.CustomPack) -> String:
  match p:
    case T.CPack{id, code, gid, t_en, t_es, author, tm, qf, mb, mg, +items}:
      J.obj([
        J.field_str("id", id),
        J.field_str("code", code),
        J.field_str("game_id", gid),
        J.field_str("title_en", t_en),
        J.field_str("title_es", t_es),
        J.field_str("author", author),
        J.field_u32("item_count", U.list_len_u32(T.PromptItem, items)),
        J.field_bool("has_photos", items_have_photo(items)),
        J.field_str("timer_mode", tm),
        J.field_str("quip_finale_mode", qf),
        J.field_bool("mix_builtin", mb),
        J.field_u32("maraton_goal", mg)
      ])

def pack_full_json(p: T.CustomPack) -> String:
  match p:
    case T.CPack{id, code, gid, t_en, t_es, author, tm, qf, mb, mg, +items}:
      J.obj([
        J.field_str("id", id),
        J.field_str("code", code),
        J.field_str("game_id", gid),
        J.field_str("title_en", t_en),
        J.field_str("title_es", t_es),
        J.field_str("author", author),
        J.field_u32("item_count", U.list_len_u32(T.PromptItem, items)),
        J.field_bool("has_photos", items_have_photo(items)),
        J.field_str("timer_mode", tm),
        J.field_str("quip_finale_mode", qf),
        J.field_bool("mix_builtin", mb),
        J.field_u32("maraton_goal", mg),
        J.field("items", J.arr(items_to_json_list(items)))
      ])

def packs_summary_list(ps: List<&2, T.CustomPack>) -> List<&2, String>:
  match ps:
    case Nil{}: Nil{}
    case Con{h, t}: Con{pack_summary_json(h), packs_summary_list(t)}

def packs_summary_json(ps: List<&2, T.CustomPack>) -> String:
  J.arr(packs_summary_list(ps))

def packs_full_list(ps: List<&2, T.CustomPack>) -> List<&2, String>:
  match ps:
    case Nil{}: Nil{}
    case Con{h, t}: Con{pack_full_json(h), packs_full_list(t)}

def packs_to_json(ps: List<&2, T.CustomPack>) -> String:
  J.arr(packs_full_list(ps))

# --- Lookup, upsert, delete ---
def pack_matches(p: T.CustomPack, +key: String) -> Bool:
  match p:
    case T.CPack{+id, +code, _, _, _, _, _, _, _, _, _}:
      +uk = String.to_upper(key)
      Bool.or(String.eq(id, key), String.eq(String.to_upper(code), uk))

def find_pack_go(ps: List<&2, T.CustomPack>, +key: String) -> Maybe<&2, T.CustomPack>:
  match ps:
    case Nil{}: None{}
    case Con{+h, +t}:
      U.if_lazy(Maybe<&2, T.CustomPack>, pack_matches(h, key),
        _ => Some{h},
        _ => find_pack_go(t, key))

def find_pack(ps: List<&2, T.CustomPack>, +key: String) -> Maybe<&2, T.CustomPack>:
  U.if_lazy(Maybe<&2, T.CustomPack>, String.is_empty(key),
    _ => None{},
    _ => find_pack_go(ps, key))

def remove_pack(ps: List<&2, T.CustomPack>, +key: String) -> List<&2, T.CustomPack>:
  match ps:
    case Nil{}: Nil{}
    case Con{+h, +t}:
      U.if_lazy(List<&2, T.CustomPack>, pack_matches(h, key),
        _ => remove_pack(t, key),
        _ => Con{h, remove_pack(t, key)})

def pack_title_for_lang(p: T.CustomPack, lang: T.Lang) -> String:
  match p lang:
    case T.CPack{_, _, _, t_en, _, _, _, _, _, _, _} T.LangEN{}: t_en
    case T.CPack{_, _, _, _, t_es, _, _, _, _, _, _} T.LangES{}: t_es

def pack_id_of(p: T.CustomPack) -> String:
  match p: case T.CPack{id, _, _, _, _, _, _, _, _, _, _}: id

def pack_code_of(p: T.CustomPack) -> String:
  match p: case T.CPack{_, code, _, _, _, _, _, _, _, _, _}: code

def pack_gid_of(p: T.CustomPack) -> String:
  match p: case T.CPack{_, _, gid, _, _, _, _, _, _, _, _}: gid

def upsert_commit(+packs: List<&2, T.CustomPack>, +p: T.CustomPack) -> UpsertResult:
  +id = pack_id_of(p)
  +rest = remove_pack(packs, id)
  +next_packs = {Con{p, U.list_take_u32(T.CustomPack, rest, 49)} : List<&2, T.CustomPack>}
  +resp = J.obj([J.field_bool("ok", True{}), J.field("pack", pack_full_json(p))])
  UR_Ok{p, next_packs, resp}

def upsert_finish_code(packs: List<&2, T.CustomPack>, gid: String, t_en: String, t_es: String, author: String, tm: String, qf: String, mb: Bool, mg: U32, items: List<&2, T.PromptItem>, +raw_id: String, +raw_code: String, gen_hx: String, code_pair: U32 & String) -> UpsertResult:
  (_, gen_code) = code_pair
  +fid = U.pick_str(is_safe_pack_id(raw_id), raw_id, "pack_" ++ gen_hx)
  +fcode = U.pick_str(String.is_empty(raw_code), gen_code, String.to_upper(raw_code))
  +pack = {T.CPack{fid, fcode, gid, t_en, t_es, author, tm, qf, mb, mg, items} : T.CustomPack}
  upsert_commit(packs, pack)

def upsert_finish_id(packs: List<&2, T.CustomPack>, gid: String, t_en: String, t_es: String, author: String, tm: String, qf: String, mb: Bool, mg: U32, items: List<&2, T.PromptItem>, raw_id: String, raw_code: String, id_pair: U32 & String) -> UpsertResult:
  (s1, gen_hx) = id_pair
  upsert_finish_code(packs, gid, t_en, t_es, author, tm, qf, mb, mg, items, raw_id, raw_code, gen_hx, gen_ep_code(s1))

def upsert_with_ids(+packs: List<&2, T.CustomPack>, +gid: String, +t_en: String, +t_es: String, +author: String, +tm: String, +qf: String, +mb: Bool, +mg: U32, +items: List<&2, T.PromptItem>, +raw_id: String, +raw_code: String, entropy: U32) -> UpsertResult:
  upsert_finish_id(packs, gid, t_en, t_es, author, tm, qf, mb, mg, items, raw_id, raw_code, gen_hex_n(8n, U.lcg_next(entropy), ""))

def upsert_pack_json(+packs: List<&2, T.CustomPack>, +j: J.JVal, entropy: U32) -> UpsertResult:
  +gid = String.to_lower(String.trim(J.get_str(j, "game_id", "")))
  +t_en_r = cap_str(String.trim(J.get_str(j, "title_en", "")), 64)
  +t_es_r = cap_str(String.trim(J.get_str(j, "title_es", "")), 64)
  +t_en = U.pick_str(String.is_empty(t_en_r), t_es_r, t_en_r)
  +t_es = U.pick_str(String.is_empty(t_es_r), t_en_r, t_es_r)
  +author = cap_str(String.trim(J.get_str(j, "author", "")), 32)
  +tm = normalize_timer_mode(J.get_str(j, "timer_mode", "normal"))
  +qf = normalize_finale_mode(J.get_str(j, "quip_finale_mode", "thriplash"))
  +mb = J.get_bool(j, "mix_builtin", True{})
  +mg = normalize_maraton_goal(J.get_u32(j, "maraton_goal", 42))
  +items = parse_pack_items(J.get_arr(j, "items"), 0, max_pack_items())
  +icnt = U.list_len_u32(T.PromptItem, items)
  +raw_id = String.trim(J.get_str(j, "id", ""))
  +raw_code = String.trim(J.get_str(j, "code", ""))
  U.if_lazy(UpsertResult, U.bool_not(J.is_ok(j)),
    _ => UR_Err{"400 Bad Request", pack_err_json("bad_json", "Invalid JSON body.")},
    _ => U.if_lazy(UpsertResult, U.bool_not(is_playable_game_id(gid)),
      _ => UR_Err{"400 Bad Request", pack_err_json("bad_game", "Unknown game_id.")},
      _ => U.if_lazy(UpsertResult, String.is_empty(t_en),
        _ => UR_Err{"400 Bad Request", pack_err_json("empty_title", "Episode title is required.")},
        _ => U.if_lazy(UpsertResult, U32.is_zero(icnt),
          _ => UR_Err{"400 Bad Request", pack_err_json("empty_items", "Add at least one custom item.")},
          _ => upsert_with_ids(packs, gid, t_en, t_es, author, tm, qf, mb, mg, items, raw_id, raw_code, entropy)))))

def upsert_pack(packs: List<&2, T.CustomPack>, raw_body: String, entropy: U32) -> UpsertResult:
  upsert_pack_json(packs, J.parse(raw_body), entropy)

def delete_pack_found(mp: Maybe<&2, T.CustomPack>, packs: List<&2, T.CustomPack>) -> Bool & List<&2, T.CustomPack>:
  match mp:
    case None{}: (False{}, packs)
    case Some{p}: (True{}, remove_pack(packs, pack_id_of(p)))

def delete_pack_key(+packs: List<&2, T.CustomPack>, +key: String) -> Bool & List<&2, T.CustomPack>:
  delete_pack_found(find_pack(packs, key), packs)

def delete_pack(packs: List<&2, T.CustomPack>, raw_body: String) -> Bool & List<&2, T.CustomPack>:
  +j = J.parse(raw_body)
  +id = String.trim(J.get_str(j, "id", ""))
  +code = String.trim(J.get_str(j, "code", ""))
  delete_pack_key(packs, U.pick_str(String.is_empty(id), code, id))

# --- IO persistence ---
def parse_loaded_packs(res: Bool & String) -> List<&2, T.CustomPack>:
  (ok, raw) = res
  U.if_lazy(List<&2, T.CustomPack>, ok,
    _ => parse_packs_json(raw),
    _ => Nil{})

def load_packs() -> IO(List<&2, T.CustomPack>):
  do IO<List<&2, T.CustomPack>>:
    res : Bool & String <- H.read_file_text(packs_file_path(), 32n)
    return parse_loaded_packs(res)

def save_packs(packs: List<&2, T.CustomPack>) -> IO(Bool):
  H.write_file_text(packs_file_path(), packs_to_json(packs))

# --- Prompt Bank resolution for custom episodes ---
def append_items(a: List<&2, T.PromptItem>, +b: List<&2, T.PromptItem>) -> List<&2, T.PromptItem>:
  match a:
    case Nil{}: b
    case Con{h, t}: Con{h, append_items(t, b)}

def resolve_prompts_with_pack(+mp: Maybe<&2, T.CustomPack>, +gid: String, +builtin: List<&2, T.PromptItem>, +mix_builtin: Bool) -> List<&2, T.PromptItem>:
  match mp:
    case None{}: builtin
    case Some{T.CPack{_, _, +pgid, _, _, _, _, _, pmb, _, +items}}:
      U.if_lazy(List<&2, T.PromptItem>, String.eq(pgid, gid),
        _ => U.if_lazy(List<&2, T.PromptItem>, Bool.and(mix_builtin, pmb),
          _ => append_items(items, builtin),
          _ => U.pick_a(List<&2, T.PromptItem>, U32.is_gt(U.list_len_u32(T.PromptItem, items), 0), items, builtin)),
        _ => builtin)

def resolve_game_prompts(+packs: List<&2, T.CustomPack>, +g: T.GameId, +builtin: List<&2, T.PromptItem>, +cfg: T.RoomConfig) -> List<&2, T.PromptItem>:
  match cfg:
    case T.RConfig{cpid, _, _, mb, _, _, _, _}:
      resolve_prompts_with_pack(find_pack(packs, cpid), T.game_id_to_str(g), builtin, mb)

def filter_maraton_cat_items(xs: List<&2, T.PromptItem>, +cat: String, +is_default: Bool) -> List<&2, T.PromptItem>:
  match xs:
    case Nil{}: Nil{}
    case Con{T.PItem{id, en, es, se, ss, ee, es2, +tg}, t}:
      +hit_cat = String.starts_with(String.to_lower(tg), cat)
      +has_any_cat = U.bool_or_lazy(String.starts_with(tg, "history"), _ =>
        U.bool_or_lazy(String.starts_with(tg, "geography"), _ =>
          U.bool_or_lazy(String.starts_with(tg, "science"), _ =>
            U.bool_or_lazy(String.starts_with(tg, "arts_sports"), _ =>
              U.bool_or_lazy(String.starts_with(tg, "general_nature"), _ => String.starts_with(tg, "mexico_latam"))))))
      +keep = Bool.or(hit_cat, Bool.and(is_default, U.bool_not(has_any_cat)))
      keep_item_if(keep, T.PItem{id, en, es, se, ss, ee, es2, tg}, filter_maraton_cat_items(t, cat, is_default))

def merge_maraton_cat(+custom: List<&2, T.PromptItem>, +builtin: List<&2, T.PromptItem>, +cat: String, +is_default: Bool, +mix: Bool) -> List<&2, T.PromptItem>:
  +matched = filter_maraton_cat_items(custom, cat, is_default)
  U.if_lazy(List<&2, T.PromptItem>, mix,
    _ => append_items(matched, builtin),
    _ => U.pick_a(List<&2, T.PromptItem>, U32.is_gt(U.list_len_u32(T.PromptItem, matched), 0), matched, builtin))

def resolve_maraton_with_pack(mp: Maybe<&2, T.CustomPack>, +hist: List<&2, T.PromptItem>, +geo: List<&2, T.PromptItem>, +sci: List<&2, T.PromptItem>, +arts: List<&2, T.PromptItem>, +gen: List<&2, T.PromptItem>, +mx: List<&2, T.PromptItem>, +mb: Bool) -> T.MaratonBank:
  match mp:
    case None{}: T.MBank{hist, geo, sci, arts, gen, mx}
    case Some{T.CPack{_, _, +pgid, _, _, _, _, _, pmb, _, +items}}:
      U.if_lazy(T.MaratonBank, String.eq(pgid, "maraton"),
        _ =>
          +mix = Bool.and(mb, pmb)
          T.MBank{
            merge_maraton_cat(items, hist, "history", False{}, mix),
            merge_maraton_cat(items, geo, "geography", False{}, mix),
            merge_maraton_cat(items, sci, "science", False{}, mix),
            merge_maraton_cat(items, arts, "arts_sports", False{}, mix),
            merge_maraton_cat(items, gen, "general_nature", True{}, mix),
            merge_maraton_cat(items, mx, "mexico_latam", False{}, mix)
          },
        _ => T.MBank{hist, geo, sci, arts, gen, mx})

def resolve_maraton_bank(+mbank: T.MaratonBank, +packs: List<&2, T.CustomPack>, +cfg: T.RoomConfig) -> T.MaratonBank:
  match mbank cfg:
    case T.MBank{hist, geo, sci, arts, gen, mx} T.RConfig{cpid, _, _, mb, _, _, _, _}:
      resolve_maraton_with_pack(find_pack(packs, cpid), hist, geo, sci, arts, gen, mx, mb)
