"""
Builds the green clay character in Blender: mesh, armature, skin weights,
materials and four actions (Idle, Walk, Run, Blink). Exports FBX + saves .blend.

Run:  blender -b --factory-startup -P tools/blender/build_character.py -- public/models
Tested with Blender 4.2 LTS.

Geometry/pose maths is written in a Y-up, +Z-forward frame (same as three.js)
and converted to Blender's Z-up, -Y-forward frame with C = Rx(90deg).
"""
import bpy, sys, os, math
from mathutils import Matrix, Vector

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else '.'
os.makedirs(OUT, exist_ok=True)
TAU = math.tau

def rx(a): return Matrix.Rotation(a, 3, 'X')
def ry(a): return Matrix.Rotation(a, 3, 'Y')
def rz(a): return Matrix.Rotation(a, 3, 'Z')
def euler3(x, y, z): return rx(x) @ ry(y) @ rz(z)  # three.js 'XYZ' order
C = rx(math.pi / 2)  # (x, y, z) -> (x, -z, y)

# ---------------------------------------------------------------- skeleton
ARM_UP, ARM_LO, LEG_UP, LEG_LO = 0.30, 0.28, 0.34, 0.34
HIPS_Y = 0.85
# name, parent, local position, rest euler, tail (local)
BONES = [
    ('root', None, (0, 0, 0), (0, 0, 0), (0, 0.3, 0)),
    ('hips', 'root', (0, HIPS_Y, 0), (0, 0, 0), (0, 0.25, 0)),
    ('spine', 'hips', (0, 0.25, 0), (0, 0, 0), (0, 0.30, 0)),
    ('chest', 'spine', (0, 0.30, 0), (0, 0, 0), (0, 0.25, 0)),
    ('head', 'chest', (0, 0.25, 0), (0, 0, 0), (0, 0.40, 0)),
]
for s, sx in (('L', 1), ('R', -1)):
    BONES += [
        (f'upperArm_{s}', 'chest', (0.245 * sx, 0.08, 0), (0, 0, 0.32 * sx), (0, -ARM_UP, 0)),
        (f'foreArm_{s}', f'upperArm_{s}', (0, -ARM_UP, 0), (0, 0, 0), (0, -ARM_LO, 0)),
        (f'hand_{s}', f'foreArm_{s}', (0, -ARM_LO, 0), (0, 0, 0), (0, -0.12, 0)),
        (f'thigh_{s}', 'hips', (0.14 * sx, -0.08, 0), (0, 0, 0), (0, -LEG_UP, 0)),
        (f'shin_{s}', f'thigh_{s}', (0, -LEG_UP, 0), (0, 0, 0), (0, -LEG_LO, 0)),
        (f'foot_{s}', f'shin_{s}', (0, -LEG_LO, 0), (0, 0, 0), (0, -0.06, 0.16)),
        (f'lid_{s}', 'head', (0.105 * sx, 0.16, 0.225), (0.45, 0.18 * sx, 0), (0, 0, 0.12)),
    ]
NAMES = [b[0] for b in BONES]
REST = {b[0]: b[3] for b in BONES}

def js_frames(rots, hips_y=HIPS_Y):
    F, P = {}, {}
    for name, parent, pos, _, _ in BONES:
        pos = Vector((0, hips_y, 0)) if name == 'hips' else Vector(pos)
        R = euler3(*rots[name])
        if parent:
            F[name] = F[parent] @ R
            P[name] = P[parent] + F[parent] @ pos
        else:
            F[name], P[name] = R, pos
    return F, P

F0, P0 = js_frames(REST)

# ---------------------------------------------------------------- geometry
verts, faces, fmat, vweights = [], [], [], []
MAT_CLAY, MAT_EYE, MAT_PUPIL = 0, 1, 2

