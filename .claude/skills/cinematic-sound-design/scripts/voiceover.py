#!/usr/bin/env python3
"""
voiceover.py — coloca una locución (mp3/wav de una IA, tomada de una sola vez) sobre la línea de tiempo del vídeo.

  python3 voiceover.py --plan voz.json --out voz_timeline.wav [--duration 48] [--report voz_report.json] [--spans voz_spans.json]

El plan (voz.json) trocea la grabación en frases (cortes DENTRO de los silencios) y dice en qué segundo del vídeo
empieza cada una y con qué velocidad (atempo, conserva el tono):

  { "file": "assets/voz.mp3",                      ← relativo al plan
    "segments": [ { "id": "s1", "text": "Lo descubrió sin buscarlo…", "src": [0.0, 1.62], "at": 0.12, "tempo": 1.0 }, … ] }

Salida: WAV mono 44,1 kHz con la voz ya situada (silencio fuera de las frases), y un informe con el inicio/fin real de cada frase.
Comprueba: solapes (error), huecos < 0,08 s (aviso), frases que terminan a < 0,25 s del final (aviso), tempo fuera de 0,92–1,10 (aviso).
No transcribe: el texto de cada frase lo declara quien escribe el plan (verifíquese escuchando).
"""
import argparse, json, os, subprocess, sys, wave
import numpy as np

SR = 44100

def decode(path, a, b, tempo):
    """Extrae [a,b] del archivo, aplica atempo (sin cambiar el tono) y devuelve float32 mono a 44,1 kHz."""
    af = f'atempo={tempo:.5f}' if abs(tempo - 1.0) > 1e-4 else 'anull'
    r = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{a:.4f}', '-t', f'{b - a:.4f}', '-i', path, '-af', af,
                        '-ar', str(SR), '-ac', '1', '-f', 'f32le', '-'], capture_output=True)
    if r.returncode: sys.exit('✖ ffmpeg falló al extraer un tramo: ' + r.stderr.decode()[-400:])
    return np.frombuffer(r.stdout, dtype='<f4').astype(np.float64)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--plan', required=True); ap.add_argument('--out', required=True)
    ap.add_argument('--duration', type=float, default=48.0); ap.add_argument('--report'); ap.add_argument('--spans')
    ap.add_argument('--gain-db', type=float, default=None)
    a = ap.parse_args()
    plan = json.load(open(a.plan, encoding='utf-8')); base = os.path.dirname(os.path.abspath(a.plan))
    src = os.path.normpath(os.path.join(base, plan['file']))
    if not os.path.exists(src): sys.exit(f'✖ no existe la grabación: {src}')
    gain = 10 ** ((plan.get('gain_db', 0) if a.gain_db is None else a.gain_db) / 20)
    N = int(round(a.duration * SR)); buf = np.zeros(N); warns = []; rows = []; prev_end = 0.0
    for i, s in enumerate(plan['segments']):
        t0, t1 = s['src']; tempo = s.get('tempo', 1.0); at = s['at']
        x = decode(src, t0, t1, tempo)
        f = min(int(0.012 * SR), len(x) // 2); ramp = np.linspace(0, 1, f)
        x[:f] *= ramp; x[-f:] *= ramp[::-1]                        # fundidos de 12 ms: cortes sin clic
        st = int(round(at * SR)); en = st + len(x)
        if en > N: warns.append(f'«{s["id"]}» se sale del final del vídeo ({en / SR:.2f}s > {a.duration}s): recortada'); x = x[: N - st]; en = N
        buf[st:en] += x * gain
        dur = len(x) / SR; end = at + dur
        if at < prev_end - 1e-3: sys.exit(f'✖ «{s["id"]}» solapa con la frase anterior ({at:.2f}s < {prev_end:.2f}s)')
        if i and at - prev_end < 0.08: warns.append(f'«{s["id"]}»: hueco de solo {at - prev_end:.2f}s con la frase anterior')
        if not 0.92 <= tempo <= 1.10: warns.append(f'«{s["id"]}»: tempo {tempo} fuera del rango natural 0,92–1,10')
        if end > a.duration - 0.25: warns.append(f'«{s["id"]}» termina a {a.duration - end:.2f}s del final')
        rows.append({'id': s['id'], 'text': s.get('text', ''), 'src': [t0, t1], 'tempo': tempo, 'start': round(at, 3), 'end': round(end, 3)})
        prev_end = end
    pk = float(np.max(np.abs(buf)))
    if pk > 0.98: buf *= 0.98 / pk; warns.append(f'pico {pk:.2f} > 0,98: se atenuó')
    pcm = (np.clip(buf, -1, 1) * 32767).astype('<i2')
    with wave.open(a.out, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    spoken = sum(r['end'] - r['start'] for r in rows)
    rep = {'segments': rows, 'spoken_seconds': round(spoken, 2), 'duration': a.duration, 'warnings': warns, 'out': a.out}
    if a.report: json.dump(rep, open(a.report, 'w'), indent=2, ensure_ascii=False)
    if a.spans: json.dump([[r['start'], r['end']] for r in rows], open(a.spans, 'w'))
    for r in rows: print(f"  {r['start']:6.2f} → {r['end']:6.2f}  x{r['tempo']:.2f}  {r['text']}")
    for w_ in warns: print('  ⚠', w_)
    print(f'✔ {a.out}  ({len(rows)} frases, {spoken:.1f}s de voz)')

if __name__ == '__main__':
    main()
