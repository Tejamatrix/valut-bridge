import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix

PROJ = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992"
CKPT = os.path.join(PROJ, "checkpoints")

scene = bpy.context.scene

# ---------------------------------------------------------------------------
# 1. Remove Rear Inner Backing box poking through bumper!
# ---------------------------------------------------------------------------
rbg = bpy.data.objects.get("Aero_Rear_Inner_Backing")
if rbg:
    bpy.data.objects.remove(rbg, do_unlink=True)

# Tuck rear diffuser & plate frame cleanly flush into rear bumper
diff = bpy.data.objects.get("Aero_Rear_Diffuser")
if diff:
    for v in diff.data.vertices:
        v.co.x *= 0.88
        v.co.y -= 0.055
        v.co.z -= 0.012
    diff.data.update()

for fn in ("Aero_Diffuser_Fin_14", "Aero_Diffuser_Fin_28"):
    fo = bpy.data.objects.get(fn)
    if fo:
        for v in fo.data.vertices:
            v.co.y -= 0.055
        fo.data.update()

# Tuck rear exhaust tips slightly flush into diffuser opening
for en in ("Aero_Exhaust_Tip_L", "Aero_Exhaust_Tip_R"):
    eo = bpy.data.objects.get(en)
    if eo:
        for v in eo.data.vertices:
            v.co.y -= 0.045
            v.co.z -= 0.015
        eo.data.update()

# Tuck front bumper intake housings slightly so painted slats pop cleanly against deep dark recesses
for fn in ("Aero_Front_Center_Intake", "Aero_Front_Side_Intake", "Aero_Front_Intake_Slat_0", "Aero_Front_Intake_Slat_1"):
    fo = bpy.data.objects.get(fn)
    if fo:
        for v in fo.data.vertices:
            v.co.y += 0.018
        fo.data.update()

# Also make front splitter sit crisply sleek under bumper
sp = bpy.data.objects.get("Aero_Front_Splitter")
if sp:
    for v in sp.data.vertices:
        v.co.y += 0.025
    sp.data.update()

# ---------------------------------------------------------------------------
# 2. Bring Headlights prominently onto sculpted frog-eye fender face!
#    Rebuilds clean crisp bezel + dark barrel + projector + 4-pt white LEDs + lens
# ---------------------------------------------------------------------------
col_lights = bpy.data.collections["Lights"]
for o in list(col_lights.objects):
    if o.name.startswith("Light_Headlight_"):
        bpy.data.objects.remove(o, do_unlink=True)

def finish_l(name, bm, mat_name, subsurf=0):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    col_lights.objects.link(obj)
    obj.data.materials.append(bpy.data.materials[mat_name])
    if subsurf > 0:
        s = obj.modifiers.new("Subsurf", 'SUBSURF')
        s.levels = subsurf
        s.render_levels = subsurf
    return obj

