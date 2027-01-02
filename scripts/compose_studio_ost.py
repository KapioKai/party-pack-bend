#!/usr/bin/env python3
"""TV Slop v9.2.0 — Studio-Sampled Multi-Track OST & Broadcast Stinger Composer.

Pure-Python MIDI Type-1 generator -> FluidSynth 2.3 (MuseScore_General_Full.sf3,
with FluidR3_GM.sf2 fallback) -> exact tail-folded seamless loop -> ffmpeg
broadcast mastering (EQ + compression + EBU R128 loudnorm) -> web/music/*.mp3.

Zero pip dependencies required.
"""

from __future__ import annotations

import array
import json
import math
import pathlib
import random
import struct
import subprocess
import sys
import tempfile
import wave

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "web" / "music"
STING_DIR = OUT_DIR / "stings"
SF_CANDIDATES = (
    pathlib.Path("/usr/share/sounds/sf3/MuseScore_General_Full.sf3"),
    pathlib.Path("/usr/share/sounds/sf2/FluidR3_GM.sf2"),
    pathlib.Path("/usr/share/sounds/sf2/TimGM6mb.sf2"),
)

TPQN = 480
SR = 44100


# ---------------------------------------------------------------------------
# Pure-Python MIDI Type-1 Writer
# ---------------------------------------------------------------------------
def _vlq(n: int) -> bytes:
    n = max(0, int(n))
    out = [n & 0x7F]
    n >>= 7
    while n:
        out.append((n & 0x7F) | 0x80)
        n >>= 7
    out.reverse()
    return bytes(out)


class MidiSong:
    def __init__(self, bpm: float, beats_per_bar: int = 4, swing: float = 0.0, seed: int = 42):
        self.bpm = float(bpm)
        self.beats_per_bar = int(beats_per_bar)
        self.bar_ticks = self.beats_per_bar * TPQN
        self.swing = float(swing)  # 0.0 straight, 0.12..0.28 jazz swing on 8ths
        self.rng = random.Random(seed)
        self.tracks: list[list[tuple[int, int, bytes]]] = []

    def add_track(
        self,
        name: str,
        channel: int,
        program: int,
        vol: int = 100,
        pan: int = 64,
        reverb: int = 38,
        chorus: int = 12,
    ) -> list[tuple[int, int, bytes]]:
        ev: list[tuple[int, int, bytes]] = []
        nm = name.encode("ascii", errors="ignore")
        ev.append((0, 0, b"\xFF\x03" + _vlq(len(nm)) + nm))
        ch = channel & 0x0F
        if ch != 9:
            ev.append((0, 1, bytes([0xC0 | ch, program & 0x7F])))
        ev.append((0, 2, bytes([0xB0 | ch, 7, max(0, min(127, vol))])))
        ev.append((0, 3, bytes([0xB0 | ch, 10, max(0, min(127, pan))])))
        ev.append((0, 4, bytes([0xB0 | ch, 91, max(0, min(127, reverb))])))
        ev.append((0, 5, bytes([0xB0 | ch, 93, max(0, min(127, chorus))])))
        self.tracks.append(ev)
        return ev

    def _swing_tick(self, beat_pos: float) -> int:
        raw = beat_pos * TPQN
        if self.swing > 0.0:
            frac = beat_pos - math.floor(beat_pos)
            # Push offbeat eighth notes (frac ~ 0.5) subtly late
            if 0.44 <= frac <= 0.56:
                raw += self.swing * (TPQN * 0.5)
        return max(0, int(round(raw)))

    def note(
        self,
        tr: list[tuple[int, int, bytes]],
        ch: int,
        pitch: int,
        start_beat: float,
        dur_beats: float,
        vel: int = 90,
        human_t: int = 5,
        human_v: int = 6,
    ) -> None:
        if pitch < 0 or pitch > 127 or dur_beats <= 0:
            return
        t0 = self._swing_tick(start_beat)
        if human_t > 0 and ch != 9:
            t0 = max(0, t0 + self.rng.randint(-human_t, human_t))
        elif human_t > 0:
            t0 = max(0, t0 + self.rng.randint(-min(3, human_t), min(3, human_t)))
        t1 = max(t0 + 18, t0 + int(round(dur_beats * TPQN)))
        v = max(18, min(127, int(vel + (self.rng.randint(-human_v, human_v) if human_v else 0))))
        c = ch & 0x0F
        tr.append((t0, 20, bytes([0x90 | c, pitch & 0x7F, v])))
        tr.append((t1, 10, bytes([0x80 | c, pitch & 0x7F, 0])))

    def chord(
        self,
        tr: list[tuple[int, int, bytes]],
        ch: int,
        pitches: list[int],
        start_beat: float,
        dur_beats: float,
        vel: int = 78,
        strum: float = 0.015,
    ) -> None:
        for i, p in enumerate(pitches):
            self.note(tr, ch, p, start_beat + i * strum, max(0.08, dur_beats - i * strum * 0.4), vel - (2 if i == 0 else 0), human_t=6, human_v=5)

    def to_bytes(self) -> bytes:
        mpqn = int(round(60_000_000 / self.bpm))
        meta: list[tuple[int, int, bytes]] = [
            (0, 0, b"\xFF\x58\x04" + bytes([self.beats_per_bar, 2, 24, 8])),
            (0, 1, b"\xFF\x51\x03" + mpqn.to_bytes(3, "big")),
        ]
        all_tracks = [meta] + self.tracks
        chunks = [struct.pack(">4sLHHH", b"MThd", 6, 1, len(all_tracks), TPQN)]
        for evs in all_tracks:
            evs_sorted = sorted(evs, key=lambda x: (x[0], x[1]))
            body = bytearray()
            last_t = 0
            for t, _, data in evs_sorted:
                dt = max(0, t - last_t)
                body.extend(_vlq(dt))
                body.extend(data)
                last_t = t
            body.extend(b"\x00\xFF\x2F\x00")
            chunks.append(struct.pack(">4sL", b"MTrk", len(body)) + bytes(body))
        return b"".join(chunks)


# ---------------------------------------------------------------------------
# Harmonic & GM Instrument Helpers
# ---------------------------------------------------------------------------
# GM Drums (Ch 9)
KICK = 36
SIDE = 37
SNARE = 38
CLAP = 39
HH_C = 42
HH_P = 44
HH_O = 46
TOM_L = 45
TOM_M = 47
TOM_H = 50
CRASH = 49
RIDE = 51
RIDE_BELL = 53
TAMB = 54
COWBELL = 56
BONGO_H = 60
BONGO_L = 61
CONGA_H = 63
CONGA_L = 64
SHAKER = 70
WOOD_H = 76
WOOD_L = 77
CABASA = 69
TRIA_O = 81
MARACAS = 70

CHORD_QUALITIES: dict[str, list[int]] = {
    "maj": [0, 4, 7],
    "min": [0, 3, 7],
    "maj7": [0, 4, 7, 11],
    "maj9": [0, 4, 7, 11, 14],
    "6": [0, 4, 7, 9],
    "m7": [0, 3, 7, 10],
    "m9": [0, 3, 7, 10, 14],
    "7": [0, 4, 7, 10],
    "9": [0, 4, 7, 10, 14],
    "13": [0, 4, 7, 10, 14, 21],
    "m7b5": [0, 3, 6, 10],
    "dim7": [0, 3, 6, 9],
    "sus4": [0, 5, 7],
    "7sus": [0, 5, 7, 10],
    "pow": [0, 7, 12],
}

NOTE_MAP = {"C": 0, "Db": 1, "C#": 1, "D": 2, "Eb": 3, "D#": 3, "E": 4, "F": 5, "Gb": 6, "F#": 6, "G": 7, "Ab": 8, "G#": 8, "A": 9, "Bb": 10, "A#": 10, "B": 11}


def chord_notes(root_name: str, qual: str, octave: int = 4) -> list[int]:
    r = (octave + 1) * 12 + NOTE_MAP[root_name]
    return [r + iv for iv in CHORD_QUALITIES[qual]]


def root_midi(root_name: str, octave: int = 2) -> int:
    return (octave + 1) * 12 + NOTE_MAP[root_name]


def parse_motif(tokens: list[tuple[int | str | None, float, float, int]]) -> list[tuple[int | None, float, float, int]]:
    out = []
    for p, off, dur, vel in tokens:
        if p is None:
            out.append((None, off, dur, vel))
        elif isinstance(p, int):
            out.append((p, off, dur, vel))
        else:
            name, octv = p[:-1], int(p[-1])
            out.append((root_midi(name, octv), off, dur, vel))
    return out


# ---------------------------------------------------------------------------
# Groove & Arrangement Builders
# ---------------------------------------------------------------------------
def add_funk_drums(s: MidiSong, tr, bars: int, intense_b: bool = True, ghost: bool = True):
    for b in range(bars):
        o = b * 4.0
        is_fill = (b % 4 == 3)
        is_b = b >= 8
        if b % 8 == 0:
            s.note(tr, 9, CRASH, o, 1.5, 92 if is_b else 78)
        for st in range(8):
            bt = o + st * 0.5
            s.note(tr, 9, HH_O if (st == 6 and not is_fill) else HH_C, bt, 0.25, 76 if st % 2 == 0 else 58)
            if is_b and intense_b:
                s.note(tr, 9, TAMB, bt, 0.2, 48 if st % 2 == 0 else 36)
        s.note(tr, 9, KICK, o + 0.0, 0.35, 108)
        s.note(tr, 9, KICK, o + 1.5, 0.3, 88)
        s.note(tr, 9, KICK, o + 2.5 if b % 2 == 0 else o + 2.0, 0.3, 102)
        s.note(tr, 9, SNARE, o + 1.0, 0.3, 106)
        s.note(tr, 9, SNARE, o + 3.0, 0.3, 110)
        if ghost:
            s.note(tr, 9, SNARE, o + 1.75, 0.15, 42)
            s.note(tr, 9, SNARE, o + 2.25, 0.15, 38)
        if is_b and intense_b:
            s.note(tr, 9, CLAP, o + 1.0, 0.2, 74)
            s.note(tr, 9, CLAP, o + 3.0, 0.2, 78)
        if is_fill:
            s.note(tr, 9, TOM_H, o + 3.25, 0.2, 86)
            s.note(tr, 9, TOM_M, o + 3.50, 0.2, 92)
            s.note(tr, 9, TOM_L, o + 3.75, 0.22, 98)


