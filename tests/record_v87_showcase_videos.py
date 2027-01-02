#!/usr/bin/env python3
"""Records 3 audio-enabled v8.7.0 showcase videos (VP8 + Opus WebM) and
refreshed high-res PNG stills into the artifacts directory:

Videos (ffprobe-verified for BOTH video AND opus audio streams):
  1. v87_video_01_svg_intro_and_tuning.webm
  2. v87_video_02_phone_modern_ui_and_duet.webm
  3. v87_video_03_tv_borderless_animations.webm

Stills:
  - v87_intro_beat1_bored.png
  - v87_intro_beat3_static_signal.png
  - v87_intro_beat4_lock.png
  - v87_phone_tuner_boot.png
  - v87_phone_join_modern.png
  - v87_phone_maraton_cyan_btn.png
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
    rng = random.Random(87)
    samples: list[float] = []
    if kind == "remote_click":
        dur = 0.08
        n = int(SR * dur)
        for i in range(n):
            t = i / SR
            env = math.exp(-t * 95.0)
            s = (math.sin(2.0 * math.pi * 1650.0 * t) * 0.65 + rng.uniform(-0.7, 0.7) * 0.55) * env
            samples.append(s * 0.58)
    elif kind == "tv_static_tune":
        dur = 0.85
        n = int(SR * dur)
        for i in range(n):
            t = i / SR
            env = math.sin(min(1.0, t / dur) * math.pi)
            noise = rng.uniform(-0.48, 0.48)
            sweep = 360.0 + 780.0 * (t / dur)
            tone = math.sin(2.0 * math.pi * sweep * t) * 0.22
            samples.append((noise * 0.65 + tone) * env * 0.42)
    elif kind == "tv_signal_lock":
        dur = 0.52
        n = int(SR * dur)
        for i in range(n):
            t = i / SR
            env = math.exp(-t * 6.5)
            f = 523.25 if t < 0.09 else (659.25 if t < 0.18 else 1046.5)
            samples.append((math.sin(2.0 * math.pi * f * t) + 0.25 * math.sin(2.0 * math.pi * f * 2 * t)) * env * 0.36)
    elif kind == "pop":
        dur = 0.14
        n = int(SR * dur)
        for i in range(n):
            t = i / SR
            env = math.exp(-t * 24.0)
            f = 420.0 + 520.0 * (t / dur)
            samples.append(math.sin(2.0 * math.pi * f * t) * env * 0.42)
    elif kind == "zap":
        dur = 0.18
        n = int(SR * dur)
        for i in range(n):
            t = i / SR
            env = math.exp(-t * 22.0)
            f = 960.0 - 620.0 * (t / dur)
            samples.append((math.sin(2.0 * math.pi * f * t) + rng.uniform(-0.2, 0.2)) * env * 0.36)
    elif kind == "chime":
        dur = 0.38
        n = int(SR * dur)
        for i in range(n):
            t = i / SR
            env = math.exp(-t * 8.0)
            f = 660.0 if t < 0.1 else 990.0
            samples.append(math.sin(2.0 * math.pi * f * t) * env * 0.38)
    else:
        samples = [0.0] * int(SR * 0.1)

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
        return 6.0


def mux_with_audio(
    raw_webm: pathlib.Path,
    out_webm: pathlib.Path,
    music_rel: str,
    cues: list[tuple[float, str, float]],
    tmp_dir: pathlib.Path,
    music_vol: float = 0.26,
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
    music_vol: float = 0.26,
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
    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix="tvslop_v87_vid_"))

    try:
        wait_server(base)
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)

            # ------------------------------------------------------------------
            # VIDEO 1: Full 5.4s Perspective Comic-Doodle SVG Intro + Hub Tuning
            # ------------------------------------------------------------------
            v1_cues: list[tuple[float, str, float]] = []
            ctx1 = browser.new_context(
                viewport={"width": 1280, "height": 720},
                record_video_dir=str(tmp_dir / "v1"),
                record_video_size={"width": 1280, "height": 720},
            )
            pg1 = ctx1.new_page()
            t0 = time.monotonic()
            pg1.goto(f"{base}/tv?intro=1", wait_until="domcontentloaded")
            pg1.wait_for_selector("#tv-boot-overlay svg.tv-intro-svg", timeout=8000)
            intro_t = time.monotonic() - t0
            v1_cues.append((intro_t + 1.45, "cue:remote_click", 0.95))
            v1_cues.append((intro_t + 2.15, "cue:tv_static_tune", 0.9))
            v1_cues.append((intro_t + 3.55, "cue:tv_signal_lock", 0.95))

            # Beat 1 still (character bored + remote click moment)
            pg1.wait_for_timeout(1680)
            pg1.screenshot(path=str(ART / "v87_intro_beat1_bored.png"))

            # Beat 3 still (static snow & 5 rising signal bars)
            pg1.wait_for_timeout(1550)
            pg1.screenshot(path=str(ART / "v87_intro_beat3_static_signal.png"))

            # Beat 4 still (TV SLOP radial glow locked)
            pg1.wait_for_timeout(900)
            pg1.screenshot(path=str(ART / "v87_intro_beat4_lock.png"))

            # Let zoom finish into TV Slop hub
            pg1.wait_for_timeout(1850)
            # Channel flip demo
            pg1.evaluate("() => { if (typeof window.__replayTvIntro === 'function') window.__replayTvIntro(); }")
            c_replay = time.monotonic() - t0
            v1_cues.append((c_replay + 0.1, "cue:zap", 0.7))
            pg1.wait_for_timeout(1100)
            pg1.click("#tv-intro-skip-btn", force=True)
            v1_cues.append((time.monotonic() - t0, "cue:pop", 0.85))
            pg1.wait_for_timeout(1000)
            finalize_video(pg1, ctx1, "v87_video_01_svg_intro_and_tuning.webm", "music/lobby_lounge.mp3", v1_cues, tmp_dir, music_vol=0.22)

            # ------------------------------------------------------------------
            # VIDEO 2: Phone Signal Tuner + Modern 3-Tier UI + VIP Remote + 2P Duet
            # ------------------------------------------------------------------
            v2_cues: list[tuple[float, str, float]] = []
            ctx2 = browser.new_context(
                viewport={"width": 390, "height": 844},
                record_video_dir=str(tmp_dir / "v2"),
                record_video_size={"width": 390, "height": 844},
            )
            pg2 = ctx2.new_page()
            t0 = time.monotonic()
            # Briefly hold back app.js so the animated CRT signal-tuning boot loader shows cleanly in video + still
            pg2.route("**/app.js*", lambda route: route.abort())
            pg2.goto(f"{base}/", wait_until="domcontentloaded")
            pg2.wait_for_selector(".tuner-boot", timeout=5000)
            v2_cues.append((0.25, "cue:tv_static_tune", 0.72))
            pg2.wait_for_timeout(1300)
            pg2.screenshot(path=str(ART / "v87_phone_tuner_boot.png"))
            pg2.unroute("**/app.js*")
            pg2.goto(f"{base}/", wait_until="domcontentloaded")

            pg2.wait_for_selector("#join-btn", timeout=8000)
            v2_cues.append((time.monotonic() - t0, "cue:tv_signal_lock", 0.75))
            pg2.wait_for_timeout(650)
            pg2.screenshot(path=str(ART / "v87_phone_join_modern.png"))
            pg2.wait_for_timeout(650)

            # Join 2-player Duet room & showcase VIP remote + guest vote + Quip Clash Prompt 1/2 -> sent chip -> Prompt 2/2 -> vote
            r_duet, p_duet = make_room(base, count=2, lang="en", skip_tut=True)
            act(base, r_duet, p_duet[0]["id"], p_duet[0]["token"], "toggle_game_vote", {"open": True})
            pg2.evaluate(f"""() => {{
              sessionStorage.setItem('partyPackBend.session', JSON.stringify({json.dumps({
                'room': r_duet, 'player_id': p_duet[0]['id'], 'token': p_duet[0]['token'], 'name': p_duet[0]['name']
              })}));
            }}""")
            pg2.goto(f"{base}/?room={r_duet}", wait_until="domcontentloaded")
            pg2.wait_for_selector("#phone-start-btn", timeout=8000)
            v2_cues.append((time.monotonic() - t0, "cue:pop", 0.85))
            pg2.wait_for_timeout(1300)

            # Cycle channel once via VIP phone remote
            if pg2.locator("#vip-chan-next").count() > 0:
                pg2.click("#vip-chan-next")
                v2_cues.append((time.monotonic() - t0, "cue:zap", 0.8))
                pg2.wait_for_timeout(900)

            # Start 2P Quip Clash
            act(base, r_duet, p_duet[0]["id"], p_duet[0]["token"], "toggle_game_vote", {"open": False})
            act(base, r_duet, p_duet[0]["id"], p_duet[0]["token"], "select_game", {"game": "quip_clash"})
            act(base, r_duet, p_duet[0]["id"], p_duet[0]["token"], "start_game", {})
            pg2.wait_for_selector("#qc-in-0", timeout=8000)
            v2_cues.append((time.monotonic() - t0, "sfx/round_start.mp3", 0.8))
            pg2.wait_for_timeout(850)
            pg2.fill("#qc-in-0", "Taco Powered WiFi")
            pg2.wait_for_timeout(450)
            pg2.click("button[type='submit']")
            v2_cues.append((time.monotonic() - t0, "cue:chime", 0.88))
            pg2.wait_for_selector("#qc-in-1", timeout=8000)
            pg2.wait_for_timeout(950)
            pg2.fill("#qc-in-1", "Haunted Microwave")
            pg2.wait_for_timeout(400)
            pg2.click("button[type='submit']")
            v2_cues.append((time.monotonic() - t0, "cue:chime", 0.88))
            act(base, r_duet, p_duet[1]["id"], p_duet[1]["token"], "submit", {"slot": 0, "text": "Disco Flamingo"})
            act(base, r_duet, p_duet[1]["id"], p_duet[1]["token"], "submit", {"slot": 1, "text": "Spicy Horchata"})
            pg2.wait_for_selector(".options-stack button", timeout=8000)
            v2_cues.append((time.monotonic() - t0, "sfx/reveal_sting.mp3", 0.85))
            pg2.wait_for_timeout(1400)

            finalize_video(pg2, ctx2, "v87_video_02_phone_modern_ui_and_duet.webm", "music/lobby_lounge.mp3", v2_cues, tmp_dir, music_vol=0.22)

            # Separate clean still for Maratón cyan button fix (not in video 2 to keep duet clean)
            r_mar, p_mar = make_room(base, count=4, lang="es", skip_tut=True)
            act(base, r_mar, p_mar[0]["id"], p_mar[0]["token"], "select_game", {"game": "maraton"})
            act(base, r_mar, p_mar[0]["id"], p_mar[0]["token"], "start_game", {})
            st_mar = get_state(base, r_mar, "tv")
            active_id = str(st_mar.get("view", {}).get("active_pid", p_mar[0]["id"]))
            ap_mar = next((pl for pl in p_mar if pl["id"] == active_id), p_mar[0])
            act(base, r_mar, ap_mar["id"], ap_mar["token"], "pick_cat", {"cat": "mexico_latam", "level": 1})
            ctx_mar = browser.new_context(viewport={"width": 390, "height": 844})
            pg_mar = ctx_mar.new_page()
            pg_mar.add_init_script(
                "sessionStorage.setItem('tvSlop.introSeen', '1');"
                f"sessionStorage.setItem('partyPackBend.session', JSON.stringify({json.dumps({'room': r_mar, 'player_id': ap_mar['id'], 'token': ap_mar['token'], 'name': ap_mar['name']})}));"
            )
            pg_mar.goto(f"{base}/?room={r_mar}", wait_until="domcontentloaded")
            pg_mar.wait_for_selector(".maraton-btn-options", timeout=8000)
            pg_mar.wait_for_timeout(450)
            pg_mar.screenshot(path=str(ART / "v87_phone_maraton_cyan_btn.png"))
            ctx_mar.close()

            # ------------------------------------------------------------------
            # VIDEO 3: All-Borderless TV In-Game Stages & Staggered Animations
            # ------------------------------------------------------------------
            v3_cues: list[tuple[float, str, float]] = []
            ctx3 = browser.new_context(
                viewport={"width": 1280, "height": 720},
                record_video_dir=str(tmp_dir / "v3"),
                record_video_size={"width": 1280, "height": 720},
            )
            pg3 = ctx3.new_page()
            pg3.add_init_script("sessionStorage.setItem('tvSlop.introSeen', '1');")
            t0 = time.monotonic()

            # 3A: Quip Clash borderless vote -> reveal
            r_qc, p_qc = make_room(base, count=4, lang="en", skip_tut=True)
            act(base, r_qc, p_qc[0]["id"], p_qc[0]["token"], "select_game", {"game": "quip_clash"})
            act(base, r_qc, p_qc[0]["id"], p_qc[0]["token"], "start_game", {})
            pg3.goto(f"{base}/tv?room={r_qc}", wait_until="domcontentloaded")
            pg3.wait_for_timeout(600)
            st_qc = get_state(base, r_qc, "tv")
            for pl in p_qc:
                pst = get_state(base, r_qc, "player", pl["id"])
                if pst.get("phase") != "write":
                    break
                for pr in pst.get("view", {}).get("prompts", []):
                    act(base, r_qc, pl["id"], pl["token"], "submit", {"slot": pr["slot"], "text": f"Quip {pl['name']} s{pr['slot']}"})
            pg3.wait_for_function("() => document.body.dataset.phase === 'vote'", timeout=8000)
            v3_cues.append((time.monotonic() - t0, "cue:chime", 0.85))
            pg3.wait_for_timeout(1500)
            act(base, r_qc, p_qc[0]["id"], p_qc[0]["token"], "skip_timer", {})
            pg3.wait_for_function("() => document.body.dataset.phase === 'reveal'", timeout=8000)
            v3_cues.append((time.monotonic() - t0, "sfx/reveal_sting.mp3", 0.9))
            pg3.wait_for_timeout(1500)

            # 3B: Bluffalo borderless grid
            r_bf, p_bf = make_room(base, count=4, lang="en", skip_tut=True)
            act(base, r_bf, p_bf[0]["id"], p_bf[0]["token"], "select_game", {"game": "bluffalo"})
            act(base, r_bf, p_bf[0]["id"], p_bf[0]["token"], "start_game", {})
            for idx_p, pl in enumerate(p_bf):
                act(base, r_bf, pl["id"], pl["token"], "submit", {"text": ["cheese hats", "tiny hats", "disco hats", "soap hats"][idx_p]})
            pg3.goto(f"{base}/tv?room={r_bf}", wait_until="domcontentloaded")
            pg3.wait_for_function("() => document.body.dataset.phase === 'vote'", timeout=8000)
            v3_cues.append((time.monotonic() - t0, "cue:zap", 0.8))
            pg3.wait_for_timeout(1600)

            # 3C: Vibe Scale box-free dial
            r_vs, p_vs = make_room(base, count=4, lang="en", skip_tut=True)
            act(base, r_vs, p_vs[0]["id"], p_vs[0]["token"], "select_game", {"game": "vibe_scale"})
            act(base, r_vs, p_vs[0]["id"], p_vs[0]["token"], "start_game", {})
            for pl in p_vs:
                act(base, r_vs, pl["id"], pl["token"], "submit", {"text": "Mildly spicy Tuesday salsa", "drawing": ""})
            pg3.goto(f"{base}/tv?room={r_vs}", wait_until="domcontentloaded")
            pg3.wait_for_function("() => document.body.dataset.phase === 'guess'", timeout=8000)
            v3_cues.append((time.monotonic() - t0, "cue:pop", 0.8))
            pg3.wait_for_timeout(1600)

            # 3D: Maratón borderless track & Q&A
            pg3.goto(f"{base}/tv?room={r_mar}", wait_until="domcontentloaded")
            pg3.wait_for_function("() => document.body.dataset.game === 'maraton'", timeout=8000)
            v3_cues.append((time.monotonic() - t0, "sfx/round_start.mp3", 0.82))
            pg3.wait_for_timeout(1800)

            finalize_video(pg3, ctx3, "v87_video_03_tv_borderless_animations.webm", "music/lobby_lounge.mp3", v3_cues, tmp_dir, music_vol=0.24)
            browser.close()

        print("ALL_V87_VIDEOS_AND_STILLS_RECORDED")
        return 0
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            proc.kill()
        shutil.rmtree(tmp_dir, ignore_errors=True)
        if SAVE_FILE.exists():
            SAVE_FILE.unlink()


if __name__ == "__main__":
    sys.exit(main())
