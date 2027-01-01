#!/usr/bin/env python3
"""Generate 27 boutique editorial vector SVGs for Game 12 — Maraton.

Outputs all assets to `web/maraton_art/`:
  - Key art: lobby_card.svg (480x270), stage_bg.svg (1280x720), ignorancia.svg (240x240)
  - 6 category medallions (160x160): cat_*.svg
  - 18 topic illustration cards (400x240): art_*.svg

Zero external URLs, zero <script>, zero <foreignObject>, zero <text>,
unique per-file ID prefixes, deterministic PRNG for reproducible builds.
"""

from __future__ import annotations

import math
import random
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "web" / "maraton_art"

# ---------------------------------------------------------------------------
# Palette constants (Fiesta Broadcast Twilight-Emerald + Marigold + Terracotta)
# ---------------------------------------------------------------------------
INK = "#140e0b"
CREAM = "#faf2df"
GOLD = "#ffb703"
GOLD_LT = "#ffe8a3"
GOLD_MD = "#f4a261"
GOLD_DK = "#9e6212"
MARIGOLD = "#ff9f1c"
TERRACOTTA = "#d64527"
TERRACOTTA_LT = "#e76f51"
TERRACOTTA_DK = "#8b2615"
MAGENTA = "#e0218a"
CRIMSON = "#b5173e"
TEAL = "#2a9d8f"
TURQUOISE = "#06d6a0"
CERULEAN = "#118ab2"
SKY_LT = "#48cae4"
EMERALD_DK = "#041c19"
EMERALD_MD = "#0e433c"
EMERALD_LT = "#1e6e60"
PLUM = "#3a1d5e"
INDIGO = "#161133"
VIOLET = "#8338ec"


# ---------------------------------------------------------------------------
# Reusable SVG Geometry Helpers
# ---------------------------------------------------------------------------
def f(val: float) -> str:
    return f"{val:.1f}"


def svg_wrap(w: int, h: int, defs: str, body: str) -> str:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" '
        f'width="{w}" height="{h}">\n'
        f"  <defs>\n{defs}\n  </defs>\n{body}\n</svg>\n"
    )


def lin_grad(gid: str, x1: float, y1: float, x2: float, y2: float, stops: list[tuple[str, str, float | None]]) -> str:
    s = []
    for off, col, op in stops:
        op_attr = f' stop-opacity="{op:.2f}"' if op is not None else ""
        s.append(f'      <stop offset="{off}" stop-color="{col}"{op_attr}/>')
    return f'    <linearGradient id="{gid}" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">\n' + "\n".join(s) + "\n    </linearGradient>"


def rad_grad(gid: str, cx: float, cy: float, r: float, stops: list[tuple[str, str, float | None]], fx: float | None = None, fy: float | None = None) -> str:
    fx_attr = f' fx="{fx}"' if fx is not None else ""
    fy_attr = f' fy="{fy}"' if fy is not None else ""
    s = []
    for off, col, op in stops:
        op_attr = f' stop-opacity="{op:.2f}"' if op is not None else ""
        s.append(f'      <stop offset="{off}" stop-color="{col}"{op_attr}/>')
    return f'    <radialGradient id="{gid}" cx="{cx}" cy="{cy}" r="{r}"{fx_attr}{fy_attr}>\n' + "\n".join(s) + "\n    </radialGradient>"


def glow_filter(fid: str, std: float = 3.5) -> str:
    return (
        f'    <filter id="{fid}" x="-45%" y="-45%" width="190%" height="190%">\n'
        f'      <feGaussianBlur stdDeviation="{std}" result="blur"/>\n'
        f'      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>\n'
        f"    </filter>"
    )


def shadow_filter(fid: str, dx: float = 0, dy: float = 4, std: float = 4, color: str = "#07090d", op: float = 0.55) -> str:
    return (
        f'    <filter id="{fid}" x="-30%" y="-30%" width="160%" height="160%">\n'
        f'      <feDropShadow dx="{dx}" dy="{dy}" stdDeviation="{std}" flood-color="{color}" flood-opacity="{op}"/>\n'
        f"    </filter>"
    )


def sparkle(cx: float, cy: float, r: float, color: str = GOLD_LT, op: float = 0.92) -> str:
    ri = r * 0.24
    pts = [
        (cx, cy - r), (cx + ri, cy - ri),
        (cx + r, cy), (cx + ri, cy + ri),
        (cx, cy + r), (cx - ri, cy + ri),
        (cx - r, cy), (cx - ri, cy - ri),
    ]
    d = "M" + " L".join(f"{f(x)},{f(y)}" for x, y in pts) + " Z"
    return f'<path d="{d}" fill="{color}" opacity="{op:.2f}"/>'


def starfield(x0: float, y0: float, w: float, h: float, count: int, rng: random.Random, colors: list[str] | None = None, r_min: float = 0.7, r_max: float = 1.9, op_min: float = 0.35, op_max: float = 0.92) -> str:
    cols = colors or [CREAM, GOLD_LT, "#b8f2e6", "#d8efff"]
    out = []
    for _ in range(count):
        cx = rng.uniform(x0, x0 + w)
        cy = rng.uniform(y0, y0 + h)
        r = rng.uniform(r_min, r_max)
        op = rng.uniform(op_min, op_max)
        out.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="{rng.choice(cols)}" opacity="{op:.2f}"/>')
    return "\n".join(out)


def sunburst_rays(cx: float, cy: float, r_in: float, r_out: float, count: int, color: str = GOLD_LT, op: float = 0.14, rot: float = 0.0) -> str:
    step = 2 * math.pi / count
    half = step * 0.26
    parts = []
    for i in range(count):
        a = rot + i * step
        x1, y1 = cx + math.cos(a - half) * r_in, cy + math.sin(a - half) * r_in
        x2, y2 = cx + math.cos(a - half) * r_out, cy + math.sin(a - half) * r_out
        x3, y3 = cx + math.cos(a + half) * r_out, cy + math.sin(a + half) * r_out
        x4, y4 = cx + math.cos(a + half) * r_in, cy + math.sin(a + half) * r_in
        parts.append(f'<polygon points="{f(x1)},{f(y1)} {f(x2)},{f(y2)} {f(x3)},{f(y3)} {f(x4)},{f(y4)}" fill="{color}" opacity="{op:.2f}"/>')
    return "\n".join(parts)


def gear_path(cx: float, cy: float, r_outer: float, r_root: float, teeth: int, hole_r: float = 0.0, rot: float = 0.0) -> str:
    step = 2 * math.pi / teeth
    pts = []
    for i in range(teeth):
        a0 = rot + i * step
        pts.append((cx + math.cos(a0) * r_root, cy + math.sin(a0) * r_root))
        pts.append((cx + math.cos(a0 + step * 0.16) * r_outer, cy + math.sin(a0 + step * 0.16) * r_outer))
        pts.append((cx + math.cos(a0 + step * 0.44) * r_outer, cy + math.sin(a0 + step * 0.44) * r_outer))
        pts.append((cx + math.cos(a0 + step * 0.60) * r_root, cy + math.sin(a0 + step * 0.60) * r_root))
    d = "M" + " L".join(f"{f(x)},{f(y)}" for x, y in pts) + " Z"
    if hole_r > 0:
        d += f" M{f(cx - hole_r)},{f(cy)} a{f(hole_r)},{f(hole_r)} 0 1,0 {f(hole_r * 2)},0 a{f(hole_r)},{f(hole_r)} 0 1,0 -{f(hole_r * 2)},0 Z"
    return d


def papel_picado_garland(x1: float, y1: float, x2: float, y2: float, sag: float, count: int, flag_w: float, flag_h: float, colors: list[str] | None = None, string_color: str = GOLD_LT, op: float = 0.96) -> str:
    cols = colors or [MAGENTA, GOLD, TURQUOISE, TERRACOTTA, VIOLET, "#ff5c8a", "#3a86ff"]
    cx_ctrl = (x1 + x2) / 2.0
    cy_ctrl = (y1 + y2) / 2.0 + sag
    parts = [f'<path d="M{f(x1)},{f(y1)} Q{f(cx_ctrl)},{f(cy_ctrl)} {f(x2)},{f(y2)}" fill="none" stroke="{string_color}" stroke-width="1.3" opacity="0.88"/>']
    for i in range(count):
        t = (i + 0.5) / count
        mt = 1 - t
        bx = mt * mt * x1 + 2 * mt * t * cx_ctrl + t * t * x2
        by = mt * mt * y1 + 2 * mt * t * cy_ctrl + t * t * y2
        # Tangent angle along quadratic bezier
        dx = 2 * mt * (cx_ctrl - x1) + 2 * t * (x2 - cx_ctrl)
        dy = 2 * mt * (cy_ctrl - y1) + 2 * t * (y2 - cy_ctrl)
        ang = math.degrees(math.atan2(dy, dx))
        col = cols[i % len(cols)]
        hw = flag_w / 2.0
        fh = flag_h
        # Scalloped bottom flag polygon + geometric diamond/circle cutout via evenodd
        flag_d = (
            f"M{-hw:.1f},0 L{hw:.1f},0 L{hw:.1f},{fh*0.76:.1f} "
            f"Q{hw*0.5:.1f},{fh:.1f} 0,{fh*0.80:.1f} "
            f"Q{-hw*0.5:.1f},{fh:.1f} {-hw:.1f},{fh*0.76:.1f} Z "
        )
        # Alternate cutout motifs: diamond, rosette-circle, twin triangles
        kind = i % 3
        if kind == 0:
            cut = f"M0,{fh*0.20:.1f} L{hw*0.44:.1f},{fh*0.44:.1f} L0,{fh*0.68:.1f} L{-hw*0.44:.1f},{fh*0.44:.1f} Z"
        elif kind == 1:
            r = min(hw, fh) * 0.30
            cut = f"M{-r:.1f},{fh*0.44:.1f} a{r:.1f},{r:.1f} 0 1,0 {2*r:.1f},0 a{r:.1f},{r:.1f} 0 1,0 {-2*r:.1f},0 Z"
        else:
            cut = (
                f"M{-hw*0.48:.1f},{fh*0.24:.1f} L{-hw*0.10:.1f},{fh*0.24:.1f} L{-hw*0.29:.1f},{fh*0.52:.1f} Z "
                f"M{hw*0.10:.1f},{fh*0.24:.1f} L{hw*0.48:.1f},{fh*0.24:.1f} L{hw*0.29:.1f},{fh*0.52:.1f} Z "
                f"M0,{fh*0.46:.1f} L{hw*0.22:.1f},{fh*0.68:.1f} L{-hw*0.22:.1f},{fh*0.68:.1f} Z"
            )
        parts.append(
            f'<g transform="translate({f(bx)},{f(by)}) rotate({f(ang * 0.48)})" opacity="{op:.2f}">'
            f'<path d="{flag_d} {cut}" fill="{col}" fill-rule="evenodd" stroke="{INK}" stroke-width="0.7" stroke-opacity="0.45"/>'
            f'<line x1="{-hw+1.5:.1f}" y1="1.8" x2="{hw-1.5:.1f}" y2="1.8" stroke="#ffffff" stroke-width="0.6" opacity="0.35"/>'
            f"</g>"
        )
    return "\n".join(parts)


def marigold_flower(cx: float, cy: float, r: float, c_out: str = "#e85d04", c_mid: str = "#ff9f1c", c_in: str = "#ffd166", petals: int = 10) -> str:
    parts = []
    for ring_r, count, col, rot in [(r, petals, c_out, 0.0), (r * 0.72, petals, c_mid, math.pi / petals), (r * 0.44, max(6, petals - 2), c_in, 0.2)]:
        for i in range(count):
            a = rot + i * 2 * math.pi / count
            px = cx + math.cos(a) * ring_r * 0.62
            py = cy + math.sin(a) * ring_r * 0.62
            parts.append(f'<circle cx="{f(px)}" cy="{f(py)}" r="{f(ring_r * 0.40)}" fill="{col}" stroke="#7f2a00" stroke-width="0.45" stroke-opacity="0.35"/>')
    parts.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r * 0.18)}" fill="#9c3600"/>')
    return "\n".join(parts)


def laurel_branch(cx: float, cy: float, r: float, a_start_deg: float, a_end_deg: float, leaves: int, color: str = GOLD, stroke: str = "#5e3604") -> str:
    parts = []
    a0, a1 = math.radians(a_start_deg), math.radians(a_end_deg)
    arc_pts = [
        (cx + math.cos(a0 + (a1 - a0) * i / 12) * r, cy + math.sin(a0 + (a1 - a0) * i / 12) * r)
        for i in range(13)
    ]
    parts.append('<path d="M' + " L".join(f"{f(x)},{f(y)}" for x, y in arc_pts) + f'" fill="none" stroke="{color}" stroke-width="1.8" stroke-linecap="round"/>')
    for i in range(leaves):
        t = (i + 0.4) / leaves
        a = a0 + (a1 - a0) * t
        px = cx + math.cos(a) * r
        py = cy + math.sin(a) * r
        deg = math.degrees(a)
        sz = r * 0.16 * (1.0 - abs(t - 0.5) * 0.45)
        for sgn in (-1, 1):
            la = deg + 90 + sgn * 36
            parts.append(
                f'<ellipse cx="{f(px + math.cos(math.radians(la)) * sz * 0.85)}" '
                f'cy="{f(py + math.sin(math.radians(la)) * sz * 0.85)}" '
                f'rx="{f(sz)}" ry="{f(sz * 0.42)}" '
                f'transform="rotate({f(la)} {f(px + math.cos(math.radians(la)) * sz * 0.85)} {f(py + math.sin(math.radians(la)) * sz * 0.85)})" '
                f'fill="{color}" stroke="{stroke}" stroke-width="0.6" stroke-opacity="0.55"/>'
            )
    return "\n".join(parts)


def compass_rose(cx: float, cy: float, r: float, c_a: str = GOLD, c_b: str = "#b5173e", c_cream: str = CREAM, ink: str = INK) -> str:
    parts = [
        f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r * 0.82)}" fill="none" stroke="{c_a}" stroke-width="{f(max(0.8, r * 0.06))}" opacity="0.88"/>',
        f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r * 0.62)}" fill="{ink}" fill-opacity="0.28" stroke="{c_cream}" stroke-width="{f(max(0.6, r * 0.03))}" opacity="0.7"/>',
    ]
    # Secondary diagonals (4 points)
    for k in range(4):
        a = math.radians(45 + k * 90)
        tx, ty = cx + math.cos(a) * r * 0.72, cy + math.sin(a) * r * 0.72
        lx, ly = cx + math.cos(a - 0.36) * r * 0.18, cy + math.sin(a - 0.36) * r * 0.18
        rx, ry = cx + math.cos(a + 0.36) * r * 0.18, cy + math.sin(a + 0.36) * r * 0.18
        parts.append(f'<polygon points="{f(cx)},{f(cy)} {f(lx)},{f(ly)} {f(tx)},{f(ty)}" fill="{c_a}"/>')
        parts.append(f'<polygon points="{f(cx)},{f(cy)} {f(rx)},{f(ry)} {f(tx)},{f(ty)}" fill="#8a5a12"/>')
    # Primary cardinal points
    for k in range(4):
        a = math.radians(-90 + k * 90)
        tx, ty = cx + math.cos(a) * r, cy + math.sin(a) * r
        lx, ly = cx + math.cos(a - 0.34) * r * 0.24, cy + math.sin(a - 0.34) * r * 0.24
        rx, ry = cx + math.cos(a + 0.34) * r * 0.24, cy + math.sin(a + 0.34) * r * 0.24
        light_col = c_b if k == 0 else c_cream
        dark_col = "#730c25" if k == 0 else c_a
        parts.append(f'<polygon points="{f(cx)},{f(cy)} {f(lx)},{f(ly)} {f(tx)},{f(ty)}" fill="{light_col}" stroke="{ink}" stroke-width="0.6"/>')
        parts.append(f'<polygon points="{f(cx)},{f(cy)} {f(rx)},{f(ry)} {f(tx)},{f(ty)}" fill="{dark_col}" stroke="{ink}" stroke-width="0.6"/>')
    parts.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r * 0.12)}" fill="{c_cream}" stroke="{ink}" stroke-width="0.8"/>')
    return "\n".join(parts)


def agave_sil(cx: float, cy: float, h: float, color: str = "#114b47", hi: str = "#2a9d8f") -> str:
    angles = [-68, -46, -24, -4, 18, 40, 62]
    parts = []
    for i, deg in enumerate(angles):
        length = h * (1.0 - abs(deg) * 0.0055)
        w = h * 0.16
        a = math.radians(deg - 90)
        tx, ty = cx + math.cos(a) * length, cy + math.sin(a) * length
        perp = a + math.pi / 2
        lx, ly = cx + math.cos(perp) * w, cy + math.sin(perp) * w
        rx, ry = cx - math.cos(perp) * w, cy - math.sin(perp) * w
        mx, my = cx + math.cos(a) * length * 0.55 + math.cos(perp) * w * 0.65, cy + math.sin(a) * length * 0.55 + math.sin(perp) * w * 0.65
        col = hi if i in (2, 3, 4) else color
        parts.append(f'<path d="M{f(lx)},{f(ly)} Q{f(mx)},{f(my)} {f(tx)},{f(ty)} Q{f(cx + math.cos(a)*length*0.48 - math.cos(perp)*w*0.35)},{f(cy + math.sin(a)*length*0.48 - math.sin(perp)*w*0.35)} {f(rx)},{f(ry)} Z" fill="{col}" stroke="{INK}" stroke-width="0.6" stroke-opacity="0.55"/>')
    return "\n".join(parts)


def corner_diamond(cx: float, cy: float, r: float, color: str = GOLD) -> str:
    return (
        f'<polygon points="{f(cx)},{f(cy - r)} {f(cx + r)},{f(cy)} {f(cx)},{f(cy + r)} {f(cx - r)},{f(cy)}" fill="{color}" stroke="{INK}" stroke-width="0.7"/>'
        f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r * 0.30)}" fill="{CREAM}"/>'
    )


