#!/usr/bin/env python3
"""Visual proof, structural SVG audit, HTTP security check, and live Playwright
walkthrough for Game 11 — Dream Deck (`dream_deck`).

Saves PNG screenshots to the artifact output directory and reports any
structural, HTTP, privacy, console, layout, or visual defects found.
"""

from __future__ import annotations

import http.client
import json
import math
import re
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
SERVER_BIN = ROOT_DIR / "party-server"
DREAM_CARDS_DIR = ROOT_DIR / "web" / "dream_cards"
SYNC_SCRIPT = ROOT_DIR / "mobile-tauri" / "scripts" / "sync-web.sh"
DIST_CARDS_DIR = ROOT_DIR / "mobile-tauri" / "dist" / "dream_cards"
ARTIFACT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/eda21bc1-cab1-4a15-b5b2-8785d451a5f6"
)

EXPECTED_CARDS = [f"card_{i:02d}.svg" for i in range(1, 49)]
EXPECTED_EXTRA = ["lobby_card.svg", "stage_bg.svg"]
ALL_SVGS = EXPECTED_CARDS + EXPECTED_EXTRA

PRIMITIVE_TAGS = {"path", "circle", "ellipse", "rect", "polygon", "polyline", "line"}
GRADIENT_TAGS = {"linearGradient", "radialGradient"}
URL_REF_RE = re.compile(r"url\(\s*#([^)'\"\s]+)\s*\)")
EXT_URL_RE = re.compile(r"https?://[^\s'\"<>]+", re.IGNORECASE)
ALLOWED_XMLNS = {
    "http://www.w3.org/2000/svg",
    "http://www.w3.org/1999/xlink",
    "http://www.w3.org/XML/1998/namespace",
}
ROOM_CODE_RE = re.compile(r"^[A-HJ-NP-Z2-9]{4}$")


def local_tag(tag: str) -> str:
    if "}" in tag:
        return tag.split("}", 1)[1]
    return tag


def expected_prefix_for(filename: str) -> str:
    if filename == "lobby_card.svg":
        return "lc_"
    if filename == "stage_bg.svg":
        return "sb_"
    num = filename.replace("card_", "").replace(".svg", "")
    return f"c{num}_"


def expected_viewbox_for(filename: str) -> str:
    if filename == "lobby_card.svg":
        return "0 0 640 360"
    if filename == "stage_bg.svg":
        return "0 0 1280 720"
    return "0 0 360 500"


def log(msg: str) -> None:
    print(f"[vp] {msg}", flush=True)


def pick_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        return int(sock.getsockname()[1])


def wait_for_server(base_url: str, proc: subprocess.Popen[bytes], timeout_s: float = 15.0) -> None:
    deadline = time.monotonic() + timeout_s
    last_err = ""
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            out = ""
            if proc.stdout is not None:
                out = proc.stdout.read().decode("utf-8", errors="replace")[-1000:]
            raise RuntimeError(f"party-server exited early ({proc.returncode}): {out}")
        try:
            with urllib.request.urlopen(f"{base_url}/", timeout=2.0) as resp:
                if resp.status == 200:
                    return
                last_err = f"HTTP {resp.status}"
        except Exception as exc:  # noqa: BLE001
            last_err = str(exc)
        time.sleep(0.15)
    raise RuntimeError(f"Timed out waiting for server at {base_url}: {last_err}")


def start_server(port: int) -> tuple[subprocess.Popen[bytes], str]:
    base_url = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen(
        [str(SERVER_BIN), str(port)],
        cwd=str(ROOT_DIR),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    )
    try:
        wait_for_server(base_url, proc)
    except Exception:
        stop_server(proc)
        raise
    return proc, base_url


def stop_server(proc: subprocess.Popen[bytes] | None) -> None:
    if proc is None:
        return
    if proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(timeout=5.0)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=5.0)
    if proc.stdout is not None:
        proc.stdout.close()


def fetch_http_raw(base_url: str, path: str, timeout: float = 10.0) -> tuple[int, http.client.HTTPMessage, bytes]:
    parsed = urllib.parse.urlsplit(base_url)
    conn = http.client.HTTPConnection(parsed.hostname or "127.0.0.1", parsed.port or 80, timeout=timeout)
    try:
        conn.request("GET", path, headers={"Connection": "close"})
        resp = conn.getresponse()
        body = resp.read()
        return int(resp.status), resp.headers, body
    finally:
        conn.close()


def api_req(base_url: str, method: str, path: str, payload: dict[str, Any] | None = None) -> tuple[int, Any, str]:
    data = None
    headers: dict[str, str] = {}
    if payload is not None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(f"{base_url}{path}", data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=10.0) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            status = int(resp.status)
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8", errors="replace")
        status = int(err.code)
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        parsed = None
    return status, parsed, raw


