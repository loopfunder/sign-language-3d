"""
Shared museum-grade sculpted alabaster mannequin & 22-DOF articulated hand rig
for Open 3D Sign Language Atlas (loopfunder/sign-language-3d).

Zero uncanny-valley fleshiness:
- Matte warm bisque / alabaster porcelain sculpted upper-body mannequin
- Subtle brushed-bronze articulated joint rings & collars (shoulders, elbows, wrists, knuckles)
- Chamfered dark-slate pedestal grounded strictly at Blender Z = 0.0 m (glTF Y = 0.0 m)
- Fully articulated 5-finger 22-DOF left & right hands (proximal/intermediate/distal phalanges + opposable thumb)
- Luminous warm-gold (dominant right hand) and cool-cyan (left hand) 3D beveled motion trail ribbons with directional chevron tips
- Embedded procedural baked PBR JPEG textures (albedo, roughness, normal)

Usage inside Blender headless:
    import sys, os
    sys.path.insert(0, os.path.abspath("tools/rig"))
    from signer_rig import build_sign_scene, HANDSHAPES

    keyframes = [
        {"frame": 1,  "r_shoulder": (-15, 8, 5), "r_elbow": (-35, 0, 0), "r_handshape": "RELAXED"},
        {"frame": 20, "r_shoulder": (-78, 12, -18), "r_elbow": (-108, 0, 14), "r_wrist": (6, 8, -12), "r_handshape": "FLAT_B"},
        {"frame": 30, "r_shoulder": (-86, 22, -26), "r_elbow": (-74, 0, 10), "r_wrist": (10, 12, -18), "r_handshape": "FLAT_B", "neck": (3, 0, -6)},
        {"frame": 45, "r_shoulder": (-80, 28, -32), "r_elbow": (-52, 0, 6), "r_wrist": (8, 10, -14), "r_handshape": "FLAT_B", "neck": (2, 0, -4)},
        {"frame": 60, "r_shoulder": (-15, 8, 5), "r_elbow": (-35, 0, 0), "r_handshape": "RELAXED"},
    ]
    build_sign_scene(
        keyframes=keyframes,
        out_gltf="parts/s001/part.gltf",
        right_trail_pts=[(-0.14, -0.16, 1.32), (-0.24, -0.26, 1.36), (-0.36, -0.34, 1.38)],
    )
"""

import base64
import json
import math
import os
import struct
import tempfile
import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector


# ---------------------------------------------------------------------------
# Canonical 22-DOF ASL Handshape Library
#
# Each handshape maps:
#   "index", "middle", "ring", "pinky": (mcp_flex, mcp_splay, pip_flex, dip_flex) in degrees
#   "thumb": (cmc_oppose, cmc_abduct, mcp_flex, ip_flex) in degrees
#
# Convention:
#   - 0 deg = finger extended straight along palm axis (-Z local)
#   - Positive flexion curls fingers inward toward the palm face
#   - Splay > 0 fans outward from the middle finger axis
# ---------------------------------------------------------------------------
HANDSHAPES = {
    "RELAXED": {
        "index":  (18,  2, 22, 14),
        "middle": (22,  0, 26, 16),
        "ring":   (26, -2, 30, 18),
        "pinky":  (32, -5, 34, 20),
        "thumb":  (24,  8, 12, 10),
    },
    "FLAT_OPEN": {
        "index":  (3,  3, 4, 2),
        "middle": (2,  0, 3, 2),
        "ring":   (3, -3, 4, 2),
        "pinky":  (5, -6, 5, 3),
        "thumb":  (14, 22, 6, 4),
    },
    "FLAT_B": {
        "index":  (2,  0, 2, 1),
        "middle": (2,  0, 2, 1),
        "ring":   (2,  0, 2, 1),
        "pinky":  (3,  0, 2, 1),
        "thumb":  (58, -4, 26, 18),
    },
    "BENT_B": {
        "index":  (76, 0, 8, 4),
        "middle": (76, 0, 8, 4),
        "ring":   (76, 0, 8, 4),
        "pinky":  (76, 0, 8, 4),
        "thumb":  (50, 2, 22, 14),
    },
    "SPREAD_5": {
        "index":  (4,  15, 5, 3),
        "middle": (3,   2, 4, 2),
        "ring":   (4, -10, 5, 3),
        "pinky":  (6, -22, 6, 4),
        "thumb":  (10, 34, 4, 4),
    },
    "CLAW_5": {
        "index":  (24, 12, 58, 46),
        "middle": (26,  2, 60, 48),
        "ring":   (28, -9, 62, 48),
        "pinky":  (30,-18, 62, 46),
        "thumb":  (36, 22, 32, 36),
    },
    "POINT_INDEX": {
        "index":  (2,   2,  3,  2),
        "middle": (86,  0, 96, 62),
        "ring":   (88, -2, 96, 64),
        "pinky":  (90, -4, 94, 62),
        "thumb":  (64,  4, 34, 24),
    },
    "HOOK_X": {
        "index":  (26,  2, 74, 58),
        "middle": (86,  0, 96, 62),
        "ring":   (88, -2, 96, 64),
        "pinky":  (90, -4, 94, 62),
        "thumb":  (62,  4, 32, 24),
    },
    "FIST_A": {
        "index":  (88,  0, 98, 68),
        "middle": (90,  0, 98, 68),
        "ring":   (90,  0, 98, 68),
        "pinky":  (90,  0, 96, 66),
        "thumb":  (28, 12, 10,  8),
    },
    "FIST_S": {
        "index":  (90,  0, 98, 70),
        "middle": (92,  0, 98, 70),
        "ring":   (92,  0, 98, 70),
        "pinky":  (92,  0, 96, 68),
        "thumb":  (74, -4, 42, 34),
    },
    "THUMBS_UP": {
        "index":  (88,  0, 96, 66),
        "middle": (90,  0, 96, 66),
        "ring":   (90,  0, 96, 66),
        "pinky":  (90,  0, 94, 64),
        "thumb":  (8,  38,  4,  2),
    },
    "C_CURVE": {
        "index":  (36,  2, 46, 34),
        "middle": (38,  0, 46, 34),
        "ring":   (38, -2, 46, 34),
        "pinky":  (40, -4, 44, 32),
        "thumb":  (46, 18, 26, 28),
    },
    "PINCH_O": {
        "index":  (54,  0, 62, 42),
        "middle": (56,  0, 64, 42),
        "ring":   (58,  0, 64, 42),
        "pinky":  (60,  0, 62, 40),
        "thumb":  (64,  8, 34, 34),
    },
    "F_OK": {
        "index":  (60,  0, 68, 46),
        "middle": (6,   8,  6,  3),
        "ring":   (6,  -2,  6,  3),
        "pinky":  (8, -14,  8,  4),
        "thumb":  (62, 10, 32, 30),
    },
    "V_PEACE": {
        "index":  (3,  14,  4,  2),
        "middle": (3, -10,  4,  2),
        "ring":   (88, -2, 96, 64),
        "pinky":  (90, -4, 94, 62),
        "thumb":  (66,  2, 36, 26),
    },
    "W_THREE": {
        "index":  (3,  14,  4,  2),
        "middle": (2,   0,  3,  2),
        "ring":   (3, -14,  4,  2),
        "pinky":  (88, -4, 94, 62),
        "thumb":  (68,  0, 38, 28),
    },
    "L_SHAPE": {
        "index":  (2,   2,  3,  2),
        "middle": (88,  0, 96, 64),
        "ring":   (90, -2, 96, 64),
        "pinky":  (90, -4, 94, 62),
        "thumb":  (8,  40,  4,  2),
    },
    "ILY": {
        "index":  (2,   8,  3,  2),
        "middle": (88,  0, 96, 64),
        "ring":   (90, -2, 96, 64),
        "pinky":  (4, -14,  5,  3),
        "thumb":  (8,  38,  4,  2),
    },
    "Y_HORNS": {
        "index":  (88,  0, 96, 64),
        "middle": (90,  0, 96, 64),
        "ring":   (90, -2, 96, 64),
        "pinky":  (4, -16,  5,  3),
        "thumb":  (8,  38,  4,  2),
    },
    "K_SHAPE": {
        "index":  (4,  10,  4,  2),
        "middle": (28, -8,  8,  4),
        "ring":   (88, -2, 96, 64),
        "pinky":  (90, -4, 94, 62),
        "thumb":  (46, 12, 18, 12),
    },
}


