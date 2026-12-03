"""
Deterministic 30.000 s 3D DC Motor Physical Foley & Educational SFX Generator.
48 kHz, 16-bit stereo PCM (1,440,000 exact samples) timed to 900 frames at 30 fps.
"""
import math
import random
import struct
import wave
from pathlib import Path

SR = 48000
FPS = 30
DURATION = 30.0
TOTAL_SAMPLES = int(SR * DURATION)

rng = random.Random(20261204)
buf_l = [0.0] * TOTAL_SAMPLES
buf_r = [0.0] * TOTAL_SAMPLES


def add_stereo(start_sec, sl, sr=None, gain=1.0, pan=0.0):
    if sr is None:
        sr = sl
    idx0 = int(round(start_sec * SR))
    ang = (pan + 1.0) * 0.25 * math.pi
    gl = gain * math.cos(ang) * 1.4142
    gr = gain * math.sin(ang) * 1.4142
    n = len(sl)
    for i in range(n):
        pos = idx0 + i
        if 0 <= pos < TOTAL_SAMPLES:
            buf_l[pos] += sl[i] * gl
            buf_r[pos] += sr[i] * gr


def synth_whoosh(dur=0.35, up=True):
    n = int(dur * SR)
    out = []
    y1 = 0.0
    y2 = 0.0
    for i in range(n):
        u = i / n
        env = math.sin(math.pi * u) ** 1.3
        c = 0.04 + 0.26 * (u if up else 1.0 - u)
        noise = rng.random() * 2 - 1
        y1 += c * (noise - y1)
        y2 += c * (y1 - y2)
        tone = math.sin(2 * math.pi * (220 + 380 * (u if up else 1 - u)) * (i / SR)) * 0.1
        out.append((y2 * 1.5 + tone) * env)
    return out


def synth_motor_hum(dur, f_start=95.0, f_end=150.0, brush_clicks_hz=0.0):
    n = int(dur * SR)
    out = []
    phase = 0.0
    for i in range(n):
        t = i / SR
        u = i / n
        fade = min(1.0, t / 0.12) * min(1.0, (dur - t) / 0.15)
        freq = f_start + (f_end - f_start) * u
        phase += 2 * math.pi * freq / SR
        hum = (
            0.55 * math.sin(phase)
            + 0.28 * math.sin(2.0 * phase)
            + 0.12 * math.sin(3.0 * phase)
            + 0.05 * math.sin(5.0 * phase)
        )
        mod = 1.0
        if brush_clicks_hz > 0:
            mod = 0.78 + 0.22 * math.sin(2 * math.pi * brush_clicks_hz * t)
        out.append(hum * fade * mod)
    return out


def synth_brake_clunk():
    dur = 0.34
    n = int(dur * SR)
    out = []
    lp = 0.0
    for i in range(n):
        t = i / SR
        att = min(1.0, i / (0.002 * SR))
        f = 72 + 165 * math.exp(-t / 0.015)
        thud = math.sin(2 * math.pi * f * t) * math.exp(-t / 0.065)
        noise = rng.random() * 2 - 1
        lp = 0.75 * lp + 0.25 * noise
        buzz = math.sin(2 * math.pi * 118 * t) * math.exp(-t / 0.14) * 0.25
        out.append((thud * 0.8 + lp * math.exp(-t / 0.03) * 0.45 + buzz) * att)
    return out


def synth_chime(freq, dur=0.55):
    n = int(dur * SR)
    out = []
    for i in range(n):
        t = i / SR
        att = min(1.0, i / (0.005 * SR))
        s = (
            0.65 * math.sin(2 * math.pi * freq * t) * math.exp(-t / 0.20)
            + 0.24 * math.sin(2 * math.pi * (freq * 2.0) * t) * math.exp(-t / 0.10)
            + 0.11 * math.sin(2 * math.pi * (freq * 3.0) * t) * math.exp(-t / 0.05)
        )
        out.append(s * att)
    return out


def synth_pop(freq=340.0):
    dur = 0.14
    n = int(dur * SR)
    out = []
    for i in range(n):
        t = i / SR
        att = min(1.0, i / (0.002 * SR))
        f = freq * (1.0 + 0.32 * math.exp(-t / 0.012))
        out.append(math.sin(2 * math.pi * f * t) * math.exp(-t / 0.04) * att)
    return out


def synth_heartbeat():
    dur = 0.45
    n = int(dur * SR)
    out = []
    for i in range(n):
        t = i / SR
        att = min(1.0, i / (0.006 * SR))
        f = 52 + 45 * math.exp(-t / 0.03)
        out.append(math.sin(2 * math.pi * f * t) * math.exp(-t / 0.14) * att)
    return out


def synth_elec_snap():
    dur = 0.18
    n = int(dur * SR)
    out = []
    for i in range(n):
        t = i / SR
        att = min(1.0, i / (0.001 * SR))
        click = (rng.random() * 2 - 1) * math.exp(-t / 0.008) * 0.65
        ping = math.sin(2 * math.pi * 920 * t) * math.exp(-t / 0.045) * 0.5
        out.append((click + ping) * att)
    return out


