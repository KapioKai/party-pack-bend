# src/types.bend — FROZEN core types and game module contract for Party Pack Bend
import Base

type Lang is Data:
  LangEN{}
  LangES{}

type GameId is Data:
  G_Lobby{}
  G_QuipClash{}
  G_Bluffalo{}
  G_DoodleDuel{}
  G_VibeScale{}
  G_SlideSabotage{}
  G_ClueBabble{}
  G_FleaMarket{}
  G_HousemateChaos{}
  G_SortSprint{}
  G_ChoresFromHell{}
  G_DreamDeck{}
  G_Maraton{}

type Player is Data:
  PlayerRec{
    id: String,
    name: String,
    token: String,
    avatar: String,
    color: String,
    score: U32,
    is_vip: Bool
  }

type PromptItem is Data:
  PItem{
    id: String,
    en: String,
    es: String,
    sub_en: String,
    sub_es: String,
    extra_en: String,
    extra_es: String,
    tag: String
  }

type MaratonBank is Data:
  MBank{
    hist: List<&2, PromptItem>,
    geo: List<&2, PromptItem>,
    sci: List<&2, PromptItem>,
    arts: List<&2, PromptItem>,
    gen: List<&2, PromptItem>,
    mx: List<&2, PromptItem>
  }

type PromptBank is Data:
  PBank{
    quip_clash: List<&2, PromptItem>,
    bluffalo: List<&2, PromptItem>,
    doodle_duel: List<&2, PromptItem>,
    vibe_scale: List<&2, PromptItem>,
    slide_sabotage: List<&2, PromptItem>,
    clue_babble: List<&2, PromptItem>,
    flea_market: List<&2, PromptItem>,
    housemate_chaos: List<&2, PromptItem>,
    sort_sprint: List<&2, PromptItem>,
    chores_from_hell: List<&2, PromptItem>,
    dream_deck: List<&2, PromptItem>,
    maraton: MaratonBank
  }

type KV is Data:
  KVPair{k: String, v: String}

type Entry is Data:
  EntryRec{
    id: String,
    owner: String,
    slot: U32,
    text: String,
    text2: String,
    num: U32,
    flag: Bool
  }

type VoteRec is Data:
  VoteItem{
    voter: String,
    slot: U32,
    choice: String,
    num: U32
  }

type PromptRef is Data:
  PRef{
    idx: U32,
    p1: String,
    p2: String,
    en: String,
    es: String,
    sub_en: String,
    sub_es: String,
    extra_en: String,
    extra_es: String,
    tag: String
  }

type GameState is Data:
  GS_Lobby{}
  GS_QuipClash{prompts: List<&2, PromptRef>, entries: List<&2, Entry>, votes: List<&2, VoteRec>, cursor: U32, kv: List<&2, KV>}
  GS_Bluffalo{prompts: List<&2, PromptRef>, entries: List<&2, Entry>, votes: List<&2, VoteRec>, cursor: U32, kv: List<&2, KV>}
  GS_DoodleDuel{prompts: List<&2, PromptRef>, entries: List<&2, Entry>, votes: List<&2, VoteRec>, cursor: U32, kv: List<&2, KV>}
  GS_VibeScale{prompts: List<&2, PromptRef>, entries: List<&2, Entry>, votes: List<&2, VoteRec>, cursor: U32, kv: List<&2, KV>}
  GS_SlideSabotage{prompts: List<&2, PromptRef>, entries: List<&2, Entry>, votes: List<&2, VoteRec>, cursor: U32, kv: List<&2, KV>}
  GS_ClueBabble{prompts: List<&2, PromptRef>, entries: List<&2, Entry>, votes: List<&2, VoteRec>, cursor: U32, kv: List<&2, KV>}
  GS_FleaMarket{prompts: List<&2, PromptRef>, entries: List<&2, Entry>, votes: List<&2, VoteRec>, cursor: U32, kv: List<&2, KV>}
  GS_HousemateChaos{prompts: List<&2, PromptRef>, entries: List<&2, Entry>, votes: List<&2, VoteRec>, cursor: U32, kv: List<&2, KV>}
  GS_SortSprint{prompts: List<&2, PromptRef>, entries: List<&2, Entry>, votes: List<&2, VoteRec>, cursor: U32, kv: List<&2, KV>}
  GS_ChoresFromHell{prompts: List<&2, PromptRef>, entries: List<&2, Entry>, votes: List<&2, VoteRec>, cursor: U32, kv: List<&2, KV>}
  GS_DreamDeck{prompts: List<&2, PromptRef>, entries: List<&2, Entry>, votes: List<&2, VoteRec>, cursor: U32, kv: List<&2, KV>}
  GS_Maraton{m_bank: MaratonBank, cur_q: PromptItem, entries: List<&2, Entry>, votes: List<&2, VoteRec>, cursor: U32, kv: List<&2, KV>}

