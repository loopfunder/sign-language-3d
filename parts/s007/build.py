"""Reproducible Blender build script for ASL sign s007 (WELCOME — Sweeping Inward Gesture).

The dominant right open hand, palm turned up, reaches hospitably forward and out to the right,
holds the invitation at the apex (frame 30), then sweeps inward in a broad golden arc toward the
waist. The left arm rests relaxed at the side.
Archive Builder, CC0-1.0.

Run: blender -b --factory-startup -P parts/s007/build.py -- --out parts/s007/part.gltf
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

# Open palm up, reaching forward and out to the right (the invitation)
EXTEND = {"r_shoulder": (-60, -5, -35), "r_elbow": (-25, 0, 0), "r_wrist": (-6, 82, 18), "r_handshape": "FLAT_OPEN"}
# Mid-sweep, palm up, travelling in toward the body
SWEEP = {"r_shoulder": (-48, 2, -14), "r_elbow": (-60, 0, 0), "r_wrist": (-6, 82, 18), "r_handshape": "FLAT_OPEN"}
# Palm up, arriving in front of the waist
WAIST = {"r_shoulder": (-22, 10, 14), "r_elbow": (-95, 0, 0), "r_wrist": (-6, 82, 18), "r_handshape": "FLAT_OPEN"}

KEYFRAMES = [
    {"frame": 1, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
    {"frame": 18, "torso": (2, 0, -2), "neck": (3, 0, -4), **EXTEND, **SETTLED_LEFT},
    {"frame": 30, "torso": (3, 0, -3), "neck": (5, -2, -6), **EXTEND, **SETTLED_LEFT},
    {"frame": 38, "torso": (2, 0, -1), "neck": (3, -1, -3), **SWEEP, **SETTLED_LEFT},
    {"frame": 46, "torso": (1, 0, 0), "neck": (2, 0, 0), **WAIST, **SETTLED_LEFT},
    {"frame": 60, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
]

RIGHT_TRAIL_PTS = [
    (-0.570, -0.440, 0.820),
    (-0.475, -0.500, 0.855),
    (-0.335, -0.515, 0.865),
    (-0.205, -0.440, 0.840),
    (-0.120, -0.360, 0.815),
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
    print(f"OK: built s007 -> {target}")
