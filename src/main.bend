# src/main.bend — HTTP server entrypoint and 100ms tick/accept event loop for Party Pack Bend
import Base
import ./types.bend as T
import ./json.bend as J
import ./util.bend as U
import ./http.bend as H
import ./asset_path.bend as AP
import ./prompts.bend as P
import ./custom_packs.bend as CP
import ./maraton_save.bend as MS
import ./engine.bend as E

def parse_port_arg(args: List<String>) -> U32:
  match args:
    case Con{_, Con{port_s, _}}:
      +pv = H.parse_u32_strict(port_s, 8080)
      U.pick_u32(Bool.and(U32.is_gt(pv, 0), U32.is_le(pv, 65535)), pv, 8080)
    case _:
      8080

def unwrap_rand(r: Result<&1, &1, U32 & String, U32>) -> U32:
  match r:
    case Done{n}: n
    case Fail{_}: 123456789

def close_after_send(sr: Socket & Result<&1, &1, (U32 & String) & List<&2, U32>, Unit>) -> IO(Unit):
  (sock2, _) = sr
  Socket.close(sock2)

def send_and_close(sock: Socket, resp: String) -> IO(Unit):
  do IO<Unit>:
    sr : Socket & Result<&1, &1, (U32 & String) & List<&2, U32>, Unit> <- TCP.send(sock, resp)
    close_after_send(sr)

def finish_static_resp(path: String, m: Maybe<&2, T.KV>) -> String:
  match m:
    case None{}:
      H.resp_text("404 Not Found", "Not Found")
    case Some{T.KVPair{mime, content}}:
      H.resp_static_for_path(path, mime, content)

def finish_asset_text_resp(m: Maybe<&2, T.KV>) -> String:
  match m:
    case None{}:
      H.resp_text("404 Not Found", "Not Found")
    case Some{T.KVPair{mime, content}}:
      H.resp_asset_text(mime, content)

def maybe_tick(+state: T.ServerState, +burst: U32) -> T.ServerState & U32:
  U.if_lazy(T.ServerState & U32, U32.is_ge(burst, 25),
    _ => (E.tick(state, 100), 0),
    _ => (state, burst))

def dispatch_static_miss(sock: Socket, state: T.ServerState, +path: String, burst: U32) -> IO(T.ServerState & U32):
  do IO<T.ServerState & U32>:
    ms : Maybe<&2, T.KV> <- H.load_static(path)
    _ : Unit <- send_and_close(sock, finish_static_resp(path, ms))
    return (state, burst)

def dispatch_static_cached(sock: Socket, state: T.ServerState, path: String, hit: Maybe<&2, String>, burst: U32) -> IO(T.ServerState & U32):
  match hit:
    case Some{resp}:
      do IO<T.ServerState & U32>:
        _ : Unit <- send_and_close(sock, resp)
        return (state, burst)
    case None{}:
      dispatch_static_miss(sock, state, path, burst)

def dispatch_http_static(sock: Socket, state: T.ServerState, cache: List<&2, T.KV>, +path: String, burst: U32) -> IO(T.ServerState & U32):
  dispatch_static_cached(sock, state, path, H.cache_lookup(cache, path), burst)

def dispatch_asset_text_miss(sock: Socket, state: T.ServerState, fpath: String, mime: String, burst: U32) -> IO(T.ServerState & U32):
  do IO<T.ServerState & U32>:
    ms : Maybe<&2, T.KV> <- H.load_text_file_mime(fpath, mime)
    _ : Unit <- send_and_close(sock, finish_asset_text_resp(ms))
    return (state, burst)

def dispatch_asset_text_cached(sock: Socket, state: T.ServerState, fpath: String, mime: String, hit: Maybe<&2, String>, burst: U32) -> IO(T.ServerState & U32):
  match hit:
    case Some{resp}:
      do IO<T.ServerState & U32>:
        _ : Unit <- send_and_close(sock, resp)
        return (state, burst)
    case None{}:
      dispatch_asset_text_miss(sock, state, fpath, mime, burst)

def dispatch_asset_text(sock: Socket, state: T.ServerState, cache: List<&2, T.KV>, path: String, fpath: String, mime: String, burst: U32) -> IO(T.ServerState & U32):
  dispatch_asset_text_cached(sock, state, fpath, mime, H.cache_lookup(cache, path), burst)

