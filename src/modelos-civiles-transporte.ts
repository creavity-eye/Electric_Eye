// Catálogo civil: transporte, logística y vehículos. Piezas procedimentales con proporciones reales.
// Cada pieza se construye en metros con las medidas públicas de su clase de referencia y se normaliza a largo 1 (como
// src/modelos-reales.ts). Ejes: x = derecha (estribor), y = adelante (proa / morro), z = arriba; z = 0 es el suelo (o la
// flotación en los buques; los aviones tienen el origen en el eje del fuselaje porque vuelan).
// Acabado "maqueta de lujo": materiales PBR (pintura con barniz, cristal, goma, aluminio), degradado de oclusión por
// vértice para que nada se vea plano y luces emisivas pequeñas (faros, luces de navegación).
// Genérico a propósito: siluetas reconocibles por clase, sin logotipos, marcas ni libreas de empresas reales.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

type V3 = [number, number, number];

// ── Geometrías y materiales compartidos ─────────────────────────────────────────────────

const geos = new Map<string, THREE.BufferGeometry>();
const memo = (k: string, f: () => THREE.BufferGeometry) => {
  let g = geos.get(k);
  if (!g) {
    g = f();
    geos.set(k, g);
  }
  return g;
};

const mats = new Map<string, THREE.Material>();
const mat = (k: string, f: () => THREE.Material) => {
  let m = mats.get(k);
  if (!m) {
    m = f();
    mats.set(k, m);
  }
  return m;
};

/** Pintura o plástico (estándar). Todas llevan color por vértice: el degradado de oclusión lo multiplica. */
const lacado = (color: string, rug = 0.55, metal = 0.05) =>
  mat(`l${color}|${rug}|${metal}`, () => new THREE.MeshStandardMaterial({color, roughness: rug, metalness: metal, vertexColors: true}));
/** Pintura de automóvil: base metalizada con capa de barniz (brillo nítido encima de un reflejo suave). */
const carroceria = (color: string, metal = 0.45) => mat(`p${color}|${metal}`, () => new THREE.MeshPhysicalMaterial({color, metalness: metal,
  roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, vertexColors: true}));
/** Metal desnudo (aluminio, cromo, acero inoxidable). */
const metal = (color: string, rug = 0.3, plano = false) => mat(`m${color}|${rug}|${plano}`, () => new THREE.MeshStandardMaterial({color,
  roughness: rug, metalness: 0.85, vertexColors: true, flatShading: plano}));
const cristal = () => mat('cristal', () => new THREE.MeshPhysicalMaterial({color: '#18232D', roughness: 0.04, metalness: 0.3,
  clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.5, vertexColors: true}));
const goma = () => lacado('#1C1D1F', 0.92, 0);
/** Luz emisiva (faros, pilotos, luces de navegación); no recibe sombra. */
const luz = (color: string, intensidad = 2) => mat(`e${color}|${intensidad}`, () => new THREE.MeshStandardMaterial({color,
  emissive: color, emissiveIntensity: intensidad, roughness: 0.4, vertexColors: true}));

/**
 * Degradado de oclusión por vértice: la base de cada pieza un poco más oscura que su techo y las caras que miran al
 * suelo, más todavía. Multiplica el color por vértice que ya tuviera la geometría.
 */
const ao = (geo: THREE.BufferGeometry, abajo = 0.62) => {
  geo.computeBoundingBox();
  const b = geo.boundingBox!;
  const p = geo.attributes.position;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const n = geo.attributes.normal;
  const previo = geo.attributes.color as THREE.BufferAttribute | undefined;
  const c = new Float32Array(p.count * 3);
  const alto = Math.max(1e-6, b.max.z - b.min.z);
  for (let i = 0; i < p.count; i++) {
    const t = (p.getZ(i) - b.min.z) / alto;
    let f = abajo + (1 - abajo) * Math.sqrt(t);
    if (n.getZ(i) < -0.5) f *= 0.72;
    for (let k = 0; k < 3; k++) c[i * 3 + k] = f * (previo ? previo.getComponent(i, k) : 1);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
};

/** Color por vértice según la posición (bandas de librea, cristales del morro, vientre gris de un avión). */
const colorear = (geo: THREE.BufferGeometry, f: (x: number, y: number, z: number, nz: number) => string | null) => {
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const c = new Float32Array(p.count * 3);
  const col = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const v = f(p.getX(i), p.getY(i), p.getZ(i), n.getZ(i));
    if (v) col.set(v).convertSRGBToLinear();
    else col.setRGB(1, 1, 1);
    col.toArray(c, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
};

const poner = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
  if (!geo.attributes.color) ao(geo);
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  g.add(o);
  return o;
};

const gCaja = (w: number, l: number, h: number) => memo(`c${w}|${l}|${h}`, () => new THREE.BoxGeometry(w, l, h).translate(0, 0, h / 2));
/** Caja con centro en (x, y) y base en z. */
const caja = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number) =>
  poner(g, gCaja(w, l, h), m, x, y, z);
const gCajaR = (w: number, l: number, h: number, r: number) =>
  memo(`r${w}|${l}|${h}|${r}`, () => new RoundedBoxGeometry(w, l, h, 2, Math.min(r, w / 2, l / 2, h / 2) * 0.999).translate(0, 0, h / 2));
/** Caja con aristas redondeadas (cabinas, contenedores, carrocerías de autobús). */
const cajaR = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, r: number, x: number, y: number, z: number) =>
  poner(g, gCajaR(w, l, h, r), m, x, y, z);
/** Cilindro vertical con base en z. */
const cilZ = (g: THREE.Object3D, m: THREE.Material, r1: number, r2: number, h: number, x: number, y: number, z: number, lados = 16) =>
  poner(g, memo(`z${r1}|${r2}|${h}|${lados}`, () => new THREE.CylinderGeometry(r2, r1, h, lados).rotateX(Math.PI / 2).translate(0, 0, h / 2)),
    m, x, y, z);
/** Cilindro tumbado a lo largo de y, centrado en (x, y, z). */
const cilY = (g: THREE.Object3D, m: THREE.Material, r: number, largo: number, x: number, y: number, z: number, lados = 16) =>
  poner(g, memo(`y${r}|${largo}|${lados}`, () => new THREE.CylinderGeometry(r, r, largo, lados)), m, x, y, z);
/** Cilindro tumbado a lo largo de x, centrado en (x, y, z). */
const cilX = (g: THREE.Object3D, m: THREE.Material, r: number, largo: number, x: number, y: number, z: number, lados = 16) =>
  poner(g, memo(`x${r}|${largo}|${lados}`, () => new THREE.CylinderGeometry(r, r, largo, lados).rotateZ(Math.PI / 2)), m, x, y, z);
const esfera = (g: THREE.Object3D, m: THREE.Material, r: number, x: number, y: number, z: number) =>
  poner(g, memo(`s${r}`, () => new THREE.SphereGeometry(r, 12, 8)), m, x, y, z);

/** Barra recta entre dos puntos (tirantes, celosías, barandillas). */
const barra = (g: THREE.Object3D, m: THREE.Material, a: V3, b: V3, r: number, lados = 6) => {
  const va = new THREE.Vector3(...a);
  const d = new THREE.Vector3(...b).sub(va);
  const o = poner(g, memo(`b${r}|${lados}`, () => ao(new THREE.CylinderGeometry(r, r, 1, lados), 0.9)), m);
  o.scale.set(1, d.length(), 1);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  o.position.copy(va).addScaledVector(d, 0.5);
  return o;
};

/** Polígono plano (cristales sobre caras inclinadas), por las dos caras. */
const poligono = (g: THREE.Object3D, m: THREE.Material, pts: V3[]) => {
  const pos: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) pos.push(...pts[0], ...pts[i], ...pts[i + 1], ...pts[0], ...pts[i + 1], ...pts[i]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return poner(g, ao(geo, 1), m);
};

/** Perfil lateral (y, z) extruido a lo ancho (x), centrado en x = 0; con bisel opcional. */
const gPerfil = (clave: string, pts: [number, number][], ancho: number, bisel = 0) => memo(`f${clave}`, () => {
  const s = new THREE.Shape(pts.map(([y, z]) => new THREE.Vector2(y, z)));
  const geo = new THREE.ExtrudeGeometry(s, {depth: ancho - 2 * bisel, bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel,
    bevelSegments: 2, curveSegments: 8});
  // (X, Y, Z) de la extrusión → (x = Z, y = X, z = Y): una rotación (permutación cíclica), conserva las normales.
  geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1));
  geo.translate(-(ancho - 2 * bisel) / 2, 0, 0);
  return geo;
});

/** Planta (x, y) extruida hacia arriba desde z = 0. */
const gPlanta = (clave: string, pts: [number, number][], alto: number) => memo(`h${clave}|${alto}`, () =>
  new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), {depth: alto, bevelEnabled: false,
    curveSegments: 10}));

// ── Superficies por secciones (lofts) ───────────────────────────────────────────────────

/**
 * Estación de un loft: a la altura y, sección superelíptica de ancho w entre zb y zt, centrada en x. n es el exponente
 * de la mitad de arriba (2 = elipse, 4–8 = caja redondeada) y nb el de la de abajo. Con ellas salen carrocerías,
 * fuselajes, cascos, morros de tren y cisternas con la misma función.
 */
type Est = {y: number; w: number; zb: number; zt: number; x?: number; n?: number; nb?: number};

const CAMPOS = ['y', 'w', 'zb', 'zt', 'x', 'n', 'nb'] as const;
const valor = (e: Est, c: (typeof CAMPOS)[number]) => e[c] ?? (c === 'x' ? 0 : c === 'n' ? 2 : c === 'nb' ? e.n ?? 2 : 0);