def vignette_overlay(prefix: str, x: float, y: float, w: float, h: float, rx: float, op: float = 0.42) -> tuple[str, str]:
    gid = f"{prefix}vig"
    d = rad_grad(gid, 0.5, 0.48, 0.68, [("0%", "#000000", 0.0), ("68%", "#000000", 0.08), ("100%", "#05070a", op)])
    rect = f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" rx="{f(rx)}" fill="url(#{gid})"/>'
    return d, rect


def ornate_card_frame(w: int, h: int, pad: float = 10, rx: float = 12, accent: str = GOLD, ink: str = INK) -> str:
    iw, ih = w - pad * 2, h - pad * 2
    cx1, cy1, cx2, cy2 = pad + 5, pad + 5, w - pad - 5, h - pad - 5
    return "\n".join([
        f'<rect x="{f(pad - 4)}" y="{f(pad - 4)}" width="{f(iw + 8)}" height="{f(ih + 8)}" rx="{f(rx + 3)}" fill="none" stroke="{CREAM}" stroke-width="2.4"/>',
        f'<rect x="{f(pad)}" y="{f(pad)}" width="{f(iw)}" height="{f(ih)}" rx="{f(rx)}" fill="none" stroke="{ink}" stroke-width="2.2"/>',
        f'<rect x="{f(pad + 2.5)}" y="{f(pad + 2.5)}" width="{f(iw - 5)}" height="{f(ih - 5)}" rx="{f(rx - 2)}" fill="none" stroke="{accent}" stroke-width="1.0" opacity="0.88"/>',
        corner_diamond(cx1 + 1, cy1 + 1, 3.6, accent),
        corner_diamond(cx2 - 1, cy1 + 1, 3.6, accent),
        corner_diamond(cx1 + 1, cy2 - 1, 3.6, accent),
        corner_diamond(cx2 - 1, cy2 - 1, 3.6, accent),
    ])


def dot_bokeh(x0: float, y0: float, w: float, h: float, count: int, rng: random.Random, colors: list[str], r_min: float = 2.5, r_max: float = 9.0, op_min: float = 0.08, op_max: float = 0.28) -> str:
    out = []
    for _ in range(count):
        cx = rng.uniform(x0, x0 + w)
        cy = rng.uniform(y0, y0 + h)
        r = rng.uniform(r_min, r_max)
        op = rng.uniform(op_min, op_max)
        out.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="{rng.choice(colors)}" opacity="{op:.2f}"/>')
    return "\n".join(out)


def trophy_svg(cx: float, cy: float, s: float, gold_id: str, ink: str = INK) -> str:
    """Crisp gleaming golden trophy cup centered at (cx, cy) with scale s."""
    return "\n".join([
        f'<g transform="translate({f(cx)},{f(cy)}) scale({s:.3f})">',
        # Handles
        f'  <path d="M-20,-24 C-38,-26 -38,0 -15,2" fill="none" stroke="url(#{gold_id})" stroke-width="5.2" stroke-linecap="round"/>',
        f'  <path d="M-20,-24 C-38,-26 -38,0 -15,2" fill="none" stroke="{ink}" stroke-width="1.2" opacity="0.55"/>',
        f'  <path d="M20,-24 C38,-26 38,0 15,2" fill="none" stroke="url(#{gold_id})" stroke-width="5.2" stroke-linecap="round"/>',
        f'  <path d="M20,-24 C38,-26 38,0 15,2" fill="none" stroke="{ink}" stroke-width="1.2" opacity="0.55"/>',
        # Cup bowl
        f'  <path d="M-22,-28 L22,-28 C21,2 11,14 0,15 C-11,14 -21,2 -22,-28 Z" fill="url(#{gold_id})" stroke="{ink}" stroke-width="1.6"/>',
        f'  <path d="M-14,-23 C-13,-4 -7,5 -2,8" fill="none" stroke="#fff9d9" stroke-width="3.0" stroke-linecap="round" opacity="0.72"/>',
        f'  <ellipse cx="0" cy="-28" rx="22" ry="3.8" fill="#ffe9a6" stroke="{ink}" stroke-width="1.2"/>',
        f'  <ellipse cx="0" cy="-28" rx="16.5" ry="2.2" fill="#8f5407"/>',
        # Stem & stepped base
        f'  <rect x="-4.5" y="13" width="9" height="12" rx="1.5" fill="url(#{gold_id})" stroke="{ink}" stroke-width="1.3"/>',
        f'  <ellipse cx="0" cy="14" rx="7" ry="2.5" fill="#ffe38a" stroke="{ink}" stroke-width="1.0"/>',
        f'  <rect x="-15" y="24" width="30" height="6" rx="2" fill="url(#{gold_id})" stroke="{ink}" stroke-width="1.3"/>',
        f'  <rect x="-20" y="30" width="40" height="9" rx="2" fill="#3b2112" stroke="{ink}" stroke-width="1.4"/>',
        f'  <rect x="-10" y="32.2" width="20" height="4.5" rx="1" fill="#ffd166"/>',
        # Center embossed star
        f'  <polygon points="0,-16 2.8,-9.2 10,-9.2 4.2,-4.8 6.4,2.2 0,-2.0 -6.4,2.2 -4.2,-4.8 -10,-9.2 -2.8,-9.2" fill="#fff7d6" stroke="#8a5204" stroke-width="0.9"/>',
        f'</g>',
    ])


# ---------------------------------------------------------------------------
# 1. KEY ART: lobby_card.svg (480x270)
# ---------------------------------------------------------------------------
def gen_lobby_card() -> str:
    p = "lc_"
    rng = random.Random(1201)
    w, h = 480, 270
    defs = "\n".join([
        f'    <clipPath id="{p}clip"><rect x="10" y="10" width="460" height="250" rx="12"/></clipPath>',
        lin_grad(f"{p}sky", 0, 0, 0, 1, [
            ("0%", "#04161a", None), ("36%", "#0a3330", None),
            ("72%", "#16574c", None), ("92%", "#5a4224", None), ("100%", "#994b28", None),
        ]),
        rad_grad(f"{p}horizon_glow", 0.64, 0.56, 0.45, [
            ("0%", "#ffe699", 0.62), ("38%", "#ffb703", 0.25), ("100%", "#16574c", 0.0),
        ]),
        lin_grad(f"{p}beam_l", 0, 0, 0.9, 1, [
            ("0%", "#fff1b8", 0.55), ("60%", "#ffd166", 0.14), ("100%", "#ffd166", 0.0),
        ]),
        lin_grad(f"{p}beam_r", 1, 0, 0.1, 1, [
            ("0%", "#a8ffef", 0.48), ("60%", "#06d6a0", 0.12), ("100%", "#06d6a0", 0.0),
        ]),
        lin_grad(f"{p}track", 0, 0, 1, 0.3, [
            ("0%", "#7c2112", None), ("42%", "#c84628", None),
            ("76%", "#e76f51", None), ("100%", "#f4a261", None),
        ]),
        lin_grad(f"{p}gold", 0, 0, 1, 1, [
            ("0%", "#fff3bf", None), ("40%", "#ffb703", None), ("80%", "#c97610", None), ("100%", "#ffd166", None),
        ]),
        lin_grad(f"{p}cloak", 0, 0, 1, 1, [
            ("0%", "#5e2ca5", None), ("45%", "#28144a", None), ("100%", "#110824", None),
        ]),
        lin_grad(f"{p}jersey", 0, 0, 1, 1, [
            ("0%", "#3ef0c0", None), ("55%", "#118ab2", None), ("100%", "#073b4c", None),
        ]),
        glow_filter(f"{p}glow", 4.0),
        shadow_filter(f"{p}sh", 0, 3, 4, "#060a0a", 0.6),
    ])

    stars = starfield(18, 16, 444, 130, 34, rng, [CREAM, GOLD_LT, "#b2fff0"], 0.6, 1.7)
    bokeh = dot_bokeh(20, 118, 440, 62, 26, rng, [GOLD_LT, "#ff9f1c", "#ff5c8a", "#06d6a0", CREAM], 1.6, 4.2, 0.14, 0.42)
    confetti = []
    for _ in range(28):
        cx, cy = rng.uniform(22, 458), rng.uniform(24, 210)
        ang = rng.uniform(0, 180)
        col = rng.choice([GOLD, MAGENTA, TURQUOISE, TERRACOTTA_LT, CREAM, VIOLET])
        confetti.append(f'<rect x="{f(cx)}" y="{f(cy)}" width="4.2" height="2.0" rx="0.6" transform="rotate({f(ang)} {f(cx)} {f(cy)})" fill="{col}" opacity="0.82"/>')

    # Finish ribbon checkered squares
    ribbon_checks = []
    for i in range(10):
        rx = 324 + i * 7.2
        ry = 148 + i * 1.1
        col = CREAM if i % 2 == 0 else INK
        ribbon_checks.append(f'<polygon points="{f(rx)},{f(ry)} {f(rx+7.2)},{f(ry+1.1)} {f(rx+7.2)},{f(ry+9.1)} {f(rx)},{f(ry+8.0)}" fill="{col}" opacity="0.92"/>')

    body = f"""  <rect x="0" y="0" width="{w}" height="{h}" fill="#081312"/>
  <g clip-path="url(#{p}clip)">
    <rect x="10" y="10" width="460" height="250" fill="url(#{p}sky)"/>
    <ellipse cx="320" cy="148" rx="195" ry="96" fill="url(#{p}horizon_glow)"/>
    {sunburst_rays(368, 128, 22, 240, 16, GOLD_LT, 0.08, 0.15)}
    {stars}

    <!-- Stadium Floodlight Towers + Crossing Volumetric Beams -->
    <polygon points="36,24 94,14 270,224 115,244" fill="url(#{p}beam_l)"/>
    <polygon points="444,24 386,14 218,220 380,248" fill="url(#{p}beam_r)"/>
    <g stroke="#0e2c29" stroke-width="2.4" fill="none">
      <line x1="28" y1="168" x2="38" y2="54"/><line x1="48" y1="168" x2="46" y2="54"/>
    </g>
    <rect x="26" y="42" width="32" height="14" rx="2" fill="#173835" stroke="{INK}" stroke-width="1"/>
    <circle cx="33" cy="49" r="3" fill="#fff7cc" filter="url(#{p}glow)"/>
    <circle cx="42" cy="49" r="3" fill="#fff7cc" filter="url(#{p}glow)"/>
    <circle cx="51" cy="49" r="3" fill="#fff7cc" filter="url(#{p}glow)"/>
    <g stroke="#0e2c29" stroke-width="2.4" fill="none">
      <line x1="432" y1="168" x2="434" y2="54"/><line x1="452" y1="168" x2="442" y2="54"/>
    </g>
    <rect x="422" y="42" width="32" height="14" rx="2" fill="#173835" stroke="{INK}" stroke-width="1"/>
    <circle cx="429" cy="49" r="3" fill="#d9fff6" filter="url(#{p}glow)"/>
    <circle cx="438" cy="49" r="3" fill="#d9fff6" filter="url(#{p}glow)"/>
    <circle cx="447" cy="49" r="3" fill="#d9fff6" filter="url(#{p}glow)"/>

    <!-- Distant Stadium Grandstands & Crowd Glow Bokeh -->
    <path d="M10,168 Q135,126 248,134 Q360,126 470,162 L470,210 L10,210 Z" fill="#082423"/>
    <path d="M10,152 Q135,112 248,120 Q360,112 470,146 L470,156 Q360,124 248,132 Q135,124 10,164 Z" fill="#12453e"/>
    <path d="M10,136 Q130,98 248,108 Q365,98 470,130" fill="none" stroke="{GOLD}" stroke-width="1.4" opacity="0.55"/>
    {bokeh}

    <!-- Sweeping Terracotta & Gold Curved Race Track -->
    <path d="M10,260 C72,188 188,160 318,158 C392,157 444,164 470,170 L470,260 Z" fill="#0d2e2b"/>
    <path d="M10,260 C68,200 176,170 302,164 C382,160 440,168 470,178 L470,260 Z" fill="url(#{p}track)" stroke="{INK}" stroke-width="1.6"/>
    <!-- Alternating Track Lane Tints -->
    <path d="M10,260 C92,208 198,180 314,173 C392,168 442,175 470,185 L470,206 C434,194 378,186 300,192 C196,200 104,228 42,260 Z" fill="#9e3018" opacity="0.55"/>
    <path d="M98,260 C168,224 252,206 346,202 C406,200 446,208 470,218 L470,260 Z" fill="#822211" opacity="0.65"/>
    <!-- Crisp White & Gold Perspective Lanes -->
    <path d="M10,248 C78,194 188,166 312,163 C386,161 440,168 470,177" fill="none" stroke="{GOLD_LT}" stroke-width="2.2"/>
    <path d="M22,260 C98,208 206,182 324,176 C394,172 442,179 470,188" fill="none" stroke="{CREAM}" stroke-width="1.8" opacity="0.92"/>
    <path d="M68,260 C142,216 238,194 344,190 C406,188 446,195 470,204" fill="none" stroke="{CREAM}" stroke-width="1.8" opacity="0.9"/>
    <path d="M132,260 C200,226 286,210 374,208 C422,207 452,213 470,220" fill="none" stroke="{CREAM}" stroke-width="1.8" opacity="0.88"/>
    <path d="M214,260 C268,238 334,226 406,225 C438,225 456,229 470,234" fill="none" stroke="{GOLD}" stroke-width="2.0" stroke-dasharray="9 6" opacity="0.82"/>

    <!-- Victory Pedestal & Shining Golden Trophy Behind Finish Line -->
    <g filter="url(#{p}sh)">
      <ellipse cx="364" cy="148" rx="30" ry="7" fill="#071a18" opacity="0.58"/>
      <rect x="342" y="139" width="44" height="9" rx="2" fill="#214d47" stroke="{INK}" stroke-width="1.2"/>
      <rect x="347" y="134" width="34" height="6" rx="1.5" fill="url(#{p}gold)" stroke="{INK}" stroke-width="1.1"/>
      {trophy_svg(364, 108, 0.72, f"{p}gold", INK)}
    </g>
    <!-- Finish Line Posts & Checkered Ribbon (foreground) -->
    <rect x="318" y="134" width="4.8" height="44" rx="2" fill="{CREAM}" stroke="{INK}" stroke-width="1.1"/>
    <rect x="394" y="138" width="4.8" height="42" rx="2" fill="{CREAM}" stroke="{INK}" stroke-width="1.1"/>
    {''.join(ribbon_checks)}
    {sparkle(338, 86, 6, GOLD_LT)}
    {sparkle(392, 92, 5, CREAM)}
    {sparkle(364, 70, 7.5, GOLD)}

    <!-- Trailing Sly Phantom: La Ignorancia (lower-left curve) -->
    <g transform="translate(108,194) scale(0.96)" filter="url(#{p}sh)">
      <path d="M-12,26 C-38,32 -58,18 -70,28 C-52,40 -30,44 -4,36 Z" fill="#170b2b" opacity="0.78"/>
      <path d="M-18,14 C-46,8 -62,-4 -72,5 C-54,18 -34,24 -10,20 Z" fill="#2c154d" opacity="0.68"/>
      <path d="M-24,38 C-26,8 -18,-22 -2,-34 C12,-44 26,-30 22,-10 C28,8 30,24 22,34 C6,38 -10,42 -24,38 Z" fill="url(#{p}cloak)" stroke="{INK}" stroke-width="1.8"/>
      <path d="M4,-24 C18,-26 24,-10 18,4 C10,10 0,6 -4,-4 C-6,-14 -2,-22 4,-24 Z" fill="#0c0618"/>
      <circle cx="3" cy="-8" r="5.4" fill="#ffb703" stroke="#fff3c4" stroke-width="1.1" filter="url(#{p}glow)"/>
      <circle cx="15" cy="-9" r="5.0" fill="#ffb703" stroke="#fff3c4" stroke-width="1.1" filter="url(#{p}glow)"/>
      <line x1="8" y1="-8.5" x2="10.2" y2="-8.8" stroke="#fff3c4" stroke-width="1.2"/>
      <circle cx="10" cy="11" r="5.4" fill="url(#{p}gold)" stroke="{INK}" stroke-width="0.9"/>
      <path d="M8.5,9.2 C8.5,7.4 11.7,7.4 11.7,9.4 C11.7,10.7 10.0,11.0 10.0,12.2" fill="none" stroke="{INK}" stroke-width="1.2" stroke-linecap="round"/>
      <circle cx="10.0" cy="14.0" r="0.9" fill="{INK}"/>
    </g>

    <!-- Hero Athletic Runner Surging Forward (Sculpted Tapered Silhouette) -->
    <g stroke="{GOLD_LT}" stroke-width="1.8" stroke-linecap="round" opacity="0.70">
      <line x1="164" y1="156" x2="208" y2="152"/>
      <line x1="148" y1="176" x2="200" y2="170"/>
      <line x1="170" y1="196" x2="214" y2="188"/>
    </g>
    <g transform="translate(254,178) scale(1.04)" filter="url(#{p}sh)">
      <!-- Ground contact shadow -->
      <ellipse cx="0" cy="40" rx="30" ry="6" fill="#3a1108" opacity="0.54"/>
      <!-- Back leg (sculpted thigh & calf kicked up) -->
      <path d="M-8,12 C-16,18 -24,22 -30,22 C-34,17 -38,10 -42,4 C-39,1 -35,2 -32,6 C-28,11 -25,14 -22,13 C-16,10 -10,6 -4,6 Z" fill="#b8734d" stroke="{INK}" stroke-width="1.4" stroke-linejoin="round"/>
      <!-- Back sneaker -->
      <path d="M-47,2 L-38,-2 L-35,4 L-45,9 Z" fill="{GOLD}" stroke="{INK}" stroke-width="1.2"/>
      <!-- Back arm sculpted -->
      <path d="M-8,-14 C-18,-10 -24,-6 -28,-6 C-32,-12 -35,-16 -38,-18 C-34,-21 -30,-20 -26,-14 C-22,-13 -16,-16 -10,-19 Z" fill="#b8734d" stroke="{INK}" stroke-width="1.3"/>
      <!-- Front leg (driving athletic stride) -->
      <path d="M0,10 C12,9 22,10 26,15 C27,21 23,30 19,37 L13,34 C16,28 17,22 16,18 C11,17 4,18 -4,16 Z" fill="#d99a72" stroke="{INK}" stroke-width="1.4" stroke-linejoin="round"/>
      <!-- Front sneaker -->
      <path d="M12,33 L24,35 L33,39 L26,43 L11,40 Z" fill="{CREAM}" stroke="{INK}" stroke-width="1.3"/>
      <path d="M15,36.5 L26,38.5" stroke="{TERRACOTTA}" stroke-width="2.2" stroke-linecap="round"/>
      <!-- Tapered shorts & dynamic leaning torso -->
      <path d="M-12,3 L10,5 L12,18 L-10,16 Z" fill="{TERRACOTTA}" stroke="{INK}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M-6,-22 C4,-22 12,-18 14,-12 L8,8 L-12,5 Z" fill="url(#{p}jersey)" stroke="{INK}" stroke-width="1.6" stroke-linejoin="round"/>
      <!-- Racing bib chevron highlight -->
      <path d="M-6,-10 L8,-6 L6,-1 L-7,-5 Z" fill="{GOLD}" opacity="0.92"/>
      <!-- Front arm pumping forward -->
      <path d="M8,-14 C16,-7 22,-2 28,-3 C32,-8 35,-12 37,-15 C41,-13 40,-8 34,-1 C29,4 23,4 16,-1 C11,-5 6,-8 4,-11 Z" fill="#d99a72" stroke="{INK}" stroke-width="1.3"/>
      <!-- Fluttering marigold-magenta headband ribbon -->
      <path d="M3,-34 C-12,-42 -28,-32 -44,-37 C-32,-26 -16,-24 0,-28 Z" fill="{MAGENTA}" stroke="{INK}" stroke-width="1.1"/>
      <path d="M1,-31 C-10,-32 -22,-25 -34,-27 C-24,-21 -12,-21 -1,-25 Z" fill="{GOLD}" opacity="0.88"/>
      <!-- Sculpted Head + Joyful Expression -->
      <circle cx="10" cy="-32" r="10.2" fill="#d99a72" stroke="{INK}" stroke-width="1.6"/>
      <path d="M0,-34 C2,-45 17,-45 19,-34 C13,-38 5,-38 0,-34 Z" fill="#21130d"/>
      <rect x="-0.5" y="-36.5" width="21" height="4.0" rx="1.8" fill="{GOLD}" stroke="{INK}" stroke-width="1.0"/>
      <circle cx="15" cy="-30.5" r="1.4" fill="{INK}"/>
      <path d="M12,-25.5 Q16,-23.5 18.5,-26" fill="none" stroke="{INK}" stroke-width="1.2" stroke-linecap="round"/>
      <!-- Rim highlight along jersey shoulder -->
      <path d="M-4,-20 C4,-20 10,-17 12,-12" fill="none" stroke="#b8fff0" stroke-width="1.8" stroke-linecap="round" opacity="0.72"/>
    </g>

    <!-- Papel Picado Pennant Festoons Across Top -->
    {papel_picado_garland(6, 18, 232, 46, 26, 7, 24, 28)}
    {papel_picado_garland(250, 48, 474, 18, 24, 7, 24, 28)}
    {''.join(confetti)}
  </g>
  {ornate_card_frame(w, h, 10, 12, GOLD, INK)}"""
    return svg_wrap(w, h, defs, body)


# ---------------------------------------------------------------------------
# 2. KEY ART: stage_bg.svg (1280x720) — Full-bleed TV studio backdrop
# ---------------------------------------------------------------------------
def gen_stage_bg() -> str:
    p = "sb_"
    rng = random.Random(1202)
    w, h = 1280, 720
    defs = "\n".join([
        lin_grad(f"{p}sky", 0, 0, 0, 1, [
            ("0%", "#031114", None), ("40%", "#072826", None),
            ("72%", "#0d3d37", None), ("88%", "#1d3d31", None), ("100%", "#2a2318", None),
        ]),
        rad_grad(f"{p}center_aura", 0.5, 0.44, 0.48, [
            ("0%", "#165c52", 0.34), ("58%", "#092a29", 0.14), ("100%", "#031114", 0.0),
        ]),
        rad_grad(f"{p}horizon_warm", 0.5, 0.78, 0.42, [
            ("0%", "#ffb703", 0.24), ("45%", "#d64527", 0.10), ("100%", "#031114", 0.0),
        ]),
        lin_grad(f"{p}beam_l", 0, 0, 0.8, 1, [
            ("0%", "#ffe8a3", 0.26), ("55%", "#ffb703", 0.08), ("100%", "#ffb703", 0.0),
        ]),
        lin_grad(f"{p}beam_r", 1, 0, 0.2, 1, [
            ("0%", "#b8fff0", 0.22), ("55%", "#06d6a0", 0.07), ("100%", "#06d6a0", 0.0),
        ]),
        lin_grad(f"{p}track_floor", 0, 0, 0, 1, [
            ("0%", "#592116", None), ("40%", "#8a321d", None), ("100%", "#2d110c", None),
        ]),
        lin_grad(f"{p}arch", 0, 0, 0, 1, [
            ("0%", "#2a9d8f", 0.24), ("100%", "#061d1c", 0.0),
        ]),
        glow_filter(f"{p}glow", 6.0),
    ])

    stars = starfield(20, 14, 1240, 420, 48, rng, [CREAM, GOLD_LT, "#a4f5e4"], 0.8, 2.2, 0.18, 0.65)
    edge_bokeh = (
        dot_bokeh(14, 240, 210, 280, 14, rng, [GOLD, TERRACOTTA_LT, TURQUOISE, MAGENTA], 6, 18, 0.05, 0.14)
        + "\n"
        + dot_bokeh(1056, 240, 210, 280, 14, rng, [GOLD, TERRACOTTA_LT, TURQUOISE, MAGENTA], 6, 18, 0.05, 0.14)
    )
    # Perspective track lane arcs at bottom
    lanes = []
    for i in range(6):
        y_edge = 558 + i * 28
        y_mid = 532 + i * 24
        col = GOLD_LT if i == 0 else (GOLD if i == 5 else CREAM)
        op = 0.55 if i in (0, 5) else 0.28
        sw = 2.4 if i in (0, 5) else 1.5
        dash = ' stroke-dasharray="18 14"' if i == 3 else ""
        lanes.append(f'<path d="M-40,{y_edge} Q640,{y_mid} 1320,{y_edge}" fill="none" stroke="{col}" stroke-width="{sw}" opacity="{op}"{dash}/>')

    body = f"""  <rect x="0" y="0" width="{w}" height="{h}" fill="url(#{p}sky)"/>
  <rect x="0" y="0" width="{w}" height="{h}" fill="url(#{p}center_aura)"/>
  <ellipse cx="640" cy="560" rx="580" ry="180" fill="url(#{p}horizon_warm)"/>
  {stars}

  <!-- Subtle Arena Stadium Truss Arches Framing Sides -->
  <path d="M-40,560 C-10,210 110,80 260,30" fill="none" stroke="url(#{p}arch)" stroke-width="5"/>
  <path d="M20,560 C46,240 160,115 300,56" fill="none" stroke="{GOLD_LT}" stroke-width="1.2" opacity="0.14"/>
  <path d="M1320,560 C1290,210 1170,80 1020,30" fill="none" stroke="url(#{p}arch)" stroke-width="5"/>
  <path d="M1260,560 C1234,240 1120,115 980,56" fill="none" stroke="{GOLD_LT}" stroke-width="1.2" opacity="0.14"/>
  <!-- Architectural horizontal distant tier bands + faint crowd pinpoints -->
  <path d="M0,492 Q640,446 1280,492 L1280,565 L0,565 Z" fill="#071f1e" opacity="0.72"/>
  <path d="M0,516 Q640,478 1280,516" fill="none" stroke="{GOLD}" stroke-width="1.2" opacity="0.22"/>
  <path d="M0,536 Q640,504 1280,536" fill="none" stroke="{TURQUOISE}" stroke-width="1.0" opacity="0.18"/>
  {dot_bokeh(12, 480, 1256, 54, 42, rng, [GOLD_LT, "#ffd166", "#ff9f1c", "#48cae4"], 1.1, 2.4, 0.14, 0.34)}

  <!-- Twin Dramatic Arena Spotlight Beams (Soft, keep center readable!) -->
  <polygon points="-20,-10 160,-10 660,720 340,720" fill="url(#{p}beam_l)"/>
  <polygon points="1300,-10 1120,-10 620,720 940,720" fill="url(#{p}beam_r)"/>
  <circle cx="88" cy="18" r="22" fill="#ffe9a6" opacity="0.55" filter="url(#{p}glow)"/>
  <circle cx="1192" cy="18" r="22" fill="#a8ffef" opacity="0.48" filter="url(#{p}glow)"/>

  <!-- Subtle Perspective Race Track Horizon Floor -->
  <path d="M-20,556 Q640,524 1300,556 L1300,720 L-20,720 Z" fill="url(#{p}track_floor)"/>
  {''.join(lanes)}
  <!-- Delicate perspective starting/finish ticks along left/right foreground -->
  <g stroke="{CREAM}" stroke-width="1.8" opacity="0.22">
    <line x1="160" y1="720" x2="290" y2="544"/>
    <line x1="1120" y1="720" x2="990" y2="544"/>
    <line x1="360" y1="720" x2="430" y2="538"/>
    <line x1="920" y1="720" x2="850" y2="538"/>
  </g>
  {edge_bokeh}

  <!-- Delicate Papel Picado Garlands Framing Top Corners Only -->
  {papel_picado_garland(-8, 18, 340, 8, 52, 8, 34, 42, op=0.82)}
  {papel_picado_garland(940, 8, 1288, 18, 52, 8, 34, 42, op=0.82)}
  {sparkle(165, 195, 7, GOLD_LT, 0.55)}
  {sparkle(1115, 205, 6.5, TURQUOISE, 0.50)}
  {sparkle(250, 355, 5, CREAM, 0.38)}
  {sparkle(1030, 340, 5, GOLD_LT, 0.38)}"""
    return svg_wrap(w, h, defs, body)


# ---------------------------------------------------------------------------
# 3. MASCOT: ignorancia.svg (240x240) — La Ignorancia
# ---------------------------------------------------------------------------
def gen_ignorancia() -> str:
    p = "ig_"
    rng = random.Random(1203)
    w, h = 240, 240
    defs = "\n".join([
        rad_grad(f"{p}halo", 0.5, 0.48, 0.48, [
            ("0%", "#ffbe0b", 0.38), ("42%", "#8338ec", 0.24),
            ("78%", "#240d42", 0.14), ("100%", "#160a26", 0.0),
        ]),
        lin_grad(f"{p}cloak", 0.1, 0, 0.9, 1, [
            ("0%", "#5c2f9e", None), ("36%", "#311857", None),
            ("78%", "#180b2e", None), ("100%", "#0d061c", None),
        ]),
        lin_grad(f"{p}cloak_inner", 0.5, 0, 0.5, 1, [
            ("0%", "#23103f", None), ("100%", "#080412", None),
        ]),
        lin_grad(f"{p}hood_rim", 0, 0, 1, 1, [
            ("0%", "#f7cf6d", None), ("50%", "#a563ff", None), ("100%", "#f4a261", None),
        ]),
        rad_grad(f"{p}lens", 0.4, 0.35, 0.65, [
            ("0%", "#fff8cf", None), ("42%", "#ffca28", None),
            ("82%", "#f4770b", None), ("100%", "#9e3400", None),
        ]),
        lin_grad(f"{p}gold", 0, 0, 1, 1, [
            ("0%", "#fff3bf", None), ("45%", "#ffb703", None), ("100%", "#a85c08", None),
        ]),
        lin_grad(f"{p}smoke", 0.5, 0, 0.5, 1, [
            ("0%", "#3b1d63", 0.85), ("60%", "#1a0c2e", 0.92), ("100%", "#0b0517", 0.35),
        ]),
        glow_filter(f"{p}glow", 3.6),
        shadow_filter(f"{p}sh", 0, 6, 6, "#080312", 0.65),
    ])

    motes = starfield(26, 20, 188, 175, 18, rng, [GOLD_LT, "#d6b8ff", "#ff9f1c"], 0.9, 2.2, 0.35, 0.85)
    body = f"""  <!-- Ambient floating twilight halo (no hard frame box!) -->
  <circle cx="120" cy="118" r="110" fill="url(#{p}halo)"/>
  <circle cx="120" cy="116" r="84" fill="none" stroke="{GOLD}" stroke-width="1.2" stroke-dasharray="6 7" opacity="0.34"/>
  <circle cx="120" cy="116" r="95" fill="none" stroke="#9b5de5" stroke-width="0.9" opacity="0.28"/>
  {motes}
  <!-- Faint decorative swirling question-curl smoke wisps behind shoulders -->
  <path d="M48,136 C28,116 32,78 58,64 C74,56 90,62 96,76" fill="none" stroke="#7b4bd4" stroke-width="3.2" stroke-linecap="round" opacity="0.35"/>
  <path d="M192,136 C212,116 208,78 182,64 C166,56 150,62 144,76" fill="none" stroke="{GOLD}" stroke-width="2.2" stroke-linecap="round" opacity="0.30"/>

  <!-- Swirling Smoky Ink Wisps Underneath -->
  <g>
    <path d="M62,168 C44,182 32,202 52,216 C70,228 96,214 114,224 C138,236 174,228 186,210 C198,194 186,174 170,164 Z" fill="url(#{p}smoke)"/>
    <path d="M52,188 C26,184 22,162 40,152 C46,162 46,176 62,178 Z" fill="#2b144d" opacity="0.88"/>
    <path d="M188,186 C214,182 218,158 198,148 C194,160 192,174 176,178 Z" fill="#2b144d" opacity="0.88"/>
    <path d="M84,212 C74,226 86,236 106,232 C98,224 102,218 112,216 Z" fill="#170a2b"/>
    <path d="M150,214 C160,226 150,236 130,232 C138,224 134,218 124,216 Z" fill="#170a2b"/>
    <circle cx="52" cy="198" r="7" fill="#3a1d5e" opacity="0.55"/>
    <circle cx="188" cy="196" r="8" fill="#3a1d5e" opacity="0.52"/>
    <circle cx="120" cy="218" r="10" fill="#1a0c2e" opacity="0.72"/>
  </g>

  <!-- Main Mischievous Hooded Cloak -->
  <g filter="url(#{p}sh)">
    <!-- Back billowing cape edges -->
    <path d="M46,178 C36,142 46,98 70,68 C88,44 108,26 132,32 C156,38 176,62 190,94 C202,126 204,158 192,182 C164,198 78,200 46,178 Z"
          fill="url(#{p}cloak)" stroke="{INK}" stroke-width="2.8" stroke-linejoin="round"/>
    <!-- Pointed mischievous hood tip curling left-up -->
    <path d="M98,42 C82,24 62,22 48,36 C60,36 70,44 74,56 Z" fill="#3e1f70" stroke="{INK}" stroke-width="2.2" stroke-linejoin="round"/>
    <!-- Warm marigold/lavender outer hood rim-light -->
    <path d="M62,158 C56,118 68,66 106,42 C138,26 174,52 184,104 C188,128 188,150 180,168" fill="none" stroke="url(#{p}hood_rim)" stroke-width="2.4" stroke-linecap="round" opacity="0.72"/>
    <!-- Deep hooded face opening with gold trim -->
    <path d="M120,56 C152,56 168,86 164,122 C160,148 140,162 120,162 C100,162 80,148 76,122 C72,86 88,56 120,56 Z"
          fill="url(#{p}cloak_inner)" stroke="url(#{p}gold)" stroke-width="2.8"/>
    <path d="M120,62 C146,62 161,88 158,120 C155,142 138,155 120,155 C102,155 85,142 82,120 C79,88 94,62 120,62 Z"
          fill="#06030d" stroke="#532a91" stroke-width="1.2"/>

    <!-- Sly Raised Arched Eyebrows -->
    <path d="M84,96 Q98,82 114,92" fill="none" stroke="{GOLD_LT}" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M126,90 Q142,74 156,90" fill="none" stroke="{GOLD_LT}" stroke-width="3.2" stroke-linecap="round"/>

    <!-- Iconic Glowing Amber Spectacles -->
    <g filter="url(#{p}glow)">
      <!-- Bridge & temple arms -->
      <path d="M113,110 Q120,103 127,110" fill="none" stroke="{GOLD}" stroke-width="3.2" stroke-linecap="round"/>
      <line x1="75" y1="108" x2="84" y2="111" stroke="{GOLD}" stroke-width="2.6"/>
      <line x1="156" y1="109" x2="165" y2="106" stroke="{GOLD}" stroke-width="2.6"/>
      <!-- Left lens -->
      <circle cx="99" cy="112" r="15.5" fill="url(#{p}lens)" stroke="url(#{p}gold)" stroke-width="3.4"/>
      <!-- Right lens (slightly larger mischievous cocked tilt) -->
      <circle cx="141" cy="110" r="16.5" fill="url(#{p}lens)" stroke="url(#{p}gold)" stroke-width="3.4"/>
    </g>
    <!-- Sly half-lidded mischievous pupils & specular slashes -->
    <path d="M89,112 Q99,106 109,112 Q103,121 94,120 Z" fill="#1b0d06"/>
    <circle cx="101" cy="114" r="2.2" fill="#fff8d6"/>
    <path d="M131,111 Q141,103 151,110 Q145,120 135,119 Z" fill="#1b0d06"/>
    <circle cx="143" cy="113" r="2.4" fill="#fff8d6"/>
    <path d="M88,104 L95,99" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.72"/>
    <path d="M130,102 L138,96" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.72"/>

    <!-- Crooked Mischievous Grin -->
    <path d="M102,136 Q120,147 142,133" fill="none" stroke="{GOLD_LT}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M140,130 L146,135" stroke="{GOLD_LT}" stroke-width="2.0" stroke-linecap="round"/>

    <!-- Draped Cloak Collar & Folds -->
    <path d="M68,154 C92,168 148,168 172,154 C180,174 176,192 152,196 C134,199 106,199 88,196 C64,192 60,174 68,154 Z"
          fill="#2d1552" stroke="{INK}" stroke-width="2.2"/>
    <path d="M86,162 C90,178 96,192 102,198" fill="none" stroke="#130824" stroke-width="2.0"/>
    <path d="M154,162 C150,178 144,192 138,198" fill="none" stroke="#130824" stroke-width="2.0"/>
    <path d="M74,158 C96,170 144,170 166,158" fill="none" stroke="{GOLD}" stroke-width="1.8" opacity="0.82"/>

    <!-- Ornate Gold '?' Cloak Clasp (pure vector path + circle, zero <text>!) -->
    <circle cx="120" cy="166" r="16.5" fill="url(#{p}gold)" stroke="{INK}" stroke-width="2.2"/>
    <circle cx="120" cy="166" r="12.5" fill="#2a114d" stroke="#ffe599" stroke-width="1.2"/>
    <path d="M114.6,160.8 C114.6,156.6 125.6,156.4 125.6,161.4 C125.6,164.6 120.2,165.4 120.2,168.4"
          fill="none" stroke="#ffe9a6" stroke-width="3.4" stroke-linecap="round"/>
    <circle cx="120.2" cy="173.4" r="2.1" fill="#ffe9a6"/>
  </g>

  <!-- Crisp Editorial Sparkles -->
  {sparkle(46, 56, 8, GOLD_LT)}
  {sparkle(194, 62, 6.5, "#d8b4ff")}
  {sparkle(36, 134, 5, TURQUOISE)}
  {sparkle(204, 128, 5.5, GOLD)}"""
    return svg_wrap(w, h, defs, body)


# ---------------------------------------------------------------------------
# 4. SIX CATEGORY MEDALLIONS (160x160)
# ---------------------------------------------------------------------------
def build_medallion(prefix: str, c_top: str, c_mid: str, c_bot: str, ray_col: str, art_svg: str, extra_defs: str = "") -> str:
    w, h = 160, 160
    p = prefix
    defs = "\n".join([
        f'    <clipPath id="{p}clip"><circle cx="80" cy="80" r="61"/></clipPath>',
        rad_grad(f"{p}bg", 0.5, 0.36, 0.72, [("0%", c_top, None), ("58%", c_mid, None), ("100%", c_bot, None)]),
        lin_grad(f"{p}rim", 0, 0, 1, 1, [
            ("0%", "#fff2bd", None), ("28%", "#f4b41a", None),
            ("58%", "#9e6108", None), ("82%", "#ffd166", None), ("100%", "#704204", None),
        ]),
        lin_grad(f"{p}gloss", 0, 0, 0, 1, [("0%", "#ffffff", 0.38), ("100%", "#ffffff", 0.0)]),
        shadow_filter(f"{p}sh", 0, 4, 4, "#06080a", 0.55),
        glow_filter(f"{p}glow", 2.5),
        extra_defs,
    ])
    rivets = []
    for i in range(16):
        a = i * 2 * math.pi / 16
        rx = 80 + math.cos(a) * 68.5
        ry = 80 + math.sin(a) * 68.5
        r_sz = 2.6 if i % 4 == 0 else 1.5
        fill = CREAM if i % 4 == 0 else "#fff0b5"
        rivets.append(f'<circle cx="{f(rx)}" cy="{f(ry)}" r="{f(r_sz)}" fill="{fill}" stroke="#593503" stroke-width="0.6"/>')

    body = f"""  <!-- Drop-shadow & Ornate Beveled Metallic Medallion Base -->
  <circle cx="80" cy="83" r="74" fill="#070a0b" opacity="0.48"/>
  <circle cx="80" cy="80" r="73" fill="url(#{p}rim)" stroke="{INK}" stroke-width="2.6"/>
  <circle cx="80" cy="80" r="64.5" fill="#211408" stroke="#ffe8a3" stroke-width="1.2"/>
  {''.join(rivets)}
  <!-- Enameled Clipped Scene -->
  <g clip-path="url(#{p}clip)">
    <circle cx="80" cy="80" r="61" fill="url(#{p}bg)"/>
    {sunburst_rays(80, 80, 10, 68, 16, ray_col, 0.14, 0.1)}
    <circle cx="80" cy="80" r="55" fill="none" stroke="{GOLD_LT}" stroke-width="0.9" stroke-dasharray="3 4" opacity="0.45"/>
    {art_svg}
    <!-- Enamel glass top specular arc -->
    <path d="M26,64 C38,24 122,24 134,64 C112,48 48,48 26,64 Z" fill="url(#{p}gloss)"/>
  </g>
  <circle cx="80" cy="80" r="61" fill="none" stroke="{GOLD_LT}" stroke-width="1.4" opacity="0.88"/>
  <circle cx="80" cy="80" r="59.5" fill="none" stroke="{INK}" stroke-width="1.2" opacity="0.55"/>"""
    return svg_wrap(w, h, defs, body)


def gen_cat_history() -> str:
    p = "ch_"
    extra = "\n".join([
        lin_grad(f"{p}marble", 0, 0, 1, 0, [("0%", "#cfc2ac", None), ("45%", "#faf3e3", None), ("100%", "#9e8e74", None)]),
        lin_grad(f"{p}brass", 0, 0, 1, 0, [("0%", "#9c5e08", None), ("40%", "#ffe596", None), ("100%", "#804904", None)]),
        lin_grad(f"{p}sand", 0, 0, 0, 1, [("0%", "#ffe694", None), ("100%", "#d97706", None)]),
    ])
    art = f"""    <!-- Classical Fluted Marble Column behind left -->
    <g transform="translate(52,86) rotate(-10)">
      <rect x="-13" y="-36" width="26" height="72" fill="url(#{p}marble)" stroke="{INK}" stroke-width="1.5"/>
      <line x1="-6" y1="-34" x2="-6" y2="34" stroke="#8a7a62" stroke-width="1.4"/>
      <line x1="0" y1="-34" x2="0" y2="34" stroke="#8a7a62" stroke-width="1.4"/>
      <line x1="6" y1="-34" x2="6" y2="34" stroke="#8a7a62" stroke-width="1.4"/>
      <rect x="-18" y="-42" width="36" height="8" rx="2" fill="url(#{p}marble)" stroke="{INK}" stroke-width="1.4"/>
      <circle cx="-15" cy="-36" r="4.5" fill="{CREAM}" stroke="{INK}" stroke-width="1.2"/>
      <circle cx="15" cy="-36" r="4.5" fill="{CREAM}" stroke="{INK}" stroke-width="1.2"/>
      <rect x="-17" y="34" width="34" height="7" rx="1.5" fill="url(#{p}marble)" stroke="{INK}" stroke-width="1.4"/>
    </g>
    <!-- Symmetrical Laurel Wreath -->
    {laurel_branch(80, 86, 46, 128, 224, 6, GOLD)}
    {laurel_branch(80, 86, 46, 52, -44, 6, GOLD)}
    <!-- Antique Golden Hourglass -->
    <g transform="translate(88,81)" filter="url(#{p}sh)">
      <line x1="-18" y1="-32" x2="-18" y2="32" stroke="url(#{p}brass)" stroke-width="3.2"/>
      <line x1="18" y1="-32" x2="18" y2="32" stroke="url(#{p}brass)" stroke-width="3.2"/>
      <path d="M-16,-30 L16,-30 C16,-14 6,-6 2,0 C6,6 16,14 16,30 L-16,30 C-16,14 -6,6 -2,0 C-6,-6 -16,-14 -16,-30 Z"
            fill="#d9f4ff" fill-opacity="0.48" stroke="{INK}" stroke-width="1.6"/>
      <!-- Top & bottom sand -->
      <path d="M-13,-18 L13,-18 C11,-9 5,-4 0,-2 C-5,-4 -11,-9 -13,-18 Z" fill="url(#{p}sand)"/>
      <line x1="0" y1="-1" x2="0" y2="21" stroke="#ffd166" stroke-width="1.8"/>
      <path d="M-14,29 C-8,18 -2,15 0,14 C2,15 8,18 14,29 Z" fill="url(#{p}sand)"/>
      <!-- Glass glint -->
      <path d="M-10,-25 C-9,-14 -5,-10 -3,-6" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.72"/>
      <!-- Turned brass caps -->
      <rect x="-23" y="-36" width="46" height="7" rx="3" fill="url(#{p}brass)" stroke="{INK}" stroke-width="1.5"/>
      <rect x="-23" y="29" width="46" height="7" rx="3" fill="url(#{p}brass)" stroke="{INK}" stroke-width="1.5"/>
    </g>
    {sparkle(118, 42, 6, GOLD_LT)}
    {sparkle(42, 50, 4.5, CREAM)}"""
    return build_medallion(p, "#e05a3a", "#9e1c24", "#470c14", GOLD_LT, art, extra)


def gen_cat_geography() -> str:
    p = "cg_"
    extra = "\n".join([
        rad_grad(f"{p}ocean", 0.38, 0.32, 0.65, [("0%", "#6be5f5", None), ("58%", "#118ab2", None), ("100%", "#063b54", None)]),
        lin_grad(f"{p}brass", 0, 0, 1, 1, [("0%", "#ffe8a3", None), ("55%", "#d9921c", None), ("100%", "#6b4104", None)]),
    ])
    art = f"""    <!-- Puffy clouds drifting behind globe -->
    <g fill="{CREAM}" opacity="0.78">
      <circle cx="44" cy="56" r="11"/><circle cx="56" cy="52" r="13"/><circle cx="66" cy="58" r="9"/>
      <circle cx="116" cy="48" r="9"/><circle cx="126" cy="44" r="11"/>
    </g>
    <!-- Brass Globe Stand -->
    <g transform="translate(76,78) rotate(-18)" filter="url(#{p}sh)">
      <path d="M0,-43 A43,43 0 1,1 0,43" fill="none" stroke="url(#{p}brass)" stroke-width="5.2" stroke-linecap="round"/>
      <path d="M0,-43 A43,43 0 1,1 0,43" fill="none" stroke="{INK}" stroke-width="1.1"/>
      <line x1="0" y1="-48" x2="0" y2="48" stroke="url(#{p}brass)" stroke-width="3.2"/>
      <!-- Globe Sphere -->
      <circle cx="0" cy="0" r="35" fill="url(#{p}ocean)" stroke="{INK}" stroke-width="1.8"/>
      <!-- Latitude/Longitude grid -->
      <ellipse cx="0" cy="0" rx="18" ry="35" fill="none" stroke="#c8f7ff" stroke-width="0.9" opacity="0.52"/>
      <line x1="-35" y1="0" x2="35" y2="0" stroke="#c8f7ff" stroke-width="0.9" opacity="0.52"/>
      <path d="M-31,-16 Q0,-22 31,-16" fill="none" stroke="#c8f7ff" stroke-width="0.9" opacity="0.48"/>
      <path d="M-31,16 Q0,22 31,16" fill="none" stroke="#c8f7ff" stroke-width="0.9" opacity="0.48"/>
      <!-- Stylized Emerald Continents -->
      <path d="M-24,-14 C-16,-24 -4,-20 -2,-10 C-6,-2 -16,-4 -12,6 C-6,14 -14,24 -22,20 C-28,12 -30,-4 -24,-14 Z" fill="#2ec486" stroke="#0d5738" stroke-width="0.9"/>
      <path d="M10,-22 C20,-20 28,-10 24,0 C18,6 26,14 18,22 C10,18 6,6 10,-6 Z" fill="#38d493" stroke="#0d5738" stroke-width="0.9"/>
      <ellipse cx="-12" cy="-14" rx="10" ry="5" fill="#ffffff" opacity="0.28"/>
    </g>
    <!-- Connected Brass Pedestal & Stem -->
    <rect x="72" y="114" width="8" height="10" rx="1.5" fill="url(#{p}brass)" stroke="{INK}" stroke-width="1.2"/>
    <ellipse cx="76" cy="116" rx="7" ry="2.2" fill="#ffe8a3" stroke="{INK}" stroke-width="1.0"/>
    <rect x="59" y="121" width="34" height="7" rx="3" fill="url(#{p}brass)" stroke="{INK}" stroke-width="1.3"/>
    <!-- Crimson & Cream Compass Rose Foreground Right -->
    {compass_rose(108, 108, 23, GOLD, "#d62828", CREAM, INK)}
    {sparkle(42, 102, 5, GOLD_LT)}"""
    return build_medallion(p, "#34d1bf", "#0d6e8a", "#072f4a", "#a8f7ff", art, extra)


def gen_cat_science() -> str:
    p = "cs_"
    extra = "\n".join([
        lin_grad(f"{p}liquid", 0, 0, 0, 1, [("0%", "#64ffda", None), ("60%", "#06d6a0", None), ("100%", "#027a66", None)]),
        lin_grad(f"{p}glass", 0, 0, 1, 1, [("0%", "#e3fbff", 0.55), ("100%", "#48cae4", 0.25)]),
    ])
    art = f"""    <!-- Orbital Atom Rings -->
    <g transform="translate(80,68)">
      <ellipse cx="0" cy="0" rx="44" ry="15" transform="rotate(-28)" fill="none" stroke="#9bf6ff" stroke-width="2.6" opacity="0.92"/>
      <ellipse cx="0" cy="0" rx="44" ry="15" transform="rotate(28)" fill="none" stroke="{GOLD_LT}" stroke-width="2.6" opacity="0.92"/>
      <ellipse cx="0" cy="0" rx="44" ry="15" transform="rotate(90)" fill="none" stroke="#64ffda" stroke-width="2.2" opacity="0.72"/>
      <!-- Nucleus -->
      <circle cx="0" cy="0" r="8.5" fill="{GOLD}" stroke="{INK}" stroke-width="1.4" filter="url(#{p}glow)"/>
      <circle cx="-2.5" cy="-2.5" r="2.6" fill="#fff9db"/>
      <!-- Electron beads -->
      <circle cx="38" cy="-19" r="4.2" fill="#9bf6ff" stroke="{INK}" stroke-width="1"/>
      <circle cx="-36" cy="-20" r="4.2" fill="{GOLD_LT}" stroke="{INK}" stroke-width="1"/>
      <circle cx="0" cy="43" r="3.8" fill="#64ffda" stroke="{INK}" stroke-width="1"/>
    </g>
    <!-- Bubbling Emerald Erlenmeyer Beaker -->
    <g transform="translate(80,104)" filter="url(#{p}sh)">
      <path d="M-8,-28 L8,-28 L8,-10 L26,20 C28,24 25,28 20,28 L-20,28 C-25,28 -28,24 -26,20 L-8,-10 Z"
            fill="url(#{p}glass)" stroke="{INK}" stroke-width="1.9" stroke-linejoin="round"/>
      <path d="M-16,6 Q0,11 16,6 L24,20 C26,23 23,26 19,26 L-19,26 C-23,26 -26,23 -24,20 Z"
            fill="url(#{p}liquid)"/>
      <ellipse cx="0" cy="6" rx="16" ry="3.2" fill="#b8ffe8" opacity="0.82"/>
      <rect x="-11" y="-31" width="22" height="5" rx="2" fill="{CREAM}" stroke="{INK}" stroke-width="1.3"/>
      <circle cx="-7" cy="18" r="3.2" fill="#e6fff7" opacity="0.85"/>
      <circle cx="8" cy="14" r="2.4" fill="#e6fff7" opacity="0.85"/>
      <circle cx="-2" cy="-2" r="3.6" fill="#9effe2" stroke="{INK}" stroke-width="0.7"/>
      <circle cx="5" cy="-16" r="2.8" fill="#c7fff0" stroke="{INK}" stroke-width="0.7"/>
      <circle cx="-3" cy="-38" r="3.2" fill="#9effe2" opacity="0.85"/>
      <path d="M-6,-20 L-6,-10 L-19,16" fill="none" stroke="#ffffff" stroke-width="2.0" stroke-linecap="round" opacity="0.58"/>
    </g>
    {sparkle(42, 46, 5.5, GOLD_LT)}
    {sparkle(118, 102, 6, "#9bf6ff")}"""
    return build_medallion(p, "#16db93", "#0b7a75", "#042b2c", "#9effe2", art, extra)


def gen_cat_arts_sports() -> str:
    p = "ca_"
    extra = "\n".join([
        lin_grad(f"{p}gold", 0, 0, 1, 1, [("0%", "#fff3bf", None), ("45%", "#ffb703", None), ("100%", "#9e5c06", None)]),
        lin_grad(f"{p}mask", 0, 0, 0, 1, [("0%", "#fff9ed", None), ("100%", "#e6d2b5", None)]),
    ])
    art = f"""    <!-- Diagonal Paintbrush behind -->
    <g transform="translate(80,78) rotate(-42)" filter="url(#{p}sh)">
      <rect x="-4" y="-50" width="8" height="70" rx="3" fill="#a8572a" stroke="{INK}" stroke-width="1.3"/>
      <rect x="-5" y="18" width="10" height="12" rx="1" fill="#e6edf0" stroke="{INK}" stroke-width="1.2"/>
      <path d="M-5,30 C-7,40 -3,47 0,50 C3,47 7,40 5,30 Z" fill="#06d6a0" stroke="{INK}" stroke-width="1.3"/>
      <path d="M-2,34 Q0,44 2,46" stroke="#b8ffe8" stroke-width="1.3" fill="none"/>
    </g>
    <!-- Comedy Theater Mask (left) -->
    <g transform="translate(60,72) rotate(-14)" filter="url(#{p}sh)">
      <path d="M-22,-22 C-8,-28 8,-28 22,-22 C24,2 18,22 0,29 C-18,22 -24,2 -22,-22 Z"
            fill="url(#{p}mask)" stroke="{INK}" stroke-width="1.8"/>
      <path d="M-13,-7 Q-7,-14 -2,-7" fill="none" stroke="{INK}" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M2,-7 Q7,-14 13,-7" fill="none" stroke="{INK}" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="-13" cy="2" r="4.2" fill="#ff758f" opacity="0.55"/>
      <circle cx="13" cy="2" r="4.2" fill="#ff758f" opacity="0.55"/>
      <path d="M-13,6 Q0,22 13,6 Q0,13 -13,6 Z" fill="#b5173e" stroke="{INK}" stroke-width="1.4"/>
      <path d="M-9,-20 C0,-22 9,-20 14,-16" stroke="{GOLD}" stroke-width="2.0" fill="none" stroke-linecap="round"/>
    </g>
    <!-- Gleaming Golden Trophy Cup (right) -->
    <g filter="url(#{p}sh)">
      {trophy_svg(100, 96, 0.72, f"{p}gold", INK)}
    </g>
    {sparkle(116, 48, 8.5, GOLD_LT)}
    {sparkle(46, 114, 6, "#ffd6e7")}"""
    return build_medallion(p, "#e03c8a", "#9c1458", "#3b0a2c", "#ffd6ea", art, extra)


def gen_cat_general_nature() -> str:
    p = "cn_"
    extra = "\n".join([
        rad_grad(f"{p}bulb", 0.5, 0.38, 0.58, [("0%", "#fff9cf", 0.95), ("62%", "#ffd166", 0.78), ("100%", "#e09f1f", 0.85)]),
        lin_grad(f"{p}leaf", 0, 0, 1, 1, [("0%", "#52e596", None), ("100%", "#187a42", None)]),
    ])
    art = f"""    <!-- Radiant Lightbulb Rays -->
    {sunburst_rays(76, 72, 34, 54, 12, GOLD_LT, 0.42, 0.2)}
    <!-- Golden Lightbulb Framing Green Sprout -->
    <g transform="translate(76,82)" filter="url(#{p}sh)">
      <path d="M0,-38 C-21,-38 -31,-22 -29,-5 C-27,8 -17,15 -14,26 L14,26 C17,15 27,8 29,-5 C31,-22 21,-38 0,-38 Z"
            fill="url(#{p}bulb)" stroke="{INK}" stroke-width="2.0"/>
      <!-- Green Sprout Inside -->
      <path d="M0,25 L0,-4" stroke="#187a42" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M0,4 C-12,2 -19,-10 -13,-18 C-4,-17 0,-7 0,4 Z" fill="url(#{p}leaf)" stroke="{INK}" stroke-width="1.2"/>
      <path d="M0,-2 C12,-4 19,-16 13,-24 C4,-23 0,-13 0,-2 Z" fill="url(#{p}leaf)" stroke="{INK}" stroke-width="1.2"/>
      <path d="M-9,-12 L-2,-2" stroke="#b7ffcb" stroke-width="1.0" opacity="0.72"/>
      <path d="M9,-18 L2,-8" stroke="#b7ffcb" stroke-width="1.0" opacity="0.72"/>
      <!-- Bulb specular highlight -->
      <path d="M-20,-18 C-16,-28 -8,-31 -2,-31" fill="none" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round" opacity="0.72"/>
      <!-- Screw base -->
      <rect x="-13" y="25" width="26" height="6" rx="2" fill="#b8c1c7" stroke="{INK}" stroke-width="1.4"/>
      <rect x="-11" y="31" width="22" height="5.5" rx="2" fill="#8d99a1" stroke="{INK}" stroke-width="1.4"/>
      <path d="M-6,36.5 Q0,42 6,36.5 Z" fill="#464d52" stroke="{INK}" stroke-width="1.2"/>
    </g>
    <!-- Hovering Monarch Butterfly Upper-Right -->
    <g transform="translate(115,52) rotate(18)" filter="url(#{p}sh)">
      <path d="M0,0 C-10,-14 -22,-8 -18,2 C-14,8 -4,6 0,2 Z" fill="#ff7b00" stroke="{INK}" stroke-width="1.5"/>
      <path d="M0,0 C10,-14 22,-8 18,2 C14,8 4,6 0,2 Z" fill="#ff9500" stroke="{INK}" stroke-width="1.5"/>
      <path d="M0,2 C-8,4 -14,14 -7,16 C-2,17 0,9 0,4 Z" fill="#ff6d00" stroke="{INK}" stroke-width="1.3"/>
      <path d="M0,2 C8,4 14,14 7,16 C2,17 0,9 0,4 Z" fill="#ff8500" stroke="{INK}" stroke-width="1.3"/>
      <ellipse cx="0" cy="4" rx="1.9" ry="7.5" fill="{INK}"/>
      <circle cx="-13" cy="-3" r="1.1" fill="{CREAM}"/><circle cx="13" cy="-3" r="1.1" fill="{CREAM}"/>
    </g>
    {sparkle(42, 108, 5, GOLD_LT)}"""
    return build_medallion(p, "#e9a825", "#7a6f19", "#2c3211", "#fff0a6", art, extra)


def gen_cat_mexico_latam() -> str:
    p = "cm_"
    extra = "\n".join([
        lin_grad(f"{p}sun", 0, 0, 0, 1, [("0%", "#fff3b0", None), ("60%", "#ff9f1c", None), ("100%", "#e85d04", None)]),
        lin_grad(f"{p}stone", 0, 0, 1, 0, [("0%", "#e6be8a", None), ("50%", "#d4986a", None), ("100%", "#9e5a38", None)]),
    ])
    art = f"""    <!-- Radiant Marigold Sun Disk -->
    <circle cx="80" cy="68" r="30" fill="url(#{p}sun)" stroke="#7f2a00" stroke-width="1.3"/>
    <circle cx="80" cy="68" r="24" fill="none" stroke="#fff3c4" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.8"/>
    <!-- Mini Papel Picado Rim Arc Hugging Top Inner Edge -->
    {papel_picado_garland(28, 46, 132, 46, -24, 6, 13, 14, [MAGENTA, GOLD, TURQUOISE, CREAM, "#e85d04", VIOLET])}
    <!-- Stepped Mesoamerican Pyramid -->
    <g filter="url(#{p}sh)">
      <rect x="34" y="102" width="92" height="16" fill="url(#{p}stone)" stroke="{INK}" stroke-width="1.4"/>
      <rect x="44" y="89" width="72" height="13" fill="url(#{p}stone)" stroke="{INK}" stroke-width="1.4"/>
      <rect x="54" y="77" width="52" height="12" fill="url(#{p}stone)" stroke="{INK}" stroke-width="1.4"/>
      <rect x="64" y="66" width="32" height="11" fill="url(#{p}stone)" stroke="{INK}" stroke-width="1.4"/>
      <!-- Top temple -->
      <rect x="70" y="54" width="20" height="12" fill="#e6be8a" stroke="{INK}" stroke-width="1.3"/>
      <rect x="76" y="58" width="8" height="8" fill="#2b160d"/>
      <!-- Central stairway -->
      <polygon points="73,66 87,66 96,118 64,118" fill="#f3dfc1" stroke="{INK}" stroke-width="1.2"/>
      <line x1="71" y1="76" x2="89" y2="76" stroke="{TERRACOTTA_DK}" stroke-width="1.2"/>
      <line x1="69" y1="86" x2="91" y2="86" stroke="{TERRACOTTA_DK}" stroke-width="1.2"/>
      <line x1="67" y1="96" x2="93" y2="96" stroke="{TERRACOTTA_DK}" stroke-width="1.2"/>
      <line x1="65" y1="106" x2="95" y2="106" stroke="{TERRACOTTA_DK}" stroke-width="1.2"/>
    </g>
    <!-- Foreground Ground + Agave/Cactus Silhouettes -->
    <path d="M18,118 Q80,110 142,118 L142,145 L18,145 Z" fill="#174d44"/>
    {agave_sil(44, 122, 26, "#0d6658", "#2a9d8f")}
    {agave_sil(116, 122, 24, "#0d6658", "#2a9d8f")}
    {marigold_flower(80, 126, 8.5)}"""
    return build_medallion(p, "#2ec4b6", "#137a76", "#5a2117", GOLD_LT, art, extra)


# ---------------------------------------------------------------------------
# 5. EIGHTEEN TOPIC QUESTION ILLUSTRATION CARDS (400x240)
# ---------------------------------------------------------------------------
def build_topic_card(prefix: str, frame_accent: str, extra_defs: str, scene: str, vig_op: float = 0.36) -> str:
    w, h = 400, 240
    vig_def, vig_rect = vignette_overlay(prefix, 10, 10, 380, 220, 11, vig_op)
    defs = "\n".join([
        f'    <clipPath id="{prefix}clip"><rect x="10" y="10" width="380" height="220" rx="11"/></clipPath>',
        glow_filter(f"{prefix}glow", 3.0),
        shadow_filter(f"{prefix}sh", 0, 3, 3.5, "#080a0d", 0.5),
        vig_def,
        extra_defs,
    ])
    body = f"""  <rect x="0" y="0" width="{w}" height="{h}" fill="#0d0b0a"/>
  <g clip-path="url(#{prefix}clip)">
{scene}
    {vig_rect}
  </g>
  {ornate_card_frame(w, h, 10, 11, frame_accent, INK)}"""
    return svg_wrap(w, h, defs, body)


# --- HISTORY (3) ---
def gen_art_ancient() -> str:
    p = "t01_"
    rng = random.Random(1301)
    defs = "\n".join([
        lin_grad(f"{p}sky", 0, 0, 0, 1, [("0%", "#3b132b", None), ("42%", "#b53c31", None), ("76%", "#f4a261", None), ("100%", "#ffe596", None)]),
        lin_grad(f"{p}pyr_l", 0, 0, 1, 1, [("0%", "#ffe396", None), ("100%", "#d9822b", None)]),
        lin_grad(f"{p}pyr_d", 0, 0, 1, 1, [("0%", "#8f411c", None), ("100%", "#451c0d", None)]),
        lin_grad(f"{p}sand", 0, 0, 0, 1, [("0%", "#e0913c", None), ("100%", "#8c4214", None)]),
    ])
    glyphs = []
    for i in range(9):
        gx = 38 + i * 40
        if i % 3 == 0:
            glyphs.append(f'<circle cx="{gx}" cy="215" r="4.5" fill="none" stroke="{GOLD_LT}" stroke-width="1.2"/><circle cx="{gx}" cy="215" r="1.6" fill="{GOLD_LT}"/>')
        elif i % 3 == 1:
            glyphs.append(f'<path d="M{gx-7},215 Q{gx},208 {gx+7},215 Q{gx},222 {gx-7},215 Z" fill="none" stroke="{GOLD_LT}" stroke-width="1.2"/><circle cx="{gx}" cy="215" r="1.6" fill="{GOLD_LT}"/>')
        else:
            glyphs.append(f'<polygon points="{gx},209 {gx+5},215 {gx},221 {gx-5},215" fill="{GOLD_LT}" opacity="0.86"/>')
    # Subtle pyramid masonry courses on sunlit faces
    courses = "\n".join([
        f'<line x1="126" y1="108" x2="170" y2="108" stroke="#a65b1a" stroke-width="0.9" opacity="0.45"/>',
        f'<line x1="112" y1="128" x2="179" y2="128" stroke="#a65b1a" stroke-width="0.9" opacity="0.45"/>',
        f'<line x1="216" y1="104" x2="268" y2="104" stroke="#a65b1a" stroke-width="0.9" opacity="0.45"/>',
        f'<line x1="202" y1="126" x2="278" y2="126" stroke="#a65b1a" stroke-width="0.9" opacity="0.45"/>',
        f'<line x1="190" y1="146" x2="288" y2="146" stroke="#a65b1a" stroke-width="0.9" opacity="0.45"/>',
    ])
    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}sky)"/>
    <circle cx="282" cy="112" r="56" fill="#fff0b8" opacity="0.28"/>
    <circle cx="282" cy="112" r="36" fill="#ffe89e" stroke="#f7b731" stroke-width="1.2"/>
    {sunburst_rays(282, 112, 38, 125, 16, "#ffe6a3", 0.14)}
    {starfield(20, 16, 360, 74, 22, rng, [CREAM, GOLD_LT], 0.6, 1.4)}
    <!-- Distant Pyramids of Giza with Stone Masonry Courses -->
    <polygon points="88,162 152,72 194,162" fill="url(#{p}pyr_l)" stroke="{INK}" stroke-width="1.2"/>
    <polygon points="152,72 194,162 218,162" fill="url(#{p}pyr_d)" stroke="{INK}" stroke-width="1.2"/>
    <polygon points="178,162 246,62 296,162" fill="url(#{p}pyr_l)" stroke="{INK}" stroke-width="1.4"/>
    <polygon points="246,62 296,162 328,162" fill="url(#{p}pyr_d)" stroke="{INK}" stroke-width="1.4"/>
    <polygon points="282,162 322,108 352,162" fill="url(#{p}pyr_l)" stroke="{INK}" stroke-width="1.1"/>
    <polygon points="322,108 352,162 372,162" fill="url(#{p}pyr_d)" stroke="{INK}" stroke-width="1.1"/>
    {courses}
    <!-- Desert Dunes & Nile Reflection -->
    <path d="M10,162 Q120,148 210,164 Q310,146 390,164 L390,230 L10,230 Z" fill="url(#{p}sand)"/>
    <path d="M10,178 C96,168 186,192 268,176 C318,166 360,176 390,170 L390,194 C310,204 218,196 10,198 Z" fill="#1e6f8c" opacity="0.90"/>
    <g stroke="#ffe596" stroke-width="1.8" fill="none" stroke-linecap="round" opacity="0.76">
      <line x1="226" y1="178" x2="304" y2="178"/>
      <line x1="242" y1="184" x2="292" y2="184"/>
      <line x1="256" y1="190" x2="280" y2="190"/>
    </g>
    <!-- Sculpted Great Sphinx Silhouette with Nemes Headdress & Extended Paws -->
    <g transform="translate(132,164)" fill="#3b170b" stroke="{INK}" stroke-width="1.1" stroke-linejoin="round">
      <path d="M-36,14 L34,14 L36,9 L18,7 L10,-4 L12,-14 C12,-21 4,-25 -4,-22 L-14,-18 L-16,-6 L-28,-2 L-36,8 Z"/>
      <path d="M-12,-18 C-4,-20 2,-18 4,-12 L2,-4 L-12,-4 Z" fill="#d98a36" opacity="0.46"/>
      <line x1="12" y1="11" x2="34" y2="11" stroke="#f0b458" stroke-width="1.2"/>
      <line x1="-10" y1="-12" x2="-4" y2="-12" stroke="#f0b458" stroke-width="0.9"/>
    </g>
    <!-- Nile Date Palm Tree (left foreground) -->
    <g transform="translate(46,188)">
      <path d="M0,18 Q-6,-22 6,-62" fill="none" stroke="#3d1e0d" stroke-width="7.5" stroke-linecap="round"/>
      <path d="M6,-62 Q-18,-74 -34,-54" fill="none" stroke="#1d4d2c" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M6,-62 Q-14,-90 -24,-80" fill="none" stroke="#2c6e3d" stroke-width="5" stroke-linecap="round"/>
      <path d="M6,-62 Q22,-84 38,-68" fill="none" stroke="#2c6e3d" stroke-width="5" stroke-linecap="round"/>
      <path d="M6,-62 Q30,-66 44,-46" fill="none" stroke="#1d4d2c" stroke-width="5.2" stroke-linecap="round"/>
      <path d="M6,-62 Q8,-44 26,-36" fill="none" stroke="#1d4d2c" stroke-width="4.2" stroke-linecap="round"/>
      <circle cx="3" cy="-58" r="3" fill="#b55d19"/><circle cx="9" cy="-57" r="2.8" fill="#b55d19"/>
    </g>
    <!-- Sandstone Hieroglyphic Band along bottom -->
    <rect x="10" y="200" width="380" height="30" fill="#2e140b" stroke="{GOLD}" stroke-width="1.4"/>
    {''.join(glyphs)}"""
    return build_topic_card(p, GOLD, defs, scene, 0.34)


def gen_art_modern_hist() -> str:
    p = "t02_"
    defs = "\n".join([
        lin_grad(f"{p}sky", 0, 0, 0.3, 1, [("0%", "#3b2316", None), ("42%", "#9e6232", None), ("78%", "#f2cc8f", None), ("100%", "#faf0d7", None)]),
        lin_grad(f"{p}sea", 0, 0, 0, 1, [("0%", "#28667d", None), ("100%", "#0d2838", None)]),
        lin_grad(f"{p}brass", 0, 0, 1, 1, [("0%", "#fff0ad", None), ("50%", "#d99220", None), ("100%", "#6e4306", None)]),
    ])
    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}sky)"/>
    <circle cx="200" cy="112" r="146" fill="none" stroke="#7a4c1e" stroke-width="0.9" stroke-dasharray="5 5" opacity="0.28"/>
    <circle cx="200" cy="112" r="110" fill="none" stroke="#fff3cf" stroke-width="0.8" opacity="0.32"/>
    <!-- Soft painterly clouds behind dome -->
    <path d="M56,96 Q78,76 106,86 Q128,74 152,92 Z" fill="#fff2d1" opacity="0.36"/>
    <path d="M254,84 Q282,66 312,78 Q336,68 358,86 Z" fill="#fff2d1" opacity="0.32"/>
    <!-- Renaissance Ribbed Dome & Lantern Tower (midground center) -->
    <g transform="translate(202,136)" filter="url(#{p}sh)">
      <rect x="-56" y="-8" width="112" height="36" fill="#d9a074" stroke="{INK}" stroke-width="1.2"/>
      <path d="M-40,-8 C-40,-44 -20,-62 0,-66 C20,-62 40,-44 40,-8 Z" fill="#c95b38" stroke="{INK}" stroke-width="1.5"/>
      <path d="M-20,-8 C-20,-42 -8,-58 0,-66" fill="none" stroke="{CREAM}" stroke-width="2.0"/>
      <path d="M20,-8 C20,-42 8,-58 0,-66" fill="none" stroke="{CREAM}" stroke-width="2.0"/>
      <line x1="0" y1="-8" x2="0" y2="-66" stroke="{CREAM}" stroke-width="2.0"/>
      <rect x="-8" y="-76" width="16" height="11" fill="{CREAM}" stroke="{INK}" stroke-width="1.1"/>
      <polygon points="-7,-76 0,-90 7,-76" fill="{GOLD}" stroke="{INK}" stroke-width="1.0"/>
      <rect x="-42" y="2" width="10" height="16" rx="5" fill="#4f2718"/>
      <rect x="-18" y="2" width="10" height="16" rx="5" fill="#4f2718"/>
      <rect x="8" y="2" width="10" height="16" rx="5" fill="#4f2718"/>
      <rect x="32" y="2" width="10" height="16" rx="5" fill="#4f2718"/>
    </g>
    <!-- Golden Shimmering Sea & Tall 3-Masted Caravel Sailing Ship -->
    <rect x="10" y="152" width="380" height="78" fill="url(#{p}sea)"/>
    <path d="M10,164 Q100,158 190,166 Q290,156 390,164" fill="none" stroke="#f7e3a8" stroke-width="1.8" opacity="0.52"/>
    <g transform="translate(262,146)" filter="url(#{p}sh)">
      <!-- Rigging stays -->
      <g stroke="#3b1d0d" stroke-width="0.8" opacity="0.65">
        <line x1="-18" y1="-28" x2="2" y2="-40"/><line x1="2" y1="-40" x2="22" y2="-22"/>
        <line x1="-38" y1="14" x2="-18" y2="-28"/><line x1="36" y1="14" x2="22" y2="-22"/>
      </g>
      <path d="M-38,14 L38,14 L26,28 L-28,28 Z" fill="#5e2e16" stroke="{INK}" stroke-width="1.4"/>
      <line x1="-18" y1="14" x2="-18" y2="-28" stroke="#3b1d0d" stroke-width="2.2"/>
      <line x1="2" y1="14" x2="2" y2="-42" stroke="#3b1d0d" stroke-width="2.6"/>
      <line x1="22" y1="14" x2="22" y2="-22" stroke="#3b1d0d" stroke-width="2.0"/>
      <path d="M-18,-24 Q-32,-8 -18,8 Z" fill="{CREAM}" stroke="{INK}" stroke-width="1.0"/>
      <path d="M2,-34 Q-16,-14 2,8 Z" fill="#fff7e3" stroke="{INK}" stroke-width="1.1"/>
      <path d="M22,-18 Q8,-4 22,10 Z" fill="{CREAM}" stroke="{INK}" stroke-width="1.0"/>
      <path d="M-4,-18 L8,-18" stroke="{CRIMSON}" stroke-width="3.0"/>
      <polygon points="2,-42 14,-39 2,-35" fill="{CRIMSON}"/>
    </g>
    <!-- Brass Refracting Telescope on Tripod (foreground left) -->
    <g transform="translate(86,162)" filter="url(#{p}sh)">
      <line x1="-22" y1="62" x2="-2" y2="8" stroke="#4f2d14" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="18" y1="62" x2="-2" y2="8" stroke="#4f2d14" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="-4" y1="62" x2="-2" y2="8" stroke="#7d4a22" stroke-width="3.5" stroke-linecap="round"/>
      <g transform="rotate(-32 -2 8)">
        <rect x="-38" y="-8" width="46" height="16" rx="2" fill="url(#{p}brass)" stroke="{INK}" stroke-width="1.6"/>
        <rect x="6" y="-10" width="38" height="20" rx="2" fill="url(#{p}brass)" stroke="{INK}" stroke-width="1.6"/>
        <ellipse cx="44" cy="0" rx="4" ry="10" fill="#a8e8ff" stroke="{INK}" stroke-width="1.2"/>
      </g>
    </g>
    <!-- Gleaming Gold Pocket Watch with Draped Chain (shifted cleanly inside frame) -->
    <path d="M326,144 Q358,150 374,178 Q386,202 360,214" fill="none" stroke="url(#{p}brass)" stroke-width="2.4" stroke-dasharray="4 3"/>
    <g transform="translate(324,178)" filter="url(#{p}sh)">
      <circle cx="0" cy="-32" r="6.2" fill="none" stroke="url(#{p}brass)" stroke-width="2.6"/>
      <rect x="-5" y="-28" width="10" height="7" rx="1.5" fill="url(#{p}brass)" stroke="{INK}" stroke-width="1"/>
      <circle cx="0" cy="0" r="25" fill="url(#{p}brass)" stroke="{INK}" stroke-width="1.8"/>
      <circle cx="0" cy="0" r="19.5" fill="{CREAM}" stroke="#8a5a12" stroke-width="1.2"/>
      <g stroke="{INK}" stroke-width="1.3">
        <line x1="0" y1="-17" x2="0" y2="-13"/><line x1="0" y1="13" x2="0" y2="17"/>
        <line x1="-17" y1="0" x2="-13" y2="0"/><line x1="13" y1="0" x2="17" y2="0"/>
      </g>
      <line x1="0" y1="0" x2="-7" y2="-10" stroke="{INK}" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="0" y1="0" x2="10" y2="-4" stroke="{CRIMSON}" stroke-width="1.6" stroke-linecap="round"/>
      <circle cx="0" cy="0" r="2.2" fill="{GOLD}"/>
    </g>
    {sparkle(136, 48, 6, GOLD_LT)}"""
    return build_topic_card(p, GOLD, defs, scene, 0.30)


