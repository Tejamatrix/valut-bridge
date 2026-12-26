import bpy
import os
import math
import sys
from mathutils import Vector

PROJ = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992"
OUT = os.path.join(PROJ, "renders", "final")
master_blend = os.path.join(PROJ, "Porsche_911_Turbo_S_992_FINAL.blend")

shot_arg = sys.argv[-1] if len(sys.argv) > 1 else "top"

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
scene.cycles.adaptive_threshold = 0.018
scene.cycles.samples = 256
# Auto-tile keeps peak VRAM super low on 4GB RTX 3050!
scene.cycles.use_auto_tile = True
scene.cycles.tile_size = 1024
scene.render.resolution_x = 3840
scene.render.resolution_y = 2160
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'

# Fix Top View camera framing: horizontal 16:9 nose-to-tail showing ENTIRE 4.535m car!
cam_top = bpy.data.objects.get("Cam_Final_Top")
if cam_top:
    cam_top.data.type = 'ORTHO'
    cam_top.data.ortho_scale = 5.25
    cam_top.location = (0.0, 0.0, 8.2)
    cam_top.rotation_euler = (0.0, 0.0, -math.pi / 2.0)

# Save updated master .blend with fixed Top View camera
if shot_arg == "top":
    bpy.ops.wm.save_as_mainfile(filepath=master_blend)

shots = {
    "top":       ("Cam_Final_Top",              "04_top_view_4k.png"),
    "paint":     ("Cam_Final_Paint_Closeup",    "06_chromatic_paint_closeup_4k.png"),
    "headlight": ("Cam_Final_Headlight_Closeup","07_headlight_closeup_4k.png"),
}
cname, fname = shots[shot_arg]
scene.camera = bpy.data.objects[cname]
out_p = os.path.join(OUT, fname)
scene.render.filepath = out_p
bpy.ops.render.render(write_still=True)
print(f"SAVED_4K: {out_p}")
