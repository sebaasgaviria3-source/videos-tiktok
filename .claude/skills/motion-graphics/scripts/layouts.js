/*!
 * Layouts — registro de plantillas de escena («sets» con dirección de arte).
 *
 *   Layouts.register('nombre', (scene, spec, ctx) => {...})   añade una plantilla
 *   Layouts.build(scene, spec, ctx)                           despacha por spec.template
 *
 * Una plantilla decide DECORADO + CÁMARA + CAPAS; la tipografía llega del JSON (spec.lines, con escala y animación por línea),
 * así cada vídeo nuevo solo cambia el JSON. Las plantillas de la serie están en templates-xray.js.
 *
 * spec (por escena en scenes.json):
 *   template  nombre de plantilla (hook | hero | glow | twist | symbol | scan | pulse | stack | closing | statement)
 *   text      texto EXACTO que debe verse (se valida contra lines)
 *   lines     [{t, size: xs|s|m|l|xl|xxl, color: accent|text|dim, anim: slam|letters|scan|glitch|ghost|maskup|rise, at, zone?}]
 *   image / images[]   claves de meta.images        imageTreat · imageFocus · imageZoom · ping {x,y}
 *   flash     true | {at | line, peak}              visual {…} parámetros propios de la plantilla
 */
(function (g) {
  'use strict';
  const S = g.Studio, K = g.K, MG = g.MG;
  const Layouts = { templates: {} };

  Layouts.register = (name, fn) => { Layouts.templates[name] = fn; };
  Layouts.safeBox = () => { const s = S.theme.safe; return { x: s.x0, y: s.y0, w: s.x1 - s.x0, h: s.y1 - s.y0 }; };

  const norm = (t) => String(t).replace(/\s+/g, ' ').trim().toUpperCase();
  Layouts.linesOf = (spec, zone) => {
    const raw = spec.lines && spec.lines.length ? spec.lines : [{ t: spec.text }];
    const all = raw.map((l) => (typeof l === 'string' ? { t: l } : Object.assign({}, l)));
    if (!spec.__checked) {
      spec.__checked = true;
      if (norm(all.map((l) => l.t).join(' ')) !== norm(spec.text)) MG.warn(`Escena "${spec.id}": las líneas no reproducen exactamente "text" (${norm(all.map((l) => l.t).join(' '))} ≠ ${norm(spec.text)})`);
    }
    return zone ? all.filter((l) => (l.zone || 'main') === zone) : all.filter((l) => !l.zone || l.zone === 'main');
  };

  // Destello cian en un giro: `flash.at` (s relativo) o `flash.line` (justo antes de que entre esa línea del lockup)
  Layouts.doFlash = (sc, spec, lk) => {
    if (!spec.flash) return null;
    const f = typeof spec.flash === 'object' ? spec.flash : {};
    let t = sc.start + (f.at !== undefined ? f.at : 0.12);
    if (typeof f.line === 'number' && lk && lk.rows[f.line]) t = lk.rows[f.line].start - 0.02;
    S.flash(t, { peak: f.peak || 0.92, attack: 0.04, decay: f.decay || 0.5 });
    S.cue('zap', t, { gain: -8 }); S.impulse(sc, t, { s: 0.05, r: 1.3, k: 8, w: 24 });
    return t;
  };

  Layouts.canvasFor = (ctx, spec, key) => (ctx.images[(key || spec.image) + ':' + (spec.imageTreat || 'cyan')] || null);

  Layouts.build = function (scene, spec, ctx) {
    const fn = Layouts.templates[spec.template || spec.layout] || Layouts.templates.statement;
    if (!Layouts.templates[spec.template || spec.layout]) MG.warn(`Plantilla "${spec.template || spec.layout}" no existe; se usa "statement"`);
    const res = fn(scene, spec, ctx) || {};
    (spec.sfx || []).forEach((c) => S.cue(c.name, scene.start + (c.at || 0), Object.assign({}, c, { at: undefined })));
    return res;
  };

  // Plantilla mínima de reserva: un lockup centrado con cámara suave
  Layouts.register('statement', (sc, spec) => {
    S.camera(sc, [{ t: 0, s: 1 }, { t: sc.dur, s: 1.05, ease: 'outCubic' }], { drift: { pos: 4, rot: 0.08 } });
    const lk = K.lockup(sc, { lines: Layouts.linesOf(spec), box: Layouts.safeBox(), valign: spec.valign || 'center', at: 0.1 });
    Layouts.doFlash(sc, spec, lk); return { lk };
  });

  g.Layouts = Layouts;
})(window);
