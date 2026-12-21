---
name: documentary-storytelling
description: Narrativa y guion para vídeos documentales cortos y virales: analizar el tema y el material, escribir gancho/giro/cierre, dividir en escenas con tiempos, calcular ritmo de lectura, decidir plantilla y transición por escena y verificar datos sin inventar. Úsalo ANTES de producir cualquier vídeo, al recibir un guion literal, o cuando haya que acortar/reordenar un texto para que quepa en el tiempo.
---

# documentary-storytelling — del tema al storyboard

Un vídeo corto funciona por **estructura**, no por efectos. Esta skill fija el guion y el ritmo antes de tocar código.

## Método (pasos 1–3 de los 8 del proyecto)
1. **Analizar** tema, público y material disponible (imágenes libres, datos verificables). Qué es seguro, qué es leyenda.
2. **Estructura** para 15–50 s: **Gancho** (0–3 s: una promesa o contradicción) → **Contexto** (quién/dónde/cuándo) → **Complicación** → **GIRO** (el momento «¡ah!», con destello) → **Consecuencia/dato** → **Cierre con pregunta o bucle**.
3. **Escenas**: una idea por escena, 3–7 s. Para cada una decide: `template`, `lines` (jerarquía de tamaños: dato grande + contexto), imagen/visual, `transition` (distinta de la anterior), cues de sonido.
4. **Ritmo de lectura**: ≤ 3,5 palabras/s (≈ 2 pal/s es cómodo). Un texto en pantalla se lee una vez y debe quedarse ≥ 1 s tras terminar de entrar.
5. **Datos**: no inventar ni «mejorar». Si el guion dice algo dudoso o imposible de verificar, se mantiene el texto pedido y se **avisa** (p. ej. «SE CUENTA QUE…» ya marca la anécdota). Si dos cifras no cuadran, se avisa en lugar de rellenar.

## Herramienta
```bash
node .claude/skills/documentary-storytelling/scripts/storyboard.cjs studio/productions/<x>/scenes.json
node .claude/skills/documentary-storytelling/scripts/storyboard.cjs --init "FRASE 1" "FRASE 2" "FRASE 3" --duration 15 --out scenes.json
```
Imprime la tabla de escenas (duración, palabras, pal/s, plantilla, transición, tamaños) y avisa de: lectura demasiado rápida, gancho largo, un único tamaño de letra, **plantillas o transiciones repetidas en escenas seguidas** (señal de «diapositivas»), bucle desactivado y diferencia con la duración pedida.

## Formato de `scenes.json` (resumen; ejemplo completo en `studio/productions/rayos-x/`)
```json
{ "meta": {"title","theme":"xray","account","fps":30,"width":1080,"height":1920,"loop":true,"output":"rayos_x","targetDuration":46,"thumbnail":{"scene":"giro","at":3.6},"description":"…","hashtags":[…]},
  "audio": {"music":{"preset":"xray-pulse","bpm":120,"gain":-19},"sfx":true,"voiceover":null,"targetLUFS":-16,"truePeak":-1.5},
  "images": {"clave":{"file","title","source_url","author","license","license_url","status"}},
  "scenes": [{"id","duration","template","transition":{"type","dur"},"text":"TEXTO EXACTO","lines":[{"t","size","anim","color","at","zone"}],"image","visual","flash"}] }
```
`text` es lo que debe leerse; `lines` lo parte en niveles. Si `lines` no reproduce `text` palabra por palabra, `make-video.cjs` aborta.

## Criterios de calidad
- Gancho en la primera escena (≤ 4 s, ≤ 12 palabras) y **giro** claramente marcado (destello + golpe + sonido).
- Variedad: cada escena tiene plantilla propia y la transición es distinta de la contigua.
- Cierre que invite al bucle o a comentar (pregunta), y último fotograma que enlace con el primero.
- Todas las afirmaciones del guion son rastreables; las anécdotas se marcan como tales.
- Se comunica cualquier discrepancia de duración o ritmo (p. ej. 48 s de escenas vs. 46 s pedidos) en vez de ocultarla.

## Integración
Entrega el `scenes.json` validado a `professional-video-editing` (render) y `kinetic-typography`/`motion-graphics` (animación); la banda sonora se diseña desde los giros en `cinematic-sound-design`; las normas de plataforma salen de `social-media-video`.
