"""Reproducible Blender build script for ASL sign s006 (LEARN — Lift From Palm to Forehead).

The non-dominant left hand holds an upturned open palm in front of the chest. The dominant
right hand drops onto that palm as an open hand, gathers into a pinched-O, then lifts along a
soaring golden arc to touch the forehead (apex, frame 30) before settling back.
Archive Builder, CC0-1.0.

Run: blender -b --factory-startup -P parts/s006/build.py -- --out parts/s006/part.gltf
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

# Left open palm turned up in front of the lower chest
PALM_LEFT = {"l_shoulder": (-28, -10, -14), "l_elbow": (-84, 0, 0), "l_wrist": (-6, -82, -18), "l_handshape": "FLAT_OPEN"}

# Right open hand hovering above the left palm
HOVER = {"r_shoulder": (-26, -6, 14), "r_elbow": (-96, 0, 18), "r_wrist": (40, 50, 140), "r_handshape": "FLAT_OPEN"}
# Right hand gathered into a pinched-O on the palm
GATHER = {"r_shoulder": (-24, -6, 14), "r_elbow": (-88, 0, 18), "r_wrist": (40, 50, 140), "r_handshape": "PINCH_O"}
# Rising past the chin
RISE = {"r_shoulder": (-70, 16, 2), "r_elbow": (-110, 0, 16), "r_wrist": (40, 20, 138), "r_handshape": "PINCH_O"}
# Pinched-O fingertips on the forehead (apex)
FOREHEAD = {"r_shoulder": (-110, 22, -6), "r_elbow": (-88, 0, 10), "r_wrist": (-4, -4, 136), "r_handshape": "PINCH_O"}

KEYFRAMES = [
    {"frame": 1, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
    {"frame": 10, "torso": (1, 0, 0), "neck": (4, 0, 2), **HOVER, **PALM_LEFT},
    {"frame": 16, "torso": (2, 0, 0), "neck": (6, 0, 2), **GATHER, **PALM_LEFT},
    {"frame": 23, "torso": (1, 0, 0), "neck": (2, 0, 0), **RISE, **PALM_LEFT},
    {"frame": 30, "torso": (0, 0, -1), "neck": (-4, 0, -2), **FOREHEAD, **PALM_LEFT},
    {"frame": 40, "torso": (0, 0, -1), "neck": (-3, 0, -2), **FOREHEAD, **PALM_LEFT},
    {"frame": 50, "torso": (0, 0, 0), "neck": (0, 0, 0), **RISE, **REST_LEFT},
    {"frame": 60, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
]

# Soaring golden arc: from the left palm up and out, curling in to the forehead.
RIGHT_TRAIL_PTS = [
    (0.000, -0.360, 0.840),
    (-0.085, -0.400, 0.960),
    (-0.130, -0.380, 1.100),
    (-0.115, -0.310, 1.220),
    (-0.075, -0.235, 1.300),
]
# Short cyan cradle under the left palm.
LEFT_TRAIL_PTS = [
    (0.225, -0.350, 0.750),
    (0.160, -0.410, 0.755),
    (0.090, -0.410, 0.765),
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
        left_trail_pts=LEFT_TRAIL_PTS,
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
    print(f"OK: built s006 -> {target}")
