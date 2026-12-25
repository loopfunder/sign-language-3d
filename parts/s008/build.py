"""PEACE — Palm Twist & Outward Glide | animated study on the shared alabaster rig.

Two flat open hands meet palm to palm in front of the chest with the right hand
uppermost, turn over together until the left is uppermost, then part and sweep
down and outward with the palms toward the floor.

Written descriptions compared while planning the movement
    https://pcusa.org/news-storytelling/news/2021/9/23/learning-sign-peace
    https://projects.lib.rochester.edu/lsf-asl/?p=49991
Neither is a dictionary entry, and no fluent Deaf signer has reviewed this study.

The two-bone arm solver follows parts/s014/build.py by ~loopfunder-team (CC0-1.0).

Rebuild from the repository root in Blender 5.3
    blender -b --factory-startup -P parts/s008/build.py -- --out parts/s008/part.gltf
"""
from math import cos, degrees, pi, radians, sin, sqrt
from pathlib import Path
import argparse
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools" / "rig"))
from signer_rig import HANDSHAPES, build_sign_scene

UPPER, LOWER = .295, .268          # shoulder-elbow and elbow-wrist lengths of the rig
PALM_REACH = .060                  # wrist to the centre of the palm
HALF_GAP = .0295                   # palm plane to the shared contact plane
HOLLOW = .145                      # lean that meets at the finger pads and frees the cuffs
CONTACT = Vector((0, -.315, .865))

# FLAT_OPEN with the thumb laid beside the palm so the two hands can close.
PRESSED = {**HANDSHAPES["FLAT_OPEN"], "thumb": (-10, 6, 3, 2),
           "index": (1, 1, 2, 1), "middle": (1, 0, 2, 1),
           "ring": (1, -1, 2, 1), "pinky": (2, -2, 2, 1)}
OPEN = {**HANDSHAPES["FLAT_OPEN"], "thumb": (6, 20, 6, 4)}


def smooth(a, b, x):
    x = min(1, max(0, (x - a) / (b - a)))
    return x * x * x * (x * (6 * x - 15) + 10)


def mix(a, b, t):
    return a + (b - a) * t


def blend_shape(t):
    return {k: tuple(mix(p, q, t) for p, q in zip(PRESSED[k], OPEN[k])) for k in OPEN}


def hand_frame(direction, palm):
    """Fingers run along local -Z and the palm faces local -Y."""
    z = -Vector(direction).normalized()
    x = (-Vector(palm)).cross(z).normalized()
    return Matrix((x, z.cross(x), z)).transposed()


def arm(side, wrist, hand, shape, pole, previous):
    """Place the wrist exactly, with the elbow swung toward the pole vector."""
    shoulder = Vector((-.222 if side == "r" else .222, .002, .957))
    line = wrist - shoulder
    d = line.length
    axis = line / d
    a = (d * d + UPPER * UPPER - LOWER * LOWER) / (2 * d)
    tangent = pole - axis * axis.dot(pole)
    elbow = shoulder + axis * a + tangent.normalized() * sqrt(UPPER * UPPER - a * a)
    forward = (wrist - elbow).normalized()
    z = (shoulder - elbow).normalized()
    x = (-forward).cross(z).normalized()
    upper = Matrix((x, z.cross(x), z)).transposed()
    hinge = Matrix.Rotation(-(-z).angle(forward), 3, "X")
    pose = {side + "_handshape": shape}
    for joint, rot in (("shoulder", upper), ("elbow", hinge),
                       ("wrist", (upper @ hinge).transposed() @ hand)):
        key = side + "_" + joint
        angles = rot.to_euler("XYZ", previous[key]) if key in previous else rot.to_euler("XYZ")
        previous[key] = angles
        pose[key] = tuple(degrees(v) for v in angles)
    return pose


def hand_target(side, f):
    """Return the palm centre, finger direction and palm normal at frame f."""
    s = -1 if side == "r" else 1
    meet = smooth(1, 8, f)
    turn = smooth(8, 18, f)
    part = smooth(16, 34, f)
    lift = smooth(17, 28, f)
    # The shared contact plane rolls about the forward axis. A negative roll
    # puts the right hand on top; the left palm always looks back at the right.
    roll = radians(mix(-52, 48, turn))
    contact_normal = Vector((-s * cos(roll), 0, -s * sin(roll)))
    # Both palms finish toward the floor, tipped a little toward the centre line.
    from_angle = roll if side == "r" else -roll
    angle = mix(from_angle, radians(-80), lift)
    normal = Vector((-s * cos(angle), 0, sin(angle)))
    reach = Vector((-s * mix(.52, -.34, part), -.80, mix(.34, -.36, part)))
    fingers = (reach - normal * reach.dot(normal)).normalized()
    lean = HOLLOW * (1 - smooth(17, 24, f))
    fingers, normal = (fingers * cos(lean) + normal * sin(lean),
                       normal * cos(lean) - fingers * sin(lean))

    closed = CONTACT - contact_normal * mix(HALF_GAP + .075, HALF_GAP, meet) * (1 - part)
    closed.z -= .05 * (1 - meet)
    # Travel out first and settle downward along a broad arc.
    swing = part * pi / 2
    glide = Vector((s * .325 * sin(swing), -.045 * sin(swing), -.205 * (1 - cos(swing))))
    # A slow settle keeps the closing hold alive.
    settle = .008 * smooth(36, 56, f)
    return closed + glide - Vector((0, 0, settle)), fingers, normal


def poses():
    previous, out = {}, []
    for f in sorted({*range(1, 37), 40, 46, 52, 60}):
        part = smooth(16, 34, f)
        frame = {"frame": f,
                 "torso": (1.2 * part, 0, 0),
                 "neck": (mix(1.5, 5, part), 0, 2.2 * (smooth(6, 13, f) - smooth(15, 24, f)))}
        for side in "rl":
            s = -1 if side == "r" else 1
            palm, fingers, normal = hand_target(side, f)
            wrist = palm - fingers * PALM_REACH
            pole = Vector((s * mix(.75, .55, part), .05, -1))
            frame.update(arm(side, wrist, hand_frame(fingers, normal),
                             blend_shape(smooth(18, 30, f)), pole, previous))
        out.append(frame)
    return out


def trail(side):
    """Mirror the mean palm path of the glide, stopping short of the hand at frame 30."""
    pts = []
    for f in (20, 21.5, 23, 24.5, 26):
        right, left = hand_target("r", f)[0], hand_target("l", f)[0]
        x = (left.x - right.x) / 2
        pts.append((-x if side == "r" else x, (right.y + left.y) / 2, (right.z + left.z) / 2))
    return pts


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default=str(Path(__file__).with_name("part.gltf")))
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    build_sign_scene(keyframes=poses(), out_gltf=args.out, right_trail_pts=trail("r"),
                     left_trail_pts=trail("l"), tex_size=512, fps=24, apex_frame=30)