def add_grid(rows, centers, wfun, mat, wrap=True):
    """rows: list of rings (lists of JS points). centers: one JS point per ring."""
    ids = []
    for ring in rows:
        degenerate = all((p - ring[0]).length < 1e-7 for p in ring)
        if degenerate:
            i = len(verts); verts.append(ring[0]); vweights.append(wfun(ring[0]))
            ids.append([i] * len(ring))
        else:
            row = []
            for p in ring:
                row.append(len(verts)); verts.append(p); vweights.append(wfun(p))
            ids.append(row)
    n = len(rows[0])
    for r in range(len(rows) - 1):
        for k in range(n if wrap else n - 1):
            k2 = (k + 1) % n
            quad = [ids[r][k], ids[r][k2], ids[r + 1][k2], ids[r + 1][k]]
            f = []
            for i in quad:
                if i not in f: f.append(i)
            if len(f) < 3: continue
            a, b, c = (verts[i] for i in f[:3])
            nrm = (b - a).cross(c - a)
            ctr = sum((verts[i] for i in f), Vector()) / len(f)
            ref = (centers[r] + centers[r + 1]) / 2
            if nrm.dot(ctr - ref) < 0: f.reverse()
            faces.append(f); fmat.append(mat)

def ring_pts(r, y, n):
    return [Vector((r * math.cos(TAU * k / n), y, r * math.sin(TAU * k / n))) for k in range(n)]

# --- body (lathe)
def catmull(pts, samples):
    pts = [pts[0]] + pts + [pts[-1]]
    out = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[i + 1], pts[i + 2]
        for j in range(samples):
            t = j / samples
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(pts[-2])
    return out

PROFILE = [(0.0, 0.6), (0.18, 0.625), (0.29, 0.7), (0.32, 0.84), (0.315, 1.02), (0.295, 1.28),
           (0.27, 1.5), (0.285, 1.7), (0.27, 1.86), (0.2, 1.97), (0.1, 2.025), (0.0, 2.04)]
prof = catmull([Vector(p) for p in PROFILE], 8)
prof[0].x = 0; prof[-1].x = 0
CHAIN = [('hips', 0.85), ('spine', 1.10), ('chest', 1.40), ('head', 1.65)]

def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)

def body_w(p):
    y = p.y
    if y <= CHAIN[0][1]: return {'hips': 1.0}
    for (n0, h0), (n1, h1) in zip(CHAIN, CHAIN[1:]):
        if y <= h1:
            t = smooth(h0, h1, y)
            return {n0: 1 - t, n1: t}
    return {'head': 1.0}

N_BODY = 56
add_grid([ring_pts(max(0, p.x), p.y, N_BODY) for p in prof], [Vector((0, p.y, 0)) for p in prof], body_w, MAT_CLAY)

# --- limbs (two-bone tubes)
def add_limb(top, mid, l1, l2, radius, extra):
    total = l1 + l2 + extra
    segs, n = 48, 16
    rows, centers, ys = [], [], []
    for i in range(segs + 1):
        y = extra - total * i / segs
        r = radius * 0.92 + (radius - radius * 0.92) * (i / segs)
        ring = [P0[top] + F0[top] @ q for q in ring_pts(r, y, n)]
        rows.append(ring); centers.append(P0[top] + F0[top] @ Vector((0, y, 0)))
    def w(p):
        d = -(F0[top].transposed() @ (p - P0[top])).y
        t = smooth(l1 - 0.08, l1 + 0.08, d)
        return {top: 1 - t, mid: t}
    add_grid(rows, centers, w, MAT_CLAY)

for s in ('L', 'R'):
    add_limb(f'upperArm_{s}', f'foreArm_{s}', ARM_UP, ARM_LO, 0.05, 0.06)
    add_limb(f'thigh_{s}', f'shin_{s}', LEG_UP, LEG_LO, 0.065, 0.12)

# --- rigid ellipsoids
def add_ellipsoid(bone, pos, scale, rot=(0, 0, 0), mat=MAT_CLAY, radius=1.0, phi_max=math.pi, lat=20, lon=32):
    Fb, Pb = F0[bone], P0[bone]
    Rp = euler3(*rot)
    center = Pb + Fb @ Vector(pos)
    rows, centers = [], []
    for i in range(lat + 1):
        phi = phi_max * i / lat
        ring = []
        for k in range(lon):
            th = TAU * k / lon
            d = Vector((math.sin(phi) * math.cos(th), math.cos(phi), math.sin(phi) * math.sin(th))) * radius
            local = Vector(pos) + Rp @ Vector((d.x * scale[0], d.y * scale[1], d.z * scale[2]))
            ring.append(Pb + Fb @ local)
        rows.append(ring); centers.append(center)
    add_grid(rows, centers, lambda p: {bone: 1.0}, mat)

