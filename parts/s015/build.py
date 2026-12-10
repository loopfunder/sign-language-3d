"""Reproducible Blender build script for ASL sign s015 (LIGHT — Overhead Radiant Bloom).

The dominant right hand gathers into a pinched-O in front of the right shoulder, rises above
head level and opens crisply into a radiant spread-5 hand at the apex (frame 30), casting an
upward golden burst arc. The left arm rests relaxed at the side.
Archive Builder, CC0-1.0.

Run: blender -b --factory-startup -P parts/s015/build.py -- --out parts/s015/part.gltf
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

# Pinched-O in front of the right shoulder
LOW = {"r_shoulder": (-64, 12, -8), "r_elbow": (-108, 0, 0), "r_wrist": (-4, -4, 136), "r_handshape": "PINCH_O"}
# Pinched-O rising past the head
RISE = {"r_shoulder": (-110, 16, -10), "r_elbow": (-60, 0, 0), "r_wrist": (-4, -4, 136), "r_handshape": "PINCH_O"}
# Spread-5 hand open above the head
BLOOM = {"r_shoulder": (-150, 20, -10), "r_elbow": (-20, 0, 0), "r_wrist": (-4, -4, 136), "r_handshape": {"index": (0, 14, 0, 0), "middle": (0, 4, 0, 0), "ring": (0, -6, 0, 0), "pinky": (0, -16, 0, 0), "thumb": (10, 40, 6, 4)}}

KEYFRAMES = [
    {"frame": 1, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
    {"frame": 12, "torso": (1, 0, 0), "neck": (2, 0, 0), **LOW, **SETTLED_LEFT},
    {"frame": 20, "torso": (0, 0, 0), "neck": (-3, 0, -2), **RISE, **SETTLED_LEFT},
    {"frame": 30, "torso": (-1, 0, 0), "neck": (-8, 0, -4), **BLOOM, **SETTLED_LEFT},
    {"frame": 42, "torso": (-1, 0, 0), "neck": (-7, 0, -4), **BLOOM, **SETTLED_LEFT},
    {"frame": 60, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
]

RIGHT_TRAIL_PTS = [
    (-0.24, -0.345, 1.14),
    (-0.205, -0.335, 1.265),
    (-0.145, -0.295, 1.39),
    (-0.095, -0.25, 1.54),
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
    print(f"OK: built s015 -> {target}")
