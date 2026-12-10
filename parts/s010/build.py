"""Reproducible Blender build script for ASL sign s010 (FUTURE — Forward Cheek Horizon Arc).

The dominant right flat-B hand starts edge-forward beside the right cheek, then sweeps
decisively forward and slightly up along an elevated golden horizon arc, reaching full
extension at the apex (frame 30) before easing back to rest.
Archive Builder, CC0-1.0.

Run: blender -b --factory-startup -P parts/s010/build.py -- --out parts/s010/part.gltf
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

# Flat-B hand edge-forward beside the right cheek
CHEEK = {"r_shoulder": (-70, 28, -12), "r_elbow": (-122, 0, 0), "r_wrist": (-6, -6, 134), "r_handshape": "FLAT_B"}
# Leaving the cheek, travelling forward
MID = {"r_shoulder": (-85, 20, -8), "r_elbow": (-90, 0, 0), "r_wrist": (-6, -6, 134), "r_handshape": "FLAT_B"}
# Full forward extension toward the horizon
AHEAD = {"r_shoulder": (-95, 10, -6), "r_elbow": (-35, 0, 0), "r_wrist": (-6, -6, 134), "r_handshape": "FLAT_B"}

KEYFRAMES = [
    {"frame": 1, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
    {"frame": 14, "torso": (0, 0, -1), "neck": (2, 0, -3), **CHEEK, **SETTLED_LEFT},
    {"frame": 20, "torso": (1, 0, -1), "neck": (1, 0, -3), **CHEEK, **SETTLED_LEFT},
    {"frame": 25, "torso": (2, 0, -1), "neck": (-1, 0, -2), **MID, **SETTLED_LEFT},
    {"frame": 30, "torso": (3, 0, 0), "neck": (-3, 0, 0), **AHEAD, **SETTLED_LEFT},
    {"frame": 40, "torso": (3, 0, 0), "neck": (-3, 0, 0), **AHEAD, **SETTLED_LEFT},
    {"frame": 60, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
]

RIGHT_TRAIL_PTS = [
    (-0.235, -0.230, 1.160),
    (-0.225, -0.335, 1.225),
    (-0.240, -0.460, 1.240),
    (-0.275, -0.590, 1.195),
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
    print(f"OK: built s010 -> {target}")
