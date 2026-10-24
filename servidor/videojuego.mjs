// Cámara de estrategia del estilo «videojuego» en el servidor MCP (H fase 2, docs/ROADMAP.md): la misma regla que
// src/videojuego.ts (el editor y el chat), en JS para que node la cargue sin compilar. scripts/prueba-videojuego.mjs
// comprueba que las dos copias dan lo mismo.
export const INCLINACION_VIDEOJUEGO = 52;
export const INCLINACION_MIN_VIDEOJUEGO = 35;
export const RUMBO_VIDEOJUEGO = -20;

/** Tomas en planta (< 35°) → 52° en diagonal; las inclinadas o de seguimiento, intactas. Devuelve tomas nuevas. */
export const camaraEstrategia = (tomas) => tomas.map((k) => {
  if (k.seguir || (k.inclinacion ?? 0) >= INCLINACION_MIN_VIDEOJUEGO) return {...k};
  return {...k, inclinacion: INCLINACION_VIDEOJUEGO, rumbo: Math.abs(k.rumbo ?? 0) < 1 ? RUMBO_VIDEOJUEGO : k.rumbo};
});

/** Las tomas montadas para un proyecto: con el estilo videojuego pasan a la cámara de estrategia. */
export const tomasDeEstilo = (p, kfs) => (p.estilo === 'videojuego' ? camaraEstrategia(kfs) : kfs);
