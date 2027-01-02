# src/engine.bend — Room lifecycle, API routing, auth, game dispatch, and timer ticks
import Base
import ./types.bend as T
import ./json.bend as J
import ./util.bend as U
import ./http.bend as H
import ./custom_packs.bend as CP
import ./maraton_save.bend as MS
import ./ui_scaling.bend as SC
import ./games/quip_clash.bend as GQuipClash
import ./games/bluffalo.bend as GBluffalo
import ./games/doodle_duel.bend as GDoodleDuel
import ./games/vibe_scale.bend as GVibeScale
import ./games/slide_sabotage.bend as GSlideSabotage
import ./games/clue_babble.bend as GClueBabble
import ./games/flea_market.bend as GFleaMarket
import ./games/housemate_chaos.bend as GHousemateChaos
import ./games/sort_sprint.bend as GSortSprint
import ./games/chores_from_hell.bend as GChoresFromHell
import ./games/dream_deck.bend as GDreamDeck
import ./games/maraton.bend as GMaraton

# --- Room capacity (exported for LAWS.bend) ---
def max_room_players() -> U32: 32

def room_can_join(+cnt: U32) -> Bool:
  U32.is_lt(cnt, max_room_players())

def min_players_for(g: T.GameId) -> U32:
  match g:
    case T.G_Maraton{}: 1
    case _: 2

def party_mode_for_count(+cnt: U32) -> String:
  match cnt:
    case 1: "solo"
    case 2: "duet"
    case 3: "trio"
    case _: "party"

# --- Room config & timer scaling helpers ---
def cfg_timer_mode(cfg: T.RoomConfig) -> String:
  match cfg:
    case T.RConfig{_, tm, _, _, _, _, _, _}: tm

def cfg_finale_mode(cfg: T.RoomConfig) -> String:
  match cfg:
    case T.RConfig{_, _, qf, _, _, _, _, _}: qf

def cfg_maraton_goal(cfg: T.RoomConfig) -> U32:
  match cfg:
    case T.RConfig{_, _, _, _, mg, _, _, _}: mg

def cfg_group_scaling(cfg: T.RoomConfig) -> String:
  match cfg:
    case T.RConfig{_, _, _, _, _, gs, _, _}: SC.normalize_scaling_mode(gs, "brackets")

def cfg_team_count(cfg: T.RoomConfig) -> U32:
  match cfg:
    case T.RConfig{_, _, _, _, _, _, tc, _}: SC.clamp_team_count(tc)

def cfg_skip_tutorials(cfg: T.RoomConfig) -> Bool:
  match cfg:
    case T.RConfig{_, _, _, _, _, _, _, st}: st

# --- Engine-level tutorials, auto-skip & whole-game pause helpers ---
def tutorial_total_ms_const() -> U32: 12000

def game_bit(g: T.GameId) -> U32:
  match g:
    case T.G_QuipClash{}: 1
    case T.G_Bluffalo{}: 2
    case T.G_DoodleDuel{}: 4
    case T.G_VibeScale{}: 8
    case T.G_SlideSabotage{}: 16
    case T.G_ClueBabble{}: 32
    case T.G_FleaMarket{}: 64
    case T.G_HousemateChaos{}: 128
    case T.G_SortSprint{}: 256
    case T.G_ChoresFromHell{}: 512
    case T.G_DreamDeck{}: 1024
    case T.G_Maraton{}: 2048
    case T.G_Lobby{}: 0

def should_show_tutorial(+played_mask: U32, g: T.GameId, skip_cfg: Bool) -> Bool:
  U.if_lazy(Bool, skip_cfg,
    _ => False{},
    _ => U32.is_zero(U32.and(played_mask, game_bit(g))))

def pause_majority_needed(+player_count: U32) -> U32:
  U.u32_max(U32.add(U32.div(player_count, 2), 1), 1)

def meta_played_mask(m: T.RoomMeta) -> U32:
  match m:
    case T.RMeta{pm, _, _, _, _, _, _, _, _, _, _, _}: pm

def meta_tutorial_active(m: T.RoomMeta) -> Bool:
  match m:
    case T.RMeta{_, ta, _, _, _, _, _, _, _, _, _, _}: ta

def meta_tutorial_ms(m: T.RoomMeta) -> U32:
  match m:
    case T.RMeta{_, _, tms, _, _, _, _, _, _, _, _, _}: tms

def meta_paused(m: T.RoomMeta) -> Bool:
  match m:
    case T.RMeta{_, _, _, pz, _, _, _, _, _, _, _, _}: pz

def meta_pause_votes(m: T.RoomMeta) -> List<&2, String>:
  match m:
    case T.RMeta{_, _, _, _, pv, _, _, _, _, _, _, _}: pv

def meta_tv_hub_view(m: T.RoomMeta) -> String:
  match m:
    case T.RMeta{_, _, _, _, _, hv, _, _, _, _, _, _}: MS.normalize_hub_view(hv)

def meta_tv_preview_game(m: T.RoomMeta) -> String:
  match m:
    case T.RMeta{_, _, _, _, _, _, pg, _, _, _, _, _}: pg

def meta_tv_drawer_mode(m: T.RoomMeta) -> String:
  match m:
    case T.RMeta{_, _, _, _, _, _, _, dm, _, _, _, _}: MS.normalize_drawer_mode(dm)

def meta_game_vote_open(m: T.RoomMeta) -> Bool:
  match m:
    case T.RMeta{_, _, _, _, _, _, _, _, vo, _, _, _}: vo

def meta_game_votes(m: T.RoomMeta) -> List<&2, T.VoteRec>:
  match m:
    case T.RMeta{_, _, _, _, _, _, _, _, _, gv, _, _}: gv

def meta_emote_seq(m: T.RoomMeta) -> U32:
  match m:
    case T.RMeta{_, _, _, _, _, _, _, _, _, _, es, _}: es

def meta_emotes(m: T.RoomMeta) -> List<&2, T.VoteRec>:
  match m:
    case T.RMeta{_, _, _, _, _, _, _, _, _, _, _, em}: em

# --- Lobby game voting helpers (pure, exported for LAWS.bend) ---
def all_game_id_strs() -> List<&2, String>:
  [
    "quip_clash", "bluffalo", "doodle_duel", "vibe_scale",
    "slide_sabotage", "clue_babble", "flea_market", "housemate_chaos",
    "sort_sprint", "chores_from_hell", "dream_deck", "maraton"
  ]

def count_game_votes_go(votes: List<&2, T.VoteRec>, +gid: String, +acc: U32) -> U32:
  match votes:
    case Nil{}: acc
    case Con{T.VoteItem{_, _, ch, _}, t}:
      next_acc = U.pick_u32(String.eq(ch, gid), U32.add(acc, 1), acc)
      count_game_votes_go(t, gid, next_acc)

def count_game_votes(votes: List<&2, T.VoteRec>, gid: String) -> U32:
  count_game_votes_go(votes, gid, 0)

def remove_game_vote_if(v: T.VoteRec, rest: List<&2, T.VoteRec>, eq: Bool) -> List<&2, T.VoteRec>:
  match eq:
    case True{}: rest
    case False{}: Con{v, rest}

def remove_game_vote(votes: List<&2, T.VoteRec>, +pid: String) -> List<&2, T.VoteRec>:
  match votes:
    case Nil{}: Nil{}
    case Con{T.VoteItem{+voter, sl, ch, num}, t}:
      remove_game_vote_if(T.VoteItem{voter, sl, ch, num}, remove_game_vote(t, pid), String.eq(voter, pid))

def upsert_game_vote(votes: List<&2, T.VoteRec>, +pid: String, +gid: String) -> List<&2, T.VoteRec>:
  Con{T.VoteItem{pid, 0, gid, 1}, remove_game_vote(votes, pid)}

def find_my_game_vote(votes: List<&2, T.VoteRec>, +pid: String) -> String:
  match votes:
    case Nil{}: ""
    case Con{T.VoteItem{voter, _, ch, _}, +t}:
      U.if_lazy(String, String.eq(voter, pid), _ => ch, _ => find_my_game_vote(t, pid))

def leading_game_scan(ids: List<&2, String>, +votes: List<&2, T.VoteRec>, +best_g: String, +best_c: U32) -> String & U32:
  match ids:
    case Nil{}: (best_g, best_c)
    case Con{+gid, +t}:
      +c = count_game_votes(votes, gid)
      U.if_lazy(String & U32, U32.is_gt(c, best_c),
        _ => leading_game_scan(t, votes, gid, c),
        _ => leading_game_scan(t, votes, best_g, best_c))

def leading_game_pair(+votes: List<&2, T.VoteRec>, +fallback: String) -> String & U32:
  +fb_c = count_game_votes(votes, fallback)
  leading_game_scan(all_game_id_strs(), votes, fallback, fb_c)

def fst_str_u32(p: String & U32) -> String:
  (lg, _) = p
  lg

def leading_game(votes: List<&2, T.VoteRec>, fallback: String) -> String:
  fst_str_u32(leading_game_pair(votes, fallback))

def game_counts_fields(ids: List<&2, String>, +votes: List<&2, T.VoteRec>) -> List<&2, String>:
  match ids:
    case Nil{}: Nil{}
    case Con{+gid, t}:
      Con{J.field_u32(gid, count_game_votes(votes, gid)), game_counts_fields(t, votes)}

def lobby_ctrl_finish(+meta: T.RoomMeta, +votes: List<&2, T.VoteRec>, +viewer_id: String, lead_pair: String & U32) -> String:
  (lg, lc) = lead_pair
  +total = U.list_len_u32(T.VoteRec, votes)
  +counts = J.obj(game_counts_fields(all_game_id_strs(), votes))
  J.obj([
    J.field_str("view", meta_tv_hub_view(meta)),
    J.field_str("preview_game", meta_tv_preview_game(meta)),
    J.field_str("drawer", meta_tv_drawer_mode(meta)),
    J.field_bool("vote_open", meta_game_vote_open(meta)),
    J.field_u32("total_votes", total),
    J.field_str("leader_game", lg),
    J.field_u32("leader_votes", lc),
    J.field("counts", counts),
    J.field_str("my_vote", find_my_game_vote(votes, viewer_id))
  ])

def lobby_ctrl_json(+meta: T.RoomMeta, +sg: T.GameId, viewer_id: String) -> String:
  +votes = meta_game_votes(meta)
  +fb = T.game_id_to_str(sg)
  lobby_ctrl_finish(meta, votes, viewer_id, leading_game_pair(votes, fb))

def list_contains_str(xs: List<&2, String>, +target: String) -> Bool:
  match xs:
    case Nil{}: False{}
    case Con{h, t}:
      U.bool_or_lazy(String.eq(h, target), _ => list_contains_str(t, target))

def list_remove_str_if(+h: String, rest: List<&2, String>, eq: Bool) -> List<&2, String>:
  match eq:
    case True{}: rest
    case False{}: Con{h, rest}

def list_remove_str(xs: List<&2, String>, +target: String) -> List<&2, String>:
  match xs:
    case Nil{}: Nil{}
    case Con{+h, t}:
      list_remove_str_if(h, list_remove_str(t, target), String.eq(h, target))

def toggle_str_vote(+xs: List<&2, String>, +pid: String) -> List<&2, String>:
  U.if_lazy(List<&2, String>, list_contains_str(xs, pid),
    _ => list_remove_str(xs, pid),
    _ => Con{pid, xs})

def pack_title_or_empty(mp: Maybe<&2, T.CustomPack>, lang: T.Lang) -> String:
  match mp:
    case None{}: ""
    case Some{p}: CP.pack_title_for_lang(p, lang)

def room_config_json(cfg: T.RoomConfig, cpacks: List<&2, T.CustomPack>, lang: T.Lang, +player_cnt: U32) -> String:
  match cfg:
    case T.RConfig{+cpid, tm, qf, mb, mg, gs, tc, st}:
      title = pack_title_or_empty(CP.find_pack(cpacks, cpid), lang)
      +gs_norm = SC.normalize_scaling_mode(gs, "brackets")
      +mid = SC.scaling_mode_id(gs_norm)
      +tc_clamped = SC.clamp_team_count(tc)
      J.obj([
        J.field_str("custom_pack_id", cpid),
        J.field_str("custom_pack_title", title),
        J.field_str("timer_mode", tm),
        J.field_str("quip_finale_mode", qf),
        J.field_bool("mix_builtin", mb),
        J.field_u32("maraton_goal", mg),
        J.field_str("group_scaling", gs_norm),
        J.field_u32("team_count", tc_clamped),
        J.field_bool("skip_tutorials", st),
        J.field_bool("suggest_large_group", U32.is_eq(SC.suggest_large_group(player_cnt, mid), 1)),
        J.field_u32("recommended_team_count", SC.recommended_team_count(player_cnt)),
        J.field_u32("active_cast_count", SC.active_cast_count(player_cnt, mid)),
        J.field_u32("audience_count", SC.audience_count(player_cnt, mid))
      ])

def scale_init_timers(gi: T.GameInit, +tm_mode: String) -> T.GameInit:
  match gi:
    case T.GInit{st, ph, rd, tr, tm, tt, sd}:
      T.GInit{st, ph, rd, tr, CP.scale_timer(tm, tm_mode), CP.scale_timer(tt, tm_mode), sd}

def should_scale_phase(+old_ph: String, +new_ph: String, +old_tt: U32, +new_tt: U32) -> Bool:
  Bool.or(U.bool_not(String.eq(old_ph, new_ph)), U.bool_not(U32.is_eq(old_tt, new_tt)))

