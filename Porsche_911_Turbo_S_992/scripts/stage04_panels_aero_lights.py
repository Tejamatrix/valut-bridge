import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix

PROJ = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992"
CKPT = os.path.join(PROJ, "checkpoints")

scene = bpy.context.scene
col_panels = bpy.data.collections["Body_Panels"]
col_aero   = bpy.data.collections["Aero_Trim"]
col_lights = bpy.data.collections["Lights"]

for col in (col_panels, col_aero, col_lights):
    for o in list(col.objects):
        bpy.data.objects.remove(o, do_unlink=True)

# Helper to get/create named material
def get_mat(name, color=(0.1, 0.1, 0.1, 1.0), metallic=0.0, roughness=0.4, emission=None, emission_str=0.0):
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = color
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if emission is not None:
            bsdf.inputs["Emission Color"].default_value = emission
            bsdf.inputs["Emission Strength"].default_value = emission_str
    return m

def finish(name, bm, col, mat_name=None, mirror=False, subsurf=0, smooth=True):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    if mat_name:
        m = bpy.data.materials.get(mat_name)
        if m is None:
            m = get_mat(mat_name)
        obj.data.materials.append(m)
    if mirror:
        mir = obj.modifiers.new("Mirror", 'MIRROR')
        mir.use_axis[0] = True
        mir.use_axis[1] = False
        mir.use_axis[2] = False
        mir.use_clip = False
        mir.use_mirror_merge = False
    if subsurf > 0:
        sub = obj.modifiers.new("Subsurf", 'SUBSURF')
        sub.levels = subsurf
        sub.render_levels = subsurf
    return obj

# Helper: smooth box with beveled corners
def add_box(name, size, loc, rot=(0, 0, 0), col=col_aero, mat=None, mirror=False, bevel=0.008, subsurf=1):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    mat_xf = Matrix.Translation(loc) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')
    bmesh.ops.transform(bm, matrix=mat_xf, verts=bm.verts)
    return finish(name, bm, col, mat, mirror=mirror, subsurf=subsurf)

# First ensure smooth pillar-to-roof seam overlap on Body_Roof_Panel & tighten bumper corner seam
roof_obj = bpy.data.objects.get("Body_Roof_Panel")
if roof_obj:
    for v in roof_obj.data.vertices:
        if abs(v.co.x) > 0.42:
            v.co.x *= 1.055
            v.co.z -= 0.008
    roof_obj.data.update()

# ---------------------------------------------------------------------------
# 1. FRONT BUMPER: Splitter Lip + Triple Intakes + Twin Gloss-Black Slats + Radar
# ---------------------------------------------------------------------------
# Curved wide front chin splitter lip wrapping accurately around nose
bm_sp = bmesh.new()
n_s = 14
for k in range(n_s):
    u = k / (n_s - 1)
    x = u * 0.875
    y = -2.290 + 0.165 * (u ** 2.2)
    z_top = 0.172
    z_bot = 0.130
    v1 = bm_sp.verts.new(Vector((x, y, z_bot)))
    v2 = bm_sp.verts.new(Vector((x, y, z_top)))
    v3 = bm_sp.verts.new(Vector((x, y + 0.12, z_top)))
    v4 = bm_sp.verts.new(Vector((x, y + 0.12, z_bot)))
    if k > 0:
        pv = bm_sp.verts[-8:-4]
        bm_sp.faces.new((pv[0], v1, v2, pv[1]))
        bm_sp.faces.new((pv[1], v2, v3, pv[2]))
        bm_sp.faces.new((pv[3], v4, v1, pv[0]))
finish("Aero_Front_Splitter", bm_sp, col_aero, "Mat_Carbon_Fiber", mirror=True, subsurf=1)

# Recessed black front intake backing bay (center radar bay + left/right side cooling bays)
add_box("Aero_Front_Center_Intake", (0.56, 0.08, 0.165), (0.0, -2.268, 0.285), (0, 0, 0), col_aero, "Mat_Matte_Black_Plastic", bevel=0.012, subsurf=1)
# Center adaptive cruise radar dome
bm_rad = bmesh.new()
bmesh.ops.create_uvsphere(bm_rad, u_segments=20, v_segments=12, radius=0.042, matrix=Matrix.Translation((0.0, -2.305, 0.268)))
finish("Aero_Front_Radar_Dome", bm_rad, col_aero, "Mat_Gloss_Black", subsurf=0)

