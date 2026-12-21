#!/usr/bin/env node
/**
 * doctor.cjs — inventario de herramientas y dependencias para producir vídeo.
 * No instala nada. Sale con código 1 si falta algo imprescindible.
 *   node .claude/skills/professional-video-editing/scripts/doctor.cjs [--json]
 */
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const run = (cmd, args) => { try { const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 15000 }); return r.status === 0 ? (r.stdout + r.stderr).trim() : null; } catch (e) { return null; } };
const first = (s) => (s || '').split('\n')[0].slice(0, 110);
const ROOT = (() => { let d = __dirname; while (d !== path.dirname(d)) { if (fs.existsSync(path.join(d, '.git'))) return d; d = path.dirname(d); } return process.cwd(); })();
const res = []; // {group,name,ok,detail,required}
const add = (group, name, ok, detail, required = false) => res.push({ group, name, ok: !!ok, detail: detail || '', required });

// Núcleo
const ffv = run('ffmpeg', ['-version']); add('núcleo', 'ffmpeg', ffv, first(ffv), true);
const ffp = run('ffprobe', ['-version']); add('núcleo', 'ffprobe', ffp, first(ffp), true);
add('núcleo', 'node', true, process.version, true);
const py = run('python3', ['--version']); add('núcleo', 'python3', py, py, true);
let pw = null; try { pw = require('playwright/package.json').version; } catch (e) {}
add('núcleo', 'playwright (node)', pw, pw ? 'v' + pw : 'no resoluble (NODE_PATH=' + (process.env.NODE_PATH || '') + ')', true);
const chromeDir = '/opt/pw-browsers';
let chrome = false; try { chrome = fs.existsSync(chromeDir) && fs.readdirSync(chromeDir).some((d) => d.startsWith('chromium')); } catch (e) {}
add('núcleo', 'chromium (playwright)', chrome, chrome ? chromeDir : 'no encontrado en ' + chromeDir, true);
const np = run('python3', ['-c', 'import numpy;print(numpy.__version__)']); add('núcleo', 'python numpy', np, np ? 'v' + np : 'falta (necesario para sfx.py/mix.py)', true);
const pl = run('python3', ['-c', 'import PIL;print(PIL.__version__)']); add('núcleo', 'python pillow', pl, pl ? 'v' + pl : 'falta (opcional: qc/paleta)', false);

// ffmpeg: filtros y codecs que usan las skills
if (ffv) {
  const filters = run('ffmpeg', ['-hide_banner', '-filters']) || '';
  const enc = run('ffmpeg', ['-hide_banner', '-encoders']) || '';
  for (const f of ['loudnorm', 'xfade', 'drawtext', 'tile', 'blackdetect', 'freezedetect', 'silencedetect', 'ebur128', 'alimiter', 'sidechaincompress', 'tmix']) add('ffmpeg', 'filtro ' + f, new RegExp('\\s' + f + '\\s').test(filters), '', f === 'loudnorm');
  add('ffmpeg', 'encoder libx264', /libx264\s/.test(enc), '', true);
  add('ffmpeg', 'encoder aac', /\saac\s/.test(enc), '', true);
}

// Opcionales (no se instalan sin permiso)
add('opcional', 'TTS local (espeak/piper)', run('which', ['espeak-ng']) || run('which', ['piper']), 'sin motor TTS → voz en off debe aportarla el usuario');
const edge = run('python3', ['-c', 'import edge_tts;print(edge_tts.__version__)']); add('opcional', 'edge-tts', edge, edge ? 'v' + edge : 'no instalado (además requiere red hacia el servicio de voz de Microsoft)');
add('opcional', 'yt-dlp', run('which', ['yt-dlp']), '');
add('opcional', 'ImageMagick convert', run('which', ['convert']), '');
add('opcional', 'sox', run('which', ['sox']), 'no necesario: sfx.py sintetiza con numpy');

// Activos del proyecto
const need = [
  '.claude/skills/visual-consistency/assets/fonts/bebas-neue-latin-400-normal.woff2',
  '.claude/skills/visual-consistency/assets/fonts/anton-latin-400-normal.woff2',
  '.claude/skills/visual-consistency/assets/fonts/inter-latin-wght-normal.woff2',
  '.claude/skills/visual-consistency/assets/fonts/oswald-latin-wght-normal.woff2',
  '.claude/skills/visual-consistency/assets/fonts/courier-prime-latin-700-normal.woff2',
  '.claude/skills/motion-graphics/assets/geo/countries-50m.json',
];
for (const f of need) add('activos', path.basename(f), fs.existsSync(path.join(ROOT, f)), '', true);

// Red (informativo)
const net = {};
for (const h of ['registry.npmjs.org', 'upload.wikimedia.org', 'commons.wikimedia.org']) {
  const r = spawnSync('curl', ['-s', '-o', '/dev/null', '-m', '8', '-w', '%{http_code}', '-I', 'https://' + h + '/'], { encoding: 'utf8' });
  net[h] = (r.stdout || '000').trim();
}
add('red', 'registry.npmjs.org', net['registry.npmjs.org'] !== '000' && net['registry.npmjs.org'] !== '403', 'HTTP ' + net['registry.npmjs.org']);
add('red', 'Wikimedia (imágenes de dominio público)', net['upload.wikimedia.org'] !== '000' && net['upload.wikimedia.org'] !== '403', 'upload: HTTP ' + net['upload.wikimedia.org'] + ' · commons: HTTP ' + net['commons.wikimedia.org'] + (net['upload.wikimedia.org'] === '000' || net['upload.wikimedia.org'] === '403' ? ' → host bloqueado por la red del entorno' : ''));

const sys = { cpus: os.cpus().length, ramGB: (os.totalmem() / 1e9).toFixed(1), platform: os.platform() + ' ' + os.release() };
if (process.argv.includes('--json')) { console.log(JSON.stringify({ sys, res }, null, 2)); }
else {
  console.log(`Máquina: ${sys.cpus} CPU · ${sys.ramGB} GB RAM · ${sys.platform}\n`);
  let g = '';
  for (const r of res) {
    if (r.group !== g) { g = r.group; console.log('\n[' + g + ']'); }
    console.log(`  ${r.ok ? '✔' : r.required ? '✖' : '·'} ${r.name.padEnd(40)} ${r.detail}`);
  }
}
const missing = res.filter((r) => r.required && !r.ok);
if (!process.argv.includes('--json')) console.log(missing.length ? `\n✖ Faltan ${missing.length} requisitos imprescindibles.` : '\n✔ Todo lo imprescindible está disponible.');
process.exit(missing.length ? 1 : 0);
