---
name: visual-consistency
description: Identidad visual única y verificable: temas (paleta, tipografías, zona segura, ritmo, texturas) definidos en un solo archivo, carga automática en el motor y reglas de coherencia entre vídeos de una serie. Úsalo para elegir/crear/modificar un tema, mantener la misma marca en todos los vídeos, cambiar colores o fuentes globalmente o comprobar que un vídeo respeta la identidad.
---

# visual-consistency — una sola fuente de verdad

`brand/themes.json` define cada tema; `brand/theme.js` (`Theme.load(nombre)`) inyecta `@font-face` y variables CSS
(`--bg --accent --accent-glow --flash-core --text --text-dim --line --shadow --font-display …`). Cada vídeo declara `meta.theme` en su `scenes.json`. Cambiar un valor en `themes.json` cambia **todos** los vídeos que lo usan.

## Temas incluidos
| Tema | Identidad | Estado |
|---|---|---|
| `xray` | Fondo `#0A0F1A`, cian eléctrico `#00E5FF`, blanco; Bebas Neue/Anton + Inter; estética de pantalla fluorescente/radiografía; zona segura x 60–900, y 200–1500 | **Completo**: 9 plantillas probadas y vídeo «Rayos X» |
| `documentary-red` | Referencia analizada: rojo `#CD0719` (alto `#E10A1E`, profundo `#8E0011`), negro `#0A0A0A`, blanco `#F2F2F2`; Oswald 700 en mayúsculas; Courier Prime para etiquetas | **Tokens y tipografía listos**; las plantillas de escena (tarjeta duotono, silueta, sello, mapa, ficha «Dato histórico», transición de franjas) **pendientes de construir** |

Análisis completo del vídeo de referencia (paleta muestreada, timings, recursos recurrentes, qué NO replicar) en `references/analisis-video-referencia.md`.

## Cómo crear un tema nuevo
1. Duplica un bloque de `themes.json`; define `palette`, `fonts`, `safe`, `type`, `motion`, `texture`.
2. Fuentes: solo con licencia abierta (OFL); copia el `.woff2` a `assets/fonts/` **y su licencia** a `assets/fonts/licenses/`; añádela a `fontFaces`.
3. Haz una plantilla de prueba y renderiza 3 stills; ajusta hasta que se vea de la serie.

## Reglas de coherencia (se verifican)
1. **Solo colores del tema** (+ `allowedExtra`): ningún tono suelto. Acento reservado para la palabra/dato importante (un acento por escena).
2. **Dos familias tipográficas** como máximo (display + cuerpo); titulares en mayúsculas condensadas.
3. **Zona segura** respetada: `node …/render.cjs --page studio/player/index.html --query "scenes=…" --lint` (en verde antes de renderizar).
4. **Marca**: pequeña abajo-izquierda, texto indicado por el usuario (`meta.account`), sin logos de plataforma ni de terceros. *Nunca* replicar la marca/cuenta de otro creador (la referencia tiene la suya: no se copia).
5. **Movimiento propio** de la serie: entradas con golpe, destello de acento en los giros, transiciones de 0,2 s, grano + escaneo sutiles.
6. Imágenes con tratamiento coherente (duotono cian) y créditos.

## Integración
Lo leen `kinetic-typography` (fuentes, tamaños), `motion-graphics` (paleta, fondos) y `professional-video-editing` (transición por defecto, fps, `Studio.lint`). `social-media-video` toma de aquí la zona segura.
