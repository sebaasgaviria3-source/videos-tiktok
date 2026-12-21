---
name: motion-graphics
description: Gráficos animados y composiciones de escena para vídeo vertical: fondos con partículas y rayos, marcos de imagen con barrido de escáner y paralaje, pantallas fluorescentes, tubos, ráfagas, cruces, ecocardiograma, calendarios, anillos, suelos en perspectiva y plantillas de escena con dirección de arte. Úsalo para diseñar el decorado de una escena, integrar fotos documentales en composiciones gráficas o crear una plantilla nueva.
---

# motion-graphics — decorado, cámara y plantillas de escena

Archivos: `scripts/mg.js` (biblioteca `MG`), `scripts/layouts.js` (registro de plantillas), `scripts/templates-xray.js` (las 9 plantillas de la serie *inventos nacidos de un error*).

## Plantillas de la serie (tema `xray`)
| template | Composición | Cámara | Giro narrativo |
|---|---|---|---|
| `hook` | rayos que nacen de un foco + anillos de radar + reglas laterales | empuje lento + golpe al terminar la línea final | gancho |
| `hero` | fecha gigante solapada sobre retrato inclinado con barrido de escáner | pan + zoom suave en sentido opuesto al retrato | lugar/personaje |
| `glow` | suelo en perspectiva hacia una pantalla que se enciende sola; el texto brilla con la pantalla | travelling de acercamiento (hasta ×1,5) | misterio |
| `twist` | tubo tapado grande e inclinado; en el giro: destello + ráfaga + corte de señal + latigazo | zoom brusco en el instante del giro | **giro** |
| `symbol` | estática que colapsa y se dibuja una «X» con líneas desde las esquinas | cámara ladeada que se endereza | lo desconocido |
| `scan` | imagen revelada por barrido, «ping» de interés, texto en tres niveles | pan lento | la prueba |
| `pulse` | ECG que se vuelve plano al terminar «MUERTE», viñeta que se cierra | plano holandés y lento | emoción |
| `stack` | tres radiografías en abanico + calendario que se llena | pan con paralaje | consecuencia |
| `closing` | datos con tachado que se recogen arriba; entra la pregunta; rayos hacia dentro | empuje final + golpe | cierre/bucle |

Uso en `scenes.json`: `"template": "twist"`, `"lines": [...]` (ver `kinetic-typography`), `"visual": {…}` (parámetros propios: `burstAt`, `xAt`, `ignite`, `questionAt`), `"flash": {"at": 2.3, "peak": 0.95}`, `"image"`/`"images"` + `"imageTreat"`.

## Biblioteca `MG` (todos los `at` son relativos a la escena; `layer: 'far'|'mid'|'near'`)
- **Ambiente**: `background`, `dust` (partículas), `accountMark`, `shade` (viñeta animada), `plate` (placa oscura bajo el texto).
- **Imágenes**: `prepareImage(src,{treat:'cyan'|'mono'|'cyan-invert'})` (duotono con niveles auto), `imageFrame` (revelado `scan|wipe|pop`, inclinación, zoom/pan, esquinas HUD, `ping`), `photoStack`.
- **Vectoriales**: `rays` (hacia fuera/dentro), `core`, `rings`, `screen` (devuelve `.level(t)`), `floor`, `tube`, `burst`, `cross`, `staticPatch`, `ecg`, `ticks`, `ruler`, `bigX`, `hudCorners`, `ping`.

## Crear una plantilla nueva
```js
Layouts.register('mi-plantilla', (sc, spec, ctx) => {
  MG.rays(sc, {...});                                   // far: el decorado
  const img = MG.imageFrame(sc, { canvas: Layouts.canvasFor(ctx, spec), box: {...}, tilt: -3 });
  S.camera(sc, [{t:0,s:1},{t:sc.dur,s:1.07}], { depth: {far:.45, mid:1, near:.2} });   // near ≤ .2 para el texto
  const lk = LK(sc, spec, 'main', {x:60,y:200,w:840,h:560});   // texto de la zona «main» de spec.lines
  Layouts.doFlash(sc, spec, lk);                        // si spec.flash
});
```
Reglas: (1) la composición cambia según lo que dice la escena — nunca la misma caja; (2) 3 profundidades con paralaje; (3) un momento «estrella» (giro, golpe, ráfaga) por escena; (4) `lint` en verde; (5) registra cues de sonido en el instante exacto.

## Imágenes
- Solo libres/propias (Wikimedia Commons con licencia, Pexels). **Guardar siempre autor, licencia y URL** en `images` del `scenes.json` → `credits.txt`. Jamás inventar créditos.
- Tratamiento duotono para integrar fotos modernas con la paleta; las fotos modernas son *ilustrativas* (no de época) y así se indica.
- Si falta una imagen aparece «IMAGEN PENDIENTE» y el vídeo **final** se niega a exportarse (`--allow-missing-images` solo para borradores).

## Estado honesto
- ✔ Tema `xray`: 9 plantillas y toda la biblioteca `MG` probados con render real.
- ✔ `assets/geo/countries-50m.json` (Natural Earth vía world-atlas, ISC) vendorizado para mapas.
- ✘ **Aún sin construir**: componente de mapa animado, y las recetas del tema rojo documental (tarjeta de foto duotono, silueta con sombra, sello, ficha «Dato histórico», transición de franjas). Hay que escribirlas y probarlas antes de afirmar que existen.

## Integración
`kinetic-typography` (lockups dentro de las plantillas) · `professional-video-editing` (cámara, transiciones, render) · `visual-consistency` (paleta/zona segura) · `cinematic-sound-design` (cues emitidos por cada gráfico: `zap`, `buzz`, `scan`, `static`, `beep`, `flatline`, `tick`, `ping`, `slash`).