/** Interpolación cúbica monótona (sin rebotes) entre estaciones: k pasos por tramo. */
const suavizar = (est: Est[], k: number): Est[] => {
  if (k <= 1) return est;
  const out: Est[] = [];
  const pend = (c: (typeof CAMPOS)[number], i: number) => {
    const a = i > 0 ? valor(est[i], c) - valor(est[i - 1], c) : 0;
    const b = i < est.length - 1 ? valor(est[i + 1], c) - valor(est[i], c) : 0;
    if (i === 0) return b;
    if (i === est.length - 1) return a;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  for (let i = 0; i < est.length - 1; i++) {
    for (let j = 0; j < k; j++) {
      const t = j / k;
      const h00 = 2 * t ** 3 - 3 * t ** 2 + 1;
      const h10 = t ** 3 - 2 * t ** 2 + t;
      const h01 = -2 * t ** 3 + 3 * t ** 2;
      const h11 = t ** 3 - t ** 2;
      const e: Est = {y: 0, w: 0, zb: 0, zt: 0};
      for (const c of CAMPOS) {
        const v = h00 * valor(est[i], c) + h10 * pend(c, i) + h01 * valor(est[i + 1], c) + h11 * pend(c, i + 1);
        (e as Record<string, number>)[c] = c === 'y' ? valor(est[i], 'y') + t * (valor(est[i + 1], 'y') - valor(est[i], 'y')) : v;
      }
      e.w = Math.max(0.0005, e.w);
      out.push(e);
    }
  }
  out.push(est[est.length - 1]);
  return out;
};

const gLoft = (clave: string, est0: Est[], lados = 24, k = 3, color?: (x: number, y: number, z: number, nz: number) => string | null,
  abajo = 0.62) => memo(`L${clave}`, () => {
  const est = suavizar([...est0].sort((a, b) => a.y - b.y), k);
  const pos: number[] = [];
  const idx: number[] = [];
  for (const e of est) {
    const zc = (e.zb + e.zt) / 2;
    const h = (e.zt - e.zb) / 2;
    const a = e.w / 2;
    const x0 = e.x ?? 0;
    for (let j = 0; j < lados; j++) {
      const th = (j / lados) * Math.PI * 2;
      const c = Math.cos(th);
      const s = Math.sin(th);
      const ex = 2 / (s < 0 ? e.nb ?? e.n ?? 2 : e.n ?? 2);
      pos.push(x0 + a * Math.sign(c) * Math.abs(c) ** ex, e.y, zc + h * Math.sign(s) * Math.abs(s) ** ex);
    }
  }
  for (let i = 0; i < est.length - 1; i++) {
    for (let j = 0; j < lados; j++) {
      const a = i * lados + j;
      const b = i * lados + ((j + 1) % lados);
      const c = (i + 1) * lados + ((j + 1) % lados);
      const d = (i + 1) * lados + j;
      idx.push(a, c, b, a, d, c);
    }
  }
  // Tapas con vértices propios (si no, la normal se doblaría 90° en el borde).
  for (const [i, sentido] of [[0, 1], [est.length - 1, -1]] as const) {
    const base = pos.length / 3;
    const e = est[i];
    pos.push(e.x ?? 0, e.y, (e.zb + e.zt) / 2);
    for (let j = 0; j < lados; j++) pos.push(pos[(i * lados + j) * 3], pos[(i * lados + j) * 3 + 1], pos[(i * lados + j) * 3 + 2]);
    for (let j = 0; j < lados; j++) {
      const p = base + 1 + j;
      const q = base + 1 + ((j + 1) % lados);
      if (sentido === 1) idx.push(base, p, q);
      else idx.push(base, q, p);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  if (color) colorear(geo, color);
  return ao(geo, abajo);
});

// ── Ruedas ────────────────────────────────────────────────────────────────────────────

/** Neumático con hombros redondeados (torno) y su llanta, eje en x. */
const gNeumatico = (r: number, w: number) => memo(`n${r}|${w}`, () => {
  const p = [[0.6, -0.5], [0.86, -0.5], [0.97, -0.38], [1, -0.2], [1, 0.2], [0.97, 0.38], [0.86, 0.5], [0.6, 0.5]]
    .map(([a, b]) => new THREE.Vector2(a * r, b * w));
  return ao(new THREE.LatheGeometry(p, 24).rotateZ(-Math.PI / 2), 0.75);
});
const rueda = (g: THREE.Object3D, r: number, w: number, x: number, y: number, z: number, llanta: THREE.Material = metal('#B9BEC3', 0.35)) => {
  poner(g, gNeumatico(r, w), goma(), x, y, z);
  const lado = Math.sign(x) || 1;
  cilX(g, llanta, r * 0.6, w * 0.92, x - lado * w * 0.02, y, z, 18);
  cilX(g, lacado('#2B2E31', 0.6, 0.3), r * 0.18, w * 0.96, x, y, z, 10);
};
/** Rueda gemela (ejes traseros de camión y autobús). */
const ruedaDoble = (g: THREE.Object3D, r: number, w: number, x: number, y: number, z: number) => {
  const s = Math.sign(x) || 1;
  rueda(g, r, w, x, y, z);
  rueda(g, r, w, x - s * (w + 0.04), y, z);
};

/** Paso de rueda: disco negro mate en el costado de la carrocería, detrás de la rueda (el hueco del guardabarros). */
const pasoRueda = (g: THREE.Object3D, r: number, x: number, y: number, z: number) =>
  cilX(g, lacado('#0E0F10', 0.95, 0), r, 0.02, x, y, z, 20);

// ── Normalización ─────────────────────────────────────────────────────────────────────

const normalizar = (g: THREE.Group, largo: number, datos: Record<string, unknown> = {}) => {
  const n = new THREE.Group();
  g.scale.setScalar(1 / largo);
  n.add(g);
  Object.assign(n.userData, {civil: true, largoReal: largo}, datos);
  return n;
};

// ── Paletas ───────────────────────────────────────────────────────────────────────────

const BLANCO = '#F1F2F0';
const GRIS_VIENTRE = '#C7CCD1';
const NEGRO = '#151618';
const COLORES_CONTENEDOR = ['#A4452F', '#2F5D8A', '#C7A13A', '#3F7A5A', '#8D9297', '#D4D2CA', '#6C3F5E', '#B5652B', '#244A6B', '#7A2E2A'];

// ══ CARRETERA ═══════════════════════════════════════════════════════════════════════════

/**
 * Coche eléctrico (berlina tipo Model 3, genérica): 4,69 × 1,85 × 1,44 m, batalla 2,875 m, llanta 18" (neumático de
 * 0,67 m). Medidas públicas; la silueta de la carrocería es aproximada (±3 cm). Techo de cristal entero.
 */
const cocheElectrico = () => {
  const g = new THREE.Group();
  const pintura = carroceria('#9C1C22');
  poner(g, gLoft('coche-cuerpo', [
    {y: -2.345, w: 1.1, zb: 0.5, zt: 0.92, n: 4},
    {y: -2.3, w: 1.5, zb: 0.36, zt: 0.98, n: 5},
    {y: -2.0, w: 1.77, zb: 0.24, zt: 1.02, n: 5},
    {y: -1.3, w: 1.84, zb: 0.17, zt: 1.0, n: 5},
    {y: 0, w: 1.85, zb: 0.16, zt: 0.97, n: 5},
    {y: 1.2, w: 1.85, zb: 0.16, zt: 0.9, n: 5},
    {y: 1.9, w: 1.8, zb: 0.18, zt: 0.81, n: 5},
    {y: 2.25, w: 1.62, zb: 0.24, zt: 0.72, n: 4},
    {y: 2.345, w: 1.2, zb: 0.4, zt: 0.62, n: 3},
  ], 32, 4, undefined, 0.5), pintura);
  // Habitáculo: una sola pieza de cristal (parabrisas, techo y luneta), como el techo panorámico de referencia.
  poner(g, gLoft('coche-cristal', [
    {y: -2.0, w: 1.3, zb: 0.98, zt: 1.02, n: 3.5},
    {y: -1.75, w: 1.42, zb: 0.94, zt: 1.12, n: 3.5},
    {y: -1.0, w: 1.52, zb: 0.88, zt: 1.37, n: 3.5},
    {y: -0.2, w: 1.56, zb: 0.85, zt: 1.44, n: 3.5},
    {y: 0.5, w: 1.6, zb: 0.83, zt: 1.36, n: 3.5},
    {y: 1.2, w: 1.72, zb: 0.8, zt: 0.9, n: 3.5},
  ], 28, 4, undefined, 1), cristal());
  // Retrovisores, faros y ruedas.
  for (const s of [-1, 1]) {
    caja(g, pintura, 0.2, 0.1, 0.11, s * 0.98, 0.98, 0.95);
    // Faros rasgados y piloto trasero corrido.
    const faro = caja(g, luz('#F4F8FF', 3), 0.3, 0.06, 0.045, s * 0.58, 2.2, 0.64);
    faro.rotation.z = s * 0.35;
    caja(g, luz('#E0201C', 2.2), 0.5, 0.04, 0.06, s * 0.52, -2.32, 0.88);
    for (const y of [1.475, -1.4]) {
      pasoRueda(g, 0.4, s * 0.915, y, 0.36);
      rueda(g, 0.334, 0.235, s * 0.84, y, 0.334, metal('#8A9096', 0.35));
    }
  }
  caja(g, lacado('#202225', 0.7), 1.4, 0.06, 0.12, 0, 2.33, 0.3); // toma de aire inferior
  return normalizar(g, 4.69);
};

/**
 * Pickup eléctrico de paneles planos (silueta tipo Cybertruck, genérica): 5,68 × 2,03 × 1,79 m, batalla 3,81 m,
 * neumático de 0,88 m. Acero inoxidable cepillado, línea del techo en triángulo, pasos de rueda trapezoidales.
 */
const pickupElectrico = () => {
  const g = new THREE.Group();
  const acero = metal('#B9BDC1', 0.34, true);
  const fy = 1.75; // eje delantero
  const ry = -2.06; // eje trasero
  const arco = (c: number): [number, number][] => [[c + 0.7, 0.46], [c + 0.48, 0.98], [c - 0.48, 0.98], [c - 0.7, 0.46]];
  const perfil: [number, number][] = [[2.84, 1.02], [2.84, 0.62], [2.56, 0.46], ...arco(fy), ...arco(ry), [-2.6, 0.46], [-2.84, 0.58],
    [-2.84, 1.3], [-0.25, 1.79]];
  const geo = memo('pickup-cuerpo', () => {
    const base = gPerfil('pickup-perfil', perfil, 2.02, 0.02).clone();
    // Costados que se recogen hacia el techo (de 1,0 m de semiancho a 0,63 m arriba).
    const p = base.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = THREE.MathUtils.clamp((p.getZ(i) - 1.0) / 0.79, 0, 1);
      p.setX(i, p.getX(i) * (1 - 0.37 * t));
    }
    base.computeVertexNormals();
    return ao(base, 0.55);
  });
  poner(g, geo, acero);
  const hw = (z: number) => 1.01 * (1 - 0.37 * THREE.MathUtils.clamp((z - 1.0) / 0.79, 0, 1));
  const zDel = (y: number) => 1.02 + (2.84 - y) * (0.77 / 3.09);
  const zTras = (y: number) => 1.79 - (-0.25 - y) * (0.49 / 2.59);
  const vid = cristal();
  // Parabrisas sobre el plano inclinado delantero y ventanillas sobre los costados.
  const p0 = 1.3;
  const p1 = -0.12;
  poligono(g, vid, [[-hw(zDel(p0)) * 0.86, p0, zDel(p0) + 0.012], [hw(zDel(p0)) * 0.86, p0, zDel(p0) + 0.012],
    [hw(zDel(p1)) * 0.9, p1, zDel(p1) + 0.012], [-hw(zDel(p1)) * 0.9, p1, zDel(p1) + 0.012]]);
  for (const s of [-1, 1]) {
    const zb = 1.13;
    const pts: V3[] = [[1.25, zb, 0], [1.25, zDel(1.25) - 0.07, 0], [-0.25, 1.72, 0], [-1.05, zTras(-1.05) - 0.07, 0], [-1.05, zb, 0]]
      .map(([y, z]) => [s * (hw(z) + 0.012), y, z] as V3);
    poligono(g, vid, pts);
    // Barras de luz de lado a lado (rasgo de la clase): blanca delante, roja detrás.
    for (const c of [fy, ry]) {
      pasoRueda(g, 0.52, s * 0.99, c, 0.62);
      rueda(g, 0.44, 0.285, s * 0.88, c, 0.44, metal('#3A3F45', 0.45));
    }
  }
  caja(g, luz('#F2F7FF', 3.2), 1.9, 0.03, 0.035, 0, 2.85, 0.98);
  caja(g, luz('#E3231D', 2.4), 1.9, 0.03, 0.04, 0, -2.85, 1.24);
  // Faldón negro de los bajos.
  caja(g, lacado('#1B1C1E', 0.8), 1.86, 5.0, 0.12, 0, 0.0, 0.42);
  return normalizar(g, 5.68);
};

/**
 * Autobús urbano eléctrico de piso bajo: 12,0 × 2,55 × 3,3 m (con las baterías del techo), batalla 5,9 m, neumático
 * 275/70 R22.5 (0,96 m). Proporciones de un estándar europeo de 12 m; colores genéricos.
 */
const autobus = () => {
  const g = new THREE.Group();
  const blanco = carroceria('#F3F4F2', 0.15);
  const cian = carroceria('#1E7FA6', 0.35);
  poner(g, gLoft('bus-cuerpo', [
    {y: -6.0, w: 2.42, zb: 0.32, zt: 3.0, n: 7},
    {y: -5.9, w: 2.55, zb: 0.3, zt: 3.05, n: 8},
    {y: 5.85, w: 2.55, zb: 0.3, zt: 3.05, n: 8},
    {y: 6.0, w: 2.44, zb: 0.32, zt: 2.98, n: 7},
  ], 40, 2, (_x, _y, z) => (z < 0.85 ? '#1E7FA6' : null), 0.6), blanco);
  const vid = cristal();
  // Banda de ventanas con montantes; puertas dobles (lado derecho); parabrisas de una pieza.
  for (const s of [-1, 1]) {
    caja(g, vid, 0.03, 9.8, 1.45, s * 1.272, -0.75, 1.2);
    for (let y = -5.4; y <= 3.9; y += 1.32) caja(g, blanco, 0.04, 0.09, 1.45, s * 1.28, y, 1.2);
    for (const y of [-2.6, 3.3]) pasoRueda(g, 0.58, s * 1.27, y, 0.5);
    rueda(g, 0.48, 0.3, s * 1.06, 3.3, 0.48, metal('#C5C9CD', 0.35));
    ruedaDoble(g, 0.48, 0.28, s * 1.08, -2.6, 0.48);
    caja(g, lacado('#262A2E', 0.6), 0.04, 9.5, 0.07, s * 1.28, -0.8, 2.72); // canal del techo
  }
  for (const y of [4.6, -0.1]) caja(g, lacado('#22272C', 0.25, 0.4), 0.05, 1.25, 2.3, 1.275, y, 0.4);
  caja(g, vid, 2.3, 0.04, 1.95, 0, 6.0, 0.9);
  caja(g, luz('#FFB341', 2.6), 1.6, 0.03, 0.22, 0, 6.0, 2.68); // indicador de línea (LED ámbar)
  for (const s of [-1, 1]) {
    caja(g, luz('#F4F8FF', 3), 0.32, 0.03, 0.1, s * 0.95, 6.0, 0.62);
    caja(g, luz('#E3231D', 2.2), 0.12, 0.03, 0.42, s * 1.12, -6.0, 0.7);
  }
  caja(g, vid, 1.8, 0.04, 0.9, 0, -6.0, 1.9);
  // Paquetes de baterías y climatización en el techo.
  const techo = lacado('#D9DCDE', 0.5, 0.2);
  cajaR(g, techo, 1.9, 4.6, 0.3, 0.12, 0, 2.2, 3.03);
  cajaR(g, techo, 1.7, 1.8, 0.34, 0.12, 0, -3.6, 3.03);
  return normalizar(g, 12.0);
};

// ── Camión articulado ────────────────────────────────────────────────────────────────

/**
 * Tractora convencional de morro largo (tipo norteamericano con litera, ~7 m) con el frontal en y = yF.
 * Medidas: ancho 2,5 m, alto con deflector 4,05 m. Proporciones aproximadas de una tractora aerodinámica de 2020.
 */
const tractora = (g: THREE.Group, yF: number, color: string) => {
  const pintura = carroceria(color);
  const cromo = metal('#D7DBDE', 0.16);
  const negro = lacado('#202225', 0.65);
  const y = (d: number) => yF - d; // distancia desde el paragolpes
  // Bastidor y largueros.
  caja(g, lacado('#2A2C2F', 0.7, 0.3), 0.9, 7.2, 0.3, 0, y(3.75), 0.85);
  // Capó aerodinámico.
  poner(g, gLoft('tractora-capo', [
    {y: -2.05, w: 2.3, zb: 0.95, zt: 2.25, n: 3, nb: 6},
    {y: -1.0, w: 2.2, zb: 0.85, zt: 2.05, n: 3, nb: 6},
    {y: -0.15, w: 1.95, zb: 0.8, zt: 1.72, n: 3, nb: 6},
    {y: 0, w: 1.6, zb: 0.86, zt: 1.55, n: 3, nb: 6},
  ], 28, 3, undefined, 0.6), pintura, 0, yF, 0);
  // Calandra, paragolpes y faros.
  caja(g, cromo, 1.15, 0.06, 0.62, 0, y(0.02), 0.95);
  for (let k = 0; k < 6; k++) caja(g, negro, 1.0, 0.06, 0.04, 0, y(-0.01), 1.0 + k * 0.1);
  cajaR(g, lacado('#BFC4C8', 0.35, 0.6), 2.45, 0.32, 0.42, 0.08, 0, y(0.05), 0.42);
  for (const s of [-1, 1]) {
    const f = caja(g, luz('#F3F7FF', 3), 0.42, 0.06, 0.12, s * 0.78, y(0.14), 1.16);
    f.rotation.z = s * 0.45;
  }
  // Cabina con parabrisas inclinado, y litera con deflector que enrasa con el semirremolque.
  poner(g, gLoft('tractora-cabina', [
    {y: -3.85, w: 2.48, zb: 1.05, zt: 3.25, n: 6},
    {y: -0.3, w: 2.46, zb: 1.05, zt: 3.25, n: 6},
    {y: 0.1, w: 2.4, zb: 1.05, zt: 2.6, n: 6},
    {y: 0.2, w: 2.32, zb: 1.05, zt: 2.3, n: 6},
  ], 28, 2, undefined, 0.55), pintura, 0, y(2.15), 0);
  poner(g, gLoft('tractora-deflector', [
    {y: -2.0, w: 2.55, zb: 3.0, zt: 4.05, n: 5},
    {y: -0.6, w: 2.52, zb: 3.0, zt: 4.05, n: 5},
    {y: 0.35, w: 2.3, zb: 3.0, zt: 3.3, n: 4},
  ], 24, 3, undefined, 0.8), pintura, 0, y(3.95), 0);
  const vid = cristal();
  poligono(g, vid, [[-1.08, y(2.06), 2.36], [1.08, y(2.06), 2.36], [1.06, y(2.42), 3.06], [-1.06, y(2.42), 3.06]]);
  for (const s of [-1, 1]) {
    caja(g, vid, 0.02, 0.85, 0.62, s * 1.245, y(2.95), 2.3);
    // Retrovisores, depósitos de combustible cromados, escalones y chimeneas.
    barra(g, negro, [s * 1.2, y(2.3), 2.6], [s * 1.45, y(2.2), 2.6], 0.025);
    caja(g, negro, 0.08, 0.14, 0.55, s * 1.47, y(2.2), 2.2);
    cilY(g, cromo, 0.33, 1.25, s * 0.98, y(4.6), 0.82, 20);
    caja(g, lacado('#2D3033', 0.7), 0.25, 0.9, 0.06, s * 1.15, y(2.95), 0.5);
    cilZ(g, cromo, 0.1, 0.1, 2.85, s * 1.13, y(6.0), 1.25, 12);
    // Faldón aerodinámico entre ejes.
    caja(g, pintura, 0.04, 1.6, 0.55, s * 1.24, y(4.4), 0.45);
  }
  // Quinta rueda y ejes: dirección + tándem motriz.
  caja(g, lacado('#1E1F21', 0.5, 0.4), 1.6, 1.3, 0.12, 0, y(6.5), 1.12);
  for (const s of [-1, 1]) {
    rueda(g, 0.525, 0.3, s * 1.06, y(1.05), 0.525, metal('#C9CDD1', 0.25));
    for (const d of [6.1, 7.4]) ruedaDoble(g, 0.525, 0.28, s * 1.1, y(d), 0.525);
  }
};

/**
 * Camión articulado: tractora + semirremolque caja seca de 53 pies (16,15 × 2,6 × 4,1 m). Largo total ≈ 22,2 m (típico
 * en EE. UU.: 21–23 m según la tractora). Caja blanca con postes laterales, faldones aerodinámicos y puertas traseras.
 */
const camionCarga = () => {
  const g = new THREE.Group();
  const L = 22.2;
  tractora(g, L / 2, '#1E3E73');
  const yT = L / 2 - 6.0; // frontal del semirremolque (sobre la quinta rueda)
  const largo = 16.15;
  const yc = yT - largo / 2;
  const blanco = lacado('#EEEFEC', 0.45, 0.05);
  cajaR(g, blanco, 2.6, largo, 2.85, 0.05, 0, yc, 1.22);
  // Postes laterales (una geometría fundida) y largueros superior e inferior.
  const postes = memo('postes-53', () => {
    const piezas: THREE.BufferGeometry[] = [];
    for (let i = 0; i <= 26; i++) for (const s of [-1, 1]) piezas.push(new THREE.BoxGeometry(0.05, 0.08, 2.7).translate(s * 1.315, -largo / 2 + 0.3 + i * 0.6, 1.35));
    return ao(mergeGeometries(piezas)!, 0.85);
  });
  poner(g, postes, lacado('#C9CCCB', 0.4, 0.3), 0, yc, 1.22);
  for (const s of [-1, 1]) {
    caja(g, lacado('#BFC3C5', 0.35, 0.6), 0.06, largo, 0.12, s * 1.31, yc, 1.2);
    caja(g, lacado('#BFC3C5', 0.35, 0.6), 0.06, largo, 0.1, s * 1.31, yc, 3.98);
    caja(g, lacado('#3C4044', 0.6), 0.03, 8.5, 0.72, s * 1.2, yc + 1.5, 0.45); // faldón aerodinámico
  }
  // Puertas traseras: dos hojas, bisagras y barras de cierre, pilotos y parachoques.
  const yr = yT - largo;
  const herraje = metal('#9AA0A5', 0.4);
  caja(g, lacado('#E2E3E0', 0.45), 2.5, 0.04, 2.7, 0, yr - 0.01, 1.28);
  caja(g, lacado('#55595D', 0.6), 0.03, 0.05, 2.7, 0, yr - 0.03, 1.28);
  for (const x of [-0.85, -0.4, 0.4, 0.85]) caja(g, herraje, 0.04, 0.05, 2.6, x, yr - 0.04, 1.32);
  for (const s of [-1, 1]) caja(g, luz('#E3231D', 2.2), 0.22, 0.04, 0.12, s * 1.05, yr - 0.05, 1.32);
  caja(g, lacado('#2B2E31', 0.5, 0.5), 2.3, 0.12, 0.12, 0, yr + 0.2, 0.55);
  // Patas de apoyo y tándem trasero deslizante.
  for (const s of [-1, 1]) {
    caja(g, lacado('#2B2E31', 0.6, 0.4), 0.12, 0.12, 1.0, s * 0.9, yT - 2.6, 0.2);
    for (const d of [1.7, 2.95]) ruedaDoble(g, 0.525, 0.28, s * 1.1, yr + d, 0.525);
  }
  caja(g, lacado('#2B2E31', 0.6, 0.4), 1.0, 4.0, 0.25, 0, yr + 2.3, 0.95);
  return normalizar(g, L);
};

/**
 * Camión cisterna: tractora + semirremolque cisterna de aluminio pulido para combustible (≈ 13 m, 2,4 × 1,9 m de
 * sección elíptica, ~40 m³). Largo total ≈ 19,5 m. Pasarela superior con cuatro bocas de carga y placas naranja.
 */
const camionCisterna = () => {
  const g = new THREE.Group();
  const L = 19.6;
  tractora(g, L / 2, '#A8231F');
  const yT = L / 2 - 6.15;
  const largo = 13.2;
  const yc = yT - largo / 2;
  const alu = metal('#D2D7DC', 0.2);
  poner(g, gLoft('cisterna', [
    {y: -largo / 2, w: 1.6, zb: 1.75, zt: 3.05, n: 2},
    {y: -largo / 2 + 0.12, w: 2.25, zb: 1.48, zt: 3.3, n: 2.2},
    {y: -largo / 2 + 0.35, w: 2.4, zb: 1.42, zt: 3.36, n: 2.2},
    {y: largo / 2 - 0.35, w: 2.4, zb: 1.42, zt: 3.36, n: 2.2},
    {y: largo / 2 - 0.12, w: 2.25, zb: 1.48, zt: 3.3, n: 2.2},
    {y: largo / 2, w: 1.6, zb: 1.75, zt: 3.05, n: 2},
  ], 36, 3, undefined, 0.7), alu, 0, yc, 0);
  // Aros de refuerzo (ligeramente mayores que la virola).
  for (let i = 1; i < 6; i++) poner(g, gLoft('cisterna-aro', [{y: -0.06, w: 2.44, zb: 1.4, zt: 3.38, n: 2.2}, {y: 0.06, w: 2.44, zb: 1.4, zt: 3.38, n: 2.2}],
    36, 1, undefined, 0.8), metal('#AEB4BA', 0.35), 0, yc - largo / 2 + (i * largo) / 6, 0);
  // Pasarela con barandilla abatible y bocas de hombre.
  caja(g, lacado('#8E9499', 0.5, 0.6), 0.6, largo - 1.6, 0.06, 0, yc, 3.36);
  for (let i = 0; i < 4; i++) {
    const yb = yc - largo / 2 + 2.2 + i * 2.95;
    cilZ(g, metal('#C3C8CD', 0.3), 0.3, 0.28, 0.16, 0, yb, 3.38, 18);
    for (const s of [-1, 1]) barra(g, metal('#C3C8CD', 0.3), [s * 0.32, yb - 1.2, 3.42], [s * 0.32, yb - 1.2, 3.85], 0.02);
  }
  for (const s of [-1, 1]) barra(g, metal('#C3C8CD', 0.3), [s * 0.32, yc - largo / 2 + 1.0, 3.85], [s * 0.32, yc + largo / 2 - 1.0, 3.85], 0.02);
  // Placas naranja de mercancía peligrosa (genéricas), cajón de válvulas, guardabarros y ejes.
  for (const yy of [yc - largo / 2 - 0.02, yc + largo / 2 + 0.02]) caja(g, lacado('#E57A1E', 0.5), 0.4, 0.02, 0.3, 0, yy, 2.0);
  for (const s of [-1, 1]) caja(g, lacado('#E57A1E', 0.5), 0.02, 0.4, 0.3, s * 1.21, yc, 2.25);
  caja(g, lacado('#3A3E42', 0.6, 0.4), 2.0, 2.4, 0.5, 0, yc + 0.5, 0.95);
  for (const s of [-1, 1]) {
    for (const d of [1.4, 2.65]) ruedaDoble(g, 0.525, 0.28, s * 1.1, yc - largo / 2 + d, 0.525);
    caja(g, lacado('#2B2E31', 0.6, 0.4), 0.12, 0.12, 1.1, s * 0.9, yT - 2.2, 0.25);
    caja(g, luz('#E3231D', 2.2), 0.04, 0.2, 0.1, s * 1.15, yc - largo / 2 + 0.1, 1.2);
  }
  caja(g, lacado('#2B2E31', 0.6, 0.4), 1.0, largo - 1.0, 0.3, 0, yc, 1.1);
  return normalizar(g, L);
};

/**
 * Volquete minero de 360–400 t (clase Cat 797F, genérico): 15,1 × 9,75 × 7,7 m, neumáticos 59/80R63 de 4,0 m. Caja
 * con visera sobre la cabina, escalera diagonal en el frontal y carga de mineral. Proporciones según ficha pública.
 */
const camionMinero = () => {
  const g = new THREE.Group();
  const amarillo = carroceria('#E6B21A', 0.2);
  const gris = lacado('#3B3E42', 0.6, 0.4);
  // Chasis y tren delantero.
  caja(g, gris, 3.2, 12.0, 1.4, 0, -0.5, 1.6);
  // Cubierta delantera, radiador y cabina (a la izquierda).
  caja(g, amarillo, 7.0, 2.6, 0.35, 0, 5.6, 3.85);
  caja(g, lacado('#24272A', 0.6, 0.2), 3.0, 0.5, 2.2, 0, 6.6, 1.6);
  for (let k = 0; k < 9; k++) caja(g, metal('#8C9196', 0.4), 2.8, 0.06, 0.08, 0, 6.86, 1.8 + k * 0.22);
  cajaR(g, amarillo, 2.3, 2.1, 2.2, 0.12, -2.2, 5.2, 4.2);
  caja(g, cristal(), 2.0, 0.05, 1.0, -2.2, 6.26, 5.15);
  caja(g, cristal(), 0.05, 1.6, 0.95, -3.36, 5.2, 5.15);
  cajaR(g, lacado('#EDEDEA', 0.5), 1.2, 1.4, 1.2, 0.1, 2.2, 5.3, 4.2); // módulo de climatización
  barra(g, lacado('#2A2C2E', 0.5, 0.5), [-3.3, 6.75, 0.6], [2.8, 6.75, 3.9], 0.08); // escalera diagonal
  for (let k = 0; k < 6; k++) caja(g, gris, 0.7, 0.4, 0.05, -2.8 + k * 1.05, 6.75, 0.95 + k * 0.55);
  for (const x of [-3.45, 3.45]) for (const z of [4.2, 5.2]) barra(g, lacado('#E6B21A', 0.5), [x, 4.4, z], [x, 6.85, z], 0.04);
  for (const s of [-1, 1]) caja(g, luz('#F3F7FF', 3), 0.5, 0.05, 0.22, s * 2.6, 6.9, 3.45);
  // Caja de volteo: perfil lateral con la visera que cubre la cabina; mineral asomando.
  const perfil: [number, number][] = [[7.4, 7.6], [7.4, 7.2], [5.4, 6.9], [4.2, 4.3], [-5.6, 3.3], [-7.4, 4.4], [-7.4, 6.4], [3.6, 6.8]];
  poner(g, memo('minero-caja', () => ao(gPerfil('minero-perfil', perfil, 8.9, 0.08).clone(), 0.5)), amarillo);
  for (const s of [-1, 1]) caja(g, amarillo, 0.25, 11.0, 0.35, s * 4.5, -0.6, 6.1); // largueros superiores
  poner(g, gLoft('minero-carga', [
    {y: -6.9, w: 7.6, zb: 5.6, zt: 6.6, n: 3},
    {y: -2.5, w: 8.2, zb: 5.8, zt: 8.0, n: 2.2},
    {y: 1.8, w: 8.0, zb: 5.9, zt: 7.4, n: 2.2},
    {y: 3.4, w: 6.8, zb: 6.0, zt: 6.9, n: 3},
  ], 28, 3, undefined, 0.8), lacado('#8A6A4E', 0.98, 0));
  for (const s of [-1, 1]) {
    rueda(g, 2.0, 1.5, s * 3.2, 4.25, 2.0, lacado('#E6B21A', 0.5, 0.2));
    ruedaDoble(g, 2.0, 1.45, s * 4.15, -2.95, 2.0);
    caja(g, lacado('#E6B21A', 0.5, 0.2), 1.7, 2.6, 0.2, s * 3.2, 4.25, 4.1); // guardabarros
  }
  return normalizar(g, 15.1);
};

// ══ FERROCARRIL ═══════════════════════════════════════════════════════════════════════════

/** Vía: balasto en trapecio, traviesas cada 0,6 m (una geometría) y dos carriles (ancho 1,435 m). */
const via = (g: THREE.Group, largo: number) => {
  poner(g, memo(`balasto${largo}`, () => {
    const b = [[-2.2, -largo / 2, 0], [2.2, -largo / 2, 0], [2.2, largo / 2, 0], [-2.2, largo / 2, 0]];
    const t = [[-1.6, -largo / 2, 0.42], [1.6, -largo / 2, 0.42], [1.6, largo / 2, 0.42], [-1.6, largo / 2, 0.42]];
    const caras = [[t[0], t[1], t[2], t[3]], [b[0], b[1], t[1], t[0]], [b[1], b[2], t[2], t[1]], [b[2], b[3], t[3], t[2]], [b[3], b[0], t[0], t[3]]];
    const pos: number[] = [];
    for (const [p, q, r, s] of caras) pos.push(...p, ...q, ...r, ...p, ...r, ...s);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    return ao(geo, 0.7);
  }), lacado('#8B8379', 0.98, 0));
  poner(g, memo(`traviesas${largo}`, () => {
    const piezas: THREE.BufferGeometry[] = [];
    for (let y = -largo / 2 + 0.3; y < largo / 2; y += 0.6) piezas.push(new THREE.BoxGeometry(2.6, 0.25, 0.16).translate(0, y, 0.5));
    return ao(mergeGeometries(piezas)!, 0.8);
  }), lacado('#6E6862', 0.9, 0));
  for (const s of [-1, 1]) caja(g, metal('#A9AEB3', 0.35), 0.08, largo, 0.16, s * 0.7175, 0, 0.58);
};
const Z_CARRIL = 0.74;

/** Bogie: bastidor oscuro y ejes (ruedas de radio r, separados paso). */
const bogie = (g: THREE.Group, y: number, ejes: number, r: number, paso: number) => {
  const gris = lacado('#2C2F33', 0.6, 0.4);
  for (const s of [-1, 1]) caja(g, gris, 0.18, paso * (ejes - 1) + 1.0, 0.45, s * 0.92, y, Z_CARRIL + r * 0.55);
  for (let k = 0; k < ejes; k++) {
    const yy = y + (k - (ejes - 1) / 2) * paso;
    for (const s of [-1, 1]) cilX(g, metal('#5B6066', 0.45), r, 0.14, s * 0.72, yy, Z_CARRIL + r, 16);
    cilX(g, gris, 0.08, 1.5, 0, yy, Z_CARRIL + r, 8);
  }
};

/** Contenedor ISO con costados corrugados (una geometría por tamaño; el color, en el material). */
const gContenedor = (largo: number, alto: number) => memo(`cont${largo}|${alto}`, () => {
  const piezas: THREE.BufferGeometry[] = [new THREE.BoxGeometry(2.42, largo, alto).translate(0, 0, alto / 2)];
  for (let y = -largo / 2 + 0.25; y < largo / 2 - 0.2; y += 0.3) {
    for (const s of [-1, 1]) piezas.push(new THREE.BoxGeometry(0.04, 0.12, alto - 0.18).translate(s * 1.22, y, alto / 2));
  }
  // Puertas: cuatro barras de cierre en un extremo; marcos de esquina.
  for (const x of [-0.75, -0.3, 0.3, 0.75]) piezas.push(new THREE.BoxGeometry(0.05, 0.05, alto - 0.2).translate(x, -largo / 2 - 0.02, alto / 2));
  for (const s of [-1, 1]) for (const t of [-1, 1]) piezas.push(new THREE.BoxGeometry(0.12, 0.12, alto).translate(s * 1.17, t * (largo / 2 - 0.06), alto / 2));
  return ao(mergeGeometries(piezas.map((p) => p.toNonIndexed()))!, 0.7);
});
const contenedor = (g: THREE.Group, largo: number, alto: number, color: string, x: number, y: number, z: number) =>
  poner(g, gContenedor(largo, alto), lacado(color, 0.7, 0.15), x, y, z);

/**
 * Locomotora diésel-eléctrica de mercancías (clase ES44AC/SD70, genérica): 22,3 × 3,1 × 4,7 m, dos bogies de tres ejes
 * (rueda de 1,07 m). Cabina adelantada con morro corto, capó largo con radiadores en la cola.
 */
const locomotora = (g: THREE.Group, yc: number) => {
  const naranja = carroceria('#D9661E', 0.25);
  const negro = lacado('#1F2124', 0.6, 0.3);
  const y = (d: number) => yc + d;
  caja(g, negro, 3.1, 22.3, 0.35, 0, y(0), Z_CARRIL + 1.15); // bastidor y pasarelas
  cajaR(g, lacado('#2A2D30', 0.6, 0.3), 2.2, 7.5, 1.0, 0.2, 0, y(-0.4), Z_CARRIL + 0.3); // depósito de combustible
  for (const d of [-6.9, 6.9]) bogie(g, y(d), 3, 0.53, 2.0);
  // Capó largo y sección de radiadores (más ancha, con las aletas).
  cajaR(g, naranja, 2.55, 14.2, 2.95, 0.12, 0, y(-3.2), Z_CARRIL + 1.5);
  cajaR(g, naranja, 3.05, 3.9, 3.15, 0.1, 0, y(-9.0), Z_CARRIL + 1.5);
  for (const d of [-10.2, -9.0, -7.8]) cilZ(g, lacado('#33373B', 0.5, 0.5), 0.62, 0.62, 0.08, 0, y(d), Z_CARRIL + 4.65, 20);
  for (const d of [-1.5, -0.6]) cilZ(g, lacado('#33373B', 0.5, 0.4), 0.18, 0.2, 0.4, 0, y(d), Z_CARRIL + 4.45, 10);
  for (let d = -6.6; d < 2.5; d += 0.9) for (const s of [-1, 1]) caja(g, lacado('#9E4815', 0.6), 0.02, 0.5, 1.5, s * 1.28, y(d), Z_CARRIL + 2.4);
  // Cabina con parabrisas, morro corto y franjas reflectantes.
  cajaR(g, naranja, 3.05, 3.0, 3.25, 0.15, 0, y(5.6), Z_CARRIL + 1.5);
  cajaR(g, lacado('#EEEEEA', 0.5), 2.9, 2.9, 0.18, 0.06, 0, y(5.6), Z_CARRIL + 4.72);
  poner(g, gPerfil('loco-morro', [[0, 0], [2.6, 0], [2.6, 1.15], [1.9, 1.65], [0, 1.75]], 2.7, 0.08), naranja, 0, y(7.1), Z_CARRIL + 1.5);
  const vid = cristal();
  poligono(g, vid, [[-1.4, y(7.12), Z_CARRIL + 3.55], [-0.1, y(7.12), Z_CARRIL + 3.55], [-0.1, y(7.12), Z_CARRIL + 4.45], [-1.4, y(7.12), Z_CARRIL + 4.45]]);
  poligono(g, vid, [[0.1, y(7.12), Z_CARRIL + 3.55], [1.4, y(7.12), Z_CARRIL + 3.55], [1.4, y(7.12), Z_CARRIL + 4.45], [0.1, y(7.12), Z_CARRIL + 4.45]]);
  for (const s of [-1, 1]) {
    caja(g, vid, 0.02, 1.4, 0.8, s * 1.535, y(5.5), Z_CARRIL + 3.6);
    caja(g, lacado('#F2EFE6', 0.4), 0.02, 13.5, 0.18, s * 1.285, y(-3.0), Z_CARRIL + 1.75);
    caja(g, luz('#FFF6D8', 3.5), 0.18, 0.04, 0.14, s * 0.95, y(9.73), Z_CARRIL + 1.85); // luces de cuneta
    barra(g, lacado('#E8C21E', 0.5), [s * 1.5, y(-11), Z_CARRIL + 2.4], [s * 1.5, y(4.0), Z_CARRIL + 2.4], 0.03);
  }
  caja(g, luz('#FFF6D8', 3.5), 0.5, 0.04, 0.16, 0, y(7.1), Z_CARRIL + 4.55);
  caja(g, lacado('#2F3235', 0.5, 0.5), 2.6, 0.4, 0.35, 0, y(10.95), Z_CARRIL + 1.05); // quitapiedras
};

/** Vagón plataforma de doble pila (well car, ~21 m): contenedor de 40' abajo y de 53' (doméstico) arriba. */
const vagonDoblePila = (g: THREE.Group, yc: number, colores: [string, string]) => {
  const gris = lacado('#4C5156', 0.65, 0.3);
  for (const s of [-1, 1]) caja(g, gris, 0.3, 19.6, 1.3, s * 1.42, yc, Z_CARRIL + 0.7);
  caja(g, gris, 2.6, 18.4, 0.15, 0, yc, Z_CARRIL + 0.55);
  for (const d of [-9.4, 9.4]) {
    caja(g, gris, 3.0, 1.6, 0.6, 0, yc + d, Z_CARRIL + 1.0);
    bogie(g, yc + d, 2, 0.42, 1.75);
  }
  contenedor(g, 12.19, 2.59, colores[0], 0, yc, Z_CARRIL + 0.7);
  contenedor(g, 16.15, 2.9, colores[1], 0, yc, Z_CARRIL + 3.31);
};

/** Tolva abierta para carbón (≈ 16,3 × 3,2 × 3,9 m), tres tolvas inclinadas y la carga en caballón. */
const vagonTolva = (g: THREE.Group, yc: number) => {
  const cuerpo = lacado('#6B3A2C', 0.75, 0.25);
  caja(g, lacado('#2C2F33', 0.6, 0.4), 1.0, 16.3, 0.3, 0, yc, Z_CARRIL + 1.0);
  cajaR(g, cuerpo, 3.2, 15.4, 2.2, 0.06, 0, yc, Z_CARRIL + 1.9);
  for (const d of [-4.6, 0, 4.6]) {
    poner(g, memo('tolva-boca', () => {
      const geo = new THREE.CylinderGeometry(1.5, 0.45, 1.3, 4, 1).rotateY(Math.PI / 4).rotateX(Math.PI / 2).translate(0, 0, 0.65);
      geo.scale(1.35, 1.0, 1);
      return geo;
    }), cuerpo, 0, yc + d, Z_CARRIL + 0.6);
  }
  for (let d = -7; d <= 7; d += 1.4) for (const s of [-1, 1]) caja(g, lacado('#5A3024', 0.7, 0.3), 0.04, 0.12, 2.1, s * 1.62, yc + d, Z_CARRIL + 1.95);
  poner(g, gLoft('carbon', [
    {y: -7.5, w: 3.0, zb: 3.9, zt: 4.1, n: 3}, {y: -6.5, w: 3.1, zb: 3.9, zt: 4.75, n: 2}, {y: 6.5, w: 3.1, zb: 3.9, zt: 4.75, n: 2},
    {y: 7.5, w: 3.0, zb: 3.9, zt: 4.1, n: 3},
  ], 18, 2, undefined, 0.75), lacado('#1D1D1F', 0.95, 0), 0, yc, Z_CARRIL);
  for (const d of [-6.8, 6.8]) bogie(g, yc + d, 2, 0.42, 1.75);
};

/** Tren de mercancías: locomotora + dos vagones de doble pila + dos tolvas de carbón, sobre su vía (≈ 103 m). */
const trenMercancias = () => {
  const g = new THREE.Group();
  const L = 103;
  via(g, L + 4);
  let y = L / 2 - 11.15;
  locomotora(g, y);
  y -= 11.15 + 0.9 + 10.5;
  vagonDoblePila(g, y, ['#2F5D8A', '#C7A13A']);
  y -= 21.9;
  vagonDoblePila(g, y, ['#A4452F', '#D4D2CA']);
  y -= 10.5 + 0.9 + 8.15;
  vagonTolva(g, y);
  y -= 17.2;
  vagonTolva(g, y);
  return normalizar(g, L);
};

/**
 * Tren de alta velocidad (morro largo tipo Shinkansen N700, genérico): composición corta de tres coches,
 * 27,35 + 25 + 27,35 m, ancho 3,38 m, alto 3,6 m sobre carril; morro aerodinámico de ~10,7 m. Total ≈ 80 m.
 */
const trenAltaVelocidad = () => {
  const g = new THREE.Group();
  const L = 80.5;
  via(g, L + 4);
  const blanco = carroceria('#F4F5F3', 0.1);
  const azul = carroceria('#1F4FA0', 0.35);
  const z0 = Z_CARRIL;
  const seccion = (y: number): Est => ({y, w: 3.38, zb: z0 + 0.45, zt: z0 + 3.6, n: 3.5, nb: 6});
  const coche = (yc: number, largo: number, morro: 0 | 1 | -1) => {
    const ext = largo / 2;
    if (morro === 0) {
      poner(g, gLoft('ave-medio', [seccion(-ext), seccion(ext)], 36, 1, undefined, 0.6), blanco, 0, yc, 0);
    } else {
      // Morro en y > 0 (se refleja para la cola). s = distancia desde la punta.
      const est: Est[] = [
        {y: -ext, w: 3.38, zb: z0 + 0.45, zt: z0 + 3.6, n: 3.5, nb: 6},
        {y: ext - 10.7, w: 3.38, zb: z0 + 0.45, zt: z0 + 3.6, n: 3.5, nb: 6},
        {y: ext - 8.4, w: 3.38, zb: z0 + 0.45, zt: z0 + 3.38, n: 3.2, nb: 6},
        {y: ext - 6.8, w: 3.36, zb: z0 + 0.45, zt: z0 + 2.78, n: 2.8, nb: 6},
        {y: ext - 5.0, w: 3.2, zb: z0 + 0.45, zt: z0 + 1.98, n: 2.5, nb: 5},
        {y: ext - 2.6, w: 2.75, zb: z0 + 0.46, zt: z0 + 1.42, n: 2.4, nb: 4},
        {y: ext - 0.7, w: 1.6, zb: z0 + 0.5, zt: z0 + 1.0, n: 2.2, nb: 3},
        {y: ext, w: 0.25, zb: z0 + 0.62, zt: z0 + 0.78, n: 2},
      ];
      const geo = gLoft(`ave-morro${largo}`, est, 40, 4, (x, yy, z) => {
        const s = ext - yy;
        // Parabrisas de la cabina sobre la joroba del morro.
        if (s > 5.3 && s < 7.7 && z > z0 + 2.0 && Math.abs(x) < 1.25) return '#141C25';
        if (s < 9.5 && z < z0 + 1.55 && z > z0 + 1.2) return '#1F4FA0';
        return null;
      }, 0.6);
      const o = poner(g, geo, blanco, 0, yc, 0);
      if (morro === -1) o.scale.y = -1;
      for (const s of [-1, 1]) caja(g, luz('#F3F8FF', 3), 0.32, 0.25, 0.08, s * 0.62, yc + morro * (ext - 1.25), z0 + 1.15);
    }
    // Franja azul y ventanas en la parte de sección constante.
    const y0 = morro === 1 ? -ext + 0.6 : morro === -1 ? -ext + 10.0 : -ext + 0.6;
    const y1 = morro === 1 ? ext - 10.0 : ext - 0.6;
    for (const s of [-1, 1]) {
      const largoF = y1 - y0;
      caja(g, azul, 0.03, largoF, 0.32, s * 1.69, yc + (y0 + y1) / 2, z0 + 1.2);
      caja(g, azul, 0.03, largoF, 0.06, s * 1.69, yc + (y0 + y1) / 2, z0 + 1.62);
      for (let yy = y0 + 1.6; yy < y1 - 1.2; yy += 1.04) caja(g, cristal(), 0.04, 0.62, 0.52, s * 1.68, yc + yy, z0 + 2.1);
      for (const yy of [y0 + 0.6, y1 - 0.6]) caja(g, lacado('#C8CCD0', 0.4), 0.03, 0.85, 1.9, s * 1.69, yc + yy, z0 + 0.9);
    }
    for (const d of [-ext + 3.0, ext - 3.0]) bogie(g, yc + d, 2, 0.43, 2.5);
  };
  coche(L / 2 - 13.675, 27.35, 1);
  coche(0, 25, 0);
  coche(-L / 2 + 13.675, 27.35, -1);
  // Fuelles entre coches y pantógrafo con su carenado en el coche central.
  for (const s of [-1, 1]) poner(g, gLoft('fuelle', [{y: -0.3, w: 3.0, zb: z0 + 0.6, zt: z0 + 3.4, n: 3.5}, {y: 0.3, w: 3.0, zb: z0 + 0.6, zt: z0 + 3.4, n: 3.5}],
    24, 1, undefined, 0.6), lacado('#2E3236', 0.85), 0, s * 12.8, 0);
  cajaR(g, lacado('#DDE0E2', 0.4, 0.3), 1.2, 3.6, 0.35, 0.15, 0, 4.0, z0 + 3.55);
  const panto = metal('#7E858C', 0.4);
  barra(g, panto, [0, 3.0, z0 + 3.9], [0, 4.2, z0 + 4.6], 0.05);
  barra(g, panto, [0, 4.2, z0 + 4.6], [0, 3.6, z0 + 5.0], 0.04);
  caja(g, panto, 1.6, 0.12, 0.06, 0, 3.6, z0 + 5.0);
  return normalizar(g, L);
};

// ══ AVIACIÓN ═════════════════════════════════════════════════════════════════════════════

/** Ala por secciones a lo largo de la envergadura (x): [x, borde de ataque en y, cuerda, z, espesor]. */
const gAla = (clave: string, secciones: [number, number, number, number, number][]) => memo(`ala${clave}`, () => {
  const est: Est[] = secciones.map(([x, ba, cuerda, z, esp]) => ({y: x, w: cuerda, x: -(ba - cuerda / 2), zb: z - esp / 2, zt: z + esp / 2, n: 2}));
  const geo = gLoft(`alaL${clave}`, est, 16, 2, undefined, 0.85).clone();
  // El loft avanza en y; se gira para que la envergadura quede en x (y_loft → x, x_loft → −y).
  return geo.rotateZ(-Math.PI / 2);
});

/** Góndola de motor turbofán (torno a lo largo de y) con boca cromada y tobera oscura; frontal en y = largo. */
const gGondola = (r: number, largo: number) => memo(`gondola${r}|${largo}`, () => {
  const p = [[0.02, -0.12], [0.3, -0.06], [0.38, 0], [0.5, 0.0], [0.56, 0.12], [0.78, 0.3], [0.86, 0.33], [0.95, 0.38], [1.0, 0.62],
    [0.97, 0.88], [0.9, 0.97], [0.84, 1.0], [0.74, 1.0]].map(([a, b]) => new THREE.Vector2(a * r, b * largo));
  const geo = new THREE.LatheGeometry(p, 28);
  colorear(geo, (_x, y) => (y > largo * 0.955 ? '#AEB4BA' : y < largo * 0.3 ? '#6A7076' : null));
  return ao(geo, 0.75);
});

type OpcionesAvion = {
  largo: number; envergadura: number; radio: number; motores: number[]; rMotor: number; lMotor: number;
  /** Distancia del morro al borde de ataque en la raíz del ala. */
  raizAla: number; cuerdaRaiz: number; cuerdaPunta: number; flecha: number; diedro: number;
  joroba?: boolean; ventanillas: boolean; aleta: boolean; clave: string;
};

/** Avión de reacción de fuselaje ancho (librea neutra: blanco con vientre gris). */
const avion = (o: OpcionesAvion) => {
  const g = new THREE.Group();
  const L = o.largo;
  const R = o.radio;
  const yN = L / 2; // morro
  const blanco = carroceria(BLANCO, 0.05);
  const s = (d: number) => yN - d; // distancia desde el morro → y
  const fuselaje: Est[] = [
    {y: s(0), w: 0.3, zb: -0.75, zt: -0.45},
    {y: s(0.9), w: R * 0.85, zb: -R * 0.55, zt: R * 0.18},
    {y: s(2.8), w: R * 1.42, zb: -R * 0.82, zt: R * 0.55},
    {y: s(5.5), w: R * 1.82, zb: -R * 0.95, zt: R * 0.82},
    {y: s(9.5), w: R * 2, zb: -R, zt: R},
    {y: s(L * 0.66), w: R * 2, zb: -R, zt: R},
    {y: s(L * 0.76), w: R * 1.8, zb: -R * 0.62, zt: R * 0.97},
    {y: s(L * 0.88), w: R * 1.15, zb: R * -0.02, zt: R * 0.86},
    {y: s(L * 0.97), w: R * 0.42, zb: R * 0.38, zt: R * 0.66},
    {y: s(L), w: R * 0.16, zb: R * 0.47, zt: R * 0.55},
  ];
  // Vientre gris claro; cristales de la cabina de vuelo; costura de la puerta de morro en el carguero.
  poner(g, gLoft(`fuselaje-${o.clave}`, fuselaje, 40, 4, (x, y, z) => {
    const d = yN - y;
    if (o.joroba && d > 6.6 && d < 6.85 && z < R * 0.9) return '#7D848B';
    if (!o.joroba && d > 2.3 && d < 4.1 && z > R * 0.14 && z < R * 0.45 && Math.abs(x) < R * 0.78) return '#151B22';
    return z < -R * 0.42 ? GRIS_VIENTRE : null;
  }, 0.78), blanco);
  if (o.joroba) {
    // Cubierta superior corta del 747 carguero: joroba hasta ~1/3 de la eslora, con la cabina de vuelo arriba.
    poner(g, gLoft(`joroba-${o.clave}`, [
      {y: s(3.5), w: R * 0.6, zb: 0, zt: R * 0.7},
      {y: s(6.5), w: R * 1.3, zb: 0, zt: R * 1.28},
      {y: s(10), w: R * 1.36, zb: 0, zt: R * 1.46},
      {y: s(24), w: R * 1.36, zb: 0, zt: R * 1.46},
      {y: s(31), w: R * 1.2, zb: 0, zt: R * 1.02},
      {y: s(34), w: R * 0.9, zb: 0, zt: R * 0.92},
    ], 32, 3, (x, y, z) => {
      const d = yN - y;
      return d > 6.6 && d < 8.1 && z > R * 1.2 && Math.abs(x) < R * 0.55 ? '#151B22' : null;
    }, 0.95), blanco);
  }
  // Ventanillas (una geometría) y puertas.
  if (o.ventanillas) {
    const zV = R * 0.3;
    const xV = Math.sqrt(R * R - zV * zV) + 0.015;
    poner(g, memo(`ventanillas-${o.clave}`, () => {
      const piezas: THREE.BufferGeometry[] = [];
      for (let d = 10; d < L * 0.74; d += 0.53) {
        if ([0.2, 0.36, 0.55].some((f) => Math.abs(d - L * f) < 1.4)) continue;
        for (const lado of [-1, 1]) piezas.push(new RoundedBoxGeometry(0.06, 0.26, 0.38, 1, 0.02).translate(lado * xV, s(d), zV));
      }
      return mergeGeometries(piezas)!;
    }), lacado('#1A2129', 0.2, 0.3));
    for (const f of [0.1, 0.2, 0.36, 0.55, 0.72]) {
      for (const lado of [-1, 1]) caja(g, lacado('#D4D8DB', 0.5), 0.05, 1.07, 1.9, lado * (xV - 0.01), s(L * f), zV - 1.2);
    }
  } else {
    // Puerta lateral de carga (popa izquierda) del carguero.
    caja(g, lacado('#D5D9DC', 0.5), 0.05, 4.0, 3.1, -(R - 0.08), s(L * 0.66), -R * 0.55);
  }
  // Carenado ventral del encastre del ala.
  poner(g, gLoft(`carenado-${o.clave}`, [
    {y: s(o.raizAla - 3), w: R * 1.2, zb: -R * 0.9, zt: -R * 0.3},
    {y: s(o.raizAla + 2), w: R * 1.75, zb: -R * 1.18, zt: -R * 0.2},
    {y: s(o.raizAla + o.cuerdaRaiz + 1), w: R * 1.7, zb: -R * 1.12, zt: -R * 0.2},
    {y: s(o.raizAla + o.cuerdaRaiz + 6), w: R * 1.0, zb: -R * 0.9, zt: -R * 0.3},
  ], 24, 3, () => GRIS_VIENTRE, 0.8), blanco);
  // Alas con flecha, diedro y estrechamiento; winglets curvos (opcional).
  const semi = o.envergadura / 2;
  const tg = Math.tan((o.flecha * Math.PI) / 180);
  const dz = Math.tan((o.diedro * Math.PI) / 180);
  const yRaiz = s(o.raizAla);
  const quiebro = semi * 0.32;
  const alaGeo = gAla(o.clave, [
    [0, yRaiz + 1, o.cuerdaRaiz + 1.5, -R * 0.62, o.cuerdaRaiz * 0.13],
    [R, yRaiz - R * tg * 0.6, o.cuerdaRaiz, -R * 0.6, o.cuerdaRaiz * 0.12],
    [quiebro, yRaiz - quiebro * tg, o.cuerdaRaiz * 0.62, -R * 0.6 + (quiebro - R) * dz, o.cuerdaRaiz * 0.07],
    [semi - 0.4, yRaiz - (semi - 0.4) * tg, o.cuerdaPunta, -R * 0.6 + (semi - R) * dz, o.cuerdaPunta * 0.11],
    [semi, yRaiz - semi * tg - 0.3, o.cuerdaPunta * 0.6, -R * 0.6 + (semi - R) * dz, o.cuerdaPunta * 0.06],
  ]);
  const gris = lacado('#D7DADD', 0.45, 0.1);
  const zPunta = -R * 0.6 + (semi - R) * dz;
  const yPunta = yRaiz - semi * tg;
  for (const lado of [-1, 1]) {
    const a = poner(g, alaGeo, gris);
    a.scale.x = lado;
    if (o.aleta) {
      const w = poner(g, gPerfil(`winglet-${o.clave}`, [[0, 0], [-o.cuerdaPunta * 0.95, 0], [-o.cuerdaPunta * 1.25, 4.2], [-o.cuerdaPunta * 0.85, 4.4]], 0.22, 0.05),
        blanco, lado * (semi - 0.15), yPunta + 0.1, zPunta);
      w.rotation.y = lado * 0.32;
    }
    // Luces de navegación: verde a estribor, roja a babor; destellos blancos en las puntas.
    esfera(g, luz(lado > 0 ? '#36FF7A' : '#FF2A2A', 4), 0.22, lado * (semi + 0.05), yPunta - 0.2, zPunta + 0.05);
    // Carenados de los rieles de los flaps (tres por ala).
    for (const f of [0.3, 0.5, 0.7]) {
      const xs = semi * f;
      const cuerda = o.cuerdaRaiz + (o.cuerdaPunta - o.cuerdaRaiz) * Math.min(1, (xs - R) / (semi - R)) * 1.15;
      const yb = yRaiz - xs * tg - cuerda * 0.62;
      poner(g, gLoft('carril-flap', [{y: -2.6, w: 0.42, zb: -0.55, zt: 0, n: 2}, {y: 0, w: 0.5, zb: -0.7, zt: 0, n: 2}, {y: 1.6, w: 0.2, zb: -0.2, zt: 0, n: 2}],
        12, 3, () => '#BFC4C9', 0.8), gris, lado * xs, yb, -R * 0.6 + (xs - R) * dz - 0.2);
    }
    // Motores bajo el ala, adelantados respecto al borde de ataque, con su pilón.
    for (const xm of o.motores) {
      const yBA = yRaiz - xm * tg;
      const zAla = -R * 0.6 + (xm - R) * dz;
      const yFrente = yBA + o.lMotor * 0.62;
      const zM = zAla - o.rMotor * 1.15;
      poner(g, gGondola(o.rMotor, o.lMotor), blanco, lado * xm, yFrente - o.lMotor, zM);
      // Fan oscuro con cono cromado.
      cilY(g, lacado('#202428', 0.5, 0.6), o.rMotor * 0.84, 0.1, lado * xm, yFrente - o.lMotor * 0.05, zM, 24);
      poner(g, memo(`cono${o.rMotor}`, () => new THREE.ConeGeometry(o.rMotor * 0.26, o.rMotor * 0.5, 16)), metal('#C9CED2', 0.2),
        lado * xm, yFrente - o.lMotor * 0.05 + o.rMotor * 0.24, zM);
      poner(g, gPerfil(`pilon-${o.clave}`, [[0, 0], [o.lMotor * 0.95, 0], [o.lMotor * 0.55, o.rMotor * 1.3], [-o.lMotor * 0.2, o.rMotor * 1.25]],
        0.5, 0.05), blanco, lado * xm, yFrente - o.lMotor * 0.98, zM + o.rMotor * 0.7);
    }
  }
  // Deriva y estabilizadores.
  const yCola = s(L * 0.8);
  const hDeriva = R * 3.0;
  poner(g, gPerfil(`deriva-${o.clave}`, [[0, 0], [-L * 0.17, R * 0.1], [-L * 0.205, hDeriva], [-L * 0.155, hDeriva]], 0.7, 0.12),
    blanco, 0, yCola, R * 0.75);
  esfera(g, luz('#FFFFFF', 3), 0.2, 0, s(L) - 0.1, R * 0.52);
  esfera(g, luz('#FF3B30', 4), 0.18, 0, s(L * 0.45), R + 0.12);
  esfera(g, luz('#FF3B30', 4), 0.18, 0, s(L * 0.45), -R * 1.18);
  const semiCola = o.envergadura * 0.17;
  const estab = gAla(`estab-${o.clave}`, [
    [0, yCola - L * 0.04, L * 0.1, R * 0.45, 0.6],
    [semiCola, yCola - L * 0.04 - semiCola * Math.tan(0.66), L * 0.032, R * 0.45 + semiCola * 0.12, 0.2],
  ]);
  for (const lado of [-1, 1]) poner(g, estab, gris).scale.x = lado;
  return normalizar(g, L, {vuela: true});
};

/**
 * Avión de pasajeros de fuselaje ancho, birreactor (clase 777-300ER / A350-1000, genérico): 73,9 m de largo, 64,8 m de
 * envergadura, fuselaje de 6,2 m, flecha 31,6°; dos turbofán de góndola de ~4,1 m. Winglets curvos de tipo A350.
 */
const avionPasajeros = () => avion({clave: 'pax', largo: 73.9, envergadura: 64.8, radio: 3.1, motores: [9.8], rMotor: 2.05, lMotor: 7.3,
  raizAla: 25.5, cuerdaRaiz: 13.5, cuerdaPunta: 2.6, flecha: 31.6, diedro: 6, ventanillas: true, aleta: true});

/**
 * Avión de carga (clase 747-8F, genérico): 76,3 m de largo, 68,4 m de envergadura, cuatro motores, cubierta superior
 * corta (joroba) y puerta de morro abatible (se marca la costura). Sin ventanillas en la cabina principal.
 */
const avionCarga = () => avion({clave: 'carga', largo: 76.3, envergadura: 68.4, radio: 3.25, motores: [11.9, 21.1], rMotor: 1.6,
  lMotor: 5.6, raizAla: 27.5, cuerdaRaiz: 15.0, cuerdaPunta: 3.0, flecha: 37.5, diedro: 7, joroba: true, ventanillas: false, aleta: false});

// ══ PUERTO ═══════════════════════════════════════════════════════════════════════════════

const ROJO_GRUA = '#B8352B';

/**
 * Grúa pórtico de muelle (STS, ship-to-shore, clase post-Panamax): ancho de vía 30,5 m, pórtico de 27 m entre patas,
 * pluma a 47 m sobre el carril con 65 m de alcance al agua y 25 m de retroalcance; vértice del bastidor en A a ~80 m.
 * Agua hacia +y. Medidas típicas de fabricante (±10 %). Origen en el carril del lado del agua.
 */
const construirGrua = () => {
  const g = new THREE.Group();
  const rojo = lacado(ROJO_GRUA, 0.55, 0.25);
  const blanco = lacado('#ECEDEA', 0.5, 0.1);
  const gris = lacado('#3A3E42', 0.6, 0.4);
  const yA = 0; // carril del lado del agua
  const yT = -30.5; // carril de tierra
  const xP = 13.5;
  const zP = 47; // pluma
  // Patas, vigas de pórtico y de sillín, y cruces de san Andrés en los costados.
  for (const x of [-xP, xP]) {
    for (const y of [yA, yT]) {
      caja(g, gris, 2.0, 3.4, 1.6, x, y, 0); // boje de traslación
      caja(g, rojo, 1.7, 1.7, zP, x, y, 1.6);
    }
    caja(g, rojo, 1.4, 30.5, 2.2, x, (yA + yT) / 2, 14);
    barra(g, rojo, [x, yA, 16.2], [x, yT, zP - 1], 0.45);
    barra(g, rojo, [x, yT, 16.2], [x, yA, zP - 1], 0.45);
  }
  for (const y of [yA, yT]) caja(g, rojo, 27, 1.6, 2.2, 0, y, 14);
  // Vigas de la pluma: dos cajones paralelos del retroalcance a la punta, con riostras.
  for (const x of [-xP, xP]) caja(g, rojo, 1.6, 30.5 + 4, 3.2, x, (yA + yT) / 2, zP + 1.6);
  for (const x of [-3.2, 3.2]) {
    caja(g, rojo, 1.5, 65 + 25 + 30.5, 3.6, x, (65 + (yT - 25)) / 2, zP);
    caja(g, rojo, 1.0, 12, 2.2, x, 59, zP + 3.6);
  }
  for (let y = yT - 22; y < 63; y += 9) caja(g, rojo, 6.4, 0.7, 0.8, 0, y, zP + 2.8);
  for (const y of [yA, yT]) caja(g, rojo, 27, 1.8, 2.0, 0, y, zP + 0.4);
  // Bastidor en A y tirantes delanteros y traseros.
  const apice: V3 = [0, -9, 80];
  for (const x of [-xP, xP]) {
    barra(g, rojo, [x, yA, zP + 3], [x * 0.25, apice[1], apice[2]], 0.75);
    barra(g, rojo, [x, yT, zP + 3], [x * 0.25, apice[1], apice[2]], 0.75);
  }
  caja(g, rojo, 8, 2.5, 2.5, 0, apice[1], apice[2] - 1.5);
  for (const x of [-3.2, 3.2]) {
    for (const y of [22, 44, 64]) barra(g, rojo, [x * 0.9, apice[1], apice[2]], [x, y, zP + 3.6], 0.3);
    barra(g, rojo, [x * 0.9, apice[1], apice[2]], [x, yT - 22, zP + 3.6], 0.4);
  }
  // Sala de máquinas en el retroalcance y sala eléctrica.
  cajaR(g, blanco, 13, 13, 7.5, 0.3, 0, yT - 14, zP + 1.8);
  caja(g, lacado('#C9CCCE', 0.5), 13.2, 13.2, 0.4, 0, yT - 14, zP + 9.3);
  // Carro con la cabina del gruista colgada (acristalada) y el spreader suspendido de los cables.
  const yC = 26;
  caja(g, blanco, 8, 6, 2.6, 0, yC, zP + 3.6);
  cajaR(g, blanco, 3.2, 3.6, 2.8, 0.2, 2.6, yC + 1, zP - 3.2);
  caja(g, cristal(), 3.0, 0.05, 2.0, 2.6, yC + 2.84, zP - 2.8);
  for (const dx of [-1.2, 1.2]) for (const dy of [-2, 2]) barra(g, metal('#555B61', 0.4), [dx, yC + dy, zP - 0.2], [dx * 1.6, yC + dy * 2.2, 24.5], 0.06, 4);
  caja(g, lacado('#E8B323', 0.5, 0.2), 2.6, 12.4, 1.2, 0, yC, 23.4);
  // Luces de obstáculo en la punta de la pluma y el ápice.
  esfera(g, luz('#FF3B30', 4), 0.6, 0, 65, zP + 4.2);
  esfera(g, luz('#FF3B30', 4), 0.6, 0, apice[1], apice[2] + 1.2);
  return g;
};
const gruaPortico = () => normalizar(construirGrua(), 121, {origen: 'carril del lado del agua en el origen; pluma hacia +y'});

/**
 * Terminal de contenedores (tramo corto): muelle de 300 m × 140 m a +4 m sobre el agua, tres grúas STS sobre la línea
 * de atraque (agua hacia +y), seis bloques de apilado (hasta 4 alturas), dos grúas pórtico de patio (RTG) y camiones.
 */
const terminal = () => {
  const g = new THREE.Group();
  const hormigon = lacado('#C3C0B8', 0.92, 0);
  const zM = 4;
  caja(g, hormigon, 300, 140, zM + 2, 0, -70 + 2, -2);
  caja(g, lacado('#24272A', 0.9), 300, 1.2, 1.4, 0, 2.6, 1.0); // defensas del cantil
  for (let x = -140; x <= 140; x += 14) cilZ(g, lacado('#2B2E31', 0.6, 0.4), 0.45, 0.35, 0.8, x, 1.0, zM, 10); // bolardos
  // Marcas viales (líneas blancas) y carriles de las grúas.
  const linea = lacado('#F1EFE8', 0.7);
  for (const y of [-2, -32.5]) caja(g, metal('#8E949A', 0.4), 300, 0.4, 0.12, 0, y, zM);
  for (const y of [-12, -18, -24, -40]) caja(g, linea, 300, 0.3, 0.03, 0, y, zM);
  // Bloques de apilado: una sola geometría con colores por vértice (cientos de cajas, una llamada de dibujo).
  const pilas = memo('terminal-pilas', () => {
    const piezas: THREE.BufferGeometry[] = [];
    const col = new THREE.Color();
    let n = 0;
    for (const bx of [-95, 0, 95]) {
      for (const by of [-62, -108]) {
        for (let fila = 0; fila < 6; fila++) {
          for (let bahia = 0; bahia < 6; bahia++) {
            const alturas = 1 + ((n * 7 + fila * 3 + bahia * 5 + (bx > 0 ? 2 : 0)) % 4);
            for (let k = 0; k < alturas; k++) {
              const b = new THREE.BoxGeometry(12.0, 2.38, 2.5).toNonIndexed();
              b.translate(bx - 37 + bahia * 12.8 + 6.4, by - 8 + fila * 2.7, zM + 1.25 + k * 2.6);
              col.set(COLORES_CONTENEDOR[(n * 3 + k * 7 + fila) % COLORES_CONTENEDOR.length]).convertSRGBToLinear();
              const cs = new Float32Array(b.attributes.position.count * 3);
              const nrm = b.attributes.normal;
              for (let i = 0; i < b.attributes.position.count; i++) {
                const f = (0.8 + 0.2 * (k / 3)) * (nrm.getZ(i) > 0.5 ? 1.08 : nrm.getZ(i) < -0.5 ? 0.6 : 0.92);
                cs[i * 3] = col.r * f;
                cs[i * 3 + 1] = col.g * f;
                cs[i * 3 + 2] = col.b * f;
              }
              b.setAttribute('color', new THREE.BufferAttribute(cs, 3));
              b.deleteAttribute('uv');
              piezas.push(b);
            }
            n++;
          }
        }
      }
    }
    return mergeGeometries(piezas)!;
  });
  poner(g, pilas, new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.75, metalness: 0.1}));
  // Grúas de patio (RTG): pórtico blanco de 4 patas a horcajadas de cada bloque.
  const rtg = lacado('#E9E9E4', 0.5, 0.2);
  for (const [x, y] of [[-60, -62], [40, -108]] as [number, number][]) {
    for (const dx of [-3, 3]) for (const dy of [-10.5, 10.5]) caja(g, rtg, 1.0, 1.0, 17, x + dx, y + dy, zM);
    for (const dy of [-10.5, 10.5]) caja(g, rtg, 7.6, 1.4, 1.6, x, y + dy, zM + 17);
    for (const dx of [-3, 3]) caja(g, rtg, 1.2, 22.4, 1.4, x + dx, y, zM + 17.2);
    caja(g, lacado('#E8B323', 0.5), 5, 3, 1.8, x, y + 3, zM + 18.4);
    for (const dx of [-3, 3]) for (const dy of [-10.5, 10.5]) rueda(g, 0.7, 0.5, x + dx, y + dy, zM + 0.7);
  }
  // Tres grúas STS sobre los carriles (la pluma sobre el agua).
  for (const x of [-100, 0, 100]) {
    const c = construirGrua();
    c.position.set(x, -2, zM);
    g.add(c);
  }
  // Tractoras de terminal con chasis portacontenedores bajo las grúas.
  for (const [x, col] of [[-96, '#2F5D8A'], [4, '#A4452F'], [92, '#3F7A5A']] as [number, string][]) {
    caja(g, lacado('#D9A21E', 0.5), 2.5, 3.2, 2.6, x, -12, zM + 0.5);
    caja(g, lacado('#2B2E31', 0.6, 0.4), 2.4, 12.5, 0.4, x, -20, zM + 1.0);
    contenedor(g, 12.19, 2.59, col, x, -20, zM + 1.4);
  }
  return normalizar(g, 300, {origen: 'cantil del muelle en y = 0; agua hacia +y'});
};

