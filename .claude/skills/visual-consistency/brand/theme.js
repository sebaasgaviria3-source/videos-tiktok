/*!
 * Theme — carga themes.json, inyecta @font-face + variables CSS y deja el tema en Studio.theme.
 *   await Theme.load('xray')   // o Theme.load() para el tema por defecto
 */
(function (g) {
  'use strict';
  const BASE = '/.claude/skills/visual-consistency/brand/themes.json';
  const Theme = {};
  Theme.load = async function (name) {
    const cfg = await (await fetch(BASE, { cache: 'no-store' })).json();
    const key = name || cfg.default;
    const t = cfg.themes[key];
    if (!t) throw new Error(`Tema "${key}" no existe. Disponibles: ${Object.keys(cfg.themes).join(', ')}`);
    const p = t.palette;
    const css = [];
    for (const f of cfg.fontFaces) css.push(`@font-face{font-family:"${f.family}";src:url("${cfg.fontsBase}${f.file}") format("woff2");font-weight:${f.weight};font-style:normal;font-display:block}`);
    const vars = {
      '--bg': p.bg, '--bg2': p.bg2, '--bg3': p.bg3, '--accent': p.accent, '--accent-glow': p.accentGlow, '--flash-core': p.flashCore,
      '--text': p.text, '--text-dim': p.textDim, '--line': p.line, '--shadow': p.shadow,
      '--font-display': `"${t.fonts.display}"`, '--font-impact': `"${t.fonts.impact}"`, '--font-body': `"${t.fonts.body}"`, '--font-mono': `"${t.fonts.mono}"`,
      '--lh': t.type.lineHeight, '--track': t.type.tracking,
    };
    for (const k of Object.keys(p)) vars['--c-' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())] = p[k];
    css.push(':root{' + Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';') + '}');
    css.push('html,body{margin:0;padding:0;background:#000;overflow:hidden}*{box-sizing:border-box}');
    const st = document.createElement('style'); st.id = 'theme-css'; st.textContent = css.join('\n'); document.head.appendChild(st);
    // fuentes que hay que esperar antes del primer fotograma
    const used = new Set(Object.values(t.fonts));
    const loads = [];
    for (const fam of used) {
      loads.push(`400 100px "${fam}"`);
      if (fam === 'Oswald' || fam === 'Inter') { loads.push(`700 100px "${fam}"`); loads.push(`600 100px "${fam}"`); }
      if (fam === 'Courier Prime') loads.push(`700 100px "${fam}"`);
    }
    g.Studio.fontsToLoad = loads;
    g.Studio.theme = Object.assign({ key }, t);
    return g.Studio.theme;
  };
  g.Theme = Theme;
})(window);
