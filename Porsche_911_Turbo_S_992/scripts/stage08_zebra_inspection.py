import bpy
import os
import math

PROJ = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992"
OUT = os.path.join(PROJ, "renders", "inspection")
os.makedirs(OUT, exist_ok=True)

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'GPU'
scene.cycles.use_denoising = True
scene.cycles.samples = 32
scene.render.resolution_x = 1280
scene.render.resolution_y = 720
scene.render.image_settings.file_format = 'PNG'
scene.render.film_transparent = False

# Create glossy zebra reflection inspection material (procedural view-reflection stripes!)
zebra = bpy.data.materials.get("Mat_Zebra_Inspect")
if zebra is None:
    zebra = bpy.data.materials.new("Mat_Zebra_Inspect")
zebra.use_nodes = True
nt = zebra.node_tree
nt.nodes.clear()
tc = nt.nodes.new("ShaderNodeTexCoord")
wave = nt.nodes.new("ShaderNodeTexWave")
wave.wave_type = 'BANDS'
wave.bands_direction = 'Z'
wave.inputs["Scale"].default_value = 9.0
wave.inputs["Distortion"].default_value = 0.0
ramp = nt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.interpolation = 'CONSTANT'
ramp.color_ramp.elements[0].position = 0.0
ramp.color_ramp.elements[0].color = (0.04, 0.04, 0.05, 1.0)
ramp.color_ramp.elements[1].position = 0.5
ramp.color_ramp.elements[1].color = (0.94, 0.96, 1.0, 1.0)
emit = nt.nodes.new("ShaderNodeEmission")
out = nt.nodes.new("ShaderNodeOutputMaterial")
nt.links.new(tc.outputs["Reflection"], wave.inputs["Vector"])
nt.links.new(wave.outputs["Color"], ramp.inputs["Fac"])
nt.links.new(ramp.outputs["Color"], emit.inputs["Color"])
nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])

# Apply ONLY to body shell + painted panels temporarily
saved = {}
for col_name in ("Body_Shell", "Body_Panels"):
    col = bpy.data.collections.get(col_name)
    if not col: continue
    for obj in col.objects:
        if obj.type == 'MESH' and obj.name != "Body_Floorpan":
            saved[obj.name] = list(obj.data.materials)
            obj.data.materials.clear()
            obj.data.materials.append(zebra)

# Helper camera for inspection angles
def set_cam(name, loc, target, lens=60):
    cd = bpy.data.cameras.get(name) or bpy.data.cameras.new(name)
    cd.lens = lens
    cam = bpy.data.objects.get(name) or bpy.data.objects.new(name, cd)
    if name not in bpy.context.scene.collection.objects and name not in bpy.data.collections["Cameras"].objects:
        bpy.data.collections["Cameras"].objects.link(cam)
    cam.location = loc
    from mathutils import Vector
    direction = Vector(target) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    return cam

insp_views = [
    ("Cam_Insp_Front3Q", ( 3.4, -4.3, 1.25), (0.0, -0.15, 0.56), "zebra_front3q.png"),
    ("Cam_Insp_Rear3Q",  (-3.4,  4.4, 1.32), (0.0,  0.20, 0.58), "zebra_rear3q.png"),
    ("Cam_Insp_Side",    ( 5.8,  0.0, 0.85), (0.0,  0.00, 0.56), "zebra_side.png"),
]
for cname, loc, tgt, fname in insp_views:
    scene.camera = set_cam(cname, loc, tgt, 60)
    scene.render.filepath = os.path.join(OUT, fname)
    bpy.ops.render.render(write_still=True)

# Restore original materials
for oname, mats in saved.items():
    obj = bpy.data.objects.get(oname)
    if obj:
        obj.data.materials.clear()
        for m in mats:
            obj.data.materials.append(m)

result = {"rendered": [os.path.join(OUT, v[3]) for v in insp_views]}
