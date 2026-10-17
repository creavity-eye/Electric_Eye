// Comprueba que MapLibre puede triangular bien las capas de polígonos del atlas, sin abrir un navegador.
//
// Reproduce la misma tubería que una fuente geojson de MapLibre: geojson-vt corta en teselas (con la tolerancia de
// simplificación de la fuente), cada rasgo se separa en polígonos con el criterio de classifyRings (máx. 500 anillos) y
// se triangula con earcut. Si earcut falla (anillos que se cruzan tras simplificar y redondear a la tesela), el área
// triangulada no coincide con la del polígono y en pantalla salen caras planas de aristas rectas: así se veía un
// triángulo de mar claro sobre Brasil a zoom 2. Se mide solo dentro del cuadro visible de cada tesela.
//
// Uso: node --max-old-space-size=4000 scripts/comprobar-teselas.mjs [archivo.geojson:tolerancia ...] [--zmax=5] [-v]
//   Sin archivos, comprueba las capas de mar y de áreas del atlas. Sale con 1 si alguna tesela pasa del umbral.
import {GeoJSONVT} from '@maplibre/geojson-vt';
import earcut from 'earcut';
import {readFileSync} from 'node:fs';

const raiz = new URL('../public/data/', import.meta.url).pathname;
// Tolerancias como en src/estilos.ts y src/tematicas.ts.
const POR_DEFECTO = ['oceano.geojson:0.1', 'terrazas.geojson:0.3', 'batimetria.geojson:0.1', 'paises.geojson:0.1', 'lagos.geojson:0.375',
  ...['temperatura', 'precipitacion', 'bosques', 'cultivos', 'densidad-zonas', 'manglares', 'regiones-fisicas', 'disputados']
    .map((t) => `tematicas/${t}.geojson:0.3`),
  // Países que se resaltan (src/capas.ts, 1:50m) y mapas de época (src/epocas.ts).
  'paises-50m.geojson:0.375', ...[1914, 1920, 1938, 1945, 1956, 1960, 1994].map((a) => `historico/mundo_${a}.geojson:0.2`)];
const args = process.argv.slice(2);
const ZMAX = Number(args.find((a) => a.startsWith('--zmax='))?.slice(7) ?? 5);
const VERBOSO = args.includes('-v');
const UMBRAL = 0.0005; // fracción de la tesela mal pintada (0,05 % ≈ un cuadro de 11 × 11 px en una tesela de 512)
const capas = args.filter((a) => !a.startsWith('-'));

const E = 8192;
const area = (r) => {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] - r[i][0]) * (r[i][1] + r[j][1]);
  return s / 2;
};
// Sutherland–Hodgman contra el cuadro [0, E]²: con una ventana convexa, el área (con signo) del recorte es exacta.
const recortar = (anillo) => {
  let pts = anillo;
  for (const [eje, lim, dentroSi] of [[0, 0, 1], [0, E, -1], [1, 0, 1], [1, E, -1]]) {
    const sal = [];
    const dentro = (p) => (p[eje] - lim) * dentroSi >= 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const da = dentro(a), db = dentro(b);
      if (da) sal.push(a);
      if (da !== db) {
        const t = (lim - a[eje]) / (b[eje] - a[eje]);
        sal.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
    }
    pts = sal;
    if (!pts.length) break;
  }
  return pts;
};

let malas = 0;
for (const capa of capas.length ? capas : POR_DEFECTO) {
  const [archivo, tol = '0.375'] = capa.split(':');
  const ruta = archivo.startsWith('/') || archivo.startsWith('.') ? archivo : raiz + archivo;
  const idx = new GeoJSONVT(JSON.parse(readFileSync(ruta, 'utf8')), {maxZoom: 18, tolerance: Number(tol) * 16, extent: E,
    buffer: 128 * 16, indexMaxZoom: 5, indexMaxPoints: 100000});
  let n = 0, peor = 0, donde = '';
  for (let z = 0; z <= ZMAX; z++) for (let x = 0; x < 2 ** z; x++) for (let y = 0; y < 2 ** z; y++) {
    const t = idx.getTile(z, x, y);
    if (!t) continue;
    let mal = 0;
    for (const f of t.features) {
      if (f.type !== 3) continue;
      const polys = [];
      let ccw;
      for (const r of f.geometry) {
        const a = area(r);
        if (a === 0) continue;
        ccw ??= a < 0;
        if (ccw === a < 0) polys.push([r]);
        else polys[polys.length - 1]?.push(r);
      }
      for (const p of polys) {
        if (p.length > 500) {
          const [o, ...h] = p;
          h.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
          p.splice(0, p.length, o, ...h.slice(0, 499));
        }
        const plano = [], agujeros = [];
        for (const r of p) {
          if (plano.length) agujeros.push(plano.length / 2);
          for (const q of r) plano.push(q[0], q[1]);
        }
        const tri = earcut(plano, agujeros, 2);
        let ta = 0;
        for (let i = 0; i < tri.length; i += 3) {
          ta += Math.abs(area(recortar([tri[i], tri[i + 1], tri[i + 2]].map((k) => [plano[2 * k], plano[2 * k + 1]]))));
        }
        let pa = Math.abs(area(recortar(p[0])));
        for (const h of p.slice(1)) pa -= Math.abs(area(recortar(h)));
        mal += Math.abs(ta - pa);
        if (VERBOSO && Math.abs(ta - pa) / (E * E) > UMBRAL / 4) {
          const q = f.tags ?? {};
          console.log(`    z${z}/${x}/${y} · ${q.nombre ?? q.es ?? q.id ?? q.iso ?? q.prof ?? q.categoria ?? JSON.stringify(q).slice(0, 60)}: ${p.length} anillos`);
        }
      }
    }
    const fr = mal / (E * E);
    if (fr > UMBRAL) {
      n++;
      if (VERBOSO) console.log(`  z${z}/${x}/${y}: ${(fr * 100).toFixed(2)} % mal pintado`);
    }
    if (fr > peor) [peor, donde] = [fr, `z${z}/${x}/${y}`];
  }
  malas += n;
  console.log(`${n ? 'FALLO' : 'ok   '} ${archivo} (tolerancia ${tol}): ${n} teselas sobre el umbral · peor ${(peor * 100).toFixed(3)} %${donde ? ' en ' + donde : ''}`);
}
console.log(malas ? `\n${malas} tesela(s) con triangulación mala` : '\nteselas bien trianguladas');
process.exit(malas ? 1 : 0);
