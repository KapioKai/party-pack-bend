# src/json.bend — JSON wrapper over ezjson with UTF-8-safe encoding helpers
import Base
import 0x81c67699424929b5c44cd8577e18117f/main.bend as Ez
import 0x81c67699424929b5c44cd8577e18117f/src/value.bend as EzV

type JVal is Data:
  JNone{}
  JWrap{v: EzV.Json}

def parse_go(r: Maybe<&2, EzV.Json>) -> JVal:
  match r:
    case None{}:
      JNone{}
    case Some{v}:
      JWrap{v}

def parse(s: String) -> JVal:
  parse_go(Ez.parse(s))

def is_ok(j: JVal) -> Bool:
  match j:
    case JNone{}:
      False{}
    case JWrap{_}:
      True{}

def get(j: JVal, key: String) -> JVal:
  match j:
    case JNone{}:
      JNone{}
    case JWrap{v}:
      JWrap{Ez.get(v, key)}

def has(j: JVal, key: String) -> Bool:
  match j:
    case JNone{}:
      False{}
    case JWrap{v}:
      Ez.has(v, key)

def len(j: JVal) -> U32:
  match j:
    case JNone{}:
      0
    case JWrap{v}:
      Ez.len(v)

def at(j: JVal, idx: U32) -> JVal:
  match j:
    case JNone{}:
      JNone{}
    case JWrap{v}:
      JWrap{Ez.at(v, idx)}

def unwrap_str(m: Maybe<&2, String>, defv: String) -> String:
  match m:
    case None{}:
      defv
    case Some{s}:
      s

def as_str(j: JVal, defv: String) -> String:
  match j:
    case JNone{}:
      defv
    case JWrap{v}:
      unwrap_str(Ez.as_str(v), defv)

def unwrap_u32(m: Maybe<&2, U32>, defv: U32) -> U32:
  match m:
    case None{}:
      defv
    case Some{n}:
      n

def as_u32(j: JVal, defv: U32) -> U32:
  match j:
    case JNone{}:
      defv
    case JWrap{v}:
      unwrap_u32(Ez.as_u32(v), defv)

def unwrap_bool(m: Maybe<&2, Bool>, defv: Bool) -> Bool:
  match m:
    case None{}:
      defv
    case Some{b}:
      b

def as_bool(j: JVal, defv: Bool) -> Bool:
  match j:
    case JNone{}:
      defv
    case JWrap{v}:
      unwrap_bool(Ez.as_bool(v), defv)

def get_str(j: JVal, key: String, defv: String) -> String:
  as_str(get(j, key), defv)

def get_u32(j: JVal, key: String, defv: U32) -> U32:
  as_u32(get(j, key), defv)

def get_bool(j: JVal, key: String, defv: Bool) -> Bool:
  as_bool(get(j, key), defv)

def get_obj(j: JVal, key: String) -> JVal:
  get(j, key)

def jcons_to_list_go(cells: EzV.Json, acc: List<&2, JVal>) -> List<&2, JVal>:
  match cells:
    case EzV.JCons{h, t}:
      jcons_to_list_go(t, Con{JWrap{h}, acc})
    case _:
      List.reverse(&2, JVal, acc)

def to_list_v(v: EzV.Json) -> List<&2, JVal>:
  match v:
    case EzV.JArr{items}:
      jcons_to_list_go(items, Nil{})
    case _:
      Nil{}

def to_list(j: JVal) -> List<&2, JVal>:
  match j:
    case JNone{}:
      Nil{}
    case JWrap{v}:
      to_list_v(v)

def get_arr(j: JVal, key: String) -> List<&2, JVal>:
  to_list(get(j, key))

# Fast JSON string escaping preserving valid UTF-8 characters (es-MX accents & emojis)
def hex_digit_if(lt: Bool, n: U32) -> Char:
  match lt:
    case True{}:
      Chr{U32.add(48, n)}
    case False{}:
      Chr{U32.add(87, n)}

def hex_digit(+n: U32) -> Char:
  hex_digit_if(U32.is_lt(n, 10), n)

def escape_ctrl_if(lt: Bool, +c: U32, rest: String) -> String:
  match lt:
    case True{}:
      hi = U32.and(U32.shrn(c, 4n), 15)
      lo = U32.and(c, 15)
      SCon{Chr{92}, SCon{Chr{117}, SCon{Chr{48}, SCon{Chr{48}, SCon{hex_digit(hi), SCon{hex_digit(lo), rest}}}}}}
    case False{}:
      SCon{Chr{c}, rest}

def escape_ctrl(+code: U32, rest: String) -> String:
  escape_ctrl_if(U32.is_lt(code, 32), code, rest)

def escape_char(+code: U32, rest: String) -> String:
  match code:
    case 34:
      SCon{Chr{92}, SCon{Chr{34}, rest}}
    case 92:
      SCon{Chr{92}, SCon{Chr{92}, rest}}
    case 8:
      SCon{Chr{92}, SCon{Chr{98}, rest}}
    case 12:
      SCon{Chr{92}, SCon{Chr{102}, rest}}
    case 10:
      SCon{Chr{92}, SCon{Chr{110}, rest}}
    case 13:
      SCon{Chr{92}, SCon{Chr{114}, rest}}
    case 9:
      SCon{Chr{92}, SCon{Chr{116}, rest}}
    case c:
      escape_ctrl(c, rest)

def escape(s: String) -> String:
  match s:
    case SNil{}:
      SNil{}
    case SCon{Chr{code}, t}:
      escape_char(code, escape(t))

def str(s: String) -> String:
  "\"" ++ escape(s) ++ "\""

def u32(n: U32) -> String:
  U32.show(n)

def bool_s(b: Bool) -> String:
  match b:
    case True{}:
      "true"
    case False{}:
      "false"

def null_s() -> String:
  "null"

def field(k: String, raw_val: String) -> String:
  str(k) ++ ":" ++ raw_val

def field_str(k: String, v: String) -> String:
  str(k) ++ ":" ++ str(v)

def field_u32(k: String, v: U32) -> String:
  str(k) ++ ":" ++ U32.show(v)

def field_bool(k: String, v: Bool) -> String:
  str(k) ++ ":" ++ bool_s(v)

def join_comma(xs: List<&2, String>) -> String:
  match xs:
    case Nil{}:
      ""
    case Con{h, Nil{}}:
      h
    case Con{h, t}:
      h ++ "," ++ join_comma(t)

def arr(items: List<&2, String>) -> String:
  "[" ++ join_comma(items) ++ "]"

def obj(pairs: List<&2, String>) -> String:
  "{" ++ join_comma(pairs) ++ "}"

def quote_list(items: List<&2, String>) -> List<&2, String>:
  match items:
    case Nil{}:
      Nil{}
    case Con{h, t}:
      Con{str(h), quote_list(t)}

def str_list(items: List<&2, String>) -> String:
  arr(quote_list(items))
