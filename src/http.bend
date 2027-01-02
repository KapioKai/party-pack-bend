# src/http.bend — Minimal HTTP/1.1 parser, response builders, and whitelisted static/file IO
import Base
import ./types.bend as T
import ./util.bend as U

type HttpReq is Data:
  Req{
    method: String,
    path: String,
    query: List<&2, T.KV>,
    body: String,
    ok: Bool
  }

type UrlTok is Data:
  UTokByte{b: U32}
  UTokChar{c: U32}

# --- Strict U32 decimal parsing ---
def is_digit_u32(+c: U32) -> Bool:
  Bool.and(U32.is_ge(c, 48), U32.is_le(c, 57))

def all_digits_go(s: String) -> Bool:
  match s:
    case SNil{}:
      True{}
    case SCon{Chr{c}, t}:
      U.if_lazy(Bool, is_digit_u32(c), _ => all_digits_go(t), _ => False{})

def all_digits(s: String) -> Bool:
  match s:
    case SNil{}:
      False{}
    case SCon{h, t}:
      all_digits_go(SCon{h, t})

def unwrap_u32_def(m: Maybe<&2, U32>, defv: U32) -> U32:
  match m:
    case None{}: defv
    case Some{n}: n

def parse_u32_if(ok: Bool, s: String, defv: U32) -> U32:
  match ok:
    case True{}: unwrap_u32_def(U32.read(s), defv)
    case False{}: defv

def parse_u32_strict(s: String, defv: U32) -> U32:
  +ts = String.trim(s)
  parse_u32_if(all_digits(ts), ts, defv)

# --- Hex & UTF-8-aware URL decoding ---
def hex_val(+c: U32) -> Maybe<&2, U32>:
  d_ok = Bool.and(U32.is_ge(c, 48), U32.is_le(c, 57))
  u_ok = Bool.and(U32.is_ge(c, 65), U32.is_le(c, 70))
  l_ok = Bool.and(U32.is_ge(c, 97), U32.is_le(c, 102))
  U.if_lazy(Maybe<&2, U32>, d_ok,
    _ => Some{U32.sub(c, 48)},
    _ => U.if_lazy(Maybe<&2, U32>, u_ok,
      _ => Some{U32.sub(c, 55)},
      _ => U.if_lazy(Maybe<&2, U32>, l_ok,
        _ => Some{U32.sub(c, 87)},
        _ => None{})))

def hex_pair(m1: Maybe<&2, U32>, m2: Maybe<&2, U32>) -> Maybe<&2, U32>:
  match m1 m2:
    case Some{h} Some{l}:
      Some{U32.add(U32.shln(h, 4n), l)}
    case _ _:
      None{}

def is_cont_byte(+b: U32) -> Bool:
  Bool.and(U32.is_ge(b, 128), U32.is_lt(b, 192))

def url_tok_pct_cons(mb: Maybe<&2, U32>, h1: U32, h2: U32, rest: List<&2, UrlTok>) -> List<&2, UrlTok>:
  match mb:
    case Some{b}:
      Con{UTokByte{b}, rest}
    case None{}:
      Con{UTokChar{37}, Con{UTokChar{h1}, Con{UTokChar{h2}, rest}}}

def url_tok_build(s: String) -> List<&2, UrlTok>:
  match s:
    case SNil{}:
      Nil{}
    case SCon{Chr{43}, t}:
      Con{UTokChar{32}, url_tok_build(t)}
    case SCon{Chr{37}, SCon{Chr{+h1}, SCon{Chr{+h2}, t}}}:
      url_tok_pct_cons(hex_pair(hex_val(h1), hex_val(h2)), h1, h2, url_tok_build(t))
    case SCon{Chr{c}, t}:
      Con{UTokChar{c}, url_tok_build(t)}