# --- JSON response helpers ---
def err_json(code: String, msg: String) -> String:
  J.obj([
    J.field_bool("ok", False{}),
    J.field_str("error", code),
    J.field_str("message", msg)
  ])

def ok_ver_json(ver: U32) -> String:
  J.obj([
    J.field_bool("ok", True{}),
    J.field_u32("version", ver)
  ])

def json_room_code(+j: J.JVal) -> String:
  +r1 = String.trim(J.get_str(j, "room", ""))
  +r2 = String.trim(J.get_str(j, "room_code", ""))
  String.to_upper(U.pick_str(String.is_empty(r1), r2, r1))

# --- Game catalog metadata (lobby view) ---
def game_meta_json(id: String, title_en: String, title_es: String, pack: String, min_players: U32) -> String:
  J.obj([
    J.field_str("id", id),
    J.field_str("title_en", title_en),
    J.field_str("title_es", title_es),
    J.field_str("pack", pack),
    J.field_u32("min_players", min_players)
  ])

def lobby_view_json(selected: T.GameId, cpacks: List<&2, T.CustomPack>, player_cnt: U32) -> String:
  games = J.arr([
    game_meta_json("quip_clash", "Quip Clash", "Quip Clash", "classic", 2),
    game_meta_json("bluffalo", "Bluffalo", "Bluffalo", "classic", 2),
    game_meta_json("doodle_duel", "Doodle Duel", "Doodle Duel", "classic", 2),
    game_meta_json("vibe_scale", "Vibe Scale", "Vibe Scale", "classic", 2),
    game_meta_json("slide_sabotage", "Slide Sabotage", "Slide Sabotage", "classic", 2),
    game_meta_json("clue_babble", "Clue Babble", "Clue Babble", "original", 2),
    game_meta_json("flea_market", "Flea Market", "Flea Market", "original", 2),
    game_meta_json("housemate_chaos", "Housemate Chaos", "Housemate Chaos", "original", 2),
    game_meta_json("sort_sprint", "Sort Sprint", "Sort Sprint", "original", 2),
    game_meta_json("chores_from_hell", "Chores from Hell", "Chores from Hell", "original", 2),
    game_meta_json("dream_deck", "Dream Deck", "Dream Deck", "original", 2),
    game_meta_json("maraton", "Maratón", "Maratón", "fiesta", 1)
  ])
  J.obj([
    J.field_str("selected_game", T.game_id_to_str(selected)),
    J.field_str("party_mode", party_mode_for_count(player_cnt)),
    J.field("custom_packs", CP.packs_summary_json(cpacks)),
    J.field("games", games)
  ])

# --- Game dispatchers (all 12 modules) ---
def maraton_bank(bank: T.PromptBank) -> T.MaratonBank:
  match bank:
    case T.PBank{_, _, _, _, _, _, _, _, _, _, _, mb}: mb

def prompts_for(bank: T.PromptBank, g: T.GameId) -> List<&2, T.PromptItem>:
  match bank g:
    case T.PBank{p1, _, _, _, _, _, _, _, _, _, _, _} T.G_QuipClash{}: p1
    case T.PBank{_, p2, _, _, _, _, _, _, _, _, _, _} T.G_Bluffalo{}: p2
    case T.PBank{_, _, p3, _, _, _, _, _, _, _, _, _} T.G_DoodleDuel{}: p3
    case T.PBank{_, _, _, p4, _, _, _, _, _, _, _, _} T.G_VibeScale{}: p4
    case T.PBank{_, _, _, _, p5, _, _, _, _, _, _, _} T.G_SlideSabotage{}: p5
    case T.PBank{_, _, _, _, _, p6, _, _, _, _, _, _} T.G_ClueBabble{}: p6
    case T.PBank{_, _, _, _, _, _, p7, _, _, _, _, _} T.G_FleaMarket{}: p7
    case T.PBank{_, _, _, _, _, _, _, p8, _, _, _, _} T.G_HousemateChaos{}: p8
    case T.PBank{_, _, _, _, _, _, _, _, p9, _, _, _} T.G_SortSprint{}: p9
    case T.PBank{_, _, _, _, _, _, _, _, _, p10, _, _} T.G_ChoresFromHell{}: p10
    case T.PBank{_, _, _, _, _, _, _, _, _, _, p11, _} T.G_DreamDeck{}: p11
    case _ T.G_Maraton{}: Nil{}
    case _ T.G_Lobby{}: Nil{}

def dispatch_init_raw(g: T.GameId, players: List<&2, T.Player>, bank: T.PromptBank, cpacks: List<&2, T.CustomPack>, +cfg: T.RoomConfig, seed: U32) -> T.GameInit:
  match g:
    case T.G_Lobby{}: T.GInit{T.GS_Lobby{}, "lobby", 0, 0, 0, 0, seed}
    case T.G_QuipClash{}: GQuipClash.init_cfg(players, CP.resolve_game_prompts(cpacks, T.G_QuipClash{}, prompts_for(bank, T.G_QuipClash{}), cfg), seed, cfg_finale_mode(cfg))
    case T.G_Bluffalo{}: GBluffalo.init(players, CP.resolve_game_prompts(cpacks, T.G_Bluffalo{}, prompts_for(bank, T.G_Bluffalo{}), cfg), seed)
    case T.G_DoodleDuel{}: GDoodleDuel.init(players, CP.resolve_game_prompts(cpacks, T.G_DoodleDuel{}, prompts_for(bank, T.G_DoodleDuel{}), cfg), seed)
    case T.G_VibeScale{}: GVibeScale.init(players, CP.resolve_game_prompts(cpacks, T.G_VibeScale{}, prompts_for(bank, T.G_VibeScale{}), cfg), seed)
    case T.G_SlideSabotage{}: GSlideSabotage.init(players, CP.resolve_game_prompts(cpacks, T.G_SlideSabotage{}, prompts_for(bank, T.G_SlideSabotage{}), cfg), seed)
    case T.G_ClueBabble{}: GClueBabble.init(players, CP.resolve_game_prompts(cpacks, T.G_ClueBabble{}, prompts_for(bank, T.G_ClueBabble{}), cfg), seed)
    case T.G_FleaMarket{}: GFleaMarket.init(players, CP.resolve_game_prompts(cpacks, T.G_FleaMarket{}, prompts_for(bank, T.G_FleaMarket{}), cfg), seed)
    case T.G_HousemateChaos{}: GHousemateChaos.init(players, CP.resolve_game_prompts(cpacks, T.G_HousemateChaos{}, prompts_for(bank, T.G_HousemateChaos{}), cfg), seed)
    case T.G_SortSprint{}: GSortSprint.init(players, CP.resolve_game_prompts(cpacks, T.G_SortSprint{}, prompts_for(bank, T.G_SortSprint{}), cfg), seed)
    case T.G_ChoresFromHell{}: GChoresFromHell.init(players, CP.resolve_game_prompts(cpacks, T.G_ChoresFromHell{}, prompts_for(bank, T.G_ChoresFromHell{}), cfg), seed)
    case T.G_DreamDeck{}: GDreamDeck.init(players, CP.resolve_game_prompts(cpacks, T.G_DreamDeck{}, prompts_for(bank, T.G_DreamDeck{}), cfg), seed)
    case T.G_Maraton{}: GMaraton.init_cfg(players, CP.resolve_maraton_bank(maraton_bank(bank), cpacks, cfg), seed, cfg_maraton_goal(cfg))

def dispatch_init(g: T.GameId, players: List<&2, T.Player>, bank: T.PromptBank, cpacks: List<&2, T.CustomPack>, +cfg: T.RoomConfig, seed: U32) -> T.GameInit:
  scale_init_timers(dispatch_init_raw(g, players, bank, cpacks, cfg, seed), cfg_timer_mode(cfg))

