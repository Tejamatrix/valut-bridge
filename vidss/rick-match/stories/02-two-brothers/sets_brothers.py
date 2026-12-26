"""02-two-brothers: Blender 5.3 / Cycles world builder.
Three rich Poly-Haven-textured sets laid out far apart along X (zero hill overlap!):
  Yard Set       cx =    0  (S1 Childhood, S2 Challenge, S5 $42k, S6 $68k + Alex Co., S7 Sunset Wisdom)
  Market Set     cx = 1000  (S3 Daniel's Goods stall)
  City Plaza Set cx = 2000  (S4 Alex travels, discovers FOR LEASE corner shop, onlookers doubt him)
Single hard sun key light + soft opposite bounce fill + split HDRI sky (camera saturated/drifting, lighting clamped).
Inverted-hull ink on code-built buildings & props; none on Poly Haven models, grass, trees, or terrain."""
import os, sys, math, random, glob
import bpy, bmesh
from mathutils import Vector, Matrix, Euler, noise

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)
import props_lib as P

A = os.path.join(ROOT, "assets")
TEX = os.path.join(HERE, "tex")


def lin(h, a=1.0):
    h = h.lstrip("#")
    return tuple(((int(h[i:i + 2], 16) / 255.0) ** 2.2) for i in (0, 2, 4)) + (a,)


def link(o, coll=None):
    (coll or bpy.context.scene.collection).objects.link(o)
    return o


def get_coll(name, parent=None):
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name)
        (parent or bpy.context.scene.collection).children.link(c)
    return c


def render_settings(samples=8, w=1080, h=1920, pct=50):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "GPU"
    try:
        pr = bpy.context.preferences.addons["cycles"].preferences
        pr.compute_device_type = "OPTIX"
        pr.get_devices()
        for d in pr.devices:
            d.use = (d.type == "OPTIX")
    except Exception as e:
        print("GPU setup fallback:", e)
    sc.cycles.samples = samples
    sc.cycles.seed = 0
    sc.cycles.use_animated_seed = False
    sc.cycles.use_adaptive_sampling = False
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = "OPENIMAGEDENOISE"
    try:
        sc.cycles.denoising_prefilter = "ACCURATE"
        sc.cycles.denoising_quality = "HIGH"
    except Exception:
        pass
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 3
    sc.cycles.glossy_bounces = 2
    sc.cycles.transmission_bounces = 4
    sc.cycles.volume_bounces = 0
    sc.cycles.transparent_max_bounces = 16
    sc.cycles.sample_clamp_indirect = 8.0
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.render.use_motion_blur = False
    sc.render.resolution_x = w
    sc.render.resolution_y = h
    sc.render.resolution_percentage = pct
    sc.render.fps = 24
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    sc.view_settings.exposure = 0.0
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_depth = "8"
    sc.render.film_transparent = False


# ============================================================== Ink (inverted hull)
def ink_mat():
    m = bpy.data.materials.get("ink_hull_brothers")
    if m:
        return m
    m = bpy.data.materials.new("ink_hull_brothers")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    mx = nt.nodes.new("ShaderNodeMixShader")
    g = nt.nodes.new("ShaderNodeNewGeometry")
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs["Color"].default_value = lin("#141018")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    nt.links.new(g.outputs["Backfacing"], mx.inputs[0])
    nt.links.new(tr.outputs[0], mx.inputs[1])
    nt.links.new(e.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], o.inputs[0])
    return m


def add_ink(obj, thick=0.02, parent=None):
    if thick <= 0:
        return None
    d = obj.copy()
    d.name = obj.name + "_ink"
    for cc in obj.users_collection:
        cc.objects.link(d)
    p = parent if parent is not None else obj.parent
    if p is not None:
        d.parent = p
        d.matrix_parent_inverse = obj.matrix_parent_inverse.copy()
    for sl in d.material_slots:
        sl.link = "OBJECT"
        sl.material = ink_mat()
    md = d.modifiers.new("push", "DISPLACE")
    md.strength = thick
    md.mid_level = 0.0
    md.direction = "NORMAL"
    d.visible_shadow = False
    d.visible_diffuse = False
    d.visible_glossy = False
    d.visible_transmission = False
    return d


