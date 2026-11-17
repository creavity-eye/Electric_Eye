# Juez de entrega · De Necoclí a la ISS · versión 5.mp4

**RECHAZADO**: 5 hallazgos altos (CONGELADO, DUPLICADOS, ESCALA, MAR, QUEMADO) · 5 medios

Crítico: 76 fotogramas a 1 fps · 5 planos · plano mediano 14.0 s (AI Telly ~4 s) · 3 hallazgos altos, 0 medios

## Entrega (MP4)

| Medida | Valor | Objetivo | Cumple |
|---|---|---|---|
| Códec | h264 (High) | h264 o hevc | sí |
| Píxel | yuvj420p | yuv420p | sí |
| Resolución | 1920×1080 | 1920×1080 | sí |
| Fotogramas/s | 30.00 | = 30 | sí |
| Duración | 76.00 s | 76 s ± 0,5 | sí |
| Bitrate de vídeo | 21.9 Mbps | ≥ 8 (YouTube) · máster 22 | sí |
| Audio | sin audio | pista de audio (fase 2: voz y música) | NO |
| Arranque rápido (faststart) | sí | moov al principio | sí |
| Tamaño | 208.0 MB | — | sí |
| Fotogramas repetidos | 23 % | ≤ 10 % | NO |
| Mayor congelado | 1.97 s | ≤ 1 s | NO |
| Fotogramas negros (en medio) | 0 | ≤ 6 | sí |

## Imagen frente a los referentes medidos (AI Telly · us-space-force, p25–p75)

| Registro · medida | Mediana | Referente | Cumple | Fotogramas |
|---|---|---|---|---|
| tierra · lum | 0.334 | 0.24–0.62 | sí | 43 |
| tierra · contraste | 0.517 | 0.38–0.75 | sí | 43 |
| tierra · rb | 1.210 | 0.68–1.94 | sí | 43 |
| tierra · sat | 0.259 | 0.14–0.49 | sí | 43 |
| espacio · lum | 0.147 | 0.09–0.22 | sí | 33 |
| espacio · contraste | 0.520 | 0.19–0.71 | sí | 33 |
| espacio · rb | 0.721 | 0.55–1.20 | sí | 33 |
| espacio · sat | 0.196 | 0.14–0.54 | sí | 33 |
| luces reventadas (lum > 0,97) | 0.3 % | ≤ 2 % | sí | 76 |

## Hallazgos

| t (s) | Gravedad | Tipo | Hallazgo |
|---|---|---|---|
| 0.0 | alta | DUPLICADOS | 23 % de fotogramas repetidos: render a menos fps estirado (se ve a saltos) |
| 10.0 | alta | MAR | bloque rectangular en el agua: borde recto de 15 % del cuadro con salto de luz 0.13 (costura de teselas de otro brillo) |
| 26.0 | alta | QUEMADO | relieve en rayas duras: paso-banda 0.087 > 0.085 (AI Telly ≤ 0,060; detalle denso ≤ 0,075): filtro de nitidez, no foto |
| 32.0 | alta | ESCALA | el sujeto cambia ×3.3 de área en 1.0 s sin corte (crece/encoge de golpe) |
| 56.0 | alta | CONGELADO | imagen congelada 2.0 s seguidos |
| 0.0 | media | AUDIO | sin pista de audio: AI Telly y US Space Force llevan música y efectos en todo el vídeo |
| 3.0 | media | PUEBLO-CREMA | mancha crema lisa del 1.5 % del cuadro en x 0.37–0.55, y 0.58–0.76: un casco real tiene tejados, calles, patios con árboles y sombras (execution/medir_pueblo.py) |
| 5.0 | media | PUEBLO-CREMA | mancha crema lisa del 1.5 % del cuadro en x 0.43–0.57, y 0.58–0.82: un casco real tiene tejados, calles, patios con árboles y sombras (execution/medir_pueblo.py) |
| 6.0 | media | PUEBLO-CREMA | mancha crema lisa del 1.3 % del cuadro en x 0.45–0.57, y 0.70–0.94: un casco real tiene tejados, calles, patios con árboles y sombras (execution/medir_pueblo.py) |
| 62.0 | media | MAR-TRAMA | el agua repite un dibujo (trama 0.27; fotos reales y oleaje espectral ≤ 0,15) |

Hoja de fotogramas: `C:\Users\tante\AppData\Local\Temp\ee-revision-20261117-1129\revisiones\20261117-1129\juez\hoja.jpg` (rojo = alto, ámbar = medio); para mirar con Read: `C:\Users\tante\AppData\Local\Temp\ee-revision-20261117-1129\revisiones\20261117-1129\juez/mirar-NN.jpg` (9 por hoja).

Recuerda: un APROBADO del juez no basta (regla 10). Mira la hoja con Read contra el referente real.
