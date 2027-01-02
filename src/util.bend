# src/util.bend — Shared pure helpers for games, RNG, UTF-8 byte length, scoring, and JSON views
import Base
import ./types.bend as T
import ./json.bend as J

# --- Bool & lazy helpers ---
def if_lazy(-A: Type, b: Bool, t: Unit -> A, f: Unit -> A) -> A:
  match b:
    case True{}: t(Unit{})
    case False{}: f(Unit{})

def pick_a(-A: Data, b: Bool, t: A, f: A) -> A:
  match b:
    case True{}: t
    case False{}: f

def pick_u32(b: Bool, t: U32, f: U32) -> U32:
  match b:
    case True{}: t
    case False{}: f

def pick_str(b: Bool, t: String, f: String) -> String:
  match b:
    case True{}: t
    case False{}: f

def bool_not(b: Bool) -> Bool:
  match b:
    case True{}: False{}
    case False{}: True{}

# --- U32 helpers ---
def u32_min(+a: U32, +b: U32) -> U32:
  pick_u32(U32.is_lt(a, b), a, b)

def u32_max(+a: U32, +b: U32) -> U32:
  pick_u32(U32.is_gt(a, b), a, b)

def u32_abs_diff(+a: U32, +b: U32) -> U32:
  pick_u32(U32.is_ge(a, b), U32.sub(a, b), U32.sub(b, a))

def u32_sub_sat(+a: U32, +b: U32) -> U32:
  pick_u32(U32.is_ge(a, b), U32.sub(a, b), 0)

def u32_clamp(+x: U32, +lo: U32, +hi: U32) -> U32:
  u32_min(u32_max(x, lo), hi)

def nat_to_u32_cap(fuel: Nat, n: Nat, acc: U32) -> U32:
  match fuel n:
    case 0n _: acc
    case _ 0n: acc
    case 1n+f 1n+m: nat_to_u32_cap(f, m, U32.add(acc, 1))

def clamp_tick_dt(+raw_ms: U32) -> U32:
  u32_min(raw_ms, 1000)

def elapsed_ms_clamped(t_prev: Nat, t_now: Nat) -> U32:
  nat_to_u32_cap(U32.to_nat(1000), Nat.sub(t_now, t_prev), 0)

# --- Exact UTF-8 byte length (for HTTP Content-Length) ---
def char_utf8_len(+code: U32) -> U32:
  b1 = U32.is_lt(code, 128)
  b2 = U32.is_lt(code, 2048)
  b3 = U32.is_lt(code, 65536)
  pick_u32(b1, 1, pick_u32(b2, 2, pick_u32(b3, 3, 4)))

def utf8_byte_len_go(s: String, +acc: U32) -> U32:
  match s:
    case SNil{}:
      acc
    case SCon{Chr{c}, t}:
      utf8_byte_len_go(t, U32.add(acc, char_utf8_len(c)))

def utf8_byte_len(s: String) -> U32:
  utf8_byte_len_go(s, 0)

def str_len_u32_go(s: String, +acc: U32) -> U32:
  match s:
    case SNil{}:
      acc
    case SCon{_, t}:
      str_len_u32_go(t, U32.add(acc, 1))

def str_len_u32(s: String) -> U32:
  str_len_u32_go(s, 0)

# --- Text normalization (for Fibbage truth check & Clue Babble guess matching) ---
def is_punct_code(+c: U32) -> Bool:
  match c:
    case 46: True{}
    case 44: True{}
    case 33: True{}
    case 63: True{}
    case 191: True{}
    case 161: True{}
    case 39: True{}
    case 34: True{}
    case 45: True{}
    case 95: True{}
    case 58: True{}
    case 59: True{}
    case 40: True{}
    case 41: True{}
    case _: False{}

