"""Reproducible Blender build script for ASL sign s020 (HOME — Mouth to Cheek Arc).

The dominant right hand closes into a pinched-O, touches the fingertips lightly beside the
mouth, then hops in a small curved arc outward and up to touch the upper cheek at the apex
(frame 30). The left arm rests relaxed at the side.
Archive Builder, CC0-1.0.

Run: blender -b --factory-startup -P parts/s020/build.py -- --out parts/s020/part.gltf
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

# Pinched-O rising in front of the chin
APPROACH = {"r_shoulder": (-90, 30, -6), "r_elbow": (-112, 0, 10), "r_wrist": (-4, -4, 136), "r_handshape": "PINCH_O"}
# Fingertips touching beside the mouth
MOUTH = {"r_shoulder": (-92, 36, -2), "r_elbow": (-118, 0, 10), "r_wrist": (-4, -4, 136), "r_handshape": "PINCH_O"}
# Lifted off the face mid-hop
HOP = {"r_shoulder": (-100, 22, -6), "r_elbow": (-114, 0, 10), "r_wrist": (-4, -4, 136), "r_handshape": "PINCH_O"}
# Fingertips touching the upper cheek
CHEEK = {"r_shoulder": (-104, 16, -10), "r_elbow": (-124, 0, 10), "r_wrist": (-4, -4, 136), "r_handshape": "PINCH_O"}

KEYFRAMES = [
    {"frame": 1, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
    {"frame": 12, "torso": (1, 0, 0), "neck": (1, 0, 0), **APPROACH, **SETTLED_LEFT},
    {"frame": 18, "torso": (1, 0, 0), "neck": (2, 0, 2), **MOUTH, **SETTLED_LEFT},
    {"frame": 24, "torso": (1, 0, 0), "neck": (1, 0, 3), **HOP, **SETTLED_LEFT},
    {"frame": 30, "torso": (1, 0, 0), "neck": (1, -2, 5), **CHEEK, **SETTLED_LEFT},
    {"frame": 40, "torso": (1, 0, 0), "neck": (1, -2, 4), **CHEEK, **SETTLED_LEFT},
    {"frame": 60, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
]

RIGHT_TRAIL_PTS = [
    (-0.05, -0.215, 1.2),
    (-0.095, -0.245, 1.25),
    (-0.145, -0.215, 1.28),
    (-0.165, -0.165, 1.275),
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
    print(f"OK: built s020 -> {target}")
