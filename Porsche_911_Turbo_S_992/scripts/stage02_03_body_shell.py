import bpy
import bmesh
import math
import os
from mathutils import Vector

PROJ = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992"
CKPT = os.path.join(PROJ, "checkpoints")

scene = bpy.context.scene
col_body = bpy.data.collections["Body_Shell"]
col_panels = bpy.data.collections["Body_Panels"]

for col in (col_body, col_panels):
    for o in list(col.objects):
        bpy.data.objects.remove(o, do_unlink=True)

# Ensure exact orthographic camera orientations
cam_side = bpy.data.objects.get("Cam_Ortho_Side")
if cam_side:
    cam_side.location = (8.0, 0.0, 1.303 * 0.5)
    cam_side.rotation_euler = (math.pi / 2.0, 0.0, math.pi / 2.0)

cam_top = bpy.data.objects.get("Cam_Ortho_Top")
if cam_top:
    cam_top.location = (0.0, 0.0, 8.0)
    cam_top.rotation_euler = (0.0, 0.0, -math.pi / 2.0)


def eval_spline(pts, x):
    if x <= pts[0][0]:
        return pts[0][1]
    if x >= pts[-1][0]:
        return pts[-1][1]
    n = len(pts)
    i = 0
    for k in range(n - 1):
        if pts[k][0] <= x <= pts[k + 1][0]:
            i = k
            break
    x0, y0 = pts[i]
    x1, y1 = pts[i + 1]
    dx = x1 - x0
    t = (x - x0) / dx if dx > 1e-8 else 0.0

    def sec(idx):
        return (pts[idx + 1][1] - pts[idx][1]) / max(1e-8, (pts[idx + 1][0] - pts[idx][0]))

    def tangent(idx):
        if idx == 0:
            return sec(0)
        if idx == n - 1:
            return sec(n - 2)
        s0, s1 = sec(idx - 1), sec(idx)
        if s0 * s1 <= 0.0:
            return 0.0
        return 0.5 * (s0 + s1)

    m0 = tangent(i) * dx
    m1 = tangent(i + 1) * dx
    t2 = t * t
    t3 = t2 * t
    return (2*t3 - 3*t2 + 1)*y0 + (t3 - 2*t2 + t)*m0 + (-2*t3 + 3*t2)*y1 + (t3 - t2)*m1


# ---------------------------------------------------------------------------
# Calibrated Porsche 911 Turbo S (992) Constants
# Aligned directly to the supplied 4-view reference sheet!
# Note: Visual wheel positions on the reference drawing sit at Y_FW=-1.255, Y_RW=+1.265
# (2.520 m vs printed 2.450 m callout — documented in calibration notes).
# ---------------------------------------------------------------------------
Y_MIN = -2.2675
Y_MAX =  2.2675
Y_FW = -1.255
Y_RW =  1.265
R_FW_ARCH = 0.376
R_RW_ARCH = 0.394
Z_FW_CENTER = 0.343
Z_RW_CENTER = 0.360

# Centerline roof/fastback curve (raised slightly in rear fastback to match Side reference!)
Z_CENTER_DECK = [
    (-2.2675, 0.360),
    (-2.230,  0.475),
    (-2.120,  0.555),
    (-1.920,  0.625),
    (-1.620,  0.692),
    (-1.280,  0.750),
    (-0.920,  0.805),
    (-0.780,  0.835),
    (-0.560,  0.972),
    (-0.320,  1.142),
    (-0.080,  1.266),
    ( 0.160,  1.303),  # roof peak: exact 1,303 mm!
    ( 0.440,  1.286),
    ( 0.740,  1.232),
    ( 1.060,  1.144),  # fuller fastback arc matching Side overlay!
    ( 1.380,  1.044),
    ( 1.660,  0.946),
    ( 1.900,  0.870),
    ( 2.100,  0.818),
    ( 2.210,  0.772),
    ( 2.2675, 0.560),
]

