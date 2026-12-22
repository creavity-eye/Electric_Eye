// Tejido urbano real de pueblos y ciudades pequeñas en los estilos foto (Hiperreal sin imagen de alta resolución).
// Crítico 13-11, «el casco de Necoclí es una meseta crema»: con solo la foto Sentinel-2 de 10 m (el casco sale beige claro:
// calles de tierra, tejados y patios promediados) y un mosaico de cubiertas claras de 10 m de borde a borde, el pueblo era
// una mancha lisa y clara. La ortofoto (Esri World Imagery, Necoclí z17) muestra otra cosa: tejados de zinc oxidado y
// fibrocemento gris oscuros (L ≈ 0,3–0,45), alguno blanco o azul, calles de tierra clara de 6–9 m en cuadrícula, patios con
// árboles (≈ 1/4 del casco verde) y sombras al lado contrario del sol.
// Lo que lo arregla es general, con datos: las CALLES y los EDIFICIOS de OpenStreetMap (teselas vectoriales OpenFreeMap z14,
// la misma caché que la costa viva) rasterizados a ~1–5 m, cada tejado con su material (la mezcla de la región, medida en
// la ortofoto: servidor/tejados-region.mjs), a dos aguas con la luz del sol real, su sombra proyectada según su altura, las
// calles con su ancho real por clase y los solares con suelo y copas de árbol. Donde OSM no tiene edificios (pueblos sin
// mapear) las casas se generan en lotes a lo largo de una cuadrícula con patios, con los mismos materiales y sombras.
// Puro salvo rasgosOsm (red/caché). Lo usa servidor/cobertura-teselas.mjs (pintarFoto, clase 5).
import {PbfReader as Pbf} from 'pbf';
import {VectorTile} from '@mapbox/vector-tile';
import {pbfDe} from './costa-teselas.mjs';
import {esSaharaCentral} from './tejados-region.mjs';

const hash = (a, b) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const hash3 = (a, b, c) => hash(a + Math.imul(c, 1013904223), b - Math.imul(c, 1664525));

/** Ancho real (m) de calzada + arcén por clase OSM/OpenMapTiles (perfiles típicos; las de tierra de pueblo, 6–8 m). */
export const ANCHO_CALLE = {motorway: 22, trunk: 11, primary: 9, secondary: 8, tertiary: 7, minor: 6.5, service: 4, track: 3, raceway: 8, busway: 7};
const CLASES_CALLE = new Set(Object.keys(ANCHO_CALLE));
// Espacios libres de OSM donde no se generan casas (22-12, encargo sahara-pueblo; Tamanrasset z17: las casas generadas llenaban
// la plaza, el campo de fútbol y el cementerio que Bing enseña abiertos): campos de juego, estadios, pistas, cementerios,
// parques, plazas peatonales, céspedes y agua. Solo los usa la casa de patio del Sahara central.
// Y los recintos que no son de vivienda (cuartel, escuela, hospital, universidad): en Bing, el cuartel de Tamanrasset (landuse
// military de OSM, al sur de la avenida del uadi) es un patio de tierra tapiado con unos pocos edificios, no un barrio de casas
// de patio; lo que OSM tenga de edificios dentro se sigue pintando.
const LIBRES = {landuse: new Set(['pitch', 'stadium', 'track', 'cemetery', 'theme_park', 'playground', 'military', 'school', 'hospital',
  'university', 'college', 'kindergarten', 'prison']), landcover: new Set(['grass']),
  park: null, water: null};

// Rasgos de OSM por tesela z14 (memoria acotada).
const memo = new Map();
/**
 * Edificios (polígonos) y calles (líneas) de la tesela z14 (x, y), en coordenadas de tesela 0–1 (con el búfer de la
 * tesela vectorial, algo fuera de 0–1). null si no hay datos (sin red y sin caché).
 */
export const rasgosOsm = async (x, y) => {
  const k = `${x}/${y}`;
  if (memo.has(k)) return memo.get(k);
  const p = (async () => {
    const b = await pbfDe(14, x, y).catch(() => null);
    if (b === null) return null;
    const out = [];
    if (!b.length) return out;
    const vt = new VectorTile(new Pbf(b));
    for (const nom of ['building', 'transportation', ...Object.keys(LIBRES)]) {
      const l = vt.layers[nom];
      if (!l) continue;
      for (let i = 0; i < l.length; i++) {
        const f = l.feature(i);
        const pr = f.properties;
        if (nom in LIBRES || (nom === 'transportation' && f.type === 3)) {
          const cls = LIBRES[nom];
          if (f.type === 3 && (nom === 'transportation' ? pr.subclass === 'pedestrian' : !cls || cls.has(pr.class)))
            out.push({capa: 'libre', p: pr, g: f.loadGeometry().map((r) => r.map((q) => [q.x / l.extent, q.y / l.extent]))});
          continue;
        }
        if (nom === 'building' ? f.type !== 3 : f.type !== 2 || !CLASES_CALLE.has(pr.class) || pr.brunnel === 'tunnel') continue;
        const g = f.loadGeometry().map((r) => r.map((q) => [q.x / l.extent, q.y / l.extent]));
        if (nom !== 'building') { out.push({capa: nom, p: pr, g}); continue; }
        // A z14 OpenMapTiles funde TODOS los edificios de la tesela en un solo multipolígono (Necoclí: 1 rasgo, 1793 anillos):
        // se separa en polígonos (anillo exterior con área > 0 en coordenadas de tesela, y hacia abajo; huecos < 0), cada
        // edificio con su material, su cumbrera y su altura.
        let actual = null, signo = 1;
        for (const anillo of g) {
          let a = 0;
          for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) a += (anillo[j][0] - anillo[i][0]) * (anillo[j][1] + anillo[i][1]);
          if (!actual) signo = Math.sign(a); // el primer anillo siempre es exterior: su sentido marca los demás
          if (!actual || Math.sign(a) === signo) { actual = {capa: nom, p: pr, g: [anillo]}; out.push(actual); } else actual.g.push(anillo);
        }
      }
    }
    return out;
  })();
  memo.set(k, p);
  if (memo.size > 96) memo.delete(memo.keys().next().value);
  const r = await p;
  if (r === null) memo.delete(k); // un fallo no se guarda para siempre (aprendizaje 12-11)
  return r;
};

