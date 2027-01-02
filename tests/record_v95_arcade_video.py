#!/usr/bin/env python3
"""Records audio-enabled v9.5.0 Arcade Pack, Compact Phones & Hub 32p showcase
video (VP9 + Opus WebM) muxed with real Lyria instrumental OST loops & stingers
from web/assets/music_lyria/.

Outputs:
  - <ART>/v95_video_01_arcade_pack_and_phones.webm (1280x720, 20.0s, 24fps, VP9 + Opus)
  - <ART>/v95_sort_belt_live.png
  - <ART>/v95_chores_kitchen.png
  - <ART>/v95_dream_starlight_reveal.png
  - <ART>/v95_maraton_map_footer.png
  - <ART>/v95_hub_32p_clean.png
"""

from __future__ import annotations

import json
import os
import pathlib
import re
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


def wait_stage_settled(page, timeout_ms: int = 4000) -> None:
    deadline = time.time() + timeout_ms / 1000.0
    while time.time() < deadline:
        ok = page.evaluate(
            """() => {
                const tr = document.getElementById('tv-stage-transition');
                const trClear = !tr || tr.childElementCount === 0;
                const appEl = document.querySelector('#stage-main > *');
                const op = appEl ? parseFloat(getComputedStyle(appEl).opacity || '1') : 1;
                return trClear && op >= 0.99;
            }"""
        )
        if ok:
            return
        page.wait_for_timeout(120)


def make_room(base: str, count: int = 6, lang: str = "en") -> tuple[str, list[dict[str, str]]]:
    room = api_post(base, "/api/room/create", {})["room_code"]
    names = ["Luna", "Mateo", "Sofia", "Diego", "Tami", "Nico", "Ceci", "Gael", "Beto", "Valeria"]
    ps = []
    for i in range(count):
        nm = names[i] if i < len(names) else f"P{i+1}"
        j = api_post(base, "/api/room/join", {"room": room, "name": nm, "avatar": i % 12})
        ps.append({"id": j["player_id"], "token": j["token"], "name": nm})
    act(base, room, ps[0]["id"], ps[0]["token"], "set_lang", {"lang": lang})
    act(base, room, ps[0]["id"], ps[0]["token"], "set_room_config", {"skip_tutorials": True})
    return room, ps


def norm_text(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (s or "").lower()).strip()


def load_maraton_deck() -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for p in sorted((ROOT / "web" / "prompts").glob("maraton*.json")):
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
            if isinstance(data, list):
                items.extend(x for x in data if isinstance(x, dict))
            elif isinstance(data, dict):
                for v in data.values():
                    if isinstance(v, list):
                        items.extend(x for x in v if isinstance(x, dict))
        except Exception:
            pass
    return items


