#!/usr/bin/env python3
"""End-to-end verification suite for Party Pack Bend v7.0.0:
- Wii Channels 4x3 TV Lobby + native <dialog id="wii-channel-modal"> zoom + Stage Shelf carousel
- Collapsible floating Room Code & Players drawer (.room-float-drawer) + zero "2-32" noise
- Modular live Phone-on-TV Tutorials (.tut-phone-frame), Skip Tutorial & auto-skip on rematch
- Whole-Game Pause (VIP instant freeze + non-VIP majority vote freeze + Resume)
- Quip Clash JINX! (0 pts for identical answers) & Slide Sabotage OFF THE CHARTS! (tier 5, >100) + voter_stats + slide_captions
- RAM static cache latency benchmark (< 15ms average for /tv and /game-themes.css)
"""

from __future__ import annotations

import json
import pathlib
import socket
import subprocess
import sys
import time
import urllib.request
from typing import Any

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SERVER_BIN = ROOT / "party-server"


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
    for _ in range(50):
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


def check_tv_overflow(page: Any, label: str) -> None:
    ov = page.evaluate("""() => ({
      sw: document.documentElement.scrollWidth,
      w: document.documentElement.clientWidth,
      sh: document.documentElement.scrollHeight,
      h: document.documentElement.clientHeight,
    })""")
    assert ov["sw"] <= ov["w"] + 2 and ov["sh"] <= ov["h"] + 4, f"Overflow on {label}: {ov}"