// ══ BUQUES ════════════════════════════════════════════════════════════════════════════════

/**
 * Casco por secciones: eslora L, manga B, francobordo F; proa lanzada (la roda sube y se adelanta), popa de espejo.
 * Color por vértice: antiincrustante rojo bajo la flotación, costado, franja y cubierta.
 */
const cascoBuque = (clave: string, L: number, B: number, F: number, colores: {costado: string; cubierta: string; banda?: string;
  bandaZ?: number; alto?: string; altoZ?: number}) => {
  const est: Est[] = [];
  const pasos = 26;
  for (let i = 0; i <= pasos; i++) {
    const t = -1 + (2 * i) / pasos;
    let w = B;
    if (t > 0.45) w = B * Math.sqrt(Math.max(0, 1 - ((t - 0.45) / 0.55) ** 2.4));
    if (t < -0.78) w = B * (0.84 + 0.16 * Math.sqrt(Math.max(0, 1 - ((-0.78 - t) / 0.22) ** 2)));
    const arrufo = t > 0.6 ? ((t - 0.6) / 0.4) ** 2 * F * 0.22 : 0;
    const quilla = t > 0.88 ? -2 + ((t - 0.88) / 0.12) ** 1.5 * (F * 0.7) : t < -0.96 ? -2 + ((-0.96 - t) / 0.04) * 3 : -2;
    est.push({y: (t * L) / 2, w: Math.max(w, B * 0.03), zb: quilla, zt: F + arrufo, n: 9, nb: 4});
  }
  return gLoft(`casco-${clave}`, est, 36, 2, (_x, _y, z, nz) => {
    if (nz > 0.8 && z > F * 0.9) return colores.cubierta;
    if (z < 0.4) return '#7A2E26';
    if (colores.banda && z < (colores.bandaZ ?? 2.5)) return colores.banda;
    if (colores.alto && z > (colores.altoZ ?? F)) return colores.alto;
    return colores.costado;
  }, 0.7);
};

