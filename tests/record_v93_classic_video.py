#!/usr/bin/env python3
"""Records audio-enabled v9.3.0 Classic Pack Overhaul showcase video (VP9 + Opus WebM)
muxed with the real Lyria instrumental OST loops & broadcast stingers from
web/assets/music_lyria/.

Output:
  - <ART>/v93_video_01_classic_pack_overhaul.webm (1280x720, 20.0s, 24fps, VP9 + Opus)
  - <ART>/v93_phone_canvas_eraser.png (390x844 mobile screenshot w/ eraser tool & dark pill clear btns)
"""

from __future__ import annotations

import json
import os
import pathlib
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.request
from typing import Any

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
LYRIA_DIR = ROOT / "web" / "assets" / "music_lyria"
LYRIA_STING_DIR = LYRIA_DIR / "stings"
SERVER_BIN = ROOT / "party-server"
ART = pathlib.Path(
    os.environ.get(
        "ARTIFACT_DIR",
        "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/eda21bc1-cab1-4a15-b5b2-8785d451a5f6",
    )
)

SR = 48000
FPS = 24
SCENE_FRAMES = 96  # 4.0s per scene x 5 scenes = 20.0s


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


def wait_phase(page, gid: str, phase: str, timeout: int = 12000) -> None:
    page.wait_for_function(
        "([g, p]) => document.body.dataset.game === g && document.body.dataset.phase === p",
        arg=[gid, phase],
        timeout=timeout,
    )


def make_room(base: str, count: int = 6, lang: str = "en") -> tuple[str, list[dict[str, str]]]:
    room = api_post(base, "/api/room/create", {})["room_code"]
    names = ["Luna", "Mateo", "Sofia", "Diego", "Tami", "Nico"]
    ps = []
    for i in range(count):
        nm = names[i] if i < len(names) else f"P{i+1}"
        j = api_post(base, "/api/room/join", {"room": room, "name": nm, "avatar": i % 12})
        ps.append({"id": j["player_id"], "token": j["token"], "name": nm})
    act(base, room, ps[0]["id"], ps[0]["token"], "set_lang", {"lang": lang})
    act(base, room, ps[0]["id"], ps[0]["token"], "set_room_config", {"skip_tutorials": True})
    return room, ps


def record_scene_frames(page, frames_dir: pathlib.Path, start_idx: int, count: int, step_ms: int = 180) -> int:
    # 6 real snapshots per 96-frame scene (16x repeat) for fast SwiftShader capture
    repeats = 16
    n_snaps = (count + repeats - 1) // repeats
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


def build_phone_composite(phone_png: pathlib.Path, out_png: pathlib.Path) -> None:
    canvas = Image.new("RGB", (1280, 720), (16, 20, 32))
    draw = ImageDraw.Draw(canvas)
    for x in range(0, 1280, 48):
        draw.line([(x, 0), (x, 720)], fill=(26, 33, 52), width=1)
    for y in range(0, 720, 48):
        draw.line([(0, y), (1280, y)], fill=(26, 33, 52), width=1)

    phone = Image.open(phone_png).convert("RGB")
    target_h = 668
    target_w = int(phone.width * (target_h / phone.height))
    phone_r = phone.resize((target_w, target_h), Image.Resampling.LANCZOS)
    px = (1280 - target_w) // 2
    py = (720 - target_h) // 2
    draw.rounded_rectangle([px - 10, py - 10, px + target_w + 10, py + target_h + 10], radius=28, fill=(8, 10, 16), outline=(250, 204, 21), width=4)
    canvas.paste(phone_r, (px, py))
    canvas.save(out_png)


def fighter_v2(color_bg: int, color_fg: int, kind: str) -> str:
    if kind == "champ":
        return json.dumps({
            "w": 320, "h": 320,
            "bg": [[color_bg, 2, 110, 130, 210, 130, 210, 240, 110, 240, 110, 130]],
            "s": [
                [color_fg, 1, 105, 125, 215, 125, 215, 245, 105, 245, 105, 125],
                [0, 1, 130, 165, 148, 165],
                [0, 1, 174, 165, 192, 165],
                [1, 1, 132, 205, 160, 222, 190, 205],
                [3, 1, 108, 120, 135, 82, 160, 115, 185, 82, 212, 120],
            ],
        })
    return json.dumps({
        "w": 320, "h": 320,
        "bg": [[color_bg, 2, 160, 115, 232, 190, 190, 260, 126, 260, 88, 190, 160, 115]],
        "s": [
            [color_fg, 1, 160, 108, 238, 190, 194, 264, 122, 264, 82, 190, 160, 108],
            [0, 1, 128, 176, 152, 168],
            [0, 1, 192, 176, 168, 168],
            [1, 1, 138, 222, 182, 210],
            [4, 2, 105, 250, 74, 222],
            [4, 2, 215, 250, 246, 222],
        ],
    })


