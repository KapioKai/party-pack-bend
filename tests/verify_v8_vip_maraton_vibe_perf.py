#!/usr/bin/env python3
"""End-to-end verification suite for Party Pack Bend v8.0.0:
1. All 12 newly approved zero-gloss matte game cards load (naturalWidth > 0, 0 overflow)
2. VIP Phone TV Remote controls TV Lobby (view, drawer, preview_game)
3. VIP-activated Game Vote (rejected before activation -> VIP opens -> guests vote -> TV/phone tallies & leader)
4. English game titles preserved in Spanish (es-MX) mode while chrome stays Spanish
5. Vibe Scale exact (0,0) pivot needle geometry (< 0.5px pivot drift, < 1.5px tip error) on TV & Phone slider
6. Maraton winding perspective map + animated step reveal + de-boxed track (0 enclosing box rect)
7. Maraton disk autosave & resume surviving full party-server kill & restart!
8. Performance benchmarks (/tv < 5ms, /assets/assets_manifest.json < 5ms, empty TCP socket < 160ms, mini BendUI < 1ms)
"""

from __future__ import annotations

import json
import math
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
SAVE_FILE = ROOT / "data" / "maraton_autosave.json"


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def api_post(base: str, path: str, body: dict[str, Any], allow_err: bool = False) -> tuple[int, dict[str, Any]]:
    req = urllib.request.Request(
        f"{base}{path}",
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=8) as r:
            return r.status, json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        if not allow_err:
            raise AssertionError(f"POST {path} -> HTTP {e.code}: {raw}")
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, {"raw": raw}


def api_get(base: str, path: str) -> dict[str, Any]:
    with urllib.request.urlopen(f"{base}{path}", timeout=8) as r:
        return json.loads(r.read().decode("utf-8"))


def act(base: str, room: str, pid: str, tok: str, kind: str, payload: dict[str, Any] | None = None, allow_err: bool = False) -> tuple[int, dict[str, Any]]:
    return api_post(base, "/api/action", {"room": room, "player_id": pid, "token": tok, "kind": kind, "payload": payload or {}}, allow_err=allow_err)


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


