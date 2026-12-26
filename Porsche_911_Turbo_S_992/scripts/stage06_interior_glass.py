import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix

PROJ = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992"
CKPT = os.path.join(PROJ, "checkpoints")

scene = bpy.context.scene
col_glass = bpy.data.collections["Glass"]
col_int   = bpy.data.collections["Interior"]

for col in (col_glass, col_int):
    for o in list(col.objects):
        bpy.data.objects.remove(o, do_unlink=True)

def get_mat(name, color=(0.08, 0.08, 0.09, 1.0), metallic=0.0, roughness=0.45):
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = color
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
    return m

def finish(name, bm, col, mat_name, mirror=True, subsurf=2, solidify=0.0):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    obj.data.materials.append(get_mat(mat_name))
    if mirror:
        mir = obj.modifiers.new("Mirror", 'MIRROR')
        mir.use_axis[0] = True
        mir.use_clip = True
        mir.use_mirror_merge = True
    if subsurf > 0:
        sub = obj.modifiers.new("Subsurf", 'SUBSURF')
        sub.levels = subsurf
        sub.render_levels = subsurf
    if solidify > 0.0:
        sol = obj.modifiers.new("Solidify", 'SOLIDIFY')
        sol.thickness = solidify
        sol.offset = 1.0
    return obj

# ---------------------------------------------------------------------------
# 1. Curved Automotive Glass (Windshield, Side Teardrop Windows, Rear Glass)
# ---------------------------------------------------------------------------
# (A) Front Windshield
bm_ws = bmesh.new()
ws_rows = [
    (-0.77, 0.680, 0.822),
    (-0.56, 0.625, 0.962),
    (-0.33, 0.568, 1.132),
    (-0.11, 0.515, 1.250),
]
wsg = []
for y, w, z in ws_rows:
    row = []
    for j in range(7):
        t = j / 6.0
        x = w * t
        ya = y + 0.115 * (t ** 1.9) * max(0.0, (-0.11 - y) / 0.66)
        za = z - 0.028 * (t ** 2.1)
        row.append(bm_ws.verts.new(Vector((x, ya, za))))
    wsg.append(row)
for i in range(len(ws_rows) - 1):
    for j in range(6):
        bm_ws.faces.new((wsg[i][j], wsg[i][j + 1], wsg[i + 1][j + 1], wsg[i + 1][j]))
finish("Glass_Windshield", bm_ws, col_glass, "Mat_Glass_Tinted", mirror=True, subsurf=2, solidify=0.008)

# (B) Rear Fastback Glass (sweeping down into engine decklid!)
bm_rg = bmesh.new()
rg_rows = [
    (0.88, 0.460, 1.196),
    (1.12, 0.456, 1.122),
    (1.36, 0.440, 1.038),
    (1.58, 0.415, 0.958),
]
rgg = []
for y, w, z in rg_rows:
    row = []
    for j in range(7):
        t = j / 6.0
        x = w * t
        ya = y - 0.032 * (t ** 2.0) * max(0.0, (y - 0.88) / 0.70)
        za = z - 0.026 * (t ** 2.0)
        row.append(bm_rg.verts.new(Vector((x, ya, za))))
    rgg.append(row)
for i in range(len(rg_rows) - 1):
    for j in range(6):
        bm_rg.faces.new((rgg[i][j], rgg[i][j + 1], rgg[i + 1][j + 1], rgg[i + 1][j]))
finish("Glass_Rear_Fastback", bm_rg, col_glass, "Mat_Glass_Tinted", mirror=True, subsurf=2, solidify=0.008)

