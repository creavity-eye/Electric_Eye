// Hormigón de la explanada de la plataforma de Starship (crítico 11-11, PC t=31–33: «baldosas planas»). Pintado píxel a
// píxel, sin lienzo (se prueba en Node: scripts/prueba-pulido-starship.mjs). Referentes: fotos aéreas de Starbase y del
// LC-39A (LabPadre, NASASpaceflight, NASA): losa de paños de 5 m con juntas finas serradas, árido fino, manchas de agua del
// sistema de diluvio en lenguas desde la mesa, quemaduras de escape, rodadas de grúa y señalización amarilla y blanca.
// La textura cubre la losa de 150 m: 1 px = 150 / N m.
const h2 = (a: number, b: number) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const ruido = (u: number, v: number) => {
  const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, s = (t: number) => t * t * (3 - 2 * t);
  const a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1);
  return ((a * (1 - s(fu)) + b * s(fu)) * (1 - s(fv)) + (c * (1 - s(fu)) + d * s(fu)) * s(fv)) * 2 - 1;
};
const fbm = (u: number, v: number) => 0.55 * ruido(u, v) + 0.27 * ruido(u * 2.1 + 5, v * 2.1 - 3) + 0.13 * ruido(u * 4.3 - 7, v * 4.3 + 1) + 0.05 * ruido(u * 9 + 2, v * 9);
/** Lado de la losa (m) y de un paño (m). */
export const LADO_LOSA = 150;
const PANO = 5;

