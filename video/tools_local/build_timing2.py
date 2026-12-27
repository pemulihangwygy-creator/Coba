#!/usr/bin/env python3
"""Per-sentence VO timing for the juice-jacking short.

Each sentence was recorded as its own MP3 (vo1..vo8.mp3) so sentence boundaries are
sample-exact: decode -> trim silence -> concat with fixed gaps -> voice-trim.wav.
Word timings are proportional within each sentence. Writes words.json,
voice/sentences.json, voice/visemes.json and prints the SENJA_SHOTS table.
"""
import array, json, math, os, subprocess, sys, wave

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "../.venv/lib/python3.11/site-packages"))
import imageio_ffmpeg  # noqa: E402
FF = imageio_ffmpeg.get_ffmpeg_exe()

SENTS = [
    "Hati-hati! Colok charger gratis di bandara bisa jadi jebakan.",
    "Modusnya namanya juice jacking, serangan siber lewat port USB publik.",
    "Begitu kabel tertancap, data di HP bisa langsung dicuri.",
    "Foto, password, sampai data rekening bisa disalin diam-diam.",
    "Malware juga bisa diselipkan tanpa kamu sadari.",
    "Solusinya mudah: bawa adaptor sendiri dan colok ke stopkontak.",
    "Atau pakai USB data blocker, alat kecil yang memblokir transfer data.",
    "Ingat, jangan gadaikan keamanan demi baterai penuh!",
]
SHOT_OF_SENT = [1, 1, 2, 2, 2, 3, 3, 3]
GAP = 0.18
SR = 24000

def decode(mp3):
    wav = mp3.replace(".mp3", ".wav")
    subprocess.run([FF, "-y", "-v", "error", "-i", mp3, "-ac", "1", "-ar", str(SR), wav], check=True)
    with wave.open(wav) as w:
        raw = w.readframes(w.getnframes())
    a = array.array("h"); a.frombytes(raw)
    return a

def trim(a):
    thr = 700
    lo = next((i for i, v in enumerate(a) if abs(v) > thr), 0)
    hi = next((len(a) - 1 - i for i, v in enumerate(reversed(a)) if abs(v) > thr), len(a) - 1)
    pad = int(0.05 * SR)
    return a[max(0, lo - pad): min(len(a), hi + pad + 1)]

parts, spans = [], []
cur = array.array("h")
cursor = 0.0
for i, text in enumerate(SENTS, 1):
    seg = trim(decode(os.path.join(ROOT, f"public/voice/vo{i}.mp3")))
    if i > 1:
        cur.extend(array.array("h", bytes(2 * int(GAP * SR))))
        cursor += GAP
    start = cursor
    cur.extend(seg)
    cursor += len(seg) / SR
    spans.append((start, cursor, text))
    print(f"S{i} {start:6.2f}..{cursor:6.2f} ({cursor-start:.2f}s) {text[:40]}...")

with wave.open(os.path.join(ROOT, "public/voice/voice-trim.wav"), "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(cur.tobytes())
TOTAL = cursor + 0.5
print(f"TOTAL speech={cursor:.2f}s with tail={TOTAL:.2f}s")

# ---- words / sentences ----
words, sentences = [], []
for si, (s0, s1, text) in enumerate(spans):
    toks = text.split()
    weights = [len(t) + 1 for t in toks]
    unit = (s1 - s0) / sum(weights)
    t = s0
    sent_words = []
    for tok, wt in zip(toks, weights):
        d = wt * unit
        rec = {"w": tok, "s": round(t, 3), "e": round(t + d, 3)}
        words.append(rec); sent_words.append(rec)
        t += d
    sentences.append({"start": round(s0, 3), "end": round(s1, 3), "words": sent_words, "shot": SHOT_OF_SENT[si]})

with open(os.path.join(ROOT, "public/words.json"), "w") as f:
    json.dump(words, f, ensure_ascii=False, indent=1)
with open(os.path.join(ROOT, "public/voice/sentences.json"), "w") as f:
    json.dump(sentences, f, ensure_ascii=False, indent=1)

# ---- visemes ----
FPS = 25
NF = int(math.ceil(TOTAL * FPS))
VMAP = {"a": "A", "e": "E", "i": "E", "o": "O", "u": "O"}
def classify(wlow, idx):
    c = wlow[idx]
    if c in "mbp": return "M"
    if c in "sz": return "S"
    if c in VMAP: return VMAP[c]
    for j in range(idx + 1, len(wlow)):
        if wlow[j] in VMAP: return VMAP[wlow[j]]
    for j in range(idx - 1, -1, -1):
        if wlow[j] in VMAP: return VMAP[wlow[j]]
    return "E"

vis, amp = [], []
for f in range(NF):
    t = f / FPS
    hit = next((wd for wd in words if wd["s"] - 0.02 <= t < wd["e"] + 0.04), None)
    if hit is None:
        vis.append("_"); amp.append(0.0)
    else:
        wl = hit["w"].lower().strip(".,!?):")
        prog = (t - hit["s"]) / max(1e-6, hit["e"] - hit["s"])
        idx = min(len(wl) - 1, max(0, int(prog * len(wl)))) if wl else 0
        vis.append(classify(wl, idx) if wl else "_")
        amp.append(round(0.55 + 0.35 * math.sin(prog * math.pi), 2))
with open(os.path.join(ROOT, "public/voice/visemes.json"), "w") as f:
    json.dump({"fps": FPS, "vis": "".join(vis), "amp": amp}, f)

# ---- shot table ----
bounds = {}
for s in sentences:
    bounds.setdefault(s["shot"], s["start"])
starts = [0.0, bounds[2], bounds[3]]
frames = []
for i in range(3):
    end = starts[i + 1] if i < 2 else TOTAL
    frames.append(int(round((end - starts[i]) * FPS)))
sq = [0.0]
for nf in frames[:-1]:
    sq.append(sq[-1] + nf / FPS)
print(f"frames={frames} sum={sum(frames)}")
print("export const SENJA_DURATION = %.2f;" % (sum(frames) / FPS))
print("export const SENJA_SHOTS = [")
for i in range(3):
    print(f"  {{ start: {sq[i]:.2f}, frames: {frames[i]} }},")
print("];")
print("SHOT_FRAMES =", {i + 1: frames[i] for i in range(3)})
