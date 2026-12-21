#!/usr/bin/env python3
"""
sfx.py — banco de efectos de sonido SINTETIZADOS (numpy). Sin muestras de terceros → sin problemas de licencia.

Cada efecto es una función  f(dur=None, rng=seed) -> ndarray estéreo (N, 2) float32 con pico ≈ 1.0.
`mix.py` los coloca en el instante exacto de cada cue (cues.json) con su ganancia en dB.

Catálogo (nombre → carácter):
  hit          golpe grave con transitorio (impacto de palabra / sello)       accent   ping agudo breve (palabra clave)
  zap          descarga eléctrica descendente (giro, encendido)               buzz     zumbido eléctrico 50 Hz con parpadeo (pantalla)
  whoosh       barrido de ruido largo (aparición de imagen)                   whoosh-short  barrido corto (transición 0,2 s)
  riser        subida de tensión (último segundo → bucle)                     tick     clic seco (contador, calendario)
  ping         pulso de sonar (punto de interés)                              scan     tono que barre (escáner sobre imagen)
  scanbeep     doble pitido corto (línea que se revela)                        slash    corte/trazo rápido (tachado, X)
  static       estática de TV (lo desconocido)                                beep     pitido de monitor cardíaco
  flatline     tono continuo de monitor (electrocardiograma plano)

Uso:  python3 sfx.py --preview OUT_DIR     genera un .wav por efecto (para revisión técnica)
"""
import sys, os, wave, argparse
import numpy as np

SR = 44100


# ----------------------------------------------------------------- utilidades
def n_of(d): return max(2, int(round(d * SR)))
def tt(d): return np.arange(n_of(d)) / SR
def rngf(seed): return np.random.default_rng(seed)

def exp_env(n, tau): return np.exp(-np.arange(n) / SR / tau)

