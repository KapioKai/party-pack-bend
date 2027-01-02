#!/usr/bin/env python3
"""Records audio-enabled v9.2.0 studio-sampled OST showcase videos (VP9 + Opus WebM):
  1. v92_video_01_studio_ost_sampler.webm — Live TV tour across 7 scenes with real
     FluidSynth + MuseScore_General_Full.sf3 loops + broadcast stingers + OST pack cycling
  2. v92_video_02_intro_new_ost.webm — Fast -c:v copy remux of v91_video_01_comic_3d_intro.webm
     upgraded with web/music/lobby.mp3 + web/music/stings/tv_signal_lock.mp3 + intro Foley

Also extracts 2 inspection keyframes:
  - v92_frame_hub_ost_btn.png
  - v92_frame_quip_stage.png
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
import tempfile
import time
import urllib.request
import wave
from typing import Any

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
MUSIC_DIR = ROOT / "web" / "music"
STING_DIR = MUSIC_DIR / "stings"
SERVER_BIN = ROOT / "party-server"
ART = pathlib.Path(
    os.environ.get(
        "ARTIFACT_DIR",
        "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/eda21bc1-cab1-4a15-b5b2-8785d451a5f6",
    )
)

SR = 48000
FPS = 24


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
    for _ in range(80):
        try:
            urllib.request.urlopen(f"{base}/tv", timeout=2).read()
            return
        except Exception:
            time.sleep(0.15)
    raise RuntimeError("Server did not start")


def wait_phase(page, gid: str, phase: str, timeout: int = 8000) -> None:
    page.wait_for_function(
        "([g, p]) => document.body.dataset.game === g && document.body.dataset.phase === p",
        arg=[gid, phase],
        timeout=timeout,
    )


def make_room(base: str, count: int = 4, lang: str = "en") -> tuple[str, list[dict[str, str]]]:
    room = api_post(base, "/api/room/create", {})["room_code"]
    names = ["Luna", "Mateo", "Sofia", "Diego"]
    ps = []
    for i in range(count):
        nm = names[i] if i < len(names) else f"P{i+1}"
        j = api_post(base, "/api/room/join", {"room": room, "name": nm, "avatar": i % 12})
        ps.append({"id": j["player_id"], "token": j["token"], "name": nm})
    act(base, room, ps[0]["id"], ps[0]["token"], "set_lang", {"lang": lang})
    act(base, room, ps[0]["id"], ps[0]["token"], "set_room_config", {"skip_tutorials": True})
    return room, ps


def _make_cue_wav(kind: str, tmp_dir: pathlib.Path) -> pathlib.Path:
    safe_name = kind.replace(":", "_")
    out = tmp_dir / f"cue_{safe_name}.wav"
    if out.exists():
        return out
    rng = random.Random(92)
    samples: list[float] = []

    if kind == "intro_sigh":
        dur = 0.42
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.sin(min(1.0, t / dur) * math.pi)
            noise = rng.uniform(-0.32, 0.32) * (1.0 - 0.5 * (t / dur))
            tone = math.sin(2.0 * math.pi * (270.0 - 90.0 * (t / dur)) * t) * 0.14
            samples.append((noise + tone) * env * 0.55)
    elif kind == "remote_click":
        dur = 0.08
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.exp(-t * 95.0)
            s = (math.sin(2.0 * math.pi * 1650.0 * t) * 0.65 + rng.uniform(-0.7, 0.7) * 0.55) * env
            samples.append(s * 0.66)
    elif kind == "tv_power_on":
        dur = 0.34
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.exp(-t * 8.0)
            thump = math.sin(2.0 * math.pi * (145.0 - 90.0 * (t / dur)) * t) * math.exp(-t * 16.0)
            degauss = math.sin(2.0 * math.pi * (1800.0 - 1100.0 * (t / dur)) * t) * 0.16 * env
            samples.append((thump * 0.75 + degauss) * 0.70)
    elif kind == "crt_degauss":
        dur = 0.38
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.exp(-t * 7.5)
            hum = math.sin(2.0 * math.pi * (62.0 + 48.0 * min(1.0, t / 0.15)) * t) * 0.65
            ping = math.sin(2.0 * math.pi * (1180.0 - 360.0 * (t / dur)) * t) * 0.12
            samples.append((hum + ping) * env * 0.55)
    elif kind == "tv_static_tune":
        dur = 0.42
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.sin(min(1.0, t / dur) * math.pi)
            noise = rng.uniform(-0.45, 0.45) * 0.55
            sweep = math.sin(2.0 * math.pi * (220.0 + 300.0 * (t / dur)) * t) * 0.16
            samples.append((noise + sweep) * env * 0.5)
    elif kind.startswith("tuning_blip_"):
        idx = int(kind.split("_")[-1])
        freq = 523.25 * (2.0 ** ((idx * 2) / 12.0))
        dur = 0.085
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.exp(-t * 36.0)
            samples.append(math.sin(2.0 * math.pi * freq * t) * env * 0.35)
    elif kind.startswith("tv_channel_zap_"):
        idx = int(kind.split("_")[-1])
        freq = 880.0 + idx * 95.0
        dur = 0.075
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.exp(-t * 38.0)
            zap = math.sin(2.0 * math.pi * (freq + 420.0 * (t / dur)) * t) * 0.42
            noise = rng.uniform(-0.5, 0.5) * 0.35
            samples.append((zap + noise) * env * 0.55)
    elif kind == "hero_leap_boing":
        dur = 0.28
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.exp(-t * 8.5)
            f = 190.0 + 350.0 * min(1.0, t / 0.15)
            samples.append(math.sin(2.0 * math.pi * f * t) * env * 0.45)
    elif kind == "tv_zoom_whoosh":
        dur = 0.65
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.sin(min(1.0, t / dur) * math.pi)
            noise = rng.uniform(-0.5, 0.5) * 0.45
            tone = math.sin(2.0 * math.pi * (280.0 + 340.0 * (t / dur)) * t) * 0.12
            samples.append((noise + tone) * env * 0.55)
    else:
        dur = 0.06
        for i in range(int(SR * dur)):
            t = i / SR
            samples.append(math.sin(2.0 * math.pi * 660.0 * t) * math.exp(-t * 40.0) * 0.3)

    with wave.open(str(out), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        pcm = bytearray()
        for s in samples:
            v = max(-32767, min(32767, int(s * 32767)))
            pcm.extend(struct.pack("<h", v))
        wf.writeframes(bytes(pcm))
    return out


def probe_video_and_volume(path: pathlib.Path) -> tuple[float, float, list[dict[str, Any]]]:
    probe = json.loads(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type,codec_name,width,height", "-of", "json", str(path)],
            text=True,
        )
    )
    dur = float(probe["format"]["duration"])
    streams = probe.get("streams", [])
    has_vid = any(s.get("codec_type") == "video" and s.get("codec_name") in {"vp8", "vp9"} for s in streams)
    has_opus = any(s.get("codec_type") == "audio" and s.get("codec_name") == "opus" for s in streams)
    assert has_vid and has_opus, f"ffprobe missing vp9/opus in {path.name}: {streams}"
    vd = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    mean_db = -99.0
    for line in vd.stderr.splitlines():
        if "mean_volume:" in line:
            mean_db = float(line.split("mean_volume:")[1].split("dB")[0].strip())
    assert mean_db > -24.0, f"{path.name} audio too quiet: mean={mean_db} dB"
    print(f"VERIFIED VIDEO+OPUS: {path.name} ({path.stat().st_size // 1024} KB, {dur:.2f}s, mean={mean_db:.1f} dB, streams={streams})")
    return dur, mean_db, streams


def build_remux_intro(tmp_dir: pathlib.Path) -> pathlib.Path:
    src_vid = ART / "v91_video_01_comic_3d_intro.webm"
    out_vid = ART / "v92_video_02_intro_new_ost.webm"
    assert src_vid.is_file(), f"Missing source intro video: {src_vid}"

    dur = float(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(src_vid)],
            text=True,
        ).strip()
    )
    inputs = [
        "-i", str(src_vid),
        "-stream_loop", "-1", "-i", str(MUSIC_DIR / "lobby.mp3"),
        "-i", str(STING_DIR / "tv_signal_lock.mp3"),
    ]
    filters = [
        f"[1:a]aresample={SR},atrim=0:{dur:.3f},asetpts=PTS-STARTPTS,volume=0.52,"
        f"volume=enable='between(t,5.30,6.65)':volume=0.22,afade=t=in:st=0:d=0.25,"
        f"afade=t=out:st={max(0.1, dur - 0.6):.3f}:d=0.6[bed]",
        f"[2:a]aresample={SR},volume=0.95,adelay=5400|5400[lock]",
    ]
    mix_labels = ["[bed]", "[lock]"]

    cues = [
        (1.55, "intro_sigh", 0.78),
        (2.52, "remote_click", 0.90),
        (3.15, "tv_power_on", 0.85),
        (3.16, "crt_degauss", 0.60),
        (3.30, "tv_static_tune", 0.55),
        *[(3.62 + i * 0.075, f"tuning_blip_{i}", 0.65) for i in range(5)],
        *[(4.05 + i * 0.225, f"tv_channel_zap_{i}", 0.72) for i in range(6)],
        (5.44, "hero_leap_boing", 0.72),
        (6.56, "tv_zoom_whoosh", 0.70),
    ]
    idx = 3
    for offset, cue_name, gain in cues:
        if offset >= dur - 0.05:
            continue
        wav_path = _make_cue_wav(cue_name, tmp_dir)
        delay_ms = max(0, int(offset * 1000))
        inputs.extend(["-i", str(wav_path)])
        filters.append(f"[{idx}:a]aresample={SR},volume={gain:.2f},adelay={delay_ms}|{delay_ms}[c{idx}]")
        mix_labels.append(f"[c{idx}]")
        idx += 1

    filters.append(f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=first:dropout_transition=2:normalize=0,alimiter=limit=0.92[aout]")
    subprocess.run(
        [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            *inputs,
            "-filter_complex", ";".join(filters),
            "-map", "0:v:0",
            "-map", "[aout]",
            "-c:v", "copy",
            "-c:a", "libopus",
            "-b:a", "128k",
            "-t", f"{dur:.3f}",
            str(out_vid),
        ],
        check=True,
    )
    probe_video_and_volume(out_vid)
    return out_vid


def record_scene_frames(page, frames_dir: pathlib.Path, start_idx: int, count: int, step_ms: int = 120) -> int:
    # 6 real animated snapshots per 4s scene (16x frame repeat -> 24fps) keeps SwiftShader runs fast
    repeats = 16
    n_snaps = max(1, count // repeats)
    idx = start_idx
    for s in range(n_snaps):
        p = frames_dir / f"f_{idx:04d}.png"
        page.screenshot(path=str(p))
        for r in range(1, repeats):
            if idx + r < start_idx + count:
                shutil.copyfile(p, frames_dir / f"f_{idx + r:04d}.png")
        idx += repeats
        if s < n_snaps - 1:
            page.wait_for_timeout(step_ms)
    return start_idx + count


def build_sampler_video(tmp_dir: pathlib.Path) -> pathlib.Path:
    out_vid = ART / "v92_video_01_studio_ost_sampler.webm"
    port = find_free_port()
    base = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen(
        [str(SERVER_BIN), str(port)],
        cwd=str(ROOT),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    errors: list[str] = []
    frames_dir = tmp_dir / "sampler_frames"
    frames_dir.mkdir(parents=True, exist_ok=True)
    scene_frames = 96  # 4.0s per scene at 24 fps -> 7 scenes = 28.0s

    try:
        wait_server(base)
        room, ps = make_room(base, 4, "en")
        vip = ps[0]
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
            )
            ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            page = ctx.new_page()
            page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))
            page.on("console", lambda msg: errors.append(f"console.error: {msg.text}") if msg.type == "error" else None)

            page.goto(f"{base}/tv?room={room}&skip_intro=1", wait_until="domcontentloaded")
            page.wait_for_selector("#tv-lobby-music-pack-btn", timeout=25000)
            page.wait_for_timeout(500)

            # Verify 3-pack OST selector cycling (studio -> lyria -> synth -> studio) with ZERO errors/404s
            packs_seen = []
            for _ in range(4):
                st = page.evaluate("() => window.__partyAudio ? window.__partyAudio.getMusicStatus() : null")
                assert st is not None, "window.__partyAudio missing"
                packs_seen.append(st["pack"])
                page.click("#tv-lobby-music-pack-btn")
                page.wait_for_timeout(100)
            print(f"OST_PACK_CYCLE={packs_seen}", flush=True)
            assert packs_seen == ["studio", "lyria", "synth", "studio"], f"Unexpected OST pack cycle: {packs_seen}"

            # Reset back to studio (4 clicks landed on lyria -> 2 more clicks -> studio) and move mouse off hover
            page.click("#tv-lobby-music-pack-btn")
            page.click("#tv-lobby-music-pack-btn")
            page.mouse.move(12, 12)
            page.evaluate("() => document.activeElement && document.activeElement.blur && document.activeElement.blur()")
            page.wait_for_timeout(200)
            btn_txt = page.locator("#tv-lobby-music-pack-btn").inner_text()
            print(f"OST_BTN_LABEL={btn_txt!r}", flush=True)
            assert "Studio" in btn_txt, f"Expected Studio button label, got {btn_txt!r}"

            # Scene 1: Hub Lobby (0–4s)
            frame_idx = 0
            frame_hub = ART / "v92_frame_hub_ost_btn.png"
            page.screenshot(path=str(frame_hub))
            print("SCENE 1/7 Hub captured", flush=True)
            frame_idx = record_scene_frames(page, frames_dir, frame_idx, scene_frames, step_ms=100)

            # Scene 2: Quip Clash reveal (4–8s)
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "quip_clash"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            wait_phase(page, "quip_clash", "write")
            quips = ["A Wi-Fi router running on tacos", "My browser history singing opera", "Socks lost in 1998", "Haunted air fryer concert"]
            for i, pl in enumerate(ps):
                sv = get_state(base, room, "player", pl["id"])["view"]
                for pr in sv.get("prompts", []):
                    act(base, room, pl["id"], pl["token"], "submit", {"slot": pr["slot"], "text": quips[(i + pr["slot"]) % len(quips)]})
            wait_phase(page, "quip_clash", "vote")
            for pl in ps:
                sv = get_state(base, room, "player", pl["id"])["view"]
                if sv.get("can_vote") and sv.get("options"):
                    act(base, room, pl["id"], pl["token"], "vote", {"choice": sv["options"][0]["id"]})
            wait_phase(page, "quip_clash", "reveal")
            page.wait_for_timeout(900)
            frame_quip = ART / "v92_frame_quip_stage.png"
            page.screenshot(path=str(frame_quip))
            frame_idx = record_scene_frames(page, frames_dir, frame_idx, scene_frames, step_ms=165)

            # Scene 3: Bluffalo reveal (8–12s)
            act(base, room, vip["id"], vip["token"], "back_to_lobby", {})
            wait_phase(page, "lobby", "lobby")
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "bluffalo"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            wait_phase(page, "bluffalo", "write")
            lies = ["a soggy cheese wheel", "disco bowling", "three raccoons", "banana lawyers"]
            for i, pl in enumerate(ps):
                act(base, room, pl["id"], pl["token"], "submit", {"text": lies[i], "text2": "loudly"})
            wait_phase(page, "bluffalo", "vote")
            for i, pl in enumerate(ps):
                sv = get_state(base, room, "player", pl["id"])["view"]
                opts = [o for o in sv.get("options", []) if o["id"] != sv.get("my_entry_id")]
                if opts:
                    act(base, room, pl["id"], pl["token"], "vote", {"choice": opts[0 if i < 2 else -1]["id"]})
            wait_phase(page, "bluffalo", "reveal")
            page.wait_for_timeout(900)
            frame_idx = record_scene_frames(page, frames_dir, frame_idx, scene_frames, step_ms=165)

            # Scene 4: Doodle Duel vote/reveal (12–16s)
            act(base, room, vip["id"], vip["token"], "back_to_lobby", {})
            wait_phase(page, "lobby", "lobby")
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "doodle_duel"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            wait_phase(page, "doodle_duel", "draw_champ")
            drawing = json.dumps([
                {"c": "#ffd23f", "w": 18, "layer": "bg", "pts": [[90, 90], [180, 90], [180, 180], [90, 180], [90, 90]]},
                {"c": "#111827", "w": 5, "layer": "fg", "pts": [[95, 95], [175, 95], [175, 175], [95, 175], [95, 95]]},
                {"c": "#ef4444", "w": 6, "layer": "fg", "pts": [[115, 130], [155, 130]]},
            ])
            for i, pl in enumerate(ps):
                act(base, room, pl["id"], pl["token"], "submit", {"name": ["Captain Waffle", "Sir Bork", "Mega Taco", "Lord Sock"][i], "drawing": drawing})
            wait_phase(page, "doodle_duel", "draw_challenger")
            for i, pl in enumerate(ps):
                act(base, room, pl["id"], pl["token"], "submit", {"name": ["Toaster Fury", "Disco Llama", "Laser Goose", "Noodle Ninja"][i], "drawing": drawing})
            wait_phase(page, "doodle_duel", "vote")
            page.wait_for_timeout(850)
            frame_idx = record_scene_frames(page, frames_dir, frame_idx, scene_frames, step_ms=165)

            # Scene 5: Dream Deck vote (16–20s)
            act(base, room, vip["id"], vip["token"], "back_to_lobby", {})
            wait_phase(page, "lobby", "lobby")
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "dream_deck"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            wait_phase(page, "dream_deck", "clue")
            act(base, room, vip["id"], vip["token"], "submit_clue", {"card_idx": 0, "clue": "Clockwork tides under copper moons"})
            for pl in ps[1:]:
                act(base, room, pl["id"], pl["token"], "submit_decoy", {"card_idx": 0})
            wait_phase(page, "dream_deck", "vote")
            page.wait_for_timeout(900)
            frame_idx = record_scene_frames(page, frames_dir, frame_idx, scene_frames, step_ms=165)

            # Scene 6: Maratón Spanish Q&A (20–24s)
            act(base, room, vip["id"], vip["token"], "back_to_lobby", {})
            wait_phase(page, "lobby", "lobby")
            act(base, room, vip["id"], vip["token"], "set_lang", {"lang": "es"})
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "maraton"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            wait_phase(page, "maraton", "pick_cat")
            act(base, room, vip["id"], vip["token"], "pick_cat", {"cat": "mexico_latam", "level": 2})
            wait_phase(page, "maraton", "answer")
            page.wait_for_timeout(850)
            frame_idx = record_scene_frames(page, frames_dir, frame_idx, scene_frames, step_ms=165)

            # Scene 7: Podium / Gameover via fast skip_timer on Quip Clash (24–28s)
            act(base, room, vip["id"], vip["token"], "back_to_lobby", {})
            wait_phase(page, "lobby", "lobby")
            act(base, room, vip["id"], vip["token"], "set_lang", {"lang": "en"})
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "quip_clash"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            for _ in range(30):
                st = get_state(base, room, "tv")
                if st.get("phase") == "gameover":
                    break
                act(base, room, vip["id"], vip["token"], "skip_timer", {})
                time.sleep(0.08)
            wait_phase(page, "quip_clash", "gameover", timeout=8000)
            page.wait_for_timeout(900)
            frame_idx = record_scene_frames(page, frames_dir, frame_idx, scene_frames, step_ms=165)

            ctx.close()
            browser.close()

        # Encode video silently first
        raw_webm = tmp_dir / "sampler_raw.webm"
        subprocess.run(
            [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-framerate", str(FPS),
                "-i", str(frames_dir / "f_%04d.png"),
                "-c:v", "libvpx-vp9",
                "-deadline", "good",
                "-cpu-used", "6",
                "-crf", "28",
                "-b:v", "0",
                "-pix_fmt", "yuv420p",
                str(raw_webm),
            ],
            check=True,
        )

        # Build 28s mastered OST bed (7 x 4.0s exact slices + crossfades + real broadcast stingers)
        scenes = [
            ("lobby.mp3", 0.0, None, 0.0),
            ("quip_clash.mp3", 4.0, "quip_slam.mp3", 4.18),
            ("bluffalo.mp3", 8.0, "truth_choir.mp3", 8.20),
            ("doodle_duel.mp3", 12.0, "ko_bell.mp3", 12.22),
            ("dream_deck.mp3", 16.0, None, 0.0),
            ("maraton.mp3", 20.0, "ignorancia_trombone.mp3", 20.25),
            ("podium.mp3", 24.0, "podium_fanfare.mp3", 24.15),
        ]
        inputs = ["-i", str(raw_webm)]
        filters: list[str] = []
        mix_labels: list[str] = []
        idx = 1
        for mp3_name, start_s, sting_name, sting_s in scenes:
            inputs.extend(["-i", str(MUSIC_DIR / mp3_name)])
            delay_ms = int(start_s * 1000)
            vol = 0.68 if sting_name is None else 0.60
            filters.append(
                f"[{idx}:a]aresample={SR},atrim=0:4.35,asetpts=PTS-STARTPTS,"
                f"afade=t=in:st=0:d=0.35,afade=t=out:st=3.95:d=0.40,"
                f"volume={vol:.2f},adelay={delay_ms}|{delay_ms}[m{idx}]"
            )
            mix_labels.append(f"[m{idx}]")
            idx += 1
            if sting_name:
                inputs.extend(["-i", str(STING_DIR / sting_name)])
                sd = int(sting_s * 1000)
                filters.append(f"[{idx}:a]aresample={SR},volume=0.88,adelay={sd}|{sd}[s{idx}]")
                mix_labels.append(f"[s{idx}]")
                idx += 1

        filters.append(f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=longest:dropout_transition=2:normalize=0,alimiter=limit=0.92,atrim=0:28.0[aout]")
        subprocess.run(
            [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                *inputs,
                "-filter_complex", ";".join(filters),
                "-map", "0:v:0",
                "-map", "[aout]",
                "-c:v", "copy",
                "-c:a", "libopus",
                "-b:a", "128k",
                "-t", "28.0",
                str(out_vid),
            ],
            check=True,
        )
        probe_video_and_volume(out_vid)
        print(f"SAMPLER_FRAMES={frame_idx} ERRORS={len(errors)}", flush=True)
        for e in errors:
            print("ERR:", e, flush=True)
        assert len(errors) == 0, f"Browser errors during sampler: {errors}"
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
    return out_vid


def main() -> int:
    ART.mkdir(parents=True, exist_ok=True)
    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix="tvslop_v92_vid_"))
    try:
        remux_out = ART / "v92_video_02_intro_new_ost.webm"
        if remux_out.is_file() and remux_out.stat().st_size > 1_000_000:
            probe_video_and_volume(remux_out)
        else:
            build_remux_intro(tmp_dir)
        build_sampler_video(tmp_dir)
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
