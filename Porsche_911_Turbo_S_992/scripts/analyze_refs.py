from PIL import Image
import os

SRC = r"C:/Users/ktgg5/.gemini/antigravity/brain/74a3a895-8c73-4731-95cf-511bbee260ac/.user_uploaded/media_1797763569705_448bb0c0.jpg"
OUT = r"C:\Users\ktgg5\OneDrive\Desktop\Porsche_911_Turbo_S_992\references"
os.makedirs(OUT, exist_ok=True)

im = Image.open(SRC).convert("RGB")
W, H = im.size
px = im.load()

print(f"Image size: {W} x {H}")

# Find horizontal separator lines (thin dark/gray rules across width)
def row_dark_frac(y, x0=0, x1=W):
    cnt = 0
    for x in range(x0, x1):
        r, g, b = px[x, y]
        if (r + g + b) / 3 < 200:
            cnt += 1
    return cnt / max(1, (x1 - x0))

def col_dark_frac(x, y0=0, y1=H):
    cnt = 0
    for y in range(y0, y1):
        r, g, b = px[x, y]
        if (r + g + b) / 3 < 200:
            cnt += 1
    return cnt / max(1, (y1 - y0))

print("\nStrong horizontal divider rows:")
for y in range(H):
    f = row_dark_frac(y)
    if f > 0.6:
        print(f"  y={y}: {f:.2f}")

print("\nStrong vertical divider cols (top half 0..290):")
for x in range(W):
    f = col_dark_frac(x, 0, 290)
    if f > 0.6:
        print(f"  x={x}: {f:.2f}")

print("\nStrong vertical divider cols (bottom half 290..576):")
for x in range(W):
    f = col_dark_frac(x, 290, H)
    if f > 0.6:
        print(f"  x={x}: {f:.2f}")
