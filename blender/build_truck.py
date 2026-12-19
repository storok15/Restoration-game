"""Builds the Level 1 toy monster truck and exports it for the game.

Run headless:  blender -b -P blender/build_truck.py -- <out_dir>
Writes <out_dir>/truck.glb and <out_dir>/truck.blend.

Units match the game: 1 unit ~ 10 cm of toy, wheels have radius 1, the truck is ~4.6 long.
Blender is Z-up; glTF export converts to Y-up, so Blender -Y (the near side) becomes +Z in game.

Naming contract with the game (src/truck.ts):
  Body/Chassis/Wheel_XX/Bumper_F/Bumper_R/Windshield/Rear_Window/Window_N/Window_F are
  empties (all at the origin) holding the parts.
  Meshes named *_shell, *_frame, rim_XX are "scrubbable": they get rust/paint layers in game.
  Everything else keeps its own material (trim, glass, lights, rubber).
  Screw is a template screw, head facing glTF +Z.
"""
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else os.path.abspath('out')
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
TAU = math.pi * 2

# ---------------------------------------------------------------- helpers

def mat(name, color, metal=0.0, rough=0.5, emit=None, alpha=1.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = 2.0
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        m.blend_method = 'BLEND'
    return m

def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

M = {
    'scrub': mat('scrub', srgb('#a05a3a'), 0.3, 0.7),
    'chrome': mat('chrome', srgb('#e8ebef'), 1.0, 0.12),
    'black': mat('black_plastic', srgb('#18191c'), 0.0, 0.45),
    'rubber': mat('rubber', srgb('#1a1a1c'), 0.0, 0.85),
    'glass': mat('glass', srgb('#1d3550'), 0.2, 0.05, alpha=0.75),
    'head': mat('headlight', srgb('#fff6d8'), 0.0, 0.1, emit=srgb('#fff1c0')),
    'tail': mat('taillight', srgb('#c3161c'), 0.0, 0.2, emit=srgb('#ff2020')),
    'screw': mat('screw_metal', srgb('#c9ced6'), 1.0, 0.3),
    'recess': mat('screw_recess', srgb('#0b0b0c'), 0.0, 0.9),
    'cabin': mat('cabin', srgb('#2b2d31'), 0.0, 0.8),
    'amber': mat('amber', srgb('#f59e0b'), 0.0, 0.2, emit=srgb('#ffb020')),
}

def link(obj, parent=None):
    scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj

def mesh_obj(name, bm, material, parent=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    me.materials.append(material)
    return link(o, parent)

def empty(name, loc=(0, 0, 0), rot_z=0.0, parent=None):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    e.rotation_euler = (0, 0, rot_z)
    return link(e, parent)

def select_only(*objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]

def apply_mods(o):
    select_only(o)
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)

def bevel(o, width, segs=3, angle=40):
    m = o.modifiers.new('bevel', 'BEVEL')
    m.width = width
    m.segments = segs
    m.limit_method = 'ANGLE'
    m.angle_limit = math.radians(angle)
    m.harden_normals = False
    return m

def boolean(o, cutter, op='DIFFERENCE'):
    m = o.modifiers.new('bool', 'BOOLEAN')
    m.operation = op
    m.object = cutter
    m.solver = 'EXACT'
    apply_mods(o)
    bpy.data.objects.remove(cutter, do_unlink=True)

def box(name, size, loc, material=None, parent=None, bev=0.0, segs=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(loc), verts=bm.verts)
    o = mesh_obj(name, bm, material or M['scrub'], parent)
    if bev:
        bevel(o, bev, segs, 30)
        apply_mods(o)
    return o

def cyl(name, r, depth, loc, axis='Y', material=None, parent=None, segs=32, r2=None, bev=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r if r2 is None else r2, depth=depth)
    if axis == 'Y':
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'))
    elif axis == 'X':
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y'))
    bmesh.ops.translate(bm, vec=Vector(loc), verts=bm.verts)
    o = mesh_obj(name, bm, material or M['scrub'], parent)
    if bev:
        bevel(o, bev, 2, 30)
        apply_mods(o)
    return o

def sphere(name, r, loc, material, parent=None, scale=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=12, radius=r)
    bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(loc), verts=bm.verts)
    return mesh_obj(name, bm, material, parent)

