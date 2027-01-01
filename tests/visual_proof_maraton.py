#!/usr/bin/env python3
"""Visual proof and structural SVG audit for Game 12 — Maraton.

Validates all 27 SVGs in `web/maraton_art/` and captures 2 crisp labeled
contact sheets using Playwright served over a local Python HTTP server:
  - maraton_art_sheet_1.png (lobby_card, stage_bg, ignorancia, 6 medallions)
  - maraton_art_sheet_2.png (all 18 topic cards in a neat 6x3 grid)
"""

from __future__ import annotations

import functools
import html
import http.server
import re
import socketserver
import sys
import threading
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ART_DIR = ROOT / "web" / "maraton_art"
OUT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/eda21bc1-cab1-4a15-b5b2-8785d451a5f6"
)

EXPECTED_SVGS: dict[str, str] = {
    "lobby_card.svg": "0 0 480 270",
    "stage_bg.svg": "0 0 1280 720",
    "ignorancia.svg": "0 0 240 240",
    "cat_history.svg": "0 0 160 160",
    "cat_geography.svg": "0 0 160 160",
    "cat_science.svg": "0 0 160 160",
    "cat_arts_sports.svg": "0 0 160 160",
    "cat_general_nature.svg": "0 0 160 160",
    "cat_mexico_latam.svg": "0 0 160 160",
    "art_ancient.svg": "0 0 400 240",
    "art_modern_hist.svg": "0 0 400 240",
    "art_war_peace.svg": "0 0 400 240",
    "art_maps_earth.svg": "0 0 400 240",
    "art_oceans_peaks.svg": "0 0 400 240",
    "art_capitals.svg": "0 0 400 240",
    "art_space.svg": "0 0 400 240",
    "art_lab_bio.svg": "0 0 400 240",
    "art_tech.svg": "0 0 400 240",
    "art_cinema_music.svg": "0 0 400 240",
    "art_sports.svg": "0 0 400 240",
    "art_painting_lit.svg": "0 0 400 240",
    "art_wildlife.svg": "0 0 400 240",
    "art_food_culture.svg": "0 0 400 240",
    "art_inventions.svg": "0 0 400 240",
    "art_aztec_maya.svg": "0 0 400 240",
    "art_mx_icons.svg": "0 0 400 240",
    "art_latam_wonders.svg": "0 0 400 240",
}

TOPIC_ROWS: list[tuple[str, list[str]]] = [
    ("HISTORY", ["art_ancient.svg", "art_modern_hist.svg", "art_war_peace.svg"]),
    ("GEOGRAPHY", ["art_maps_earth.svg", "art_oceans_peaks.svg", "art_capitals.svg"]),
    ("SCIENCE", ["art_space.svg", "art_lab_bio.svg", "art_tech.svg"]),
    ("ARTS & SPORTS", ["art_cinema_music.svg", "art_sports.svg", "art_painting_lit.svg"]),
    ("GENERAL & NATURE", ["art_wildlife.svg", "art_food_culture.svg", "art_inventions.svg"]),
    ("MEXICO & LATAM", ["art_aztec_maya.svg", "art_mx_icons.svg", "art_latam_wonders.svg"]),
]

MEDALLIONS = [
    ("History", "cat_history.svg"),
    ("Geography", "cat_geography.svg"),
    ("Science", "cat_science.svg"),
    ("Arts & Sports", "cat_arts_sports.svg"),
    ("General & Nature", "cat_general_nature.svg"),
    ("Mexico & LatAm", "cat_mexico_latam.svg"),
]

PRIMITIVE_TAGS = {"path", "circle", "ellipse", "rect", "polygon", "polyline", "line"}
GRADIENT_TAGS = {"linearGradient", "radialGradient"}
URL_REF_RE = re.compile(r"url\(\s*#([^)'\"\s]+)\s*\)")
EXT_URL_RE = re.compile(r"https?://[^\s'\"<>]+", re.IGNORECASE)
ALLOWED_XMLNS = {
    "http://www.w3.org/2000/svg",
    "http://www.w3.org/1999/xlink",
    "http://www.w3.org/XML/1998/namespace",
}


