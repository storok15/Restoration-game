"""Builds the Level 2 toy pickup truck and exports it for the game.

Run headless:  blender -b -P blender/build_pickup.py -- <out_dir>
Writes <out_dir>/pickup.glb and <out_dir>/pickup.blend.

Same units and conventions as build_truck.py (Blender -Y, the near side, becomes game +Z).
Removable groups (empties at the origin): Body, Chassis, Bumper_F, Bumper_R, Wheel_XX,
Windshield, Rear_Window, Window_N, Window_F, plus the pickup's own Tailgate, Grille,
Headlight_N/F, TailLight_N/F and LightBar. Light bar lamps are separate meshes lamp_0..lamp_5
so the game can show some of them broken.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: F401,F403
import bmesh
from mathutils import Vector

WHEEL_K = 0.72          # wheels are 72% the size of the monster truck's
WHEEL_X, WHEEL_Y, WHEEL_Z = 1.5, 0.86, 0.72
HALF_W = 1.02
FLOOR = 1.08            # bottom of the body, top of the frame rails
BELT = 2.0

M['lamp'] = mat('lamp_lens', srgb('#fffbea'), 0.0, 0.08, emit=srgb('#fff4c8'))

def taper(z):
    """Cab sides lean in above the belt line."""
    t = max(0.0, min(1.0, (z - BELT) / (2.76 - BELT)))
    return 1.0 - 0.1 * t

# ---------------------------------------------------------------- body

BODY = empty('Body')

def body_base():
    prof = [(-2.5, FLOOR), (-2.5, 1.95), (-0.55, 1.95), (-0.55, 2.68), (-0.47, 2.76), (0.40, 2.76),
            (0.50, 2.70), (0.98, 2.02), (2.40, 1.96), (2.5, 1.88), (2.5, FLOOR)]
    bm = bmesh.new()
    vs = [bm.verts.new((x, -HALF_W, z)) for x, z in prof]
    f = bm.faces.new(vs)
    bmesh.ops.reverse_faces(bm, faces=[f])
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    moved = [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, 2 * HALF_W, 0), verts=moved)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.y - e.verts[1].co.y) > 1.5], cuts=6)
    for v in bm.verts:
        if v.co.x > -0.6:
            v.co.y *= taper(v.co.z)
    o = mesh_obj('body_shell', bm, M['scrub'], BODY)
    for x in (-WHEEL_X, WHEEL_X):
        boolean(o, cyl('arch', 0.84, 3, (x, 0, WHEEL_Z), segs=48))
    # Open bed: no rear wall, the tailgate closes it.
    boolean(o, box('bedcut', (1.95, 1.8, 1.0), (-1.62, 0, 1.72)))
    # Wheel tubs inside the bed over the rear wheels.
    # They run right into the bed sides so there's no gap down to the wheels.
    for sgn in (-1, 1):
        # A closed hump: hollow underneath for the wheel, with a solid inner side plate.
        tub = cyl('tub', 0.93, 0.42, (-WHEEL_X, sgn * 0.78, WHEEL_Z), segs=48)
        boolean(tub, cyl('tub_in', 0.85, 0.5, (-WHEEL_X, sgn * 0.9, WHEEL_Z), segs=48))
        boolean(tub, box('tub_keep', (2.2, 0.42, 0.8), (-WHEEL_X, sgn * 0.78, 1.6)), 'INTERSECT')
        boolean(o, tub, 'UNION')
    # Bed floor between the tubs (the arch cuts took it out).
    boolean(o, box('bed_floor', (1.95, 1.24, 0.1), (-1.6, 0, 1.17)), 'UNION')
    # Side window recesses (glass sits inside them, the hollow cab shows through).
    for sgn in (-1, 1):
        bm = bmesh.new()
        ring = [bm.verts.new((x, sgn * (HALF_W * taper(z) + 0.2), z)) for x, z in SIDE_WIN]
        f = bm.faces.new(ring)
        ext = bmesh.ops.extrude_face_region(bm, geom=[f])
        for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]:
            v.co.y -= sgn * 0.48
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        boolean(o, mesh_obj('wincut', bm, M['scrub']))
    # Hood and door seams: shallow grooves.
    for x in (-0.53, 0.56):
        for sgn in (-1, 1):
            boolean(o, box('seam', (0.02, 0.04, 0.9), (x, sgn * HALF_W, 1.52)))
    bevel(o, 0.04, 3, 35)
    apply_mods(o)
    # Raised ribs along the bed floor (joined on: a boolean union drops them on this shell).
    ribs = [box('rib', (1.76, 0.07, 0.05), (-1.6, y, 1.235), bev=0.012) for y in (-0.42, -0.14, 0.14, 0.42)]
    return join('body_shell', [o] + ribs)

SIDE_WIN = [(-0.45, 2.1), (0.78, 2.1), (0.40, 2.64), (-0.45, 2.64)]
shell = body_base()

# Glass.
GLASS = {}
for sgn, gid in ((-1, 'N'), (1, 'F')):
    e = empty('Window_' + gid)
    ps = [(x, sgn * (HALF_W * taper(z) - 0.035), z) for x, z in SIDE_WIN]
    if sgn > 0:
        ps.reverse()
    GLASS[gid] = pane('glass_' + gid, ps, e)

def slope_glass(a, b, inset):
    (x0, z0), (x1, z1) = a, b
    dx, dz = x1 - x0, z1 - z0
    L = math.hypot(dx, dz)
    nx, nz = -dz / L, dx / L
    ps = []
    for t, s in ((inset, -1), (1 - inset, -1), (1 - inset, 1), (inset, 1)):
        x, z = x0 + dx * t - nx * 0.012, z0 + dz * t - nz * 0.012
        ps.append((x, s * HALF_W * taper(z) * 0.8, z))
    return ps

ws = slope_glass((0.50, 2.70), (0.98, 2.02), 0.08)
GLASS['WS'] = pane('glass_WS', ws, empty('Windshield'))
rw = [(-0.567, -0.6, 2.14), (-0.567, 0.6, 2.14), (-0.567, 0.6, 2.56), (-0.567, -0.6, 2.56)]
GLASS['RW'] = pane('glass_RW', rw, empty('Rear_Window'))

# ---------------------------------------------------------------- hollow cab

CAB_FLOOR = 1.62
CAB = [(-0.47, CAB_FLOOR), (-0.47, 2.62), (-0.40, 2.68), (0.38, 2.68), (0.46, 2.62), (0.88, 2.04), (0.88, CAB_FLOOR)]
CAB_HALF = 0.82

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

boolean(shell, prism('ws_cut', ws, (0.68, 0, 0.48)))
boolean(shell, prism('rw_cut', rw, (-1, 0, 0)))
boolean(shell, cab_cavity())

def inside_cab(c, tol=0.012):
    """Whether a face center lies on or inside the cab cavity."""
    if abs(c.y) > CAB_HALF + tol:
        return False
    n = len(CAB)
    for i in range(n):
        (x0, z0), (x1, z1) = CAB[i], CAB[(i + 1) % n]
        # Polygon is clockwise in (x, z); outside if left of any edge by more than tol.
        ex, ez = x1 - x0, z1 - z0
        L = math.hypot(ex, ez)
        if (ex * (c.z - z0) - ez * (c.x - x0)) / L > tol:
            return False
    return True

interior = split_cabin(shell, inside_cab)
# A bench seat, dashboard and steering wheel, so the cab isn't an empty box.
furn = cab_furniture(CAB_FLOOR, seat_x=(-0.4, 0.08), back_x=(-0.44, -0.3), seat_top=1.92, back_top=2.4,
                     dash=(0.56, 0.84, 2.08), wheel=(0.4, 0.4, 2.15), half=0.72)
interior = join('body_interior', [interior] + furn)
interior.parent = BODY

# Body trim that stays on the body.
trim = []
for sgn in (-1, 1):
    trim.append(box('handle', (0.2, 0.04, 0.05), (0.02, sgn * (HALF_W + 0.022), 1.9), M['chrome'], BODY, bev=0.012))
    trim.append(box('mirror_arm', (0.05, 0.16, 0.04), (0.82, sgn * (HALF_W * taper(2.2) + 0.08), 2.2), M['black'], BODY))
    trim.append(box('mirror', (0.08, 0.06, 0.24), (0.82, sgn * (HALF_W * taper(2.2) + 0.18), 2.24), M['black'], BODY, bev=0.02))
    trim.append(box('bed_cap', (1.95, 0.15, 0.03), (-1.55, sgn * 0.955, 1.965), M['black'], BODY, bev=0.01))
    trim.append(box('marker', (0.04, 0.1, 0.08), (2.505, sgn * 0.93, 1.25), M['amber'], BODY, bev=0.01))
    trim.append(box('side_marker', (0.14, 0.03, 0.07), (-2.3, sgn * (HALF_W + 0.012), 1.75), M['tail'], BODY, bev=0.008))
trim.append(cyl('fuel_cap', 0.08, 0.03, (-1.0, HALF_W + 0.01, 1.7), 'Y', M['chrome'], BODY, 20))
join('body_trim', trim)

# ---------------------------------------------------------------- removable trim on the body

# Grille: chrome surround with a black egg-crate insert. Two screws through the side rims.
GRILLE = empty('Grille')
gf = box('grille_frame', (0.05, 1.04, 0.48), (2.525, 0, 1.6), M['chrome'], bev=0.015)
boolean(gf, box('grille_open', (0.2, 0.72, 0.36), (2.55, 0, 1.6)))
gparts = [gf, box('grille_back', (0.03, 0.74, 0.38), (2.51, 0, 1.6), M['black'])]
for i in range(3):
    gparts.append(box('grille_h', (0.03, 0.72, 0.025), (2.53, 0, 1.51 + i * 0.09), M['chrome']))
for i in range(5):
    gparts.append(box('grille_v', (0.03, 0.025, 0.36), (2.53, -0.27 + i * 0.135, 1.6), M['chrome']))
join('grille', gparts).parent = GRILLE

# Headlights: square chrome bezels with round lenses.
for sgn, hid in ((-1, 'N'), (1, 'F')):
    e = empty('Headlight_' + hid)
    hp = [box('hl_bezel', (0.05, 0.34, 0.34), (2.525, sgn * 0.75, 1.6), M['chrome'], bev=0.02),
          cyl('hl_ring', 0.135, 0.03, (2.555, sgn * 0.75, 1.6), 'X', M['chrome'], segs=24)]
    join('headlight_' + hid, hp).parent = e
    cyl('headlight_lens_' + hid, 0.115, 0.04, (2.565, sgn * 0.75, 1.6), 'X', M['head'], e, 24)

# Tail lights on the back of the bed sides.
for sgn, tid in ((-1, 'N'), (1, 'F')):
    e = empty('TailLight_' + tid)
    tp = [box('tl_bezel', (0.03, 0.12, 0.44), (-2.515, sgn * 0.96, 1.62), M['chrome'], bev=0.008),
          box('tl_lens', (0.04, 0.09, 0.4), (-2.535, sgn * 0.96, 1.62), M['tail'], bev=0.012)]
    join('taillight_' + tid, tp).parent = e

# Tailgate: closes the back of the bed, two screws through the bottom corners into the sill.
TAILGATE = empty('Tailgate')
tg = box('tailgate_shell', (0.08, 1.76, 0.8), (-2.54, 0, 1.52), bev=0.025, segs=3)
for z in (1.36, 1.68):
    boolean(tg, box('tg_groove', (0.03, 1.5, 0.025), (-2.58, 0, z)))
tg.parent = TAILGATE
box('tailgate_handle', (0.03, 0.3, 0.07), (-2.585, 0, 1.82), M['black'], TAILGATE, bev=0.01)

# Light bar on the roof: a bar on two feet, six lamps. Each foot is screwed to the roof.
LIGHTBAR = empty('LightBar')
lb = [box('lb_bar', (0.16, 1.5, 0.14), (0.18, 0, 2.93), bev=0.03, segs=3)]
for sgn in (-1, 1):
    lb.append(box('lb_foot', (0.1, 0.1, 0.1), (0.18, sgn * 0.55, 2.82), bev=0.01))
    lb.append(box('lb_pad', (0.34, 0.2, 0.03), (0.13, sgn * 0.55, 2.775), bev=0.008))
join('lightbar_frame', lb).parent = LIGHTBAR
rings = []
for i in range(6):
    y = -0.625 + i * 0.25
    rings.append(cyl('lb_ring', 0.07, 0.03, (0.265, y, 2.93), 'X', M['chrome'], segs=24))
    cyl('lamp_%d' % i, 0.055, 0.03, (0.275, y, 2.93), 'X', M['lamp'], LIGHTBAR, 24)
join('lightbar_trim', rings).parent = LIGHTBAR

# ---------------------------------------------------------------- chassis

CHASSIS = empty('Chassis')
RAIL_Y, RAIL_Z = 0.55, 0.98
frame = []
for sgn in (-1, 1):
    frame.append(box('rail', (4.9, 0.16, 0.2), (0, sgn * RAIL_Y, RAIL_Z), bev=0.02))
    # Body mounts: the body screws go up from under the rail, through these pads, into the body floor.
    for x in (-0.6, 0.4):
        frame.append(box('body_mount', (0.24, 0.22, 0.04), (x, sgn * RAIL_Y, RAIL_Z - 0.12), bev=0.01))
for x in (-1.95, -0.25, 1.95):
    frame.append(box('cross', (0.12, 1.1, 0.12), (x, 0, RAIL_Z), bev=0.02))
for x in (-WHEEL_X, WHEEL_X):
    frame.append(cyl('axle', 0.085, 1.6, (x, 0, WHEEL_Z), 'Y', segs=24, bev=0.01))
    frame.append(sphere('diff', 0.2, (x, 0.1, WHEEL_Z), M['scrub'], scale=(1, 0.8, 1)))
    for sgn in (-1, 1):
        for k in range(2):
            frame.append(box('leaf', (0.9 - k * 0.24, 0.1, 0.035), (x, sgn * RAIL_Y, 0.83 + k * 0.04), bev=0.008))
        for dx in (-0.45, 0.45):
            frame.append(box('spring_hanger', (0.08, 0.1, 0.1), (x + dx, sgn * RAIL_Y, 0.85)))
        frame.append(cyl('shock', 0.05, 0.22, (x + 0.25, sgn * 0.72, 0.86), 'Z', segs=16))
frame.append(cyl('driveshaft', 0.05, 2.6, (0, 0.1, 0.76), 'X', segs=16))
join('chassis_frame', frame).parent = CHASSIS
ctrim = []
for x in (-WHEEL_X, WHEEL_X):
    for sgn in (-1, 1):
        ctrim.append(helix('coil', 0.075, 0.014, 0.2, 5, (x + 0.25, sgn * 0.72, 0.89), M['chrome'], CHASSIS))
        ctrim.append(cyl('shock_rod', 0.02, 0.14, (x + 0.25, sgn * 0.72, 1.02), 'Z', M['chrome'], CHASSIS, 12))
join('chassis_trim', ctrim)

# Bumpers: removable, two screws through the face into the frame rail ends.
for x, bid in ((2.62, 'F'), (-2.62, 'R')):
    be = empty('Bumper_' + bid)
    z = 1.0 if x > 0 else 0.97
    parts = [box('bumper', (0.18, 2.1, 0.26), (x, 0, z), bev=0.06, segs=4)]
    for sgn in (-1, 1):
        parts.append(box('bumper_arm', (0.2, 0.1, 0.1), (math.copysign(2.5, x), sgn * RAIL_Y, z), bev=0.02))
    join('bumper' + bid + '_frame', parts).parent = be

# ---------------------------------------------------------------- wheels

for wid, x, y in (('FN', WHEEL_X, -WHEEL_Y), ('FF', WHEEL_X, WHEEL_Y), ('RN', -WHEEL_X, -WHEEL_Y), ('RF', -WHEEL_X, WHEEL_Y)):
    w = empty('Wheel_' + wid, (x, y, WHEEL_Z), 0 if y < 0 else math.pi)
    make_rim('rim_' + wid, w, WHEEL_K)
    make_tire('tire_' + wid, w, WHEEL_K)

make_screw()
finish('pickup')
