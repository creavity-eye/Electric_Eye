// París sintético para el banco de la ciudad 3D: el Campo de Marte, el Trocadero y el Sena en sus coordenadas reales,
// con el esquema de OpenMapTiles (building, transportation, water, waterway, landcover, landuse). Aquí no se llega a
// OpenFreeMap; esto imita lo que traen sus teselas en ese encuadre para poder juzgar la ciudad 3D en el plano que vio el
// usuario (2,294, 48,858, z15, rumbo −20°, 60°).
// Geometría de memoria, contrastada con Wikipedia/OSM (±30 m): eje Trocadero–Campo de Marte–Escuela Militar a ≈135°
// (src/hitos3d.ts: 133 ± 3), Sena por los puentes de Grenelle, Bir-Hakeim, Iéna, el Alma y los Inválidos, avenidas de
// Suffren, La Bourdonnais, Bosquet, Rapp, Motte-Picquet y bulevar de Grenelle (con el viaducto del metro 6), isla de los
// Cisnes, Palacio de Chaillot y jardines del Trocadero con la fuente de Varsovia, museo del Quai Branly.
// Manzanas: el callejero (calles con su ancho + aceras) se resta del barrio y cada manzana se parcela por el perímetro con
// fondo de 13–17 m y frentes de 12–24 m (inmuebles haussmannianos de 18–25 m al alero, patio dentro), como en OSM.
import polygonClipping, {type MultiPolygon, type Polygon, type Ring} from 'polygon-clipping';

type F = GeoJSON.Feature;
export type CapasOmt = Record<string, F[]>;

/** Centro de la Torre Eiffel (src/hitos3d.ts). */
export const EIFFEL: [number, number] = [2.294481, 48.85837];
const KM_LON = 111320 * Math.cos((EIFFEL[1] * Math.PI) / 180);
const KM_LAT = 111200;
/** Metros locales (x este, y norte) → [lon, lat]. */
const ll = (x: number, y: number): [number, number] => [EIFFEL[0] + x / KM_LON, EIFFEL[1] + y / KM_LAT];
const S = Math.SQRT1_2;
/** Ejes del Campo de Marte: u hacia la Escuela Militar (rumbo 135°), v hacia el Alma (45°). → metros x, y. */
const uv = (u: number, v: number): [number, number] => [(u + v) * S, (-u + v) * S];

