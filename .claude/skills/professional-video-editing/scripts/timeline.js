/*!
 * Studio — motor de línea de tiempo DETERMINISTA para vídeo generado por código.
 *
 * Principio: el estado de TODO el fotograma es una función pura de t (segundos).
 * No se usan CSS transitions/animations ni requestAnimationFrame para animar:
 * render.cjs llama a Studio.seek(t) y captura. Así el resultado es idéntico en
 * cada ejecución y se puede saltar a cualquier instante (stills, QC, previews).
 *
 * API principal (todo en window.Studio):
 *   Studio.init({width,height,theme})   -> crea #stage 1080x1920
 *   Studio.el(tag, cls, style, parent)  -> crea elemento
 *   Studio.fromTo(el, from, to, start, dur, ease)   tween (mantiene `from` antes y `to` después)
 *   Studio.from(el, from, start, dur, ease)         tween hacia valores neutros
 *   Studio.set(el, props, at)                       cambio instantáneo en `at`
 *   Studio.show(el, start, end)                     visibilidad por ventana de tiempo
 *   Studio.on(fn)                                   hook por fotograma fn(t)
 *   Studio.scene(id, start, end, opts)              contenedor de escena (+ .cam para cámara)
 *   Studio.transition(prevScene, nextScene, {type,dur})   transiciones cortas
 *   Studio.flash(t, {peak,decay,attack})            destello de color de acento
 *   Studio.cue(name, t, opts)                       registra un efecto de sonido sincronizado
 *   Studio.boot(buildFn)                            espera fuentes/imágenes, construye, listo
 *   Studio.seek(t)                                  aplica el fotograma t (síncrono)
 */
