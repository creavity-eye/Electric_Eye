// Complejo de lanzamiento asentado en el terreno (hallazgo del auditor, 13-11, «Necoclí → ISS» t0 y t29–35: la losa gris
// de la plataforma pegada sobre las copas de la selva, sin desbroce, sin borde de tierra, sin sombras). Pintado píxel a
// píxel, sin lienzo ni Three.js: lo prueba Node (scripts/prueba-plataforma-terreno.mjs) y vale para CUALQUIER sitio.
//
// Referentes medidos (Sentinel-2 L2A 10 m, execution/recorte_sentinel2.py; «Contains modified Copernicus Sentinel data 2026»,
// datos libres y abiertos de Copernicus, Earth Search / Element 84):
//  · Starbase (Boca Chica, Texas, 25,997 N 97,157 O; escena S2C_14RPP_20260321): explanada de las DOS plataformas
//    orbitales ≈ 700 × 280 m (≈ 0,20 km², ±20 %, medida a ojo sobre el recorte: las marismas de alrededor son tan claras
//    como la grava y el umbral no las separa), o sea ≈ 0,10 km² por plataforma; se ven las sombras de las torres.
//  · LC-39A (Florida, 28,608 N 80,604 O; escena S2B_17RNM_20260328): recinto octogonal desbrozado ≈ 0,55 km² (relleno
//    por umbral de luminancia > 130 desde la mesa, ±15 %), grava clara, camino perimetral y franja de hierba antes del
//    matorral; el borde es un polígono con esquinas romas, no un cuadrado, y nunca un corte recto contra el bosque.
//  · Medidas de la plataforma de Starship (Wikipedia «SpaceX Starbase», NASASpaceflight): torre ≈ 146 m con pararrayos,
//    mesa (OLM) ≈ 20 m de alto, granja de tanques GSE de ~9 m de diámetro; el diluvio (deflector de acero refrigerado
//    por agua) bajo la mesa. Las cotas de la explanada son ESTIMADAS (no hay plano publicado): ±25 %.
// Elegido para un sitio nuevo (hipotético) de una plataforma: un recinto de ≈ 0,20 km² (entre la plataforma de Starbase y
// el LC-39A), superelipse con esquinas romas y borde deformado por ruido a tres escalas (bahías de decenas de metros,
// salientes de copa de ~6 m), franja de hierba y matorral rebrotado, camino perimetral de tierra, grava compactada con
// rodadas y charcos, y anillo de servicio alrededor de la losa. La sombra del bosque del borde cae dentro del claro.

const h2 = (a: number, b: number) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const ruido = (u: number, v: number) => {
  const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
  const su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv);
  const a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1);
  return ((a * (1 - su) + b * su) * (1 - sv) + (c * (1 - su) + d * su) * sv) * 2 - 1;
};
const fbm = (u: number, v: number) => 0.55 * ruido(u, v) + 0.27 * ruido(u * 2.1 + 5.3, v * 2.1 - 3.1) + 0.13 * ruido(u * 4.3 - 7.7, v * 4.3 + 1.9)
  + 0.05 * ruido(u * 9.1 + 2.2, v * 9.1);
/** Ruido fBm de suelo (−1…1) para otras piezas del terreno (acceso). */
export const fbmSuelo = (u: number, v: number) => fbm(u, v);
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Recinto desbrozado en el marco de la torre (m; mesa en el origen, torre hacia +x, trinchera hacia −x). */
export const CLARO = {
  /** Centro y semiejes de la superelipse (m) y su exponente (2 = elipse, ∞ = rectángulo; 3,2 ≈ octógono romo del LC-39A). */
  cx: 10, cy: 0, a: 262, b: 222, p: 4.5,
  /** Amplitud (m) del borde irregular: bahías, entrantes y copas. */
  bahia: 9, entrante: 4.5, copa: 2.2,
  /** Franja de hierba/matorral (m desde el borde) y camino perimetral (centro y semiancho, m desde el borde). */
  franja: 16, camino: 19, semiCamino: 3.2,
  /** Lado (m) del calco cuadrado que lo cubre, centrado en (cx, cy). */
  lado: 600,
  /** Alto (m) del bosque del borde que hace sombra dentro del claro (selva/matorral alto; ±40 % según el sitio). */
  altoBosque: 22,
  /** Referentes (km²): una plataforma de Starbase y el LC-39A, medidos en Sentinel-2 (arriba). */
  refKm2: {starbasePorPlataforma: 0.1, lc39a: 0.55},
};