def dispatch_on_action(g: T.GameId, state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, lang: T.Lang, pid: String, kind: String, payload: J.JVal) -> T.GameStep:
  match g:
    case T.G_Lobby{}: U.err_step("not_in_game", "No active game.", "No hay juego activo.", state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)
    case T.G_QuipClash{}: GQuipClash.on_action(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case T.G_Bluffalo{}: GBluffalo.on_action(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case T.G_DoodleDuel{}: GDoodleDuel.on_action(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case T.G_VibeScale{}: GVibeScale.on_action(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case T.G_SlideSabotage{}: GSlideSabotage.on_action(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case T.G_ClueBabble{}: GClueBabble.on_action(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case T.G_FleaMarket{}: GFleaMarket.on_action(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case T.G_HousemateChaos{}: GHousemateChaos.on_action(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case T.G_SortSprint{}: GSortSprint.on_action(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case T.G_ChoresFromHell{}: GChoresFromHell.on_action(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case T.G_DreamDeck{}: GDreamDeck.on_action(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)
    case T.G_Maraton{}: GMaraton.on_action(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, pid, kind, payload)

def dispatch_on_tick(g: T.GameId, state: T.GameState, players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, timer_ms: U32, timer_total_ms: U32, seed: U32, lang: T.Lang, dt_ms: U32) -> T.GameStep:
  match g:
    case T.G_Lobby{}: U.noop_step(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed)
    case T.G_QuipClash{}: GQuipClash.on_tick(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, dt_ms)
    case T.G_Bluffalo{}: GBluffalo.on_tick(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, dt_ms)
    case T.G_DoodleDuel{}: GDoodleDuel.on_tick(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, dt_ms)
    case T.G_VibeScale{}: GVibeScale.on_tick(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, dt_ms)
    case T.G_SlideSabotage{}: GSlideSabotage.on_tick(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, dt_ms)
    case T.G_ClueBabble{}: GClueBabble.on_tick(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, dt_ms)
    case T.G_FleaMarket{}: GFleaMarket.on_tick(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, dt_ms)
    case T.G_HousemateChaos{}: GHousemateChaos.on_tick(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, dt_ms)
    case T.G_SortSprint{}: GSortSprint.on_tick(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, dt_ms)
    case T.G_ChoresFromHell{}: GChoresFromHell.on_tick(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, dt_ms)
    case T.G_DreamDeck{}: GDreamDeck.on_tick(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, dt_ms)
    case T.G_Maraton{}: GMaraton.on_tick(state, players, phase, round, total_rounds, timer_ms, timer_total_ms, seed, lang, dt_ms)

def dispatch_render_view(g: T.GameId, state: T.GameState, +players: List<&2, T.Player>, phase: String, round: U32, total_rounds: U32, lang: T.Lang, is_tv: Bool, viewer_id: String, selected: T.GameId, cpacks: List<&2, T.CustomPack>) -> String:
  match g:
    case T.G_Lobby{}: lobby_view_json(selected, cpacks, U.players_count(players))
    case T.G_QuipClash{}: GQuipClash.render_view(state, players, phase, round, total_rounds, lang, is_tv, viewer_id)
    case T.G_Bluffalo{}: GBluffalo.render_view(state, players, phase, round, total_rounds, lang, is_tv, viewer_id)
    case T.G_DoodleDuel{}: GDoodleDuel.render_view(state, players, phase, round, total_rounds, lang, is_tv, viewer_id)
    case T.G_VibeScale{}: GVibeScale.render_view(state, players, phase, round, total_rounds, lang, is_tv, viewer_id)
    case T.G_SlideSabotage{}: GSlideSabotage.render_view(state, players, phase, round, total_rounds, lang, is_tv, viewer_id)
    case T.G_ClueBabble{}: GClueBabble.render_view(state, players, phase, round, total_rounds, lang, is_tv, viewer_id)
    case T.G_FleaMarket{}: GFleaMarket.render_view(state, players, phase, round, total_rounds, lang, is_tv, viewer_id)
    case T.G_HousemateChaos{}: GHousemateChaos.render_view(state, players, phase, round, total_rounds, lang, is_tv, viewer_id)
    case T.G_SortSprint{}: GSortSprint.render_view(state, players, phase, round, total_rounds, lang, is_tv, viewer_id)
    case T.G_ChoresFromHell{}: GChoresFromHell.render_view(state, players, phase, round, total_rounds, lang, is_tv, viewer_id)
    case T.G_DreamDeck{}: GDreamDeck.render_view(state, players, phase, round, total_rounds, lang, is_tv, viewer_id)
    case T.G_Maraton{}: GMaraton.render_view(state, players, phase, round, total_rounds, lang, is_tv, viewer_id)

def dispatch_has_submitted(g: T.GameId, state: T.GameState, phase: String, pid: String) -> Bool:
  match g:
    case T.G_Lobby{}: False{}
    case T.G_QuipClash{}: GQuipClash.has_submitted(state, phase, pid)
    case T.G_Bluffalo{}: GBluffalo.has_submitted(state, phase, pid)
    case T.G_DoodleDuel{}: GDoodleDuel.has_submitted(state, phase, pid)
    case T.G_VibeScale{}: GVibeScale.has_submitted(state, phase, pid)
    case T.G_SlideSabotage{}: GSlideSabotage.has_submitted(state, phase, pid)
    case T.G_ClueBabble{}: GClueBabble.has_submitted(state, phase, pid)
    case T.G_FleaMarket{}: GFleaMarket.has_submitted(state, phase, pid)
    case T.G_HousemateChaos{}: GHousemateChaos.has_submitted(state, phase, pid)
    case T.G_SortSprint{}: GSortSprint.has_submitted(state, phase, pid)
    case T.G_ChoresFromHell{}: GChoresFromHell.has_submitted(state, phase, pid)
    case T.G_DreamDeck{}: GDreamDeck.has_submitted(state, phase, pid)
    case T.G_Maraton{}: GMaraton.has_submitted(state, phase, pid)

# --- Random room codes (24 unambiguous uppercase letters, no I/O/0/1) & hex tokens ---
def code_char_go(m: U32) -> Char:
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

def code_char(+i: U32) -> Char:
  code_char_go(U32.mod(i, 24))

def gen_code4(seed: U32) -> U32 & String:
  +s1 = U.lcg_next(seed)
  +s2 = U.lcg_next(s1)
  +s3 = U.lcg_next(s2)
  +s4 = U.lcg_next(s3)
  c1 = code_char(U32.shrn(s1, 8n))
  c2 = code_char(U32.shrn(s2, 8n))
  c3 = code_char(U32.shrn(s3, 8n))
  c4 = code_char(U32.shrn(s4, 8n))
  (s4, SCon{c1, SCon{c2, SCon{c3, SCon{c4, SNil{}}}}})

def hex_char(+i: U32) -> Char:
  +m = U32.mod(i, 16)
  U.if_lazy(Char, U32.is_lt(m, 10), _ => Chr{U32.add(48, m)}, _ => Chr{U32.add(87, m)})

def gen_hex_fold(fuel: Nat, seed: U32, acc: String) -> U32 & String:
  match fuel:
    case 0n:
      (seed, acc)
    case 1n+p:
      +s2 = U.lcg_next(seed)
      ch = hex_char(U32.mod(U32.shrn(s2, 8n), 16))
      gen_hex_fold(p, s2, SCon{ch, acc})

def gen_token(seed: U32) -> U32 & String:
  gen_hex_fold(16n, seed, "")

# --- Avatars & vibrant colors (32 distinct pairs) ---
def avatar_for_go(m: U32) -> String:
  match m:
    case 0: "fox"
    case 1: "frog"
    case 2: "octopus"
    case 3: "bee"
    case 4: "unicorn"
    case 5: "dino"
    case 6: "crab"
    case 7: "owl"
    case 8: "penguin"
    case 9: "cat"
    case 10: "dog"
    case 11: "lion"
    case 12: "panda"
    case 13: "koala"
    case 14: "tiger"
    case 15: "monkey"
    case 16: "whale"
    case 17: "shark"
    case 18: "butterfly"
    case 19: "snail"
    case 20: "turtle"
    case 21: "flamingo"
    case 22: "parrot"
    case 23: "peacock"
    case 24: "hedgehog"
    case 25: "raccoon"
    case 26: "sloth"
    case 27: "alpaca"
    case 28: "squid"
    case 29: "lizard"
    case 30: "dragon"
    case _: "otter"

def avatar_for(+idx: U32) -> String:
  avatar_for_go(U32.mod(idx, 32))

def color_for_go(m: U32) -> String:
  match m:
    case 0: "#ff5e7e"
    case 1: "#22d3a6"
    case 2: "#a855f7"
    case 3: "#facc15"
    case 4: "#fb923c"
    case 5: "#38bdf8"
    case 6: "#f472b6"
    case 7: "#4ade80"
    case 8: "#ef4444"
    case 9: "#14b8a6"
    case 10: "#8b5cf6"
    case 11: "#eab308"
    case 12: "#f97316"
    case 13: "#0ea5e9"
    case 14: "#ec4899"
    case 15: "#10b981"
    case 16: "#fb7185"
    case 17: "#2dd4bf"
    case 18: "#c084fc"
    case 19: "#fde047"
    case 20: "#fdba74"
    case 21: "#7dd3fc"
    case 22: "#f9a8d4"
    case 23: "#86efac"
    case 24: "#e11d48"
    case 25: "#06b6d4"
    case 26: "#6366f1"
    case 27: "#84cc16"
    case 28: "#d97706"
    case 29: "#3b82f6"
    case 30: "#d946ef"
    case _: "#059669"

def color_for(+idx: U32) -> String:
  color_for_go(U32.mod(idx, 32))

# --- v9.6 Avatar picker & live lobby/gameover emote helpers (pure, exported for LAWS.bend) ---
def player_color_of(mp: Maybe<&2, T.Player>) -> String:
  match mp:
    case None{}: "#f04e23"
    case Some{T.PlayerRec{_, _, _, _, col, _, _}}: col

def find_player_color(players: List<&2, T.Player>, pid: String) -> String:
  player_color_of(U.find_player(players, pid))

def normalize_emote_kind(raw: String) -> String:
  +s = String.to_lower(String.trim(raw))
  U.if_lazy(String, String.eq(s, "honk"),
    _ => "honk",
    _ => U.if_lazy(String, String.eq(s, "popcorn"),
      _ => "popcorn",
      _ => U.if_lazy(String, String.eq(s, "applause"),
        _ => "applause",
        _ => U.if_lazy(String, String.eq(s, "confetti"),
          _ => "confetti",
          _ => ""))))

def push_lobby_emote(emotes: List<&2, T.VoteRec>, pid: String, seq: U32, kind: String) -> List<&2, T.VoteRec>:
  U.list_take_u32(T.VoteRec, Con{T.VoteItem{pid, seq, kind, 0}, emotes}, 8)

def emote_allowed_phase(+ph: String) -> Bool:
  U.bool_or_lazy(String.eq(ph, "lobby"), _ => String.eq(ph, "gameover"))

def emotes_json_go(emotes: List<&2, T.VoteRec>, +players: List<&2, T.Player>) -> List<&2, String>:
  match emotes:
    case Nil{}: Nil{}
    case Con{T.VoteItem{+pid, seq, kind, _}, t}:
      nm = U.player_name(players, pid)
      col = find_player_color(players, pid)
      item = J.obj([
        J.field_u32("seq", seq),
        J.field_str("player_id", pid),
        J.field_str("name", nm),
        J.field_str("color", col),
        J.field_str("kind", kind)
      ])
      Con{item, emotes_json_go(t, players)}

def emotes_json(emotes: List<&2, T.VoteRec>, players: List<&2, T.Player>) -> String:
  J.arr(emotes_json_go(emotes, players))

def update_one_player_avatar(p: T.Player, +av_idx: U32, +col_idx: U32, +has_av: Bool, +has_col: Bool, eq: Bool) -> T.Player:
  match p eq:
    case T.PlayerRec{id, nm, tok, av, col, sc, vip} True{}:
      nav = U.pick_str(has_av, avatar_for(av_idx), av)
      ncol = U.pick_str(has_col, color_for(col_idx), col)
      T.PlayerRec{id, nm, tok, nav, ncol, sc, vip}
    case pp False{}:
      pp

def update_player_avatar(players: List<&2, T.Player>, +pid: String, +av_idx: U32, +col_idx: U32, +has_av: Bool, +has_col: Bool) -> List<&2, T.Player>:
  match players:
    case Nil{}: Nil{}
    case Con{T.PlayerRec{+id, nm, tok, av, col, sc, vip}, t}:
      +p = {T.PlayerRec{id, nm, tok, av, col, sc, vip} : T.Player}
      +updated = update_one_player_avatar(p, av_idx, col_idx, has_av, has_col, String.eq(id, pid))
      Con{updated, update_player_avatar(t, pid, av_idx, col_idx, has_av, has_col)}

# --- Room lookup & update helpers ---
def find_room_if(r: T.Room, rest: Unit -> Maybe<&2, T.Room>, eq: Bool) -> Maybe<&2, T.Room>:
  match eq:
    case True{}: Some{r}
    case False{}: rest(Unit{})

def find_room(rooms: List<&2, T.Room>, +code: String) -> Maybe<&2, T.Room>:
  match rooms:
    case Nil{}:
      None{}
    case Con{T.RoomRec{+rc, ver, ln, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta}, t}:
      find_room_if(T.RoomRec{rc, ver, ln, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta}, _ => find_room(t, code), String.eq(rc, code))

def room_exists_of(m: Maybe<&2, T.Room>) -> Bool:
  match m:
    case None{}: False{}
    case Some{_}: True{}

def room_exists(rooms: List<&2, T.Room>, code: String) -> Bool:
  room_exists_of(find_room(rooms, code))

def replace_room_if(old_r: T.Room, new_r: T.Room, +t: List<&2, T.Room>, rest: Unit -> List<&2, T.Room>, eq: Bool) -> List<&2, T.Room>:
  match eq:
    case True{}: Con{new_r, t}
    case False{}: Con{old_r, rest(Unit{})}

def replace_room(rooms: List<&2, T.Room>, +code: String, +new_r: T.Room) -> List<&2, T.Room>:
  match rooms:
    case Nil{}:
      [new_r]
    case Con{T.RoomRec{+rc, ver, ln, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta}, +t}:
      replace_room_if(T.RoomRec{rc, ver, ln, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta}, new_r, t, _ => replace_room(t, code, new_r), String.eq(rc, code))

def gen_unique_code(fuel: Nat, +rooms: List<&2, T.Room>, seed: U32) -> U32 & String:
  match fuel:
    case 0n:
      gen_code4(seed)
    case 1n+p:
      +s1 = U.lcg_next(seed)
      +s2 = U.lcg_next(s1)
      +s3 = U.lcg_next(s2)
      +s4 = U.lcg_next(s3)
      +code = {SCon{code_char(U32.shrn(s1, 8n)), SCon{code_char(U32.shrn(s2, 8n)), SCon{code_char(U32.shrn(s3, 8n)), SCon{code_char(U32.shrn(s4, 8n)), SNil{}}}}} : String}
      U.if_lazy(U32 & String, room_exists(rooms, code),
        _ => gen_unique_code(p, rooms, s4),
        _ => (s4, code))

# --- Player token lookup (for reconnect) ---
def find_player_tok_if(p: T.Player, rest: Unit -> Maybe<&2, T.Player>, eq: Bool) -> Maybe<&2, T.Player>:
  match eq:
    case True{}: Some{p}
    case False{}: rest(Unit{})

def find_player_by_token(players: List<&2, T.Player>, +tok: String) -> Maybe<&2, T.Player>:
  match players:
    case Nil{}:
      None{}
    case Con{T.PlayerRec{id, nm, +pt, av, col, sc, vip}, t}:
      find_player_tok_if(T.PlayerRec{id, nm, pt, av, col, sc, vip}, _ => find_player_by_token(t, tok), String.eq(pt, tok))

def find_player_by_name(players: List<&2, T.Player>, +nm: String) -> Maybe<&2, T.Player>:
  match players:
    case Nil{}:
      None{}
    case Con{T.PlayerRec{id, +pnm, pt, av, col, sc, vip}, t}:
      find_player_tok_if(T.PlayerRec{id, pnm, pt, av, col, sc, vip}, _ => find_player_by_name(t, nm), U.text_eq_norm(pnm, nm))

def join_resolve_existing(m_tok: Maybe<&2, T.Player>, ps: List<&2, T.Player>, +nm: String) -> Maybe<&2, T.Player>:
  match m_tok:
    case Some{p}:
      Some{p}
    case None{}:
      U.if_lazy(Maybe<&2, T.Player>, String.is_empty(nm),
        _ => None{},
        _ => find_player_by_name(ps, nm))

def join_ok_json(room_code: String, p: T.Player, reconnected: Bool) -> String:
  match p:
    case T.PlayerRec{id, nm, tok, av, col, _, vip}:
      J.obj([
        J.field_bool("ok", True{}),
        J.field_str("room_code", room_code),
        J.field_str("player_id", id),
        J.field_str("token", tok),
        J.field_bool("is_vip", vip),
        J.field_str("name", nm),
        J.field_str("avatar", av),
        J.field_str("color", col),
        J.field_bool("reconnected", reconnected)
      ])

# --- State JSON builder ---
def player_json_scaled(p: T.Player, submitted: Bool, team_idx: U32, is_audience: Bool) -> String:
  match p:
    case T.PlayerRec{id, nm, _, av, col, sc, vip}:
      J.obj([
        J.field_str("id", id),
        J.field_str("name", nm),
        J.field_str("avatar", av),
        J.field_str("color", col),
        J.field_u32("score", sc),
        J.field_bool("is_vip", vip),
        J.field_bool("submitted", submitted),
        J.field_u32("team_idx", team_idx),
        J.field_bool("is_audience", is_audience)
      ])

def players_json_go(players: List<&2, T.Player>, +g: T.GameId, +gs: T.GameState, +ph: String, +idx: U32, +mode_id: U32, +team_cnt: U32) -> List<&2, String>:
  match players:
    case Nil{}:
      Nil{}
    case Con{T.PlayerRec{+id, nm, tok, av, col, sc, vip}, t}:
      sub = dispatch_has_submitted(g, gs, ph, id)
      tidx = SC.assign_team(idx, team_cnt)
      is_aud = U32.is_zero(SC.is_active_cast(idx, mode_id))
      Con{player_json_scaled(T.PlayerRec{id, nm, tok, av, col, sc, vip}, sub, tidx, is_aud), players_json_go(t, g, gs, ph, U32.add(idx, 1), mode_id, team_cnt)}

def pause_votes_json(vs: List<&2, String>) -> String:
  J.str_list(vs)

def state_full_json(r: T.Room, is_tv: Bool, +viewer_id: String, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>) -> String:
  match r:
    case T.RoomRec{code, ver, +lang, +sg, +ag, +ph, +rd, +tr, tm, tt, +ps, +gs, _, _, +cfg, +meta}:
      +pcnt = U.players_count(ps)
      +mid = SC.scaling_mode_id(cfg_group_scaling(cfg))
      +tc = SC.clamp_team_count(cfg_team_count(cfg))
      +pm = meta_played_mask(meta)
      +tut_on = meta_tutorial_active(meta)
      +tut_ms = meta_tutorial_ms(meta)
      +pz = meta_paused(meta)
      +pvs = meta_pause_votes(meta)
      +pneed = pause_majority_needed(pcnt)
      view = dispatch_render_view(ag, gs, ps, ph, rd, tr, lang, is_tv, viewer_id, sg, cpacks)
      J.obj([
        J.field_bool("ok", True{}),
        J.field_bool("unchanged", False{}),
        J.field_str("room_code", code),
        J.field_u32("version", ver),
        J.field_str("lang", T.lang_to_str(lang)),
        J.field_str("selected_game", T.game_id_to_str(sg)),
        J.field_str("game_id", T.game_id_to_str(ag)),
        J.field_str("game_title", T.game_title(ag, lang)),
        J.field_str("phase", ph),
        J.field_u32("round", rd),
        J.field_u32("total_rounds", tr),
        J.field_u32("timer_ms", tm),
        J.field_u32("timer_total_ms", tt),
        J.field_bool("tutorial_active", tut_on),
        J.field_u32("tutorial_ms", tut_ms),
        J.field_u32("tutorial_total_ms", tutorial_total_ms_const()),
        J.field_bool("paused", pz),
        J.field("pause_votes", pause_votes_json(pvs)),
        J.field_u32("pause_votes_needed", pneed),
        J.field_u32("played_mask", pm),
        J.field("lobby_ctrl", lobby_ctrl_json(meta, sg, viewer_id)),
        J.field("maraton_save", MS.latest_save_summary_json(msaves)),
        J.field("room_config", room_config_json(cfg, cpacks, lang, pcnt)),
        J.field_u32("emote_seq", meta_emote_seq(meta)),
        J.field("emotes", emotes_json(meta_emotes(meta), ps)),
        J.field("players", J.arr(players_json_go(ps, ag, gs, ph, 0, mid, tc))),
        J.field("view", view)
      ])

def state_unchanged_json(ver: U32, tm: U32, tt: U32, tut_ms: U32, paused: Bool) -> String:
  J.obj([
    J.field_bool("ok", True{}),
    J.field_bool("unchanged", True{}),
    J.field_u32("version", ver),
    J.field_u32("timer_ms", tm),
    J.field_u32("timer_total_ms", tt),
    J.field_u32("tutorial_ms", tut_ms),
    J.field_bool("paused", paused)
  ])

# --- Auth helpers ---
def is_vip_or_tv(+players: List<&2, T.Player>, +pid: String, tok: String, allow_tv: Bool) -> Bool:
  tv_ok = Bool.and(allow_tv, String.eq(pid, "tv"))
  U.if_lazy(Bool, tv_ok,
    _ => True{},
    _ => U.if_lazy(Bool, U.player_token_ok(players, pid, tok),
      _ => U.player_is_vip(players, pid),
      _ => False{}))

def not_lobby(g: T.GameId) -> Bool:
  match g:
    case T.G_Lobby{}: False{}
    case _: True{}

# --- Maratón autosave sync helper ---
def upsert_if_some(msaves: List<&2, T.MaratonSave>, ms: Maybe<&2, T.MaratonSave>) -> List<&2, T.MaratonSave>:
  match ms:
    case None{}: msaves
    case Some{sv}: MS.upsert_save(msaves, sv)

def sync_maraton_save(+msaves: List<&2, T.MaratonSave>, +code: String, lang: T.Lang, ag: T.GameId, +nph: String, nps: List<&2, T.Player>, ngs: T.GameState) -> List<&2, T.MaratonSave>:
  match ag:
    case T.G_Maraton{}:
      U.if_lazy(List<&2, T.MaratonSave>, String.eq(nph, "gameover"),
        _ => MS.delete_save(msaves, code),
        _ => upsert_if_some(msaves, GMaraton.extract_save(code, lang, nps, ngs)))
    case _:
      msaves

# --- Apply GameStep back onto Room (scales timer on entering a new timed phase) ---
def apply_game_step_ok(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, +code: String, +ver: U32, +lang: T.Lang, sg: T.GameId, +ag: T.GameId, old_ph: String, old_tt: U32, np: U32, +cfg: T.RoomConfig, meta: T.RoomMeta, +ngs: T.GameState, +nps: List<&2, T.Player>, +nph: String, nrd: U32, ntr: U32, +ntm: U32, +ntt: U32, nsd: U32, +chg: Bool) -> T.ServerState & String:
  +nver = U.pick_u32(chg, U32.add(ver, 1), ver)
  +do_scale = should_scale_phase(old_ph, nph, old_tt, ntt)
  +tmode = cfg_timer_mode(cfg)
  +ftm = U.if_lazy(U32, do_scale, _ => CP.scale_timer(ntm, tmode), _ => ntm)
  +ftt = U.if_lazy(U32, do_scale, _ => CP.scale_timer(ntt, tmode), _ => ntt)
  +next_saves = U.if_lazy(List<&2, T.MaratonSave>, chg,
    _ => sync_maraton_save(msaves, code, lang, ag, nph, nps, ngs),
    _ => msaves)
  nr = {T.RoomRec{code, nver, lang, sg, ag, nph, nrd, ntr, ftm, ftt, nps, ngs, nsd, np, cfg, meta} : T.Room}
  (T.SState{replace_room(rooms, code, nr), bank, rng, cpacks, next_saves}, H.resp_json(H.status_ok(), ok_ver_json(nver)))

def apply_game_step(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, room: T.Room, step: T.GameStep) -> T.ServerState & String:
  match room step:
    case T.RoomRec{code, ver, +lang, sg, ag, ph, _, _, _, tt, _, _, _, np, cfg, meta} T.GStep{ok, ecode, men, mes, ngs, nps, nph, nrd, ntr, ntm, ntt, nsd, chg}:
      U.if_lazy(T.ServerState & String, ok,
        _ => apply_game_step_ok(rooms, bank, rng, cpacks, msaves, code, ver, lang, sg, ag, ph, tt, np, cfg, meta, ngs, nps, nph, nrd, ntr, ntm, ntt, nsd, chg),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("400 Bad Request", err_json(ecode, U.lang_text(lang, men, mes)))))

# --- POST /api/room/create ---
def create_room_finish(rooms: List<&2, T.Room>, bank: T.PromptBank, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +lang: T.Lang, pair: U32 & String) -> T.ServerState & String:
  (s1, +code) = pair
  +rseed = U.lcg_next(s1)
  nr = {T.RoomRec{code, 1, lang, T.G_QuipClash{}, T.G_Lobby{}, "lobby", 0, 0, 0, 0, Nil{}, T.GS_Lobby{}, rseed, 1, T.default_room_config(), T.default_room_meta()} : T.Room}
  kept = U.list_take_u32(T.Room, rooms, 63)
  body = J.obj([
    J.field_bool("ok", True{}),
    J.field_str("room_code", code),
    J.field_str("lang", T.lang_to_str(lang))
  ])
  (T.SState{Con{nr, kept}, bank, rseed, cpacks, msaves}, H.resp_json(H.status_ok(), body))

def create_room_go(+rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, j: J.JVal, entropy: U32) -> T.ServerState & String:
  lang = T.lang_from_str(J.get_str(j, "lang", "en"))
  s0 = U.lcg_next(U32.xor(rng, entropy))
  create_room_finish(rooms, bank, cpacks, msaves, lang, gen_unique_code(32n, rooms, s0))

def api_create_room(state: T.ServerState, raw_body: String, entropy: U32) -> T.ServerState & String:
  match state:
    case T.SState{rooms, bank, rng, cpacks, msaves}:
      create_room_go(rooms, bank, rng, cpacks, msaves, J.parse(raw_body), entropy)

# --- POST /api/room/join ---
def join_create_player(rooms: List<&2, T.Room>, bank: T.PromptBank, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +code: String, ver: U32, lang: T.Lang, sg: T.GameId, ag: T.GameId, ph: String, rd: U32, tr: U32, tm: U32, tt: U32, ps: List<&2, T.Player>, gs: T.GameState, sd: U32, +np: U32, cfg: T.RoomConfig, meta: T.RoomMeta, +cnt: U32, nm: String, pair: U32 & String) -> T.ServerState & String:
  (s1, tok) = pair
  pid = "p" ++ U32.show(np)
  +idx = U32.sub(np, 1)
  av = avatar_for(idx)
  col = color_for(idx)
  vip = U32.is_zero(cnt)
  +np_rec = {T.PlayerRec{pid, String.take(nm, 20n), tok, av, col, 0, vip} : T.Player}
  nps = List.append(&2, T.Player, ps, [np_rec])
  nr = {T.RoomRec{code, U32.add(ver, 1), lang, sg, ag, ph, rd, tr, tm, tt, nps, gs, sd, U32.add(np, 1), cfg, meta} : T.Room}
  (T.SState{replace_room(rooms, code, nr), bank, s1, cpacks, msaves}, H.resp_json(H.status_ok(), join_ok_json(code, np_rec, False{})))

def join_new_player(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, +nm: String, entropy: U32) -> T.ServerState & String:
  match r:
    case T.RoomRec{code, ver, +lang, sg, ag, ph, rd, tr, tm, tt, +ps, gs, sd, np, cfg, meta}:
      +cnt = U.players_count(ps)
      U.if_lazy(T.ServerState & String, String.is_empty(nm),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("400 Bad Request", err_json("empty_name", U.lang_text(lang, "Please enter your name.", "Escribe tu nombre.")))),
        _ => U.if_lazy(T.ServerState & String, U.bool_not(room_can_join(cnt)),
          _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("400 Bad Request", err_json("room_full", U.lang_text(lang, "Room is full (max 32 players).", "La sala está llena (máx. 32 jugadores).")))),
          _ => join_create_player(rooms, bank, cpacks, msaves, code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta, cnt, nm, gen_token(U.lcg_next(U32.xor(rng, entropy))))))

def join_check_reconnect(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, r: T.Room, nm: String, m_existing: Maybe<&2, T.Player>, entropy: U32) -> T.ServerState & String:
  match r m_existing:
    case T.RoomRec{code, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _} Some{p}:
      (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), join_ok_json(code, p, True{})))
    case rr None{}:
      join_new_player(rooms, bank, rng, cpacks, msaves, rr, nm, entropy)

def join_with_room(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, mr: Maybe<&2, T.Room>, +nm: String, +tok: String, entropy: U32) -> T.ServerState & String:
  match mr:
    case None{}:
      (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("404 Not Found", err_json("room_not_found", "Room not found.")))
    case Some{T.RoomRec{code, ver, lang, sg, ag, ph, rd, tr, tm, tt, +ps, gs, sd, np, cfg, meta}}:
      m_tok = U.if_lazy(Maybe<&2, T.Player>, String.is_empty(tok),
        _ => None{},
        _ => find_player_by_token(ps, tok))
      m_ex = join_resolve_existing(m_tok, ps, nm)
      join_check_reconnect(rooms, bank, rng, cpacks, msaves, T.RoomRec{code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta}, nm, m_ex, entropy)

def join_parsed_ok(+rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +j: J.JVal, entropy: U32) -> T.ServerState & String:
  code = json_room_code(j)
  nm = String.trim(J.get_str(j, "name", ""))
  tok = String.trim(J.get_str(j, "token", ""))
  join_with_room(rooms, bank, rng, cpacks, msaves, find_room(rooms, code), nm, tok, entropy)

def join_parsed(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, +j: J.JVal, entropy: U32) -> T.ServerState & String:
  U.if_lazy(T.ServerState & String, J.is_ok(j),
    _ => join_parsed_ok(rooms, bank, rng, cpacks, msaves, j, entropy),
    _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("400 Bad Request", err_json("bad_json", "Invalid JSON body."))))

def api_join_room(state: T.ServerState, raw_body: String, entropy: U32) -> T.ServerState & String:
  match state:
    case T.SState{rooms, bank, rng, cpacks, msaves}:
      join_parsed(rooms, bank, rng, cpacks, msaves, J.parse(raw_body), entropy)

# --- GET /api/state ---
def state_for_room(mr: Maybe<&2, T.Room>, +ver: U32, is_tv: Bool, viewer_id: String, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>) -> String:
  match mr:
    case None{}:
      H.resp_json("404 Not Found", err_json("room_not_found", "Room not found."))
    case Some{T.RoomRec{code, +rver, lang, sg, ag, ph, rd, tr, +tm, +tt, ps, gs, sd, np, cfg, +meta}}:
      unchanged = Bool.and(U32.is_gt(ver, 0), U32.is_eq(ver, rver))
      +tut_ms = meta_tutorial_ms(meta)
      +pz = meta_paused(meta)
      U.if_lazy(String, unchanged,
        _ => H.resp_json(H.status_ok(), state_unchanged_json(rver, tm, tt, tut_ms, pz)),
        _ => H.resp_json(H.status_ok(), state_full_json(T.RoomRec{code, rver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta}, is_tv, viewer_id, cpacks, msaves)))

def api_get_state(state: T.ServerState, +qs: List<&2, T.KV>) -> T.ServerState & String:
  match state:
    case T.SState{+rooms, bank, rng, +cpacks, +msaves}:
      +rc1 = String.trim(H.query_get(qs, "room", ""))
      +rc2 = String.trim(H.query_get(qs, "room_code", ""))
      code = String.to_upper(U.pick_str(String.is_empty(rc1), rc2, rc1))
      ver = H.parse_u32_strict(H.query_get(qs, "ver", "0"), 0)
      role = String.to_lower(String.trim(H.query_get(qs, "role", "player")))
      +is_tv = String.eq(role, "tv")
      viewer = U.pick_str(is_tv, "", String.trim(H.query_get(qs, "player", "")))
      resp = state_for_room(find_room(rooms, code), ver, is_tv, viewer, cpacks, msaves)
      (T.SState{rooms, bank, rng, cpacks, msaves}, resp)

# --- GET /api/custom/list, /api/custom/get, /api/maraton/saves ---
def api_custom_list(state: T.ServerState) -> T.ServerState & String:
  match state:
    case T.SState{rooms, bank, rng, +cpacks, msaves}:
      body = J.obj([
        J.field_bool("ok", True{}),
        J.field("packs", CP.packs_summary_json(cpacks))
      ])
      (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), body))

def custom_get_resp(mp: Maybe<&2, T.CustomPack>) -> String:
  match mp:
    case None{}:
      H.resp_json("404 Not Found", err_json("pack_not_found", "Custom episode not found."))
    case Some{p}:
      body = J.obj([
        J.field_bool("ok", True{}),
        J.field("pack", CP.pack_full_json(p))
      ])
      H.resp_json(H.status_ok(), body)

def api_custom_get(state: T.ServerState, +qs: List<&2, T.KV>) -> T.ServerState & String:
  match state:
    case T.SState{rooms, bank, rng, +cpacks, msaves}:
      +k1 = String.trim(H.query_get(qs, "id", ""))
      +k2 = String.trim(H.query_get(qs, "code", ""))
      key = U.pick_str(String.is_empty(k1), k2, k1)
      resp = custom_get_resp(CP.find_pack(cpacks, key))
      (T.SState{rooms, bank, rng, cpacks, msaves}, resp)

def api_maraton_saves(state: T.ServerState) -> T.ServerState & String:
  match state:
    case T.SState{rooms, bank, rng, cpacks, +msaves}:
      body = J.obj([
        J.field_bool("ok", True{}),
        J.field("saves", MS.saves_list_json(msaves))
      ])
      (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), body))

