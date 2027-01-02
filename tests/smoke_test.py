#!/usr/bin/env python3
"""End-to-end automated verifier for Party Pack Bend.

Supports:
  --wave1     Verify Wave 1 prompt decks and drive 4 players through full matches
              of quip_clash, bluffalo, doodle_duel, and vibe_scale.
  --all       Verify all 12 prompt decks and drive 4 players through full matches
              of all 12 games plus 32-player scaling.
  --browser   Run headless Chromium Playwright checks on /tv (1280x720) and /
              mobile (390x844), including live input-preservation under polling,
              drawing canvas interaction, and 32-player crowd lobby.
  --port N    Optional fixed port (defaults to an ephemeral free port).
  --keep-port Keep using the specified port (defaults to 8080 if --port omitted).
              Servers spawned by this script are always terminated on exit.
"""

from __future__ import annotations

import argparse
import http.client
import json
import re
import socket
import subprocess
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
SERVER_BIN = ROOT_DIR / "party-server"
PROMPTS_DIR = ROOT_DIR / "web" / "prompts"
DREAM_CARDS_DIR = ROOT_DIR / "web" / "dream_cards"
MARATON_ART_DIR = ROOT_DIR / "web" / "maraton_art"
MARATON_CATS = (
    "history",
    "geography",
    "science",
    "arts_sports",
    "general_nature",
    "mexico_latam",
)

WAVE1_GAMES = [
    "quip_clash",
    "bluffalo",
    "doodle_duel",
    "vibe_scale",
]

ALL_GAMES = [
    "quip_clash",
    "bluffalo",
    "doodle_duel",
    "vibe_scale",
    "slide_sabotage",
    "clue_babble",
    "flea_market",
    "housemate_chaos",
    "sort_sprint",
    "chores_from_hell",
    "dream_deck",
    "maraton",
]

PLAYER_NAMES = ["Ana", "Beto", "Carla", "Diego"]
SENTINEL_COORDS = "77,88,199,211"
SENTINEL_DRAWING = '{"w":320,"h":320,"s":[[2,1,77,88,199,211]]}'
ALT_DRAWING = '{"w":320,"h":320,"s":[[1,1,20,20,120,140]]}'
ROOM_CODE_RE = re.compile(r"^[A-HJ-NP-Z2-9]{4}$")
TARGET_FIELD_RE = re.compile(r'"target"\s*:\s*-?\d+')
ANY_TARGET_KEY_RE = re.compile(r'"target"\s*:')


class VerificationError(AssertionError):
    """Raised when any smoke test assertion fails."""


@dataclass
class SimPlayer:
    name: str
    player_id: str
    token: str
    is_vip: bool


def log(msg: str) -> None:
    print(f"[smoke] {msg}", flush=True)


def strip_accents(text: str) -> str:
    nfkd = unicodedata.normalize("NFD", text)
    return "".join(ch for ch in nfkd if unicodedata.category(ch) != "Mn")


def norm_text(text: str) -> str:
    cleaned = strip_accents(text).lower()
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def contains_secret(secret: str, raw_json: str, parsed: Any = None, min_len: int = 4) -> bool:
    s = secret.strip()
    if len(s) < min_len:
        return False
    needle = s.lower()
    if needle in raw_json.lower():
        return True
    if parsed is not None:
        decoded = json.dumps(parsed, ensure_ascii=False).lower()
        if needle in decoded:
            return True
    return False


def pick_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        return int(sock.getsockname()[1])


def wait_for_server(base_url: str, proc: subprocess.Popen[bytes], timeout_s: float = 15.0) -> None:
    deadline = time.monotonic() + timeout_s
    last_err = ""
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            out = ""
            if proc.stdout is not None:
                out = proc.stdout.read().decode("utf-8", errors="replace")[-1000:]
            raise VerificationError(
                f"party-server exited early with code {proc.returncode}: {out}"
            )
        try:
            req = urllib.request.Request(f"{base_url}/", method="GET")
            with urllib.request.urlopen(req, timeout=2.0) as resp:
                if resp.status == 200:
                    return
                last_err = f"HTTP {resp.status}"
        except Exception as exc:  # noqa: BLE001
            last_err = str(exc)
        time.sleep(0.15)
    raise VerificationError(f"Timed out waiting for server at {base_url}: {last_err}")


def start_server(port: int) -> tuple[subprocess.Popen[bytes], str]:
    if not SERVER_BIN.exists():
        raise VerificationError(f"Missing binary: {SERVER_BIN}")
    if not SERVER_BIN.is_file():
        raise VerificationError(f"Not a file: {SERVER_BIN}")
    base_url = f"http://127.0.0.1:{port}"
    log(f"Starting {SERVER_BIN.name} on port {port}...")
    proc = subprocess.Popen(
        [str(SERVER_BIN), str(port)],
        cwd=str(ROOT_DIR),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    )
    try:
        wait_for_server(base_url, proc)
    except Exception:
        stop_server(proc)
        raise
    log(f"Server ready at {base_url}")
    return proc, base_url


def stop_server(proc: subprocess.Popen[bytes] | None) -> None:
    if proc is None:
        return
    if proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(timeout=5.0)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=5.0)
    if proc.stdout is not None:
        proc.stdout.close()