def decode_url_toks(toks: List<&2, UrlTok>) -> String:
  match toks:
    case Nil{}:
      SNil{}
    case Con{UTokChar{c}, t}:
      SCon{Chr{c}, decode_url_toks(t)}
    case Con{UTokByte{+b1}, Con{UTokByte{+b2}, Con{UTokByte{+b3}, Con{UTokByte{+b4}, +t}}}}:
      ok4 = Bool.and(Bool.and(U32.is_ge(b1, 240), U32.is_lt(b1, 245)), Bool.and(is_cont_byte(b2), Bool.and(is_cont_byte(b3), is_cont_byte(b4))))
      ok3 = Bool.and(Bool.and(U32.is_ge(b1, 224), U32.is_lt(b1, 240)), Bool.and(is_cont_byte(b2), is_cont_byte(b3)))
      ok2 = Bool.and(Bool.and(U32.is_ge(b1, 194), U32.is_lt(b1, 224)), is_cont_byte(b2))
      U.if_lazy(String, ok4,
        _ => SCon{Chr{U32.or(U32.or(U32.shln(U32.and(b1, 7), 18n), U32.shln(U32.and(b2, 63), 12n)), U32.or(U32.shln(U32.and(b3, 63), 6n), U32.and(b4, 63)))}, decode_url_toks(t)},
        _ => U.if_lazy(String, ok3,
          _ => SCon{Chr{U32.or(U32.or(U32.shln(U32.and(b1, 15), 12n), U32.shln(U32.and(b2, 63), 6n)), U32.and(b3, 63))}, decode_url_toks(Con{UTokByte{b4}, t})},
          _ => U.if_lazy(String, ok2,
            _ => SCon{Chr{U32.or(U32.shln(U32.and(b1, 31), 6n), U32.and(b2, 63))}, decode_url_toks(Con{UTokByte{b3}, Con{UTokByte{b4}, t}})},
            _ => SCon{Chr{b1}, decode_url_toks(Con{UTokByte{b2}, Con{UTokByte{b3}, Con{UTokByte{b4}, t}}})})))
    case Con{UTokByte{+b1}, Con{UTokByte{+b2}, Con{UTokByte{+b3}, +t}}}:
      ok3 = Bool.and(Bool.and(U32.is_ge(b1, 224), U32.is_lt(b1, 240)), Bool.and(is_cont_byte(b2), is_cont_byte(b3)))
      ok2 = Bool.and(Bool.and(U32.is_ge(b1, 194), U32.is_lt(b1, 224)), is_cont_byte(b2))
      U.if_lazy(String, ok3,
        _ => SCon{Chr{U32.or(U32.or(U32.shln(U32.and(b1, 15), 12n), U32.shln(U32.and(b2, 63), 6n)), U32.and(b3, 63))}, decode_url_toks(t)},
        _ => U.if_lazy(String, ok2,
          _ => SCon{Chr{U32.or(U32.shln(U32.and(b1, 31), 6n), U32.and(b2, 63))}, decode_url_toks(Con{UTokByte{b3}, t})},
          _ => SCon{Chr{b1}, decode_url_toks(Con{UTokByte{b2}, Con{UTokByte{b3}, t}})}))
    case Con{UTokByte{+b1}, Con{UTokByte{+b2}, +t}}:
      ok2 = Bool.and(Bool.and(U32.is_ge(b1, 194), U32.is_lt(b1, 224)), is_cont_byte(b2))
      U.if_lazy(String, ok2,
        _ => SCon{Chr{U32.or(U32.shln(U32.and(b1, 31), 6n), U32.and(b2, 63))}, decode_url_toks(t)},
        _ => SCon{Chr{b1}, decode_url_toks(Con{UTokByte{b2}, t})})
    case Con{UTokByte{b1}, t}:
      SCon{Chr{b1}, decode_url_toks(t)}

def url_decode(s: String) -> String:
  decode_url_toks(url_tok_build(s))

# --- String splitting helpers ---
def split_once_go(s: String, +sep: U32, +rev: String) -> Bool & (String & String):
  match s:
    case SNil{}:
      (False{}, (String.reverse(rev), ""))
    case SCon{Chr{+c}, +t}:
      U.if_lazy(Bool & (String & String), U32.is_eq(c, sep),
        _ => (True{}, (String.reverse(rev), t)),
        _ => split_once_go(t, sep, SCon{Chr{c}, rev}))

def split_once(s: String, sep: U32) -> Bool & (String & String):
  split_once_go(s, sep, "")

def find_header_end_go(s: String, +rev: String) -> Bool & (String & String):
  match s:
    case SNil{}:
      (False{}, ("", ""))
    case SCon{+h, +t}:
      +full = {SCon{h, t} : String}
      U.if_lazy(Bool & (String & String), String.starts_with(full, "\r\n\r\n"),
        _ => (True{}, (String.reverse(rev), String.drop(full, 4n))),
        _ => find_header_end_go(t, SCon{h, rev}))

def find_header_end(s: String) -> Bool & (String & String):
  find_header_end_go(s, "")

# --- Header parsing ---
def parse_cl_lines(lines: List<&2, String>) -> U32:
  match lines:
    case Nil{}:
      0
    case Con{line, t}:
      +ll = String.to_lower(String.trim(line))
      U.if_lazy(U32, String.starts_with(ll, "content-length:"),
        _ => parse_u32_strict(String.drop(ll, 15n), 0),
        _ => parse_cl_lines(t))