def fold_accent_code(+c: U32) -> U32:
  match c:
    case 225: 97
    case 193: 97
    case 224: 97
    case 192: 97
    case 226: 97
    case 194: 97
    case 228: 97
    case 196: 97
    case 227: 97
    case 195: 97
    case 229: 97
    case 197: 97
    case 233: 101
    case 201: 101
    case 232: 101
    case 200: 101
    case 234: 101
    case 202: 101
    case 235: 101
    case 203: 101
    case 237: 105
    case 205: 105
    case 236: 105
    case 204: 105
    case 238: 105
    case 206: 105
    case 239: 105
    case 207: 105
    case 243: 111
    case 211: 111
    case 242: 111
    case 210: 111
    case 244: 111
    case 212: 111
    case 246: 111
    case 214: 111
    case 245: 111
    case 213: 111
    case 250: 117
    case 218: 117
    case 249: 117
    case 217: 117
    case 251: 117
    case 219: 117
    case 252: 117
    case 220: 117
    case 241: 110
    case 209: 110
    case 231: 99
    case 199: 99
    case other: other

def norm_char_code(+c: U32) -> U32:
  +fc = fold_accent_code(c)
  +lc = Char.to_u32(Char.to_lower(Chr{fc}))
  ws = Bool.or(U32.is_eq(lc, 9), Bool.or(U32.is_eq(lc, 10), U32.is_eq(lc, 13)))
  pick_u32(Bool.or(is_punct_code(lc), ws), 32, lc)

def norm_push(is_sp: Bool, prev_sp: Bool, nc: U32, rest: String) -> String:
  match is_sp prev_sp:
    case True{} True{}:
      rest
    case True{} False{}:
      SCon{Chr{32}, rest}
    case False{} _:
      SCon{Chr{nc}, rest}

def norm_collapse(s: String, prev_space: Bool) -> String:
  match s:
    case SNil{}:
      SNil{}
    case SCon{Chr{code}, t}:
      +nc = norm_char_code(code)
      +is_sp = U32.is_eq(nc, 32)
      norm_push(is_sp, prev_space, nc, norm_collapse(t, is_sp))

def norm_text(s: String) -> String:
  String.trim(norm_collapse(s, True{}))

def text_eq_norm_go(empty: Bool, na: String, nb: String) -> Bool:
  match empty:
    case True{}:
      False{}
    case False{}:
      String.eq(na, nb)

def text_eq_norm(a: String, b: String) -> Bool:
  +na = norm_text(a)
  +nb = norm_text(b)
  text_eq_norm_go(String.is_empty(na), na, nb)

def strip_prefix_if(hit: Bool, s: String, n: Nat, rest: String) -> String:
  match hit:
    case True{}:
      String.drop(s, n)
    case False{}:
      rest

def strip_article(s: String) -> String:
  +ns = norm_text(s)
  r9 = strip_prefix_if(String.starts_with(ns, "una "), ns, 4n, ns)
  r8 = strip_prefix_if(String.starts_with(ns, "un "), ns, 3n, r9)
  r7 = strip_prefix_if(String.starts_with(ns, "las "), ns, 4n, r8)
  r6 = strip_prefix_if(String.starts_with(ns, "los "), ns, 4n, r7)
  r5 = strip_prefix_if(String.starts_with(ns, "la "), ns, 3n, r6)
  r4 = strip_prefix_if(String.starts_with(ns, "el "), ns, 3n, r5)
  r3 = strip_prefix_if(String.starts_with(ns, "an "), ns, 3n, r4)
  r2 = strip_prefix_if(String.starts_with(ns, "a "), ns, 2n, r3)
  strip_prefix_if(String.starts_with(ns, "the "), ns, 4n, r2)

def split_pipe_go(empty: Bool, s: String) -> List<&2, String>:
  match empty:
    case True{}:
      Nil{}
    case False{}:
      String.split(s, Chr{124})

def split_pipe(+s: String) -> List<&2, String>:
  split_pipe_go(String.is_empty(s), s)

def lang_text(lang: T.Lang, en: String, es: String) -> String:
  match lang:
    case T.LangEN{}: en
    case T.LangES{}: es

def prompt_text(p: T.PromptRef, lang: T.Lang) -> String:
  match p lang:
    case T.PRef{_, _, _, en, _, _, _, _, _, _} T.LangEN{}: en
    case T.PRef{_, _, _, _, es, _, _, _, _, _} T.LangES{}: es

def prompt_sub(p: T.PromptRef, lang: T.Lang) -> String:
  match p lang:
    case T.PRef{_, _, _, _, _, sub_en, _, _, _, _} T.LangEN{}: sub_en
    case T.PRef{_, _, _, _, _, _, sub_es, _, _, _} T.LangES{}: sub_es

