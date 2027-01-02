#!/usr/bin/env python3
"""Records 3 audio-enabled v8.8.0 showcase videos (VP8 + Opus WebM) and
8 high-res PNG stills into the artifacts directory:

Videos (ffprobe-verified for BOTH vp8 video AND opus audio streams):
  1. v88_video_01_opus_perspective_intro.webm
  2. v88_video_02_chomp_reveals_and_chrome.webm
  3. v88_video_03_phone_monochrome_ui.webm

Stills:
  - v88_intro_beat1.png
  - v88_intro_beat2.png
  - v88_intro_beat3.png
  - v88_intro_beat4.png
  - v88_quip_reveal_chomp.png
  - v88_bluffalo_reveal_chomp.png
  - v88_phone_join_clean.png
  - v88_hub_clean_chrome.png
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
SAVE_FILE = ROOT / "data" / "maraton_autosave.json"
ART = pathlib.Path(
    os.environ.get(
        "ARTIFACT_DIR",
        "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/eda21bc1-cab1-4a15-b5b2-8785d451a5f6",
    )
)

SR = 48000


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
    names = ["Luna", "Mateo", "Sofia", "Diego", "Maya", "Leo"]
    ps = []
    for i in range(count):
        nm = names[i] if i < len(names) else f"P{i+1}"
        j = api_post(base, "/api/room/join", {"room": room, "name": nm, "avatar": i % 12})
        ps.append({"id": j["player_id"], "token": j["token"], "name": nm})
    act(base, room, ps[0]["id"], ps[0]["token"], "set_lang", {"lang": lang})
    if skip_tut:
        act(base, room, ps[0]["id"], ps[0]["token"], "set_room_config", {"skip_tutorials": True})
    return room, ps


def _make_cue_wav(kind: str, tmp_dir: pathlib.Path) -> pathlib.Path:
    out = tmp_dir / f"cue_{kind}.wav"
    if out.exists():
        return out
    rng = random.Random(88)
    samples: list[float] = []

    if kind == "remote_click":
        dur = 0.08
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.exp(-t * 95.0)
            s = (math.sin(2.0 * math.pi * 1650.0 * t) * 0.65 + rng.uniform(-0.7, 0.7) * 0.55) * env
            samples.append(s * 0.62)
    elif kind == "tv_power_on":
        dur = 0.34
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.exp(-t * 8.0)
            thump = math.sin(2.0 * math.pi * (145.0 - 90.0 * (t / dur)) * t) * math.exp(-t * 16.0)
            degauss = math.sin(2.0 * math.pi * (1800.0 - 1100.0 * (t / dur)) * t) * 0.16 * env
            samples.append((thump * 0.75 + degauss) * 0.68)
    elif kind == "tv_static_tune":
        dur = 1.25
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.sin(min(1.0, t / dur) * math.pi)
            noise = rng.uniform(-0.46, 0.46)
            sweep = 360.0 + 780.0 * (t / dur)
            tone = math.sin(2.0 * math.pi * sweep * t) * 0.22
            samples.append((noise * 0.65 + tone) * env * 0.42)
    elif kind == "tv_signal_lock":
        dur = 0.55
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.exp(-t * 6.0)
            f = 523.25 if t < 0.09 else (659.25 if t < 0.18 else 1046.5)
            samples.append((math.sin(2.0 * math.pi * f * t) + 0.25 * math.sin(2.0 * math.pi * f * 2 * t)) * env * 0.42)
    elif kind == "om_nom_happy":
        # 3 bouncy formant-swept munch bites + crunch + rising gulp + celesta ding
        dur = 0.95
        samples = [0.0] * int(SR * dur)
        for idx, (st, f0) in enumerate(((0.0, 290.0), (0.17, 330.0), (0.34, 375.0))):
            b0 = int(st * SR)
            for k in range(int(0.14 * SR)):
                if b0 + k >= len(samples):
                    break
                lt = k / SR
                env = math.sin(min(1.0, lt / 0.14) * math.pi) ** 1.15
                freq = f0 * (1.0 + 0.45 * math.sin(lt / 0.14 * math.pi))
                munch = math.sin(2.0 * math.pi * freq * lt) * 0.48 + math.sin(2.0 * math.pi * freq * 2.0 * lt) * 0.18
                crunch = rng.uniform(-0.35, 0.35) * math.exp(-lt * 42.0) * 0.42
                samples[b0 + k] += (munch + crunch) * env * 0.72
        # Rising gulp
        g0 = int(0.52 * SR)
        for k in range(int(0.15 * SR)):
            if g0 + k >= len(samples):
                break
            lt = k / SR
            env = math.exp(-lt * 10.0)
            fg = 220.0 + 460.0 * (lt / 0.15)
            samples[g0 + k] += math.sin(2.0 * math.pi * fg * lt) * env * 0.44
        # Celesta ding
        d0 = int(0.64 * SR)
        for k in range(int(0.30 * SR)):
            if d0 + k >= len(samples):
                break
            lt = k / SR
            env = math.exp(-lt * 9.5)
            samples[d0 + k] += (math.sin(2.0 * math.pi * 1046.5 * lt) + 0.3 * math.sin(2.0 * math.pi * 1567.98 * lt)) * env * 0.38
    elif kind == "om_nom_sad":
        # 2 slow muffled nibbles + descending wah/trombone sigh
        dur = 1.05
        samples = [0.0] * int(SR * dur)
        for st, f0 in ((0.0, 210.0), (0.24, 185.0)):
            b0 = int(st * SR)
            for k in range(int(0.17 * SR)):
                if b0 + k >= len(samples):
                    break
                lt = k / SR
                env = math.sin(min(1.0, lt / 0.17) * math.pi) ** 1.3
                freq = f0 * (1.0 - 0.18 * (lt / 0.17))
                nib = math.sin(2.0 * math.pi * freq * lt) * 0.42
                samples[b0 + k] += nib * env * 0.65
        s0 = int(0.45 * SR)
        for k in range(int(0.58 * SR)):
            if s0 + k >= len(samples):
                break
            lt = k / SR
            u = lt / 0.58
            env = math.sin(min(1.0, u * 3.0) * math.pi * 0.5) * math.exp(-lt * 2.2)
            fs = 260.0 - 125.0 * u
            tone = math.sin(2.0 * math.pi * fs * lt) * 0.34 + math.sin(2.0 * math.pi * fs * 2.0 * lt) * 0.16
            samples[s0 + k] += tone * env * 0.58
    elif kind == "pop":
        dur = 0.14
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.exp(-t * 24.0)
            f = 420.0 + 520.0 * (t / dur)
            samples.append(math.sin(2.0 * math.pi * f * t) * env * 0.42)
    else:
        samples = [0.0] * int(SR * 0.1)

    with wave.open(str(out), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        pcm = bytearray()
        for s in samples:
            val = max(-32767, min(32767, int(max(-0.98, min(0.98, s)) * 32767)))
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
        return 6.0


def mux_with_audio(
    raw_webm: pathlib.Path,
    out_webm: pathlib.Path,
    music_rel: str,
    cues: list[tuple[float, str, float]],
    tmp_dir: pathlib.Path,
    music_vol: float = 0.24,
) -> None:
    dur = probe_duration(raw_webm)
    music_path = ASSETS / music_rel
    inputs: list[str] = ["-i", str(raw_webm), "-stream_loop", "-1", "-i", str(music_path)]
    filters: list[str] = [
        f"[1:a]atrim=0:{dur:.3f},asetpts=PTS-STARTPTS,volume={music_vol:.2f},afade=t=in:st=0:d=0.3,afade=t=out:st={max(0.1, dur - 0.7):.3f}:d=0.7[m0]"
    ]
    mix_labels: list[str] = ["[m0]"]

    idx = 2
    for offset, spec, gain in cues:
        if offset >= dur - 0.05:
            continue
        cpath = _make_cue_wav(spec.split(":", 1)[1], tmp_dir) if spec.startswith("cue:") else ASSETS / spec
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

    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        *inputs,
        "-filter_complex", ";".join(filters),
        "-map", "0:v:0",
        "-map", "[aout]",
        "-c:v", "copy",
        "-c:a", "libopus",
        "-b:a", "128k",
        "-t", f"{dur:.3f}",
        str(out_webm),
    ]
    subprocess.run(cmd, check=True)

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
    music_vol: float = 0.24,
) -> None:
    vid = page.video
    ctx.close()
    assert vid is not None, f"No video recorded for {dest_name}"
    raw_path = pathlib.Path(vid.path())
    assert raw_path.exists(), f"Missing recorded raw video: {raw_path}"
    mux_with_audio(raw_path, ART / dest_name, music_rel, cues, tmp_dir, music_vol=music_vol)


def main() -> int:
    ART.mkdir(parents=True, exist_ok=True)
    (ROOT / "data").mkdir(exist_ok=True)
    if SAVE_FILE.exists():
        SAVE_FILE.unlink()

    port = find_free_port()
    base = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen(
        [str(SERVER_BIN), str(port)],
        cwd=str(ROOT),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix="tvslop_v88_vid_"))

    try:
        wait_server(base)
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)

            # ------------------------------------------------------------------
            # VIDEO 1: Opus 5800ms 2-layer parallax perspective intro + hub settle
            # ------------------------------------------------------------------
            r_hub, p_hub = make_room(base, 4, "en")
            ctx1 = browser.new_context(
                viewport={"width": 1280, "height": 720},
                record_video_dir=str(tmp_dir / "v1"),
                record_video_size={"width": 1280, "height": 720},
            )
            pg1 = ctx1.new_page()
            t0 = time.monotonic()
            pg1.goto(f"{base}/tv?room={r_hub}&intro=1", wait_until="domcontentloaded")
            pg1.wait_for_selector("#tv-boot-overlay svg.tv-intro-svg", timeout=8000)
            intro_t0 = time.monotonic()
            intro_start = intro_t0 - t0

            def wait_beat(target_s: float) -> None:
                rem = target_s - (time.monotonic() - intro_t0)
                if rem > 0:
                    pg1.wait_for_timeout(int(rem * 1000))

            wait_beat(0.85)
            pg1.screenshot(path=str(ART / "v88_intro_beat1.png"))
            wait_beat(1.80)
            pg1.screenshot(path=str(ART / "v88_intro_beat2.png"))
            wait_beat(3.15)
            pg1.screenshot(path=str(ART / "v88_intro_beat3.png"))
            wait_beat(4.40)
            pg1.screenshot(path=str(ART / "v88_intro_beat4.png"))
            pg1.wait_for_function("() => !document.getElementById('tv-boot-overlay')", timeout=7000)
            pg1.wait_for_timeout(1200)
            pg1.screenshot(path=str(ART / "v88_hub_clean_chrome.png"))
            cues1 = [
                (intro_start + 1.62, "cue:remote_click", 1.0),
                (intro_start + 2.35, "cue:tv_power_on", 0.9),
                (intro_start + 2.45, "cue:tv_static_tune", 0.72),
                (intro_start + 3.85, "cue:tv_signal_lock", 0.9),
            ]
            finalize_video(pg1, ctx1, "v88_video_01_opus_perspective_intro.webm", "music/lobby_lounge.mp3", cues1, tmp_dir, music_vol=0.22)

            # ------------------------------------------------------------------
            # VIDEO 2: Quip Clash & Bluffalo TV reveals with Om Nom Nom chomps,
            # backgroundless topbar & buttonless bottom avatars w/ black plates
            # ------------------------------------------------------------------
            r_qc, p_qc = make_room(base, 4, "en")
            act(base, r_qc, p_qc[0]["id"], p_qc[0]["token"], "select_game", {"game": "quip_clash"})
            act(base, r_qc, p_qc[0]["id"], p_qc[0]["token"], "start_game", {"game": "quip_clash"})
            for pl in p_qc:
                pv = get_state(base, r_qc, "player", pl["id"])["view"]
                for pr in pv.get("prompts", []):
                    ans = f"{pl['name']} brought toaster socks" if pr["slot"] % 2 == 0 else "Haunted microwave tax audit"
                    act(base, r_qc, pl["id"], pl["token"], "submit", {"slot": pr["slot"], "text": ans})
            for _ in range(10):
                if get_state(base, r_qc)["phase"] == "vote":
                    break
                act(base, r_qc, p_qc[0]["id"], p_qc[0]["token"], "skip_timer")
                time.sleep(0.08)
            st_qv = get_state(base, r_qc)
            opts_q = st_qv["view"].get("options", [])
            win_choice = opts_q[0]["id"] if opts_q else ""
            for pl in p_qc:
                pv = get_state(base, r_qc, "player", pl["id"])["view"]
                if pv.get("can_vote"):
                    act(base, r_qc, pl["id"], pl["token"], "vote", {"choice": win_choice})
            for _ in range(6):
                if get_state(base, r_qc)["phase"] == "reveal":
                    break
                act(base, r_qc, p_qc[0]["id"], p_qc[0]["token"], "skip_timer")
                time.sleep(0.08)

            ctx2 = browser.new_context(
                viewport={"width": 1280, "height": 720},
                record_video_dir=str(tmp_dir / "v2"),
                record_video_size={"width": 1280, "height": 720},
            )
            pg2 = ctx2.new_page()
            t2 = time.monotonic()
            pg2.goto(f"{base}/tv?room={r_qc}", wait_until="domcontentloaded")
            pg2.wait_for_selector(".reveal-chomp-row", timeout=9000)
            qc_cue_t = time.monotonic() - t2
            pg2.wait_for_timeout(1450)
            pg2.screenshot(path=str(ART / "v88_quip_reveal_chomp.png"))
            pg2.wait_for_timeout(1350)

            # Transition the SAME room/tab into Bluffalo reveal smoothly (zero reload race!)
            act(base, r_qc, p_qc[0]["id"], p_qc[0]["token"], "back_to_lobby")
            act(base, r_qc, p_qc[0]["id"], p_qc[0]["token"], "select_game", {"game": "bluffalo"})
            act(base, r_qc, p_qc[0]["id"], p_qc[0]["token"], "start_game", {"game": "bluffalo"})
            for _ in range(10):
                st_tmp = get_state(base, r_qc)
                if st_tmp["game_id"] == "bluffalo" and st_tmp["phase"] == "write":
                    break
                time.sleep(0.08)
            lies = ["Rubber duck taxes", "Secret raccoon council", "Illegal polka solos", "Ghost toaster union"]
            for i, pl in enumerate(p_qc):
                act(base, r_qc, pl["id"], pl["token"], "submit", {"text": lies[i % len(lies)]})
            for _ in range(10):
                if get_state(base, r_qc)["phase"] == "vote":
                    break
                act(base, r_qc, p_qc[0]["id"], p_qc[0]["token"], "skip_timer")
                time.sleep(0.08)
            st_bv = get_state(base, r_qc)
            bf_opts = st_bv["view"].get("options", [])
            p1_lie = next((o["id"] for o in bf_opts if not o.get("is_truth")), bf_opts[0]["id"] if bf_opts else "")
            for pl in p_qc:
                pv = get_state(base, r_qc, "player", pl["id"])["view"]
                cand = [o["id"] for o in pv.get("options", []) if o["id"] != pv.get("my_entry_id")]
                if cand:
                    pick = p1_lie if p1_lie in cand else cand[0]
                    act(base, r_qc, pl["id"], pl["token"], "vote", {"choice": pick})
            for _ in range(8):
                ph_bf = get_state(base, r_qc)["phase"]
                if ph_bf == "reveal":
                    break
                act(base, r_qc, p_qc[0]["id"], p_qc[0]["token"], "skip_timer")
                time.sleep(0.1)
            print(f"[v88] Bluffalo ready phase={get_state(base, r_qc)['phase']}")

            bf_nav_t = time.monotonic() - t2
            pg2.wait_for_function("() => document.body.dataset.game === 'bluffalo' && document.body.dataset.phase === 'reveal'", timeout=10000)
            pg2.wait_for_selector(".bf-tile .reveal-chomp-row", timeout=10000)
            pg2.wait_for_timeout(1500)
            pg2.screenshot(path=str(ART / "v88_bluffalo_reveal_chomp.png"))
            pg2.wait_for_timeout(1500)

            cues2 = [
                (qc_cue_t + 0.25, "cue:om_nom_happy", 0.92),
                (qc_cue_t + 1.05, "cue:om_nom_sad", 0.85),
                (bf_nav_t + 0.55, "cue:om_nom_happy", 0.88),
                (bf_nav_t + 1.40, "cue:om_nom_sad", 0.82),
            ]
            finalize_video(pg2, ctx2, "v88_video_02_chomp_reveals_and_chrome.webm", "music/comedy_showdown.mp3", cues2, tmp_dir, music_vol=0.18)

            # ------------------------------------------------------------------
            # VIDEO 3: Phone CRT loader, Join w/ monochrome globe, VIP remote,
            # and 2P Quip Clash
            # ------------------------------------------------------------------
            r_m, p_m = make_room(base, 2, "en")
            ctx3 = browser.new_context(
                viewport={"width": 390, "height": 844},
                record_video_dir=str(tmp_dir / "v3"),
                record_video_size={"width": 390, "height": 844},
            )
            pg3 = ctx3.new_page()
            t3 = time.monotonic()
            pg3.goto(f"{base}/?room={r_m}", wait_until="domcontentloaded")
            pg3.wait_for_selector("#join-btn", timeout=8000)
            pg3.wait_for_timeout(900)
            pg3.screenshot(path=str(ART / "v88_phone_join_clean.png"))
            join_cue = time.monotonic() - t3

            # Swap into VIP session & capture remote carousel + 2P Quip Clash write
            pg3.evaluate(f"sessionStorage.setItem('partyPackBend.session', {json.dumps(json.dumps({'room': r_m, 'player_id': p_m[0]['id'], 'token': p_m[0]['token'], 'name': p_m[0]['name']}))});")
            pg3.goto(f"{base}/?room={r_m}", wait_until="domcontentloaded")
            pg3.wait_for_selector("#vip-channel-strip", timeout=8000)
            pg3.wait_for_timeout(900)
            pg3.click("#vip-chan-next")
            pg3.wait_for_timeout(700)
            act(base, r_m, p_m[0]["id"], p_m[0]["token"], "select_game", {"game": "quip_clash"})
            act(base, r_m, p_m[0]["id"], p_m[0]["token"], "start_game", {"game": "quip_clash"})
            pg3.wait_for_selector("#qc-in-0", timeout=8000)
            pg3.wait_for_timeout(500)
            pg3.fill("#qc-in-0", "Zero emojis allowed")
            pg3.click("button[type='submit']")
            pg3.wait_for_selector("#qc-in-1", timeout=8000)
            pg3.wait_for_timeout(1200)
            cues3 = [
                (join_cue, "cue:pop", 0.68),
                (join_cue + 1.8, "cue:remote_click", 0.72),
                (join_cue + 3.2, "cue:om_nom_happy", 0.62),
            ]
            finalize_video(pg3, ctx3, "v88_video_03_phone_monochrome_ui.webm", "music/lobby_lounge.mp3", cues3, tmp_dir, music_vol=0.20)

            browser.close()

        print("ALL_V88_SHOWCASE_VIDEOS_AND_STILLS_OK")
        return 0
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=3)
        shutil.rmtree(tmp_dir, ignore_errors=True)
        if SAVE_FILE.exists():
            SAVE_FILE.unlink()


if __name__ == "__main__":
    sys.exit(main())