def add_swing_drums(s: MidiSong, tr, bars: int, ride_heavy: bool = True, fast: bool = False):
    for b in range(bars):
        o = b * 4.0
        is_b = b >= 8
        is_fill = (b % 4 == 3)
        if b % 8 == 0:
            s.note(tr, 9, CRASH, o, 1.5, 76 if not is_b else 90)
        # Classic spang-a-lang ride
        s.note(tr, 9, RIDE_BELL if (is_b and ride_heavy and b % 2 == 0) else RIDE, o + 0.0, 0.6, 86)
        s.note(tr, 9, RIDE, o + 1.0, 0.5, 82)
        s.note(tr, 9, RIDE, o + 1.5, 0.3, 68)
        s.note(tr, 9, RIDE, o + 2.0, 0.5, 86)
        s.note(tr, 9, RIDE, o + 3.0, 0.5, 82)
        s.note(tr, 9, RIDE, o + 3.5, 0.3, 70)
        # Hi-hat chick on 2 & 4
        s.note(tr, 9, HH_P, o + 1.0, 0.2, 78)
        s.note(tr, 9, HH_P, o + 3.0, 0.2, 80)
        # Feather kick
        s.note(tr, 9, KICK, o + 0.0, 0.3, 74 if not fast else 92)
        s.note(tr, 9, KICK, o + 2.0, 0.3, 68 if not fast else 86)
        if is_fill:
            s.note(tr, 9, SNARE, o + 2.5, 0.2, 72)
            s.note(tr, 9, SNARE, o + 3.0, 0.2, 88)
            s.note(tr, 9, TOM_M, o + 3.5, 0.2, 92)
            s.note(tr, 9, KICK, o + 3.5, 0.2, 88)
        elif b % 2 == 1:
            s.note(tr, 9, SIDE if not fast else SNARE, o + 3.5, 0.2, 66 if not fast else 84)


def add_bossa_drums(s: MidiSong, tr, bars: int):
    clave = [0.0, 1.5, 3.0, 4.5, 6.0]  # 2-bar bossa clave
    for b in range(bars):
        o = b * 4.0
        for st in range(8):
            s.note(tr, 9, SHAKER, o + st * 0.5, 0.2, 56 if st % 2 == 0 else 40)
            if b >= 8 or st % 2 == 0:
                s.note(tr, 9, HH_C, o + st * 0.5, 0.2, 48 if st % 2 == 0 else 36)
        s.note(tr, 9, KICK, o + 0.0, 0.35, 86)
        s.note(tr, 9, KICK, o + 1.5, 0.25, 66)
        s.note(tr, 9, KICK, o + 2.0, 0.35, 84)
        s.note(tr, 9, KICK, o + 3.5, 0.25, 66)
        if b % 2 == 0:
            for c_bt in clave:
                if c_bt < 8.0:
                    s.note(tr, 9, SIDE, o + c_bt, 0.18, 74)
        if b % 8 == 7:
            s.note(tr, 9, BONGO_H, o + 3.0, 0.2, 68)
            s.note(tr, 9, BONGO_L, o + 3.5, 0.2, 74)


def add_rock_drums(s: MidiSong, tr, bars: int):
    for b in range(bars):
        o = b * 4.0
        is_b = b >= 8
        is_fill = (b % 4 == 3)
        if b % 4 == 0:
            s.note(tr, 9, CRASH, o, 1.8, 102 if is_b else 92)
        for st in range(8):
            s.note(tr, 9, RIDE if is_b else HH_O, o + st * 0.5, 0.3, 88 if st % 2 == 0 else 72)
        s.note(tr, 9, KICK, o + 0.0, 0.35, 118)
        s.note(tr, 9, KICK, o + 0.5, 0.25, 92)
        s.note(tr, 9, KICK, o + 2.0, 0.35, 114)
        if is_b:
            s.note(tr, 9, KICK, o + 2.5, 0.25, 96)
        s.note(tr, 9, SNARE, o + 1.0, 0.3, 118)
        s.note(tr, 9, SNARE, o + 3.0, 0.3, 120)
        if is_fill:
            s.note(tr, 9, SNARE, o + 3.25, 0.2, 98)
            s.note(tr, 9, TOM_H, o + 3.5, 0.2, 106)
            s.note(tr, 9, TOM_L, o + 3.75, 0.22, 112)


def add_ska_drums(s: MidiSong, tr, bars: int):
    for b in range(bars):
        o = b * 4.0
        is_b = b >= 8
        if b % 8 == 0:
            s.note(tr, 9, CRASH, o, 1.4, 94)
        for st in range(8):
            s.note(tr, 9, HH_O if st % 2 == 1 else HH_C, o + st * 0.5, 0.22, 82 if st % 2 == 1 else 62)
        s.note(tr, 9, KICK, o + 0.0, 0.3, 108)
        s.note(tr, 9, KICK, o + 1.0, 0.3, 100)
        s.note(tr, 9, KICK, o + 2.0, 0.3, 108)
        s.note(tr, 9, KICK, o + 3.0, 0.3, 100)
        s.note(tr, 9, SNARE, o + 1.0, 0.25, 104)
        s.note(tr, 9, SNARE, o + 3.0, 0.25, 108)
        if is_b:
            s.note(tr, 9, COWBELL, o + 0.5, 0.2, 66)
            s.note(tr, 9, COWBELL, o + 2.5, 0.2, 68)
        if b % 4 == 3:
            s.note(tr, 9, SNARE, o + 3.25, 0.18, 92)
            s.note(tr, 9, SNARE, o + 3.5, 0.18, 98)
            s.note(tr, 9, SNARE, o + 3.75, 0.18, 106)


def add_fiesta_drums(s: MidiSong, tr, bars: int):
    for b in range(bars):
        o = b * 4.0
        is_b = b >= 8
        if b % 8 == 0:
            s.note(tr, 9, CRASH, o, 1.5, 86)
        s.note(tr, 9, KICK, o + 0.0, 0.35, 104)
        s.note(tr, 9, KICK, o + 1.5, 0.3, 86)
        s.note(tr, 9, KICK, o + 2.0, 0.35, 100)
        s.note(tr, 9, KICK, o + 3.5, 0.3, 88)
        for st in range(8):
            s.note(tr, 9, MARACAS, o + st * 0.5, 0.18, 72 if st % 2 == 0 else 50)
        # Conga tumbao
        s.note(tr, 9, CONGA_H, o + 1.0, 0.25, 88)
        s.note(tr, 9, CONGA_L, o + 2.0, 0.28, 92)
        s.note(tr, 9, CONGA_L, o + 2.5, 0.25, 84)
        s.note(tr, 9, CONGA_H, o + 3.5, 0.22, 82)
        if is_b:
            s.note(tr, 9, TAMB, o + 1.0, 0.2, 68)
            s.note(tr, 9, TAMB, o + 3.0, 0.2, 72)
            s.note(tr, 9, COWBELL, o + 0.0, 0.2, 64)
            s.note(tr, 9, COWBELL, o + 2.0, 0.2, 66)
        if b % 4 == 3:
            s.note(tr, 9, BONGO_H, o + 3.0, 0.2, 88)
            s.note(tr, 9, BONGO_H, o + 3.25, 0.2, 92)
            s.note(tr, 9, BONGO_L, o + 3.5, 0.2, 96)
            s.note(tr, 9, BONGO_L, o + 3.75, 0.2, 98)


def add_waltz_perc(s: MidiSong, tr, bars: int):
    for b in range(bars):
        o = b * 3.0
        if b % 8 == 0:
            s.note(tr, 9, TRIA_O, o, 1.4, 58)
        if b >= 8:
            s.note(tr, 9, SHAKER, o + 1.0, 0.3, 40)
            s.note(tr, 9, SHAKER, o + 2.0, 0.3, 44)
        if b % 4 == 3:
            s.note(tr, 9, TRIA_O, o + 2.0, 1.0, 48)


def walk_bass(s: MidiSong, tr, ch: int, prog: list[tuple[str, str]], style: str = "funk"):
    for b, (rname, qual) in enumerate(prog):
        next_r = root_midi(prog[(b + 1) % len(prog)][0], 2)
        r = root_midi(rname, 2)
        cns = chord_notes(rname, qual, 2)
        fifth = cns[2] if len(cns) > 2 else r + 7
        third = cns[1] if len(cns) > 1 else r + 4
        approach = next_r - 1 if (b % 2 == 0) else next_r + 1
        o = b * 4.0
        if style == "funk":
            s.note(tr, ch, r, o + 0.0, 0.45, 108)
            s.note(tr, ch, r + 12, o + 0.75, 0.22, 82)
            s.note(tr, ch, fifth, o + 1.5, 0.38, 96)
            s.note(tr, ch, third + 12 if r < 40 else third, o + 2.0, 0.32, 92)
            s.note(tr, ch, r, o + 2.5, 0.42, 104)
            s.note(tr, ch, approach, o + 3.5, 0.38, 94)
        elif style == "walk":
            s.note(tr, ch, r, o + 0.0, 0.88, 100)
            s.note(tr, ch, third, o + 1.0, 0.88, 90)
            s.note(tr, ch, fifth, o + 2.0, 0.88, 96)
            s.note(tr, ch, approach, o + 3.0, 0.88, 92)
        elif style == "bossa":
            s.note(tr, ch, r, o + 0.0, 1.35, 98)
            s.note(tr, ch, fifth, o + 1.5, 0.42, 82)
            s.note(tr, ch, fifth, o + 2.0, 1.35, 94)
            s.note(tr, ch, approach, o + 3.5, 0.42, 80)
        elif style == "rock":
            for st in range(8):
                p = r if st < 6 else (fifth if st == 6 else approach)
                s.note(tr, ch, p, o + st * 0.5, 0.42, 112 if st % 2 == 0 else 94)
        elif style == "spy":
            s.note(tr, ch, r, o + 0.0, 0.45, 104)
            s.note(tr, ch, r + 3, o + 0.5, 0.42, 92)
            s.note(tr, ch, r + 6 if b % 2 == 1 else r + 5, o + 1.0, 0.45, 96)
            s.note(tr, ch, r + 7, o + 1.5, 0.45, 102)
            s.note(tr, ch, r, o + 2.0, 0.45, 100)
            s.note(tr, ch, fifth, o + 2.5, 0.45, 92)
            s.note(tr, ch, approach, o + 3.5, 0.42, 96)
        elif style == "fiesta":
            s.note(tr, ch, r, o + 0.0, 0.9, 106)
            s.note(tr, ch, fifth, o + 1.0, 0.45, 86)
            s.note(tr, ch, fifth, o + 1.5, 0.45, 92)
            s.note(tr, ch, fifth - 12 if fifth > 46 else fifth, o + 2.0, 0.9, 100)
            s.note(tr, ch, approach, o + 3.0, 0.85, 94)