def audit_svgs() -> tuple[list[dict[str, Any]], list[str]]:
    log("Auditing all 50 SVGs in web/dream_cards/...")
    records: list[dict[str, Any]] = []
    issues: list[str] = []
    global_ids: dict[str, str] = {}

    actual_files = sorted(p.name for p in DREAM_CARDS_DIR.glob("*.svg"))
    missing = set(ALL_SVGS) - set(actual_files)
    extra = set(actual_files) - set(ALL_SVGS)
    if missing:
        issues.append(f"Missing SVGs: {sorted(missing)}")
    if extra:
        issues.append(f"Unexpected extra SVGs: {sorted(extra)}")

    for fname in ALL_SVGS:
        path = DREAM_CARDS_DIR / fname
        if not path.is_file():
            issues.append(f"{fname}: file missing")
            continue
        raw_bytes = path.read_bytes()
        raw_text = raw_bytes.decode("utf-8", errors="replace")
        byte_size = len(raw_bytes)
        file_issues: list[str] = []

        # External URL scan (excluding exact standard XML namespaces)
        for m in EXT_URL_RE.finditer(raw_text):
            url = m.group(0)
            if url not in ALLOWED_XMLNS:
                file_issues.append(f"external URL {url!r}")

        try:
            root = ET.fromstring(raw_bytes)
        except ET.ParseError as exc:
            issues.append(f"{fname}: XML parse error: {exc}")
            records.append(
                {
                    "file": fname,
                    "bytes": byte_size,
                    "primitives": 0,
                    "defs": 0,
                    "gradients": 0,
                    "issues": [f"XML parse error: {exc}"],
                }
            )
            continue

        if local_tag(root.tag) != "svg":
            file_issues.append(f"root tag is {root.tag!r}, expected svg")

        exp_vb = expected_viewbox_for(fname)
        got_vb = (root.attrib.get("viewBox") or "").strip()
        if got_vb != exp_vb:
            file_issues.append(f"viewBox={got_vb!r} (expected {exp_vb!r})")

        exp_prefix = expected_prefix_for(fname)
        ids_seen: set[str] = set()
        dup_ids: list[str] = []
        bad_prefix_ids: list[str] = []
        url_refs: list[str] = []
        href_refs: list[str] = []
        scripts = 0
        texts = 0
        defs_count = 0
        gradients = 0
        primitives = 0

        for elem in root.iter():
            tag = local_tag(elem.tag)
            if tag == "script":
                scripts += 1
            elif tag == "text":
                texts += 1
            elif tag == "defs":
                defs_count += 1
            elif tag in GRADIENT_TAGS:
                gradients += 1
            if tag in PRIMITIVE_TAGS:
                primitives += 1

            eid = elem.attrib.get("id")
            if eid is not None:
                if eid in ids_seen:
                    dup_ids.append(eid)
                ids_seen.add(eid)
                if not eid.startswith(exp_prefix):
                    bad_prefix_ids.append(eid)
                if eid in global_ids and global_ids[eid] != fname:
                    file_issues.append(f"global ID collision {eid!r} with {global_ids[eid]}")
                else:
                    global_ids[eid] = fname

            for k, v in elem.attrib.items():
                if "url(" in v:
                    for ref in URL_REF_RE.findall(v):
                        url_refs.append(ref)
                kl = local_tag(k)
                if kl == "href" and v.startswith("#"):
                    href_refs.append(v[1:])

        if scripts:
            file_issues.append(f"contains {scripts} <script> tag(s)")
        if texts:
            file_issues.append(f"contains {texts} <text> tag(s)")
        if dup_ids:
            file_issues.append(f"duplicate IDs: {dup_ids}")
        if bad_prefix_ids:
            file_issues.append(f"IDs missing prefix {exp_prefix!r}: {bad_prefix_ids[:5]}" + (f" (+{len(bad_prefix_ids)-5})" if len(bad_prefix_ids) > 5 else ""))
        broken_refs = sorted(set(r for r in url_refs + href_refs if r not in ids_seen))
        if broken_refs:
            file_issues.append(f"broken #ref(s): {broken_refs}")
        if primitives < 60:
            file_issues.append(f"primitives={primitives} < 60")

        if file_issues:
            for fi in file_issues:
                issues.append(f"{fname}: {fi}")

        records.append(
            {
                "file": fname,
                "bytes": byte_size,
                "primitives": primitives,
                "defs": defs_count,
                "gradients": gradients,
                "ids": len(ids_seen),
                "viewBox": got_vb,
                "issues": file_issues,
            }
        )

    return records, issues


def verify_http_svgs(base_url: str) -> list[str]:
    log("Verifying all 50 SVGs over HTTP and security rejections...")
    issues: list[str] = []
    ok_count = 0
    for fname in ALL_SVGS:
        disk_bytes = (DREAM_CARDS_DIR / fname).read_bytes()
        status, headers, body = fetch_http_raw(base_url, f"/dream_cards/{fname}")
        ct = str(headers.get("Content-Type", ""))
        if status != 200:
            issues.append(f"HTTP /dream_cards/{fname}: status {status} (expected 200)")
        elif "image/svg+xml" not in ct.lower():
            issues.append(f"HTTP /dream_cards/{fname}: Content-Type {ct!r} (expected image/svg+xml)")
        elif body != disk_bytes:
            issues.append(f"HTTP /dream_cards/{fname}: body mismatch (http={len(body)}B vs disk={len(disk_bytes)}B)")
        else:
            ok_count += 1
    log(f"HTTP SVG byte-exact matches: {ok_count}/{len(ALL_SVGS)}")

    bad_paths = [
        "/dream_cards/../src/main.bend",
        "/dream_cards/..",
        "/dream_cards/card_01.jpg",
        "/dream_cards/.hidden.svg",
    ]
    for bp in bad_paths:
        status, _, _ = fetch_http_raw(base_url, bp)
        if status != 404:
            issues.append(f"Security rejection {bp!r}: returned HTTP {status} (expected 404)")
        else:
            log(f"Security OK: {bp} -> HTTP 404")
    return issues