def prompt_extra(p: T.PromptRef, lang: T.Lang) -> String:
  match p lang:
    case T.PRef{_, _, _, _, _, _, _, ex_en, _, _} T.LangEN{}: ex_en
    case T.PRef{_, _, _, _, _, _, _, _, ex_es, _} T.LangES{}: ex_es

# --- LCG PRNG ---
def lcg_next(seed: U32) -> U32:
  U32.add(U32.mul(seed, 1664525), 1013904223)

def rand_range_if(z: Bool, +s2: U32, +bound: U32) -> U32 & U32:
  match z:
    case True{}:
      (s2, 0)
    case False{}:
      (s2, U32.mod(U32.shrn(s2, 8n), bound))

def rand_range(seed: U32, +bound: U32) -> U32 & U32:
  +s2 = lcg_next(seed)
  rand_range_if(U32.is_zero(bound), s2, bound)

# --- Generic Data List helpers (all recursive branches use lazy helpers!) ---
def list_len_u32_go(-A: Data, xs: List<&2, A>, +acc: U32) -> U32:
  match xs:
    case Nil{}:
      acc
    case Con{_, t}:
      list_len_u32_go(A, t, U32.add(acc, 1))

def list_len_u32(-A: Data, xs: List<&2, A>) -> U32:
  list_len_u32_go(A, xs, 0)

def list_get_u32_if(-A: Data, h: A, rest: Unit -> A, z: Bool) -> A:
  match z:
    case True{}: h
    case False{}: rest(Unit{})

def list_get_u32_go(-A: Data, xs: List<&2, A>, +idx: U32, defv: A) -> A:
  match xs:
    case Nil{}:
      defv
    case Con{h, t}:
      list_get_u32_if(A, h, _ => list_get_u32_go(A, t, U32.sub(idx, 1), defv), U32.is_zero(idx))

def list_get_u32(-A: Data, xs: List<&2, A>, idx: U32, defv: A) -> A:
  list_get_u32_go(A, xs, idx, defv)

def list_take_if(-A: Data, h: A, rest: Unit -> List<&2, A>, z: Bool) -> List<&2, A>:
  match z:
    case True{}: Nil{}
    case False{}: Con{h, rest(Unit{})}

def list_take_u32(-A: Data, xs: List<&2, A>, +n: U32) -> List<&2, A>:
  match xs:
    case Nil{}:
      Nil{}
    case Con{h, t}:
      list_take_if(A, h, _ => list_take_u32(A, t, U32.sub(n, 1)), U32.is_zero(n))

def list_drop_if(-A: Data, h: A, +t: List<&2, A>, rest: Unit -> List<&2, A>, z: Bool) -> List<&2, A>:
  match z:
    case True{}: Con{h, t}
    case False{}: rest(Unit{})

def list_drop_u32(-A: Data, xs: List<&2, A>, +n: U32) -> List<&2, A>:
  match xs:
    case Nil{}:
      Nil{}
    case Con{h, +t}:
      list_drop_if(A, h, t, _ => list_drop_u32(A, t, U32.sub(n, 1)), U32.is_zero(n))

def list_rem_if(-A: Data, h: A, +t: List<&2, A>, rest: Unit -> List<&2, A>, z: Bool) -> List<&2, A>:
  match z:
    case True{}: t
    case False{}: Con{h, rest(Unit{})}

def list_remove_u32(-A: Data, xs: List<&2, A>, +idx: U32) -> List<&2, A>:
  match xs:
    case Nil{}:
      Nil{}
    case Con{h, +t}:
      list_rem_if(A, h, t, _ => list_remove_u32(A, t, U32.sub(idx, 1)), U32.is_zero(idx))

# Clean LCG tag-and-sort shuffle (zero mutual recursion, O(n log n) or O(n^2) on small decks)
type KItem<-A: Data> is Data:
  KPair{k: U32, v: A}

def tag_with_rng_cons(-A: Data, s2: U32, h: A, rest: U32 & List<&2, KItem<A>>) -> U32 & List<&2, KItem<A>>:
  (sf, ts) = rest
  (sf, Con{KPair{U32.shrn(s2, 8n), h}, ts})

def tag_with_rng(-A: Data, xs: List<&2, A>, seed: U32) -> U32 & List<&2, KItem<A>>:
  match xs:
    case Nil{}:
      (seed, Nil{})
    case Con{h, t}:
      +s2 = lcg_next(seed)
      tag_with_rng_cons(A, s2, h, tag_with_rng(A, t, s2))