# Side intake dark housings (curved slightly to wrap around the wide front bumper corners!)
add_box("Aero_Front_Side_Intake", (0.44, 0.085, 0.175), (0.565, -2.195, 0.290), (0, 0, -0.25), col_aero, "Mat_Matte_Black_Plastic", mirror=True, bevel=0.014, subsurf=1)
# Twin horizontal glossy-black Turbo S aero slats in each side intake!
for idx, zs in enumerate((0.255, 0.320)):
    add_box(f"Aero_Front_Intake_Slat_{idx}", (0.43, 0.065, 0.018), (0.568, -2.225, zs), (0, 0, -0.25), col_aero, "Mat_Gloss_Black", mirror=True, bevel=0.004, subsurf=1)
# Painted vertical side bumper air-curtain frame strake separating center & side intakes
add_box("Aero_Front_Bumper_Strake", (0.055, 0.08, 0.195), (0.315, -2.248, 0.290), (0, -0.10, -0.10), col_panels, "Mat_Chromatic_Paint", mirror=True, bevel=0.012, subsurf=1)

# ---------------------------------------------------------------------------
# 2. ICONIC PORSCHE 992 ROUND 4-POINT LED HEADLIGHTS (nested cleanly on fenders!)
# ---------------------------------------------------------------------------
def build_headlight(side_sign):
    # Positioned right inside the tall sculpted front frog-eye fender face!
    cx, cy, cz = side_sign * 0.655, -1.965, 0.635
    # Tilted back smoothly ~44 degrees to hug the iconic sloped 911 fender contour
    rot = Matrix.Translation((cx, cy, cz)) @ Matrix.Rotation(side_sign * -0.18, 4, 'Z') @ Matrix.Rotation(0.76, 4, 'X')

    # Outer chrome/silver thin bezel ring
    bm_bez = bmesh.new()
    bmesh.ops.create_cone(bm_bez, cap_ends=False, segments=36, radius1=0.122, radius2=0.130, depth=0.055)
    bmesh.ops.transform(bm_bez, matrix=rot, verts=bm_bez.verts)
    sol_obj = finish(f"Light_Headlight_Bezel_{'R' if side_sign>0 else 'L'}", bm_bez, col_lights, "Mat_Chrome", subsurf=1)
    sol = sol_obj.modifiers.new("Solidify", 'SOLIDIFY')
    sol.thickness = 0.012

    # Dark inner glossy-black housing barrel
    bm_in = bmesh.new()
    bmesh.ops.create_cone(bm_in, cap_ends=True, cap_tris=False, segments=36, radius1=0.116, radius2=0.122, depth=0.048)
    bmesh.ops.transform(bm_in, matrix=rot @ Matrix.Translation((0, 0, -0.010)), verts=bm_in.verts)
    finish(f"Light_Headlight_Housing_{'R' if side_sign>0 else 'L'}", bm_in, col_lights, "Mat_Gloss_Black", subsurf=0)

    # Central Matrix LED projector dome
    bm_proj = bmesh.new()
    bmesh.ops.create_uvsphere(bm_proj, u_segments=24, v_segments=12, radius=0.046)
    bmesh.ops.scale(bm_proj, vec=(1.0, 1.0, 0.55), verts=bm_proj.verts)
    bmesh.ops.transform(bm_proj, matrix=rot @ Matrix.Translation((0, 0, 0.016)), verts=bm_proj.verts)
    finish(f"Light_Headlight_Projector_{'R' if side_sign>0 else 'L'}", bm_proj, col_lights, "Mat_LED_White", subsurf=0)

    # Iconic 4-point Porsche LED Daytime Running Light blocks (at ±45° corners around projector!)
    bm_drl = bmesh.new()
    for ang_deg in (45, 135, 225, 315):
        ang = math.radians(ang_deg)
        dx = 0.072 * math.cos(ang)
        dy = 0.072 * math.sin(ang)
        blk = bmesh.new()
        bmesh.ops.create_cube(blk, size=1.0)
        bmesh.ops.scale(blk, vec=(0.036, 0.016, 0.018), verts=blk.verts)
        bmesh.ops.bevel(blk, geom=list(blk.edges), offset=0.004, segments=2, affect='EDGES', clamp_overlap=True)
        bmesh.ops.transform(blk, matrix=rot @ Matrix.Translation((dx, dy, 0.022)) @ Matrix.Rotation(ang, 4, 'Z'), verts=blk.verts)
        # Merge into bm_drl
        temp_m = bpy.data.meshes.new("_tmp")
        blk.to_mesh(temp_m)
        blk.free()
        bm_drl.from_mesh(temp_m)
        bpy.data.meshes.remove(temp_m)
    finish(f"Light_Headlight_DRL_{'R' if side_sign>0 else 'L'}", bm_drl, col_lights, "Mat_LED_White", subsurf=0)

    # Flush curved clear glass lens cover over the entire headlight assembly
    bm_gl = bmesh.new()
    bmesh.ops.create_uvsphere(bm_gl, u_segments=32, v_segments=14, radius=0.126)
    # Flatten to sleek dome & keep upper hemisphere
    for v in list(bm_gl.verts):
        if v.co.z < -0.005:
            bm_gl.verts.remove(v)
        else:
            v.co.z *= 0.34
    bmesh.ops.transform(bm_gl, matrix=rot @ Matrix.Translation((0, 0, 0.014)), verts=bm_gl.verts)
    finish(f"Light_Headlight_Lens_{'R' if side_sign>0 else 'L'}", bm_gl, col_lights, "Mat_Glass_Clear", subsurf=1)

