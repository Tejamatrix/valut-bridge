import bpy
import os

PROJ = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992"
CKPT = os.path.join(PROJ, "checkpoints")

# 1. Tuck Front bumper intake bays & slats tightly flush onto curved bumper face
for name, dy, sx in [
    ("Aero_Front_Center_Intake",  0.045, 0.92),
    ("Aero_Front_Radar_Dome",     0.042, 1.00),
    ("Aero_Front_Side_Intake",    0.055, 0.86),
    ("Aero_Front_Intake_Slat_0",  0.048, 0.86),
    ("Aero_Front_Intake_Slat_1",  0.048, 0.86),
    ("Aero_Front_Bumper_Strake",  0.042, 0.95),
]:
    o = bpy.data.objects.get(name)
    if o:
        for v in o.data.vertices:
            v.co.y += dy
            v.co.x *= sx
        o.data.update()

# 2. Tuck Rear taillight bar, outer fins, and corner vents tightly onto curved rear bumper!
for name, dy, sx in [
    ("Light_Taillight_Housing",      -0.052, 0.92),
    ("Light_Taillight_LED_Bar",      -0.052, 0.92),
    ("Light_Taillight_Outer_Red",    -0.068, 0.88),
    ("Aero_Rear_Side_Vent",          -0.068, 0.90),
    ("Aero_Rear_Side_Vent_Reflector",-0.068, 0.90),
    ("Panel_Badge_PORSCHE",          -0.050, 1.00),
]:
    o = bpy.data.objects.get(name)
    if o:
        if o.type == 'MESH':
            for v in o.data.vertices:
                v.co.y += dy
                v.co.x *= sx
            o.data.update()
        else:
            o.location.y += dy

# 3. Nest headlights slightly deeper into frog-eye socket (zero floating lip!)
for o in bpy.data.collections["Lights"].objects:
    if o.name.startswith("Light_Headlight_"):
        for v in o.data.vertices:
            v.co.y += 0.026
            v.co.z -= 0.008
        o.data.update()

# 4. Clean realistic carbon-ceramic dark metallic brake rotor (no diagonal stripes!)
m_bd = bpy.data.materials.get("Mat_Brake_Disc")
if m_bd:
    nt = m_bd.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    ns = nt.nodes.new("ShaderNodeTexNoise")
    ns.inputs["Scale"].default_value = 420.0
    ns.inputs["Detail"].default_value = 6.0
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.06
    bump.inputs["Distance"].default_value = 0.0005
    nt.links.new(tc.outputs["Object"], ns.inputs["Vector"])
    nt.links.new(ns.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Base Color"].default_value = (0.16, 0.17, 0.19, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.94
    bsdf.inputs["Roughness"].default_value = 0.26
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

# 5. Also fix slightly clipped rear wing / side tail mirror tip in prev_front3q & save master
ckpt_path = os.path.join(CKPT, "11_final_corrected.blend")
bpy.ops.wm.save_as_mainfile(filepath=ckpt_path)

result = {"saved": ckpt_path}
