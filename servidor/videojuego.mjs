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

// Órbita baja del choque (cámara de juego): copia de src/videojuego.ts (orbitaChoque, encuadreChoque); la prueba compara.
export const INCLINACION_CHOQUE = 68; // el editor y el render limitan a 68,3° (INCLINACION_MAXIMA, src/camara.ts)
export const orbitaChoque = (centro, zoom, t0, t1, rumbo0 = -30, grados = 60, pasos = 4, bajar = 0) =>
  Array.from({length: pasos + 1}, (_, k) => {
    const z = zoom + (0.4 * k) / pasos, rumbo = rumbo0 + (grados * k) / pasos;
    return {t: t0 + ((t1 - t0) * k) / pasos, centro: bajar ? correrCentro(centro, rumbo, bajar, z) : centro, zoom: z,
      rumbo, inclinacion: INCLINACION_CHOQUE, curva: 'lineal', vuelo: false};
  });
const correrCentro = ([lng, lat], rumbo, px, zoom) => {
  const x = (lng + 180) / 360, y = (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2;
  const d = px / (512 * 2 ** zoom) / Math.cos((INCLINACION_CHOQUE * Math.PI) / 180) * 0.5, a = (rumbo * Math.PI) / 180;
  const nx = x + Math.sin(a) * d, ny = y - Math.cos(a) * d;
  return [Math.round((nx * 360 - 180) * 1e5) / 1e5, Math.round(((Math.atan(Math.sinh(Math.PI * (1 - 2 * ny))) * 180) / Math.PI) * 1e5) / 1e5];
};
export const encuadreChoque = (puntos, ancho = 1920, alto = 1080, ocupa = 0.85, inclinacion = INCLINACION_CHOQUE, reservaArriba = 0.26) => {
  const merc = ([lng, lat]) => [(lng + 180) / 360, (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2];
  const ms = puntos.map(merc);
  const xs = ms.map((m) => m[0]), ys = ms.map((m) => m[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const radio = Math.max(1e-7, ...ms.map(([x, y]) => Math.hypot(x - cx, y - cy)));
  const H = 540, W = (H * ancho) / alto;
  const medioAlto = H / 2 / Math.max(0.3, 2 * Math.cos((inclinacion * Math.PI) / 180));
  // Reel 9:16: el sujeto se pinta en y = 760 de 1920 y arriba va el panel de cifras (hasta ~26 % del alto): lo que queda
  // por encima del centro no puede subir hasta el panel (con margen por la altura de las figuras y la perspectiva). Y
  // a lo ancho, más margen: el radio se mide entre centros de formación, no entre sus bordes.
  const vertical = ancho < alto;
  const arriba = vertical ? ((760 / 1920 - reservaArriba) * H) / (Math.cos((inclinacion * Math.PI) / 180) + 0.35) : Infinity;
  // Margen lateral ≥ 6 %: al radio entre centros se suma media unidad (70 px × escala del formato, src/multitud.ts).
  const mediaUnidad = 35 * (vertical ? 0.7 : 1);
  const px = Math.max(20, Math.min(ocupa * Math.min(0.94 * W / 2, medioAlto) - mediaUnidad, arriba - mediaUnidad));
  const zoom = Math.log2(px / (radio * 512)) - 0.4;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * cy))) * 180) / Math.PI;
  const r5 = (v) => Math.round(v * 1e5) / 1e5;
  return {bajar: vertical ? 70 : 0, centro: [r5(cx * 360 - 180), r5(lat)], zoom: Math.round(Math.min(16, Math.max(9.5, zoom)) * 100) / 100};
};