def fade(x, a=0.002, b=0.01):
    n = len(x); na, nb = min(n // 2, int(a * SR)), min(n // 2, int(b * SR))
    if na: x[:na] *= np.linspace(0, 1, na)
    if nb: x[-nb:] *= np.linspace(1, 0, nb)
    return x

def _fft_filter(x, H):
    n = len(x); m = 1 << (n - 1).bit_length(); m *= 2
    X = np.fft.rfft(x, m); f = np.fft.rfftfreq(m, 1 / SR)
    return np.fft.irfft(X * H(f), m)[:n]

def lowpass(x, fc, order=2): return _fft_filter(x, lambda f: 1 / np.sqrt(1 + (f / fc) ** (2 * order)))
def highpass(x, fc, order=2): return _fft_filter(x, lambda f: 1 / np.sqrt(1 + (fc / np.maximum(f, 1e-3)) ** (2 * order)))
def bandpass(x, fc, q=4.0):
    bw = fc / q
    return _fft_filter(x, lambda f: 1 / np.sqrt(1 + ((f - fc) / (bw / 2 + 1e-6)) ** 4))

def noise(n, seed=1): return rngf(seed).standard_normal(n).astype(np.float64)

def phase_sweep(f_of_t):  # f(t) Hz → fase
    return 2 * np.pi * np.cumsum(f_of_t) / SR

def norm(x, peak=1.0):
    m = np.max(np.abs(x)) or 1.0
    return x / m * peak

def stereo(x, width=0.0, seed=0, pan=0.0):
    """mono → estéreo; width añade decorrelación; pan ∈ [-1,1]"""
    x = np.asarray(x, dtype=np.float64)
    if width:
        d = int(0.011 * SR); y = np.roll(x, d); L = x * (1 - width * 0.4) + y * width * 0.4; R = y * (1 - width * 0.4) + x * width * 0.4
    else:
        L = R = x
    gl, gr = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    return np.stack([L * gl * 1.414, R * gr * 1.414], axis=1).astype(np.float32)

def sweep_noise(dur, f0, f1, seed=1, q=2.2, peak_at=0.5, K=22):
    """ruido filtrado cuya banda pasa de f0 a f1 (barrido tipo «whoosh»); amplitud en campana"""
    n = n_of(dur); t = np.arange(n) / SR; out = np.zeros(n)
    base = noise(n, seed)
    for k in range(K):
        u = k / (K - 1); fc = f0 * (f1 / f0) ** u
        band = bandpass(base, fc, q)
        center = u * dur; width = dur / K * 1.8
        out += band * np.exp(-0.5 * ((t - center) / width) ** 2)
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.2
    return out * env


# ----------------------------------------------------------------- efectos
def hit(dur=0.5, seed=1):
    n = n_of(dur); t = np.arange(n) / SR
    f = 42 + 130 * np.exp(-t * 28)                       # barrido grave 172→42 Hz
    body = np.sin(phase_sweep(f)) * exp_env(n, 0.16)
    knock = np.sin(phase_sweep(np.full(n, 230.0) * np.exp(-t * 9))) * exp_env(n, 0.05) * 0.5
    click = highpass(noise(n, seed), 1800) * exp_env(n, 0.006) * 0.55
    tail = lowpass(noise(n, seed + 1), 260) * exp_env(n, 0.18) * 0.25
    x = body + knock + click + tail
    return stereo(fade(norm(x, 0.95)), 0.15)

def accent(dur=0.45, seed=1):
    t = tt(dur); n = len(t)
    x = (np.sin(2 * np.pi * 1760 * t) + 0.45 * np.sin(2 * np.pi * 2640 * t) + 0.2 * np.sin(2 * np.pi * 3520 * t)) * exp_env(n, 0.09)
    return stereo(fade(norm(x, 0.8)), 0.5)

def zap(dur=0.55, seed=3):
    n = n_of(dur); t = np.arange(n) / SR
    f = 160 + 2600 * np.exp(-t * 11)
    saw = np.sign(np.sin(phase_sweep(f))) * 0.6 + np.sin(phase_sweep(f * 1.5)) * 0.4
    crackle = noise(n, seed); crackle = highpass(crackle, 2500) * (rngf(seed).random(n) > 0.965) * 4
    arc = bandpass(noise(n, seed + 2), 3400, 1.6) * exp_env(n, 0.09)
    x = (saw * exp_env(n, 0.13) + crackle * exp_env(n, 0.12) * 0.8 + arc * 0.7)
    return stereo(fade(norm(x, 0.9)), 0.6)

def buzz(dur=3.0, seed=5):
    n = n_of(dur); t = np.arange(n) / SR
    x = np.zeros(n)
    for h, a in [(1, 1.0), (2, 0.7), (3, 0.5), (4, 0.25), (6, 0.18), (8, 0.1)]:
        x += a * np.sin(2 * np.pi * 50 * h * t + h)
    flick = 0.78 + 0.22 * np.sin(2 * np.pi * 7.3 * t) * np.sin(2 * np.pi * 0.9 * t + 1)
    crack = highpass(noise(n, seed), 3000) * (rngf(seed).random(n) > 0.9993) * 6
    x = x * flick + crack * 0.4 + lowpass(noise(n, seed + 1), 600) * 0.05
    return stereo(fade(norm(x, 0.8), 0.25, 0.4), 0.3)

def whoosh(dur=0.8, seed=7):
    return stereo(fade(norm(sweep_noise(dur, 260, 5200, seed), 0.85), 0.01, 0.05), 0.9)

def whoosh_short(dur=0.26, seed=9):
    return stereo(fade(norm(sweep_noise(dur, 700, 7000, seed, q=1.6, K=14), 0.8), 0.004, 0.03), 0.9)

def riser(dur=1.4, seed=11):
    n = n_of(dur); t = np.arange(n) / SR; u = t / dur
    f = 140 * (22 ** u)                                   # 140 Hz → ~3 kHz
    tone = np.sin(phase_sweep(f)) * 0.5 + np.sign(np.sin(phase_sweep(f * 0.5))) * 0.25
    nz = highpass(noise(n, seed), 400) * (u ** 1.5)
    x = (tone + nz * 0.7) * (u ** 2.2)
    return stereo(fade(norm(x, 0.9), 0.02, 0.004), 0.7)

def tick(dur=0.08, seed=13):
    t = tt(dur); n = len(t)
    x = np.sin(2 * np.pi * 3100 * t) * exp_env(n, 0.006) + highpass(noise(n, seed), 4000) * exp_env(n, 0.003) * 0.5
    return stereo(fade(norm(x, 0.7), 0.0005, 0.01), 0.1)

def ping(dur=0.9, seed=1):
    t = tt(dur); n = len(t)
    x = (np.sin(2 * np.pi * 1320 * t) + 0.5 * np.sin(2 * np.pi * 1980 * t * 1.003) + 0.2 * np.sin(2 * np.pi * 2640 * t)) * exp_env(n, 0.28)
    x *= (1 - np.exp(-t * 900))
    return stereo(fade(norm(x, 0.8)), 0.7)

def scan(dur=0.6, seed=15):
    n = n_of(dur); t = np.arange(n) / SR; u = t / dur
    f = 260 + 1900 * u ** 1.4
    x = np.sin(phase_sweep(f)) * 0.55 + 0.25 * np.sin(phase_sweep(f * 2)) + bandpass(noise(n, seed), 4200, 1.5) * 0.25
    x *= np.sin(np.pi * np.clip(u, 0, 1)) ** 0.8
    return stereo(fade(norm(x, 0.7)), 0.5)

def scanbeep(dur=0.22, seed=1):
    n = n_of(dur); t = np.arange(n) / SR
    x = np.zeros(n)
    for s in (0.0, 0.1):
        m = (t >= s) & (t < s + 0.05)
        x[m] = np.sin(2 * np.pi * 1480 * (t[m] - s)) * np.sin(np.pi * (t[m] - s) / 0.05)
    return stereo(norm(x, 0.7), 0.2)

def slash(dur=0.3, seed=17):
    n = n_of(dur); t = np.arange(n) / SR
    x = bandpass(noise(n, seed), 5200, 0.9) * exp_env(n, 0.05)
    sw = np.sin(phase_sweep(1200 + 5200 * np.exp(-t * 22))) * exp_env(n, 0.06) * 0.35
    return stereo(fade(norm(x + sw, 0.85), 0.001, 0.02), 0.7)

def static(dur=1.5, seed=19):
    n = n_of(dur); t = np.arange(n) / SR
    base = highpass(noise(n, seed), 900)
    gate = (rngf(seed).random(n // 400 + 2).repeat(400)[:n] > 0.25) * 1.0
    gate = lowpass(gate, 90, 1)
    x = base * (0.35 + 0.65 * gate) * (0.6 + 0.4 * np.sin(2 * np.pi * 11 * t))
    return stereo(fade(norm(x, 0.7), 0.03, 0.12), 0.8)

def beep(dur=0.16, seed=1):
    t = tt(dur); n = len(t)
    x = np.sin(2 * np.pi * 880 * t) * np.minimum(1, t / 0.004) * np.minimum(1, (dur - t) / 0.03)
    return stereo(norm(x, 0.7), 0.0)

def flatline(dur=2.0, seed=1):
    t = tt(dur)
    x = np.sin(2 * np.pi * 880 * t) * 0.8 + 0.12 * np.sin(2 * np.pi * 1760 * t)
    return stereo(fade(norm(x, 0.7), 0.02, 0.5), 0.0)


BANK = {
    'hit': (hit, 0.5), 'accent': (accent, 0.45), 'zap': (zap, 0.55), 'buzz': (buzz, 3.0), 'whoosh': (whoosh, 0.8),
    'whoosh-short': (whoosh_short, 0.26), 'riser': (riser, 1.4), 'tick': (tick, 0.08), 'ping': (ping, 0.9),
    'scan': (scan, 0.6), 'scanbeep': (scanbeep, 0.22), 'slash': (slash, 0.3), 'static': (static, 1.5),
    'beep': (beep, 0.16), 'flatline': (flatline, 2.0),
}


def make(name, dur=None, seed=1):
    if name not in BANK: raise KeyError(f'SFX desconocido: {name}. Disponibles: {", ".join(sorted(BANK))}')
    fn, d0 = BANK[name]
    return fn(dur if dur else d0, seed)


def write_wav(path, x, sr=SR):
    x = np.clip(x, -1, 1); pcm = (x * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(x.shape[1] if x.ndim > 1 else 1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm.tobytes())


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--preview', help='directorio donde volcar un .wav por efecto')
    a = ap.parse_args()
    if a.preview:
        os.makedirs(a.preview, exist_ok=True)
        for k in sorted(BANK):
            x = make(k); write_wav(os.path.join(a.preview, k + '.wav'), x)
            pk = 20 * np.log10(np.max(np.abs(x)) + 1e-9); rms = 20 * np.log10(np.sqrt(np.mean(x.astype(np.float64) ** 2)) + 1e-9)
            print(f'{k:13s} {len(x) / SR:5.2f}s  pico {pk:6.1f} dBFS  rms {rms:6.1f} dBFS')
    else:
        ap.print_help()
