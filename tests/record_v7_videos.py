#!/usr/bin/env python3
"""Records audio-enabled v7.0.0 gameplay showcase videos (.webm, VP8 + Opus)
and 8 high-res PNG stills into the artifacts directory:

Videos (every file ffprobe-verified for BOTH video AND opus audio streams):
  1. v7_video_01_lobby_wii_and_shelf.webm
  2. v7_video_02_tutorials_and_pause.webm
  3. v7_video_03_slide_sabotage_off_charts.webm
  4. v7_video_04_classic_jinx_and_transitions.webm
  5. v7_video_05_original_and_maraton_jury.webm

Stills:
  - v7_still_lobby_wii.png
  - v7_still_lobby_wii_zoom.png
  - v7_still_lobby_shelf.png
  - v7_still_tutorial_phone_on_tv.png
  - v7_still_pause_overlay.png
  - v7_still_slide_off_charts_col.png
  - v7_still_slide_off_charts_graph.png
  - v7_still_quip_jinx.png
"""

from __future__ import annotations

import json
import math
import os
import pathlib
import random
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import time
import urllib.request
import wave
from typing import Any

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
ASSETS = ROOT / "web" / "assets"
SERVER_BIN = ROOT / "party-server"
ART = pathlib.Path(
    os.environ.get(
        "ARTIFACT_DIR",
        "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/eda21bc1-cab1-4a15-b5b2-8785d451a5f6",
    )
)

SR = 48000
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
        {"room": room, "player_id": pid, "token": tok, "kind": kind, "payload": payload or {}},
    )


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


def make_room(base: str, count: int = 4, lang: str = "en", skip_tut: bool = True) -> tuple[str, list[dict[str, str]]]:
    room = api_post(base, "/api/room/create", {})["room_code"]
    names = ["Luna", "Mateo", "Sofia", "Diego", "Maya", "Leo", "Val", "Nico", "Camila", "Gael", "Zoe", "Paco"]
    ps = []
    for i in range(count):
        nm = names[i] if i < len(names) else f"P{i+1}"
        j = api_post(base, "/api/room/join", {"room": room, "name": nm, "avatar": i % 12})
        ps.append({"id": j["player_id"], "token": j["token"], "name": nm})
    act(base, room, ps[0]["id"], ps[0]["token"], "set_lang", {"lang": lang})
    if skip_tut:
        act(base, room, ps[0]["id"], ps[0]["token"], "set_room_config", {"skip_tutorials": True})
    return room, ps


def preview_transition(page: Any, gid: str, phase: str = "vote", hold_ms: int = 1250) -> None:
    page.evaluate(
        """async ([gid, phase]) => {
          const mod = await import('/js/transitions.js');
          mod.playStageTransition(gid, 'lobby', phase, { lang: 'en', game_id: gid, round: 1 }, () => {});
        }""",
        [gid, phase],
    )
    page.wait_for_timeout(hold_ms)


# ---------------------------------------------------------------------------
# Audio Mixer: decodes real game MP3s via ffmpeg + synthesizes subtle cues
# ---------------------------------------------------------------------------
def _make_cue_wav(kind: str, tmp_dir: pathlib.Path) -> pathlib.Path:
    out = tmp_dir / f"cue_{kind}.wav"
    if out.exists():
        return out
    rng = random.Random(42)
    samples: list[float] = []
    if kind == "whoosh":
        dur = 0.55
        n = int(SR * dur)
        lp = 0.0
        for i in range(n):
            t = i / n
            env = math.sin(math.pi * t) ** 1.4
            noise = rng.uniform(-1.0, 1.0)
            alpha = 0.04 + 0.22 * math.sin(math.pi * t)
            lp = lp + alpha * (noise - lp)
            samples.append(lp * env * 0.48)
    elif kind == "cheer_pop":
        dur = 0.22
        n = int(SR * dur)
        for i in range(n):
            t = i / SR
            env = math.exp(-t * 16.0)
            f = 520.0 + 460.0 * (t / dur)
            samples.append(math.sin(2.0 * math.pi * f * t) * env * 0.42)
    elif kind == "groan_pop":
        dur = 0.28
        n = int(SR * dur)
        for i in range(n):
            t = i / SR
            env = math.exp(-t * 10.0)
            f = 290.0 - 115.0 * (t / dur)
            samples.append((math.sin(2.0 * math.pi * f * t) + 0.35 * math.sin(4.0 * math.pi * f * t)) * env * 0.32)
    elif kind == "off_charts":
        dur = 0.85
        notes = [523.25, 659.25, 783.99, 1046.5]
        n = int(SR * dur)
        buf = [0.0] * n
        for k, freq in enumerate(notes):
            start = int(k * 0.09 * SR)
            for i in range(start, n):
                dt = (i - start) / SR
                env = math.exp(-dt * 4.2)
                buf[i] += math.sin(2.0 * math.pi * freq * dt) * env * 0.28
        samples = buf
    else:
        dur = 0.15
        samples = [0.0] * int(SR * dur)

    with wave.open(str(out), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        pcm = bytearray()
        for s in samples:
            val = max(-32767, min(32767, int(s * 32767)))
            pcm.extend(struct.pack("<h", val))
        wf.writeframes(bytes(pcm))
    return out


def probe_duration(path: pathlib.Path) -> float:
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        text=True,
    ).strip()
    try:
        return max(1.0, float(out))
    except ValueError:
        return 8.0


