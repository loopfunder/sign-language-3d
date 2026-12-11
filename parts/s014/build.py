"""MUSIC — Conducting Across Forearm | shared alabaster rig, original right-dominant ASL study.

Movement references
    https://www.lifeprint.com/asl101/pages-signs/m/music.htm
    https://www.handspeak.com/word/1450/
This animation is a study awaiting fluent Deaf signer review.

Rebuild from the repository in Blender 5.3
    blender -b --factory-startup --offline-mode --disable-autoexec -t 2 \
      -P parts/s014/build.py -- --out parts/s014/part.gltf
"""
from pathlib import Path
from math import sqrt, degrees
import argparse
import base64
import json
import struct
import sys

from mathutils import Vector, Matrix, Euler
sys.path.insert(0,str(Path(__file__).resolve().parents[2] / "tools" / "rig"))
from signer_rig import build_sign_scene, HANDSHAPES


def hand_frame(direction, palm):
    """The shared hand extends down local Z and curls toward local -Y."""
    z = -Vector(direction).normalized()
    x = (-Vector(palm)).cross(z).normalized()
    y = z.cross(x)
    return Matrix((x,y,z)).transposed()


def arm(side, wrist, hand, shape, pole, previous):
    """Solve for the two fixed bone lengths, without stretching the arm.

    The elbow lies on a circle at the intersection of two spheres. Project
    the pole vector onto this circle for a continuous, outward elbow path.
    """
    upper, lower = .295, .268
    shoulder = Vector((-.222 if side=="r" else .222, .002, .957))
    line = Vector(wrist) - shoulder
    d = line.length
    axis = line/d
    a = (d*d + upper*upper - lower*lower)/(2*d)
    tangent = Vector(pole) - axis*axis.dot(Vector(pole))
    elbow = shoulder + axis*a + tangent.normalized()*sqrt(upper*upper-a*a)
    # Solve the local arm frame so that elbow flexion is about local X.
    forward = (Vector(wrist)-elbow).normalized()
    z = (shoulder-elbow).normalized()
    x = (-forward).cross(z).normalized()
    upper_frame = Matrix((x,z.cross(x),z)).transposed()
    hinge = Matrix.Rotation(-(-z).angle(forward),3,'X')
    lower_frame = upper_frame @ hinge
    pose = {side+"_handshape": shape}
    for joint, rot in (("shoulder",upper_frame), ("elbow",hinge),
                       ("wrist",lower_frame.transposed() @ hand)):
        key = side+"_"+joint
        angles = (rot.to_euler("XYZ",previous[key]) if key in previous
                  else rot.to_euler("XYZ"))
        previous[key] = angles
        pose[key] = tuple(degrees(v) for v in angles)
    return pose


def set_preview(path):
    """Keep the 60 authored samples intact and present frame 30 in still viewers."""
    doc = json.loads(path.read_text(encoding="utf-8"))
    buf = base64.b64decode(doc["buffers"][0]["uri"].split(",",1)[1])
    animation, = doc["animations"]

    def values(index):
        accessor = doc["accessors"][index]
        view = doc["bufferViews"][accessor["bufferView"]]
        size = {"SCALAR":1,"VEC3":3,"VEC4":4}[accessor["type"]]
        assert accessor["componentType"] == 5126
        offset = view.get("byteOffset",0)+accessor.get("byteOffset",0)
        stride = view.get("byteStride",4*size)
        return [struct.unpack_from(f"<{size}f",buf,offset+i*stride)
                for i in range(accessor["count"])]

    for channel in animation["channels"]:
        target = channel["target"]
        sampler = animation["samplers"][channel["sampler"]]
        times = values(sampler["input"])
        frame = min(range(len(times)), key=lambda i:abs(times[i][0]-30/24))
        assert abs(times[frame][0]-30/24)<1e-5
        doc["nodes"][target["node"]][target["path"]] = values(sampler["output"])[frame]
    path.write_text(json.dumps(doc,separators=(",",":"))+"\n",encoding="utf-8")


def calibration_band(root, bronze):
    """A single mesh of small inlaid graduation marks on the slate footing."""
    import bmesh
    from math import sin,cos,tau
    from signer_rig import _finalize_mesh_object
    bm = bmesh.new()
    def radius(z):
        return .295-(z-.072)*.020/.113
    def strip(rows, loop=False):
        rings = [[bm.verts.new(v) for v in row] for row in rows]
        for a,b in zip(rings,rings[1:] + ([rings[0]] if loop else [])):
            for j in range(4):
                k = (j+1)%4
                bm.faces.new((a[j],a[k],b[k],b[j]))
        if not loop:
            bm.faces.new(tuple(reversed(rings[0])))
            bm.faces.new(tuple(rings[-1]))
    # The two fine rails follow the actual 32 facets of the pedestal.
    for h in (.097, .154):
        profile = ((-.0024,-.002),(.0027,-.002),(.0027,.002),(-.0024,.002))
        strip([[(cos(a)*(radius(h+v)+d),sin(a)*(radius(h+v)+d),h+v)
                for d,v in profile] for a in [i*tau/32 for i in range(32)]], True)
    # A longer index every fourth mark and a short diamond between.
    for i in range(64):
        a = i*tau/64
        s,c = sin(a),cos(a)
        length = .017 if i%4==0 else (.009 if i%2==0 else .0055)
        width = .0057 if i%4==0 else .0037
        def vertex(u,v,d):
            h = .1255 + v
            r = radius(h)*(1 if i%2==0 else cos(tau/64)) + d
            return c*r-s*u,s*r+c*u,h
        diamond = [(0,-length),(width,0),(0,length),(-width,0)]
        strip([[vertex(u*q,v*q,d) for u,v in diamond]
               for d,q in ((-.002,1),(.002,1),(.0034,.69))])
    return _finalize_mesh_object("Pedestal_Bronze_Graduations",bm,bronze,
                                 parent=root,smooth=False)


