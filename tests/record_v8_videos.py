#!/usr/bin/env python3
"""Records audio-enabled v8.0.0 gameplay showcase videos (.webm, VP8 + Opus)
and 6 high-res PNG stills into the artifacts directory:

Videos (every file ffprobe-verified for BOTH video AND opus audio streams):
  1. v8_video_01_new_cards_vip_remote_vote.webm
  2. v8_video_02_maraton_perspective_map_autosave.webm
  3. v8_video_03_vibe_scale_needle_fixed.webm

Stills:
  - v8_still_lobby_new_matte_cards.png
  - v8_still_lobby_game_vote_tv.png
  - v8_still_vip_phone_remote.png
  - v8_still_maraton_deboxed_track.png
  - v8_still_maraton_perspective_map.png
  - v8_still_vibe_needle_aligned.png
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
    names = ["Luna", "Mateo", "Sofia", "Diego", "Maya", "Leo", "Val", "Nico"]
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
    if kind == "hop":
        dur = 0.24
        n = int(SR * dur)
        for i in range(n):
            t = i / SR
            env = math.exp(-t * 14.0)
            f = 340.0 + 480.0 * math.sin((t / dur) * math.pi * 0.7)
            samples.append(math.sin(2.0 * math.pi * f * t) * env * 0.44)
    elif kind == "needle_lock":
        dur = 0.36
        n = int(SR * dur)
        for i in range(n):
            t = i / SR
            env = math.exp(-t * 9.0)
            f = 620.0 if t < 0.09 else 930.0
            samples.append(math.sin(2.0 * math.pi * f * t) * env * 0.38)
    elif kind == "vote_pop":
        dur = 0.20
        n = int(SR * dur)
        for i in range(n):
            t = i / SR
            env = math.exp(-t * 18.0)
            f = 500.0 + 380.0 * (t / dur)
            samples.append((math.sin(2.0 * math.pi * f * t) + 0.15 * rng.uniform(-0.2, 0.2)) * env * 0.40)
    else:
        samples = [0.0] * int(SR * 0.12)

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
) -> None:
    dur = probe_duration(raw_webm)
    music_path = ASSETS / music_rel
    inputs: list[str] = ["-i", str(raw_webm), "-stream_loop", "-1", "-i", str(music_path)]
    filters: list[str] = [f"[1:a]atrim=0:{dur:.3f},asetpts=PTS-STARTPTS,volume=0.28,afade=t=out:st={max(0.1, dur - 0.8):.3f}:d=0.8[m0]"]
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
    browser: Any,
    dest_name: str,
    music_rel: str,
    cues: list[tuple[float, str, float]],
    tmp_dir: pathlib.Path,
) -> None:
    vid = page.video
    ctx.close()
    browser.close()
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
    return {1, 2, 3}


def main() -> int:
    only = parse_only_arg(sys.argv[1:])
    ART.mkdir(parents=True, exist_ok=True)
    (ROOT / "data").mkdir(exist_ok=True)
    if SAVE_FILE.exists():
        SAVE_FILE.unlink()

    port = find_free_port()
    base = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen([str(SERVER_BIN), str(port)], cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix="ppb_v8_vids_"))
    try:
        wait_server(base)
        with sync_playwright() as p:
            def open_vid_browser() -> tuple[Any, Any, Any]:
                b = p.chromium.launch(headless=True, args=["--disable-dev-shm-usage"])
                c = b.new_context(viewport={"width": 1280, "height": 720}, record_video_dir=str(tmp_dir), record_video_size={"width": 1280, "height": 720})
                return b, c, c.new_page()

            # =================================================================
            # 1. All 12 new matte cards (ES mode, English titles) + VIP Remote + Game Vote
            # =================================================================
            if 1 in only:
                r1, ps1 = make_room(base, 4, "es")
                b1, ctx1, pg1 = open_vid_browser()
                t0 = time.monotonic()
                cues1: list[tuple[float, str, float]] = [(0.2, "sfx/player_join.mp3", 0.55)]
                pg1.goto(f"{base}/tv?room={r1}", wait_until="domcontentloaded")
                pg1.wait_for_selector(".shelf-rail", timeout=10000)
                pg1.wait_for_function("() => { const imgs = [...document.querySelectorAll('img.game-card-art')]; return imgs.length === 12 && imgs.every(i => i.complete && i.naturalWidth > 0); }", timeout=10000)
                pg1.wait_for_timeout(1200)
                pg1.screenshot(path=str(ART / "v8_still_lobby_shelf_logos.png"))

                # VIP remote switches to Wii Channels + opens QR drawer + previews Vibe Scale
                cues1.append((time.monotonic() - t0, "sfx/button_pop.mp3", 0.6))
                act(base, r1, ps1[0]["id"], ps1[0]["token"], "lobby_remote", {"view": "wii"})
                pg1.wait_for_selector(".wii-channels-grid", timeout=6000)
                pg1.wait_for_timeout(1000)
                pg1.screenshot(path=str(ART / "v8_still_lobby_new_matte_cards.png"))

                cues1.append((time.monotonic() - t0, "sfx/button_pop.mp3", 0.55))
                act(base, r1, ps1[0]["id"], ps1[0]["token"], "lobby_remote", {"drawer": "open"})
                pg1.wait_for_timeout(850)
                cues1.append((time.monotonic() - t0, "sfx/button_pop.mp3", 0.6))
                act(base, r1, ps1[0]["id"], ps1[0]["token"], "lobby_remote", {"preview_game": "vibe_scale"})
                pg1.wait_for_selector("#wii-channel-modal[open]", timeout=6000)
                pg1.wait_for_timeout(900)
                # Return to Carousel with drawer closed before opening voting
                act(base, r1, ps1[0]["id"], ps1[0]["token"], "lobby_remote", {"view": "shelf", "preview_game": "", "drawer": "closed"})
                pg1.wait_for_selector(".shelf-rail", timeout=6000)
                pg1.wait_for_timeout(900)

                # VIP opens Game Vote -> TV auto-switches to 4x3 Channels Vote Board -> guests vote!
                cues1.append((time.monotonic() - t0, "sfx/round_start.mp3", 0.55))
                act(base, r1, ps1[0]["id"], ps1[0]["token"], "toggle_game_vote", {"open": True})
                pg1.wait_for_selector(".wii-channels-grid", timeout=6000)
                pg1.wait_for_selector(".lobby-vote-banner", timeout=6000)
                pg1.wait_for_timeout(600)
                cues1.append((time.monotonic() - t0, "cue:vote_pop", 0.6))
                act(base, r1, ps1[1]["id"], ps1[1]["token"], "vote_game", {"game": "doodle_duel"})
                pg1.wait_for_timeout(550)
                cues1.append((time.monotonic() - t0, "cue:vote_pop", 0.6))
                act(base, r1, ps1[2]["id"], ps1[2]["token"], "vote_game", {"game": "flea_market"})
                pg1.wait_for_timeout(550)
                cues1.append((time.monotonic() - t0, "sfx/vote_ding.mp3", 0.65))
                act(base, r1, ps1[3]["id"], ps1[3]["token"], "vote_game", {"game": "doodle_duel"})
                pg1.wait_for_selector(".game-card.is-vote-leader[data-game-id='doodle_duel']", timeout=6000)
                pg1.wait_for_timeout(1400)
                pg1.screenshot(path=str(ART / "v8_still_lobby_game_vote_tv.png"))
                pg1.wait_for_timeout(600)
                finalize_video(pg1, ctx1, b1, "v8_video_01_new_cards_vip_remote_vote.webm", "music/lobby_lounge.mp3", cues1, tmp_dir)

                # Crisp mobile 390x844 VIP Phone Remote still
                bm = p.chromium.launch(headless=True, args=["--disable-dev-shm-usage"])
                cm = bm.new_context(viewport={"width": 390, "height": 844})
                pm = cm.new_page()
                pm.add_init_script(f"sessionStorage.setItem('partyPackBend.session', {json.dumps(json.dumps({'room':r1,'player_id':ps1[0]['id'],'token':ps1[0]['token'],'name':ps1[0]['name']}))});")
                pm.goto(f"{base}/", wait_until="domcontentloaded")
                pm.wait_for_selector(".phone-tv-remote", timeout=8000)
                pm.wait_for_timeout(700)
                pm.screenshot(path=str(ART / "v8_still_vip_phone_remote.png"), full_page=True)
                cm.close()
                bm.close()
                print("CAPTURED STILL: v8_still_vip_phone_remote.png")

            # =================================================================
            # 2. Maraton De-Boxed Comic Track + Winding Perspective Map + Hop Reveal
            # =================================================================
            if 2 in only:
                r2, p2 = make_room(base, 4, "es")
                act(base, r2, p2[0]["id"], p2[0]["token"], "set_room_config", {"maraton_goal": 10})
                act(base, r2, p2[0]["id"], p2[0]["token"], "select_game", {"game": "maraton"})
                act(base, r2, p2[0]["id"], p2[0]["token"], "start_game", {"game": "maraton"})
                st_m0 = get_state(base, r2)
                ap = next((x for x in p2 if x["id"] == st_m0["view"].get("active_pid")), p2[0])
                act(base, r2, ap["id"], ap["token"], "pick_cat", {"cat": "history"})
                time.sleep(0.1)
                st_mq = get_state(base, r2)
                q_en = st_mq["view"].get("question_en", "")
                hist = json.loads((ROOT / "web" / "prompts" / "maraton_history.json").read_text(encoding="utf-8"))
                ans_en = ""
                for it in hist:
                    if it.get("en") == q_en or it.get("q_en") == q_en:
                        ans_en = str(it.get("sub_en", [""])[0] if isinstance(it.get("sub_en"), list) else str(it.get("sub_en", "")).split("|")[0])
                        break

                b2, ctx2, pg2 = open_vid_browser()
                t0 = time.monotonic()
                cues2: list[tuple[float, str, float]] = [(0.15, "sfx/round_start.mp3", 0.5)]
                pg2.goto(f"{base}/tv?room={r2}", wait_until="domcontentloaded")
                pg2.wait_for_selector(".maraton-track-svg", timeout=10000)
                pg2.wait_for_timeout(1600)
                pg2.screenshot(path=str(ART / "v8_still_maraton_deboxed_track.png"))

                # Submit correct solo answer -> auto-opens winding perspective map & hops 2 steps!
                cues2.append((time.monotonic() - t0, "sfx/reveal_sting.mp3", 0.6))
                act(base, r2, ap["id"], ap["token"], "submit_solo", {"text": ans_en})
                pg2.wait_for_selector("#maraton-map-overlay", timeout=8000)
                cues2.append((time.monotonic() - t0 + 0.35, "cue:hop", 0.65))
                cues2.append((time.monotonic() - t0 + 0.72, "cue:hop", 0.65))
                pg2.wait_for_timeout(950)
                pg2.screenshot(path=str(ART / "v8_still_maraton_perspective_map.png"))
                pg2.wait_for_timeout(2400)
                finalize_video(pg2, ctx2, b2, "v8_video_02_maraton_perspective_map_autosave.webm", "music/thinking_groove.mp3", cues2, tmp_dir)

            # =================================================================
            # 3. Vibe Scale Fixed Exact (0,0) Pivot Needle & Guess Dots
            # =================================================================
            if 3 in only:
                r3, p3 = make_room(base, 4, "en")
                act(base, r3, p3[0]["id"], p3[0]["token"], "select_game", {"game": "vibe_scale"})
                act(base, r3, p3[0]["id"], p3[0]["token"], "start_game", {"game": "vibe_scale"})
                for pl in p3:
                    act(base, r3, pl["id"], pl["token"], "submit", {"text": "Lukewarm office coffee", "drawing": ""})
                for _ in range(8):
                    if get_state(base, r3)["phase"] == "guess":
                        break
                    act(base, r3, p3[0]["id"], p3[0]["token"], "skip_timer")
                    time.sleep(0.08)

                b3, ctx3, pg3 = open_vid_browser()
                t0 = time.monotonic()
                cues3: list[tuple[float, str, float]] = [(0.15, "sfx/round_start.mp3", 0.45)]
                pg3.goto(f"{base}/tv?room={r3}", wait_until="domcontentloaded")
                pg3.wait_for_selector(".vs-dial-svg", timeout=10000)
                pg3.wait_for_timeout(1400)

                st_vg = get_state(base, r3)
                author_name = st_vg["view"].get("author_name")
                guessers = [x for x in p3 if x["name"] != author_name]
                for idx, gv in enumerate((3, 6, 8)):
                    if idx < len(guessers):
                        cues3.append((time.monotonic() - t0, "sfx/vote_ding.mp3", 0.5))
                        act(base, r3, guessers[idx]["id"], guessers[idx]["token"], "guess", {"value": gv})
                        pg3.wait_for_timeout(450)

                cues3.append((time.monotonic() - t0, "cue:needle_lock", 0.65))
                if get_state(base, r3)["phase"] != "reveal":
                    act(base, r3, p3[0]["id"], p3[0]["token"], "skip_timer")
                pg3.wait_for_timeout(1600)
                pg3.screenshot(path=str(ART / "v8_still_vibe_needle_aligned.png"))
                pg3.wait_for_timeout(1200)
                finalize_video(pg3, ctx3, b3, "v8_video_03_vibe_scale_needle_fixed.webm", "music/comedy_showdown.mp3", cues3, tmp_dir)

        print("ALL_V8_VIDEOS_AND_STILLS_RECORDED")
        return 0
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=3)
        if SAVE_FILE.exists():
            SAVE_FILE.unlink()
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
