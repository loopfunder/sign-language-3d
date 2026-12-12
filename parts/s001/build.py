"""Reproducible Blender build script for ASL sign s001 (HELLO — Temple Salute Greeting)."""

import os
import sys

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RIG_DIR = os.path.join(REPO_ROOT, "tools", "rig")
if RIG_DIR not in sys.path:
    sys.path.insert(0, RIG_DIR)

from signer_rig import HANDSHAPES, build_sign_scene  # noqa: E402

# The published HELLO uses a different thumb position from the current shared B.
# Keep that original pose local so the shared shape stays intact for other signs.
SALUTE = {**HANDSHAPES["FLAT_B"], "thumb": (22, -48, 34, 24)}

REST_LEFT = {
    "l_shoulder": (-10, -6, -6),
    "l_elbow": (-32, 0, 0),
    "l_wrist": (4, 0, -58),
    "l_handshape": "RELAXED",
}

ACTIVE_LEFT = {
    "l_shoulder": (-12, -8, -6),
    "l_elbow": (-36, 0, 0),
    "l_wrist": (5, 0, -62),
    "l_handshape": "RELAXED",
}

KEYFRAMES = [
    {
        "frame": 1,
        "torso": (0, 0, 0),
        "neck": (0, 0, 0),
        "r_shoulder": (-10, 6, 6),
        "r_elbow": (-32, 0, 0),
        "r_wrist": (4, 0, 58),
        "r_handshape": "RELAXED",
        **REST_LEFT,
    },
    {
        "frame": 16,
        "torso": (0, 0, -1),
        "neck": (2, -2, -4),
        "r_shoulder": (-70, 28, -12),
        "r_elbow": (-122, 0, 0),
        "r_wrist": (-6, -6, 134),
        "r_handshape": SALUTE,
        **ACTIVE_LEFT,
    },
    {
        "frame": 30,
        "torso": (0, 0, -2),
        "neck": (5, -4, -7),
        "r_shoulder": (-76, -4, -26),
        "r_elbow": (-88, 0, 0),
        "r_wrist": (-8, 4, 150),
        "r_handshape": SALUTE,
        **ACTIVE_LEFT,
    },
    {
        "frame": 45,
        "torso": (0, 0, -2),
        "neck": (3, -2, -5),
        "r_shoulder": (-70, -18, -36),
        "r_elbow": (-62, 0, 0),
        "r_wrist": (-6, 8, 154),
        "r_handshape": SALUTE,
        **ACTIVE_LEFT,
    },
    {
        "frame": 60,
        "torso": (0, 0, 0),
        "neck": (0, 0, 0),
        "r_shoulder": (-10, 6, 6),
        "r_elbow": (-32, 0, 0),
        "r_wrist": (4, 0, 58),
        "r_handshape": "RELAXED",
        **REST_LEFT,
    },
]

RIGHT_TRAIL_PTS = [
    (-0.135, -0.165, 1.305),
    (-0.265, -0.255, 1.375),
    (-0.435, -0.335, 1.385),
    (-0.565, -0.395, 1.325),
    (-0.635, -0.445, 1.225),
]


def _parse_out_arg(argv):
    args = argv[argv.index("--") + 1:] if "--" in argv else []
    out_path = None
    i = 0
    while i < len(args):
        if args[i] == "--out" and i + 1 < len(args):
            out_path = args[i + 1]
            i += 2
        elif args[i].startswith("--out="):
            out_path = args[i].split("=", 1)[1]
            i += 1
        else:
            i += 1
    return out_path or os.path.join(os.path.dirname(os.path.abspath(__file__)), "part.gltf")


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
    print(f"OK: built s001 -> {target}")
