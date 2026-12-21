# Estudio de producción audiovisual (vídeo corto vertical por código)

Proyecto con **7 skills** en `.claude/skills/` (se activan solas por su descripción o con `/nombre`):
`professional-video-editing` (motor/render) · `kinetic-typography` · `motion-graphics` · `documentary-storytelling` ·
`cinematic-sound-design` · `social-media-video` · `visual-consistency`.

## Metodología obligatoria (8 pasos, en este orden)
1. **Analizar** tema y material (y herramientas: `node .claude/skills/professional-video-editing/scripts/doctor.cjs`).
2. **Storyboard** (`documentary-storytelling`, `storyboard.cjs`). 3. **Escenas** con tiempos y plantilla/transición distintas.
4. **Animaciones por escena** (`kinetic-typography` + `motion-graphics`). 5. **Recursos visuales** libres con crédito.
6. **Sonido** (`cinematic-sound-design`). 7. **Producir/montar** (`node studio/make-video.cjs <scenes.json>`).
8. **Revisar y corregir**: mirar fotogramas y tiras de movimiento; si parece una presentación de diapositivas o una animación básica, **es un fallo: se mejora el sistema**, no se entrega.

## Reglas
- Responder y escribir textos de usuario en **español**.
- **No instalar herramientas sin consultar.** Se vendorizan solo *assets* (fuentes OFL, geodatos) con su licencia.
- **No inventar datos, textos ni créditos.** Si algo no cuadra (duración, cifras, licencias), se avisa. Guion literal = no se cambia una palabra.
- Imágenes solo libres/propias con autor+licencia+URL en `images` del `scenes.json`; si falta, «IMAGEN PENDIENTE» y el vídeo final no se exporta.
- Zona segura del texto (tema `xray`): x 60–900, y 200–1500; `render.cjs --lint` en verde. Sin logos de plataforma ni marcas de otros creadores.
- Valorar con honestidad lo no verificable (p. ej. **no se puede escuchar el audio**; solo medirlo).

## Comandos
```bash
node studio/make-video.cjs studio/productions/rayos-x/scenes.json             # vídeo final + entregables + QC
node studio/make-video.cjs studio/productions/rayos-x/scenes.json --preview   # borrador rápido
node .claude/skills/professional-video-editing/scripts/render.cjs --page studio/player/index.html \
     --query "scenes=studio/productions/rayos-x/scenes.json" --stills 2,10,19 --out-dir /tmp/stills
node .claude/skills/documentary-storytelling/scripts/storyboard.cjs studio/productions/rayos-x/scenes.json
```

## Estructura
`.claude/skills/*/SKILL.md` (instrucciones) y `scripts/` (código) · `studio/player/` (reproductor que lee `scenes.json`) ·
`studio/productions/<serie>/scenes.json` (+ `assets/`, `entregables/`) · `studio/assets/stock/` (fotos/vídeos Pexels aportados) ·
`visual-consistency/brand/themes.json` (identidad) · `visual-consistency/assets/fonts/` (OFL).
