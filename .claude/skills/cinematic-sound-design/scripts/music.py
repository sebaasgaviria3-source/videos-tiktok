#!/usr/bin/env python3
"""
music.py — cama musical ORIGINAL y SIN DERECHOS, generada por síntesis (numpy). Se construye con duración exacta
y es CIRCULAR (el final enlaza con el principio) para que el vídeo haga bucle también en audio.

Preset «xray-pulse»: tensión de documental científico, 120 bpm, tonalidad la menor.
  Progresión (cada acorde = 4 compases = 8 s): Am · F · C · G · Dm · E(7)  → E resuelve a Am al repetir.
  Capas con automatización (entran/salen siguiendo el guion):
     pad (todo) · arpegio de campanas (desde 4 s, más denso hacia el final) · bajo pulsante con «sidechain» (10–44 s)
     hi-hat (16–43 s) · bombo suave de latido (26–33 s y 38–43 s; se retira en la escena 7: «he visto mi muerte»)

Uso: python3 music.py --duration 48 --bpm 120 --out music.wav [--seed 7] [--preset xray-pulse]
"""
import argparse, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sfx import SR, lowpass, highpass, bandpass, noise, write_wav, exp_env

def mtof(m): return 440.0 * 2 ** ((m - 69) / 12)
def pw(points, t):
    xs, ys = zip(*points); return np.interp(t, xs, ys)

CHORDS = [  # MIDI de la tríada y raíz del bajo
    ([57, 60, 64], 33),   # Am
    ([53, 57, 60], 29),   # F
    ([48, 52, 55], 36),   # C
    ([55, 59, 62], 31),   # G
    ([50, 53, 57], 38),   # Dm
    ([52, 56, 59], 28),   # E  (sol# = tensión que resuelve a La)
]

def add_wrap(buf, x, start):
    """suma x en buf desde 'start' con envoltura circular (la cola vuelve al principio)"""
    n = len(buf); idx = (start + np.arange(len(x))) % n
    np.add.at(buf, idx, x)