/** Distancia aproximada (m) al borde del claro, positiva dentro: superelipse + borde irregular a tres escalas. */
export const distBorde = (x: number, y: number) => {
  const {cx, cy, a, b, p} = CLARO;
  const u = Math.pow(Math.pow(Math.abs(x - cx) / a, p) + Math.pow(Math.abs(y - cy) / b, p), 1 / p);
  // (1 − u) por el radio medio: casi metros cerca del borde, que es donde importa.
  const d = (1 - u) * (a + b) * 0.5;
  return d + CLARO.bahia * fbm(x / 95 + 11, y / 95 - 4) + CLARO.entrante * fbm(x / 24 - 8, y / 24 + 3) + CLARO.copa * ruido(x / 5.5 + 1, y / 5.5);
};

/** Área (m²) del claro (alfa > 0,5), por muestreo en rejilla de `paso` m. */
export const areaClaro = (paso = 4) => {
  let n = 0;
  const L = CLARO.lado / 2;
  for (let y = -L; y < L; y += paso) for (let x = -L; x < L; x += paso) if (distBorde(CLARO.cx + x, CLARO.cy + y) > 0) n++;
  return n * paso * paso;
};

/** ¿Cae (x, y) del marco de la torre dentro del recinto, con un margen (m)? Para apartar árboles y vegetación. */
export const enClaro = (x: number, y: number, margen = 0) => distBorde(x, y) > -margen;

/**
 * RGBA N×N del calco del claro; (0,0) es la esquina noroeste del cuadrado de CLARO.lado m centrado en (cx, cy).
 * Colores de suelo de foto (sin luz: el calco se compone como la foto de satélite, y la película lo trata igual):
 * grava compactada gris (≈ 96 sRGB antes de la película, ~115 en el fotograma; ≈ ×2,2 el dosel, nunca blanca), caliche más claro en manchas, rodadas y
 * charcos más oscuros, hierba verde amarillenta en la franja, matas oscuras de rebrote junto al bosque. El alfa es 0 en
 * el bosque y sube en ~2 m en el borde irregular (el borde de las copas es nítido a escala de copa, no un halo).
 */
