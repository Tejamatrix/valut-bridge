"""Hand-painted world signage & prop textures for 02-two-brothers (PIL only).
All story text is painted INTO the world (never floating UI text)."""
import os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, "tex")
os.makedirs(TEX, exist_ok=True)


def _font(size, bold=True):
    candidates = [
        r"C:\Windows\Fonts\ROCKEB.TTF",
        r"C:\Windows\Fonts\COOPBL.TTF",
        r"C:\Windows\Fonts\ariblk.ttf",
        r"C:\Windows\Fonts\impact.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
    ] if bold else [
        r"C:\Windows\Fonts\ROCK.TTF",
        r"C:\Windows\Fonts\georgia.ttf",
        r"C:\Windows\Fonts\arial.ttf",
    ]
    for p in candidates:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def _wood_bg(w, h, base=(168, 128, 86), seed=1, planks=3):
    rng = random.Random(seed)
    np.random.seed(seed)
    y = np.linspace(0, 1, h)[:, None]
    x = np.linspace(0, 1, w)[None, :]
    grain = np.sin(y * 110 + np.sin(x * 8 + seed) * 2.5) * 0.045 + np.sin(y * 240 + seed) * 0.025
    speck = np.random.normal(0, 0.022, (h, w))
    arr = np.zeros((h, w, 3), np.float32)
    for c in range(3):
        arr[..., c] = base[c] * (1.0 + grain + speck)
    if planks > 1:
        for k in range(1, planks):
            yy = int(h * k / planks)
            arr[max(0, yy - 3):min(h, yy + 3), :] *= 0.42
            if k % 2 == 0:
                lo = max(0, yy)
                hi = min(h, int(h * (k + 1) / planks))
                arr[lo:hi, :] *= rng.uniform(0.92, 1.07)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")


def _vignette_border(im, border_col=(24, 18, 28), bw=14):
    d = ImageDraw.Draw(im)
    w, h = im.size
    d.rectangle([0, 0, w - 1, h - 1], outline=border_col, width=bw)
    d.rectangle([bw + 8, bw + 8, w - bw - 9, h - bw - 9], outline=(62, 44, 30), width=4)
    return im


def _fit_font(d, text, max_w, start_sz, stroke_w=3):
    sz = start_sz
    while sz > 18:
        f = _font(sz)
        bb = d.textbbox((0, 0), text, font=f, stroke_width=stroke_w)
        if (bb[2] - bb[0]) <= max_w:
            return f
        sz -= 4
    return _font(18)


def _center_text(d, box, text, fnt, fill, stroke_fill=(20, 16, 24), stroke_w=0):
    x0, y0, x1, y1 = box
    bb = d.textbbox((0, 0), text, font=fnt, stroke_width=stroke_w)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    tx = (x0 + x1 - tw) / 2 - bb[0]
    ty = (y0 + y1 - th) / 2 - bb[1]
    d.text((tx, ty), text, font=fnt, fill=fill, stroke_width=stroke_w, stroke_fill=stroke_fill)


def make_sign(name, w, h, lines, bg=(242, 230, 198), border=(28, 22, 32), fg=(32, 24, 34), sub_fg=(148, 38, 32), wood=True, seed=1):
    im = _wood_bg(w, h, bg, seed=seed, planks=3 if wood else 1)
    d = ImageDraw.Draw(im)
    pad = 58
    max_w = w - pad * 2
    # Corner rivets / bolts
    for cx, cy in ((32, 32), (w - 32, 32), (32, h - 32), (w - 32, h - 32)):
        d.ellipse([cx - 10, cy - 10, cx + 10, cy + 10], fill=(70, 60, 56), outline=(22, 18, 24), width=3)
    if len(lines) == 1:
        f1 = _fit_font(d, lines[0], max_w, int(h * 0.44), stroke_w=4)
        _center_text(d, (pad, 24, w - pad, h - 24), lines[0], f1, fg, stroke_w=4)
    elif len(lines) == 2:
        f1 = _fit_font(d, lines[0], max_w, int(h * 0.34), stroke_w=3)
        f2 = _fit_font(d, lines[1], max_w, int(h * 0.22), stroke_w=2)
        _center_text(d, (pad, 28, w - pad, int(h * 0.56)), lines[0], f1, fg, stroke_w=3)
        _center_text(d, (pad, int(h * 0.54), w - pad, h - 28), lines[1], f2, sub_fg, stroke_w=2)
    else:
        f1 = _fit_font(d, lines[0], max_w, int(h * 0.27), stroke_w=3)
        f2 = _fit_font(d, lines[1], max_w, int(h * 0.19), stroke_w=2)
        f3 = _fit_font(d, lines[2], max_w, int(h * 0.19), stroke_w=2)
        _center_text(d, (pad, 24, w - pad, int(h * 0.44)), lines[0], f1, fg, stroke_w=3)
        _center_text(d, (pad, int(h * 0.42), w - pad, int(h * 0.70)), lines[1], f2, sub_fg, stroke_w=2)
        _center_text(d, (pad, int(h * 0.68), w - pad, h - 26), lines[2], f3, fg, stroke_w=2)
    _vignette_border(im, border, bw=14)
    out = os.path.join(TEX, name)
    im.save(out)
    print("painted", out)
    return out


