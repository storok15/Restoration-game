"""Builds the Level 3 toy tractor and exports it for the game.

Run headless:  blender -b -P blender/build_tractor.py -- <out_dir>
Writes <out_dir>/tractor.glb and <out_dir>/tractor.blend.

Same units and conventions as build_truck.py (Blender -Y, the near side, becomes game +Z).
Removable groups (empties at the origin): Hood, Fender_N, Fender_F, Seat, Exhaust, Bumper_F
(the front weights), Grille, Headlight_N/F, Steering and Wheel_XX. Chassis (engine, gearbox,
deck and axles) stays put. Big rear wheels, small front ones.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: F401,F403
import bmesh
from mathutils import Vector

# Rear wheels: big (110% of the monster truck's), front ones small (55%).
RW_K, RW_X, RW_Y = 1.1, -1.15, 1.2
FW_K, FW_X, FW_Y = 0.55, 1.65, 0.72
RW_Z, FW_Z = RW_K, FW_K
DECK_TOP = 1.575
HOOD_TOP = 1.91

# ---------------------------------------------------------------- chassis: engine, gearbox, deck, axles

CHASSIS = empty('Chassis')
ch = [
    box('engine', (1.9, 0.6, 0.7), (0.95, 0, 1.1), bev=0.04),
    box('head', (1.5, 0.44, 0.1), (0.9, 0, 1.49), bev=0.03),
    box('oil_pan', (1.4, 0.5, 0.2), (0.9, 0, 0.66), bev=0.04),
    box('radiator', (0.12, 0.56, 0.8), (1.9, 0, 1.38), bev=0.02),
    box('nose', (0.2, 0.5, 0.45), (2.0, 0, 0.92), bev=0.03),
    box('bolster', (0.3, 0.42, 0.3), (FW_X, 0, 0.72), bev=0.03),
    box('front_axle', (0.16, 1.3, 0.14), (FW_X, 0, FW_Z), bev=0.03),
    box('bell', (0.7, 0.56, 0.56), (-0.35, 0, 1.0), bev=0.05),
    box('gearbox', (1.0, 1.0, 0.75), (-1.15, 0, 1.15), bev=0.06),
    box('deck', (1.25, 1.62, 0.05), (-1.075, 0, DECK_TOP - 0.025), bev=0.012),
    box('hitch', (0.1, 0.5, 0.3), (-1.69, 0, 0.95), bev=0.02),
]
# Drawbar: cut its pin hole on its own (a boolean on the joined chassis
# dropped pieces of it), then let it run back into the gearbox.
drawbar = box('drawbar', (0.6, 0.2, 0.06), (-1.8, 0, 0.9), bev=0.015)
boolean(drawbar, cyl('pin_hole', 0.05, 0.3, (-2.0, 0, 0.9), 'Z', segs=16))
ch.append(drawbar)
for i in range(4):
    ch.append(cyl('plug', 0.035, 0.08, (0.4 + i * 0.35, 0, 1.56), 'Z', segs=12))
for sgn in (-1, 1):
    # Rear axle housings out to the wheels, with a flange at each end.
    ch.append(cyl('rear_axle', 0.12, RW_Y - 0.08 - 0.45, (RW_X, sgn * (0.45 + (RW_Y - 0.08 - 0.45) / 2), RW_Z), 'Y', segs=24, bev=0.01))
    ch.append(cyl('axle_flange', 0.2, 0.05, (RW_X, sgn * 0.6, RW_Z), 'Y', segs=24, bev=0.01))
    # Front spindles.
    ch.append(cyl('spindle', 0.06, FW_Y - 0.04 - 0.6, (FW_X, sgn * (0.6 + (FW_Y - 0.04 - 0.6) / 2), FW_Z), 'Y', segs=16))
    ch.append(cyl('king_pin', 0.05, 0.22, (FW_X, sgn * 0.62, FW_Z), 'Z', segs=16))
    # Radiator fins.
    for k in range(5):
        ch.append(box('fin', (0.02, 0.03, 0.7), (1.965, sgn * (0.06 + k * 0.05), 1.38)))
CHASSIS_MESH = join('chassis_frame', ch)
CHASSIS_MESH.parent = CHASSIS

# ---------------------------------------------------------------- hood with the dash at its back

HOOD = empty('Hood')
hood = box('hood_shell', (2.15, 0.8, 0.62), (1.0, 0, HOOD_TOP - 0.31))
bevel(hood, 0.14, 4, 35)
apply_mods(hood)
# Hollow underneath so it sits over the engine.
boolean(hood, box('hood_in', (2.02, 0.68, 0.62), (1.0, 0, HOOD_TOP - 0.37)))
# Grille opening in the nose.
boolean(hood, box('grille_open', (0.3, 0.56, 0.46), (2.05, 0, 1.6)))
# Side louvers.
for sgn in (-1, 1):
    for k in range(4):
        boolean(hood, box('louver', (0.06, 0.08, 0.34), (1.25 + k * 0.16, sgn * 0.4, 1.62)))
dash = box('dash', (0.2, 0.84, 0.95), (-0.15, 0, 1.75), bev=0.05)
boolean(dash, cyl('column_hole', 0.05, 0.4, (-0.15, 0, 2.05), 'X', segs=16))
hood = join('hood_shell', [hood, dash])
hood.parent = HOOD
cyl('gauge', 0.06, 0.02, (-0.26, -0.22, 1.98), 'X', M['chrome'], HOOD, 20)
cyl('gauge_face', 0.05, 0.02, (-0.27, -0.22, 1.98), 'X', M['head'], HOOD, 20)
cyl('fuel_cap', 0.08, 0.06, (0.2, 0, HOOD_TOP + 0.02), 'Z', M['chrome'], HOOD, 20)

# Grille: chrome frame and bars in the nose opening.
GRILLE = empty('Grille')
gf = box('grille_frame', (0.04, 0.6, 0.5), (2.075, 0, 1.6), M['chrome'], bev=0.012)
boolean(gf, box('grille_cut', (0.2, 0.5, 0.4), (2.08, 0, 1.6)))
gp = [gf, box('grille_back', (0.02, 0.52, 0.42), (2.05, 0, 1.6), M['black'])]
for i in range(7):
    gp.append(box('grille_bar', (0.025, 0.5, 0.02), (2.07, 0, 1.43 + i * 0.057), M['chrome']))
join('grille', gp).parent = GRILLE

# Headlights on the sides of the hood, near the front.
for sgn, hid in ((-1, 'N'), (1, 'F')):
    e = empty('Headlight_' + hid)
    y = sgn * 0.47
    hp = [cyl('hl_body', 0.09, 0.14, (1.78, y, 1.74), 'X', M['chrome'], segs=24, bev=0.02),
          box('hl_bracket', (0.08, 0.08, 0.06), (1.74, sgn * 0.42, 1.74), M['black'])]
    join('headlight_' + hid, hp).parent = e
    cyl('headlight_lens_' + hid, 0.075, 0.03, (1.86, y, 1.74), 'X', M['head'], e, 24)

# Steering wheel on a column out of the dash.
STEER = empty('Steering')
bm = bmesh.new()
bmesh.ops.create_circle(bm, segments=12, radius=0.026, cap_ends=False)
for v in bm.verts:
    v.co = Vector((v.co.x + 0.26, 0, v.co.y))
bmesh.ops.spin(bm, geom=bm.verts[:] + bm.edges[:], axis=(0, 0, 1), cent=(0, 0, 0), angle=TAU, steps=36, use_duplicate=False)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
ring = mesh_obj('wheel_ring', bm, M['black'])
spokes = [ring] + [box('spoke', (0.5, 0.03, 0.02), (0, 0, 0), M['black']) for _ in range(2)]
spokes[2].rotation_euler = (0, 0, math.pi / 2)
spokes.append(cyl('wheel_hub', 0.05, 0.05, (0, 0, 0), 'Z', M['chrome'], segs=16))
for o in spokes:
    select_only(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
sw = join('steering_wheel', spokes)
sw.rotation_euler = (0, math.radians(-50), 0)
sw.location = (-0.62, 0, 2.3)
col = tube('column', [(-0.1, 0, 2.05), (-0.62, 0, 2.3)], 0.03, M['black'])
st = join('steering', [sw, col])
select_only(st)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
st.parent = STEER

# Exhaust stack: a pipe up out of the hood with a rain cap, its flange screwed to the hood top.
EXH = empty('Exhaust')
ex = [box('exh_flange', (0.36, 0.2, 0.03), (1.25, 0, HOOD_TOP + 0.015), bev=0.008),
      cyl('exh_pipe', 0.065, 0.95, (1.25, 0, HOOD_TOP + 0.5), 'Z', segs=24),
      cyl('exh_collar', 0.085, 0.08, (1.25, 0, HOOD_TOP + 0.08), 'Z', segs=24, bev=0.01),
      cyl('exh_muffler', 0.1, 0.32, (1.25, 0, HOOD_TOP + 0.45), 'Z', segs=24, bev=0.03)]
cap = cyl('exh_cap', 0.09, 0.02, (0, 0, 0), 'Z', segs=24, bev=0.005)
cap.rotation_euler = (0, math.radians(-35), 0)
cap.location = (1.21, 0, HOOD_TOP + 1.0)
select_only(cap)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
ex.append(cap)
join('exhaust_frame', ex).parent = EXH

# Front weights on a bracket screwed to the nose.
BUMPER = empty('Bumper_F')
# Two screws go through the top of the bracket, above the weights, into the nose.
bw = [box('weight_bracket', (0.08, 0.6, 0.5), (2.14, 0, 0.9), bev=0.015)]
for k in range(3):
    bw.append(box('weight', (0.24, 0.7, 0.1), (2.3, 0, 0.62 + k * 0.12), bev=0.025))
    bw.append(box('weight_handle', (0.06, 0.2, 0.05), (2.44, 0, 0.62 + k * 0.12), bev=0.015))
join('bumperF_frame', bw).parent = BUMPER

# ---------------------------------------------------------------- rear fenders

def fender(gid, sgn):
    e = empty('Fender_' + gid)
    R = 1.24
    a0, a1 = math.radians(25), math.radians(172)
    y0, y1 = sgn * 0.76, sgn * 1.66
    bm = bmesh.new()
    n = 28
    rows = []
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n
        x, z = RW_X + math.cos(a) * R, RW_Z + math.sin(a) * R
        rows.append((bm.verts.new((x, y0, z)), bm.verts.new((x, y1, z))))
    for i in range(n):
        bm.faces.new([rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    arc = mesh_obj('fender_arc', bm, M['scrub'])
    sol = arc.modifiers.new('solid', 'SOLIDIFY')
    sol.thickness = 0.04
    sol.offset = 0
    apply_mods(arc)
    # Rolled outer edge.
    edge = tube('fender_edge', [(RW_X + math.cos(a0 + (a1 - a0) * i / n) * R, y1, RW_Z + math.sin(a0 + (a1 - a0) * i / n) * R) for i in range(n + 1)], 0.035, M['scrub'])
    # Flat inner panel down to the deck: the part of the circle above the deck.
    h = DECK_TOP - RW_Z
    half = math.sqrt(R * R - h * h)
    pts = [(RW_X + half, DECK_TOP)]
    for i in range(1, 24):
        a = math.acos(half / R) + (math.pi - 2 * math.acos(half / R)) * i / 24
        pts.append((RW_X + math.cos(a) * R, RW_Z + math.sin(a) * R))
    pts.append((RW_X - half, DECK_TOP))
    bm = bmesh.new()
    vs = [bm.verts.new((x, y0, z)) for x, z in pts]
    bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    for v in [g for g in ext['geom'] if isinstance(g, bmesh.types.BMVert)]:
        v.co.y += sgn * 0.035
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    panel = mesh_obj('fender_panel', bm, M['scrub'])
    # Lip running inboard from the panel along the deck; the screws go down through it,
    # far enough in that their heads clear the panel.
    lip = box('fender_lip', (1.2, 0.23, 0.025), (RW_X + 0.05, sgn * 0.655, DECK_TOP + 0.0125), bev=0.006)
    o = join('fender' + gid + '_frame', [arc, edge, panel, lip])
    o.parent = e
    return o

fender('N', -1)
fender('F', 1)

# ---------------------------------------------------------------- seat

SEAT = empty('Seat')
SEAT_X, SEAT_Z = -1.42, 2.08
pan = box('seat_pan', (0.46, 0.54, 0.06), (SEAT_X, 0, SEAT_Z), bev=0.025)
for dx, dy in ((0, 0), (0.12, 0.14), (0.12, -0.14), (-0.1, 0.14), (-0.1, -0.14)):
    boolean(pan, cyl('seat_hole', 0.032, 0.2, (SEAT_X + dx, dy, SEAT_Z), 'Z', segs=16))
back = box('seat_back', (0.06, 0.54, 0.34), (SEAT_X - 0.24, 0, SEAT_Z + 0.16), bev=0.025)
back.rotation_euler = (0, math.radians(-12), 0)
sides = [box('seat_side', (0.36, 0.05, 0.12), (SEAT_X - 0.04, s * 0.27, SEAT_Z + 0.06), bev=0.02) for s in (-1, 1)]
spring = box('seat_spring', (0.86, 0.12, 0.04), (0, 0, 0), bev=0.01)
spring.rotation_euler = (0, math.radians(26), 0)
spring.location = (-1.06, 0, 1.83)
foot = box('seat_foot', (0.3, 0.56, 0.03), (-0.72, 0, DECK_TOP + 0.015), bev=0.008)
post = box('seat_post', (0.06, 0.1, 0.2), (-0.7, 0, DECK_TOP + 0.11), bev=0.01)
for o in (back, spring):
    select_only(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
join('seat_frame', [pan, back, spring, foot, post] + sides).parent = SEAT

# ---------------------------------------------------------------- wheels

def make_lug_tire(name, parent, k):
    """Tractor tire: tall sidewalls and chevron lugs across the tread."""
    R, r, hw = 1.0, 0.47, 0.34
    prof = [(r, -hw + 0.05), (r + 0.06, -hw), (R - 0.16, -hw), (R - 0.1, -hw + 0.05), (R - 0.09, -hw + 0.12),
            (R - 0.09, hw - 0.12), (R - 0.1, hw - 0.05), (R - 0.16, hw), (r + 0.06, hw), (r, hw - 0.05)]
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
    parts = [mesh_obj('tire_body', bm, M['rubber'])]
    n = 20
    for i in range(n):
        for side in (-1, 1):
            a = TAU * (i + (0.5 if side > 0 else 0)) / n
            # A bar from the center line out to the shoulder, swept back like a V.
            # Box axes: x along the tread, y across it, z out from the wheel; turning about z sweeps it back.
            lug = box('lug', (0.1, 0.36, 0.12), (0, 0, 0), M['rubber'], bev=0.02)
            lug.rotation_euler = (0, 0, math.radians(side * 32))
            select_only(lug)
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            for v in lug.data.vertices:
                v.co.y += side * 0.16
            lug.rotation_euler = (0, -a + math.pi / 2, 0)
            lug.location = (math.cos(a) * (R - 0.05), 0, math.sin(a) * (R - 0.05))
            parts.append(lug)
    for o in parts:
        select_only(o)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o = join(name, parts)
    o.parent = parent
    shade_smooth(o, 40)
    return scale_mesh(o, k)

def make_rib_tire(name, parent, k):
    """Front tractor tire: smooth with three raised ribs around it."""
    R, r, hw = 1.0, 0.47, 0.3
    prof = [(r, -hw + 0.05), (r + 0.06, -hw), (R - 0.14, -hw), (R - 0.05, -hw + 0.06), (R - 0.02, -0.2),
            (R - 0.06, -0.15), (R + 0.02, -0.1), (R + 0.02, -0.04), (R - 0.06, -0.02), (R - 0.06, 0.02),
            (R + 0.02, 0.04), (R + 0.02, 0.1), (R - 0.06, 0.15), (R - 0.02, 0.2), (R - 0.05, hw - 0.06),
            (R - 0.14, hw), (r + 0.06, hw), (r, hw - 0.05)]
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
    o = mesh_obj(name, bm, M['rubber'], parent)
    shade_smooth(o, 40)
    return scale_mesh(o, k)

for wid, x, y, z, k in (('FN', FW_X, -FW_Y, FW_Z, FW_K), ('FF', FW_X, FW_Y, FW_Z, FW_K),
                        ('RN', RW_X, -RW_Y, RW_Z, RW_K), ('RF', RW_X, RW_Y, RW_Z, RW_K)):
    w = empty('Wheel_' + wid, (x, y, z), 0 if y < 0 else math.pi)
    make_rim('rim_' + wid, w, k)
    (make_lug_tire if wid[0] == 'R' else make_rib_tire)('tire_' + wid, w, k)

make_screw()
finish('tractor')