# --- POST /api/action ---
def pick_start_game(+sg: T.GameId, payload: J.JVal) -> T.GameId:
  +pg = T.game_id_from_str(J.get_str(payload, "game", ""))
  U.if_lazy(T.GameId, not_lobby(pg),
    _ => pg,
    _ => U.if_lazy(T.GameId, not_lobby(sg), _ => sg, _ => T.G_QuipClash{}))

def finish_start_game(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +code: String, ver: U32, lang: T.Lang, +target: T.GameId, reset_ps: List<&2, T.Player>, np: U32, +cfg: T.RoomConfig, +old_meta: T.RoomMeta, gi: T.GameInit) -> T.ServerState & String:
  match gi:
    case T.GInit{ngs, nph, nrd, ntr, ntm, ntt, nsd}:
      +nver = U32.add(ver, 1)
      +played_mask = meta_played_mask(old_meta)
      +show_tut = should_show_tutorial(played_mask, target, cfg_skip_tutorials(cfg))
      +new_mask = U32.or(played_mask, game_bit(target))
      +tut_ms = U.pick_u32(show_tut, tutorial_total_ms_const(), 0)
      +nmeta = {T.RMeta{new_mask, show_tut, tut_ms, False{}, Nil{}, meta_tv_hub_view(old_meta), "", meta_tv_drawer_mode(old_meta), False{}, Nil{}, meta_emote_seq(old_meta), Nil{}} : T.RoomMeta}
      nr = {T.RoomRec{code, nver, lang, target, target, nph, nrd, ntr, ntm, ntt, reset_ps, ngs, nsd, np, cfg, nmeta} : T.Room}
      (T.SState{replace_room(rooms, code, nr), bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), ok_ver_json(nver)))