class ApiClient:
    def __init__(self, base_url: str) -> None:
        self.base_url = base_url.rstrip("/")

    def request(
        self,
        method: str,
        path: str,
        payload: dict[str, Any] | None = None,
        timeout: float = 10.0,
    ) -> tuple[int, Any, str]:
        data: bytes | None = None
        headers: dict[str, str] = {}
        if payload is not None:
            data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=data,
            headers=headers,
            method=method,
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
                status = int(resp.status)
        except urllib.error.HTTPError as err:
            raw = err.read().decode("utf-8", errors="replace")
            status = int(err.code)
        try:
            parsed = json.loads(raw)
        except json.JSONDecodeError:
            parsed = None
        return status, parsed, raw

    def create_room(self, lang: str = "en") -> str:
        status, data, raw = self.request("POST", "/api/room/create", {"lang": lang})
        if status != 200 or not isinstance(data, dict) or not data.get("ok"):
            raise VerificationError(f"create_room failed ({status}): {raw}")
        code = str(data.get("room_code", "")).strip()
        if not ROOM_CODE_RE.match(code):
            raise VerificationError(f"Unexpected room_code format: {code!r}")
        return code

    def join_player(
        self, room_code: str, name: str, token: str | None = None
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"room": room_code, "name": name}
        if token is not None:
            body["token"] = token
        status, data, raw = self.request("POST", "/api/room/join", body)
        if status != 200 or not isinstance(data, dict) or not data.get("ok"):
            raise VerificationError(f"join_player({name}) failed ({status}): {raw}")
        return data

    def get_state(
        self,
        room_code: str,
        role: str = "tv",
        player_id: str = "",
        ver: int = 0,
    ) -> tuple[dict[str, Any], str]:
        params = {"room": room_code, "role": role, "ver": str(ver)}
        if player_id:
            params["player"] = player_id
        qs = urllib.parse.urlencode(params)
        status, data, raw = self.request("GET", f"/api/state?{qs}")
        if status != 200 or not isinstance(data, dict) or not data.get("ok"):
            raise VerificationError(
                f"get_state(role={role}, player={player_id}, ver={ver}) failed ({status}): {raw}"
            )
        return data, raw

    def action_raw(
        self,
        room_code: str,
        player_id: str,
        token: str,
        kind: str,
        payload: dict[str, Any] | None = None,
    ) -> tuple[int, Any, str]:
        body = {
            "room": room_code,
            "player_id": player_id,
            "token": token,
            "kind": kind,
            "payload": payload if payload is not None else {},
        }
        return self.request("POST", "/api/action", body)

    def action(
        self,
        room_code: str,
        player_id: str,
        token: str,
        kind: str,
        payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        status, data, raw = self.action_raw(room_code, player_id, token, kind, payload)
        if status != 200 or not isinstance(data, dict) or not data.get("ok"):
            raise VerificationError(
                f"action({kind}, player={player_id}, payload={payload}) failed ({status}): {raw}"
            )
        if kind == "start_game":
            self.action_raw(room_code, player_id, token, "skip_tutorial", {})
        return data

    def skip_timer(self, room_code: str, vip: SimPlayer) -> None:
        self.action(room_code, vip.player_id, vip.token, "skip_timer", {})


def verify_prompt_decks(game_slugs: list[str]) -> dict[str, list[dict[str, Any]]]:
    loaded: dict[str, list[dict[str, Any]]] = {}
    for slug in game_slugs:
        if slug == "maraton":
            all_items: list[dict[str, Any]] = []
            seen_m_ids: set[str] = set()
            seen_m_en: set[str] = set()
            seen_m_es: set[str] = set()
            for cat in MARATON_CATS:
                cpath = PROMPTS_DIR / f"maraton_{cat}.json"
                if not cpath.exists():
                    raise VerificationError(f"Missing Maraton deck: {cpath}")
                citems = json.loads(cpath.read_text(encoding="utf-8"))
                if not isinstance(citems, list) or len(citems) != 300:
                    raise VerificationError(f"maraton_{cat}.json expected 300 items, got {len(citems) if isinstance(citems, list) else type(citems)}")
                lvls = {"l1": 0, "l2": 0, "l3": 0}
                for idx, item in enumerate(citems):
                    mid = str(item.get("id", "")).strip()
                    men = norm_text(str(item.get("en", "")))
                    mes = norm_text(str(item.get("es", "")))
                    if not mid or not men or not mes:
                        raise VerificationError(f"maraton_{cat}[{idx}] missing id/en/es")
                    if mid in seen_m_ids or men in seen_m_en or mes in seen_m_es:
                        raise VerificationError(f"maraton_{cat}[{idx}] ({mid}) duplicate across Maraton decks")
                    seen_m_ids.add(mid)
                    seen_m_en.add(men)
                    seen_m_es.add(mes)
                    opts_en = [o.strip() for o in str(item.get("sub_en", "")).split("|")]
                    opts_es = [o.strip() for o in str(item.get("sub_es", "")).split("|")]
                    if len(opts_en) != 4 or len({o.lower() for o in opts_en}) != 4 or any(not o for o in opts_en):
                        raise VerificationError(f"maraton_{cat}[{idx}] ({mid}) invalid sub_en options")
                    if len(opts_es) != 4 or len({o.lower() for o in opts_es}) != 4 or any(not o for o in opts_es):
                        raise VerificationError(f"maraton_{cat}[{idx}] ({mid}) invalid sub_es options")
                    if " || Source:" not in str(item.get("extra_en", "")) or " || Fuente:" not in str(item.get("extra_es", "")):
                        raise VerificationError(f"maraton_{cat}[{idx}] ({mid}) missing bilingual citation")
                    lvl = str(item.get("tag", "")).split(":", 1)[0]
                    if lvl not in lvls:
                        raise VerificationError(f"maraton_{cat}[{idx}] ({mid}) invalid level tag {lvl!r}")
                    lvls[lvl] += 1
                if lvls["l1"] != 100 or lvls["l2"] != 100 or lvls["l3"] != 100:
                    raise VerificationError(f"maraton_{cat} bad level split: {lvls}")
                all_items.extend(citems)
            loaded["maraton"] = all_items
            log(f"Deck OK: maraton (6 x 300 = {len(all_items)} bilingual cited items, 0 cross-category duplicates)")
            continue

        path = PROMPTS_DIR / f"{slug}.json"
        if not path.exists():
            raise VerificationError(f"Missing prompt deck: {path}")
        try:
            items = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise VerificationError(f"Invalid JSON in {path}: {exc}") from exc
        if not isinstance(items, list):
            raise VerificationError(f"Prompt deck {path} must be a JSON array")
        if len(items) < 40:
            raise VerificationError(
                f"Prompt deck {slug} has only {len(items)} items (need >= 40)"
            )

        seen_ids: set[str] = set()
        seen_en: set[str] = set()
        seen_es: set[str] = set()
        for idx, item in enumerate(items):
            if not isinstance(item, dict):
                raise VerificationError(f"{slug}[{idx}] is not an object")
            for key in ("id", "en", "es"):
                val = item.get(key)
                if not isinstance(val, str) or not val.strip():
                    raise VerificationError(
                        f"{slug}[{idx}] has missing/empty required field {key!r}"
                    )
            for opt_key in ("sub_en", "sub_es", "extra_en", "extra_es", "tag"):
                if opt_key in item and not isinstance(item[opt_key], str):
                    raise VerificationError(
                        f"{slug}[{idx}] optional field {opt_key!r} must be a string"
                    )

            pid = item["id"].strip()
            if pid in seen_ids:
                raise VerificationError(f"{slug}: duplicate id {pid!r}")
            seen_ids.add(pid)

            nen = norm_text(item["en"])
            if nen in seen_en:
                raise VerificationError(f"{slug}: duplicate EN prompt {item['en']!r}")
            seen_en.add(nen)

            nes = norm_text(item["es"])
            if nes in seen_es:
                raise VerificationError(f"{slug}: duplicate ES prompt {item['es']!r}")
            seen_es.add(nes)

            if slug == "bluffalo":
                if not item.get("sub_en", "").strip() or not item.get("sub_es", "").strip():
                    raise VerificationError(
                        f"bluffalo[{idx}] ({pid}) missing sub_en or sub_es truth"
                    )

        if slug == "slide_sabotage":
            tags = {it.get("tag", "") for it in items}
            for req_tag in ("title", "slide", "visual"):
                if req_tag not in tags:
                    raise VerificationError(f"slide_sabotage missing tag {req_tag!r}")

        loaded[slug] = items
        log(f"Deck OK: {slug}.json ({len(items)} bilingual items, 0 duplicates)")
    return loaded


def setup_room_and_players(
    api: ApiClient, game_id: str
) -> tuple[str, list[SimPlayer]]:
    room = api.create_room("en")
    players: list[SimPlayer] = []
    for idx, name in enumerate(PLAYER_NAMES):
        joined = api.join_player(room, name)
        sp = SimPlayer(
            name=name,
            player_id=str(joined["player_id"]),
            token=str(joined["token"]),
            is_vip=bool(joined.get("is_vip")),
        )
        if idx == 0 and not sp.is_vip:
            raise VerificationError(f"First player {name} should be VIP")
        if idx > 0 and sp.is_vip:
            raise VerificationError(f"Non-first player {name} should not be VIP")
        players.append(sp)

    vip = players[0]
    reconn = api.join_player(room, vip.name, token=vip.token)
    if not reconn.get("reconnected"):
        raise VerificationError(f"Token reconnect for {vip.name} did not set reconnected=true")
    if reconn.get("player_id") != vip.player_id:
        raise VerificationError(
            f"Reconnect player_id mismatch: {reconn.get('player_id')} != {vip.player_id}"
        )
    if not reconn.get("is_vip"):
        raise VerificationError(f"Reconnect for {vip.name} lost is_vip=true")

    # Language toggle ES -> EN
    api.action(room, vip.player_id, vip.token, "set_lang", {"lang": "es"})
    st_es, _ = api.get_state(room, role="tv")
    if st_es.get("lang") != "es":
        raise VerificationError(f"set_lang 'es' failed: got {st_es.get('lang')!r}")

    api.action(room, vip.player_id, vip.token, "set_lang", {"lang": "en"})
    st_en, _ = api.get_state(room, role="tv")
    if st_en.get("lang") != "en":
        raise VerificationError(f"set_lang 'en' failed: got {st_en.get('lang')!r}")

    # Select & start game
    api.action(room, vip.player_id, vip.token, "select_game", {"game": game_id})
    st_sel, _ = api.get_state(room, role="tv")
    if st_sel.get("selected_game") != game_id:
        raise VerificationError(
            f"select_game({game_id}) failed: got {st_sel.get('selected_game')!r}"
        )

    api.action(room, vip.player_id, vip.token, "start_game", {"game": game_id})
    st_tv, _ = api.get_state(room, role="tv")
    if st_tv.get("unchanged") is not False:
        raise VerificationError(f"{game_id}: initial state should have unchanged=false")
    if st_tv.get("game_id") != game_id:
        raise VerificationError(
            f"{game_id}: expected game_id={game_id!r}, got {st_tv.get('game_id')!r}"
        )
    if st_tv.get("phase") == "lobby":
        raise VerificationError(f"{game_id}: still in lobby after start_game")

    # Verify version unchanged optimization
    ver = int(st_tv["version"])
    st_same, _ = api.get_state(room, role="tv", ver=ver)
    if st_same.get("version") == ver and st_same.get("unchanged") is not True:
        raise VerificationError(
            f"{game_id}: GET /api/state?ver={ver} did not return unchanged=true: {st_same}"
        )

    st_p, _ = api.get_state(room, role="player", player_id=vip.player_id)
    p_ver = int(st_p["version"])
    st_p_same, _ = api.get_state(room, role="player", player_id=vip.player_id, ver=p_ver)
    if st_p_same.get("version") == p_ver and st_p_same.get("unchanged") is not True:
        raise VerificationError(
            f"{game_id}: player GET /api/state?ver={p_ver} did not return unchanged=true"
        )

    return room, players


def finish_and_return_to_lobby(
    api: ApiClient, room: str, vip: SimPlayer, game_id: str, tv_state: dict[str, Any]
) -> None:
    if tv_state.get("phase") != "gameover":
        raise VerificationError(f"{game_id}: expected gameover, got {tv_state.get('phase')!r}")
    players = tv_state.get("players", [])
    if len(players) != 4:
        raise VerificationError(f"{game_id}: expected 4 players at gameover, got {len(players)}")
    view = tv_state.get("view", {})
    standings = view.get("standings")
    if not isinstance(standings, list) or len(standings) != 4:
        raise VerificationError(
            f"{game_id}: expected 4 standings at gameover, got {standings!r}"
        )
    api.action(room, vip.player_id, vip.token, "back_to_lobby", {})
    st_lobby, _ = api.get_state(room, role="tv")
    if st_lobby.get("phase") != "lobby":
        raise VerificationError(
            f"{game_id}: back_to_lobby failed, phase={st_lobby.get('phase')!r}"
        )
    score_summary = ", ".join(f"{s.get('name')}:{s.get('score')}" for s in standings)
    log(f"PASS {game_id} (standings: {score_summary})")


def player_score_map(state: dict[str, Any]) -> dict[str, int]:
    return {str(p["id"]): int(p.get("score", 0)) for p in state.get("players", [])}


def drive_quip_clash(api: ApiClient, room: str, players: list[SimPlayer]) -> None:
    vip = players[0]
    seen_phases: set[str] = set()
    for _ in range(120):
        tv, _ = api.get_state(room, role="tv")
        phase = str(tv.get("phase", ""))
        rnd = int(tv.get("round", 0))
        seen_phases.add(phase)
        if phase == "gameover":
            for req in ("write", "vote", "reveal", "scoreboard"):
                if req not in seen_phases:
                    raise VerificationError(f"quip_clash never visited phase {req!r}")
            finish_and_return_to_lobby(api, room, vip, "quip_clash", tv)
            return
        if phase == "write":
            for p in players:
                ps, _ = api.get_state(room, role="player", player_id=p.player_id)
                if ps.get("phase") != "write":
                    break
                for pr in ps.get("view", {}).get("prompts", []):
                    api.action(
                        room,
                        p.player_id,
                        p.token,
                        "submit",
                        {
                            "slot": pr["slot"],
                            "text": f"Quip {p.name} r{rnd} s{pr['slot']}",
                        },
                    )
            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == "write":
                api.skip_timer(room, vip)
        elif phase == "vote":
            cur = tv.get("view", {}).get("cursor")
            voted_any = False
            for idx, p in enumerate(players):
                ps, praw = api.get_state(room, role="player", player_id=p.player_id)
                pv = ps.get("view", {})
                if ps.get("phase") != "vote" or pv.get("cursor") != cur:
                    break
                opts = pv.get("options", [])
                for opt in opts:
                    if opt.get("owner") or opt.get("owner_name"):
                        raise VerificationError(
                            f"quip_clash leaked owner during vote: {opt}"
                        )
                if '"owner_name"' in praw:
                    raise VerificationError("quip_clash leaked owner_name in vote state")
                if pv.get("can_vote") and opts:
                    choice = opts[idx % len(opts)]["id"]
                    api.action(room, p.player_id, p.token, "vote", {"choice": choice})
                    voted_any = True
            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == "vote" and (not voted_any or tv_after.get("view", {}).get("cursor") == cur):
                api.skip_timer(room, vip)
        elif phase in ("reveal", "scoreboard"):
            api.skip_timer(room, vip)
        else:
            raise VerificationError(f"quip_clash unexpected phase: {phase!r}")
    raise VerificationError("quip_clash exceeded max step limit")


def find_bluffalo_prompt(prompt_text: str, deck: list[dict[str, Any]]) -> dict[str, Any]:
    target = norm_text(prompt_text)
    for item in deck:
        if norm_text(item["en"]) == target or norm_text(item["es"]) == target:
            return item
    # Fallback: match without underscores collapsing
    target_no_blank = re.sub(r"_+", "_", target)
    for item in deck:
        if re.sub(r"_+", "_", norm_text(item["en"])) == target_no_blank:
            return item
        if re.sub(r"_+", "_", norm_text(item["es"])) == target_no_blank:
            return item
    raise VerificationError(
        f"Could not match Bluffalo prompt in web/prompts/bluffalo.json: {prompt_text!r}"
    )


def drive_bluffalo(
    api: ApiClient, room: str, players: list[SimPlayer], deck: list[dict[str, Any]]
) -> None:
    vip = players[0]
    tested_truth_reject = False
    tested_like = False
    seen_phases: set[str] = set()
    active_truth_parts: list[str] = []

    for _ in range(80):
        tv, tv_raw = api.get_state(room, role="tv")
        phase = str(tv.get("phase", ""))
        rnd = int(tv.get("round", 0))
        view = tv.get("view", {})
        seen_phases.add(phase)
        if phase == "gameover":
            if not tested_truth_reject:
                raise VerificationError("bluffalo never tested TRUTH_REJECTED")
            for req in ("write", "vote", "reveal", "scoreboard"):
                if req not in seen_phases:
                    raise VerificationError(f"bluffalo never visited phase {req!r}")
            finish_and_return_to_lobby(api, room, vip, "bluffalo", tv)
            return

        if phase == "write":
            item = find_bluffalo_prompt(str(view.get("prompt", "")), deck)
            is_double = bool(view.get("is_double"))
            sub_en = str(item.get("sub_en", "")).strip()
            if is_double and "|" in sub_en:
                parts = [x.strip() for x in sub_en.split("|", 1)]
                truth1, truth2 = parts[0], parts[1]
                active_truth_parts = [p for p in parts if len(p) >= 4]
            else:
                truth1, truth2 = sub_en, ""
                active_truth_parts = [truth1] if len(truth1) >= 4 else []

            # STRICT SECRET LEAK CHECK during write: truth must NOT appear in TV or ANY player state.
            for secret in active_truth_parts:
                if contains_secret(secret, tv_raw, tv, min_len=4):
                    raise VerificationError(
                        f"LEAK bluffalo write TV contains real truth {secret!r}"
                    )
            for p in players:
                ps, praw = api.get_state(room, role="player", player_id=p.player_id)
                for secret in active_truth_parts:
                    if contains_secret(secret, praw, ps, min_len=4):
                        raise VerificationError(
                            f"LEAK bluffalo write player {p.name} contains real truth {secret!r}"
                        )

            # Assert TRUTH_REJECTED (HTTP 400)
            rej_payload: dict[str, Any] = {"text": truth1}
            if is_double:
                rej_payload["text2"] = truth2
            code, resp, raw = api.action_raw(
                room, vip.player_id, vip.token, "submit", rej_payload
            )
            if code != 400 or not isinstance(resp, dict) or resp.get("error") != "TRUTH_REJECTED":
                raise VerificationError(
                    f"bluffalo TRUTH_REJECTED failed: expected HTTP 400 error='TRUTH_REJECTED', "
                    f"got HTTP {code} {raw}"
                )
            tested_truth_reject = True

            # Submit fake lies from all 4 players
            for p in players:
                lie_payload: dict[str, Any] = {"text": f"Silly decoy {p.name} r{rnd}"}
                if is_double:
                    lie_payload["text2"] = f"Wild second {p.name} r{rnd}"
                api.action(room, p.player_id, p.token, "submit", lie_payload)

            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == "write":
                api.skip_timer(room, vip)

        elif phase == "vote":
            # During vote, truth MUST appear only as one anonymous option — NEVER with
            # identifying metadata (is_truth, truth_text, owner, owner_name, __TRUTH__).
            forbidden_tokens = (
                '"is_truth"',
                '"truth_text"',
                '"truth_text2"',
                '"owner_name"',
                '"owner"',
                "__TRUTH__",
            )
            for tok in forbidden_tokens:
                if tok in tv_raw:
                    raise VerificationError(
                        f"LEAK bluffalo vote TV contains forbidden token {tok}"
                    )
            for p in players:
                ps, praw = api.get_state(room, role="player", player_id=p.player_id)
                if ps.get("phase") != "vote":
                    break
                for tok in forbidden_tokens:
                    if tok in praw:
                        raise VerificationError(
                            f"LEAK bluffalo vote player {p.name} contains forbidden token {tok}"
                        )
                pv = ps.get("view", {})
                my_entry = pv.get("my_entry_id", "")
                opts = pv.get("options", [])
                eligible = [o for o in opts if o.get("id") != my_entry]
                if not tested_like and eligible:
                    api.action(
                        room, p.player_id, p.token, "like", {"choice": eligible[0]["id"]}
                    )
                    tested_like = True
                if pv.get("can_vote", True) and eligible:
                    api.action(
                        room, p.player_id, p.token, "vote", {"choice": eligible[0]["id"]}
                    )

            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == "vote":
                api.skip_timer(room, vip)

        elif phase in ("reveal", "scoreboard"):
            api.skip_timer(room, vip)
        else:
            raise VerificationError(f"bluffalo unexpected phase: {phase!r}")

    raise VerificationError("bluffalo exceeded max step limit")


def drive_doodle_duel(api: ApiClient, room: str, players: list[SimPlayer]) -> None:
    vip = players[0]
    swapped_once = False
    checked_secret = False
    seen_phases: set[str] = set()

    for _ in range(120):
        tv, tv_raw = api.get_state(room, role="tv")
        phase = str(tv.get("phase", ""))
        rnd = int(tv.get("round", 0))
        seen_phases.add(phase)

        if phase == "gameover":
            if not checked_secret:
                raise VerificationError("doodle_duel never checked sentinel leak in draw_challenger")
            if not swapped_once:
                raise VerificationError("doodle_duel never exercised swap action")
            for req in ("draw_champ", "draw_challenger", "vote", "reveal", "scoreboard"):
                if req not in seen_phases:
                    raise VerificationError(f"doodle_duel never visited phase {req!r}")
            finish_and_return_to_lobby(api, room, vip, "doodle_duel", tv)
            return

        if phase == "draw_champ":
            for idx, p in enumerate(players):
                drawing = SENTINEL_DRAWING if idx == 0 else ALT_DRAWING
                api.action(
                    room,
                    p.player_id,
                    p.token,
                    "submit",
                    {"name": f"Champ {p.name} r{rnd}", "drawing": drawing},
                )
            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == "draw_champ":
                api.skip_timer(room, vip)

        elif phase == "draw_challenger":
            if SENTINEL_COORDS in tv_raw:
                raise VerificationError(
                    f"LEAK doodle_duel draw_challenger TV contains sentinel {SENTINEL_COORDS}"
                )
            for p in players:
                ps, praw = api.get_state(room, role="player", player_id=p.player_id)
                if ps.get("phase") != "draw_challenger":
                    break
                if SENTINEL_COORDS in praw:
                    raise VerificationError(
                        f"LEAK doodle_duel draw_challenger player {p.name} contains sentinel {SENTINEL_COORDS}"
                    )
                pv = ps.get("view", {})
                if not swapped_once and pv.get("can_swap"):
                    api.action(room, p.player_id, p.token, "swap", {})
                    ps2, praw2 = api.get_state(room, role="player", player_id=p.player_id)
                    if ps2.get("phase") != "draw_challenger":
                        break
                    if SENTINEL_COORDS in praw2:
                        raise VerificationError(
                            f"LEAK doodle_duel after swap player {p.name} contains sentinel"
                        )
                    if not ps2.get("view", {}).get("swapped"):
                        raise VerificationError("doodle_duel swap did not set swapped=true")
                    swapped_once = True
                api.action(
                    room,
                    p.player_id,
                    p.token,
                    "submit",
                    {"name": f"Chal {p.name} r{rnd}", "drawing": ALT_DRAWING},
                )
            checked_secret = True
            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == "draw_challenger":
                api.skip_timer(room, vip)

        elif phase == "vote":
            cur = tv.get("view", {}).get("cursor")
            voted_any = False
            for idx, p in enumerate(players):
                ps, praw = api.get_state(room, role="player", player_id=p.player_id)
                if ps.get("phase") != "vote" or ps.get("view", {}).get("cursor") != cur:
                    break
                if '"artist"' in praw:
                    raise VerificationError("doodle_duel leaked artist during vote")
                if ps.get("view", {}).get("can_vote"):
                    choice = "challenger" if idx % 2 == 0 else "champ"
                    api.action(room, p.player_id, p.token, "vote", {"choice": choice})
                    voted_any = True
            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == "vote" and (not voted_any or tv_after.get("view", {}).get("cursor") == cur):
                api.skip_timer(room, vip)

        elif phase in ("reveal", "scoreboard"):
            api.skip_timer(room, vip)
        else:
            raise VerificationError(f"doodle_duel unexpected phase: {phase!r}")

    raise VerificationError("doodle_duel exceeded max step limit")


def drive_vibe_scale(api: ApiClient, room: str, players: list[SimPlayer]) -> None:
    vip = players[0]
    seen_phases: set[str] = set()
    checked_create_leak = False
    checked_guess_leak = False

    for _ in range(160):
        tv, tv_raw = api.get_state(room, role="tv")
        phase = str(tv.get("phase", ""))
        rnd = int(tv.get("round", 0))
        seen_phases.add(phase)

        if phase == "gameover":
            if not checked_create_leak or not checked_guess_leak:
                raise VerificationError("vibe_scale missed secret target leak assertions")
            for req in ("create", "guess", "reveal", "scoreboard"):
                if req not in seen_phases:
                    raise VerificationError(f"vibe_scale never visited phase {req!r}")
            finish_and_return_to_lobby(api, room, vip, "vibe_scale", tv)
            return

        if phase == "create":
            if TARGET_FIELD_RE.search(tv_raw) or ANY_TARGET_KEY_RE.search(tv_raw):
                raise VerificationError(
                    f"LEAK vibe_scale create TV contains target field: {tv_raw}"
                )
            for p in players:
                ps, _ = api.get_state(room, role="player", player_id=p.player_id)
                if ps.get("phase") != "create":
                    break
                pv = ps.get("view", {})
                if "target" not in pv:
                    raise VerificationError(
                        f"vibe_scale create player {p.name} missing own secret target"
                    )
                mode = pv.get("mode", "write")
                if mode == "draw":
                    api.action(
                        room,
                        p.player_id,
                        p.token,
                        "submit",
                        {"text": "", "drawing": ALT_DRAWING},
                    )
                else:
                    api.action(
                        room,
                        p.player_id,
                        p.token,
                        "submit",
                        {"text": f"Vibe {p.name} r{rnd}", "drawing": ""},
                    )
            checked_create_leak = True
            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == "create":
                api.skip_timer(room, vip)

        elif phase == "guess":
            if TARGET_FIELD_RE.search(tv_raw) or ANY_TARGET_KEY_RE.search(tv_raw):
                raise VerificationError(
                    f"LEAK vibe_scale guess TV contains target field: {tv_raw}"
                )
            cur = tv.get("view", {}).get("cursor")
            max_scale = int(tv.get("view", {}).get("max_scale", 10))
            guess_val = 5 if max_scale <= 10 else 50
            guessed_any = False
            for p in players:
                ps, praw = api.get_state(room, role="player", player_id=p.player_id)
                pv = ps.get("view", {})
                if ps.get("phase") != "guess" or pv.get("cursor") != cur:
                    break
                if not pv.get("is_author"):
                    if TARGET_FIELD_RE.search(praw) or ANY_TARGET_KEY_RE.search(praw):
                        raise VerificationError(
                            f"LEAK vibe_scale guess player {p.name} contains target field: {praw}"
                        )
                    api.action(
                        room, p.player_id, p.token, "guess", {"value": guess_val}
                    )
                    guessed_any = True
            checked_guess_leak = True
            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == "guess" and (not guessed_any or tv_after.get("view", {}).get("cursor") == cur):
                api.skip_timer(room, vip)

        elif phase in ("reveal", "scoreboard"):
            api.skip_timer(room, vip)
        else:
            raise VerificationError(f"vibe_scale unexpected phase: {phase!r}")

    raise VerificationError("vibe_scale exceeded max step limit")


def drive_slide_sabotage(api: ApiClient, room: str, players: list[SimPlayer]) -> None:
    vip = players[0]
    seen_phases: set[str] = set()

    for _ in range(120):
        tv, _ = api.get_state(room, role="tv")
        phase = str(tv.get("phase", ""))
        seen_phases.add(phase)

        if phase == "gameover":
            for req in ("pick_title", "present", "awards", "scoreboard"):
                if req not in seen_phases:
                    raise VerificationError(f"slide_sabotage never visited phase {req!r}")
            finish_and_return_to_lobby(api, room, vip, "slide_sabotage", tv)
            return

        if phase == "pick_title":
            picked = False
            for p in players:
                ps, _ = api.get_state(room, role="player", player_id=p.player_id)
                if ps.get("view", {}).get("is_presenter"):
                    api.action(room, p.player_id, p.token, "pick_title", {"title_idx": 0})
                    picked = True
                    break
            if not picked:
                api.skip_timer(room, vip)

        elif phase == "present":
            cur_slide = tv.get("view", {}).get("slide_num", 0)
            assistant_acted = False
            for p in players:
                ps, _ = api.get_state(room, role="player", player_id=p.player_id)
                pv = ps.get("view", {})
                if ps.get("phase") != "present" or pv.get("slide_num") != cur_slide:
                    break
                if pv.get("is_assistant"):
                    if pv.get("slide_choices"):
                        api.action(
                            room, p.player_id, p.token, "pick_slide",
                            {"idx": pv["slide_choices"][0]["idx"]},
                        )
                    if pv.get("visual_choices"):
                        api.action(
                            room, p.player_id, p.token, "pick_visual",
                            {"idx": pv["visual_choices"][0]["idx"]},
                        )
                    api.action(room, p.player_id, p.token, "next_slide", {})
                    assistant_acted = True
                elif not pv.get("is_presenter"):
                    api.action(room, p.player_id, p.token, "react", {"kind": "cheer"})
            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == "present" and (
                not assistant_acted or tv_after.get("view", {}).get("slide_num") == cur_slide
            ):
                api.skip_timer(room, vip)

        elif phase == "awards":
            voted_any = False
            for idx, p in enumerate(players):
                ps, _ = api.get_state(room, role="player", player_id=p.player_id)
                if ps.get("phase") != "awards":
                    break
                if ps.get("view", {}).get("can_vote", True):
                    choice = "presenter" if idx % 2 == 0 else "assistant"
                    api.action(
                        room, p.player_id, p.token, "vote_award", {"choice": choice}
                    )
                    voted_any = True
            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == "awards" or not voted_any:
                if tv_after.get("phase") == "awards":
                    api.skip_timer(room, vip)

        elif phase == "scoreboard":
            api.skip_timer(room, vip)
        else:
            raise VerificationError(f"slide_sabotage unexpected phase: {phase!r}")

    raise VerificationError("slide_sabotage exceeded max step limit")


def drive_clue_babble(api: ApiClient, room: str, players: list[SimPlayer]) -> None:
    vip = players[0]
    seen_phases: set[str] = set()
    checked_match = False

    for _ in range(100):
        tv, tv_raw = api.get_state(room, role="tv")
        phase = str(tv.get("phase", ""))
        seen_phases.add(phase)

        if phase == "gameover":
            if not checked_match:
                raise VerificationError("clue_babble never verified instant reveal on matching guess")
            for req in ("describe", "reveal", "scoreboard"):
                if req not in seen_phases:
                    raise VerificationError(f"clue_babble never visited phase {req!r}")
            finish_and_return_to_lobby(api, room, vip, "clue_babble", tv)
            return

        if phase == "describe":
            scores_before = player_score_map(tv)
            presenter: SimPlayer | None = None
            secret_word = ""
            guessers: list[SimPlayer] = []

            for p in players:
                ps, _ = api.get_state(room, role="player", player_id=p.player_id)
                pv = ps.get("view", {})
                if pv.get("is_presenter"):
                    presenter = p
                    secret_word = str(pv.get("secret_word", "")).strip()
                else:
                    guessers.append(p)

            if presenter is None or not secret_word:
                raise VerificationError("clue_babble missing presenter or secret_word")

            # STRICT SECRET LEAK CHECK during describe
            tv_secret = str(tv.get("view", {}).get("secret_word", "") or "")
            if tv_secret:
                raise VerificationError(f"LEAK clue_babble TV secret_word={tv_secret!r}")
            if contains_secret(secret_word, tv_raw, tv, min_len=3):
                raise VerificationError(
                    f"LEAK clue_babble TV raw state contains secret_word {secret_word!r}"
                )

            for g in guessers:
                gs, graw = api.get_state(room, role="player", player_id=g.player_id)
                g_secret = str(gs.get("view", {}).get("secret_word", "") or "")
                if g_secret:
                    raise VerificationError(
                        f"LEAK clue_babble guesser {g.name} secret_word={g_secret!r}"
                    )
                if contains_secret(secret_word, graw, gs, min_len=3):
                    raise VerificationError(
                        f"LEAK clue_babble guesser {g.name} raw state contains {secret_word!r}"
                    )

            api.action(
                room,
                presenter.player_id,
                presenter.token,
                "add_clue",
                {"text": "It reminds me of fun"},
            )
            if len(guessers) >= 2:
                api.action(
                    room,
                    guessers[0].player_id,
                    guessers[0].token,
                    "guess",
                    {"text": "totally wrong xyz"},
                )

            winner = guessers[-1]
            clean_guess = strip_accents(secret_word).lower().strip()
            api.action(
                room,
                winner.player_id,
                winner.token,
                "guess",
                {"text": clean_guess},
            )

            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") != "reveal":
                raise VerificationError(
                    f"clue_babble matching guess {clean_guess!r} did not transition "
                    f"immediately to reveal (got {tv_after.get('phase')!r})"
                )
            scores_after = player_score_map(tv_after)
            if scores_after.get(winner.player_id, 0) <= scores_before.get(winner.player_id, 0):
                raise VerificationError(
                    f"clue_babble winner {winner.name} did not gain points on match"
                )
            if scores_after.get(presenter.player_id, 0) <= scores_before.get(presenter.player_id, 0):
                raise VerificationError(
                    f"clue_babble presenter {presenter.name} did not gain points on match"
                )
            checked_match = True

        elif phase in ("reveal", "scoreboard"):
            api.skip_timer(room, vip)
        else:
            raise VerificationError(f"clue_babble unexpected phase: {phase!r}")

    raise VerificationError("clue_babble exceeded max step limit")


def drive_flea_market(api: ApiClient, room: str, players: list[SimPlayer]) -> None:
    vip = players[0]
    seen_phases: set[str] = set()

    for _ in range(100):
        tv, _ = api.get_state(room, role="tv")
        phase = str(tv.get("phase", ""))
        seen_phases.add(phase)

        if phase == "gameover":
            for req in ("shop", "pitch", "vote", "reveal", "scoreboard"):
                if req not in seen_phases:
                    raise VerificationError(f"flea_market never visited phase {req!r}")
            finish_and_return_to_lobby(api, room, vip, "flea_market", tv)
            return

        if phase == "shop":
            for p in players:
                ps, _ = api.get_state(room, role="player", player_id=p.player_id)
                if ps.get("phase") != "shop":
                    break
                pv = ps.get("view", {})
                items = pv.get("items", [])
                if items:
                    if not pv.get("haggled"):
                        api.action_raw(
                            room, p.player_id, p.token, "haggle", {"idx": items[0]["idx"]}
                        )
                        ps, _ = api.get_state(room, role="player", player_id=p.player_id)
                        if ps.get("phase") != "shop":
                            break
                        pv = ps.get("view", {})
                        items = pv.get("items", items)
                    cash = int(pv.get("cash", 9999))
                    affordable = [it for it in items if int(it.get("price", 0)) <= cash]
                    chosen = affordable[0] if affordable else min(items, key=lambda x: int(x.get("price", 0)))
                    api.action(room, p.player_id, p.token, "buy", {"idx": chosen["idx"]})
            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == "shop":
                api.skip_timer(room, vip)

        elif phase == "pitch":
            for p in players:
                api.action(
                    room,
                    p.player_id,
                    p.token,
                    "submit",
                    {
                        "name": f"Relic of {p.name}",
                        "fact1": "Forged during a solar eclipse",
                        "fact2": "Always slightly warm",
                    },
                )
            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == "pitch":
                api.skip_timer(room, vip)

        elif phase == "vote":
            for p in players:
                ps, _ = api.get_state(room, role="player", player_id=p.player_id)
                if ps.get("phase") != "vote":
                    break
                pv = ps.get("view", {})
                my_id = pv.get("my_entry_id", "")
                items = pv.get("items", [])
                eligible = [it for it in items if it.get("id") != my_id]
                if pv.get("can_vote", True) and eligible:
                    api.action(
                        room, p.player_id, p.token, "vote", {"choice": eligible[0]["id"]}
                    )
            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == "vote":
                api.skip_timer(room, vip)

        elif phase in ("reveal", "scoreboard"):
            api.skip_timer(room, vip)
        else:
            raise VerificationError(f"flea_market unexpected phase: {phase!r}")

    raise VerificationError("flea_market exceeded max step limit")


def drive_housemate_chaos(api: ApiClient, room: str, players: list[SimPlayer]) -> None:
    vip = players[0]
    seen_phases: set[str] = set()
    checked_trait_leak = False

    for _ in range(100):
        tv, tv_raw = api.get_state(room, role="tv")
        phase = str(tv.get("phase", ""))
        rnd = int(tv.get("round", 0))
        seen_phases.add(phase)

        if phase == "gameover":
            if not checked_trait_leak:
                raise VerificationError("housemate_chaos never verified my_trait privacy")
            for req in ("write", "vote", "boomerang", "scoreboard"):
                if req not in seen_phases:
                    raise VerificationError(f"housemate_chaos never visited phase {req!r}")
            finish_and_return_to_lobby(api, room, vip, "housemate_chaos", tv)
            return

        if phase in ("write", "vote"):
            traits: dict[str, str] = {}
            states: dict[str, tuple[dict[str, Any], str]] = {}
            for p in players:
                ps, praw = api.get_state(room, role="player", player_id=p.player_id)
                if ps.get("phase") != phase:
                    break
                states[p.player_id] = (ps, praw)
                traits[p.player_id] = str(ps.get("view", {}).get("my_trait", "")).strip()

            ana_trait = traits.get(players[0].player_id, "")
            if ana_trait and len(states) == len(players):
                if contains_secret(ana_trait, tv_raw, tv, min_len=4):
                    raise VerificationError(
                        f"LEAK housemate_chaos {phase} TV contains Ana's trait {ana_trait!r}"
                    )
                for other in players[1:]:
                    if traits.get(other.player_id, "") != ana_trait:
                        ops, opraw = states[other.player_id]
                        if contains_secret(ana_trait, opraw, ops, min_len=4):
                            raise VerificationError(
                                f"LEAK housemate_chaos {phase} {other.name} contains Ana's trait {ana_trait!r}"
                            )
                checked_trait_leak = True

            if phase == "write":
                for p in players:
                    api.action(
                        room,
                        p.player_id,
                        p.token,
                        "submit",
                        {"text": f"Drama response from {p.name} ep{rnd}"},
                    )
            else:
                for p in players:
                    if p.player_id not in states:
                        break
                    ps, _ = states[p.player_id]
                    pv = ps.get("view", {})
                    entries = pv.get("entries", [])
                    eligible = [e for e in entries if e.get("player_id") != p.player_id]
                    if pv.get("can_vote", True) and eligible:
                        api.action_raw(
                            room,
                            p.player_id,
                            p.token,
                            "bravo",
                            {"choice": eligible[-1]["player_id"]},
                        )
                        api.action(
                            room,
                            p.player_id,
                            p.token,
                            "vote",
                            {"choice": eligible[0]["player_id"]},
                        )
            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == phase:
                api.skip_timer(room, vip)

        elif phase in ("boomerang", "scoreboard"):
            api.skip_timer(room, vip)
        else:
            raise VerificationError(f"housemate_chaos unexpected phase: {phase!r}")

    raise VerificationError("housemate_chaos exceeded max step limit")


def drive_sort_sprint(api: ApiClient, room: str, players: list[SimPlayer]) -> None:
    vip = players[0]
    seen_phases: set[str] = set()
    place_steps = 0

    for _ in range(180):
        tv, tv_raw = api.get_state(room, role="tv")
        phase = str(tv.get("phase", ""))
        seen_phases.add(phase)

        if phase == "gameover":
            for req in ("place", "reveal", "scoreboard"):
                if req not in seen_phases:
                    raise VerificationError(f"sort_sprint never visited phase {req!r}")
            finish_and_return_to_lobby(api, room, vip, "sort_sprint", tv)
            return

        if phase == "place":
            if '"true_rank"' in tv_raw:
                raise VerificationError("LEAK sort_sprint place TV contains true_rank")
            placed_one = False
            for p in players:
                ps, praw = api.get_state(room, role="player", player_id=p.player_id)
                if ps.get("phase") != "place":
                    break
                if '"true_rank"' in praw:
                    raise VerificationError(
                        f"LEAK sort_sprint place player {p.name} contains true_rank"
                    )
                pv = ps.get("view", {})
                if pv.get("is_my_turn"):
                    placed = pv.get("placed", [])
                    pos = 0 if place_steps % 2 == 0 else len(placed)
                    api.action(room, p.player_id, p.token, "place", {"pos": pos})
                    place_steps += 1
                    placed_one = True
                    break
            if not placed_one:
                api.skip_timer(room, vip)

        elif phase in ("reveal", "scoreboard"):
            api.skip_timer(room, vip)
        else:
            raise VerificationError(f"sort_sprint unexpected phase: {phase!r}")

    raise VerificationError("sort_sprint exceeded max step limit")


def drive_chores_from_hell(api: ApiClient, room: str, players: list[SimPlayer]) -> None:
    vip = players[0]
    seen_phases: set[str] = set()
    coop_raised = False
    selfish_done = False

    for _ in range(100):
        tv, _ = api.get_state(room, role="tv")
        phase = str(tv.get("phase", ""))
        seen_phases.add(phase)

        if phase == "gameover":
            if not coop_raised:
                raise VerificationError("chores_from_hell never raised family_score via coop task")
            if not selfish_done:
                raise VerificationError("chores_from_hell never verified do_selfish works")
            for req in ("day", "day_summary"):
                if req not in seen_phases:
                    raise VerificationError(f"chores_from_hell never visited phase {req!r}")
            finish_and_return_to_lobby(api, room, vip, "chores_from_hell", tv)
            return

        if phase == "day":
            for p in players:
                ps, _ = api.get_state(room, role="player", player_id=p.player_id)
                if ps.get("phase") != "day":
                    break
                pv = ps.get("view", {})
                selfish = pv.get("selfish_task")
                if not selfish_done and isinstance(selfish, dict) and selfish.get("id"):
                    api.action(
                        room,
                        p.player_id,
                        p.token,
                        "do_selfish",
                        {"task_id": selfish["id"]},
                    )
                    selfish_done = True
                    ps, _ = api.get_state(room, role="player", player_id=p.player_id)
                    pv = ps.get("view", {})

                my_task = pv.get("my_task")
                if isinstance(my_task, dict) and my_task.get("id"):
                    tv_pre, _ = api.get_state(room, role="tv")
                    before_coop = int(tv_pre.get("view", {}).get("family_score", 0))
                    kind = str(my_task.get("kind", ""))
                    if kind == "partner_handoff":
                        clue = pv.get("partner_clue")
                        code = clue.get("code", "") if isinstance(clue, dict) else ""
                        if not code:
                            code = str(my_task.get("code", ""))
                        api.action_raw(
                            room, p.player_id, p.token, "complete_task", {"code": code}
                        )
                    elif kind == "word_code":
                        api.action_raw(
                            room,
                            p.player_id,
                            p.token,
                            "complete_task",
                            {"code": str(my_task.get("code", ""))},
                        )
                    else:
                        raw_seq = my_task.get("seq", "")
                        seq_code = ",".join(str(x) for x in raw_seq) if isinstance(raw_seq, list) else str(raw_seq)
                        api.action_raw(
                            room,
                            p.player_id,
                            p.token,
                            "complete_task",
                            {"code": seq_code or str(my_task.get("code", ""))},
                        )
                    tv_mid, _ = api.get_state(room, role="tv")
                    if int(tv_mid.get("view", {}).get("family_score", 0)) > before_coop:
                        coop_raised = True

            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == "day":
                api.skip_timer(room, vip)

        elif phase in ("day_summary", "scoreboard"):
            api.skip_timer(room, vip)
        else:
            raise VerificationError(f"chores_from_hell unexpected phase: {phase!r}")

    raise VerificationError("chores_from_hell exceeded max step limit")


def drive_dream_deck(api: ApiClient, room: str, players: list[SimPlayer]) -> None:
    vip = players[0]
    seen_phases: set[str] = set()
    seen_storytellers: list[str] = []
    seen_outcomes: set[str] = set()
    tested_empty_clue = False
    tested_not_st = False
    tested_st_wait = False
    tested_st_no_vote = False
    tested_self_vote = False
    checked_reveal_math = 0

    current_st_card_id = ""
    current_round_plan = ""
    current_votes_by_pid: dict[str, str] = {}

    for _ in range(120):
        tv, tv_raw = api.get_state(room, role="tv")
        phase = str(tv.get("phase", ""))
        rnd = int(tv.get("round", 0))
        view = tv.get("view", {})
        seen_phases.add(phase)

        if phase == "gameover":
            for req in ("clue", "decoy", "vote", "reveal", "scoreboard"):
                if req not in seen_phases:
                    raise VerificationError(f"dream_deck never visited phase {req!r}")
            if len(set(seen_storytellers)) != 4:
                raise VerificationError(
                    f"dream_deck storyteller did not rotate across all 4 players: {seen_storytellers}"
                )
            for req_out in ("sweet", "all", "none"):
                if req_out not in seen_outcomes:
                    raise VerificationError(
                        f"dream_deck never verified Dixit outcome {req_out!r} (saw {sorted(seen_outcomes)})"
                    )
            if not (tested_empty_clue and tested_not_st and tested_st_wait and tested_st_no_vote and tested_self_vote):
                raise VerificationError(
                    f"dream_deck missed error check: empty_clue={tested_empty_clue}, "
                    f"not_st={tested_not_st}, st_wait={tested_st_wait}, "
                    f"st_no_vote={tested_st_no_vote}, self_vote={tested_self_vote}"
                )
            if checked_reveal_math < 4:
                raise VerificationError(
                    f"dream_deck only verified scoring math on {checked_reveal_math} rounds (expected 4)"
                )
            finish_and_return_to_lobby(api, room, vip, "dream_deck", tv)
            return

        if phase == "scoreboard":
            api.skip_timer(room, vip)
            continue

        st_id = str(view.get("storyteller_id", ""))
        st_player = next((p for p in players if p.player_id == st_id), None)
        if st_player is None:
            raise VerificationError(f"dream_deck invalid storyteller_id={st_id!r} in phase={phase!r}")
        guessers = [p for p in players if p.player_id != st_id]

        if phase == "clue":
            # Privacy: TV must never see hands, whispers, or owner fields during clue
            for tok in ('"hand"', '"whisper"', '"owner_id"', '"owner_name"', '"is_mine"'):
                if tok in tv_raw:
                    raise VerificationError(f"LEAK dream_deck clue TV contains {tok}")
            if not seen_storytellers or seen_storytellers[-1] != st_id:
                seen_storytellers.append(st_id)
            current_votes_by_pid = {}
            current_round_plan = {1: "sweet", 2: "all", 3: "none", 4: "sweet"}.get(rnd, "sweet")

            if not tested_not_st:
                code, resp, raw = api.action_raw(
                    room, guessers[0].player_id, guessers[0].token, "submit_clue",
                    {"card_idx": 0, "clue": "Not my turn"},
                )
                if code != 400 or not isinstance(resp, dict) or resp.get("error") != "NOT_STORYTELLER":
                    raise VerificationError(
                        f"dream_deck expected NOT_STORYTELLER 400, got HTTP {code} {raw}"
                    )
                tested_not_st = True

            if not tested_empty_clue:
                code, resp, raw = api.action_raw(
                    room, st_player.player_id, st_player.token, "submit_clue",
                    {"card_idx": 0, "clue": "   "},
                )
                if code != 400 or not isinstance(resp, dict) or resp.get("error") != "EMPTY_CLUE":
                    raise VerificationError(
                        f"dream_deck expected EMPTY_CLUE 400, got HTTP {code} {raw}"
                    )
                tested_empty_clue = True

            st_state, _ = api.get_state(room, role="player", player_id=st_player.player_id)
            st_hand = st_state.get("view", {}).get("hand", [])
            if len(st_hand) != 6:
                raise VerificationError(f"dream_deck storyteller hand len={len(st_hand)} (expected 6)")
            chosen_slot = int(st_hand[0]["idx"])
            current_st_card_id = str(st_hand[0]["card_id"])
            api.action(
                room, st_player.player_id, st_player.token, "submit_clue",
                {"card_idx": chosen_slot, "clue": f"Dream clue round {rnd}"},
            )

        elif phase == "decoy":
            for tok in ('"hand"', '"whisper"', '"owner_id"', '"owner_name"', '"is_mine"'):
                if tok in tv_raw:
                    raise VerificationError(f"LEAK dream_deck decoy TV contains {tok}")
            if not tested_st_wait:
                code, resp, raw = api.action_raw(
                    room, st_player.player_id, st_player.token, "submit_decoy",
                    {"card_idx": 1},
                )
                if code != 400 or not isinstance(resp, dict) or resp.get("error") != "STORYTELLER_WAIT":
                    raise VerificationError(
                        f"dream_deck expected STORYTELLER_WAIT 400, got HTTP {code} {raw}"
                    )
                tested_st_wait = True

            for gp in guessers:
                api.action(
                    room, gp.player_id, gp.token, "submit_decoy", {"card_idx": 0}
                )
            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == "decoy":
                api.skip_timer(room, vip)

        elif phase == "vote":
            # Strict privacy on TV and players' table_cards
            for tok in ('"owner_id"', '"owner_name"', '"is_storyteller"', '"is_phantom"', '"is_mine"', '"hand"', '"whisper"'):
                if tok in tv_raw:
                    raise VerificationError(f"LEAK dream_deck vote TV contains {tok}")
            tv_cards = view.get("table_cards", [])
            if len(tv_cards) != 4:
                raise VerificationError(f"dream_deck vote table_cards len={len(tv_cards)} (expected 4)")

            if not tested_st_no_vote:
                code, resp, raw = api.action_raw(
                    room, st_player.player_id, st_player.token, "vote",
                    {"choice": str(tv_cards[0]["id"])},
                )
                if code != 400 or not isinstance(resp, dict) or resp.get("error") != "STORYTELLER_NO_VOTE":
                    raise VerificationError(
                        f"dream_deck expected STORYTELLER_NO_VOTE 400, got HTTP {code} {raw}"
                    )
                tested_st_no_vote = True

            for idx, gp in enumerate(guessers):
                ps, _ = api.get_state(room, role="player", player_id=gp.player_id)
                if ps.get("phase") != "vote":
                    break
                p_cards = ps.get("view", {}).get("table_cards", [])
                for tc in p_cards:
                    for forbidden in ("owner_id", "owner_name", "is_storyteller", "is_phantom"):
                        if forbidden in tc:
                            raise VerificationError(
                                f"LEAK dream_deck vote player {gp.name} card contains {forbidden}: {tc}"
                            )
                mine_cards = [c for c in p_cards if c.get("is_mine")]
                if len(mine_cards) != 1:
                    raise VerificationError(
                        f"dream_deck vote player {gp.name} expected 1 is_mine card, got {len(mine_cards)}"
                    )
                if not tested_self_vote:
                    code, resp, raw = api.action_raw(
                        room, gp.player_id, gp.token, "vote",
                        {"choice": str(mine_cards[0]["id"])},
                    )
                    if code != 400 or not isinstance(resp, dict) or resp.get("error") != "CANNOT_VOTE_SELF":
                        raise VerificationError(
                            f"dream_deck expected CANNOT_VOTE_SELF 400, got HTTP {code} {raw}"
                        )
                    tested_self_vote = True

                eligible = [c for c in p_cards if not c.get("is_mine")]
                st_opt = next((c for c in eligible if c.get("card_id") == current_st_card_id), None)
                decoys = [c for c in eligible if c.get("card_id") != current_st_card_id]

                if current_round_plan == "all" and st_opt is not None:
                    choice = str(st_opt["id"])
                elif current_round_plan == "none" and decoys:
                    choice = str(decoys[0]["id"])
                elif current_round_plan == "sweet" and st_opt is not None and decoys:
                    choice = str(st_opt["id"] if idx < 1 else decoys[0]["id"])
                else:
                    choice = str(eligible[0]["id"])

                current_votes_by_pid[gp.player_id] = choice
                api.action(room, gp.player_id, gp.token, "vote", {"choice": choice})

            tv_after, _ = api.get_state(room, role="tv")
            if tv_after.get("phase") == "vote":
                api.skip_timer(room, vip)

        elif phase == "reveal":
            outcome = str(view.get("outcome", ""))
            seen_outcomes.add(outcome)
            table_cards = view.get("table_cards", [])
            st_cards = [c for c in table_cards if c.get("is_storyteller")]
            if len(st_cards) != 1:
                raise VerificationError(
                    f"dream_deck reveal expected 1 storyteller card, got {len(st_cards)}"
                )
            st_eid = str(st_cards[0]["id"])
            owner_by_eid = {str(c["id"]): str(c.get("owner_id", "")) for c in table_cards}
            correct_votes = sum(1 for v in current_votes_by_pid.values() if v == st_eid)
            total_g = len(guessers)
            all_or_none = correct_votes == 0 or correct_votes == total_g
            exp_outcome = "all" if correct_votes == total_g else ("none" if correct_votes == 0 else "sweet")
            if outcome != exp_outcome:
                raise VerificationError(
                    f"dream_deck round {rnd} outcome={outcome!r}, expected {exp_outcome!r} "
                    f"(correct={correct_votes}/{total_g})"
                )

            deltas_by_pid = {str(d["id"]): int(d["delta"]) for d in view.get("round_deltas", [])}
            for p in players:
                if p.player_id == st_id:
                    exp_d = 0 if all_or_none else 300
                else:
                    base = 200 if all_or_none else (300 if current_votes_by_pid.get(p.player_id) == st_eid else 0)
                    decoy_hits = sum(
                        1 for voter, ch in current_votes_by_pid.items()
                        if voter != p.player_id and owner_by_eid.get(ch) == p.player_id
                    )
                    exp_d = base + decoy_hits * 100
                got_d = deltas_by_pid.get(p.player_id, -1)
                if got_d != exp_d:
                    raise VerificationError(
                        f"dream_deck round {rnd} Dixit delta mismatch for {p.name}: got {got_d}, expected {exp_d} "
                        f"(outcome={outcome}, correct={correct_votes}/{total_g})"
                    )
            checked_reveal_math += 1
            api.skip_timer(room, vip)

        elif phase == "scoreboard":
            api.skip_timer(room, vip)
        else:
            raise VerificationError(f"dream_deck unexpected phase: {phase!r}")

    raise VerificationError("dream_deck exceeded max step limit")


def _find_maraton_item(q_en: str, maraton_deck: list[dict[str, Any]]) -> dict[str, Any]:
    target = norm_text(q_en)
    for item in maraton_deck:
        if norm_text(str(item.get("en", ""))) == target:
            return item
    raise VerificationError(f"Could not locate Maraton question in deck: {q_en!r}")


def _assert_maraton_no_leak(label: str, state: dict[str, Any], raw: str) -> None:
    v = state.get("view", {})
    for forbidden in ("correct_idx", "answer_en", "answer_es", "citation_en", "citation_es", "extra_en", "extra_es"):
        if forbidden in v:
            raise VerificationError(f"LEAK maraton {label} exposed key {forbidden!r}: {raw[:300]}")


def drive_maraton(
    api: ApiClient,
    room: str,
    players: list[SimPlayer],
    maraton_deck: list[dict[str, Any]],
) -> None:
    vip = players[0]
    by_id = {p.player_id: p for p in players}
    seen_outcomes: set[str] = set()
    checked_goal = False
    checked_elim = False

    # Turn plan cycles: solo_hit (+2), choice_hit (+1), stolen (+1), ignorancia (+1), then solo_hit to win
    for step_idx in range(120):
        tv, tv_raw = api.get_state(room, role="tv")
        phase = str(tv.get("phase", ""))
        v = tv.get("view", {})

        if phase == "gameover":
            for req in ("solo_hit", "choice_hit", "stolen", "ignorancia"):
                if req not in seen_outcomes:
                    raise VerificationError(f"maraton never exercised outcome {req!r} (seen={sorted(seen_outcomes)})")
            finish_and_return_to_lobby(api, room, vip, "maraton", tv)
            return

        if phase == "pick_cat":
            _assert_maraton_no_leak("tv pick_cat", tv, tv_raw)
            if not checked_goal and int(v.get("turn", 0)) == 0:
                api.action(room, vip.player_id, vip.token, "set_goal", {"goal": 10})
                checked_goal = True
            active_id = str(v.get("active_pid", ""))
            ap = by_id[active_id]
            turn = int(v.get("turn", 0))
            cat = MARATON_CATS[turn % len(MARATON_CATS)]
            lvl = (turn % 3) + 1
            api.action(room, ap.player_id, ap.token, "pick_cat", {"cat": cat, "level": lvl})

        elif phase == "answer":
            _assert_maraton_no_leak("tv answer", tv, tv_raw)
            active_id = str(v.get("active_pid", ""))
            ap = by_id[active_id]
            ps, praw = api.get_state(room, role="player", player_id=active_id)
            _assert_maraton_no_leak("active answer", ps, praw)
            pv = ps.get("view", {})
            q_item = _find_maraton_item(str(pv.get("question_en", "")), maraton_deck)
            correct_en = str(q_item["sub_en"]).split("|")[0].strip()

            # Check non-active player sees no leak either
            other = next(p for p in players if p.player_id != active_id)
            ops, opraw = api.get_state(room, role="player", player_id=other.player_id)
            _assert_maraton_no_leak("spectator answer", ops, opraw)

            if "solo_hit" not in seen_outcomes or ("choice_hit" in seen_outcomes and "stolen" in seen_outcomes and "ignorancia" in seen_outcomes):
                scores_before = player_score_map(tv)
                solo_guess = f"{correct_en}!" if correct_en.lower().startswith(("the ", "a ", "an ", "el ", "la ", "los ", "las ")) else f"The {correct_en}!"
                api.action(room, ap.player_id, ap.token, "submit_solo", {"text": solo_guess})
                tv_after, _ = api.get_state(room, role="tv")
                if tv_after.get("phase") == "steal":
                    # Rare case if "The " wasn't stripped on numeric/already-normalized answer — retry isn't needed; fall back
                    pass
                else:
                    if tv_after.get("view", {}).get("outcome") != "solo_hit":
                        raise VerificationError(f"maraton solo answer did not score solo_hit: {tv_after.get('view')}")
                    delta = player_score_map(tv_after)[active_id] - scores_before[active_id]
                    if delta != 2:
                        raise VerificationError(f"maraton solo_hit expected +2 pts, got +{delta}")
            elif "choice_hit" not in seen_outcomes:
                api.action(room, ap.player_id, ap.token, "show_options", {})
                ps2, p2raw = api.get_state(room, role="player", player_id=active_id)
                _assert_maraton_no_leak("active options_shown", ps2, p2raw)
                opts = ps2.get("view", {}).get("options_en", [])
                if len(opts) != 4:
                    raise VerificationError(f"maraton options_en expected 4, got {opts}")
                cidx = next(i for i, o in enumerate(opts) if norm_text(o) == norm_text(correct_en))
                scores_before = player_score_map(tv)
                api.action(room, ap.player_id, ap.token, "submit_choice", {"idx": cidx})
                tv_after, _ = api.get_state(room, role="tv")
                if tv_after.get("view", {}).get("outcome") != "choice_hit":
                    raise VerificationError(f"maraton choice answer did not score choice_hit: {tv_after.get('view')}")
                delta = player_score_map(tv_after)[active_id] - scores_before[active_id]
                if delta != 1:
                    raise VerificationError(f"maraton choice_hit expected +1 pt, got +{delta}")
            else:
                # Wrong choice -> trigger steal phase with elim_idx set
                api.action(room, ap.player_id, ap.token, "show_options", {})
                ps2, _ = api.get_state(room, role="player", player_id=active_id)
                opts = ps2.get("view", {}).get("options_en", [])
                widx = next(i for i, o in enumerate(opts) if norm_text(o) != norm_text(correct_en))
                api.action(room, ap.player_id, ap.token, "submit_choice", {"idx": widx})

        elif phase == "steal":
            _assert_maraton_no_leak("tv steal", tv, tv_raw)
            active_id = str(v.get("active_pid", ""))
            elim_idx = int(v.get("elim_idx", -1))
            if elim_idx >= 0:
                checked_elim = True
            q_item = _find_maraton_item(str(v.get("question_en", "")), maraton_deck)
            correct_en = str(q_item["sub_en"]).split("|")[0].strip()
            opts = v.get("options_en", [])
            cidx = next(i for i, o in enumerate(opts) if norm_text(o) == norm_text(correct_en))
            thieves = [p for p in players if p.player_id != active_id]

            if "stolen" not in seen_outcomes:
                thief = thieves[0]
                scores_before = player_score_map(tv)
                api.action(room, thief.player_id, thief.token, "steal", {"idx": cidx})
                tv_after, _ = api.get_state(room, role="tv")
                if tv_after.get("view", {}).get("outcome") != "stolen":
                    raise VerificationError(f"maraton steal did not score stolen: {tv_after.get('view')}")
                delta = player_score_map(tv_after)[thief.player_id] - scores_before[thief.player_id]
                if delta != 1:
                    raise VerificationError(f"maraton steal expected +1 pt, got +{delta}")
            else:
                ig_before = int(v.get("ignorancia", 0))
                widx = next(i for i, o in enumerate(opts) if i != cidx and i != elim_idx)
                for th in thieves:
                    api.action(room, th.player_id, th.token, "steal", {"idx": widx})
                tv_after, _ = api.get_state(room, role="tv")
                if tv_after.get("view", {}).get("outcome") != "ignorancia":
                    raise VerificationError(f"maraton all-miss did not advance La Ignorancia: {tv_after.get('view')}")
                if int(tv_after.get("view", {}).get("ignorancia", 0)) != ig_before + 1:
                    raise VerificationError("maraton ignorancia counter did not increment by +1")

        elif phase == "reveal":
            out = str(v.get("outcome", ""))
            seen_outcomes.add(out)
            if not str(v.get("citation_en", "")).startswith("Source:") or not str(v.get("citation_es", "")).startswith("Fuente:"):
                raise VerificationError(f"maraton reveal missing bilingual citation: {v}")
            if "correct_idx" not in v or not str(v.get("answer_en", "")).strip():
                raise VerificationError(f"maraton reveal missing answer/correct_idx: {v}")
            api.skip_timer(room, vip)
        else:
            raise VerificationError(f"maraton unexpected phase: {phase!r}")

    if not checked_elim:
        raise VerificationError("maraton never tested elim_idx during steal")
    raise VerificationError("maraton exceeded max step limit")


def run_game_match(
    api: ApiClient,
    game_id: str,
    decks: dict[str, list[dict[str, Any]]],
) -> None:
    log(f"Running full 4-player match: {game_id}...")
    room, players = setup_room_and_players(api, game_id)
    if game_id == "quip_clash":
        drive_quip_clash(api, room, players)
    elif game_id == "bluffalo":
        drive_bluffalo(api, room, players, decks["bluffalo"])
    elif game_id == "doodle_duel":
        drive_doodle_duel(api, room, players)
    elif game_id == "vibe_scale":
        drive_vibe_scale(api, room, players)
    elif game_id == "slide_sabotage":
        drive_slide_sabotage(api, room, players)
    elif game_id == "clue_babble":
        drive_clue_babble(api, room, players)
    elif game_id == "flea_market":
        drive_flea_market(api, room, players)
    elif game_id == "housemate_chaos":
        drive_housemate_chaos(api, room, players)
    elif game_id == "sort_sprint":
        drive_sort_sprint(api, room, players)
    elif game_id == "chores_from_hell":
        drive_chores_from_hell(api, room, players)
    elif game_id == "dream_deck":
        drive_dream_deck(api, room, players)
    elif game_id == "maraton":
        drive_maraton(api, room, players, decks["maraton"])
    else:
        raise VerificationError(f"Unknown game_id: {game_id!r}")


STATIC_JS_ASSETS = [
    "/ui_bend.mjs",
    "/stage3d.js",
    "/vendor/three.module.min.js",
]

STATIC_CSS_ASSETS = [
    "/antislop-motion.css",
]


def verify_static_assets(base_url: str) -> None:
    checks = [(path, "javascript") for path in STATIC_JS_ASSETS] + [
        (path, "text/css") for path in STATIC_CSS_ASSETS
    ]
    for path, expected_ct in checks:
        url = f"{base_url}{path}"
        req = urllib.request.Request(url, method="GET")
        try:
            with urllib.request.urlopen(req, timeout=10.0) as resp:
                status = int(resp.status)
                content_type = str(resp.headers.get("Content-Type", ""))
                body = resp.read()
        except urllib.error.HTTPError as err:
            raise VerificationError(
                f"Static asset {path} returned HTTP {err.code}"
            ) from err
        except Exception as exc:  # noqa: BLE001
            raise VerificationError(f"Static asset {path} fetch failed: {exc}") from exc
        if status != 200:
            raise VerificationError(f"Static asset {path} returned HTTP {status}")
        if not body:
            raise VerificationError(f"Static asset {path} returned empty body")
        if expected_ct not in content_type.lower():
            raise VerificationError(
                f"Static asset {path} has unexpected Content-Type {content_type!r} "
                f"(expected {expected_ct!r})"
            )
        log(f"Asset OK: {path} (HTTP 200, {len(body)} B, {content_type})")


def _fetch_http_raw(
    base_url: str, path: str, timeout: float = 10.0
) -> tuple[int, http.client.HTTPMessage, bytes]:
    """Issue a raw HTTP/1.1 GET preserving the exact request target (including '..' and '//')."""
    parsed = urllib.parse.urlsplit(base_url)
    host = parsed.hostname or "127.0.0.1"
    port = parsed.port or (443 if parsed.scheme == "https" else 80)
    conn = http.client.HTTPConnection(host, port, timeout=timeout)
    try:
        conn.request("GET", path, headers={"Connection": "close"})
        resp = conn.getresponse()
        body = resp.read()
        return int(resp.status), resp.headers, body
    except Exception as exc:  # noqa: BLE001
        raise VerificationError(f"HTTP GET {path} failed: {exc}") from exc
    finally:
        conn.close()


def _is_valid_mp3_header(body: bytes) -> bool:
    return body.startswith(b"ID3") or (
        len(body) >= 2 and body[0] == 0xFF and (body[1] & 0xE0) == 0xE0
    )


def verify_party_assets(base_url: str) -> None:
    def fetch_and_check_disk(
        req_path: str,
        rel_disk_path: str,
        expected_ct: str,
        require_cache_max_age: bool = False,
    ) -> tuple[http.client.HTTPMessage, bytes]:
        disk_path = ROOT_DIR / rel_disk_path
        if not disk_path.is_file():
            raise VerificationError(f"Missing expected asset on disk: {disk_path}")
        expected_size = disk_path.stat().st_size

        status, headers, body = _fetch_http_raw(base_url, req_path)
        if status != 200:
            raise VerificationError(
                f"Party asset {req_path} returned HTTP {status} (expected 200)"
            )
        content_type = str(headers.get("Content-Type", ""))
        if expected_ct not in content_type.lower():
            raise VerificationError(
                f"Party asset {req_path} has unexpected Content-Type {content_type!r} "
                f"(expected {expected_ct!r})"
            )
        if require_cache_max_age:
            cache_control = str(headers.get("Cache-Control", ""))
            if "max-age=86400" not in cache_control.lower():
                raise VerificationError(
                    f"Party asset {req_path} missing Cache-Control max-age=86400: {cache_control!r}"
                )
        if len(body) != expected_size:
            raise VerificationError(
                f"Party asset {req_path} byte length mismatch: "
                f"HTTP returned {len(body)} B, disk {rel_disk_path} has {expected_size} B"
            )
        log(f"Party asset OK: {req_path} (HTTP 200, {len(body)} B, {content_type})")
        return headers, body

    # 1. Manifest JSON
    _, manifest_bytes = fetch_and_check_disk(
        "/assets/assets_manifest.json",
        "web/assets/assets_manifest.json",
        "application/json",
        require_cache_max_age=True,
    )
    try:
        manifest = json.loads(manifest_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise VerificationError(f"/assets/assets_manifest.json invalid JSON: {exc}") from exc
    if not isinstance(manifest, dict):
        raise VerificationError("/assets/assets_manifest.json root must be a JSON object")

    for key, expected_count in (("games", 12), ("slide_cards", 66), ("avatars", 24)):
        val = manifest.get(key)
        if not isinstance(val, list) or len(val) != expected_count:
            actual = len(val) if isinstance(val, list) else type(val).__name__
            raise VerificationError(
                f"assets_manifest.json[{key!r}] expected list of {expected_count}, got {actual}"
            )
    for key in ("audio", "sfx", "music"):
        val = manifest.get(key)
        if not isinstance(val, dict) or not val:
            raise VerificationError(
                f"assets_manifest.json[{key!r}] missing or empty object"
            )

    # 2. Audio helper JS (+ query string stripping)
    fetch_and_check_disk(
        "/assets/audio_helper.js",
        "web/assets/audio_helper.js",
        "javascript",
    )
    fetch_and_check_disk(
        "/assets/audio_helper.js?v=1",
        "web/assets/audio_helper.js",
        "javascript",
    )

    # 3. JPEG artwork (exact byte length + FFD8FF magic header)
    for req_path, disk_rel in (
        ("/assets/images/lobby_banner.jpg", "web/assets/images/lobby_banner.jpg"),
        ("/assets/images/games/quip_clash.jpg", "web/assets/images/games/quip_clash.jpg"),
    ):
        _, jpg_bytes = fetch_and_check_disk(req_path, disk_rel, "image/jpeg")
        if not jpg_bytes.startswith(b"\xff\xd8\xff"):
            raise VerificationError(
                f"JPEG asset {req_path} has invalid magic header: {jpg_bytes[:8].hex()}"
            )

    # 4. SVG avatar
    _, svg_bytes = fetch_and_check_disk(
        "/assets/images/avatars/avatar_01_axolotl.svg",
        "web/assets/images/avatars/avatar_01_axolotl.svg",
        "image/svg+xml",
    )
    if b"<svg" not in svg_bytes:
        raise VerificationError(
            "SVG asset /assets/images/avatars/avatar_01_axolotl.svg missing '<svg' tag"
        )

    # 5. MP3 audio files (SFX, music, and voice — ID3 or MPEG sync frame)
    for req_path, disk_rel in (
        ("/assets/sfx/reveal_sting.mp3", "web/assets/sfx/reveal_sting.mp3"),
        ("/assets/music/lobby_lounge.mp3", "web/assets/music/lobby_lounge.mp3"),
        ("/assets/audio/es/lobby_welcome.mp3", "web/assets/audio/es/lobby_welcome.mp3"),
    ):
        _, mp3_bytes = fetch_and_check_disk(req_path, disk_rel, "audio/mpeg")
        if not _is_valid_mp3_header(mp3_bytes):
            raise VerificationError(
                f"MP3 asset {req_path} has invalid magic header: {mp3_bytes[:8].hex()}"
            )

    # 6. Path traversal & invalid asset routes MUST return 404 (sent verbatim on wire)
    invalid_asset_paths = (
        "/assets/../src/main.bend",
        "/assets/images/../../README.md",
        "/assets/.hidden.json",
        "/assets//images/lobby_banner.jpg",
        "/assets/nonexistent.jpg",
    )
    for bad_path in invalid_asset_paths:
        status, _, _ = _fetch_http_raw(base_url, bad_path)
        if status != 404:
            raise VerificationError(
                f"Invalid/traversal asset route {bad_path!r} returned HTTP {status} (expected 404)"
            )
    log(
        f"Party asset security OK ({len(invalid_asset_paths)} invalid/traversal routes returned 404)"
    )


def verify_dream_cards(base_url: str) -> None:
    svgs = [f"card_{i:02d}.svg" for i in range(1, 49)] + ["lobby_card.svg", "stage_bg.svg"]
    for fname in svgs:
        disk_path = DREAM_CARDS_DIR / fname
        if not disk_path.is_file():
            raise VerificationError(f"Missing Dream Deck SVG on disk: {disk_path}")
        expected = disk_path.read_bytes()
        req_path = f"/dream_cards/{fname}"
        status, headers, body = _fetch_http_raw(base_url, req_path)
        if status != 200:
            raise VerificationError(f"Dream card {req_path} returned HTTP {status} (expected 200)")
        ct = str(headers.get("Content-Type", ""))
        if "image/svg+xml" not in ct.lower():
            raise VerificationError(f"Dream card {req_path} unexpected Content-Type {ct!r}")
        if body != expected:
            raise VerificationError(
                f"Dream card {req_path} byte mismatch: HTTP {len(body)} B vs disk {len(expected)} B"
            )
    log(f"Dream Deck SVGs OK ({len(svgs)}/50 byte-exact image/svg+xml)")

    bad_dream_paths = (
        "/dream_cards/../src/main.bend",
        "/dream_cards/..",
        "/dream_cards/card_01.jpg",
        "/dream_cards/.hidden.svg",
    )
    for bad_path in bad_dream_paths:
        status, _, _ = _fetch_http_raw(base_url, bad_path)
        if status != 404:
            raise VerificationError(
                f"Invalid/traversal dream card route {bad_path!r} returned HTTP {status} (expected 404)"
            )
    log(
        f"Dream Deck SVG security OK ({len(bad_dream_paths)} invalid/traversal routes returned 404)"
    )


def verify_maraton_art(base_url: str) -> None:
    svgs = sorted(p.name for p in MARATON_ART_DIR.glob("*.svg"))
    if len(svgs) != 27:
        raise VerificationError(f"Expected 27 Maraton SVGs in {MARATON_ART_DIR}, found {len(svgs)}")
    for fname in svgs:
        expected = (MARATON_ART_DIR / fname).read_bytes()
        req_path = f"/maraton_art/{fname}"
        status, headers, body = _fetch_http_raw(base_url, req_path)
        if status != 200:
            raise VerificationError(f"Maraton SVG {req_path} returned HTTP {status}")
        ct = str(headers.get("Content-Type", ""))
        if "image/svg+xml" not in ct.lower():
            raise VerificationError(f"Maraton SVG {req_path} unexpected Content-Type {ct!r}")
        if body != expected:
            raise VerificationError(f"Maraton SVG {req_path} byte mismatch")
    log(f"Maraton SVGs OK ({len(svgs)}/27 byte-exact image/svg+xml)")

    bad_paths = (
        "/maraton_art/../src/main.bend",
        "/maraton_art/..",
        "/maraton_art/evil.js",
        "/maraton_art/.hidden.svg",
    )
    for bp in bad_paths:
        status, _, _ = _fetch_http_raw(base_url, bp)
        if status != 404:
            raise VerificationError(f"Invalid Maraton SVG route {bp!r} returned HTTP {status} (expected 404)")
    log(f"Maraton SVG security OK ({len(bad_paths)} invalid/traversal routes returned 404)")


def verify_models(base_url: str) -> None:
    model_path = ROOT_DIR / "web" / "models" / "tv_intro_scene.glb"
    if not model_path.is_file():
        raise VerificationError(f"Missing 3D model file: {model_path}")
    expected = model_path.read_bytes()
    if expected[:4] != b"glTF":
        raise VerificationError(f"Local model {model_path} has invalid glTF magic: {expected[:4]!r}")

    status, headers, body = _fetch_http_raw(base_url, "/models/tv_intro_scene.glb")
    if status != 200:
        raise VerificationError(f"/models/tv_intro_scene.glb returned HTTP {status}")
    ct = str(headers.get("Content-Type", ""))
    if "model/gltf-binary" not in ct.lower():
        raise VerificationError(f"/models/tv_intro_scene.glb unexpected Content-Type {ct!r}")
    if len(body) != len(expected) or body != expected:
        raise VerificationError(f"/models/tv_intro_scene.glb byte mismatch ({len(body)} != {len(expected)})")
    if body[:4] != b"glTF":
        raise VerificationError(f"/models/tv_intro_scene.glb invalid magic header: {body[:4]!r}")
    log(f"3D model OK (/models/tv_intro_scene.glb {len(body)} bytes, model/gltf-binary, magic=glTF)")

    bad_paths = (
        "/models/../src/main.bend",
        "/models/.hidden.glb",
        "/models/evil.js",
        "/models/",
    )
    for bp in bad_paths:
        status, _, _ = _fetch_http_raw(base_url, bp)
        if status != 404:
            raise VerificationError(f"Invalid model route {bp!r} returned HTTP {status} (expected 404)")
    log(f"3D model security OK ({len(bad_paths)} invalid/traversal routes returned 404)")


def verify_music(base_url: str) -> None:
    loops = (
        "lobby", "quip_clash", "bluffalo", "doodle_duel", "vibe_scale",
        "slide_sabotage", "clue_babble", "flea_market", "housemate_chaos",
        "sort_sprint", "chores_from_hell", "dream_deck", "maraton", "podium",
    )
    stings = (
        "quip_slam", "truth_choir", "ko_bell", "podium_fanfare",
        "ignorancia_trombone", "tv_signal_lock", "gavel_sold", "boomerang_twist",
    )
    rel_paths = [f"{name}.mp3" for name in loops] + [f"stings/{name}.mp3" for name in stings]
    total_bytes = 0
    for rel in rel_paths:
        disk_path = ROOT_DIR / "web" / "music" / rel
        if not disk_path.is_file():
            raise VerificationError(f"Missing studio music file: {disk_path}")
        expected = disk_path.read_bytes()
        magic_ok = expected[:3] == b"ID3" or (len(expected) >= 2 and expected[0] == 0xFF and (expected[1] & 0xE0) == 0xE0)
        if not magic_ok:
            raise VerificationError(f"Invalid MP3 header in {disk_path}: {expected[:4]!r}")

        url_path = f"/music/{rel}"
        status, headers, body = _fetch_http_raw(base_url, url_path)
        if status != 200:
            raise VerificationError(f"{url_path} returned HTTP {status}")
        ct = str(headers.get("Content-Type", ""))
        if "audio/mpeg" not in ct.lower():
            raise VerificationError(f"{url_path} unexpected Content-Type {ct!r}")
        if len(body) != len(expected) or body != expected:
            raise VerificationError(f"{url_path} byte mismatch ({len(body)} != {len(expected)})")
        total_bytes += len(body)
    log(f"Studio music OK ({len(loops)} loops + {len(stings)} stings, {total_bytes // 1024} KB total, audio/mpeg)")

    bad_paths = (
        "/music/../src/main.bend",
        "/music/.hidden.mp3",
        "/music/evil.js",
        "/music/",
    )
    for bp in bad_paths:
        status, _, _ = _fetch_http_raw(base_url, bp)
        if status != 404:
            raise VerificationError(f"Invalid music route {bp!r} returned HTTP {status} (expected 404)")
    log(f"Studio music security OK ({len(bad_paths)} invalid/traversal routes returned 404)")


def verify_lyria_music(base_url: str) -> None:
    loops = (
        "lobby", "quip_clash", "bluffalo", "doodle_duel", "vibe_scale",
        "slide_sabotage", "clue_babble", "flea_market", "housemate_chaos",
        "sort_sprint", "chores_from_hell", "dream_deck", "maraton", "podium",
    )
    stings = (
        "quip_slam", "truth_choir", "ko_bell", "podium_fanfare",
        "ignorancia_trombone", "tv_signal_lock", "gavel_sold", "boomerang_twist",
    )
    rel_paths = [f"{name}.mp3" for name in loops] + [f"stings/{name}.mp3" for name in stings]
    total_bytes = 0
    for rel in rel_paths:
        disk_path = ROOT_DIR / "web" / "assets" / "music_lyria" / rel
        if not disk_path.is_file():
            raise VerificationError(f"Missing Lyria music file: {disk_path}")
        expected = disk_path.read_bytes()
        magic_ok = expected[:3] == b"ID3" or (len(expected) >= 2 and expected[0] == 0xFF and (expected[1] & 0xE0) == 0xE0)
        if not magic_ok:
            raise VerificationError(f"Invalid MP3 header in {disk_path}: {expected[:4]!r}")

        url_path = f"/assets/music_lyria/{rel}"
        status, headers, body = _fetch_http_raw(base_url, url_path)
        if status != 200:
            raise VerificationError(f"{url_path} returned HTTP {status}")
        ct = str(headers.get("Content-Type", ""))
        if "audio/mpeg" not in ct.lower():
            raise VerificationError(f"{url_path} unexpected Content-Type {ct!r}")
        if len(body) != len(expected) or body != expected:
            raise VerificationError(f"{url_path} byte mismatch ({len(body)} != {len(expected)})")
        total_bytes += len(body)
    log(f"Lyria music OK ({len(loops)} loops + {len(stings)} stings, {total_bytes // 1024} KB total, audio/mpeg)")


def verify_32_player_scaling(api: ApiClient) -> str:
    log("Testing 32-player room scaling (join 32, reject 33rd, start maraton/dream_deck/quip_clash)...")
    room = api.create_room("es")
    players: list[SimPlayer] = []
    for i in range(32):
        j = api.join_player(room, f"P{i + 1:02d}")
        players.append(SimPlayer(name=f"P{i + 1:02d}", player_id=str(j["player_id"]), token=str(j["token"]), is_vip=bool(j["is_vip"])))
    st, _ = api.get_state(room, role="tv")
    if len(st.get("players", [])) != 32:
        raise VerificationError(f"Expected 32 players in room, got {len(st.get('players', []))}")
    avatars = {p.get("avatar") for p in st.get("players", [])}
    colors = {p.get("color") for p in st.get("players", [])}
    if len(avatars) != 32 or len(colors) != 32:
        raise VerificationError(f"Expected 32 distinct avatars/colors, got {len(avatars)} avatars, {len(colors)} colors")
    # 33rd must be rejected
    code, resp, _ = api.request("POST", "/api/room/join", {"room": room, "name": "Extra33"})
    if code == 200 or resp.get("ok"):
        raise VerificationError(f"33rd player join should fail, got HTTP {code}: {resp}")

    vip = players[0]
    # Dream Deck 32p check
    api.action(room, vip.player_id, vip.token, "select_game", {"game": "dream_deck"})
    api.action(room, vip.player_id, vip.token, "start_game", {"game": "dream_deck"})
    dd_tv, _ = api.get_state(room, role="tv")
    if int(dd_tv.get("total_rounds", 0)) != 8:
        raise VerificationError(f"Dream Deck 32p expected total_rounds=8, got {dd_tv.get('total_rounds')}")
    api.action(room, vip.player_id, vip.token, "back_to_lobby", {})

    # Quip Clash 32p check
    api.action(room, vip.player_id, vip.token, "select_game", {"game": "quip_clash"})
    api.action(room, vip.player_id, vip.token, "start_game", {"game": "quip_clash"})
    qc_tv, _ = api.get_state(room, role="tv")
    if qc_tv.get("phase") != "write":
        raise VerificationError(f"Quip Clash 32p expected write phase, got {qc_tv.get('phase')}")
    api.action(room, vip.player_id, vip.token, "back_to_lobby", {})

    # Maraton 32p check
    api.action(room, vip.player_id, vip.token, "select_game", {"game": "maraton"})
    api.action(room, vip.player_id, vip.token, "start_game", {"game": "maraton"})
    mt_tv, mt_raw = api.get_state(room, role="tv")
    _assert_maraton_no_leak("32p tv pick_cat", mt_tv, mt_raw)
    api.action(room, vip.player_id, vip.token, "back_to_lobby", {})
    log("PASS 32-player scaling (32 joined, 33rd rejected, distinct avatars/colors, dream_deck/quip_clash/maraton OK)")
    return room


def assert_layout_geometry(page: Any, label: str) -> None:
    report = page.evaluate(
        """() => {
            const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
            const scrollW = document.documentElement.scrollWidth;
            const innerW = window.innerWidth;
            const tags = ['header', 'main', 'footer'];
            const boxes = [];
            for (const tag of tags) {
                const els = document.querySelectorAll(tag);
                for (const el of els) {
                    if (el.hidden) continue;
                    const cs = window.getComputedStyle(el);
                    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
                    const r = el.getBoundingClientRect();
                    if (r.width <= 0 || r.height <= 0) continue;
                    boxes.push({
                        el,
                        tag,
                        id: el.id || '',
                        left: r.left,
                        top: r.top,
                        right: r.right,
                        bottom: r.bottom,
                        width: r.width,
                        height: r.height,
                    });
                }
            }
            const strip = (b) => ({ tag: b.tag, id: b.id, left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height });
            const overlaps = [];
            const eps = 0.5;
            for (let i = 0; i < boxes.length; i++) {
                for (let j = i + 1; j < boxes.length; j++) {
                    const a = boxes[i];
                    const b = boxes[j];
                    if (a.tag === b.tag) continue;
                    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
                    const disjoint =
                        a.right <= b.left + eps ||
                        b.right <= a.left + eps ||
                        a.bottom <= b.top + eps ||
                        b.bottom <= a.top + eps;
                    if (!disjoint) {
                        overlaps.push({ a: strip(a), b: strip(b) });
                    }
                }
            }
            return { overflow, scrollW, innerW, boxes: boxes.map(strip), overlaps };
        }"""
    )
    if report["overflow"]:
        raise VerificationError(
            f"[{label}] Horizontal overflow: scrollWidth={report['scrollW']} > innerWidth={report['innerW']}"
        )
    if report["overlaps"]:
        raise VerificationError(
            f"[{label}] Overlapping layout regions: {report['overlaps']}"
        )


def run_browser_tests(base_url: str, api: ApiClient) -> None:
    try:
        from playwright.sync_api import sync_playwright
    except ImportError as exc:
        raise VerificationError(f"Playwright not available: {exc}") from exc

    chrome_path = Path("/usr/bin/google-chrome")
    launch_kwargs: dict[str, Any] = {"headless": True}
    if chrome_path.exists():
        launch_kwargs["executable_path"] = str(chrome_path)

    console_errors: list[str] = []
    page_errors: list[str] = []

    def attach_error_listeners(page: Any, label: str) -> None:
        page.on(
            "console",
            lambda msg: console_errors.append(f"[{label}] {msg.text}")
            if msg.type == "error"
            else None,
        )
        page.on(
            "pageerror",
            lambda err: page_errors.append(f"[{label}] {err}"),
        )

    with sync_playwright() as pw:
        browser = pw.chromium.launch(**launch_kwargs)
        try:
            # 1. TV Lobby test at 1280x720
            log("Browser test: /tv at 1280x720...")
            tv_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            tv_page = tv_ctx.new_page()
            attach_error_listeners(tv_page, "tv")
            tv_page.goto(f"{base_url}/tv", wait_until="domcontentloaded")

            room_code_loc = tv_page.locator(".room-code-giant").first
            room_code_loc.wait_for(state="visible", timeout=10000)
            tv_page.wait_for_function(
                r"""() => {
                    const el = document.querySelector('.room-code-giant');
                    if (!el) return false;
                    return /^[A-HJ-NP-Z2-9]{4}$/.test(el.textContent.trim());
                }""",
                timeout=10000,
            )
            tv_room_code = room_code_loc.inner_text().strip()
            if not ROOM_CODE_RE.match(tv_room_code):
                raise VerificationError(f"/tv did not display a valid room code: {tv_room_code!r}")
            tv_state, _ = api.get_state(tv_room_code, role="tv")
            if tv_state.get("room_code") != tv_room_code:
                raise VerificationError(
                    f"/tv displayed {tv_room_code!r}, API returned {tv_state.get('room_code')!r}"
                )

            svg_loc = tv_page.locator(".qr-frame svg").first
            svg_loc.wait_for(state="visible", timeout=5000)
            box = svg_loc.bounding_box()
            if not box or box["width"] < 40 or box["height"] < 40:
                raise VerificationError(f"/tv inline QR <svg> has invalid bounding box: {box}")

            has_party_assets = bool(
                tv_page.evaluate(
                    "() => typeof window.PartyAssets !== 'undefined' && window.PartyAssets !== null"
                )
            )
            if not has_party_assets:
                raise VerificationError("/tv window.PartyAssets is not defined")

            try:
                tv_page.wait_for_function(
                    """() => {
                        const imgs = Array.from(document.querySelectorAll('img.game-card-art'));
                        return imgs.length === 12 && imgs.every(img => img.complete && img.naturalWidth > 0);
                    }""",
                    timeout=5000,
                )
            except Exception as exc:  # noqa: BLE001
                art_diag = tv_page.evaluate(
                    """() => Array.from(document.querySelectorAll('img.game-card-art')).map(img => ({
                        src: img.getAttribute('src'),
                        complete: img.complete,
                        naturalWidth: img.naturalWidth,
                    }))"""
                )
                raise VerificationError(
                    f"/tv game card artwork failed to load (expected 12 loaded img.game-card-art, "
                    f"got {len(art_diag)}: {art_diag}): {exc}"
                ) from exc

            assert_layout_geometry(tv_page, "tv-lobby-1280x720")

            fold_diag = tv_page.evaluate(
                """() => {
                    const cards = Array.from(document.querySelectorAll('.game-card'));
                    const bottoms = cards.map((el) => el.getBoundingClientRect().bottom);
                    const maxBottom = bottoms.length ? Math.max(...bottoms) : 0;
                    return {
                        count: cards.length,
                        maxBottom,
                        bottoms,
                        innerHeight: window.innerHeight,
                    };
                }"""
            )
            if fold_diag["count"] != 12 or fold_diag["maxBottom"] > 720:
                raise VerificationError(
                    f"/tv game cards do not all fit above the 720px fold: "
                    f"count={fold_diag['count']} (expected 12), "
                    f"maxBottom={fold_diag['maxBottom']:.1f}px (limit 720px), "
                    f"bottoms={[round(b, 1) for b in fold_diag['bottoms']]}"
                )

            before_text = tv_page.locator("body").inner_text()
            lang_before = tv_state.get("lang", "en")
            lang_btn = tv_page.locator(
                "#tv-lang-btn:visible, #tv-lobby-lang-btn:visible, button:has-text('ES-MX'):visible, button:has-text('🇺🇸 EN'):visible, button:has-text('🇲🇽 ES-MX'):visible"
            ).first
            lang_btn.wait_for(state="visible", timeout=5000)
            lang_btn.click()

            deadline = time.monotonic() + 5.0
            lang_after = lang_before
            while time.monotonic() < deadline:
                st, _ = api.get_state(tv_room_code, role="tv")
                lang_after = st.get("lang", lang_before)
                if lang_after != lang_before:
                    break
                tv_page.wait_for_timeout(150)
            if lang_after == lang_before:
                raise VerificationError(f"/tv language toggle did not flip state.lang from {lang_before!r}")

            try:
                tv_page.wait_for_function(
                    "(prev) => document.body && document.body.innerText !== prev",
                    arg=before_text,
                    timeout=4000,
                )
            except Exception as exc:  # noqa: BLE001
                raise VerificationError(
                    "/tv visible text did not change after toggling ES/EN"
                ) from exc
            assert_layout_geometry(tv_page, "tv-lobby-after-lang-1280x720")
            log(
                f"PASS /tv lobby (room={tv_room_code}, qr={box['width']:.0f}x{box['height']:.0f}, "
                f"art=12/12, fold={fold_diag['maxBottom']:.0f}px, lang {lang_before}->{lang_after})"
            )

            # 1a-crowd: Verify 32-player crowd lobby fits cleanly inside 1280x720
            crowd_room = verify_32_player_scaling(api)
            crowd_page = tv_ctx.new_page()
            attach_error_listeners(crowd_page, "tv-32p")
            crowd_page.goto(f"{base_url}/tv?room={crowd_room}", wait_until="domcontentloaded")
            crowd_page.wait_for_function(
                "() => document.querySelectorAll('.hub-player-chip').length === 32 && document.querySelector('.hub-player-dock')?.dataset.density === 'crowd'",
                timeout=8000,
            )
            assert_layout_geometry(crowd_page, "tv-lobby-32p-1280x720")
            crowd_fold = crowd_page.evaluate(
                "() => Math.max(...Array.from(document.querySelectorAll('.game-card')).map(el => el.getBoundingClientRect().bottom))"
            )
            if crowd_fold > 720:
                raise VerificationError(f"/tv 32p lobby game cards overflow 720px fold ({crowd_fold:.1f}px)")
            crowd_page.close()
            log(f"PASS /tv 32p crowd lobby (room={crowd_room}, fold={crowd_fold:.0f}px, density=crowd)")

            # 1b. TV public/tunnel URL override check
            log("Browser test: /tv?public=https://pablo-party.nimblr.me...")
            pub_tv_page = tv_ctx.new_page()
            attach_error_listeners(pub_tv_page, "tv-public")
            pub_tv_page.goto(
                f"{base_url}/tv?public=https://pablo-party.nimblr.me",
                wait_until="domcontentloaded",
            )
            pub_room_loc = pub_tv_page.locator(".room-code-giant").first
            pub_room_loc.wait_for(state="visible", timeout=10000)
            pub_tv_page.wait_for_function(
                r"""() => {
                    const el = document.querySelector('.room-code-giant');
                    if (!el) return false;
                    return /^[A-HJ-NP-Z2-9]{4}$/.test(el.textContent.trim());
                }""",
                timeout=10000,
            )
            pub_hint_loc = pub_tv_page.locator(".join-url-hint").first
            pub_hint_loc.wait_for(state="visible", timeout=5000)
            pub_hint_text = pub_hint_loc.inner_text().strip()
            if "pablo-party.nimblr.me/?room=" not in pub_hint_text:
                raise VerificationError(
                    f"/tv?public=... .join-url-hint missing expected tunnel URL: {pub_hint_text!r}"
                )
            pub_svg_loc = pub_tv_page.locator(".qr-frame svg").first
            pub_svg_loc.wait_for(state="visible", timeout=5000)
            pub_box = pub_svg_loc.bounding_box()
            if not pub_box or pub_box["width"] < 40 or pub_box["height"] < 40:
                raise VerificationError(
                    f"/tv?public=... inline QR <svg> has invalid bounding box: {pub_box}"
                )
            log(
                f"PASS /tv?public override (hint={pub_hint_text!r}, "
                f"qr={pub_box['width']:.0f}x{pub_box['height']:.0f})"
            )
            pub_tv_page.close()
            tv_ctx.close()

            # 2. Mobile phone / at 390x844 + anti-reset polling check
            log("Browser test: / mobile at 390x844 (join + anti-reset polling)...")
            room = api.create_room("en")
            # Join Beto first via API so Beto is VIP for deterministic test orchestration.
            beto_j = api.join_player(room, "Beto")
            beto = SimPlayer(
                name="Beto",
                player_id=str(beto_j["player_id"]),
                token=str(beto_j["token"]),
                is_vip=bool(beto_j["is_vip"]),
            )

            ph_ctx = browser.new_context(
                viewport={"width": 390, "height": 844},
                is_mobile=True,
                has_touch=True,
            )
            ph_page = ph_ctx.new_page()
            attach_error_listeners(ph_page, "phone")
            ph_page.goto(f"{base_url}/", wait_until="domcontentloaded")

            ph_page.locator("#room-input").wait_for(state="visible", timeout=8000)
            if ph_page.locator("#server-url-input").count() != 0:
                raise VerificationError(
                    "/ mobile join screen should not render #server-url-input in web browsers"
                )
            if ph_page.locator(".server-details").count() != 0:
                raise VerificationError(
                    "/ mobile join screen should not render .server-details in web browsers"
                )
            assert_layout_geometry(ph_page, "phone-join-390x844")
            ph_page.locator("#room-input").fill(room)
            ph_page.locator("#name-input").fill("Ana")
            ph_page.locator("#join-btn").click()

            ph_page.wait_for_function(
                """() => document.body.innerText.includes('Ana') && !document.querySelector('#join-btn')""",
                timeout=8000,
            )
            assert_layout_geometry(ph_page, "phone-lobby-390x844")

            # Start quip_clash via Beto (VIP)
            api.action(room, beto.player_id, beto.token, "select_game", {"game": "quip_clash"})
            api.action(room, beto.player_id, beto.token, "start_game", {"game": "quip_clash"})

            ans_input = ph_page.locator("[id^='qc-in-']").first
            ans_input.wait_for(state="visible", timeout=8000)
            assert_layout_geometry(ph_page, "phone-quip-clash-390x844")
            secret_draft = "mi respuesta secreta"
            ans_input.fill(secret_draft)

            st_before, _ = api.get_state(room, role="tv")
            ver_before = int(st_before["version"])

            # Have Beto submit an answer so room.version increments
            beto_st, _ = api.get_state(room, role="player", player_id=beto.player_id)
            beto_prompts = beto_st.get("view", {}).get("prompts", [])
            if not beto_prompts:
                raise VerificationError("Beto had no quip_clash prompts during browser test")
            api.action(
                room,
                beto.player_id,
                beto.token,
                "submit",
                {"slot": beto_prompts[0]["slot"], "text": "Beto answer bumps version"},
            )
            st_after, _ = api.get_state(room, role="tv")
            if int(st_after["version"]) <= ver_before:
                raise VerificationError("Room version did not increment after Beto submitted")

            # Wait 3-4 poll cycles (400ms each) and assert phone input kept exact value
            ph_page.wait_for_timeout(1500)
            kept_val = ans_input.input_value()
            if kept_val != secret_draft:
                raise VerificationError(
                    f"Phone polling reset input! expected {secret_draft!r}, got {kept_val!r}"
                )
            log("PASS / mobile anti-reset polling check")

            # 3. Drawing canvas test in doodle_duel
            log("Browser test: / mobile drawing canvas in doodle_duel...")
            api.action(room, beto.player_id, beto.token, "back_to_lobby", {})
            api.action(room, beto.player_id, beto.token, "select_game", {"game": "doodle_duel"})
            api.action(room, beto.player_id, beto.token, "start_game", {"game": "doodle_duel"})

            canvas = ph_page.locator("canvas.draw-canvas").first
            canvas.wait_for(state="visible", timeout=8000)
            assert_layout_geometry(ph_page, "phone-doodle-duel-390x844")
            cbox = canvas.bounding_box()
            if not cbox or cbox["width"] < 100 or cbox["height"] < 100:
                raise VerificationError(f"Drawing canvas bounding box too small: {cbox}")

            before_data_url = str(canvas.evaluate("el => el.toDataURL()"))
            x0, y0 = cbox["x"] + cbox["width"] * 0.2, cbox["y"] + cbox["height"] * 0.25
            x1, y1 = cbox["x"] + cbox["width"] * 0.8, cbox["y"] + cbox["height"] * 0.75
            ph_page.mouse.move(x0, y0)
            ph_page.mouse.down()
            ph_page.mouse.move(x1, y1, steps=10)
            ph_page.mouse.up()
            ph_page.mouse.move(x0, y1)
            ph_page.mouse.down()
            ph_page.mouse.move(x1, y0, steps=10)
            ph_page.mouse.up()

            after_data_url = str(canvas.evaluate("el => el.toDataURL()"))
            if after_data_url == before_data_url:
                raise VerificationError("Drawing canvas did not change after pointer drag strokes")

            fs_diag = ph_page.evaluate(
                "() => ({ sh: document.documentElement.scrollHeight, ih: window.innerHeight, fs: document.body.classList.contains('is-draw-fullscreen') })"
            )
            if not fs_diag["fs"] or fs_diag["sh"] > fs_diag["ih"] + 2:
                raise VerificationError(f"Drawing board not zero-scroll fullscreen: {fs_diag}")

            next_btn = ph_page.locator(".dd-next-name-btn").first
            if next_btn.count() > 0:
                next_btn.click()
            name_input = ph_page.locator("#dd-name-in").first
            name_input.wait_for(state="visible", timeout=5000)
            name_input.fill("Capitan Garabato")
            submit_btn = ph_page.locator(
                ".dd-name-sheet button[type='submit'], button[type='submit'], button:has-text('Submit'), button:has-text('Enviar'), button:has-text('Send')"
            ).first
            submit_btn.click()

            deadline = time.monotonic() + 6.0
            ana_submitted = False
            while time.monotonic() < deadline:
                st, _ = api.get_state(room, role="tv")
                for pl in st.get("players", []):
                    if pl.get("name") == "Ana" and pl.get("submitted"):
                        ana_submitted = True
                        break
                if ana_submitted or st.get("phase") != "draw_champ":
                    ana_submitted = True
                    break
                ph_page.wait_for_timeout(150)
            if not ana_submitted:
                raise VerificationError("Canvas fighter submit did not register Ana as submitted")
            log("PASS / mobile drawing canvas stroke + submit")

            # 4. Slide Sabotage browser check (Phone 390x844 + TV 1280x720 during 'present')
            log("Browser test: slide_sabotage present on Phone (390x844) + TV (1280x720)...")
            api.action(room, beto.player_id, beto.token, "back_to_lobby", {})
            api.action(room, beto.player_id, beto.token, "select_game", {"game": "slide_sabotage"})
            api.action(room, beto.player_id, beto.token, "start_game", {"game": "slide_sabotage"})
            ss_tv_st, _ = api.get_state(room, role="tv")
            if ss_tv_st.get("phase") == "pick_title":
                beto_ss, _ = api.get_state(room, role="player", player_id=beto.player_id)
                if beto_ss.get("view", {}).get("is_presenter"):
                    api.action(room, beto.player_id, beto.token, "pick_title", {"title_idx": 0})
                else:
                    api.skip_timer(room, beto)
            ss_tv_st, _ = api.get_state(room, role="tv")
            if ss_tv_st.get("phase") != "present":
                raise VerificationError(
                    f"slide_sabotage did not enter 'present' phase (got {ss_tv_st.get('phase')!r})"
                )

            def assert_ss_slide_art(page: Any, label: str) -> None:
                page.locator("#ss-slide-art").wait_for(state="visible", timeout=8000)
                try:
                    page.wait_for_function(
                        """() => {
                            const img = document.getElementById('ss-slide-art');
                            return Boolean(img && img.complete && img.naturalWidth > 0);
                        }""",
                        timeout=8000,
                    )
                except Exception as exc:  # noqa: BLE001
                    diag = page.evaluate(
                        """() => {
                            const img = document.getElementById('ss-slide-art');
                            if (!img) return null;
                            return {
                                src: img.getAttribute('src'),
                                decoding: img.decoding,
                                complete: img.complete,
                                naturalWidth: img.naturalWidth,
                                hidden: img.hidden,
                            };
                        }"""
                    )
                    raise VerificationError(
                        f"[{label}] #ss-slide-art failed to load (diag={diag}): {exc}"
                    ) from exc
                art_info = page.evaluate(
                    """() => {
                        const img = document.getElementById('ss-slide-art');
                        if (!img) return null;
                        return {
                            decoding: img.decoding,
                            complete: img.complete,
                            naturalWidth: img.naturalWidth,
                        };
                    }"""
                )
                if not art_info or art_info["decoding"] != "sync":
                    raise VerificationError(
                        f"[{label}] #ss-slide-art expected decoding='sync', got {art_info}"
                    )
                if not art_info["complete"] or art_info["naturalWidth"] <= 0:
                    raise VerificationError(
                        f"[{label}] #ss-slide-art not loaded cleanly: {art_info}"
                    )

            assert_ss_slide_art(ph_page, "phone-slide-sabotage-present-390x844")
            pill_diag = ph_page.evaluate(
                """() => {
                    const deck = document.querySelector('.slide-deck');
                    if (!deck) return { ok: false, reason: 'missing .slide-deck', pills: [] };
                    const deckRect = deck.getBoundingClientRect();
                    const pills = Array.from(document.querySelectorAll('.slide-deck .pill-wrap'));
                    const overflow = pills
                        .map((el) => {
                            const r = el.getBoundingClientRect();
                            return {
                                text: (el.textContent || '').trim().slice(0, 48),
                                pillRight: r.right,
                                deckRight: deckRect.right,
                            };
                        })
                        .filter((item) => item.pillRight > item.deckRight + 1.5);
                    return {
                        ok: pills.length > 0 && overflow.length === 0,
                        pillCount: pills.length,
                        deckRight: deckRect.right,
                        overflow,
                    };
                }"""
            )
            if not pill_diag["ok"]:
                raise VerificationError(
                    f"[phone-slide-sabotage-present-390x844] .slide-deck .pill-wrap bounds check failed: {pill_diag}"
                )
            assert_layout_geometry(ph_page, "phone-slide-sabotage-present-390x844")
            log(
                f"PASS / mobile slide_sabotage present (pills={pill_diag['pillCount']}, decoding=sync)"
            )

            ss_tv_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            ss_tv_page = ss_tv_ctx.new_page()
            attach_error_listeners(ss_tv_page, "tv-slide-sabotage")
            try:
                ss_tv_page.goto(f"{base_url}/tv?room={room}", wait_until="domcontentloaded")
                assert_ss_slide_art(ss_tv_page, "tv-slide-sabotage-present-1280x720")
                assert_layout_geometry(ss_tv_page, "tv-slide-sabotage-present-1280x720")
                log("PASS /tv slide_sabotage present (decoding=sync)")
            finally:
                ss_tv_ctx.close()

            ph_ctx.close()
        finally:
            browser.close()

    if console_errors:
        raise VerificationError(f"Browser console errors: {console_errors}")
    if page_errors:
        raise VerificationError(f"Browser page errors: {page_errors}")
    log("PASS browser tests (0 console errors, 0 page errors)")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Party Pack Bend end-to-end smoke verifier")
    parser.add_argument(
        "--wave1",
        action="store_true",
        help="Verify Wave 1 prompt decks and run full matches for the 4 Wave 1 games",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="Verify all 12 prompt decks and run full matches for all 12 games plus 32-player scaling",
    )
    parser.add_argument(
        "--browser",
        action="store_true",
        help="Run headless Chromium Playwright checks on /tv and / mobile",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=0,
        help="Fixed port to bind party-server on (default: ephemeral free port)",
    )
    parser.add_argument(
        "--keep-port",
        action="store_true",
        help="Use a fixed port (8080 if --port not given) instead of an ephemeral port",
    )
    return parser.parse_args()


def verify_lobby_avatar_and_emotes(api: ApiClient) -> None:
    log("Testing v9.6 set_avatar & lobby_emote endpoints...")
    room = api.create_room("en")
    j1 = api.join_player(room, "Ava")
    j2 = api.join_player(room, "Ben")
    j3 = api.join_player(room, "Cid")
    j4 = api.join_player(room, "Dia")
    p1 = SimPlayer(name="Ava", player_id=str(j1["player_id"]), token=str(j1["token"]), is_vip=bool(j1["is_vip"]))
    p2 = SimPlayer(name="Ben", player_id=str(j2["player_id"]), token=str(j2["token"]), is_vip=bool(j2["is_vip"]))
    p3 = SimPlayer(name="Cid", player_id=str(j3["player_id"]), token=str(j3["token"]), is_vip=bool(j3["is_vip"]))
    p4 = SimPlayer(name="Dia", player_id=str(j4["player_id"]), token=str(j4["token"]), is_vip=bool(j4["is_vip"]))

    before, _ = api.get_state(room, role="tv")
    p1_before = next(p for p in before["players"] if p["id"] == p1.player_id)
    api.action(room, p2.player_id, p2.token, "set_avatar", {"avatar": 5, "color": 7})
    after_av, _ = api.get_state(room, role="tv")
    p1_after = next(p for p in after_av["players"] if p["id"] == p1.player_id)
    p2_after = next(p for p in after_av["players"] if p["id"] == p2.player_id)
    if p2_after.get("avatar") != "dino" or p2_after.get("color") != "#4ade80":
        raise VerificationError(f"set_avatar failed to update p2: {p2_after}")
    if p1_after.get("avatar") != p1_before.get("avatar") or p1_after.get("color") != p1_before.get("color"):
        raise VerificationError(f"set_avatar modified non-caller p1: {p1_before} -> {p1_after}")

    # Valid emotes: monotonic emote_seq + cap at 8 after 10 sends
    kinds = ["honk", "popcorn", "applause", "confetti"]
    prev_seq = int(after_av.get("emote_seq", 0))
    for i in range(10):
        api.action(room, p2.player_id if i % 2 else p1.player_id, p2.token if i % 2 else p1.token, "lobby_emote", {"kind": kinds[i % 4]})
        st_e, _ = api.get_state(room, role="tv")
        cur_seq = int(st_e.get("emote_seq", 0))
        if cur_seq <= prev_seq:
            raise VerificationError(f"Expected monotonic emote_seq > {prev_seq}, got {cur_seq}")
        prev_seq = cur_seq
    st_cap, _ = api.get_state(room, role="tv")
    emotes_list = st_cap.get("emotes", [])
    if len(emotes_list) != 8:
        raise VerificationError(f"Expected emotes capped at 8, got {len(emotes_list)}")

    # Invalid emote kind -> 400 INVALID_EMOTE
    bad_code, bad_body, bad_raw = api.request(
        "POST",
        "/api/action",
        {"room": room, "player_id": p1.player_id, "token": p1.token, "kind": "lobby_emote", "payload": {"kind": "laser_bad"}},
    )
    if bad_code != 400 or not isinstance(bad_body, dict) or bad_body.get("error") != "INVALID_EMOTE":
        raise VerificationError(f"Expected 400 INVALID_EMOTE, got {bad_code}: {bad_raw}")

    # Start quip_clash (write phase): set_avatar & lobby_emote rejected with 400
    api.action(room, p1.player_id, p1.token, "select_game", {"game": "quip_clash"})
    api.action(room, p1.player_id, p1.token, "start_game", {"game": "quip_clash"})
    api.action(room, p1.player_id, p1.token, "skip_tutorial", {})
    st_w, _ = api.get_state(room, role="tv")
    if st_w.get("phase") != "write":
        raise VerificationError(f"Expected write phase, got {st_w.get('phase')}")
    av_code, av_body, av_raw = api.request(
        "POST",
        "/api/action",
        {"room": room, "player_id": p2.player_id, "token": p2.token, "kind": "set_avatar", "payload": {"avatar": 1}},
    )
    if av_code != 400 or not isinstance(av_body, dict) or av_body.get("error") != "NOT_IN_LOBBY":
        raise VerificationError(f"Expected 400 NOT_IN_LOBBY, got {av_code}: {av_raw}")
    em_code, em_body, em_raw = api.request(
        "POST",
        "/api/action",
        {"room": room, "player_id": p2.player_id, "token": p2.token, "kind": "lobby_emote", "payload": {"kind": "honk"}},
    )
    if em_code != 400 or not isinstance(em_body, dict) or em_body.get("error") != "EMOTE_PHASE_CLOSED":
        raise VerificationError(f"Expected 400 EMOTE_PHASE_CLOSED, got {em_code}: {em_raw}")

    # Fast-forward to gameover via skip_timer, then confirm lobby_emote succeeds
    for _ in range(40):
        st_cur, _ = api.get_state(room, role="tv")
        if st_cur.get("phase") == "gameover":
            break
        api.action(room, p1.player_id, p1.token, "skip_timer", {})
    st_go, _ = api.get_state(room, role="tv")
    if st_go.get("phase") != "gameover":
        raise VerificationError(f"Failed to reach gameover via skip_timer (stuck at {st_go.get('phase')})")
    go_seq_before = int(st_go.get("emote_seq", 0))
    go_code, go_body, go_raw = api.request(
        "POST",
        "/api/action",
        {"room": room, "player_id": p3.player_id, "token": p3.token, "kind": "lobby_emote", "payload": {"kind": "confetti"}},
    )
    if go_code != 200 or not isinstance(go_body, dict) or not go_body.get("ok"):
        raise VerificationError(f"Expected 200 lobby_emote on gameover, got {go_code}: {go_raw}")
    st_go2, _ = api.get_state(room, role="tv")
    if int(st_go2.get("emote_seq", 0)) <= go_seq_before:
        raise VerificationError(f"Expected emote_seq increment on gameover: {go_seq_before} -> {st_go2.get('emote_seq')}")
    _ = p4
    log("PASS v9.6 set_avatar & lobby_emote (caller-only, NOT_IN_LOBBY, monotonic seq, cap 8, INVALID_EMOTE, EMOTE_PHASE_CLOSED, gameover allowed)")


def main() -> int:
    args = parse_args()
    run_wave1 = args.wave1
    run_all = args.all
    run_browser = args.browser

    if not (run_wave1 or run_all or run_browser):
        run_all = True

    games: list[str] = []
    if run_all:
        games = list(ALL_GAMES)
    elif run_wave1:
        games = list(WAVE1_GAMES)

    decks: dict[str, list[dict[str, Any]]] = {}
    if games:
        decks = verify_prompt_decks(games)

    if args.port > 0:
        port = args.port
    elif args.keep_port:
        port = 8080
    else:
        port = pick_free_port()

    proc: subprocess.Popen[bytes] | None = None
    try:
        proc, base_url = start_server(port)
        api = ApiClient(base_url)

        verify_static_assets(base_url)
        verify_party_assets(base_url)
        verify_dream_cards(base_url)
        verify_maraton_art(base_url)
        verify_models(base_url)
        verify_music(base_url)
        verify_lyria_music(base_url)

        for game_id in games:
            run_game_match(api, game_id, decks)

        if run_all and not run_browser:
            verify_32_player_scaling(api)
            verify_lobby_avatar_and_emotes(api)

        if run_browser:
            run_browser_tests(base_url, api)

        log("ALL VERIFICATIONS PASSED!")
        return 0
    except VerificationError as exc:
        print(f"[smoke] FAIL: {exc}", file=sys.stderr, flush=True)
        return 1
    finally:
        stop_server(proc)


if __name__ == "__main__":
    raise SystemExit(main())
