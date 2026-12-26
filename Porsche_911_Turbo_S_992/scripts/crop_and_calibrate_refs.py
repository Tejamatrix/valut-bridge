from PIL import Image, ImageDraw
import os

SRC = r"C:/Users/ktgg5/.gemini/antigravity/brain/74a3a895-8c73-4731-95cf-511bbee260ac/.user_uploaded/media_1797763569705_448bb0c0.jpg"
OUT = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992\references"
os.makedirs(OUT, exist_ok=True)

im = Image.open(SRC).convert("RGB")
W, H = im.size
px = im.load()

# Find top divider between REAR and info panel (x > 760, y < 306)
best_x = None
best_score = 0
for x in range(780, 900):
    cnt = sum(1 for y in range(0, 306) if sum(px[x, y]) / 3 < 200)
    if cnt > best_score:
        best_score = cnt
        best_x = x
print(f"Top right divider: x={best_x} ({best_score}/306)")

# Also check exact bbox of each quadrant:
panels = {
    "front": (0, 0, 473, 305),
    "rear": (475, 0, best_x - 1, 305),
    "side": (0, 307, 541, H - 1),
    "top": (543, 307, W - 1, H - 1),
}

# Helper to find car body bounding box (ignore thin annotation lines, focus on dark/mid pixels with thick runs)
def save_and_measure(name, box):
    crop = im.crop(box)
    cw, ch = crop.size
    cpx = crop.load()
    # Find largest dark-connected region or row/col counts with >= 15 non-white pixels (car silhouette vs thin dim lines)
    def is_fg(r, g, b):
        return (r + g + b) / 3 < 238
    row_counts = [sum(1 for x in range(cw) if is_fg(*cpx[x, y])) for y in range(ch)]
    col_counts = [sum(1 for y in range(ch) if is_fg(*cpx[x, y])) for x in range(cw)]
    # Exclude label boxes at bottom (find vertical gap above label text)
    if name in ("front", "rear"):
        min_row = 30
        min_col = 40
        ys = [y for y in range(ch - 80) if row_counts[y] > min_row]
        xs = [x for x in range(cw) if sum(1 for y in range(min(ys), max(ys)+1) if is_fg(*cpx[x, y])) > 8]
    elif name == "side":
        ys = [y for y in range(ch - 105) if row_counts[y] > 18]
        # Exclude bottom text region
        xs = [x for x in range(cw) if sum(1 for y in range(min(ys), max(ys)+1) if is_fg(*cpx[x, y])) > 6]
    else:  # top
        ys = [y for y in range(ch - 50) if row_counts[y] > 20]
        xs = [x for x in range(cw) if sum(1 for y in range(min(ys), max(ys)+1) if is_fg(*cpx[x, y])) > 12]

    # Tighter car body measurement excluding isolated text/arrow rows
    # Print density profile summary
    x0, x1 = min(xs), max(xs)
    y0, y1 = min(ys), max(ys)

    # Save raw crop AND a tight crop centered on the car with exact known padding
    crop.save(os.path.join(OUT, f"ref_{name}_panel.png"))
    tight = crop.crop((x0, y0, x1 + 1, y1 + 1))
    tight.save(os.path.join(OUT, f"ref_{name}_tight.png"))
    print(f"{name:5s}: panel={box} ({cw}x{ch}) | car_px=({x0},{y0})-({x1},{y1}) size={x1-x0+1}x{y1-y0+1}")
    return (x0, y0, x1, y1, cw, ch)

stats = {n: save_and_measure(n, b) for n, b in panels.items()}

# Also draw debug grid on original panels to visually confirm exact pixel boundaries
dbg = im.copy()
dr = ImageDraw.Draw(dbg)
for name, (px0, py0, px1, py1) in panels.items():
    x0, y0, x1, y1, _, _ = stats[name]
    dr.rectangle([px0 + x0, py0 + y0, px0 + x1, py0 + y1], outline=(255, 0, 0), width=2)
dbg.save(os.path.join(OUT, "debug_bboxes.png"))
print("Saved debug_bboxes.png")
