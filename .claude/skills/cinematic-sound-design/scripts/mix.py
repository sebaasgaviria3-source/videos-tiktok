#!/usr/bin/env python3
"""
mix.py — mezcla sincronizada por construcción: coloca cada efecto de cues.json en su instante exacto,
añade la cama musical (con ducking bajo golpes) y normaliza con ffmpeg `loudnorm` en dos pasadas.

  python3 mix.py --cues out/cues.json --out out/audio.m4a [--music-gain -20] [--lufs -16] [--tp -2.0] [--no-music] [--seed 7]
                 [--music-wav ruta.wav] [--bpm 120] [--wav-out out/mix.wav]
                 [--voice voz_timeline.wav --voice-spans voz_spans.json [--voice-gain 0] [--duck-music 9] [--duck-sfx 5]]

Con locución (--voice, ya situada en la línea de tiempo por voiceover.py): la música baja --duck-music dB y los efectos
--duck-sfx dB mientras se habla (entra 80 ms antes, sale 300 ms después, con curva suave) y la voz manda la mezcla.
Reglas de mezcla (sin --voice no hay voz; el texto en pantalla es la narración):
  · música a volumen BAJO (−20 dB respecto a los efectos de mayor nivel) y con «ducking» de 3 dB en cada golpe fuerte
  · efectos con ganancia en dB indicada por el cue (si falta: −12)
  · objetivo −16 LUFS integrados, pico real ≤ −1,5 dBTP medido DESPUÉS del AAC (por eso el objetivo de loudnorm es −2,0: el códec añade ~0,5–1 dB de overshoot)
  · el último segundo contiene el «riser» y la música se retira para enlazar con el golpe del primer fotograma (bucle)
"""
import argparse, json, os, subprocess, sys, tempfile, re
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sfx import SR, make, write_wav, BANK
import music as M

def db(x): return 10 ** (x / 20)

def read_wav(path):
    import wave
    with wave.open(path) as w:
        n, ch, sw = w.getnframes(), w.getnchannels(), w.getsampwidth(); raw = w.readframes(n)
    a = np.frombuffer(raw, dtype='<i2').astype(np.float32) / 32768
    return a.reshape(-1, ch)

def duck_env(spans, N, depth_db, lead=0.08, hold=0.30, smooth=0.18):
    """Ganancia lineal (1 → −depth dB) que baja mientras hay voz; curva suave (ventana de Hann)."""
    fs = 200; n = int(np.ceil(N / SR * fs)) + 2; g = np.zeros(n)
    for s0, e0 in spans: g[int(max(0, s0 - lead) * fs): int((e0 + hold) * fs) + 1] = 1
    k = max(1, int(smooth * fs)); w = np.hanning(2 * k + 1); w /= w.sum()
    g = np.convolve(np.pad(g, (k, k), mode='edge'), w, mode='same')[k:-k]
    return np.interp(np.arange(N) / SR, np.arange(n) / fs, 10 ** ((-depth_db * g) / 20))