def play_melody(s: MidiSong, tr, ch: int, notes: list[tuple[int | None, float, float, int]], bar_offset: int = 0, bpb: int = 4, transpose: int = 0):
    base = bar_offset * bpb
    for pitch, off, dur, vel in notes:
        if pitch is not None:
            s.note(tr, ch, pitch + transpose, base + off, dur, vel, human_t=6, human_v=6)


# ---------------------------------------------------------------------------
# 14 Distinct Broadcast-Grade 16-Bar Game-World Compositions
# ---------------------------------------------------------------------------
def build_lobby() -> MidiSong:
    # Late-night TV talk-show funk-jazz (114 BPM, Bb major/mixolydian)
    s = MidiSong(114, 4, swing=0.14, seed=101)
    prog = [
        ("Bb", "9"), ("Eb", "9"), ("Bb", "maj9"), ("F", "13"),
        ("G", "m9"), ("C", "9"), ("Cm", "m9") if False else ("C", "m9"), ("F", "13"),
        ("Eb", "maj9"), ("E", "dim7"), ("Bb", "maj9"), ("G", "7"),
        ("C", "m9"), ("F", "13"), ("Bb", "maj9"), ("F", "9"),
    ]
    drums = s.add_track("Drums", 9, 0, vol=102, pan=64, reverb=34)
    bass = s.add_track("SlapBass", 0, 36, vol=104, pan=60, reverb=16)
    rhodes = s.add_track("Rhodes", 1, 4, vol=82, pan=44, reverb=46, chorus=26)
    brass = s.add_track("Brass", 2, 61, vol=90, pan=82, reverb=48)
    guitar = s.add_track("MutedGtr", 3, 28, vol=72, pan=36, reverb=30)
    sax = s.add_track("AltoSax", 4, 65, vol=88, pan=74, reverb=52)

    add_funk_drums(s, drums, 16)
    walk_bass(s, bass, 0, prog, "funk")
    for b, (r, q) in enumerate(prog):
        o = b * 4.0
        cn = chord_notes(r, q, 4)[:4]
        s.chord(rhodes, 1, cn, o + 0.0, 1.4, 72)
        s.chord(rhodes, 1, cn, o + 2.5, 1.2, 68)
        for st in (0.5, 1.5, 2.5, 3.5):
            s.chord(guitar, 3, cn[:3], o + st, 0.22, 62 if st in (0.5, 2.5) else 50, strum=0.008)
        if b % 2 == 0 or b in (7, 15):
            s.chord(brass, 2, [n + 12 for n in cn[:3]], o + 1.5, 0.35, 88)
            s.chord(brass, 2, [n + 12 for n in cn[:3]], o + 3.0, 0.45 if b % 4 == 3 else 0.28, 92)

    hook_a = parse_motif([
        ("F5", 0.0, 0.45, 96), ("D5", 0.5, 0.4, 88), ("Bb4", 1.0, 0.65, 94), ("C5", 2.0, 0.4, 86), ("D5", 2.5, 0.9, 98),
        ("Eb5", 4.0, 0.45, 96), ("C5", 4.5, 0.4, 88), ("G4", 5.0, 0.65, 90), ("Bb4", 6.0, 0.4, 86), ("C5", 6.5, 0.9, 94),
        ("D5", 8.0, 0.4, 96), ("F5", 8.5, 0.5, 100), ("G5", 9.5, 0.5, 102), ("F5", 10.5, 0.45, 92), ("D5", 11.0, 0.7, 94),
        ("C5", 12.0, 0.45, 92), ("D5", 12.5, 0.4, 90), ("Eb5", 13.0, 0.55, 96), ("F5", 14.0, 0.4, 100), ("D5", 14.5, 0.9, 92),
    ])
    hook_b = parse_motif([
        ("G5", 0.0, 0.6, 102), ("F5", 0.75, 0.4, 94), ("Eb5", 1.5, 0.85, 98), ("D5", 2.5, 0.4, 90), ("C5", 3.0, 0.7, 94),
        ("D5", 4.0, 0.5, 96), ("Eb5", 4.5, 0.4, 90), ("F5", 5.0, 0.85, 100), ("G5", 6.5, 0.5, 96), ("A5", 7.0, 0.75, 104),
        ("Bb5", 8.0, 0.7, 106), ("A5", 9.0, 0.4, 94), ("G5", 9.5, 0.45, 96), ("F5", 10.0, 0.8, 102), ("D5", 11.0, 0.7, 92),
        ("Eb5", 12.0, 0.45, 94), ("D5", 12.5, 0.4, 90), ("C5", 13.0, 0.65, 96), ("Bb4", 14.0, 0.5, 94), ("F5", 15.0, 0.8, 100),
    ])
    play_melody(s, sax, 4, hook_a, 0)
    play_melody(s, sax, 4, hook_a, 4, transpose=0)
    play_melody(s, sax, 4, hook_b, 8)
    play_melody(s, sax, 4, hook_b, 12, transpose=0)
    return s


def build_quip_clash() -> MidiSong:
    # Comedy theater funk-vaudeville (122 BPM, F major)
    s = MidiSong(122, 4, swing=0.10, seed=102)
    prog = [
        ("F", "7"), ("Bb", "9"), ("F", "6"), ("C", "9"),
        ("D", "m7"), ("G", "9"), ("C", "7"), ("C", "13"),
        ("Bb", "maj9"), ("B", "dim7"), ("F", "6"), ("D", "7"),
        ("G", "m9"), ("C", "13"), ("F", "6"), ("C", "9"),
    ]
    drums = s.add_track("Drums", 9, 0, vol=104, pan=64, reverb=32)
    bass = s.add_track("FingerBass", 0, 33, vol=106, pan=62, reverb=14)
    clav = s.add_track("Clavinet", 1, 7, vol=82, pan=42, reverb=22)
    brass = s.add_track("Trumpet", 2, 56, vol=90, pan=84, reverb=42)
    xylo = s.add_track("Xylophone", 3, 13, vol=76, pan=34, reverb=36)
    organ = s.add_track("Organ", 4, 18, vol=68, pan=74, reverb=36, chorus=18)

    add_funk_drums(s, drums, 16)
    walk_bass(s, bass, 0, prog, "funk")
    for b, (r, q) in enumerate(prog):
        o = b * 4.0
        cn = chord_notes(r, q, 4)[:4]
        s.chord(organ, 4, cn, o, 3.6 if b < 8 else 1.8, 56)
        if b >= 8:
            s.chord(organ, 4, cn, o + 2.0, 1.6, 60)
        for st in (0.0, 0.75, 1.5, 2.5, 3.25):
            s.chord(clav, 1, cn[:3], o + st, 0.24, 80 if st in (0.0, 2.5) else 66, strum=0.005)
        if b % 4 == 3:
            s.chord(brass, 2, [n + 12 for n in cn[:3]], o + 2.5, 0.35, 96)
            s.chord(brass, 2, [n + 12 for n in cn[:3]], o + 3.0, 0.55, 104)

    mel_a = parse_motif([
        ("C5", 0.0, 0.35, 100), ("D5", 0.5, 0.35, 96), ("F5", 1.0, 0.65, 104), ("A5", 2.0, 0.4, 98), ("G5", 2.5, 0.45, 96), ("F5", 3.0, 0.6, 94),
        ("D5", 4.0, 0.4, 96), ("F5", 4.5, 0.35, 94), ("G5", 5.0, 0.6, 100), ("Bb5", 6.0, 0.45, 102), ("A5", 6.5, 0.8, 96),
        ("A5", 8.0, 0.35, 102), ("G5", 8.5, 0.35, 96), ("F5", 9.0, 0.6, 100), ("D5", 10.0, 0.45, 94), ("C5", 10.5, 0.8, 92),
        ("G5", 12.0, 0.35, 100), ("F5", 12.5, 0.35, 96), ("E5", 13.0, 0.4, 94), ("D5", 13.5, 0.4, 92), ("C5", 14.0, 0.8, 98),
    ])
    mel_b = parse_motif([
        ("Bb5", 0.0, 0.45, 104), ("A5", 0.5, 0.4, 96), ("G5", 1.0, 0.55, 100), ("F5", 2.0, 0.4, 94), ("D5", 2.5, 0.85, 98),
        ("B4", 4.0, 0.4, 94), ("D5", 4.5, 0.4, 96), ("F5", 5.0, 0.5, 100), ("Ab5", 5.5, 0.4, 98), ("G5", 6.0, 1.0, 104),
        ("A5", 8.0, 0.45, 106), ("C6", 8.5, 0.45, 108), ("Bb5", 9.5, 0.45, 100), ("A5", 10.0, 0.55, 98), ("G5", 11.0, 0.65, 96),
        ("F5", 12.0, 0.35, 100), ("G5", 12.5, 0.35, 102), ("A5", 13.0, 0.45, 106), ("C6", 13.75, 0.35, 108), ("F5", 14.5, 0.9, 104),
    ])
    play_melody(s, brass, 2, mel_a, 0)
    play_melody(s, xylo, 3, mel_a, 4, transpose=12)
    play_melody(s, brass, 2, mel_b, 8)
    play_melody(s, xylo, 3, mel_b, 12, transpose=12)
    return s


