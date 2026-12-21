---
name: cinematic-sound-design
description: Diseño sonoro para vídeos cortos: efectos sintetizados por código (golpes, zumbidos eléctricos, barridos, risers, pitidos de monitor), música original sin derechos con bucle, mezcla sincronizada por cues, ducking y normalización a −16 LUFS. Úsalo cuando haya que sonorizar un vídeo, crear o ajustar efectos/música, sincronizar sonido con animaciones o comprobar niveles y pico real.
---

# cinematic-sound-design — sonido sincronizado por construcción

Todo se **sintetiza con numpy** (sin muestras de terceros → sin licencias). Cada animación registra un *cue*
(`Studio.cue('hit', t, {gain})`) en el instante exacto; `render.cjs --cues` los vuelca a `cues.json` y `mix.py` los coloca. No hay sincronización manual.

## Flujo
```bash
python3 -I .claude/skills/cinematic-sound-design/scripts/sfx.py --preview /tmp/sfx          # .wav de cada efecto + picos
python3 -I .claude/skills/cinematic-sound-design/scripts/music.py --duration 48 --bpm 120 --out /tmp/music.wav
python3 -I .claude/skills/cinematic-sound-design/scripts/mix.py --cues cues.json --out audio.m4a   # mezcla final
```
(`studio/make-video.cjs` lo ejecuta todo.) `mix.py`: música a −20 dB con *ducking* de 3 dB bajo golpes fuertes, retirada en el último segundo (riser → bucle), `loudnorm` de dos pasadas a **−16 LUFS** y **pico real final ≤ −1,5 dBTP medido tras el AAC** (si el códec lo supera, repite con objetivo más bajo).

## Catálogo de efectos (`sfx.py`)
`hit` golpe grave con transitorio · `accent` ping agudo · `zap` descarga eléctrica · `buzz` zumbido 50 Hz con parpadeo (pantalla encendida) · `whoosh` / `whoosh-short` barridos · `riser` subida de tensión · `tick` clic · `ping` sonar · `scan` tono que barre · `scanbeep` doble pitido · `slash` trazo · `static` estática · `beep` / `flatline` monitor cardíaco.
Añadir uno nuevo: función `f(dur, seed) -> (N,2) float32` + entrada en `BANK`; emítelo con `Studio.cue('nombre', t, {gain: -12})`.

## Música (`music.py`, preset `xray-pulse`)
120 bpm, la menor, progresión Am·F·C·G·Dm·E(7) (8 s por acorde → 48 s exactos, el E resuelve a Am al repetir ⇒ **bucle sin costura**). Capas con automatización siguiendo el guion: pad, arpegio de campanas (más denso hacia el final), bajo con «sidechain», hi-hat, bombo de latido (se retira en la escena emocional). Cambia `--duration`/`--bpm`/`--seed`; para otro carácter crea otro preset.

## Reglas de diseño
1. **Cada golpe visual tiene golpe sonoro** (palabra grande, sello, destello, giro). El giro es el pico de energía del vídeo.
2. **Silencio con intención**: bajar música antes del giro o en la escena emocional (ver `pulse`: el bombo se retira).
3. Efectos 2–3 niveles de ganancia (palabra pequeña −14 dB, grande −10…−5, giro −8) para jerarquía auditiva.
4. Música a volumen **bajo** (la información va en pantalla). Sin voz salvo que el guion la pida (TTS no disponible sin red: `edge-tts` no está instalado).
5. Cola/riser en el último segundo que desemboca en el golpe del primer fotograma (bucle audible).

## Verificación (lo que SÍ se puede medir)
`ffmpeg -af ebur128=peak=true` (LUFS, LRA, pico), `silencedetect`, nivel RMS por tramos, comprobación de duración exacta y de que cada cue se mezcló. **No puedo escuchar el audio**: la valoración tímbrica (si «suena bien») la debe hacer una persona; el informe lo dice claramente.

## Integración
Los cues los emiten `kinetic-typography` (`hit`, `accent`, `scanbeep`, `tick`, `slash`), `motion-graphics` (`zap`, `buzz`, `scan`, `static`, `beep`, `flatline`, `ping`, `whoosh`) y `professional-video-editing` (`whoosh-short` en cada transición, `riser`/`zap` del bucle). Parámetros de nivel por plataforma: `social-media-video`.
