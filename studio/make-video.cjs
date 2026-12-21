#!/usr/bin/env node
/**
 * make-video.cjs — de un scenes.json a un vídeo terminado y todos sus entregables.
 *
 *   node studio/make-video.cjs studio/productions/rayos-x/scenes.json
 *        [--out-dir <dir>]            entregables (por defecto: <producción>/entregables)
 *        [--work-dir <dir>]           intermedios (por defecto: <tmp>/studio-<id>)
 *        [--shutter 2]                desenfoque de movimiento (sub-fotogramas por fotograma; 1 = desactivado)
 *        [--crf 17 --preset slow --workers 3]
 *        [--preview]                  borrador rápido: crf 24, preset veryfast, sin motion blur
 *        [--allow-missing-images]     permite marcadores «IMAGEN PENDIENTE» (por defecto el vídeo FINAL falla si falta una imagen)
 *        [--no-audio] [--skip-render] [--keep-work]
 *
 * Pasos: 1 validar guion → 2 lint de zona segura → 3 render (cues.json) → 4 mezcla de audio → 5 mux →
 *        6 miniatura → 7 descripcion.txt / credits.txt → 8 QC (ffprobe, loudness, bucle, fotogramas).
 * Salidas:  <meta.output>.mp4  thumbnail.png  descripcion.txt  credits.txt  qc-report.json  qc/contact_sheet.jpg
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { spawnSync } = require('child_process');

const argv = process.argv.slice(2);
const scenesPath = argv.find((a) => !a.startsWith('--') && /\.json$/.test(a));
const flag = (n) => argv.includes('--' + n);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const die = (m) => { console.error('✖ ' + m); process.exit(1); };
if (!scenesPath) die('Uso: node studio/make-video.cjs <scenes.json> [opciones]  (ver cabecera del archivo)');

const ROOT = path.resolve(__dirname, '..');
const abs = path.resolve(scenesPath), rel = path.relative(ROOT, abs).split(path.sep).join('/');
const prodDir = path.dirname(abs);
const spec = JSON.parse(fs.readFileSync(abs, 'utf8')), meta = spec.meta || {};
const SK = path.join(ROOT, '.claude/skills');
const RENDER = path.join(SK, 'professional-video-editing/scripts/render.cjs');
const MIX = path.join(SK, 'cinematic-sound-design/scripts/mix.py');
const VOICE = path.join(SK, 'cinematic-sound-design/scripts/voiceover.py');
const QC = path.join(SK, 'social-media-video/scripts/qc.py');
const outName = meta.output || (meta.title || 'video').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const outDir = path.resolve(opt('out-dir', path.join(prodDir, 'entregables')));
const workDir = path.resolve(opt('work-dir', path.join(os.tmpdir(), 'studio-' + outName)));
fs.mkdirSync(outDir, { recursive: true }); fs.mkdirSync(workDir, { recursive: true });
const preview = flag('preview');
const shutter = parseInt(opt('shutter', preview ? '1' : (meta.shutter || 2)), 10);
const crf = opt('crf', preview ? '24' : '17'), preset = opt('preset', preview ? 'veryfast' : 'slow'), workers = opt('workers', '3');
const note = [], warn = (m) => { console.warn('⚠ ' + m); note.push(m); };
const step = (n, t) => console.log(`\n━━ ${n}. ${t}`);
const run = (cmd, args, o = {}) => { const r = spawnSync(cmd, args, Object.assign({ stdio: 'inherit', cwd: ROOT }, o)); return r; };

/* ---------------------------------------------------------------- 1 validar guion */
step(1, 'Validar guion');
const norm = (t) => String(t).replace(/\s+/g, ' ').trim().toUpperCase();
let problems = 0;
const total = spec.scenes.reduce((a, s) => a + s.duration, 0);
console.log(`  ${spec.scenes.length} escenas · ${total}s · ${meta.width || 1080}x${meta.height || 1920} @ ${meta.fps || 30}fps`);
if (meta.targetDuration && Math.abs(total - meta.targetDuration) > 0.5) warn(`La suma de escenas (${total}s) no coincide con la duración pedida (${meta.targetDuration}s). Se respeta la suma de escenas.`);
const used = new Set(), pending = [];
spec.scenes.forEach((s) => {
  const joined = (s.lines || [{ t: s.text }]).map((l) => (typeof l === 'string' ? l : l.t)).join(' ');
  if (norm(joined) !== norm(s.text)) { console.error(`  ✖ escena "${s.id}": las líneas no reproducen el texto exacto\n      líneas: ${norm(joined)}\n      texto:  ${norm(s.text)}`); problems++; }
  const words = norm(s.text).split(' ').length, wps = words / s.duration;
  if (wps > 3.6) warn(`Escena "${s.id}": ${words} palabras en ${s.duration}s = ${wps.toFixed(1)} pal/s (lectura exigente; límite recomendado ≈ 3,5). Texto exacto respetado.`);
  [s.image, ...(s.images || [])].filter(Boolean).forEach((k) => used.add(k));
});
used.forEach((k) => {
  const d = (spec.images || {})[k];
  if (!d) { console.error(`  ✖ imagen "${k}" no definida en images`); problems++; return; }
  const f = path.resolve(prodDir, d.file || '');
  if (!d.file || !fs.existsSync(f)) pending.push(k);
});
if (pending.length) {
  const msg = `Faltan imágenes: ${pending.join(', ')} (se mostraría «IMAGEN PENDIENTE»)`;
  if (flag('allow-missing-images') || preview) warn(msg); else { console.error('  ✖ ' + msg + '\n    Añádelas y rellena sus créditos, o usa --allow-missing-images para un borrador.'); problems++; }
}
if (problems) die(`${problems} problema(s) en el guion. Corrige y repite.`);
console.log('  ✔ guion válido');

