function word_to_u32(w) {
  let x = 0;
  for (let i = 0; w.$ === "WCon"; i++) {
    x |= Number(w.head) << i;
    w = w.tail;
  }
  return x >>> 0;
}

function u32_to_word(x) {
  let w = {$: "WNil"};
  for (let i = 31; i >= 0; i--) {
    w = {$: "WCon", head: ((x >>> i) & 1) === 1, tail: w};
  }
  return w;
}

function cmp_new(a, b) {
  return {$: a < b ? "LT" : a === b ? "EQ" : "GT"};
}

function tup_new(a, b) {
  return {$: "Tuple", fst: a, snd: b};
}

function nat_divmod(a, b) {
  return tup_new(b && Math.trunc(a / b), b ? a % b : a);
}

function nat_chk(n) {
  if (n > 281474976710655) {
    throw "bend: a Nat past the largest immediate 2^48-1";
  }
  return n;
}

function nat_in(n) {
  if (!Number.isInteger(n) || n < 0 || n > 2 ** 53) {
    throw "bend: expected a Nat host number: an integer from 0 to 2^53";
  }
  return n;
}

function f32_show(x) {
  let s = "nan";
  for (let p = 1; x === x && p <= 9 && f32_round(s) !== x; p += 1) {
    s = String(Number(x.toExponential(p - 1)));
  }
  return (Object.is(x, -0) ? "-0" : s).replace("Infinity", "inf");
}

function f32_bits(x) {
  return new Uint32Array(new Float32Array([x]).buffer)[0];
}

function f32_from_bits(u) {
  return new Float32Array(new Uint32Array([u]).buffer)[0];
}

function f32_read(s) {
  const re = /^[\t\n\v\f\r ]*[+-]?((\d+(?:\.\d*)?|\.\d+)(e[+-]?\d+)?|inf(inity)?|nan)$/i;
  return re.test(s) ? {$: "Some", value: f32_round(
    s.replace(/inf\w*/i, "Infinity"))} : {$: "None"};
}

const f32_round = function f32_round(s) {
  const d = Number(s);
  const a = Math.abs(d);
  const f = Math.fround(a);
  const g = 2 * a - Math.min(f, 2 ** 128);
  if (g === f || Math.fround(g) !== g || g === Infinity) {
    return Math.sign(d) * f;
  }
  let k = 0;
  while (a * 2 ** k % 1 !== 0) {
    k += 1;
  }
  const [, i, r, e] = /(\d*)\.?(\d*)(?:e([+-]?\d+))?$/i.exec(s);
  const n = Number(e ?? 0) - r.length;
  const x = BigInt(i + r) * 2n ** BigInt(k) * 10n ** BigInt(Math.max(n, 0));
  const y = BigInt(a * 2 ** k) * 10n ** BigInt(Math.max(-n, 0));
  return Math.sign(d) * (x === y || x > y !== g > f ? f : g);
};

const char_new = function char_new(c) {
  return c < 55296 || c >= 57344 && c <= 1114111 ? String.fromCodePoint(c) : String.fromCharCode(56320, c >>> 22, c >>> 11 & 2047, c & 2047);
};

function char_len(s, at = 0) {
  return s[at] === "\uDC00" ? 4 : s.codePointAt(at) > 0xFFFF ? 2 : 1;
}

function char_code(s) {
  return s.length < 4 ? s.codePointAt(0)
    : (s.charCodeAt(1) << 22 | s.charCodeAt(2) << 11 | s.charCodeAt(3)) >>> 0;
}

function string_contains(s, p) {
  // A match starts at a Char, not inside a packed U32 code.
  for (let at = 0; at <= s.length; at += char_len(s, at)) {
    if (s.startsWith(p, at)) {
      return true;
    }
  }
  return false;
}

function str_out(s) {
  return s.replace(/\uDC00[^]{3}/gu, "\uFFFD");
}

function str_in(s) {
  return s.replace(/\p{Cs}/gu, "\uFFFD");
}

// Array
// =====

function array_new(d, v, lgs) {
  if (d > 31 - lgs) {
    throw "bend: an array past the deepest block class 31 (depth + log2 words per cell)";
  }
  return Array(2 ** d).fill(v);
}

function array_node(a, b) {
  if (a.length !== b.length) {
    throw "bend: runtime fail-stop";
  }
  return a.concat(b);
}

function array_rmw(a, i, f) {
  const old = a[i %= a.length];
  a[i] = f(old);
  return tup_new(a, old);
}

// Run
// ===

function run_tail(f, x) {
  return {$: "$JMP", f: f.j?.f === f ? f.j : f, x};
}

function run_clo(j) {
  const f = (x) => run_loop(j(x));
  f.j = j;
  j.f = f;
  return f;
}

function run_loop(r) {
  while (r !== null && typeof r === "object" && r.$ === "$JMP") {
    r = r.f(r.x);
  }
  return r;
}

function run_lib(f, n) {
  return (...a) => a.length < n ? run_lib((...b) => f(...a, ...b), n - a.length)
    : run_loop(f(...a));
}

// Effect
// ======

const $0eff = Object.create(null);
const io_file_append = new Set();

function io_eff(k, run) {
  if (arguments.length > 2) {
    throw new Error("bend: " + k + " takes no need: an effect that waits parks itself");
  }
  if (k in $0eff) {
    throw new Error("bend: two effects register " + k);
  }
  $0eff[k] = run;
}
// Program
// =======

function $0x81c67699424929b5c44cd8577e18117f_src_lazy_stop(_cond_0, _val_0, _rest_0) {
  if (_cond_0) {
    return _val_0;
  } else {
    return run_tail(_rest_0, {$: "Unit"});
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_span_str(_src_0, _nn_0, _zero_0) {
  if (_src_0 === "") {
    if (_zero_0) {
      return "";
    } else {
      return "";
    }
  } else {
    const _h_0 = _src_0.slice(0, char_len(_src_0));
    const _t_0 = _src_0.slice(char_len(_src_0));
    if (_zero_0) {
      return "";
    } else {
      const _x_0 = ((_nn_0 - 1) >>> 0);
      return (_h_0 + $$0x81c67699424929b5c44cd8577e18117f_src_value_span_str(_t_0, ((_nn_0 - 1) >>> 0), (_x_0 === 0)));
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_span_eq_go($0, $1, $2, $3, $4) {
  for (;;) {
    {
      const _src_0 = $0;
      const _same_0 = $1;
      const _zero_0 = $2;
      const _key_0 = $3;
      const _nn_0 = $4;
      if (_src_0 !== "") {
        const _a_0 = _src_0.slice(0, char_len(_src_0));
        const _as_0 = _src_0.slice(char_len(_src_0));
        if (!_same_0) {
          return false;
        } else {
          if (_zero_0) {
            if (_key_0 === "") {
              return true;
            } else {
              return false;
            }
          } else {
            if (_key_0 !== "") {
              const _b_0 = _key_0.slice(0, char_len(_key_0));
              const _bs_0 = _key_0.slice(char_len(_key_0));
              const _x_0 = ((_nn_0 - 1) >>> 0);
              $0 = _as_0;
              $1 = $$Char_is_eq(_a_0, _b_0);
              $2 = (_x_0 === 0);
              $3 = _bs_0;
              $4 = ((_nn_0 - 1) >>> 0);
              continue;
            } else {
              return false;
            }
          }
        }
      } else {
        if (!_same_0) {
          return false;
        } else {
          if (_zero_0) {
            if (_key_0 === "") {
              return true;
            } else {
              return false;
            }
          } else {
            if (_key_0 === "") {
              return true;
            } else {
              return false;
            }
          }
        }
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_span_eq(_src_0, _nn_0, _key_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_span_eq_go(_src_0, true, (_nn_0 === 0), _key_0, _nn_0);
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_reverse($0, $1) {
  for (;;) {
    {
      const _cells_0 = $0;
      const _acc_0 = $1;
      if (_cells_0.$ === "JCons") {
        const _h_0 = _cells_0["head"];
        const _t_0 = _cells_0["tail"];
        $0 = _t_0;
        $1 = {$: "JCons", "head": _h_0, "tail": _acc_0};
        continue;
      } else if (_cells_0.$ === "JPair") {
        const _k_0 = _cells_0["key"];
        const _v_0 = _cells_0["val"];
        const _r_0 = _cells_0["rest"];
        $0 = _r_0;
        $1 = {$: "JPair", "key": _k_0, "val": _v_0, "rest": _acc_0};
        continue;
      } else if (_cells_0.$ === "JBind") {
        const _src_0 = _cells_0["src"];
        const _n_0 = _cells_0["n"];
        const _v_1 = _cells_0["val"];
        const _r_1 = _cells_0["rest"];
        $0 = _r_1;
        $1 = {$: "JBind", "src": _src_0, "n": _n_0, "val": _v_1, "rest": _acc_0};
        continue;
      } else {
        return _acc_0;
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_arr_go(_items_0) {
  if (_items_0.$ === "Nil") {
    return {$: "JNil"};
  } else {
    const _h_0 = _items_0["head"];
    const _t_0 = _items_0["tail"];
    return {$: "JCons", "head": _h_0, "tail": $$0x81c67699424929b5c44cd8577e18117f_src_value_arr_go(_t_0)};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_arr(_items_0) {
  return {$: "JArr", "items": $$0x81c67699424929b5c44cd8577e18117f_src_value_arr_go(_items_0)};
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_obj_go(_pairs_0) {
  if (_pairs_0.$ === "Nil") {
    return {$: "JNil"};
  } else {
    const _t_0 = _pairs_0["head"];
    const _k_0 = _t_0["fst"];
    const _v_0 = _t_0["snd"];
    const _t_1 = _pairs_0["tail"];
    return {$: "JPair", "key": _k_0, "val": _v_0, "rest": $$0x81c67699424929b5c44cd8577e18117f_src_value_obj_go(_t_1)};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_obj(_pairs_0) {
  return {$: "JObj", "pairs": $$0x81c67699424929b5c44cd8577e18117f_src_value_obj_go(_pairs_0)};
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_null() {
  return {$: "JNull"};
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_bool(_flag_0) {
  return {$: "JBool", "b": _flag_0};
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_str(_txt_0) {
  return {$: "JStr", "s": _txt_0};
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_go(_raw_0, _ok_0) {
  if (_ok_0) {
    return {$: "JNum", "raw": _raw_0};
  } else {
    return {$: "JNull"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_digit(_cp_0) {
  return $Bool_and((_cp_0 >= 48), (_cp_0 <= 57));
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_expmark(_cp_0) {
  const _x_0 = (_cp_0 === 101);
  const _x_1 = (_cp_0 === 69);
  return (_x_0 || _x_1);
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_lead(_cp_0) {
  return $Bool_and((_cp_0 >= 49), (_cp_0 <= 57));
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_lead(_ok_0) {
  if (_ok_0) {
    return {$: "NDig"};
  } else {
    return {$: "NBad"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_int_go(_cp_0, _zero_0) {
  if (_zero_0) {
    return {$: "NZero"};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_lead($$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_lead(_cp_0));
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_int(_cp_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_int_go(_cp_0, (_cp_0 === 48));
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_start_go(_cp_0, _minus_0) {
  if (_minus_0) {
    return {$: "NInt"};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_int(_cp_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_start(_cp_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_start_go(_cp_0, (_cp_0 === 45));
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_mark_go(_mark_0) {
  if (_mark_0) {
    return {$: "NExp"};
  } else {
    return {$: "NBad"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_mark(_cp_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_mark_go($$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_expmark(_cp_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_body_digit(_more_0) {
  if (_more_0) {
    return {$: "NDig"};
  } else {
    return {$: "NBad"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_body_other_go(_cp_0, _dot_0) {
  if (_dot_0) {
    return {$: "NDot"};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_mark(_cp_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_body_other(_cp_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_body_other_go(_cp_0, (_cp_0 === 46));
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_body_go(_cp_0, _more_0, _digit_0) {
  if (_digit_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_body_digit(_more_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_body_other(_cp_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_body(_cp_0, _more_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_body_go(_cp_0, _more_0, $$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_digit(_cp_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_frac_other(_cp_0, _have_0) {
  if (_have_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_mark(_cp_0);
  } else {
    return {$: "NBad"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_frac_go(_cp_0, _have_0, _digit_0) {
  if (_digit_0) {
    return {$: "NFrac"};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_frac_other(_cp_0, _have_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_frac(_cp_0, _have_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_frac_go(_cp_0, _have_0, $$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_digit(_cp_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_expd_go(_digit_0) {
  if (_digit_0) {
    return {$: "NExpD"};
  } else {
    return {$: "NBad"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_expd(_cp_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_expd_go($$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_digit(_cp_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_exps_minus_go(_cp_0, _minus_0) {
  if (_minus_0) {
    return {$: "NExpN"};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_expd(_cp_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_exps_minus(_cp_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_exps_minus_go(_cp_0, (_cp_0 === 45));
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_exps_go(_cp_0, _plus_0) {
  if (_plus_0) {
    return {$: "NExpN"};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_exps_minus(_cp_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_exps(_cp_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_exps_go(_cp_0, (_cp_0 === 43));
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step(_st_0, _cp_0) {
  if (_st_0.$ === "NStart") {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_start(_cp_0);
  } else if (_st_0.$ === "NInt") {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_int(_cp_0);
  } else if (_st_0.$ === "NZero") {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_body(_cp_0, false);
  } else if (_st_0.$ === "NDig") {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_body(_cp_0, true);
  } else if (_st_0.$ === "NDot") {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_frac(_cp_0, false);
  } else if (_st_0.$ === "NFrac") {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_frac(_cp_0, true);
  } else if (_st_0.$ === "NExp") {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_exps(_cp_0);
  } else if (_st_0.$ === "NExpN") {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_expd(_cp_0);
  } else if (_st_0.$ === "NExpD") {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_expd(_cp_0);
  } else {
    return {$: "NBad"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_done(_st_0) {
  if (_st_0.$ === "NZero") {
    return true;
  } else if (_st_0.$ === "NDig") {
    return true;
  } else if (_st_0.$ === "NFrac") {
    return true;
  } else if (_st_0.$ === "NExpD") {
    return true;
  } else {
    return false;
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_go($0, $1) {
  for (;;) {
    {
      const _cs_0 = $0;
      const _st_0 = $1;
      if (_cs_0.$ === "Nil") {
        return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_done(_st_0);
      } else {
        const _c_0 = _cs_0["head"];
        const _t_0 = _cs_0["tail"];
        $0 = _t_0;
        $1 = $$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step(_st_0, $$Char_to_u32(_c_0));
        continue;
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok(_txt_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_go($$String_to_list(_txt_0), {$: "NStart"});
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_num(_raw_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_num_go(_raw_0, $$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok(_raw_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_find_eq_go($0, $1, $2) {
  for (;;) {
    {
      const _left_0 = $0;
      const _right_0 = $1;
      const _same_0 = $2;
      if (_left_0 === "") {
        if (_right_0 === "") {
          if (_same_0) {
            return true;
          } else {
            return false;
          }
        } else {
          return false;
        }
      } else {
        const _x_0 = _left_0.slice(0, char_len(_left_0));
        const _xs_0 = _left_0.slice(char_len(_left_0));
        if (_right_0 !== "") {
          const _y_0 = _right_0.slice(0, char_len(_right_0));
          const _ys_0 = _right_0.slice(char_len(_right_0));
          if (_same_0) {
            $0 = _xs_0;
            $1 = _ys_0;
            $2 = $$Char_is_eq(_x_0, _y_0);
            continue;
          } else {
            return false;
          }
        } else {
          return false;
        }
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_find_eq(_lhs_0, _rhs_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_find_eq_go(_lhs_0, _rhs_0, true);
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_find_at($0, $1, $2, $3) {
  for (;;) {
    {
      const _rest_0 = $0;
      const _key_0 = $1;
      const _eq_0 = $2;
      const _vv_0 = $3;
      if (_rest_0.$ === "JPair") {
        const _k2_0 = _rest_0["key"];
        const _v2_0 = _rest_0["val"];
        const _r2_0 = _rest_0["rest"];
        if (_eq_0) {
          return _vv_0;
        } else {
          $0 = _r2_0;
          $1 = _key_0;
          $2 = $$0x81c67699424929b5c44cd8577e18117f_src_value_find_eq(_k2_0, _key_0);
          $3 = _v2_0;
          continue;
        }
      } else if (_rest_0.$ === "JBind") {
        const _src_0 = _rest_0["src"];
        const _n_0 = _rest_0["n"];
        const _v2_1 = _rest_0["val"];
        const _r2_1 = _rest_0["rest"];
        if (_eq_0) {
          return _vv_0;
        } else {
          $0 = _r2_1;
          $1 = _key_0;
          $2 = $$0x81c67699424929b5c44cd8577e18117f_src_value_span_eq(_src_0, _n_0, _key_0);
          $3 = _v2_1;
          continue;
        }
      } else {
        if (_eq_0) {
          return _vv_0;
        } else {
          return {$: "JNull"};
        }
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_find(_cells_0, _key_0) {
  if (_cells_0.$ === "JPair") {
    const _k_0 = _cells_0["key"];
    const _v_0 = _cells_0["val"];
    const _r_0 = _cells_0["rest"];
    return $0x81c67699424929b5c44cd8577e18117f_src_value_find_at(_r_0, _key_0, $$0x81c67699424929b5c44cd8577e18117f_src_value_find_eq(_k_0, _key_0), _v_0);
  } else if (_cells_0.$ === "JBind") {
    const _src_0 = _cells_0["src"];
    const _n_0 = _cells_0["n"];
    const _v_1 = _cells_0["val"];
    const _r_1 = _cells_0["rest"];
    return $0x81c67699424929b5c44cd8577e18117f_src_value_find_at(_r_1, _key_0, $$0x81c67699424929b5c44cd8577e18117f_src_value_span_eq(_src_0, _n_0, _key_0), _v_1);
  } else {
    return {$: "JNull"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_get(_val_0, _key_0) {
  if (_val_0.$ === "JObj") {
    const _pairs_0 = _val_0["pairs"];
    return $0x81c67699424929b5c44cd8577e18117f_src_value_find(_pairs_0, _key_0);
  } else {
    return {$: "JNull"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_at_go(_cells_0, _idx_0) {
  if (_cells_0.$ === "JCons") {
    const _h_0 = _cells_0["head"];
    const _t_0 = _cells_0["tail"];
    return $0x81c67699424929b5c44cd8577e18117f_src_lazy_stop((_idx_0 === 0), _h_0, run_clo($0x81c67699424929b5c44cd8577e18117f_src_value_at_go_c0(_t_0,_idx_0)));
  } else {
    return {$: "JNull"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_at_go_c0(_t_0,_idx_0) {
  return (_x_0) => {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_at_go(_t_0, ((_idx_0 - 1) >>> 0));
  }
}
function $0x81c67699424929b5c44cd8577e18117f_src_value_at(_val_0, _idx_0) {
  if (_val_0.$ === "JArr") {
    const _items_0 = _val_0["items"];
    return $0x81c67699424929b5c44cd8577e18117f_src_value_at_go(_items_0, _idx_0);
  } else {
    return {$: "JNull"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_wf_go($0, $1) {
  for (;;) {
    {
      const _val_0 = $0;
      const _shape_0 = $1;
      if (_val_0.$ === "JNull") {
        if (_shape_0.$ === "WVal") {
          return true;
        } else {
          return false;
        }
      } else if (_val_0.$ === "JBool") {
        if (_shape_0.$ === "WVal") {
          return true;
        } else {
          return false;
        }
      } else if (_val_0.$ === "JNum") {
        const _raw_0 = _val_0["raw"];
        if (_shape_0.$ === "WVal") {
          return $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok(_raw_0);
        } else {
          return false;
        }
      } else if (_val_0.$ === "JStr") {
        if (_shape_0.$ === "WVal") {
          return true;
        } else {
          return false;
        }
      } else if (_val_0.$ === "JSpan") {
        if (_shape_0.$ === "WVal") {
          return true;
        } else {
          return false;
        }
      } else if (_val_0.$ === "JArr") {
        const _items_0 = _val_0["items"];
        if (_shape_0.$ === "WVal") {
          $0 = _items_0;
          $1 = {$: "WArr"};
          continue;
        } else {
          return false;
        }
      } else if (_val_0.$ === "JObj") {
        const _pairs_0 = _val_0["pairs"];
        if (_shape_0.$ === "WVal") {
          $0 = _pairs_0;
          $1 = {$: "WObj"};
          continue;
        } else {
          return false;
        }
      } else if (_val_0.$ === "JNil") {
        if (_shape_0.$ === "WArr") {
          return true;
        } else if (_shape_0.$ === "WObj") {
          return true;
        } else {
          return false;
        }
      } else if (_val_0.$ === "JCons") {
        const _hd_0 = _val_0["head"];
        const _tl_0 = _val_0["tail"];
        if (_shape_0.$ === "WArr") {
          return $0x81c67699424929b5c44cd8577e18117f_src_lazy_stop($$Bool_not($$0x81c67699424929b5c44cd8577e18117f_src_value_wf_go(_hd_0, {$: "WVal"})), false, run_clo($0x81c67699424929b5c44cd8577e18117f_src_value_wf_go_c0(_tl_0)));
        } else {
          return false;
        }
      } else if (_val_0.$ === "JPair") {
        const _vv_0 = _val_0["val"];
        const _rr_0 = _val_0["rest"];
        if (_shape_0.$ === "WObj") {
          return $0x81c67699424929b5c44cd8577e18117f_src_lazy_stop($$Bool_not($$0x81c67699424929b5c44cd8577e18117f_src_value_wf_go(_vv_0, {$: "WVal"})), false, run_clo($0x81c67699424929b5c44cd8577e18117f_src_value_wf_go_c1(_rr_0)));
        } else {
          return false;
        }
      } else {
        const _vv_1 = _val_0["val"];
        const _rr_1 = _val_0["rest"];
        if (_shape_0.$ === "WObj") {
          return $0x81c67699424929b5c44cd8577e18117f_src_lazy_stop($$Bool_not($$0x81c67699424929b5c44cd8577e18117f_src_value_wf_go(_vv_1, {$: "WVal"})), false, run_clo($0x81c67699424929b5c44cd8577e18117f_src_value_wf_go_c2(_rr_1)));
        } else {
          return false;
        }
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_wf_go_c0(_tl_0) {
  return (_x_0) => {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_wf_go(_tl_0, {$: "WArr"});
  }
}
function $0x81c67699424929b5c44cd8577e18117f_src_value_wf_go_c1(_rr_0) {
  return (_x_1) => {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_wf_go(_rr_0, {$: "WObj"});
  }
}
function $0x81c67699424929b5c44cd8577e18117f_src_value_wf_go_c2(_rr_1) {
  return (_x_2) => {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_wf_go(_rr_1, {$: "WObj"});
  }
}
function $0x81c67699424929b5c44cd8577e18117f_src_value_wf(_val_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_wf_go(_val_0, {$: "WVal"});
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_has_go(_cells_0, _key_0) {
  if (_cells_0.$ === "JPair") {
    const _k2_0 = _cells_0["key"];
    const _rr_0 = _cells_0["rest"];
    return $0x81c67699424929b5c44cd8577e18117f_src_lazy_stop($$0x81c67699424929b5c44cd8577e18117f_src_value_find_eq(_k2_0, _key_0), true, run_clo($0x81c67699424929b5c44cd8577e18117f_src_value_has_go_c0(_rr_0,_key_0)));
  } else if (_cells_0.$ === "JBind") {
    const _src_0 = _cells_0["src"];
    const _nn_0 = _cells_0["n"];
    const _rr_1 = _cells_0["rest"];
    return $0x81c67699424929b5c44cd8577e18117f_src_lazy_stop($$0x81c67699424929b5c44cd8577e18117f_src_value_span_eq(_src_0, _nn_0, _key_0), true, run_clo($0x81c67699424929b5c44cd8577e18117f_src_value_has_go_c1(_key_0,_rr_1)));
  } else {
    return false;
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_has_go_c0(_rr_0,_key_0) {
  return (_x_0) => {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_has_go(_rr_0, _key_0);
  }
}
function $0x81c67699424929b5c44cd8577e18117f_src_value_has_go_c1(_key_0,_rr_1) {
  return (_x_1) => {
    return $0x81c67699424929b5c44cd8577e18117f_src_value_has_go(_rr_1, _key_0);
  }
}
function $0x81c67699424929b5c44cd8577e18117f_src_value_has(_val_0, _key_0) {
  if (_val_0.$ === "JObj") {
    const _pairs_0 = _val_0["pairs"];
    return $0x81c67699424929b5c44cd8577e18117f_src_value_has_go(_pairs_0, _key_0);
  } else {
    return false;
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_len_go(_cells_0) {
  if (_cells_0.$ === "JCons") {
    const _tl_0 = _cells_0["tail"];
    return nat_chk($$0x81c67699424929b5c44cd8577e18117f_src_value_len_go(_tl_0) + 1);
  } else if (_cells_0.$ === "JPair") {
    const _rr_0 = _cells_0["rest"];
    return nat_chk($$0x81c67699424929b5c44cd8577e18117f_src_value_len_go(_rr_0) + 1);
  } else if (_cells_0.$ === "JBind") {
    const _rr_1 = _cells_0["rest"];
    return nat_chk($$0x81c67699424929b5c44cd8577e18117f_src_value_len_go(_rr_1) + 1);
  } else {
    return 0;
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_len(_val_0) {
  if (_val_0.$ === "JArr") {
    const _items_0 = _val_0["items"];
    const _x_0 = $$0x81c67699424929b5c44cd8577e18117f_src_value_len_go(_items_0);
    return (_x_0 >>>0);
  } else if (_val_0.$ === "JObj") {
    const _pairs_0 = _val_0["pairs"];
    const _x_1 = $$0x81c67699424929b5c44cd8577e18117f_src_value_len_go(_pairs_0);
    return (_x_1 >>>0);
  } else {
    return 0;
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_as_str(_val_0) {
  if (_val_0.$ === "JStr") {
    const _s_0 = _val_0["s"];
    return {$: "Some", "value": _s_0};
  } else if (_val_0.$ === "JSpan") {
    const _src_0 = _val_0["src"];
    const _n_0 = _val_0["n"];
    return {$: "Some", "value": $$0x81c67699424929b5c44cd8577e18117f_src_value_span_str(_src_0, _n_0, (_n_0 === 0))};
  } else {
    return {$: "None"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_as_bool(_val_0) {
  if (_val_0.$ === "JBool") {
    const _b_0 = _val_0["b"];
    return {$: "Some", "value": _b_0};
  } else {
    return {$: "None"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_as_num(_val_0) {
  if (_val_0.$ === "JNum") {
    const _raw_0 = _val_0["raw"];
    return {$: "Some", "value": _raw_0};
  } else {
    return {$: "None"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_as_u32(_val_0) {
  if (_val_0.$ === "JNum") {
    const _raw_0 = _val_0["raw"];
    return $U32_read(_raw_0);
  } else {
    return {$: "None"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_f32_top() {
  return 3.4028234663852886e+38;
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_f32_fit_go(_xx_0, _finite_0) {
  if (_finite_0) {
    return {$: "Some", "value": _xx_0};
  } else {
    return {$: "None"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_f32_fit(_got_0) {
  if (_got_0.$ === "Some") {
    const _xx_0 = _got_0["value"];
    const _x_0 = Math.fround(Math.abs(_xx_0));
    const _x_1 = $$0x81c67699424929b5c44cd8577e18117f_src_value_f32_top();
    return $0x81c67699424929b5c44cd8577e18117f_src_value_f32_fit_go(_xx_0, (_x_0 <= _x_1));
  } else {
    return {$: "None"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_value_as_f32(_val_0) {
  if (_val_0.$ === "JNum") {
    const _raw_0 = _val_0["raw"];
    return $0x81c67699424929b5c44cd8577e18117f_src_value_f32_fit(f32_read(_raw_0));
  } else {
    return {$: "None"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_classify_go(_cp_0) {
  return $Bool_pick((_cp_0 === 91), {$: "CPunct", "t": {$: "TOpenArr"}}, $$Bool_pick((_cp_0 === 93), {$: "CPunct", "t": {$: "TCloseArr"}}, $$Bool_pick((_cp_0 === 123), {$: "CPunct", "t": {$: "TOpenObj"}}, $$Bool_pick((_cp_0 === 125), {$: "CPunct", "t": {$: "TCloseObj"}}, $$Bool_pick((_cp_0 === 58), {$: "CPunct", "t": {$: "TColon"}}, $$Bool_pick((_cp_0 === 44), {$: "CPunct", "t": {$: "TComma"}}, $$Bool_pick((_cp_0 === 34), {$: "CQuote"}, $$Bool_pick((_cp_0 === 92), {$: "CBack"}, $$Bool_pick((_cp_0 === 32), {$: "CSpace"}, $$Bool_pick((_cp_0 === 10), {$: "CSpace"}, $$Bool_pick((_cp_0 === 13), {$: "CSpace"}, $$Bool_pick((_cp_0 === 9), {$: "CSpace"}, {$: "COther"}))))))))))));
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_classify(_ch_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_lex_classify_go($$Char_to_u32(_ch_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_text_go($0, $1) {
  for (;;) {
    {
      const _buf_0 = $0;
      const _acc_0 = $1;
      if (_buf_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _h_0 = _buf_0["head"];
        const _t_0 = _buf_0["tail"];
        $0 = _t_0;
        $1 = (_h_0 + _acc_0);
        continue;
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_text(_buf_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_lex_text_go(_buf_0, "");
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_unescape_go(_cp_0) {
  return $Bool_pick((_cp_0 === 34), {$: "Some", "value": "\""}, $$Bool_pick((_cp_0 === 92), {$: "Some", "value": "\\"}, $$Bool_pick((_cp_0 === 47), {$: "Some", "value": "/"}, $$Bool_pick((_cp_0 === 98), {$: "Some", "value": $$Char_from_u32(8)}, $$Bool_pick((_cp_0 === 102), {$: "Some", "value": $$Char_from_u32(12)}, $$Bool_pick((_cp_0 === 110), {$: "Some", "value": "\n"}, $$Bool_pick((_cp_0 === 114), {$: "Some", "value": "\r"}, $$Bool_pick((_cp_0 === 116), {$: "Some", "value": "\t"}, {$: "None"}))))))));
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_unescape(_ch_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_lex_unescape_go($$Char_to_u32(_ch_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_escape_put(_mb_0, _buf_0, _toks_0) {
  if (_mb_0.$ === "Some") {
    const _ch_0 = _mb_0["value"];
    return {$: "Lex", "mode": {$: "Str"}, "buf": {$: "Con", "head": _ch_0, "tail": _buf_0}, "toks": _toks_0};
  } else {
    return {$: "Lex", "mode": {$: "Bad"}, "buf": {$: "Nil"}, "toks": _toks_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_escape_go(_ch_0, _buf_0, _toks_0, _is_u_0) {
  if (_is_u_0) {
    return {$: "Lex", "mode": {$: "Uni", "left": 3, "acc": 0}, "buf": _buf_0, "toks": _toks_0};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_lex_escape_put($$0x81c67699424929b5c44cd8577e18117f_src_lex_unescape(_ch_0), _buf_0, _toks_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_escape(_ch_0, _buf_0, _toks_0) {
  const _x_0 = $$Char_to_u32(_ch_0);
  return $0x81c67699424929b5c44cd8577e18117f_src_lex_escape_go(_ch_0, _buf_0, _toks_0, (_x_0 === 117));
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_hex_ok(_cp_0) {
  const _x_0 = $$Bool_and((_cp_0 >= 65), (_cp_0 <= 70));
  const _x_1 = $$Bool_and((_cp_0 >= 97), (_cp_0 <= 102));
  const _x_2 = $$Bool_and((_cp_0 >= 48), (_cp_0 <= 57));
  const _x_3 = (_x_0 || _x_1);
  return (_x_2 || _x_3);
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_hex(_ch_0) {
  const _x_0 = $$Char_to_u32(_ch_0);
  return $Bool_pick((_x_0 <= 57), ((_x_0 - 48) >>> 0), $$Bool_pick((_x_0 >= 97), ((_x_0 - 87) >>> 0), ((_x_0 - 55) >>> 0)));
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_sur_lo(_ge_0, _le_0) {
  if (_ge_0) {
    if (_le_0) {
      return {$: "SLo"};
    } else {
      return {$: "SOk"};
    }
  } else {
    return {$: "SOk"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_sur_hi(_cp_0, _ge_0, _le_0) {
  if (_ge_0) {
    if (_le_0) {
      return {$: "SHi"};
    } else {
      return $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_sur_lo((_cp_0 >= 56320), (_cp_0 <= 57343));
    }
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_sur_lo((_cp_0 >= 56320), (_cp_0 <= 57343));
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_sur(_cp_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_sur_hi(_cp_0, (_cp_0 >= 55296), (_cp_0 <= 56319));
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_pair(_hi_0, _lo_0) {
  const _x_0 = ((_hi_0 - 55296) >>> 0);
  const _x_1 = (Math.imul(_x_0, 1024) >>> 0);
  const _x_2 = ((_lo_0 - 56320) >>> 0);
  const _x_3 = ((_x_1 + _x_2) >>> 0);
  return ((65536 + _x_3) >>> 0);
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_end_go(_cp_0, _buf_0, _toks_0, _key_0) {
  if (_key_0.$ === "SOk") {
    return {$: "Lex", "mode": {$: "Str"}, "buf": {$: "Con", "head": $$Char_from_u32(_cp_0), "tail": _buf_0}, "toks": _toks_0};
  } else if (_key_0.$ === "SHi") {
    return {$: "Lex", "mode": {$: "Hi", "hi": _cp_0}, "buf": _buf_0, "toks": _toks_0};
  } else {
    return {$: "Lex", "mode": {$: "Bad"}, "buf": {$: "Nil"}, "toks": _toks_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_end(_cp_0, _buf_0, _toks_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_end_go(_cp_0, _buf_0, _toks_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_sur(_cp_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_put(_left_0, _acc_0, _dig_0, _buf_0, _toks_0) {
  if (_left_0 == 0) {
    const _x_0 = (Math.imul(_acc_0, 16) >>> 0);
    return $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_end(((_x_0 + _dig_0) >>> 0), _buf_0, _toks_0);
  } else {
    const _p_0 = (_left_0 - 1);
    const _x_1 = (Math.imul(_acc_0, 16) >>> 0);
    return {$: "Lex", "mode": {$: "Uni", "left": _p_0, "acc": ((_x_1 + _dig_0) >>> 0)}, "buf": _buf_0, "toks": _toks_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_go(_left_0, _acc_0, _ch_0, _buf_0, _toks_0, _ok_0) {
  if (_ok_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_put(_left_0, _acc_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_hex(_ch_0), _buf_0, _toks_0);
  } else {
    return {$: "Lex", "mode": {$: "Bad"}, "buf": {$: "Nil"}, "toks": _toks_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode(_left_0, _acc_0, _ch_0, _buf_0, _toks_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_go(_left_0, _acc_0, _ch_0, _buf_0, _toks_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_hex_ok($$Char_to_u32(_ch_0)));
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_low_end_go(_lo_0, _hi_0, _buf_0, _toks_0, _key_0) {
  if (_key_0.$ === "SLo") {
    return {$: "Lex", "mode": {$: "Str"}, "buf": {$: "Con", "head": $$Char_from_u32($$0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_pair(_hi_0, _lo_0)), "tail": _buf_0}, "toks": _toks_0};
  } else {
    return {$: "Lex", "mode": {$: "Bad"}, "buf": {$: "Nil"}, "toks": _toks_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_low_end(_lo_0, _hi_0, _buf_0, _toks_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_low_end_go(_lo_0, _hi_0, _buf_0, _toks_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_sur(_lo_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_low_put(_left_0, _acc_0, _hi_0, _dig_0, _buf_0, _toks_0) {
  if (_left_0 == 0) {
    const _x_0 = (Math.imul(_acc_0, 16) >>> 0);
    return $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_low_end(((_x_0 + _dig_0) >>> 0), _hi_0, _buf_0, _toks_0);
  } else {
    const _p_0 = (_left_0 - 1);
    const _x_1 = (Math.imul(_acc_0, 16) >>> 0);
    return {$: "Lex", "mode": {$: "Lo", "left": _p_0, "acc": ((_x_1 + _dig_0) >>> 0), "hi": _hi_0}, "buf": _buf_0, "toks": _toks_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_low_go(_left_0, _acc_0, _hi_0, _ch_0, _buf_0, _toks_0, _ok_0) {
  if (_ok_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_low_put(_left_0, _acc_0, _hi_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_hex(_ch_0), _buf_0, _toks_0);
  } else {
    return {$: "Lex", "mode": {$: "Bad"}, "buf": {$: "Nil"}, "toks": _toks_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_low(_left_0, _acc_0, _hi_0, _ch_0, _buf_0, _toks_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_low_go(_left_0, _acc_0, _hi_0, _ch_0, _buf_0, _toks_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_hex_ok($$Char_to_u32(_ch_0)));
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_step_str_go(_ch_0, _buf_0, _toks_0, _ctrl_0) {
  if (_ctrl_0) {
    return {$: "Lex", "mode": {$: "Bad"}, "buf": {$: "Nil"}, "toks": _toks_0};
  } else {
    return {$: "Lex", "mode": {$: "Str"}, "buf": {$: "Con", "head": _ch_0, "tail": _buf_0}, "toks": _toks_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_step_str(_ch_0, _buf_0, _toks_0) {
  const _x_0 = $$Char_to_u32(_ch_0);
  return $0x81c67699424929b5c44cd8577e18117f_src_lex_step_str_go(_ch_0, _buf_0, _toks_0, (_x_0 < 32));
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_step_hi_go(_hi_0, _buf_0, _toks_0, _slash_0) {
  if (_slash_0) {
    return {$: "Lex", "mode": {$: "HiEsc", "hi": _hi_0}, "buf": _buf_0, "toks": _toks_0};
  } else {
    return {$: "Lex", "mode": {$: "Bad"}, "buf": {$: "Nil"}, "toks": _toks_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_step_hi(_hi_0, _ch_0, _buf_0, _toks_0) {
  const _x_0 = $$Char_to_u32(_ch_0);
  return $0x81c67699424929b5c44cd8577e18117f_src_lex_step_hi_go(_hi_0, _buf_0, _toks_0, (_x_0 === 92));
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_step_hiesc_go(_hi_0, _buf_0, _toks_0, _is_u_0) {
  if (_is_u_0) {
    return {$: "Lex", "mode": {$: "Lo", "left": 3, "acc": 0, "hi": _hi_0}, "buf": _buf_0, "toks": _toks_0};
  } else {
    return {$: "Lex", "mode": {$: "Bad"}, "buf": {$: "Nil"}, "toks": _toks_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_step_hiesc(_hi_0, _ch_0, _buf_0, _toks_0) {
  const _x_0 = $$Char_to_u32(_ch_0);
  return $0x81c67699424929b5c44cd8577e18117f_src_lex_step_hiesc_go(_hi_0, _buf_0, _toks_0, (_x_0 === 117));
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_step(_mode_0, _cls_0, _ch_0, _buf_0, _toks_0) {
  if (_mode_0.$ === "Idle") {
    if (_cls_0.$ === "CPunct") {
      const _t_0 = _cls_0["t"];
      return {$: "Lex", "mode": {$: "Idle"}, "buf": {$: "Nil"}, "toks": {$: "Con", "head": _t_0, "tail": _toks_0}};
    } else if (_cls_0.$ === "CQuote") {
      return {$: "Lex", "mode": {$: "Str"}, "buf": {$: "Nil"}, "toks": _toks_0};
    } else if (_cls_0.$ === "CSpace") {
      return {$: "Lex", "mode": {$: "Idle"}, "buf": {$: "Nil"}, "toks": _toks_0};
    } else if (_cls_0.$ === "CBack") {
      return {$: "Lex", "mode": {$: "Bad"}, "buf": {$: "Nil"}, "toks": _toks_0};
    } else {
      return {$: "Lex", "mode": {$: "Word"}, "buf": {$: "Con", "head": _ch_0, "tail": {$: "Nil"}}, "toks": _toks_0};
    }
  } else if (_mode_0.$ === "Word") {
    if (_cls_0.$ === "CPunct") {
      const _t_1 = _cls_0["t"];
      return {$: "Lex", "mode": {$: "Idle"}, "buf": {$: "Nil"}, "toks": {$: "Con", "head": _t_1, "tail": {$: "Con", "head": {$: "TWord", "raw": $$0x81c67699424929b5c44cd8577e18117f_src_lex_text(_buf_0)}, "tail": _toks_0}}};
    } else if (_cls_0.$ === "CQuote") {
      return {$: "Lex", "mode": {$: "Str"}, "buf": {$: "Nil"}, "toks": {$: "Con", "head": {$: "TWord", "raw": $$0x81c67699424929b5c44cd8577e18117f_src_lex_text(_buf_0)}, "tail": _toks_0}};
    } else if (_cls_0.$ === "CSpace") {
      return {$: "Lex", "mode": {$: "Idle"}, "buf": {$: "Nil"}, "toks": {$: "Con", "head": {$: "TWord", "raw": $$0x81c67699424929b5c44cd8577e18117f_src_lex_text(_buf_0)}, "tail": _toks_0}};
    } else if (_cls_0.$ === "CBack") {
      return {$: "Lex", "mode": {$: "Bad"}, "buf": {$: "Nil"}, "toks": _toks_0};
    } else {
      return {$: "Lex", "mode": {$: "Word"}, "buf": {$: "Con", "head": _ch_0, "tail": _buf_0}, "toks": _toks_0};
    }
  } else if (_mode_0.$ === "Str") {
    if (_cls_0.$ === "CQuote") {
      return {$: "Lex", "mode": {$: "Idle"}, "buf": {$: "Nil"}, "toks": {$: "Con", "head": {$: "TStr", "s": $$0x81c67699424929b5c44cd8577e18117f_src_lex_text(_buf_0)}, "tail": _toks_0}};
    } else if (_cls_0.$ === "CBack") {
      return {$: "Lex", "mode": {$: "Esc"}, "buf": _buf_0, "toks": _toks_0};
    } else {
      return $0x81c67699424929b5c44cd8577e18117f_src_lex_step_str(_ch_0, _buf_0, _toks_0);
    }
  } else if (_mode_0.$ === "Esc") {
    return $0x81c67699424929b5c44cd8577e18117f_src_lex_escape(_ch_0, _buf_0, _toks_0);
  } else if (_mode_0.$ === "Uni") {
    const _left_0 = _mode_0["left"];
    const _acc_0 = _mode_0["acc"];
    return $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode(_left_0, _acc_0, _ch_0, _buf_0, _toks_0);
  } else if (_mode_0.$ === "Hi") {
    const _hi_0 = _mode_0["hi"];
    return $0x81c67699424929b5c44cd8577e18117f_src_lex_step_hi(_hi_0, _ch_0, _buf_0, _toks_0);
  } else if (_mode_0.$ === "HiEsc") {
    const _hi_1 = _mode_0["hi"];
    return $0x81c67699424929b5c44cd8577e18117f_src_lex_step_hiesc(_hi_1, _ch_0, _buf_0, _toks_0);
  } else if (_mode_0.$ === "Lo") {
    const _left_1 = _mode_0["left"];
    const _acc_1 = _mode_0["acc"];
    const _hi_2 = _mode_0["hi"];
    return $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_low(_left_1, _acc_1, _hi_2, _ch_0, _buf_0, _toks_0);
  } else {
    return {$: "Lex", "mode": {$: "Bad"}, "buf": {$: "Nil"}, "toks": _toks_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_feed(_ch_0, _st_0) {
  const _mode_0 = _st_0["mode"];
  const _buf_0 = _st_0["buf"];
  const _toks_0 = _st_0["toks"];
  return $0x81c67699424929b5c44cd8577e18117f_src_lex_step(_mode_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_classify(_ch_0), _ch_0, _buf_0, _toks_0);
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_run($0, $1) {
  for (;;) {
    {
      const _cs_0 = $0;
      const _st_0 = $1;
      if (_cs_0.$ === "Nil") {
        return _st_0;
      } else {
        const _c_0 = _cs_0["head"];
        const _t_0 = _cs_0["tail"];
        $0 = _t_0;
        $1 = $$0x81c67699424929b5c44cd8577e18117f_src_lex_feed(_c_0, _st_0);
        continue;
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_finish(_st_0) {
  const _t_0 = _st_0["mode"];
  if (_t_0.$ === "Idle") {
    const _toks_0 = _st_0["toks"];
    return $List_reverse(_toks_0);
  } else if (_t_0.$ === "Word") {
    const _buf_1 = _st_0["buf"];
    const _toks_1 = _st_0["toks"];
    return $List_reverse({$: "Con", "head": {$: "TWord", "raw": $$0x81c67699424929b5c44cd8577e18117f_src_lex_text(_buf_1)}, "tail": _toks_1});
  } else {
    const _toks_2 = _st_0["toks"];
    return $List_reverse({$: "Con", "head": {$: "TBad"}, "tail": _toks_2});
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_rev($0, $1, $2, $3) {
  for (;;) {
    {
      const _src_0 = $0;
      const _nn_0 = $1;
      const _zero_0 = $2;
      const _acc_0 = $3;
      if (_src_0 === "") {
        if (_zero_0) {
          return _acc_0;
        } else {
          return _acc_0;
        }
      } else {
        const _h_0 = _src_0.slice(0, char_len(_src_0));
        const _t_0 = _src_0.slice(char_len(_src_0));
        if (_zero_0) {
          return _acc_0;
        } else {
          const _x_0 = ((_nn_0 - 1) >>> 0);
          $0 = _t_0;
          $1 = ((_nn_0 - 1) >>> 0);
          $2 = (_x_0 === 0);
          $3 = {$: "Con", "head": _h_0, "tail": _acc_0};
          continue;
        }
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_push(_cut_0, _nn_0, _word_0, _toks_0) {
  if (_word_0) {
    return {$: "Con", "head": {$: "TWordS", "src": _cut_0, "n": _nn_0}, "tail": _toks_0};
  } else {
    return {$: "Con", "head": {$: "TStrS", "src": _cut_0, "n": _nn_0}, "tail": _toks_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_hit(_ch_0, _tail_0, _cut_0, _nn_0, _mode_0, _toks_0, _cls_0, _ctrl_0) {
  if (_mode_0.$ === "GIdle") {
    if (_cls_0.$ === "CSpace") {
      return {$: "Go", "cut": _cut_0, "n": _nn_0, "mode": {$: "GIdle"}, "toks": _toks_0};
    } else if (_cls_0.$ === "CPunct") {
      const _p_0 = _cls_0["t"];
      return {$: "Go", "cut": _cut_0, "n": _nn_0, "mode": {$: "GIdle"}, "toks": {$: "Con", "head": _p_0, "tail": _toks_0}};
    } else if (_cls_0.$ === "CQuote") {
      return {$: "Go", "cut": _tail_0, "n": 0, "mode": {$: "GStr"}, "toks": _toks_0};
    } else if (_cls_0.$ === "CBack") {
      return {$: "Go", "cut": _cut_0, "n": _nn_0, "mode": {$: "GBad"}, "toks": _toks_0};
    } else {
      return {$: "Go", "cut": (_ch_0 + _tail_0), "n": 1, "mode": {$: "GWord"}, "toks": _toks_0};
    }
  } else if (_mode_0.$ === "GWord") {
    if (_cls_0.$ === "COther") {
      return {$: "Go", "cut": _cut_0, "n": ((_nn_0 + 1) >>> 0), "mode": {$: "GWord"}, "toks": _toks_0};
    } else if (_cls_0.$ === "CPunct") {
      const _p_1 = _cls_0["t"];
      return {$: "Go", "cut": "", "n": 0, "mode": {$: "GIdle"}, "toks": {$: "Con", "head": _p_1, "tail": $$0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_push(_cut_0, _nn_0, true, _toks_0)}};
    } else if (_cls_0.$ === "CQuote") {
      return {$: "Go", "cut": _tail_0, "n": 0, "mode": {$: "GStr"}, "toks": $$0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_push(_cut_0, _nn_0, true, _toks_0)};
    } else if (_cls_0.$ === "CBack") {
      return {$: "Go", "cut": _cut_0, "n": _nn_0, "mode": {$: "GBad"}, "toks": _toks_0};
    } else {
      return {$: "Go", "cut": "", "n": 0, "mode": {$: "GIdle"}, "toks": $$0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_push(_cut_0, _nn_0, true, _toks_0)};
    }
  } else if (_mode_0.$ === "GStr") {
    if (_cls_0.$ === "CQuote") {
      if (_ctrl_0) {
        return {$: "Go", "cut": _cut_0, "n": _nn_0, "mode": {$: "GBad"}, "toks": _toks_0};
      } else {
        return {$: "Go", "cut": "", "n": 0, "mode": {$: "GIdle"}, "toks": $$0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_push(_cut_0, _nn_0, false, _toks_0)};
      }
    } else if (_cls_0.$ === "CBack") {
      if (_ctrl_0) {
        return {$: "Go", "cut": _cut_0, "n": _nn_0, "mode": {$: "GBad"}, "toks": _toks_0};
      } else {
        return {$: "Old", "st": $$0x81c67699424929b5c44cd8577e18117f_src_lex_feed("\\", {$: "Lex", "mode": {$: "Str"}, "buf": $$0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_rev(_cut_0, _nn_0, (_nn_0 === 0), {$: "Nil"}), "toks": _toks_0})};
      }
    } else {
      if (_ctrl_0) {
        return {$: "Go", "cut": _cut_0, "n": _nn_0, "mode": {$: "GBad"}, "toks": _toks_0};
      } else {
        return {$: "Go", "cut": _cut_0, "n": ((_nn_0 + 1) >>> 0), "mode": {$: "GStr"}, "toks": _toks_0};
      }
    }
  } else {
    return {$: "Go", "cut": _cut_0, "n": _nn_0, "mode": {$: "GBad"}, "toks": _toks_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_done(_cut_0, _nn_0, _mode_0, _toks_0) {
  if (_mode_0.$ === "GIdle") {
    return $List_reverse(_toks_0);
  } else if (_mode_0.$ === "GWord") {
    return $List_reverse($$0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_push(_cut_0, _nn_0, true, _toks_0));
  } else {
    return $List_reverse({$: "Con", "head": {$: "TBad"}, "tail": _toks_0});
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_end(_st_0) {
  if (_st_0.$ === "Old") {
    const _lex_0 = _st_0["st"];
    return $0x81c67699424929b5c44cd8577e18117f_src_lex_finish(_lex_0);
  } else {
    const _cut_0 = _st_0["cut"];
    const _n_0 = _st_0["n"];
    const _mode_0 = _st_0["mode"];
    const _toks_0 = _st_0["toks"];
    return $0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_done(_cut_0, _n_0, _mode_0, _toks_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_feed(_ch_0, _tail_0, _st_0) {
  if (_st_0.$ === "Old") {
    const _lex_0 = _st_0["st"];
    return {$: "Old", "st": $$0x81c67699424929b5c44cd8577e18117f_src_lex_feed(_ch_0, _lex_0)};
  } else {
    const _cut_0 = _st_0["cut"];
    const _n_0 = _st_0["n"];
    const _mode_0 = _st_0["mode"];
    const _toks_0 = _st_0["toks"];
    const _x_0 = $$Char_to_u32(_ch_0);
    return $0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_hit(_ch_0, _tail_0, _cut_0, _n_0, _mode_0, _toks_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_classify(_ch_0), (_x_0 < 32));
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_go($0, $1) {
  for (;;) {
    {
      const _txt_0 = $0;
      const _st_0 = $1;
      if (_txt_0 === "") {
        return $0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_end(_st_0);
      } else {
        const _c_0 = _txt_0.slice(0, char_len(_txt_0));
        const _t_0 = _txt_0.slice(char_len(_txt_0));
        $0 = _t_0;
        $1 = $$0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_feed(_c_0, _t_0, _st_0);
        continue;
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_lex_tokens(_txt_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_go(_txt_0, {$: "Go", "cut": "", "n": 0, "mode": {$: "GIdle"}, "toks": {$: "Nil"}});
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_word_ok(_raw_0) {
  const _x_0 = $$String_eq(_raw_0, "false");
  const _x_1 = $$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok(_raw_0);
  const _x_2 = $$String_eq(_raw_0, "true");
  const _x_3 = (_x_0 || _x_1);
  const _x_4 = $$String_eq(_raw_0, "null");
  const _x_5 = (_x_2 || _x_3);
  return (_x_4 || _x_5);
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_word(_raw_0) {
  return $Bool_pick($$String_eq(_raw_0, "null"), {$: "JNull"}, $$Bool_pick($$String_eq(_raw_0, "true"), {$: "JBool", "b": true}, $$Bool_pick($$String_eq(_raw_0, "false"), {$: "JBool", "b": false}, {$: "JNum", "raw": _raw_0})));
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_step_ready(_stack_0, _root_0) {
  if (_stack_0.$ === "Nil") {
    if (_root_0.$ === "None") {
      return true;
    } else {
      return false;
    }
  } else {
    const _t_0 = _stack_0["head"];
    if (_t_0.$ === "FArr") {
      const _t_1 = _t_0["slot"];
      if (_t_1.$ === "SValue") {
        return true;
      } else {
        return false;
      }
    } else {
      const _t_2 = _t_0["slot"];
      if (_t_2.$ === "SValue") {
        return true;
      } else {
        return false;
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_put_pair(_key_0, _val_0, _pairs_0) {
  if (_key_0.$ === "KOwn") {
    const _s_0 = _key_0["s"];
    return {$: "JPair", "key": _s_0, "val": _val_0, "rest": _pairs_0};
  } else {
    const _src_0 = _key_0["src"];
    const _n_0 = _key_0["n"];
    return {$: "JBind", "src": _src_0, "n": _n_0, "val": _val_0, "rest": _pairs_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_put_text(_key_0) {
  if (_key_0.$ === "KOwn") {
    const _s_0 = _key_0["s"];
    return {$: "JStr", "s": _s_0};
  } else {
    const _src_0 = _key_0["src"];
    const _n_0 = _key_0["n"];
    return {$: "JSpan", "src": _src_0, "n": _n_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_put(_stack_0, _root_0, _vv_0, _bad_0) {
  if (_stack_0.$ === "Nil") {
    if (_root_0.$ === "None") {
      return {$: "P", "bad": _bad_0, "root": {$: "Some", "value": _vv_0}, "stack": {$: "Nil"}};
    } else {
      const _r_0 = _root_0["value"];
      return {$: "P", "bad": true, "root": {$: "Some", "value": _r_0}, "stack": {$: "Nil"}};
    }
  } else {
    const _t_0 = _stack_0["head"];
    if (_t_0.$ === "FArr") {
      const _items_0 = _t_0["items"];
      const _t_1 = _t_0["slot"];
      if (_t_1.$ === "SValue") {
        const _rest_0 = _stack_0["tail"];
        return {$: "P", "bad": _bad_0, "root": _root_0, "stack": {$: "Con", "head": {$: "FArr", "items": {$: "JCons", "head": _vv_0, "tail": _items_0}, "slot": {$: "SComma"}}, "tail": _rest_0}};
      } else {
        return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
      }
    } else {
      const _pairs_0 = _t_0["pairs"];
      const _k_0 = _t_0["key"];
      const _t_2 = _t_0["slot"];
      if (_t_2.$ === "SValue") {
        const _rest_2 = _stack_0["tail"];
        return {$: "P", "bad": _bad_0, "root": _root_0, "stack": {$: "Con", "head": {$: "FObj", "pairs": $$0x81c67699424929b5c44cd8577e18117f_src_parse_put_pair(_k_0, _vv_0, _pairs_0), "key": {$: "KOwn", "s": ""}, "slot": {$: "SComma"}}, "tail": _rest_2}};
      } else {
        return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_put_str(_stack_0, _root_0, _key_0, _bad_0) {
  if (_stack_0.$ === "Con") {
    const _t_0 = _stack_0["head"];
    if (_t_0.$ === "FObj") {
      const _pairs_0 = _t_0["pairs"];
      const _k_0 = _t_0["key"];
      const _t_1 = _t_0["slot"];
      if (_t_1.$ === "SKey") {
        const _rest_0 = _stack_0["tail"];
        return {$: "P", "bad": _bad_0, "root": _root_0, "stack": {$: "Con", "head": {$: "FObj", "pairs": _pairs_0, "key": _key_0, "slot": {$: "SColon"}}, "tail": _rest_0}};
      } else {
        const _rest_1 = _stack_0["tail"];
        return $0x81c67699424929b5c44cd8577e18117f_src_parse_put({$: "Con", "head": {$: "FObj", "pairs": _pairs_0, "key": _k_0, "slot": _t_1}, "tail": _rest_1}, _root_0, $$0x81c67699424929b5c44cd8577e18117f_src_parse_put_text(_key_0), _bad_0);
      }
    } else {
      const _rest_2 = _stack_0["tail"];
      return $0x81c67699424929b5c44cd8577e18117f_src_parse_put({$: "Con", "head": _t_0, "tail": _rest_2}, _root_0, $$0x81c67699424929b5c44cd8577e18117f_src_parse_put_text(_key_0), _bad_0);
    }
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_parse_put(_stack_0, _root_0, $$0x81c67699424929b5c44cd8577e18117f_src_parse_put_text(_key_0), _bad_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_step_open_arr_go(_bad_0, _root_0, _stack_0, _ok_0) {
  if (_ok_0) {
    return {$: "P", "bad": _bad_0, "root": _root_0, "stack": {$: "Con", "head": {$: "FArr", "items": {$: "JNil"}, "slot": {$: "SValue"}}, "tail": _stack_0}};
  } else {
    return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_step_open_arr(_st_0) {
  const _bad_0 = _st_0["bad"];
  const _root_0 = _st_0["root"];
  const _stack_0 = _st_0["stack"];
  return $0x81c67699424929b5c44cd8577e18117f_src_parse_step_open_arr_go(_bad_0, _root_0, _stack_0, $$0x81c67699424929b5c44cd8577e18117f_src_parse_step_ready(_stack_0, _root_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_step_open_obj_go(_bad_0, _root_0, _stack_0, _ok_0) {
  if (_ok_0) {
    return {$: "P", "bad": _bad_0, "root": _root_0, "stack": {$: "Con", "head": {$: "FObj", "pairs": {$: "JNil"}, "key": {$: "KOwn", "s": ""}, "slot": {$: "SKey"}}, "tail": _stack_0}};
  } else {
    return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_step_open_obj(_st_0) {
  const _bad_0 = _st_0["bad"];
  const _root_0 = _st_0["root"];
  const _stack_0 = _st_0["stack"];
  return $0x81c67699424929b5c44cd8577e18117f_src_parse_step_open_obj_go(_bad_0, _root_0, _stack_0, $$0x81c67699424929b5c44cd8577e18117f_src_parse_step_ready(_stack_0, _root_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_step_comma(_stack_0, _root_0, _bad_0) {
  if (_stack_0.$ === "Con") {
    const _t_0 = _stack_0["head"];
    if (_t_0.$ === "FArr") {
      const _items_0 = _t_0["items"];
      const _t_1 = _t_0["slot"];
      if (_t_1.$ === "SComma") {
        const _rest_0 = _stack_0["tail"];
        return {$: "P", "bad": _bad_0, "root": _root_0, "stack": {$: "Con", "head": {$: "FArr", "items": _items_0, "slot": {$: "SValue"}}, "tail": _rest_0}};
      } else {
        return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
      }
    } else {
      const _pairs_0 = _t_0["pairs"];
      const _t_2 = _t_0["slot"];
      if (_t_2.$ === "SComma") {
        const _rest_2 = _stack_0["tail"];
        return {$: "P", "bad": _bad_0, "root": _root_0, "stack": {$: "Con", "head": {$: "FObj", "pairs": _pairs_0, "key": {$: "KOwn", "s": ""}, "slot": {$: "SKey"}}, "tail": _rest_2}};
      } else {
        return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
      }
    }
  } else {
    return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_step_colon(_stack_0, _root_0, _bad_0) {
  if (_stack_0.$ === "Con") {
    const _t_0 = _stack_0["head"];
    if (_t_0.$ === "FObj") {
      const _pairs_0 = _t_0["pairs"];
      const _k_0 = _t_0["key"];
      const _t_1 = _t_0["slot"];
      if (_t_1.$ === "SColon") {
        const _rest_0 = _stack_0["tail"];
        return {$: "P", "bad": _bad_0, "root": _root_0, "stack": {$: "Con", "head": {$: "FObj", "pairs": _pairs_0, "key": _k_0, "slot": {$: "SValue"}}, "tail": _rest_0}};
      } else {
        return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
      }
    } else {
      return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
    }
  } else {
    return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_step_word_go(_raw_0, _st_0, _ok_0) {
  const _bad_0 = _st_0["bad"];
  const _root_0 = _st_0["root"];
  const _stack_0 = _st_0["stack"];
  if (_ok_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_parse_put(_stack_0, _root_0, $$0x81c67699424929b5c44cd8577e18117f_src_parse_word(_raw_0), _bad_0);
  } else {
    return {$: "P", "bad": true, "root": _root_0, "stack": _stack_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_step_word(_raw_0, _st_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_parse_step_word_go(_raw_0, _st_0, $$0x81c67699424929b5c44cd8577e18117f_src_parse_word_ok(_raw_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_close_arr(_stack_0, _root_0, _bad_0) {
  if (_stack_0.$ === "Con") {
    const _t_0 = _stack_0["head"];
    if (_t_0.$ === "FArr") {
      const _t_1 = _t_0["items"];
      if (_t_1.$ === "JNil") {
        const _t_2 = _t_0["slot"];
        if (_t_2.$ === "SValue") {
          const _rest_0 = _stack_0["tail"];
          return $0x81c67699424929b5c44cd8577e18117f_src_parse_put(_rest_0, _root_0, {$: "JArr", "items": {$: "JNil"}}, _bad_0);
        } else if (_t_2.$ === "SComma") {
          const _rest_1 = _stack_0["tail"];
          return $0x81c67699424929b5c44cd8577e18117f_src_parse_put(_rest_1, _root_0, {$: "JArr", "items": $$0x81c67699424929b5c44cd8577e18117f_src_value_reverse({$: "JNil"}, {$: "JNil"})}, _bad_0);
        } else {
          return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
        }
      } else {
        const _t_3 = _t_0["slot"];
        if (_t_3.$ === "SComma") {
          const _rest_3 = _stack_0["tail"];
          return $0x81c67699424929b5c44cd8577e18117f_src_parse_put(_rest_3, _root_0, {$: "JArr", "items": $$0x81c67699424929b5c44cd8577e18117f_src_value_reverse(_t_1, {$: "JNil"})}, _bad_0);
        } else {
          return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
        }
      }
    } else {
      return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
    }
  } else {
    return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_close_obj(_stack_0, _root_0, _bad_0) {
  if (_stack_0.$ === "Con") {
    const _t_0 = _stack_0["head"];
    if (_t_0.$ === "FObj") {
      const _t_1 = _t_0["pairs"];
      if (_t_1.$ === "JNil") {
        const _t_2 = _t_0["slot"];
        if (_t_2.$ === "SKey") {
          const _rest_0 = _stack_0["tail"];
          return $0x81c67699424929b5c44cd8577e18117f_src_parse_put(_rest_0, _root_0, {$: "JObj", "pairs": {$: "JNil"}}, _bad_0);
        } else if (_t_2.$ === "SComma") {
          const _rest_1 = _stack_0["tail"];
          return $0x81c67699424929b5c44cd8577e18117f_src_parse_put(_rest_1, _root_0, {$: "JObj", "pairs": $$0x81c67699424929b5c44cd8577e18117f_src_value_reverse({$: "JNil"}, {$: "JNil"})}, _bad_0);
        } else {
          return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
        }
      } else {
        const _t_3 = _t_0["slot"];
        if (_t_3.$ === "SComma") {
          const _rest_3 = _stack_0["tail"];
          return $0x81c67699424929b5c44cd8577e18117f_src_parse_put(_rest_3, _root_0, {$: "JObj", "pairs": $$0x81c67699424929b5c44cd8577e18117f_src_value_reverse(_t_1, {$: "JNil"})}, _bad_0);
        } else {
          return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
        }
      }
    } else {
      return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
    }
  } else {
    return {$: "P", "bad": true, "root": _root_0, "stack": {$: "Nil"}};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_ok(_raw_0, _ok_0) {
  if (_ok_0) {
    return {$: "Tuple", "fst": {$: "JNum", "raw": _raw_0}, "snd": true};
  } else {
    return {$: "Tuple", "fst": {$: "JNull"}, "snd": false};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_use(_raw_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_ok(_raw_0, $$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok(_raw_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_chk(_src_0, _nn_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_use($$0x81c67699424929b5c44cd8577e18117f_src_value_span_str(_src_0, _nn_0, (_nn_0 === 0)));
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_go(_src_0, _nn_0, _is_null_0, _is_true_0, _is_false_0) {
  if (_is_null_0) {
    return {$: "Tuple", "fst": {$: "JNull"}, "snd": true};
  } else {
    if (_is_true_0) {
      return {$: "Tuple", "fst": {$: "JBool", "b": true}, "snd": true};
    } else {
      if (_is_false_0) {
        return {$: "Tuple", "fst": {$: "JBool", "b": false}, "snd": true};
      } else {
        return $0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_chk(_src_0, _nn_0);
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_use2(_st_0, _val_0, _ok_0) {
  const _bad_0 = _st_0["bad"];
  const _root_0 = _st_0["root"];
  const _stack_0 = _st_0["stack"];
  if (_ok_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_parse_put(_stack_0, _root_0, _val_0, _bad_0);
  } else {
    return {$: "P", "bad": true, "root": _root_0, "stack": _stack_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_open(_st_0, _got_0) {
  const _v_0 = _got_0["fst"];
  const _ok_0 = _got_0["snd"];
  return $0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_use2(_st_0, _v_0, _ok_0);
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_step_span(_src_0, _nn_0, _st_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_open(_st_0, $$0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_go(_src_0, _nn_0, $$0x81c67699424929b5c44cd8577e18117f_src_value_span_eq(_src_0, _nn_0, "null"), $$0x81c67699424929b5c44cd8577e18117f_src_value_span_eq(_src_0, _nn_0, "true"), $$0x81c67699424929b5c44cd8577e18117f_src_value_span_eq(_src_0, _nn_0, "false")));
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_step(_tok_0, _st_0) {
  if (_tok_0.$ === "TOpenArr") {
    return $0x81c67699424929b5c44cd8577e18117f_src_parse_step_open_arr(_st_0);
  } else if (_tok_0.$ === "TOpenObj") {
    return $0x81c67699424929b5c44cd8577e18117f_src_parse_step_open_obj(_st_0);
  } else if (_tok_0.$ === "TCloseArr") {
    const _bad_0 = _st_0["bad"];
    const _root_0 = _st_0["root"];
    const _stack_0 = _st_0["stack"];
    return $0x81c67699424929b5c44cd8577e18117f_src_parse_close_arr(_stack_0, _root_0, _bad_0);
  } else if (_tok_0.$ === "TCloseObj") {
    const _bad_1 = _st_0["bad"];
    const _root_1 = _st_0["root"];
    const _stack_1 = _st_0["stack"];
    return $0x81c67699424929b5c44cd8577e18117f_src_parse_close_obj(_stack_1, _root_1, _bad_1);
  } else if (_tok_0.$ === "TColon") {
    const _bad_2 = _st_0["bad"];
    const _root_2 = _st_0["root"];
    const _stack_2 = _st_0["stack"];
    return $0x81c67699424929b5c44cd8577e18117f_src_parse_step_colon(_stack_2, _root_2, _bad_2);
  } else if (_tok_0.$ === "TComma") {
    const _bad_3 = _st_0["bad"];
    const _root_3 = _st_0["root"];
    const _stack_3 = _st_0["stack"];
    return $0x81c67699424929b5c44cd8577e18117f_src_parse_step_comma(_stack_3, _root_3, _bad_3);
  } else if (_tok_0.$ === "TStr") {
    const _s_0 = _tok_0["s"];
    const _bad_4 = _st_0["bad"];
    const _root_4 = _st_0["root"];
    const _stack_4 = _st_0["stack"];
    return $0x81c67699424929b5c44cd8577e18117f_src_parse_put_str(_stack_4, _root_4, {$: "KOwn", "s": _s_0}, _bad_4);
  } else if (_tok_0.$ === "TWord") {
    const _raw_0 = _tok_0["raw"];
    return $0x81c67699424929b5c44cd8577e18117f_src_parse_step_word(_raw_0, _st_0);
  } else if (_tok_0.$ === "TStrS") {
    const _src_0 = _tok_0["src"];
    const _n_0 = _tok_0["n"];
    const _bad_5 = _st_0["bad"];
    const _root_5 = _st_0["root"];
    const _stack_5 = _st_0["stack"];
    return $0x81c67699424929b5c44cd8577e18117f_src_parse_put_str(_stack_5, _root_5, {$: "KCut", "src": _src_0, "n": _n_0}, _bad_5);
  } else if (_tok_0.$ === "TWordS") {
    const _src_1 = _tok_0["src"];
    const _n_1 = _tok_0["n"];
    return $0x81c67699424929b5c44cd8577e18117f_src_parse_step_span(_src_1, _n_1, _st_0);
  } else {
    const _root_6 = _st_0["root"];
    const _stack_6 = _st_0["stack"];
    return {$: "P", "bad": true, "root": _root_6, "stack": _stack_6};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_run($0, $1) {
  for (;;) {
    {
      const _toks_0 = $0;
      const _st_0 = $1;
      if (_toks_0.$ === "Nil") {
        return _st_0;
      } else {
        const _t_0 = _toks_0["head"];
        const _rest_0 = _toks_0["tail"];
        $0 = _rest_0;
        $1 = $$0x81c67699424929b5c44cd8577e18117f_src_parse_step(_t_0, _st_0);
        continue;
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_result(_bad_0, _stack_0, _root_0) {
  if (!_bad_0) {
    if (_stack_0.$ === "Nil") {
      if (_root_0.$ === "Some") {
        const _j_0 = _root_0["value"];
        return {$: "Some", "value": _j_0};
      } else {
        return {$: "None"};
      }
    } else {
      return {$: "None"};
    }
  } else {
    return {$: "None"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_finish(_st_0) {
  const _bad_0 = _st_0["bad"];
  const _root_0 = _st_0["root"];
  const _stack_0 = _st_0["stack"];
  return $0x81c67699424929b5c44cd8577e18117f_src_parse_result(_bad_0, _stack_0, _root_0);
}

function $0x81c67699424929b5c44cd8577e18117f_src_parse_parse(_txt_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_parse_finish($$0x81c67699424929b5c44cd8577e18117f_src_parse_run($$0x81c67699424929b5c44cd8577e18117f_src_lex_tokens(_txt_0), {$: "P", "bad": false, "root": {$: "None"}, "stack": {$: "Nil"}}));
}

function $0x81c67699424929b5c44cd8577e18117f_src_print_escape_nib_go(_nn_0, _digit_0) {
  if (_digit_0) {
    return $Char_from_u32(((48 + _nn_0) >>> 0));
  } else {
    return $Char_from_u32(((87 + _nn_0) >>> 0));
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_print_escape_nib(_nn_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_print_escape_nib_go(_nn_0, (_nn_0 < 10));
}

function $0x81c67699424929b5c44cd8577e18117f_src_print_escape_u(_cp_0) {
  const _x_0 = $$String_from_list({$: "Con", "head": $$0x81c67699424929b5c44cd8577e18117f_src_print_escape_nib((16 === 0 ? 0 : (_cp_0 / 16) >>> 0)), "tail": {$: "Con", "head": $$0x81c67699424929b5c44cd8577e18117f_src_print_escape_nib((16 === 0 ? _cp_0 : _cp_0 % 16)), "tail": {$: "Nil"}}});
  return ("\\u00" + _x_0);
}

function $0x81c67699424929b5c44cd8577e18117f_src_print_escape_rest_go(_cp_0, _ch_0, _ctrl_0) {
  if (_ctrl_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_print_escape_u(_cp_0);
  } else {
    return $String_from_list({$: "Con", "head": _ch_0, "tail": {$: "Nil"}});
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_print_escape_rest(_cp_0, _ch_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_print_escape_rest_go(_cp_0, _ch_0, (_cp_0 < 32));
}

function $0x81c67699424929b5c44cd8577e18117f_src_print_scalar(_cp_0) {
  const _x_0 = $$Bool_and((_cp_0 >= 55296), (_cp_0 <= 57343));
  const _x_1 = (_cp_0 > 1114111);
  return $Bool_not((_x_0 || _x_1));
}

function $0x81c67699424929b5c44cd8577e18117f_src_print_escape_plain(_cp_0, _ch_0) {
  return $Bool_pick((_cp_0 === 34), "\\\"", $$Bool_pick((_cp_0 === 92), "\\\\", $$Bool_pick((_cp_0 === 8), "\\b", $$Bool_pick((_cp_0 === 12), "\\f", $$Bool_pick((_cp_0 === 10), "\\n", $$Bool_pick((_cp_0 === 13), "\\r", $$Bool_pick((_cp_0 === 9), "\\t", $$0x81c67699424929b5c44cd8577e18117f_src_print_escape_rest(_cp_0, _ch_0))))))));
}

function $0x81c67699424929b5c44cd8577e18117f_src_print_escape_scalar(_cp_0, _ch_0, _ok_0) {
  if (_ok_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_print_escape_plain(_cp_0, _ch_0);
  } else {
    return $String_from_list({$: "Con", "head": $$Char_from_u32(65533), "tail": {$: "Nil"}});
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_print_escape_char(_ch_0) {
  const _cp_0 = $$Char_to_u32(_ch_0);
  return $0x81c67699424929b5c44cd8577e18117f_src_print_escape_scalar(_cp_0, _ch_0, $$0x81c67699424929b5c44cd8577e18117f_src_print_scalar(_cp_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_print_escape(_cs_0) {
  if (_cs_0.$ === "Nil") {
    return "";
  } else {
    const _c_0 = _cs_0["head"];
    const _t_0 = _cs_0["tail"];
    const _x_0 = $$0x81c67699424929b5c44cd8577e18117f_src_print_escape_char(_c_0);
    const _x_1 = $$0x81c67699424929b5c44cd8577e18117f_src_print_escape(_t_0);
    return (_x_0 + _x_1);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_print_quote(_txt_0) {
  const _x_0 = $$0x81c67699424929b5c44cd8577e18117f_src_print_escape($$String_to_list(_txt_0));
  const _x_1 = (_x_0 + "\"");
  return ("\"" + _x_1);
}

function $0x81c67699424929b5c44cd8577e18117f_src_print_print($0) {
  for (;;) {
    {
      const _val_0 = $0;
      if (_val_0.$ === "JNull") {
        return "null";
      } else if (_val_0.$ === "JBool") {
        const _t_0 = _val_0["b"];
        if (_t_0) {
          return "true";
        } else {
          return "false";
        }
      } else if (_val_0.$ === "JNum") {
        const _raw_0 = _val_0["raw"];
        return _raw_0;
      } else if (_val_0.$ === "JStr") {
        const _s_0 = _val_0["s"];
        return $0x81c67699424929b5c44cd8577e18117f_src_print_quote(_s_0);
      } else if (_val_0.$ === "JSpan") {
        const _src_0 = _val_0["src"];
        const _n_0 = _val_0["n"];
        return $0x81c67699424929b5c44cd8577e18117f_src_print_quote($$0x81c67699424929b5c44cd8577e18117f_src_value_span_str(_src_0, _n_0, (_n_0 === 0)));
      } else if (_val_0.$ === "JArr") {
        const _items_0 = _val_0["items"];
        const _x_0 = $$0x81c67699424929b5c44cd8577e18117f_src_print_print(_items_0);
        const _x_1 = (_x_0 + "]");
        return ("[" + _x_1);
      } else if (_val_0.$ === "JObj") {
        const _pairs_0 = _val_0["pairs"];
        const _x_2 = $$0x81c67699424929b5c44cd8577e18117f_src_print_print(_pairs_0);
        const _x_3 = (_x_2 + "}");
        return ("{" + _x_3);
      } else if (_val_0.$ === "JNil") {
        return "";
      } else if (_val_0.$ === "JCons") {
        const _h_0 = _val_0["head"];
        const _t_1 = _val_0["tail"];
        if (_t_1.$ === "JNil") {
          $0 = _h_0;
          continue;
        } else {
          const _x_4 = $$0x81c67699424929b5c44cd8577e18117f_src_print_print(_t_1);
          const _x_5 = $$0x81c67699424929b5c44cd8577e18117f_src_print_print(_h_0);
          const _x_6 = ("," + _x_4);
          return (_x_5 + _x_6);
        }
      } else if (_val_0.$ === "JPair") {
        const _k_0 = _val_0["key"];
        const _v_0 = _val_0["val"];
        const _t_2 = _val_0["rest"];
        if (_t_2.$ === "JNil") {
          const _x_7 = $$0x81c67699424929b5c44cd8577e18117f_src_print_print(_v_0);
          const _x_8 = $$0x81c67699424929b5c44cd8577e18117f_src_print_quote(_k_0);
          const _x_9 = (":" + _x_7);
          return (_x_8 + _x_9);
        } else {
          const _x_10 = $$0x81c67699424929b5c44cd8577e18117f_src_print_print(_t_2);
          const _x_11 = $$0x81c67699424929b5c44cd8577e18117f_src_print_print(_v_0);
          const _x_12 = ("," + _x_10);
          const _x_13 = (_x_11 + _x_12);
          const _x_14 = $$0x81c67699424929b5c44cd8577e18117f_src_print_quote(_k_0);
          const _x_15 = (":" + _x_13);
          return (_x_14 + _x_15);
        }
      } else {
        const _src_1 = _val_0["src"];
        const _n_1 = _val_0["n"];
        const _v_1 = _val_0["val"];
        const _t_3 = _val_0["rest"];
        if (_t_3.$ === "JNil") {
          const _x_16 = $$0x81c67699424929b5c44cd8577e18117f_src_print_print(_v_1);
          const _x_17 = $$0x81c67699424929b5c44cd8577e18117f_src_print_quote($$0x81c67699424929b5c44cd8577e18117f_src_value_span_str(_src_1, _n_1, (_n_1 === 0)));
          const _x_18 = (":" + _x_16);
          return (_x_17 + _x_18);
        } else {
          const _x_19 = $$0x81c67699424929b5c44cd8577e18117f_src_print_print(_t_3);
          const _x_20 = $$0x81c67699424929b5c44cd8577e18117f_src_print_print(_v_1);
          const _x_21 = ("," + _x_19);
          const _x_22 = (_x_20 + _x_21);
          const _x_23 = $$0x81c67699424929b5c44cd8577e18117f_src_print_quote($$0x81c67699424929b5c44cd8577e18117f_src_value_span_str(_src_1, _n_1, (_n_1 === 0)));
          const _x_24 = (":" + _x_22);
          return (_x_23 + _x_24);
        }
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_print_pretty_go(_val_0, _pad_0, _close_0) {
  if (_val_0.$ === "JNull") {
    return "null";
  } else if (_val_0.$ === "JBool") {
    const _t_0 = _val_0["b"];
    if (_t_0) {
      return "true";
    } else {
      return "false";
    }
  } else if (_val_0.$ === "JNum") {
    const _raw_0 = _val_0["raw"];
    return _raw_0;
  } else if (_val_0.$ === "JStr") {
    const _s_0 = _val_0["s"];
    return $0x81c67699424929b5c44cd8577e18117f_src_print_quote(_s_0);
  } else if (_val_0.$ === "JSpan") {
    const _src_0 = _val_0["src"];
    const _n_0 = _val_0["n"];
    return $0x81c67699424929b5c44cd8577e18117f_src_print_quote($$0x81c67699424929b5c44cd8577e18117f_src_value_span_str(_src_0, _n_0, (_n_0 === 0)));
  } else if (_val_0.$ === "JArr") {
    const _t_1 = _val_0["items"];
    if (_t_1.$ === "JNil") {
      return "[]";
    } else {
      const _inner_0 = ("  " + _pad_0);
      const _x_0 = $$0x81c67699424929b5c44cd8577e18117f_src_print_pretty_go(_t_1, _inner_0, ("\n" + _pad_0));
      const _x_1 = (_x_0 + "]");
      const _x_2 = (_inner_0 + _x_1);
      return ("[\n" + _x_2);
    }
  } else if (_val_0.$ === "JObj") {
    const _t_2 = _val_0["pairs"];
    if (_t_2.$ === "JNil") {
      return "{}";
    } else {
      const _inner_1 = ("  " + _pad_0);
      const _x_3 = $$0x81c67699424929b5c44cd8577e18117f_src_print_pretty_go(_t_2, _inner_1, ("\n" + _pad_0));
      const _x_4 = (_x_3 + "}");
      const _x_5 = (_inner_1 + _x_4);
      return ("{\n" + _x_5);
    }
  } else if (_val_0.$ === "JNil") {
    return "";
  } else if (_val_0.$ === "JCons") {
    const _h_0 = _val_0["head"];
    const _t_3 = _val_0["tail"];
    if (_t_3.$ === "JNil") {
      const _x_6 = $$0x81c67699424929b5c44cd8577e18117f_src_print_pretty_go(_h_0, _pad_0, "");
      return (_x_6 + _close_0);
    } else {
      const _x_7 = $$0x81c67699424929b5c44cd8577e18117f_src_print_pretty_go(_t_3, _pad_0, _close_0);
      const _x_8 = (_pad_0 + _x_7);
      const _x_9 = $$0x81c67699424929b5c44cd8577e18117f_src_print_pretty_go(_h_0, _pad_0, "");
      const _x_10 = (",\n" + _x_8);
      return (_x_9 + _x_10);
    }
  } else if (_val_0.$ === "JPair") {
    const _k_0 = _val_0["key"];
    const _v_0 = _val_0["val"];
    const _t_4 = _val_0["rest"];
    if (_t_4.$ === "JNil") {
      const _x_11 = $$0x81c67699424929b5c44cd8577e18117f_src_print_pretty_go(_v_0, _pad_0, "");
      const _x_12 = (_x_11 + _close_0);
      const _x_13 = $$0x81c67699424929b5c44cd8577e18117f_src_print_quote(_k_0);
      const _x_14 = (": " + _x_12);
      return (_x_13 + _x_14);
    } else {
      const _x_15 = $$0x81c67699424929b5c44cd8577e18117f_src_print_pretty_go(_t_4, _pad_0, _close_0);
      const _x_16 = (_pad_0 + _x_15);
      const _x_17 = $$0x81c67699424929b5c44cd8577e18117f_src_print_pretty_go(_v_0, _pad_0, "");
      const _x_18 = (",\n" + _x_16);
      const _x_19 = (_x_17 + _x_18);
      const _x_20 = $$0x81c67699424929b5c44cd8577e18117f_src_print_quote(_k_0);
      const _x_21 = (": " + _x_19);
      return (_x_20 + _x_21);
    }
  } else {
    const _src_1 = _val_0["src"];
    const _n_1 = _val_0["n"];
    const _v_1 = _val_0["val"];
    const _t_5 = _val_0["rest"];
    if (_t_5.$ === "JNil") {
      const _x_22 = $$0x81c67699424929b5c44cd8577e18117f_src_print_pretty_go(_v_1, _pad_0, "");
      const _x_23 = (_x_22 + _close_0);
      const _x_24 = $$0x81c67699424929b5c44cd8577e18117f_src_print_quote($$0x81c67699424929b5c44cd8577e18117f_src_value_span_str(_src_1, _n_1, (_n_1 === 0)));
      const _x_25 = (": " + _x_23);
      return (_x_24 + _x_25);
    } else {
      const _x_26 = $$0x81c67699424929b5c44cd8577e18117f_src_print_pretty_go(_t_5, _pad_0, _close_0);
      const _x_27 = (_pad_0 + _x_26);
      const _x_28 = $$0x81c67699424929b5c44cd8577e18117f_src_print_pretty_go(_v_1, _pad_0, "");
      const _x_29 = (",\n" + _x_27);
      const _x_30 = (_x_28 + _x_29);
      const _x_31 = $$0x81c67699424929b5c44cd8577e18117f_src_print_quote($$0x81c67699424929b5c44cd8577e18117f_src_value_span_str(_src_1, _n_1, (_n_1 === 0)));
      const _x_32 = (": " + _x_30);
      return (_x_31 + _x_32);
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_print_pretty(_val_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_print_pretty_go(_val_0, "", "");
}

function $0x81c67699424929b5c44cd8577e18117f_src_print_maybe(_mb_0) {
  if (_mb_0.$ === "None") {
    return "<bad>";
  } else {
    const _j_0 = _mb_0["value"];
    return $0x81c67699424929b5c44cd8577e18117f_src_print_print(_j_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0) {
  return {$: "S", "mode": {$: "MDone", "stop": {$: "SEv", "ev": {$: "EErr"}}, "saved": ""}, "stack": {$: "Nil"}, "goal": _goal_0, "done": false, "bad": true};
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur() {
  return {$: "Tuple", "fst": {$: "SEv", "ev": {$: "EErr"}}, "snd": {$: "Cur", "rest": "", "stack": {$: "Nil"}, "done": false, "bad": true}};
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_copy_rev($0, $1, $2, $3) {
  for (;;) {
    {
      const _src_0 = $0;
      const _nn_0 = $1;
      const _zero_0 = $2;
      const _acc_0 = $3;
      if (_src_0 === "") {
        if (_zero_0) {
          return _acc_0;
        } else {
          return _acc_0;
        }
      } else {
        const _h_0 = _src_0.slice(0, char_len(_src_0));
        const _t_0 = _src_0.slice(char_len(_src_0));
        if (_zero_0) {
          return _acc_0;
        } else {
          const _x_0 = ((_nn_0 - 1) >>> 0);
          $0 = _t_0;
          $1 = ((_nn_0 - 1) >>> 0);
          $2 = (_x_0 === 0);
          $3 = {$: "Con", "head": _h_0, "tail": _acc_0};
          continue;
        }
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_expect_val_go(_stack_0) {
  if (_stack_0.$ === "Nil") {
    return true;
  } else {
    const _t_0 = _stack_0["head"];
    if (_t_0.$ === "FArr") {
      const _t_1 = _t_0["slot"];
      if (_t_1.$ === "SVal") {
        return true;
      } else {
        return false;
      }
    } else {
      const _t_2 = _t_0["slot"];
      if (_t_2.$ === "SVal") {
        return true;
      } else {
        return false;
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_expect_val(_stack_0, _done_0) {
  if (_done_0) {
    return false;
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_expect_val_go(_stack_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_expect_str_go(_stack_0) {
  if (_stack_0.$ === "Nil") {
    return true;
  } else {
    const _t_0 = _stack_0["head"];
    if (_t_0.$ === "FArr") {
      const _t_1 = _t_0["slot"];
      if (_t_1.$ === "SVal") {
        return true;
      } else {
        return false;
      }
    } else {
      const _t_2 = _t_0["slot"];
      if (_t_2.$ === "SVal") {
        return true;
      } else if (_t_2.$ === "SKey") {
        return true;
      } else {
        return false;
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_expect_str(_stack_0, _done_0) {
  if (_done_0) {
    return false;
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_expect_str_go(_stack_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_expect_str_for(_stack_0, _goal_0, _done_0) {
  if (_goal_0.$ === "GSkip") {
    const _t_0 = _goal_0["depth"];
    if (_t_0 == 0) {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_expect_val(_stack_0, _done_0);
    } else {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_expect_str(_stack_0, _done_0);
    }
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_expect_str(_stack_0, _done_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_place_spot(_stack_0) {
  if (_stack_0.$ === "Nil") {
    return {$: "Spot", "stack": {$: "Nil"}, "root": true};
  } else {
    const _t_0 = _stack_0["head"];
    if (_t_0.$ === "FArr") {
      const _t_1 = _t_0["slot"];
      if (_t_1.$ === "SVal") {
        const _frames_0 = _stack_0["tail"];
        return {$: "Spot", "stack": {$: "Con", "head": {$: "FArr", "slot": {$: "SCom"}, "fresh": false}, "tail": _frames_0}, "root": false};
      } else {
        return {$: "SpotBad"};
      }
    } else {
      const _t_2 = _t_0["slot"];
      if (_t_2.$ === "SVal") {
        const _frames_2 = _stack_0["tail"];
        return {$: "Spot", "stack": {$: "Con", "head": {$: "FObj", "slot": {$: "SCom"}, "fresh": false}, "tail": _frames_2}, "root": false};
      } else {
        return {$: "SpotBad"};
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val_ok(_ev_0, _rest_0, _goal_0, _stack_0, _root_0) {
  if (_goal_0.$ === "GNext") {
    return {$: "S", "mode": {$: "MDone", "stop": {$: "SEv", "ev": _ev_0}, "saved": _rest_0}, "stack": _stack_0, "goal": {$: "GNext"}, "done": _root_0, "bad": false};
  } else {
    const _t_0 = _goal_0["depth"];
    if (_t_0 == 0) {
      return {$: "S", "mode": {$: "MDone", "stop": {$: "SSkip"}, "saved": _rest_0}, "stack": _stack_0, "goal": {$: "GSkip", "depth": 0}, "done": _root_0, "bad": false};
    } else {
      return {$: "S", "mode": {$: "MIdle"}, "stack": _stack_0, "goal": {$: "GSkip", "depth": _t_0}, "done": false, "bad": false};
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val_on(_ev_0, _rest_0, _goal_0, _spot_0) {
  if (_spot_0.$ === "SpotBad") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  } else {
    const _stack_0 = _spot_0["stack"];
    const _root_0 = _spot_0["root"];
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val_ok(_ev_0, _rest_0, _goal_0, _stack_0, _root_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val(_ev_0, _rest_0, _stack_0, _goal_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val_on(_ev_0, _rest_0, _goal_0, $$0x81c67699424929b5c44cd8577e18117f_src_pull_place_spot(_stack_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_place_key(_ev_0, _rest_0, _frames_0, _goal_0) {
  if (_goal_0.$ === "GNext") {
    return {$: "S", "mode": {$: "MDone", "stop": {$: "SEv", "ev": _ev_0}, "saved": _rest_0}, "stack": {$: "Con", "head": {$: "FObj", "slot": {$: "SCol"}, "fresh": false}, "tail": _frames_0}, "goal": {$: "GNext"}, "done": false, "bad": false};
  } else {
    const _t_0 = _goal_0["depth"];
    if (_t_0 == 0) {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st({$: "GSkip", "depth": 0});
    } else {
      return {$: "S", "mode": {$: "MIdle"}, "stack": {$: "Con", "head": {$: "FObj", "slot": {$: "SCol"}, "fresh": false}, "tail": _frames_0}, "goal": {$: "GSkip", "depth": _t_0}, "done": false, "bad": false};
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_str_ev(_piece_0, _key_0) {
  if (_piece_0.$ === "PSpan") {
    const _cut_0 = _piece_0["cut"];
    const _nn_0 = _piece_0["nn"];
    if (_key_0) {
      return {$: "EKeyS", "src": _cut_0, "nn": _nn_0};
    } else {
      return {$: "EStrS", "src": _cut_0, "nn": _nn_0};
    }
  } else {
    const _body_0 = _piece_0["body"];
    if (_key_0) {
      return {$: "EKey", "body": _body_0};
    } else {
      return {$: "EStr", "body": _body_0};
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_str_cont_on(_goal_0, _spot_0) {
  if (_spot_0.$ === "SpotBad") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  } else {
    const _stack2_0 = _spot_0["stack"];
    return {$: "S", "mode": {$: "MIdle"}, "stack": _stack2_0, "goal": _goal_0, "done": false, "bad": false};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_str_cont(_stack_0, _goal_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_str_cont_on(_goal_0, $$0x81c67699424929b5c44cd8577e18117f_src_pull_place_spot(_stack_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_str_val(_ev_0, _rest_0, _stack_0, _goal_0) {
  if (_goal_0.$ === "GSkip") {
    const _t_0 = _goal_0["depth"];
    if (_t_0 == 0) {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val(_ev_0, _rest_0, _stack_0, {$: "GSkip", "depth": 0});
    } else {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_str_cont(_stack_0, {$: "GSkip", "depth": _t_0});
    }
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val(_ev_0, _rest_0, _stack_0, {$: "GNext"});
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_str_place(_piece_0, _rest_0, _stack_0, _goal_0) {
  if (_stack_0.$ === "Con") {
    const _t_0 = _stack_0["head"];
    if (_t_0.$ === "FObj") {
      const _t_1 = _t_0["slot"];
      if (_t_1.$ === "SKey") {
        const _frames_0 = _stack_0["tail"];
        return $0x81c67699424929b5c44cd8577e18117f_src_pull_place_key($$0x81c67699424929b5c44cd8577e18117f_src_pull_str_ev(_piece_0, true), _rest_0, _frames_0, _goal_0);
      } else {
        const _fresh_1 = _t_0["fresh"];
        const _frames_1 = _stack_0["tail"];
        return $0x81c67699424929b5c44cd8577e18117f_src_pull_str_val($$0x81c67699424929b5c44cd8577e18117f_src_pull_str_ev(_piece_0, false), _rest_0, {$: "Con", "head": {$: "FObj", "slot": _t_1, "fresh": _fresh_1}, "tail": _frames_1}, _goal_0);
      }
    } else {
      const _frames_2 = _stack_0["tail"];
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_str_val($$0x81c67699424929b5c44cd8577e18117f_src_pull_str_ev(_piece_0, false), _rest_0, {$: "Con", "head": _t_0, "tail": _frames_2}, _goal_0);
    }
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_str_val($$0x81c67699424929b5c44cd8577e18117f_src_pull_str_ev(_piece_0, false), _rest_0, _stack_0, _goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_str_skip(_rest_0, _stack_0, _goal_0) {
  if (_goal_0.$ === "GNext") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st({$: "GNext"});
  } else {
    const _depth_0 = _goal_0["depth"];
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_str_place({$: "POwn", "body": ""}, _rest_0, _stack_0, {$: "GSkip", "depth": _depth_0});
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val_ok_here(_ev_0, _goal_0, _stack_0, _root_0) {
  if (_goal_0.$ === "GNext") {
    return {$: "S", "mode": {$: "MRest", "stop": {$: "SEv", "ev": _ev_0}}, "stack": _stack_0, "goal": {$: "GNext"}, "done": _root_0, "bad": false};
  } else {
    const _t_0 = _goal_0["depth"];
    if (_t_0 == 0) {
      return {$: "S", "mode": {$: "MRest", "stop": {$: "SSkip"}}, "stack": _stack_0, "goal": {$: "GSkip", "depth": 0}, "done": _root_0, "bad": false};
    } else {
      return {$: "S", "mode": {$: "MIdle"}, "stack": _stack_0, "goal": {$: "GSkip", "depth": _t_0}, "done": false, "bad": false};
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val_on_here(_ev_0, _goal_0, _spot_0) {
  if (_spot_0.$ === "SpotBad") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  } else {
    const _stack_0 = _spot_0["stack"];
    const _root_0 = _spot_0["root"];
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val_ok_here(_ev_0, _goal_0, _stack_0, _root_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val_here(_ev_0, _stack_0, _goal_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val_on_here(_ev_0, _goal_0, $$0x81c67699424929b5c44cd8577e18117f_src_pull_place_spot(_stack_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_place_key_here(_ev_0, _frames_0, _goal_0) {
  if (_goal_0.$ === "GNext") {
    return {$: "S", "mode": {$: "MRest", "stop": {$: "SEv", "ev": _ev_0}}, "stack": {$: "Con", "head": {$: "FObj", "slot": {$: "SCol"}, "fresh": false}, "tail": _frames_0}, "goal": {$: "GNext"}, "done": false, "bad": false};
  } else {
    const _t_0 = _goal_0["depth"];
    if (_t_0 == 0) {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st({$: "GSkip", "depth": 0});
    } else {
      return {$: "S", "mode": {$: "MIdle"}, "stack": {$: "Con", "head": {$: "FObj", "slot": {$: "SCol"}, "fresh": false}, "tail": _frames_0}, "goal": {$: "GSkip", "depth": _t_0}, "done": false, "bad": false};
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_str_val_here(_ev_0, _stack_0, _goal_0) {
  if (_goal_0.$ === "GSkip") {
    const _t_0 = _goal_0["depth"];
    if (_t_0 == 0) {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val_here(_ev_0, _stack_0, {$: "GSkip", "depth": 0});
    } else {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_str_cont(_stack_0, {$: "GSkip", "depth": _t_0});
    }
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val_here(_ev_0, _stack_0, {$: "GNext"});
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_str_place_here(_piece_0, _stack_0, _goal_0) {
  if (_stack_0.$ === "Con") {
    const _t_0 = _stack_0["head"];
    if (_t_0.$ === "FObj") {
      const _t_1 = _t_0["slot"];
      if (_t_1.$ === "SKey") {
        const _frames_0 = _stack_0["tail"];
        return $0x81c67699424929b5c44cd8577e18117f_src_pull_place_key_here($$0x81c67699424929b5c44cd8577e18117f_src_pull_str_ev(_piece_0, true), _frames_0, _goal_0);
      } else {
        const _fresh_1 = _t_0["fresh"];
        const _frames_1 = _stack_0["tail"];
        return $0x81c67699424929b5c44cd8577e18117f_src_pull_str_val_here($$0x81c67699424929b5c44cd8577e18117f_src_pull_str_ev(_piece_0, false), {$: "Con", "head": {$: "FObj", "slot": _t_1, "fresh": _fresh_1}, "tail": _frames_1}, _goal_0);
      }
    } else {
      const _frames_2 = _stack_0["tail"];
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_str_val_here($$0x81c67699424929b5c44cd8577e18117f_src_pull_str_ev(_piece_0, false), {$: "Con", "head": _t_0, "tail": _frames_2}, _goal_0);
    }
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_str_val_here($$0x81c67699424929b5c44cd8577e18117f_src_pull_str_ev(_piece_0, false), _stack_0, _goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_str_skip_here(_stack_0, _goal_0) {
  if (_goal_0.$ === "GNext") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st({$: "GNext"});
  } else {
    const _depth_0 = _goal_0["depth"];
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_str_place_here({$: "POwn", "body": ""}, _stack_0, {$: "GSkip", "depth": _depth_0});
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_span_kind(_cls_0, _ctrl_0) {
  if (_cls_0.$ === "CQuote") {
    if (_ctrl_0) {
      return {$: "KEnd"};
    } else {
      return {$: "KEnd"};
    }
  } else if (_cls_0.$ === "CBack") {
    if (!_ctrl_0) {
      return {$: "KEsc"};
    } else {
      return {$: "KBad"};
    }
  } else {
    if (_ctrl_0) {
      return {$: "KBad"};
    } else {
      return {$: "KGo"};
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_span_kind_of(_ch_0) {
  const _x_0 = $$Char_to_u32(_ch_0);
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_span_kind($$0x81c67699424929b5c44cd8577e18117f_src_lex_classify(_ch_0), (_x_0 < 32));
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_close_skip_go(_stack_0, _left_0, _root_0) {
  if (_left_0 == 0) {
    return {$: "S", "mode": {$: "MRest", "stop": {$: "SSkip"}}, "stack": _stack_0, "goal": {$: "GSkip", "depth": 0}, "done": _root_0, "bad": false};
  } else {
    return {$: "S", "mode": {$: "MIdle"}, "stack": _stack_0, "goal": {$: "GSkip", "depth": _left_0}, "done": false, "bad": false};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_close_skip(_stack_0, _depth_0, _root_0) {
  if (_depth_0 == 0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st({$: "GSkip", "depth": 0});
  } else {
    const _left_0 = (_depth_0 - 1);
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_close_skip_go(_stack_0, _left_0, _root_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_close_next(_ev_0, _stack_0, _root_0) {
  return {$: "S", "mode": {$: "MRest", "stop": {$: "SEv", "ev": _ev_0}}, "stack": _stack_0, "goal": {$: "GNext"}, "done": _root_0, "bad": false};
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_close_out(_ev_0, _frames_0, _goal_0) {
  if (_frames_0.$ === "Nil") {
    if (_goal_0.$ === "GNext") {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_close_next(_ev_0, {$: "Nil"}, true);
    } else {
      const _depth_0 = _goal_0["depth"];
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_close_skip({$: "Nil"}, _depth_0, true);
    }
  } else {
    const _t_0 = _frames_0["head"];
    if (_t_0.$ === "FArr") {
      const _t_1 = _t_0["slot"];
      if (_t_1.$ === "SVal") {
        const _outer_0 = _frames_0["tail"];
        if (_goal_0.$ === "GNext") {
          return $0x81c67699424929b5c44cd8577e18117f_src_pull_close_next(_ev_0, {$: "Con", "head": {$: "FArr", "slot": {$: "SCom"}, "fresh": false}, "tail": _outer_0}, false);
        } else {
          const _depth_1 = _goal_0["depth"];
          return $0x81c67699424929b5c44cd8577e18117f_src_pull_close_skip({$: "Con", "head": {$: "FArr", "slot": {$: "SCom"}, "fresh": false}, "tail": _outer_0}, _depth_1, false);
        }
      } else {
        return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
      }
    } else {
      const _t_2 = _t_0["slot"];
      if (_t_2.$ === "SVal") {
        const _outer_2 = _frames_0["tail"];
        if (_goal_0.$ === "GNext") {
          return $0x81c67699424929b5c44cd8577e18117f_src_pull_close_next(_ev_0, {$: "Con", "head": {$: "FObj", "slot": {$: "SCom"}, "fresh": false}, "tail": _outer_2}, false);
        } else {
          const _depth_2 = _goal_0["depth"];
          return $0x81c67699424929b5c44cd8577e18117f_src_pull_close_skip({$: "Con", "head": {$: "FObj", "slot": {$: "SCom"}, "fresh": false}, "tail": _outer_2}, _depth_2, false);
        }
      } else {
        return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_close_arr(_stack_0, _goal_0) {
  if (_stack_0.$ === "Con") {
    const _t_0 = _stack_0["head"];
    if (_t_0.$ === "FArr") {
      const _t_1 = _t_0["slot"];
      if (_t_1.$ === "SVal") {
        const _t_2 = _t_0["fresh"];
        if (_t_2) {
          const _frames_0 = _stack_0["tail"];
          return $0x81c67699424929b5c44cd8577e18117f_src_pull_close_out({$: "EEndArr"}, _frames_0, _goal_0);
        } else {
          return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
        }
      } else if (_t_1.$ === "SCom") {
        const _frames_2 = _stack_0["tail"];
        return $0x81c67699424929b5c44cd8577e18117f_src_pull_close_out({$: "EEndArr"}, _frames_2, _goal_0);
      } else {
        return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
      }
    } else {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
    }
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_close_obj(_stack_0, _goal_0) {
  if (_stack_0.$ === "Con") {
    const _t_0 = _stack_0["head"];
    if (_t_0.$ === "FObj") {
      const _t_1 = _t_0["slot"];
      if (_t_1.$ === "SKey") {
        const _t_2 = _t_0["fresh"];
        if (_t_2) {
          const _frames_0 = _stack_0["tail"];
          return $0x81c67699424929b5c44cd8577e18117f_src_pull_close_out({$: "EEndObj"}, _frames_0, _goal_0);
        } else {
          return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
        }
      } else if (_t_1.$ === "SCom") {
        const _frames_2 = _stack_0["tail"];
        return $0x81c67699424929b5c44cd8577e18117f_src_pull_close_out({$: "EEndObj"}, _frames_2, _goal_0);
      } else {
        return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
      }
    } else {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
    }
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_comma(_stack_0, _goal_0) {
  if (_stack_0.$ === "Con") {
    const _t_0 = _stack_0["head"];
    if (_t_0.$ === "FArr") {
      const _t_1 = _t_0["slot"];
      if (_t_1.$ === "SCom") {
        const _frames_0 = _stack_0["tail"];
        return {$: "S", "mode": {$: "MIdle"}, "stack": {$: "Con", "head": {$: "FArr", "slot": {$: "SVal"}, "fresh": false}, "tail": _frames_0}, "goal": _goal_0, "done": false, "bad": false};
      } else {
        return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
      }
    } else {
      const _t_2 = _t_0["slot"];
      if (_t_2.$ === "SCom") {
        const _frames_2 = _stack_0["tail"];
        return {$: "S", "mode": {$: "MIdle"}, "stack": {$: "Con", "head": {$: "FObj", "slot": {$: "SKey"}, "fresh": false}, "tail": _frames_2}, "goal": _goal_0, "done": false, "bad": false};
      } else {
        return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
      }
    }
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_colon(_stack_0, _goal_0) {
  if (_stack_0.$ === "Con") {
    const _t_0 = _stack_0["head"];
    if (_t_0.$ === "FObj") {
      const _t_1 = _t_0["slot"];
      if (_t_1.$ === "SCol") {
        const _frames_0 = _stack_0["tail"];
        return {$: "S", "mode": {$: "MIdle"}, "stack": {$: "Con", "head": {$: "FObj", "slot": {$: "SVal"}, "fresh": false}, "tail": _frames_0}, "goal": _goal_0, "done": false, "bad": false};
      } else {
        return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
      }
    } else {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
    }
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_arr_go(_stack_0, _goal_0) {
  if (_goal_0.$ === "GNext") {
    return {$: "S", "mode": {$: "MRest", "stop": {$: "SEv", "ev": {$: "EBeginArr"}}}, "stack": _stack_0, "goal": {$: "GNext"}, "done": false, "bad": false};
  } else {
    const _depth_0 = _goal_0["depth"];
    return {$: "S", "mode": {$: "MIdle"}, "stack": _stack_0, "goal": {$: "GSkip", "depth": nat_chk(_depth_0 + 1)}, "done": false, "bad": false};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_arr_if(_stack_0, _goal_0, _ok_0) {
  if (_ok_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_arr_go({$: "Con", "head": {$: "FArr", "slot": {$: "SVal"}, "fresh": true}, "tail": _stack_0}, _goal_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_arr(_stack_0, _goal_0, _done_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_arr_if(_stack_0, _goal_0, $$0x81c67699424929b5c44cd8577e18117f_src_pull_expect_val(_stack_0, _done_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_obj_go(_stack_0, _goal_0) {
  if (_goal_0.$ === "GNext") {
    return {$: "S", "mode": {$: "MRest", "stop": {$: "SEv", "ev": {$: "EBeginObj"}}}, "stack": _stack_0, "goal": {$: "GNext"}, "done": false, "bad": false};
  } else {
    const _depth_0 = _goal_0["depth"];
    return {$: "S", "mode": {$: "MIdle"}, "stack": _stack_0, "goal": {$: "GSkip", "depth": nat_chk(_depth_0 + 1)}, "done": false, "bad": false};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_obj_if(_stack_0, _goal_0, _ok_0) {
  if (_ok_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_obj_go({$: "Con", "head": {$: "FObj", "slot": {$: "SKey"}, "fresh": true}, "tail": _stack_0}, _goal_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_obj(_stack_0, _goal_0, _done_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_obj_if(_stack_0, _goal_0, $$0x81c67699424929b5c44cd8577e18117f_src_pull_expect_val(_stack_0, _done_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_go(_tok_0, _stack_0, _goal_0, _done_0) {
  if (_tok_0.$ === "TOpenArr") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_arr(_stack_0, _goal_0, _done_0);
  } else if (_tok_0.$ === "TOpenObj") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_obj(_stack_0, _goal_0, _done_0);
  } else if (_tok_0.$ === "TCloseArr") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_close_arr(_stack_0, _goal_0);
  } else if (_tok_0.$ === "TCloseObj") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_close_obj(_stack_0, _goal_0);
  } else if (_tok_0.$ === "TColon") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_colon(_stack_0, _goal_0);
  } else if (_tok_0.$ === "TComma") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_comma(_stack_0, _goal_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_on(_tok_0, _stack_0, _goal_0, _done_0) {
  if (_done_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_go(_tok_0, _stack_0, _goal_0, false);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_idle_space(_stack_0, _goal_0, _done_0) {
  return {$: "S", "mode": {$: "MIdle"}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_look_quote(_stack_0, _goal_0, _done_0, _ok_0) {
  if (_ok_0) {
    return {$: "S", "mode": {$: "MQuote"}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_look_word(_ch_0, _stack_0, _goal_0, _done_0, _ok_0) {
  if (_ok_0) {
    return {$: "S", "mode": {$: "MWord", "buf": {$: "Con", "head": _ch_0, "tail": {$: "Nil"}}, "nn": 1, "num": $$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step({$: "NStart"}, $$Char_to_u32(_ch_0))}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_look_plan(_ch_0, _stack_0, _goal_0, _done_0, _cls_0) {
  if (_cls_0.$ === "CSpace") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_idle_space(_stack_0, _goal_0, _done_0);
  } else if (_cls_0.$ === "CPunct") {
    const _tok_0 = _cls_0["t"];
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_on(_tok_0, _stack_0, _goal_0, _done_0);
  } else if (_cls_0.$ === "CQuote") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_look_quote(_stack_0, _goal_0, _done_0, $$0x81c67699424929b5c44cd8577e18117f_src_pull_expect_str_for(_stack_0, _goal_0, _done_0));
  } else if (_cls_0.$ === "CBack") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_look_word(_ch_0, _stack_0, _goal_0, _done_0, $$0x81c67699424929b5c44cd8577e18117f_src_pull_expect_val(_stack_0, _done_0));
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_idle_eof(_stack_0, _goal_0, _done_0, _bad_0) {
  if (_goal_0.$ === "GNext") {
    if (_done_0) {
      if (!_bad_0) {
        return {$: "Tuple", "fst": {$: "SEv", "ev": {$: "EEnd"}}, "snd": {$: "Cur", "rest": "", "stack": _stack_0, "done": true, "bad": false}};
      } else {
        return $0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur();
      }
    } else {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur();
    }
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur();
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_kind_num(_ok_0) {
  if (_ok_0) {
    return {$: "ANum"};
  } else {
    return {$: "ABad"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_kind_go(_num_0, _is_null_0, _is_true_0, _is_false_0) {
  if (_is_null_0) {
    return {$: "ANull"};
  } else {
    if (_is_true_0) {
      return {$: "ATrue"};
    } else {
      if (_is_false_0) {
        return {$: "AFalse"};
      } else {
        return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_kind_num($$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_done(_num_0));
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_kind(_cut_0, _nn_0, _num_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_kind_go(_num_0, $$0x81c67699424929b5c44cd8577e18117f_src_value_span_eq(_cut_0, _nn_0, "null"), $$0x81c67699424929b5c44cd8577e18117f_src_value_span_eq(_cut_0, _nn_0, "true"), $$0x81c67699424929b5c44cd8577e18117f_src_value_span_eq(_cut_0, _nn_0, "false"));
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_eof_place(_atom_0, _cut_0, _nn_0, _stack_0, _goal_0) {
  if (_atom_0.$ === "ABad") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  } else if (_atom_0.$ === "ANull") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val({$: "ENull"}, "", _stack_0, _goal_0);
  } else if (_atom_0.$ === "ATrue") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val({$: "EBool", "b": true}, "", _stack_0, _goal_0);
  } else if (_atom_0.$ === "AFalse") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val({$: "EBool", "b": false}, "", _stack_0, _goal_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val({$: "ENum", "src": _cut_0, "nn": _nn_0}, "", _stack_0, _goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_lay_plan(_stack_0, _goal_0, _cls_0) {
  if (_cls_0.$ === "CSpace") {
    return {$: "S", "mode": {$: "MIdle"}, "stack": _stack_0, "goal": _goal_0, "done": false, "bad": false};
  } else if (_cls_0.$ === "CPunct") {
    const _tok_0 = _cls_0["t"];
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_punct_on(_tok_0, _stack_0, _goal_0, false);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_see_more_on(_goal_0, _cls_0, _spot_0) {
  if (_spot_0.$ === "SpotBad") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  } else {
    const _stack_0 = _spot_0["stack"];
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_lay_plan(_stack_0, _goal_0, _cls_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_see_more(_stack_0, _goal_0, _cls_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_see_more_on(_goal_0, _cls_0, $$0x81c67699424929b5c44cd8577e18117f_src_pull_place_spot(_stack_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_special(_cp_0) {
  const _x_0 = (_cp_0 === 123);
  const _x_1 = (_cp_0 === 125);
  const _x_2 = (_cp_0 === 93);
  const _x_3 = (_x_0 || _x_1);
  const _x_4 = (_cp_0 === 92);
  const _x_5 = (_x_2 || _x_3);
  const _x_6 = (_cp_0 === 91);
  const _x_7 = (_x_4 || _x_5);
  const _x_8 = (_cp_0 === 58);
  const _x_9 = (_x_6 || _x_7);
  const _x_10 = (_cp_0 === 44);
  const _x_11 = (_x_8 || _x_9);
  const _x_12 = (_cp_0 === 34);
  const _x_13 = (_x_10 || _x_11);
  const _x_14 = (_cp_0 === 32);
  const _x_15 = (_x_12 || _x_13);
  const _x_16 = (_cp_0 === 13);
  const _x_17 = (_x_14 || _x_15);
  const _x_18 = (_cp_0 === 10);
  const _x_19 = (_x_16 || _x_17);
  const _x_20 = (_cp_0 === 9);
  const _x_21 = (_x_18 || _x_19);
  return (_x_20 || _x_21);
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_step(_ch_0, _cp_0, _buf_0, _nn_0, _num_0) {
  return {$: "WMore", "buf": {$: "Con", "head": _ch_0, "tail": _buf_0}, "nn": ((_nn_0 + 1) >>> 0), "num": $$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step(_num_0, _cp_0)};
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_keep_go(_ch_0, _cp_0, _buf_0, _nn_0, _num_0, _keep_0) {
  if (_keep_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_step(_ch_0, _cp_0, _buf_0, _nn_0, _num_0);
  } else {
    return {$: "WStop", "buf": _buf_0, "nn": _nn_0, "num": _num_0, "ch": _ch_0};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_digit_go(_ch_0, _cp_0, _buf_0, _nn_0, _num_0, _dig_0) {
  if (_dig_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_step(_ch_0, _cp_0, _buf_0, _nn_0, _num_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_keep_go(_ch_0, _cp_0, _buf_0, _nn_0, _num_0, $$Bool_not($$0x81c67699424929b5c44cd8577e18117f_src_pull_word_special(_cp_0)));
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_decide(_ch_0, _cp_0, _buf_0, _nn_0, _num_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_digit_go(_ch_0, _cp_0, _buf_0, _nn_0, _num_0, $$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_digit(_cp_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_run($0, $1) {
  for (;;) {
    {
      const _txt_0 = $0;
      const _st_0 = $1;
      if (_txt_0 === "") {
        if (_st_0.$ === "WStop") {
          const _buf_0 = _st_0["buf"];
          const _nn_0 = _st_0["nn"];
          const _num_0 = _st_0["num"];
          const _ch_0 = _st_0["ch"];
          return {$: "Tuple", "fst": "", "snd": {$: "WStop", "buf": _buf_0, "nn": _nn_0, "num": _num_0, "ch": _ch_0}};
        } else if (_st_0.$ === "WEof") {
          const _buf_1 = _st_0["buf"];
          const _nn_1 = _st_0["nn"];
          const _num_1 = _st_0["num"];
          return {$: "Tuple", "fst": "", "snd": {$: "WEof", "buf": _buf_1, "nn": _nn_1, "num": _num_1}};
        } else {
          const _buf_2 = _st_0["buf"];
          const _nn_2 = _st_0["nn"];
          const _num_2 = _st_0["num"];
          return {$: "Tuple", "fst": "", "snd": {$: "WEof", "buf": _buf_2, "nn": _nn_2, "num": _num_2}};
        }
      } else {
        const _c_0 = _txt_0.slice(0, char_len(_txt_0));
        const _t_0 = _txt_0.slice(char_len(_txt_0));
        if (_st_0.$ === "WStop") {
          const _buf_3 = _st_0["buf"];
          const _nn_3 = _st_0["nn"];
          const _num_3 = _st_0["num"];
          const _ch_1 = _st_0["ch"];
          return {$: "Tuple", "fst": (_c_0 + _t_0), "snd": {$: "WStop", "buf": _buf_3, "nn": _nn_3, "num": _num_3, "ch": _ch_1}};
        } else if (_st_0.$ === "WEof") {
          const _buf_4 = _st_0["buf"];
          const _nn_4 = _st_0["nn"];
          const _num_4 = _st_0["num"];
          return {$: "Tuple", "fst": (_c_0 + _t_0), "snd": {$: "WEof", "buf": _buf_4, "nn": _nn_4, "num": _num_4}};
        } else {
          const _buf_5 = _st_0["buf"];
          const _nn_5 = _st_0["nn"];
          const _num_5 = _st_0["num"];
          $0 = _t_0;
          $1 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_word_decide(_c_0, $$Char_to_u32(_c_0), _buf_5, _nn_5, _num_5);
          continue;
        }
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_drop($0) {
  for (;;) {
    {
      const _txt_0 = $0;
      if (_txt_0 === "") {
        return true;
      } else {
        const _t_0 = _txt_0.slice(char_len(_txt_0));
        $0 = _t_0;
        continue;
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_forget($0) {
  for (;;) {
    {
      const _buf_0 = $0;
      if (_buf_0.$ === "Nil") {
        return true;
      } else {
        const _t_0 = _buf_0["tail"];
        $0 = _t_0;
        continue;
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_err(_goal_0, _dropped_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_dead(_goal_0, _dropped_0, _buf_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_err(_goal_0, $$0x81c67699424929b5c44cd8577e18117f_src_pull_word_forget(_buf_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_jump_keep(_dropped_0, _st_0) {
  const _mode_0 = _st_0["mode"];
  const _stack_0 = _st_0["stack"];
  const _goal_0 = _st_0["goal"];
  const _done_0 = _st_0["done"];
  const _bad_0 = _st_0["bad"];
  return {$: "S", "mode": _mode_0, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": _bad_0};
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_jump_unless_done(_rest_0, _st_0) {
  const _t_0 = _st_0["mode"];
  if (_t_0.$ === "MDone") {
    const _stop_0 = _t_0["stop"];
    const _saved_0 = _t_0["saved"];
    const _stack_0 = _st_0["stack"];
    const _goal_0 = _st_0["goal"];
    const _done_0 = _st_0["done"];
    const _bad_0 = _st_0["bad"];
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_jump_keep($$0x81c67699424929b5c44cd8577e18117f_src_pull_word_drop(_rest_0), {$: "S", "mode": {$: "MDone", "stop": _stop_0, "saved": _saved_0}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": _bad_0});
  } else {
    const _stack_1 = _st_0["stack"];
    const _goal_1 = _st_0["goal"];
    const _done_1 = _st_0["done"];
    const _bad_1 = _st_0["bad"];
    return {$: "S", "mode": {$: "MJump", "rest": _rest_0, "mode": _t_0}, "stack": _stack_1, "goal": _goal_1, "done": _done_1, "bad": _bad_1};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_eof_raw(_raw_0, _nn_0, _num_0, _stack_0, _goal_0) {
  if (_goal_0.$ === "GSkip") {
    const _t_0 = _goal_0["depth"];
    if (_t_0 == 0) {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_eof_place($$0x81c67699424929b5c44cd8577e18117f_src_pull_word_kind(_raw_0, _nn_0, _num_0), _raw_0, _nn_0, _stack_0, {$: "GSkip", "depth": 0});
    } else {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_err({$: "GSkip", "depth": _t_0}, $$0x81c67699424929b5c44cd8577e18117f_src_pull_word_drop(_raw_0));
    }
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_eof_place($$0x81c67699424929b5c44cd8577e18117f_src_pull_word_kind(_raw_0, _nn_0, _num_0), _raw_0, _nn_0, _stack_0, {$: "GNext"});
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_eof_at(_dropped_0, _buf_0, _nn_0, _num_0, _stack_0, _goal_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_eof_raw($$0x81c67699424929b5c44cd8577e18117f_src_lex_text(_buf_0), _nn_0, _num_0, _stack_0, _goal_0);
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_skip(_rest_0, _ch_0, _stack_0, _goal_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_jump_unless_done(_rest_0, $$0x81c67699424929b5c44cd8577e18117f_src_pull_see_more(_stack_0, _goal_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_classify(_ch_0)));
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_goal(_ev_0, _ch_0, _rest_0, _stack_0, _goal_0) {
  if (_goal_0.$ === "GNext") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val(_ev_0, (_ch_0 + _rest_0), _stack_0, {$: "GNext"});
  } else {
    const _t_0 = _goal_0["depth"];
    if (_t_0 == 0) {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_place_val(_ev_0, (_ch_0 + _rest_0), _stack_0, {$: "GSkip", "depth": 0});
    } else {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_skip(_rest_0, _ch_0, _stack_0, {$: "GSkip", "depth": _t_0});
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_junk(_goal_0, _dropped_0, _rest_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_err(_goal_0, $$0x81c67699424929b5c44cd8577e18117f_src_pull_word_drop(_rest_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_atom(_rest_0, _ch_0, _raw_0, _nn_0, _stack_0, _goal_0, _atom_0) {
  if (_atom_0.$ === "ABad") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_junk(_goal_0, $$0x81c67699424929b5c44cd8577e18117f_src_pull_word_drop(_raw_0), (_ch_0 + _rest_0));
  } else if (_atom_0.$ === "ANull") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_goal({$: "ENull"}, _ch_0, _rest_0, _stack_0, _goal_0);
  } else if (_atom_0.$ === "ATrue") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_goal({$: "EBool", "b": true}, _ch_0, _rest_0, _stack_0, _goal_0);
  } else if (_atom_0.$ === "AFalse") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_goal({$: "EBool", "b": false}, _ch_0, _rest_0, _stack_0, _goal_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_goal({$: "ENum", "src": _raw_0, "nn": _nn_0}, _ch_0, _rest_0, _stack_0, _goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_raw(_rest_0, _ch_0, _raw_0, _nn_0, _num_0, _stack_0, _goal_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_atom(_rest_0, _ch_0, _raw_0, _nn_0, _stack_0, _goal_0, $$0x81c67699424929b5c44cd8577e18117f_src_pull_word_kind(_raw_0, _nn_0, _num_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_stop(_rest_0, _ch_0, _buf_0, _nn_0, _num_0, _stack_0, _goal_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_raw(_rest_0, _ch_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_text(_buf_0), _nn_0, _num_0, _stack_0, _goal_0);
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_fail(_goal_0, _dropped_0, _buf_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_dead(_goal_0, true, _buf_0);
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_at(_got_0, _stack_0, _goal_0) {
  const _rest_0 = _got_0["fst"];
  const _t_0 = _got_0["snd"];
  if (_t_0.$ === "WEof") {
    const _buf_0 = _t_0["buf"];
    const _nn_0 = _t_0["nn"];
    const _num_0 = _t_0["num"];
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_eof_at($$0x81c67699424929b5c44cd8577e18117f_src_pull_word_drop(_rest_0), _buf_0, _nn_0, _num_0, _stack_0, _goal_0);
  } else if (_t_0.$ === "WStop") {
    const _buf_1 = _t_0["buf"];
    const _nn_1 = _t_0["nn"];
    const _num_1 = _t_0["num"];
    const _ch_0 = _t_0["ch"];
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_stop(_rest_0, _ch_0, _buf_1, _nn_1, _num_1, _stack_0, _goal_0);
  } else {
    const _buf_2 = _t_0["buf"];
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_fail(_goal_0, $$0x81c67699424929b5c44cd8577e18117f_src_pull_word_drop(_rest_0), _buf_2);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst(_txt_0, _buf_0, _nn_0, _num_0, _stack_0, _goal_0, _bad_0) {
  if (_bad_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_dead(_goal_0, $$0x81c67699424929b5c44cd8577e18117f_src_pull_word_drop(_txt_0), _buf_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_at($$0x81c67699424929b5c44cd8577e18117f_src_pull_word_run(_txt_0, {$: "WMore", "buf": _buf_0, "nn": _nn_0, "num": _num_0}), _stack_0, _goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_span_esc(_cut_0, _nn_0, _stack_0, _goal_0, _done_0) {
  if (_goal_0.$ === "GNext") {
    return {$: "S", "mode": {$: "MEsc", "buf": $$0x81c67699424929b5c44cd8577e18117f_src_pull_copy_rev(_cut_0, _nn_0, (_nn_0 === 0), {$: "Nil"})}, "stack": _stack_0, "goal": {$: "GNext"}, "done": _done_0, "bad": false};
  } else {
    const _depth_0 = _goal_0["depth"];
    return {$: "S", "mode": {$: "MSkEsc"}, "stack": _stack_0, "goal": {$: "GSkip", "depth": _depth_0}, "done": _done_0, "bad": false};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_span_advance(_key_0, _cut_0, _nn_0, _stack_0, _goal_0, _done_0) {
  if (_key_0.$ === "KGo") {
    return {$: "S", "mode": {$: "MSpan", "cut": _cut_0, "nn": ((_nn_0 + 1) >>> 0)}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else if (_key_0.$ === "KEnd") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_str_place_here({$: "PSpan", "cut": _cut_0, "nn": _nn_0}, _stack_0, _goal_0);
  } else if (_key_0.$ === "KEsc") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_span_esc(_cut_0, _nn_0, _stack_0, _goal_0, _done_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_quote_go(_key_0, _ch_0, _tl_0, _stack_0, _goal_0, _done_0) {
  if (_key_0.$ === "KGo") {
    return {$: "S", "mode": {$: "MSpan", "cut": (_ch_0 + _tl_0), "nn": 1}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else if (_key_0.$ === "KEnd") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_str_place_here({$: "PSpan", "cut": "", "nn": 0}, _stack_0, _goal_0);
  } else if (_key_0.$ === "KEsc") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_span_esc("", 0, _stack_0, _goal_0, _done_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_quote_first(_ch_0, _tl_0, _stack_0, _goal_0, _done_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_quote_go($$0x81c67699424929b5c44cd8577e18117f_src_pull_span_kind_of(_ch_0), _ch_0, _tl_0, _stack_0, _goal_0, _done_0);
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_advance(_key_0, _stack_0, _goal_0, _done_0) {
  if (_key_0.$ === "KGo") {
    return {$: "S", "mode": {$: "MSkStr"}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else if (_key_0.$ === "KEnd") {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_str_skip_here(_stack_0, _goal_0);
  } else if (_key_0.$ === "KEsc") {
    return {$: "S", "mode": {$: "MSkEsc"}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_copy_hit_go(_ch_0, _tl_0, _buf_0, _stack_0, _goal_0, _done_0, _cls_0, _ctrl_0) {
  if (_cls_0.$ === "CQuote") {
    if (_ctrl_0) {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_str_place({$: "POwn", "body": $$0x81c67699424929b5c44cd8577e18117f_src_lex_text(_buf_0)}, _tl_0, _stack_0, _goal_0);
    } else {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_str_place({$: "POwn", "body": $$0x81c67699424929b5c44cd8577e18117f_src_lex_text(_buf_0)}, _tl_0, _stack_0, _goal_0);
    }
  } else if (_cls_0.$ === "CBack") {
    if (!_ctrl_0) {
      return {$: "S", "mode": {$: "MEsc", "buf": _buf_0}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
    } else {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
    }
  } else {
    if (_ctrl_0) {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
    } else {
      return {$: "S", "mode": {$: "MCopy", "buf": {$: "Con", "head": _ch_0, "tail": _buf_0}}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_copy_hit(_ch_0, _tl_0, _buf_0, _stack_0, _goal_0, _done_0, _bad_0, _cls_0, _ctrl_0) {
  if (_bad_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_copy_hit_go(_ch_0, _tl_0, _buf_0, _stack_0, _goal_0, _done_0, _cls_0, _ctrl_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_esc_put(_tl_0, _buf_0, _stack_0, _goal_0, _done_0, _got_0) {
  if (_got_0.$ === "Some") {
    const _ch_0 = _got_0["value"];
    return {$: "S", "mode": {$: "MCopy", "buf": {$: "Con", "head": _ch_0, "tail": _buf_0}}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_esc_hit_go(_ch_0, _tl_0, _buf_0, _stack_0, _goal_0, _done_0, _is_u_0) {
  if (_is_u_0) {
    return {$: "S", "mode": {$: "MUni", "left": 3, "acc": 0, "buf": _buf_0}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_esc_put(_tl_0, _buf_0, _stack_0, _goal_0, _done_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_unescape(_ch_0));
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_esc_hit(_ch_0, _tl_0, _buf_0, _stack_0, _goal_0, _done_0, _bad_0) {
  if (_bad_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  } else {
    const _x_0 = $$Char_to_u32(_ch_0);
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_esc_hit_go(_ch_0, _tl_0, _buf_0, _stack_0, _goal_0, _done_0, (_x_0 === 117));
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_uni_end_go(_tl_0, _cp_0, _buf_0, _stack_0, _goal_0, _done_0, _sur_0) {
  if (_sur_0.$ === "SOk") {
    return {$: "S", "mode": {$: "MCopy", "buf": {$: "Con", "head": $$Char_from_u32(_cp_0), "tail": _buf_0}}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else if (_sur_0.$ === "SHi") {
    return {$: "S", "mode": {$: "MHi", "hi": _cp_0, "buf": _buf_0}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_uni_end(_tl_0, _cp_0, _buf_0, _stack_0, _goal_0, _done_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_uni_end_go(_tl_0, _cp_0, _buf_0, _stack_0, _goal_0, _done_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_sur(_cp_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_uni_put(_tl_0, _left_0, _acc_0, _dig_0, _buf_0, _stack_0, _goal_0, _done_0) {
  if (_left_0 == 0) {
    const _x_0 = (Math.imul(_acc_0, 16) >>> 0);
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_uni_end(_tl_0, ((_x_0 + _dig_0) >>> 0), _buf_0, _stack_0, _goal_0, _done_0);
  } else {
    const _p_0 = (_left_0 - 1);
    const _x_1 = (Math.imul(_acc_0, 16) >>> 0);
    return {$: "S", "mode": {$: "MUni", "left": _p_0, "acc": ((_x_1 + _dig_0) >>> 0), "buf": _buf_0}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_uni_hit_go(_ch_0, _tl_0, _left_0, _acc_0, _buf_0, _stack_0, _goal_0, _done_0, _ok_0) {
  if (_ok_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_uni_put(_tl_0, _left_0, _acc_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_hex(_ch_0), _buf_0, _stack_0, _goal_0, _done_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_uni_hit(_ch_0, _tl_0, _left_0, _acc_0, _buf_0, _stack_0, _goal_0, _done_0, _bad_0) {
  if (_bad_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_uni_hit_go(_ch_0, _tl_0, _left_0, _acc_0, _buf_0, _stack_0, _goal_0, _done_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_hex_ok($$Char_to_u32(_ch_0)));
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_hi_hit_go(_tl_0, _hi_0, _buf_0, _stack_0, _goal_0, _done_0, _cls_0) {
  if (_cls_0.$ === "CBack") {
    return {$: "S", "mode": {$: "MHiEsc", "hi": _hi_0, "buf": _buf_0}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_hi_hit(_tl_0, _hi_0, _buf_0, _stack_0, _goal_0, _done_0, _bad_0, _cls_0) {
  if (_bad_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_hi_hit_go(_tl_0, _hi_0, _buf_0, _stack_0, _goal_0, _done_0, _cls_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_hiesc_hit_go(_tl_0, _hi_0, _buf_0, _stack_0, _goal_0, _done_0, _is_u_0) {
  if (_is_u_0) {
    return {$: "S", "mode": {$: "MLo", "left": 3, "acc": 0, "hi": _hi_0, "buf": _buf_0}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_hiesc_hit(_ch_0, _tl_0, _hi_0, _buf_0, _stack_0, _goal_0, _done_0, _bad_0) {
  if (_bad_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  } else {
    const _x_0 = $$Char_to_u32(_ch_0);
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_hiesc_hit_go(_tl_0, _hi_0, _buf_0, _stack_0, _goal_0, _done_0, (_x_0 === 117));
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_lo_end_go(_tl_0, _lo_0, _hi_0, _buf_0, _stack_0, _goal_0, _done_0, _sur_0) {
  if (_sur_0.$ === "SLo") {
    return {$: "S", "mode": {$: "MCopy", "buf": {$: "Con", "head": $$Char_from_u32($$0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_pair(_hi_0, _lo_0)), "tail": _buf_0}}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_lo_end(_tl_0, _lo_0, _hi_0, _buf_0, _stack_0, _goal_0, _done_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_lo_end_go(_tl_0, _lo_0, _hi_0, _buf_0, _stack_0, _goal_0, _done_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_sur(_lo_0));
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_lo_put(_tl_0, _left_0, _acc_0, _hi_0, _dig_0, _buf_0, _stack_0, _goal_0, _done_0) {
  if (_left_0 == 0) {
    const _x_0 = (Math.imul(_acc_0, 16) >>> 0);
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_lo_end(_tl_0, ((_x_0 + _dig_0) >>> 0), _hi_0, _buf_0, _stack_0, _goal_0, _done_0);
  } else {
    const _p_0 = (_left_0 - 1);
    const _x_1 = (Math.imul(_acc_0, 16) >>> 0);
    return {$: "S", "mode": {$: "MLo", "left": _p_0, "acc": ((_x_1 + _dig_0) >>> 0), "hi": _hi_0, "buf": _buf_0}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_lo_hit_go(_ch_0, _tl_0, _left_0, _acc_0, _hi_0, _buf_0, _stack_0, _goal_0, _done_0, _ok_0) {
  if (_ok_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_lo_put(_tl_0, _left_0, _acc_0, _hi_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_hex(_ch_0), _buf_0, _stack_0, _goal_0, _done_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_lo_hit(_ch_0, _tl_0, _left_0, _acc_0, _hi_0, _buf_0, _stack_0, _goal_0, _done_0, _bad_0) {
  if (_bad_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_lo_hit_go(_ch_0, _tl_0, _left_0, _acc_0, _hi_0, _buf_0, _stack_0, _goal_0, _done_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_hex_ok($$Char_to_u32(_ch_0)));
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_esc_put(_tl_0, _stack_0, _goal_0, _done_0, _got_0) {
  if (_got_0.$ === "Some") {
    return {$: "S", "mode": {$: "MSkStr"}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_esc_go(_ch_0, _tl_0, _stack_0, _goal_0, _done_0, _is_u_0) {
  if (_is_u_0) {
    return {$: "S", "mode": {$: "MSkUni", "left": 3, "acc": 0}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_esc_put(_tl_0, _stack_0, _goal_0, _done_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_unescape(_ch_0));
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_esc(_ch_0, _tl_0, _stack_0, _goal_0, _done_0, _bad_0) {
  if (_bad_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  } else {
    const _x_0 = $$Char_to_u32(_ch_0);
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_esc_go(_ch_0, _tl_0, _stack_0, _goal_0, _done_0, (_x_0 === 117));
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_uni_end_go(_tl_0, _stack_0, _goal_0, _done_0, _sur_0, _cp_0) {
  if (_sur_0.$ === "SOk") {
    return {$: "S", "mode": {$: "MSkStr"}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else if (_sur_0.$ === "SHi") {
    return {$: "S", "mode": {$: "MSkHi", "hi": _cp_0}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_uni_end(_tl_0, _cp_0, _stack_0, _goal_0, _done_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_uni_end_go(_tl_0, _stack_0, _goal_0, _done_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_sur(_cp_0), _cp_0);
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_uni_put(_tl_0, _left_0, _acc_0, _dig_0, _stack_0, _goal_0, _done_0) {
  if (_left_0 == 0) {
    const _x_0 = (Math.imul(_acc_0, 16) >>> 0);
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_uni_end(_tl_0, ((_x_0 + _dig_0) >>> 0), _stack_0, _goal_0, _done_0);
  } else {
    const _p_0 = (_left_0 - 1);
    const _x_1 = (Math.imul(_acc_0, 16) >>> 0);
    return {$: "S", "mode": {$: "MSkUni", "left": _p_0, "acc": ((_x_1 + _dig_0) >>> 0)}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_uni_go(_ch_0, _tl_0, _left_0, _acc_0, _stack_0, _goal_0, _done_0, _ok_0) {
  if (_ok_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_uni_put(_tl_0, _left_0, _acc_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_hex(_ch_0), _stack_0, _goal_0, _done_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_uni(_ch_0, _tl_0, _left_0, _acc_0, _stack_0, _goal_0, _done_0, _bad_0) {
  if (_bad_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_uni_go(_ch_0, _tl_0, _left_0, _acc_0, _stack_0, _goal_0, _done_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_hex_ok($$Char_to_u32(_ch_0)));
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_hi(_stack_0, _goal_0, _done_0, _hi_0, _cls_0) {
  if (_cls_0.$ === "CBack") {
    return {$: "S", "mode": {$: "MSkHiEsc", "hi": _hi_0}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_hiesc(_stack_0, _goal_0, _done_0, _hi_0, _is_u_0) {
  if (_is_u_0) {
    return {$: "S", "mode": {$: "MSkLo", "left": 3, "acc": 0, "hi": _hi_0}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_lo_end(_tl_0, _stack_0, _goal_0, _done_0, _sur_0) {
  if (_sur_0.$ === "SLo") {
    return {$: "S", "mode": {$: "MSkStr"}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_lo_put(_tl_0, _left_0, _acc_0, _hi_0, _dig_0, _stack_0, _goal_0, _done_0) {
  if (_left_0 == 0) {
    const _x_0 = (Math.imul(_acc_0, 16) >>> 0);
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_lo_end(_tl_0, _stack_0, _goal_0, _done_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_sur(((_x_0 + _dig_0) >>> 0)));
  } else {
    const _p_0 = (_left_0 - 1);
    const _x_1 = (Math.imul(_acc_0, 16) >>> 0);
    return {$: "S", "mode": {$: "MSkLo", "left": _p_0, "acc": ((_x_1 + _dig_0) >>> 0), "hi": _hi_0}, "stack": _stack_0, "goal": _goal_0, "done": _done_0, "bad": false};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_lo_go(_ch_0, _tl_0, _left_0, _acc_0, _hi_0, _stack_0, _goal_0, _done_0, _ok_0) {
  if (_ok_0) {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_lo_put(_tl_0, _left_0, _acc_0, _hi_0, $$0x81c67699424929b5c44cd8577e18117f_src_lex_hex(_ch_0), _stack_0, _goal_0, _done_0);
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_0);
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_next_levels() {
  return 33;
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_next_go($0, $1, $2) {
  for (;;) {
    {
      const _fuel_0 = $0;
      const _txt_0 = $1;
      const _st_0 = $2;
      if (_fuel_0 == 0) {
        const _t_0 = _st_0["mode"];
        if (_t_0.$ === "MDone") {
          const _stop_0 = _t_0["stop"];
          const _saved_0 = _t_0["saved"];
          const _stack_0 = _st_0["stack"];
          const _done_0 = _st_0["done"];
          const _bad_0 = _st_0["bad"];
          return {$: "Fin", "got": {$: "Tuple", "fst": _stop_0, "snd": {$: "Cur", "rest": _saved_0, "stack": _stack_0, "done": _done_0, "bad": _bad_0}}};
        } else if (_t_0.$ === "MRest") {
          const _stop_1 = _t_0["stop"];
          const _stack_1 = _st_0["stack"];
          const _done_1 = _st_0["done"];
          const _bad_1 = _st_0["bad"];
          return {$: "Fin", "got": {$: "Tuple", "fst": _stop_1, "snd": {$: "Cur", "rest": _txt_0, "stack": _stack_1, "done": _done_1, "bad": _bad_1}}};
        } else {
          const _stack_2 = _st_0["stack"];
          const _goal_2 = _st_0["goal"];
          const _done_2 = _st_0["done"];
          const _bad_2 = _st_0["bad"];
          return {$: "More", "txt": _txt_0, "st": {$: "S", "mode": _t_0, "stack": _stack_2, "goal": _goal_2, "done": _done_2, "bad": _bad_2}};
        }
      } else {
        const _left_0 = (_fuel_0 - 1);
        if (_txt_0 === "") {
          const _t_1 = _st_0["mode"];
          if (_t_1.$ === "MDone") {
            const _stop_2 = _t_1["stop"];
            const _saved_1 = _t_1["saved"];
            const _stack_3 = _st_0["stack"];
            const _done_3 = _st_0["done"];
            const _bad_3 = _st_0["bad"];
            return {$: "Fin", "got": {$: "Tuple", "fst": _stop_2, "snd": {$: "Cur", "rest": _saved_1, "stack": _stack_3, "done": _done_3, "bad": _bad_3}}};
          } else if (_t_1.$ === "MRest") {
            const _stop_3 = _t_1["stop"];
            const _stack_4 = _st_0["stack"];
            const _done_4 = _st_0["done"];
            const _bad_4 = _st_0["bad"];
            return {$: "Fin", "got": {$: "Tuple", "fst": _stop_3, "snd": {$: "Cur", "rest": "", "stack": _stack_4, "done": _done_4, "bad": _bad_4}}};
          } else if (_t_1.$ === "MJump") {
            const _rest_0 = _t_1["rest"];
            const _mode_0 = _t_1["mode"];
            const _stack_5 = _st_0["stack"];
            const _goal_5 = _st_0["goal"];
            const _done_5 = _st_0["done"];
            const _bad_5 = _st_0["bad"];
            $0 = _left_0;
            $1 = _rest_0;
            $2 = {$: "S", "mode": _mode_0, "stack": _stack_5, "goal": _goal_5, "done": _done_5, "bad": _bad_5};
            continue;
          } else if (_t_1.$ === "MQuote") {
            return {$: "Fin", "got": $$0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur()};
          } else if (_t_1.$ === "MIdle") {
            const _stack_7 = _st_0["stack"];
            const _goal_7 = _st_0["goal"];
            const _done_7 = _st_0["done"];
            const _bad_7 = _st_0["bad"];
            return {$: "Fin", "got": $$0x81c67699424929b5c44cd8577e18117f_src_pull_idle_eof(_stack_7, _goal_7, _done_7, _bad_7)};
          } else if (_t_1.$ === "MWord") {
            const _buf_0 = _t_1["buf"];
            const _nn_0 = _t_1["nn"];
            const _num_0 = _t_1["num"];
            const _stack_8 = _st_0["stack"];
            const _goal_8 = _st_0["goal"];
            const _bad_8 = _st_0["bad"];
            $0 = _left_0;
            $1 = "";
            $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst("", _buf_0, _nn_0, _num_0, _stack_8, _goal_8, _bad_8);
            continue;
          } else if (_t_1.$ === "MSpan") {
            return {$: "Fin", "got": $$0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur()};
          } else if (_t_1.$ === "MCopy") {
            return {$: "Fin", "got": $$0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur()};
          } else if (_t_1.$ === "MEsc") {
            return {$: "Fin", "got": $$0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur()};
          } else if (_t_1.$ === "MUni") {
            return {$: "Fin", "got": $$0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur()};
          } else if (_t_1.$ === "MHi") {
            return {$: "Fin", "got": $$0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur()};
          } else if (_t_1.$ === "MHiEsc") {
            return {$: "Fin", "got": $$0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur()};
          } else if (_t_1.$ === "MLo") {
            return {$: "Fin", "got": $$0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur()};
          } else if (_t_1.$ === "MSkStr") {
            return {$: "Fin", "got": $$0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur()};
          } else if (_t_1.$ === "MSkEsc") {
            return {$: "Fin", "got": $$0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur()};
          } else if (_t_1.$ === "MSkUni") {
            return {$: "Fin", "got": $$0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur()};
          } else if (_t_1.$ === "MSkHi") {
            return {$: "Fin", "got": $$0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur()};
          } else if (_t_1.$ === "MSkHiEsc") {
            return {$: "Fin", "got": $$0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur()};
          } else {
            return {$: "Fin", "got": $$0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur()};
          }
        } else {
          const _ch_0 = _txt_0.slice(0, char_len(_txt_0));
          const _tl_0 = _txt_0.slice(char_len(_txt_0));
          const _t_2 = _st_0["mode"];
          if (_t_2.$ === "MDone") {
            const _stop_4 = _t_2["stop"];
            const _saved_2 = _t_2["saved"];
            const _stack_22 = _st_0["stack"];
            const _done_22 = _st_0["done"];
            const _bad_22 = _st_0["bad"];
            return {$: "Fin", "got": {$: "Tuple", "fst": _stop_4, "snd": {$: "Cur", "rest": _saved_2, "stack": _stack_22, "done": _done_22, "bad": _bad_22}}};
          } else if (_t_2.$ === "MRest") {
            const _stop_5 = _t_2["stop"];
            const _stack_23 = _st_0["stack"];
            const _done_23 = _st_0["done"];
            const _bad_23 = _st_0["bad"];
            return {$: "Fin", "got": {$: "Tuple", "fst": _stop_5, "snd": {$: "Cur", "rest": (_ch_0 + _tl_0), "stack": _stack_23, "done": _done_23, "bad": _bad_23}}};
          } else if (_t_2.$ === "MJump") {
            const _rest_1 = _t_2["rest"];
            const _mode_1 = _t_2["mode"];
            const _stack_24 = _st_0["stack"];
            const _goal_24 = _st_0["goal"];
            const _done_24 = _st_0["done"];
            const _bad_24 = _st_0["bad"];
            $0 = _left_0;
            $1 = _rest_1;
            $2 = {$: "S", "mode": _mode_1, "stack": _stack_24, "goal": _goal_24, "done": _done_24, "bad": _bad_24};
            continue;
          } else if (_t_2.$ === "MQuote") {
            const _stack_25 = _st_0["stack"];
            const _goal_25 = _st_0["goal"];
            const _done_25 = _st_0["done"];
            const _t_3 = _st_0["bad"];
            if (_t_3) {
              $0 = _fuel_0;
              $1 = _tl_0;
              $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_25);
              continue;
            } else {
              $0 = _fuel_0;
              $1 = _tl_0;
              $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_quote_first(_ch_0, _tl_0, _stack_25, _goal_25, _done_25);
              continue;
            }
          } else if (_t_2.$ === "MIdle") {
            const _stack_26 = _st_0["stack"];
            const _goal_26 = _st_0["goal"];
            const _done_26 = _st_0["done"];
            const _t_4 = _st_0["bad"];
            if (_t_4) {
              $0 = _fuel_0;
              $1 = _tl_0;
              $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_26);
              continue;
            } else {
              $0 = _fuel_0;
              $1 = _tl_0;
              $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_look_plan(_ch_0, _stack_26, _goal_26, _done_26, $$0x81c67699424929b5c44cd8577e18117f_src_lex_classify(_ch_0));
              continue;
            }
          } else if (_t_2.$ === "MWord") {
            const _buf_7 = _t_2["buf"];
            const _nn_2 = _t_2["nn"];
            const _num_1 = _t_2["num"];
            const _stack_27 = _st_0["stack"];
            const _goal_27 = _st_0["goal"];
            const _bad_25 = _st_0["bad"];
            $0 = _left_0;
            $1 = "";
            $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst((_ch_0 + _tl_0), _buf_7, _nn_2, _num_1, _stack_27, _goal_27, _bad_25);
            continue;
          } else if (_t_2.$ === "MSpan") {
            const _cut_1 = _t_2["cut"];
            const _nn_3 = _t_2["nn"];
            const _stack_28 = _st_0["stack"];
            const _goal_28 = _st_0["goal"];
            const _done_28 = _st_0["done"];
            const _t_5 = _st_0["bad"];
            if (_t_5) {
              $0 = _fuel_0;
              $1 = _tl_0;
              $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_28);
              continue;
            } else {
              $0 = _fuel_0;
              $1 = _tl_0;
              $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_span_advance($$0x81c67699424929b5c44cd8577e18117f_src_pull_span_kind_of(_ch_0), _cut_1, _nn_3, _stack_28, _goal_28, _done_28);
              continue;
            }
          } else if (_t_2.$ === "MCopy") {
            const _buf_8 = _t_2["buf"];
            const _stack_29 = _st_0["stack"];
            const _goal_29 = _st_0["goal"];
            const _done_29 = _st_0["done"];
            const _bad_26 = _st_0["bad"];
            const _x_0 = $$Char_to_u32(_ch_0);
            $0 = _fuel_0;
            $1 = _tl_0;
            $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_copy_hit(_ch_0, _tl_0, _buf_8, _stack_29, _goal_29, _done_29, _bad_26, $$0x81c67699424929b5c44cd8577e18117f_src_lex_classify(_ch_0), (_x_0 < 32));
            continue;
          } else if (_t_2.$ === "MEsc") {
            const _buf_9 = _t_2["buf"];
            const _stack_30 = _st_0["stack"];
            const _goal_30 = _st_0["goal"];
            const _done_30 = _st_0["done"];
            const _bad_27 = _st_0["bad"];
            $0 = _fuel_0;
            $1 = _tl_0;
            $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_esc_hit(_ch_0, _tl_0, _buf_9, _stack_30, _goal_30, _done_30, _bad_27);
            continue;
          } else if (_t_2.$ === "MUni") {
            const _left2_4 = _t_2["left"];
            const _acc_4 = _t_2["acc"];
            const _buf_10 = _t_2["buf"];
            const _stack_31 = _st_0["stack"];
            const _goal_31 = _st_0["goal"];
            const _done_31 = _st_0["done"];
            const _bad_28 = _st_0["bad"];
            $0 = _fuel_0;
            $1 = _tl_0;
            $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_uni_hit(_ch_0, _tl_0, _left2_4, _acc_4, _buf_10, _stack_31, _goal_31, _done_31, _bad_28);
            continue;
          } else if (_t_2.$ === "MHi") {
            const _hi_6 = _t_2["hi"];
            const _buf_11 = _t_2["buf"];
            const _stack_32 = _st_0["stack"];
            const _goal_32 = _st_0["goal"];
            const _done_32 = _st_0["done"];
            const _bad_29 = _st_0["bad"];
            $0 = _fuel_0;
            $1 = _tl_0;
            $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_hi_hit(_tl_0, _hi_6, _buf_11, _stack_32, _goal_32, _done_32, _bad_29, $$0x81c67699424929b5c44cd8577e18117f_src_lex_classify(_ch_0));
            continue;
          } else if (_t_2.$ === "MHiEsc") {
            const _hi_7 = _t_2["hi"];
            const _buf_12 = _t_2["buf"];
            const _stack_33 = _st_0["stack"];
            const _goal_33 = _st_0["goal"];
            const _done_33 = _st_0["done"];
            const _bad_30 = _st_0["bad"];
            $0 = _fuel_0;
            $1 = _tl_0;
            $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_hiesc_hit(_ch_0, _tl_0, _hi_7, _buf_12, _stack_33, _goal_33, _done_33, _bad_30);
            continue;
          } else if (_t_2.$ === "MLo") {
            const _left2_5 = _t_2["left"];
            const _acc_5 = _t_2["acc"];
            const _hi_8 = _t_2["hi"];
            const _buf_13 = _t_2["buf"];
            const _stack_34 = _st_0["stack"];
            const _goal_34 = _st_0["goal"];
            const _done_34 = _st_0["done"];
            const _bad_31 = _st_0["bad"];
            $0 = _fuel_0;
            $1 = _tl_0;
            $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_lo_hit(_ch_0, _tl_0, _left2_5, _acc_5, _hi_8, _buf_13, _stack_34, _goal_34, _done_34, _bad_31);
            continue;
          } else if (_t_2.$ === "MSkStr") {
            const _stack_35 = _st_0["stack"];
            const _goal_35 = _st_0["goal"];
            const _done_35 = _st_0["done"];
            const _t_6 = _st_0["bad"];
            if (_t_6) {
              $0 = _fuel_0;
              $1 = _tl_0;
              $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(_goal_35);
              continue;
            } else {
              $0 = _fuel_0;
              $1 = _tl_0;
              $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_sk_advance($$0x81c67699424929b5c44cd8577e18117f_src_pull_span_kind_of(_ch_0), _stack_35, _goal_35, _done_35);
              continue;
            }
          } else if (_t_2.$ === "MSkEsc") {
            const _stack_36 = _st_0["stack"];
            const _goal_36 = _st_0["goal"];
            const _done_36 = _st_0["done"];
            const _bad_32 = _st_0["bad"];
            $0 = _fuel_0;
            $1 = _tl_0;
            $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_sk_esc(_ch_0, _tl_0, _stack_36, _goal_36, _done_36, _bad_32);
            continue;
          } else if (_t_2.$ === "MSkUni") {
            const _left2_6 = _t_2["left"];
            const _acc_6 = _t_2["acc"];
            const _stack_37 = _st_0["stack"];
            const _goal_37 = _st_0["goal"];
            const _done_37 = _st_0["done"];
            const _bad_33 = _st_0["bad"];
            $0 = _fuel_0;
            $1 = _tl_0;
            $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_sk_uni(_ch_0, _tl_0, _left2_6, _acc_6, _stack_37, _goal_37, _done_37, _bad_33);
            continue;
          } else if (_t_2.$ === "MSkHi") {
            const _hi_9 = _t_2["hi"];
            const _stack_38 = _st_0["stack"];
            const _goal_38 = _st_0["goal"];
            const _done_38 = _st_0["done"];
            $0 = _fuel_0;
            $1 = _tl_0;
            $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_sk_hi(_stack_38, _goal_38, _done_38, _hi_9, $$0x81c67699424929b5c44cd8577e18117f_src_lex_classify(_ch_0));
            continue;
          } else if (_t_2.$ === "MSkHiEsc") {
            const _hi_10 = _t_2["hi"];
            const _stack_39 = _st_0["stack"];
            const _goal_39 = _st_0["goal"];
            const _done_39 = _st_0["done"];
            const _x_1 = $$Char_to_u32(_ch_0);
            $0 = _fuel_0;
            $1 = _tl_0;
            $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_sk_hiesc(_stack_39, _goal_39, _done_39, _hi_10, (_x_1 === 117));
            continue;
          } else {
            const _left2_7 = _t_2["left"];
            const _acc_7 = _t_2["acc"];
            const _hi_11 = _t_2["hi"];
            const _stack_40 = _st_0["stack"];
            const _goal_40 = _st_0["goal"];
            const _done_40 = _st_0["done"];
            $0 = _fuel_0;
            $1 = _tl_0;
            $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_sk_lo_go(_ch_0, _tl_0, _left2_7, _acc_7, _hi_11, _stack_40, _goal_40, _done_40, $$0x81c67699424929b5c44cd8577e18117f_src_lex_hex_ok($$Char_to_u32(_ch_0)));
            continue;
          }
        }
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_next_leaf() {
  return 4;
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_next_run($0, $1) {
  for (;;) {
    {
      const _lvl_0 = $0;
      const _res_0 = $1;
      if (_lvl_0 == 0) {
        if (_res_0.$ === "More") {
          const _txt_0 = _res_0["txt"];
          const _st_0 = _res_0["st"];
          return $0x81c67699424929b5c44cd8577e18117f_src_pull_next_go($$0x81c67699424929b5c44cd8577e18117f_src_pull_next_leaf(), _txt_0, _st_0);
        } else {
          const _got_0 = _res_0["got"];
          return {$: "Fin", "got": _got_0};
        }
      } else {
        const _pp_0 = (_lvl_0 - 1);
        if (_res_0.$ === "More") {
          const _txt_1 = _res_0["txt"];
          const _st_1 = _res_0["st"];
          $0 = _pp_0;
          $1 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_next_run(_pp_0, {$: "More", "txt": _txt_1, "st": _st_1});
          continue;
        } else {
          const _got_1 = _res_0["got"];
          return {$: "Fin", "got": _got_1};
        }
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_next_grow($0, $1, $2) {
  for (;;) {
    {
      const _left_0 = $0;
      const _lvl_0 = $1;
      const _res_0 = $2;
      if (_left_0 == 0) {
        if (_res_0.$ === "More") {
          const _txt_0 = _res_0["txt"];
          const _st_0 = _res_0["st"];
          return {$: "More", "txt": _txt_0, "st": _st_0};
        } else {
          const _got_0 = _res_0["got"];
          return {$: "Fin", "got": _got_0};
        }
      } else {
        const _pp_0 = (_left_0 - 1);
        if (_res_0.$ === "More") {
          const _txt_1 = _res_0["txt"];
          const _st_1 = _res_0["st"];
          $0 = _pp_0;
          $1 = nat_chk(_lvl_0 + 1);
          $2 = $$0x81c67699424929b5c44cd8577e18117f_src_pull_next_run(_lvl_0, {$: "More", "txt": _txt_1, "st": _st_1});
          continue;
        } else {
          const _got_1 = _res_0["got"];
          return {$: "Fin", "got": _got_1};
        }
      }
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_next_fin(_res_0) {
  if (_res_0.$ === "Fin") {
    const _got_0 = _res_0["got"];
    return _got_0;
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur();
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_next_walk(_txt_0, _st_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_next_fin($$0x81c67699424929b5c44cd8577e18117f_src_pull_next_grow($$0x81c67699424929b5c44cd8577e18117f_src_pull_next_levels(), 0, {$: "More", "txt": _txt_0, "st": _st_0}));
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_next_ended(_cur_0) {
  const _stack_0 = _cur_0["stack"];
  return {$: "Cur", "rest": "", "stack": _stack_0, "done": true, "bad": false};
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_next_use(_got_0) {
  const _t_0 = _got_0["fst"];
  if (_t_0.$ === "SEv") {
    const _t_1 = _t_0["ev"];
    if (_t_1.$ === "EErr") {
      return {$: "Tuple", "fst": {$: "EErr"}, "snd": {$: "Cur", "rest": "", "stack": {$: "Nil"}, "done": false, "bad": true}};
    } else if (_t_1.$ === "EEnd") {
      const _cur_1 = _got_0["snd"];
      return {$: "Tuple", "fst": {$: "EEnd"}, "snd": $$0x81c67699424929b5c44cd8577e18117f_src_pull_next_ended(_cur_1)};
    } else {
      const _cur_2 = _got_0["snd"];
      return {$: "Tuple", "fst": _t_1, "snd": _cur_2};
    }
  } else {
    return {$: "Tuple", "fst": {$: "EErr"}, "snd": {$: "Cur", "rest": "", "stack": {$: "Nil"}, "done": false, "bad": true}};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_next_open(_rest_0, _stack_0, _done_0, _bad_0) {
  if (_bad_0) {
    return {$: "Tuple", "fst": {$: "EErr"}, "snd": {$: "Cur", "rest": "", "stack": {$: "Nil"}, "done": false, "bad": true}};
  } else {
    return $0x81c67699424929b5c44cd8577e18117f_src_pull_next_use($$0x81c67699424929b5c44cd8577e18117f_src_pull_next_walk(_rest_0, {$: "S", "mode": {$: "MIdle"}, "stack": _stack_0, "goal": {$: "GNext"}, "done": _done_0, "bad": false}));
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_skip_use(_got_0) {
  const _t_0 = _got_0["fst"];
  if (_t_0.$ === "SSkip") {
    const _cur_0 = _got_0["snd"];
    return _cur_0;
  } else {
    const _t_1 = _t_0["ev"];
    if (_t_1.$ === "EErr") {
      const _cur_1 = _got_0["snd"];
      return _cur_1;
    } else {
      return {$: "Cur", "rest": "", "stack": {$: "Nil"}, "done": false, "bad": true};
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_skip_open(_rest_0, _stack_0, _done_0, _bad_0) {
  if (_done_0) {
    if (_bad_0) {
      return {$: "Cur", "rest": "", "stack": {$: "Nil"}, "done": false, "bad": true};
    } else {
      return {$: "Cur", "rest": "", "stack": {$: "Nil"}, "done": false, "bad": true};
    }
  } else {
    if (_bad_0) {
      return {$: "Cur", "rest": "", "stack": {$: "Nil"}, "done": false, "bad": true};
    } else {
      return $0x81c67699424929b5c44cd8577e18117f_src_pull_skip_use($$0x81c67699424929b5c44cd8577e18117f_src_pull_next_walk(_rest_0, {$: "S", "mode": {$: "MIdle"}, "stack": _stack_0, "goal": {$: "GSkip", "depth": 0}, "done": false, "bad": false}));
    }
  }
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_cursor(_src_0) {
  return {$: "Cur", "rest": _src_0, "stack": {$: "Nil"}, "done": false, "bad": false};
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_next(_cur_0) {
  const _rest_0 = _cur_0["rest"];
  const _stack_0 = _cur_0["stack"];
  const _done_0 = _cur_0["done"];
  const _bad_0 = _cur_0["bad"];
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_next_open(_rest_0, _stack_0, _done_0, _bad_0);
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_skip(_cur_0) {
  const _rest_0 = _cur_0["rest"];
  const _stack_0 = _cur_0["stack"];
  const _done_0 = _cur_0["done"];
  const _bad_0 = _cur_0["bad"];
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_skip_open(_rest_0, _stack_0, _done_0, _bad_0);
}

function $0x81c67699424929b5c44cd8577e18117f_src_pull_text(_ev_0) {
  if (_ev_0.$ === "EStr") {
    const _body_0 = _ev_0["body"];
    return {$: "Some", "value": _body_0};
  } else if (_ev_0.$ === "EKey") {
    const _body_1 = _ev_0["body"];
    return {$: "Some", "value": _body_1};
  } else if (_ev_0.$ === "EStrS") {
    const _src_0 = _ev_0["src"];
    const _nn_0 = _ev_0["nn"];
    return {$: "Some", "value": $$0x81c67699424929b5c44cd8577e18117f_src_value_span_str(_src_0, _nn_0, (_nn_0 === 0))};
  } else if (_ev_0.$ === "EKeyS") {
    const _src_1 = _ev_0["src"];
    const _nn_1 = _ev_0["nn"];
    return {$: "Some", "value": $$0x81c67699424929b5c44cd8577e18117f_src_value_span_str(_src_1, _nn_1, (_nn_1 === 0))};
  } else if (_ev_0.$ === "ENum") {
    const _src_2 = _ev_0["src"];
    const _nn_2 = _ev_0["nn"];
    return {$: "Some", "value": $$0x81c67699424929b5c44cd8577e18117f_src_value_span_str(_src_2, _nn_2, (_nn_2 === 0))};
  } else {
    return {$: "None"};
  }
}

function $0x81c67699424929b5c44cd8577e18117f_main_parse(_txt_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_parse_parse(_txt_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_print(_val_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_print_print(_val_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_pretty(_val_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_print_pretty(_val_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_null() {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_null();
}

function $0x81c67699424929b5c44cd8577e18117f_main_bool(_flag_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_bool(_flag_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_str(_txt_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_str(_txt_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_num(_raw_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_num(_raw_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_obj(_pairs_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_obj(_pairs_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_arr(_items_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_arr(_items_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_get(_val_0, _key_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_get(_val_0, _key_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_at(_val_0, _idx_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_at(_val_0, _idx_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_has(_val_0, _key_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_has(_val_0, _key_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_len(_val_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_len(_val_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_as_bool(_val_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_as_bool(_val_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_as_str(_val_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_as_str(_val_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_as_num(_val_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_as_num(_val_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_as_u32(_val_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_as_u32(_val_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_as_f32(_val_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_value_as_f32(_val_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_cursor(_src_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_cursor(_src_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_next(_cur_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_next(_cur_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_skip(_cur_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_skip(_cur_0);
}

function $0x81c67699424929b5c44cd8577e18117f_main_text(_ev_0) {
  return $0x81c67699424929b5c44cd8577e18117f_src_pull_text(_ev_0);
}

function $json_parse_go(_r_0) {
  if (_r_0.$ === "None") {
    return {$: "JNone"};
  } else {
    const _v_0 = _r_0["value"];
    return {$: "JWrap", "v": _v_0};
  }
}

function $json_parse(_s_0) {
  return $json_parse_go($$0x81c67699424929b5c44cd8577e18117f_main_parse(_s_0));
}

function $json_is_ok(_j_0) {
  if (_j_0.$ === "JNone") {
    return false;
  } else {
    return true;
  }
}

function $json_get(_j_0, _key_0) {
  if (_j_0.$ === "JNone") {
    return {$: "JNone"};
  } else {
    const _v_0 = _j_0["v"];
    return {$: "JWrap", "v": $$0x81c67699424929b5c44cd8577e18117f_main_get(_v_0, _key_0)};
  }
}

function $json_has(_j_0, _key_0) {
  if (_j_0.$ === "JNone") {
    return false;
  } else {
    const _v_0 = _j_0["v"];
    return $0x81c67699424929b5c44cd8577e18117f_main_has(_v_0, _key_0);
  }
}

function $json_len(_j_0) {
  if (_j_0.$ === "JNone") {
    return 0;
  } else {
    const _v_0 = _j_0["v"];
    return $0x81c67699424929b5c44cd8577e18117f_main_len(_v_0);
  }
}

function $json_at(_j_0, _idx_0) {
  if (_j_0.$ === "JNone") {
    return {$: "JNone"};
  } else {
    const _v_0 = _j_0["v"];
    return {$: "JWrap", "v": $$0x81c67699424929b5c44cd8577e18117f_main_at(_v_0, _idx_0)};
  }
}

function $json_unwrap_str(_m_0, _defv_0) {
  if (_m_0.$ === "None") {
    return _defv_0;
  } else {
    const _s_0 = _m_0["value"];
    return _s_0;
  }
}

function $json_as_str(_j_0, _defv_0) {
  if (_j_0.$ === "JNone") {
    return _defv_0;
  } else {
    const _v_0 = _j_0["v"];
    return $json_unwrap_str($$0x81c67699424929b5c44cd8577e18117f_main_as_str(_v_0), _defv_0);
  }
}

function $json_unwrap_u32(_m_0, _defv_0) {
  if (_m_0.$ === "None") {
    return _defv_0;
  } else {
    const _n_0 = _m_0["value"];
    return _n_0;
  }
}

function $json_as_u32(_j_0, _defv_0) {
  if (_j_0.$ === "JNone") {
    return _defv_0;
  } else {
    const _v_0 = _j_0["v"];
    return $json_unwrap_u32($$0x81c67699424929b5c44cd8577e18117f_main_as_u32(_v_0), _defv_0);
  }
}

function $json_unwrap_bool(_m_0, _defv_0) {
  if (_m_0.$ === "None") {
    return _defv_0;
  } else {
    const _b_0 = _m_0["value"];
    return _b_0;
  }
}

function $json_as_bool(_j_0, _defv_0) {
  if (_j_0.$ === "JNone") {
    return _defv_0;
  } else {
    const _v_0 = _j_0["v"];
    return $json_unwrap_bool($$0x81c67699424929b5c44cd8577e18117f_main_as_bool(_v_0), _defv_0);
  }
}

function $json_get_str(_j_0, _key_0, _defv_0) {
  return $json_as_str($$json_get(_j_0, _key_0), _defv_0);
}

function $json_get_u32(_j_0, _key_0, _defv_0) {
  return $json_as_u32($$json_get(_j_0, _key_0), _defv_0);
}

function $json_get_bool(_j_0, _key_0, _defv_0) {
  return $json_as_bool($$json_get(_j_0, _key_0), _defv_0);
}

function $json_get_obj(_j_0, _key_0) {
  return $json_get(_j_0, _key_0);
}

function $json_jcons_to_list_go($0, $1) {
  for (;;) {
    {
      const _cells_0 = $0;
      const _acc_0 = $1;
      if (_cells_0.$ === "JCons") {
        const _h_0 = _cells_0["head"];
        const _t_0 = _cells_0["tail"];
        $0 = _t_0;
        $1 = {$: "Con", "head": {$: "JWrap", "v": _h_0}, "tail": _acc_0};
        continue;
      } else {
        return $List_reverse(_acc_0);
      }
    }
  }
}

function $json_to_list_v(_v_0) {
  if (_v_0.$ === "JArr") {
    const _items_0 = _v_0["items"];
    return $json_jcons_to_list_go(_items_0, {$: "Nil"});
  } else {
    return {$: "Nil"};
  }
}

function $json_to_list(_j_0) {
  if (_j_0.$ === "JNone") {
    return {$: "Nil"};
  } else {
    const _v_0 = _j_0["v"];
    return $json_to_list_v(_v_0);
  }
}

function $json_get_arr(_j_0, _key_0) {
  return $json_to_list($$json_get(_j_0, _key_0));
}

function $json_hex_digit_if(_lt_0, _n_0) {
  if (_lt_0) {
    return char_new(((48 + _n_0) >>> 0));
  } else {
    return char_new(((87 + _n_0) >>> 0));
  }
}

function $json_hex_digit(_n_0) {
  return $json_hex_digit_if((_n_0 < 10), _n_0);
}

function $json_escape_ctrl_if(_lt_0, _c_0, _rest_0) {
  if (_lt_0) {
    const _x_0 = (4 >= 32 ? 0 : (_c_0 >>> 4) >>> 0);
    const _hi_0 = ((_x_0 & 15) >>> 0);
    const _lo_0 = ((_c_0 & 15) >>> 0);
    return ("\\" + ("u" + ("0" + ("0" + ($$json_hex_digit(_hi_0) + ($$json_hex_digit(_lo_0) + _rest_0))))));
  } else {
    return (char_new(_c_0) + _rest_0);
  }
}

function $json_escape_ctrl(_code_0, _rest_0) {
  return $json_escape_ctrl_if((_code_0 < 32), _code_0, _rest_0);
}

function $json_escape_char(_code_0, _rest_0) {
  if (_code_0 == 34) {
    return ("\\" + ("\"" + _rest_0));
  } else if (_code_0 == 10) {
    return ("\\" + ("n" + _rest_0));
  } else if ((_code_0 & 3) == 2) {
    return $json_escape_ctrl(_code_0, _rest_0);
  } else if (_code_0 == 92) {
    return ("\\" + ("\\" + _rest_0));
  } else if (_code_0 == 12) {
    return ("\\" + ("f" + _rest_0));
  } else if ((_code_0 & 7) == 4) {
    return $json_escape_ctrl(_code_0, _rest_0);
  } else if (_code_0 == 8) {
    return ("\\" + ("b" + _rest_0));
  } else if ((_code_0 & 7) == 0) {
    return $json_escape_ctrl(_code_0, _rest_0);
  } else if (_code_0 == 13) {
    return ("\\" + ("r" + _rest_0));
  } else if (_code_0 == 9) {
    return ("\\" + ("t" + _rest_0));
  } else {
    return $json_escape_ctrl(_code_0, _rest_0);
  }
}

function $json_escape(_s_0) {
  if (_s_0 === "") {
    return "";
  } else {
    const _t_0 = _s_0.slice(0, char_len(_s_0));
    const _code_0 = char_code(_t_0);
    const _t_1 = _s_0.slice(char_len(_s_0));
    return $json_escape_char(_code_0, $$json_escape(_t_1));
  }
}

function $json_str(_s_0) {
  const _x_0 = $$json_escape(_s_0);
  const _x_1 = (_x_0 + "\"");
  return ("\"" + _x_1);
}

function $json_u32(_n_0) {
  return $U32_show(_n_0);
}

function $json_bool_s(_b_0) {
  if (_b_0) {
    return "true";
  } else {
    return "false";
  }
}

function $json_null_s() {
  return "null";
}

function $json_field(_k_0, _raw_val_0) {
  const _x_0 = $$json_str(_k_0);
  const _x_1 = (":" + _raw_val_0);
  return (_x_0 + _x_1);
}

function $json_field_str(_k_0, _v_0) {
  const _x_0 = $$json_str(_v_0);
  const _x_1 = $$json_str(_k_0);
  const _x_2 = (":" + _x_0);
  return (_x_1 + _x_2);
}

function $json_field_u32(_k_0, _v_0) {
  const _x_0 = $$U32_show(_v_0);
  const _x_1 = $$json_str(_k_0);
  const _x_2 = (":" + _x_0);
  return (_x_1 + _x_2);
}

function $json_field_bool(_k_0, _v_0) {
  const _x_0 = $$json_bool_s(_v_0);
  const _x_1 = $$json_str(_k_0);
  const _x_2 = (":" + _x_0);
  return (_x_1 + _x_2);
}

function $json_join_comma(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return "";
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    if (_t_0.$ === "Nil") {
      return _h_0;
    } else {
      const _x_0 = $$json_join_comma(_t_0);
      const _x_1 = ("," + _x_0);
      return (_h_0 + _x_1);
    }
  }
}

function $json_arr(_items_0) {
  const _x_0 = $$json_join_comma(_items_0);
  const _x_1 = (_x_0 + "]");
  return ("[" + _x_1);
}

function $json_obj(_pairs_0) {
  const _x_0 = $$json_join_comma(_pairs_0);
  const _x_1 = (_x_0 + "}");
  return ("{" + _x_1);
}

function $json_quote_list(_items_0) {
  if (_items_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _items_0["head"];
    const _t_0 = _items_0["tail"];
    return {$: "Con", "head": $$json_str(_h_0), "tail": $$json_quote_list(_t_0)};
  }
}

function $json_str_list(_items_0) {
  return $json_arr($$json_quote_list(_items_0));
}

function $types_default_room_config() {
  return {$: "RConfig", "custom_pack_id": "", "timer_mode": "normal", "quip_finale_mode": "thriplash", "mix_builtin": true, "maraton_goal": 42, "group_scaling": "brackets", "team_count": 2, "skip_tutorials": false};
}

function $types_default_room_meta() {
  return {$: "RMeta", "played_mask": 0, "tutorial_active": false, "tutorial_ms": 0, "paused": false, "pause_votes": {$: "Nil"}, "tv_hub_view": "shelf", "tv_preview_game": "", "tv_drawer_mode": "auto", "game_vote_open": false, "game_votes": {$: "Nil"}, "emote_seq": 0, "emotes": {$: "Nil"}};
}

function $types_lang_to_str(_lang_0) {
  if (_lang_0.$ === "LangEN") {
    return "en";
  } else {
    return "es";
  }
}

function $types_lang_from_bool(_is_es_0) {
  if (_is_es_0) {
    return {$: "LangES"};
  } else {
    return {$: "LangEN"};
  }
}

function $types_lang_from_str(_s_0) {
  const _ls_0 = $$String_to_lower($$String_trim(_s_0));
  return $types_lang_from_bool($$String_starts_with(_ls_0, "es"));
}

function $types_game_id_to_str(_g_0) {
  if (_g_0.$ === "G_Lobby") {
    return "lobby";
  } else if (_g_0.$ === "G_QuipClash") {
    return "quip_clash";
  } else if (_g_0.$ === "G_Bluffalo") {
    return "bluffalo";
  } else if (_g_0.$ === "G_DoodleDuel") {
    return "doodle_duel";
  } else if (_g_0.$ === "G_VibeScale") {
    return "vibe_scale";
  } else if (_g_0.$ === "G_SlideSabotage") {
    return "slide_sabotage";
  } else if (_g_0.$ === "G_ClueBabble") {
    return "clue_babble";
  } else if (_g_0.$ === "G_FleaMarket") {
    return "flea_market";
  } else if (_g_0.$ === "G_HousemateChaos") {
    return "housemate_chaos";
  } else if (_g_0.$ === "G_SortSprint") {
    return "sort_sprint";
  } else if (_g_0.$ === "G_ChoresFromHell") {
    return "chores_from_hell";
  } else if (_g_0.$ === "G_DreamDeck") {
    return "dream_deck";
  } else {
    return "maraton";
  }
}

function $types_gid_or(_hit_0, _g_0, _rest_0) {
  if (_hit_0) {
    return _g_0;
  } else {
    return _rest_0;
  }
}

function $types_game_id_from_str(_s_0) {
  const _ls_0 = $$String_to_lower($$String_trim(_s_0));
  const _g12_0 = $$types_gid_or($$String_eq(_ls_0, "maraton"), {$: "G_Maraton"}, {$: "G_Lobby"});
  const _g11_0 = $$types_gid_or($$String_eq(_ls_0, "dream_deck"), {$: "G_DreamDeck"}, _g12_0);
  const _g10_0 = $$types_gid_or($$String_eq(_ls_0, "chores_from_hell"), {$: "G_ChoresFromHell"}, _g11_0);
  const _g9_0 = $$types_gid_or($$String_eq(_ls_0, "sort_sprint"), {$: "G_SortSprint"}, _g10_0);
  const _g8_0 = $$types_gid_or($$String_eq(_ls_0, "housemate_chaos"), {$: "G_HousemateChaos"}, _g9_0);
  const _g7_0 = $$types_gid_or($$String_eq(_ls_0, "flea_market"), {$: "G_FleaMarket"}, _g8_0);
  const _g6_0 = $$types_gid_or($$String_eq(_ls_0, "clue_babble"), {$: "G_ClueBabble"}, _g7_0);
  const _g5_0 = $$types_gid_or($$String_eq(_ls_0, "slide_sabotage"), {$: "G_SlideSabotage"}, _g6_0);
  const _g4_0 = $$types_gid_or($$String_eq(_ls_0, "vibe_scale"), {$: "G_VibeScale"}, _g5_0);
  const _g3_0 = $$types_gid_or($$String_eq(_ls_0, "doodle_duel"), {$: "G_DoodleDuel"}, _g4_0);
  const _g2_0 = $$types_gid_or($$String_eq(_ls_0, "bluffalo"), {$: "G_Bluffalo"}, _g3_0);
  return $types_gid_or($$String_eq(_ls_0, "quip_clash"), {$: "G_QuipClash"}, _g2_0);
}

function $types_game_title(_g_0, _lang_0) {
  if (_g_0.$ === "G_QuipClash") {
    if (_lang_0.$ === "LangEN") {
      return "Quip Clash";
    } else {
      return "Quip Clash";
    }
  } else if (_g_0.$ === "G_Bluffalo") {
    if (_lang_0.$ === "LangEN") {
      return "Bluffalo";
    } else {
      return "Bluffalo";
    }
  } else if (_g_0.$ === "G_DoodleDuel") {
    if (_lang_0.$ === "LangEN") {
      return "Doodle Duel";
    } else {
      return "Doodle Duel";
    }
  } else if (_g_0.$ === "G_VibeScale") {
    if (_lang_0.$ === "LangEN") {
      return "Vibe Scale";
    } else {
      return "Vibe Scale";
    }
  } else if (_g_0.$ === "G_SlideSabotage") {
    if (_lang_0.$ === "LangEN") {
      return "Slide Sabotage";
    } else {
      return "Slide Sabotage";
    }
  } else if (_g_0.$ === "G_ClueBabble") {
    if (_lang_0.$ === "LangEN") {
      return "Clue Babble";
    } else {
      return "Clue Babble";
    }
  } else if (_g_0.$ === "G_FleaMarket") {
    if (_lang_0.$ === "LangEN") {
      return "Flea Market";
    } else {
      return "Flea Market";
    }
  } else if (_g_0.$ === "G_HousemateChaos") {
    if (_lang_0.$ === "LangEN") {
      return "Housemate Chaos";
    } else {
      return "Housemate Chaos";
    }
  } else if (_g_0.$ === "G_SortSprint") {
    if (_lang_0.$ === "LangEN") {
      return "Sort Sprint";
    } else {
      return "Sort Sprint";
    }
  } else if (_g_0.$ === "G_ChoresFromHell") {
    if (_lang_0.$ === "LangEN") {
      return "Chores from Hell";
    } else {
      return "Chores from Hell";
    }
  } else if (_g_0.$ === "G_DreamDeck") {
    if (_lang_0.$ === "LangEN") {
      return "Dream Deck";
    } else {
      return "Dream Deck";
    }
  } else if (_g_0.$ === "G_Maraton") {
    if (_lang_0.$ === "LangEN") {
      return "Maratón";
    } else {
      return "Maratón";
    }
  } else {
    if (_lang_0.$ === "LangEN") {
      return "Party Lobby";
    } else {
      return "Sala de Fiesta";
    }
  }
}

function $util_if_lazy(_b_0, _t_0, _f_0) {
  if (_b_0) {
    return run_tail(_t_0, {$: "Unit"});
  } else {
    return run_tail(_f_0, {$: "Unit"});
  }
}

function $util_pick_a(_b_0, _t_0, _f_0) {
  if (_b_0) {
    return _t_0;
  } else {
    return _f_0;
  }
}

function $util_pick_u32(_b_0, _t_0, _f_0) {
  if (_b_0) {
    return _t_0;
  } else {
    return _f_0;
  }
}

function $util_pick_str(_b_0, _t_0, _f_0) {
  if (_b_0) {
    return _t_0;
  } else {
    return _f_0;
  }
}

function $util_bool_not(_b_0) {
  if (_b_0) {
    return false;
  } else {
    return true;
  }
}

function $util_u32_min(_a_0, _b_0) {
  return $util_pick_u32((_a_0 < _b_0), _a_0, _b_0);
}

function $util_u32_max(_a_0, _b_0) {
  return $util_pick_u32((_a_0 > _b_0), _a_0, _b_0);
}

function $util_u32_abs_diff(_a_0, _b_0) {
  return $util_pick_u32((_a_0 >= _b_0), ((_a_0 - _b_0) >>> 0), ((_b_0 - _a_0) >>> 0));
}

function $util_u32_sub_sat(_a_0, _b_0) {
  return $util_pick_u32((_a_0 >= _b_0), ((_a_0 - _b_0) >>> 0), 0);
}

function $util_u32_clamp(_x_0, _lo_0, _hi_0) {
  return $util_u32_min($$util_u32_max(_x_0, _lo_0), _hi_0);
}

function $util_nat_to_u32_cap($0, $1, $2) {
  for (;;) {
    {
      const _fuel_0 = $0;
      const _n_0 = $1;
      const _acc_0 = $2;
      if (_fuel_0 == 0) {
        if (_n_0 == 0) {
          return _acc_0;
        } else {
          return _acc_0;
        }
      } else {
        const _f_0 = (_fuel_0 - 1);
        if (_n_0 == 0) {
          return _acc_0;
        } else {
          const _m_0 = (_n_0 - 1);
          $0 = _f_0;
          $1 = _m_0;
          $2 = ((_acc_0 + 1) >>> 0);
          continue;
        }
      }
    }
  }
}

function $util_clamp_tick_dt(_raw_ms_0) {
  return $util_u32_min(_raw_ms_0, 1000);
}

function $util_elapsed_ms_clamped(_t_prev_0, _t_now_0) {
  return $util_nat_to_u32_cap((1000 ), (_t_now_0 < _t_prev_0 ? 0 : _t_now_0 - _t_prev_0), 0);
}

function $util_char_utf8_len(_code_0) {
  const _b1_0 = (_code_0 < 128);
  const _b2_0 = (_code_0 < 2048);
  const _b3_0 = (_code_0 < 65536);
  return $util_pick_u32(_b1_0, 1, $$util_pick_u32(_b2_0, 2, $$util_pick_u32(_b3_0, 3, 4)));
}

function $util_utf8_byte_len_go($0, $1) {
  for (;;) {
    {
      const _s_0 = $0;
      const _acc_0 = $1;
      if (_s_0 === "") {
        return _acc_0;
      } else {
        const _t_0 = _s_0.slice(0, char_len(_s_0));
        const _c_0 = char_code(_t_0);
        const _t_1 = _s_0.slice(char_len(_s_0));
        const _x_0 = $$util_char_utf8_len(_c_0);
        $0 = _t_1;
        $1 = ((_acc_0 + _x_0) >>> 0);
        continue;
      }
    }
  }
}

function $util_utf8_byte_len(_s_0) {
  return $util_utf8_byte_len_go(_s_0, 0);
}

function $util_str_len_u32_go($0, $1) {
  for (;;) {
    {
      const _s_0 = $0;
      const _acc_0 = $1;
      if (_s_0 === "") {
        return _acc_0;
      } else {
        const _t_0 = _s_0.slice(char_len(_s_0));
        $0 = _t_0;
        $1 = ((_acc_0 + 1) >>> 0);
        continue;
      }
    }
  }
}

function $util_str_len_u32(_s_0) {
  return $util_str_len_u32_go(_s_0, 0);
}

function $util_is_punct_code(_c_0) {
  if (_c_0 == 46) {
    return true;
  } else if ((_c_0 & 7) == 6) {
    return false;
  } else if (_c_0 == 34) {
    return true;
  } else if ((_c_0 & 15) == 2) {
    return false;
  } else if (_c_0 == 58) {
    return true;
  } else if ((_c_0 & 15) == 10) {
    return false;
  } else if (_c_0 == 44) {
    return true;
  } else if ((_c_0 & 7) == 4) {
    return false;
  } else if (_c_0 == 40) {
    return true;
  } else if ((_c_0 & 7) == 0) {
    return false;
  } else if (_c_0 == 33) {
    return true;
  } else if (_c_0 == 161) {
    return true;
  } else if ((_c_0 & 15) == 1) {
    return false;
  } else if (_c_0 == 41) {
    return true;
  } else if ((_c_0 & 15) == 9) {
    return false;
  } else if (_c_0 == 45) {
    return true;
  } else if ((_c_0 & 7) == 5) {
    return false;
  } else if (_c_0 == 63) {
    return true;
  } else if (_c_0 == 191) {
    return true;
  } else if (_c_0 == 95) {
    return true;
  } else if ((_c_0 & 15) == 15) {
    return false;
  } else if (_c_0 == 39) {
    return true;
  } else if ((_c_0 & 15) == 7) {
    return false;
  } else if (_c_0 == 59) {
    return true;
  } else {
    return false;
  }
}

function $util_fold_accent_code(_c_0) {
  if (_c_0 == 225) {
    return 97;
  } else if ((_c_0 & 63) == 33) {
    return _c_0;
  } else if (_c_0 == 193) {
    return 97;
  } else if ((_c_0 & 63) == 1) {
    return _c_0;
  } else if (_c_0 == 241) {
    return 110;
  } else if ((_c_0 & 63) == 49) {
    return _c_0;
  } else if (_c_0 == 209) {
    return 110;
  } else if ((_c_0 & 63) == 17) {
    return _c_0;
  } else if (_c_0 == 233) {
    return 101;
  } else if ((_c_0 & 63) == 41) {
    return _c_0;
  } else if (_c_0 == 201) {
    return 101;
  } else if ((_c_0 & 63) == 9) {
    return _c_0;
  } else if (_c_0 == 249) {
    return 117;
  } else if ((_c_0 & 63) == 57) {
    return _c_0;
  } else if (_c_0 == 217) {
    return 117;
  } else if ((_c_0 & 63) == 25) {
    return _c_0;
  } else if (_c_0 == 229) {
    return 97;
  } else if ((_c_0 & 63) == 37) {
    return _c_0;
  } else if (_c_0 == 197) {
    return 97;
  } else if ((_c_0 & 63) == 5) {
    return _c_0;
  } else if (_c_0 == 245) {
    return 111;
  } else if ((_c_0 & 63) == 53) {
    return _c_0;
  } else if (_c_0 == 213) {
    return 111;
  } else if ((_c_0 & 63) == 21) {
    return _c_0;
  } else if (_c_0 == 237) {
    return 105;
  } else if (_c_0 == 205) {
    return 105;
  } else if ((_c_0 & 15) == 13) {
    return _c_0;
  } else if (_c_0 == 227) {
    return 97;
  } else if ((_c_0 & 63) == 35) {
    return _c_0;
  } else if (_c_0 == 195) {
    return 97;
  } else if ((_c_0 & 63) == 3) {
    return _c_0;
  } else if (_c_0 == 243) {
    return 111;
  } else if ((_c_0 & 63) == 51) {
    return _c_0;
  } else if (_c_0 == 211) {
    return 111;
  } else if ((_c_0 & 63) == 19) {
    return _c_0;
  } else if (_c_0 == 235) {
    return 101;
  } else if ((_c_0 & 63) == 43) {
    return _c_0;
  } else if (_c_0 == 203) {
    return 101;
  } else if ((_c_0 & 63) == 11) {
    return _c_0;
  } else if (_c_0 == 251) {
    return 117;
  } else if ((_c_0 & 63) == 59) {
    return _c_0;
  } else if (_c_0 == 219) {
    return 117;
  } else if ((_c_0 & 63) == 27) {
    return _c_0;
  } else if (_c_0 == 239) {
    return 105;
  } else if (_c_0 == 207) {
    return 105;
  } else if ((_c_0 & 15) == 15) {
    return _c_0;
  } else if (_c_0 == 231) {
    return 99;
  } else if (_c_0 == 199) {
    return 99;
  } else if ((_c_0 & 15) == 7) {
    return _c_0;
  } else if (_c_0 == 224) {
    return 97;
  } else if (_c_0 == 192) {
    return 97;
  } else if ((_c_0 & 15) == 0) {
    return _c_0;
  } else if (_c_0 == 232) {
    return 101;
  } else if (_c_0 == 200) {
    return 101;
  } else if ((_c_0 & 15) == 8) {
    return _c_0;
  } else if (_c_0 == 228) {
    return 97;
  } else if ((_c_0 & 63) == 36) {
    return _c_0;
  } else if (_c_0 == 196) {
    return 97;
  } else if ((_c_0 & 63) == 4) {
    return _c_0;
  } else if (_c_0 == 244) {
    return 111;
  } else if ((_c_0 & 63) == 52) {
    return _c_0;
  } else if (_c_0 == 212) {
    return 111;
  } else if ((_c_0 & 63) == 20) {
    return _c_0;
  } else if (_c_0 == 236) {
    return 105;
  } else if ((_c_0 & 63) == 44) {
    return _c_0;
  } else if (_c_0 == 204) {
    return 105;
  } else if ((_c_0 & 63) == 12) {
    return _c_0;
  } else if (_c_0 == 252) {
    return 117;
  } else if ((_c_0 & 63) == 60) {
    return _c_0;
  } else if (_c_0 == 220) {
    return 117;
  } else if ((_c_0 & 63) == 28) {
    return _c_0;
  } else if (_c_0 == 226) {
    return 97;
  } else if ((_c_0 & 63) == 34) {
    return _c_0;
  } else if (_c_0 == 194) {
    return 97;
  } else if ((_c_0 & 63) == 2) {
    return _c_0;
  } else if (_c_0 == 242) {
    return 111;
  } else if ((_c_0 & 63) == 50) {
    return _c_0;
  } else if (_c_0 == 210) {
    return 111;
  } else if ((_c_0 & 63) == 18) {
    return _c_0;
  } else if (_c_0 == 234) {
    return 101;
  } else if ((_c_0 & 63) == 42) {
    return _c_0;
  } else if (_c_0 == 202) {
    return 101;
  } else if ((_c_0 & 63) == 10) {
    return _c_0;
  } else if (_c_0 == 250) {
    return 117;
  } else if ((_c_0 & 63) == 58) {
    return _c_0;
  } else if (_c_0 == 218) {
    return 117;
  } else if ((_c_0 & 63) == 26) {
    return _c_0;
  } else if (_c_0 == 238) {
    return 105;
  } else if (_c_0 == 206) {
    return 105;
  } else if ((_c_0 & 15) == 14) {
    return _c_0;
  } else if (_c_0 == 246) {
    return 111;
  } else if (_c_0 == 214) {
    return 111;
  } else {
    return _c_0;
  }
}

function $util_norm_char_code(_c_0) {
  const _fc_0 = $$util_fold_accent_code(_c_0);
  const _lc_0 = $$Char_to_u32($$Char_to_lower(char_new(_fc_0)));
  const _x_0 = (_lc_0 === 10);
  const _x_1 = (_lc_0 === 13);
  const _x_2 = (_lc_0 === 9);
  const _x_3 = (_x_0 || _x_1);
  const _ws_0 = (_x_2 || _x_3);
  const _x_4 = $$util_is_punct_code(_lc_0);
  return $util_pick_u32((_x_4 || _ws_0), 32, _lc_0);
}

function $util_norm_push(_is_sp_0, _prev_sp_0, _nc_0, _rest_0) {
  if (_is_sp_0) {
    if (_prev_sp_0) {
      return _rest_0;
    } else {
      return (" " + _rest_0);
    }
  } else {
    return (char_new(_nc_0) + _rest_0);
  }
}

function $util_norm_collapse(_s_0, _prev_space_0) {
  if (_s_0 === "") {
    return "";
  } else {
    const _t_0 = _s_0.slice(0, char_len(_s_0));
    const _code_0 = char_code(_t_0);
    const _t_1 = _s_0.slice(char_len(_s_0));
    const _nc_0 = $$util_norm_char_code(_code_0);
    const _is_sp_0 = (_nc_0 === 32);
    return $util_norm_push(_is_sp_0, _prev_space_0, _nc_0, $$util_norm_collapse(_t_1, _is_sp_0));
  }
}

function $util_norm_text(_s_0) {
  return $String_trim($$util_norm_collapse(_s_0, true));
}

function $util_text_eq_norm_go(_empty_0, _na_0, _nb_0) {
  if (_empty_0) {
    return false;
  } else {
    return $String_eq(_na_0, _nb_0);
  }
}

function $util_text_eq_norm(_a_0, _b_0) {
  const _na_0 = $$util_norm_text(_a_0);
  const _nb_0 = $$util_norm_text(_b_0);
  return $util_text_eq_norm_go($$String_is_empty(_na_0), _na_0, _nb_0);
}

function $util_strip_prefix_if(_hit_0, _s_0, _n_0, _rest_0) {
  if (_hit_0) {
    return $String_drop(_s_0, _n_0);
  } else {
    return _rest_0;
  }
}

function $util_strip_article(_s_0) {
  const _ns_0 = $$util_norm_text(_s_0);
  const _r9_0 = $$util_strip_prefix_if($$String_starts_with(_ns_0, "una "), _ns_0, 4, _ns_0);
  const _r8_0 = $$util_strip_prefix_if($$String_starts_with(_ns_0, "un "), _ns_0, 3, _r9_0);
  const _r7_0 = $$util_strip_prefix_if($$String_starts_with(_ns_0, "las "), _ns_0, 4, _r8_0);
  const _r6_0 = $$util_strip_prefix_if($$String_starts_with(_ns_0, "los "), _ns_0, 4, _r7_0);
  const _r5_0 = $$util_strip_prefix_if($$String_starts_with(_ns_0, "la "), _ns_0, 3, _r6_0);
  const _r4_0 = $$util_strip_prefix_if($$String_starts_with(_ns_0, "el "), _ns_0, 3, _r5_0);
  const _r3_0 = $$util_strip_prefix_if($$String_starts_with(_ns_0, "an "), _ns_0, 3, _r4_0);
  const _r2_0 = $$util_strip_prefix_if($$String_starts_with(_ns_0, "a "), _ns_0, 2, _r3_0);
  return $util_strip_prefix_if($$String_starts_with(_ns_0, "the "), _ns_0, 4, _r2_0);
}

function $util_split_pipe_go(_empty_0, _s_0) {
  if (_empty_0) {
    return {$: "Nil"};
  } else {
    return $String_split(_s_0, "|");
  }
}

function $util_split_pipe(_s_0) {
  return $util_split_pipe_go($$String_is_empty(_s_0), _s_0);
}

function $util_lang_text(_lang_0, _en_0, _es_0) {
  if (_lang_0.$ === "LangEN") {
    return _en_0;
  } else {
    return _es_0;
  }
}

function $util_prompt_text(_p_0, _lang_0) {
  const _en_0 = _p_0["en"];
  const __3 = _p_0["es"];
  if (_lang_0.$ === "LangEN") {
    return _en_0;
  } else {
    return __3;
  }
}

function $util_prompt_sub(_p_0, _lang_0) {
  const _sub_en_0 = _p_0["sub_en"];
  const __5 = _p_0["sub_es"];
  if (_lang_0.$ === "LangEN") {
    return _sub_en_0;
  } else {
    return __5;
  }
}

function $util_prompt_extra(_p_0, _lang_0) {
  const _ex_en_0 = _p_0["extra_en"];
  const __7 = _p_0["extra_es"];
  if (_lang_0.$ === "LangEN") {
    return _ex_en_0;
  } else {
    return __7;
  }
}

function $util_lcg_next(_seed_0) {
  const _x_0 = (Math.imul(_seed_0, 1664525) >>> 0);
  return ((_x_0 + 1013904223) >>> 0);
}

function $util_rand_range_if(_z_0, _s2_0, _bound_0) {
  if (_z_0) {
    return {$: "Tuple", "fst": _s2_0, "snd": 0};
  } else {
    const _x_0 = (8 >= 32 ? 0 : (_s2_0 >>> 8) >>> 0);
    return {$: "Tuple", "fst": _s2_0, "snd": (_bound_0 === 0 ? _x_0 : _x_0 % _bound_0)};
  }
}

function $util_rand_range(_seed_0, _bound_0) {
  const _s2_0 = $$util_lcg_next(_seed_0);
  return $util_rand_range_if((_bound_0 === 0), _s2_0, _bound_0);
}

function $util_list_len_u32_go($0, $1) {
  for (;;) {
    {
      const _xs_0 = $0;
      const _acc_0 = $1;
      if (_xs_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _t_0 = _xs_0["tail"];
        $0 = _t_0;
        $1 = ((_acc_0 + 1) >>> 0);
        continue;
      }
    }
  }
}

function $util_list_len_u32(_xs_0) {
  return $util_list_len_u32_go(_xs_0, 0);
}

function $util_list_get_u32_if(_h_0, _rest_0, _z_0) {
  if (_z_0) {
    return _h_0;
  } else {
    return run_tail(_rest_0, {$: "Unit"});
  }
}

function $util_list_get_u32_go(_xs_0, _idx_0, _defv_0) {
  if (_xs_0.$ === "Nil") {
    return _defv_0;
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    return $util_list_get_u32_if(_h_0, run_clo($util_list_get_u32_go_c0(_t_0,_defv_0,_idx_0)), (_idx_0 === 0));
  }
}

function $util_list_get_u32_go_c0(_t_0,_defv_0,_idx_0) {
  return (_x_0) => {
    return $util_list_get_u32_go(_t_0, ((_idx_0 - 1) >>> 0), _defv_0);
  }
}
function $util_list_get_u32(_xs_0, _idx_0, _defv_0) {
  return $util_list_get_u32_go(_xs_0, _idx_0, _defv_0);
}

function $util_list_take_if(_h_0, _rest_0, _z_0) {
  if (_z_0) {
    return {$: "Nil"};
  } else {
    return {$: "Con", "head": _h_0, "tail": _rest_0({$: "Unit"})};
  }
}

function $util_list_take_u32(_xs_0, _n_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    return $util_list_take_if(_h_0, run_clo($util_list_take_u32_c0(_t_0,_n_0)), (_n_0 === 0));
  }
}

function $util_list_take_u32_c0(_t_0,_n_0) {
  return (_x_0) => {
    return $util_list_take_u32(_t_0, ((_n_0 - 1) >>> 0));
  }
}
function $util_list_drop_if(_h_0, _t_0, _rest_0, _z_0) {
  if (_z_0) {
    return {$: "Con", "head": _h_0, "tail": _t_0};
  } else {
    return run_tail(_rest_0, {$: "Unit"});
  }
}

function $util_list_drop_u32(_xs_0, _n_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    return $util_list_drop_if(_h_0, _t_0, run_clo($util_list_drop_u32_c0(_t_0,_n_0)), (_n_0 === 0));
  }
}

function $util_list_drop_u32_c0(_t_0,_n_0) {
  return (_x_0) => {
    return $util_list_drop_u32(_t_0, ((_n_0 - 1) >>> 0));
  }
}
function $util_list_rem_if(_h_0, _t_0, _rest_0, _z_0) {
  if (_z_0) {
    return _t_0;
  } else {
    return {$: "Con", "head": _h_0, "tail": _rest_0({$: "Unit"})};
  }
}

function $util_list_remove_u32(_xs_0, _idx_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    return $util_list_rem_if(_h_0, _t_0, run_clo($util_list_remove_u32_c0(_t_0,_idx_0)), (_idx_0 === 0));
  }
}

function $util_list_remove_u32_c0(_t_0,_idx_0) {
  return (_x_0) => {
    return $util_list_remove_u32(_t_0, ((_idx_0 - 1) >>> 0));
  }
}
function $util_tag_with_rng_cons(_s2_0, _h_0, _rest_0) {
  const _sf_0 = _rest_0["fst"];
  const _ts_0 = _rest_0["snd"];
  return {$: "Tuple", "fst": _sf_0, "snd": {$: "Con", "head": {$: "KPair", "k": (8 >= 32 ? 0 : (_s2_0 >>> 8) >>> 0), "v": _h_0}, "tail": _ts_0}};
}

function $util_tag_with_rng(_xs_0, _seed_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Tuple", "fst": _seed_0, "snd": {$: "Nil"}};
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    const _s2_0 = $$util_lcg_next(_seed_0);
    return $util_tag_with_rng_cons(_s2_0, _h_0, $$util_tag_with_rng(_t_0, _s2_0));
  }
}

function $util_insert_keyed_if(_ki_0, _vi_0, _kh_0, _vh_0, _t_0, _rest_0, _le_0) {
  if (_le_0) {
    return {$: "Con", "head": {$: "KPair", "k": _ki_0, "v": _vi_0}, "tail": {$: "Con", "head": {$: "KPair", "k": _kh_0, "v": _vh_0}, "tail": _t_0}};
  } else {
    return {$: "Con", "head": {$: "KPair", "k": _kh_0, "v": _vh_0}, "tail": _rest_0({$: "Unit"})};
  }
}

function $util_insert_keyed(_sorted_0, _item_0) {
  if (_sorted_0.$ === "Nil") {
    return {$: "Con", "head": _item_0, "tail": {$: "Nil"}};
  } else {
    const _t_0 = _sorted_0["head"];
    const _kh_0 = _t_0["k"];
    const _vh_0 = _t_0["v"];
    const _t_1 = _sorted_0["tail"];
    const _ki_0 = _item_0["k"];
    const _vi_0 = _item_0["v"];
    return $util_insert_keyed_if(_ki_0, _vi_0, _kh_0, _vh_0, _t_1, run_clo($util_insert_keyed_c0(_ki_0,_vi_0,_t_1)), (_ki_0 <= _kh_0));
  }
}

function $util_insert_keyed_c0(_ki_0,_vi_0,_t_1) {
  return (_x_0) => {
    return $util_insert_keyed(_t_1, {$: "KPair", "k": _ki_0, "v": _vi_0});
  }
}
function $util_sort_keyed(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    return $util_insert_keyed($$util_sort_keyed(_t_0), _h_0);
  }
}

function $util_untag_list(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _xs_0["head"];
    const _v_0 = _t_0["v"];
    const _t_1 = _xs_0["tail"];
    return {$: "Con", "head": _v_0, "tail": $$util_untag_list(_t_1)};
  }
}

function $util_shuffle_finish(_res_0) {
  const _sf_0 = _res_0["fst"];
  const _tagged_0 = _res_0["snd"];
  return {$: "Tuple", "fst": _sf_0, "snd": $$util_untag_list($$util_sort_keyed(_tagged_0))};
}

function $util_shuffle(_xs_0, _seed_0, _defv_0) {
  return $util_shuffle_finish($$util_tag_with_rng(_xs_0, _seed_0));
}

function $util_kv_get_if(_v_0, _rest_0, _eq_0) {
  if (_eq_0) {
    return _v_0;
  } else {
    return run_tail(_rest_0, {$: "Unit"});
  }
}

function $util_kv_get(_kvs_0, _key_0, _defv_0) {
  if (_kvs_0.$ === "Nil") {
    return _defv_0;
  } else {
    const _t_0 = _kvs_0["head"];
    const _k_0 = _t_0["k"];
    const _v_0 = _t_0["v"];
    const _t_1 = _kvs_0["tail"];
    return $util_kv_get_if(_v_0, run_clo($util_kv_get_c0(_key_0,_defv_0,_t_1)), $$String_eq(_k_0, _key_0));
  }
}

function $util_kv_get_c0(_key_0,_defv_0,_t_1) {
  return (_x_0) => {
    return $util_kv_get(_t_1, _key_0, _defv_0);
  }
}
function $util_kv_read_u32(_m_0, _defv_0) {
  if (_m_0.$ === "None") {
    return _defv_0;
  } else {
    const _n_0 = _m_0["value"];
    return _n_0;
  }
}

function $util_kv_get_u32(_kvs_0, _key_0, _defv_0) {
  return $util_kv_read_u32($$U32_read($$util_kv_get(_kvs_0, _key_0, "")), _defv_0);
}

function $util_kv_del_if(_k_0, _v_0, _rest_0, _eq_0) {
  if (_eq_0) {
    return _rest_0;
  } else {
    return {$: "Con", "head": {$: "KVPair", "k": _k_0, "v": _v_0}, "tail": _rest_0};
  }
}

function $util_kv_del(_kvs_0, _key_0) {
  if (_kvs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _kvs_0["head"];
    const _k_0 = _t_0["k"];
    const _v_0 = _t_0["v"];
    const _t_1 = _kvs_0["tail"];
    return $util_kv_del_if(_k_0, _v_0, $$util_kv_del(_t_1, _key_0), $$String_eq(_k_0, _key_0));
  }
}

function $util_kv_set(_kvs_0, _key_0, _val_0) {
  return {$: "Con", "head": {$: "KVPair", "k": _key_0, "v": _val_0}, "tail": $$util_kv_del(_kvs_0, _key_0)};
}

function $util_kv_set_u32(_kvs_0, _key_0, _val_0) {
  return $util_kv_set(_kvs_0, _key_0, $$U32_show(_val_0));
}

function $util_empty_prompt() {
  return {$: "PItem", "id": "", "en": "", "es": "", "sub_en": "", "sub_es": "", "extra_en": "", "extra_es": "", "tag": ""};
}

function $util_prompt_item_to_ref(_p_0, _idx_0, _p1_0, _p2_0) {
  const _en_0 = _p_0["en"];
  const _es_0 = _p_0["es"];
  const _sub_en_0 = _p_0["sub_en"];
  const _sub_es_0 = _p_0["sub_es"];
  const _ex_en_0 = _p_0["extra_en"];
  const _ex_es_0 = _p_0["extra_es"];
  const _tag_0 = _p_0["tag"];
  return {$: "PRef", "idx": _idx_0, "p1": _p1_0, "p2": _p2_0, "en": _en_0, "es": _es_0, "sub_en": _sub_en_0, "sub_es": _sub_es_0, "extra_en": _ex_en_0, "extra_es": _ex_es_0, "tag": _tag_0};
}

function $util_filter_tag_if(_p_0, _rest_0, _eq_0) {
  if (_eq_0) {
    return {$: "Con", "head": _p_0, "tail": _rest_0};
  } else {
    return _rest_0;
  }
}

function $util_filter_prompts_tag(_xs_0, _tag_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _xs_0["head"];
    const _id_0 = _t_0["id"];
    const _en_0 = _t_0["en"];
    const _es_0 = _t_0["es"];
    const _se_0 = _t_0["sub_en"];
    const _ss_0 = _t_0["sub_es"];
    const _ee_0 = _t_0["extra_en"];
    const _es2_0 = _t_0["extra_es"];
    const _pt_0 = _t_0["tag"];
    const _t_1 = _xs_0["tail"];
    return $util_filter_tag_if({$: "PItem", "id": _id_0, "en": _en_0, "es": _es_0, "sub_en": _se_0, "sub_es": _ss_0, "extra_en": _ee_0, "extra_es": _es2_0, "tag": _pt_0}, $$util_filter_prompts_tag(_t_1, _tag_0), $$String_eq(_pt_0, _tag_0));
  }
}

function $util_shuffle_prompts(_xs_0, _seed_0) {
  return $util_shuffle(_xs_0, _seed_0, $$util_empty_prompt());
}

function $util_shuffle_entries(_xs_0, _seed_0) {
  return $util_shuffle(_xs_0, _seed_0, {$: "EntryRec", "id": "", "owner": "", "slot": 0, "text": "", "text2": "", "num": 0, "flag": false});
}

function $util_shuffle_strings(_xs_0, _seed_0) {
  return $util_shuffle(_xs_0, _seed_0, "");
}

function $util_empty_player() {
  return {$: "PlayerRec", "id": "", "name": "", "token": "", "avatar": "star", "color": "#ff5e7e", "score": 0, "is_vip": false};
}

function $util_find_player_if(_p_0, _rest_0, _eq_0) {
  if (_eq_0) {
    return {$: "Some", "value": _p_0};
  } else {
    return run_tail(_rest_0, {$: "Unit"});
  }
}

function $util_find_player(_players_0, _pid_0) {
  if (_players_0.$ === "Nil") {
    return {$: "None"};
  } else {
    const _t_0 = _players_0["head"];
    const _id_0 = _t_0["id"];
    const _nm_0 = _t_0["name"];
    const _tok_0 = _t_0["token"];
    const _av_0 = _t_0["avatar"];
    const _col_0 = _t_0["color"];
    const _sc_0 = _t_0["score"];
    const _vip_0 = _t_0["is_vip"];
    const _t_1 = _players_0["tail"];
    return $util_find_player_if({$: "PlayerRec", "id": _id_0, "name": _nm_0, "token": _tok_0, "avatar": _av_0, "color": _col_0, "score": _sc_0, "is_vip": _vip_0}, run_clo($util_find_player_c0(_pid_0,_t_1)), $$String_eq(_id_0, _pid_0));
  }
}

function $util_find_player_c0(_pid_0,_t_1) {
  return (_x_0) => {
    return $util_find_player(_t_1, _pid_0);
  }
}
function $util_player_name_of(_m_0) {
  if (_m_0.$ === "None") {
    return "";
  } else {
    const _t_0 = _m_0["value"];
    const _nm_0 = _t_0["name"];
    return _nm_0;
  }
}

function $util_player_name(_players_0, _pid_0) {
  return $util_player_name_of($$util_find_player(_players_0, _pid_0));
}

function $util_player_vip_of(_m_0) {
  if (_m_0.$ === "None") {
    return false;
  } else {
    const _t_0 = _m_0["value"];
    const _vip_0 = _t_0["is_vip"];
    return _vip_0;
  }
}

function $util_player_is_vip(_players_0, _pid_0) {
  return $util_player_vip_of($$util_find_player(_players_0, _pid_0));
}

function $util_player_tok_of(_m_0, _tok_0) {
  if (_m_0.$ === "None") {
    return false;
  } else {
    const _t_0 = _m_0["value"];
    const _pt_0 = _t_0["token"];
    return $String_eq(_pt_0, _tok_0);
  }
}

function $util_player_token_ok(_players_0, _pid_0, _tok_0) {
  return $util_player_tok_of($$util_find_player(_players_0, _pid_0), _tok_0);
}

function $util_add_score_if(_id_0, _nm_0, _tok_0, _av_0, _col_0, _sc_0, _vip_0, _t_0, _delta_0, _rest_0, _eq_0) {
  if (_eq_0) {
    return {$: "Con", "head": {$: "PlayerRec", "id": _id_0, "name": _nm_0, "token": _tok_0, "avatar": _av_0, "color": _col_0, "score": ((_sc_0 + _delta_0) >>> 0), "is_vip": _vip_0}, "tail": _t_0};
  } else {
    return {$: "Con", "head": {$: "PlayerRec", "id": _id_0, "name": _nm_0, "token": _tok_0, "avatar": _av_0, "color": _col_0, "score": _sc_0, "is_vip": _vip_0}, "tail": _rest_0({$: "Unit"})};
  }
}

function $util_add_score(_players_0, _pid_0, _delta_0) {
  if (_players_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _players_0["head"];
    const _id_0 = _t_0["id"];
    const _nm_0 = _t_0["name"];
    const _tok_0 = _t_0["token"];
    const _av_0 = _t_0["avatar"];
    const _col_0 = _t_0["color"];
    const _sc_0 = _t_0["score"];
    const _vip_0 = _t_0["is_vip"];
    const _t_1 = _players_0["tail"];
    return $util_add_score_if(_id_0, _nm_0, _tok_0, _av_0, _col_0, _sc_0, _vip_0, _t_1, _delta_0, run_clo($util_add_score_c0(_pid_0,_delta_0,_t_1)), $$String_eq(_id_0, _pid_0));
  }
}

function $util_add_score_c0(_pid_0,_delta_0,_t_1) {
  return (_x_0) => {
    return $util_add_score(_t_1, _pid_0, _delta_0);
  }
}
function $util_reset_scores(_players_0) {
  if (_players_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _players_0["head"];
    const _id_0 = _t_0["id"];
    const _nm_0 = _t_0["name"];
    const _tok_0 = _t_0["token"];
    const _av_0 = _t_0["avatar"];
    const _col_0 = _t_0["color"];
    const _vip_0 = _t_0["is_vip"];
    const _t_1 = _players_0["tail"];
    return {$: "Con", "head": {$: "PlayerRec", "id": _id_0, "name": _nm_0, "token": _tok_0, "avatar": _av_0, "color": _col_0, "score": 0, "is_vip": _vip_0}, "tail": $$util_reset_scores(_t_1)};
  }
}

function $util_player_ids(_players_0) {
  if (_players_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _players_0["head"];
    const _id_0 = _t_0["id"];
    const _t_1 = _players_0["tail"];
    return {$: "Con", "head": _id_0, "tail": $$util_player_ids(_t_1)};
  }
}

function $util_players_count(_players_0) {
  return $util_list_len_u32(_players_0);
}

function $util_player_json_basic(_p_0, _submitted_0) {
  const _id_0 = _p_0["id"];
  const _nm_0 = _p_0["name"];
  const _av_0 = _p_0["avatar"];
  const _col_0 = _p_0["color"];
  const _sc_0 = _p_0["score"];
  const _vip_0 = _p_0["is_vip"];
  return $json_obj({$: "Con", "head": $$json_field_str("id", _id_0), "tail": {$: "Con", "head": $$json_field_str("name", _nm_0), "tail": {$: "Con", "head": $$json_field_str("avatar", _av_0), "tail": {$: "Con", "head": $$json_field_str("color", _col_0), "tail": {$: "Con", "head": $$json_field_u32("score", _sc_0), "tail": {$: "Con", "head": $$json_field_bool("is_vip", _vip_0), "tail": {$: "Con", "head": $$json_field_bool("submitted", _submitted_0), "tail": {$: "Nil"}}}}}}}});
}

function $util_count_entries_slot($0, $1, $2) {
  for (;;) {
    {
      const _entries_0 = $0;
      const _slot_0 = $1;
      const _acc_0 = $2;
      if (_entries_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _t_0 = _entries_0["head"];
        const _s_0 = _t_0["slot"];
        const _t_1 = _entries_0["tail"];
        $0 = _t_1;
        $1 = _slot_0;
        $2 = $$util_pick_u32((_s_0 === _slot_0), ((_acc_0 + 1) >>> 0), _acc_0);
        continue;
      }
    }
  }
}

function $util_entries_slot_if(_e_0, _rest_0, _eq_0) {
  if (_eq_0) {
    return {$: "Con", "head": _e_0, "tail": _rest_0};
  } else {
    return _rest_0;
  }
}

function $util_entries_for_slot(_entries_0, _slot_0) {
  if (_entries_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _entries_0["head"];
    const _id_0 = _t_0["id"];
    const _owner_0 = _t_0["owner"];
    const _s_0 = _t_0["slot"];
    const _txt_0 = _t_0["text"];
    const _txt2_0 = _t_0["text2"];
    const _num_0 = _t_0["num"];
    const _fl_0 = _t_0["flag"];
    const _t_1 = _entries_0["tail"];
    return $util_entries_slot_if({$: "EntryRec", "id": _id_0, "owner": _owner_0, "slot": _s_0, "text": _txt_0, "text2": _txt2_0, "num": _num_0, "flag": _fl_0}, $$util_entries_for_slot(_t_1, _slot_0), (_s_0 === _slot_0));
  }
}

function $util_bool_or_lazy(_b_0, _rest_0) {
  if (_b_0) {
    return true;
  } else {
    return run_tail(_rest_0, {$: "Unit"});
  }
}

function $util_bool_and_lazy(_b_0, _rest_0) {
  if (_b_0) {
    return run_tail(_rest_0, {$: "Unit"});
  } else {
    return false;
  }
}

function $util_str_tail(_s_0) {
  if (_s_0 === "") {
    return "";
  } else {
    const _t_0 = _s_0.slice(char_len(_s_0));
    return _t_0;
  }
}

function $util_is_adj_swap(_ca_0, _cb_0, _ta_0, _tb_0) {
  if (_ta_0 !== "") {
    const _t_0 = _ta_0.slice(0, char_len(_ta_0));
    const _ca2_0 = char_code(_t_0);
    if (_tb_0 !== "") {
      const _t_1 = _tb_0.slice(0, char_len(_tb_0));
      const _cb2_0 = char_code(_t_1);
      return $Bool_and((_ca_0 === _cb2_0), (_ca2_0 === _cb_0));
    } else {
      return false;
    }
  } else {
    return false;
  }
}

function $util_edit_dist_le_go(_fuel_0, _budget_0, _a_0, _b_0) {
  if (_fuel_0 == 0) {
    return false;
  } else {
    const __0 = (_fuel_0 - 1);
    if (_a_0 === "") {
      if (_b_0 === "") {
        return true;
      } else {
        const _x_0 = $$util_str_len_u32(_b_0);
        return (_x_0 <= _budget_0);
      }
    } else {
      const _t_0 = _a_0.slice(0, char_len(_a_0));
      const _ca_0 = char_code(_t_0);
      const _ta_0 = _a_0.slice(char_len(_a_0));
      if (_b_0 === "") {
        const _x_1 = $$util_str_len_u32((_t_0 + _ta_0));
        return (_x_1 <= _budget_0);
      } else {
        const _t_1 = _b_0.slice(0, char_len(_b_0));
        const _cb_0 = char_code(_t_1);
        const _tb_0 = _b_0.slice(char_len(_b_0));
        const _fu_0 = __0;
        const _aa_0 = (_t_0 + _ta_0);
        const _bb_0 = (_t_1 + _tb_0);
        const _b1_0 = $$util_u32_sub_sat(_budget_0, 1);
        return $util_if_lazy((_ca_0 === _cb_0), run_clo($util_edit_dist_le_go_c0(_tb_0,_ta_0,_fu_0,_budget_0)), run_clo($util_edit_dist_le_go_c1(_b1_0,_tb_0,_ta_0,_aa_0,_ca_0,_fu_0,_cb_0,_budget_0,_bb_0)));
      }
    }
  }
}

function $util_edit_dist_le_go_c0(_tb_0,_ta_0,_fu_0,_budget_0) {
  return (_x_2) => {
    return $util_edit_dist_le_go(_fu_0, _budget_0, _ta_0, _tb_0);
  }
}
function $util_edit_dist_le_go_c1(_b1_0,_tb_0,_ta_0,_aa_0,_ca_0,_fu_0,_cb_0,_budget_0,_bb_0) {
  return (_x_3) => {
    return $util_if_lazy((_budget_0 === 0), run_clo($util_edit_dist_le_go_c2()), run_clo($util_edit_dist_le_go_c3(_b1_0,_tb_0,_ta_0,_aa_0,_ca_0,_fu_0,_cb_0,_bb_0)));
  }
}
function $util_edit_dist_le_go_c2() {
  return (_x_4) => {
    return false;
  }
}
function $util_edit_dist_le_go_c3(_b1_0,_tb_0,_ta_0,_aa_0,_ca_0,_fu_0,_cb_0,_bb_0) {
  return (_x_5) => {
    return $util_bool_or_lazy($$util_bool_and_lazy($$util_is_adj_swap(_ca_0, _cb_0, _ta_0, _tb_0), run_clo($util_edit_dist_le_go_c4(_b1_0,_tb_0,_ta_0,_fu_0))), run_clo($util_edit_dist_le_go_c5(_b1_0,_tb_0,_ta_0,_aa_0,_fu_0,_bb_0)));
  }
}
function $util_edit_dist_le_go_c4(_b1_0,_tb_0,_ta_0,_fu_0) {
  return (_x_6) => {
    return $util_edit_dist_le_go(_fu_0, _b1_0, $$util_str_tail(_ta_0), $$util_str_tail(_tb_0));
  }
}
function $util_edit_dist_le_go_c5(_b1_0,_tb_0,_ta_0,_aa_0,_fu_0,_bb_0) {
  return (_x_7) => {
    return $util_bool_or_lazy($$util_edit_dist_le_go(_fu_0, _b1_0, _ta_0, _tb_0), run_clo($util_edit_dist_le_go_c6(_b1_0,_tb_0,_ta_0,_aa_0,_fu_0,_bb_0)));
  }
}
function $util_edit_dist_le_go_c6(_b1_0,_tb_0,_ta_0,_aa_0,_fu_0,_bb_0) {
  return (_x_8) => {
    return $util_bool_or_lazy($$util_edit_dist_le_go(_fu_0, _b1_0, _ta_0, _bb_0), run_clo($util_edit_dist_le_go_c7(_b1_0,_tb_0,_aa_0,_fu_0)));
  }
}
function $util_edit_dist_le_go_c7(_b1_0,_tb_0,_aa_0,_fu_0) {
  return (_x_9) => {
    return $util_edit_dist_le_go(_fu_0, _b1_0, _aa_0, _tb_0);
  }
}
function $util_edit_dist_le(_budget_0, _a_0, _b_0) {
  const _la_0 = $$util_str_len_u32(_a_0);
  const _lb_0 = $$util_str_len_u32(_b_0);
  const _diff_0 = $$util_u32_abs_diff(_la_0, _lb_0);
  const _x_0 = ((_la_0 + _lb_0) >>> 0);
  const _x_1 = $$util_u32_min(((_x_0 + 2) >>> 0), 96);
  const _fuel_0 = (_x_1 );
  return $util_if_lazy((_diff_0 > _budget_0), run_clo($util_edit_dist_le_c0()), run_clo($util_edit_dist_le_c1(_a_0,_budget_0,_b_0,_fuel_0)));
}

function $util_edit_dist_le_c0() {
  return (_x_2) => {
    return false;
  }
}
function $util_edit_dist_le_c1(_a_0,_budget_0,_b_0,_fuel_0) {
  return (_x_3) => {
    return $util_edit_dist_le_go(_fuel_0, _budget_0, _a_0, _b_0);
  }
}
function $util_str_contains_norm(_hay_0, _needle_0) {
  if (_hay_0 === "") {
    return $String_is_empty(_needle_0);
  } else {
    const _c_0 = _hay_0.slice(0, char_len(_hay_0));
    const _t_0 = _hay_0.slice(char_len(_hay_0));
    const _full_0 = (_c_0 + _t_0);
    return $util_bool_or_lazy($$String_starts_with(_full_0, _needle_0), run_clo($util_str_contains_norm_c0(_t_0,_needle_0)));
  }
}

function $util_str_contains_norm_c0(_t_0,_needle_0) {
  return (_x_0) => {
    return $util_str_contains_norm(_t_0, _needle_0);
  }
}
function $util_fuzzy_match_norm(_a_0, _b_0) {
  const _na_0 = $$util_strip_article(_a_0);
  const _nb_0 = $$util_strip_article(_b_0);
  const _la_0 = $$util_str_len_u32(_na_0);
  const _lb_0 = $$util_str_len_u32(_nb_0);
  const _minl_0 = $$util_u32_min(_la_0, _lb_0);
  const _maxl_0 = $$util_u32_max(_la_0, _lb_0);
  const _budget_0 = $$util_pick_u32((_minl_0 < 6), 1, 2);
  const _x_0 = (Math.imul(_minl_0, 2) >>> 0);
  const _sub_ok_0 = $$Bool_and((_minl_0 >= 5), (_x_0 >= _maxl_0));
  const _x_1 = (_la_0 < 4);
  const _x_2 = (_lb_0 < 4);
  return $util_if_lazy((_x_1 || _x_2), run_clo($util_fuzzy_match_norm_c0()), run_clo($util_fuzzy_match_norm_c1(_budget_0,_na_0,_sub_ok_0,_nb_0)));
}

function $util_fuzzy_match_norm_c0() {
  return (_x_3) => {
    return false;
  }
}
function $util_fuzzy_match_norm_c1(_budget_0,_na_0,_sub_ok_0,_nb_0) {
  return (_x_4) => {
    return $util_if_lazy($$String_eq(_na_0, _nb_0), run_clo($util_fuzzy_match_norm_c2()), run_clo($util_fuzzy_match_norm_c3(_budget_0,_na_0,_sub_ok_0,_nb_0)));
  }
}
function $util_fuzzy_match_norm_c2() {
  return (_x_5) => {
    return false;
  }
}
function $util_fuzzy_match_norm_c3(_budget_0,_na_0,_sub_ok_0,_nb_0) {
  return (_x_6) => {
    return $util_bool_or_lazy($$util_edit_dist_le(_budget_0, _na_0, _nb_0), run_clo($util_fuzzy_match_norm_c4(_na_0,_sub_ok_0,_nb_0)));
  }
}
function $util_fuzzy_match_norm_c4(_na_0,_sub_ok_0,_nb_0) {
  return (_x_7) => {
    return $util_bool_and_lazy(_sub_ok_0, run_clo($util_fuzzy_match_norm_c5(_na_0,_nb_0)));
  }
}
function $util_fuzzy_match_norm_c5(_na_0,_nb_0) {
  return (_x_8) => {
    return $util_bool_or_lazy($$util_str_contains_norm(_nb_0, _na_0), run_clo($util_fuzzy_match_norm_c6(_na_0,_nb_0)));
  }
}
function $util_fuzzy_match_norm_c6(_na_0,_nb_0) {
  return (_x_9) => {
    return $util_str_contains_norm(_na_0, _nb_0);
  }
}
function $util_has_entry_owner_slot(_entries_0, _owner_0, _slot_0) {
  if (_entries_0.$ === "Nil") {
    return false;
  } else {
    const _t_0 = _entries_0["head"];
    const _ow_0 = _t_0["owner"];
    const _s_0 = _t_0["slot"];
    const _t_1 = _entries_0["tail"];
    return $util_bool_or_lazy($$Bool_and((_s_0 === _slot_0), $$String_eq(_ow_0, _owner_0)), run_clo($util_has_entry_owner_slot_c0(_slot_0,_t_1,_owner_0)));
  }
}

function $util_has_entry_owner_slot_c0(_slot_0,_t_1,_owner_0) {
  return (_x_0) => {
    return $util_has_entry_owner_slot(_t_1, _owner_0, _slot_0);
  }
}
function $util_find_entry_if(_e_0, _rest_0, _eq_0) {
  if (_eq_0) {
    return {$: "Some", "value": _e_0};
  } else {
    return run_tail(_rest_0, {$: "Unit"});
  }
}

function $util_find_entry_owner_slot(_entries_0, _owner_0, _slot_0) {
  if (_entries_0.$ === "Nil") {
    return {$: "None"};
  } else {
    const _t_0 = _entries_0["head"];
    const _id_0 = _t_0["id"];
    const _ow_0 = _t_0["owner"];
    const _s_0 = _t_0["slot"];
    const _txt_0 = _t_0["text"];
    const _txt2_0 = _t_0["text2"];
    const _num_0 = _t_0["num"];
    const _fl_0 = _t_0["flag"];
    const _t_1 = _entries_0["tail"];
    const _hit_0 = $$Bool_and((_s_0 === _slot_0), $$String_eq(_ow_0, _owner_0));
    return $util_find_entry_if({$: "EntryRec", "id": _id_0, "owner": _ow_0, "slot": _s_0, "text": _txt_0, "text2": _txt2_0, "num": _num_0, "flag": _fl_0}, run_clo($util_find_entry_owner_slot_c0(_owner_0,_t_1,_slot_0)), _hit_0);
  }
}

function $util_find_entry_owner_slot_c0(_owner_0,_t_1,_slot_0) {
  return (_x_0) => {
    return $util_find_entry_owner_slot(_t_1, _owner_0, _slot_0);
  }
}
function $util_find_entry_by_id(_entries_0, _eid_0) {
  if (_entries_0.$ === "Nil") {
    return {$: "None"};
  } else {
    const _t_0 = _entries_0["head"];
    const _id_0 = _t_0["id"];
    const _ow_0 = _t_0["owner"];
    const _s_0 = _t_0["slot"];
    const _txt_0 = _t_0["text"];
    const _txt2_0 = _t_0["text2"];
    const _num_0 = _t_0["num"];
    const _fl_0 = _t_0["flag"];
    const _t_1 = _entries_0["tail"];
    return $util_find_entry_if({$: "EntryRec", "id": _id_0, "owner": _ow_0, "slot": _s_0, "text": _txt_0, "text2": _txt2_0, "num": _num_0, "flag": _fl_0}, run_clo($util_find_entry_by_id_c0(_t_1,_eid_0)), $$String_eq(_id_0, _eid_0));
  }
}

function $util_find_entry_by_id_c0(_t_1,_eid_0) {
  return (_x_0) => {
    return $util_find_entry_by_id(_t_1, _eid_0);
  }
}
function $util_replace_entry_if(_old_e_0, _new_e_0, _t_0, _rest_0, _hit_0) {
  if (_hit_0) {
    return {$: "Con", "head": _new_e_0, "tail": _t_0};
  } else {
    return {$: "Con", "head": _old_e_0, "tail": _rest_0({$: "Unit"})};
  }
}

function $util_replace_entry_by_owner_slot(_entries_0, _owner_0, _slot_0, _new_e_0) {
  if (_entries_0.$ === "Nil") {
    return {$: "Con", "head": _new_e_0, "tail": {$: "Nil"}};
  } else {
    const _t_0 = _entries_0["head"];
    const _id_0 = _t_0["id"];
    const _ow_0 = _t_0["owner"];
    const _s_0 = _t_0["slot"];
    const _txt_0 = _t_0["text"];
    const _txt2_0 = _t_0["text2"];
    const _num_0 = _t_0["num"];
    const _fl_0 = _t_0["flag"];
    const _t_1 = _entries_0["tail"];
    const _hit_0 = $$Bool_and((_s_0 === _slot_0), $$String_eq(_ow_0, _owner_0));
    return $util_replace_entry_if({$: "EntryRec", "id": _id_0, "owner": _ow_0, "slot": _s_0, "text": _txt_0, "text2": _txt2_0, "num": _num_0, "flag": _fl_0}, _new_e_0, _t_1, run_clo($util_replace_entry_by_owner_slot_c0(_owner_0,_new_e_0,_slot_0,_t_1)), _hit_0);
  }
}

function $util_replace_entry_by_owner_slot_c0(_owner_0,_new_e_0,_slot_0,_t_1) {
  return (_x_0) => {
    return $util_replace_entry_by_owner_slot(_t_1, _owner_0, _slot_0, _new_e_0);
  }
}
function $util_has_voted_slot(_votes_0, _voter_0, _slot_0) {
  if (_votes_0.$ === "Nil") {
    return false;
  } else {
    const _t_0 = _votes_0["head"];
    const _v_0 = _t_0["voter"];
    const _s_0 = _t_0["slot"];
    const _t_1 = _votes_0["tail"];
    return $util_bool_or_lazy($$Bool_and((_s_0 === _slot_0), $$String_eq(_v_0, _voter_0)), run_clo($util_has_voted_slot_c0(_voter_0,_slot_0,_t_1)));
  }
}

function $util_has_voted_slot_c0(_voter_0,_slot_0,_t_1) {
  return (_x_0) => {
    return $util_has_voted_slot(_t_1, _voter_0, _slot_0);
  }
}
function $util_votes_slot_if(_v_0, _rest_0, _eq_0) {
  if (_eq_0) {
    return {$: "Con", "head": _v_0, "tail": _rest_0};
  } else {
    return _rest_0;
  }
}

function $util_votes_for_slot(_votes_0, _slot_0) {
  if (_votes_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _votes_0["head"];
    const _v_0 = _t_0["voter"];
    const _s_0 = _t_0["slot"];
    const _ch_0 = _t_0["choice"];
    const _num_0 = _t_0["num"];
    const _t_1 = _votes_0["tail"];
    return $util_votes_slot_if({$: "VoteItem", "voter": _v_0, "slot": _s_0, "choice": _ch_0, "num": _num_0}, $$util_votes_for_slot(_t_1, _slot_0), (_s_0 === _slot_0));
  }
}

function $util_count_votes_choice($0, $1, $2, $3) {
  for (;;) {
    {
      const _votes_0 = $0;
      const _slot_0 = $1;
      const _choice_0 = $2;
      const _acc_0 = $3;
      if (_votes_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _t_0 = _votes_0["head"];
        const _s_0 = _t_0["slot"];
        const _ch_0 = _t_0["choice"];
        const _t_1 = _votes_0["tail"];
        const _hit_0 = $$Bool_and((_s_0 === _slot_0), $$String_eq(_ch_0, _choice_0));
        $0 = _t_1;
        $1 = _slot_0;
        $2 = _choice_0;
        $3 = $$util_pick_u32(_hit_0, ((_acc_0 + 1) >>> 0), _acc_0);
        continue;
      }
    }
  }
}

function $util_count_votes_slot($0, $1, $2) {
  for (;;) {
    {
      const _votes_0 = $0;
      const _slot_0 = $1;
      const _acc_0 = $2;
      if (_votes_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _t_0 = _votes_0["head"];
        const _s_0 = _t_0["slot"];
        const _t_1 = _votes_0["tail"];
        $0 = _t_1;
        $1 = _slot_0;
        $2 = $$util_pick_u32((_s_0 === _slot_0), ((_acc_0 + 1) >>> 0), _acc_0);
        continue;
      }
    }
  }
}

function $util_find_prompt_if(_p_0, _rest_0, _eq_0) {
  if (_eq_0) {
    return {$: "Some", "value": _p_0};
  } else {
    return run_tail(_rest_0, {$: "Unit"});
  }
}

function $util_find_prompt_idx(_prompts_0, _idx_0) {
  if (_prompts_0.$ === "Nil") {
    return {$: "None"};
  } else {
    const _t_0 = _prompts_0["head"];
    const _i_0 = _t_0["idx"];
    const _p1_0 = _t_0["p1"];
    const _p2_0 = _t_0["p2"];
    const _en_0 = _t_0["en"];
    const _es_0 = _t_0["es"];
    const _se_0 = _t_0["sub_en"];
    const _ss_0 = _t_0["sub_es"];
    const _ee_0 = _t_0["extra_en"];
    const _es2_0 = _t_0["extra_es"];
    const _tag_0 = _t_0["tag"];
    const _t_1 = _prompts_0["tail"];
    return $util_find_prompt_if({$: "PRef", "idx": _i_0, "p1": _p1_0, "p2": _p2_0, "en": _en_0, "es": _es_0, "sub_en": _se_0, "sub_es": _ss_0, "extra_en": _ee_0, "extra_es": _es2_0, "tag": _tag_0}, run_clo($util_find_prompt_idx_c0(_t_1,_idx_0)), (_i_0 === _idx_0));
  }
}

function $util_find_prompt_idx_c0(_t_1,_idx_0) {
  return (_x_0) => {
    return $util_find_prompt_idx(_t_1, _idx_0);
  }
}
function $util_score_le(_a_0, _b_0) {
  const _sa_0 = _a_0["score"];
  const _sb_0 = _b_0["score"];
  return (_sa_0 >= _sb_0);
}

function $util_sort_players_desc(_players_0) {
  return $List_sort_0(_players_0);
}

function $util_first_player_name(_ps_0) {
  if (_ps_0.$ === "Nil") {
    return "";
  } else {
    const _t_0 = _ps_0["head"];
    const _nm_0 = _t_0["name"];
    return _nm_0;
  }
}

function $util_standings_json_go(_ps_0, _rank_0) {
  if (_ps_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _ps_0["head"];
    const _id_0 = _t_0["id"];
    const _nm_0 = _t_0["name"];
    const _av_0 = _t_0["avatar"];
    const _col_0 = _t_0["color"];
    const _sc_0 = _t_0["score"];
    const _t_1 = _ps_0["tail"];
    const _item_0 = $$json_obj({$: "Con", "head": $$json_field_str("id", _id_0), "tail": {$: "Con", "head": $$json_field_str("name", _nm_0), "tail": {$: "Con", "head": $$json_field_str("avatar", _av_0), "tail": {$: "Con", "head": $$json_field_str("color", _col_0), "tail": {$: "Con", "head": $$json_field_u32("score", _sc_0), "tail": {$: "Con", "head": $$json_field_u32("rank", _rank_0), "tail": {$: "Nil"}}}}}}});
    return {$: "Con", "head": _item_0, "tail": $$util_standings_json_go(_t_1, ((_rank_0 + 1) >>> 0))};
  }
}

function $util_render_scoreboard(_players_0, _title_0, _extra_note_0) {
  const _sorted_0 = $$util_sort_players_desc(_players_0);
  const _winner_0 = $$util_first_player_name(_sorted_0);
  return $json_obj({$: "Con", "head": $$json_field_str("title", _title_0), "tail": {$: "Con", "head": $$json_field_str("winner_name", _winner_0), "tail": {$: "Con", "head": $$json_field("standings", $$json_arr($$util_standings_json_go(_sorted_0, 1))), "tail": {$: "Con", "head": $$json_field_str("extra_note", _extra_note_0), "tail": {$: "Nil"}}}}});
}

function $util_ok_step(_state_0, _players_0, _phase_0, _round_0, _total_rounds_0, _timer_ms_0, _timer_total_ms_0, _seed_0) {
  return {$: "GStep", "ok": true, "err_code": "", "msg_en": "", "msg_es": "", "state": _state_0, "players": _players_0, "phase": _phase_0, "round": _round_0, "total_rounds": _total_rounds_0, "timer_ms": _timer_ms_0, "timer_total_ms": _timer_total_ms_0, "seed": _seed_0, "changed": true};
}

function $util_noop_step(_state_0, _players_0, _phase_0, _round_0, _total_rounds_0, _timer_ms_0, _timer_total_ms_0, _seed_0) {
  return {$: "GStep", "ok": true, "err_code": "", "msg_en": "", "msg_es": "", "state": _state_0, "players": _players_0, "phase": _phase_0, "round": _round_0, "total_rounds": _total_rounds_0, "timer_ms": _timer_ms_0, "timer_total_ms": _timer_total_ms_0, "seed": _seed_0, "changed": false};
}

function $util_err_step(_code_0, _msg_en_0, _msg_es_0, _state_0, _players_0, _phase_0, _round_0, _total_rounds_0, _timer_ms_0, _timer_total_ms_0, _seed_0) {
  return {$: "GStep", "ok": false, "err_code": _code_0, "msg_en": _msg_en_0, "msg_es": _msg_es_0, "state": _state_0, "players": _players_0, "phase": _phase_0, "round": _round_0, "total_rounds": _total_rounds_0, "timer_ms": _timer_ms_0, "timer_total_ms": _timer_total_ms_0, "seed": _seed_0, "changed": false};
}

function $ui_layout_bool_and_lazy(_b_0, _rest_0) {
  if (_b_0) {
    return run_tail(_rest_0, {$: "Unit"});
  } else {
    return false;
  }
}

function $ui_layout_u32_add_le(_a_0, _b_0, _limit_0) {
  return $ui_layout_bool_and_lazy((_a_0 <= _limit_0), run_clo($ui_layout_u32_add_le_c0(_b_0,_limit_0,_a_0)));
}

function $ui_layout_u32_add_le_c0(_b_0,_limit_0,_a_0) {
  return (_x_0) => {
    const _x_1 = ((_limit_0 - _a_0) >>> 0);
    return (_b_0 <= _x_1);
  }
}
function $ui_layout_rect_is_empty(_r_0) {
  const _w_0 = _r_0["w"];
  const _h_0 = _r_0["h"];
  return $util_bool_or_lazy((_w_0 === 0), run_clo($ui_layout_rect_is_empty_c0(_h_0)));
}

function $ui_layout_rect_is_empty_c0(_h_0) {
  return (_x_0) => {
    return (_h_0 === 0);
  }
}
function $ui_layout_rect_inside_go(_ox_0, _oy_0, _ow_0, _oh_0, _ix_0, _iy_0, _iw_0, _ih_0) {
  const _x_ge_0 = (_ix_0 >= _ox_0);
  const _y_ge_0 = (_iy_0 >= _oy_0);
  const _x_ok_0 = $$ui_layout_bool_and_lazy(_x_ge_0, run_clo($ui_layout_rect_inside_go_c0(_ix_0,_ox_0,_iw_0,_ow_0)));
  const _y_ok_0 = $$ui_layout_bool_and_lazy(_y_ge_0, run_clo($ui_layout_rect_inside_go_c1(_iy_0,_oy_0,_ih_0,_oh_0)));
  return $ui_layout_bool_and_lazy(_x_ok_0, run_clo($ui_layout_rect_inside_go_c2(_y_ok_0)));
}

function $ui_layout_rect_inside_go_c0(_ix_0,_ox_0,_iw_0,_ow_0) {
  return (_x_0) => {
    return $ui_layout_u32_add_le(((_ix_0 - _ox_0) >>> 0), _iw_0, _ow_0);
  }
}
function $ui_layout_rect_inside_go_c1(_iy_0,_oy_0,_ih_0,_oh_0) {
  return (_x_1) => {
    return $ui_layout_u32_add_le(((_iy_0 - _oy_0) >>> 0), _ih_0, _oh_0);
  }
}
function $ui_layout_rect_inside_go_c2(_y_ok_0) {
  return (_x_2) => {
    return _y_ok_0;
  }
}
function $ui_layout_rect_inside(_outer_0, _inner_0) {
  const _ox_0 = _outer_0["x"];
  const _oy_0 = _outer_0["y"];
  const _ow_0 = _outer_0["w"];
  const _oh_0 = _outer_0["h"];
  const _ix_0 = _inner_0["x"];
  const _iy_0 = _inner_0["y"];
  const _iw_0 = _inner_0["w"];
  const _ih_0 = _inner_0["h"];
  return $ui_layout_rect_inside_go(_ox_0, _oy_0, _ow_0, _oh_0, _ix_0, _iy_0, _iw_0, _ih_0);
}

function $ui_layout_rect_disjoint_coords(_ax_0, _ay_0, _aw_0, _ah_0, _bx_0, _by_0, _bw_0, _bh_0) {
  const _a_empty_0 = $$util_bool_or_lazy((_aw_0 === 0), run_clo($ui_layout_rect_disjoint_coords_c0(_ah_0)));
  const _b_empty_0 = $$util_bool_or_lazy((_bw_0 === 0), run_clo($ui_layout_rect_disjoint_coords_c1(_bh_0)));
  const _any_empty_0 = $$util_bool_or_lazy(_a_empty_0, run_clo($ui_layout_rect_disjoint_coords_c2(_b_empty_0)));
  const _sep_left_0 = $$ui_layout_u32_add_le(_ax_0, _aw_0, _bx_0);
  const _sep_right_0 = $$ui_layout_u32_add_le(_bx_0, _bw_0, _ax_0);
  const _sep_above_0 = $$ui_layout_u32_add_le(_ay_0, _ah_0, _by_0);
  const _sep_below_0 = $$ui_layout_u32_add_le(_by_0, _bh_0, _ay_0);
  return $util_bool_or_lazy(_any_empty_0, run_clo($ui_layout_rect_disjoint_coords_c3(_sep_above_0,_sep_left_0,_sep_below_0,_sep_right_0)));
}

function $ui_layout_rect_disjoint_coords_c0(_ah_0) {
  return (_x_0) => {
    return (_ah_0 === 0);
  }
}
function $ui_layout_rect_disjoint_coords_c1(_bh_0) {
  return (_x_1) => {
    return (_bh_0 === 0);
  }
}
function $ui_layout_rect_disjoint_coords_c2(_b_empty_0) {
  return (_x_2) => {
    return _b_empty_0;
  }
}
function $ui_layout_rect_disjoint_coords_c3(_sep_above_0,_sep_left_0,_sep_below_0,_sep_right_0) {
  return (_x_3) => {
    return $util_bool_or_lazy(_sep_left_0, run_clo($ui_layout_rect_disjoint_coords_c4(_sep_above_0,_sep_below_0,_sep_right_0)));
  }
}
function $ui_layout_rect_disjoint_coords_c4(_sep_above_0,_sep_below_0,_sep_right_0) {
  return (_x_4) => {
    return $util_bool_or_lazy(_sep_right_0, run_clo($ui_layout_rect_disjoint_coords_c5(_sep_above_0,_sep_below_0)));
  }
}
function $ui_layout_rect_disjoint_coords_c5(_sep_above_0,_sep_below_0) {
  return (_x_5) => {
    return $util_bool_or_lazy(_sep_above_0, run_clo($ui_layout_rect_disjoint_coords_c6(_sep_below_0)));
  }
}
function $ui_layout_rect_disjoint_coords_c6(_sep_below_0) {
  return (_x_6) => {
    return _sep_below_0;
  }
}
function $ui_layout_rect_disjoint(_a_0, _b_0) {
  const _ax_0 = _a_0["x"];
  const _ay_0 = _a_0["y"];
  const _aw_0 = _a_0["w"];
  const _ah_0 = _a_0["h"];
  const _bx_0 = _b_0["x"];
  const _by_0 = _b_0["y"];
  const _bw_0 = _b_0["w"];
  const _bh_0 = _b_0["h"];
  return $ui_layout_rect_disjoint_coords(_ax_0, _ay_0, _aw_0, _ah_0, _bx_0, _by_0, _bw_0, _bh_0);
}

function $ui_layout_split_v_go(_x_0, _y_0, _w_0, _h_0, _top_h_0, _gap_0) {
  const _ah_0 = $$util_u32_min(_top_h_0, _h_0);
  const _rem_0 = ((_h_0 - _ah_0) >>> 0);
  const _g_0 = $$util_u32_min(_gap_0, _rem_0);
  const _bh_0 = ((_rem_0 - _g_0) >>> 0);
  const _x_1 = ((_y_0 + _ah_0) >>> 0);
  const _by_0 = ((_x_1 + _g_0) >>> 0);
  return {$: "SplitPair", "a": {$: "RectBox", "x": _x_0, "y": _y_0, "w": _w_0, "h": _ah_0}, "b": {$: "RectBox", "x": _x_0, "y": _by_0, "w": _w_0, "h": _bh_0}};
}

function $ui_layout_split_v(_box_0, _top_h_0, _gap_0) {
  const _x_0 = _box_0["x"];
  const _y_0 = _box_0["y"];
  const _w_0 = _box_0["w"];
  const _h_0 = _box_0["h"];
  return $ui_layout_split_v_go(_x_0, _y_0, _w_0, _h_0, _top_h_0, _gap_0);
}

function $ui_layout_split_h_go(_x_0, _y_0, _w_0, _h_0, _left_w_0, _gap_0) {
  const _aw_0 = $$util_u32_min(_left_w_0, _w_0);
  const _rem_0 = ((_w_0 - _aw_0) >>> 0);
  const _g_0 = $$util_u32_min(_gap_0, _rem_0);
  const _bw_0 = ((_rem_0 - _g_0) >>> 0);
  const _x_1 = ((_x_0 + _aw_0) >>> 0);
  const _bx_0 = ((_x_1 + _g_0) >>> 0);
  return {$: "SplitPair", "a": {$: "RectBox", "x": _x_0, "y": _y_0, "w": _aw_0, "h": _h_0}, "b": {$: "RectBox", "x": _bx_0, "y": _y_0, "w": _bw_0, "h": _h_0}};
}

function $ui_layout_split_h(_box_0, _left_w_0, _gap_0) {
  const _x_0 = _box_0["x"];
  const _y_0 = _box_0["y"];
  const _w_0 = _box_0["w"];
  const _h_0 = _box_0["h"];
  return $ui_layout_split_h_go(_x_0, _y_0, _w_0, _h_0, _left_w_0, _gap_0);
}

function $ui_layout_phone_touch_height(_h_0) {
  return $util_u32_max(_h_0, 48);
}

function $ui_layout_build_tv_stage(_vw_0, _vh_0, _header_0, _main_0, _footer_0, _s3_0) {
  const _left_0 = _s3_0["a"];
  const _right_0 = _s3_0["b"];
  const _canvas_px_0 = $$util_u32_min($$util_u32_min(_vw_0, _vh_0), 480);
  const _btn_h_0 = $$ui_layout_phone_touch_height(52);
  const _card_cols_0 = $$util_pick_u32((_vw_0 >= 1200), 5, $$util_pick_u32((_vw_0 >= 900), 4, 2));
  return {$: "LSpec", "vp_w": _vw_0, "vp_h": _vh_0, "header": _header_0, "main": _main_0, "footer": _footer_0, "left": _left_0, "right": _right_0, "canvas_px": _canvas_px_0, "btn_h": _btn_h_0, "card_cols": _card_cols_0};
}

function $ui_layout_build_tv_split_main(_vw_0, _vh_0, _header_0, _main_0, _footer_0) {
  const _mx_0 = _main_0["x"];
  const _my_0 = _main_0["y"];
  const _mw_0 = _main_0["w"];
  const _mh_0 = _main_0["h"];
  const _x_0 = (2 === 0 ? 0 : (_mw_0 / 2) >>> 0);
  const _x_1 = (8 === 0 ? 0 : (_mw_0 / 8) >>> 0);
  const _left_w_0 = $$util_u32_sub_sat(((_x_0 + _x_1) >>> 0), 8);
  return $ui_layout_build_tv_stage(_vw_0, _vh_0, _header_0, {$: "RectBox", "x": _mx_0, "y": _my_0, "w": _mw_0, "h": _mh_0}, _footer_0, $$ui_layout_split_h({$: "RectBox", "x": _mx_0, "y": _my_0, "w": _mw_0, "h": _mh_0}, _left_w_0, 16));
}

function $ui_layout_build_tv_s2(_vw_0, _vh_0, _header_0, _s2_0) {
  const _main_0 = _s2_0["a"];
  const _footer_0 = _s2_0["b"];
  return $ui_layout_build_tv_split_main(_vw_0, _vh_0, _header_0, _main_0, _footer_0);
}

function $ui_layout_build_tv_s1(_vw_0, _vh_0, _ftr_h_0, _gap_v_0, _s1_0) {
  const _header_0 = _s1_0["a"];
  const _t_0 = _s1_0["b"];
  const _rx_0 = _t_0["x"];
  const _ry_0 = _t_0["y"];
  const _rw_0 = _t_0["w"];
  const _rh_0 = _t_0["h"];
  const _main_h_0 = $$util_u32_sub_sat(_rh_0, ((_ftr_h_0 + _gap_v_0) >>> 0));
  return $ui_layout_build_tv_s2(_vw_0, _vh_0, _header_0, $$ui_layout_split_v({$: "RectBox", "x": _rx_0, "y": _ry_0, "w": _rw_0, "h": _rh_0}, _main_h_0, _gap_v_0));
}

function $ui_layout_compute_tv_layout(_vw_0, _vh_0) {
  const _hdr_h_0 = $$util_u32_clamp((13 === 0 ? 0 : (_vh_0 / 13) >>> 0), 52, 74);
  const _ftr_h_0 = $$util_u32_clamp((14 === 0 ? 0 : (_vh_0 / 14) >>> 0), 46, 66);
  return $ui_layout_build_tv_s1(_vw_0, _vh_0, _ftr_h_0, 8, $$ui_layout_split_v({$: "RectBox", "x": 0, "y": 0, "w": _vw_0, "h": _vh_0}, _hdr_h_0, 8));
}

function $ui_layout_build_phone_stage(_vw_0, _vh_0, _header_0, _main_0, _footer_0, _s3_0) {
  const _left_0 = _s3_0["a"];
  const _right_0 = _s3_0["b"];
  const _canvas_px_0 = $$util_u32_min($$util_u32_sub_sat(_vw_0, 48), 320);
  const _btn_h_0 = $$ui_layout_phone_touch_height(52);
  const _card_cols_0 = $$util_pick_u32((_vw_0 < 340), 1, 2);
  return {$: "LSpec", "vp_w": _vw_0, "vp_h": _vh_0, "header": _header_0, "main": _main_0, "footer": _footer_0, "left": _left_0, "right": _right_0, "canvas_px": _canvas_px_0, "btn_h": _btn_h_0, "card_cols": _card_cols_0};
}

function $ui_layout_build_phone_split_main(_vw_0, _vh_0, _header_0, _main_0, _footer_0) {
  const _mx_0 = _main_0["x"];
  const _my_0 = _main_0["y"];
  const _mw_0 = _main_0["w"];
  const _mh_0 = _main_0["h"];
  const _x_0 = (2 === 0 ? 0 : (_mh_0 / 2) >>> 0);
  const _x_1 = (6 === 0 ? 0 : (_mh_0 / 6) >>> 0);
  const _top_h_0 = ((_x_0 + _x_1) >>> 0);
  return $ui_layout_build_phone_stage(_vw_0, _vh_0, _header_0, {$: "RectBox", "x": _mx_0, "y": _my_0, "w": _mw_0, "h": _mh_0}, _footer_0, $$ui_layout_split_v({$: "RectBox", "x": _mx_0, "y": _my_0, "w": _mw_0, "h": _mh_0}, _top_h_0, 8));
}

function $ui_layout_build_phone_s2(_vw_0, _vh_0, _header_0, _s2_0) {
  const _main_0 = _s2_0["a"];
  const _footer_0 = _s2_0["b"];
  return $ui_layout_build_phone_split_main(_vw_0, _vh_0, _header_0, _main_0, _footer_0);
}

function $ui_layout_build_phone_s1(_vw_0, _vh_0, _ftr_h_0, _gap_v_0, _s1_0) {
  const _header_0 = _s1_0["a"];
  const _t_0 = _s1_0["b"];
  const _rx_0 = _t_0["x"];
  const _ry_0 = _t_0["y"];
  const _rw_0 = _t_0["w"];
  const _rh_0 = _t_0["h"];
  const _main_h_0 = $$util_u32_sub_sat(_rh_0, ((_ftr_h_0 + _gap_v_0) >>> 0));
  return $ui_layout_build_phone_s2(_vw_0, _vh_0, _header_0, $$ui_layout_split_v({$: "RectBox", "x": _rx_0, "y": _ry_0, "w": _rw_0, "h": _rh_0}, _main_h_0, _gap_v_0));
}

function $ui_layout_compute_phone_layout(_vw_0, _vh_0) {
  const _hdr_h_0 = $$util_u32_clamp((12 === 0 ? 0 : (_vh_0 / 12) >>> 0), 56, 72);
  const _ftr_h_0 = $$util_u32_clamp((11 === 0 ? 0 : (_vh_0 / 11) >>> 0), 56, 76);
  return $ui_layout_build_phone_s1(_vw_0, _vh_0, _ftr_h_0, 8, $$ui_layout_split_v({$: "RectBox", "x": 0, "y": 0, "w": _vw_0, "h": _vh_0}, _hdr_h_0, 8));
}

function $ui_layout_layout_all_valid(_ls_0) {
  const _vw_0 = _ls_0["vp_w"];
  const _vh_0 = _ls_0["vp_h"];
  const _hdr_0 = _ls_0["header"];
  const _main_0 = _ls_0["main"];
  const _ftr_0 = _ls_0["footer"];
  const _left_0 = _ls_0["left"];
  const _right_0 = _ls_0["right"];
  const _canvas_px_0 = _ls_0["canvas_px"];
  const _btn_h_0 = _ls_0["btn_h"];
  const _vp_0 = {$: "RectBox", "x": 0, "y": 0, "w": _vw_0, "h": _vh_0};
  const _c1_0 = $$ui_layout_rect_inside(_vp_0, _hdr_0);
  const _c2_0 = $$ui_layout_rect_inside(_vp_0, _main_0);
  const _c3_0 = $$ui_layout_rect_inside(_vp_0, _ftr_0);
  const _c4_0 = $$ui_layout_rect_disjoint(_hdr_0, _main_0);
  const _c5_0 = $$ui_layout_rect_disjoint(_hdr_0, _ftr_0);
  const _c6_0 = $$ui_layout_rect_disjoint(_main_0, _ftr_0);
  const _c7_0 = $$ui_layout_rect_inside(_main_0, _left_0);
  const _c8_0 = $$ui_layout_rect_inside(_main_0, _right_0);
  const _c9_0 = $$ui_layout_rect_disjoint(_left_0, _right_0);
  const _c10_0 = (_canvas_px_0 <= _vw_0);
  const _c11_0 = (_btn_h_0 >= 48);
  return $ui_layout_bool_and_lazy(_c1_0, run_clo($ui_layout_layout_all_valid_c0(_c6_0,_c10_0,_c2_0,_c8_0,_c4_0,_c7_0,_c11_0,_c3_0,_c9_0,_c5_0)));
}

function $ui_layout_layout_all_valid_c0(_c6_0,_c10_0,_c2_0,_c8_0,_c4_0,_c7_0,_c11_0,_c3_0,_c9_0,_c5_0) {
  return (_x_0) => {
    return $ui_layout_bool_and_lazy(_c2_0, run_clo($ui_layout_layout_all_valid_c1(_c6_0,_c10_0,_c8_0,_c4_0,_c7_0,_c11_0,_c3_0,_c9_0,_c5_0)));
  }
}
function $ui_layout_layout_all_valid_c1(_c6_0,_c10_0,_c8_0,_c4_0,_c7_0,_c11_0,_c3_0,_c9_0,_c5_0) {
  return (_x_1) => {
    return $ui_layout_bool_and_lazy(_c3_0, run_clo($ui_layout_layout_all_valid_c2(_c6_0,_c10_0,_c8_0,_c4_0,_c7_0,_c11_0,_c9_0,_c5_0)));
  }
}
function $ui_layout_layout_all_valid_c2(_c6_0,_c10_0,_c8_0,_c4_0,_c7_0,_c11_0,_c9_0,_c5_0) {
  return (_x_2) => {
    return $ui_layout_bool_and_lazy(_c4_0, run_clo($ui_layout_layout_all_valid_c3(_c6_0,_c10_0,_c8_0,_c7_0,_c11_0,_c9_0,_c5_0)));
  }
}
function $ui_layout_layout_all_valid_c3(_c6_0,_c10_0,_c8_0,_c7_0,_c11_0,_c9_0,_c5_0) {
  return (_x_3) => {
    return $ui_layout_bool_and_lazy(_c5_0, run_clo($ui_layout_layout_all_valid_c4(_c6_0,_c10_0,_c8_0,_c7_0,_c11_0,_c9_0)));
  }
}
function $ui_layout_layout_all_valid_c4(_c6_0,_c10_0,_c8_0,_c7_0,_c11_0,_c9_0) {
  return (_x_4) => {
    return $ui_layout_bool_and_lazy(_c6_0, run_clo($ui_layout_layout_all_valid_c5(_c10_0,_c8_0,_c7_0,_c11_0,_c9_0)));
  }
}
function $ui_layout_layout_all_valid_c5(_c10_0,_c8_0,_c7_0,_c11_0,_c9_0) {
  return (_x_5) => {
    return $ui_layout_bool_and_lazy(_c7_0, run_clo($ui_layout_layout_all_valid_c6(_c10_0,_c8_0,_c11_0,_c9_0)));
  }
}
function $ui_layout_layout_all_valid_c6(_c10_0,_c8_0,_c11_0,_c9_0) {
  return (_x_6) => {
    return $ui_layout_bool_and_lazy(_c8_0, run_clo($ui_layout_layout_all_valid_c7(_c10_0,_c11_0,_c9_0)));
  }
}
function $ui_layout_layout_all_valid_c7(_c10_0,_c11_0,_c9_0) {
  return (_x_7) => {
    return $ui_layout_bool_and_lazy(_c9_0, run_clo($ui_layout_layout_all_valid_c8(_c10_0,_c11_0)));
  }
}
function $ui_layout_layout_all_valid_c8(_c10_0,_c11_0) {
  return (_x_8) => {
    return $ui_layout_bool_and_lazy(_c10_0, run_clo($ui_layout_layout_all_valid_c9(_c11_0)));
  }
}
function $ui_layout_layout_all_valid_c9(_c11_0) {
  return (_x_9) => {
    return _c11_0;
  }
}
function $ui_layout_rect_h(_r_0) {
  const _h_0 = _r_0["h"];
  return _h_0;
}

function $ui_layout_rect_w(_r_0) {
  const _w_0 = _r_0["w"];
  return _w_0;
}

function $ui_layout_px_str(_n_0) {
  const _x_0 = $$U32_show(_n_0);
  return (_x_0 + "px");
}

function $ui_layout_tv_stage_w(_vw_0) {
  const _pad_0 = $$util_u32_clamp((40 === 0 ? 0 : (_vw_0 / 40) >>> 0), 16, 48);
  return $util_u32_sub_sat(_vw_0, (Math.imul(_pad_0, 2) >>> 0));
}

function $ui_layout_tv_title_px(_vh_0) {
  return $util_u32_clamp((20 === 0 ? 0 : (_vh_0 / 20) >>> 0), 32, 68);
}

function $ui_layout_tv_prompt_px(_vh_0) {
  return $util_u32_clamp((24 === 0 ? 0 : (_vh_0 / 24) >>> 0), 26, 56);
}

function $ui_layout_tv_answer_px(_vh_0) {
  return $util_u32_clamp((21 === 0 ? 0 : (_vh_0 / 21) >>> 0), 28, 58);
}

function $ui_layout_tv_body_px(_vh_0) {
  return $util_u32_clamp((36 === 0 ? 0 : (_vh_0 / 36) >>> 0), 18, 36);
}

function $ui_layout_tv_meta_px(_vh_0) {
  return $util_u32_clamp((48 === 0 ? 0 : (_vh_0 / 48) >>> 0), 14, 26);
}

function $ui_layout_layout_main_h(_ls_0) {
  const _main_0 = _ls_0["main"];
  return $ui_layout_rect_h(_main_0);
}

function $ui_layout_layout_spec_css_vars(_ls_0) {
  const _vw_0 = _ls_0["vp_w"];
  const _vh_0 = _ls_0["vp_h"];
  const _hdr_0 = _ls_0["header"];
  const _main_0 = _ls_0["main"];
  const _ftr_0 = _ls_0["footer"];
  const _left_0 = _ls_0["left"];
  const _right_0 = _ls_0["right"];
  const _canvas_px_0 = _ls_0["canvas_px"];
  const _btn_h_0 = _ls_0["btn_h"];
  const _card_cols_0 = _ls_0["card_cols"];
  const _sh_0 = $$ui_layout_rect_h(_main_0);
  return $json_obj({$: "Con", "head": $$json_field_str("--bend-hdr-h", $$ui_layout_px_str($$ui_layout_rect_h(_hdr_0))), "tail": {$: "Con", "head": $$json_field_str("--bend-main-h", $$ui_layout_px_str(_sh_0)), "tail": {$: "Con", "head": $$json_field_str("--bend-ftr-h", $$ui_layout_px_str($$ui_layout_rect_h(_ftr_0))), "tail": {$: "Con", "head": $$json_field_str("--bend-left-w", $$ui_layout_px_str($$ui_layout_rect_w(_left_0))), "tail": {$: "Con", "head": $$json_field_str("--bend-right-w", $$ui_layout_px_str($$ui_layout_rect_w(_right_0))), "tail": {$: "Con", "head": $$json_field_str("--bend-canvas-px", $$ui_layout_px_str(_canvas_px_0)), "tail": {$: "Con", "head": $$json_field_str("--bend-btn-h", $$ui_layout_px_str(_btn_h_0)), "tail": {$: "Con", "head": $$json_field_str("--bend-card-cols", $$U32_show(_card_cols_0)), "tail": {$: "Con", "head": $$json_field_str("--bend-stage-w", $$ui_layout_px_str($$ui_layout_tv_stage_w(_vw_0))), "tail": {$: "Con", "head": $$json_field_str("--bend-stage-h", $$ui_layout_px_str(_sh_0)), "tail": {$: "Con", "head": $$json_field_str("--bend-tv-title-px", $$ui_layout_px_str($$ui_layout_tv_title_px(_vh_0))), "tail": {$: "Con", "head": $$json_field_str("--bend-tv-prompt-px", $$ui_layout_px_str($$ui_layout_tv_prompt_px(_vh_0))), "tail": {$: "Con", "head": $$json_field_str("--bend-tv-answer-px", $$ui_layout_px_str($$ui_layout_tv_answer_px(_vh_0))), "tail": {$: "Con", "head": $$json_field_str("--bend-tv-body-px", $$ui_layout_px_str($$ui_layout_tv_body_px(_vh_0))), "tail": {$: "Con", "head": $$json_field_str("--bend-tv-meta-px", $$ui_layout_px_str($$ui_layout_tv_meta_px(_vh_0))), "tail": {$: "Nil"}}}}}}}}}}}}}}}});
}

function $ui_layout_pick_layout(_is_tv_0, _vw_0, _vh_0) {
  if (_is_tv_0) {
    return $ui_layout_compute_tv_layout(_vw_0, _vh_0);
  } else {
    return $ui_layout_compute_phone_layout(_vw_0, _vh_0);
  }
}

function $ui_layout_layout_css_vars(_is_tv_0, _vw_0, _vh_0) {
  return $ui_layout_layout_spec_css_vars($$ui_layout_pick_layout(_is_tv_0, _vw_0, _vh_0));
}

function $ui_layout_grid_cols_for_count(_n_0) {
  return $util_pick_u32((_n_0 <= 1), 1, $$util_pick_u32((_n_0 === 2), 2, $$util_pick_u32((_n_0 === 3), 3, $$util_pick_u32((_n_0 === 4), 4, $$util_pick_u32((_n_0 <= 6), 3, 4)))));
}

function $ui_layout_grid_cols_for_vp(_vw_0, _n_0) {
  const _narrow4_0 = $$Bool_and((_vw_0 < 1000), (_n_0 === 4));
  return $util_pick_u32(_narrow4_0, 2, $$ui_layout_grid_cols_for_count(_n_0));
}

function $ui_layout_compute_tv_grid(_vw_0, _vh_0, _item_count_0) {
  const _n_0 = $$util_u32_clamp(_item_count_0, 1, 12);
  const _sw_0 = $$ui_layout_tv_stage_w(_vw_0);
  const _sh_0 = $$ui_layout_layout_main_h($$ui_layout_compute_tv_layout(_vw_0, _vh_0));
  const _avail_h_0 = $$util_u32_sub_sat(_sh_0, $$util_u32_clamp((5 === 0 ? 0 : (_vh_0 / 5) >>> 0), 110, 210));
  const _gap_0 = $$util_u32_clamp((80 === 0 ? 0 : (_vw_0 / 80) >>> 0), 12, 24);
  const _cols_0 = $$ui_layout_grid_cols_for_vp(_vw_0, _n_0);
  const _x_0 = $$util_u32_sub_sat(_cols_0, 1);
  const _x_1 = ((_n_0 + _x_0) >>> 0);
  const _rows_0 = (_cols_0 === 0 ? 0 : (_x_1 / _cols_0) >>> 0);
  const _x_2 = $$util_u32_sub_sat(_cols_0, 1);
  const _total_gx_0 = (Math.imul(_x_2, _gap_0) >>> 0);
  const _x_3 = $$util_u32_sub_sat(_rows_0, 1);
  const _total_gy_0 = (Math.imul(_x_3, _gap_0) >>> 0);
  const _x_4 = $$util_u32_sub_sat(_sw_0, _total_gx_0);
  const _cell_w_0 = (_cols_0 === 0 ? 0 : (_x_4 / _cols_0) >>> 0);
  const _x_5 = $$util_u32_sub_sat(_avail_h_0, _total_gy_0);
  const _cell_h_0 = (_rows_0 === 0 ? 0 : (_x_5 / _rows_0) >>> 0);
  const _font_px_0 = $$util_u32_clamp((7 === 0 ? 0 : (_cell_h_0 / 7) >>> 0), 18, 38);
  return {$: "GSpec", "cols": _cols_0, "rows": _rows_0, "cell_w": _cell_w_0, "cell_h": _cell_h_0, "gap": _gap_0, "font_px": _font_px_0};
}

function $ui_layout_grid_spec_valid(_sw_0, _sh_0, _n_0, _gs_0) {
  const _cols_0 = _gs_0["cols"];
  const _rows_0 = _gs_0["rows"];
  const _cell_w_0 = _gs_0["cell_w"];
  const _cell_h_0 = _gs_0["cell_h"];
  const _gap_0 = _gs_0["gap"];
  const _font_px_0 = _gs_0["font_px"];
  const _x_0 = $$util_u32_sub_sat(_cols_0, 1);
  const _gx_0 = (Math.imul(_x_0, _gap_0) >>> 0);
  const _x_1 = $$util_u32_sub_sat(_rows_0, 1);
  const _gy_0 = (Math.imul(_x_1, _gap_0) >>> 0);
  const _c_fit_x_0 = $$ui_layout_u32_add_le((Math.imul(_cols_0, _cell_w_0) >>> 0), _gx_0, _sw_0);
  const _c_fit_y_0 = $$ui_layout_u32_add_le((Math.imul(_rows_0, _cell_h_0) >>> 0), _gy_0, _sh_0);
  const _x_2 = (Math.imul(_cols_0, _rows_0) >>> 0);
  const _c_cap_0 = (_x_2 >= _n_0);
  const _c_w_pos_0 = (_cell_w_0 > 0);
  const _c_h_pos_0 = (_cell_h_0 > 0);
  const _c_font_0 = (_font_px_0 >= 18);
  const _c0_0 = {$: "RectBox", "x": 0, "y": 0, "w": _cell_w_0, "h": _cell_h_0};
  const _c_right_0 = {$: "RectBox", "x": ((_cell_w_0 + _gap_0) >>> 0), "y": 0, "w": _cell_w_0, "h": _cell_h_0};
  const _c_down_0 = {$: "RectBox", "x": 0, "y": ((_cell_h_0 + _gap_0) >>> 0), "w": _cell_w_0, "h": _cell_h_0};
  const _c_diag_0 = {$: "RectBox", "x": ((_cell_w_0 + _gap_0) >>> 0), "y": ((_cell_h_0 + _gap_0) >>> 0), "w": _cell_w_0, "h": _cell_h_0};
  const _c_dx_0 = $$util_bool_or_lazy((_cols_0 < 2), run_clo($ui_layout_grid_spec_valid_c0(_c0_0,_c_right_0)));
  const _c_dy_0 = $$util_bool_or_lazy((_rows_0 < 2), run_clo($ui_layout_grid_spec_valid_c1(_c0_0,_c_down_0)));
  const _c_dd_0 = $$util_bool_or_lazy((_cols_0 < 2), run_clo($ui_layout_grid_spec_valid_c2(_c0_0,_c_diag_0,_rows_0)));
  return $ui_layout_bool_and_lazy(_c_fit_x_0, run_clo($ui_layout_grid_spec_valid_c4(_c_dx_0,_c_cap_0,_c_dd_0,_c_h_pos_0,_c_dy_0,_c_w_pos_0,_c_fit_y_0,_c_font_0)));
}

function $ui_layout_grid_spec_valid_c0(_c0_0,_c_right_0) {
  return (_x_3) => {
    return $ui_layout_rect_disjoint(_c0_0, _c_right_0);
  }
}
function $ui_layout_grid_spec_valid_c1(_c0_0,_c_down_0) {
  return (_x_4) => {
    return $ui_layout_rect_disjoint(_c0_0, _c_down_0);
  }
}
function $ui_layout_grid_spec_valid_c2(_c0_0,_c_diag_0,_rows_0) {
  return (_x_5) => {
    return $util_bool_or_lazy((_rows_0 < 2), run_clo($ui_layout_grid_spec_valid_c3(_c0_0,_c_diag_0)));
  }
}
function $ui_layout_grid_spec_valid_c3(_c0_0,_c_diag_0) {
  return (_x_6) => {
    return $ui_layout_rect_disjoint(_c0_0, _c_diag_0);
  }
}
function $ui_layout_grid_spec_valid_c4(_c_dx_0,_c_cap_0,_c_dd_0,_c_h_pos_0,_c_dy_0,_c_w_pos_0,_c_fit_y_0,_c_font_0) {
  return (_x_7) => {
    return $ui_layout_bool_and_lazy(_c_fit_y_0, run_clo($ui_layout_grid_spec_valid_c5(_c_dx_0,_c_cap_0,_c_dd_0,_c_h_pos_0,_c_dy_0,_c_w_pos_0,_c_font_0)));
  }
}
function $ui_layout_grid_spec_valid_c5(_c_dx_0,_c_cap_0,_c_dd_0,_c_h_pos_0,_c_dy_0,_c_w_pos_0,_c_font_0) {
  return (_x_8) => {
    return $ui_layout_bool_and_lazy(_c_cap_0, run_clo($ui_layout_grid_spec_valid_c6(_c_dx_0,_c_dd_0,_c_h_pos_0,_c_dy_0,_c_w_pos_0,_c_font_0)));
  }
}
function $ui_layout_grid_spec_valid_c6(_c_dx_0,_c_dd_0,_c_h_pos_0,_c_dy_0,_c_w_pos_0,_c_font_0) {
  return (_x_9) => {
    return $ui_layout_bool_and_lazy(_c_w_pos_0, run_clo($ui_layout_grid_spec_valid_c7(_c_dx_0,_c_dd_0,_c_h_pos_0,_c_dy_0,_c_font_0)));
  }
}
function $ui_layout_grid_spec_valid_c7(_c_dx_0,_c_dd_0,_c_h_pos_0,_c_dy_0,_c_font_0) {
  return (_x_10) => {
    return $ui_layout_bool_and_lazy(_c_h_pos_0, run_clo($ui_layout_grid_spec_valid_c8(_c_dx_0,_c_dd_0,_c_dy_0,_c_font_0)));
  }
}
function $ui_layout_grid_spec_valid_c8(_c_dx_0,_c_dd_0,_c_dy_0,_c_font_0) {
  return (_x_11) => {
    return $ui_layout_bool_and_lazy(_c_font_0, run_clo($ui_layout_grid_spec_valid_c9(_c_dx_0,_c_dd_0,_c_dy_0)));
  }
}
function $ui_layout_grid_spec_valid_c9(_c_dx_0,_c_dd_0,_c_dy_0) {
  return (_x_12) => {
    return $ui_layout_bool_and_lazy(_c_dx_0, run_clo($ui_layout_grid_spec_valid_c10(_c_dd_0,_c_dy_0)));
  }
}
function $ui_layout_grid_spec_valid_c10(_c_dd_0,_c_dy_0) {
  return (_x_13) => {
    return $ui_layout_bool_and_lazy(_c_dy_0, run_clo($ui_layout_grid_spec_valid_c11(_c_dd_0)));
  }
}
function $ui_layout_grid_spec_valid_c11(_c_dd_0) {
  return (_x_14) => {
    return _c_dd_0;
  }
}
function $ui_layout_tv_grid_valid(_vw_0, _vh_0, _item_count_0) {
  const _n_0 = $$util_u32_clamp(_item_count_0, 1, 12);
  const _sw_0 = $$ui_layout_tv_stage_w(_vw_0);
  const _sh_0 = $$ui_layout_layout_main_h($$ui_layout_compute_tv_layout(_vw_0, _vh_0));
  return $ui_layout_grid_spec_valid(_sw_0, _sh_0, _n_0, $$ui_layout_compute_tv_grid(_vw_0, _vh_0, _n_0));
}

function $ui_layout_tv_stage_fills_viewport(_vw_0, _vh_0) {
  const _main_h_0 = $$ui_layout_layout_main_h($$ui_layout_compute_tv_layout(_vw_0, _vh_0));
  const _x_0 = (Math.imul(_main_h_0, 100) >>> 0);
  const _x_1 = (Math.imul(_vh_0, 78) >>> 0);
  return (_x_0 >= _x_1);
}

function $ui_layout_tv_adaptive_text_ok(_vw_0, _vh_0) {
  const _t_0 = $$ui_layout_tv_title_px(_vh_0);
  const _p_0 = $$ui_layout_tv_prompt_px(_vh_0);
  const _a_0 = $$ui_layout_tv_answer_px(_vh_0);
  const _b_0 = $$ui_layout_tv_body_px(_vh_0);
  const _m_0 = $$ui_layout_tv_meta_px(_vh_0);
  const _t1080_0 = $$ui_layout_tv_title_px(1080);
  const _p1080_0 = $$ui_layout_tv_prompt_px(1080);
  const _b1080_0 = $$ui_layout_tv_body_px(1080);
  const _m1080_0 = $$ui_layout_tv_meta_px(1080);
  const _ok_order_0 = $$ui_layout_bool_and_lazy((_t_0 >= _p_0), run_clo($ui_layout_tv_adaptive_text_ok_c0(_a_0,_m_0,_b_0,_p_0)));
  const _ok_min_0 = $$ui_layout_bool_and_lazy((_b_0 >= 18), run_clo($ui_layout_tv_adaptive_text_ok_c3(_vw_0,_p_0)));
  const _x_5 = $$ui_layout_tv_title_px(720);
  const _ok_mono_0 = $$ui_layout_bool_and_lazy((_x_5 <= _t1080_0), run_clo($ui_layout_tv_adaptive_text_ok_c5(_p1080_0,_m1080_0,_b1080_0)));
  return $ui_layout_bool_and_lazy(_ok_order_0, run_clo($ui_layout_tv_adaptive_text_ok_c9(_ok_min_0,_ok_mono_0)));
}

function $ui_layout_tv_adaptive_text_ok_c0(_a_0,_m_0,_b_0,_p_0) {
  return (_x_0) => {
    return $ui_layout_bool_and_lazy((_a_0 >= _p_0), run_clo($ui_layout_tv_adaptive_text_ok_c1(_m_0,_b_0,_p_0)));
  }
}
function $ui_layout_tv_adaptive_text_ok_c1(_m_0,_b_0,_p_0) {
  return (_x_1) => {
    return $ui_layout_bool_and_lazy((_p_0 >= _b_0), run_clo($ui_layout_tv_adaptive_text_ok_c2(_m_0,_b_0)));
  }
}
function $ui_layout_tv_adaptive_text_ok_c2(_m_0,_b_0) {
  return (_x_2) => {
    return (_b_0 >= _m_0);
  }
}
function $ui_layout_tv_adaptive_text_ok_c3(_vw_0,_p_0) {
  return (_x_3) => {
    return $ui_layout_bool_and_lazy((_p_0 >= 26), run_clo($ui_layout_tv_adaptive_text_ok_c4(_vw_0)));
  }
}
function $ui_layout_tv_adaptive_text_ok_c4(_vw_0) {
  return (_x_4) => {
    return (_vw_0 > 0);
  }
}
function $ui_layout_tv_adaptive_text_ok_c5(_p1080_0,_m1080_0,_b1080_0) {
  return (_x_6) => {
    const _x_7 = $$ui_layout_tv_prompt_px(720);
    return $ui_layout_bool_and_lazy((_x_7 <= _p1080_0), run_clo($ui_layout_tv_adaptive_text_ok_c6(_m1080_0,_b1080_0)));
  }
}
function $ui_layout_tv_adaptive_text_ok_c6(_m1080_0,_b1080_0) {
  return (_x_8) => {
    const _x_9 = $$ui_layout_tv_body_px(720);
    return $ui_layout_bool_and_lazy((_x_9 <= _b1080_0), run_clo($ui_layout_tv_adaptive_text_ok_c7(_m1080_0,_b1080_0)));
  }
}
function $ui_layout_tv_adaptive_text_ok_c7(_m1080_0,_b1080_0) {
  return (_x_10) => {
    const _x_11 = $$ui_layout_tv_meta_px(720);
    return $ui_layout_bool_and_lazy((_x_11 <= _m1080_0), run_clo($ui_layout_tv_adaptive_text_ok_c8(_b1080_0)));
  }
}
function $ui_layout_tv_adaptive_text_ok_c8(_b1080_0) {
  return (_x_12) => {
    return (_b1080_0 >= 24);
  }
}
function $ui_layout_tv_adaptive_text_ok_c9(_ok_min_0,_ok_mono_0) {
  return (_x_13) => {
    return $ui_layout_bool_and_lazy(_ok_min_0, run_clo($ui_layout_tv_adaptive_text_ok_c10(_ok_mono_0)));
  }
}
function $ui_layout_tv_adaptive_text_ok_c10(_ok_mono_0) {
  return (_x_14) => {
    return _ok_mono_0;
  }
}
function $ui_layout_tv_grid_layout_json(_gs_0) {
  const _cols_0 = _gs_0["cols"];
  const _rows_0 = _gs_0["rows"];
  const _cell_w_0 = _gs_0["cell_w"];
  const _cell_h_0 = _gs_0["cell_h"];
  const _gap_0 = _gs_0["gap"];
  const _font_px_0 = _gs_0["font_px"];
  return $json_obj({$: "Con", "head": $$json_field_u32("cols", _cols_0), "tail": {$: "Con", "head": $$json_field_u32("rows", _rows_0), "tail": {$: "Con", "head": $$json_field_u32("cell_w", _cell_w_0), "tail": {$: "Con", "head": $$json_field_u32("cell_h", _cell_h_0), "tail": {$: "Con", "head": $$json_field_u32("gap", _gap_0), "tail": {$: "Con", "head": $$json_field_u32("font_px", _font_px_0), "tail": {$: "Nil"}}}}}}});
}

function $ui_layout_tv_grid_layout(_vw_0, _vh_0, _item_count_0) {
  return $ui_layout_tv_grid_layout_json($$ui_layout_compute_tv_grid(_vw_0, _vh_0, _item_count_0));
}

function $ui_layout_box_is_pinned(_b_0) {
  const _p_0 = _b_0["pinned"];
  return _p_0;
}

function $ui_layout_box_x(_b_0) {
  const _x_0 = _b_0["x"];
  return _x_0;
}

function $ui_layout_box_y(_b_0) {
  const _y_0 = _b_0["y"];
  return _y_0;
}

function $ui_layout_box_id(_b_0) {
  const _id_0 = _b_0["id"];
  return _id_0;
}

function $ui_layout_box_inside_vp(_b_0, _vw_0, _vh_0) {
  const _x_0 = _b_0["x"];
  const _y_0 = _b_0["y"];
  const _w_0 = _b_0["w"];
  const _h_0 = _b_0["h"];
  return $ui_layout_rect_inside_go(0, 0, _vw_0, _vh_0, _x_0, _y_0, _w_0, _h_0);
}

function $ui_layout_clamp_box_to_vp(_b_0, _vw_0, _vh_0) {
  const _id_0 = _b_0["id"];
  const _x_0 = _b_0["x"];
  const _y_0 = _b_0["y"];
  const _w_0 = _b_0["w"];
  const _h_0 = _b_0["h"];
  const _p_0 = _b_0["pinned"];
  const _max_x_0 = $$util_u32_sub_sat(_vw_0, _w_0);
  const _max_y_0 = $$util_u32_sub_sat(_vh_0, _h_0);
  const _nx_0 = $$util_u32_min(_x_0, _max_x_0);
  const _ny_0 = $$util_u32_min(_y_0, _max_y_0);
  return {$: "BoxRec", "id": _id_0, "x": _nx_0, "y": _ny_0, "w": _w_0, "h": _h_0, "pinned": _p_0};
}

function $ui_layout_boxes_disjoint_gap(_a_0, _b_0, _gap_0) {
  const _ax_0 = _a_0["x"];
  const _ay_0 = _a_0["y"];
  const _aw_0 = _a_0["w"];
  const _ah_0 = _a_0["h"];
  const _bx_0 = _b_0["x"];
  const _by_0 = _b_0["y"];
  const _bw_0 = _b_0["w"];
  const _bh_0 = _b_0["h"];
  const _a_empty_0 = $$util_bool_or_lazy((_aw_0 === 0), run_clo($ui_layout_boxes_disjoint_gap_c0(_ah_0)));
  const _b_empty_0 = $$util_bool_or_lazy((_bw_0 === 0), run_clo($ui_layout_boxes_disjoint_gap_c1(_bh_0)));
  const _any_empty_0 = $$util_bool_or_lazy(_a_empty_0, run_clo($ui_layout_boxes_disjoint_gap_c2(_b_empty_0)));
  const _sep_left_0 = $$ui_layout_bool_and_lazy($$ui_layout_u32_add_le(_ax_0, _aw_0, _bx_0), run_clo($ui_layout_boxes_disjoint_gap_c3(_gap_0,_bx_0,_aw_0,_ax_0)));
  const _sep_right_0 = $$ui_layout_bool_and_lazy($$ui_layout_u32_add_le(_bx_0, _bw_0, _ax_0), run_clo($ui_layout_boxes_disjoint_gap_c4(_gap_0,_bx_0,_bw_0,_ax_0)));
  const _sep_above_0 = $$ui_layout_bool_and_lazy($$ui_layout_u32_add_le(_ay_0, _ah_0, _by_0), run_clo($ui_layout_boxes_disjoint_gap_c5(_ay_0,_by_0,_gap_0,_ah_0)));
  const _sep_below_0 = $$ui_layout_bool_and_lazy($$ui_layout_u32_add_le(_by_0, _bh_0, _ay_0), run_clo($ui_layout_boxes_disjoint_gap_c6(_bh_0,_ay_0,_by_0,_gap_0)));
  return $util_bool_or_lazy(_any_empty_0, run_clo($ui_layout_boxes_disjoint_gap_c7(_sep_above_0,_sep_left_0,_sep_below_0,_sep_right_0)));
}

function $ui_layout_boxes_disjoint_gap_c0(_ah_0) {
  return (_x_0) => {
    return (_ah_0 === 0);
  }
}
function $ui_layout_boxes_disjoint_gap_c1(_bh_0) {
  return (_x_1) => {
    return (_bh_0 === 0);
  }
}
function $ui_layout_boxes_disjoint_gap_c2(_b_empty_0) {
  return (_x_2) => {
    return _b_empty_0;
  }
}
function $ui_layout_boxes_disjoint_gap_c3(_gap_0,_bx_0,_aw_0,_ax_0) {
  return (_x_3) => {
    return $ui_layout_u32_add_le(((_ax_0 + _aw_0) >>> 0), _gap_0, _bx_0);
  }
}
function $ui_layout_boxes_disjoint_gap_c4(_gap_0,_bx_0,_bw_0,_ax_0) {
  return (_x_4) => {
    return $ui_layout_u32_add_le(((_bx_0 + _bw_0) >>> 0), _gap_0, _ax_0);
  }
}
function $ui_layout_boxes_disjoint_gap_c5(_ay_0,_by_0,_gap_0,_ah_0) {
  return (_x_5) => {
    return $ui_layout_u32_add_le(((_ay_0 + _ah_0) >>> 0), _gap_0, _by_0);
  }
}
function $ui_layout_boxes_disjoint_gap_c6(_bh_0,_ay_0,_by_0,_gap_0) {
  return (_x_6) => {
    return $ui_layout_u32_add_le(((_by_0 + _bh_0) >>> 0), _gap_0, _ay_0);
  }
}
function $ui_layout_boxes_disjoint_gap_c7(_sep_above_0,_sep_left_0,_sep_below_0,_sep_right_0) {
  return (_x_7) => {
    return $util_bool_or_lazy(_sep_left_0, run_clo($ui_layout_boxes_disjoint_gap_c8(_sep_above_0,_sep_below_0,_sep_right_0)));
  }
}
function $ui_layout_boxes_disjoint_gap_c8(_sep_above_0,_sep_below_0,_sep_right_0) {
  return (_x_8) => {
    return $util_bool_or_lazy(_sep_right_0, run_clo($ui_layout_boxes_disjoint_gap_c9(_sep_above_0,_sep_below_0)));
  }
}
function $ui_layout_boxes_disjoint_gap_c9(_sep_above_0,_sep_below_0) {
  return (_x_9) => {
    return $util_bool_or_lazy(_sep_above_0, run_clo($ui_layout_boxes_disjoint_gap_c10(_sep_below_0)));
  }
}
function $ui_layout_boxes_disjoint_gap_c10(_sep_below_0) {
  return (_x_10) => {
    return _sep_below_0;
  }
}
function $ui_layout_pick_sep_h_coord(_ax_0, _aw_0, _bx_0, _bw_0, _vw_0, _gap_0) {
  const _can_right_0 = $$ui_layout_bool_and_lazy($$ui_layout_u32_add_le(_ax_0, _aw_0, _vw_0), run_clo($ui_layout_pick_sep_h_coord_c0(_bw_0,_aw_0,_gap_0,_ax_0,_vw_0)));
  const _x_3 = ((_ax_0 + _aw_0) >>> 0);
  const _rx_0 = ((_x_3 + _gap_0) >>> 0);
  const _need_l_0 = ((_bw_0 + _gap_0) >>> 0);
  const _can_left_0 = $$ui_layout_bool_and_lazy($$ui_layout_u32_add_le(_bw_0, _gap_0, _ax_0), run_clo($ui_layout_pick_sep_h_coord_c2(_need_l_0,_ax_0)));
  const _lx_0 = $$util_u32_sub_sat(_ax_0, _need_l_0);
  const _x_5 = (Math.imul(_ax_0, 2) >>> 0);
  const _ac2_0 = ((_x_5 + _aw_0) >>> 0);
  const _x_6 = (Math.imul(_bx_0, 2) >>> 0);
  const _bc2_0 = ((_x_6 + _bw_0) >>> 0);
  const _prefer_left_0 = (_bc2_0 < _ac2_0);
  return $util_if_lazy($$ui_layout_bool_and_lazy(_can_left_0, run_clo($ui_layout_pick_sep_h_coord_c3(_can_right_0))), run_clo($ui_layout_pick_sep_h_coord_c4(_rx_0,_prefer_left_0,_lx_0)), run_clo($ui_layout_pick_sep_h_coord_c5(_rx_0,_bw_0,_can_left_0,_vw_0,_lx_0,_bx_0,_can_right_0)));
}

function $ui_layout_pick_sep_h_coord_c0(_bw_0,_aw_0,_gap_0,_ax_0,_vw_0) {
  return (_x_0) => {
    return $ui_layout_bool_and_lazy($$ui_layout_u32_add_le(((_ax_0 + _aw_0) >>> 0), _gap_0, _vw_0), run_clo($ui_layout_pick_sep_h_coord_c1(_bw_0,_aw_0,_gap_0,_ax_0,_vw_0)));
  }
}
function $ui_layout_pick_sep_h_coord_c1(_bw_0,_aw_0,_gap_0,_ax_0,_vw_0) {
  return (_x_1) => {
    const _x_2 = ((_ax_0 + _aw_0) >>> 0);
    return $ui_layout_u32_add_le(((_x_2 + _gap_0) >>> 0), _bw_0, _vw_0);
  }
}
function $ui_layout_pick_sep_h_coord_c2(_need_l_0,_ax_0) {
  return (_x_4) => {
    return (_ax_0 >= _need_l_0);
  }
}
function $ui_layout_pick_sep_h_coord_c3(_can_right_0) {
  return (_x_7) => {
    return _can_right_0;
  }
}
function $ui_layout_pick_sep_h_coord_c4(_rx_0,_prefer_left_0,_lx_0) {
  return (_x_8) => {
    return $util_pick_u32(_prefer_left_0, _lx_0, _rx_0);
  }
}
function $ui_layout_pick_sep_h_coord_c5(_rx_0,_bw_0,_can_left_0,_vw_0,_lx_0,_bx_0,_can_right_0) {
  return (_x_9) => {
    return $util_if_lazy(_can_right_0, run_clo($ui_layout_pick_sep_h_coord_c6(_rx_0)), run_clo($ui_layout_pick_sep_h_coord_c7(_bw_0,_can_left_0,_vw_0,_lx_0,_bx_0)));
  }
}
function $ui_layout_pick_sep_h_coord_c6(_rx_0) {
  return (_x_10) => {
    return _rx_0;
  }
}
function $ui_layout_pick_sep_h_coord_c7(_bw_0,_can_left_0,_vw_0,_lx_0,_bx_0) {
  return (_x_11) => {
    return $util_if_lazy(_can_left_0, run_clo($ui_layout_pick_sep_h_coord_c8(_lx_0)), run_clo($ui_layout_pick_sep_h_coord_c9(_bw_0,_vw_0,_bx_0)));
  }
}
function $ui_layout_pick_sep_h_coord_c8(_lx_0) {
  return (_x_12) => {
    return _lx_0;
  }
}
function $ui_layout_pick_sep_h_coord_c9(_bw_0,_vw_0,_bx_0) {
  return (_x_13) => {
    return $util_u32_min(_bx_0, $$util_u32_sub_sat(_vw_0, _bw_0));
  }
}
function $ui_layout_separate_pair_h(_a_0, _b_0, _vw_0, _vh_0, _gap_0) {
  const _aid_0 = _a_0["id"];
  const _ax_0 = _a_0["x"];
  const _ay_0 = _a_0["y"];
  const _aw_0 = _a_0["w"];
  const _ah_0 = _a_0["h"];
  const _ap_0 = _a_0["pinned"];
  const _bid_0 = _b_0["id"];
  const _bx_0 = _b_0["x"];
  const _by_0 = _b_0["y"];
  const _bw_0 = _b_0["w"];
  const _bh_0 = _b_0["h"];
  const _bp_0 = _b_0["pinned"];
  const _skip_0 = $$util_bool_or_lazy(_bp_0, run_clo($ui_layout_separate_pair_h_c0(_bx_0,_aw_0,_bp_0,_ax_0,_bw_0,_ap_0,_aid_0,_by_0,_ah_0,_ay_0,_bh_0,_bid_0,_gap_0)));
  return $util_if_lazy(_skip_0, run_clo($ui_layout_separate_pair_h_c1(_bx_0,_bp_0,_bw_0,_by_0,_bh_0,_bid_0)), run_clo($ui_layout_separate_pair_h_c2(_bx_0,_aw_0,_bp_0,_ax_0,_bw_0,_vh_0,_by_0,_vw_0,_bh_0,_bid_0,_gap_0)));
}

function $ui_layout_separate_pair_h_c0(_bx_0,_aw_0,_bp_0,_ax_0,_bw_0,_ap_0,_aid_0,_by_0,_ah_0,_ay_0,_bh_0,_bid_0,_gap_0) {
  return (_x_0) => {
    return $ui_layout_boxes_disjoint_gap({$: "BoxRec", "id": _aid_0, "x": _ax_0, "y": _ay_0, "w": _aw_0, "h": _ah_0, "pinned": _ap_0}, {$: "BoxRec", "id": _bid_0, "x": _bx_0, "y": _by_0, "w": _bw_0, "h": _bh_0, "pinned": _bp_0}, _gap_0);
  }
}
function $ui_layout_separate_pair_h_c1(_bx_0,_bp_0,_bw_0,_by_0,_bh_0,_bid_0) {
  return (_x_1) => {
    return {$: "BoxRec", "id": _bid_0, "x": _bx_0, "y": _by_0, "w": _bw_0, "h": _bh_0, "pinned": _bp_0};
  }
}
function $ui_layout_separate_pair_h_c2(_bx_0,_aw_0,_bp_0,_ax_0,_bw_0,_vh_0,_by_0,_vw_0,_bh_0,_bid_0,_gap_0) {
  return (_x_2) => {
    const _nx_0 = $$ui_layout_pick_sep_h_coord(_ax_0, _aw_0, _bx_0, _bw_0, _vw_0, _gap_0);
    return $ui_layout_clamp_box_to_vp({$: "BoxRec", "id": _bid_0, "x": _nx_0, "y": _by_0, "w": _bw_0, "h": _bh_0, "pinned": _bp_0}, _vw_0, _vh_0);
  }
}
function $ui_layout_pick_sep_v_coord(_ay_0, _ah_0, _by_0, _bh_0, _vh_0, _gap_0) {
  const _can_down_0 = $$ui_layout_bool_and_lazy($$ui_layout_u32_add_le(_ay_0, _ah_0, _vh_0), run_clo($ui_layout_pick_sep_v_coord_c0(_bh_0,_gap_0,_ah_0,_vh_0,_ay_0)));
  const _x_3 = ((_ay_0 + _ah_0) >>> 0);
  const _dy_0 = ((_x_3 + _gap_0) >>> 0);
  const _need_u_0 = ((_bh_0 + _gap_0) >>> 0);
  const _can_up_0 = $$ui_layout_bool_and_lazy($$ui_layout_u32_add_le(_bh_0, _gap_0, _ay_0), run_clo($ui_layout_pick_sep_v_coord_c2(_ay_0,_need_u_0)));
  const _uy_0 = $$util_u32_sub_sat(_ay_0, _need_u_0);
  const _x_5 = (Math.imul(_ay_0, 2) >>> 0);
  const _ac2_0 = ((_x_5 + _ah_0) >>> 0);
  const _x_6 = (Math.imul(_by_0, 2) >>> 0);
  const _bc2_0 = ((_x_6 + _bh_0) >>> 0);
  const _prefer_up_0 = (_bc2_0 <= _ac2_0);
  return $util_if_lazy($$ui_layout_bool_and_lazy(_can_up_0, run_clo($ui_layout_pick_sep_v_coord_c3(_can_down_0))), run_clo($ui_layout_pick_sep_v_coord_c4(_dy_0,_prefer_up_0,_uy_0)), run_clo($ui_layout_pick_sep_v_coord_c5(_bh_0,_dy_0,_can_up_0,_vh_0,_can_down_0,_by_0,_uy_0)));
}

function $ui_layout_pick_sep_v_coord_c0(_bh_0,_gap_0,_ah_0,_vh_0,_ay_0) {
  return (_x_0) => {
    return $ui_layout_bool_and_lazy($$ui_layout_u32_add_le(((_ay_0 + _ah_0) >>> 0), _gap_0, _vh_0), run_clo($ui_layout_pick_sep_v_coord_c1(_bh_0,_gap_0,_ah_0,_vh_0,_ay_0)));
  }
}
function $ui_layout_pick_sep_v_coord_c1(_bh_0,_gap_0,_ah_0,_vh_0,_ay_0) {
  return (_x_1) => {
    const _x_2 = ((_ay_0 + _ah_0) >>> 0);
    return $ui_layout_u32_add_le(((_x_2 + _gap_0) >>> 0), _bh_0, _vh_0);
  }
}
function $ui_layout_pick_sep_v_coord_c2(_ay_0,_need_u_0) {
  return (_x_4) => {
    return (_ay_0 >= _need_u_0);
  }
}
function $ui_layout_pick_sep_v_coord_c3(_can_down_0) {
  return (_x_7) => {
    return _can_down_0;
  }
}
function $ui_layout_pick_sep_v_coord_c4(_dy_0,_prefer_up_0,_uy_0) {
  return (_x_8) => {
    return $util_pick_u32(_prefer_up_0, _uy_0, _dy_0);
  }
}
function $ui_layout_pick_sep_v_coord_c5(_bh_0,_dy_0,_can_up_0,_vh_0,_can_down_0,_by_0,_uy_0) {
  return (_x_9) => {
    return $util_if_lazy(_can_up_0, run_clo($ui_layout_pick_sep_v_coord_c6(_uy_0)), run_clo($ui_layout_pick_sep_v_coord_c7(_bh_0,_dy_0,_vh_0,_can_down_0,_by_0)));
  }
}
function $ui_layout_pick_sep_v_coord_c6(_uy_0) {
  return (_x_10) => {
    return _uy_0;
  }
}
function $ui_layout_pick_sep_v_coord_c7(_bh_0,_dy_0,_vh_0,_can_down_0,_by_0) {
  return (_x_11) => {
    return $util_if_lazy(_can_down_0, run_clo($ui_layout_pick_sep_v_coord_c8(_dy_0)), run_clo($ui_layout_pick_sep_v_coord_c9(_bh_0,_vh_0,_by_0)));
  }
}
function $ui_layout_pick_sep_v_coord_c8(_dy_0) {
  return (_x_12) => {
    return _dy_0;
  }
}
function $ui_layout_pick_sep_v_coord_c9(_bh_0,_vh_0,_by_0) {
  return (_x_13) => {
    return $util_u32_min(_by_0, $$util_u32_sub_sat(_vh_0, _bh_0));
  }
}
function $ui_layout_separate_pair_v(_a_0, _b_0, _vw_0, _vh_0, _gap_0) {
  const _aid_0 = _a_0["id"];
  const _ax_0 = _a_0["x"];
  const _ay_0 = _a_0["y"];
  const _aw_0 = _a_0["w"];
  const _ah_0 = _a_0["h"];
  const _ap_0 = _a_0["pinned"];
  const _bid_0 = _b_0["id"];
  const _bx_0 = _b_0["x"];
  const _by_0 = _b_0["y"];
  const _bw_0 = _b_0["w"];
  const _bh_0 = _b_0["h"];
  const _bp_0 = _b_0["pinned"];
  const _skip_0 = $$util_bool_or_lazy(_bp_0, run_clo($ui_layout_separate_pair_v_c0(_aw_0,_bp_0,_bx_0,_ap_0,_bw_0,_ax_0,_ah_0,_by_0,_aid_0,_bid_0,_gap_0,_bh_0,_ay_0)));
  return $util_if_lazy(_skip_0, run_clo($ui_layout_separate_pair_v_c1(_bp_0,_bx_0,_bw_0,_by_0,_bid_0,_bh_0)), run_clo($ui_layout_separate_pair_v_c2(_bp_0,_bx_0,_vh_0,_bw_0,_ah_0,_vw_0,_by_0,_bid_0,_gap_0,_bh_0,_ay_0)));
}

function $ui_layout_separate_pair_v_c0(_aw_0,_bp_0,_bx_0,_ap_0,_bw_0,_ax_0,_ah_0,_by_0,_aid_0,_bid_0,_gap_0,_bh_0,_ay_0) {
  return (_x_0) => {
    return $ui_layout_boxes_disjoint_gap({$: "BoxRec", "id": _aid_0, "x": _ax_0, "y": _ay_0, "w": _aw_0, "h": _ah_0, "pinned": _ap_0}, {$: "BoxRec", "id": _bid_0, "x": _bx_0, "y": _by_0, "w": _bw_0, "h": _bh_0, "pinned": _bp_0}, _gap_0);
  }
}
function $ui_layout_separate_pair_v_c1(_bp_0,_bx_0,_bw_0,_by_0,_bid_0,_bh_0) {
  return (_x_1) => {
    return {$: "BoxRec", "id": _bid_0, "x": _bx_0, "y": _by_0, "w": _bw_0, "h": _bh_0, "pinned": _bp_0};
  }
}
function $ui_layout_separate_pair_v_c2(_bp_0,_bx_0,_vh_0,_bw_0,_ah_0,_vw_0,_by_0,_bid_0,_gap_0,_bh_0,_ay_0) {
  return (_x_2) => {
    const _ny_0 = $$ui_layout_pick_sep_v_coord(_ay_0, _ah_0, _by_0, _bh_0, _vh_0, _gap_0);
    return $ui_layout_clamp_box_to_vp({$: "BoxRec", "id": _bid_0, "x": _bx_0, "y": _ny_0, "w": _bw_0, "h": _bh_0, "pinned": _bp_0}, _vw_0, _vh_0);
  }
}
function $ui_layout_pen_depth(_ap_0, _asize_0, _bp_0, _bsize_0, _gap_0) {
  const _x_0 = ((_ap_0 + _asize_0) >>> 0);
  const _p_right_0 = $$util_u32_sub_sat(((_x_0 + _gap_0) >>> 0), _bp_0);
  const _x_1 = ((_bp_0 + _bsize_0) >>> 0);
  const _p_left_0 = $$util_u32_sub_sat(((_x_1 + _gap_0) >>> 0), _ap_0);
  return $util_u32_min(_p_right_0, _p_left_0);
}

function $ui_layout_try_2d_fallback(_a_0, _b_0, _first_0, _vw_0, _vh_0, _gap_0, _try_h_first_0) {
  return $util_if_lazy($$ui_layout_boxes_disjoint_gap(_a_0, _first_0, _gap_0), run_clo($ui_layout_try_2d_fallback_c0(_first_0)), run_clo($ui_layout_try_2d_fallback_c1(_a_0,_vh_0,_first_0,_try_h_first_0,_b_0,_gap_0,_vw_0)));
}

function $ui_layout_try_2d_fallback_c0(_first_0) {
  return (_x_0) => {
    return _first_0;
  }
}
function $ui_layout_try_2d_fallback_c1(_a_0,_vh_0,_first_0,_try_h_first_0,_b_0,_gap_0,_vw_0) {
  return (_x_1) => {
    const _second_0 = $$util_if_lazy(_try_h_first_0, run_clo($ui_layout_try_2d_fallback_c2(_a_0,_vh_0,_b_0,_gap_0,_vw_0)), run_clo($ui_layout_try_2d_fallback_c3(_a_0,_vh_0,_b_0,_gap_0,_vw_0)));
    return $util_if_lazy($$ui_layout_boxes_disjoint_gap(_a_0, _second_0, _gap_0), run_clo($ui_layout_try_2d_fallback_c4(_second_0)), run_clo($ui_layout_try_2d_fallback_c5(_first_0)));
  }
}
function $ui_layout_try_2d_fallback_c2(_a_0,_vh_0,_b_0,_gap_0,_vw_0) {
  return (_x_2) => {
    return $ui_layout_separate_pair_v(_a_0, _b_0, _vw_0, _vh_0, _gap_0);
  }
}
function $ui_layout_try_2d_fallback_c3(_a_0,_vh_0,_b_0,_gap_0,_vw_0) {
  return (_x_3) => {
    return $ui_layout_separate_pair_h(_a_0, _b_0, _vw_0, _vh_0, _gap_0);
  }
}
function $ui_layout_try_2d_fallback_c4(_second_0) {
  return (_x_4) => {
    return _second_0;
  }
}
function $ui_layout_try_2d_fallback_c5(_first_0) {
  return (_x_5) => {
    return _first_0;
  }
}
function $ui_layout_separate_pair_2d(_a_0, _b_0, _vw_0, _vh_0, _gap_0) {
  const _aid_0 = _a_0["id"];
  const _ax_0 = _a_0["x"];
  const _ay_0 = _a_0["y"];
  const _aw_0 = _a_0["w"];
  const _ah_0 = _a_0["h"];
  const _ap_0 = _a_0["pinned"];
  const _bid_0 = _b_0["id"];
  const _bx_0 = _b_0["x"];
  const _by_0 = _b_0["y"];
  const _bw_0 = _b_0["w"];
  const _bh_0 = _b_0["h"];
  const _bp_0 = _b_0["pinned"];
  const _aa_0 = {$: "BoxRec", "id": _aid_0, "x": _ax_0, "y": _ay_0, "w": _aw_0, "h": _ah_0, "pinned": _ap_0};
  const _bb_0 = {$: "BoxRec", "id": _bid_0, "x": _bx_0, "y": _by_0, "w": _bw_0, "h": _bh_0, "pinned": _bp_0};
  const _skip_0 = $$util_bool_or_lazy(_bp_0, run_clo($ui_layout_separate_pair_2d_c0(_gap_0,_bb_0,_aa_0)));
  return $util_if_lazy(_skip_0, run_clo($ui_layout_separate_pair_2d_c1(_bb_0)), run_clo($ui_layout_separate_pair_2d_c2(_bh_0,_ay_0,_gap_0,_vw_0,_ah_0,_bb_0,_by_0,_aw_0,_aa_0,_bx_0,_vh_0,_ax_0,_bw_0)));
}

function $ui_layout_separate_pair_2d_c0(_gap_0,_bb_0,_aa_0) {
  return (_x_0) => {
    return $ui_layout_boxes_disjoint_gap(_aa_0, _bb_0, _gap_0);
  }
}
function $ui_layout_separate_pair_2d_c1(_bb_0) {
  return (_x_1) => {
    return _bb_0;
  }
}
function $ui_layout_separate_pair_2d_c2(_bh_0,_ay_0,_gap_0,_vw_0,_ah_0,_bb_0,_by_0,_aw_0,_aa_0,_bx_0,_vh_0,_ax_0,_bw_0) {
  return (_x_2) => {
    const _ox_0 = $$ui_layout_pen_depth(_ax_0, _aw_0, _bx_0, _bw_0, _gap_0);
    const _oy_0 = $$ui_layout_pen_depth(_ay_0, _ah_0, _by_0, _bh_0, _gap_0);
    const _try_h_0 = (_ox_0 <= _oy_0);
    const _first_0 = $$util_if_lazy(_try_h_0, run_clo($ui_layout_separate_pair_2d_c3(_gap_0,_vw_0,_bb_0,_aa_0,_vh_0)), run_clo($ui_layout_separate_pair_2d_c4(_gap_0,_vw_0,_bb_0,_aa_0,_vh_0)));
    return $ui_layout_try_2d_fallback(_aa_0, _bb_0, _first_0, _vw_0, _vh_0, _gap_0, _try_h_0);
  }
}
function $ui_layout_separate_pair_2d_c3(_gap_0,_vw_0,_bb_0,_aa_0,_vh_0) {
  return (_x_3) => {
    return $ui_layout_separate_pair_h(_aa_0, _bb_0, _vw_0, _vh_0, _gap_0);
  }
}
function $ui_layout_separate_pair_2d_c4(_gap_0,_vw_0,_bb_0,_aa_0,_vh_0) {
  return (_x_4) => {
    return $ui_layout_separate_pair_v(_aa_0, _bb_0, _vw_0, _vh_0, _gap_0);
  }
}
function $ui_layout_separate_pair_mode(_a_0, _b_0, _vw_0, _vh_0, _gap_0, _mode_0) {
  return $util_if_lazy((_mode_0 === 1), run_clo($ui_layout_separate_pair_mode_c0(_vh_0,_b_0,_a_0,_gap_0,_vw_0)), run_clo($ui_layout_separate_pair_mode_c1(_vh_0,_b_0,_mode_0,_a_0,_gap_0,_vw_0)));
}

function $ui_layout_separate_pair_mode_c0(_vh_0,_b_0,_a_0,_gap_0,_vw_0) {
  return (_x_0) => {
    return $ui_layout_separate_pair_h(_a_0, _b_0, _vw_0, _vh_0, _gap_0);
  }
}
function $ui_layout_separate_pair_mode_c1(_vh_0,_b_0,_mode_0,_a_0,_gap_0,_vw_0) {
  return (_x_1) => {
    return $util_if_lazy((_mode_0 === 2), run_clo($ui_layout_separate_pair_mode_c2(_vh_0,_b_0,_a_0,_gap_0,_vw_0)), run_clo($ui_layout_separate_pair_mode_c3(_vh_0,_b_0,_a_0,_gap_0,_vw_0)));
  }
}
function $ui_layout_separate_pair_mode_c2(_vh_0,_b_0,_a_0,_gap_0,_vw_0) {
  return (_x_2) => {
    return $ui_layout_separate_pair_v(_a_0, _b_0, _vw_0, _vh_0, _gap_0);
  }
}
function $ui_layout_separate_pair_mode_c3(_vh_0,_b_0,_a_0,_gap_0,_vw_0) {
  return (_x_3) => {
    return $ui_layout_separate_pair_2d(_a_0, _b_0, _vw_0, _vh_0, _gap_0);
  }
}
function $ui_layout_rev_boxes_go($0, $1) {
  for (;;) {
    {
      const _xs_0 = $0;
      const _acc_0 = $1;
      if (_xs_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _h_0 = _xs_0["head"];
        const _t_0 = _xs_0["tail"];
        $0 = _t_0;
        $1 = {$: "Con", "head": _h_0, "tail": _acc_0};
        continue;
      }
    }
  }
}

function $ui_layout_rev_boxes(_xs_0) {
  return $ui_layout_rev_boxes_go(_xs_0, {$: "Nil"});
}

function $ui_layout_clamp_all_boxes(_xs_0, _vw_0, _vh_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    const _nb_0 = $$util_if_lazy($$ui_layout_box_is_pinned(_h_0), run_clo($ui_layout_clamp_all_boxes_c0(_h_0)), run_clo($ui_layout_clamp_all_boxes_c1(_vw_0,_h_0,_vh_0)));
    return {$: "Con", "head": _nb_0, "tail": $$ui_layout_clamp_all_boxes(_t_0, _vw_0, _vh_0)};
  }
}

function $ui_layout_clamp_all_boxes_c0(_h_0) {
  return (_x_0) => {
    return _h_0;
  }
}
function $ui_layout_clamp_all_boxes_c1(_vw_0,_h_0,_vh_0) {
  return (_x_1) => {
    return $ui_layout_clamp_box_to_vp(_h_0, _vw_0, _vh_0);
  }
}
function $ui_layout_resolve_against_prefix($0, $1, $2, $3, $4, $5) {
  for (;;) {
    {
      const _prefix_0 = $0;
      const _b_0 = $1;
      const _vw_0 = $2;
      const _vh_0 = $3;
      const _gap_0 = $4;
      const _mode_0 = $5;
      if (_prefix_0.$ === "Nil") {
        return _b_0;
      } else {
        const _a_0 = _prefix_0["head"];
        const _t_0 = _prefix_0["tail"];
        $0 = _t_0;
        $1 = $$ui_layout_separate_pair_mode(_a_0, _b_0, _vw_0, _vh_0, _gap_0, _mode_0);
        $2 = _vw_0;
        $3 = _vh_0;
        $4 = _gap_0;
        $5 = _mode_0;
        continue;
      }
    }
  }
}

function $ui_layout_resolve_pass($0, $1, $2, $3, $4, $5) {
  for (;;) {
    {
      const _rem_0 = $0;
      const _placed_0 = $1;
      const _vw_0 = $2;
      const _vh_0 = $3;
      const _gap_0 = $4;
      const _mode_0 = $5;
      if (_rem_0.$ === "Nil") {
        return $ui_layout_rev_boxes(_placed_0);
      } else {
        const _b_0 = _rem_0["head"];
        const _t_0 = _rem_0["tail"];
        const _nb_0 = $$util_if_lazy($$ui_layout_box_is_pinned(_b_0), run_clo($ui_layout_resolve_pass_c0(_b_0)), run_clo($ui_layout_resolve_pass_c1(_mode_0,_placed_0,_b_0,_vh_0,_vw_0,_gap_0)));
        $0 = _t_0;
        $1 = {$: "Con", "head": _nb_0, "tail": _placed_0};
        $2 = _vw_0;
        $3 = _vh_0;
        $4 = _gap_0;
        $5 = _mode_0;
        continue;
      }
    }
  }
}

function $ui_layout_resolve_pass_c0(_b_0) {
  return (_x_0) => {
    return _b_0;
  }
}
function $ui_layout_resolve_pass_c1(_mode_0,_placed_0,_b_0,_vh_0,_vw_0,_gap_0) {
  return (_x_1) => {
    return $ui_layout_resolve_against_prefix(_placed_0, $$ui_layout_clamp_box_to_vp(_b_0, _vw_0, _vh_0), _vw_0, _vh_0, _gap_0, _mode_0);
  }
}
function $ui_layout_resolve_passes($0, $1, $2, $3, $4, $5) {
  for (;;) {
    {
      const _fuel_0 = $0;
      const _boxes_0 = $1;
      const _vw_0 = $2;
      const _vh_0 = $3;
      const _gap_0 = $4;
      const _mode_0 = $5;
      if (_fuel_0 == 0) {
        return _boxes_0;
      } else {
        const _p_0 = (_fuel_0 - 1);
        $0 = _p_0;
        $1 = $$ui_layout_resolve_pass(_boxes_0, {$: "Nil"}, _vw_0, _vh_0, _gap_0, _mode_0);
        $2 = _vw_0;
        $3 = _vh_0;
        $4 = _gap_0;
        $5 = _mode_0;
        continue;
      }
    }
  }
}

function $ui_layout_resolve_box_list(_boxes_0, _vw_0, _vh_0, _gap_0, _mode_0) {
  return $ui_layout_resolve_passes(4, $$ui_layout_clamp_all_boxes(_boxes_0, _vw_0, _vh_0), _vw_0, _vh_0, _gap_0, _mode_0);
}

function $ui_layout_count_overlaps_against($0, $1, $2, $3) {
  for (;;) {
    {
      const _a_0 = $0;
      const _rest_0 = $1;
      const _gap_0 = $2;
      const _acc_0 = $3;
      if (_rest_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _b_0 = _rest_0["head"];
        const _t_0 = _rest_0["tail"];
        const _both_pinned_0 = $$ui_layout_bool_and_lazy($$ui_layout_box_is_pinned(_a_0), run_clo($ui_layout_count_overlaps_against_c0(_b_0)));
        const _ov_0 = $$ui_layout_bool_and_lazy($$Bool_not(_both_pinned_0), run_clo($ui_layout_count_overlaps_against_c1(_a_0,_gap_0,_b_0)));
        $0 = _a_0;
        $1 = _t_0;
        $2 = _gap_0;
        $3 = $$util_pick_u32(_ov_0, ((_acc_0 + 1) >>> 0), _acc_0);
        continue;
      }
    }
  }
}

function $ui_layout_count_overlaps_against_c0(_b_0) {
  return (_x_0) => {
    return $ui_layout_box_is_pinned(_b_0);
  }
}
function $ui_layout_count_overlaps_against_c1(_a_0,_gap_0,_b_0) {
  return (_x_1) => {
    return $Bool_not($$ui_layout_boxes_disjoint_gap(_a_0, _b_0, _gap_0));
  }
}
function $ui_layout_count_box_overlaps_go($0, $1, $2) {
  for (;;) {
    {
      const _boxes_0 = $0;
      const _gap_0 = $1;
      const _acc_0 = $2;
      if (_boxes_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _h_0 = _boxes_0["head"];
        const _t_0 = _boxes_0["tail"];
        const _nacc_0 = $$ui_layout_count_overlaps_against(_h_0, _t_0, _gap_0, _acc_0);
        $0 = _t_0;
        $1 = _gap_0;
        $2 = _nacc_0;
        continue;
      }
    }
  }
}

function $ui_layout_count_box_overlaps(_boxes_0, _gap_0) {
  return $ui_layout_count_box_overlaps_go(_boxes_0, _gap_0, 0);
}

function $ui_layout_signed_diff_str(_orig_0, _cur_0) {
  return $util_if_lazy((_cur_0 >= _orig_0), run_clo($ui_layout_signed_diff_str_c0(_orig_0,_cur_0)), run_clo($ui_layout_signed_diff_str_c1(_orig_0,_cur_0)));
}

function $ui_layout_signed_diff_str_c0(_orig_0,_cur_0) {
  return (_x_0) => {
    return $U32_show(((_cur_0 - _orig_0) >>> 0));
  }
}
function $ui_layout_signed_diff_str_c1(_orig_0,_cur_0) {
  return (_x_1) => {
    const _x_2 = $$U32_show(((_orig_0 - _cur_0) >>> 0));
    return ("-" + _x_2);
  }
}
function $ui_layout_build_shifts_go($0, $1, $2) {
  for (;;) {
    {
      const _origs_0 = $0;
      const _news_0 = $1;
      const _acc_0 = $2;
      if (_origs_0.$ === "Nil") {
        if (_news_0.$ === "Nil") {
          return _acc_0;
        } else {
          return _acc_0;
        }
      } else {
        const _o_0 = _origs_0["head"];
        const _ot_0 = _origs_0["tail"];
        if (_news_0.$ === "Nil") {
          return _acc_0;
        } else {
          const _n_0 = _news_0["head"];
          const _nt_0 = _news_0["tail"];
          const _ox_0 = $$ui_layout_box_x(_o_0);
          const _oy_0 = $$ui_layout_box_y(_o_0);
          const _nx_0 = $$ui_layout_box_x(_n_0);
          const _ny_0 = $$ui_layout_box_y(_n_0);
          const _changed_0 = $$util_bool_or_lazy($$Bool_not((_ox_0 === _nx_0)), run_clo($ui_layout_build_shifts_go_c0(_ny_0,_oy_0)));
          const _nacc_0 = $$util_if_lazy(_changed_0, run_clo($ui_layout_build_shifts_go_c1(_ny_0,_acc_0,_n_0,_oy_0,_ox_0,_nx_0)), run_clo($ui_layout_build_shifts_go_c2(_acc_0)));
          $0 = _ot_0;
          $1 = _nt_0;
          $2 = _nacc_0;
          continue;
        }
      }
    }
  }
}

function $ui_layout_build_shifts_go_c0(_ny_0,_oy_0) {
  return (_x_0) => {
    return $Bool_not((_oy_0 === _ny_0));
  }
}
function $ui_layout_build_shifts_go_c1(_ny_0,_acc_0,_n_0,_oy_0,_ox_0,_nx_0) {
  return (_x_1) => {
    const _item_0 = $$json_obj({$: "Con", "head": $$json_field_u32("id", $$ui_layout_box_id(_n_0)), "tail": {$: "Con", "head": $$json_field("dx", $$ui_layout_signed_diff_str(_ox_0, _nx_0)), "tail": {$: "Con", "head": $$json_field("dy", $$ui_layout_signed_diff_str(_oy_0, _ny_0)), "tail": {$: "Nil"}}}});
    return {$: "Con", "head": _item_0, "tail": _acc_0};
  }
}
function $ui_layout_build_shifts_go_c2(_acc_0) {
  return (_x_2) => {
    return _acc_0;
  }
}
function $ui_layout_parse_box_list(_items_0) {
  if (_items_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _jv_0 = _items_0["head"];
    const _t_0 = _items_0["tail"];
    const _b_0 = {$: "BoxRec", "id": $$json_get_u32(_jv_0, "id", 0), "x": $$json_get_u32(_jv_0, "x", 0), "y": $$json_get_u32(_jv_0, "y", 0), "w": $$json_get_u32(_jv_0, "w", 0), "h": $$json_get_u32(_jv_0, "h", 0), "pinned": $$json_get_bool(_jv_0, "pinned", false)};
    return {$: "Con", "head": _b_0, "tail": $$ui_layout_parse_box_list(_t_0)};
  }
}

function $ui_layout_rev_strs_go($0, $1) {
  for (;;) {
    {
      const _xs_0 = $0;
      const _acc_0 = $1;
      if (_xs_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _h_0 = _xs_0["head"];
        const _t_0 = _xs_0["tail"];
        $0 = _t_0;
        $1 = {$: "Con", "head": _h_0, "tail": _acc_0};
        continue;
      }
    }
  }
}

function $ui_layout_resolve_overlaps_json(_raw_0) {
  const _root_0 = $$json_parse(_raw_0);
  const _vw_0 = $$util_u32_max($$json_get_u32(_root_0, "vw", 1280), 1);
  const _vh_0 = $$util_u32_max($$json_get_u32(_root_0, "vh", 720), 1);
  const _gap_0 = $$util_u32_clamp($$json_get_u32(_root_0, "gap", 6), 0, 64);
  const _mode_0 = $$json_get_u32(_root_0, "mode", 0);
  const _origs_0 = $$ui_layout_parse_box_list($$json_get_arr(_root_0, "rects"));
  const _resolved_0 = $$ui_layout_resolve_box_list(_origs_0, _vw_0, _vh_0, _gap_0, _mode_0);
  const _shifts_rev_0 = $$ui_layout_build_shifts_go(_origs_0, _resolved_0, {$: "Nil"});
  const _shifts_0 = $$ui_layout_rev_strs_go(_shifts_rev_0, {$: "Nil"});
  const _moved_0 = $$util_list_len_u32(_shifts_0);
  const _remaining_0 = $$ui_layout_count_box_overlaps(_resolved_0, _gap_0);
  return $json_obj({$: "Con", "head": $$json_field_u32("moved", _moved_0), "tail": {$: "Con", "head": $$json_field_u32("remaining", _remaining_0), "tail": {$: "Con", "head": $$json_field("shifts", $$json_arr(_shifts_0)), "tail": {$: "Nil"}}}});
}

function $ui_scene3d_bool_and_lazy(_b_0, _rest_0) {
  if (_b_0) {
    return run_tail(_rest_0, {$: "Unit"});
  } else {
    return false;
  }
}

function $ui_scene3d_pedestal_pair_disjoint(_a_0, _b_0) {
  const _ax_0 = _a_0["x_cm"];
  const _az_0 = _a_0["z_cm"];
  const _ar_0 = _a_0["radius_cm"];
  const _bx_0 = _b_0["x_cm"];
  const _bz_0 = _b_0["z_cm"];
  const _br_0 = _b_0["radius_cm"];
  const _dx_0 = $$util_u32_abs_diff(_ax_0, _bx_0);
  const _dz_0 = $$util_u32_abs_diff(_az_0, _bz_0);
  const _min_d_0 = ((_ar_0 + _br_0) >>> 0);
  const _x_0 = (Math.imul(_dx_0, _dx_0) >>> 0);
  const _x_1 = (Math.imul(_dz_0, _dz_0) >>> 0);
  const _dist2_0 = ((_x_0 + _x_1) >>> 0);
  const _min2_0 = (Math.imul(_min_d_0, _min_d_0) >>> 0);
  return (_dist2_0 >= _min2_0);
}

function $ui_scene3d_pedestal_disjoint_all(_p_0, _ps_0) {
  if (_ps_0.$ === "Nil") {
    return true;
  } else {
    const _h_0 = _ps_0["head"];
    const _t_0 = _ps_0["tail"];
    return $ui_scene3d_bool_and_lazy($$ui_scene3d_pedestal_pair_disjoint(_p_0, _h_0), run_clo($ui_scene3d_pedestal_disjoint_all_c0(_t_0,_p_0)));
  }
}

function $ui_scene3d_pedestal_disjoint_all_c0(_t_0,_p_0) {
  return (_x_0) => {
    return $ui_scene3d_pedestal_disjoint_all(_p_0, _t_0);
  }
}
function $ui_scene3d_pedestals_disjoint(_ps_0) {
  if (_ps_0.$ === "Nil") {
    return true;
  } else {
    const _h_0 = _ps_0["head"];
    const _t_0 = _ps_0["tail"];
    return $ui_scene3d_bool_and_lazy($$ui_scene3d_pedestal_disjoint_all(_h_0, _t_0), run_clo($ui_scene3d_pedestals_disjoint_c0(_t_0)));
  }
}

function $ui_scene3d_pedestals_disjoint_c0(_t_0) {
  return (_x_0) => {
    return $ui_scene3d_pedestals_disjoint(_t_0);
  }
}
function $ui_scene3d_arc_slot(_slot_0) {
  if (_slot_0 == 0) {
    return {$: "P2", "x_cm": 510, "z_cm": 920};
  } else if ((_slot_0 & 7) == 0) {
    return {$: "P2", "x_cm": 1490, "z_cm": 920};
  } else if (_slot_0 == 4) {
    return {$: "P2", "x_cm": 1070, "z_cm": 755};
  } else if ((_slot_0 & 7) == 4) {
    return {$: "P2", "x_cm": 1490, "z_cm": 920};
  } else if (_slot_0 == 2) {
    return {$: "P2", "x_cm": 785, "z_cm": 785};
  } else if ((_slot_0 & 7) == 2) {
    return {$: "P2", "x_cm": 1490, "z_cm": 920};
  } else if (_slot_0 == 6) {
    return {$: "P2", "x_cm": 1355, "z_cm": 845};
  } else if ((_slot_0 & 7) == 6) {
    return {$: "P2", "x_cm": 1490, "z_cm": 920};
  } else if (_slot_0 == 1) {
    return {$: "P2", "x_cm": 645, "z_cm": 845};
  } else if ((_slot_0 & 7) == 1) {
    return {$: "P2", "x_cm": 1490, "z_cm": 920};
  } else if (_slot_0 == 5) {
    return {$: "P2", "x_cm": 1215, "z_cm": 785};
  } else if ((_slot_0 & 7) == 5) {
    return {$: "P2", "x_cm": 1490, "z_cm": 920};
  } else if (_slot_0 == 3) {
    return {$: "P2", "x_cm": 930, "z_cm": 755};
  } else {
    return {$: "P2", "x_cm": 1490, "z_cm": 920};
  }
}

function $ui_scene3d_default_color_go(_m_0) {
  if (_m_0 == 0) {
    return "#ff5e7e";
  } else if ((_m_0 & 7) == 0) {
    return "#f472b6";
  } else if (_m_0 == 4) {
    return "#4be88d";
  } else if ((_m_0 & 7) == 4) {
    return "#f472b6";
  } else if (_m_0 == 2) {
    return "#ffbe0b";
  } else if ((_m_0 & 7) == 2) {
    return "#f472b6";
  } else if (_m_0 == 6) {
    return "#38bdf8";
  } else if ((_m_0 & 7) == 6) {
    return "#f472b6";
  } else if (_m_0 == 1) {
    return "#00d9c0";
  } else if ((_m_0 & 7) == 1) {
    return "#f472b6";
  } else if (_m_0 == 5) {
    return "#ff8a4c";
  } else if ((_m_0 & 7) == 5) {
    return "#f472b6";
  } else if (_m_0 == 3) {
    return "#7c6cff";
  } else {
    return "#f472b6";
  }
}

function $ui_scene3d_default_color(_idx_0) {
  return $ui_scene3d_default_color_go((8 === 0 ? _idx_0 : _idx_0 % 8));
}

function $ui_scene3d_shift_pos_x(_p_0, _x_shift_0) {
  const _x_0 = _p_0["x_cm"];
  const _z_0 = _p_0["z_cm"];
  return {$: "P2", "x_cm": ((_x_0 + _x_shift_0) >>> 0), "z_cm": _z_0};
}

function $ui_scene3d_slot_for_index(_idx_0, _count_0) {
  const _clamped_0 = $$util_u32_min(_count_0, 8);
  const _x_0 = $$util_u32_sub_sat(8, _clamped_0);
  const _start_0 = (2 === 0 ? 0 : (_x_0 / 2) >>> 0);
  const _x_1 = (2 === 0 ? _clamped_0 : _clamped_0 % 2);
  const _is_odd_0 = (_x_1 === 1);
  const _x_shift_0 = $$util_pick_u32(_is_odd_0, 70, 0);
  return $ui_scene3d_shift_pos_x($$ui_scene3d_arc_slot(((_start_0 + _idx_0) >>> 0)), _x_shift_0);
}

function $ui_scene3d_pedestal_at_pos(_pos_0, _idx_0, _h_cm_0, _color_0, _name_0, _score_0, _submitted_0) {
  const _x_0 = _pos_0["x_cm"];
  const _z_0 = _pos_0["z_cm"];
  return {$: "PedRec", "idx": _idx_0, "x_cm": _x_0, "z_cm": _z_0, "h_cm": _h_cm_0, "radius_cm": 55, "color": _color_0, "name": _name_0, "score": _score_0, "submitted": _submitted_0};
}

function $ui_scene3d_pedestals_for_count_go(_fuel_0, _idx_0, _total_0) {
  if (_fuel_0 == 0) {
    return {$: "Nil"};
  } else {
    const _p_0 = (_fuel_0 - 1);
    const _i_0 = _idx_0;
    const _n_0 = _total_0;
    const _x_0 = $$U32_show(((_i_0 + 1) >>> 0));
    const _head_0 = $$ui_scene3d_pedestal_at_pos($$ui_scene3d_slot_for_index(_i_0, _n_0), _i_0, 80, $$ui_scene3d_default_color(_i_0), ("P" + _x_0), 0, false);
    return {$: "Con", "head": _head_0, "tail": $$ui_scene3d_pedestals_for_count_go(_p_0, ((_i_0 + 1) >>> 0), _n_0)};
  }
}

function $ui_scene3d_pedestals_for_count(_n_0) {
  const _clamped_0 = $$util_u32_min(_n_0, 8);
  return $ui_scene3d_pedestals_for_count_go((_clamped_0 ), 0, _clamped_0);
}

function $ui_scene3d_fmt_two_digits(_n_0) {
  const _x_0 = $$U32_show(_n_0);
  return $util_pick_str((_n_0 < 10), ("0" + _x_0), $$U32_show(_n_0));
}

function $ui_scene3d_fmt_pos_cm(_cm_0) {
  const _whole_0 = (100 === 0 ? 0 : (_cm_0 / 100) >>> 0);
  const _frac_0 = (100 === 0 ? _cm_0 : _cm_0 % 100);
  const _x_0 = $$ui_scene3d_fmt_two_digits(_frac_0);
  const _x_1 = $$U32_show(_whole_0);
  const _x_2 = ("." + _x_0);
  return (_x_1 + _x_2);
}

function $ui_scene3d_fmt_shifted_cm(_cm_0) {
  const _x_0 = $$ui_scene3d_fmt_pos_cm(((1000 - _cm_0) >>> 0));
  return $util_pick_str((_cm_0 >= 1000), $$ui_scene3d_fmt_pos_cm(((_cm_0 - 1000) >>> 0)), ("-" + _x_0));
}

function $ui_scene3d_palette_for_game(_gid_0) {
  const _p12_0 = $$util_pick_a($$String_eq(_gid_0, "maraton"), {$: "Pal", "bg": "#0b3d2e", "primary": "#fbbf24", "accent": "#e11d48"}, {$: "Pal", "bg": "#11100f", "primary": "#d4ff3f", "accent": "#f04e23"});
  const _p11_0 = $$util_pick_a($$String_eq(_gid_0, "dream_deck"), {$: "Pal", "bg": "#141222", "primary": "#f7b731", "accent": "#ff6b6b"}, _p12_0);
  const _p10_0 = $$util_pick_a($$String_eq(_gid_0, "chores_from_hell"), {$: "Pal", "bg": "#1a110e", "primary": "#f04e23", "accent": "#f7b731"}, _p11_0);
  const _p9_0 = $$util_pick_a($$String_eq(_gid_0, "sort_sprint"), {$: "Pal", "bg": "#101512", "primary": "#24d17e", "accent": "#d4ff3f"}, _p10_0);
  const _p8_0 = $$util_pick_a($$String_eq(_gid_0, "housemate_chaos"), {$: "Pal", "bg": "#181210", "primary": "#f04e23", "accent": "#f6f1e7"}, _p9_0);
  const _p7_0 = $$util_pick_a($$String_eq(_gid_0, "flea_market"), {$: "Pal", "bg": "#17130e", "primary": "#f7b731", "accent": "#f04e23"}, _p8_0);
  const _p6_0 = $$util_pick_a($$String_eq(_gid_0, "clue_babble"), {$: "Pal", "bg": "#101613", "primary": "#24d17e", "accent": "#f6f1e7"}, _p7_0);
  const _p5_0 = $$util_pick_a($$String_eq(_gid_0, "slide_sabotage"), {$: "Pal", "bg": "#18130f", "primary": "#f04e23", "accent": "#f7b731"}, _p6_0);
  const _p4_0 = $$util_pick_a($$String_eq(_gid_0, "vibe_scale"), {$: "Pal", "bg": "#111411", "primary": "#d4ff3f", "accent": "#24d17e"}, _p5_0);
  const _p3_0 = $$util_pick_a($$String_eq(_gid_0, "doodle_duel"), {$: "Pal", "bg": "#141210", "primary": "#f6f1e7", "accent": "#f04e23"}, _p4_0);
  const _p2_0 = $$util_pick_a($$String_eq(_gid_0, "bluffalo"), {$: "Pal", "bg": "#15130f", "primary": "#f7b731", "accent": "#d4ff3f"}, _p3_0);
  return $util_pick_a($$String_eq(_gid_0, "quip_clash"), {$: "Pal", "bg": "#14110f", "primary": "#d4ff3f", "accent": "#f7b731"}, _p2_0);
}

function $ui_scene3d_is_confetti_phase(_phase_0) {
  return $util_bool_or_lazy($$String_eq(_phase_0, "reveal"), run_clo($ui_scene3d_is_confetti_phase_c0(_phase_0)));
}

function $ui_scene3d_is_confetti_phase_c0(_phase_0) {
  return (_x_0) => {
    return $util_bool_or_lazy($$String_eq(_phase_0, "boomerang"), run_clo($ui_scene3d_is_confetti_phase_c1(_phase_0)));
  }
}
function $ui_scene3d_is_confetti_phase_c1(_phase_0) {
  return (_x_1) => {
    return $String_eq(_phase_0, "gameover");
  }
}
function $ui_scene3d_is_podium_phase(_phase_0) {
  return $util_bool_or_lazy($$String_eq(_phase_0, "scoreboard"), run_clo($ui_scene3d_is_podium_phase_c0(_phase_0)));
}

function $ui_scene3d_is_podium_phase_c0(_phase_0) {
  return (_x_0) => {
    return $String_eq(_phase_0, "gameover");
  }
}
function $ui_scene3d_max_score_go($0, $1) {
  for (;;) {
    {
      const _players_0 = $0;
      const _acc_0 = $1;
      if (_players_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _p_0 = _players_0["head"];
        const _t_0 = _players_0["tail"];
        const _sc_0 = $$json_get_u32(_p_0, "score", 0);
        $0 = _t_0;
        $1 = $$util_u32_max(_acc_0, _sc_0);
        continue;
      }
    }
  }
}

function $ui_scene3d_pedestal_height_cm(_is_podium_0, _score_0, _max_sc_0, _submitted_0) {
  if (_is_podium_0) {
    const _clamped_sc_0 = $$util_u32_min(_score_0, 1000000);
    const _denom_0 = $$util_u32_max(_max_sc_0, 1);
    const _x_0 = (Math.imul(_clamped_sc_0, 180) >>> 0);
    const _x_1 = (_denom_0 === 0 ? 0 : (_x_0 / _denom_0) >>> 0);
    return ((60 + _x_1) >>> 0);
  } else {
    return $util_pick_u32(_submitted_0, 105, 75);
  }
}

function $ui_scene3d_ped_to_json(_ped_0, _avatar_0) {
  const _pi_0 = _ped_0["idx"];
  const _px_0 = _ped_0["x_cm"];
  const _pz_0 = _ped_0["z_cm"];
  const _ph_0 = _ped_0["h_cm"];
  const _pr_0 = _ped_0["radius_cm"];
  const _pcol_0 = _ped_0["color"];
  const _pnm_0 = _ped_0["name"];
  const _psc_0 = _ped_0["score"];
  const _psub_0 = _ped_0["submitted"];
  return $json_obj({$: "Con", "head": $$json_field_u32("idx", _pi_0), "tail": {$: "Con", "head": $$json_field_str("x", $$ui_scene3d_fmt_shifted_cm(_px_0)), "tail": {$: "Con", "head": $$json_field_str("z", $$ui_scene3d_fmt_shifted_cm(_pz_0)), "tail": {$: "Con", "head": $$json_field_str("h", $$ui_scene3d_fmt_pos_cm(_ph_0)), "tail": {$: "Con", "head": $$json_field_str("radius", $$ui_scene3d_fmt_pos_cm(_pr_0)), "tail": {$: "Con", "head": $$json_field_str("color", _pcol_0), "tail": {$: "Con", "head": $$json_field_str("name", _pnm_0), "tail": {$: "Con", "head": $$json_field_str("avatar", _avatar_0), "tail": {$: "Con", "head": $$json_field_u32("score", _psc_0), "tail": {$: "Con", "head": $$json_field_bool("submitted", _psub_0), "tail": {$: "Nil"}}}}}}}}}}});
}

function $ui_scene3d_build_player_ped_json(_idx_0, _total_0, _is_podium_0, _max_sc_0, _pj_0) {
  const _name_0 = $$json_get_str(_pj_0, "name", "Player");
  const _avatar_0 = $$json_get_str(_pj_0, "avatar", "star");
  const _color_0 = $$json_get_str(_pj_0, "color", $$ui_scene3d_default_color(_idx_0));
  const _score_0 = $$json_get_u32(_pj_0, "score", 0);
  const _submitted_0 = $$json_get_bool(_pj_0, "submitted", false);
  const _h_cm_0 = $$ui_scene3d_pedestal_height_cm(_is_podium_0, _score_0, _max_sc_0, _submitted_0);
  const _pos_0 = $$ui_scene3d_slot_for_index(_idx_0, _total_0);
  return $ui_scene3d_ped_to_json($$ui_scene3d_pedestal_at_pos(_pos_0, _idx_0, _h_cm_0, _color_0, _name_0, _score_0, _submitted_0), _avatar_0);
}

function $ui_scene3d_players_to_peds_json(_players_0, _idx_0, _total_0, _is_podium_0, _max_sc_0) {
  if (_players_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _players_0["head"];
    const _t_0 = _players_0["tail"];
    const _is_over_0 = (_idx_0 >= 8);
    return $util_if_lazy(_is_over_0, run_clo($ui_scene3d_players_to_peds_json_c0()), run_clo($ui_scene3d_players_to_peds_json_c1(_max_sc_0,_t_0,_total_0,_idx_0,_h_0,_is_podium_0)));
  }
}

function $ui_scene3d_players_to_peds_json_c0() {
  return (_x_0) => {
    return {$: "Nil"};
  }
}
function $ui_scene3d_players_to_peds_json_c1(_max_sc_0,_t_0,_total_0,_idx_0,_h_0,_is_podium_0) {
  return (_x_1) => {
    return {$: "Con", "head": $$ui_scene3d_build_player_ped_json(_idx_0, _total_0, _is_podium_0, _max_sc_0, _h_0), "tail": $$ui_scene3d_players_to_peds_json(_t_0, ((_idx_0 + 1) >>> 0), _total_0, _is_podium_0, _max_sc_0)};
  }
}
function $ui_scene3d_camera_z_cm(_vw_0, _vh_0, _phase_0) {
  const _base_z_0 = $$util_pick_u32((_vw_0 < _vh_0), 1920, 1740);
  const _zoom_0 = $$util_pick_u32($$ui_scene3d_is_confetti_phase(_phase_0), 120, $$util_pick_u32($$ui_scene3d_is_podium_phase(_phase_0), 80, 0));
  return $util_u32_sub_sat(_base_z_0, _zoom_0);
}

function $ui_scene3d_camera_y_cm(_phase_0) {
  return $util_pick_u32($$ui_scene3d_is_podium_phase(_phase_0), 1440, $$util_pick_u32($$ui_scene3d_is_confetti_phase(_phase_0), 1360, 1390));
}

function $ui_scene3d_spotlight_intensity(_phase_0, _timer_ms_0, _timer_total_ms_0) {
  const _urgent_0 = $$ui_scene3d_bool_and_lazy((_timer_total_ms_0 > 0), run_clo($ui_scene3d_spotlight_intensity_c0(_timer_ms_0)));
  return $util_pick_str($$ui_scene3d_is_confetti_phase(_phase_0), "1.80", $$util_pick_str($$ui_scene3d_is_podium_phase(_phase_0), "1.55", $$util_pick_str(_urgent_0, "1.65", "1.15")));
}

function $ui_scene3d_spotlight_intensity_c0(_timer_ms_0) {
  return (_x_0) => {
    return $ui_scene3d_bool_and_lazy((_timer_ms_0 > 0), run_clo($ui_scene3d_spotlight_intensity_c1(_timer_ms_0)));
  }
}
function $ui_scene3d_spotlight_intensity_c1(_timer_ms_0) {
  return (_x_1) => {
    return (_timer_ms_0 <= 5000);
  }
}
function $ui_scene3d_scene3d_from_pal(_gid_0, _phase_0, _round_0, _timer_ms_0, _timer_total_ms_0, _players_0, _vw_0, _vh_0, _pal_0) {
  const _bg_0 = _pal_0["bg"];
  const _primary_0 = _pal_0["primary"];
  const _accent_0 = _pal_0["accent"];
  const _total_0 = $$util_u32_min($$util_list_len_u32(_players_0), 8);
  const _confetti_0 = $$ui_scene3d_is_confetti_phase(_phase_0);
  const _podium_0 = $$ui_scene3d_is_podium_phase(_phase_0);
  const _max_sc_0 = $$ui_scene3d_max_score_go(_players_0, 1);
  const _ped_json_0 = $$json_arr($$ui_scene3d_players_to_peds_json(_players_0, 0, _total_0, _podium_0, _max_sc_0));
  const _cam_0 = $$json_obj({$: "Con", "head": $$json_field_str("x", "0.00"), "tail": {$: "Con", "head": $$json_field_str("y", $$ui_scene3d_fmt_shifted_cm($$ui_scene3d_camera_y_cm(_phase_0))), "tail": {$: "Con", "head": $$json_field_str("z", $$ui_scene3d_fmt_shifted_cm($$ui_scene3d_camera_z_cm(_vw_0, _vh_0, _phase_0))), "tail": {$: "Nil"}}}});
  return $json_obj({$: "Con", "head": $$json_field_str("game_id", _gid_0), "tail": {$: "Con", "head": $$json_field_str("phase", _phase_0), "tail": {$: "Con", "head": $$json_field_u32("round", _round_0), "tail": {$: "Con", "head": $$json_field_u32("timer_ms", _timer_ms_0), "tail": {$: "Con", "head": $$json_field_u32("timer_total_ms", _timer_total_ms_0), "tail": {$: "Con", "head": $$json_field_str("bg", _bg_0), "tail": {$: "Con", "head": $$json_field_str("primary", _primary_0), "tail": {$: "Con", "head": $$json_field_str("accent", _accent_0), "tail": {$: "Con", "head": $$json_field("camera", _cam_0), "tail": {$: "Con", "head": $$json_field_str("spotlight", $$ui_scene3d_spotlight_intensity(_phase_0, _timer_ms_0, _timer_total_ms_0)), "tail": {$: "Con", "head": $$json_field_bool("confetti", _confetti_0), "tail": {$: "Con", "head": $$json_field_bool("is_podium", _podium_0), "tail": {$: "Con", "head": $$json_field("pedestals", _ped_json_0), "tail": {$: "Nil"}}}}}}}}}}}}}});
}

function $ui_scene3d_scene3d_json(_state_json_0, _vw_0, _vh_0) {
  const _root_0 = $$json_parse(_state_json_0);
  const _gid_0 = $$json_get_str(_root_0, "game_id", "lobby");
  const _phase_0 = $$json_get_str(_root_0, "phase", "lobby");
  const _round_0 = $$json_get_u32(_root_0, "round", 0);
  const _timer_ms_0 = $$json_get_u32(_root_0, "timer_ms", 0);
  const _timer_total_ms_0 = $$json_get_u32(_root_0, "timer_total_ms", 0);
  const _players_0 = $$json_get_arr(_root_0, "players");
  return $ui_scene3d_scene3d_from_pal(_gid_0, _phase_0, _round_0, _timer_ms_0, _timer_total_ms_0, _players_0, _vw_0, _vh_0, $$ui_scene3d_palette_for_game(_gid_0));
}

function $ui_canvas_canvas_max_bytes() {
  return 10000;
}

function $ui_canvas_canvas_color_count() {
  return 10;
}

function $ui_canvas_canvas_logical_size() {
  return 320;
}

function $ui_canvas_canvas_fill_width(_size_idx_0) {
  return TAB_0[Math.min(_size_idx_0, 2)];
}

function $ui_canvas_canvas_contour_width(_size_idx_0) {
  return TAB_1[Math.min(_size_idx_0, 2)];
}

function $ui_canvas_canvas_brush_width(_is_contour_0, _size_idx_0) {
  if (_is_contour_0) {
    return $ui_canvas_canvas_contour_width(_size_idx_0);
  } else {
    return $ui_canvas_canvas_fill_width(_size_idx_0);
  }
}

function $ui_canvas_canvas_v2_within_limit(_s_0) {
  const _x_0 = $$util_utf8_byte_len(_s_0);
  const _x_1 = $$ui_canvas_canvas_max_bytes();
  return (_x_0 <= _x_1);
}

function $ui_canvas_canvas_validate_v2_json(_s_0) {
  return $util_if_lazy($$util_bool_not($$ui_canvas_canvas_v2_within_limit(_s_0)), run_clo($ui_canvas_canvas_validate_v2_json_c0()), run_clo($ui_canvas_canvas_validate_v2_json_c1(_s_0)));
}

function $ui_canvas_canvas_validate_v2_json_c0() {
  return (_x_0) => {
    return false;
  }
}
function $ui_canvas_canvas_validate_v2_json_c1(_s_0) {
  return (_x_1) => {
    const _j_0 = $$json_parse(_s_0);
    const _has_wh_0 = $$Bool_and($$json_has(_j_0, "w"), $$json_has(_j_0, "h"));
    const _x_2 = $$json_has(_j_0, "s");
    const _x_3 = $$json_has(_j_0, "bg");
    const _has_layers_0 = (_x_2 || _x_3);
    return $Bool_and($$json_is_ok(_j_0), $$Bool_and(_has_wh_0, _has_layers_0));
  }
}
function $ui_audio_is_timed_interactive(_ph_0) {
  return $util_bool_or_lazy($$String_eq(_ph_0, "write"), run_clo($ui_audio_is_timed_interactive_c0(_ph_0)));
}

function $ui_audio_is_timed_interactive_c0(_ph_0) {
  return (_x_0) => {
    return $util_bool_or_lazy($$String_eq(_ph_0, "vote"), run_clo($ui_audio_is_timed_interactive_c1(_ph_0)));
  }
}
function $ui_audio_is_timed_interactive_c1(_ph_0) {
  return (_x_1) => {
    return $util_bool_or_lazy($$String_eq(_ph_0, "guess"), run_clo($ui_audio_is_timed_interactive_c2(_ph_0)));
  }
}
function $ui_audio_is_timed_interactive_c2(_ph_0) {
  return (_x_2) => {
    return $util_bool_or_lazy($$String_eq(_ph_0, "draw_champ"), run_clo($ui_audio_is_timed_interactive_c3(_ph_0)));
  }
}
function $ui_audio_is_timed_interactive_c3(_ph_0) {
  return (_x_3) => {
    return $util_bool_or_lazy($$String_eq(_ph_0, "draw_challenger"), run_clo($ui_audio_is_timed_interactive_c4(_ph_0)));
  }
}
function $ui_audio_is_timed_interactive_c4(_ph_0) {
  return (_x_4) => {
    return $util_bool_or_lazy($$String_eq(_ph_0, "create"), run_clo($ui_audio_is_timed_interactive_c5(_ph_0)));
  }
}
function $ui_audio_is_timed_interactive_c5(_ph_0) {
  return (_x_5) => {
    return $util_bool_or_lazy($$String_eq(_ph_0, "answer"), run_clo($ui_audio_is_timed_interactive_c6(_ph_0)));
  }
}
function $ui_audio_is_timed_interactive_c6(_ph_0) {
  return (_x_6) => {
    return $util_bool_or_lazy($$String_eq(_ph_0, "steal"), run_clo($ui_audio_is_timed_interactive_c7(_ph_0)));
  }
}
function $ui_audio_is_timed_interactive_c7(_ph_0) {
  return (_x_7) => {
    return $util_bool_or_lazy($$String_eq(_ph_0, "active"), run_clo($ui_audio_is_timed_interactive_c8(_ph_0)));
  }
}
function $ui_audio_is_timed_interactive_c8(_ph_0) {
  return (_x_8) => {
    return $util_bool_or_lazy($$String_eq(_ph_0, "place"), run_clo($ui_audio_is_timed_interactive_c9(_ph_0)));
  }
}
function $ui_audio_is_timed_interactive_c9(_ph_0) {
  return (_x_9) => {
    return $util_bool_or_lazy($$String_eq(_ph_0, "decoy"), run_clo($ui_audio_is_timed_interactive_c10(_ph_0)));
  }
}
function $ui_audio_is_timed_interactive_c10(_ph_0) {
  return (_x_10) => {
    return $util_bool_or_lazy($$String_eq(_ph_0, "clue"), run_clo($ui_audio_is_timed_interactive_c11(_ph_0)));
  }
}
function $ui_audio_is_timed_interactive_c11(_ph_0) {
  return (_x_11) => {
    return $String_eq(_ph_0, "describe");
  }
}
function $ui_audio_theme_name(_gid_0) {
  return $util_if_lazy($$String_eq(_gid_0, "quip_clash"), run_clo($ui_audio_theme_name_c0()), run_clo($ui_audio_theme_name_c1(_gid_0)));
}

function $ui_audio_theme_name_c0() {
  return (_x_0) => {
    return "quip_clash";
  }
}
function $ui_audio_theme_name_c1(_gid_0) {
  return (_x_1) => {
    return $util_if_lazy($$String_eq(_gid_0, "bluffalo"), run_clo($ui_audio_theme_name_c2()), run_clo($ui_audio_theme_name_c3(_gid_0)));
  }
}
function $ui_audio_theme_name_c2() {
  return (_x_2) => {
    return "bluffalo";
  }
}
function $ui_audio_theme_name_c3(_gid_0) {
  return (_x_3) => {
    return $util_if_lazy($$String_eq(_gid_0, "doodle_duel"), run_clo($ui_audio_theme_name_c4()), run_clo($ui_audio_theme_name_c5(_gid_0)));
  }
}
function $ui_audio_theme_name_c4() {
  return (_x_4) => {
    return "doodle_duel";
  }
}
function $ui_audio_theme_name_c5(_gid_0) {
  return (_x_5) => {
    return $util_if_lazy($$String_eq(_gid_0, "vibe_scale"), run_clo($ui_audio_theme_name_c6()), run_clo($ui_audio_theme_name_c7(_gid_0)));
  }
}
function $ui_audio_theme_name_c6() {
  return (_x_6) => {
    return "vibe_scale";
  }
}
function $ui_audio_theme_name_c7(_gid_0) {
  return (_x_7) => {
    return $util_if_lazy($$String_eq(_gid_0, "slide_sabotage"), run_clo($ui_audio_theme_name_c8()), run_clo($ui_audio_theme_name_c9(_gid_0)));
  }
}
function $ui_audio_theme_name_c8() {
  return (_x_8) => {
    return "slide_sabotage";
  }
}
function $ui_audio_theme_name_c9(_gid_0) {
  return (_x_9) => {
    return $util_if_lazy($$String_eq(_gid_0, "clue_babble"), run_clo($ui_audio_theme_name_c10()), run_clo($ui_audio_theme_name_c11(_gid_0)));
  }
}
function $ui_audio_theme_name_c10() {
  return (_x_10) => {
    return "clue_babble";
  }
}
function $ui_audio_theme_name_c11(_gid_0) {
  return (_x_11) => {
    return $util_if_lazy($$String_eq(_gid_0, "flea_market"), run_clo($ui_audio_theme_name_c12()), run_clo($ui_audio_theme_name_c13(_gid_0)));
  }
}
function $ui_audio_theme_name_c12() {
  return (_x_12) => {
    return "flea_market";
  }
}
function $ui_audio_theme_name_c13(_gid_0) {
  return (_x_13) => {
    return $util_if_lazy($$String_eq(_gid_0, "housemate_chaos"), run_clo($ui_audio_theme_name_c14()), run_clo($ui_audio_theme_name_c15(_gid_0)));
  }
}
function $ui_audio_theme_name_c14() {
  return (_x_14) => {
    return "housemate_chaos";
  }
}
function $ui_audio_theme_name_c15(_gid_0) {
  return (_x_15) => {
    return $util_if_lazy($$String_eq(_gid_0, "sort_sprint"), run_clo($ui_audio_theme_name_c16()), run_clo($ui_audio_theme_name_c17(_gid_0)));
  }
}
function $ui_audio_theme_name_c16() {
  return (_x_16) => {
    return "sort_sprint";
  }
}
function $ui_audio_theme_name_c17(_gid_0) {
  return (_x_17) => {
    return $util_if_lazy($$String_eq(_gid_0, "chores_from_hell"), run_clo($ui_audio_theme_name_c18()), run_clo($ui_audio_theme_name_c19(_gid_0)));
  }
}
function $ui_audio_theme_name_c18() {
  return (_x_18) => {
    return "chores_from_hell";
  }
}
function $ui_audio_theme_name_c19(_gid_0) {
  return (_x_19) => {
    return $util_if_lazy($$String_eq(_gid_0, "dream_deck"), run_clo($ui_audio_theme_name_c20()), run_clo($ui_audio_theme_name_c21(_gid_0)));
  }
}
function $ui_audio_theme_name_c20() {
  return (_x_20) => {
    return "dream_deck";
  }
}
function $ui_audio_theme_name_c21(_gid_0) {
  return (_x_21) => {
    return $util_if_lazy($$String_eq(_gid_0, "maraton"), run_clo($ui_audio_theme_name_c22()), run_clo($ui_audio_theme_name_c23()));
  }
}
function $ui_audio_theme_name_c22() {
  return (_x_22) => {
    return "maraton";
  }
}
function $ui_audio_theme_name_c23() {
  return (_x_23) => {
    return "lobby";
  }
}
function $ui_audio_base_bpm_for(_theme_0) {
  return $util_if_lazy($$String_eq(_theme_0, "quip_clash"), run_clo($ui_audio_base_bpm_for_c0()), run_clo($ui_audio_base_bpm_for_c1(_theme_0)));
}

function $ui_audio_base_bpm_for_c0() {
  return (_x_0) => {
    return 118;
  }
}
function $ui_audio_base_bpm_for_c1(_theme_0) {
  return (_x_1) => {
    return $util_if_lazy($$String_eq(_theme_0, "bluffalo"), run_clo($ui_audio_base_bpm_for_c2()), run_clo($ui_audio_base_bpm_for_c3(_theme_0)));
  }
}
function $ui_audio_base_bpm_for_c2() {
  return (_x_2) => {
    return 106;
  }
}
function $ui_audio_base_bpm_for_c3(_theme_0) {
  return (_x_3) => {
    return $util_if_lazy($$String_eq(_theme_0, "doodle_duel"), run_clo($ui_audio_base_bpm_for_c4()), run_clo($ui_audio_base_bpm_for_c5(_theme_0)));
  }
}
function $ui_audio_base_bpm_for_c4() {
  return (_x_4) => {
    return 136;
  }
}
function $ui_audio_base_bpm_for_c5(_theme_0) {
  return (_x_5) => {
    return $util_if_lazy($$String_eq(_theme_0, "vibe_scale"), run_clo($ui_audio_base_bpm_for_c6()), run_clo($ui_audio_base_bpm_for_c7(_theme_0)));
  }
}
function $ui_audio_base_bpm_for_c6() {
  return (_x_6) => {
    return 112;
  }
}
function $ui_audio_base_bpm_for_c7(_theme_0) {
  return (_x_7) => {
    return $util_if_lazy($$String_eq(_theme_0, "slide_sabotage"), run_clo($ui_audio_base_bpm_for_c8()), run_clo($ui_audio_base_bpm_for_c9(_theme_0)));
  }
}
function $ui_audio_base_bpm_for_c8() {
  return (_x_8) => {
    return 122;
  }
}
function $ui_audio_base_bpm_for_c9(_theme_0) {
  return (_x_9) => {
    return $util_if_lazy($$String_eq(_theme_0, "clue_babble"), run_clo($ui_audio_base_bpm_for_c10()), run_clo($ui_audio_base_bpm_for_c11(_theme_0)));
  }
}
function $ui_audio_base_bpm_for_c10() {
  return (_x_10) => {
    return 114;
  }
}
function $ui_audio_base_bpm_for_c11(_theme_0) {
  return (_x_11) => {
    return $util_if_lazy($$String_eq(_theme_0, "flea_market"), run_clo($ui_audio_base_bpm_for_c12()), run_clo($ui_audio_base_bpm_for_c13(_theme_0)));
  }
}
function $ui_audio_base_bpm_for_c12() {
  return (_x_12) => {
    return 128;
  }
}
function $ui_audio_base_bpm_for_c13(_theme_0) {
  return (_x_13) => {
    return $util_if_lazy($$String_eq(_theme_0, "housemate_chaos"), run_clo($ui_audio_base_bpm_for_c14()), run_clo($ui_audio_base_bpm_for_c15(_theme_0)));
  }
}
function $ui_audio_base_bpm_for_c14() {
  return (_x_14) => {
    return 124;
  }
}
function $ui_audio_base_bpm_for_c15(_theme_0) {
  return (_x_15) => {
    return $util_if_lazy($$String_eq(_theme_0, "sort_sprint"), run_clo($ui_audio_base_bpm_for_c16()), run_clo($ui_audio_base_bpm_for_c17(_theme_0)));
  }
}
function $ui_audio_base_bpm_for_c16() {
  return (_x_16) => {
    return 142;
  }
}
function $ui_audio_base_bpm_for_c17(_theme_0) {
  return (_x_17) => {
    return $util_if_lazy($$String_eq(_theme_0, "chores_from_hell"), run_clo($ui_audio_base_bpm_for_c18()), run_clo($ui_audio_base_bpm_for_c19(_theme_0)));
  }
}
function $ui_audio_base_bpm_for_c18() {
  return (_x_18) => {
    return 146;
  }
}
function $ui_audio_base_bpm_for_c19(_theme_0) {
  return (_x_19) => {
    return $util_if_lazy($$String_eq(_theme_0, "dream_deck"), run_clo($ui_audio_base_bpm_for_c20()), run_clo($ui_audio_base_bpm_for_c21(_theme_0)));
  }
}
function $ui_audio_base_bpm_for_c20() {
  return (_x_20) => {
    return 96;
  }
}
function $ui_audio_base_bpm_for_c21(_theme_0) {
  return (_x_21) => {
    return $util_if_lazy($$String_eq(_theme_0, "maraton"), run_clo($ui_audio_base_bpm_for_c22()), run_clo($ui_audio_base_bpm_for_c23()));
  }
}
function $ui_audio_base_bpm_for_c22() {
  return (_x_22) => {
    return 132;
  }
}
function $ui_audio_base_bpm_for_c23() {
  return (_x_23) => {
    return 108;
  }
}
function $ui_audio_swing_for(_theme_0) {
  return $util_if_lazy($$String_eq(_theme_0, "lobby"), run_clo($ui_audio_swing_for_c0()), run_clo($ui_audio_swing_for_c1(_theme_0)));
}

function $ui_audio_swing_for_c0() {
  return (_x_0) => {
    return 18;
  }
}
function $ui_audio_swing_for_c1(_theme_0) {
  return (_x_1) => {
    return $util_if_lazy($$String_eq(_theme_0, "quip_clash"), run_clo($ui_audio_swing_for_c2()), run_clo($ui_audio_swing_for_c3(_theme_0)));
  }
}
function $ui_audio_swing_for_c2() {
  return (_x_2) => {
    return 14;
  }
}
function $ui_audio_swing_for_c3(_theme_0) {
  return (_x_3) => {
    return $util_if_lazy($$String_eq(_theme_0, "bluffalo"), run_clo($ui_audio_swing_for_c4()), run_clo($ui_audio_swing_for_c5(_theme_0)));
  }
}
function $ui_audio_swing_for_c4() {
  return (_x_4) => {
    return 22;
  }
}
function $ui_audio_swing_for_c5(_theme_0) {
  return (_x_5) => {
    return $util_if_lazy($$String_eq(_theme_0, "flea_market"), run_clo($ui_audio_swing_for_c6()), run_clo($ui_audio_swing_for_c7(_theme_0)));
  }
}
function $ui_audio_swing_for_c6() {
  return (_x_6) => {
    return 26;
  }
}
function $ui_audio_swing_for_c7(_theme_0) {
  return (_x_7) => {
    return $util_if_lazy($$String_eq(_theme_0, "slide_sabotage"), run_clo($ui_audio_swing_for_c8()), run_clo($ui_audio_swing_for_c9(_theme_0)));
  }
}
function $ui_audio_swing_for_c8() {
  return (_x_8) => {
    return 16;
  }
}
function $ui_audio_swing_for_c9(_theme_0) {
  return (_x_9) => {
    return $util_if_lazy($$String_eq(_theme_0, "clue_babble"), run_clo($ui_audio_swing_for_c10()), run_clo($ui_audio_swing_for_c11(_theme_0)));
  }
}
function $ui_audio_swing_for_c10() {
  return (_x_10) => {
    return 12;
  }
}
function $ui_audio_swing_for_c11(_theme_0) {
  return (_x_11) => {
    return $util_if_lazy($$String_eq(_theme_0, "maraton"), run_clo($ui_audio_swing_for_c12()), run_clo($ui_audio_swing_for_c13()));
  }
}
function $ui_audio_swing_for_c12() {
  return (_x_12) => {
    return 10;
  }
}
function $ui_audio_swing_for_c13() {
  return (_x_13) => {
    return 0;
  }
}
function $ui_audio_section_for(_ph_0) {
  const _is_fan_0 = $$util_bool_or_lazy($$String_eq(_ph_0, "scoreboard"), run_clo($ui_audio_section_for_c0(_ph_0)));
  const _is_ten_0 = $$util_bool_or_lazy($$String_eq(_ph_0, "vote"), run_clo($ui_audio_section_for_c1(_ph_0)));
  const _is_show_0 = $$util_bool_or_lazy($$String_eq(_ph_0, "reveal"), run_clo($ui_audio_section_for_c6(_ph_0)));
  const _is_gr_0 = $$util_bool_or_lazy($$String_eq(_ph_0, "lobby"), run_clo($ui_audio_section_for_c9(_ph_0)));
  return $util_pick_str(_is_fan_0, "fanfare", $$util_pick_str(_is_ten_0, "tension", $$util_pick_str(_is_show_0, "showdown", $$util_pick_str(_is_gr_0, "groove", "think"))));
}

function $ui_audio_section_for_c0(_ph_0) {
  return (_x_0) => {
    return $String_eq(_ph_0, "gameover");
  }
}
function $ui_audio_section_for_c1(_ph_0) {
  return (_x_1) => {
    return $util_bool_or_lazy($$String_eq(_ph_0, "guess"), run_clo($ui_audio_section_for_c2(_ph_0)));
  }
}
function $ui_audio_section_for_c2(_ph_0) {
  return (_x_2) => {
    return $util_bool_or_lazy($$String_eq(_ph_0, "steal"), run_clo($ui_audio_section_for_c3(_ph_0)));
  }
}
function $ui_audio_section_for_c3(_ph_0) {
  return (_x_3) => {
    return $util_bool_or_lazy($$String_eq(_ph_0, "awards"), run_clo($ui_audio_section_for_c4(_ph_0)));
  }
}
function $ui_audio_section_for_c4(_ph_0) {
  return (_x_4) => {
    return $util_bool_or_lazy($$String_eq(_ph_0, "bid"), run_clo($ui_audio_section_for_c5(_ph_0)));
  }
}
function $ui_audio_section_for_c5(_ph_0) {
  return (_x_5) => {
    return $String_eq(_ph_0, "assign");
  }
}
function $ui_audio_section_for_c6(_ph_0) {
  return (_x_6) => {
    return $util_bool_or_lazy($$String_eq(_ph_0, "present"), run_clo($ui_audio_section_for_c7(_ph_0)));
  }
}
function $ui_audio_section_for_c7(_ph_0) {
  return (_x_7) => {
    return $util_bool_or_lazy($$String_eq(_ph_0, "boomerang"), run_clo($ui_audio_section_for_c8(_ph_0)));
  }
}
function $ui_audio_section_for_c8(_ph_0) {
  return (_x_8) => {
    return $String_eq(_ph_0, "day_summary");
  }
}
function $ui_audio_section_for_c9(_ph_0) {
  return (_x_9) => {
    return $String_eq(_ph_0, "pick_cat");
  }
}
function $ui_audio_energy_for(_sec_0) {
  return $util_if_lazy($$String_eq(_sec_0, "hurry"), run_clo($ui_audio_energy_for_c0()), run_clo($ui_audio_energy_for_c1(_sec_0)));
}

function $ui_audio_energy_for_c0() {
  return (_x_0) => {
    return 96;
  }
}
function $ui_audio_energy_for_c1(_sec_0) {
  return (_x_1) => {
    return $util_if_lazy($$String_eq(_sec_0, "showdown"), run_clo($ui_audio_energy_for_c2()), run_clo($ui_audio_energy_for_c3(_sec_0)));
  }
}
function $ui_audio_energy_for_c2() {
  return (_x_2) => {
    return 84;
  }
}
function $ui_audio_energy_for_c3(_sec_0) {
  return (_x_3) => {
    return $util_if_lazy($$String_eq(_sec_0, "fanfare"), run_clo($ui_audio_energy_for_c4()), run_clo($ui_audio_energy_for_c5(_sec_0)));
  }
}
function $ui_audio_energy_for_c4() {
  return (_x_4) => {
    return 90;
  }
}
function $ui_audio_energy_for_c5(_sec_0) {
  return (_x_5) => {
    return $util_if_lazy($$String_eq(_sec_0, "tension"), run_clo($ui_audio_energy_for_c6()), run_clo($ui_audio_energy_for_c7(_sec_0)));
  }
}
function $ui_audio_energy_for_c6() {
  return (_x_6) => {
    return 74;
  }
}
function $ui_audio_energy_for_c7(_sec_0) {
  return (_x_7) => {
    return $util_if_lazy($$String_eq(_sec_0, "think"), run_clo($ui_audio_energy_for_c8()), run_clo($ui_audio_energy_for_c9()));
  }
}
function $ui_audio_energy_for_c8() {
  return (_x_8) => {
    return 62;
  }
}
function $ui_audio_energy_for_c9() {
  return (_x_9) => {
    return 56;
  }
}
function $ui_audio_music_bpm_val(_gid_0, _ph_0, _round_0, _timer_ms_0) {
  const _theme_0 = $$util_pick_str($$String_eq(_ph_0, "lobby"), "lobby", $$ui_audio_theme_name(_gid_0));
  const _base_0 = $$ui_audio_base_bpm_for(_theme_0);
  const _hurry_0 = $$Bool_and($$ui_audio_is_timed_interactive(_ph_0), $$Bool_and((_timer_ms_0 > 0), (_timer_ms_0 <= 10000)));
  const _r_boost_0 = $$util_pick_u32((_round_0 >= 3), 4, 0);
  const _x_0 = ((_base_0 + _r_boost_0) >>> 0);
  const _x_1 = $$util_pick_u32(_hurry_0, 16, 0);
  return $util_u32_clamp(((_x_0 + _x_1) >>> 0), 60, 180);
}

function $ui_audio_audio_music_spec(_game_id_0, _phase_0, _round_0, _timer_ms_0, _timer_total_ms_0) {
  const _theme_0 = $$util_pick_str($$String_eq(_phase_0, "lobby"), "lobby", $$ui_audio_theme_name(_game_id_0));
  const _hurry_0 = $$Bool_and($$ui_audio_is_timed_interactive(_phase_0), $$Bool_and((_timer_ms_0 > 0), (_timer_ms_0 <= 10000)));
  const _sec_0 = $$util_pick_str(_hurry_0, "hurry", $$ui_audio_section_for(_phase_0));
  const _bpm_0 = $$ui_audio_music_bpm_val(_game_id_0, _phase_0, _round_0, _timer_ms_0);
  const _energy_0 = $$ui_audio_energy_for(_sec_0);
  const _swing_0 = $$ui_audio_swing_for(_theme_0);
  const _key_shift_0 = $$util_pick_u32(_hurry_0, 2, $$util_pick_u32((_round_0 >= 3), 1, 0));
  return $json_obj({$: "Con", "head": $$json_field_str("theme", _theme_0), "tail": {$: "Con", "head": $$json_field_str("section", _sec_0), "tail": {$: "Con", "head": $$json_field_u32("bpm", _bpm_0), "tail": {$: "Con", "head": $$json_field_u32("energy", _energy_0), "tail": {$: "Con", "head": $$json_field_u32("swing", _swing_0), "tail": {$: "Con", "head": $$json_field_u32("key_shift", _key_shift_0), "tail": {$: "Nil"}}}}}}});
}

function $ui_audio_push_cue_if(_cond_0, _cue_0, _rest_0) {
  if (_cond_0) {
    return {$: "Con", "head": _cue_0, "tail": _rest_0};
  } else {
    return _rest_0;
  }
}

function $ui_audio_reveal_cue_for(_gid_0, _next_v_0) {
  const _outcome_0 = $$json_get_str(_next_v_0, "outcome", "");
  return $util_if_lazy($$String_eq(_gid_0, "quip_clash"), run_clo($ui_audio_reveal_cue_for_c0(_next_v_0)), run_clo($ui_audio_reveal_cue_for_c5(_gid_0,_outcome_0,_next_v_0)));
}

function $ui_audio_reveal_cue_for_c0(_next_v_0) {
  return (_x_0) => {
    return $util_if_lazy($$json_get_bool(_next_v_0, "is_jinx", false), run_clo($ui_audio_reveal_cue_for_c1()), run_clo($ui_audio_reveal_cue_for_c2(_next_v_0)));
  }
}
function $ui_audio_reveal_cue_for_c1() {
  return (_x_1) => {
    return "ignorancia_trombone";
  }
}
function $ui_audio_reveal_cue_for_c2(_next_v_0) {
  return (_x_2) => {
    return $util_if_lazy($$json_get_bool(_next_v_0, "is_sweep", false), run_clo($ui_audio_reveal_cue_for_c3()), run_clo($ui_audio_reveal_cue_for_c4(_next_v_0)));
  }
}
function $ui_audio_reveal_cue_for_c3() {
  return (_x_3) => {
    return "quiplash_fanfare";
  }
}
function $ui_audio_reveal_cue_for_c4(_next_v_0) {
  return (_x_4) => {
    return $util_pick_str($$json_get_bool(_next_v_0, "upset_bonus", false), "tag_in_roar", "quip_slam");
  }
}
function $ui_audio_reveal_cue_for_c5(_gid_0,_outcome_0,_next_v_0) {
  return (_x_5) => {
    return $util_if_lazy($$String_eq(_gid_0, "bluffalo"), run_clo($ui_audio_reveal_cue_for_c6(_next_v_0)), run_clo($ui_audio_reveal_cue_for_c7(_gid_0,_outcome_0,_next_v_0)));
  }
}
function $ui_audio_reveal_cue_for_c6(_next_v_0) {
  return (_x_6) => {
    return $util_pick_str($$json_get_bool(_next_v_0, "all_fooled", false), "bluff_boing", "truth_choir");
  }
}
function $ui_audio_reveal_cue_for_c7(_gid_0,_outcome_0,_next_v_0) {
  return (_x_7) => {
    return $util_if_lazy($$String_eq(_gid_0, "doodle_duel"), run_clo($ui_audio_reveal_cue_for_c8(_next_v_0)), run_clo($ui_audio_reveal_cue_for_c9(_gid_0,_outcome_0,_next_v_0)));
  }
}
function $ui_audio_reveal_cue_for_c8(_next_v_0) {
  return (_x_8) => {
    return $util_pick_str($$json_get_bool(_next_v_0, "underdog_won", false), "tag_in_roar", "wrestling_bell");
  }
}
function $ui_audio_reveal_cue_for_c9(_gid_0,_outcome_0,_next_v_0) {
  return (_x_9) => {
    return $util_if_lazy($$String_eq(_gid_0, "vibe_scale"), run_clo($ui_audio_reveal_cue_for_c10(_next_v_0)), run_clo($ui_audio_reveal_cue_for_c11(_gid_0,_outcome_0)));
  }
}
function $ui_audio_reveal_cue_for_c10(_next_v_0) {
  return (_x_10) => {
    return $util_pick_str($$json_get_bool(_next_v_0, "bullseye_hit", false), "medal_gold", "dial_sweep");
  }
}
function $ui_audio_reveal_cue_for_c11(_gid_0,_outcome_0) {
  return (_x_11) => {
    return $util_if_lazy($$String_eq(_gid_0, "slide_sabotage"), run_clo($ui_audio_reveal_cue_for_c12()), run_clo($ui_audio_reveal_cue_for_c13(_gid_0,_outcome_0)));
  }
}
function $ui_audio_reveal_cue_for_c12() {
  return (_x_12) => {
    return "projector_click";
  }
}
function $ui_audio_reveal_cue_for_c13(_gid_0,_outcome_0) {
  return (_x_13) => {
    return $util_if_lazy($$String_eq(_gid_0, "clue_babble"), run_clo($ui_audio_reveal_cue_for_c14()), run_clo($ui_audio_reveal_cue_for_c15(_gid_0,_outcome_0)));
  }
}
function $ui_audio_reveal_cue_for_c14() {
  return (_x_14) => {
    return "clue_chime";
  }
}
function $ui_audio_reveal_cue_for_c15(_gid_0,_outcome_0) {
  return (_x_15) => {
    return $util_if_lazy($$String_eq(_gid_0, "flea_market"), run_clo($ui_audio_reveal_cue_for_c16()), run_clo($ui_audio_reveal_cue_for_c17(_gid_0,_outcome_0)));
  }
}
function $ui_audio_reveal_cue_for_c16() {
  return (_x_16) => {
    return "gavel_bang";
  }
}
function $ui_audio_reveal_cue_for_c17(_gid_0,_outcome_0) {
  return (_x_17) => {
    return $util_if_lazy($$String_eq(_gid_0, "housemate_chaos"), run_clo($ui_audio_reveal_cue_for_c18()), run_clo($ui_audio_reveal_cue_for_c19(_gid_0,_outcome_0)));
  }
}
function $ui_audio_reveal_cue_for_c18() {
  return (_x_18) => {
    return "boomerang_whoosh";
  }
}
function $ui_audio_reveal_cue_for_c19(_gid_0,_outcome_0) {
  return (_x_19) => {
    return $util_if_lazy($$String_eq(_gid_0, "sort_sprint"), run_clo($ui_audio_reveal_cue_for_c20()), run_clo($ui_audio_reveal_cue_for_c21(_gid_0,_outcome_0)));
  }
}
function $ui_audio_reveal_cue_for_c20() {
  return (_x_20) => {
    return "sort_streak";
  }
}
function $ui_audio_reveal_cue_for_c21(_gid_0,_outcome_0) {
  return (_x_21) => {
    return $util_if_lazy($$String_eq(_gid_0, "chores_from_hell"), run_clo($ui_audio_reveal_cue_for_c22()), run_clo($ui_audio_reveal_cue_for_c23(_gid_0,_outcome_0)));
  }
}
function $ui_audio_reveal_cue_for_c22() {
  return (_x_22) => {
    return "chore_ding";
  }
}
function $ui_audio_reveal_cue_for_c23(_gid_0,_outcome_0) {
  return (_x_23) => {
    return $util_if_lazy($$String_eq(_gid_0, "dream_deck"), run_clo($ui_audio_reveal_cue_for_c24()), run_clo($ui_audio_reveal_cue_for_c25(_gid_0,_outcome_0)));
  }
}
function $ui_audio_reveal_cue_for_c24() {
  return (_x_24) => {
    return "dream_harp";
  }
}
function $ui_audio_reveal_cue_for_c25(_gid_0,_outcome_0) {
  return (_x_25) => {
    return $util_if_lazy($$String_eq(_gid_0, "maraton"), run_clo($ui_audio_reveal_cue_for_c26(_outcome_0)), run_clo($ui_audio_reveal_cue_for_c27()));
  }
}
function $ui_audio_reveal_cue_for_c26(_outcome_0) {
  return (_x_26) => {
    return $util_pick_str($$String_eq(_outcome_0, "ignorancia"), "ignorancia_trombone", $$util_pick_str($$String_eq(_outcome_0, "stolen"), "steal_siren", "maraton_trumpet"));
  }
}
function $ui_audio_reveal_cue_for_c27() {
  return (_x_27) => {
    return "quip_slam";
  }
}
function $ui_audio_phase_cue_for(_prev_gid_0, _gid_0, _prev_ph_0, _ph_0, _next_v_0) {
  const _started_0 = $$Bool_and($$String_eq(_prev_gid_0, "lobby"), $$util_bool_not($$String_eq(_gid_0, "lobby")));
  return $util_if_lazy(_started_0, run_clo($ui_audio_phase_cue_for_c0()), run_clo($ui_audio_phase_cue_for_c1(_gid_0,_ph_0,_next_v_0)));
}

function $ui_audio_phase_cue_for_c0() {
  return (_x_0) => {
    return "game_start_sting";
  }
}
function $ui_audio_phase_cue_for_c1(_gid_0,_ph_0,_next_v_0) {
  return (_x_1) => {
    return $util_if_lazy($$String_eq(_ph_0, "gameover"), run_clo($ui_audio_phase_cue_for_c2()), run_clo($ui_audio_phase_cue_for_c3(_gid_0,_ph_0,_next_v_0)));
  }
}
function $ui_audio_phase_cue_for_c2() {
  return (_x_2) => {
    return "podium_fanfare";
  }
}
function $ui_audio_phase_cue_for_c3(_gid_0,_ph_0,_next_v_0) {
  return (_x_3) => {
    return $util_if_lazy($$String_eq(_ph_0, "scoreboard"), run_clo($ui_audio_phase_cue_for_c4()), run_clo($ui_audio_phase_cue_for_c5(_gid_0,_ph_0,_next_v_0)));
  }
}
function $ui_audio_phase_cue_for_c4() {
  return (_x_4) => {
    return "quiplash_fanfare";
  }
}
function $ui_audio_phase_cue_for_c5(_gid_0,_ph_0,_next_v_0) {
  return (_x_5) => {
    return $util_if_lazy($$String_eq(_ph_0, "steal"), run_clo($ui_audio_phase_cue_for_c6()), run_clo($ui_audio_phase_cue_for_c7(_gid_0,_ph_0,_next_v_0)));
  }
}
function $ui_audio_phase_cue_for_c6() {
  return (_x_6) => {
    return "steal_siren";
  }
}
function $ui_audio_phase_cue_for_c7(_gid_0,_ph_0,_next_v_0) {
  return (_x_7) => {
    const _x_8 = $$String_eq(_ph_0, "boomerang");
    const _x_9 = $$String_eq(_ph_0, "day_summary");
    const _x_10 = $$String_eq(_ph_0, "reveal");
    const _x_11 = (_x_8 || _x_9);
    return $util_if_lazy((_x_10 || _x_11), run_clo($ui_audio_phase_cue_for_c8(_gid_0,_next_v_0)), run_clo($ui_audio_phase_cue_for_c9(_gid_0,_ph_0)));
  }
}
function $ui_audio_phase_cue_for_c8(_gid_0,_next_v_0) {
  return (_x_12) => {
    return $ui_audio_reveal_cue_for(_gid_0, _next_v_0);
  }
}
function $ui_audio_phase_cue_for_c9(_gid_0,_ph_0) {
  return (_x_13) => {
    const _x_14 = $$String_eq(_ph_0, "guess");
    const _x_15 = $$String_eq(_ph_0, "awards");
    const _x_16 = $$String_eq(_ph_0, "vote");
    const _x_17 = (_x_14 || _x_15);
    return $util_if_lazy((_x_16 || _x_17), run_clo($ui_audio_phase_cue_for_c10(_gid_0,_ph_0)), run_clo($ui_audio_phase_cue_for_c11(_gid_0,_ph_0)));
  }
}
function $ui_audio_phase_cue_for_c10(_gid_0,_ph_0) {
  return (_x_18) => {
    return $util_pick_str($$Bool_and($$String_eq(_gid_0, "doodle_duel"), $$String_eq(_ph_0, "vote")), "wrestling_bell", "vote_pop");
  }
}
function $ui_audio_phase_cue_for_c11(_gid_0,_ph_0) {
  return (_x_19) => {
    return $util_if_lazy($$Bool_and($$String_eq(_gid_0, "slide_sabotage"), $$String_eq(_ph_0, "present")), run_clo($ui_audio_phase_cue_for_c12()), run_clo($ui_audio_phase_cue_for_c13(_ph_0)));
  }
}
function $ui_audio_phase_cue_for_c12() {
  return (_x_20) => {
    return "projector_click";
  }
}
function $ui_audio_phase_cue_for_c13(_ph_0) {
  return (_x_21) => {
    return $util_if_lazy($$String_eq(_ph_0, "buzzer"), run_clo($ui_audio_phase_cue_for_c14()), run_clo($ui_audio_phase_cue_for_c15()));
  }
}
function $ui_audio_phase_cue_for_c14() {
  return (_x_22) => {
    return "buzzer_horn";
  }
}
function $ui_audio_phase_cue_for_c15() {
  return (_x_23) => {
    return "";
  }
}
function $ui_audio_audio_transition_cues(_prev_json_0, _next_json_0) {
  return $util_if_lazy($$String_eq(_prev_json_0, _next_json_0), run_clo($ui_audio_audio_transition_cues_c0()), run_clo($ui_audio_audio_transition_cues_c1(_next_json_0,_prev_json_0)));
}

function $ui_audio_audio_transition_cues_c0() {
  return (_x_0) => {
    return "[]";
  }
}
function $ui_audio_audio_transition_cues_c1(_next_json_0,_prev_json_0) {
  return (_x_1) => {
    const _pr_0 = $$json_parse(_prev_json_0);
    const _nr_0 = $$json_parse(_next_json_0);
    const _prev_gid_0 = $$json_get_str(_pr_0, "game_id", "lobby");
    const _gid_0 = $$json_get_str(_nr_0, "game_id", "lobby");
    const _prev_ph_0 = $$json_get_str(_pr_0, "phase", "lobby");
    const _ph_0 = $$json_get_str(_nr_0, "phase", "lobby");
    const _prev_pc_0 = $$util_list_len_u32($$json_get_arr(_pr_0, "players"));
    const _next_pc_0 = $$util_list_len_u32($$json_get_arr(_nr_0, "players"));
    const _pv_0 = $$json_get_obj(_pr_0, "view");
    const _nv_0 = $$json_get_obj(_nr_0, "view");
    const _x_2 = $$util_bool_not($$String_eq(_prev_ph_0, _ph_0));
    const _x_3 = $$util_bool_not($$String_eq(_prev_gid_0, _gid_0));
    const _ph_changed_0 = (_x_2 || _x_3);
    const _pc_up_0 = (_next_pc_0 > _prev_pc_0);
    const _x_4 = $$json_get_u32(_nv_0, "cheers", 0);
    const _x_5 = $$json_get_u32(_pv_0, "cheers", 0);
    const _cheer_up_0 = (_x_4 > _x_5);
    const _x_6 = $$json_get_u32(_nv_0, "groans", 0);
    const _x_7 = $$json_get_u32(_pv_0, "groans", 0);
    const _groan_up_0 = (_x_6 > _x_7);
    const _x_8 = $$json_get_u32(_nv_0, "selfish_count", 0);
    const _x_9 = $$json_get_u32(_pv_0, "selfish_count", 0);
    const _selfish_up_0 = (_x_8 > _x_9);
    const _x_10 = $$json_get_u32(_nv_0, "slide_num", 0);
    const _x_11 = $$json_get_u32(_pv_0, "slide_num", 0);
    const _slide_up_0 = (_x_10 > _x_11);
    const _ph_cue_0 = $$util_pick_str(_ph_changed_0, $$ui_audio_phase_cue_for(_prev_gid_0, _gid_0, _prev_ph_0, _ph_0, _nv_0), "");
    const _c1_0 = $$ui_audio_push_cue_if(_selfish_up_0, "selfish_siren", {$: "Nil"});
    const _c2_0 = $$ui_audio_push_cue_if(_groan_up_0, "crowd_groan", _c1_0);
    const _c3_0 = $$ui_audio_push_cue_if(_cheer_up_0, "crowd_cheer", _c2_0);
    const _c4_0 = $$ui_audio_push_cue_if($$Bool_and($$util_bool_not(_ph_changed_0), _slide_up_0), "projector_click", _c3_0);
    const _c5_0 = $$ui_audio_push_cue_if($$Bool_and(_pc_up_0, $$util_bool_not(_ph_changed_0)), "player_join", _c4_0);
    const _c6_0 = $$ui_audio_push_cue_if($$util_bool_not($$String_is_empty(_ph_cue_0)), _ph_cue_0, _c5_0);
    return $json_str_list(_c6_0);
  }
}
function $ui_audio_audio_action_cue(_kind_0, _ok_0) {
  if (!_ok_0) {
    return "error_bonk";
  } else {
    return $util_if_lazy($$String_eq(_kind_0, "submit"), run_clo($ui_audio_audio_action_cue_c0()), run_clo($ui_audio_audio_action_cue_c1(_kind_0)));
  }
}

function $ui_audio_audio_action_cue_c0() {
  return (_x_0) => {
    return "submit_lock";
  }
}
function $ui_audio_audio_action_cue_c1(_kind_0) {
  return (_x_1) => {
    return $util_if_lazy($$String_eq(_kind_0, "vote"), run_clo($ui_audio_audio_action_cue_c2()), run_clo($ui_audio_audio_action_cue_c3(_kind_0)));
  }
}
function $ui_audio_audio_action_cue_c2() {
  return (_x_2) => {
    return "vote_pop";
  }
}
function $ui_audio_audio_action_cue_c3(_kind_0) {
  return (_x_3) => {
    return $util_if_lazy($$String_eq(_kind_0, "like"), run_clo($ui_audio_audio_action_cue_c4()), run_clo($ui_audio_audio_action_cue_c5(_kind_0)));
  }
}
function $ui_audio_audio_action_cue_c4() {
  return (_x_4) => {
    return "clue_chime";
  }
}
function $ui_audio_audio_action_cue_c5(_kind_0) {
  return (_x_5) => {
    return $util_if_lazy($$String_eq(_kind_0, "safety_quip"), run_clo($ui_audio_audio_action_cue_c6()), run_clo($ui_audio_audio_action_cue_c7(_kind_0)));
  }
}
function $ui_audio_audio_action_cue_c6() {
  return (_x_6) => {
    return "bluff_boing";
  }
}
function $ui_audio_audio_action_cue_c7(_kind_0) {
  return (_x_7) => {
    return $util_if_lazy($$String_eq(_kind_0, "lie_for_me"), run_clo($ui_audio_audio_action_cue_c8()), run_clo($ui_audio_audio_action_cue_c9(_kind_0)));
  }
}
function $ui_audio_audio_action_cue_c8() {
  return (_x_8) => {
    return "bluff_boing";
  }
}
function $ui_audio_audio_action_cue_c9(_kind_0) {
  return (_x_9) => {
    return $util_if_lazy($$String_eq(_kind_0, "tag_in"), run_clo($ui_audio_audio_action_cue_c10()), run_clo($ui_audio_audio_action_cue_c11(_kind_0)));
  }
}
function $ui_audio_audio_action_cue_c10() {
  return (_x_10) => {
    return "tag_in_roar";
  }
}
function $ui_audio_audio_action_cue_c11(_kind_0) {
  return (_x_11) => {
    return $util_if_lazy($$String_eq(_kind_0, "swap"), run_clo($ui_audio_audio_action_cue_c12()), run_clo($ui_audio_audio_action_cue_c13(_kind_0)));
  }
}
function $ui_audio_audio_action_cue_c12() {
  return (_x_12) => {
    return "boomerang_whoosh";
  }
}
function $ui_audio_audio_action_cue_c13(_kind_0) {
  return (_x_13) => {
    return $util_if_lazy($$String_eq(_kind_0, "refresh_bank"), run_clo($ui_audio_audio_action_cue_c14()), run_clo($ui_audio_audio_action_cue_c15(_kind_0)));
  }
}
function $ui_audio_audio_action_cue_c14() {
  return (_x_14) => {
    return "projector_click";
  }
}
function $ui_audio_audio_action_cue_c15(_kind_0) {
  return (_x_15) => {
    return $util_if_lazy($$String_eq(_kind_0, "next_slide"), run_clo($ui_audio_audio_action_cue_c16()), run_clo($ui_audio_audio_action_cue_c17(_kind_0)));
  }
}
function $ui_audio_audio_action_cue_c16() {
  return (_x_16) => {
    return "projector_click";
  }
}
function $ui_audio_audio_action_cue_c17(_kind_0) {
  return (_x_17) => {
    return $util_if_lazy($$String_eq(_kind_0, "save_pack"), run_clo($ui_audio_audio_action_cue_c18()), run_clo($ui_audio_audio_action_cue_c19(_kind_0)));
  }
}
function $ui_audio_audio_action_cue_c18() {
  return (_x_18) => {
    return "chore_ding";
  }
}
function $ui_audio_audio_action_cue_c19(_kind_0) {
  return (_x_19) => {
    return $util_if_lazy($$String_eq(_kind_0, "start_game"), run_clo($ui_audio_audio_action_cue_c20()), run_clo($ui_audio_audio_action_cue_c21(_kind_0)));
  }
}
function $ui_audio_audio_action_cue_c20() {
  return (_x_20) => {
    return "game_start_sting";
  }
}
function $ui_audio_audio_action_cue_c21(_kind_0) {
  return (_x_21) => {
    return $util_if_lazy($$String_eq(_kind_0, "select_game"), run_clo($ui_audio_audio_action_cue_c22()), run_clo($ui_audio_audio_action_cue_c23()));
  }
}
function $ui_audio_audio_action_cue_c22() {
  return (_x_22) => {
    return "ui_tick";
  }
}
function $ui_audio_audio_action_cue_c23() {
  return (_x_23) => {
    return "ui_tap";
  }
}
function $ui_custom_timer_mode_factor_pct(_mode_0) {
  const _lm_0 = $$String_to_lower($$String_trim(_mode_0));
  return $util_if_lazy($$String_eq(_lm_0, "relaxed"), run_clo($ui_custom_timer_mode_factor_pct_c0()), run_clo($ui_custom_timer_mode_factor_pct_c1(_lm_0)));
}

function $ui_custom_timer_mode_factor_pct_c0() {
  return (_x_0) => {
    return 150;
  }
}
function $ui_custom_timer_mode_factor_pct_c1(_lm_0) {
  return (_x_1) => {
    return $util_pick_u32($$String_eq(_lm_0, "turbo"), 65, 100);
  }
}
function $ui_custom_is_non_lobby_gid(_g_0) {
  if (_g_0.$ === "G_Lobby") {
    return false;
  } else {
    return true;
  }
}

function $ui_custom_is_valid_custom_game(_gid_0) {
  return $ui_custom_is_non_lobby_gid($$types_game_id_from_str($$String_to_lower($$String_trim(_gid_0))));
}

function $ui_custom_count_valid_custom_items($0, $1) {
  for (;;) {
    {
      const _xs_0 = $0;
      const _acc_0 = $1;
      if (_xs_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _j_0 = _xs_0["head"];
        const _t_0 = _xs_0["tail"];
        const _en_0 = $$String_trim($$json_get_str(_j_0, "en", ""));
        const _es_0 = $$String_trim($$json_get_str(_j_0, "es", ""));
        const _x_0 = $$util_bool_not($$String_is_empty(_en_0));
        const _x_1 = $$util_bool_not($$String_is_empty(_es_0));
        const _ok_0 = (_x_0 || _x_1);
        $0 = _t_0;
        $1 = $$util_pick_u32(_ok_0, ((_acc_0 + 1) >>> 0), _acc_0);
        continue;
      }
    }
  }
}

function $ui_custom_validate_custom_pack_json(_raw_0) {
  const _j_0 = $$json_parse(_raw_0);
  const _gid_0 = $$json_get_str(_j_0, "game_id", "");
  const _t_en_0 = $$String_trim($$json_get_str(_j_0, "title_en", ""));
  const _t_es_0 = $$String_trim($$json_get_str(_j_0, "title_es", ""));
  const _icnt_0 = $$ui_custom_count_valid_custom_items($$json_get_arr(_j_0, "items"), 0);
  return $util_if_lazy($$util_bool_not($$json_is_ok(_j_0)), run_clo($ui_custom_validate_custom_pack_json_c0()), run_clo($ui_custom_validate_custom_pack_json_c1(_gid_0,_t_es_0,_t_en_0,_icnt_0)));
}

function $ui_custom_validate_custom_pack_json_c0() {
  return (_x_0) => {
    return $json_obj({$: "Con", "head": $$json_field_bool("ok", false), "tail": {$: "Con", "head": $$json_field_str("error", "bad_json"), "tail": {$: "Con", "head": $$json_field_u32("item_count", 0), "tail": {$: "Nil"}}}});
  }
}
function $ui_custom_validate_custom_pack_json_c1(_gid_0,_t_es_0,_t_en_0,_icnt_0) {
  return (_x_1) => {
    return $util_if_lazy($$util_bool_not($$ui_custom_is_valid_custom_game(_gid_0)), run_clo($ui_custom_validate_custom_pack_json_c2()), run_clo($ui_custom_validate_custom_pack_json_c3(_t_es_0,_t_en_0,_icnt_0)));
  }
}
function $ui_custom_validate_custom_pack_json_c2() {
  return (_x_2) => {
    return $json_obj({$: "Con", "head": $$json_field_bool("ok", false), "tail": {$: "Con", "head": $$json_field_str("error", "bad_game"), "tail": {$: "Con", "head": $$json_field_u32("item_count", 0), "tail": {$: "Nil"}}}});
  }
}
function $ui_custom_validate_custom_pack_json_c3(_t_es_0,_t_en_0,_icnt_0) {
  return (_x_3) => {
    return $util_if_lazy($$Bool_and($$String_is_empty(_t_en_0), $$String_is_empty(_t_es_0)), run_clo($ui_custom_validate_custom_pack_json_c4()), run_clo($ui_custom_validate_custom_pack_json_c5(_icnt_0)));
  }
}
function $ui_custom_validate_custom_pack_json_c4() {
  return (_x_4) => {
    return $json_obj({$: "Con", "head": $$json_field_bool("ok", false), "tail": {$: "Con", "head": $$json_field_str("error", "empty_title"), "tail": {$: "Con", "head": $$json_field_u32("item_count", 0), "tail": {$: "Nil"}}}});
  }
}
function $ui_custom_validate_custom_pack_json_c5(_icnt_0) {
  return (_x_5) => {
    return $util_if_lazy((_icnt_0 === 0), run_clo($ui_custom_validate_custom_pack_json_c6()), run_clo($ui_custom_validate_custom_pack_json_c7(_icnt_0)));
  }
}
function $ui_custom_validate_custom_pack_json_c6() {
  return (_x_6) => {
    return $json_obj({$: "Con", "head": $$json_field_bool("ok", false), "tail": {$: "Con", "head": $$json_field_str("error", "empty_items"), "tail": {$: "Con", "head": $$json_field_u32("item_count", 0), "tail": {$: "Nil"}}}});
  }
}
function $ui_custom_validate_custom_pack_json_c7(_icnt_0) {
  return (_x_7) => {
    return $util_if_lazy((_icnt_0 > 120), run_clo($ui_custom_validate_custom_pack_json_c8(_icnt_0)), run_clo($ui_custom_validate_custom_pack_json_c9(_icnt_0)));
  }
}
function $ui_custom_validate_custom_pack_json_c8(_icnt_0) {
  return (_x_8) => {
    return $json_obj({$: "Con", "head": $$json_field_bool("ok", false), "tail": {$: "Con", "head": $$json_field_str("error", "too_many_items"), "tail": {$: "Con", "head": $$json_field_u32("item_count", _icnt_0), "tail": {$: "Nil"}}}});
  }
}
function $ui_custom_validate_custom_pack_json_c9(_icnt_0) {
  return (_x_9) => {
    return $json_obj({$: "Con", "head": $$json_field_bool("ok", true), "tail": {$: "Con", "head": $$json_field_str("error", ""), "tail": {$: "Con", "head": $$json_field_u32("item_count", _icnt_0), "tail": {$: "Nil"}}}});
  }
}
function $ui_custom_validate_last_lash_ballot(_gold_0, _silver_0, _bronze_0, _max_medals_0) {
  const _hg_0 = $$util_bool_not($$String_is_empty(_gold_0));
  const _hs_0 = $$util_bool_not($$String_is_empty(_silver_0));
  const _hb_0 = $$util_bool_not($$String_is_empty(_bronze_0));
  const _dup_gs_0 = $$Bool_and(_hs_0, $$String_eq(_gold_0, _silver_0));
  const _dup_gb_0 = $$Bool_and(_hb_0, $$String_eq(_gold_0, _bronze_0));
  const _dup_sb_0 = $$Bool_and($$Bool_and(_hs_0, _hb_0), $$String_eq(_silver_0, _bronze_0));
  const _too_many_s_0 = $$Bool_and(_hs_0, (_max_medals_0 < 2));
  const _too_many_b_0 = $$Bool_and(_hb_0, (_max_medals_0 < 3));
  return $Bool_and(_hg_0, $$Bool_and($$util_bool_not(_dup_gs_0), $$Bool_and($$util_bool_not(_dup_gb_0), $$Bool_and($$util_bool_not(_dup_sb_0), $$Bool_and($$util_bool_not(_too_many_s_0), $$util_bool_not(_too_many_b_0))))));
}

function $ui_spiral_bool_and_lazy(_b_0, _rest_0) {
  if (_b_0) {
    return run_tail(_rest_0, {$: "Unit"});
  } else {
    return false;
  }
}

function $ui_spiral_clue_spiral_slot_count() {
  return 18;
}

function $ui_spiral_slot_x_pm(_i_0) {
  return TAB_2[Math.min(_i_0, 18)];
}

function $ui_spiral_slot_y_pm(_i_0) {
  return TAB_3[Math.min(_i_0, 18)];
}

function $ui_spiral_slot_rot_str(_i_0) {
  if (_i_0 == 0) {
    return "0";
  } else if ((_i_0 & 31) == 0) {
    return "0";
  } else if (_i_0 == 16) {
    return "4";
  } else if ((_i_0 & 31) == 16) {
    return "0";
  } else if (_i_0 == 8) {
    return "5";
  } else if ((_i_0 & 15) == 8) {
    return "0";
  } else if (_i_0 == 4) {
    return "2";
  } else if ((_i_0 & 15) == 4) {
    return "0";
  } else if (_i_0 == 12) {
    return "5";
  } else if ((_i_0 & 15) == 12) {
    return "0";
  } else if (_i_0 == 2) {
    return "6";
  } else if ((_i_0 & 15) == 2) {
    return "0";
  } else if (_i_0 == 10) {
    return "3";
  } else if ((_i_0 & 15) == 10) {
    return "0";
  } else if (_i_0 == 6) {
    return "-6";
  } else if ((_i_0 & 15) == 6) {
    return "0";
  } else if (_i_0 == 14) {
    return "-4";
  } else if ((_i_0 & 15) == 14) {
    return "0";
  } else if (_i_0 == 1) {
    return "4";
  } else if ((_i_0 & 31) == 1) {
    return "0";
  } else if (_i_0 == 17) {
    return "-2";
  } else if ((_i_0 & 31) == 17) {
    return "0";
  } else if (_i_0 == 9) {
    return "-5";
  } else if ((_i_0 & 15) == 9) {
    return "0";
  } else if (_i_0 == 5) {
    return "4";
  } else if ((_i_0 & 15) == 5) {
    return "0";
  } else if (_i_0 == 13) {
    return "-5";
  } else if ((_i_0 & 15) == 13) {
    return "0";
  } else if (_i_0 == 3) {
    return "-4";
  } else if ((_i_0 & 15) == 3) {
    return "0";
  } else if (_i_0 == 11) {
    return "-3";
  } else if ((_i_0 & 15) == 11) {
    return "0";
  } else if (_i_0 == 7) {
    return "-4";
  } else if ((_i_0 & 15) == 7) {
    return "0";
  } else if (_i_0 == 15) {
    return "0";
  } else {
    return "0";
  }
}

function $ui_spiral_slot_scale(_i_0) {
  return TAB_4[Math.min(_i_0, 18)];
}

function $ui_spiral_slot_ring(_i_0) {
  return TAB_5[Math.min(_i_0, 18)];
}

function $ui_spiral_slot_in_bounds(_i_0) {
  const _x_0 = $$ui_spiral_slot_x_pm(_i_0);
  const _y_0 = $$ui_spiral_slot_y_pm(_i_0);
  const _sc_0 = $$ui_spiral_slot_scale(_i_0);
  const _rg_0 = $$ui_spiral_slot_ring(_i_0);
  const _x_ok_0 = $$Bool_and((_x_0 >= 105), (_x_0 <= 895));
  const _y_ok_0 = $$Bool_and((_y_0 >= 100), (_y_0 <= 900));
  const _sc_ok_0 = $$Bool_and((_sc_0 >= 82), (_sc_0 <= 100));
  const _rg_ok_0 = $$Bool_and((_rg_0 >= 0), (_rg_0 <= 3));
  return $Bool_and($$Bool_and(_x_ok_0, _y_ok_0), $$Bool_and(_sc_ok_0, _rg_ok_0));
}

function $ui_spiral_slot_clears_hub(_i_0) {
  const _x_0 = $$ui_spiral_slot_x_pm(_i_0);
  const _y_0 = $$ui_spiral_slot_y_pm(_i_0);
  const _x_1 = (_x_0 < 385);
  const _x_2 = (_x_0 > 615);
  const _x_3 = (_y_0 < 305);
  const _x_4 = (_y_0 > 495);
  const _x_5 = (_x_1 || _x_2);
  const _x_6 = (_x_3 || _x_4);
  const _outside_0 = (_x_5 || _x_6);
  const _x_7 = (_i_0 === 0);
  return (_x_7 || _outside_0);
}

function $ui_spiral_all_slots_valid_go(_fuel_0, _i_0) {
  if (_fuel_0 == 0) {
    return true;
  } else {
    const _p_0 = (_fuel_0 - 1);
    return $ui_spiral_bool_and_lazy($$ui_spiral_slot_in_bounds(_i_0), run_clo($ui_spiral_all_slots_valid_go_c0(_p_0,_i_0)));
  }
}

function $ui_spiral_all_slots_valid_go_c0(_p_0,_i_0) {
  return (_x_0) => {
    return $ui_spiral_all_slots_valid_go(_p_0, ((_i_0 + 1) >>> 0));
  }
}
function $ui_spiral_all_slots_valid() {
  return $ui_spiral_all_slots_valid_go(18, 0);
}

function $ui_spiral_all_slots_clear_hub_go(_fuel_0, _i_0) {
  if (_fuel_0 == 0) {
    return true;
  } else {
    const _p_0 = (_fuel_0 - 1);
    return $ui_spiral_bool_and_lazy($$ui_spiral_slot_clears_hub(_i_0), run_clo($ui_spiral_all_slots_clear_hub_go_c0(_p_0,_i_0)));
  }
}

function $ui_spiral_all_slots_clear_hub_go_c0(_p_0,_i_0) {
  return (_x_0) => {
    return $ui_spiral_all_slots_clear_hub_go(_p_0, ((_i_0 + 1) >>> 0));
  }
}
function $ui_spiral_all_slots_clear_hub() {
  return $ui_spiral_all_slots_clear_hub_go(18, 0);
}

function $ui_spiral_sum_y_range($0, $1, $2) {
  for (;;) {
    {
      const _fuel_0 = $0;
      const _i_0 = $1;
      const _acc_0 = $2;
      if (_fuel_0 == 0) {
        return _acc_0;
      } else {
        const _p_0 = (_fuel_0 - 1);
        const _x_0 = $$ui_spiral_slot_y_pm(_i_0);
        $0 = _p_0;
        $1 = ((_i_0 + 1) >>> 0);
        $2 = ((_acc_0 + _x_0) >>> 0);
        continue;
      }
    }
  }
}

function $ui_spiral_outer_descends_below_inner() {
  const _x_0 = $$ui_spiral_sum_y_range(6, 12, 0);
  const _x_1 = $$ui_spiral_sum_y_range(6, 0, 0);
  return (_x_0 > _x_1);
}

function $ui_spiral_slot_json(_i_0) {
  const _x_0 = $$U32_show($$ui_spiral_slot_ring(_i_0));
  const _x_1 = (_x_0 + "}");
  const _x_2 = $$U32_show($$ui_spiral_slot_scale(_i_0));
  const _x_3 = (",\"ring\":" + _x_1);
  const _x_4 = (_x_2 + _x_3);
  const _x_5 = $$ui_spiral_slot_rot_str(_i_0);
  const _x_6 = (",\"scale\":" + _x_4);
  const _x_7 = (_x_5 + _x_6);
  const _x_8 = $$U32_show($$ui_spiral_slot_y_pm(_i_0));
  const _x_9 = (",\"rot\":" + _x_7);
  const _x_10 = (_x_8 + _x_9);
  const _x_11 = $$U32_show($$ui_spiral_slot_x_pm(_i_0));
  const _x_12 = (",\"y_pm\":" + _x_10);
  const _x_13 = (_x_11 + _x_12);
  const _x_14 = $$U32_show(_i_0);
  const _x_15 = (",\"x_pm\":" + _x_13);
  const _x_16 = (_x_14 + _x_15);
  return ("{\"slot\":" + _x_16);
}

function $ui_spiral_clue_spiral_layout_go($0, $1, $2) {
  for (;;) {
    {
      const _fuel_0 = $0;
      const _i_0 = $1;
      const _acc_0 = $2;
      if (_fuel_0 == 0) {
        return _acc_0;
      } else {
        const _p_0 = (_fuel_0 - 1);
        const _item_0 = $$ui_spiral_slot_json(_i_0);
        const _x_0 = ("," + _item_0);
        const _next_acc_0 = $$util_pick_str((_i_0 === 0), _item_0, (_acc_0 + _x_0));
        $0 = _p_0;
        $1 = ((_i_0 + 1) >>> 0);
        $2 = _next_acc_0;
        continue;
      }
    }
  }
}

function $ui_spiral_clue_spiral_layout(_clue_count_0, _guess_count_0) {
  const _x_0 = $$util_u32_min(_clue_count_0, 18);
  const _x_1 = $$util_u32_min(_guess_count_0, 18);
  const _total_0 = $$util_u32_min(18, ((_x_0 + _x_1) >>> 0));
  return $util_if_lazy((_total_0 === 0), run_clo($ui_spiral_clue_spiral_layout_c0()), run_clo($ui_spiral_clue_spiral_layout_c1(_total_0)));
}

function $ui_spiral_clue_spiral_layout_c0() {
  return (_x_2) => {
    return "[]";
  }
}
function $ui_spiral_clue_spiral_layout_c1(_total_0) {
  return (_x_3) => {
    const _x_4 = $$ui_spiral_clue_spiral_layout_go((_total_0 ), 0, "");
    const _x_5 = (_x_4 + "]");
    return ("[" + _x_5);
  }
}
function $ui_palette_bool_and_lazy(_b_0, _rest_0) {
  if (_b_0) {
    return run_tail(_rest_0, {$: "Unit"});
  } else {
    return false;
  }
}

function $ui_palette_srgb_knot(_k_0) {
  return TAB_6[Math.min(_k_0, 16)];
}

function $ui_palette_srgb_lin_bucket(_c_0, _is_top_0) {
  if (_is_top_0) {
    const _rem_0 = ((_c_0 - 240) >>> 0);
    const _x_0 = ((10000 - 8714) >>> 0);
    const _x_1 = (Math.imul(_x_0, _rem_0) >>> 0);
    const _x_2 = (15 === 0 ? 0 : (_x_1 / 15) >>> 0);
    return ((8714 + _x_2) >>> 0);
  } else {
    const _k_0 = (16 === 0 ? 0 : (_c_0 / 16) >>> 0);
    const _rem_1 = (16 === 0 ? _c_0 : _c_0 % 16);
    const _lo_0 = $$ui_palette_srgb_knot(_k_0);
    const _hi_0 = $$ui_palette_srgb_knot(((_k_0 + 1) >>> 0));
    const _x_3 = ((_hi_0 - _lo_0) >>> 0);
    const _x_4 = (Math.imul(_x_3, _rem_1) >>> 0);
    const _x_5 = (16 === 0 ? 0 : (_x_4 / 16) >>> 0);
    return ((_lo_0 + _x_5) >>> 0);
  }
}

function $ui_palette_srgb_lin_10000(_c_0) {
  const _cc_0 = $$util_u32_min(_c_0, 255);
  return $ui_palette_srgb_lin_bucket(_cc_0, (_cc_0 >= 240));
}

function $ui_palette_rel_lum_10000(_r_0, _g_0, _b_0) {
  const _x_0 = $$ui_palette_srgb_lin_10000(_r_0);
  const _r_term_0 = (Math.imul(2126, _x_0) >>> 0);
  const _x_1 = $$ui_palette_srgb_lin_10000(_g_0);
  const _g_term_0 = (Math.imul(7152, _x_1) >>> 0);
  const _x_2 = $$ui_palette_srgb_lin_10000(_b_0);
  const _b_term_0 = (Math.imul(722, _x_2) >>> 0);
  const _x_3 = ((_r_term_0 + _g_term_0) >>> 0);
  const _x_4 = ((_x_3 + _b_term_0) >>> 0);
  return (10000 === 0 ? 0 : (_x_4 / 10000) >>> 0);
}

function $ui_palette_contrast_ratio_x100(_r1_0, _g1_0, _b1_0, _r2_0, _g2_0, _b2_0) {
  const _l1_0 = $$ui_palette_rel_lum_10000(_r1_0, _g1_0, _b1_0);
  const _l2_0 = $$ui_palette_rel_lum_10000(_r2_0, _g2_0, _b2_0);
  const _hi_0 = $$util_u32_max(_l1_0, _l2_0);
  const _lo_0 = $$util_u32_min(_l1_0, _l2_0);
  const _x_0 = ((_hi_0 + 500) >>> 0);
  const _x_1 = (Math.imul(_x_0, 100) >>> 0);
  const _x_2 = ((_lo_0 + 500) >>> 0);
  return (_x_2 === 0 ? 0 : (_x_1 / _x_2) >>> 0);
}

function $ui_palette_contrast_rgb(_a_0, _b_0) {
  const _r1_0 = _a_0["r"];
  const _g1_0 = _a_0["g"];
  const _b1_0 = _a_0["b"];
  const _r2_0 = _b_0["r"];
  const _g2_0 = _b_0["g"];
  const _b2_0 = _b_0["b"];
  return $ui_palette_contrast_ratio_x100(_r1_0, _g1_0, _b1_0, _r2_0, _g2_0, _b2_0);
}

function $ui_palette_hex_byte(_n_0) {
  const _cc_0 = $$util_u32_min(_n_0, 255);
  const _x_0 = (4 >= 32 ? 0 : (_cc_0 >>> 4) >>> 0);
  const _hi_0 = $$json_hex_digit(((_x_0 & 15) >>> 0));
  const _lo_0 = $$json_hex_digit(((_cc_0 & 15) >>> 0));
  return (_hi_0 + (_lo_0 + ""));
}

function $ui_palette_rgb_hex(_c_0) {
  const _r_0 = _c_0["r"];
  const _g_0 = _c_0["g"];
  const _b_0 = _c_0["b"];
  const _x_0 = $$ui_palette_hex_byte(_g_0);
  const _x_1 = $$ui_palette_hex_byte(_b_0);
  const _x_2 = $$ui_palette_hex_byte(_r_0);
  const _x_3 = (_x_0 + _x_1);
  const _x_4 = (_x_2 + _x_3);
  return ("#" + _x_4);
}

function $ui_palette_shared_topbar_bg() {
  return {$: "RGBColor", "r": 14, "g": 18, "b": 34};
}

function $ui_palette_shared_topbar_ink() {
  return {$: "RGBColor", "r": 244, "g": 241, "b": 234};
}

function $ui_palette_shared_disabled_bg() {
  return {$: "RGBColor", "r": 43, "g": 50, "b": 72};
}

function $ui_palette_shared_disabled_ink() {
  return {$: "RGBColor", "r": 226, "g": 232, "b": 240};
}

function $ui_palette_palette_for_world(_idx_0) {
  if (_idx_0 == 1) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 251, "g": 248, "b": 241}, "plaque_ink": {$: "RGBColor", "r": 20, "g": 17, "b": 38}, "prompt_bg": {$: "RGBColor", "r": 16, "g": 25, "b": 66}, "prompt_ink": {$: "RGBColor", "r": 251, "g": 248, "b": 241}, "accent_bg": {$: "RGBColor", "r": 250, "g": 204, "b": 21}, "accent_ink": {$: "RGBColor", "r": 20, "g": 17, "b": 38}, "muted_ink": {$: "RGBColor", "r": 68, "g": 62, "b": 96}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if ((_idx_0 & 15) == 1) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "plaque_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_bg": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_ink": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "accent_bg": {$: "RGBColor", "r": 250, "g": 204, "b": 21}, "accent_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "muted_ink": {$: "RGBColor", "r": 74, "g": 69, "b": 92}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if (_idx_0 == 9) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 248, "g": 250, "b": 252}, "plaque_ink": {$: "RGBColor", "r": 17, "g": 16, "b": 15}, "prompt_bg": {$: "RGBColor", "r": 20, "g": 23, "b": 32}, "prompt_ink": {$: "RGBColor", "r": 244, "g": 241, "b": 234}, "accent_bg": {$: "RGBColor", "r": 250, "g": 204, "b": 21}, "accent_ink": {$: "RGBColor", "r": 17, "g": 16, "b": 15}, "muted_ink": {$: "RGBColor", "r": 71, "g": 85, "b": 105}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if ((_idx_0 & 15) == 9) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "plaque_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_bg": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_ink": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "accent_bg": {$: "RGBColor", "r": 250, "g": 204, "b": 21}, "accent_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "muted_ink": {$: "RGBColor", "r": 74, "g": 69, "b": 92}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if (_idx_0 == 5) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 248, "g": 250, "b": 252}, "plaque_ink": {$: "RGBColor", "r": 15, "g": 23, "b": 42}, "prompt_bg": {$: "RGBColor", "r": 18, "g": 30, "b": 59}, "prompt_ink": {$: "RGBColor", "r": 248, "g": 250, "b": 252}, "accent_bg": {$: "RGBColor", "r": 253, "g": 164, "b": 175}, "accent_ink": {$: "RGBColor", "r": 15, "g": 23, "b": 42}, "muted_ink": {$: "RGBColor", "r": 71, "g": 85, "b": 105}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if ((_idx_0 & 7) == 5) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "plaque_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_bg": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_ink": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "accent_bg": {$: "RGBColor", "r": 250, "g": 204, "b": 21}, "accent_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "muted_ink": {$: "RGBColor", "r": 74, "g": 69, "b": 92}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if (_idx_0 == 3) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 248, "g": 250, "b": 252}, "plaque_ink": {$: "RGBColor", "r": 14, "g": 23, "b": 56}, "prompt_bg": {$: "RGBColor", "r": 14, "g": 23, "b": 56}, "prompt_ink": {$: "RGBColor", "r": 248, "g": 250, "b": 252}, "accent_bg": {$: "RGBColor", "r": 34, "g": 211, "b": 238}, "accent_ink": {$: "RGBColor", "r": 14, "g": 23, "b": 56}, "muted_ink": {$: "RGBColor", "r": 58, "g": 72, "b": 102}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if ((_idx_0 & 15) == 3) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "plaque_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_bg": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_ink": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "accent_bg": {$: "RGBColor", "r": 250, "g": 204, "b": 21}, "accent_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "muted_ink": {$: "RGBColor", "r": 74, "g": 69, "b": 92}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if (_idx_0 == 11) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 245, "g": 236, "b": 216}, "plaque_ink": {$: "RGBColor", "r": 23, "g": 18, "b": 48}, "prompt_bg": {$: "RGBColor", "r": 23, "g": 18, "b": 48}, "prompt_ink": {$: "RGBColor", "r": 245, "g": 236, "b": 216}, "accent_bg": {$: "RGBColor", "r": 245, "g": 201, "b": 107}, "accent_ink": {$: "RGBColor", "r": 23, "g": 18, "b": 48}, "muted_ink": {$: "RGBColor", "r": 80, "g": 70, "b": 104}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if ((_idx_0 & 15) == 11) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "plaque_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_bg": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_ink": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "accent_bg": {$: "RGBColor", "r": 250, "g": 204, "b": 21}, "accent_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "muted_ink": {$: "RGBColor", "r": 74, "g": 69, "b": 92}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if (_idx_0 == 7) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 255, "g": 251, "b": 235}, "plaque_ink": {$: "RGBColor", "r": 31, "g": 22, "b": 13}, "prompt_bg": {$: "RGBColor", "r": 56, "g": 16, "b": 28}, "prompt_ink": {$: "RGBColor", "r": 255, "g": 251, "b": 235}, "accent_bg": {$: "RGBColor", "r": 245, "g": 197, "b": 66}, "accent_ink": {$: "RGBColor", "r": 31, "g": 22, "b": 13}, "muted_ink": {$: "RGBColor", "r": 92, "g": 70, "b": 54}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if ((_idx_0 & 7) == 7) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "plaque_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_bg": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_ink": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "accent_bg": {$: "RGBColor", "r": 250, "g": 204, "b": 21}, "accent_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "muted_ink": {$: "RGBColor", "r": 74, "g": 69, "b": 92}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if (_idx_0 == 2) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 255, "g": 249, "b": 236}, "plaque_ink": {$: "RGBColor", "r": 26, "g": 18, "b": 11}, "prompt_bg": {$: "RGBColor", "r": 36, "g": 18, "b": 8}, "prompt_ink": {$: "RGBColor", "r": 255, "g": 249, "b": 236}, "accent_bg": {$: "RGBColor", "r": 245, "g": 158, "b": 11}, "accent_ink": {$: "RGBColor", "r": 26, "g": 18, "b": 11}, "muted_ink": {$: "RGBColor", "r": 92, "g": 70, "b": 48}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if ((_idx_0 & 15) == 2) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "plaque_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_bg": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_ink": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "accent_bg": {$: "RGBColor", "r": 250, "g": 204, "b": 21}, "accent_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "muted_ink": {$: "RGBColor", "r": 74, "g": 69, "b": 92}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if (_idx_0 == 10) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 254, "g": 249, "b": 239}, "plaque_ink": {$: "RGBColor", "r": 28, "g": 6, "b": 5}, "prompt_bg": {$: "RGBColor", "r": 15, "g": 47, "b": 47}, "prompt_ink": {$: "RGBColor", "r": 254, "g": 249, "b": 239}, "accent_bg": {$: "RGBColor", "r": 94, "g": 234, "b": 212}, "accent_ink": {$: "RGBColor", "r": 28, "g": 6, "b": 5}, "muted_ink": {$: "RGBColor", "r": 94, "g": 64, "b": 60}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if ((_idx_0 & 15) == 10) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "plaque_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_bg": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_ink": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "accent_bg": {$: "RGBColor", "r": 250, "g": 204, "b": 21}, "accent_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "muted_ink": {$: "RGBColor", "r": 74, "g": 69, "b": 92}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if (_idx_0 == 6) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 255, "g": 251, "b": 235}, "plaque_ink": {$: "RGBColor", "r": 28, "g": 25, "b": 23}, "prompt_bg": {$: "RGBColor", "r": 11, "g": 44, "b": 52}, "prompt_ink": {$: "RGBColor", "r": 255, "g": 251, "b": 235}, "accent_bg": {$: "RGBColor", "r": 45, "g": 212, "b": 191}, "accent_ink": {$: "RGBColor", "r": 17, "g": 24, "b": 28}, "muted_ink": {$: "RGBColor", "r": 82, "g": 74, "b": 64}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if ((_idx_0 & 7) == 6) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "plaque_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_bg": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_ink": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "accent_bg": {$: "RGBColor", "r": 250, "g": 204, "b": 21}, "accent_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "muted_ink": {$: "RGBColor", "r": 74, "g": 69, "b": 92}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if (_idx_0 == 4) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 244, "g": 241, "b": 234}, "plaque_ink": {$: "RGBColor", "r": 19, "g": 51, "b": 48}, "prompt_bg": {$: "RGBColor", "r": 19, "g": 51, "b": 48}, "prompt_ink": {$: "RGBColor", "r": 244, "g": 241, "b": 234}, "accent_bg": {$: "RGBColor", "r": 34, "g": 211, "b": 238}, "accent_ink": {$: "RGBColor", "r": 16, "g": 32, "b": 36}, "muted_ink": {$: "RGBColor", "r": 52, "g": 82, "b": 78}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if ((_idx_0 & 15) == 4) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "plaque_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_bg": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_ink": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "accent_bg": {$: "RGBColor", "r": 250, "g": 204, "b": 21}, "accent_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "muted_ink": {$: "RGBColor", "r": 74, "g": 69, "b": 92}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if (_idx_0 == 12) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 255, "g": 248, "b": 231}, "plaque_ink": {$: "RGBColor", "r": 11, "g": 44, "b": 42}, "prompt_bg": {$: "RGBColor", "r": 11, "g": 44, "b": 42}, "prompt_ink": {$: "RGBColor", "r": 255, "g": 248, "b": 231}, "accent_bg": {$: "RGBColor", "r": 251, "g": 191, "b": 36}, "accent_ink": {$: "RGBColor", "r": 11, "g": 44, "b": 42}, "muted_ink": {$: "RGBColor", "r": 48, "g": 84, "b": 78}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if ((_idx_0 & 15) == 12) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "plaque_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_bg": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_ink": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "accent_bg": {$: "RGBColor", "r": 250, "g": 204, "b": 21}, "accent_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "muted_ink": {$: "RGBColor", "r": 74, "g": 69, "b": 92}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else if (_idx_0 == 8) {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 248, "g": 250, "b": 252}, "plaque_ink": {$: "RGBColor", "r": 31, "g": 16, "b": 61}, "prompt_bg": {$: "RGBColor", "r": 31, "g": 16, "b": 61}, "prompt_ink": {$: "RGBColor", "r": 248, "g": 250, "b": 252}, "accent_bg": {$: "RGBColor", "r": 250, "g": 204, "b": 21}, "accent_ink": {$: "RGBColor", "r": 31, "g": 16, "b": 61}, "muted_ink": {$: "RGBColor", "r": 82, "g": 66, "b": 110}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  } else {
    return {$: "WPal", "plaque_bg": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "plaque_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_bg": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "prompt_ink": {$: "RGBColor", "r": 246, "g": 241, "b": 231}, "accent_bg": {$: "RGBColor", "r": 250, "g": 204, "b": 21}, "accent_ink": {$: "RGBColor", "r": 24, "g": 22, "b": 34}, "muted_ink": {$: "RGBColor", "r": 74, "g": 69, "b": 92}, "topbar_bg": $$ui_palette_shared_topbar_bg(), "topbar_ink": $$ui_palette_shared_topbar_ink(), "disabled_bg": $$ui_palette_shared_disabled_bg(), "disabled_ink": $$ui_palette_shared_disabled_ink()};
  }
}

function $ui_palette_world_idx(_game_id_0) {
  return $util_pick_u32($$String_eq(_game_id_0, "quip_clash"), 1, $$util_pick_u32($$String_eq(_game_id_0, "bluffalo"), 2, $$util_pick_u32($$String_eq(_game_id_0, "doodle_duel"), 3, $$util_pick_u32($$String_eq(_game_id_0, "vibe_scale"), 4, $$util_pick_u32($$String_eq(_game_id_0, "slide_sabotage"), 5, $$util_pick_u32($$String_eq(_game_id_0, "clue_babble"), 6, $$util_pick_u32($$String_eq(_game_id_0, "flea_market"), 7, $$util_pick_u32($$String_eq(_game_id_0, "housemate_chaos"), 8, $$util_pick_u32($$String_eq(_game_id_0, "sort_sprint"), 9, $$util_pick_u32($$String_eq(_game_id_0, "chores_from_hell"), 10, $$util_pick_u32($$String_eq(_game_id_0, "dream_deck"), 11, $$util_pick_u32($$String_eq(_game_id_0, "maraton"), 12, 0))))))))))));
}

function $ui_palette_pal_wcag_aa(_p_0) {
  const _pl_bg_0 = _p_0["plaque_bg"];
  const _pl_ink_0 = _p_0["plaque_ink"];
  const _pr_bg_0 = _p_0["prompt_bg"];
  const _pr_ink_0 = _p_0["prompt_ink"];
  const _ac_bg_0 = _p_0["accent_bg"];
  const _ac_ink_0 = _p_0["accent_ink"];
  const _mu_ink_0 = _p_0["muted_ink"];
  const _tb_bg_0 = _p_0["topbar_bg"];
  const _tb_ink_0 = _p_0["topbar_ink"];
  const _d_bg_0 = _p_0["disabled_bg"];
  const _d_ink_0 = _p_0["disabled_ink"];
  const _x_0 = $$ui_palette_contrast_rgb(_pl_bg_0, _pl_ink_0);
  const _c1_0 = (_x_0 >= 450);
  const _x_1 = $$ui_palette_contrast_rgb(_pr_bg_0, _pr_ink_0);
  const _c2_0 = (_x_1 >= 450);
  const _x_2 = $$ui_palette_contrast_rgb(_pl_bg_0, _mu_ink_0);
  const _c3_0 = (_x_2 >= 450);
  const _x_3 = $$ui_palette_contrast_rgb(_ac_bg_0, _ac_ink_0);
  const _c4_0 = (_x_3 >= 450);
  const _x_4 = $$ui_palette_contrast_rgb(_tb_bg_0, _tb_ink_0);
  const _c5_0 = (_x_4 >= 450);
  const _x_5 = $$ui_palette_contrast_rgb(_d_bg_0, _d_ink_0);
  const _c6_0 = (_x_5 >= 450);
  return $ui_palette_bool_and_lazy(_c1_0, run_clo($ui_palette_pal_wcag_aa_c0(_c3_0,_c5_0,_c4_0,_c2_0,_c6_0)));
}

function $ui_palette_pal_wcag_aa_c0(_c3_0,_c5_0,_c4_0,_c2_0,_c6_0) {
  return (_x_6) => {
    return $ui_palette_bool_and_lazy(_c2_0, run_clo($ui_palette_pal_wcag_aa_c1(_c3_0,_c5_0,_c4_0,_c6_0)));
  }
}
function $ui_palette_pal_wcag_aa_c1(_c3_0,_c5_0,_c4_0,_c6_0) {
  return (_x_7) => {
    return $ui_palette_bool_and_lazy(_c3_0, run_clo($ui_palette_pal_wcag_aa_c2(_c5_0,_c4_0,_c6_0)));
  }
}
function $ui_palette_pal_wcag_aa_c2(_c5_0,_c4_0,_c6_0) {
  return (_x_8) => {
    return $ui_palette_bool_and_lazy(_c4_0, run_clo($ui_palette_pal_wcag_aa_c3(_c5_0,_c6_0)));
  }
}
function $ui_palette_pal_wcag_aa_c3(_c5_0,_c6_0) {
  return (_x_9) => {
    return $ui_palette_bool_and_lazy(_c5_0, run_clo($ui_palette_pal_wcag_aa_c4(_c6_0)));
  }
}
function $ui_palette_pal_wcag_aa_c4(_c6_0) {
  return (_x_10) => {
    return _c6_0;
  }
}
function $ui_palette_world_wcag_aa(_idx_0) {
  return $ui_palette_pal_wcag_aa($$ui_palette_palette_for_world(_idx_0));
}

function $ui_palette_pal_plaques_aaa(_p_0) {
  const _pl_bg_0 = _p_0["plaque_bg"];
  const _pl_ink_0 = _p_0["plaque_ink"];
  const _pr_bg_0 = _p_0["prompt_bg"];
  const _pr_ink_0 = _p_0["prompt_ink"];
  const _tb_bg_0 = _p_0["topbar_bg"];
  const _tb_ink_0 = _p_0["topbar_ink"];
  const _x_0 = $$ui_palette_contrast_rgb(_pl_bg_0, _pl_ink_0);
  const _c1_0 = (_x_0 >= 700);
  const _x_1 = $$ui_palette_contrast_rgb(_pr_bg_0, _pr_ink_0);
  const _c2_0 = (_x_1 >= 700);
  const _x_2 = $$ui_palette_contrast_rgb(_tb_bg_0, _tb_ink_0);
  const _c3_0 = (_x_2 >= 700);
  return $ui_palette_bool_and_lazy(_c1_0, run_clo($ui_palette_pal_plaques_aaa_c0(_c2_0,_c3_0)));
}

function $ui_palette_pal_plaques_aaa_c0(_c2_0,_c3_0) {
  return (_x_3) => {
    return $ui_palette_bool_and_lazy(_c2_0, run_clo($ui_palette_pal_plaques_aaa_c1(_c3_0)));
  }
}
function $ui_palette_pal_plaques_aaa_c1(_c3_0) {
  return (_x_4) => {
    return _c3_0;
  }
}
function $ui_palette_world_plaques_aaa(_idx_0) {
  return $ui_palette_pal_plaques_aaa($$ui_palette_palette_for_world(_idx_0));
}

function $ui_palette_all_worlds_wcag_aa() {
  return $ui_palette_bool_and_lazy($$ui_palette_world_wcag_aa(0), run_clo($ui_palette_all_worlds_wcag_aa_c0()));
}

function $ui_palette_all_worlds_wcag_aa_c0() {
  return (_x_0) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_wcag_aa(1), run_clo($ui_palette_all_worlds_wcag_aa_c1()));
  }
}
function $ui_palette_all_worlds_wcag_aa_c1() {
  return (_x_1) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_wcag_aa(2), run_clo($ui_palette_all_worlds_wcag_aa_c2()));
  }
}
function $ui_palette_all_worlds_wcag_aa_c2() {
  return (_x_2) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_wcag_aa(3), run_clo($ui_palette_all_worlds_wcag_aa_c3()));
  }
}
function $ui_palette_all_worlds_wcag_aa_c3() {
  return (_x_3) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_wcag_aa(4), run_clo($ui_palette_all_worlds_wcag_aa_c4()));
  }
}
function $ui_palette_all_worlds_wcag_aa_c4() {
  return (_x_4) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_wcag_aa(5), run_clo($ui_palette_all_worlds_wcag_aa_c5()));
  }
}
function $ui_palette_all_worlds_wcag_aa_c5() {
  return (_x_5) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_wcag_aa(6), run_clo($ui_palette_all_worlds_wcag_aa_c6()));
  }
}
function $ui_palette_all_worlds_wcag_aa_c6() {
  return (_x_6) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_wcag_aa(7), run_clo($ui_palette_all_worlds_wcag_aa_c7()));
  }
}
function $ui_palette_all_worlds_wcag_aa_c7() {
  return (_x_7) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_wcag_aa(8), run_clo($ui_palette_all_worlds_wcag_aa_c8()));
  }
}
function $ui_palette_all_worlds_wcag_aa_c8() {
  return (_x_8) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_wcag_aa(9), run_clo($ui_palette_all_worlds_wcag_aa_c9()));
  }
}
function $ui_palette_all_worlds_wcag_aa_c9() {
  return (_x_9) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_wcag_aa(10), run_clo($ui_palette_all_worlds_wcag_aa_c10()));
  }
}
function $ui_palette_all_worlds_wcag_aa_c10() {
  return (_x_10) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_wcag_aa(11), run_clo($ui_palette_all_worlds_wcag_aa_c11()));
  }
}
function $ui_palette_all_worlds_wcag_aa_c11() {
  return (_x_11) => {
    return $ui_palette_world_wcag_aa(12);
  }
}
function $ui_palette_all_plaques_wcag_aaa() {
  return $ui_palette_bool_and_lazy($$ui_palette_world_plaques_aaa(0), run_clo($ui_palette_all_plaques_wcag_aaa_c0()));
}

function $ui_palette_all_plaques_wcag_aaa_c0() {
  return (_x_0) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_plaques_aaa(1), run_clo($ui_palette_all_plaques_wcag_aaa_c1()));
  }
}
function $ui_palette_all_plaques_wcag_aaa_c1() {
  return (_x_1) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_plaques_aaa(2), run_clo($ui_palette_all_plaques_wcag_aaa_c2()));
  }
}
function $ui_palette_all_plaques_wcag_aaa_c2() {
  return (_x_2) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_plaques_aaa(3), run_clo($ui_palette_all_plaques_wcag_aaa_c3()));
  }
}
function $ui_palette_all_plaques_wcag_aaa_c3() {
  return (_x_3) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_plaques_aaa(4), run_clo($ui_palette_all_plaques_wcag_aaa_c4()));
  }
}
function $ui_palette_all_plaques_wcag_aaa_c4() {
  return (_x_4) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_plaques_aaa(5), run_clo($ui_palette_all_plaques_wcag_aaa_c5()));
  }
}
function $ui_palette_all_plaques_wcag_aaa_c5() {
  return (_x_5) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_plaques_aaa(6), run_clo($ui_palette_all_plaques_wcag_aaa_c6()));
  }
}
function $ui_palette_all_plaques_wcag_aaa_c6() {
  return (_x_6) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_plaques_aaa(7), run_clo($ui_palette_all_plaques_wcag_aaa_c7()));
  }
}
function $ui_palette_all_plaques_wcag_aaa_c7() {
  return (_x_7) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_plaques_aaa(8), run_clo($ui_palette_all_plaques_wcag_aaa_c8()));
  }
}
function $ui_palette_all_plaques_wcag_aaa_c8() {
  return (_x_8) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_plaques_aaa(9), run_clo($ui_palette_all_plaques_wcag_aaa_c9()));
  }
}
function $ui_palette_all_plaques_wcag_aaa_c9() {
  return (_x_9) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_plaques_aaa(10), run_clo($ui_palette_all_plaques_wcag_aaa_c10()));
  }
}
function $ui_palette_all_plaques_wcag_aaa_c10() {
  return (_x_10) => {
    return $ui_palette_bool_and_lazy($$ui_palette_world_plaques_aaa(11), run_clo($ui_palette_all_plaques_wcag_aaa_c11()));
  }
}
function $ui_palette_all_plaques_wcag_aaa_c11() {
  return (_x_11) => {
    return $ui_palette_world_plaques_aaa(12);
  }
}
function $ui_palette_pal_css_vars(_p_0) {
  const _pl_bg_0 = _p_0["plaque_bg"];
  const _pl_ink_0 = _p_0["plaque_ink"];
  const _pr_bg_0 = _p_0["prompt_bg"];
  const _pr_ink_0 = _p_0["prompt_ink"];
  const _ac_bg_0 = _p_0["accent_bg"];
  const _ac_ink_0 = _p_0["accent_ink"];
  const _mu_ink_0 = _p_0["muted_ink"];
  const _tb_bg_0 = _p_0["topbar_bg"];
  const _tb_ink_0 = _p_0["topbar_ink"];
  const _d_bg_0 = _p_0["disabled_bg"];
  const _d_ink_0 = _p_0["disabled_ink"];
  return $json_obj({$: "Con", "head": $$json_field_str("--bend-plaque-bg", $$ui_palette_rgb_hex(_pl_bg_0)), "tail": {$: "Con", "head": $$json_field_str("--bend-plaque-ink", $$ui_palette_rgb_hex(_pl_ink_0)), "tail": {$: "Con", "head": $$json_field_str("--bend-prompt-bg", $$ui_palette_rgb_hex(_pr_bg_0)), "tail": {$: "Con", "head": $$json_field_str("--bend-prompt-ink", $$ui_palette_rgb_hex(_pr_ink_0)), "tail": {$: "Con", "head": $$json_field_str("--bend-accent-bg", $$ui_palette_rgb_hex(_ac_bg_0)), "tail": {$: "Con", "head": $$json_field_str("--bend-accent-ink", $$ui_palette_rgb_hex(_ac_ink_0)), "tail": {$: "Con", "head": $$json_field_str("--bend-muted-ink", $$ui_palette_rgb_hex(_mu_ink_0)), "tail": {$: "Con", "head": $$json_field_str("--bend-topbar-bg", $$ui_palette_rgb_hex(_tb_bg_0)), "tail": {$: "Con", "head": $$json_field_str("--bend-topbar-ink", $$ui_palette_rgb_hex(_tb_ink_0)), "tail": {$: "Con", "head": $$json_field_str("--bend-disabled-bg", $$ui_palette_rgb_hex(_d_bg_0)), "tail": {$: "Con", "head": $$json_field_str("--bend-disabled-ink", $$ui_palette_rgb_hex(_d_ink_0)), "tail": {$: "Nil"}}}}}}}}}}}});
}

function $ui_palette_world_palette_css_vars(_game_id_0) {
  return $ui_palette_pal_css_vars($$ui_palette_palette_for_world($$ui_palette_world_idx(_game_id_0)));
}

function $ui_scaling_scaling_mode_id(_mode_0) {
  const _m_0 = $$String_to_lower($$String_trim(_mode_0));
  return $util_pick_u32($$String_eq(_m_0, "teams"), 1, $$util_pick_u32($$String_eq(_m_0, "audience"), 2, 0));
}

function $ui_scaling_scaling_mode_from_id(_id_0) {
  if (_id_0 == 0) {
    return "brackets";
  } else if ((_id_0 & 3) == 0) {
    return "brackets";
  } else if (_id_0 == 2) {
    return "audience";
  } else if ((_id_0 & 3) == 2) {
    return "brackets";
  } else if (_id_0 == 1) {
    return "teams";
  } else {
    return "brackets";
  }
}

function $ui_scaling_normalize_scaling_mode(_mode_0, _fallback_0) {
  const _m_0 = $$String_to_lower($$String_trim(_mode_0));
  const _is_b_0 = $$String_eq(_m_0, "brackets");
  const _is_t_0 = $$String_eq(_m_0, "teams");
  const _is_a_0 = $$String_eq(_m_0, "audience");
  return $util_pick_str(_is_b_0, "brackets", $$util_pick_str(_is_t_0, "teams", $$util_pick_str(_is_a_0, "audience", _fallback_0)));
}

function $ui_scaling_clamp_team_count(_n_0) {
  return $util_pick_u32((_n_0 >= 5), 6, $$util_pick_u32((_n_0 >= 3), 4, 2));
}

function $ui_scaling_recommended_team_count(_player_count_0) {
  return $util_pick_u32((_player_count_0 <= 10), 2, $$util_pick_u32((_player_count_0 <= 20), 4, 6));
}

function $ui_scaling_assign_team(_player_index_0, _team_count_0) {
  const _x_0 = $$ui_scaling_clamp_team_count(_team_count_0);
  return (_x_0 === 0 ? _player_index_0 : _player_index_0 % _x_0);
}

function $ui_scaling_team_size_in_bounds(_player_count_0, _tc_0, _team_idx_0) {
  const _q_0 = (_tc_0 === 0 ? 0 : (_player_count_0 / _tc_0) >>> 0);
  const _r_0 = (_tc_0 === 0 ? _player_count_0 : _player_count_0 % _tc_0);
  const _x_0 = $$util_pick_u32((_team_idx_0 < _r_0), 1, 0);
  return ((_q_0 + _x_0) >>> 0);
}

function $ui_scaling_team_size(_player_count_0, _team_count_0, _team_idx_0) {
  const _tc_0 = $$ui_scaling_clamp_team_count(_team_count_0);
  return $util_if_lazy((_team_idx_0 >= _tc_0), run_clo($ui_scaling_team_size_c0()), run_clo($ui_scaling_team_size_c1(_team_idx_0,_player_count_0,_tc_0)));
}

function $ui_scaling_team_size_c0() {
  return (_x_0) => {
    return 0;
  }
}
function $ui_scaling_team_size_c1(_team_idx_0,_player_count_0,_tc_0) {
  return (_x_1) => {
    return $ui_scaling_team_size_in_bounds(_player_count_0, _tc_0, _team_idx_0);
  }
}
function $ui_scaling_is_active_cast(_player_index_0, _mode_id_0) {
  const _is_aud_0 = $$Bool_and((_mode_id_0 === 2), (_player_index_0 >= 8));
  return $util_pick_u32(_is_aud_0, 0, 1);
}

function $ui_scaling_active_cast_count(_player_count_0, _mode_id_0) {
  const _capped_0 = $$Bool_and((_mode_id_0 === 2), (_player_count_0 > 8));
  return $util_pick_u32(_capped_0, 8, _player_count_0);
}

function $ui_scaling_audience_count(_player_count_0, _mode_id_0) {
  return $util_u32_sub_sat(_player_count_0, $$ui_scaling_active_cast_count(_player_count_0, _mode_id_0));
}

function $ui_scaling_suggest_large_group(_player_count_0, _mode_id_0) {
  const _hit_0 = $$Bool_and((_player_count_0 >= 9), (_mode_id_0 === 0));
  return $util_pick_u32(_hit_0, 1, 0);
}

function $ui_scaling_clamp_column_height(_h_0) {
  return $util_u32_min(_h_0, 140);
}

function $ui_scaling_slide_column_tier(_height_0) {
  return $util_pick_u32((_height_0 < 20), 0, $$util_pick_u32((_height_0 < 45), 1, $$util_pick_u32((_height_0 < 70), 2, $$util_pick_u32((_height_0 < 90), 3, $$util_pick_u32((_height_0 <= 100), 4, 5)))));
}

function $layout_css_vars(_is_tv_0, _vw_0, _vh_0) {
  return $ui_layout_layout_css_vars(_is_tv_0, _vw_0, _vh_0);
}

function $world_palette_css_vars(_game_id_0) {
  return $ui_palette_world_palette_css_vars(_game_id_0);
}

function $tv_grid_layout(_vw_0, _vh_0, _item_count_0) {
  return $ui_layout_tv_grid_layout(_vw_0, _vh_0, _item_count_0);
}

function $resolve_overlaps(_raw_0) {
  return $ui_layout_resolve_overlaps_json(_raw_0);
}

function $scene3d_state(_state_json_0, _vw_0, _vh_0) {
  return $ui_scene3d_scene3d_json(_state_json_0, _vw_0, _vh_0);
}

function $ui_scaling_mode_id(_mode_0) {
  return $ui_scaling_scaling_mode_id(_mode_0);
}

function $ui_scaling_mode_from_id(_id_0) {
  return $ui_scaling_scaling_mode_from_id(_id_0);
}

function $ui_scaling_clamp_team_count_1(_n_0) {
  return $ui_scaling_clamp_team_count(_n_0);
}

function $ui_scaling_recommended_team_count_1(_player_count_0) {
  return $ui_scaling_recommended_team_count(_player_count_0);
}

function $ui_scaling_assign_team_1(_player_index_0, _team_count_0) {
  return $ui_scaling_assign_team(_player_index_0, _team_count_0);
}

function $ui_scaling_team_size_1(_player_count_0, _team_count_0, _team_idx_0) {
  return $ui_scaling_team_size(_player_count_0, _team_count_0, _team_idx_0);
}

function $ui_scaling_is_active_cast_1(_player_index_0, _mode_id_0) {
  return $ui_scaling_is_active_cast(_player_index_0, _mode_id_0);
}

function $ui_scaling_active_cast_count_1(_player_count_0, _mode_id_0) {
  return $ui_scaling_active_cast_count(_player_count_0, _mode_id_0);
}

function $ui_scaling_audience_count_1(_player_count_0, _mode_id_0) {
  return $ui_scaling_audience_count(_player_count_0, _mode_id_0);
}

function $ui_scaling_suggest_large_group_1(_player_count_0, _mode_id_0) {
  return $ui_scaling_suggest_large_group(_player_count_0, _mode_id_0);
}

function $ui_scaling_clamp_column_height_1(_h_0) {
  return $ui_scaling_clamp_column_height(_h_0);
}

function $ui_scaling_slide_column_tier_1(_height_0) {
  return $ui_scaling_slide_column_tier(_height_0);
}

function $clue_spiral_slot_count() {
  return $ui_spiral_clue_spiral_slot_count();
}

function $clue_spiral_layout(_clue_count_0, _guess_count_0) {
  return $ui_spiral_clue_spiral_layout(_clue_count_0, _guess_count_0);
}

function $canvas_max_bytes() {
  return $ui_canvas_canvas_max_bytes();
}

function $canvas_color_count() {
  return $ui_canvas_canvas_color_count();
}

function $canvas_logical_size() {
  return $ui_canvas_canvas_logical_size();
}

function $canvas_brush_width(_is_contour_0, _size_idx_0) {
  return $ui_canvas_canvas_brush_width(_is_contour_0, _size_idx_0);
}

function $canvas_v2_within_limit(_s_0) {
  return $ui_canvas_canvas_v2_within_limit(_s_0);
}

function $canvas_validate_v2_json(_s_0) {
  return $ui_canvas_canvas_validate_v2_json(_s_0);
}

function $audio_music_spec(_game_id_0, _phase_0, _round_0, _timer_ms_0, _timer_total_ms_0) {
  return $ui_audio_audio_music_spec(_game_id_0, _phase_0, _round_0, _timer_ms_0, _timer_total_ms_0);
}

function $audio_transition_cues(_prev_json_0, _next_json_0) {
  return $ui_audio_audio_transition_cues(_prev_json_0, _next_json_0);
}

function $audio_action_cue(_kind_0, _ok_0) {
  return $ui_audio_audio_action_cue(_kind_0, _ok_0);
}

function $validate_custom_pack_json(_raw_0) {
  return $ui_custom_validate_custom_pack_json(_raw_0);
}

function $validate_last_lash_ballot(_gold_0, _silver_0, _bronze_0, _max_medals_0) {
  return $ui_custom_validate_last_lash_ballot(_gold_0, _silver_0, _bronze_0, _max_medals_0);
}

function $timer_mode_factor_pct(_mode_0) {
  return $ui_custom_timer_mode_factor_pct(_mode_0);
}

function $is_angle_code(_code_0) {
  const _x_0 = (_code_0 === 60);
  const _x_1 = (_code_0 === 62);
  return (_x_0 || _x_1);
}

function $has_raw_angle_step(_hit_0, _rest_0) {
  if (_hit_0) {
    return true;
  } else {
    return run_tail(_rest_0, {$: "Unit"});
  }
}

function $has_raw_angle(_s_0) {
  if (_s_0 === "") {
    return false;
  } else {
    const _t_0 = _s_0.slice(0, char_len(_s_0));
    const _code_0 = char_code(_t_0);
    const _t_1 = _s_0.slice(char_len(_s_0));
    return $has_raw_angle_step($$is_angle_code(_code_0), run_clo($has_raw_angle_c0(_t_1)));
  }
}

function $has_raw_angle_c0(_t_1) {
  return (_x_0) => {
    return $has_raw_angle(_t_1);
  }
}
function $esc_other_go(_is_amp_0, _is_dq_0, _is_sq_0, _c_0, _rest_0) {
  if (_is_amp_0) {
    return ("&" + ("a" + ("m" + ("p" + (";" + _rest_0)))));
  } else {
    if (_is_dq_0) {
      return ("&" + ("q" + ("u" + ("o" + ("t" + (";" + _rest_0))))));
    } else {
      if (_is_sq_0) {
        return ("&" + ("#" + ("3" + ("9" + (";" + _rest_0)))));
      } else {
        return (char_new(_c_0) + _rest_0);
      }
    }
  }
}

function $esc_html_go(_is_lt_0, _is_gt_0, _is_amp_0, _is_dq_0, _is_sq_0, _c_0, _rest_0) {
  if (_is_lt_0) {
    return ("&" + ("l" + ("t" + (";" + _rest_0))));
  } else {
    if (_is_gt_0) {
      return ("&" + ("g" + ("t" + (";" + _rest_0))));
    } else {
      return $esc_other_go(_is_amp_0, _is_dq_0, _is_sq_0, _c_0, _rest_0);
    }
  }
}

function $html_escape_char(_code_0, _rest_0) {
  return $esc_html_go((_code_0 === 60), (_code_0 === 62), (_code_0 === 38), (_code_0 === 34), (_code_0 === 39), _code_0, _rest_0);
}

function $html_escape(_s_0) {
  if (_s_0 === "") {
    return "";
  } else {
    const _t_0 = _s_0.slice(0, char_len(_s_0));
    const _code_0 = char_code(_t_0);
    const _t_1 = _s_0.slice(char_len(_s_0));
    return $html_escape_char(_code_0, $$html_escape(_t_1));
  }
}

function $drawing_within_limit(_s_0) {
  const _x_0 = $$util_utf8_byte_len(_s_0);
  return (_x_0 <= 8000);
}

function $screen_key_parts(_gid_0, _phase_0, _round_0, _my_sub_0, _cursor_0, _lang_0) {
  const _x_0 = $$util_pick_str(_my_sub_0, "sub1", "sub0");
  const _x_1 = ("|" + _cursor_0);
  const _x_2 = (_x_0 + _x_1);
  const _x_3 = $$U32_show(_round_0);
  const _x_4 = ("|" + _x_2);
  const _x_5 = (_x_3 + _x_4);
  const _x_6 = ("|" + _x_5);
  const _x_7 = (_phase_0 + _x_6);
  const _x_8 = ("|" + _x_7);
  const _x_9 = (_gid_0 + _x_8);
  const _x_10 = ("|" + _x_9);
  return (_lang_0 + _x_10);
}

function $find_my_submitted_if(_sub_0, _rest_0, _hit_0) {
  if (_hit_0) {
    return _sub_0;
  } else {
    return run_tail(_rest_0, {$: "Unit"});
  }
}

function $find_my_submitted(_players_0, _my_pid_0) {
  if (_players_0.$ === "Nil") {
    return false;
  } else {
    const _p_0 = _players_0["head"];
    const _t_0 = _players_0["tail"];
    const _id_0 = $$json_get_str(_p_0, "id", "");
    const _sub_0 = $$json_get_bool(_p_0, "submitted", false);
    return $find_my_submitted_if(_sub_0, run_clo($find_my_submitted_c0(_t_0,_my_pid_0)), $$String_eq(_id_0, _my_pid_0));
  }
}

function $find_my_submitted_c0(_t_0,_my_pid_0) {
  return (_x_0) => {
    return $find_my_submitted(_t_0, _my_pid_0);
  }
}
function $bool_eq(_a_0, _b_0) {
  if (_a_0) {
    if (_b_0) {
      return true;
    } else {
      return false;
    }
  } else {
    if (!_b_0) {
      return true;
    } else {
      return false;
    }
  }
}

function $scalar_bool_go(_jv_0) {
  const _b_0 = $$json_as_bool(_jv_0, false);
  const _b2_0 = $$json_as_bool(_jv_0, true);
  return $util_pick_str($$bool_eq(_b_0, _b2_0), $$util_pick_str(_b_0, "1", "0"), "");
}

function $scalar_u32_go(_jv_0) {
  const _u_0 = $$json_as_u32(_jv_0, 4294967295);
  return $util_if_lazy((_u_0 === 4294967295), run_clo($scalar_u32_go_c0(_jv_0)), run_clo($scalar_u32_go_c1(_u_0)));
}

function $scalar_u32_go_c0(_jv_0) {
  return (_x_0) => {
    return $scalar_bool_go(_jv_0);
  }
}
function $scalar_u32_go_c1(_u_0) {
  return (_x_1) => {
    return $U32_show(_u_0);
  }
}
function $scalar_or_empty(_jv_0) {
  const _s_0 = $$json_as_str(_jv_0, "__NO_STR__");
  return $util_if_lazy($$String_eq(_s_0, "__NO_STR__"), run_clo($scalar_or_empty_c0(_jv_0)), run_clo($scalar_or_empty_c1(_s_0)));
}

function $scalar_or_empty_c0(_jv_0) {
  return (_x_0) => {
    return $scalar_u32_go(_jv_0);
  }
}
function $scalar_or_empty_c1(_s_0) {
  return (_x_1) => {
    return _s_0;
  }
}
function $append_key_part(_acc_0, _tag_0, _val_0) {
  const _x_0 = (":" + _val_0);
  const _x_1 = (":" + _val_0);
  const _x_2 = (_tag_0 + _x_1);
  const _x_3 = (";" + _x_2);
  return $util_pick_str($$String_is_empty(_val_0), _acc_0, $$util_pick_str($$String_is_empty(_acc_0), (_tag_0 + _x_0), (_acc_0 + _x_3)));
}

function $add_field_cursor(_acc_0, _v_0, _key_0, _tag_0) {
  return $util_pick_str($$json_has(_v_0, _key_0), $$append_key_part(_acc_0, _tag_0, $$scalar_or_empty($$json_get(_v_0, _key_0))), _acc_0);
}

function $extract_view_cursor(_v_0) {
  const _c1_0 = $$add_field_cursor("", _v_0, "cursor", "c");
  const _c2_0 = $$add_field_cursor(_c1_0, _v_0, "slot", "sl");
  const _task_0 = $$json_get_obj(_v_0, "my_task");
  const _c3_0 = $$add_field_cursor(_c2_0, _task_0, "id", "tk");
  const _c4_0 = $$add_field_cursor(_c3_0, _v_0, "slide_num", "sn");
  const _c5_0 = $$add_field_cursor(_c4_0, _v_0, "swapped", "sw");
  const _c6_0 = $$add_field_cursor(_c5_0, _v_0, "haggled", "hg");
  const _c7_0 = $$add_field_cursor(_c6_0, _v_0, "role", "rl");
  const _c8_0 = $$add_field_cursor(_c7_0, _v_0, "is_presenter", "ip");
  const _c9_0 = $$add_field_cursor(_c8_0, _v_0, "is_assistant", "ia");
  const _c10_0 = $$add_field_cursor(_c9_0, _v_0, "is_storyteller", "ist");
  return $util_pick_str($$String_is_empty(_c10_0), "0", _c10_0);
}

function $lobby_cursor_extra(_root_0, _gid_0, _phase_0, _base_0) {
  const _x_0 = $$String_eq(_gid_0, "lobby");
  const _x_1 = $$String_eq(_phase_0, "lobby");
  const _is_lob_0 = (_x_0 || _x_1);
  return $util_if_lazy(_is_lob_0, run_clo($lobby_cursor_extra_c0(_base_0,_root_0)), run_clo($lobby_cursor_extra_c1(_base_0)));
}

function $lobby_cursor_extra_c0(_base_0,_root_0) {
  return (_x_2) => {
    const _sel_0 = $$json_get_str(_root_0, "selected_game", "");
    const _cfg_0 = $$json_get_obj(_root_0, "room_config");
    const _l1_0 = $$append_key_part(_base_0, "sg", _sel_0);
    const _l2_0 = $$add_field_cursor(_l1_0, _cfg_0, "custom_pack_id", "cp");
    const _l3_0 = $$add_field_cursor(_l2_0, _cfg_0, "timer_mode", "tm");
    return $add_field_cursor(_l3_0, _cfg_0, "quip_finale_mode", "qf");
  }
}
function $lobby_cursor_extra_c1(_base_0) {
  return (_x_3) => {
    return _base_0;
  }
}
function $screen_key(_state_json_0, _my_pid_0) {
  const _root_0 = $$json_parse(_state_json_0);
  const _gid_0 = $$json_get_str(_root_0, "game_id", "lobby");
  const _phase_0 = $$json_get_str(_root_0, "phase", "lobby");
  const _round_0 = $$json_get_u32(_root_0, "round", 0);
  const _lang_0 = $$json_get_str(_root_0, "lang", "en");
  const _my_sub_0 = $$find_my_submitted($$json_get_arr(_root_0, "players"), _my_pid_0);
  const _base_cur_0 = $$extract_view_cursor($$json_get_obj(_root_0, "view"));
  const _cursor_0 = $$lobby_cursor_extra(_root_0, _gid_0, _phase_0, _base_cur_0);
  return $screen_key_parts(_gid_0, _phase_0, _round_0, _my_sub_0, _cursor_0, _lang_0);
}

function $phase_sfx_cue(_next_phase_0) {
  const _is_fanfare_0 = $$String_eq(_next_phase_0, "gameover");
  const _is_reveal_0 = $$util_bool_or_lazy($$String_eq(_next_phase_0, "reveal"), run_clo($phase_sfx_cue_c0(_next_phase_0)));
  const _is_buzzer_0 = $$util_bool_or_lazy($$String_eq(_next_phase_0, "buzzer"), run_clo($phase_sfx_cue_c2(_next_phase_0)));
  const _is_tick_0 = $$util_bool_or_lazy($$String_eq(_next_phase_0, "scoreboard"), run_clo($phase_sfx_cue_c4(_next_phase_0)));
  return $util_pick_str(_is_fanfare_0, "fanfare", $$util_pick_str(_is_reveal_0, "reveal", $$util_pick_str(_is_buzzer_0, "buzzer", $$util_pick_str(_is_tick_0, "tick", ""))));
}

function $phase_sfx_cue_c0(_next_phase_0) {
  return (_x_0) => {
    return $util_bool_or_lazy($$String_eq(_next_phase_0, "boomerang"), run_clo($phase_sfx_cue_c1(_next_phase_0)));
  }
}
function $phase_sfx_cue_c1(_next_phase_0) {
  return (_x_1) => {
    return $String_eq(_next_phase_0, "day_summary");
  }
}
function $phase_sfx_cue_c2(_next_phase_0) {
  return (_x_2) => {
    return $util_bool_or_lazy($$String_eq(_next_phase_0, "timeout"), run_clo($phase_sfx_cue_c3(_next_phase_0)));
  }
}
function $phase_sfx_cue_c3(_next_phase_0) {
  return (_x_3) => {
    return $String_eq(_next_phase_0, "alarm");
  }
}
function $phase_sfx_cue_c4(_next_phase_0) {
  return (_x_4) => {
    return $util_bool_or_lazy($$String_eq(_next_phase_0, "vote"), run_clo($phase_sfx_cue_c5(_next_phase_0)));
  }
}
function $phase_sfx_cue_c5(_next_phase_0) {
  return (_x_5) => {
    return $String_eq(_next_phase_0, "guess");
  }
}
function $sfx_cue(_prev_phase_0, _next_phase_0, _prev_players_0, _next_players_0) {
  const _phase_changed_0 = $$util_bool_not($$String_eq(_prev_phase_0, _next_phase_0));
  return $util_pick_str(_phase_changed_0, $$phase_sfx_cue(_next_phase_0), $$util_pick_str((_next_players_0 > _prev_players_0), "join", ""));
}

function $first_nonempty(_a_0, _b_0) {
  return $util_pick_str($$String_is_empty(_a_0), _b_0, _a_0);
}

function $speech_for_phase(_phase_0, _is_es_0, _winner_0, _line_0) {
  const _is_over_0 = $$String_eq(_phase_0, "gameover");
  const _is_sb_0 = $$String_eq(_phase_0, "scoreboard");
  const _is_rev_0 = $$util_bool_or_lazy($$String_eq(_phase_0, "reveal"), run_clo($speech_for_phase_c0(_phase_0)));
  const _is_vote_0 = $$util_bool_or_lazy($$String_eq(_phase_0, "vote"), run_clo($speech_for_phase_c2(_phase_0)));
  const _is_write_0 = $$util_bool_or_lazy($$String_eq(_phase_0, "write"), run_clo($speech_for_phase_c6(_phase_0)));
  const _is_lobby_0 = $$String_eq(_phase_0, "lobby");
  const _x_15 = (_winner_0 + "!");
  const _x_16 = (_winner_0 + "!");
  const _over_msg_0 = $$util_pick_str(_is_es_0, $$util_pick_str($$String_is_empty(_winner_0), "¡Fin del juego! ¡Gran partida!", ("¡Fin del juego! ¡Felicidades, " + _x_15)), $$util_pick_str($$String_is_empty(_winner_0), "Game over! Great match!", ("Game over! Congrats, " + _x_16)));
  const _sb_msg_0 = $$util_pick_str(_is_es_0, "¡Veamos el marcador!", "Time for the scoreboard!");
  const _rev_msg_0 = $$util_pick_str(_is_es_0, $$util_pick_str($$String_is_empty(_line_0), "¡Momento de la verdad!", ("¡Momento de la verdad! " + _line_0)), $$util_pick_str($$String_is_empty(_line_0), "Big reveal!", ("Big reveal! " + _line_0)));
  const _vote_msg_0 = $$util_pick_str(_is_es_0, $$util_pick_str($$String_is_empty(_line_0), "¡Hora de votar!", ("¡Hora de votar! " + _line_0)), $$util_pick_str($$String_is_empty(_line_0), "Time to vote!", ("Time to vote! " + _line_0)));
  const _write_msg_0 = $$util_pick_str(_is_es_0, $$util_pick_str($$String_is_empty(_line_0), "¡Tomen sus teléfonos y envíen su respuesta!", _line_0), $$util_pick_str($$String_is_empty(_line_0), "Grab your phones and send your answer!", _line_0));
  const _lobby_msg_0 = $$util_pick_str(_is_es_0, "¡Escanea el código QR para unirte a la fiesta!", "Scan the QR code to join the party!");
  return $util_pick_str(_is_over_0, _over_msg_0, $$util_pick_str(_is_sb_0, _sb_msg_0, $$util_pick_str(_is_rev_0, _rev_msg_0, $$util_pick_str(_is_vote_0, _vote_msg_0, $$util_pick_str(_is_write_0, _write_msg_0, $$util_pick_str(_is_lobby_0, _lobby_msg_0, ""))))));
}

function $speech_for_phase_c0(_phase_0) {
  return (_x_0) => {
    return $util_bool_or_lazy($$String_eq(_phase_0, "boomerang"), run_clo($speech_for_phase_c1(_phase_0)));
  }
}
function $speech_for_phase_c1(_phase_0) {
  return (_x_1) => {
    return $String_eq(_phase_0, "day_summary");
  }
}
function $speech_for_phase_c2(_phase_0) {
  return (_x_2) => {
    return $util_bool_or_lazy($$String_eq(_phase_0, "guess"), run_clo($speech_for_phase_c3(_phase_0)));
  }
}
function $speech_for_phase_c3(_phase_0) {
  return (_x_3) => {
    return $util_bool_or_lazy($$String_eq(_phase_0, "bid"), run_clo($speech_for_phase_c4(_phase_0)));
  }
}
function $speech_for_phase_c4(_phase_0) {
  return (_x_4) => {
    return $util_bool_or_lazy($$String_eq(_phase_0, "assign"), run_clo($speech_for_phase_c5(_phase_0)));
  }
}
function $speech_for_phase_c5(_phase_0) {
  return (_x_5) => {
    return $String_eq(_phase_0, "place");
  }
}
function $speech_for_phase_c6(_phase_0) {
  return (_x_6) => {
    return $util_bool_or_lazy($$String_eq(_phase_0, "create"), run_clo($speech_for_phase_c7(_phase_0)));
  }
}
function $speech_for_phase_c7(_phase_0) {
  return (_x_7) => {
    return $util_bool_or_lazy($$String_eq(_phase_0, "draw"), run_clo($speech_for_phase_c8(_phase_0)));
  }
}
function $speech_for_phase_c8(_phase_0) {
  return (_x_8) => {
    return $util_bool_or_lazy($$String_eq(_phase_0, "draw_champ"), run_clo($speech_for_phase_c9(_phase_0)));
  }
}
function $speech_for_phase_c9(_phase_0) {
  return (_x_9) => {
    return $util_bool_or_lazy($$String_eq(_phase_0, "draw_challenger"), run_clo($speech_for_phase_c10(_phase_0)));
  }
}
function $speech_for_phase_c10(_phase_0) {
  return (_x_10) => {
    return $util_bool_or_lazy($$String_eq(_phase_0, "sabotage"), run_clo($speech_for_phase_c11(_phase_0)));
  }
}
function $speech_for_phase_c11(_phase_0) {
  return (_x_11) => {
    return $util_bool_or_lazy($$String_eq(_phase_0, "describe"), run_clo($speech_for_phase_c12(_phase_0)));
  }
}
function $speech_for_phase_c12(_phase_0) {
  return (_x_12) => {
    return $util_bool_or_lazy($$String_eq(_phase_0, "clue"), run_clo($speech_for_phase_c13(_phase_0)));
  }
}
function $speech_for_phase_c13(_phase_0) {
  return (_x_13) => {
    return $util_bool_or_lazy($$String_eq(_phase_0, "decoy"), run_clo($speech_for_phase_c14(_phase_0)));
  }
}
function $speech_for_phase_c14(_phase_0) {
  return (_x_14) => {
    return $String_eq(_phase_0, "prep");
  }
}
function $host_speech(_state_json_0) {
  const _root_0 = $$json_parse(_state_json_0);
  const _phase_0 = $$json_get_str(_root_0, "phase", "lobby");
  const _lang_0 = $$json_get_str(_root_0, "lang", "en");
  const _is_es_0 = $$String_starts_with($$String_to_lower(_lang_0), "es");
  const _v_0 = $$json_get_obj(_root_0, "view");
  const _winner_0 = $$json_get_str(_v_0, "winner_name", "");
  const _is_rev_0 = $$String_eq(_phase_0, "reveal");
  const _secret_fb_0 = $$util_pick_str(_is_rev_0, $$json_get_str(_v_0, "secret_word", ""), "");
  const _is_clue_ph_0 = $$util_bool_or_lazy($$String_eq(_phase_0, "decoy"), run_clo($host_speech_c0(_phase_0)));
  const _clue_fb_0 = $$util_pick_str(_is_clue_ph_0, $$json_get_str(_v_0, "clue", ""), "");
  const _line_0 = $$first_nonempty($$json_get_str(_v_0, "prompt", ""), $$first_nonempty($$json_get_str(_v_0, "title", ""), $$first_nonempty(_clue_fb_0, _secret_fb_0)));
  return $speech_for_phase(_phase_0, _is_es_0, _winner_0, _line_0);
}

function $host_speech_c0(_phase_0) {
  return (_x_0) => {
    return $util_bool_or_lazy($$String_eq(_phase_0, "vote"), run_clo($host_speech_c1(_phase_0)));
  }
}
function $host_speech_c1(_phase_0) {
  return (_x_1) => {
    return $String_eq(_phase_0, "reveal");
  }
}
function $Char_is_eq(_a_0, _b_0) {
  const _x_0 = char_code(_a_0);
  const _y_0 = char_code(_b_0);
  return (_x_0 === _y_0);
}

function $Bool_and(_a_0, _b_0) {
  if (!_a_0) {
    return false;
  } else {
    return _b_0;
  }
}

function $Char_to_u32(_c_0) {
  const _x_0 = char_code(_c_0);
  return _x_0;
}

function $String_to_list(_s_0) {
  if (_s_0 === "") {
    return {$: "Nil"};
  } else {
    const _h_0 = _s_0.slice(0, char_len(_s_0));
    const _t_0 = _s_0.slice(char_len(_s_0));
    return {$: "Con", "head": _h_0, "tail": $$String_to_list(_t_0)};
  }
}

function $Bool_not(_b_0) {
  if (!_b_0) {
    return true;
  } else {
    return false;
  }
}

function $U32_read(_s_0) {
  if (_s_0 === "") {
    return {$: "None"};
  } else {
    const _h_0 = _s_0.slice(0, char_len(_s_0));
    const _t_0 = _s_0.slice(char_len(_s_0));
    return $U32_read_go((_h_0 + _t_0), 0);
  }
}

function $Bool_pick(_c_0, _a_0, _b_0) {
  if (!_c_0) {
    return _b_0;
  } else {
    return _a_0;
  }
}

function $Char_from_u32(_x_0) {
  return char_new(_x_0);
}

function $List_reverse(_xs_0) {
  return $List_reverse_go(_xs_0, {$: "Nil"});
}

function $String_eq(_a_0, _b_0) {
  return $Cmp_is_eq($$String_order(_a_0, _b_0));
}

function $String_from_list(_cs_0) {
  if (_cs_0.$ === "Nil") {
    return "";
  } else {
    const _h_0 = _cs_0["head"];
    const _t_0 = _cs_0["tail"];
    return (_h_0 + $$String_from_list(_t_0));
  }
}

function $U32_show(_a_0) {
  const _b_0 = _a_0;
  return $U32_show_if(_b_0, (_b_0 === 0));
}

function $String_to_lower(_s_0) {
  if (_s_0 === "") {
    return "";
  } else {
    const _h_0 = _s_0.slice(0, char_len(_s_0));
    const _t_0 = _s_0.slice(char_len(_s_0));
    return ($$Char_to_lower(_h_0) + $$String_to_lower(_t_0));
  }
}

function $String_trim(_s_0) {
  return $String_trim_end($$String_trim_start(_s_0));
}

function $String_starts_with(_s_0, _p_0) {
  return $String_starts_with_go(_p_0, _s_0);
}

function $Char_to_lower(_c_0) {
  const _x_0 = char_code(_c_0);
  const _x_1 = $$Bool_to_u32($$Char_is_upper(_c_0));
  const _x_2 = (Math.imul(_x_1, 32) >>> 0);
  return char_new(((_x_0 + _x_2) >>> 0));
}

function $String_is_empty(_s_0) {
  if (_s_0 === "") {
    return true;
  } else {
    return false;
  }
}

function $String_drop($0, $1) {
  for (;;) {
    {
      const _s_0 = $0;
      const _n_0 = $1;
      if (_s_0 === "") {
        return "";
      } else {
        const _h_0 = _s_0.slice(0, char_len(_s_0));
        const _t_0 = _s_0.slice(char_len(_s_0));
        if (_n_0 == 0) {
          return (_h_0 + _t_0);
        } else {
          const _p_0 = (_n_0 - 1);
          $0 = _t_0;
          $1 = _p_0;
          continue;
        }
      }
    }
  }
}

function $String_split(_s_0, _sep_0) {
  if (_s_0 === "") {
    return {$: "Con", "head": "", "tail": {$: "Nil"}};
  } else {
    const _h_0 = _s_0.slice(0, char_len(_s_0));
    const _t_0 = _s_0.slice(char_len(_s_0));
    return $String_split_fin(_h_0, $$String_split(_t_0, _sep_0), $$Char_is_eq(_h_0, _sep_0));
  }
}

function $List_sort_0(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    const _ys_0 = {$: "Con", "head": _h_0, "tail": _t_0};
    const _n_0 = $$List_length(_ys_0);
    return $List_sort_go_0(_n_0, _n_0, $$List_sort_pairs_0(_ys_0));
  }
}

function $U32_read_go($0, $1, $2) {
  let $pc = 0;
  for (;;) switch ($pc) {
    case 0: {
      const _s_0 = $0;
      const _acc_0 = $1;
      if (_s_0 === "") {
        return {$: "Some", "value": _acc_0};
      } else {
        const _t_0 = _s_0.slice(0, char_len(_s_0));
        const _x_0 = char_code(_t_0);
        const _t_1 = _s_0.slice(char_len(_s_0));
        const _x_1 = (Math.imul(_acc_0, 10) >>> 0);
        const _x_2 = ((_x_0 - 48) >>> 0);
        const _n_0 = ((_x_1 + _x_2) >>> 0);
        const _x_3 = (10 === 0 ? 0 : (_n_0 / 10) >>> 0);
        $0 = _t_1;
        $1 = _n_0;
        $2 = (_x_3 === _acc_0);
        $pc = 1; continue;
      }
    }
    case 1: {
      const _t_0 = $0;
      const _n_0 = $1;
      const _ok_0 = $2;
      if (_ok_0) {
        $0 = _t_0;
        $1 = _n_0;
        $pc = 0; continue;
      } else {
        return {$: "None"};
      }
    }
  }
}

function $List_reverse_go($0, $1) {
  for (;;) {
    {
      const _xs_0 = $0;
      const _acc_0 = $1;
      if (_xs_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _h_0 = _xs_0["head"];
        const _t_0 = _xs_0["tail"];
        $0 = _t_0;
        $1 = {$: "Con", "head": _h_0, "tail": _acc_0};
        continue;
      }
    }
  }
}

function $Cmp_is_eq(_c_0) {
  if (_c_0.$ === "EQ") {
    return true;
  } else {
    return false;
  }
}

function $String_order(_a_0, _b_0) {
  return $String_order_go(_a_0, _b_0, {$: "EQ"});
}

function $U32_show_if(_a_0, _z_0) {
  if (_z_0) {
    return "0";
  } else {
    return $U32_show_go(10, _a_0, "");
  }
}

function $String_trim_end(_s_0) {
  return $String_reverse($$String_trim_start($$String_reverse(_s_0)));
}

function $String_trim_start($0, $1, $2) {
  let $pc = 0;
  for (;;) switch ($pc) {
    case 0: {
      const _s_0 = $0;
      if (_s_0 === "") {
        return "";
      } else {
        const _h_0 = _s_0.slice(0, char_len(_s_0));
        const _t_0 = _s_0.slice(char_len(_s_0));
        $0 = _t_0;
        $1 = _h_0;
        $2 = $$Char_is_space(_h_0);
        $pc = 1; continue;
      }
    }
    case 1: {
      const _t_0 = $0;
      const _h_0 = $1;
      const _space_0 = $2;
      if (!_space_0) {
        return (_h_0 + _t_0);
      } else {
        $0 = _t_0;
        $pc = 0; continue;
      }
    }
  }
}

function $String_starts_with_go($0, $1, $2) {
  let $pc = 0;
  for (;;) switch ($pc) {
    case 0: {
      const _p_0 = $0;
      const _s_0 = $1;
      if (_p_0 === "") {
        return true;
      } else {
        const _y_0 = _p_0.slice(0, char_len(_p_0));
        const _yt_0 = _p_0.slice(char_len(_p_0));
        if (_s_0 === "") {
          return false;
        } else {
          const _x_0 = _s_0.slice(0, char_len(_s_0));
          const _xt_0 = _s_0.slice(char_len(_s_0));
          $0 = _yt_0;
          $1 = _xt_0;
          $2 = $$Char_is_eq(_x_0, _y_0);
          $pc = 1; continue;
        }
      }
    }
    case 1: {
      const _pt_0 = $0;
      const _t_0 = $1;
      const _same_0 = $2;
      if (!_same_0) {
        return false;
      } else {
        $0 = _pt_0;
        $1 = _t_0;
        $pc = 0; continue;
      }
    }
  }
}

function $Bool_to_u32(_b_0) {
  if (!_b_0) {
    return 0;
  } else {
    return 1;
  }
}

function $Char_is_upper(_c_0) {
  const _x_0 = char_code(_c_0);
  return $Bool_and((_x_0 >= 65), (_x_0 <= 90));
}

function $String_split_fin(_c_0, _r_0, _cut_0) {
  if (!_cut_0) {
    return $String_split_push(_c_0, _r_0);
  } else {
    return {$: "Con", "head": "", "tail": _r_0};
  }
}

function $List_length(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return 0;
  } else {
    const _t_0 = _xs_0["tail"];
    return nat_chk($$List_length(_t_0) + 1);
  }
}

function $List_sort_go_0($0, $1, $2) {
  for (;;) {
    {
      const _fuel_0 = $0;
      const _n_0 = $1;
      const _runs_0 = $2;
      if (_fuel_0 == 0) {
        return $List_concat(_runs_0);
      } else {
        const _f_0 = (_fuel_0 - 1);
        if (_runs_0.$ === "Nil") {
          return {$: "Nil"};
        } else {
          const _r_0 = _runs_0["head"];
          const _t_0 = _runs_0["tail"];
          if (_t_0.$ === "Nil") {
            return _r_0;
          } else {
            const _r2_0 = _t_0["head"];
            const _rest_0 = _t_0["tail"];
            $0 = _f_0;
            $1 = _n_0;
            $2 = $$List_sort_pass_0(_n_0, {$: "Con", "head": _r_0, "tail": {$: "Con", "head": _r2_0, "tail": _rest_0}});
            continue;
          }
        }
      }
    }
  }
}

function $List_sort_pairs_0(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _x_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    if (_t_0.$ === "Nil") {
      return {$: "Con", "head": {$: "Con", "head": _x_0, "tail": {$: "Nil"}}, "tail": {$: "Nil"}};
    } else {
      const _y_0 = _t_0["head"];
      const _t_1 = _t_0["tail"];
      return {$: "Con", "head": $$List_sort_pair(_x_0, _y_0, $$util_score_le(_x_0, _y_0)), "tail": $$List_sort_pairs_0(_t_1)};
    }
  }
}

function $U32_read_if($0, $1, $2) {
  let $pc = 1;
  for (;;) switch ($pc) {
    case 0: {
      const _s_0 = $0;
      const _acc_0 = $1;
      if (_s_0 === "") {
        return {$: "Some", "value": _acc_0};
      } else {
        const _t_0 = _s_0.slice(0, char_len(_s_0));
        const _x_0 = char_code(_t_0);
        const _t_1 = _s_0.slice(char_len(_s_0));
        const _x_1 = (Math.imul(_acc_0, 10) >>> 0);
        const _x_2 = ((_x_0 - 48) >>> 0);
        const _n_0 = ((_x_1 + _x_2) >>> 0);
        const _x_3 = (10 === 0 ? 0 : (_n_0 / 10) >>> 0);
        $0 = _t_1;
        $1 = _n_0;
        $2 = (_x_3 === _acc_0);
        $pc = 1; continue;
      }
    }
    case 1: {
      const _t_0 = $0;
      const _n_0 = $1;
      const _ok_0 = $2;
      if (_ok_0) {
        $0 = _t_0;
        $1 = _n_0;
        $pc = 0; continue;
      } else {
        return {$: "None"};
      }
    }
  }
}

function $String_order_go($0, $1, $2) {
  for (;;) {
    {
      const _a_0 = $0;
      const _b_0 = $1;
      const _c_0 = $2;
      if (_a_0 === "") {
        if (_b_0 !== "") {
          if (_c_0.$ === "EQ") {
            return {$: "LT"};
          } else {
            return _c_0;
          }
        } else {
          return _c_0;
        }
      } else {
        const _t_1 = _a_0.slice(0, char_len(_a_0));
        const _x_0 = char_code(_t_1);
        const _t_2 = _a_0.slice(char_len(_a_0));
        if (_b_0 === "") {
          if (_c_0.$ === "EQ") {
            return {$: "GT"};
          } else {
            return _c_0;
          }
        } else {
          const _t_3 = _b_0.slice(0, char_len(_b_0));
          const _y_0 = char_code(_t_3);
          const _t2_0 = _b_0.slice(char_len(_b_0));
          if (_c_0.$ === "EQ") {
            $0 = _t_2;
            $1 = _t2_0;
            $2 = cmp_new(_x_0, _y_0);
            continue;
          } else {
            return _c_0;
          }
        }
      }
    }
  }
}

function $U32_show_go($0, $1, $2, $3) {
  let $pc = 0;
  for (;;) switch ($pc) {
    case 0: {
      const _f_0 = $0;
      const _n_0 = $1;
      const _acc_0 = $2;
      if (_f_0 == 0) {
        return _acc_0;
      } else {
        const _g_0 = (_f_0 - 1);
        $0 = _g_0;
        $1 = _acc_0;
        $2 = _n_0;
        $3 = (_n_0 === 0);
        $pc = 1; continue;
      }
    }
    case 1: {
      const _g_0 = $0;
      const _acc_0 = $1;
      const _n_0 = $2;
      const _z_0 = $3;
      if (_z_0) {
        return _acc_0;
      } else {
        const _x_0 = (10 === 0 ? _n_0 : _n_0 % 10);
        $0 = _g_0;
        $1 = (10 === 0 ? 0 : (_n_0 / 10) >>> 0);
        $2 = (char_new(((48 + _x_0) >>> 0)) + _acc_0);
        $pc = 0; continue;
      }
    }
  }
}

function $String_reverse(_s_0) {
  return $String_reverse_go(_s_0, "");
}

function $String_trim_start_if($0, $1, $2) {
  let $pc = 1;
  for (;;) switch ($pc) {
    case 0: {
      const _s_0 = $0;
      if (_s_0 === "") {
        return "";
      } else {
        const _h_0 = _s_0.slice(0, char_len(_s_0));
        const _t_0 = _s_0.slice(char_len(_s_0));
        $0 = _t_0;
        $1 = _h_0;
        $2 = $$Char_is_space(_h_0);
        $pc = 1; continue;
      }
    }
    case 1: {
      const _t_0 = $0;
      const _h_0 = $1;
      const _space_0 = $2;
      if (!_space_0) {
        return (_h_0 + _t_0);
      } else {
        $0 = _t_0;
        $pc = 0; continue;
      }
    }
  }
}

function $Char_is_space(_c_0) {
  const _x_0 = char_code(_c_0);
  const _x_1 = (_x_0 === 32);
  const _x_2 = $$Bool_and((_x_0 >= 9), (_x_0 <= 13));
  return (_x_1 || _x_2);
}

function $String_starts_with_go_if($0, $1, $2) {
  let $pc = 1;
  for (;;) switch ($pc) {
    case 0: {
      const _p_0 = $0;
      const _s_0 = $1;
      if (_p_0 === "") {
        return true;
      } else {
        const _y_0 = _p_0.slice(0, char_len(_p_0));
        const _yt_0 = _p_0.slice(char_len(_p_0));
        if (_s_0 === "") {
          return false;
        } else {
          const _x_0 = _s_0.slice(0, char_len(_s_0));
          const _xt_0 = _s_0.slice(char_len(_s_0));
          $0 = _yt_0;
          $1 = _xt_0;
          $2 = $$Char_is_eq(_x_0, _y_0);
          $pc = 1; continue;
        }
      }
    }
    case 1: {
      const _pt_0 = $0;
      const _t_0 = $1;
      const _same_0 = $2;
      if (!_same_0) {
        return false;
      } else {
        $0 = _pt_0;
        $1 = _t_0;
        $pc = 0; continue;
      }
    }
  }
}

function $String_split_push(_c_0, _ps_0) {
  if (_ps_0.$ === "Nil") {
    return {$: "Con", "head": (_c_0 + ""), "tail": {$: "Nil"}};
  } else {
    const _h_0 = _ps_0["head"];
    const _t_0 = _ps_0["tail"];
    return {$: "Con", "head": (_c_0 + _h_0), "tail": _t_0};
  }
}

function $List_concat(_xss_0) {
  if (_xss_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _xss_0["head"];
    const _t_0 = _xss_0["tail"];
    return $List_append(_h_0, $$List_concat(_t_0));
  }
}

function $List_sort_pass_0(_n_0, _runs_0) {
  if (_runs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _r_0 = _runs_0["head"];
    const _t_0 = _runs_0["tail"];
    if (_t_0.$ === "Nil") {
      return {$: "Con", "head": _r_0, "tail": {$: "Nil"}};
    } else {
      const _r2_0 = _t_0["head"];
      const _rest_0 = _t_0["tail"];
      return {$: "Con", "head": $$List_merge_go_0(_n_0, {$: "Tuple", "fst": {$: "Nil"}, "snd": {$: "Tuple", "fst": _r_0, "snd": _r2_0}}), "tail": $$List_sort_pass_0(_n_0, _rest_0)};
    }
  }
}

function $List_sort_pair(_x_0, _y_0, _le_0) {
  if (_le_0) {
    return {$: "Con", "head": _x_0, "tail": {$: "Con", "head": _y_0, "tail": {$: "Nil"}}};
  } else {
    return {$: "Con", "head": _y_0, "tail": {$: "Con", "head": _x_0, "tail": {$: "Nil"}}};
  }
}

function $U32_show_fin($0, $1, $2, $3) {
  let $pc = 1;
  for (;;) switch ($pc) {
    case 0: {
      const _f_0 = $0;
      const _n_0 = $1;
      const _acc_0 = $2;
      if (_f_0 == 0) {
        return _acc_0;
      } else {
        const _g_0 = (_f_0 - 1);
        $0 = _g_0;
        $1 = _acc_0;
        $2 = _n_0;
        $3 = (_n_0 === 0);
        $pc = 1; continue;
      }
    }
    case 1: {
      const _g_0 = $0;
      const _acc_0 = $1;
      const _n_0 = $2;
      const _z_0 = $3;
      if (_z_0) {
        return _acc_0;
      } else {
        const _x_0 = (10 === 0 ? _n_0 : _n_0 % 10);
        $0 = _g_0;
        $1 = (10 === 0 ? 0 : (_n_0 / 10) >>> 0);
        $2 = (char_new(((48 + _x_0) >>> 0)) + _acc_0);
        $pc = 0; continue;
      }
    }
  }
}

function $String_reverse_go($0, $1) {
  for (;;) {
    {
      const _s_0 = $0;
      const _acc_0 = $1;
      if (_s_0 === "") {
        return _acc_0;
      } else {
        const _h_0 = _s_0.slice(0, char_len(_s_0));
        const _t_0 = _s_0.slice(char_len(_s_0));
        $0 = _t_0;
        $1 = (_h_0 + _acc_0);
        continue;
      }
    }
  }
}

function $List_append(_xs_0, _ys_0) {
  if (_xs_0.$ === "Nil") {
    return _ys_0;
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    return {$: "Con", "head": _h_0, "tail": $$List_append(_t_0, _ys_0)};
  }
}

function $List_merge_go_0($0, $1) {
  for (;;) {
    {
      const _fuel_0 = $0;
      const _st_0 = $1;
      if (_fuel_0 == 0) {
        const _acc_0 = _st_0["fst"];
        const _t_0 = _st_0["snd"];
        const _xs_0 = _t_0["fst"];
        const _ys_0 = _t_0["snd"];
        return $List_reverse_go(_acc_0, $$List_append(_xs_0, _ys_0));
      } else {
        const _f_0 = (_fuel_0 - 1);
        const _acc_1 = _st_0["fst"];
        const _t_1 = _st_0["snd"];
        const _t_2 = _t_1["fst"];
        if (_t_2.$ === "Nil") {
          const _t_3 = _t_1["snd"];
          if (_t_3.$ === "Nil") {
            return $List_reverse_go(_acc_1, {$: "Nil"});
          } else {
            const _y_0 = _t_3["head"];
            const _yt_0 = _t_3["tail"];
            return $List_reverse_go(_acc_1, {$: "Con", "head": _y_0, "tail": _yt_0});
          }
        } else {
          const _x_0 = _t_2["head"];
          const _xt_0 = _t_2["tail"];
          const _t_4 = _t_1["snd"];
          if (_t_4.$ === "Nil") {
            return $List_reverse_go(_acc_1, {$: "Con", "head": _x_0, "tail": _xt_0});
          } else {
            const _y_1 = _t_4["head"];
            const _yt_1 = _t_4["tail"];
            $0 = _f_0;
            $1 = $$List_merge_step(_acc_1, _x_0, _xt_0, _y_1, _yt_1, $$util_score_le(_x_0, _y_1));
            continue;
          }
        }
      }
    }
  }
}

function $List_merge_step(_acc_0, _x_0, _xt_0, _y_0, _yt_0, _le_0) {
  if (!_le_0) {
    return {$: "Tuple", "fst": {$: "Con", "head": _y_0, "tail": _acc_0}, "snd": {$: "Tuple", "fst": {$: "Con", "head": _x_0, "tail": _xt_0}, "snd": _yt_0}};
  } else {
    return {$: "Tuple", "fst": {$: "Con", "head": _x_0, "tail": _acc_0}, "snd": {$: "Tuple", "fst": _xt_0, "snd": {$: "Con", "head": _y_0, "tail": _yt_0}}};
  }
}

const $$0x81c67699424929b5c44cd8577e18117f_src_value_span_str = $0x81c67699424929b5c44cd8577e18117f_src_value_span_str;
const $$Char_is_eq = $Char_is_eq;
const $$0x81c67699424929b5c44cd8577e18117f_src_value_arr_go = $0x81c67699424929b5c44cd8577e18117f_src_value_arr_go;
const $$0x81c67699424929b5c44cd8577e18117f_src_value_obj_go = $0x81c67699424929b5c44cd8577e18117f_src_value_obj_go;
const $$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_lead = $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_lead;
const $$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_expmark = $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_expmark;
const $$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_digit = $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_digit;
const $$Char_to_u32 = $Char_to_u32;
const $$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step = $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step;
const $$String_to_list = $String_to_list;
const $$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok = $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok;
const $$0x81c67699424929b5c44cd8577e18117f_src_value_find_eq = $0x81c67699424929b5c44cd8577e18117f_src_value_find_eq;
const $$0x81c67699424929b5c44cd8577e18117f_src_value_span_eq = $0x81c67699424929b5c44cd8577e18117f_src_value_span_eq;
const $$0x81c67699424929b5c44cd8577e18117f_src_value_wf_go = (a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_wf_go(a0,a1));
const $$Bool_not = $Bool_not;
const $$0x81c67699424929b5c44cd8577e18117f_src_value_len_go = $0x81c67699424929b5c44cd8577e18117f_src_value_len_go;
const $$0x81c67699424929b5c44cd8577e18117f_src_value_f32_top = $0x81c67699424929b5c44cd8577e18117f_src_value_f32_top;
const $$Bool_pick = $Bool_pick;
const $$Char_from_u32 = $Char_from_u32;
const $$0x81c67699424929b5c44cd8577e18117f_src_lex_unescape = $0x81c67699424929b5c44cd8577e18117f_src_lex_unescape;
const $$Bool_and = $Bool_and;
const $$0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_sur = $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_sur;
const $$0x81c67699424929b5c44cd8577e18117f_src_lex_hex = $0x81c67699424929b5c44cd8577e18117f_src_lex_hex;
const $$0x81c67699424929b5c44cd8577e18117f_src_lex_hex_ok = $0x81c67699424929b5c44cd8577e18117f_src_lex_hex_ok;
const $$0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_pair = $0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_pair;
const $$0x81c67699424929b5c44cd8577e18117f_src_lex_text = $0x81c67699424929b5c44cd8577e18117f_src_lex_text;
const $$0x81c67699424929b5c44cd8577e18117f_src_lex_classify = $0x81c67699424929b5c44cd8577e18117f_src_lex_classify;
const $$0x81c67699424929b5c44cd8577e18117f_src_lex_feed = $0x81c67699424929b5c44cd8577e18117f_src_lex_feed;
const $$0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_push = $0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_push;
const $$0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_rev = $0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_rev;
const $$0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_feed = $0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_feed;
const $$String_eq = $String_eq;
const $$0x81c67699424929b5c44cd8577e18117f_src_parse_put_pair = $0x81c67699424929b5c44cd8577e18117f_src_parse_put_pair;
const $$0x81c67699424929b5c44cd8577e18117f_src_parse_put_text = $0x81c67699424929b5c44cd8577e18117f_src_parse_put_text;
const $$0x81c67699424929b5c44cd8577e18117f_src_parse_step_ready = $0x81c67699424929b5c44cd8577e18117f_src_parse_step_ready;
const $$0x81c67699424929b5c44cd8577e18117f_src_parse_word = $0x81c67699424929b5c44cd8577e18117f_src_parse_word;
const $$0x81c67699424929b5c44cd8577e18117f_src_parse_word_ok = $0x81c67699424929b5c44cd8577e18117f_src_parse_word_ok;
const $$0x81c67699424929b5c44cd8577e18117f_src_value_reverse = $0x81c67699424929b5c44cd8577e18117f_src_value_reverse;
const $$0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_go = $0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_go;
const $$0x81c67699424929b5c44cd8577e18117f_src_parse_step = $0x81c67699424929b5c44cd8577e18117f_src_parse_step;
const $$0x81c67699424929b5c44cd8577e18117f_src_lex_tokens = $0x81c67699424929b5c44cd8577e18117f_src_lex_tokens;
const $$0x81c67699424929b5c44cd8577e18117f_src_parse_run = $0x81c67699424929b5c44cd8577e18117f_src_parse_run;
const $$0x81c67699424929b5c44cd8577e18117f_src_print_escape_nib = $0x81c67699424929b5c44cd8577e18117f_src_print_escape_nib;
const $$String_from_list = $String_from_list;
const $$0x81c67699424929b5c44cd8577e18117f_src_print_escape_rest = $0x81c67699424929b5c44cd8577e18117f_src_print_escape_rest;
const $$0x81c67699424929b5c44cd8577e18117f_src_print_scalar = $0x81c67699424929b5c44cd8577e18117f_src_print_scalar;
const $$0x81c67699424929b5c44cd8577e18117f_src_print_escape_char = $0x81c67699424929b5c44cd8577e18117f_src_print_escape_char;
const $$0x81c67699424929b5c44cd8577e18117f_src_print_escape = $0x81c67699424929b5c44cd8577e18117f_src_print_escape;
const $$0x81c67699424929b5c44cd8577e18117f_src_print_print = $0x81c67699424929b5c44cd8577e18117f_src_print_print;
const $$0x81c67699424929b5c44cd8577e18117f_src_print_quote = $0x81c67699424929b5c44cd8577e18117f_src_print_quote;
const $$0x81c67699424929b5c44cd8577e18117f_src_print_pretty_go = $0x81c67699424929b5c44cd8577e18117f_src_print_pretty_go;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_place_spot = $0x81c67699424929b5c44cd8577e18117f_src_pull_place_spot;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_str_ev = $0x81c67699424929b5c44cd8577e18117f_src_pull_str_ev;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_expect_val = $0x81c67699424929b5c44cd8577e18117f_src_pull_expect_val;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_expect_str_for = $0x81c67699424929b5c44cd8577e18117f_src_pull_expect_str_for;
const $$0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_done = $0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_done;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_word_special = $0x81c67699424929b5c44cd8577e18117f_src_pull_word_special;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_word_decide = $0x81c67699424929b5c44cd8577e18117f_src_pull_word_decide;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_word_forget = $0x81c67699424929b5c44cd8577e18117f_src_pull_word_forget;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_word_drop = $0x81c67699424929b5c44cd8577e18117f_src_pull_word_drop;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_word_kind = $0x81c67699424929b5c44cd8577e18117f_src_pull_word_kind;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_see_more = $0x81c67699424929b5c44cd8577e18117f_src_pull_see_more;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_word_run = $0x81c67699424929b5c44cd8577e18117f_src_pull_word_run;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_copy_rev = $0x81c67699424929b5c44cd8577e18117f_src_pull_copy_rev;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_span_kind_of = $0x81c67699424929b5c44cd8577e18117f_src_pull_span_kind_of;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur = $0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_idle_eof = $0x81c67699424929b5c44cd8577e18117f_src_pull_idle_eof;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst = $0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_err_st = $0x81c67699424929b5c44cd8577e18117f_src_pull_err_st;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_quote_first = $0x81c67699424929b5c44cd8577e18117f_src_pull_quote_first;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_look_plan = $0x81c67699424929b5c44cd8577e18117f_src_pull_look_plan;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_span_advance = $0x81c67699424929b5c44cd8577e18117f_src_pull_span_advance;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_copy_hit = $0x81c67699424929b5c44cd8577e18117f_src_pull_copy_hit;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_esc_hit = $0x81c67699424929b5c44cd8577e18117f_src_pull_esc_hit;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_uni_hit = $0x81c67699424929b5c44cd8577e18117f_src_pull_uni_hit;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_hi_hit = $0x81c67699424929b5c44cd8577e18117f_src_pull_hi_hit;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_hiesc_hit = $0x81c67699424929b5c44cd8577e18117f_src_pull_hiesc_hit;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_lo_hit = $0x81c67699424929b5c44cd8577e18117f_src_pull_lo_hit;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_sk_advance = $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_advance;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_sk_esc = $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_esc;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_sk_uni = $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_uni;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_sk_hi = $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_hi;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_sk_hiesc = $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_hiesc;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_sk_lo_go = $0x81c67699424929b5c44cd8577e18117f_src_pull_sk_lo_go;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_next_leaf = $0x81c67699424929b5c44cd8577e18117f_src_pull_next_leaf;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_next_run = $0x81c67699424929b5c44cd8577e18117f_src_pull_next_run;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_next_levels = $0x81c67699424929b5c44cd8577e18117f_src_pull_next_levels;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_next_grow = $0x81c67699424929b5c44cd8577e18117f_src_pull_next_grow;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_next_ended = $0x81c67699424929b5c44cd8577e18117f_src_pull_next_ended;
const $$0x81c67699424929b5c44cd8577e18117f_src_pull_next_walk = $0x81c67699424929b5c44cd8577e18117f_src_pull_next_walk;
const $$0x81c67699424929b5c44cd8577e18117f_main_parse = $0x81c67699424929b5c44cd8577e18117f_main_parse;
const $$0x81c67699424929b5c44cd8577e18117f_main_get = $0x81c67699424929b5c44cd8577e18117f_main_get;
const $$0x81c67699424929b5c44cd8577e18117f_main_at = (a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_at(a0,a1));
const $$0x81c67699424929b5c44cd8577e18117f_main_as_str = $0x81c67699424929b5c44cd8577e18117f_main_as_str;
const $$0x81c67699424929b5c44cd8577e18117f_main_as_u32 = $0x81c67699424929b5c44cd8577e18117f_main_as_u32;
const $$0x81c67699424929b5c44cd8577e18117f_main_as_bool = $0x81c67699424929b5c44cd8577e18117f_main_as_bool;
const $$json_get = $json_get;
const $$json_hex_digit = $json_hex_digit;
const $$json_escape = $json_escape;
const $$json_str = $json_str;
const $$U32_show = $U32_show;
const $$json_bool_s = $json_bool_s;
const $$json_join_comma = $json_join_comma;
const $$json_quote_list = $json_quote_list;
const $$String_trim = $String_trim;
const $$String_to_lower = $String_to_lower;
const $$String_starts_with = $String_starts_with;
const $$types_gid_or = $types_gid_or;
const $$util_u32_max = $util_u32_max;
const $$util_pick_u32 = $util_pick_u32;
const $$util_char_utf8_len = $util_char_utf8_len;
const $$util_fold_accent_code = $util_fold_accent_code;
const $$Char_to_lower = $Char_to_lower;
const $$util_is_punct_code = $util_is_punct_code;
const $$util_norm_char_code = $util_norm_char_code;
const $$util_norm_collapse = $util_norm_collapse;
const $$util_norm_text = $util_norm_text;
const $$String_is_empty = $String_is_empty;
const $$util_strip_prefix_if = $util_strip_prefix_if;
const $$util_lcg_next = $util_lcg_next;
const $$util_tag_with_rng = $util_tag_with_rng;
const $$util_sort_keyed = $util_sort_keyed;
const $$util_untag_list = $util_untag_list;
const $$util_kv_get = (a0,a1,a2) => run_loop($util_kv_get(a0,a1,a2));
const $$U32_read = $U32_read;
const $$util_kv_del = $util_kv_del;
const $$util_filter_prompts_tag = $util_filter_prompts_tag;
const $$util_empty_prompt = $util_empty_prompt;
const $$util_find_player = (a0,a1) => run_loop($util_find_player(a0,a1));
const $$util_reset_scores = $util_reset_scores;
const $$util_player_ids = $util_player_ids;
const $$json_field_str = $json_field_str;
const $$json_field_u32 = $json_field_u32;
const $$json_field_bool = $json_field_bool;
const $$util_entries_for_slot = $util_entries_for_slot;
const $$util_str_len_u32 = $util_str_len_u32;
const $$util_u32_sub_sat = $util_u32_sub_sat;
const $$util_is_adj_swap = $util_is_adj_swap;
const $$util_str_tail = $util_str_tail;
const $$util_bool_and_lazy = (a0,a1) => run_loop($util_bool_and_lazy(a0,a1));
const $$util_edit_dist_le_go = (a0,a1,a2,a3) => run_loop($util_edit_dist_le_go(a0,a1,a2,a3));
const $$util_u32_abs_diff = $util_u32_abs_diff;
const $$util_u32_min = $util_u32_min;
const $$util_strip_article = $util_strip_article;
const $$util_edit_dist_le = (a0,a1,a2) => run_loop($util_edit_dist_le(a0,a1,a2));
const $$util_str_contains_norm = (a0,a1) => run_loop($util_str_contains_norm(a0,a1));
const $$util_votes_for_slot = $util_votes_for_slot;
const $$json_obj = $json_obj;
const $$util_standings_json_go = $util_standings_json_go;
const $$util_sort_players_desc = $util_sort_players_desc;
const $$util_first_player_name = $util_first_player_name;
const $$json_arr = $json_arr;
const $$json_field = $json_field;
const $$ui_layout_bool_and_lazy = (a0,a1) => run_loop($ui_layout_bool_and_lazy(a0,a1));
const $$util_bool_or_lazy = (a0,a1) => run_loop($util_bool_or_lazy(a0,a1));
const $$ui_layout_u32_add_le = (a0,a1,a2) => run_loop($ui_layout_u32_add_le(a0,a1,a2));
const $$ui_layout_phone_touch_height = $ui_layout_phone_touch_height;
const $$ui_layout_split_h = $ui_layout_split_h;
const $$ui_layout_split_v = $ui_layout_split_v;
const $$util_u32_clamp = $util_u32_clamp;
const $$ui_layout_rect_inside = (a0,a1) => run_loop($ui_layout_rect_inside(a0,a1));
const $$ui_layout_rect_disjoint = (a0,a1) => run_loop($ui_layout_rect_disjoint(a0,a1));
const $$ui_layout_rect_h = $ui_layout_rect_h;
const $$ui_layout_px_str = $ui_layout_px_str;
const $$ui_layout_rect_w = $ui_layout_rect_w;
const $$ui_layout_tv_stage_w = $ui_layout_tv_stage_w;
const $$ui_layout_tv_title_px = $ui_layout_tv_title_px;
const $$ui_layout_tv_prompt_px = $ui_layout_tv_prompt_px;
const $$ui_layout_tv_answer_px = $ui_layout_tv_answer_px;
const $$ui_layout_tv_body_px = $ui_layout_tv_body_px;
const $$ui_layout_tv_meta_px = $ui_layout_tv_meta_px;
const $$ui_layout_pick_layout = $ui_layout_pick_layout;
const $$ui_layout_grid_cols_for_count = $ui_layout_grid_cols_for_count;
const $$ui_layout_compute_tv_layout = $ui_layout_compute_tv_layout;
const $$ui_layout_layout_main_h = $ui_layout_layout_main_h;
const $$ui_layout_grid_cols_for_vp = $ui_layout_grid_cols_for_vp;
const $$ui_layout_compute_tv_grid = $ui_layout_compute_tv_grid;
const $$ui_layout_pick_sep_h_coord = (a0,a1,a2,a3,a4,a5) => run_loop($ui_layout_pick_sep_h_coord(a0,a1,a2,a3,a4,a5));
const $$ui_layout_pick_sep_v_coord = (a0,a1,a2,a3,a4,a5) => run_loop($ui_layout_pick_sep_v_coord(a0,a1,a2,a3,a4,a5));
const $$ui_layout_boxes_disjoint_gap = (a0,a1,a2) => run_loop($ui_layout_boxes_disjoint_gap(a0,a1,a2));
const $$util_if_lazy = (a0,a1,a2) => run_loop($util_if_lazy(a0,a1,a2));
const $$ui_layout_pen_depth = $ui_layout_pen_depth;
const $$ui_layout_box_is_pinned = $ui_layout_box_is_pinned;
const $$ui_layout_clamp_all_boxes = $ui_layout_clamp_all_boxes;
const $$ui_layout_separate_pair_mode = (a0,a1,a2,a3,a4,a5) => run_loop($ui_layout_separate_pair_mode(a0,a1,a2,a3,a4,a5));
const $$ui_layout_clamp_box_to_vp = $ui_layout_clamp_box_to_vp;
const $$ui_layout_resolve_pass = $ui_layout_resolve_pass;
const $$ui_layout_count_overlaps_against = $ui_layout_count_overlaps_against;
const $$ui_layout_box_x = $ui_layout_box_x;
const $$ui_layout_box_y = $ui_layout_box_y;
const $$ui_layout_box_id = $ui_layout_box_id;
const $$ui_layout_signed_diff_str = (a0,a1) => run_loop($ui_layout_signed_diff_str(a0,a1));
const $$json_get_u32 = $json_get_u32;
const $$json_get_bool = $json_get_bool;
const $$ui_layout_parse_box_list = $ui_layout_parse_box_list;
const $$json_parse = $json_parse;
const $$json_get_arr = $json_get_arr;
const $$ui_layout_resolve_box_list = $ui_layout_resolve_box_list;
const $$ui_layout_build_shifts_go = $ui_layout_build_shifts_go;
const $$ui_layout_rev_strs_go = $ui_layout_rev_strs_go;
const $$util_list_len_u32 = $util_list_len_u32;
const $$ui_layout_count_box_overlaps = $ui_layout_count_box_overlaps;
const $$ui_scene3d_pedestal_pair_disjoint = $ui_scene3d_pedestal_pair_disjoint;
const $$ui_scene3d_pedestal_disjoint_all = (a0,a1) => run_loop($ui_scene3d_pedestal_disjoint_all(a0,a1));
const $$ui_scene3d_arc_slot = $ui_scene3d_arc_slot;
const $$ui_scene3d_slot_for_index = $ui_scene3d_slot_for_index;
const $$ui_scene3d_default_color = $ui_scene3d_default_color;
const $$ui_scene3d_pedestal_at_pos = $ui_scene3d_pedestal_at_pos;
const $$ui_scene3d_pedestals_for_count_go = $ui_scene3d_pedestals_for_count_go;
const $$ui_scene3d_fmt_two_digits = $ui_scene3d_fmt_two_digits;
const $$ui_scene3d_fmt_pos_cm = $ui_scene3d_fmt_pos_cm;
const $$util_pick_a = $util_pick_a;
const $$ui_scene3d_fmt_shifted_cm = $ui_scene3d_fmt_shifted_cm;
const $$json_get_str = $json_get_str;
const $$ui_scene3d_pedestal_height_cm = $ui_scene3d_pedestal_height_cm;
const $$ui_scene3d_build_player_ped_json = $ui_scene3d_build_player_ped_json;
const $$ui_scene3d_players_to_peds_json = (a0,a1,a2,a3,a4) => run_loop($ui_scene3d_players_to_peds_json(a0,a1,a2,a3,a4));
const $$ui_scene3d_is_confetti_phase = (a0) => run_loop($ui_scene3d_is_confetti_phase(a0));
const $$ui_scene3d_is_podium_phase = (a0) => run_loop($ui_scene3d_is_podium_phase(a0));
const $$ui_scene3d_bool_and_lazy = (a0,a1) => run_loop($ui_scene3d_bool_and_lazy(a0,a1));
const $$util_pick_str = $util_pick_str;
const $$ui_scene3d_max_score_go = $ui_scene3d_max_score_go;
const $$ui_scene3d_camera_y_cm = $ui_scene3d_camera_y_cm;
const $$ui_scene3d_camera_z_cm = $ui_scene3d_camera_z_cm;
const $$ui_scene3d_spotlight_intensity = $ui_scene3d_spotlight_intensity;
const $$ui_scene3d_palette_for_game = $ui_scene3d_palette_for_game;
const $$util_utf8_byte_len = $util_utf8_byte_len;
const $$ui_canvas_canvas_max_bytes = $ui_canvas_canvas_max_bytes;
const $$ui_canvas_canvas_v2_within_limit = $ui_canvas_canvas_v2_within_limit;
const $$util_bool_not = $util_bool_not;
const $$json_has = (a0,a1) => run_loop($json_has(a0,a1));
const $$json_is_ok = $json_is_ok;
const $$ui_audio_theme_name = (a0) => run_loop($ui_audio_theme_name(a0));
const $$ui_audio_base_bpm_for = (a0) => run_loop($ui_audio_base_bpm_for(a0));
const $$ui_audio_is_timed_interactive = (a0) => run_loop($ui_audio_is_timed_interactive(a0));
const $$ui_audio_section_for = $ui_audio_section_for;
const $$ui_audio_music_bpm_val = $ui_audio_music_bpm_val;
const $$ui_audio_energy_for = (a0) => run_loop($ui_audio_energy_for(a0));
const $$ui_audio_swing_for = (a0) => run_loop($ui_audio_swing_for(a0));
const $$json_get_obj = $json_get_obj;
const $$ui_audio_phase_cue_for = (a0,a1,a2,a3,a4) => run_loop($ui_audio_phase_cue_for(a0,a1,a2,a3,a4));
const $$ui_audio_push_cue_if = $ui_audio_push_cue_if;
const $$types_game_id_from_str = $types_game_id_from_str;
const $$ui_custom_count_valid_custom_items = $ui_custom_count_valid_custom_items;
const $$ui_custom_is_valid_custom_game = $ui_custom_is_valid_custom_game;
const $$ui_spiral_slot_x_pm = $ui_spiral_slot_x_pm;
const $$ui_spiral_slot_y_pm = $ui_spiral_slot_y_pm;
const $$ui_spiral_slot_scale = $ui_spiral_slot_scale;
const $$ui_spiral_slot_ring = $ui_spiral_slot_ring;
const $$ui_spiral_slot_in_bounds = $ui_spiral_slot_in_bounds;
const $$ui_spiral_slot_clears_hub = $ui_spiral_slot_clears_hub;
const $$ui_spiral_sum_y_range = $ui_spiral_sum_y_range;
const $$ui_spiral_slot_rot_str = $ui_spiral_slot_rot_str;
const $$ui_spiral_slot_json = $ui_spiral_slot_json;
const $$ui_spiral_clue_spiral_layout_go = $ui_spiral_clue_spiral_layout_go;
const $$ui_palette_srgb_knot = $ui_palette_srgb_knot;
const $$ui_palette_srgb_lin_10000 = $ui_palette_srgb_lin_10000;
const $$ui_palette_rel_lum_10000 = $ui_palette_rel_lum_10000;
const $$ui_palette_hex_byte = $ui_palette_hex_byte;
const $$ui_palette_shared_topbar_bg = $ui_palette_shared_topbar_bg;
const $$ui_palette_shared_topbar_ink = $ui_palette_shared_topbar_ink;
const $$ui_palette_shared_disabled_bg = $ui_palette_shared_disabled_bg;
const $$ui_palette_shared_disabled_ink = $ui_palette_shared_disabled_ink;
const $$ui_palette_contrast_rgb = $ui_palette_contrast_rgb;
const $$ui_palette_palette_for_world = $ui_palette_palette_for_world;
const $$ui_palette_world_wcag_aa = (a0) => run_loop($ui_palette_world_wcag_aa(a0));
const $$ui_palette_world_plaques_aaa = (a0) => run_loop($ui_palette_world_plaques_aaa(a0));
const $$ui_palette_rgb_hex = $ui_palette_rgb_hex;
const $$ui_palette_world_idx = $ui_palette_world_idx;
const $$ui_scaling_clamp_team_count = $ui_scaling_clamp_team_count;
const $$ui_scaling_active_cast_count = $ui_scaling_active_cast_count;
const $$is_angle_code = $is_angle_code;
const $$html_escape = $html_escape;
const $$json_as_bool = $json_as_bool;
const $$bool_eq = $bool_eq;
const $$json_as_u32 = $json_as_u32;
const $$json_as_str = $json_as_str;
const $$scalar_or_empty = (a0) => run_loop($scalar_or_empty(a0));
const $$append_key_part = $append_key_part;
const $$add_field_cursor = $add_field_cursor;
const $$find_my_submitted = (a0,a1) => run_loop($find_my_submitted(a0,a1));
const $$extract_view_cursor = $extract_view_cursor;
const $$lobby_cursor_extra = (a0,a1,a2,a3) => run_loop($lobby_cursor_extra(a0,a1,a2,a3));
const $$phase_sfx_cue = $phase_sfx_cue;
const $$first_nonempty = $first_nonempty;
const $$String_order = $String_order;
const $$String_trim_start = $String_trim_start;
const $$Char_is_upper = $Char_is_upper;
const $$Bool_to_u32 = $Bool_to_u32;
const $$String_split = $String_split;
const $$List_length = $List_length;
const $$List_sort_pairs_0 = $List_sort_pairs_0;
const $$String_reverse = $String_reverse;
const $$Char_is_space = $Char_is_space;
const $$List_sort_pass_0 = $List_sort_pass_0;
const $$util_score_le = $util_score_le;
const $$List_sort_pair = $List_sort_pair;
const $$List_concat = $List_concat;
const $$List_merge_go_0 = $List_merge_go_0;
const $$List_append = $List_append;
const $$List_merge_step = $List_merge_step;
const TAB_0 = [16, 26, 40];
const TAB_1 = [3, 7, 13];
const TAB_2 = [500, 760, 825, 735, 500, 265, 175, 240, 865, 880, 665, 335, 120, 135, 835, 500, 165, 680, 500];
const TAB_3 = [120, 230, 385, 565, 625, 565, 385, 230, 245, 525, 725, 725, 525, 250, 740, 815, 740, 875, 130];
const TAB_4 = [100, 98, 96, 95, 95, 95, 96, 96, 90, 90, 88, 88, 88, 88, 84, 85, 84, 82, 100];
const TAB_5 = [0, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 0];
const TAB_6 = [0, 50, 144, 296, 513, 782, 1169, 1620, 2159, 2789, 3515, 4342, 5271, 6308, 7454, 8714, 10000];export default {
  "0x81c67699424929b5c44cd8577e18117f/src/lazy:stop": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lazy_stop(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/value:span.str": run_lib((a0,a1,a2) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_span_str(str_in(a0),a1,a2))), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/value:span.eq.go": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_span_eq_go(str_in(a0),a1,a2,str_in(a3),a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/value:span.eq": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_span_eq(str_in(a0),a1,str_in(a2))), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/value:reverse": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_reverse(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:arr.go": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_arr_go(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:arr": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_arr(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:obj.go": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_obj_go(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:obj": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_obj(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:null": run_lib(() => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_null()), 0),
  "0x81c67699424929b5c44cd8577e18117f/src/value:bool": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_bool(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:str": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_str(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.go": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_go(str_in(a0),a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.digit": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_digit(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.expmark": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_expmark(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.lead": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_lead(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.lead": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_lead(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.int.go": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_int_go(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.int": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_int(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.start.go": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_start_go(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.start": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_start(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.mark.go": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_mark_go(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.mark": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_mark(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.body.digit": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_body_digit(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.body.other.go": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_body_other_go(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.body.other": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_body_other(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.body.go": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_body_go(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.body": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_body(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.frac.other": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_frac_other(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.frac.go": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_frac_go(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.frac": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_frac(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.expd.go": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_expd_go(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.expd": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_expd(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.exps.minus.go": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_exps_minus_go(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.exps.minus": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_exps_minus(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.exps.go": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_exps_go(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step.exps": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step_exps(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.step": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_step(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.done": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_done(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok.go": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok_go(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num.ok": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num_ok(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:num": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_num(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:find.eq.go": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_find_eq_go(str_in(a0),str_in(a1),a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/value:find.eq": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_find_eq(str_in(a0),str_in(a1))), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:find.at": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_find_at(a0,str_in(a1),a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/value:find": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_find(a0,str_in(a1))), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:get": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_get(a0,str_in(a1))), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:at.go": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_at_go(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:at": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_at(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:wf.go": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_wf_go(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:wf": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_wf(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:has.go": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_has_go(a0,str_in(a1))), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:has": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_has(a0,str_in(a1))), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:len.go": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_len_go(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:len": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_len(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:as_str": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_as_str(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:as_bool": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_as_bool(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:as_num": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_as_num(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:as_u32": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_as_u32(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:f32.top": run_lib(() => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_f32_top()), 0),
  "0x81c67699424929b5c44cd8577e18117f/src/value:f32.fit.go": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_f32_fit_go(Math.fround(a0),a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/value:f32.fit": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_f32_fit(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/value:as_f32": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_value_as_f32(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:classify.go": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_classify_go(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:classify": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_classify(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:text.go": run_lib((a0,a1) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_text_go(a0,str_in(a1)))), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:text": run_lib((a0) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_text(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:unescape.go": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_unescape_go(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:unescape": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_unescape(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:escape.put": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_escape_put(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:escape.go": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_escape_go(str_in(a0),a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:escape": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_escape(str_in(a0),a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:hex.ok": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_hex_ok(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:hex": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_hex(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:unicode.sur.lo": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_sur_lo(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:unicode.sur.hi": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_sur_hi(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:unicode.sur": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_sur(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:unicode.pair": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_pair(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:unicode.end.go": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_end_go(a0,a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:unicode.end": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_end(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:unicode.put": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_put(nat_in(a0),a1,a2,a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:unicode.go": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_go(nat_in(a0),a1,str_in(a2),a3,a4,a5)), 6),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:unicode": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_unicode(nat_in(a0),a1,str_in(a2),a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:unicode.low.end.go": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_low_end_go(a0,a1,a2,a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:unicode.low.end": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_low_end(a0,a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:unicode.low.put": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_low_put(nat_in(a0),a1,a2,a3,a4,a5)), 6),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:unicode.low.go": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_low_go(nat_in(a0),a1,a2,str_in(a3),a4,a5,a6)), 7),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:unicode.low": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_unicode_low(nat_in(a0),a1,a2,str_in(a3),a4,a5)), 6),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:step.str.go": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_step_str_go(str_in(a0),a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:step.str": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_step_str(str_in(a0),a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:step.hi.go": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_step_hi_go(a0,a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:step.hi": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_step_hi(a0,str_in(a1),a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:step.hiesc.go": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_step_hiesc_go(a0,a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:step.hiesc": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_step_hiesc(a0,str_in(a1),a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:step": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_step(a0,a1,str_in(a2),a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:feed": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_feed(str_in(a0),a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:run": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_run(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:finish": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_finish(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:tokens.rev": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_rev(str_in(a0),a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:tokens.push": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_push(str_in(a0),a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:tokens.hit": run_lib((a0,a1,a2,a3,a4,a5,a6,a7) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_hit(str_in(a0),str_in(a1),str_in(a2),a3,a4,a5,a6,a7)), 8),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:tokens.done": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_done(str_in(a0),a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:tokens.end": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_end(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:tokens.feed": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_feed(str_in(a0),str_in(a1),a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:tokens.go": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_tokens_go(str_in(a0),a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/lex:tokens": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_lex_tokens(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:word.ok": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_word_ok(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:word": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_word(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:step.ready": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_step_ready(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:put.pair": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_put_pair(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:put.text": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_put_text(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:put": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_put(a0,a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:put.str": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_put_str(a0,a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:step.open_arr.go": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_step_open_arr_go(a0,a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:step.open_arr": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_step_open_arr(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:step.open_obj.go": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_step_open_obj_go(a0,a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:step.open_obj": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_step_open_obj(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:step.comma": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_step_comma(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:step.colon": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_step_colon(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:step.word.go": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_step_word_go(str_in(a0),a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:step.word": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_step_word(str_in(a0),a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:close_arr": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_close_arr(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:close_obj": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_close_obj(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:step.span.ok": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_ok(str_in(a0),a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:step.span.use": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_use(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:step.span.chk": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_chk(str_in(a0),a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:step.span.go": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_go(str_in(a0),a1,a2,a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:step.span.use2": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_use2(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:step.span.open": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_step_span_open(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:step.span": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_step_span(str_in(a0),a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:step": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_step(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:run": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_run(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:result": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_result(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:finish": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_finish(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/parse:parse": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_parse_parse(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/print:escape.nib.go": run_lib((a0,a1) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_src_print_escape_nib_go(a0,a1))), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/print:escape.nib": run_lib((a0) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_src_print_escape_nib(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/print:escape.u": run_lib((a0) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_src_print_escape_u(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/print:escape.rest.go": run_lib((a0,a1,a2) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_src_print_escape_rest_go(a0,str_in(a1),a2))), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/print:escape.rest": run_lib((a0,a1) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_src_print_escape_rest(a0,str_in(a1)))), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/print:scalar": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_print_scalar(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/print:escape.plain": run_lib((a0,a1) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_src_print_escape_plain(a0,str_in(a1)))), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/print:escape.scalar": run_lib((a0,a1,a2) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_src_print_escape_scalar(a0,str_in(a1),a2))), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/print:escape.char": run_lib((a0) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_src_print_escape_char(str_in(a0)))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/print:escape": run_lib((a0) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_src_print_escape(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/print:quote": run_lib((a0) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_src_print_quote(str_in(a0)))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/print:print": run_lib((a0) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_src_print_print(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/print:pretty.go": run_lib((a0,a1,a2) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_src_print_pretty_go(a0,str_in(a1),str_in(a2)))), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/print:pretty": run_lib((a0) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_src_print_pretty(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/print:maybe": run_lib((a0) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_src_print_maybe(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:err.st": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_err_st(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:bad.cur": run_lib(() => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_bad_cur()), 0),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:copy.rev": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_copy_rev(str_in(a0),a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:expect.val.go": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_expect_val_go(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:expect.val": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_expect_val(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:expect.str.go": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_expect_str_go(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:expect.str": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_expect_str(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:expect.str.for": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_expect_str_for(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:place.spot": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_place_spot(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:place.val.ok": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_place_val_ok(a0,str_in(a1),a2,a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:place.val.on": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_place_val_on(a0,str_in(a1),a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:place.val": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_place_val(a0,str_in(a1),a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:place.key": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_place_key(a0,str_in(a1),a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:str.ev": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_str_ev(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:str.cont.on": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_str_cont_on(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:str.cont": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_str_cont(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:str.val": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_str_val(a0,str_in(a1),a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:str.place": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_str_place(a0,str_in(a1),a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:str.skip": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_str_skip(str_in(a0),a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:place.val.ok.here": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_place_val_ok_here(a0,a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:place.val.on.here": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_place_val_on_here(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:place.val.here": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_place_val_here(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:place.key.here": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_place_key_here(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:str.val.here": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_str_val_here(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:str.place.here": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_str_place_here(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:str.skip.here": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_str_skip_here(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:span.kind": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_span_kind(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:span.kind.of": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_span_kind_of(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:close.skip.go": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_close_skip_go(a0,nat_in(a1),a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:close.skip": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_close_skip(a0,nat_in(a1),a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:close.next": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_close_next(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:close.out": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_close_out(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:close.arr": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_close_arr(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:close.obj": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_close_obj(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:punct.comma": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_punct_comma(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:punct.colon": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_punct_colon(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:punct.arr.go": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_punct_arr_go(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:punct.arr.if": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_punct_arr_if(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:punct.arr": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_punct_arr(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:punct.obj.go": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_punct_obj_go(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:punct.obj.if": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_punct_obj_if(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:punct.obj": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_punct_obj(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:punct.go": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_punct_go(a0,a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:punct.on": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_punct_on(a0,a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:idle.space": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_idle_space(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:look.quote": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_look_quote(a0,a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:look.word": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_look_word(str_in(a0),a1,a2,a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:look.plan": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_look_plan(str_in(a0),a1,a2,a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:idle.eof": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_idle_eof(a0,a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.kind.num": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_kind_num(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.kind.go": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_kind_go(a0,a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.kind": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_kind(str_in(a0),a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.eof.place": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_eof_place(a0,str_in(a1),a2,a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:lay.plan": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_lay_plan(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:see.more.on": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_see_more_on(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:see.more": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_see_more(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.special": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_special(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.step": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_step(str_in(a0),a1,a2,a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.keep.go": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_keep_go(str_in(a0),a1,a2,a3,a4,a5)), 6),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.digit.go": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_digit_go(str_in(a0),a1,a2,a3,a4,a5)), 6),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.decide": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_decide(str_in(a0),a1,a2,a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.run": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_run(str_in(a0),a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.drop": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_drop(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.forget": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_forget(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.burst.err": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_err(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.burst.dead": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_dead(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:jump.keep": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_jump_keep(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:jump.unless.done": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_jump_unless_done(str_in(a0),a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.burst.eof.raw": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_eof_raw(str_in(a0),a1,a2,a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.burst.eof.at": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_eof_at(a0,a1,a2,a3,a4,a5)), 6),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.burst.skip": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_skip(str_in(a0),str_in(a1),a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.burst.goal": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_goal(a0,str_in(a1),str_in(a2),a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.burst.junk": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_junk(a0,a1,str_in(a2))), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.burst.atom": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_atom(str_in(a0),str_in(a1),str_in(a2),a3,a4,a5,a6)), 7),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.burst.raw": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_raw(str_in(a0),str_in(a1),str_in(a2),a3,a4,a5,a6)), 7),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.burst.stop": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_stop(str_in(a0),str_in(a1),a2,a3,a4,a5,a6)), 7),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.burst.fail": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_fail(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.burst.at": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst_at(a0,a1,a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:word.burst": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_word_burst(str_in(a0),a1,a2,a3,a4,a5,a6)), 7),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:span.esc": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_span_esc(str_in(a0),a1,a2,a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:span.advance": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_span_advance(a0,str_in(a1),a2,a3,a4,a5)), 6),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:quote.go": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_quote_go(a0,str_in(a1),str_in(a2),a3,a4,a5)), 6),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:quote.first": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_quote_first(str_in(a0),str_in(a1),a2,a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:sk.advance": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_sk_advance(a0,a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:copy.hit.go": run_lib((a0,a1,a2,a3,a4,a5,a6,a7) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_copy_hit_go(str_in(a0),str_in(a1),a2,a3,a4,a5,a6,a7)), 8),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:copy.hit": run_lib((a0,a1,a2,a3,a4,a5,a6,a7,a8) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_copy_hit(str_in(a0),str_in(a1),a2,a3,a4,a5,a6,a7,a8)), 9),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:esc.put": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_esc_put(str_in(a0),a1,a2,a3,a4,a5)), 6),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:esc.hit.go": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_esc_hit_go(str_in(a0),str_in(a1),a2,a3,a4,a5,a6)), 7),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:esc.hit": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_esc_hit(str_in(a0),str_in(a1),a2,a3,a4,a5,a6)), 7),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:uni.end.go": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_uni_end_go(str_in(a0),a1,a2,a3,a4,a5,a6)), 7),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:uni.end": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_uni_end(str_in(a0),a1,a2,a3,a4,a5)), 6),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:uni.put": run_lib((a0,a1,a2,a3,a4,a5,a6,a7) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_uni_put(str_in(a0),nat_in(a1),a2,a3,a4,a5,a6,a7)), 8),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:uni.hit.go": run_lib((a0,a1,a2,a3,a4,a5,a6,a7,a8) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_uni_hit_go(str_in(a0),str_in(a1),nat_in(a2),a3,a4,a5,a6,a7,a8)), 9),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:uni.hit": run_lib((a0,a1,a2,a3,a4,a5,a6,a7,a8) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_uni_hit(str_in(a0),str_in(a1),nat_in(a2),a3,a4,a5,a6,a7,a8)), 9),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:hi.hit.go": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_hi_hit_go(str_in(a0),a1,a2,a3,a4,a5,a6)), 7),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:hi.hit": run_lib((a0,a1,a2,a3,a4,a5,a6,a7) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_hi_hit(str_in(a0),a1,a2,a3,a4,a5,a6,a7)), 8),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:hiesc.hit.go": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_hiesc_hit_go(str_in(a0),a1,a2,a3,a4,a5,a6)), 7),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:hiesc.hit": run_lib((a0,a1,a2,a3,a4,a5,a6,a7) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_hiesc_hit(str_in(a0),str_in(a1),a2,a3,a4,a5,a6,a7)), 8),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:lo.end.go": run_lib((a0,a1,a2,a3,a4,a5,a6,a7) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_lo_end_go(str_in(a0),a1,a2,a3,a4,a5,a6,a7)), 8),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:lo.end": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_lo_end(str_in(a0),a1,a2,a3,a4,a5,a6)), 7),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:lo.put": run_lib((a0,a1,a2,a3,a4,a5,a6,a7,a8) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_lo_put(str_in(a0),nat_in(a1),a2,a3,a4,a5,a6,a7,a8)), 9),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:lo.hit.go": run_lib((a0,a1,a2,a3,a4,a5,a6,a7,a8,a9) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_lo_hit_go(str_in(a0),str_in(a1),nat_in(a2),a3,a4,a5,a6,a7,a8,a9)), 10),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:lo.hit": run_lib((a0,a1,a2,a3,a4,a5,a6,a7,a8,a9) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_lo_hit(str_in(a0),str_in(a1),nat_in(a2),a3,a4,a5,a6,a7,a8,a9)), 10),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:sk.esc.put": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_sk_esc_put(str_in(a0),a1,a2,a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:sk.esc.go": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_sk_esc_go(str_in(a0),str_in(a1),a2,a3,a4,a5)), 6),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:sk.esc": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_sk_esc(str_in(a0),str_in(a1),a2,a3,a4,a5)), 6),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:sk.uni.end.go": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_sk_uni_end_go(str_in(a0),a1,a2,a3,a4,a5)), 6),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:sk.uni.end": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_sk_uni_end(str_in(a0),a1,a2,a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:sk.uni.put": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_sk_uni_put(str_in(a0),nat_in(a1),a2,a3,a4,a5,a6)), 7),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:sk.uni.go": run_lib((a0,a1,a2,a3,a4,a5,a6,a7) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_sk_uni_go(str_in(a0),str_in(a1),nat_in(a2),a3,a4,a5,a6,a7)), 8),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:sk.uni": run_lib((a0,a1,a2,a3,a4,a5,a6,a7) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_sk_uni(str_in(a0),str_in(a1),nat_in(a2),a3,a4,a5,a6,a7)), 8),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:sk.hi": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_sk_hi(a0,a1,a2,a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:sk.hiesc": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_sk_hiesc(a0,a1,a2,a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:sk.lo.end": run_lib((a0,a1,a2,a3,a4) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_sk_lo_end(str_in(a0),a1,a2,a3,a4)), 5),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:sk.lo.put": run_lib((a0,a1,a2,a3,a4,a5,a6,a7) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_sk_lo_put(str_in(a0),nat_in(a1),a2,a3,a4,a5,a6,a7)), 8),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:sk.lo.go": run_lib((a0,a1,a2,a3,a4,a5,a6,a7,a8) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_sk_lo_go(str_in(a0),str_in(a1),nat_in(a2),a3,a4,a5,a6,a7,a8)), 9),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:next.levels": run_lib(() => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_next_levels()), 0),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:next.go": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_next_go(nat_in(a0),str_in(a1),a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:next.leaf": run_lib(() => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_next_leaf()), 0),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:next.run": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_next_run(nat_in(a0),a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:next.grow": run_lib((a0,a1,a2) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_next_grow(nat_in(a0),nat_in(a1),a2)), 3),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:next.fin": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_next_fin(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:next.walk": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_next_walk(str_in(a0),a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:next.ended": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_next_ended(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:next.use": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_next_use(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:next.open": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_next_open(str_in(a0),a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:skip.use": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_skip_use(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:skip.open": run_lib((a0,a1,a2,a3) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_skip_open(str_in(a0),a1,a2,a3)), 4),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:cursor": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_cursor(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:next": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_next(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:skip": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_skip(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/src/pull:text": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_src_pull_text(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:parse": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_parse(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:print": run_lib((a0) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_main_print(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:pretty": run_lib((a0) => str_out(run_loop($0x81c67699424929b5c44cd8577e18117f_main_pretty(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:null": run_lib(() => run_loop($0x81c67699424929b5c44cd8577e18117f_main_null()), 0),
  "0x81c67699424929b5c44cd8577e18117f/main:bool": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_bool(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:str": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_str(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:num": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_num(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:obj": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_obj(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:arr": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_arr(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:get": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_get(a0,str_in(a1))), 2),
  "0x81c67699424929b5c44cd8577e18117f/main:at": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_at(a0,a1)), 2),
  "0x81c67699424929b5c44cd8577e18117f/main:has": run_lib((a0,a1) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_has(a0,str_in(a1))), 2),
  "0x81c67699424929b5c44cd8577e18117f/main:len": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_len(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:as_bool": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_as_bool(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:as_str": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_as_str(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:as_num": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_as_num(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:as_u32": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_as_u32(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:as_f32": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_as_f32(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:cursor": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_cursor(str_in(a0))), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:next": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_next(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:skip": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_skip(a0)), 1),
  "0x81c67699424929b5c44cd8577e18117f/main:text": run_lib((a0) => run_loop($0x81c67699424929b5c44cd8577e18117f_main_text(a0)), 1),
  "json:parse_go": run_lib((a0) => run_loop($json_parse_go(a0)), 1),
  "json:parse": run_lib((a0) => run_loop($json_parse(str_in(a0))), 1),
  "json:is_ok": run_lib((a0) => run_loop($json_is_ok(a0)), 1),
  "json:get": run_lib((a0,a1) => run_loop($json_get(a0,str_in(a1))), 2),
  "json:has": run_lib((a0,a1) => run_loop($json_has(a0,str_in(a1))), 2),
  "json:len": run_lib((a0) => run_loop($json_len(a0)), 1),
  "json:at": run_lib((a0,a1) => run_loop($json_at(a0,a1)), 2),
  "json:unwrap_str": run_lib((a0,a1) => str_out(run_loop($json_unwrap_str(a0,str_in(a1)))), 2),
  "json:as_str": run_lib((a0,a1) => str_out(run_loop($json_as_str(a0,str_in(a1)))), 2),
  "json:unwrap_u32": run_lib((a0,a1) => run_loop($json_unwrap_u32(a0,a1)), 2),
  "json:as_u32": run_lib((a0,a1) => run_loop($json_as_u32(a0,a1)), 2),
  "json:unwrap_bool": run_lib((a0,a1) => run_loop($json_unwrap_bool(a0,a1)), 2),
  "json:as_bool": run_lib((a0,a1) => run_loop($json_as_bool(a0,a1)), 2),
  "json:get_str": run_lib((a0,a1,a2) => str_out(run_loop($json_get_str(a0,str_in(a1),str_in(a2)))), 3),
  "json:get_u32": run_lib((a0,a1,a2) => run_loop($json_get_u32(a0,str_in(a1),a2)), 3),
  "json:get_bool": run_lib((a0,a1,a2) => run_loop($json_get_bool(a0,str_in(a1),a2)), 3),
  "json:get_obj": run_lib((a0,a1) => run_loop($json_get_obj(a0,str_in(a1))), 2),
  "json:jcons_to_list_go": run_lib((a0,a1) => run_loop($json_jcons_to_list_go(a0,a1)), 2),
  "json:to_list_v": run_lib((a0) => run_loop($json_to_list_v(a0)), 1),
  "json:to_list": run_lib((a0) => run_loop($json_to_list(a0)), 1),
  "json:get_arr": run_lib((a0,a1) => run_loop($json_get_arr(a0,str_in(a1))), 2),
  "json:hex_digit_if": run_lib((a0,a1) => str_out(run_loop($json_hex_digit_if(a0,a1))), 2),
  "json:hex_digit": run_lib((a0) => str_out(run_loop($json_hex_digit(a0))), 1),
  "json:escape_ctrl_if": run_lib((a0,a1,a2) => str_out(run_loop($json_escape_ctrl_if(a0,a1,str_in(a2)))), 3),
  "json:escape_ctrl": run_lib((a0,a1) => str_out(run_loop($json_escape_ctrl(a0,str_in(a1)))), 2),
  "json:escape_char": run_lib((a0,a1) => str_out(run_loop($json_escape_char(a0,str_in(a1)))), 2),
  "json:escape": run_lib((a0) => str_out(run_loop($json_escape(str_in(a0)))), 1),
  "json:str": run_lib((a0) => str_out(run_loop($json_str(str_in(a0)))), 1),
  "json:u32": run_lib((a0) => str_out(run_loop($json_u32(a0))), 1),
  "json:bool_s": run_lib((a0) => str_out(run_loop($json_bool_s(a0))), 1),
  "json:null_s": run_lib(() => str_out(run_loop($json_null_s())), 0),
  "json:field": run_lib((a0,a1) => str_out(run_loop($json_field(str_in(a0),str_in(a1)))), 2),
  "json:field_str": run_lib((a0,a1) => str_out(run_loop($json_field_str(str_in(a0),str_in(a1)))), 2),
  "json:field_u32": run_lib((a0,a1) => str_out(run_loop($json_field_u32(str_in(a0),a1))), 2),
  "json:field_bool": run_lib((a0,a1) => str_out(run_loop($json_field_bool(str_in(a0),a1))), 2),
  "json:join_comma": run_lib((a0) => str_out(run_loop($json_join_comma(a0))), 1),
  "json:arr": run_lib((a0) => str_out(run_loop($json_arr(a0))), 1),
  "json:obj": run_lib((a0) => str_out(run_loop($json_obj(a0))), 1),
  "json:quote_list": run_lib((a0) => run_loop($json_quote_list(a0)), 1),
  "json:str_list": run_lib((a0) => str_out(run_loop($json_str_list(a0))), 1),
  "types:default_room_config": run_lib(() => run_loop($types_default_room_config()), 0),
  "types:default_room_meta": run_lib(() => run_loop($types_default_room_meta()), 0),
  "types:lang_to_str": run_lib((a0) => str_out(run_loop($types_lang_to_str(a0))), 1),
  "types:lang_from_bool": run_lib((a0) => run_loop($types_lang_from_bool(a0)), 1),
  "types:lang_from_str": run_lib((a0) => run_loop($types_lang_from_str(str_in(a0))), 1),
  "types:game_id_to_str": run_lib((a0) => str_out(run_loop($types_game_id_to_str(a0))), 1),
  "types:gid_or": run_lib((a0,a1,a2) => run_loop($types_gid_or(a0,a1,a2)), 3),
  "types:game_id_from_str": run_lib((a0) => run_loop($types_game_id_from_str(str_in(a0))), 1),
  "types:game_title": run_lib((a0,a1) => str_out(run_loop($types_game_title(a0,a1))), 2),
  "util:if_lazy": run_lib((a0,a1,a2) => run_loop($util_if_lazy(a0,a1,a2)), 3),
  "util:pick_a": run_lib((a0,a1,a2) => run_loop($util_pick_a(a0,a1,a2)), 3),
  "util:pick_u32": run_lib((a0,a1,a2) => run_loop($util_pick_u32(a0,a1,a2)), 3),
  "util:pick_str": run_lib((a0,a1,a2) => str_out(run_loop($util_pick_str(a0,str_in(a1),str_in(a2)))), 3),
  "util:bool_not": run_lib((a0) => run_loop($util_bool_not(a0)), 1),
  "util:u32_min": run_lib((a0,a1) => run_loop($util_u32_min(a0,a1)), 2),
  "util:u32_max": run_lib((a0,a1) => run_loop($util_u32_max(a0,a1)), 2),
  "util:u32_abs_diff": run_lib((a0,a1) => run_loop($util_u32_abs_diff(a0,a1)), 2),
  "util:u32_sub_sat": run_lib((a0,a1) => run_loop($util_u32_sub_sat(a0,a1)), 2),
  "util:u32_clamp": run_lib((a0,a1,a2) => run_loop($util_u32_clamp(a0,a1,a2)), 3),
  "util:nat_to_u32_cap": run_lib((a0,a1,a2) => run_loop($util_nat_to_u32_cap(nat_in(a0),nat_in(a1),a2)), 3),
  "util:clamp_tick_dt": run_lib((a0) => run_loop($util_clamp_tick_dt(a0)), 1),
  "util:elapsed_ms_clamped": run_lib((a0,a1) => run_loop($util_elapsed_ms_clamped(nat_in(a0),nat_in(a1))), 2),
  "util:char_utf8_len": run_lib((a0) => run_loop($util_char_utf8_len(a0)), 1),
  "util:utf8_byte_len_go": run_lib((a0,a1) => run_loop($util_utf8_byte_len_go(str_in(a0),a1)), 2),
  "util:utf8_byte_len": run_lib((a0) => run_loop($util_utf8_byte_len(str_in(a0))), 1),
  "util:str_len_u32_go": run_lib((a0,a1) => run_loop($util_str_len_u32_go(str_in(a0),a1)), 2),
  "util:str_len_u32": run_lib((a0) => run_loop($util_str_len_u32(str_in(a0))), 1),
  "util:is_punct_code": run_lib((a0) => run_loop($util_is_punct_code(a0)), 1),
  "util:fold_accent_code": run_lib((a0) => run_loop($util_fold_accent_code(a0)), 1),
  "util:norm_char_code": run_lib((a0) => run_loop($util_norm_char_code(a0)), 1),
  "util:norm_push": run_lib((a0,a1,a2,a3) => str_out(run_loop($util_norm_push(a0,a1,a2,str_in(a3)))), 4),
  "util:norm_collapse": run_lib((a0,a1) => str_out(run_loop($util_norm_collapse(str_in(a0),a1))), 2),
  "util:norm_text": run_lib((a0) => str_out(run_loop($util_norm_text(str_in(a0)))), 1),
  "util:text_eq_norm_go": run_lib((a0,a1,a2) => run_loop($util_text_eq_norm_go(a0,str_in(a1),str_in(a2))), 3),
  "util:text_eq_norm": run_lib((a0,a1) => run_loop($util_text_eq_norm(str_in(a0),str_in(a1))), 2),
  "util:strip_prefix_if": run_lib((a0,a1,a2,a3) => str_out(run_loop($util_strip_prefix_if(a0,str_in(a1),nat_in(a2),str_in(a3)))), 4),
  "util:strip_article": run_lib((a0) => str_out(run_loop($util_strip_article(str_in(a0)))), 1),
  "util:split_pipe_go": run_lib((a0,a1) => run_loop($util_split_pipe_go(a0,str_in(a1))), 2),
  "util:split_pipe": run_lib((a0) => run_loop($util_split_pipe(str_in(a0))), 1),
  "util:lang_text": run_lib((a0,a1,a2) => str_out(run_loop($util_lang_text(a0,str_in(a1),str_in(a2)))), 3),
  "util:prompt_text": run_lib((a0,a1) => str_out(run_loop($util_prompt_text(a0,a1))), 2),
  "util:prompt_sub": run_lib((a0,a1) => str_out(run_loop($util_prompt_sub(a0,a1))), 2),
  "util:prompt_extra": run_lib((a0,a1) => str_out(run_loop($util_prompt_extra(a0,a1))), 2),
  "util:lcg_next": run_lib((a0) => run_loop($util_lcg_next(a0)), 1),
  "util:rand_range_if": run_lib((a0,a1,a2) => run_loop($util_rand_range_if(a0,a1,a2)), 3),
  "util:rand_range": run_lib((a0,a1) => run_loop($util_rand_range(a0,a1)), 2),
  "util:list_len_u32_go": run_lib((a0,a1) => run_loop($util_list_len_u32_go(a0,a1)), 2),
  "util:list_len_u32": run_lib((a0) => run_loop($util_list_len_u32(a0)), 1),
  "util:list_get_u32_if": run_lib((a0,a1,a2) => run_loop($util_list_get_u32_if(a0,a1,a2)), 3),
  "util:list_get_u32_go": run_lib((a0,a1,a2) => run_loop($util_list_get_u32_go(a0,a1,a2)), 3),
  "util:list_get_u32": run_lib((a0,a1,a2) => run_loop($util_list_get_u32(a0,a1,a2)), 3),
  "util:list_take_if": run_lib((a0,a1,a2) => run_loop($util_list_take_if(a0,a1,a2)), 3),
  "util:list_take_u32": run_lib((a0,a1) => run_loop($util_list_take_u32(a0,a1)), 2),
  "util:list_drop_if": run_lib((a0,a1,a2,a3) => run_loop($util_list_drop_if(a0,a1,a2,a3)), 4),
  "util:list_drop_u32": run_lib((a0,a1) => run_loop($util_list_drop_u32(a0,a1)), 2),
  "util:list_rem_if": run_lib((a0,a1,a2,a3) => run_loop($util_list_rem_if(a0,a1,a2,a3)), 4),
  "util:list_remove_u32": run_lib((a0,a1) => run_loop($util_list_remove_u32(a0,a1)), 2),
  "util:tag_with_rng_cons": run_lib((a0,a1,a2) => run_loop($util_tag_with_rng_cons(a0,a1,a2)), 3),
  "util:tag_with_rng": run_lib((a0,a1) => run_loop($util_tag_with_rng(a0,a1)), 2),
  "util:insert_keyed_if": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($util_insert_keyed_if(a0,a1,a2,a3,a4,a5,a6)), 7),
  "util:insert_keyed": run_lib((a0,a1) => run_loop($util_insert_keyed(a0,a1)), 2),
  "util:sort_keyed": run_lib((a0) => run_loop($util_sort_keyed(a0)), 1),
  "util:untag_list": run_lib((a0) => run_loop($util_untag_list(a0)), 1),
  "util:shuffle_finish": run_lib((a0) => run_loop($util_shuffle_finish(a0)), 1),
  "util:shuffle": run_lib((a0,a1,a2) => run_loop($util_shuffle(a0,a1,a2)), 3),
  "util:kv_get_if": run_lib((a0,a1,a2) => str_out(run_loop($util_kv_get_if(str_in(a0),a1,a2))), 3),
  "util:kv_get": run_lib((a0,a1,a2) => str_out(run_loop($util_kv_get(a0,str_in(a1),str_in(a2)))), 3),
  "util:kv_read_u32": run_lib((a0,a1) => run_loop($util_kv_read_u32(a0,a1)), 2),
  "util:kv_get_u32": run_lib((a0,a1,a2) => run_loop($util_kv_get_u32(a0,str_in(a1),a2)), 3),
  "util:kv_del_if": run_lib((a0,a1,a2,a3) => run_loop($util_kv_del_if(str_in(a0),str_in(a1),a2,a3)), 4),
  "util:kv_del": run_lib((a0,a1) => run_loop($util_kv_del(a0,str_in(a1))), 2),
  "util:kv_set": run_lib((a0,a1,a2) => run_loop($util_kv_set(a0,str_in(a1),str_in(a2))), 3),
  "util:kv_set_u32": run_lib((a0,a1,a2) => run_loop($util_kv_set_u32(a0,str_in(a1),a2)), 3),
  "util:empty_prompt": run_lib(() => run_loop($util_empty_prompt()), 0),
  "util:prompt_item_to_ref": run_lib((a0,a1,a2,a3) => run_loop($util_prompt_item_to_ref(a0,a1,str_in(a2),str_in(a3))), 4),
  "util:filter_tag_if": run_lib((a0,a1,a2) => run_loop($util_filter_tag_if(a0,a1,a2)), 3),
  "util:filter_prompts_tag": run_lib((a0,a1) => run_loop($util_filter_prompts_tag(a0,str_in(a1))), 2),
  "util:shuffle_prompts": run_lib((a0,a1) => run_loop($util_shuffle_prompts(a0,a1)), 2),
  "util:shuffle_entries": run_lib((a0,a1) => run_loop($util_shuffle_entries(a0,a1)), 2),
  "util:shuffle_strings": run_lib((a0,a1) => run_loop($util_shuffle_strings(a0,a1)), 2),
  "util:empty_player": run_lib(() => run_loop($util_empty_player()), 0),
  "util:find_player_if": run_lib((a0,a1,a2) => run_loop($util_find_player_if(a0,a1,a2)), 3),
  "util:find_player": run_lib((a0,a1) => run_loop($util_find_player(a0,str_in(a1))), 2),
  "util:player_name_of": run_lib((a0) => str_out(run_loop($util_player_name_of(a0))), 1),
  "util:player_name": run_lib((a0,a1) => str_out(run_loop($util_player_name(a0,str_in(a1)))), 2),
  "util:player_vip_of": run_lib((a0) => run_loop($util_player_vip_of(a0)), 1),
  "util:player_is_vip": run_lib((a0,a1) => run_loop($util_player_is_vip(a0,str_in(a1))), 2),
  "util:player_tok_of": run_lib((a0,a1) => run_loop($util_player_tok_of(a0,str_in(a1))), 2),
  "util:player_token_ok": run_lib((a0,a1,a2) => run_loop($util_player_token_ok(a0,str_in(a1),str_in(a2))), 3),
  "util:add_score_if": run_lib((a0,a1,a2,a3,a4,a5,a6,a7,a8,a9,a10) => run_loop($util_add_score_if(str_in(a0),str_in(a1),str_in(a2),str_in(a3),str_in(a4),a5,a6,a7,a8,a9,a10)), 11),
  "util:add_score": run_lib((a0,a1,a2) => run_loop($util_add_score(a0,str_in(a1),a2)), 3),
  "util:reset_scores": run_lib((a0) => run_loop($util_reset_scores(a0)), 1),
  "util:player_ids": run_lib((a0) => run_loop($util_player_ids(a0)), 1),
  "util:players_count": run_lib((a0) => run_loop($util_players_count(a0)), 1),
  "util:player_json_basic": run_lib((a0,a1) => str_out(run_loop($util_player_json_basic(a0,a1))), 2),
  "util:count_entries_slot": run_lib((a0,a1,a2) => run_loop($util_count_entries_slot(a0,a1,a2)), 3),
  "util:entries_slot_if": run_lib((a0,a1,a2) => run_loop($util_entries_slot_if(a0,a1,a2)), 3),
  "util:entries_for_slot": run_lib((a0,a1) => run_loop($util_entries_for_slot(a0,a1)), 2),
  "util:bool_or_lazy": run_lib((a0,a1) => run_loop($util_bool_or_lazy(a0,a1)), 2),
  "util:bool_and_lazy": run_lib((a0,a1) => run_loop($util_bool_and_lazy(a0,a1)), 2),
  "util:str_tail": run_lib((a0) => str_out(run_loop($util_str_tail(str_in(a0)))), 1),
  "util:is_adj_swap": run_lib((a0,a1,a2,a3) => run_loop($util_is_adj_swap(a0,a1,str_in(a2),str_in(a3))), 4),
  "util:edit_dist_le_go": run_lib((a0,a1,a2,a3) => run_loop($util_edit_dist_le_go(nat_in(a0),a1,str_in(a2),str_in(a3))), 4),
  "util:edit_dist_le": run_lib((a0,a1,a2) => run_loop($util_edit_dist_le(a0,str_in(a1),str_in(a2))), 3),
  "util:str_contains_norm": run_lib((a0,a1) => run_loop($util_str_contains_norm(str_in(a0),str_in(a1))), 2),
  "util:fuzzy_match_norm": run_lib((a0,a1) => run_loop($util_fuzzy_match_norm(str_in(a0),str_in(a1))), 2),
  "util:has_entry_owner_slot": run_lib((a0,a1,a2) => run_loop($util_has_entry_owner_slot(a0,str_in(a1),a2)), 3),
  "util:find_entry_if": run_lib((a0,a1,a2) => run_loop($util_find_entry_if(a0,a1,a2)), 3),
  "util:find_entry_owner_slot": run_lib((a0,a1,a2) => run_loop($util_find_entry_owner_slot(a0,str_in(a1),a2)), 3),
  "util:find_entry_by_id": run_lib((a0,a1) => run_loop($util_find_entry_by_id(a0,str_in(a1))), 2),
  "util:replace_entry_if": run_lib((a0,a1,a2,a3,a4) => run_loop($util_replace_entry_if(a0,a1,a2,a3,a4)), 5),
  "util:replace_entry_by_owner_slot": run_lib((a0,a1,a2,a3) => run_loop($util_replace_entry_by_owner_slot(a0,str_in(a1),a2,a3)), 4),
  "util:has_voted_slot": run_lib((a0,a1,a2) => run_loop($util_has_voted_slot(a0,str_in(a1),a2)), 3),
  "util:votes_slot_if": run_lib((a0,a1,a2) => run_loop($util_votes_slot_if(a0,a1,a2)), 3),
  "util:votes_for_slot": run_lib((a0,a1) => run_loop($util_votes_for_slot(a0,a1)), 2),
  "util:count_votes_choice": run_lib((a0,a1,a2,a3) => run_loop($util_count_votes_choice(a0,a1,str_in(a2),a3)), 4),
  "util:count_votes_slot": run_lib((a0,a1,a2) => run_loop($util_count_votes_slot(a0,a1,a2)), 3),
  "util:find_prompt_if": run_lib((a0,a1,a2) => run_loop($util_find_prompt_if(a0,a1,a2)), 3),
  "util:find_prompt_idx": run_lib((a0,a1) => run_loop($util_find_prompt_idx(a0,a1)), 2),
  "util:score_le": run_lib((a0,a1) => run_loop($util_score_le(a0,a1)), 2),
  "util:sort_players_desc": run_lib((a0) => run_loop($util_sort_players_desc(a0)), 1),
  "util:first_player_name": run_lib((a0) => str_out(run_loop($util_first_player_name(a0))), 1),
  "util:standings_json_go": run_lib((a0,a1) => run_loop($util_standings_json_go(a0,a1)), 2),
  "util:render_scoreboard": run_lib((a0,a1,a2) => str_out(run_loop($util_render_scoreboard(a0,str_in(a1),str_in(a2)))), 3),
  "util:ok_step": run_lib((a0,a1,a2,a3,a4,a5,a6,a7) => run_loop($util_ok_step(a0,a1,str_in(a2),a3,a4,a5,a6,a7)), 8),
  "util:noop_step": run_lib((a0,a1,a2,a3,a4,a5,a6,a7) => run_loop($util_noop_step(a0,a1,str_in(a2),a3,a4,a5,a6,a7)), 8),
  "util:err_step": run_lib((a0,a1,a2,a3,a4,a5,a6,a7,a8,a9,a10) => run_loop($util_err_step(str_in(a0),str_in(a1),str_in(a2),a3,a4,str_in(a5),a6,a7,a8,a9,a10)), 11),
  "ui_layout:bool_and_lazy": run_lib((a0,a1) => run_loop($ui_layout_bool_and_lazy(a0,a1)), 2),
  "ui_layout:u32_add_le": run_lib((a0,a1,a2) => run_loop($ui_layout_u32_add_le(a0,a1,a2)), 3),
  "ui_layout:rect_is_empty": run_lib((a0) => run_loop($ui_layout_rect_is_empty(a0)), 1),
  "ui_layout:rect_inside_go": run_lib((a0,a1,a2,a3,a4,a5,a6,a7) => run_loop($ui_layout_rect_inside_go(a0,a1,a2,a3,a4,a5,a6,a7)), 8),
  "ui_layout:rect_inside": run_lib((a0,a1) => run_loop($ui_layout_rect_inside(a0,a1)), 2),
  "ui_layout:rect_disjoint_coords": run_lib((a0,a1,a2,a3,a4,a5,a6,a7) => run_loop($ui_layout_rect_disjoint_coords(a0,a1,a2,a3,a4,a5,a6,a7)), 8),
  "ui_layout:rect_disjoint": run_lib((a0,a1) => run_loop($ui_layout_rect_disjoint(a0,a1)), 2),
  "ui_layout:split_v_go": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($ui_layout_split_v_go(a0,a1,a2,a3,a4,a5)), 6),
  "ui_layout:split_v": run_lib((a0,a1,a2) => run_loop($ui_layout_split_v(a0,a1,a2)), 3),
  "ui_layout:split_h_go": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($ui_layout_split_h_go(a0,a1,a2,a3,a4,a5)), 6),
  "ui_layout:split_h": run_lib((a0,a1,a2) => run_loop($ui_layout_split_h(a0,a1,a2)), 3),
  "ui_layout:phone_touch_height": run_lib((a0) => run_loop($ui_layout_phone_touch_height(a0)), 1),
  "ui_layout:build_tv_stage": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($ui_layout_build_tv_stage(a0,a1,a2,a3,a4,a5)), 6),
  "ui_layout:build_tv_split_main": run_lib((a0,a1,a2,a3,a4) => run_loop($ui_layout_build_tv_split_main(a0,a1,a2,a3,a4)), 5),
  "ui_layout:build_tv_s2": run_lib((a0,a1,a2,a3) => run_loop($ui_layout_build_tv_s2(a0,a1,a2,a3)), 4),
  "ui_layout:build_tv_s1": run_lib((a0,a1,a2,a3,a4) => run_loop($ui_layout_build_tv_s1(a0,a1,a2,a3,a4)), 5),
  "ui_layout:compute_tv_layout": run_lib((a0,a1) => run_loop($ui_layout_compute_tv_layout(a0,a1)), 2),
  "ui_layout:build_phone_stage": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($ui_layout_build_phone_stage(a0,a1,a2,a3,a4,a5)), 6),
  "ui_layout:build_phone_split_main": run_lib((a0,a1,a2,a3,a4) => run_loop($ui_layout_build_phone_split_main(a0,a1,a2,a3,a4)), 5),
  "ui_layout:build_phone_s2": run_lib((a0,a1,a2,a3) => run_loop($ui_layout_build_phone_s2(a0,a1,a2,a3)), 4),
  "ui_layout:build_phone_s1": run_lib((a0,a1,a2,a3,a4) => run_loop($ui_layout_build_phone_s1(a0,a1,a2,a3,a4)), 5),
  "ui_layout:compute_phone_layout": run_lib((a0,a1) => run_loop($ui_layout_compute_phone_layout(a0,a1)), 2),
  "ui_layout:layout_all_valid": run_lib((a0) => run_loop($ui_layout_layout_all_valid(a0)), 1),
  "ui_layout:rect_h": run_lib((a0) => run_loop($ui_layout_rect_h(a0)), 1),
  "ui_layout:rect_w": run_lib((a0) => run_loop($ui_layout_rect_w(a0)), 1),
  "ui_layout:px_str": run_lib((a0) => str_out(run_loop($ui_layout_px_str(a0))), 1),
  "ui_layout:tv_stage_w": run_lib((a0) => run_loop($ui_layout_tv_stage_w(a0)), 1),
  "ui_layout:tv_title_px": run_lib((a0) => run_loop($ui_layout_tv_title_px(a0)), 1),
  "ui_layout:tv_prompt_px": run_lib((a0) => run_loop($ui_layout_tv_prompt_px(a0)), 1),
  "ui_layout:tv_answer_px": run_lib((a0) => run_loop($ui_layout_tv_answer_px(a0)), 1),
  "ui_layout:tv_body_px": run_lib((a0) => run_loop($ui_layout_tv_body_px(a0)), 1),
  "ui_layout:tv_meta_px": run_lib((a0) => run_loop($ui_layout_tv_meta_px(a0)), 1),
  "ui_layout:layout_main_h": run_lib((a0) => run_loop($ui_layout_layout_main_h(a0)), 1),
  "ui_layout:layout_spec_css_vars": run_lib((a0) => str_out(run_loop($ui_layout_layout_spec_css_vars(a0))), 1),
  "ui_layout:pick_layout": run_lib((a0,a1,a2) => run_loop($ui_layout_pick_layout(a0,a1,a2)), 3),
  "ui_layout:layout_css_vars": run_lib((a0,a1,a2) => str_out(run_loop($ui_layout_layout_css_vars(a0,a1,a2))), 3),
  "ui_layout:grid_cols_for_count": run_lib((a0) => run_loop($ui_layout_grid_cols_for_count(a0)), 1),
  "ui_layout:grid_cols_for_vp": run_lib((a0,a1) => run_loop($ui_layout_grid_cols_for_vp(a0,a1)), 2),
  "ui_layout:compute_tv_grid": run_lib((a0,a1,a2) => run_loop($ui_layout_compute_tv_grid(a0,a1,a2)), 3),
  "ui_layout:grid_spec_valid": run_lib((a0,a1,a2,a3) => run_loop($ui_layout_grid_spec_valid(a0,a1,a2,a3)), 4),
  "ui_layout:tv_grid_valid": run_lib((a0,a1,a2) => run_loop($ui_layout_tv_grid_valid(a0,a1,a2)), 3),
  "ui_layout:tv_stage_fills_viewport": run_lib((a0,a1) => run_loop($ui_layout_tv_stage_fills_viewport(a0,a1)), 2),
  "ui_layout:tv_adaptive_text_ok": run_lib((a0,a1) => run_loop($ui_layout_tv_adaptive_text_ok(a0,a1)), 2),
  "ui_layout:tv_grid_layout_json": run_lib((a0) => str_out(run_loop($ui_layout_tv_grid_layout_json(a0))), 1),
  "ui_layout:tv_grid_layout": run_lib((a0,a1,a2) => str_out(run_loop($ui_layout_tv_grid_layout(a0,a1,a2))), 3),
  "ui_layout:box_is_pinned": run_lib((a0) => run_loop($ui_layout_box_is_pinned(a0)), 1),
  "ui_layout:box_x": run_lib((a0) => run_loop($ui_layout_box_x(a0)), 1),
  "ui_layout:box_y": run_lib((a0) => run_loop($ui_layout_box_y(a0)), 1),
  "ui_layout:box_id": run_lib((a0) => run_loop($ui_layout_box_id(a0)), 1),
  "ui_layout:box_inside_vp": run_lib((a0,a1,a2) => run_loop($ui_layout_box_inside_vp(a0,a1,a2)), 3),
  "ui_layout:clamp_box_to_vp": run_lib((a0,a1,a2) => run_loop($ui_layout_clamp_box_to_vp(a0,a1,a2)), 3),
  "ui_layout:boxes_disjoint_gap": run_lib((a0,a1,a2) => run_loop($ui_layout_boxes_disjoint_gap(a0,a1,a2)), 3),
  "ui_layout:pick_sep_h_coord": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($ui_layout_pick_sep_h_coord(a0,a1,a2,a3,a4,a5)), 6),
  "ui_layout:separate_pair_h": run_lib((a0,a1,a2,a3,a4) => run_loop($ui_layout_separate_pair_h(a0,a1,a2,a3,a4)), 5),
  "ui_layout:pick_sep_v_coord": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($ui_layout_pick_sep_v_coord(a0,a1,a2,a3,a4,a5)), 6),
  "ui_layout:separate_pair_v": run_lib((a0,a1,a2,a3,a4) => run_loop($ui_layout_separate_pair_v(a0,a1,a2,a3,a4)), 5),
  "ui_layout:pen_depth": run_lib((a0,a1,a2,a3,a4) => run_loop($ui_layout_pen_depth(a0,a1,a2,a3,a4)), 5),
  "ui_layout:try_2d_fallback": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($ui_layout_try_2d_fallback(a0,a1,a2,a3,a4,a5,a6)), 7),
  "ui_layout:separate_pair_2d": run_lib((a0,a1,a2,a3,a4) => run_loop($ui_layout_separate_pair_2d(a0,a1,a2,a3,a4)), 5),
  "ui_layout:separate_pair_mode": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($ui_layout_separate_pair_mode(a0,a1,a2,a3,a4,a5)), 6),
  "ui_layout:rev_boxes_go": run_lib((a0,a1) => run_loop($ui_layout_rev_boxes_go(a0,a1)), 2),
  "ui_layout:rev_boxes": run_lib((a0) => run_loop($ui_layout_rev_boxes(a0)), 1),
  "ui_layout:clamp_all_boxes": run_lib((a0,a1,a2) => run_loop($ui_layout_clamp_all_boxes(a0,a1,a2)), 3),
  "ui_layout:resolve_against_prefix": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($ui_layout_resolve_against_prefix(a0,a1,a2,a3,a4,a5)), 6),
  "ui_layout:resolve_pass": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($ui_layout_resolve_pass(a0,a1,a2,a3,a4,a5)), 6),
  "ui_layout:resolve_passes": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($ui_layout_resolve_passes(nat_in(a0),a1,a2,a3,a4,a5)), 6),
  "ui_layout:resolve_box_list": run_lib((a0,a1,a2,a3,a4) => run_loop($ui_layout_resolve_box_list(a0,a1,a2,a3,a4)), 5),
  "ui_layout:count_overlaps_against": run_lib((a0,a1,a2,a3) => run_loop($ui_layout_count_overlaps_against(a0,a1,a2,a3)), 4),
  "ui_layout:count_box_overlaps_go": run_lib((a0,a1,a2) => run_loop($ui_layout_count_box_overlaps_go(a0,a1,a2)), 3),
  "ui_layout:count_box_overlaps": run_lib((a0,a1) => run_loop($ui_layout_count_box_overlaps(a0,a1)), 2),
  "ui_layout:signed_diff_str": run_lib((a0,a1) => str_out(run_loop($ui_layout_signed_diff_str(a0,a1))), 2),
  "ui_layout:build_shifts_go": run_lib((a0,a1,a2) => run_loop($ui_layout_build_shifts_go(a0,a1,a2)), 3),
  "ui_layout:parse_box_list": run_lib((a0) => run_loop($ui_layout_parse_box_list(a0)), 1),
  "ui_layout:rev_strs_go": run_lib((a0,a1) => run_loop($ui_layout_rev_strs_go(a0,a1)), 2),
  "ui_layout:resolve_overlaps_json": run_lib((a0) => str_out(run_loop($ui_layout_resolve_overlaps_json(str_in(a0)))), 1),
  "ui_scene3d:bool_and_lazy": run_lib((a0,a1) => run_loop($ui_scene3d_bool_and_lazy(a0,a1)), 2),
  "ui_scene3d:pedestal_pair_disjoint": run_lib((a0,a1) => run_loop($ui_scene3d_pedestal_pair_disjoint(a0,a1)), 2),
  "ui_scene3d:pedestal_disjoint_all": run_lib((a0,a1) => run_loop($ui_scene3d_pedestal_disjoint_all(a0,a1)), 2),
  "ui_scene3d:pedestals_disjoint": run_lib((a0) => run_loop($ui_scene3d_pedestals_disjoint(a0)), 1),
  "ui_scene3d:arc_slot": run_lib((a0) => run_loop($ui_scene3d_arc_slot(a0)), 1),
  "ui_scene3d:default_color_go": run_lib((a0) => str_out(run_loop($ui_scene3d_default_color_go(a0))), 1),
  "ui_scene3d:default_color": run_lib((a0) => str_out(run_loop($ui_scene3d_default_color(a0))), 1),
  "ui_scene3d:shift_pos_x": run_lib((a0,a1) => run_loop($ui_scene3d_shift_pos_x(a0,a1)), 2),
  "ui_scene3d:slot_for_index": run_lib((a0,a1) => run_loop($ui_scene3d_slot_for_index(a0,a1)), 2),
  "ui_scene3d:pedestal_at_pos": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($ui_scene3d_pedestal_at_pos(a0,a1,a2,str_in(a3),str_in(a4),a5,a6)), 7),
  "ui_scene3d:pedestals_for_count_go": run_lib((a0,a1,a2) => run_loop($ui_scene3d_pedestals_for_count_go(nat_in(a0),a1,a2)), 3),
  "ui_scene3d:pedestals_for_count": run_lib((a0) => run_loop($ui_scene3d_pedestals_for_count(a0)), 1),
  "ui_scene3d:fmt_two_digits": run_lib((a0) => str_out(run_loop($ui_scene3d_fmt_two_digits(a0))), 1),
  "ui_scene3d:fmt_pos_cm": run_lib((a0) => str_out(run_loop($ui_scene3d_fmt_pos_cm(a0))), 1),
  "ui_scene3d:fmt_shifted_cm": run_lib((a0) => str_out(run_loop($ui_scene3d_fmt_shifted_cm(a0))), 1),
  "ui_scene3d:palette_for_game": run_lib((a0) => run_loop($ui_scene3d_palette_for_game(str_in(a0))), 1),
  "ui_scene3d:is_confetti_phase": run_lib((a0) => run_loop($ui_scene3d_is_confetti_phase(str_in(a0))), 1),
  "ui_scene3d:is_podium_phase": run_lib((a0) => run_loop($ui_scene3d_is_podium_phase(str_in(a0))), 1),
  "ui_scene3d:max_score_go": run_lib((a0,a1) => run_loop($ui_scene3d_max_score_go(a0,a1)), 2),
  "ui_scene3d:pedestal_height_cm": run_lib((a0,a1,a2,a3) => run_loop($ui_scene3d_pedestal_height_cm(a0,a1,a2,a3)), 4),
  "ui_scene3d:ped_to_json": run_lib((a0,a1) => str_out(run_loop($ui_scene3d_ped_to_json(a0,str_in(a1)))), 2),
  "ui_scene3d:build_player_ped_json": run_lib((a0,a1,a2,a3,a4) => str_out(run_loop($ui_scene3d_build_player_ped_json(a0,a1,a2,a3,a4))), 5),
  "ui_scene3d:players_to_peds_json": run_lib((a0,a1,a2,a3,a4) => run_loop($ui_scene3d_players_to_peds_json(a0,a1,a2,a3,a4)), 5),
  "ui_scene3d:camera_z_cm": run_lib((a0,a1,a2) => run_loop($ui_scene3d_camera_z_cm(a0,a1,str_in(a2))), 3),
  "ui_scene3d:camera_y_cm": run_lib((a0) => run_loop($ui_scene3d_camera_y_cm(str_in(a0))), 1),
  "ui_scene3d:spotlight_intensity": run_lib((a0,a1,a2) => str_out(run_loop($ui_scene3d_spotlight_intensity(str_in(a0),a1,a2))), 3),
  "ui_scene3d:scene3d_from_pal": run_lib((a0,a1,a2,a3,a4,a5,a6,a7,a8) => str_out(run_loop($ui_scene3d_scene3d_from_pal(str_in(a0),str_in(a1),a2,a3,a4,a5,a6,a7,a8))), 9),
  "ui_scene3d:scene3d_json": run_lib((a0,a1,a2) => str_out(run_loop($ui_scene3d_scene3d_json(str_in(a0),a1,a2))), 3),
  "ui_canvas:canvas_max_bytes": run_lib(() => run_loop($ui_canvas_canvas_max_bytes()), 0),
  "ui_canvas:canvas_color_count": run_lib(() => run_loop($ui_canvas_canvas_color_count()), 0),
  "ui_canvas:canvas_logical_size": run_lib(() => run_loop($ui_canvas_canvas_logical_size()), 0),
  "ui_canvas:canvas_fill_width": run_lib((a0) => run_loop($ui_canvas_canvas_fill_width(a0)), 1),
  "ui_canvas:canvas_contour_width": run_lib((a0) => run_loop($ui_canvas_canvas_contour_width(a0)), 1),
  "ui_canvas:canvas_brush_width": run_lib((a0,a1) => run_loop($ui_canvas_canvas_brush_width(a0,a1)), 2),
  "ui_canvas:canvas_v2_within_limit": run_lib((a0) => run_loop($ui_canvas_canvas_v2_within_limit(str_in(a0))), 1),
  "ui_canvas:canvas_validate_v2_json": run_lib((a0) => run_loop($ui_canvas_canvas_validate_v2_json(str_in(a0))), 1),
  "ui_audio:is_timed_interactive": run_lib((a0) => run_loop($ui_audio_is_timed_interactive(str_in(a0))), 1),
  "ui_audio:theme_name": run_lib((a0) => str_out(run_loop($ui_audio_theme_name(str_in(a0)))), 1),
  "ui_audio:base_bpm_for": run_lib((a0) => run_loop($ui_audio_base_bpm_for(str_in(a0))), 1),
  "ui_audio:swing_for": run_lib((a0) => run_loop($ui_audio_swing_for(str_in(a0))), 1),
  "ui_audio:section_for": run_lib((a0) => str_out(run_loop($ui_audio_section_for(str_in(a0)))), 1),
  "ui_audio:energy_for": run_lib((a0) => run_loop($ui_audio_energy_for(str_in(a0))), 1),
  "ui_audio:music_bpm_val": run_lib((a0,a1,a2,a3) => run_loop($ui_audio_music_bpm_val(str_in(a0),str_in(a1),a2,a3)), 4),
  "ui_audio:audio_music_spec": run_lib((a0,a1,a2,a3,a4) => str_out(run_loop($ui_audio_audio_music_spec(str_in(a0),str_in(a1),a2,a3,a4))), 5),
  "ui_audio:push_cue_if": run_lib((a0,a1,a2) => run_loop($ui_audio_push_cue_if(a0,str_in(a1),a2)), 3),
  "ui_audio:reveal_cue_for": run_lib((a0,a1) => str_out(run_loop($ui_audio_reveal_cue_for(str_in(a0),a1))), 2),
  "ui_audio:phase_cue_for": run_lib((a0,a1,a2,a3,a4) => str_out(run_loop($ui_audio_phase_cue_for(str_in(a0),str_in(a1),str_in(a2),str_in(a3),a4))), 5),
  "ui_audio:audio_transition_cues": run_lib((a0,a1) => str_out(run_loop($ui_audio_audio_transition_cues(str_in(a0),str_in(a1)))), 2),
  "ui_audio:audio_action_cue": run_lib((a0,a1) => str_out(run_loop($ui_audio_audio_action_cue(str_in(a0),a1))), 2),
  "ui_custom:timer_mode_factor_pct": run_lib((a0) => run_loop($ui_custom_timer_mode_factor_pct(str_in(a0))), 1),
  "ui_custom:is_non_lobby_gid": run_lib((a0) => run_loop($ui_custom_is_non_lobby_gid(a0)), 1),
  "ui_custom:is_valid_custom_game": run_lib((a0) => run_loop($ui_custom_is_valid_custom_game(str_in(a0))), 1),
  "ui_custom:count_valid_custom_items": run_lib((a0,a1) => run_loop($ui_custom_count_valid_custom_items(a0,a1)), 2),
  "ui_custom:validate_custom_pack_json": run_lib((a0) => str_out(run_loop($ui_custom_validate_custom_pack_json(str_in(a0)))), 1),
  "ui_custom:validate_last_lash_ballot": run_lib((a0,a1,a2,a3) => run_loop($ui_custom_validate_last_lash_ballot(str_in(a0),str_in(a1),str_in(a2),a3)), 4),
  "ui_spiral:bool_and_lazy": run_lib((a0,a1) => run_loop($ui_spiral_bool_and_lazy(a0,a1)), 2),
  "ui_spiral:clue_spiral_slot_count": run_lib(() => run_loop($ui_spiral_clue_spiral_slot_count()), 0),
  "ui_spiral:slot_x_pm": run_lib((a0) => run_loop($ui_spiral_slot_x_pm(a0)), 1),
  "ui_spiral:slot_y_pm": run_lib((a0) => run_loop($ui_spiral_slot_y_pm(a0)), 1),
  "ui_spiral:slot_rot_str": run_lib((a0) => str_out(run_loop($ui_spiral_slot_rot_str(a0))), 1),
  "ui_spiral:slot_scale": run_lib((a0) => run_loop($ui_spiral_slot_scale(a0)), 1),
  "ui_spiral:slot_ring": run_lib((a0) => run_loop($ui_spiral_slot_ring(a0)), 1),
  "ui_spiral:slot_in_bounds": run_lib((a0) => run_loop($ui_spiral_slot_in_bounds(a0)), 1),
  "ui_spiral:slot_clears_hub": run_lib((a0) => run_loop($ui_spiral_slot_clears_hub(a0)), 1),
  "ui_spiral:all_slots_valid_go": run_lib((a0,a1) => run_loop($ui_spiral_all_slots_valid_go(nat_in(a0),a1)), 2),
  "ui_spiral:all_slots_valid": run_lib(() => run_loop($ui_spiral_all_slots_valid()), 0),
  "ui_spiral:all_slots_clear_hub_go": run_lib((a0,a1) => run_loop($ui_spiral_all_slots_clear_hub_go(nat_in(a0),a1)), 2),
  "ui_spiral:all_slots_clear_hub": run_lib(() => run_loop($ui_spiral_all_slots_clear_hub()), 0),
  "ui_spiral:sum_y_range": run_lib((a0,a1,a2) => run_loop($ui_spiral_sum_y_range(nat_in(a0),a1,a2)), 3),
  "ui_spiral:outer_descends_below_inner": run_lib(() => run_loop($ui_spiral_outer_descends_below_inner()), 0),
  "ui_spiral:slot_json": run_lib((a0) => str_out(run_loop($ui_spiral_slot_json(a0))), 1),
  "ui_spiral:clue_spiral_layout_go": run_lib((a0,a1,a2) => str_out(run_loop($ui_spiral_clue_spiral_layout_go(nat_in(a0),a1,str_in(a2)))), 3),
  "ui_spiral:clue_spiral_layout": run_lib((a0,a1) => str_out(run_loop($ui_spiral_clue_spiral_layout(a0,a1))), 2),
  "ui_palette:bool_and_lazy": run_lib((a0,a1) => run_loop($ui_palette_bool_and_lazy(a0,a1)), 2),
  "ui_palette:srgb_knot": run_lib((a0) => run_loop($ui_palette_srgb_knot(a0)), 1),
  "ui_palette:srgb_lin_bucket": run_lib((a0,a1) => run_loop($ui_palette_srgb_lin_bucket(a0,a1)), 2),
  "ui_palette:srgb_lin_10000": run_lib((a0) => run_loop($ui_palette_srgb_lin_10000(a0)), 1),
  "ui_palette:rel_lum_10000": run_lib((a0,a1,a2) => run_loop($ui_palette_rel_lum_10000(a0,a1,a2)), 3),
  "ui_palette:contrast_ratio_x100": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($ui_palette_contrast_ratio_x100(a0,a1,a2,a3,a4,a5)), 6),
  "ui_palette:contrast_rgb": run_lib((a0,a1) => run_loop($ui_palette_contrast_rgb(a0,a1)), 2),
  "ui_palette:hex_byte": run_lib((a0) => str_out(run_loop($ui_palette_hex_byte(a0))), 1),
  "ui_palette:rgb_hex": run_lib((a0) => str_out(run_loop($ui_palette_rgb_hex(a0))), 1),
  "ui_palette:shared_topbar_bg": run_lib(() => run_loop($ui_palette_shared_topbar_bg()), 0),
  "ui_palette:shared_topbar_ink": run_lib(() => run_loop($ui_palette_shared_topbar_ink()), 0),
  "ui_palette:shared_disabled_bg": run_lib(() => run_loop($ui_palette_shared_disabled_bg()), 0),
  "ui_palette:shared_disabled_ink": run_lib(() => run_loop($ui_palette_shared_disabled_ink()), 0),
  "ui_palette:palette_for_world": run_lib((a0) => run_loop($ui_palette_palette_for_world(a0)), 1),
  "ui_palette:world_idx": run_lib((a0) => run_loop($ui_palette_world_idx(str_in(a0))), 1),
  "ui_palette:pal_wcag_aa": run_lib((a0) => run_loop($ui_palette_pal_wcag_aa(a0)), 1),
  "ui_palette:world_wcag_aa": run_lib((a0) => run_loop($ui_palette_world_wcag_aa(a0)), 1),
  "ui_palette:pal_plaques_aaa": run_lib((a0) => run_loop($ui_palette_pal_plaques_aaa(a0)), 1),
  "ui_palette:world_plaques_aaa": run_lib((a0) => run_loop($ui_palette_world_plaques_aaa(a0)), 1),
  "ui_palette:all_worlds_wcag_aa": run_lib(() => run_loop($ui_palette_all_worlds_wcag_aa()), 0),
  "ui_palette:all_plaques_wcag_aaa": run_lib(() => run_loop($ui_palette_all_plaques_wcag_aaa()), 0),
  "ui_palette:pal_css_vars": run_lib((a0) => str_out(run_loop($ui_palette_pal_css_vars(a0))), 1),
  "ui_palette:world_palette_css_vars": run_lib((a0) => str_out(run_loop($ui_palette_world_palette_css_vars(str_in(a0)))), 1),
  "ui_scaling:scaling_mode_id": run_lib((a0) => run_loop($ui_scaling_scaling_mode_id(str_in(a0))), 1),
  "ui_scaling:scaling_mode_from_id": run_lib((a0) => str_out(run_loop($ui_scaling_scaling_mode_from_id(a0))), 1),
  "ui_scaling:normalize_scaling_mode": run_lib((a0,a1) => str_out(run_loop($ui_scaling_normalize_scaling_mode(str_in(a0),str_in(a1)))), 2),
  "ui_scaling:clamp_team_count": run_lib((a0) => run_loop($ui_scaling_clamp_team_count(a0)), 1),
  "ui_scaling:recommended_team_count": run_lib((a0) => run_loop($ui_scaling_recommended_team_count(a0)), 1),
  "ui_scaling:assign_team": run_lib((a0,a1) => run_loop($ui_scaling_assign_team(a0,a1)), 2),
  "ui_scaling:team_size_in_bounds": run_lib((a0,a1,a2) => run_loop($ui_scaling_team_size_in_bounds(a0,a1,a2)), 3),
  "ui_scaling:team_size": run_lib((a0,a1,a2) => run_loop($ui_scaling_team_size(a0,a1,a2)), 3),
  "ui_scaling:is_active_cast": run_lib((a0,a1) => run_loop($ui_scaling_is_active_cast(a0,a1)), 2),
  "ui_scaling:active_cast_count": run_lib((a0,a1) => run_loop($ui_scaling_active_cast_count(a0,a1)), 2),
  "ui_scaling:audience_count": run_lib((a0,a1) => run_loop($ui_scaling_audience_count(a0,a1)), 2),
  "ui_scaling:suggest_large_group": run_lib((a0,a1) => run_loop($ui_scaling_suggest_large_group(a0,a1)), 2),
  "ui_scaling:clamp_column_height": run_lib((a0) => run_loop($ui_scaling_clamp_column_height(a0)), 1),
  "ui_scaling:slide_column_tier": run_lib((a0) => run_loop($ui_scaling_slide_column_tier(a0)), 1),
  "layout_css_vars": run_lib((a0,a1,a2) => str_out(run_loop($layout_css_vars(a0,a1,a2))), 3),
  "world_palette_css_vars": run_lib((a0) => str_out(run_loop($world_palette_css_vars(str_in(a0)))), 1),
  "tv_grid_layout": run_lib((a0,a1,a2) => str_out(run_loop($tv_grid_layout(a0,a1,a2))), 3),
  "resolve_overlaps": run_lib((a0) => str_out(run_loop($resolve_overlaps(str_in(a0)))), 1),
  "scene3d_state": run_lib((a0,a1,a2) => str_out(run_loop($scene3d_state(str_in(a0),a1,a2))), 3),
  "ui_scaling_mode_id": run_lib((a0) => run_loop($ui_scaling_mode_id(str_in(a0))), 1),
  "ui_scaling_mode_from_id": run_lib((a0) => str_out(run_loop($ui_scaling_mode_from_id(a0))), 1),
  "ui_scaling_clamp_team_count": run_lib((a0) => run_loop($ui_scaling_clamp_team_count_1(a0)), 1),
  "ui_scaling_recommended_team_count": run_lib((a0) => run_loop($ui_scaling_recommended_team_count_1(a0)), 1),
  "ui_scaling_assign_team": run_lib((a0,a1) => run_loop($ui_scaling_assign_team_1(a0,a1)), 2),
  "ui_scaling_team_size": run_lib((a0,a1,a2) => run_loop($ui_scaling_team_size_1(a0,a1,a2)), 3),
  "ui_scaling_is_active_cast": run_lib((a0,a1) => run_loop($ui_scaling_is_active_cast_1(a0,a1)), 2),
  "ui_scaling_active_cast_count": run_lib((a0,a1) => run_loop($ui_scaling_active_cast_count_1(a0,a1)), 2),
  "ui_scaling_audience_count": run_lib((a0,a1) => run_loop($ui_scaling_audience_count_1(a0,a1)), 2),
  "ui_scaling_suggest_large_group": run_lib((a0,a1) => run_loop($ui_scaling_suggest_large_group_1(a0,a1)), 2),
  "ui_scaling_clamp_column_height": run_lib((a0) => run_loop($ui_scaling_clamp_column_height_1(a0)), 1),
  "ui_scaling_slide_column_tier": run_lib((a0) => run_loop($ui_scaling_slide_column_tier_1(a0)), 1),
  "clue_spiral_slot_count": run_lib(() => run_loop($clue_spiral_slot_count()), 0),
  "clue_spiral_layout": run_lib((a0,a1) => str_out(run_loop($clue_spiral_layout(a0,a1))), 2),
  "canvas_max_bytes": run_lib(() => run_loop($canvas_max_bytes()), 0),
  "canvas_color_count": run_lib(() => run_loop($canvas_color_count()), 0),
  "canvas_logical_size": run_lib(() => run_loop($canvas_logical_size()), 0),
  "canvas_brush_width": run_lib((a0,a1) => run_loop($canvas_brush_width(a0,a1)), 2),
  "canvas_v2_within_limit": run_lib((a0) => run_loop($canvas_v2_within_limit(str_in(a0))), 1),
  "canvas_validate_v2_json": run_lib((a0) => run_loop($canvas_validate_v2_json(str_in(a0))), 1),
  "audio_music_spec": run_lib((a0,a1,a2,a3,a4) => str_out(run_loop($audio_music_spec(str_in(a0),str_in(a1),a2,a3,a4))), 5),
  "audio_transition_cues": run_lib((a0,a1) => str_out(run_loop($audio_transition_cues(str_in(a0),str_in(a1)))), 2),
  "audio_action_cue": run_lib((a0,a1) => str_out(run_loop($audio_action_cue(str_in(a0),a1))), 2),
  "validate_custom_pack_json": run_lib((a0) => str_out(run_loop($validate_custom_pack_json(str_in(a0)))), 1),
  "validate_last_lash_ballot": run_lib((a0,a1,a2,a3) => run_loop($validate_last_lash_ballot(str_in(a0),str_in(a1),str_in(a2),a3)), 4),
  "timer_mode_factor_pct": run_lib((a0) => run_loop($timer_mode_factor_pct(str_in(a0))), 1),
  "is_angle_code": run_lib((a0) => run_loop($is_angle_code(a0)), 1),
  "has_raw_angle_step": run_lib((a0,a1) => run_loop($has_raw_angle_step(a0,a1)), 2),
  "has_raw_angle": run_lib((a0) => run_loop($has_raw_angle(str_in(a0))), 1),
  "esc_other_go": run_lib((a0,a1,a2,a3,a4) => str_out(run_loop($esc_other_go(a0,a1,a2,a3,str_in(a4)))), 5),
  "esc_html_go": run_lib((a0,a1,a2,a3,a4,a5,a6) => str_out(run_loop($esc_html_go(a0,a1,a2,a3,a4,a5,str_in(a6)))), 7),
  "html_escape_char": run_lib((a0,a1) => str_out(run_loop($html_escape_char(a0,str_in(a1)))), 2),
  "html_escape": run_lib((a0) => str_out(run_loop($html_escape(str_in(a0)))), 1),
  "drawing_within_limit": run_lib((a0) => run_loop($drawing_within_limit(str_in(a0))), 1),
  "screen_key_parts": run_lib((a0,a1,a2,a3,a4,a5) => str_out(run_loop($screen_key_parts(str_in(a0),str_in(a1),a2,a3,str_in(a4),str_in(a5)))), 6),
  "find_my_submitted_if": run_lib((a0,a1,a2) => run_loop($find_my_submitted_if(a0,a1,a2)), 3),
  "find_my_submitted": run_lib((a0,a1) => run_loop($find_my_submitted(a0,str_in(a1))), 2),
  "bool_eq": run_lib((a0,a1) => run_loop($bool_eq(a0,a1)), 2),
  "scalar_bool_go": run_lib((a0) => str_out(run_loop($scalar_bool_go(a0))), 1),
  "scalar_u32_go": run_lib((a0) => str_out(run_loop($scalar_u32_go(a0))), 1),
  "scalar_or_empty": run_lib((a0) => str_out(run_loop($scalar_or_empty(a0))), 1),
  "append_key_part": run_lib((a0,a1,a2) => str_out(run_loop($append_key_part(str_in(a0),str_in(a1),str_in(a2)))), 3),
  "add_field_cursor": run_lib((a0,a1,a2,a3) => str_out(run_loop($add_field_cursor(str_in(a0),a1,str_in(a2),str_in(a3)))), 4),
  "extract_view_cursor": run_lib((a0) => str_out(run_loop($extract_view_cursor(a0))), 1),
  "lobby_cursor_extra": run_lib((a0,a1,a2,a3) => str_out(run_loop($lobby_cursor_extra(a0,str_in(a1),str_in(a2),str_in(a3)))), 4),
  "screen_key": run_lib((a0,a1) => str_out(run_loop($screen_key(str_in(a0),str_in(a1)))), 2),
  "phase_sfx_cue": run_lib((a0) => str_out(run_loop($phase_sfx_cue(str_in(a0)))), 1),
  "sfx_cue": run_lib((a0,a1,a2,a3) => str_out(run_loop($sfx_cue(str_in(a0),str_in(a1),a2,a3))), 4),
  "first_nonempty": run_lib((a0,a1) => str_out(run_loop($first_nonempty(str_in(a0),str_in(a1)))), 2),
  "speech_for_phase": run_lib((a0,a1,a2,a3) => str_out(run_loop($speech_for_phase(str_in(a0),a1,str_in(a2),str_in(a3)))), 4),
  "host_speech": run_lib((a0) => str_out(run_loop($host_speech(str_in(a0)))), 1),
};