Z_HOOD_DECK = [
    (-2.2675, 0.382),
    (-2.235,  0.488),
    (-2.125,  0.556),
    (-1.920,  0.620),
    (-1.620,  0.684),
    (-1.280,  0.740),
    (-0.920,  0.795),
    (-0.740,  0.822),
    (-0.300,  0.838),
    ( 0.350,  0.858),
    ( 0.920,  0.888),
    ( 1.320,  0.916),
    ( 1.660,  0.892),
    ( 1.920,  0.848),
    ( 2.130,  0.806),
    ( 2.225,  0.768),
    ( 2.2675, 0.565),
]

Z_SHOULDER = [
    (-2.2675, 0.388),
    (-2.215,  0.495),
    (-2.075,  0.612),
    (-1.880,  0.720),
    (-1.620,  0.804),  # tall frog-eye fender crest!
    (-1.260,  0.822),
    (-0.900,  0.810),
    (-0.560,  0.820),
    (-0.100,  0.852),
    ( 0.420,  0.894),
    ( 0.880,  0.942),
    ( 1.240,  0.958),  # wide muscular rear Turbo haunch!
    ( 1.540,  0.924),
    ( 1.820,  0.868),
    ( 2.060,  0.818),
    ( 2.210,  0.766),
    ( 2.2675, 0.558),
]

# Outer body half-width (exact 1.852 m = 0.926 m half-width!)
W_MAX = [
    (-2.2675, 0.500),
    (-2.210,  0.680),
    (-2.095,  0.802),
    (-1.915,  0.876),
    (-1.675,  0.908),
    (-1.420,  0.916),
    (-1.255,  0.918),
    (-0.940,  0.900),
    (-0.660,  0.874),
    (-0.200,  0.870),
    ( 0.300,  0.882),
    ( 0.700,  0.910),
    ( 1.020,  0.925),
    ( 1.265,  0.926),  # max rear Turbo hip = 1,852 mm!
    ( 1.560,  0.916),
    ( 1.840,  0.894),
    ( 2.055,  0.850),
    ( 2.190,  0.778),
    ( 2.250,  0.678),
    ( 2.2675, 0.585),
]

W_SHOULDER = [
    (-2.2675, 0.425),
    (-2.210,  0.595),
    (-2.085,  0.720),
    (-1.900,  0.796),
    (-1.645,  0.828),
    (-1.380,  0.838),
    (-1.255,  0.838),
    (-0.930,  0.816),
    (-0.600,  0.790),
    (-0.100,  0.782),
    ( 0.400,  0.798),
    ( 0.800,  0.838),
    ( 1.120,  0.860),
    ( 1.420,  0.850),
    ( 1.700,  0.822),
    ( 1.980,  0.782),
    ( 2.160,  0.720),
    ( 2.240,  0.630),
    ( 2.2675, 0.545),
]

Z_BOTTOM = [
    (-2.2675, 0.138),
    (-2.120,  0.130),
    (-1.850,  0.130),
    (-1.550,  0.133),
    (-0.820,  0.132),
    ( 0.000,  0.130),
    ( 0.800,  0.136),
    ( 1.680,  0.165),
    ( 2.040,  0.195),
    ( 2.205,  0.228),
    ( 2.2675, 0.242),
]


def make_auto_obj(name, bm, col, subsurf_lvl=2, use_mirror=True):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    if use_mirror:
        mir = obj.modifiers.new("Mirror", 'MIRROR')
        mir.use_axis[0] = True
        mir.use_axis[1] = False
        mir.use_axis[2] = False
        mir.use_clip = True
        mir.use_mirror_merge = True
        mir.merge_threshold = 0.003
    if subsurf_lvl > 0:
        sub = obj.modifiers.new("Subsurf", 'SUBSURF')
        sub.levels = subsurf_lvl
        sub.render_levels = subsurf_lvl
    return obj


