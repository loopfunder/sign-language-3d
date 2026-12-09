"""Reproducible Blender build script for ASL sign s004 (FRIEND — Interlocking Hooked Fingers).

Both hands take the hooked-index HOOK_X handshape. At chest height the right (dominant) hook, palm down,
catches the left hook, palm up; the hooks slide apart, the hands roll over each other, and at the apex
(frame 30) the left hook, now palm down on top, interlocks the right hook, palm up underneath.
The clasp geometry gives about 1 to 3 mm of clearance between the two hands in every frame.

Run: blender -b --factory-startup -P parts/s004/build.py -- --out parts/s004/part.gltf
"""

import os
import sys

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RIG_DIR = os.path.join(REPO_ROOT, "tools", "rig")
if RIG_DIR not in sys.path:
    sys.path.insert(0, RIG_DIR)

from signer_rig import build_sign_scene  # noqa: E402

KEYFRAMES = [
    # rest
    {
        "frame": 1,
        "torso": (0, 0, 0),
        "neck": (0, 0, 0),
        "r_shoulder": (-10, 6, 6),
        "r_elbow": (-32, 0, 0),
        "r_wrist": (4, 0, 58),
        "r_handshape": "RELAXED",
        "l_shoulder": (-10, -6, -6),
        "l_elbow": (-32, 0, 0),
        "l_wrist": (4, 0, -58),
        "l_handshape": "RELAXED",
    },
    # both HOOK_X hands rise; right approaches from the front, left from behind
    {
        "frame": 11,
        "torso": (1, 0, 0),
        "neck": (3, 0, 0),
        "r_shoulder": (-39.5, 25.5, 15.8),
        "r_elbow": (-90.5, 0, -1.1),
        "r_wrist": (-37.8, 18.6, 133.3),
        "r_handshape": "HOOK_X",
        "l_shoulder": (9.5, -28.8, -55.5),
        "l_elbow": (-111, 0, 0.8),
        "l_wrist": (9.6, -0.4, 29.4),
        "l_handshape": "HOOK_X",
    },
    # first clasp: right hook on top (palm down) interlocks the left hook (palm up)
    {
        "frame": 18,
        "torso": (2, 0, 0),
        "neck": (6, 0, -2),
        "r_shoulder": (-32.4, 31.4, 19.3),
        "r_elbow": (-99.4, 0, 8.9),
        "r_wrist": (-28.1, 6, 134.3),
        "r_handshape": "HOOK_X",
        "l_shoulder": (-2.5, -38.9, -55.8),
        "l_elbow": (-103.4, 0, 0.3),
        "l_wrist": (11.8, -4.6, 38.8),
        "l_handshape": "HOOK_X",
    },
    # hooks slide apart in depth
    {
        "frame": 21,
        "torso": (2, 0, 0),
        "neck": (5, 0, -1),
        "r_shoulder": (-38.2, 25.8, 16.2),
        "r_elbow": (-89.1, 0, 5.5),
        "r_wrist": (-30.7, 15.6, 135.5),
        "r_handshape": "HOOK_X",
        "l_shoulder": (3.4, -31.3, -55.1),
        "l_elbow": (-112, 0, -0.4),
        "l_wrist": (14.8, -4.4, 31.2),
        "l_handshape": "HOOK_X",
    },
    # hands roll over each other (mid-flip)
    {
        "frame": 24,
        "torso": (2, 0, 0),
        "neck": (5, 0, 0),
        "r_shoulder": (-7.1, 45.9, 54.3),
        "r_elbow": (-85, 0, -26.8),
        "r_wrist": (-66.1, -32.6, 78.4),
        "r_handshape": "HOOK_X",
        "l_shoulder": (9.7, -38.1, -53.6),
        "l_elbow": (-125.1, 0, 2.8),
        "l_wrist": (30.9, -45.7, 115.8),
        "l_handshape": "HOOK_X",
    },
    # reversed hands line up: left now above, right below
    {
        "frame": 27,
        "torso": (2.5, 0, 0),
        "neck": (6, 0, 1),
        "r_shoulder": (24.1, 14.2, 87.7),
        "r_elbow": (-111.2, 0, -40),
        "r_wrist": (10.2, -6.6, -28.3),
        "r_handshape": "HOOK_X",
        "l_shoulder": (-30.8, -35.6, -38.6),
        "l_elbow": (-86, 0, 19.3),
        "l_wrist": (-33.6, -17.6, 221.8),
        "l_handshape": "HOOK_X",
    },
    # APEX: reversed clasp, left hook on top (palm down) over the right hook (palm up)
    {
        "frame": 30,
        "torso": (3, 0, 0),
        "neck": (8, 0, 2),
        "r_shoulder": (20.8, 35.6, 84.7),
        "r_elbow": (-104, 0, -24.3),
        "r_wrist": (8.4, 1.8, -40.8),
        "r_handshape": "HOOK_X",
        "l_shoulder": (-19, -40.2, -48.5),
        "l_elbow": (-94.7, 0, 13.4),
        "l_wrist": (-25.8, -5.1, 222.5),
        "l_handshape": "HOOK_X",
    },
    # hold the reversed clasp with a slight settle
    {
        "frame": 40,
        "torso": (3, 0, 0),
        "neck": (7, 0, 2),
        "r_shoulder": (20.8, 35.2, 84.5),
        "r_elbow": (-103.1, 0, -23.8),
        "r_wrist": (7.4, 1.5, -40.3),
        "r_handshape": "HOOK_X",
        "l_shoulder": (-18.2, -40.4, -48.8),
        "l_elbow": (-94.3, 0, 12.7),
        "l_wrist": (-24.4, -4.9, 222.6),
        "l_handshape": "HOOK_X",
    },
    # hooks release
    {
        "frame": 45,
        "torso": (2, 0, 0),
        "neck": (5, 0, 1),
        "r_shoulder": (17.2, 24.2, 69.9),
        "r_elbow": (-110.4, 0, -18.7),
        "r_wrist": (10.2, -3.7, -29.8),
        "r_handshape": "HOOK_X",
        "l_shoulder": (-25.9, -38.1, -43.9),
        "l_elbow": (-85.5, 0, 19.3),
        "l_wrist": (-28.6, -15.4, 221.5),
        "l_handshape": "HOOK_X",
    },
    # rest
    {
        "frame": 60,
        "torso": (0, 0, 0),
        "neck": (0, 0, 0),
        "r_shoulder": (-10, 6, 6),
        "r_elbow": (-32, 0, 0),
        "r_wrist": (4, 0, 58),
        "r_handshape": "RELAXED",
        "l_shoulder": (-10, -6, -6),
        "l_elbow": (-32, 0, 0),
        "l_wrist": (4, 0, -58),
        "l_handshape": "RELAXED",
    },
]

# Gold roll arc (right side): the right hand rolls from on top of the clasp, around and under, to end palm up below.
RIGHT_TRAIL_PTS = [
    (-0.089, -0.42, 0.929),
    (-0.152, -0.42, 0.931),
    (-0.205, -0.42, 0.897),
    (-0.23, -0.42, 0.83),
    (-0.205, -0.42, 0.763),
    (-0.152, -0.42, 0.729),
    (-0.098, -0.42, 0.729),
]

# Cyan roll arc (left side): the left hand rolls from under the clasp, around and over, to end palm down on top.
LEFT_TRAIL_PTS = [
    (0.059, -0.42, 0.731),
    (0.122, -0.42, 0.729),
    (0.175, -0.42, 0.763),
    (0.2, -0.42, 0.83),
    (0.175, -0.42, 0.897),
    (0.122, -0.42, 0.931),
    (0.068, -0.42, 0.931),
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
    print(f"OK: built s004 -> {target}")
