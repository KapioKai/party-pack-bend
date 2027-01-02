#!/usr/bin/env python3
"""TV Slop v9.0.0 — Blender 4.0 Procedural 3D Toon Intro Scene & Character Rig Builder.

Builds a cozy mid-century living room, retro SLOP-TRON CRT TV (with upright
4:3 CRTScreen UVs for live bilingual SVG CanvasTexture), and a chunky
stylized 3D cartoon hero (smooth-skinned continuous hoodie/arms/hands,
sculpted head/jaw/nose/ears, layered swooping hair locks, rotatable eyes,
curved eyelids, expressive brows, 4 switchable 3D mouths, articulated
2-bone thumb on a chunky retro remote) + 6-shot film animation (7.6s @ 30fps).

Run headless:
    blender --background --python scripts/build_intro_blender.py
Exports:
    web/models/tv_intro_scene.glb
"""

from __future__ import annotations

import math
import os
import pathlib
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_GLB = ROOT / "web" / "models" / "tv_intro_scene.glb"

FPS = 30
TOTAL_FRAMES = 228  # 7.60s @ 30fps


# ---------------------------------------------------------------------------
# Helpers: scene reset, materials, smooth shading, math
# ---------------------------------------------------------------------------
def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.frame_start = 0
    scene.frame_end = TOTAL_FRAMES


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(h: str, a: float = 1.0) -> tuple[float, float, float, float]:
    h = h.lstrip("#")
    r = srgb_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, a)


MAT_CACHE: dict[str, bpy.types.Material] = {}


