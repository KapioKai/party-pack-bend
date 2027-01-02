#!/usr/bin/env python3
"""Records audio-enabled v9.4.0 Original Pack Overhaul showcase video (VP9 + Opus WebM)
muxed with the real Lyria instrumental OST loops & broadcast stingers from
web/assets/music_lyria/.

Output:
  - <ART>/v94_video_01_original_pack_overhaul.webm (1280x720, 20.0s, 24fps, VP9 + Opus)
  - <ART>/v94_slide_awards_graph.png (1280x720 awards reaction graph w/ legible typography)
  - <ART>/v94_clue_temp_pill.png (1280x720 spiral wheel w/ #1/#2 chips + live Hot badge)
  - <ART>/v94_flea_reveal_honest.png (1280x720 Flea Market honest formula + distinct lots)
  - <ART>/v94_housemate_boomerang.png (1280x720 boomerang crest + tie-break badge)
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
import urllib.error
import urllib.request
from typing import Any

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
    try:
        with urllib.request.urlopen(req, timeout=8) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        txt = e.read().decode("utf-8", errors="replace")
        return {"ok": False, "status": e.code, "raw": txt}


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


def record_scene_frames(page, frames_dir: pathlib.Path, start_idx: int, count: int, step_ms: int = 220) -> int:
    # 4 real snapshots per 96-frame scene (24x repeat) for fast reliable SwiftShader capture
    repeats = 24
    n_snaps = (count + repeats - 1) // repeats
    idx = start_idx
    for s in range(n_snaps):
        p = frames_dir / f"f_{idx:04d}.png"
        page.screenshot(path=str(p), timeout=60000)
        for r in range(1, repeats):
            if idx + r < start_idx + count:
                shutil.copyfile(p, frames_dir / f"f_{idx + r:04d}.png")
        idx += repeats
        if s < n_snaps - 1:
            page.wait_for_timeout(step_ms)
    return start_idx + count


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
    out_vid = ART / "v94_video_01_original_pack_overhaul.webm"
    still_awards = ART / "v94_slide_awards_graph.png"
    still_clue = ART / "v94_clue_temp_pill.png"
    still_flea = ART / "v94_flea_reveal_honest.png"
    still_hm = ART / "v94_housemate_boomerang.png"
    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix="tvslop_v94_vid_"))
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

            # Switch TV to Lyria OST pack
            tv.click("#tv-lobby-music-pack-btn")
            tv.wait_for_timeout(200)

            # Scene 1: Slide Sabotage present (Roman column tier-5 climb + template + pills)
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "slide_sabotage"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            wait_phase(tv, "slide_sabotage", "pick_title")
            pres = next(pl for pl in ps if get_state(base, room, "player", pl["id"])["view"].get("is_presenter"))
            act(base, room, pres["id"], pres["token"], "pick_title", {"title_idx": 0})
            wait_phase(tv, "slide_sabotage", "present")
            asst = next(pl for pl in ps if get_state(base, room, "player", pl["id"])["view"].get("is_assistant"))
            aud = [pl for pl in ps if pl["id"] not in (pres["id"], asst["id"])]
            for i in range(6):
                act(base, room, aud[i % len(aud)]["id"], aud[i % len(aud)]["token"], "react", {"kind": "cheer"})
            act(base, room, aud[1]["id"], aud[1]["token"], "react", {"kind": "groan"})
            tv.wait_for_timeout(850)
            tv.screenshot(path=str(ART / "v94_slide_present.png"))
            print("SCENE 1/5 Slide Sabotage present captured", flush=True)
            frame_idx = record_scene_frames(tv, frames_dir, frame_idx, SCENE_FRAMES)

            # Scene 2: Advance slides -> awards reaction graph w/ legible fonts
            for _ in range(10):
                st = get_state(base, room, "tv")
                if st.get("phase") == "awards":
                    break
                if st.get("phase") == "present":
                    av = get_state(base, room, "player", asst["id"])["view"]
                    if av.get("slide_choices"):
                        act(base, room, asst["id"], asst["token"], "pick_slide", {"idx": av["slide_choices"][0]["idx"]})
                    if av.get("visual_choices"):
                        act(base, room, asst["id"], asst["token"], "pick_visual", {"idx": av["visual_choices"][0]["idx"]})
                    for j in range(3):
                        act(base, room, aud[j % len(aud)]["id"], aud[j % len(aud)]["token"], "react", {"kind": "cheer" if j % 2 == 0 else "groan"})
                    act(base, room, asst["id"], asst["token"], "next_slide", {})
                    time.sleep(0.15)
                else:
                    act(base, room, vip["id"], vip["token"], "skip_timer", {})
                    time.sleep(0.15)
            wait_phase(tv, "slide_sabotage", "awards")
            tv.wait_for_timeout(900)
            tv.screenshot(path=str(still_awards))
            print("SCENE 2/5 Slide Sabotage awards graph captured", flush=True)
            frame_idx = record_scene_frames(tv, frames_dir, frame_idx, SCENE_FRAMES)

            # Scene 3: Clue Babble describe (unclipped spiral + #1/#2 chips + live Hot badge)
            act(base, room, vip["id"], vip["token"], "back_to_lobby", {})
            wait_phase(tv, "lobby", "lobby")
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "clue_babble"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            wait_phase(tv, "clue_babble", "describe")
            pres2 = next(pl for pl in ps if get_state(base, room, "player", pl["id"])["view"].get("is_presenter"))
            guessers = [pl for pl in ps if pl["id"] != pres2["id"]]
            act(base, room, pres2["id"], pres2["token"], "add_clue", {"text": "Found near breakfast"})
            act(base, room, pres2["id"], pres2["token"], "add_clue", {"text": "Gets super warm fast"})
            act(base, room, guessers[0]["id"], guessers[0]["token"], "guess", {"text": "Toaster?"})
            act(base, room, guessers[1]["id"], guessers[1]["token"], "guess", {"text": "Waffle Iron?"})
            act(base, room, guessers[2]["id"], guessers[2]["token"], "guess", {"text": "Kettle?"})
            act(base, room, pres2["id"], pres2["token"], "temp_cue", {"temp": "hot"})
            tv.wait_for_timeout(950)
            tv.screenshot(path=str(still_clue))
            print("SCENE 3/5 Clue Babble spiral + Hot badge captured", flush=True)
            frame_idx = record_scene_frames(tv, frames_dir, frame_idx, SCENE_FRAMES)

            # Scene 4: Flea Market reveal (honest formula + distinct art + spotlight lots)
            act(base, room, vip["id"], vip["token"], "back_to_lobby", {})
            wait_phase(tv, "lobby", "lobby")
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "flea_market"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            wait_phase(tv, "flea_market", "shop")
            for idx, pl in enumerate(ps):
                if idx % 2 == 0:
                    act(base, room, pl["id"], pl["token"], "haggle", {"idx": idx % 3})
                sv = get_state(base, room, "player", pl["id"])["view"]
                items = sv.get("items", [])
                cash = int(sv.get("cash", 9999))
                aff = [it for it in items if int(it.get("price", 0)) <= cash]
                pick = aff[idx % len(aff)] if aff else items[0]
                act(base, room, pl["id"], pl["token"], "buy", {"idx": pick["idx"]})
            wait_phase(tv, "flea_market", "pitch")
            relic_names = ["Brass Taco Bell", "Haunted Ladle", "Velvet Compass", "Disco Teapot", "Lunar Spoon", "Tin Kazoo"]
            for idx, pl in enumerate(ps):
                act(base, room, pl["id"], pl["token"], "submit", {
                    "name": relic_names[idx],
                    "fact1": "Owned by a sleepy duke",
                    "fact2": "Hums on rainy Tuesdays",
                })
            wait_phase(tv, "flea_market", "vote")
            for idx, pl in enumerate(ps):
                sv = get_state(base, room, "player", pl["id"])["view"]
                elig = [it for it in sv.get("items", []) if it.get("id") != sv.get("my_entry_id")]
                if elig:
                    # Concentrate bids on first two lots so +$350 x n formula pops!
                    target = elig[0] if idx < 4 else elig[-1]
                    act(base, room, pl["id"], pl["token"], "vote", {"choice": target["id"]})
            wait_phase(tv, "flea_market", "reveal")
            tv.wait_for_timeout(2100)
            tv.screenshot(path=str(still_flea), timeout=60000)
            print("SCENE 4/5 Flea Market reveal captured", flush=True)
            frame_idx = record_scene_frames(tv, frames_dir, frame_idx, SCENE_FRAMES)

            # Scene 5: Housemate Chaos boomerang (148x44 crest + forced tie-break badge)
            act(base, room, vip["id"], vip["token"], "back_to_lobby", {})
            wait_phase(tv, "lobby", "lobby")
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "housemate_chaos"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            wait_phase(tv, "housemate_chaos", "write")
            quips_hc = [
                "I labeled every single grape",
                "The couch is now my kingdom",
                "I only vacuum during eclipses",
                "We should adopt three geese",
                "Who replaced the milk with soup",
                "My thermostat rule is law",
            ]
            for idx, pl in enumerate(ps):
                act(base, room, pl["id"], pl["token"], "submit", {"text": quips_hc[idx]})
            wait_phase(tv, "housemate_chaos", "vote")
            # Force a clean 2-2-2 vote tie across the first 3 housemates + Bravo badges!
            for idx, pl in enumerate(ps):
                sv = get_state(base, room, "player", pl["id"])["view"]
                entries = sv.get("entries", [])
                elig = [e for e in entries if e.get("player_id") != pl["id"]]
                if elig:
                    target_vote = ps[idx % 3]["id"]
                    if target_vote == pl["id"]:
                        target_vote = elig[0]["player_id"]
                    act(base, room, pl["id"], pl["token"], "bravo", {"choice": elig[-1]["player_id"]})
                    act(base, room, pl["id"], pl["token"], "vote", {"choice": target_vote})
            wait_phase(tv, "housemate_chaos", "boomerang")
            tv.wait_for_timeout(950)
            tv.screenshot(path=str(still_hm))
            print("SCENE 5/5 Housemate Chaos boomerang captured", flush=True)
            frame_idx = record_scene_frames(tv, frames_dir, frame_idx, SCENE_FRAMES)

            tv_ctx.close()
            browser.close()

        raw_webm = tmp_dir / "v94_raw.webm"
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

        scenes = [
            ("slide_sabotage.mp3", 0.0, "tv_signal_lock.mp3", 0.16),
            ("slide_sabotage.mp3", 4.0, "quip_slam.mp3", 4.18),
            ("clue_babble.mp3", 8.0, "truth_choir.mp3", 8.20),
            ("flea_market.mp3", 12.0, "gavel_sold.mp3", 12.22),
            ("housemate_chaos.mp3", 16.0, "boomerang_twist.mp3", 16.20),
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
        print(f"V94_FRAMES={frame_idx} ERRORS={len(errors)}", flush=True)
        for e in errors:
            print("ERR:", e, flush=True)
        assert len(errors) == 0, f"Browser errors during v9.4.0 recording: {errors}"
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