type GameInit is Data:
  GInit{
    state: GameState,
    phase: String,
    round: U32,
    total_rounds: U32,
    timer_ms: U32,
    timer_total_ms: U32,
    seed: U32
  }

type GameStep is Data:
  GStep{
    ok: Bool,
    err_code: String,
    msg_en: String,
    msg_es: String,
    state: GameState,
    players: List<&2, Player>,
    phase: String,
    round: U32,
    total_rounds: U32,
    timer_ms: U32,
    timer_total_ms: U32,
    seed: U32,
    changed: Bool
  }

type RoomConfig is Data:
  RConfig{
    custom_pack_id: String,
    timer_mode: String,
    quip_finale_mode: String,
    mix_builtin: Bool,
    maraton_goal: U32,
    group_scaling: String,
    team_count: U32,
    skip_tutorials: Bool
  }

type RoomMeta is Data:
  RMeta{
    played_mask: U32,
    tutorial_active: Bool,
    tutorial_ms: U32,
    paused: Bool,
    pause_votes: List<&2, String>,
    tv_hub_view: String,
    tv_preview_game: String,
    tv_drawer_mode: String,
    game_vote_open: Bool,
    game_votes: List<&2, VoteRec>,
    emote_seq: U32,
    emotes: List<&2, VoteRec>
  }

type MaratonSavePlayer is Data:
  MSPlayer{
    name: String,
    avatar: String,
    color: String,
    score: U32
  }

type MaratonSave is Data:
  MSave{
    id: String,
    room_code: String,
    goal: U32,
    turn: U32,
    ignorancia: U32,
    used_ids: String,
    lang: String,
    players: List<&2, MaratonSavePlayer>
  }

type CustomPack is Data:
  CPack{
    id: String,
    code: String,
    game_id: String,
    title_en: String,
    title_es: String,
    author: String,
    timer_mode: String,
    quip_finale_mode: String,
    mix_builtin: Bool,
    maraton_goal: U32,
    items: List<&2, PromptItem>
  }

type Room is Data:
  RoomRec{
    code: String,
    version: U32,
    lang: Lang,
    selected_game: GameId,
    active_game: GameId,
    phase: String,
    round: U32,
    total_rounds: U32,
    timer_ms: U32,
    timer_total_ms: U32,
    players: List<&2, Player>,
    gstate: GameState,
    seed: U32,
    next_pid: U32,
    config: RoomConfig,
    meta: RoomMeta
  }

type ServerState is Data:
  SState{
    rooms: List<&2, Room>,
    prompts: PromptBank,
    rng: U32,
    custom_packs: List<&2, CustomPack>,
    maraton_saves: List<&2, MaratonSave>
  }

def default_room_config() -> RoomConfig:
  RConfig{"", "normal", "thriplash", True{}, 42, "brackets", 2, False{}}

def default_room_meta() -> RoomMeta:
  RMeta{0, False{}, 0, False{}, Nil{}, "shelf", "", "auto", False{}, Nil{}, 0, Nil{}}

def lang_to_str(lang: Lang) -> String:
  match lang:
    case LangEN{}:
      "en"
    case LangES{}:
      "es"

def lang_from_bool(is_es: Bool) -> Lang:
  match is_es:
    case True{}:
      LangES{}
    case False{}:
      LangEN{}

def lang_from_str(s: String) -> Lang:
  ls = String.to_lower(String.trim(s))
  lang_from_bool(String.starts_with(ls, "es"))

