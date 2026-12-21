# Estudio audiovisual por código — vídeos verticales para TikTok/Reels/Shorts

Sistema reutilizable de **7 skills de Claude Code** + un motor que convierte un `scenes.json` en un MP4 terminado
(1080×1920, 30 fps, H.264+AAC) con tipografía cinética, gráficos animados, cámara, transiciones, sonido y control de calidad.

## Cómo activar y usar las skills
Están en `.claude/skills/<nombre>/SKILL.md`. Claude Code las carga automáticamente al abrir este repositorio:
- **Automático**: describe lo que quieres («monta un vídeo de 15 s sobre…», «revisa el ritmo del guion», «mezcla el audio») y Claude invoca la skill cuyo `description` encaja.
- **Explícito**: escribe `/professional-video-editing`, `/kinetic-typography`, `/motion-graphics`, `/documentary-storytelling`, `/cinematic-sound-design`, `/social-media-video` o `/visual-consistency`.

| Skill | Para qué |
|---|---|
| `documentary-storytelling` | guion, estructura gancho→giro→cierre, ritmo de lectura (`storyboard.cjs`) |
| `visual-consistency` | identidad (paleta, fuentes, zona segura) en `themes.json` |
| `kinetic-typography` | titulares con jerarquía de escala y animaciones de texto |
| `motion-graphics` | decorado, cámara y 9 plantillas de escena (tema `xray`) |
| `professional-video-editing` | motor determinista, render, lint de zona segura, motion blur |
| `cinematic-sound-design` | SFX y música sintetizados, mezcla sincronizada, −16 LUFS |
| `social-media-video` | exportación, miniatura, descripción, créditos, QC |

## Producir un vídeo
```bash
node .claude/skills/professional-video-editing/scripts/doctor.cjs          # 1. comprobar herramientas
node .claude/skills/documentary-storytelling/scripts/storyboard.cjs studio/productions/rayos-x/scenes.json   # 2. revisar guion
node studio/make-video.cjs studio/productions/rayos-x/scenes.json --preview   # 3. borrador (~7 min)
node studio/make-video.cjs studio/productions/rayos-x/scenes.json             # 4. final con motion blur (~13 min)
```
Entregables en `studio/productions/rayos-x/entregables/`: `rayos_x.mp4`, `thumbnail.png`, `descripcion.txt`, `credits.txt`, `qc-report.json`, `qc/`.

**Nueva producción**: copia `studio/productions/rayos-x/`, edita `scenes.json` (texto, líneas con tamaños, plantilla, transición, imágenes) y repite.
Para un estilo distinto crea un tema en `themes.json` y plantillas en `motion-graphics/scripts/`.

## Estado y límites (leer)
- ✔ Tema `xray` completo y probado con el vídeo «Rayos X». ✔ Texto, cámara, transiciones, audio sintetizado, QC y lint probados con render real.
- ✘ Tema `documentary-red` (referencia): **solo paleta/tipografía**; faltan sus plantillas (tarjeta de foto, silueta, sello, mapa animado, ficha de dato).
- ✔ Locución: se aporta una grabación de IA y `voiceover.py` + `mix.py --voice` la ajustan al vídeo (`studio/productions/rayos-x/voz.json`); no hay TTS instalado aquí. ✘ El audio solo se **mide**, no se escucha: revisa el sonido a oído antes de publicar.
- Las fotos de Pexels son **ilustrativas modernas**, no de época. Las imágenes históricas deben traer autor/licencia/URL (ver `credits.txt`).
- Esto corre en un contenedor en la nube, no en tu ordenador; el render es CPU (≈ 4 fps).