def make_mat(name: str, hex_col: str, roughness: float = 0.72, emissive_hex: str | None = None, emissive_str: float = 0.0, alpha: float = 1.0) -> bpy.types.Material:
    if name in MAT_CACHE:
        return MAT_CACHE[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_rgba(hex_col, alpha)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    if emissive_hex and emissive_str > 0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = hex_rgba(emissive_hex, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emissive_str
        elif "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = hex_rgba(emissive_hex, 1.0)
    if alpha < 0.99:
        mat.blend_method = "BLEND"
    MAT_CACHE[name] = mat
    return mat


def set_smooth(obj: bpy.types.Object, smooth: bool = True) -> None:
    if obj.type != "MESH":
        return
    mesh = obj.data
    vals = [smooth] * len(mesh.polygons)
    if vals:
        mesh.polygons.foreach_set("use_smooth", vals)
    mesh.update()


def link_obj(obj: bpy.types.Object, col: bpy.types.Collection | None = None) -> bpy.types.Object:
    target = col or bpy.context.scene.collection
    if obj.name not in target.objects:
        target.objects.link(obj)
    return obj


def make_box(name: str, size: tuple[float, float, float], loc: tuple[float, float, float], mat: bpy.types.Material, bevel: float = 0.0, segs: int = 2, rot: tuple[float, float, float] = (0, 0, 0), parent: bpy.types.Object | None = None) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel > 0:
        safe_bev = min(bevel, min(size) * 0.25)
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=safe_bev, segments=segs, affect="EDGES", clamp_overlap=True)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    set_smooth(obj, bevel > 0)
    link_obj(obj)
    if parent:
        obj.parent = parent
    return obj


def make_pillow_mesh(name: str, size: tuple[float, float, float], loc: tuple[float, float, float], mat: bpy.types.Material, power: float = 0.58, segs: int = 24, rings: int = 16, rot: tuple[float, float, float] = (0, 0, 0), parent: bpy.types.Object | None = None) -> bpy.types.Object:
    """Velvety-smooth rounded superellipsoid cushion/pocket (zero blocky bevel corners!)."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    sx, sy, sz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        v.co.x = math.copysign(abs(x) ** power, x) * sx
        v.co.y = math.copysign(abs(y) ** power, y) * sy
        v.co.z = math.copysign(abs(z) ** power, z) * sz
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    set_smooth(obj, True)
    link_obj(obj)
    if parent:
        obj.parent = parent
    return obj


def make_cyl(name: str, r1: float, r2: float, depth: float, loc: tuple[float, float, float], mat: bpy.types.Material, segs: int = 20, rot: tuple[float, float, float] = (0, 0, 0), parent: bpy.types.Object | None = None, cap: bool = True) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    set_smooth(obj, True)
    link_obj(obj)
    if parent:
        obj.parent = parent
    return obj


def make_sphere(name: str, radius: float, loc: tuple[float, float, float], mat: bpy.types.Material, segs: int = 20, rings: int = 12, scale: tuple[float, float, float] = (1, 1, 1), rot: tuple[float, float, float] = (0, 0, 0), parent: bpy.types.Object | None = None) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    set_smooth(obj, True)
    link_obj(obj)
    if parent:
        obj.parent = parent
    return obj


def make_tube_from_points(name: str, pts: list[tuple[float, float, float]], radii: list[float], mat: bpy.types.Material, segs: int = 12, closed_caps: bool = True, parent: bpy.types.Object | None = None) -> bpy.types.Object:
    """Builds a smooth lofted tube mesh along 3D spine points with per-ring radius."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    n = len(pts)
    prev_up = Vector((0, 0, 1))
    for i, p in enumerate(pts):
        pv = Vector(p)
        if i == 0:
            tan = (Vector(pts[1]) - pv).normalized()
        elif i == n - 1:
            tan = (pv - Vector(pts[-2])).normalized()
        else:
            tan = (Vector(pts[i + 1]) - Vector(pts[i - 1])).normalized()
        if abs(tan.dot(prev_up)) > 0.94:
            prev_up = Vector((1, 0, 0)) if abs(tan.x) < 0.8 else Vector((0, 1, 0))
        side = tan.cross(prev_up).normalized()
        up = side.cross(tan).normalized()
        prev_up = up
        r = radii[i]
        ring = []
        for s in range(segs):
            ang = 2.0 * math.pi * s / segs
            v = bm.verts.new(pv + (side * math.cos(ang) + up * math.sin(ang)) * r)
            ring.append(v)
        rings.append(ring)

    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    if closed_caps:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    set_smooth(obj, True)
    link_obj(obj)
    if parent:
        obj.parent = parent
    return obj


def set_key_interp(action: bpy.types.Action, data_path_substr: str, frame: float, interp: str) -> None:
    for fc in action.fcurves:
        if data_path_substr in fc.data_path:
            for kp in fc.keyframe_points:
                if abs(kp.co.x - frame) < 0.2:
                    kp.interpolation = interp


# ---------------------------------------------------------------------------
# 1. Cozy Mid-Century Living Room + Hero SLOP-TRON CRT TV
# ---------------------------------------------------------------------------
def build_room_and_tv() -> dict[str, bpy.types.Object]:
    refs: dict[str, bpy.types.Object] = {}

    m_wall = make_mat("Mat_RoomWall", "#232542", 0.9)
    m_wall_side = make_mat("Mat_RoomWallSide", "#1e2038", 0.9)
    m_floor = make_mat("Mat_Floor", "#4c3224", 0.85)
    m_plank = make_mat("Mat_FloorTrim", "#382319", 0.85)
    m_trim = make_mat("Mat_Baseboard", "#1a1728", 0.8)
    m_rug = make_mat("Mat_Rug", "#4a2c5a", 0.95)
    m_rug_gold = make_mat("Mat_RugGold", "#d9a23b", 0.9)
    m_ceil = make_mat("Mat_Ceiling", "#181930", 0.95)

    # Room shell (X in [-3.1, 3.1], Y in [-2.8, 2.3], Z in [0, 3.25])
    make_box("FloorBase", (6.6, 5.4, 0.08), (0, -0.2, -0.04), m_floor)
    # Subtle floorboard plank lines
    for i in range(-6, 7):
        make_box(f"FloorPlank_{i}", (0.015, 5.2, 0.004), (i * 0.48, -0.2, 0.002), m_plank)

    # Walls
    make_box("RoomWallBack", (6.6, 0.12, 3.3), (0, 2.36, 1.65), m_wall)
    make_box("RoomWallFront", (6.6, 0.12, 3.3), (0, -2.86, 1.65), m_wall_side)
    make_box("RoomWallLeft", (0.12, 5.4, 3.3), (-3.16, -0.2, 1.65), m_wall_side)
    make_box("RoomWallRight", (0.12, 5.4, 3.3), (3.16, -0.2, 1.65), m_wall_side)
    make_box("CeilingPlane", (6.6, 5.4, 0.1), (0, -0.2, 3.28), m_ceil)

    # Baseboards & ceiling beams
    make_box("RoomBaseBack", (6.4, 0.05, 0.14), (0, 2.28, 0.07), m_trim)
    make_box("RoomBaseLeft", (0.05, 5.2, 0.14), (-3.08, -0.2, 0.07), m_trim)
    make_box("RoomBaseRight", (0.05, 5.2, 0.14), (3.08, -0.2, 0.07), m_trim)
    for yb in (-1.2, 0.6, 2.1):
        make_box(f"CeilingBeam_{yb}", (6.3, 0.16, 0.14), (0, yb, 3.16), m_trim)

    # Woven Rug
    make_box("RugMain", (3.2, 2.25, 0.016), (0.0, 0.05, 0.008), m_rug, bevel=0.008, segs=1)
    make_box("RugTrimF", (2.82, 0.055, 0.018), (0.0, -0.92, 0.010), m_rug_gold)
    make_box("RugTrimB", (2.82, 0.055, 0.018), (0.0, 1.02, 0.010), m_rug_gold)
    make_box("RugTrimL", (0.055, 1.98, 0.018), (-1.40, 0.05, 0.010), m_rug_gold)
    make_box("RugTrimR", (0.055, 1.98, 0.018), (1.40, 0.05, 0.010), m_rug_gold)

    # Plush Mid-Century Sofa at Y = -1.62 facing +Y (toward TV)
    m_couch = make_mat("Mat_Couch", "#7b3957", 0.88)
    m_couch_dk = make_mat("Mat_CouchDark", "#5d2841", 0.9)
    m_wood_dk = make_mat("Mat_WoodDark", "#3f2419", 0.72)
    m_pillow = make_mat("Mat_Pillow", "#e69f28", 0.85)
    m_pillow2 = make_mat("Mat_PillowTeal", "#2f9f9d", 0.85)

    couch = bpy.data.objects.new("CouchGroup", None)
    couch.location = (0.0, -1.62, 0.0)
    link_obj(couch)
    # Base plinth & wooden legs
    make_box("CouchBase", (2.32, 0.92, 0.18), (0, 0, 0.21), m_couch_dk, bevel=0.035, segs=2, parent=couch)
    for lx in (-1.02, 1.02):
        for ly in (-0.34, 0.34):
            make_cyl(f"CouchLeg_{lx}_{ly}", 0.04, 0.025, 0.14, (lx, ly, 0.07), m_wood_dk, segs=12, parent=couch)
    # 2 plush seat cushions
    make_pillow_mesh("CouchSeatL", (1.04, 0.88, 0.18), (-0.52, 0.04, 0.37), m_couch, power=0.55, parent=couch)
    make_pillow_mesh("CouchSeatR", (1.04, 0.88, 0.18), (0.52, 0.04, 0.37), m_couch, power=0.55, parent=couch)
    # Backrest & back cushions
    make_pillow_mesh("CouchBack", (2.36, 0.24, 0.68), (0, -0.36, 0.60), m_couch_dk, power=0.45, parent=couch)
    make_pillow_mesh("CouchBackCushL", (1.02, 0.22, 0.52), (-0.52, -0.22, 0.65), m_couch, power=0.58, rot=(-0.14, 0, 0), parent=couch)
    make_pillow_mesh("CouchBackCushR", (1.02, 0.22, 0.52), (0.52, -0.22, 0.65), m_couch, power=0.58, rot=(-0.14, 0, 0), parent=couch)
    # Rounded arms
    make_pillow_mesh("CouchArmL", (0.26, 0.92, 0.46), (-1.12, 0.0, 0.50), m_couch, power=0.52, parent=couch)
    make_pillow_mesh("CouchArmR", (0.26, 0.92, 0.46), (1.12, 0.0, 0.50), m_couch, power=0.52, parent=couch)
    # Accent throw pillows (flanking hero cleanly!)
    make_pillow_mesh("PillowMustard", (0.38, 0.16, 0.38), (-0.98, -0.05, 0.62), m_pillow, power=0.68, rot=(-0.22, 0.28, -0.35), parent=couch)
    make_pillow_mesh("PillowTeal", (0.36, 0.15, 0.36), (0.88, -0.07, 0.61), m_pillow2, power=0.68, rot=(-0.25, -0.26, 0.28), parent=couch)

    # Walnut Credenza at Y = 1.72 facing -Y
    m_cred = make_mat("Mat_Credenza", "#7d4a2c", 0.65)
    m_cred_dk = make_mat("Mat_CredenzaDark", "#4f2c18", 0.72)
    m_brass = make_mat("Mat_Brass", "#f5be3b", 0.35)
    m_vcr = make_mat("Mat_VcrBody", "#1d1c2b", 0.55)
    m_vcr_green = make_mat("Mat_VcrDigits", "#4ade80", 0.4, "#4ade80", 2.2)

    cred = bpy.data.objects.new("CredenzaGroup", None)
    cred.location = (0.0, 1.72, 0.0)
    link_obj(cred)
    make_box("CredenzaBody", (2.18, 0.58, 0.46), (0, 0, 0.39), m_cred, bevel=0.018, segs=2, parent=cred)
    make_box("CredenzaTop", (2.26, 0.64, 0.05), (0, 0, 0.635), m_cred_dk, bevel=0.012, segs=2, parent=cred)
    for lx in (-0.96, 0.96):
        make_cyl(f"CredLeg_{lx}_F", 0.036, 0.022, 0.18, (lx, -0.20, 0.09), m_wood_dk, segs=12, rot=(0.08, 0, 0), parent=cred)
        make_cyl(f"CredLeg_{lx}_B", 0.036, 0.022, 0.18, (lx, 0.20, 0.09), m_wood_dk, segs=12, rot=(-0.08, 0, 0), parent=cred)
    # Doors & brass knobs
    make_box("CredDoorL", (0.98, 0.03, 0.36), (-0.52, -0.295, 0.39), m_cred_dk, bevel=0.008, segs=1, parent=cred)
    make_box("CredDoorR", (0.98, 0.03, 0.36), (0.52, -0.295, 0.39), m_cred_dk, bevel=0.008, segs=1, parent=cred)
    make_sphere("CredKnobL", 0.028, (-0.11, -0.325, 0.39), m_brass, segs=12, rings=8, parent=cred)
    make_sphere("CredKnobR", 0.028, (0.11, -0.325, 0.39), m_brass, segs=12, rings=8, parent=cred)
    # Open cubby / VCR unit
    make_box("VcrBox", (0.76, 0.36, 0.12), (-0.52, -0.14, 0.44), m_vcr, bevel=0.01, segs=1, parent=cred)
    make_box("VcrSlot", (0.34, 0.015, 0.035), (-0.64, -0.325, 0.445), make_mat("Mat_Ink", "#0d0c14", 0.9), parent=cred)
    make_box("VcrDigits", (0.16, 0.012, 0.042), (-0.30, -0.325, 0.445), m_vcr_green, parent=cred)
    # Stacked VHS tapes
    make_box("VhsTape1", (0.32, 0.22, 0.055), (0.58, -0.18, 0.34), make_mat("Mat_VhsBlue", "#2563eb", 0.6), bevel=0.006, segs=1, rot=(0, 0, 0.08), parent=cred)
    make_box("VhsTape2", (0.30, 0.20, 0.052), (0.56, -0.18, 0.395), make_mat("Mat_VhsYellow", "#eab308", 0.6), bevel=0.006, segs=1, rot=(0, 0, -0.10), parent=cred)

    # Hero Retro SLOP-TRON CRT TV sitting on credenza (Z = 0.66)
    m_tv_cab = make_mat("Mat_TvCab", "#302b47", 0.55)
    m_tv_bezel = make_mat("Mat_TvBezel", "#171424", 0.65)
    m_tv_trim = make_mat("Mat_TvTrim", "#4b436e", 0.5)
    m_dial_org = make_mat("Mat_DialOrange", "#f59e0b", 0.4)
    m_dial_sil = make_mat("Mat_DialSilver", "#cbd5e1", 0.35)
    m_ant = make_mat("Mat_Antenna", "#cbd5e1", 0.3)
    m_led = make_mat("Mat_TvLed", "#ef4444", 0.3, "#ef4444", 2.0)
    m_ir = make_mat("Mat_TvIr", "#be123c", 0.3, "#e11d48", 1.1)
    m_crt = make_mat("Mat_CRTScreen", "#121728", 0.15, "#121728", 0.4)

    tv = bpy.data.objects.new("SlopTronTV", None)
    tv.location = (0.0, 1.72, 0.66)
    link_obj(tv)
    refs["SlopTronTV"] = tv

    # Cabinet shell (width 1.48, height 1.00, depth 0.62)
    make_box("TvCabMain", (1.48, 0.60, 0.98), (0, 0, 0.50), m_tv_cab, bevel=0.055, segs=3, parent=tv)
    # Recessed back hump for classic CRT depth
    make_box("TvCabRear", (1.06, 0.32, 0.72), (0, 0.34, 0.48), m_tv_bezel, bevel=0.08, segs=2, parent=tv)
    # Front face surround & recessed screen bezel (facing -Y)
    make_box("TvFaceFrame", (1.36, 0.06, 0.86), (0, -0.295, 0.50), m_tv_bezel, bevel=0.025, segs=2, parent=tv)
    make_box("TvSidePanel", (0.24, 0.05, 0.78), (0.52, -0.315, 0.50), m_tv_trim, bevel=0.015, segs=2, parent=tv)

    # Curved 4:3 CRTScreen mesh with exact upright [0..1]x[0..1] UVs facing -Y
    crt_mesh = bpy.data.meshes.new("CRTScreen")
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    sw, sh = 1.00, 0.74
    cx, cy, cz = -0.11, -0.335, 0.50
    nx, nz = 12, 9
    grid_v = []
    for iz in range(nz + 1):
        row = []
        v_uv = iz / nz  # 0=bottom, 1=top
        lz = (v_uv - 0.5) * sh
        for ix in range(nx + 1):
            u_uv = ix / nx  # 0=left(-X), 1=right(+X)
            lx = (u_uv - 0.5) * sw
            # Gentle outward CRT pillow bulge toward -Y
            bulge = 0.036 * (1.0 - (2.0 * u_uv - 1.0) ** 2 * 0.65) * (1.0 - (2.0 * v_uv - 1.0) ** 2 * 0.65)
            vtx = bm.verts.new((cx + lx, cy - bulge, cz + lz))
            row.append((vtx, u_uv, v_uv))
        grid_v.append(row)
    for iz in range(nz):
        for ix in range(nx):
            v00, u00, w00 = grid_v[iz][ix]
            v10, u10, w10 = grid_v[iz][ix + 1]
            v11, u11, w11 = grid_v[iz + 1][ix + 1]
            v01, u01, w01 = grid_v[iz + 1][ix]
            # Face normal pointing -Y (toward viewer on couch)
            face = bm.faces.new((v00, v10, v11, v01))
            uvs = ((u00, w00), (u10, w10), (u11, w11), (u01, w01))
            for loop, uv in zip(face.loops, uvs):
                loop[uv_layer].uv = uv
    bm.to_mesh(crt_mesh)
    bm.free()
    crt_obj = bpy.data.objects.new("CRTScreen", crt_mesh)
    crt_obj.data.materials.append(m_crt)
    set_smooth(crt_obj, True)
    link_obj(crt_obj)
    crt_obj.parent = tv
    refs["CRTScreen"] = crt_obj

    # Rotary dials, speaker grille slats, IR eye, power LED
    vhf = make_cyl("VhfDial", 0.072, 0.068, 0.06, (0.52, -0.345, 0.72), m_dial_org, segs=20, rot=(math.pi / 2, 0, 0), parent=tv)
    make_box("VhfKnobBar", (0.022, 0.025, 0.10), (0, 0, 0.032), m_tv_bezel, parent=vhf)
    refs["VhfDial"] = vhf

    uhf = make_cyl("UhfDial", 0.056, 0.052, 0.055, (0.52, -0.345, 0.54), m_dial_sil, segs=20, rot=(math.pi / 2, 0, 0), parent=tv)
    make_box("UhfKnobBar", (0.018, 0.02, 0.08), (0, 0, 0.028), m_tv_bezel, parent=uhf)

    for gi in range(6):
        make_box(f"TvSpeaker_{gi}", (0.16, 0.016, 0.018), (0.52, -0.342, 0.39 - gi * 0.036), m_tv_bezel, parent=tv)

    refs["TvLed"] = make_sphere("TvLed", 0.024, (0.52, -0.345, 0.15), m_led, segs=12, rings=8, parent=tv)
    refs["TvIrSensor"] = make_box("TvIrSensor", (0.095, 0.022, 0.032), (-0.42, -0.33, 0.08), m_ir, bevel=0.008, segs=1, parent=tv)

    # Rabbit-ear antennas pivoted cleanly at top base
    make_cyl("AntBase", 0.11, 0.08, 0.05, (0.0, -0.02, 1.005), m_tv_bezel, segs=16, parent=tv)
    ant_l = bpy.data.objects.new("AntL", None)
    ant_l.location = (-0.04, -0.02, 1.015)
    ant_l.rotation_euler = (0.0, -0.58, 0.0)
    link_obj(ant_l)
    ant_l.parent = tv
    make_cyl("AntLRod", 0.014, 0.009, 0.62, (0, 0, 0.31), m_ant, segs=10, parent=ant_l)
    make_sphere("AntLTip", 0.032, (0, 0, 0.62), m_brass, segs=12, rings=8, parent=ant_l)
    refs["AntL"] = ant_l

    ant_r = bpy.data.objects.new("AntR", None)
    ant_r.location = (0.04, -0.02, 1.015)
    ant_r.rotation_euler = (0.0, 0.62, 0.0)
    link_obj(ant_r)
    ant_r.parent = tv
    make_cyl("AntRRod", 0.014, 0.009, 0.66, (0, 0, 0.33), m_ant, segs=10, parent=ant_r)
    make_sphere("AntRTip", 0.032, (0, 0, 0.66), m_brass, segs=12, rings=8, parent=ant_r)
    refs["AntR"] = ant_r

    # --- Cozy Room Props ---
    # Night window on back-left wall
    m_sky = make_mat("Mat_WindowSky", "#121b3d", 0.9, "#1c2d63", 0.85)
    m_win_lit = make_mat("Mat_WindowLit", "#fde68a", 0.4, "#fcd34d", 1.8)
    m_moon = make_mat("Mat_WindowMoon", "#fef9c3", 0.2, "#fef08a", 2.0)
    m_frame = make_mat("Mat_WinFrame", "#3e2e4d", 0.7)
    m_curt = make_mat("Mat_Curtain", "#6d2f52", 0.9)

    win = bpy.data.objects.new("WindowGroup", None)
    win.location = (-2.12, 2.26, 1.65)
    link_obj(win)
    make_box("WindowSky", (1.18, 0.02, 1.12), (0, 0.01, 0), m_sky, parent=win)
    make_box("WinFrameT", (1.30, 0.07, 0.06), (0, -0.02, 0.58), m_frame, parent=win)
    make_box("WinFrameB", (1.34, 0.14, 0.06), (0, -0.05, -0.58), m_frame, parent=win)
    make_box("WinFrameL", (0.06, 0.07, 1.18), (-0.61, -0.02, 0), m_frame, parent=win)
    make_box("WinFrameR", (0.06, 0.07, 1.18), (0.61, -0.02, 0), m_frame, parent=win)
    make_box("WinMullionV", (0.032, 0.04, 1.12), (0, -0.01, 0), m_frame, parent=win)
    make_box("WinMullionH", (1.16, 0.04, 0.032), (0, -0.01, 0.04), m_frame, parent=win)
    # Moon & skyline silhouette
    make_sphere("WindowMoon", 0.12, (0.28, -0.005, 0.30), m_moon, segs=16, rings=10, parent=win)
    bldg_specs = [(-0.42, 0.18, 0.38), (-0.18, 0.22, 0.52), (0.08, 0.20, 0.34), (0.34, 0.24, 0.46)]
    m_city = make_mat("Mat_WindowSkyline", "#0b0f26", 0.9)
    for bi, (bx, bw, bh) in enumerate(bldg_specs):
        make_box(f"SkylineBldg_{bi}", (bw, 0.012, bh), (bx, -0.004, -0.55 + bh / 2), m_city, parent=win)
        make_box(f"WindowLit_{bi}_a", (0.04, 0.014, 0.04), (bx - 0.03, -0.009, -0.42 + bh * 0.45), m_win_lit, parent=win)
        make_box(f"WindowLit_{bi}_b", (0.04, 0.014, 0.04), (bx + 0.04, -0.009, -0.50 + bh * 0.58), m_win_lit, parent=win)
    # Parted curtains
    make_box("CurtainL", (0.22, 0.08, 1.24), (-0.64, -0.07, 0.02), m_curt, bevel=0.03, segs=2, rot=(0, 0.06, 0), parent=win)
    make_box("CurtainR", (0.22, 0.08, 1.24), (0.64, -0.07, 0.02), m_curt, bevel=0.03, segs=2, rot=(0, -0.06, 0), parent=win)
    # Windowsill potted succulent
    make_cyl("WinPot", 0.055, 0.07, 0.11, (-0.18, -0.06, -0.49), make_mat("Mat_Pot", "#c2410c", 0.7), segs=12, parent=win)
    make_sphere("WinPlant", 0.075, (-0.18, -0.06, -0.40), make_mat("Mat_Plant", "#22c55e", 0.7), segs=10, rings=8, scale=(1, 1, 0.8), parent=win)

    # Back-wall crooked comic poster + pennant (clear of window curtain!)
    make_box("PosterBack", (0.54, 0.02, 0.70), (-1.04, 2.27, 2.02), make_mat("Mat_Poster", "#f5ebd6", 0.85), rot=(0, -0.06, 0))
    make_sphere("PosterSun", 0.15, (-1.04, 2.255, 2.08), make_mat("Mat_PosterSun", "#f97316", 0.8), segs=16, rings=10, scale=(1, 0.1, 1))
    make_box("PosterStripe", (0.34, 0.015, 0.05), (-1.04, 2.25, 1.82), m_ink_or_dark(), rot=(0, -0.06, 0))

    # Floating shelf on back-right wall with books & trailing plant
    make_box("ShelfBoard", (0.98, 0.24, 0.05), (1.62, 2.16, 1.92), m_cred, bevel=0.01, segs=1)
    book_cols = ["#ef4444", "#eab308", "#38bdf8", "#a855f7"]
    for bi, bc in enumerate(book_cols):
        make_box(f"Book_{bi}", (0.07, 0.18, 0.24 + (bi % 2) * 0.05), (1.28 + bi * 0.085, 2.15, 2.07 + (bi % 2) * 0.025), make_mat(f"Mat_Book_{bi}", bc, 0.75), rot=(0, -0.05 if bi == 3 else 0, 0))
    make_cyl("ShelfPot", 0.065, 0.08, 0.13, (1.92, 2.15, 2.01), make_mat("Mat_Pot", "#c2410c", 0.7), segs=12)
    for li, (lx, lz) in enumerate(((1.88, 2.11), (1.96, 2.10), (1.92, 2.15), (1.98, 1.92), (1.95, 1.82))):
        make_sphere(f"PlantLeaf_{li}", 0.065, (lx, 2.11, lz), make_mat("Mat_Plant", "#22c55e", 0.7), segs=10, rings=8, scale=(1.1, 0.6, 0.8))

    # Side table next to couch (+X side) with steaming mug & popcorn bucket
    tbl = bpy.data.objects.new("SideTableGroup", None)
    tbl.location = (1.62, -1.35, 0.0)
    link_obj(tbl)
    make_box("TableTop", (0.58, 0.58, 0.045), (0, 0, 0.52), m_cred, bevel=0.015, segs=2, parent=tbl)
    for lx in (-0.21, 0.21):
        for ly in (-0.21, 0.21):
            make_cyl(f"TableLeg_{lx}_{ly}", 0.024, 0.016, 0.50, (lx, ly, 0.25), m_wood_dk, segs=10, parent=tbl)
    make_cyl("MugBody", 0.052, 0.054, 0.10, (-0.11, 0.05, 0.59), make_mat("Mat_Mug", "#f5ebd6", 0.5), segs=16, parent=tbl)
    make_cyl("PopcornBucket", 0.068, 0.095, 0.14, (0.11, -0.06, 0.61), make_mat("Mat_Popcorn", "#dc2626", 0.65), segs=16, parent=tbl)
    for pi, (px, py, pz) in enumerate(((0.08, -0.04, 0.69), (0.14, -0.05, 0.70), (0.11, -0.09, 0.69), (0.11, -0.03, 0.71))):
        make_sphere(f"PopcornCorn_{pi}", 0.035, (px, py, pz), make_mat("Mat_Corn", "#fef08a", 0.9), segs=8, rings=6, parent=tbl)

    # Overhead warm mustard pendant lamp
    m_lamp = make_mat("Mat_LampShade", "#eab308", 0.55)
    m_bulb = make_mat("Mat_LampBulb", "#fef9c3", 0.2, "#fde68a", 2.8)
    make_cyl("LampCord", 0.01, 0.01, 0.95, (0.85, -0.35, 2.75), m_trim, segs=8)
    make_cyl("LampShade", 0.24, 0.075, 0.22, (0.85, -0.35, 2.22), m_lamp, segs=24, cap=False)
    make_sphere("LampBulb", 0.065, (0.85, -0.35, 2.13), m_bulb, segs=14, rings=10)

    return refs


def m_ink_or_dark() -> bpy.types.Material:
    return make_mat("Mat_InkDark", "#1d1a2b", 0.85)


# ---------------------------------------------------------------------------
# 2. Chunky Stylized 3D Character + Continuous Smooth-Skinned Rig
# ---------------------------------------------------------------------------
def point_to_segment_dist(p: Vector, a: Vector, b: Vector) -> float:
    ab = b - a
    denom = ab.length_squared
    if denom < 1e-8:
        return (p - a).length
    t = max(0.0, min(1.0, (p - a).dot(ab) / denom))
    proj = a + ab * t
    return (p - proj).length


def assign_smooth_weights_local(mesh_obj: bpy.types.Object, arm_obj: bpy.types.Object, bone_specs: list[tuple[str, float, float]]) -> None:
    """Assigns deterministic smooth capsule-falloff weights in ARMATURE LOCAL SPACE.
    Keeps mesh_obj.location = (0,0,0), parent = arm_obj, identity matrix_parent_inverse!
    Zero double-offset bug in glTF export!
    """
    mesh_obj.parent = arm_obj
    mesh_obj.location = (0.0, 0.0, 0.0)
    mesh_obj.rotation_euler = (0.0, 0.0, 0.0)
    mesh_obj.scale = (1.0, 1.0, 1.0)
    mesh_obj.matrix_parent_inverse = Matrix.Identity(4)

    mod = mesh_obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj

    vgroups = {}
    segments = []
    for bname, falloff, bias in bone_specs:
        vg = mesh_obj.vertex_groups.get(bname) or mesh_obj.vertex_groups.new(name=bname)
        vgroups[bname] = vg
        bone = arm_obj.data.bones[bname]
        segments.append((bname, bone.head_local.copy(), bone.tail_local.copy(), falloff, bias))

    for v in mesh_obj.data.vertices:
        pl = v.co
        scored = []
        for bname, a, b, falloff, bias in segments:
            d = point_to_segment_dist(pl, a, b)
            w = math.exp(-((d / max(falloff, 0.01)) ** 2) * 1.45) * bias
            if w > 0.004:
                scored.append((w, bname))
        scored.sort(key=lambda x: x[0], reverse=True)
        top = scored[:4]
        total = sum(w for w, _ in top)
        if total < 1e-6:
            vgroups[segments[0][0]].add([v.index], 1.0, "REPLACE")
        else:
            for w, bname in top:
                vgroups[bname].add([v.index], w / total, "REPLACE")


def make_upright_bone_anchor(name: str, arm_obj: bpy.types.Object, bone_name: str, local_world_pos: tuple[float, float, float]) -> bpy.types.Object:
    """Creates an Empty parented to a Bone whose REST matrix sits upright
    (identity rotation relative to HeroRig) at local_world_pos in armature space!"""
    anc = bpy.data.objects.new(name, None)
    link_obj(anc)
    bpy.context.view_layer.update()
    bone = arm_obj.data.bones[bone_name]
    # Blender bone-parenting transform places child origin at bone TAIL with bone's rotation matrix
    b_tail_mat = Matrix.Translation(bone.tail_local) @ bone.matrix_local.to_3x3().to_4x4()
    anc.parent = arm_obj
    anc.parent_type = "BONE"
    anc.parent_bone = bone_name
    anc.matrix_parent_inverse = (b_tail_mat).inverted()
    anc.location = local_world_pos
    anc.rotation_euler = (0.0, 0.0, 0.0)
    anc.scale = (1.0, 1.0, 1.0)
    bpy.context.view_layer.update()
    return anc


def build_stylized_head(parent_anchor: bpy.types.Object, mats: dict[str, bpy.types.Material]) -> dict[str, bpy.types.Object]:
    """Builds a charming chunky stylized cartoon head in upright armature space
    (+Y = front face toward TV, +Z = up, +X = hero's right)."""
    frefs: dict[str, bpy.types.Object] = {}
    m_skin = mats["skin"]
    m_hair = mats["hair"]
    m_white = mats["white"]
    m_iris = mats["iris"]
    m_catch = mats["catch"]
    m_blush = mats["blush"]
    m_ink = mats["ink"]
    m_teeth = mats["teeth"]
    m_tongue = mats["tongue"]

    # Sculpted Head base — tapered jawline, soft plump cheeks, rounded cranium
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=28, radius=0.165)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        z_norm = z / 0.165
        if z_norm < 0:
            taper = 1.0 + 0.12 * (1.0 - abs(z_norm)) - 0.24 * (abs(z_norm) ** 1.7)
            v.co.x *= taper * 1.03
            if y > 0:
                v.co.y += 0.018 * (abs(z_norm) ** 1.4) * (1.0 - min(1.0, abs(x) / 0.14))
            v.co.z *= 0.96
        else:
            v.co.x *= 1.04
            v.co.z *= 1.08
            v.co.y *= 1.02
        cheek_band = math.exp(-((z_norm + 0.18) ** 2) * 8.0)
        if y > -0.02:
            v.co.x *= 1.0 + 0.075 * cheek_band
            v.co.y += 0.014 * cheek_band * (1.0 - min(1.0, abs(x) / 0.18))
    head_mesh = bpy.data.meshes.new("HeroHead")
    bm.to_mesh(head_mesh)
    bm.free()
    head_obj = bpy.data.objects.new("HeroHead", head_mesh)
    head_obj.location = (0, 0, 0.155)
    head_obj.data.materials.append(m_skin)
    set_smooth(head_obj, True)
    link_obj(head_obj)
    head_obj.parent = parent_anchor
    frefs["HeroHead"] = head_obj

    # Ears with inner shade recess
    for side_lbl, sx in (("L", -1.0), ("R", 1.0)):
        make_sphere(f"HeroEar{side_lbl}", 0.036, (sx * 0.168, -0.01, -0.005), m_skin, segs=14, rings=10, scale=(0.52, 0.86, 1.05), rot=(0.0, 0.0, sx * -0.18), parent=head_obj)
        make_sphere(f"HeroEarIn{side_lbl}", 0.020, (sx * 0.175, 0.002, -0.006), mats["skin_shade"], segs=10, rings=8, scale=(0.35, 0.65, 0.82), rot=(0.0, 0.0, sx * -0.18), parent=head_obj)

    # Charming rounded button nose
    make_sphere("HeroNose", 0.025, (0.0, 0.178, -0.018), mats["skin_nose"], segs=14, rings=10, scale=(1.08, 0.88, 0.82), parent=head_obj)

    # Soft cheek blush discs flush on cheekbones
    for side_lbl, sx in (("L", -1.0), ("R", 1.0)):
        make_sphere(f"Blush{side_lbl}", 0.030, (sx * 0.098, 0.146, -0.036), m_blush, segs=14, rings=8, scale=(1.28, 0.22, 0.68), rot=(0.15, 0.0, sx * -0.45), parent=head_obj)

    # Rotatable stylized 3D eyes + dark espresso iris + dual catchlights + hinged curved eyelids
    for side_lbl, sx in (("L", -1.0), ("R", 1.0)):
        eye_piv = bpy.data.objects.new(f"EyePivot{side_lbl}", None)
        eye_piv.location = (sx * 0.056, 0.144, 0.024)
        link_obj(eye_piv)
        eye_piv.parent = head_obj
        frefs[f"EyePivot{side_lbl}"] = eye_piv

        make_sphere(f"EyeWhite{side_lbl}", 0.038, (0, 0, 0), m_white, segs=18, rings=12, scale=(0.96, 0.82, 1.08), parent=eye_piv)
        make_sphere(f"EyeIris{side_lbl}", 0.023, (0, 0.026, 0.0), m_iris, segs=16, rings=10, scale=(0.94, 0.42, 1.08), parent=eye_piv)
        make_sphere(f"EyeCatchA{side_lbl}", 0.0090, (0.007, 0.034, 0.009), m_catch, segs=10, rings=8, parent=eye_piv)
        make_sphere(f"EyeCatchB{side_lbl}", 0.0046, (-0.006, 0.034, -0.007), m_catch, segs=8, rings=6, parent=eye_piv)

        # Curved hemisphere upper eyelid (pivots around eyeball center!)
        lid_top = bpy.data.objects.new(f"LidTop{side_lbl}", None)
        lid_top.location = (sx * 0.056, 0.144, 0.024)
        link_obj(lid_top)
        lid_top.parent = head_obj
        bm_l = bmesh.new()
        bmesh.ops.create_uvsphere(bm_l, u_segments=18, v_segments=12, radius=0.044)
        to_del = [v for v in bm_l.verts if v.co.z < -0.002]
        bmesh.ops.delete(bm_l, geom=to_del, context="VERTS")
        bmesh.ops.scale(bm_l, vec=(1.00, 0.88, 1.10), verts=bm_l.verts)
        lid_mesh = bpy.data.meshes.new(f"LidTopMesh{side_lbl}")
        bm_l.to_mesh(lid_mesh)
        bm_l.free()
        lid_obj = bpy.data.objects.new(f"LidTopSkin{side_lbl}", lid_mesh)
        lid_obj.data.materials.append(m_skin)
        set_smooth(lid_obj, True)
        link_obj(lid_obj)
        lid_obj.parent = lid_top
        frefs[f"LidTop{side_lbl}"] = lid_top

        brow_pts = [(sx * -0.030, 0.0, -0.004), (sx * 0.0, 0.007, 0.009), (sx * 0.030, -0.004, -0.002)]
        if sx < 0:
            brow_pts = list(reversed(brow_pts))
        brow = make_tube_from_points(f"Brow{side_lbl}", brow_pts, [0.0075, 0.012, 0.007], m_hair, segs=10, parent=head_obj)
        brow.location = (sx * 0.056, 0.168, 0.080)
        frefs[f"Brow{side_lbl}"] = brow

    # 4 Switchable 3D Mouth Meshes (clearly proud of chin/cheek surface!)
    m_base = bpy.data.objects.new("MouthGroup", None)
    m_base.location = (0.0, 0.166, -0.070)
    link_obj(m_base)
    m_base.parent = head_obj

    mb = make_tube_from_points(
        "MouthBored",
        [(-0.044, -0.008, -0.006), (-0.016, 0.008, 0.002), (0.016, 0.008, 0.002), (0.044, -0.008, -0.006)],
        [0.0065, 0.0085, 0.0085, 0.0065],
        m_ink, segs=10, parent=m_base
    )
    ms_o = make_sphere("MouthSigh", 0.026, (0, 0.006, -0.002), m_ink, segs=14, rings=10, scale=(0.86, 0.50, 1.15), parent=m_base)
    make_sphere("MouthSighIn", 0.017, (0, 0.012, -0.005), m_tongue, segs=10, rings=8, scale=(0.88, 0.45, 0.90), parent=ms_o)
    ms_k = make_tube_from_points(
        "MouthSmirk",
        [(-0.036, -0.006, -0.004), (-0.004, 0.010, -0.005), (0.030, 0.006, 0.008), (0.052, -0.006, 0.022)],
        [0.0065, 0.0085, 0.009, 0.0055],
        m_ink, segs=10, parent=m_base
    )
    mg = bpy.data.objects.new("MouthGrin", None)
    link_obj(mg)
    mg.parent = m_base
    make_sphere("MouthGrinCav", 0.052, (0, 0.004, -0.006), m_ink, segs=16, rings=10, scale=(1.18, 0.48, 0.84), parent=mg)
    make_box("TeethGrin", (0.084, 0.024, 0.020), (0, 0.018, 0.014), m_teeth, bevel=0.006, segs=1, parent=mg)
    make_sphere("TongueGrin", 0.032, (0, 0.018, -0.022), m_tongue, segs=12, rings=8, scale=(1.12, 0.48, 0.65), parent=mg)

    frefs["MouthBored"] = mb
    frefs["MouthSigh"] = ms_o
    frefs["MouthSmirk"] = ms_k
    frefs["MouthGrin"] = mg

    # --- Sculpted Layered Stylized Hair ---
    hair_grp = bpy.data.objects.new("HeroHairGroup", None)
    link_obj(hair_grp)
    hair_grp.parent = head_obj

    bm_h = bmesh.new()
    bmesh.ops.create_uvsphere(bm_h, u_segments=26, v_segments=18, radius=0.180)
    for v in bm_h.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        if y > 0.03 and z < 0.095:
            v.co.y = 0.03 - (0.095 - z) * 0.25
        if z < -0.095 and y > -0.06:
            v.co.z = -0.095
        v.co.x *= 1.05
        v.co.z *= 1.07
        v.co.y *= 1.04
    cap_mesh = bpy.data.meshes.new("HeroHairCap")
    bm_h.to_mesh(cap_mesh)
    bm_h.free()
    cap_obj = bpy.data.objects.new("HeroHairCap", cap_mesh)
    cap_obj.location = (0.0, -0.024, 0.038)
    cap_obj.data.materials.append(m_hair)
    set_smooth(cap_obj, True)
    link_obj(cap_obj)
    cap_obj.parent = hair_grp

    lock_specs = [
        ("HairBangMain", [(-0.04, 0.08, 0.195), (0.02, 0.15, 0.165), (0.09, 0.175, 0.115), (0.145, 0.135, 0.062)], [0.055, 0.052, 0.036, 0.012]),
        ("HairBangMid", [(-0.09, 0.06, 0.185), (-0.06, 0.15, 0.150), (-0.02, 0.182, 0.105), (0.015, 0.172, 0.082)], [0.046, 0.042, 0.028, 0.010]),
        ("HairBangSideL", [(-0.12, 0.04, 0.155), (-0.155, 0.115, 0.110), (-0.162, 0.122, 0.055), (-0.155, 0.095, 0.012)], [0.044, 0.038, 0.026, 0.010]),
        ("HairBangSideR", [(0.11, 0.05, 0.160), (0.155, 0.105, 0.115), (0.168, 0.095, 0.060), (0.160, 0.065, 0.015)], [0.044, 0.038, 0.025, 0.010]),
        ("HairTuftTopA", [(-0.01, -0.02, 0.205), (0.035, 0.015, 0.245), (0.095, 0.055, 0.258), (0.135, 0.082, 0.240)], [0.046, 0.038, 0.024, 0.008]),
        ("HairTuftTopB", [(-0.05, -0.04, 0.202), (-0.085, -0.01, 0.236), (-0.125, 0.015, 0.242)], [0.038, 0.028, 0.009]),
        ("HairBackMid", [(0.0, -0.15, 0.04), (0.0, -0.185, -0.04), (0.0, -0.165, -0.11)], [0.072, 0.058, 0.022]),
        ("HairBackL", [(-0.09, -0.13, 0.03), (-0.115, -0.165, -0.05), (-0.105, -0.145, -0.105)], [0.056, 0.042, 0.016]),
        ("HairBackR", [(0.09, -0.13, 0.03), (0.115, -0.165, -0.05), (0.105, -0.145, -0.105)], [0.056, 0.042, 0.016]),
    ]
    for lname, pts, rads in lock_specs:
        make_tube_from_points(lname, pts, rads, m_hair, segs=12, parent=hair_grp)

    return frefs


