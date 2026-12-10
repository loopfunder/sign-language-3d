"""Reproducible Blender build script for ASL sign s005 (WATER — W-Hand Double Chin Tap).

The dominant right hand forms the W handshape (index, middle and ring extended and splayed,
thumb holding the pinky), rises with the palm facing left and the fingers pointing up, and
taps the index fingertip against the chin twice. Frame 30 is the second tap (apex).
Arm angles were solved against the shared rig so the index fingertip lands on the chin.
Kestrel Workshop, CC0-1.0.

Run: blender -b --factory-startup -P parts/s005/build.py -- --out parts/s005/part.gltf
"""

import os
import sys

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RIG_DIR = os.path.join(REPO_ROOT, "tools", "rig")
if RIG_DIR not in sys.path:
    sys.path.insert(0, RIG_DIR)

from signer_rig import build_sign_scene  # noqa: E402

REST_RIGHT = {
    "r_shoulder": (-10, 6, 6),
    "r_elbow": (-32, 0, 0),
    "r_wrist": (4, 0, 58),
    "r_handshape": "RELAXED",
}
REST_LEFT = {
    "l_shoulder": (-10, -6, -6),
    "l_elbow": (-32, 0, 0),
    "l_wrist": (4, 0, -58),
    "l_handshape": "RELAXED",
}
SETTLED_LEFT = {
    "l_shoulder": (-12, -8, -6),
    "l_elbow": (-36, 0, 0),
    "l_wrist": (5, 0, -62),
    "l_handshape": "RELAXED",
}

# W hand touching the chin (index fingertip on the chin front)
TAP = {
    "r_shoulder": (-58.9, 16.7, 18.4),
    "r_elbow": (-117.2, 0, 31.8),
    "r_wrist": (43.4, 4.4, 131.0),
    "r_handshape": "W_THREE",
}
# W hand lifted about 4.5 cm off the chin between taps
LIFT = {
    "r_shoulder": (-55.5, 16.4, 15.4),
    "r_elbow": (-110.4, 0, 31.2),
    "r_wrist": (49.8, 13.5, 132.8),
    "r_handshape": "W_THREE",
}
# W hand rising in front of the chest
APPROACH = {
    "r_shoulder": (-21.4, -11.7, -1.3),
    "r_elbow": (-93.1, 0, 33.2),
    "r_wrist": (45.3, 56.2, 146.3),
    "r_handshape": "W_THREE",
}

KEYFRAMES = [
    {"frame": 1, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
    {"frame": 10, "torso": (1, 0, 0), "neck": (2, 0, 0), **APPROACH, **SETTLED_LEFT},
    {"frame": 15, "torso": (1.5, 0, 0), "neck": (3, 0, 0), **LIFT, **SETTLED_LEFT},
    {"frame": 19, "torso": (2, 0, 0), "neck": (4, 0, 0), **TAP, **SETTLED_LEFT},
    {"frame": 24, "torso": (2, 0, 0), "neck": (3, 0, 0), **LIFT, **SETTLED_LEFT},
    {"frame": 30, "torso": (2, 0, 0), "neck": (4, 0, 0), **TAP, **SETTLED_LEFT},
    {"frame": 36, "torso": (2, 0, 0), "neck": (3, 0, 0), **LIFT, **SETTLED_LEFT},
    {"frame": 46, "torso": (1, 0, 0), "neck": (1, 0, 0), **APPROACH, **SETTLED_LEFT},
    {"frame": 60, "torso": (0, 0, 0), "neck": (0, 0, 0), **REST_RIGHT, **REST_LEFT},
]

# Compact golden pulse arc beside the hand: rise from the chest, then two tap pulses toward the chin.
RIGHT_TRAIL_PTS = [
    (-0.080, -0.250, 1.000),
    (-0.088, -0.205, 1.075),
    (-0.094, -0.150, 1.130),
    (-0.098, -0.185, 1.160),
    (-0.100, -0.145, 1.185),
    (-0.102, -0.180, 1.215),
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
    print(f"OK: built s005 -> {target}")