/** Puente/acomodación en bloques blancos con una banda de ventanas por nivel. */
const acomodacion = (g: THREE.Group, x: number, y: number, z: number, ancho: number, fondo: number, niveles: number, alto = 2.8) => {
  const blanco = lacado('#F0F0EC', 0.5);
  for (let k = 0; k < niveles; k++) {
    const w = ancho * (1 - k * 0.035);
    caja(g, blanco, w, fondo, alto, x, y, z + k * alto);
    caja(g, cristal(), w + 0.1, fondo + 0.1, 0.9, x, y, z + k * alto + alto * 0.45);
  }
  return z + niveles * alto;
};

/**
 * Metanero GNL de tanques esféricos Moss (clase de 145 000–180 000 m³): 288 m × 49 m, cinco esferas de ~41 m de
 * diámetro cubiertas por domos que asoman ~25 m sobre la cubierta. Medidas típicas; la altura de los domos, ±3 m.
 */
const metanero = () => {
  const g = new THREE.Group();
  const L = 288;
  const B = 49;
  const F = 15;
  poner(g, cascoBuque('gnl', L, B, F, {costado: '#2B3A50', cubierta: '#5E7A6A', banda: '#F0EFEA', bandaZ: 0, alto: '#2B3A50'}),
    carroceria('#FFFFFF', 0.05));
  const R = 21;
  const domo = memo('domo-moss', () => ao(new THREE.SphereGeometry(R, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), 0.78));
  const crema = lacado('#F2EFE6', 0.45, 0.05);
  for (let i = 0; i < 5; i++) {
    const y = 103 - i * 46;
    cilZ(g, crema, R, R, 7, 0, y, F, 40); // faldón
    poner(g, domo, crema, 0, y, F + 7);
    cilZ(g, lacado('#9EA4A8', 0.5, 0.4), 3.2, 3.2, 1.6, 0, y, F + 7 + R - 0.3, 18); // cúpula de la bóveda (tomas)
    poner(g, memo('anillo-domo', () => ao(new THREE.TorusGeometry(R + 0.4, 0.45, 6, 48), 0.9)), lacado('#7E868C', 0.5, 0.3), 0, y, F + 7);
  }
  // Pasarela y tubería sobre cubierta (a estribor de los domos), colector a media eslora con su grúa.
  caja(g, lacado('#C9CCCE', 0.5, 0.5), 2.2, 230, 1.6, 21.5, 15, F);
  caja(g, lacado('#C9CCCE', 0.5, 0.5), 2.2, 230, 1.6, -21.5, 15, F);
  caja(g, lacado('#B6BBBF', 0.5, 0.5), 46, 3, 3, 0, -20.5, F);
  cilZ(g, lacado('#E3C24A', 0.5), 1, 1, 9, 18, -20.5, F, 10);
  // Castillo de proa y acomodación a popa, chimenea con banda.
  caja(g, lacado('#5E7A6A', 0.8), 34, 14, 3, 0, 132, F + 1.5);
  const z = acomodacion(g, 0, -122, F, 40, 18, 6);
  caja(g, lacado('#F0F0EC', 0.5), B - 1, 6, 1.3, 0, -116, z - 1.3);
  caja(g, cristal(), 28, 0.6, 1.4, 0, -113.1, z - 3.2);
  cajaR(g, lacado('#F0F0EC', 0.5), 9, 10, 14, 0.8, 0, -134, F, );
  caja(g, lacado('#1C3D6E', 0.5), 9.2, 10.2, 2.4, 0, -134, F + 10);
  caja(g, lacado('#222', 0.6), 9.2, 10.2, 1.2, 0, -134, F + 13.2);
  barra(g, lacado('#F0F0EC', 0.5), [0, -121, z], [0, -121, z + 9], 0.35);
  caja(g, lacado('#E8731E', 0.5), 3, 9, 3, 0, -142, F + 1); // bote de caída libre
  esfera(g, luz('#FFFFFF', 3), 0.6, 0, -121, z + 9.4);
  return normalizar(g, L, {naval: true, manga: B / 2 / L, proa: 0.5, popa: -0.5});
};