def tube(name, pts, r, material, parent=None):
    """Bent tube through points (roll bars, exhausts)."""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = r
    cu.bevel_resolution = 4
    sp = cu.splines.new('POLY')
    sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts):
        p.co = (*q, 1)
    o = link(bpy.data.objects.new(name, cu), parent)
    o.data.materials.append(material)
    select_only(o)
    bpy.ops.object.convert(target='MESH')
    return bpy.context.active_object

def helix(name, r, wire, h, turns, loc, material, parent=None):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = wire
    cu.bevel_resolution = 2
    sp = cu.splines.new('POLY')
    n = int(turns * 16)
    sp.points.add(n)
    for i, p in enumerate(sp.points):
        a = i / 16 * TAU
        p.co = (math.cos(a) * r, math.sin(a) * r, i / n * h - h / 2, 1)
    o = link(bpy.data.objects.new(name, cu), parent)
    o.location = loc
    o.data.materials.append(material)
    select_only(o)
    bpy.ops.object.convert(target='MESH')
    return bpy.context.active_object

def join(name, objs):
    select_only(*objs)
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    o.data.name = name
    return o

def smart_uv(o):
    select_only(o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.012, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')

def shade_smooth(o, angle=35):
    select_only(o)
    if bpy.app.version >= (4, 1, 0):
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    else:
        bpy.ops.object.shade_smooth()
        o.data.use_auto_smooth = True
        o.data.auto_smooth_angle = math.radians(angle)

def taper(z):
    """Cab sides lean in above the belt line."""
    t = max(0.0, min(1.0, (z - 2.46) / (3.12 - 2.46)))
    return 1.0 - 0.13 * t

# ---------------------------------------------------------------- body

BODY = empty('Body')
HALF_W = 1.0

def body_base():
    # Side profile (x forward, z up).
    prof = [(-2.08, 1.6), (-2.08, 2.74), (-0.6, 2.74), (-0.56, 2.78), (-0.40, 3.06), (-0.30, 3.12),
            (0.58, 3.12), (0.66, 3.06), (0.94, 2.52), (1.80, 2.44), (1.98, 2.36), (2.08, 2.2), (2.08, 1.6)]
    bm = bmesh.new()
    vs = [bm.verts.new((x, -HALF_W, z)) for x, z in prof]
    f = bm.faces.new(vs)
    bmesh.ops.reverse_faces(bm, faces=[f])
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    moved = [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, 2 * HALF_W, 0), verts=moved)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # Subdivide so the taper and bevels have something to work with.
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.y - e.verts[1].co.y) > 1.5], cuts=6)
    for v in bm.verts:
        if v.co.x > -0.62:
            v.co.y *= taper(v.co.z)
    o = mesh_obj('body_shell', bm, M['scrub'], BODY)
    # Wheel arches.
    for x in (-1.2, 1.2):
        c = cyl('arch', 0.78, 3, (x, 0, 1.6), segs=48)
        boolean(o, c)
    # Hollow bed.
    boolean(o, box('bedcut', (1.3, 1.76, 0.8), (-1.33, 0, 2.86)))
    # Window recesses (glass sits inside them).
    for sgn in (-1, 1):
        bm = bmesh.new()
        pts = [(-0.30, 2.62), (0.52, 2.62), (0.74, 2.98) if False else (0.62, 2.95), (0.52, 3.02), (-0.24, 3.02)]
        pts = [(-0.30, 2.6), (0.66, 2.6), (0.52, 3.0), (-0.22, 3.0)]
        ring = []
        for x, z in pts:
            y = sgn * HALF_W * taper(z)
            ring.append(bm.verts.new((x, y + sgn * 0.2, z)))
        f = bm.faces.new(ring)
        ext = bmesh.ops.extrude_face_region(bm, geom=[f])
        mv = [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]
        for v in mv:
            v.co.y -= sgn * 0.48
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        cut = mesh_obj('wincut', bm, M['scrub'])
        boolean(o, cut)
    bevel(o, 0.045, 3, 35)
    apply_mods(o)
    # Hood scoop.
    scoop = box('scoop', (0.55, 0.7, 0.16), (1.3, 0, 2.5), bev=0.05, segs=3)
    sc = box('scoop_mouth', (0.1, 0.56, 0.1), (1.04, 0, 2.52))
    boolean(scoop, sc)
    return join('body_shell', [o, scoop])

