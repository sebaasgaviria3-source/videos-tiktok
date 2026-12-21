/*!
 * templates-xray — plantillas con dirección de arte para la serie «inventos nacidos de un error» (tema xray).
 *
 * Cada plantilla es un pequeño «set» con su propia cámara, profundidad (far/mid/near), foco y ritmo.
 * No hay una caja de texto + una caja de imagen repetidas: la composición cambia según lo que dice la escena.
 *
 *   hook     rayos que nacen de un foco + anillos de radar + tipografía con salto de escala   (gancho)
 *   hero     fecha gigante solapada sobre un retrato inclinado con paralaje                      (lugar/personaje)
 *   glow     travelling por un suelo en perspectiva hacia una pantalla que se enciende sola      (misterio)
 *   twist    tubo tapado, destello + ráfaga + corte de señal + latigazo de cámara en el giro      (giro)
 *   symbol   estática que colapsa y se dibuja una X; líneas desde las esquinas                    (lo desconocido)
 *   scan     imagen revelada por barrido de luz con «ping» y texto en tres niveles               (la prueba)
 *   pulse    electrocardiograma que se vuelve plano, viñeta que se cierra, cámara torcida        (emoción)
 *   stack    tres radiografías en abanico con paralaje + calendario que se llena                  (consecuencia)
 *   closing  datos con tachado, el titular se apaga y entra la pregunta; rayos hacia dentro       (cierre/bucle)
 *
 * Contrato: la plantilla recibe (scene, spec, ctx) y debe respetar la zona segura para el TEXTO.
 */
