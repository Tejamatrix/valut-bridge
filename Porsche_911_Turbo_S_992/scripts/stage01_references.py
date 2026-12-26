import bpy
import os
import math
import json

PROJ = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992"
REFS = os.path.join(PROJ, "references")
CKPT = os.path.join(PROJ, "checkpoints")

with open(os.path.join(REFS, "calibration.json"), "r") as f:
    cal = json.load(f)

L = cal["dims"]["length"]         # 4.535 m
W_BODY = cal["dims"]["width_body"] # 1.852 m
W_MIR = cal["dims"]["width_mirrors"] # 2.024 m
H = cal["dims"]["height"]         # 1.303 m
WB = cal["dims"]["wheelbase"]     # 2.450 m

# Reset scene cleanly without disconnecting the MCP bridge server
for obj in list(bpy.data.objects):
    bpy.data.objects.remove(obj, do_unlink=True)
for col in list(bpy.data.collections):
    bpy.data.collections.remove(col, do_unlink=True)
for m in list(bpy.data.meshes):
    bpy.data.meshes.remove(m, do_unlink=True)
for mat in list(bpy.data.materials):
    bpy.data.materials.remove(mat, do_unlink=True)
for cam in list(bpy.data.cameras):
    bpy.data.cameras.remove(cam, do_unlink=True)
for lt in list(bpy.data.lights):
    bpy.data.lights.remove(lt, do_unlink=True)
for img in list(bpy.data.images):
    bpy.data.images.remove(img, do_unlink=True)

scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

# Configure Cycles + OptiX GPU
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'
prefs.refresh_devices()
for dev in prefs.devices:
    dev.use = (dev.type == 'OPTIX')
scene.cycles.device = 'GPU'
scene.cycles.use_denoising = True
scene.cycles.denoiser = 'OPENIMAGEDENOISE'

# AgX color management
scene.view_settings.view_transform = 'AgX'
try:
    scene.view_settings.look = 'AgX - Medium High Contrast'
except Exception:
    scene.view_settings.look = 'None'
scene.view_settings.exposure = 0.0

# Create organized collections
def make_col(name, parent=None):
    c = bpy.data.collections.new(name)
    if parent is None:
        scene.collection.children.link(c)
    else:
        parent.children.link(c)
    return c

col_refs    = make_col("References")
col_body    = make_col("Body_Shell")
col_panels  = make_col("Body_Panels")
col_aero    = make_col("Aero_Trim")
col_glass   = make_col("Glass")
col_lights  = make_col("Lights")
col_wheels  = make_col("Wheels_Brakes")
col_int     = make_col("Interior")
col_studio  = make_col("Studio")
col_cams    = make_col("Cameras")