def parse_content_length(headers: String) -> U32:
  +cl = parse_cl_lines(String.split(headers, Chr{10}))
  U.u32_min(cl, 1048576)

def req_complete_pair(p: Bool & (String & String)) -> Bool:
  (found, hb) = p
  (head, body) = hb
  U.if_lazy(Bool, found,
    _ => U32.is_ge(U.utf8_byte_len(body), parse_content_length(head)),
    _ => False{})

def req_complete(buf: String) -> Bool:
  req_complete_pair(find_header_end(buf))

# --- Query string parsing ---
def parse_kv_pair(p: Bool & (String & String)) -> T.KV:
  (found, ab) = p
  (+k, v) = ab
  U.if_lazy(T.KV, found,
    _ => T.KVPair{url_decode(k), url_decode(v)},
    _ => T.KVPair{url_decode(k), ""})

def parse_query_items(parts: List<&2, String>) -> List<&2, T.KV>:
  match parts:
    case Nil{}:
      Nil{}
    case Con{item, +t}:
      +ti = String.trim(item)
      U.if_lazy(List<&2, T.KV>, String.is_empty(ti),
        _ => parse_query_items(t),
        _ => Con{parse_kv_pair(split_once(ti, 61)), parse_query_items(t)})

def parse_query_str(q: String) -> List<&2, T.KV>:
  +tq = String.trim(q)
  U.if_lazy(List<&2, T.KV>, String.is_empty(tq),
    _ => Nil{},
    _ => parse_query_items(String.split(tq, Chr{38})))

def query_get(qs: List<&2, T.KV>, key: String, defv: String) -> String:
  U.kv_get(qs, key, defv)

def split_target_pair(p: Bool & (String & String)) -> String & List<&2, T.KV>:
  (found, pq) = p
  (+path, qstr) = pq
  U.if_lazy(String & List<&2, T.KV>, found,
    _ => (path, parse_query_str(qstr)),
    _ => (path, Nil{}))

def non_empty_strs(xs: List<&2, String>) -> List<&2, String>:
  match xs:
    case Nil{}:
      Nil{}
    case Con{+h, +t}:
      U.if_lazy(List<&2, String>, String.is_empty(h),
        _ => non_empty_strs(t),
        _ => Con{h, non_empty_strs(t)})

def parse_req_line_finish(m: String, body: String, pq: String & List<&2, T.KV>) -> HttpReq:
  (path, qs) = pq
  Req{String.to_upper(m), path, qs, body, True{}}

def parse_req_line_toks(toks: List<&2, String>, body: String) -> HttpReq:
  match toks:
    case Con{m, Con{target, _}}:
      parse_req_line_finish(m, body, split_target_pair(split_once(target, 63)))
    case _:
      Req{"", "", Nil{}, "", False{}}

def parse_req_headers(lines: List<&2, String>, body: String) -> HttpReq:
  match lines:
    case Nil{}:
      Req{"", "", Nil{}, "", False{}}
    case Con{first, _}:
      parse_req_line_toks(non_empty_strs(String.split(String.trim(first), Chr{32})), body)

def parse_req_pair(p: Bool & (String & String)) -> HttpReq:
  (found, hb) = p
  (head, body) = hb
  U.if_lazy(HttpReq, found,
    _ => parse_req_headers(String.split(head, Chr{10}), body),
    _ => Req{"", "", Nil{}, "", False{}})

def parse_request(raw: String) -> HttpReq:
  parse_req_pair(find_header_end(raw))

# --- HTTP request socket reader (no mutual recursion: uses continuation callback) ---
type RecvNext is Data:
  RN_Done{req: HttpReq}
  RN_More{acc: String, waits: U32}

def recv_decide_chunk(+next: String, waits_reset: U32) -> RecvNext:
  too_big = U32.is_gt(U.utf8_byte_len(next), 1048576)
  U.if_lazy(RecvNext, too_big,
    _ => RN_Done{Req{"", "", Nil{}, "", False{}}},
    _ => U.if_lazy(RecvNext, req_complete(next),
      _ => RN_Done{parse_request(next)},
      _ => RN_More{next, waits_reset}))

def recv_decide_wait(+acc: String, +waits: U32) -> RecvNext:
  stop = Bool.or(String.is_empty(acc), U32.is_ge(waits, 2))
  U.if_lazy(RecvNext, stop,
    _ => RN_Done{parse_request(acc)},
    _ => RN_More{acc, U32.add(waits, 1)})

def recv_dispatch_next(sock: Socket, nxt: RecvNext, k: Socket -> String -> U32 -> IO(Socket & HttpReq)) -> IO(Socket & HttpReq):
  match nxt:
    case RN_Done{req}:
      IO.pure(Socket & HttpReq, (sock, req))
    case RN_More{nacc, nwaits}:
      k(sock, nacc, nwaits)

