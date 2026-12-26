import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix

PROJ = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992"
CKPT = os.path.join(PROJ, "checkpoints")
PREV = os.path.join(PROJ, "renders", "preview")

bpy.ops.wm.open_mainfile(filepath=os.path.join(CKPT, "11_final_corrected.blend"))

col_aero = bpy.data.collections["Aero_Trim"]
col_lights = bpy.data.collections["Lights"]
col_panels = bpy.data.collections["Body_Panels"]

def replace_box(name, size, loc, rot_xyz, col, mat_name, mirror=True, bevel=0.010, subsurf=1):
    old = bpy.data.objects.get(name)
    if old:
        bpy.data.objects.remove(old, do_unlink=True)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    m = (
        Matrix.Translation(loc)
        @ Matrix.Rotation(rot_xyz[2], 4, 'Z')
        @ Matrix.Rotation(rot_xyz[1], 4, 'Y')
        @ Matrix.Rotation(rot_xyz[0], 4, 'X')
    )
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    obj.data.materials.append(bpy.data.materials[mat_name])
    if mirror:
        mir = obj.modifiers.new("Mirror", 'MIRROR')
        mir.use_axis[0] = True
    if subsurf > 0:
        sub = obj.modifiers.new("Subsurf", 'SUBSURF')
        sub.levels = subsurf
        sub.render_levels = subsurf
    return obj

# Front side intakes: +Z rotation wraps outer (+X) edge REARWARD (+Y) around curved nose!
replace_box("Aero_Front_Side_Intake", (0.38, 0.080, 0.165), (0.525, -2.145, 0.285), (0, 0,  0.34), col_aero, "Mat_Matte_Black_Plastic", mirror=True, bevel=0.014, subsurf=1)
replace_box("Aero_Front_Intake_Slat_0", (0.37, 0.060, 0.016), (0.528, -2.172, 0.250), (0, 0,  0.34), col_aero, "Mat_Gloss_Black", mirror=True, bevel=0.004, subsurf=1)
replace_box("Aero_Front_Intake_Slat_1", (0.37, 0.060, 0.016), (0.528, -2.172, 0.312), (0, 0,  0.34), col_aero, "Mat_Gloss_Black", mirror=True, bevel=0.004, subsurf=1)
replace_box("Aero_Front_Bumper_Strake", (0.048, 0.070, 0.180), (0.300, -2.215, 0.285), (0, -0.06, 0.12), col_panels, "Mat_Chromatic_Paint", mirror=True, bevel=0.010, subsurf=1)

# Rear side vents & outer red taillight fin: -Z rotation wraps outer (+X) edge FORWARD (-Y) around curved tail!
replace_box("Aero_Rear_Side_Vent",           (0.115, 0.050, 0.185), (0.710, 2.138, 0.415), (0, 0, -0.38), col_aero,   "Mat_Gloss_Black", mirror=True, bevel=0.010, subsurf=1)
replace_box("Aero_Rear_Side_Vent_Reflector", (0.100, 0.018, 0.014), (0.708, 2.162, 0.476), (0, 0, -0.38), col_lights, "Mat_LED_Red",     mirror=True, bevel=0.003, subsurf=1)
replace_box("Light_Taillight_Outer_Red",     (0.240, 0.024, 0.016), (0.610, 2.185, 0.728), (0, 0, -0.28), col_lights, "Mat_LED_Red",     mirror=True, bevel=0.004, subsurf=1)

# Save updated master blend
master = os.path.join(PROJ, "Porsche_911_Turbo_S_992_FINAL.blend")
bpy.ops.wm.save_as_mainfile(filepath=master)

# Quick verification preview renders (front 3/4 + rear 3/4)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'
prefs.refresh_devices()
for dev in prefs.devices:
    dev.use = (dev.type == 'OPTIX')
scene.cycles.device = 'GPU'
scene.cycles.use_denoising = True
scene.cycles.samples = 48
scene.render.resolution_x = 1280
scene.render.resolution_y = 720

for cname, fname in [("Cam_Final_Front3Q", "prev_front3q_v3.png"), ("Cam_Final_Rear3Q", "prev_rear3q_v3.png")]:
    scene.camera = bpy.data.objects[cname]
    scene.render.filepath = os.path.join(PREV, fname)
    bpy.ops.render.render(write_still=True)

print("DONE_CORNER_FIX")
