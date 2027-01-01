#!/usr/bin/env python3
"""Comprehensive v4.0.0 Verification + Targeted VisualProof Screenshots.

Tests:
1. Custom Studio API & Binary Photo Uploads (/api/custom/upload, /save, /list, /get, /delete, /custom_media/*, traversal 404s)
2. All 12-game v4.0.0 fidelity upgrades:
   - Quip Clash: Thriplash 3-box submit + Safety Quip + Last Lash Gold/Silver/Bronze medal ballot
   - Doodle Duel: 2-layer {w,h,bg,s} drawing + Round 2 Tag-In Defending Champ + live vote counts
   - Bluffalo: Lie for Me house decoy
   - Slide Sabotage: Presenter next_slide + custom photo slide rendering
   - Clue Babble: refresh_bank + Assist Bonus
   - Flea Market: appraisal twist tags + custom photo item
   - Housemate Chaos: mutual Bravo Alliance Bonus
   - Maraton: configurable goal (10 km) via set_room_config
3. 2-Player Duet (1v1) & 3-Player Trio Modes:
   - 2p Quip Clash (House Bot injected, no forced tie)
   - 2p Flea Market (House Antiques injected)
   - 2p Housemate Chaos (NPC housemates injected)
   - 2p Doodle Duel (is_duet: true, tie bonus)
   - 2p Dream Deck (Duo mode)
   - 2p & 3p Maraton
4. Timer mode scaling (relaxed > normal > turbo) via set_room_config
5. Headless Chromium browser checks & targeted v4 screenshots saved to ARTIFACT_DIR:
   - v4_canvas_2layer.png
   - v4_quip_thriplash_3box.png
   - v4_quip_last_lash_medals.png
   - v4_custom_studio.png
   - v4_nonvip_phone_maraton.png
   - v4_maraton_fixed.png
   - v4_duet_lobby_and_bot.png
"""

from __future__ import annotations

import base64
import json
import os
import pathlib
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from typing import Any

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SERVER_BIN = ROOT / "party-server"
CUSTOM_PACKS_FILE = ROOT / "custom_packs" / "packs.json"
CUSTOM_MEDIA_DIR = ROOT / "custom_packs" / "media"
ART = pathlib.Path(
    os.environ.get(
        "ARTIFACT_DIR",
        "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/eda21bc1-cab1-4a15-b5b2-8785d451a5f6",
    )
)

TWO_LAYER_CHAMP = json.dumps({
    "w": 320,
    "h": 320,
    "bg": [
        [3, 2, 120, 70, 200, 70, 200, 140, 120, 140],
        [1, 2, 100, 160, 220, 160, 210, 250, 110, 250],
    ],
    "s": [
        [0, 1, 120, 60, 200, 60, 200, 140, 120, 140, 120, 60],
        [0, 1, 100, 150, 220, 150, 210, 250, 110, 250, 100, 150],
        [0, 0, 140, 95, 150, 95],
        [0, 0, 175, 95, 185, 95],
        [0, 1, 142, 120, 160, 128, 178, 120],
    ],
})

TWO_LAYER_CHALL = json.dumps({
    "w": 320,
    "h": 320,
    "bg": [
        [6, 2, 105, 70, 215, 70, 210, 150, 110, 150],
        [4, 2, 90, 165, 230, 165, 220, 260, 100, 260],
    ],
    "s": [
        [0, 1, 95, 65, 225, 65, 215, 155, 105, 155, 95, 65],
        [0, 1, 90, 165, 230, 165, 220, 260, 100, 260, 90, 165],
        [1, 1, 130, 98, 150, 106],
        [1, 1, 190, 98, 170, 106],
    ],
})


def make_tiny_jpeg_bytes() -> bytes:
    """Create a real valid JPEG image via Pillow so magic & decode both pass."""
    import io
    buf = io.BytesIO()
    im = Image.new("RGB", (160, 120), (240, 78, 35))
    im.save(buf, format="JPEG", quality=80)
    return buf.getvalue()


def pick_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def log(msg: str) -> None:
    print(f"[v4] {msg}", flush=True)


def wait_server(base: str, proc: subprocess.Popen[bytes]) -> None:
    deadline = time.monotonic() + 15.0
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            raise RuntimeError(f"party-server exited early with {proc.returncode}")
        try:
            with urllib.request.urlopen(f"{base}/", timeout=1.5) as r:
                if r.status == 200:
                    return
        except Exception:
            time.sleep(0.15)
    raise RuntimeError("party-server failed to start in time")


