"""Reproducible Blender build script for ASL sign s003 (I LOVE YOU — Raised ILY Emblem)."""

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
        "torso": (0, 0, -1),
        "neck": (2, -2, -3),
        "r_shoulder": (-38, 12, -2),
        "r_elbow": (-110, 0, 0),
        "r_wrist": (-8, 0, 160),
        "r_handshape": "ILY",
        **ACTIVE_LEFT,
    },
    {
        "frame": 30,
        "torso": (-1, 0, -2),
        "neck": (3, -5, -6),
        "r_shoulder": (-70, -6, -24),
        "r_elbow": (-92, 0, 0),
        "r_wrist": (-10, 6, 174),
        "r_handshape": "ILY",
        **ACTIVE_LEFT,
    },
    # Restore the outward motion present in the original published clip.
    {
        "frame": 40,
        "torso": (-1, 0, -3),
        "neck": (3, -6, -7),
        "r_shoulder": (-76, -14, -30),
        "r_elbow": (-82, 0, 0),
        "r_wrist": (-8, -10, 172),
        "r_handshape": "ILY",
        **ACTIVE_LEFT,
    },
    {
        "frame": 48,
        "torso": (0, 0, -2),
        "neck": (2, -3, -4),
        "r_shoulder": (-66, -4, -20),
        "r_elbow": (-92, 0, 0),
        "r_wrist": (-8, 5, 168),
        "r_handshape": "ILY",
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
    (-0.185, -0.320, 0.870),
    (-0.340, -0.355, 0.990),
    (-0.485, -0.355, 1.145),
    (-0.565, -0.340, 1.285),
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
    print(f"OK: built s003 -> {target}")