def gen_art_war_peace() -> str:
    p = "t03_"
    defs = "\n".join([
        lin_grad(f"{p}sky", 0, 0, 0, 1, [("0%", "#0d3b4d", None), ("46%", "#2a9d8f", None), ("82%", "#f4a261", None), ("100%", "#ffe5ad", None)]),
        lin_grad(f"{p}marble", 0, 0, 1, 0, [("0%", "#cfc0aa", None), ("48%", "#fffaf0", None), ("100%", "#9e8d76", None)]),
        lin_grad(f"{p}scroll", 0, 0, 0, 1, [("0%", "#fff6df", None), ("100%", "#d9b982", None)]),
    ])
    def ionic_col(cx: float) -> str:
        return (
            f'<rect x="{f(cx-9)}" y="128" width="18" height="72" fill="url(#{p}marble)" stroke="{INK}" stroke-width="1.2"/>'
            f'<line x1="{f(cx-4)}" y1="130" x2="{f(cx-4)}" y2="198" stroke="#8a7a62" stroke-width="1.1"/>'
            f'<line x1="{f(cx)}" y1="130" x2="{f(cx)}" y2="198" stroke="#8a7a62" stroke-width="1.1"/>'
            f'<line x1="{f(cx+4)}" y1="130" x2="{f(cx+4)}" y2="198" stroke="#8a7a62" stroke-width="1.1"/>'
            f'<circle cx="{f(cx-9)}" cy="130" r="3.8" fill="{CREAM}" stroke="{INK}" stroke-width="1.0"/>'
            f'<circle cx="{f(cx+9)}" cy="130" r="3.8" fill="{CREAM}" stroke="{INK}" stroke-width="1.0"/>'
            f'<rect x="{f(cx-12)}" y="196" width="24" height="5" rx="1" fill="url(#{p}marble)" stroke="{INK}" stroke-width="1.1"/>'
        )
    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}sky)"/>
    <circle cx="200" cy="126" r="68" fill="#fff3c4" opacity="0.34"/>
    {sunburst_rays(200, 118, 20, 210, 18, "#fff4c9", 0.16, 0.08)}
    <!-- Fluted Classical Marble Colonnade with Ionic Capitals -->
    {ionic_col(44)}{ionic_col(84)}{ionic_col(316)}{ionic_col(356)}
    <rect x="24" y="118" width="80" height="10" rx="1" fill="url(#{p}marble)" stroke="{INK}" stroke-width="1.2"/>
    <rect x="296" y="118" width="80" height="10" rx="1" fill="url(#{p}marble)" stroke="{INK}" stroke-width="1.2"/>
    <rect x="10" y="200" width="380" height="30" fill="#2c3e3c"/>
    <line x1="10" y1="201" x2="390" y2="201" stroke="{GOLD_LT}" stroke-width="1.2" opacity="0.45"/>
    <!-- Soft drifting feathers -->
    <ellipse cx="118" cy="64" rx="7" ry="2.2" transform="rotate(-28 118 64)" fill="{CREAM}" opacity="0.72"/>
    <ellipse cx="294" cy="76" rx="6" ry="2" transform="rotate(24 294 76)" fill="{CREAM}" opacity="0.72"/>
    <!-- Soaring White Peace Dove Carrying Olive Branch -->
    <g transform="translate(200,86)" filter="url(#{p}sh)">
      <path d="M-8,-4 C-26,-36 -56,-48 -78,-40 C-60,-22 -44,-6 -24,6 Z" fill="#e6edf0" stroke="{INK}" stroke-width="1.5"/>
      <path d="M-24,8 L-56,28 L-48,14 L-60,12 L-28,0 Z" fill="{CREAM}" stroke="{INK}" stroke-width="1.4"/>
      <path d="M-28,6 C-12,-14 16,-16 32,-6 C42,-2 48,4 42,10 C32,18 6,22 -24,10 Z" fill="#ffffff" stroke="{INK}" stroke-width="1.7"/>
      <path d="M-2,-2 C4,-38 30,-56 54,-48 C44,-28 32,-12 16,6 Z" fill="#ffffff" stroke="{INK}" stroke-width="1.6"/>
      <path d="M12,-18 Q26,-34 40,-38" fill="none" stroke="#c8dce3" stroke-width="1.6"/>
      <circle cx="32" cy="-2" r="2.2" fill="{INK}"/>
      <polygon points="43,0 55,4 43,7" fill="{GOLD}" stroke="{INK}" stroke-width="1.0"/>
      <path d="M52,5 Q72,12 86,28" fill="none" stroke="#2d6a4f" stroke-width="2.2" stroke-linecap="round"/>
      <ellipse cx="64" cy="6" rx="7" ry="3.2" transform="rotate(-24 64 6)" fill="#52b788" stroke="#1b4332" stroke-width="0.9"/>
      <ellipse cx="74" cy="18" rx="7" ry="3.2" transform="rotate(34 74 18)" fill="#40916c" stroke="#1b4332" stroke-width="0.9"/>
      <ellipse cx="83" cy="24" rx="6" ry="2.8" transform="rotate(-12 83 24)" fill="#52b788" stroke="#1b4332" stroke-width="0.9"/>
      <ellipse cx="66" cy="18" rx="6" ry="2.8" transform="rotate(72 66 18)" fill="#40916c" stroke="#1b4332" stroke-width="0.9"/>
    </g>
    <!-- Foreground Rolled Parchment Scroll with Crimson Wax Seal -->
    <g transform="translate(200,186)" filter="url(#{p}sh)">
      <path d="M-76,-12 L76,-12 C84,-12 84,16 76,16 L-76,16 C-84,16 -84,-12 -76,-12 Z" fill="url(#{p}scroll)" stroke="{INK}" stroke-width="1.6"/>
      <ellipse cx="-76" cy="2" rx="7" ry="14" fill="#c9a165" stroke="{INK}" stroke-width="1.4"/>
      <ellipse cx="76" cy="2" rx="7" ry="14" fill="#c9a165" stroke="{INK}" stroke-width="1.4"/>
      <rect x="-8" y="-13" width="16" height="30" fill="#b5173e" stroke="{INK}" stroke-width="1.1"/>
      <path d="M-6,15 L-18,32 L-8,28 L-2,34 Z" fill="#9e1135"/>
      <path d="M6,15 L18,32 L8,28 L2,34 Z" fill="#9e1135"/>
      <circle cx="0" cy="2" r="11" fill="#d62828" stroke="#660708" stroke-width="1.4"/>
      <circle cx="0" cy="2" r="7.5" fill="none" stroke="{GOLD_LT}" stroke-width="1.1"/>
      {sparkle(0, 2, 4.2, GOLD_LT)}
    </g>
    {sparkle(138, 42, 6, GOLD_LT)}
    {sparkle(262, 44, 5.5, CREAM)}"""
    return build_topic_card(p, GOLD, defs, scene, 0.28)


# --- GEOGRAPHY (3) ---
def gen_art_maps_earth() -> str:
    p = "t04_"
    defs = "\n".join([
        lin_grad(f"{p}desk", 0, 0, 1, 1, [("0%", "#1b364a", None), ("100%", "#0a1624", None)]),
        lin_grad(f"{p}parch", 0, 0, 1, 0.6, [("0%", "#e3c58f", None), ("45%", "#faf0d7", None), ("100%", "#c9a063", None)]),
        lin_grad(f"{p}brass", 0, 0, 1, 1, [("0%", "#fff0ad", None), ("55%", "#d99220", None), ("100%", "#704204", None)]),
    ])
    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}desk)"/>
    <circle cx="200" cy="120" r="160" fill="#2a5a78" opacity="0.22"/>
    <!-- Unfurled Vintage Parchment World Map Scroll -->
    <g transform="translate(200,118) rotate(-4)" filter="url(#{p}sh)">
      <rect x="-152" y="-76" width="304" height="152" rx="6" fill="url(#{p}parch)" stroke="{INK}" stroke-width="2.0"/>
      <!-- Turned Wooden Scroll Ends + Brass Finials -->
      <rect x="-162" y="-82" width="16" height="164" rx="8" fill="#b58343" stroke="{INK}" stroke-width="1.6"/>
      <rect x="146" y="-82" width="16" height="164" rx="8" fill="#b58343" stroke="{INK}" stroke-width="1.6"/>
      <circle cx="-154" cy="-86" r="4.5" fill="{GOLD}" stroke="{INK}" stroke-width="1.0"/>
      <circle cx="154" cy="-86" r="4.5" fill="{GOLD}" stroke="{INK}" stroke-width="1.0"/>
      <!-- Subtle Latitude/Longitude & Rhumb Navigation Lines -->
      <g stroke="#7a5428" stroke-width="0.8" opacity="0.34" fill="none">
        <line x1="-142" y1="-38" x2="142" y2="-38"/><line x1="-142" y1="0" x2="142" y2="0"/><line x1="-142" y1="38" x2="142" y2="38"/>
        <path d="M-90,-74 Q-108,0 -90,74"/><path d="M-30,-74 Q-38,0 -30,74"/><path d="M30,-74 Q38,0 30,74"/><path d="M90,-74 Q108,0 90,74"/>
        <line x1="-120" y1="48" x2="132" y2="-56" stroke-dasharray="3 3"/>
        <line x1="-120" y1="48" x2="140" y2="20" stroke-dasharray="3 3"/>
      </g>
      <!-- Evocative World Continents: Americas, Europe/Africa/Asia, Oceania -->
      <path d="M-128,-46 C-102,-58 -68,-52 -60,-30 C-68,-12 -86,-10 -94,2 C-84,6 -72,0 -68,14 C-56,28 -68,54 -84,60 C-94,50 -98,28 -90,14 C-104,4 -116,-14 -128,-46 Z" fill="#7c9e64" stroke="#3f5430" stroke-width="1.2"/>
      <path d="M-24,-50 C14,-60 66,-50 112,-34 C122,-18 98,-2 82,-4 C70,6 54,2 44,10 C32,4 22,-4 10,-2 C20,8 22,26 10,48 C-4,52 -16,32 -14,12 C-24,4 -28,-10 -18,-20 C-26,-30 -32,-42 -24,-50 Z" fill="#94b072" stroke="#3f5430" stroke-width="1.2"/>
      <path d="M92,26 C108,20 124,28 122,42 C112,50 96,48 90,36 Z" fill="#7c9e64" stroke="#3f5430" stroke-width="1.2"/>
      <!-- Tiny coastal sea wave ripples -->
      <path d="M-54,-10 Q-44,-14 -34,-10 M52,32 Q62,28 72,32" fill="none" stroke="#4f7c8c" stroke-width="1.2" opacity="0.55"/>
      <!-- Dotted Explorer Voyage Path + Pushpins -->
      <path d="M-86,-4 C-46,-26 -14,2 20,-16 C48,-28 74,4 104,32" fill="none" stroke="#b5173e" stroke-width="2.0" stroke-dasharray="5 4"/>
      <circle cx="-86" cy="-4" r="4.2" fill="#d62828" stroke="{CREAM}" stroke-width="1.2"/>
      <circle cx="104" cy="32" r="4.2" fill="#d62828" stroke="{CREAM}" stroke-width="1.2"/>
    </g>
    <!-- Ornate Brass Compass Rose (bottom left) -->
    {compass_rose(76, 174, 34, GOLD, "#c1121f", CREAM, INK)}
    <!-- Brass Sextant (foreground right) -->
    <g transform="translate(318,162) rotate(12)" filter="url(#{p}sh)">
      <path d="M-38,10 A42,42 0 0,0 38,10 L0,-36 Z" fill="none" stroke="url(#{p}brass)" stroke-width="5.5" stroke-linejoin="round"/>
      <path d="M-38,10 A42,42 0 0,0 38,10" fill="none" stroke="{INK}" stroke-width="1.2"/>
      <line x1="0" y1="-36" x2="10" y2="28" stroke="url(#{p}brass)" stroke-width="4.2"/>
      <circle cx="0" cy="-36" r="5" fill="{GOLD_LT}" stroke="{INK}" stroke-width="1.2"/>
    </g>
    {sparkle(136, 36, 5.5, GOLD_LT)}"""
    return build_topic_card(p, "#2ec4b6", defs, scene, 0.30)


