import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix

PROJ = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992"
CKPT = os.path.join(PROJ, "checkpoints")

scene = bpy.context.scene
col_studio = bpy.data.collections["Studio"]
col_cams   = bpy.data.collections["Cameras"]

# Clear old studio objects
for o in list(col_studio.objects):
    bpy.data.objects.remove(o, do_unlink=True)

def reset_mat(name):
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m, nt, bsdf, out

# ---------------------------------------------------------------------------
# 1. SIGNATURE MULTILAYER CHROMATIC AUTOMOTIVE PAINT
#    Deep Violet -> Electric Blue -> Cyan -> Liquid Silver with micro-flakes!
# ---------------------------------------------------------------------------
m_paint, nt, bsdf, out = reset_mat("Mat_Chromatic_Paint")
lw = nt.nodes.new("ShaderNodeLayerWeight")
lw.inputs["Blend"].default_value = 0.42

ramp = nt.nodes.new("ShaderNodeValToRGB")
cr = ramp.color_ramp
cr.interpolation = 'B_SPLINE'
# Remove defaults carefully & set exact 4-stage chromatic flip stops
cr.elements[0].position = 0.00
cr.elements[0].color = (0.095, 0.015, 0.240, 1.0)  # Deep Royal Violet
cr.elements[1].position = 0.42
cr.elements[1].color = (0.018, 0.145, 0.780, 1.0)  # Electric Cobalt Blue
e2 = cr.elements.new(0.72)
e2.color = (0.010, 0.620, 0.820, 1.0)              # Luminous Cyan
e3 = cr.elements.new(0.95)
e3.color = (0.720, 0.820, 0.960, 1.0)              # Liquid Silver-Pearl

nt.links.new(lw.outputs["Facing"], ramp.inputs["Fac"])
nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

# Metallic & clearcoat automotive parameters (exact prompt spec!)
bsdf.inputs["Metallic"].default_value = 0.92
bsdf.inputs["Coat Weight"].default_value = 1.0
bsdf.inputs["Coat Roughness"].default_value = 0.042
bsdf.inputs["Coat IOR"].default_value = 1.56
bsdf.inputs["Specular IOR Level"].default_value = 0.65

# Subtle microscopic metallic flakes perturbing basecoat normal & roughness ONLY
tc = nt.nodes.new("ShaderNodeTexCoord")
vor = nt.nodes.new("ShaderNodeTexVoronoi")
vor.feature = 'F1'
vor.inputs["Scale"].default_value = 2800.0
map_r = nt.nodes.new("ShaderNodeMapRange")
map_r.inputs["From Min"].default_value = 0.0
map_r.inputs["From Max"].default_value = 1.0
map_r.inputs["To Min"].default_value = 0.13
map_r.inputs["To Max"].default_value = 0.20

bump = nt.nodes.new("ShaderNodeBump")
bump.inputs["Strength"].default_value = 0.028
bump.inputs["Distance"].default_value = 0.0004

nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])
nt.links.new(vor.outputs["Distance"], map_r.inputs["Value"])
nt.links.new(map_r.outputs["Result"], bsdf.inputs["Roughness"])
nt.links.new(vor.outputs["Color"], bump.inputs["Height"])
nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

# ---------------------------------------------------------------------------
# 2. Full PBR Automotive Material Suite
# ---------------------------------------------------------------------------
# Carbon Fibre (diagonal twill procedural weave + glossy clearcoat!)
m_cf, nt, bsdf, _ = reset_mat("Mat_Carbon_Fiber")
tc = nt.nodes.new("ShaderNodeTexCoord")
mp = nt.nodes.new("ShaderNodeMapping")
mp.inputs["Rotation"].default_value = (0, 0, math.radians(45))
mp.inputs["Scale"].default_value = (140, 140, 140)
chk = nt.nodes.new("ShaderNodeTexChecker")
chk.inputs["Scale"].default_value = 1.0
chk.inputs["Color1"].default_value = (0.018, 0.020, 0.024, 1.0)
chk.inputs["Color2"].default_value = (0.055, 0.058, 0.066, 1.0)
b_cf = nt.nodes.new("ShaderNodeBump")
b_cf.inputs["Strength"].default_value = 0.12
b_cf.inputs["Distance"].default_value = 0.001
nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
nt.links.new(mp.outputs["Vector"], chk.inputs["Vector"])
nt.links.new(chk.outputs["Color"], bsdf.inputs["Base Color"])
nt.links.new(chk.outputs["Fac"], b_cf.inputs["Height"])
nt.links.new(b_cf.outputs["Normal"], bsdf.inputs["Normal"])
bsdf.inputs["Metallic"].default_value = 0.15
bsdf.inputs["Roughness"].default_value = 0.34
bsdf.inputs["Coat Weight"].default_value = 0.85
bsdf.inputs["Coat Roughness"].default_value = 0.08