# Add calibrated orthographic reference planes (Image Empties)
# Coordinate system: -Y = Front, +Y = Rear, +Z = Up, X = Left(-)/Right(+)
def add_ref_empty(name, img_path, location, rotation_euler, width_m, height_m):
    img = bpy.data.images.load(img_path, check_existing=True)
    img.pack()
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = 'IMAGE'
    obj.data = img
    # Display size matches the longest dimension of the image in Blender empty image planes
    iw, ih = img.size[0], img.size[1]
    obj.empty_display_size = 1.0
    # Compute scale to force exact width_m x height_m
    if iw >= ih:
        sx = width_m
        sy = height_m * (iw / ih)
    else:
        sx = width_m * (ih / iw)
        sy = height_m
    # Actually Blender maps longest axis to empty_display_size:
    # Let's use clean Mesh Image Planes with exact metric dimensions for bulletproof calibration!
    bpy.data.objects.remove(obj)
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=location, rotation=rotation_euler)
    plane = bpy.context.active_object
    plane.name = name
    plane.scale = (width_m, height_m, 1.0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    # Assign shadeless transparent-friendly image material
    mat = bpy.data.materials.new(f"Mat_{name}")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    bsdf = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Color"])
    nt.links.new(bsdf.outputs["Emission"], out.inputs["Surface"])
    plane.data.materials.append(mat)
    # Move to References collection
    for c in list(plane.users_collection):
        c.objects.unlink(plane)
    col_refs.objects.link(plane)
    plane.hide_render = True
    return plane

# Position reference planes offset cleanly behind the car on each orthographic axis
# 1. FRONT VIEW: placed at +Y behind rear, facing -Y (visible from Front Ortho camera at -Y)
add_ref_empty(
    "Ref_Front",
    os.path.join(REFS, "ref_front_cal.png"),
    location=(0.0, L * 0.5 + 1.5, H * 0.5),
    rotation_euler=(math.pi / 2.0, 0.0, 0.0),
    width_m=W_MIR,
    height_m=H,
)

# 2. REAR VIEW: placed at -Y behind front, facing +Y (visible from Rear Ortho camera at +Y)
add_ref_empty(
    "Ref_Rear",
    os.path.join(REFS, "ref_rear_cal.png"),
    location=(0.0, -(L * 0.5 + 1.5), H * 0.5),
    rotation_euler=(math.pi / 2.0, 0.0, math.pi),
    width_m=W_MIR,
    height_m=H,
)

# 3. SIDE VIEW: placed at +X, facing -X (car nose on left -> -Y is on left when looking from -X!)
# Looking from (-X) toward (+X): local +X of plane points toward +Y!
add_ref_empty(
    "Ref_Side",
    os.path.join(REFS, "ref_side_cal.png"),
    location=(W_MIR * 0.5 + 1.5, 0.0, H * 0.5),
    rotation_euler=(math.pi / 2.0, 0.0, math.pi / 2.0),
    width_m=L,
    height_m=H,
)

# 4. TOP VIEW: placed below floor z = -0.5, nose at -Y (top ref image has nose on LEFT, so rotate -90 deg Z)
add_ref_empty(
    "Ref_Top",
    os.path.join(REFS, "ref_top_cal.png"),
    location=(0.0, 0.0, -0.5),
    rotation_euler=(0.0, 0.0, -math.pi / 2.0),
    width_m=L,
    height_m=W_MIR,
)

# Create orthographic verification cameras
def add_ortho_cam(name, loc, rot, ortho_scale):
    cdata = bpy.data.cameras.new(name)
    cdata.type = 'ORTHO'
    cdata.ortho_scale = ortho_scale
    cdata.clip_start = 0.05
    cdata.clip_end = 100.0
    cam = bpy.data.objects.new(name, cdata)
    cam.location = loc
    cam.rotation_euler = rot
    col_cams.objects.link(cam)
    return cam

# Exact framing scales (16:9 canvas 1280x720 for clay verification -> match car height/length tightly!)
add_ortho_cam("Cam_Ortho_Front", (0.0, -8.0, H * 0.5), (math.pi / 2.0, 0.0, 0.0), W_MIR * 1.25)
add_ortho_cam("Cam_Ortho_Rear",  (0.0,  8.0, H * 0.5), (math.pi / 2.0, 0.0, math.pi), W_MIR * 1.25)
add_ortho_cam("Cam_Ortho_Side",  (-8.0, 0.0, H * 0.5), (math.pi / 2.0, 0.0, -math.pi / 2.0), L * 1.15)
add_ortho_cam("Cam_Ortho_Top",   (0.0, 0.0,  8.0), (0.0, 0.0, -math.pi / 2.0), L * 1.15)

# Save Stage 1 checkpoint
ckpt_path = os.path.join(CKPT, "01_references.blend")
bpy.ops.wm.save_as_mainfile(filepath=ckpt_path)

result = {
    "saved": ckpt_path,
    "collections": [c.name for c in scene.collection.children],
    "references": [o.name for o in col_refs.objects],
    "cameras": [o.name for o in col_cams.objects],
    "gpu_device": [(d.name, d.type, d.use) for d in prefs.devices if d.use],
}
