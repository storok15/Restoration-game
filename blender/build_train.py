"""Builds the Level 5 toy steam engine and exports it for the game.

Run headless:  blender -b -P blender/build_train.py -- <out_dir>
Writes <out_dir>/train.glb and <out_dir>/train.blend.

Same units and conventions as build_truck.py (front toward +X; Blender -Y, the near side, becomes
game +Z). Chassis (frame, running boards and cylinders) stays put. Removable groups: Boiler, Cab,
Stack, Pilot (the cowcatcher), Lead (the small front wheels), Wheel_RN/RF/FN/FF, Rod_N/F, Bell, Door
(the round smokebox door) and Board. The board is the headlight's circuit board: it is modeled
facing -Y at its own origin, and its empty turns it to face forward. The game finds the bulb on it
by the name led_0; the wires are added by the game (src/three/wiring.ts).
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: F401,F403
import bmesh
from mathutils import Vector

DECK = 1.34          # top of the running boards
BZ = DECK + 0.7      # boiler center line
WR, WY = 0.62, 0.78  # driving wheels: radius, and distance out from the middle
WX = {'R': -0.95, 'F': 0.35}
PIN = 0.3            # crank pin, this far below the wheel's center
FRONT = 1.9          # front of the smokebox

M['pcb'] = mat('pcb', srgb('#14613a'), 0.0, 0.45)
M['copper'] = mat('copper', srgb('#d08a4a'), 0.9, 0.3)
M['led'] = mat('led', srgb('#ffffff'), 0.0, 0.2)
M['brass'] = mat('brass', srgb('#c89b3c'), 1.0, 0.25)

# ---------------------------------------------------------------- chassis

CHASSIS = empty('Chassis')
ch = [box('frame_block', (3.55, 0.9, 0.5), (-0.13, 0, 0.8), bev=0.04),
      box('deck_web', (3.5, 0.8, 0.28), (-0.13, 0, 1.16), bev=0.02),
      box('running_board', (3.7, 1.8, 0.06), (-0.1, 0, DECK - 0.03), bev=0.015),
      box('front_beam', (0.12, 1.6, 0.34), (1.7, 0, 1.0), bev=0.025),
      box('rear_beam', (0.1, 1.5, 0.3), (-1.93, 0, 1.02), bev=0.025),
      box('coupler', (0.3, 0.14, 0.1), (-2.08, 0, 0.98), bev=0.03)]
for s in (-1, 1):
    # Steam cylinders, with a pipe up to the running board.
    ch.append(cyl('cylinder', 0.18, 0.5, (1.35, s * 0.72, 0.86), 'X', segs=28, bev=0.02))
    for x in (1.1, 1.6):
        ch.append(cyl('cyl_cap', 0.2, 0.04, (x, s * 0.72, 0.86), 'X', segs=28, bev=0.01))
    ch.append(box('steam_chest', (0.34, 0.28, 0.3), (1.35, s * 0.7, 1.15), bev=0.03))
    ch.append(cyl('piston', 0.035, 0.12, (1.06, s * 0.72, 0.86), 'X', segs=12))
    for x in WX.values():
        # Axle stubs the driving wheels screw onto.
        ch.append(cyl('axle', 0.11, 0.26, (x, s * 0.55, WR), 'Y', segs=24, bev=0.01))
join('chassis_frame', ch).parent = CHASSIS

# ---------------------------------------------------------------- boiler with smokebox, dome and foot plate

BOILER = empty('Boiler')
smoke = cyl('smokebox', 0.7, 0.66, (FRONT - 0.33, 0, BZ), 'X', segs=56, bev=0.02)
boolean(smoke, cyl('cavity', 0.5, 0.4, (FRONT - 0.14, 0, BZ), 'X', segs=48))
bp = [smoke,
      cyl('barrel', 0.6, 2.2, (0.2, 0, BZ), 'X', segs=56),
      box('foot_plate', (2.7, 1.68, 0.05), (0.5, 0, DECK + 0.025), bev=0.012),
      box('saddle', (0.6, 0.8, 0.3), (1.5, 0, DECK + 0.16), bev=0.03),
      box('firebox', (0.6, 0.9, 0.5), (-0.55, 0, DECK + 0.25), bev=0.04),
      box('stack_pad', (0.8, 0.36, 0.2), (1.5, 0, BZ + 0.67), bev=0.02),
      cyl('dome', 0.2, 0.22, (0.75, 0, BZ + 0.66), 'Z', segs=32),
      sphere('dome_top', 0.2, (0.75, 0, BZ + 0.77), M['scrub'], None, (1, 1, 0.7))]
for x in (-0.75, -0.1, 0.5, 1.05):
    bp.append(cyl('band', 0.618, 0.06, (x, 0, BZ), 'X', segs=56, bev=0.008))
for s in (-1, 1):
    # Handrail down each side.
    bp.append(tube('handrail', [(-0.6, s * 0.55, BZ + 0.42), (1.7, s * 0.55, BZ + 0.42)], 0.018, M['scrub']))
    for x in (-0.55, 0.3, 1.1):
        bp.append(cyl('rail_post', 0.02, 0.18, (x, s * 0.5, BZ + 0.42), 'Y', segs=10))
join('boiler_shell', bp).parent = BOILER

# Bell in a bracket, between the dome and the cab.
BELL = empty('Bell')
bm = bmesh.new()
prof = [(0.0, 0.16), (0.05, 0.155), (0.075, 0.12), (0.085, 0.05), (0.125, 0.0), (0.115, -0.005), (0.0, 0.03)]
rings = []
for i in range(28):
    a = TAU * i / 28
    rings.append([bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)) for r, z in prof[1:-1]])
for i in range(28):
    a, b = rings[i], rings[(i + 1) % 28]
    for j in range(len(a) - 1):
        bm.faces.new([a[j], b[j], b[j + 1], a[j + 1]])
bm.faces.new([r[0] for r in rings])
bm.faces.new([r[-1] for r in rings])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bell = mesh_obj('bell_body', bm, M['brass'])
bell.location = (0.15, 0, BZ + 0.7)
apply = [bell, tube('bell_yoke', [(0.15, -0.17, BZ + 0.57), (0.15, -0.17, BZ + 0.86), (0.15, 0, BZ + 0.92), (0.15, 0.17, BZ + 0.86), (0.15, 0.17, BZ + 0.57)], 0.022, M['brass']),
         sphere('clapper', 0.03, (0.15, 0, BZ + 0.69), M['black'])]
select_only(bell)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
join('bell', apply).parent = BELL

# ---------------------------------------------------------------- smokestack

STACK = empty('Stack')
SZ = BZ + 0.77
sp = [box('stack_flange', (0.78, 0.32, 0.04), (1.5, 0, SZ + 0.02), bev=0.01),
      cyl('stack_base', 0.17, 0.08, (1.5, 0, SZ + 0.08), 'Z', segs=32, bev=0.015),
      cyl('stack_pipe', 0.11, 0.5, (1.5, 0, SZ + 0.3), 'Z', segs=32, r2=0.16),
      cyl('stack_rim', 0.19, 0.07, (1.5, 0, SZ + 0.56), 'Z', segs=32, bev=0.02)]
for o in sp[2:]:
    boolean(o, cyl('flue', 0.1, 0.3, (1.5, 0, SZ + 0.56), 'Z', segs=28))
st = join('stack_frame', sp)
st.parent = STACK

# ---------------------------------------------------------------- cab

CAB = empty('Cab')
CZ = (DECK, 2.72)
CX = (-1.92, -0.9)
cab = box('cab_frame', (CX[1] - CX[0], 1.24, CZ[1] - CZ[0]), ((CX[0] + CX[1]) / 2, 0, (CZ[0] + CZ[1]) / 2))
bevel(cab, 0.03, 2, 35)
apply_mods(cab)
boolean(cab, box('cab_in', (CX[1] - CX[0] - 0.12, 1.12, CZ[1] - CZ[0] - 0.1), ((CX[0] + CX[1]) / 2, 0, (CZ[0] + CZ[1]) / 2 - 0.06)))
# Side windows, a wide opening at the back, and two small windows in front above the boiler.
boolean(cab, box('side_win', (0.56, 2.0, 0.5), (-1.42, 0, 2.3)))
boolean(cab, box('back_open', (0.3, 0.8, 1.0), (CX[0], 0, 2.05)))
for s in (-1, 1):
    boolean(cab, box('front_win', (0.3, 0.24, 0.22), (CX[1], s * 0.42, 2.52)))
roof = box('roof', (1.24, 1.34, 0.07), (-1.41, 0, 2.75), bev=0.025)
roof2 = box('roof_top', (1.0, 0.8, 0.07), (-1.41, 0, 2.81), bev=0.03)
cp = [cab, roof, roof2]
for s in (-1, 1):
    cp.append(box('cab_foot', (1.02, 0.28, 0.05), (-1.41, s * 0.74, DECK + 0.025), bev=0.012))
    cp.append(box('sill', (0.64, 0.05, 0.05), (-1.42, s * 0.64, 2.03), bev=0.012))
join('cab_frame', cp).parent = CAB

# ---------------------------------------------------------------- cowcatcher

PILOT = empty('Pilot')
PX = 1.76
pp = [box('pilot_plate', (0.05, 1.5, 0.34), (PX + 0.025, 0, 1.0), bev=0.012)]
bot = []
for i in range(9):
    y = -0.64 + i * 0.16
    # Bars run down and forward to a V-shaped foot.
    tip = (PX + 0.62 - abs(y) * 0.75, y * 0.95, 0.14)
    pp.append(tube('bar', [(PX + 0.04, y, 0.87), tip], 0.03, M['scrub']))
    bot.append(tip)
pp.append(tube('foot', bot, 0.045, M['scrub']))
join('pilot_frame', pp).parent = PILOT

# ---------------------------------------------------------------- small front wheels on their truck

LEAD = empty('Lead')
LX = 1.42
lp = [box('bolster', (0.62, 0.3, 0.12), (LX, 0, 0.49), bev=0.02),
      cyl('lead_axle', 0.05, 1.1, (LX, 0, 0.29), 'Y', segs=16)]
for s in (-1, 1):
    lp.append(box('hanger', (0.14, 0.06, 0.32), (LX, s * 0.13, 0.36), bev=0.01))
    w = cyl('lead_wheel', 0.29, 0.12, (LX, s * 0.58, 0.29), 'Y', segs=36, bev=0.02)
    boolean(w, cyl('dish', 0.21, 0.06, (LX, s * 0.63, 0.29), 'Y', segs=32))
    lp += [w, cyl('lead_flange', 0.32, 0.03, (LX, s * 0.51, 0.3), 'Y', segs=36), cyl('lead_hub', 0.08, 0.06, (LX, s * 0.62, 0.29), 'Y', segs=20, bev=0.01)]
join('lead_frame', lp).parent = LEAD

# ---------------------------------------------------------------- spoked driving wheels (outer face toward -Y)

def drive_wheel(wid, x, y):
    e = empty('Wheel_' + wid, (x, y, WR), 0 if y < 0 else math.pi)
    tread = cyl('tread', WR, 0.14, (0, 0, 0), 'Y', segs=64, bev=0.015)
    boolean(tread, cyl('tread_in', WR - 0.1, 0.4, (0, 0, 0), 'Y', segs=64))
    parts = [tread]
    flange = cyl('flange', WR + 0.03, 0.03, (0, 0.08, 0), 'Y', segs=64)
    boolean(flange, cyl('flange_in', WR - 0.1, 0.4, (0, 0, 0), 'Y', segs=64))
    parts.append(flange)
    for i in range(12):
        a = TAU * (i + 0.5) / 12
        sp = cyl('spoke', 0.036, WR - 0.12, (0, 0, (WR - 0.12) / 2 + 0.04), 'Z', segs=10, r2=0.026)
        sp.rotation_euler = (0, a, 0)
        select_only(sp)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        parts.append(sp)
    parts.append(cyl('hub', 0.14, 0.18, (0, -0.01, 0), 'Y', segs=32, bev=0.02))
    # Boss for the side rod's pin, and the counterweight across from it.
    parts.append(cyl('pin_boss', 0.09, 0.17, (0, -0.005, -PIN), 'Y', segs=24, bev=0.012))
    cw = cyl('counterweight', WR - 0.09, 0.08, (0, 0, 0), 'Y', segs=48)
    boolean(cw, box('cw_cut', (2, 1, 1.4), (0, 0, -0.4)))
    parts.append(cw)
    o = join('wheel' + wid + '_frame', parts)
    o.parent = e

for k, x in WX.items():
    drive_wheel(k + 'N', x, -WY)
    drive_wheel(k + 'F', x, WY)

# ---------------------------------------------------------------- side rods

for s, rid in ((-1, 'N'), (1, 'F')):
    e = empty('Rod_' + rid)
    y = s * (WY + 0.12)
    z = WR - PIN
    parts = [box('rod', (WX['F'] - WX['R'], 0.045, 0.1), ((WX['F'] + WX['R']) / 2, y, z), M['chrome'], bev=0.012)]
    for x in WX.values():
        parts.append(cyl('rod_end', 0.12, 0.06, (x, y, z), 'Y', M['chrome'], segs=28, bev=0.012))
    parts.append(box('rod_groove', (0.9, 0.012, 0.035), ((WX['F'] + WX['R']) / 2, y + s * 0.022, z), M['black']))
    join('rod' + rid, parts).parent = e

# ---------------------------------------------------------------- round smokebox door with the headlight's window

DOOR = empty('Door')
dd = cyl('door', 0.7, 0.05, (FRONT + 0.025, 0, BZ), 'X', segs=56, bev=0.015)
ring = cyl('door_ring', 0.36, 0.05, (FRONT + 0.06, 0, BZ), 'X', segs=48, bev=0.015)
# Cut one by one: a boolean on the joined, overlapping parts comes out empty.
for o in (dd, ring):
    boolean(o, cyl('door_hole', 0.29, 0.4, (FRONT, 0, BZ), 'X', segs=48))
dr = join('door_frame', [dd, ring])
dr.parent = DOOR
bez = cyl('bezel', 0.315, 0.04, (FRONT + 0.09, 0, BZ), 'X', M['brass'], None, 48, bev=0.01)
boolean(bez, cyl('bezel_cut', 0.275, 0.3, (FRONT + 0.09, 0, BZ), 'X', segs=48))
bez.parent = DOOR

# ---------------------------------------------------------------- headlight circuit board: a round board with a big bulb

BOARD = empty('Board', (FRONT - 0.2, 0, BZ), math.pi / 2)
pb = [cyl('board', 0.485, 0.03, (0, 0.015, 0), 'Y', M['pcb'], segs=56, bev=0.006)]
pads = [(-0.14, -0.17), (0.14, -0.17), (-0.2, -0.37), (0.2, -0.37)]
for x, z in pads:
    pb.append(cyl('pad', 0.045, 0.008, (x, -0.004, z), 'Y', M['copper'], segs=24))
for s in (-1, 1):
    pb.append(box('trace', (0.022, 0.004, 0.12), (s * 0.14, -0.002, -0.11), M['copper']))
pb.append(box('power_strip', (0.4, 0.006, 0.03), (0, -0.003, -0.43), M['copper']))
# Polished dish behind the bulb.
dish = cyl('reflector', 0.12, 0.07, (0, -0.035, 0.06), 'Y', M['chrome'], segs=40, r2=0.235)
pb.append(dish)
for s in (-1, 1):
    pb.append(box('chip', (0.07, 0.03, 0.12), (s * 0.36, -0.015, 0.1), M['black']))
    pb.append(cyl('mount', 0.022, 0.01, (s * 0.44, -0.002, -0.06), 'Y', M['chrome'], segs=16))
join('board', pb).parent = BOARD
d = cyl('led_0', 0.1, 0.1, (0, -0.1, 0.06), 'Y', M['led'], None, 32)
j = join('led_0', [d, sphere('globe', 0.115, (0, -0.16, 0.06), M['led'])])
j.parent = BOARD

make_screw()
finish('train')