def read_req_handle(r: Socket & Poll<&1, &1, Result<&1, &1, U32 & String, Maybe<&1, String>>, Unit>, acc: String, waits: U32, k: Socket -> String -> U32 -> IO(Socket & HttpReq)) -> IO(Socket & HttpReq):
  (sock2, poll) = r
  match poll:
    case Wait{_}:
      recv_dispatch_next(sock2, recv_decide_wait(acc, waits), k)
    case Ready{Fail{_}}:
      IO.pure(Socket & HttpReq, (sock2, Req{"", "", Nil{}, "", False{}}))
    case Ready{Done{None{}}}:
      IO.pure(Socket & HttpReq, (sock2, parse_request(acc)))
    case Ready{Done{Some{chunk}}}:
      recv_dispatch_next(sock2, recv_decide_chunk(acc ++ chunk, 0), k)

def read_req_step(fuel: Nat, sock: Socket, +acc: String, waits: U32) -> IO(Socket & HttpReq):
  match fuel:
    case 0n:
      IO.pure(Socket & HttpReq, (sock, parse_request(acc)))
    case 1n+p:
      +timeout_ms = U.pick_u32(String.is_empty(acc), 40, 120)
      do IO<Socket & HttpReq>:
        r : Socket & Poll<&1, &1, Result<&1, &1, U32 & String, Maybe<&1, String>>, Unit> <- TCP.try_recv(sock, 65536, timeout_ms)
        read_req_handle(r, acc, waits, s => a => w => read_req_step(p, s, a, w))

def read_request(sock: Socket) -> IO(Socket & HttpReq):
  read_req_step(U32.to_nat(32), sock, "", 0)

# --- Response builders (exact UTF-8 Content-Length, CORS, Connection: close) ---
def cors_headers() -> String:
  "Access-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\n"

def status_ok() -> String:
  "200 OK"

def build_headers(status: String, content_type: String, byte_len: U32, extra_headers: String) -> String:
  "HTTP/1.1 " ++ status ++ "\r\n"
    ++ "Content-Type: " ++ content_type ++ "\r\n"
    ++ "Content-Length: " ++ U32.show(byte_len) ++ "\r\n"
    ++ cors_headers()
    ++ extra_headers
    ++ "Connection: close\r\n\r\n"

def build_resp(status: String, content_type: String, extra_headers: String, +body: String) -> String:
  build_headers(status, content_type, U.utf8_byte_len(body), extra_headers) ++ body

def resp_json(status: String, body: String) -> String:
  build_resp(status, "application/json; charset=utf-8", "Cache-Control: no-store\r\n", body)

def resp_static(+content_type: String, body: String) -> String:
  cc = U.pick_str(String.starts_with(content_type, "application/javascript"), "Cache-Control: no-cache\r\n", "Cache-Control: public, max-age=300\r\n")
  build_resp(status_ok(), content_type, cc, body)

def resp_static_for_path(+path: String, +content_type: String, body: String) -> String:
  cc = U.if_lazy(String, String.starts_with(path, "/vendor/"),
    _ => "Cache-Control: public, max-age=604800, immutable\r\n",
    _ => U.pick_str(String.starts_with(content_type, "application/javascript"), "Cache-Control: no-cache\r\n", "Cache-Control: public, max-age=300\r\n"))
  build_resp(status_ok(), content_type, cc, body)

def resp_asset_text(+content_type: String, body: String) -> String:
  cc = U.pick_str(String.starts_with(content_type, "application/javascript"), "Cache-Control: no-cache\r\n", "Cache-Control: public, max-age=86400\r\n")
  build_resp(status_ok(), content_type, cc, body)

def resp_text(status: String, body: String) -> String:
  build_resp(status, "text/plain; charset=utf-8", "Cache-Control: no-store\r\n", body)

def resp_options() -> String:
  "HTTP/1.1 204 No Content\r\nContent-Length: 0\r\n"
    ++ cors_headers()
    ++ "Cache-Control: no-store\r\nConnection: close\r\n\r\n"

# --- Chunked File Reader (continuation style, zero mutual recursion) ---
type ReadNext is Data:
  RD_Done{ok: Bool, text: String}
  RD_More{chunks: List<&2, String>}

def read_decide_chunk(+chunk: String, +acc: List<&2, String>) -> ReadNext:
  U.if_lazy(ReadNext, String.is_empty(chunk),
    _ => RD_Done{True{}, String.concat(List.reverse(&2, String, acc))},
    _ => RD_More{Con{chunk, acc}})