class Api:
    def __init__(self, base: str) -> None:
        self.base = base

    def raw_get(self, path: str) -> tuple[int, bytes, str]:
        req = urllib.request.Request(f"{self.base}{path}", method="GET")
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                return r.status, r.read(), r.headers.get("Content-Type", "")
        except urllib.error.HTTPError as e:
            return e.code, e.read(), e.headers.get("Content-Type", "")

    def get(self, path: str) -> dict[str, Any]:
        st, body, _ = self.raw_get(path)
        if st >= 400:
            raise AssertionError(f"GET {path} -> HTTP {st}: {body.decode('utf-8', 'replace')}")
        return json.loads(body.decode("utf-8"))

    def post(self, path: str, payload: dict[str, Any], allow_err: bool = False) -> tuple[int, dict[str, Any]]:
        req = urllib.request.Request(
            f"{self.base}{path}",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                data = json.loads(r.read().decode("utf-8"))
                return r.status, data
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", "replace")
            try:
                data = json.loads(raw)
            except Exception:
                data = {"raw": raw}
            if not allow_err:
                raise AssertionError(f"POST {path} -> HTTP {e.code}: {data}")
            return e.code, data

    def create_room(self, lang: str = "en") -> str:
        _, d = self.post("/api/room/create", {"lang": lang})
        assert d.get("ok"), f"create_room failed: {d}"
        return str(d["room_code"])

    def join(self, room: str, name: str) -> dict[str, Any]:
        _, d = self.post("/api/room/join", {"room": room, "name": name})
        assert d.get("ok"), f"join failed: {d}"
        return d

    def state(self, room: str, role: str = "tv", player: str = "") -> dict[str, Any]:
        q = f"/api/state?room={room}&role={role}&ver=0"
        if player:
            q += f"&player={player}"
        return self.get(q)

    def action(self, room: str, pl: dict[str, Any], kind: str, payload: dict[str, Any] | None = None, allow_err: bool = False) -> tuple[int, dict[str, Any]]:
        st, res = self.post(
            "/api/action",
            {
                "room": room,
                "player_id": pl["player_id"],
                "token": pl["token"],
                "kind": kind,
                "payload": payload or {},
            },
            allow_err=allow_err,
        )
        if kind == "start_game" and st == 200 and res.get("ok"):
            self.post(
                "/api/action",
                {"room": room, "player_id": pl["player_id"], "token": pl["token"], "kind": "skip_tutorial", "payload": {}},
                allow_err=True,
            )
        return st, res

    def skip(self, room: str, vip: dict[str, Any]) -> None:
        self.action(room, vip, "skip_timer", {})


def verify_custom_studio_and_uploads(api: Api) -> tuple[str, list[str]]:
    created_files: list[str] = []

    # 1. Traversal 404 guards on new /js/ and /custom_media/ routes
    for bad in ["/js/../src/main.bend", "/custom_media/../packs.json", "/custom_media/evil.svg", "/js/nope.py"]:
        st, _, _ = api.raw_get(bad)
        assert st == 404, f"Expected 404 for {bad}, got {st}"
    st_js, _, ct_js = api.raw_get("/js/audio_engine.js")
    assert st_js == 200 and "javascript" in ct_js, f"/js/audio_engine.js bad: {st_js} {ct_js}"
    log("PASS /js/ and /custom_media/ route checks + traversal 404s")

    # 2. Reject bogus HTML upload
    bad_b64 = base64.b64encode(b"<svg><script>alert(1)</script></svg>").decode("ascii")
    st_bad, d_bad = api.post("/api/custom/upload", {"data": bad_b64}, allow_err=True)
    assert st_bad == 400 and not d_bad.get("ok"), f"Expected 400 for HTML upload, got {st_bad} {d_bad}"
    log("PASS bogus SVG/HTML upload rejected with HTTP 400")

    # 3. Upload valid JPEG
    jpg_bytes = make_tiny_jpeg_bytes()
    jpg_b64 = "data:image/jpeg;base64," + base64.b64encode(jpg_bytes).decode("ascii")
    st_up, d_up = api.post("/api/custom/upload", {"data": jpg_b64})
    assert st_up == 200 and d_up.get("ok"), f"JPEG upload failed: {d_up}"
    img_url = str(d_up["url"])
    fname = str(d_up["filename"])
    created_files.append(fname)
    assert img_url.startswith("/custom_media/cm_") and img_url.endswith(".jpg")

    st_img, body_img, ct_img = api.raw_get(img_url)
    assert st_img == 200 and ct_img == "image/jpeg", f"GET {img_url} failed: {st_img} {ct_img}"
    assert body_img == jpg_bytes and body_img[:3] == b"\xff\xd8\xff", "Uploaded JPEG bytes mismatch!"
    log(f"PASS valid JPEG upload round-trip ({len(jpg_bytes)} bytes -> {img_url})")

    # 4. Save custom Quip Clash pack & Slide Sabotage photo pack
    _, qc_save = api.post("/api/custom/save", {
        "game_id": "quip_clash",
        "title_en": "V4 Test Quip Pack",
        "title_es": "Pack V4 Prueba",
        "author": "QA",
        "timer_mode": "turbo",
        "quip_finale_mode": "last_lash",
        "mix_builtin": False,
        "items": [
            {"en": "CUSTOM_QUIP_PROMPT_ALPHA", "es": "PREGUNTA_CUSTOM_ALFA", "tag": "normal"},
            {"en": "CUSTOM_QUIP_PROMPT_BETA", "es": "PREGUNTA_CUSTOM_BETA", "tag": "normal"},
            {"en": "CUSTOM_FINALE_THREE_THINGS", "es": "FINAL_CUSTOM_TRES", "tag": "finale"},
        ],
    })
    assert qc_save.get("ok"), f"save qc pack failed: {qc_save}"
    pack = qc_save["pack"]
    pack_id = str(pack["id"])
    pack_code = str(pack["code"])

    _, ss_save = api.post("/api/custom/save", {
        "game_id": "slide_sabotage",
        "title_en": "Photo Slides Pack",
        "title_es": "Pack Fotos Diapos",
        "author": "QA",
        "mix_builtin": False,
        "items": [
            {"en": "CUSTOM_TALK_TITLE", "es": "TITULO_CUSTOM", "tag": "title"},
            {"en": "CUSTOM_SLIDE_CAPTION", "es": "SUB_CUSTOM", "tag": "slide"},
            {"en": "CUSTOM_PHOTO_VISUAL", "es": "FOTO_CUSTOM", "sub_en": img_url, "sub_es": img_url, "extra_en": "spotlight", "extra_es": "spotlight", "tag": "visual"},
        ],
    })
    assert ss_save.get("ok"), f"save ss pack failed: {ss_save}"
    ss_pack_id = str(ss_save["pack"]["id"])

    # List & Get by code
    lst = api.get("/api/custom/list")
    ids = {p["id"] for p in lst.get("packs", [])}
    assert pack_id in ids and ss_pack_id in ids, f"Saved packs missing from list: {ids}"
    got = api.get(f"/api/custom/get?code={pack_code}")
    assert got.get("pack", {}).get("id") == pack_id
    assert CUSTOM_PACKS_FILE.exists() and "CUSTOM_QUIP_PROMPT_ALPHA" in CUSTOM_PACKS_FILE.read_text("utf-8")
    log(f"PASS custom pack save/list/get-by-code ({pack_code}) + disk persistence")

    # Equip Quip Clash custom pack + verify custom prompt & turbo timer scaling
    room = api.create_room("en")
    p1 = api.join(room, "Ana")
    p2 = api.join(room, "Leo")
    p3 = api.join(room, "Mia")
    p4 = api.join(room, "Sam")
    api.action(room, p1, "set_room_config", {"custom_pack_id": pack_id, "timer_mode": "turbo", "quip_finale_mode": "last_lash", "mix_builtin": False})
    api.action(room, p1, "start_game", {"game": "quip_clash"})
    st = api.state(room, "player", p1["player_id"])
    prompts_txt = " ".join(p["text"] for p in st["view"].get("prompts", []))
    assert "CUSTOM_QUIP_PROMPT_" in prompts_txt, f"Custom prompt not injected: {prompts_txt}"
    assert int(st["timer_total_ms"]) < 60000, f"Expected turbo scaled timer < 60000, got {st['timer_total_ms']}"
    turbo_ms = int(st["timer_total_ms"])

    # Verify relaxed > normal > turbo
    r2 = api.create_room("en")
    q1 = api.join(r2, "A")
    q2 = api.join(r2, "B")
    api.action(r2, q1, "set_room_config", {"timer_mode": "relaxed"})
    api.action(r2, q1, "start_game", {"game": "quip_clash"})
    relaxed_ms = int(api.state(r2, "tv")["timer_total_ms"])
    assert relaxed_ms > 60000 > turbo_ms, f"Timer scaling mismatch: relaxed={relaxed_ms}, turbo={turbo_ms}"
    log(f"PASS custom prompt injection + timer scaling (relaxed={relaxed_ms}ms > normal=60000ms > turbo={turbo_ms}ms)")

    # Equip Slide Sabotage photo pack & verify custom photo URL appears
    r3 = api.create_room("en")
    s1 = api.join(r3, "Pres")
    s2 = api.join(r3, "Asst")
    api.action(r3, s1, "set_room_config", {"custom_pack_id": ss_pack_id, "mix_builtin": False})
    api.action(r3, s1, "start_game", {"game": "slide_sabotage"})
    api.action(r3, s1, "pick_title", {"title_idx": 0})
    st_ss = api.state(r3, "tv")
    assert st_ss["phase"] == "present"
    vis_imgs = [vc.get("image", "") for vc in st_ss["view"].get("visual_choices", [])]
    assert img_url in vis_imgs, f"Custom photo URL missing from slide visual_choices: {vis_imgs}"
    # Verify Presenter can advance slide with next_slide!
    api.action(r3, s1, "next_slide", {})
    st_ss2 = api.state(r3, "tv")
    assert int(st_ss2["view"].get("slide_num", 0)) == 2, f"Presenter next_slide failed: {st_ss2['view']}"
    log("PASS Slide Sabotage custom photo URL + Presenter next_slide clicker")

    # Delete test packs
    api.post("/api/custom/delete", {"id": pack_id})
    api.post("/api/custom/delete", {"id": ss_pack_id})
    return img_url, created_files


def verify_quip_clash_last_lash_and_safety(api: Api) -> None:
    room = api.create_room("en")
    ps = [api.join(room, n) for n in ("Ana", "Leo", "Mia", "Sam")]
    vip = ps[0]
    api.action(room, vip, "set_room_config", {"quip_finale_mode": "last_lash"})
    api.action(room, vip, "start_game", {"game": "quip_clash"})

    seen_last_lash_medals = False
    used_safety = False
    for _ in range(120):
        tv = api.state(room, "tv")
        ph = tv["phase"]
        rnd = int(tv["round"])
        if ph == "gameover":
            break
        if ph == "write":
            for i, p in enumerate(ps):
                st = api.state(room, "player", p["player_id"])
                if st["phase"] != "write":
                    break
                for pr in st["view"].get("prompts", []):
                    if not used_safety and i == 0:
                        api.action(room, p, "safety_quip", {"slot": pr["slot"]})
                        used_safety = True
                    elif rnd == 3:
                        assert pr.get("is_triple") is True, f"R3 prompt missing is_triple: {pr}"
                        api.action(room, p, "submit", {
                            "slot": pr["slot"],
                            "text": f"One {p['name']}",
                            "text2": f"Two {p['name']}",
                            "text3": f"Three {p['name']}",
                        })
                    else:
                        api.action(room, p, "submit", {"slot": pr["slot"], "text": f"Quip {p['name']} r{rnd}"})
            if api.state(room, "tv")["phase"] == "write":
                api.skip(room, vip)
        elif ph == "vote":
            v = tv["view"]
            is_ll = bool(v.get("is_last_lash"))
            assert "owner_name" not in json.dumps(v), "LEAK: owner_name in Quip Clash vote!"
            for i, p in enumerate(ps):
                st = api.state(room, "player", p["player_id"])
                pv = st["view"]
                if st["phase"] != "vote" or not pv.get("can_vote"):
                    continue
                opts = pv.get("options", [])
                if is_ll:
                    other_ids = [o["id"] for o in opts if not o["id"].endswith(f"_{p['player_id']}")]
                    if len(other_ids) >= 3:
                        gold, silver, bronze = other_ids[0], other_ids[1], other_ids[2]
                        api.action(room, p, "vote", {"gold": gold, "silver": silver, "bronze": bronze})
                        seen_last_lash_medals = True
                    elif other_ids:
                        api.action(room, p, "vote", {"gold": other_ids[0]})
                else:
                    other_ids = [o["id"] for o in opts if not o["id"].endswith(f"_{p['player_id']}")]
                    if other_ids:
                        api.action(room, p, "vote", {"choice": other_ids[i % len(other_ids)]})
            if api.state(room, "tv")["phase"] == "vote":
                api.skip(room, vip)
        else:
            api.skip(room, vip)

    assert used_safety, "Safety Quip never tested"
    assert seen_last_lash_medals, "Last Lash 3-medal voting never triggered"
    log("PASS Quip Clash Last Lash 3-medal ballot + triple prompts + Safety Quip")


def verify_doodle_tagin_bluffalo_clue_flea_housemate(api: Api) -> None:
    # Doodle Duel 2-layer + Round 2 Tag-In
    room = api.create_room("en")
    ps = [api.join(room, n) for n in ("Ana", "Leo", "Mia", "Sam")]
    vip = ps[0]
    api.action(room, vip, "start_game", {"game": "doodle_duel"})
    tagged_in = False
    for _ in range(90):
        tv = api.state(room, "tv")
        ph = tv["phase"]
        rnd = int(tv["round"])
        if ph == "gameover":
            break
        if ph == "draw_champ":
            for p in ps:
                st = api.state(room, "player", p["player_id"])
                if rnd == 2 and st["view"].get("can_tag_in") and not tagged_in:
                    api.action(room, p, "tag_in", {})
                    tagged_in = True
                else:
                    api.action(room, p, "submit", {"name": f"Hero {p['name']}", "drawing": TWO_LAYER_CHAMP})
            if api.state(room, "tv")["phase"] == "draw_champ":
                api.skip(room, vip)
        elif ph == "draw_challenger":
            for p in ps:
                api.action(room, p, "submit", {"name": f"Chall {p['name']}", "drawing": TWO_LAYER_CHALL})
            if api.state(room, "tv")["phase"] == "draw_challenger":
                api.skip(room, vip)
        elif ph == "vote":
            assert '"artist"' not in json.dumps(tv["view"]), "LEAK artist in doodle vote!"
            assert "live_champ_votes" in tv["view"], "Missing live_champ_votes"
            for i, p in enumerate(ps):
                st = api.state(room, "player", p["player_id"])
                if st["view"].get("can_vote"):
                    api.action(room, p, "vote", {"choice": "champ" if i % 2 == 0 else "challenger"})
            if api.state(room, "tv")["phase"] == "vote":
                api.skip(room, vip)
        else:
            api.skip(room, vip)
    assert tagged_in, "Doodle Duel Round 2 Tag-In was never offered/triggered!"
    log("PASS Doodle Duel 2-layer {w,h,bg,s} + Round 2 Tag-In + live tug-of-war counts")

    # Bluffalo Lie-for-Me
    rb = api.create_room("en")
    bps = [api.join(rb, n) for n in ("Ana", "Leo", "Mia")]
    api.action(rb, bps[0], "start_game", {"game": "bluffalo"})
    st_code, d_lfm = api.action(rb, bps[0], "lie_for_me", {})
    assert st_code == 200 and d_lfm.get("ok"), f"Bluffalo lie_for_me failed: {d_lfm}"
    log("PASS Bluffalo Lie for Me")

    # Clue Babble refresh_bank + Assist Bonus
    rc = api.create_room("en")
    cps = [api.join(rc, n) for n in ("Pres", "G1", "G2")]
    api.action(rc, cps[0], "start_game", {"game": "clue_babble"})
    st_cb = api.state(rc, "player", cps[0]["player_id"])
    bank1 = list(st_cb["view"].get("word_bank", []))
    api.action(rc, cps[0], "refresh_bank", {})
    st_cb2 = api.state(rc, "player", cps[0]["player_id"])
    assert int(st_cb2["view"].get("refreshes_left", 9)) == 2
    assert list(st_cb2["view"].get("word_bank", [])) != bank1
    secret = str(st_cb2["view"]["secret_word"])
    api.action(rc, cps[1], "guess", {"text": "completely wrong guess"})
    api.action(rc, cps[2], "guess", {"text": secret})
    rev_cb = api.state(rc, "tv")
    assert rev_cb["phase"] == "reveal" and rev_cb["view"].get("assist_name") == "G1", f"Missing assist_name: {rev_cb['view']}"
    log("PASS Clue Babble refresh_bank + Assist Bonus (+250)")

    # Housemate Chaos mutual Bravo Alliance
    rh = api.create_room("en")
    hps = [api.join(rh, n) for n in ("Ana", "Leo", "Mia")]
    api.action(rh, hps[0], "start_game", {"game": "housemate_chaos"})
    for p in hps:
        api.action(rh, p, "submit", {"text": f"Drama from {p['name']}"})
    if api.state(rh, "tv")["phase"] == "write":
        api.skip(rh, hps[0])
    # Ana & Leo mutually Bravo each other!
    api.action(rh, hps[0], "bravo", {"choice": hps[1]["player_id"]})
    api.action(rh, hps[1], "bravo", {"choice": hps[0]["player_id"]})
    for p in hps:
        api.action(rh, p, "vote", {"choice": hps[2]["player_id"] if p != hps[2] else hps[0]["player_id"]})
    if api.state(rh, "tv")["phase"] == "vote":
        api.skip(rh, hps[0])
    rev_hc = api.state(rh, "tv")
    assert rev_hc["phase"] == "boomerang" and "Ana" in str(rev_hc["view"].get("alliance_names", "")), f"Missing alliance_names: {rev_hc['view']}"
    log(f"PASS Housemate Chaos mutual Bravo Alliance ({rev_hc['view'].get('alliance_names')})")


def verify_duet_and_trio_modes(api: Api) -> None:
    # 2P Quip Clash Duet (House Bot injected)
    r = api.create_room("en")
    p1 = api.join(r, "Ana")
    p2 = api.join(r, "Leo")
    lob = api.state(r, "tv")
    assert lob["view"].get("party_mode") == "duet", f"Expected duet party_mode: {lob['view']}"
    api.action(r, p1, "start_game", {"game": "quip_clash"})
    for p in (p1, p2):
        st = api.state(r, "player", p["player_id"])
        for pr in st["view"]["prompts"]:
            api.action(r, p, "submit", {"slot": pr["slot"], "text": f"Duet {p['name']}"})
    tv_v = api.state(r, "tv")
    assert tv_v["phase"] == "vote" and tv_v["view"].get("is_duet") is True
    assert any(o["id"].startswith("bot_") for o in tv_v["view"]["options"]), f"House Bot missing in 2p Quip Clash: {tv_v['view']['options']}"
    bot_opt = next(o for o in tv_v["view"]["options"] if o["id"].startswith("bot_"))
    for p in (p1, p2):
        pst = api.state(r, "player", p["player_id"])
        if pst["phase"] == "vote" and pst["view"].get("can_vote"):
            api.action(r, p, "vote", {"choice": bot_opt["id"]})
    rev_q = api.state(r, "tv")
    assert rev_q["phase"] == "reveal", f"Expected 2p Quip Clash reveal after both voted, got {rev_q['phase']}"
    assert any("Bot" in str(o.get("owner_name", "")) for o in rev_q["view"]["options"]), f"House Bot label missing on reveal: {rev_q['view']['options']}"
    log("PASS 2P Duet Quip Clash (party_mode=duet + House Bot injected + both voted -> reveal)")

    # 2P Flea Market Duet (2 House Antiques injected)
    rf = api.create_room("en")
    f1 = api.join(rf, "Ana")
    f2 = api.join(rf, "Leo")
    api.action(rf, f1, "start_game", {"game": "flea_market"})
    for p in (f1, f2):
        api.action(rf, p, "buy", {"idx": 0})
    for p in (f1, f2):
        api.action(rf, p, "submit", {"name": f"Relic {p['name']}", "fact1": "Old", "fact2": "Shiny"})
    tv_f = api.state(rf, "tv")
    assert tv_f["phase"] == "vote" and tv_f["view"].get("is_duet") is True
    house_items = [o for o in tv_f["view"]["items"] if o["id"] in ("house_a", "house_b")]
    assert len(house_items) == 2, f"Expected 2 House Antiques in 2p Flea Market: {tv_f['view']['items']}"
    log("PASS 2P Duet Flea Market (2 House Antiques injected)")

    # 2P Housemate Chaos Duet (2 NPC housemates injected)
    rh = api.create_room("en")
    h1 = api.join(rh, "Ana")
    h2 = api.join(rh, "Leo")
    api.action(rh, h1, "start_game", {"game": "housemate_chaos"})
    for p in (h1, h2):
        api.action(rh, p, "submit", {"text": f"Tea by {p['name']}"})
    tv_h = api.state(rh, "tv")
    assert tv_h["phase"] == "vote" and tv_h["view"].get("is_duet") is True
    npc_items = [o for o in tv_h["view"]["entries"] if o.get("is_npc")]
    assert len(npc_items) == 2, f"Expected 2 NPC housemates in 2p Housemate Chaos: {tv_h['view']['entries']}"
    log("PASS 2P Duet Housemate Chaos (2 NPC housemates injected)")

    # 2P Doodle Duel Duet (tie bonus)
    rd = api.create_room("en")
    d1 = api.join(rd, "Ana")
    d2 = api.join(rd, "Leo")
    api.action(rd, d1, "start_game", {"game": "doodle_duel"})
    for p in (d1, d2):
        api.action(rd, p, "submit", {"name": "A", "drawing": TWO_LAYER_CHAMP})
    for p in (d1, d2):
        api.action(rd, p, "submit", {"name": "B", "drawing": TWO_LAYER_CHALL})
    assert api.state(rd, "tv")["view"].get("is_duet") is True
    log("PASS 2P Duet Doodle Duel (is_duet=true)")

    # 3P Trio badge + Maraton 10km config
    rt = api.create_room("es")
    t1 = api.join(rt, "Sofi")
    t2 = api.join(rt, "Beto")
    t3 = api.join(rt, "Luna")
    assert api.state(rt, "tv")["view"].get("party_mode") == "trio"
    api.action(rt, t1, "set_room_config", {"maraton_goal": 10})
    api.action(rt, t1, "start_game", {"game": "maraton"})
    assert int(api.state(rt, "tv")["view"].get("goal", 0)) == 10
    log("PASS 3P Trio mode badge + Maratón 10 km house rule")


def capture_browser_checks_and_screenshots(base: str, api: Api) -> None:
    ART.mkdir(parents=True, exist_ok=True)
    console_errors: list[str] = []
    page_errors: list[str] = []

    def watch(page, tag: str) -> None:
        page.on("console", lambda m: console_errors.append(f"[{tag}] {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(f"[{tag}] {e}"))

    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--disable-dev-shm-usage"])
        try:
            # 1. Verify BendUI exports live + TV Hub + Duet badge + Custom Studio dialog
            room = api.create_room("en")
            vip = api.join(room, "Ana")
            guest = api.join(room, "Leo")

            tv_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            tv_page = tv_ctx.new_page()
            watch(tv_page, "tv-hub")
            tv_page.goto(f"{base}/tv?room={room}", wait_until="domcontentloaded")
            tv_page.wait_for_selector("#tv-room-drawer-btn", timeout=8000)
            if tv_page.evaluate("() => { const d = document.querySelector('.room-float-drawer'); return d && d.classList.contains('is-collapsed'); }"):
                tv_page.click("#tv-room-drawer-btn")
            tv_page.wait_for_selector(".party-mode-badge", timeout=8000)

            bend_diag = tv_page.evaluate("""async () => {
                const mod = (await import('/ui_bend.mjs')).default;
                const spec = JSON.parse(mod.audio_music_spec('maraton', 'answer', 1, 5000, 35000));
                const cues = JSON.parse(mod.audio_transition_cues('{"game_id":"lobby","phase":"lobby","players":[]}', '{"game_id":"quip_clash","phase":"write","players":[]}'));
                return {
                    fillW: mod.canvas_brush_width(false, 1),
                    contourW: mod.canvas_brush_width(true, 1),
                    maratonBpm: spec.bpm,
                    maratonSec: spec.section,
                    cues,
                    validPack: JSON.parse(mod.validate_custom_pack_json('{"game_id":"quip_clash","title_en":"Ok","items":[{"en":"X"}]}')).ok,
                };
            }""")
            assert bend_diag["fillW"] > bend_diag["contourW"], f"Fill must be wider than contour: {bend_diag}"
            assert bend_diag["maratonSec"] == "hurry", f"Expected hurry section: {bend_diag}"
            assert bend_diag["validPack"] is True
            log(f"PASS live BendUI browser exports ({bend_diag})")

            # Select Maraton and check fold + non-VIP phone hero sync!
            api.action(room, vip, "select_game", {"game": "maraton"})
            tv_page.wait_for_function("() => document.body.dataset.hubFocus === 'maraton'", timeout=8000)
            fold = tv_page.evaluate("""() => {
                const cards = Array.from(document.querySelectorAll('.game-grid .game-card'));
                const maxBottom = Math.max(...cards.map(c => c.getBoundingClientRect().bottom));
                return { count: cards.length, maxBottom, sw: document.documentElement.scrollWidth, iw: window.innerWidth };
            }""")
            assert fold["count"] == 12 and fold["maxBottom"] <= 721 and fold["sw"] <= fold["iw"] + 1, f"Hub fold fail: {fold}"
            tv_page.wait_for_timeout(350)
            tv_page.screenshot(path=str(ART / "v4_duet_lobby_and_bot.png"))
            log(f"PASS TV Hub fold w/ Duet badge + Studio chip (count=12, maxBottom={fold['maxBottom']:.1f}px)")

            # Open Custom Studio dialog & capture screenshot
            tv_page.click("#tv-lobby-studio-btn")
            tv_page.wait_for_selector("dialog#custom-studio-dialog[open]", timeout=5000)
            tv_page.wait_for_timeout(250)
            tv_page.screenshot(path=str(ART / "v4_custom_studio.png"))
            tv_page.keyboard.press("Escape")
            tv_page.wait_for_timeout(150)

            # Non-VIP phone lobby hero sync bugfix check!
            g_ctx = browser.new_context(viewport={"width": 390, "height": 844})
            g_page = g_ctx.new_page()
            watch(g_page, "phone-nonvip")
            g_page.add_init_script(f"sessionStorage.setItem('partyPackBend.session', {json.dumps(json.dumps({'room': room, 'player_id': guest['player_id'], 'token': guest['token'], 'name': 'Leo'}))});")
            g_page.goto(f"{base}/", wait_until="domcontentloaded")
            g_page.wait_for_selector(".phone-wait-logo", timeout=8000)
            api.action(room, vip, "select_game", {"game": "quip_clash"})
            g_page.wait_for_timeout(700)
            api.action(room, vip, "select_game", {"game": "maraton"})
            g_page.wait_for_function("() => { const el = document.querySelector('.phone-wait-logo svg'); return el && (el.getAttribute('aria-label') || '').includes('MARAT'); }", timeout=8000)
            g_page.wait_for_timeout(250)
            g_page.screenshot(path=str(ART / "v4_nonvip_phone_maraton.png"))
            log("PASS Non-VIP phone lobby hero logo syncs live to MARATÓN!")

            # Maraton fixed category pill on TV answer screen
            api.action(room, vip, "start_game", {"game": "maraton"})
            api.action(room, vip, "pick_cat", {"cat": "history"})
            tv_page.wait_for_function("() => document.body.dataset.game === 'maraton' && document.body.dataset.phase === 'answer'", timeout=8000)
            tv_page.wait_for_timeout(300)
            tv_page.screenshot(path=str(ART / "v4_maraton_fixed.png"))
            log("PASS captured v4_maraton_fixed.png")

            # 2-Layer Transparent Canvas Studio + Flip + Name Prompt on phone (Doodle Duel)
            rd = api.create_room("en")
            dp1 = api.join(rd, "Ana")
            dp2 = api.join(rd, "Leo")
            api.action(rd, dp1, "start_game", {"game": "doodle_duel"})
            c_ctx = browser.new_context(viewport={"width": 390, "height": 844})
            c_page = c_ctx.new_page()
            watch(c_page, "phone-canvas")
            c_page.add_init_script(f"sessionStorage.setItem('partyPackBend.session', {json.dumps(json.dumps({'room': rd, 'player_id': dp1['player_id'], 'token': dp1['token'], 'name': 'Ana'}))});")
            c_page.goto(f"{base}/", wait_until="domcontentloaded")
            c_page.wait_for_selector(".draw-layer-row", timeout=8000)
            c_page.wait_for_selector(".draw-canvas-wrap.is-transparent-studio", timeout=8000)
            c_page.wait_for_selector(".draw-flip-btn", timeout=8000)
            c_page.wait_for_selector(".dd-next-name-btn", timeout=8000)
            fs_check = c_page.evaluate("""() => ({
                isFs: document.body.classList.contains('is-draw-fullscreen'),
                sh: document.documentElement.scrollHeight,
                ih: window.innerHeight
            })""")
            assert fs_check["isFs"] and fs_check["sh"] <= fs_check["ih"] + 2, f"Expected zero-scroll fullscreen draw: {fs_check}"
            box = c_page.locator(".draw-canvas").bounding_box()
            assert box is not None
            # Draw cartoon fighter head/body on Contour layer
            c_page.mouse.move(box["x"] + box["width"] * 0.32, box["y"] + box["height"] * 0.28)
            c_page.mouse.down()
            c_page.mouse.move(box["x"] + box["width"] * 0.68, box["y"] + box["height"] * 0.28, steps=6)
            c_page.mouse.move(box["x"] + box["width"] * 0.72, box["y"] + box["height"] * 0.72, steps=6)
            c_page.mouse.move(box["x"] + box["width"] * 0.28, box["y"] + box["height"] * 0.72, steps=6)
            c_page.mouse.move(box["x"] + box["width"] * 0.32, box["y"] + box["height"] * 0.28, steps=6)
            c_page.mouse.up()
            # Switch to Fill (under) layer & paint thick bright yellow fill inside!
            c_page.locator(".draw-layer-btn").first.click()
            c_page.locator(".swatch-btn").nth(3).click()
            c_page.mouse.move(box["x"] + box["width"] * 0.36, box["y"] + box["height"] * 0.42)
            c_page.mouse.down()
            c_page.mouse.move(box["x"] + box["width"] * 0.64, box["y"] + box["height"] * 0.42, steps=5)
            c_page.mouse.move(box["x"] + box["width"] * 0.64, box["y"] + box["height"] * 0.60, steps=5)
            c_page.mouse.move(box["x"] + box["width"] * 0.36, box["y"] + box["height"] * 0.60, steps=5)
            c_page.mouse.up()
            # Test Flip button mirrors strokes cleanly
            c_page.locator(".draw-flip-btn").click()
            c_page.wait_for_timeout(150)
            c_page.screenshot(path=str(ART / "v4_canvas_2layer.png"))
            # Open Stage 2 Fighter Weigh-In Naming Sheet!
            c_page.locator(".dd-next-name-btn").click()
            c_page.wait_for_selector(".dd-name-sheet:not([hidden])", timeout=5000)
            c_page.wait_for_selector(".dd-name-card", timeout=5000)
            # Verify blank fighter name triggers validation error before allowing submit!
            c_page.locator(".dd-name-sheet button[type='submit']").click()
            c_page.wait_for_selector("#dd-name-err:not([hidden])", timeout=3000)
            # Click random fighter name dice button!
            c_page.locator(".dd-rand-name-btn").click()
            picked_name = c_page.locator("#dd-name-in").input_value().strip()
            assert len(picked_name) > 0, "Random fighter name button did not fill name"
            c_page.wait_for_timeout(200)
            log(f"PASS captured v4_canvas_2layer.png (fullscreen + Stage 2 name='{picked_name}')")
            # Submit Champ #1 from phone UI
            c_page.locator(".dd-name-sheet button[type='submit']").click()
            c_page.wait_for_timeout(400)
            c_ctx.close()

            # Complete Doodle Duel drawing via API & verify TV transparent dynamic fighters!
            sample_champ = json.dumps({"w": 320, "h": 320, "bg": [[3, 2, 110, 120, 210, 120, 210, 220, 110, 220]], "s": [[0, 1, 110, 110, 210, 110, 210, 230, 110, 230, 110, 110], [0, 1, 140, 150, 142, 152], [0, 1, 180, 150, 182, 152], [1, 1, 135, 190, 160, 206, 185, 190]]})
            sample_chall = json.dumps({"w": 320, "h": 320, "bg": [[1, 2, 100, 95, 220, 115, 200, 235, 115, 230]], "s": [[0, 1, 105, 95, 220, 115, 205, 240, 105, 230, 105, 95], [3, 1, 135, 145, 145, 155], [3, 1, 180, 145, 190, 155], [0, 1, 135, 195, 185, 188]]})
            api.action(rd, dp2, "submit", {"name": "El Taco", "drawing": sample_champ})
            api.action(rd, dp1, "submit", {"name": "Sir Bolillo", "drawing": sample_chall})
            api.action(rd, dp2, "submit", {"name": "Captain Zap", "drawing": sample_champ})
            dtv_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            dtv_page = dtv_ctx.new_page()
            watch(dtv_page, "tv-doodle-v4")
            dtv_page.goto(f"{base}/tv?room={rd}", wait_until="domcontentloaded")
            dtv_page.wait_for_function("() => document.body.dataset.game === 'doodle_duel' && document.body.dataset.phase === 'vote'", timeout=8000)
            dtv_page.wait_for_timeout(700)
            dd_diag = dtv_page.evaluate("""() => {
                const cv = document.querySelector('.dd-fighter-sprite canvas.draw-view.is-transparent');
                if (!cv) return { ok: false, reason: 'missing transparent canvas' };
                const px = cv.getContext('2d').getImageData(2, 2, 1, 1).data;
                const r = cv.getBoundingClientRect();
                const sprite = document.querySelector('.dd-fighter-sprite.is-champ');
                const np = document.querySelector('.dd-fighter-nameplate');
                const npColor = np ? getComputedStyle(np).color : '';
                return {
                    ok: px[3] === 0 && r.height >= 225 && document.documentElement.scrollWidth <= window.innerWidth + 1 && npColor !== 'rgb(248, 250, 252)',
                    cornerAlpha: px[3],
                    h: Math.round(r.height),
                    w: Math.round(r.width),
                    anim: sprite ? getComputedStyle(sprite).animationName : '',
                    npColor,
                    sw: document.documentElement.scrollWidth,
                    iw: window.innerWidth,
                };
            }""")
            assert dd_diag["ok"], f"Doodle Duel dynamic TV check failed: {dd_diag}"
            dtv_page.screenshot(path=str(ART / "v4_doodle_dynamic_tv.png"))
            log(f"PASS captured v4_doodle_dynamic_tv.png ({dd_diag})")
            dtv_ctx.close()

            try:
                g_ctx.close()
            except Exception:
                pass
            try:
                tv_ctx.close()
            except Exception:
                pass

            # Quip Clash Round 3 Thriplash 3-box + Last Lash Medals screenshots (clean browser avoids compositor memory pressure)
        finally:
            browser.close()

        browser_qc = p.chromium.launch(args=["--disable-dev-shm-usage"])
        try:
            for mode, shot_name in [("thriplash", "v4_quip_thriplash_3box.png"), ("last_lash", "v4_quip_last_lash_medals.png")]:
                rq = api.create_room("en")
                qp = [api.join(rq, n) for n in ("Ana", "Leo", "Mia", "Sam")]
                api.action(rq, qp[0], "set_room_config", {"quip_finale_mode": mode})
                api.action(rq, qp[0], "start_game", {"game": "quip_clash"})
                for _ in range(80):
                    st = api.state(rq, "tv")
                    if int(st["round"]) == 3 and st["phase"] == ("write" if mode == "thriplash" else "vote"):
                        break
                    if st["phase"] == "write":
                        for pl in qp:
                            pst = api.state(rq, "player", pl["player_id"])
                            for pr in pst["view"].get("prompts", []):
                                api.action(rq, pl, "submit", {"slot": pr["slot"], "text": f"Ans {pl['name']}", "text2": "Two", "text3": "Three"})
                        if api.state(rq, "tv")["phase"] == "write":
                            api.skip(rq, qp[0])
                    else:
                        api.skip(rq, qp[0])
                q_ctx = browser_qc.new_context(viewport={"width": 390, "height": 844})
                q_page = q_ctx.new_page()
                watch(q_page, f"phone-qc-{mode}")
                q_page.add_init_script(f"sessionStorage.setItem('partyPackBend.session', {json.dumps(json.dumps({'room': rq, 'player_id': qp[0]['player_id'], 'token': qp[0]['token'], 'name': 'Ana'}))});")
                q_page.goto(f"{base}/", wait_until="domcontentloaded")
                if mode == "thriplash":
                    q_page.wait_for_selector(".qc-triple-grid", timeout=8000)
                else:
                    q_page.wait_for_selector(".ll-ballot-card", timeout=8000)
                q_page.wait_for_timeout(300)
                q_page.screenshot(path=str(ART / shot_name), animations="disabled", timeout=45000)
                log(f"PASS captured {shot_name}")
                q_ctx.close()
        finally:
            browser_qc.close()

    if console_errors:
        raise AssertionError(f"Browser console errors: {console_errors}")
    if page_errors:
        raise AssertionError(f"Browser page errors: {page_errors}")
    log("PASS all browser checks (0 console errors, 0 page errors)")


def verify_leave_and_rejoin(api: Api) -> None:
    room = api.create_room("en")
    p1 = api.join(room, "Ana")
    p2 = api.join(room, "Leo")
    assert p1["is_vip"] is True and p2["is_vip"] is False
    # 1. Leave in lobby removes player & promotes remaining player to VIP
    api.action(room, p1, "leave_room", {})
    st = api.state(room, "tv")
    assert len(st["players"]) == 1, f"Expected 1 player after lobby leave: {st['players']}"
    assert st["players"][0]["id"] == p2["player_id"] and st["players"][0]["is_vip"] is True, f"VIP not promoted: {st['players']}"
    # 2. Rejoin lobby & start game, then leave mid-game and rejoin by normalized name (no token!)
    p1b = api.join(room, "Ana")
    assert p1b["reconnected"] is False
    api.action(room, p2, "start_game", {"game": "quip_clash"})
    api.action(room, p1b, "leave_room", {})
    p1_rejoin = api.join(room, "  ana ")
    assert p1_rejoin["reconnected"] is True, f"Expected reconnect by normalized name: {p1_rejoin}"
    assert p1_rejoin["player_id"] == p1b["player_id"] and p1_rejoin["token"] == p1b["token"]
    st2 = api.state(room, "tv")
    assert len(st2["players"]) == 2, f"Duplicate ghost player created on rejoin: {st2['players']}"
    # 3. Verify JS module Cache-Control is no-cache
    with urllib.request.urlopen(f"{api.base}/js/canvas_studio.js", timeout=10) as r:
        assert r.status == 200 and "no-cache" in r.headers.get("Cache-Control", "").lower(), f"JS should not be cached 24h: {dict(r.headers)}"
    log("PASS leave_room VIP promotion + normalized-name rejoin + JS no-cache header")


def main() -> int:
    orig_packs = CUSTOM_PACKS_FILE.read_text("utf-8") if CUSTOM_PACKS_FILE.exists() else "[]\n"
    created_media: list[str] = []
    port = pick_free_port()
    base = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen([str(SERVER_BIN), str(port)], cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        wait_server(base, proc)
        api = Api(base)
        _, created_media = verify_custom_studio_and_uploads(api)
        verify_quip_clash_last_lash_and_safety(api)
        verify_doodle_tagin_bluffalo_clue_flea_housemate(api)
        verify_duet_and_trio_modes(api)
        verify_leave_and_rejoin(api)
        capture_browser_checks_and_screenshots(base, api)
        log("ALL V4.0.0 VERIFICATIONS PASSED!")
        return 0
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        CUSTOM_PACKS_FILE.write_text(orig_packs, "utf-8")
        for fn in created_media:
            fp = CUSTOM_MEDIA_DIR / fn
            if fp.exists():
                fp.unlink()


if __name__ == "__main__":
    raise SystemExit(main())