def build_bluffalo() -> MidiSong:
    # Silky 70s TV game-show jazz-funk (106 BPM, D Dorian)
    s = MidiSong(106, 4, swing=0.20, seed=103)
    prog = [
        ("D", "m9"), ("G", "13"), ("D", "m9"), ("G", "13"),
        ("C", "maj9"), ("F", "maj9"), ("E", "m7b5"), ("A", "7"),
        ("G", "m9"), ("C", "13"), ("F", "maj9"), ("Bb", "maj7"),
        ("E", "m9"), ("A", "13"), ("D", "m9"), ("A", "9"),
    ]
    drums = s.add_track("Drums", 9, 0, vol=92, pan=64, reverb=42)
    bass = s.add_track("AcousticBass", 0, 32, vol=104, pan=60, reverb=22)
    rhodes = s.add_track("Rhodes", 1, 4, vol=88, pan=42, reverb=54, chorus=28)
    vibes = s.add_track("Vibraphone", 2, 11, vol=90, pan=78, reverb=56)
    gtr = s.add_track("JazzGtr", 3, 26, vol=72, pan=36, reverb=34)
    flute = s.add_track("Flute", 4, 73, vol=78, pan=70, reverb=58)

    add_swing_drums(s, drums, 16, ride_heavy=False)
    walk_bass(s, bass, 0, prog, "walk")
    for b, (r, q) in enumerate(prog):
        o = b * 4.0
        cn = chord_notes(r, q, 4)[:4]
        s.chord(rhodes, 1, cn, o + 0.0, 2.2, 74)
        s.chord(rhodes, 1, cn, o + 2.5, 1.3, 66)
        s.chord(gtr, 3, cn[:3], o + 1.5, 0.35, 62)
        s.chord(gtr, 3, cn[:3], o + 3.5, 0.32, 58)

    mel_a = parse_motif([
        ("A4", 0.0, 0.7, 88), ("C5", 1.0, 0.45, 84), ("D5", 1.5, 0.9, 92), ("F5", 2.5, 0.65, 96), ("E5", 3.5, 0.45, 84),
        ("D5", 4.0, 0.8, 90), ("B4", 5.0, 0.5, 84), ("G4", 6.0, 0.75, 86), ("A4", 7.0, 0.6, 84),
        ("G5", 8.0, 0.65, 94), ("F5", 9.0, 0.45, 88), ("E5", 9.5, 0.85, 92), ("D5", 11.0, 0.65, 86),
        ("C5", 12.0, 0.6, 88), ("E5", 13.0, 0.55, 90), ("G5", 14.0, 0.6, 94), ("F5", 15.0, 0.75, 86),
    ])
    mel_b = parse_motif([
        ("Bb5", 0.0, 0.7, 96), ("A5", 1.0, 0.5, 90), ("G5", 1.5, 0.8, 94), ("F5", 2.5, 0.55, 88), ("E5", 3.5, 0.45, 84),
        ("F5", 4.0, 0.9, 94), ("D5", 5.5, 0.5, 86), ("A4", 6.5, 0.8, 84),
        ("G5", 8.0, 0.6, 94), ("E5", 9.0, 0.5, 88), ("C#5", 10.0, 0.7, 92), ("E5", 11.0, 0.6, 90),
        ("F5", 12.0, 0.55, 92), ("E5", 12.75, 0.4, 88), ("D5", 13.5, 1.1, 96), ("A4", 15.0, 0.7, 84),
    ])
    play_melody(s, vibes, 2, mel_a, 0)
    play_melody(s, flute, 4, mel_a, 4)
    play_melody(s, vibes, 2, mel_b, 8)
    play_melody(s, flute, 4, mel_b, 12)
    return s


def build_doodle_duel() -> MidiSong:
    # Comic wrestling arena rock-funk (132 BPM, E minor)
    s = MidiSong(132, 4, swing=0.0, seed=104)
    prog = [
        ("E", "pow"), ("E", "pow"), ("G", "pow"), ("A", "pow"),
        ("E", "pow"), ("E", "pow"), ("B", "pow"), ("A", "pow"),
        ("C", "maj"), ("D", "maj"), ("E", "min"), ("E", "min"),
        ("C", "maj"), ("D", "maj"), ("B", "7"), ("B", "7"),
    ]
    drums = s.add_track("Drums", 9, 0, vol=108, pan=64, reverb=34)
    bass = s.add_track("PickBass", 0, 34, vol=106, pan=62, reverb=12)
    gtr = s.add_track("OverdriveGtr", 1, 29, vol=86, pan=38, reverb=26)
    brass = s.add_track("BrassSec", 2, 61, vol=94, pan=84, reverb=44)
    organ = s.add_track("RockOrgan", 3, 18, vol=72, pan=74, reverb=30)

    add_rock_drums(s, drums, 16)
    walk_bass(s, bass, 0, prog, "rock")
    for b, (r, q) in enumerate(prog):
        o = b * 4.0
        cn = chord_notes(r, q, 3)
        s.chord(gtr, 1, cn, o + 0.0, 0.5, 92)
        s.chord(gtr, 1, cn, o + 0.75, 0.35, 80)
        s.chord(gtr, 1, cn, o + 1.5, 0.5, 90)
        s.chord(gtr, 1, cn, o + 2.5, 0.5, 88)
        s.chord(gtr, 1, cn, o + 3.0, 0.45, 92)
        if b >= 8:
            s.chord(organ, 3, chord_notes(r, q, 4), o, 3.6, 66)

    riff_a = parse_motif([
        ("E5", 0.0, 0.45, 108), ("E5", 0.5, 0.35, 96), ("G5", 1.0, 0.55, 110), ("A5", 1.75, 0.45, 106), ("B5", 2.5, 0.9, 112),
        ("A5", 4.0, 0.45, 104), ("G5", 4.5, 0.45, 100), ("E5", 5.0, 0.7, 108), ("D5", 6.0, 0.45, 96), ("E5", 6.5, 0.9, 108),
        ("E5", 8.0, 0.45, 106), ("G5", 8.5, 0.45, 108), ("B5", 9.0, 0.65, 112), ("D6", 10.0, 0.45, 114), ("B5", 10.5, 0.85, 108),
        ("A5", 12.0, 0.45, 106), ("G5", 12.5, 0.45, 104), ("F#5", 13.0, 0.55, 102), ("D#5", 14.0, 0.5, 100), ("E5", 14.75, 0.9, 110),
    ])
    play_melody(s, brass, 2, riff_a, 0)
    play_melody(s, brass, 2, riff_a, 4)
    play_melody(s, brass, 2, riff_a, 8, transpose=3)
    play_melody(s, brass, 2, riff_a, 12)
    return s


def build_vibe_scale() -> MidiSong:
    # Quirky mad-scientist lab groove (116 BPM, C Lydian)
    s = MidiSong(116, 4, swing=0.08, seed=105)
    prog = [
        ("C", "maj9"), ("D", "7"), ("C", "maj9"), ("D", "7"),
        ("E", "m9"), ("F#m" if False else "G", "maj7"), ("A", "m9"), ("D", "9"),
        ("F", "maj7"), ("E", "m7"), ("D", "m9"), ("G", "13"),
        ("C", "maj9"), ("D", "9"), ("B", "m7"), ("E", "7"),
    ]
    drums = s.add_track("Drums", 9, 0, vol=90, pan=64, reverb=32)
    bass = s.add_track("Bassoon", 0, 70, vol=96, pan=58, reverb=26)
    marimba = s.add_track("Marimba", 1, 12, vol=94, pan=44, reverb=38)
    pizz = s.add_track("Pizzicato", 2, 45, vol=88, pan=80, reverb=42)
    celesta = s.add_track("Celesta", 3, 8, vol=78, pan=68, reverb=54)

    for b in range(16):
        o = b * 4.0
        for st in range(8):
            s.note(drums, 9, SHAKER, o + st * 0.5, 0.2, 56 if st % 2 == 0 else 42)
        s.note(drums, 9, WOOD_H if b % 2 == 0 else WOOD_L, o + 1.0, 0.2, 74)
        s.note(drums, 9, WOOD_L, o + 2.5, 0.2, 68)
        s.note(drums, 9, WOOD_H, o + 3.5, 0.2, 72)
        s.note(drums, 9, KICK, o + 0.0, 0.3, 86)
        s.note(drums, 9, KICK, o + 2.0, 0.3, 80)
        if b % 4 == 3:
            s.note(drums, 9, BONGO_H, o + 3.0, 0.2, 78)
            s.note(drums, 9, BONGO_L, o + 3.5, 0.2, 82)
        r, q = prog[b]
        cn = chord_notes(r, q, 4)[:4]
        rn = root_midi(r, 2)
        s.note(bass, 0, rn, o + 0.0, 0.45, 96)
        s.note(bass, 0, rn + 7, o + 1.0, 0.42, 88)
        s.note(bass, 0, rn + 12, o + 2.0, 0.42, 92)
        s.note(bass, 0, rn + 7, o + 3.0, 0.42, 86)
        for st in range(4):
            s.note(pizz, 2, cn[st % len(cn)], o + st + 0.5, 0.3, 76)
        # Bouncy marimba arpeggio
        pat = [0, 2, 1, 3, 2, 1, 3, 0]
        for st in range(8):
            s.note(marimba, 1, cn[pat[st] % len(cn)] + (12 if st in (3, 7) else 0), o + st * 0.5, 0.32, 84 if st % 2 == 0 else 72)

    mel = parse_motif([
        ("E5", 0.0, 0.45, 94), ("F#5", 0.5, 0.45, 96), ("G5", 1.0, 0.65, 100), ("B5", 2.0, 0.5, 96), ("A5", 3.0, 0.65, 92),
        ("F#5", 4.0, 0.5, 94), ("D5", 5.0, 0.5, 88), ("E5", 6.0, 0.8, 96), ("C5", 7.0, 0.7, 86),
        ("G5", 8.0, 0.45, 96), ("A5", 8.5, 0.45, 98), ("B5", 9.0, 0.75, 102), ("D6", 10.0, 0.6, 104), ("C6", 11.0, 0.7, 96),
        ("B5", 12.0, 0.45, 94), ("A5", 12.5, 0.45, 92), ("G5", 13.0, 0.55, 96), ("F#5", 14.0, 0.6, 94), ("E5", 15.0, 0.7, 90),
    ])
    play_melody(s, celesta, 3, mel, 0)
    play_melody(s, celesta, 3, mel, 8)
    return s


