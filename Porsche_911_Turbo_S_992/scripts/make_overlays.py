from PIL import Image, ImageDraw
import os

PROJ = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992"
REFS = os.path.join(PROJ, "references")
CLAY = os.path.join(PROJ, "renders", "clay")
OUT = os.path.join(CLAY, "overlays")
os.makedirs(OUT, exist_ok=True)

pairs = [
    ("front", "ref_front_cal.png", "clay_front.png"),
    ("rear",  "ref_rear_cal.png",  "clay_rear.png"),
    ("side",  "ref_side_cal.png",  "clay_side.png"),
    ("top",   "ref_top_cal.png",   "clay_top.png"),
]

# Create both individual 50% overlays and a single 2x2 verification board!
tiles = {}
for name, rf, cf in pairs:
    r_img = Image.open(os.path.join(REFS, rf)).convert("RGBA")
    c_img = Image.open(os.path.join(CLAY, cf)).convert("RGBA")
    # Match exact pixel dimensions of clay render
    w, h = c_img.size
    r_res = r_img.resize((w, h), Image.Resampling.LANCZOS)

    # Create tinted clay overlay (cyan/blue tint over white/reference so deviations JUMP out!)
    r, g, b, a = c_img.split()
    tint_mask = Image.new("RGBA", (w, h), (0, 175, 255, 140))
    # Combine clay luminance with cyan tint where car alpha > 0
    alpha_blend = a.point(lambda px: int(px * 0.58))
    clay_ov = Image.composite(Image.blend(c_img, tint_mask, 0.45), Image.new("RGBA", (w, h), (0, 0, 0, 0)), a)
    clay_ov.putalpha(alpha_blend)
    comp = Image.alpha_composite(r_res, clay_ov).convert("RGB")
    comp.save(os.path.join(OUT, f"overlay_{name}.png"))

    # Also save solid clay on neutral dark-grey bg for inspecting pure surface form
    bg = Image.new("RGBA", (w, h), (225, 228, 232, 255))
    solid = Image.alpha_composite(bg, c_img).convert("RGB")
    solid.save(os.path.join(OUT, f"solid_{name}.png"))
    tiles[name] = (comp, solid)

# Assemble 2x2 contact sheet (top: overlays front/rear/side/top, bottom: solid clay)
BW, BH = 1600, 960
board = Image.new("RGB", (BW, BH), (32, 34, 38))
dr = ImageDraw.Draw(board)

layout = [
    ("front", (20,  20,  780, 460), tiles["front"][0]),
    ("rear",  (820, 20, 1580, 460), tiles["rear"][0]),
    ("side",  (20, 490,  780, 940), tiles["side"][0]),
    ("top",   (820, 490, 1580, 940), tiles["top"][0]),
]
for label, (x0, y0, x1, y1), img in layout:
    tw, th = x1 - x0, y1 - y0
    scale = min(tw / img.width, th / img.height)
    nw, nh = int(img.width * scale), int(img.height * scale)
    rs = img.resize((nw, nh), Image.Resampling.LANCZOS)
    px = x0 + (tw - nw) // 2
    py = y0 + (th - nh) // 2
    board.paste(rs, (px, py))
    dr.text((x0 + 8, y0 + 4), f"{label.upper()} OVERLAY (blue=3D model)", fill=(255, 255, 255))

board_path = os.path.join(OUT, "clay_overlay_board.png")
board.save(board_path)
print("Saved", board_path)

# Also solid clay 2x2 board
sboard = Image.new("RGB", (BW, BH), (32, 34, 38))
sdr = ImageDraw.Draw(sboard)
for label, (x0, y0, x1, y1), img in [
    ("front", (20,  20,  780, 460), tiles["front"][1]),
    ("rear",  (820, 20, 1580, 460), tiles["rear"][1]),
    ("side",  (20, 490,  780, 940), tiles["side"][1]),
    ("top",   (820, 490, 1580, 940), tiles["top"][1]),
]:
    tw, th = x1 - x0, y1 - y0
    scale = min(tw / img.width, th / img.height)
    nw, nh = int(img.width * scale), int(img.height * scale)
    rs = img.resize((nw, nh), Image.Resampling.LANCZOS)
    sboard.paste(rs, (x0 + (tw - nw) // 2, y0 + (th - nh) // 2))
    sdr.text((x0 + 8, y0 + 4), f"{label.upper()} CLAY", fill=(255, 255, 255))
spath = os.path.join(OUT, "clay_solid_board.png")
sboard.save(spath)
print("Saved", spath)
