#!/usr/bin/env python3
"""Records deterministic 24 FPS audio-enabled v9.1.0 showcase video (VP9 + Opus WebM):
  v91_video_01_comic_3d_intro.webm

Scrubs the full 7600ms Blender 4.0 + Three.js Comic-Textured 3D Toon cinematic intro
on /tv (SwiftShader WebGL), transitions onto the live TV Slop hub, and muxes
music/lobby_lounge.mp3 plus 19 exact frame-synced SFX cues.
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
ASSETS = ROOT / "web" / "assets"
SERVER_BIN = ROOT / "party-server"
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


def act(base: str, room: str, pid: str, tok: str, kind: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    return api_post(
        base,
        "/api/action",
        {"room": room, "player_id": pid, "token": tok, "kind": kind, "payload": payload or {}},
    )


def wait_server(base: str) -> None:
    for _ in range(60):
        try:
            urllib.request.urlopen(f"{base}/tv", timeout=2).read()
            return
        except Exception:
            time.sleep(0.15)
    raise RuntimeError("Server did not start")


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
    rng = random.Random(91)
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
        dur = 0.36
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.exp(-t * 7.5)
            f = 62.0 + 62.0 * min(1.0, t / 0.18)
            samples.append((math.sin(2.0 * math.pi * f * t) * 0.65 + math.sin(2.0 * math.pi * 920.0 * t) * 0.08) * env * 0.55)
    elif kind == "tv_static_tune":
        dur = 0.55
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.sin(min(1.0, t / dur) * math.pi)
            noise = rng.uniform(-0.42, 0.42)
            sweep = 360.0 + 720.0 * (t / dur)
            tone = math.sin(2.0 * math.pi * sweep * t) * 0.18
            samples.append((noise * 0.65 + tone) * env * 0.40)
    elif kind.startswith("tuning_blip_"):
        step = int(kind.split("_")[-1])
        midi = 72 + step * 2
        freq = 440.0 * (2.0 ** ((midi - 69) / 12.0))
        dur = 0.085
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.exp(-t * 28.0)
            samples.append((math.sin(2.0 * math.pi * freq * t) + 0.25 * math.sin(4.0 * math.pi * freq * t)) * env * 0.42)
    elif kind.startswith("tv_channel_zap_"):
        step = int(kind.split("_")[-1])
        dur = 0.07
        prev = 0.0
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.exp(-t * 50.0) * min(1.0, t / 0.002)
            raw_n = rng.uniform(-0.62, 0.62)
            lp = prev * 0.45 + raw_n * 0.55
            hp = raw_n - prev * 0.35
            prev = raw_n
            noise = (lp * 0.5 + hp * 0.5) * 0.58
            f0 = 880.0 + step * 95.0
            f1 = 1320.0 + step * 130.0
            phase = 2.0 * math.pi * (f0 * t + 0.5 * (f1 - f0) * (t * t) / dur)
            chirp = math.sin(phase) * 0.52
            samples.append((noise + chirp) * env * 0.60)
    elif kind == "tv_signal_lock":
        dur = 0.55
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.exp(-t * 6.0)
            f = 523.25 if t < 0.09 else (659.25 if t < 0.18 else 1046.5)
            samples.append((math.sin(2.0 * math.pi * f * t) + 0.25 * math.sin(2.0 * math.pi * f * 2 * t)) * env * 0.48)
    elif kind == "hero_leap_boing":
        dur = 0.28
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.exp(-t * 9.5)
            f = 190.0 + 350.0 * min(1.0, t / 0.15)
            samples.append(math.sin(2.0 * math.pi * f * t) * env * 0.48)
    elif kind == "tv_zoom_whoosh":
        dur = 0.65
        for i in range(int(SR * dur)):
            t = i / SR
            env = math.sin(min(1.0, t / dur) * math.pi)
            noise = rng.uniform(-0.35, 0.35)
            chord = (
                math.sin(2.0 * math.pi * 261.63 * t)
                + math.sin(2.0 * math.pi * 329.63 * t)
                + math.sin(2.0 * math.pi * 392.0 * t)
                + math.sin(2.0 * math.pi * 493.88 * t)
            ) * 0.08
            samples.append((noise * 0.42 + chord) * env * 0.62)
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
        return 9.1


def mux_with_audio(
    raw_webm: pathlib.Path,
    out_webm: pathlib.Path,
    music_rel: str,
    cues: list[tuple[float, str, float]],
    tmp_dir: pathlib.Path,
    music_vol: float = 0.20,
) -> None:
    dur = probe_duration(raw_webm)
    music_path = ASSETS / music_rel
    inputs: list[str] = ["-i", str(raw_webm), "-stream_loop", "-1", "-i", str(music_path)]
    # Momentary comedic dip (stingDuck) around 5.26s..5.40s right before TV SLOP locks!
    filters: list[str] = [
        f"[1:a]atrim=0:{dur:.3f},asetpts=PTS-STARTPTS,volume={music_vol:.2f},volume=enable='between(t,5.25,5.41)':volume=0.12,afade=t=in:st=0:d=0.3,afade=t=out:st={max(0.1, dur - 0.7):.3f}:d=0.7[m0]"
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
            ["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height", "-of", "json", str(out_webm)],
            text=True,
        )
    )
    streams = probe.get("streams", [])
    has_vid = any(s.get("codec_type") == "video" and s.get("codec_name") in {"vp8", "vp9"} for s in streams)
    has_opus = any(s.get("codec_type") == "audio" and s.get("codec_name") == "opus" for s in streams)
    assert has_vid and has_opus, f"ffprobe check failed for {out_webm.name}: {streams}"
    print(f"VERIFIED VIDEO+OPUS: {out_webm.name} ({out_webm.stat().st_size // 1024} KB, {dur:.2f}s, cues={len(mix_labels)-1}, streams={streams})")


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
    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix="tvslop_v91_vid_"))
    errors: list[str] = []

    try:
        wait_server(base)
        r_hub, _ = make_room(base, 4, "en")
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
            )
            ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            page = ctx.new_page()
            page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))
            page.on("console", lambda msg: errors.append(f"console.error: {msg.text}") if msg.type == "error" else None)

            page.goto(f"{base}/tv?room={r_hub}&intro=1&intro_scrub=1", wait_until="domcontentloaded")
            page.wait_for_function("() => window.__introReady === true", timeout=30000)

            frames_dir = tmp_dir / "frames"
            frames_dir.mkdir(parents=True, exist_ok=True)
            fps = 24
            intro_frames = 183  # 0..182 -> 0..7583ms
            for i in range(intro_frames):
                ms = min(7600.0, i * (1000.0 / fps))
                page.evaluate("(t) => window.__setIntroTime(t)", ms)
                page.screenshot(path=str(frames_dir / f"f_{i:04d}.png"))

            # Transition to live TV Slop hub and capture 36 frames (1.5s)
            page.click("#tv-intro-skip-btn", force=True)
            page.wait_for_function("() => !document.getElementById('tv-boot-overlay')", timeout=6000)
            page.wait_for_timeout(350)
            hub_base = frames_dir / f"f_{intro_frames:04d}.png"
            page.screenshot(path=str(hub_base))
            for k in range(1, 36):
                shutil.copyfile(hub_base, frames_dir / f"f_{intro_frames + k:04d}.png")

            ctx.close()
            browser.close()

            total_frames = intro_frames + 36
            raw_webm = tmp_dir / "raw_v91.webm"
            subprocess.run(
                [
                    "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                    "-framerate", str(fps),
                    "-i", str(frames_dir / "f_%04d.png"),
                    "-c:v", "libvpx-vp9",
                    "-deadline", "good",
                    "-cpu-used", "5",
                    "-crf", "26",
                    "-b:v", "0",
                    "-pix_fmt", "yuv420p",
                    str(raw_webm),
                ],
                check=True,
            )

            cues = [
                (1.55, "cue:intro_sigh", 0.90),
                (2.52, "cue:remote_click", 1.00),
                (3.15, "cue:tv_power_on", 0.92),
                (3.16, "cue:crt_degauss", 0.72),
                (3.30, "cue:tv_static_tune", 0.65),
                *[(3.62 + i * 0.075, f"cue:tuning_blip_{i}", 0.78) for i in range(5)],
                *[(4.05 + i * 0.225, f"cue:tv_channel_zap_{i}", 0.85) for i in range(6)],
                (5.40, "cue:tv_signal_lock", 0.98),
                (5.44, "cue:hero_leap_boing", 0.82),
                (6.56, "cue:tv_zoom_whoosh", 0.78),
            ]
            out_webm = ART / "v91_video_01_comic_3d_intro.webm"
            mux_with_audio(raw_webm, out_webm, "music/lobby_lounge.mp3", cues, tmp_dir, music_vol=0.20)
            print(f"FRAMES={total_frames} FPS={fps} ERRORS={len(errors)}")
            for e in errors:
                print("ERR:", e)
            assert len(errors) == 0, f"Browser errors: {errors}"
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        shutil.rmtree(tmp_dir, ignore_errors=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
