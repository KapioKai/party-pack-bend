# src/main.bend — HTTP server entrypoint and 100ms tick/accept event loop for Party Pack Bend
import Base
import ./types.bend as T
import ./util.bend as U
import ./http.bend as H
import ./asset_path.bend as AP
import ./prompts.bend as P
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

def finish_static_resp(m: Maybe<&2, T.KV>) -> String:
  match m:
    case None{}:
      H.resp_text("404 Not Found", "Not Found")
    case Some{T.KVPair{mime, content}}:
      H.resp_static(mime, content)

def finish_asset_text_resp(m: Maybe<&2, T.KV>) -> String:
  match m:
    case None{}:
      H.resp_text("404 Not Found", "Not Found")
    case Some{T.KVPair{mime, content}}:
      H.resp_asset_text(mime, content)

def maybe_tick(+state: T.ServerState, +burst: U32) -> T.ServerState & U32:
  U.if_lazy(T.ServerState & U32, U32.is_ge(burst, 5),
    _ => (E.tick(state, 100), 0),
    _ => (state, burst))

def dispatch_http_static(sock: Socket, state: T.ServerState, path: String, burst: U32) -> IO(T.ServerState & U32):
  do IO<T.ServerState & U32>:
    ms : Maybe<&2, T.KV> <- H.load_static(path)
    _ : Unit <- send_and_close(sock, finish_static_resp(ms))
    return maybe_tick(state, U32.add(burst, 1))

def dispatch_asset_text(sock: Socket, state: T.ServerState, fpath: String, mime: String, burst: U32) -> IO(T.ServerState & U32):
  do IO<T.ServerState & U32>:
    ms : Maybe<&2, T.KV> <- H.load_text_file_mime(fpath, mime)
    _ : Unit <- send_and_close(sock, finish_asset_text_resp(ms))
    return maybe_tick(state, U32.add(burst, 1))

def dispatch_asset_bin(sock: Socket, state: T.ServerState, fpath: String, mime: String, burst: U32) -> IO(T.ServerState & U32):
  do IO<T.ServerState & U32>:
    _ : Unit <- H.send_file_binary(sock, fpath, mime)
    return maybe_tick(state, U32.add(burst, 1))

def dispatch_not_found(sock: Socket, state: T.ServerState, burst: U32) -> IO(T.ServerState & U32):
  do IO<T.ServerState & U32>:
    _ : Unit <- send_and_close(sock, H.resp_text("404 Not Found", "Not Found"))
    return maybe_tick(state, U32.add(burst, 1))

def finish_api_send(sock: Socket, res: T.ServerState & String, burst: U32) -> IO(T.ServerState & U32):
  (nstate, resp) = res
  do IO<T.ServerState & U32>:
    _ : Unit <- send_and_close(sock, resp)
    return maybe_tick(nstate, U32.add(burst, 1))

def dispatch_http_api(sock: Socket, state: T.ServerState, req: H.HttpReq, burst: U32) -> IO(T.ServerState & U32):
  do IO<T.ServerState & U32>:
    rr : Result<&1, &1, U32 & String, U32> <- IO.random_u32()
    res : T.ServerState & String <- IO.pure(T.ServerState & String, E.handle_request(state, req, unwrap_rand(rr)))
    finish_api_send(sock, res, burst)

def match_asset_or_api(sock: Socket, state: T.ServerState, req: H.HttpReq, ar: AP.AssetRoute, is_asset_prefix: Bool, burst: U32) -> IO(T.ServerState & U32):
  match ar is_asset_prefix:
    case AP.AR_Bin{fpath, mime} _:
      dispatch_asset_bin(sock, state, fpath, mime, burst)
    case AP.AR_Text{fpath, mime} _:
      dispatch_asset_text(sock, state, fpath, mime, burst)
    case AP.AR_None{} True{}:
      dispatch_not_found(sock, state, burst)
    case AP.AR_None{} False{}:
      dispatch_http_api(sock, state, req, burst)

def dispatch_apk_download(sock: Socket, state: T.ServerState, burst: U32) -> IO(T.ServerState & U32):
  do IO<T.ServerState & U32>:
    _ : Unit <- H.send_file_download(sock, "releases/party-pack-bend.apk", "application/vnd.android.package-archive", "party-pack-bend.apk")
    return maybe_tick(state, U32.add(burst, 1))