def apply_select_game(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, +code: String, +ver: U32, +lang: T.Lang, ag: T.GameId, ph: String, rd: U32, tr: U32, tm: U32, tt: U32, ps: List<&2, T.Player>, gs: T.GameState, sd: U32, np: U32, cfg: T.RoomConfig, meta: T.RoomMeta, payload: J.JVal) -> T.ServerState & String:
  +ng = T.game_id_from_str(J.get_str(payload, "game", ""))
  U.if_lazy(T.ServerState & String, not_lobby(ng),
    _ => (T.SState{replace_room(rooms, code, T.RoomRec{code, U32.add(ver, 1), lang, ng, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta}), bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), ok_ver_json(U32.add(ver, 1)))),
    _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("400 Bad Request", err_json("invalid_game", U.lang_text(lang, "Unknown game.", "Juego desconocido.")))))

def action_select_game(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, pid: String, tok: String, payload: J.JVal) -> T.ServerState & String:
  match r:
    case T.RoomRec{code, ver, +lang, sg, ag, ph, rd, tr, tm, tt, +ps, gs, sd, np, cfg, meta}:
      U.if_lazy(T.ServerState & String, is_vip_or_tv(ps, pid, tok, True{}),
        _ => apply_select_game(rooms, bank, rng, cpacks, msaves, code, ver, lang, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta, payload),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("403 Forbidden", err_json("unauthorized", U.lang_text(lang, "Only the VIP or TV can select a game.", "Solo el VIP o la TV pueden elegir juego.")))))

def apply_lobby_remote(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +code: String, +ver: U32, lang: T.Lang, +sg: T.GameId, ag: T.GameId, ph: String, rd: U32, tr: U32, tm: U32, tt: U32, ps: List<&2, T.Player>, gs: T.GameState, sd: U32, np: U32, cfg: T.RoomConfig, +meta: T.RoomMeta, +payload: J.JVal) -> T.ServerState & String:
  +nver = U32.add(ver, 1)
  nview = MS.vote_hub_view_for_open(meta_game_vote_open(meta))
  ndrawer = U.if_lazy(String, J.has(payload, "drawer"),
    _ => MS.normalize_drawer_mode(J.get_str(payload, "drawer", "auto")),
    _ => meta_tv_drawer_mode(meta))
  +has_prev = J.has(payload, "preview_game")
  +raw_prev = String.trim(J.get_str(payload, "preview_game", ""))
  +pg_id = T.game_id_from_str(raw_prev)
  nprev = U.if_lazy(String, has_prev,
    _ => U.if_lazy(String, String.is_empty(raw_prev),
      _ => "",
      _ => U.pick_str(not_lobby(pg_id), T.game_id_to_str(pg_id), "")),
    _ => meta_tv_preview_game(meta))
  +has_focus = J.has(payload, "focus_game")
  +fg_id = T.game_id_from_str(J.get_str(payload, "focus_game", ""))
  nsg = U.if_lazy(T.GameId, Bool.and(has_focus, not_lobby(fg_id)),
    _ => fg_id,
    _ => sg)
  +nmeta = {T.RMeta{meta_played_mask(meta), meta_tutorial_active(meta), meta_tutorial_ms(meta), meta_paused(meta), meta_pause_votes(meta), nview, nprev, ndrawer, meta_game_vote_open(meta), meta_game_votes(meta), meta_emote_seq(meta), meta_emotes(meta)} : T.RoomMeta}
  nr = {T.RoomRec{code, nver, lang, nsg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, nmeta} : T.Room}
  (T.SState{replace_room(rooms, code, nr), bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), ok_ver_json(nver)))

def action_lobby_remote(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, pid: String, tok: String, payload: J.JVal) -> T.ServerState & String:
  match r:
    case T.RoomRec{code, ver, +lang, sg, ag, ph, rd, tr, tm, tt, +ps, gs, sd, np, cfg, meta}:
      U.if_lazy(T.ServerState & String, is_vip_or_tv(ps, pid, tok, True{}),
        _ => apply_lobby_remote(rooms, bank, rng, cpacks, msaves, code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta, payload),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("403 Forbidden", err_json("unauthorized", U.lang_text(lang, "Only the VIP or TV can control the lobby screen.", "Solo el VIP o la TV pueden controlar la pantalla de sala.")))))

def apply_toggle_game_vote(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +code: String, +ver: U32, lang: T.Lang, sg: T.GameId, ag: T.GameId, ph: String, rd: U32, tr: U32, tm: U32, tt: U32, ps: List<&2, T.Player>, gs: T.GameState, sd: U32, np: U32, cfg: T.RoomConfig, +meta: T.RoomMeta, +payload: J.JVal) -> T.ServerState & String:
  +nver = U32.add(ver, 1)
  +cur_open = meta_game_vote_open(meta)
  +next_open = U.if_lazy(Bool, J.has(payload, "open"),
    _ => J.get_bool(payload, "open", cur_open),
    _ => U.bool_not(cur_open))
  +next_votes = U.pick_a(List<&2, T.VoteRec>, next_open, meta_game_votes(meta), Nil{})
  +next_view = MS.vote_hub_view_for_open(next_open)
  +nmeta = {T.RMeta{meta_played_mask(meta), meta_tutorial_active(meta), meta_tutorial_ms(meta), meta_paused(meta), meta_pause_votes(meta), next_view, "", meta_tv_drawer_mode(meta), next_open, next_votes, meta_emote_seq(meta), meta_emotes(meta)} : T.RoomMeta}
  nr = {T.RoomRec{code, nver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, nmeta} : T.Room}
  (T.SState{replace_room(rooms, code, nr), bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), ok_ver_json(nver)))

def action_toggle_game_vote(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, pid: String, tok: String, payload: J.JVal) -> T.ServerState & String:
  match r:
    case T.RoomRec{code, ver, +lang, sg, ag, ph, rd, tr, tm, tt, +ps, gs, sd, np, cfg, meta}:
      U.if_lazy(T.ServerState & String, is_vip_or_tv(ps, pid, tok, True{}),
        _ => apply_toggle_game_vote(rooms, bank, rng, cpacks, msaves, code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta, payload),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("403 Forbidden", err_json("unauthorized", U.lang_text(lang, "Only the VIP or TV can toggle game voting.", "Solo el VIP o la TV pueden abrir o cerrar la votación.")))))

def apply_vote_game(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +code: String, +ver: U32, lang: T.Lang, +sg: T.GameId, ag: T.GameId, ph: String, rd: U32, tr: U32, tm: U32, tt: U32, ps: List<&2, T.Player>, gs: T.GameState, sd: U32, np: U32, cfg: T.RoomConfig, +meta: T.RoomMeta, pid: String, +gid: String) -> T.ServerState & String:
  +nver = U32.add(ver, 1)
  +nvotes = upsert_game_vote(meta_game_votes(meta), pid, gid)
  +lead_str = leading_game(nvotes, T.game_id_to_str(sg))
  +lead_gid = T.game_id_from_str(lead_str)
  +nsg = U.if_lazy(T.GameId, not_lobby(lead_gid), _ => lead_gid, _ => sg)
  +nmeta = {T.RMeta{meta_played_mask(meta), meta_tutorial_active(meta), meta_tutorial_ms(meta), meta_paused(meta), meta_pause_votes(meta), meta_tv_hub_view(meta), meta_tv_preview_game(meta), meta_tv_drawer_mode(meta), True{}, nvotes, meta_emote_seq(meta), meta_emotes(meta)} : T.RoomMeta}
  nr = {T.RoomRec{code, nver, lang, nsg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, nmeta} : T.Room}
  (T.SState{replace_room(rooms, code, nr), bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), ok_ver_json(nver)))

def action_vote_game(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, +pid: String, tok: String, payload: J.JVal) -> T.ServerState & String:
  match r:
    case T.RoomRec{code, ver, +lang, sg, ag, +ph, rd, tr, tm, tt, +ps, gs, sd, np, cfg, +meta}:
      +ng = T.game_id_from_str(J.get_str(payload, "game", ""))
      +ok_vote = Bool.and(String.eq(ph, "lobby"), meta_game_vote_open(meta))
      U.if_lazy(T.ServerState & String, U.player_token_ok(ps, pid, tok),
        _ => U.if_lazy(T.ServerState & String, ok_vote,
          _ => U.if_lazy(T.ServerState & String, not_lobby(ng),
            _ => apply_vote_game(rooms, bank, rng, cpacks, msaves, code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta, pid, T.game_id_to_str(ng)),
            _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("400 Bad Request", err_json("invalid_game", U.lang_text(lang, "Unknown game.", "Juego desconocido."))))),
          _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("400 Bad Request", err_json("voting_closed", U.lang_text(lang, "Game voting is not open right now.", "La votación de juego no está abierta."))))),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("403 Forbidden", err_json("unauthorized", U.lang_text(lang, "Invalid player token.", "Token de jugador inválido.")))))

def finish_resume_maraton(rooms: List<&2, T.Room>, bank: T.PromptBank, nseed: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +code: String, ver: U32, lang: T.Lang, np: U32, cfg: T.RoomConfig, +old_meta: T.RoomMeta, restored: T.GameInit & List<&2, T.Player>) -> T.ServerState & String:
  (gi, nps) = restored
  match gi:
    case T.GInit{ngs, nph, nrd, ntr, ntm, ntt, nsd}:
      +nver = U32.add(ver, 1)
      +new_mask = U32.or(meta_played_mask(old_meta), game_bit(T.G_Maraton{}))
      +nmeta = {T.RMeta{new_mask, False{}, 0, False{}, Nil{}, meta_tv_hub_view(old_meta), "", meta_tv_drawer_mode(old_meta), False{}, Nil{}, meta_emote_seq(old_meta), Nil{}} : T.RoomMeta}
      nr = {T.RoomRec{code, nver, lang, T.G_Maraton{}, T.G_Maraton{}, nph, nrd, ntr, ntm, ntt, nps, ngs, nsd, np, cfg, nmeta} : T.Room}
      (T.SState{replace_room(rooms, code, nr), bank, nseed, cpacks, msaves}, H.resp_json(H.status_ok(), ok_ver_json(nver)))