def dispatch_asset_bin(sock: Socket, state: T.ServerState, fpath: String, mime: String, burst: U32) -> IO(T.ServerState & U32):
  do IO<T.ServerState & U32>:
    _ : Unit <- H.send_file_binary(sock, fpath, mime)
    return (state, burst)

def dispatch_not_found(sock: Socket, state: T.ServerState, burst: U32) -> IO(T.ServerState & U32):
  do IO<T.ServerState & U32>:
    _ : Unit <- send_and_close(sock, H.resp_text("404 Not Found", "Not Found"))
    return (state, burst)

def finish_api_send(sock: Socket, res: T.ServerState & String, burst: U32) -> IO(T.ServerState & U32):
  (nstate, resp) = res
  do IO<T.ServerState & U32>:
    _ : Unit <- send_and_close(sock, resp)
    return maybe_tick(nstate, U32.add(burst, 1))

def upload_write_finish(ok: Bool, resp: String) -> String:
  match ok:
    case True{}:
      H.resp_json(H.status_ok(), resp)
    case False{}:
      H.resp_json("500 Internal Server Error", E.err_json("write_failed", "Failed to save uploaded image."))

def upload_handle_res(sock: Socket, state: T.ServerState, ur: CP.UploadResult, burst: U32) -> IO(T.ServerState & U32):
  match ur:
    case CP.UpErr{status, resp}:
      finish_api_send(sock, (state, H.resp_json(status, resp)), burst)
    case CP.UpOk{_, fpath, _, bytes, resp}:
      do IO<T.ServerState & U32>:
        ok : Bool <- H.write_file_bytes(fpath, bytes)
        finish_api_send(sock, (state, upload_write_finish(ok, resp)), burst)

def dispatch_custom_upload(sock: Socket, state: T.ServerState, body: String, burst: U32) -> IO(T.ServerState & U32):
  do IO<T.ServerState & U32>:
    rr : Result<&1, &1, U32 & String, U32> <- IO.random_u32()
    upload_handle_res(sock, state, CP.prepare_upload(body, unwrap_rand(rr)), burst)

def save_write_finish(ok: Bool, rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, old_packs: List<&2, T.CustomPack>, next_packs: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, resp: String) -> T.ServerState & String:
  match ok:
    case True{}:
      (T.SState{rooms, bank, rng, next_packs, msaves}, H.resp_json(H.status_ok(), resp))
    case False{}:
      (T.SState{rooms, bank, rng, old_packs, msaves}, H.resp_json("500 Internal Server Error", E.err_json("write_failed", "Failed to save custom episodes.")))

def save_handle_res(sock: Socket, rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, old_packs: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, ur: CP.UpsertResult, burst: U32) -> IO(T.ServerState & U32):
  match ur:
    case CP.UR_Err{status, resp}:
      finish_api_send(sock, (T.SState{rooms, bank, rng, old_packs, msaves}, H.resp_json(status, resp)), burst)
    case CP.UR_Ok{_, +next_packs, resp}:
      do IO<T.ServerState & U32>:
        ok : Bool <- CP.save_packs(next_packs)
        finish_api_send(sock, save_write_finish(ok, rooms, bank, rng, old_packs, next_packs, msaves, resp), burst)

def dispatch_custom_save(sock: Socket, state: T.ServerState, body: String, burst: U32) -> IO(T.ServerState & U32):
  match state:
    case T.SState{rooms, bank, rng, +cpacks, msaves}:
      do IO<T.ServerState & U32>:
        rr : Result<&1, &1, U32 & String, U32> <- IO.random_u32()
        save_handle_res(sock, rooms, bank, rng, cpacks, msaves, CP.upsert_pack(cpacks, body, unwrap_rand(rr)), burst)

def del_write_finish(ok: Bool, rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, old_packs: List<&2, T.CustomPack>, +next_packs: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>) -> T.ServerState & String:
  match ok:
    case True{}:
      body = J.obj([J.field_bool("ok", True{}), J.field("packs", CP.packs_summary_json(next_packs))])
      (T.SState{rooms, bank, rng, next_packs, msaves}, H.resp_json(H.status_ok(), body))
    case False{}:
      (T.SState{rooms, bank, rng, old_packs, msaves}, H.resp_json("500 Internal Server Error", E.err_json("write_failed", "Failed to save custom episodes.")))