def build_crisp_headlight(side_sign):
    sfx = 'R' if side_sign > 0 else 'L'
    # Exact outer frog-eye fender surface position (flush protruding ~1.2 cm cleanly above fender skin!)
    cx, cy, cz = side_sign * 0.662, -1.978, 0.665
    # Normal tilts forward (-Y) and upward (+Z) matching the iconic 992 headlight slant!
    rot = (
        Matrix.Translation((cx, cy, cz))
        @ Matrix.Rotation(side_sign * -0.22, 4, 'Z')
        @ Matrix.Rotation(0.82, 4, 'X')
    )

    # Outer glossy-black sculpted bezel collar
    bm_bez = bmesh.new()
    bmesh.ops.create_cone(bm_bez, cap_ends=False, segments=40, radius1=0.128, radius2=0.136, depth=0.052)
    bmesh.ops.transform(bm_bez, matrix=rot, verts=bm_bez.verts)
    ob = finish_l(f"Light_Headlight_Bezel_{sfx}", bm_bez, "Mat_Chrome", subsurf=1)
    sol = ob.modifiers.new("Solidify", 'SOLIDIFY')
    sol.thickness = 0.010

    # Deep dark glossy-black inner barrel (high contrast behind white 4-pt DRLs!)
    bm_in = bmesh.new()
    bmesh.ops.create_cone(bm_in, cap_ends=True, cap_tris=False, segments=40, radius1=0.122, radius2=0.126, depth=0.044)
    bmesh.ops.transform(bm_in, matrix=rot @ Matrix.Translation((0, 0, -0.004)), verts=bm_in.verts)
    finish_l(f"Light_Headlight_Housing_{sfx}", bm_in, "Mat_Gloss_Black")

    # Central Matrix LED Projector lens
    bm_proj = bmesh.new()
    bmesh.ops.create_uvsphere(bm_proj, u_segments=24, v_segments=12, radius=0.044)
    bmesh.ops.scale(bm_proj, vec=(1.0, 1.0, 0.45), verts=bm_proj.verts)
    bmesh.ops.transform(bm_proj, matrix=rot @ Matrix.Translation((0, 0, 0.022)), verts=bm_proj.verts)
    finish_l(f"Light_Headlight_Projector_{sfx}", bm_proj, "Mat_LED_White")

    # Iconic 4-point Porsche LED Daytime Running Light blocks!
    bm_drl = bmesh.new()
    for ang_deg in (45, 135, 225, 315):
        ang = math.radians(ang_deg)
        dx = 0.074 * math.cos(ang)
        dy = 0.074 * math.sin(ang)
        blk = bmesh.new()
        bmesh.ops.create_cube(blk, size=1.0)
        bmesh.ops.scale(blk, vec=(0.040, 0.016, 0.016), verts=blk.verts)
        bmesh.ops.bevel(blk, geom=list(blk.edges), offset=0.004, segments=2, affect='EDGES', clamp_overlap=True)
        bmesh.ops.transform(blk, matrix=rot @ Matrix.Translation((dx, dy, 0.026)) @ Matrix.Rotation(ang, 4, 'Z'), verts=blk.verts)
        tm = bpy.data.meshes.new("_tmp_drl")
        blk.to_mesh(tm)
        blk.free()
        bm_drl.from_mesh(tm)
        bpy.data.meshes.remove(tm)
    finish_l(f"Light_Headlight_DRL_{sfx}", bm_drl, "Mat_LED_White")

    # Crystal clear curved glass cover dome
    bm_gl = bmesh.new()
    bmesh.ops.create_uvsphere(bm_gl, u_segments=36, v_segments=14, radius=0.130)
    for v in list(bm_gl.verts):
        if v.co.z < -0.002:
            bm_gl.verts.remove(v)
        else:
            v.co.z *= 0.28
    bmesh.ops.transform(bm_gl, matrix=rot @ Matrix.Translation((0, 0, 0.022)), verts=bm_gl.verts)
    finish_l(f"Light_Headlight_Lens_{sfx}", bm_gl, "Mat_Glass_Clear", subsurf=1)

build_crisp_headlight(1.0)
build_crisp_headlight(-1.0)

# ---------------------------------------------------------------------------
# 3. Rebuild Realistic Deep Materials & Fix Exposure!
# ---------------------------------------------------------------------------
def set_bsdf(mat_name, base_col=None, metallic=None, roughness=None, coat=None, coat_r=None):
    m = bpy.data.materials.get(mat_name)
    if not m or not m.use_nodes: return
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            if base_col is not None: n.inputs["Base Color"].default_value = base_col
            if metallic is not None: n.inputs["Metallic"].default_value = metallic
            if roughness is not None: n.inputs["Roughness"].default_value = roughness
            if coat is not None: n.inputs["Coat Weight"].default_value = coat
            if coat_r is not None: n.inputs["Coat Roughness"].default_value = coat_r

# Deep rich rubber tires (NOT grey!)
set_bsdf("Mat_Tire_Rubber", (0.007, 0.008, 0.010, 1.0), metallic=0.0, roughness=0.72)

# Deep piano black alloy rims & trim
set_bsdf("Mat_Wheel_GlossBlack", (0.006, 0.007, 0.009, 1.0), metallic=0.90, roughness=0.11, coat=1.0, coat_r=0.03)
set_bsdf("Mat_Gloss_Black", (0.005, 0.006, 0.008, 1.0), metallic=0.08, roughness=0.07, coat=1.0, coat_r=0.025)
set_bsdf("Mat_Matte_Black_Plastic", (0.007, 0.008, 0.010, 1.0), metallic=0.0, roughness=0.65)

# Authentic Porsche Racing Yellow PCCB brake calipers (deep punchy amber-yellow!)
set_bsdf("Mat_Brake_Yellow", (0.95, 0.52, 0.004, 1.0), metallic=0.18, roughness=0.14, coat=1.0, coat_r=0.03)

# Darker stealth carbon fiber weave
m_cf = bpy.data.materials.get("Mat_Carbon_Fiber")
if m_cf:
    for n in m_cf.node_tree.nodes:
        if n.type == 'TEX_CHECKER':
            n.inputs["Color1"].default_value = (0.005, 0.006, 0.008, 1.0)
            n.inputs["Color2"].default_value = (0.022, 0.025, 0.032, 1.0)

