# src/prompts.bend — Bilingual prompt bank loader from web/prompts/<slug>.json
import Base
import ./types.bend as T
import ./json.bend as J
import ./util.bend as U
import ./http.bend as H

def parse_prompt_keep(item: T.PromptItem, keep: Bool, rest: List<&2, T.PromptItem>) -> List<&2, T.PromptItem>:
  match keep:
    case True{}: Con{item, rest}
    case False{}: rest

def parse_prompt_list(items: List<&2, J.JVal>) -> List<&2, T.PromptItem>:
  match items:
    case Nil{}:
      Nil{}
    case Con{+j, t}:
      +en = J.get_str(j, "en", "")
      +es = J.get_str(j, "es", "")
      id = J.get_str(j, "id", "")
      sub_en = J.get_str(j, "sub_en", "")
      sub_es = J.get_str(j, "sub_es", "")
      extra_en = J.get_str(j, "extra_en", "")
      extra_es = J.get_str(j, "extra_es", "")
      tag = J.get_str(j, "tag", "")
      keep = Bool.or(U.bool_not(String.is_empty(en)), U.bool_not(String.is_empty(es)))
      parse_prompt_keep(T.PItem{id, en, es, sub_en, sub_es, extra_en, extra_es, tag}, keep, parse_prompt_list(t))

def parse_prompts_json(+raw: String) -> List<&2, T.PromptItem>:
  is_arr = String.starts_with(String.trim_start(raw), "[")
  U.if_lazy(List<&2, T.PromptItem>, is_arr,
    _ => parse_prompt_list(J.to_list(J.parse(raw))),
    _ => Nil{})

def parse_loaded_file(res: Bool & String) -> List<&2, T.PromptItem>:
  (ok, raw) = res
  U.if_lazy(List<&2, T.PromptItem>, ok,
    _ => parse_prompts_json(raw),
    _ => Nil{})

def load_slug(slug: String) -> IO(List<&2, T.PromptItem>):
  do IO<List<&2, T.PromptItem>>:
    res : Bool & String <- H.read_file_text("web/prompts/" ++ slug ++ ".json", 16n)
    return parse_loaded_file(res)

def load_all() -> IO(T.PromptBank):
  do IO<T.PromptBank>:
    p1 : List<&2, T.PromptItem> <- load_slug("quip_clash")
    p2 : List<&2, T.PromptItem> <- load_slug("bluffalo")
    p3 : List<&2, T.PromptItem> <- load_slug("doodle_duel")
    p4 : List<&2, T.PromptItem> <- load_slug("vibe_scale")
    p5 : List<&2, T.PromptItem> <- load_slug("slide_sabotage")
    p6 : List<&2, T.PromptItem> <- load_slug("clue_babble")
    p7 : List<&2, T.PromptItem> <- load_slug("flea_market")
    p8 : List<&2, T.PromptItem> <- load_slug("housemate_chaos")
    p9 : List<&2, T.PromptItem> <- load_slug("sort_sprint")
    p10 : List<&2, T.PromptItem> <- load_slug("chores_from_hell")
    p11 : List<&2, T.PromptItem> <- load_slug("dream_deck")
    mh : List<&2, T.PromptItem> <- load_slug("maraton_history")
    mg : List<&2, T.PromptItem> <- load_slug("maraton_geography")
    ms : List<&2, T.PromptItem> <- load_slug("maraton_science")
    ma : List<&2, T.PromptItem> <- load_slug("maraton_arts_sports")
    mn : List<&2, T.PromptItem> <- load_slug("maraton_general_nature")
    mm : List<&2, T.PromptItem> <- load_slug("maraton_mexico_latam")
    return T.PBank{p1, p2, p3, p4, p5, p6, p7, p8, p9, p10, p11, T.MBank{mh, mg, ms, ma, mn, mm}}

def maraton_count(mb: T.MaratonBank) -> U32:
  match mb:
    case T.MBank{mh, mg, ms, ma, mn, mm}:
      ch = U.list_len_u32(T.PromptItem, mh)
      cg = U.list_len_u32(T.PromptItem, mg)
      cs = U.list_len_u32(T.PromptItem, ms)
      ca = U.list_len_u32(T.PromptItem, ma)
      cn = U.list_len_u32(T.PromptItem, mn)
      cm = U.list_len_u32(T.PromptItem, mm)
      U32.add(U32.add(U32.add(ch, cg), U32.add(cs, ca)), U32.add(cn, cm))

def total_count(bank: T.PromptBank) -> U32:
  match bank:
    case T.PBank{p1, p2, p3, p4, p5, p6, p7, p8, p9, p10, p11, mb}:
      c1 = U.list_len_u32(T.PromptItem, p1)
      c2 = U.list_len_u32(T.PromptItem, p2)
      c3 = U.list_len_u32(T.PromptItem, p3)
      c4 = U.list_len_u32(T.PromptItem, p4)
      c5 = U.list_len_u32(T.PromptItem, p5)
      c6 = U.list_len_u32(T.PromptItem, p6)
      c7 = U.list_len_u32(T.PromptItem, p7)
      c8 = U.list_len_u32(T.PromptItem, p8)
      c9 = U.list_len_u32(T.PromptItem, p9)
      c10 = U.list_len_u32(T.PromptItem, p10)
      c11 = U.list_len_u32(T.PromptItem, p11)
      cm = maraton_count(mb)
      s10 = U32.add(U32.add(U32.add(U32.add(c1, c2), U32.add(c3, c4)), U32.add(c5, c6)), U32.add(U32.add(c7, c8), U32.add(c9, c10)))
      U32.add(U32.add(s10, c11), cm)