def mux_with_audio(
    raw_webm: pathlib.Path,
    out_webm: pathlib.Path,
    music_rel: str,
    cues: list[tuple[float, str, float]],
    tmp_dir: pathlib.Path,
) -> None:
    """cues = list of (offset_sec, path_rel_under_assets_or_cue_name, gain)."""
    dur = probe_duration(raw_webm)
    music_path = ASSETS / music_rel
    inputs: list[str] = ["-i", str(raw_webm), "-stream_loop", "-1", "-i", str(music_path)]
    filters: list[str] = [f"[1:a]atrim=0:{dur:.3f},asetpts=PTS-STARTPTS,volume=0.28,afade=t=out:st={max(0.1, dur - 0.8):.3f}:d=0.8[m0]"]
    mix_labels: list[str] = ["[m0]"]

    idx = 2
    for offset, spec, gain in cues:
        if offset >= dur - 0.05:
            continue
        if spec.startswith("cue:"):
            cpath = _make_cue_wav(spec.split(":", 1)[1], tmp_dir)
        else:
            cpath = ASSETS / spec
        if not cpath.exists():
            print(f"WARN missing audio cue: {cpath}")
            continue
        delay_ms = max(0, int(offset * 1000))
        inputs.extend(["-i", str(cpath)])
        filters.append(f"[{idx}:a]aresample={SR},volume={gain:.2f},adelay={delay_ms}|{delay_ms}[c{idx}]")
        mix_labels.append(f"[c{idx}]")
        idx += 1

    mix_in = "".join(mix_labels)
    filters.append(f"{mix_in}amix=inputs={len(mix_labels)}:duration=first:dropout_transition=2:normalize=0,alimiter=limit=0.92[aout]")
    filter_complex = ";".join(filters)

    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        *inputs,
        "-filter_complex", filter_complex,
        "-map", "0:v:0",
        "-map", "[aout]",
        "-c:v", "copy",
        "-c:a", "libopus",
        "-b:a", "128k",
        "-t", f"{dur:.3f}",
        str(out_webm),
    ]
    subprocess.run(cmd, check=True)

    # ffprobe verification: MUST contain BOTH video and opus audio streams
    probe = json.loads(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name", "-of", "json", str(out_webm)],
            text=True,
        )
    )
    streams = probe.get("streams", [])
    has_v = any(s.get("codec_type") == "video" for s in streams)
    has_opus = any(s.get("codec_type") == "audio" and s.get("codec_name") == "opus" for s in streams)
    assert has_v and has_opus, f"ffprobe check failed for {out_webm.name}: {streams}"
    print(f"VERIFIED VIDEO+OPUS: {out_webm.name} ({out_webm.stat().st_size // 1024} KB, {dur:.1f}s, cues={len(mix_labels)-1})")


def finalize_video(
    page: Any,
    ctx: Any,
    dest_name: str,
    music_rel: str,
    cues: list[tuple[float, str, float]],
    tmp_dir: pathlib.Path,
) -> None:
    vid = page.video
    ctx.close()
    assert vid is not None, f"No video recorded for {dest_name}"
    raw_path = pathlib.Path(vid.path())
    assert raw_path.exists(), f"Missing recorded raw video: {raw_path}"
    mux_with_audio(raw_path, ART / dest_name, music_rel, cues, tmp_dir)


