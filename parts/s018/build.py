"""Reproducible Blender build script for ASL sign s018 (YES — Decisive Wrist Nod).

The dominant right S-fist is held at shoulder height in front of the right shoulder and nods
forward and back from the wrist twice, the second nod landing on the apex (frame 30), echoed
by a small affirmative head nod. The left arm rests relaxed at the side.
Archive Builder, CC0-1.0.

Run: blender -b --factory-startup -P parts/s018/build.py -- --out parts/s018/part.gltf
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

# S-fist upright in front of the right shoulder
UP = {"r_shoulder": (-60, -2, -24), "r_elbow": (-112, 0, 0), "r_wrist": (-10, -6, 134), "r_handshape": "FIST_S"}
# S-fist flexed forward at the wrist (the nod)
NOD = {"r_shoulder": (-59, -2, -24), "r_elbow": (-110, 0, 0), "r_wrist": (38, -6, 134), "r_handshape": "FIST_S"}

KEYFRAMES = [
    {"frame": 1, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
    {"frame": 12, "torso": (1, 0, 0), "neck": (0, 0, 0), **UP, **SETTLED_LEFT},
    {"frame": 18, "torso": (1, 0, 0), "neck": (6, 0, 0), **NOD, **SETTLED_LEFT},
    {"frame": 24, "torso": (1, 0, 0), "neck": (0, 0, 0), **UP, **SETTLED_LEFT},
    {"frame": 30, "torso": (2, 0, 0), "neck": (8, 0, 0), **NOD, **SETTLED_LEFT},
    {"frame": 38, "torso": (1, 0, 0), "neck": (0, 0, 0), **UP, **SETTLED_LEFT},
    {"frame": 48, "torso": (1, 0, 0), "neck": (0, 0, 0), **UP, **SETTLED_LEFT},
    {"frame": 60, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
]

RIGHT_TRAIL_PTS = [
    (-0.3, -0.29, 1.17),
    (-0.3, -0.37, 1.16),
    (-0.3, -0.42, 1.12),
    (-0.3, -0.44, 1.06),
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
    print(f"OK: built s018 -> {target}")
