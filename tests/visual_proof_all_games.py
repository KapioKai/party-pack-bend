#!/usr/bin/env python3
"""VisualProof + Animated Video Recorder for ALL 12 Party Pack Bend v3.0.0 Game Worlds.

Produces in ARTIFACT_DIR:
  - ui_sheet_1_tv_classic.png   (Games 1-5 TV worlds, vote + reveal)
  - ui_sheet_2_tv_original.png  (Games 6-12 TV worlds, incl. Maraton)
  - ui_sheet_3_phones_all12.png (All 12 bespoke Phone controllers at 390x844)
  - ui_sheet_4_hub_and_32p.png  (Reworked Hub EN, ES, 32p crowd + Maraton steal/citation)
  - ui_hero_<game>.png          (1280x720 hero shots for Hub, 32p, Maraton & Games 1-11)
  - demo_tv_classic_pack.webm   (Animated TV reel of Hub + Games 1-5)
  - demo_tv_original_pack.webm  (Animated TV reel of Games 6-12 incl. Maraton)
  - demo_phone_controller.webm  (Animated Phone controller reel)
  - ui_vp_report.json           (Overflow, console, and error audit)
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
import urllib.error
import urllib.request
from typing import Any

from PIL import Image, ImageDraw, ImageFont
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
VIBE_DRAWING = '{"w":320,"h":320,"s":[[5,1,60,250,110,170,160,195,210,100,260,250],[2,1,160,40,185,80,160,110,135,80,160,40],[4,1,80,275,240,275]]}'


def pick_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def wait_server(base: str, proc: subprocess.Popen[bytes]) -> None:
    deadline = time.monotonic() + 15.0
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            raise RuntimeError(f"party-server exited {proc.returncode}")
        try:
            with urllib.request.urlopen(f"{base}/", timeout=1.5) as r:
                if r.status == 200:
                    return
        except Exception:
            time.sleep(0.15)
    raise RuntimeError("party-server did not start in time")


class Api:
    def __init__(self, base: str) -> None:
        self.base = base

    def post(self, path: str, body: dict[str, Any]) -> dict[str, Any]:
        req = urllib.request.Request(
            f"{self.base}{path}",
            data=json.dumps(body).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            txt = e.read().decode("utf-8", errors="replace")
            return {"ok": False, "status": e.code, "raw": txt}

    def get(self, path: str) -> dict[str, Any]:
        with urllib.request.urlopen(f"{self.base}{path}", timeout=10) as r:
            return json.loads(r.read().decode("utf-8"))

    def state(self, room: str, role: str = "tv", player: str = "") -> dict[str, Any]:
        q = f"/api/state?room={room}&role={role}&ver=0"
        if player:
            q += f"&player={player}"
        return self.get(q)

    def action(self, room: str, pl: dict[str, Any], kind: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
        res = self.post(
            "/api/action",
            {
                "room": room,
                "player_id": pl["player_id"],
                "token": pl["token"],
                "kind": kind,
                "payload": payload or {},
            },
        )
        if kind == "start_game" and res.get("ok"):
            self.post(
                "/api/action",
                {"room": room, "player_id": pl["player_id"], "token": pl["token"], "kind": "skip_tutorial", "payload": {}},
            )
        return res


def wait_phase(page, gid: str, ph: str, timeout_ms: int = 16000) -> None:
    page.wait_for_function(
        f"() => document.body.dataset.game === {json.dumps(gid)} && document.body.dataset.phase === {json.dumps(ph)}",
        timeout=timeout_ms,
    )


def wait_phone_phase(page, gid: str, ph: str, timeout_ms: int = 16000) -> None:
    wait_phase(page, gid, ph, timeout_ms)


def audit(page, label: str, is_tv: bool, metrics: list[dict[str, Any]]) -> None:
    info = page.evaluate(
        """() => ({
            iw: window.innerWidth,
            ih: window.innerHeight,
            sw: document.documentElement.scrollWidth,
            sh: document.documentElement.scrollHeight,
            game: document.body.dataset.game,
            phase: document.body.dataset.phase
        })"""
    )
    h_ov = info["sw"] > info["iw"] + 1
    v_ov = is_tv and (info["sh"] > info["ih"] + 1)
    row = {"label": label, "is_tv": is_tv, **info, "h_overflow": h_ov, "v_overflow": v_ov}
    metrics.append(row)
    flag = "OVERFLOW!" if (h_ov or v_ov) else "OK"
    print(f"[vp] {flag:9s} {label:28s} {info['iw']}x{info['ih']} scroll={info['sw']}x{info['sh']}", flush=True)


def make_sheet(
    items: list[tuple[str, pathlib.Path]],
    out_path: pathlib.Path,
    title: str,
    cols: int,
    tile_w: int,
    tile_h: int,
) -> None:
    pad = 22
    gap = 18
    header_h = 68
    cap_h = 34
    rows = (len(items) + cols - 1) // cols
    sheet_w = pad * 2 + cols * tile_w + (cols - 1) * gap
    sheet_h = header_h + pad + rows * (tile_h + cap_h) + (rows - 1) * gap + pad
    canvas = Image.new("RGB", (sheet_w, sheet_h), (16, 15, 19))
    draw = ImageDraw.Draw(canvas)
    try:
        font_h = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 28)
        font_c = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 16)
    except Exception:
        font_h = ImageFont.load_default()
        font_c = ImageFont.load_default()

    draw.rectangle([0, 0, sheet_w, header_h], fill=(26, 23, 30))
    draw.line([0, header_h, sheet_w, header_h], fill=(212, 255, 63), width=3)
    draw.text((pad, 18), title, fill=(246, 241, 231), font=font_h)

    for idx, (label, pth) in enumerate(items):
        r, c = divmod(idx, cols)
        x = pad + c * (tile_w + gap)
        y = header_h + pad + r * (tile_h + cap_h + gap)
        draw.rectangle([x - 2, y - 2, x + tile_w + 2, y + tile_h + cap_h + 2], fill=(28, 26, 32), outline=(72, 68, 82), width=2)
        if pth.exists():
            im = Image.open(pth).convert("RGB")
            im.thumbnail((tile_w, tile_h), Image.Resampling.LANCZOS)
            ox = x + (tile_w - im.width) // 2
            oy = y + (tile_h - im.height) // 2
            canvas.paste(im, (ox, oy))
        draw.rectangle([x, y + tile_h, x + tile_w, y + tile_h + cap_h], fill=(22, 20, 26))
        draw.text((x + 10, y + tile_h + 8), label, fill=(212, 255, 63), font=font_c)

    canvas.save(out_path)
    print(f"[vp] saved sheet {out_path.name} ({sheet_w}x{sheet_h}, {len(items)} tiles)", flush=True)


def back_to_lobby(api: Api, room: str, vip: dict[str, Any]) -> None:
    api.action(room, vip, "back_to_lobby", {})
    for _ in range(30):
        st = api.state(room, "tv")
        if st.get("phase") == "lobby":
            return
        time.sleep(0.1)


def main() -> int:
    ART.mkdir(parents=True, exist_ok=True)
    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix="ppb_vp_"))
    port = pick_free_port()
    base = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen(
        [str(SERVER_BIN), str(port)],
        cwd=str(ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    )
    errs: list[str] = []
    metrics: list[dict[str, Any]] = []
    classic_tiles: list[tuple[str, pathlib.Path]] = []
    orig_tiles: list[tuple[str, pathlib.Path]] = []
    phone_tiles: list[tuple[str, pathlib.Path]] = []
    hub_tiles: list[tuple[str, pathlib.Path]] = []

    try:
        wait_server(base, proc)
        api = Api(base)
        # Verify /game-themes.css served directly
        with urllib.request.urlopen(f"{base}/game-themes.css", timeout=5) as r:
            assert r.status == 200 and "text/css" in r.headers.get("Content-Type", "")
            print(f"[vp] /game-themes.css OK ({len(r.read())} bytes)", flush=True)

        def on_err(prefix: str):
            def _c(m):
                if m.type == "error":
                    errs.append(f"{prefix} console: {m.text}")
            return _c

        def on_pgerr(prefix: str):
            def _p(e):
                errs.append(f"{prefix} pageerror: {e}")
            return _p

        with sync_playwright() as p:
            browser = p.chromium.launch()

            # Join a room via API and mount TV + Phone pages
            def new_room(lang: str = "en") -> tuple[str, list[dict[str, Any]]]:
                rc = api.post("/api/room/create", {"lang": lang})["room_code"]
                pls = [api.post("/api/room/join", {"room": rc, "name": n}) for n in ["Ana", "Beto", "Carla", "Diego"]]
                return rc, pls

            def seed_tv(ctx, room: str):
                pg = ctx.new_page()
                pg.on("console", on_err("tv"))
                pg.on("pageerror", on_pgerr("tv"))
                pg.add_init_script(
                    f"""localStorage.setItem('party_pack_tv_room', {json.dumps(room)});"""
                )
                pg.goto(f"{base}/tv?room={room}", wait_until="networkidle")
                pg.wait_for_function("() => document.body.dataset.game === 'lobby'", timeout=8000)
                return pg

            def seed_phone(ctx, room: str, pl: dict[str, Any]):
                pg = ctx.new_page()
                pg.on("console", on_err("phone"))
                pg.on("pageerror", on_pgerr("phone"))
                sess = {
                    "room": room,
                    "player_id": pl["player_id"],
                    "token": pl["token"],
                    "name": pl["name"],
                }
                pg.add_init_script(
                    f"""localStorage.setItem('party_pack_session', {json.dumps(json.dumps(sess))});
                        localStorage.setItem('ppb_session', {json.dumps(json.dumps(sess))});"""
                )
                pg.goto(f"{base}/?room={room}", wait_until="networkidle")
                pg.wait_for_timeout(500)
                # Fallback if app uses a different session key
                if pg.locator("#join-btn").count() > 0:
                    pg.evaluate(
                        """([s]) => {
                            for (const k of Object.keys(localStorage)) {
                                if (k.toLowerCase().includes('sess') || k.toLowerCase().includes('player')) {
                                    localStorage.removeItem(k);
                                }
                            }
                            localStorage.setItem('party_bend_session', JSON.stringify(s));
                            localStorage.setItem('party_pack_bend_session', JSON.stringify(s));
                        }""",
                        [sess],
                    )
                    # Join fresh via form if needed? Better to read key directly from app.js once!
                return pg

            # Discover exact localStorage keys from web/app.js so TV & Phone attach instantaneously
            app_js = (ROOT / "web" / "app.js").read_text(encoding="utf-8")
            import re
            ls_keys = sorted(set(re.findall(r"localStorage\.(?:get|set)Item\(['\"]([^'\"]+)['\"]", app_js)))
            print("[vp] localStorage keys:", ls_keys, flush=True)

            def mount_tv(ctx, room: str):
                pg = ctx.new_page()
                pg.on("console", on_err("tv"))
                pg.on("pageerror", on_pgerr("tv"))
                init_lines = [f"localStorage.setItem({json.dumps(k)}, {json.dumps(room)});" for k in ls_keys if "room" in k.lower() and "tv" in k.lower()]
                if not init_lines:
                    init_lines = [f"localStorage.setItem('party_pack_bend_tv_room', {json.dumps(room)});"]
                pg.add_init_script("\n".join(init_lines))
                pg.goto(f"{base}/tv?room={room}", wait_until="networkidle")
                pg.wait_for_timeout(600)
                # Click through or capture lobby room code if TV created its own room
                return pg

            def mount_phone_join(ctx, room: str, name: str):
                pg = ctx.new_page()
                pg.on("console", on_err("phone"))
                pg.on("pageerror", on_pgerr("phone"))
                pg.goto(f"{base}/?room={room}", wait_until="domcontentloaded")
                pg.locator("#room-input").fill(room)
                pg.locator("#name-input").fill(name)
                pg.locator("#join-btn").click()
                pg.wait_for_function("() => !document.querySelector('#join-btn')", timeout=15000)
                pg.wait_for_timeout(300)
                sess = pg.evaluate(
                    """() => {
                        try {
                            const raw = sessionStorage.getItem('partyPackBend.session');
                            if (raw) return JSON.parse(raw);
                        } catch {}
                        for (const store of [sessionStorage, localStorage]) {
                            for (const k of Object.keys(store)) {
                                try {
                                    const v = JSON.parse(store.getItem(k));
                                    if (v && v.player_id && v.token) return v;
                                } catch {}
                            }
                        }
                        return null;
                    }"""
                )
                assert sess and sess.get("player_id"), f"Could not read phone session for {name}"
                return pg, sess

            # ========== REEL 1: CLASSIC PACK (Games 1-5, TV 1280x720 + Video) ==========
            c1_dir = tmp_dir / "vid_classic"
            c1_dir.mkdir()
            ctx_tv1 = browser.new_context(
                viewport={"width": 1280, "height": 720},
                record_video_dir=str(c1_dir),
                record_video_size={"width": 1280, "height": 720},
            )
            ctx_ph = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True)

            tv1 = ctx_tv1.new_page()
            tv1.on("console", on_err("tv1"))
            tv1.on("pageerror", on_pgerr("tv1"))
            tv1.goto(f"{base}/tv?public=https://pablo-party.nimblr.me", wait_until="domcontentloaded")
            tv1.wait_for_function("() => document.querySelector('.room-code-giant')?.innerText?.trim().length === 4", timeout=15000)
            room1 = tv1.locator(".room-code-giant").first.inner_text().strip()
            ph_page, ana = mount_phone_join(ctx_ph, room1, "Ana")
            beto = api.post("/api/room/join", {"room": room1, "name": "Beto"})
            carla = api.post("/api/room/join", {"room": room1, "name": "Carla"})
            diego = api.post("/api/room/join", {"room": room1, "name": "Diego"})
            pls1 = [ana, beto, carla, diego]
            tv1.wait_for_timeout(900)
            api.action(room1, ana, "select_game", {"game": "flea_market"})
            tv1.wait_for_timeout(500)
            h_hub_en = ART / "ui_hero_hub_en.png"
            tv1.screenshot(path=str(h_hub_en))
            hub_tiles.append(("Hub EN — 4p (Flea Market Focus)", h_hub_en))
            audit(tv1, "tv:hub:en:4p", True, metrics)

            api.action(room1, ana, "set_lang", {"lang": "es"})
            api.action(room1, ana, "select_game", {"game": "maraton"})
            tv1.wait_for_function(
                "() => document.body.dataset.hubFocus === 'maraton' && document.body.innerText.includes('NUEVO') && document.body.innerText.includes('EN VIVO') && (document.querySelector('.hub-pack-crest svg')?.getAttribute('aria-label') || '') === 'TV SLOP'",
                timeout=8000,
            )
            tv1.wait_for_timeout(450)
            h_hub_es = ART / "ui_hero_hub_es.png"
            tv1.screenshot(path=str(h_hub_es))
            hub_tiles.append(("Hub ES — 4p (Maratón Focus)", h_hub_es))
            audit(tv1, "tv:hub:es:4p", True, metrics)
            api.action(room1, ana, "set_lang", {"lang": "en"})
            tv1.wait_for_timeout(350)

            # 1. Quip Clash
            api.action(room1, ana, "select_game", {"game": "quip_clash"})
            api.action(room1, ana, "start_game", {})
            wait_phase(tv1, "quip_clash", "write")
            ph_page.wait_for_timeout(450)
            p_path = tmp_dir / "ph_01_quip.png"
            ph_page.screenshot(path=str(p_path))
            phone_tiles.append(("01 Quip Clash", p_path))
            audit(ph_page, "phone:quip_clash:write", False, metrics)
            quips = ["A Wi-Fi router running on tacos", "My browser history singing opera", "Socks that vanished into 1998", "Grandma's haunted air fryer"]
            for idx, pl in enumerate(pls1):
                st = api.state(room1, "player", pl["player_id"])
                for pr in st["view"].get("prompts", []):
                    api.action(room1, pl, "submit", {"slot": pr["slot"], "text": quips[(idx + pr["slot"]) % len(quips)]})
            wait_phase(tv1, "quip_clash", "vote")
            tv1.wait_for_timeout(1200)
            t1 = tmp_dir / "tv_01a_quip_vote.png"
            tv1.screenshot(path=str(t1))
            classic_tiles.append(("01 Quip Clash — Vote", t1))
            audit(tv1, "tv:quip_clash:vote", True, metrics)
            # Vote sweep!
            for pl in pls1:
                sv = api.state(room1, "player", pl["player_id"])["view"]
                if sv.get("can_vote") and sv.get("options"):
                    api.action(room1, pl, "vote", {"choice": sv["options"][0]["id"]})
            wait_phase(tv1, "quip_clash", "reveal")
            tv1.wait_for_timeout(1300)
            h1 = ART / "ui_hero_quip.png"
            tv1.screenshot(path=str(h1))
            classic_tiles.append(("01 Quip Clash — Reveal", h1))
            audit(tv1, "tv:quip_clash:reveal", True, metrics)
            tv1.wait_for_timeout(1200)
            back_to_lobby(api, room1, ana)

            # 2. Bluffalo
            api.action(room1, ana, "select_game", {"game": "bluffalo"})
            api.action(room1, ana, "start_game", {})
            wait_phase(tv1, "bluffalo", "write")
            ph_page.wait_for_timeout(450)
            p_path = tmp_dir / "ph_02_bluffalo.png"
            ph_page.screenshot(path=str(p_path))
            phone_tiles.append(("02 Bluffalo", p_path))
            audit(ph_page, "phone:bluffalo:write", False, metrics)
            lies = ["a soggy cheese wheel", "disco bowling", "three raccoons", "banana lawyers"]
            for idx, pl in enumerate(pls1):
                api.action(room1, pl, "submit", {"text": lies[idx], "text2": "loudly"})
            wait_phase(tv1, "bluffalo", "vote")
            tv1.wait_for_timeout(1100)
            t2 = tmp_dir / "tv_02a_bluffalo_vote.png"
            tv1.screenshot(path=str(t2))
            classic_tiles.append(("02 Bluffalo — Vote", t2))
            audit(tv1, "tv:bluffalo:vote", True, metrics)
            for idx, pl in enumerate(pls1):
                sv = api.state(room1, "player", pl["player_id"])["view"]
                opts = [o for o in sv.get("options", []) if o["id"] != sv.get("my_entry_id")]
                if opts:
                    api.action(room1, pl, "like", {"choice": opts[0]["id"]})
                    api.action(room1, pl, "vote", {"choice": opts[0 if idx < 2 else -1]["id"]})
            wait_phase(tv1, "bluffalo", "reveal")
            tv1.wait_for_timeout(1400)
            h2 = ART / "ui_hero_bluffalo.png"
            tv1.screenshot(path=str(h2))
            classic_tiles.append(("02 Bluffalo — Reveal", h2))
            audit(tv1, "tv:bluffalo:reveal", True, metrics)
            tv1.wait_for_timeout(1200)
            back_to_lobby(api, room1, ana)

            # 3. Doodle Duel
            api.action(room1, ana, "select_game", {"game": "doodle_duel"})
            api.action(room1, ana, "start_game", {})
            wait_phase(tv1, "doodle_duel", "draw_champ")
            ph_page.wait_for_timeout(450)
            p_path = tmp_dir / "ph_03_doodle.png"
            ph_page.screenshot(path=str(p_path))
            phone_tiles.append(("03 Doodle Duel", p_path))
            audit(ph_page, "phone:doodle_duel:draw", False, metrics)
            for idx, pl in enumerate(pls1):
                api.action(room1, pl, "submit", {"name": ["Captain Waffle", "Sir Bork", "Mega Taco", "Lord Sock"][idx], "drawing": CHAMP_DRAWING})
            wait_phase(tv1, "doodle_duel", "draw_challenger")
            for idx, pl in enumerate(pls1):
                api.action(room1, pl, "submit", {"name": ["Toaster Fury", "Disco Llama", "Laser Goose", "Noodle Ninja"][idx], "drawing": CHALL_DRAWING})
            wait_phase(tv1, "doodle_duel", "vote")
            tv1.wait_for_timeout(1200)
            t3 = tmp_dir / "tv_03a_doodle_vote.png"
            tv1.screenshot(path=str(t3))
            classic_tiles.append(("03 Doodle Duel — Vote", t3))
            audit(tv1, "tv:doodle_duel:vote", True, metrics)
            for pl in pls1:
                sv = api.state(room1, "player", pl["player_id"])["view"]
                if sv.get("can_vote"):
                    api.action(room1, pl, "vote", {"choice": "challenger"})
            wait_phase(tv1, "doodle_duel", "reveal")
            tv1.wait_for_timeout(600)
            h3 = ART / "ui_hero_doodle.png"
            tv1.screenshot(path=str(h3))
            classic_tiles.append(("03 Doodle Duel — Reveal", h3))
            audit(tv1, "tv:doodle_duel:reveal", True, metrics)
            tv1.wait_for_timeout(1200)
            back_to_lobby(api, room1, ana)

            # 4. Vibe Scale
            api.action(room1, ana, "select_game", {"game": "vibe_scale"})
            api.action(room1, ana, "start_game", {})
            wait_phase(tv1, "vibe_scale", "create")
            ph_page.wait_for_timeout(500)
            p_path = tmp_dir / "ph_04_vibe.png"
            ph_page.screenshot(path=str(p_path))
            phone_tiles.append(("04 Vibe Scale", p_path))
            audit(ph_page, "phone:vibe_scale:create", False, metrics)
            for idx, pl in enumerate(pls1):
                sv = api.state(room1, "player", pl["player_id"])["view"]
                api.action(room1, pl, "submit", {
                    "text": "" if sv.get("mode") == "draw" else "Slightly spicy salsa on a Tuesday",
                    "drawing": VIBE_DRAWING if sv.get("mode") == "draw" else "",
                })
            wait_phase(tv1, "vibe_scale", "guess")
            tv1.wait_for_timeout(1100)
            t4 = tmp_dir / "tv_04a_vibe_guess.png"
            tv1.screenshot(path=str(t4))
            classic_tiles.append(("04 Vibe Scale — Guess", t4))
            audit(tv1, "tv:vibe_scale:guess", True, metrics)
            for idx, pl in enumerate(pls1):
                sv = api.state(room1, "player", pl["player_id"])["view"]
                if not sv.get("is_author"):
                    mx = sv.get("max_scale", 10)
                    val = int(mx * (0.25 + 0.25 * (idx % 3)))
                    api.action(room1, pl, "guess", {"value": val})
            wait_phase(tv1, "vibe_scale", "reveal")
            tv1.wait_for_function("() => !document.getElementById('tv-stage-transition')?.children.length && document.querySelector('#stage-main > *') && getComputedStyle(document.querySelector('#stage-main > *')).opacity === '1'", timeout=6000)
            tv1.wait_for_timeout(900)
            h4 = ART / "ui_hero_vibe.png"
            tv1.screenshot(path=str(h4))
            classic_tiles.append(("04 Vibe Scale — Reveal", h4))
            audit(tv1, "tv:vibe_scale:reveal", True, metrics)
            tv1.wait_for_timeout(1200)
            back_to_lobby(api, room1, ana)

            # 5. Slide Sabotage
            api.action(room1, ana, "select_game", {"game": "slide_sabotage"})
            api.action(room1, ana, "start_game", {})
            wait_phase(tv1, "slide_sabotage", "pick_title")
            # Presenter picks title
            pres = next(pl for pl in pls1 if api.state(room1, "player", pl["player_id"])["view"].get("is_presenter"))
            api.action(room1, pres, "pick_title", {"title_idx": 0})
            wait_phase(tv1, "slide_sabotage", "present")
            asst = next(pl for pl in pls1 if api.state(room1, "player", pl["player_id"])["view"].get("is_assistant"))
            aud = [pl for pl in pls1 if pl["player_id"] not in (pres["player_id"], asst["player_id"])]
            tv1.wait_for_timeout(800)
            # Fire live cheer/groan bursts!
            for _ in range(3):
                api.action(room1, aud[0], "react", {"kind": "cheer"})
                tv1.wait_for_timeout(250)
            api.action(room1, aud[1], "react", {"kind": "groan"})
            tv1.wait_for_timeout(500)
            h5 = ART / "ui_hero_slide.png"
            tv1.screenshot(path=str(h5))
            classic_tiles.append(("05 Slide Sabotage — Keynote", h5))
            audit(tv1, "tv:slide_sabotage:present", True, metrics)
            ph_page.wait_for_timeout(350)
            p_path = tmp_dir / "ph_05_slide.png"
            ph_page.screenshot(path=str(p_path))
            phone_tiles.append(("05 Slide Sabotage", p_path))
            audit(ph_page, "phone:slide_sabotage:present", False, metrics)
            tv1.wait_for_timeout(900)
            back_to_lobby(api, room1, ana)

            # Finish Classic video reel
            ctx_ph.close()
            ctx_tv1.close()
            browser.close()
            v1_files = list(c1_dir.glob("*.webm"))
            if v1_files:
                shutil.copy2(v1_files[0], ART / "demo_tv_classic_pack.webm")
                print(f"[vp] saved demo_tv_classic_pack.webm ({(ART / 'demo_tv_classic_pack.webm').stat().st_size // 1024} KB)", flush=True)

            # ========== REEL 2: ORIGINAL PACK (Games 6-11, TV 1280x720 + Video) ==========
            browser = p.chromium.launch()
            c2_dir = tmp_dir / "vid_original"
            c2_dir.mkdir()
            ctx_tv2 = browser.new_context(
                viewport={"width": 1280, "height": 720},
                record_video_dir=str(c2_dir),
                record_video_size={"width": 1280, "height": 720},
            )
            tv2 = ctx_tv2.new_page()
            tv2.on("console", on_err("tv2"))
            tv2.on("pageerror", on_pgerr("tv2"))
            tv2.goto(f"{base}/tv?public=https://pablo-party.nimblr.me", wait_until="domcontentloaded")
            try:
                tv2.wait_for_function("() => document.querySelector('.room-code-giant')?.innerText?.trim().length === 4", timeout=15000)
            except Exception:
                print(f"[vp] DIAG tv2 timeout: proc={proc.poll()} errs={errs[-5:]} body={tv2.evaluate('() => document.body.innerText')[:240]!r}", flush=True)
                raise
            room2 = tv2.locator(".room-code-giant").first.inner_text().strip()
            ctx_ph2 = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True)
            ph2, ana2 = mount_phone_join(ctx_ph2, room2, "Ana")
            beto2 = api.post("/api/room/join", {"room": room2, "name": "Beto"})
            carla2 = api.post("/api/room/join", {"room": room2, "name": "Carla"})
            diego2 = api.post("/api/room/join", {"room": room2, "name": "Diego"})
            pls2 = [ana2, beto2, carla2, diego2]
            tv2.wait_for_timeout(600)

            # 6. Clue Babble
            api.action(room2, ana2, "select_game", {"game": "clue_babble"})
            api.action(room2, ana2, "start_game", {})
            wait_phase(tv2, "clue_babble", "describe")
            pres2 = next(pl for pl in pls2 if api.state(room2, "player", pl["player_id"])["view"].get("is_presenter"))
            api.action(room2, pres2, "add_clue", {"text": "It is warm and shiny"})
            tv2.wait_for_timeout(350)
            api.action(room2, pres2, "add_clue", {"text": "Found near breakfast"})
            api.action(room2, beto2 if beto2 != pres2 else carla2, "guess", {"text": "Waffle Iron?"})
            api.action(room2, carla2 if carla2 != pres2 else diego2, "guess", {"text": "Microwave?"})
            tv2.wait_for_timeout(1100)
            h6 = ART / "ui_hero_clue.png"
            tv2.screenshot(path=str(h6))
            orig_tiles.append(("06 Clue Babble — Board", h6))
            audit(tv2, "tv:clue_babble:describe", True, metrics)
            ph2.wait_for_timeout(450)
            p_path = tmp_dir / "ph_06_clue.png"
            ph2.screenshot(path=str(p_path))
            phone_tiles.append(("06 Clue Babble", p_path))
            audit(ph2, "phone:clue_babble:describe", False, metrics)
            tv2.wait_for_timeout(800)
            back_to_lobby(api, room2, ana2)

            # 7. Flea Market
            api.action(room2, ana2, "select_game", {"game": "flea_market"})
            api.action(room2, ana2, "start_game", {})
            wait_phase(tv2, "flea_market", "shop")
            api.action(room2, ana2, "haggle", {"idx": 0})
            ph2.wait_for_timeout(500)
            p_path = tmp_dir / "ph_07_flea.png"
            ph2.screenshot(path=str(p_path))
            phone_tiles.append(("07 Flea Market", p_path))
            audit(ph2, "phone:flea_market:shop", False, metrics)
            for idx, pl in enumerate(pls2):
                api.action(room2, pl, "buy", {"idx": idx % 3})
            wait_phase(tv2, "flea_market", "pitch")
            for idx, pl in enumerate(pls2):
                api.action(room2, pl, "submit", {"name": ["Royal Mug", "Haunted Sock", "Disco Lamp", "Lucky Taco"][idx], "fact1": "Owned by a mayor", "fact2": "Glows on Mondays"})
            wait_phase(tv2, "flea_market", "vote")
            tv2.wait_for_timeout(1100)
            t7 = tmp_dir / "tv_07a_flea_vote.png"
            tv2.screenshot(path=str(t7))
            orig_tiles.append(("07 Flea Market — Auction", t7))
            audit(tv2, "tv:flea_market:vote", True, metrics)
            for pl in pls2:
                sv = api.state(room2, "player", pl["player_id"])["view"]
                opts = [i for i in sv.get("items", []) if i["id"] != sv.get("my_entry_id")]
                if opts:
                    api.action(room2, pl, "vote", {"choice": opts[0]["id"]})
            wait_phase(tv2, "flea_market", "reveal")
            tv2.wait_for_timeout(1400)
            h7 = ART / "ui_hero_flea.png"
            tv2.screenshot(path=str(h7))
            orig_tiles.append(("07 Flea Market — SOLD!", h7))
            audit(tv2, "tv:flea_market:reveal", True, metrics)
            tv2.wait_for_timeout(1200)
            back_to_lobby(api, room2, ana2)

            # 8. Housemate Chaos
            api.action(room2, ana2, "select_game", {"game": "housemate_chaos"})
            api.action(room2, ana2, "start_game", {})
            wait_phase(tv2, "housemate_chaos", "write")
            ph2.wait_for_timeout(500)
            p_path = tmp_dir / "ph_08_housemate.png"
            ph2.screenshot(path=str(p_path))
            phone_tiles.append(("08 Housemate Chaos", p_path))
            audit(ph2, "phone:housemate_chaos:write", False, metrics)
            dramas = ["I never ate your flan... twice.", "The cat framed me!", "My crystals told me to.", "I was meditating in the pantry!"]
            for idx, pl in enumerate(pls2):
                api.action(room2, pl, "submit", {"text": dramas[idx]})
            wait_phase(tv2, "housemate_chaos", "vote")
            tv2.wait_for_timeout(1100)
            t8 = tmp_dir / "tv_08a_housemate_vote.png"
            tv2.screenshot(path=str(t8))
            orig_tiles.append(("08 Housemate — Vote", t8))
            audit(tv2, "tv:housemate_chaos:vote", True, metrics)
            for idx, pl in enumerate(pls2):
                target = pls2[(idx + 1) % 4]
                api.action(room2, pl, "bravo", {"choice": target["player_id"]})
                api.action(room2, pl, "vote", {"choice": beto2["player_id"] if pl != beto2 else carla2["player_id"]})
            wait_phase(tv2, "housemate_chaos", "boomerang")
            tv2.wait_for_timeout(1400)
            h8 = ART / "ui_hero_housemate.png"
            tv2.screenshot(path=str(h8))
            orig_tiles.append(("08 Housemate — Boomerang", h8))
            audit(tv2, "tv:housemate_chaos:boomerang", True, metrics)
            tv2.wait_for_timeout(1200)
            back_to_lobby(api, room2, ana2)

            # 9. Sort Sprint
            api.action(room2, ana2, "select_game", {"game": "sort_sprint"})
            api.action(room2, ana2, "start_game", {})
            wait_phase(tv2, "sort_sprint", "place")
            for step in range(2):
                sv = api.state(room2, "tv")["view"]
                for pl in pls2:
                    pv = api.state(room2, "player", pl["player_id"])["view"]
                    if pv.get("is_my_turn"):
                        api.action(room2, pl, "place", {"pos": len(pv.get("placed", []))})
                        break
                tv2.wait_for_timeout(450)
            tv2.wait_for_function("() => !document.getElementById('tv-stage-transition')?.children.length && document.querySelector('#stage-main > *') && getComputedStyle(document.querySelector('#stage-main > *')).opacity === '1'", timeout=8000)
            tv2.wait_for_timeout(500)
            h9 = ART / "ui_hero_sort.png"
            tv2.screenshot(path=str(h9))
            orig_tiles.append(("09 Sort Sprint — Belt", h9))
            audit(tv2, "tv:sort_sprint:place", True, metrics)
            ph2.wait_for_timeout(400)
            p_path = tmp_dir / "ph_09_sort.png"
            ph2.screenshot(path=str(p_path))
            phone_tiles.append(("09 Sort Sprint", p_path))
            audit(ph2, "phone:sort_sprint:place", False, metrics)
            tv2.wait_for_timeout(700)
            back_to_lobby(api, room2, ana2)

            # 10. Chores from Hell
            api.action(room2, ana2, "select_game", {"game": "chores_from_hell"})
            api.action(room2, ana2, "start_game", {})
            wait_phase(tv2, "chores_from_hell", "day")
            sv = api.state(room2, "player", ana2["player_id"])["view"]
            if sv.get("selfish_task"):
                api.action(room2, ana2, "do_selfish", {"task_id": sv["selfish_task"]["id"]})
            tv2.wait_for_function("() => !document.getElementById('tv-stage-transition')?.children.length && !!document.getElementById('ch-thermo-wrap') && getComputedStyle(document.querySelector('#stage-main > *')).opacity === '1'", timeout=6000)
            tv2.wait_for_timeout(500)
            h10 = ART / "ui_hero_chores.png"
            tv2.screenshot(path=str(h10))
            orig_tiles.append(("10 Chores — Chaos Alarm", h10))
            audit(tv2, "tv:chores_from_hell:day", True, metrics)
            ph2.wait_for_timeout(450)
            p_path = tmp_dir / "ph_10_chores.png"
            ph2.screenshot(path=str(p_path))
            phone_tiles.append(("10 Chores from Hell", p_path))
            audit(ph2, "phone:chores_from_hell:day", False, metrics)
            tv2.wait_for_timeout(900)
            back_to_lobby(api, room2, ana2)

            # Close Games 6-10 context cleanly, then launch fresh browser for Dream Deck + Maratón!
            ctx_ph2.close()
            ctx_tv2.close()
            browser.close()
            v2a_files = list(c2_dir.glob("*.webm"))
            if v2a_files:
                shutil.copy2(v2a_files[0], ART / "demo_tv_original_pack.webm")
                print(f"[vp] saved demo_tv_original_pack.webm ({(ART / 'demo_tv_original_pack.webm').stat().st_size // 1024} KB)", flush=True)

            browser = p.chromium.launch()
            c2_dir_b = tmp_dir / "vid_original_b"
            c2_dir_b.mkdir()
            ctx_tv2 = browser.new_context(
                viewport={"width": 1280, "height": 720},
                record_video_dir=str(c2_dir_b),
                record_video_size={"width": 1280, "height": 720},
            )
            tv2 = ctx_tv2.new_page()
            tv2.on("console", on_err("tv2b"))
            tv2.on("pageerror", on_pgerr("tv2b"))
            tv2.goto(f"{base}/tv?public=https://pablo-party.nimblr.me", wait_until="domcontentloaded")
            tv2.wait_for_function("() => document.querySelector('.room-code-giant')?.innerText?.trim().length === 4", timeout=15000)
            room2 = tv2.locator(".room-code-giant").first.inner_text().strip()
            ctx_ph2 = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True)
            ph2, ana2 = mount_phone_join(ctx_ph2, room2, "Ana")
            beto2 = api.post("/api/room/join", {"room": room2, "name": "Beto"})
            carla2 = api.post("/api/room/join", {"room": room2, "name": "Carla"})
            diego2 = api.post("/api/room/join", {"room": room2, "name": "Diego"})
            pls2 = [ana2, beto2, carla2, diego2]
            tv2.wait_for_timeout(500)

            # 11. Dream Deck
            api.action(room2, ana2, "select_game", {"game": "dream_deck"})
            api.action(room2, ana2, "start_game", {})
            wait_phase(tv2, "dream_deck", "clue")
            ph2.wait_for_timeout(550)
            p_path = tmp_dir / "ph_11_dream.png"
            ph2.screenshot(path=str(p_path))
            phone_tiles.append(("11 Dream Deck", p_path))
            audit(ph2, "phone:dream_deck:clue", False, metrics)
            api.action(room2, ana2, "submit_clue", {"card_idx": 0, "clue": "Beneath brass waves, time hums"})
            for pl in pls2[1:]:
                api.action(room2, pl, "submit_decoy", {"card_idx": 0})
            wait_phase(tv2, "dream_deck", "vote")
            tv2.wait_for_timeout(1300)
            t11 = tmp_dir / "tv_11a_dream_vote.png"
            tv2.screenshot(path=str(t11))
            orig_tiles.append(("11 Dream Deck — Vote", t11))
            audit(tv2, "tv:dream_deck:vote", True, metrics)
            for idx, pl in enumerate(pls2[1:]):
                pv = api.state(room2, "player", pl["player_id"])["view"]["table_cards"]
                choices = [c["id"] for c in pv if not c["is_mine"]]
                api.action(room2, pl, "vote", {"choice": choices[0 if idx == 0 else -1]})
            wait_phase(tv2, "dream_deck", "reveal")
            tv2.wait_for_timeout(1500)
            h11 = ART / "ui_hero_dream.png"
            tv2.screenshot(path=str(h11))
            orig_tiles.append(("11 Dream Deck — Reveal", h11))
            audit(tv2, "tv:dream_deck:reveal", True, metrics)
            tv2.wait_for_timeout(1000)
            back_to_lobby(api, room2, ana2)

            # 12. Maratón (Spanish showcase + solo/steal/citation reveal!)
            api.action(room2, ana2, "set_lang", {"lang": "es"})
            api.action(room2, ana2, "select_game", {"game": "maraton"})
            api.action(room2, ana2, "start_game", {})
            wait_phase(tv2, "maraton", "pick_cat")
            tv2.wait_for_timeout(900)
            t12_pick = tmp_dir / "tv_12a_maraton_pick.png"
            tv2.screenshot(path=str(t12_pick))
            orig_tiles.append(("12 Maratón — Track & Cats", t12_pick))
            audit(tv2, "tv:maraton:pick_cat", True, metrics)
            api.action(room2, ana2, "pick_cat", {"cat": "mexico_latam", "level": 2})
            wait_phase(tv2, "maraton", "answer")
            tv2.wait_for_timeout(900)
            h12_qa = ART / "ui_hero_maraton_qa.png"
            tv2.screenshot(path=str(h12_qa))
            orig_tiles.append(("12 Maratón — Q&A Art", h12_qa))
            audit(tv2, "tv:maraton:answer", True, metrics)
            ph2.wait_for_timeout(450)
            p12_path = tmp_dir / "ph_12_maraton.png"
            ph2.screenshot(path=str(p12_path))
            phone_tiles.append(("12 Maratón", p12_path))
            audit(ph2, "phone:maraton:answer", False, metrics)
            # Show options, pick wrong option -> trigger STEAL!
            api.action(room2, ana2, "show_options", {})
            tv2.wait_for_timeout(500)
            # Pick a wrong option safely by looking up correct answer from deck
            mx_deck = json.loads((ROOT / "web" / "prompts" / "maraton_mexico_latam.json").read_text(encoding="utf-8"))
            mv = api.state(room2, "player", ana2["player_id"])["view"]
            q_match = next((q for q in mx_deck if q["en"].strip().lower() == mv.get("question_en", "").strip().lower()), None)
            ans_en = q_match["sub_en"].split("|")[0].strip().lower() if q_match else ""
            opts_en = mv.get("options_en", [])
            widx = next((i for i, o in enumerate(opts_en) if o.strip().lower() != ans_en), 0)
            cidx = next((i for i, o in enumerate(opts_en) if o.strip().lower() == ans_en), 1)
            api.action(room2, ana2, "submit_choice", {"idx": widx})
            wait_phase(tv2, "maraton", "steal")
            tv2.wait_for_timeout(1000)
            h12_steal = ART / "ui_hero_maraton_steal.png"
            tv2.screenshot(path=str(h12_steal))
            hub_tiles.append(("12 Maratón — ¡ROBO! Steal", h12_steal))
            audit(tv2, "tv:maraton:steal", True, metrics)
            # Beto steals correctly -> Reveal with Citation Plaque!
            api.action(room2, beto2, "steal", {"idx": cidx})
            wait_phase(tv2, "maraton", "reveal")
            tv2.wait_for_timeout(1200)
            h12_rev = ART / "ui_hero_maraton_reveal.png"
            tv2.screenshot(path=str(h12_rev))
            hub_tiles.append(("12 Maratón — Cited Reveal", h12_rev))
            audit(tv2, "tv:maraton:reveal", True, metrics)
            tv2.wait_for_timeout(900)

            ctx_ph2.close()
            ctx_tv2.close()
            browser.close()
            v2_files = list(c2_dir_b.glob("*.webm"))
            if v2_files:
                shutil.copy2(v2_files[0], ART / "demo_tv_maraton_dream.webm")
                print(f"[vp] saved demo_tv_maraton_dream.webm ({(ART / 'demo_tv_maraton_dream.webm').stat().st_size // 1024} KB)", flush=True)

            # ========== 32-PLAYER CROWD HUB & MARATON CAPTURE ==========
            browser = p.chromium.launch()
            ctx_32 = browser.new_context(viewport={"width": 1280, "height": 720})
            room32 = api.post("/api/room/create", {"lang": "es"})["room_code"]
            names_32 = [
                "Ana", "Beto", "Carla", "Diego", "Elena", "Fer", "Gabi", "Hugo",
                "Inés", "Javi", "Kari", "Leo", "Majo", "Nico", "Olga", "Paco",
                "Quique", "Rosa", "Sofi", "Tavo", "Uri", "Vale", "Wicho", "Xime",
                "Yolo", "Zoe", "Abril", "Bruno", "Ceci", "Dany", "Emi", "Fabi",
            ]
            p32_list = [api.post("/api/room/join", {"room": room32, "name": n}) for n in names_32]
            api.action(room32, p32_list[0], "select_game", {"game": "doodle_duel"})
            tv32 = ctx_32.new_page()
            tv32.on("console", on_err("tv32"))
            tv32.on("pageerror", on_pgerr("tv32"))
            tv32.goto(f"{base}/tv?room={room32}&skip_intro=1", wait_until="domcontentloaded")
            tv32.wait_for_function("() => document.querySelectorAll('.hub-player-chip').length === 32", timeout=10000)
            tv32.wait_for_function("() => !document.getElementById('tv-stage-transition')?.children.length", timeout=8000)
            tv32.wait_for_timeout(700)
            h_hub_32 = ART / "ui_hero_hub_32p.png"
            tv32.screenshot(path=str(h_hub_32))
            hub_tiles.append(("Hub ES — 32 Players (Crowd)", h_hub_32))
            audit(tv32, "tv:hub:32p", True, metrics)
            # Also check 32p Maratón cast-bar + track!
            api.action(room32, p32_list[0], "select_game", {"game": "maraton"})
            api.action(room32, p32_list[0], "start_game", {})
            wait_phase(tv32, "maraton", "pick_cat")
            tv32.wait_for_function("() => !document.getElementById('tv-stage-transition')?.children.length && document.querySelector('#stage-main > *') && getComputedStyle(document.querySelector('#stage-main > *')).opacity === '1'", timeout=8000)
            tv32.wait_for_timeout(500)
            t32_m = ART / "ui_hero_maraton_32p.png"
            tv32.screenshot(path=str(t32_m))
            hub_tiles.append(("Maratón — 32 Players Track", t32_m))
            audit(tv32, "tv:maraton:32p", True, metrics)
            ctx_32.close()
            browser.close()

            # ========== REEL 3: PHONE CONTROLLER INTERACTIONS VIDEO (390x844) ==========
            browser = p.chromium.launch()
            c3_dir = tmp_dir / "vid_phone"
            c3_dir.mkdir()
            ctx_ph3 = browser.new_context(
                viewport={"width": 390, "height": 844},
                has_touch=True,
                record_video_dir=str(c3_dir),
                record_video_size={"width": 390, "height": 844},
            )
            room3 = api.post("/api/room/create", {"lang": "en"})["room_code"]
            ph3, ana3 = mount_phone_join(ctx_ph3, room3, "Ana")
            b3 = api.post("/api/room/join", {"room": room3, "name": "Beto"})
            c3 = api.post("/api/room/join", {"room": room3, "name": "Carla"})
            d3 = api.post("/api/room/join", {"room": room3, "name": "Diego"})
            # Vibe Scale live dial sweep on phone!
            api.action(room3, ana3, "select_game", {"game": "vibe_scale"})
            api.action(room3, ana3, "start_game", {})
            wait_phone_phase(ph3, "vibe_scale", "create")
            ph3.wait_for_timeout(600)
            for pl in [ana3, b3, c3, d3]:
                sv = api.state(room3, "player", pl["player_id"])["view"]
                api.action(room3, pl, "submit", {"text": "" if sv.get("mode") == "draw" else "Cosmic soup", "drawing": VIBE_DRAWING if sv.get("mode") == "draw" else ""})
            wait_phone_phase(ph3, "vibe_scale", "guess")
            # Advance if Ana happens to be author
            for _ in range(4):
                if ph3.locator("#vs-slider").count() > 0:
                    break
                api.action(room3, ana3, "skip_timer", {})
                ph3.wait_for_timeout(450)
            if ph3.locator("#vs-slider").count() > 0:
                for val in [2, 8, 4, 9, 6]:
                    ph3.locator("#vs-slider").evaluate(f"el => {{ el.value = {val}; el.dispatchEvent(new Event('input', {{ bubbles: true }})); }}")
                    ph3.wait_for_timeout(350)
            # Dream Deck card pick + zoom lightbox!
            back_to_lobby(api, room3, ana3)
            api.action(room3, ana3, "select_game", {"game": "dream_deck"})
            api.action(room3, ana3, "start_game", {})
            wait_phone_phase(ph3, "dream_deck", "clue")
            ph3.wait_for_timeout(800)
            ph3.locator(".dream-hand-card").first.click()
            ph3.wait_for_timeout(500)
            ph3.locator(".dream-zoom-btn").first.click()
            ph3.wait_for_timeout(1200)
            ph3.locator(".dream-lightbox-close").first.click()
            ph3.wait_for_timeout(700)
            # Maraton phone flow!
            back_to_lobby(api, room3, ana3)
            api.action(room3, ana3, "set_lang", {"lang": "es"})
            api.action(room3, ana3, "select_game", {"game": "maraton"})
            api.action(room3, ana3, "start_game", {})
            wait_phone_phase(ph3, "maraton", "pick_cat")
            ph3.wait_for_timeout(1000)
            api.action(room3, ana3, "pick_cat", {"cat": "science", "level": 1})
            wait_phone_phase(ph3, "maraton", "answer")
            ph3.wait_for_timeout(1200)

            ctx_ph3.close()
            v3_files = list(c3_dir.glob("*.webm"))
            if v3_files:
                shutil.copy2(v3_files[0], ART / "demo_phone_controller.webm")
                print(f"[vp] saved demo_phone_controller.webm ({(ART / 'demo_phone_controller.webm').stat().st_size // 1024} KB)", flush=True)

            browser.close()

        # Compose 4 crisp contact sheets
        make_sheet(classic_tiles, ART / "ui_sheet_1_tv_classic.png", "TV SLOP v8.3 — TV WORLDS: GAMES 1–5 (CLASSIC PACK)", cols=3, tile_w=540, tile_h=304)
        make_sheet(orig_tiles, ART / "ui_sheet_2_tv_original.png", "TV SLOP v8.3 — TV WORLDS: GAMES 6–12 (ORIGINAL + MARATÓN)", cols=3, tile_w=540, tile_h=304)
        make_sheet(phone_tiles, ART / "ui_sheet_3_phones_all12.png", "TV SLOP v8.3 — PHONE CONTROLLERS: ALL 12 GAMES (390×844)", cols=4, tile_w=270, tile_h=584)
        make_sheet(hub_tiles, ART / "ui_sheet_4_hub_and_32p.png", "TV SLOP v8.3 — FULL-SCREEN HUB, 32-PLAYER CROWD & MARATÓN STEAL/CITATIONS", cols=3, tile_w=540, tile_h=304)

        ov = [m for m in metrics if m["h_overflow"] or m["v_overflow"]]
        report = {"screens": metrics, "overflows": ov, "errors": errs}
        (ART / "ui_vp_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(f"[vp] DONE screens={len(metrics)} overflows={len(ov)} errors={len(errs)}", flush=True)
        if errs:
            print("[vp] ERRORS:", errs[:10], flush=True)
            return 1
        return 0
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
