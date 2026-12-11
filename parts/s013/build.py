"""TIME — Double Tap on Wrist | shared alabaster rig, original right-dominant ASL study.

Movement references
    https://www.lifeprint.com/asl101/pages-signs/t/time.htm
    https://www.handspeak.com/word/2223/
This animation is a study awaiting fluent Deaf signer review.

Rebuild from the repository in Blender 5.3
    blender -b --factory-startup --offline-mode --disable-autoexec -t 2 \
      -P parts/s013/build.py -- --out parts/s013/part.gltf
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


# The clock point has a crooked distal index, with the other digits flexed.
TAP = {**HANDSHAPES["POINT_INDEX"], "index": (3,1,49,27),
       "thumb": (16,-21,12,8)}
ANCHOR = {**HANDSHAPES["RELAXED"],"thumb": (5,-2,6,6)}

# Two short downbeats, and a quieter cyan guide running along the resting arm.
GOLD = [[(-.043,-.395,1.013),(-.024,-.404,.989),(-.021,-.403,.953)],
        [(.042,-.398,1.013),(.061,-.407,.989),(.064,-.406,.953)]]
CYAN = [(.326,-.307,.686),(.275,-.351,.668),(.207,-.365,.667),(.161,-.37,.681)]


def index_tip(shape):
    """Local distal tip under the same flexion convention as the shared rig."""
    from math import radians
    mcp,splay,pip,dip = shape["index"]
    p = Vector((-.030,0,-.091))
    rot = Euler((radians(-mcp),radians(splay),0),"XYZ").to_matrix()
    for bend,length in ((0,.042),(pip,.026),(dip,.022)):
        rot = rot @ Matrix.Rotation(radians(-bend),3,"X")
        p += rot @ Vector((0,0,-length))
    return p


def poses():
    prev = {}
    left = hand_frame((-.888,-.265,-.38),(.31,.14,-.94))
    lw = Vector((.085,-.269,.743))
    # The cuff is a torus of major radius 32 mm, centred 8 mm up the wrist.
    watch = lw + left @ Vector((0,.0375,.008))
    # A short gather, two distinct contacts, a gentle reset.
    beats = [(1,1),(6,.97),(10,.651),(13,.072),(14,0),(15,0),
             (18,.52),(22,.876),(25,.762),(28,.187),(30,0),(31,0),
             (35,.368),(40,.714),(47,.93),(53,1),(60,1)]
    out = []
    for frame,h in beats:
        right = hand_frame((.952,-.303,-.055+.12*h),(.015,.095,-.98))
        # Flex into contact, releasing the index and tucked fingers on rebound.
        tap = {**TAP, "index": (3+3*h,1,49-5*h,27-3*h),
               "middle": (86-4*h,0,96-5*h,62-3*h),
               "pinky": (90-6*h,-4,94-6*h,62-5*h),
               "thumb": (16-3*h,-21,12-2*h,8)}
        point = index_tip(tap)
        rw = watch - right @ point + Vector((-.009*h,-.008*h,.070*h-.000075))
        out.append({"frame":frame,"neck":(2.8-1.3*h,1.3,2.5-h),
                    **arm("r",rw,right,tap,(-.531,.13,-1),prev),
                    **arm("l",lw,left,ANCHOR,(.824,-.21,-1),prev)})
    return out


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out")
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    build(parser.parse_args(args).out)