def insert_keyed_if(-A: Data, +ki: U32, +vi: A, +kh: U32, +vh: A, +t: List<&2, KItem<A>>, rest: Unit -> List<&2, KItem<A>>, le: Bool) -> List<&2, KItem<A>>:
  match le:
    case True{}: Con{KPair{ki, vi}, Con{KPair{kh, vh}, t}}
    case False{}: Con{KPair{kh, vh}, rest(Unit{})}

def insert_keyed(-A: Data, sorted: List<&2, KItem<A>>, item: KItem<A>) -> List<&2, KItem<A>>:
  match sorted item:
    case Nil{} it:
      [it]
    case Con{KPair{+kh, +vh}, +t} KPair{+ki, +vi}:
      insert_keyed_if(A, ki, vi, kh, vh, t, _ => insert_keyed(A, t, KPair{ki, vi}), U32.is_le(ki, kh))

def sort_keyed(-A: Data, xs: List<&2, KItem<A>>) -> List<&2, KItem<A>>:
  match xs:
    case Nil{}:
      Nil{}
    case Con{h, t}:
      insert_keyed(A, sort_keyed(A, t), h)

def untag_list(-A: Data, xs: List<&2, KItem<A>>) -> List<&2, A>:
  match xs:
    case Nil{}:
      Nil{}
    case Con{KPair{_, v}, t}:
      Con{v, untag_list(A, t)}

def shuffle_finish(-A: Data, res: U32 & List<&2, KItem<A>>) -> U32 & List<&2, A>:
  (sf, tagged) = res
  (sf, untag_list(A, sort_keyed(A, tagged)))

def shuffle(-A: Data, xs: List<&2, A>, seed: U32, _defv: A) -> U32 & List<&2, A>:
  shuffle_finish(A, tag_with_rng(A, xs, seed))

# --- KV helpers ---
def kv_get_if(v: String, rest: Unit -> String, eq: Bool) -> String:
  match eq:
    case True{}: v
    case False{}: rest(Unit{})

def kv_get(kvs: List<&2, T.KV>, +key: String, defv: String) -> String:
  match kvs:
    case Nil{}:
      defv
    case Con{T.KVPair{k, v}, t}:
      kv_get_if(v, _ => kv_get(t, key, defv), String.eq(k, key))

def kv_read_u32(m: Maybe<&2, U32>, defv: U32) -> U32:
  match m:
    case None{}: defv
    case Some{n}: n

def kv_get_u32(kvs: List<&2, T.KV>, key: String, defv: U32) -> U32:
  kv_read_u32(U32.read(kv_get(kvs, key, "")), defv)

def kv_del_if(+k: String, v: String, rest: List<&2, T.KV>, eq: Bool) -> List<&2, T.KV>:
  match eq:
    case True{}: rest
    case False{}: Con{T.KVPair{k, v}, rest}

def kv_del(kvs: List<&2, T.KV>, +key: String) -> List<&2, T.KV>:
  match kvs:
    case Nil{}:
      Nil{}
    case Con{T.KVPair{+k, v}, t}:
      kv_del_if(k, v, kv_del(t, key), String.eq(k, key))

def kv_set(kvs: List<&2, T.KV>, +key: String, val: String) -> List<&2, T.KV>:
  Con{T.KVPair{key, val}, kv_del(kvs, key)}

def kv_set_u32(kvs: List<&2, T.KV>, key: String, val: U32) -> List<&2, T.KV>:
  kv_set(kvs, key, U32.show(val))

# --- Prompt helpers ---
def empty_prompt() -> T.PromptItem:
  T.PItem{"", "", "", "", "", "", "", ""}

def prompt_item_to_ref(p: T.PromptItem, idx: U32, p1: String, p2: String) -> T.PromptRef:
  match p:
    case T.PItem{_, en, es, sub_en, sub_es, ex_en, ex_es, tag}:
      T.PRef{idx, p1, p2, en, es, sub_en, sub_es, ex_en, ex_es, tag}

def filter_tag_if(p: T.PromptItem, rest: List<&2, T.PromptItem>, eq: Bool) -> List<&2, T.PromptItem>:
  match eq:
    case True{}: Con{p, rest}
    case False{}: rest