build_headlight(1.0)
build_headlight(-1.0)

# Subtle sculpted front Porsche Crest Emblem on the hood nose
bm_cr = bmesh.new()
bmesh.ops.create_cone(bm_cr, cap_ends=True, cap_tris=False, segments=6, radius1=0.032, radius2=0.026, depth=0.008)
bmesh.ops.scale(bm_cr, vec=(0.85, 1.15, 1.0), verts=bm_cr.verts)
bmesh.ops.transform(bm_cr, matrix=Matrix.Translation((0.0, -2.015, 0.618)) @ Matrix.Rotation(0.24, 4, 'X'), verts=bm_cr.verts)
finish("Panel_Porsche_Crest", bm_cr, col_panels, "Mat_Porsche_Gold", subsurf=1)

# ---------------------------------------------------------------------------
# 3. SIDE DETAILS: Side Skirts, Turbo S Rear-Fender Air Intakes, Mirrors, Handles
# ---------------------------------------------------------------------------
# Matte-black aerodynamic side skirts hugging lower rocker sill
add_box("Aero_Side_Skirt", (0.085, 1.72, 0.042), (0.862, -0.005, 0.145), (0, 0, 0), col_aero, "Mat_Carbon_Fiber", mirror=True, bevel=0.008, subsurf=1)

# Iconic Turbo S Side Air Intakes (carved scoop housing right behind each door on the wide rear hip!)
add_box("Aero_Turbo_Side_Intake_Housing", (0.095, 0.28, 0.30), (0.865, 0.800, 0.680), (0.08, 0.0, -0.18), col_aero, "Mat_Gloss_Black", mirror=True, bevel=0.018, subsurf=1)
for k, zi in enumerate((0.625, 0.725)):
    add_box(f"Aero_Turbo_Side_Intake_Blade_{k}", (0.105, 0.14, 0.016), (0.880, 0.760, zi), (0.0, 0.0, -0.14), col_aero, "Mat_Carbon_Fiber", mirror=True, bevel=0.004, subsurf=1)

# Aerodynamic sculpted dual-stalk side mirrors (hitting EXACT 2.024 m total width!)
# Outer tip at x = ±1.012 m!
add_box("Panel_Mirror_Stalk", (0.140, 0.085, 0.036), (0.840, -0.455, 0.865), (0.10, -0.25, -0.22), col_panels, "Mat_Chromatic_Paint", mirror=True, bevel=0.010, subsurf=2)
add_box("Panel_Mirror_Cap", (0.195, 0.130, 0.092), (0.916, -0.435, 0.912), (0.0, -0.06, -0.14), col_panels, "Mat_Chromatic_Paint", mirror=True, bevel=0.034, subsurf=2)
add_box("Panel_Mirror_LowerTrim", (0.185, 0.118, 0.028), (0.915, -0.435, 0.875), (0.0, -0.06, -0.14), col_aero, "Mat_Gloss_Black", mirror=True, bevel=0.010, subsurf=1)

# Flush sculpted door handles (exact position matching Side view!)
add_box("Panel_Door_Handle", (0.022, 0.165, 0.036), (0.882, 0.340, 0.742), (0, 0, 0), col_panels, "Mat_Chromatic_Paint", mirror=True, bevel=0.009, subsurf=2)
add_box("Panel_Door_Handle_Recess", (0.012, 0.180, 0.048), (0.874, 0.340, 0.742), (0, 0, 0), col_aero, "Mat_Gloss_Black", mirror=True, bevel=0.008, subsurf=1)