# ---------------------------------------------------------------------------
# 1. Class-A Lower Body Shell (extra bumper corner rounding loops!)
# ---------------------------------------------------------------------------
def build_lower_body_shell():
    bm = bmesh.new()

    ys = []
    for k in range(11): ys.append(-2.2675 + (k / 11.0) * 0.6175)
    for k in range(18): ys.append(-1.650  + (k / 18.0) * 0.790)
    for k in range(14): ys.append(-0.860  + (k / 14.0) * 1.710)
    for k in range(18): ys.append( 0.850  + (k / 18.0) * 0.820)
    for k in range(12): ys.append( 1.670  + (k / 11.0) * 0.5975)

    n_u = len(ys)
    n_v = 17

    def y_wrap(y_base, t_frac):
        t2 = t_frac * t_frac
        if y_base < -1.78:
            f = (-1.78 - y_base) / (abs(Y_MIN) - 1.78)
            return 0.160 * (f ** 1.40) * t2
        elif y_base > 1.80:
            f = (y_base - 1.80) / (Y_MAX - 1.80)
            return -0.125 * (f ** 1.40) * t2
        return 0.0

    def sample_point(y_base, j):
        w_max = eval_spline(W_MAX, y_base)
        w_sh  = eval_spline(W_SHOULDER, y_base)
        z_cen = eval_spline(Z_HOOD_DECK, y_base)
        z_sh  = eval_spline(Z_SHOULDER, y_base)
        z_bot = eval_spline(Z_BOTTOM, y_base)

        if j <= 7:
            t = j / 7.0
            x = w_sh * t

            # Tall rounded Porsche 911 frog-eye front fender ridges
            fender_bump = 0.0
            if y_base < -0.52:
                fy = math.exp(-((y_base + 1.56) / 0.48) ** 2)
                ridge = math.sin(min(1.0, max(0.0, (t - 0.34) / 0.66)) * math.pi) ** 1.25
                fender_bump = 0.095 * fy * ridge

            hood_crown = 0.014 * (1.0 - t * t) if (-2.18 < y_base < -0.80) else 0.0

            rear_bump = 0.0
            if y_base > 0.48:
                ry = math.exp(-((y_base - 1.24) / 0.56) ** 2)
                rear_bump = 0.044 * ry * (math.sin(min(1.0, max(0.0, (t - 0.22) / 0.78)) * math.pi) ** 1.2)

            blend = t ** 1.75
            z = z_cen * (1.0 - blend) + z_sh * blend + fender_bump + rear_bump + hood_crown
            y = y_base + y_wrap(y_base, t)
            return Vector((x, y, z))
        else:
            s = (j - 7) / 9.0
            bulge = math.sin(s * math.pi * 0.78)
            door_tuck = 0.0
            if -0.86 < y_base < 0.86:
                dy = math.sin(((y_base + 0.86) / 1.72) * math.pi)
                if 0.52 < s < 0.90:
                    door_tuck = -0.026 * dy * math.sin(((s - 0.52) / 0.38) * math.pi)

            flare = 0.0
            df, dr = abs(y_base - Y_FW), abs(y_base - Y_RW)
            if df < R_FW_ARCH + 0.14 and s > 0.20:
                flare = max(flare, 0.016 * math.exp(-(df / 0.28) ** 2) * math.sin(min(1.0, (s - 0.20) / 0.80) * math.pi))
            if dr < R_RW_ARCH + 0.16 and s > 0.18:
                flare = max(flare, 0.020 * math.exp(-(dr / 0.30) ** 2) * math.sin(min(1.0, (s - 0.18) / 0.82) * math.pi))

            tuck_amt = 0.028 if (y_base < -1.80 or y_base > 1.80) else 0.068
            tuck_bot = -tuck_amt * (s ** 2.6)
            x = max(0.01, w_sh + (w_max - w_sh) * bulge + door_tuck + flare + tuck_bot)
            z = z_bot + (z_sh - z_bot) * (1.0 - (s ** 1.05))
            y = y_base + y_wrap(y_base, 1.0)

            for y_ax, z_ax, r_arch in ((Y_FW, Z_FW_CENTER, R_FW_ARCH), (Y_RW, Z_RW_CENTER, R_RW_ARCH)):
                dy_ax = y - y_ax
                if abs(dy_ax) < r_arch:
                    z_rim = z_ax + math.sqrt(max(0.0, r_arch * r_arch - dy_ax * dy_ax))
                    if z < z_rim:
                        z = z_rim
            return Vector((x, y, z))

    grid = [[bm.verts.new(sample_point(ys[i], j)) for j in range(n_v)] for i in range(n_u)]
    for i in range(n_u - 1):
        for j in range(n_v - 1):
            bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))

    # Smooth rounded front bumper face (shares corner edge seamlessly with grid[0][7..16])
    n_fx = 9
    n_fz = 10
    f_grid = []
    for rz in range(n_fz):
        edge_v = grid[0][7 + rz]
        s = rz / (n_fz - 1)
        z_cen = grid[0][0].co.z * (1.0 - s) + 0.138 * s
        # Slight aggressive lower lip & nose crest contour
        y_cen = Y_MIN - 0.016 * math.sin(s * math.pi * 0.92)
        row = []
        for cx in range(n_fx):
            u = cx / (n_fx - 1)
            if cx == n_fx - 1:
                row.append(edge_v)
            else:
                x = edge_v.co.x * math.sin(u * math.pi * 0.5)
                y = y_cen + (edge_v.co.y - y_cen) * (1.0 - math.cos(u * math.pi * 0.5))
                z = z_cen + (edge_v.co.z - z_cen) * (u ** 1.5)
                row.append(bm.verts.new(Vector((x, y, z))))
        f_grid.append(row)

    for rz in range(n_fz - 1):
        for cx in range(n_fx - 1):
            bm.faces.new((f_grid[rz][cx], f_grid[rz + 1][cx], f_grid[rz + 1][cx + 1], f_grid[rz][cx + 1]))

    for cx in range(7):
        bm.faces.new((grid[0][cx], f_grid[0][cx], f_grid[0][cx + 1], grid[0][cx + 1]))

    # Smooth rounded rear bumper face
    r_grid = []
    for rz in range(n_fz):
        edge_v = grid[-1][7 + rz]
        s = rz / (n_fz - 1)
        z_cen = grid[-1][0].co.z * (1.0 - s) + 0.242 * s
        y_cen = Y_MAX + 0.014 * math.sin(s * math.pi * 0.85)
        row = []
        for cx in range(n_fx):
            u = cx / (n_fx - 1)
            if cx == n_fx - 1:
                row.append(edge_v)
            else:
                x = edge_v.co.x * math.sin(u * math.pi * 0.5)
                y = y_cen + (edge_v.co.y - y_cen) * (1.0 - math.cos(u * math.pi * 0.5))
                z = z_cen + (edge_v.co.z - z_cen) * (u ** 1.5)
                row.append(bm.verts.new(Vector((x, y, z))))
        r_grid.append(row)

    for rz in range(n_fz - 1):
        for cx in range(n_fx - 1):
            bm.faces.new((r_grid[rz][cx], r_grid[rz][cx + 1], r_grid[rz + 1][cx + 1], r_grid[rz + 1][cx]))

    for cx in range(7):
        bm.faces.new((grid[-1][cx], grid[-1][cx + 1], r_grid[0][cx + 1], r_grid[0][cx]))

    # Rolled inward wheel-arch & rocker lip thickness
    lip1, lip2 = [], []
    for i in range(n_u):
        p = grid[i][-1].co
        in_arch = (abs(p.y - Y_FW) < R_FW_ARCH + 0.014) or (abs(p.y - Y_RW) < R_RW_ARCH + 0.014)
        dx1 = -0.022 if in_arch else -0.028
        dx2 = -0.098 if in_arch else -0.115
        dz1 =  0.008 if in_arch else -0.006
        dz2 =  0.016 if in_arch else -0.008
        lip1.append(bm.verts.new(Vector((max(0.01, p.x + dx1), p.y, p.z + dz1))))
        lip2.append(bm.verts.new(Vector((max(0.01, p.x + dx2), p.y, p.z + dz2))))

    for i in range(n_u - 1):
        bm.faces.new((grid[i][-1], lip1[i], lip1[i + 1], grid[i + 1][-1]))
        bm.faces.new((lip1[i], lip2[i], lip2[i + 1], lip1[i + 1]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return make_auto_obj("Body_Main_Lower", bm, col_body, subsurf_lvl=2, use_mirror=True)


# ---------------------------------------------------------------------------
# 2. Silky Fastback Roof, Curved A-Pillar & Seamless C-Pillar Haunch
#    Open window frame — no roof-corner wing artifact!
# ---------------------------------------------------------------------------
def build_roof_and_pillars():
    # (A) Roof skin panel (stops crisply at windshield header & rear glass header!)
    bm_roof = bmesh.new()
    y_roof = [-0.14, 0.00, 0.16, 0.34, 0.54, 0.74, 0.92]
    W_ROOF = [
        (-0.14, 0.495),
        ( 0.16, 0.492),
        ( 0.54, 0.484),
        ( 0.92, 0.466),
    ]
    n_t = 7
    rg = []
    for y in y_roof:
        zc = eval_spline(Z_CENTER_DECK, y)
        wr = eval_spline(W_ROOF, y)
        zd = 0.042
        row = []
        for j in range(n_t):
            t = j / (n_t - 1)
            x = wr * t
            z = zc - zd * (t ** 2.1)
            # Gentle curved front windshield header
            y_adj = y + (0.045 * (t ** 2.0) if y < 0.05 else 0.0)
            row.append(bm_roof.verts.new(Vector((x, y_adj, z))))
        rg.append(row)
    for i in range(len(y_roof) - 1):
        for j in range(n_t - 1):
            bm_roof.faces.new((rg[i][j], rg[i][j + 1], rg[i + 1][j + 1], rg[i + 1][j]))
    bmesh.ops.recalc_face_normals(bm_roof, faces=bm_roof.faces)
    obj_roof = make_auto_obj("Body_Roof_Panel", bm_roof, col_body, subsurf_lvl=2, use_mirror=True)
    sol = obj_roof.modifiers.new("Solidify", 'SOLIDIFY')
    sol.thickness = 0.014
    sol.offset = 1.0

    # (B) Continuous smooth rounded tubular A-pillar -> Cantrail -> Sweeping C-pillar haunch!
    bm_p = bmesh.new()
    # Spine points along the outer greenhouse arch (exact 992 teardrop curve!)
    spine = [
        # (center_pos, half_w_tangent, half_h_thickness)
        (Vector((0.720, -0.710, 0.805)), 0.040, 0.028),
        (Vector((0.675, -0.575, 0.920)), 0.036, 0.026),
        (Vector((0.618, -0.415, 1.062)), 0.032, 0.024),
        (Vector((0.556, -0.245, 1.182)), 0.030, 0.024),
        (Vector((0.510, -0.095, 1.236)), 0.030, 0.024),  # windshield header corner
        (Vector((0.504,  0.120, 1.258)), 0.028, 0.024),  # roof peak arch
        (Vector((0.498,  0.360, 1.246)), 0.030, 0.024),
        (Vector((0.490,  0.600, 1.210)), 0.036, 0.026),
        (Vector((0.482,  0.840, 1.158)), 0.052, 0.030),  # transitions smoothly into wide C-pillar!
        (Vector((0.492,  1.060, 1.095)), 0.088, 0.032),
        (Vector((0.555,  1.260, 1.028)), 0.135, 0.034),
        (Vector((0.635,  1.450, 0.962)), 0.160, 0.034),
        (Vector((0.695,  1.620, 0.900)), 0.155, 0.032),
        (Vector((0.720,  1.760, 0.855)), 0.135, 0.026),  # blends cleanly down into rear deck haunch!
    ]
    n_ring = 8
    rings = []
    for k, (pt, hw, hh) in enumerate(spine):
        ring = []
        # Orient cross-section slightly tilted inward to match 911 tumblehome
        for r in range(n_ring):
            ang = (r / n_ring) * 2.0 * math.pi
            dx = hw * math.cos(ang)
            dz = hh * math.sin(ang)
            # Slight downward & outward roll on the C-pillar so it hugs the rear fender!
            if k >= 9:
                tilt = 0.55
                dx_t = dx * math.cos(tilt) + dz * math.sin(tilt)
                dz_t = -dx * math.sin(tilt) + dz * math.cos(tilt)
                ring.append(bm_p.verts.new(Vector((pt.x + dx_t, pt.y, pt.z + dz_t))))
            else:
                ring.append(bm_p.verts.new(Vector((pt.x + dx * 0.85, pt.y, pt.z + dz))))
        rings.append(ring)

    for k in range(len(rings) - 1):
        for r in range(n_ring):
            rn = (r + 1) % n_ring
            bm_p.faces.new((rings[k][r], rings[k][rn], rings[k + 1][rn], rings[k + 1][r]))

    bmesh.ops.recalc_face_normals(bm_p, faces=bm_p.faces)
    obj_pillars = make_auto_obj("Body_Pillars_Arch", bm_p, col_body, subsurf_lvl=2, use_mirror=True)

    # (C) Rear fastback filler collar between C-pillars & engine decklid (z-tucked cleanly!)
    bm_rf = bmesh.new()
    y_rf = [1.56, 1.66, 1.76, 1.86]
    rf_g = []
    for y in y_rf:
        zc = eval_spline(Z_CENTER_DECK, y)
        w = 0.52 - 0.04 * (y - 1.56)
        row = [bm_rf.verts.new(Vector((w * (j / 5.0), y, zc - 0.018 * ((j / 5.0) ** 2)))) for j in range(6)]
        rf_g.append(row)
    for i in range(len(y_rf) - 1):
        for j in range(5):
            bm_rf.faces.new((rf_g[i][j], rf_g[i][j + 1], rf_g[i + 1][j + 1], rf_g[i + 1][j]))
    bmesh.ops.recalc_face_normals(bm_rf, faces=bm_rf.faces)
    obj_rf = make_auto_obj("Body_Rear_Deck_Collar", bm_rf, col_body, subsurf_lvl=2, use_mirror=True)
    return obj_roof, obj_pillars, obj_rf


def build_underbody_floorpan():
    bm = bmesh.new()
    ys = [-2.22, -1.80, -1.25, -0.70, 0.00, 0.70, 1.25, 1.80, 2.22]
    rows = []
    for y in ys:
        w = max(0.32, eval_spline(W_MAX, y) - 0.14)
        z = eval_spline(Z_BOTTOM, y) + 0.012
        rows.append((bm.verts.new(Vector((0.0, y, z))), bm.verts.new(Vector((w, y, z)))))
    for i in range(len(rows) - 1):
        bm.faces.new((rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return make_auto_obj("Body_Floorpan", bm, col_body, subsurf_lvl=1, use_mirror=True)


lower = build_lower_body_shell()
roof, pillars, collar = build_roof_and_pillars()
floor = build_underbody_floorpan()

ckpt_path = os.path.join(CKPT, "02_03_body_shell.blend")
bpy.ops.wm.save_as_mainfile(filepath=ckpt_path)

result = {
    "saved": ckpt_path,
    "objects": [o.name for o in col_body.objects],
    "lower_bbox_y": [round(min(v[1] for v in lower.bound_box), 3), round(max(v[1] for v in lower.bound_box), 3)],
    "lower_bbox_x_half": round(max(abs(v[0]) for v in lower.bound_box), 3),
    "roof_bbox_z": [round(min(v[2] for v in roof.bound_box), 3), round(max(v[2] for v in roof.bound_box), 3)],
}