def gen_art_oceans_peaks() -> str:
    p = "t05_"
    defs = "\n".join([
        lin_grad(f"{p}sky", 0, 0, 0, 1, [("0%", "#1d2951", None), ("42%", "#8e3b46", None), ("76%", "#f4a261", None), ("100%", "#ffe5a3", None)]),
        lin_grad(f"{p}wave1", 0, 0, 0, 1, [("0%", "#2ec4b6", None), ("100%", "#0a4a5e", None)]),
        lin_grad(f"{p}wave2", 0, 0, 0, 1, [("0%", "#118ab2", None), ("100%", "#062338", None)]),
    ])
    # Pine tree ridge silhouettes
    pines = "".join(
        f'<polygon points="{px},{154 + (i % 2) * 4} {px + 7},{138 + (i % 3) * 3} {px + 14},{154 + (i % 2) * 4}" fill="#0f332e"/>'
        for i, px in enumerate(range(14, 378, 22))
    )
    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}sky)"/>
    <circle cx="318" cy="74" r="46" fill="#ffe5a3" opacity="0.22"/>
    <circle cx="318" cy="74" r="30" fill="#ffe8ab" opacity="0.92"/>
    <!-- Delicate translucent compass watermark & sunset cloud streaks -->
    <g opacity="0.22">{compass_rose(62, 54, 24, CREAM, GOLD_LT, CREAM, INK)}</g>
    <path d="M24,104 Q76,94 122,102" fill="none" stroke="#ffd6a5" stroke-width="4" stroke-linecap="round" opacity="0.32"/>
    <path d="M256,110 Q314,100 368,108" fill="none" stroke="#fff3c4" stroke-width="3.5" stroke-linecap="round" opacity="0.34"/>
    <!-- Jagged Snow-Capped Mountain Peaks -->
    <polygon points="10,164 82,78 136,164" fill="#2c4966" stroke="{INK}" stroke-width="1.2"/>
    <polygon points="82,78 136,164 168,164" fill="#182a40"/>
    <polygon points="82,78 66,99 78,94 86,102 96,98" fill="{CREAM}"/>
    <polygon points="118,166 208,42 290,166" fill="#3a607a" stroke="{INK}" stroke-width="1.5"/>
    <polygon points="208,42 290,166 332,166" fill="#1c3045"/>
    <polygon points="208,42 182,78 198,74 208,86 222,74 238,80" fill="#ffffff"/>
    <polygon points="248,166 322,94 390,166" fill="#29485e" stroke="{INK}" stroke-width="1.2"/>
    <polygon points="322,94 304,112 318,110 330,116 338,112" fill="{CREAM}"/>
    <!-- Pine Foothill Ridge -->
    {pines}
    <path d="M10,158 Q106,138 196,154 Q298,138 390,156 L390,178 L10,178 Z" fill="#133d37"/>
    <!-- Sweeping Stylized Turquoise Ocean Waves -->
    <path d="M10,166 C66,144 128,176 194,158 C264,138 326,172 390,152 L390,230 L10,230 Z" fill="url(#{p}wave1)"/>
    <path d="M10,166 C66,144 128,176 194,158 C264,138 326,172 390,152" fill="none" stroke="#e6fbff" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M10,192 C78,168 156,204 228,184 C298,164 342,196 390,180 L390,230 L10,230 Z" fill="url(#{p}wave2)"/>
    <path d="M24,188 C68,172 104,174 126,190 C106,184 94,192 102,200" fill="none" stroke="#ffffff" stroke-width="3.0" stroke-linecap="round"/>
    <path d="M236,182 C276,166 318,170 348,188 C326,180 314,188 320,198" fill="none" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M128,208 C162,196 196,200 220,214" fill="none" stroke="#9bf6ff" stroke-width="2.0" stroke-linecap="round" opacity="0.72"/>
    <!-- Sleek White Albatross Soaring Cleanly in Open Upper-Center-Left Sky -->
    <g transform="translate(136,52) rotate(-10)" fill="#ffffff" stroke="{INK}" stroke-width="1.2" stroke-linejoin="round">
      <path d="M0,2 C-16,-14 -32,-12 -46,-2 C-28,-2 -14,3 -2,5 Z"/>
      <path d="M0,2 C14,-15 32,-14 44,-4 C28,-3 14,3 2,5 Z"/>
      <ellipse cx="0" cy="3" rx="6" ry="2.2"/>
    </g>"""
    return build_topic_card(p, "#48cae4", defs, scene, 0.28)


def gen_art_capitals() -> str:
    p = "t06_"
    rng = random.Random(1306)
    defs = "\n".join([
        lin_grad(f"{p}sky", 0, 0, 0, 1, [("0%", "#121330", None), ("42%", "#4e2a5e", None), ("76%", "#e06d53", None), ("100%", "#ffd166", None)]),
        lin_grad(f"{p}water", 0, 0, 0, 1, [("0%", "#28284a", None), ("100%", "#0a0d1f", None)]),
    ])
    wins = []
    for bx, by, cols, rows in [(24, 152, 3, 4), (108, 134, 2, 5), (272, 138, 3, 4), (350, 148, 3, 4)]:
        for r in range(rows):
            for c in range(cols):
                if rng.random() > 0.28:
                    wins.append(f'<rect x="{bx + c*8}" y="{by + r*10}" width="4" height="5" fill="{GOLD_LT}" opacity="{rng.uniform(0.55,0.95):.2f}"/>')
    bridge_lights = "".join(
        f'<circle cx="{bx}" cy="{f(126 + 42 * (1 - ((bx - 293) / 38.0) ** 2))}" r="1.6" fill="{GOLD_LT}"/>'
        for bx in range(261, 326, 8)
    )
    lanterns = []
    for lx, ly, s in [(74, 52, 0.9), (156, 38, 0.72), (318, 46, 0.85), (344, 72, 0.65)]:
        lanterns.append(f'<g transform="translate({lx},{ly}) scale({s})"><circle cx="0" cy="0" r="14" fill="{GOLD}" opacity="0.24"/><rect x="-5" y="-6" width="10" height="12" rx="3" fill="#ffbe3b" stroke="#8a3808" stroke-width="0.9"/><rect x="-3" y="5" width="6" height="2" fill="#5e2404"/></g>')

    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}sky)"/>
    <circle cx="204" cy="118" r="44" fill="#ffe8a3" opacity="0.78"/>
    {starfield(18, 14, 364, 74, 24, rng, [CREAM, GOLD_LT], 0.6, 1.4)}
    {''.join(lanterns)}
    <path d="M10,162 L10,138 L38,138 L38,124 L62,124 L62,148 L96,148 L96,122 L126,122 L126,162 Z" fill="#2c2047"/>
    <path d="M250,162 L250,126 L284,126 L284,142 L316,142 L316,118 L342,118 L342,134 L390,134 L390,162 Z" fill="#2c2047"/>
    <g fill="#120f24">
      <rect x="18" y="144" width="34" height="44"/>
      <path d="M58,188 L58,154 L94,148 L94,188 Z"/>
      <polygon points="108,188 122,74 127,74 140,188 131,188 125,134 118,188"/>
      <line x1="114" y1="150" x2="135" y2="150" stroke="#120f24" stroke-width="4"/>
      <line x1="118" y1="122" x2="130" y2="122" stroke="#120f24" stroke-width="3"/>
      <line x1="116" y1="136" x2="133" y2="136" stroke="{GOLD_LT}" stroke-width="0.9" opacity="0.55"/>
      <rect x="148" y="114" width="18" height="74"/>
      <polygon points="146,114 157,84 168,114"/>
      <circle cx="157" cy="126" r="5" fill="{GOLD_LT}"/>
      <rect x="176" y="146" width="56" height="42"/>
      <path d="M180,146 C178,120 198,116 204,100 C210,116 230,120 228,146 Z" stroke="{GOLD_LT}" stroke-width="0.7" stroke-opacity="0.45"/>
      <line x1="204" y1="100" x2="204" y2="88" stroke="#120f24" stroke-width="2.5"/>
      <rect x="172" y="128" width="5" height="60"/><rect x="231" y="128" width="5" height="60"/>
      <path d="M242,172 L344,172 L344,188 L330,188 C330,164 256,164 256,188 L242,188 Z"/>
      <rect x="250" y="122" width="10" height="66"/><rect x="326" y="122" width="10" height="66"/>
      <path d="M255,126 Q293,168 331,126" fill="none" stroke="#120f24" stroke-width="2.6"/>
      <rect x="344" y="140" width="46" height="48"/>
    </g>
    {bridge_lights}
    {''.join(wins)}
    <rect x="10" y="188" width="380" height="42" fill="url(#{p}water)"/>
    <g stroke="{GOLD_LT}" stroke-width="1.8" opacity="0.52" stroke-linecap="round">
      <line x1="154" y1="196" x2="246" y2="196"/>
      <line x1="176" y1="206" x2="228" y2="206"/>
      <line x1="118" y1="200" x2="136" y2="200"/>
      <line x1="274" y1="202" x2="314" y2="202"/>
      <line x1="184" y1="216" x2="218" y2="216"/>
    </g>"""
    return build_topic_card(p, GOLD, defs, scene, 0.28)


# --- SCIENCE (3) ---
def gen_art_space() -> str:
    p = "t07_"
    rng = random.Random(1307)
    defs = "\n".join([
        lin_grad(f"{p}sky", 0, 0, 1, 1, [("0%", "#070720", None), ("52%", "#16103b", None), ("100%", "#2a1242", None)]),
        lin_grad(f"{p}planet", 0, 0, 0, 1, [("0%", "#ffe5ad", None), ("32%", "#e79852", None), ("62%", "#b5523b", None), ("100%", "#6e385c", None)]),
        rad_grad(f"{p}neb", 0.35, 0.45, 0.55, [("0%", "#e0218a", 0.34), ("50%", "#3a86ff", 0.16), ("100%", "#070720", 0.0)]),
    ])
    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}sky)"/>
    <ellipse cx="140" cy="110" rx="170" ry="96" fill="url(#{p}neb)"/>
    <ellipse cx="290" cy="150" rx="110" ry="70" fill="#06d6a0" opacity="0.16"/>
    {starfield(16, 16, 368, 208, 56, rng, [CREAM, "#c7e9ff", GOLD_LT, "#ffcbf2"], 0.6, 1.9)}
    <!-- Tiny orbiting moonlet -->
    <circle cx="332" cy="166" r="7" fill="#c2d6e0" stroke="{INK}" stroke-width="1.0"/>
    <!-- Cratered Crescent Moon (upper left) -->
    <g transform="translate(74,64)">
      <circle cx="0" cy="0" r="24" fill="#d9e2ec" stroke="{INK}" stroke-width="1.4"/>
      <path d="M-4,-24 A24,24 0 1,1 -4,24 A18,22 0 1,0 -4,-24 Z" fill="#1e2445" opacity="0.55"/>
      <circle cx="-8" cy="-6" r="4.5" fill="#9aa8bd"/><circle cx="-12" cy="8" r="3" fill="#9aa8bd"/>
      <circle cx="-2" cy="11" r="2.2" fill="#9aa8bd"/>
    </g>
    <!-- Grand Tilted Ringed Gas Giant with Cassini Gap -->
    <g transform="translate(242,118) rotate(-18)" filter="url(#{p}sh)">
      <path d="M-108,0 A108,26 0 0,1 108,0" fill="none" stroke="#ffd166" stroke-width="9" opacity="0.70"/>
      <path d="M-86,0 A86,20 0 0,1 86,0" fill="none" stroke="#f4a261" stroke-width="5.5" opacity="0.78"/>
      <circle cx="0" cy="0" r="52" fill="url(#{p}planet)" stroke="{INK}" stroke-width="1.8"/>
      <path d="M-50,-12 Q0,-4 50,-12" fill="none" stroke="#fff0c4" stroke-width="4" opacity="0.45"/>
      <path d="M-51,10 Q0,18 51,10" fill="none" stroke="#782d3e" stroke-width="5" opacity="0.4"/>
      <path d="M-42,-28 Q0,-22 42,-28" fill="none" stroke="#fff8e1" stroke-width="2.6" opacity="0.35"/>
      <path d="M-108,0 A108,26 0 0,0 108,0" fill="none" stroke="#ffd166" stroke-width="9" opacity="0.88"/>
      <path d="M-86,0 A86,20 0 0,0 86,0" fill="none" stroke="#faedcd" stroke-width="5" opacity="0.82"/>
    </g>
    <!-- Retro Rocket Aligned Exactly to Trajectory Tangent -->
    <path d="M22,216 Q72,184 114,142" fill="none" stroke="#ffbe0b" stroke-width="9" stroke-linecap="round" opacity="0.64" filter="url(#{p}glow)"/>
    <path d="M22,216 Q72,184 114,142" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" opacity="0.90"/>
    <g transform="translate(124,132) rotate(45)" filter="url(#{p}sh)">
      <path d="M-10,16 L-18,28 L-6,22 Z" fill="{TERRACOTTA}" stroke="{INK}" stroke-width="1.1"/>
      <path d="M10,16 L18,28 L6,22 Z" fill="{TERRACOTTA}" stroke="{INK}" stroke-width="1.1"/>
      <path d="M0,-28 C12,-14 14,8 10,20 L-10,20 C-14,8 -12,-14 0,-28 Z" fill="{CREAM}" stroke="{INK}" stroke-width="1.5"/>
      <path d="M0,-28 C6,-20 9,-12 10,-6 L-10,-6 C-9,-12 -6,-20 0,-28 Z" fill="{TERRACOTTA}"/>
      <circle cx="0" cy="4" r="5" fill="#48cae4" stroke="{INK}" stroke-width="1.3"/>
      <polygon points="-6,20 0,34 6,20" fill="#ffb703"/>
    </g>
    {sparkle(338, 48, 7, GOLD_LT)}
    {sparkle(164, 46, 5.5, "#9bf6ff")}"""
    return build_topic_card(p, "#48cae4", defs, scene, 0.32)


def gen_art_lab_bio() -> str:
    p = "t08_"
    defs = "\n".join([
        lin_grad(f"{p}bg", 0, 0, 1, 1, [("0%", "#032126", None), ("55%", "#074042", None), ("100%", "#0e2936", None)]),
        lin_grad(f"{p}liq", 0, 0, 0, 1, [("0%", "#72ffda", None), ("100%", "#058c6c", None)]),
    ])
    hexes = []
    for row in range(3):
        for col in range(5):
            hx = 48 + col * 72 + (36 if row % 2 else 0)
            hy = 44 + row * 68
            pts = [(hx + math.cos(math.radians(60 * k + 30)) * 22, hy + math.sin(math.radians(60 * k + 30)) * 22) for k in range(6)]
            hexes.append('<polygon points="' + " ".join(f"{f(x)},{f(y)}" for x, y in pts) + '" fill="none" stroke="#48cae4" stroke-width="0.9" opacity="0.16"/>')
    dna_pts1, dna_pts2, rungs = [], [], []
    for i in range(13):
        t = i / 12.0
        y = 26 + t * 172
        x_mid = 108 + math.sin(t * 2.1 * math.pi) * 2
        amp = math.sin(t * 2.6 * math.pi) * 30
        x1, x2 = x_mid + amp, x_mid - amp
        dna_pts1.append((x1, y))
        dna_pts2.append((x2, y))
        col = GOLD_LT if i % 2 == 0 else "#72ffda"
        rungs.append(f'<line x1="{f(x1)}" y1="{f(y)}" x2="{f(x2)}" y2="{f(y)}" stroke="{col}" stroke-width="2.6" opacity="0.82"/>')
        rungs.append(f'<circle cx="{f(x1)}" cy="{f(y)}" r="3.4" fill="{GOLD}" stroke="{INK}" stroke-width="0.8"/>')
        rungs.append(f'<circle cx="{f(x2)}" cy="{f(y)}" r="3.4" fill="#06d6a0" stroke="{INK}" stroke-width="0.8"/>')
    s1 = "M" + " L".join(f"{f(x)},{f(y)}" for x, y in dna_pts1)
    s2 = "M" + " L".join(f"{f(x)},{f(y)}" for x, y in dna_pts2)

    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}bg)"/>
    {''.join(hexes)}
    <ellipse cx="108" cy="116" rx="80" ry="90" fill="#06d6a0" opacity="0.14"/>
    <!-- Grounded Laboratory Bench Surface -->
    <rect x="10" y="196" width="380" height="34" fill="#071a20"/>
    <line x1="10" y1="196" x2="390" y2="196" stroke="#48cae4" stroke-width="1.6" opacity="0.45"/>
    <ellipse cx="212" cy="200" rx="34" ry="5" fill="#020b0d" opacity="0.65"/>
    <ellipse cx="300" cy="200" rx="38" ry="5" fill="#020b0d" opacity="0.65"/>
    <!-- Glowing DNA Double Helix (left center) -->
    <g filter="url(#{p}glow)">
      {''.join(rungs)}
      <path d="{s1}" fill="none" stroke="#9bf6ff" stroke-width="3.6" stroke-linecap="round"/>
      <path d="{s2}" fill="none" stroke="{GOLD_LT}" stroke-width="3.6" stroke-linecap="round"/>
    </g>
    <!-- Sleek Vintage Brass & Slate Microscope Grounded on Bench -->
    <g transform="translate(298,136)" filter="url(#{p}sh)">
      <path d="M-28,62 L32,62 C32,52 14,48 4,48 C-10,48 -28,52 -28,62 Z" fill="#18242e" stroke="{CREAM}" stroke-width="1.2"/>
      <path d="M16,50 C38,22 38,-14 14,-34" fill="none" stroke="{GOLD}" stroke-width="7.5" stroke-linecap="round"/>
      <rect x="-24" y="18" width="46" height="6" rx="2" fill="#2c3f4d" stroke="{CREAM}" stroke-width="1.0"/>
      <g transform="rotate(26 -4 -22)">
        <rect x="-9" y="-42" width="18" height="62" rx="3" fill="#2c3f4d" stroke="{GOLD}" stroke-width="1.6"/>
        <rect x="-6" y="-56" width="12" height="15" rx="2" fill="{GOLD}" stroke="{INK}" stroke-width="1.2"/>
        <rect x="-7" y="18" width="14" height="10" rx="2" fill="{GOLD}" stroke="{INK}" stroke-width="1.2"/>
      </g>
    </g>
    <!-- Bubbling Emerald Erlenmeyer Flask Grounded with Graduation Marks -->
    <g transform="translate(212,157)" filter="url(#{p}sh)">
      <path d="M-8,-40 L8,-40 L8,-14 L32,32 C34,38 30,42 24,42 L-24,42 C-30,42 -34,38 -32,32 L-8,-14 Z"
            fill="#d9fbff" fill-opacity="0.34" stroke="{CREAM}" stroke-width="1.8"/>
      <path d="M-19,10 Q0,16 19,10 L29,32 C31,36 28,39 23,39 L-23,39 C-28,39 -31,36 -29,32 Z" fill="url(#{p}liq)"/>
      <g stroke="#e6fff7" stroke-width="1.1" opacity="0.68">
        <line x1="-14" y1="22" x2="-8" y2="22"/><line x1="-18" y1="30" x2="-10" y2="30"/>
      </g>
      <circle cx="-6" cy="28" r="4" fill="#d9fff4" opacity="0.82"/>
      <circle cx="9" cy="22" r="3" fill="#d9fff4" opacity="0.82"/>
      <circle cx="0" cy="-2" r="4.5" fill="#9effe2" opacity="0.88"/>
      <circle cx="-5" cy="-26" r="3.4" fill="#c7fff0" opacity="0.82"/>
      <circle cx="4" cy="-54" r="3.8" fill="#72ffda" opacity="0.72"/>
      <rect x="-11" y="-44" width="22" height="5" rx="2" fill="{CREAM}" stroke="{INK}" stroke-width="1.2"/>
    </g>
    {sparkle(206, 54, 6, GOLD_LT)}"""
    return build_topic_card(p, TURQUOISE, defs, scene, 0.30)


