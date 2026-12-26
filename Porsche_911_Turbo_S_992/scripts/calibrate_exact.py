from PIL import Image, ImageDraw
import os

SRC = r"C:/Users/ktgg5/.gemini/antigravity/brain/74a3a895-8c73-4731-95cf-511bbee260ac/.user_uploaded/media_1797763569705_448bb0c0.jpg"
OUT = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992\references"
os.makedirs(OUT, exist_ok=True)

im = Image.open(SRC).convert("RGB")
W, H = im.size
px = im.load()

# Find exact thin gray vertical line between REAR and info panel (830..865)
def is_light_gray_vline(x):
    return sum(1 for y in range(10, 295) if 160 < sum(px[x, y])/3 < 235)

vline_scores = [(is_light_gray_vline(x), x) for x in range(820, 870)]
top_right_div = max(vline_scores)[1]
print(f"Dividers: top_mid=474, top_right={top_right_div}, horiz=306, bot_mid=542")

def find_car_bbox(x0, y0, x1, y1, bg_thresh=248):
    # Find tightest bbox containing non-white pixels (strict for car body + mirrors)
    minx, miny, maxx, maxy = x1, y1, x0, y0
    for y in range(y0, y1):
        for x in range(x0, x1):
            r, g, b = px[x, y]
            if r < bg_thresh or g < bg_thresh or b < bg_thresh:
                if x < minx: minx = x
                if x > maxx: maxx = x
                if y < miny: miny = y
                if y > maxy: maxy = y
    return (minx, miny, maxx, maxy)

# Restrict to car area (exclude dimension arrows/text)
b_front = find_car_bbox(85, 18, 418, 228, 240)
b_rear  = find_car_bbox(495, 18, top_right_div - 10, 232, 240)
b_side  = find_car_bbox(30, 325, 526, 483, 240)
b_top   = find_car_bbox(560, 320, 995, 520, 240)

# Find side view wheel centers by scanning dark tire region (y=400..478)
# Also measure exact tire bottom row (thick black horizontal run)
def find_wheel_centers_side():
    # Scan yellow caliper / rotor regions and outer tire darkness around x=80..200 and x=360..480
    def find_circle_x(xa, xb):
        # Find leftmost and rightmost dark tire pixels at mid-wheel height y=445
        darks = [x for x in range(xa, xb) if sum(px[x, 445])/3 < 80]
        return (min(darks), max(darks), (min(darks) + max(darks)) / 2.0)
    fl = find_circle_x(90, 195)
    rl = find_circle_x(355, 470)
    return fl, rl

fl, rl = find_wheel_centers_side()

# Tire bottom on side view: check pixels directly under wheels
def wheel_bottom_y(xc):
    ys = [y for y in range(440, 492) if sum(px[int(xc), y])/3 < 100]
    return max(ys)

def wheel_top_y(xc):
    # Inner fender/tire top at wheel center
    ys = [y for y in range(385, 445) if sum(px[int(xc), y])/3 < 65]
    return min(ys)

wb_fl_y = wheel_bottom_y(fl[2])
wb_rl_y = wheel_bottom_y(rl[2])
wt_fl_y = wheel_top_y(fl[2])
wt_rl_y = wheel_top_y(rl[2])

# Measure front & rear body width (excluding mirrors) at fender/wheel height
def width_at_y(x0, x1, y, thresh=230):
    xs = [x for x in range(x0, x1) if sum(px[x, y])/3 < thresh]
    return (min(xs), max(xs)) if xs else (x0, x1)

front_fender_w = width_at_y(85, 418, 165, 220)
front_tire_bot = max(y for y in range(180, 232) if sum(1 for x in range(95, 160) if sum(px[x, y])/3 < 80) > 15)
rear_tire_bot  = max(y for y in range(180, 235) if sum(1 for x in range(505, 575) if sum(px[x, y])/3 < 80) > 15)