# ---------------------------------------------------------------------------
# Procedural Baked PBR Texture Generation (Pure NumPy -> Packed JPEG Images)
# ---------------------------------------------------------------------------

def _value_noise_2d(h, w, grid, seed):
    rng = np.random.default_rng(seed)
    base = rng.random((grid, grid), dtype=np.float32)
    y = np.linspace(0, grid, h, endpoint=False, dtype=np.float32)
    x = np.linspace(0, grid, w, endpoint=False, dtype=np.float32)
    yi = np.floor(y).astype(np.int32)
    xi = np.floor(x).astype(np.int32)
    yf = y - yi
    xf = x - xi
    u = xf * xf * (3.0 - 2.0 * xf)
    v = yf * yf * (3.0 - 2.0 * yf)
    y0 = yi % grid
    y1 = (yi + 1) % grid
    x0 = xi % grid
    x1 = (xi + 1) % grid
    n00 = base[np.ix_(y0, x0)]
    n10 = base[np.ix_(y0, x1)]
    n01 = base[np.ix_(y1, x0)]
    n11 = base[np.ix_(y1, x1)]
    nx0 = n00 * (1.0 - u[None, :]) + n10 * u[None, :]
    nx1 = n01 * (1.0 - u[None, :]) + n11 * u[None, :]
    return nx0 * (1.0 - v[:, None]) + nx1 * v[:, None]


def _fbm_2d(size, octaves, seed):
    acc = np.zeros((size, size), dtype=np.float32)
    amp = 0.55
    norm = 0.0
    for idx, grid in enumerate(octaves):
        acc += amp * _value_noise_2d(size, size, grid, seed + idx * 31)
        norm += amp
        amp *= 0.5
    return acc / max(norm, 1e-6)


def _height_to_normal(height_map, strength=1.5):
    gx = np.roll(height_map, -1, axis=1) - np.roll(height_map, 1, axis=1)
    gy = np.roll(height_map, -1, axis=0) - np.roll(height_map, 1, axis=0)
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(height_map)
    length = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    rgb = np.stack([
        (nx / length) * 0.5 + 0.5,
        (ny / length) * 0.5 + 0.5,
        (nz / length) * 0.5 + 0.5,
    ], axis=-1)
    return np.clip(rgb, 0.0, 1.0)


def _create_packed_jpeg_image(name, rgb_float, colorspace="sRGB", quality=86):
    """Create a Blender image from an (H, W, 3) float32 [0..1] array and pack as compact JPEG."""
    h, w, _ = rgb_float.shape
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = np.clip(rgb_float, 0.0, 1.0)

    img = bpy.data.images.new(name=name, width=w, height=h, alpha=False)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(rgba.ravel())
    img.update()

    with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tf:
        tmp_path = tf.name
    try:
        scene = bpy.context.scene
        prev_fmt = scene.render.image_settings.file_format
        prev_q = scene.render.image_settings.quality
        scene.render.image_settings.file_format = "JPEG"
        scene.render.image_settings.quality = quality
        img.filepath_raw = tmp_path
        img.file_format = "JPEG"
        img.save()
        scene.render.image_settings.file_format = prev_fmt
        scene.render.image_settings.quality = prev_q

        # Reload from JPEG bytes and pack so glTF embeds compact JPEG instead of bulky PNG
        bpy.data.images.remove(img)
        loaded = bpy.data.images.load(tmp_path)
        loaded.name = name
        loaded.colorspace_settings.name = colorspace
        loaded.pack()
        return loaded
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)


def _set_bsdf_input(bsdf, names, value):
    for n in names:
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = value
            return


def _build_pbr_material(name, albedo_rgb, rough_gray, normal_rgb, metallic=0.0,
                        coat=0.0, coat_rough=0.22, emissive=None, emissive_strength=0.0,
                        tex_size=512):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (420, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (100, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    _set_bsdf_input(bsdf, ["Metallic"], metallic)
    if coat > 0.0:
        _set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], coat)
        _set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], coat_rough)
    if emissive is not None and emissive_strength > 0.0:
        _set_bsdf_input(bsdf, ["Emission Color", "Emission"], (*emissive, 1.0))
        _set_bsdf_input(bsdf, ["Emission Strength"], emissive_strength)

    if albedo_rgb is not None:
        img_a = _create_packed_jpeg_image(f"{name}_albedo", albedo_rgb, colorspace="sRGB", quality=82)
        tex_a = nt.nodes.new("ShaderNodeTexImage")
        tex_a.image = img_a
        tex_a.location = (-360, 220)
        nt.links.new(tex_a.outputs["Color"], bsdf.inputs["Base Color"])

    if rough_gray is not None:
        rough_rgb = np.stack([rough_gray, rough_gray, rough_gray], axis=-1)
        img_r = _create_packed_jpeg_image(f"{name}_rough", rough_rgb, colorspace="Non-Color", quality=80)
        tex_r = nt.nodes.new("ShaderNodeTexImage")
        tex_r.image = img_r
        tex_r.location = (-360, -40)
        nt.links.new(tex_r.outputs["Color"], bsdf.inputs["Roughness"])

    if normal_rgb is not None:
        img_n = _create_packed_jpeg_image(f"{name}_normal", normal_rgb, colorspace="Non-Color", quality=82)
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.image = img_n
        tex_n.location = (-360, -320)
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.location = (-120, -300)
        nmap.inputs["Strength"].default_value = 0.35
        nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def create_atlas_materials(tex_size=256):
    """Build the 5 signature museum PBR materials with embedded procedural maps."""
    # 1. AlabasterPorcelain: warm bisque ivory-stone ceramic with fine micro-grain
    fbm_a = _fbm_2d(tex_size, [4, 8, 16, 48], seed=101)
    grain_a = _value_noise_2d(tex_size, tex_size, 96, seed=107)
    vein_y = np.linspace(0, 2 * math.pi, tex_size, dtype=np.float32)[:, None]
    vein = 0.5 + 0.5 * np.sin(vein_y * 2.0 + fbm_a * 4.5)
    blend_a = 0.72 * fbm_a + 0.18 * vein + 0.10 * grain_a
    # Warm ivory alabaster palette (#E2D8CA .. #F4EFE6)
    alabaster_albedo = np.stack([
        0.86 + 0.08 * blend_a,
        0.82 + 0.08 * blend_a,
        0.76 + 0.07 * blend_a,
    ], axis=-1)
    alabaster_rough = np.clip(0.30 + 0.14 * (1.0 - fbm_a) + 0.04 * grain_a, 0.24, 0.52)
    alabaster_normal = _height_to_normal(0.6 * fbm_a + 0.4 * grain_a, strength=1.4)
    mat_alabaster = _build_pbr_material(
        "AlabasterPorcelain", alabaster_albedo, alabaster_rough, alabaster_normal,
        metallic=0.0, coat=0.24, coat_rough=0.20, tex_size=tex_size,
    )

    # 2. BrushedBronzeJoint: satin architectural bronze with fine brushed streaks
    rng = np.random.default_rng(202)
    streak_rows = rng.random((tex_size, 1), dtype=np.float32)
    streaks = np.repeat(streak_rows, tex_size, axis=1)
    fbm_b = _fbm_2d(tex_size, [6, 16, 32], seed=211)
    brushed = 0.62 * streaks + 0.38 * fbm_b
    bronze_albedo = np.stack([
        0.48 + 0.16 * brushed,
        0.35 + 0.12 * brushed,
        0.21 + 0.08 * brushed,
    ], axis=-1)
    bronze_rough = np.clip(0.24 + 0.16 * (1.0 - brushed), 0.18, 0.45)
    bronze_normal = _height_to_normal(brushed, strength=1.8)
    mat_bronze = _build_pbr_material(
        "BrushedBronzeJoint", bronze_albedo, bronze_rough, bronze_normal,
        metallic=0.88, coat=0.08, coat_rough=0.25, tex_size=tex_size,
    )

    # 3. SlatePedestal: honed dark basalt/slate with mineral speckles
    fbm_s = _fbm_2d(tex_size, [4, 12, 32, 64], seed=303)
    speck = _value_noise_2d(tex_size, tex_size, 112, seed=307)
    slate_albedo = np.stack([
        0.09 + 0.06 * fbm_s + 0.02 * speck,
        0.10 + 0.06 * fbm_s + 0.02 * speck,
        0.12 + 0.07 * fbm_s + 0.02 * speck,
    ], axis=-1)
    slate_rough = np.clip(0.38 + 0.20 * fbm_s, 0.30, 0.65)
    slate_normal = _height_to_normal(0.7 * fbm_s + 0.3 * speck, strength=2.2)
    mat_slate = _build_pbr_material(
        "SlatePedestal", slate_albedo, slate_rough, slate_normal,
        metallic=0.06, coat=0.0, tex_size=tex_size,
    )

    # 4. GoldMotionTrail: luminous warm amber-gold motion ribbon (dominant right hand)
    mat_gold = bpy.data.materials.new(name="GoldMotionTrail")
    mat_gold.use_nodes = True
    bsdf_g = mat_gold.node_tree.nodes.get("Principled BSDF")
    _set_bsdf_input(bsdf_g, ["Base Color"], (0.96, 0.72, 0.24, 1.0))
    _set_bsdf_input(bsdf_g, ["Metallic"], 0.35)
    _set_bsdf_input(bsdf_g, ["Roughness"], 0.22)
    _set_bsdf_input(bsdf_g, ["Emission Color", "Emission"], (0.98, 0.74, 0.26, 1.0))
    _set_bsdf_input(bsdf_g, ["Emission Strength"], 2.8)

    # 5. CyanMotionTrail: luminous cool cyan motion ribbon (non-dominant left hand)
    mat_cyan = bpy.data.materials.new(name="CyanMotionTrail")
    mat_cyan.use_nodes = True
    bsdf_c = mat_cyan.node_tree.nodes.get("Principled BSDF")
    _set_bsdf_input(bsdf_c, ["Base Color"], (0.24, 0.78, 0.92, 1.0))
    _set_bsdf_input(bsdf_c, ["Metallic"], 0.30)
    _set_bsdf_input(bsdf_c, ["Roughness"], 0.22)
    _set_bsdf_input(bsdf_c, ["Emission Color", "Emission"], (0.22, 0.80, 0.96, 1.0))
    _set_bsdf_input(bsdf_c, ["Emission Strength"], 2.6)

    return {
        "alabaster": mat_alabaster,
        "bronze": mat_bronze,
        "slate": mat_slate,
        "gold_trail": mat_gold,
        "cyan_trail": mat_cyan,
    }


