#!/usr/bin/env python3
"""Records live animated gameplay videos (.webm) and key PNG stills from a local
Party Pack Bend v6.0.0 instance into the artifacts directory:
  - v6_video_01_classic_transitions.webm
  - v6_video_02_slide_sabotage_column.webm
  - v6_video_03_all_other_games.webm
  - v6_video_04_large_group_scaling.webm
  - v6_still_quip_curtains.png
  - v6_still_doodle_spotlights_big.png
  - v6_still_vibe_nobox_dial.png
  - v6_still_slide_roman_column.png
  - v6_still_slide_awards_graph.png
  - v6_still_large_group_teams.png
"""

from __future__ import annotations

import json
import os
import pathlib
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from typing import Any

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SERVER_BIN = ROOT / "party-server"
ART = pathlib.Path(
    os.environ.get(
        "ARTIFACT_DIR",
        "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/eda21bc1-cab1-4a15-b5b2-8785d451a5f6",
    )
)

CHAMP_DRAWING = '{"w":320,"h":320,"s":[[2,1,120,60,160,40,200,60,200,120,160,145,120,120,120,60],[3,1,100,150,220,150,210,250,110,250,100,150],[4,1,130,250,115,305],[4,1,190,250,205,305],[1,1,142,88,150,88],[1,1,170,88,178,88],[5,1,144,116,160,126,176,116],[6,1,80,120,105,155],[6,1,240,120,215,155]]}'
CHALL_DRAWING = '{"w":320,"h":320,"s":[[5,1,95,70,160,35,225,70,215,145,160,165,105,145,95,70],[6,1,110,165,210,165,235,260,85,260,110,165],[1,1,130,95,150,105],[1,1,190,95,170,105],[2,1,138,132,160,122,182,132],[3,1,70,190,110,170],[3,1,250,190,210,170],[4,1,135,260,130,305],[4,1,185,260,190,305]]}'


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def api_post(base: str, path: str, body: dict[str, Any]) -> dict[str, Any]:
    req = urllib.request.Request(
        f"{base}{path}",
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=8) as r:
        return json.loads(r.read().decode("utf-8"))


def api_get(base: str, path: str) -> dict[str, Any]:
    with urllib.request.urlopen(f"{base}{path}", timeout=8) as r:
        return json.loads(r.read().decode("utf-8"))