def filter_prompts_tag(xs: List<&2, T.PromptItem>, +tag: String) -> List<&2, T.PromptItem>:
  match xs:
    case Nil{}:
      Nil{}
    case Con{T.PItem{id, en, es, se, ss, ee, es2, +pt}, t}:
      filter_tag_if(T.PItem{id, en, es, se, ss, ee, es2, pt}, filter_prompts_tag(t, tag), String.eq(pt, tag))

def shuffle_prompts(xs: List<&2, T.PromptItem>, seed: U32) -> U32 & List<&2, T.PromptItem>:
  shuffle(T.PromptItem, xs, seed, empty_prompt())

def shuffle_entries(xs: List<&2, T.Entry>, seed: U32) -> U32 & List<&2, T.Entry>:
  shuffle(T.Entry, xs, seed, T.EntryRec{"", "", 0, "", "", 0, False{}})

def shuffle_strings(xs: List<&2, String>, seed: U32) -> U32 & List<&2, String>:
  shuffle(String, xs, seed, "")

# --- Player helpers ---
def empty_player() -> T.Player:
  T.PlayerRec{"", "", "", "star", "#ff5e7e", 0, False{}}

def find_player_if(p: T.Player, rest: Unit -> Maybe<&2, T.Player>, eq: Bool) -> Maybe<&2, T.Player>:
  match eq:
    case True{}: Some{p}
    case False{}: rest(Unit{})

def find_player(players: List<&2, T.Player>, +pid: String) -> Maybe<&2, T.Player>:
  match players:
    case Nil{}:
      None{}
    case Con{T.PlayerRec{+id, nm, tok, av, col, sc, vip}, t}:
      find_player_if(T.PlayerRec{id, nm, tok, av, col, sc, vip}, _ => find_player(t, pid), String.eq(id, pid))

def player_name_of(m: Maybe<&2, T.Player>) -> String:
  match m:
    case None{}: ""
    case Some{T.PlayerRec{_, nm, _, _, _, _, _}}: nm

def player_name(players: List<&2, T.Player>, pid: String) -> String:
  player_name_of(find_player(players, pid))

def player_vip_of(m: Maybe<&2, T.Player>) -> Bool:
  match m:
    case None{}: False{}
    case Some{T.PlayerRec{_, _, _, _, _, _, vip}}: vip

def player_is_vip(players: List<&2, T.Player>, pid: String) -> Bool:
  player_vip_of(find_player(players, pid))

def player_tok_of(m: Maybe<&2, T.Player>, tok: String) -> Bool:
  match m:
    case None{}: False{}
    case Some{T.PlayerRec{_, _, pt, _, _, _, _}}: String.eq(pt, tok)

def player_token_ok(players: List<&2, T.Player>, pid: String, tok: String) -> Bool:
  player_tok_of(find_player(players, pid), tok)

def add_score_if(+id: String, +nm: String, +tok: String, +av: String, +col: String, +sc: U32, +vip: Bool, +t: List<&2, T.Player>, +delta: U32, rest: Unit -> List<&2, T.Player>, eq: Bool) -> List<&2, T.Player>:
  match eq:
    case True{}: Con{T.PlayerRec{id, nm, tok, av, col, U32.add(sc, delta), vip}, t}
    case False{}: Con{T.PlayerRec{id, nm, tok, av, col, sc, vip}, rest(Unit{})}

def add_score(players: List<&2, T.Player>, +pid: String, +delta: U32) -> List<&2, T.Player>:
  match players:
    case Nil{}:
      Nil{}
    case Con{T.PlayerRec{+id, +nm, +tok, +av, +col, +sc, +vip}, +t}:
      add_score_if(id, nm, tok, av, col, sc, vip, t, delta, _ => add_score(t, pid, delta), String.eq(id, pid))

def reset_scores(players: List<&2, T.Player>) -> List<&2, T.Player>:
  match players:
    case Nil{}:
      Nil{}
    case Con{T.PlayerRec{id, nm, tok, av, col, _, vip}, t}:
      Con{T.PlayerRec{id, nm, tok, av, col, 0, vip}, reset_scores(t)}

