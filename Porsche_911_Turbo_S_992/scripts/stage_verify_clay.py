import bpy
import os

PROJ = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992"
OUT = os.path.join(PROJ, "renders", "clay")
os.makedirs(OUT, exist_ok=True)

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'GPU'
scene.cycles.use_denoising = True
scene.cycles.samples = 24
scene.render.image_settings.file_format = 'PNG'
scene.render.resolution_percentage = 100

# Store original materials so we can restore or inspect cleanly
orig_mats = {}
clay_mat = bpy.data.materials.get("Mat_Clay_Verify")
if clay_mat is None:
    clay_mat = bpy.data.materials.new("Mat_Clay_Verify")
    clay_mat.use_nodes = True
    bsdf = clay_mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.48, 0.48, 0.50, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.55
    bsdf.inputs["Metallic"].default_value = 0.0

# Neutral bright studio world for crisp clay silhouette reading
world = scene.world
if world is None:
    world = bpy.data.worlds.new("World_Clay")
    scene.world = world
world.use_nodes = True
nt = world.node_tree
nt.nodes.clear()
bg = nt.nodes.new("ShaderNodeBackground")
bg.inputs["Color"].default_value = (0.85, 0.87, 0.90, 1.0)
bg.inputs["Strength"].default_value = 1.0
out = nt.nodes.new("ShaderNodeOutputWorld")
nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

# Temporary clay override on view layer
scene.view_layers[0].material_override = clay_mat

# Hide Reference planes during render (already hide_render=True) and Studio backdrop if present
studio_col = bpy.data.collections.get("Studio")
studio_hidden = False
if studio_col:
    studio_hidden = studio_col.hide_render
    studio_col.hide_render = True

# Add temporary directional key light for crisp clay shading
key_data = bpy.data.lights.new("Temp_Clay_Sun", type='SUN')
key_data.energy = 2.6
key_obj = bpy.data.objects.new("Temp_Clay_Sun", key_data)
key_obj.rotation_euler = (0.78, 0.25, -0.65)
scene.collection.objects.link(key_obj)

# Render exact tight aspect ratios matching our reference crops!
# Front/Rear: 2.024 x 1.303  -> 1012 x 652
# Side:       4.535 x 1.303  -> 1360 x 391
# Top:        4.535 x 2.024  -> 1360 x 607
views = [
    ("Cam_Ortho_Front", "clay_front.png", 1012, 652, 2.024),
    ("Cam_Ortho_Rear",  "clay_rear.png",  1012, 652, 2.024),
    ("Cam_Ortho_Side",  "clay_side.png",  1360, 391, 4.535),
    ("Cam_Ortho_Top",   "clay_top.png",   1360, 607, 4.535),
]

for cam_name, fname, rx, ry, oscale in views:
    cam = bpy.data.objects[cam_name]
    old_scale = cam.data.ortho_scale
    cam.data.ortho_scale = oscale
    scene.camera = cam
    scene.render.resolution_x = rx
    scene.render.resolution_y = ry
    # Transparent background makes 50% overlay alignment crystal clear!
    scene.render.film_transparent = True
    scene.render.filepath = os.path.join(OUT, fname)
    bpy.ops.render.render(write_still=True)
    cam.data.ortho_scale = old_scale

# Cleanup temporary overrides
scene.view_layers[0].material_override = None
bpy.data.objects.remove(key_obj, do_unlink=True)
bpy.data.lights.remove(key_data)
scene.render.film_transparent = False
if studio_col:
    studio_col.hide_render = studio_hidden

result = {"rendered": [os.path.join(OUT, v[1]) for v in views]}