/** Planta de cubierta de crucero: rectángulo con proa redondeada; largo l (popa en −l/2), ancho w. */
const plantaCrucero = (l: number, w: number, proa: number): [number, number][] => {
  const pts: [number, number][] = [[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l / 2 - proa]];
  for (let i = 1; i < 12; i++) {
    const a = (i / 12) * Math.PI;
    pts.push([(w / 2) * Math.cos(a), l / 2 - proa + proa * Math.sin(a)]);
  }
  pts.push([-w / 2, l / 2 - proa]);
  return pts;
};

/**
 * Crucero (gran buque de pasaje, genérico): 330 m × 40 m (casco), 15 cubiertas, ~65 m sobre la flotación. Casco
 * blanco con franja azul, superestructura con balcones (bandas de cristal), cubierta de piscinas, botes salvavidas
 * naranja a ambos costados y chimenea a popa. Proporciones de los cruceros de 150 000–200 000 GT.
 */
const crucero = () => {
  const g = new THREE.Group();
  const L = 330;
  const B = 40;
  const F = 14;
  poner(g, cascoBuque('crucero', L, B, F, {costado: '#F4F4F1', cubierta: '#8AA0A8', banda: '#1D3557', bandaZ: 4}),
    carroceria('#FFFFFF', 0.05));
  const blanco = lacado('#F6F6F3', 0.4, 0.05);
  const vid = lacado('#22303D', 0.22, 0.25); // balcones en sombra: cristal oscuro sin reflejo rasante
  // Cubiertas: losa blanca (barandilla) + banda de cristal (balcones) retranqueada, de abajo arriba.
  let z = F;
  for (let k = 0; k < 13; k++) {
    const l = 262 - Math.max(0, k - 8) * 9;
    const w = B + 2 - Math.max(0, k - 10) * 3;
    const yc = -14 + (k > 8 ? -(k - 8) * 3 : 0);
    const proa = 22 + k * 1.3;
    const h = k < 2 ? 4.5 : 3.0;
    poner(g, gPlanta(`cr-v${k}`, plantaCrucero(l - 1.6, w - 1.6, proa - 0.8), h - 1.0), vid, 0, yc, z);
    poner(g, gPlanta(`cr-b${k}`, plantaCrucero(l, w, proa), 1.0), blanco, 0, yc, z + h - 1.0);
    z += h;
  }
  // Puente con alerones de banda a banda y cristalera frontal.
  caja(g, blanco, B + 6, 8, 3.2, 0, 108, F + 31);
  caja(g, vid, B + 6.2, 1.0, 1.6, 0, 111.6, F + 32);
  // Cubierta de piscinas: cubierta de teca, dos piscinas, toboganes y chimenea.
  const zt = z;
  poner(g, gPlanta('cr-teca', plantaCrucero(200, 30, 18), 0.3), lacado('#B88C5E', 0.8), 0, -20, zt);
  for (const [y, l] of [[30, 26], [-10, 18]] as [number, number][]) {
    caja(g, lacado('#E7E2D6', 0.5), 14, l + 3, 0.5, 0, y, zt + 0.2);
    caja(g, luz('#3FC1E0', 0.35), 12, l, 0.55, 0, y, zt + 0.2);
  }
  for (const [c, x] of [['#E84A3A', -8], ['#F2B233', -5]] as [string, number][]) {
    const t = poner(g, memo(`tobogan${x}`, () => ao(new THREE.TorusGeometry(6, 0.7, 8, 24, Math.PI * 1.5), 0.9)), lacado(c, 0.35, 0.1), x, -48, zt + 7);
    t.rotation.x = Math.PI / 2;
  }
  poner(g, gLoft('cr-chimenea', [{y: -12, w: 8, zb: 0, zt: 15, n: 3}, {y: 4, w: 11, zb: 0, zt: 19, n: 3}, {y: 10, w: 9, zb: 0, zt: 17, n: 3}],
    24, 3, (_x, _y, z) => (z > 14 ? '#1D3557' : null), 0.8), blanco, 0, -80, zt);
  caja(g, lacado('#F6F6F3', 0.4), 18, 24, 3.2, 0, 40, zt + 0.2);
  // Botes salvavidas naranja en un nicho del costado.
  const bote = memo('bote', () => ao(new THREE.CapsuleGeometry(1.8, 7, 4, 10).rotateX(Math.PI / 2).translate(0, 0, 1.8), 0.8));
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) poner(g, bote, lacado('#F07A1D', 0.45), s * (B / 2 + 0.6), 70 - i * 16, F + 6.5);
  esfera(g, luz('#FFFFFF', 3), 0.6, 0, 102, zt + 8);
  barra(g, blanco, [0, 102, zt], [0, 102, zt + 8], 0.4);
  return normalizar(g, L, {naval: true, manga: (B + 2) / 2 / L, proa: 0.5, popa: -0.5});
};

