#!/usr/bin/env python3
"""v5.0.0 Design, Zero-Emoji, Spiral Wheel, Full-Screen Drawing & TV Contrast Verification."""
from __future__ import annotations

import json
import re
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SERVER_BIN = ROOT / "party-server"
ART = Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/eda21bc1-cab1-4a15-b5b2-8785d451a5f6")

EMOJI_JS = r"""() => {
  const re = /[\u{1F1E0}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{23E9}-\u{23FA}\u{2B50}\u{2B55}\u{FE0F}]/gu;
  const txt = document.body.innerText || '';
  const hits = txt.match(re) || [];
  return hits;
}"""

WCAG_JS = r"""(selector) => {
  const el = document.querySelector(selector);
  if (!el) return null;
  const parseRgb = (s) => {
    const m = s && s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/);
    if (!m) return null;
    return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
  };
  const effectiveBg = (node) => {
    let cur = node;
    while (cur && cur !== document.documentElement) {
      const c = parseRgb(getComputedStyle(cur).backgroundColor);
      if (c && c[3] >= 0.85) return c;
      cur = cur.parentElement;
    }
    return [14, 18, 34, 1];
  };
  const lin = (c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const lum = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  const fg = parseRgb(getComputedStyle(el).color);
  const bg = effectiveBg(el);
  if (!fg || !bg) return null;
  const l1 = Math.max(lum(fg), lum(bg));
  const l2 = Math.min(lum(fg), lum(bg));
  return {
    ratio: Number(((l1 + 0.05) / (l2 + 0.05)).toFixed(2)),
    fg: getComputedStyle(el).color,
    bg: `rgb(${bg[0]}, ${bg[1]}, ${bg[2]})`,
    fontSize: getComputedStyle(el).fontSize,
    fontFamily: getComputedStyle(el).fontFamily,
  };
}"""


def log(msg: str) -> None:
    print(f"[v5] {msg}", flush=True)


def pick_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


class Api:
    def __init__(self, base: str) -> None:
        self.base = base

    def post(self, path: str, data: dict) -> dict:
        req = urllib.request.Request(
            self.base + path,
            data=json.dumps(data).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=10) as r:
            return json.loads(r.read().decode("utf-8"))

    def create_room(self, lang: str = "en") -> str:
        return str(self.post("/api/room/create", {"lang": lang})["room_code"])

    def join(self, room: str, name: str) -> dict:
        return self.post("/api/room/join", {"room": room, "name": name})

    def action(self, room: str, player: dict, kind: str, payload: dict | None = None) -> dict:
        res = self.post("/api/action", {
            "room": room,
            "player_id": player["player_id"],
            "token": player["token"],
            "kind": kind,
            "payload": payload or {},
        })
        if kind == "start_game" and res.get("ok"):
            self.post("/api/action", {
                "room": room,
                "player_id": player["player_id"],
                "token": player["token"],
                "kind": "skip_tutorial",
                "payload": {},
            })
        return res

    def state(self, room: str, role: str = "tv", player: dict | None = None) -> dict:
        q = f"/api/state?room={room}&role={role}&ver=0"
        if player:
            q += f"&player={player['player_id']}"
        with urllib.request.urlopen(self.base + q, timeout=10) as r:
            return json.loads(r.read().decode("utf-8"))


def wait_server(base: str, proc: subprocess.Popen) -> None:
    for _ in range(40):
        if proc.poll() is not None:
            raise RuntimeError("Server exited early")
        try:
            with urllib.request.urlopen(f"{base}/tv", timeout=2) as r:
                if r.status == 200:
                    return
        except Exception:
            time.sleep(0.15)
    raise RuntimeError("Server failed to start")


def assert_zero_emojis(page, label: str) -> None:
    hits = page.evaluate(EMOJI_JS)
    assert len(hits) == 0, f"Found emojis on {label}: {hits}"
    log(f"PASS zero emojis on {label}")