def parse_only_arg(argv: list[str]) -> set[int]:
    for i, a in enumerate(argv):
        if a == "--only" and i + 1 < len(argv):
            return {int(x.strip()) for x in argv[i + 1].split(",") if x.strip().isdigit()}
        if a.startswith("--only="):
            return {int(x.strip()) for x in a.split("=", 1)[1].split(",") if x.strip().isdigit()}
    return {1, 2, 3, 4, 5}


def main() -> int:
    only = parse_only_arg(sys.argv[1:])
    ART.mkdir(parents=True, exist_ok=True)
    port = find_free_port()
    base = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen([str(SERVER_BIN), str(port)], cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix="ppb_v7_vids_"))
    try:
        wait_server(base)
        with sync_playwright() as p:
            def open_vid_browser() -> tuple[Any, Any, Any]:
                b = p.chromium.launch(headless=True, args=["--disable-dev-shm-usage"])
                c = b.new_context(viewport={"width": 1280, "height": 720}, record_video_dir=str(tmp_dir), record_video_size={"width": 1280, "height": 720})
                return b, c, c.new_page()

            # =====================================================================
            # 1. Lobby: Wii Channels 4x3 + Zoom Modal + Drawer + Stage Shelf + 12p
            # =====================================================================
            if 1 in only:
                r1, _ = make_room(base, 4, "en")
                b1, ctx1, pg1 = open_vid_browser()
                t0 = time.monotonic()
                cues1: list[tuple[float, str, float]] = [(0.2, "sfx/player_join.mp3", 0.55)]
                pg1.goto(f"{base}/tv?room={r1}", wait_until="domcontentloaded")
                pg1.wait_for_selector(".wii-channels-grid", timeout=10000)
                pg1.wait_for_timeout(1200)
                pg1.screenshot(path=str(ART / "v7_still_lobby_wii.png"))

                cues1.append((time.monotonic() - t0, "sfx/button_pop.mp3", 0.65))
                pg1.locator(".wii-channel-tile").nth(2).click()
                pg1.wait_for_selector("#wii-channel-modal[open]", timeout=5000)
                pg1.wait_for_timeout(900)
                pg1.screenshot(path=str(ART / "v7_still_lobby_wii_zoom.png"))
                pg1.wait_for_timeout(700)
                cues1.append((time.monotonic() - t0, "sfx/button_pop.mp3", 0.5))
                pg1.click("#wii-modal-back-btn")
                pg1.wait_for_timeout(500)

                # Expand floating room drawer briefly
                cues1.append((time.monotonic() - t0, "sfx/button_pop.mp3", 0.6))
                pg1.click("#tv-room-drawer-btn")
                pg1.wait_for_timeout(1000)
                pg1.click("#tv-room-drawer-btn")
                pg1.wait_for_timeout(400)

                # Switch to Stage Shelf carousel
                cues1.append((time.monotonic() - t0, "cue:whoosh", 0.55))
                pg1.click("#tv-hub-view-btn")
                pg1.wait_for_selector(".shelf-rail", timeout=5000)
                pg1.wait_for_timeout(900)
                pg1.screenshot(path=str(ART / "v7_still_lobby_shelf.png"))
                pg1.wait_for_timeout(900)

                # Show 12-player crowd drawer
                r12, _ = make_room(base, 12, "en")
                cues1.append((time.monotonic() - t0, "sfx/player_join.mp3", 0.55))
                pg1.goto(f"{base}/tv?room={r12}", wait_until="domcontentloaded")
                pg1.wait_for_selector("#tv-room-drawer-btn", timeout=10000)
                if pg1.evaluate("() => document.querySelector('.room-float-drawer').classList.contains('is-collapsed')"):
                    pg1.click("#tv-room-drawer-btn")
                pg1.wait_for_timeout(1300)
                finalize_video(pg1, ctx1, "v7_video_01_lobby_wii_and_shelf.webm", "music/lobby_lounge.mp3", cues1, tmp_dir)
                b1.close()

            # =====================================================================
            # 2. Modular Live Phone-on-TV Tutorials + Skip + Whole-Game Pause
            # =====================================================================
            if 2 in only:
                r2, p2 = make_room(base, 4, "en", skip_tut=False)
                act(base, r2, p2[0]["id"], p2[0]["token"], "select_game", {"game": "quip_clash"})
                act(base, r2, p2[0]["id"], p2[0]["token"], "start_game", {"game": "quip_clash"})
                b2, ctx2, pg2 = open_vid_browser()
                t0 = time.monotonic()
                cues2: list[tuple[float, str, float]] = [(0.3, "audio/en/tut_quip_clash.mp3", 0.95)]
                pg2.goto(f"{base}/tv?room={r2}", wait_until="domcontentloaded")
                pg2.wait_for_selector(".tut-phone-frame", timeout=10000)
                pg2.wait_for_timeout(2000)
                pg2.screenshot(path=str(ART / "v7_still_tutorial_phone_on_tv.png"))
                pg2.wait_for_timeout(2500)

                cues2.append((time.monotonic() - t0, "sfx/button_pop.mp3", 0.65))
                cues2.append((time.monotonic() - t0 + 0.12, "sfx/round_start.mp3", 0.6))
                pg2.click("#tut-skip-btn")
                pg2.wait_for_timeout(1300)

                cues2.append((time.monotonic() - t0, "sfx/button_pop.mp3", 0.7))
                act(base, r2, p2[0]["id"], p2[0]["token"], "toggle_pause")
                pg2.wait_for_selector(".pause-overlay", timeout=8000)
                pg2.wait_for_timeout(800)
                pg2.screenshot(path=str(ART / "v7_still_pause_overlay.png"))
                pg2.wait_for_timeout(1000)

                cues2.append((time.monotonic() - t0, "sfx/button_pop.mp3", 0.6))
                act(base, r2, p2[0]["id"], p2[0]["token"], "toggle_pause")
                pg2.wait_for_timeout(1000)
                finalize_video(pg2, ctx2, "v7_video_02_tutorials_and_pause.webm", "music/thinking_groove.mp3", cues2, tmp_dir)
                b2.close()

            # =====================================================================
            # 3. Slide Sabotage Comedy Bust + OFF THE CHARTS! + Post-Talk Graph
            # =====================================================================
            if 3 in only:
                r3, p3 = make_room(base, 4, "en", skip_tut=True)
                act(base, r3, p3[0]["id"], p3[0]["token"], "select_game", {"game": "slide_sabotage"})
                act(base, r3, p3[0]["id"], p3[0]["token"], "start_game", {"game": "slide_sabotage"})
                st3 = get_state(base, r3)
                pres = next((x for x in p3 if x["id"] == st3["view"].get("presenter_id")), p3[0])
                aud = [x for x in p3 if x["id"] != pres["id"]]
                act(base, r3, pres["id"], pres["token"], "pick_title", {"title_idx": 0})
                for _ in range(10):
                    if get_state(base, r3)["phase"] == "present":
                        break
                    act(base, r3, p3[0]["id"], p3[0]["token"], "skip_timer")
                    time.sleep(0.08)

                assert get_state(base, r3)["phase"] == "present", f"Slide Sabotage not in present phase: {get_state(base, r3)}"

                b3, ctx3, pg3 = open_vid_browser()
                errs3: list[str] = []
                pg3.on("pageerror", lambda e: errs3.append(f"pageerror: {e}"))
                pg3.on("console", lambda m: errs3.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
                t0 = time.monotonic()
                cues3: list[tuple[float, str, float]] = [(0.2, "sfx/round_start.mp3", 0.55)]
                pg3.goto(f"{base}/tv?room={r3}", wait_until="domcontentloaded")
                try:
                    pg3.wait_for_selector("#ss-live-column-host", timeout=15000)
                except Exception:
                    print(f"PG3 DEBUG phase={get_state(base, r3)['phase']} dom={pg3.evaluate('() => document.body.dataset')} errs={errs3}")
                    raise
                pg3.wait_for_timeout(700)

                # Drive down to Tier 0 (Crumbled!) with groans
                for i in range(3):
                    act(base, r3, aud[i % len(aud)]["id"], aud[i % len(aud)]["token"], "react", {"kind": "groan"})
                    cues3.append((time.monotonic() - t0, "cue:groan_pop", 0.65))
                    pg3.wait_for_timeout(380)
                pg3.wait_for_timeout(500)
                act(base, r3, pres["id"], pres["token"], "next_slide", {})
                cues3.append((time.monotonic() - t0, "cue:whoosh", 0.5))
                pg3.wait_for_timeout(450)

                # Climb rapidly up to Tier 5 OFF THE CHARTS! (h > 100)
                for i in range(14):
                    voter = aud[0] if i % 3 != 2 else aud[1]
                    act(base, r3, voter["id"], voter["token"], "react", {"kind": "cheer"})
                    cues3.append((time.monotonic() - t0, "cue:cheer_pop", 0.52))
                    pg3.wait_for_timeout(190)
                # Ensure tier 5 even if passive decay ticked during playback
                for _ in range(10):
                    if get_state(base, r3)["view"].get("column_tier", 0) >= 5:
                        break
                    act(base, r3, aud[0]["id"], aud[0]["token"], "react", {"kind": "cheer"})
                    time.sleep(0.05)
                st_chk = get_state(base, r3)["view"]
                print(f"SLIDE DEBUG: h={st_chk.get('column_height')} tier={st_chk.get('column_tier')} off={st_chk.get('off_the_charts')}")
                try:
                    pg3.wait_for_selector(".ss-off-charts-stamp", timeout=8000)
                except Exception:
                    dom_dbg = pg3.evaluate("""() => {
                      const h = document.getElementById('ss-live-column-host');
                      const s = document.querySelector('.ss-off-charts-stamp');
                      return {
                        phase: document.body.dataset.phase,
                        game: document.body.dataset.game,
                        hostTier: h && h.dataset.tier,
                        hostH: h && h.dataset.height,
                        stampExists: !!s,
                        stampHidden: s && s.hidden,
                        stampDisp: s && getComputedStyle(s).display,
                        stampOp: s && getComputedStyle(s).opacity,
                        stampRect: s && s.getBoundingClientRect().toJSON(),
                      };
                    }""")
                    print(f"STAMP FAIL DEBUG: dom={dom_dbg} errs={errs3}")
                    raise
                cues3.append((time.monotonic() - t0, "cue:off_charts", 0.85))
                pg3.wait_for_timeout(900)
                pg3.screenshot(path=str(ART / "v7_still_slide_off_charts_col.png"))
                pg3.wait_for_timeout(700)

                # One more groan + cheers then advance to post-talk graph awards
                act(base, r3, aud[2]["id"], aud[2]["token"], "react", {"kind": "groan"})
                cues3.append((time.monotonic() - t0, "cue:groan_pop", 0.5))
                pg3.wait_for_timeout(350)
                for _ in range(6):
                    if get_state(base, r3)["phase"] == "awards":
                        break
                    act(base, r3, pres["id"], pres["token"], "next_slide", {})
                    time.sleep(0.06)
                cues3.append((time.monotonic() - t0, "sfx/reveal_sting.mp3", 0.65))
                cues3.append((time.monotonic() - t0 + 0.6, "sfx/victory_fanfare.mp3", 0.55))
                pg3.wait_for_selector(".ss-voter-strip", timeout=8000)
                pg3.wait_for_timeout(1300)
                pg3.screenshot(path=str(ART / "v7_still_slide_off_charts_graph.png"))
                pg3.wait_for_timeout(1100)
                finalize_video(pg3, ctx3, "v7_video_03_slide_sabotage_off_charts.webm", "music/comedy_showdown.mp3", cues3, tmp_dir)
                b3.close()

            # =====================================================================
            # 4. Classic Pack Transitions + Quip Clash JINX! (0 pts)
            # =====================================================================
            if 4 in only:
                r4, p4 = make_room(base, 4, "en", skip_tut=True)
                act(base, r4, p4[0]["id"], p4[0]["token"], "select_game", {"game": "quip_clash"})
                act(base, r4, p4[0]["id"], p4[0]["token"], "start_game", {"game": "quip_clash"})
                for pl in p4:
                    sp = get_state(base, r4, "player", pl["id"])
                    for pr in sp["view"].get("prompts", []):
                        act(base, r4, pl["id"], pl["token"], "submit", {"slot": pr["slot"], "text": "Cold lasagna"})
                for _ in range(8):
                    if get_state(base, r4)["phase"] == "vote":
                        break
                    act(base, r4, p4[0]["id"], p4[0]["token"], "skip_timer")
                    time.sleep(0.08)

                b4, ctx4, pg4 = open_vid_browser()
                t0 = time.monotonic()
                cues4: list[tuple[float, str, float]] = [(0.15, "cue:whoosh", 0.55)]
                pg4.goto(f"{base}/tv?room={r4}", wait_until="domcontentloaded")
                pg4.wait_for_selector(".qc-jinx-stamp", timeout=10000)
                cues4.append((time.monotonic() - t0, "sfx/sad_trombone.mp3", 0.65))
                pg4.wait_for_timeout(1200)
                pg4.screenshot(path=str(ART / "v7_still_quip_jinx.png"))
                pg4.wait_for_timeout(700)

                # Preview Quip curtains, Bluffalo CRT, Doodle spotlights, Vibe dial transitions
                for gid, sfx in (
                    ("quip_clash", "cue:whoosh"),
                    ("bluffalo", "sfx/reveal_sting.mp3"),
                    ("doodle_duel", "sfx/round_start.mp3"),
                    ("vibe_scale", "sfx/vote_ding.mp3"),
                ):
                    cues4.append((time.monotonic() - t0, sfx, 0.55))
                    preview_transition(pg4, gid, "vote", 1150)
                finalize_video(pg4, ctx4, "v7_video_04_classic_jinx_and_transitions.webm", "music/voting_tension.mp3", cues4, tmp_dir)
                b4.close()

            # =====================================================================
            # 5. Original Pack Transitions + Maraton Fuzzy Jury
            # =====================================================================
            if 5 in only:
                r5, p5 = make_room(base, 4, "en", skip_tut=True)
                act(base, r5, p5[0]["id"], p5[0]["token"], "select_game", {"game": "maraton"})
                act(base, r5, p5[0]["id"], p5[0]["token"], "start_game", {"game": "maraton"})
                b5, ctx5, pg5 = open_vid_browser()
                t0 = time.monotonic()
                cues5: list[tuple[float, str, float]] = [(0.15, "sfx/round_start.mp3", 0.55)]
                pg5.goto(f"{base}/tv?room={r5}", wait_until="domcontentloaded")
                pg5.wait_for_selector("#stage-main", timeout=10000)
                pg5.wait_for_timeout(800)

                for gid in ("clue_babble", "flea_market", "housemate_chaos", "sort_sprint", "chores_from_hell", "dream_deck"):
                    cues5.append((time.monotonic() - t0, "cue:whoosh", 0.45))
                    preview_transition(pg5, gid, "vote", 950)

                # Trigger Maraton active question & real fuzzy jury vote
                st5 = get_state(base, r5)
                ap = next((x for x in p5 if x["id"] == st5["view"].get("active_pid")), p5[0])
                act(base, r5, ap["id"], ap["token"], "pick_cat", {"cat": "geography"})
                time.sleep(0.15)
                st5q = get_state(base, r5)
                q_en = str(st5q["view"].get("question_en", ""))
                geo_items = json.loads((ROOT / "web" / "prompts" / "maraton_geography.json").read_text(encoding="utf-8"))
                official = ""
                for it in geo_items:
                    if it.get("q_en") == q_en or it.get("en") == q_en or it.get("prompt_en") == q_en:
                        official = str(it.get("a_en") or it.get("answer_en") or (it.get("options_en") or [""])[int(it.get("correct", 0))])
                        break
                if len(official) >= 5:
                    mid = len(official) // 2
                    typo = official[:mid] + official[mid + 1] + official[mid] + official[mid + 2:] if mid + 1 < len(official) else official + "x"
                    act(base, r5, ap["id"], ap["token"], "submit_solo", {"text": typo})
                    time.sleep(0.15)
                cues5.append((time.monotonic() - t0, "sfx/vote_ding.mp3", 0.55))
                cues5.append((time.monotonic() - t0 + 0.8, "sfx/victory_fanfare.mp3", 0.55))
                pg5.goto(f"{base}/tv?room={r5}", wait_until="domcontentloaded")
                pg5.wait_for_timeout(1900)
                finalize_video(pg5, ctx5, "v7_video_05_original_and_maraton_jury.webm", "music/victory_party.mp3", cues5, tmp_dir)
                b5.close()

        print("ALL_V7_VIDEOS_AND_STILLS_RECORDED_AND_FFPROBE_VERIFIED")
        return 0
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            proc.kill()
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
