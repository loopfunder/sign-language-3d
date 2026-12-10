"""Reproducible Blender build script for ASL sign s019 (NO — Crisp Two-Finger Snap).

In front of the right shoulder the dominant right hand opens with the index and middle fingers
extended together and the thumb out, then snaps both fingers shut onto the thumb twice, the
second snap landing on the apex (frame 30), with a small negating head turn.
The left arm rests relaxed at the side.
Archive Builder, CC0-1.0.

Run: blender -b --factory-startup -P parts/s019/build.py -- --out parts/s019/part.gltf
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

# Index and middle extended together, thumb out
OPEN = {"r_shoulder": (-60, -2, -24), "r_elbow": (-112, 0, 0), "r_wrist": (-10, -6, 134), "r_handshape": {"index": (3, 4, 4, 2), "middle": (3, -2, 4, 2), "ring": (88, -2, 96, 64), "pinky": (90, -4, 94, 62), "thumb": (20, 30, 10, 6)}}
# Index and middle closed onto the thumb
SNAP = {"r_shoulder": (-59, -2, -24), "r_elbow": (-110, 0, 0), "r_wrist": (-10, -6, 134), "r_handshape": {"index": (54, 0, 62, 42), "middle": (56, 0, 64, 42), "ring": (88, -2, 96, 64), "pinky": (90, -4, 94, 62), "thumb": (64, 8, 34, 34)}}

KEYFRAMES = [
    {"frame": 1, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
    {"frame": 12, "torso": (1, 0, 0), "neck": (0, 0, -5), **OPEN, **SETTLED_LEFT},
    {"frame": 18, "torso": (1, 0, 0), "neck": (1, 0, 5), **SNAP, **SETTLED_LEFT},
    {"frame": 24, "torso": (1, 0, 0), "neck": (0, 0, -5), **OPEN, **SETTLED_LEFT},
    {"frame": 30, "torso": (2, 0, 0), "neck": (2, 0, 6), **SNAP, **SETTLED_LEFT},
    {"frame": 40, "torso": (1, 0, 0), "neck": (0, 0, 0), **SNAP, **SETTLED_LEFT},
    {"frame": 60, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
]

RIGHT_TRAIL_PTS = [
    (-0.3, -0.3, 1.25),
    (-0.3, -0.37, 1.24),
    (-0.3, -0.42, 1.2),
    (-0.3, -0.44, 1.14),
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
    print(f"OK: built s019 -> {target}")