# ---------------------------------------------------------------------------
# Sculpted Mesh Primitives with Clean UVs and Smooth Shading
# ---------------------------------------------------------------------------

def _assign_cylindrical_uv(bm):
    uv_layer = bm.loops.layers.uv.verify()
    xs = [v.co.x for v in bm.verts] or [0.0]
    ys = [v.co.y for v in bm.verts] or [0.0]
    zs = [v.co.z for v in bm.verts] or [0.0]
    zmin, zmax = min(zs), max(zs)
    zspan = max(zmax - zmin, 1e-4)
    cx = 0.5 * (min(xs) + max(xs))
    cy = 0.5 * (min(ys) + max(ys))
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            ang = math.atan2(co.y - cy, co.x - cx)
            u = (ang / (2.0 * math.pi)) + 0.5
            v = (co.z - zmin) / zspan
            loop[uv_layer].uv = (u, v)


def _finalize_mesh_object(name, bm, material, parent=None, location=(0, 0, 0), rotation=(0, 0, 0), smooth=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _assign_cylindrical_uv(bm)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material)
    obj.location = location
    obj.rotation_euler = Euler(rotation, "XYZ")
    if parent is not None:
        obj.parent = parent
    return obj


def _make_loft_object(name, rings, material, parent=None, location=(0, 0, 0), segments=24, cap_bottom=True, cap_top=True):
    """
    Create a sculpted lofted solid from a list of cross-section rings:
    Each ring is (z, rx, ry, y_offset) or (z, rx, ry, y_offset, x_offset).
    """
    bm = bmesh.new()
    ring_verts = []
    for r in rings:
        z = r[0]
        rx = r[1]
        ry = r[2]
        yo = r[3] if len(r) > 3 else 0.0
        xo = r[4] if len(r) > 4 else 0.0
        row = []
        for i in range(segments):
            th = (2.0 * math.pi * i) / segments
            x = xo + rx * math.cos(th)
            y = yo + ry * math.sin(th)
            row.append(bm.verts.new((x, y, z)))
        ring_verts.append(row)

    for r_i in range(len(ring_verts) - 1):
        a = ring_verts[r_i]
        b = ring_verts[r_i + 1]
        for i in range(segments):
            ni = (i + 1) % segments
            bm.faces.new((a[i], a[ni], b[ni], b[i]))

    if cap_bottom and len(ring_verts[0]) >= 3:
        z0 = rings[0][0]
        yo0 = rings[0][3] if len(rings[0]) > 3 else 0.0
        xo0 = rings[0][4] if len(rings[0]) > 4 else 0.0
        vc = bm.verts.new((xo0, yo0, z0))
        row0 = ring_verts[0]
        for i in range(segments):
            ni = (i + 1) % segments
            bm.faces.new((row0[ni], row0[i], vc))

    if cap_top and len(ring_verts[-1]) >= 3:
        zt = rings[-1][0]
        yot = rings[-1][3] if len(rings[-1]) > 3 else 0.0
        xot = rings[-1][4] if len(rings[-1]) > 4 else 0.0
        vc = bm.verts.new((xot, yot, zt))
        rowt = ring_verts[-1]
        for i in range(segments):
            ni = (i + 1) % segments
            bm.faces.new((rowt[i], rowt[ni], vc))

    return _finalize_mesh_object(name, bm, material, parent=parent, location=location, smooth=True)


def _make_sphere_object(name, radius, scale_xyz, material, parent=None, location=(0, 0, 0), segs=18, rings=12):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    for v in bm.verts:
        v.co.x *= scale_xyz[0]
        v.co.y *= scale_xyz[1]
        v.co.z *= scale_xyz[2]
    return _finalize_mesh_object(name, bm, material, parent=parent, location=location, smooth=True)


def _make_torus_ring(name, major_r, minor_r, material, parent=None, location=(0, 0, 0), rotation=(0, 0, 0), segs_major=24, segs_minor=10):
    bm = bmesh.new()
    rings = []
    for i in range(segs_major):
        phi = (2.0 * math.pi * i) / segs_major
        cp, sp = math.cos(phi), math.sin(phi)
        row = []
        for j in range(segs_minor):
            th = (2.0 * math.pi * j) / segs_minor
            r = major_r + minor_r * math.cos(th)
            x = r * cp
            y = r * sp
            z = minor_r * math.sin(th)
            row.append(bm.verts.new((x, y, z)))
        rings.append(row)
    for i in range(segs_major):
        ni = (i + 1) % segs_major
        for j in range(segs_minor):
            nj = (j + 1) % segs_minor
            bm.faces.new((rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]))
    return _finalize_mesh_object(name, bm, material, parent=parent, location=location, rotation=rotation, smooth=True)