# Top view body width excluding mirrors (at front fender x=640..660 and rear haunch x=860..900)
top_body_ys = [y for y in range(320, 520) if sum(px[865, y])/3 < 230]
top_mirror_ys = (b_top[1], b_top[3])
top_front_x = b_top[0]
top_rear_x = b_top[2]

# Print calibration summary
print("\n=== EXACT PIXEL CALIBRATION ===")
print(f"FRONT car+mirrors: {b_front} -> w={b_front[2]-b_front[0]}, h={b_front[3]-b_front[1]}, tire_bot={front_tire_bot}")
print(f"FRONT body (y=165): {front_fender_w} -> w={front_fender_w[1]-front_fender_w[0]} px")
print(f"REAR  car+mirrors: {b_rear}  -> w={b_rear[2]-b_rear[0]}, h={b_rear[3]-b_rear[1]}, tire_bot={rear_tire_bot}")
print(f"SIDE  car:         {b_side}  -> L={b_side[2]-b_side[0]}, H={b_side[3]-b_side[1]}")
print(f"SIDE  front wheel: x={fl[0]}..{fl[1]} center={fl[2]:.1f} dia_x={fl[1]-fl[0]} top={wt_fl_y} bot={wb_fl_y}")
print(f"SIDE  rear  wheel: x={rl[0]}..{rl[1]} center={rl[2]:.1f} dia_x={rl[1]-rl[0]} top={wt_rl_y} bot={wb_rl_y}")
print(f"SIDE  wheelbase:   {rl[2]-fl[2]:.1f} px (ratio wb/L = {(rl[2]-fl[2])/(b_side[2]-b_side[0]):.4f} vs real {2450/4535:.4f})")
print(f"TOP   car+mirrors: {b_top}   -> L={b_top[2]-b_top[0]}, W_mir={b_top[3]-b_top[1]}")
print(f"TOP   rear body y: {min(top_body_ys)}..{max(top_body_ys)} -> W_body={max(top_body_ys)-min(top_body_ys)} px")

# Compute real-world meters/pixel for each view
L_REAL = 4.535
W_BODY_REAL = 1.852
W_MIR_REAL = 2.024
H_REAL = 1.303
WB_REAL = 2.450

print("\n=== SCALE CHECK (m/px) ===")
print(f"FRONT height: {H_REAL / (front_tire_bot - b_front[1]):.6f} | width(body): {W_BODY_REAL / (front_fender_w[1]-front_fender_w[0]):.6f} | width(mir): {W_MIR_REAL / (b_front[2]-b_front[0]):.6f}")
print(f"REAR  height: {H_REAL / (rear_tire_bot - b_rear[1]):.6f} | width(mir):  {W_MIR_REAL / (b_rear[2]-b_rear[0]):.6f}")
print(f"SIDE  length: {L_REAL / (b_side[2]-b_side[0]):.6f} | height:      {H_REAL / (max(wb_fl_y, wb_rl_y) - b_side[1]):.6f} | wb: {WB_REAL / (rl[2]-fl[2]):.6f}")
print(f"TOP   length: {L_REAL / (b_top[2]-b_top[0]):.6f} | width(mir):  {W_MIR_REAL / (b_top[3]-b_top[1]):.6f} | width(body): {W_BODY_REAL / (max(top_body_ys)-min(top_body_ys)):.6f}")

# Save clean tight crops with small uniform padding AND exact metadata for Blender image planes
def save_calibrated(name, box):
    x0, y0, x1, y1 = box
    crop = im.crop((x0, y0, x1 + 1, y1 + 1))
    path = os.path.join(OUT, f"ref_{name}_cal.png")
    crop.save(path)
    return path

save_calibrated("front", (b_front[0], b_front[1], b_front[2], front_tire_bot))
save_calibrated("rear",  (b_rear[0],  b_rear[1],  b_rear[2],  rear_tire_bot))
save_calibrated("side",  (b_side[0],  b_side[1],  b_side[2],  max(wb_fl_y, wb_rl_y)))
save_calibrated("top",   (b_top[0],   b_top[1],   b_top[2],   b_top[3]))

