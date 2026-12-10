"""Reproducible Blender build script for ASL sign s017 (PLEASE — Circular Chest Glide).

The dominant right open hand rests flat over the sternum and glides in an unhurried clockwise
circle on the chest, twice, passing the lower edge of the orbit around the apex (frame 30),
traced by a closed golden ring. The left arm rests relaxed at the side.
Archive Builder, CC0-1.0.

Run: blender -b --factory-startup -P parts/s017/build.py -- --out parts/s017/part.gltf
"""

import os
import sys

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RIG_DIR = os.path.join(REPO_ROOT, "tools", "rig")
if RIG_DIR not in sys.path:
    sys.path.insert(0, RIG_DIR)

from signer_rig import build_sign_scene  # noqa: E402

REST_RIGHT = {"r_shoulder": (-10, 6, 6), "r_elbow": (-32, 0, 0), "r_wrist": (4, 0, 58), "r_handshape": "RELAXED"}
REST_LEFT = {"l_shoulder": (-10, -6, -6), "l_elbow": (-32, 0, 0), "l_wrist": (4, 0, -58), "l_handshape": "RELAXED"}
SETTLED_LEFT = {"l_shoulder": (-12, -8, -6), "l_elbow": (-36, 0, 0), "l_wrist": (5, 0, -62), "l_handshape": "RELAXED"}

# Hand on the upper chest
TOP = {"r_shoulder": (-44, 45, 25), "r_elbow": (-126, 0, 25), "r_wrist": (-6, 82, 18), "r_handshape": "FLAT_OPEN"}
# Hand toward the left side of the sternum
MEDIAL = {"r_shoulder": (-37, 55, 25), "r_elbow": (-126, 0, 25), "r_wrist": (-6, 82, 18), "r_handshape": "FLAT_OPEN"}
# Hand on the lower chest
BOTTOM = {"r_shoulder": (-30, 45, 25), "r_elbow": (-122, 0, 25), "r_wrist": (-6, 82, 18), "r_handshape": "FLAT_OPEN"}
# Hand toward the right side of the sternum
LATERAL = {"r_shoulder": (-37, 35, 25), "r_elbow": (-124, 0, 25), "r_wrist": (-6, 82, 18), "r_handshape": "FLAT_OPEN"}

KEYFRAMES = [
    {"frame": 1, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
    {"frame": 12, "torso": (1, 0, 0), "neck": (3, 0, 0), **TOP, **SETTLED_LEFT},
    {"frame": 18, "torso": (1, 0, 0), "neck": (3, 0, 1), **MEDIAL, **SETTLED_LEFT},
    {"frame": 24, "torso": (1, 0, 0), "neck": (4, 0, 0), **BOTTOM, **SETTLED_LEFT},
    {"frame": 30, "torso": (2, 0, 0), "neck": (5, 0, -2), **LATERAL, **SETTLED_LEFT},
    {"frame": 36, "torso": (1, 0, 0), "neck": (3, 0, 0), **TOP, **SETTLED_LEFT},
    {"frame": 42, "torso": (1, 0, 0), "neck": (3, 0, 1), **MEDIAL, **SETTLED_LEFT},
    {"frame": 48, "torso": (1, 0, 0), "neck": (3, 0, 0), **BOTTOM, **SETTLED_LEFT},
    {"frame": 60, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
]

RIGHT_TRAIL_PTS = [
    (-0.055, -0.245, 0.99),
    (-0.011, -0.245, 0.976),
    (0.016, -0.245, 0.938),
    (0.016, -0.245, 0.892),
    (-0.011, -0.245, 0.854),
    (-0.055, -0.245, 0.84),
    (-0.099, -0.245, 0.854),
    (-0.126, -0.245, 0.892),
    (-0.126, -0.245, 0.938),
    (-0.099, -0.245, 0.976),
]


def _parse_out_arg(argv):
    args = argv[argv.index("--") + 1:] if "--" in argv else []
    for i, a in enumerate(args):
        if a == "--out" and i + 1 < len(args):
            return args[i + 1]
        if a.startswith("--out="):
            return a.split("=", 1)[1]
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), "part.gltf")


def build(out_gltf=None):
    return build_sign_scene(
        keyframes=KEYFRAMES,
        out_gltf=out_gltf,
        right_trail_pts=RIGHT_TRAIL_PTS,
        frame_start=1,
        frame_end=60,
        apex_frame=30,
        fps=24,
        tex_size=256,
        export_format="GLTF_EMBEDDED",
    )


if __name__ == "__main__":
    target = _parse_out_arg(sys.argv)
    build(out_gltf=target)
    print(f"OK: built s017 -> {target}")