def gen_art_tech() -> str:
    p = "t09_"
    rng = random.Random(1309)
    defs = "\n".join([
        lin_grad(f"{p}bg", 0, 0, 1, 1, [("0%", "#060e26", None), ("58%", "#0c234a", None), ("100%", "#08142e", None)]),
        lin_grad(f"{p}die", 0, 0, 1, 1, [("0%", "#00f5d4", None), ("50%", "#00bbf9", None), ("100%", "#3a0ca3", None)]),
        lin_grad(f"{p}gold", 0, 0, 1, 1, [("0%", "#fff0ad", None), ("100%", "#f59e0b", None)]),
    ])
    dots = []
    for r in range(8):
        for c in range(14):
            if rng.random() > 0.45:
                dx = 26 + c * 26
                dy = 24 + r * 26
                if rng.random() > 0.4:
                    dots.append(f'<circle cx="{dx}" cy="{dy}" r="2.2" fill="#48cae4" opacity="{rng.uniform(0.10,0.34):.2f}"/>')
                else:
                    dots.append(f'<rect x="{dx-4}" y="{dy-1.2}" width="8" height="2.4" rx="1.2" fill="{GOLD}" opacity="{rng.uniform(0.10,0.28):.2f}"/>')
    # Faint isometric diamond grid floor under chip
    iso_lines = "".join(
        f'<line x1="{x}" y1="220" x2="{x + 180}" y2="116" stroke="#00bbf9" stroke-width="0.6" opacity="0.14"/>'
        f'<line x1="{x}" y1="116" x2="{x + 180}" y2="220" stroke="#00bbf9" stroke-width="0.6" opacity="0.14"/>'
        for x in (-30, 50, 130, 210)
    )
    traces = [
        "M148,118 L86,118 L66,98 L34,98",
        "M148,136 L102,136 L78,160 L38,160",
        "M164,158 L164,192 L120,214",
        "M236,118 L294,118 L314,96 L362,96",
        "M236,136 L288,136 L318,168 L368,168",
        "M218,158 L218,194 L268,214",
        "M192,86 L192,52 L144,32",
        "M216,86 L216,58 L248,38",
    ]
    trace_svg = "\n".join(
        f'<path d="{d}" fill="none" stroke="url(#{p}gold)" stroke-width="2.2" stroke-linejoin="round" opacity="0.88"/>'
        for d in traces
    )
    pads = [(34, 98), (38, 160), (120, 214), (362, 96), (368, 168), (268, 214), (144, 32), (248, 38), (86, 118), (294, 118)]
    pad_svg = "\n".join(f'<circle cx="{x}" cy="{y}" r="4.0" fill="#060e26" stroke="{GOLD_LT}" stroke-width="1.8"/>' for x, y in pads)

    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}bg)"/>
    {iso_lines}
    {''.join(dots)}
    {trace_svg}
    {pad_svg}
    <!-- Isometric Glowing Microchip Die -->
    <g transform="translate(192,132)" filter="url(#{p}sh)">
      <g stroke="{GOLD}" stroke-width="3.2" stroke-linecap="round">
        <line x1="-50" y1="-22" x2="-30" y2="-10"/><line x1="-50" y1="-4" x2="-30" y2="8"/>
        <line x1="50" y1="-22" x2="30" y2="-10"/><line x1="50" y1="-4" x2="30" y2="8"/>
        <line x1="-22" y1="36" x2="-10" y2="22"/><line x1="0" y1="42" x2="8" y2="26"/><line x1="24" y1="34" x2="14" y2="20"/>
      </g>
      <polygon points="0,-46 58,-14 0,20 -58,-14" fill="#1e2d4d" stroke="{CREAM}" stroke-width="1.6"/>
      <polygon points="-58,-14 0,20 0,34 -58,0" fill="#10182b" stroke="{CREAM}" stroke-width="1.2"/>
      <polygon points="58,-14 0,20 0,34 58,0" fill="#090e1a" stroke="{CREAM}" stroke-width="1.2"/>
      <polygon points="0,-32 34,-14 0,6 -34,-14" fill="url(#{p}die)" stroke="{GOLD_LT}" stroke-width="1.6" filter="url(#{p}glow)"/>
      <polygon points="0,-22 18,-14 0,-4 -18,-14" fill="#ffffff" opacity="0.45"/>
      <line x1="-20" y1="-14" x2="20" y2="-14" stroke="#ffffff" stroke-width="0.9" opacity="0.55"/>
    </g>
    <!-- Grounded Satellite Dish Tower Upper Right with Signal Waves -->
    <g transform="translate(322,68)">
      <path d="M-8,28 L0,0 L8,28 Z" fill="#1f3a5c" stroke="{CREAM}" stroke-width="1.0"/>
      <g transform="rotate(-24)">
        <path d="M-22,0 C-18,-22 18,-22 22,0 Z" fill="#dceef2" stroke="{INK}" stroke-width="1.4"/>
        <line x1="0" y1="-16" x2="0" y2="-28" stroke="{GOLD}" stroke-width="2.2"/>
        <circle cx="0" cy="-29" r="3" fill="#00f5d4"/>
        <path d="M-12,-34 Q0,-44 12,-34" fill="none" stroke="#00f5d4" stroke-width="1.6" opacity="0.82"/>
        <path d="M-20,-42 Q0,-56 20,-42" fill="none" stroke="#00f5d4" stroke-width="1.3" opacity="0.55"/>
      </g>
    </g>
    {sparkle(74, 52, 6, "#00f5d4")}"""
    return build_topic_card(p, "#00f5d4", defs, scene, 0.28)


# --- ARTS & SPORTS (3) ---
def gen_art_cinema_music() -> str:
    p = "t10_"
    rng = random.Random(1310)
    defs = "\n".join([
        lin_grad(f"{p}bg", 0, 0, 0, 1, [("0%", "#1a0a1f", None), ("58%", "#4d1236", None), ("100%", "#240717", None)]),
        lin_grad(f"{p}beam", 0, 0, 1, 1, [("0%", "#fff0ad", 0.56), ("65%", "#ffbe0b", 0.14), ("100%", "#ffbe0b", 0.0)]),
        lin_grad(f"{p}wood", 0, 0, 1, 1, [("0%", "#e09142", None), ("55%", "#a85224", None), ("100%", "#5c260c", None)]),
    ])
    strip_holes = []
    for i in range(10):
        t = (i + 0.5) / 10.0
        hx = 20 + t * 360
        hy = 198 + math.sin(t * 2.0 * math.pi) * 6
        strip_holes.append(f'<rect x="{f(hx - 5)}" y="{f(hy)}" width="10" height="6" rx="1.2" fill="#1a0a1f" opacity="0.86"/>')
        strip_holes.append(f'<rect x="{f(hx - 5)}" y="{f(hy + 17)}" width="10" height="6" rx="1.2" fill="#1a0a1f" opacity="0.86"/>')
    motes = starfield(70, 26, 210, 150, 18, rng, [GOLD_LT, CREAM], 0.7, 1.8, 0.25, 0.72)
    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}bg)"/>
    <polygon points="34,14 96,14 342,230 144,230" fill="url(#{p}beam)"/>
    {motes}
    <!-- Film Strip Sweeping Along Bottom with Symmetric Sprockets -->
    <path d="M10,196 Q110,180 200,198 Q290,216 390,196 L390,230 L10,230 Z" fill="#120816" stroke="{GOLD}" stroke-width="1.3"/>
    {''.join(strip_holes)}
    <!-- Vintage Film Reel (left) -->
    <g transform="translate(106,104)" filter="url(#{p}sh)">
      <circle cx="0" cy="0" r="46" fill="#3b3d47" stroke="{INK}" stroke-width="2.0"/>
      <circle cx="0" cy="0" r="39" fill="none" stroke="{GOLD_LT}" stroke-width="1.4"/>
      <circle cx="0" cy="-22" r="10.5" fill="#1a0a1f"/><circle cx="21" cy="-7" r="10.5" fill="#1a0a1f"/>
      <circle cx="13" cy="18" r="10.5" fill="#1a0a1f"/><circle cx="-13" cy="18" r="10.5" fill="#1a0a1f"/>
      <circle cx="-21" cy="-7" r="10.5" fill="#1a0a1f"/>
      <circle cx="0" cy="0" r="7.5" fill="{GOLD}" stroke="{INK}" stroke-width="1.2"/>
    </g>
    <!-- Striped Clapboard (bottom center-left) -->
    <g transform="translate(182,158) rotate(-8)" filter="url(#{p}sh)">
      <rect x="-42" y="-12" width="84" height="50" rx="3" fill="#17171c" stroke="{CREAM}" stroke-width="1.4"/>
      <g transform="rotate(-14 -42 -12)">
        <rect x="-42" y="-26" width="84" height="14" rx="2" fill="{CREAM}" stroke="{INK}" stroke-width="1.3"/>
        <polygon points="-32,-26 -20,-26 -28,-12 -40,-12" fill="{INK}"/>
        <polygon points="-8,-26 4,-26 -4,-12 -16,-12" fill="{INK}"/>
        <polygon points="16,-26 28,-26 20,-12 8,-12" fill="{INK}"/>
      </g>
      <line x1="-30" y1="6" x2="30" y2="6" stroke="{CREAM}" stroke-width="1.4" opacity="0.65"/>
      <line x1="-30" y1="18" x2="18" y2="18" stroke="{CREAM}" stroke-width="1.4" opacity="0.45"/>
    </g>
    <!-- Sound-wave shimmer rings -->
    <g fill="none" stroke="{GOLD_LT}" stroke-width="1.1" opacity="0.28">
      <circle cx="292" cy="124" r="56"/><circle cx="292" cy="124" r="72" stroke-dasharray="6 6"/>
    </g>
    <!-- Acoustic Guitar with Tuning Pegs & Strings (right) -->
    <g transform="translate(292,126) rotate(22)" filter="url(#{p}sh)">
      <rect x="-6" y="-82" width="12" height="56" rx="2" fill="#3b1d0d" stroke="{INK}" stroke-width="1.2"/>
      <rect x="-10" y="-98" width="20" height="18" rx="2" fill="#2e1508" stroke="{INK}" stroke-width="1.2"/>
      <circle cx="-12" cy="-93" r="1.8" fill="{GOLD}"/><circle cx="-12" cy="-86" r="1.8" fill="{GOLD}"/>
      <circle cx="12" cy="-93" r="1.8" fill="{GOLD}"/><circle cx="12" cy="-86" r="1.8" fill="{GOLD}"/>
      <path d="M0,-32 C22,-32 28,-14 18,0 C34,12 36,48 0,52 C-36,48 -34,12 -18,0 C-28,-14 -22,-32 0,-32 Z"
            fill="url(#{p}wood)" stroke="{INK}" stroke-width="1.8"/>
      <circle cx="0" cy="-2" r="11" fill="#1d0d05" stroke="{GOLD_LT}" stroke-width="1.8"/>
      <rect x="-12" y="22" width="24" height="6" rx="1" fill="#2e1508"/>
      <line x1="-3" y1="-82" x2="-3" y2="24" stroke="{CREAM}" stroke-width="0.7" opacity="0.78"/>
      <line x1="0" y1="-82" x2="0" y2="24" stroke="{CREAM}" stroke-width="0.7" opacity="0.78"/>
      <line x1="3" y1="-82" x2="3" y2="24" stroke="{CREAM}" stroke-width="0.7" opacity="0.78"/>
    </g>
    <g fill="{GOLD_LT}" stroke="{INK}" stroke-width="0.9">
      <circle cx="212" cy="74" r="6"/><line x1="217" y1="74" x2="217" y2="42" stroke="{GOLD_LT}" stroke-width="3.2"/>
      <circle cx="236" cy="68" r="6"/><line x1="241" y1="68" x2="241" y2="36" stroke="{GOLD_LT}" stroke-width="3.2"/>
      <polygon points="216,42 243,34 243,43 216,51"/>
      <circle cx="176" cy="92" r="5"/><line x1="180" y1="92" x2="180" y2="66" stroke="{CREAM}" stroke-width="2.6"/>
      <path d="M180,66 Q192,70 190,82" fill="none" stroke="{CREAM}" stroke-width="2.6"/>
    </g>
    {sparkle(342, 48, 6.5, GOLD_LT)}"""
    return build_topic_card(p, "#ff5ca8", defs, scene, 0.30)