def resume_maraton_found(+rooms: List<&2, T.Room>, +bank: T.PromptBank, rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, code: String, ver: U32, +lang: T.Lang, ps: List<&2, T.Player>, sd: U32, np: U32, +cfg: T.RoomConfig, meta: T.RoomMeta, ms: Maybe<&2, T.MaratonSave>, entropy: U32) -> T.ServerState & String:
  match ms:
    case None{}:
      (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("404 Not Found", err_json("save_not_found", U.lang_text(lang, "No saved Maratón game found.", "No se encontró partida guardada de Maratón."))))
    case Some{sv}:
      +nseed = U.lcg_next(U32.xor(U32.xor(sd, rng), entropy))
      mb = CP.resolve_maraton_bank(maraton_bank(bank), cpacks, cfg)
      finish_resume_maraton(rooms, bank, nseed, cpacks, msaves, code, ver, lang, np, cfg, meta, GMaraton.restore_from_save(mb, ps, sv, nseed))

def action_resume_maraton(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, pid: String, tok: String, +payload: J.JVal, entropy: U32) -> T.ServerState & String:
  match r:
    case T.RoomRec{code, ver, +lang, _, _, _, _, _, _, _, +ps, _, sd, np, cfg, meta}:
      +sid = String.trim(J.get_str(payload, "save_id", ""))
      U.if_lazy(T.ServerState & String, is_vip_or_tv(ps, pid, tok, True{}),
        _ => U.if_lazy(T.ServerState & String, U32.is_ge(U.players_count(ps), 1),
          _ => resume_maraton_found(rooms, bank, rng, cpacks, msaves, code, ver, lang, ps, sd, np, cfg, meta, MS.find_save(msaves, sid), entropy),
          _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("400 Bad Request", err_json("need_players", U.lang_text(lang, "At least 1 player must join to resume Maratón.", "Al menos 1 jugador debe unirse para reanudar Maratón."))))),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("403 Forbidden", err_json("unauthorized", U.lang_text(lang, "Only the VIP or TV can resume Maratón.", "Solo el VIP o la TV pueden reanudar Maratón.")))))

def apply_clear_maraton_save(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +code: String, +ver: U32, lang: T.Lang, sg: T.GameId, ag: T.GameId, ph: String, rd: U32, tr: U32, tm: U32, tt: U32, ps: List<&2, T.Player>, gs: T.GameState, sd: U32, np: U32, cfg: T.RoomConfig, meta: T.RoomMeta, +save_id: String) -> T.ServerState & String:
  +next_saves = MS.delete_save(msaves, save_id)
  +nver = U32.add(ver, 1)
  nr = {T.RoomRec{code, nver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta} : T.Room}
  (T.SState{replace_room(rooms, code, nr), bank, rng, cpacks, next_saves}, H.resp_json(H.status_ok(), ok_ver_json(nver)))

def action_clear_maraton_save(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, pid: String, tok: String, +payload: J.JVal) -> T.ServerState & String:
  match r:
    case T.RoomRec{code, ver, +lang, sg, ag, ph, rd, tr, tm, tt, +ps, gs, sd, np, cfg, meta}:
      +sid = String.trim(J.get_str(payload, "save_id", ""))
      U.if_lazy(T.ServerState & String, is_vip_or_tv(ps, pid, tok, True{}),
        _ => apply_clear_maraton_save(rooms, bank, rng, cpacks, msaves, code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta, sid),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("403 Forbidden", err_json("unauthorized", U.lang_text(lang, "Only the VIP or TV can delete Maratón saves.", "Solo el VIP o la TV pueden borrar partidas de Maratón.")))))

def apply_set_lang(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +code: String, +ver: U32, sg: T.GameId, ag: T.GameId, ph: String, rd: U32, tr: U32, tm: U32, tt: U32, ps: List<&2, T.Player>, gs: T.GameState, sd: U32, np: U32, cfg: T.RoomConfig, meta: T.RoomMeta, payload: J.JVal) -> T.ServerState & String:
  nlang = T.lang_from_str(J.get_str(payload, "lang", "en"))
  +nver = U32.add(ver, 1)
  nr = {T.RoomRec{code, nver, nlang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta} : T.Room}
  (T.SState{replace_room(rooms, code, nr), bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), ok_ver_json(nver)))

def action_set_lang(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, pid: String, tok: String, payload: J.JVal) -> T.ServerState & String:
  match r:
    case T.RoomRec{code, ver, +lang, sg, ag, ph, rd, tr, tm, tt, +ps, gs, sd, np, cfg, meta}:
      U.if_lazy(T.ServerState & String, is_vip_or_tv(ps, pid, tok, True{}),
        _ => apply_set_lang(rooms, bank, rng, cpacks, msaves, code, ver, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta, payload),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("403 Forbidden", err_json("unauthorized", U.lang_text(lang, "Only the VIP or TV can change language.", "Solo el VIP o la TV pueden cambiar idioma.")))))

def merge_room_config(cfg: T.RoomConfig, +payload: J.JVal) -> T.RoomConfig:
  match cfg:
    case T.RConfig{+cpid, +tm, +qf, +mb, +mg, +gs, +tc, +st}:
      ncpid = U.if_lazy(String, J.has(payload, "custom_pack_id"),
        _ => String.trim(J.get_str(payload, "custom_pack_id", "")),
        _ => cpid)
      ntm = U.if_lazy(String, J.has(payload, "timer_mode"),
        _ => CP.normalize_timer_mode(J.get_str(payload, "timer_mode", tm)),
        _ => tm)
      nqf = U.if_lazy(String, J.has(payload, "quip_finale_mode"),
        _ => CP.normalize_finale_mode(J.get_str(payload, "quip_finale_mode", qf)),
        _ => qf)
      nmb = U.if_lazy(Bool, J.has(payload, "mix_builtin"),
        _ => J.get_bool(payload, "mix_builtin", mb),
        _ => mb)
      nmg = U.if_lazy(U32, J.has(payload, "maraton_goal"),
        _ => CP.normalize_maraton_goal(J.get_u32(payload, "maraton_goal", mg)),
        _ => mg)
      ngs = U.if_lazy(String, J.has(payload, "group_scaling"),
        _ => SC.normalize_scaling_mode(J.get_str(payload, "group_scaling", gs), gs),
        _ => gs)
      +raw_tc = U.if_lazy(U32, J.has(payload, "team_count"),
        _ => J.get_u32(payload, "team_count", 0),
        _ => 0)
      ntc = U.if_lazy(U32, U32.is_gt(raw_tc, 0),
        _ => SC.clamp_team_count(raw_tc),
        _ => tc)
      nst = U.if_lazy(Bool, J.has(payload, "skip_tutorials"),
        _ => J.get_bool(payload, "skip_tutorials", st),
        _ => st)
      T.RConfig{ncpid, ntm, nqf, nmb, nmg, ngs, ntc, nst}

def apply_set_room_config(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +code: String, +ver: U32, lang: T.Lang, sg: T.GameId, ag: T.GameId, ph: String, rd: U32, tr: U32, tm: U32, tt: U32, ps: List<&2, T.Player>, gs: T.GameState, sd: U32, np: U32, cfg: T.RoomConfig, meta: T.RoomMeta, payload: J.JVal) -> T.ServerState & String:
  ncfg = merge_room_config(cfg, payload)
  +nver = U32.add(ver, 1)
  nr = {T.RoomRec{code, nver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, ncfg, meta} : T.Room}
  (T.SState{replace_room(rooms, code, nr), bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), ok_ver_json(nver)))

def action_set_room_config(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, pid: String, tok: String, payload: J.JVal) -> T.ServerState & String:
  match r:
    case T.RoomRec{code, ver, +lang, sg, ag, ph, rd, tr, tm, tt, +ps, gs, sd, np, cfg, meta}:
      U.if_lazy(T.ServerState & String, is_vip_or_tv(ps, pid, tok, True{}),
        _ => apply_set_room_config(rooms, bank, rng, cpacks, msaves, code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta, payload),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("403 Forbidden", err_json("unauthorized", U.lang_text(lang, "Only the VIP or TV can update room settings.", "Solo el VIP o la TV pueden cambiar la configuración.")))))

def run_start_game(rooms: List<&2, T.Room>, +bank: T.PromptBank, rng: U32, +cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, code: String, ver: U32, lang: T.Lang, sg: T.GameId, ps: List<&2, T.Player>, sd: U32, np: U32, cfg: T.RoomConfig, meta: T.RoomMeta, +payload: J.JVal, entropy: U32) -> T.ServerState & String:
  +target = pick_start_game(sg, payload)
  +ncfg = merge_room_config(cfg, payload)
  +reset_ps = U.reset_scores(ps)
  +nseed = U.lcg_next(U32.xor(U32.xor(sd, rng), entropy))
  gi = dispatch_init(target, reset_ps, bank, cpacks, ncfg, nseed)
  finish_start_game(rooms, bank, nseed, cpacks, msaves, code, ver, lang, target, reset_ps, np, ncfg, meta, gi)

def action_start_game(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, pid: String, tok: String, +payload: J.JVal, entropy: U32) -> T.ServerState & String:
  match r:
    case T.RoomRec{code, ver, +lang, +sg, _, _, _, _, _, _, +ps, _, sd, np, cfg, meta}:
      +min_p = min_players_for(pick_start_game(sg, payload))
      U.if_lazy(T.ServerState & String, is_vip_or_tv(ps, pid, tok, False{}),
        _ => U.if_lazy(T.ServerState & String, U32.is_ge(U.players_count(ps), min_p),
          _ => run_start_game(rooms, bank, rng, cpacks, msaves, code, ver, lang, sg, ps, sd, np, cfg, meta, payload, entropy),
          _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("400 Bad Request", err_json("need_players", U.lang_text(lang, "At least 2 players are required.", "Se necesitan al menos 2 jugadores."))))),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("403 Forbidden", err_json("unauthorized", U.lang_text(lang, "Only the VIP can start the game.", "Solo el VIP puede iniciar el juego.")))))

def apply_back_lobby(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +code: String, +ver: U32, lang: T.Lang, sg: T.GameId, ps: List<&2, T.Player>, sd: U32, np: U32, cfg: T.RoomConfig, +meta: T.RoomMeta) -> T.ServerState & String:
  +nver = U32.add(ver, 1)
  +nmeta = {T.RMeta{meta_played_mask(meta), False{}, 0, False{}, Nil{}, "shelf", "", meta_tv_drawer_mode(meta), False{}, Nil{}, meta_emote_seq(meta), Nil{}} : T.RoomMeta}
  nr = {T.RoomRec{code, nver, lang, sg, T.G_Lobby{}, "lobby", 0, 0, 0, 0, ps, T.GS_Lobby{}, sd, np, cfg, nmeta} : T.Room}
  (T.SState{replace_room(rooms, code, nr), bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), ok_ver_json(nver)))

def action_back_lobby(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, pid: String, tok: String) -> T.ServerState & String:
  match r:
    case T.RoomRec{code, ver, +lang, sg, _, _, _, _, _, _, +ps, _, sd, np, cfg, meta}:
      U.if_lazy(T.ServerState & String, is_vip_or_tv(ps, pid, tok, False{}),
        _ => apply_back_lobby(rooms, bank, rng, cpacks, msaves, code, ver, lang, sg, ps, sd, np, cfg, meta),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("403 Forbidden", err_json("unauthorized", U.lang_text(lang, "Only the VIP can return to lobby.", "Solo el VIP puede volver a la sala.")))))

def run_game_action(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +code: String, +ver: U32, +lang: T.Lang, +sg: T.GameId, +ag: T.GameId, +ph: String, +rd: U32, +tr: U32, +tm: U32, +tt: U32, +ps: List<&2, T.Player>, +gs: T.GameState, +sd: U32, +np: U32, +cfg: T.RoomConfig, +meta: T.RoomMeta, pid: String, kind: String, payload: J.JVal) -> T.ServerState & String:
  step = dispatch_on_action(ag, gs, ps, ph, rd, tr, tm, tt, sd, lang, pid, kind, payload)
  apply_game_step(rooms, bank, rng, cpacks, msaves, T.RoomRec{code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta}, step)

def apply_clear_tutorial(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +code: String, +ver: U32, lang: T.Lang, sg: T.GameId, ag: T.GameId, ph: String, rd: U32, tr: U32, tm: U32, tt: U32, ps: List<&2, T.Player>, gs: T.GameState, sd: U32, np: U32, cfg: T.RoomConfig, +meta: T.RoomMeta) -> T.ServerState & String:
  +nver = U32.add(ver, 1)
  +nmeta = {T.RMeta{meta_played_mask(meta), False{}, 0, meta_paused(meta), meta_pause_votes(meta), meta_tv_hub_view(meta), meta_tv_preview_game(meta), meta_tv_drawer_mode(meta), meta_game_vote_open(meta), meta_game_votes(meta), meta_emote_seq(meta), meta_emotes(meta)} : T.RoomMeta}
  nr = {T.RoomRec{code, nver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, nmeta} : T.Room}
  (T.SState{replace_room(rooms, code, nr), bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), ok_ver_json(nver)))

def action_skip_tutorial(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, +pid: String, tok: String) -> T.ServerState & String:
  match r:
    case T.RoomRec{code, +ver, +lang, sg, ag, ph, rd, tr, tm, tt, +ps, gs, sd, np, cfg, +meta}:
      +auth_ok = Bool.or(String.eq(pid, "tv"), U.player_token_ok(ps, pid, tok))
      U.if_lazy(T.ServerState & String, auth_ok,
        _ => U.if_lazy(T.ServerState & String, meta_tutorial_active(meta),
          _ => apply_clear_tutorial(rooms, bank, rng, cpacks, msaves, code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta),
          _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), ok_ver_json(ver)))),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("403 Forbidden", err_json("unauthorized", U.lang_text(lang, "Invalid player token.", "Token de jugador inválido.")))))