# ============================================================== Materials
def flat_mat(name, hexcol, rough=0.72, emit=0.0, metal=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = lin(hexcol)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit > 0:
        bsdf.inputs["Emission Color"].default_value = lin(hexcol)
        bsdf.inputs["Emission Strength"].default_value = emit
    nt.links.new(bsdf.outputs[0], o.inputs[0])
    return m


def safe_tex_mat(name, tex_id, color, size=1.4, rough=0.84, contrast=0.72, bump=0.25, mottle=0.25, grime=None):
    """Self-contained Poly Haven BOX-projected material (luminance re-tinted to rich hex color, no missing attr bugs!)."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    N = nt.nodes
    L = nt.links.new
    N.clear()
    out = N.new("ShaderNodeOutputMaterial")
    bsdf = N.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Specular IOR Level"].default_value = 0.22
    L(bsdf.outputs[0], out.inputs[0])

    base_col = lin(color)
    folder = os.path.join(A, tex_id)
    diff_p = os.path.join(folder, "Diffuse.jpg")
    if not os.path.exists(diff_p):
        bsdf.inputs["Base Color"].default_value = base_col
        return m

    tc = N.new("ShaderNodeTexCoord")
    mp = N.new("ShaderNodeMapping")
    sc = 1.0 / max(0.05, size)
    mp.inputs["Scale"].default_value = (sc, sc, sc)
    L(tc.outputs["Object"], mp.inputs["Vector"])

    img = N.new("ShaderNodeTexImage")
    img.image = bpy.data.images.load(diff_p, check_existing=True)
    img.projection = "BOX"
    img.projection_blend = 0.25
    L(mp.outputs["Vector"], img.inputs["Vector"])

    # Convert texture luminance -> high-contrast multiplier (0.68..1.26) * vibrant chosen hex color!
    bw = N.new("ShaderNodeRGBToBW")
    L(img.outputs["Color"], bw.inputs[0])
    mr = N.new("ShaderNodeMapRange")
    mr.clamp = True
    mr.inputs[1].default_value = 0.08
    mr.inputs[2].default_value = 0.72
    mr.inputs[3].default_value = max(0.45, 1.0 - 0.36 * contrast)
    mr.inputs[4].default_value = min(1.38, 1.0 + 0.32 * contrast)
    L(bw.outputs[0], mr.inputs[0])

    tint = N.new("ShaderNodeMix")
    tint.data_type = "RGBA"
    tint.blend_type = "MULTIPLY"
    tint.inputs["Factor"].default_value = 1.0
    tint.inputs["A"].default_value = base_col
    L(mr.outputs[0], tint.inputs["B"])

    # Blend 25% real diffuse hue back in for extra organic richness
    blend_real = N.new("ShaderNodeMix")
    blend_real.data_type = "RGBA"
    blend_real.inputs["Factor"].default_value = 0.18
    L(tint.outputs["Result"], blend_real.inputs["A"])
    L(img.outputs["Color"], blend_real.inputs["B"])
    L(blend_real.outputs["Result"], bsdf.inputs["Base Color"])

    # Roughness variation from Rough.jpg
    rough_p = os.path.join(folder, "Rough.jpg")
    if os.path.exists(rough_p):
        rimg = N.new("ShaderNodeTexImage")
        rimg.image = bpy.data.images.load(rough_p, check_existing=True)
        rimg.image.colorspace_settings.name = "Non-Color"
        rimg.projection = "BOX"
        rimg.projection_blend = 0.25
        L(mp.outputs["Vector"], rimg.inputs["Vector"])
        rmr = N.new("ShaderNodeMapRange")
        rmr.clamp = True
        rmr.inputs[3].default_value = max(0.35, rough - 0.15)
        rmr.inputs[4].default_value = min(1.0, rough + 0.12)
        L(rimg.outputs["Color"], rmr.inputs[0])
        L(rmr.outputs[0], bsdf.inputs["Roughness"])

    # Bump relief from Diffuse luminance
    if bump > 0:
        bm_node = N.new("ShaderNodeBump")
        bm_node.inputs["Strength"].default_value = min(0.5, bump)
        bm_node.inputs["Distance"].default_value = 0.025
        L(bw.outputs[0], bm_node.inputs["Height"])
        L(bm_node.outputs["Normal"], bsdf.inputs["Normal"])

    return m


def image_mat(name, png_path, rough=0.75, emit=0.08):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    img = nt.nodes.new("ShaderNodeTexImage")
    img.image = bpy.data.images.load(png_path, check_existing=True)
    img.interpolation = "Cubic"
    img.extension = "CLIP"
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Specular IOR Level"].default_value = 0.15
    nt.links.new(img.outputs["Color"], bsdf.inputs["Base Color"])
    if emit > 0:
        nt.links.new(img.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emit
    nt.links.new(bsdf.outputs[0], o.inputs[0])
    return m


# ============================================================== Sky & Lighting
def setup_sky_and_lights():
    sc = bpy.context.scene
    w = bpy.data.worlds.new("sky_brothers")
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    N = nt.nodes
    L = nt.links.new
    N.clear()

    out = N.new("ShaderNodeOutputWorld")
    tc = N.new("ShaderNodeTexCoord")
    mp = N.new("ShaderNodeMapping")
    mp.name = "SkyMap"
    mp.inputs["Rotation"].default_value = (0, 0, math.radians(25.0))

    env = N.new("ShaderNodeTexEnvironment")
    hdri_p = os.path.join(A, "dl_hdri", "kloofendal_48d_partly_cloudy_puresky_4k.hdr")
    if os.path.exists(hdri_p):
        env.image = bpy.data.images.load(hdri_p, check_existing=True)
    L(tc.outputs["Generated"], mp.inputs["Vector"])
    L(mp.outputs["Vector"], env.inputs["Vector"])

    # Lighting sky: clamped so HDRI sun never casts a second shadow
    clampn = N.new("ShaderNodeVectorMath")
    clampn.operation = "MINIMUM"
    clampn.inputs[1].default_value = (2.6, 2.6, 2.6)
    L(env.outputs["Color"], clampn.inputs[0])
    bg_lit = N.new("ShaderNodeBackground")
    bg_lit.name = "SkyLit"
    bg_lit.inputs["Strength"].default_value = 0.85
    L(clampn.outputs[0], bg_lit.inputs["Color"])

    # Camera sky: rich saturated partly-cloudy sky + tint control
    hs = N.new("ShaderNodeHueSaturation")
    hs.name = "SkySat"
    hs.inputs["Saturation"].default_value = 1.32
    hs.inputs["Value"].default_value = 1.0
    L(env.outputs["Color"], hs.inputs["Color"])

    tint = N.new("ShaderNodeMix")
    tint.name = "SkyTint"
    tint.data_type = "RGBA"
    tint.blend_type = "MULTIPLY"
    tint.inputs["Factor"].default_value = 0.25
    tint.inputs["B"].default_value = lin("#fff8eb")
    L(hs.outputs["Color"], tint.inputs["A"])

    bg_cam = N.new("ShaderNodeBackground")
    bg_cam.name = "SkyCam"
    bg_cam.inputs["Strength"].default_value = 1.05
    L(tint.outputs["Result"], bg_cam.inputs["Color"])

    lp = N.new("ShaderNodeLightPath")
    ms = N.new("ShaderNodeMixShader")
    L(lp.outputs["Is Camera Ray"], ms.inputs[0])
    L(bg_lit.outputs[0], ms.inputs[1])
    L(bg_cam.outputs[0], ms.inputs[2])
    L(ms.outputs[0], out.inputs["Surface"])

    # ONE hard key sun
    sd = bpy.data.lights.new("SunKey", "SUN")
    sd.energy = 7.8
    sd.angle = math.radians(2.5)
    sd.color = lin("#fff1d6")[:3]
    sun = bpy.data.objects.new("SunKey", sd)
    sun.rotation_euler = (math.radians(52), math.radians(10), math.radians(-38))
    link(sun)

    # Soft opposite bounce fill (<= 0.4x key energy, huge 60 deg angle -> zero crisp second shadow)
    fd = bpy.data.lights.new("BounceFill", "SUN")
    fd.energy = 2.4
    fd.angle = math.radians(60.0)
    fd.color = lin("#a6c2f0")[:3]
    fill = bpy.data.objects.new("BounceFill", fd)
    fill.rotation_euler = (math.radians(118), 0.0, math.radians(142))
    link(fill)

    # Key empty placed far along the sun direction so flatshade card_material reads exact key vector
    sun_dir = sun.matrix_world.to_3x3() @ Vector((0, 0, 1))
    key_e = bpy.data.objects.new("KeyEmpty", None)
    key_e.location = sun_dir * 40.0
    link(key_e)

    return dict(sky_map=mp, sky_lit=bg_lit, sky_cam=bg_cam, sky_tint=tint, sun=sun, fill=fill, key=key_e)


def set_mood(lights, mood, frame_t):
    """Updates sun angle/warmth, cloud drift, and exposure per scene mood (single key light always!)."""
    rot_base = 25.0 + frame_t * 1.4  # continuous cloud drift so sky is always alive
    if mood == "morning":
        lights["sun"].rotation_euler = (math.radians(50), math.radians(8), math.radians(-42))
        lights["sun"].data.energy = 7.8
        lights["sun"].data.color = lin("#fff2d8")[:3]
        lights["fill"].data.energy = 2.3
        lights["fill"].data.color = lin("#a8c4f4")[:3]
        lights["sky_tint"].inputs["Factor"].default_value = 0.12
        lights["sky_tint"].inputs["B"].default_value = lin("#f6f8ff")
        lights["sky_cam"].inputs["Strength"].default_value = 1.05
        lights["sky_lit"].inputs["Strength"].default_value = 0.85
        bpy.context.scene.view_settings.exposure = 0.0
        lights["sky_map"].inputs["Rotation"].default_value = (0, 0, math.radians(rot_base))
    elif mood == "midday":
        lights["sun"].rotation_euler = (math.radians(40), math.radians(-6), math.radians(-30))
        lights["sun"].data.energy = 8.4
        lights["sun"].data.color = lin("#fff6e4")[:3]
        lights["fill"].data.energy = 2.5
        lights["fill"].data.color = lin("#b2cdf6")[:3]
        lights["sky_tint"].inputs["Factor"].default_value = 0.10
        lights["sky_tint"].inputs["B"].default_value = lin("#ffffff")
        lights["sky_cam"].inputs["Strength"].default_value = 1.0
        lights["sky_lit"].inputs["Strength"].default_value = 0.85
        bpy.context.scene.view_settings.exposure = -0.05
        lights["sky_map"].inputs["Rotation"].default_value = (0, 0, math.radians(rot_base + 55.0))
    elif mood == "golden":
        lights["sun"].rotation_euler = (math.radians(66), math.radians(12), math.radians(-58))
        lights["sun"].data.energy = 8.6
        lights["sun"].data.color = lin("#ffc880")[:3]
        lights["fill"].data.energy = 2.6
        lights["fill"].data.color = lin("#8ea6e6")[:3]
        lights["sky_tint"].inputs["Factor"].default_value = 0.42
        lights["sky_tint"].inputs["B"].default_value = lin("#ffd49c")
        lights["sky_cam"].inputs["Strength"].default_value = 1.15
        lights["sky_lit"].inputs["Strength"].default_value = 0.82
        bpy.context.scene.view_settings.exposure = 0.08
        lights["sky_map"].inputs["Rotation"].default_value = (0, 0, math.radians(rot_base + 110.0))
    elif mood == "sunset":
        lights["sun"].rotation_euler = (math.radians(73), math.radians(14), math.radians(-66))
        lights["sun"].data.energy = 7.4
        lights["sun"].data.color = lin("#ffa660")[:3]
        lights["fill"].data.energy = 2.4
        lights["fill"].data.color = lin("#7f90dc")[:3]
        lights["sky_tint"].inputs["Factor"].default_value = 0.58
        lights["sky_tint"].inputs["B"].default_value = lin("#ffaa78")
        lights["sky_cam"].inputs["Strength"].default_value = 1.10
        lights["sky_lit"].inputs["Strength"].default_value = 0.72
        bpy.context.scene.view_settings.exposure = 0.14
        lights["sky_map"].inputs["Rotation"].default_value = (0, 0, math.radians(rot_base + 155.0))
    # Keep KeyEmpty tracking sun direction
    sun_dir = lights["sun"].matrix_world.to_3x3() @ Vector((0, 0, 1))
    lights["key"].location = sun_dir * 40.0


# ============================================================== Geometry primitives
def box_obj(name, size, loc, mat, rot_z=0.0, ink=0.02, coll=None, bevel=0.0, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    o.location = loc
    o.rotation_euler = (0, 0, rot_z)
    if parent is not None:
        o.parent = parent
    link(o, coll)
    if ink > 0:
        add_ink(o, ink, parent=parent)
    return o


def gable_roof(name, w, d, h, loc, mat, ink=0.03, coll=None):
    bm = bmesh.new()
    hw, hd = w / 2, d / 2
    vs = [
        bm.verts.new((-hw, -hd, 0)), bm.verts.new((hw, -hd, 0)),
        bm.verts.new((hw, hd, 0)), bm.verts.new((-hw, hd, 0)),
        bm.verts.new((-hw, 0, h)), bm.verts.new((hw, 0, h)),
    ]
    bm.faces.new((vs[0], vs[1], vs[5], vs[4]))
    bm.faces.new((vs[2], vs[3], vs[4], vs[5]))
    bm.faces.new((vs[3], vs[0], vs[4]))
    bm.faces.new((vs[1], vs[2], vs[5]))
    bm.faces.new((vs[3], vs[2], vs[1], vs[0]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    o.location = loc
    link(o, coll)
    if ink > 0:
        add_ink(o, ink)
    return o


def sign_board(name, w, h, loc, png_path, rot_z=0.0, rot_x=0.0, frame_mat=None, coll=None, posts=0.0, ink=0.015):
    """Hand-painted wooden sign facing -Y (toward camera)."""
    c = coll or bpy.context.scene.collection
    root = bpy.data.objects.new(name, None)
    root.location = loc
    root.rotation_euler = (rot_x, 0, rot_z)
    link(root, c)

    bm = bmesh.new()
    v0 = bm.verts.new((-w / 2, -0.045, -h / 2))
    v1 = bm.verts.new((w / 2, -0.045, -h / 2))
    v2 = bm.verts.new((w / 2, -0.045, h / 2))
    v3 = bm.verts.new((-w / 2, -0.045, h / 2))
    f = bm.faces.new((v0, v1, v2, v3))
    uv = bm.loops.layers.uv.new()
    for lp, uvc in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        lp[uv].uv = uvc
    me = bpy.data.meshes.new(name + "_face")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(image_mat(name + "_img", png_path, rough=0.72, emit=0.14))
    face = bpy.data.objects.new(name + "_face", me)
    face.parent = root
    link(face, c)

    fm = frame_mat or safe_tex_mat("sign_frame_wood", "rough_wood", "#5a3d28", size=0.8)
    box_obj(name + "_back", (w + 0.1, 0.08, h + 0.1), (0, 0.0, 0), fm, ink=ink, coll=c, parent=root)

    if posts > 0:
        for sx in (-1, 1):
            box_obj(f"{name}_post_{sx}", (0.11, 0.11, posts), (sx * (w / 2 - 0.18), 0.04, -posts / 2), fm, ink=0.012, coll=c, parent=root)
    return root


def money_sack(name, loc, scale=1.0, tex_file="sack_20k.png", coll=None, rot_z=0.0):
    """Plump hand-painted cartoon money sack with tied neck & ruffle."""
    c = coll or bpy.context.scene.collection
    root = bpy.data.objects.new(name, None)
    root.location = loc
    root.rotation_euler = (0, 0, rot_z)
    root.scale = (scale, scale, scale)
    link(root, c)

    # Plump sculpted sphere body
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=0.34)
    for v in bm.verts:
        z_norm = max(0.0, min(1.0, (v.co.z + 0.34) / 0.68))
        bulge = 1.18 - 0.42 * (z_norm ** 1.7)
        if v.co.z < -0.18:
            v.co.z = -0.22 + (v.co.z + 0.18) * 0.35
        v.co.x *= bulge
        v.co.y *= bulge * 0.92
        v.co.z += 0.25
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.new()
    for f in bm.faces:
        f.smooth = True
        for lp in f.loops:
            # Front-projected UVs on -Y face so "$20,000" reads crisp straight-on!
            u = 0.5 + lp.vert.co.x / 0.78
            vv = 0.10 + lp.vert.co.z / 0.64
            lp[uv].uv = (max(0.01, min(0.99, u)), max(0.01, min(0.99, vv)))
    me = bpy.data.meshes.new(name + "_body")
    bm.to_mesh(me)
    bm.free()
    png = os.path.join(TEX, tex_file)
    me.materials.append(image_mat("mat_" + tex_file, png, rough=0.82, emit=0.05))
    body = bpy.data.objects.new(name + "_body", me)
    body.parent = root
    link(body, c)
    add_ink(body, 0.014, parent=root)

    # Rope tie collar
    rope_m = flat_mat("sack_rope", "#5a381f", rough=0.9)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=14, radius1=0.14, radius2=0.12, depth=0.07)
    me2 = bpy.data.meshes.new(name + "_tie")
    bm.to_mesh(me2)
    bm.free()
    me2.materials.append(rope_m)
    tie = bpy.data.objects.new(name + "_tie", me2)
    tie.location = (0, 0, 0.52)
    tie.parent = root
    link(tie, c)
    add_ink(tie, 0.008, parent=root)

    # Ruffled burlap top flare
    top_m = safe_tex_mat("sack_burlap_top", "hessian_230", "#d8be8a", size=0.6, rough=0.9)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=14, radius1=0.11, radius2=0.22, depth=0.16)
    me3 = bpy.data.meshes.new(name + "_top")
    bm.to_mesh(me3)
    bm.free()
    me3.materials.append(top_m)
    top = bpy.data.objects.new(name + "_top", me3)
    top.location = (0, 0, 0.62)
    top.parent = root
    link(top, c)
    add_ink(top, 0.010, parent=root)
    return root


def suitcase(name, loc, rot_z=0.2, color="#6d3a24", coll=None):
    c = coll or bpy.context.scene.collection
    root = bpy.data.objects.new(name, None)
    root.location = loc
    root.rotation_euler = (0, 0, rot_z)
    link(root, c)
    bm_m = safe_tex_mat(f"case_{color}", "rough_wood", color, size=0.6, rough=0.58)
    brass = flat_mat("case_brass", "#d4a438", rough=0.28, metal=0.85)
    box_obj(name + "_body", (0.58, 0.24, 0.40), (0, 0, 0.20), bm_m, ink=0.012, coll=c, bevel=0.025, parent=root)
    box_obj(name + "_handle", (0.20, 0.05, 0.08), (0, 0, 0.43), brass, ink=0.006, coll=c, parent=root)
    for sx in (-0.18, 0.18):
        box_obj(f"{name}_strap_{sx}", (0.045, 0.255, 0.41), (sx, 0, 0.20), brass, ink=0.0, coll=c, parent=root)
    return root


# ============================================================== Poly Haven loaders
_PH_CACHE = {}


def load_ph_templates(aid, sub=None):
    key = (aid, sub)
    if key in _PH_CACHE:
        return _PH_CACHE[key]
    folder = os.path.join(A, sub, aid) if sub else os.path.join(A, aid)
    gltfs = glob.glob(os.path.join(folder, "*.gltf"))
    if not gltfs:
        print("PH missing:", folder)
        _PH_CACHE[key] = []
        return []
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=gltfs[0])
    new_objs = [o for o in bpy.data.objects if o not in before]
    meshes = []
    for o in new_objs:
        if o.type == "MESH":
            mw = o.matrix_world.copy()
            me = o.data.copy()
            me.transform(mw)
            meshes.append(me)
        bpy.data.objects.remove(o, do_unlink=True)
    if not meshes:
        _PH_CACHE[key] = []
        return []
    # Normalize bottom to z=0 and max height = 1.0
    xs, ys, zs = [], [], []
    for me in meshes:
        for v in me.vertices:
            xs.append(v.co.x); ys.append(v.co.y); zs.append(v.co.z)
    z0, z1 = min(zs), max(zs)
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    h = max(1e-4, z1 - z0)
    for me in meshes:
        for v in me.vertices:
            v.co = Vector(((v.co.x - cx) / h, (v.co.y - cy) / h, (v.co.z - z0) / h))
        me.update()
    _PH_CACHE[key] = meshes
    return meshes


def place_ph(aid, loc, height=1.0, rot_z=0.0, sub=None, coll=None, pick_idx=None):
    meshes = load_ph_templates(aid, sub=sub)
    if not meshes:
        return None
    c = coll or bpy.context.scene.collection
    root = bpy.data.objects.new(f"ph_{aid}", None)
    root.location = loc
    root.rotation_euler = (0, 0, rot_z)
    root.scale = (height, height, height)
    link(root, c)
    use = [meshes[pick_idx % len(meshes)]] if pick_idx is not None else meshes
    for i, me in enumerate(use):
        o = bpy.data.objects.new(f"ph_{aid}_{i}", me)
        o.parent = root
        link(o, c)
    return root


def scatter_grass(cx, cy, x_range, y_range, n_tall, n_low, seed=1, coll=None, avoid_xy=None):
    rng = random.Random(seed)
    c = coll or bpy.context.scene.collection
    tall = load_ph_templates("grass_medium_01")
    low = load_ph_templates("grass_bermuda_01")
    if not tall and not low:
        return
    def ok(x, y):
        if avoid_xy is None:
            return True
        return all((x - ax) ** 2 + (y - ay) ** 2 > r * r for ax, ay, r in avoid_xy)
    for i in range(n_tall if tall else 0):
        x = cx + rng.uniform(*x_range)
        y = cy + rng.uniform(*y_range)
        if not ok(x, y):
            continue
        place_ph("grass_medium_01", (x, y, 0.0), height=rng.uniform(0.26, 0.48), rot_z=rng.uniform(0, 6.28), coll=c, pick_idx=i)
    for i in range(n_low if low else 0):
        x = cx + rng.uniform(*x_range)
        y = cy + rng.uniform(*y_range)
        if not ok(x, y):
            continue
        place_ph("grass_bermuda_01", (x, y, 0.0), height=rng.uniform(0.14, 0.28), rot_z=rng.uniform(0, 6.28), coll=c, pick_idx=i)


def terrain_and_hills(name, cx, cy, ground_mat, hill_mat, coll=None, seed=1):
    c = coll or bpy.context.scene.collection
    # Ground plane with subtle organic undulation outside the flat action circle (r < 9 m is strictly z=0)
    bm = bmesh.new()
    nx, ny = 80, 80
    sx, sy = 100.0, 100.0
    verts = []
    for j in range(ny + 1):
        for i in range(nx + 1):
            x = (i / nx - 0.5) * sx
            y = (j / ny - 0.5) * sy
            d = math.hypot(x, y)
            z = 0.0
            if d > 10.0:
                t = min(1.0, (d - 10.0) / 14.0)
                z = t * t * (0.28 * noise.noise(Vector((x * 0.06 + seed, y * 0.06, 0.0))) + 0.015 * (d - 10.0))
            verts.append(bm.verts.new((cx + x, cy + y, z)))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            f = bm.faces.new((verts[a], verts[a + 1], verts[a + nx + 2], verts[a + nx + 1]))
            f.smooth = True
    me = bpy.data.meshes.new(name + "_ground")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(ground_mat)
    go = bpy.data.objects.new(name + "_ground", me)
    link(go, c)

    # Distant rolling hill ring (never flat horizon, never dome mounds)
    bm = bmesh.new()
    seg_a, seg_r = 72, 8
    r0, r1 = 52.0, 260.0
    vs = []
    for j in range(seg_r + 1):
        tr = j / seg_r
        r = r0 + (r1 - r0) * (tr ** 1.35)
        for i in range(seg_a):
            ang = 2 * math.pi * i / seg_a
            x = r * math.cos(ang)
            y = r * math.sin(ang)
            rid = abs(noise.noise(Vector((math.cos(ang) * 2.1 + seed, math.sin(ang) * 2.1, tr * 1.4))))
            h = (tr ** 1.35) * (32.0 + 38.0 * rid)
            vs.append(bm.verts.new((cx + x, cy + y, -0.5 + h)))
    for j in range(seg_r):
        for i in range(seg_a):
            ni = (i + 1) % seg_a
            a = j * seg_a + i
            b = j * seg_a + ni
            cc = (j + 1) * seg_a + ni
            dd = (j + 1) * seg_a + i
            f = bm.faces.new((vs[a], vs[b], vs[cc], vs[dd]))
            f.smooth = True
    me2 = bpy.data.meshes.new(name + "_hills")
    bm.to_mesh(me2)
    bm.free()
    me2.materials.append(hill_mat)
    ho = bpy.data.objects.new(name + "_hills", me2)
    link(ho, c)


def fence_row(name, x0, x1, y, post_m, rail_m, coll=None):
    c = coll or bpy.context.scene.collection
    n = max(2, int(abs(x1 - x0) / 2.2) + 1)
    for i in range(n):
        t = i / (n - 1)
        x = x0 + (x1 - x0) * t
        box_obj(f"{name}_p{i}", (0.14, 0.14, 1.25), (x, y, 0.62), post_m, ink=0.0, coll=c)
    mid_x = (x0 + x1) / 2
    ln = abs(x1 - x0)
    for rz in (0.48, 0.92):
        box_obj(f"{name}_r{rz}", (ln, 0.08, 0.11), (mid_x, y, rz), rail_m, ink=0.0, coll=c)


def bunting_line(name, p0, p1, sag=0.65, n_flags=12, coll=None):
    c = coll or bpy.context.scene.collection
    cols = ["#d83a2c", "#e6b028", "#28649e", "#f4ecd8", "#2a8458"]
    v0, v1 = Vector(p0), Vector(p1)
    for i in range(n_flags):
        t = (i + 0.5) / n_flags
        p = v0.lerp(v1, t)
        p.z -= sag * 4.0 * t * (1.0 - t)
        bm = bmesh.new()
        d = (v1 - v0).normalized()
        w = 0.24
        va = bm.verts.new(p - d * w)
        vb = bm.verts.new(p + d * w)
        vc = bm.verts.new(p + Vector((0, 0, -0.44)))
        bm.faces.new((va, vb, vc))
        me = bpy.data.meshes.new(f"{name}_f{i}")
        bm.to_mesh(me)
        bm.free()
        me.materials.append(flat_mat(f"bunt_{i % len(cols)}", cols[i % len(cols)], rough=0.85))
        link(bpy.data.objects.new(f"{name}_f{i}", me), c)


# ============================================================== SET 1: FAMILY YARD (cx = 0)
def build_yard():
    cx = 0.0
    c = get_coll("Set_Yard")
    m_grass = safe_tex_mat("yard_grass", "sparse_grass", "#728c42", size=1.15, rough=0.92, bump=0.45, mottle=0.35)
    m_hill = safe_tex_mat("yard_hill", "sparse_grass", "#5c7d48", size=5.0, rough=0.95, bump=0.25, mottle=0.4)
    m_dirt = safe_tex_mat("yard_path", "park_dirt", "#b59268", size=0.95, rough=0.88, bump=0.42, mottle=0.28)
    m_brick = safe_tex_mat("house_brick", "castle_brick_01", "#b86a4f", size=1.8, rough=0.86, bump=0.35, mottle=0.25, grime=(1.0, "#4a382c", 0.30))
    m_plaster = safe_tex_mat("house_plaster", "white_plaster_rough_01", "#ede3ce", size=2.0, rough=0.82, bump=0.2, mottle=0.18)
    m_wood = safe_tex_mat("house_wood", "rough_wood", "#6e4b30", size=1.2, rough=0.82, bump=0.25)
    m_plank = safe_tex_mat("house_plank", "weathered_planks", "#8f6b47", size=1.4, rough=0.84, bump=0.3)
    m_bark = safe_tex_mat("fence_bark", "pine_bark", "#5d432e", size=0.8, rough=0.92, bump=0.4)
    m_roof = safe_tex_mat("house_roof", "weathered_planks", "#6b3b2c", size=1.5, rough=0.88, bump=0.45)
    m_glass = flat_mat("win_glass", "#334c66", rough=0.18, metal=0.2)
    m_door = safe_tex_mat("house_door", "rough_wood", "#583420", size=0.9, rough=0.72)
    m_warm_win = flat_mat("win_warm", "#cce0f2", rough=0.22, metal=0.35, emit=0.18)

    terrain_and_hills("yard", cx, 0.0, m_grass, m_hill, coll=c, seed=1)

    # Dirt walkway patch under action area
    box_obj("yard_path", (8.5, 9.0, 0.03), (cx, 1.5, 0.002), m_dirt, ink=0.0, coll=c)

    # Family House (centered behind porch at y = 8.8)
    hy = 9.0
    box_obj("house_body", (9.6, 5.4, 4.4), (cx, hy, 2.2), m_brick, ink=0.03, coll=c)
    gable_roof("house_roof", 10.6, 6.4, 2.7, (cx, hy, 4.4), m_roof, ink=0.035, coll=c)
    box_obj("house_chimney", (0.95, 0.95, 2.6), (cx + 2.8, hy + 0.5, 6.0), m_brick, ink=0.025, coll=c)
    # Upper gable plaster accent
    box_obj("house_trim_eave", (10.0, 0.25, 0.26), (cx, hy - 2.72, 4.35), m_plaster, ink=0.015, coll=c)

    # Porch deck, steps, roof, pillars
    box_obj("porch_deck", (7.4, 2.4, 0.44), (cx, hy - 3.6, 0.22), m_plank, ink=0.018, coll=c)
    box_obj("porch_step", (2.6, 0.65, 0.22), (cx, hy - 5.05, 0.11), m_plank, ink=0.012, coll=c)
    box_obj("porch_roof", (7.8, 2.8, 0.22), (cx, hy - 3.7, 3.25), m_roof, ink=0.022, coll=c)
    for px in (-3.3, -1.25, 1.25, 3.3):
        box_obj(f"porch_col_{px}", (0.20, 0.20, 2.85), (cx + px, hy - 4.65, 1.85), m_plaster, ink=0.015, coll=c)
    # Porch railings left & right of steps
    for rx in (-2.28, 2.28):
        box_obj(f"porch_rail_{rx}", (2.05, 0.10, 0.10), (cx + rx, hy - 4.65, 1.22), m_wood, ink=0.0, coll=c)
        for bx in (-0.7, -0.25, 0.25, 0.7):
            box_obj(f"porch_bal_{rx}_{bx}", (0.07, 0.07, 0.8), (cx + rx + bx, hy - 4.65, 0.82), m_wood, ink=0.0, coll=c)

    # Door & warm windows
    box_obj("house_door", (1.28, 0.14, 2.35), (cx, hy - 2.74, 1.60), m_door, ink=0.016, coll=c)
    for wx in (-2.85, 2.85):
        box_obj(f"win_fr_{wx}", (1.35, 0.16, 1.50), (cx + wx, hy - 2.72, 2.05), m_plaster, ink=0.016, coll=c)
        box_obj(f"win_gl_{wx}", (1.08, 0.18, 1.22), (cx + wx, hy - 2.73, 2.05), m_warm_win, ink=0.0, coll=c)
        box_obj(f"win_mu_{wx}", (0.08, 0.20, 1.24), (cx + wx, hy - 2.74, 2.05), m_plaster, ink=0.0, coll=c)
        box_obj(f"win_mh_{wx}", (1.10, 0.20, 0.08), (cx + wx, hy - 2.74, 2.05), m_plaster, ink=0.0, coll=c)

    # Side wooden fences framing the yard
    fence_row("yard_fl", -12.0, -3.9, 5.2, m_bark, m_wood, coll=c)
    fence_row("yard_fr", 3.9, 12.0, 5.2, m_bark, m_wood, coll=c)

    # Framing Poly Haven trees & yard props
    place_ph("island_tree_02", (cx - 6.8, 7.2, 0.0), height=6.8, rot_z=0.6, coll=c)
    place_ph("island_tree_02", (cx + 7.4, 7.8, 0.0), height=7.4, rot_z=2.3, coll=c)
    place_ph("barrel_03", (cx - 4.4, 4.6, 0.0), height=0.88, rot_z=0.3, coll=c)
    place_ph("wooden_crate_01", (cx + 4.3, 4.4, 0.0), height=0.68, rot_z=-0.25, coll=c)
    place_ph("stone_01", (cx - 4.8, 2.8, 0.0), height=0.36, rot_z=0.9, coll=c)
    scatter_grass(cx, 2.0, (-9.0, 9.0), (-4.0, 8.0), 42, 60, seed=11, coll=c, avoid_xy=[(0, 1.2, 3.2), (0, 6.2, 4.0)])

    # ---- Per-beat prop collections (clean hard-cut toggles!)
    p_s1 = get_coll("Props_S1")
    box_obj("s1_crate_a", (0.55, 0.55, 0.48), (cx - 1.35, 1.8, 0.24), m_plank, rot_z=0.22, ink=0.015, coll=p_s1)
    # Daniel's tidy stacked books / ledger
    sign_board("s1_books", 0.58, 0.40, (cx + 1.85, 1.5, 0.65), os.path.join(TEX, "sign_books.png"), rot_z=-0.12, coll=p_s1, posts=0.62)
    box_obj("s1_book_stack", (0.48, 0.36, 0.28), (cx + 1.85, 1.9, 0.14), flat_mat("book_navy", "#2a4674", rough=0.65), rot_z=0.1, ink=0.01, coll=p_s1)

    p_s2 = get_coll("Props_S2")
    money_sack("s2_bag_l", (cx - 0.82, 0.85, 0.0), scale=0.92, tex_file="sack_20k.png", coll=p_s2, rot_z=-0.08)
    money_sack("s2_bag_r", (cx + 0.82, 0.85, 0.0), scale=0.92, tex_file="sack_20k.png", coll=p_s2, rot_z=0.08)
    suitcase("s2_vac_case", (cx + 0.18, 2.05, 0.0), rot_z=-0.35, color="#7d3b20", coll=p_s2)
    sign_board("s2_banner", 2.15, 0.86, (cx, 3.3, 3.68), os.path.join(TEX, "banner_20k.png"), coll=p_s2, posts=3.35)

    p_s5 = get_coll("Props_S5")
    for k, (ox, oy, oz, sc_) in enumerate([(-1.05, 1.0, 0.0, 0.95), (-0.42, 1.15, 0.0, 0.90), (-0.75, 1.25, 0.48, 0.82), (0.20, 1.35, 0.0, 0.85)]):
        money_sack(f"s5_bag_{k}", (cx + ox, oy, oz), scale=sc_, tex_file="sack_42k.png", coll=p_s5, rot_z=k * 0.12 - 0.1)
    sign_board("s5_banner", 2.35, 0.96, (cx - 0.3, 3.2, 2.85), os.path.join(TEX, "banner_42k.png"), coll=p_s5, posts=2.55)
    place_ph("wooden_crate_01", (cx + 1.8, 2.0, 0.0), height=0.65, rot_z=0.25, coll=p_s5)

    p_s6 = get_coll("Props_S6")
    # OBNOXIOUS cartoon mountain of $68,000 money sacks!
    s6_layout = [
        (0.0, 1.85, 0.0, 1.18), (-0.95, 1.9, 0.0, 1.06), (0.95, 1.9, 0.0, 1.06),
        (-0.52, 2.25, 0.0, 1.02), (0.52, 2.25, 0.0, 1.02),
        (-0.48, 2.02, 0.62, 0.98), (0.48, 2.02, 0.62, 0.98), (0.0, 2.28, 0.62, 0.96),
        (0.0, 2.1, 1.22, 1.08),
    ]
    for k, (ox, oy, oz, sc_) in enumerate(s6_layout):
        money_sack(f"s6_bag_{k}", (cx + ox, oy, oz), scale=sc_, tex_file="sack_68k.png", coll=p_s6, rot_z=(k % 3 - 1) * 0.14)
    sign_board("s6_banner", 2.65, 1.08, (cx, 3.05, 3.75), os.path.join(TEX, "banner_68k.png"), coll=p_s6, posts=3.40)
    # ALEX CO. growing kiosk / delivery cart to right
    m_teal = safe_tex_mat("alexco_teal", "weathered_planks", "#1f6d5a", size=1.0, rough=0.68)
    m_gold = flat_mat("alexco_gold", "#e2ad2e", rough=0.32, metal=0.65)
    box_obj("alexco_kiosk", (2.1, 1.2, 1.15), (cx + 2.85, 2.55, 0.58), m_teal, rot_z=-0.22, ink=0.02, coll=p_s6)
    box_obj("alexco_roof", (2.4, 1.5, 0.16), (cx + 2.85, 2.55, 2.52), m_gold, rot_z=-0.22, ink=0.018, coll=p_s6)
    for sx in (-0.9, 0.9):
        box_obj(f"alexco_post_{sx}", (0.10, 0.10, 1.35), (cx + 2.85 + sx * 0.97, 2.55 - 0.45, 1.80), m_gold, ink=0.01, coll=p_s6)
    sign_board("alexco_sign", 2.1, 0.74, (cx + 2.75, 1.92, 2.96), os.path.join(TEX, "sign_alex_co.png"), rot_z=-0.22, coll=p_s6)
    bunting_line("s6_bunt", (cx - 3.6, 3.5, 3.55), (cx + 3.8, 3.1, 3.45), sag=0.45, n_flags=14, coll=p_s6)

    p_s7 = get_coll("Props_S7")
    money_sack("s7_bag_d", (cx - 2.05, 2.1, 0.0), scale=0.88, tex_file="sack_42k.png", coll=p_s7, rot_z=-0.12)
    money_sack("s7_bag_a1", (cx + 2.05, 2.1, 0.0), scale=1.02, tex_file="sack_68k.png", coll=p_s7, rot_z=0.1)
    money_sack("s7_bag_a2", (cx + 2.55, 2.55, 0.0), scale=0.90, tex_file="sack_68k.png", coll=p_s7, rot_z=-0.12)
    sign_board("s7_alex_sign", 1.9, 0.68, (cx + 2.3, 3.3, 2.35), os.path.join(TEX, "sign_alex_co.png"), rot_z=-0.15, coll=p_s7, posts=2.0)

    return dict(S1=p_s1, S2=p_s2, S5=p_s5, S6=p_s6, S7=p_s7)


# ============================================================== SET 2: MARKET STREET (cx = 1000)
def build_market():
    cx = 1000.0
    c = get_coll("Set_Market")
    m_road = safe_tex_mat("mkt_road", "gravel_road", "#9d8d78", size=1.05, rough=0.88, bump=0.42, mottle=0.25)
    m_hill = safe_tex_mat("mkt_hill", "dry_ground_01", "#6d7d52", size=9.0, rough=0.95)
    m_brick = safe_tex_mat("mkt_brick", "castle_brick_01", "#9a5c46", size=1.8, rough=0.88, bump=0.32)
    m_plaster = safe_tex_mat("mkt_plaster", "white_plaster_rough_01", "#e8ddc6", size=2.0, rough=0.84)
    m_wood = safe_tex_mat("mkt_wood", "weathered_planks", "#7e5a3a", size=1.1, rough=0.82)
    m_blue = safe_tex_mat("mkt_blue", "rough_linen", "#2f5788", size=0.8, rough=0.88)
    m_cream = safe_tex_mat("mkt_cream", "rough_linen", "#f0e4c8", size=0.8, rough=0.88)

    terrain_and_hills("market", cx, 0.0, m_road, m_hill, coll=c, seed=2)

    # Background street storefronts
    for i, (dx, col_m, h_) in enumerate([(-6.5, m_brick, 5.4), (-1.5, m_plaster, 6.2), (3.5, m_brick, 5.8), (8.2, m_plaster, 5.2)]):
        box_obj(f"mkt_bldg_{i}", (4.6, 3.8, h_), (cx + dx, 8.6, h_ / 2), col_m, ink=0.03, coll=c)
        box_obj(f"mkt_corn_{i}", (4.8, 4.0, 0.34), (cx + dx, 8.6, h_ + 0.16), m_wood, ink=0.02, coll=c)

    # DANIEL'S GOODS stall centered at (cx, 2.5)
    box_obj("mkt_counter", (3.6, 1.0, 0.96), (cx - 0.1, 2.6, 0.48), m_wood, ink=0.02, coll=c)
    for sx in (-1.65, 1.45):
        box_obj(f"mkt_post_{sx}", (0.14, 0.14, 2.75), (cx + sx, 2.25, 1.38), m_wood, ink=0.015, coll=c)
        box_obj(f"mkt_postb_{sx}", (0.14, 0.14, 3.05), (cx + sx, 3.25, 1.52), m_wood, ink=0.015, coll=c)
    # Striped awning slats
    for k in range(7):
        ax = cx - 1.65 + k * 0.52
        box_obj(f"mkt_awn_{k}", (0.52, 1.75, 0.10), (ax, 2.65, 2.86), m_blue if k % 2 == 0 else m_cream, ink=0.01, coll=c)
    sign_board("mkt_daniel_sign", 2.45, 0.82, (cx - 0.1, 1.88, 3.38), os.path.join(TEX, "sign_daniel_goods.png"), coll=c)

    # Stacked Poly Haven crates & barrels representing Daniel's hard work
    place_ph("wooden_crate_01", (cx - 2.35, 1.75, 0.0), height=0.72, rot_z=0.12, coll=c)
    place_ph("wooden_crate_01", (cx - 2.32, 1.78, 0.72), height=0.58, rot_z=-0.2, coll=c)
    place_ph("wooden_crate_01", (cx + 1.95, 1.90, 0.0), height=0.68, rot_z=-0.18, coll=c)
    place_ph("barrel_03", (cx + 2.55, 2.45, 0.0), height=0.92, rot_z=0.5, coll=c)
    place_ph("barrel_03", (cx - 3.05, 2.35, 0.0), height=0.90, rot_z=1.1, coll=c)
    place_ph("painted_wooden_stool", (cx + 1.2, 1.15, 0.0), height=0.52, rot_z=0.3, coll=c)
    place_ph("street_lamp_01", (cx - 4.4, 4.2, 0.0), height=4.1, sub="dl_ph_models", coll=c)
    place_ph("street_lamp_01", (cx + 4.4, 4.2, 0.0), height=4.1, sub="dl_ph_models", coll=c)
    bunting_line("mkt_bunt", (cx - 5.2, 4.5, 4.1), (cx + 5.2, 4.5, 4.0), sag=0.6, n_flags=16, coll=c)
    scatter_grass(cx, 2.0, (-9.0, 9.0), (-3.5, 6.0), 14, 24, seed=22, coll=c, avoid_xy=[(cx, 1.2, 4.2)])


# ============================================================== SET 3: CITY PLAZA (cx = 2000)
def build_city():
    cx = 2000.0
    c = get_coll("Set_City")
    m_plaza = safe_tex_mat("city_plaza", "gravel_road", "#9d968a", size=1.05, rough=0.84, bump=0.40, mottle=0.22)
    m_hill = safe_tex_mat("city_hill", "dry_ground_01", "#6b7368", size=12.0, rough=0.95)
    m_brick = safe_tex_mat("city_brick", "castle_brick_01", "#a25442", size=2.0, rough=0.84)
    m_cream = safe_tex_mat("city_cream", "white_plaster_rough_01", "#ebe0c8", size=2.2, rough=0.82)
    m_teal = safe_tex_mat("city_teal", "white_plaster_rough_01", "#3a7d6c", size=2.0, rough=0.76)
    m_trim = safe_tex_mat("city_trim", "rough_wood", "#4a382c", size=1.0, rough=0.78)
    m_gold_win = flat_mat("city_win_gold", "#d6e6f0", rough=0.18, metal=0.25, emit=0.22)

    terrain_and_hills("city", cx, 0.0, m_plaza, m_hill, coll=c, seed=3)

    # Grand plaza buildings left & center (Cafe + FOR LEASE opportunity shop!)
    box_obj("city_bldg_l", (5.8, 4.4, 7.2), (cx - 4.8, 8.2, 3.6), m_brick, ink=0.03, coll=c)
    box_obj("city_bldg_l_corn", (6.1, 4.6, 0.36), (cx - 4.8, 8.2, 7.3), m_trim, ink=0.02, coll=c)
    sign_board("city_cafe_sign", 2.8, 1.05, (cx - 4.6, 5.92, 3.55), os.path.join(TEX, "sign_city_cafe.png"), coll=c)

    # Gleaming corner opportunity shop (center-right)
    box_obj("city_shop", (5.2, 4.6, 6.4), (cx + 1.4, 7.6, 3.2), m_teal, ink=0.03, coll=c)
    box_obj("city_shop_corn", (5.5, 4.8, 0.38), (cx + 1.4, 7.6, 6.5), m_cream, ink=0.022, coll=c)
    box_obj("city_shop_win", (3.6, 0.22, 2.2), (cx + 1.4, 5.26, 1.85), m_gold_win, ink=0.015, coll=c)
    sign_board("city_lease_sign", 3.1, 1.28, (cx + 1.4, 5.10, 3.92), os.path.join(TEX, "sign_for_lease.png"), coll=c)

    # Tall skyline block far right
    box_obj("city_bldg_r", (6.2, 4.6, 8.8), (cx + 7.6, 8.8, 4.4), m_cream, ink=0.03, coll=c)
    box_obj("city_bldg_r_corn", (6.5, 4.8, 0.40), (cx + 7.6, 8.8, 8.9), m_trim, ink=0.02, coll=c)

    # Street lamps, cafe props, framing tree
    place_ph("street_lamp_01", (cx - 2.6, 4.4, 0.0), height=4.4, sub="dl_ph_models", coll=c)
    place_ph("street_lamp_01", (cx + 4.4, 4.4, 0.0), height=4.4, sub="dl_ph_models", coll=c)
    place_ph("painted_wooden_stool", (cx - 3.6, 3.4, 0.0), height=0.52, rot_z=0.2, coll=c)
    place_ph("painted_wooden_stool", (cx - 4.7, 3.4, 0.0), height=0.52, rot_z=1.1, coll=c)
    place_ph("island_tree_02", (cx - 8.2, 5.5, 0.0), height=6.4, rot_z=1.4, coll=c)
    place_ph("barrel_03", (cx + 4.2, 3.6, 0.0), height=0.88, rot_z=0.7, coll=c)
    bunting_line("city_bunt", (cx - 5.8, 5.2, 6.2), (cx + 5.6, 4.9, 6.1), sag=0.45, n_flags=16, coll=c)


def set_beat_props(beat_props, active_key):
    """Toggle per-beat prop collections cleanly on hard cuts."""
    for k, coll in beat_props.items():
        show = (k == active_key)
        for o in coll.objects:
            o.hide_render = not show
            o.hide_viewport = not show


def build_all():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    render_settings()
    lights = setup_sky_and_lights()
    beat_props = build_yard()
    build_market()
    build_city()
    return lights, beat_props