def check_sync_web() -> tuple[int, list[str]]:
    log("Running mobile-tauri/scripts/sync-web.sh...")
    issues: list[str] = []
    res = subprocess.run(
        ["bash", str(SYNC_SCRIPT)],
        cwd=str(ROOT_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    if res.returncode != 0:
        issues.append(f"sync-web.sh failed ({res.returncode}): {res.stderr.strip()}")
        return 0, issues
    svgs = sorted(p.name for p in DIST_CARDS_DIR.glob("*.svg")) if DIST_CARDS_DIR.is_dir() else []
    if len(svgs) != 50:
        issues.append(f"mobile-tauri/dist/dream_cards/ has {len(svgs)} SVGs (expected 50)")
    else:
        log(f"sync-web.sh OK: {len(svgs)} SVGs in mobile-tauri/dist/dream_cards/")
    return len(svgs), issues


def build_contact_sheet_html(base_url: str, items: list[dict[str, Any]], title: str) -> str:
    cards_html = []
    for rec in items:
        fname = rec["file"]
        label = fname.replace(".svg", "")
        meta = f"{rec['primitives']} prims · {rec['gradients']} grad · {rec['bytes']//1024}KB"
        cards_html.append(
            f"""
            <figure class="slot">
              <div class="frame">
                <img class="card-img" data-file="{fname}" src="{base_url}/dream_cards/{fname}" alt="{fname}" decoding="sync" />
              </div>
              <figcaption>
                <span class="name">{label}</span>
                <span class="meta">{meta}</span>
              </figcaption>
            </figure>
            """
        )
    return f"""<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{
    background: #100e17;
    color: #f6f1e7;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    width: 1440px;
    padding: 24px 28px 28px;
  }}
  header {{
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    border-bottom: 1px solid #2b253d;
    padding-bottom: 12px;
    margin-bottom: 20px;
  }}
  header h1 {{
    font-size: 20px;
    letter-spacing: 0.04em;
    color: #f7b731;
  }}
  header span {{
    font-size: 13px;
    color: #9e95b8;
  }}
  .grid {{
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 20px;
  }}
  .slot {{
    display: flex;
    flex-direction: column;
    gap: 8px;
    background: #181424;
    border: 1px solid #2e2742;
    border-radius: 12px;
    padding: 12px;
  }}
  .frame {{
    width: 100%;
    aspect-ratio: 360 / 500;
    background: #0d0b14;
    border-radius: 8px;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
  }}
  .card-img {{
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }}
  figcaption {{
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 12px;
    line-height: 1.2;
  }}
  .name {{
    color: #f6f1e7;
    font-weight: 700;
  }}
  .meta {{
    color: #a99fc4;
    font-size: 11px;
  }}
</style>
</head>
<body>
  <header>
    <h1>{title}</h1>
    <span>Dream Deck (Game 11) · 360×500 SVG Contact Sheet</span>
  </header>
  <main class="grid">
    {''.join(cards_html)}
  </main>
</body>
</html>"""


def build_lobby_stage_html(base_url: str, rec_by_name: dict[str, dict[str, Any]]) -> str:
    lc = rec_by_name["lobby_card.svg"]
    sb = rec_by_name["stage_bg.svg"]
    return f"""<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{
    background: #100e17;
    color: #f6f1e7;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    width: 1400px;
    padding: 28px;
  }}
  header {{
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    border-bottom: 1px solid #2b253d;
    padding-bottom: 12px;
    margin-bottom: 24px;
  }}
  header h1 {{ font-size: 20px; color: #f7b731; }}
  header span {{ font-size: 13px; color: #9e95b8; }}
  .panel {{
    background: #181424;
    border: 1px solid #2e2742;
    border-radius: 14px;
    padding: 16px;
    margin-bottom: 24px;
  }}
  .panel h2 {{
    font-size: 14px;
    color: #f6f1e7;
    margin-bottom: 10px;
    display: flex;
    justify-content: space-between;
  }}
  .panel h2 span {{ color: #a99fc4; font-weight: 400; font-size: 12px; }}
  .art-lobby {{
    width: 640px;
    height: 360px;
    display: block;
    border-radius: 8px;
    border: 1px solid #352d4d;
  }}
  .art-stage {{
    width: 1280px;
    height: 720px;
    display: block;
    border-radius: 8px;
    border: 1px solid #352d4d;
  }}
</style>
</head>
<body>
  <header>
    <h1>DREAM DECK — LOBBY CARD &amp; STAGE BACKGROUND</h1>
    <span>Game 11 Key Art · Exact 1:1 Native Resolution</span>
  </header>
  <section class="panel">
    <h2>lobby_card.svg (640×360) <span>{lc['primitives']} prims · {lc['gradients']} grad · {lc['bytes']//1024}KB</span></h2>
    <img class="card-img art-lobby" data-file="lobby_card.svg" src="{base_url}/dream_cards/lobby_card.svg" alt="lobby_card.svg" decoding="sync" />
  </section>
  <section class="panel" style="margin-bottom:0;">
    <h2>stage_bg.svg (1280×720) <span>{sb['primitives']} prims · {sb['gradients']} grad · {sb['bytes']//1024}KB</span></h2>
    <img class="card-img art-stage" data-file="stage_bg.svg" src="{base_url}/dream_cards/stage_bg.svg" alt="stage_bg.svg" decoding="sync" />
  </section>
</body>
</html>"""


def verify_rendered_imgs(page: Any, label: str) -> list[str]:
    issues: list[str] = []
    page.wait_for_function(
        """() => {
            const imgs = Array.from(document.querySelectorAll('img.card-img'));
            return imgs.length > 0 && imgs.every(i => i.complete && i.naturalWidth > 0);
        }""",
        timeout=15000,
    )
    results = page.evaluate(
        """() => {
            const imgs = Array.from(document.querySelectorAll('img.card-img'));
            return imgs.map((img) => {
                const ok = img.complete && img.naturalWidth > 0;
                let stddev = -1;
                let unique = 0;
                try {
                    const c = document.createElement('canvas');
                    c.width = 64;
                    c.height = 64;
                    const ctx = c.getContext('2d');
                    ctx.drawImage(img, 0, 0, 64, 64);
                    const data = ctx.getImageData(0, 0, 64, 64).data;
                    let sum = 0;
                    let sumSq = 0;
                    const buckets = new Set();
                    const n = data.length / 4;
                    for (let i = 0; i < data.length; i += 4) {
                        const l = 0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2];
                        sum += l;
                        sumSq += l * l;
                        buckets.add((data[i] >> 4) * 256 + (data[i+1] >> 4) * 16 + (data[i+2] >> 4));
                    }
                    const mean = sum / n;
                    const variance = Math.max(0, sumSq / n - mean * mean);
                    stddev = Math.sqrt(variance);
                    unique = buckets.size;
                } catch (err) {
                    stddev = -2;
                }
                return {
                    file: img.dataset.file || img.getAttribute('src'),
                    ok,
                    natW: img.naturalWidth,
                    natH: img.naturalHeight,
                    stddev,
                    unique
                };
            });
        }"""
    )
    for r in results:
        if not r["ok"]:
            issues.append(f"[{label}] {r['file']}: failed to load (natW={r['natW']})")
        elif r["stddev"] < 5.0 or r["unique"] < 4:
            issues.append(f"[{label}] {r['file']}: appears blank/flat (stddev={r['stddev']:.2f}, unique={r['unique']})")
    return issues


def check_viewport_metrics(page: Any, label: str, check_scroll_height: int | None = None) -> dict[str, Any]:
    m = page.evaluate(
        """() => ({
            innerW: window.innerWidth,
            innerH: window.innerHeight,
            scrollW: document.documentElement.scrollWidth,
            scrollH: document.documentElement.scrollHeight,
            bodyScrollH: document.body.scrollHeight
        })"""
    )
    m["label"] = label
    m["h_overflow"] = m["scrollW"] > m["innerW"] + 1
    m["v_overflow"] = (check_scroll_height is not None) and (m["scrollH"] > check_scroll_height + 1)
    return m


def run_playwright_proof(base_url: str, records: list[dict[str, Any]]) -> dict[str, Any]:
    from playwright.sync_api import sync_playwright

    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    rec_by_name = {r["file"]: r for r in records}
    chrome_path = Path("/usr/bin/google-chrome")
    launch_kwargs: dict[str, Any] = {"headless": True}
    if chrome_path.exists():
        launch_kwargs["executable_path"] = str(chrome_path)

    console_errors: list[str] = []
    page_errors: list[str] = []
    issues: list[str] = []
    screenshots: list[str] = []
    metrics: list[dict[str, Any]] = []
    fold_diag: dict[str, Any] = {}

    def attach(page: Any, label: str) -> None:
        page.on("console", lambda m: console_errors.append(f"[{label}] {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(f"[{label}] {e}"))

    with sync_playwright() as pw:
        browser = pw.chromium.launch(**launch_kwargs)
        try:
            # --- 1. Contact sheets ---
            sheet_ctx = browser.new_context(viewport={"width": 1440, "height": 1580}, device_scale_factor=1)
            sheet_page = sheet_ctx.new_page()
            attach(sheet_page, "sheets")

            batches = [
                (1, 0, 12, "vp_sheet_1_01_12.png", "DREAM DECK — CARDS 01–12"),
                (2, 12, 24, "vp_sheet_2_13_24.png", "DREAM DECK — CARDS 13–24"),
                (3, 24, 36, "vp_sheet_3_25_36.png", "DREAM DECK — CARDS 25–36"),
                (4, 36, 48, "vp_sheet_4_37_48.png", "DREAM DECK — CARDS 37–48"),
            ]
            current_html = {"body": ""}
            sheet_url = f"{base_url}/__vp_contact_sheet.html"
            sheet_page.route(
                sheet_url,
                lambda route: route.fulfill(status=200, content_type="text/html; charset=utf-8", body=current_html["body"]),
            )
            for _, start, end, out_name, title in batches:
                batch_items = [rec_by_name[f] for f in EXPECTED_CARDS[start:end]]
                current_html["body"] = build_contact_sheet_html(base_url, batch_items, title)
                sheet_page.goto(sheet_url, wait_until="load")
                issues.extend(verify_rendered_imgs(sheet_page, out_name))
                sheet_page.wait_for_timeout(150)
                out_path = ARTIFACT_DIR / out_name
                sheet_page.screenshot(path=str(out_path), full_page=True)
                screenshots.append(str(out_path))
                log(f"Saved {out_name}")

            # Sheet 5: lobby_card + stage_bg
            current_html["body"] = build_lobby_stage_html(base_url, rec_by_name)
            sheet_page.set_viewport_size({"width": 1400, "height": 1300})
            sheet_page.goto(sheet_url, wait_until="load")
            issues.extend(verify_rendered_imgs(sheet_page, "vp_sheet_5_lobby_stage.png"))
            sheet_page.wait_for_timeout(150)
            out5 = ARTIFACT_DIR / "vp_sheet_5_lobby_stage.png"
            sheet_page.screenshot(path=str(out5), full_page=True)
            screenshots.append(str(out5))
            log("Saved vp_sheet_5_lobby_stage.png")
            sheet_ctx.close()

            # --- 2. Live 4-player gameplay walkthrough ---
            log("Starting live 4-player Dream Deck walkthrough...")
            tv_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            tv_page = tv_ctx.new_page()
            attach(tv_page, "tv")
            tv_page.goto(f"{base_url}/tv", wait_until="domcontentloaded")
            tv_page.wait_for_function(
                r"""() => {
                    const el = document.querySelector('.room-code-giant');
                    return Boolean(el && /^[A-HJ-NP-Z2-9]{4}$/.test(el.textContent.trim()));
                }""",
                timeout=10000,
            )
            room = tv_page.locator(".room-code-giant").first.inner_text().strip()
            log(f"TV created room: {room}")

            # Wait for all 11 game cards artwork
            try:
                tv_page.wait_for_function(
                    """() => {
                        const imgs = Array.from(document.querySelectorAll('img.game-card-art'));
                        return imgs.length === 11 && imgs.every(i => i.complete && i.naturalWidth > 0);
                    }""",
                    timeout=8000,
                )
            except Exception as exc:  # noqa: BLE001
                diag = tv_page.evaluate(
                    """() => Array.from(document.querySelectorAll('img.game-card-art')).map(i => ({src: i.getAttribute('src'), c: i.complete, w: i.naturalWidth}))"""
                )
                issues.append(f"tv-lobby artwork wait failed: {exc}; diag={diag}")

            tv_page.wait_for_timeout(300)
            fold_diag = tv_page.evaluate(
                """() => {
                    const cards = Array.from(document.querySelectorAll('.game-card'));
                    const bottoms = cards.map(el => Math.round(el.getBoundingClientRect().bottom * 10) / 10);
                    const maxBottom = bottoms.length ? Math.max(...bottoms) : 0;
                    const grid = document.querySelector('.games-grid');
                    const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 0;
                    return { count: cards.length, maxBottom, bottoms, cols, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight };
                }"""
            )
            log(f"TV lobby fold: count={fold_diag['count']}, cols={fold_diag['cols']}, maxBottom={fold_diag['maxBottom']}px, scrollH={fold_diag['scrollH']}px")
            if fold_diag["count"] != 11:
                issues.append(f"TV lobby card count={fold_diag['count']} (expected 11)")
            if fold_diag["maxBottom"] > 720:
                issues.append(f"TV lobby cards overflow 720px fold: maxBottom={fold_diag['maxBottom']}px")

            m1 = check_viewport_metrics(tv_page, "vp_game_01_tv_lobby_11", check_scroll_height=720)
            metrics.append(m1)
            if m1["h_overflow"]:
                issues.append(f"vp_game_01_tv_lobby_11 horizontal overflow: {m1['scrollW']} > {m1['innerW']}")
            p1 = ARTIFACT_DIR / "vp_game_01_tv_lobby_11.png"
            tv_page.screenshot(path=str(p1), full_page=False)
            screenshots.append(str(p1))
            log("Saved vp_game_01_tv_lobby_11.png")

            # Join 4 players via API; Ana will be the phone browser (VIP & round 1 Storyteller!)
            ph_ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            ph_page = ph_ctx.new_page()
            attach(ph_page, "phone")

            ana_j = api_req(base_url, "POST", "/api/room/join", {"room": room, "name": "Ana"})[1]
            beto_j = api_req(base_url, "POST", "/api/room/join", {"room": room, "name": "Beto"})[1]
            carla_j = api_req(base_url, "POST", "/api/room/join", {"room": room, "name": "Carla"})[1]
            diego_j = api_req(base_url, "POST", "/api/room/join", {"room": room, "name": "Diego"})[1]
            players = [
                {"name": "Ana", "id": ana_j["player_id"], "tok": ana_j["token"]},
                {"name": "Beto", "id": beto_j["player_id"], "tok": beto_j["token"]},
                {"name": "Carla", "id": carla_j["player_id"], "tok": carla_j["token"]},
                {"name": "Diego", "id": diego_j["player_id"], "tok": diego_j["token"]},
            ]
            vip = players[0]

            # Start dream_deck
            api_req(base_url, "POST", "/api/action", {"room": room, "player_id": vip["id"], "token": vip["tok"], "kind": "select_game", "payload": {"game": "dream_deck"}})
            api_req(base_url, "POST", "/api/action", {"room": room, "player_id": vip["id"], "token": vip["tok"], "kind": "start_game", "payload": {"game": "dream_deck"}})

            # Seed sessionStorage with Ana's session (matching web/app.js SESSION_KEY)
            ph_page.goto(f"{base_url}/", wait_until="domcontentloaded")
            ph_page.evaluate(
                """([room, name, pid, tok]) => {
                    sessionStorage.setItem('partyPackBend.session', JSON.stringify({ room, name, player_id: pid, token: tok }));
                }""",
                [room, "Ana", vip["id"], vip["tok"]],
            )
            ph_page.goto(f"{base_url}/?room={room}", wait_until="domcontentloaded")

            # Wait for Storyteller hand on phone
            ph_page.wait_for_selector("#dd-clue-input", timeout=8000)
            if False:
                # Create a clean room where phone joins via UI FIRST so Ana is naturally VIP & Storyteller!
                tv_page.goto(f"{base_url}/tv", wait_until="domcontentloaded")
                tv_page.wait_for_function(
                    r"""() => {
                        const el = document.querySelector('.room-code-giant');
                        return Boolean(el && /^[A-HJ-NP-Z2-9]{4}$/.test(el.textContent.trim()));
                    }""",
                    timeout=10000,
                )
                room = tv_page.locator(".room-code-giant").first.inner_text().strip()
                log(f"Clean UI-join room: {room}")
                ph_page.goto(f"{base_url}/", wait_until="domcontentloaded")
                ph_page.locator("#room-input").fill(room)
                ph_page.locator("#name-input").fill("Ana")
                ph_page.locator("#join-btn").click()
                ph_page.wait_for_function("() => !document.querySelector('#join-btn')", timeout=8000)

                beto_j = api_req(base_url, "POST", "/api/room/join", {"room": room, "name": "Beto"})[1]
                carla_j = api_req(base_url, "POST", "/api/room/join", {"room": room, "name": "Carla"})[1]
                diego_j = api_req(base_url, "POST", "/api/room/join", {"room": room, "name": "Diego"})[1]
                st_tv = api_req(base_url, "GET", f"/api/state?room={room}&role=tv")[1]
                ana_id = next(p["id"] for p in st_tv["players"] if p["name"] == "Ana")
                # Start game using phone UI (Ana is VIP!)
                ph_page.wait_for_selector("[data-game='dream_deck'], button:has-text('Dream Deck')", timeout=6000)
                ph_page.locator("[data-game='dream_deck'], button:has-text('Dream Deck')").first.click()
                ph_page.wait_for_timeout(300)
                ph_page.locator("#start-game-btn, button:has-text('Start')").first.click()
                players = [
                    {"name": "Ana", "id": ana_id, "tok": ""},
                    {"name": "Beto", "id": beto_j["player_id"], "tok": beto_j["token"]},
                    {"name": "Carla", "id": carla_j["player_id"], "tok": carla_j["token"]},
                    {"name": "Diego", "id": diego_j["player_id"], "tok": diego_j["token"]},
                ]

            # Shot 2: Storyteller phone hand + clue input
            ph_page.locator("#dd-clue-input").wait_for(state="visible", timeout=8000)
            ph_page.wait_for_function(
                """() => {
                    const imgs = Array.from(document.querySelectorAll('.dream-hand-grid img.dream-card-img'));
                    return imgs.length === 6 && imgs.every(i => i.complete && i.naturalWidth > 0);
                }""",
                timeout=8000,
            )
            # Pick first card and type a poetic clue, then scroll back to top for clean full-page screenshot
            ph_page.locator(".dream-hand-card").first.click()
            ph_page.locator("#dd-clue-input").fill("Beneath brass waves, time hums")
            ph_page.evaluate("() => { if (document.activeElement) document.activeElement.blur(); window.scrollTo(0, 0); }")
            ph_page.wait_for_timeout(250)
            m2 = check_viewport_metrics(ph_page, "vp_game_02_phone_clue_st")
            metrics.append(m2)
            if m2["h_overflow"]:
                issues.append(f"vp_game_02_phone_clue_st horizontal overflow: {m2['scrollW']} > {m2['innerW']}")
            p2 = ARTIFACT_DIR / "vp_game_02_phone_clue_st.png"
            ph_page.screenshot(path=str(p2), full_page=True)
            screenshots.append(str(p2))
            log("Saved vp_game_02_phone_clue_st.png")

            # Shot 3: Phone tap-to-zoom lightbox opened on a card
            ph_page.locator(".dream-zoom-btn").first.click()
            ph_page.locator("#dream-card-lightbox").wait_for(state="visible", timeout=5000)
            ph_page.wait_for_function(
                """() => {
                    const img = document.querySelector('#dream-card-lightbox img.dream-lightbox-img');
                    return Boolean(img && img.complete && img.naturalWidth > 0);
                }""",
                timeout=5000,
            )
            ph_page.wait_for_timeout(200)
            m3 = check_viewport_metrics(ph_page, "vp_game_03_phone_zoom_lightbox")
            metrics.append(m3)
            if m3["h_overflow"]:
                issues.append(f"vp_game_03_phone_zoom_lightbox horizontal overflow: {m3['scrollW']} > {m3['innerW']}")
            p3 = ARTIFACT_DIR / "vp_game_03_phone_zoom_lightbox.png"
            ph_page.screenshot(path=str(p3), full_page=False)
            screenshots.append(str(p3))
            log("Saved vp_game_03_phone_zoom_lightbox.png")

            # Close lightbox and submit clue
            ph_page.locator(".dream-lightbox-close").first.click()
            ph_page.wait_for_timeout(150)
            ph_page.locator("form.dream-clue-form button[type='submit']").first.click()

            # Wait for TV decoy phase
            tv_page.wait_for_selector(".dream-clue-banner", timeout=8000)
            # Have Beto submit a decoy so live progress shows 1 / 3
            api_req(
                base_url,
                "POST",
                "/api/action",
                {"room": room, "player_id": players[1]["id"], "token": players[1]["tok"], "kind": "submit_decoy", "payload": {"card_idx": 0}},
            )
            tv_page.wait_for_function(
                """() => {
                    const el = document.getElementById('dd-progress-text');
                    return Boolean(el && el.textContent.includes('1'));
                }""",
                timeout=6000,
            )
            tv_page.wait_for_timeout(250)
            m4 = check_viewport_metrics(tv_page, "vp_game_04_tv_decoy", check_scroll_height=720)
            metrics.append(m4)
            if m4["h_overflow"]:
                issues.append(f"vp_game_04_tv_decoy horizontal overflow: {m4['scrollW']} > {m4['innerW']}")
            if m4["v_overflow"]:
                issues.append(f"vp_game_04_tv_decoy vertical overflow: scrollHeight={m4['scrollH']} > 720")
            p4 = ARTIFACT_DIR / "vp_game_04_tv_decoy.png"
            tv_page.screenshot(path=str(p4), full_page=False)
            screenshots.append(str(p4))
            log("Saved vp_game_04_tv_decoy.png")

            # Have Carla & Diego submit decoys -> transitions to vote phase
            for gp in players[2:]:
                api_req(
                    base_url,
                    "POST",
                    "/api/action",
                    {"room": room, "player_id": gp["id"], "token": gp["tok"], "kind": "submit_decoy", "payload": {"card_idx": 1}},
                )

            # Shot 5: TV vote gallery with 4 surreal tarot cards
            tv_page.wait_for_selector(".dream-gallery-tv", timeout=8000)
            tv_page.wait_for_function(
                """() => {
                    const imgs = Array.from(document.querySelectorAll('.dream-gallery-tv img.dream-card-img'));
                    return imgs.length === 4 && imgs.every(i => i.complete && i.naturalWidth > 0);
                }""",
                timeout=8000,
            )
            tv_page.wait_for_timeout(300)
            m5 = check_viewport_metrics(tv_page, "vp_game_05_tv_vote", check_scroll_height=720)
            metrics.append(m5)
            if m5["h_overflow"]:
                issues.append(f"vp_game_05_tv_vote horizontal overflow: {m5['scrollW']} > {m5['innerW']}")
            if m5["v_overflow"]:
                issues.append(f"vp_game_05_tv_vote vertical overflow: scrollHeight={m5['scrollH']} > 720")
            p5 = ARTIFACT_DIR / "vp_game_05_tv_vote.png"
            tv_page.screenshot(path=str(p5), full_page=False)
            screenshots.append(str(p5))
            log(f"Saved vp_game_05_tv_vote.png (scrollH={m5['scrollH']}, scrollW={m5['scrollW']})")

            # Shot 6: Phone vote gallery showing 'Your Card' disabled stamp
            # Open a second phone context for Beto (a non-storyteller guesser!) so we see the enabled vote buttons AND 'Your Card' disabled stamp!
            beto_ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            beto_page = beto_ctx.new_page()
            attach(beto_page, "phone-beto")
            beto_page.goto(f"{base_url}/", wait_until="domcontentloaded")
            beto_page.evaluate(
                """([room, name, pid, tok]) => {
                    sessionStorage.setItem('partyPackBend.session', JSON.stringify({ room, name, player_id: pid, token: tok }));
                }""",
                [room, "Beto", players[1]["id"], players[1]["tok"]],
            )
            beto_page.goto(f"{base_url}/?room={room}", wait_until="domcontentloaded")
            beto_page.wait_for_selector(".dream-gallery-phone", timeout=8000)
            beto_page.wait_for_function(
                """() => {
                    const imgs = Array.from(document.querySelectorAll('.dream-gallery-phone img.dream-card-img'));
                    return imgs.length === 4 && imgs.every(i => i.complete && i.naturalWidth > 0);
                }""",
                timeout=8000,
            )
            has_mine_stamp = beto_page.locator(".dream-mine-stamp").count() > 0
            disabled_btns = beto_page.locator(".dream-vote-btn[disabled]").count()
            if not has_mine_stamp or disabled_btns < 1:
                issues.append(f"vp_game_06_phone_vote missing Your Card stamp/disabled btn: stamp={has_mine_stamp}, disabled={disabled_btns}")
            beto_page.wait_for_timeout(250)
            m6 = check_viewport_metrics(beto_page, "vp_game_06_phone_vote")
            metrics.append(m6)
            if m6["h_overflow"]:
                issues.append(f"vp_game_06_phone_vote horizontal overflow: {m6['scrollW']} > {m6['innerW']}")
            p6 = ARTIFACT_DIR / "vp_game_06_phone_vote.png"
            beto_page.screenshot(path=str(p6), full_page=True)
            screenshots.append(str(p6))
            log(f"Saved vp_game_06_phone_vote.png (mine_stamp={has_mine_stamp}, disabled={disabled_btns})")
            beto_ctx.close()

            # Have Beto, Carla, Diego cast votes (sweet spot: 2 right? Wait we can pick different cards from player state!)
            for idx, gp in enumerate(players[1:]):
                pst = api_req(base_url, "GET", f"/api/state?room={room}&role=player&player={gp['id']}")[1]
                tcs = pst["view"]["table_cards"]
                eligible = [c for c in tcs if not c.get("is_mine")]
                choice = eligible[idx % len(eligible)]["id"]
                api_req(
                    base_url,
                    "POST",
                    "/api/action",
                    {"room": room, "player_id": gp["id"], "token": gp["tok"], "kind": "vote", "payload": {"choice": choice}},
                )

            # Shot 7: TV reveal with golden storyteller crown, voter avatars & round deltas
            tv_page.wait_for_selector(".dream-gallery-reveal", timeout=8000)
            tv_page.wait_for_function(
                """() => {
                    const imgs = Array.from(document.querySelectorAll('.dream-gallery-reveal img.dream-card-img'));
                    return imgs.length === 4 && imgs.every(i => i.complete && i.naturalWidth > 0);
                }""",
                timeout=8000,
            )
            crown_cnt = tv_page.locator(".dream-crown-badge").count()
            delta_cnt = tv_page.locator(".dream-delta-pill").count()
            if crown_cnt != 1:
                issues.append(f"vp_game_07_tv_reveal expected 1 crown badge, got {crown_cnt}")
            if delta_cnt != 4:
                issues.append(f"vp_game_07_tv_reveal expected 4 round delta pills, got {delta_cnt}")
            tv_page.wait_for_timeout(350)
            m7 = check_viewport_metrics(tv_page, "vp_game_07_tv_reveal", check_scroll_height=720)
            metrics.append(m7)
            if m7["h_overflow"]:
                issues.append(f"vp_game_07_tv_reveal horizontal overflow: {m7['scrollW']} > {m7['innerW']}")
            if m7["v_overflow"]:
                issues.append(f"vp_game_07_tv_reveal vertical overflow: scrollHeight={m7['scrollH']} > 720")
            p7 = ARTIFACT_DIR / "vp_game_07_tv_reveal.png"
            tv_page.screenshot(path=str(p7), full_page=False)
            screenshots.append(str(p7))
            log(f"Saved vp_game_07_tv_reveal.png (scrollH={m7['scrollH']}, scrollW={m7['scrollW']}, crowns={crown_cnt}, deltas={delta_cnt})")

            ph_ctx.close()
            tv_ctx.close()
        finally:
            browser.close()

    return {
        "console_errors": console_errors,
        "page_errors": page_errors,
        "issues": issues,
        "screenshots": screenshots,
        "metrics": metrics,
        "fold_diag": fold_diag,
    }


def main() -> int:
    records, svg_issues = audit_svgs()
    prims = [r["primitives"] for r in records]
    sizes = [r["bytes"] for r in records]
    log(
        f"SVG audit done: {len(records)} files, primitives min={min(prims)} max={max(prims)}, "
        f"bytes min={min(sizes)} max={max(sizes)}, issues={len(svg_issues)}"
    )
    for si in svg_issues:
        log(f"  SVG ISSUE: {si}")

    port = pick_free_port()
    proc: subprocess.Popen[bytes] | None = None
    http_issues: list[str] = []
    pw_res: dict[str, Any] = {"console_errors": [], "page_errors": [], "issues": [], "screenshots": [], "metrics": [], "fold_diag": {}}
    try:
        proc, base_url = start_server(port)
        http_issues = verify_http_svgs(base_url)
        for hi in http_issues:
            log(f"  HTTP ISSUE: {hi}")
        pw_res = run_playwright_proof(base_url, records)
    finally:
        stop_server(proc)

    sync_count, sync_issues = check_sync_web()

    all_issues = (
        svg_issues
        + http_issues
        + pw_res["issues"]
        + [f"console error: {e}" for e in pw_res["console_errors"]]
        + [f"page error: {e}" for e in pw_res["page_errors"]]
        + sync_issues
    )

    summary = {
        "svg_count": len(records),
        "primitives_min": min(prims) if prims else 0,
        "primitives_max": max(prims) if prims else 0,
        "bytes_min": min(sizes) if sizes else 0,
        "bytes_max": max(sizes) if sizes else 0,
        "svg_issues": svg_issues,
        "http_issues": http_issues,
        "sync_svg_count": sync_count,
        "sync_issues": sync_issues,
        "fold_diag": pw_res["fold_diag"],
        "metrics": pw_res["metrics"],
        "screenshots": pw_res["screenshots"],
        "console_errors": pw_res["console_errors"],
        "page_errors": pw_res["page_errors"],
        "pw_issues": pw_res["issues"],
        "total_issues": len(all_issues),
    }
    report_path = ARTIFACT_DIR / "vp_report.json"
    report_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    log(f"Wrote summary JSON to {report_path}")

    print("\n=== VISUAL PROOF METRICS ===")
    for m in pw_res["metrics"]:
        print(
            f"  {m['label']}: {m['innerW']}x{m['innerH']} | scroll={m['scrollW']}x{m['scrollH']} "
            f"| h_overflow={m['h_overflow']} v_overflow={m['v_overflow']}"
        )
    if all_issues:
        print(f"\n=== ISSUES ({len(all_issues)}) ===")
        for item in all_issues:
            print(f"  - {item}")
        return 1
    print("\n=== ALL VISUAL PROOF CHECKS PASSED ===")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
