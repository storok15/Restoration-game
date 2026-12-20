"""Render a quick preview of truck.blend:  blender -b out/truck.blend -P blender/render_preview.py -- out/preview.png [yaw_deg]"""
import bpy, sys, math
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
out = argv[0]
yaw = math.radians(float(argv[1])) if len(argv) > 1 else math.radians(-35)
s = bpy.context.scene
s.render.engine = 'CYCLES'
s.cycles.samples = 24
s.cycles.use_denoising = False
s.render.resolution_x, s.render.resolution_y = 900, 620
s.world = bpy.data.worlds.new('w')
s.world.use_nodes = True
s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.35, 0.38, 0.42, 1)
s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.8
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
s.collection.objects.link(cam)
s.camera = cam
cam.data.lens = 50
target = Vector((0, 0, 1.7))
d = 11
cam.location = target + Vector((math.sin(yaw) * d, -math.cos(yaw) * d, 3.2))
cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 3.5
sun.rotation_euler = (math.radians(50), 0, math.radians(-30))
s.collection.objects.link(sun)
bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, 0))
s.render.filepath = out
bpy.ops.render.render(write_still=True)