/** RGBA N×N del hormigón; (0,0) es la esquina noroeste de la losa, la mesa en el centro, la trinchera hacia −x. */
export const pintarHormigonPlataforma = (N = 1024) => {
  const out = new Uint8ClampedArray(N * N * 4);
  const m = LADO_LOSA / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) * m - LADO_LOSA / 2, y = LADO_LOSA / 2 - (j + 0.5) * m; // m desde la mesa
    const r = Math.hypot(x, y);
    // Base: hormigón gris cálido, tono propio por paño muy suave y árido fino a escala de píxel.
    const pi = Math.floor((x + LADO_LOSA / 2) / PANO), pj = Math.floor((y + LADO_LOSA / 2) / PANO);
    let v = 158 + (h2(pi, pj) - 0.5) * 9 + fbm(x / 22, y / 22) * 10 + (h2(i * 7 + 1, j * 13 + 2) - 0.5) * 14 + ruido(x / 0.6, y / 0.6) * 5;
    let cr = 1.03, cg = 1.0, cb = 0.93;
    // Juntas serradas: líneas finas (≈ 1,5 cm, oscuras y con borde de suciedad), no ranuras de baldosa.
    const fx = ((x + LADO_LOSA / 2) % PANO) / PANO, fy = ((y + LADO_LOSA / 2) % PANO) / PANO;
    const dj = Math.min(fx, 1 - fx, fy, 1 - fy) * PANO; // m a la junta
    if (dj < m * 0.6) v *= 0.84; else if (dj < 0.35) v *= 0.96 + 0.04 * (dj / 0.35);
    // Manchas de agua del diluvio: lenguas oscuras irregulares que salen de la mesa, más fuertes cerca.
    const ang = Math.atan2(y, x);
    const lengua = 0.5 + 0.5 * Math.sin(ang * 6 + fbm(r / 30, ang) * 3);
    const agua = Math.max(0, Math.min(1, (1 - r / (35 + 25 * lengua)) * 1.6 + fbm(x / 9 + 30, y / 9) * 0.6));
    v *= 1 - 0.28 * agua;
    // Charcos y manchas sueltas (agua estancada, aceite), con borde de cerco claro.
    const charco = fbm(x / 7 + 90, y / 7 - 40);
    const ch = Math.max(0, Math.min(1, (charco - 0.5) / 0.12)); // pocos charcos, de borde suave
    v *= 1 - 0.14 * ch;
    // Quemaduras: hollín y vidriado bajo la mesa y en la lengua hacia la trinchera (−x).
    const quema = Math.max(Math.exp(-((r / 17) ** 2)), x < 0 ? Math.exp(-((y / (8 + 0.12 * -x)) ** 2)) * Math.exp(x / 55) : 0);
    const qn = quema * (0.75 + 0.35 * fbm(x / 4, y / 4));
    v = v * (1 - 0.55 * Math.min(1, qn)); cr += 0.04 * qn; cb -= 0.05 * qn;
    // Rodadas de grúa: dos bandas paralelas de neumático en arco hacia el parque de depósitos (+x, −y).
    const ra = Math.hypot(x - 60, y + 10);
    for (const R of [42, 46.5]) if (Math.abs(ra - R) < 0.9 && x < 60) v *= 0.86 + 0.08 * ruido(ra * 3, x);
    // Señalización: anillo amarillo de exclusión con rayado a 24 m de la mesa, líneas amarillas de los caminos de
    // servicio y cuadro blanco de la zona de grúa con su número; pintura gastada (se come con el árido).
    let pint: [number, number, number] | null = null;
    const gasto = 0.55 + 0.45 * fbm(x / 1.3, y / 1.3);
    if (Math.abs(r - 24) < 0.35 || (Math.abs(r - 25.6) < 0.35)) pint = [214, 170, 38];
    else if (r > 24 && r < 25.6 && Math.floor((ang * 24) / Math.PI * 2 + (r - 24)) % 2 === 0) pint = [214, 170, 38];
    else if ((Math.abs(y - 62) < 0.3 || Math.abs(y - 58.5) < 0.3) && x > -60) pint = [220, 178, 44];
    else if (Math.abs(x + 64) < 0.3 && Math.abs(y) < 60) pint = [220, 178, 44];
    else if (x > 28 && x < 48 && y < -12 && y > -32 && (Math.abs(x - 28) < 0.25 || Math.abs(x - 48) < 0.25 || Math.abs(y + 12) < 0.25 || Math.abs(y + 32) < 0.25)) pint = [236, 236, 230];
    const o = (j * N + i) * 4;
    let R0 = v * cr, G0 = v * cg, B0 = v * cb;
    if (pint && gasto > 0.35) { const a = Math.min(1, (gasto - 0.35) * 2.2) * (1 - 0.7 * Math.min(1, qn)); R0 += (pint[0] * (v / 160) - R0) * a; G0 += (pint[1] * (v / 160) - G0) * a; B0 += (pint[2] * (v / 160) - B0) * a; }
    // Polvo de arena hacia los bordes.
    const borde = Math.max(0, (Math.max(Math.abs(x), Math.abs(y)) - 58) / 17);
    R0 += (176 - R0) * 0.35 * borde; G0 += (152 - G0) * 0.35 * borde; B0 += (114 - B0) * 0.35 * borde;
    out[o] = R0; out[o + 1] = G0; out[o + 2] = B0; out[o + 3] = 255;
  }
  return out;
};

/**
 * Chapa de los depósitos de propelente (GSE): blanco roto con anillos de soldadura cada ~2,4 m, chorretones de óxido y
 * suciedad que bajan desde las bocas y el polvo del sistema de agua en el tercio inferior. RGBA N×N (u = vuelta, v = alto).
 */
export const pintarChapaDeposito = (N = 256) => {
  const out = new Uint8ClampedArray(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N; // v = 0 arriba
    let c = 226 + (h2(i * 3, j * 5) - 0.5) * 8 + fbm(u * 6, v * 10) * 6;
    if (Math.abs(((v * 11) % 1) - 0.5) > 0.47) c *= 0.88; // costuras soldadas
    if (Math.abs(((u * 8) % 1) - 0.5) > 0.485) c *= 0.93; // costuras verticales
    const chorro = Math.max(0, ruido(u * 40, 0.5) - 0.35) * Math.min(1, v * 3) * (0.6 + 0.4 * fbm(u * 60, v * 4));
    const sucio = Math.max(0, (v - 0.6) / 0.4) * (0.5 + 0.5 * fbm(u * 12, v * 6));
    const o = (j * N + i) * 4;
    out[o] = c * (1 - 0.12 * sucio) - 18 * chorro; out[o + 1] = c * (1 - 0.15 * sucio) - 30 * chorro; out[o + 2] = c * (1 - 0.22 * sucio) - 42 * chorro; out[o + 3] = 255;
  }
  return out;
};