def build_slide_sabotage() -> MidiSong:
    # Smooth corporate keynote bossa-nova w/ comedic muted-trumpet winks (112 BPM, Ab major)
    s = MidiSong(112, 4, swing=0.0, seed=106)
    prog = [
        ("Ab", "maj9"), ("Ab", "maj9"), ("Bb", "m9"), ("Eb", "13"),
        ("Ab", "maj9"), ("F", "m9"), ("Bb", "m9"), ("Eb", "9"),
        ("Db", "maj9"), ("Db", "m7"), ("C", "m9"), ("F", "9"),
        ("Bb", "m9"), ("Eb", "13"), ("Ab", "maj9"), ("Eb", "7"),
    ]
    drums = s.add_track("Drums", 9, 0, vol=88, pan=64, reverb=38)
    bass = s.add_track("Bass", 0, 32, vol=100, pan=60, reverb=18)
    nylon = s.add_track("NylonGtr", 1, 24, vol=84, pan=38, reverb=42)
    rhodes = s.add_track("Rhodes", 2, 4, vol=78, pan=74, reverb=48, chorus=22)
    muted = s.add_track("MutedTpt", 3, 59, vol=88, pan=72, reverb=46)

    add_bossa_drums(s, drums, 16)
    walk_bass(s, bass, 0, prog, "bossa")
    for b, (r, q) in enumerate(prog):
        o = b * 4.0
        cn = chord_notes(r, q, 4)[:4]
        for off in (0.0, 1.5, 2.5):
            s.chord(nylon, 1, cn, o + off, 0.55 if off != 1.5 else 0.75, 76)
        s.chord(rhodes, 2, cn, o + 0.0, 3.6, 56)

    mel_a = parse_motif([
        ("C5", 0.0, 0.7, 92), ("Eb5", 1.0, 0.5, 88), ("G5", 1.5, 1.2, 96), ("F5", 3.0, 0.65, 88),
        ("Eb5", 4.0, 0.85, 92), ("C5", 5.5, 0.6, 86), ("Bb4", 6.5, 0.9, 88),
        ("Db5", 8.0, 0.55, 90), ("F5", 8.75, 0.55, 94), ("Ab5", 9.5, 0.85, 98), ("G5", 11.0, 0.65, 92),
        ("F5", 12.0, 0.55, 90), ("Eb5", 12.75, 0.55, 90), ("Bb4", 13.5, 1.2, 94),
    ])
    mel_b = parse_motif([
        ("Ab5", 0.0, 0.7, 96), ("F5", 1.0, 0.5, 88), ("Db5", 1.75, 0.9, 92), ("Eb5", 3.0, 0.65, 88),
        ("F5", 4.0, 0.7, 92), ("Db5", 5.0, 0.55, 86), ("Bb4", 6.0, 1.1, 88),
        ("Eb5", 8.0, 0.65, 94), ("G5", 9.0, 0.55, 96), ("Bb5", 10.0, 0.95, 100), ("Ab5", 11.25, 0.5, 92),
        ("G5", 12.0, 0.55, 94), ("F5", 12.75, 0.5, 90), ("Eb5", 13.5, 1.4, 96),
    ])
    play_melody(s, muted, 3, mel_a, 0)
    play_melody(s, muted, 3, mel_a, 4)
    play_melody(s, muted, 3, mel_b, 8)
    play_melody(s, muted, 3, mel_b, 12)
    return s


def build_clue_babble() -> MidiSong:
    # Slinky spy-caper detective jazz (118 BPM, A minor)
    s = MidiSong(118, 4, swing=0.22, seed=107)
    prog = [
        ("A", "m9"), ("A", "m9"), ("F", "maj7"), ("E", "7"),
        ("A", "m9"), ("D", "m9"), ("B", "m7b5"), ("E", "7"),
        ("D", "m9"), ("G", "13"), ("C", "maj9"), ("F", "maj7"),
        ("B", "m7b5"), ("E", "7"), ("A", "m9"), ("E", "7"),
    ]
    drums = s.add_track("Drums", 9, 0, vol=92, pan=64, reverb=38)
    bass = s.add_track("Upright", 0, 32, vol=108, pan=60, reverb=22)
    vibes = s.add_track("Vibes", 1, 11, vol=86, pan=42, reverb=54)
    clar = s.add_track("Clarinet", 2, 71, vol=90, pan=78, reverb=46)
    brass = s.add_track("MutedBrass", 3, 59, vol=78, pan=68, reverb=44)

    add_swing_drums(s, drums, 16)
    walk_bass(s, bass, 0, prog, "spy")
    for b, (r, q) in enumerate(prog):
        o = b * 4.0
        cn = chord_notes(r, q, 4)[:4]
        s.chord(vibes, 1, cn, o + 0.0, 1.4, 70)
        s.chord(vibes, 1, cn, o + 2.5, 0.9, 62)
        if b % 4 == 3:
            s.chord(brass, 3, [n + 12 for n in cn[:3]], o + 1.5, 0.3, 84)
            s.chord(brass, 3, [n + 12 for n in cn[:3]], o + 3.0, 0.5, 92)

    mel = parse_motif([
        ("E5", 0.0, 0.45, 94), ("F5", 0.5, 0.4, 90), ("E5", 1.0, 0.65, 96), ("C5", 2.0, 0.55, 88), ("A4", 2.75, 0.85, 92),
        ("F5", 4.0, 0.45, 96), ("E5", 4.5, 0.4, 90), ("D5", 5.0, 0.6, 92), ("B4", 6.0, 0.45, 88), ("E5", 6.5, 1.0, 96),
        ("A5", 8.0, 0.5, 100), ("G#5", 8.5, 0.4, 92), ("G5", 9.0, 0.55, 96), ("F5", 10.0, 0.45, 92), ("D5", 10.5, 0.85, 94),
        ("F5", 12.0, 0.4, 94), ("E5", 12.5, 0.4, 92), ("D#5", 13.0, 0.45, 94), ("E5", 13.5, 0.85, 100), ("B4", 15.0, 0.6, 86),
    ])
    play_melody(s, clar, 2, mel, 0)
    play_melody(s, vibes, 1, mel, 4, transpose=12)
    play_melody(s, clar, 2, mel, 8)
    play_melody(s, brass, 3, mel, 12)
    return s


def build_flea_market() -> MidiSong:
    # Whimsical antique-roadshow gypsy jazz (124 BPM, G major)
    s = MidiSong(124, 4, swing=0.22, seed=108)
    prog = [
        ("G", "6"), ("G", "6"), ("E", "7"), ("A", "m7"),
        ("D", "9"), ("D", "9"), ("G", "6"), ("D", "7"),
        ("C", "maj7"), ("C", "m6" if False else "m7"), ("G", "6"), ("E", "7"),
        ("A", "m7"), ("D", "9"), ("G", "6"), ("D", "9"),
    ]
    drums = s.add_track("Drums", 9, 0, vol=82, pan=64, reverb=32)
    bass = s.add_track("Upright", 0, 32, vol=104, pan=60, reverb=20)
    gtr = s.add_track("GypsyGtr", 1, 25, vol=88, pan=40, reverb=30)
    acc = s.add_track("Accordion", 2, 21, vol=92, pan=74, reverb=46, chorus=20)
    violin = s.add_track("Violin", 3, 40, vol=74, pan=84, reverb=48)

    add_swing_drums(s, drums, 16, ride_heavy=False)
    walk_bass(s, bass, 0, prog, "walk")
    for b, (r, q) in enumerate(prog):
        o = b * 4.0
        cn = chord_notes(r, q, 3)[:4]
        # La pompe four-to-the-floor acoustic guitar chops!
        for beat in range(4):
            s.chord(gtr, 1, cn, o + beat, 0.24, 88 if beat % 2 == 1 else 74, strum=0.01)

    mel_a = parse_motif([
        ("B4", 0.0, 0.45, 96), ("D5", 0.5, 0.4, 92), ("G5", 1.0, 0.6, 102), ("E5", 2.0, 0.45, 94), ("D5", 2.5, 0.8, 96),
        ("G#4", 4.0, 0.45, 92), ("B4", 4.5, 0.4, 94), ("D5", 5.0, 0.65, 98), ("C5", 6.0, 0.45, 92), ("A4", 6.5, 0.9, 94),
        ("F#5", 8.0, 0.45, 98), ("E5", 8.5, 0.4, 94), ("D5", 9.0, 0.6, 98), ("C5", 10.0, 0.45, 94), ("A4", 10.5, 0.8, 92),
        ("B4", 12.0, 0.4, 94), ("C5", 12.5, 0.4, 96), ("D5", 13.0, 0.55, 100), ("G5", 14.0, 0.9, 104),
    ])
    mel_b = parse_motif([
        ("E5", 0.0, 0.55, 100), ("G5", 0.75, 0.45, 98), ("B5", 1.5, 0.8, 104), ("A5", 2.5, 0.45, 96), ("G5", 3.0, 0.7, 98),
        ("Eb5", 4.0, 0.55, 96), ("G5", 4.75, 0.45, 96), ("Bb5", 5.5, 0.85, 102), ("G5", 6.75, 0.7, 94),
        ("D5", 8.0, 0.45, 98), ("G5", 8.5, 0.45, 102), ("B5", 9.0, 0.65, 106), ("A5", 10.0, 0.45, 96), ("G5", 10.5, 0.8, 98),
        ("F#5", 12.0, 0.45, 96), ("E5", 12.5, 0.45, 94), ("D5", 13.0, 0.55, 100), ("G5", 14.0, 1.0, 106),
    ])
    play_melody(s, acc, 2, mel_a, 0)
    play_melody(s, violin, 3, mel_a, 4, transpose=12)
    play_melody(s, acc, 2, mel_b, 8)
    play_melody(s, violin, 3, mel_b, 12)
    return s


