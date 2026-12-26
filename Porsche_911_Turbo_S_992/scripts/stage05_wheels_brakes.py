import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix

PROJ = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992"
CKPT = os.path.join(PROJ, "checkpoints")

scene = bpy.context.scene
col_w = bpy.data.collections["Wheels_Brakes"]
for o in list(col_w.objects):
    bpy.data.objects.remove(o, do_unlink=True)

# Helper: link object into Wheels_Brakes
def finish_obj(name, bm, mat_name=None, smooth=True, subsurf=0):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    col_w.objects.link(obj)
    if mat_name:
        mat = bpy.data.materials.get(mat_name)
        if mat is None:
            mat = bpy.data.materials.new(mat_name)
            mat.use_nodes = True
        obj.data.materials.append(mat)
    if subsurf > 0:
        s = obj.modifiers.new("Subsurf", 'SUBSURF')
        s.levels = subsurf
        s.render_levels = subsurf
    return obj


def build_wheel_assembly(prefix, center_x, center_y, center_z, outer_r, rim_r, width, is_right, is_front):
    sign = 1.0 if is_right else -1.0
    hw = width * 0.5
    segs = 64

    # 1. Realistic Low-Profile Curved Tire with 4 Circumferential Tread Grooves!
    bm_t = bmesh.new()
    # Cross-section in (local_x, radius) plane around hub center
    # Outer face = +sign * hw
    g1, g2, g3, g4 = -0.34, -0.11, 0.11, 0.34  # normalized groove positions across tread
    gd = 0.0085  # groove depth
    gw = 0.028   # groove half-width
    def tread_r(u):
        # u in [-1, 1] across tread contact patch width
        base = outer_r - 0.004 * (u ** 4)
        for gc in (g1, g2, g3, g4):
            if abs(u - gc) < gw:
                return base - gd
        return base

    # Build profile points: inner bead -> inner sidewall -> tread -> outer sidewall -> outer rim-protector bead
    prof = [
        (-hw * 0.90, rim_r - 0.008),
        (-hw * 0.95, rim_r + 0.014),
        (-hw * 1.02, rim_r + (outer_r - rim_r) * 0.45),
        (-hw * 0.98, rim_r + (outer_r - rim_r) * 0.80),
        (-hw * 0.88, outer_r - 0.010),
    ]
    # Sample tread densely so grooves stay razor crisp!
    tread_us = [-1.0]
    for gc in (g1, g2, g3, g4):
        tread_us += [gc - gw - 0.01, gc - gw, gc - gw * 0.4, gc + gw * 0.4, gc + gw, gc + gw + 0.01]
    tread_us.append(1.0)
    for u in sorted(tread_us):
        prof.append((u * hw * 0.86, tread_r(u)))
    prof += [
        ( hw * 0.88, outer_r - 0.010),
        ( hw * 0.98, rim_r + (outer_r - rim_r) * 0.80),
        ( hw * 1.03, rim_r + (outer_r - rim_r) * 0.45),
        ( hw * 0.99, rim_r + 0.014),  # rim protector bulge
        ( hw * 0.92, rim_r - 0.008),
    ]

    rings = []
    for s in range(segs):
        ang = (s / segs) * 2.0 * math.pi
        cy, cz = math.cos(ang), math.sin(ang)
        ring = []
        for lx, rr in prof:
            wx = center_x + sign * lx
            wy = center_y + rr * cy
            wz = center_z + rr * cz
            ring.append(bm_t.verts.new(Vector((wx, wy, wz))))
        rings.append(ring)

    n_p = len(prof)
    for s in range(segs):
        sn = (s + 1) % segs
        for p in range(n_p - 1):
            bm_t.faces.new((rings[s][p], rings[sn][p], rings[sn][p + 1], rings[s][p + 1]))
    finish_obj(f"{prefix}_Tire", bm_t, "Mat_Tire_Rubber", smooth=True, subsurf=0)

    # 2. Stepped Deep Gloss-Black Forged Alloy Barrel
    bm_b = bmesh.new()
    b_prof = [
        (-hw * 0.90, rim_r - 0.002),
        (-hw * 0.88, rim_r - 0.014),
        (-hw * 0.25, rim_r - 0.022),
        ( hw * 0.55, rim_r - 0.016),
        ( hw * 0.84, rim_r - 0.005),
        ( hw * 0.90, rim_r + 0.005),
        ( hw * 0.92, rim_r - 0.004),
        ( hw * 0.88, rim_r - 0.018),
        ( hw * 0.50, rim_r - 0.030),
        (-hw * 0.88, rim_r - 0.028),
    ]
    brings = []
    for s in range(segs):
        ang = (s / segs) * 2.0 * math.pi
        cy, cz = math.cos(ang), math.sin(ang)
        brings.append([bm_b.verts.new(Vector((center_x + sign * lx, center_y + rr * cy, center_z + rr * cz))) for lx, rr in b_prof])
    for s in range(segs):
        sn = (s + 1) % segs
        for p in range(len(b_prof)):
            pn = (p + 1) % len(b_prof)
            bm_b.faces.new((brings[s][p], brings[sn][p], brings[sn][pn], brings[s][pn]))
    finish_obj(f"{prefix}_Rim_Barrel", bm_b, "Mat_Wheel_GlossBlack", smooth=True, subsurf=0)

    # 3. Thin Machined Silver Rim Lip Accent Ring
    bm_lip = bmesh.new()
    lip_prof = [
        (hw * 0.87, rim_r + 0.001),
        (hw * 0.91, rim_r + 0.006),
        (hw * 0.91, rim_r - 0.001),
        (hw * 0.87, rim_r - 0.005),
    ]
    lrings = []
    for s in range(segs):
        ang = (s / segs) * 2.0 * math.pi
        cy, cz = math.cos(ang), math.sin(ang)
        lrings.append([bm_lip.verts.new(Vector((center_x + sign * lx, center_y + rr * cy, center_z + rr * cz))) for lx, rr in lip_prof])
    for s in range(segs):
        sn = (s + 1) % segs
        for p in range(4):
            pn = (p + 1) % 4
            bm_lip.faces.new((lrings[s][p], lrings[sn][p], lrings[sn][pn], lrings[s][pn]))
    finish_obj(f"{prefix}_Rim_Lip", bm_lip, "Mat_Brushed_Alum", smooth=True, subsurf=0)

    # 4. Signature 10-Spoke Twin-Y Turbo S Forged Spokes (deep concave!)
    bm_sp = bmesh.new()
    n_pairs = 5
    hub_r = 0.068
    hub_x = hw * 0.56   # deeper concave offset for rear!
    if not is_front:
        hub_x = hw * 0.48
    outer_x = hw * 0.83
    for k in range(n_pairs):
        base_ang = (k / n_pairs) * 2.0 * math.pi
        for side_s in (-1.0, 1.0):
            # Each Y-pair starts close at the center-lock hub and splits gracefully outward!
            ang_in = base_ang + side_s * 0.085
            ang_mid = base_ang + side_s * 0.145
            ang_out = base_ang + side_s * 0.255
            spoke_pts = [
                (hub_r * 0.92, ang_in, hub_x, 0.011, 0.013),
                (hub_r + (rim_r - hub_r) * 0.32, ang_mid, hub_x + (outer_x - hub_x) * 0.38, 0.0095, 0.012),
                (hub_r + (rim_r - hub_r) * 0.72, ang_mid + side_s * 0.065, hub_x + (outer_x - hub_x) * 0.80, 0.0085, 0.010),
                (rim_r - 0.010, ang_out, outer_x, 0.008, 0.009),
            ]
            # Build chamfered hexagonal cross-section lofted along each spoke!
            sp_rings = []
            for rr, ang, lx, tw, td in spoke_pts:
                ca, sa = math.cos(ang), math.sin(ang)
                rad_v = Vector((0.0, ca, sa))
                tan_v = Vector((0.0, -sa, ca))
                ax_v = Vector((sign, 0.0, 0.0))
                p_c = Vector((center_x + sign * lx, center_y + rr * ca, center_z + rr * sa))
                ring = [
                    bm_sp.verts.new(p_c + tan_v * tw + ax_v * td),
                    bm_sp.verts.new(p_c - tan_v * tw + ax_v * td),
                    bm_sp.verts.new(p_c - tan_v * (tw * 0.75) - ax_v * td),
                    bm_sp.verts.new(p_c + tan_v * (tw * 0.75) - ax_v * td),
                ]
                sp_rings.append(ring)
            for j in range(len(sp_rings) - 1):
                for r in range(4):
                    rn = (r + 1) % 4
                    bm_sp.faces.new((sp_rings[j][r], sp_rings[j][rn], sp_rings[j + 1][rn], sp_rings[j + 1][r]))
    finish_obj(f"{prefix}_Spokes", bm_sp, "Mat_Wheel_GlossBlack", smooth=True, subsurf=1)

    # 5. Recessed Hub + Gold/Black Center-Lock Nut + Crest Cap!
    bm_hub = bmesh.new()
    bmesh.ops.create_cone(
        bm_hub, cap_ends=True, cap_tris=False, segments=32,
        radius1=0.072, radius2=0.068, depth=0.048,
        matrix=Matrix.Translation((center_x + sign * (hub_x - 0.015), center_y, center_z)) @ Matrix.Rotation(math.pi / 2.0, 4, 'Y')
    )
    finish_obj(f"{prefix}_Hub", bm_hub, "Mat_Wheel_GlossBlack", smooth=True)

    bm_cl = bmesh.new()
    bmesh.ops.create_cone(
        bm_cl, cap_ends=True, cap_tris=False, segments=12,
        radius1=0.046, radius2=0.040, depth=0.030,
        matrix=Matrix.Translation((center_x + sign * (hub_x + 0.018), center_y, center_z)) @ Matrix.Rotation(math.pi / 2.0, 4, 'Y')
    )
    finish_obj(f"{prefix}_CenterLock", bm_cl, "Mat_Brake_Yellow", smooth=False)

    bm_cap = bmesh.new()
    bmesh.ops.create_cone(
        bm_cap, cap_ends=True, cap_tris=False, segments=24,
        radius1=0.024, radius2=0.022, depth=0.012,
        matrix=Matrix.Translation((center_x + sign * (hub_x + 0.032), center_y, center_z)) @ Matrix.Rotation(math.pi / 2.0, 4, 'Y')
    )
    finish_obj(f"{prefix}_CrestCap", bm_cap, "Mat_Porsche_Gold", smooth=True)

    # 6. Giant Cross-Drilled Carbon-Ceramic Brake Rotor
    rotor_r = 0.205 if is_front else 0.192
    rotor_x = center_x + sign * (hub_x - 0.070)
    bm_d = bmesh.new()
    bmesh.ops.create_cone(
        bm_d, cap_ends=True, cap_tris=False, segments=48,
        radius1=rotor_r, radius2=rotor_r, depth=0.030,
        matrix=Matrix.Translation((rotor_x, center_y, center_z)) @ Matrix.Rotation(math.pi / 2.0, 4, 'Y')
    )
    finish_obj(f"{prefix}_Brake_Disc", bm_d, "Mat_Brake_Disc", smooth=True)

    # 7. Signature Racing Yellow PCCB Multi-Piston Brake Caliper!
    # Mounted trailing side on front wheel, leading side on rear wheel (exact match to SIDE reference!)
    cal_bm = bmesh.new()
    cal_r_in = rotor_r * 0.62
    cal_r_out = rotor_r * 1.12
    arc_start = -0.58 if is_front else (math.pi - 0.50)
    arc_end   =  0.58 if is_front else (math.pi + 0.50)
    cal_segs = 10
    cal_hw = 0.044 if is_front else 0.036
    c_rings = []
    for k in range(cal_segs + 1):
        t = k / cal_segs
        ang = arc_start + t * (arc_end - arc_start)
        cy, cz = math.cos(ang), math.sin(ang)
        # Taper ends cleanly
        rad_pad = 0.008 * math.sin(t * math.pi)
        ring = [
            cal_bm.verts.new(Vector((rotor_x + sign * cal_hw, center_y + (cal_r_in) * cy, center_z + (cal_r_in) * cz))),
            cal_bm.verts.new(Vector((rotor_x + sign * cal_hw, center_y + (cal_r_out + rad_pad) * cy, center_z + (cal_r_out + rad_pad) * cz))),
            cal_bm.verts.new(Vector((rotor_x - sign * cal_hw, center_y + (cal_r_out + rad_pad) * cy, center_z + (cal_r_out + rad_pad) * cz))),
            cal_bm.verts.new(Vector((rotor_x - sign * cal_hw, center_y + (cal_r_in) * cy, center_z + (cal_r_in) * cz))),
        ]
        c_rings.append(ring)
    for k in range(cal_segs):
        for r in range(4):
            rn = (r + 1) % 4
            cal_bm.faces.new((c_rings[k][r], c_rings[k][rn], c_rings[k + 1][rn], c_rings[k + 1][r]))
    # Cap both ends
    cal_bm.faces.new(c_rings[0][::-1])
    cal_bm.faces.new(c_rings[-1])
    bmesh.ops.recalc_face_normals(cal_bm, faces=cal_bm.faces)
    finish_obj(f"{prefix}_Caliper", cal_bm, "Mat_Brake_Yellow", smooth=True, subsurf=2)

    # 8. Dark Wheel Well Arch Liner (blocks any see-through behind tires!)
    liner_bm = bmesh.new()
    arch_r = outer_r + 0.042
    l_segs = 22
    l_rings = []
    for k in range(l_segs + 1):
        ang = -0.10 + (k / l_segs) * (math.pi + 0.20)
        wy = center_y + arch_r * math.cos(ang)
        wz = max(0.12, center_z + arch_r * math.sin(ang))
        l_rings.append((
            liner_bm.verts.new(Vector((center_x + sign * (hw + 0.05), wy, wz))),
            liner_bm.verts.new(Vector((center_x - sign * (hw + 0.14), wy, wz))),
        ))
    for k in range(l_segs):
        liner_bm.faces.new((l_rings[k][0], l_rings[k][1], l_rings[k + 1][1], l_rings[k + 1][0]))
    bmesh.ops.recalc_face_normals(liner_bm, faces=liner_bm.faces)
    finish_obj(f"{prefix}_WheelWell_Liner", liner_bm, "Mat_Matte_Black_Plastic", smooth=True)


# Build all 4 exact staggered Turbo S wheels!
# Front 20" (255/35 ZR20) -> outer_r = 0.343 m, rim_r = 0.258 m, width = 0.265 m
build_wheel_assembly("Wheel_FL", -0.778, -1.255, 0.343, 0.343, 0.258, 0.265, is_right=False, is_front=True)
build_wheel_assembly("Wheel_FR",  0.778, -1.255, 0.343, 0.343, 0.258, 0.265, is_right=True,  is_front=True)

# Rear 21" (315/30 ZR21) -> outer_r = 0.360 m, rim_r = 0.275 m, width = 0.320 m
build_wheel_assembly("Wheel_RL", -0.752,  1.265, 0.360, 0.360, 0.275, 0.320, is_right=False, is_front=False)
build_wheel_assembly("Wheel_RR",  0.752,  1.265, 0.360, 0.360, 0.275, 0.320, is_right=True,  is_front=False)

ckpt_path = os.path.join(CKPT, "05_wheels_brakes.blend")
bpy.ops.wm.save_as_mainfile(filepath=ckpt_path)

result = {
    "saved": ckpt_path,
    "wheel_objects": len(col_w.objects),
}