def build(duration=48.0, bpm=120, seed=7):
    rng = np.random.default_rng(seed)
    N = int(round(duration * SR)); t = np.arange(N) / SR
    beat = 60.0 / bpm; bar = 4 * beat; chord_len = duration / len(CHORDS)

    # ---------- pad: sierras desafinadas por acorde con crossfade circular ----------
    pad = np.zeros(N)
    for ci, (tri, root) in enumerate(CHORDS):
        c0 = ci * chord_len
        # envolvente: coseno elevado que se solapa 1,6 s con los vecinos (circular)
        d = (t - c0 + duration / 2) % duration - duration / 2
        w = np.clip(1 - np.abs(d) / (chord_len / 2 + 1.6), 0, 1); w = np.sin(w * np.pi / 2) ** 2
        v = np.zeros(N)
        for m in tri + [tri[0] - 12]:
            f = mtof(m)
            for det in (-0.07, 0.0, 0.08):
                ph = rng.random() * 6.28
                for h in range(1, 9):
                    v += np.sin(2 * np.pi * f * (1 + det * 0.01) * h * t + ph * h) / h ** 1.3
        pad += v * w
    pad = lowpass(pad, 900, 2)
    pad *= 0.8 + 0.2 * np.sin(2 * np.pi * t / (bar * 2))          # respiración lenta
    pad /= np.max(np.abs(pad)) + 1e-9
    pad_gain = pw([(0, 0.55), (4, 0.7), (16, 0.85), (33, 0.55), (38, 0.8), (43, 0.9), (duration - 1.6, 0.6), (duration, 0.55)], t)

    # ---------- arpegio de campanas ----------
    arp = np.zeros(N); step = beat / 4; nsteps = int(duration / step)
    for s in range(nsteps):
        ts = s * step; ci = min(len(CHORDS) - 1, int(ts // chord_len)); tri = CHORDS[ci][0]
        dens = float(pw([(0, 0.0), (3.5, 0.12), (16, 0.28), (26, 0.4), (33, 0.08), (38, 0.42), (43, 0.5), (duration - 1.5, 0.15), (duration, 0.0)], ts))
        if rng.random() > dens: continue
        pat = [0, 2, 1, 2, 0, 1, 2, 1][s % 8]
        m = tri[pat % 3] + 24 + (12 if rng.random() < 0.25 else 0)
        f = mtof(m); dur = 0.5; n = int(dur * SR); tl = np.arange(n) / SR
        x = (np.sin(2 * np.pi * f * tl) + 0.32 * np.sin(2 * np.pi * f * 2.76 * tl) * np.exp(-tl * 14) + 0.18 * np.sin(2 * np.pi * f * 5.4 * tl) * np.exp(-tl * 22)) * np.exp(-tl * 7)
        x *= np.minimum(1, tl / 0.002)
        add_wrap(arp, x * (0.55 + 0.45 * rng.random()), int(ts * SR))
    arp /= np.max(np.abs(arp)) + 1e-9
    # eco simple (delay corto con realimentación) para dar espacio
    d1 = int(beat * 0.75 * SR); echo = arp.copy()
    for k in range(1, 4): echo += np.roll(arp, d1 * k) * (0.38 ** k)
    arp = echo / (np.max(np.abs(echo)) + 1e-9)

    # ---------- bajo pulsante con «sidechain» ----------
    bass = np.zeros(N)
    for s in range(int(duration / (beat / 2))):
        ts = s * beat / 2; ci = min(len(CHORDS) - 1, int(ts // chord_len)); f = mtof(CHORDS[ci][1] + (12 if (s % 8) in (3, 6) else 0))
        n = int(beat / 2 * 0.9 * SR); tl = np.arange(n) / SR
        x = (np.sin(2 * np.pi * f * tl) + 0.35 * np.sin(2 * np.pi * 2 * f * tl) + 0.15 * np.sign(np.sin(2 * np.pi * f * tl))) * np.exp(-tl * 5)
        x *= np.minimum(1, tl / 0.004)
        add_wrap(bass, x, int(ts * SR))
    bass = lowpass(bass, 420, 2); bass /= np.max(np.abs(bass)) + 1e-9
    bass_gain = pw([(0, 0), (9.5, 0), (11, 0.7), (21, 0.9), (33, 0.0), (38, 0.7), (43, 0.9), (44.5, 0), (duration, 0)], t)
    pump = 1 - 0.55 * np.exp(-((t % beat) / 0.11))                  # el bajo respira con cada pulso

    # ---------- hi-hat y bombo de latido ----------
    hat = np.zeros(N); kick = np.zeros(N)
    hn = noise(int(0.05 * SR), seed + 1); hh = highpass(hn, 7000) * exp_env(len(hn), 0.012)
    for s in range(int(duration / (beat / 2))):
        ts = s * beat / 2
        if s % 2 == 1 and 16 <= ts < 43: add_wrap(hat, hh * 0.9, int(ts * SR))
        elif s % 2 == 0 and 28 <= ts < 33 or 39 <= ts < 43 and s % 2 == 0: add_wrap(hat, hh * 0.4, int(ts * SR))
    for b in range(int(duration / beat)):
        ts = b * beat
        if (26 <= ts < 33 or 38 <= ts < 43) and b % 2 == 0:
            n = int(0.3 * SR); tl = np.arange(n) / SR
            f = 40 + 90 * np.exp(-tl * 30); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tl * 9)
            add_wrap(kick, x, int(ts * SR))

    mix = pad * pad_gain * 0.9 + arp * 0.62 * pw([(0, 0), (3.5, 0.5), (16, 0.8), (duration, 0.8)], t) + bass * bass_gain * pump * 0.7 + hat * 0.22 + kick * 0.5
    # respiración global (compresión suave) y pasa-altos para limpiar el subgrave
    mix = highpass(mix, 32, 2)
    mix = np.tanh(mix * 1.1) / np.tanh(1.1)
    mix /= np.max(np.abs(mix)) + 1e-9
    # estéreo: ligera decorrelación (Haas) en el pad/arp
    d = int(0.013 * SR); L = mix + 0.25 * np.roll(mix, d); R = mix + 0.25 * np.roll(mix, -d)
    out = np.stack([L, R], axis=1); out /= np.max(np.abs(out)) + 1e-9
    return out.astype(np.float32)

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--duration', type=float, default=48.0); ap.add_argument('--bpm', type=float, default=120)
    ap.add_argument('--seed', type=int, default=7); ap.add_argument('--preset', default='xray-pulse'); ap.add_argument('--out', required=True)
    a = ap.parse_args()
    x = build(a.duration, a.bpm, a.seed); write_wav(a.out, x * 0.9)
    print(f'✔ {a.out}  {len(x) / SR:.2f}s  pico {20 * np.log10(np.max(np.abs(x * 0.9))):.1f} dBFS  rms {20 * np.log10(np.sqrt(np.mean((x * 0.9) ** 2))):.1f} dBFS')