def build_housemate_chaos() -> MidiSong:
    # Glossy reality-TV pop-funk drama (120 BPM, Eb major)
    s = MidiSong(120, 4, swing=0.04, seed=109)
    prog = [
        ("Eb", "maj9"), ("C", "m9"), ("Ab", "maj9"), ("Bb", "13"),
        ("Eb", "maj9"), ("G", "7"), ("C", "m9"), ("Bb", "9"),
        ("Ab", "maj9"), ("Bb", "9"), ("G", "m7"), ("C", "9"),
        ("F", "m9"), ("Bb", "13"), ("Eb", "maj9"), ("Bb", "7sus"),
    ]
    drums = s.add_track("Drums", 9, 0, vol=104, pan=64, reverb=34)
    bass = s.add_track("SlapBass", 0, 36, vol=108, pan=60, reverb=14)
    ep = s.add_track("EP", 1, 5, vol=82, pan=44, reverb=42, chorus=28)
    sbrass = s.add_track("SynthBrass", 2, 62, vol=88, pan=80, reverb=44)
    lead = s.add_track("TenorSax", 3, 66, vol=88, pan=70, reverb=48)

    add_funk_drums(s, drums, 16)
    walk_bass(s, bass, 0, prog, "funk")
    for b, (r, q) in enumerate(prog):
        o = b * 4.0
        cn = chord_notes(r, q, 4)[:4]
        s.chord(ep, 1, cn, o + 0.0, 1.5, 76)
        s.chord(ep, 1, cn, o + 2.0, 1.5, 72)
        if b % 2 == 0 or b >= 8:
            s.chord(sbrass, 2, [n + 12 for n in cn[:3]], o + 1.5, 0.3, 84)
            s.chord(sbrass, 2, [n + 12 for n in cn[:3]], o + 3.5, 0.35, 88)

    mel = parse_motif([
        ("Bb5", 0.0, 0.45, 100), ("G5", 0.5, 0.4, 94), ("Eb5", 1.0, 0.7, 98), ("F5", 2.0, 0.45, 92), ("G5", 2.5, 0.9, 100),
        ("Ab5", 4.0, 0.45, 102), ("G5", 4.5, 0.4, 96), ("F5", 5.0, 0.65, 98), ("Eb5", 6.0, 0.45, 92), ("F5", 6.5, 0.9, 98),
        ("G5", 8.0, 0.45, 100), ("Bb5", 8.5, 0.45, 104), ("C6", 9.0, 0.75, 108), ("Bb5", 10.25, 0.45, 96), ("G5", 11.0, 0.7, 98),
        ("F5", 12.0, 0.45, 96), ("G5", 12.5, 0.4, 94), ("Ab5", 13.0, 0.55, 100), ("Bb5", 14.0, 0.9, 104),
    ])
    play_melody(s, lead, 3, mel, 0)
    play_melody(s, lead, 3, mel, 4)
    play_melody(s, lead, 3, mel, 8)
    play_melody(s, lead, 3, mel, 12)
    return s


def build_sort_sprint() -> MidiSong:
    # Snappy factory-conveyor brass-ska (134 BPM, C major)
    s = MidiSong(134, 4, swing=0.0, seed=110)
    prog = [
        ("C", "maj"), ("A", "m7"), ("F", "maj"), ("G", "7"),
        ("C", "maj"), ("E", "m7"), ("F", "maj"), ("G", "7"),
        ("A", "m7"), ("F", "maj"), ("C", "maj"), ("G", "7"),
        ("F", "maj"), ("G", "7"), ("C", "maj"), ("G", "7"),
    ]
    drums = s.add_track("Drums", 9, 0, vol=106, pan=64, reverb=30)
    bass = s.add_track("Bass", 0, 33, vol=106, pan=60, reverb=12)
    organ = s.add_track("Organ", 1, 16, vol=82, pan=38, reverb=26)
    gtr = s.add_track("CleanGtr", 2, 27, vol=78, pan=46, reverb=24)
    horns = s.add_track("Trumpet", 3, 56, vol=94, pan=80, reverb=42)
    sax = s.add_track("Tenor", 4, 66, vol=80, pan=72, reverb=40)

    add_ska_drums(s, drums, 16)
    walk_bass(s, bass, 0, prog, "walk")
    for b, (r, q) in enumerate(prog):
        o = b * 4.0
        cn = chord_notes(r, q, 4)[:3]
        # Iconic ska upstroke skanks on 1&, 2&, 3&, 4&
        for st in (0.5, 1.5, 2.5, 3.5):
            s.chord(organ, 1, cn, o + st, 0.22, 82, strum=0.005)
            s.chord(gtr, 2, cn, o + st, 0.18, 76, strum=0.006)

    mel = parse_motif([
        ("E5", 0.0, 0.4, 102), ("G5", 0.5, 0.4, 104), ("C6", 1.0, 0.65, 108), ("B5", 2.0, 0.4, 98), ("A5", 2.5, 0.4, 98), ("G5", 3.0, 0.6, 100),
        ("F5", 4.0, 0.4, 98), ("A5", 4.5, 0.4, 102), ("G5", 5.0, 0.65, 104), ("F5", 6.0, 0.4, 96), ("E5", 6.5, 0.4, 96), ("D5", 7.0, 0.6, 98),
        ("E5", 8.0, 0.4, 102), ("G5", 8.5, 0.4, 104), ("A5", 9.0, 0.65, 106), ("G5", 10.0, 0.4, 98), ("F5", 10.5, 0.4, 96), ("E5", 11.0, 0.6, 98),
        ("D5", 12.0, 0.4, 96), ("F5", 12.5, 0.4, 100), ("G5", 13.0, 0.5, 104), ("B5", 13.5, 0.45, 106), ("C6", 14.25, 0.9, 110),
    ])
    play_melody(s, horns, 3, mel, 0)
    play_melody(s, sax, 4, mel, 4, transpose=-12)
    play_melody(s, horns, 3, mel, 8)
    play_melody(s, sax, 4, mel, 12, transpose=-5)
    return s


def build_chores_from_hell() -> MidiSong:
    # Frantic 1950s retro sitcom big-band swing (140 BPM, Bb major)
    s = MidiSong(140, 4, swing=0.26, seed=111)
    prog = [
        ("Bb", "6"), ("G", "7"), ("C", "m7"), ("F", "9"),
        ("Bb", "6"), ("G", "7"), ("C", "m7"), ("F", "9"),
        ("Bb", "7"), ("Eb", "6"), ("E", "dim7"), ("F", "7"),
        ("D", "7"), ("G", "7"), ("C", "9"), ("F", "9"),
    ]
    drums = s.add_track("Drums", 9, 0, vol=104, pan=64, reverb=34)
    bass = s.add_track("Upright", 0, 32, vol=108, pan=60, reverb=16)
    piano = s.add_track("Piano", 1, 0, vol=82, pan=44, reverb=34)
    brass = s.add_track("BrassSec", 2, 61, vol=96, pan=80, reverb=42)
    xylo = s.add_track("Xylophone", 3, 13, vol=82, pan=36, reverb=38)

    add_swing_drums(s, drums, 16, ride_heavy=True, fast=True)
    walk_bass(s, bass, 0, prog, "walk")
    for b, (r, q) in enumerate(prog):
        o = b * 4.0
        cn = chord_notes(r, q, 4)[:4]
        s.chord(piano, 1, cn, o + 0.0, 0.35, 82)
        s.chord(piano, 1, cn, o + 1.5, 0.35, 76)
        s.chord(piano, 1, cn, o + 2.5, 0.35, 78)
        if b % 2 == 1:
            s.chord(brass, 2, [n + 12 for n in cn[:3]], o + 1.0, 0.35, 96)
            s.chord(brass, 2, [n + 12 for n in cn[:3]], o + 2.5, 0.45, 102)

    mel = parse_motif([
        ("F5", 0.0, 0.4, 104), ("D5", 0.5, 0.35, 98), ("Bb4", 1.0, 0.45, 100), ("G5", 1.5, 0.5, 106), ("F5", 2.5, 0.45, 100), ("D5", 3.0, 0.5, 96),
        ("Eb5", 4.0, 0.4, 102), ("G5", 4.5, 0.4, 104), ("F5", 5.0, 0.55, 106), ("D5", 6.0, 0.4, 98), ("C5", 6.5, 0.8, 96),
        ("D5", 8.0, 0.4, 100), ("F5", 8.5, 0.4, 104), ("Ab5", 9.0, 0.5, 108), ("G5", 10.0, 0.45, 102), ("Eb5", 10.5, 0.8, 98),
        ("G5", 12.0, 0.35, 106), ("F5", 12.5, 0.35, 104), ("E5", 13.0, 0.35, 102), ("D5", 13.5, 0.35, 100), ("C5", 14.0, 0.45, 104), ("F5", 14.75, 0.8, 108),
    ])
    play_melody(s, xylo, 3, mel, 0, transpose=12)
    play_melody(s, brass, 2, mel, 4)
    play_melody(s, xylo, 3, mel, 8, transpose=12)
    play_melody(s, brass, 2, mel, 12)
    return s


def build_dream_deck() -> MidiSong:
    # Lush 3/4 storybook waltz (108 BPM, 3/4, E minor -> G major)
    s = MidiSong(108, 3, swing=0.0, seed=112)
    prog = [
        ("E", "min"), ("A", "m7"), ("D", "7"), ("G", "maj7"),
        ("C", "maj7"), ("A", "m7"), ("B", "7"), ("E", "min"),
        ("G", "maj7"), ("D", "maj7"), ("E", "m9"), ("B", "m7"),
        ("C", "maj7"), ("G", "maj7"), ("A", "m7"), ("B", "7"),
    ]
    perc = s.add_track("Perc", 9, 0, vol=68, pan=64, reverb=54)
    harp = s.add_track("Harp", 0, 46, vol=92, pan=44, reverb=68, chorus=16)
    strings = s.add_track("Strings", 1, 49, vol=72, pan=64, reverb=72, chorus=22)
    celesta = s.add_track("Celesta", 2, 8, vol=90, pan=74, reverb=66)
    flute = s.add_track("Flute", 3, 73, vol=82, pan=56, reverb=68)

    add_waltz_perc(s, perc, 16)
    for b, (r, q) in enumerate(prog):
        o = b * 3.0
        cn = chord_notes(r, q, 4)[:4]
        rn = root_midi(r, 3)
        # Flowing harp waltz arpeggio (6 eighth notes per bar)
        arp = [rn, cn[0], cn[1], cn[2], cn[1], cn[0]]
        for st, p in enumerate(arp):
            s.note(harp, 0, p, o + st * 0.5, 1.3, 78 if st == 0 else 64)
        s.chord(strings, 1, chord_notes(r, q, 3)[:3], o + 0.0, 2.85, 52 if b < 8 else 64, strum=0.02)

    mel_a = parse_motif([
        ("B5", 0.0, 1.4, 90), ("G5", 1.5, 0.5, 82), ("F#5", 2.0, 0.9, 86),
        ("E5", 3.0, 1.8, 92), ("D5", 5.0, 0.9, 84),
        ("C5", 6.0, 1.4, 88), ("E5", 7.5, 0.5, 82), ("A5", 8.0, 0.9, 92),
        ("G5", 9.0, 1.8, 94), ("F#5", 11.0, 0.9, 84),
        ("E5", 12.0, 1.4, 90), ("G5", 13.5, 0.5, 84), ("B5", 14.0, 0.9, 96),
        ("A5", 15.0, 1.8, 92), ("G5", 17.0, 0.9, 84),
        ("F#5", 18.0, 1.4, 90), ("D#5", 19.5, 0.5, 82), ("F#5", 20.0, 0.9, 88),
        ("E5", 21.0, 2.4, 92),
    ])
    play_melody(s, celesta, 2, mel_a, 0, bpb=3)
    play_melody(s, flute, 3, mel_a, 8, bpb=3)
    return s