def trail_finish(mats):
    """Preserve hue against the ivory torso in bright studio lighting."""
    for key,col in [("gold_trail",(1,.286,.013,1)),("cyan_trail",(.012,.64,.91,1))]:
        bsdf = mats[key].node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = col
        bsdf.inputs["Emission Color"].default_value = col
        bsdf.inputs["Emission Strength"].default_value = 1.16
        bsdf.inputs["Roughness"].default_value = .31


def stabilize_export():
    """Use a stable face order for Blender's hash-ordered UV spheres."""
    import bpy
    import bmesh
    for obj in bpy.context.scene.objects:
        if obj.type!="MESH" or not obj.name.startswith(
                ("Knuckle_","Mannequin_Ear_","Wrist_Ball_","Shoulder_Ball_",
                 "Thenar_","Elbow_Ball_")):
            continue
        mesh = obj.data
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bm.verts.index_update()
        ordered=sorted(bm.faces,key=lambda f:tuple(sorted(v.index for v in f.verts)))
        rank={f:i for i,f in enumerate(ordered)}
        bm.faces.sort(key=rank.get)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
    for image in bpy.data.images:
        if image.packed_file:
            image.filepath_raw = "//"+image.name+".jpg"


def build(out_gltf=None):
    import bpy
    import tempfile
    from signer_rig import _glb_to_embedded_gltf
    path = Path(out_gltf) if out_gltf else Path(__file__).with_name("part.gltf")
    rig,mats = build_sign_scene(keyframes=poses(), right_trail_pts=GOLD,
                               left_trail_pts=CYAN, tex_size=512, fps=24, apex_frame=30)
    calibration_band(rig["root"],mats["bronze"])
    trail_finish(mats)
    stabilize_export()
    bpy.context.view_layer.update()
    with tempfile.TemporaryDirectory() as folder:
        glb = str(Path(folder)/"sign.glb")
        bpy.ops.export_scene.gltf(
            filepath=glb, export_format="GLB", export_yup=True,
            export_animations=True, export_animation_mode="SCENE",
            export_anim_scene_split_object=False,
            export_frame_range=True, export_frame_step=1,
            export_force_sampling=True, export_bake_animation=True,
            export_cameras=False, export_lights=False, export_image_format="JPEG")
        _glb_to_embedded_gltf(glb, str(path))
    set_preview(path)


# Relax the thumb just clear of the index while keeping a flat hand.
BLADE = {**HANDSHAPES["FLAT_OPEN"],"thumb": (-4,-4,4,3),
         "index": (3,1,4,2), "ring": (3,-1,4,2), "pinky": (4,-2,5,3)}

# Trace the outward and return sweeps separately. The cyan cradle marks
# the steady hand below the dominant sweep.
GOLD = [[(-.144,-.352,1.063),(-.049,-.381,1.007),
         (.062,-.366,.991),(.149,-.358,1.012),(.223,-.342,1.063)],
        [(.232,-.328,1.108),(.122,-.351,1.071),
         (.042,-.372,1.049),(-.025,-.385,1.058),(-.088,-.371,1.098)]]
CYAN = [(.316,-.268,.681),(.253,-.330,.645),(.156,-.371,.641),(.076,-.377,.661)]


def poses():
    prev = {}
    lw = Vector((.171,-.274,.687))
    left = hand_frame((-.872,-.224,.434),(.056,.846,.552))
    # Swing across the opposite forearm and back. The wrist dips through
    # centre and the hand rolls from edge toward the audience and back.
    beats = [(1,0),(5,.031),(10,.188),(15,.46),(20,.729),(25,.944),
             (30,1),(34,.957),(39,.79),(44,.51),(50,.195),(55,.026),(60,0)]
    out = []
    for frame,u in beats:
        rw = Vector((-.133+.19*u,-.321+.046*u,.866-.053*4*u*(1-u)))
        right = hand_frame((.725+.154*u,-.221+.403*u,.607-.189*u),
                           (-.258+.232*u,.46+.495*u,-.746+.521*u))
        # A subtle trailing flex through the dip keeps the open blade supple.
        dip = 4*u*(1-u)
        blade = {**BLADE, "index": (3+1.7*dip,1,4+2*dip,2),
                 "middle": (2+2*dip,0,3+2.2*dip,2),
                 "ring": (3+2.6*dip,-1,4+2.7*dip,2+1.9*dip),
                 "pinky": (4+3*dip,-2,5+3*dip,3+2*dip)}
        out.append({"frame":frame,"neck":(.8-1.1*u,-1.7+3.3*u,-.8+1.8*u),
                    **arm("r",rw,right,blade,(-.56,-.18,-1),prev),
                    **arm("l",lw,left,BLADE,(.664,-.142,-1),prev)})
    return out


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out")
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    build(parser.parse_args(args).out)
