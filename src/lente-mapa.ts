// Acabado de lente 2D del mapa, aparte de src/lente-cine.ts para no arrastrar Three.js al compositor del mapa.
// ── Acabado de lente para el mapa (2D, todos los estilos) ─────────────────────────────────────────────────────────
// Lo pinta componerMapa (src/overlay.ts) sobre el fotograma del mapa ya compuesto. Graduado por estilo: los de foto
// (satélite, realista, hiperreal, noche…) llevan viñeta de objetivo y grano de película; los gráficos (atlas, minimal,
// calles, grabado, coberturas, videojuego) solo una viñeta de luz muy suave, sin grano ni viraje: luz y profundidad,
// nunca «filtro de foto» sobre un dibujo.
export type AcabadoMapa = {vineta: number; grano: number};
const GRAFICOS = new Set(['atlas', 'minimal', 'calles', 'grabado', 'coberturas', 'videojuego', 'geopolitico', 'hipsometrico']);
export const acabadoMapaDe = (estilo: string | undefined): AcabadoMapa =>
  !estilo || GRAFICOS.has(estilo) ? {vineta: 0.12, grano: 0} : estilo === 'noche' || estilo === 'luces' || estilo === 'noche-dramatica'
    ? {vineta: 0.24, grano: 0.014} : {vineta: 0.18, grano: 0.012};

let teselaGrano: HTMLCanvasElement | null = null;
/** Tesela de grano 256² fija (semilla determinista): gris medio ± ruido de media cero, para fundir en «overlay». */
const granoTesela = () => {
  if (teselaGrano) return teselaGrano;
  const c = (teselaGrano = document.createElement('canvas'));
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  const img = x.createImageData(256, 256);
  let s = 1234567;
  const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + ((r() + r() + r()) / 3 - 0.5) * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return c;
};

/** Viñeta de objetivo y grano de película sobre el mapa. `fotograma` desplaza el grano (determinista, distinto por cuadro). */
export const acabadoLenteMapa = (ctx: CanvasRenderingContext2D, w: number, h: number, a: AcabadoMapa, fotograma: number) => {
  ctx.save();
  if (a.vineta > 0) {
    const r = Math.hypot(w, h) / 2;
    const g = ctx.createRadialGradient(w / 2, h / 2, r * 0.45, w / 2, h / 2, r * 1.02);
    g.addColorStop(0, 'rgba(8,10,14,0)');
    g.addColorStop(1, `rgba(8,10,14,${a.vineta})`);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  if (a.grano > 0) {
    const t = granoTesela();
    const k = Math.max(1, Math.round(h / 1080)); // un grano ≈ 1 px a 1080p
    const ox = ((fotograma * 97) % 256), oy = ((fotograma * 61) % 256);
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = Math.min(1, a.grano * 4);
    ctx.imageSmoothingEnabled = false;
    for (let y = -oy * k; y < h; y += 256 * k) for (let x = -ox * k; x < w; x += 256 * k) ctx.drawImage(t, x, y, 256 * k, 256 * k);
  }
  ctx.restore();
};