# (C) Iconic Teardrop Side Windows (door glass + rear quarter glass seamlessly arched!)
bm_sw = bmesh.new()
sw_stations = [
    # (y, x_bot, z_bot, x_top, z_top)
    (-0.62, 0.768, 0.830, 0.675, 0.910),
    (-0.38, 0.768, 0.842, 0.608, 1.060),
    (-0.12, 0.765, 0.855, 0.542, 1.225),
    ( 0.14, 0.768, 0.872, 0.520, 1.246),
    ( 0.40, 0.775, 0.896, 0.515, 1.228),
    ( 0.64, 0.788, 0.922, 0.510, 1.186),
    ( 0.86, 0.798, 0.950, 0.516, 1.124),
    ( 1.04, 0.785, 0.976, 0.555, 1.052),
    ( 1.18, 0.742, 0.992, 0.630, 1.008),
]
sw_g = []
for y, xb, zb, xt, zt in sw_stations:
    row = []
    for k in range(5):
        t = k / 4.0
        # Slight convex automotive side-glass bow outward!
        bow = 0.024 * math.sin(t * math.pi)
        x = xb + (xt - xb) * t + bow
        z = zb + (zt - zb) * t
        row.append(bm_sw.verts.new(Vector((x, y, z))))
    sw_g.append(row)
for i in range(len(sw_stations) - 1):
    for k in range(4):
        bm_sw.faces.new((sw_g[i][k], sw_g[i][k + 1], sw_g[i + 1][k + 1], sw_g[i + 1][k]))
finish("Glass_Side_Teardrop", bm_sw, col_glass, "Mat_Glass_Tinted", mirror=True, subsurf=2, solidify=0.006)

# Slim Gloss-Black B-Pillar divider inside side window (exact match to Side reference!)
bm_bp = bmesh.new()
bmesh.ops.create_cube(bm_bp, size=1.0, matrix=Matrix.Translation((0.648, 0.250, 1.060)) @ Matrix.Rotation(0.58, 4, 'Y') @ Matrix.Rotation(0.18, 4, 'X') @ Matrix.Diagonal((0.022, 0.072, 0.42, 1.0)))
finish("Aero_Side_Window_BPillar", bm_bp, col_glass, "Mat_Gloss_Black", mirror=True, subsurf=0)

# ---------------------------------------------------------------------------
# 2. Dark Interior Cabin Tub, Sport Bucket Seats, Dashboard, Steering Wheel
#    Visible clearly through the front windshield & rear glass!
# ---------------------------------------------------------------------------
# Dark interior cockpit tub (blocks seeing straight through empty cabin!)
bm_tub = bmesh.new()
bmesh.ops.create_cube(bm_tub, size=1.0, matrix=Matrix.Translation((0.0, 0.28, 0.56)) @ Matrix.Diagonal((1.40, 1.98, 0.62, 1.0)))
finish("Interior_Cabin_Tub", bm_tub, col_int, "Mat_Interior_Plastic", mirror=False, subsurf=0)

# Sculpted Dashboard + iconic 911 Instrument Binnacle Cowl
bm_dash = bmesh.new()
bmesh.ops.create_cube(bm_dash, size=1.0, matrix=Matrix.Translation((0.0, -0.45, 0.77)) @ Matrix.Diagonal((1.34, 0.42, 0.16, 1.0)))
bmesh.ops.bevel(bm_dash, geom=list(bm_dash.edges), offset=0.032, segments=2, affect='EDGES', clamp_overlap=True)
finish("Interior_Dashboard", bm_dash, col_int, "Mat_Interior_Leather", mirror=False, subsurf=1)

# Center Console Tunnel
bm_cc = bmesh.new()
bmesh.ops.create_cube(bm_cc, size=1.0, matrix=Matrix.Translation((0.0, 0.05, 0.58)) @ Matrix.Diagonal((0.24, 0.92, 0.28, 1.0)))
bmesh.ops.bevel(bm_cc, geom=list(bm_cc.edges), offset=0.022, segments=2, affect='EDGES', clamp_overlap=True)
finish("Interior_Center_Console", bm_cc, col_int, "Mat_Interior_Plastic", mirror=False, subsurf=1)

