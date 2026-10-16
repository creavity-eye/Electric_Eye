// Teselas vectoriales SINTÉTICAS con el esquema OpenMapTiles (el de OpenFreeMap), para probar el plano de ciudad
// (src/ciudad2d.ts) en un servidor sin acceso a OpenFreeMap ni a OSM.
//
// No son datos reales: es una ciudad inventada sobre el centro de París (para que los hitos del catálogo caigan en su
// sitio), con un río que sigue a grandes rasgos el Sena, cuadrícula de calles con jerarquía (servicio, menor,
// secundaria, principal, autopista de circunvalación con un tramo en túnel), puentes en los puntos del catálogo, vías de
// tren con un puente, parques, bosque, usos del suelo, edificios en las manzanas, nombres de calles, barrios y POI.
// Campos y clases como en https://github.com/openmaptiles/openmaptiles/tree/master/layers (class, subclass, brunnel,
// name, name:latin, name_en, rank, render_height…).
//
// teselaSintetica(z, x, y) → Uint8Array (MVT, extent 4096), y TILEJSON_SINTETICO para la fuente.
import {PbfWriter} from 'pbf';

// ── Geometría local (metros alrededor del centro) ─────────────────────────────────────────────────────────────────
const C0 = [2.3400, 48.8580];
const M_LAT = 111320;
const M_LON = 111320 * Math.cos((C0[1] * Math.PI) / 180);
const aLL = ([x, y]) => [C0[0] + x / M_LON, C0[1] + y / M_LAT];
const aM = ([lon, lat]) => [(lon - C0[0]) * M_LON, (lat - C0[1]) * M_LAT];

// Generador con semilla fija (mismas teselas en cada ejecución).
let semilla = 20261016;
const azar = () => ((semilla = (semilla * 1664525 + 1013904223) >>> 0) / 4294967296);

// Río: polilínea suave por puntos que siguen a grandes rasgos el Sena en París (Bir-Hakeim, Alejandro III, Pont Neuf…).
const RIO_LL = [[2.2250, 48.8250], [2.2420, 48.8380], [2.2620, 48.8480], [2.2800, 48.8530], [2.2875, 48.8556], [2.2990, 48.8615],
  [2.3136, 48.8638], [2.3300, 48.8608], [2.3413, 48.8571], [2.3499, 48.8530], [2.3600, 48.8490], [2.3700, 48.8450], [2.3850, 48.8360],
  [2.4050, 48.8250], [2.4250, 48.8170]];
const suavizar = (pts, n = 6) => {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 +
        (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  out.push(pts.at(-1));
  return out;
};
const RIO = suavizar(RIO_LL.map(aM), 8);
const ANCHO_RIO = 150; // m (el Sena en París: 100–200 m)
/** Distancia de un punto (m) a una polilínea (m). */
const distLinea = (p, l) => {
  let d = Infinity;
  for (let i = 0; i < l.length - 1; i++) {
    const [a, b] = [l[i], l[i + 1]];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return d;
};
const enRio = (p, margen = 0) => distLinea(p, RIO) < ANCHO_RIO / 2 + margen;
/** Polígono de la franja del río (desplazando la línea a cada lado). */
const franja = (l, ancho) => {
  const izq = [];
  const der = [];
  for (let i = 0; i < l.length; i++) {
    const [a, b] = [l[Math.max(0, i - 1)], l[Math.min(l.length - 1, i + 1)]];
    const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, ny] = [-(b[1] - a[1]) / n, (b[0] - a[0]) / n];
    izq.push([l[i][0] + (nx * ancho) / 2, l[i][1] + (ny * ancho) / 2]);
    der.push([l[i][0] - (nx * ancho) / 2, l[i][1] - (ny * ancho) / 2]);
  }
  return [...izq, ...der.reverse(), izq[0]];
};

// ── Rasgos (en metros; se pasan a lon/lat al final) ─────────────────────────────────────────────────────────────────
const R = {water: [], waterway: [], water_name: [], landuse: [], landcover: [], park: [], aeroway: [], building: [],
  transportation: [], transportation_name: [], place: [], poi: []};
const rasgo = (capa, tipo, geom, props) => R[capa].push({tipo, geom, props});
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];