def read_dispatch_next(f: File, nxt: ReadNext, k: File -> List<&2, String> -> IO(File & (Bool & String))) -> IO(File & (Bool & String)):
  match nxt:
    case RD_Done{ok, txt}:
      IO.pure(File & (Bool & String), (f, (ok, txt)))
    case RD_More{nacc}:
      k(f, nacc)

def read_file_chunks_handle(r: File & Result<&1, &1, U32 & String, String>, acc: List<&2, String>, k: File -> List<&2, String> -> IO(File & (Bool & String))) -> IO(File & (Bool & String)):
  (f2, res) = r
  match res:
    case Fail{_}:
      IO.pure(File & (Bool & String), (f2, (False{}, "")))
    case Done{chunk}:
      read_dispatch_next(f2, read_decide_chunk(chunk, acc), k)

def read_file_chunks(fuel: Nat, f: File, acc: List<&2, String>) -> IO(File & (Bool & String)):
  match fuel:
    case 0n:
      IO.pure(File & (Bool & String), (f, (True{}, String.concat(List.reverse(&2, String, acc)))))
    case 1n+p:
      do IO<File & (Bool & String)>:
        r : File & Result<&1, &1, U32 & String, String> <- File.read(f, 65536)
        read_file_chunks_handle(r, acc, f2 => a => read_file_chunks(p, f2, a))

def close_and_return(pair: File & (Bool & String)) -> IO(Bool & String):
  (f2, out) = pair
  do IO<Bool & String>:
    _ : Unit <- File.close(f2)
    return out

def read_file_open_handle(max_chunks: Nat, r: Result<&1, &1, U32 & String, File>) -> IO(Bool & String):
  match r:
    case Fail{_}:
      IO.pure(Bool & String, (False{}, ""))
    case Done{f}:
      do IO<Bool & String>:
        pair : File & (Bool & String) <- read_file_chunks(max_chunks, f, Nil{})
        close_and_return(pair)

def read_file_text(path: String, max_chunks: Nat) -> IO(Bool & String):
  do IO<Bool & String>:
    r : Result<&1, &1, U32 & String, File> <- File.open(path, "r")
    read_file_open_handle(max_chunks, r)

# --- Safe File Writers (text and raw binary) ---
def write_close_return(wr: File & Result<&1, &1, U32 & String, Unit>) -> IO(Bool):
  (f2, res) = wr
  match res:
    case Fail{_}:
      do IO<Bool>:
        _ : Unit <- File.close(f2)
        return False{}
    case Done{_}:
      do IO<Bool>:
        _ : Unit <- File.close(f2)
        return True{}

def write_text_open_handle(content: String, r: Result<&1, &1, U32 & String, File>) -> IO(Bool):
  match r:
    case Fail{_}:
      IO.pure(Bool, False{})
    case Done{f}:
      do IO<Bool>:
        wr : File & Result<&1, &1, U32 & String, Unit> <- File.write(f, content)
        write_close_return(wr)

def write_file_text(path: String, content: String) -> IO(Bool):
  do IO<Bool>:
    r : Result<&1, &1, U32 & String, File> <- File.open(path, "w")
    write_text_open_handle(content, r)

def write_bytes_open_handle(bytes: List<&2, U32>, r: Result<&1, &1, U32 & String, File>) -> IO(Bool):
  match r:
    case Fail{_}:
      IO.pure(Bool, False{})
    case Done{f}:
      do IO<Bool>:
        wr : File & Result<&1, &1, U32 & String, Unit> <- File.write_bytes(f, bytes)
        write_close_return(wr)

def write_file_bytes(path: String, bytes: List<&2, U32>) -> IO(Bool):
  do IO<Bool>:
    r : Result<&1, &1, U32 & String, File> <- File.open(path, "w")
    write_bytes_open_handle(bytes, r)

# --- Raw Binary File Streamer (File.open 'r' + File.size + File.read_bytes + bounded TCP.try_send_bytes) ---
def send_bytes_retry_handle(sr: Socket & Poll<&1, &1, Result<&1, &1, (U32 & String) & List<&2, U32>, Unit>, List<&2, U32>>, k: Socket -> List<&2, U32> -> IO(Socket)) -> IO(Socket):
  (sock2, poll) = sr
  match poll:
    case Wait{rest}:
      k(sock2, rest)
    case Ready{_}:
      IO.pure(Socket, sock2)

