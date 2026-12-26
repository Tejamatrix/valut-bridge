"""02-two-brothers: Full Blender 5.3 / Cycles animation & render script.
Matches the uploaded 42.11s voiceover (1020 frames @ 24 fps, 1080x1920 vertical).
  --probe              render 7 key diagnostic stills (one per shot) for fast visual QA
  --start A --end B    render frame range (inclusive), default 1..1020
  --pct P              resolution percentage (default 50 -> 540x960, lanczos to 1080x1920 in assemble)
  --samples S          Cycles samples (default 8)
  --out DIR            output directory (default dbg/frames_final)
"""
import os, sys, math, argparse, json
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
RIG_DIR = os.path.join(HERE, "rig")
for p in (HERE, RIG_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

import sets_brothers as SB
import toonrig as TR

FPS = 24
NF = 1020  # 42.50s (42.11s VO + gentle moving hold)
WORDS = os.path.join(HERE, "audio", "vo_words.json")
AUDIO = os.path.join(HERE, "audio", "vo.mp3")

# Shot boundaries (inclusive, 1-indexed) aligned to audio/vo_words.json
SHOTS = [
    ("S1",   1,  142, "morning", "S1"),
    ("S2", 143,  320, "morning", "S2"),
    ("S3", 321,  400, "midday",  None),
    ("S4", 401,  560, "midday",  None),
    ("S5", 561,  658, "golden",  "S5"),
    ("S6", 659,  772, "golden",  "S6"),
    ("S7", 773, 1020, "sunset",  "S7"),
]


def shot_of(f):
    for name, a, b, mood, pkey in SHOTS:
        if a <= f <= b:
            return name, a, b, mood, pkey
    return SHOTS[-1]


def smootherstep(t):
    t = max(0.0, min(1.0, t))
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def ease_keys(keys, f):
    """keys: [(frame, (x,y,z), (lx,ly,lz), lens_mm), ...] with smootherstep easing per segment."""
    if f <= keys[0][0]:
        return Vector(keys[0][1]), Vector(keys[0][2]), keys[0][3]
    if f >= keys[-1][0]:
        return Vector(keys[-1][1]), Vector(keys[-1][2]), keys[-1][3]
    for i in range(len(keys) - 1):
        f0, p0, l0, ln0 = keys[i]
        f1, p1, l1, ln1 = keys[i + 1]
        if f0 <= f <= f1:
            t = smootherstep((f - f0) / max(1e-6, f1 - f0))
            return Vector(p0).lerp(Vector(p1), t), Vector(l0).lerp(Vector(l1), t), ln0 + (ln1 - ln0) * t
    return Vector(keys[-1][1]), Vector(keys[-1][2]), keys[-1][3]


# Move-land-hold camera choreography (eye level, never low look-up, readable sizes!)
CAM_KEYS = {
    "S1": [
        (1,   (0.0, -7.8, 1.48), (0.0, 1.2, 0.95), 29.0),   # WS establishing sunny yard
        (40,  (0.0, -6.2, 1.40), (0.0, 1.0, 0.92), 30.0),   # push-in keeping both brothers in frame!
        (68,  (-0.20, -5.8, 1.38), (-0.15, 1.0, 0.92), 31.0),  # mischievous Alex + Daniel watching
        (108, (0.20, -5.8, 1.38), (0.15, 1.0, 0.92), 31.0),    # glide to disciplined Daniel
        (142, (0.15, -6.1, 1.40), (0.10, 1.0, 0.92), 30.0),    # gentle hold
    ],
    "S2": [
        (143, (0.0, -8.8, 1.72), (0.0, 1.4, 1.50), 27.0),   # WS 20 yrs later (all 3 + $20k banner)
        (195, (0.0, -7.2, 1.68), (0.0, 1.2, 1.52), 28.0),   # land MS three-shot w/ $20k bags
        (238, (0.0, -6.9, 1.68), (0.0, 1.2, 1.55), 28.0),   # hold on bags
        (276, (0.0, -5.8, 1.74), (0.0, 1.2, 1.68), 30.0),   # gentle push to Father speaking
        (320, (0.05, -5.6, 1.74), (0.0, 1.2, 1.68), 30.0),  # alive hold
    ],
    "S3": [
        (321, (1000.0, -7.6, 1.68), (1000.0, 1.8, 1.62), 27.0),  # WS market stall
        (356, (999.8, -6.4, 1.64), (1000.0, 1.6, 1.58), 28.0),   # Daniel hustling, full sign readable
        (400, (1000.2, -6.2, 1.64), (1000.1, 1.6, 1.58), 28.0),  # track gently past sale
    ],
    "S4": [
        (401, (1998.8, -8.4, 1.74), (1999.5, 2.2, 1.75), 26.0),  # WS City Plaza, Alex strolling in
        (465, (2000.4, -7.2, 1.72), (2000.8, 2.4, 1.80), 27.0),  # follow Alex discovering FOR LEASE
        (500, (2000.5, -7.0, 1.72), (2000.9, 2.4, 1.80), 27.0),  # hold AHA beat
        (536, (2000.0, -9.2, 1.78), (2000.2, 1.8, 1.62), 24.0),  # pull out revealing skeptical onlookers
        (560, (1999.8, -9.5, 1.80), (2000.0, 1.8, 1.62), 24.0),  # hold reaction
    ],
    "S5": [
        (561, (-0.3, -8.2, 1.68), (-0.1, 1.4, 1.48), 28.0),  # WS golden afternoon return
        (608, (-0.3, -6.5, 1.64), (-0.2, 1.3, 1.48), 30.0),  # push to Daniel + $42k
        (658, (-0.2, -6.2, 1.64), (-0.1, 1.3, 1.48), 30.0),  # hold proud beat
    ],
    "S6": [
        (659, (0.35, -5.2, 1.64), (0.35, 1.2, 1.46), 34.0),  # start on grinning Alex
        (706, (0.45, -10.2, 1.86), (0.55, 1.8, 1.72), 23.0), # HUGE pull-out revealing $68k mountain + ALEX CO.!
        (772, (0.50, -10.6, 1.88), (0.60, 1.8, 1.72), 23.0), # hold jaw-drop reaction
    ],
    "S7": [
        (773, (0.0, -7.8, 1.72), (0.0, 1.2, 1.50), 29.0),    # warm sunset three-shot
        (825, (0.0, -5.2, 1.76), (0.0, 1.15, 1.62), 34.0),   # push to Father smiling & speaking
        (915, (0.04, -5.0, 1.76), (0.0, 1.15, 1.62), 34.0),  # gentle alive hold on quote
        (968, (0.0, -8.4, 1.76), (0.0, 1.4, 1.52), 27.0),    # pull out to final tableau
        (1020, (0.0, -8.9, 1.78), (0.0, 1.4, 1.54), 26.0),   # slow living moving hold (never frozen!)
    ],
}


def set_toon_vis(t, show):
    objs = [t.o_body, t.o_head, t.o_face, t.o_hat, t.o_tails] + list(t.limbs.values()) + list(t.hands.values()) + list(t.feet.values())
    for o in objs:
        if o is not None:
            o.hide_render = not show
            o.hide_viewport = not show
    if t._shadow:
        for _, sh in t._shadow:
            sh.hide_render = not show
            sh.hide_viewport = not show


def build_cast(key_obj, cam):
    cast = {}

    def mk(name, role, h, seed, root_fn):
        t = TR.Toon(name, role, h, key_obj, cam, seed=seed, root=root_fn, card_kw=dict(emit=1.08, lo=0.42, hi=1.22, lit=0.48, sat=1.28, val=1.04))
        cast[name] = t
        return t

    # ---- S1 Kids (Yard, cx=0)
    ak = mk("alex_kid", "alex_kid", 1.24, 10, lambda f: (-0.82 + 0.14 * math.sin(f * 0.18), 0.95, 0.0))
    dk = mk("daniel_kid", "daniel_kid", 1.26, 11, lambda f: (0.85, 0.98, 0.0))

    # ---- S2 Adults + Father (Yard, cx=0)
    s2_f = mk("s2_father", "father", 1.98, 12, lambda f: (0.0, 1.25, 0.0))
    s2_a = mk("s2_alex", "alex", 1.86, 13, lambda f: (-1.35, 1.05, 0.0))
    s2_d = mk("s2_daniel", "daniel", 1.88, 14, lambda f: (1.35, 1.05, 0.0))

    # ---- S3 Market (cx=1000)
    s3_d = mk("s3_daniel", "daniel", 1.88, 15, lambda f: (999.55 + 0.35 * math.sin((f - 321) * 0.12), 1.48, 0.0))
    s3_c = mk("s3_cust", "x11", 1.80, 16, lambda f: (1000.95, 1.05, 0.0))

    # ---- S4 City Plaza (cx=2000)
    def s4_alex_root(f):
        t = smootherstep((f - 401) / 62.0)
        return (1998.0 + t * 2.9, 1.55 + t * 0.45, 0.0)
    s4_a = mk("s4_alex", "alex", 1.86, 17, s4_alex_root)
    s4_e1 = mk("s4_ex1", "x23", 1.78, 18, lambda f: (1998.55, 1.05, 0.0))
    s4_e2 = mk("s4_ex2", "x37", 1.82, 19, lambda f: (1999.40, 1.35, 0.0))
    s4_e3 = mk("s4_ex3", "x52", 1.76, 20, lambda f: (2002.15, 1.00, 0.02))

    # ---- S5 Daniel $42k (Yard, cx=0)
    s5_d = mk("s5_daniel", "daniel", 1.88, 21, lambda f: (0.45, 1.15, 0.0))
    s5_f = mk("s5_father", "father", 1.98, 22, lambda f: (-1.45, 1.35, 0.0))

    # ---- S6 Alex $68k + ALEX CO. (Yard, cx=0)
    s6_a = mk("s6_alex", "alex", 1.88, 23, lambda f: (0.28, 1.00, 0.0))
    s6_d = mk("s6_daniel", "daniel", 1.88, 24, lambda f: (-1.55, 1.15, 0.0))
    s6_f = mk("s6_father", "father", 1.98, 25, lambda f: (-2.55, 1.55, 0.0))
    s6_w1 = mk("s6_wk1", "x71", 1.80, 26, lambda f: (2.25, 1.55, 0.0))
    s6_w2 = mk("s6_wk2", "x88", 1.82, 27, lambda f: (3.25, 1.75, 0.0))

    # ---- S7 Sunset Wisdom (Yard, cx=0)
    s7_f = mk("s7_father", "father", 1.98, 28, lambda f: (0.0, 1.22, 0.0))
    s7_d = mk("s7_daniel", "daniel", 1.88, 29, lambda f: (-1.38, 1.10, 0.0))
    s7_a = mk("s7_alex", "alex", 1.88, 30, lambda f: (1.38, 1.10, 0.0))

    # Map shot -> active toons
    shot_map = {
        "S1": [ak, dk],
        "S2": [s2_f, s2_a, s2_d],
        "S3": [s3_d, s3_c],
        "S4": [s4_a, s4_e1, s4_e2, s4_e3],
        "S5": [s5_d, s5_f],
        "S6": [s6_a, s6_d, s6_f, s6_w1, s6_w2],
        "S7": [s7_f, s7_d, s7_a],
    }

    # ================================================================ KEYFRAME ACTING
    # ---- S1 (1..142)
    ak.key(1, eo=0.85, mo_smile=0.75, mo_wide=1.0, brow=-0.06, aLx=-0.95, aLy=2.55, aRx=0.95, aRy=2.55)
    for k in range(1, 143, 14):
        up = (k // 14) % 2 == 0
        ak.key(k, hop=0.28 if up else 0.0, squash=1.08 if up else 0.92, lean=-10 if up else 8,
               aLx=-1.05 if up else -0.82, aLy=3.45 if up else 2.2,
               aRx=1.05 if up else 0.82, aRy=2.25 if up else 3.45,
               hat_lift=0.14 if up else 0.0)
    ak.key(44, eo=0.55, ew=0.2, mo_smile=0.95, mo_asym=0.65, brow=-0.10, red=0.12)
    ak.key(72, eo=0.85, mo_smile=0.7, mo_asym=0.4, brow=-0.04, red=0.0)

    dk.key(1, eo=0.85, mo_smile=0.35, brow=0.04, aLx=-0.78, aLy=2.15, aRx=0.82, aRy=2.30, lean=2)
    for k in range(15, 143, 18):
        nod = (k // 18) % 2 == 0
        dk.key(k, squash=0.97 if nod else 1.02, lean=4 if nod else -2, tilt=5 if nod else -3,
               aRx=0.95 if nod else 0.78, aRy=2.65 if nod else 2.20)
    dk.key(84, eo=0.9, mo_smile=0.55, brow=0.05)

    # ---- S2 (143..320) Father speaks 10.58-12.90s -> frames 255..311
    s2_f.speak([(10.50, 12.95)], t_offset=0.0, words_path=WORDS, audio_path=AUDIO, fps=FPS, gain=1.15, nf=NF)
    s2_f.key(143, eo=0.85, mo_smile=0.55, brow=0.02, aLx=-0.92, aLy=2.3, aRx=0.92, aRy=2.3)
    s2_f.key(188, lean=-4, aLx=-1.28, aLy=2.65, aRx=1.28, aRy=2.65, squash=1.04)  # handing money!
    s2_f.key(248, lean=2, aLx=-0.88, aLy=2.35, aRx=1.12, aRy=3.65, brow=-0.04, mo_smile=0.65)
    s2_f.key(282, lean=-3, aLx=-1.05, aLy=3.45, aRx=0.95, aRy=2.75, tilt=-4, hop=0.08)
    s2_f.key(320, lean=0, aLx=-0.85, aLy=2.45, aRx=0.98, aRy=2.85, mo_smile=0.7)

    s2_a.key(143, eo=0.8, mo_smile=0.7, mo_asym=0.5, aLx=-0.75, aLy=2.1, aRx=0.85, aRy=2.4)
    s2_a.key(205, hop=0.22, squash=1.08, eo=1.0, ew=0.6, mo_smile=0.95, aRx=1.05, aRy=3.55)
    s2_a.key(245, hop=0.0, squash=1.0, eo=0.65, mo_smile=0.85, aRx=0.85, aRy=2.55)
    s2_d.key(143, eo=0.85, mo_smile=0.35, brow=0.03, aLx=-0.78, aLy=2.1, aRx=0.78, aRy=2.2)
    s2_d.key(205, lean=-4, tilt=4, mo_smile=0.55, aLx=-0.95, aLy=2.65, aRx=0.95, aRy=2.65)
    s2_d.key(290, lean=3, tilt=-5, eo=0.85, mo_smile=0.45)

    # ---- S3 (321..400) Daniel tirelessly selling!
    s3_d.key(321, eo=0.85, mo_smile=0.3, brow=-0.04, sweat=1.0, fR=1.0, fL=1.0)
    for k in range(321, 401, 10):
        b = (k // 10) % 2 == 0
        s3_d.key(k, hop=0.14 if b else 0.0, squash=1.06 if b else 0.94, lean=8 if b else -6,
                 aLx=-0.88 if b else -1.15, aLy=2.85 if b else 2.25,
                 aRx=1.22 if b else 0.85, aRy=3.10 if b else 2.45)
    s3_c.key(321, eo=0.85, mo_smile=0.5, aLx=-1.05, aLy=2.7, aRx=0.75, aRy=2.1, dir=-1.0)
    s3_c.key(360, hop=0.14, mo_smile=0.8, aLx=-1.22, aLy=3.15)
    s3_c.key(400, hop=0.0, mo_smile=0.7, aLx=-0.95, aLy=2.6)

    # ---- S4 (401..560) Alex travels, AHA opportunity, onlookers doubt!
    s4_a.key(401, eo=0.85, mo_smile=0.7, dir=1.0, turn=0.25)
    for k in range(401, 466, 9):
        b = (k // 9) % 2 == 0
        s4_a.key(k, hop=0.18 if b else 0.0, squash=1.05 if b else 0.95, lean=6 if b else 2,
                 aLx=-0.82 if b else -0.68, aLy=2.35 if b else 2.0,
                 aRx=0.95 if b else 0.72, aRy=2.55 if b else 2.1)
    # AHA discovery at "discovered a business opportunity" (463..500)
    s4_a.key(468, turn=0.0, hop=0.35, squash=1.12, eo=1.0, ew=0.9, mo_smile=0.95, mo_open=0.5,
             brow=0.12, brow_lift=0.08, aLx=-1.15, aLy=3.85, aRx=1.15, aRy=3.95, hat_lift=0.18)
    s4_a.key(504, hop=0.0, squash=1.0, eo=0.75, ew=0.2, mo_smile=0.9, mo_open=0.05, aLx=-0.88, aLy=2.5, aRx=1.15, aRy=3.55)
    s4_a.key(560, lean=-4, eo=0.65, mo_smile=0.85, mo_asym=0.5, aRx=1.05, aRy=3.15)

    for e_, ph in ((s4_e1, 0), (s4_e2, 4), (s4_e3, 8)):
        e_.key(401, eo=0.7, mo_smile=-0.4, brow=-0.10, aLx=-0.78, aLy=2.2, aRx=0.78, aRy=2.2)
        for k in range(495, 561, 10):
            s = ((k + ph) // 10) % 2 == 0
            e_.key(k, tilt=-8 if s else 8, lean=-4 if s else 4, eo=0.6, mo_smile=-0.55, brow=-0.14,
                   aRx=1.08 if s else 0.75, aRy=3.15 if s else 2.45)

    # ---- S5 (561..658) Daniel returns with $42,000
    s5_d.key(561, eo=0.85, mo_smile=0.8, brow=0.04, sweat=1.0, aLx=-0.95, aLy=2.3, aRx=1.10, aRy=3.35)
    s5_d.key(600, hop=0.18, squash=1.07, eo=0.0, arc=1.0, mo_smile=0.95, aLx=-1.05, aLy=3.55, aRx=1.05, aRy=3.55)
    s5_d.key(658, hop=0.0, squash=1.0, eo=0.8, arc=0.0, mo_smile=0.85, aLx=-0.88, aLy=2.35, aRx=0.95, aRy=2.55)
    s5_f.key(561, eo=0.85, mo_smile=0.65, aRx=1.0, aRy=2.7)
    s5_f.key(615, tilt=-5, lean=4, eo=0.6, mo_smile=0.8)
    s5_f.key(658, tilt=0, lean=0, mo_smile=0.75)

    # ---- S6 (659..772) Alex returns with $68,000 + ALEX CO. -> Daniel shock take!
    s6_a.key(659, eo=0.65, mo_smile=0.95, mo_asym=0.45, aLx=-1.05, aLy=3.2, aRx=1.18, aRy=3.85)
    for k in range(675, 773, 14):
        b = (k // 14) % 2 == 0
        s6_a.key(k, hop=0.22 if b else 0.0, squash=1.08 if b else 0.94, lean=-6 if b else 5,
                 aLx=-1.18 if b else -0.92, aLy=3.75 if b else 2.85,
                 aRx=1.22 if b else 0.96, aRy=3.95 if b else 3.05, eo=0.0 if b else 0.75, arc=1.0 if b else 0.0)
    # Daniel classic jaw-drop shock take!
    s6_d.key(659, eo=0.85, mo_smile=0.45, aLx=-0.8, aLy=2.2, aRx=0.8, aRy=2.2)
    s6_d.key(694, hop=0.48, squash=1.14, eo=1.0, ew=1.0, mo_open=0.92, mo_smile=-0.45, mo_wide=0.85,
             brow=0.16, brow_lift=0.12, sweat=1.0, hat_lift=0.35, aLx=-1.15, aLy=3.7, aRx=1.15, aRy=3.7)
    s6_d.key(716, hop=0.0, squash=0.92, eo=1.0, ew=1.0, mo_open=0.82, mo_smile=-0.4, brow=0.16, sweat=1.0, hat_lift=0.05)
    s6_d.key(772, eo=1.0, ew=0.95, mo_open=0.65, mo_smile=-0.25, brow=0.14, sweat=1.0)
    # Father amazed grin
    s6_f.key(659, eo=0.85, mo_smile=0.65)
    s6_f.key(708, hop=0.20, eo=1.0, ew=0.65, mo_smile=0.95, mo_open=0.35, aLx=-1.05, aLy=3.4, aRx=1.05, aRy=3.4)
    s6_f.key(772, hop=0.0, eo=0.75, mo_smile=0.9, mo_open=0.0)
    # Happy cheering crew workers!
    for w_, ph in ((s6_w1, 0), (s6_w2, 6)):
        for k in range(660, 773, 12):
            b = ((k + ph) // 12) % 2 == 0
            w_.key(k, hop=0.26 if b else 0.0, eo=0.0 if b else 0.85, arc=1.0 if b else 0.0, mo_smile=0.95,
                   aLx=-1.1 if b else -0.82, aLy=3.95 if b else 2.6, aRx=1.1 if b else 0.82, aRy=3.95 if b else 2.6)

    # ---- S7 (773..1020) Father speaks 34.16-38.38s -> frames 821..922
    s7_f.speak([(34.10, 38.45)], t_offset=0.0, words_path=WORDS, audio_path=AUDIO, fps=FPS, gain=1.18, nf=NF)
    s7_f.key(773, eo=0.65, mo_smile=0.85, brow=0.04, aLx=-0.92, aLy=2.35, aRx=0.92, aRy=2.35)
    s7_f.key(822, lean=-2, tilt=-3, aLx=-1.15, aLy=3.05, aRx=0.95, aRy=2.55, mo_smile=0.9)
    s7_f.key(874, lean=3, tilt=3, aLx=-0.95, aLy=2.55, aRx=1.18, aRy=3.25, mo_smile=0.95)
    s7_f.key(928, lean=0, tilt=0, eo=0.6, mo_smile=0.9, aLx=-1.28, aLy=2.75, aRx=1.28, aRy=2.75)  # warm proud gesture
    s7_f.key(1020, eo=0.7, mo_smile=0.9, aLx=-1.12, aLy=2.55, aRx=1.12, aRy=2.55)

    s7_d.key(773, eo=0.8, mo_smile=0.6, aLx=-0.8, aLy=2.15, aRx=0.85, aRy=2.35)
    s7_d.key(940, eo=0.0, arc=0.9, mo_smile=0.85, lean=4, aRx=0.98, aRy=2.85)
    s7_d.key(1020, eo=0.75, arc=0.0, mo_smile=0.85, lean=2)
    s7_a.key(773, eo=0.8, mo_smile=0.8, aLx=-0.85, aLy=2.35, aRx=0.85, aRy=2.25)
    s7_a.key(940, eo=0.0, arc=0.9, mo_smile=0.95, lean=-4, aLx=-0.98, aLy=2.85)
    s7_a.key(1020, eo=0.75, arc=0.0, mo_smile=0.95, lean=-2)

    return cast, shot_map


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--probe", action="store_true")
    ap.add_argument("--start", type=int, default=1)
    ap.add_argument("--end", type=int, default=NF)
    ap.add_argument("--pct", type=int, default=50)
    ap.add_argument("--samples", type=int, default=8)
    ap.add_argument("--out", default=os.path.join(HERE, "dbg", "frames_final"))
    a = ap.parse_args(argv)
    a.out = os.path.abspath(a.out)
    os.makedirs(a.out, exist_ok=True)

    print("=== BUILDING SETS ===", flush=True)
    lights, beat_props = SB.build_all()
    SB.render_settings(samples=a.samples, w=1080, h=1920, pct=a.pct)
    sc = bpy.context.scene
    sc.render.use_persistent_data = True

    cd = bpy.data.cameras.new("MainCam")
    cd.sensor_width = 36.0
    cd.dof.use_dof = True
    cd.dof.aperture_fstop = 4.0
    cd.dof.aperture_blades = 7
    cam = bpy.data.objects.new("MainCam", cd)
    bpy.context.scene.collection.objects.link(cam)
    sc.camera = cam

    print("=== BUILDING CAST ===", flush=True)
    cast, shot_map = build_cast(lights["key"], cam)

    if a.probe:
        frames = [62, 275, 360, 480, 615, 725, 865]
    else:
        frames = list(range(a.start, a.end + 1))

    # Solve every toon across its active frames (needed for spring/blink/tail continuity!)
    print("=== SOLVING RIGS ===", flush=True)
    all_needed_faces = []
    toon_active_frames = {}
    for sname, sa, sb, _, _ in SHOTS:
        sframes = [f for f in range(sa, sb + 1)]
        for t in shot_map[sname]:
            t.solve(sframes)
            toon_active_frames[t.name] = [f for f in frames if sa <= f <= sb]
            if toon_active_frames[t.name]:
                all_needed_faces.append((t, toon_active_frames[t.name]))

    # Pre-paint ONLY needed (toon, frame) faces in ONE parallel pool (fast, md5-cached!)
    print("=== PAINTING FACES ===", flush=True)
    import hashlib, subprocess
    face_map = {}
    jobs = []
    faces_root = os.path.join(RIG_DIR, "faces")
    os.makedirs(faces_root, exist_ok=True)
    for t, frs in all_needed_faces:
        for f in frs:
            fp = t.face_fp(f)
            q = {k: (round(v / 0.02) * 0.02 if isinstance(v, float) else v) for k, v in sorted(fp.items())}
            q["_v"] = TR.MOUTH_V
            key = hashlib.md5(json.dumps(q, sort_keys=True).encode()).hexdigest()[:14]
            jobs.append(dict(role=t.role, key=key, fp=q, R=t.R))
            face_map[(t.name, f)] = os.path.join(faces_root, t.role, key + ".png")
    jp = os.path.join(faces_root, f"_jobs_{os.getpid()}.json")
    json.dump(jobs, open(jp, "w"))
    subprocess.run(["python", "-I", os.path.join(RIG_DIR, "toonparts.py"), "faces", jp, "-j", "8"], check=True)

    print(f"=== RENDERING {len(frames)} FRAMES ({a.pct}% @ {a.samples} spp) -> {a.out} ===", flush=True)
    for idx, f in enumerate(frames):
        out_p = os.path.join(a.out, f"f{f:04d}.png")
        if os.path.exists(out_p) and not a.probe:
            continue
        sname, sa, sb, mood, pkey = shot_of(f)
        SB.set_mood(lights, mood, (f - 1) / FPS)
        SB.set_beat_props(beat_props, pkey)

        loc, tgt, lens = ease_keys(CAM_KEYS[sname], f)
        cam.location = loc
        cam.rotation_euler = (tgt - loc).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = lens
        cam.data.dof.focus_distance = (tgt - loc).length
        bpy.context.view_layer.update()

        active_set = set(shot_map[sname])
        for t in cast.values():
            if t in active_set:
                set_toon_vis(t, True)
                t.pose(f, face_map.get((t.name, f)))
            else:
                set_toon_vis(t, False)

        sc.frame_set(f)
        sc.render.filepath = out_p
        bpy.ops.render.render(write_still=True)
        if idx % 20 == 0 or a.probe or idx == len(frames) - 1:
            print(f"  [{idx + 1}/{len(frames)}] f{f:04d} ({sname}) -> {os.path.basename(out_p)}", flush=True)

    print("=== DONE ===", flush=True)


if __name__ == "__main__":
    main()