export const pintarClaroPlataforma = (N = 1536) => {
  const out = new Uint8ClampedArray(N * N * 4);
  const m = CLARO.lado / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = CLARO.cx + (i + 0.5) * m - CLARO.lado / 2, y = CLARO.cy + CLARO.lado / 2 - (j + 0.5) * m;
    const d = distBorde(x, y);
    const k = (j * N + i) * 4;
    if (d < -1.5) continue; // bosque: transparente (se ve la foto)
    const grano = (h2(i * 7 + 3, j * 11 + 5) - 0.5);
    // ── Grava compactada: tono a tres escalas y grano de árido a escala de píxel ──
    const g1 = fbm(x / 60, y / 60), g2 = fbm(x / 13 + 40, y / 13 - 20), g3 = ruido(x / 1.3, y / 1.3);
    // Calibrado en el fotograma (Necoclí, hora dorada, 13-11): con 146 la grava salía a lum 172 y crema (×3,7 la selva);
    // grava de albedo ~0,25 frente a dosel ~0,05 da ≈ ×2,2 en sRGB: 96 aquí → ~115 tras la película. Gris neutro: la
    // película ya la calienta.
    let v = 96 + g1 * 12 + g2 * 6 + g3 * 4 + grano * 9;
    let r = v * 1.0, g = v * 0.975, b = v * 0.93;
    // Caliche/arena de relleno más clara y cálida en manchas grandes.
    const cal = sstep(0.18, 0.42, fbm(x / 110 - 31, y / 110 + 17));
    r += cal * 10; g += cal * 7; b += cal * 2;
    // Anillo de servicio de tierra apisonada alrededor de la losa (lado 150 m): rodadas de grúas y camiones.
    const ax = Math.abs(x), ay = Math.abs(y);
    const anillo = Math.max(ax, ay) - 75;
    if (anillo > 3 && anillo < 22) {
      const enAnillo = 1 - sstep(14, 22, anillo) * 1;
      const rod = Math.abs(Math.sin(((Math.max(ax, ay) - 75) / 2.6) * Math.PI + fbm(x / 30, y / 30) * 2));
      const osc = enAnillo * (0.1 + 0.07 * rod);
      r *= 1 - osc; g *= 1 - osc; b *= 1 - osc * 0.9;
    }
    // Rodadas sueltas: curvas largas (ruido estirado) que cruzan la explanada.
    const rd = Math.abs(fbm(x / 140 + 7, y / 40 - 9) + fbm(x / 35, y / 160 + 5) * 0.5);
    if (rd < 0.025) { const f = 0.12 * (1 - rd / 0.025); r *= 1 - f; g *= 1 - f; b *= 1 - f * 0.9; }
    // Charcos y suelo húmedo (lluvia del trópico): más oscuro, frío y liso.
    // Pocos y de borde suave (en la foto aérea de una explanada son manchas húmedas, no lagos azules).
    const ch = sstep(0.4, 0.5, fbm(x / 22 + 77, y / 22 - 61)) * (0.5 + 0.5 * sstep(-0.2, 0.3, g1));
    r *= 1 - 0.2 * ch; g *= 1 - 0.19 * ch; b *= 1 - 0.16 * ch;
    // ── Franja de hierba y matorral hacia el bosque, y camino perimetral de tierra ──
    const hierba = 1 - sstep(CLARO.franja * 0.55, CLARO.franja + 10 + 8 * fbm(x / 20, y / 20), d);
    // Matas de hierba que se adentran en la grava (desaparecen a ~45 m del borde).
    const matas = sstep(0.1, 0.35, fbm(x / 7 + 13, y / 7 + 2) + 0.55 - d / 60) * (1 - sstep(25, 55, d));
    const verde = Math.max(hierba, matas * 0.8);
    if (verde > 0) {
      const t = fbm(x / 9 - 3, y / 9 + 8);
      const hr = 66 + t * 10 + grano * 8, hg = 80 + t * 12 + grano * 8, hb = 46 + t * 6 + grano * 5;
      r = r * (1 - verde) + hr * verde; g = g * (1 - verde) + hg * verde; b = b * (1 - verde) * 1 + hb * verde;
    }
    // Rebrote oscuro (matorral, palmas jóvenes) pegado al bosque: manchas de copa pequeñas.
    const rebrote = (1 - sstep(1, 9, d)) * sstep(-0.05, 0.25, fbm(x / 4 + 50, y / 4 - 50) + 0.25 * (1 - d / 9));
    if (rebrote > 0) {
      const t = ruido(x / 2.2, y / 2.2);
      r = r * (1 - rebrote) + (38 + t * 8) * rebrote; g = g * (1 - rebrote) + (52 + t * 9) * rebrote; b = b * (1 - rebrote) + (34 + t * 5) * rebrote;
    }
    // Camino perimetral: dos rodadas de tierra roja-parda (laterita) dentro de la franja.
    const dc = Math.abs(d - CLARO.camino - 2 * fbm(x / 50 + 3, y / 50));
    if (dc < CLARO.semiCamino + 0.8) {
      const f = 1 - sstep(CLARO.semiCamino - 0.6, CLARO.semiCamino + 0.8, dc);
      const surco = Math.abs(dc - 1.1) < 0.45 ? 0.88 : 1;
      const tr = (98 + g2 * 8) * surco, tg = (84 + g2 * 6) * surco, tb = (68 + g2 * 5) * surco;
      r = r * (1 - f) + tr * f; g = g * (1 - f) + tg * f; b = b * (1 - f) + tb * f;
    }
    // Borde de las copas: alfa en ~2 m (nítido a escala de copa).
    const a = sstep(-1.5, 1.2, d);
    out[k] = Math.min(255, Math.max(0, r));
    out[k + 1] = Math.min(255, Math.max(0, g));
    out[k + 2] = Math.min(255, Math.max(0, b));
    out[k + 3] = Math.round(a * 255);
  }
  return out;
};

// ── Sombras ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Un cuerpo que hace sombra: puntos (x, y, z en m del marco de la torre) cuya envolvente convexa es su silueta. */
export type Proyectante = {pts: Float32Array | number[]; /** Opacidad (rejilla de pasarela ≈ 0,5; macizo 1). */ peso?: number};

/** Lado (m) del cuadrado de sombras, centrado en la mesa: la torre (146 m) con el sol a 6° proyecta ~1,4 km. */
export const LADO_SOMBRA = 1600;
/** Diámetro angular del Sol (rad): la penumbra mide distancia × 0,0093. */
const SOL_ANGULO = 0.0093;