def player_ids(players: List<&2, T.Player>) -> List<&2, String>:
  match players:
    case Nil{}:
      Nil{}
    case Con{T.PlayerRec{id, _, _, _, _, _, _}, t}:
      Con{id, player_ids(t)}

def players_count(players: List<&2, T.Player>) -> U32:
  list_len_u32(T.Player, players)

def player_json_basic(p: T.Player, submitted: Bool) -> String:
  match p:
    case T.PlayerRec{id, nm, _, av, col, sc, vip}:
      J.obj([
        J.field_str("id", id),
        J.field_str("name", nm),
        J.field_str("avatar", av),
        J.field_str("color", col),
        J.field_u32("score", sc),
        J.field_bool("is_vip", vip),
        J.field_bool("submitted", submitted)
      ])

# --- Entry & Vote helpers ---
def count_entries_slot(entries: List<&2, T.Entry>, +slot: U32, +acc: U32) -> U32:
  match entries:
    case Nil{}:
      acc
    case Con{T.EntryRec{_, _, s, _, _, _, _}, t}:
      count_entries_slot(t, slot, pick_u32(U32.is_eq(s, slot), U32.add(acc, 1), acc))

def entries_slot_if(e: T.Entry, rest: List<&2, T.Entry>, eq: Bool) -> List<&2, T.Entry>:
  match eq:
    case True{}: Con{e, rest}
    case False{}: rest

def entries_for_slot(entries: List<&2, T.Entry>, +slot: U32) -> List<&2, T.Entry>:
  match entries:
    case Nil{}:
      Nil{}
    case Con{T.EntryRec{id, owner, +s, txt, txt2, num, fl}, t}:
      entries_slot_if(T.EntryRec{id, owner, s, txt, txt2, num, fl}, entries_for_slot(t, slot), U32.is_eq(s, slot))

def bool_or_lazy(b: Bool, rest: Unit -> Bool) -> Bool:
  match b:
    case True{}: True{}
    case False{}: rest(Unit{})

def bool_and_lazy(b: Bool, rest: Unit -> Bool) -> Bool:
  match b:
    case True{}: rest(Unit{})
    case False{}: False{}

# --- Bounded fuzzy matching (Damerau-Levenshtein + substring) ---
def str_tail(s: String) -> String:
  match s:
    case SNil{}: SNil{}
    case SCon{_, t}: t

def is_adj_swap(+ca: U32, +cb: U32, ta: String, tb: String) -> Bool:
  match ta tb:
    case SCon{Chr{+ca2}, _} SCon{Chr{+cb2}, _}:
      Bool.and(U32.is_eq(ca, cb2), U32.is_eq(ca2, cb))
    case _ _:
      False{}

def edit_dist_le_go(fuel: Nat, +budget: U32, a: String, b: String) -> Bool:
  match fuel a b:
    case 0n _ _:
      False{}
    case 1n+_ SNil{} SNil{}:
      True{}
    case 1n+_ SNil{} bb:
      U32.is_le(str_len_u32(bb), budget)
    case 1n+_ aa SNil{}:
      U32.is_le(str_len_u32(aa), budget)
    case 1n+f SCon{Chr{+ca}, +ta} SCon{Chr{+cb}, +tb}:
      +fu = f
      +aa = {SCon{Chr{ca}, ta} : String}
      +bb = {SCon{Chr{cb}, tb} : String}
      +b1 = u32_sub_sat(budget, 1)
      if_lazy(Bool, U32.is_eq(ca, cb),
        _ => edit_dist_le_go(fu, budget, ta, tb),
        _ => if_lazy(Bool, U32.is_zero(budget),
          _ => False{},
          _ => bool_or_lazy(
            bool_and_lazy(is_adj_swap(ca, cb, ta, tb), _ => edit_dist_le_go(fu, b1, str_tail(ta), str_tail(tb))),
            _ => bool_or_lazy(
              edit_dist_le_go(fu, b1, ta, tb),
              _ => bool_or_lazy(
                edit_dist_le_go(fu, b1, ta, bb),
                _ => edit_dist_le_go(fu, b1, aa, tb))))))

def edit_dist_le(+budget: U32, +a: String, +b: String) -> Bool:
  +la = str_len_u32(a)
  +lb = str_len_u32(b)
  +diff = u32_abs_diff(la, lb)
  +fuel = U32.to_nat(u32_min(U32.add(U32.add(la, lb), 2), 96))
  if_lazy(Bool, U32.is_gt(diff, budget),
    _ => False{},
    _ => edit_dist_le_go(fuel, budget, a, b))

