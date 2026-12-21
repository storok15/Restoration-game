"""Shared Blender helpers for the game's models (build_truck.py, build_pickup.py).

Importing this resets Blender to an empty scene and reads the output folder from the
command line (blender -b -P <script> -- <out_dir>).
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
    'seat': mat('seat_vinyl', srgb('#5a2320'), 0.0, 0.55),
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

def scale_mesh(o, k):
    """Scale an object's mesh about its own origin."""
    if k == 1:
        return o
    o.scale = (k, k, k)
    select_only(o)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return o

def make_rim(name, parent, k=1.0):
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
    return scale_mesh(o, k)

def make_tire(name, parent, k=1.0):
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
    return scale_mesh(o, k)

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

def split_cabin(shell, inside):
    """Split the cab cavity's faces (those whose center passes `inside`) off the shell as a dark
    'body_interior' mesh."""
    select_only(shell)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_mode(type='FACE')
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.object.mode_set(mode='OBJECT')
    for poly in shell.data.polygons:
        poly.select = inside(poly.center)
    print('CAB FACES', sum(1 for p in shell.data.polygons if p.select), len(shell.data.polygons))
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    inner = [o for o in bpy.context.selected_objects if o != shell][0]
    inner.name = 'body_interior'
    inner.data.materials.clear()
    inner.data.materials.append(M['cabin'])
    return inner

def cab_furniture(floor, seat_x, back_x, seat_top, back_top, dash, wheel, half):
    """Bench seat, dashboard and steering wheel for a cab. Returns the objects (not yet joined).

    seat_x: (x0, x1) of the cushion; back_x: (x0, x1) of the backrest; dash: (x0, x1, top);
    wheel: (x, y, z) of the steering wheel center; half: half width of the seat."""
    out = []
    cx = (seat_x[0] + seat_x[1]) / 2
    out.append(box('seat', (seat_x[1] - seat_x[0], 2 * half, seat_top - floor), (cx, 0, (floor + seat_top) / 2), M['seat'], bev=0.03))
    bx = (back_x[0] + back_x[1]) / 2
    back = box('seat_back', (back_x[1] - back_x[0], 2 * half, back_top - floor), (bx, 0, (floor + back_top) / 2), M['seat'], bev=0.03)
    out.append(back)
    # Seam piping across the cushion and the backrest.
    out.append(box('seat_pipe', (0.02, 2 * half - 0.04, 0.012), (cx, 0, seat_top + 0.002), M['black']))
    dx = (dash[0] + dash[1]) / 2
    out.append(box('dash', (dash[1] - dash[0], 2 * half + 0.06, dash[2] - floor), (dx, 0, (floor + dash[2]) / 2), M['black'], bev=0.02))
    # Gauges on the dash face.
    for k in (-1, 1):
        out.append(cyl('gauge', 0.035, 0.01, (dash[0] - 0.004, wheel[1] + k * 0.06, dash[2] - 0.06), 'X', M['chrome'], segs=16))
    # Steering wheel: a ring tipped back toward the driver, on a column into the dash.
    wx, wy, wz = wheel
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, segments=12, radius=0.016, cap_ends=False)
    prof = list(bm.verts)
    for v in prof:
        v.co = Vector((v.co.x + 0.1, 0, v.co.y))
    bmesh.ops.spin(bm, geom=bm.verts[:] + bm.edges[:], axis=(0, 0, 1), cent=(0, 0, 0), angle=math.pi * 2, steps=28, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    ring = mesh_obj('steering_wheel', bm, M['black'])
    ring.rotation_euler = (0, math.radians(-62), 0)
    ring.location = (wx, wy, wz)
    out.append(ring)
    col_len = max(0.05, dash[0] - wx + 0.04)
    col = cyl('column', 0.018, col_len, (wx + col_len / 2, wy, wz - col_len * 0.35), 'X', M['black'], segs=10)
    col.rotation_euler = (0, math.radians(28), 0)
    out.append(col)
    out.append(cyl('hub', 0.03, 0.03, (wx, wy, wz), 'X', M['black'], segs=12))
    for o in out:
        select_only(o)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return out

def finish(base):
    """UV-unwrap and smooth everything, then save <base>.blend and export <base>.glb."""
    for o in list(scene.objects):
        if o.type != 'MESH':
            continue
        o.data.validate()
        if o.name.endswith('_shell') or o.name.endswith('_frame') or o.name.startswith('rim_'):
            smart_uv(o)
            shade_smooth(o, 35)
            # Big flat panels stay flat instead of picking up smeared shading from the bevels.
            wn = o.modifiers.new('wn', 'WEIGHTED_NORMAL')
            wn.keep_sharp = True
            wn.weight = 100
        elif not o.name.startswith('tire_'):
            shade_smooth(o, 35)

    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, base + '.blend'))
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, base + '.glb'), export_format='GLB', export_apply=True,
        export_texcoords=True, export_normals=True, export_materials='EXPORT', export_yup=True,
    )
    print('EXPORTED', OUT)