def del_handle_branch(sock: Socket, rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, old_packs: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, deleted: Bool, +next_packs: List<&2, T.CustomPack>, burst: U32) -> IO(T.ServerState & U32):
  match deleted:
    case False{}:
      finish_api_send(sock, (T.SState{rooms, bank, rng, old_packs, msaves}, H.resp_json("404 Not Found", E.err_json("pack_not_found", "Custom episode not found."))), burst)
    case True{}:
      do IO<T.ServerState & U32>:
        ok : Bool <- CP.save_packs(next_packs)
        finish_api_send(sock, del_write_finish(ok, rooms, bank, rng, old_packs, next_packs, msaves), burst)

def del_handle_res(sock: Socket, rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, old_packs: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, dr: Bool & List<&2, T.CustomPack>, burst: U32) -> IO(T.ServerState & U32):
  (deleted, next_packs) = dr
  del_handle_branch(sock, rooms, bank, rng, old_packs, msaves, deleted, next_packs, burst)

def dispatch_custom_delete(sock: Socket, state: T.ServerState, body: String, burst: U32) -> IO(T.ServerState & U32):
  match state:
    case T.SState{rooms, bank, rng, +cpacks, msaves}:
      del_handle_res(sock, rooms, bank, rng, cpacks, msaves, CP.delete_pack(cpacks, body), burst)

def state_maraton_saves(s: T.ServerState) -> List<&2, T.MaratonSave>:
  match s:
    case T.SState{_, _, _, _, msaves}: msaves

def saves_changed_fast(+old_sv: List<&2, T.MaratonSave>, +new_sv: List<&2, T.MaratonSave>) -> Bool:
  +l1 = U.list_len_u32(T.MaratonSave, old_sv)
  +l2 = U.list_len_u32(T.MaratonSave, new_sv)
  U.if_lazy(Bool, U.bool_not(U32.is_eq(l1, l2)),
    _ => True{},
    _ => U.bool_not(MS.saves_equal_summary(old_sv, new_sv)))

def saves_changed_full(+old_sv: List<&2, T.MaratonSave>, +new_sv: List<&2, T.MaratonSave>) -> Bool:
  +l1 = U.list_len_u32(T.MaratonSave, old_sv)
  +l2 = U.list_len_u32(T.MaratonSave, new_sv)
  U.if_lazy(Bool, U.bool_not(U32.is_eq(l1, l2)),
    _ => True{},
    _ => U.bool_not(String.eq(MS.saves_list_json(old_sv), MS.saves_list_json(new_sv))))

def maybe_save_maraton_go(changed: Bool, next_sv: List<&2, T.MaratonSave>) -> IO(Bool):
  match changed:
    case False{}: IO.pure(Bool, False{})
    case True{}: MS.save_all(next_sv)

def finish_pure_api_persist(sock: Socket, is_act: Bool, old_sv: List<&2, T.MaratonSave>, res: T.ServerState & String, burst: U32) -> IO(T.ServerState & U32):
  (+nstate, resp) = res
  +new_sv = state_maraton_saves(nstate)
  chg = U.if_lazy(Bool, is_act, _ => saves_changed_full(old_sv, new_sv), _ => False{})
  do IO<T.ServerState & U32>:
    _ : Bool <- maybe_save_maraton_go(chg, new_sv)
    finish_api_send(sock, (nstate, resp), burst)

def is_action_post(req: H.HttpReq) -> Bool:
  match req:
    case H.Req{method, path, _, _, ok}:
      Bool.and(ok, Bool.and(String.eq(method, "POST"), String.eq(path, "/api/action")))

def dispatch_pure_api(sock: Socket, +state: T.ServerState, +req: H.HttpReq, burst: U32) -> IO(T.ServerState & U32):
  +old_sv = state_maraton_saves(state)
  +is_act = is_action_post(req)
  do IO<T.ServerState & U32>:
    rr : Result<&1, &1, U32 & String, U32> <- IO.random_u32()
    res : T.ServerState & String <- IO.pure(T.ServerState & String, E.handle_request(state, req, unwrap_rand(rr)))
    finish_pure_api_persist(sock, is_act, old_sv, res, burst)

