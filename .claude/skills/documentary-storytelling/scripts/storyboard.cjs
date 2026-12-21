#!/usr/bin/env node
/**
 * storyboard.cjs — revisa (y crea) el guion de un vídeo antes de producir.
 *
 *   node storyboard.cjs <scenes.json>                   tabla de escenas + diagnóstico de ritmo y variedad
 *   node storyboard.cjs --init "frase 1" "frase 2" ...  [--duration 15] [--out scenes.json] [--theme xray]
 *                                                      crea un scenes.json base repartiendo el tiempo por nº de palabras
 *
 * Diagnóstico (todo orientativo; el criterio final es visual):
 *   · palabras por segundo (lectura cómoda ≤ 3,5; > 4 = ilegible en móvil)
 *   · gancho: la primera escena debe durar ≤ 4 s y tener ≤ 12 palabras
 *   · variedad: dos escenas seguidas NO deben repetir plantilla ni transición (si se repite, parece una presentación)
 *   · escalas: cada escena con texto debería usar ≥ 2 tamaños (jerarquía) — si no, es un «párrafo»
 *   · bucle: meta.loop debería estar activo para redes
 */
'use strict';
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const words = (t) => String(t).trim().split(/\s+/).filter(Boolean).length;

if (args[0] === '--init') {
  const sentences = args.slice(1).filter((a, i, arr) => !a.startsWith('--') && !['--duration', '--out', '--theme'].includes(arr[i - 1]));
  if (!sentences.length) { console.error('Indica al menos una frase entre comillas.'); process.exit(1); }
  const total = parseFloat(opt('duration', 15)), tw = sentences.reduce((a, s) => a + words(s), 0);
  const TPL = ['hook', 'hero', 'glow', 'twist', 'symbol', 'scan', 'pulse', 'stack', 'closing'], TR = ['scan', 'lights', 'whip', 'flash', 'xwipe', 'zoom', 'glitch'];
  const scenes = sentences.map((s, i) => ({
    id: 'escena' + (i + 1), duration: Math.max(2.5, +(total * words(s) / tw).toFixed(1)), template: i === 0 ? 'hook' : i === sentences.length - 1 ? 'closing' : TPL[1 + ((i - 1) % (TPL.length - 2))],
    ...(i ? { transition: { type: TR[(i - 1) % TR.length], dur: 0.2 } } : {}), text: s.toUpperCase(), lines: [{ t: s.toUpperCase(), size: 'l', anim: 'slam' }],
  }));
  const out = { meta: { title: 'Nuevo vídeo', theme: opt('theme', 'xray'), fps: 30, width: 1080, height: 1920, loop: true, account: '', output: 'video', description: '', hashtags: [] }, audio: { music: { preset: 'xray-pulse', bpm: 120, gain: -19 }, sfx: true, voiceover: null, targetLUFS: -16, truePeak: -1.5 }, images: {}, scenes };
  const f = opt('out', 'scenes.json'); fs.writeFileSync(f, JSON.stringify(out, null, 1)); console.log('✔ ' + f + ' — ahora asigna tamaños (lines[].size), plantillas e imágenes por escena'); process.exit(0);
}

const file = args.find((a) => /\.json$/.test(a)); if (!file) { console.error('Uso: storyboard.cjs <scenes.json> | --init "frase" ...'); process.exit(1); }
const spec = JSON.parse(fs.readFileSync(file, 'utf8')), S = spec.scenes;
let t = 0, issues = 0; const warn = (m) => { issues++; console.log('  ⚠ ' + m); };
console.log('\n  #  id            t0     dur  pal  pal/s  plantilla  transición   tamaños');
S.forEach((s, i) => {
  const w = words(s.text), wps = w / s.duration, sizes = [...new Set((s.lines || []).map((l) => l.size || 'l'))];
  console.log(`  ${String(i + 1).padStart(2)} ${s.id.padEnd(13)} ${t.toFixed(1).padStart(5)} ${String(s.duration).padStart(5)} ${String(w).padStart(4)} ${wps.toFixed(1).padStart(6)}  ${(s.template || s.layout || '—').padEnd(9)}  ${((s.transition || {}).type || (i ? (spec.meta.transition || {}).type || 'scan' : '—')).padEnd(10)}  ${sizes.join(',')}`);
  if (wps > 3.6) warn(`"${s.id}": ${wps.toFixed(1)} pal/s — demasiado rápido para leer (acorta texto o alarga la escena)`);
  if (sizes.length < 2 && w > 4) warn(`"${s.id}": un solo tamaño de letra — sin jerarquía (usa 2–3 niveles: dato grande + contexto pequeño)`);
  if (i && (s.template || s.layout) === (S[i - 1].template || S[i - 1].layout)) warn(`"${s.id}": misma plantilla que la escena anterior (efecto presentación de diapositivas)`);
  if (i > 1 && s.transition && S[i - 1].transition && s.transition.type === S[i - 1].transition.type) warn(`"${s.id}": misma transición que la anterior (${s.transition.type})`);
  t += s.duration;
});
console.log(`\n  Total ${t}s · ${S.length} escenas · media ${(t / S.length).toFixed(1)} s/escena · ${(S.reduce((a, s) => a + words(s.text), 0) / t).toFixed(1)} pal/s global`);
if (S[0].duration > 4.2 || words(S[0].text) > 12) warn('el gancho debería durar ≤ 4 s y tener ≤ 12 palabras');
if (!spec.meta.loop) warn('meta.loop está desactivado (en TikTok/Reels el bucle mejora la retención)');
if (spec.meta.targetDuration && Math.abs(spec.meta.targetDuration - t) > 0.5) warn(`la suma de escenas (${t}s) ≠ duración pedida (${spec.meta.targetDuration}s)`);
console.log(issues ? `\n  ${issues} aviso(s). Revísalos antes de renderizar.\n` : '\n  ✔ Guion equilibrado.\n');