shell = body_base()

# Glass: side windows (in the recesses), windshield, rear window.
def quad(name, pts, material, parent):
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(p) for p in pts])
    return mesh_obj(name, bm, material, parent)

def pane(name, pts, parent):
    """Removable glass: a pane with some thickness and a black rubber seal around it."""
    g = quad(name + '_pane', pts, M['glass'], parent)
    sol = g.modifiers.new('solid', 'SOLIDIFY')
    sol.thickness = 0.03
    sol.offset = 0
    apply_mods(g)
    seal = tube(name + '_seal', [*pts, pts[0], pts[1]], 0.024, M['black'], parent)
    return join(name, [g, seal])

GLASS = {}
for sgn, gid in ((-1, 'N'), (1, 'F')):
    e = empty('Window_' + gid)
    pts = [(-0.30, 2.6), (0.66, 2.6), (0.52, 3.0), (-0.22, 3.0)]
    ps = [(x, sgn * (HALF_W * taper(z) - 0.035), z) for x, z in pts]
    if sgn > 0:
        ps.reverse()
    GLASS[gid] = pane('glass_' + gid, ps, e)
def slope_glass(a, b, inset, out):
    (x0, z0), (x1, z1) = a, b
    dx, dz = x1 - x0, z1 - z0
    L = math.hypot(dx, dz)
    nx, nz = dz / L * out, -dx / L * out  # outward normal (sign chosen by caller)
    ps = []
    for t, s in ((inset, -1), (1 - inset, -1), (1 - inset, 1), (inset, 1)):
        x, z = x0 + dx * t + nx * 0.012, z0 + dz * t + nz * 0.012
        ps.append((x, s * HALF_W * taper(z) * 0.82, z))
    return ps
ws = slope_glass((0.66, 3.06), (0.94, 2.52), 0.08, -1)
GLASS['WS'] = pane('glass_WS', ws, empty('Windshield'))
rw = slope_glass((-0.56, 2.78), (-0.40, 3.06), 0.14, -1)
GLASS['RW'] = pane('glass_RW', list(reversed(rw)), empty('Rear_Window'))

# ---------------------------------------------------------------- hollow cab
# Behind the glass is an empty cabin: cut openings for the windshield and rear window,
# hollow out the cab, then split the inside faces off as a dark, non-scrubbable mesh.
CAB = [(-0.46, 2.4), (-0.46, 2.76), (-0.31, 3.0), (0.56, 3.0), (0.84, 2.46), (0.84, 2.4)]
CAB_HALF = 0.8

def prism(name, pts, normal, out=0.06, depth=0.45, shrink=0.88):
    c = sum((Vector(p) for p in pts), Vector()) / len(pts)
    n = Vector(normal).normalized()
    bm = bmesh.new()
    for p in pts:
        q = c + (Vector(p) - c) * shrink
        bm.verts.new(q + n * out)
        bm.verts.new(q - n * depth)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    return mesh_obj(name, bm, M['scrub'])