def game_id_to_str(g: GameId) -> String:
  match g:
    case G_Lobby{}: "lobby"
    case G_QuipClash{}: "quip_clash"
    case G_Bluffalo{}: "bluffalo"
    case G_DoodleDuel{}: "doodle_duel"
    case G_VibeScale{}: "vibe_scale"
    case G_SlideSabotage{}: "slide_sabotage"
    case G_ClueBabble{}: "clue_babble"
    case G_FleaMarket{}: "flea_market"
    case G_HousemateChaos{}: "housemate_chaos"
    case G_SortSprint{}: "sort_sprint"
    case G_ChoresFromHell{}: "chores_from_hell"
    case G_DreamDeck{}: "dream_deck"
    case G_Maraton{}: "maraton"

def gid_or(hit: Bool, g: GameId, rest: GameId) -> GameId:
  match hit:
    case True{}: g
    case False{}: rest

def game_id_from_str(s: String) -> GameId:
  +ls = String.to_lower(String.trim(s))
  g12 = gid_or(String.eq(ls, "maraton"), G_Maraton{}, G_Lobby{})
  g11 = gid_or(String.eq(ls, "dream_deck"), G_DreamDeck{}, g12)
  g10 = gid_or(String.eq(ls, "chores_from_hell"), G_ChoresFromHell{}, g11)
  g9 = gid_or(String.eq(ls, "sort_sprint"), G_SortSprint{}, g10)
  g8 = gid_or(String.eq(ls, "housemate_chaos"), G_HousemateChaos{}, g9)
  g7 = gid_or(String.eq(ls, "flea_market"), G_FleaMarket{}, g8)
  g6 = gid_or(String.eq(ls, "clue_babble"), G_ClueBabble{}, g7)
  g5 = gid_or(String.eq(ls, "slide_sabotage"), G_SlideSabotage{}, g6)
  g4 = gid_or(String.eq(ls, "vibe_scale"), G_VibeScale{}, g5)
  g3 = gid_or(String.eq(ls, "doodle_duel"), G_DoodleDuel{}, g4)
  g2 = gid_or(String.eq(ls, "bluffalo"), G_Bluffalo{}, g3)
  gid_or(String.eq(ls, "quip_clash"), G_QuipClash{}, g2)

def game_title(g: GameId, lang: Lang) -> String:
  match g lang:
    case G_QuipClash{} LangEN{}: "Quip Clash"
    case G_QuipClash{} LangES{}: "Quip Clash"
    case G_Bluffalo{} LangEN{}: "Bluffalo"
    case G_Bluffalo{} LangES{}: "Bluffalo"
    case G_DoodleDuel{} LangEN{}: "Doodle Duel"
    case G_DoodleDuel{} LangES{}: "Doodle Duel"
    case G_VibeScale{} LangEN{}: "Vibe Scale"
    case G_VibeScale{} LangES{}: "Vibe Scale"
    case G_SlideSabotage{} LangEN{}: "Slide Sabotage"
    case G_SlideSabotage{} LangES{}: "Slide Sabotage"
    case G_ClueBabble{} LangEN{}: "Clue Babble"
    case G_ClueBabble{} LangES{}: "Clue Babble"
    case G_FleaMarket{} LangEN{}: "Flea Market"
    case G_FleaMarket{} LangES{}: "Flea Market"
    case G_HousemateChaos{} LangEN{}: "Housemate Chaos"
    case G_HousemateChaos{} LangES{}: "Housemate Chaos"
    case G_SortSprint{} LangEN{}: "Sort Sprint"
    case G_SortSprint{} LangES{}: "Sort Sprint"
    case G_ChoresFromHell{} LangEN{}: "Chores from Hell"
    case G_ChoresFromHell{} LangES{}: "Chores from Hell"
    case G_DreamDeck{} LangEN{}: "Dream Deck"
    case G_DreamDeck{} LangES{}: "Dream Deck"
    case G_Maraton{} LangEN{}: "Maratón"
    case G_Maraton{} LangES{}: "Maratón"
    case G_Lobby{} LangEN{}: "Party Lobby"
    case G_Lobby{} LangES{}: "Sala de Fiesta"