# ---------------------------------------------------------------------------
# 4. REAR ENGINE DECKLID VERTICAL COOLING SLATS (visible clearly in Top View!)
# ---------------------------------------------------------------------------
bm_slats = bmesh.new()
# Dark recessed tray beneath slats
bmesh.ops.create_cube(bm_slats, size=1.0, matrix=Matrix.Translation((0.0, 1.720, 0.882)) @ Matrix.Rotation(-0.27, 4, 'X') @ Matrix.Diagonal((0.86, 0.38, 0.024, 1.0)))
finish("Aero_Decklid_Recess", bm_slats, col_aero, "Mat_Matte_Black_Plastic", subsurf=0)

bm_louv = bmesh.new()
n_slats = 11
for s in range(n_slats):
    x = -0.39 + (s / (n_slats - 1)) * 0.78
    m = Matrix.Translation((x, 1.715, 0.896)) @ Matrix.Rotation(-0.27, 4, 'X') @ Matrix.Diagonal((0.018, 0.36, 0.022, 1.0))
    bmesh.ops.create_cube(bm_louv, size=1.0, matrix=m)
finish("Aero_Decklid_Vertical_Slats", bm_louv, col_aero, "Mat_Gloss_Black", subsurf=0)

# ---------------------------------------------------------------------------
# 5. ACTIVE REAR SPOILER / WING + THIRD BRAKE LIGHT (Rear + Side Reference!)
# ---------------------------------------------------------------------------
bm_w = bmesh.new()
n_wx = 10
n_wy = 5
wg = []
for ix in range(n_wx):
    u = ix / (n_wx - 1)
    x = u * 0.675
    y_lead = 1.880 + 0.065 * (u ** 1.8)
    y_trail = 2.135 - 0.015 * (u ** 2.0)
    z_base = 0.905 - 0.018 * (u ** 2.2)
    row = []
    for iy in range(n_wy):
        v = iy / (n_wy - 1)
        y = y_lead + v * (y_trail - y_lead)
        # Sleek airfoil upward kick toward trailing edge!
        z = z_base + 0.036 * (v ** 1.6) + 0.010 * math.sin(v * math.pi)
        row.append(bm_w.verts.new(Vector((x, y, z))))
    wg.append(row)
for ix in range(n_wx - 1):
    for iy in range(n_wy - 1):
        bm_w.faces.new((wg[ix][iy], wg[ix + 1][iy], wg[ix + 1][iy + 1], wg[ix][iy + 1]))
wing_obj = finish("Aero_Rear_Wing", bm_w, col_aero, "Mat_Chromatic_Paint", mirror=True, subsurf=2)
sol_w = wing_obj.modifiers.new("Solidify", 'SOLIDIFY')
sol_w.thickness = 0.022
sol_w.offset = -1.0

# Twin sculpted matte-black spoiler support struts
add_box("Aero_Rear_Wing_Strut", (0.048, 0.145, 0.105), (0.395, 1.975, 0.855), (0.20, 0.0, 0.0), col_aero, "Mat_Gloss_Black", mirror=True, bevel=0.008, subsurf=1)

# Glowing red third brake light strip tucked right under wing trailing lip (clearly visible in REAR ref!)
add_box("Light_Third_Brake_Strip", (0.56, 0.022, 0.014), (0.0, 2.125, 0.922), (0, 0, 0), col_lights, "Mat_LED_Red", bevel=0.003, subsurf=1)

# ---------------------------------------------------------------------------
# 6. REAR FASCIA: Full-Width Taillight Lightbar + PORSCHE Script + Diffuser + Exhausts
# ---------------------------------------------------------------------------
# Recessed glossy-black full-width taillight channel wrapping slightly around corners
bm_tb = bmesh.new()
n_tx = 12
tb_rows = []
for k in range(n_tx):
    u = k / (n_tx - 1)
    x = u * 0.810
    y = 2.288 - 0.165 * (u ** 2.4)
    tb_rows.append((
        bm_tb.verts.new(Vector((x, y, 0.722))),
        bm_tb.verts.new(Vector((x, y, 0.772))),
    ))
