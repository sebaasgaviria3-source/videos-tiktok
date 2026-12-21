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
4. Música a volumen **bajo** (la información va en pantalla). La voz solo existe si el guion la pide y se **aporta** (TTS no instalado aquí): ver «Locución» abajo.
5. Cola/riser en el último segundo que desemboca en el golpe del primer fotograma (bucle audible).

## Locución (`voiceover.py` + `mix.py --voice`)
Se aporta una grabación de IA de una sola toma (mp3/wav) y se **ajusta al vídeo sin tocar las imágenes**:
1. `ffmpeg -af silencedetect=noise=-40dB:d=0.15` → lista de pausas = frases. Si el nº de tramos coincide con el de frases del guion, se asocian por orden (no se transcribe: **verificar escuchando**). Comprobación de cordura: sílabas/segundo (≈5–6 de media).
2. `<producción>/voz.json`: por frase `src [a,b]` (cortes DENTRO de silencios), `at` (segundo del vídeo) y `tempo` (atempo, conserva el tono; **0,92–1,10**). Colocar cada frase sobre su golpe visual (`cues.json`: el `hit` de la palabra) y dejar la frase final ≥ 0,25 s antes del último fotograma (bucle).
3. En `scenes.json`: `audio.voiceover = {plan, gain, duckMusic, duckSfx, credit}`; `make-video.cjs` ejecuta `voiceover.py` → `voz_timeline.wav` y `mix.py --voice … --voice-spans …`: la música baja `duckMusic` dB y los efectos `duckSfx` dB mientras se habla (entra 80 ms antes, sale 300 ms después). Referencia: voz ≈ +13 dB sobre la música y ≈ +8 dB sobre los efectos (informe `balance_durante_la_voz`).
4. Si la voz no cabe en una escena, se avisa en vez de recortar texto: se acelera ≤ 10 %, se adelanta la frase unas décimas (corte en J) o se propone alargar la escena.
Créditos: indicar en `credits.txt` que la voz es sintética (y avisar de que su licencia/etiquetado de contenido con IA dependen del servicio y de la plataforma).

## Verificación (lo que SÍ se puede medir)
`ffmpeg -af ebur128=peak=true` (LUFS, LRA, pico), `silencedetect`, nivel RMS por tramos, comprobación de duración exacta y de que cada cue se mezcló. **No puedo escuchar el audio**: la valoración tímbrica (si «suena bien») la debe hacer una persona; el informe lo dice claramente.

## Integración
Los cues los emiten `kinetic-typography` (`hit`, `accent`, `scanbeep`, `tick`, `slash`), `motion-graphics` (`zap`, `buzz`, `scan`, `static`, `beep`, `flatline`, `ping`, `whoosh`) y `professional-video-editing` (`whoosh-short` en cada transición, `riser`/`zap` del bucle). Parámetros de nivel por plataforma: `social-media-video`.