(function (g) {
  'use strict';

  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ---------------------------------------------------------------- easings */
  const back = (s) => (t) => { const u = t - 1; return 1 + (s + 1) * u * u * u + s * u * u; };
  const EASE = {
    linear: (t) => t,
    inQuad: (t) => t * t,
    outQuad: (t) => 1 - (1 - t) * (1 - t),
    inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    inCubic: (t) => t * t * t,
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    outQuart: (t) => 1 - Math.pow(1 - t, 4),
    inOutQuart: (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2),
    inExpo: (t) => (t === 0 ? 0 : Math.pow(2, 10 * t - 10)),
    outExpo: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
    inOutExpo: (t) => (t === 0 ? 0 : t === 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2),
    outBack: back(1.70158),
    outElastic: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
    // "golpe": ataque rápido con sobreimpulso marcado y asentamiento corto
    hit: back(3.2),
    // curva de destello: sube rápido y cae exponencialmente (usada por flash)
    steps: (t) => Math.floor(t * 4) / 4,
  };
  function ease(name) {
    if (typeof name === 'function') return name;
    const [n, arg] = String(name || 'outCubic').split(':');
    if (n === 'outBack' && arg) return back(parseFloat(arg));
    if (n === 'steps' && arg) { const k = parseInt(arg, 10) || 4; return (t) => Math.floor(t * k) / k; }
    return EASE[n] || EASE.outCubic;
  }

  /* ------------------------------------------------------------------- rng */
  function rng(seed) { // mulberry32 determinista
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // ruido 1D suave determinista (suma de senos con fases sembradas) en [-1,1]
  function noise1(t, seed = 1) {
    const r = rng(seed * 9973 + 17);
    let v = 0, amp = 1, norm = 0;
    for (let i = 0; i < 4; i++) {
      const f = 0.9 * Math.pow(2.07, i), ph = r() * 6.2832;
      v += Math.sin(t * f * 6.2832 + ph) * amp; norm += amp; amp *= 0.5;
    }
    return v / norm;
  }

  /* ------------------------------------------------------------ valores/CSS */
  const PX = new Set(['x', 'y', 'blur', 'width', 'height', 'left', 'top', 'right', 'bottom', 'fontSize', 'letterSpacing', 'borderRadius', 'marginTop', 'marginLeft']);
  const DEG = new Set(['rotate', 'skewX', 'skewY', 'hue']);
  const IDENT = { x: 0, y: 0, xp: 0, yp: 0, scale: 1, scaleX: 1, scaleY: 1, rotate: 0, skewX: 0, skewY: 0, opacity: 1, blur: 0, brightness: 1, contrast: 1, saturate: 1, hue: 0, clipT: 0, clipR: 0, clipB: 0, clipL: 0 };

  function parseVal(v) {
    if (typeof v === 'number') return { n: v, u: null };
    if (typeof v === 'string') {
      const m = v.match(/^(-?[\d.]+)(px|%|deg|vh|vw|em|rem)?$/);
      if (m) return { n: parseFloat(m[1]), u: m[2] || null };
      const c = parseColor(v);
      if (c) return { c };
    }
    return { raw: v };
  }
  function parseColor(s) {
    let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
    if (m) {
      let h = m[1]; if (h.length === 3) h = h.split('').map((c) => c + c).join('');
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
    }
    m = /^rgba?\(([^)]+)\)$/i.exec(s);
    if (m) { const p = m[1].split(',').map(parseFloat); return [p[0], p[1], p[2], p[3] === undefined ? 1 : p[3]]; }
    return null;
  }

  /* ------------------------------------------------------------- el Studio */
  const Studio = {
    W: 1080, H: 1920, fps: 30, duration: 0, theme: null,
    EASE, ease, clamp, lerp, rng, noise1,
    stageEl: null, layers: {}, tweens: [], hooks: [], cueList: [], scenes: [], _sorted: false, _t: 0,
    cssText: '',
  };

  Studio.init = function (opts = {}) {
    Studio.W = opts.width || 1080; Studio.H = opts.height || 1920; Studio.fps = opts.fps || 30;
    const st = document.createElement('div');
    st.id = 'stage';
    Object.assign(st.style, { position: 'absolute', left: '0', top: '0', width: Studio.W + 'px', height: Studio.H + 'px', overflow: 'hidden', transformOrigin: '0 0' });
    document.body.appendChild(st);
    Studio.stageEl = st;
    // capas en orden z: fondo < escenas < fx < overlay (viñeta/grano) < marca
    for (const name of ['bg', 'scenes', 'fx', 'overlay', 'ui']) {
      const l = document.createElement('div');
      l.dataset.layer = name;
      Object.assign(l.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
      st.appendChild(l); Studio.layers[name] = l;
    }
    // vista previa en navegador: ajustar el escenario a la ventana (en render el viewport = vídeo)
    const fit = () => {
      if (/[?&]render=1/.test(location.search)) { st.style.transform = 'none'; return; }
      const s = Math.min(innerWidth / Studio.W, innerHeight / Studio.H);
      st.style.transform = `scale(${s})`;
    };
    fit(); addEventListener('resize', fit);
    return st;
  };

  Studio.el = function (tag, cls, style, parent) {
    const e = document.createElement(tag || 'div');
    if (cls) e.className = cls;
    if (style) Object.assign(e.style, style);
    if (parent) parent.appendChild(e);
    return e;
  };

  /* ---------------------------------------------------------------- tweens */
  function addTween(el, from, to, start, dur, easing, hold) {
    const props = Object.keys(to);
    const tw = { el, start, dur: Math.max(dur, 1e-4), ease: ease(easing), props, from: {}, to: {}, hold: hold !== false };
    for (const p of props) {
      const pf = parseVal(from[p] !== undefined ? from[p] : IDENT[p] !== undefined ? IDENT[p] : 0);
      const pt = parseVal(to[p]);
      tw.from[p] = pf; tw.to[p] = pt;
    }
    Studio.tweens.push(tw); Studio._sorted = false;
    return tw;
  }
  Studio.fromTo = function (el, from, to, start, dur, easing) { addTween(el, from, to, start, dur, easing); return el; };
  Studio.from = function (el, from, start, dur, easing) {
    const to = {}; for (const k of Object.keys(from)) to[k] = IDENT[k] !== undefined ? IDENT[k] : 0;
    addTween(el, from, to, start, dur, easing); return el;
  };
  // cambio instantáneo: mantiene el valor anterior hasta `at`, y `props` desde `at`
  Studio.set = function (el, props, at) {
    const from = {}; for (const k of Object.keys(props)) from[k] = props[k];
    addTween(el, from, props, at, 1e-4, 'linear', true); return el;
  };
  Studio.on = function (fn) { Studio.hooks.push(fn); return fn; };
  Studio.show = function (el, start, end) {
    el.style.visibility = 'hidden';
    Studio.on((t) => { el.style.visibility = t >= start && t < end ? 'visible' : 'hidden'; });
    return el;
  };

  function evalTween(tw, t, state) {
    let s = state.get(tw.el);
    if (!s) { s = {}; state.set(tw.el, s); }
    if (t < tw.start) {
      if (!tw.hold) return;
      for (const p of tw.props) if (!(p in s)) s[p] = tw.from[p];
      return;
    }
    const k = t >= tw.start + tw.dur ? 1 : tw.ease(clamp((t - tw.start) / tw.dur));
    for (const p of tw.props) {
      const a = tw.from[p], b = tw.to[p];
      if (a.n !== undefined && b.n !== undefined) s[p] = { n: lerp(a.n, b.n, k), u: b.u || a.u };
      else if (a.c && b.c) s[p] = { c: [lerp(a.c[0], b.c[0], k), lerp(a.c[1], b.c[1], k), lerp(a.c[2], b.c[2], k), lerp(a.c[3], b.c[3], k)] };
      else s[p] = k >= 1 ? b : a;
    }
  }
  const num = (s, p, d) => (s[p] ? s[p].n : d);
  function cssNum(p, v) {
    if (v.c) return `rgba(${v.c[0] | 0},${v.c[1] | 0},${v.c[2] | 0},${v.c[3].toFixed(3)})`;
    if (v.n === undefined) return v.raw;
    const r = Math.round(v.n * 1000) / 1000;
    const u = v.u || (PX.has(p) ? 'px' : DEG.has(p) ? 'deg' : '');
    return r + u;
  }
  function write(el, s) {
    let tf = '';
    if (s.x || s.y || s.xp || s.yp) {
      tf += `translate(calc(${num(s, 'x', 0)}px + ${num(s, 'xp', 0)}%), calc(${num(s, 'y', 0)}px + ${num(s, 'yp', 0)}%)) `;
    }
    if (s.rotate) tf += `rotate(${num(s, 'rotate', 0)}deg) `;
    if (s.scale || s.scaleX || s.scaleY) {
      const sc = num(s, 'scale', 1);
      tf += `scale(${(sc * num(s, 'scaleX', 1)).toFixed(4)}, ${(sc * num(s, 'scaleY', 1)).toFixed(4)}) `;
    }
    if (s.skewX || s.skewY) tf += `skew(${num(s, 'skewX', 0)}deg, ${num(s, 'skewY', 0)}deg) `;
    if (tf || el.__hadTf) { el.style.transform = tf.trim(); el.__hadTf = !!tf; }

    let fl = '';
    if (s.blur && s.blur.n > 0.01) fl += `blur(${s.blur.n.toFixed(2)}px) `;
    if (s.brightness && Math.abs(s.brightness.n - 1) > 0.001) fl += `brightness(${s.brightness.n.toFixed(3)}) `;
    if (s.contrast && Math.abs(s.contrast.n - 1) > 0.001) fl += `contrast(${s.contrast.n.toFixed(3)}) `;
    if (s.saturate && Math.abs(s.saturate.n - 1) > 0.001) fl += `saturate(${s.saturate.n.toFixed(3)}) `;
    if (s.hue && s.hue.n) fl += `hue-rotate(${s.hue.n.toFixed(1)}deg) `;
    if (s.filterExtra) fl += s.filterExtra.raw;
    if (fl || el.__hadFl) { el.style.filter = fl.trim(); el.__hadFl = !!fl; }

    if (s.clipT || s.clipR || s.clipB || s.clipL) {
      el.style.clipPath = `inset(${num(s, 'clipT', 0)}% ${num(s, 'clipR', 0)}% ${num(s, 'clipB', 0)}% ${num(s, 'clipL', 0)}%)`;
      el.__hadClip = true;
    } else if (el.__hadClip) { el.style.clipPath = ''; el.__hadClip = false; }

    if (s.opacity) el.style.opacity = Math.round(clamp(s.opacity.n, 0, 1) * 1000) / 1000;

    for (const p in s) {
      if (p in IDENT || p === 'filterExtra') continue;
      if (p.startsWith('--')) el.style.setProperty(p, cssNum(p, s[p]));
      else if (p.startsWith('attr:')) el.setAttribute(p.slice(5), cssNum(p, s[p]));
      else el.style[p] = cssNum(p, s[p]);
    }
  }

  Studio.seek = function (t) {
    Studio._t = t;
    if (!Studio._sorted) { Studio.tweens.sort((a, b) => a.start - b.start); Studio._sorted = true; }
    const state = new Map();
    for (const tw of Studio.tweens) evalTween(tw, t, state);
    state.forEach((s, el) => write(el, s));
    for (const h of Studio.hooks) h(t);
  };

  /* --------------------------------------------------------------- escenas */
  // Una escena vive en [start,end) y tiene 3 capas de profundidad (far/mid/near) dentro de .cam:
  // la cámara las mueve con distinto paralaje. `pad` mantiene visible la escena durante la transición.
  Studio.scene = function (id, start, end, opts = {}) {
    const padIn = opts.padIn !== undefined ? opts.padIn : 0.1;
    const padOut = opts.padOut !== undefined ? opts.padOut : 0.1;
    const el = Studio.el('section', 'scene', { position: 'absolute', inset: '0', overflow: 'hidden' }, Studio.layers.scenes);
    el.dataset.scene = id;
    const cam = Studio.el('div', 'cam', { position: 'absolute', inset: '0', transformOrigin: '50% 50%' }, el);
    const sc = { id, el, cam, start, end, dur: end - start, padIn, padOut };
    for (const n of ['far', 'mid', 'near']) sc[n] = Studio.el('div', 'layer layer-' + n, { position: 'absolute', inset: '0', transformOrigin: `${Studio.W / 2}px ${Studio.H / 2}px` }, cam);
    sc.rig = { keys: [], imp: [], drift: { pos: 0, rot: 0, seed: (id.length * 7 + 3) }, depth: { far: 0.35, mid: 1, near: 1.3 } };
    Studio.scenes.push(sc);
    el.style.display = 'none';
    Studio.on((t) => {
      const vis = t >= start - padIn && t < end + padOut;
      el.style.display = vis ? 'block' : 'none';
      if (vis) applyRig(sc, t);
    });
    return sc;
  };

  function applyRig(sc, t) {
    const r = sc.rig, k = r.keys;
    let x = 0, y = 0, s = 1, rot = 0;
    if (k.length) {
      if (t <= k[0].t) { x = k[0].x; y = k[0].y; s = k[0].s; rot = k[0].r; }
      else if (t >= k[k.length - 1].t) { const l = k[k.length - 1]; x = l.x; y = l.y; s = l.s; rot = l.r; }
      else {
        let i = 1; while (k[i].t < t) i++;
        const a = k[i - 1], b = k[i], e = b.ease(clamp((t - a.t) / (b.t - a.t)));
        x = lerp(a.x, b.x, e); y = lerp(a.y, b.y, e); s = lerp(a.s, b.s, e); rot = lerp(a.r, b.r, e);
      }
    }
    if (r.drift.pos || r.drift.rot) { // respiración de cámara "en mano", determinista y continua
      const lt = t - sc.start;
      x += noise1(lt * 0.6, r.drift.seed) * r.drift.pos; y += noise1(lt * 0.5, r.drift.seed + 11) * r.drift.pos; rot += noise1(lt * 0.4, r.drift.seed + 23) * r.drift.rot;
    }
    for (const im of r.imp) { // impulsos: muelle amortiguado (golpes de cámara)
      const d = t - im.t; if (d < 0 || d > 1.4) continue;
      const f = Math.exp(-im.k * d) * Math.cos(im.w * d);
      s += im.s * f; x += im.x * f; y += im.y * f; rot += im.r * f;
    }
    for (const n of ['far', 'mid', 'near']) {
      const d = r.depth[n];
      sc[n].style.transform = `translate(${(x * d).toFixed(2)}px, ${(y * d).toFixed(2)}px) rotate(${rot.toFixed(3)}deg) scale(${(1 + (s - 1) * d).toFixed(4)})`;
    }
  }

  // Trayectoria de cámara por keyframes (t relativo a la escena): [{t,x,y,s,r,ease}]
  Studio.camera = function (sc, keys, o = {}) {
    sc.rig.keys = keys.map((k) => ({ t: sc.start + k.t, x: k.x || 0, y: k.y || 0, s: k.s === undefined ? 1 : k.s, r: k.r || 0, ease: ease(k.ease || 'inOutCubic') }));
    if (o.drift) Object.assign(sc.rig.drift, o.drift);
    if (o.depth) Object.assign(sc.rig.depth, o.depth);
    return sc;
  };
  // Golpe de cámara (impulso amortiguado): s=zoom, x/y=px, r=grados
  Studio.impulse = function (sc, t, o = {}) { sc.rig.imp.push({ t, s: o.s === undefined ? 0.025 : o.s, x: o.x || 0, y: o.y || 0, r: o.r || 0, k: o.k || 9, w: o.w || 26 }); };

  /* ----------------------------------------------------------- transiciones */
  // Cada tipo tiene una MOTIVACIÓN narrativa; no repetir el mismo tipo en escenas contiguas.
  //   scan: barrido de fluoroscopio · lights: apagón · whip: giro de cámara · flash: destello
  //   xwipe: revelado en forma de X · glitch: cortes de señal · zoom: atravesar la imagen · fade
  Studio._glitchReady = false;
  function ensureGlitch() {
    if (Studio._glitchReady) return; Studio._glitchReady = true;
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    d.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"><defs>
      <filter id="glitchF" x="-10%" y="0" width="120%" height="100%" color-interpolation-filters="sRGB">
        <feTurbulence id="glT" type="fractalNoise" baseFrequency="0 0.035" numOctaves="1" seed="3" result="n"/>
        <feComponentTransfer in="n" result="q"><feFuncR type="discrete" tableValues="0 .12 .92 .3 1 .04 .72 .2 .85 .5"/><feFuncG type="discrete" tableValues=".5 .5 .5 .5"/></feComponentTransfer>
        <feDisplacementMap id="glD" in="SourceGraphic" in2="q" scale="0" xChannelSelector="R" yChannelSelector="G"/>
      </filter></defs></svg>`;
    Studio.stageEl.appendChild(d);
    Studio._glD = d.querySelector('#glD'); Studio._glT = d.querySelector('#glT');
  }

  // Corte de señal puntual sobre un elemento (p. ej. en el giro de la historia): bandas desplazadas entre t0 y t1.
  Studio.glitchFx = function (el, t0, t1, amp = 120) {
    ensureGlitch();
    Studio.on((t) => {
      const on = t >= t0 && t <= t1;
      if (on) {
        el.style.filter = 'url(#glitchF)'; el.__gl = true;
        const f = Math.round(t * Studio.fps), k = 1 - (t - t0) / Math.max(1e-3, t1 - t0);
        Studio._glD.setAttribute('scale', String(Math.round(amp * (0.35 + 0.65 * k) * (0.6 + 0.4 * ((f * 37) % 5) / 4))));
        Studio._glT.setAttribute('seed', String((f * 13) % 80 + 1));
      } else if (el.__gl) { el.style.filter = ''; el.__gl = false; }
    });
  };

  Studio.transition = function (prev, next, opts = {}) {
    const type = opts.type || 'scan', dur = opts.dur || 0.2, T = next.start, h = dur / 2;
    if (type === 'cut') return;
    if (type === 'fade') { Studio.fromTo(next.el, { opacity: 0 }, { opacity: 1 }, T - h, dur, 'linear'); return; }
    if (type === 'flash') { Studio.fromTo(next.el, { opacity: 0 }, { opacity: 1 }, T - 0.02, 0.04, 'linear'); Studio.flash(T - 0.02, { peak: opts.peak || 0.9, attack: 0.05, decay: 0.2 }); return; }
    if (type === 'lights') { // apagón: la escena se apaga y la siguiente enciende desde negro
      const blk = Studio.el('div', 'tr-black', { position: 'absolute', inset: '0', background: '#02040A', opacity: '0' }, Studio.layers.fx);
      Studio.fromTo(blk, { opacity: 0 }, { opacity: 1 }, T - h, h, 'inCubic');
      Studio.fromTo(blk, { opacity: 1 }, { opacity: 0 }, T, h, 'outCubic');
      Studio.fromTo(next.el, { opacity: 0 }, { opacity: 1 }, T - 0.001, 0.001, 'linear'); return;
    }
    if (type === 'whip') { // giro de cámara: ambas escenas se desplazan con desenfoque de movimiento
      Studio.fromTo(next.el, { xp: 100, blur: 22, skewX: -8 }, { xp: 0, blur: 0, skewX: 0 }, T - h, dur, 'inOutQuart');
      Studio.fromTo(prev.el, { xp: 0, blur: 0, skewX: 0 }, { xp: -60, blur: 22, skewX: -8 }, T - h, dur, 'inOutQuart'); return;
    }
    if (type === 'zoom') { // atravesar: la escena saliente se abalanza, la entrante llega desde atrás
      Studio.fromTo(prev.el, { scale: 1, blur: 0, opacity: 1 }, { scale: 1.9, blur: 16, opacity: 0 }, T - h, dur, 'inCubic');
      Studio.fromTo(next.el, { scale: 0.72, blur: 12, opacity: 0 }, { scale: 1, blur: 0, opacity: 1 }, T - h * 0.4, dur, 'outCubic'); return;
    }
    if (type === 'xwipe') { // revelado en forma de X que crece desde el centro
      const m = (d) => `linear-gradient(${d}, transparent calc(50% - var(--h)), #000 calc(50% - var(--h)), #000 calc(50% + var(--h)), transparent calc(50% + var(--h)))`;
      next.el.style.webkitMaskImage = next.el.style.maskImage = `${m('to bottom right')}, ${m('to bottom left')}`;
      Studio.fromTo(next.el, { '--h': '0px' }, { '--h': '1500px' }, T - h, dur, 'inOutCubic'); return;
    }
    if (type === 'glitch') { // cortes de señal: bandas horizontales desplazadas
      ensureGlitch();
      const w0 = T - h, w1 = T + h;
      Studio.fromTo(next.el, { opacity: 0 }, { opacity: 1 }, T - 0.02, 0.02, 'linear');
      Studio.on((t) => {
        const on = t >= w0 && t <= w1;
        for (const sc of [prev, next]) { if (on) sc.el.style.filter = 'url(#glitchF)'; else if (sc.el.style.filter === 'url("#glitchF")') sc.el.style.filter = ''; }
        if (on) { const f = Math.round(t * Studio.fps); Studio._glD.setAttribute('scale', String(90 + (f % 3) * 70)); Studio._glT.setAttribute('seed', String((f * 7) % 90 + 1)); }
      });
      return;
    }
    // scan (por defecto): una línea de luz recorre la pantalla de arriba a abajo revelando la escena siguiente
    Studio.fromTo(next.el, { clipB: 100 }, { clipB: 0 }, T - h, dur, 'inOutCubic');
    const line = Studio.el('div', 'scanline', {
      position: 'absolute', left: '0', width: '100%', height: '10px', top: '-5px', visibility: 'hidden',
      background: 'var(--accent)', boxShadow: '0 0 40px 14px var(--accent-glow), 0 0 120px 40px var(--accent-glow)',
    }, Studio.layers.fx);
    Studio.fromTo(line, { y: 0 }, { y: Studio.H }, T - h, dur, 'inOutCubic');
    Studio.show(line, T - h, T + h + 1e-3);
  };

  /* ----------------------------------------------------------------- flash */
  Studio._flashes = [];
  Studio._flashEl = null;
  // Destello de color de acento. `ramp` crea una subida progresiva hacia t (para el bucle).
  Studio.flash = function (t, o = {}) {
    Studio._flashes.push({ t, peak: o.peak === undefined ? 1 : o.peak, attack: o.attack === undefined ? 0.05 : o.attack, decay: o.decay || 0.35, ramp: o.ramp || 0, hold: o.hold || 0 });
    if (!Studio._flashEl) {
      const e = Studio.el('div', 'flash', {
        position: 'absolute', inset: '0', opacity: '0',
        background: 'radial-gradient(ellipse at 50% 45%, var(--flash-core) 0%, var(--accent) 55%, var(--accent) 100%)',
      }, Studio.layers.fx);
      Studio._flashEl = e;
      Studio.on((tt) => {
        let a = 0;
        for (const f of Studio._flashes) {
          let v = 0;
          if (f.ramp && tt < f.t && tt >= f.t - f.ramp) v = f.peak * Math.pow((tt - (f.t - f.ramp)) / f.ramp, 2.2); // subida (bucle)
          else if (tt >= f.t) {
            const d = tt - f.t;
            if (d < f.attack) v = f.peak * (d / f.attack);
            else if (d < f.attack + f.hold) v = f.peak;
            else v = f.peak * Math.exp(-(d - f.attack - f.hold) / (f.decay / 3));
          }
          a = Math.max(a, v);
        }
        Studio._flashEl.style.opacity = a < 0.004 ? 0 : Math.min(1, a).toFixed(4);
      });
    }
  };

  /* ------------------------------------------------------------------ cues */
  // Cada efecto de sonido se registra con su instante exacto -> mezcla sincronizada por construcción.
  Studio.cue = function (name, t, opts = {}) { Studio.cueList.push(Object.assign({ name, t: Math.round(t * 1000) / 1000 }, opts)); };
  Studio.getCues = function () { return Studio.cueList.slice().sort((a, b) => a.t - b.t); };

  /* ------------------------------------------------------------------ lint */
  // Comprobación de zona segura sobre el DOM real en el instante t (tras aplicar cámara y transformaciones).
  // Devuelve [{scene, role, text, rect, problem}]; se usa desde render.cjs --lint.
  Studio.lint = function (t, tol = 6) {
    Studio.seek(t);
    const s = Studio.theme.safe, W = Studio.W, H = Studio.H, out = [];
    const roles = ['headline', 'caption', 'number', 'quote'];
    for (const sc of Studio.scenes) {
      if (t < sc.start || t >= sc.end) continue;
      sc.el.querySelectorAll('[data-role]').forEach((box) => {
        const role = box.dataset.role; if (!roles.includes(role)) return;
        box.querySelectorAll('.kwi, .knum').forEach((w) => {
          let op = 1; for (let n = w; n && n !== sc.el; n = n.parentElement) { op *= parseFloat(getComputedStyle(n).opacity || '1'); }
          if (op < 0.3 || !w.textContent.trim()) return;
          let r = w.getBoundingClientRect();
          const clip = w.parentElement && getComputedStyle(w.parentElement).overflow === 'hidden' ? w.parentElement.getBoundingClientRect() : null;
          if (clip) { // palabras con máscara (maskup): solo cuenta la parte visible
            const L = Math.max(r.left, clip.left), T = Math.max(r.top, clip.top), Rr = Math.min(r.right, clip.right), B = Math.min(r.bottom, clip.bottom);
            if (Rr - L < 2 || B - T < 2) return;
            r = { left: L, top: T, right: Rr, bottom: B, width: Rr - L, height: B - T };
          }
          if (r.width < 2 || r.height < 2) return;
          const sx = Studio.stageEl.getBoundingClientRect(); const x0 = r.left - sx.left, x1 = r.right - sx.left, y0 = r.top - sx.top, y1 = r.bottom - sx.top;
          let problem = null;
          if (x0 < -1 || x1 > W + 1 || y0 < -1 || y1 > H + 1) problem = 'fuera del fotograma (texto cortado)';
          else if (x0 < s.x0 - tol || x1 > s.x1 + tol || y0 < s.y0 - tol - 30 || y1 > s.y1 + tol + 30) problem = 'fuera de la zona segura';
          if (problem) out.push({ scene: sc.id, t: Math.round(t * 100) / 100, role, text: w.textContent.trim(), rect: [Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1)], problem });
        });
      });
    }
    return out;
  };

  /* ------------------------------------------------------------------ boot */
  Studio.boot = async function (build) {
    try {
      if (document.fonts && Studio.fontsToLoad) await Promise.all(Studio.fontsToLoad.map((f) => document.fonts.load(f, 'ÁÉÍÓÚÑÜÖ¿¡«»…0123456789ABCabc')));
      if (document.fonts) await document.fonts.ready;
      await build(Studio);
      if (Studio.preloads) await Promise.all(Studio.preloads);
      Studio.tweens.sort((a, b) => a.start - b.start); Studio._sorted = true;
      Studio.seek(0);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      g.__studioReady = true;
    } catch (e) { g.__studioError = String(e && e.stack || e); console.error(e); }
  };
  Studio.preloadImage = function (src) {
    const im = new Image(); im.decoding = 'sync'; im.src = src;
    const p = im.decode().then(() => im).catch(() => null);
    (Studio.preloads = Studio.preloads || []).push(p);
    return p;
  };

  g.Studio = Studio;
})(window);