for k in range(n_tx - 1):
    bm_tb.faces.new((tb_rows[k][0], tb_rows[k + 1][0], tb_rows[k + 1][1], tb_rows[k][1]))
tb_obj = finish("Light_Taillight_Housing", bm_tb, col_lights, "Mat_Gloss_Black", mirror=True, subsurf=1)
sol_tb = tb_obj.modifiers.new("Solidify", 'SOLIDIFY')
sol_tb.thickness = 0.028

# Continuous razor-sharp glowing RED 3D LED lightbar!
bm_lr = bmesh.new()
lr_rows = []
for k in range(n_tx):
    u = k / (n_tx - 1)
    x = u * 0.798
    y = 2.302 - 0.165 * (u ** 2.4)
    lr_rows.append((
        bm_lr.verts.new(Vector((x, y, 0.742))),
        bm_lr.verts.new(Vector((x, y, 0.760))),
    ))
for k in range(n_tx - 1):
    bm_lr.faces.new((lr_rows[k][0], lr_rows[k + 1][0], lr_rows[k + 1][1], lr_rows[k][1]))
lr_obj = finish("Light_Taillight_LED_Bar", bm_lr, col_lights, "Mat_LED_Red", mirror=True, subsurf=1)
sol_lr = lr_obj.modifiers.new("Solidify", 'SOLIDIFY')
sol_lr.thickness = 0.012

# Outer taillight dark wing accent fins & glowing red side strips
add_box("Light_Taillight_Outer_Red", (0.28, 0.026, 0.018), (0.640, 2.248, 0.730), (0, 0, 0.24), col_lights, "Mat_LED_Red", mirror=True, bevel=0.004, subsurf=1)

# 3D Chrome PORSCHE Lettering right inside the taillight channel!
font_curve = bpy.data.curves.new(type="FONT", name="Txt_PORSCHE")
font_curve.body = "P O R S C H E"
font_curve.size = 0.036
font_curve.extrude = 0.006
font_curve.align_x = 'CENTER'
font_curve.align_y = 'CENTER'
txt_obj = bpy.data.objects.new("Panel_Badge_PORSCHE", font_curve)
txt_obj.location = (0.0, 2.310, 0.736)
txt_obj.rotation_euler = (math.pi / 2.0, 0.0, math.pi)
txt_obj.data.materials.append(get_mat("Mat_Chrome", (0.92, 0.94, 0.96, 1.0), metallic=1.0, roughness=0.06))
col_panels.objects.link(txt_obj)

# License plate recess + dark "911 Turbo S" plate
add_box("Aero_Rear_Plate_Frame", (0.48, 0.030, 0.135), (0.0, 2.285, 0.525), (-0.08, 0, 0), col_aero, "Mat_Gloss_Black", bevel=0.012, subsurf=1)
pl_curve = bpy.data.curves.new(type="FONT", name="Txt_TurboS")
pl_curve.body = "911 Turbo S"
pl_curve.size = 0.042
pl_curve.extrude = 0.004
pl_curve.align_x = 'CENTER'
pl_curve.align_y = 'CENTER'
pl_obj = bpy.data.objects.new("Panel_Plate_Text", pl_curve)
pl_obj.location = (0.0, 2.306, 0.526)
pl_obj.rotation_euler = (math.pi / 2.0 - 0.08, 0.0, math.pi)
pl_obj.data.materials.append(get_mat("Mat_Brushed_Alum", (0.85, 0.87, 0.90, 1.0), metallic=0.95, roughness=0.22))
col_panels.objects.link(pl_obj)

# Rear Bumper Vertical Side Vents (left & right corners!)
add_box("Aero_Rear_Side_Vent", (0.145, 0.055, 0.195), (0.765, 2.165, 0.415), (0, 0, 0.36), col_aero, "Mat_Gloss_Black", mirror=True, bevel=0.010, subsurf=1)
add_box("Aero_Rear_Side_Vent_Reflector", (0.125, 0.016, 0.014), (0.760, 2.192, 0.478), (0, 0, 0.36), col_lights, "Mat_LED_Red", mirror=True, bevel=0.003, subsurf=1)

# Sculpted Wide Matte-Black Rear Diffuser + Vertical Aero Fins
add_box("Aero_Rear_Diffuser", (1.28, 0.16, 0.215), (0.0, 2.238, 0.310), (0.16, 0, 0), col_aero, "Mat_Carbon_Fiber", bevel=0.018, subsurf=1)
for fx in (0.14, 0.28):
    add_box(f"Aero_Diffuser_Fin_{int(fx*100)}", (0.022, 0.16, 0.115), (fx, 2.280, 0.268), (0.12, 0, 0), col_aero, "Mat_Gloss_Black", mirror=True, bevel=0.004, subsurf=1)