/** Envolvente convexa (cadena monótona) de puntos 2D, en sentido antihorario. */
const envolvente = (xs: number[], ys: number[]) => {
  const idx = xs.map((_, i) => i).sort((p, q) => xs[p] - xs[q] || ys[p] - ys[q]);
  const cruz = (o: number, a: number, b: number) => (xs[a] - xs[o]) * (ys[b] - ys[o]) - (ys[a] - ys[o]) * (xs[b] - xs[o]);
  const inf: number[] = [], sup: number[] = [];
  for (const i of idx) { while (inf.length >= 2 && cruz(inf[inf.length - 2], inf[inf.length - 1], i) <= 0) inf.pop(); inf.push(i); }
  for (let k = idx.length - 1; k >= 0; k--) { const i = idx[k]; while (sup.length >= 2 && cruz(sup[sup.length - 2], sup[sup.length - 1], i) <= 0) sup.pop(); sup.push(i); }
  inf.pop(); sup.pop();
  return inf.concat(sup);
};

/** Rellena un polígono convexo (px) en `buf` (N×N, 0–1) con cobertura real (4 subfilas, fracción en x) y unión «sobre». */
const rellenar = (buf: Float32Array, N: number, px: number[], py: number[], fila: Float32Array, peso = 1) => {
  const n = px.length;
  if (n < 3) return;
  let y0 = Infinity, y1 = -Infinity;
  for (const y of py) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const j0 = Math.max(0, Math.floor(y0)), j1 = Math.min(N - 1, Math.floor(y1));
  for (let j = j0; j <= j1; j++) {
    let xmin = N, xmax = -1;
    for (let s = 0; s < 4; s++) {
      const yy = j + (s + 0.5) / 4;
      let xl = Infinity, xr = -Infinity;
      for (let e = 0; e < n; e++) {
        const a = e, b = (e + 1) % n;
        const ya = py[a], yb = py[b];
        if ((ya <= yy && yb > yy) || (yb <= yy && ya > yy)) {
          const x = px[a] + ((yy - ya) / (yb - ya)) * (px[b] - px[a]);
          xl = Math.min(xl, x); xr = Math.max(xr, x);
        }
      }
      if (!(xr > xl)) continue;
      xl = Math.max(0, xl); xr = Math.min(N, xr);
      if (xr <= xl) continue;
      const il = Math.floor(xl), ir = Math.min(N - 1, Math.floor(xr - 1e-9));
      xmin = Math.min(xmin, il); xmax = Math.max(xmax, ir);
      if (il === ir) { fila[il] += (xr - xl) / 4; continue; }
      fila[il] += (il + 1 - xl) / 4;
      for (let i = il + 1; i < ir; i++) fila[i] += 0.25;
      fila[ir] += (xr - ir) / 4;
    }
    for (let i = xmin; i <= xmax; i++) {
      const c = Math.min(1, fila[i]) * peso;
      fila[i] = 0;
      if (c > 0) { const k = j * N + i; buf[k] = 1 - (1 - buf[k]) * (1 - c); }
    }
  }
};

/** Desenfoque de caja separable (dos pasadas = casi gaussiano) de radio r px. */
const desenfocar = (buf: Float32Array, N: number, r: number) => {
  if (r < 0.5) return;
  const R = Math.round(r);
  const tmp = new Float32Array(N * N);
  for (let pase = 0; pase < 2; pase++) {
    for (let j = 0; j < N; j++) {
      let s = 0;
      for (let i = -R; i <= R; i++) s += buf[j * N + Math.min(N - 1, Math.max(0, i))];
      for (let i = 0; i < N; i++) {
        tmp[j * N + i] = s / (2 * R + 1);
        s += buf[j * N + Math.min(N - 1, i + R + 1)] - buf[j * N + Math.max(0, i - R)];
      }
    }
    for (let i = 0; i < N; i++) {
      let s = 0;
      for (let j = -R; j <= R; j++) s += tmp[Math.min(N - 1, Math.max(0, j)) * N + i];
      for (let j = 0; j < N; j++) {
        buf[j * N + i] = s / (2 * R + 1);
        s += tmp[Math.min(N - 1, j + R + 1) * N + i] - tmp[Math.max(0, j - R) * N + i];
      }
    }
  }
};

/** Dirección hacia el sol (x este, y norte, z arriba) desde azimut (desde el norte, horario) y elevación en grados. */
export const dirSol = (azimut: number, elevacion: number) => {
  const az = (azimut * Math.PI) / 180, el = (Math.max(1, elevacion) * Math.PI) / 180;
  return [Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)] as [number, number, number];
};