def cab_cavity():
    bm = bmesh.new()
    vs = [bm.verts.new((x, -CAB_HALF, z)) for x, z in CAB]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    moved = [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, 2 * CAB_HALF, 0), verts=moved)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_obj('cab_cut', bm, M['scrub'])

# Outward normals: the windshield faces forward and up, the rear window backward and up.
boolean(shell, prism('ws_cut', ws, (0.54, 0, 0.28)))
boolean(shell, prism('rw_cut', rw, (-0.28, 0, 0.16)))
boolean(shell, cab_cavity())

def inside_cab(c, tol=0.012):
    if abs(c.y) > CAB_HALF + tol:
        return False
    n = len(CAB)
    for i in range(n):
        (x0, z0), (x1, z1) = CAB[i], CAB[(i + 1) % n]
        # Polygon is clockwise in (x, z); outside if left of any edge by more than tol.
        ex, ez = x1 - x0, z1 - z0
        L = math.hypot(ex, ez)
        cross = (ex * (c.z - z0) - ez * (c.x - x0)) / L
        if cross > tol:
            return False
    return True

select_only(shell)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_mode(type='FACE')
bpy.ops.mesh.select_all(action='DESELECT')
bpy.ops.object.mode_set(mode='OBJECT')
for poly in shell.data.polygons:
    poly.select = inside_cab(poly.center)
print('CAB FACES', sum(1 for p in shell.data.polygons if p.select), len(shell.data.polygons))
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.separate(type='SELECTED')
bpy.ops.object.mode_set(mode='OBJECT')
interior = [o for o in bpy.context.selected_objects if o != shell][0]
interior.name = 'body_interior'
interior.data.materials.clear()
interior.data.materials.append(M['cabin'])

trim = []
# Fender flares: half-torus around each arch, both sides.
for x in (-1.2, 1.2):
    for sgn in (-1, 1):
        bm = bmesh.new()
        bmesh.ops.create_circle(bm, segments=24, radius=0.06, cap_ends=False)
        prof = list(bm.verts)
        bm.free()
        bm = bmesh.new()
        n = 28
        rings = []
        for i in range(n + 1):
            a = math.pi * i / n
            c = Vector((x + math.cos(a) * 0.84, sgn * (HALF_W + 0.02), 1.6 + math.sin(a) * 0.84))
            rn = Vector((math.cos(a), 0, math.sin(a)))
            ring = []
            for j in range(10):
                b = TAU * j / 10
                off = rn * math.cos(b) * 0.09 + Vector((0, sgn, 0)) * math.sin(b) * 0.06
                ring.append(bm.verts.new(c + off))
            rings.append(ring)
        for i in range(n):
            for j in range(10):
                bm.faces.new([rings[i][j], rings[i][(j + 1) % 10], rings[i + 1][(j + 1) % 10], rings[i + 1][j]])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        trim.append(mesh_obj('flare', bm, M['black'], BODY))
# Grille with slats, headlights, bumper-less front fascia details.
trim.append(box('grille', (0.06, 1.2, 0.42), (2.09, 0, 2.0), M['black'], BODY, bev=0.02))
for i in range(7):
    trim.append(box('slat', (0.05, 0.035, 0.36), (2.12, -0.5 + i * (1.0 / 6), 2.0), M['chrome'], BODY))