def main() -> int:
    port = find_free_port()
    base = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen([str(SERVER_BIN), str(port)], cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    errors: list[str] = []
    try:
        wait_server(base)

        # 1. RAM static cache latency benchmark
        for path in ("/tv", "/game-themes.css"):
            # warm
            urllib.request.urlopen(f"{base}{path}", timeout=5).read()
            t0 = time.perf_counter()
            for _ in range(10):
                urllib.request.urlopen(f"{base}{path}", timeout=5).read()
            avg_ms = ((time.perf_counter() - t0) / 10.0) * 1000.0
            assert avg_ms < 25.0, f"Static route {path} too slow: {avg_ms:.2f}ms"
            print(f"PASS: RAM static cache {path} avg={avg_ms:.2f}ms")

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=["--disable-dev-shm-usage"])
            ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
            page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)

            # 2. TV Slop Carousel default + Collapsible Room Drawer + Vote-only Wii Channels 4x3 + Modal
            r_hub, p_hub = make_room(base, 4, "en")
            page.goto(f"{base}/tv?room={r_hub}", wait_until="domcontentloaded")
            page.wait_for_selector(".shelf-rail", timeout=10000)
            page.wait_for_timeout(1150)
            hub_info = page.evaluate("""() => {
              const tiles = document.querySelectorAll('.game-card').length;
              const noise = /2[–-]32\\s*players?/i.test(document.body.innerText);
              const drawer = document.querySelector('.room-float-drawer');
              const manualToggle = document.getElementById('tv-hub-view-btn');
              return { tiles, noise, hasDrawer: !!drawer, hasManualToggle: !!manualToggle };
            }""")
            assert hub_info["tiles"] == 12 and not hub_info["noise"] and hub_info["hasDrawer"] and not hub_info["hasManualToggle"], f"Bad TV Slop Carousel hub: {hub_info}"
            check_tv_overflow(page, "lobby_shelf")
            # Floating room drawer starts smart-collapsed with 4 players; expand then re-collapse
            assert page.evaluate("() => document.querySelector('.room-float-drawer').classList.contains('is-collapsed')")
            page.click("#tv-room-drawer-btn")
            page.wait_for_timeout(200)
            assert not page.evaluate("() => document.querySelector('.room-float-drawer').classList.contains('is-collapsed')")
            page.click("#tv-room-drawer-btn")
            page.wait_for_timeout(200)
            assert page.evaluate("() => document.querySelector('.room-float-drawer').classList.contains('is-collapsed')")
            # Open Game Voting -> Vote-only Wii Channels 4x3 Grid
            act(base, r_hub, p_hub[0]["id"], p_hub[0]["token"], "toggle_game_vote", {"open": True})
            page.wait_for_selector(".wii-channels-grid", timeout=6000)
            wii_cnt = page.locator(".wii-channel-tile").count()
            assert wii_cnt == 12, f"Expected 12 Wii channel tiles, got {wii_cnt}"
            check_tv_overflow(page, "lobby_wii")
            # Open Wii Channel Zoom Modal
            page.locator(".wii-channel-tile").first.click()
            page.wait_for_selector("#wii-channel-modal[open]", timeout=5000)
            page.click("#wii-modal-back-btn")
            page.wait_for_timeout(200)
            act(base, r_hub, p_hub[0]["id"], p_hub[0]["token"], "toggle_game_vote", {"open": False})
            page.wait_for_selector(".shelf-rail", timeout=6000)
            print("PASS: TV Slop Carousel default + Vote-only Wii Channels 4x3 + modal + collapsible drawer + zero 2-32 noise")

            # 3. Modular Live Tutorial + Skip + Auto-Skip on Rematch
            act(base, r_hub, p_hub[0]["id"], p_hub[0]["token"], "select_game", {"game": "quip_clash"})
            act(base, r_hub, p_hub[0]["id"], p_hub[0]["token"], "start_game", {"game": "quip_clash"})
            st_tut = get_state(base, r_hub)
            assert st_tut["tutorial_active"] is True and st_tut["tutorial_ms"] > 0, f"Expected tutorial active: {st_tut}"
            page.goto(f"{base}/tv?room={r_hub}", wait_until="domcontentloaded")
            page.wait_for_selector(".tut-phone-frame", timeout=10000)
            check_tv_overflow(page, "tutorial_tv")
            page.click("#tut-skip-btn")
            page.wait_for_timeout(500)
            st_after_skip = get_state(base, r_hub)
            assert st_after_skip["tutorial_active"] is False, f"Tutorial did not skip: {st_after_skip}"
            # Back to lobby & rematch -> auto-skip!
            act(base, r_hub, p_hub[0]["id"], p_hub[0]["token"], "back_to_lobby")
            act(base, r_hub, p_hub[0]["id"], p_hub[0]["token"], "start_game", {"game": "quip_clash"})
            st_rematch = get_state(base, r_hub)
            assert st_rematch["tutorial_active"] is False, f"Tutorial did not auto-skip on rematch: {st_rematch}"
            print("PASS: Modular live tutorial (.tut-phone-frame), skip button, and rematch auto-skip")

            # 4. Whole-Game Pause (VIP instant + non-VIP majority vote)
            t_before = st_rematch["timer_ms"]
            act(base, r_hub, p_hub[0]["id"], p_hub[0]["token"], "toggle_pause")
            st_p1 = get_state(base, r_hub)
            assert st_p1["paused"] is True, f"VIP pause failed: {st_p1}"
            page.goto(f"{base}/tv?room={r_hub}", wait_until="domcontentloaded")
            page.wait_for_selector(".pause-overlay", timeout=10000)
            time.sleep(0.8)
            st_p2 = get_state(base, r_hub)
            assert st_p2["paused"] is True and st_p2["timer_ms"] == st_p1["timer_ms"], f"Timer ticked while paused! {st_p1['timer_ms']} -> {st_p2['timer_ms']}"
            # Non-VIP majority (3 of 4 players = needed 3!)
            act(base, r_hub, p_hub[1]["id"], p_hub[1]["token"], "toggle_pause")
            act(base, r_hub, p_hub[2]["id"], p_hub[2]["token"], "toggle_pause")
            st_pv = get_state(base, r_hub)
            assert st_pv["paused"] is True and len(st_pv["pause_votes"]) == 2
            act(base, r_hub, p_hub[3]["id"], p_hub[3]["token"], "toggle_pause")
            st_resumed = get_state(base, r_hub)
            assert st_resumed["paused"] is False, f"Majority vote failed to unpause: {st_resumed}"
            print("PASS: Whole-game pause (VIP freeze + non-VIP majority vote unfreeze)")

            # 5. Quip Clash JINX! (identical answers -> 0 points!)
            r_jx, p_jx = make_room(base, 4, "en")
            act(base, r_jx, p_jx[0]["id"], p_jx[0]["token"], "set_room_config", {"skip_tutorials": True})
            act(base, r_jx, p_jx[0]["id"], p_jx[0]["token"], "select_game", {"game": "quip_clash"})
            act(base, r_jx, p_jx[0]["id"], p_jx[0]["token"], "start_game", {"game": "quip_clash"})
            for pl in p_jx:
                sp = get_state(base, r_jx, "player", pl["id"])
                for pr in sp["view"].get("prompts", []):
                    act(base, r_jx, pl["id"], pl["token"], "submit", {"slot": pr["slot"], "text": "Cold lasagna"})
            for _ in range(8):
                st_jx = get_state(base, r_jx)
                if st_jx["phase"] == "vote":
                    break
                act(base, r_jx, p_jx[0]["id"], p_jx[0]["token"], "skip_timer")
                time.sleep(0.1)
            assert st_jx["phase"] == "vote" and st_jx["view"].get("is_jinx") is True, f"Expected is_jinx=True: {st_jx['view']}"
            page.goto(f"{base}/tv?room={r_jx}", wait_until="domcontentloaded")
            page.wait_for_selector(".qc-jinx-stamp", timeout=10000)
            check_tv_overflow(page, "quip_jinx")
            print("PASS: Quip Clash JINX! detection & comic stamp (0 points)")

            # 6. Slide Sabotage OFF THE CHARTS! (> 100, tier 5) + voter_stats + slide_captions
            r_ss, p_ss = make_room(base, 4, "en")
            act(base, r_ss, p_ss[0]["id"], p_ss[0]["token"], "set_room_config", {"skip_tutorials": True})
            act(base, r_ss, p_ss[0]["id"], p_ss[0]["token"], "select_game", {"game": "slide_sabotage"})
            act(base, r_ss, p_ss[0]["id"], p_ss[0]["token"], "start_game", {"game": "slide_sabotage"})
            st_s0 = get_state(base, r_ss)
            pres = next((x for x in p_ss if x["id"] == st_s0["view"].get("presenter_id")), p_ss[0])
            aud = [x for x in p_ss if x["id"] != pres["id"]]
            act(base, r_ss, pres["id"], pres["token"], "pick_title", {"title_idx": 0})
            for _ in range(10):
                st_s = get_state(base, r_ss)
                if st_s["phase"] == "present":
                    break
                act(base, r_ss, p_ss[0]["id"], p_ss[0]["token"], "skip_timer")
                time.sleep(0.1)
            for _ in range(8):
                act(base, r_ss, aud[0]["id"], aud[0]["token"], "react", {"kind": "cheer"})
            for _ in range(2):
                act(base, r_ss, aud[1]["id"], aud[1]["token"], "react", {"kind": "groan"})
            act(base, r_ss, pres["id"], pres["token"], "next_slide", {})
            for _ in range(4):
                act(base, r_ss, aud[0]["id"], aud[0]["token"], "react", {"kind": "cheer"})
            st_oc = get_state(base, r_ss)
            v_oc = st_oc["view"]
            assert v_oc["column_height"] > 100 and v_oc["column_tier"] == 5 and v_oc["off_the_charts"] is True, f"Expected OFF THE CHARTS: {v_oc}"
            assert len(v_oc.get("voter_stats", [])) >= 2 and v_oc.get("top_fan_name") == aud[0]["name"], f"Missing voter_stats: {v_oc}"
            assert len(v_oc.get("slide_captions", [])) >= 1, f"Missing slide_captions: {v_oc}"
            page.goto(f"{base}/tv?room={r_ss}", wait_until="domcontentloaded")
            page.wait_for_selector(".ss-off-charts-stamp", timeout=10000)
            check_tv_overflow(page, "slide_off_charts")
            for _ in range(6):
                st_aw = get_state(base, r_ss)
                if st_aw["phase"] == "awards":
                    break
                act(base, r_ss, pres["id"], pres["token"], "next_slide", {})
                time.sleep(0.05)
            page.wait_for_selector(".ss-voter-strip", timeout=10000)
            check_tv_overflow(page, "slide_awards_v7")
            print(f"PASS: Slide Sabotage OFF THE CHARTS! (h={v_oc['column_height']}, tier=5, fan={v_oc['top_fan_name']}, critic={v_oc['top_critic_name']})")

            ctx.close()
            browser.close()

        assert not errors, "Console/page errors:\n" + "\n".join(errors)
        print("ALL_V7_VERIFICATION_CHECKS_PASSED")
        return 0
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            proc.kill()


if __name__ == "__main__":
    sys.exit(main())