// Ámbito de la ciudad sintética: 9 × 7 km.
const [X0, X1, Y0, Y1] = [-6500, 6500, -4500, 4500];
const ROT = (-12 * Math.PI) / 180; // la cuadrícula va algo girada, como un plano real
const girar = ([x, y]) => [x * Math.cos(ROT) - y * Math.sin(ROT), x * Math.sin(ROT) + y * Math.cos(ROT)];

// Mar no hay; agua: el río (polígono, capa water class river) y su línea (waterway) con nombre; un lago en el bosque.
rasgo('water', 3, [franja(RIO, ANCHO_RIO)], {class: 'river'});
rasgo('waterway', 2, RIO, {class: 'river', name: 'Seine', 'name:latin': 'Seine', name_en: 'Seine', 'name:es': 'Sena'});
const lago = Array.from({length: 33}, (_, i) => {
  const a = (i / 32) * 2 * Math.PI;
  return [-5600 + 380 * Math.cos(a), -1100 + 220 * Math.sin(a)];
});
rasgo('water', 3, [lago], {class: 'lake'});
rasgo('water_name', 1, [-5600, -1100], {class: 'lake', name: 'Lac Inférieur', 'name:latin': 'Lac Inférieur'});

// Suelo: residencial en todo el ámbito, industrial al sureste, ferrocarril junto a las vías.
rasgo('landuse', 3, [rect(X0, Y0, X1, Y1)], {class: 'residential'});
rasgo('landuse', 3, [rect(3800, -4500, 6500, -2500)], {class: 'industrial'});
rasgo('landuse', 3, [rect(1200, 1500, 2600, 4500)], {class: 'railway'});
rasgo('landuse', 3, [rect(-2600, 2600, -1600, 3300)], {class: 'cemetery'});
// Parques y bosque: un gran bosque al oeste (con lago) y parques urbanos con nombre (punto con rank, como en OMT).
const PARQUES = [
  {nombre: 'Bois Sintétique', p: rect(-6500, -2600, -4600, 600), bosque: true},
  {nombre: 'Champ d’Essai', p: [girar([-3700, -500]), girar([-3300, -500]), girar([-3300, 450]), girar([-3700, 450]), girar([-3700, -500])]},
  {nombre: 'Jardin du Centre', p: rect(-600, 300, 300, 700)},
  {nombre: 'Parc du Nord', p: rect(-200, 3000, 900, 3800)},
  {nombre: 'Parc de l’Est', p: rect(4300, 800, 5200, 1600)},
];
for (const [i, pq] of PARQUES.entries()) {
  rasgo('park', 3, [pq.p], {class: 'park'});
  if (pq.bosque) rasgo('landcover', 3, [pq.p], {class: 'wood', subclass: 'forest'});
  else rasgo('landcover', 3, [pq.p], {class: 'grass', subclass: 'park'});
  const cx = pq.p.slice(0, -1).reduce((s, q) => s + q[0], 0) / (pq.p.length - 1);
  const cy = pq.p.slice(0, -1).reduce((s, q) => s + q[1], 0) / (pq.p.length - 1);
  rasgo('park', 1, [cx, cy], {class: 'park', name: pq.nombre, 'name:latin': pq.nombre, rank: i + 1});
}
const enParque = (p) => PARQUES.some((pq) => {
  const xs = pq.p.map((q) => q[0]);
  const ys = pq.p.map((q) => q[1]);
  return p[0] > Math.min(...xs) && p[0] < Math.max(...xs) && p[1] > Math.min(...ys) && p[1] < Math.max(...ys);
});

