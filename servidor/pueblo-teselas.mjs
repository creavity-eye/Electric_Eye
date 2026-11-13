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

const hash = (a, b) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const hash3 = (a, b, c) => hash(a + Math.imul(c, 1013904223), b - Math.imul(c, 1664525));

/** Ancho real (m) de calzada + arcén por clase OSM/OpenMapTiles (perfiles típicos; las de tierra de pueblo, 6–8 m). */
export const ANCHO_CALLE = {motorway: 22, trunk: 11, primary: 9, secondary: 8, tertiary: 7, minor: 6.5, service: 4, track: 3, raceway: 8, busway: 7};
const CLASES_CALLE = new Set(Object.keys(ANCHO_CALLE));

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
    for (const nom of ['building', 'transportation']) {
      const l = vt.layers[nom];
      if (!l) continue;
      for (let i = 0; i < l.length; i++) {
        const f = l.feature(i);
        const pr = f.properties;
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
export const sueloCalle = (lon, lat, clase) => {
  const a = Math.abs(lat), desierto = lat > 12 && lat < 38 && lon > -18 && lon < 62;
  const asfalto = clase === 'motorway' || clase === 'trunk' || clase === 'primary';
  if (asfalto) return [104, 102, 98];
  if (desierto) return [188, 166, 136];
  // Trópico: tierra apisonada y pavimento gastado, medidos en la ortofoto de Necoclí y Turbo (calle 145 141 114 / 145 137 115)
  // y llevados al tono EOX (×1,08 1,09 1,03).
  if (a < 23.5) return [157, 152, 118];
  return clase === 'track' ? [150, 136, 112] : [128, 124, 118];
};
/** Suelo de patio y solar (sRGB): tierra apisonada con hierba en el trópico, arena en el desierto. */
export const sueloSolar = (lon, lat) => {
  const a = Math.abs(lat), desierto = lat > 12 && lat < 38 && lon > -18 && lon < 62;
  if (desierto) return [176, 150, 118];
  if (a < 23.5) return [146, 141, 114]; // patio de tierra y hierba seca (Necoclí 137 132 113, Turbo 132 125 108, en tono EOX)
  return [112, 112, 88];
};

/**
 * Tejido urbano de una tesela (256² RGBA): tejados, calles, solares con árboles y sombras.
 * `rasgos`: de rasgosTesela (o null), `construido(i, j)`: fracción de clase construida en el píxel de salida (0–1),
 * `lista`: materiales de la región (listaTejados), `sol` {az, el}, `dosel(X, Y, sol)` y `ruido(u, v)` del módulo de
 * cobertura. Devuelve {rgba, mapeado} o null.
 */
export const pintarTejido = ({z, x, y, rasgos, construido, lista, sol = {az: 250, el: 30}, lon, lat, dosel, ruido, mEsc}) => {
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
  const edif = [null];
  const clasesCalle = [];
  let mapeados = 0;
  if (rasgos) {
    const lineas = [];
    for (const f of rasgos) {
      const g = f.g.map((r) => r.map(aPx));
      let fuera = true;
      for (const r of g) for (const [px, py] of r) if (px > -WW && px < 2 * WW && py > -WW && py < 2 * WW) fuera = false;
      if (fuera) continue;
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
        const h = Number(f.p.render_height) > 0 ? Math.min(60, Number(f.p.render_height)) : 3.2 + 2.6 * hash(sem, 41);
        edif.push({lx, ly, cx, cy, h, sem, ext: Math.max(1, lmax)});
        rellenarId(id, WW, WW, g, edif.length - 1);
        mapeados++;
      } else {
        const ci = clasesCalle.indexOf(f.p.class) >= 0 ? clasesCalle.indexOf(f.p.class) : clasesCalle.push(f.p.class) - 1;
        lineas.push({g, ancho: ANCHO_CALLE[f.p.class] ?? 5, ci: ci + 1});
      }
    }
    trazarCalles(calle, clsCalle, WW, WW, lineas, mpx);
  }
  // ¿Edificios de OSM en lo construido? (pueblo mapeado). Si el casco tiene < 6 % de su suelo en edificios de OSM, se
  // tratan como sin mapear y se generan lotes (OSM de un pueblo a medias deja calles con casas y manzanas vacías).
  let px5 = 0, pxEd = 0;
  for (let j = 0; j < 256; j += 2) for (let i = 0; i < 256; i += 2) {
    const c = construido(i, j);
    if (c < 0.5) continue;
    px5++;
    if (id[(j * S + M) * WW + i * S + M] > 0) pxEd++;
  }
  const mapeado = px5 > 0 ? pxEd / px5 >= 0.06 : mapeados > 0;
  // Casas generadas (pueblo sin mapear): lotes de 8–12 m de frente y 10–16 m de fondo a lo largo de manzanas de ~70–90 m
  // (rejilla girada por barrio y deformada), con patio al fondo; si hay calles de OSM, nunca encima de ellas.
  // Coordenadas en metros con escala FIJA por zona (la de pintarFoto: antepasado z6), continuas entre teselas y zooms.
  const mE = mEsc ?? mT;
  const X0 = x * 256 * mE, Y0 = y * 256 * mE;
  const casaGen = (X, Y) => {
    const ang = 0.6 * ruido(X / 900 + 11, Y / 900 - 4);
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let u = X * ca + Y * sa, v = -X * sa + Y * ca;
    u += 6 * ruido(X / 140, Y / 140 + 3); v += 6 * ruido(X / 140 + 9, Y / 140);
    const bu = 84, bv = 76;
    const iu = Math.floor(u / bu), iv = Math.floor(v / bv);
    const fu = u - iu * bu, fv = v - iv * bv;
    const call = 7;
    if (fu < call || fv < call) return {calle: 1};
    // Lotes a lo largo del lado v (frente) de la manzana: dos filas espalda con espalda.
    const fondo = (bv - call) / 2;
    const fila = fv - call < fondo ? 0 : 1;
    const dv = fila === 0 ? fv - call : bv - fv; // distancia desde la calle
    const frente = 8 + 4 * hash3(iu, iv, fila);
    const il = Math.floor((fu - call) / frente);
    const fl = (fu - call) - il * frente;
    const s = hash3(iu * 31 + il, iv * 17 + fila, 5);
    const prof = 9 + 6 * hash3(il, iv, iu);
    if (s < 0.14 || fl < 0.8 || fl > frente - 0.6 || dv > prof) return {calle: 0};
    // Cumbrera paralela a la calle (eje u); faldón hacia la calle o hacia el patio según la mitad del fondo.
    const lado = (dv < prof / 2 ? -1 : 1) * (fila === 0 ? 1 : -1);
    return {calle: 0, casa: 1, sem: iu * 7919 + iv * 104729 + il * 31 + fila, nx: -sa * lado, ny: ca * lado};
  };
  // Materiales por edificio: color de la región con variación (más o menos oxidado/sucio) y a veces otro material.
  const material = (sem) => {
    const r = hash(sem, 77);
    let t = lista[lista.length - 1][1];
    for (const [w, c] of lista) if (r < w) { t = c; break; }
    const v = 0.84 + 0.34 * hash(sem, 91); // mismo material, más o menos sucio u oxidado (dispersión de L de la ortofoto)
    const tinte = (hash(sem, 13) - 0.5) * 10;
    return [t[0] * v + tinte, t[1] * v, t[2] * v - tinte];
  };
  // Luz de los faldones (a dos aguas, ~18°): Lambert relativo al plano; azimut del sol en grados desde el norte.
  const az = ((sol.az ?? 250) * Math.PI) / 180, el = (Math.max(8, sol.el ?? 30) * Math.PI) / 180;
  const sx = Math.sin(az) * Math.cos(el), sy = -Math.cos(az) * Math.cos(el), sz = Math.sin(el); // y del ráster hacia el sur
  const pend = 0.32; // tan 18°
  // Irradiancia = cielo (0,3 de la del sol cenital, típico de día claro) + sol directo; relativa a la del plano horizontal.
  const CIELO = 0.3;
  const faldon = (nx, ny) => { // normal (nx, ny, 1)
    const l = Math.hypot(nx, ny, 1);
    // Relativa al faldón con el sol en su cumbrera (sz / l): los dos faldones promedian 1, como la mediana medida de cada
    // tejado en la ortofoto (que ya incluye su propio sombreado).
    return (CIELO + Math.max(0, (nx * sx + ny * sy + sz) / l)) / (CIELO + sz / l);
  };
  // Sombra: el suelo en sombra si, hacia el sol, hay un tejado más alto que el rayo.
  const tanEl = Math.tan(el);
  const pasoX = Math.sin(az), pasoY = -Math.cos(az); // del suelo hacia el sol (y del ráster hacia el sur)
  const hEn = (o) => (id[o] > 0 ? edif[id[o]].h : 0);
  const sueloC = sueloSolar(lon, lat);
  const seco = (lat > 12 && lat < 38 && lon > -18 && lon < 62) || Math.abs(lat) > 23.5;
  const SOLAR_HIERBA = seco ? sueloC.map((v) => v * 0.92) : [118, 124, 86], SOLAR_TRASTOS = sueloC.map((v) => v * 0.72);
  const callesCol = [null, ...clasesCalle.map((c) => sueloCalle(lon, lat, c))];
  const callePorDefecto = sueloCalle(lon, lat, 'minor');
  const rgba = new Uint8Array(256 * 256 * 4);
  const X0m = X0, Y0m = Y0;
  let alguno = false;
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const c5 = construido(i, j);
    let r = 0, g = 0, b = 0, a = 0, peso = 0;
    for (let q = 0; q < S * S; q++) {
      const ii = i * S + (q % S), jj = j * S + Math.floor(q / S);
      const o = (jj + M) * WW + ii + M;
      const X = X0m + (ii + 0.5) * mE / S, Y = Y0m + (jj + 0.5) * mE / S;
      let col = null, al = 0;
      const eid = id[o];
      const cc = calle[o];
      // Lo que no es casco ni edificio ni calle junto al casco: no se toca (la foto y la cobertura mandan).
      if (!eid && c5 < 0.05 && !(cc > 0 && c5 > 0)) { peso++; continue; }
      if (eid) {
        const e = edif[eid];
        const m = material(e.sem);
        // Lado del faldón: signo del producto cruz respecto a la cumbrera que pasa por el centroide.
        const dxp = ii + M + 0.5 - e.cx, dyp = jj + M + 0.5 - e.cy;
        const lado = dxp * e.ly - dyp * e.lx >= 0 ? 1 : -1;
        const plano = e.h > 9; // edificios altos: azotea plana
        const f = plano ? 1 : faldon(e.ly * lado * pend, -e.lx * lado * pend);
        // Grano de la chapa (óxido, remiendos de 1–2 m) y borde del tejado algo más oscuro (alero).
        const gr = 1 + 0.07 * ruido(X / 1.6 + e.sem % 97, Y / 1.6) + 0.05 * ruido(X / 5 - 3, Y / 5 + e.sem % 53);
        col = [m[0] * f * gr, m[1] * f * gr, m[2] * f * gr]; al = 0.96;
      } else if (cc > 0.02) {
        const cs = callesCol[clsCalle[o]] ?? callePorDefecto;
        const gr = 1 + 0.06 * ruido(X / 2.2, Y / 2.2 + 5) + 0.05 * ruido(X / 9 + 2, Y / 9);
        col = [cs[0] * gr, cs[1] * gr, cs[2] * gr]; al = 0.9 * cc;
        if (cc < 1) { // borde de la calle: mezcla con el solar
          const sc = sueloC;
          col = col.map((v, t) => v * cc + sc[t] * (1 - cc)); al = 0.9 * cc + 0.55 * (1 - cc) * Math.min(1, c5 * 2);
        }
      }
      if (!col && !mapeado && c5 >= 0.05) {
        const cg = casaGen(X, Y);
        if (cg.calle) { const cs = callePorDefecto; const gr = 1 + 0.06 * ruido(X / 2.2, Y / 2.2 + 5); col = [cs[0] * gr, cs[1] * gr, cs[2] * gr]; al = 0.85 * Math.min(1, c5 * 1.5); }
        else if (cg.casa) {
          const m = material(cg.sem);
          const f = faldon(cg.nx * pend, cg.ny * pend);
          const gr = 1 + 0.07 * ruido(X / 1.6 + cg.sem % 97, Y / 1.6);
          col = [m[0] * f * gr, m[1] * f * gr, m[2] * f * gr]; al = 0.95 * Math.min(1, c5 * 1.5);
        }
      }
      if (!col) {
        // Solar o patio: árboles (copas del dosel con su luz y sombra) en una parte; el resto, suelo con la foto debajo.
        // Ortofoto de Necoclí y Turbo: ≈ 1/4 del casco es copa de árbol (frutales y palmas en los patios), el resto del
        // solar, hierba, tierra y trastos en parcelas de ~10 m (nunca una lámina beige).
        const arb = ruido(X / 23 + 4.1, Y / 23 - 2.7) * 0.6 + ruido(X / 7 - 1, Y / 7 + 3) * 0.4;
        if (arb > 0.04) {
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
      // Sombra proyectada sobre lo que no es tejado (o sobre un tejado más bajo).
      const h0 = eid ? edif[eid].h : 0;
      let somb = 0;
      for (let st = 1; st <= M; st++) {
        const xx = ii + M + Math.round(pasoX * st), yy = jj + M + Math.round(pasoY * st);
        if (xx < 0 || yy < 0 || xx >= WW || yy >= WW) break;
        const hh = hEn(yy * WW + xx) - h0;
        if (hh <= 0) { if (st * mpx * tanEl > 30) break; continue; }
        if (hh > st * mpx * tanEl && id[yy * WW + xx] !== eid) { somb = 1; break; }
      }
      if (somb) { col = [col[0] * 0.42, col[1] * 0.44, col[2] * 0.5]; al = Math.max(al, 0.8); }
      r += col[0] * al; g += col[1] * al; b += col[2] * al; a += al; peso++;
    }
    if (!a) continue;
    alguno = true;
    const o = (j * 256 + i) * 4;
    rgba[o] = Math.max(0, Math.min(255, r / a)); rgba[o + 1] = Math.max(0, Math.min(255, g / a)); rgba[o + 2] = Math.max(0, Math.min(255, b / a));
    rgba[o + 3] = Math.min(255, (a / peso) * 255);
  }
  return alguno ? {rgba, mapeado} : null;
};
