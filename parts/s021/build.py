"""Reproducible Blender build script for ASL sign s021 (DREAM — Rising Undulating Index).

The dominant right index finger starts at the forehead, then floats upward and outward to the
right, curling into a hook and straightening again as it rises, so the path undulates; the
apex (frame 30) catches it hooked mid-rise. The left arm rests relaxed at the side.
Archive Builder, CC0-1.0.

Run: blender -b --factory-startup -P parts/s021/build.py -- --out parts/s021/part.gltf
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

# Index fingertip at the forehead
FOREHEAD = {"r_shoulder": (-110, 22, -6), "r_elbow": (-88, 0, 10), "r_wrist": (-4, -4, 136), "r_handshape": "POINT_INDEX"}
# Rising, index curled into a hook
WAVE_A = {"r_shoulder": (-120, 14, -16), "r_elbow": (-70, 0, 6), "r_wrist": (-4, -4, 136), "r_handshape": "HOOK_X"}
# Rising further out, index straightened
WAVE_B = {"r_shoulder": (-128, 8, -24), "r_elbow": (-55, 0, 4), "r_wrist": (-4, -4, 136), "r_handshape": "POINT_INDEX"}
# High and out to the right, hooked again
WAVE_C = {"r_shoulder": (-136, 2, -32), "r_elbow": (-40, 0, 2), "r_wrist": (-4, -4, 136), "r_handshape": "HOOK_X"}

KEYFRAMES = [
    {"frame": 1, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
    {"frame": 12, "torso": (0, 0, 0), "neck": (2, 0, 0), **FOREHEAD, **SETTLED_LEFT},
    {"frame": 20, "torso": (0, 0, 0), "neck": (-2, 0, -2), **WAVE_A, **SETTLED_LEFT},
    {"frame": 25, "torso": (-1, 0, 0), "neck": (-4, 0, -3), **WAVE_B, **SETTLED_LEFT},
    {"frame": 30, "torso": (-1, 0, 0), "neck": (-6, 0, -5), **WAVE_C, **SETTLED_LEFT},
    {"frame": 40, "torso": (-1, 0, 0), "neck": (-6, 0, -5), **WAVE_C, **SETTLED_LEFT},
    {"frame": 60, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
]

RIGHT_TRAIL_PTS = [
    (-0.07, -0.255, 1.34),
    (-0.125, -0.3, 1.395),
    (-0.185, -0.255, 1.445),
    (-0.245, -0.3, 1.495),
    (-0.32, -0.25, 1.545),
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
    print(f"OK: built s021 -> {target}")