/* ---------------------------------------------------------------- 2 lint */
step(2, 'Zona segura (lint sobre el DOM real)');
const lint = run('node', [RENDER, '--page', 'studio/player/index.html', '--query', 'scenes=' + rel + (pending.length ? '&allowMissing=1' : ''), '--lint', '--lint-out', path.join(workDir, 'lint.json')]);
if (lint.status === 2) die('Texto fuera de la zona segura o cortado (ver arriba).');
if (lint.status) die('El lint no pudo ejecutarse.');

/* ---------------------------------------------------------------- 3 render */
const silent = path.join(workDir, 'video_silent.mp4'), cues = path.join(workDir, 'cues.json'), metaOut = path.join(workDir, 'meta.json');
if (!flag('skip-render')) {
  step(3, `Render de fotogramas (shutter ${shutter}, crf ${crf}, ${preset})`);
  const r = run('node', [RENDER, '--page', 'studio/player/index.html', '--query', 'scenes=' + rel, '--out', silent, '--cues', cues, '--meta', metaOut, '--shutter', String(shutter), '--crf', crf, '--preset', preset, '--workers', workers]);
  if (r.status) die('El render falló.');
} else console.log('\n━━ 3. Render omitido (--skip-render): se reutiliza ' + silent);

/* ---------------------------------------------------------------- 4 audio + 5 mux */
const final = path.join(outDir, outName + '.mp4');
if (!flag('no-audio')) {
  const a = spec.audio || {}, vo = a.voiceover && a.voiceover.plan ? a.voiceover : null;
  step(4, 'Mezcla de audio (' + (vo ? 'locución + ' : '') + 'efectos sincronizados + música original + loudnorm)');
  const args = [MIX, '--cues', cues, '--out', path.join(workDir, 'audio.m4a'), '--report', path.join(workDir, 'audio_report.json'), '--lufs', String(a.targetLUFS || -16), '--music-gain', String((a.music && a.music.gain !== undefined) ? a.music.gain - 1 : -20), '--bpm', String((a.music && a.music.bpm) || 120)];
  if (a.music === null || a.music === false) args.push('--no-music');
  if (vo) {
    const wav = path.join(workDir, 'voz_timeline.wav'), spans = path.join(workDir, 'voz_spans.json');
    const v = run('python3', ['-I', VOICE, '--plan', path.resolve(prodDir, vo.plan), '--out', wav, '--duration', String(total), '--report', path.join(workDir, 'voz_report.json'), '--spans', spans]);
    if (v.status) die('No se pudo colocar la locución.');
    args.push('--voice', wav, '--voice-spans', spans, '--voice-gain', String(vo.gain || 0), '--duck-music', String(vo.duckMusic !== undefined ? vo.duckMusic : 9), '--duck-sfx', String(vo.duckSfx !== undefined ? vo.duckSfx : 5));
  }
  const r = run('python3', ['-I', ...args]); if (r.status) die('La mezcla de audio falló.');
  step(5, 'Mux (vídeo H.264 sin recodificar + AAC) con +faststart');
  const m = run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', silent, '-i', path.join(workDir, 'audio.m4a'), '-map', '0:v:0', '-map', '1:a:0', '-c', 'copy', '-movflags', '+faststart', '-shortest', final]);
  if (m.status) die('El mux falló.');
} else { fs.copyFileSync(silent, final); console.log('\n━━ 4–5. Sin audio (--no-audio)'); }
console.log('  ✔ ' + final);