def build_maraton() -> MidiSong:
    # Joyful Mexican fiesta son/mariachi-funk (128 BPM, G major)
    s = MidiSong(128, 4, swing=0.0, seed=113)
    prog = [
        ("G", "maj"), ("G", "maj"), ("C", "maj"), ("D", "7"),
        ("G", "maj"), ("E", "m7"), ("A", "m7"), ("D", "7"),
        ("C", "maj"), ("D", "7"), ("G", "maj"), ("E", "m7"),
        ("A", "m7"), ("D", "7"), ("G", "maj"), ("D", "7"),
    ]
    drums = s.add_track("Drums", 9, 0, vol=100, pan=64, reverb=34)
    bass = s.add_track("Guitarron", 0, 32, vol=108, pan=62, reverb=22)
    nylon = s.add_track("Vihuela", 1, 24, vol=86, pan=38, reverb=32)
    tpt1 = s.add_track("Trumpet1", 2, 56, vol=94, pan=74, reverb=46)
    tpt2 = s.add_track("Trumpet2", 3, 56, vol=82, pan=88, reverb=46)
    violin = s.add_track("MariachiVln", 4, 40, vol=72, pan=48, reverb=48)

    add_fiesta_drums(s, drums, 16)
    walk_bass(s, bass, 0, prog, "fiesta")
    for b, (r, q) in enumerate(prog):
        o = b * 4.0
        cn = chord_notes(r, q, 4)[:3]
        for off in (0.0, 0.75, 1.5, 2.0, 2.75, 3.5):
            s.chord(nylon, 1, cn, o + off, 0.28, 84 if off in (0.0, 2.0) else 70, strum=0.012)

    mel_a = parse_motif([
        ("G5", 0.0, 0.4, 102), ("B5", 0.5, 0.4, 106), ("D6", 1.0, 0.7, 110), ("C6", 2.0, 0.4, 100), ("B5", 2.5, 0.4, 102), ("A5", 3.0, 0.6, 98),
        ("G5", 4.0, 0.4, 100), ("A5", 4.5, 0.4, 102), ("B5", 5.0, 0.65, 106), ("G5", 6.0, 0.4, 98), ("D5", 6.5, 0.85, 100),
        ("E5", 8.0, 0.4, 100), ("G5", 8.5, 0.4, 104), ("C6", 9.0, 0.7, 108), ("B5", 10.0, 0.45, 100), ("A5", 10.5, 0.8, 102),
        ("F#5", 12.0, 0.4, 98), ("A5", 12.5, 0.4, 102), ("D6", 13.0, 0.65, 108), ("C6", 14.0, 0.4, 100), ("A5", 14.5, 0.8, 102),
    ])
    play_melody(s, tpt1, 2, mel_a, 0)
    play_melody(s, tpt2, 3, mel_a, 0, transpose=-4)
    play_melody(s, violin, 4, mel_a, 4)
    play_melody(s, tpt1, 2, mel_a, 8, transpose=2)
    play_melody(s, tpt2, 3, mel_a, 8, transpose=-2)
    play_melody(s, tpt1, 2, mel_a, 12)
    play_melody(s, tpt2, 3, mel_a, 12, transpose=-4)
    return s


def build_podium() -> MidiSong:
    # Triumphant TV game-show grand finale (124 BPM, C major)
    s = MidiSong(124, 4, swing=0.06, seed=114)
    prog = [
        ("C", "maj9"), ("F", "maj9"), ("G", "13"), ("C", "maj9"),
        ("A", "m9"), ("D", "m9"), ("G", "13"), ("C", "maj9"),
        ("F", "maj9"), ("G", "7"), ("E", "m7"), ("A", "m9"),
        ("F", "maj9"), ("G", "13"), ("C", "maj9"), ("G", "9"),
    ]
    drums = s.add_track("Drums", 9, 0, vol=106, pan=64, reverb=42)
    bass = s.add_track("SlapBass", 0, 36, vol=104, pan=60, reverb=16)
    piano = s.add_track("Piano", 1, 0, vol=86, pan=44, reverb=40)
    brass = s.add_track("BrassSec", 2, 61, vol=98, pan=78, reverb=52)
    organ = s.add_track("Organ", 3, 18, vol=74, pan=36, reverb=44, chorus=20)
    bells = s.add_track("Celesta", 4, 8, vol=82, pan=82, reverb=56)

    add_funk_drums(s, drums, 16, intense_b=True)
    walk_bass(s, bass, 0, prog, "funk")
    for b, (r, q) in enumerate(prog):
        o = b * 4.0
        cn = chord_notes(r, q, 4)[:4]
        s.chord(organ, 3, cn, o, 3.6, 62)
        s.chord(piano, 1, cn, o + 0.0, 0.75, 86)
        s.chord(piano, 1, cn, o + 1.5, 0.65, 80)
        s.chord(piano, 1, cn, o + 2.5, 0.75, 84)

    fanfare = parse_motif([
        ("C5", 0.0, 0.4, 108), ("E5", 0.5, 0.4, 108), ("G5", 1.0, 0.7, 114), ("C6", 2.0, 1.2, 118),
        ("A5", 4.0, 0.6, 110), ("G5", 4.75, 0.4, 102), ("F5", 5.5, 0.85, 108), ("G5", 6.5, 0.9, 110),
        ("B5", 8.0, 0.65, 112), ("A5", 9.0, 0.45, 104), ("G5", 9.5, 0.75, 108), ("E5", 10.5, 0.8, 104),
        ("F5", 12.0, 0.45, 106), ("G5", 12.5, 0.45, 108), ("A5", 13.0, 0.55, 112), ("C6", 14.0, 1.4, 118),
    ])
    play_melody(s, brass, 2, fanfare, 0)
    play_melody(s, bells, 4, fanfare, 4, transpose=12)
    play_melody(s, brass, 2, fanfare, 8)
    play_melody(s, bells, 4, fanfare, 12, transpose=12)
    return s


# ---------------------------------------------------------------------------
# 8 Real-Instrument Broadcast Stingers (short crisp 0.9s - 2.2s cues)
# ---------------------------------------------------------------------------
def build_stings() -> dict[str, tuple[MidiSong, float]]:
    stings: dict[str, tuple[MidiSong, float]] = {}

    # 1. quip_slam: punchy brass hit + snare rim + cymbal splash
    s = MidiSong(130, 4, seed=201)
    d = s.add_track("D", 9, 0, vol=108, reverb=38)
    b = s.add_track("B", 1, 61, vol=110, reverb=46)
    s.note(d, 9, KICK, 0.0, 0.4, 118)
    s.note(d, 9, SNARE, 0.0, 0.3, 114)
    s.note(d, 9, CRASH, 0.0, 1.2, 92)
    s.chord(b, 1, chord_notes("F", "9", 4)[:4], 0.0, 0.45, 112)
    s.chord(b, 1, chord_notes("F", "maj9", 4)[:4], 0.55, 0.95, 116)
    stings["quip_slam"] = (s, 1.25)

    # 2. truth_choir: heavenly shimmering harp + choir + celesta chord
    s = MidiSong(112, 4, seed=202)
    h = s.add_track("H", 0, 46, vol=102, reverb=68)
    c = s.add_track("C", 1, 52, vol=94, reverb=72)
    cl = s.add_track("L", 2, 8, vol=96, reverb=64)
    for i, p in enumerate(chord_notes("C", "maj9", 4) + [79, 84]):
        s.note(h, 0, p, i * 0.11, 1.8, 96)
    s.chord(c, 1, chord_notes("C", "maj7", 4), 0.15, 2.2, 88)
    s.note(cl, 2, 84, 0.45, 1.6, 102)
    s.note(cl, 2, 88, 0.65, 1.4, 96)
    stings["truth_choir"] = (s, 1.95)

    # 3. ko_bell: boxing ring bell + brass punch
    s = MidiSong(128, 4, seed=203)
    d = s.add_track("D", 9, 0, vol=108, reverb=42)
    t = s.add_track("T", 1, 14, vol=110, reverb=54)
    b = s.add_track("B", 2, 61, vol=98, reverb=44)
    for off in (0.0, 0.35, 0.7):
        s.note(t, 1, 88, off, 0.8, 114)
        s.note(d, 9, COWBELL, off, 0.4, 92)
    s.chord(b, 2, chord_notes("E", "min", 4), 0.0, 0.9, 104)
    stings["ko_bell"] = (s, 1.45)

    # 4. podium_fanfare: grand 4-note brass flourish
    s = MidiSong(136, 4, seed=204)
    d = s.add_track("D", 9, 0, vol=106, reverb=44)
    b = s.add_track("B", 1, 61, vol=112, reverb=52)
    cl = s.add_track("L", 2, 8, vol=96, reverb=58)
    for off, p in ((0.0, 67), (0.35, 72), (0.7, 76)):
        s.note(b, 1, p, off, 0.32, 108)
        s.note(d, 9, SNARE, off, 0.2, 88)
    s.chord(b, 1, [72, 76, 79, 84], 1.05, 1.9, 118)
    s.note(d, 9, CRASH, 1.05, 1.8, 104)
    s.note(d, 9, KICK, 1.05, 0.4, 116)
    s.note(cl, 2, 96, 1.15, 1.4, 98)
    stings["podium_fanfare"] = (s, 2.25)

    # 5. ignorancia_trombone: classic comical wah-wah-wah-waaaah trombone
    s = MidiSong(108, 4, seed=205)
    tb = s.add_track("TB", 0, 57, vol=110, reverb=48)
    s.note(tb, 0, 58, 0.0, 0.42, 104)
    s.note(tb, 0, 57, 0.48, 0.42, 102)
    s.note(tb, 0, 56, 0.96, 0.42, 100)
    s.note(tb, 0, 55, 1.44, 1.25, 106)
    stings["ignorancia_trombone"] = (s, 1.95)

    # 6. tv_signal_lock: bright studio brass + celesta TV logo chord
    s = MidiSong(126, 4, seed=206)
    b = s.add_track("B", 0, 61, vol=104, reverb=50)
    cl = s.add_track("L", 1, 8, vol=102, reverb=62)
    d = s.add_track("D", 9, 0, vol=92, reverb=42)
    s.note(cl, 1, 72, 0.0, 0.4, 96)
    s.note(cl, 1, 76, 0.14, 0.4, 98)
    s.note(cl, 1, 79, 0.28, 0.5, 102)
    s.chord(b, 0, chord_notes("G", "maj9", 4)[:4], 0.40, 1.4, 106)
    s.note(cl, 1, 86, 0.42, 1.2, 106)
    s.note(d, 9, CRASH, 0.40, 1.2, 76)
    stings["tv_signal_lock"] = (s, 1.65)

    # 7. gavel_sold: double woodblock gavel + cash register bell
    s = MidiSong(120, 4, seed=207)
    d = s.add_track("D", 9, 0, vol=110, reverb=32)
    bl = s.add_track("L", 1, 9, vol=104, reverb=52)
    s.note(d, 9, WOOD_L, 0.0, 0.2, 118)
    s.note(d, 9, WOOD_H, 0.30, 0.2, 120)
    s.note(bl, 1, 88, 0.55, 0.9, 108)
    s.note(bl, 1, 91, 0.72, 0.9, 104)
    stings["gavel_sold"] = (s, 1.25)

    # 8. boomerang_twist: dramatic muted-brass reality-TV stinger
    s = MidiSong(122, 4, seed=208)
    b = s.add_track("B", 0, 59, vol=106, reverb=46)
    st_tr = s.add_track("S", 1, 48, vol=98, reverb=58)
    s.chord(b, 0, chord_notes("A", "m7b5", 4), 0.0, 0.45, 106)
    s.chord(b, 0, chord_notes("E", "7", 4), 0.5, 0.8, 112)
    s.chord(st_tr, 1, chord_notes("A", "min", 4), 0.5, 1.2, 98)
    stings["boomerang_twist"] = (s, 1.45)

    return stings