/** Rasgos z14 que cubren la tesela (z, x, y) con margen `mt` (fracción de tesela z14), en coordenadas de tesela z14 globales. */
export const rasgosTesela = async (z, x, y, mt = 0.05) => {
  if (z < 12) return null;
  const k = 2 ** (14 - z); // teselas z14 por lado (≥ 1 si z ≤ 14)
  const x0 = z <= 14 ? x * k : Math.floor(x / 2 ** (z - 14)), y0 = z <= 14 ? y * k : Math.floor(y / 2 ** (z - 14));
  const nk = Math.max(1, Math.ceil(k));
  const pedir = [];
  for (let dx = -1; dx <= nk; dx++) for (let dy = -1; dy <= nk; dy++) {
    // Solo las vecinas si la tesela toca su borde (el búfer de la tesela vectorial no basta para la sombra)
    if ((dx < 0 || dx >= nk || dy < 0 || dy >= nk) && z < 14) continue;
    pedir.push([x0 + dx, y0 + dy]);
  }
  const res = await Promise.all(pedir.map(([a, b]) => rasgosOsm(a, b).then((r) => [a, b, r])));
  if (res.every(([, , r]) => r === null)) return null;
  const out = [];
  for (const [a, b, r] of res) for (const f of r ?? []) out.push({...f, g: f.g.map((anillo) => anillo.map(([u, v]) => [a + u, b + v])), t: `${a}/${b}`});
  void mt;
  return out;
};

// ── Rasterizado ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** Relleno de regla no nula de los anillos (px) con el valor v en un Int32Array W×H. */
const rellenarId = (m, W, H, anillos, v) => {
  let y0 = H, y1 = -1;
  for (const r of anillos) for (const [, y] of r) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(H - 1, Math.ceil(y1));
  const cortes = [];
  for (let y = y0; y <= y1; y++) {
    const yc = y + 0.5;
    cortes.length = 0;
    for (const r of anillos) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xa, ya] = r[j], [xb, yb] = r[i];
      if ((ya <= yc) === (yb <= yc)) continue;
      cortes.push([xa + ((yc - ya) / (yb - ya)) * (xb - xa), yb > ya ? 1 : -1]);
    }
    cortes.sort((p, q) => p[0] - q[0]);
    let w = 0;
    for (let c = 0; c < cortes.length - 1; c++) {
      w += cortes[c][1];
      if (!w) continue;
      const xa = Math.max(0, Math.ceil(cortes[c][0] - 0.5)), xb = Math.min(W - 1, Math.floor(cortes[c + 1][0] - 0.5));
      for (let x = xa; x <= xb; x++) m[y * W + x] = v;
    }
  }
};

/** Calles: cobertura (0–1, antialias) y clase (índice) de los segmentos con ancho real; prioridad a la más ancha. */
const trazarCalles = (cob, cls, W, H, lineas, mpx) => {
  for (const {g, ancho, ci} of lineas) {
    const r = ancho / 2 / mpx; // medio ancho en px
    for (const l of g) for (let s = 1; s < l.length; s++) {
      const [ax, ay] = l[s - 1], [bx, by] = l[s];
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - r - 1)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + r + 1));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by) - r - 1)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + r + 1));
      if (x0 > x1 || y0 > y1) continue;
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2));
        const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
        const c = Math.max(0, Math.min(1, r - d + 0.5));
        const o = y * W + x;
        if (c > cob[o]) { cob[o] = c; cls[o] = ci; }
      }
    }
  }
};

// ── Materiales ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** Suelo de calle (sRGB, en el tono de la foto EOX) por clima: tierra clara del trópico, polvo del desierto, asfalto. */
export const sueloCalle = (lon, lat, clase, superficie) => {
  const a = Math.abs(lat), desierto = lat > 12 && lat < 38 && lon > -18 && lon < 62;
  // Sahara central por superficie de OSM (22-12, encargo sahara-pueblo; `medir_pueblo.py calles` en las ortofotos de Tamanrasset,
  // In Salah, Djanet y Sebha): asfalto polvoriento gris oliva (106, 109, 83; G ≥ R) frente a tierra pisada parda (133, 121, 89).
  // Con un asfalto gris neutro (104, 102, 98) la avenida de Tamanrasset salía lila junto a la arena revelada.
  if (esSaharaCentral(lon, lat)) return pavimentada(clase, superficie) ? [106, 109, 83] : [133, 121, 89];
  const asfalto = clase === 'motorway' || clase === 'trunk' || clase === 'primary';
  if (asfalto) return [104, 102, 98];
  if (desierto) return [168, 156, 119]; // arena pisada (Tombuctú, ortofoto: 162 150 114)
  // Trópico: tierra apisonada y pavimento gastado, medidos en la ortofoto de Necoclí y Turbo (calle 145 141 114 / 145 137 115)
  // y llevados al tono EOX (×1,08 1,09 1,03).
  if (a < 23.5) return [157, 152, 118];
  return clase === 'track' ? [150, 136, 112] : [128, 124, 118];
};
/** Calzada asfaltada según OSM: surface=paved, o sin etiqueta y de clase troncal (la regla de `medir_pueblo.py calles`). */
export const pavimentada = (clase, superficie) => superficie === 'paved' ? true : superficie === 'unpaved' ? false
  : clase === 'motorway' || clase === 'trunk' || clase === 'primary' || clase === 'secondary' || clase === 'tertiary';

/** Suelo de patio y solar (sRGB): tierra apisonada con hierba en el trópico, arena en el desierto. */
export const sueloSolar = (lon, lat) => {
  const a = Math.abs(lat), desierto = lat > 12 && lat < 38 && lon > -18 && lon < 62;
  if (esSaharaCentral(lon, lat)) return [137, 122, 91]; // (Sahara central, media de los cuatro pueblos)
  if (desierto) return [165, 155, 120]; // (Tombuctú, ortofoto: 159 149 115)
  if (a < 23.5) return [146, 141, 114]; // patio de tierra y hierba seca (Necoclí 137 132 113, Turbo 132 125 108, en tono EOX)
  return [112, 112, 88];
};

/**
 * Tejido urbano de una tesela (256² RGBA): tejados, calles, solares con árboles y sombras.
 * `rasgos`: de rasgosTesela (o null), `construido(i, j)`: fracción de clase construida en el píxel de salida (0–1),
 * `lista`: materiales de la región (listaTejados), `sol` {az, el}, `dosel(X, Y, sol)` y `ruido(u, v)` del módulo de
 * cobertura; `arbolado` (0–1): fracción de bosque de WorldCover alrededor (patios con árboles en la selva, casi
 * ninguno en el Sahel). Devuelve {rgba} o null.
 */