// ══ Exportación ═══════════════════════════════════════════════════════════════════════

// Cada pieza estrena sus materiales (así se puede fundir o teñir una sin tocar las demás del mismo tipo); las
// geometrías sí se comparten entre todas.
const nueva = (f: () => THREE.Group) => () => {
  mats.clear();
  return f();
};

export const CIVILES_TRANSPORTE: Record<string, () => THREE.Group> = Object.fromEntries(Object.entries({
  'camion-carga': camionCarga,
  'camion-cisterna': camionCisterna,
  'tren-mercancias': trenMercancias,
  'tren-alta-velocidad': trenAltaVelocidad,
  'avion-pasajeros': avionPasajeros,
  'avion-carga': avionCarga,
  'grua-portico': gruaPortico,
  'terminal-contenedores': terminal,
  metanero,
  crucero,
  'coche-electrico': cocheElectrico,
  'pickup-electrico': pickupElectrico,
  autobus,
  'camion-minero': camionMinero,
}).map(([k, f]) => [k, nueva(f)]));

/** Tamaño relativo en el mapa (misma escala que TAMANO_RELATIVO de modelos-reales: petrolero 1,3; tanque 0,8). */
export const TAMANO_RELATIVO_CIVIL: Record<string, number> = {
  'camion-carga': 0.72, 'camion-cisterna': 0.68, 'tren-mercancias': 1.25, 'tren-alta-velocidad': 1.15,
  'avion-pasajeros': 0.85, 'avion-carga': 0.88, 'grua-portico': 0.9, 'terminal-contenedores': 1.7,
  metanero: 1.3, crucero: 1.4, 'coche-electrico': 0.5, 'pickup-electrico': 0.55, autobus: 0.62, 'camion-minero': 0.6,
};

