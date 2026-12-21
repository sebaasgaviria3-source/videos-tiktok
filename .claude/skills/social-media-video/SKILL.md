---
name: social-media-video
description: Optimización y exportación de vídeo vertical para TikTok, Reels y Shorts: especificaciones (1080×1920, 30 fps, H.264+AAC, +faststart), zonas seguras de la interfaz, gancho y bucle, miniatura, descripción con hashtags, créditos de imágenes y control de calidad automático. Úsalo al preparar la entrega final de un vídeo, al verificar un MP4 o al redactar descripción/miniatura/créditos.
---

# social-media-video — entrega lista para publicar

## Especificación de salida (la aplica `make-video.cjs`)
| | |
|---|---|
| Resolución / fps | 1080×1920 (9:16) · 30 fps |
| Vídeo | H.264 High L4.2, yuv420p, **bt709 limitado**, CRF 17 (final) / 24 (borrador), GOP 2 s, `+faststart` |
| Audio | AAC-LC estéreo 44,1 kHz 192 kb/s · **−16 LUFS integrados, pico real ≤ −1,5 dBTP** |
| Duración | la de las escenas (sumadas); avisa si difiere de la pedida |
| Sin marcas ajenas | nada de logos de plataforma; solo la marca propia pequeña (abajo-izquierda) |

## Zonas seguras (TikTok/Reels/Shorts)
Texto dentro de **x 60–900, y 200–1500** (tema `xray`). Evitar el borde derecho (botones: like/comentar/compartir) y el tercio inferior (descripción, cuenta, música). La marca de cuenta va en abajo-izquierda por encargo del usuario aunque roce esa zona. `render.cjs --lint` lo verifica sobre el DOM real con la cámara en movimiento.

## Entregables (carpeta `entregables/`)
`<output>.mp4` · `thumbnail.png` (fotograma del giro) · `descripcion.txt` (1–2 líneas con palabras clave + hashtags) · `credits.txt` (autor/licencia/URL por imagen; **PENDIENTE** si falta, nunca inventado) · `qc-report.json` · `qc/contact_sheet.jpg` (+ 8 fotogramas) · `avisos.txt` (discrepancias que el usuario debe conocer).

## Comandos
```bash
node studio/make-video.cjs studio/productions/<x>/scenes.json               # final (falla si falta una imagen)
node studio/make-video.cjs ... --preview --allow-missing-images             # borrador
python3 -I .claude/skills/social-media-video/scripts/qc.py video.mp4 --duration 48 --loop --frames-dir qc/   # solo QC
```
`qc.py` comprueba: códec/perfil/pix_fmt, resolución, fps, duración, bt709, bitrate, AAC, sincronía A/V, **+faststart**, LUFS y pico real, silencios, fotogramas negros, imagen congelada y **costura del bucle** (último ↔ primer fotograma). Sale con código 1 si hay algún FAIL.

## Reglas de contenido
1. **Gancho** en 1,5 s; el texto legible sin sonido (muchos ven en silencio).
2. **Bucle**: último fotograma desemboca en el primero (destello cian en ambos) y el audio hace riser→golpe.
3. Descripción en español natural, con palabra clave al principio + 5 hashtags relevantes; no clickbait falso.
4. Créditos y licencias de TODO lo usado; música/SFX propios (sintetizados) ⇒ sin Content ID.
5. Ver el resultado: revisar la hoja de contactos y ≥ 6–8 fotogramas, y reproducir en pantalla de móvil real antes de subir (no verificable aquí).

## Integración
`professional-video-editing` (render) → `cinematic-sound-design` (mezcla) → esta skill (mux, QC, entregables). Las decisiones de ritmo vienen de `documentary-storytelling`; la identidad de `visual-consistency`.