// ── Calles ─────────────────────────────────────────────────────────────────────────────────────────────────────────
// Cuadrícula girada: menor cada 110 m, secundaria cada 6 (660 m), principal cada 18; dos avenidas en diagonal. Lo que
// cae en el río se corta, salvo cada 4.ª secundaria y las principales, que cruzan por un puente (brunnel=bridge).
const PASO = 110;
const NOMBRES_X = ['Rue', 'Avenue', 'Boulevard'];
const tramos = (pts, props, puente) => {
  // Parte la línea en tramos fuera/dentro del río; dentro, puente o nada.
  let actual = [];
  let dentro = null;
  const cerrar = () => {
    if (actual.length >= 2) {
      if (!dentro) rasgo('transportation', 2, actual, props);
      else if (puente) rasgo('transportation', 2, actual, {...props, brunnel: 'bridge'});
    }
  };
  for (const p of pts) {
    const d = enRio(p, puente ? 25 : 8);
    if (dentro !== null && d !== dentro) {
      actual.push(p);
      cerrar();
      actual = [p];
    } else actual.push(p);
    dentro = d;
  }
  cerrar();
};
const muestrear = (a, b, paso = 20) => {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / paso));
  return Array.from({length: n + 1}, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
};
const L = 7600;
for (let i = -Math.floor(L / PASO); i <= Math.floor(L / PASO); i++) {
  for (const eje of [0, 1]) {
    const k = Math.abs(i);
    const clase = k % 18 === 0 ? 'primary' : k % 6 === 0 ? 'secondary' : k % 3 === 0 && eje === 1 ? 'tertiary' : 'minor';
    const off = i * PASO;
    const [a, b] = eje === 0 ? [[off, -L], [off, L]] : [[-L, off], [L, off]];
    const pts = muestrear(girar(a), girar(b)).filter((p) => p[0] > X0 && p[0] < X1 && p[1] > Y0 && p[1] < Y1 && !enParque(p));
    if (pts.length < 2) continue;
    // Huecos (parques) parten la calle: se detectan saltos > 1,5 pasos de muestreo.
    let trozo = [pts[0]];
    const trozos = [];
    for (let j = 1; j < pts.length; j++) {
      if (Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]) > 30) {
        trozos.push(trozo);
        trozo = [];
      }
      trozo.push(pts[j]);
    }
    trozos.push(trozo);
    const nombre = clase === 'minor' && (k % 2) ? null : `${NOMBRES_X[clase === 'primary' ? 2 : clase === 'secondary' ? 1 : 0]} ${eje ? 'Est' : 'Nord'} ${k}`;
    const props = {class: clase, ...(clase === 'minor' ? {} : {oneway: 0})};
    const puente = clase === 'primary' || (clase === 'secondary' && k % 12 === 0) || (eje === 0 && k % 9 === 0);
    for (const t of trozos.filter((x) => x.length >= 2)) {
      tramos(t, props, puente);
      if (nombre) {
        // transportation_name: una línea por calle (sin el río, que va como puente con el mismo nombre).
        const fuera = t.filter((p) => !enRio(p, 8));
        if (fuera.length >= 2) rasgo('transportation_name', 2, fuera, {class: clase, name: nombre, 'name:latin': nombre, name_en: nombre});
      }
    }
  }
}
// Calles de servicio: callejones dentro de algunas manzanas.
for (let n = 0; n < 900; n++) {
  const x = X0 + azar() * (X1 - X0);
  const y = Y0 + azar() * (Y1 - Y0);
  const a = girar([Math.round(x / PASO) * PASO + PASO / 2, y]);
  const b = girar([Math.round(x / PASO) * PASO + PASO / 2, y + 50]);
  if (!enRio(a, 30) && !enParque(a)) rasgo('transportation', 2, [a, b], {class: 'service'});
}
// Dos avenidas en diagonal (principales, con puente).
for (const [a, b, nom] of [[[-5200, -3800], [4800, 3900], 'Avenue de la Diagonale'], [[-4800, 3600], [5200, -3400], 'Boulevard Transversal']]) {
  const pts = muestrear(a, b);
  tramos(pts, {class: 'primary'}, true);
  rasgo('transportation_name', 2, pts.filter((p) => !enRio(p, 8)), {class: 'primary', name: nom, 'name:latin': nom, name_en: nom});
}
// Circunvalación (autopista), con un tramo en túnel al norte y puente sobre el río al este y al oeste.
const ANILLO = Array.from({length: 241}, (_, i) => {
  const a = (i / 240) * 2 * Math.PI;
  return [5600 * Math.cos(a), 3800 * Math.sin(a)];
});
{
  let actual = [ANILLO[0]];
  let estado = null;
  const est = (p) => (p[1] > 3300 && Math.abs(p[0]) < 2000 ? 'tunnel' : enRio(p, 25) ? 'bridge' : '');
  for (const p of ANILLO.slice(1)) {
    const e = est(p);
    if (estado !== null && e !== estado) {
      actual.push(p);
      rasgo('transportation', 2, actual, {class: 'motorway', ...(estado ? {brunnel: estado} : {})});
      actual = [p];
    } else actual.push(p);
    estado = e;
  }
  rasgo('transportation', 2, actual, {class: 'motorway', ...(estado ? {brunnel: estado} : {})});
  rasgo('transportation_name', 2, ANILLO, {class: 'motorway', name: 'Boulevard Périphérique', 'name:latin': 'Boulevard Périphérique', ref: 'BP'});
}
// Tren: dos líneas que llegan del norte y del este a dos estaciones; la del este cruza el río por un puente.
for (const linea of [[[1600, 4500], [1900, 2600], [1900, 1600]], [[6500, -1400], [4200, -1500], [3000, -1350], [2200, -900]]]) {
  const pts = linea.flatMap((p, i) => (i ? muestrear(linea[i - 1], p).slice(1) : [p]));
  let actual = [pts[0]];
  let estado = enRio(pts[0], 20);
  for (const p of pts.slice(1)) {
    const e = enRio(p, 20);
    if (e !== estado) {
      actual.push(p);
      rasgo('transportation', 2, actual, {class: 'rail', subclass: 'rail', ...(estado ? {brunnel: 'bridge'} : {})});
      actual = [p];
    } else actual.push(p);
    estado = e;
  }
  rasgo('transportation', 2, actual, {class: 'rail', subclass: 'rail', ...(estado ? {brunnel: 'bridge'} : {})});
}
// Metro en túnel (no debe verse).
rasgo('transportation', 2, [[-4000, 0], [4000, 200]], {class: 'transit', subclass: 'subway', brunnel: 'tunnel'});
// Caminos en el bosque.
rasgo('transportation', 2, muestrear([-6300, -2400], [-4800, 400]), {class: 'path', subclass: 'footway'});
rasgo('transportation', 2, muestrear([-6200, 300], [-4700, -2300]), {class: 'path', subclass: 'footway'});