/**
 * Sombras de la plataforma sobre el suelo (z = 0), N×N (0–1) sobre el cuadrado de LADO_SOMBRA m centrado en la mesa:
 * cada cuerpo se proyecta a lo largo del rayo de sol (envolvente convexa de sus puntos) con cobertura real (las barras
 * finas de la celosía dejan una trama gris, no una banda negra) y penumbra según la altura (Sol de 0,53°); y, si `bosque`,
 * la sombra del borde del bosque (CLARO.altoBosque) dentro del claro. `sol`: vector hacia el sol en el marco de la torre.
 */
export const rasterizarSombras = (cuerpos: Proyectante[], sol: [number, number, number], N = 1024, bosque = true) => {
  const [sx, sy, sz] = sol;
  const m = LADO_SOMBRA / N;
  const kx = -sx / sz, ky = -sy / sz; // desplazamiento en el suelo por metro de altura
  const tg = Math.hypot(kx, ky);
  // Bandas por altura: la penumbra crece con la distancia del cuerpo a su sombra.
  const BANDAS = [8, 30, 70, 1e9];
  const bufs = BANDAS.map(() => new Float32Array(N * N));
  const fila = new Float32Array(N + 2);
  const aPx = (x: number) => x / m + N / 2, aPy = (y: number) => N / 2 - y / m;
  for (const c of cuerpos) {
    const p = c.pts;
    const n = p.length / 3;
    if (n < 2) continue;
    let zmax = 0, zs = 0;
    for (let i = 0; i < n; i++) { zmax = Math.max(zmax, p[i * 3 + 2]); zs += p[i * 3 + 2]; }
    if (zmax < 1.2) continue; // lo plano no hace sombra fuera de su huella
    const xs: number[] = [], ys: number[] = [];
    for (let i = 0; i < n; i++) {
      const z = Math.max(0, p[i * 3 + 2]);
      // Sombra del punto en el suelo: la envolvente de las de todos sus puntos es la sombra del cuerpo convexo (un cuerpo
      // que toca el suelo ya trae sus puntos a z = 0; uno en el aire NO arrastra su huella: su sombra va suelta).
      xs.push(aPx(p[i * 3] + kx * z));
      ys.push(aPy(p[i * 3 + 1] + ky * z));
    }
    const h = envolvente(xs, ys);
    const banda = BANDAS.findIndex((b) => zs / n <= b);
    rellenar(bufs[banda], N, h.map((i) => xs[i]), h.map((i) => ys[i]), fila, c.peso ?? 1);
  }
  const zMed = [4, 19, 50, 110];
  const out = new Float32Array(N * N);
  bufs.forEach((b, k) => {
    desenfocar(b, N, (zMed[k] * tg * SOL_ANGULO) / m / 2);
    for (let q = 0; q < out.length; q++) out[q] = 1 - (1 - out[q]) * (1 - b[q]);
  });
  // Sombra del bosque del borde dentro del claro: desde cada punto del claro, hacia el sol, ¿se topa con el bosque antes
  // de que el rayo pase por encima de las copas (altoBosque)?
  if (bosque) {
    const L = Math.min(190, CLARO.altoBosque * 1.15 * tg);
    const pasos = Math.max(4, Math.ceil(L / 3));
    const ux = tg > 1e-6 ? -kx / tg : 0, uy = tg > 1e-6 ? -ky / tg : 0;
    const bb = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + 0.5 - N / 2) * m, y = (N / 2 - j - 0.5) * m;
      if (Math.abs(x - CLARO.cx) > CLARO.a + 30 || Math.abs(y - CLARO.cy) > CLARO.b + 30) continue;
      const d0 = distBorde(x, y);
      if (d0 <= 0 || d0 > L + 30) continue;
      // El dosel no es un muro: alto que varía de copa a copa (±35 %) y claros entre copas (sombra moteada).
      for (let s = 1; s <= pasos; s++) {
        const t = (s / pasos) * L;
        const xb = x + ux * t, yb = y + uy * t;
        if (distBorde(xb, yb) < 0) {
          const alto = 0.8 + 0.35 * fbm(xb / 14 + 9, yb / 14 - 2);
          if (t <= L * alto) bb[j * N + i] = 0.85 * (1 - (t / (L * alto)) * 0.3) * (0.78 + 0.22 * ruido(x / 6 + 4, y / 6));
          break;
        }
      }
    }
    desenfocar(bb, N, (CLARO.altoBosque * 0.6 * tg * SOL_ANGULO) / m / 2 + 1);
    for (let q = 0; q < out.length; q++) out[q] = 1 - (1 - out[q]) * (1 - bb[q]);
  }
  return out;
};
