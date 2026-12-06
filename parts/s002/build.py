"""Reproducible Blender build script for ASL sign s002 (THANK YOU — Chin Forward Arc)."""

import os
import sys

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RIG_DIR = os.path.join(REPO_ROOT, "tools", "rig")
if RIG_DIR not in sys.path:
    sys.path.insert(0, RIG_DIR)

from signer_rig import build_sign_scene  # noqa: E402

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
        "torso": (1, 0, -1),
        "neck": (4, -1, -2),
        "r_shoulder": (-44, 30, 22),
        "r_elbow": (-128, 0, 0),
        "r_wrist": (-6, 10, -16),
        "r_handshape": "FLAT_OPEN",
        **ACTIVE_LEFT,
    },
    {
        "frame": 30,
        "torso": (2, 0, -1),
        "neck": (9, -2, -2),
        "r_shoulder": (-56, 16, 16),
        "r_elbow": (-74, 0, 0),
        "r_wrist": (12, 6, -10),
        "r_handshape": "FLAT_OPEN",
        **ACTIVE_LEFT,
    },
    {
        "frame": 45,
        "torso": (2, 0, -1),
        "neck": (7, -1, -2),
        "r_shoulder": (-50, 10, 10),
        "r_elbow": (-48, 0, 0),
        "r_wrist": (18, 4, -8),
        "r_handshape": "FLAT_OPEN",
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
    (-0.045, -0.155, 1.155),
    (-0.095, -0.320, 1.155),
    (-0.155, -0.505, 1.060),
    (-0.205, -0.640, 0.915),
    (-0.235, -0.690, 0.775),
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
    print(f"OK: built s002 -> {target}")