# Twin Large Oval Dark-Chrome Turbo S Exhaust Tips (with real hollow inner walls!)
for sx in (-1.0, 1.0):
    bm_ex = bmesh.new()
    segs = 32
    rx, rz = 0.088, 0.058
    d_front, d_back = 2.325, 2.200
    r_outer_f, r_inner_f, r_outer_b, r_inner_b = [], [], [], []
    for k in range(segs):
        ang = (k / segs) * 2.0 * math.pi
        ca, sa = math.cos(ang), math.sin(ang)
        cx_e = sx * 0.445
        cz_e = 0.338
        r_outer_f.append(bm_ex.verts.new(Vector((cx_e + rx * ca, d_front, cz_e + rz * sa))))
        r_inner_f.append(bm_ex.verts.new(Vector((cx_e + rx * 0.86 * ca, d_front, cz_e + rz * 0.84 * sa))))
        r_outer_b.append(bm_ex.verts.new(Vector((cx_e + rx * ca, d_back, cz_e + rz * sa))))
        r_inner_b.append(bm_ex.verts.new(Vector((cx_e + rx * 0.86 * ca, d_back, cz_e + rz * 0.84 * sa))))
    for k in range(segs):
        kn = (k + 1) % segs
        bm_ex.faces.new((r_outer_b[k], r_outer_f[k], r_outer_f[kn], r_outer_b[kn]))
        bm_ex.faces.new((r_outer_f[k], r_inner_f[k], r_inner_f[kn], r_outer_f[kn]))
        bm_ex.faces.new((r_inner_f[k], r_inner_b[k], r_inner_b[kn], r_inner_f[kn]))
    finish(f"Aero_Exhaust_Tip_{'R' if sx>0 else 'L'}", bm_ex, col_aero, "Mat_Dark_Chrome", subsurf=1)

# ---------------------------------------------------------------------------
# 7. Crisp Subtle Panel Seam Grooves (Hood, Doors, Rear Bumper Shutlines)
# ---------------------------------------------------------------------------
def add_seam_tube(name, pts, radius=0.0032):
    crv = bpy.data.curves.new(name, type='CURVE')
    crv.dimensions = '3D'
    crv.bevel_depth = radius
    crv.bevel_resolution = 2
    spl = crv.splines.new('POLY')
    spl.points.add(len(pts) - 1)
    for idx, p in enumerate(pts):
        spl.points[idx].co = (p[0], p[1], p[2], 1.0)
    obj = bpy.data.objects.new(name, crv)
    obj.data.materials.append(get_mat("Mat_Panel_Seam", (0.015, 0.015, 0.018, 1.0), metallic=0.0, roughness=0.8))
    mir = obj.modifiers.new("Mirror", 'MIRROR')
    mir.use_axis[0] = True
    col_panels.objects.link(obj)
    return obj

# Front hood shutline curving cleanly between headlights & cowl
add_seam_tube("Seam_Hood_Side", [
    (0.49, -1.96, 0.625),
    (0.50, -1.72, 0.692),
    (0.52, -1.42, 0.742),
    (0.55, -1.12, 0.785),
    (0.60, -0.84, 0.822),
])
add_seam_tube("Seam_Hood_Front", [
    (0.0, -2.01, 0.605),
    (0.24, -1.995, 0.612),
    (0.49, -1.96, 0.625),
])
# Front door leading & trailing shutlines
add_seam_tube("Seam_Door_Front", [
    (0.805, -0.76, 0.812),
    (0.880, -0.78, 0.620),
    (0.885, -0.80, 0.390),
    (0.840, -0.81, 0.165),
])
add_seam_tube("Seam_Door_Rear", [
    (0.820, 0.56, 0.888),
    (0.900, 0.58, 0.660),
    (0.892, 0.56, 0.410),
    (0.840, 0.54, 0.165),
])

ckpt_path = os.path.join(CKPT, "04_panels_aero_lights.blend")
bpy.ops.wm.save_as_mainfile(filepath=ckpt_path)

result = {
    "saved": ckpt_path,
    "panels": len(col_panels.objects),
    "aero": len(col_aero.objects),
    "lights": len(col_lights.objects),
}
