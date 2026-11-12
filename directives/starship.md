# Lanzamientos de Starship (regla dura del usuario, 10-11)
En TODO lanzamiento de Starship (plantillas, chat, viaje al espacio, cualquier historia) se ve:
1. Despegue y ascenso desde la plataforma (Starbase, Boca Chica, o el sitio de la historia marcado como hipotético).
2. **Separación en caliente** (hot staging) ~T+2:40.
3. **Regreso del Super Heavy (fase 1)**: giro y encendido de boostback, caída controlada, encendido de aterrizaje y
   **captura por los brazos («chopsticks») de la torre** en la plataforma de lanzamiento, ~T+6:50–7:00.
4. La nave sigue a su destino (órbita, ISS, Luna…), con sus rótulos ES/EN.
Fuentes: retransmisiones oficiales de SpaceX de los vuelos de prueba con captura (IFT-5, 13-10-2024, en adelante);
tiempos del vuelo 5 (NASASpaceFlight, Everyday Astronaut): MECO T+2:36, separación en caliente T+2:41, captura ~T+6:55.
Tiempos «~» = perfil típico; marcarlo en pantalla.
**Prueba**: todo plan con Starship debe contener las fases 2–3 con la torre en cuadro; si falta, la puerta falla.
**Montaje (crítica del 12-11, «Necoclí → ISS»)**: el encendido de aterrizaje y la captura van en UN plano que sigue al
propulsor y se acerca mientras se apaga el agrandamiento de lectura (torre y mesa entran por debajo, sin corte); cortes en
acción con giro de 25–75° y planos ≥ 2,5 s; el agrandamiento de lectura entra en escala logarítmica de altura (1,5–30 km),
nunca de golpe. Lo aplica el motor a todo plan (chat, editor, render: `ascensoVisible`, `regresoPropulsorVisible`).
Prueba: `scripts/prueba-escala-cohete.mjs` (mide el tamaño en pantalla fotograma a fotograma).
