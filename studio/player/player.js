/*!
 * player.js — convierte un scenes.json en una línea de tiempo Studio.
 * Uso (lo hace render.cjs): /studio/player/index.html?render=1&scenes=studio/productions/<x>/scenes.json
 * Parámetros opcionales: &safe=1 (dibuja la zona segura), &allowMissing=1 (permite marcadores de imagen)
 */
(async function () {
  'use strict';
  const P = new URLSearchParams(location.search);
  const scenesPath = P.get('scenes');
  if (!scenesPath) { window.__studioError = 'Falta ?scenes=ruta/scenes.json'; return; }
  const spec = await (await fetch('/' + scenesPath.replace(/^\//, ''), { cache: 'no-store' })).json();
  const base = '/' + scenesPath.replace(/^\//, '').replace(/[^/]+$/, '');
  const meta = spec.meta || {};
  await Theme.load(meta.theme);
  Studio.init({ width: meta.width || 1080, height: meta.height || 1920, fps: meta.fps || 30 });

  await Studio.boot(async (S) => {
    const th = S.theme;
    // --- tiempos acumulados
    let t0 = 0;
    const scs = spec.scenes.map((sp) => { const o = { sp, start: t0, end: t0 + sp.duration }; t0 += sp.duration; return o; });
    S.duration = t0;

    // --- imágenes (preparadas una sola vez por clave+tratamiento)
    const images = {};
    const jobs = [];
    for (const sp of spec.scenes) {
      const keys = [sp.image].concat(sp.images || []).filter(Boolean);
      for (const k of keys) {
        const treat = sp.imageTreat || 'cyan', key = k + ':' + treat;
        if (images[key] !== undefined) continue;
        images[key] = null;
        const def = (spec.images || {})[k];
        if (!def || !def.file) { MG.warn(`La imagen "${k}" no está definida en images`); continue; }
        jobs.push(MG.prepareImage(base + def.file, { treat, maxW: 1700, gamma: sp.imageGamma }).then((c) => { images[key] = c; if (!c) MG.warn(`No se pudo cargar la imagen "${k}" (${def.file})`); }));
      }
    }
    await Promise.all(jobs);

    // --- fondo + marca
    MG.background({ duration: S.duration });
    MG.dust();
    if (meta.account) MG.accountMark(meta.account, meta.markPos);

    // --- escenas
    const built = [];
    scs.forEach((o, i) => {
      const sc = S.scene(o.sp.id || 'e' + (i + 1), o.start, o.end, { padIn: i === 0 ? 0 : 0.1, padOut: i === scs.length - 1 ? 0 : 0.1 });
      const r = Layouts.build(sc, o.sp, { images });
      built.push({ sc, r });
    });

    // --- transiciones cortas entre escenas (+ sonido)
    const tr = meta.transition || th.motion.transition;
    for (let i = 1; i < built.length; i++) {
      const spT = scs[i].sp.transition || tr;
      S.transition(built[i - 1].sc, built[i].sc, spT);
      if (spT.type !== 'cut') S.cue('whoosh-short', built[i].sc.start - (spT.dur || 0.2) / 2, { gain: -17 });
    }

    // --- bucle: el último fotograma enlaza con el primero con el mismo destello cian
    if (meta.loop) {
      S.flash(-0.5, { peak: 1, attack: 0, hold: 0.56, decay: 0.45 }); // arranca a tope ANTES de t=0 para que el motion blur del 1.er fotograma también vea el destello completo (empalme perfecto con el último)
      S.flash(S.duration - 0.3, { peak: 1, attack: 0.16, hold: 5, decay: 0.2 });
      S.cue('zap', 0, { gain: -8 });
      S.cue('riser', S.duration - 1.4, { gain: -14, dur: 1.4 });
    }

    // --- ayuda visual: zona segura
    if (P.get('safe') === '1') {
      const s = th.safe;
      S.el('div', 'dbg-safe', { position: 'absolute', left: s.x0 + 'px', top: s.y0 + 'px', width: (s.x1 - s.x0) + 'px', height: (s.y1 - s.y0) + 'px', border: '3px dashed #ff2d95', zIndex: 99 }, S.layers.ui);
    }
    window.__studioScenes = scs.map((o) => ({ id: o.sp.id, start: o.start, end: o.end }));
  });
})();