for s, sx in (('L', 1), ('R', -1)):
    add_ellipsoid(f'hand_{s}', (0, -0.03, 0), (0.07, 0.085, 0.055))
    add_ellipsoid(f'hand_{s}', (-0.045 * sx, 0, 0.03), (0.028, 0.04, 0.028), (0, 0, 0.6 * sx), lat=10, lon=16)
    add_ellipsoid(f'foot_{s}', (0, -0.04, 0.055), (0.085, 0.05, 0.155))
    add_ellipsoid('head', (0.105 * sx, 0.16, 0.225), (0.088,) * 3, (0, 0.18 * sx, 0), MAT_EYE)
    add_ellipsoid('head', (0.119 * sx, 0.152, 0.305), (0.036, 0.036, 0.018), mat=MAT_PUPIL, lat=12, lon=20)
    add_ellipsoid(f'lid_{s}', (0, 0, 0), (1, 1, 1), radius=0.095, phi_max=math.pi * 0.42, lat=10)
add_ellipsoid('head', (0, 0.265, 0.19), (0.18, 0.035, 0.07), (0.25, 0, 0))

# ---------------------------------------------------------------- Blender scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30

def material(name, color, rough, sheen=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = rough
    if sheen and 'Sheen Weight' in bsdf.inputs:
        bsdf.inputs['Sheen Weight'].default_value = sheen
    m.diffuse_color = (*color, 1)
    return m

def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

mats = [material('Clay', srgb('#14b478'), 0.72, 1.0),
        material('EyeWhite', srgb('#e9ecef'), 0.25),
        material('Pupil', srgb('#24323d'), 0.2)]

# armature
arm_data = bpy.data.armatures.new('Armature')
arm = bpy.data.objects.new('Armature', arm_data)
scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
arm.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for name, parent, pos, eul, tail in BONES:
    eb = arm_data.edit_bones.new(name)
    eb.head = C @ P0[name]
    eb.tail = C @ (P0[name] + F0[name] @ Vector(tail))
    eb.roll = 0
    if parent: eb.parent = arm_data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
arm_data.display_type = 'STICK'
R_REST = {n: arm_data.bones[n].matrix_local.to_3x3() for n in NAMES}
K = {n: (C @ F0[n]).inverted() @ R_REST[n] for n in NAMES}

# mesh
me = bpy.data.meshes.new('Character')
me.from_pydata([C @ v for v in verts], [], faces)
me.update()
for m in mats: me.materials.append(m)
for poly, mi in zip(me.polygons, fmat):
    poly.material_index = mi
    poly.use_smooth = True
obj = bpy.data.objects.new('Character', me)
scene.collection.objects.link(obj)
obj.parent = arm
groups = {n: obj.vertex_groups.new(name=n) for n in NAMES if n != 'root'}
for i, w in enumerate(vweights):
    for n, val in w.items():
        if val > 1e-4: groups[n].add([i], val, 'REPLACE')
mod = obj.modifiers.new('Armature', 'ARMATURE')
mod.object = arm
print(f'mesh: {len(me.vertices)} verts, {len(me.polygons)} faces')

# ---------------------------------------------------------------- animation
def gait(phase, walk, run, t):
    """Port of the procedural walk; returns (euler offsets per bone, hips dy)."""
    s, c = math.sin(phase), math.cos(phase)
    idle = 1 - walk
    breathe = math.sin(TAU * t / 2.0)
    o = {}
    swing = 0.6 * walk + 0.28 * run
    knee = 0.75 * walk + 0.5 * run
    for side, sg, cc in (('L', -1, max(0, c)), ('R', 1, max(0, -c))):
        th = sg * swing * s
        sh = knee * cc + 0.06 * walk
        o[f'thigh_{side}'] = (th - 0.12 * run, 0, 0)
        o[f'shin_{side}'] = (sh + 0.1 * run, 0, 0)
        o[f'foot_{side}'] = (-(th + sh) * 0.7, 0, 0)
    dy = (0.025 * walk + 0.03 * run) * math.cos(2 * phase) - 0.05 * run + 0.006 * breathe * idle
    o['hips'] = (0, 0.1 * walk * s, 0.05 * walk * s)
    o['spine'] = (0.06 * walk + 0.14 * run + 0.015 * breathe * idle, 0, -0.04 * walk * s)
    o['chest'] = (0.01 * breathe * idle, -0.15 * walk * s, -0.02 * walk * s)
    o['head'] = (-(0.05 * walk + 0.12 * run) + 0.03 * math.sin(TAU * t / 4) * idle,
                 0.15 * math.sin(TAU * t / 4 + 1.0) * idle,
                 0.05 * walk * math.sin(phase + 0.6) + 0.04 * math.sin(TAU * t / 2 + 0.5) * idle)
    arm_swing = 0.45 * walk + 0.45 * run
    lagL, lagR = math.sin(phase - 0.7), math.sin(phase + math.pi - 0.7)
    o['upperArm_L'] = (arm_swing * s, 0, 0.04 * breathe * idle + 0.12 * run)
    o['upperArm_R'] = (-arm_swing * s, 0, -0.04 * breathe * idle - 0.12 * run)
    o['foreArm_L'] = (-0.15 - (0.25 * walk + 0.7 * run) * (0.5 + 0.5 * lagL), 0, 0)
    o['foreArm_R'] = (-0.15 - (0.25 * walk + 0.7 * run) * (0.5 + 0.5 * lagR), 0, 0)
    o['hand_L'] = (-0.1 * walk * lagL, 0, 0)
    o['hand_R'] = (-0.1 * walk * lagR, 0, 0)
    return o, dy

prev_q = {}
def set_pose(offsets, dy, frame):
    rots = {n: tuple(a + b for a, b in zip(REST[n], offsets.get(n, (0, 0, 0)))) for n in NAMES}
    Fp, _ = js_frames(rots)
    B = {}
    for name, parent, *_ in BONES:
        B[name] = C @ Fp[name] @ K[name]
        base = (B[parent] @ R_REST[parent].inverted() @ R_REST[name]) if parent else R_REST[name]
        q = (base.inverted() @ B[name]).to_quaternion()
        if name in prev_q and q.dot(prev_q[name]) < 0: q.negate()
        prev_q[name] = q
        pb = arm.pose.bones[name]
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = q
        pb.location = (0, 0, 0)
        if name == 'hips':
            pb.location = R_REST['hips'].inverted() @ (C @ Vector((0, dy, 0)))
        pb.keyframe_insert('rotation_quaternion', frame=frame, group=name)
        pb.keyframe_insert('location', frame=frame, group=name)

arm.animation_data_create()
def make_action(name, frames, fn):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data.action = act
    prev_q.clear()
    for f in range(frames + 1):
        offsets, dy = fn(f / frames, f / scene.render.fps)
        set_pose(offsets, dy, f)
    act.frame_range = (0, frames)
    for fc in act.fcurves:
        for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
    return act

make_action('Walk', 24, lambda u, t: gait(TAU * u, 1, 0, 0))
make_action('Run', 18, lambda u, t: gait(TAU * u, 1, 1, 0))
def blink(u, t):
    b = math.sin(math.pi * u) * 1.15
    return {'lid_L': (b, 0, 0), 'lid_R': (b, 0, 0)}, 0
make_action('Blink', 6, blink)
idle = make_action('Idle', 120, lambda u, t: gait(0, 0, 0, t))
arm.animation_data.action = idle
scene.frame_start, scene.frame_end = 0, 120

# ---------------------------------------------------------------- export
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(os.path.join(OUT, 'character.blend')))
bpy.ops.export_scene.fbx(
    filepath=os.path.abspath(os.path.join(OUT, 'character.fbx')),
    object_types={'ARMATURE', 'MESH'},
    use_selection=False,
    apply_scale_options='FBX_SCALE_ALL',
    axis_forward='-Z', axis_up='Y',
    mesh_smooth_type='FACE',
    add_leaf_bones=False,
    primary_bone_axis='Y', secondary_bone_axis='X',
    armature_nodetype='NULL',
    bake_anim=True,
    bake_anim_use_all_bones=True,
    bake_anim_use_nla_strips=False,
    bake_anim_use_all_actions=True,
    bake_anim_force_startend_keying=True,
    bake_anim_step=1.0,
    bake_anim_simplify_factor=0.0,
)
print('exported', os.listdir(OUT))