# Pair of Sculpted Porsche Sport Bucket Seats with Headrests (exact silhouette visible in Front/Rear views!)
for sx in (-0.36, 0.36):
    # Seat cushion
    bm_sc = bmesh.new()
    bmesh.ops.create_cube(bm_sc, size=1.0, matrix=Matrix.Translation((sx, 0.04, 0.46)) @ Matrix.Diagonal((0.44, 0.50, 0.12, 1.0)))
    bmesh.ops.bevel(bm_sc, geom=list(bm_sc.edges), offset=0.030, segments=2, affect='EDGES', clamp_overlap=True)
    finish(f"Interior_Seat_Base_{'R' if sx>0 else 'L'}", bm_sc, col_int, "Mat_Interior_Leather", mirror=False, subsurf=1)
    # Seat backrest reclining gracefully at 18°
    bm_sb = bmesh.new()
    bmesh.ops.create_cube(bm_sb, size=1.0, matrix=Matrix.Translation((sx, 0.28, 0.78)) @ Matrix.Rotation(-0.30, 4, 'X') @ Matrix.Diagonal((0.42, 0.12, 0.62, 1.0)))
    bmesh.ops.bevel(bm_sb, geom=list(bm_sb.edges), offset=0.035, segments=2, affect='EDGES', clamp_overlap=True)
    finish(f"Interior_Seat_Back_{'R' if sx>0 else 'L'}", bm_sb, col_int, "Mat_Interior_Leather", mirror=False, subsurf=1)
    # Integral Sport Headrest (clearly silhouetted through windshield & rear glass!)
    bm_hr = bmesh.new()
    bmesh.ops.create_cube(bm_hr, size=1.0, matrix=Matrix.Translation((sx, 0.36, 1.07)) @ Matrix.Rotation(-0.24, 4, 'X') @ Matrix.Diagonal((0.20, 0.10, 0.20, 1.0)))
    bmesh.ops.bevel(bm_hr, geom=list(bm_hr.edges), offset=0.032, segments=2, affect='EDGES', clamp_overlap=True)
    finish(f"Interior_Seat_Headrest_{'R' if sx>0 else 'L'}", bm_hr, col_int, "Mat_Interior_Leather", mirror=False, subsurf=1)

# 3-Spoke Porsche GT Sport Steering Wheel (driver side: X = -0.36 m)
bm_swr = bmesh.new()
segs = 32
r_maj, r_min = 0.175, 0.017
for i in range(segs):
    a = (i / segs) * 2.0 * math.pi
    ca, sa = math.cos(a), math.sin(a)
    for j in range(10):
        b = (j / 10) * 2.0 * math.pi
        cb, sb = math.cos(b), math.sin(b)
        px = (r_maj + r_min * cb) * ca
        pz = (r_maj + r_min * cb) * sa
        py = r_min * sb
        bm_swr.verts.new(Vector((px, py, pz)))
bm_swr.verts.ensure_lookup_table()
for i in range(segs):
    in_ = (i + 1) % segs
    for j in range(10):
        jn = (j + 1) % 10
        bm_swr.faces.new((
            bm_swr.verts[i * 10 + j],
            bm_swr.verts[in_ * 10 + j],
            bm_swr.verts[in_ * 10 + jn],
            bm_swr.verts[i * 10 + jn],
        ))
bmesh.ops.transform(bm_swr, matrix=Matrix.Translation((-0.36, -0.22, 0.81)) @ Matrix.Rotation(0.32, 4, 'X'), verts=bm_swr.verts)
finish("Interior_Steering_Wheel", bm_swr, col_int, "Mat_Interior_Leather", mirror=False, subsurf=1)

# Interior Rear-View Mirror hanging from windshield top header!
bm_rvm = bmesh.new()
bmesh.ops.create_cube(bm_rvm, size=1.0, matrix=Matrix.Translation((0.0, -0.20, 1.155)) @ Matrix.Diagonal((0.18, 0.04, 0.055, 1.0)))
bmesh.ops.bevel(bm_rvm, geom=list(bm_rvm.edges), offset=0.008, segments=2, affect='EDGES', clamp_overlap=True)
finish("Interior_RearView_Mirror", bm_rvm, col_int, "Mat_Interior_Plastic", mirror=False, subsurf=0)

ckpt_path = os.path.join(CKPT, "06_interior_glass.blend")
bpy.ops.wm.save_as_mainfile(filepath=ckpt_path)

result = {
    "saved": ckpt_path,
    "glass_objects": len(col_glass.objects),
    "interior_objects": len(col_int.objects),
}