def record_scene_frames(page, frames_dir: pathlib.Path, start_idx: int, count: int, step_ms: int = 220) -> int:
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
    out_vid = ART / "v95_video_01_arcade_pack_and_phones.webm"
    still_sort = ART / "v95_sort_belt_live.png"
    still_chores = ART / "v95_chores_kitchen.png"
    still_dream = ART / "v95_dream_starlight_reveal.png"
    still_maraton = ART / "v95_maraton_map_footer.png"
    still_hub32 = ART / "v95_hub_32p_clean.png"

    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix="tvslop_v95_vid_"))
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
    deck = load_maraton_deck()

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
            tv.click("#tv-lobby-music-pack-btn")
            tv.wait_for_timeout(200)

            # Scene 1: Sort Sprint live belt & crane + team rosters
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "sort_sprint"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            wait_phase(tv, "sort_sprint", "place")
            placed_n = 0
            for _ in range(10):
                if placed_n >= 3:
                    break
                st = get_state(base, room, "tv")
                if st.get("phase") != "place":
                    break
                for pl in ps:
                    pv = get_state(base, room, "player", pl["id"])["view"]
                    if pv.get("is_my_turn"):
                        act(base, room, pl["id"], pl["token"], "place", {"pos": 0})
                        placed_n += 1
                        break
                time.sleep(0.12)
            wait_stage_settled(tv)
            tv.wait_for_timeout(750)
            tv.screenshot(path=str(still_sort), timeout=60000)
            print("SCENE 1/5 Sort Sprint live belt captured", flush=True)
            frame_idx = record_scene_frames(tv, frames_dir, frame_idx, SCENE_FRAMES)

            # Scene 2: Chores from Hell kitchen stations + selfish warn #1
            act(base, room, vip["id"], vip["token"], "back_to_lobby", {})
            wait_phase(tv, "lobby", "lobby")
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "chores_from_hell"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            wait_phase(tv, "chores_from_hell", "day")
            did_selfish = False
            did_coop = False
            for pl in ps:
                pv = get_state(base, room, "player", pl["id"])["view"]
                stask = pv.get("selfish_task")
                if not did_selfish and isinstance(stask, dict) and stask.get("id"):
                    act(base, room, pl["id"], pl["token"], "do_selfish", {"task_id": stask["id"]})
                    did_selfish = True
                mt = pv.get("my_task")
                if not did_coop and isinstance(mt, dict) and mt.get("id"):
                    kind = str(mt.get("kind", ""))
                    if kind == "partner_handoff":
                        clue = pv.get("partner_clue")
                        code = clue.get("code", "") if isinstance(clue, dict) else str(mt.get("code", ""))
                    elif kind == "word_code":
                        code = str(mt.get("code", ""))
                    else:
                        rs = mt.get("seq", "")
                        code = ",".join(str(x) for x in rs) if isinstance(rs, list) else str(rs)
                    if code:
                        act(base, room, pl["id"], pl["token"], "complete_task", {"code": code})
                        did_coop = True
            wait_stage_settled(tv)
            tv.wait_for_timeout(800)
            tv.screenshot(path=str(still_chores), timeout=60000)
            print("SCENE 2/5 Chores from Hell kitchen captured", flush=True)
            frame_idx = record_scene_frames(tv, frames_dir, frame_idx, SCENE_FRAMES)

            # Scene 3: Dream Deck starlight reveal (no zoom btn on TV, calm delta pills)
            act(base, room, vip["id"], vip["token"], "back_to_lobby", {})
            wait_phase(tv, "lobby", "lobby")
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "dream_deck"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            wait_phase(tv, "dream_deck", "clue")
            tv_v = get_state(base, room, "tv")["view"]
            st_id = str(tv_v.get("storyteller_id", ""))
            st_pl = next(pl for pl in ps if pl["id"] == st_id)
            act(base, room, st_pl["id"], st_pl["token"], "submit_clue", {"card_idx": 0, "clue": "Velvet compass at midnight"})
            wait_phase(tv, "dream_deck", "decoy")
            for pl in ps:
                if pl["id"] != st_id:
                    act(base, room, pl["id"], pl["token"], "submit_decoy", {"card_idx": 0})
            wait_phase(tv, "dream_deck", "vote")
            for idx, pl in enumerate(ps):
                if pl["id"] == st_id:
                    continue
                pv = get_state(base, room, "player", pl["id"])["view"]
                elig = [c for c in pv.get("table_cards", []) if not c.get("is_mine")]
                if elig:
                    pick = elig[0] if idx % 2 == 0 else elig[-1]
                    act(base, room, pl["id"], pl["token"], "vote", {"choice": pick["id"]})
            wait_phase(tv, "dream_deck", "reveal")
            wait_stage_settled(tv)
            tv.wait_for_timeout(900)
            tv.screenshot(path=str(still_dream), timeout=60000)
            print("SCENE 3/5 Dream Deck starlight reveal captured", flush=True)
            frame_idx = record_scene_frames(tv, frames_dir, frame_idx, SCENE_FRAMES)

            # Scene 4: Maraton steal (2s, w/ thief avatar dot) -> reveal perspective map footer (2s)
            act(base, room, vip["id"], vip["token"], "back_to_lobby", {})
            wait_phase(tv, "lobby", "lobby")
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "maraton"})
            act(base, room, vip["id"], vip["token"], "start_game", {})
            wait_phase(tv, "maraton", "pick_cat")
            act(base, room, vip["id"], vip["token"], "set_goal", {"goal": 12})
            ap_id = str(get_state(base, room, "tv")["view"].get("active_pid", ""))
            ap = next(pl for pl in ps if pl["id"] == ap_id)
            act(base, room, ap["id"], ap["token"], "pick_cat", {"cat": "science", "level": 1})
            wait_phase(tv, "maraton", "answer")
            act(base, room, ap["id"], ap["token"], "show_options", {})
            act(base, room, ap["id"], ap["token"], "pass", {})
            wait_phase(tv, "maraton", "steal")
            st_v = get_state(base, room, "tv")["view"]
            q_en = str(st_v.get("question_en", ""))
            opts_en = st_v.get("options_en", [])
            elim_i = int(st_v.get("elim_idx", -1))
            correct_sub = ""
            for item in deck:
                if norm_text(str(item.get("en", ""))) == norm_text(q_en):
                    correct_sub = norm_text(str(item.get("sub_en", "")).split("|")[0])
                    break
            assert correct_sub, f"Maraton question not found in deck: {q_en!r}"
            wrong_idx = -1
            for i, opt in enumerate(opts_en):
                if i != elim_i and norm_text(str(opt)) != correct_sub:
                    wrong_idx = i
                    break
            assert wrong_idx >= 0, f"No wrong option found for {q_en!r}: opts={opts_en} elim={elim_i} correct={correct_sub}"
            thief = next(pl for pl in ps if pl["id"] != ap_id)
            act(base, room, thief["id"], thief["token"], "steal", {"idx": wrong_idx})
            assert get_state(base, room, "tv").get("phase") == "steal", f"Expected phase=='steal' after wrong guess {wrong_idx}"
            wait_stage_settled(tv)
            tv.wait_for_timeout(300)
            still_steal = ART / "v95_maraton_steal_avatars.png"
            tv.screenshot(path=str(still_steal), timeout=60000)
            if get_state(base, room, "tv").get("phase") == "steal":
                act(base, room, vip["id"], vip["token"], "skip_timer", {})
            wait_phase(tv, "maraton", "reveal", timeout=15000)
            tv.wait_for_selector("#maraton-map-overlay .maraton-map-answer-footer", timeout=12000)
            tv.wait_for_timeout(950)
            tv.screenshot(path=str(still_maraton), timeout=60000)
            for r in range(48):
                shutil.copyfile(still_steal, frames_dir / f"f_{frame_idx + r:04d}.png")
            frame_idx += 48
            for r in range(48):
                shutil.copyfile(still_maraton, frames_dir / f"f_{frame_idx + r:04d}.png")
            frame_idx += 48
            print("SCENE 4/5 Maraton steal + map footer captured", flush=True)

            # Scene 5: 32-player Hub lobby (edge fades + wrapped QR URL + 32p roster strip)
            room32, _ = make_room(base, 32, "en")
            tv.goto(f"{base}/tv?room={room32}&skip_intro=1", wait_until="domcontentloaded")
            tv.wait_for_selector("#tv-lobby-music-pack-btn", timeout=25000)
            wait_stage_settled(tv)
            tv.wait_for_timeout(900)
            tv.screenshot(path=str(still_hub32), timeout=60000)
            print("SCENE 5/5 32-player Hub lobby captured", flush=True)
            frame_idx = record_scene_frames(tv, frames_dir, frame_idx, SCENE_FRAMES)

            tv_ctx.close()
            browser.close()

        raw_webm = tmp_dir / "v95_raw.webm"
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
            ("sort_sprint.mp3", 0.0, "ko_bell.mp3", 0.16),
            ("chores_from_hell.mp3", 4.0, "tv_signal_lock.mp3", 4.18),
            ("dream_deck.mp3", 8.0, "truth_choir.mp3", 8.18),
            ("maraton.mp3", 12.0, "ignorancia_trombone.mp3", 14.12),
            ("lobby.mp3", 16.0, "tv_signal_lock.mp3", 16.18),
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
        print(f"V95_FRAMES={frame_idx} ERRORS={len(errors)}", flush=True)
        for e in errors:
            print("ERR:", e, flush=True)
        assert len(errors) == 0, f"Browser errors during v9.5.0 recording: {errors}"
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
