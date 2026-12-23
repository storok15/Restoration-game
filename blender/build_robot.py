"""Builds the Level 4 toy robot and exports it for the game.

Run headless:  blender -b -P blender/build_robot.py -- <out_dir>
Writes <out_dir>/robot.glb and <out_dir>/robot.blend.

Same units and conventions as build_truck.py (Blender -Y, the near side, becomes game +Z). The
robot faces the near side. Left and right are the robot's own, so its left arm is at +X.
Legs (feet, legs and hip plate) stays put. Removable groups (empties at the origin): Torso, Head,
Arm_L, Arm_R, Door, Board (the circuit board behind the door), Antenna, Mouth and Key.
The game finds the lights by name: led_0..3 on the board and eye_0..1 in the head. The wires between
the board's terminals and LEDs are not modeled here: the player replaces them (src/three/wiring.ts).
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: F401,F403
import bmesh
from mathutils import Vector

HIP_Z = 1.12        # underside of the hip plate
TORSO = (1.24, 2.59)
TORSO_MID = (TORSO[0] + TORSO[1]) / 2
FRONT = -0.5        # front face of the torso
BOARD_Y = -0.335    # front face of the circuit board

M['pcb'] = mat('pcb', srgb('#14613a'), 0.0, 0.45)
M['copper'] = mat('copper', srgb('#d08a4a'), 0.9, 0.3)
M['led'] = mat('led', srgb('#ffffff'), 0.0, 0.2)
M['brass'] = mat('brass', srgb('#c89b3c'), 1.0, 0.25)

def apply_xf(o):
    select_only(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o

# ---------------------------------------------------------------- legs: feet, ribbed legs, hip plate

LEGS = empty('Legs')
lg = [box('hip_plate', (1.7, 0.86, TORSO[0] - HIP_Z), (0, 0, (HIP_Z + TORSO[0]) / 2), bev=0.03),
      box('hip_block', (0.96, 0.56, 0.2), (0, 0, 1.04), bev=0.04)]
for s in (-1, 1):
    x = s * 0.35
    lg.append(box('foot', (0.56, 1.05, 0.2), (x, -0.08, 0.1), bev=0.045, segs=3))
    lg.append(box('instep', (0.46, 0.62, 0.16), (x, 0.02, 0.25), bev=0.05, segs=3))
    lg.append(cyl('leg', 0.19, 0.76, (x, 0, 0.64), 'Z', segs=32))
    for k in range(4):
        lg.append(cyl('leg_rib', 0.235, 0.07, (x, 0, 0.42 + k * 0.145), 'Z', segs=32, bev=0.02))
    # Toe rivets.
    for dx in (-0.14, 0.14):
        lg.append(sphere('rivet', 0.032, (x + dx, -0.47, 0.2), M['scrub']))
join('legs_frame', lg).parent = LEGS

# ---------------------------------------------------------------- torso: hollow box, open at the front

TORSO_E = empty('Torso')
torso = box('torso_shell', (1.7, 1.0, TORSO[1] - TORSO[0]), (0, 0, TORSO_MID))
bevel(torso, 0.08, 4, 35)
apply_mods(torso)
boolean(torso, box('cavity', (1.12, 0.84, 0.8), (0, FRONT + 0.4, TORSO_MID)))
# Cooling slots low in the back.
for k in range(4):
    boolean(torso, box('vent', (0.6, 0.12, 0.045), (0, 0.5, 1.42 + k * 0.1)))
tp = [torso]
# Two rails in the cavity that the circuit board sits against.
for s in (-1, 1):
    tp.append(box('rail', (0.08, 0.2, 0.8), (s * 0.53, -0.18, TORSO_MID)))
# Rivets down the sides and a boss for the key.
for s in (-1, 1):
    for k in range(3):
        for y in (-0.36, 0.36):
            tp.append(sphere('rivet', 0.028, (s * 0.85, y, 1.4 + k * 0.17), M['scrub']))
tp.append(cyl('key_boss', 0.13, 0.06, (0, 0.52, 2.2), 'Y', segs=24, bev=0.012))
o = join('torso_shell', tp)
o.parent = TORSO_E

# ---------------------------------------------------------------- arms

def arm(aid, s):
    e = empty('Arm_' + aid)
    z = 2.2
    parts = [
        box('shoulder_plate', (0.04, 0.78, 0.4), (s * 0.87, 0, z), bev=0.01),
        cyl('shoulder', 0.12, 0.3, (s * 1.02, 0, z), 'X', segs=24, bev=0.015),
        sphere('shoulder_ball', 0.17, (s * 1.18, 0, z), M['scrub']),
        cyl('upper_arm', 0.105, 0.55, (s * 1.18, 0, 1.92), 'Z', segs=24),
        sphere('elbow', 0.145, (s * 1.18, 0, 1.62), M['scrub']),
    ]
    for k in range(3):
        parts.append(cyl('arm_rib', 0.14, 0.05, (s * 1.18, 0, 1.8 + k * 0.1), 'Z', segs=24, bev=0.014))
    # Forearm reaching forward and a little down, with a cuff and a C-shaped claw.
    ang = math.radians(20)
    d = Vector((0, -math.cos(ang), -math.sin(ang)))
    e0 = Vector((s * 1.18, 0, 1.62))
    fore = cyl('forearm', 0.1, 0.5, (0, 0, 0), 'Y', segs=24)
    cuff = cyl('cuff', 0.15, 0.14, (0, -0.24, 0), 'Y', segs=24, bev=0.025)
    band = cyl('band', 0.125, 0.05, (0, -0.06, 0), 'Y', segs=24, bev=0.012)
    pts = []
    for i in range(19):
        a = math.radians(35 + 290 * i / 18)
        # Open end toward -Y (the way the arm points).
        pts.append((math.sin(a) * 0.17, -0.45 - math.cos(a) * 0.17, 0))
    claw = tube('claw', pts, 0.045, M['scrub'])
    fa = join('forearm', [fore, cuff, band, claw,
                          sphere('tip_a', 0.052, pts[0], M['scrub']), sphere('tip_b', 0.052, pts[-1], M['scrub'])])
    fa.rotation_euler = (ang, 0, 0)
    fa.location = e0 + d * 0.27
    parts.append(apply_xf(fa))
    join('arm' + aid + '_frame', parts).parent = e

arm('L', 1)
arm('R', -1)

# ---------------------------------------------------------------- head: flange, neck, eyes, ears

HEAD = empty('Head')
HZ = (2.72, 3.3)
HMID = (HZ[0] + HZ[1]) / 2
hd = box('head_shell', (0.92, 0.78, HZ[1] - HZ[0]), (0, 0, HMID))
bevel(hd, 0.09, 4, 35)
apply_mods(hd)
boolean(hd, box('mouth_cut', (0.5, 0.1, 0.13), (0, -0.39, 2.86)))
hp = [hd,
      box('neck_flange', (1.52, 0.5, 0.04), (0, 0, TORSO[1] + 0.02), bev=0.01),
      cyl('neck', 0.24, 0.16, (0, 0, 2.68), 'Z', segs=32),
      cyl('neck_ring', 0.29, 0.04, (0, 0, 2.68), 'Z', segs=32, bev=0.012),
      box('brow', (0.8, 0.07, 0.05), (0, -0.4, 3.225), bev=0.015)]
for s in (-1, 1):
    hp.append(cyl('ear', 0.13, 0.05, (s * 0.475, 0, HMID), 'X', segs=24, bev=0.012))
join('head_shell', hp).parent = HEAD
for s in (-1, 1):
    cyl('ear_cap', 0.06, 0.05, (s * 0.52, 0, HMID), 'X', M['chrome'], HEAD, 20, bev=0.012)
    i = 0 if s < 0 else 1
    bez = cyl('eye_bezel_%d' % i, 0.15, 0.07, (s * 0.21, -0.405, 3.09), 'Y', M['chrome'], HEAD, 32, bev=0.015)
    boolean(bez, cyl('bez_cut', 0.115, 0.08, (s * 0.21, -0.44, 3.09), 'Y', segs=32))
    sphere('eye_%d' % i, 0.112, (s * 0.21, -0.415, 3.09), M['led'], HEAD, (1, 0.55, 1))

# Speaker grille mouth: pops out.
MOUTH = empty('Mouth')
mp = [box('mouth_back', (0.48, 0.03, 0.11), (0, -0.375, 2.86), M['black'])]
fr = box('mouth_frame', (0.56, 0.035, 0.19), (0, -0.4, 2.86), M['chrome'], bev=0.012)
boolean(fr, box('mf_cut', (0.46, 0.2, 0.1), (0, -0.4, 2.86)))
mp.append(fr)
for k in range(9):
    mp.append(box('mouth_bar', (0.016, 0.02, 0.11), (-0.2 + k * 0.05, -0.395, 2.86), M['chrome']))
join('mouth', mp).parent = MOUTH

# Antenna on top of the head: pops out.
ANT = empty('Antenna')
join('antenna', [
    cyl('ant_base', 0.09, 0.05, (0, 0, 3.32), 'Z', M['chrome'], segs=24, bev=0.012),
    helix('ant_spring', 0.04, 0.011, 0.12, 5, (0, 0, 3.4), M['chrome']),
    cyl('ant_rod', 0.014, 0.2, (0, 0, 3.52), 'Z', M['chrome'], segs=10),
    sphere('ant_ball', 0.055, (0, 0, 3.64), M['tail']),
]).parent = ANT

# Wind-up key in the back: pulls out.
KEY = empty('Key')
kb = [cyl('key_shaft', 0.045, 0.24, (0, 0.66, 2.2), 'Y', M['brass'], segs=16),
      cyl('key_collar', 0.07, 0.04, (0, 0.58, 2.2), 'Y', M['brass'], segs=20, bev=0.008)]
for s in (-1, 1):
    wing = cyl('key_wing', 0.15, 0.045, (s * 0.15, 0.82, 2.2), 'Y', M['brass'], segs=28)
    # Butterfly wings: flat discs with a hole, in the plane that faces back.
    boolean(wing, cyl('wing_hole', 0.07, 0.2, (s * 0.17, 0.82, 2.2), 'Y', segs=20))
    kb.append(wing)
kb.append(box('key_bridge', (0.14, 0.06, 0.1), (0, 0.8, 2.2), M['brass'], bev=0.015))
join('key', kb).parent = KEY

# ---------------------------------------------------------------- chest door with a window for the lights

DOOR = empty('Door')
door = box('door_frame', (1.5, 0.05, 1.18), (0, FRONT - 0.025, TORSO_MID), bev=0.015)
boolean(door, box('window', (1.0, 0.3, 0.68), (0, FRONT, TORSO_MID)))
trim = box('window_trim', (1.12, 0.03, 0.8), (0, FRONT - 0.06, TORSO_MID), bev=0.01)
boolean(trim, box('window2', (1.0, 0.3, 0.68), (0, FRONT, TORSO_MID)))
dp = [door, trim]
join('door_frame', dp).parent = DOOR
# Row of control knobs under the window.
kn = []
for k in range(3):
    x = -0.24 + k * 0.24
    kn.append(cyl('knob', 0.055, 0.06, (x, FRONT - 0.08, TORSO_MID - 0.49), 'Y', M['chrome'], segs=24, bev=0.01))
    kn.append(box('knob_mark', (0.012, 0.01, 0.05), (x, FRONT - 0.112, TORSO_MID - 0.475), M['black']))
join('knobs', kn).parent = DOOR

# ---------------------------------------------------------------- circuit board: LEDs along the top, terminals below

BOARD = empty('Board')
LED_X = [-0.375, -0.125, 0.125, 0.375]
LED_Z, PAD_Z, TERM_Z = TORSO_MID + 0.2, TORSO_MID + 0.045, TORSO_MID - 0.23
bp = [box('board', (1.08, 0.03, 0.76), (0, BOARD_Y + 0.015, TORSO_MID), M['pcb'], bev=0.006)]
def on_board(name, w, h, x, z, material, t=0.012):
    return box(name, (w, t, h), (x, BOARD_Y - t / 2, z), material)
for i, x in enumerate(LED_X):
    # Copper trace from the LED down to its pad, and from the terminal to the power strip.
    bp.append(on_board('trace', 0.022, 0.13, x, PAD_Z + 0.07, M['copper'], 0.004))
    bp.append(on_board('trace', 0.022, 0.1, x, TERM_Z - 0.05, M['copper'], 0.004))
    for z in (PAD_Z, TERM_Z):
        bp.append(cyl('pad', 0.045, 0.008, (x, BOARD_Y - 0.004, z), 'Y', M['copper'], segs=24))
    bp.append(cyl('led_base', 0.09, 0.03, (x, BOARD_Y - 0.015, LED_Z), 'Y', M['chrome'], segs=28, bev=0.006))
    d = cyl('led_%d' % i, 0.068, 0.07, (x, BOARD_Y - 0.06, LED_Z), 'Y', M['led'], BOARD, 28)
    dome = sphere('dome', 0.068, (x, BOARD_Y - 0.095, LED_Z), M['led'])
    j = join('led_%d' % i, [d, dome])
    j.parent = BOARD
# Power strip along the bottom, with a chip and a few small parts.
bp.append(on_board('power_strip', 0.9, 0.03, 0, TERM_Z - 0.1, M['copper'], 0.006))
for x in (-0.5, 0.5):
    for z in (-0.34, 0.34):
        bp.append(cyl('mount_hole', 0.022, 0.01, (x, BOARD_Y - 0.002, TORSO_MID + z), 'Y', M['chrome'], segs=16))
for x in (-0.25, 0.25):
    bp.append(on_board('chip', 0.09, 0.05, x, TORSO_MID + 0.335, M['black'], 0.03))
    for k in range(4):
        bp.append(on_board('chip_leg', 0.008, 0.075, x - 0.033 + k * 0.022, TORSO_MID + 0.335, M['chrome'], 0.008))
bp.append(cyl('capacitor', 0.032, 0.07, (0, BOARD_Y - 0.035, TORSO_MID + 0.32), 'Y', M['black'], segs=20))
join('board', bp).parent = BOARD

make_screw()
finish('robot')