def build_hero_rig_and_meshes() -> tuple[bpy.types.Object, dict[str, bpy.types.Object]]:
    refs: dict[str, bpy.types.Object] = {}
    mats = {
        "skin": make_mat("Mat_Skin", "#f4c29a", 0.72),
        "skin_shade": make_mat("Mat_SkinShade", "#d89870", 0.75),
        "skin_nose": make_mat("Mat_SkinNose", "#e9a582", 0.70),
        "hoodie": make_mat("Mat_Hoodie", "#2fb3ec", 0.78),
        "hoodie_dk": make_mat("Mat_HoodieDark", "#0d7db8", 0.80),
        "hoodie_cuff": make_mat("Mat_HoodieCuff", "#095e8f", 0.82),
        "cream": make_mat("Mat_Cream", "#f5ebd6", 0.8),
        "jeans": make_mat("Mat_Jeans", "#2c3a67", 0.85),
        "shoe": make_mat("Mat_Shoe", "#e11d48", 0.65),
        "hair": make_mat("Mat_Hair", "#1d1a30", 0.7),
        "white": make_mat("Mat_EyeWhite", "#ffffff", 0.4),
        "iris": make_mat("Mat_EyeIris", "#241914", 0.3),
        "catch": make_mat("Mat_EyeCatch", "#ffffff", 0.1, "#ffffff", 1.8),
        "blush": make_mat("Mat_Blush", "#f48a8a", 0.9, "#f48a8a", 0.2),
        "ink": make_mat("Mat_InkChar", "#181426", 0.9),
        "teeth": make_mat("Mat_Teeth", "#fefcf5", 0.4),
        "tongue": make_mat("Mat_Tongue", "#f06a78", 0.7),
        "remote": make_mat("Mat_Remote", "#252938", 0.52),
        "btn_red": make_mat("Mat_PowerBtn", "#ef4444", 0.4, "#ef4444", 0.35),
        "btn_white": make_mat("Mat_BtnWhite", "#e2e8f0", 0.55),
        "btn_yel": make_mat("Mat_BtnYel", "#facc15", 0.5),
        "btn_cyan": make_mat("Mat_BtnCyan", "#38bdf8", 0.5),
        "ir": make_mat("Mat_RemoteIr", "#f43f5e", 0.2, "#f43f5e", 1.6),
    }

    # --- Build Armature (`HeroRig`) ---
    arm_data = bpy.data.armatures.new("HeroRigData")
    arm_obj = bpy.data.objects.new("HeroRig", arm_data)
    arm_obj.location = (-0.28, -1.52, 0.0)
    link_obj(arm_obj)
    refs["HeroRig"] = arm_obj

    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones

    def add_bone(name: str, head: tuple[float, float, float], tail: tuple[float, float, float], parent_name: str | None = None, connected: bool = False):
        b = eb.new(name)
        b.head = head
        b.tail = tail
        b.roll = 0.0
        if parent_name:
            b.parent = eb[parent_name]
            b.use_connect = connected
        return b

    # Spine & head chain (hero sits on couch at seat Z=0.44, pelvis Z=0.50, facing +Y)
    add_bone("Root", (0, 0, 0.0), (0, 0, 0.2))
    add_bone("Pelvis", (0, 0, 0.50), (0, 0, 0.63), "Root")
    add_bone("Spine", (0, 0, 0.63), (0, 0, 0.78), "Pelvis", True)
    add_bone("Chest", (0, 0, 0.78), (0, 0, 0.96), "Spine", True)
    add_bone("Neck", (0, 0, 0.96), (0, 0, 1.05), "Chest", True)
    add_bone("Head", (0, 0, 1.05), (0, 0, 1.38), "Neck", True)

    # Left arm (-X)
    add_bone("ShoulderL", (-0.07, 0, 0.90), (-0.18, 0, 0.90), "Chest")
    add_bone("UpperArmL", (-0.18, 0, 0.90), (-0.39, 0.02, 0.90), "ShoulderL", True)
    add_bone("ForearmL", (-0.39, 0.02, 0.90), (-0.59, 0.04, 0.90), "UpperArmL", True)
    add_bone("HandL", (-0.59, 0.04, 0.90), (-0.69, 0.04, 0.90), "ForearmL", True)

    # Right arm (+X, holds remote!)
    add_bone("ShoulderR", (0.07, 0, 0.90), (0.18, 0, 0.90), "Chest")
    add_bone("UpperArmR", (0.18, 0, 0.90), (0.39, 0.02, 0.90), "ShoulderR", True)
    add_bone("ForearmR", (0.39, 0.02, 0.90), (0.59, 0.04, 0.90), "UpperArmR", True)
    add_bone("HandR", (0.59, 0.04, 0.90), (0.69, 0.04, 0.90), "ForearmR", True)

    # Articulated 2-bone right thumb rooted inside HandR palm!
    add_bone("Thumb1", (0.628, 0.072, 0.922), (0.656, 0.095, 0.935), "HandR")
    add_bone("Thumb2", (0.656, 0.095, 0.935), (0.684, 0.112, 0.925), "Thumb1", True)

    bpy.ops.object.mode_set(mode="OBJECT")

    # --- Build SINGLE CONTINUOUS SMOOTH-SKINNED Hoodie Torso + Both Sleeves (ARMATURE LOCAL SPACE!) ---
    bm = bmesh.new()
    torso_levels = [
        (0.49, 0.195, 0.140),
        (0.57, 0.210, 0.150),
        (0.68, 0.205, 0.148),
        (0.79, 0.215, 0.152),
        (0.90, 0.208, 0.146),
        (0.955, 0.160, 0.120),
        (0.99, 0.095, 0.088),
    ]
    segs_t = 20
    t_rings = []
    for z, rx, ry in torso_levels:
        ring = []
        for s in range(segs_t):
            ang = 2.0 * math.pi * s / segs_t
            ring.append(bm.verts.new((math.cos(ang) * rx, math.sin(ang) * ry, z)))
        t_rings.append(ring)
    for i in range(len(t_rings) - 1):
        r0, r1 = t_rings[i], t_rings[i + 1]
        for s in range(segs_t):
            sn = (s + 1) % segs_t
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
    bm.faces.new(list(reversed(t_rings[0])))
    bm.faces.new(t_rings[-1])

    def add_arm_tube(sx: float):
        pts = [
            (sx * 0.13, 0.0, 0.90),
            (sx * 0.19, 0.005, 0.90),
            (sx * 0.28, 0.012, 0.90),
            (sx * 0.36, 0.018, 0.90),
            (sx * 0.39, 0.020, 0.90),
            (sx * 0.42, 0.022, 0.90),
            (sx * 0.50, 0.032, 0.90),
            (sx * 0.575, 0.039, 0.90),
            (sx * 0.605, 0.041, 0.90),
        ]
        rads = [0.082, 0.076, 0.068, 0.062, 0.060, 0.060, 0.056, 0.050, 0.044]
        rings = []
        segs = 14
        prev_up = Vector((0, 0, 1))
        for i, p in enumerate(pts):
            pv = Vector(p)
            tan = (Vector(pts[min(len(pts) - 1, i + 1)]) - Vector(pts[max(0, i - 1)])).normalized()
            side = tan.cross(prev_up).normalized()
            up = side.cross(tan).normalized()
            prev_up = up
            r = rads[i]
            ring = []
            for s in range(segs):
                ang = 2.0 * math.pi * s / segs
                ring.append(bm.verts.new(pv + (side * math.cos(ang) + up * math.sin(ang)) * r))
            rings.append(ring)
        for i in range(len(rings) - 1):
            r0, r1 = rings[i], rings[i + 1]
            for s in range(segs):
                sn = (s + 1) % segs
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

    add_arm_tube(-1.0)
    add_arm_tube(1.0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    body_mesh = bpy.data.meshes.new("HeroBody")
    bm.to_mesh(body_mesh)
    bm.free()
    body_obj = bpy.data.objects.new("HeroBody", body_mesh)
    body_obj.data.materials.append(mats["hoodie"])
    set_smooth(body_obj, True)
    link_obj(body_obj)

    assign_smooth_weights_local(body_obj, arm_obj, [
        ("Pelvis", 0.22, 1.0),
        ("Spine", 0.20, 1.0),
        ("Chest", 0.24, 1.15),
        ("UpperArmL", 0.14, 1.2),
        ("ForearmL", 0.14, 1.25),
        ("UpperArmR", 0.14, 1.2),
        ("ForearmR", 0.14, 1.25),
    ])

    # Upright bone anchors (ZERO 90-degree Bone tilt!)
    chest_anchor = make_upright_bone_anchor("ChestAnchor", arm_obj, "Chest", (0.0, 0.0, 0.78))
    make_pillow_mesh("HoodiePocket", (0.24, 0.06, 0.13), (0.0, 0.142, -0.09), mats["hoodie_dk"], power=0.60, parent=chest_anchor)
    make_sphere("HoodieHoodBack", 0.155, (0.0, -0.125, 0.19), mats["hoodie_dk"], segs=20, rings=12, scale=(1.22, 0.72, 0.62), rot=(0.35, 0, 0), parent=chest_anchor)
    make_cyl("HoodieCollar", 0.106, 0.096, 0.055, (0.0, 0.0, 0.195), mats["hoodie_dk"], segs=24, parent=chest_anchor)
    make_cyl("DrawstringL", 0.008, 0.008, 0.15, (-0.048, 0.145, 0.075), mats["cream"], segs=8, rot=(-0.18, 0.06, 0), parent=chest_anchor)
    make_cyl("DrawstringR", 0.008, 0.008, 0.14, (0.048, 0.145, 0.080), mats["cream"], segs=8, rot=(-0.18, -0.06, 0), parent=chest_anchor)
    make_sphere("AgletL", 0.012, (-0.054, 0.158, 0.005), mats["cream"], segs=8, rings=6, parent=chest_anchor)
    make_sphere("AgletR", 0.012, (0.054, 0.158, 0.015), mats["cream"], segs=8, rings=6, parent=chest_anchor)

    neck_anchor = make_upright_bone_anchor("NeckAnchor", arm_obj, "Neck", (0.0, 0.0, 0.96))
    make_cyl("HeroNeck", 0.064, 0.058, 0.13, (0, 0, 0.045), mats["skin_shade"], segs=16, parent=neck_anchor)

    head_anchor = make_upright_bone_anchor("HeadAnchor", arm_obj, "Head", (0.0, 0.0, 1.05))
    head_refs = build_stylized_head(head_anchor, mats)
    refs.update(head_refs)

    # Seated legs (dark indigo joggers + sneakers resting cleanly on couch/floor!)
    leg_grp = bpy.data.objects.new("HeroLegs", None)
    leg_grp.location = arm_obj.location
    link_obj(leg_grp)
    for side_lbl, sx in (("L", -1.0), ("R", 1.0)):
        make_tube_from_points(
            f"HeroPants_{side_lbl}",
            [(sx * 0.105, 0.02, 0.51), (sx * 0.125, 0.24, 0.49), (sx * 0.135, 0.44, 0.47), (sx * 0.140, 0.48, 0.27), (sx * 0.140, 0.49, 0.09)],
            [0.096, 0.090, 0.082, 0.068, 0.058],
            mats["jeans"], segs=14, parent=leg_grp
        )
        make_box(f"HeroShoes_{side_lbl}", (0.115, 0.20, 0.09), (sx * 0.140, 0.54, 0.05), mats["shoe"], bevel=0.032, segs=2, parent=leg_grp)
        make_box(f"HeroSole_{side_lbl}", (0.120, 0.205, 0.026), (sx * 0.140, 0.54, 0.014), mats["cream"], bevel=0.008, segs=1, parent=leg_grp)

    # Left Hand (upright anchor at HandL wrist!)
    hand_l_anc = make_upright_bone_anchor("HandLAnchor", arm_obj, "HandL", (-0.59, 0.04, 0.90))
    make_cyl("HeroCuffL", 0.052, 0.048, 0.038, (0.0, 0.0, 0.0), mats["hoodie_cuff"], segs=14, rot=(0, math.pi / 2, 0), parent=hand_l_anc)
    make_sphere("HeroHandL", 0.052, (-0.045, 0.0, 0.0), mats["skin"], segs=14, rings=10, scale=(1.05, 0.90, 0.72), parent=hand_l_anc)
    make_sphere("HeroHandLThumb", 0.026, (-0.022, 0.030, 0.022), mats["skin"], segs=10, rings=8, scale=(1.15, 0.78, 0.75), parent=hand_l_anc)

    # Right Hand + Chunky Retro Remote + Smooth-Skinned 2-Bone Thumb!
    hand_r_anc = make_upright_bone_anchor("HandRAnchor", arm_obj, "HandR", (0.59, 0.04, 0.90))
    refs["HandRAnchor"] = hand_r_anc

    make_cyl("HeroCuffR", 0.052, 0.048, 0.038, (0.0, 0.0, 0.0), mats["hoodie_cuff"], segs=14, rot=(0, math.pi / 2, 0), parent=hand_r_anc)
    make_box("HeroHandRPalm", (0.088, 0.082, 0.056), (0.048, 0.008, 0.002), mats["skin"], bevel=0.024, segs=3, parent=hand_r_anc)
    # 4 smooth curled fingers hugging the far edge of the remote
    for fi, fx in enumerate((0.032, 0.056, 0.078, 0.098)):
        make_sphere(f"HeroHandRFinger{fi}", 0.016, (fx, 0.046, 0.038), mats["skin"], segs=10, rings=8, scale=(0.82, 1.10, 0.85), parent=hand_r_anc)

    # Chunky Retro TV Remote sitting solidly in HandR palm facing UP (+Z) and slightly forward (+Y)!
    rem = bpy.data.objects.new("RemoteGroup", None)
    rem.location = (0.068, 0.036, 0.036)
    rem.rotation_euler = (0.0, 0.0, 0.0)
    link_obj(rem)
    rem.parent = hand_r_anc
    refs["RemoteGroup"] = rem

    make_box("RemoteBody", (0.076, 0.195, 0.034), (0, 0.04, 0), mats["remote"], bevel=0.012, segs=2, parent=rem)
    pbtn = make_cyl("PowerBtn", 0.022, 0.020, 0.018, (0, 0.095, 0.022), mats["btn_red"], segs=18, parent=rem)
    refs["PowerBtn"] = pbtn
    make_box("RemoteBtn1", (0.022, 0.018, 0.012), (-0.016, 0.050, 0.020), mats["btn_white"], bevel=0.004, segs=1, parent=rem)
    make_box("RemoteBtn2", (0.022, 0.018, 0.012), (0.016, 0.050, 0.020), mats["btn_yel"], bevel=0.004, segs=1, parent=rem)
    make_box("RemoteBtn3", (0.022, 0.018, 0.012), (-0.016, 0.016, 0.020), mats["btn_cyan"], bevel=0.004, segs=1, parent=rem)
    make_box("RemoteBtn4", (0.022, 0.018, 0.012), (0.016, 0.016, 0.020), mats["btn_white"], bevel=0.004, segs=1, parent=rem)
    make_box("RemoteBtn5", (0.046, 0.018, 0.012), (0.0, -0.020, 0.020), mats["btn_white"], bevel=0.004, segs=1, parent=rem)
    refs["RemoteIr"] = make_sphere("RemoteIr", 0.014, (0, 0.142, 0.0), mats["ir"], segs=12, rings=8, parent=rem)

    # Continuous Smooth-Skinned 2-Bone Right Thumb (arches cleanly ABOVE buttons onto PowerBtn!)
    thumb_pts = [
        (0.620, 0.050, 0.940),
        (0.630, 0.082, 0.968),
        (0.642, 0.114, 0.988),
        (0.652, 0.144, 0.992),
        (0.658, 0.168, 0.984),
    ]
    thumb_obj = make_tube_from_points("HeroHandRThumb", thumb_pts, [0.021, 0.019, 0.018, 0.016, 0.014], mats["skin"], segs=14)
    assign_smooth_weights_local(thumb_obj, arm_obj, [
        ("HandR", 0.04, 0.75),
        ("Thumb1", 0.045, 1.3),
        ("Thumb2", 0.042, 1.35),
    ])

    # Sanity-check upright anchors inside Blender!
    bpy.context.view_layer.update()
    for aname in ("ChestAnchor", "HeadAnchor", "HandRAnchor"):
        a = bpy.data.objects[aname]
        up_vec = a.matrix_world.to_3x3() @ Vector((0, 0, 1))
        fwd_vec = a.matrix_world.to_3x3() @ Vector((0, 1, 0))
        print(f"ANCHOR {aname}: pos={tuple(round(x,3) for x in a.matrix_world.translation)} up={tuple(round(x,2) for x in up_vec)} fwd={tuple(round(x,2) for x in fwd_vec)}")
        assert up_vec.z > 0.98 and fwd_vec.y > 0.98, f"{aname} is NOT upright! up={up_vec} fwd={fwd_vec}"

    return arm_obj, refs


# ---------------------------------------------------------------------------
# 3. 6-Shot Film Animation + Camera Empties (7.60s @ 30fps = 228 frames)
# ---------------------------------------------------------------------------
def set_bone_rot(pb: bpy.types.PoseBone, deg_xyz: tuple[float, float, float], frame: float) -> None:
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = tuple(math.radians(a) for a in deg_xyz)
    pb.keyframe_insert(data_path="rotation_euler", frame=frame)


def set_bone_loc(pb: bpy.types.PoseBone, xyz: tuple[float, float, float], frame: float) -> None:
    pb.location = xyz
    pb.keyframe_insert(data_path="location", frame=frame)


def key_obj_loc(obj: bpy.types.Object, xyz: tuple[float, float, float], frame: float, interp: str = "BEZIER") -> None:
    obj.location = xyz
    obj.keyframe_insert(data_path="location", frame=frame)
    if obj.animation_data and obj.animation_data.action:
        set_key_interp(obj.animation_data.action, "location", frame, interp)


def key_obj_rot(obj: bpy.types.Object, deg_xyz: tuple[float, float, float], frame: float, interp: str = "BEZIER") -> None:
    obj.rotation_euler = tuple(math.radians(a) for a in deg_xyz)
    obj.keyframe_insert(data_path="rotation_euler", frame=frame)
    if obj.animation_data and obj.animation_data.action:
        set_key_interp(obj.animation_data.action, "rotation_euler", frame, interp)


def key_obj_scale(obj: bpy.types.Object, sxyz: tuple[float, float, float], frame: float, interp: str = "CONSTANT") -> None:
    obj.scale = sxyz
    obj.keyframe_insert(data_path="scale", frame=frame)
    if obj.animation_data and obj.animation_data.action:
        set_key_interp(obj.animation_data.action, "scale", frame, interp)


def set_mouth(refs: dict[str, bpy.types.Object], active: str, frame: float) -> None:
    for mname in ("MouthBored", "MouthSigh", "MouthSmirk", "MouthGrin"):
        s = (1.0, 1.0, 1.0) if mname == active else (0.001, 0.001, 0.001)
        key_obj_scale(refs[mname], s, frame, "CONSTANT")


def build_animation(arm_obj: bpy.types.Object, refs: dict[str, bpy.types.Object]) -> None:
    pb = arm_obj.pose.bones

    cam_pos = bpy.data.objects.new("IntroCamPos", None)
    cam_tgt = bpy.data.objects.new("IntroCamTgt", None)
    link_obj(cam_pos)
    link_obj(cam_tgt)

    def shot_cam(f_start: int, p_start: tuple[float, float, float], t_start: tuple[float, float, float],
                 f_end: int, p_end: tuple[float, float, float], t_end: tuple[float, float, float]):
        key_obj_loc(cam_pos, p_start, f_start, "LINEAR")
        key_obj_loc(cam_tgt, t_start, f_start, "LINEAR")
        key_obj_loc(cam_pos, p_end, f_end - 1, "CONSTANT")
        key_obj_loc(cam_tgt, t_end, f_end - 1, "CONSTANT")

    # Shot 1 (f0..f42): Wide 3/4 Establishing Shot showing hero on couch + dead CRT TV!
    shot_cam(0, (1.65, -2.55, 1.56), (-0.18, 0.45, 0.96),
             42, (1.42, -2.42, 1.48), (-0.16, 0.60, 0.98))

    # Shot 2 (f42..f70): REVERSE SHOT — TV's POV tight 3/4 Face Close-Up (shows collar, shoulders & remote!)
    shot_cam(42, (0.34, -0.18, 1.24), (-0.28, -1.52, 1.08),
             70, (0.28, -0.32, 1.22), (-0.26, -1.52, 1.10))

    # Shot 3 (f70..f94): Extreme 3D Hand + Remote Close-Up (dynamically locked to RemoteGroup in Three.js!)
    shot_cam(70, (0.24, -0.78, 1.38), (0.04, -1.16, 0.96),
             94, (0.22, -0.82, 1.35), (0.04, -1.16, 0.96))

    # Shot 4 (f94..f162): Tight CRT Close-Up
    shot_cam(94, (0.04, -0.28, 1.17), (-0.02, 1.42, 1.15),
             162, (0.01, -0.14, 1.16), (-0.03, 1.42, 1.16))

    # Shot 5 (f162..f196): TV-POV Medium Reaction Shot (hero jumps upright with full hoodie & grin!)
    shot_cam(162, (0.48, -0.02, 1.24), (-0.26, -1.50, 1.04),
             196, (0.42, -0.16, 1.22), (-0.26, -1.50, 1.08))

    # Shot 6 (f196..f228): Over-the-Shoulder Zoom-Through into glowing TV SLOP CRT!
    shot_cam(196, (0.28, -2.36, 1.46), (-0.08, 1.42, 1.15),
             TOTAL_FRAMES + 1, (-0.10, 1.02, 1.16), (-0.11, 1.48, 1.16))

    for f, breathe in ((0, 0.0), (22, -2.0), (42, -0.8)):
        set_bone_loc(pb["Pelvis"], (0, 0, -0.02), f)
        set_bone_rot(pb["Spine"], (-12 + breathe, 0, -2), f)
        set_bone_rot(pb["Chest"], (-8, 0, -2), f)
        set_bone_rot(pb["Neck"], (-4, 0, 0), f)
        set_bone_rot(pb["Head"], (12, 4, -5), f)
        set_bone_rot(pb["UpperArmL"], (0, -24, -64), f)
        set_bone_rot(pb["ForearmL"], (0, -32, 0), f)
        set_bone_rot(pb["HandL"], (0, 0, 0), f)
        set_bone_rot(pb["UpperArmR"], (0, 28, 60), f)
        set_bone_rot(pb["ForearmR"], (0, 48, -12), f)
        set_bone_rot(pb["HandR"], (0, 0, 0), f)
        set_bone_rot(pb["Thumb1"], (0, 0, 0), f)
        set_bone_rot(pb["Thumb2"], (0, 0, 0), f)

    set_mouth(refs, "MouthBored", 0)
    set_mouth(refs, "MouthSigh", 46)
    set_mouth(refs, "MouthSmirk", 58)
    set_mouth(refs, "MouthGrin", 162)
    set_mouth(refs, "MouthGrin", TOTAL_FRAMES)

    # Sleepy eyelids & blinking (positive X lifts upper lid UP/OPEN, negative tilts DOWN/CLOSED!)
    for f, deg in ((0, -18), (18, -18), (22, -82), (26, -18), (44, -22), (49, -68), (56, 26), (160, 26), (166, 52), (TOTAL_FRAMES, 48)):
        key_obj_rot(refs["LidTopL"], (deg, 0, 0), f)
        key_obj_rot(refs["LidTopR"], (deg, 0, 0), f)

    # Eyebrows (keep Y=0.168 so brows sit cleanly proud of forehead!)
    for f, lrot, rrot, lz, rz in (
        (0, (0, 0, 0), (0, 0, 0), 0.074, 0.074),
        (46, (0, 12, 0), (0, -12, 0), 0.070, 0.070),
        (58, (0, -12, 0), (0, 10, 0), 0.088, 0.074),
        (162, (0, -10, 0), (0, 10, 0), 0.094, 0.094),
        (TOTAL_FRAMES, (0, -8, 0), (0, 8, 0), 0.092, 0.092),
    ):
        key_obj_rot(refs["BrowL"], lrot, f)
        key_obj_rot(refs["BrowR"], rrot, f)
        key_obj_loc(refs["BrowL"], (-0.056, 0.168, lz), f)
        key_obj_loc(refs["BrowR"], (0.056, 0.168, rz), f)

    # Eye pupils tracking
    for f, erot in ((0, (0, 0, 0)), (48, (-6, 0, 0)), (56, (-14, 0, -18)), (70, (-12, 0, -14)), (162, (4, 0, 0)), (TOTAL_FRAMES, (2, 0, 0))):
        key_obj_rot(refs["EyePivotL"], erot, f)
        key_obj_rot(refs["EyePivotR"], erot, f)

    # Shot 2B -> Shot 3 (f56..f94): Left arm stays relaxed down on lap; right arm lifts remote cleanly forward!
    set_bone_rot(pb["Spine"], (-4, 0, 2), 64)
    set_bone_rot(pb["Chest"], (-2, 0, 4), 64)
    set_bone_rot(pb["Head"], (2, -4, -6), 64)
    set_bone_rot(pb["UpperArmL"], (0, -24, -64), 68)
    set_bone_rot(pb["ForearmL"], (0, -34, 0), 68)
    set_bone_rot(pb["UpperArmR"], (0, 58, 36), 68)
    set_bone_rot(pb["ForearmR"], (0, 44, -22), 68)
    set_bone_rot(pb["HandR"], (0, 0, 0), 68)

    set_bone_rot(pb["UpperArmL"], (0, -24, -64), 94)
    set_bone_rot(pb["ForearmL"], (0, -34, 0), 94)
    set_bone_rot(pb["UpperArmR"], (0, 58, 36), 94)
    set_bone_rot(pb["ForearmR"], (0, 44, -22), 94)
    set_bone_rot(pb["HandR"], (0, 0, 0), 94)

    # Thumb press animation: lift -> SMASH red PowerBtn at f76 -> release!
    set_bone_rot(pb["Thumb1"], (10, 0, 0), 70)
    set_bone_rot(pb["Thumb2"], (8, 0, 0), 70)
    set_bone_rot(pb["Thumb1"], (18, 0, 0), 74)
    set_bone_rot(pb["Thumb2"], (12, 0, 0), 74)
    set_bone_rot(pb["Thumb1"], (-14, 0, 0), 76)
    set_bone_rot(pb["Thumb2"], (-16, 0, 0), 76)
    set_bone_rot(pb["Thumb1"], (-10, 0, 0), 82)
    set_bone_rot(pb["Thumb2"], (-10, 0, 0), 82)
    set_bone_rot(pb["Thumb1"], (4, 0, 0), 92)
    set_bone_rot(pb["Thumb2"], (4, 0, 0), 92)

    key_obj_loc(refs["PowerBtn"], (0, 0.095, 0.022), 74, "LINEAR")
    key_obj_loc(refs["PowerBtn"], (0, 0.095, 0.012), 76, "LINEAR")
    key_obj_loc(refs["PowerBtn"], (0, 0.095, 0.022), 84, "LINEAR")
    key_obj_loc(refs["PowerBtn"], (0, 0.095, 0.022), TOTAL_FRAMES, "LINEAR")

    # Shot 5 & Shot 6 (f162..f228): Spring upright off cushion with HUGE grin & natural bent-elbow cheer!
    set_bone_loc(pb["Pelvis"], (0, 0, 0.00), 158)
    set_bone_loc(pb["Pelvis"], (0, 0.05, 0.080), 170)
    set_bone_loc(pb["Pelvis"], (0, 0.04, 0.038), 182)
    set_bone_loc(pb["Pelvis"], (0, 0.04, 0.052), TOTAL_FRAMES)

    set_bone_rot(pb["Spine"], (-2, 0, 2), 170)
    set_bone_rot(pb["Chest"], (-2, 0, 3), 170)
    set_bone_rot(pb["Head"], (4, -3, 5), 170)
    set_bone_rot(pb["Head"], (2, 3, -2), 205)

    # Positive/negative local Z bends arms FORWARD/UP relative to body; elbows tuck forward!
    set_bone_rot(pb["UpperArmL"], (24, -46, -24), 170)
    set_bone_rot(pb["ForearmL"], (18, -24, 28), 170)
    set_bone_rot(pb["UpperArmR"], (-24, 48, 22), 170)
    set_bone_rot(pb["ForearmR"], (-16, 28, -24), 170)

    set_bone_rot(pb["UpperArmL"], (28, -50, -18), 192)
    set_bone_rot(pb["UpperArmR"], (-28, 52, 16), 192)
    set_bone_rot(pb["UpperArmL"], (24, -46, -24), TOTAL_FRAMES)
    set_bone_rot(pb["UpperArmR"], (-24, 48, 22), TOTAL_FRAMES)

    # --- TV Hardware Animations ---
    ch_frames = [122, 128, 135, 141, 148, 154, 161]
    key_obj_rot(refs["VhfDial"], (90, 0, 0), 0, "CONSTANT")
    for idx, cf in enumerate(ch_frames):
        key_obj_rot(refs["VhfDial"], (90, 0, idx * 30.0), cf, "CONSTANT")
    key_obj_rot(refs["VhfDial"], (90, 0, len(ch_frames) * 30.0), TOTAL_FRAMES, "CONSTANT")

    key_obj_rot(refs["AntL"], (0, -33, 0), 90)
    key_obj_rot(refs["AntR"], (0, 35, 0), 90)
    key_obj_rot(refs["AntL"], (0, -45, 8), 96)
    key_obj_rot(refs["AntR"], (0, 48, -6), 96)
    key_obj_rot(refs["AntL"], (0, -26, -5), 104)
    key_obj_rot(refs["AntR"], (0, 28, 4), 104)
    key_obj_rot(refs["AntL"], (0, -33, 0), 118)
    key_obj_rot(refs["AntR"], (0, 35, 0), 118)
    key_obj_rot(refs["AntL"], (0, -33, 0), TOTAL_FRAMES)
    key_obj_rot(refs["AntR"], (0, 35, 0), TOTAL_FRAMES)


def export_glb() -> None:
    OUT_GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT_GLB),
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_skins=True,
        export_all_influences=False,
        export_animations=True,
        export_nla_strips=False,
        export_frame_range=True,
        export_frame_step=1,
        export_force_sampling=True,
        export_optimize_animation_size=True,
        export_cameras=False,
        export_lights=False,
    )
    sz = OUT_GLB.stat().st_size
    print(f"EXPORTED_GLB: {OUT_GLB} ({sz / 1024:.1f} KB)")


def main() -> None:
    clear_scene()
    refs = build_room_and_tv()
    arm_obj, hrefs = build_hero_rig_and_meshes()
    refs.update(hrefs)
    build_animation(arm_obj, refs)
    export_glb()


if __name__ == "__main__":
    main()