def act(base: str, room: str, pid: str, tok: str, kind: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    return api_post(
        base,
        "/api/action",
        {"room": room, "player_id": pid, "token": tok, "kind": kind, "payload": payload or {}},
    )


def get_state(base: str, room: str, role: str = "tv", pid: str = "") -> dict[str, Any]:
    q = f"/api/state?room={room}&role={role}&ver=0"
    if pid:
        q += f"&player={pid}"
    return api_get(base, q)


def wait_server(base: str) -> None:
    for _ in range(60):
        try:
            urllib.request.urlopen(f"{base}/tv", timeout=2).read()
            return
        except Exception:
            time.sleep(0.15)
    raise RuntimeError("Server did not start")


def make_room(base: str, count: int = 4, lang: str = "en") -> tuple[str, list[dict[str, str]]]:
    room = api_post(base, "/api/room/create", {})["room_code"]
    names = ["Luna", "Mateo", "Sofia", "Diego", "Maya", "Leo", "Val", "Nico", "Camila", "Gael", "Zoe", "Paco"]
    ps = []
    for i in range(count):
        nm = names[i] if i < len(names) else f"P{i+1}"
        j = api_post(base, "/api/room/join", {"room": room, "name": nm, "avatar": i % 12})
        ps.append({"id": j["player_id"], "token": j["token"], "name": nm})
    act(base, room, ps[0]["id"], ps[0]["token"], "set_lang", {"lang": lang})
    return room, ps


def save_video(page: Any, ctx: Any, dest_name: str) -> None:
    vid = page.video
    ctx.close()
    if vid is not None:
        src = pathlib.Path(vid.path())
        dst = ART / dest_name
        if src.exists():
            shutil.copy2(src, dst)
            print(f"SAVED VIDEO: {dst.name} ({dst.stat().st_size // 1024} KB)")


def preview_transition(page: Any, gid: str, phase: str = "vote", hold_ms: int = 1250) -> None:
    page.evaluate(
        """async ([gid, phase]) => {
          const mod = await import('/js/transitions.js');
          mod.playStageTransition(gid, 'lobby', phase, { lang: 'en', game_id: gid, round: 1 }, () => {});
        }""",
        [gid, phase],
    )
    page.wait_for_timeout(hold_ms)


def main() -> int:
    ART.mkdir(parents=True, exist_ok=True)
    port = find_free_port()
    base = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen(
        [str(SERVER_BIN), str(port)],
        cwd=str(ROOT),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    tmp_vids = pathlib.Path(tempfile.mkdtemp(prefix="ppb_v6_vids_"))
    try:
        wait_server(base)
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=["--disable-dev-shm-usage"])

            # =====================================================================
            # VIDEO 1: Classic Pack Transitions + Live Quip, Bluffalo, Doodle, Vibe
            # =====================================================================
            ctx1 = browser.new_context(
                viewport={"width": 1280, "height": 720},
                record_video_dir=str(tmp_vids),
                record_video_size={"width": 1280, "height": 720},
            )
            pg1 = ctx1.new_page()
            # Quip Clash curtains + duel
            r_qc, p_qc = make_room(base, 4, "en")
            pg1.goto(f"{base}/tv?room={r_qc}", wait_until="domcontentloaded")
            pg1.wait_for_selector("#stage-main", timeout=10000)
            pg1.wait_for_timeout(900)
            # Trigger real velvet curtain close & snap midpoint still!
            pg1.evaluate("""async () => {
              const mod = await import('/js/transitions.js');
              mod.playStageTransition('quip_clash', 'write', 'vote', { lang: 'en', game_id: 'quip_clash', round: 1 }, () => {});
            }""")
            pg1.wait_for_timeout(310)
            pg1.screenshot(path=str(ART / "v6_still_quip_curtains.png"))
            pg1.wait_for_timeout(800)

            act(base, r_qc, p_qc[0]["id"], p_qc[0]["token"], "select_game", {"game": "quip_clash"})
            act(base, r_qc, p_qc[0]["id"], p_qc[0]["token"], "start_game", {"game": "quip_clash"})
            pg1.wait_for_function("() => document.body.getAttribute('data-game') === 'quip_clash'", timeout=10000)
            pg1.wait_for_timeout(1300)
            for idx, pl in enumerate(p_qc):
                st_p = get_state(base, r_qc, "player", pl["id"])
                for pr in st_p["view"].get("prompts", []):
                    act(base, r_qc, pl["id"], pl["token"], "submit", {"slot": pr["slot"], "text": f"Turbo taco #{idx+1}"})
            for _ in range(8):
                st = get_state(base, r_qc)
                if st["phase"] == "vote":
                    break
                act(base, r_qc, p_qc[0]["id"], p_qc[0]["token"], "skip_timer")
                time.sleep(0.1)
            pg1.wait_for_timeout(1700)

            # Bluffalo CRT shutter transition
            r_bf, p_bf = make_room(base, 4, "en")
            act(base, r_bf, p_bf[0]["id"], p_bf[0]["token"], "select_game", {"game": "bluffalo"})
            act(base, r_bf, p_bf[0]["id"], p_bf[0]["token"], "start_game", {"game": "bluffalo"})
            pg1.goto(f"{base}/tv?room={r_bf}", wait_until="domcontentloaded")
            pg1.wait_for_timeout(700)
            preview_transition(pg1, "bluffalo", "reveal", 1250)

            # Doodle Duel sweeping spotlights + BIG fighters
            r_dd, p_dd = make_room(base, 4, "en")
            act(base, r_dd, p_dd[0]["id"], p_dd[0]["token"], "select_game", {"game": "doodle_duel"})
            act(base, r_dd, p_dd[0]["id"], p_dd[0]["token"], "start_game", {"game": "doodle_duel"})
            for idx, pl in enumerate(p_dd):
                act(base, r_dd, pl["id"], pl["token"], "submit", {"name": f"El Rayo {idx+1}", "drawing": CHAMP_DRAWING})
            for _ in range(12):
                st = get_state(base, r_dd)
                if st["phase"] == "draw_challenger":
                    break
                act(base, r_dd, p_dd[0]["id"], p_dd[0]["token"], "skip_timer")
                time.sleep(0.1)
            for idx, pl in enumerate(p_dd):
                act(base, r_dd, pl["id"], pl["token"], "submit", {"name": f"Baron Ink {idx+1}", "drawing": CHALL_DRAWING})
            for _ in range(10):
                st = get_state(base, r_dd)
                if st["phase"] == "vote":
                    break
                act(base, r_dd, p_dd[0]["id"], p_dd[0]["token"], "skip_timer")
                time.sleep(0.1)
            pg1.goto(f"{base}/tv?room={r_dd}", wait_until="domcontentloaded")
            pg1.wait_for_selector(".dd-fighter-sprite", timeout=10000)
            preview_transition(pg1, "doodle_duel", "vote", 1150)
            pg1.wait_for_timeout(2200)
            pg1.screenshot(path=str(ART / "v6_still_doodle_spotlights_big.png"))

            # Vibe Scale eraser sweep + box-free trembling meter
            r_vs, p_vs = make_room(base, 4, "en")
            act(base, r_vs, p_vs[0]["id"], p_vs[0]["token"], "select_game", {"game": "vibe_scale"})
            act(base, r_vs, p_vs[0]["id"], p_vs[0]["token"], "start_game", {"game": "vibe_scale"})
            for idx, pl in enumerate(p_vs):
                act(base, r_vs, pl["id"], pl["token"], "submit", {"text": f"Mildly spicy soup #{idx+1}"})
            for _ in range(10):
                st = get_state(base, r_vs)
                if st["phase"] == "guess":
                    break
                act(base, r_vs, p_vs[0]["id"], p_vs[0]["token"], "skip_timer")
                time.sleep(0.1)
            pg1.goto(f"{base}/tv?room={r_vs}", wait_until="domcontentloaded")
            pg1.wait_for_selector(".vs-dial-wrap", timeout=10000)
            preview_transition(pg1, "vibe_scale", "guess", 1150)
            pg1.wait_for_timeout(2200)
            pg1.screenshot(path=str(ART / "v6_still_vibe_nobox_dial.png"))
            save_video(pg1, ctx1, "v6_video_01_classic_transitions.webm")

            # =====================================================================
            # VIDEO 2: Slide Sabotage — 3D Roman Column Thresholds + Approval Graph
            # =====================================================================
            ctx2 = browser.new_context(
                viewport={"width": 1280, "height": 720},
                record_video_dir=str(tmp_vids),
                record_video_size={"width": 1280, "height": 720},
            )
            pg2 = ctx2.new_page()
            r_ss, p_ss = make_room(base, 4, "en")
            act(base, r_ss, p_ss[0]["id"], p_ss[0]["token"], "select_game", {"game": "slide_sabotage"})
            act(base, r_ss, p_ss[0]["id"], p_ss[0]["token"], "start_game", {"game": "slide_sabotage"})
            st_ss0 = get_state(base, r_ss)
            pres_id = st_ss0["view"].get("presenter_id")
            pres = next((x for x in p_ss if x["id"] == pres_id), p_ss[0])
            aud = [x for x in p_ss if x["id"] != pres["id"]]
            act(base, r_ss, pres["id"], pres["token"], "pick_title", {"title_idx": 0})
            for _ in range(10):
                st = get_state(base, r_ss)
                if st["phase"] == "present":
                    break
                act(base, r_ss, p_ss[0]["id"], p_ss[0]["token"], "skip_timer")
                time.sleep(0.1)
            assert st["phase"] == "present", f"Expected slide_sabotage present, got {st['phase']} ({st.get('view', {})})"
            pg2.goto(f"{base}/tv?room={r_ss}", wait_until="domcontentloaded")
            pg2.wait_for_selector("#ss-live-column-host", timeout=12000)
            preview_transition(pg2, "slide_sabotage", "present", 1150)
            pg2.wait_for_timeout(700)
            # Drop down to Cracked (tier 0)
            for _ in range(3):
                act(base, r_ss, aud[0]["id"], aud[0]["token"], "react", {"kind": "groan"})
                pg2.wait_for_timeout(450)
            pg2.wait_for_timeout(600)
            # Advance slide and climb smoothly through Marble -> Laurel -> Golden -> Olympian
            act(base, r_ss, pres["id"], pres["token"], "next_slide", {})
            pg2.wait_for_timeout(600)
            for i in range(4):
                act(base, r_ss, aud[0]["id"], aud[0]["token"], "react", {"kind": "cheer"})
                pg2.wait_for_timeout(480)
            act(base, r_ss, pres["id"], pres["token"], "next_slide", {})
            for i in range(4):
                act(base, r_ss, aud[1]["id"], aud[1]["token"], "react", {"kind": "cheer"})
                pg2.wait_for_timeout(480)
            pg2.wait_for_timeout(900)
            pg2.screenshot(path=str(ART / "v6_still_slide_roman_column.png"))
            # Advance to awards and show post-talk SVG approval graph
            for _ in range(6):
                st = get_state(base, r_ss)
                if st["phase"] == "awards":
                    break
                act(base, r_ss, pres["id"], pres["token"], "next_slide", {})
                time.sleep(0.08)
            pg2.wait_for_function("() => !!document.querySelector('svg.ss-graph-svg')", timeout=10000)
            pg2.wait_for_timeout(1800)
            pg2.screenshot(path=str(ART / "v6_still_slide_awards_graph.png"))
            save_video(pg2, ctx2, "v6_video_02_slide_sabotage_column.webm")

            # =====================================================================
            # VIDEO 3: All Other 7 Thematic Transitions Showcase
            # =====================================================================
            ctx3 = browser.new_context(
                viewport={"width": 1280, "height": 720},
                record_video_dir=str(tmp_vids),
                record_video_size={"width": 1280, "height": 720},
            )
            pg3 = ctx3.new_page()
            r_o, p_o = make_room(base, 4, "en")
            pg3.goto(f"{base}/tv?room={r_o}", wait_until="domcontentloaded")
            pg3.wait_for_selector("#stage-main", timeout=10000)
            pg3.wait_for_timeout(500)
            other_games = [
                ("clue_babble", "clue"),
                ("flea_market", "appraise"),
                ("housemate_chaos", "vote"),
                ("sort_sprint", "sort"),
                ("chores_from_hell", "day"),
                ("dream_deck", "vote"),
                ("maraton", "steal"),
            ]
            for gid, ph in other_games:
                preview_transition(pg3, gid, ph, 1250)
            pg3.wait_for_timeout(400)
            save_video(pg3, ctx3, "v6_video_03_all_other_games.webm")

            # =====================================================================
            # VIDEO 4: Large-Group Scaling (12p Suggestion -> Teams 4 -> Audience 8+4)
            # =====================================================================
            ctx4 = browser.new_context(
                viewport={"width": 1280, "height": 720},
                record_video_dir=str(tmp_vids),
                record_video_size={"width": 1280, "height": 720},
            )
            pg4 = ctx4.new_page()
            r_lg, p_lg = make_room(base, 12, "en")
            pg4.goto(f"{base}/tv?room={r_lg}", wait_until="domcontentloaded")
            pg4.wait_for_selector(".large-group-banner", timeout=10000)
            pg4.wait_for_timeout(2000)
            # Switch to Teams (4)
            act(base, r_lg, p_lg[0]["id"], p_lg[0]["token"], "set_room_config", {"group_scaling": "teams", "team_count": 4})
            pg4.wait_for_selector(".team-badge", timeout=10000)
            pg4.wait_for_timeout(2000)
            pg4.screenshot(path=str(ART / "v6_still_large_group_teams.png"))
            # Switch to Audience (8 Cast + 4 Audience)
            act(base, r_lg, p_lg[0]["id"], p_lg[0]["token"], "set_room_config", {"group_scaling": "audience"})
            pg4.wait_for_timeout(2000)
            save_video(pg4, ctx4, "v6_video_04_large_group_scaling.webm")

            browser.close()
        print("ALL_V6_VIDEOS_AND_STILLS_RECORDED")
        return 0
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            proc.kill()
        shutil.rmtree(tmp_vids, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
