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


def _wrap_face_u(face, uv_layer) -> None:
    us = [loop[uv_layer].uv.x for loop in face.loops]
    if max(us) - min(us) > 0.5:
        for loop in face.loops:
            if loop[uv_layer].uv.x < 0.5:
                loop[uv_layer].uv.x += 1.0


def apply_box_uvs(bm: bmesh.types.BMesh, scale_size: tuple[float, float, float] | None = None, fit_uv: bool = False) -> None:
    uv_layer = bm.loops.layers.uv.verify()
    sx, sy, sz = (scale_size if scale_size else (1.0, 1.0, 1.0))
    sx = max(sx, 1e-4)
    sy = max(sy, 1e-4)
    sz = max(sz, 1e-4)
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if ay >= ax and ay >= az:
                if fit_uv:
                    u = (co.x / sx) + 0.5
                    v = (co.z / sz) + 0.5
                    if n.y < 0:
                        u = u
                    else:
                        u = 1.0 - u
                else:
                    u = co.x * 0.55
                    v = co.z * 0.55
            elif az >= ax:
                if fit_uv:
                    u = (co.x / sx) + 0.5
                    v = (co.y / sy) + 0.5
                else:
                    u = co.x * 0.55
                    v = co.y * 0.55
            else:
                if fit_uv:
                    u = (co.y / sy) + 0.5
                    v = (co.z / sz) + 0.5
                else:
                    u = co.y * 0.55
                    v = co.z * 0.55
            loop[uv_layer].uv = (u, v)


def apply_sphere_uvs(bm: bmesh.types.BMesh, radius: float = 1.0) -> None:
    uv_layer = bm.loops.layers.uv.verify()
    r = max(radius, 1e-4)
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            ln = max(co.length, 1e-5)
            u = math.atan2(co.y, co.x) / (2.0 * math.pi) + 0.5
            v = math.asin(max(-1.0, min(1.0, co.z / ln))) / math.pi + 0.5
            loop[uv_layer].uv = (u, v)
        _wrap_face_u(face, uv_layer)


def apply_cyl_uvs(bm: bmesh.types.BMesh, r: float, depth: float) -> None:
    uv_layer = bm.loops.layers.uv.verify()
    rr = max(r, 1e-4)
    dd = max(depth, 1e-4)
    for face in bm.faces:
        if abs(face.normal.z) > 0.72:
            for loop in face.loops:
                co = loop.vert.co
                loop[uv_layer].uv = (co.x / (2.0 * rr) + 0.5, co.y / (2.0 * rr) + 0.5)
        else:
            for loop in face.loops:
                co = loop.vert.co
                u = math.atan2(co.y, co.x) / (2.0 * math.pi) + 0.5
                v = (co.z + dd * 0.5) / dd
                loop[uv_layer].uv = (u, v)
            _wrap_face_u(face, uv_layer)


def make_uv_quad(name: str, w: float, h: float, loc: tuple[float, float, float], mat: bpy.types.Material, face_neg_y: bool = True, rot: tuple[float, float, float] = (0, 0, 0), parent: bpy.types.Object | None = None) -> bpy.types.Object:
    """Single upright quad with exact [0..1]x[0..1] UVs facing -Y (or +Y for back wall)."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    hw, hh = w * 0.5, h * 0.5
    if face_neg_y:
        v0 = bm.verts.new((-hw, 0.0, -hh))
        v1 = bm.verts.new((hw, 0.0, -hh))
        v2 = bm.verts.new((hw, 0.0, hh))
        v3 = bm.verts.new((-hw, 0.0, hh))
    else:
        v0 = bm.verts.new((hw, 0.0, -hh))
        v1 = bm.verts.new((-hw, 0.0, -hh))
        v2 = bm.verts.new((-hw, 0.0, hh))
        v3 = bm.verts.new((hw, 0.0, hh))
    face = bm.faces.new((v0, v1, v2, v3))
    for loop, uv in zip(face.loops, ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))):
        loop[uv_layer].uv = uv
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    set_smooth(obj, False)
    link_obj(obj)
    if parent:
        obj.parent = parent
    return obj


def make_box(name: str, size: tuple[float, float, float], loc: tuple[float, float, float], mat: bpy.types.Material, bevel: float = 0.0, segs: int = 2, rot: tuple[float, float, float] = (0, 0, 0), parent: bpy.types.Object | None = None, fit_uv: bool = False) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel > 0:
        safe_bev = min(bevel, min(size) * 0.25)
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=safe_bev, offset_type="OFFSET", segments=segs, profile=0.5, affect="EDGES", clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uvs(bm, scale_size=size, fit_uv=fit_uv)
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


def make_pillow_mesh(name: str, size: tuple[float, float, float], loc: tuple[float, float, float], mat: bpy.types.Material, power: float = 0.42, segs: int = 28, rings: int = 18, rot: tuple[float, float, float] = (0, 0, 0), parent: bpy.types.Object | None = None, planar_uv: bool = False) -> bpy.types.Object:
    """Velvety-smooth rounded superellipsoid cushion/pocket with clean UVs."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    sx, sy, sz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        v.co.x = math.copysign(abs(x) ** power, x) * sx
        v.co.y = math.copysign(abs(y) ** power, y) * sy
        v.co.z = math.copysign(abs(z) ** power, z) * sz
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if planar_uv:
        uv_layer = bm.loops.layers.uv.verify()
        for face in bm.faces:
            for loop in face.loops:
                co = loop.vert.co
                u = (co.x / max(sx * 2.0, 1e-4)) + 0.5
                v_c = (co.z / max(sz * 2.0, 1e-4)) + 0.5
                if face.normal.y < 0:
                    u = 1.0 - u
                loop[uv_layer].uv = (u, v_c)
    else:
        apply_box_uvs(bm, scale_size=size, fit_uv=False)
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
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_cyl_uvs(bm, max(r1, r2), depth)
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
    apply_sphere_uvs(bm, radius)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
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