# Rubber Tire (micro-grain matte charcoal)
m_tr, nt, bsdf, _ = reset_mat("Mat_Tire_Rubber")
tc = nt.nodes.new("ShaderNodeTexCoord")
ns = nt.nodes.new("ShaderNodeTexNoise")
ns.inputs["Scale"].default_value = 320.0
ns.inputs["Detail"].default_value = 6.0
b_tr = nt.nodes.new("ShaderNodeBump")
b_tr.inputs["Strength"].default_value = 0.08
b_tr.inputs["Distance"].default_value = 0.001
nt.links.new(tc.outputs["Object"], ns.inputs["Vector"])
nt.links.new(ns.outputs["Fac"], b_tr.inputs["Height"])
nt.links.new(b_tr.outputs["Normal"], bsdf.inputs["Normal"])
bsdf.inputs["Base Color"].default_value = (0.024, 0.025, 0.028, 1.0)
bsdf.inputs["Roughness"].default_value = 0.78
bsdf.inputs["Specular IOR Level"].default_value = 0.25

# Gloss Black Alloy Wheel & Trim
m_wb, _, bsdf, _ = reset_mat("Mat_Wheel_GlossBlack")
bsdf.inputs["Base Color"].default_value = (0.015, 0.016, 0.020, 1.0)
bsdf.inputs["Metallic"].default_value = 0.88
bsdf.inputs["Roughness"].default_value = 0.14
bsdf.inputs["Coat Weight"].default_value = 1.0
bsdf.inputs["Coat Roughness"].default_value = 0.04

m_gb, _, bsdf, _ = reset_mat("Mat_Gloss_Black")
bsdf.inputs["Base Color"].default_value = (0.010, 0.011, 0.013, 1.0)
bsdf.inputs["Metallic"].default_value = 0.05
bsdf.inputs["Roughness"].default_value = 0.08
bsdf.inputs["Coat Weight"].default_value = 1.0
bsdf.inputs["Coat Roughness"].default_value = 0.03

m_mb, _, bsdf, _ = reset_mat("Mat_Matte_Black_Plastic")
bsdf.inputs["Base Color"].default_value = (0.018, 0.019, 0.022, 1.0)
bsdf.inputs["Roughness"].default_value = 0.68

# Brushed Aluminium & Chrome & Dark Chrome
m_ba, _, bsdf, _ = reset_mat("Mat_Brushed_Alum")
bsdf.inputs["Base Color"].default_value = (0.78, 0.81, 0.84, 1.0)
bsdf.inputs["Metallic"].default_value = 1.0
bsdf.inputs["Roughness"].default_value = 0.22

m_ch, _, bsdf, _ = reset_mat("Mat_Chrome")
bsdf.inputs["Base Color"].default_value = (0.94, 0.96, 0.98, 1.0)
bsdf.inputs["Metallic"].default_value = 1.0
bsdf.inputs["Roughness"].default_value = 0.04

m_dc, _, bsdf, _ = reset_mat("Mat_Dark_Chrome")
bsdf.inputs["Base Color"].default_value = (0.14, 0.15, 0.17, 1.0)
bsdf.inputs["Metallic"].default_value = 1.0
bsdf.inputs["Roughness"].default_value = 0.14

