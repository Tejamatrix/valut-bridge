import bpy
import os

PROJ = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992"
OUT = os.path.join(PROJ, "renders", "final")
os.makedirs(OUT, exist_ok=True)

master_blend = os.path.join(PROJ, "Porsche_911_Turbo_S_992_FINAL.blend")
bpy.ops.wm.open_mainfile(filepath=master_blend)

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'
prefs.refresh_devices()
for dev in prefs.devices:
    dev.use = (dev.type == 'OPTIX')
scene.cycles.device = 'GPU'
scene.cycles.use_denoising = True
scene.cycles.denoiser = 'OPENIMAGEDENOISE'
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.015
scene.cycles.samples = 256
scene.cycles.max_bounces = 8
scene.cycles.diffuse_bounces = 4
scene.cycles.glossy_bounces = 4
scene.cycles.transmission_bounces = 6

# Final 4K UHD (3840 x 2160)
scene.render.resolution_x = 3840
scene.render.resolution_y = 2160
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.film_transparent = False

for o in bpy.data.collections["References"].objects:
    o.hide_render = True

# Re-save final settings right into master .blend
bpy.ops.wm.save_as_mainfile(filepath=master_blend)

final_shots = [
    ("Cam_Final_Front3Q",          "01_front_3q_4k.png"),
    ("Cam_Final_Rear3Q",           "02_rear_3q_4k.png"),
    ("Cam_Final_Side",             "03_side_profile_4k.png"),
    ("Cam_Final_Top",              "04_top_view_4k.png"),
    ("Cam_Final_Wheel_Closeup",    "05_wheel_closeup_4k.png"),
    ("Cam_Final_Paint_Closeup",    "06_chromatic_paint_closeup_4k.png"),
    ("Cam_Final_Headlight_Closeup","07_headlight_closeup_4k.png"),
]

for cname, fname in final_shots:
    cam = bpy.data.objects.get(cname)
    if cam:
        scene.camera = cam
        out_p = os.path.join(OUT, fname)
        scene.render.filepath = out_p
        bpy.ops.render.render(write_still=True)
        print(f"SAVED_4K: {out_p}")

print("ALL_4K_DONE")