# ---------------------------------------------------------------------------
# FluidSynth Render + Exact Seamless Tail-Fold + ffmpeg Broadcast Mastering
# ---------------------------------------------------------------------------
def pick_soundfont() -> pathlib.Path:
    for sf in SF_CANDIDATES:
        if sf.exists():
            return sf
    raise RuntimeError("No SoundFont (.sf3/.sf2) found on system")


def render_wav(sf_path: pathlib.Path, mid_path: pathlib.Path, wav_path: pathlib.Path) -> None:
    cmd = [
        "fluidsynth",
        "-ni",
        "-g", "0.72",
        "-R", "1",
        "-C", "1",
        "-r", str(SR),
        "-F", str(wav_path),
        str(sf_path),
        str(mid_path),
    ]
    res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"fluidsynth failed on {mid_path.name}: {res.stderr[:400]}")


def tail_fold_loop(in_wav: pathlib.Path, out_wav: pathlib.Path, loop_sec: float) -> None:
    with wave.open(str(in_wav), "rb") as w:
        nch = w.getnchannels()
        sw = w.getsampwidth()
        sr = w.getframerate()
        assert sw == 2, f"Expected 16-bit PCM, got {sw * 8}-bit"
        raw = array.array("h")
        raw.frombytes(w.readframes(w.getnframes()))
    loop_frames = int(round(loop_sec * sr))
    loop_samples = loop_frames * nch
    total_samples = len(raw)
    if total_samples < loop_samples:
        raw.extend([0] * (loop_samples - total_samples))
    out = array.array("h", raw[:loop_samples])
    tail_len = min(loop_samples, total_samples - loop_samples)
    # Overlap-add the ring-out tail cleanly onto bar 0 with gentle fade
    for i in range(tail_len):
        val = int(out[i]) + int(raw[loop_samples + i])
        if val > 32767:
            val = 32767
        elif val < -32768:
            val = -32768
        out[i] = val
    with wave.open(str(out_wav), "wb") as wo:
        wo.setnchannels(nch)
        wo.setsampwidth(2)
        wo.setframerate(sr)
        wo.writeframes(out.tobytes())


def trim_wav(in_wav: pathlib.Path, out_wav: pathlib.Path, dur_sec: float) -> None:
    with wave.open(str(in_wav), "rb") as w:
        nch = w.getnchannels()
        sr = w.getframerate()
        raw = array.array("h")
        raw.frombytes(w.readframes(w.getnframes()))
    target_samples = min(len(raw), int(round(dur_sec * sr)) * nch)
    out = array.array("h", raw[:target_samples])
    fade_samples = min(target_samples // 4, int(0.08 * sr) * nch)
    for i in range(fade_samples):
        idx = target_samples - fade_samples + i
        gain = 1.0 - (i / max(1, fade_samples))
        out[idx] = int(out[idx] * gain)
    with wave.open(str(out_wav), "wb") as wo:
        wo.setnchannels(nch)
        wo.setsampwidth(2)
        wo.setframerate(sr)
        wo.writeframes(out.tobytes())


def master_mp3(in_wav: pathlib.Path, out_mp3: pathlib.Path, bitrate: str = "112k", is_sting: bool = False) -> None:
    af = (
        "highpass=f=32,bass=g=2.5:f=95,treble=g=1.6:f=6800,"
        "acompressor=threshold=-16dB:ratio=2.8:attack=12:release=140:makeup=3,"
        "loudnorm=I=-15:TP=-1.5:LRA=8"
    )
    if is_sting:
        af = (
            "highpass=f=40,treble=g=1.8:f=6200,"
            "acompressor=threshold=-15dB:ratio=3.0:attack=8:release=120:makeup=3,"
            "loudnorm=I=-13:TP=-1.0:LRA=10"
        )
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(in_wav),
        "-af", af,
        "-c:a", "libmp3lame",
        "-ar", str(SR),
        "-b:a", bitrate,
        str(out_mp3),
    ]
    subprocess.run(cmd, check=True)


def measure_audio(mp3_path: pathlib.Path) -> tuple[float, float]:
    pr = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "json", str(mp3_path)],
        capture_output=True, text=True, check=True,
    )
    dur = float(json.loads(pr.stdout)["format"]["duration"])
    vd = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(mp3_path), "-af", "volumedetect", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    mean_db = -99.0
    for line in vd.stderr.splitlines():
        if "mean_volume:" in line:
            mean_db = float(line.split("mean_volume:")[1].split("dB")[0].strip())
    return dur, mean_db


def main() -> int:
    sf_path = pick_soundfont()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    STING_DIR.mkdir(parents=True, exist_ok=True)
    print(f"[ost] Using SoundFont: {sf_path}")

    tracks = {
        "lobby": build_lobby,
        "quip_clash": build_quip_clash,
        "bluffalo": build_bluffalo,
        "doodle_duel": build_doodle_duel,
        "vibe_scale": build_vibe_scale,
        "slide_sabotage": build_slide_sabotage,
        "clue_babble": build_clue_babble,
        "flea_market": build_flea_market,
        "housemate_chaos": build_housemate_chaos,
        "sort_sprint": build_sort_sprint,
        "chores_from_hell": build_chores_from_hell,
        "dream_deck": build_dream_deck,
        "maraton": build_maraton,
        "podium": build_podium,
    }

    total_bytes = 0
    with tempfile.TemporaryDirectory(prefix="tvslop_ost_") as td:
        tmp = pathlib.Path(td)
        for name, builder in tracks.items():
            song = builder()
            loop_sec = (16 * song.beats_per_bar * 60.0) / song.bpm
            mid = tmp / f"{name}.mid"
            raw_wav = tmp / f"{name}_raw.wav"
            loop_wav = tmp / f"{name}_loop.wav"
            out_mp3 = OUT_DIR / f"{name}.mp3"
            mid.write_bytes(song.to_bytes())
            render_wav(sf_path, mid, raw_wav)
            tail_fold_loop(raw_wav, loop_wav, loop_sec)
            master_mp3(loop_wav, out_mp3, bitrate="112k", is_sting=False)
            dur, mean_db = measure_audio(out_mp3)
            sz = out_mp3.stat().st_size
            total_bytes += sz
            print(f"[ost] LOOP  {name:18s} {song.bpm:5.1f} BPM  {dur:5.2f}s  mean={mean_db:6.1f} dB  {sz // 1024:4d} KB")
            assert dur >= 18.0, f"{name} too short: {dur}s"
            assert mean_db > -26.0, f"{name} too quiet: {mean_db} dB"

        for sname, (song, target_sec) in build_stings().items():
            mid = tmp / f"sting_{sname}.mid"
            raw_wav = tmp / f"sting_{sname}_raw.wav"
            trim_w = tmp / f"sting_{sname}_trim.wav"
            out_mp3 = STING_DIR / f"{sname}.mp3"
            mid.write_bytes(song.to_bytes())
            render_wav(sf_path, mid, raw_wav)
            trim_wav(raw_wav, trim_w, target_sec)
            master_mp3(trim_w, out_mp3, bitrate="112k", is_sting=True)
            dur, mean_db = measure_audio(out_mp3)
            sz = out_mp3.stat().st_size
            total_bytes += sz
            print(f"[ost] STING {sname:18s} {dur:5.2f}s  mean={mean_db:6.1f} dB  {sz // 1024:4d} KB")
            assert dur >= 0.7, f"sting {sname} too short: {dur}s"
            assert mean_db > -28.0, f"sting {sname} too quiet: {mean_db} dB"

    print(f"[ost] TOTAL SIZE: {total_bytes / (1024 * 1024):.2f} MB (14 loops + 8 stingers)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
