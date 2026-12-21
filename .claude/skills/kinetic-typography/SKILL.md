---
name: kinetic-typography
description: Tipografía cinética para vídeo vertical: titulares con jerarquía de escala, palabras que entran con golpe, letras que caen, escaneo, glitch, fantasma, tachado dibujado, contadores animados y ajuste automático a la zona segura. Úsalo para animar texto en pantalla, destacar cifras/palabras clave, diseñar el «peso» tipográfico de una escena o sincronizar texto con efectos de sonido.
---

# kinetic-typography — texto que actúa

Librería `K` (`scripts/kinetic.js`) sobre el motor `Studio`. El texto **es** el recurso visual principal de los
vídeos de la serie: no se «pone» un párrafo, se *compone* un lockup con escalas y entradas distintas.

## Idea central: el lockup con jerarquía
```js
K.lockup(scene, {
  box: {x:60, y:430, w:840, h:840}, align: 'center', valign: 'center', maxU: 130,
  lines: [
    { t: 'LO DESCUBRIÓ',   size: 'm',   anim: 'slam' },                         // contexto, pequeño
    { t: 'SIN BUSCARLO…',   size: 'xxl', anim: 'letters', color: 'accent', at: 0.7, stagger: 0.045 }, // el dato, enorme
    { t: 'Y NO SABÍA QUÉ ERA.', size: 'm', anim: 'scan', at: 2.2 },
  ],
});
```
- **Tamaños** (múltiplos de una unidad `u` que se ajusta sola a la caja): `xs .42 · s .56 · m .74 · l 1 · xl 1.42 · xxl 2.05` (o un número, p. ej. `3.3`).
- **Regla de oro**: 2–3 niveles de escala por escena (dato grande + contexto pequeño). Un solo tamaño = párrafo = diapositiva.
- **Auto-ajuste**: reduce `u` hasta que todo cabe (sin cortes ni desbordes). Si aun así no cabe, escribe un aviso en `__studioWarnings`.
- Todos los `at` son segundos relativos al inicio de la escena (en el lockup: relativos al propio lockup).

## Animaciones por línea (`anim`)
| anim | Carácter | Úsalo para |
|---|---|---|
| `slam` | Palabra a palabra con golpe (escala 1,9→1, desenfoque, aberración cromática), registra cue `hit` y golpe de cámara | afirmaciones, datos |
| `letters` | Letras que caen desde arriba con rotación y destello final | la palabra clave de la escena |
| `scan` | Barra de luz que revela la línea de izquierda a derecha | frases de transición, «Y NO SABÍA…» |
| `glitch` | Letras que parpadean y se desplazan hasta estabilizarse | lo roto, lo desconocido |
| `ghost` | Entra con golpe y se vuelve contorno fantasma (`ghostAt`) | «invisible», «desaparece» |
| `maskup` | Cada palabra sube desde una máscara | texto de apoyo largo, calma |
| `rise` / `fade` | Subida suave / fundido | contexto, citas |

Otras opciones por línea: `color` (`accent|text|dim|#hex`), `emphasis: ['CARTÓN NEGRO']` (resalta frases), `stagger`, `next`, `hitEach`, `from` (escala inicial), `dur`, `font`, `weight`, `tracking`, `lh`.

## Otras funciones
- `K.strike(word, {at, rot, thickness, top})` — tachado dibujado sobre una palabra (`lk.rows[i].words[j]`).
- `K.counter(scene, {from, to, at, dur, decimals, format, suffix})` — cifra que sube con desenfoque y «ticks».
- `K.block(scene, {text, …})` — párrafo por palabras con auto-ajuste (para texto largo sin jerarquía).
- `K.caption`, `K.quoteMarks`, `K.thump(scene, t, amp)`, `K.measure(scene, fn)`.
- Devuelve `{el, rows, start, end, unit, words}`; `rows[i].start/end` (tiempo absoluto) sirven para **sincronizar** otros efectos (p. ej. el ECG se vuelve plano cuando termina «MUERTE»).

## Reglas de calidad
1. Titulares ≥ 84 px, cuerpo ≥ 44 px; caja siempre dentro de la **zona segura** (xray: x 60–900, y 200–1500). Margen interior de 22 px si la cámara se mueve.
2. **Texto EXACTO**: cuando el guion es literal no se cambia ni una palabra; las `lines` deben reproducirlo (`make-video.cjs` lo valida).
3. Entradas con *golpe* sincronizado a un cue de sonido; palabras clave con acento (cian) y brillo.
4. Máx. ≈ 3,5 palabras/s; si no, alargar escena o acortar (nunca acelerar la lectura).
5. Cada línea entra con una animación **distinta de la anterior** cuando cumpla distinto papel (evita el ritmo monótono).

## Tema rojo (referencia documental)
`themes.json → documentary-red` define la tipografía de la referencia (Oswald 700 en mayúsculas condensadas, Courier Prime para etiquetas) y la paleta rojo `#CD0719` / negro / blanco. El motor tipográfico ya funciona con ese tema; **las escenas con tarjetas de foto, sellos, siluetas y mapas de ese estilo aún no están construidas** (ver `motion-graphics`).

## Integración
Se apoya en `Studio` (`professional-video-editing`), lee colores/fuentes/zona segura del tema (`visual-consistency`) y registra cues (`hit`, `accent`, `scanbeep`, `tick`, `slash`) que consume `cinematic-sound-design`.