def match_static_or_api(sock: Socket, state: T.ServerState, req: H.HttpReq, m_static: Maybe<&2, T.KV>, is_apk: Bool, ar: AP.AssetRoute, is_asset_prefix: Bool, burst: U32) -> IO(T.ServerState & U32):
  match req m_static is_apk:
    case H.Req{_, path, _, _, _} Some{_} _:
      dispatch_http_static(sock, state, path, burst)
    case _ None{} True{}:
      dispatch_apk_download(sock, state, burst)
    case r None{} False{}:
      match_asset_or_api(sock, state, r, ar, is_asset_prefix, burst)

def handle_req_route(sock: Socket, state: T.ServerState, req: H.HttpReq, burst: U32) -> IO(T.ServerState & U32):
  match req:
    case H.Req{+method, +path, qs, body, +ok}:
      +is_get = Bool.and(ok, String.eq(method, "GET"))
      m_static = U.if_lazy(Maybe<&2, T.KV>, is_get, _ => H.static_route(path), _ => None{})
      is_apk = Bool.and(is_get, String.eq(path, "/download/party-pack-bend.apk"))
      ar = U.if_lazy(AP.AssetRoute, is_get, _ => AP.resolve_asset_route(path), _ => AP.AR_None{})
      is_ap = Bool.and(is_get, Bool.or(Bool.or(String.starts_with(path, "/assets/"), String.starts_with(path, "/dream_cards/")), Bool.or(String.starts_with(path, "/maraton_art/"), String.starts_with(path, "/fonts/"))))
      match_static_or_api(sock, state, H.Req{method, path, qs, body, ok}, m_static, is_apk, ar, is_ap, burst)

def handle_conn_pair(pair: Socket & H.HttpReq, state: T.ServerState, burst: U32) -> IO(T.ServerState & U32):
  (sock2, req) = pair
  handle_req_route(sock2, state, req, burst)

def handle_conn(sock: Socket, state: T.ServerState, burst: U32) -> IO(T.ServerState & U32):
  do IO<T.ServerState & U32>:
    pair : Socket & H.HttpReq <- H.read_request(sock)
    handle_conn_pair(pair, state, burst)

def accept_cont(listener: Listener, out: T.ServerState & U32, k: Listener -> T.ServerState -> U32 -> IO(Unit)) -> IO(Unit):
  (nstate, nburst) = out
  k(listener, nstate, nburst)

def accept_handle(ar: Listener & Poll<&1, &1, Result<&1, &1, U32 & String, Socket>, Unit>, state: T.ServerState, burst: U32, k: Listener -> T.ServerState -> U32 -> IO(Unit)) -> IO(Unit):
  (listener2, poll) = ar
  match poll:
    case Wait{_}:
      k(listener2, E.tick(state, 100), 0)
    case Ready{Fail{_}}:
      k(listener2, E.tick(state, 100), 0)
    case Ready{Done{sock}}:
      do IO<Unit>:
        out : T.ServerState & U32 <- handle_conn(sock, state, burst)
        accept_cont(listener2, out, k)

def serve_loop(fuel: Nat, listener: Listener, state: T.ServerState, burst: U32) -> IO(Unit):
  match fuel:
    case 0n:
      Listener.close(listener)
    case 1n+p:
      do IO<Unit>:
        ar : Listener & Poll<&1, &1, Result<&1, &1, U32 & String, Socket>, Unit> <- TCP.try_accept(listener, 100)
        accept_handle(ar, state, burst, l => s => b => serve_loop(p, l, s, b))

def main() -> IO(Unit):
  do IO<Unit>:
    args : List<String> <- IO.args()
    +port : U32 <- IO.pure(U32, parse_port_arg(args))
    rr : Result<&1, &1, U32 & String, U32> <- IO.random_u32()
    +bank : T.PromptBank <- P.load_all()
    +pcount : U32 <- IO.pure(U32, P.total_count(bank))
    _ : Unit <- IO.print("Loaded " ++ U32.show(pcount) ++ " bilingual prompts across 12 games.")
    listener : Listener <- IO.try(Listener, TCP.listen("0.0.0.0", port))
    +ps : String <- IO.pure(String, U32.show(port))
    _ : Unit <- IO.print("Party Pack Bend listening on http://0.0.0.0:" ++ ps)
    _ : Unit <- IO.print("  TV stage:    http://127.0.0.1:" ++ ps ++ "/tv")
    _ : Unit <- IO.print("  Phone join:  http://127.0.0.1:" ++ ps ++ "/")
    serve_loop(4294967295n, listener, T.SState{Nil{}, bank, unwrap_rand(rr)}, 0)