def gen_art_sports() -> str:
    p = "t11_"
    defs = "\n".join([
        lin_grad(f"{p}sky", 0, 0, 0, 1, [("0%", "#071f24", None), ("58%", "#124d43", None), ("100%", "#23361d", None)]),
        lin_grad(f"{p}track", 0, 0, 1, 0, [("0%", "#8a2914", None), ("50%", "#d64527", None), ("100%", "#9e3018", None)]),
        lin_grad(f"{p}gold", 0, 0, 1, 1, [("0%", "#fff3bf", None), ("45%", "#ffb703", None), ("100%", "#9e5c06", None)]),
    ])
    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}sky)"/>
    <ellipse cx="200" cy="110" rx="150" ry="78" fill="{GOLD}" opacity="0.22"/>
    {sunburst_rays(200, 114, 18, 195, 16, GOLD_LT, 0.14)}
    <path d="M10,162 Q200,118 390,162 L390,230 L10,230 Z" fill="url(#{p}track)"/>
    <path d="M10,174 Q200,132 390,174" fill="none" stroke="{CREAM}" stroke-width="2.2"/>
    <path d="M10,192 Q200,152 390,192" fill="none" stroke="{CREAM}" stroke-width="2.0" opacity="0.86"/>
    <path d="M10,210 Q200,174 390,210" fill="none" stroke="{GOLD_LT}" stroke-width="2.0" stroke-dasharray="10 7"/>
    <!-- Contact Shadows -->
    <ellipse cx="200" cy="158" rx="34" ry="7" fill="#3a1006" opacity="0.52"/>
    <ellipse cx="314" cy="186" rx="24" ry="5.5" fill="#3a1006" opacity="0.52"/>
    {laurel_branch(200, 112, 66, 134, 224, 7, GOLD)}
    {laurel_branch(200, 112, 66, 46, -44, 7, GOLD)}
    <!-- Fluted Olympic-Style Torch with Sparks -->
    <g transform="translate(86,128)" filter="url(#{p}sh)">
      <path d="M0,-64 C-18,-36 -18,-18 -6,-10 C-10,-24 0,-36 4,-24 C10,-32 14,-20 8,-8 C22,-18 16,-42 0,-64 Z" fill="#ff5400" filter="url(#{p}glow)"/>
      <path d="M0,-44 C-9,-28 -7,-16 0,-12 C7,-16 9,-28 0,-44 Z" fill="#ffe66d"/>
      <polygon points="-16,-10 16,-10 8,8 -8,8" fill="url(#{p}gold)" stroke="{INK}" stroke-width="1.3"/>
      <polygon points="-7,8 7,8 4.5,52 -4.5,52" fill="url(#{p}gold)" stroke="{INK}" stroke-width="1.3"/>
      <line x1="0" y1="10" x2="0" y2="50" stroke="#fff3c4" stroke-width="1.0" opacity="0.65"/>
      <circle cx="-12" cy="-58" r="2.0" fill="#ffe66d"/><circle cx="10" cy="-68" r="1.8" fill="#ffb703"/>
    </g>
    <g filter="url(#{p}sh)">
      {trophy_svg(200, 108, 1.24, f"{p}gold", INK)}
    </g>
    <!-- Authentic Paneled Soccer Ball -->
    <g transform="translate(314,158)" filter="url(#{p}sh)">
      <circle cx="0" cy="0" r="28" fill="{CREAM}" stroke="{INK}" stroke-width="1.8"/>
      <polygon points="0,-10 9.5,-3 6,8 -6,8 -9.5,-3" fill="{INK}"/>
      <polygon points="-5,-26 5,-26 0,-19" fill="{INK}"/>
      <polygon points="22,-13 26,-4 19,-7" fill="{INK}"/>
      <polygon points="-22,-13 -26,-4 -19,-7" fill="{INK}"/>
      <polygon points="15,23 23,16 14,16" fill="{INK}"/>
      <polygon points="-15,23 -23,16 -14,16" fill="{INK}"/>
      <g stroke="{INK}" stroke-width="1.4">
        <line x1="0" y1="-10" x2="0" y2="-19"/><line x1="9.5" y1="-3" x2="19" y2="-7"/>
        <line x1="-9.5" y1="-3" x2="-19" y2="-7"/><line x1="6" y1="8" x2="14" y2="16"/>
        <line x1="-6" y1="8" x2="-14" y2="16"/>
      </g>
      <circle cx="-8" cy="-12" r="6" fill="#ffffff" opacity="0.34"/>
    </g>
    {sparkle(146, 52, 6, GOLD_LT)}
    {sparkle(256, 48, 7, CREAM)}"""
    return build_topic_card(p, GOLD, defs, scene, 0.28)


def gen_art_painting_lit() -> str:
    p = "t12_"
    defs = "\n".join([
        lin_grad(f"{p}bg", 0, 0, 1, 1, [("0%", "#2c1a2e", None), ("54%", "#5c2e3e", None), ("100%", "#24141d", None)]),
        lin_grad(f"{p}canvas", 0, 0, 0, 1, [("0%", "#1e4e79", None), ("48%", "#e06d53", None), ("100%", "#ffd166", None)]),
        lin_grad(f"{p}wood", 0, 0, 1, 1, [("0%", "#d9a268", None), ("100%", "#7a491e", None)]),
        lin_grad(f"{p}desk", 0, 0, 0, 1, [("0%", "#593022", None), ("100%", "#2e1710", None)]),
    ])
    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}bg)"/>
    <circle cx="136" cy="96" r="108" fill="#ffd166" opacity="0.20"/>
    <!-- Grounded Wooden Atelier Tabletop -->
    <rect x="10" y="172" width="380" height="58" fill="url(#{p}desk)"/>
    <line x1="10" y1="172" x2="390" y2="172" stroke="#d9a268" stroke-width="1.4" opacity="0.45"/>
    <!-- Wooden A-Frame Easel & Dreamy Sunset Canvas (left) -->
    <g transform="translate(124,116)" filter="url(#{p}sh)">
      <line x1="-42" y1="98" x2="-16" y2="-82" stroke="#6b3d17" stroke-width="6.5" stroke-linecap="round"/>
      <line x1="42" y1="98" x2="16" y2="-82" stroke="#6b3d17" stroke-width="6.5" stroke-linecap="round"/>
      <rect x="-56" y="-66" width="112" height="86" rx="3" fill="{CREAM}" stroke="{INK}" stroke-width="1.8"/>
      <rect x="-48" y="-58" width="96" height="70" fill="url(#{p}canvas)"/>
      <circle cx="18" cy="-32" r="12" fill="#fff4c4"/>
      <path d="M-48,-8 Q-12,-30 16,-6 Q32,-20 48,-8 L48,12 L-48,12 Z" fill="#23485c"/>
      <path d="M-48,2 Q-8,-8 48,4" fill="none" stroke="#ffd166" stroke-width="2.0" opacity="0.7"/>
      <rect x="-62" y="20" width="124" height="8" rx="2" fill="url(#{p}wood)" stroke="{INK}" stroke-width="1.3"/>
    </g>
    <!-- Curved Wooden Paint Palette with Crossed Brushes -->
    <g transform="translate(262,84) rotate(10)" filter="url(#{p}sh)">
      <line x1="-20" y1="36" x2="48" y2="-38" stroke="#8a4f21" stroke-width="4.2" stroke-linecap="round"/>
      <polygon points="48,-38 56,-46 54,-34" fill="#06d6a0" stroke="{INK}" stroke-width="0.9"/>
      <path d="M-44,-14 C-40,-42 26,-46 46,-18 C58,2 38,34 6,34 C-14,34 -12,14 -28,12 C-42,10 -46,2 -44,-14 Z"
            fill="#d9a268" stroke="{INK}" stroke-width="1.8"/>
      <circle cx="24" cy="14" r="7" fill="#4f2735" stroke="{INK}" stroke-width="1.2"/>
      <ellipse cx="-24" cy="-14" rx="8" ry="6" fill="#d62828"/>
      <ellipse cx="-4" cy="-22" rx="8" ry="6" fill="#ffb703"/>
      <ellipse cx="18" cy="-20" rx="8" ry="6" fill="#118ab2"/>
      <ellipse cx="32" cy="-6" rx="7" ry="6" fill="#06d6a0"/>
      <ellipse cx="-10" cy="-2" rx="7" ry="5" fill="#e0218a"/>
    </g>
    <!-- Warm Brass Candle Resting Left Foreground -->
    <g transform="translate(46,162)">
      <circle cx="0" cy="-26" r="24" fill="#ffbe0b" opacity="0.24" filter="url(#{p}glow)"/>
      <rect x="-6" y="-12" width="12" height="32" rx="2" fill="{CREAM}" stroke="{INK}" stroke-width="1.2"/>
      <rect x="-11" y="18" width="22" height="5" rx="2" fill="{GOLD}" stroke="{INK}" stroke-width="1.1"/>
      <path d="M0,-32 C-6,-22 -4,-13 0,-12 C4,-13 6,-22 0,-32 Z" fill="#ffb703"/>
      <path d="M0,-26 C-2.5,-20 -2,-15 0,-14 C2,-15 2.5,-20 0,-26 Z" fill="#fff7cc"/>
    </g>
    <!-- Leather-Bound Open Book + Page Stack Thickness + Bookmark Ribbon -->
    <g transform="translate(274,174)" filter="url(#{p}sh)">
      <rect x="-78" y="-20" width="156" height="44" rx="4" fill="#5e1b24" stroke="{INK}" stroke-width="1.6"/>
      <path d="M0,-24 Q-36,-34 -72,-20 L-72,18 Q-36,4 0,16 Z" fill="{CREAM}" stroke="{INK}" stroke-width="1.3"/>
      <path d="M0,-24 Q36,-34 72,-20 L72,18 Q36,4 0,16 Z" fill="#f2e4c4" stroke="{INK}" stroke-width="1.3"/>
      <path d="M-72,18 Q-36,8 0,19 Q36,8 72,18 L72,22 Q36,12 0,23 Q-36,12 -72,22 Z" fill="#c9b493"/>
      <g stroke="#9e8767" stroke-width="1.1" opacity="0.68">
        <line x1="-58" y1="-12" x2="-14" y2="-16"/><line x1="-58" y1="-3" x2="-14" y2="-7"/><line x1="-58" y1="6" x2="-20" y2="2"/>
        <line x1="14" y1="-16" x2="58" y2="-12"/><line x1="14" y1="-7" x2="58" y2="-3"/><line x1="14" y1="2" x2="50" y2="6"/>
      </g>
      <path d="M-2,14 L-6,36 L0,31 L6,36 Z" fill="#d62828"/>
    </g>
    <g transform="translate(316,124) rotate(36)" filter="url(#{p}sh)">
      <path d="M0,42 C-12,14 -14,-24 0,-46 C14,-24 12,14 0,42 Z" fill="{GOLD_LT}" stroke="{INK}" stroke-width="1.3"/>
      <line x1="0" y1="54" x2="0" y2="-44" stroke="#8a5a12" stroke-width="2.2"/>
      <polygon points="-4,42 0,56 4,42" fill="{GOLD}"/>
    </g>
    {sparkle(216, 48, 6, GOLD_LT)}
    {sparkle(348, 128, 5, CREAM)}"""
    return build_topic_card(p, GOLD, defs, scene, 0.28)