# Replace polka-dot brake disc with brushed radial carbon-ceramic rotor!
m_bd = bpy.data.materials.get("Mat_Brake_Disc")
if m_bd:
    nt = m_bd.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    wv = nt.nodes.new("ShaderNodeTexWave")
    wv.wave_type = 'RINGS'
    wv.rings_direction = 'X'
    wv.inputs["Scale"].default_value = 32.0
    wv.inputs["Distortion"].default_value = 0.0
    rmp = nt.nodes.new("ShaderNodeValToRGB")
    rmp.color_ramp.elements[0].position = 0.0
    rmp.color_ramp.elements[0].color = (0.14, 0.15, 0.17, 1.0)
    rmp.color_ramp.elements[1].position = 0.5
    rmp.color_ramp.elements[1].color = (0.28, 0.30, 0.33, 1.0)
    nt.links.new(tc.outputs["Object"], wv.inputs["Vector"])
    nt.links.new(wv.outputs["Fac"], rmp.inputs["Fac"])
    nt.links.new(rmp.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = 0.92
    bsdf.inputs["Roughness"].default_value = 0.30
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

# Deepen Chromatic Paint stops for dramatic Violet -> Electric Blue -> Cyan -> Silver shift!
m_paint = bpy.data.materials.get("Mat_Chromatic_Paint")
if m_paint:
    for n in m_paint.node_tree.nodes:
        if n.type == 'VALTORGB':
            cr = n.color_ramp
            cr.elements[0].position = 0.00
            cr.elements[0].color = (0.065, 0.008, 0.195, 1.0)  # Deep Royal Violet
            cr.elements[1].position = 0.40
            cr.elements[1].color = (0.010, 0.115, 0.720, 1.0)  # Electric Cobalt Blue
            cr.elements[2].position = 0.70
            cr.elements[2].color = (0.006, 0.560, 0.790, 1.0)  # Crisp Cyan
            cr.elements[3].position = 0.94
            cr.elements[3].color = (0.680, 0.780, 0.940, 1.0)  # Liquid Silver-Pearl
        if n.type == 'LAYER_WEIGHT':
            n.inputs["Blend"].default_value = 0.46

# Sleeker dark smoked glass (cuts milky reflection blobs while keeping interior subtly visible!)
set_bsdf("Mat_Glass_Tinted", (0.025, 0.032, 0.048, 1.0), roughness=0.012, coat=1.0, coat_r=0.008)

# Studio floor: rich obsidian satin showroom floor
set_bsdf("Mat_Studio_Floor", (0.008, 0.009, 0.013, 1.0), coat=0.45, coat_r=0.10)

# Dial AgX exposure to rich, dramatic automotive ad balance!
scene.view_settings.exposure = -1.55
try:
    scene.view_settings.look = 'AgX - High Contrast'
except Exception:
    pass

# Slightly refine studio strip lights for crisp flowing highlights without blowouts
for lname, energy in [
    ("Light_Overhead_Softbox", 980.0),
    ("Light_Strip_Right", 540.0),
    ("Light_Strip_Left", 440.0),
    ("Light_Front_Fill", 280.0),
    ("Light_Rear_Rim", 420.0),
]:
    lo = bpy.data.objects.get(lname)
    if lo and lo.type == 'LIGHT':
        lo.data.energy = energy

# ---------------------------------------------------------------------------
# 4. Pull Back Hero Framing for Generous Showroom Breathing Room!
# ---------------------------------------------------------------------------
def aim_cam(name, loc, target, lens):
    co = bpy.data.objects.get(name)
    if not co: return
    co.location = loc
    co.data.lens = lens
    direction = Vector(target) - Vector(loc)
    co.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()

aim_cam("Cam_Final_Front3Q",          ( 4.35, -5.30, 1.18), (0.00, -0.05, 0.50), 52.0)
aim_cam("Cam_Final_Rear3Q",           (-4.35,  5.30, 1.28), (0.00,  0.15, 0.54), 52.0)
aim_cam("Cam_Final_Side",             ( 8.85,  0.00, 0.72), (0.00,  0.00, 0.56), 68.0)
aim_cam("Cam_Final_Top",              ( 0.00,  0.00, 8.20), (0.00,  0.00, 0.00), 58.0)
aim_cam("Cam_Final_Wheel_Closeup",    ( 2.30, -1.55, 0.40), (0.76, -1.255, 0.343), 68.0)
aim_cam("Cam_Final_Paint_Closeup",    ( 2.25, -0.50, 1.18), (0.65,  0.75, 0.78), 62.0)
aim_cam("Cam_Final_Headlight_Closeup",( 1.48, -2.72, 0.88), (0.66, -1.97, 0.66), 72.0)

# Save Stage 11 corrected checkpoint!
ckpt_path = os.path.join(CKPT, "11_final_corrected.blend")
bpy.ops.wm.save_as_mainfile(filepath=ckpt_path)

result = {"saved": ckpt_path, "exposure": scene.view_settings.exposure}