def probe_video_and_volume(path: pathlib.Path) -> None:
    p = subprocess.run(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "format=duration,size:stream=codec_name,codec_type,width,height",
            "-of", "json", str(path),
        ],
        capture_output=True, text=True, check=True,
    )
    info = json.loads(p.stdout)
    streams = [(s.get("codec_type"), s.get("codec_name"), s.get("width"), s.get("height")) for s in info.get("streams", [])]
    dur = float(info["format"]["duration"])
    sz = int(info["format"]["size"])
    vol = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    mean_line = next((ln.strip() for ln in vol.stderr.splitlines() if "mean_volume:" in ln), "mean_volume: n/a")
    max_line = next((ln.strip() for ln in vol.stderr.splitlines() if "max_volume:" in ln), "max_volume: n/a")
    print(f"VIDEO {path.name}: {sz // 1024} KB, {dur:.2f}s, streams={streams}, {mean_line}, {max_line}", flush=True)


def main() -> int:
    ART.mkdir(parents=True, exist_ok=True)
    out_vid = ART / "v93_video_01_classic_pack_overhaul.webm"
    phone_out = ART / "v93_phone_canvas_eraser.png"
    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix="tvslop_v93_vid_"))
    frames_dir = tmp_dir / "frames"
    frames_dir.mkdir(parents=True, exist_ok=True)

    port = find_free_port()
    base = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen(
        [str(SERVER_BIN), str(port)],
        cwd=str(ROOT),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    errors: list[str] = []

    try:
        wait_server(base)
        room, ps = make_room(base, 6, "en")
        vip = ps[0]
        frame_idx = 0

        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
            )
            tv_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            tv = tv_ctx.new_page()
            tv.on("pageerror", lambda err: errors.append(f"tv pageerror: {err}"))
            tv.on("console", lambda msg: errors.append(f"tv console.error: {msg.text}") if msg.type == "error" else None)

            tv.goto(f"{base}/tv?room={room}&skip_intro=1", wait_until="domcontentloaded")
            tv.wait_for_selector("#tv-lobby-music-pack-btn", timeout=25000)

            # Switch TV to Lyria OST pack right away to verify live badge
            tv.click("#tv-lobby-music-pack-btn")
            tv.wait_for_timeout(200)

            # Scene 1: Quip Clash reveal (sweep deduplicated, clay cards, clean topbar)
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "quip_clash"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            wait_phase(tv, "quip_clash", "write")
            quips = [
                "Wi-Fi that only works when you hum",
                "Socks soaked in cold horchata",
                "A toaster giving life advice",
                "Whispered death metal karaoke",
                "Tax forms printed on tortilla chips",
                "A roomba running for mayor",
            ]
            for i, pl in enumerate(ps):
                sv = get_state(base, room, "player", pl["id"])["view"]
                for pr in sv.get("prompts", []):
                    act(base, room, pl["id"], pl["token"], "submit", {"slot": pr["slot"], "text": quips[(i + pr["slot"]) % len(quips)]})
            wait_phase(tv, "quip_clash", "vote")
            for pl in ps:
                sv = get_state(base, room, "player", pl["id"])["view"]
                if sv.get("can_vote") and sv.get("options"):
                    act(base, room, pl["id"], pl["token"], "vote", {"choice": sv["options"][0]["id"]})
            wait_phase(tv, "quip_clash", "reveal")
            tv.wait_for_timeout(950)
            print("SCENE 1/5 Quip Clash reveal captured", flush=True)
            frame_idx = record_scene_frames(tv, frames_dir, frame_idx, SCENE_FRAMES)

            # Scene 2: Bluffalo reveal (compact 3-col tiles, FOOLED xN!, no duplicate truth banner)
            act(base, room, vip["id"], vip["token"], "back_to_lobby", {})
            wait_phase(tv, "lobby", "lobby")
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "bluffalo"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            wait_phase(tv, "bluffalo", "write")
            lies = ["soggy cheese wheel", "disco bowling", "three raccoons", "banana lawyers", "haunted kazoo", "velvet taco"]
            for i, pl in enumerate(ps):
                act(base, room, pl["id"], pl["token"], "submit", {"text": lies[i], "text2": "loudly"})
            wait_phase(tv, "bluffalo", "vote")
            for i, pl in enumerate(ps):
                sv = get_state(base, room, "player", pl["id"])["view"]
                opts = [o for o in sv.get("options", []) if o["id"] != sv.get("my_entry_id")]
                if opts:
                    act(base, room, pl["id"], pl["token"], "vote", {"choice": opts[0 if i < 4 else -1]["id"]})
            wait_phase(tv, "bluffalo", "reveal")
            tv.wait_for_timeout(950)
            print("SCENE 2/5 Bluffalo reveal captured", flush=True)
            frame_idx = record_scene_frames(tv, frames_dir, frame_idx, SCENE_FRAMES)

            # Scene 3: Doodle Duel reveal (+ Scene 5 phone screenshot during draw_champ!)
            act(base, room, vip["id"], vip["token"], "back_to_lobby", {})
            wait_phase(tv, "lobby", "lobby")
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "doodle_duel"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            wait_phase(tv, "doodle_duel", "draw_champ")

            # Capture fullscreen phone canvas w/ eraser tool active & crisp dark clear pills
            drawer = next(
                (pl for pl in ps if get_state(base, room, "player", pl["id"])["view"].get("assigned", True)),
                vip,
            )
            ph_ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            ph_ctx.add_init_script(
                f"""sessionStorage.setItem('partyPackBend.session', {json.dumps(json.dumps({
                    "room": room,
                    "player_id": drawer["id"],
                    "token": drawer["token"],
                    "name": drawer["name"],
                }))});"""
            )
            ph = ph_ctx.new_page()
            ph.on("pageerror", lambda err: errors.append(f"phone pageerror: {err}"))
            ph.on("console", lambda msg: errors.append(f"phone console.error: {msg.text}") if msg.type == "error" else None)
            ph.goto(f"{base}/?room={room}", wait_until="domcontentloaded")
            ph.wait_for_selector(".draw-canvas", timeout=15000)
            ph.wait_for_timeout(450)
            box = ph.locator(".draw-canvas").bounding_box()
            assert box is not None
            cx = box["x"] + box["width"] * 0.5
            cy = box["y"] + box["height"] * 0.45
            ph.mouse.move(cx - 60, cy - 40)
            ph.mouse.down()
            ph.mouse.move(cx + 60, cy - 40, steps=6)
            ph.mouse.move(cx + 60, cy + 50, steps=6)
            ph.mouse.move(cx - 60, cy + 50, steps=6)
            ph.mouse.move(cx - 60, cy - 40, steps=6)
            ph.mouse.up()
            ph.wait_for_timeout(150)
            eraser_btn = ph.locator(".draw-eraser-btn")
            eraser_btn.wait_for(state="visible", timeout=5000)
            eraser_btn.click()
            ph.wait_for_timeout(150)
            # Wipe a quick diagonal stroke with the eraser so the cut shows cleanly
            ph.mouse.move(cx - 25, cy - 10)
            ph.mouse.down()
            ph.mouse.move(cx + 25, cy + 20, steps=6)
            ph.mouse.up()
            ph.wait_for_timeout(180)
            ph.screenshot(path=str(phone_out))
            ph_ctx.close()
            print("PHONE CANVAS ERASER screenshot captured", flush=True)

            d_champ = fighter_v2(3, 0, "champ")
            d_chall = fighter_v2(1, 4, "chall")
            for i, pl in enumerate(ps):
                act(base, room, pl["id"], pl["token"], "submit", {"name": ["Captain Waffle", "Sir Bork", "Mega Taco", "Lord Sock", "Baron Toast", "Count Pickle"][i], "drawing": d_champ})
            wait_phase(tv, "doodle_duel", "draw_challenger")
            for i, pl in enumerate(ps):
                act(base, room, pl["id"], pl["token"], "submit", {"name": ["Toaster Fury", "Disco Llama", "Laser Goose", "Noodle Ninja", "Biscuit Rex", "Velvet Squid"][i], "drawing": d_chall})
            wait_phase(tv, "doodle_duel", "vote")
            for pl in ps:
                sv = get_state(base, room, "player", pl["id"])["view"]
                if sv.get("can_vote"):
                    act(base, room, pl["id"], pl["token"], "vote", {"choice": "challenger"})
            wait_phase(tv, "doodle_duel", "reveal")
            tv.wait_for_timeout(950)
            print("SCENE 3/5 Doodle Duel reveal captured", flush=True)
            frame_idx = record_scene_frames(tv, frames_dir, frame_idx, SCENE_FRAMES)

            # Scene 4: Vibe Scale reveal (all 5 guessers shown in 3-col chomp grid, 132px dial, textured stage)
            act(base, room, vip["id"], vip["token"], "back_to_lobby", {})
            wait_phase(tv, "lobby", "lobby")
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "vibe_scale"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            wait_phase(tv, "vibe_scale", "create")
            clues = ["Luke-warm soup", "Mildly angry duck", "Spicy Tuesday", "Nap in a hammock", "Mystery alarm", "Disco elevator"]
            for i, pl in enumerate(ps):
                act(base, room, pl["id"], pl["token"], "submit", {"text": clues[i], "drawing": ""})
            wait_phase(tv, "vibe_scale", "guess")
            for i, pl in enumerate(ps):
                sv = get_state(base, room, "player", pl["id"])["view"]
                if not sv.get("is_author"):
                    act(base, room, pl["id"], pl["token"], "guess", {"value": max(1, min(10, 2 + i * 2))})
            wait_phase(tv, "vibe_scale", "reveal")
            tv.wait_for_timeout(950)
            print("SCENE 4/5 Vibe Scale reveal captured", flush=True)
            frame_idx = record_scene_frames(tv, frames_dir, frame_idx, SCENE_FRAMES)

            tv_ctx.close()
            browser.close()

        # Scene 5: Fullscreen Phone Canvas + Eraser framed cleanly at 1280x720
        comp_png = tmp_dir / "phone_comp.png"
        build_phone_composite(phone_out, comp_png)
        for r in range(SCENE_FRAMES):
            shutil.copyfile(comp_png, frames_dir / f"f_{frame_idx + r:04d}.png")
        frame_idx += SCENE_FRAMES
        print("SCENE 5/5 Phone Canvas composite added", flush=True)

        raw_webm = tmp_dir / "v93_raw.webm"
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

        # Mux with real Lyria instrumental loops & stingers
        scenes = [
            ("quip_clash.mp3", 0.0, "quip_slam.mp3", 0.16),
            ("bluffalo.mp3", 4.0, "truth_choir.mp3", 4.18),
            ("doodle_duel.mp3", 8.0, "ko_bell.mp3", 8.20),
            ("vibe_scale.mp3", 12.0, "truth_choir.mp3", 12.22),
            ("lobby.mp3", 16.0, "tv_signal_lock.mp3", 16.20),
        ]
        inputs = ["-i", str(raw_webm)]
        filters: list[str] = []
        mix_labels: list[str] = []
        idx = 1
        for mp3_name, start_s, sting_name, sting_s in scenes:
            inputs.extend(["-i", str(LYRIA_DIR / mp3_name)])
            delay_ms = int(start_s * 1000)
            filters.append(
                f"[{idx}:a]aresample={SR},atrim=0:4.35,asetpts=PTS-STARTPTS,"
                f"afade=t=in:st=0:d=0.30,afade=t=out:st=3.95:d=0.40,"
                f"volume=0.58,adelay={delay_ms}|{delay_ms}[m{idx}]"
            )
            mix_labels.append(f"[m{idx}]")
            idx += 1
            if sting_name:
                inputs.extend(["-i", str(LYRIA_STING_DIR / sting_name)])
                sd = int(sting_s * 1000)
                filters.append(f"[{idx}:a]aresample={SR},volume=0.82,adelay={sd}|{sd}[s{idx}]")
                mix_labels.append(f"[s{idx}]")
                idx += 1

        filters.append(
            f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=longest:dropout_transition=2:normalize=0,"
            f"alimiter=limit=0.92,atrim=0:20.0[aout]"
        )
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
                "-t", "20.0",
                str(out_vid),
            ],
            check=True,
        )
        probe_video_and_volume(out_vid)
        print(f"V93_FRAMES={frame_idx} ERRORS={len(errors)}", flush=True)
        for e in errors:
            print("ERR:", e, flush=True)
        assert len(errors) == 0, f"Browser errors during v9.3.0 recording: {errors}"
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