def dispatch_api_kind(sock: Socket, state: T.ServerState, req: H.HttpReq, body: String, is_up: Bool, is_sv: Bool, is_dl: Bool, burst: U32) -> IO(T.ServerState & U32):
  match is_up is_sv is_dl:
    case True{} _ _:
      dispatch_custom_upload(sock, state, body, burst)
    case False{} True{} _:
      dispatch_custom_save(sock, state, body, burst)
    case False{} False{} True{}:
      dispatch_custom_delete(sock, state, body, burst)
    case False{} False{} False{}:
      dispatch_pure_api(sock, state, req, burst)

def dispatch_http_api(sock: Socket, state: T.ServerState, req: H.HttpReq, burst: U32) -> IO(T.ServerState & U32):
  match req:
    case H.Req{+method, +path, qs, +body, +ok}:
      +is_post = Bool.and(ok, String.eq(method, "POST"))
      is_up = Bool.and(is_post, String.eq(path, "/api/custom/upload"))
      is_sv = Bool.and(is_post, String.eq(path, "/api/custom/save"))
      is_dl = Bool.and(is_post, String.eq(path, "/api/custom/delete"))
      dispatch_api_kind(sock, state, H.Req{method, path, qs, body, ok}, body, is_up, is_sv, is_dl, burst)

def match_asset_or_api(sock: Socket, state: T.ServerState, cache: List<&2, T.KV>, path: String, req: H.HttpReq, ar: AP.AssetRoute, is_asset_prefix: Bool, burst: U32) -> IO(T.ServerState & U32):
  match ar is_asset_prefix:
    case AP.AR_Bin{fpath, mime} _:
      dispatch_asset_bin(sock, state, fpath, mime, burst)
    case AP.AR_Text{fpath, mime} _:
      dispatch_asset_text(sock, state, cache, path, fpath, mime, burst)
    case AP.AR_None{} True{}:
      dispatch_not_found(sock, state, burst)
    case AP.AR_None{} False{}:
      dispatch_http_api(sock, state, req, burst)

def dispatch_apk_download(sock: Socket, state: T.ServerState, burst: U32) -> IO(T.ServerState & U32):
  do IO<T.ServerState & U32>:
    _ : Unit <- H.send_file_download(sock, "releases/party-pack-bend.apk", "application/vnd.android.package-archive", "party-pack-bend.apk")
    return (state, burst)

def match_static_or_api(sock: Socket, state: T.ServerState, cache: List<&2, T.KV>, req: H.HttpReq, m_static: Maybe<&2, T.KV>, is_apk: Bool, ar: AP.AssetRoute, is_asset_prefix: Bool, burst: U32) -> IO(T.ServerState & U32):
  match req m_static is_apk:
    case H.Req{_, path, _, _, _} Some{_} _:
      dispatch_http_static(sock, state, cache, path, burst)
    case _ None{} True{}:
      dispatch_apk_download(sock, state, burst)
    case H.Req{method, +path, qs, body, ok} None{} False{}:
      match_asset_or_api(sock, state, cache, path, H.Req{method, path, qs, body, ok}, ar, is_asset_prefix, burst)

def handle_req_route(sock: Socket, state: T.ServerState, cache: List<&2, T.KV>, req: H.HttpReq, burst: U32) -> IO(T.ServerState & U32):
  match req:
    case H.Req{+method, +path, qs, body, +ok}:
      +is_get = Bool.and(ok, String.eq(method, "GET"))
      m_static = U.if_lazy(Maybe<&2, T.KV>, is_get, _ => H.static_route(path), _ => None{})
      is_apk = Bool.and(is_get, String.eq(path, "/download/party-pack-bend.apk"))
      ar = U.if_lazy(AP.AssetRoute, is_get, _ => AP.resolve_asset_route(path), _ => AP.AR_None{})
      ap_1 = Bool.or(String.starts_with(path, "/assets/"), String.starts_with(path, "/dream_cards/"))
      ap_2 = Bool.or(String.starts_with(path, "/maraton_art/"), String.starts_with(path, "/fonts/"))
      ap_3 = Bool.or(String.starts_with(path, "/js/"), String.starts_with(path, "/custom_media/"))
      is_ap = Bool.and(is_get, Bool.or(Bool.or(ap_1, ap_2), ap_3))
      match_static_or_api(sock, state, cache, H.Req{method, path, qs, body, ok}, m_static, is_apk, ar, is_ap, burst)

def handle_conn_pair(pair: Socket & H.HttpReq, state: T.ServerState, cache: List<&2, T.KV>, burst: U32) -> IO(T.ServerState & U32):
  (sock2, req) = pair
  handle_req_route(sock2, state, cache, req, burst)

