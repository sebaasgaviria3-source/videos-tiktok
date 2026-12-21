/*!
 * MG — motion graphics sobre el motor Studio (determinista, sin dependencias).
 *
 * Ambiente:     MG.background  MG.dust  MG.accountMark  MG.shade
 * Imágenes:     MG.prepareImage  MG.imageFrame (revelado por escáner, inclinación, ping)  MG.photoStack
 * Vectoriales:  MG.screen  MG.tube  MG.bigX  MG.rings  MG.rays  MG.core  MG.floor  MG.cross
 *               MG.burst  MG.ecg  MG.ticks  MG.staticPatch  MG.ruler  MG.hudCorners  MG.ping
 * Todos los `at` son relativos al inicio de la escena. `layer`: 'far' | 'mid' (defecto) | 'near'.
 */
(function (g) {
  'use strict';
  const S = g.Studio;
  const MG = {};
  const NS = 'http://www.w3.org/2000/svg';
  const warn = (m) => { (g.__studioWarnings = g.__studioWarnings || []).push(m); };
  MG.warn = warn;
  const L = (scene, o, def) => scene[(o && o.layer) || def || 'mid'] || scene.cam;

  /* ----------------------------------------------------------- fondo y acabado */
  MG.background = function (o = {}) {
    const th = S.theme, tx = th.texture, H = S.H, dur = o.duration || S.duration;
    const bg = S.layers.bg, ov = S.layers.overlay;
    bg.style.background = 'var(--bg)';
    const glow = S.el('div', 'bg-glow', {
      position: 'absolute', inset: '0',
      background: th.key === 'xray'
        ? 'radial-gradient(70% 42% at 50% 40%, rgba(0,229,255,0.14), rgba(0,229,255,0) 72%), radial-gradient(90% 38% at 50% 105%, rgba(0,229,255,0.09), rgba(0,229,255,0) 70%), radial-gradient(120% 90% at 50% 50%, var(--bg2), var(--bg) 70%)'
        : 'radial-gradient(90% 60% at 50% 40%, var(--bg2), var(--bg) 75%)',
    }, bg);
    let band = null;
    if (th.key === 'xray') band = S.el('div', 'bg-band', { position: 'absolute', left: '0', top: '0', width: '100%', height: '420px', background: 'linear-gradient(180deg, rgba(0,229,255,0) 0%, rgba(0,229,255,0.06) 50%, rgba(0,229,255,0) 100%)', willChange: 'transform' }, bg);
    const cycles = Math.max(1, Math.round(dur / (o.bandPeriod || 6)));
    S.on((t) => {
      if (band) { const p = ((t / dur) * cycles) % 1; band.style.transform = `translateY(${(-420 + p * (H + 420)).toFixed(1)}px)`; }
      glow.style.opacity = (0.92 + 0.08 * S.noise1(t * 0.8, 3)).toFixed(3);
    });
    // la viñeta va DEBAJO del texto para que el blanco no se apague en los bordes
    if (tx.vignette) S.el('div', 'bg-vig', { position: 'absolute', inset: '0', background: `radial-gradient(ellipse at 50% 46%, rgba(0,0,0,0) 42%, rgba(0,0,0,${tx.vignette}) 100%)` }, bg);
    if (tx.scanlines) S.el('div', 'ov-scan', { position: 'absolute', inset: '0', background: `repeating-linear-gradient(180deg, rgba(0,0,0,${tx.scanlines}) 0px, rgba(0,0,0,${tx.scanlines}) 1px, rgba(0,0,0,0) 3px)`, mixBlendMode: 'multiply' }, ov);
    if (tx.grain) {
      const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); const id = x.createImageData(256, 256); const r = S.rng(7);
      for (let i = 0; i < id.data.length; i += 4) { const v = (r() * 255) | 0; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
      x.putImageData(id, 0, 0);
      const gr = S.el('div', 'ov-grain', { position: 'absolute', inset: '-256px', backgroundImage: `url(${c.toDataURL()})`, backgroundSize: '256px 256px', opacity: String(tx.grain), mixBlendMode: 'overlay' }, ov);
      S.on((t) => { const rr = S.rng(Math.round(t * S.fps) * 31 + 5); gr.style.transform = `translate(${(rr() * 256) | 0}px, ${(rr() * 256) | 0}px)`; });
    }
  };

  // Partículas de iones/polvo flotando (profundidad = tamaño + brillo). Persistentes en todo el vídeo.
  MG.dust = function (o = {}) {
    const W = S.W, H = S.H, n = o.count || 120;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    Object.assign(c.style, { position: 'absolute', inset: '0', mixBlendMode: 'screen', opacity: String(o.opacity || 0.9) });
    S.layers.bg.appendChild(c);
    const ctx = c.getContext('2d'), r = S.rng(o.seed || 21);
    const P = Array.from({ length: n }, () => ({ x: r() * W, y: r() * H, z: 0.25 + r() * 0.75, vx: (r() - 0.5) * 16, vy: -(12 + r() * 46), ph: r() * 6.28 }));
    S.on((t) => {
      ctx.clearRect(0, 0, W, H);
      for (const p of P) {
        const x = (((p.x + p.vx * t * p.z) % W) + W) % W, y = (((p.y + p.vy * t * p.z) % H) + H) % H;
        const tw = 0.5 + 0.5 * Math.sin(t * 1.7 + p.ph), a = 0.10 + 0.55 * p.z * tw, rad = 1 + p.z * 3.4;
        ctx.fillStyle = `rgba(150,245,255,${a.toFixed(3)})`; ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.2832); ctx.fill();
        if (p.z > 0.8) { ctx.fillStyle = `rgba(0,229,255,${(a * 0.18).toFixed(3)})`; ctx.beginPath(); ctx.arc(x, y, rad * 4.5, 0, 6.2832); ctx.fill(); }
      }
    });
  };

  MG.accountMark = function (text, o = {}) {
    const th = S.theme;
    const e = S.el('div', 'acct', {
      position: 'absolute', left: (o.x !== undefined ? o.x : th.safe.x0) + 'px', top: (o.y !== undefined ? o.y : S.H - 120) + 'px',
      display: 'flex', alignItems: 'center', gap: '14px', fontFamily: 'var(--font-body)', fontWeight: '600', fontSize: (th.type.markSize || 30) + 'px',
      letterSpacing: '0.04em', color: 'var(--text)', opacity: String(o.opacity || 0.78), textShadow: '0 2px 10px var(--shadow)',
    }, S.layers.ui);
    e.dataset.role = 'mark';
    S.el('span', 'acct-dot', { width: '12px', height: '12px', background: 'var(--accent)', boxShadow: '0 0 14px var(--accent)', display: 'inline-block' }, e);
    S.el('span', '', {}, e).textContent = text;
    return e;
  };

  // Oscurecimiento/viñeta animada sobre la escena (cierra la mirada, baja la exposición)
  MG.shade = function (scene, o = {}) {
    const T = scene.start + (o.at || 0);
    const e = S.el('div', 'mg-shade', { position: 'absolute', inset: '0', pointerEvents: 'none', background: `radial-gradient(ellipse at 50% 48%, rgba(2,4,10,${o.inner || 0}) 0%, rgba(2,4,10,${o.mid || 0.2}) 45%, rgba(2,4,10,${o.outer || 0.92}) 100%)`, opacity: '0' }, L(scene, o, 'near'));
    S.fromTo(e, { opacity: o.from === undefined ? 0 : o.from }, { opacity: o.to === undefined ? 1 : o.to }, T, o.dur || scene.end - T, o.ease || 'inOutCubic');
    return e;
  };

  // Placa de degradado bajo un bloque de texto (legibilidad sobre gráficos luminosos). dir: 'down' oscurece hacia abajo, 'up' hacia arriba
  MG.plate = function (scene, o) {
    const e = S.el('div', 'mg-plate', { position: 'absolute', left: '0', top: o.y0 + 'px', width: S.W + 'px', height: (o.y1 - o.y0) + 'px', pointerEvents: 'none',
      background: `linear-gradient(${o.dir === 'up' ? '0deg' : '180deg'}, rgba(6,10,20,0) 0%, rgba(6,10,20,${o.alpha || 0.78}) 55%, rgba(6,10,20,${o.alpha || 0.78}) 100%)` }, L(scene, o, 'mid'));
    e.dataset.role = 'plate'; return e;
  };

  /* -------------------------------------------------------------------- imágenes */
  const RAMPS = {
    cyan: [[0, [4, 10, 20]], [0.38, [6, 64, 86]], [0.72, [0, 205, 232]], [1, [225, 253, 255]]],
    mono: [[0, [6, 8, 12]], [1, [245, 247, 250]]],
  };
  function ramp(stops, v) {
    for (let i = 1; i < stops.length; i++) if (v <= stops[i][0]) {
      const [a, ca] = stops[i - 1], [b, cb] = stops[i], k = (v - a) / (b - a || 1);
      return [ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, ca[2] + (cb[2] - ca[2]) * k];
    }
    return stops[stops.length - 1][1];
  }
  /** Carga una imagen y devuelve un <canvas> tratado (reescalado + duotono + niveles). null si no carga. */
  MG.prepareImage = async function (src, o = {}) {
    const img = new Image(); img.src = src;
    try { await img.decode(); } catch (e) { return null; }
    const maxW = o.maxW || 1800, sc = Math.min(1, maxW / img.naturalWidth);
    const w = Math.max(2, Math.round(img.naturalWidth * sc)), h = Math.max(2, Math.round(img.naturalHeight * sc));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h);
    const treat = o.treat || 'none';
    if (treat !== 'none') {
      const d = x.getImageData(0, 0, w, h), p = d.data, n = w * h;
      const Lm = new Float32Array(n), hist = new Uint32Array(256);
      for (let i = 0; i < n; i++) { const l = (0.2126 * p[i * 4] + 0.7152 * p[i * 4 + 1] + 0.0722 * p[i * 4 + 2]) / 255; Lm[i] = l; hist[(l * 255) | 0]++; }
      let lo = 0, hi = 255, acc = 0;
      for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n * 0.01) { lo = i; break; } }
      acc = 0; for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc >= n * 0.01) { hi = i; break; } }
      lo /= 255; hi = Math.max(hi / 255, lo + 0.05);
      const stops = RAMPS[treat.startsWith('cyan') ? 'cyan' : 'mono'], inv = treat.endsWith('invert'), gamma = o.gamma || 1;
      for (let i = 0; i < n; i++) {
        let l = Math.min(1, Math.max(0, (Lm[i] - lo) / (hi - lo))); l = Math.pow(l, gamma); if (inv) l = 1 - l;
        const col = ramp(stops, l); p[i * 4] = col[0]; p[i * 4 + 1] = col[1]; p[i * 4 + 2] = col[2]; p[i * 4 + 3] = 255;
      }
      x.putImageData(d, 0, 0);
    }
    return c;
  };
  function placeholderCanvas(label, w = 900, h = 1200) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    x.fillStyle = '#0F1830'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(0,229,255,0.35)'; x.lineWidth = 2;
    for (let i = -h; i < w; i += 36) { x.beginPath(); x.moveTo(i, h); x.lineTo(i + h, 0); x.stroke(); }
    x.fillStyle = 'rgba(10,15,26,0.8)'; x.fillRect(w * 0.1, h * 0.43, w * 0.8, h * 0.14);
    x.fillStyle = '#00E5FF'; x.font = `600 ${Math.round(w / 24)}px Inter, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('IMAGEN PENDIENTE (vista previa)', w / 2, h / 2 - w / 40); x.fillStyle = '#fff'; x.fillText(label, w / 2, h / 2 + w / 40);
    return c;
  }
  function coverCanvas(cv, box, focus) {
    const k = Math.max(box.w / cv.width, box.h / cv.height), dw = cv.width * k, dh = cv.height * k;
    const fx = (focus ? focus.x : 50) / 100, fy = (focus ? focus.y : 40) / 100;
    cv.style.cssText = `position:absolute;width:${dw}px;height:${dh}px;left:${-(dw - box.w) * fx}px;top:${-(dh - box.h) * fy}px;transform-origin:${fx * 100}% ${fy * 100}%;`;
  }

  /**
   * Marco de imagen con carácter: inclinación, revelado (scan = barra de luz que barre; wipe = cortina), zoom lento,
   * esquinas HUD y «ping» opcional sobre un punto de interés ({x,y} en % del marco).
   * o: canvas, box, at, reveal('scan'|'wipe'|'pop'), rdur, tilt, tiltTo, focus, zoom, pan, ping, label, corners, glow
   */
  MG.imageFrame = function (scene, o) {
    const box = o.box, T = scene.start + (o.at || 0), end = scene.end, parent = L(scene, o, 'mid');
    const holder = S.el('div', 'imgholder', { position: 'absolute', left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px', transformOrigin: '50% 50%' }, parent);
    holder.dataset.role = 'image';
    const frame = S.el('div', 'imgframe', { position: 'absolute', inset: '0', overflow: 'hidden', border: '2px solid var(--line)', background: 'var(--bg3)', boxShadow: `0 0 ${o.glow === undefined ? 70 : o.glow}px rgba(0,229,255,0.22), 0 36px 90px rgba(0,0,0,0.6)` }, holder);
    let cv = o.canvas;
    if (!cv) { cv = placeholderCanvas(o.label || scene.id); warn(`Imagen no disponible en la escena "${scene.id}" (${o.label || 'sin nombre'}); se muestra marcador de posición`); holder.dataset.placeholder = '1'; }
    coverCanvas(cv, box, o.focus); frame.appendChild(cv);
    const z = o.zoom || [1.0, 1 + (S.theme.motion.zoomPerScene || 0.1)], pan = o.pan || [0, 0, 0, 0];
    S.fromTo(cv, { scale: z[0], x: pan[0], y: pan[1] }, { scale: z[1], x: pan[2], y: pan[3] }, T, end - T, 'inOutQuad');
    const tilt = o.tilt || 0; if (tilt) S.fromTo(holder, { rotate: tilt }, { rotate: o.tiltTo !== undefined ? o.tiltTo : tilt * 0.35 }, T, end - T, 'inOutQuad');
    const rd = o.rdur || 0.6, reveal = o.reveal || 'scan';
    S.fromTo(holder, { opacity: 0 }, { opacity: 1 }, T, 0.04, 'linear');
    let tEnd = T + 0.3;
    if (reveal === 'scan') {
      S.fromTo(frame, { clipR: 100 }, { clipR: 0 }, T, rd, 'inOutCubic');
      const bar = S.el('div', 'img-scanbar', { position: 'absolute', top: '-3%', height: '106%', width: '8px', left: '0%', background: 'var(--flash-core)', boxShadow: '0 0 24px 8px var(--accent), 0 0 90px 30px var(--accent-glow)', visibility: 'hidden' }, holder);
      S.fromTo(bar, { left: '0%' }, { left: '100%' }, T, rd, 'inOutCubic'); S.show(bar, T, T + rd + 0.02);
      S.fromTo(cv, { brightness: 2.6 }, { brightness: 1 }, T, rd + 0.5, 'outCubic');
      tEnd = T + rd;
      if (o.sfx !== false) S.cue('scan', T, { gain: -15, dur: rd });
    } else if (reveal === 'wipe') {
      S.fromTo(frame, { clipT: 100, scale: 1.05 }, { clipT: 0, scale: 1 }, T, 0.34, 'outExpo'); S.fromTo(cv, { brightness: 2.2 }, { brightness: 1 }, T, 0.45, 'outCubic');
      if (o.sfx !== false) S.cue('whoosh', T, { gain: -16 });
    } else { S.fromTo(holder, { scale: 0.9 }, { scale: 1 }, T, 0.3, 'outBack:2'); }
    if (o.corners !== false) MG.hudCorners(holder, { inset: -8, size: 46 });
    if (o.ping) MG.ping(scene, { x: box.x + box.w * o.ping.x / 100, y: box.y + box.h * o.ping.y / 100, at: tEnd - scene.start + 0.2, layer: o.layer, parentEl: holder, local: { x: box.w * o.ping.x / 100, y: box.h * o.ping.y / 100 } });
    return { el: holder, canvas: cv, revealEnd: tEnd };
  };

  /** Pila de fotos en abanico con paralaje: cada tarjeta entra con un giro de cámara y flota. */
  MG.photoStack = function (scene, o) {
    const T = scene.start + (o.at || 0), items = o.items, cards = [];
    const sp = o.spread || 1;
    items.forEach((it, i) => {
      const cw = it.w || 560, ch = it.h || 720, x = (it.x !== undefined ? it.x : 120 + i * 190 * sp), y = (it.y !== undefined ? it.y : 760 + (i % 2) * 40), rot = it.rot !== undefined ? it.rot : (i - 1) * 6;
      const t = T + i * (o.stagger || 0.28);
      const r = MG.imageFrame(scene, { canvas: it.canvas, box: { x, y, w: cw, h: ch }, at: t - scene.start, reveal: 'wipe', tilt: rot, tiltTo: rot * 0.5, focus: it.focus, zoom: it.zoom || [1.0, 1.14], layer: i === 1 ? 'near' : 'mid', label: it.label, sfx: i === 0, glow: 40 });
      S.fromTo(r.el, { xp: 70, y: 40 }, { xp: 0, y: 0 }, t, 0.34, 'outExpo');
      S.cue('whoosh-short', t, { gain: -16 });
      const fl = (tt) => Math.sin(tt * 1.3 + i * 2) * 8;
      S.on((tt) => { if (tt > t + 0.4) r.el.style.marginTop = fl(tt).toFixed(2) + 'px'; });
      cards.push(r);
    });
    return { cards };
  };

  MG.hudCorners = function (parent, o = {}) {
    const s = o.size || 40, w = o.width || 4, i = o.inset || 0;
    const mk = (pos) => S.el('div', 'hud-corner', Object.assign({ position: 'absolute', width: s + 'px', height: s + 'px', borderColor: 'var(--accent)', borderStyle: 'solid', borderWidth: '0', filter: 'drop-shadow(0 0 8px var(--accent))' }, pos), parent);
    return [mk({ left: i + 'px', top: i + 'px', borderTopWidth: w + 'px', borderLeftWidth: w + 'px' }), mk({ right: i + 'px', top: i + 'px', borderTopWidth: w + 'px', borderRightWidth: w + 'px' }),
      mk({ left: i + 'px', bottom: i + 'px', borderBottomWidth: w + 'px', borderLeftWidth: w + 'px' }), mk({ right: i + 'px', bottom: i + 'px', borderBottomWidth: w + 'px', borderRightWidth: w + 'px' })];
  };

  /** «Ping» de interés: retícula + anillos que laten sobre un punto. */
  MG.ping = function (scene, o) {
    const T = scene.start + (o.at || 0), parent = o.parentEl || L(scene, o, 'mid'), p = o.local || { x: o.x, y: o.y };
    const wrap = S.el('div', 'mg-ping', { position: 'absolute', left: p.x + 'px', top: p.y + 'px', width: '0', height: '0' }, parent);
    const rings = [0, 1].map(() => S.el('div', '', { position: 'absolute', left: '-70px', top: '-70px', width: '140px', height: '140px', borderRadius: '50%', border: '3px solid var(--accent)', boxShadow: '0 0 24px var(--accent-glow)', opacity: '0' }, wrap));
    const dot = S.el('div', '', { position: 'absolute', left: '-9px', top: '-9px', width: '18px', height: '18px', borderRadius: '50%', background: 'var(--flash-core)', boxShadow: '0 0 20px 6px var(--accent)', opacity: '0' }, wrap);
    S.fromTo(dot, { opacity: 0, scale: 3 }, { opacity: 1, scale: 1 }, T, 0.25, 'outBack:2.5');
    S.on((t) => { const tt = t - T; rings.forEach((r, i) => { if (tt < 0.1) { r.style.opacity = 0; return; } const ph = (((tt - 0.1) / 1.3) + i * 0.5) % 1; r.style.transform = `scale(${(0.3 + ph * 1.35).toFixed(3)})`; r.style.opacity = (Math.sin(Math.PI * ph) * 0.9).toFixed(3); }); });
    S.cue('ping', T, { gain: -14 });
    return wrap;
  };

  /* ------------------------------------------------------- gráficos vectoriales */
  function svgIn(parent, box, vw, vh, inner) {
    const wrap = S.el('div', 'mg-svg', { position: 'absolute', left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px', overflow: 'visible' }, parent);
    wrap.innerHTML = `<svg xmlns="${NS}" width="100%" height="100%" viewBox="0 0 ${vw} ${vh}" style="overflow:visible">${inner || ''}</svg>`;
    return { wrap, svg: wrap.firstChild };
  }
  const q = (root, sel) => root.querySelector(sel);

  /** Foco de luz pulsante (fuente de la escena). */
  MG.core = function (scene, o = {}) {
    const T = scene.start + (o.at || 0), size = o.size || 900, cx = o.x !== undefined ? o.x : S.W / 2, cy = o.y !== undefined ? o.y : S.H * 0.3;
    const e = S.el('div', 'mg-core', { position: 'absolute', left: cx - size / 2 + 'px', top: cy - size / 2 + 'px', width: size + 'px', height: size + 'px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(230,253,255,0.95) 0%, rgba(0,229,255,0.55) 14%, rgba(0,229,255,0.16) 38%, rgba(0,229,255,0) 68%)', opacity: '0', mixBlendMode: 'screen' }, L(scene, o, 'far'));
    S.fromTo(e, { opacity: 0, scale: 0.2 }, { opacity: o.opacity || 0.9, scale: 1 }, T, o.in || 0.5, 'outExpo');
    S.on((t) => { const tt = t - T; if (tt > 0.5) { const p = 1 + 0.06 * Math.sin(tt * 5.2) + 0.03 * S.noise1(t * 3, 4); e.style.transform = `scale(${p.toFixed(4)})`; } });
    return e;
  };

  /** Haces radiales que giran (o convergen si inward). */
  MG.rays = function (scene, o = {}) {
    const T = scene.start + (o.at || 0), n = o.count || 14, W = S.W, H = S.H, id = scene.id + (o.inward ? 'i' : 'o');
    const cx = o.cx !== undefined ? o.cx : W / 2, cy = o.cy !== undefined ? o.cy : H * 0.46;
    let d = '';
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, a2 = a + (Math.PI / n) * (o.width || 0.42), R = 2600; d += `<path d="M${cx} ${cy} L${(cx + Math.cos(a) * R).toFixed(0)} ${(cy + Math.sin(a) * R).toFixed(0)} L${(cx + Math.cos(a2) * R).toFixed(0)} ${(cy + Math.sin(a2) * R).toFixed(0)} Z"/>`; }
    const { svg, wrap } = svgIn(L(scene, o, 'far'), { x: 0, y: 0, w: W, h: H }, W, H, `<defs><radialGradient id="rg-${id}" cx="${cx / W}" cy="${cy / H}" r=".8"><stop offset="0" stop-color="#00E5FF" stop-opacity="${o.core || 0.34}"/><stop offset="1" stop-color="#00E5FF" stop-opacity="0"/></radialGradient></defs><g fill="url(#rg-${id})" style="transform-origin:${cx}px ${cy}px">${d}</g>`);
    wrap.dataset.role = 'graphic';
    const grp = svg.querySelector('g');
    S.fromTo(wrap, { opacity: 0 }, { opacity: o.opacity !== undefined ? o.opacity : 1 }, T, 0.5, 'outCubic');
    S.on((t) => { const tt = t - T; grp.style.transform = o.inward ? `rotate(${(-tt * 7).toFixed(2)}deg) scale(${(1.5 - 0.5 * S.clamp(tt / 1.2)).toFixed(3)})` : `rotate(${(tt * 5).toFixed(2)}deg)`; });
    return wrap;
  };

  /** Pantalla fluorescente que se enciende sola (parpadeos y brillo estable). Devuelve .level(t) para sincronizar otros elementos. */
  MG.screen = function (scene, o) {
    const box = o.box, T = scene.start + (o.at || 0), ig = T + (o.ignite !== undefined ? o.ignite : 0.5);
    const wrap = S.el('div', 'mg-screen', { position: 'absolute', left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px', transformOrigin: o.origin || '50% 50%' }, L(scene, o, 'mid'));
    wrap.dataset.role = 'graphic';
    S.el('div', '', { position: 'absolute', inset: '0', border: '2px solid var(--line)', background: 'linear-gradient(180deg, rgba(15,24,48,0.9), rgba(10,15,26,0.9))', borderRadius: '8px' }, wrap);
    const glow = S.el('div', '', { position: 'absolute', inset: '0', borderRadius: '8px', background: 'radial-gradient(70% 60% at 50% 50%, rgba(200,255,255,0.97) 0%, rgba(0,229,255,0.78) 38%, rgba(0,229,255,0.28) 75%, rgba(0,229,255,0.1) 100%)', boxShadow: `0 0 ${box.w * 0.6}px ${box.w * 0.16}px rgba(0,229,255,0.45), 0 0 ${box.w * 0.18}px ${box.w * 0.03}px rgba(0,229,255,0.55)` }, wrap);
    S.el('div', '', { position: 'absolute', inset: '0', borderRadius: '8px', background: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.22) 0 2px, rgba(0,0,0,0) 2px 6px), repeating-linear-gradient(90deg, rgba(10,15,26,0.16) 0 2px, rgba(0,0,0,0) 2px 54px), linear-gradient(115deg, rgba(255,255,255,0) 35%, rgba(255,255,255,0.22) 48%, rgba(255,255,255,0) 60%)' }, wrap);
    if (o.corners !== false) MG.hudCorners(wrap, { inset: -14, size: 38 });
    S.fromTo(wrap, { opacity: 0 }, { opacity: 1 }, T, 0.3, 'outCubic');
    const level = (t) => (t < ig ? 0.04 : t < ig + 0.55 ? (S.rng(Math.round(t * 30) + 11)() > 0.45 ? 0.5 + 0.5 * S.rng(Math.round(t * 30) + 3)() : 0.07) : 0.84 + 0.16 * S.noise1(t * 1.6, 5));
    S.on((t) => { glow.style.opacity = level(t).toFixed(3); });
    if (o.sfx !== false) { S.cue('buzz', ig, { gain: -24, dur: Math.max(1, scene.end - ig) }); S.cue('zap', ig, { gain: -17 }); }
    return { el: wrap, level, igniteAt: ig };
  };

  /** Suelo en perspectiva (rejilla que avanza hacia nosotros = travelling hacia el fondo). */
  MG.floor = function (scene, o = {}) {
    const W = S.W, H = S.H, vy = o.horizon || 1010, T = scene.start + (o.at || 0), speed = o.speed || 0.35;
    const wrap = S.el('div', 'mg-floor', { position: 'absolute', inset: '0', pointerEvents: 'none' }, L(scene, o, 'far'));
    wrap.dataset.role = 'graphic';
    let rad = ''; for (let i = -14; i <= 14; i++) rad += `<line x1="${W / 2}" y1="${vy}" x2="${W / 2 + i * 190}" y2="${H + 40}"/>`;
    const { svg } = svgIn(wrap, { x: 0, y: 0, w: W, h: H }, W, H, `<defs><linearGradient id="fl-${scene.id}" x1="0" y1="${vy}" x2="0" y2="${H}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#00E5FF" stop-opacity="0"/><stop offset=".25" stop-color="#00E5FF" stop-opacity=".38"/><stop offset="1" stop-color="#00E5FF" stop-opacity=".55"/></linearGradient></defs>
      <g stroke="url(#fl-${scene.id})" stroke-width="2.5" fill="none"><g class="rad">${rad}</g><g class="hor"></g></g>`);
    const hor = svg.querySelector('.hor'); const ns = 11;
    for (let i = 0; i < ns; i++) { const l = document.createElementNS(NS, 'line'); l.setAttribute('x1', -200); l.setAttribute('x2', W + 200); hor.appendChild(l); }
    const lines = hor.querySelectorAll('line');
    S.fromTo(wrap, { opacity: 0 }, { opacity: 1 }, T, 0.6, 'outCubic');
    S.on((t) => { const ph = ((((t - T) * speed) % 1) + 1) % 1; lines.forEach((l, i) => { const k = (i + ph) / ns, y = vy + (H - vy + 40) * Math.pow(k, 2.4); l.setAttribute('y1', y.toFixed(1)); l.setAttribute('y2', y.toFixed(1)); }); });
    return wrap;
  };

  /**
   * Tubo catódico (esquema) con funda de cartón negro y una pantalla lejana.
   * `covered` dibuja la funda. `burstAt` (s relativo): los rayos se vuelven un haz intenso que atraviesa la funda.
   */
  MG.tube = function (scene, o) {
    const box = o.box, T = scene.start + (o.at || 0), W = 840, H = 720, id = scene.id;
    const { wrap, svg } = svgIn(L(scene, o, 'mid'), box, W, H, `
      <defs><linearGradient id="gl-${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#00E5FF" stop-opacity=".0"/><stop offset=".5" stop-color="#00E5FF" stop-opacity=".9"/><stop offset="1" stop-color="#E6FDFF" stop-opacity=".95"/></linearGradient>
      <radialGradient id="sc-${id}"><stop offset="0" stop-color="#E6FDFF"/><stop offset=".45" stop-color="#00E5FF" stop-opacity=".85"/><stop offset="1" stop-color="#00E5FF" stop-opacity=".12"/></radialGradient>
      <filter id="bl-${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter></defs>
      <line x1="0" y1="660" x2="840" y2="660" stroke="rgba(0,229,255,.28)" stroke-width="3"/>
      <g class="rays" stroke="url(#gl-${id})" stroke-width="6" stroke-linecap="round" stroke-dasharray="5 30" fill="none">
        <path d="M360 380 L606 190"/><path d="M360 380 L612 285"/><path d="M360 380 L616 380"/><path d="M360 380 L612 475"/><path d="M360 380 L606 570"/></g>
      <g class="tube"><rect x="40" y="290" width="340" height="180" rx="90" fill="rgba(0,229,255,0.07)" stroke="#00E5FF" stroke-width="6"/>
        <rect x="80" y="352" width="38" height="56" fill="#00E5FF"/><path d="M290 318 L346 380 L290 442 Z" fill="#00E5FF"/></g>
      <g class="sleeve"><rect x="18" y="266" width="386" height="228" rx="26" fill="#02040A" stroke="rgba(255,255,255,0.3)" stroke-width="3"/>
        <path d="M50 300 H372 M50 332 H372 M50 364 H372 M50 396 H372 M50 428 H372 M50 460 H372" stroke="rgba(255,255,255,0.06)" stroke-width="2"/></g>
      <g class="screen"><rect x="628" y="150" width="172" height="450" rx="12" fill="#00E5FF" opacity=".35" filter="url(#bl-${id})"/>
        <rect x="628" y="150" width="172" height="450" rx="12" fill="url(#sc-${id})" stroke="rgba(0,229,255,.7)" stroke-width="3"/>
        <path d="M628 210 H800 M628 270 H800 M628 330 H800 M628 390 H800 M628 450 H800 M628 510 H800 M628 570 H800" stroke="rgba(10,15,26,.18)" stroke-width="2"/></g>
      <g class="beam" opacity="0"><rect x="0" y="352" width="830" height="56" fill="url(#gl-${id})" filter="url(#bl-${id})"/></g>
      <g class="rays-over" stroke="url(#gl-${id})" stroke-width="5" stroke-linecap="round" stroke-dasharray="4 32" fill="none" opacity=".6">
        <path d="M40 350 L366 380"/><path d="M40 380 L366 380"/><path d="M40 410 L366 380"/></g>`);
    wrap.dataset.role = 'graphic';
    const rays = q(svg, '.rays'), over = q(svg, '.rays-over'), sleeve = q(svg, '.sleeve'), screen = q(svg, '.screen'), beam = q(svg, '.beam');
    sleeve.style.opacity = o.covered ? '1' : '0';
    const bt = o.burstAt !== undefined ? scene.start + o.burstAt : null;
    S.fromTo(wrap, { opacity: 0, y: 60, scale: 0.94 }, { opacity: 1, y: 0, scale: 1 }, T, 0.4, 'outExpo');
    if (o.covered) S.fromTo(sleeve, { opacity: 0, x: -70 }, { opacity: 1, x: 0 }, T + 0.2, 0.34, 'outBack:1.8');
    S.on((t) => {
      const tt = t - T, off = -tt * 150;
      rays.setAttribute('stroke-dashoffset', off.toFixed(1)); over.setAttribute('stroke-dashoffset', off.toFixed(1));
      const pulse = 0.65 + 0.35 * Math.sin(tt * 9);
      const burst = bt !== null && t >= bt ? Math.exp(-(t - bt) * 1.6) : 0;
      rays.style.opacity = tt < 0.4 ? 0 : (0.55 + 0.45 * pulse).toFixed(3);
      screen.style.opacity = tt < 0.4 ? 0.15 : Math.min(1, 0.75 + 0.25 * S.noise1(t * 2.1, 9) + burst).toFixed(3);
      beam.style.opacity = Math.min(1, burst * 1.4).toFixed(3);
    });
    return { el: wrap };
  };

  /** Ráfaga: líneas que salen disparadas desde un punto + onda expansiva. */
  MG.burst = function (scene, o = {}) {
    const T = scene.start + (o.at || 0), cx = o.x !== undefined ? o.x : S.W / 2, cy = o.y !== undefined ? o.y : S.H / 2, n = o.count || 22, W = S.W, H = S.H, r = S.rng(o.seed || 5);
    let d = ''; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832 + (r() - 0.5) * 0.18, l0 = 90 + r() * 140, l1 = 700 + r() * 900; d += `<line x1="${(cx + Math.cos(a) * l0).toFixed(0)}" y1="${(cy + Math.sin(a) * l0).toFixed(0)}" x2="${(cx + Math.cos(a) * l1).toFixed(0)}" y2="${(cy + Math.sin(a) * l1).toFixed(0)}" stroke-width="${(3 + r() * 7).toFixed(1)}" stroke-dasharray="${l1}" stroke-dashoffset="${l1}"/>`; }
    const { svg, wrap } = svgIn(L(scene, o, 'mid'), { x: 0, y: 0, w: W, h: H }, W, H, `<g stroke="#E6FDFF" stroke-linecap="round" style="filter:drop-shadow(0 0 12px #00E5FF)">${d}</g>`);
    const lines = [...svg.querySelectorAll('line')];
    lines.forEach((ln, i) => { const l1 = parseFloat(ln.getAttribute('stroke-dasharray')); S.fromTo(ln, { 'attr:stroke-dashoffset': l1 }, { 'attr:stroke-dashoffset': -l1 * 0.2 }, T + i * 0.004, 0.5, 'outExpo'); });
    S.fromTo(wrap, { opacity: 1 }, { opacity: 0 }, T + 0.15, 0.5, 'inQuad');
    const ring = S.el('div', 'burst-ring', { position: 'absolute', left: cx - 100 + 'px', top: cy - 100 + 'px', width: '200px', height: '200px', borderRadius: '50%', border: '6px solid var(--flash-core)', boxShadow: '0 0 40px var(--accent), inset 0 0 40px var(--accent)', opacity: '0' }, L(scene, o, 'mid'));
    S.fromTo(ring, { opacity: 0.95, scale: 0.2 }, { opacity: 0, scale: 7 }, T, 0.7, 'outCubic');
    return wrap;
  };

  /** Dos líneas luminosas que van de las esquinas al centro (marca de «incógnita»). */
  MG.cross = function (scene, o = {}) {
    const T = scene.start + (o.at || 0), W = S.W, H = S.H, cx = o.x !== undefined ? o.x : W / 2, cy = o.y !== undefined ? o.y : H / 2;
    const len = Math.hypot(cx, cy) * 1.05;
    const { svg, wrap } = svgIn(L(scene, o, 'far'), { x: 0, y: 0, w: W, h: H }, W, H, `<g stroke="#00E5FF" stroke-width="5" fill="none" style="filter:drop-shadow(0 0 14px #00E5FF)"><path class="c1" d="M0 0 L${cx} ${cy}" stroke-dasharray="${len}" stroke-dashoffset="${len}"/><path class="c2" d="M${W} 0 L${cx} ${cy}" stroke-dasharray="${len}" stroke-dashoffset="${len}"/><path class="c3" d="M0 ${H} L${cx} ${cy}" stroke-dasharray="${len}" stroke-dashoffset="${len}"/><path class="c4" d="M${W} ${H} L${cx} ${cy}" stroke-dasharray="${len}" stroke-dashoffset="${len}"/></g>`);
    ['c1', 'c2', 'c3', 'c4'].forEach((c, i) => S.fromTo(q(svg, '.' + c), { 'attr:stroke-dashoffset': len }, { 'attr:stroke-dashoffset': 0 }, T + i * 0.06, o.dur || 0.7, 'outExpo'));
    S.fromTo(wrap, { opacity: 0.0 }, { opacity: o.opacity || 0.5 }, T, 0.2, 'linear');
    wrap.dataset.role = 'graphic'; return wrap;
  };

  /** Parche de estática (lo desconocido) que flamea y colapsa en `untilAt`. */
  MG.staticPatch = function (scene, o) {
    const box = o.box, T = scene.start + (o.at || 0), U = scene.start + (o.until || 1.5), cw = 90, ch = Math.round(90 * box.h / box.w);
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    Object.assign(c.style, { position: 'absolute', left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px', imageRendering: 'pixelated', border: '2px solid var(--line)', boxShadow: '0 0 60px rgba(0,229,255,0.35)' });
    L(scene, o, 'mid').appendChild(c); c.dataset.role = 'graphic';
    const ctx = c.getContext('2d'), id = ctx.createImageData(cw, ch);
    S.on((t) => {
      if (t < T || t > U + 0.4) { c.style.opacity = 0; return; }
      const f = Math.round(t * S.fps), rr = S.rng(f * 7919 + 13);
      for (let i = 0; i < id.data.length; i += 4) { const v = rr(), a = v > 0.55 ? 255 : 90; id.data[i] = v > 0.9 ? 230 : 0; id.data[i + 1] = 150 + v * 105; id.data[i + 2] = 190 + v * 65; id.data[i + 3] = a * (0.4 + 0.6 * v); }
      ctx.putImageData(id, 0, 0);
      const k = t > U ? Math.max(0, 1 - (t - U) / 0.25) : 1;
      c.style.opacity = (Math.min(1, (t - T) / 0.15) * (0.85 + 0.15 * rr()) * k).toFixed(3);
      c.style.transform = `scale(${(t > U ? 1 + (t - U) * 2.2 : 1).toFixed(3)}) translateX(${((rr() - 0.5) * 8 * (t < U ? 1 : 0)).toFixed(1)}px)`;
    });
    S.cue('static', T, { gain: -20, dur: U - T });
    return c;
  };

  /** Traza de monitor (ECG) con latidos; `flatAt` (s relativo) la deja plana. */
  MG.ecg = function (scene, o) {
    const T = scene.start + (o.at || 0), W = S.W, y0 = o.y || 1100, amp = o.amp || 150, beat = o.beat || 0.9, fl = o.flatAt !== undefined ? scene.start + o.flatAt : 1e9, N = 270;
    const { svg, wrap } = svgIn(L(scene, o, 'mid'), { x: 0, y: 0, w: W, h: S.H }, W, S.H, `<path class="trace" d="" fill="none" stroke="#00E5FF" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" style="filter:drop-shadow(0 0 14px #00E5FF) drop-shadow(0 0 36px rgba(0,229,255,.6))"/>`);
    wrap.dataset.role = 'graphic';
    const path = q(svg, '.trace'), win = 2.6;
    const val = (tt) => { // forma de un latido (P-QRS-T simplificado) en función del tiempo
      if (tt >= fl - 0.05) { const d = tt - fl; return d > 0.06 ? 0 : -amp * 0.2 * Math.exp(-d * 30); }
      const ph = ((tt % beat) + beat) % beat, g = (c, w, h) => h * Math.exp(-Math.pow((ph - c) / w, 2));
      return -(g(0.12, 0.035, amp * 0.18) + g(0.28, 0.012, -amp * 0.25) + g(0.30, 0.016, amp) + g(0.33, 0.014, -amp * 0.45) + g(0.55, 0.06, amp * 0.22));
    };
    S.fromTo(wrap, { opacity: 0 }, { opacity: 1 }, T, 0.4, 'linear');
    let lastTick = -1;
    S.on((t) => {
      let d = '';
      for (let i = 0; i <= N; i++) { const tt = t - win * (1 - i / N), x = (i / N) * W; d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + (y0 + val(tt) + 2 * S.noise1(tt * 40, 2)).toFixed(1); }
      path.setAttribute('d', d);
    });
    for (let tt = T; tt < Math.min(fl, scene.end); tt += beat) S.cue('beep', tt + 0.30, { gain: -22 });
    S.cue('flatline', fl, { gain: -20, dur: Math.max(0.5, scene.end - fl) });
    return wrap;
  };

  /** Fila de marcas que se rellena (el paso de los días). */
  MG.ticks = function (scene, o) {
    const box = o.box, T = scene.start + (o.at || 0), n = o.n || 28, dur = o.dur || 1.2;
    const wrap = S.el('div', 'mg-ticks', { position: 'absolute', left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }, L(scene, o, 'mid'));
    wrap.dataset.role = 'graphic';
    for (let i = 0; i < n; i++) {
      const big = i % 7 === 6, tk = S.el('div', '', { width: big ? '7px' : '4px', height: big ? '100%' : '56%', background: 'var(--accent)', opacity: '0', boxShadow: '0 0 12px var(--accent-glow)' }, wrap);
      const t = T + dur * Math.pow(i / (n - 1), 0.8);
      S.fromTo(tk, { opacity: 0, scaleY: 0.2 }, { opacity: i === n - 1 ? 1 : 0.8, scaleY: 1 }, t, 0.12, 'outBack:2'); tk.style.transformOrigin = '50% 100%';
      if (i % 3 === 0) S.cue('tick', t, { gain: -22 });
    }
    return wrap;
  };

  /** Regla vertical de visor (motivo recurrente: instrumento de medida). */
  MG.ruler = function (scene, o = {}) {
    const T = scene.start + (o.at || 0), x = o.x !== undefined ? o.x : 20, y0 = o.y0 || 200, y1 = o.y1 || 1500, side = o.side || 'left';
    const wrap = S.el('div', 'mg-ruler', { position: 'absolute', left: x + 'px', top: y0 + 'px', width: '44px', height: (y1 - y0) + 'px', opacity: String(o.opacity || 0.45) }, L(scene, o, 'mid'));
    wrap.dataset.role = 'graphic';
    let d = ''; for (let y = 0, i = 0; y <= y1 - y0; y += 22, i++) { const len = i % 5 === 0 ? 30 : 14; d += side === 'left' ? `<line x1="0" y1="${y}" x2="${len}" y2="${y}"/>` : `<line x1="44" y1="${y}" x2="${44 - len}" y2="${y}"/>`; }
    wrap.innerHTML = `<svg xmlns="${NS}" width="44" height="${y1 - y0}" style="overflow:visible"><g stroke="#00E5FF" stroke-width="2.5">${d}</g></svg>`;
    S.fromTo(wrap, { clipB: 100 }, { clipB: 0 }, T, o.dur || 0.7, 'outExpo');
    return wrap;
  };

  /** Gran «X» que se dibuja trazo a trazo (cian con resplandor). */
  MG.bigX = function (scene, o) {
    const box = o.box, T = scene.start + (o.at || 0);
    const { wrap, svg } = svgIn(L(scene, o, 'mid'), box, 600, 600, `
      <g fill="none" stroke="#00E5FF" stroke-width="64" stroke-linecap="square" style="filter:drop-shadow(0 0 26px rgba(0,229,255,.8)) drop-shadow(0 0 70px rgba(0,229,255,.45))">
      <path class="x1" d="M70 60 L530 540" stroke-dasharray="680" stroke-dashoffset="680"/><path class="x2" d="M530 60 L70 540" stroke-dasharray="680" stroke-dashoffset="680"/></g>`);
    wrap.dataset.role = 'graphic';
    S.fromTo(q(svg, '.x1'), { 'attr:stroke-dashoffset': 680 }, { 'attr:stroke-dashoffset': 0 }, T, 0.3, 'outExpo');
    S.fromTo(q(svg, '.x2'), { 'attr:stroke-dashoffset': 680 }, { 'attr:stroke-dashoffset': 0 }, T + 0.22, 0.3, 'outExpo');
    S.fromTo(wrap, { opacity: 0 }, { opacity: o.opacity === undefined ? 1 : o.opacity }, T, 0.04, 'linear');
    S.fromTo(wrap, { scale: 1.0, rotate: 0 }, { scale: o.grow || 1.5, rotate: 2 }, T + 0.5, scene.end - T - 0.5, 'inOutQuad');
    if (o.sfx !== false) { S.cue('slash', T, { gain: -11 }); S.cue('slash', T + 0.22, { gain: -11 }); }
    return { el: wrap };
  };

  /** Anillos que se expanden (pulso de escaneo / latido). */
  MG.rings = function (scene, o) {
    const box = o.box, T = scene.start + (o.at || 0), n = o.count || 4, period = o.period || 2.4;
    const wrap = S.el('div', 'mg-rings', { position: 'absolute', left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px' }, L(scene, o, 'far'));
    wrap.dataset.role = 'graphic';
    const rings = []; for (let i = 0; i < n; i++) rings.push(S.el('div', '', { position: 'absolute', left: '50%', top: '50%', width: '100%', aspectRatio: '1', marginLeft: '-50%', marginTop: '-50%', borderRadius: '50%', border: '3px solid var(--accent)', boxShadow: '0 0 30px var(--accent-glow), inset 0 0 30px var(--accent-glow)', opacity: '0' }, wrap));
    S.on((t) => { const tt = t - T; rings.forEach((r, i) => { if (tt < 0) { r.style.opacity = 0; return; } const p = ((tt / period) + i / n) % 1; r.style.transform = `scale(${(0.12 + p * 0.95).toFixed(3)})`; r.style.opacity = (Math.sin(Math.PI * Math.min(1, p * 1.15)) * (o.alpha || 0.8) * Math.min(1, tt / 0.3)).toFixed(3); }); });
    return { el: wrap };
  };

  g.MG = MG;
})(window);