// ── Edificios: 1–4 bloques por manzana (no en el río ni en los parques), alturas como OMT ────────────────────────────
for (let i = Math.floor(X0 / PASO) - 10; i < Math.ceil(X1 / PASO) + 10; i++) {
  for (let j = Math.floor(Y0 / PASO) - 10; j < Math.ceil(Y1 / PASO) + 10; j++) {
    const [bx, by] = [i * PASO, j * PASO];
    const centro = girar([bx + PASO / 2, by + PASO / 2]);
    if (centro[0] < X0 || centro[0] > X1 || centro[1] < Y0 || centro[1] > Y1) continue;
    if (enRio(centro, 70) || enParque(centro) || distLinea(centro, ANILLO) < 60) continue;
    const m = 14; // acera y calzada
    const n = 1 + Math.floor(azar() * 4);
    const ancho = (PASO - 2 * m) / n;
    for (let k = 0; k < n; k++) {
      const x0 = bx + m + k * ancho + 2;
      const x1 = x0 + ancho - 4;
      const y0 = by + m + azar() * 8;
      const y1 = by + PASO - m - azar() * 8;
      rasgo('building', 3, [[girar([x0, y0]), girar([x1, y0]), girar([x1, y1]), girar([x0, y1]), girar([x0, y0])]],
        {render_height: Math.round(12 + azar() * 25), render_min_height: 0});
    }
  }
}

// ── Aeródromo (pista) al sur ─────────────────────────────────────────────────────────────────────────────────────
rasgo('aeroway', 3, [rect(-1500, -4500, 1500, -3900)], {class: 'aerodrome'});
rasgo('aeroway', 2, [[-1300, -4200], [1300, -4180]], {class: 'runway'});

// ── Lugares: barrios y POI (los hitos reales del catálogo de París, con nombre) ───────────────────────────────────────
const BARRIOS = [['Quartier Latin', 'quarter', [600, -900]], ['Le Marais', 'quarter', [2300, 600]], ['Batignolles', 'suburb', [-2200, 3000]],
  ['Grenelle', 'neighbourhood', [-3800, -1800]], ['Bercy', 'neighbourhood', [3700, -2400]], ['Montmartre', 'suburb', [300, 3300]]];
