#!/usr/bin/env python3
"""
qc.py — control de calidad de un vídeo vertical para redes (ffprobe + ffmpeg + Pillow).

  python3 -I qc.py VIDEO.mp4 [--width 1080 --height 1920 --fps 30 --duration 48 --tol 0.1]
                   [--lufs -16 --lufs-tol 1.5 --tp -1.0] [--frames-dir DIR --n-frames 8] [--report qc.json] [--loop]

Comprueba (cada punto devuelve PASS / WARN / FAIL con el valor medido):
  contenedor y códec (H.264 High, yuv420p, AAC), resolución, fps, duración, +faststart (moov antes de mdat),
  sonoridad integrada y pico real, tramos negros, tramos congelados, silencios,
  costura del bucle (último fotograma ↔ primero) y, opcionalmente, extrae N fotogramas para revisión visual.
Nada de esto sustituye ver el vídeo: sirve para no dejar pasar errores mecánicos.
"""
import argparse, json, os, re, subprocess, sys

def run(cmd): return subprocess.run(cmd, capture_output=True, text=True)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('video'); ap.add_argument('--width', type=int, default=1080); ap.add_argument('--height', type=int, default=1920)
    ap.add_argument('--fps', type=float, default=30); ap.add_argument('--duration', type=float); ap.add_argument('--tol', type=float, default=0.1)
    ap.add_argument('--lufs', type=float, default=-16.0); ap.add_argument('--lufs-tol', type=float, default=1.5); ap.add_argument('--tp', type=float, default=-1.0)
    ap.add_argument('--frames-dir'); ap.add_argument('--n-frames', type=int, default=8); ap.add_argument('--report'); ap.add_argument('--loop', action='store_true')
    ap.add_argument('--max-black', type=float, default=0.25)
    a = ap.parse_args()
    res = []
    def add(name, status, detail): res.append({'check': name, 'status': status, 'detail': detail})

    pr = run(['ffprobe', '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', a.video])
    if pr.returncode: print(pr.stderr); sys.exit('✖ ffprobe falló')
    info = json.loads(pr.stdout); v = next((s for s in info['streams'] if s['codec_type'] == 'video'), None); au = next((s for s in info['streams'] if s['codec_type'] == 'audio'), None)
    fmt = info['format']; dur = float(fmt['duration'])
    if not v: sys.exit('✖ sin pista de vídeo')
    add('códec de vídeo', 'PASS' if v['codec_name'] == 'h264' and v.get('profile') in ('High', 'Main') else 'FAIL', f"{v['codec_name']} {v.get('profile')} nivel {v.get('level')}")
    add('formato de píxel', 'PASS' if v['pix_fmt'] == 'yuv420p' else 'FAIL', v['pix_fmt'])
    add('resolución', 'PASS' if (v['width'], v['height']) == (a.width, a.height) else 'FAIL', f"{v['width']}x{v['height']} (esperado {a.width}x{a.height})")
    num, den = map(int, v['r_frame_rate'].split('/')); fps = num / den
    add('fps', 'PASS' if abs(fps - a.fps) < 0.01 else 'FAIL', f'{fps:g}')
    if a.duration: add('duración', 'PASS' if abs(dur - a.duration) <= a.tol else 'FAIL', f'{dur:.3f}s (esperado {a.duration}s ±{a.tol})')
    else: add('duración', 'PASS', f'{dur:.3f}s')
    add('espacio de color', 'PASS' if v.get('color_space') == 'bt709' else 'WARN', f"{v.get('color_space')}/{v.get('color_transfer')}/{v.get('color_primaries')}, rango {v.get('color_range')}")
    kbps = int(fmt.get('bit_rate', 0)) / 1000
    add('bitrate total', 'PASS' if 4000 <= kbps <= 40000 else 'WARN', f'{kbps:.0f} kb/s, {os.path.getsize(a.video) / 1e6:.1f} MB')
    if au:
        add('audio', 'PASS' if au['codec_name'] == 'aac' and int(au['channels']) == 2 else 'WARN', f"{au['codec_name']} {au['channels']}ch {au['sample_rate']}Hz")
        add('sincronía A/V', 'PASS' if abs(float(au.get('duration', dur)) - float(v.get('duration', dur))) < 0.1 else 'WARN', f"audio {float(au.get('duration', 0)):.3f}s · vídeo {float(v.get('duration', 0)):.3f}s")
    else: add('audio', 'FAIL', 'sin pista de audio')
    head = open(a.video, 'rb').read(min(os.path.getsize(a.video), 4_000_000))
    mo, md = head.find(b'moov'), head.find(b'mdat')
    add('+faststart', 'PASS' if 0 <= mo < (md if md >= 0 else 1 << 60) else 'FAIL', 'moov antes de mdat' if 0 <= mo else 'moov no está al principio')

    if au:
        r = run(['ffmpeg', '-hide_banner', '-nostats', '-i', a.video, '-af', 'ebur128=peak=true', '-vn', '-f', 'null', '-'])
        li = re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr); pk = re.findall(r'Peak:\s+(-?[\d.]+) dBFS', r.stderr); lra = re.findall(r'LRA:\s+(-?[\d.]+) LU', r.stderr)
        if li:
            I, P = float(li[-1]), float(pk[-1]) if pk else None
            add('sonoridad integrada', 'PASS' if abs(I - a.lufs) <= a.lufs_tol else 'WARN', f'{I} LUFS (objetivo {a.lufs} ±{a.lufs_tol}); LRA {lra[-1] if lra else "?"} LU')
            if P is not None: add('pico real', 'PASS' if P <= a.tp else 'FAIL', f'{P} dBTP (límite {a.tp})')
        r = run(['ffmpeg', '-hide_banner', '-nostats', '-i', a.video, '-af', 'silencedetect=n=-50dB:d=0.5', '-vn', '-f', 'null', '-'])
        sil = re.findall(r'silence_start: ([\d.]+)', r.stderr)
        add('silencios (>0,5 s a −50 dB)', 'PASS' if not sil else 'WARN', 'ninguno' if not sil else 'desde ' + ', '.join(sil) + ' s')

    r = run(['ffmpeg', '-hide_banner', '-nostats', '-i', a.video, '-vf', 'blackdetect=d=0.05:pic_th=0.98', '-an', '-f', 'null', '-'])
    blk = re.findall(r'black_start:([\d.]+) black_end:([\d.]+) black_duration:([\d.]+)', r.stderr)
    worst = max([float(b[2]) for b in blk] or [0])
    add('fotogramas negros', 'PASS' if worst <= a.max_black else 'FAIL', 'ninguno' if not blk else '; '.join(f'{b[0]}–{b[1]}s' for b in blk))
    r = run(['ffmpeg', '-hide_banner', '-nostats', '-i', a.video, '-vf', 'freezedetect=n=-55dB:d=0.7', '-an', '-f', 'null', '-'])
    fr = re.findall(r'freeze_start: ([\d.]+)', r.stderr); fd = re.findall(r'freeze_duration: ([\d.]+)', r.stderr)
    add('imagen congelada (≥0,7 s)', 'PASS' if not fr else 'WARN', 'ninguna' if not fr else '; '.join(f'{s}s (+{d}s)' for s, d in zip(fr, fd)))

    if a.frames_dir or a.loop:
        try:
            from PIL import Image, ImageChops, ImageStat
        except ImportError:
            Image = None; add('Pillow', 'WARN', 'no disponible: se omite costura de bucle y fotogramas')
        if Image:
            d = a.frames_dir or os.path.join(os.path.dirname(os.path.abspath(a.video)), '_qc'); os.makedirs(d, exist_ok=True)
            def grab(t, name):
                p = os.path.join(d, name); run(['ffmpeg', '-y', '-v', 'error', '-ss', f'{t:.3f}', '-i', a.video, '-frames:v', '1', p]); return p
            if a.loop:
                f0 = grab(0, 'seam_first.png'); fl = grab(max(0, dur - 1.5 / fps), 'seam_last.png'); fa, fb = grab(0.5, 'adj_a.png'), grab(0.5 + 1 / fps, 'adj_b.png')
                mad = lambda x, y: sum(ImageStat.Stat(ImageChops.difference(Image.open(x).convert('RGB'), Image.open(y).convert('RGB'))).mean) / 3 / 255
                seam, adj = mad(f0, fl), mad(fa, fb)
                add('costura del bucle', 'PASS' if seam <= max(0.06, adj * 3) else 'WARN', f'diferencia último↔primer fotograma {seam:.3f} (entre fotogramas contiguos ≈ {adj:.3f})')
            if a.frames_dir:
                n = a.n_frames; frames = []
                for i in range(n):
                    t = (i + 0.5) * dur / n; frames.append(grab(t, f'frame_{i + 1:02d}_{t:05.2f}s.png'))
                # hoja de contacto
                ims = [Image.open(f).convert('RGB') for f in frames]; tw = 270; th = int(tw * a.height / a.width); cols = min(n, 8); rows = (n + cols - 1) // cols
                sheet = Image.new('RGB', (cols * tw, rows * th), (20, 20, 20))
                for i, im in enumerate(ims): sheet.paste(im.resize((tw, th)), ((i % cols) * tw, (i // cols) * th))
                sheet.save(os.path.join(d, 'contact_sheet.jpg'), quality=88)
                add('fotogramas de revisión', 'PASS', f'{n} extraídos en {d} (contact_sheet.jpg)')

    w = max(len(r['check']) for r in res)
    icon = {'PASS': '✔', 'WARN': '⚠', 'FAIL': '✖'}
    for r in res: print(f"  {icon[r['status']]} {r['check']:<{w}}  {r['detail']}")
    nf = sum(r['status'] == 'FAIL' for r in res); nw = sum(r['status'] == 'WARN' for r in res)
    print(f"\n  Resultado: {len(res) - nf - nw} PASS · {nw} WARN · {nf} FAIL")
    if a.report: json.dump({'video': a.video, 'results': res}, open(a.report, 'w'), indent=2, ensure_ascii=False)
    sys.exit(1 if nf else 0)

if __name__ == '__main__':
    main()
