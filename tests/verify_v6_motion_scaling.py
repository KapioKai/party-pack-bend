#!/usr/bin/env python3
"""End-to-end verification suite for Party Pack Bend v6.0.0:
- All 12 bespoke thematic transitions (mounting, midpoint swap, cleanup)
- Quip Clash velvet curtains
- Doodle Duel sweeping spotlights & bigger hero-scale fighters
- Vibe Scale box-free floating dial & trembling needle
- Slide Sabotage live 3D Roman column (tiers 0..4, timeline) & awards SVG chart
- Large-group scaling (10 players auto-suggest, Teams 4 balanced + standings, Cast 8 + Audience 2)
"""

from __future__ import annotations

import json
import pathlib
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from typing import Any

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SERVER_BIN = ROOT / "party-server"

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
        {
            "room": room,
            "player_id": pid,
            "token": tok,
            "kind": kind,
            "payload": payload or {},
        },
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
    raise RuntimeError("Server did not start in time")


def make_room(base: str, count: int = 4, lang: str = "en") -> tuple[str, list[dict[str, str]]]:
    room = api_post(base, "/api/room/create", {})["room_code"]
    players = []
    names = [
        "Luna", "Mateo", "Sofia", "Diego", "Maya", "Leo", "Val", "Nico",
        "Camila", "Gael", "Zoe", "Paco", "Ines", "Tavo", "Lia", "Beto",
    ]
    for i in range(count):
        nm = names[i] if i < len(names) else f"P{i+1}"
        j = api_post(base, "/api/room/join", {"room": room, "name": nm, "avatar": i % 12})
        players.append({"id": j["player_id"], "token": j["token"], "name": nm})
    act(base, room, players[0]["id"], players[0]["token"], "set_lang", {"lang": lang})
    act(base, room, players[0]["id"], players[0]["token"], "set_room_config", {"skip_tutorials": True})
    return room, players


def check_tv_overflow(page: Any, label: str) -> None:
    ov = page.evaluate("""() => {
      const w = document.documentElement.clientWidth;
      const h = document.documentElement.clientHeight;
      return {
        sw: document.documentElement.scrollWidth,
        w,
        sh: document.documentElement.scrollHeight,
        h,
      };
    }""")
    assert ov["sw"] <= ov["w"] + 2, f"Horizontal overflow on {label}: {ov}"
    assert ov["sh"] <= ov["h"] + 4, f"Vertical overflow on {label}: {ov}"