for (const [n, c, p] of BARRIOS) rasgo('place', 1, p, {class: c, name: n, 'name:latin': n, rank: 10});
const POI = [['Tour Eiffel', [2.2945, 48.8584], 'attraction'], ['Musée du Louvre', [2.3364, 48.8606], 'museum'],
  ['Notre-Dame', [2.3499, 48.8530], 'place_of_worship'], ['Arc de Triomphe', [2.2950, 48.8738], 'attraction'],
  ['Gare du Nord (sint.)', aLL([1900, 1600]), 'railway'], ['Gare de l’Est (sint.)', aLL([2200, -900]), 'railway']];
for (const [i, [n, ll, c]] of POI.entries()) rasgo('poi', 1, aM(ll), {class: c, subclass: c, name: n, 'name:latin': n, rank: i + 1});

// ── Paso a lon/lat y cajas ────────────────────────────────────────────────────────────────────────────────────────
const anillos = (r) => (r.tipo === 1 ? [[r.geom]] : r.tipo === 2 ? [r.geom] : r.geom);
for (const capa of Object.values(R)) {
  for (const r of capa) {
    const ll = (p) => aLL(p);
    r.geom = r.tipo === 1 ? ll(r.geom) : r.tipo === 2 ? r.geom.map(ll) : r.geom.map((a) => a.map(ll));
    const pts = anillos(r).flat();
    r.caja = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
  }
}
export const RESUMEN_SINTETICO = Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v.length]));

// Zoom mínimo de cada capa en las teselas (como OpenMapTiles, aproximado).
const ZMIN = {water: 0, waterway: 9, water_name: 9, landuse: 9, landcover: 9, park: 9, aeroway: 10, building: 13, transportation: 9,
  transportation_name: 11, place: 10, poi: 12};
const ZMIN_CLASE = {minor: 12, service: 13, path: 13, track: 13};

// ── Codificación MVT ──────────────────────────────────────────────────────────────────────────────────────────────
const EXT = 4096;
const mercX = (lon) => (lon + 180) / 360;
const mercY = (lat) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
const zz = (n) => (n << 1) ^ (n >> 31);
// Recorte a la tesela con margen: MapLibre recorta las coordenadas fuera de ±16384 (deformaría ríos y anillos largos).
const [B0, B1] = [-256, EXT + 256];
const recortarPoligono = (pts) => {
  let out = pts;
  for (const [eje, lim, dentroDe] of [[0, B0, (v) => v >= B0], [0, B1, (v) => v <= B1], [1, B0, (v) => v >= B0], [1, B1, (v) => v <= B1]]) {
    const ent = out;
    out = [];
    for (let i = 0; i < ent.length; i++) {
      const [a, b] = [ent[i], ent[(i + 1) % ent.length]];
      const [ia, ib] = [dentroDe(a[eje]), dentroDe(b[eje])];
      if (ia) out.push(a);
      if (ia !== ib) {
        const t = (lim - a[eje]) / (b[eje] - a[eje]);
        out.push([Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t)]);
      }
    }
    if (!out.length) return out;
  }
  return out;
};
/** Recorta una línea a la caja: devuelve los trozos que quedan dentro (Liang–Barsky por segmento). */
const recortarLinea = (pts) => {
  const trozos = [];
  let actual = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    let [t0, t1] = [0, 1];
    const d = [b[0] - a[0], b[1] - a[1]];
    let fuera = false;
    for (const [pp, q] of [[-d[0], a[0] - B0], [d[0], B1 - a[0]], [-d[1], a[1] - B0], [d[1], B1 - a[1]]]) {
      if (pp === 0) {
        if (q < 0) fuera = true;
      } else {
        const r = q / pp;
        if (pp < 0) t0 = Math.max(t0, r);
        else t1 = Math.min(t1, r);
      }
    }
    if (fuera || t0 > t1) {
      if (actual.length >= 2) trozos.push(actual);
      actual = [];
      continue;
    }
    const p0 = [Math.round(a[0] + d[0] * t0), Math.round(a[1] + d[1] * t0)];
    const p1 = [Math.round(a[0] + d[0] * t1), Math.round(a[1] + d[1] * t1)];
    if (!actual.length) actual.push(p0);
    actual.push(p1);
    if (t1 < 1) {
      if (actual.length >= 2) trozos.push(actual);
      actual = [];
    }
  }
  if (actual.length >= 2) trozos.push(actual);
  return trozos;
};
const geometria = (r, z, x, y) => {
  const n = 2 ** z;
  const px = ([lon, lat]) => [Math.round((mercX(lon) * n - x) * EXT), Math.round((mercY(lat) * n - y) * EXT)];
  const cmd = [];
  let [cx, cy] = [0, 0];
  const mover = (p) => {
    cmd.push(zz(p[0] - cx), zz(p[1] - cy));
    [cx, cy] = p;
  };
  const partes = anillos(r).flatMap((a) => {
    const p = a.map(px);
    if (r.tipo === 3) return [recortarPoligono(p)];
    if (r.tipo === 2) return recortarLinea(p);
    return p[0][0] >= 0 && p[0][0] < EXT && p[0][1] >= 0 && p[0][1] < EXT ? [p] : [];
  });
  for (const parte of partes) {
    let pts = parte;
    // Puntos repetidos fuera (MVT no los quiere).
    pts = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
    if (r.tipo === 3) {
      if (pts.length > 1 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1]) pts.pop();
      if (pts.length < 3) continue;
    }
    if (r.tipo === 2 && pts.length < 2) continue;
    cmd.push(1 | (1 << 3));
    mover(pts[0]);
    if (pts.length > 1) {
      cmd.push(2 | ((pts.length - 1) << 3));
      for (const p of pts.slice(1)) mover(p);
    }
    if (r.tipo === 3) cmd.push(7 | (1 << 3));
  }
  return cmd;
};
const escribirValor = (v, pbf) => {
  if (typeof v === 'string') pbf.writeStringField(1, v);
  else if (typeof v === 'boolean') pbf.writeBooleanField(7, v);
  else if (Number.isInteger(v)) (v < 0 ? pbf.writeSVarintField(6, v) : pbf.writeVarintField(5, v));
  else pbf.writeDoubleField(3, v);
};
const cajaTesela = (z, x, y) => {
  const n = 2 ** z;
  const lon = (t) => (t / n) * 360 - 180;
  const lat = (t) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * t) / n))) * 180) / Math.PI;
  const m = 0.08; // margen (fracción de tesela): líneas y rótulos que asoman
  return [lon(x - m), lat(y + 1 + m), lon(x + 1 + m), lat(y - m)];
};

