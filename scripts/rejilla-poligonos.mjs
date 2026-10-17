// Parte las capas de polígonos gigantes (el mar, sus terrazas, la batimetría) en celdas de una rejilla de 5°.
//
// Por qué: el mar era UN polígono del tamaño del mundo con miles de agujeros (los continentes y las islas). MapLibre
// corta cada fuente geojson en teselas (geojson-vt), simplifica cada anillo por su cuenta, redondea a la rejilla de la
// tesela y triangula con earcut. A zoom bajo (z1–z2, teselas de medio mundo) la simplificación hacía que la costa se
// cruzara consigo misma y que islas-agujero asomaran fuera de su costa; earcut entonces fallaba y pintaba caras planas de
// aristas rectas: un triángulo de mar claro encima de Brasil y del Atlántico ecuatorial a zoom 2 (z2/1/2: 12,7 % de la
// tesela mal pintado), y otras astillas en z1 y en las terrazas (hasta 38 %) y la batimetría (hasta 47 %).
// Con celdas de 5° cada polígono es pequeño, casi sin agujeros, y una tesela nunca triangula medio continente de una
// vez. Medido con scripts/comprobar-teselas.mjs (misma tubería que MapLibre): de 12,7 % a < 0,05 % en todas las teselas.
// Las celdas comparten borde exacto (se cortan por la misma recta), así que no quedan rendijas.
//
// Uso como módulo:  import {partirEnRejilla} from './rejilla-poligonos.mjs';
// Uso suelto:       node --max-old-space-size=6000 scripts/rejilla-poligonos.mjs public/data/batimetria.geojson
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import pc from 'polygon-clipping';

export const PASO = 5;
/** Límite de la proyección (Mercator): lo de fuera no se ve. Exportado para reconocer ese borde como corte. */
export const LIM = [-180, -85.06, 180, 85.06];

const caja = (p) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of p[0]) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
};
const rect = (x0, y0, x1, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];
const area = (a) => {
  let s = 0;
  for (let i = 0, j = a.length - 1; i < a.length; j = i++) s += (a[j][0] - a[i][0]) * (a[i][1] + a[j][1]);
  return s / 2;
};

/** Redondea a 3 decimales (~100 m), quita vértices repetidos y descarta anillos que se quedan sin área. */
const limpiar = (polys) => {
  const out = [];
  for (const pol of polys) {
    const anillos = [];
    for (let k = 0; k < pol.length; k++) {
      const a = [];
      for (const [x, y] of pol[k]) {
        const q = [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
        const u = a[a.length - 1];
        if (!u || u[0] !== q[0] || u[1] !== q[1]) a.push(q);
      }
      if (a.length > 1 && a[0][0] === a[a.length - 1][0] && a[0][1] === a[a.length - 1][1]) a.pop();
      if (a.length < 3 || Math.abs(area([...a, a[0]])) < 1e-7) {
        if (k === 0) break; // sin exterior no hay polígono
        continue;
      }
      a.push(a[0]);
      anillos.push(a);
    }
    if (anillos.length) out.push(anillos);
  }
  return out;
};

/**
 * Corta un MultiPolygon (coordenadas GeoJSON) en celdas de PASO grados. Divide por la mitad (alineada a la rejilla) de
 * forma recursiva: cada polígono solo se recorta si cruza la línea de corte, así que es rápido aun con el mar entero.
 */
export const partirEnRejilla = (mp, paso = PASO) => {
  const salida = [];
  const partir = (polys, [x0, y0, x1, y1]) => {
    if (!polys.length) return;
    const nx = Math.round((x1 - x0) / paso), ny = Math.round((y1 - y0) / paso);
    if (nx <= 1 && ny <= 1) {
      salida.push(...polys);
      return;
    }
    const porX = nx >= ny;
    const m = porX ? x0 + Math.floor(nx / 2) * paso : y0 + Math.floor(ny / 2) * paso;
    const a = porX ? [x0, y0, m, y1] : [x0, y0, x1, m];
    const b = porX ? [m, y0, x1, y1] : [x0, m, x1, y1];
    const pa = [], pb = [], cruzan = [];
    for (const p of polys) {
      const [bx0, by0, bx1, by1] = caja(p);
      const lo = porX ? bx0 : by0, hi = porX ? bx1 : by1;
      if (hi <= m) pa.push(p);
      else if (lo >= m) pb.push(p);
      else cruzan.push(p);
    }
    if (cruzan.length) {
      pa.push(...pc.intersection(cruzan, rect(...a)));
      pb.push(...pc.intersection(cruzan, rect(...b)));
    }
    partir(pa, a);
    partir(pb, b);
  };
  // La última fila no es múltiplo de 5° (±85,06): se toma la rejilla hasta ±90 y luego se recorta al límite.
  const recortado = pc.intersection(mp, rect(...LIM));
  partir(recortado, [-180, -90, 180, 90]);
  // El redondeo puede hacer que un anillo se toque o se cruce consigo mismo (o con un agujero) en algún vértice: se
  // repara cada polígono redondeado con una unión consigo mismo y se vuelve a redondear (los cortes nuevos son pocos).
  const reparado = [];
  for (const pol of limpiar(salida)) {
    try {
      reparado.push(...pc.union([pol]));
    } catch {
      reparado.push(pol);
    }
  }
  return limpiar(reparado);
};

/**
 * Parte en rejilla cada rasgo de un FeatureCollection de (Multi)Polygon. Conserva las propiedades y añade `rejilla` (el
 * paso en grados): quien dibuje el contorno (src/tematicas.ts) sabe así que los tramos sobre esas líneas son cortes de
 * celda y no borde de verdad.
 */
export const partirColeccion = (fc, paso = PASO) => ({
  type: 'FeatureCollection',
  features: fc.features.map((f) => {
    const g = f.geometry;
    const mp = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    return {type: 'Feature', properties: {...f.properties, rejilla: paso},
      geometry: {type: 'MultiPolygon', coordinates: partirEnRejilla(mp, paso)}};
  }),
});

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const ruta of process.argv.slice(2)) {
    const fc = JSON.parse(readFileSync(ruta, 'utf8'));
    console.time(ruta);
    writeFileSync(ruta, JSON.stringify(partirColeccion(fc)));
    console.timeEnd(ruta);
  }
}