def main() -> int:
    port = pick_free_port()
    base = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen([str(SERVER_BIN), str(port)], cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    console_errors: list[str] = []
    page_errors: list[str] = []
    try:
        wait_server(base, proc)
        api = Api(base)
        with sync_playwright() as p:
            browser = p.chromium.launch()

            def watch(page, tag: str) -> None:
                page.on("console", lambda m: console_errors.append(f"{tag}:{m.text}") if m.type == "error" else None)
                page.on("pageerror", lambda e: page_errors.append(f"{tag}:{e}"))

            # 1. TV Hub buttons + zero emojis + 1280x720 fit
            rh = api.create_room("en")
            hp = [api.join(rh, n) for n in ("Ana", "Leo", "Mia", "Sam")]
            tv = browser.new_context(viewport={"width": 1280, "height": 720}).new_page()
            watch(tv, "hub")
            tv.goto(f"{base}/tv?room={rh}", wait_until="domcontentloaded")
            tv.wait_for_selector("#tv-lobby-studio-btn", timeout=20000)
            tv.wait_for_timeout(400)
            assert_zero_emojis(tv, "tv:hub")
            hub_ov = tv.evaluate("() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight })")
            assert hub_ov["sw"] <= 1281 and hub_ov["sh"] <= 721, f"Hub overflow: {hub_ov}"
            tv.screenshot(path=str(ART / "v5_hub_buttons_tv.png"), animations="disabled", timeout=45000)
            log(f"PASS captured v5_hub_buttons_tv.png ({hub_ov})")

            # Phone Lobby zero-emoji check
            ph = browser.new_context(viewport={"width": 390, "height": 844}).new_page()
            watch(ph, "phone-lobby")
            ph.add_init_script(f"sessionStorage.setItem('partyPackBend.session', {json.dumps(json.dumps({'room': rh, 'player_id': hp[0]['player_id'], 'token': hp[0]['token'], 'name': 'Ana'}))});")
            ph.goto(f"{base}/", wait_until="domcontentloaded")
            ph.wait_for_selector("#phone-start-btn", timeout=8000)
            ph.wait_for_timeout(300)
            assert_zero_emojis(ph, "phone:lobby")

            # 2. Clue Babble Descending Spiral Wheel (4 clues + 10 guesses = 14 simultaneous!)
            rc = api.create_room("en")
            cp = [api.join(rc, n) for n in ("Ana", "Leo", "Mia", "Sam", "Kai", "Zoe")]
            api.action(rc, cp[0], "start_game", {"game": "clue_babble"})
            st_c = api.state(rc, "tv")
            pres_name = st_c["view"]["presenter_name"]
            pres = next(x for x in cp if x["player_id"] == next(pl["id"] for pl in st_c["players"] if pl["name"] == pres_name))
            guessers = [x for x in cp if x["player_id"] != pres["player_id"]]
            for clue in ("It is bright and noisy", "Found in a kitchen drawer", "Looks like a tiny spaceship", "You use it every morning"):
                api.action(rc, pres, "add_clue", {"text": clue})
            wrong_guesses = ["Toaster", "Blender", "Spork", "Kettle", "Whisk", "Grater", "Ladle", "Timer", "Funnel", "Peeler"]
            for i, wg in enumerate(wrong_guesses):
                api.action(rc, guessers[i % len(guessers)], "guess", {"text": wg})
            tv.goto(f"{base}/tv?room={rc}", wait_until="domcontentloaded")
            tv.wait_for_selector("#cb-spiral-wheel", timeout=8000)
            tv.wait_for_timeout(500)
            assert_zero_emojis(tv, "tv:clue_babble:spiral")
            sp_diag = tv.evaluate("""() => {
              const nodes = [...document.querySelectorAll('.cb-spiral-node')];
              const hero = document.querySelector('.cb-spiral-node.is-hero');
              const heroRect = hero ? hero.getBoundingClientRect() : null;
              const oob = nodes.filter((n) => {
                const r = n.getBoundingClientRect();
                return r.left < -2 || r.right > window.innerWidth + 2 || r.top < -2 || r.bottom > window.innerHeight + 2;
              }).length;
              const maxY = nodes.reduce((m, n) => Math.max(m, n.getBoundingClientRect().bottom), 0);
              return {
                count: nodes.length,
                oob,
                heroY: heroRect ? Math.round(heroRect.top) : 0,
                maxY: Math.round(maxY),
                sw: document.documentElement.scrollWidth,
                sh: document.documentElement.scrollHeight,
              };
            }""")
            assert sp_diag["count"] >= 12, f"Expected >= 12 spiral nodes, got {sp_diag}"
            assert sp_diag["oob"] == 0, f"Spiral nodes clipped out of viewport: {sp_diag}"
            assert sp_diag["maxY"] > sp_diag["heroY"] + 250, f"Spiral does not descend downward: {sp_diag}"
            assert sp_diag["sw"] <= 1281 and sp_diag["sh"] <= 721, f"Spiral TV overflow: {sp_diag}"
            tv.screenshot(path=str(ART / "v5_clue_spiral_tv.png"), animations="disabled", timeout=45000)
            log(f"PASS captured v5_clue_spiral_tv.png ({sp_diag})")

            # 3. Full-Screen Ergonomic Phone Drawing Studio + Stage 2 Weigh-In Sheet
            rd = api.create_room("en")
            dp1 = api.join(rd, "Ana")
            dp2 = api.join(rd, "Leo")
            api.action(rd, dp1, "start_game", {"game": "doodle_duel"})
            dph = browser.new_context(viewport={"width": 390, "height": 844}).new_page()
            watch(dph, "draw-fs")
            dph.add_init_script(f"sessionStorage.setItem('partyPackBend.session', {json.dumps(json.dumps({'room': rd, 'player_id': dp1['player_id'], 'token': dp1['token'], 'name': 'Ana'}))});")
            dph.goto(f"{base}/", wait_until="domcontentloaded")
            dph.wait_for_selector(".draw-fs-shell canvas.draw-canvas", timeout=8000)
            dph.wait_for_timeout(300)
            assert_zero_emojis(dph, "phone:doodle_duel:draw_fs")
            erg = dph.evaluate("""() => {
              const cv = document.querySelector('canvas.draw-canvas').getBoundingClientRect();
              const clearBtns = [...document.querySelectorAll('.draw-fs-top .draw-clear-layer-btn, .draw-fs-top .draw-clear-all-btn')].map(b => b.getBoundingClientRect());
              const nextBtn = document.querySelector('.dd-next-name-btn').getBoundingClientRect();
              const toolBtns = [...document.querySelectorAll('.draw-fs-tools button')].map(b => b.getBoundingClientRect());
              return {
                isFs: document.body.classList.contains('is-draw-fullscreen'),
                sh: document.documentElement.scrollHeight,
                ih: window.innerHeight,
                sw: document.documentElement.scrollWidth,
                iw: window.innerWidth,
                canvasW: Math.round(cv.width),
                canvasH: Math.round(cv.height),
                clearCount: clearBtns.length,
                clearMaxY: Math.round(Math.max(...clearBtns.map(r => r.bottom), 0)),
                nextY: Math.round(nextBtn.top),
                nextH: Math.round(nextBtn.height),
                minToolH: Math.round(Math.min(...toolBtns.map(r => r.height), 999)),
              };
            }""")
            assert erg["isFs"] and erg["sh"] <= erg["ih"] + 2 and erg["sw"] <= erg["iw"] + 1, f"Fullscreen overflow: {erg}"
            assert erg["canvasW"] >= 380 and erg["canvasH"] >= 800, f"Canvas not full-bleed edge-to-edge: {erg}"
            assert erg["clearCount"] == 2 and erg["clearMaxY"] <= 110, f"Clear buttons not isolated in floating top zone: {erg}"
            assert erg["nextY"] >= 620 and erg["minToolH"] >= 34, f"Floating thumb dock ergonomics failed: {erg}"
            # Draw bold 2-layer cartoon champion!
            box = dph.locator("canvas.draw-canvas").bounding_box()
            dph.mouse.move(box["x"] + box["width"] * 0.25, box["y"] + box["height"] * 0.25)
            dph.mouse.down()
            dph.mouse.move(box["x"] + box["width"] * 0.75, box["y"] + box["height"] * 0.25, steps=6)
            dph.mouse.move(box["x"] + box["width"] * 0.78, box["y"] + box["height"] * 0.75, steps=6)
            dph.mouse.move(box["x"] + box["width"] * 0.22, box["y"] + box["height"] * 0.75, steps=6)
            dph.mouse.move(box["x"] + box["width"] * 0.25, box["y"] + box["height"] * 0.25, steps=6)
            dph.mouse.up()
            dph.locator(".draw-layer-btn").first.click()
            dph.locator(".swatch-btn").nth(3).click()
            dph.mouse.move(box["x"] + box["width"] * 0.35, box["y"] + box["height"] * 0.4)
            dph.mouse.down()
            dph.mouse.move(box["x"] + box["width"] * 0.65, box["y"] + box["height"] * 0.6, steps=6)
            dph.mouse.up()
            dph.wait_for_timeout(150)
            dph.screenshot(path=str(ART / "v5_draw_fullscreen_phone.png"), animations="disabled", timeout=45000)
            log(f"PASS captured v5_draw_fullscreen_phone.png ({erg})")
            dph.locator(".dd-next-name-btn").click()
            dph.wait_for_selector(".dd-name-sheet:not([hidden])", timeout=5000)
            dph.locator(".dd-rand-name-btn").click()
            dph.wait_for_timeout(200)
            assert_zero_emojis(dph, "phone:doodle_duel:name_sheet")
            dph.screenshot(path=str(ART / "v5_draw_name_sheet.png"), animations="disabled", timeout=45000)
            log("PASS captured v5_draw_name_sheet.png")

            # 4. Quip Clash TV Contrast + Space Utilization + Fredoka Reading Font
            rq = api.create_room("en")
            qp = [api.join(rq, n) for n in ("Ana", "Leo", "Mia", "Sam")]
            api.action(rq, qp[0], "start_game", {"game": "quip_clash"})
            for idx, qpl in enumerate(qp):
                qst = api.state(rq, "player", qpl)
                for p_item in qst["view"].get("prompts", []):
                    api.action(rq, qpl, "submit", {"slot": p_item["slot"], "text": f"A Wi-Fi toaster fueled by spicy salsa #{idx}"})
            tv.goto(f"{base}/tv?room={rq}", wait_until="domcontentloaded")
            tv.wait_for_selector(".qc-placard .option-text", timeout=8000)
            tv.wait_for_timeout(400)
            assert_zero_emojis(tv, "tv:quip_clash:vote")
            qc_prompt_wcag = tv.evaluate(WCAG_JS, ".qc-prompt-banner")
            qc_ans_wcag = tv.evaluate(WCAG_JS, ".qc-placard .option-text")
            qc_space = tv.evaluate("""() => {
              const m = document.getElementById('stage-main').getBoundingClientRect();
              const a = document.querySelector('.qc-arena').getBoundingClientRect();
              return { mw: Math.round(m.width), mh: Math.round(m.height), aw: Math.round(a.width), ah: Math.round(a.height), sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight };
            }""")
            assert qc_prompt_wcag["ratio"] >= 7.0, f"Quip prompt contrast < 7: {qc_prompt_wcag}"
            assert qc_ans_wcag["ratio"] >= 7.0, f"Quip answer contrast < 7: {qc_ans_wcag}"
            assert qc_space["sw"] <= 1281 and qc_space["sh"] <= 721, f"Quip TV overflow: {qc_space}"
            tv.screenshot(path=str(ART / "v5_quip_contrast_tv.png"), animations="disabled", timeout=45000)
            log(f"PASS captured v5_quip_contrast_tv.png (prompt={qc_prompt_wcag['ratio']}:1, ans={qc_ans_wcag['ratio']}:1, font={qc_ans_wcag['fontFamily']}, space={qc_space})")

            # 5. Bluffalo 3x2 Full-Space TV Grid + Contrast
            rb = api.create_room("en")
            bp = [api.join(rb, n) for n in ("Ana", "Leo", "Mia", "Sam")]
            api.action(rb, bp[0], "start_game", {"game": "bluffalo"})
            for idx, bpl in enumerate(bp):
                api.action(rb, bpl, "submit", {"text": f"Soggy cheese wheel #{idx}"})
            tv.goto(f"{base}/tv?room={rb}", wait_until="domcontentloaded")
            tv.wait_for_selector(".bf-tiles-grid .bf-tile", timeout=8000)
            tv.wait_for_timeout(400)
            assert_zero_emojis(tv, "tv:bluffalo:vote")
            bf_diag = tv.evaluate("""() => {
              const g = document.querySelector('.bf-tiles-grid');
              const cols = getComputedStyle(g).gridTemplateColumns.split(' ').length;
              const sw = document.documentElement.scrollWidth;
              const sh = document.documentElement.scrollHeight;
              return { cols, tiles: g.querySelectorAll('.bf-tile').length, sw, sh };
            }""")
            bf_wcag = tv.evaluate(WCAG_JS, ".bf-tile .option-text")
            assert bf_diag["cols"] == 3, f"Expected 3-column Bluffalo grid, got {bf_diag}"
            assert bf_wcag["ratio"] >= 7.0, f"Bluffalo tile contrast < 7: {bf_wcag}"
            assert bf_diag["sw"] <= 1281 and bf_diag["sh"] <= 721, f"Bluffalo overflow: {bf_diag}"
            tv.screenshot(path=str(ART / "v5_bluffalo_grid_tv.png"), animations="disabled", timeout=45000)
            log(f"PASS captured v5_bluffalo_grid_tv.png ({bf_diag}, wcag={bf_wcag['ratio']}:1)")

            # 6. Sort Sprint Solid High-Contrast Typography & Space
            rs = api.create_room("en")
            sp = [api.join(rs, n) for n in ("Ana", "Leo", "Mia", "Sam")]
            api.action(rs, sp[0], "start_game", {"game": "sort_sprint"})
            tv.goto(f"{base}/tv?room={rs}", wait_until="domcontentloaded")
            tv.wait_for_selector(".sp-factory .prompt-headline", timeout=8000)
            tv.wait_for_timeout(400)
            assert_zero_emojis(tv, "tv:sort_sprint")
            ss_wcag = tv.evaluate(WCAG_JS, ".sp-factory .prompt-headline")
            assert "Bungee Shade" not in ss_wcag["fontFamily"], f"Hollow Bungee Shade still on Sort Sprint: {ss_wcag}"
            assert ss_wcag["ratio"] >= 7.0, f"Sort Sprint prompt contrast < 7: {ss_wcag}"
            tv.screenshot(path=str(ART / "v5_sort_contrast_tv.png"), animations="disabled", timeout=45000)
            log(f"PASS captured v5_sort_contrast_tv.png (wcag={ss_wcag['ratio']}:1, font={ss_wcag['fontFamily']})")

            browser.close()
        if console_errors:
            raise AssertionError(f"Console errors: {console_errors}")
        if page_errors:
            raise AssertionError(f"Page errors: {page_errors}")
        log("ALL V5.0.0 DESIGN CHECKS PASSED!")
        return 0
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


if __name__ == "__main__":
    raise SystemExit(main())
