// Sitio de lanzamiento en tierra firme (queja del 10-11: «la plataforma está medio puesta sobre el mar»). Máscara de
// agua real: public/data/oceano.geojson (Natural Earth 10 m, océano en celdas de 5°; precisión ~0,001° ≈ 110 m). La
// plataforma tipo Starbase (soporte orbital, torre de ~146 m, granja de tanques y explanada) ocupa unos 500 × 300 m
// (SpaceX, FAA PEA 2022): radio de huella HUELLA_KM; con el margen a la costa MARGEN_KM, el centro debe quedar a
// ≥ HUELLA_KM + MARGEN_KM del agua. Un sitio hipotético que no cumple se mueve al punto más cercano que sí cumple.
// Sin DEM: la pendiente no se mira aquí (pendiente baja: pendiente; ver el informe).
import {readFileSync} from 'node:fs';

export const HUELLA_KM = 0.25;
export const MARGEN_KM = 0.3;
const RUTA = new URL('../public/data/oceano.geojson', import.meta.url);
let anillos = null;
const cargar = () => {
  if (anillos) return anillos;
  anillos = [];
  for (const f of JSON.parse(readFileSync(RUTA, 'utf8')).features) {
    const g = f.geometry;
    const polis = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const pol of polis) {
      const caja = (a) => a.reduce((c, [x, y]) => [Math.min(c[0], x), Math.min(c[1], y), Math.max(c[2], x), Math.max(c[3], y)], [180, 90, -180, -90]);
      anillos.push({exterior: pol[0], huecos: pol.slice(1), caja: caja(pol[0]), cajasH: pol.slice(1).map(caja)});
    }
  }
  return anillos;
};
const dentro = (x, y, a) => {
  let d = false;
  for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
    const [xi, yi] = a[i];
    const [xj, yj] = a[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
};
const enCaja = (x, y, c, m = 0) => x >= c[0] - m && x <= c[2] + m && y >= c[1] - m && y <= c[3] + m;
/** ¿[lon, lat] cae en el mar (océano o mar abierto de Natural Earth)? */
export const enAgua = ([x, y]) => cargar().some((p) => enCaja(x, y, p.caja) && dentro(x, y, p.exterior) &&
  !p.huecos.some((h, i) => enCaja(x, y, p.cajasH[i]) && dentro(x, y, h)));
// Bordes de celda de 5° del archivo: no son costa.
const deCelda = (a, b) => (a[0] === b[0] && a[0] % 5 === 0) || (a[1] === b[1] && a[1] % 5 === 0);
/** Distancia (km) de [lon, lat] a la costa; 0 si está en el agua. Busca hasta `radioKm`. */
export const distanciaCostaKm = (p, radioKm = 60) => {
  if (enAgua(p)) return 0;
  const [x, y] = p;
  const kx = 111.32 * Math.cos((y * Math.PI) / 180);
  const ky = 110.57;
  const m = radioKm / ky;
  let mejor = radioKm;
  const seg = (a, b) => {
    if (deCelda(a, b)) return;
    const ax = (a[0] - x) * kx; const ay = (a[1] - y) * ky;
    const bx = (b[0] - x) * kx; const by = (b[1] - y) * ky;
    const dx = bx - ax; const dy = by - ay;
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    mejor = Math.min(mejor, Math.hypot(ax + dx * t, ay + dy * t));
  };
  for (const pol of cargar()) {
    if (!enCaja(x, y, pol.caja, m / Math.max(0.2, Math.cos((y * Math.PI) / 180)))) continue;
    for (const a of [pol.exterior, ...pol.huecos]) for (let i = 1; i < a.length; i++) seg(a[i - 1], a[i]);
  }
  return mejor;
};
/** ¿Cabe la plataforma entera en tierra con su margen? */
export const sitioEnTierra = (p, {huella = HUELLA_KM, margen = MARGEN_KM} = {}) => distanciaCostaKm(p) >= huella + margen;
/**
 * Lleva un sitio hipotético al punto más cercano donde la plataforma cabe en tierra con margen (anillos cada 0,25 km,
 * 48 direcciones, hasta 40 km). Devuelve {punto, movidoKm, ajustado}; si no encuentra sitio, el original y ajustado false.
 */
export const ajustarSitio = (p, opciones = {}) => {
  if (sitioEnTierra(p, opciones)) return {punto: p, movidoKm: 0, ajustado: false};
  const kx = 111.32 * Math.cos((p[1] * Math.PI) / 180);
  for (let r = 0.25; r <= 40; r += 0.25) {
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * 2 * Math.PI;
      const q = [+(p[0] + (r * Math.sin(a)) / kx).toFixed(5), +(p[1] + (r * Math.cos(a)) / 110.57).toFixed(5)];
      if (sitioEnTierra(q, opciones)) return {punto: q, movidoKm: r, ajustado: true};
    }
  }
  return {punto: p, movidoKm: 0, ajustado: false};
};