/** Rótulo en castellano de cada pieza (para la galería y el catálogo). */
export const NOMBRES_CIVIL: Record<string, string> = {
  'camion-carga': 'Camión de carga (53 pies)', 'camion-cisterna': 'Camión cisterna', 'tren-mercancias': 'Tren de mercancías',
  'tren-alta-velocidad': 'Tren de alta velocidad', 'avion-pasajeros': 'Avión de pasajeros', 'avion-carga': 'Avión de carga',
  'grua-portico': 'Grúa pórtico (STS)', 'terminal-contenedores': 'Terminal de contenedores', metanero: 'Metanero GNL (Moss)',
  crucero: 'Crucero', 'coche-electrico': 'Coche eléctrico', 'pickup-electrico': 'Pickup eléctrico', autobus: 'Autobús eléctrico',
  'camion-minero': 'Camión minero',
};

/** Medidas reales de referencia (m): largo × ancho × alto. Los aviones dan la envergadura como ancho. */
export const MEDIDAS_CIVIL: Record<string, [number, number, number]> = {
  'camion-carga': [22.2, 2.6, 4.1], 'camion-cisterna': [19.6, 2.55, 3.9], 'tren-mercancias': [103, 3.1, 4.7],
  'tren-alta-velocidad': [80.5, 3.38, 3.6], 'avion-pasajeros': [73.9, 64.8, 18.5], 'avion-carga': [76.3, 68.4, 19.4],
  'grua-portico': [121, 30, 82], 'terminal-contenedores': [300, 140, 86], metanero: [288, 49, 50], crucero: [330, 42, 65],
  'coche-electrico': [4.69, 1.85, 1.44], 'pickup-electrico': [5.68, 2.03, 1.79], autobus: [12.0, 2.55, 3.3], 'camion-minero': [15.1, 9.75, 7.7],
};