# Automotive Glass (tinted + crystal clear headlight lenses)
m_gt, _, bsdf, _ = reset_mat("Mat_Glass_Tinted")
bsdf.inputs["Base Color"].default_value = (0.06, 0.08, 0.11, 1.0)
bsdf.inputs["Roughness"].default_value = 0.02
bsdf.inputs["IOR"].default_value = 1.52
bsdf.inputs["Transmission Weight"].default_value = 0.82
bsdf.inputs["Coat Weight"].default_value = 1.0
bsdf.inputs["Coat Roughness"].default_value = 0.01

m_gc, _, bsdf, _ = reset_mat("Mat_Glass_Clear")
bsdf.inputs["Base Color"].default_value = (0.96, 0.98, 1.0, 1.0)
bsdf.inputs["Roughness"].default_value = 0.015
bsdf.inputs["IOR"].default_value = 1.50
bsdf.inputs["Transmission Weight"].default_value = 0.96
bsdf.inputs["Coat Weight"].default_value = 1.0

# Brake Disc (cross-drilled carbon-ceramic dark metallic sheen!)
m_bd, nt, bsdf, _ = reset_mat("Mat_Brake_Disc")
tc = nt.nodes.new("ShaderNodeTexCoord")
vor_d = nt.nodes.new("ShaderNodeTexVoronoi")
vor_d.inputs["Scale"].default_value = 85.0
ramp_d = nt.nodes.new("ShaderNodeValToRGB")
ramp_d.color_ramp.interpolation = 'CONSTANT'
ramp_d.color_ramp.elements[0].position = 0.0
ramp_d.color_ramp.elements[0].color = (0.01, 0.01, 0.01, 1.0)
ramp_d.color_ramp.elements[1].position = 0.22
ramp_d.color_ramp.elements[1].color = (0.48, 0.50, 0.54, 1.0)
nt.links.new(tc.outputs["Object"], vor_d.inputs["Vector"])
nt.links.new(vor_d.outputs["Distance"], ramp_d.inputs["Fac"])
nt.links.new(ramp_d.outputs["Color"], bsdf.inputs["Base Color"])
bsdf.inputs["Metallic"].default_value = 0.92
bsdf.inputs["Roughness"].default_value = 0.28

# Porsche Racing Yellow PCCB Calipers & Crest Gold
m_by, _, bsdf, _ = reset_mat("Mat_Brake_Yellow")
bsdf.inputs["Base Color"].default_value = (0.96, 0.68, 0.02, 1.0)
bsdf.inputs["Metallic"].default_value = 0.25
bsdf.inputs["Roughness"].default_value = 0.16
bsdf.inputs["Coat Weight"].default_value = 1.0
bsdf.inputs["Coat Roughness"].default_value = 0.04

m_pg, _, bsdf, _ = reset_mat("Mat_Porsche_Gold")
bsdf.inputs["Base Color"].default_value = (0.92, 0.68, 0.18, 1.0)
bsdf.inputs["Metallic"].default_value = 1.0
bsdf.inputs["Roughness"].default_value = 0.16

# Interior Leather & Plastic
m_il, nt, bsdf, _ = reset_mat("Mat_Interior_Leather")
tc = nt.nodes.new("ShaderNodeTexCoord")
ns_l = nt.nodes.new("ShaderNodeTexNoise")
ns_l.inputs["Scale"].default_value = 260.0
b_l = nt.nodes.new("ShaderNodeBump")
b_l.inputs["Strength"].default_value = 0.06
b_l.inputs["Distance"].default_value = 0.001
nt.links.new(tc.outputs["Object"], ns_l.inputs["Vector"])
nt.links.new(ns_l.outputs["Fac"], b_l.inputs["Height"])
nt.links.new(b_l.outputs["Normal"], bsdf.inputs["Normal"])
bsdf.inputs["Base Color"].default_value = (0.032, 0.034, 0.040, 1.0)
bsdf.inputs["Roughness"].default_value = 0.56

m_ip, _, bsdf, _ = reset_mat("Mat_Interior_Plastic")
bsdf.inputs["Base Color"].default_value = (0.022, 0.024, 0.028, 1.0)
bsdf.inputs["Roughness"].default_value = 0.48