# Also trace exact SIDE and TOP silhouette profiles as normalized JSON so our lofting matches the image pixel-for-pixel!
import json

# Side view: for every x from front tip to rear tip, find top edge y and bottom edge y (car silhouette)
side_top = []
side_bot = []
sx0, sy0, sx1, sy1 = b_side[0], b_side[1], b_side[2], max(wb_fl_y, wb_rl_y)
sL = sx1 - sx0
sH = sy1 - sy0
for i in range(41):
    u = i / 40.0
    x = int(round(sx0 + u * sL))
    ys = [y for y in range(sy0, sy1 + 1) if sum(px[x, y])/3 < 238]
    if ys:
        yt, yb = min(ys), max(ys)
        side_top.append((round(u, 4), round((sy1 - yt) / sH * H_REAL, 4)))
        side_bot.append((round(u, 4), round((sy1 - yb) / sH * H_REAL, 4)))

# Top view: for every x from front tip to rear tip, find half-width (symmetric average)
top_halfw = []
tx0, ty0, tx1, ty1 = b_top
tL = tx1 - tx0
tcy = (ty0 + ty1) / 2.0
tW = ty1 - ty0
for i in range(41):
    u = i / 40.0
    x = int(round(tx0 + u * tL))
    ys = [y for y in range(ty0, ty1 + 1) if sum(px[x, y])/3 < 238]
    if ys:
        # Take min/max around centerline
        hw_px = ((max(ys) - min(ys)) / 2.0)
        top_halfw.append((round(u, 4), round(hw_px / tW * W_MIR_REAL, 4)))

# Save calibration JSON
cal = {
    "dims": {"length": L_REAL, "width_body": W_BODY_REAL, "width_mirrors": W_MIR_REAL, "height": H_REAL, "wheelbase": WB_REAL},
    "front_box": [b_front[0], b_front[1], b_front[2], front_tire_bot],
    "rear_box":  [b_rear[0],  b_rear[1],  b_rear[2],  rear_tire_bot],
    "side_box":  [sx0, sy0, sx1, sy1],
    "top_box":   [tx0, ty0, tx1, ty1],
    "front_wheel_u": round((fl[2] - sx0) / sL, 4),
    "rear_wheel_u":  round((rl[2] - sx0) / sL, 4),
    "front_wheel_dia_m": round((fl[1] - fl[0]) / sL * L_REAL, 4),
    "rear_wheel_dia_m":  round((rl[1] - rl[0]) / sL * L_REAL, 4),
    "side_top_profile": side_top,
    "side_bot_profile": side_bot,
    "top_halfw_profile": top_halfw,
}
with open(os.path.join(OUT, "calibration.json"), "w") as f:
    json.dump(cal, f, indent=2)

# Visual verification overlay
dbg = im.copy()
dr = ImageDraw.Draw(dbg)
for box, col in [
    ((b_front[0], b_front[1], b_front[2], front_tire_bot), (255, 0, 0)),
    ((b_rear[0],  b_rear[1],  b_rear[2],  rear_tire_bot),  (0, 180, 0)),
    ((sx0, sy0, sx1, sy1),                                 (0, 100, 255)),
    ((tx0, ty0, tx1, ty1),                                 (255, 140, 0)),
]:
    dr.rectangle(box, outline=col, width=2)
# Mark wheel centers
for xc, yc in [(fl[2], (wt_fl_y+wb_fl_y)/2), (rl[2], (wt_rl_y+wb_rl_y)/2)]:
    dr.ellipse([xc-5, yc-5, xc+5, yc+5], outline=(255, 0, 255), width=2)
dbg.save(os.path.join(OUT, "debug_calibrated.png"))
print("\nFront wheel u:", cal["front_wheel_u"], "dia:", cal["front_wheel_dia_m"], "m")
print("Rear  wheel u:", cal["rear_wheel_u"],  "dia:", cal["rear_wheel_dia_m"], "m")