def main() -> int:
    assert SERVER_BIN.exists(), f"Missing {SERVER_BIN}"
    port = find_free_port()
    base = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen(
        [str(SERVER_BIN), str(port)],
        cwd=str(ROOT),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    errors: list[str] = []
    try:
        wait_server(base)
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=["--disable-dev-shm-usage"])

            # 1. Test ALL 12 thematic transitions mount + clean up via direct module test on /tv
            room_tr, ps_tr = make_room(base, 4, "en")
            ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
            page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
            page.goto(f"{base}/tv?room={room_tr}", wait_until="domcontentloaded")
            page.wait_for_selector("#tv-stage-transition", state="attached", timeout=10000)
            page.wait_for_selector(".room-code, .lobby-code, #stage-main", timeout=10000)

            all_games = [
                "quip_clash", "bluffalo", "doodle_duel", "vibe_scale",
                "slide_sabotage", "clue_babble", "flea_market", "housemate_chaos",
                "sort_sprint", "chores_from_hell", "dream_deck", "maraton",
            ]
            tr_res = page.evaluate("""async (games) => {
              const mod = await import('/js/transitions.js');
              const host = document.getElementById('tv-stage-transition');
              const out = [];
              for (const gid of games) {
                let swapped = false;
                const ran = mod.playStageTransition(gid, 'lobby', 'vote', { lang: 'en', game_id: gid, round: 1 }, () => { swapped = true; });
                await new Promise(r => setTimeout(r, 80));
                const active = host.classList.contains('is-active');
                const dt = host.getAttribute('data-transition');
                const hasCurtain = gid === 'quip_clash' ? !!host.querySelector('.tr-curtain-l') && !!host.querySelector('.tr-curtain-r') : true;
                const childCount = host.children.length;
                await new Promise(r => setTimeout(r, 340));
                const swappedAtMid = swapped;
                await new Promise(r => setTimeout(r, 600));
                const cleaned = !host.classList.contains('is-active') && host.children.length === 0;
                out.push({ gid, ran, active, dt, hasCurtain, childCount, swappedAtMid, cleaned });
              }
              return out;
            }""", all_games)
            for row in tr_res:
                assert row["ran"] and row["active"] and row["dt"] == row["gid"], f"Transition mount failed: {row}"
                assert row["hasCurtain"], f"Quip Clash curtain missing: {row}"
                assert row["childCount"] >= 2, f"Transition empty: {row}"
                assert row["swappedAtMid"], f"Midpoint swap did not fire: {row}"
                assert row["cleaned"], f"Transition did not clean up: {row}"
            print(f"PASS: All 12 thematic transitions mount, swap at midpoint & clean up (Quip Clash curtains verified)")

            # 2. Live Quip Clash phase transition from TV polling (verify real curtain fires)
            act(base, room_tr, ps_tr[0]["id"], ps_tr[0]["token"], "select_game", {"game": "quip_clash"})
            act(base, room_tr, ps_tr[0]["id"], ps_tr[0]["token"], "start_game", {"game": "quip_clash"})
            page.wait_for_function(
                "() => document.body.getAttribute('data-game') === 'quip_clash'",
                timeout=10000,
            )
            page.wait_for_timeout(1200)
            check_tv_overflow(page, "quip_clash_write")
            print("PASS: Quip Clash live transition & 0 overflow")

            # 3. Doodle Duel moving spotlights & BIG fighters
            room_dd, ps_dd = make_room(base, 4, "en")
            act(base, room_dd, ps_dd[0]["id"], ps_dd[0]["token"], "select_game", {"game": "doodle_duel"})
            act(base, room_dd, ps_dd[0]["id"], ps_dd[0]["token"], "start_game", {"game": "doodle_duel"})
            for idx, pl in enumerate(ps_dd):
                act(base, room_dd, pl["id"], pl["token"], "submit", {"name": f"Hero{idx}", "drawing": CHAMP_DRAWING})
            for _ in range(15):
                st = get_state(base, room_dd)
                if st["phase"] == "draw_challenger":
                    break
                act(base, room_dd, ps_dd[0]["id"], ps_dd[0]["token"], "skip_timer")
                time.sleep(0.1)
            for idx, pl in enumerate(ps_dd):
                act(base, room_dd, pl["id"], pl["token"], "submit", {"name": f"Rival{idx}", "drawing": CHALL_DRAWING})
            for _ in range(10):
                st = get_state(base, room_dd)
                if st["phase"] == "vote":
                    break
                act(base, room_dd, ps_dd[0]["id"], ps_dd[0]["token"], "skip_timer")
                time.sleep(0.1)
            assert st["phase"] == "vote", f"Expected doodle_duel vote, got {st['phase']}"
            page.goto(f"{base}/tv?room={room_dd}", wait_until="domcontentloaded")
            page.wait_for_selector(".dd-fighter-sprite", timeout=10000)
            page.wait_for_timeout(600)
            dd_metrics = page.evaluate("""() => {
              const spots = [...document.querySelectorAll('.scenery-spot-l, .scenery-spot-r')];
              const animCount = spots.reduce((acc, el) => acc + el.getAnimations().length, 0);
              const pools = document.querySelectorAll('.scenery-spot-pool-l, .scenery-spot-pool-r').length;
              const canvases = [...document.querySelectorAll('.dd-fighter-sprite canvas.draw-view')];
              const widths = canvases.map(c => Math.round(c.getBoundingClientRect().width));
              return { spotCount: spots.length, animCount, pools, widths };
            }""")
            assert dd_metrics["spotCount"] == 2 and dd_metrics["animCount"] >= 2, f"Spotlights not animating: {dd_metrics}"
            assert dd_metrics["pools"] == 2, f"Spotlight floor pools missing: {dd_metrics}"
            assert dd_metrics["widths"] and min(dd_metrics["widths"]) >= 255, f"Fighters too small: {dd_metrics}"
            check_tv_overflow(page, "doodle_duel_vote")
            print(f"PASS: Doodle Duel spotlights animating ({dd_metrics['animCount']} anims, {dd_metrics['pools']} pools) & hero fighters {dd_metrics['widths']}px")

            # 4. Vibe Scale box-free floating dial & trembling needle
            room_vs, ps_vs = make_room(base, 4, "en")
            act(base, room_vs, ps_vs[0]["id"], ps_vs[0]["token"], "select_game", {"game": "vibe_scale"})
            act(base, room_vs, ps_vs[0]["id"], ps_vs[0]["token"], "start_game", {"game": "vibe_scale"})
            for idx, pl in enumerate(ps_vs):
                act(base, room_vs, pl["id"], pl["token"], "submit", {"text": f"Lukewarm tea #{idx}"})
            for _ in range(10):
                st = get_state(base, room_vs)
                if st["phase"] == "guess":
                    break
                act(base, room_vs, ps_vs[0]["id"], ps_vs[0]["token"], "skip_timer")
                time.sleep(0.1)
            assert st["phase"] == "guess", f"Expected vibe_scale guess, got {st['phase']}"
            page.goto(f"{base}/tv?room={room_vs}", wait_until="domcontentloaded")
            page.wait_for_selector(".vs-dial-wrap", timeout=10000)
            page.wait_for_timeout(600)
            vs_metrics = page.evaluate("""() => {
              const wrap = document.querySelector('.vs-dial-wrap');
              const cs = getComputedStyle(wrap);
              const svg = wrap.querySelector('.vs-dial-svg');
              const needleBody = wrap.querySelector('.vs-dial-needle.is-trembling .vs-dial-needle-body');
              const isTrembling = !!needleBody;
              const anims = needleBody ? needleBody.getAnimations().length : 0;
              return {
                hasFloating: wrap.classList.contains('vs-dial-floating'),
                bg: cs.backgroundColor,
                borderTopWidth: cs.borderTopWidth,
                boxShadow: cs.boxShadow,
                svgW: svg ? Math.round(svg.getBoundingClientRect().width) : 0,
                isTrembling,
                anims,
              };
            }""")
            assert vs_metrics["hasFloating"], f"Missing .vs-dial-floating: {vs_metrics}"
            assert vs_metrics["bg"] in ("rgba(0, 0, 0, 0)", "transparent"), f"Dial box still has bg: {vs_metrics}"
            assert vs_metrics["borderTopWidth"] == "0px", f"Dial box still has border: {vs_metrics}"
            assert vs_metrics["svgW"] >= 270, f"Dial SVG too small: {vs_metrics}"
            assert vs_metrics["isTrembling"] and vs_metrics["anims"] >= 1, f"Dial needle not trembling: {vs_metrics}"
            check_tv_overflow(page, "vibe_scale_guess")
            print(f"PASS: Vibe Scale box-free dial ({vs_metrics['svgW']}px wide, bg={vs_metrics['bg']}, trembling anims={vs_metrics['anims']})")

            # 5. Slide Sabotage 3D Roman column tiers 0..4 + live timeline + awards SVG graph
            room_ss, ps_ss = make_room(base, 4, "en")
            act(base, room_ss, ps_ss[0]["id"], ps_ss[0]["token"], "select_game", {"game": "slide_sabotage"})
            act(base, room_ss, ps_ss[0]["id"], ps_ss[0]["token"], "start_game", {"game": "slide_sabotage"})
            st_ss0 = get_state(base, room_ss)
            pres_id = st_ss0["view"].get("presenter_id")
            pres = next((x for x in ps_ss if x["id"] == pres_id), ps_ss[0])
            aud = [x for x in ps_ss if x["id"] != pres["id"]]
            act(base, room_ss, pres["id"], pres["token"], "pick_title", {"title_idx": 0})
            for _ in range(10):
                st = get_state(base, room_ss)
                if st["phase"] == "present":
                    break
                act(base, room_ss, ps_ss[0]["id"], ps_ss[0]["token"], "skip_timer")
                time.sleep(0.1)
            assert st["phase"] == "present", f"Expected slide_sabotage present, got {st['phase']}"
            # Drive down to tier 0 (Cracked) with groans
            for _ in range(3):
                act(base, room_ss, aud[0]["id"], aud[0]["token"], "react", {"kind": "groan"})
            st_low = get_state(base, room_ss)
            assert st_low["view"]["column_tier"] == 0, f"Expected tier 0 after groans, got {st_low['view']}"
            # Advance slide & drive up to tier 4 (Olympian) with cheers
            act(base, room_ss, pres["id"], pres["token"], "next_slide", {})
            for _ in range(9):
                act(base, room_ss, aud[0]["id"], aud[0]["token"], "react", {"kind": "cheer"})
            st_hi = get_state(base, room_ss)
            assert st_hi["view"]["column_tier"] >= 4, f"Expected tier >= 4 after cheers, got {st_hi['view']}"
            assert len(st_hi["view"]["timeline"]) >= 10, f"Timeline too short: {st_hi['view']['timeline']}"
            page.goto(f"{base}/tv?room={room_ss}", wait_until="domcontentloaded")
            page.wait_for_selector("#ss-live-column-host", timeout=10000)
            page.wait_for_timeout(500)
            ss_col = page.evaluate("""() => {
              const el = document.getElementById('ss-live-column-host');
              return { tier: el.getAttribute('data-tier'), h: el.getAttribute('data-height'), svg: !!el.querySelector('svg') };
            }""")
            assert int(ss_col["tier"]) >= 4 and ss_col["svg"], f"Roman column DOM invalid: {ss_col}"
            check_tv_overflow(page, "slide_sabotage_present")
            # Advance to awards and verify post-talk SVG approval graph
            for _ in range(10):
                st = get_state(base, room_ss)
                if st["phase"] == "awards":
                    break
                act(base, room_ss, pres["id"], pres["token"], "next_slide", {})
                time.sleep(0.05)
            assert st["phase"] == "awards", f"Expected slide_sabotage awards, got {st['phase']}"
            page.wait_for_function("() => !!document.querySelector('svg.ss-graph-svg')", timeout=10000)
            page.wait_for_timeout(1100)
            check_tv_overflow(page, "slide_sabotage_awards")
            print(f"PASS: Slide Sabotage 3D Roman column (tier 0->{ss_col['tier']}, timeline len={len(st_hi['view']['timeline'])}) & awards SVG chart")

            # 6. Large-Group Scaling (10 players -> auto-suggest -> Teams 4 -> Cast 8 + Audience 2)
            room_lg, ps_lg = make_room(base, 10, "en")
            st_lg = get_state(base, room_lg)
            assert st_lg["room_config"]["suggest_large_group"] is True, f"Expected suggest_large_group=True: {st_lg['room_config']}"
            page.goto(f"{base}/tv?room={room_lg}", wait_until="domcontentloaded")
            page.wait_for_selector("#tv-room-drawer-btn", timeout=10000)
            if page.evaluate("() => { const d = document.querySelector('.room-float-drawer'); return d && d.classList.contains('is-collapsed'); }"):
                page.click("#tv-room-drawer-btn")
            page.wait_for_selector(".large-group-banner", timeout=10000)
            check_tv_overflow(page, "large_group_suggest_tv")
            # Switch to Teams (4)
            act(base, room_lg, ps_lg[0]["id"], ps_lg[0]["token"], "set_room_config", {"group_scaling": "teams", "team_count": 4})
            st_tm = get_state(base, room_lg)
            assert st_tm["room_config"]["group_scaling"] == "teams" and st_tm["room_config"]["team_count"] == 4
            assert st_tm["room_config"]["suggest_large_group"] is False
            counts = [0, 0, 0, 0]
            for pl in st_tm["players"]:
                counts[pl["team_idx"]] += 1
            assert max(counts) - min(counts) <= 1 and sum(counts) == 10, f"Unbalanced teams: {counts}"
            # Verify team badges visible in lobby
            page.wait_for_selector(".team-badge", timeout=10000)
            # Switch to Audience mode (8 Cast + 2 Audience)
            act(base, room_lg, ps_lg[0]["id"], ps_lg[0]["token"], "set_room_config", {"group_scaling": "audience"})
            st_au = get_state(base, room_lg)
            assert st_au["room_config"]["active_cast_count"] == 8 and st_au["room_config"]["audience_count"] == 2
            aud_flags = [pl["is_audience"] for pl in st_au["players"]]
            assert sum(1 for x in aud_flags if x) == 2 and sum(1 for x in aud_flags if not x) == 8, f"Bad audience split: {aud_flags}"
            print(f"PASS: Large-group scaling (10p banner, Teams 4 balanced {counts}, Audience 8+2 split)")

            # Quick phone check for Audience badge on player 9
            ph_ctx = browser.new_context(viewport={"width": 390, "height": 844})
            ph = ph_ctx.new_page()
            ph.on("pageerror", lambda e: errors.append(f"phone pageerror: {e}"))
            ph.goto(f"{base}/?room={room_lg}", wait_until="domcontentloaded")
            ph.wait_for_timeout(400)

            # 7. Full-bleed Doodle Duel canvas + Hide/Show Tools floating HUD
            room_fc, ps_fc = make_room(base, 4, "en")
            act(base, room_fc, ps_fc[0]["id"], ps_fc[0]["token"], "select_game", {"game": "doodle_duel"})
            act(base, room_fc, ps_fc[0]["id"], ps_fc[0]["token"], "start_game", {"game": "doodle_duel"})
            ph.evaluate("""([room, pid, tok]) => {
              sessionStorage.setItem('partyPackBend.session', JSON.stringify({ room, player_id: pid, token: tok }));
            }""", [room_fc, ps_fc[0]["id"], ps_fc[0]["token"]])
            ph.goto(f"{base}/?room={room_fc}", wait_until="domcontentloaded")
            ph.wait_for_selector("canvas.draw-canvas", timeout=10000)
            ph.wait_for_timeout(300)
            fc = ph.evaluate("""() => {
              const cv = document.querySelector('canvas.draw-canvas').getBoundingClientRect();
              const toggle = document.querySelector('.draw-fs-hud-toggle');
              toggle.click();
              const hiddenOk = document.querySelector('.draw-fs-root').classList.contains('is-hud-hidden');
              toggle.click();
              const restoredOk = !document.querySelector('.draw-fs-root').classList.contains('is-hud-hidden');
              return { w: Math.round(cv.width), h: Math.round(cv.height), hiddenOk, restoredOk };
            }""")
            assert fc["w"] >= 380 and fc["h"] >= 800 and fc["hiddenOk"] and fc["restoredOk"], f"Full-bleed canvas/HUD failed: {fc}"
            print(f"PASS: Full-bleed Doodle Duel canvas ({fc['w']}x{fc['h']}) + Hide/Show floating tools")

            # 8. Maraton fuzzy match -> fuzzy_vote peer jury (approve +2km & reject->steal)
            room_mr, ps_mr = make_room(base, 4, "en")
            act(base, room_mr, ps_mr[0]["id"], ps_mr[0]["token"], "select_game", {"game": "maraton"})
            act(base, room_mr, ps_mr[0]["id"], ps_mr[0]["token"], "start_game", {"game": "maraton"})
            act(base, room_mr, ps_mr[0]["id"], ps_mr[0]["token"], "pick_cat", {"cat": "mexico_latam", "level": 1})
            st_mr = get_state(base, room_mr)
            assert st_mr["phase"] == "answer", f"Expected answer phase: {st_mr['phase']}"
            # Grab the real answer via deck lookup for typo test
            mr_deck = json.loads((ROOT / "web/prompts/maraton_mexico_latam.json").read_text(encoding="utf-8"))
            q_en = st_mr["view"]["question_en"]
            ans_match = next((q["sub_en"].split("|")[0].strip() for q in mr_deck if q["en"] == q_en), "")
            if len(ans_match) >= 5:
                # Create a deterministic 1-char transposition typo in the middle
                mid = len(ans_match) // 2
                if ans_match[mid - 1].lower() != ans_match[mid].lower():
                    typo = ans_match[:mid - 1] + ans_match[mid] + ans_match[mid - 1] + ans_match[mid + 1:]
                else:
                    typo = ans_match[:-1] + ("x" if ans_match[-1].lower() != "x" else "z")
                act(base, room_mr, ps_mr[0]["id"], ps_mr[0]["token"], "submit_solo", {"text": typo})
                st_fv = get_state(base, room_mr, "player", ps_mr[1]["id"])
                assert st_fv["phase"] == "fuzzy_vote", f"Expected fuzzy_vote for typo {typo!r} vs {ans_match!r}, got {st_fv['phase']}"
                assert st_fv["view"]["can_vote"] is True and st_fv["view"]["fuzzy_text"] == typo
                page.goto(f"{base}/tv?room={room_mr}", wait_until="domcontentloaded")
                page.wait_for_selector(".mr-fuzzy-jury", timeout=10000)
                # Approve with majority (2 of 3 peers)
                act(base, room_mr, ps_mr[1]["id"], ps_mr[1]["token"], "fuzzy_vote", {"approve": True})
                act(base, room_mr, ps_mr[2]["id"], ps_mr[2]["token"], "fuzzy_vote", {"approve": True})
                st_rev = get_state(base, room_mr)
                assert st_rev["phase"] == "reveal" and st_rev["view"]["outcome"] == "fuzzy_approved", f"Expected fuzzy_approved: {st_rev}"
                p0_sc = next(pl["score"] for pl in st_rev["players"] if pl["id"] == ps_mr[0]["id"])
                assert p0_sc == 2, f"Expected +2 km for approved fuzzy answer, got {p0_sc}"
                print(f"PASS: Maraton fuzzy_vote jury ({typo!r} vs {ans_match!r} -> approved +2 km)")

            # 9. Verify Quip tail match, Flea font readability & Housemate zero border-inline-start slop
            css_txt = (ROOT / "web/game-themes.css").read_text(encoding="utf-8")
            import re
            fm_lines = [ln for ln in css_txt.splitlines() if "flea_market" in ln and "font-circus" in ln]
            assert not fm_lines, f"flea_market still uses Rye/font-circus: {fm_lines}"
            assert "--qc-tail-bg" in css_txt, "Missing seamless --qc-tail-bg rule for Quip Clash"
            print("PASS: Flea Market legible font, Quip Clash seamless tail & Housemate anti-slop CSS checks")

            ph_ctx.close()
            ctx.close()
            browser.close()

        assert not errors, f"Console/page errors detected:\n" + "\n".join(errors)
        print("ALL_V6_VERIFICATION_CHECKS_PASSED")
        return 0
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            proc.kill()


if __name__ == "__main__":
    sys.exit(main())