def send_bytes_retry(fuel: Nat, sock: Socket, data: List<&2, U32>) -> IO(Socket):
  match fuel:
    case 0n:
      IO.pure(Socket, sock)
    case 1n+p:
      do IO<Socket>:
        sr : Socket & Poll<&1, &1, Result<&1, &1, (U32 & String) & List<&2, U32>, Unit>, List<&2, U32>> <- TCP.try_send_bytes(sock, data, 600)
        send_bytes_retry_handle(sr, s => r => send_bytes_retry(p, s, r))

def send_str_after_first(sr: Socket & Poll<&1, &1, Result<&1, &1, (U32 & String) & List<&2, U32>, Unit>, List<&2, U32>>) -> IO(Unit):
  (sock2, poll) = sr
  match poll:
    case Wait{rest}:
      do IO<Unit>:
        sock3 : Socket <- send_bytes_retry(4n, sock2, rest)
        Socket.close(sock3)
    case Ready{_}:
      Socket.close(sock2)

def send_str_bounded(sock: Socket, data: String) -> IO(Unit):
  do IO<Unit>:
    sr : Socket & Poll<&1, &1, Result<&1, &1, (U32 & String) & List<&2, U32>, Unit>, List<&2, U32>> <- TCP.try_send(sock, data, 800)
    send_str_after_first(sr)

def send_not_found_close(sock: Socket) -> IO(Unit):
  send_str_bounded(sock, resp_text("404 Not Found", "Not Found"))

def stream_bin_after_send(f: File, sr: Socket & Poll<&1, &1, Result<&1, &1, (U32 & String) & List<&2, U32>, Unit>, List<&2, U32>>, k: Socket -> File -> IO(Socket & File)) -> IO(Socket & File):
  (sock2, poll) = sr
  match poll:
    case Wait{_}:
      IO.pure(Socket & File, (sock2, f))
    case Ready{Fail{_}}:
      IO.pure(Socket & File, (sock2, f))
    case Ready{Done{_}}:
      k(sock2, f)

def stream_bin_chunk(sock: Socket, f: File, bytes: List<&2, U32>, k: Socket -> File -> IO(Socket & File)) -> IO(Socket & File):
  match bytes:
    case Nil{}:
      IO.pure(Socket & File, (sock, f))
    case Con{h, t}:
      do IO<Socket & File>:
        sr : Socket & Poll<&1, &1, Result<&1, &1, (U32 & String) & List<&2, U32>, Unit>, List<&2, U32>> <- TCP.try_send_bytes(sock, Con{h, t}, 1500)
        stream_bin_after_send(f, sr, k)

def stream_bin_read_handle(sock: Socket, r: File & Result<&1, &1, U32 & String, List<&2, U32>>, k: Socket -> File -> IO(Socket & File)) -> IO(Socket & File):
  (f2, res) = r
  match res:
    case Fail{_}:
      IO.pure(Socket & File, (sock, f2))
    case Done{bytes}:
      stream_bin_chunk(sock, f2, bytes, k)

def stream_bin_chunks(fuel: Nat, sock: Socket, f: File) -> IO(Socket & File):
  match fuel:
    case 0n:
      IO.pure(Socket & File, (sock, f))
    case 1n+p:
      do IO<Socket & File>:
        r : File & Result<&1, &1, U32 & String, List<&2, U32>> <- File.read_bytes(f, 65536)
        stream_bin_read_handle(sock, r, s => f2 => stream_bin_chunks(p, s, f2))

def close_sock_and_file(pair: Socket & File) -> IO(Unit):
  (sock2, f2) = pair
  do IO<Unit>:
    _ : Unit <- File.close(f2)
    Socket.close(sock2)

def stream_bin_after_hdr(f: File, sr: Socket & Poll<&1, &1, Result<&1, &1, (U32 & String) & List<&2, U32>, Unit>, List<&2, U32>>) -> IO(Unit):
  (sock2, poll) = sr
  match poll:
    case Wait{_}:
      close_sock_and_file((sock2, f))
    case Ready{Fail{_}}:
      close_sock_and_file((sock2, f))
    case Ready{Done{_}}:
      do IO<Unit>:
        pair : Socket & File <- stream_bin_chunks(1024n, sock2, f)
        close_sock_and_file(pair)

def stream_bin_size_hdr(sock: Socket, mime: String, extra_hdr: String, r: File & Result<&1, &1, U32 & String, U32>) -> IO(Unit):
  (f2, res) = r
  match res:
    case Fail{_}:
      do IO<Unit>:
        _ : Unit <- File.close(f2)
        send_not_found_close(sock)
    case Done{sz}:
      do IO<Unit>:
        hdr : String <- IO.pure(String, build_headers(status_ok(), mime, sz, extra_hdr))
        sr : Socket & Poll<&1, &1, Result<&1, &1, (U32 & String) & List<&2, U32>, Unit>, List<&2, U32>> <- TCP.try_send(sock, hdr, 1500)
        stream_bin_after_hdr(f2, sr)