def str_contains_norm(hay: String, +needle: String) -> Bool:
  match hay:
    case SNil{}:
      String.is_empty(needle)
    case SCon{+c, +t}:
      +full = {SCon{c, t} : String}
      bool_or_lazy(String.starts_with(full, needle), _ => str_contains_norm(t, needle))

def fuzzy_match_norm(a: String, b: String) -> Bool:
  +na = strip_article(a)
  +nb = strip_article(b)
  +la = str_len_u32(na)
  +lb = str_len_u32(nb)
  +minl = u32_min(la, lb)
  +maxl = u32_max(la, lb)
  +budget = pick_u32(U32.is_lt(minl, 6), 1, 2)
  +sub_ok = Bool.and(U32.is_ge(minl, 5), U32.is_ge(U32.mul(minl, 2), maxl))
  if_lazy(Bool, Bool.or(U32.is_lt(la, 4), U32.is_lt(lb, 4)),
    _ => False{},
    _ => if_lazy(Bool, String.eq(na, nb),
      _ => False{},
      _ => bool_or_lazy(
        edit_dist_le(budget, na, nb),
        _ => bool_and_lazy(sub_ok, _ =>
          bool_or_lazy(str_contains_norm(nb, na), _ => str_contains_norm(na, nb))))))

def has_entry_owner_slot(entries: List<&2, T.Entry>, +owner: String, +slot: U32) -> Bool:
  match entries:
    case Nil{}:
      False{}
    case Con{T.EntryRec{_, ow, s, _, _, _, _}, t}:
      bool_or_lazy(Bool.and(U32.is_eq(s, slot), String.eq(ow, owner)), _ => has_entry_owner_slot(t, owner, slot))

def find_entry_if(e: T.Entry, rest: Unit -> Maybe<&2, T.Entry>, eq: Bool) -> Maybe<&2, T.Entry>:
  match eq:
    case True{}: Some{e}
    case False{}: rest(Unit{})

def find_entry_owner_slot(entries: List<&2, T.Entry>, +owner: String, +slot: U32) -> Maybe<&2, T.Entry>:
  match entries:
    case Nil{}:
      None{}
    case Con{T.EntryRec{id, +ow, +s, txt, txt2, num, fl}, t}:
      hit = Bool.and(U32.is_eq(s, slot), String.eq(ow, owner))
      find_entry_if(T.EntryRec{id, ow, s, txt, txt2, num, fl}, _ => find_entry_owner_slot(t, owner, slot), hit)

def find_entry_by_id(entries: List<&2, T.Entry>, +eid: String) -> Maybe<&2, T.Entry>:
  match entries:
    case Nil{}:
      None{}
    case Con{T.EntryRec{+id, ow, s, txt, txt2, num, fl}, t}:
      find_entry_if(T.EntryRec{id, ow, s, txt, txt2, num, fl}, _ => find_entry_by_id(t, eid), String.eq(id, eid))

def replace_entry_if(old_e: T.Entry, new_e: T.Entry, +t: List<&2, T.Entry>, rest: Unit -> List<&2, T.Entry>, hit: Bool) -> List<&2, T.Entry>:
  match hit:
    case True{}: Con{new_e, t}
    case False{}: Con{old_e, rest(Unit{})}

def replace_entry_by_owner_slot(entries: List<&2, T.Entry>, +owner: String, +slot: U32, +new_e: T.Entry) -> List<&2, T.Entry>:
  match entries:
    case Nil{}:
      [new_e]
    case Con{T.EntryRec{id, +ow, +s, txt, txt2, num, fl}, +t}:
      hit = Bool.and(U32.is_eq(s, slot), String.eq(ow, owner))
      replace_entry_if(T.EntryRec{id, ow, s, txt, txt2, num, fl}, new_e, t, _ => replace_entry_by_owner_slot(t, owner, slot, new_e), hit)

def has_voted_slot(votes: List<&2, T.VoteRec>, +voter: String, +slot: U32) -> Bool:
  match votes:
    case Nil{}:
      False{}
    case Con{T.VoteItem{v, s, _, _}, t}:
      bool_or_lazy(Bool.and(U32.is_eq(s, slot), String.eq(v, voter)), _ => has_voted_slot(t, voter, slot))