def make_money_sack_tex(name, label, base=(208, 178, 128), ink=(30, 68, 36), seed=1):
    w, h = 512, 512
    im = _wood_bg(w, h, base, seed=seed, planks=1)
    # Burlap weave lines
    arr = np.asarray(im, np.float32)
    xs = np.arange(w)[None, :]
    ys = np.arange(h)[:, None]
    weave = (np.sin(xs * 0.9) * np.sin(ys * 0.9)) * 8.0
    arr = np.clip(arr + weave[..., None], 0, 255).astype(np.uint8)
    im = Image.fromarray(arr, "RGB")
    d = ImageDraw.Draw(im)
    # Big hand-painted emblem in center
    f_big = _font(118)
    f_lbl = _font(64)
    _center_text(d, (40, 120, w - 40, 290), "$", f_big, ink, stroke_fill=(20, 32, 22), stroke_w=4)
    _center_text(d, (20, 270, w - 20, 390), label, f_lbl, (26, 22, 30), stroke_fill=(240, 228, 198), stroke_w=3)
    out = os.path.join(TEX, name)
    im.save(out)
    print("painted", out)
    return out


def make_money_banner(name, amount, subtitle, bg=(248, 236, 196), accent=(24, 110, 56), seed=5):
    w, h = 1024, 420
    im = _wood_bg(w, h, bg, seed=seed, planks=1)
    d = ImageDraw.Draw(im)
    d.rectangle([18, 18, w - 18, h - 18], outline=accent, width=16)
    d.rectangle([38, 38, w - 38, h - 38], outline=(32, 24, 34), width=5)
    f_amt = _font(156)
    f_sub = _font(64)
    _center_text(d, (50, 48, w - 50, 265), amount, f_amt, accent, stroke_fill=(18, 24, 18), stroke_w=5)
    _center_text(d, (50, 255, w - 50, 378), subtitle, f_sub, (34, 24, 30), stroke_w=2)
    out = os.path.join(TEX, name)
    im.save(out)
    print("painted", out)
    return out


def make_all():
    make_sign("sign_daniel_goods.png", 1024, 360, ["DANIEL'S GOODS", "HONEST QUALITY • FAIR PRICES"], bg=(58, 86, 128), fg=(248, 238, 210), sub_fg=(240, 206, 122), seed=11)
    make_sign("sign_for_lease.png", 1024, 420, ["FOR LEASE", "PRIME CORNER SHOP!", "HUGE OPPORTUNITY"], bg=(246, 224, 112), fg=(178, 28, 28), sub_fg=(24, 22, 34), wood=False, seed=12)
    make_sign("sign_alex_co.png", 1024, 360, ["ALEX CO.", "EST. 6 MONTHS AGO"], bg=(26, 108, 86), fg=(252, 232, 148), sub_fg=(246, 244, 236), seed=13)
    make_sign("sign_city_cafe.png", 768, 320, ["GRAND PLAZA", "CAFE & TRAVEL"], bg=(138, 52, 44), fg=(250, 238, 212), sub_fg=(242, 208, 128), seed=14)
    make_sign("sign_books.png", 512, 360, ["LEDGER", "GOALS & PLANS"], bg=(42, 62, 102), fg=(246, 236, 198), sub_fg=(218, 190, 122), wood=False, seed=15)
    make_money_sack_tex("sack_20k.png", "$20,000", base=(212, 182, 130), ink=(28, 86, 42), seed=20)
    make_money_sack_tex("sack_42k.png", "$42,000", base=(206, 178, 124), ink=(26, 76, 108), seed=42)
    make_money_sack_tex("sack_68k.png", "$68,000", base=(228, 194, 116), ink=(24, 96, 40), seed=68)
    make_money_banner("banner_20k.png", "$20,000", "EACH — DOUBLE IT!", bg=(248, 236, 196), accent=(36, 98, 50), seed=31)
    make_money_banner("banner_42k.png", "$42,000", "DANIEL'S RESULT", bg=(236, 242, 250), accent=(36, 76, 132), seed=32)
    make_money_banner("banner_68k.png", "$68,000", "ALEX CO. + GROWING!", bg=(252, 238, 182), accent=(22, 114, 52), seed=33)


if __name__ == "__main__":
    make_all()