# --- GENERAL & NATURE (3) ---
def gen_art_wildlife() -> str:
    p = "t13_"
    rng = random.Random(1313)
    defs = "\n".join([
        lin_grad(f"{p}bg", 0, 0, 0, 1, [("0%", "#062b22", None), ("48%", "#14573e", None), ("100%", "#051c16", None)]),
        lin_grad(f"{p}ray", 0, 0, 0.7, 1, [("0%", "#fff0ad", 0.42), ("100%", "#fff0ad", 0.0)]),
    ])
    pollen = starfield(70, 26, 260, 175, 22, rng, [GOLD_LT, "#d8ffe8", CREAM], 0.8, 2.0, 0.3, 0.78)
    # Lush fern fronds along edges
    def fern_leaf(cx: float, cy: float, ang: float, s: float, col: str) -> str:
        pts = [f'<path d="M0,0 Q0,-40 0,-74" fill="none" stroke="{col}" stroke-width="2.2"/>']
        for i in range(6):
            yy = -14 - i * 10
            lw = (18 - i * 2)
            pts.append(f'<ellipse cx="{-lw*0.6:.1f}" cy="{yy}" rx="{lw*0.7:.1f}" ry="3.6" transform="rotate(-24 {-lw*0.6:.1f} {yy})" fill="{col}"/>')
            pts.append(f'<ellipse cx="{lw*0.6:.1f}" cy="{yy}" rx="{lw*0.7:.1f}" ry="3.6" transform="rotate(24 {lw*0.6:.1f} {yy})" fill="{col}"/>')
        return f'<g transform="translate({f(cx)},{f(cy)}) rotate({f(ang)}) scale({s:.2f})">{"".join(pts)}</g>'

    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}bg)"/>
    <!-- Layered Distant Rainforest Tree Silhouettes & Hanging Vines -->
    <g fill="#0c4030">
      <rect x="34" y="10" width="22" height="190"/>
      <rect x="182" y="10" width="16" height="175" opacity="0.55"/>
      <rect x="336" y="10" width="26" height="190"/>
    </g>
    <path d="M126,10 C118,54 146,84 134,132" fill="none" stroke="#1e6e4e" stroke-width="2.4" opacity="0.72"/>
    <path d="M262,10 C274,48 242,76 254,116" fill="none" stroke="#1e6e4e" stroke-width="2.0" opacity="0.65"/>
    <!-- Golden Sunbeams Through Canopy -->
    <polygon points="96,10 162,10 264,230 156,230" fill="url(#{p}ray)"/>
    <polygon points="212,10 264,10 344,230 278,230" fill="url(#{p}ray)"/>
    {pollen}
    <!-- Layered Canopy Mound & Glowing Jaguar/Owl Eyes in Deep Foliage -->
    <path d="M10,164 Q80,124 150,152 Q240,118 390,148 L390,230 L10,230 Z" fill="#0a3326"/>
    <path d="M10,10 L132,10 Q96,62 10,88 Z" fill="#07241a"/>
    <path d="M390,10 L262,10 Q306,70 390,98 Z" fill="#07241a"/>
    <!-- Subtle Watching Owl/Jaguar Golden Eyes Peeking in Left Shadow -->
    <g transform="translate(64,162)" opacity="0.86">
      <ellipse cx="-8" cy="0" rx="5.2" ry="3.2" fill="#ffd166"/><circle cx="-8" cy="0" r="1.8" fill="{INK}"/>
      <ellipse cx="8" cy="0" rx="5.2" ry="3.2" fill="#ffd166"/><circle cx="8" cy="0" r="1.8" fill="{INK}"/>
    </g>
    <!-- Lush Ferns Framing Background Left & Right -->
    {fern_leaf(44, 224, 34, 0.9, "#1c6b48")}
    {fern_leaf(360, 224, -36, 0.95, "#1c6b48")}
    <!-- Perched Colorful Toucan on Mossy Branch -->
    <path d="M390,126 Q314,132 252,144" fill="none" stroke="#3b2313" stroke-width="8.5" stroke-linecap="round"/>
    <path d="M390,126 Q314,132 252,144" fill="none" stroke="#52b788" stroke-width="2.0" stroke-dasharray="10 14" opacity="0.65"/>
    <g transform="translate(296,102)" filter="url(#{p}sh)">
      <path d="M-12,26 C-18,0 -8,-18 8,-20 C18,-18 22,6 16,28 Z" fill="#121417" stroke="{INK}" stroke-width="1.3"/>
      <path d="M-12,24 L-18,46 L-6,44 L-2,24 Z" fill="#121417"/>
      <path d="M-6,-14 C4,-14 10,-2 6,12 L-8,8 C-10,-2 -10,-10 -6,-14 Z" fill="#ffe66d"/>
      <path d="M-8,-16 C-26,-20 -46,-14 -48,-4 C-32,-2 -18,0 -6,-4 Z" fill="#ff7b00" stroke="{INK}" stroke-width="1.2"/>
      <path d="M-38,-13 L-48,-4 L-34,-2 Z" fill="#d62828"/>
      <circle cx="-1" cy="-10" r="2.8" fill="#48cae4"/><circle cx="-1" cy="-10" r="1.2" fill="{INK}"/>
    </g>
    <!-- Intricate Monarch Butterfly Floating in Sunbeam -->
    <g transform="translate(154,100) rotate(-14)" filter="url(#{p}sh)">
      <path d="M0,0 C-26,-36 -58,-22 -50,6 C-40,24 -12,18 0,6 Z" fill="#ff7b00" stroke="{INK}" stroke-width="3.2"/>
      <path d="M0,0 C26,-36 58,-22 50,6 C40,24 12,18 0,6 Z" fill="#ff9500" stroke="{INK}" stroke-width="3.2"/>
      <path d="M0,6 C-20,10 -34,36 -16,42 C-4,46 0,24 0,10 Z" fill="#ff6d00" stroke="{INK}" stroke-width="2.8"/>
      <path d="M0,6 C20,10 34,36 16,42 C4,46 0,24 0,10 Z" fill="#ff8500" stroke="{INK}" stroke-width="2.8"/>
      <g stroke="{INK}" stroke-width="1.5" opacity="0.9">
        <line x1="-2" y1="-2" x2="-40" y2="-16"/><line x1="-2" y1="2" x2="-44" y2="2"/>
        <line x1="-2" y1="6" x2="-24" y2="26"/>
        <line x1="2" y1="-2" x2="40" y2="-16"/><line x1="2" y1="2" x2="44" y2="2"/>
        <line x1="2" y1="6" x2="24" y2="26"/>
      </g>
      <circle cx="-42" cy="-8" r="2.0" fill="{CREAM}"/><circle cx="-40" cy="4" r="1.8" fill="{CREAM}"/><circle cx="-24" cy="30" r="1.6" fill="{CREAM}"/>
      <circle cx="42" cy="-8" r="2.0" fill="{CREAM}"/><circle cx="40" cy="4" r="1.8" fill="{CREAM}"/><circle cx="24" cy="30" r="1.6" fill="{CREAM}"/>
      <ellipse cx="0" cy="10" rx="3.5" ry="18" fill="{INK}"/>
      <path d="M-2,-8 Q-8,-20 -14,-18" fill="none" stroke="{INK}" stroke-width="1.5"/>
      <path d="M2,-8 Q8,-20 14,-18" fill="none" stroke="{INK}" stroke-width="1.5"/>
    </g>
    <!-- Foreground Monstera Leaves + Tropical Orchids -->
    <g fill="#2d9e64" stroke="#08301d" stroke-width="1.4">
      <path d="M10,230 C26,174 72,158 102,190 C84,194 70,202 76,214 C56,216 42,224 40,230 Z"/>
      <path d="M390,230 C374,174 330,158 298,190 C316,194 330,202 324,214 C344,216 358,224 360,230 Z"/>
    </g>
    <g fill="#ff5ca8" stroke="{INK}" stroke-width="0.9">
      <circle cx="132" cy="206" r="5"/><circle cx="141" cy="212" r="5"/><circle cx="126" cy="214" r="4.5"/>
      <circle cx="134" cy="211" r="2.6" fill="{GOLD_LT}"/>
      <circle cx="242" cy="208" r="5"/><circle cx="251" cy="214" r="4.8"/><circle cx="236" cy="216" r="4.5"/>
      <circle cx="244" cy="213" r="2.5" fill="{GOLD_LT}"/>
    </g>"""
    return build_topic_card(p, "#52e596", defs, scene, 0.28)


def gen_art_food_culture() -> str:
    p = "t14_"
    defs = "\n".join([
        lin_grad(f"{p}bg", 0, 0, 0, 1, [("0%", "#2b1630", None), ("58%", "#6b232a", None), ("100%", "#3b1318", None)]),
        lin_grad(f"{p}bowl", 0, 0, 1, 0, [("0%", "#0d5775", None), ("50%", "#1d8ab2", None), ("100%", "#0a3b52", None)]),
    ])
    serape_cols = [MAGENTA, GOLD, TURQUOISE, TERRACOTTA, CREAM, VIOLET]
    def serape_band(y: int, shift: int) -> str:
        out = []
        for i in range(20):
            x = 10 + i * 19
            col = serape_cols[(i + shift) % len(serape_cols)]
            out.append(f'<rect x="{x}" y="{y}" width="19" height="15" fill="{col}"/>')
            out.append(f'<polygon points="{x+9.5},{y+2} {x+15},{y+7.5} {x+9.5},{y+13} {x+4},{y+7.5}" fill="{CREAM if col != CREAM else INK}" opacity="0.45"/>')
        return "".join(out)
    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}bg)"/>
    <circle cx="176" cy="128" r="112" fill="{GOLD}" opacity="0.18"/>
    {serape_band(10, 0)}
    {serape_band(215, 2)}
    <line x1="10" y1="26" x2="390" y2="26" stroke="{INK}" stroke-width="1.6"/>
    <line x1="10" y1="214" x2="390" y2="214" stroke="{INK}" stroke-width="1.6"/>
    <path d="M10,162 Q200,152 390,162 L390,214 L10,214 Z" fill="#4f2014"/>
    <ellipse cx="154" cy="196" rx="68" ry="8" fill="#210a06" opacity="0.55"/>
    <ellipse cx="302" cy="190" rx="40" ry="6" fill="#210a06" opacity="0.52"/>
    <!-- Wooden Ladle / Spoon Resting in Bowl -->
    <g transform="translate(154,146)">
      <path d="M26,-20 L58,-58" stroke="#c98e54" stroke-width="7.0" stroke-linecap="round"/>
      <path d="M26,-20 L58,-58" stroke="{INK}" stroke-width="1.2" opacity="0.45"/>
    </g>
    <!-- Painted Talavera Ceramic Bowl Filled with Golden Broth -->
    <g transform="translate(154,146)" filter="url(#{p}sh)">
      <path d="M-74,-18 C-70,38 -36,52 0,52 C36,52 70,38 74,-18 Z" fill="url(#{p}bowl)" stroke="{INK}" stroke-width="2.0"/>
      <path d="M-64,6 Q-42,-8 -20,6 Q0,20 20,6 Q42,-8 64,6" fill="none" stroke="{CREAM}" stroke-width="3.2"/>
      <!-- Talavera floral petals -->
      <circle cx="-42" cy="18" r="5" fill="{GOLD}"/><circle cx="-42" cy="18" r="2.2" fill="{MAGENTA}"/>
      <circle cx="0" cy="28" r="5.5" fill="{GOLD}"/><circle cx="0" cy="28" r="2.4" fill="{MAGENTA}"/>
      <circle cx="42" cy="18" r="5" fill="{GOLD}"/><circle cx="42" cy="18" r="2.2" fill="{MAGENTA}"/>
      <ellipse cx="0" cy="-18" rx="74" ry="18" fill="{CREAM}" stroke="{INK}" stroke-width="1.8"/>
      <ellipse cx="0" cy="-18" rx="64" ry="13" fill="#e85d04"/>
      <ellipse cx="-22" cy="-20" rx="8" ry="4" fill="#52b788"/><ellipse cx="14" cy="-16" rx="7" ry="4" fill="#ffd166"/>
      <circle cx="2" cy="-22" r="4" fill="#d62828"/><circle cx="-6" cy="-14" r="3" fill="#70e000"/>
      <path d="M-48,-24 A12,12 0 0,1 -28,-16 Z" fill="#70e000" stroke="#1b4332" stroke-width="1.2"/>
    </g>
    <!-- Glossy Red Chili Pepper Foreground Left -->
    <g transform="translate(76,184) rotate(-22)" filter="url(#{p}sh)">
      <path d="M-34,4 C-14,16 14,14 26,-4 C28,-10 18,-10 10,-6 C-4,0 -18,2 -34,4 Z" fill="#d62828" stroke="{INK}" stroke-width="1.5"/>
      <path d="M24,-5 Q30,-14 38,-12" fill="none" stroke="#386641" stroke-width="3.0" stroke-linecap="round"/>
      <path d="M-16,4 Q0,6 14,-2" fill="none" stroke="#ffccd5" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>
    </g>
    <!-- Steaming Porcelain Teacup (right) -->
    <g transform="translate(302,150)" filter="url(#{p}sh)">
      <path d="M-28,-38 C-34,-54 -18,-62 -24,-80" fill="none" stroke="{CREAM}" stroke-width="3.0" stroke-linecap="round" opacity="0.58"/>
      <path d="M0,-42 C10,-58 -4,-70 4,-86" fill="none" stroke="{CREAM}" stroke-width="3.0" stroke-linecap="round" opacity="0.58"/>
      <path d="M28,-4 C46,-8 46,24 24,26" fill="none" stroke="{CREAM}" stroke-width="7.0" stroke-linecap="round"/>
      <path d="M-32,-22 L32,-22 C30,18 18,34 0,34 C-18,34 -30,18 -32,-22 Z" fill="{CREAM}" stroke="{INK}" stroke-width="1.8"/>
      <path d="M-28,-4 Q0,6 28,-4" fill="none" stroke="{MAGENTA}" stroke-width="3.0"/>
      <ellipse cx="0" cy="-22" rx="32" ry="7.5" fill="#9c4221" stroke="{INK}" stroke-width="1.4"/>
      <ellipse cx="0" cy="36" rx="40" ry="7.5" fill="#e6d7be" stroke="{INK}" stroke-width="1.4"/>
    </g>
    <!-- Cinnamon Sticks & Star-Anise Spice Stars -->
    <rect x="220" y="192" width="24" height="5" rx="2" transform="rotate(-14 232 194)" fill="#8d461d" stroke="{INK}" stroke-width="0.9"/>
    {sparkle(254, 194, 9.5, "#a8572a", 0.95)}
    {sparkle(254, 194, 4, GOLD_LT, 0.92)}
    {sparkle(114, 68, 6.5, GOLD_LT)}"""
    return build_topic_card(p, GOLD, defs, scene, 0.26)


