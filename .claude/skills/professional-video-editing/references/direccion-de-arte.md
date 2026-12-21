# Dirección de arte: cómo NO parecer una presentación

Prueba de fracaso: si al ver 8 fotogramas distintos la escena «es la misma caja con otro texto», está mal.

1. **Jerarquía**: en cada escena un elemento domina (xxl, acento) y otro da contexto (m/s). Nunca un párrafo uniforme.
2. **Composición propia por escena**: decorado distinto (rayos, suelo en perspectiva, tubo, estática, ECG, abanico de fotos…).
3. **Profundidad**: 3 capas (`far/mid/near`) con paralaje; el texto casi no sigue a la cámara (`near ≤ 0.2`) para no salir de la zona segura.
4. **Cámara viva**: travelling, empujes, plano holandés, golpes de cámara (`impulse`) en los *hits*, respiración en mano (drift).
5. **Un momento estrella por escena** (giro, destello, ráfaga, corte de señal) sincronizado con un efecto de sonido.
6. **Easing con personalidad**: `outBack/outExpo/hit`, desenfoque de entrada, aberración cromática; nada lineal.
7. **Transiciones con motivo** y distintas entre contiguas: `scan` (fluoroscopio), `lights` (apagón), `whip` (giro de cámara),
   `flash` (revelación), `xwipe` (la X), `glitch` (señal rota), `zoom` (atravesar). Duración 0,2 s.
8. **Elementos presentes durante la transición**: lo clave de la escena siguiente ya debe estar visible cuando entra (evita 0,15 s vacíos).
9. **Motion blur temporal** (`--shutter 2`) para golpes y latigazos.
10. **Sincronía**: gráficos y texto reaccionan a lo mismo (el texto brilla cuando la pantalla late; el ECG se aplana tras «MUERTE»).
11. **Revisión obligatoria**: tira de fotogramas cada 0,1 s en los giros, 6–8 stills repartidos y lint de zona segura.