export const generarParis = (): CapasOmt => {
  const T0 = Date.now();
  let semilla = 48858;
  const azar = () => ((semilla = (semilla * 1664525 + 1013904223) >>> 0) / 4294967296);
  const capas: CapasOmt = {building: [], transportation: [], water: [], waterway: [], park: [], landcover: [], landuse: []};
  let id = 5000;
  const aLL = (r: Ring) => r.map(([x, y]) => ll(x, y));
  const poli = (capa: string, p: Polygon, props: Record<string, unknown>) =>
    capas[capa].push({type: 'Feature', id: id++, properties: props, geometry: {type: 'Polygon', coordinates: p.map(aLL)}});
  const multi = (capa: string, m: MultiPolygon, props: Record<string, unknown>) => { for (const p of m) poli(capa, p, props); };
  const linea = (capa: string, pts: [number, number][], props: Record<string, unknown>) =>
    capas[capa].push({type: 'Feature', id: id++, properties: props, geometry: {type: 'LineString', coordinates: pts.map(([x, y]) => ll(x, y))}});

  // ── Geometría auxiliar (metros) ──────────────────────────────────────────────────
  const rectUV = (u0: number, v0: number, u1: number, v1: number): Polygon => [[uv(u0, v0), uv(u1, v0), uv(u1, v1), uv(u0, v1), uv(u0, v0)]];
  /** Polilínea desplazada `d` metros a la izquierda (normal por vértice, media de los tramos). */
  const desplazar = (pts: [number, number][], d: number): [number, number][] => pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [p[0] - ((b[1] - a[1]) / L) * d, p[1] + ((b[0] - a[0]) / L) * d];
  });
  const red = (r: [number, number][]): Ring => r.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
  /**
   * Polígono de una polilínea con ancho total `w`: los dos bordes desplazados (las curvas son suaves, no se cruzan). Un
   * anillo cerrado (la glorieta) da una corona. Se redondea al centímetro: polygon-clipping falla con casi-coincidencias.
   */
  const banda = (pts: [number, number][], w: number): MultiPolygon => {
    const cerrado = pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
    const a = desplazar(pts, w / 2), b = desplazar(pts, -w / 2);
    if (cerrado) return [[red(a), red(b.reverse())]];
    const r = red([...a, ...b.reverse()]);
    r.push(r[0]);
    return [[r]];
  };
  const suavizar = (pts: [number, number][], pasos = 6): [number, number][] => {
    // Catmull-Rom por los puntos de control: el río no hace codos.
    const r: [number, number][] = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < pasos; k++) {
        const t = k / pasos, t2 = t * t, t3 = t2 * t;
        r.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 +
          (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)) as [number, number]);
      }
    }
    r.push(pts[pts.length - 1]);
    return r;
  };
  const circulo = (c: [number, number], r: number, n = 32): [number, number][] =>
    Array.from({length: n + 1}, (_, k) => [c[0] + Math.cos((k / n) * 2 * Math.PI) * r, c[1] + Math.sin((k / n) * 2 * Math.PI) * r]);

  // ── El Sena ──────────────────────────────────────────────────────────────────────
  // Por Grenelle, Bir-Hakeim, Iéna (en el eje), el Alma y los Inválidos; ancho entre muelles ≈ 140 m.
  const SENA = suavizar([[-1700, -1420], [-1077, -875], [-490, -308], [-159, 159], [180, 420], [551, 625], [1200, 607], [1800, 640]].map(
    ([x, y]) => [x, y] as [number, number]), 8);
  const rio = banda(SENA, 140);
  // Isla de los Cisnes: dique de 11 m en el eje del río desde Bir-Hakeim aguas abajo (850 m), con su alameda.
  const ejeIsla = suavizar([[-500, -322], [-800, -600], [-1077, -880], [-1150, -950]], 6);
  const isla = banda(ejeIsla, 12);
  multi('water', polygonClipping.difference(rio, isla), {class: 'river'});
  linea('waterway', SENA, {class: 'river'});
  multi('landcover', isla, {class: 'grass', subclass: 'park'});

  // ── Callejero ────────────────────────────────────────────────────────────────────
  type Via = {pts: [number, number][]; clase: string; puente?: boolean; ancho: number};
  const vias: Via[] = [];
  const ANCHO: Record<string, number> = {trunk: 26, primary: 30, secondary: 24, tertiary: 18, minor: 14, path: 6};
  const via = (pts: [number, number][], clase: string, extra: Partial<Via> = {}) => vias.push({pts, clase, ancho: ANCHO[clase] ?? 12, ...extra});
  const viaUV = (pts: [number, number][], clase: string, extra: Partial<Via> = {}) => via(pts.map(([u, v]) => uv(u, v)), clase, extra);
  // Muelles: Quai Branly (orilla izquierda) y avenida de Nueva York (derecha), a 88 m del eje.
  const quaiIzq = desplazar(SENA, -88), quaiDer = desplazar(SENA, 88);
  via(quaiIzq, 'primary');
  via(quaiDer, 'trunk');
  // Eje: avenida Gustave Eiffel – puente de Iéna – Trocadero.
  viaUV([[-60, 0], [-150, 0]], 'primary');
  viaUV([[-150, 0], [-300, 0]], 'primary', {puente: true});
  viaUV([[-300, 0], [-330, 0]], 'primary');
  // Orilla izquierda: avenidas paralelas al eje (v) y transversales (u).
  viaUV([[-110, -165], [1300, -165]], 'secondary'); // Suffren
  viaUV([[-125, 165], [1000, 165]], 'secondary'); // La Bourdonnais
  viaUV([[-170, 560], [1300, 560]], 'primary'); // Bosquet
  for (const v of [255, 340, 430, 650, 760, 860, 960, 1060]) viaUV([[-160, v], [1300, v]], 'minor');
  viaUV([[-60, 790], [140, 520], [330, 260]], 'secondary'); // Rapp (diagonal desde el Alma)
  for (const u of [60, 170, 280, 390, 500, 620, 730, 840, 1065]) viaUV([[u, 165], [u, 1300]], 'minor');
  viaUV([[470, -165], [470, 165]], 'minor'); // avenida Joseph Bouvard (cruza el Campo de Marte)
  viaUV([[950, -1300], [950, 1300]], 'secondary'); // Motte-Picquet
  viaUV([[1180, -1300], [1180, 1300]], 'secondary'); // Lowendal
  // Orilla izquierda, Grenelle: bulevar de Grenelle con el viaducto del metro 6, calles y una diagonal.
  viaUV([[-40, -564], [1300, -564]], 'primary');
  viaUV([[-40, -564], [-220, -564]], 'secondary', {puente: true}); // Bir-Hakeim (tablero de calle)
  for (const v of [-260, -350, -450, -660, -760, -860, -960, -1060, -1160]) viaUV([[-60, v], [1300, v]], 'minor');
  for (const u of [100, 220, 340, 460, 580, 700, 820, 1065]) viaUV([[u, -1500], [u, -165]], 'minor');
  viaUV([[160, -180], [640, -560]], 'minor'); // Fédération (diagonal)
  // Orilla derecha: Trocadero (glorieta y radiales), Presidente Wilson, calles de Chaillot y Passy.
  const TROCA = uv(-760, 0);
  via(circulo(TROCA, 70, 28), 'secondary');
  for (const a of [-75, -30, 25, 70, 120, 200, 250]) {
    const r = (a * Math.PI) / 180;
    const dir: [number, number] = [Math.cos(r), Math.sin(r)];
    via([[TROCA[0] + dir[0] * 70, TROCA[1] + dir[1] * 70], [TROCA[0] + dir[0] * 1300, TROCA[1] + dir[1] * 1300]], a === 25 || a === 120 ? 'primary' : 'secondary');
  }
  via(desplazar(SENA, 300).slice(16, 52), 'secondary'); // Presidente Wilson
  via(desplazar(SENA, 470).slice(10, 56), 'minor');
  via(desplazar(SENA, 640).slice(6, 60), 'minor');
  for (const v of [-1000, -850, -700, -560, -420, 330, 470, 620, 760, 900, 1050]) viaUV([[-200, v], [-1600, v]], 'minor');
  for (const u of [-900, -1050, -1200, -1350]) viaUV([[u, -1500], [u, 1500]], 'minor');
  // Puente del Alma y pasarela Debilly.
  via([desplazar(SENA, -110)[46], desplazar(SENA, 110)[46]], 'primary', {puente: true});
  via([desplazar(SENA, -90)[36], desplazar(SENA, 90)[36]], 'path', {puente: true});

  // ── Usos, parques y piezas singulares ────────────────────────────────────────────
  const campo = rectUV(70, -128, 900, 128); // Campo de Marte
  const explanada = rectUV(-125, -150, 70, 150); // bajo la torre y su explanada
  const jardinesTroca: Polygon = polygonClipping.difference(rectUV(-640, -260, -215, 260), rio)[0] ?? [];
  const chaillot: Polygon[] = [];
  for (const s of [-1, 1]) {
    // Alas curvas del palacio de Chaillot (≈195 m cada una, cóncavas hacia la torre), 22 m de alto.
    const r: Ring = [];
    for (let k = 0; k <= 12; k++) r.push(uv(-600 + 60 * (k / 12 - 0.5) ** 2 * 4, s * (45 + (k / 12) * 210)));
    for (let k = 12; k >= 0; k--) r.push(uv(-600 + 60 * (k / 12 - 0.5) ** 2 * 4 - 26, s * (45 + (k / 12) * 210)));
    r.push(r[0]);
    chaillot.push([r]);
  }
  const branly = rectUV(-120, 300, 40, 520); // museo del Quai Branly y su jardín
  const escuela = rectUV(990, -230, 1150, 230); // Escuela Militar
  multi('landuse', [polygonClipping.difference([[circulo([0, 0], 2400)]], rio)[0]], {class: 'residential'});
  // Parques: el contorno del parque (subclass park, con arbolado) y dentro el césped de los parterres (grass, sin árboles).
  poli('landcover', campo, {class: 'grass', subclass: 'park'});
  poli('landcover', rectUV(120, -62, 860, 62), {class: 'grass', subclass: 'grass'});
  poli('landcover', rectUV(-60, -100, 40, -40), {class: 'grass', subclass: 'garden'});
  poli('landcover', rectUV(-60, 40, 40, 100), {class: 'grass', subclass: 'garden'});
  if (jardinesTroca.length) poli('landcover', jardinesTroca, {class: 'grass', subclass: 'park'});
  poli('landcover', rectUV(-560, -70, -260, 70), {class: 'grass', subclass: 'grass'});
  poli('water', rectUV(-520, -24, -300, 24), {class: 'pond'}); // fuente de Varsovia
  poli('landcover', rectUV(-90, 330, 20, 500), {class: 'grass', subclass: 'garden'});
  poli('transportation', explanada, {class: 'path', subclass: 'pedestrian'});
  poli('transportation', rectUV(-660, -45, -600, 45), {class: 'path', subclass: 'pedestrian'}); // explanada de Chaillot
  // Sendas del Campo de Marte y del Trocadero.
  for (const v of [-95, 95]) viaUV([[70, v], [900, v]], 'path');
  viaUV([[90, 0], [880, 0]], 'path');
  for (const v of [-150, 150]) viaUV([[-230, v], [-590, v * 0.6]], 'path');

  // ── Manzanas y parcelas ──────────────────────────────────────────────────────────
  // Calzada + aceras (≈ 5 m por lado) de cada vía fuera del agua; las manzanas son el resto del barrio.
  const huecos: MultiPolygon[] = [rio];
  for (const v of vias) if (!v.puente && v.clase !== 'path') huecos.push(banda(v.pts, v.ancho + 4));
  huecos.push([campo], [explanada], [jardinesTroca], ...chaillot.map((c) => [c]), [branly], [escuela],
    [rectUV(-680, -60, -600, 60)]);
  // Resta uno a uno (polygon-clipping se atasca con decenas de operandos que se cruzan); si una falla, se reintenta con
  // la geometría redondeada al decímetro y, si aún falla, ese hueco se salta (en un banco basta).
  const redondear = (m: MultiPolygon, k: number): MultiPolygon => m.map((p) => p.map((r) => r.map(([x, y]) => [Math.round(x * k) / k, Math.round(y * k) / k])));
  const seguro = (f: () => MultiPolygon, si: MultiPolygon = []) => {
    try {
      return f();
    } catch {
      return si;
    }
  };
  let barrio: MultiPolygon = [[red(circulo([0, 0], 1900, 72))]];
  for (const h of huecos.filter((h) => h.length && h[0].length)) {
    try {
      barrio = polygonClipping.difference(barrio, h);
    } catch {
      try {
        barrio = polygonClipping.difference(redondear(barrio, 10), redondear(h, 10));
      } catch {
        console.warn('[paris] hueco saltado');
      }
    }
  }
  const area = (r: Ring) => r.reduce((s, p, i) => s + (i ? (r[i - 1][0] * p[1] - p[0] * r[i - 1][1]) : 0), 0) / 2;
  let edificios = 0;
  const edificio = (p: Polygon, h: number) => {
    poli('building', p, {render_height: Math.round(h * 10) / 10, render_min_height: 0});
    edificios++;
  };
  console.log("[paris] barrio", barrio.length, Date.now() - T0);
  for (const manzana of barrio) {
    const ext = manzana[0];
    const A = Math.abs(area(ext));
    if (A < 150 || A > 60000) continue; // los retales del borde del banco (sin calles) se quedan sin edificar
    if (A < 900) { // manzana pequeña: un solo inmueble
      edificio(manzana, 17 + azar() * 7);
      continue;
    }
    const ccw = area(ext) > 0;
    // Parcelas ya puestas con su caja: cada pieza nueva solo se resta de las que la tocan (restar de la unión de toda la
    // manzana hacía la generación cuadrática).
    const puestas: {p: Polygon; c: number[]}[] = [];
    const cajaDe = (p: Polygon) => {
      const xs = p[0].map((q) => q[0]), ys = p[0].map((q) => q[1]);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    };
    const restarPuestas = (m: MultiPolygon): MultiPolygon => {
      if (!m.length) return m;
      const c = cajaDe(m[0]);
      for (const pz of m.slice(1)) { const d = cajaDe(pz); c[0] = Math.min(c[0], d[0]); c[1] = Math.min(c[1], d[1]); c[2] = Math.max(c[2], d[2]); c[3] = Math.max(c[3], d[3]); }
      const toca = puestas.filter((x) => x.c[0] < c[2] && x.c[2] > c[0] && x.c[1] < c[3] && x.c[3] > c[1]).map((x) => x.p);
      return toca.length ? seguro(() => polygonClipping.difference(m, ...toca.map((t) => [t] as MultiPolygon))) : m;
    };
    // Fondo de parcela y altura de la manzana (cornisa común con variación de un piso).
    const alturaManzana = 19 + azar() * 4;
    for (let i = 0; i + 1 < ext.length; i++) {
      const [a, b] = [ext[i], ext[i + 1]];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 7) continue;
      const t: [number, number] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      const n: [number, number] = ccw ? [-t[1], t[0]] : [t[1], -t[0]]; // hacia dentro de la manzana
      let s = 0;
      while (s < L - 4) {
        const frente = Math.min(L - s, 12 + azar() * 12);
        const fondo = 16 + azar() * 8;
        const p0: [number, number] = [a[0] + t[0] * s, a[1] + t[1] * s];
        const p1: [number, number] = [a[0] + t[0] * (s + frente), a[1] + t[1] * (s + frente)];
        const q: Polygon = [[p0, p1, [p1[0] + n[0] * fondo, p1[1] + n[1] * fondo], [p0[0] + n[0] * fondo, p0[1] + n[1] * fondo], p0]];
        let pieza = seguro(() => polygonClipping.intersection(redondear([q], 100), manzana));
        pieza = restarPuestas(pieza);
        for (const pz of pieza) {
          if (Math.abs(area(pz[0])) < 25) continue;
          // Haussmanniano: 18–25 m; de vez en cuando uno más bajo (anterior) o uno moderno más alto.
          const r = azar();
          const h = r < 0.06 ? 11 + azar() * 5 : r > 0.97 ? 30 + azar() * 8 : alturaManzana + (azar() - 0.5) * 3;
          edificio(pz, h);
        }
        for (const pz of pieza) puestas.push({p: pz, c: cajaDe(pz)});
        s += frente;
      }
    }
    // Interior: crujías traseras y anexos (en París los patios son pequeños): celdas de 16 m, dos de cada tres edificadas.
    const xs = ext.map((p) => p[0]), ys = ext.map((p) => p[1]);
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 16) {
      for (let y = Math.min(...ys); y < Math.max(...ys); y += 16) {
        if (azar() < 0.36) continue;
        const q: Polygon = [[[x, y], [x + 15, y], [x + 15, y + 15], [x, y + 15], [x, y]]];
        const pz = restarPuestas(seguro(() => polygonClipping.intersection(q, manzana)));
        for (const p of pz) puestas.push({p, c: cajaDe(p)});
        for (const p of pz) if (Math.abs(area(p[0])) > 60) edificio(p, azar() < 0.5 ? alturaManzana - 3 - azar() * 4 : 7 + azar() * 6);
      }
    }
  }
  for (const c of chaillot) edificio(c, 22);
  edificio(rectUV(-110, 360, -70, 510), 16); // Quai Branly (crujía larga sobre pilotes)
  edificio(rectUV(990, -200, 1130, 200), 24);
  edificio(rectUV(1010, -60, 1060, 60), 32); // cúpula de la Escuela Militar (volumen)

  // ── Vías al esquema (después de las manzanas: los puentes y sendas no restan) ─────
  for (const v of vias) {
    linea('transportation', v.pts, {class: v.clase, ...(v.puente ? {brunnel: 'bridge', layer: 1} : {})});
  }
  // Viaducto del metro 6 por Bir-Hakeim y el bulevar de Grenelle (puente de tren elevado).
  linea('transportation', [uv(-260, -564), uv(-40, -564), uv(1300, -564)], {class: 'transit', subclass: 'subway', brunnel: 'bridge', layer: 2});
  console.log(`[paris] edificios: ${edificios}, manzanas: ${barrio.length}`);
  return capas;
};