def handle_conn(sock: Socket, state: T.ServerState, cache: List<&2, T.KV>, burst: U32) -> IO(T.ServerState & U32):
  do IO<T.ServerState & U32>:
    pair : Socket & H.HttpReq <- H.read_request(sock)
    handle_conn_pair(pair, state, cache, burst)

def accept_cont(listener: Listener, out: T.ServerState & U32, k: Listener -> T.ServerState -> U32 -> IO(Unit)) -> IO(Unit):
  (nstate, nburst) = out
  k(listener, nstate, nburst)

def tick_and_persist(+state: T.ServerState) -> IO(T.ServerState):
  +old_sv = state_maraton_saves(state)
  +nstate = E.tick(state, 100)
  +new_sv = state_maraton_saves(nstate)
  chg = saves_changed_fast(old_sv, new_sv)
  do IO<T.ServerState>:
    _ : Bool <- maybe_save_maraton_go(chg, new_sv)
    return nstate

def accept_handle(ar: Listener & Poll<&1, &1, Result<&1, &1, U32 & String, Socket>, Unit>, state: T.ServerState, cache: List<&2, T.KV>, burst: U32, k: Listener -> T.ServerState -> U32 -> IO(Unit)) -> IO(Unit):
  (listener2, poll) = ar
  match poll:
    case Wait{_}:
      do IO<Unit>:
        ns : T.ServerState <- tick_and_persist(state)
        k(listener2, ns, 0)
    case Ready{Fail{_}}:
      do IO<Unit>:
        ns : T.ServerState <- tick_and_persist(state)
        k(listener2, ns, 0)
    case Ready{Done{sock}}:
      do IO<Unit>:
        out : T.ServerState & U32 <- handle_conn(sock, state, cache, burst)
        accept_cont(listener2, out, k)

def serve_loop(fuel: Nat, listener: Listener, state: T.ServerState, +cache: List<&2, T.KV>, burst: U32) -> IO(Unit):
  match fuel:
    case 0n:
      Listener.close(listener)
    case 1n+p:
      do IO<Unit>:
        ar : Listener & Poll<&1, &1, Result<&1, &1, U32 & String, Socket>, Unit> <- TCP.try_accept(listener, 100)
        accept_handle(ar, state, cache, burst, l => s => b => serve_loop(p, l, s, cache, b))

def main() -> IO(Unit):
  do IO<Unit>:
    args : List<String> <- IO.args()
    +port : U32 <- IO.pure(U32, parse_port_arg(args))
    rr : Result<&1, &1, U32 & String, U32> <- IO.random_u32()
    +bank : T.PromptBank <- P.load_all()
    +pcount : U32 <- IO.pure(U32, P.total_count(bank))
    _ : Unit <- IO.print("Loaded " ++ U32.show(pcount) ++ " bilingual prompts across 12 games.")
    +cpacks : List<&2, T.CustomPack> <- CP.load_packs()
    +ccount : U32 <- IO.pure(U32, U.list_len_u32(T.CustomPack, cpacks))
    _ : Unit <- IO.print("Loaded " ++ U32.show(ccount) ++ " custom episodes.")
    +msaves : List<&2, T.MaratonSave> <- MS.load_saves()
    +mcount : U32 <- IO.pure(U32, U.list_len_u32(T.MaratonSave, msaves))
    _ : Unit <- IO.print("Loaded " ++ U32.show(mcount) ++ " Maratón autosaves.")
    +cache : List<&2, T.KV> <- H.preload_static_cache()
    +scount : U32 <- IO.pure(U32, U.list_len_u32(T.KV, cache))
    _ : Unit <- IO.print("Preloaded " ++ U32.show(scount) ++ " static assets into RAM cache.")
    listener : Listener <- IO.try(Listener, TCP.listen("0.0.0.0", port))
    +ps : String <- IO.pure(String, U32.show(port))
    _ : Unit <- IO.print("Party Pack Bend listening on http://0.0.0.0:" ++ ps)
    _ : Unit <- IO.print("  TV stage:    http://127.0.0.1:" ++ ps ++ "/tv")
    _ : Unit <- IO.print("  Phone join:  http://127.0.0.1:" ++ ps ++ "/")
    serve_loop(4294967295n, listener, T.SState{Nil{}, bank, unwrap_rand(rr), cpacks, msaves}, cache, 0)