def rms_db(x): return float(20 * np.log10(np.sqrt(np.mean(np.square(x))) + 1e-12))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--cues', required=True); ap.add_argument('--out', required=True)
    ap.add_argument('--music-gain', type=float, default=-20.0); ap.add_argument('--no-music', action='store_true')
    ap.add_argument('--music-wav'); ap.add_argument('--bpm', type=float, default=120); ap.add_argument('--seed', type=int, default=7)
    ap.add_argument('--lufs', type=float, default=-16.0); ap.add_argument('--tp', type=float, default=-2.0)
    ap.add_argument('--wav-out'); ap.add_argument('--report')
    ap.add_argument('--voice'); ap.add_argument('--voice-spans'); ap.add_argument('--voice-gain', type=float, default=0.0)
    ap.add_argument('--duck-music', type=float, default=9.0); ap.add_argument('--duck-sfx', type=float, default=5.0)
    a = ap.parse_args()
    cj = json.load(open(a.cues, encoding='utf-8')); dur = cj['duration']; cues = cj['cues']
    N = int(round(dur * SR)); sfx_bus = np.zeros((N, 2), np.float64)
    unknown = set(); duck_pts = []
    for i, c in enumerate(cues):
        name = c['name']
        if name not in BANK: unknown.add(name); continue
        d = c.get('dur')
        x = make(name, d if (d and name in ('buzz', 'static', 'flatline', 'scan')) else None, seed=1 + i)
        g = db(c.get('gain', -12)); s = int(round(c['t'] * SR))
        if s >= N: continue
        seg = x[: max(0, N - s)] if s >= 0 else x[-s:]
        s = max(0, s)
        sfx_bus[s:s + len(seg)] += seg * g
        if c.get('gain', -12) >= -10 and name in ('hit', 'zap', 'slash'): duck_pts.append(c['t'])
    if unknown: print('⚠ cues sin efecto en el banco:', ', '.join(sorted(unknown)))

    voice = None; spans = []
    if a.voice:
        v = read_wav(a.voice)[:, 0].astype(np.float64)
        v = np.pad(v, (0, max(0, N - len(v))))[:N] * db(a.voice_gain)
        voice = np.stack([v, v], axis=1)
        spans = json.load(open(a.voice_spans)) if a.voice_spans else []
        sfx_bus *= duck_env(spans, N, a.duck_sfx)[:, None]

    mus = np.zeros((N, 2))
    if not a.no_music:
        m = read_wav(a.music_wav) if a.music_wav else M.build(dur, a.bpm, a.seed)
        if len(m) < N: m = np.tile(m, (N // len(m) + 1, 1))
        mus = m[:N].astype(np.float64)
        # ducking: −3 dB durante 0,22 s tras cada golpe fuerte
        env = np.ones(N); t = np.arange(N) / SR
        for tp in duck_pts:
            k = (t >= tp) & (t < tp + 0.6); env[k] = np.minimum(env[k], 1 - (1 - db(-3)) * np.exp(-(t[k] - tp) / 0.22))
        mus *= env[:, None]
        if voice is not None: mus *= duck_env(spans, N, a.duck_music)[:, None]
        # la música se retira en el último segundo (el riser manda) y vuelve con el golpe inicial
        tail = np.clip((dur - t) / 1.0, 0, 1) ** 0.6; mus *= (0.35 + 0.65 * tail)[:, None]
        mus *= db(a.music_gain) / (np.max(np.abs(mus)) + 1e-9)

    balance = None
    if voice is not None:
        m = np.zeros(N, bool)
        for s0, e0 in spans: m[int(s0 * SR): int(e0 * SR)] = True
        if m.any():
            balance = {'voz_dB_rms': round(rms_db(voice[m]), 1), 'musica_dB_rms': round(rms_db(mus[m]), 1), 'efectos_dB_rms': round(rms_db(sfx_bus[m]), 1)}
            balance['voz_sobre_musica_dB'] = round(balance['voz_dB_rms'] - balance['musica_dB_rms'], 1)
            balance['voz_sobre_efectos_dB'] = round(balance['voz_dB_rms'] - balance['efectos_dB_rms'], 1)
        bus = sfx_bus + mus + voice
    else: bus = sfx_bus + mus
    pk = np.max(np.abs(bus)) + 1e-9
    if pk > 0.98: bus *= 0.98 / pk
    tmp = tempfile.mkdtemp(); raw = os.path.join(tmp, 'raw.wav'); write_wav(raw, bus)

    # loudnorm dos pasadas (medida → aplicación lineal). El AAC añade overshoot al pico real: se mide el .m4a final
    # y, si supera el límite, se repite con un objetivo más bajo hasta cumplir (pico real final ≤ −1,5 dBTP).
    outp = a.out; os.makedirs(os.path.dirname(os.path.abspath(outp)), exist_ok=True)
    wav_out = a.wav_out or (os.path.splitext(outp)[0] + '.wav')
    LIMIT = -1.5; tp = a.tp; final_tp = None
    for attempt in range(4):
        f1 = f'loudnorm=I={a.lufs}:TP={tp}:LRA=7:print_format=json'
        r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', raw, '-af', f1, '-f', 'null', '-'], capture_output=True, text=True)
        mm = re.search(r'\{[^{}]*"input_i"[^{}]*\}', r.stderr, re.S)
        if not mm: print(r.stderr[-1500:]); sys.exit('✖ no se pudo medir con loudnorm')
        st = json.loads(mm.group(0))
        f2 = (f'loudnorm=I={a.lufs}:TP={tp}:LRA=7:measured_I={st["input_i"]}:measured_TP={st["input_tp"]}:measured_LRA={st["input_lra"]}'
              f':measured_thresh={st["input_thresh"]}:offset={st["target_offset"]}:linear=true:print_format=summary,aresample={SR}')
        r = subprocess.run(['ffmpeg', '-y', '-hide_banner', '-nostats', '-i', raw, '-af', f2, '-ar', str(SR), '-ac', '2', wav_out], capture_output=True, text=True)
        if r.returncode: print(r.stderr[-1500:]); sys.exit('✖ loudnorm falló')
        target = wav_out
        if outp.endswith('.m4a') or outp.endswith('.aac'):
            r = subprocess.run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-i', wav_out, '-c:a', 'aac', '-b:a', '192k', '-ar', str(SR), outp], capture_output=True, text=True)
            if r.returncode: print(r.stderr[-800:]); sys.exit('✖ codificación AAC falló')
            target = outp
        m = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', target, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True)
        pk = re.findall(r'Peak:\s+(-?[\d.]+) dBFS', m.stderr); li = re.findall(r'I:\s+(-?[\d.]+) LUFS', m.stderr)
        final_tp = float(pk[-1]) if pk else None; final_i = float(li[-1]) if li else None
        if final_tp is None or final_tp <= LIMIT: break
        tp -= (final_tp - LIMIT) + 0.15
        print(f'  pico real {final_tp} dBTP > {LIMIT}: se repite con objetivo {tp:.2f}')
    rep = {'duration': dur, 'cues_total': len(cues), 'cues_mixed': len(cues) - sum(1 for c in cues if c['name'] in unknown),
           'measured_before': {k: st[k] for k in ('input_i', 'input_tp', 'input_lra')}, 'target': {'I': a.lufs, 'TP': LIMIT}, 'final': {'I': final_i, 'TP': final_tp}, 'music': not a.no_music, 'music_gain_db': a.music_gain, 'voice': bool(a.voice), 'balance_durante_la_voz': balance, 'out': outp}
    if a.report: json.dump(rep, open(a.report, 'w'), indent=2)
    print(json.dumps(rep, indent=1, ensure_ascii=False)); print('✔', outp)

if __name__ == '__main__':
    main()