def votes_slot_if(v: T.VoteRec, rest: List<&2, T.VoteRec>, eq: Bool) -> List<&2, T.VoteRec>:
  match eq:
    case True{}: Con{v, rest}
    case False{}: rest

def votes_for_slot(votes: List<&2, T.VoteRec>, +slot: U32) -> List<&2, T.VoteRec>:
  match votes:
    case Nil{}:
      Nil{}
    case Con{T.VoteItem{v, +s, ch, num}, t}:
      votes_slot_if(T.VoteItem{v, s, ch, num}, votes_for_slot(t, slot), U32.is_eq(s, slot))

def count_votes_choice(votes: List<&2, T.VoteRec>, +slot: U32, +choice: String, +acc: U32) -> U32:
  match votes:
    case Nil{}:
      acc
    case Con{T.VoteItem{_, s, ch, _}, t}:
      hit = Bool.and(U32.is_eq(s, slot), String.eq(ch, choice))
      count_votes_choice(t, slot, choice, pick_u32(hit, U32.add(acc, 1), acc))

def count_votes_slot(votes: List<&2, T.VoteRec>, +slot: U32, +acc: U32) -> U32:
  match votes:
    case Nil{}:
      acc
    case Con{T.VoteItem{_, s, _, _}, t}:
      count_votes_slot(t, slot, pick_u32(U32.is_eq(s, slot), U32.add(acc, 1), acc))

def find_prompt_if(p: T.PromptRef, rest: Unit -> Maybe<&2, T.PromptRef>, eq: Bool) -> Maybe<&2, T.PromptRef>:
  match eq:
    case True{}: Some{p}
    case False{}: rest(Unit{})

def find_prompt_idx(prompts: List<&2, T.PromptRef>, +idx: U32) -> Maybe<&2, T.PromptRef>:
  match prompts:
    case Nil{}:
      None{}
    case Con{T.PRef{+i, p1, p2, en, es, se, ss, ee, es2, tag}, t}:
      find_prompt_if(T.PRef{i, p1, p2, en, es, se, ss, ee, es2, tag}, _ => find_prompt_idx(t, idx), U32.is_eq(i, idx))

# --- Universal scoreboard / gameover JSON ---
def score_le(a: T.Player, b: T.Player) -> Bool:
  match a b:
    case T.PlayerRec{_, _, _, _, _, sa, _} T.PlayerRec{_, _, _, _, _, sb, _}:
      U32.is_ge(sa, sb)

def sort_players_desc(players: List<&2, T.Player>) -> List<&2, T.Player>:
  List.sort(~T.Player, ~(a => b => score_le(a, b)), players)

def first_player_name(ps: List<&2, T.Player>) -> String:
  match ps:
    case Nil{}: ""
    case Con{T.PlayerRec{_, nm, _, _, _, _, _}, _}: nm

def standings_json_go(ps: List<&2, T.Player>, +rank: U32) -> List<&2, String>:
  match ps:
    case Nil{}:
      Nil{}
    case Con{T.PlayerRec{id, nm, _, av, col, sc, _}, t}:
      item = J.obj([
        J.field_str("id", id),
        J.field_str("name", nm),
        J.field_str("avatar", av),
        J.field_str("color", col),
        J.field_u32("score", sc),
        J.field_u32("rank", rank)
      ])
      Con{item, standings_json_go(t, U32.add(rank, 1))}

def render_scoreboard(players: List<&2, T.Player>, title: String, extra_note: String) -> String:
  +sorted = sort_players_desc(players)
  winner = first_player_name(sorted)
  J.obj([
    J.field_str("title", title),
    J.field_str("winner_name", winner),
    J.field("standings", J.arr(standings_json_go(sorted, 1))),
    J.field_str("extra_note", extra_note)
  ])

def ok_step(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32) -> T.GameStep:
  T.GStep{True{}, "", "", "", state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, True{}}

def noop_step(state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32) -> T.GameStep:
  T.GStep{True{}, "", "", "", state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, False{}}

def err_step(code: String, msg_en: String, msg_es: String, state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32) -> T.GameStep:
  T.GStep{False{}, code, msg_en, msg_es, state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, False{}}
