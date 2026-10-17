# starship-mision · Starship: misión completa y profesional
Referencia del usuario: docs/img/piezas-basicas-starship-mapa-despues.jpg (encendido, despegue, ascenso, separación). Dijo: «esto tiene despegue, reingreso, debes tener más detalles… hacerlo más profesional». Problemas: nube como bola de algodón plana, columna de escape pobre, torre como palito, estela uniforme, sin fases tras la separación, sin escala.
Archivos: src/modelos-nuevos.ts (Starship, Super Heavy, torre), src/efectos-ataque.ts, src/capa-ataques.ts y el elemento de lanzamiento (grep starship/lanzamiento). Banco propio en scripts/starship-mision/.
Fases (animables, con tiempos configurables desde proyecto/chat, p. ej. {tipo:'lanzamiento', modelo:'starship', fases:[…], desde, hasta}):
1. Despegue: nube volumétrica de partículas con luz y sombra que se expande a ras de suelo; columna con núcleo blanco, llama naranja, diamantes de choque, resplandor; torre con brazos («chopsticks») reconocible.
2. Ascenso y Max-Q: estela de grosor variable que se ensancha y difumina; trayectoria que se curva al este sobre el golfo.
3. Separación en caliente: destello y anillo; el propulsor gira.
4. Regreso del propulsor: encendido de retorno y captura por los brazos (o amerizaje).
5. Nave a órbita con marcador de velocidad y altitud opcional.
6. Reingreso: plasma rosa/naranja en el escudo térmico, estela ionizada, nave de panza; a escala de mapa, franja luminosa sobre el Índico.
7. Final: «flip» y encendido de aterrizaje o amerizaje con salpicadura.
8. Escala de mapa: trayectoria y hitos (MECO, separación, SECO, reingreso, amerizaje); mantener los mínimos en píxeles existentes (planos de 120–700 km).
Documentar herramienta/regla en servidor/chat.mjs y servidor/mcp.mjs. Rendimiento: partículas instanciadas, texturas con semilla, sin EffectComposer. Imágenes docs/img/starship-mision-*.jpg: tira a escala de mapa con todas las fases y 3–4 primeros planos (despegue, separación, captura, reingreso).