# Realistic Balanced LEDs (no harsh cartoon blowouts!)
m_lw, _, bsdf, _ = reset_mat("Mat_LED_White")
bsdf.inputs["Base Color"].default_value = (0.95, 0.98, 1.0, 1.0)
bsdf.inputs["Emission Color"].default_value = (0.92, 0.96, 1.0, 1.0)
bsdf.inputs["Emission Strength"].default_value = 9.0

m_lr, _, bsdf, _ = reset_mat("Mat_LED_Red")
bsdf.inputs["Base Color"].default_value = (0.85, 0.03, 0.03, 1.0)
bsdf.inputs["Emission Color"].default_value = (1.0, 0.04, 0.04, 1.0)
bsdf.inputs["Emission Strength"].default_value = 8.5

# Assign Chromatic Paint cleanly to Body Shell + painted panels!
for obj in bpy.data.collections["Body_Shell"].objects:
    obj.data.materials.clear()
    if obj.name == "Body_Floorpan":
        obj.data.materials.append(m_mb)
    else:
        obj.data.materials.append(m_paint)

for obj in bpy.data.collections["Body_Panels"].objects:
    if obj.name in ("Aero_Front_Bumper_Strake", "Panel_Mirror_Stalk", "Panel_Mirror_Cap", "Panel_Door_Handle"):
        obj.data.materials.clear()
        obj.data.materials.append(m_paint)

wing = bpy.data.objects.get("Aero_Rear_Wing")
if wing:
    wing.data.materials.clear()
    wing.data.materials.append(m_paint)

# ---------------------------------------------------------------------------
# 3. Dark Automotive Photography Studio (Cyclorama + Reflective Epoxy Floor + Strip Lights)
# ---------------------------------------------------------------------------
# Studio Floor (Z = 0.000 m, subtle reflective dark satin concrete/epoxy!)
m_fl, nt, bsdf, _ = reset_mat("Mat_Studio_Floor")
tc = nt.nodes.new("ShaderNodeTexCoord")
ns_f = nt.nodes.new("ShaderNodeTexNoise")
ns_f.inputs["Scale"].default_value = 18.0
ns_f.inputs["Detail"].default_value = 4.0
mr_f = nt.nodes.new("ShaderNodeMapRange")
mr_f.inputs["To Min"].default_value = 0.14
mr_f.inputs["To Max"].default_value = 0.28
nt.links.new(tc.outputs["Object"], ns_f.inputs["Vector"])
nt.links.new(ns_f.outputs["Fac"], mr_f.inputs["Value"])
nt.links.new(mr_f.outputs["Result"], bsdf.inputs["Roughness"])
bsdf.inputs["Base Color"].default_value = (0.022, 0.024, 0.030, 1.0)
bsdf.inputs["Specular IOR Level"].default_value = 0.60
bsdf.inputs["Coat Weight"].default_value = 0.35
bsdf.inputs["Coat Roughness"].default_value = 0.12

bpy.ops.mesh.primitive_circle_add(vertices=64, radius=18.0, fill_type='NGON', location=(0, 0, 0.0))
floor_obj = bpy.context.active_object
floor_obj.name = "Studio_Floor"
floor_obj.data.materials.append(m_fl)
for c in list(floor_obj.users_collection): c.objects.unlink(floor_obj)
col_studio.objects.link(floor_obj)

# Very dark controlled ambient world so strip lights sculpt pure specular curves!
world = scene.world
world.use_nodes = True
wnt = world.node_tree
wnt.nodes.clear()
wbg = wnt.nodes.new("ShaderNodeBackground")
wbg.inputs["Color"].default_value = (0.015, 0.018, 0.028, 1.0)
wbg.inputs["Strength"].default_value = 0.55
wout = wnt.nodes.new("ShaderNodeOutputWorld")
wnt.links.new(wbg.outputs["Background"], wout.inputs["Surface"])