/* ---------------------------------------------------------------- 6 miniatura */
step(6, 'Miniatura');
const th = meta.thumbnail || {}, sc = spec.scenes.find((s) => s.id === th.scene), t0 = spec.scenes.slice(0, sc ? spec.scenes.indexOf(sc) : 0).reduce((a, s) => a + s.duration, 0);
const tThumb = +(t0 + (th.at || 1.5)).toFixed(2);
run('node', [RENDER, '--page', 'studio/player/index.html', '--query', 'scenes=' + rel, '--still', String(tThumb), '--out', path.join(outDir, 'thumbnail.png')], { stdio: ['ignore', 'ignore', 'inherit'] });
console.log(`  ✔ thumbnail.png (escena "${th.scene || '—'}", t=${tThumb}s)`);

/* ---------------------------------------------------------------- 7 textos */
step(7, 'descripcion.txt y credits.txt');
const desc = [meta.description || '', (meta.hashtags || []).join(' ')].filter(Boolean).join('\n') + '\n';
fs.writeFileSync(path.join(outDir, 'descripcion.txt'), desc);
const cr = ['CRÉDITOS — ' + (meta.title || outName), '', 'IMÁGENES'];
used.forEach((k) => {
  const d = spec.images[k];
  const ok = d.source_url && d.author && d.license && fs.existsSync(path.resolve(prodDir, d.file || ''));
  cr.push(`- ${d.title}`);
  if (ok) { cr.push(`    Autor: ${d.author}`, `    Licencia: ${d.license}${d.license_url ? ' (' + d.license_url + ')' : ''}`, `    Origen: ${d.source_url}${d.page_url ? '\n    Página: ' + d.page_url : ''}`); if (d.status) cr.push(`    Nota: ${d.status}`); }
  else cr.push(`    PENDIENTE — ${d.status || 'sin fuente'}; no se inventan autor ni licencia.`);
});
const voc = spec.audio && spec.audio.voiceover;
if (voc && voc.plan) cr.push('', 'LOCUCIÓN', `- ${voc.credit || 'Locución aportada por el autor del vídeo'}`, '    Nota: la licencia y los derechos de uso de la voz dependen de las condiciones del servicio que la generó; el autor debe confirmarlos.');
cr.push('', 'MÚSICA Y EFECTOS', '- Música y efectos de sonido sintetizados por código para este proyecto (sin muestras de terceros): sin derechos de terceros.',
  '', 'TIPOGRAFÍAS', '- Bebas Neue, Anton, Inter, Oswald, Courier Prime — SIL Open Font License 1.1 (paquetes @fontsource, copias de licencia en .claude/skills/visual-consistency/assets/fonts/licenses/).', '',
  'NOTA', '- Las fotografías de stock (Pexels) son ilustrativas y modernas; no son material de época.');
fs.writeFileSync(path.join(outDir, 'credits.txt'), cr.join('\n') + '\n');
console.log('  ✔ descripcion.txt, credits.txt' + (pending.length ? `  (⚠ créditos PENDIENTES: ${pending.join(', ')})` : ''));

/* ---------------------------------------------------------------- 8 QC */
step(8, 'Control de calidad');
const qcArgs = ['-I', QC, final, '--width', String(meta.width || 1080), '--height', String(meta.height || 1920), '--fps', String(meta.fps || 30), '--duration', String(total), '--frames-dir', path.join(outDir, 'qc'), '--n-frames', '8', '--report', path.join(outDir, 'qc-report.json')];
if (meta.loop) qcArgs.push('--loop'); if (flag('no-audio')) qcArgs.push('--lufs-tol', '99');
const q = run('python3', qcArgs);
if (note.length) { console.log('\nAvisos del proceso:'); note.forEach((n) => console.log('  ⚠ ' + n)); fs.writeFileSync(path.join(outDir, 'avisos.txt'), note.join('\n') + '\n'); }
if (!flag('keep-work') && !process.env.KEEP_WORK) { /* los intermedios quedan en workDir (tmp) */ }
console.log(`\n${q.status ? '✖' : '✔'} Entregables en ${outDir}`);
process.exit(q.status ? 1 : 0);
