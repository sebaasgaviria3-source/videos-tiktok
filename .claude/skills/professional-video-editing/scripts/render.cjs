#!/usr/bin/env node
/**
 * render.cjs — renderiza una composición HTML/Studio a MP4 (o a stills PNG).
 *
 *   node render.cjs --page studio/player/index.html --query "scenes=studio/productions/x/scenes.json" \
 *        --out out/video.mp4 [--fps 30] [--workers 3] [--crf 16] [--preset medium] [--cues out/cues.json]
 *        [--shutter 4]   desenfoque de movimiento temporal: 4 sub-fotogramas por fotograma (obturador 180°)
 *   node render.cjs --page ... --lint [--lint-out lint.json]        (zona segura: texto cortado/fuera de zona; sale con código 2 si hay fallos)
 *   node render.cjs --page ... --still 12.5 --out frame.png         (un fotograma)
 *   node render.cjs --page ... --stills 1,5,9.5 --out-dir out/stills (varios fotogramas)
 *
 * Protocolo de la página (lo cumple timeline.js):
 *   window.__studioReady === true  cuando todo está cargado
 *   Studio.seek(t) aplica el fotograma t  | Studio.duration (s) | Studio.getCues()
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');
const { spawn } = require('child_process');

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  if (i < 0) return def;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
}
function die(msg) { console.error('✖ ' + msg); process.exit(1); }

const ROOT = (() => { let d = __dirname; while (d !== path.dirname(d)) { if (fs.existsSync(path.join(d, '.git')) || fs.existsSync(path.join(d, 'CLAUDE.md'))) return d; d = path.dirname(d); } return process.cwd(); })();
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.wav': 'audio/wav' };

function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      try {
        const u = decodeURIComponent(req.url.split('?')[0]);
        const f = path.normalize(path.join(ROOT, u));
        if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end('forbidden'); }
        if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        fs.createReadStream(f).pipe(res);
      } catch (e) { res.writeHead(500); res.end(String(e)); }
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

async function openPage(browser, url, W, H) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console.error: ' + m.text()); });
  page.on('requestfailed', (r) => errs.push('requestfailed: ' + r.url()));
  await page.goto(url, { waitUntil: 'load' });
  try {
    await page.waitForFunction(() => window.__studioReady === true || window.__studioError, null, { timeout: 90000 });
  } catch (e) { throw new Error('La página no terminó de cargar (¿error en la composición?)\n' + errs.join('\n')); }
  const err = await page.evaluate(() => window.__studioError || null);
  if (err) throw new Error('Error en la composición:\n' + err + '\n' + errs.join('\n'));
  return { ctx, page, errs };
}

async function grab(cdp) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, fromSurface: true });
  return Buffer.from(data, 'base64');
}

(async () => {
  const pagePath = arg('page'); if (!pagePath || pagePath === true) die('Falta --page <ruta/al/index.html>');
  const W = parseInt(arg('width', 1080), 10), H = parseInt(arg('height', 1920), 10), FPS = parseFloat(arg('fps', 30));
  const query = arg('query', ''); const q = 'render=1' + (query && query !== true ? '&' + query : '');
  const out = arg('out'); const still = arg('still'); const stills = arg('stills'); const outDir = arg('out-dir');
  const workers = Math.max(1, parseInt(arg('workers', Math.max(1, Math.min(3, os.cpus().length - 1))), 10));
  const crf = String(arg('crf', 16)); const preset = String(arg('preset', 'medium'));
  const cuesOut = arg('cues'); const metaOut = arg('meta');
  const durOverride = arg('duration');
  const SH = Math.max(1, parseInt(arg('shutter', 1), 10) || 1);   // sub-fotogramas por fotograma (1 = sin desenfoque)

  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { die('No se encuentra el módulo "playwright" (revisa NODE_PATH). Ejecuta doctor.cjs'); }

  const srv = await startServer();
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const url = base + pagePath.replace(/^\//, '') + '?' + q;
  const browser = await chromium.launch({ args: ['--no-sandbox', '--force-color-profile=srgb', '--disable-lcd-text', '--font-render-hinting=none', '--hide-scrollbars', '--disable-gpu-vsync'] });
  const t0 = Date.now();
  try {
    const first = await openPage(browser, url, W, H);
    const info = await first.page.evaluate(() => ({ duration: Studio.duration, cues: Studio.getCues(), scenes: Studio.scenes.map((s) => ({ id: s.id, start: s.start, end: s.end })), warnings: window.__studioWarnings || [] }));
    const duration = durOverride && durOverride !== true ? parseFloat(durOverride) : info.duration;
    if (cuesOut && cuesOut !== true) { fs.mkdirSync(path.dirname(cuesOut), { recursive: true }); fs.writeFileSync(cuesOut, JSON.stringify({ duration, fps: FPS, cues: info.cues }, null, 2)); }
    if (metaOut && metaOut !== true) { fs.mkdirSync(path.dirname(metaOut), { recursive: true }); fs.writeFileSync(metaOut, JSON.stringify({ duration, fps: FPS, width: W, height: H, scenes: info.scenes, warnings: info.warnings }, null, 2)); }
    if (info.warnings && info.warnings.length) info.warnings.forEach((w) => console.warn('⚠ ' + w));

    /* ---------- lint de zona segura ---------- */
    if (arg('lint')) {
      const times = [];
      for (const sc of info.scenes) { const d = sc.end - sc.start; for (const f of [0.55, 0.75, 0.93]) times.push(+(sc.start + d * f).toFixed(3)); }
      const issues = [];
      for (const t of times) issues.push(...await first.page.evaluate((tt) => Studio.lint(tt), t));
      const lo = arg('lint-out'); if (lo && lo !== true) { fs.mkdirSync(path.dirname(path.resolve(lo)), { recursive: true }); fs.writeFileSync(lo, JSON.stringify({ checked_times: times, issues }, null, 2)); }
      console.log(issues.length ? `✖ lint: ${issues.length} problema(s) de zona segura` : `✔ lint: texto dentro de la zona segura en ${times.length} instantes (${info.scenes.length} escenas)`);
      issues.slice(0, 30).forEach((i) => console.log(`   ${i.scene} @${i.t}s  «${i.text}»  ${i.problem}  rect=${i.rect.join(',')}`));
      await browser.close(); srv.close(); process.exitCode = issues.length ? 2 : 0; return;
    }

    /* ---------- stills ---------- */
    if (still !== undefined || stills !== undefined) {
      const times = still !== undefined ? [parseFloat(still)] : String(stills).split(',').map(parseFloat);
      const cdp = await first.ctx.newCDPSession(first.page);
      for (const t of times) {
        await first.page.evaluate((tt) => Studio.seek(tt), t);
        const buf = await grab(cdp);
        let f;
        if (still !== undefined) f = out && out !== true ? out : `still_${t}.png`;
        else { fs.mkdirSync(outDir, { recursive: true }); f = path.join(outDir, `still_${String(t).replace('.', '_')}.png`); }
        fs.mkdirSync(path.dirname(path.resolve(f)), { recursive: true });
        fs.writeFileSync(f, buf); console.log('✔ still ' + t + 's → ' + f);
      }
      if (first.errs.length) console.warn(first.errs.join('\n'));
      await browser.close(); srv.close(); return;
    }

    /* ---------- vídeo ---------- */
    if (!out || out === true) die('Falta --out video.mp4');
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    const NOUT = Math.round(duration * FPS), N = NOUT * SH;
    // tiempo de cada sub-fotograma: ventana de exposición de 180° (media duración del fotograma) centrada en el instante del fotograma
    const timeOf = (j) => { const i = Math.floor(j / SH), k = j % SH; return SH === 1 ? i / FPS : i / FPS + (((k + 0.5) / SH) - 0.5) * (0.5 / FPS); };
    console.log(`▶ Renderizando ${NOUT} fotogramas${SH > 1 ? ' × ' + SH + ' sub-fotogramas (motion blur)' : ''} (${duration}s @ ${FPS}fps, ${W}x${H}) con ${workers} worker(s)…`);

    const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS * SH), '-c:v', 'png', '-i', '-',
      '-vf', (SH > 1 ? `tmix=frames=${SH},select='eq(mod(n\\,${SH})\\,${SH - 1})',setpts=N/(${FPS}*TB),` : '') + 'scale=in_range=full:out_range=limited:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int+bitexact,format=yuv420p',
      '-c:v', 'libx264', '-preset', preset, '-crf', crf, '-profile:v', 'high', '-level', '4.2', '-g', String(Math.round(FPS * 2)), '-bf', '2',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-r', String(FPS), '-an', '-movflags', '+faststart', out]);
    let ffErr = ''; ff.stderr.on('data', (d) => { ffErr += d; });
    const ffDone = new Promise((res) => ff.on('close', res));
    ff.stdin.on('error', () => {});

    const ready = new Map(); let next = 0; let failed = null;
    const pages = [first];
    for (let k = 1; k < workers; k++) pages.push(await openPage(browser, url, W, H));

    const work = pages.map(async (pg, k) => {
      const cdp = await pg.ctx.newCDPSession(pg.page);
      for (let i = k; i < N && !failed; i += workers) {
        while (i - next > workers * 6 && !failed) await new Promise((r) => setTimeout(r, 8)); // contrapresión
        await pg.page.evaluate((tt) => Studio.seek(tt), timeOf(i));
        ready.set(i, await grab(cdp));
      }
    }).map((p) => p.catch((e) => { failed = e; }));

    const feeder = (async () => {
      for (; next < N; next++) {
        while (!ready.has(next)) { if (failed) return; await new Promise((r) => setTimeout(r, 4)); }
        const buf = ready.get(next); ready.delete(next);
        if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
        if ((next + 1) % (60 * SH) === 0 || next + 1 === N) {
          const el = (Date.now() - t0) / 1000, fpsr = (next + 1) / el;
          process.stdout.write(`\r  ${next + 1}/${N}  (${fpsr.toFixed(1)} fps de render, ETA ${(Math.max(0, N - next - 1) / fpsr).toFixed(0)}s)   `);
        }
      }
    })();
    await Promise.all([...work, feeder]);
    ff.stdin.end(); await ffDone; process.stdout.write('\n');
    if (failed) throw failed;
    if (ffErr.trim()) console.error(ffErr);
    const errs = pages.flatMap((p) => p.errs);
    if (errs.length) console.warn('⚠ Avisos de página:\n' + [...new Set(errs)].join('\n'));
    console.log(`✔ ${out}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (e) { console.error('✖ ' + (e && e.stack || e)); process.exitCode = 1; }
  finally { await browser.close().catch(() => {}); srv.close(); }
})();