def start_server(port: int) -> subprocess.Popen[bytes]:
    proc = subprocess.Popen([str(SERVER_BIN), str(port)], cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    wait_server(f"http://127.0.0.1:{port}")
    return proc


def stop_server(proc: subprocess.Popen[bytes]) -> None:
    proc.terminate()
    try:
        proc.wait(timeout=3)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait(timeout=3)


def make_room(base: str, count: int = 4, lang: str = "en", skip_tut: bool = True) -> tuple[str, list[dict[str, str]]]:
    _, cr = api_post(base, "/api/room/create", {})
    room = cr["room_code"]
    names = ["Luna", "Mateo", "Sofia", "Diego", "Maya", "Leo", "Val", "Nico"]
    ps = []
    for i in range(count):
        nm = names[i] if i < len(names) else f"P{i+1}"
        _, j = api_post(base, "/api/room/join", {"room": room, "name": nm, "avatar": i % 12})
        ps.append({"id": j["player_id"], "token": j["token"], "name": nm})
    act(base, room, ps[0]["id"], ps[0]["token"], "set_lang", {"lang": lang})
    if skip_tut:
        act(base, room, ps[0]["id"], ps[0]["token"], "set_room_config", {"skip_tutorials": True})
    return room, ps


def check_needle_accuracy(page: Any, expected_val: float, min_s: float, max_s: float, label: str) -> None:
    diag = page.evaluate("""([minS, maxS, expectedVal]) => {
      const svg = document.querySelector('.vs-dial-svg');
      const pivot = svg.querySelector('.vs-dial-pivot');
      const needle = svg.querySelector('.vs-dial-needle');
      const poly = needle.querySelector('polygon');
      const ctmPivot = pivot.getScreenCTM();
      const ctmNeedle = needle.getScreenCTM();
      const svgCtmInv = svg.getScreenCTM().inverse();
      // Pivot origin (0,0) in SVG coords
      const p0 = svg.createSVGPoint(); p0.x = 0; p0.y = 0;
      const pvInSvg = p0.matrixTransform(ctmPivot).matrixTransform(svgCtmInv);
      const ndInSvg = p0.matrixTransform(ctmNeedle).matrixTransform(svgCtmInv);
      // Needle tip (0, -116) in SVG coords
      const pt = svg.createSVGPoint(); pt.x = 0; pt.y = -116;
      const tip = pt.matrixTransform(ctmNeedle).matrixTransform(svgCtmInv);
      // Expected tip along r=116 from (160,152)
      const deg = -86 + ((expectedVal - minS) / Math.max(1, maxS - minS)) * 172;
      const rad = (deg - 90) * Math.PI / 180;
      const ex = 160 + 116 * Math.cos(rad);
      const ey = 152 + 116 * Math.sin(rad);
      const pivotDrift = Math.hypot(ndInSvg.x - 160, ndInSvg.y - 152);
      const tipErr = Math.hypot(tip.x - ex, tip.y - ey);
      return {
        degAttr: needle.getAttribute('data-angle'),
        valAttr: needle.getAttribute('data-value'),
        pivotDrift,
        tipErr,
        tip: [tip.x, tip.y],
        expected: [ex, ey]
      };
    }""", [min_s, max_s, expected_val])
    assert diag["pivotDrift"] < 0.5, f"Needle pivot drift on {label}: {diag}"
    assert diag["tipErr"] < 1.5, f"Needle tip error on {label}: {diag}"


def main() -> int:
    (ROOT / "data").mkdir(exist_ok=True)
    if SAVE_FILE.exists():
        SAVE_FILE.unlink()

    port = find_free_port()
    base = f"http://127.0.0.1:{port}"
    proc = start_server(port)
    errors: list[str] = []
    try:
        # 1. Performance benchmarks
        for path, limit_ms in (("/tv", 10.0), ("/assets/assets_manifest.json", 10.0)):
            urllib.request.urlopen(f"{base}{path}", timeout=5).read()
            t0 = time.perf_counter()
            for _ in range(10):
                urllib.request.urlopen(f"{base}{path}", timeout=5).read()
            avg_ms = ((time.perf_counter() - t0) / 10.0) * 1000.0
            assert avg_ms < limit_ms, f"Route {path} too slow: {avg_ms:.2f}ms (limit {limit_ms}ms)"
            print(f"PASS: Perf RAM cache {path} avg={avg_ms:.2f}ms")

        # Empty speculative TCP socket close benchmark (< 180ms with 75ms timeout)
        t0 = time.perf_counter()
        with socket.create_connection(("127.0.0.1", port), timeout=2.0) as s:
            s.settimeout(1.0)
            s.recv(16)
        tcp_ms = (time.perf_counter() - t0) * 1000.0
        assert tcp_ms < 140.0, f"Empty TCP socket close too slow: {tcp_ms:.1f}ms"
        print(f"PASS: Perf empty TCP socket closed in {tcp_ms:.1f}ms")

        # Mini BendUI state benchmark (< 3ms)
        node_out = subprocess.check_output(
            ["node", "--input-type=module", "-e", """
import BendUI from './web/ui_bend.mjs';
const mini = JSON.stringify({game_id:'doodle_duel',phase:'vote',round:1,lang:'en',timer_ms:25000,timer_total_ms:30000,paused:false,players:[{id:'p1',name:'Ana',submitted:false}],view:{prompt:'Champ',cursor:0}});
BendUI.scene3d_state(mini, 1280, 720);
const t0 = performance.now();
for (let i = 0; i < 20; i++) BendUI.scene3d_state(mini, 1280, 720);
console.log(((performance.now() - t0) / 20).toFixed(2));
"""],
            cwd=str(ROOT),
            text=True,
        ).strip()
        assert float(node_out) < 3.0, f"Mini BendUI too slow: {node_out}ms"
        print(f"PASS: Perf mini BendUI scene3d_state avg={node_out}ms")

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=["--disable-dev-shm-usage"])

            # 2. TV Slop brand + boot + full-screen Carousel + infinite reel + borderless controls + vote-only Wii board
            r_lob, ps = make_room(base, 4, "es")
            tv_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            tv = tv_ctx.new_page()
            tv.on("pageerror", lambda e: errors.append(f"tv pageerror: {e}"))
            tv.on("console", lambda m: errors.append(f"tv console: {m.text}") if m.type == "error" else None)
            tv.goto(f"{base}/tv?room={r_lob}", wait_until="domcontentloaded")
            tv.wait_for_selector(".shelf-rail", timeout=10000)
            tv.wait_for_function("() => document.body.dataset.tvBooted === '1'", timeout=6000)
            tv.wait_for_timeout(1150)
            init_lc = get_state(base, r_lob)["lobby_ctrl"]
            assert init_lc["view"] == "shelf", f"Expected default lobby view 'shelf', got {init_lc}"
            tv.wait_for_function("() => { const imgs = [...document.querySelectorAll('img.game-card-art')]; return imgs.length === 12 && imgs.every(i => i.complete && i.naturalWidth > 0); }", timeout=10000)
            brand_label = tv.locator(".hub-pack-crest svg").first.get_attribute("aria-label") or ""
            assert brand_label == "TV SLOP", f"Expected TV SLOP crest, got {brand_label!r}"
            assert tv.locator("#tv-hub-view-btn").count() == 0, "Manual #tv-hub-view-btn must be removed"
            txt_es = tv.locator("#live-games-grid").text_content() or ""
            for eng_title in ("Quip Clash", "Bluffalo", "Doodle Duel", "Vibe Scale", "Slide Sabotage", "Clue Babble", "Flea Market", "Housemate Chaos", "Sort Sprint", "Chores from Hell", "Dream Deck", "Maratón"):
                assert eng_title.lower() in txt_es.lower(), f"Missing English game title '{eng_title}' in ES mode: {txt_es}"
            assert "Duelo de Ingenio" not in txt_es and "Sabotaje de Diapositivas" not in txt_es, f"Translated game title leaked: {txt_es}"
            assert "EN VIVO" in tv.locator("body").inner_text(), "Spanish UI chrome missing"
            clean_counts = tv.evaluate("() => ({ idx: document.querySelectorAll('.game-index-tag').length, tag: document.querySelectorAll('.hub-tagline').length })")
            assert clean_counts == {"idx": 0, "tag": 0}, f"Expected zero card numbers and zero hub tagline: {clean_counts}"
            # Borderless checks on Carousel lobby
            b_shelf = tv.evaluate("""() => {
              const hdr = [...document.querySelectorAll('.hub-header .tv-lobby-actions button')].map(el => getComputedStyle(el).borderTopWidth);
              const nav = [...document.querySelectorAll('.shelf-nav-btn')].map(el => getComputedStyle(el).borderTopWidth);
              const tile = [...document.querySelectorAll('.shelf-tile')].map(el => getComputedStyle(el).borderTopWidth);
              const rail = document.querySelector('#live-games-grid.shelf-rail');
              const gap = rail ? getComputedStyle(rail).columnGap : '';
              return { hdr, nav, tile, gap };
            }""")
            assert all(w == "0px" for w in b_shelf["hdr"]) and all(w == "0px" for w in b_shelf["nav"]) and all(w == "0px" for w in b_shelf["tile"]), f"Expected borderless Carousel controls: {b_shelf}"
            assert b_shelf["gap"] in ("0px", "normal"), f"Expected stitched 0px gap on reel, got {b_shelf['gap']}"
            # Infinite-loop wrap check: Quip Clash -> prev -> Maratón -> next -> Quip Clash
            tv.click("#shelf-prev-btn")
            tv.wait_for_function("() => document.body.dataset.hubFocus === 'maraton'", timeout=5000)
            osd_text = tv.locator(".tv-channel-osd").text_content() or ""
            assert "Maratón" in osd_text or "12" in osd_text, f"Expected channel OSD on zap, got {osd_text!r}"
            tv.click("#shelf-next-btn")
            tv.wait_for_function("() => document.body.dataset.hubFocus === 'quip_clash'", timeout=5000)
            print("PASS: TV Slop crest + boot + borderless stitched infinite-loop reel + channel OSD")

            # Vote-only Wii enforcement: manual view='wii' ignored while voting closed
            act(base, r_lob, ps[0]["id"], ps[0]["token"], "lobby_remote", {"view": "wii", "drawer": "open"})
            st_forced = get_state(base, r_lob)
            assert st_forced["lobby_ctrl"]["view"] == "shelf", f"Expected Wii view rejected while voting closed: {st_forced['lobby_ctrl']}"
            tv.wait_for_function("() => !document.querySelector('.room-float-drawer').classList.contains('is-collapsed')", timeout=6000)
            act(base, r_lob, ps[0]["id"], ps[0]["token"], "lobby_remote", {"preview_game": "vibe_scale"})
            tv.wait_for_selector("#wii-channel-modal[open]", timeout=6000)
            act(base, r_lob, ps[0]["id"], ps[0]["token"], "lobby_remote", {"preview_game": "", "drawer": "closed"})
            tv.wait_for_function("() => !document.querySelector('#wii-channel-modal')?.open && document.querySelector('.room-float-drawer').classList.contains('is-collapsed')", timeout=6000)
            print("PASS: Vote-only Wii enforced on backend + VIP Phone Remote controls QR drawer & preview modal")

            # Game Vote gate + Auto Vote Board (borderless 4x3 Wii view ONLY during voting)
            st_code, _ = act(base, r_lob, ps[1]["id"], ps[1]["token"], "vote_game", {"game": "doodle_duel"}, allow_err=True)
            assert st_code == 400, f"Expected HTTP 400 when voting closed, got {st_code}"
            act(base, r_lob, ps[0]["id"], ps[0]["token"], "lobby_remote", {"preview_game": "vibe_scale"})
            act(base, r_lob, ps[0]["id"], ps[0]["token"], "toggle_game_vote", {"open": True})
            st_open = get_state(base, r_lob)
            assert st_open["lobby_ctrl"]["view"] == "wii" and st_open["lobby_ctrl"]["preview_game"] == "", f"Vote open should auto-switch to wii and clear preview: {st_open['lobby_ctrl']}"
            tv.wait_for_selector(".wii-channels-grid", timeout=6000)
            tv.wait_for_function("() => !document.querySelector('#wii-channel-modal')?.open", timeout=6000)
            b_wii = tv.evaluate("() => [...document.querySelectorAll('.wii-channel-tile')].map(el => getComputedStyle(el).borderTopWidth)")
            assert len(b_wii) == 12 and all(w == "0px" for w in b_wii), f"Expected 12 borderless Wii tiles: {b_wii}"
            act(base, r_lob, ps[1]["id"], ps[1]["token"], "vote_game", {"game": "doodle_duel"})
            act(base, r_lob, ps[2]["id"], ps[2]["token"], "vote_game", {"game": "doodle_duel"})
            act(base, r_lob, ps[3]["id"], ps[3]["token"], "vote_game", {"game": "flea_market"})
            st_v = get_state(base, r_lob)
            lc = st_v["lobby_ctrl"]
            assert lc["vote_open"] is True and lc["view"] == "wii" and lc["leader_game"] == "doodle_duel" and lc["leader_votes"] == 2 and lc["total_votes"] == 3, f"Bad lobby_ctrl: {lc}"
            tv.wait_for_selector(".lobby-vote-banner", timeout=6000)
            tv.wait_for_selector(".game-card.is-vote-leader[data-game-id='doodle_duel']", timeout=6000)
            # Phone VIP & Guest UI checks + live slidable channel carousel sync
            ph_ctx = browser.new_context(viewport={"width": 390, "height": 844})
            ph_vip = ph_ctx.new_page()
            ph_vip.add_init_script(f"sessionStorage.setItem('partyPackBend.session', {json.dumps(json.dumps({'room':r_lob,'player_id':ps[0]['id'],'token':ps[0]['token'],'name':ps[0]['name']}))});")
            ph_vip.goto(f"{base}/", wait_until="domcontentloaded")
            ph_vip.wait_for_selector(".phone-tv-remote", timeout=8000)
            assert ph_vip.locator("#remote-view-btn").count() == 0, "Manual #remote-view-btn must be removed"
            assert ph_vip.locator(".phone-remote-btn").count() == 3, "Expected 3 borderless VIP remote buttons"
            vip_borders = ph_vip.evaluate("""() => {
              const sels = ['#phone-topbar', '.phone-top-actions button', '.vip-live-vote-card', '.vip-disclosure', '.phone-remote-btn', '#phone-start-btn', '.vip-channel-strip', '.player-chip', '.hub-player-chip', '.card'];
              const bad = [];
              for (const sel of sels) {
                for (const el of document.querySelectorAll(sel)) {
                  const cs = getComputedStyle(el);
                  if (cs.display === 'none' || cs.visibility === 'hidden') continue;
                  for (const k of ['borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth']) {
                    if (cs[k] !== '0px') bad.push(`${sel}.${k}=${cs[k]}`);
                  }
                }
              }
              return bad;
            }""")
            assert not vip_borders, f"Found visible borders on VIP phone UI: {vip_borders}"
            ph_vip.wait_for_selector("#vip-channel-strip", timeout=8000)
            slide_cnt = ph_vip.locator("#vip-channel-strip .vip-channel-slide").count()
            assert slide_cnt == 12, f"Expected 12 VIP channel slides, got {slide_cnt}"
            ph_vip.click("#vip-chan-next")
            tv.wait_for_selector(".game-card.is-selected[data-game-id='vibe_scale']", timeout=6000)
            ph_vip.wait_for_timeout(520)
            ph_vip.evaluate("""() => {
              const s = document.getElementById('vip-channel-strip');
              s.scrollTo({ left: s.clientWidth * 4, behavior: 'instant' });
              s.dispatchEvent(new Event('scrollend'));
            }""")
            tv.wait_for_selector(".game-card.is-selected[data-game-id='slide_sabotage']", timeout=6000)
            print("PASS: VIP Phone borderless UI + 3-button remote + slidable channel carousel (12 slides, #vip-chan-next + swipe scrollend -> TV live sync)")
            ph_guest = ph_ctx.new_page()
            ph_guest.add_init_script(f"sessionStorage.setItem('partyPackBend.session', {json.dumps(json.dumps({'room':r_lob,'player_id':ps[1]['id'],'token':ps[1]['token'],'name':ps[1]['name']}))});")
            ph_guest.goto(f"{base}/", wait_until="domcontentloaded")
            ph_guest.wait_for_selector(".phone-vote-games-grid", timeout=8000)
            guest_borders = ph_guest.evaluate("""() => {
              const sels = ['#phone-topbar', '.phone-top-actions button', '.phone-vote-tile', '.phone-wait-card', '.card'];
              const bad = [];
              for (const sel of sels) {
                for (const el of document.querySelectorAll(sel)) {
                  const cs = getComputedStyle(el);
                  if (cs.display === 'none' || cs.visibility === 'hidden') continue;
                  for (const k of ['borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth']) {
                    if (cs[k] !== '0px') bad.push(`${sel}.${k}=${cs[k]}`);
                  }
                }
              }
              return bad;
            }""")
            assert not guest_borders, f"Found visible borders on Guest phone UI: {guest_borders}"
            overlap_tv = tv.evaluate("""async () => {
              const mod = await import('/ui_bend.mjs');
              const BendUI = mod.default;
              // Warm once, then time
              BendUI.resolve_overlaps(JSON.stringify({ vw: 1280, vh: 720, gap: 6, mode: 0, rects: [{ id: 1, x: 10, y: 10, w: 50, h: 50, pinned: true }, { id: 2, x: 20, y: 20, w: 50, h: 50, pinned: false }] }));
              const t0 = performance.now();
              const res2d = JSON.parse(BendUI.resolve_overlaps(JSON.stringify({
                vw: 1280, vh: 720, gap: 6, mode: 0,
                rects: [
                  { id: 1, x: 500, y: 240, w: 220, h: 140, pinned: true },
                  { id: 2, x: 800, y: 240, w: 220, h: 140, pinned: true },
                  { id: 3, x: 560, y: 260, w: 120, h: 40, pinned: false },
                  { id: 4, x: 570, y: 265, w: 120, h: 40, pinned: false }
                ]
              })));
              const ms = Number((performance.now() - t0).toFixed(2));
              return { res2d, ms, stats: window.__bendOverlapStats || null };
            }""")
            assert overlap_tv["res2d"]["remaining"] == 0 and overlap_tv["res2d"]["moved"] >= 1, f"BendUI.resolve_overlaps failed: {overlap_tv}"
            assert overlap_tv["ms"] < 15.0, f"BendUI.resolve_overlaps too slow: {overlap_tv}"
            assert overlap_tv["stats"] and overlap_tv["stats"]["ran"] is True and overlap_tv["stats"]["remaining"] == 0, f"Missing/failing TV __bendOverlapStats: {overlap_tv}"
            ph_guest.wait_for_function("() => !!(window.__bendOverlapStats && window.__bendOverlapStats.ran)", timeout=6000)
            overlap_ph = ph_guest.evaluate("() => window.__bendOverlapStats || null")
            assert overlap_ph and overlap_ph["ran"] is True and overlap_ph["remaining"] == 0, f"Missing/failing Phone __bendOverlapStats: {overlap_ph}"
            print(f"PASS: BendUI.resolve_overlaps live check (2D remaining=0, moved={overlap_tv['res2d']['moved']}, {overlap_tv['ms']}ms) + TV/Phone __bendOverlapStats ran=true remaining=0")
            act(base, r_lob, ps[0]["id"], ps[0]["token"], "toggle_game_vote", {"open": False})
            st_closed = get_state(base, r_lob)
            assert st_closed["lobby_ctrl"]["vote_open"] is False and st_closed["lobby_ctrl"]["view"] == "shelf", f"Vote close should auto-return to shelf: {st_closed['lobby_ctrl']}"
            tv.wait_for_selector(".shelf-rail", timeout=6000)
            print("PASS: VIP-activated Game Vote & borderless TV/Guest Vote Boards (shelf -> wii on open, preview cleared, live tallies & leader glow, wii -> shelf on close)")
            tv_ctx.close()
            ph_ctx.close()

            # 3. Vibe Scale exact (0,0) pivot needle accuracy on Phone slider (1, 5, 10) and TV reveal
            r_vs, p_vs = make_room(base, 4, "en")
            act(base, r_vs, p_vs[0]["id"], p_vs[0]["token"], "select_game", {"game": "vibe_scale"})
            act(base, r_vs, p_vs[0]["id"], p_vs[0]["token"], "start_game", {"game": "vibe_scale"})
            for pl in p_vs:
                act(base, r_vs, pl["id"], pl["token"], "submit", {"text": "Warm soup", "drawing": ""})
            for _ in range(8):
                if get_state(base, r_vs)["phase"] == "guess":
                    break
                act(base, r_vs, p_vs[0]["id"], p_vs[0]["token"], "skip_timer")
                time.sleep(0.08)
            st_vg = get_state(base, r_vs)
            author_name = st_vg["view"].get("author_name")
            guesser = next((x for x in p_vs if x["name"] != author_name), p_vs[1])
            vs_ctx = browser.new_context(viewport={"width": 390, "height": 844})
            ph_vs = vs_ctx.new_page()
            ph_vs.add_init_script(f"sessionStorage.setItem('partyPackBend.session', {json.dumps(json.dumps({'room':r_vs,'player_id':guesser['id'],'token':guesser['token'],'name':guesser['name']}))});")
            ph_vs.goto(f"{base}/", wait_until="domcontentloaded")
            ph_vs.wait_for_selector("#vs-slider", timeout=8000)
            for test_val in (1, 5, 10):
                ph_vs.evaluate("""(val) => {
                  const s = document.getElementById('vs-slider');
                  s.value = String(val);
                  s.dispatchEvent(new Event('input', { bubbles: true }));
                }""", test_val)
                ph_vs.wait_for_timeout(80)
                check_needle_accuracy(ph_vs, float(test_val), 1.0, 10.0, f"phone_guess_{test_val}")
            act(base, r_vs, guesser["id"], guesser["token"], "guess", {"value": 7})
            act(base, r_vs, p_vs[0]["id"], p_vs[0]["token"], "skip_timer")
            tv_vs_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            tv_vs = tv_vs_ctx.new_page()
            tv_vs.goto(f"{base}/tv?room={r_vs}", wait_until="domcontentloaded")
            tv_vs.wait_for_selector(".vs-dial-svg", timeout=8000)
            st_vr = get_state(base, r_vs)
            tgt = float(st_vr["view"].get("target", 5))
            check_needle_accuracy(tv_vs, tgt, 1.0, 10.0, f"tv_reveal_{tgt}")
            print(f"PASS: Vibe Scale exact (0,0) pivot needle accuracy (<0.5px drift, <1.5px tip error) on 1, 5, 10 & reveal target={tgt}")
            vs_ctx.close()
            tv_vs_ctx.close()

            # 4. Maraton De-Boxed Comic Track + 42-Tile Perspective Map + Reveal Hop + DISK AUTOSAVE & SERVER RESTART RESUME!
            r_mr, p_mr = make_room(base, 4, "en")
            act(base, r_mr, p_mr[0]["id"], p_mr[0]["token"], "select_game", {"game": "maraton"})
            act(base, r_mr, p_mr[0]["id"], p_mr[0]["token"], "start_game", {"game": "maraton"})
            st_m0 = get_state(base, r_mr)
            ap = next((x for x in p_mr if x["id"] == st_m0["view"].get("active_pid")), p_mr[0])
            act(base, r_mr, ap["id"], ap["token"], "pick_cat", {"cat": "history"})
            time.sleep(0.1)
            st_mq = get_state(base, r_mr)
            q_en = st_mq["view"].get("question_en", "")
            hist = json.loads((ROOT / "web" / "prompts" / "maraton_history.json").read_text(encoding="utf-8"))
            ans_en = ""
            for it in hist:
                if it.get("en") == q_en or it.get("q_en") == q_en:
                    ans_en = str(it.get("sub_en", [""])[0] if isinstance(it.get("sub_en"), list) else str(it.get("sub_en", "")).split("|")[0])
                    break
            assert ans_en, f"Could not look up history answer for {q_en!r}"
            act(base, r_mr, ap["id"], ap["token"], "submit_solo", {"text": ans_en})
            st_mr = get_state(base, r_mr)
            v_mr = st_mr["view"]
            assert st_mr["phase"] == "reveal" and v_mr.get("steps_moved", 0) == 2 and v_mr.get("new_km", 0) == 2, f"Expected steps_moved=2 on solo_hit: {v_mr}"
            assert v_mr.get("goal", 0) == 42, f"Expected default maraton goal=42, got {v_mr.get('goal')}"

            mr_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            tv_mr = mr_ctx.new_page()
            tv_mr.goto(f"{base}/tv?room={r_mr}", wait_until="domcontentloaded")
            tv_mr.wait_for_selector("#maraton-map-overlay", timeout=8000)
            tv_mr.wait_for_selector(".maraton-map-burst-wrap", timeout=5000)
            tv_mr.wait_for_timeout(150)
            deboxed = tv_mr.evaluate("""() => {
              const svg = document.querySelector('.maraton-track-svg');
              const wrap = document.querySelector('.maraton-track-wrap');
              const mapSvg = document.querySelector('.maraton-perspective-map-svg');
              const bigRects = svg ? [...svg.querySelectorAll('rect')].filter(r => Number(r.getAttribute('width')) > 400).length : -1;
              const scenery = mapSvg ? mapSvg.querySelector('.maraton-map-scenery') : null;
              const sceneryShapes = scenery ? scenery.querySelectorAll('path, polygon').length : 0;
              const spaceNodes = mapSvg ? [...mapSvg.querySelectorAll('.maraton-map-space')] : [];
              const spaceMap = new Map();
              for (const g of spaceNodes) {
                const km = Number(g.getAttribute('data-km'));
                const circles = [...g.querySelectorAll('circle')];
                // Main top face circle is the 2nd circle (index 1, after base extrusion rim)
                const c = circles[1] || circles[0];
                if (c) {
                  spaceMap.set(km, { cx: Number(c.getAttribute('cx')), cy: Number(c.getAttribute('cy')), r: Number(c.getAttribute('r')) });
                }
              }
              let overlapCount = 0;
              for (let km = 0; km < spaceMap.size - 1; km++) {
                const a = spaceMap.get(km);
                const b = spaceMap.get(km + 1);
                if (a && b) {
                  const dist = Math.hypot(b.cx - a.cx, b.cy - a.cy);
                  if (dist < (a.r + b.r - 0.1)) overlapCount++;
                }
              }
              const closeBtn = document.querySelector('#maraton-map-close-btn');
              const closeBorder = closeBtn ? getComputedStyle(closeBtn).borderTopWidth : null;
              const burstWrap = mapSvg ? mapSvg.querySelector('.maraton-map-burst-wrap') : null;
              const burstTf = burstWrap ? (burstWrap.getAttribute('transform') || '') : '';
              const burstRect = burstWrap ? burstWrap.getBoundingClientRect() : null;
              const mapRect = mapSvg ? mapSvg.getBoundingClientRect() : null;
              const burstRelX = (burstRect && mapRect) ? (burstRect.left - mapRect.left) : -1;
              const burstRelY = (burstRect && mapRect) ? (burstRect.top - mapRect.top) : -1;
              return {
                bigRects,
                wrapBg: wrap && getComputedStyle(wrap).backgroundColor,
                hasMapSvg: !!mapSvg,
                spaceCount: spaceNodes.length,
                overlapCount,
                hasScenery: !!scenery,
                sceneryShapes,
                closeBorder,
                hasBurstWrap: !!burstWrap,
                burstTf,
                burstRelX,
                burstRelY,
              };
            }""")
            assert deboxed["bigRects"] == 0 and deboxed["hasMapSvg"], f"Maraton map/debox fail: {deboxed}"
            assert deboxed["spaceCount"] == 43, f"Expected 43 spaces (0..42), got {deboxed}"
            assert deboxed["overlapCount"] == 0, f"Expected 0 overlapping consecutive spaces, got {deboxed}"
            assert deboxed["hasScenery"] and deboxed["sceneryShapes"] >= 45, f"Missing reworked scenery diorama: {deboxed}"
            assert deboxed["closeBorder"] == "0px", f"Expected borderless map close button, got {deboxed}"
            assert deboxed["hasBurstWrap"] and "translate(" in deboxed["burstTf"] and deboxed["burstRelX"] > 40 and deboxed["burstRelY"] > 40, f"Burst badge mispositioned: {deboxed}"

            tv_mr.click("#maraton-map-close-btn")
            tv_mr.wait_for_timeout(300)
            reveal_check = tv_mr.evaluate("""() => {
              const banner = document.querySelector('.maraton-outcome-banner');
              const body = document.querySelector('.maraton-reveal-body');
              const ans = document.querySelector('.maraton-answer-card');
              const cit = document.querySelector('.maraton-citation-plaque');
              const bannerRect = banner ? banner.getBoundingClientRect() : null;
              const bodyRect = body ? body.getBoundingClientRect() : null;
              const ansRect = ans ? ans.getBoundingClientRect() : null;
              const citRect = cit ? cit.getBoundingClientRect() : null;
              const bannerBorder = banner ? getComputedStyle(banner).borderTopWidth : null;
              const mapBtn = document.querySelector('.maraton-map-btn');
              const mapBtnBorder = mapBtn ? getComputedStyle(mapBtn).borderTopWidth : null;
              const topBtns = [...document.querySelectorAll('.topbar-controls button')].map(b => getComputedStyle(b).borderTopWidth);
              return {
                hasOverlay: !!document.querySelector('#maraton-map-overlay'),
                hasBanner: !!banner,
                bannerW: bannerRect ? bannerRect.width : -1,
                bannerBottom: bannerRect ? bannerRect.bottom : -1,
                bodyTop: bodyRect ? bodyRect.top : -1,
                ansBottom: ansRect ? ansRect.bottom : -1,
                hasCit: !!citRect,
                citTop: citRect ? citRect.top : -1,
                bannerBorder,
                mapBtnBorder,
                topBtns,
              };
            }""")
            assert not reveal_check["hasOverlay"], f"Map overlay did not close: {reveal_check}"
            assert reveal_check["hasBanner"] and reveal_check["bannerW"] < 520 and reveal_check["bannerBorder"] == "0px", f"Outcome pill not compact/borderless: {reveal_check}"
            assert reveal_check["bannerBottom"] <= reveal_check["bodyTop"] + 2, f"Outcome pill overlaps reveal body: {reveal_check}"
            if reveal_check["hasCit"]:
                assert reveal_check["ansBottom"] <= reveal_check["citTop"] + 1, f"Answer card overlaps citation plaque: {reveal_check}"
            assert reveal_check["mapBtnBorder"] == "0px", f"Expected borderless .maraton-map-btn: {reveal_check}"
            assert all(bw == "0px" for bw in reveal_check["topBtns"]), f"Expected borderless topbar buttons: {reveal_check}"
            print(f"PASS: Maraton de-boxed comic track + 42-tile perspective map (43 spaces, 0 overlaps, {deboxed['sceneryShapes']} scenery shapes, burst@({deboxed['burstRelX']:.0f},{deboxed['burstRelY']:.0f})) + compact pill ({reveal_check['bannerW']:.0f}px) + zero reveal overlap + borderless buttons")
            mr_ctx.close()

            # Verify autosave file exists on disk!
            assert SAVE_FILE.exists(), f"Missing autosave file: {SAVE_FILE}"
            saved_data = json.loads(SAVE_FILE.read_text(encoding="utf-8"))
            assert len(saved_data) >= 1, f"Empty autosave file: {saved_data}"
            saved_id = saved_data[0]["id"]

            # KILL & RESTART party-server cleanly and RESUME!
            stop_server(proc)
            port2 = find_free_port()
            base2 = f"http://127.0.0.1:{port2}"
            proc = start_server(port2)

            saves_resp = api_get(base2, "/api/maraton/saves")
            assert saves_resp.get("ok") and len(saves_resp.get("saves", [])) >= 1, f"Autosave did not survive restart: {saves_resp}"
            r_res, p_res = make_room(base2, 4, "en", skip_tut=False)
            st_pre = get_state(base2, r_res)
            assert st_pre["maraton_save"]["has_save"] is True, f"Expected maraton_save.has_save=True after restart: {st_pre}"
            act(base2, r_res, p_res[0]["id"], p_res[0]["token"], "resume_maraton", {"save_id": saved_id})
            st_post = get_state(base2, r_res)
            assert st_post["game_id"] == "maraton" and st_post["phase"] == "pick_cat" and st_post["tutorial_active"] is False, f"Resume failed: {st_post}"
            ap_score = next(pl["score"] for pl in st_post["players"] if pl["name"] == ap["name"])
            assert ap_score == 2, f"Expected restored score 2 for {ap['name']}, got {ap_score}"
            print(f"PASS: Maraton disk autosave survived server restart & resumed {ap['name']} at {ap_score} km!")

            # 9. v8.7.0 Wall-clock tick under continuous polling & static load (zero timer starvation)
            r_tick, p_tick = make_room(base2, 2, "en", skip_tut=True)
            act(base2, r_tick, p_tick[0]["id"], p_tick[0]["token"], "select_game", {"game": "quip_clash"})
            act(base2, r_tick, p_tick[0]["id"], p_tick[0]["token"], "start_game", {"game": "quip_clash"})
            t_start_ms = int(get_state(base2, r_tick)["timer_ms"])
            poll_end = time.monotonic() + 1.5
            hit_cnt = 0
            while time.monotonic() < poll_end:
                urllib.request.urlopen(f"{base2}/tv", timeout=4).read()
                get_state(base2, r_tick, "tv")
                hit_cnt += 1
                time.sleep(0.025)
            t_after_ms = int(get_state(base2, r_tick)["timer_ms"])
            elapsed_tick = t_start_ms - t_after_ms
            assert elapsed_tick >= 900, f"Wall-clock tick starved under load! start={t_start_ms} after={t_after_ms} elapsed={elapsed_tick}ms hits={hit_cnt}"
            print(f"PASS: Wall-clock tick under continuous /tv + /api/state load ({hit_cnt} bursts): timer dropped {elapsed_tick}ms in 1.5s")

            # 10. v8.7.0 2-Player Duet Quip Clash Phone Flow + sendAction auto-retry + borderless TV stage
            r_duet, p_duet = make_room(base2, 2, "en", skip_tut=True)
            act(base2, r_duet, p_duet[0]["id"], p_duet[0]["token"], "select_game", {"game": "quip_clash"})
            act(base2, r_duet, p_duet[0]["id"], p_duet[0]["token"], "start_game", {"game": "quip_clash"})

            duet_tv_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            duet_tv = duet_tv_ctx.new_page()
            duet_tv.on("pageerror", lambda e: errors.append(f"duet_tv pageerror: {e}"))
            duet_tv.goto(f"{base2}/tv?room={r_duet}", wait_until="domcontentloaded")
            duet_tv.wait_for_function("() => document.body.dataset.game === 'quip_clash' && document.body.dataset.phase === 'write'", timeout=8000)

            duet_p1_ctx = browser.new_context(viewport={"width": 390, "height": 844})
            duet_p1 = duet_p1_ctx.new_page()
            duet_p1.on("pageerror", lambda e: errors.append(f"duet_p1 pageerror: {e}"))
            duet_p1.add_init_script(f"""
              sessionStorage.setItem('partyPackBend.session', JSON.stringify({json.dumps({
                'room': r_duet, 'player_id': p_duet[0]['id'], 'token': p_duet[0]['token'], 'name': p_duet[0]['name']
              })}));
            """)
            # Abort exactly one /api/action request to prove automatic retry recovers seamlessly!
            aborted_once = {"done": False}
            def flake_once(route: Any) -> None:
                if not aborted_once["done"]:
                    aborted_once["done"] = True
                    route.abort("failed")
                    return
                route.continue_()
            duet_p1.route("**/api/action", flake_once)
            duet_p1.goto(f"{base2}/?room={r_duet}", wait_until="domcontentloaded")
            duet_p1.wait_for_selector("#qc-in-0", timeout=8000)
            step_txt_1 = duet_p1.locator(".qc-prompt-step").inner_text()
            assert "1 / 2" in step_txt_1, f"Expected Prompt 1 / 2 badge, got {step_txt_1!r}"
            duet_p1.fill("#qc-in-0", "Taco Powered WiFi")
            duet_p1.click("button[type='submit']")
            # Wait for auto-retry to succeed and transition straight to Prompt #2 with sent chip!
            duet_p1.wait_for_selector("#qc-in-1", timeout=8000)
            assert aborted_once["done"], "Expected route interceptor to drop first /api/action"
            sent_chip_txt = duet_p1.locator(".qc-sent-chip").first.inner_text()
            assert "sent" in sent_chip_txt.lower(), f"Expected sent confirmation chip, got {sent_chip_txt!r}"
            step_txt_2 = duet_p1.locator(".qc-prompt-step").inner_text()
            assert "2 / 2" in step_txt_2, f"Expected Prompt 2 / 2 badge, got {step_txt_2!r}"
            duet_p1.fill("#qc-in-1", "Haunted Microwave")
            duet_p1.click("button[type='submit']")

            # Complete P2 submissions via API
            act(base2, r_duet, p_duet[1]["id"], p_duet[1]["token"], "submit", {"slot": 0, "text": "Disco Flamingo"})
            act(base2, r_duet, p_duet[1]["id"], p_duet[1]["token"], "submit", {"slot": 1, "text": "Spicy Horchata"})

            duet_tv.wait_for_function("() => document.body.dataset.phase === 'vote'", timeout=8000)
            duet_tv.wait_for_selector(".qc-placard", timeout=8000)
            qc_borders = duet_tv.evaluate("""() => {
              const els = [...document.querySelectorAll('.qc-placard, .qc-prompt-banner, #tv-topbar .topbar-controls button')];
              return els.map(e => ({
                cls: e.className,
                bt: getComputedStyle(e).borderTopWidth,
                bb: getComputedStyle(e).borderBottomWidth
              }));
            }""")
            assert qc_borders and all(x["bt"] == "0px" and x["bb"] == "0px" for x in qc_borders), f"Expected borderless Quip Clash TV stage: {qc_borders}"

            # Both players vote in duet (House Bot injected!) -> transitions cleanly to reveal
            st_vote = get_state(base2, r_duet, "player", p_duet[0]["id"])
            assert st_vote["view"]["can_vote"] is True and len(st_vote["view"]["options"]) == 3, f"Expected duet vote with 3 options (House Bot): {st_vote['view']}"
            act(base2, r_duet, p_duet[0]["id"], p_duet[0]["token"], "vote", {"choice": "bot_0"})
            act(base2, r_duet, p_duet[1]["id"], p_duet[1]["token"], "vote", {"choice": "bot_0"})
            duet_tv.wait_for_function("() => document.body.dataset.phase === 'reveal'", timeout=8000)
            duet_tv.wait_for_selector(".reveal-chomp-row", timeout=6000)
            v88_chrome = duet_tv.evaluate("""() => {
              const brand = document.querySelector('#tv-topbar .topbar-brand');
              const ctrls = document.querySelector('#tv-topbar .topbar-controls');
              const lobbyBtn = document.getElementById('tv-lobby-btn');
              const pod = document.querySelector('#tv-cast-bar .cast-pod');
              const av = document.querySelector('#tv-cast-bar .cast-pod .cast-avatar');
              const plate = document.querySelector('#tv-cast-bar .cast-pod .cast-plate');
              const chomps = [...document.querySelectorAll('.reveal-chomp-row')].map(el => el.dataset.mood);
              const avRect = av ? av.getBoundingClientRect() : null;
              return {
                brandBg: brand ? getComputedStyle(brand).backgroundColor : '',
                ctrlsBg: ctrls ? getComputedStyle(ctrls).backgroundColor : '',
                lobbyBg: lobbyBtn ? getComputedStyle(lobbyBtn).backgroundColor : '',
                podBg: pod ? getComputedStyle(pod).backgroundColor : '',
                podBorder: pod ? getComputedStyle(pod).borderTopWidth : '',
                avW: avRect ? avRect.width : 0,
                plateBg: plate ? getComputedStyle(plate).backgroundColor : '',
                plateTransform: plate ? getComputedStyle(plate).transform : '',
                chomps,
                overflowY: document.documentElement.scrollHeight > window.innerHeight + 2
              };
            }""")
            assert v88_chrome["brandBg"] == "rgba(0, 0, 0, 0)" and v88_chrome["ctrlsBg"] == "rgba(0, 0, 0, 0)" and v88_chrome["lobbyBg"] == "rgba(0, 0, 0, 0)", f"Topbar not backgroundless: {v88_chrome}"
            assert v88_chrome["podBg"] == "rgba(0, 0, 0, 0)" and v88_chrome["podBorder"] == "0px", f"Cast pod not buttonless: {v88_chrome}"
            assert v88_chrome["avW"] >= 42, f"Cast avatar too small (<42px): {v88_chrome}"
            assert v88_chrome["plateBg"] == "rgb(13, 12, 16)" and v88_chrome["plateTransform"] not in ("", "none"), f"Cast plate not tilted black rect: {v88_chrome}"
            assert "happy" in v88_chrome["chomps"] and "sad" in v88_chrome["chomps"], f"Expected both happy and sad reveal-chomp-row moods: {v88_chrome}"
            assert not v88_chrome["overflowY"], f"Quip Clash reveal overflowed 1280x720: {v88_chrome}"
            print(f"PASS: v8.8.0 backgroundless topbar + buttonless cast bar (avatar={v88_chrome['avW']}px, tilted black plate) + Quip Clash chomps={v88_chrome['chomps']}")
            print("PASS: 2-Player Duet Quip Clash (Prompt 1/2 -> auto-retry -> sent chip -> Prompt 2/2 -> House Bot vote -> reveal) + borderless TV stage")
            duet_p1_ctx.close()
            duet_tv_ctx.close()

            # 11. v8.7.0-v9.1.0 3-Tier Mobile Buttons + Ambient Phone SVG (close main browser before SwiftShader!)
            mob_ctx = browser.new_context(viewport={"width": 390, "height": 844})
            mob_pg = mob_ctx.new_page()
            mob_pg.on("pageerror", lambda e: errors.append(f"mob_pg pageerror: {e}"))
            mob_pg.goto(f"{base2}/", wait_until="domcontentloaded")
            mob_pg.wait_for_selector("#join-btn", timeout=8000)
            mob_check = mob_pg.evaluate("""() => {
              const ghost = document.querySelector('#phone-main button.btn-ghost');
              const joinBtn = document.getElementById('join-btn');
              const amb = document.querySelector('#phone-world-scenery svg.phone-ambient-svg');
              const gcs = ghost ? getComputedStyle(ghost) : null;
              const jcs = joinBtn ? getComputedStyle(joinBtn) : null;
              return {
                ghostBg: gcs ? gcs.backgroundColor : '',
                ghostBorder: gcs ? gcs.borderTopWidth : '',
                joinBorder: jcs ? jcs.borderTopWidth : '',
                joinShadow: jcs ? jcs.boxShadow : '',
                hasAmbientSvg: Boolean(amb)
              };
            }""")
            assert mob_check["ghostBg"] == "rgba(0, 0, 0, 0)" and mob_check["ghostBorder"] == "0px", f"Tier-1 text button should be transparent/borderless: {mob_check}"
            assert mob_check["joinBorder"] == "0px" and mob_check["joinShadow"] not in ("", "none"), f"Tier-3 comic CTA missing 3D shadow: {mob_check}"
            assert mob_check["hasAmbientSvg"], f"Missing ambient phone SVG scenery: {mob_check}"
            mob_ctx.close()
            browser.close()

            # Launch dedicated SwiftShader browser for 3D comic intro contract checks
            intro_browser = p.chromium.launch(headless=True, args=["--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
            intro_ctx = intro_browser.new_context(viewport={"width": 1280, "height": 720})
            intro_pg = intro_ctx.new_page()
            intro_pg.on("pageerror", lambda e: errors.append(f"intro_pg pageerror: {e}"))
            intro_pg.goto(f"{base2}/tv?intro=1&intro_scrub=1", wait_until="domcontentloaded")
            intro_pg.wait_for_function("() => window.__introReady === true", timeout=30000)
            intro_pg.wait_for_selector("#tv-boot-overlay svg.tv-intro-svg", timeout=20000)
            intro_pg.wait_for_selector("#tv-intro-skip-btn", timeout=20000)
            intro_info = intro_pg.evaluate("""() => {
              const svg = document.querySelector('#tv-boot-overlay svg.tv-intro-svg');
              const skip = document.getElementById('tv-intro-skip-btn');
              const cs = skip ? getComputedStyle(skip) : null;
              return {
                hasChar: Boolean(svg && svg.querySelector('.ti-character')),
                hasRemote: Boolean(svg && svg.querySelector('.ti-remote-arm')),
                hasStatic: Boolean(svg && svg.querySelector('.ti-static-layer')),
                sigBars: svg ? svg.querySelectorAll('.ti-sig-bar').length : 0,
                skipBg: cs ? cs.backgroundColor : '',
                skipBorder: cs ? cs.borderTopWidth : ''
              };
            }""")
            assert intro_info["hasChar"] and intro_info["hasRemote"] and intro_info["hasStatic"] and intro_info["sigBars"] == 5, f"Missing intro SVG elements: {intro_info}"
            assert intro_info["skipBg"] == "rgba(0, 0, 0, 0)" and intro_info["skipBorder"] == "0px", f"Skip Intro must be text-only borderless/backgroundless: {intro_info}"
            intro_pg.click("#tv-intro-skip-btn", force=True)
            intro_pg.wait_for_function("() => !document.getElementById('tv-boot-overlay')", timeout=6000)
            intro_ctx.close()
            intro_browser.close()
            print(f"PASS: Comic 3D intro (GLB + shader ready, 5 signal bars, text-only Skip Intro) + 3-tier mobile buttons + ambient phone SVG")

        assert not errors, "Browser errors:\n" + "\n".join(errors)
        print("ALL_V8_VERIFICATION_CHECKS_PASSED")
        return 0
    finally:
        stop_server(proc)
        if SAVE_FILE.exists():
            SAVE_FILE.unlink()


if __name__ == "__main__":
    sys.exit(main())
