#!/usr/bin/env python3
"""Captures a 12-keyframe contact sheet + 6 hero close-up stills for the
TV Slop v9.1.0 Blender 4.0 + Three.js 3D Toon Intro (?intro=1&intro_scrub=1).
"""

from __future__ import annotations

import os
import pathlib
import socket
import subprocess
import sys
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
    (350, "S1 · 0.35s 3/4 Establishing"),
    (1150, "S1 · 1.15s Bored Slump"),
    (1680, "S2 · 1.68s Face CU — Sigh"),
    (2160, "S2 · 2.16s Face CU — Smirk"),
    (2420, "S3 · 2.42s Remote CU — Anticipate"),
    (2590, "S3 · 2.59s Remote CU — CLICK! + IR"),
    (3480, "S4 · 3.48s CRT CU — Static Snow"),
    (3880, "S4 · 3.88s CRT CU — TUNING 5 Bars"),
    (4180, "S4 · 4.18s CRT CU — QUIP CLASH"),
    (4620, "S4 · 4.62s CRT CU — DOODLE DUEL"),
    (5860, "S5 · 5.86s TV-POV Reaction Grin"),
    (6850, "S6 · 6.85s OTS Zoom -> TV SLOP"),
]

HERO_STILLS = [
    (500, "v91_wide_establish.png"),
    (2160, "v91_cu_face.png"),
    (2590, "v91_cu_remote.png"),
    (4180, "v91_cu_tv_titles.png"),
    (5860, "v91_wide_reaction.png"),
    (6720, "v91_ots_crest.png"),
]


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


def wait_for_intro_ready(page) -> None:
    page.wait_for_function("() => window.__introReady === true && typeof window.__setIntroTime === 'function'", timeout=20000)
    page.wait_for_timeout(200)


def scrub_to(page, ms: int) -> None:
    page.evaluate(f"() => new Promise(r => {{ window.__setIntroTime({ms}); requestAnimationFrame(() => requestAnimationFrame(r)); }})")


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
    errors: list[str] = []
    tmp_tiles: list[tuple[str, pathlib.Path]] = []
    tmp_dir = ART / "scratch" / "v91_tiles"
    tmp_dir.mkdir(parents=True, exist_ok=True)

    try:
        wait_server(base)
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
            )
            ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
            page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)

            page.goto(f"{base}/tv?intro=1&intro_scrub=1", wait_until="domcontentloaded")
            wait_for_intro_ready(page)

            # Capture 12 storyboard frames
            for idx, (ms, label) in enumerate(SHOTS):
                scrub_to(page, ms)
                out_p = tmp_dir / f"tile_{idx:02d}.png"
                page.screenshot(path=str(out_p))
                tmp_tiles.append((label, out_p))

            # Capture full-res hero close-up stills
            for ms, fname in HERO_STILLS:
                scrub_to(page, ms)
                page.screenshot(path=str(ART / fname))

            # Capture Spanish es-MX check on Shot 3 Remote CU
            ctx_es = browser.new_context(viewport={"width": 1280, "height": 720})
            page_es = ctx_es.new_page()
            page_es.on("pageerror", lambda e: errors.append(f"es pageerror: {e}"))
            page_es.on("console", lambda m: errors.append(f"es console.{m.type}: {m.text}") if m.type == "error" else None)
            page_es.add_init_script("try { localStorage.setItem('party_lang', 'es'); } catch {}")
            page_es.goto(f"{base}/tv?intro=1&intro_scrub=1&lang=es", wait_until="domcontentloaded")
            wait_for_intro_ready(page_es)
            scrub_to(page_es, 2590)
            page_es.screenshot(path=str(ART / "v91_es_check.png"))
            ctx_es.close()
            ctx.close()
            browser.close()

        # Compose 4x3 storyboard contact sheet (1740x882)
        tw, th = 420, 236
        pad, gap, head_h, lbl_h = 16, 12, 46, 26
        cols, rows = 4, 3
        W = pad * 2 + cols * tw + (cols - 1) * gap
        H = head_h + pad + rows * (th + lbl_h) + (rows - 1) * gap + pad
        sheet = Image.new("RGB", (W, H), (14, 15, 28))
        draw = ImageDraw.Draw(sheet)
        try:
            font_h = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 20)
            font_l = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 13)
        except Exception:
            font_h = ImageFont.load_default()
            font_l = ImageFont.load_default()
        draw.text((pad, 13), "TV SLOP v9.1.0 — Blender 4.0 + Three.js 3D Toon Intro Storyboard (12 Keyframes)", fill=(212, 255, 63), font=font_h)
        for i, (label, tp) in enumerate(tmp_tiles):
            r, c = divmod(i, cols)
            x = pad + c * (tw + gap)
            y = head_h + pad + r * (th + lbl_h + gap)
            im = Image.open(tp).convert("RGB").resize((tw, th), Image.Resampling.LANCZOS)
            sheet.paste(im, (x, y))
            draw.rectangle([x, y, x + tw, y + th], outline=(58, 62, 92), width=1)
            draw.text((x + 4, y + th + 5), label, fill=(241, 245, 249), font=font_l)
        out_sheet = ART / "v91_intro_storyboard.png"
        sheet.save(out_sheet)
        print(f"STORYBOARD_OK sheet={out_sheet} errors={len(errors)}")
        for e in errors:
            print("ERR:", e)
        return 1 if errors else 0
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


if __name__ == "__main__":
    sys.exit(main())