def stream_bin_open_hdr(sock: Socket, mime: String, extra_hdr: String, r: Result<&1, &1, U32 & String, File>) -> IO(Unit):
  match r:
    case Fail{_}:
      send_not_found_close(sock)
    case Done{f}:
      do IO<Unit>:
        szr : File & Result<&1, &1, U32 & String, U32> <- File.size(f)
        stream_bin_size_hdr(sock, mime, extra_hdr, szr)

def send_file_binary(sock: Socket, fpath: String, mime: String) -> IO(Unit):
  do IO<Unit>:
    r : Result<&1, &1, U32 & String, File> <- File.open(fpath, "r")
    stream_bin_open_hdr(sock, mime, "Cache-Control: public, max-age=604800, immutable\r\n", r)

def send_file_download(sock: Socket, fpath: String, mime: String, filename: String) -> IO(Unit):
  do IO<Unit>:
    r : Result<&1, &1, U32 & String, File> <- File.open(fpath, "r")
    stream_bin_open_hdr(sock, mime, "Content-Disposition: attachment; filename=\"" ++ filename ++ "\"\r\nCache-Control: no-cache\r\n", r)

# --- Strictly whitelisted static routes ---
def static_route(+path: String) -> Maybe<&2, T.KV>:
  m_tcore = U.if_lazy(Maybe<&2, T.KV>, String.eq(path, "/vendor/three.core.min.js"),
    _ => Some{T.KVPair{"web/vendor/three.core.min.js", "application/javascript; charset=utf-8"}},
    _ => None{})
  m_three = U.if_lazy(Maybe<&2, T.KV>, String.eq(path, "/vendor/three.module.min.js"),
    _ => Some{T.KVPair{"web/vendor/three.module.min.js", "application/javascript; charset=utf-8"}},
    _ => m_tcore)
  m_stage = U.if_lazy(Maybe<&2, T.KV>, String.eq(path, "/stage3d.js"),
    _ => Some{T.KVPair{"web/stage3d.js", "application/javascript; charset=utf-8"}},
    _ => m_three)
  m_uibend = U.if_lazy(Maybe<&2, T.KV>, String.eq(path, "/ui_bend.mjs"),
    _ => Some{T.KVPair{"web/ui_bend.mjs", "application/javascript; charset=utf-8"}},
    _ => m_stage)
  m_as_css = U.if_lazy(Maybe<&2, T.KV>, String.eq(path, "/antislop-motion.css"),
    _ => Some{T.KVPair{"web/antislop-motion.css", "text/css; charset=utf-8"}},
    _ => m_uibend)
  m_fonts_css = U.if_lazy(Maybe<&2, T.KV>, String.eq(path, "/fonts.css"),
    _ => Some{T.KVPair{"web/fonts.css", "text/css; charset=utf-8"}},
    _ => m_as_css)
  m_themes = U.if_lazy(Maybe<&2, T.KV>, String.eq(path, "/game-themes.css"),
    _ => Some{T.KVPair{"web/game-themes.css", "text/css; charset=utf-8"}},
    _ => m_fonts_css)
  m_css = U.if_lazy(Maybe<&2, T.KV>, String.eq(path, "/style.css"),
    _ => Some{T.KVPair{"web/style.css", "text/css; charset=utf-8"}},
    _ => m_themes)
  m_js = U.if_lazy(Maybe<&2, T.KV>, String.eq(path, "/app.js"),
    _ => Some{T.KVPair{"web/app.js", "application/javascript; charset=utf-8"}},
    _ => m_css)
  m_tv = U.if_lazy(Maybe<&2, T.KV>, String.eq(path, "/tv"),
    _ => Some{T.KVPair{"web/tv.html", "text/html; charset=utf-8"}},
    _ => m_js)
  U.if_lazy(Maybe<&2, T.KV>, Bool.or(String.eq(path, "/"), String.eq(path, "/phone")),
    _ => Some{T.KVPair{"web/phone.html", "text/html; charset=utf-8"}},
    _ => m_tv)

def finish_static_load(mime: String, res: Bool & String) -> Maybe<&2, T.KV>:
  (ok, content) = res
  U.if_lazy(Maybe<&2, T.KV>, ok,
    _ => Some{T.KVPair{mime, content}},
    _ => None{})

def load_static_entry(m: Maybe<&2, T.KV>) -> IO(Maybe<&2, T.KV>):
  match m:
    case None{}:
      IO.pure(Maybe<&2, T.KV>, None{})
    case Some{T.KVPair{fpath, mime}}:
      do IO<Maybe<&2, T.KV>>:
        res : Bool & String <- read_file_text(fpath, 64n)
        return finish_static_load(mime, res)