# 1. Subtle studio room bed across 30s
lp_amb = 0.0
for i in range(TOTAL_SAMPLES):
    t = i / SR
    fade = min(1.0, t / 0.25) * min(1.0, (DURATION - t) / 0.35)
    n_val = rng.random() * 2 - 1
    lp_amb = 0.985 * lp_amb + 0.015 * n_val
    buf_l[i] += lp_amb * 0.012 * fade
    buf_r[i] += lp_amb * 0.012 * fade

# 2. ACT 1 (0..3.5s): Motor surge -> inertia -> jam brake clunk + alert
add_stereo(0.02, synth_motor_hum(0.95, 88, 132), gain=0.28)
add_stereo(0.68, synth_whoosh(0.28, up=True), gain=0.18)
add_stereo(0.94, synth_brake_clunk(), gain=0.45)
add_stereo(1.30, synth_pop(195.0), gain=0.32)
add_stereo(1.42, synth_pop(165.0), gain=0.28)

# 3. ACT 2 (3.5..9.0s): Eye dive + Left Hand snap + 180deg Flip to Right Hand
add_stereo(3.50, synth_whoosh(0.45, up=True), gain=0.24)
add_stereo(4.85, synth_chime(523.25, 0.50), gain=0.24, pan=-0.35)
add_stereo(5.00, synth_pop(440.0), gain=0.24, pan=-0.35)
add_stereo(6.85, synth_whoosh(0.45, up=False), gain=0.22, pan=0.0)
add_stereo(7.55, synth_chime(659.25, 0.50), gain=0.24, pan=0.35)
add_stereo(7.70, synth_pop(392.0), gain=0.24, pan=0.35)

# 4. ACT 3 (9.0..14.0s): No-commutator 4 stages
add_stereo(9.00, synth_pop(330.0), gain=0.26, pan=-0.2)
add_stereo(10.17, synth_pop(370.0), gain=0.26, pan=0.0)
add_stereo(11.33, synth_pop(415.0), gain=0.24, pan=0.1)
add_stereo(11.60, synth_whoosh(0.32, up=True), gain=0.20)
add_stereo(12.50, synth_brake_clunk(), gain=0.40)

# 5. ACT 4 (14.0..23.0s): Commutator assembly -> Bullet-Time 90° Gap -> Snap & Continuous Spin
add_stereo(14.00, synth_whoosh(0.35, up=True), gain=0.24)
add_stereo(14.30, synth_pop(440.0), gain=0.28, pan=-0.25)
add_stereo(14.70, synth_pop(554.37), gain=0.28, pan=0.25)
add_stereo(15.20, synth_chime(659.25, 0.55), gain=0.26)

# 4B: 0->50 deg climb
add_stereo(16.50, synth_motor_hum(1.30, 96, 124, brush_clicks_hz=4.0), gain=0.24)
# 90° Bullet-Time open-circuit gap
add_stereo(17.85, synth_elec_snap(), gain=0.24)
add_stereo(18.00, synth_heartbeat(), gain=0.42)
add_stereo(18.55, synth_heartbeat(), gain=0.36)
# 105° Brush swap!
add_stereo(19.12, synth_elec_snap(), gain=0.36, pan=0.2)
add_stereo(19.25, synth_chime(783.99, 0.65), gain=0.28, pan=0.25)
add_stereo(19.45, synth_chime(1046.50, 0.70), gain=0.22, pan=0.25)
# 4C: Continuous high-speed DC motor purr
add_stereo(20.66, synth_motor_hum(2.35, 118, 168, brush_clicks_hz=12.0), gain=0.30)

# 6. ACT 5 (23.0..30.0s): Steady background purr + 3 marking-scheme step chimes
add_stereo(23.00, synth_motor_hum(6.80, 150, 156, brush_clicks_hz=11.0), gain=0.14)
add_stereo(23.48, synth_chime(587.33, 0.65), gain=0.24, pan=-0.15)
add_stereo(24.22, synth_chime(698.46, 0.65), gain=0.24, pan=0.0)
add_stereo(24.95, synth_chime(880.00, 0.85), gain=0.28, pan=0.15)
add_stereo(25.75, synth_chime(1174.66, 1.15), gain=0.18, pan=0.0)

out_path = Path(__file__).resolve().parent.parent / "assets" / "sfx_dc_motor_raw.wav"
out_path.parent.mkdir(parents=True, exist_ok=True)
with wave.open(str(out_path), "wb") as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    raw = bytearray(TOTAL_SAMPLES * 4)
    for i in range(TOTAL_SAMPLES):
        l = math.tanh(buf_l[i] * 0.9) * 0.92
        r = math.tanh(buf_r[i] * 0.9) * 0.92
        il = max(-32767, min(32767, int(round(l * 32767.0))))
        ir = max(-32767, min(32767, int(round(r * 32767.0))))
        struct.pack_into("<hh", raw, i * 4, il, ir)
    wf.writeframes(raw)

print(f"Generated {out_path} ({TOTAL_SAMPLES} samples, {DURATION:.3f}s)")