def make_tube_from_points(name: str, pts: list[tuple[float, float, float]], radii: list[float] | list[tuple[float, float]], mat: bpy.types.Material, segs: int = 12, closed_caps: bool = True, parent: bpy.types.Object | None = None) -> bpy.types.Object:
    """Builds a smooth lofted tube mesh with arc-length UVs (supports elliptical radii!)."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    rings = []
    arc_s = [0.0]
    n = len(pts)
    for i in range(1, n):
        arc_s.append(arc_s[-1] + (Vector(pts[i]) - Vector(pts[i - 1])).length)
    total_len = max(arc_s[-1], 1e-4)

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
        r_spec = radii[i]
        if isinstance(r_spec, (tuple, list)):
            rx, ry = float(r_spec[0]), float(r_spec[1])
        else:
            rx = ry = float(r_spec)
        ring = []
        for s in range(segs):
            ang = 2.0 * math.pi * s / segs
            v = bm.verts.new(pv + side * (math.cos(ang) * rx) + up * (math.sin(ang) * ry))
            ring.append(v)
        rings.append(ring)

    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        v0, v1 = arc_s[i] / total_len, arc_s[i + 1] / total_len
        for s in range(segs):
            sn = (s + 1) % segs
            u0 = s / segs
            u1 = (s + 1) / segs
            face = bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            for loop, uv in zip(face.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                loop[uv_layer].uv = uv

    if closed_caps:
        f0 = bm.faces.new(list(reversed(rings[0])))
        for s, loop in enumerate(f0.loops):
            ang = 2.0 * math.pi * s / segs
            loop[uv_layer].uv = (0.5 + 0.45 * math.cos(ang), 0.5 + 0.45 * math.sin(ang))
        f1 = bm.faces.new(rings[-1])
        for s, loop in enumerate(f1.loops):
            ang = 2.0 * math.pi * s / segs
            loop[uv_layer].uv = (0.5 + 0.45 * math.cos(ang), 0.5 + 0.45 * math.sin(ang))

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

    m_wall = make_mat("Mat_RoomWall", "#393662", 0.9)
    m_wall_side = make_mat("Mat_RoomWallSide", "#33325a", 0.9)
    m_floor = make_mat("Mat_Floor", "#5d3d2b", 0.85)
    m_plank = make_mat("Mat_FloorTrim", "#382319", 0.85)
    m_trim = make_mat("Mat_Baseboard", "#241f38", 0.8)
    m_dado = make_mat("Mat_DadoRail", "#4a3c63", 0.78)
    m_rug = make_mat("Mat_Rug", "#5c3470", 0.95)
    m_rug_gold = make_mat("Mat_RugGold", "#d9a23b", 0.9)
    m_ceil = make_mat("Mat_Ceiling", "#23223f", 0.95)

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

    # Baseboards, dado rails & ceiling beams
    make_box("RoomBaseBack", (6.4, 0.05, 0.14), (0, 2.28, 0.07), m_trim)
    make_box("RoomBaseFront", (6.4, 0.05, 0.14), (0, -2.78, 0.07), m_trim)
    make_box("RoomDadoFront", (6.4, 0.04, 0.055), (0, -2.78, 1.02), m_dado)
    make_box("RoomBaseLeft", (0.05, 5.2, 0.14), (-3.08, -0.2, 0.07), m_trim)
    make_box("RoomDadoLeft", (0.04, 5.2, 0.055), (-3.08, -0.2, 1.02), m_dado)
    make_box("RoomBaseRight", (0.05, 5.2, 0.14), (3.08, -0.2, 0.07), m_trim)
    for yb in (-1.2, 0.6, 2.1):
        make_box(f"CeilingBeam_{yb}", (6.3, 0.16, 0.14), (0, yb, 3.16), m_trim)

    # Woven Rug (exact upright UVs for comic diamond rug texture)
    make_box("RugMain", (3.2, 2.25, 0.016), (0.0, 0.05, 0.008), m_rug, bevel=0.008, segs=1, fit_uv=True)
    make_box("RugTrimF", (2.82, 0.055, 0.018), (0.0, -0.92, 0.010), m_rug_gold)
    make_box("RugTrimB", (2.82, 0.055, 0.018), (0.0, 1.02, 0.010), m_rug_gold)
    make_box("RugTrimL", (0.055, 1.98, 0.018), (-1.40, 0.05, 0.010), m_rug_gold)
    make_box("RugTrimR", (0.055, 1.98, 0.018), (1.40, 0.05, 0.010), m_rug_gold)

    # Plush Mid-Century Sofa at Y = -1.62 facing +Y (toward TV)
    m_couch = make_mat("Mat_Couch", "#8e4166", 0.88)
    m_couch_dk = make_mat("Mat_CouchDark", "#632b47", 0.9)
    m_wood_dk = make_mat("Mat_WoodDark", "#3f2419", 0.72)
    m_pillow = make_mat("Mat_Pillow", "#efb030", 0.85)
    m_pillow2 = make_mat("Mat_PillowTeal", "#2da8a4", 0.85)

    couch = bpy.data.objects.new("CouchGroup", None)
    couch.location = (0.0, -1.62, 0.0)
    link_obj(couch)
    # Base plinth & wooden legs
    make_box("CouchBase", (2.32, 0.92, 0.18), (0, 0, 0.21), m_couch_dk, bevel=0.035, segs=2, parent=couch)
    for lx in (-1.02, 1.02):
        for ly in (-0.34, 0.34):
            make_cyl(f"CouchLeg_{lx}_{ly}", 0.04, 0.025, 0.14, (lx, ly, 0.07), m_wood_dk, segs=12, parent=couch)
    # 2 plush seat cushions
    make_pillow_mesh("CouchSeatL", (1.04, 0.88, 0.18), (-0.52, 0.04, 0.37), m_couch, power=0.45, parent=couch)
    make_pillow_mesh("CouchSeatR", (1.04, 0.88, 0.18), (0.52, 0.04, 0.37), m_couch, power=0.45, parent=couch)
    # Backrest & back cushions
    make_pillow_mesh("CouchBack", (2.36, 0.24, 0.68), (0, -0.36, 0.60), m_couch_dk, power=0.42, parent=couch)
    make_pillow_mesh("CouchBackCushL", (1.02, 0.22, 0.52), (-0.52, -0.22, 0.65), m_couch, power=0.45, rot=(-0.14, 0, 0), parent=couch)
    make_pillow_mesh("CouchBackCushR", (1.02, 0.22, 0.52), (0.52, -0.22, 0.65), m_couch, power=0.45, rot=(-0.14, 0, 0), parent=couch)
    # Rounded arms
    make_pillow_mesh("CouchArmL", (0.26, 0.92, 0.46), (-1.12, 0.0, 0.50), m_couch, power=0.44, parent=couch)
    make_pillow_mesh("CouchArmR", (0.26, 0.92, 0.46), (1.12, 0.0, 0.50), m_couch, power=0.44, parent=couch)
    # Plump rounded-square throw pillows clear of arms & backrest!
    make_pillow_mesh("PillowMustard", (0.36, 0.14, 0.36), (-0.76, -0.02, 0.62), m_pillow, power=0.38, rot=(-0.18, 0.12, -0.24), parent=couch, planar_uv=True)
    make_pillow_mesh("PillowTeal", (0.36, 0.14, 0.36), (0.76, -0.02, 0.62), m_pillow2, power=0.38, rot=(-0.18, -0.12, 0.24), parent=couch, planar_uv=True)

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
    make_box("TvCabMain", (1.48, 0.60, 0.98), (0, 0, 0.50), m_tv_cab, bevel=0.055, segs=4, parent=tv)
    # Recessed back hump for classic CRT depth
    make_box("TvCabRear", (1.06, 0.32, 0.72), (0, 0.34, 0.48), m_tv_bezel, bevel=0.08, segs=2, parent=tv)
    # Front face surround & recessed screen bezel (facing -Y)
    make_box("TvFaceFrame", (1.36, 0.06, 0.86), (0, -0.295, 0.50), m_tv_bezel, bevel=0.025, segs=2, parent=tv)
    make_box("TvSidePanel", (0.24, 0.05, 0.78), (0.52, -0.315, 0.50), m_tv_trim, bevel=0.012, segs=2, parent=tv, fit_uv=True)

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

    # Back-wall framed comic poster ("CAPTAIN SLOP!") clear of window curtain
    make_box("PosterFrame", (0.60, 0.03, 0.76), (-1.04, 2.28, 2.02), m_trim, bevel=0.008, segs=1, rot=(0, -0.05, 0))
    make_uv_quad("PosterArt", 0.54, 0.70, (-1.04, 2.255, 2.02), make_mat("Mat_PosterArt", "#fcf2d8", 0.85), face_neg_y=True, rot=(0, -0.05, 0))

    # --- Back-wall dressing (behind couch, visible in Reverse Shots 2 & 5!) ---
    make_box("BackPosterFrame", (0.86, 0.035, 0.66), (-0.42, -2.77, 1.56), m_trim, bevel=0.008, segs=1)
    make_uv_quad("BackPosterArt", 0.78, 0.58, (-0.42, -2.742, 1.56), make_mat("Mat_BackPosterArt", "#fcf2d8", 0.85), face_neg_y=False)

    # Cozy warm floor lamp (back-wall corner, hero's left side in Shots 2 & 5)
    m_floor_lamp = make_mat("Mat_LampShade", "#eab308", 0.55)
    m_bulb_warm = make_mat("Mat_LampBulb", "#fef9c3", 0.2, "#fde68a", 2.8)
    make_cyl("FloorLampBase", 0.19, 0.15, 0.05, (-1.52, -2.25, 0.025), m_wood_dk, segs=16)
    make_cyl("FloorLampPole", 0.020, 0.018, 1.62, (-1.52, -2.25, 0.84), m_brass, segs=12)
    make_cyl("FloorLampShade", 0.24, 0.15, 0.28, (-1.52, -2.25, 1.68), m_floor_lamp, segs=22, cap=False)
    make_sphere("FloorLampBulb", 0.060, (-1.52, -2.25, 1.62), m_bulb_warm, segs=12, rings=8)

    # Tall potted leaf plant on other back-wall side (balances Shot 2/5 silhouette!)
    make_cyl("BackPlantPot", 0.14, 0.19, 0.28, (1.28, -2.35, 0.14), make_mat("Mat_Pot", "#c2410c", 0.7), segs=16)
    make_cyl("BackPlantStem", 0.022, 0.016, 0.65, (1.28, -2.35, 0.56), make_mat("Mat_PlantStem", "#15803d", 0.7), segs=10)
    for bi, (bx, by, bz, br) in enumerate((
        (1.16, -2.30, 0.78, 0.18), (1.38, -2.30, 0.84, 0.17),
        (1.26, -2.24, 0.96, 0.16), (1.20, -2.42, 0.92, 0.15),
        (1.36, -2.42, 0.72, 0.15),
    )):
        make_sphere(f"BackPlantLeaf_{bi}", br, (bx, by, bz), make_mat("Mat_Plant", "#22c55e", 0.7), segs=12, rings=8, scale=(1.1, 0.8, 0.65))

    # Floating shelf on back-right wall with books & trailing plant
    make_box("ShelfBoard", (0.98, 0.24, 0.05), (1.62, 2.16, 1.92), m_cred, bevel=0.01, segs=1)
    book_cols = ["#ef4444", "#eab308", "#38bdf8", "#a855f7"]
    for bi, bc in enumerate(book_cols):
        make_box(f"Book_{bi}", (0.07, 0.18, 0.24 + (bi % 2) * 0.05), (1.28 + bi * 0.085, 2.15, 2.07 + (bi % 2) * 0.025), make_mat(f"Mat_Book_{bi}", bc, 0.75), rot=(0, -0.05 if bi == 3 else 0, 0), fit_uv=True)
    make_cyl("ShelfPot", 0.065, 0.08, 0.13, (1.92, 2.15, 2.01), make_mat("Mat_Pot", "#c2410c", 0.7), segs=12)
    for li, (lx, ly, lz) in enumerate(((1.88, 2.11, 2.11), (1.96, 2.10, 2.10), (1.92, 2.11, 2.15), (1.98, 2.02, 1.95), (1.95, 2.01, 1.85))):
        make_sphere(f"PlantLeaf_{li}", 0.065, (lx, ly, lz), make_mat("Mat_Plant", "#22c55e", 0.7), segs=10, rings=8, scale=(1.1, 0.6, 0.8))

    # Low mid-century coffee table clearly visible in Shot 1 with striped popcorn bucket & mug!
    ctbl = bpy.data.objects.new("CoffeeTableGroup", None)
    ctbl.location = (-0.52, -0.35, 0.0)
    link_obj(ctbl)
    make_box("CoffeeTableTop", (0.96, 0.52, 0.045), (0, 0, 0.34), m_cred, bevel=0.016, segs=2, parent=ctbl)
    for lx in (-0.38, 0.38):
        for ly in (-0.18, 0.18):
            make_cyl(f"CTableLeg_{lx}_{ly}", 0.024, 0.016, 0.32, (lx, ly, 0.16), m_wood_dk, segs=10, parent=ctbl)
    make_cyl("MugBody", 0.056, 0.058, 0.11, (0.24, 0.06, 0.415), make_mat("Mat_Mug", "#f5ebd6", 0.5), segs=16, parent=ctbl)
    make_cyl("MugCoffee", 0.047, 0.047, 0.008, (0.24, 0.06, 0.468), make_mat("Mat_Coffee", "#3b1f14", 0.3), segs=14, parent=ctbl)
    make_tube_from_points("MugHandle", [(0.292, 0.06, 0.445), (0.318, 0.06, 0.435), (0.320, 0.06, 0.405), (0.292, 0.06, 0.392)], [0.009, 0.009, 0.009, 0.009], make_mat("Mat_Mug", "#f5ebd6", 0.5), segs=10, parent=ctbl)
    make_cyl("PopcornBucket", 0.074, 0.105, 0.16, (-0.20, -0.02, 0.44), make_mat("Mat_Popcorn", "#dc2626", 0.65), segs=18, parent=ctbl)
    for pi, (px, py, pz) in enumerate(((-0.24, -0.01, 0.53), (-0.16, -0.02, 0.54), (-0.20, -0.06, 0.53), (-0.20, 0.02, 0.545), (-0.20, -0.02, 0.56))):
        make_sphere(f"PopcornCorn_{pi}", 0.038, (px, py, pz), make_mat("Mat_Corn", "#fef08a", 0.9), segs=8, rings=6, parent=ctbl)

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

    # Sculpted C1-smooth Head (48x32 — zero jaw step cliff, zero abs(x) nose-bridge crease!)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=32, radius=0.165)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        zn = max(-1.0, min(1.0, z / 0.165))
        t = max(0.0, min(1.0, -zn))
        s = t * t * (3.0 - 2.0 * t)
        cheek = math.exp(-((zn + 0.16) / 0.34) ** 2)
        v.co.x *= 1.04 + 0.045 * cheek - 0.18 * (s ** 1.35)
        front_g = math.exp(-(x / 0.12) ** 2) * (1.0 if y > -0.02 else math.exp(-((y + 0.02) / 0.08) ** 2))
        v.co.y *= 1.02
        v.co.y += 0.012 * cheek * front_g
        v.co.z *= 1.06 - 0.04 * s
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            u = math.atan2(co.x, co.y) / (2.0 * math.pi) + 0.5
            v_c = max(0.0, min(1.0, (co.z + 0.17) / 0.35))
            loop[uv_layer].uv = (u, v_c)
        _wrap_face_u(face, uv_layer)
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

    # Ears nestled cleanly beside temples with inner shade recess
    for side_lbl, sx in (("L", -1.0), ("R", 1.0)):
        make_sphere(f"HeroEar{side_lbl}", 0.036, (sx * 0.172, -0.01, -0.005), m_skin, segs=14, rings=10, scale=(0.50, 0.86, 1.04), rot=(0.0, 0.0, sx * -0.16), parent=head_obj)
        make_sphere(f"HeroEarIn{side_lbl}", 0.020, (sx * 0.179, 0.002, -0.006), mats["skin_shade"], segs=10, rings=8, scale=(0.35, 0.65, 0.82), rot=(0.0, 0.0, sx * -0.16), parent=head_obj)

    # Charming rounded button nose
    make_sphere("HeroNose", 0.024, (0.0, 0.178, -0.018), mats["skin_nose"], segs=16, rings=12, scale=(1.06, 0.86, 0.80), parent=head_obj)

    # Comic cheek blush: 3 crisp tilted coral hatch strokes (///) per cheek!
    for side_lbl, sx in (("L", -1.0), ("R", 1.0)):
        for hi, hx in enumerate((-0.016, 0.0, 0.016)):
            ang_x = sx * 0.34
            make_box(
                f"Blush{side_lbl}_{hi}",
                (0.0075, 0.0075, 0.024),
                (sx * 0.098 + hx, 0.148 - abs(hx) * 0.15, -0.034 - hi * 0.001),
                m_blush,
                bevel=0.003,
                segs=1,
                rot=(0.14, 0.32, sx * -0.45 + ang_x * 0.2),
                parent=head_obj,
            )

    # Rotatable stylized 3D eyes + dark espresso iris + dual catchlights + upper lash rim + hinged curved eyelids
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
        lash_pts = [(sx * -0.032, 0.024, 0.020), (0.0, 0.035, 0.032), (sx * 0.033, 0.022, 0.017)]
        if sx < 0:
            lash_pts = list(reversed(lash_pts))
        make_tube_from_points(f"EyeLash{side_lbl}", lash_pts, [0.004, 0.006, 0.0045], m_ink, segs=8, parent=eye_piv)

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
    bmesh.ops.recalc_face_normals(bm_h, faces=bm_h.faces)
    apply_sphere_uvs(bm_h, 0.185)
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

    # Articulated 2-bone right thumb rooted inside HandR palm/thenar mound!
    add_bone("Thumb1", (0.614, 0.112, 0.944), (0.634, 0.142, 0.976), "HandR")
    add_bone("Thumb2", (0.634, 0.142, 0.976), (0.652, 0.166, 0.968), "Thumb1", True)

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
    apply_box_uvs(bm, scale_size=(1.2, 0.4, 0.6), fit_uv=False)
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

    # Left Hand (upright anchor at HandL wrist — sculpted palm + 4 curled fingers + thumb!)
    hand_l_anc = make_upright_bone_anchor("HandLAnchor", arm_obj, "HandL", (-0.59, 0.04, 0.90))
    make_cyl("HeroCuffL", 0.052, 0.048, 0.038, (0.0, 0.0, 0.0), mats["hoodie_cuff"], segs=14, rot=(0, math.pi / 2, 0), parent=hand_l_anc)
    make_box("HeroHandL", (0.088, 0.080, 0.054), (-0.048, 0.004, 0.0), mats["skin"], bevel=0.018, segs=3, parent=hand_l_anc)
    for fi, fy in enumerate((-0.024, -0.008, 0.008, 0.024)):
        make_sphere(f"HeroHandLFinger{fi}", 0.015, (-0.088, fy, 0.010), mats["skin"], segs=10, rings=8, scale=(1.15, 0.80, 0.90), parent=hand_l_anc)
    make_sphere("HeroHandLThumb", 0.022, (-0.028, 0.042, 0.018), mats["skin"], segs=10, rings=8, scale=(1.15, 0.78, 0.78), rot=(0.0, 0.0, -0.45), parent=hand_l_anc)

    # Right Hand + Chunky Retro Remote + Anatomical 2-Bone Thumb + Thumbnail!
    hand_r_anc = make_upright_bone_anchor("HandRAnchor", arm_obj, "HandR", (0.59, 0.04, 0.90))
    refs["HandRAnchor"] = hand_r_anc

    make_cyl("HeroCuffR", 0.052, 0.048, 0.038, (0.0, 0.0, 0.0), mats["hoodie_cuff"], segs=14, rot=(0, math.pi / 2, 0), parent=hand_r_anc)
    make_sphere("HeroHandRWrist", 0.034, (0.020, 0.012, 0.012), mats["skin"], segs=14, rings=10, scale=(1.05, 0.95, 0.88), parent=hand_r_anc)
    make_box("HeroHandRPalm", (0.096, 0.106, 0.034), (0.062, 0.052, 0.004), mats["skin"], bevel=0.014, segs=3, parent=hand_r_anc)
    make_sphere("HeroHandRThenar", 0.026, (0.024, 0.072, 0.034), mats["skin"], segs=14, rings=10, scale=(0.78, 1.45, 0.95), rot=(0.08, 0.22, -0.18), parent=hand_r_anc)
    # 4 continuous wrapped tube fingers curling from back palm around +X rim onto upper right bevel
    for fi, fy in enumerate((0.022, 0.046, 0.070, 0.094)):
        f_pts = [
            (0.088, fy, 0.006),
            (0.114, fy, 0.022),
            (0.111, fy + 0.002, 0.043),
            (0.101, fy + 0.003, 0.049),
        ]
        make_tube_from_points(f"HeroHandRFinger{fi}", f_pts, [0.0125, 0.013, 0.012, 0.0095], mats["skin"], segs=12, parent=hand_r_anc)

    # Chunky Retro TV Remote (convex profile=0.5 bevel, upright decal UV!)
    rem = bpy.data.objects.new("RemoteGroup", None)
    rem.location = (0.068, 0.036, 0.036)
    rem.rotation_euler = (0.0, 0.0, 0.0)
    link_obj(rem)
    rem.parent = hand_r_anc
    refs["RemoteGroup"] = rem

    make_box("RemoteBody", (0.078, 0.198, 0.036), (0, 0.04, 0), mats["remote"], bevel=0.010, segs=3, parent=rem, fit_uv=True)
    pbtn = make_cyl("PowerBtn", 0.025, 0.023, 0.020, (0, 0.098, 0.024), mats["btn_red"], segs=20, parent=rem)
    refs["PowerBtn"] = pbtn
    make_box("RemoteBtn1", (0.022, 0.018, 0.012), (-0.016, 0.050, 0.020), mats["btn_white"], bevel=0.004, segs=2, parent=rem)
    make_box("RemoteBtn2", (0.022, 0.018, 0.012), (0.016, 0.050, 0.020), mats["btn_yel"], bevel=0.004, segs=2, parent=rem)
    make_box("RemoteBtn3", (0.022, 0.018, 0.012), (-0.016, 0.016, 0.020), mats["btn_cyan"], bevel=0.004, segs=2, parent=rem)
    make_box("RemoteBtn4", (0.022, 0.018, 0.012), (0.016, 0.016, 0.020), mats["btn_white"], bevel=0.004, segs=2, parent=rem)
    make_box("RemoteBtn5", (0.046, 0.018, 0.012), (0.0, -0.020, 0.020), mats["btn_white"], bevel=0.004, segs=2, parent=rem)
    refs["RemoteIr"] = make_sphere("RemoteIr", 0.012, (0, 0.142, 0.0), mats["ir"], segs=12, rings=8, parent=rem)

    # Compact knuckle-bent diagonal right thumb aligned to Thumb1/Thumb2 bones + dorsal thumbnail!
    thumb_pts = [
        (0.611, 0.104, 0.938),
        (0.617, 0.116, 0.952),
        (0.625, 0.129, 0.966),
        (0.633, 0.141, 0.976),  # distinct bent IP knuckle peak
        (0.640, 0.150, 0.976),  # dorsal crease pinch
        (0.646, 0.158, 0.973),  # distal pad
        (0.652, 0.165, 0.969),  # dome tip touching lower-left of PowerBtn
        (0.655, 0.169, 0.966),
    ]
    thumb_radii = [
        (0.022, 0.018),
        (0.019, 0.016),
        (0.017, 0.0145),
        (0.0185, 0.0155),
        (0.016, 0.013),
        (0.0155, 0.0115),
        (0.013, 0.0095),
        (0.008, 0.006),
    ]
    thumb_obj = make_tube_from_points("HeroHandRThumb", thumb_pts, thumb_radii, mats["skin"], segs=16)
    assign_smooth_weights_local(thumb_obj, arm_obj, [
        ("HandR", 0.04, 0.75),
        ("Thumb1", 0.048, 1.3),
        ("Thumb2", 0.045, 1.35),
    ])

    nail_mat = make_mat("Mat_Thumbnail", "#fff2e6", 0.25)
    nail_obj = make_pillow_mesh(
        "HeroHandRThumbNail",
        (0.015, 0.017, 0.004),
        (0.647, 0.158, 0.984),
        nail_mat,
        power=0.45,
        segs=14,
        rings=10,
        rot=(0.24, 0.18, -0.58),
    )
    assign_smooth_weights_local(nail_obj, arm_obj, [("Thumb2", 0.12, 1.0)])

    # Sanity-check ALL upright anchors inside Blender!
    bpy.context.view_layer.update()
    for aname in ("ChestAnchor", "HeadAnchor", "HandLAnchor", "HandRAnchor"):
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

    # Shot 6 (f196..f228): TRUE Over-the-Shoulder (hero silhouette frames lower-left 60% of shot, ease-in push into TV SLOP!)
    key_obj_loc(cam_pos, (0.04, -2.22, 1.36), 196, "BEZIER")
    key_obj_loc(cam_tgt, (-0.11, 1.42, 1.15), 196, "BEZIER")
    key_obj_loc(cam_pos, (-0.02, -1.86, 1.31), 214, "BEZIER")
    key_obj_loc(cam_tgt, (-0.11, 1.44, 1.15), 214, "BEZIER")
    key_obj_loc(cam_pos, (-0.10, 0.98, 1.16), TOTAL_FRAMES, "BEZIER")
    key_obj_loc(cam_tgt, (-0.11, 1.48, 1.16), TOTAL_FRAMES, "BEZIER")

    # Shot 1 (f0..f42): Relaxed bent-elbow couch slouch (ZERO T-pose!)
    for f, breathe in ((0, 0.0), (22, -2.0), (42, -0.8)):
        set_bone_loc(pb["Pelvis"], (0, 0, -0.02), f)
        set_bone_rot(pb["Spine"], (-12 + breathe, 0, -2), f)
        set_bone_rot(pb["Chest"], (-8, 0, -2), f)
        set_bone_rot(pb["Neck"], (-4, 0, 0), f)
        set_bone_rot(pb["Head"], (12, 4, -5), f)
        set_bone_rot(pb["UpperArmL"], (-52, 0, -24), f)
        set_bone_rot(pb["ForearmL"], (14, 0, -52), f)
        set_bone_rot(pb["HandL"], (0, 0, 0), f)
        set_bone_rot(pb["UpperArmR"], (-44, 0, 36), f)
        set_bone_rot(pb["ForearmR"], (32, -18, 42), f)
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

    # Shot 2B -> Shot 3 (f56..f94): Left arm calm down on lap; right arm lifts remote cleanly forward!
    set_bone_rot(pb["Spine"], (-4, 0, 2), 64)
    set_bone_rot(pb["Chest"], (-2, 0, 4), 64)
    set_bone_rot(pb["Head"], (2, -4, -6), 64)
    set_bone_rot(pb["UpperArmL"], (-58, 0, -18), 68)
    set_bone_rot(pb["ForearmL"], (18, 0, -56), 68)
    set_bone_rot(pb["UpperArmR"], (-46, 0, 42), 68)
    set_bone_rot(pb["ForearmR"], (38, -16, 48), 68)
    set_bone_rot(pb["HandR"], (0, 0, 0), 68)

    set_bone_rot(pb["UpperArmL"], (-58, 0, -18), 94)
    set_bone_rot(pb["ForearmL"], (18, 0, -56), 94)
    set_bone_rot(pb["UpperArmR"], (-46, 0, 42), 94)
    set_bone_rot(pb["ForearmR"], (38, -16, 48), 94)
    set_bone_rot(pb["HandR"], (0, 0, 0), 94)

    # Natural compact knuckle press animation: lift -> tap lower-left of red PowerBtn at f76 -> release!
    set_bone_rot(pb["Thumb1"], (6, 0, 0), 70)
    set_bone_rot(pb["Thumb2"], (4, 0, 0), 70)
    set_bone_rot(pb["Thumb1"], (12, 0, 0), 74)
    set_bone_rot(pb["Thumb2"], (8, 0, 0), 74)
    set_bone_rot(pb["Thumb1"], (-8, 0, 0), 76)
    set_bone_rot(pb["Thumb2"], (-12, 0, 0), 76)
    set_bone_rot(pb["Thumb1"], (-5, 0, 0), 82)
    set_bone_rot(pb["Thumb2"], (-8, 0, 0), 82)
    set_bone_rot(pb["Thumb1"], (2, 0, 0), 92)
    set_bone_rot(pb["Thumb2"], (2, 0, 0), 92)

    key_obj_loc(refs["PowerBtn"], (0, 0.098, 0.024), 74, "LINEAR")
    key_obj_loc(refs["PowerBtn"], (0, 0.098, 0.015), 76, "LINEAR")
    key_obj_loc(refs["PowerBtn"], (0, 0.098, 0.024), 84, "LINEAR")
    key_obj_loc(refs["PowerBtn"], (0, 0.098, 0.024), TOTAL_FRAMES, "LINEAR")

    # Shot 5 & Shot 6 (f162..f228): Spring upright off cushion with HUGE grin & BOTH hands raised boldly clear of face!
    set_bone_loc(pb["Pelvis"], (0, 0, 0.00), 158)
    set_bone_loc(pb["Pelvis"], (0, 0.05, 0.080), 170)
    set_bone_loc(pb["Pelvis"], (0, 0.04, 0.038), 182)
    set_bone_loc(pb["Pelvis"], (0, 0.04, 0.052), TOTAL_FRAMES)

    set_bone_rot(pb["Spine"], (-2, 0, 2), 170)
    set_bone_rot(pb["Chest"], (-2, 0, 3), 170)
    set_bone_rot(pb["Head"], (4, -3, 5), 170)
    set_bone_rot(pb["Head"], (2, 3, -2), 205)

    # Verified Euler XYZ: Z<0 swings left arm FORWARD (+Y), Z>0 swings right arm FORWARD (+Y); keep right Z modest so remote clears chin!
    set_bone_rot(pb["UpperArmL"], (28, 0, -42), 170)
    set_bone_rot(pb["ForearmL"], (52, 0, -34), 170)
    set_bone_rot(pb["UpperArmR"], (14, 0, 22), 170)
    set_bone_rot(pb["ForearmR"], (38, -8, 12), 170)

    set_bone_rot(pb["UpperArmL"], (32, 0, -38), 192)
    set_bone_rot(pb["ForearmL"], (56, 0, -32), 192)
    set_bone_rot(pb["UpperArmR"], (16, 0, 20), 192)
    set_bone_rot(pb["ForearmR"], (40, -8, 10), 192)

    set_bone_rot(pb["UpperArmL"], (28, 0, -42), TOTAL_FRAMES)
    set_bone_rot(pb["ForearmL"], (52, 0, -34), TOTAL_FRAMES)
    set_bone_rot(pb["UpperArmR"], (14, 0, 22), TOTAL_FRAMES)
    set_bone_rot(pb["ForearmR"], (38, -8, 12), TOTAL_FRAMES)

    # Verify pose anatomy across key shots inside Blender!
    for check_f, check_lbl in ((0, "S1"), (68, "S2"), (170, "S5_peak"), (192, "S5_hold")):
        bpy.context.scene.frame_set(check_f)
        bpy.context.view_layer.update()
        hl_t = arm_obj.matrix_world @ pb["HandL"].tail
        fl_h = arm_obj.matrix_world @ pb["ForearmL"].head
        hr_t = arm_obj.matrix_world @ pb["HandR"].tail
        sr_h = arm_obj.matrix_world @ pb["UpperArmR"].head
        sl_h = arm_obj.matrix_world @ pb["UpperArmL"].head
        print(f"POSE {check_lbl} f{check_f}: HandL={tuple(round(x,2) for x in hl_t)} ForeL={tuple(round(x,2) for x in fl_h)} HandR={tuple(round(x,2) for x in hr_t)}")
        assert hl_t.y > fl_h.y, f"{check_lbl} left forearm bent backward into couch! HandL.y={hl_t.y} <= ForeL.y={fl_h.y}"
        if check_f in (0, 68):
            assert fl_h.z < sl_h.z - 0.10, f"{check_lbl} left arm T-posed! ForeL.z={fl_h.z} vs ShldL.z={sl_h.z}"
        if check_f in (170, 192):
            assert hr_t.z > sr_h.z, f"{check_lbl} right hand dropped on cheer! HandR.z={hr_t.z} <= ShldR.z={sr_h.z}"
            assert hl_t.z > sl_h.z, f"{check_lbl} left hand dropped on cheer! HandL.z={hl_t.z} <= ShldL.z={sl_h.z}"
    bpy.context.scene.frame_set(0)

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
