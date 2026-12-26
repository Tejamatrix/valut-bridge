"""Assemble 02-two-brothers frames + voiceover + optional burned-in 1-2 word Rick-style captions."""
import os, sys, json, subprocess, re

HERE = os.path.dirname(os.path.abspath(__file__))
AUDIO = os.path.join(HERE, "audio", "vo.mp3")
WORDS = os.path.join(HERE, "audio", "vo_words.json")
CLIPS = os.path.join(HERE, "clips")
os.makedirs(CLIPS, exist_ok=True)


def _ass_time(t):
    t = max(0.0, float(t))
    h = int(t // 3600)
    m = int((t % 3600) // 60)
    s = t % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def write_ass(words_path, ass_path, max_words=2):
    words = json.load(open(words_path, encoding="utf-8"))
    # Group into crisp 1-2 word chunks (split on punctuation or max_words)
    chunks = []
    cur = []
    for wd in words:
        cur.append(wd)
        txt = wd["w"]
        if len(cur) >= max_words or txt.endswith((".", ",", "!", "?", ";", ":", '"', "\u201d")):
            chunks.append(cur)
            cur = []
    if cur:
        chunks.append(cur)

    header = """[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Rick,Impact,82,&H00FFFFFF,&H0000FFFF,&H0022161B,&H80000000,-1,0,0,0,100,100,1,0,1,6,3,2,60,60,520,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = [header]
    for i, ch in enumerate(chunks):
        s = ch[0]["s"]
        e = ch[-1]["e"]
        if i + 1 < len(chunks):
            e = min(e + 0.14, chunks[i + 1][0]["s"])
        else:
            e = e + 0.25
        e = max(s + 0.12, e)
        label = " ".join(w["w"].strip('"\u201c\u201d') for w in ch).upper()
        # Subtle punch-in pop on each chunk (0% -> 108% -> 100%)
        fx = r"{\fscx108\fscy108\t(0,80,\fscx100\fscy100)}"
        lines.append(f"Dialogue: 0,{_ass_time(s)},{_ass_time(e)},Rick,,0,0,0,,{fx}{label}\n")

    with open(ass_path, "w", encoding="utf-8") as fh:
        fh.writelines(lines)
    print(f"Wrote {len(chunks)} caption chunks -> {ass_path}")


def assemble(frames_dir, out_name="two_brothers_final", fps=24, burn_captions=True):
    out_mp4 = os.path.join(CLIPS, f"{out_name}.mp4")
    phone_mp4 = os.path.join(CLIPS, f"{out_name}_phone.mp4")
    ass_path = os.path.join(CLIPS, f"{out_name}.ass")
    pattern = os.path.join(frames_dir, "f%04d.png")

    vf_parts = ["scale=1080:1920:flags=lanczos"]
    if burn_captions and os.path.exists(WORDS):
        write_ass(WORDS, ass_path, max_words=2)
        esc_ass = ass_path.replace("\\", "/").replace(":", r"\:")
        vf_parts.append(f"ass='{esc_ass}'")
    vf = ",".join(vf_parts)

    # Loudnorm VO to -14 LUFS, pad subtle tail silence to match video frames
    cmd = [
        "ffmpeg", "-y", "-v", "warning",
        "-framerate", str(fps), "-start_number", "1", "-i", pattern,
        "-i", AUDIO,
        "-af", "loudnorm=I=-14:TP=-2:LRA=11,apad",
        "-vf", vf,
        "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
        "-shortest", "-movflags", "+faststart",
        out_mp4,
    ]
    print("Running FFmpeg assemble...", flush=True)
    subprocess.run(cmd, check=True)
    print("Saved", out_mp4, f"({os.path.getsize(out_mp4) / 1e6:.2f} MB)")

    # Phone-friendly compressed copy
    subprocess.run([
        "ffmpeg", "-y", "-v", "warning", "-i", out_mp4,
        "-vf", "scale=720:1280:flags=lanczos",
        "-c:v", "libx264", "-crf", "26", "-preset", "slow", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart",
        phone_mp4,
    ], check=True)
    print("Saved", phone_mp4, f"({os.path.getsize(phone_mp4) / 1e6:.2f} MB)")

    # Freezedetect check
    fd = subprocess.run([
        "ffmpeg", "-v", "info", "-i", out_mp4,
        "-vf", "freezedetect=n=0.001:d=0.2", "-f", "null", "-"
    ], capture_output=True, text=True).stderr
    freezes = [ln for ln in fd.splitlines() if "freeze_start" in ln or "freeze_duration" in ln]
    print("FREEZEDETECT:", "PASS (0 freezes)" if not freezes else "\n".join(freezes))


if __name__ == "__main__":
    fd = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "dbg", "frames_final")
    nm = sys.argv[2] if len(sys.argv) > 2 else "two_brothers_final"
    cap = ("--nocap" not in sys.argv)
    assemble(fd, nm, burn_captions=cap)