export const pintarTejido = ({z, x, y, rasgos, construido, lista, sol = {az: 250, el: 30}, lon, lat, dosel, ruido, mEsc, arbolado = 0.5}) => {
  if (z < 12) return null;
  const n = 2 ** z;
  const C = 40075016.686;
  const mT = (C * Math.cos((lat * Math.PI) / 180)) / (256 * n); // m por píxel de salida
  // Resolución del ráster: ~1,2–2,4 m de suelo (los tejados de 6–12 m caben enteros), como mucho 1024².
  const S = Math.max(1, Math.min(4, 2 ** Math.round(Math.log2(Math.max(1, mT / 1.2)))));
  const W = 256 * S, mpx = mT / S;
  const M = Math.ceil(Math.min(40, 26 / mpx)); // margen (sombras que entran de la tesela vecina)
  const WW = W + 2 * M;
  // Coordenadas de tesela z14 → px del ráster
  const k14 = 2 ** (z - 14);
  const aPx = ([u, v]) => [(u * k14 - x) * W + M, (v * k14 - y) * W + M];
  const id = new Int32Array(WW * WW), calle = new Float32Array(WW * WW), clsCalle = new Uint8Array(WW * WW);
  const ksar = esSaharaCentral(lon, lat), libre = ksar ? new Int32Array(WW * WW) : null;
  const edif = [null];
  const clasesCalle = [];
  let mapeados = 0;
  const desiertoT = lat > 12 && lat < 38 && lon > -18 && lon < 62;
  // Sahara central (22-12, encargo sahara-pueblo): casas de patio, calles por su superficie de OSM y árboles en las avenidas.
  const lineasCalle = [], avenidas = [];
  if (rasgos) {
    const lineas = [];
    for (const f of rasgos) {
      const g = f.g.map((r) => r.map(aPx));
      let fuera = true;
      for (const r of g) for (const [px, py] of r) if (px > -WW && px < 2 * WW && py > -WW && py < 2 * WW) fuera = false;
      if (fuera) continue;
      if (f.capa === 'libre') { if (ksar) rellenarId(libre, WW, WW, g, 1); continue; }
      if (f.capa === 'building') {
        // Eje del tejado: la arista más larga del anillo exterior (la cumbrera va a lo largo).
        const r0 = g[0];
        let lx = 1, ly = 0, lmax = 0, cx = 0, cy = 0;
        for (let i = 1; i < r0.length; i++) {
          const ex = r0[i][0] - r0[i - 1][0], ey = r0[i][1] - r0[i - 1][1], l = Math.hypot(ex, ey);
          if (l > lmax) { lmax = l; lx = ex / l; ly = ey / l; }
          cx += r0[i][0]; cy += r0[i][1];
        }
        cx /= Math.max(1, r0.length - 1); cy /= Math.max(1, r0.length - 1);
        // Semilla estable en todos los zooms: el centroide en coordenadas z14 (≈ 2,4 m), así un tejado no cambia de color al acercarse.
        let gx = 0, gy = 0;
        for (const [u, v] of f.g[0]) { gx += u; gy += v; }
        const sem = Math.imul(Math.round((gx / f.g[0].length) * 1024), 7919) ^ Math.round((gy / f.g[0].length) * 1024);
        // Sin altura en OSM: una planta de 3–6 m; en la tradición de terrado (Sahel, Magreb), casas de barro de dos plantas con
        // pretil (4,5–7,5 m), que dejan los callejones y patios en sombra (Tombuctú, ortofoto).
        const desierto = lat > 12 && lat < 38 && lon > -18 && lon < 62;
        const h = Number(f.p.render_height) > 0 && !(desierto && Number(f.p.render_height) <= 5) ? Math.min(60, Number(f.p.render_height))
          : desierto ? 4.5 + 3 * hash(sem, 41) : 3.2 + 2.6 * hash(sem, 41);
        edif.push({lx, ly, cx, cy, h, sem, ext: Math.max(1, lmax)});
        rellenarId(id, WW, WW, g, edif.length - 1);
        mapeados++;
      } else {
        // En el Sahara central la clase lleva su superficie (asfalto o tierra: sueloCalle).
        const clave = ksar ? `${f.p.class}|${f.p.surface ?? ''}` : f.p.class;
        const ci = clasesCalle.indexOf(clave) >= 0 ? clasesCalle.indexOf(clave) : clasesCalle.push(clave) - 1;
        // Medina y ksar (terrado): callejones de 3–4 m, no calles de 6,5 m (Tombuctú, ortofoto).
        const estrecha = desiertoT && (f.p.class === 'minor' || f.p.class === 'service' || f.p.class === 'track') ? 0.6 : 1;
        lineas.push({g, ancho: (ANCHO_CALLE[f.p.class] ?? 5) * estrecha, ci: ci + 1});
        if (ksar && pavimentada(f.p.class, f.p.surface) && f.p.class !== 'motorway') avenidas.push({g, ancho: (ANCHO_CALLE[f.p.class] ?? 5) * estrecha});
        if (f.p.class !== 'track') lineasCalle.push({g});
      }
    }
    trazarCalles(calle, clsCalle, WW, WW, lineas, mpx);
  }
  // Edificios de OSM a medias (Villa de Leyva: 316 edificios en un casco de ~1500 casas): la decisión es LOCAL. Donde no hay
  // ningún edificio de OSM en ~12 m a la redonda dentro del casco (huecos de un mapeo a medias, Tombuctú), se generan casas en lotes; donde OSM los tiene, mandan.
  const W1 = WW + 1, SI = new Float32Array(W1 * W1);
  for (let j = 0; j < WW; j++) { let fila = 0; for (let i = 0; i < WW; i++) { fila += id[j * WW + i] > 0 ? 1 : 0; SI[(j + 1) * W1 + i + 1] = SI[j * W1 + i + 1] + fila; } }
  const RD = Math.max(2, Math.round(12 / mpx));
  const densidadOsm = (ii, jj) => {
    const x0 = Math.max(0, ii - RD), x1 = Math.min(WW, ii + RD + 1), y0 = Math.max(0, jj - RD), y1 = Math.min(WW, jj + RD + 1);
    return (SI[y1 * W1 + x1] - SI[y0 * W1 + x1] - SI[y1 * W1 + x0] + SI[y0 * W1 + x0]) / ((x1 - x0) * (y1 - y0));
  };
  // Orientación de las calles de OSM (media circular de 4θ, ponderada por longitud): los lotes generados las siguen.
  // Desde z14 se mide en la tesela z14 que contiene a esta (con un cuarto de margen), igual a todos los zooms (17-11, Marsella
  // satélite/Tierra z17 con la cobertura a z18): medida en la tesela de salida, la de z18 (~110 m) no llegaba a los 400 m de
  // calles, se quedaba sin orientación y sus lotes giraban con el campo de ángulo alrededor del ORIGEN del mundo (a 15 000 km,
  // un milésimo de radián son 15 m por metro): cada píxel caía en otra casa y el casco era un cascajo de motas de colores.
  let c4 = 0, s4 = 0, largo = 0;
  if (z >= 14 && rasgos) {
    const x14 = Math.floor(x / k14), y14 = Math.floor(y / k14), mU = 256 * mT * k14; // metros por unidad de tesela z14
    const dentro = ([u, v]) => u > x14 - 0.25 && u < x14 + 1.25 && v > y14 - 0.25 && v < y14 + 1.25;
    for (const f of rasgos) {
      if (f.capa === 'building' || !CLASES_CALLE.has(f.p.class) || f.p.class === 'track') continue;
      for (const l of f.g) for (let k = 1; k < l.length; k++) {
        if (!dentro(l[k]) || !dentro(l[k - 1])) continue;
        const dx = l[k][0] - l[k - 1][0], dy = l[k][1] - l[k - 1][1], L = Math.hypot(dx, dy) * mU, th = Math.atan2(dy, dx);
        c4 += L * Math.cos(4 * th); s4 += L * Math.sin(4 * th); largo += L;
      }
    }
  } else {
    for (const {g} of lineasCalle) for (const l of g) for (let k = 1; k < l.length; k++) {
      const dx = l[k][0] - l[k - 1][0], dy = l[k][1] - l[k - 1][1], L = Math.hypot(dx, dy) * mpx, th = Math.atan2(dy, dx);
      c4 += L * Math.cos(4 * th); s4 += L * Math.sin(4 * th); largo += L;
    }
  }
  const hayCalles = largo > 400 && Math.hypot(c4, s4) / largo > 0.25;
  const angCalles = hayCalles ? Math.atan2(s4, c4) / 4 : null;
  const mE = mEsc ?? mT;
  const T14 = 256 * mE * 2 ** (z - 14); // lado de la tesela z14 en las coordenadas X, Y
  const X0 = x * 256 * mE, Y0 = y * 256 * mE;
  const azoteaG = desiertoT;
  // Casas generadas: lotes de 8–12 m de frente y 9–15 m de fondo, dos filas espalda con espalda por manzana (~84 × 76 m,
  // rejilla deformada); con calles de OSM, orientados como ellas y sin calles inventadas (solo pasillos de 1,5 m).
  const casaGen = (X, Y) => {
    // Sin calles, un ángulo por tesela z14 (constante dentro: el giro es alrededor del origen del mundo y un ángulo que varía
    // de un metro a otro volvía cada píxel otra casa).
    const ang = angCalles ?? 0.6 * ruido((Math.floor(X / T14) + 0.5) * T14 / 900 + 11, (Math.floor(Y / T14) + 0.5) * T14 / 900 - 4);
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let u = X * ca + Y * sa, v = -X * sa + Y * ca;
    const def = hayCalles ? 2 : 6;
    u += def * ruido(X / 140, Y / 140 + 3); v += def * ruido(X / 140 + 9, Y / 140);
    const call = hayCalles ? 1.5 : 7;
    const bu = 84, bv = hayCalles ? 30 : 76;
    const iu = Math.floor(u / bu), iv = Math.floor(v / bv);
    const fu = u - iu * bu, fv = v - iv * bv;
    if (fu < call || fv < call) return {calle: hayCalles ? 0 : 1};
    const fondo = (bv - call) / 2;
    const fila = fv - call < fondo ? 0 : 1;
    const dv = fila === 0 ? fv - call : bv - fv; // distancia desde la calle
    const frente = 8 + 4 * hash3(iu, iv, fila);
    const il = Math.floor((fu - call) / frente);
    const fl = (fu - call) - il * frente;
    const s = hash3(iu * 31 + il, iv * 17 + fila, 5);
    const prof = hayCalles ? fondo - 0.5 : 9 + 6 * hash3(il, iv, iu);
    // En la tradición de terrado las casas son medianeras (sin hueco entre lotes); si no, 0,6–0,8 m de separación.
    const hueco = azoteaG ? 0.15 : 0.7;
    if (s < 0.14 || fl < hueco || fl > frente - hueco + 0.1 || dv > prof) return {calle: 0};
    // Cumbrera paralela a la calle (eje u); faldón hacia la calle o hacia el patio según la mitad del fondo.
    const lado = (dv < prof / 2 ? -1 : 1) * (fila === 0 ? 1 : -1);
    return {calle: 0, casa: 1, sem: iu * 7919 + iv * 104729 + il * 31 + fila, nx: -sa * lado, ny: ca * lado};
  };
  // Materiales por edificio: color de la región con variación (más o menos oxidado/sucio) y a veces otro material.
  const material = (sem) => {
    const r = hash(sem, 77);
    let t = lista[lista.length - 1][1];
    for (const [w, c] of lista) if (r < w) { t = c; break; }
    const v = azoteaG ? 0.92 + 0.16 * hash(sem, 91) : 0.84 + 0.34 * hash(sem, 91); // mismo material, más o menos sucio u oxidado (dispersión de L de la ortofoto); el barro, más parejo
    const tinte = (hash(sem, 13) - 0.5) * 10;
    return [t[0] * v + tinte, t[1] * v, t[2] * v - tinte];
  };
  // Luz de los faldones (a dos aguas, ~18°): Lambert relativo al plano; azimut del sol en grados desde el norte.
  const az = ((sol.az ?? 250) * Math.PI) / 180, el = (Math.max(8, sol.el ?? 30) * Math.PI) / 180;
  // Faldones con el sol a ≥ 35°: la foto de base es de media mañana y el mapa no la oscurece con el sol bajo, así que un
  // faldón al sol de la tarde (12°, hora dorada) salía ×1,6 sobre ella y los tejados se quemaban a crema en el reel
  // (t27,5, 13-11). El contraste entre faldones queda en 0,6–1,3; las sombras sí van con la elevación real (largas).
  const elF = Math.max(el, (35 * Math.PI) / 180);
  const sx = Math.sin(az) * Math.cos(elF), sy = -Math.cos(az) * Math.cos(elF), sz = Math.sin(elF); // y del ráster hacia el sur
  const pend = 0.32; // tan 18°
  // Irradiancia = cielo (0,3 de la del sol cenital, típico de día claro) + sol directo; relativa a la del plano horizontal.
  const CIELO = 0.3;
  const faldon = (nx, ny) => { // normal (nx, ny, 1)
    const l = Math.hypot(nx, ny, 1);
    // Relativa al faldón con el sol en su cumbrera (sz / l): los dos faldones promedian 1, como la mediana medida de cada
    // tejado en la ortofoto (que ya incluye su propio sombreado).
    return Math.max(0.6, Math.min(1.3, (CIELO + Math.max(0, (nx * sx + ny * sy + sz) / l)) / (CIELO + sz / l)));
  };
  // Sombra: el suelo en sombra si, hacia el sol, hay un tejado más alto que el rayo.
  const tanEl = Math.tan(el);
  // Sombra física: solo la luz del cielo, CIELO / (CIELO + sen elev.) de la del suelo al sol (0,26 a 58°; 0,59 a 12° en la
  // hora dorada, donde el sol directo aporta poco), algo más azul. Con un ×0,42 fijo, al sol de la tarde el casco del reel
  // salía moteado de negro (13-11).
  const fs = CIELO / (CIELO + Math.sin(el));
  const SOMBRA = [fs * 0.96, fs, fs * 1.12];
  const pasoX = Math.sin(az), pasoY = -Math.cos(az); // del suelo hacia el sol (y del ráster hacia el sur)
  // ── Casa de patio del Sahara central (22-12, encargo sahara-pueblo) ──────────────────────────────────────────────
  // Juez absoluto (lámina docs/img/sahara-ocre.jpg, Satélite z17): el casco de Tamanrasset era un tablero de losas lisas de un
  // color por lote, más claro que la foto (tejados 0,61 frente a 0,42 de la ortofoto; tejado oscuro 0,13 frente a 0,43). La casa
  // del Sahara (Tamanrasset, In Salah, Djanet, Sebha en su ortofoto; la casa de patio del ksar y de los barrios nuevos) es un
  // recinto medianero: crujías de 4–5,5 m a la calle y a un lado (a veces al fondo), una o dos plantas, azotea con pretil y caja
  // de escalera, y un patio de tierra con algún árbol, cerrado por un muro de 2,8 m; con el sol de la escena el patio y el pie del
  // pretil quedan en sombra. Todo en metros del mundo y con semillas globales (igual a todos los zooms y en las juntas).
  const PRETIL = 0.7, MURO = 2.8, P_ARBOL_PATIO = 0.35;
  const VACIO = {t: 0}, PASILLO = {t: -1}, CP = {t: 0, sem: 0, h: 0, somb: 0, rim: 0, cielo: 1};
  const rects = [];
  for (let k = 0; k < 6; k++) rects.push({a0: 0, a1: 0, b0: 0, b1: 0, h: 0});
  const losa = (r, a0, a1, b0, b1, h) => { r.a0 = a0; r.a1 = a1; r.b0 = b0; r.b1 = b1; r.h = h; return r; };
  // Tramo [t0, t1] del rayo (a, b) + t·(dA, dB) dentro del rectángulo, o null.
  const tramo = (a, b, dA, dB, r) => {
    let t0 = -Infinity, t1 = Infinity;
    if (Math.abs(dA) < 1e-9) { if (a < r.a0 || a > r.a1) return null; } else { let p = (r.a0 - a) / dA, q = (r.a1 - a) / dA; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); }
    if (Math.abs(dB) < 1e-9) { if (b < r.b0 || b > r.b1) return null; } else { let p = (r.b0 - b) / dB, q = (r.b1 - b) / dB; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); }
    return t1 >= Math.max(0, t0) ? [t0, t1] : null;
  };
  const casaPatio = (X, Y) => {
    const ang = angCalles ?? 0.6 * ruido((Math.floor(X / T14) + 0.5) * T14 / 900 + 11, (Math.floor(Y / T14) + 0.5) * T14 / 900 - 4);
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let u = X * ca + Y * sa, v = -X * sa + Y * ca;
    const def = hayCalles ? 2 : 6;
    u += def * ruido(X / 140, Y / 140 + 3); v += def * ruido(X / 140 + 9, Y / 140);
    const call = hayCalles ? 0 : 7; // con calles de OSM, medianeras: sin pasillos inventados entre lotes (las calles son las de OSM)
    const bu = 84, bv = hayCalles ? 40 : 44; // lotes de ~19 m de fondo (Tamanrasset, Djanet: manzanas de 40–60 m)
    const iu = Math.floor(u / bu), iv = Math.floor(v / bv);
    const fu = u - iu * bu, fv = v - iv * bv;
    if (fu < call || fv < call) return hayCalles ? VACIO : PASILLO;
    const fondo = (bv - call) / 2;
    const fila = fv - call < fondo ? 0 : 1;
    const b = fila === 0 ? fv - call : bv - fv; // fondo desde la calle del lote
    // Lotes de frente desigual (10–20 m): cortes cada 1/5 de la manzana movidos ±3,5 m.
    const largo = bu - call, nl = 5, Lm = largo / nl, a0 = fu - call;
    const corte = (k) => (k <= 0 ? 0 : k >= nl ? largo : k * Lm + 7 * (hash3(iu * 13 + k, iv * 7 + fila, 23) - 0.5));
    let il = Math.min(nl - 1, Math.floor(a0 / Lm));
    if (a0 < corte(il)) il--; else if (a0 >= corte(il + 1)) il++;
    const c0 = corte(il), F = corte(il + 1) - c0, a = a0 - c0;
    const sem = iu * 7919 + iv * 104729 + il * 31 + fila;
    if (hash3(iu * 31 + il, iv * 17 + fila, 5) < 0.1) return VACIO; // solar sin edificar
    const hs = (k) => hash3(sem, k, 61);
    let n = 0, patio = null;
    const df = Math.min(fondo, 4 + 1.8 * hs(1)), hf = 3.2 + 0.8 * hs(2) + (hs(3) < 0.3 ? 3 : 0);
    const escalera = hs(11) < 0.45, ea = hs(12) < 0.5 ? 0.6 : F - 3.2;
    if (escalera && F > 4.5) losa(rects[n++], ea, ea + 2.6, Math.max(0, df - 2.6), df, hf + 2.4);
    if (F < 8.5 || fondo - df < 3.5 || hs(17) < 0.35) losa(rects[n++], 0, F, 0, fondo, hf); // casa sin patio (o patio cubierto)
    else {
      losa(rects[n++], 0, F, 0, df, hf);
      let pa0 = 0, pa1 = F, pb1 = fondo;
      if (hs(4) < 0.7) {
        const wl = Math.min(F - 3.5, 3.5 + 1.5 * hs(5)), hl = 3 + 0.7 * hs(7);
        if (hs(6) < 0.5) { losa(rects[n++], 0, wl, df, fondo, hl); pa0 = wl; } else { losa(rects[n++], F - wl, F, df, fondo, hl); pa1 = F - wl; }
      }
      const db = Math.min(fondo - df - 3, 3.5 + 1.5 * hs(9));
      if (hs(8) < 0.45 && db > 2) { losa(rects[n++], pa0, pa1, fondo - db, fondo, 3 + 0.7 * hs(10)); pb1 = fondo - db; }
      patio = [pa0, pa1, df, pb1];
    }
    // Dirección del sol en el lote: (a crece con u; b con v en la fila 0 y al revés en la 1).
    const dA = sunU, dB = fila === 0 ? sunV : -sunV;
    let propia = null;
    for (let k = 0; k < n; k++) { const r = rects[k]; if (a >= r.a0 && a < r.a1 && b >= r.b0 && b < r.b1) { propia = r; break; } }
    CP.sem = sem; CP.rim = 0; CP.somb = 0; CP.cielo = 1;
    if (propia) {
      CP.t = 1; CP.h = propia.h;
      CP.rim = Math.min(a - propia.a0, propia.a1 - a, b - propia.b0, propia.b1 - b) < 0.45 ? 1 : 0;
    } else {
      // Árbol del patio (una palmera o un nim): ~1/3 de los patios, copa de 1,6–3 m.
      const pw = patio[1] - patio[0], ph = patio[3] - patio[2];
      const ra = Math.min(1.6 + 1.4 * hs(13), 0.45 * Math.min(pw, ph));
      const ac = patio[0] + pw * (0.3 + 0.4 * hs(14)), bc = patio[2] + ph * (0.3 + 0.4 * hs(15));
      if (hs(16) < P_ARBOL_PATIO && ra > 1 && Math.hypot(a - ac, b - bc) < ra) { CP.t = 3; CP.h = 5.5; return CP; }
      CP.t = 2; CP.h = 0;
      // Un patio cerrado ve menos cielo: la luz de su sombra es la del cielo que asoma entre los muros (factor de vista de una
      // zanja de ancho w y muros de ~3,3 m: w / (w + 2h)); por eso los patios estrechos de la ortofoto son lo más negro del casco.
      const w = Math.min(pw, ph); CP.cielo = w / (w + 6.6);
    }
    // Sombra dentro del lote, exacta: el pretil propio, las crujías más altas y, desde el patio, el muro del recinto.
    const h0 = CP.h;
    for (let k = 0; k < n && !CP.somb; k++) {
      const r = rects[k], tr = tramo(a, b, dA, dB, r);
      if (!tr) continue;
      if (r === propia) { if (PRETIL > tr[1] * tanEl) CP.somb = 1; } else if (tr[0] >= 0 && r.h + PRETIL - h0 > tr[0] * tanEl) CP.somb = 1;
    }
    if (!propia && !CP.somb) {
      const tl = tramo(a, b, dA, dB, {a0: 0, a1: F, b0: 0, b1: fondo});
      if (tl && MURO > tl[1] * tanEl) CP.somb = 1;
    }
    return CP;
  };
  let sunU = 0, sunV = 0;
  const sunLote = (ang) => { const ca = Math.cos(ang), sa = Math.sin(ang); sunU = pasoX * ca + pasoY * sa; sunV = -pasoX * sa + pasoY * ca; };
  if (angCalles !== null) sunLote(angCalles);
  // Casas generadas en un pase previo sobre TODO el ráster (con margen): así también proyectan sombra (3–5,5 m).
  const genSem = new Int32Array(WW * WW), genN = new Float32Array(WW * WW * 2), genH = new Float32Array(WW * WW);
  const genT = ksar ? new Uint8Array(WW * WW) : null, genSomb = ksar ? new Uint8Array(WW * WW) : null, genRim = ksar ? new Uint8Array(WW * WW) : null;
  for (let jj = 0; jj < WW; jj++) for (let ii = 0; ii < WW; ii++) {
    const o = jj * WW + ii;
    if (id[o] || calle[o] > 0.02) continue;
    const ci = Math.max(0, Math.min(255, Math.floor((ii - M) / S))), cj = Math.max(0, Math.min(255, Math.floor((jj - M) / S)));
    if (construido(ci, cj) < 0.05 || densidadOsm(ii, jj) >= 0.02) continue;
    if (ksar) {
      if (libre[o]) continue;
      const X = X0 + (ii - M + 0.5) * mE / S, Y = Y0 + (jj - M + 0.5) * mE / S;
      if (angCalles === null) sunLote(0.6 * ruido((Math.floor(X / T14) + 0.5) * T14 / 900 + 11, (Math.floor(Y / T14) + 0.5) * T14 / 900 - 4));
      const cp = casaPatio(X, Y);
      if (cp.t === -1) genSem[o] = -1;
      else if (cp.t > 0) { genSem[o] = (cp.sem & 0x3fffffff) + 1; genT[o] = cp.t; genH[o] = cp.h; genSomb[o] = cp.somb ? Math.round(255 * cp.cielo) : 0; genRim[o] = cp.rim; }
      continue;
    }
    const cg = casaGen(X0 + (ii - M + 0.5) * mE / S, Y0 + (jj - M + 0.5) * mE / S);
    if (cg.calle) genSem[o] = -1;
    else if (cg.casa) { genSem[o] = (cg.sem & 0x3fffffff) + 1; genN[2 * o] = cg.nx; genN[2 * o + 1] = cg.ny; genH[o] = (azoteaG ? 4.5 + 3 * hash(cg.sem, 41) : 3 + 2.5 * hash(cg.sem, 41)); }
  }
  // Azoteas planas donde la tradición es de terrado (Magreb, Sahel, Oriente Medio: Tombuctú, ortofoto): sin faldones.
  const azotea = lat > 12 && lat < 38 && lon > -18 && lon < 62;
  // Árboles de las avenidas asfaltadas del Sahara central (nims, eucaliptos y palmeras en alcorque a los dos lados: Tamanrasset,
  // In Salah y Sebha en su ortofoto): uno cada ~8 m de la calle, a 0,6 m del bordillo, con huecos; anclados al mundo (la
  // posición a lo largo del eje se mide en metros del mundo), así salen iguales en las juntas y a todos los zooms.
  const arbH = ksar ? new Float32Array(WW * WW) : null;
  // Edificios de OSM del Sahara central como recintos (22-12): en Tamanrasset el polígono de OSM suele ser la casa entera, con su
  // patio (en la ortofoto, el 43 % de lo que cae dentro de los polígonos es oscuro: patios y pies de muro en sombra, también
  // lejos del borde). Donde el polígono da para un patio (más de 2 crujías de 4–5 m), en ~4/5 de las casas el interior a más
  // de una crujía del borde es patio de tierra, a ras de suelo, y las crujías le echan su sombra.
  const patioO = ksar ? new Uint8Array(WW * WW) : null;
  if (ksar && edif.length > 1) {
    const dE = new Float32Array(WW * WW);
    for (let o = 0; o < WW * WW; o++) {
      const e = id[o];
      if (!e) continue;
      const i = o % WW, j = (o - i) / WW;
      dE[o] = i === 0 || j === 0 || i === WW - 1 || j === WW - 1 || id[o - 1] !== e || id[o + 1] !== e || id[o - WW] !== e || id[o + WW] !== e ? 1 : 1e9;
    }
    for (let j = 1; j < WW - 1; j++) for (let i = 1; i < WW - 1; i++) { // chamfer 1 / √2 dentro de cada edificio
      const o = j * WW + i, e = id[o];
      if (!e) continue;
      let d = dE[o];
      if (id[o - 1] === e) d = Math.min(d, dE[o - 1] + 1); if (id[o - WW] === e) d = Math.min(d, dE[o - WW] + 1);
      if (id[o - WW - 1] === e) d = Math.min(d, dE[o - WW - 1] + 1.414); if (id[o - WW + 1] === e) d = Math.min(d, dE[o - WW + 1] + 1.414);
      dE[o] = d;
    }
    for (let j = WW - 2; j >= 1; j--) for (let i = WW - 2; i >= 1; i--) {
      const o = j * WW + i, e = id[o];
      if (!e) continue;
      let d = dE[o];
      if (id[o + 1] === e) d = Math.min(d, dE[o + 1] + 1); if (id[o + WW] === e) d = Math.min(d, dE[o + WW] + 1);
      if (id[o + WW + 1] === e) d = Math.min(d, dE[o + WW + 1] + 1.414); if (id[o + WW - 1] === e) d = Math.min(d, dE[o + WW - 1] + 1.414);
      dE[o] = d;
    }
    const dMax = new Float32Array(edif.length);
    for (let o = 0; o < WW * WW; o++) if (id[o] && dE[o] < 1e8 && dE[o] > dMax[id[o]]) dMax[id[o]] = dE[o];
    for (let o = 0; o < WW * WW; o++) {
      const e = id[o];
      if (!e) continue;
      const cruj = (4 + 1.2 * hash(edif[e].sem, 83)) / mpx;
      if (hash(edif[e].sem, 84) < 0.8 && dMax[e] > cruj + 1.5 / mpx && dE[o] > cruj && dE[o] < 1e8) {
        const w = 2 * (dMax[e] - cruj) * mpx; // ancho del patio (m)
        patioO[o] = Math.max(1, Math.round(255 * w / (w + 6.6)));
      }
    }
  }
  if (ksar) {
    const PASO = 8, k = mE / S; // metros (del mundo) por px del ráster
    for (const {g, ancho} of avenidas) for (const l of g) for (let q = 1; q < l.length; q++) {
      const [ax, ay] = l[q - 1], [bx, by] = l[q];
      const L = Math.hypot(bx - ax, by - ay);
      if (L < 1e-6) continue;
      const ux = (bx - ax) / L, uy = (by - ay) / L;
      const s0 = ((ax - M) * k + X0) * ux + ((ay - M) * k + Y0) * uy; // posición a lo largo del eje, en metros del mundo
      for (let n = Math.ceil(s0 / PASO); n * PASO <= s0 + L * k; n++) {
        const t = (n * PASO - s0) / k;
        for (const lado of [-1, 1]) {
          const off = (ancho / 2 + 0.6) / mpx;
          const tx = ax + ux * t - uy * off * lado, ty = ay + uy * t + ux * off * lado;
          const wx = Math.round(((tx - M) * k + X0) / 2), wy = Math.round(((ty - M) * k + Y0) / 2);
          if (hash3(wx, wy, 71) > 0.6) continue;
          const r = (1.8 + 1.3 * hash3(wx, wy, 72)) / mpx;
          const x0 = Math.max(0, Math.floor(tx - r)), x1 = Math.min(WW - 1, Math.ceil(tx + r)), y0 = Math.max(0, Math.floor(ty - r)), y1 = Math.min(WW - 1, Math.ceil(ty + r));
          for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
            const o = yy * WW + xx;
            if (id[o] || (genT[o] === 1) || Math.hypot(xx + 0.5 - tx, yy + 0.5 - ty) > r) continue;
            arbH[o] = 6;
          }
        }
      }
    }
  }
  const hEn = ksar ? (o) => Math.max(id[o] > 0 ? (patioO[o] ? 0 : edif[id[o]].h) : genH[o], arbH[o]) : (o) => (id[o] > 0 ? edif[id[o]].h : genH[o]);
  const quien = ksar ? (o) => (id[o] > 0 ? (patioO[o] ? 0 : id[o]) : genSem[o] > 0 ? -genSem[o] : arbH[o] > 0 ? 0x7fffffff : 0)
    : (o) => (id[o] > 0 ? id[o] : genSem[o] > 0 ? -genSem[o] : 0);
  const sueloC = sueloSolar(lon, lat);
  // Copas en los patios según el bosque del entorno (WorldCover): p = 0,08 + 0,37·min(1, f/0,45) (Necoclí, f ≈ 0,6: 45 %, que
  // da el verde del casco de la ortofoto, 0,25; Tombuctú, f ≈ 0: 8 %, algún nim o acacia). Umbral del ruido (desviación ≈ 0,33) por logit/1,7.
  // Sahara central (22-12, encargo sahara-ocre): los pueblos son oasis con palmeras y tarajes en los patios que WorldCover (10 m)
  // no ve como bosque; medido en su ortofoto, el verde intraurbano es 0,18–0,22 (Tamanrasset 0,195, In Salah 0,175, Djanet 0,224,
  // Sebha 0,214; scripts/pueblo/ref-sahara), el de Necoclí (0,25 con p 0,45) a escala: p 0,36 como mínimo.
  const pArbol = Math.max(esSaharaCentral(lon, lat) ? 0.36 : 0, 0.08 + 0.37 * Math.min(1, arbolado / 0.45));
  const umbralArbol = (0.33 * Math.log((1 - pArbol) / pArbol)) / 1.7;
  const seco = (lat > 12 && lat < 38 && lon > -18 && lon < 62) || Math.abs(lat) > 23.5;
  const SOLAR_HIERBA = seco ? sueloC.map((v) => v * 0.92) : [114, 124, 84], SOLAR_TRASTOS = sueloC.map((v) => v * 0.72);
  const callesCol = [null, ...clasesCalle.map((c) => (ksar ? sueloCalle(lon, lat, ...c.split('|')) : sueloCalle(lon, lat, c)))];
  const callePorDefecto = sueloCalle(lon, lat, 'minor');
  const rgba = new Uint8Array(256 * 256 * 4);
  const X0m = X0, Y0m = Y0;
  const kPretil = Math.ceil(PRETIL / tanEl / mpx) + 1;
  let alguno = false;
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const c5 = construido(i, j);
    let r = 0, g = 0, b = 0, a = 0, peso = 0;
    for (let q = 0; q < S * S; q++) {
      const ii = i * S + (q % S), jj = j * S + Math.floor(q / S);
      const o = (jj + M) * WW + ii + M;
      const X = X0m + (ii + 0.5) * mE / S, Y = Y0m + (jj + 0.5) * mE / S;
      let col = null, al = 0, pretilSomb = 0, cielo = 1;
      const eid = id[o];
      const cc = calle[o];
      // Lo que no es casco ni edificio ni calle junto al casco: no se toca (la foto y la cobertura mandan).
      if (!eid && c5 < 0.05 && !(cc > 0 && c5 > 0)) { peso++; continue; }
      // Espacio libre de OSM (plaza, campo, cementerio) en el Sahara central: la foto revelada, sin solar ni casas pintados.
      if (ksar && libre[o] && !eid && cc <= 0.02) { peso++; continue; }
      if (eid && ksar && patioO[o]) {
        const e = edif[eid], k = (0.8 + 0.2 * hash(e.sem, 5)) * (1 + 0.1 * ruido(X / 2.5, Y / 2.5 + 7));
        col = [sueloC[0] * k, sueloC[1] * k, sueloC[2] * k]; al = 0.92;
      } else if (eid) {
        const e = edif[eid];
        const m = material(e.sem);
        // Lado del faldón: signo del producto cruz respecto a la cumbrera que pasa por el centroide.
        const dxp = ii + M + 0.5 - e.cx, dyp = jj + M + 0.5 - e.cy;
        const lado = dxp * e.ly - dyp * e.lx >= 0 ? 1 : -1;
        const plano = azotea || e.h > 9; // edificios altos o tradición de terrado: azotea plana
        const f = plano ? 1 : faldon(e.ly * lado * pend, -e.lx * lado * pend);
        // Grano de la chapa (óxido, remiendos de 1–2 m) y borde del tejado algo más oscuro (alero).
        const gr = 1 + 0.07 * ruido(X / 1.6 + e.sem % 97, Y / 1.6) + 0.05 * ruido(X / 5 - 3, Y / 5 + e.sem % 53);
        col = [m[0] * f * gr, m[1] * f * gr, m[2] * f * gr]; al = 0.96;
        if (ksar) {
          // Azotea con pretil: borde algo más oscuro y la sombra del pretil (0,7 m) al pie del lado del sol.
          const fuera = (q) => id[q] !== eid || patioO[q];
          if (fuera(o - 1) || fuera(o + 1) || fuera(o - WW) || fuera(o + WW)) col = col.map((v) => v * 0.9);
          for (let st = 1; st <= kPretil; st++) {
            const xx = ii + M + Math.round(pasoX * st), yy = jj + M + Math.round(pasoY * st);
            if (xx < 0 || yy < 0 || xx >= WW || yy >= WW) break;
            if (id[yy * WW + xx] !== eid || patioO[yy * WW + xx]) { if ((st - 0.5) * mpx < PRETIL / tanEl) pretilSomb = 1; break; }
          }
        }
      } else if (cc > 0.02) {
        const cs = callesCol[clsCalle[o]] ?? callePorDefecto;
        const gr = 1 + 0.06 * ruido(X / 2.2, Y / 2.2 + 5) + 0.05 * ruido(X / 9 + 2, Y / 9);
        col = [cs[0] * gr, cs[1] * gr, cs[2] * gr]; al = 0.9 * cc;
        if (cc < 1) { // borde de la calle: mezcla con el solar
          const sc = sueloC;
          col = col.map((v, t) => v * cc + sc[t] * (1 - cc)); al = 0.9 * cc + 0.55 * (1 - cc) * Math.min(1, c5 * 2);
        }
      }
      const gs = genSem[o];
      if (!col && ksar && gs > 0) {
        const t = genT[o];
        const gr = 1 + 0.07 * ruido(X / 1.6 + gs % 97, Y / 1.6) + 0.05 * ruido(X / 5 - 3, Y / 5 + gs % 53);
        if (t === 1) { const m = material(gs - 1), k = gr * (genRim[o] ? 0.9 : 1); col = [m[0] * k, m[1] * k, m[2] * k]; al = 0.95 * Math.min(1, c5 * 1.5); }
        else if (t === 2) { const k = (0.8 + 0.2 * hash(gs, 5)) * (1 + 0.1 * ruido(X / 2.5, Y / 2.5 + 7)); col = [sueloC[0] * k, sueloC[1] * k, sueloC[2] * k]; al = 0.9 * Math.min(1, c5 * 1.5); }
        else { const L = 0.62 + 0.38 * dosel(X, Y, sol); col = [62 * L, 84 * L, 46 * L]; al = 0.92 * Math.min(1, c5 * 1.5); }
        if (genSomb[o]) { pretilSomb = 1; cielo = genSomb[o] / 255; }
      }
      if (!col && gs === -1) { const cs = callePorDefecto; const gr = 1 + 0.06 * ruido(X / 2.2, Y / 2.2 + 5); col = [cs[0] * gr, cs[1] * gr, cs[2] * gr]; al = 0.85 * Math.min(1, c5 * 1.5); }
      else if (!col && gs > 0) {
        const m = material(gs - 1);
        const f = azotea ? 1 : faldon(genN[2 * o] * pend, genN[2 * o + 1] * pend);
        const gr = 1 + 0.07 * ruido(X / 1.6 + gs % 97, Y / 1.6);
        col = [m[0] * f * gr, m[1] * f * gr, m[2] * f * gr]; al = 0.95 * Math.min(1, c5 * 1.5);
      }
      if (!col) {
        // Solar o patio: árboles (copas del dosel con su luz y sombra) en una parte; el resto, suelo con la foto debajo.
        // Ortofoto de Necoclí y Turbo: ≈ 1/4 del casco es copa de árbol (frutales y palmas en los patios), el resto del
        // solar, hierba, tierra y trastos en parcelas de ~10 m (nunca una lámina beige).
        const arb = ruido(X / 23 + 4.1, Y / 23 - 2.7) * 0.6 + ruido(X / 7 - 1, Y / 7 + 3) * 0.4;
        if (arb > umbralArbol) {
          const d = dosel(X, Y, sol);
          const L = 0.62 + 0.38 * d;
          col = [62 * L, 84 * L, 46 * L]; al = 0.9 * Math.min(1, c5 * 2 + (eid ? 0 : 0.3));
        } else {
          const gr = 1 + 0.12 * ruido(X / 3, Y / 3 + 1);
          const tp = hash(Math.floor((X + 4 * ruido(X / 13, Y / 13)) / 10) + 17, Math.floor((Y + 4 * ruido(X / 13 + 5, Y / 13)) / 10) - 3);
          const sc = tp < 0.4 ? SOLAR_HIERBA : tp < 0.88 ? sueloC : SOLAR_TRASTOS;
          col = [sc[0] * gr, sc[1] * gr, sc[2] * gr]; al = 0.75 * Math.min(1, c5 * 2);
        }
      }
      // Copa de un árbol de avenida (Sahara central) sobre la calle o la acera.
      if (ksar && arbH[o] > 0 && !eid && !(gs > 0 && genT[o] === 1)) { const L = 0.62 + 0.38 * dosel(X, Y, sol); col = [62 * L, 84 * L, 46 * L]; al = Math.max(al, 0.92); }
      // Sombra proyectada sobre lo que no es tejado (o sobre un tejado más bajo).
      const h0 = hEn(o), yo = quien(o);
      let somb = pretilSomb;
      for (let st = 1; st <= M && !somb; st++) {
        const xx = ii + M + Math.round(pasoX * st), yy = jj + M + Math.round(pasoY * st);
        if (xx < 0 || yy < 0 || xx >= WW || yy >= WW) break;
        const hh = hEn(yy * WW + xx) - h0;
        if (hh <= 0) { if (st * mpx * tanEl > 30) break; continue; }
        if (hh > st * mpx * tanEl && quien(yy * WW + xx) !== yo) { somb = 1; break; }
      }
      if (ksar && somb && eid && patioO[o]) cielo = patioO[o] / 255;
      if (somb) col = [col[0] * SOMBRA[0] * cielo, col[1] * SOMBRA[1] * cielo, col[2] * SOMBRA[2] * cielo], al = Math.max(al, 0.8);
      r += col[0] * al; g += col[1] * al; b += col[2] * al; a += al; peso++;
    }
    if (!a) continue;
    alguno = true;
    const o = (j * 256 + i) * 4;
    rgba[o] = Math.max(0, Math.min(255, r / a)); rgba[o + 1] = Math.max(0, Math.min(255, g / a)); rgba[o + 2] = Math.max(0, Math.min(255, b / a));
    rgba[o + 3] = Math.min(255, (a / peso) * 255);
  }
  return alguno ? {rgba, generadas: angCalles} : null;
};