def load_static(path: String) -> IO(Maybe<&2, T.KV>):
  load_static_entry(static_route(path))

def load_text_file_mime(fpath: String, mime: String) -> IO(Maybe<&2, T.KV>):
  load_static_entry(Some{T.KVPair{fpath, mime}})

# --- In-RAM preloaded static HTTP response cache (zero disk I/O on hit) ---
def cache_lookup_if(v: String, rest: Unit -> Maybe<&2, String>, eq: Bool) -> Maybe<&2, String>:
  match eq:
    case True{}: Some{v}
    case False{}: rest(Unit{})

def cache_lookup(cache: List<&2, T.KV>, +path: String) -> Maybe<&2, String>:
  match cache:
    case Nil{}: None{}
    case Con{T.KVPair{k, v}, t}:
      cache_lookup_if(v, _ => cache_lookup(t, path), String.eq(k, path))

def prepend_cached_static(+path: String, m: Maybe<&2, T.KV>, acc: List<&2, T.KV>) -> List<&2, T.KV>:
  match m:
    case None{}: acc
    case Some{T.KVPair{mime, content}}:
      Con{T.KVPair{path, resp_static_for_path(path, mime, content)}, acc}

def prepend_cached_asset(path: String, m: Maybe<&2, T.KV>, acc: List<&2, T.KV>) -> List<&2, T.KV>:
  match m:
    case None{}: acc
    case Some{T.KVPair{mime, content}}:
      Con{T.KVPair{path, resp_asset_text(mime, content)}, acc}

def preload_static_paths(paths: List<&2, String>, acc: List<&2, T.KV>) -> IO(List<&2, T.KV>):
  match paths:
    case Nil{}:
      IO.pure(List<&2, T.KV>, acc)
    case Con{+p, t}:
      do IO<List<&2, T.KV>>:
        ms : Maybe<&2, T.KV> <- load_static(p)
        preload_static_paths(t, prepend_cached_static(p, ms, acc))

def preload_js_files(files: List<&2, String>, acc: List<&2, T.KV>) -> IO(List<&2, T.KV>):
  match files:
    case Nil{}:
      IO.pure(List<&2, T.KV>, acc)
    case Con{+name, t}:
      +fpath = "web/js/" ++ name
      +route = "/js/" ++ name
      do IO<List<&2, T.KV>>:
        ms : Maybe<&2, T.KV> <- load_text_file_mime(fpath, "application/javascript; charset=utf-8")
        preload_js_files(t, prepend_cached_asset(route, ms, acc))

def core_static_routes() -> List<&2, String>:
  [
    "/",
    "/phone",
    "/tv",
    "/style.css",
    "/game-themes.css",
    "/antislop-motion.css",
    "/fonts.css",
    "/app.js",
    "/ui_bend.mjs",
    "/stage3d.js"
  ]

def core_js_files() -> List<&2, String>:
  [
    "audio_engine.js",
    "bend_overlap_guard.js",
    "canvas_studio.js",
    "clue_wheel.js",
    "custom_studio.js",
    "dom.js",
    "i18n.js",
    "icons.js",
    "maraton_map.js",
    "qr.js",
    "renderers_classic.js",
    "renderers_original.js",
    "roman_column.js",
    "svg_art.js",
    "transitions.js",
    "tutorial_stage.js",
    "tv_intro.js",
    "reveal_chomp.js",
    "glb_loader.js",
    "comic_textures.js"
  ]

def preload_extra_assets(acc: List<&2, T.KV>) -> IO(List<&2, T.KV>):
  do IO<List<&2, T.KV>>:
    m_man : Maybe<&2, T.KV> <- load_text_file_mime("web/assets/assets_manifest.json", "application/json; charset=utf-8")
    c2 : List<&2, T.KV> <- IO.pure(List<&2, T.KV>, prepend_cached_asset("/assets/assets_manifest.json", m_man, acc))
    m_aud : Maybe<&2, T.KV> <- load_text_file_mime("web/assets/audio_helper.js", "application/javascript; charset=utf-8")
    return prepend_cached_asset("/assets/audio_helper.js", m_aud, c2)

def preload_static_cache() -> IO(List<&2, T.KV>):
  do IO<List<&2, T.KV>>:
    c1 : List<&2, T.KV> <- preload_static_paths(core_static_routes(), Nil{})
    c2 : List<&2, T.KV> <- preload_js_files(core_js_files(), c1)
    preload_extra_assets(c2)