def gen_art_inventions() -> str:
    p = "t15_"
    defs = "\n".join([
        lin_grad(f"{p}bg", 0, 0, 1, 1, [("0%", "#0a2a4a", None), ("100%", "#041426", None)]),
        lin_grad(f"{p}brass", 0, 0, 1, 1, [("0%", "#fff0ad", None), ("50%", "#d99220", None), ("100%", "#6e4306", None)]),
        rad_grad(f"{p}bulb", 0.5, 0.42, 0.58, [("0%", "#ffffff", 0.95), ("48%", "#ffe066", 0.85), ("100%", "#f59e0b", 0.72)]),
    ])
    grid = []
    for x in range(30, 390, 30):
        grid.append(f'<line x1="{x}" y1="10" x2="{x}" y2="230" stroke="#72c8f7" stroke-width="0.6" opacity="0.18"/>')
    for y in range(30, 230, 30):
        grid.append(f'<line x1="10" y1="{y}" x2="390" y2="{y}" stroke="#72c8f7" stroke-width="0.6" opacity="0.18"/>')
    # Cutout spoked holes inside large gear
    big_gear_spokes = "".join(
        f'<circle cx="{f(126 + math.cos(k * math.pi / 3) * 24)}" cy="{f(134 + math.sin(k * math.pi / 3) * 24)}" r="6.5" fill="#061d36" stroke="{INK}" stroke-width="1.2"/>'
        for k in range(6)
    )
    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}bg)"/>
    {''.join(grid)}
    <circle cx="204" cy="116" r="88" fill="none" stroke="#9be2ff" stroke-width="0.9" stroke-dasharray="5 5" opacity="0.34"/>
    <circle cx="204" cy="116" r="118" fill="none" stroke="{GOLD_LT}" stroke-width="0.7" opacity="0.22"/>
    <!-- 3 Interlocking Spoked Brass Clockwork Gears -->
    <g filter="url(#{p}sh)">
      <path d="{gear_path(126, 134, 48, 38, 12, 10, 0.12)}" fill="url(#{p}brass)" fill-rule="evenodd" stroke="{INK}" stroke-width="1.6"/>
      {big_gear_spokes}
      <circle cx="126" cy="134" r="7" fill="{CREAM}" stroke="{INK}" stroke-width="1.2"/>
      <path d="{gear_path(188, 174, 34, 26, 10, 9, 0.32)}" fill="url(#{p}brass)" fill-rule="evenodd" stroke="{INK}" stroke-width="1.5"/>
      <path d="{gear_path(92, 68, 28, 21, 9, 7, 0.45)}" fill="#e6b353" fill-rule="evenodd" stroke="{INK}" stroke-width="1.4"/>
    </g>
    <!-- Glowing Edison Filament Lightbulb with Warm Rays -->
    {sunburst_rays(222, 96, 36, 62, 10, GOLD_LT, 0.34, 0.15)}
    <circle cx="222" cy="96" r="56" fill="#ffd166" opacity="0.22" filter="url(#{p}glow)"/>
    <g transform="translate(222,102)" filter="url(#{p}sh)">
      <path d="M0,-44 C-24,-44 -34,-24 -32,-6 C-30,10 -18,18 -14,32 L14,32 C18,18 30,10 32,-6 C34,-24 24,-44 0,-44 Z"
            fill="url(#{p}bulb)" stroke="{INK}" stroke-width="1.8"/>
      <path d="M-8,30 L-10,-8 Q-5,-22 0,-8 Q5,-22 10,-8 L8,30" fill="none" stroke="#a83e00" stroke-width="2.0"/>
      <rect x="-13" y="32" width="26" height="6" rx="2" fill="#bcc7cf" stroke="{INK}" stroke-width="1.3"/>
      <rect x="-11" y="38" width="22" height="6" rx="2" fill="#89949c" stroke="{INK}" stroke-width="1.3"/>
      <path d="M-18,-22 Q-12,-34 -2,-36" fill="none" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round" opacity="0.72"/>
    </g>
    <!-- Spoked Steam Wheel & Connecting Piston Rod + Puff -->
    <g transform="translate(324,142)" filter="url(#{p}sh)">
      <circle cx="0" cy="0" r="34" fill="none" stroke="{TERRACOTTA_LT}" stroke-width="7.0"/>
      <circle cx="0" cy="0" r="34" fill="none" stroke="{INK}" stroke-width="1.2"/>
      <line x1="-32" y1="0" x2="32" y2="0" stroke="{GOLD}" stroke-width="3.2"/>
      <line x1="0" y1="-32" x2="0" y2="32" stroke="{GOLD}" stroke-width="3.2"/>
      <line x1="-22" y1="-22" x2="22" y2="22" stroke="{GOLD}" stroke-width="2.6"/>
      <line x1="-22" y1="22" x2="22" y2="-22" stroke="{GOLD}" stroke-width="2.6"/>
      <circle cx="0" cy="0" r="7" fill="{GOLD}" stroke="{INK}" stroke-width="1.2"/>
      <line x1="18" y1="16" x2="54" y2="54" stroke="{CREAM}" stroke-width="5.2" stroke-linecap="round"/>
      <circle cx="18" cy="16" r="4.0" fill="{TERRACOTTA}" stroke="{INK}" stroke-width="1.0"/>
    </g>
    <g fill="#e6f7ff" opacity="0.45">
      <circle cx="358" cy="186" r="6"/><circle cx="368" cy="178" r="8"/><circle cx="376" cy="190" r="5"/>
    </g>
    <!-- Brass Drafting Divider -->
    <g transform="translate(316,66) rotate(-18)" stroke="url(#{p}brass)" stroke-width="4.0" stroke-linecap="round">
      <line x1="0" y1="-28" x2="-16" y2="24"/>
      <line x1="0" y1="-28" x2="18" y2="24"/>
      <circle cx="0" cy="-28" r="5" fill="{GOLD_LT}" stroke="{INK}" stroke-width="1.2"/>
    </g>"""
    return build_topic_card(p, GOLD, defs, scene, 0.28)


# --- MEXICO & LATAM (3) ---
def gen_art_aztec_maya() -> str:
    p = "t16_"
    defs = "\n".join([
        lin_grad(f"{p}sky", 0, 0, 0, 1, [("0%", "#2e0836", None), ("44%", "#9e1c5c", None), ("78%", "#ff7b00", None), ("100%", "#ffe58f", None)]),
        lin_grad(f"{p}stone_l", 0, 0, 1, 0, [("0%", "#f0c892", None), ("100%", "#c98650", None)]),
        lin_grad(f"{p}stone_d", 0, 0, 1, 0, [("0%", "#8a482c", None), ("100%", "#471e14", None)]),
    ])
    notches = []
    for i in range(16):
        a = i * 2 * math.pi / 16
        x1, y1 = 200 + math.cos(a) * 58, 106 + math.sin(a) * 58
        x2, y2 = 200 + math.cos(a) * 74, 106 + math.sin(a) * 74
        notches.append(f'<line x1="{f(x1)}" y1="{f(y1)}" x2="{f(x2)}" y2="{f(y2)}" stroke="{GOLD_LT}" stroke-width="3.2"/>')
        if i % 2 == 0:
            mx, my = 200 + math.cos(a) * 50, 106 + math.sin(a) * 50
            notches.append(f'<circle cx="{f(mx)}" cy="{f(my)}" r="2.2" fill="#7f2a00"/>')
    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}sky)"/>
    <!-- Soft twilight cloud wisps -->
    <path d="M22,78 Q66,64 114,76" fill="none" stroke="#ff9ebb" stroke-width="5" stroke-linecap="round" opacity="0.28"/>
    <path d="M292,84 Q334,70 374,80" fill="none" stroke="#ffd166" stroke-width="5" stroke-linecap="round" opacity="0.28"/>
    <!-- Giant Carved Sun-Calendar Medallion Halo Rising Behind Pyramid -->
    <circle cx="200" cy="106" r="78" fill="#ff9f1c" opacity="0.30"/>
    <circle cx="200" cy="106" r="58" fill="#ffb703" opacity="0.90" stroke="#7f2a00" stroke-width="2.0"/>
    <circle cx="200" cy="106" r="44" fill="none" stroke="#fff3c4" stroke-width="2.2" stroke-dasharray="6 4"/>
    <circle cx="200" cy="106" r="28" fill="none" stroke="#7f2a00" stroke-width="2.4"/>
    {''.join(notches)}
    <!-- Stepped Chichen Itza / Teotihuacan Pyramid with Masonry Texture -->
    <g filter="url(#{p}sh)">
      <polygon points="48,188 352,188 338,168 62,168" fill="url(#{p}stone_l)" stroke="{INK}" stroke-width="1.3"/>
      <polygon points="72,168 328,168 314,148 86,148" fill="url(#{p}stone_l)" stroke="{INK}" stroke-width="1.3"/>
      <polygon points="96,148 304,148 290,129 110,129" fill="url(#{p}stone_l)" stroke="{INK}" stroke-width="1.3"/>
      <polygon points="120,129 280,129 266,112 134,112" fill="url(#{p}stone_l)" stroke="{INK}" stroke-width="1.3"/>
      <polygon points="144,112 256,112 244,96 156,96" fill="url(#{p}stone_l)" stroke="{INK}" stroke-width="1.3"/>
      <polygon points="244,96 256,112 352,188 268,188 214,96" fill="url(#{p}stone_d)" opacity="0.45"/>
      <!-- Masonry joints -->
      <g stroke="#7f3b1e" stroke-width="0.9" opacity="0.45">
        <line x1="100" y1="168" x2="100" y2="188"/><line x1="138" y1="168" x2="138" y2="188"/>
        <line x1="274" y1="168" x2="274" y2="188"/><line x1="312" y1="168" x2="312" y2="188"/>
        <line x1="126" y1="148" x2="126" y2="168"/><line x1="280" y1="148" x2="280" y2="168"/>
      </g>
      <rect x="172" y="72" width="56" height="24" fill="#f0c892" stroke="{INK}" stroke-width="1.5"/>
      <rect x="190" y="78" width="20" height="18" fill="#2e140c"/>
      <ellipse cx="200" cy="92" rx="6" ry="3.5" fill="#ff9f1c" opacity="0.72"/>
      <polygon points="184,96 216,96 238,188 162,188" fill="#faedcd" stroke="{INK}" stroke-width="1.4"/>
      <line x1="184" y1="96" x2="162" y2="188" stroke="#7f2a00" stroke-width="3.2"/>
      <line x1="216" y1="96" x2="238" y2="188" stroke="#7f2a00" stroke-width="3.2"/>
      <line x1="180" y1="114" x2="220" y2="114" stroke="#8a482c" stroke-width="1.3"/>
      <line x1="175" y1="132" x2="225" y2="132" stroke="#8a482c" stroke-width="1.3"/>
      <line x1="170" y1="150" x2="230" y2="150" stroke="#8a482c" stroke-width="1.3"/>
      <line x1="166" y1="168" x2="234" y2="168" stroke="#8a482c" stroke-width="1.3"/>
    </g>
    <path d="M10,186 Q200,176 390,186 L390,230 L10,230 Z" fill="#1b1224"/>
    {agave_sil(52, 206, 54, "#0d6658", "#2a9d8f")}
    {agave_sil(348, 206, 52, "#0d6658", "#2a9d8f")}
    {sparkle(94, 48, 6, GOLD_LT)}
    {sparkle(308, 44, 5.5, "#ffd6ea")}"""
    return build_topic_card(p, GOLD, defs, scene, 0.28)


def gen_art_mx_icons() -> str:
    p = "t17_"
    rng = random.Random(1317)
    defs = "\n".join([
        lin_grad(f"{p}sky", 0, 0, 0, 1, [("0%", "#121036", None), ("46%", "#3d1e54", None), ("80%", "#c9463e", None), ("100%", "#ffbe3b", None)]),
        lin_grad(f"{p}tower", 0, 0, 1, 0, [("0%", "#f5d7a8", None), ("55%", "#e09f5e", None), ("100%", "#a8572a", None)]),
        lin_grad(f"{p}wood", 0, 0, 1, 1, [("0%", "#e08e36", None), ("100%", "#6e3210", None)]),
    ])
    bokeh = dot_bokeh(18, 52, 364, 120, 26, rng, [GOLD_LT, "#ff9f1c", "#ff5c8a", "#06d6a0", CREAM], 3.0, 9.0, 0.14, 0.36)
    # Floating marigold petals
    petals = "".join(
        f'<ellipse cx="{f(rng.uniform(36, 364))}" cy="{f(rng.uniform(76, 178))}" rx="3.4" ry="1.6" transform="rotate({f(rng.uniform(0, 180))} 0 0)" fill="#ff9f1c" opacity="0.65"/>'
        if False else f'<circle cx="{f(rng.uniform(36, 364))}" cy="{f(rng.uniform(76, 178))}" r="2.2" fill="{rng.choice(["#ff9f1c", "#ffd166", "#e85d04"])}" opacity="0.72"/>'
        for _ in range(12)
    )
    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}sky)"/>
    {bokeh}
    <!-- Courtyard String Lights -->
    <path d="M138,118 Q208,142 276,104" fill="none" stroke="{CREAM}" stroke-width="0.9" opacity="0.45"/>
    <circle cx="158" cy="124" r="2.4" fill="#ffe89e"/><circle cx="182" cy="128" r="2.4" fill="#ffe89e"/>
    <circle cx="206" cy="128" r="2.4" fill="#ffe89e"/><circle cx="232" cy="122" r="2.4" fill="#ffe89e"/>
    <circle cx="256" cy="114" r="2.4" fill="#ffe89e"/>
    <!-- Colonial Terracotta & Cream Bell Tower (left) -->
    <g transform="translate(106,138)" filter="url(#{p}sh)">
      <rect x="-36" y="10" width="72" height="82" fill="url(#{p}tower)" stroke="{INK}" stroke-width="1.6"/>
      <rect x="-28" y="-36" width="56" height="46" fill="url(#{p}tower)" stroke="{INK}" stroke-width="1.6"/>
      <rect x="-32" y="-42" width="64" height="7" rx="2" fill="{CREAM}" stroke="{INK}" stroke-width="1.3"/>
      <path d="M-24,-42 C-24,-66 -12,-74 0,-76 C12,-74 24,-66 24,-42 Z" fill="{TERRACOTTA}" stroke="{INK}" stroke-width="1.5"/>
      <path d="M-12,-42 C-12,-62 -4,-70 0,-76 M12,-42 C12,-62 4,-70 0,-76" fill="none" stroke="#ffd166" stroke-width="1.0" opacity="0.65"/>
      <line x1="0" y1="-76" x2="0" y2="-92" stroke="{GOLD_LT}" stroke-width="2.6"/>
      <line x1="-6" y1="-86" x2="6" y2="-86" stroke="{GOLD_LT}" stroke-width="2.6"/>
      <path d="M-12,4 L-12,-20 A12,12 0 0,1 12,-20 L12,4 Z" fill="#2e1410" stroke="{CREAM}" stroke-width="1.6"/>
      <path d="M-7,-12 C-7,-20 7,-20 7,-12 L9,-2 L-9,-2 Z" fill="{GOLD}" stroke="{INK}" stroke-width="1.0"/>
      <circle cx="0" cy="-1" r="2.2" fill="#4a2804"/>
      <path d="M-14,48 L-14,30 A14,14 0 0,1 14,30 L14,48 Z" fill="#2e1410"/>
    </g>
    <!-- Acoustic Vihuela / Guitar with Strings & Tuning Pegs (right) -->
    <g transform="translate(296,136) rotate(-18)" filter="url(#{p}sh)">
      <rect x="-5.5" y="-76" width="11" height="52" rx="2" fill="#3b1d0d" stroke="{INK}" stroke-width="1.2"/>
      <rect x="-9" y="-92" width="18" height="17" rx="2" fill="#2e1508" stroke="{INK}" stroke-width="1.2"/>
      <circle cx="-11" cy="-86" r="1.6" fill="{GOLD}"/><circle cx="11" cy="-86" r="1.6" fill="{GOLD}"/>
      <circle cx="-11" cy="-79" r="1.6" fill="{GOLD}"/><circle cx="11" cy="-79" r="1.6" fill="{GOLD}"/>
      <path d="M0,-28 C20,-28 24,-10 15,2 C30,14 32,46 0,50 C-32,46 -30,14 -15,2 C-24,-10 -20,-28 0,-28 Z"
            fill="url(#{p}wood)" stroke="{INK}" stroke-width="1.8"/>
      <circle cx="0" cy="0" r="9.5" fill="#1d0d05" stroke="{GOLD_LT}" stroke-width="1.6"/>
      <rect x="-10" y="22" width="20" height="5" fill="#2e1508"/>
      <line x1="-2.5" y1="-76" x2="-2.5" y2="23" stroke="{CREAM}" stroke-width="0.65" opacity="0.78"/>
      <line x1="0" y1="-76" x2="0" y2="23" stroke="{CREAM}" stroke-width="0.65" opacity="0.78"/>
      <line x1="2.5" y1="-76" x2="2.5" y2="23" stroke="{CREAM}" stroke-width="0.65" opacity="0.78"/>
    </g>
    {petals}
    {papel_picado_garland(10, 26, 390, 26, 26, 9, 28, 30)}
    <path d="M10,206 Q200,188 390,206 L390,230 L10,230 Z" fill="#1d3625"/>
    {marigold_flower(164, 198, 22)}
    {marigold_flower(208, 190, 26)}
    {marigold_flower(252, 200, 20)}
    {marigold_flower(122, 210, 16)}
    {marigold_flower(288, 210, 16)}
    {marigold_flower(46, 206, 18)}
    {marigold_flower(348, 208, 18)}"""
    return build_topic_card(p, GOLD, defs, scene, 0.24)


def gen_art_latam_wonders() -> str:
    p = "t18_"
    defs = "\n".join([
        lin_grad(f"{p}sky", 0, 0, 0, 1, [("0%", "#16425b", None), ("46%", "#48cae4", None), ("78%", "#ffd166", None), ("100%", "#faedcd", None)]),
        lin_grad(f"{p}falls", 0, 0, 0, 1, [("0%", "#b8f2ff", 0.92), ("52%", "#00b4d8", 0.88), ("100%", "#e6fcff", 0.95)]),
        lin_grad(f"{p}mtn", 0, 0, 0, 1, [("0%", "#237a57", None), ("100%", "#0a2e25", None)]),
        lin_grad(f"{p}cliff", 0, 0, 1, 0, [("0%", "#3d312a", None), ("50%", "#264d44", None), ("100%", "#142925", None)]),
    ])
    scene = f"""    <rect x="10" y="10" width="380" height="220" fill="url(#{p}sky)"/>
    <circle cx="328" cy="54" r="36" fill="#fff5cc" opacity="0.28"/>
    <circle cx="328" cy="54" r="24" fill="#fff8d6" opacity="0.92"/>
    <!-- Far Misty Andean Peaks -->
    <polygon points="10,164 68,68 128,164" fill="#2c6975" opacity="0.72"/>
    <polygon points="88,168 158,38 232,168" fill="#1e4d45" stroke="{INK}" stroke-width="1.3"/>
    <polygon points="158,38 232,168 262,168" fill="#102b28"/>
    <!-- Sunlit ridge highlights on Huayna Picchu peak -->
    <polygon points="158,38 140,86 156,104 168,82" fill="#43a078" opacity="0.45"/>
    <!-- Wispy Mist Ribbons Wrapping Peaks -->
    <path d="M18,124 Q94,110 176,124 Q242,136 308,118" fill="none" stroke="#ffffff" stroke-width="8" stroke-linecap="round" opacity="0.42"/>
    <path d="M40,94 Q128,80 218,94" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity="0.30"/>
    <!-- Iguazu Jagged Cliff Shelf & Organic Flowing Turquoise Waterfall Ribbons -->
    <path d="M198,136 C248,128 310,120 390,118 L390,230 L188,230 Z" fill="url(#{p}cliff)"/>
    <!-- Waterfall shelf green jungle crest -->
    <path d="M204,135 Q250,124 300,124 Q346,116 390,120 L390,130 Q346,126 300,134 Q250,134 204,142 Z" fill="#2d9e64"/>
    <!-- Organic Curving Waterfall Plumes (no blocky rectangles!) -->
    <path d="M236,136 C248,132 256,132 260,136 C264,158 266,184 268,204 L232,204 C234,182 234,158 236,136 Z" fill="url(#{p}falls)"/>
    <path d="M268,132 C282,126 296,126 304,132 C310,156 312,182 316,206 L268,206 C270,180 266,154 268,132 Z" fill="url(#{p}falls)"/>
    <path d="M312,128 C326,124 338,124 344,128 C348,154 352,182 356,206 L312,206 C314,180 310,154 312,128 Z" fill="url(#{p}falls)"/>
    <path d="M352,125 C364,122 376,122 384,126 L388,204 L354,204 C354,178 350,152 352,125 Z" fill="url(#{p}falls)"/>
    <g stroke="#ffffff" stroke-width="2.0" opacity="0.72" stroke-linecap="round" fill="none">
      <path d="M244,138 Q242,166 246,194"/><path d="M254,140 Q256,164 256,188"/>
      <path d="M280,134 Q278,164 282,196"/><path d="M294,132 Q296,162 298,194"/>
      <path d="M324,130 Q322,162 326,192"/><path d="M366,128 Q364,160 368,192"/>
    </g>
    <!-- Layered Turquoise Plunge Pool & Frothy Mist Spray -->
    <rect x="200" y="206" width="190" height="24" fill="#0077b6"/>
    <g fill="#f0fcff" opacity="0.88">
      <circle cx="242" cy="204" r="14"/><circle cx="268" cy="206" r="19"/>
      <circle cx="298" cy="202" r="16"/><circle cx="328" cy="206" r="21"/>
      <circle cx="360" cy="202" r="17"/><circle cx="384" cy="206" r="15"/>
    </g>
    <!-- Machu Picchu Stepped Green Inca Terraces (left foreground) -->
    <path d="M10,148 Q98,136 178,164 L218,230 L10,230 Z" fill="url(#{p}mtn)" stroke="{INK}" stroke-width="1.2"/>
    <g stroke="#52e596" stroke-width="2.4" fill="none" opacity="0.78">
      <path d="M10,164 Q86,154 166,174"/>
      <path d="M10,180 Q94,170 182,190"/>
      <path d="M10,196 Q104,186 196,206"/>
      <path d="M10,212 Q112,204 206,222"/>
    </g>
    <!-- Stone Inca Terrace Hut Silhouettes -->
    <polygon points="56,154 78,154 78,144 67,136 56,144" fill="#d9cbb8" stroke="{INK}" stroke-width="1.0"/>
    <polygon points="94,160 112,160 112,152 103,146 94,152" fill="#e6d8c3" stroke="{INK}" stroke-width="1.0"/>
    <!-- Graceful Andean Condor Soaring Clear of the Sun Disk -->
    <g transform="translate(232,68) rotate(-8)" fill="#18161f" stroke="{INK}" stroke-width="0.9" stroke-linejoin="round">
      <path d="M0,2 C-16,-10 -34,-12 -46,-6 L-42,-2 L-49,1 L-39,3 L-43,6 C-26,4 -12,6 0,5 Z"/>
      <path d="M0,2 C16,-10 34,-12 46,-6 L42,-2 L49,1 L39,3 L43,6 C26,4 12,6 0,5 Z"/>
      <ellipse cx="0" cy="3" rx="6.5" ry="2.8"/>
      <path d="M-8,-4 L-22,-5" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M8,-4 L22,-5" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="0" cy="0" r="2.0" fill="#ffffff"/>
    </g>"""
    return build_topic_card(p, TURQUOISE, defs, scene, 0.24)


# ---------------------------------------------------------------------------
# Registry & Main Runner
# ---------------------------------------------------------------------------
GENERATORS = {
    # Key art (3)
    "lobby_card.svg": gen_lobby_card,
    "stage_bg.svg": gen_stage_bg,
    "ignorancia.svg": gen_ignorancia,
    # Category medallions (6)
    "cat_history.svg": gen_cat_history,
    "cat_geography.svg": gen_cat_geography,
    "cat_science.svg": gen_cat_science,
    "cat_arts_sports.svg": gen_cat_arts_sports,
    "cat_general_nature.svg": gen_cat_general_nature,
    "cat_mexico_latam.svg": gen_cat_mexico_latam,
    # History (3)
    "art_ancient.svg": gen_art_ancient,
    "art_modern_hist.svg": gen_art_modern_hist,
    "art_war_peace.svg": gen_art_war_peace,
    # Geography (3)
    "art_maps_earth.svg": gen_art_maps_earth,
    "art_oceans_peaks.svg": gen_art_oceans_peaks,
    "art_capitals.svg": gen_art_capitals,
    # Science (3)
    "art_space.svg": gen_art_space,
    "art_lab_bio.svg": gen_art_lab_bio,
    "art_tech.svg": gen_art_tech,
    # Arts & Sports (3)
    "art_cinema_music.svg": gen_art_cinema_music,
    "art_sports.svg": gen_art_sports,
    "art_painting_lit.svg": gen_art_painting_lit,
    # General & Nature (3)
    "art_wildlife.svg": gen_art_wildlife,
    "art_food_culture.svg": gen_art_food_culture,
    "art_inventions.svg": gen_art_inventions,
    # Mexico & LatAm (3)
    "art_aztec_maya.svg": gen_art_aztec_maya,
    "art_mx_icons.svg": gen_art_mx_icons,
    "art_latam_wonders.svg": gen_art_latam_wonders,
}

PRIMITIVE_TAGS = {"path", "circle", "ellipse", "rect", "polygon", "polyline", "line"}


def count_primitives(xml_text: str) -> int:
    root = ET.fromstring(xml_text)
    return sum(1 for el in root.iter() if el.tag.split("}")[-1] in PRIMITIVE_TAGS)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    # Remove any unexpected old svg files if needed? Only write our exact 27.
    assert len(GENERATORS) == 27, f"Expected 27 generators, got {len(GENERATORS)}"
    for name, fn in GENERATORS.items():
        svg = fn()
        # Self-verify valid XML immediately
        prims = count_primitives(svg)
        path = OUT_DIR / name
        path.write_text(svg, encoding="utf-8")
        print(f"wrote {name:24s} ({len(svg):6d} bytes, {prims:3d} prims)")
    print(f"Generated {len(GENERATORS)} SVGs in {OUT_DIR}")


if __name__ == "__main__":
    main()