# Helper: Area Light aimed at target
def add_area_light(name, loc, target, size_x, size_y, energy, color=(1.0, 1.0, 1.0), spread_deg=110.0):
    ld = bpy.data.lights.new(name, type='AREA')
    ld.shape = 'RECTANGLE'
    ld.size = size_x
    ld.size_y = size_y
    ld.energy = energy
    ld.color = color
    ld.spread = math.radians(spread_deg)
    lo = bpy.data.objects.new(name, ld)
    lo.location = loc
    direction = Vector(target) - Vector(loc)
    lo.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    col_studio.objects.link(lo)
    return lo

# Overhead huge hero softbox (paints crisp liquid highlight over roof, hood & Turbo haunches!)
add_area_light("Light_Overhead_Softbox", (0.0, -0.35, 4.4), (0.0, 0.0, 0.6), 2.4, 5.8, 1250.0, (0.98, 0.99, 1.0), 95.0)

# Long right flank automotive strip light (carves razor highlight straight along right fender & door!)
add_area_light("Light_Strip_Right", (4.2, -0.1, 1.75), (0.5, 0.0, 0.62), 6.2, 0.42, 680.0, (0.94, 0.98, 1.0), 85.0)

# Long left flank automotive strip light (cooler tint accentuates violet->cyan chromatic flip!)
add_area_light("Light_Strip_Left", (-4.2, 0.2, 1.65), (-0.5, 0.0, 0.62), 6.2, 0.42, 580.0, (0.76, 0.88, 1.0), 85.0)

# Low front soft fill (illuminates intakes, splitter, yellow calipers, & 4-point headlights cleanly!)
add_area_light("Light_Front_Fill", (1.6, -5.2, 1.05), (0.0, -1.6, 0.42), 3.6, 1.2, 340.0, (1.0, 0.96, 0.92), 115.0)

# Subtle rear rim strip (highlights active rear wing, diffuser, twin exhausts & wide rear hips!)
add_area_light("Light_Rear_Rim", (-1.8, 5.4, 1.85), (0.0, 1.5, 0.58), 4.0, 0.75, 480.0, (0.86, 0.94, 1.0), 90.0)

# ---------------------------------------------------------------------------
# 4. Final Cinematic & Close-Up Cameras (50mm - 85mm automotive focal lengths!)
# ---------------------------------------------------------------------------
def add_cam(name, loc, target, lens=60.0):
    cd = bpy.data.cameras.get(name) or bpy.data.cameras.new(name)
    cd.type = 'PERSP'
    cd.lens = lens
    cd.clip_start = 0.05
    cd.clip_end = 100.0
    co = bpy.data.objects.get(name) or bpy.data.objects.new(name, cd)
    if name not in col_cams.objects:
        col_cams.objects.link(co)
    co.location = loc
    direction = Vector(target) - Vector(loc)
    co.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    return co

add_cam("Cam_Final_Front3Q",          ( 3.65, -4.45, 1.08), (0.00, -0.10, 0.50), lens=58.0)
add_cam("Cam_Final_Rear3Q",           (-3.60,  4.55, 1.18), (0.00,  0.20, 0.54), lens=60.0)
add_cam("Cam_Final_Side",             ( 7.60,  0.00, 0.72), (0.00,  0.00, 0.56), lens=85.0)
add_cam("Cam_Final_Top",              ( 0.00,  0.00, 7.20), (0.00,  0.00, 0.50), lens=75.0)
add_cam("Cam_Final_Wheel_Closeup",    ( 2.25, -1.65, 0.42), (0.76, -1.255, 0.343), lens=70.0)
add_cam("Cam_Final_Paint_Closeup",    ( 2.20, -0.45, 1.12), (0.65,  0.75, 0.78), lens=65.0)
add_cam("Cam_Final_Headlight_Closeup",( 1.75, -2.95, 0.78), (0.64, -1.96, 0.62), lens=75.0)

# Save Stage 9/10 checkpoint
ckpt_path = os.path.join(CKPT, "09_10_chromatic_studio.blend")
bpy.ops.wm.save_as_mainfile(filepath=ckpt_path)

result = {
    "saved": ckpt_path,
    "materials": len(bpy.data.materials),
    "studio_objects": [o.name for o in col_studio.objects],
    "final_cameras": [o.name for o in col_cams.objects if o.name.startswith("Cam_Final")],
}