def apply_toggle_pause_immediate(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +code: String, +ver: U32, lang: T.Lang, sg: T.GameId, ag: T.GameId, ph: String, rd: U32, tr: U32, tm: U32, tt: U32, ps: List<&2, T.Player>, gs: T.GameState, sd: U32, np: U32, cfg: T.RoomConfig, +meta: T.RoomMeta) -> T.ServerState & String:
  +nver = U32.add(ver, 1)
  +nmeta = {T.RMeta{meta_played_mask(meta), meta_tutorial_active(meta), meta_tutorial_ms(meta), U.bool_not(meta_paused(meta)), Nil{}, meta_tv_hub_view(meta), meta_tv_preview_game(meta), meta_tv_drawer_mode(meta), meta_game_vote_open(meta), meta_game_votes(meta), meta_emote_seq(meta), meta_emotes(meta)} : T.RoomMeta}
  nr = {T.RoomRec{code, nver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, nmeta} : T.Room}
  (T.SState{replace_room(rooms, code, nr), bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), ok_ver_json(nver)))

def apply_toggle_pause_vote(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +code: String, +ver: U32, lang: T.Lang, sg: T.GameId, ag: T.GameId, ph: String, rd: U32, tr: U32, tm: U32, tt: U32, +ps: List<&2, T.Player>, gs: T.GameState, sd: U32, np: U32, cfg: T.RoomConfig, +meta: T.RoomMeta, +pid: String) -> T.ServerState & String:
  +nver = U32.add(ver, 1)
  +votes_next = toggle_str_vote(meta_pause_votes(meta), pid)
  +need = pause_majority_needed(U.players_count(ps))
  +reached = U32.is_ge(U.list_len_u32(String, votes_next), need)
  +cur_pz = meta_paused(meta)
  +next_pz = U.pick_a(Bool, reached, U.bool_not(cur_pz), cur_pz)
  +next_vs = U.pick_a(List<&2, String>, reached, Nil{}, votes_next)
  +nmeta = {T.RMeta{meta_played_mask(meta), meta_tutorial_active(meta), meta_tutorial_ms(meta), next_pz, next_vs, meta_tv_hub_view(meta), meta_tv_preview_game(meta), meta_tv_drawer_mode(meta), meta_game_vote_open(meta), meta_game_votes(meta), meta_emote_seq(meta), meta_emotes(meta)} : T.RoomMeta}
  nr = {T.RoomRec{code, nver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, nmeta} : T.Room}
  (T.SState{replace_room(rooms, code, nr), bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), ok_ver_json(nver)))

def action_toggle_pause(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, +pid: String, +tok: String) -> T.ServerState & String:
  match r:
    case T.RoomRec{+code, +ver, +lang, +sg, +ag, +ph, +rd, +tr, +tm, +tt, +ps, +gs, +sd, +np, +cfg, +meta}:
      +in_active = Bool.and(not_lobby(ag), U.bool_not(String.eq(ph, "gameover")))
      +is_priv = is_vip_or_tv(ps, pid, tok, True{})
      +is_auth = U.player_token_ok(ps, pid, tok)
      U.if_lazy(T.ServerState & String, in_active,
        _ => U.if_lazy(T.ServerState & String, is_priv,
          _ => apply_toggle_pause_immediate(rooms, bank, rng, cpacks, msaves, code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta),
          _ => U.if_lazy(T.ServerState & String, is_auth,
            _ => apply_toggle_pause_vote(rooms, bank, rng, cpacks, msaves, code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta, pid),
            _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("403 Forbidden", err_json("unauthorized", U.lang_text(lang, "Invalid player token.", "Token de jugador inválido.")))))),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("400 Bad Request", err_json("not_in_game", U.lang_text(lang, "No active game.", "No hay juego activo.")))))

def action_skip_timer(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, +pid: String, tok: String, payload: J.JVal) -> T.ServerState & String:
  match r:
    case T.RoomRec{+code, +ver, +lang, +sg, +ag, +ph, +rd, +tr, +tm, +tt, +ps, +gs, +sd, +np, +cfg, +meta}:
      U.if_lazy(T.ServerState & String, is_vip_or_tv(ps, pid, tok, True{}),
        _ => U.if_lazy(T.ServerState & String, not_lobby(ag),
          _ => U.if_lazy(T.ServerState & String, meta_tutorial_active(meta),
            _ => apply_clear_tutorial(rooms, bank, rng, cpacks, msaves, code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta),
            _ => run_game_action(rooms, bank, rng, cpacks, msaves, code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta, pid, "skip_timer", payload)),
          _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("400 Bad Request", err_json("not_in_game", U.lang_text(lang, "No active game.", "No hay juego activo."))))),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("403 Forbidden", err_json("unauthorized", U.lang_text(lang, "Only the VIP or TV can skip the timer.", "Solo el VIP o la TV pueden saltar el reloj.")))))

def action_game(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, +pid: String, tok: String, kind: String, payload: J.JVal) -> T.ServerState & String:
  match r:
    case T.RoomRec{code, ver, +lang, sg, +ag, ph, rd, tr, tm, tt, +ps, gs, sd, np, cfg, meta}:
      U.if_lazy(T.ServerState & String, not_lobby(ag),
        _ => U.if_lazy(T.ServerState & String, U.player_token_ok(ps, pid, tok),
          _ => run_game_action(rooms, bank, rng, cpacks, msaves, code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta, pid, kind, payload),
          _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("403 Forbidden", err_json("unauthorized", U.lang_text(lang, "Invalid player token.", "Token de jugador inválido."))))),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("400 Bad Request", err_json("not_in_game", U.lang_text(lang, "No active game.", "No hay juego activo.")))))

def remove_player_if(p: T.Player, rest: List<&2, T.Player>, eq: Bool) -> List<&2, T.Player>:
  match eq:
    case True{}: rest
    case False{}: Con{p, rest}

def remove_player_by_id(players: List<&2, T.Player>, +pid: String) -> List<&2, T.Player>:
  match players:
    case Nil{}:
      Nil{}
    case Con{T.PlayerRec{+id, nm, pt, av, col, sc, vip}, t}:
      remove_player_if(T.PlayerRec{id, nm, pt, av, col, sc, vip}, remove_player_by_id(t, pid), String.eq(id, pid))

def has_any_vip(players: List<&2, T.Player>) -> Bool:
  match players:
    case Nil{}:
      False{}
    case Con{T.PlayerRec{_, _, _, _, _, _, vip}, t}:
      U.bool_or_lazy(vip, _ => has_any_vip(t))

def promote_first_vip(players: List<&2, T.Player>) -> List<&2, T.Player>:
  match players:
    case Nil{}:
      Nil{}
    case Con{T.PlayerRec{id, nm, pt, av, col, sc, _}, t}:
      Con{T.PlayerRec{id, nm, pt, av, col, sc, True{}}, t}

def ensure_vip(+players: List<&2, T.Player>) -> List<&2, T.Player>:
  U.if_lazy(List<&2, T.Player>, has_any_vip(players),
    _ => players,
    _ => promote_first_vip(players))

def leave_player_from_lobby(players: List<&2, T.Player>, pid: String) -> List<&2, T.Player>:
  ensure_vip(remove_player_by_id(players, pid))

def apply_leave_lobby(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +code: String, +ver: U32, lang: T.Lang, sg: T.GameId, ag: T.GameId, ph: String, rd: U32, tr: U32, tm: U32, tt: U32, ps: List<&2, T.Player>, gs: T.GameState, sd: U32, np: U32, cfg: T.RoomConfig, meta: T.RoomMeta, pid: String) -> T.ServerState & String:
  +nver = U32.add(ver, 1)
  nps = leave_player_from_lobby(ps, pid)
  nr = {T.RoomRec{code, nver, lang, sg, ag, ph, rd, tr, tm, tt, nps, gs, sd, np, cfg, meta} : T.Room}
  (T.SState{replace_room(rooms, code, nr), bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), ok_ver_json(nver)))

def action_leave_room(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, +pid: String, tok: String) -> T.ServerState & String:
  match r:
    case T.RoomRec{code, +ver, +lang, sg, +ag, ph, rd, tr, tm, tt, +ps, gs, sd, np, cfg, meta}:
      U.if_lazy(T.ServerState & String, U.player_token_ok(ps, pid, tok),
        _ => U.if_lazy(T.ServerState & String, not_lobby(ag),
          _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), ok_ver_json(ver))),
          _ => apply_leave_lobby(rooms, bank, rng, cpacks, msaves, code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta, pid)),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("403 Forbidden", err_json("unauthorized", U.lang_text(lang, "Invalid player token.", "Token de jugador inválido.")))))

def apply_set_avatar(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +code: String, +ver: U32, lang: T.Lang, sg: T.GameId, ag: T.GameId, ph: String, rd: U32, tr: U32, tm: U32, tt: U32, ps: List<&2, T.Player>, gs: T.GameState, sd: U32, np: U32, cfg: T.RoomConfig, meta: T.RoomMeta, pid: String, +payload: J.JVal) -> T.ServerState & String:
  +has_av = J.has(payload, "avatar")
  +has_col = J.has(payload, "color")
  +av_idx = J.get_u32(payload, "avatar", 0)
  +col_idx = J.get_u32(payload, "color", 0)
  +nver = U32.add(ver, 1)
  nps = update_player_avatar(ps, pid, av_idx, col_idx, has_av, has_col)
  nr = {T.RoomRec{code, nver, lang, sg, ag, ph, rd, tr, tm, tt, nps, gs, sd, np, cfg, meta} : T.Room}
  (T.SState{replace_room(rooms, code, nr), bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), ok_ver_json(nver)))

def action_set_avatar(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, +pid: String, tok: String, payload: J.JVal) -> T.ServerState & String:
  match r:
    case T.RoomRec{code, ver, +lang, sg, ag, +ph, rd, tr, tm, tt, +ps, gs, sd, np, cfg, meta}:
      U.if_lazy(T.ServerState & String, U.player_token_ok(ps, pid, tok),
        _ => U.if_lazy(T.ServerState & String, String.eq(ph, "lobby"),
          _ => apply_set_avatar(rooms, bank, rng, cpacks, msaves, code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta, pid, payload),
          _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("400 Bad Request", err_json("NOT_IN_LOBBY", U.lang_text(lang, "Avatar can only be changed in the lobby.", "Solo puedes cambiar tu estilo en la sala."))))),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("403 Forbidden", err_json("unauthorized", U.lang_text(lang, "Invalid player token.", "Token de jugador inválido.")))))

def apply_lobby_emote(rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +code: String, +ver: U32, lang: T.Lang, sg: T.GameId, ag: T.GameId, ph: String, rd: U32, tr: U32, tm: U32, tt: U32, ps: List<&2, T.Player>, gs: T.GameState, sd: U32, np: U32, cfg: T.RoomConfig, +meta: T.RoomMeta, pid: String, kind: String) -> T.ServerState & String:
  +nver = U32.add(ver, 1)
  +nseq = U32.add(meta_emote_seq(meta), 1)
  +nemotes = push_lobby_emote(meta_emotes(meta), pid, nseq, kind)
  +nmeta = {T.RMeta{meta_played_mask(meta), meta_tutorial_active(meta), meta_tutorial_ms(meta), meta_paused(meta), meta_pause_votes(meta), meta_tv_hub_view(meta), meta_tv_preview_game(meta), meta_tv_drawer_mode(meta), meta_game_vote_open(meta), meta_game_votes(meta), nseq, nemotes} : T.RoomMeta}
  nr = {T.RoomRec{code, nver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, nmeta} : T.Room}
  (T.SState{replace_room(rooms, code, nr), bank, rng, cpacks, msaves}, H.resp_json(H.status_ok(), ok_ver_json(nver)))

def action_lobby_emote(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, r: T.Room, +pid: String, tok: String, payload: J.JVal) -> T.ServerState & String:
  match r:
    case T.RoomRec{code, ver, +lang, sg, ag, +ph, rd, tr, tm, tt, +ps, gs, sd, np, cfg, meta}:
      +ek = normalize_emote_kind(J.get_str(payload, "kind", ""))
      U.if_lazy(T.ServerState & String, U.player_token_ok(ps, pid, tok),
        _ => U.if_lazy(T.ServerState & String, emote_allowed_phase(ph),
          _ => U.if_lazy(T.ServerState & String, U.bool_not(String.is_empty(ek)),
            _ => apply_lobby_emote(rooms, bank, rng, cpacks, msaves, code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta, pid, ek),
            _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("400 Bad Request", err_json("INVALID_EMOTE", U.lang_text(lang, "Unknown reaction.", "Reacción desconocida."))))),
          _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("400 Bad Request", err_json("EMOTE_PHASE_CLOSED", U.lang_text(lang, "Reactions open in the lobby and podium.", "Las reacciones se abren en la sala y el podio."))))),
        _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("403 Forbidden", err_json("unauthorized", U.lang_text(lang, "Invalid player token.", "Token de jugador inválido.")))))