def local_tag(tag: str) -> str:
    return tag.split("}", 1)[1] if "}" in tag else tag


def audit_svgs() -> dict[str, dict[str, object]]:
    errors: list[str] = []
    stats: dict[str, dict[str, object]] = {}
    global_ids: dict[str, str] = {}

    actual = {p.name for p in ART_DIR.glob("*.svg")}
    expected = set(EXPECTED_SVGS.keys())
    if actual != expected:
        missing = sorted(expected - actual)
        extra = sorted(actual - expected)
        if missing:
            errors.append(f"Missing SVGs: {missing}")
        if extra:
            errors.append(f"Unexpected SVGs: {extra}")

    for name, exp_vb in EXPECTED_SVGS.items():
        path = ART_DIR / name
        if not path.exists():
            continue
        raw = path.read_text(encoding="utf-8")

        # External HTTP check (allow only exact standard SVG xmlns strings)
        for m in EXT_URL_RE.finditer(raw):
            url = m.group(0).rstrip("'\"/>")
            if url not in ALLOWED_XMLNS:
                errors.append(f"{name}: disallowed external URL {url!r}")

        try:
            root = ET.fromstring(raw)
        except ET.ParseError as exc:
            errors.append(f"{name}: invalid XML: {exc}")
            continue

        if local_tag(root.tag) != "svg":
            errors.append(f"{name}: root tag is {root.tag}, expected svg")

        vb = root.attrib.get("viewBox", "")
        if vb != exp_vb:
            errors.append(f"{name}: viewBox={vb!r}, expected {exp_vb!r}")

        prims = 0
        grads = 0
        defined_ids: set[str] = set()
        for el in root.iter():
            tag = local_tag(el.tag)
            if tag in {"script", "foreignObject", "text", "image"}:
                errors.append(f"{name}: forbidden tag <{tag}>")
            if tag in PRIMITIVE_TAGS:
                prims += 1
            if tag in GRADIENT_TAGS:
                grads += 1
            eid = el.attrib.get("id")
            if eid:
                if eid in defined_ids:
                    errors.append(f"{name}: duplicate internal id #{eid}")
                defined_ids.add(eid)
                if eid in global_ids:
                    errors.append(f"{name}: id #{eid} collides with {global_ids[eid]}")
                global_ids[eid] = name

        if prims < 35:
            errors.append(f"{name}: only {prims} geometric primitives (minimum 35)")

        for m in URL_REF_RE.finditer(raw):
            ref = m.group(1)
            if ref not in defined_ids:
                errors.append(f"{name}: unresolved url(#{ref})")

        stats[name] = {
            "prims": prims,
            "grads": grads,
            "bytes": len(raw.encode("utf-8")),
            "viewBox": vb,
        }

    if errors:
        print("SVG AUDIT FAILED:")
        for e in errors:
            print("  -", e)
        sys.exit(1)

    print(f"SVG AUDIT PASSED: {len(stats)}/27 files valid, zero errors.")
    return stats