for sgn in (-1, 1):
    trim.append(cyl('hl_ring', 0.15, 0.06, (2.1, sgn * 0.78, 2.04), 'X', M['chrome'], BODY, 24))
    trim.append(cyl('hl', 0.12, 0.07, (2.115, sgn * 0.78, 2.04), 'X', M['head'], BODY, 24))
    trim.append(box('tl', (0.05, 0.16, 0.4), (-2.09, sgn * 0.82, 2.3), M['tail'], BODY, bev=0.015))
    trim.append(box('handle', (0.18, 0.04, 0.05), (0.02, sgn * (HALF_W + 0.025), 2.36), M['chrome'], BODY, bev=0.012))
    # Side mirror on a stalk.
    trim.append(box('mirror_arm', (0.05, 0.16, 0.04), (0.82, sgn * (HALF_W * taper(2.66) + 0.08), 2.66), M['black'], BODY))
    trim.append(box('mirror', (0.08, 0.06, 0.2), (0.82, sgn * (HALF_W * taper(2.66) + 0.18), 2.7), M['black'], BODY, bev=0.02))
    # Exhaust stack behind the cab.
    trim.append(tube('stack', [(-0.7, sgn * 0.72, 2.5), (-0.7, sgn * 0.72, 3.4), (-0.8, sgn * 0.72, 3.55)], 0.055, M['chrome'], BODY))
# Roll bar with a light bar on top of the bed.
trim.append(tube('rollbar', [(-0.95, -0.86, 2.74), (-0.95, -0.86, 3.2), (-0.95, -0.62, 3.4), (-0.95, 0.62, 3.4), (-0.95, 0.86, 3.2), (-0.95, 0.86, 2.74)], 0.05, M['black'], BODY))
trim.append(tube('rollbar_brace', [(-0.95, 0, 3.4), (-1.75, 0, 2.48)], 0.04, M['black'], BODY))
trim.append(box('lightbar', (0.12, 1.2, 0.12), (0.1, 0, 3.2), M['black'], BODY, bev=0.02))
for i in range(4):
    trim.append(cyl('roof_light', 0.07, 0.05, (0.17, -0.45 + i * 0.3, 3.2), 'X', M['amber'], BODY, 20))
join('body_trim', trim)

# ---------------------------------------------------------------- chassis

CHASSIS = empty('Chassis')
frame = []
for sgn in (-1, 1):
    frame.append(box('rail', (4.2, 0.16, 0.24), (0, sgn * 0.62, 1.52), bev=0.025))
# Body mounts: the body screws go through the doors into these brackets.
for sgn in (-1, 1):
    frame.append(box('body_mount', (0.7, 0.05, 0.42), (0, sgn * 0.875, 1.83), bev=0.01))
    frame.append(box('body_mount_tab', (0.7, 0.24, 0.05), (0, sgn * 0.77, 1.645), bev=0.01))
for x in (-1.75, 0, 1.75):
    frame.append(box('cross', (0.14, 1.2, 0.14), (x, 0, 1.52), bev=0.02))
# Bumpers are their own removable parts, each held on by two screws through the face.
for x, bid in ((2.25, 'F'), (-2.25, 'R')):
    be = empty('Bumper_' + bid)
    parts = [box('bumper', (0.16, 2.1, 0.26), (x, 0, 1.62), bev=0.06, segs=4)]
    for sgn in (-1, 1):
        parts.append(box('bumper_arm', (0.4, 0.1, 0.1), (x * 0.95, sgn * 0.62, 1.58), bev=0.02))
    join('bumper' + bid + '_frame', parts).parent = be
for x in (-1.2, 1.2):
    frame.append(cyl('axle', 0.11, 2.36, (x, 0, 1.0), 'Y', segs=24, bev=0.01))
    frame.append(sphere('diff', 0.26, (x, 0.12, 1.0), M['scrub'], scale=(1, 0.8, 1)))
    for sgn in (-1, 1):
        # Leaf spring pack.
        for k in range(3):
            frame.append(box('leaf', (1.0 - k * 0.22, 0.12, 0.04), (x, sgn * 0.62, 1.16 + k * 0.05), bev=0.01))
        frame.append(box('spring_hanger', (0.1, 0.12, 0.3), (x - 0.5, sgn * 0.62, 1.3)))
        frame.append(box('spring_hanger', (0.1, 0.12, 0.3), (x + 0.5, sgn * 0.62, 1.3)))
        # Shock bodies (the coil springs are chrome trim).
        for dx in (-0.3, 0.3):
            frame.append(cyl('shock', 0.065, 0.5, (x + dx, sgn * 0.86, 1.38), 'Z', segs=16))
