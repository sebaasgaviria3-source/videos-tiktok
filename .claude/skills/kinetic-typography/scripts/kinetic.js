/*!
 * Kinetic — tipografía cinética sobre el motor Studio (determinista).
 *
 *   K.lockup(scene, { lines:[{t,size,color,anim,at,...}], box, at })   composición tipográfica con JERARQUÍA de escala
 *   K.block(scene, { text, ... })                                       párrafo por palabras con ajuste automático
 *   K.counter(scene, {from,to,at,dur,box})   K.strike(word,{at})   K.caption(scene,{text})   K.quoteMarks(scene)
 *   K.thump(scene, t, amp)                                              golpe de cámara (impulso amortiguado)
 *
 * Todos los tiempos `at` son RELATIVOS al inicio de la escena. Registra cues de sonido en el instante exacto.
 *
 * Tamaños de línea en un lockup (múltiplo de la unidad `u` que se ajusta sola a la caja):
 *   xs .42 · s .56 · m .74 · l 1 · xl 1.42 · xxl 2.05   (o un número)
 * Animaciones de línea: slam · letters · scan · glitch · ghost · maskup · rise · fade
 */
(function (g) {
  'use strict';
  const S = g.Studio;
  const K = {};

  const FONT = { display: 'var(--font-display)', impact: 'var(--font-impact)', body: 'var(--font-body)', mono: 'var(--font-mono)' };
  const SZ = { xs: 0.42, s: 0.56, m: 0.74, l: 1, xl: 1.42, xxl: 2.05 };
  const COL = { accent: 'var(--accent)', text: 'var(--text)', dim: 'var(--text-dim)', white: '#FFFFFF' };
  const col = (c) => COL[c] || c || 'var(--text)';

  // Mide con la escena temporalmente visible (las escenas inactivas están en display:none).
  K.measure = function (scene, fn) {
    const el = scene.el, d = el.style.display, v = el.style.visibility;
    el.style.display = 'block'; el.style.visibility = 'hidden';
    try { return fn(); } finally { el.style.display = d; el.style.visibility = v; }
  };

  const tokenize = (text) => String(text).trim().split(/\s+/).filter(Boolean);
  const norm = (w) => w.replace(/[.,;:!?¡¿…«»"“”()]/g, '').toUpperCase();
  function emphasisMask(tokens, phrases) {
    const mask = new Array(tokens.length).fill(false), nt = tokens.map(norm);
    for (const ph of phrases || []) {
      const pw = tokenize(ph).map(norm);
      for (let i = 0; i + pw.length <= nt.length; i++) if (pw.every((w, k) => nt[i + k] === w)) for (let k = 0; k < pw.length; k++) mask[i + k] = true;
    }
    return mask;
  }

  K.thump = function (scene, t, amp = 0.012) { S.impulse(scene, t, { s: amp * 1.6, r: amp * 6 * (Math.floor(t * 7) % 2 ? 1 : -1), k: 10, w: 28 }); };

  /* ------------------------------------------------------------------ lockup */
  // sombra del texto: aberración cromática controlada por --ca (px) + resplandor de acento por --gl (0..1)
  const shadow = (glow) => 'calc(var(--ca, 0px) * -1) 0 0 rgba(0,229,255,0.85), var(--ca, 0px) 0 0 rgba(255,255,255,0.30), 0 4px 22px var(--shadow)' +
    (glow ? ', 0 0 calc(var(--gl, 1) * 34px) rgba(0,229,255, calc(var(--gl, 1) * 0.5)), 0 0 calc(var(--gl, 1) * 90px) rgba(0,229,255, calc(var(--gl, 1) * 0.3))' : '');

  const cueFor = (mult) => (mult >= 1.9 ? -5 : mult >= 1.4 ? -7 : mult >= 0.95 ? -10 : mult >= 0.7 ? -14 : null);

  /**
   * Composición tipográfica de varias líneas con jerarquía de escala.
   * o: lines[] (string | {t,size,color,font,weight,anim,at,gap,align,emphasis,stagger,ghostAt,glow}), box, at, align, valign,
   *    layer ('near'), maxU, gap (em de u entre líneas), sfx
   */
  K.lockup = function (scene, o) {
    const th = S.theme, ty = th.type;
    const box = o.box || { x: th.safe.x0, y: th.safe.y0, w: th.safe.x1 - th.safe.x0, h: th.safe.y1 - th.safe.y0 };
    const T0 = scene.start + (o.at || 0);
    const parent = scene[o.layer || 'near'] || scene.cam;
    const wrap = S.el('div', 'klock', {
      position: 'absolute', left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px',
      display: 'flex', flexDirection: 'column', justifyContent: { top: 'flex-start', center: 'center', bottom: 'flex-end' }[o.valign || 'center'],
    }, parent);
    wrap.dataset.role = o.role || 'headline';
    const rng = S.rng((scene.id.length * 131 + 17) >>> 0);

    const rows = o.lines.map((raw, li) => {
      const ln = typeof raw === 'string' ? { t: raw } : raw;
      const text = ln.upper === false ? ln.t : ln.t.toUpperCase();
      const mult = typeof ln.size === 'number' ? ln.size : SZ[ln.size || 'l'];
      const isAcc = ln.color === 'accent';
      const el = S.el('div', 'klr', {
        position: 'relative', width: '100%', textAlign: ln.align || o.align || 'left', fontFamily: FONT[ln.font || o.font || 'display'] || ln.font,
        fontWeight: String(ln.weight || ty.weight || 400), lineHeight: String(ln.lh || ty.lineHeight), letterSpacing: ln.tracking || ty.tracking,
        color: col(ln.color), textWrap: 'balance', textShadow: shadow(isAcc && ln.glow !== false && th.key === 'xray'),
      }, wrap);
      el.style.setProperty('--ca', '0px'); el.style.setProperty('--gl', '1');
      el.dataset.line = li; el.dataset.size = ln.size || 'l';
      const tokens = tokenize(text), emph = emphasisMask(tokens, ln.emphasis);
      const letters = ln.anim === 'letters' || ln.anim === 'glitch';
      const words = tokens.map((tk, i) => {
        const outer = S.el('span', 'kw', { display: 'inline-block', whiteSpace: 'nowrap', verticalAlign: 'top' }, el);
        if (ln.anim === 'maskup') Object.assign(outer.style, { overflow: 'hidden', paddingTop: '0.22em', marginTop: '-0.22em', paddingBottom: '0.1em', marginBottom: '-0.1em' });
        const inner = S.el('span', 'kwi', { display: 'inline-block', transformOrigin: '50% 62%', willChange: 'transform' }, outer);
        let ls = [];
        if (letters) ls = [...tk].map((ch) => { const s = S.el('span', 'kl', { display: 'inline-block', transformOrigin: '50% 70%' }, inner); s.textContent = ch; return { el: s }; });
        else inner.textContent = tk;
        if (emph[i]) { inner.style.color = 'var(--accent)'; if (th.key === 'xray') inner.style.textShadow = '0 0 28px var(--accent-glow), 0 0 70px var(--accent-glow)'; }
        el.appendChild(document.createTextNode(i < tokens.length - 1 ? ' ' : ''));
        return { outer, el: inner, letters: ls, token: tk, emph: emph[i], t: 0 };
      });
      return { ln, el, words, mult, i: li, text };
    });

    // ---- ajuste: la unidad u se reduce hasta que TODO cabe (ni cortes ni desbordes) ----
    const gapEm = o.gap === undefined ? 0.1 : o.gap;
    let u = o.maxU || 150; const minU = o.minU || 36;
    K.measure(scene, () => {
      for (; u >= minU; u -= 2) {
        rows.forEach((r) => { r.el.style.fontSize = (u * r.mult).toFixed(1) + 'px'; r.el.style.marginTop = r.i ? (u * (r.ln.gap === undefined ? gapEm : r.ln.gap)).toFixed(1) + 'px' : '0'; });
        const h = rows.reduce((a, r) => a + r.el.offsetHeight + (r.i ? parseFloat(r.el.style.marginTop) : 0), 0);
        if (h <= box.h && rows.every((r) => r.words.every((w) => w.outer.offsetWidth <= box.w + 0.5))) break;
      }
      if (u < minU) u = minU;
      rows.forEach((r) => { r.el.style.fontSize = (u * r.mult).toFixed(1) + 'px'; r.el.style.marginTop = r.i ? (u * (r.ln.gap === undefined ? gapEm : r.ln.gap)).toFixed(1) + 'px' : '0'; });
      const h = rows.reduce((a, r) => a + r.el.offsetHeight + (r.i ? parseFloat(r.el.style.marginTop) : 0), 0);
      if (h > box.h + 1) (g.__studioWarnings = g.__studioWarnings || []).push(`Texto no cabe en su caja (escena ${scene.id}): ${h.toFixed(0)}px > ${box.h}px. Acorta el texto o amplía la caja.`);
    });
    wrap.dataset.unit = u;

    // ---- animación por línea ----
    let cursor = 0, end = T0;
    const sfx = o.sfx !== false;
    rows.forEach((r) => {
      const ln = r.ln, n = r.words.length, rel = ln.at !== undefined ? ln.at : cursor, t0 = T0 + rel;
      const anim = ln.anim || 'slam', st = ln.stagger !== undefined ? ln.stagger : Math.min(0.15, Math.max(0.07, 1.2 / Math.max(1, n)));
      let lend = t0;
      const hit = (t, mult) => {
        if (!sfx) return;
        const gdb = cueFor(mult); if (gdb !== null) S.cue('hit', t, { gain: gdb });
        if (mult >= 0.95) K.thump(scene, t, 0.010 * Math.min(2, mult));
      };
      if (anim === 'slam') {
        r.words.forEach((w, i) => {
          const t = t0 + i * st; w.t = t;
          S.fromTo(w.el, { opacity: 0 }, { opacity: 1 }, t, 0.05, 'linear');
          S.fromTo(w.el, { scale: ln.from || 1.9, y: -26, blur: 14 }, { scale: 1, y: 0, blur: 0 }, t, 0.26, 'outBack:2.6');
          S.fromTo(r.el, { '--ca': '18px' }, { '--ca': '0px' }, t, 0.32, 'outCubic');
          if (i === 0 || (ln.hitEach)) hit(t, r.mult); else if (w.emph && sfx) S.cue('accent', t, { gain: -14 });
          lend = t + 0.3;
        });
      } else if (anim === 'letters') {
        let k = 0;
        r.words.forEach((w) => w.letters.forEach((l, li) => {
          const d = t0 + k * (ln.stagger || 0.05) + rng() * 0.02; k++; if (li === 0) w.t = d;
          S.fromTo(l.el, { opacity: 0 }, { opacity: 1 }, d, 0.04, 'linear');
          S.fromTo(l.el, { scale: 2.7, rotate: (rng() - 0.5) * 30, y: -(70 + rng() * 110), x: (rng() - 0.5) * 60, blur: 18 }, { scale: 1, rotate: 0, y: 0, x: 0, blur: 0 }, d, 0.34, 'outBack:2.3');
          lend = d + 0.34;
        }));
        S.fromTo(r.el, { '--ca': '22px' }, { '--ca': '0px' }, lend - 0.3, 0.45, 'outCubic');
        S.fromTo(r.el, { '--gl': 2.6 }, { '--gl': 1 }, lend - 0.1, 0.7, 'outCubic');
        hit(lend - 0.2, r.mult);
      } else if (anim === 'scan') {
        const d = ln.dur || 0.55;
        r.words.forEach((w) => { w.t = t0; });
        S.fromTo(r.el, { clipR: 100 }, { clipR: 0 }, t0, d, 'inOutCubic');
        const bar = S.el('span', 'kscan', { position: 'absolute', top: '-6%', height: '112%', width: '7px', left: '0%', background: 'var(--accent)', boxShadow: '0 0 22px 6px var(--accent-glow)', visibility: 'hidden' }, r.el);
        S.fromTo(bar, { left: '0%' }, { left: '100%' }, t0, d, 'inOutCubic');
        S.show(bar, t0, t0 + d + 0.02);
        S.fromTo(r.el, { '--ca': '10px' }, { '--ca': '0px' }, t0, d + 0.2, 'outCubic');
        if (sfx) S.cue('scanbeep', t0, { gain: -17 });
        lend = t0 + d;
      } else if (anim === 'glitch') {
        const d = ln.dur || 0.38; r.words.forEach((w) => { w.t = t0; });
        S.on((t) => {
          const tt = t - t0, f = Math.round(t * S.fps);
          r.words.forEach((w, wi) => w.letters.forEach((l, li) => {
            if (tt < 0) { l.el.style.opacity = 0; return; }
            if (tt >= d) { l.el.style.opacity = 1; l.el.style.transform = ''; return; }
            const rr = S.rng(f * 977 + wi * 31 + li * 7 + 3);
            const on = rr() > 0.32 + (tt / d) * 0.5;
            l.el.style.opacity = on ? 1 : 0.0;
            l.el.style.transform = on ? `translate(${((rr() - 0.5) * 38 * (1 - tt / d)).toFixed(1)}px, ${((rr() - 0.5) * 12 * (1 - tt / d)).toFixed(1)}px)` : '';
          }));
        });
        S.fromTo(r.el, { '--ca': '20px' }, { '--ca': '0px' }, t0, d + 0.25, 'outCubic');
        hit(t0, r.mult); lend = t0 + d;
      } else if (anim === 'ghost') { // entra con golpe y se vuelve fantasma (la palabra "invisible")
        r.words.forEach((w, i) => {
          const t = t0 + i * st; w.t = t;
          S.fromTo(w.el, { opacity: 0 }, { opacity: 1 }, t, 0.05, 'linear');
          S.fromTo(w.el, { scale: 1.7, y: -20, blur: 12 }, { scale: 1, y: 0, blur: 0 }, t, 0.26, 'outBack:2.6');
          lend = t + 0.3;
        });
        hit(t0, r.mult);
        const gt = t0 + (ln.ghostAt !== undefined ? ln.ghostAt : 0.9);
        r.el.style.webkitTextStrokeColor = 'var(--accent)'; r.el.style.color = th.palette.accent;
        S.fromTo(r.el, { color: th.palette.accent, WebkitTextStrokeWidth: '0px', '--gl': 1 }, { color: 'rgba(0,229,255,0.02)', WebkitTextStrokeWidth: '3px', '--gl': 0 }, gt, 0.5, 'inOutCubic');
        S.fromTo(r.el, { opacity: 1 }, { opacity: 0.78 }, gt, 0.5, 'inOutCubic');
        r.words.forEach((w) => { w.el.style.color = ''; w.el.style.textShadow = 'none'; });
      } else if (anim === 'maskup') {
        r.words.forEach((w, i) => { const t = t0 + i * st * 1.2; w.t = t; S.fromTo(w.el, { yp: 118, opacity: 1 }, { yp: 0 }, t, 0.42, 'outExpo'); lend = t + 0.42; });
        if (sfx) S.cue('tick', t0, { gain: -17 });
      } else if (anim === 'rise') {
        r.words.forEach((w, i) => { const t = t0 + i * st; w.t = t; S.fromTo(w.el, { opacity: 0, y: 46, blur: 8 }, { opacity: 1, y: 0, blur: 0 }, t, 0.5, 'outCubic'); lend = t + 0.5; });
      } else { // fade
        r.words.forEach((w, i) => { const t = t0 + i * st; w.t = t; S.fromTo(w.el, { opacity: 0 }, { opacity: 1 }, t, 0.3, 'linear'); lend = t + 0.3; });
      }
      r.start = t0; r.end = lend;
      cursor = (ln.next !== undefined ? rel + ln.next : (lend - T0) + 0.16);
      end = Math.max(end, lend);
    });
    return { el: wrap, rows, start: T0, end, unit: u, words: rows.flatMap((r) => r.words) };
  };

  /* ------------------------------------------------------------------- block */
  // Párrafo por palabras con ajuste automático (para texto largo sin jerarquía).
  K.block = function (scene, o) {
    const l = K.lockup(scene, Object.assign({}, o, {
      lines: [Object.assign({ t: o.text, size: 'l', color: o.color, anim: o.anim || 'slam', emphasis: o.emphasis, stagger: o.stagger === 'auto' ? undefined : o.stagger, font: o.font, weight: o.weight, upper: o.upper, align: o.align, tracking: o.tracking, lh: o.lineHeight }, {})],
      maxU: o.maxSize, minU: o.minSize,
    }));
    l.txt = l.rows[0].el; l.size = parseFloat(l.rows[0].el.style.fontSize);
    return l;
  };

  /* ----------------------------------------------------------------- counter */
  function fmt(v, o) {
    const d = o.decimals || 0, s = Math.abs(v).toFixed(d);
    let [ip, fp] = s.split('.');
    const sep = o.format === 'comma' ? ',' : o.format === 'dot' ? '.' : o.format === 'none' ? '' : '\u2009';
    ip = ip.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
    return (v < 0 ? '-' : '') + ip + (fp ? ',' + fp : '') + (o.suffix || '');
  }
  K.counter = function (scene, o) {
    const th = S.theme, box = o.box || { x: th.safe.x0, y: th.safe.y0, w: th.safe.x1 - th.safe.x0, h: 300 };
    const T = scene.start + (o.at || 0), dur = o.dur || 1.2;
    const wrap = S.el('div', 'kcounter', { position: 'absolute', left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px', display: 'flex', alignItems: 'center' }, scene.near);
    wrap.dataset.role = o.role || 'number';
    const el = S.el('div', 'knum', { width: '100%', textAlign: o.align || 'left', fontFamily: FONT[o.font || 'display'], fontWeight: String(o.weight || th.type.weight || 400), color: o.color || 'var(--text)', lineHeight: '1', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', textShadow: '0 4px 22px var(--shadow)' }, wrap);
    el.textContent = fmt(o.to, o);
    K.measure(scene, () => { let s = o.maxSize || th.type.headlineMax * 1.15; for (; s > 60; s -= 2) { el.style.fontSize = s + 'px'; if (el.scrollWidth <= box.w && el.offsetHeight <= box.h) break; } });
    const e = S.ease(o.ease || 'outQuart');
    S.on((t) => {
      const p = S.clamp((t - T) / dur);
      el.textContent = fmt(t < T ? o.from : o.from + (o.to - o.from) * e(p), o);
      const b = o.blur === false ? 0 : (1 - p) * (t < T ? 0 : 7);
      el.style.filter = b > 0.05 ? `blur(${b.toFixed(2)}px)` : '';
    });
    S.fromTo(wrap, { opacity: 0 }, { opacity: 1 }, T, 0.08, 'linear');
    if (o.sfx !== false) { for (let i = 0; i < 10; i++) S.cue('tick', T + dur * (1 - Math.pow(1 - i / 10, 1.8)), { gain: -20 }); S.cue('hit', T + dur, { gain: -10 }); }
    return { el: wrap, num: el, start: T, end: T + dur };
  };

  /* ------------------------------------------------------------------ strike */
  /** Tachado dibujado sobre una palabra de un lockup (línea que se traza de izquierda a derecha). */
  K.strike = function (word, o = {}) {
    const T = (word.t || 0) + (o.at || 0.5), rot = o.rot !== undefined ? o.rot : -2.2;
    const line = S.el('span', 'kstrike', { position: 'absolute', left: '-4%', width: '108%', top: (o.top || '54%'), height: (o.thickness || 0.12) + 'em', background: o.color || 'var(--accent)', transformOrigin: '0 50%', pointerEvents: 'none', boxShadow: '0 0 24px var(--accent-glow)' }, word.outer);
    word.outer.style.position = 'relative'; word.outer.style.overflow = 'visible';
    S.fromTo(line, { scaleX: 0, rotate: rot }, { scaleX: 1, rotate: rot }, T, o.dur || 0.26, 'outExpo');
    if (o.sfx !== false) S.cue('slash', T, { gain: -10 });
    return line;
  };

  /* ----------------------------------------------------------------- caption */
  K.caption = function (scene, o) {
    const th = S.theme, size = o.size || th.type.bodyMin;
    return K.lockup(scene, Object.assign({ role: 'caption', valign: 'top', sfx: false }, o, {
      lines: [{ t: o.text, size: 1, font: 'body', weight: 500, upper: false, color: 'dim', anim: 'rise', lh: 1.2, tracking: '0.01em' }], maxU: size, minU: Math.min(size, 40),
    }));
  };

  /* ------------------------------------------------------------- quoteMarks */
  K.quoteMarks = function (scene, o = {}) {
    const th = S.theme, box = o.box || { x: th.safe.x0, y: th.safe.y0 };
    const T = scene.start + (o.at || 0);
    const el = S.el('div', 'kquote', { position: 'absolute', left: box.x + 'px', top: box.y + 'px', fontFamily: FONT.impact, fontSize: (o.size || 260) + 'px', lineHeight: '0.8', color: o.color || 'var(--accent)', textShadow: th.key === 'xray' ? '0 0 40px var(--accent-glow)' : 'none', transformOrigin: '0 50%' }, scene.near);
    el.textContent = o.char || '«'; el.dataset.role = 'decor';
    S.fromTo(el, { opacity: 0, scale: 1.8 }, { opacity: 1, scale: 1 }, T, 0.22, 'outBack:2.4');
    return el;
  };

  g.K = K;
})(window);