(function (g) {
  'use strict';
  const S = g.Studio, K = g.K, MG = g.MG, Layouts = g.Layouts;
  const R = Layouts.register;

  // lockup de una zona del texto (spec.lines[].zone); la primera línea espera a que pase la transición
  const LK = (sc, spec, zone, box, o = {}) => {
    const ls = Layouts.linesOf(spec, zone).map((l, i) => (i === 0 && l.at === undefined ? Object.assign({}, l, { at: 0.02 }) : l));
    if (!ls.length) return null;
    const M = 22; // margen interior: la cámara (zoom/impulsos) nunca debe sacar el texto de la zona segura
    const b = { x: box.x + M, y: box.y, w: box.w - 2 * M, h: box.h };
    return K.lockup(sc, Object.assign({ lines: ls, box: b, at: 0, maxU: spec.maxU || 130 }, o));
  };
  const rel = (sc, t) => t - sc.start;
  const V = (spec, k, d) => (spec.visual && spec.visual[k] !== undefined ? spec.visual[k] : d);

  /* 1 ───────────────────────────── hook */
  R('hook', (sc, spec) => {
    const cx = 540, cy = 790;
    MG.rays(sc, { count: 18, cx, cy, width: 0.28, core: 0.36, opacity: 0.9 });
    MG.core(sc, { x: cx, y: cy, size: 1300, opacity: 0.7, in: 0.9 });
    MG.rings(sc, { box: { x: cx - 540, y: cy - 540, w: 1080, h: 1080 }, count: 3, period: 2.6, alpha: 0.42, at: 0.2 });
    MG.ruler(sc, { x: 14, y0: 230, y1: 1480, at: 0.25 });
    MG.ruler(sc, { x: 1022, y0: 230, y1: 1480, side: 'right', at: 0.35 });
    S.camera(sc, [{ t: 0, s: 1, y: 36 }, { t: sc.dur, s: 1.1, y: -20, ease: 'outCubic' }], { drift: { pos: 5, rot: 0.12 }, depth: { far: 0.55, mid: 1, near: 0.2 } });
    const lk = LK(sc, spec, 'main', { x: 60, y: 430, w: 840, h: 840 }, { align: 'center' });
    // la línea final «barre» como un escáner: golpe de cámara al terminar
    const last = lk.rows[lk.rows.length - 1];
    S.impulse(sc, last.end, { s: 0.03, r: -0.5, k: 9, w: 22 });
    return { lk };
  });

  /* 2 ───────────────────────────── hero */
  R('hero', (sc, spec, ctx) => {
    const cv = Layouts.canvasFor(ctx, spec);
    MG.rays(sc, { count: 12, cx: 700, cy: 880, width: 0.18, core: 0.22, opacity: 0.6, at: 0.1 });
    MG.rings(sc, { box: { x: 200, y: 480, w: 760, h: 760 }, count: 3, period: 3.2, alpha: 0.28, at: 0.2 });
    MG.ruler(sc, { x: 20, y0: 560, y1: 1170, at: 0.5 });
    const img = MG.imageFrame(sc, { canvas: cv, box: spec.imageBox || { x: 250, y: 540, w: 580, h: 630 }, at: 0.4, reveal: 'scan', rdur: 0.55, tilt: -3.2, tiltTo: 0.8, focus: spec.imageFocus, label: spec.image, zoom: [1.02, 1.16], pan: [14, 0, -14, -10] });
    S.camera(sc, [{ t: 0, s: 1.0, x: 34, y: 10 }, { t: sc.dur, s: 1.07, x: -30, y: -12, ease: 'inOutQuad' }], { drift: { pos: 4, rot: 0.1 }, depth: { far: 0.45, mid: 1, near: 0.2 } });
    const top = LK(sc, spec, 'main', { x: 60, y: 200, w: 840, h: 560 }, { valign: 'top' });
    const low = LK(sc, spec, 'low', { x: 60, y: 1215, w: 840, h: 285 }, { valign: 'top' });
    return { top, low, img };
  });

  /* 3 ───────────────────────────── glow */
  R('glow', (sc, spec) => {
    const igAt = V(spec, 'ignite', 2.2);
    MG.floor(sc, { horizon: 1010, speed: 0.42 });
    const scr = MG.screen(sc, { box: { x: 310, y: 590, w: 460, h: 360 }, at: -0.05, ignite: igAt + 0.05 });
    // la luz de la pantalla «cae» sobre el suelo: cono que crece con su brillo
    const cone = S.el('div', 'mg-cone', { position: 'absolute', left: '140px', top: '900px', width: '800px', height: '620px', pointerEvents: 'none', mixBlendMode: 'screen', opacity: '0',
      background: 'radial-gradient(50% 50% at 50% 12%, rgba(0,229,255,0.55), rgba(0,229,255,0.16) 55%, rgba(0,229,255,0) 100%)' }, sc.mid);
    S.on((t) => { cone.style.opacity = Math.max(0, scr.level(t) - 0.05).toFixed(3); });
    MG.plate(sc, { y0: 1040, y1: 1560, alpha: 0.8, layer: 'mid' });
    // travelling: nos acercamos a la pantalla; al encenderse, la cámara «tira» de nosotros hacia ella
    S.camera(sc, [{ t: 0, s: 1, y: 0 }, { t: igAt, s: 1.1, y: 14, ease: 'inOutCubic' }, { t: sc.dur, s: 1.5, y: 70, ease: 'inQuad' }], { drift: { pos: 3, rot: 0.08 }, depth: { far: 0.9, mid: 1, near: 0.06 } });
    const top = LK(sc, spec, 'main', { x: 60, y: 200, w: 840, h: 340 }, { valign: 'top' });
    const low = LK(sc, spec, 'low', { x: 60, y: 1100, w: 840, h: 400 }, { valign: 'bottom' });
    // el resplandor del texto sigue al brillo de la pantalla (cuando ella late, el texto late)
    const bright = low && low.rows[low.rows.length - 1];
    if (bright) S.on((t) => { if (t >= bright.start - 0.05) bright.el.style.setProperty('--gl', (0.4 + 1.8 * scr.level(t)).toFixed(3)); });
    S.impulse(sc, sc.start + igAt, { s: 0.04, r: 0.8, k: 8, w: 22 });
    return { top, low, scr };
  });

  /* 4 ───────────────────────────── twist */
  R('twist', (sc, spec) => {
    const T2 = V(spec, 'burstAt', 2.3);
    // el esquema es apaisado: lo ampliamos más allá del ancho útil y lo inclinamos para que llene el 9:16 con diagonal
    const bx = { x: 30, y: 450, w: 1000, h: 857 }, k = bx.w / 840, th = -7;
    const tube = MG.tube(sc, { box: bx, at: -0.08, covered: true, burstAt: T2 });
    S.fromTo(tube.el, { rotate: th * 1.8 }, { rotate: th }, sc.start - 0.08, 0.7, 'outCubic');
    // centro de la funda (viewBox 211,380) tras escala + giro
    const cx = bx.x + bx.w / 2, cy = bx.y + bx.h / 2, dx = (211 - 420) * k, dy = (380 - 360) * k, a = (th * Math.PI) / 180;
    const sx = cx + dx * Math.cos(a) - dy * Math.sin(a), sy = cy + dx * Math.sin(a) + dy * Math.cos(a);
    S.camera(sc, [{ t: 0, s: 1, x: -22 }, { t: T2 - 0.02, s: 1.05, x: 0, ease: 'inOutCubic' }, { t: T2 + 0.18, s: 1.1, x: 10, ease: 'outExpo' }, { t: sc.dur, s: 1.13, x: 14, ease: 'outCubic' }], { drift: { pos: 4, rot: 0.1 }, depth: { far: 0.6, mid: 1, near: 0.2 } });
    const a1 = LK(sc, spec, 'main', { x: 60, y: 200, w: 840, h: 280 }, { valign: 'top' });
    MG.plate(sc, { y0: 1130, y1: 1560, alpha: 0.7, layer: 'mid' });
    const b = LK(sc, spec, 'low', { x: 60, y: 1190, w: 840, h: 310 }, { valign: 'center' });
    const tf = Layouts.doFlash(sc, spec, null);
    MG.burst(sc, { x: sx, y: sy, at: T2, count: 24, layer: 'mid' });
    S.glitchFx(tube.el, sc.start + T2, sc.start + T2 + 0.42, 110);
    // al entrar «INVISIBLE» la primera sentencia se apaga: el foco pasa a lo que no se ve
    S.fromTo(a1.el, { opacity: 1 }, { opacity: 0.45 }, sc.start + T2, 0.3, 'outCubic');
    S.impulse(sc, sc.start + T2, { s: 0.07, x: 40, r: -1.4, k: 7, w: 24 });
    return { a1, b, tf };
  });

  /* 5 ───────────────────────────── symbol */
  R('symbol', (sc, spec) => {
    const xAt = V(spec, 'xAt', 2.0);
    MG.staticPatch(sc, { box: { x: 150, y: 520, w: 780, h: 420 }, at: 0.0, until: xAt });
    MG.cross(sc, { at: xAt - 0.15, opacity: 0.55, x: 540, y: 760 });
    MG.bigX(sc, { box: { x: 200, y: 420, w: 680, h: 680 }, at: xAt, grow: 1.06, opacity: 0.32, layer: 'far' });
    S.camera(sc, [{ t: 0, s: 1.08, r: 0.9 }, { t: xAt, s: 1.0, r: 0, ease: 'inOutCubic' }, { t: sc.dur, s: 1.06, r: -0.3, ease: 'outCubic' }], { drift: { pos: 5, rot: 0.14 }, depth: { far: 0.6, mid: 1, near: 0.2 } });
    const a = LK(sc, spec, 'main', { x: 60, y: 200, w: 840, h: 400 }, { valign: 'top' });
    MG.plate(sc, { y0: 1000, y1: 1560, alpha: 0.7, layer: 'mid' });
    const b = LK(sc, spec, 'low', { x: 60, y: 1070, w: 840, h: 430 }, { valign: 'center', align: 'center' });
    Layouts.doFlash(sc, spec, null);
    return { a, b };
  });

  /* 6 ───────────────────────────── scan */
  R('scan', (sc, spec, ctx) => {
    const cv = Layouts.canvasFor(ctx, spec);
    MG.rays(sc, { count: 10, cx: 540, cy: 930, width: 0.16, core: 0.2, opacity: 0.5, at: 0.1 });
    const img = MG.imageFrame(sc, { canvas: cv, box: spec.imageBox || { x: 150, y: 610, w: 770, h: 640 }, at: 0.5, reveal: 'scan', rdur: 0.7, tilt: -2.2, tiltTo: -0.5, focus: spec.imageFocus, label: spec.image, zoom: spec.imageZoom || [1.02, 1.18], pan: spec.ping ? [0, 0, 0, 0] : [20, 0, -20, -14], ping: spec.ping });
    MG.ruler(sc, { x: 56, y0: 610, y1: 1250, at: 0.7 });
    MG.rings(sc, { box: { x: 120, y: 520, w: 700, h: 700 }, count: 2, period: 3, alpha: 0.2, at: 0.3 });
    S.camera(sc, [{ t: 0, s: 1.0, x: -24 }, { t: sc.dur, s: 1.08, x: 22, ease: 'inOutQuad' }], { drift: { pos: 4, rot: 0.1 }, depth: { far: 0.4, mid: 1, near: 0.2 } });
    const top = LK(sc, spec, 'main', { x: 60, y: 200, w: 840, h: 390 }, { valign: 'top' });
    const low = LK(sc, spec, 'low', { x: 60, y: 1290, w: 840, h: 210 }, { valign: 'center' });
    Layouts.doFlash(sc, spec, null);
    return { top, low, img };
  });

  /* 7 ───────────────────────────── pulse */
  R('pulse', (sc, spec) => {
    const lk = LK(sc, spec, 'main', { x: 60, y: 330, w: 840, h: 880 }, { valign: 'center' });
    const last = lk.rows[lk.rows.length - 1];
    const flatAt = rel(sc, last.end) + 0.05;
    MG.ecg(sc, { y: 1330, amp: 150, beat: 0.95, at: -0.05, flatAt });
    MG.rings(sc, { box: { x: 140, y: 1090, w: 800, h: 480 }, count: 2, period: 1.9, alpha: 0.2, at: 0.3 });
    MG.shade(sc, { at: flatAt - 0.5, dur: Math.max(0.5, sc.dur - flatAt + 0.5), from: 0, to: 1, mid: 0.4, outer: 0.96, layer: 'near' });
    // cámara torcida y lenta (plano holandés) que se cierra sobre la frase
    S.camera(sc, [{ t: 0, s: 1.0, r: 1.1, y: -10 }, { t: flatAt, s: 1.08, r: -0.8, y: 8, ease: 'inOutQuad' }, { t: sc.dur, s: 1.12, r: -1.1, y: 18, ease: 'outCubic' }], { drift: { pos: 4, rot: 0.12 }, depth: { far: 0.5, mid: 1, near: 0.2 } });
    S.impulse(sc, sc.start + flatAt, { s: 0.035, r: 0.7, k: 8, w: 20 });
    return { lk };
  });

  /* 8 ───────────────────────────── stack */
  R('stack', (sc, spec, ctx) => {
    const keys = spec.images || [spec.image];
    const cvs = keys.map((k) => ctx.images[k + ':' + (spec.imageTreat || 'cyan')] || null);
    const pos = [{ x: 60, y: 540, w: 410, h: 560, rot: -7 }, { x: 330, y: 480, w: 420, h: 590, rot: 2 }, { x: 540, y: 570, w: 380, h: 520, rot: 8 }];
    MG.rays(sc, { count: 12, cx: 540, cy: 800, width: 0.14, core: 0.18, opacity: 0.45, at: 0.1 });
    MG.photoStack(sc, { at: 0.55, stagger: 0.34, items: cvs.map((c, i) => Object.assign({ canvas: c, label: keys[i], focus: (spec.imageFocus || [])[i] }, pos[i % pos.length])) });
    MG.ticks(sc, { box: { x: 70, y: 426, w: 830, h: 34 }, at: 0.1, n: 28, dur: 1.5 });
    S.camera(sc, [{ t: 0, s: 1.0, x: 26, y: 8 }, { t: sc.dur, s: 1.07, x: -24, y: -10, ease: 'inOutQuad' }], { drift: { pos: 4, rot: 0.1 }, depth: { far: 0.4, mid: 1, near: 0.2 } });
    const top = LK(sc, spec, 'main', { x: 60, y: 200, w: 840, h: 215 }, { valign: 'top' });
    MG.plate(sc, { y0: 1090, y1: 1560, alpha: 0.82, layer: 'mid' });
    const low = LK(sc, spec, 'low', { x: 60, y: 1140, w: 840, h: 360 }, { valign: 'center' });
    return { top, low };
  });

  /* 9 ───────────────────────────── closing */
  R('closing', (sc, spec) => {
    const T2 = V(spec, 'questionAt', 2.5);
    const box = { x: 60, y: 200, w: 840, h: 900 };
    const top = LK(sc, spec, 'main', box, { valign: 'center' });
    const strikeRow = top.rows.find((r) => r.words.some((w) => /PATENT/i.test(w.token)));
    if (strikeRow) K.strike(strikeRow.words.find((w) => /PATENT/i.test(w.token)), { at: 0.45, thickness: 0.1 });
    // al entrar la pregunta, el bloque de datos se recoge arriba a la izquierda (≈ la mitad) y se apaga: queda como contexto
    const ch = K.measure(sc, () => top.rows.reduce((a, r, i) => a + r.el.offsetHeight + (i ? parseFloat(r.el.style.marginTop) : 0), 0));
    const off = Math.max(0, (box.h - ch) / 2);
    top.el.style.transformOrigin = `0px ${off}px`;
    S.fromTo(top.el, { y: 0, scale: 1, opacity: 1 }, { y: -off, scale: 0.5, opacity: 0.42 }, sc.start + T2 - 0.2, 0.55, 'inOutCubic');
    MG.rays(sc, { inward: true, count: 16, cx: 540, cy: 1130, width: 0.3, core: 0.4, opacity: 0.9, at: T2 - 0.2 });
    MG.core(sc, { x: 540, y: 1130, size: 1100, opacity: 0.55, at: T2 - 0.1, in: 0.6 });
    MG.rings(sc, { box: { x: 90, y: 700, w: 900, h: 900 }, count: 3, period: 1.8, alpha: 0.35, at: T2 });
    S.camera(sc, [{ t: 0, s: 1.0, y: -8 }, { t: T2, s: 1.03, ease: 'inOutQuad' }, { t: sc.dur, s: 1.1, y: 14, ease: 'inQuad' }], { drift: { pos: 4, rot: 0.1 }, depth: { far: 0.5, mid: 1, near: 0.2 } });
    const q = LK(sc, spec, 'low', { x: 60, y: 760, w: 840, h: 740 }, { valign: 'center', align: 'center' });
    S.impulse(sc, sc.start + T2, { s: 0.05, r: 0.9, k: 8, w: 22 });
    return { top, q };
  });

  /* ───────────────────────── reserva */
  Layouts.templates.statement = Layouts.templates.statement || Layouts.templates.hook;
})(window);