def make_sheet_1_html(stats: dict[str, dict[str, object]]) -> str:
    def meta(name: str) -> str:
        s = stats[name]
        return f"{s['prims']} prims · {s['grads']} grad · {int(s['bytes']) // 1024}KB"

    med_cards = []
    for label, fn in MEDALLIONS:
        med_cards.append(f"""
        <div class="med-card">
          <div class="med-img-wrap">
            <img src="/{fn}" alt="{html.escape(label)}"/>
          </div>
          <div class="card-meta">
            <span class="name">{html.escape(fn)}</span>
            <span class="sub">{meta(fn)}</span>
          </div>
        </div>""")

    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/>
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    width: 1440px;
    background: #0d1216;
    color: #f6eedb;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    padding: 28px 32px 34px;
  }}
  header {{
    display: flex; justify-content: space-between; align-items: baseline;
    border-bottom: 1px solid #2b383e; padding-bottom: 12px; margin-bottom: 22px;
  }}
  header h1 {{ font-size: 20px; letter-spacing: 0.06em; color: #ffb703; }}
  header span {{ font-size: 12px; color: #9db0b8; }}
  .hero-row {{
    display: grid; grid-template-columns: 504px 1fr 276px; gap: 18px; margin-bottom: 24px;
  }}
  .panel {{
    background: #141c21; border: 1px solid #2a373d; border-radius: 12px; padding: 14px;
    display: flex; flex-direction: column; justify-content: space-between;
  }}
  .panel img {{ display: block; width: 100%; height: auto; border-radius: 8px; }}
  .ig-wrap {{
    display: flex; align-items: center; justify-content: center; flex: 1;
    background: radial-gradient(circle at 50% 48%, #2a1842, #120d1c 75%);
    border-radius: 8px; padding: 10px;
  }}
  .ig-wrap img {{ width: 228px; height: 228px; }}
  .card-meta {{
    display: flex; justify-content: space-between; align-items: baseline;
    margin-top: 10px; font-size: 11px; gap: 8px;
  }}
  .card-meta .name {{ color: #faf2df; font-weight: 700; }}
  .card-meta .sub {{ color: #8da4ad; white-space: nowrap; }}
  .section-label {{
    font-size: 12px; letter-spacing: 0.12em; color: #48cae4; margin-bottom: 12px; font-weight: 700;
  }}
  .med-grid {{
    display: grid; grid-template-columns: repeat(6, 1fr); gap: 16px;
  }}
  .med-card {{
    background: #141c21; border: 1px solid #2a373d; border-radius: 12px; padding: 12px;
  }}
  .med-img-wrap {{
    display: flex; align-items: center; justify-content: center;
    background: radial-gradient(circle, #1e2d33, #0e161a 78%);
    border-radius: 8px; padding: 12px;
  }}
  .med-img-wrap img {{ width: 156px; height: 156px; display: block; }}
  .med-card .card-meta {{ flex-direction: column; align-items: center; gap: 3px; text-align: center; }}
</style></head>
<body>
  <header>
    <h1>MARAT&Oacute;N &mdash; KEY ART, MASCOT &amp; CATEGORY MEDALLIONS (SHEET 1 / 2)</h1>
    <span>Game 12 &middot; 9 Assets &middot; Local HTTP Playwright Render</span>
  </header>
  <div class="hero-row">
    <div class="panel">
      <img src="/lobby_card.svg" alt="lobby_card.svg"/>
      <div class="card-meta"><span class="name">lobby_card.svg (480&times;270)</span><span class="sub">{meta('lobby_card.svg')}</span></div>
    </div>
    <div class="panel">
      <img src="/stage_bg.svg" alt="stage_bg.svg"/>
      <div class="card-meta"><span class="name">stage_bg.svg (1280&times;720)</span><span class="sub">{meta('stage_bg.svg')}</span></div>
    </div>
    <div class="panel">
      <div class="ig-wrap"><img src="/ignorancia.svg" alt="ignorancia.svg"/></div>
      <div class="card-meta"><span class="name">ignorancia.svg (240&times;240)</span><span class="sub">{meta('ignorancia.svg')}</span></div>
    </div>
  </div>
  <div class="section-label">CATEGORY MEDALLIONS (160&times;160 &middot; NO TEXT INSIDE)</div>
  <div class="med-grid">
    {''.join(med_cards)}
  </div>
</body></html>"""


def make_sheet_2_html(stats: dict[str, dict[str, object]]) -> str:
    def meta(name: str) -> str:
        s = stats[name]
        return f"{s['prims']}p · {s['grads']}g · {int(s['bytes']) // 1024}KB"

    rows_html = []
    for cat_label, files in TOPIC_ROWS:
        cards = []
        for fn in files:
            cards.append(f"""
          <div class="topic-card">
            <img src="/{fn}" alt="{html.escape(fn)}"/>
            <div class="card-meta"><span class="name">{html.escape(fn)}</span><span class="sub">{meta(fn)}</span></div>
          </div>""")
        rows_html.append(f"""
        <div class="cat-row">
          <div class="cat-tag">{html.escape(cat_label)}</div>
          <div class="row-cards">{''.join(cards)}</div>
        </div>""")

    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/>
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    width: 1440px;
    background: #0d1216;
    color: #f6eedb;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    padding: 24px 30px 28px;
  }}
  header {{
    display: flex; justify-content: space-between; align-items: baseline;
    border-bottom: 1px solid #2b383e; padding-bottom: 10px; margin-bottom: 18px;
  }}
  header h1 {{ font-size: 20px; letter-spacing: 0.06em; color: #ffb703; }}
  header span {{ font-size: 12px; color: #9db0b8; }}
  .cat-row {{
    display: grid; grid-template-columns: 126px 1fr; gap: 14px; align-items: center;
    margin-bottom: 14px;
  }}
  .cat-tag {{
    font-size: 11px; font-weight: 700; letter-spacing: 0.1em; color: #48cae4;
    border-right: 2px solid #27404a; padding-right: 10px; text-align: right;
  }}
  .row-cards {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }}
  .topic-card {{
    background: #141c21; border: 1px solid #2a373d; border-radius: 10px; padding: 9px;
  }}
  .topic-card img {{ display: block; width: 100%; height: auto; border-radius: 6px; }}
  .card-meta {{
    display: flex; justify-content: space-between; align-items: baseline;
    margin-top: 7px; font-size: 11px;
  }}
  .card-meta .name {{ color: #faf2df; font-weight: 700; }}
  .card-meta .sub {{ color: #8da4ad; }}
</style></head>
<body>
  <header>
    <h1>MARAT&Oacute;N &mdash; 18 TOPIC QUESTION CARDS (SHEET 2 / 2 &middot; 6&times;3 GRID)</h1>
    <span>Game 12 &middot; 400&times;240 SVGs &middot; Local HTTP Playwright Render</span>
  </header>
  {''.join(rows_html)}
</body></html>"""


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt: str, *args: object) -> None:
        pass


def start_server(html_pages: dict[str, str]) -> tuple[socketserver.TCPServer, int]:
    class Handler(QuietHandler):
        def do_GET(self) -> None:
            path = self.path.split("?", 1)[0]
            if path in html_pages:
                data = html_pages[path].encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return
            super().do_GET()

    handler = functools.partial(Handler, directory=str(ART_DIR))
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def main() -> None:
    stats = audit_svgs()
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    pages = {
        "/sheet1.html": make_sheet_1_html(stats),
        "/sheet2.html": make_sheet_2_html(stats),
    }
    httpd, port = start_server(pages)
    console_errors: list[str] = []
    failed_reqs: list[str] = []

    try:
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            browser = p.chromium.launch()
            context = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
            page = context.new_page()
            page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
            page.on("requestfailed", lambda req: failed_reqs.append(f"{req.url}: {req.failure}"))
            page.on("response", lambda res: failed_reqs.append(f"{res.url}: HTTP {res.status}") if res.status >= 400 else None)

            for route, out_name in [
                ("/sheet1.html", "maraton_art_sheet_1.png"),
                ("/sheet2.html", "maraton_art_sheet_2.png"),
            ]:
                page.goto(f"http://127.0.0.1:{port}{route}", wait_until="networkidle")
                # Ensure all <img> loaded with non-zero naturalWidth
                broken = page.evaluate("""() => Array.from(document.querySelectorAll('img'))
                    .filter(img => !img.complete || img.naturalWidth === 0)
                    .map(img => img.getAttribute('src'))""")
                if broken:
                    raise RuntimeError(f"Broken SVG images on {route}: {broken}")
                out_path = OUT_DIR / out_name
                page.screenshot(path=str(out_path), full_page=True)
                print(f"captured {out_path}")

            browser.close()
    finally:
        httpd.shutdown()
        httpd.server_close()

    if console_errors or failed_reqs:
        print("PLAYWRIGHT ERRORS:")
        for e in console_errors:
            print("  console:", e)
        for r in failed_reqs:
            print("  req:", r)
        sys.exit(1)

    print("\nPRIMITIVE COUNTS:")
    for name in EXPECTED_SVGS:
        s = stats[name]
        print(f"  {name:24s} viewBox={s['viewBox']:12s} prims={int(s['prims']):3d} grads={int(s['grads']):2d} bytes={int(s['bytes']):6d}")
    print("\nALL CHECKS PASSED: 0 console errors, 0 failed loads.")


if __name__ == "__main__":
    main()
