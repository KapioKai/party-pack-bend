#!/usr/bin/env python3
"""Records audio-enabled v9.6.0 Party Atmosphere, Podium Superlatives,
Live Lobby Reactions & 12-Game CRT Intro Hook showcase video (VP9 + Opus WebM)
muxed with real Lyria instrumental OST loops & stingers.

Outputs:
  - <ART>/v96_video_01_atmosphere_podium_and_crt.webm (1280x720, 20.0s, 24fps, VP9 + Opus)
  - <ART>/v96_intro_12games_crt.png
  - <ART>/v96_tv_lobby_emotes.png
  - <ART>/v96_phone_avatar_emotes.png
  - <ART>/v96_podium_awards_ceremony.png
  - <ART>/v96_maraton_podium_awards.png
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


def wait_phase(page, gid: str, phase: str, timeout: int = 15000) -> None:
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
    room = api_post(base, "/api/room/create", {"lang": lang})["room_code"]
    names = ["Luna", "Mateo", "Sofia", "Diego", "Tami", "Nico", "Ceci", "Gael"]
    ps = []
    for i in range(count):
        nm = names[i] if i < len(names) else f"P{i+1}"
        j = api_post(base, "/api/room/join", {"room": room, "name": nm})
        ps.append({"id": j["player_id"], "token": j["token"], "name": nm})
    act(base, room, ps[0]["id"], ps[0]["token"], "set_lang", {"lang": lang})
    act(base, room, ps[0]["id"], ps[0]["token"], "set_room_config", {"skip_tutorials": True})
    return room, ps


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


def find_maraton_item(q_en: str, deck: list[dict[str, Any]]) -> dict[str, Any]:
    target = (q_en or "").strip().lower()
    for it in deck:
        if str(it.get("en", "")).strip().lower() == target:
            return it
    raise RuntimeError(f"Could not find Maraton item for {q_en!r}")


def dup_frames(src: pathlib.Path, frames_dir: pathlib.Path, start_idx: int, count: int) -> int:
    for r in range(count):
        shutil.copyfile(src, frames_dir / f"f_{start_idx + r:04d}.png")
    return start_idx + count


def compose_phones_side_by_side(vip_png: pathlib.Path, guest_png: pathlib.Path, out_png: pathlib.Path) -> None:
    canvas = Image.new("RGB", (1280, 720), (19, 18, 30))
    draw = ImageDraw.Draw(canvas)
    # Subtle stage bands (no noise, no gradients)
    draw.rectangle([0, 0, 1280, 720], fill=(20, 19, 32))
    draw.rectangle([0, 690, 1280, 720], fill=(14, 13, 24))
    draw.line([(640, 48), (640, 668)], fill=(48, 45, 72), width=2)

    target_h = 656
    for img_path, center_x, accent in [(vip_png, 380, (212, 255, 63)), (guest_png, 900, (56, 189, 248))]:
        im = Image.open(img_path).convert("RGB")
        target_w = int(round(im.width * (target_h / im.height)))
        im_resized = im.resize((target_w, target_h), Image.Resampling.LANCZOS)
        x0 = center_x - target_w // 2
        y0 = (720 - target_h) // 2
        draw.rounded_rectangle([x0 - 6, y0 - 6, x0 + target_w + 6, y0 + target_h + 6], radius=22, fill=(9, 9, 14), outline=accent, width=3)
        canvas.paste(im_resized, (x0, y0))

    canvas.save(out_png)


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
    out_vid = ART / "v96_video_01_atmosphere_podium_and_crt.webm"
    still_intro = ART / "v96_intro_12games_crt.png"
    still_lobby = ART / "v96_tv_lobby_emotes.png"
    still_phones = ART / "v96_phone_avatar_emotes.png"
    still_podium = ART / "v96_podium_awards_ceremony.png"
    still_maraton = ART / "v96_maraton_podium_awards.png"

    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix="tvslop_v96_vid_"))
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

        # Customize avatars/colors so TV lobby, phones, and podiums show real player picks
        custom_picks = [
            (0, {"avatar": 5, "color": 7}),   # Luna -> dino, green
            (1, {"avatar": 7, "color": 5}),   # Mateo -> owl, sky
            (2, {"avatar": 4, "color": 6}),   # Sofia -> unicorn, pink
            (3, {"avatar": 2, "color": 2}),   # Diego -> octopus, purple
            (4, {"avatar": 11, "color": 3}),  # Tami -> lion, yellow
            (5, {"avatar": 8, "color": 4}),   # Nico -> penguin, orange
        ]
        for idx, pay in custom_picks:
            act(base, room, ps[idx]["id"], ps[idx]["token"], "set_avatar", pay)

        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
            )
            tv_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            tv = tv_ctx.new_page()
            tv.on("pageerror", lambda err: errors.append(f"tv pageerror: {err}"))
            tv.on("console", lambda msg: errors.append(f"tv console.error: {msg.text}") if msg.type == "error" else None)

            # Scene 1: TV Intro Shot 4 CRT surfing newly added games (CH 10..13)
            tv.goto(f"{base}/tv?room={room}&intro=1&intro_scrub=1", wait_until="domcontentloaded")
            tv.wait_for_function("() => window.__introReady === true && typeof window.__setIntroTime === 'function'", timeout=35000)
            scrub_snaps = [
                (4940, tmp_dir / "intro_ch10.png"),
                (5070, tmp_dir / "intro_ch11.png"),
                (5200, tmp_dir / "intro_ch12.png"),
                (5320, still_intro),
            ]
            for ms, out_p in scrub_snaps:
                tv.evaluate("(t) => window.__setIntroTime(t)", ms)
                tv.wait_for_timeout(120)
                tv.screenshot(path=str(out_p), timeout=60000)
                frame_idx = dup_frames(out_p, frames_dir, frame_idx, 24)
            print("SCENE 1/5 TV Intro 12-game CRT montage captured", flush=True)

            # Scene 2: Live TV lobby with customized avatars + floating emote bursts
            act(base, room, vip["id"], vip["token"], "lobby_remote", {"drawer": "open"})
            tv.goto(f"{base}/tv?room={room}&skip_intro=1", wait_until="domcontentloaded")
            tv.wait_for_selector("#tv-lobby-music-pack-btn", timeout=25000)
            tv.wait_for_selector("#live-players-grid", state="visible", timeout=15000)
            wait_stage_settled(tv)
            tv.wait_for_timeout(500)
            # Fire 4 live lobby emotes right after TV initialized lastEmoteSeq
            act(base, room, ps[0]["id"], ps[0]["token"], "lobby_emote", {"kind": "confetti"})
            act(base, room, ps[1]["id"], ps[1]["token"], "lobby_emote", {"kind": "honk"})
            act(base, room, ps[2]["id"], ps[2]["token"], "lobby_emote", {"kind": "popcorn"})
            act(base, room, ps[3]["id"], ps[3]["token"], "lobby_emote", {"kind": "applause"})
            tv.wait_for_selector(".tv-emote-burst", timeout=6000)
            tv.wait_for_timeout(380)
            tv.screenshot(path=str(still_lobby), timeout=60000)
            frame_idx = dup_frames(still_lobby, frames_dir, frame_idx, SCENE_FRAMES)
            print("SCENE 2/5 Live TV lobby emotes captured", flush=True)

            # Scene 3: Phone Lobby side-by-side (VIP look picker open + Guest borderless emote bar)
            vip_ctx = browser.new_context(viewport={"width": 390, "height": 844})
            ph_vip = vip_ctx.new_page()
            ph_vip.on("pageerror", lambda err: errors.append(f"vip phone pageerror: {err}"))
            ph_vip.on("console", lambda msg: errors.append(f"vip phone console.error: {msg.text}") if msg.type == "error" else None)
            ph_vip.add_init_script(f"sessionStorage.setItem('partyPackBend.session', {json.dumps(json.dumps({'room':room,'player_id':ps[0]['id'],'token':ps[0]['token'],'name':ps[0]['name']}))});")
            ph_vip.goto(f"{base}/", wait_until="domcontentloaded")
            ph_vip.wait_for_selector("#phone-look-picker", timeout=15000)
            ph_vip.wait_for_selector(".phone-emote-bar", timeout=10000)
            ph_vip.evaluate("() => { const d = document.getElementById('phone-look-picker'); if (d) { d.open = true; d.scrollIntoView({ block: 'center' }); } }")
            ph_vip.wait_for_timeout(450)
            vip_png = tmp_dir / "phone_vip.png"
            ph_vip.screenshot(path=str(vip_png), timeout=60000)
            vip_ctx.close()

            g_ctx = browser.new_context(viewport={"width": 390, "height": 844})
            ph_guest = g_ctx.new_page()
            ph_guest.on("pageerror", lambda err: errors.append(f"guest phone pageerror: {err}"))
            ph_guest.on("console", lambda msg: errors.append(f"guest phone console.error: {msg.text}") if msg.type == "error" else None)
            ph_guest.add_init_script(f"sessionStorage.setItem('partyPackBend.session', {json.dumps(json.dumps({'room':room,'player_id':ps[2]['id'],'token':ps[2]['token'],'name':ps[2]['name']}))});")
            ph_guest.goto(f"{base}/", wait_until="domcontentloaded")
            ph_guest.wait_for_selector(".phone-emote-bar", timeout=15000)
            ph_guest.wait_for_timeout(450)
            guest_png = tmp_dir / "phone_guest.png"
            ph_guest.screenshot(path=str(guest_png), timeout=60000)
            g_ctx.close()

            compose_phones_side_by_side(vip_png, guest_png, still_phones)
            frame_idx = dup_frames(still_phones, frames_dir, frame_idx, SCENE_FRAMES)
            print("SCENE 3/5 Phone avatar picker & borderless emote bar captured", flush=True)

            # Scene 4: Quip Clash Game Over Podium Ceremony with Show Awards + live emotes
            act(base, room, vip["id"], vip["token"], "select_game", {"game": "quip_clash"})
            act(base, room, vip["id"], vip["token"], "start_game", {"game": "quip_clash"})
            for _ in range(120):
                st = get_state(base, room, "tv")
                ph = st.get("phase")
                rnd = int(st.get("round", 0))
                if ph == "gameover":
                    break
                if ph == "write":
                    for pl in ps:
                        p_st = get_state(base, room, "player", pl["id"])
                        if p_st.get("phase") != "write":
                            break
                        for pr in p_st.get("view", {}).get("prompts", []):
                            act(base, room, pl["id"], pl["token"], "submit", {"slot": pr["slot"], "text": f"{pl['name']} wins round {rnd}"})
                    if get_state(base, room, "tv").get("phase") == "write":
                        act(base, room, vip["id"], vip["token"], "skip_timer", {})
                elif ph == "vote":
                    cur = st.get("view", {}).get("cursor")
                    for idx, pl in enumerate(ps):
                        p_st = get_state(base, room, "player", pl["id"])
                        pv = p_st.get("view", {})
                        if p_st.get("phase") != "vote" or pv.get("cursor") != cur:
                            break
                        opts = pv.get("options", [])
                        if pv.get("can_vote") and opts:
                            act(base, room, pl["id"], pl["token"], "vote", {"choice": opts[idx % len(opts)]["id"]})
                    st_after = get_state(base, room, "tv")
                    if st_after.get("phase") == "vote" and st_after.get("view", {}).get("cursor") == cur:
                        act(base, room, vip["id"], vip["token"], "skip_timer", {})
                else:
                    act(base, room, vip["id"], vip["token"], "skip_timer", {})
                time.sleep(0.03)
            wait_phase(tv, "quip_clash", "gameover", timeout=20000)
            tv.wait_for_selector(".podium-awards-strip", timeout=12000)
            wait_stage_settled(tv)
            tv.wait_for_timeout(500)
            # Trigger celebratory emotes on gameover podium
            act(base, room, ps[0]["id"], ps[0]["token"], "lobby_emote", {"kind": "confetti"})
            act(base, room, ps[1]["id"], ps[1]["token"], "lobby_emote", {"kind": "applause"})
            tv.wait_for_selector(".tv-emote-burst", timeout=6000)
            tv.wait_for_timeout(620)
            ov4 = tv.evaluate("() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight })")
            print(f"SCENE 4 DOM size: {ov4}", flush=True)
            tv.screenshot(path=str(still_podium), timeout=60000)
            frame_idx = dup_frames(still_podium, frames_dir, frame_idx, SCENE_FRAMES)
            print("SCENE 4/5 Quip Clash Podium Awards + emotes captured", flush=True)

            # Scene 5: Maraton Game Over Podium (goal 10 km -> quick real solo hits!)
            act(base, room, vip["id"], vip["token"], "back_to_lobby", {})
            room_m, psm = make_room(base, 5, "en")
            vip_m = psm[0]
            by_id = {x["id"]: x for x in psm}
            act(base, room_m, vip_m["id"], vip_m["token"], "select_game", {"game": "maraton"})
            act(base, room_m, vip_m["id"], vip_m["token"], "start_game", {"game": "maraton"})
            tv.goto(f"{base}/tv?room={room_m}&skip_intro=1", wait_until="domcontentloaded")
            tv.wait_for_selector("#stage-main", timeout=20000)
            cats = ["science", "history", "geography", "arts", "sports", "general"]
            goal_set = False
            for step in range(160):
                stm = get_state(base, room_m, "tv")
                ph = stm.get("phase")
                vm = stm.get("view", {})
                if ph == "gameover":
                    break
                if ph == "pick_cat":
                    if not goal_set:
                        act(base, room_m, vip_m["id"], vip_m["token"], "set_goal", {"goal": 10})
                        goal_set = True
                    ap = by_id[str(vm.get("active_pid", ""))]
                    act(base, room_m, ap["id"], ap["token"], "pick_cat", {"cat": cats[step % len(cats)], "level": 1})
                elif ph == "answer":
                    ap = by_id[str(vm.get("active_pid", ""))]
                    pv = get_state(base, room_m, "player", ap["id"]).get("view", {})
                    q_it = find_maraton_item(str(pv.get("question_en", "")), deck)
                    ans = str(q_it["sub_en"]).split("|")[0].strip()
                    p_idx = psm.index(ap)
                    if ap["id"] == vip_m["id"] or p_idx == 1 or (p_idx == 2 and step % 2 == 0):
                        act(base, room_m, ap["id"], ap["token"], "submit_solo", {"text": ans})
                    else:
                        act(base, room_m, ap["id"], ap["token"], "submit_solo", {"text": "wrong answer xyz"})
                else:
                    act(base, room_m, vip_m["id"], vip_m["token"], "skip_timer", {})
                time.sleep(0.02)
            st_final = get_state(base, room_m, "tv")
            assert st_final.get("phase") == "gameover", f"Maraton did not reach gameover: phase={st_final.get('phase')} view={st_final.get('view')}"
            wait_phase(tv, "maraton", "gameover", timeout=20000)
            tv.wait_for_selector(".podium-awards-strip", timeout=12000)
            wait_stage_settled(tv)
            tv.wait_for_timeout(600)
            ov5 = tv.evaluate("() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight })")
            print(f"SCENE 5 DOM size: {ov5}", flush=True)
            tv.screenshot(path=str(still_maraton), timeout=60000)
            frame_idx = dup_frames(still_maraton, frames_dir, frame_idx, SCENE_FRAMES)
            print("SCENE 5/5 Maraton Podium Awards captured", flush=True)

            tv_ctx.close()
            browser.close()

        raw_webm = tmp_dir / "v96_raw.webm"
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
            ("lobby.mp3", 0.0, "tv_signal_lock.mp3", 0.16),
            ("lobby.mp3", 4.0, "quip_slam.mp3", 4.18),
            ("quip_clash.mp3", 8.0, "tv_signal_lock.mp3", 8.18),
            ("podium.mp3", 12.0, "podium_fanfare.mp3", 12.16),
            ("maraton.mp3", 16.0, "podium_fanfare.mp3", 16.16),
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
        print(f"V96_FRAMES={frame_idx} ERRORS={len(errors)}", flush=True)
        for e in errors:
            print("ERR:", e, flush=True)
        assert len(errors) == 0, f"Browser errors during v9.6.0 recording: {errors}"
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
