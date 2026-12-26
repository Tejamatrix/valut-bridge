import bpy
import os

PROJ = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992"
OUT = os.path.join(PROJ, "renders", "preview")
os.makedirs(OUT, exist_ok=True)

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'GPU'
scene.cycles.use_denoising = True
scene.cycles.denoiser = 'OPENIMAGEDENOISE'
scene.cycles.samples = 64
scene.render.resolution_x = 1280
scene.render.resolution_y = 720
scene.render.image_settings.file_format = 'PNG'
scene.render.film_transparent = False

# Ensure reference planes are hidden during studio renders
for o in bpy.data.collections["References"].objects:
    o.hide_render = True

preview_views = [
    ("Cam_Final_Front3Q",          "prev_front3q.png"),
    ("Cam_Final_Rear3Q",           "prev_rear3q.png"),
    ("Cam_Final_Side",             "prev_side.png"),
    ("Cam_Final_Top",              "prev_top.png"),
    ("Cam_Final_Wheel_Closeup",    "prev_wheel.png"),
    ("Cam_Final_Headlight_Closeup","prev_headlight.png"),
]

rendered = []
for cname, fname in preview_views:
    cam = bpy.data.objects.get(cname)
    if cam:
        scene.camera = cam
        out_p = os.path.join(OUT, fname)
        scene.render.filepath = out_p
        bpy.ops.render.render(write_still=True)
        rendered.append(out_p)

result = {"rendered": rendered}