frame.append(cyl('driveshaft', 0.06, 2.0, (0, 0.12, 1.02), 'X', segs=16))
frame_obj = join('chassis_frame', frame)
frame_obj.parent = CHASSIS
ctrim = []
for x in (-1.2, 1.2):
    for sgn in (-1, 1):
        for dx in (-0.3, 0.3):
            ctrim.append(helix('coil', 0.1, 0.018, 0.42, 6, (x + dx, sgn * 0.86, 1.42), M['chrome'], CHASSIS))
            ctrim.append(cyl('shock_rod', 0.025, 0.3, (x + dx, sgn * 0.86, 1.72), 'Z', M['chrome'], CHASSIS, 12))
join('chassis_trim', ctrim)

# ---------------------------------------------------------------- wheels

def make_rim(name, parent):
    """Deep-dish RC monster truck rim: thick rounded lip, recessed face with a ring of
    round holes, raised hex hub in the middle (the wheel screw goes through it).
    Outer face toward -Y."""
    barrel = cyl('rim_barrel', 0.47, 0.34, (0, 0.05, 0), 'Y', segs=48, bev=0.02)
    # Lip: a thick ring around the dish.
    lip = cyl('rim_lip', 0.49, 0.14, (0, -0.18, 0), 'Y', segs=48, bev=0.035)
    boolean(lip, cyl('lip_cut', 0.39, 0.3, (0, -0.18, 0), 'Y', segs=48))
    bevel(lip, 0.02, 3, 30)
    apply_mods(lip)
    # Recessed face: the barrel's front, with a ring of round holes.
    for i in range(10):
        a = TAU * i / 10
        boolean(barrel, cyl('hole', 0.045, 0.12, (math.cos(a) * 0.27, -0.12, math.sin(a) * 0.27), 'Y', segs=16))
    # Hex hub with a round boss for the screw.
    hub = cyl('hub', 0.15, 0.14, (0, -0.19, 0), 'Y', segs=6, bev=0.015)
    boss = cyl('boss', 0.09, 0.03, (0, -0.27, 0), 'Y', segs=24, bev=0.008)
    o = join(name, [barrel, lip, hub, boss])
    o.parent = parent
    return o

