---
name: professional-video-editing
description: Motor de edición y render de vídeo por código (HTML/Canvas determinista → Playwright → ffmpeg). Úsalo para montar, renderizar, previsualizar, hacer stills, comprobar la zona segura, aplicar motion blur y exportar MP4 H.264 vertical (1080×1920, 30 fps). También cuando haya que diseñar cámara, ritmo, transiciones o cortes de un vídeo corto; o cuando el resultado parezca una presentación de diapositivas.
---

# professional-video-editing — motor, cámara, ritmo y render

Es la **base técnica** de las otras seis skills. Cada fotograma es una *función pura del tiempo* `t`: `Studio.seek(t)`
coloca todo el DOM en su estado exacto. Por eso el render es reproducible, se puede saltar a cualquier instante
(stills, lint) y el sonido queda sincronizado por construcción (cues con tiempo exacto).

## Cuándo usarla
- Crear/renderizar un vídeo (borrador o final), sacar fotogramas sueltos, miniatura, hojas de contacto.
- Diseñar la **cámara** (travelling, paralaje, golpes), las **transiciones** y el **ritmo** de montaje.
- Comprobar zona segura/texto cortado, motion blur, rendimiento, o instalar/diagnosticar herramientas.

## Flujo (8 pasos obligatorios, ver CLAUDE.md)
1. **Diagnóstico**: `node .claude/skills/professional-video-editing/scripts/doctor.cjs` (ffmpeg, libx264, Node, Python, Playwright/Chromium, numpy, red). *No instales nada sin preguntar.*
2. Guion → `documentary-storytelling`. 3. Animación por escena → `kinetic-typography` + `motion-graphics`. 4. Sonido → `cinematic-sound-design`.
5. **Montaje y render** (esta skill). 6. Exportación/QC → `social-media-video`. 7. Coherencia → `visual-consistency`. 8. Revisión visual y corrección (obligatoria).

## Comandos
```bash
# Producción completa (valida, lint, render, audio, mux, miniatura, textos, QC)
node studio/make-video.cjs studio/productions/<x>/scenes.json            # final: shutter 2, crf 17, preset slow
node studio/make-video.cjs studio/productions/<x>/scenes.json --preview  # borrador rápido (sin motion blur)

# Piezas sueltas
R=.claude/skills/professional-video-editing/scripts/render.cjs
node $R --page studio/player/index.html --query "scenes=studio/productions/<x>/scenes.json" --stills 1.6,5,12.3 --out-dir /tmp/stills
node $R ... --lint                       # zona segura sobre el DOM real (sale con código 2 si hay fallos)
node $R ... --out v.mp4 --cues cues.json --meta meta.json --shutter 2 --workers 3 --crf 17 --preset slow
```
Rendimiento medido aquí (4 CPU, sin GPU): ≈ 4 fotogramas/s → 48 s a 30 fps ≈ 6 min sin blur, ≈ 12 min con `--shutter 2`.

## API del motor (`timeline.js`, global `Studio`)
| Función | Qué hace |
|---|---|
| `Studio.scene(id, start, end)` | Escena con capas `far/mid/near` dentro de `.cam` (paralaje) |
| `Studio.camera(sc, keys, {drift, depth})` | Trayectoria `{t,x,y,s,r,ease}`; `depth` = cuánto sigue cada capa a la cámara (**texto: `near ≤ 0.2`** para no salir de la zona segura) |
| `Studio.impulse(sc, t, {s,x,y,r,k,w})` | Golpe de cámara (muelle amortiguado) sincronizado a un «hit» |
| `Studio.fromTo(el, from, to, start, dur, ease)` | Tween con mantenimiento antes/después; props `x,y,xp,yp,scale,rotate,opacity,blur,brightness,clipT/R/B/L`, colores, `--vars`, `attr:*` |
| `Studio.transition(prev, next, {type,dur})` | `scan · lights · whip · flash · xwipe · glitch · zoom · fade · cut` |
| `Studio.flash(t, {peak,attack,decay,hold,ramp})` | Destello de acento (giros narrativos, bucle) |
| `Studio.glitchFx(el, t0, t1, amp)` | Corte de señal puntual sobre un elemento |
| `Studio.cue(name, t, {gain,dur})` | Registra un efecto de sonido en el instante exacto → `cues.json` |
| `Studio.lint(t)` | Texto cortado / fuera de zona segura en el DOM real |
| `Studio.rng(seed)`, `Studio.noise1(t,seed)` | Azar determinista (mismo resultado en cada render) |

Página-contrato para `render.cjs`: `window.__studioReady`, `Studio.duration`, `Studio.getCues()`, `Studio.scenes`, `window.__studioWarnings`.

## Criterios de calidad (si falla uno, el vídeo NO está terminado)
1. **No es una presentación**: ninguna escena es «texto + caja de imagen» repetida. Cada escena tiene decorado, cámara y animación propios (ver `references/direccion-de-arte.md`).
2. **Movimiento continuo**: en cualquier instante algo se mueve (cámara, rayos, partículas, tipografía). Cero fotogramas muertos > 0,5 s.
3. **Easing con carácter**: entradas con `outBack/outExpo/hit`; prohibido el movimiento lineal básico y el fundido genérico como única transición.
4. **Transiciones motivadas y distintas** entre escenas contiguas (0,2 s); cada una con una razón narrativa.
5. **Texto legible en móvil**: ≥ 84 px titulares / ≥ 44 px cuerpo, dentro de la zona segura (`--lint` en verde), contraste alto.
6. **Gancho en < 1,5 s** y **bucle** (último fotograma → primero con el mismo destello).
7. Salida: H.264 High, yuv420p, bt709, +faststart, CRF 16–18; QC en verde (`social-media-video`).
8. **Se ve el resultado**: extraer ≥ 6–8 fotogramas + tiras de movimiento y mirarlos antes de dar nada por terminado.

## Integración
- Texto → `kinetic-typography` (`K.lockup`). Gráficos/plantillas → `motion-graphics`. Tema/colores/zona segura → `visual-consistency` (`themes.json`).
- Sonido: cada `Studio.cue()` alimenta `cinematic-sound-design/scripts/mix.py`. Formato/exportación/QC → `social-media-video`.
- Guion/ritmo previo → `documentary-storytelling/scripts/storyboard.cjs`.