export const teselaSintetica = (z, x, y) => {
  const [w, s, e, nn] = cajaTesela(z, x, y);
  const pbf = new PbfWriter();
  for (const [nombre, rasgos] of Object.entries(R)) {
    if (z < ZMIN[nombre]) continue;
    const dentro = rasgos.filter((r) => r.caja[2] >= w && r.caja[0] <= e && r.caja[3] >= s && r.caja[1] <= nn &&
      z >= (ZMIN_CLASE[r.props.class] ?? 0));
    if (!dentro.length) continue;
    const claves = [];
    const valores = [];
    const iClave = new Map();
    const iValor = new Map();
    const feats = dentro.map((r) => {
      const tags = [];
      for (const [k, v] of Object.entries(r.props)) {
        if (!iClave.has(k)) {
          iClave.set(k, claves.length);
          claves.push(k);
        }
        const kv = `${typeof v}:${v}`;
        if (!iValor.has(kv)) {
          iValor.set(kv, valores.length);
          valores.push(v);
        }
        tags.push(iClave.get(k), iValor.get(kv));
      }
      return {tags, tipo: r.tipo, geom: geometria(r, z, x, y)};
    }).filter((f) => f.geom.length);
    pbf.writeMessage(3, (_, p) => {
      p.writeVarintField(15, 2);
      p.writeStringField(1, nombre);
      for (const f of feats) {
        p.writeMessage(2, (__, q) => {
          q.writePackedVarint(2, f.tags);
          q.writeVarintField(3, f.tipo);
          q.writePackedVarint(4, f.geom);
        });
      }
      for (const k of claves) p.writeStringField(3, k);
      for (const v of valores) p.writeMessage(4, escribirValor, v);
      p.writeVarintField(5, EXT);
    });
  }
  return pbf.finish();
};

export const TILEJSON_SINTETICO = (base) => ({tilejson: '3.0.0', name: 'OpenMapTiles sintético (pruebas)', minzoom: 0, maxzoom: 14,
  tiles: [`${base}/{z}/{x}/{y}.pbf`], attribution: '© OpenStreetMap contributors (aquí: datos sintéticos de prueba)',
  vector_layers: Object.keys(R).map((id) => ({id, fields: {}}))});