def make_tire(name, parent):
    # Lathe profile around Y, then chunky staggered lugs.
    R, r, hw = 1.0, 0.47, 0.34
    prof = [(r, -hw + 0.05), (r + 0.06, -hw), (R - 0.14, -hw), (R - 0.07, -hw + 0.04), (R - 0.06, -hw + 0.12),
            (R - 0.06, hw - 0.12), (R - 0.07, hw - 0.04), (R - 0.14, hw), (r + 0.06, hw), (r, hw - 0.05)]
    bm = bmesh.new()
    seg = 64
    rings = []
    for i in range(seg):
        a = TAU * i / seg
        rings.append([bm.verts.new((math.cos(a) * pr, py, math.sin(a) * pr)) for pr, py in prof])
    for i in range(seg):
        for j in range(len(prof)):
            a, b = rings[i], rings[(i + 1) % seg]
            j2 = (j + 1) % len(prof)
            bm.faces.new([a[j], a[j2], b[j2], b[j]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    body = mesh_obj('tire_body', bm, M['rubber'])
    lugs = [body]
    for i in range(26):
        for side in (-1, 1):
            a = TAU * (i + (0.5 if side > 0 else 0)) / 26
            lug = box('lug', (0.2, 0.3, 0.12), (0, side * 0.16, 0), M['rubber'], bev=0.025)
            lug.rotation_euler = (0, -a + math.pi / 2, 0)
            lug.location = (math.cos(a) * (R - 0.02), 0, math.sin(a) * (R - 0.02))
            # Sidewall shoulder block.
            sh = box('shoulder', (0.14, 0.08, 0.1), (0, side * 0.33, -0.04), M['rubber'], bev=0.02)
            sh.rotation_euler = lug.rotation_euler
            sh.location = lug.location
            lugs += [lug, sh]
    for o in lugs:
        select_only(o)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o = join(name, lugs)
    o.parent = parent
    shade_smooth(o, 40)
    return o

for wid, x, y in (('FN', 1.2, -1.25), ('FF', 1.2, 1.25), ('RN', -1.2, -1.25), ('RF', -1.2, 1.25)):
    w = empty('Wheel_' + wid, (x, y, 1.0), 0 if y < 0 else math.pi)
    rim = make_rim('rim_' + wid, w)
    make_tire('tire_' + wid, w)

# ---------------------------------------------------------------- screw template (head toward -Y)

def make_screw():
    """Phillips pan-head screw: domed head with a tapered cross recess, threaded shank.
    The recess faces get their own material (screw_recess) so the game can shade them dark."""
    # Lathe the pan head around Y (underside at y=0, top of the dome toward -Y).
    prof = [(0.0, 0.0), (0.098, 0.0), (0.1, -0.008), (0.1, -0.022), (0.094, -0.038), (0.08, -0.05),
            (0.058, -0.058), (0.03, -0.062), (0.0, -0.063)]
    bm = bmesh.new()
    seg = 40
    ring_prof = prof[1:-1]
    rings = []
    for k in range(seg):
        a = TAU * k / seg
        rings.append([bm.verts.new((math.cos(a) * r, y, math.sin(a) * r)) for r, y in ring_prof])
    bottom = bm.verts.new((0, prof[0][1], 0))
    top = bm.verts.new((0, prof[-1][1], 0))
    for k in range(seg):
        a, b = rings[k], rings[(k + 1) % seg]
        for m in range(len(ring_prof) - 1):
            bm.faces.new([a[m], a[m + 1], b[m + 1], b[m]])
        bm.faces.new([bottom, a[0], b[0]])
        bm.faces.new([top, b[-1], a[-1]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    head = mesh_obj('head', bm, M['screw'])
    # Cross recess: two slots, trimmed by an upside-down cone so they taper to a point.
    for size in ((0.15, 0.06, 0.024), (0.024, 0.06, 0.15)):
        slot = box('slot', size, (0, -0.06, 0))
        boolean(slot, cyl('cone', 0.004, 0.056, (0, -0.062, 0), 'Y', r2=0.125, segs=24), 'INTERSECT')
        boolean(head, slot)
    me = head.data
    me.materials.append(M['recess'])
    for poly in me.polygons:
        c = poly.center
        if math.hypot(c.x, c.z) < 0.074 and abs(poly.normal.y) < 0.93 and c.y > -0.064:
            poly.material_index = 1
    parts = [head]
    shaft = cyl('shaft', 0.034, 0.26, (0, 0.13, 0), 'Y', M['screw'], segs=16, r2=0.02)
    parts.append(shaft)
    for i in range(7):
        parts.append(cyl('thread', 0.043 - i * 0.002, 0.012, (0, 0.03 + i * 0.033, 0), 'Y', M['screw'], segs=16))
    s = join('Screw', parts)
    s.location = (3.5, -2.5, 0.1)
    return s
make_screw()

# ---------------------------------------------------------------- finish

for o in list(scene.objects):
    if o.type != 'MESH':
        continue
    if o.name.endswith('_shell') or o.name.endswith('_frame') or o.name.startswith('rim_'):
        smart_uv(o)
        shade_smooth(o, 35)
    elif not o.name.startswith('tire_'):
        shade_smooth(o, 35)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'truck.blend'))
bpy.ops.export_scene.gltf(
    filepath=os.path.join(OUT, 'truck.glb'), export_format='GLB', export_apply=True,
    export_texcoords=True, export_normals=True, export_materials='EXPORT', export_yup=True,
)
print('EXPORTED', OUT)