def _make_capsule_segment(name, length, r_top, r_bot, material, parent=None, location=(0, 0, 0),
                          segs=16, flatten_y=1.0, direction=-1.0):
    """Build a sculpted tapered capsule extending from z=0 to z=direction*length."""
    s = direction
    rings = [
        (0.0,               r_top * 0.65, r_top * 0.65 * flatten_y),
        (s * length * 0.06, r_top * 0.96, r_top * 0.96 * flatten_y),
        (s * length * 0.22, r_top * 1.00, r_top * 1.00 * flatten_y),
        (s * length * 0.55, (0.55 * r_top + 0.45 * r_bot), (0.55 * r_top + 0.45 * r_bot) * flatten_y),
        (s * length * 0.86, r_bot * 0.98, r_bot * 0.98 * flatten_y),
        (s * length * 0.96, r_bot * 0.80, r_bot * 0.80 * flatten_y),
        (s * length * 1.00, r_bot * 0.35, r_bot * 0.35 * flatten_y),
    ]
    if s < 0:
        rings = list(reversed(rings))
    return _make_loft_object(name, rings, material, parent=parent, location=location, segments=segs)


# ---------------------------------------------------------------------------
# Sculpted Alabaster Mannequin + 22-DOF Articulated Hands
# ---------------------------------------------------------------------------

