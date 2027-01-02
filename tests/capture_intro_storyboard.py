#!/usr/bin/env python3
"""Captures a 12-frame labeled storyboard sheet (4x3) and 4 full-res close-up
stills of the v8.9.0 6-shot articulated-skeleton TV Slop intro via deterministic
window.__setIntroTime(ms) scrubbing (?intro=1&intro_scrub=1).
"""

from __future__ import annotations

import json
import os
import pathlib
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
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

SHOTS = [
    (500, "S1 · 0.50s Wide Bored Slump"),
    (1650, "S2 · 1.65s Face CU — Sigh"),
    (2100, "S2 · 2.10s Face CU — Idea Smirk"),
    (2380, "S3 · 2.38s Remote CU — Anticipate"),
    (2640, "S3 · 2.64s Remote CU — CLICK! + IR"),
    (3280, "S4 · 3.28s CRT CU — Beam / Static"),
    (3880, "S4 · 3.88s CRT CU — TUNING 5 Bars"),
    (4180, "S4 · 4.18s CRT CU — QUIP CLASH"),
    (4620, "S4 · 4.62s CRT CU — DOODLE DUEL"),
    (5240, "S4 · 5.24s CRT CU — MARATÓN"),
    (5780, "S5 · 5.78s Reaction — TV SLOP Crest"),
    (7050, "S6 · 7.05s Parallax Zoom-Through"),
]

HERO_CAPTURES = {
    2100: "v89_cu_face.png",
    2640: "v89_cu_remote.png",
    4180: "v89_cu_tv_titles.png",
    5780: "v89_wide_reaction.png",
}


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def wait_server(base: str) -> None:
    for _ in range(60):
        try:
            urllib.request.urlopen(f"{base}/tv", timeout=2).read()
            return
        except Exception:
            time.sleep(0.15)
    raise RuntimeError("Server did not start")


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
    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix="tvslop_v89_sb_"))
    try:
        wait_server(base)
        errors: list[str] = []
        frame_paths: list[tuple[str, pathlib.Path]] = []
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
            pg.goto(f"{base}/tv?intro=1&intro_scrub=1", wait_until="domcontentloaded")
            pg.wait_for_selector("#tv-boot-overlay svg.tv-intro-svg", timeout=10000)
            pg.wait_for_function("() => typeof window.__setIntroTime === 'function'", timeout=6000)
            # Wait briefly for custom webfonts so SVG logos render in Luckiest Guy / Bangers
            pg.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")
            pg.wait_for_timeout(180)

            for idx, (ms, label) in enumerate(SHOTS):
                pg.evaluate(f"window.__setIntroTime({ms})")
                pg.wait_for_timeout(45)
                fp = tmp_dir / f"frame_{idx:02d}_{ms}.png"
                pg.screenshot(path=str(fp))
                frame_paths.append((label, fp))
                if ms in HERO_CAPTURES:
                    Image.open(fp).save(ART / HERO_CAPTURES[ms])

            # Check Spanish text frame (Remote CU click + Reaction crest)
            room_es = json.loads(
                urllib.request.urlopen(
                    urllib.request.Request(f"{base}/api/room/create", data=b"{}", headers={"Content-Type": "application/json"}, method="POST"),
                    timeout=6,
                ).read().decode("utf-8")
            )["room_code"]
            j = json.loads(
                urllib.request.urlopen(
                    urllib.request.Request(
                        f"{base}/api/room/join",
                        data=json.dumps({"room": room_es, "name": "Luna", "avatar": 0}).encode("utf-8"),
                        headers={"Content-Type": "application/json"},
                        method="POST",
                    ),
                    timeout=6,
                ).read().decode("utf-8")
            )
            urllib.request.urlopen(
                urllib.request.Request(
                    f"{base}/api/action",
                    data=json.dumps({"room": room_es, "player_id": j["player_id"], "token": j["token"], "kind": "set_lang", "payload": {"lang": "es"}}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    method="POST",
                ),
                timeout=6,
            ).read()
            pg.goto(f"{base}/tv?room={room_es}&intro=1&intro_scrub=1", wait_until="domcontentloaded")
            pg.wait_for_function("() => typeof window.__setIntroTime === 'function'", timeout=8000)
            pg.wait_for_timeout(500)
            pg.evaluate("window.__setIntroTime(2640)")
            pg.wait_for_timeout(60)
            pg.screenshot(path=str(ART / "v89_es_check.png"))

            ctx.close()
            browser.close()

        # Compose 4x3 labeled storyboard contact sheet
        cols, rows = 4, 3
        tw, th = 420, 236
        pad, label_h, hdr_h = 12, 26, 48
        W = pad + cols * (tw + pad)
        H = hdr_h + pad + rows * (th + label_h + pad)
        sheet = Image.new("RGB", (W, H), (14, 15, 24))
        draw = ImageDraw.Draw(sheet)
        try:
            font_hdr = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 22)
            font_lbl = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 14)
        except Exception:
            font_hdr = ImageFont.load_default()
            font_lbl = ImageFont.load_default()

        draw.text((pad, 12), "TV SLOP v8.9.0 — 6-Shot Articulated-Skeleton Intro Storyboard (12 Keyframes)", fill=(212, 255, 63), font=font_hdr)
        draw.line([(0, hdr_h - 4), (W, hdr_h - 4)], fill=(212, 255, 63), width=2)

        for idx, (label, fp) in enumerate(frame_paths):
            c = idx % cols
            r = idx // cols
            x = pad + c * (tw + pad)
            y = hdr_h + pad + r * (th + label_h + pad)
            im = Image.open(fp).convert("RGB").resize((tw, th), Image.Resampling.LANCZOS)
            sheet.paste(im, (x, y))
            draw.rectangle([x, y, x + tw, y + th], outline=(60, 64, 92), width=1)
            draw.text((x + 4, y + th + 5), label, fill=(248, 250, 252), font=font_lbl)

        out_sheet = ART / "v89_intro_storyboard.png"
        sheet.save(out_sheet)
        print(f"STORYBOARD_OK sheet={out_sheet.name} ({W}x{H}) errors={len(errors)}")
        if errors:
            print("\n".join(errors))
            return 1
        return 0
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            proc.kill()
        for f in tmp_dir.glob("*"):
            f.unlink(missing_ok=True)
        tmp_dir.rmdir()


if __name__ == "__main__":
    sys.exit(main())