def action_dispatch(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, mr: Maybe<&2, T.Room>, +pid: String, +tok: String, +kind: String, +payload: J.JVal, +entropy: U32) -> T.ServerState & String:
  match mr:
    case None{}:
      (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("404 Not Found", err_json("room_not_found", "Room not found.")))
    case Some{+r}:
      U.if_lazy(T.ServerState & String, String.eq(kind, "select_game"),
        _ => action_select_game(rooms, bank, rng, cpacks, msaves, r, pid, tok, payload),
        _ => U.if_lazy(T.ServerState & String, String.eq(kind, "lobby_remote"),
          _ => action_lobby_remote(rooms, bank, rng, cpacks, msaves, r, pid, tok, payload),
          _ => U.if_lazy(T.ServerState & String, String.eq(kind, "toggle_game_vote"),
            _ => action_toggle_game_vote(rooms, bank, rng, cpacks, msaves, r, pid, tok, payload),
            _ => U.if_lazy(T.ServerState & String, String.eq(kind, "vote_game"),
              _ => action_vote_game(rooms, bank, rng, cpacks, msaves, r, pid, tok, payload),
              _ => U.if_lazy(T.ServerState & String, String.eq(kind, "set_avatar"),
                _ => action_set_avatar(rooms, bank, rng, cpacks, msaves, r, pid, tok, payload),
                _ => U.if_lazy(T.ServerState & String, String.eq(kind, "lobby_emote"),
                  _ => action_lobby_emote(rooms, bank, rng, cpacks, msaves, r, pid, tok, payload),
                  _ => U.if_lazy(T.ServerState & String, String.eq(kind, "resume_maraton"),
                    _ => action_resume_maraton(rooms, bank, rng, cpacks, msaves, r, pid, tok, payload, entropy),
                    _ => U.if_lazy(T.ServerState & String, String.eq(kind, "clear_maraton_save"),
                      _ => action_clear_maraton_save(rooms, bank, rng, cpacks, msaves, r, pid, tok, payload),
                      _ => U.if_lazy(T.ServerState & String, String.eq(kind, "set_lang"),
                        _ => action_set_lang(rooms, bank, rng, cpacks, msaves, r, pid, tok, payload),
                        _ => U.if_lazy(T.ServerState & String, String.eq(kind, "set_room_config"),
                          _ => action_set_room_config(rooms, bank, rng, cpacks, msaves, r, pid, tok, payload),
                          _ => U.if_lazy(T.ServerState & String, String.eq(kind, "start_game"),
                            _ => action_start_game(rooms, bank, rng, cpacks, msaves, r, pid, tok, payload, entropy),
                            _ => U.if_lazy(T.ServerState & String, String.eq(kind, "back_to_lobby"),
                              _ => action_back_lobby(rooms, bank, rng, cpacks, msaves, r, pid, tok),
                              _ => U.if_lazy(T.ServerState & String, String.eq(kind, "leave_room"),
                                _ => action_leave_room(rooms, bank, rng, cpacks, msaves, r, pid, tok),
                                _ => U.if_lazy(T.ServerState & String, String.eq(kind, "skip_tutorial"),
                                  _ => action_skip_tutorial(rooms, bank, rng, cpacks, msaves, r, pid, tok),
                                  _ => U.if_lazy(T.ServerState & String, String.eq(kind, "toggle_pause"),
                                    _ => action_toggle_pause(rooms, bank, rng, cpacks, msaves, r, pid, tok),
                                    _ => U.if_lazy(T.ServerState & String, String.eq(kind, "skip_timer"),
                                      _ => action_skip_timer(rooms, bank, rng, cpacks, msaves, r, pid, tok, payload),
                                      _ => action_game(rooms, bank, rng, cpacks, msaves, r, pid, tok, kind, payload)))))))))))))))))

def action_parsed_ok(+rooms: List<&2, T.Room>, bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, msaves: List<&2, T.MaratonSave>, +j: J.JVal, entropy: U32) -> T.ServerState & String:
  code = json_room_code(j)
  pid = String.trim(J.get_str(j, "player_id", ""))
  tok = String.trim(J.get_str(j, "token", ""))
  kind = String.trim(J.get_str(j, "kind", ""))
  payload = J.get_obj(j, "payload")
  action_dispatch(rooms, bank, rng, cpacks, msaves, find_room(rooms, code), pid, tok, kind, payload, entropy)

def action_parsed(+rooms: List<&2, T.Room>, +bank: T.PromptBank, +rng: U32, +cpacks: List<&2, T.CustomPack>, +msaves: List<&2, T.MaratonSave>, +j: J.JVal, entropy: U32) -> T.ServerState & String:
  U.if_lazy(T.ServerState & String, J.is_ok(j),
    _ => action_parsed_ok(rooms, bank, rng, cpacks, msaves, j, entropy),
    _ => (T.SState{rooms, bank, rng, cpacks, msaves}, H.resp_json("400 Bad Request", err_json("bad_json", "Invalid JSON body."))))

def api_action(state: T.ServerState, raw_body: String, entropy: U32) -> T.ServerState & String:
  match state:
    case T.SState{rooms, bank, rng, cpacks, msaves}:
      action_parsed(rooms, bank, rng, cpacks, msaves, J.parse(raw_body), entropy)

# --- Top-level API request router ---
def route_api(+state: T.ServerState, +method: String, +path: String, +qs: List<&2, T.KV>, +body: String, +entropy: U32) -> T.ServerState & String:
  is_opt = String.eq(method, "OPTIONS")
  is_create = Bool.and(String.eq(method, "POST"), String.eq(path, "/api/room/create"))
  is_join = Bool.and(String.eq(method, "POST"), String.eq(path, "/api/room/join"))
  is_state = Bool.and(String.eq(method, "GET"), String.eq(path, "/api/state"))
  is_act = Bool.and(String.eq(method, "POST"), String.eq(path, "/api/action"))
  is_clist = Bool.and(String.eq(method, "GET"), String.eq(path, "/api/custom/list"))
  is_cget = Bool.and(String.eq(method, "GET"), String.eq(path, "/api/custom/get"))
  is_msaves = Bool.and(String.eq(method, "GET"), String.eq(path, "/api/maraton/saves"))
  U.if_lazy(T.ServerState & String, is_opt,
    _ => (state, H.resp_options()),
    _ => U.if_lazy(T.ServerState & String, is_create,
      _ => api_create_room(state, body, entropy),
      _ => U.if_lazy(T.ServerState & String, is_join,
        _ => api_join_room(state, body, entropy),
        _ => U.if_lazy(T.ServerState & String, is_state,
          _ => api_get_state(state, qs),
          _ => U.if_lazy(T.ServerState & String, is_act,
            _ => api_action(state, body, entropy),
            _ => U.if_lazy(T.ServerState & String, is_clist,
              _ => api_custom_list(state),
              _ => U.if_lazy(T.ServerState & String, is_cget,
                _ => api_custom_get(state, qs),
                _ => U.if_lazy(T.ServerState & String, is_msaves,
                  _ => api_maraton_saves(state),
                  _ => (state, H.resp_json("404 Not Found", err_json("not_found", "Endpoint not found.")))))))))))

def handle_request(+state: T.ServerState, req: H.HttpReq, entropy: U32) -> T.ServerState & String:
  match req:
    case H.Req{method, path, qs, body, ok}:
      U.if_lazy(T.ServerState & String, ok,
        _ => route_api(state, method, path, qs, body, entropy),
        _ => (state, H.resp_json("400 Bad Request", err_json("bad_request", "Malformed HTTP request."))))

# --- Timer tick across all active rooms (scales timer on entering a new timed phase) ---
def apply_tick_step_ok(+code: String, +ver: U32, +lang: T.Lang, sg: T.GameId, +ag: T.GameId, old_ph: String, old_tt: U32, np: U32, +cfg: T.RoomConfig, meta: T.RoomMeta, +ngs: T.GameState, +nps: List<&2, T.Player>, +nph: String, nrd: U32, ntr: U32, +ntm: U32, +ntt: U32, nsd: U32, +chg: Bool, +msaves: List<&2, T.MaratonSave>) -> T.Room & List<&2, T.MaratonSave>:
  +do_scale = should_scale_phase(old_ph, nph, old_tt, ntt)
  +tmode = cfg_timer_mode(cfg)
  +ftm = U.if_lazy(U32, do_scale, _ => CP.scale_timer(ntm, tmode), _ => ntm)
  +ftt = U.if_lazy(U32, do_scale, _ => CP.scale_timer(ntt, tmode), _ => ntt)
  +next_saves = U.if_lazy(List<&2, T.MaratonSave>, chg,
    _ => sync_maraton_save(msaves, code, lang, ag, nph, nps, ngs),
    _ => msaves)
  (T.RoomRec{code, U.pick_u32(chg, U32.add(ver, 1), ver), lang, sg, ag, nph, nrd, ntr, ftm, ftt, nps, ngs, nsd, np, cfg, meta}, next_saves)

def apply_tick_step(+r: T.Room, step: T.GameStep, +msaves: List<&2, T.MaratonSave>) -> T.Room & List<&2, T.MaratonSave>:
  match r step:
    case T.RoomRec{code, ver, lang, sg, ag, ph, _, _, _, tt, _, _, _, np, cfg, meta} T.GStep{ok, _, _, _, ngs, nps, nph, nrd, ntr, ntm, ntt, nsd, chg}:
      U.if_lazy(T.Room & List<&2, T.MaratonSave>, ok,
        _ => apply_tick_step_ok(code, ver, lang, sg, ag, ph, tt, np, cfg, meta, ngs, nps, nph, nrd, ntr, ntm, ntt, nsd, chg, msaves),
        _ => (r, msaves))

def tick_room_active(+code: String, +ver: U32, +lang: T.Lang, +sg: T.GameId, +ag: T.GameId, +ph: String, +rd: U32, +tr: U32, +tm: U32, +tt: U32, +ps: List<&2, T.Player>, +gs: T.GameState, +sd: U32, +np: U32, +cfg: T.RoomConfig, +meta: T.RoomMeta, dt_ms: U32, msaves: List<&2, T.MaratonSave>) -> T.Room & List<&2, T.MaratonSave>:
  step = dispatch_on_tick(ag, gs, ps, ph, rd, tr, tm, tt, sd, lang, dt_ms)
  apply_tick_step(T.RoomRec{code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta}, step, msaves)

def tick_room_tutorial(code: String, +ver: U32, lang: T.Lang, sg: T.GameId, ag: T.GameId, ph: String, rd: U32, tr: U32, tm: U32, tt: U32, ps: List<&2, T.Player>, gs: T.GameState, sd: U32, np: U32, cfg: T.RoomConfig, +meta: T.RoomMeta, +dt_ms: U32) -> T.Room:
  +ntms = U.u32_sub_sat(meta_tutorial_ms(meta), dt_ms)
  +done = U32.is_zero(ntms)
  +nver = U.pick_u32(done, U32.add(ver, 1), ver)
  +nmeta = {T.RMeta{meta_played_mask(meta), U.bool_not(done), ntms, meta_paused(meta), meta_pause_votes(meta), meta_tv_hub_view(meta), meta_tv_preview_game(meta), meta_tv_drawer_mode(meta), meta_game_vote_open(meta), meta_game_votes(meta), meta_emote_seq(meta), meta_emotes(meta)} : T.RoomMeta}
  T.RoomRec{code, nver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, nmeta}

def tick_room(r: T.Room, +dt_ms: U32, +msaves: List<&2, T.MaratonSave>) -> T.Room & List<&2, T.MaratonSave>:
  match r:
    case T.RoomRec{+code, +ver, +lang, +sg, +ag, +ph, +rd, +tr, +tm, +tt, +ps, +gs, +sd, +np, +cfg, +meta}:
      +active = Bool.and(not_lobby(ag), U.bool_not(String.eq(ph, "gameover")))
      +pz = meta_paused(meta)
      +tut = meta_tutorial_active(meta)
      U.if_lazy(T.Room & List<&2, T.MaratonSave>, active,
        _ => U.if_lazy(T.Room & List<&2, T.MaratonSave>, pz,
          _ => (T.RoomRec{code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta}, msaves),
          _ => U.if_lazy(T.Room & List<&2, T.MaratonSave>, tut,
            _ => (tick_room_tutorial(code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta, dt_ms), msaves),
            _ => tick_room_active(code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta, dt_ms, msaves))),
        _ => (T.RoomRec{code, ver, lang, sg, ag, ph, rd, tr, tm, tt, ps, gs, sd, np, cfg, meta}, msaves))

def tick_rooms_prepend(nr: T.Room, rest_res: List<&2, T.Room> & List<&2, T.MaratonSave>) -> List<&2, T.Room> & List<&2, T.MaratonSave>:
  (nrest, fsaves) = rest_res
  (Con{nr, nrest}, fsaves)

def tick_rooms_cons(pair: T.Room & List<&2, T.MaratonSave>, k: List<&2, T.MaratonSave> -> List<&2, T.Room> & List<&2, T.MaratonSave>) -> List<&2, T.Room> & List<&2, T.MaratonSave>:
  (nr, nsaves) = pair
  tick_rooms_prepend(nr, k(nsaves))

def tick_rooms_go(rooms: List<&2, T.Room>, +dt_ms: U32, msaves: List<&2, T.MaratonSave>) -> List<&2, T.Room> & List<&2, T.MaratonSave>:
  match rooms:
    case Nil{}:
      (Nil{}, msaves)
    case Con{r, t}:
      tick_rooms_cons(tick_room(r, dt_ms, msaves), sv => tick_rooms_go(t, dt_ms, sv))

def tick_finish(bank: T.PromptBank, rng: U32, cpacks: List<&2, T.CustomPack>, res: List<&2, T.Room> & List<&2, T.MaratonSave>) -> T.ServerState:
  (nrooms, nsaves) = res
  T.SState{nrooms, bank, rng, cpacks, nsaves}

def tick(state: T.ServerState, dt_ms: U32) -> T.ServerState:
  match state:
    case T.SState{rooms, bank, rng, cpacks, msaves}:
      tick_finish(bank, rng, cpacks, tick_rooms_go(rooms, dt_ms, msaves))