def _make_empty(name, parent=None, location=(0, 0, 0), rotation=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = Euler(rotation, "XYZ")
    if parent is not None:
        obj.parent = parent
    return obj


def _build_pedestal(root, mats):
    """Chamfered dark-slate pedestal grounded strictly at Blender Z = 0.00 m with inlaid bronze rings."""
    pedestal_rings = [
        (0.000, 0.340, 0.340),
        (0.015, 0.345, 0.345),
        (0.048, 0.345, 0.345),
        (0.064, 0.320, 0.320),
        (0.072, 0.295, 0.295),
        (0.185, 0.275, 0.275),
        (0.205, 0.255, 0.255),
        (0.215, 0.220, 0.220),
        (0.222, 0.140, 0.140),
    ]
    _make_loft_object("Pedestal_Slate_Base", pedestal_rings, mats["slate"], parent=root, segments=32)

    # Inlaid brushed-bronze accent rings on pedestal
    _make_torus_ring("Pedestal_Bronze_Ring_Lower", 0.333, 0.007, mats["bronze"], parent=root, location=(0, 0, 0.056), segs_major=36)
    _make_torus_ring("Pedestal_Bronze_Ring_Upper", 0.265, 0.007, mats["bronze"], parent=root, location=(0, 0, 0.198), segs_major=36)

    # Central honed bronze riser column supporting the alabaster bust-to-waist torso
    column_rings = [
        (0.215, 0.078, 0.078),
        (0.240, 0.062, 0.062),
        (0.355, 0.056, 0.056),
        (0.382, 0.088, 0.078),
        (0.398, 0.125, 0.100),
    ]
    _make_loft_object("Pedestal_Bronze_Column", column_rings, mats["bronze"], parent=root, segments=28)


def _build_torso_and_head(root, mats):
    """Sculpted matte-alabaster upper-body mannequin facing -Y (glTF +Z)."""
    torso_joint = _make_empty("Torso_Joint", parent=root, location=(0.0, 0.0, 0.395))

    # Waist-to-shoulder sculpted torso (local Z=0 at waist base -> Z=0.665 at neck base)
    # Note: -Y is front (chest), +Y is back (scapula)
    torso_rings = [
        (0.000, 0.122, 0.092,  0.000),
        (0.025, 0.132, 0.098,  0.000),
        (0.085, 0.130, 0.096, -0.003),
        (0.165, 0.144, 0.106, -0.006),
        (0.265, 0.164, 0.116, -0.010),
        (0.370, 0.184, 0.122, -0.012),
        (0.470, 0.206, 0.118, -0.008),
        (0.545, 0.218, 0.106, -0.002),
        (0.595, 0.202, 0.094,  0.004),
        (0.628, 0.140, 0.078,  0.008),
        (0.655, 0.072, 0.066,  0.006),
        (0.672, 0.058, 0.058,  0.005),
    ]
    _make_loft_object("Mannequin_Torso", torso_rings, mats["alabaster"], parent=torso_joint, segments=32)

    # Subtle bronze collar bands at waist termination and neck base
    _make_torus_ring("Torso_Waist_Ring", 0.127, 0.007, mats["bronze"], parent=torso_joint, location=(0, 0, 0.012), segs_major=32)
    _make_torus_ring("Neck_Collar_Ring", 0.062, 0.006, mats["bronze"], parent=torso_joint, location=(0, 0.005, 0.664), segs_major=28)

    # Articulated neck joint for subtle ASL non-manual nods/tilts/turns
    neck_joint = _make_empty("Neck_Joint", parent=torso_joint, location=(0.0, 0.005, 0.665))

    neck_rings = [
        (-0.008, 0.056, 0.056,  0.000),
        ( 0.025, 0.051, 0.052, -0.002),
        ( 0.065, 0.050, 0.052, -0.004),
        ( 0.098, 0.053, 0.056, -0.004),
    ]
    _make_loft_object("Mannequin_Neck", neck_rings, mats["alabaster"], parent=neck_joint, segments=22)

    # Serene neoclassical stylized alabaster head (no uncanny eyes/mouth; clean sculptural planes)
    head_rings = [
        (0.088, 0.036, 0.044, -0.030),  # chin tip
        (0.112, 0.058, 0.072, -0.020),  # jawline
        (0.145, 0.072, 0.088, -0.010),  # lower cheek
        (0.184, 0.078, 0.095, -0.005),  # cheekbone / ear level
        (0.224, 0.081, 0.099, -0.002),  # brow level
        (0.264, 0.079, 0.096,  0.004),  # forehead
        (0.298, 0.066, 0.082,  0.008),  # upper cranium
        (0.322, 0.042, 0.054,  0.010),  # crown
        (0.334, 0.012, 0.016,  0.010),  # apex
    ]
    _make_loft_object("Mannequin_Head", head_rings, mats["alabaster"], parent=neck_joint, segments=28)

    # Delicate classical nose-bridge sculptural ridge (facing -Y)
    nose_rings = [
        (0.160, 0.008, 0.010, -0.092),
        (0.174, 0.012, 0.016, -0.104),
        (0.194, 0.011, 0.014, -0.101),
        (0.214, 0.009, 0.010, -0.094),
    ]
    _make_loft_object("Mannequin_NoseBridge", nose_rings, mats["alabaster"], parent=neck_joint, segments=12)

    # Minimal sculpted ear reliefs
    for side_tag, sx in (("R", -1.0), ("L", 1.0)):
        _make_sphere_object(
            f"Mannequin_Ear_{side_tag}",
            radius=1.0,
            scale_xyz=(0.011, 0.018, 0.028),
            material=mats["alabaster"],
            parent=neck_joint,
            location=(sx * 0.079, 0.006, 0.190),
            segs=12,
            rings=8,
        )

    return torso_joint, neck_joint


def _build_hand_22dof(wrist_joint, side_tag, s_sign, mats):
    """
    Build a sculpted alabaster palm + 5 fully articulated fingers (22-DOF hand).
    In local wrist coordinates:
      - Fingers extend along -Z
      - Palm interior (flexion direction) faces -Y (or +X toward body? Let's keep a super clear convention!):
        * In neutral hanging arm pose (shoulder=0, elbow=0, wrist=0):
          - Arm hangs straight down along -Z
          - Palm faces INWARD toward the body (+X for Right hand where s_sign=-1; -X for Left hand where s_sign=+1),
            Wait — OR let's orient the wrist local frame so palm ALWAYS faces -Y (forward) in local hand space,
            and thumb is ALWAYS on the radial side (-X for Right hand? Wait: hold your right hand hanging down with palm facing forward:
            your right thumb points OUTWARD to your right, which is -X! And your left thumb points OUTWARD to your left, which is +X!).
        * Let's verify that anatomically! Stand facing -Y, arms down, palms facing forward (-Y):
          - Right hand (at -X): thumb is on the outer side (-X), pinky is on the inner side (+X)!
          - Left hand (at +X): thumb is on the outer side (+X), pinky is on the inner side (-X)!
          - Finger flexion curls forward toward -Y (so rotating around +X bends the finger from -Z toward -Y? Let's check right-hand rule!):
            * Rotate vector (0, 0, -1) by +theta around +X:
              y' = y cos(t) - z sin(t) = -(-1) sin(t) = +sin(t)  -> moves toward +Y!
            * Rotate vector (0, 0, -1) by -theta around +X:
              y' = -sin(t) -> moves toward -Y (palm side)!
            * YES! So `rot_x = -math.radians(flex_deg)` curls fingers cleanly into the -Y palm!
            * And splay around Y: rotate (0, 0, -1) by +phi around +Y:
              x' = x cos(p) + z sin(p) = -sin(p)!
              For Right hand (`s_sign = -1`): thumb is at `-X`, pinky at `+X`. Splaying index toward thumb (`-X`) means `+phi` around Y!
              For Left hand (`s_sign = +1`): thumb is at `+X`, pinky at `-X`. Splaying index toward thumb (`+X`) means `-phi` around Y!
              So `rot_y = -s_sign * math.radians(splay_deg)`!
    This local hand convention is 100% anatomically exact for both Right and Left hands!
    """
    # Brushed-bronze wrist joint sphere + cuff ring
    _make_sphere_object(f"Wrist_Ball_{side_tag}", 0.028, (1.12, 0.85, 1.0), mats["bronze"], parent=wrist_joint, segs=16, rings=10)
    _make_torus_ring(f"Wrist_Cuff_{side_tag}", 0.032, 0.0055, mats["bronze"], parent=wrist_joint, location=(0, 0, 0.008), segs_major=22)

    # Sculpted alabaster palm (extends z = -0.005 to -0.095, width along X ~0.082 m, thickness along Y ~0.026 m)
    palm_rings = [
        (-0.004, 0.028, 0.018,  0.000, 0.000),
        (-0.022, 0.036, 0.017, -0.001, s_sign * 0.003),
        (-0.052, 0.042, 0.015, -0.002, s_sign * 0.002),
        (-0.082, 0.043, 0.013, -0.001, 0.000),
        (-0.094, 0.038, 0.011,  0.000, 0.000),
    ]
    _make_loft_object(f"Palm_{side_tag}", palm_rings, mats["alabaster"], parent=wrist_joint, segments=20)

    # Subtle bronze metacarpal knuckle bar accent on dorsal/palm transition
    _make_sphere_object(
        f"Thenar_{side_tag}", 1.0, (0.019, 0.015, 0.028), mats["alabaster"],
        parent=wrist_joint, location=(s_sign * 0.024, -0.008, -0.036), segs=14, rings=10,
    )

    finger_joints = {}

    # Four fingers: index (closest to radial/thumb side = s_sign), middle, ring, pinky
    finger_specs = [
        ("index",   s_sign * 0.030, -0.091, 0.042, 0.026, 0.022, 0.0096),
        ("middle",  s_sign * 0.010, -0.094, 0.047, 0.029, 0.023, 0.0098),
        ("ring",   -s_sign * 0.011, -0.092, 0.043, 0.026, 0.022, 0.0092),
        ("pinky",  -s_sign * 0.031, -0.087, 0.034, 0.021, 0.019, 0.0082),
    ]

    for fname, fx, fz, l1, l2, l3, rad in finger_specs:
        # MCP joint (2 DOF: flexion + splay)
        mcp = _make_empty(f"Hand_{side_tag}_{fname}_MCP", parent=wrist_joint, location=(fx, 0.0, fz))
        _make_sphere_object(f"Knuckle_{side_tag}_{fname}_MCP", rad * 1.05, (1.0, 1.0, 1.0), mats["bronze"], parent=mcp, segs=12, rings=8)
        _make_capsule_segment(f"Phalanx_{side_tag}_{fname}_Prox", l1, rad, rad * 0.88, mats["alabaster"], parent=mcp, segs=12)

        # PIP joint (1 DOF: flexion)
        pip = _make_empty(f"Hand_{side_tag}_{fname}_PIP", parent=mcp, location=(0.0, 0.0, -l1))
        _make_sphere_object(f"Knuckle_{side_tag}_{fname}_PIP", rad * 0.90, (1.0, 1.0, 1.0), mats["bronze"], parent=pip, segs=10, rings=8)
        _make_capsule_segment(f"Phalanx_{side_tag}_{fname}_Mid", l2, rad * 0.86, rad * 0.78, mats["alabaster"], parent=pip, segs=12)

        # DIP joint (1 DOF: flexion)
        dip = _make_empty(f"Hand_{side_tag}_{fname}_DIP", parent=pip, location=(0.0, 0.0, -l2))
        _make_sphere_object(f"Knuckle_{side_tag}_{fname}_DIP", rad * 0.78, (1.0, 1.0, 1.0), mats["bronze"], parent=dip, segs=10, rings=6)
        _make_capsule_segment(f"Phalanx_{side_tag}_{fname}_Dist", l3, rad * 0.76, rad * 0.62, mats["alabaster"], parent=dip, segs=12)

        finger_joints[fname] = (mcp, pip, dip)

    # Opposable Thumb (CMC 2-DOF + MCP 1-DOF + IP 1-DOF)
    # Mounted on radial base of palm, angled outward toward s_sign * X and slightly forward (-Y)
    thumb_base = _make_empty(
        f"Hand_{side_tag}_thumb_Base",
        parent=wrist_joint,
        location=(s_sign * 0.036, -0.008, -0.030),
        rotation=(math.radians(-16), -s_sign * math.radians(14), s_sign * math.radians(22)),
    )
    cmc = _make_empty(f"Hand_{side_tag}_thumb_CMC", parent=thumb_base, location=(0, 0, 0))
    _make_sphere_object(f"Knuckle_{side_tag}_thumb_CMC", 0.0115, (1.0, 1.0, 1.0), mats["bronze"], parent=cmc, segs=12, rings=8)
    _make_capsule_segment(f"Phalanx_{side_tag}_thumb_Meta", 0.036, 0.0115, 0.0105, mats["alabaster"], parent=cmc, segs=12)

    tmcp = _make_empty(f"Hand_{side_tag}_thumb_MCP", parent=cmc, location=(0.0, 0.0, -0.036))
    _make_sphere_object(f"Knuckle_{side_tag}_thumb_MCP", 0.0105, (1.0, 1.0, 1.0), mats["bronze"], parent=tmcp, segs=10, rings=8)
    _make_capsule_segment(f"Phalanx_{side_tag}_thumb_Prox", 0.031, 0.0105, 0.0094, mats["alabaster"], parent=tmcp, segs=12)

    tip = _make_empty(f"Hand_{side_tag}_thumb_IP", parent=tmcp, location=(0.0, 0.0, -0.031))
    _make_sphere_object(f"Knuckle_{side_tag}_thumb_IP", 0.0092, (1.0, 1.0, 1.0), mats["bronze"], parent=tip, segs=10, rings=6)
    _make_capsule_segment(f"Phalanx_{side_tag}_thumb_Dist", 0.025, 0.0092, 0.0076, mats["alabaster"], parent=tip, segs=12)

    finger_joints["thumb"] = (cmc, tmcp, tip)
    return finger_joints


def _build_arm(torso_joint, side_tag, s_sign, mats):
    """Build articulated shoulder -> upper arm -> elbow -> forearm -> wrist -> 22-DOF hand."""
    shoulder = _make_empty(f"Shoulder_{side_tag}", parent=torso_joint, location=(s_sign * 0.222, 0.002, 0.562))
    _make_sphere_object(f"Shoulder_Ball_{side_tag}", 0.056, (1.0, 1.0, 1.0), mats["bronze"], parent=shoulder, segs=18, rings=12)
    _make_torus_ring(f"Shoulder_Collar_{side_tag}", 0.058, 0.007, mats["bronze"], parent=shoulder, location=(0, 0, -0.028), segs_major=24)
    _make_capsule_segment(f"UpperArm_{side_tag}", 0.285, 0.050, 0.039, mats["alabaster"], parent=shoulder, location=(0, 0, -0.012), segs=20)

    elbow = _make_empty(f"Elbow_{side_tag}", parent=shoulder, location=(0.0, 0.0, -0.295))
    _make_sphere_object(f"Elbow_Ball_{side_tag}", 0.041, (1.0, 1.0, 1.0), mats["bronze"], parent=elbow, segs=16, rings=10)
    _make_torus_ring(f"Elbow_Ring_{side_tag}", 0.043, 0.0055, mats["bronze"], parent=elbow, location=(0, 0, -0.014), segs_major=22)
    _make_capsule_segment(f"Forearm_{side_tag}", 0.255, 0.040, 0.029, mats["alabaster"], parent=elbow, location=(0, 0, -0.010), segs=20)

    wrist = _make_empty(f"Wrist_{side_tag}", parent=elbow, location=(0.0, 0.0, -0.268))
    fingers = _build_hand_22dof(wrist, side_tag, s_sign, mats)

    return {
        "shoulder": shoulder,
        "elbow": elbow,
        "wrist": wrist,
        "fingers": fingers,
        "s_sign": s_sign,
    }


def build_signer_rig(mats):
    """Build the complete sculpted alabaster signer hierarchy grounded at Z = 0.0 m."""
    root = _make_empty("Signer_Root", location=(0.0, 0.0, 0.0))
    _build_pedestal(root, mats)
    torso_joint, neck_joint = _build_torso_and_head(root, mats)
    # Right side = -X (facing -Y), Left side = +X
    right_arm = _build_arm(torso_joint, "R", -1.0, mats)
    left_arm = _build_arm(torso_joint, "L", 1.0, mats)
    return {
        "root": root,
        "torso": torso_joint,
        "neck": neck_joint,
        "R": right_arm,
        "L": left_arm,
    }


# ---------------------------------------------------------------------------
# Luminous 3D Tapered Ribbon / Tube Motion Trails with Chevron Tips
# ---------------------------------------------------------------------------

def _catmull_rom_chain(points, samples_per_seg=10):
    pts = [Vector(p) for p in points]
    if len(pts) < 2:
        return pts
    if len(pts) == 2:
        return [pts[0].lerp(pts[1], i / samples_per_seg) for i in range(samples_per_seg + 1)]
    ext = [pts[0] + (pts[0] - pts[1])] + pts + [pts[-1] + (pts[-1] - pts[-2])]
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        n = samples_per_seg
        for step in range(n + (1 if i == len(ext) - 3 else 0)):
            t = step / n
            t2 = t * t
            t3 = t2 * t
            v = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append(v)
    return out


def build_motion_trail(name, control_points, material, parent=None, radius_max=0.011, ribbon_aspect=1.8, add_chevron=True):
    """
    Create a smooth beveled 3D tapered ribbon/tube tracing `control_points` (in Blender Z-up metres)
    with a crisp sculpted 3D chevron arrowhead at the endpoint showing direction of motion.
    """
    if not control_points or len(control_points) < 2:
        return None
    pts = _catmull_rom_chain(control_points, samples_per_seg=10)
    n = len(pts)
    bm = bmesh.new()

    # Parallel-transport Frenet frames to prevent ribbon twist flips
    tangents = []
    for i in range(n):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        if t.length < 1e-6:
            t = Vector((1, 0, 0))
        tangents.append(t)

    up_ref = Vector((0, 0, 1)) if abs(tangents[0].z) < 0.9 else Vector((1, 0, 0))
    normal = tangents[0].cross(up_ref).normalized()
    binormal = tangents[0].cross(normal).normalized()

    segs = 10
    rings = []
    for i in range(n):
        t = tangents[i]
        if i > 0:
            rot_q = tangents[i - 1].rotation_difference(t)
            normal = (rot_q @ normal).normalized()
            binormal = t.cross(normal).normalized()
        u = i / max(1, n - 1)
        # Smooth taper: delicate tail -> bold body -> crisp taper into arrowhead
        taper = math.sin(min(1.0, u * 1.15) * math.pi * 0.5) * (1.0 - 0.35 * max(0.0, (u - 0.75) / 0.25))
        r = max(0.0022, radius_max * (0.28 + 0.72 * taper))
        row = []
        for j in range(segs):
            th = (2.0 * math.pi * j) / segs
            offset = normal * (r * ribbon_aspect * math.cos(th)) + binormal * (r * 0.65 * math.sin(th))
            row.append(bm.verts.new(pts[i] + offset))
        rings.append(row)

    for i in range(n - 1):
        a = rings[i]
        b = rings[i + 1]
        for j in range(segs):
            nj = (j + 1) % segs
            bm.faces.new((a[j], a[nj], b[nj], b[j]))

    # Cap start
    vc0 = bm.verts.new(pts[0])
    for j in range(segs):
        nj = (j + 1) % segs
        bm.faces.new((rings[0][nj], rings[0][j], vc0))

    # Cap end
    vc1 = bm.verts.new(pts[-1])
    for j in range(segs):
        nj = (j + 1) % segs
        bm.faces.new((rings[-1][j], rings[-1][nj], vc1))

    # Sculpted directional 3D arrowhead cone at the end of the motion path
    if add_chevron:
        end_p = pts[-1]
        t_end = tangents[-1]
        n_end = normal
        b_end = binormal
        tip = end_p + t_end * (radius_max * 4.4)
        base_center = end_p - t_end * (radius_max * 0.6)
        cone_r = radius_max * 2.2
        cone_ring = []
        for j in range(segs):
            th = (2.0 * math.pi * j) / segs
            off = n_end * (cone_r * math.cos(th)) + b_end * (cone_r * 0.78 * math.sin(th))
            cone_ring.append(bm.verts.new(base_center + off))
        v_tip = bm.verts.new(tip)
        v_base = bm.verts.new(base_center)
        for j in range(segs):
            nj = (j + 1) % segs
            bm.faces.new((cone_ring[j], cone_ring[nj], v_tip))
            bm.faces.new((cone_ring[nj], cone_ring[j], v_base))

    return _finalize_mesh_object(name, bm, material, parent=parent, smooth=True)


# ---------------------------------------------------------------------------
# Pose & Keyframe Animation Application
# ---------------------------------------------------------------------------

def _deg3(vec):
    return Euler((math.radians(vec[0]), math.radians(vec[1]), math.radians(vec[2])), "XYZ")


def _apply_handshape(arm, handshape_spec, frame):
    if isinstance(handshape_spec, str):
        hs = HANDSHAPES.get(handshape_spec, HANDSHAPES["RELAXED"])
    elif isinstance(handshape_spec, dict):
        hs = {**HANDSHAPES["RELAXED"], **handshape_spec}
    else:
        hs = HANDSHAPES["RELAXED"]

    s = arm["s_sign"]
    fingers = arm["fingers"]
    for fname in ("index", "middle", "ring", "pinky"):
        mcp_flex, mcp_splay, pip_flex, dip_flex = hs[fname]
        mcp, pip, dip = fingers[fname]
        mcp.rotation_euler = Euler((
            math.radians(-mcp_flex),
            -s * math.radians(mcp_splay),
            0.0,
        ), "XYZ")
        pip.rotation_euler = Euler((math.radians(-pip_flex), 0.0, 0.0), "XYZ")
        dip.rotation_euler = Euler((math.radians(-dip_flex), 0.0, 0.0), "XYZ")
        mcp.keyframe_insert(data_path="rotation_euler", frame=frame)
        pip.keyframe_insert(data_path="rotation_euler", frame=frame)
        dip.keyframe_insert(data_path="rotation_euler", frame=frame)

    cmc_opp, cmc_abd, tmcp_flex, tip_flex = hs["thumb"]
    cmc, tmcp, tip = fingers["thumb"]
    cmc.rotation_euler = Euler((
        math.radians(-cmc_opp),
        -s * math.radians(cmc_abd),
        s * math.radians(cmc_opp * 0.45),
    ), "XYZ")
    tmcp.rotation_euler = Euler((math.radians(-tmcp_flex), 0.0, 0.0), "XYZ")
    tip.rotation_euler = Euler((math.radians(-tip_flex), 0.0, 0.0), "XYZ")
    cmc.keyframe_insert(data_path="rotation_euler", frame=frame)
    tmcp.keyframe_insert(data_path="rotation_euler", frame=frame)
    tip.keyframe_insert(data_path="rotation_euler", frame=frame)


def _set_bezier_interpolation():
    for action in bpy.data.actions:
        # Blender 4.x uses action.fcurves; Blender 5.x layered actions store fcurves in channelbags
        fcurves = []
        if hasattr(action, "fcurves") and action.fcurves is not None:
            fcurves.extend(action.fcurves)
        if hasattr(action, "layers"):
            for layer in action.layers:
                for strip in getattr(layer, "strips", []):
                    for bag in getattr(strip, "channelbags", []):
                        fcurves.extend(getattr(bag, "fcurves", []))
        for fc in fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "BEZIER"
                kp.handle_left_type = "AUTO_CLAMPED"
                kp.handle_right_type = "AUTO_CLAMPED"


def apply_sign_keyframes(rig, keyframes):
    """
    Apply a list of pose dictionaries across frames 1..60.
    Supported keys per keyframe dict:
      - frame: int (1..60)
      - torso: (rx, ry, rz) deg
      - neck: (rx, ry, rz) deg
      - r_shoulder, r_elbow, r_wrist: (rx, ry, rz) deg
      - l_shoulder, l_elbow, l_wrist: (rx, ry, rz) deg
      - r_handshape: str (key in HANDSHAPES) or custom finger dict
      - l_handshape: str (key in HANDSHAPES) or custom finger dict
    """
    defaults = {
        "torso": (0, 0, 0),
        "neck": (0, 0, 0),
        "r_shoulder": (-14, 10, 8),
        "r_elbow": (-36, 0, -14),
        "r_wrist": (0, 0, 0),
        "r_handshape": "RELAXED",
        "l_shoulder": (-14, -10, -8),
        "l_elbow": (-36, 0, 14),
        "l_wrist": (0, 0, 0),
        "l_handshape": "RELAXED",
    }

    for kf in sorted(keyframes, key=lambda d: d["frame"]):
        f = int(kf["frame"])
        pose = {**defaults, **kf}

        rig["torso"].rotation_euler = _deg3(pose["torso"])
        rig["torso"].keyframe_insert(data_path="rotation_euler", frame=f)

        rig["neck"].rotation_euler = _deg3(pose["neck"])
        rig["neck"].keyframe_insert(data_path="rotation_euler", frame=f)

        for prefix, side in (("r", "R"), ("l", "L")):
            arm = rig[side]
            arm["shoulder"].rotation_euler = _deg3(pose[f"{prefix}_shoulder"])
            arm["shoulder"].keyframe_insert(data_path="rotation_euler", frame=f)

            arm["elbow"].rotation_euler = _deg3(pose[f"{prefix}_elbow"])
            arm["elbow"].keyframe_insert(data_path="rotation_euler", frame=f)

            arm["wrist"].rotation_euler = _deg3(pose[f"{prefix}_wrist"])
            arm["wrist"].keyframe_insert(data_path="rotation_euler", frame=f)

            _apply_handshape(arm, pose[f"{prefix}_handshape"], f)

    _set_bezier_interpolation()


# ---------------------------------------------------------------------------
# High-Level Scene Builder & glTF 2.0 Exporter
# ---------------------------------------------------------------------------

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _glb_to_embedded_gltf(glb_path, gltf_path):
    """Losslessly convert a self-contained GLB 2.0 binary into an embedded UTF-8 glTF 2.0 JSON file."""
    with open(glb_path, "rb") as f:
        data = f.read()
    magic, version, total_len = struct.unpack_from("<III", data, 0)
    if magic != 0x46546C67 or version != 2:
        raise ValueError("Not a valid GLB 2.0 file")
    json_len, json_type = struct.unpack_from("<II", data, 12)
    if json_type != 0x4E4F534A:
        raise ValueError("Missing GLB JSON chunk")
    doc = json.loads(data[20:20 + json_len].decode("utf-8"))
    bin_off = 20 + json_len
    bin_chunk = b""
    if bin_off + 8 <= len(data):
        bin_len, bin_type = struct.unpack_from("<II", data, bin_off)
        if bin_type == 0x004E4942:
            bin_chunk = data[bin_off + 8:bin_off + 8 + bin_len]
    if isinstance(doc.get("buffers"), list) and len(doc["buffers"]) == 1:
        exact_len = doc["buffers"][0]["byteLength"]
        raw = bin_chunk[:exact_len]
        doc["buffers"][0] = {
            "byteLength": exact_len,
            "uri": "data:application/octet-stream;base64," + base64.b64encode(raw).decode("ascii"),
        }
    with open(gltf_path, "w", encoding="utf-8", newline="\n") as out:
        json.dump(doc, out, separators=(",", ":"))
        out.write("\n")


def _calibration_band(root, bronze):
    """A single mesh of small inlaid graduation marks on the slate footing."""
    from math import sin,cos,tau
    bm = bmesh.new()
    def radius(z):
        return .295-(z-.072)*.020/.113
    def strip(rows, loop=False):
        rings = [[bm.verts.new(v) for v in row] for row in rows]
        for a,b in zip(rings,rings[1:] + ([rings[0]] if loop else [])):
            for j in range(4):
                k = (j+1)%4
                bm.faces.new((a[j],a[k],b[k],b[j]))
        if not loop:
            bm.faces.new(tuple(reversed(rings[0])))
            bm.faces.new(tuple(rings[-1]))
    # The two fine rails follow the actual 32 facets of the pedestal.
    for h in (.097, .154):
        profile = ((-.0024,-.002),(.0027,-.002),(.0027,.002),(-.0024,.002))
        strip([[(cos(a)*(radius(h+v)+d),sin(a)*(radius(h+v)+d),h+v)
                for d,v in profile] for a in [i*tau/32 for i in range(32)]], True)
    # A longer index every fourth mark and a short diamond between.
    for i in range(64):
        a = i*tau/64
        s,c = sin(a),cos(a)
        length = .017 if i%4==0 else (.009 if i%2==0 else .0055)
        width = .0057 if i%4==0 else .0037
        def vertex(u,v,d):
            h = .1255 + v
            r = radius(h)*(1 if i%2==0 else cos(tau/64)) + d
            return c*r-s*u,s*r+c*u,h
        diamond = [(0,-length),(width,0),(0,length),(-width,0)]
        strip([[vertex(u*q,v*q,d) for u,v in diamond]
               for d,q in ((-.002,1),(.002,1),(.0034,.69))])
    return _finalize_mesh_object("Pedestal_Bronze_Graduations",bm,bronze,
                                 parent=root,smooth=False)


def _trail_finish(mats):
    """Preserve hue against the ivory torso in bright studio lighting."""
    for key,col in [("gold_trail",(1,.286,.013,1)),("cyan_trail",(.012,.64,.91,1))]:
        bsdf = mats[key].node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = col
        bsdf.inputs["Emission Color"].default_value = col
        bsdf.inputs["Emission Strength"].default_value = 1.16
        bsdf.inputs["Roughness"].default_value = .31


def _stabilize_export():
    """Use a stable face order for Blender's hash-ordered UV spheres."""
    for obj in bpy.context.scene.objects:
        if obj.type!="MESH" or not obj.name.startswith(
                ("Knuckle_","Mannequin_Ear_","Wrist_Ball_","Shoulder_Ball_",
                 "Thenar_","Elbow_Ball_")):
            continue
        mesh = obj.data
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bm.verts.index_update()
        ordered=sorted(bm.faces,key=lambda f:tuple(sorted(v.index for v in f.verts)))
        rank={f:i for i,f in enumerate(ordered)}
        bm.faces.sort(key=rank.get)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
    for image in bpy.data.images:
        if image.packed_file:
            image.filepath_raw = "//"+image.name+".jpg"


def build_sign_scene(
    keyframes,
    out_gltf=None,
    right_trail_pts=None,
    left_trail_pts=None,
    frame_start=1,
    frame_end=60,
    apex_frame=30,
    fps=24,
    tex_size=256,
    export_format="GLTF_EMBEDDED",
):
    """
    Build a complete animated ASL sign scene on the shared sculpted alabaster mannequin,
    generate luminous 3D motion trail arcs, set active frame to `apex_frame` (frame 30)
    so static Cycles portraits capture the peak expressive sign pose, and export glTF 2.0.
    """
    clear_scene()
    scene = bpy.context.scene
    scene.render.fps = fps
    scene.frame_start = frame_start
    scene.frame_end = frame_end

    mats = create_atlas_materials(tex_size=tex_size)
    rig = build_signer_rig(mats)
    apply_sign_keyframes(rig, keyframes)

    # Add luminous gold (dominant right hand) and cyan (left hand) 3D motion trail ribbons
    if right_trail_pts:
        if isinstance(right_trail_pts[0][0], (list, tuple)):
            for idx, pts in enumerate(right_trail_pts):
                build_motion_trail(f"Trail_Gold_Right_{idx+1}", pts, mats["gold_trail"], parent=rig["root"])
        else:
            build_motion_trail("Trail_Gold_Right", right_trail_pts, mats["gold_trail"], parent=rig["root"])

    if left_trail_pts:
        if isinstance(left_trail_pts[0][0], (list, tuple)):
            for idx, pts in enumerate(left_trail_pts):
                build_motion_trail(f"Trail_Cyan_Left_{idx+1}", pts, mats["cyan_trail"], parent=rig["root"])
        else:
            build_motion_trail("Trail_Cyan_Left", left_trail_pts, mats["cyan_trail"], parent=rig["root"])

    # Set apex frame active so Blender Cycles portrait renders & glTF initial node poses show the peak sign!
    scene.frame_set(apex_frame)
    bpy.context.view_layer.update()

    if out_gltf:
        # Keep the low-level scene builder usable by custom exporters that finish
        # their own pedestal. Apply this treatment once on our export path only.
        _calibration_band(rig["root"], mats["bronze"])
        _trail_finish(mats)
        _stabilize_export()
        bpy.context.view_layer.update()
        os.makedirs(os.path.dirname(os.path.abspath(out_gltf)), exist_ok=True)
        want_embedded = (export_format == "GLTF_EMBEDDED") or out_gltf.lower().endswith(".gltf")
        tmp_glb = None
        target_path = out_gltf
        if want_embedded:
            tf = tempfile.NamedTemporaryFile(suffix=".glb", delete=False)
            tmp_glb = tf.name
            tf.close()
            target_path = tmp_glb
        try:
            export_kwargs = dict(
                filepath=target_path,
                export_format="GLB",
                export_yup=True,
                export_apply=False,
                # Still viewers should show the same pose as the Cycles portrait.
                export_current_frame=True,
                export_animations=True,
                export_animation_mode="SCENE",
                export_anim_scene_split_object=False,
                export_nla_strips=False,
                export_frame_range=True,
                export_frame_step=1,
                export_force_sampling=True,
                export_bake_animation=True,
                export_texcoords=True,
                export_normals=True,
                export_materials="EXPORT",
                export_cameras=False,
                export_lights=False,
                export_image_format="JPEG",
            )
            op_props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
            filtered = {k: v for k, v in export_kwargs.items() if k in op_props}
            bpy.ops.export_scene.gltf(**filtered)
            if want_embedded and tmp_glb:
                _glb_to_embedded_gltf(tmp_glb, out_gltf)
        finally:
            if tmp_glb and os.path.exists(tmp_glb):
                os.remove(tmp_glb)

    return rig, mats


def render_studio_preview(out_jpg, res=(1280, 720), samples=48, cam_loc=(0.64, -3.05, 0.96), target=(-0.03, 0.0, 0.74)):
    """Render a crisp dark-slate museum 3-point Cycles preview JPEG (used for hero shots or local QA)."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = res[0]
    scene.render.resolution_y = res[1]
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 92
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    scene.view_settings.exposure = 0.10

    # Dark museum studio cyclorama world
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.022, 0.026, 0.036, 1.0)
        bg.inputs["Strength"].default_value = 0.65

    # Matte dark-slate studio floor disc (visual backdrop only)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=4.0, depth=0.02, location=(0, 0, -0.011))
    floor = bpy.context.active_object
    floor.name = "Studio_Floor_Backdrop"
    fmat = bpy.data.materials.new("StudioFloorMat")
    fmat.use_nodes = True
    fbsdf = fmat.node_tree.nodes.get("Principled BSDF")
    _set_bsdf_input(fbsdf, ["Base Color"], (0.024, 0.028, 0.038, 1.0))
    _set_bsdf_input(fbsdf, ["Roughness"], 0.48)
    floor.data.materials.append(fmat)

    # 3-point museum softbox lighting calibrated for warm alabaster + brushed bronze
    def add_area(name, loc, aim, energy, size, color):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = color
        lobj = bpy.data.objects.new(name=name, object_data=ldata)
        bpy.context.collection.objects.link(lobj)
        lobj.location = loc
        direction = Vector(aim) - Vector(loc)
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return lobj

    add_area("Key_Softbox",  (-1.85, -1.75, 2.25), target, 195.0, 1.8, (1.0, 0.96, 0.91))
    add_area("Fill_Softbox", ( 2.10, -1.35, 1.45), target,  75.0, 2.2, (0.82, 0.90, 1.0))
    add_area("Rim_Softbox",  ( 0.85,  2.10, 2.15), target, 180.0, 1.5, (0.98, 0.86, 0.68))

    # Camera
    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 44.0
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = cam_loc
    cam_dir = Vector(target) - Vector(cam_loc)
    cam_obj.rotation_euler = cam_dir.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    os.makedirs(os.path.dirname(os.path.abspath(out_jpg)), exist_ok=True)
    scene.render.filepath = out_jpg
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    # Self-test: build a sample HELLO sign into a temporary path when invoked with `-- --test <out.gltf>`
    import sys
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if len(argv) >= 2 and argv[0] == "--test":
        out_path = argv[1]
        hello_keyframes = [
            {"frame": 1,  "r_shoulder": (-16, 10, 8), "r_elbow": (-36, 0, -10), "r_wrist": (0, 0, 0), "r_handshape": "RELAXED",
                          "l_shoulder": (-14, -10, -8), "l_elbow": (-30, 0, 10), "l_handshape": "RELAXED"},
            {"frame": 18, "r_shoulder": (-62, 26, -16), "r_elbow": (-118, 0, 12), "r_wrist": (8, 6, -10), "r_handshape": "FLAT_B",
                          "neck": (2, 0, -4)},
            {"frame": 30, "r_shoulder": (-74, 38, -22), "r_elbow": (-86, 0, 10), "r_wrist": (12, 8, -14), "r_handshape": "FLAT_B",
                          "neck": (4, 0, -7)},
            {"frame": 45, "r_shoulder": (-68, 48, -28), "r_elbow": (-56, 0, 6), "r_wrist": (8, 6, -10), "r_handshape": "FLAT_B",
                          "neck": (2, 0, -4)},
            {"frame": 60, "r_shoulder": (-16, 10, 8), "r_elbow": (-36, 0, -10), "r_wrist": (0, 0, 0), "r_handshape": "RELAXED",
                          "l_shoulder": (-14, -10, -8), "l_elbow": (-30, 0, 10), "l_handshape": "RELAXED"},
        ]
        hello_trail = [
            (-0.11, -0.14, 1.24),
            (-0.22, -0.24, 1.28),
            (-0.36, -0.32, 1.30),
            (-0.48, -0.36, 1.26),
        ]
        build_sign_scene(
            keyframes=hello_keyframes,
            out_gltf=out_path,
            right_trail_pts=hello_trail,
            apex_frame=30,
        )
        if len(argv) >= 4 and argv[2] == "--render":
            render_studio_preview(argv[3], res=(1280, 720), samples=36)
        print(f"OK: exported test sign to {out_path}")
