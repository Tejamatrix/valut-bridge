import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix

PROJ = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992"
CKPT = os.path.join(PROJ, "checkpoints")

# ---------------------------------------------------------------------------
# 1. Fix B-Pillar divider (no longer poking through roof!)
# ---------------------------------------------------------------------------
bp = bpy.data.objects.get("Aero_Side_Window_BPillar")
if bp:
    bm = bmesh.new()
    # Clean slim slanted pillar right inside side window between door & quarter glass
    m = (
        Matrix.Translation((0.635, 0.255, 1.045))
        @ Matrix.Rotation(-0.56, 4, 'Y')   # tilt INWARD (-Y leans top toward centerline X=0!)
        @ Matrix.Rotation(-0.10, 4, 'X')
        @ Matrix.Diagonal((0.018, 0.068, 0.34, 1.0))
    )
    bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    bm.to_mesh(bp.data)
    bm.free()
    bp.data.update()

# ---------------------------------------------------------------------------
# 2. Tuck all 4 Wheel-Well Liners STRICTLY INSIDE the outer fender body!
# ---------------------------------------------------------------------------
for name, is_right, outer_x_lim, cy, cz, arch_r in [
    ("Wheel_FL_WheelWell_Liner", False, -0.855, -1.255, 0.343, 0.368),
    ("Wheel_FR_WheelWell_Liner", True,   0.855, -1.255, 0.343, 0.368),
    ("Wheel_RL_WheelWell_Liner", False, -0.865,  1.265, 0.360, 0.386),
    ("Wheel_RR_WheelWell_Liner", True,   0.865,  1.265, 0.360, 0.386),
]:
    obj = bpy.data.objects.get(name)
    if obj:
        sign = 1.0 if is_right else -1.0
        bm = bmesh.new()
        segs = 24
        rings = []
        for k in range(segs + 1):
            ang = 0.04 + (k / segs) * (math.pi - 0.08)
            wy = cy + arch_r * math.cos(ang)
            wz = max(0.14, cz + arch_r * math.sin(ang))
            # Outer lip sits cleanly inside fender skin (never sticking past body!)
            rings.append((
                bm.verts.new(Vector((outer_x_lim - sign * 0.02, wy, wz))),
                bm.verts.new(Vector((outer_x_lim - sign * 0.36, wy, wz))),
            ))
        for k in range(segs):
            bm.faces.new((rings[k][0], rings[k][1], rings[k + 1][1], rings[k + 1][0]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.update()

# ---------------------------------------------------------------------------
# 3. Tuck Front Splitter slightly narrower & flush under bumper curve
# ---------------------------------------------------------------------------
sp = bpy.data.objects.get("Aero_Front_Splitter")
if sp:
    bm = bmesh.new()
    n_s = 14
    for k in range(n_s):
        u = k / (n_s - 1)
        x = u * 0.805
        y = -2.268 + 0.195 * (u ** 2.1)
        v1 = bm.verts.new(Vector((x, y, 0.128)))
        v2 = bm.verts.new(Vector((x, y, 0.164)))
        v3 = bm.verts.new(Vector((x, y + 0.11, 0.164)))
        v4 = bm.verts.new(Vector((x, y + 0.11, 0.128)))
        if k > 0:
            pv = bm.verts[-8:-4]
            bm.faces.new((pv[0], v1, v2, pv[1]))
            bm.faces.new((pv[1], v2, v3, pv[2]))
            bm.faces.new((pv[3], v4, v1, pv[0]))
    bm.to_mesh(sp.data)
    bm.free()
    sp.data.update()

# ---------------------------------------------------------------------------
# 4. Nest Headlights smoothly flush inside frog-eye fenders!
# ---------------------------------------------------------------------------
for obj in bpy.data.collections["Lights"].objects:
    if obj.name.startswith("Light_Headlight_"):
        for v in obj.data.vertices:
            v.co.y += 0.040  # recess slightly into curved front fender barrel
            v.co.z -= 0.012
        obj.data.update()

# ---------------------------------------------------------------------------
# 5. Seamless Rear Wing Mirror Merge + subtle height tweak to match Rear Ref
# ---------------------------------------------------------------------------
wing = bpy.data.objects.get("Aero_Rear_Wing")
if wing:
    for mod in wing.modifiers:
        if mod.type == 'MIRROR':
            mod.use_clip = True
            mod.use_mirror_merge = True
            mod.merge_threshold = 0.005
    # Flatten center seam tangent slightly & tuck width slightly
    for v in wing.data.vertices:
        v.co.x *= 0.94
        if abs(v.co.x) < 0.02:
            v.co.z = max(v.co.z, 0.905)
    wing.data.update()

# ---------------------------------------------------------------------------
# 6. Raise Side Mirrors slightly to match FRONT/REAR reference height!
# ---------------------------------------------------------------------------
for mn in ("Panel_Mirror_Stalk", "Panel_Mirror_Cap", "Panel_Mirror_LowerTrim"):
    mo = bpy.data.objects.get(mn)
    if mo:
        for v in mo.data.vertices:
            v.co.z += 0.055
            v.co.y += 0.020
        mo.data.update()

# ---------------------------------------------------------------------------
# 7. Widen Rear Fastback Glass & lower C-pillar seam to close inner gap cleanly!
# ---------------------------------------------------------------------------
rg = bpy.data.objects.get("Glass_Rear_Fastback")
if rg:
    for v in rg.data.vertices:
        v.co.x *= 1.18
        v.co.z -= 0.015
    rg.data.update()

# Also close tiny gap under A-pillar / front hood cowl with dark cowl tray
col_aero = bpy.data.collections["Aero_Trim"]
old_cowl = bpy.data.objects.get("Aero_Windshield_Cowl")
if old_cowl:
    bpy.data.objects.remove(old_cowl, do_unlink=True)
bm_cw = bmesh.new()
bmesh.ops.create_cube(bm_cw, size=1.0, matrix=Matrix.Translation((0.0, -0.78, 0.818)) @ Matrix.Diagonal((1.44, 0.14, 0.036, 1.0)))
cm = bpy.data.meshes.new("Aero_Windshield_Cowl")
bm_cw.to_mesh(cm)
bm_cw.free()
cobj = bpy.data.objects.new("Aero_Windshield_Cowl", cm)
cobj.data.materials.append(bpy.data.materials["Mat_Gloss_Black"])
col_aero.objects.link(cobj)

# Also add dark inner rear wheel/exhaust cavity backdrop so no sky leaks behind rear vents
old_rbg = bpy.data.objects.get("Aero_Rear_Inner_Backing")
if old_rbg:
    bpy.data.objects.remove(old_rbg, do_unlink=True)
bm_rb = bmesh.new()
bmesh.ops.create_cube(bm_rb, size=1.0, matrix=Matrix.Translation((0.0, 2.02, 0.56)) @ Matrix.Diagonal((1.40, 0.36, 0.58, 1.0)))
rm = bpy.data.meshes.new("Aero_Rear_Inner_Backing")
bm_rb.to_mesh(rm)
bm_rb.free()
robj = bpy.data.objects.new("Aero_Rear_Inner_Backing", rm)
robj.data.materials.append(bpy.data.materials["Mat_Matte_Black_Plastic"])
col_aero.objects.link(robj)

# Save polished checkpoint
ckpt_path = os.path.join(CKPT, "07_polished_geometry.blend")
bpy.ops.wm.save_as_mainfile(filepath=ckpt_path)

result = {"saved": ckpt_path, "status": "polished"}
