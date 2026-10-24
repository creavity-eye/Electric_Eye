// Ejércitos de época: las piezas 3D con que se cuentan las batallas antiguas, medievales y modernas — formaciones
// (falange, cohorte, tercio, columna napoleónica…), caballería, carros y elefantes, máquinas de asedio y artillería,
// barcos (trirreme, drakkar, coca, galeón, navío de línea), un lienzo de muralla con torres y los estandartes de época.
//
// Oficio: figuras humanas, caballos y elefantes de piezas de revolución con proporciones reales (hombre de 1,70 m,
// caballo de 1,50 m a la cruz), fundidas por material en una sola malla por pieza (una formación de 80 hombres son 6–8
// mallas). Cascos de barco por cuadernas (planta, arrufo y lanzamiento de roda) con su pintura en un lienzo en metros
// (franjas, portas, tracas), velas abombadas, remos; piedra con sillares pintados. Construido en metros y normalizado a
// largo 1 en el eje y (fondo de la formación, eslora, largo del arma); los estandartes, a su altura. Los metros, en
// userData.metros. Ejes como en src/modelos-reales.ts: x = derecha, y = adelante (proa), z = arriba, z = 0 el suelo o la
// flotación.
//
// Color del bando: `crear(pais, color)` tiñe lo que en la época llevaba el color de la unidad (túnicas y escudos,
// gualdrapas y sobrevestes, casacas, velas, paños de los estandartes); sin color, el histórico de la pieza. No hay
// pintura por país moderno (no la había): el origen es el país actual donde nació la pieza, solo para buscarla.
//
// Formaciones: son un FRAGMENTO representativo de la unidad, con el espaciado real entre hombres y el número de hombres
// dicho en `nota`; una cohorte de 480 hombres a figura por hombre no cabe en el presupuesto de triángulos de una pieza
// de mapa, así que sus seis centurias van a 1 figura por cada 7 hombres (lo dice el rótulo). Medidas: cifras de las
// fuentes citadas en cada pieza; donde la fuente antigua es discutida (anchura por hombre de la legión, alto de un
// galeón concreto) se marca «incierto» con el margen.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export type TipoEpoca = 'infanteria' | 'caballeria' | 'maquina' | 'buque' | 'fortificacion' | 'estandarte';
export type Epoca = 'Antigüedad' | 'Edad Media' | 'Edad Moderna';
export type PiezaEpoca = {
  nombre: string;
  tipo: TipoEpoca;
  epoca: Epoca;
  /** País actual (ISO-3) donde nació la pieza: solo para buscarla y rotularla. */
  origen: string;
  /** [largo (y), ancho (x), alto (z)] reales en metros. Estandartes: el alto manda. */
  metros: [number, number, number];
  /** Color histórico por defecto de lo que se tiñe con el bando. */
  color: string;
  sinonimos: string[];
  /** Fuente de las medidas, hombres que representa e incertidumbre. */
  nota: string;
  crear: (pais?: string, color?: string) => THREE.Group;
};

// ── Azar con semilla (cada pieza sale igual siempre) ─────────────────────────────────
let semilla = 1;
const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
const entre = (a: number, b: number) => a + (b - a) * azar();

// ── Materiales (nuevos por pieza: se puede fundir una sin tocar las demás) ───────────
let mats = new Map<string, THREE.Material>();
const std = (color: string, rug = 0.75, metal = 0) => {
  const k = `${color}|${rug}|${metal}`;
  let m = mats.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({color, roughness: rug, metalness: metal});
    mats.set(k, m);
  }
  return m;
};
const conMapa = (k: string, t: THREE.Texture, rug = 0.8, doble = false) => {
  let m = mats.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({map: t, roughness: rug, metalness: 0, side: doble ? THREE.DoubleSide : THREE.FrontSide});
    mats.set(k, m);
  }
  return m;
};

// Paleta de época (pigmentos de la época: tintes vegetales, bronce, hierro, cuero).
const PIEL = '#C8946B';
const BRONCE = '#B08A45';
const HIERRO = '#7D8186';
const ACERO = '#A9AEB3';
const CUERO = '#6B4A2E';
const MADERA = '#7A5634';
const MADERA_OSC = '#4E3622';
const LINO = '#E2D8BF';
const CUERDA = '#9C8762';
const ORO = '#C9A23A';
const NEGRO = '#2A2725';

const mezclar = (a: string, b: string, f: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), f).getHexString();

// ── Geometría: primitivas unitarias compartidas y un taller que funde por material ───
const geos = new Map<string, THREE.BufferGeometry>();
const memo = (k: string, f: () => THREE.BufferGeometry) => {
  let g = geos.get(k);
  if (!g) {
    g = f();
    g.deleteAttribute('uv');
    if (g.index) g = g.toNonIndexed();
    geos.set(k, g);
  }
  return g;
};
/** Cilindro de radio 1 y alto 1 en z (base en 0). */
const CIL = (lados = 6, r0 = 1) => memo(`cil${lados}|${r0}`, () =>
  new THREE.CylinderGeometry(r0, 1, 1, lados).rotateX(Math.PI / 2).translate(0, 0, 0.5));
/** Esfera de radio 1. */
const ESF = (a = 7, b = 5) => memo(`esf${a}|${b}`, () => new THREE.SphereGeometry(1, a, b));
/** Semiesfera de radio 1 (cúpula hacia +z). */
const CUP = (a = 8) => memo(`cup${a}`, () => new THREE.SphereGeometry(1, a, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2));
/** Caja de 1 con la base en z = 0. */
const CAJA = () => memo('caja', () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5));
/** Cono de radio 1 y alto 1 en z. */
const CONO = (lados = 6) => memo(`cono${lados}`, () => new THREE.ConeGeometry(1, 1, lados).rotateX(Math.PI / 2).translate(0, 0, 0.5));
/** Teja: casco de cilindro de 100° (radio 1, alto 1 en z, base en 0) con el arco hacia +y, de dos caras (escudos curvos). */
const TEJA = () => memo('teja', () => {
  const a = new THREE.CylinderGeometry(1, 1, 1, 7, 1, true, Math.PI - 0.87, 1.74).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const b = a.clone().scale(0.94, 0.94, 1);
  const idx = b.index!.array as Uint16Array;
  for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  const n = b.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return mergeGeometries([a.toNonIndexed(), b.toNonIndexed()])!;
});
/** Toro (llanta de rueda) de radio 1 en el plano yz. */
const TORO = (t = 0.06) => memo(`toro${t}`, () => new THREE.TorusGeometry(1, t, 4, 14).rotateY(Math.PI / 2));

const M4 = () => new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
/** Matriz de posición, giro (x, y, z en radianes, orden ZYX: rumbo, cabeceo, alabeo) y escala (por eje). */
const T = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  M4().compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'ZYX')).clone(), new THREE.Vector3(sx, sy, sz));
/** Barra (cilindro) de a a b con radio r. */
const barra = (a: THREE.Vector3, b: THREE.Vector3, r: number, lados = 5, r0 = 1) => {
  const d = b.clone().sub(a);
  const l = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
  return {geo: CIL(lados, r0), m: M4().compose(a, q, new THREE.Vector3(r, r, l))};
};
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

class Taller {
  cubos = new Map<THREE.Material, THREE.BufferGeometry[]>();
  base: THREE.Matrix4[] = [M4()];
  /** Pone una primitiva (en el marco actual) con su material. */
  add(m: THREE.Material, geo: THREE.BufferGeometry, mat: THREE.Matrix4) {
    const g = geo.clone().applyMatrix4(this.base[this.base.length - 1].clone().multiply(mat));
    let l = this.cubos.get(m);
    if (!l) this.cubos.set(m, (l = []));
    l.push(g);
  }
  bar(m: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r: number, lados = 5, r0 = 1) {
    const x = barra(a, b, r, lados, r0);
    this.add(m, x.geo, x.m);
  }
  /** Trabaja dentro de un marco (posición/giro de una figura). */
  en(mat: THREE.Matrix4, f: () => void) {
    this.base.push(this.base[this.base.length - 1].clone().multiply(mat));
    f();
    this.base.pop();
  }
  /** Funde cada material en una malla. */
  mallas(g: THREE.Group) {
    for (const [m, l] of this.cubos) {
      const geo = mergeGeometries(l, false);
      if (!geo) continue;
      geo.computeBoundingSphere();
      g.add(new THREE.Mesh(geo, m));
    }
    this.cubos.clear();
  }
}

/** Grupo normalizado a largo 1 (o alto 1 en estandartes) con sus metros. */
const normalizar = (g: THREE.Group, metros: [number, number, number], porAlto = false, extra: Record<string, unknown> = {}) => {
  const n = new THREE.Group();
  g.scale.setScalar(1 / (porAlto ? metros[2] : metros[0]));
  n.add(g);
  Object.assign(n.userData, {metros, ...extra});
  return n;
};

// ── Lienzos (texturas con semilla fija). Solo en el navegador: el catálogo del servidor no construye piezas. ──
const texturas = new Map<string, THREE.CanvasTexture>();
const lienzo = (clave: string, w: number, h: number, dibujar: (c: CanvasRenderingContext2D, w: number, h: number) => void) => {
  let t = texturas.get(clave);
  if (!t) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const c = cv.getContext('2d')!;
    semilla = 4242;
    dibujar(c, w, h);
    t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texturas.set(clave, t);
  }
  return t;
};
/** Grano de tela o madera: motas leves. */
const grano = (c: CanvasRenderingContext2D, w: number, h: number, n: number, a = 0.06) => {
  for (let i = 0; i < n; i++) {
    c.fillStyle = azar() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
    c.fillRect(azar() * w, azar() * h, 1 + azar() * 3, 1 + azar() * 2);
  }
};

// ══ Figuras ═══════════════════════════════════════════════════════════════════════

type Casco = 'corintio' | 'galea' | 'gorro' | 'yelmo' | 'capelina' | 'morrion' | 'chaco' | 'chaco-belga' | 'coracero' | 'nasal' | 'bicornio'
  | 'tricornio' | 'capucha' | 'nada';
type Escudo = 'hoplon' | 'scutum' | 'pelta' | 'cometa' | 'redondo' | 'nada';
type Arma = 'lanza' | 'sarisa' | 'pica' | 'pilum' | 'arco' | 'arco-largo' | 'mosquete' | 'fusil' | 'espada' | 'hacha' | 'sable' | 'nada';
type Kit = {
  casco: Casco; escudo: Escudo; arma: Arma;
  /** Color del bando (túnica, escudo o casaca, según la época). */
  bando: string;
  /** Lo que lleva el bando: 'tunica' | 'escudo' | 'ambos'. */
  tine: 'tunica' | 'escudo' | 'ambos';
  /** Coraza: 'bronce' | 'segmentata' | 'malla' | 'peto' | 'nada'. */
  coraza?: 'bronce' | 'segmentata' | 'malla' | 'peto' | 'nada';
  /** Lanza o pica calada hacia el frente (filas de delante) o al hombro / alzada. */
  calada?: boolean;
  /** Pantalón (Edad Moderna: calzón claro; napoleónicos: blanco). */
  calzon?: string;
  /** Penacho del casco. */
  cresta?: string;
  /** Inclinación del arma alzada (rad) y paso adelantado de la pierna izquierda (m). */
  alzada?: number;
  paso?: number;
};

/**
 * Hombre de pie (1,70 m con el casco ≈ 1,80), mirando a +y. Proporciones: pierna 0,86, tronco 0,55, cabeza 0,23.
 * ~150–250 triángulos según el equipo.
 */
const hombre = (t: Taller, k: Kit) => {
  const tunica = std(k.tine === 'escudo' ? '#8C7A5E' : k.bando, 0.85);
  const piel = std(PIEL, 0.7);
  const paso = k.paso ?? 0.12;
  const pierna = std(k.calzon ?? PIEL, 0.8);
  // Piernas (la izquierda adelantada) y sandalias o zapatos.
  t.bar(pierna, V(-0.1, 0, 0.86), V(-0.1, paso, 0.04), 0.075, 4, 0.7);
  t.bar(pierna, V(0.1, 0, 0.86), V(0.1, -paso * 0.4, 0.04), 0.075, 4, 0.7);
  t.add(std(NEGRO, 0.8), CAJA(), T(-0.1, paso + 0.04, 0, 0, 0, 0, 0.1, 0.24, 0.06));
  t.add(std(NEGRO, 0.8), CAJA(), T(0.1, -paso * 0.4 + 0.04, 0, 0, 0, 0, 0.1, 0.24, 0.06));
  // Túnica/casaca: faldón y tronco (sección elíptica), hombros más anchos.
  t.add(tunica, CIL(6, 0.82), T(0, 0, 0.62, 0, 0, 0, 0.2, 0.14, 0.82));
  if (k.coraza && k.coraza !== 'nada') {
    const c = k.coraza === 'bronce' ? std(BRONCE, 0.35, 0.8) : k.coraza === 'malla' ? std(HIERRO, 0.6, 0.6)
      : k.coraza === 'segmentata' ? std(ACERO, 0.4, 0.75) : std(ACERO, 0.35, 0.8);
    t.add(c, CIL(6, 0.86), T(0, 0.005, 0.95, 0, 0, 0, 0.215, 0.15, 0.48));
    if (k.coraza === 'segmentata') for (let i = 0; i < 3; i++) t.add(std(NEGRO, 0.6), CIL(7), T(0, 0.005, 1.02 + i * 0.11, 0, 0, 0, 0.222, 0.155, 0.012));
  }
  // Cinturón.
  t.add(std(CUERO, 0.7), CIL(6), T(0, 0, 0.92, 0, 0, 0, 0.205, 0.145, 0.05));
  // Cuello y cabeza.
  t.add(piel, ESF(5, 4), T(0, 0.02, 1.58, 0, 0, 0, 0.1, 0.11, 0.12));
  // Brazos: el del arma (derecho) hacia delante; el del escudo (izquierdo) recogido.
  const manga = tunica;
  t.bar(manga, V(-0.24, 0, 1.36), V(-0.27, 0.16, 1.05), 0.05, 4, 0.85);
  t.bar(manga, V(0.24, 0, 1.36), V(0.26, 0.2, 1.08), 0.05, 4, 0.85);

  casco(t, k);
  escudo(t, k);
  arma(t, k);
};

const casco = (t: Taller, k: Kit) => {
  const z = 1.6;
  switch (k.casco) {
    case 'corintio': { // Corintio de bronce con carrilleras y cimera transversal de crin (s. VII–V a. C.).
      const b = std(BRONCE, 0.3, 0.85);
      t.add(b, ESF(6, 4), T(0, 0.01, z, 0, 0, 0, 0.125, 0.135, 0.15));
      t.add(b, CIL(6), T(0, 0.01, z - 0.13, 0, 0, 0, 0.13, 0.14, 0.12));
      t.add(std(k.cresta ?? '#8E2A1E', 0.9), CAJA(), T(0, -0.02, z + 0.1, 0, 0, 0, 0.035, 0.3, 0.12));
      break;
    }
    case 'galea': { // Imperial gálico (s. I): cubrenuca ancho, carrilleras y cimera roja de centurión solo si se pide.
      const b = std(ACERO, 0.35, 0.8);
      t.add(b, CUP(8), T(0, 0.01, z + 0.02, 0, 0, 0, 0.125, 0.13, 0.12));
      t.add(b, CAJA(), T(0, -0.13, z - 0.04, 0.35, 0, 0, 0.2, 0.06, 0.012));
      t.add(std(BRONCE, 0.35, 0.8), CAJA(), T(0, 0.12, z + 0.04, 0, 0, 0, 0.18, 0.012, 0.02));
      if (k.cresta) t.add(std(k.cresta, 0.9), CAJA(), T(0, 0, z + 0.12, 0, 0, 0, 0.3, 0.035, 0.1));
      break;
    }
    case 'gorro': // Gorro frigio / pilos de fieltro.
      t.add(std(k.cresta ?? '#9A6B3C', 0.9), CONO(7), T(0, 0.01, z, 0, 0, 0, 0.12, 0.12, 0.22));
      break;
    case 'yelmo': { // Gran yelmo de cubo (s. XIII) con mirilla.
      const a = std(ACERO, 0.35, 0.8);
      t.add(a, CIL(9), T(0, 0.01, z - 0.13, 0, 0, 0, 0.125, 0.13, 0.27));
      t.add(a, CUP(9), T(0, 0.01, z + 0.14, 0, 0, 0, 0.125, 0.13, 0.05));
      t.add(std(NEGRO, 0.5), CAJA(), T(0, 0.13, z + 0.02, 0, 0, 0, 0.17, 0.01, 0.02));
      break;
    }
    case 'capelina': // Capelina / casco de hierro de ala ancha (arqueros y piqueros, s. XIV–XV).
      t.add(std(HIERRO, 0.45, 0.7), CUP(8), T(0, 0.01, z + 0.02, 0, 0, 0, 0.125, 0.13, 0.12));
      t.add(std(HIERRO, 0.45, 0.7), CIL(10), T(0, 0.01, z + 0.02, 0, 0, 0, 0.2, 0.2, 0.012));
      break;
    case 'morrion': { // Morrión con cresta y ala en punta (tercios, s. XVI).
      const a = std(ACERO, 0.3, 0.85);
      t.add(a, CUP(8), T(0, 0, z + 0.03, 0, 0, 0, 0.12, 0.14, 0.15));
      t.add(a, CAJA(), T(0, 0, z + 0.06, 0, 0, 0, 0.012, 0.26, 0.15));
      t.add(a, CIL(8), T(0, 0, z + 0.02, 0, 0, 0, 0.13, 0.25, 0.012));
      break;
    }
    case 'chaco': { // Chacó napoleónico (modelo 1806–1812), con placa y pompón.
      t.add(std(NEGRO, 0.55), CIL(8, 1.12), T(0, 0.01, z - 0.02, 0, 0, 0, 0.115, 0.115, 0.2));
      t.add(std(NEGRO, 0.4), CAJA(), T(0, 0.11, z - 0.03, -0.4, 0, 0, 0.18, 0.06, 0.01));
      t.add(std(ORO, 0.4, 0.6), CAJA(), T(0, 0.125, z + 0.05, 0, 0, 0, 0.07, 0.01, 0.07));
      t.add(std(k.cresta ?? '#C8302A', 0.85), ESF(5, 4), T(0, 0.08, z + 0.21, 0, 0, 0, 0.03));
      break;
    }
    case 'chaco-belga': { // Chacó británico modelo 1812 («Belgic»): frente postizo alto, placa de latón y penacho al lado izquierdo.
      t.add(std(NEGRO, 0.55), CIL(8), T(0, 0.0, z - 0.03, 0, 0, 0, 0.11, 0.11, 0.17));
      t.add(std(NEGRO, 0.5), CAJA(), T(0, 0.1, z - 0.03, -0.08, 0, 0, 0.22, 0.012, 0.29));
      t.add(std(NEGRO, 0.4), CAJA(), T(0, 0.12, z - 0.04, -0.45, 0, 0, 0.18, 0.06, 0.01));
      t.add(std(ORO, 0.4, 0.6), CAJA(), T(0, 0.112, z + 0.04, 0, 0, 0, 0.08, 0.008, 0.09));
      t.add(std(k.cresta ?? '#ECE6DA', 0.85), CIL(5, 0.6), T(-0.1, 0.06, z + 0.1, 0, 0, 0, 0.025, 0.025, 0.14));
      break;
    }
    case 'coracero': { // Casco de coracero francés (modelo 1804–1811): calota de acero, cimera de latón, crin negra y penacho rojo.
      const a = std(ACERO, 0.3, 0.85);
      t.add(a, CUP(9), T(0, 0.0, z + 0.0, 0, 0, 0, 0.125, 0.135, 0.15));
      t.add(std(ORO, 0.35, 0.8), CIL(9), T(0, 0.0, z - 0.03, 0, 0, 0, 0.13, 0.14, 0.04));
      t.add(std(NEGRO, 0.5), CAJA(), T(0, 0.13, z - 0.02, -0.5, 0, 0, 0.2, 0.06, 0.01)); // visera
      t.add(std(ORO, 0.35, 0.8), CAJA(), T(0, -0.02, z + 0.13, 0, 0, 0, 0.03, 0.24, 0.09)); // cimera
      t.bar(std(NEGRO, 0.95), V(0, -0.1, z + 0.2), V(0, -0.3, z - 0.32), 0.045, 5, 0.6); // crin hasta la espalda
      t.add(std('#C8302A', 0.85), CIL(5, 0.6), T(-0.13, 0.02, z + 0.05, 0, 0, 0, 0.022, 0.022, 0.2));
      break;
    }
    case 'nasal': { // Casco cónico con nasal (s. XI): el del Tapiz de Bayeux, en ingleses y normandos.
      const h = std(HIERRO, 0.45, 0.7);
      t.add(h, CONO(8), T(0, 0.0, z - 0.04, 0, 0, 0, 0.125, 0.13, 0.27));
      t.add(h, CAJA(), T(0, 0.125, z - 0.1, 0, 0, 0, 0.025, 0.012, 0.11));
      break;
    }
    case 'bicornio':
      t.add(std(NEGRO, 0.6), CIL(10), T(0, 0.01, z + 0.04, 0, 0, 0, 0.25, 0.09, 0.1));
      break;
    case 'tricornio':
      t.add(std(NEGRO, 0.6), CIL(3), T(0, 0.01, z + 0.04, 0, 0, Math.PI / 2, 0.19, 0.19, 0.08));
      break;
    case 'capucha':
      t.add(std(k.cresta ?? '#5B5446', 0.9), ESF(7, 5), T(0, -0.01, z + 0.02, 0, 0, 0, 0.13, 0.14, 0.14));
      break;
    default:
      t.add(std('#3B2B1F', 0.9), CUP(7), T(0, 0.0, z + 0.02, 0, 0, 0, 0.11, 0.115, 0.08));
  }
};

const escudo = (t: Taller, k: Kit) => {
  const color = std(k.tine === 'tunica' ? '#8E6A3E' : k.bando, 0.6);
  switch (k.escudo) {
    case 'hoplon': // Aspis: 0,9 m de diámetro, cóncavo, con borde de bronce (Hanson, «The Western Way of War»).
      t.add(std(BRONCE, 0.3, 0.85), CIL(10), T(-0.3, 0.27, 1.05, Math.PI / 2, 0, 0, 0.45, 0.45, 0.04));
      t.add(color, CIL(10), T(-0.3, 0.29, 1.05, Math.PI / 2, 0, 0, 0.4, 0.4, 0.03));
      break;
    case 'scutum': { // Scutum curvo de 1,05 × 0,65 m (escudo de Dura-Europos, s. III; los del s. I, similares).
      t.add(color, TEJA(), T(-0.14, -0.13, 0.45, 0, 0, 0, 0.45, 0.45, 1.05));
      t.add(std(BRONCE, 0.3, 0.85), ESF(6, 4), T(-0.14, 0.33, 0.98, 0, 0, 0, 0.07, 0.04, 0.07));
      break;
    }
    case 'pelta':
      t.add(color, CIL(3), T(-0.28, 0.24, 1.05, Math.PI / 2, Math.PI / 2, 0, 0.35, 0.35, 0.04));
      break;
    case 'cometa': // Escudo de cometa normando (≈ 1,2 m): placa en punta.
      t.add(color, CONO(4), T(-0.3, 0.26, 1.5, Math.PI, 0, 0, 0.3, 0.06, 0.95));
      break;
    case 'redondo': // Escudo redondo vikingo (Gokstad: 0,94 m) con umbo de hierro.
      t.add(color, CIL(10), T(-0.3, 0.28, 1.0, Math.PI / 2, 0, 0, 0.45, 0.45, 0.03));
      t.add(std(HIERRO, 0.4, 0.7), CUP(6), T(-0.3, 0.31, 1.0, -Math.PI / 2, 0, 0, 0.09));
      break;
    default:
  }
};

const arma = (t: Taller, k: Kit) => {
  const asta = std(MADERA, 0.8);
  const hierro = std(ACERO, 0.35, 0.8);
  const mano = V(0.27, 0.22, 1.05);
  const alzada = k.alzada ?? 0.1;
  const lanza = (largo: number, punta: number) => {
    // Calada: horizontal hacia delante con 1/3 detrás de la mano; alzada: casi vertical.
    const dir = k.calada ? V(0, 1, 0.04).normalize() : V(0, Math.sin(alzada), Math.cos(alzada));
    const a = mano.clone().addScaledVector(dir, -largo * (k.calada ? 0.3 : 0.25));
    const b = mano.clone().addScaledVector(dir, largo * (k.calada ? 0.7 : 0.75));
    t.bar(asta, a, b, 0.018, 4);
    t.bar(hierro, b, b.clone().addScaledVector(dir, punta), 0.025, 4, 0);
  };
  switch (k.arma) {
    case 'lanza': lanza(2.4, 0.25); break; // Dory: 2,1–2,7 m.
    case 'sarisa': lanza(5.5, 0.3); break; // Sarisa macedonia: 4,5–6,5 m (Polibio 18.29: 14 codos ≈ 6,3 m).
    case 'pica': lanza(5.2, 0.25); break; // Pica suiza y de los tercios: 4,5–5,5 m (Hall, «Weapons and Warfare in Renaissance Europe»).
    case 'pilum': lanza(2.0, 0.6); break; // Pilum: ≈ 2 m con el hierro largo (Connolly).
    case 'arco': {
      const b = std('#5C4127', 0.6);
      t.bar(b, V(-0.33, 0.35, 0.85), V(-0.36, 0.42, 1.25), 0.016, 4);
      t.bar(b, V(-0.36, 0.42, 1.25), V(-0.33, 0.35, 1.65), 0.016, 4);
      t.add(std(CUERO, 0.8), CIL(6), T(0.18, -0.16, 0.95, 0.25, 0, 0, 0.06, 0.06, 0.55)); // carcaj
      break;
    }
    case 'arco-largo': { // Arco largo inglés: 1,87–2,11 m (los del Mary Rose, 1545).
      const b = std('#B48A55', 0.6);
      t.bar(b, V(-0.32, 0.3, 0.12), V(-0.36, 0.4, 1.12), 0.018, 4);
      t.bar(b, V(-0.36, 0.4, 1.12), V(-0.32, 0.3, 2.1), 0.018, 4);
      t.add(std(LINO, 0.8), CIL(5), T(0.2, -0.14, 0.75, 0.15, 0, 0, 0.05, 0.05, 0.6));
      break;
    }
    case 'mosquete': // Mosquete de mecha (≈ 1,5 m) con horquilla; Edad Moderna.
    case 'fusil': { // Fusil Charleville 1777: 1,52 m, con bayoneta de 0,46 m.
      const c = std(MADERA_OSC, 0.6);
      const a = k.calada ? V(0.15, 0.1, 1.2) : V(0.27, 0.05, 0.85);
      const b = k.calada ? V(0.12, 1.4, 1.35) : V(0.31, 0.08, 2.35);
      t.bar(c, a, a.clone().lerp(b, 0.62), 0.03, 4);
      t.bar(std(HIERRO, 0.4, 0.75), a.clone().lerp(b, 0.62), b, 0.012, 4);
      if (k.arma === 'fusil') t.bar(hierro, b, b.clone().add(b.clone().sub(a).normalize().multiplyScalar(0.46)), 0.008, 3, 0);
      break;
    }
    case 'espada':
      t.bar(hierro, V(0.27, 0.22, 1.05), V(0.27, 0.6, 1.5), 0.02, 4, 0.5);
      break;
    case 'hacha': { // Hacha danesa de los huscarles: astil de ≈ 1,2–1,5 m al hombro, hoja de ≈ 0,25 m (Tapiz de Bayeux).
      // Empuñada a la altura de la mano (≈ 1,05 m), con la hoja a ≈ 1,75 m, no por encima del casco.
      const a = V(0.27, 0.1, 0.62), b = V(0.27, 0.2, 1.78);
      t.bar(asta, a, b, 0.02, 4);
      t.add(hierro, CAJA(), M4().compose(b.clone().add(V(0, 0.1, -0.12)), new THREE.Quaternion(), V(0.015, 0.22, 0.26)));
      break;
    }
    case 'sable': // Espada recta de caballería pesada (modelo An XIII: hoja de 0,97 m), alzada a la carga.
      t.bar(std(ORO, 0.4, 0.7), V(0.27, 0.22, 1.05), V(0.28, 0.27, 1.16), 0.025, 4);
      t.bar(hierro, V(0.28, 0.27, 1.16), V(0.3, 0.72, 2.0), 0.015, 4, 0.4);
      break;
    default:
  }
};

/** Caballo (1,50–1,60 m a la cruz, 2,4 m de largo de pecho a nalga), mirando a +y. ~300 triángulos. */
const caballo = (t: Taller, pelo: string, gualdrapa?: string, paso = 0) => {
  const p = std(pelo, 0.75);
  // Tronco, pecho y grupa.
  t.add(p, ESF(9, 6), T(0, 0.05, 1.18, 0, 0, 0, 0.3, 0.78, 0.33));
  t.add(p, ESF(7, 5), T(0, 0.55, 1.22, 0, 0, 0, 0.27, 0.32, 0.32));
  t.add(p, ESF(7, 5), T(0, -0.5, 1.22, 0, 0, 0, 0.29, 0.32, 0.31));
  // Cuello y cabeza.
  t.bar(p, V(0, 0.7, 1.3), V(0, 1.02, 1.82), 0.17, 6, 0.6);
  t.add(p, CAJA(), T(0, 1.18, 1.64, -0.95, 0, 0, 0.16, 0.18, 0.55));
  t.add(std(NEGRO, 0.9), CAJA(), T(0, 0.88, 1.66, -0.55, 0, 0, 0.05, 0.12, 0.5)); // crin
  t.add(p, CONO(4), T(-0.05, 1.04, 1.9, 0, 0, 0, 0.03, 0.03, 0.1));
  t.add(p, CONO(4), T(0.05, 1.04, 1.9, 0, 0, 0, 0.03, 0.03, 0.1));
  // Patas (al paso: delantera izquierda y trasera derecha adelantadas) y cascos.
  const pata = (x: number, y: number, ad: number) => {
    t.bar(p, V(x, y, 1.12), V(x, y + ad * 0.5, 0.55), 0.075, 5, 0.65);
    t.bar(p, V(x, y + ad * 0.5, 0.55), V(x, y + ad, 0.07), 0.045, 5, 0.9);
    t.add(std(NEGRO, 0.7), CIL(6), T(x, y + ad, 0, 0, 0, 0, 0.055, 0.06, 0.08));
  };
  pata(-0.14, 0.52, 0.12 + paso);
  pata(0.14, 0.52, -0.05);
  pata(-0.14, -0.55, -0.06);
  pata(0.15, -0.55, 0.1 + paso);
  // Cola.
  t.bar(std(NEGRO, 0.9), V(0, -0.8, 1.3), V(0, -0.95, 0.7), 0.06, 5, 0.4);
  // Silla y, si la hay, gualdrapa larga (caballeros, s. XIII–XV).
  t.add(std(CUERO, 0.6), CAJA(), T(0, -0.05, 1.47, 0, 0, 0, 0.36, 0.5, 0.08));
  if (gualdrapa) {
    const g = std(gualdrapa, 0.85);
    t.add(g, CIL(10, 0.98), T(0, 0.02, 0.62, 0, 0, 0, 0.34, 0.9, 0.82));
    t.add(g, CIL(8, 0.9), T(0, 0.92, 1.25, -0.55, 0, 0, 0.18, 0.16, 0.55));
  }
};

/** Jinete sentado (tronco, cabeza y piernas abiertas), con su equipo, sobre un caballo ya puesto. */
const jinete = (t: Taller, k: Kit) => {
  t.en(T(0, -0.05, 0.58), () => {
    const tun = std(k.tine === 'escudo' ? '#8C7A5E' : k.bando, 0.85);
    const piernas = k.calzon ? std(k.calzon, 0.8) : tun;
    t.bar(piernas, V(-0.2, 0.05, 0.93), V(-0.3, 0.25, 0.55), 0.07, 5, 0.8);
    t.bar(piernas, V(0.2, 0.05, 0.93), V(0.3, 0.25, 0.55), 0.07, 5, 0.8);
    if (k.calzon) for (const x of [-0.31, 0.31]) t.bar(std(NEGRO, 0.45), V(x, 0.25, 0.62), V(x * 1.05, 0.28, 0.12), 0.07, 5, 0.85); // botas altas
    const sin = {...k, paso: 0};
    // Tronco y cabeza del hombre (sin piernas): se reutiliza el de pie quitando la mitad baja.
    t.add(tun, CIL(7, 0.85), T(0, 0, 0.9, 0, 0, 0, 0.2, 0.14, 0.52));
    if (k.coraza && k.coraza !== 'nada') t.add(std(k.coraza === 'malla' ? HIERRO : ACERO, 0.45, 0.75), CIL(7, 0.86), T(0, 0.005, 0.95, 0, 0, 0, 0.215, 0.15, 0.48));
    t.add(std(PIEL, 0.7), CIL(5), T(0, 0.01, 1.42, 0, 0, 0, 0.055, 0.055, 0.08));
    t.add(std(PIEL, 0.7), ESF(7, 5), T(0, 0.02, 1.58, 0, 0, 0, 0.1, 0.11, 0.12));
    t.bar(tun, V(-0.24, 0, 1.36), V(-0.27, 0.22, 1.08), 0.05, 5, 0.85);
    t.bar(tun, V(0.24, 0, 1.36), V(0.26, 0.24, 1.1), 0.05, 5, 0.85);
    casco(t, sin);
    escudo(t, sin);
    arma(t, sin);
  });
};

// ══ Formaciones ═════════════════════════════════════════════════════════════════════

type Formacion = {
  frente: number; fondo: number;
  /** Separación entre hombres en metros: [lateral, en fondo]. */
  paso: [number, number];
  kit: (fila: number, col: number) => Kit;
  /** Desorden (m) de la posición: 0 en filas cerradas. */
  desorden?: number;
};

/** Bloque de infantería centrado en el origen, frente hacia +y. */
const bloque = (t: Taller, f: Formacion, x0 = 0, y0 = 0) => {
  const d = f.desorden ?? 0.06;
  for (let fila = 0; fila < f.fondo; fila++) {
    for (let col = 0; col < f.frente; col++) {
      const x = x0 + (col - (f.frente - 1) / 2) * f.paso[0] + entre(-d, d);
      const y = y0 + ((f.fondo - 1) / 2 - fila) * f.paso[1] + entre(-d, d);
      t.en(T(x, y, 0, 0, 0, entre(-0.06, 0.06)), () => hombre(t, {...f.kit(fila, col), paso: entre(0.05, 0.18)}));
    }
  }
};

/** Asta con paño (estandarte de unidad) dentro de una pieza: el paño, con su lienzo, aparte. */
const asta = (t: Taller, g: THREE.Group, x: number, y: number, alto: number, pano?: {tex: THREE.Texture; w: number; h: number; k: string}) => {
  t.bar(std(MADERA_OSC, 0.7), V(x, y, 0), V(x, y, alto), 0.025, 5);
  if (pano) {
    const geo = new THREE.PlaneGeometry(pano.w, pano.h, 8, 4);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const u = (pano.w / 2 - pos.getX(i)) / pano.w; // 0 en el asta, 1 en el batiente
      pos.setZ(i, Math.sin(u * Math.PI * 1.6) * 0.06 * pano.w * u);
    }
    // Visto desde la izquierda del asta (−x) el lienzo se leía al revés: la u se invierte.
    const uvs = geo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uvs.count; i++) uvs.setX(i, 1 - uvs.getX(i));
    // Vertical y a lo largo de y: el paño ondea hacia atrás (−y) desde el asta, a sotavento.
    geo.rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, conMapa(pano.k, pano.tex, 0.85, true));
    m.position.set(x, y - pano.w / 2, alto - pano.h / 2 - 0.05);
    g.add(m);
  }
};

// ── Paños de estandarte (lienzos) ────────────────────────────────────────────────────
const panoTexto = (fondo: string, texto: string, tinta = '#E8C55A', orla = true) => lienzo(`pano|${fondo}|${texto}|${tinta}`, 256, 256, (c, w, h) => {
  c.fillStyle = fondo;
  c.fillRect(0, 0, w, h);
  grano(c, w, h, 900, 0.05);
  if (orla) {
    c.strokeStyle = tinta;
    c.lineWidth = 10;
    c.strokeRect(14, 14, w - 28, h - 28);
  }
  c.fillStyle = tinta;
  c.font = `bold ${texto.length > 4 ? 52 : 74}px Georgia, serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(texto, w / 2, h / 2 + 4);
});
const panoBorgona = (fondo = '#F2ECDD') => lienzo(`borgona|${fondo}`, 256, 256, (c, w, h) => {
  // Cruz de San Andrés o de Borgoña: aspa roja de troncos nudosos sobre blanco (bandera de los tercios, s. XVI–XVII).
  c.fillStyle = fondo;
  c.fillRect(0, 0, w, h);
  grano(c, w, h, 800, 0.05);
  c.strokeStyle = '#B5231E';
  c.lineWidth = 30;
  c.lineCap = 'round';
  for (const [a, b, x, y] of [[20, 20, w - 20, h - 20], [w - 20, 20, 20, h - 20]]) {
    c.beginPath();
    c.moveTo(a, b);
    c.lineTo(x, y);
    c.stroke();
    for (let i = 1; i < 6; i++) { // nudos
      const px = a + (x - a) * i / 6;
      const py = b + (y - b) * i / 6;
      c.fillStyle = '#B5231E';
      c.fillRect(px - 22, py - 6, 44, 12);
    }
  }
});
const panoTricolor = () => lienzo('tricolor', 256, 256, (c, w, h) => {
  // Bandera de regimiento francesa modelo 1804: rombo blanco central sobre cuarteles azul y rojo.
  c.fillStyle = '#21409A';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#C8302A';
  c.beginPath();
  c.moveTo(w, 0); c.lineTo(w, h); c.lineTo(w / 2, h); c.closePath(); c.fill();
  c.beginPath();
  c.moveTo(0, 0); c.lineTo(w / 2, 0); c.lineTo(0, h / 2); c.closePath(); c.fill();
  c.fillStyle = '#F2ECDD';
  c.beginPath();
  c.moveTo(w / 2, 0); c.lineTo(w, h / 2); c.lineTo(w / 2, h); c.lineTo(0, h / 2); c.closePath(); c.fill();
  c.fillStyle = '#C9A23A';
  c.font = 'bold 34px Georgia, serif';
  c.textAlign = 'center';
  c.fillText('EMPEREUR', w / 2, h / 2 - 8);
  c.fillText('NAPOLÉON', w / 2, h / 2 + 30);
});
const panoCruz = (fondo: string, cruz = '#F2ECDD') => lienzo(`cruz|${fondo}|${cruz}`, 256, 256, (c, w, h) => {
  c.fillStyle = fondo;
  c.fillRect(0, 0, w, h);
  grano(c, w, h, 800, 0.05);
  c.fillStyle = cruz;
  c.fillRect(w / 2 - 22, 18, 44, h - 36);
  c.fillRect(18, h / 2 - 22, w - 36, 44);
});
const panoCuervo = (fondo: string) => lienzo(`cuervo|${fondo}`, 256, 256, (c, w, h) => {
  // Hrafnsmerki: paño de lado curvo con un cuervo negro (estandarte vikingo; descrito en las crónicas, sin original conservado).
  c.fillStyle = fondo;
  c.fillRect(0, 0, w, h);
  grano(c, w, h, 800, 0.05);
  c.fillStyle = '#1C1A19';
  c.beginPath();
  c.ellipse(w * 0.5, h * 0.52, 62, 30, -0.2, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.arc(w * 0.72, h * 0.4, 22, 0, Math.PI * 2);
  c.fill();
  c.beginPath(); // pico
  c.moveTo(w * 0.79, h * 0.38); c.lineTo(w * 0.92, h * 0.42); c.lineTo(w * 0.79, h * 0.44); c.fill();
  c.beginPath(); // ala alzada
  c.moveTo(w * 0.42, h * 0.48); c.lineTo(w * 0.3, h * 0.18); c.lineTo(w * 0.62, h * 0.44); c.fill();
  c.beginPath(); // cola
  c.moveTo(w * 0.3, h * 0.52); c.lineTo(w * 0.12, h * 0.62); c.lineTo(w * 0.3, h * 0.6); c.fill();
});

// ══ Piezas ══════════════════════════════════════════════════════════════════════════

/** Prepara el estado común de cada pieza (materiales nuevos, azar con su semilla). */
const pieza = (n: number, f: () => THREE.Group) => {
  mats = new Map();
  semilla = n;
  return f();
};

// ── Antigüedad ─────────────────────────────────────────────────────────────────────

/** Falange hoplita: 12 de frente × 8 de fondo. */
const falange = (color: string) => pieza(11, () => {
  const g = new THREE.Group();
  const t = new Taller();
  // 8 filas de fondo: el fondo habitual (Tucídides 5.68; Jenofonte); ≈ 0,9 m por hombre en orden cerrado.
  bloque(t, {frente: 10, fondo: 8, paso: [0.9, 1.0], kit: (fila) => ({casco: 'corintio', escudo: 'hoplon', arma: 'lanza', bando: color,
    tine: 'escudo', coraza: 'bronce', calada: fila < 3, alzada: 0.15 + fila * 0.03})});
  t.mallas(g);
  return normalizar(g, [8.4, 9.6, 2.8]);
});

/** Cohorte: 6 centurias en dos líneas de 3; cada una 4 × 3 figuras (1 figura ≈ 7 hombres), signum delante. */
const cohorte = (color: string) => pieza(12, () => {
  const g = new THREE.Group();
  const t = new Taller();
  const kit = (): Kit => ({casco: 'galea', escudo: 'scutum', arma: 'pilum', bando: color, tine: 'ambos', coraza: 'segmentata', alzada: 0.25});
  for (let c = 0; c < 6; c++) {
    const x = (c % 3 - 1) * 9.5;
    const y = c < 3 ? 6 : -6;
    bloque(t, {frente: 4, fondo: 3, paso: [2.0, 2.2], kit}, x, y);
    // Centurión (cimera transversal) a la derecha de la primera fila y signífero con su signum.
    t.en(T(x + 4.6, y + 2.9, 0), () => hombre(t, {...kit(), cresta: '#B3261E'}));
    t.en(T(x - 4.6, y + 2.9, 0), () => hombre(t, {...kit(), arma: 'nada'}));
    const sx = x - 4.35, sy = y + 3.1;
    t.bar(std(MADERA_OSC, 0.7), V(sx, sy, 0.3), V(sx, sy, 3.1), 0.025, 5);
    for (let i = 0; i < 5; i++) t.add(std(ORO, 0.3, 0.8), CIL(10), T(sx, sy, 1.9 + i * 0.2, 0, Math.PI / 2, 0, 0.11, 0.11, 0.03)); // phalerae
    t.add(std(ORO, 0.3, 0.8), CONO(4), T(sx, sy, 3.1, 0, 0, 0, 0.06, 0.06, 0.25));
  }
  t.mallas(g);
  return normalizar(g, [22, 31, 3.3]);
});

/** Turma de caballería (30 jinetes en 3 filas de 10). */
const turma = (color: string) => pieza(13, () => {
  const g = new THREE.Group();
  const t = new Taller();
  const pelos = ['#6E4B2E', '#4A3426', '#8A6542', '#2F2723', '#9C7B5B'];
  for (let fila = 0; fila < 3; fila++) {
    for (let col = 0; col < 10; col++) {
      const x = (col - 4.5) * 1.35 + entre(-0.08, 0.08);
      const y = (1 - fila) * 3.2 + entre(-0.15, 0.15);
      t.en(T(x, y, 0, 0, 0, entre(-0.05, 0.05)), () => {
        caballo(t, pelos[Math.floor(azar() * pelos.length)], undefined, entre(0, 0.1));
        jinete(t, {casco: 'galea', escudo: 'redondo', arma: 'lanza', bando: color, tine: 'escudo', coraza: 'malla', alzada: 0.35});
      });
    }
  }
  t.mallas(g);
  return normalizar(g, [9, 14, 3.3]);
});

/** Arqueros (8 × 4, orden abierto). */
const arqueros = (color: string) => pieza(14, () => {
  const g = new THREE.Group();
  const t = new Taller();
  bloque(t, {frente: 8, fondo: 4, paso: [1.3, 1.6], desorden: 0.18, kit: () => ({casco: 'gorro', escudo: 'nada', arma: 'arco', bando: color, tine: 'tunica'})});
  t.mallas(g);
  return normalizar(g, [5.6, 10, 1.9]);
});

/** Rueda de radios (en el plano yz), centrada en el origen. */
const rueda = (t: Taller, r: number, radios: number, grosor = 0.05, llanta = HIERRO) => {
  t.add(std(llanta, 0.5, 0.6), TORO(0.06), T(0, 0, 0, 0, 0, 0, grosor * 10, r, r));
  t.add(std(MADERA, 0.7), TORO(0.1), T(0, 0, 0, 0, 0, 0, grosor * 8, r * 0.93, r * 0.93));
  t.add(std(MADERA_OSC, 0.7), CIL(8), T(-grosor * 2, 0, 0, 0, Math.PI / 2, 0, r * 0.16, r * 0.16, grosor * 4));
  for (let i = 0; i < radios; i++) {
    const a = (i / radios) * Math.PI * 2;
    t.bar(std(MADERA, 0.7), V(0, 0, 0), V(0, Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92), r * 0.04, 4);
  }
};

/** Carro de guerra egipcio (Imperio Nuevo): caja ligera, ruedas de 6 radios de ≈ 0,9 m, eje trasero, dos caballos. */
const carro = (color: string) => pieza(15, () => {
  const g = new THREE.Group();
  const t = new Taller();
  // Carros de Tutankamón (Museo Egipcio, JE 61989…): ruedas de ≈ 0,9 m, eje de ≈ 2,3 m de ancho, caja de ≈ 1 × 0,5 m.
  const ye = -1.6;
  for (const x of [-1.05, 1.05]) t.en(T(x, ye, 0.46), () => rueda(t, 0.46, 6, 0.05, CUERO));
  t.bar(std(MADERA_OSC, 0.7), V(-1.15, ye, 0.46), V(1.15, ye, 0.46), 0.04, 6);
  // Caja en D con baranda y su paño del color del bando.
  const caja = std(color, 0.7);
  t.add(std(MADERA, 0.7), CAJA(), T(0, ye + 0.15, 0.6, 0, 0, 0, 1.0, 0.55, 0.05));
  t.add(caja, CIL(10, 1), T(0, ye + 0.15, 0.65, 0, 0, 0, 0.5, 0.3, 0.45).multiply(T(0, 0, 0)));
  t.bar(std(MADERA, 0.7), V(-0.5, ye + 0.1, 1.1), V(0.5, ye + 0.1, 1.1), 0.02, 4);
  // Lanza de tiro, yugo y los dos caballos.
  t.bar(std(MADERA_OSC, 0.7), V(0, ye + 0.3, 0.62), V(0, 1.6, 1.25), 0.04, 5);
  t.bar(std(MADERA_OSC, 0.7), V(-0.75, 1.5, 1.35), V(0.75, 1.5, 1.35), 0.035, 5);
  for (const x of [-0.45, 0.45]) t.en(T(x, 0.2, 0, 0, 0, 0, 0.92), () => caballo(t, x < 0 ? '#E6DCC8' : '#B88E62', undefined, 0.12));
  // Auriga y arquero de pie en la caja.
  t.en(T(-0.22, ye + 0.15, 0.62, 0, 0, 0, 0.95), () => hombre(t, {casco: 'nada', escudo: 'nada', arma: 'nada', bando: color, tine: 'tunica', paso: 0.05}));
  t.en(T(0.24, ye + 0.05, 0.62, 0, 0, 0, 0.95), () => hombre(t, {casco: 'nada', escudo: 'nada', arma: 'arco', bando: '#E8E0CC', tine: 'tunica', paso: 0.05}));
  t.mallas(g);
  return normalizar(g, [4.4, 2.4, 2.1]);
});

/** Elefante de guerra (asiático) con torre y cornaca. */
const elefante = (color: string) => pieza(16, () => {
  const g = new THREE.Group();
  const t = new Taller();
  const piel = std('#7E7670', 0.9);
  // Elefante asiático macho: 2,5–3 m a la cruz, 5,5–6,4 m de cabeza y cuerpo (Shoshani y Tassy, 1996).
  t.add(piel, ESF(10, 7), T(0, -0.1, 2.0, 0, 0, 0, 0.85, 1.55, 0.95));
  t.add(piel, ESF(9, 6), T(0, 1.55, 2.55, 0, 0, 0, 0.55, 0.55, 0.62)); // cabeza
  t.add(piel, ESF(8, 5), T(-0.55, 1.4, 2.5, 0, 0, 0.3, 0.06, 0.45, 0.5)); // orejas
  t.add(piel, ESF(8, 5), T(0.55, 1.4, 2.5, 0, 0, -0.3, 0.06, 0.45, 0.5));
  // Trompa: tramos que bajan y se curvan.
  const trompa = [V(0, 2.0, 2.3), V(0, 2.2, 1.7), V(0, 2.25, 1.0), V(0, 2.35, 0.45), V(0, 2.55, 0.3)];
  for (let i = 0; i < trompa.length - 1; i++) t.bar(piel, trompa[i], trompa[i + 1], 0.2 - i * 0.035, 7, 0.82);
  for (const x of [-0.2, 0.2]) t.bar(std('#EDE3CC', 0.5), V(x, 1.95, 2.05), V(x * 1.4, 2.5, 1.85), 0.06, 5, 0.3); // colmillos
  for (const [x, y] of [[-0.45, 1.0], [0.45, 1.0], [-0.45, -1.1], [0.45, -1.1]]) {
    t.add(piel, CIL(8, 0.85), T(x, y, 0, 0, 0, 0, 0.26, 0.26, 1.7));
  }
  t.bar(piel, V(0, -1.6, 2.1), V(0, -1.75, 1.2), 0.04, 4);
  // Gualdrapa del bando, torre (howdah) de madera con dos tiradores y el cornaca en el cuello.
  t.add(std(color, 0.85), CIL(12, 0.85), T(0, -0.35, 2.2, 0, 0, 0, 0.88, 1.0, 0.72));
  t.add(std(MADERA, 0.75), CAJA(), T(0, -0.35, 2.8, 0, 0, 0, 1.15, 1.35, 0.6));
  t.add(std(MADERA_OSC, 0.75), CAJA(), T(0, -0.35, 3.38, 0, 0, 0, 1.25, 1.45, 0.07));
  for (const [x, y] of [[-0.58, 0.32], [0.58, 0.32], [-0.58, -1.02], [0.58, -1.02]]) t.bar(std(MADERA_OSC, 0.7), V(x, y, 3.4), V(x, y, 3.75), 0.03, 4);
  for (const x of [-0.28, 0.28]) t.en(T(x, -0.35, 2.85, 0, 0, 0, 0.9), () => hombre(t, {casco: 'gorro', escudo: 'nada', arma: 'lanza', bando: color, tine: 'tunica', alzada: 0.4, paso: 0}));
  t.en(T(0, 1.15, 2.45, 0, 0, 0, 0.8), () => {
    t.add(std(LINO, 0.85), CIL(7, 0.85), T(0, 0, 0.9, 0, 0, 0, 0.2, 0.14, 0.52));
    t.add(std(PIEL, 0.7), ESF(7, 5), T(0, 0.02, 1.58, 0, 0, 0, 0.1, 0.11, 0.12));
    t.add(std('#E4D9C3', 0.9), ESF(6, 4), T(0, 0.0, 1.66, 0, 0, 0, 0.12, 0.12, 0.08));
  });
  t.mallas(g);
  return normalizar(g, [6.0, 2.0, 4.6]);
});

/** Balista romana de torsión (carroballista sin carro): dos haces de tendón, brazos, corredera y trípode. */
const balista = () => pieza(17, () => {
  const g = new THREE.Group();
  const t = new Taller();
  const m = std(MADERA, 0.75);
  const h = std(HIERRO, 0.45, 0.7);
  // Vitruvio (10.10): todo se mide en el diámetro del agujero del haz; para un tiro de 2–3 palmos de dardo, el cuadro
  // queda de ≈ 1 m de ancho y la corredera de ≈ 2 m (reconstrucciones de Baatz y Wilkins). Incierto ±20 %.
  const zc = 1.25;
  t.add(m, CAJA(), T(0, 0.65, zc - 0.25, 0, 0, 0, 1.05, 0.22, 0.5));
  for (const x of [-0.32, 0.32]) {
    t.add(std(CUERDA, 0.9), CIL(8), T(x, 0.65, zc - 0.32, 0, 0, 0, 0.09, 0.09, 0.64));
    t.add(h, CIL(10), T(x, 0.65, zc + 0.3, 0, 0, 0, 0.13, 0.13, 0.05));
    t.add(h, CIL(10), T(x, 0.65, zc - 0.36, 0, 0, 0, 0.13, 0.13, 0.05));
    t.bar(m, V(x, 0.65, zc), V(x * 2.2, 0.3, zc), 0.035, 5, 0.7); // brazo
    t.bar(std(CUERDA, 0.9), V(x * 2.2, 0.3, zc), V(0, -0.65, zc + 0.05), 0.01, 3); // cuerda tensada
  }
  t.add(m, CAJA(), T(0, -0.05, zc - 0.08, 0, 0, 0, 0.18, 2.1, 0.12));
  t.add(h, CAJA(), T(0, -0.65, zc + 0.04, 0, 0, 0, 0.14, 0.1, 0.08));
  t.bar(h, V(0, -0.6, zc + 0.12), V(0, 1.3, zc + 0.12), 0.012, 4); // dardo
  t.add(std('#E1D6C0', 0.8), CONO(3), T(0, -0.6, zc + 0.12, Math.PI / 2, 0, 0, 0.05, 0.05, 0.15));
  t.bar(m, V(0, -0.2, 0), V(0, 0.05, zc - 0.1), 0.06, 6);
  t.bar(m, V(-0.7, -0.8, 0), V(0, 0.05, zc - 0.2), 0.045, 5);
  t.bar(m, V(0.7, -0.8, 0), V(0, 0.05, zc - 0.2), 0.045, 5);
  t.bar(m, V(0, 0.9, 0), V(0, 0.05, zc - 0.2), 0.045, 5);
  t.mallas(g);
  return normalizar(g, [2.3, 2.2, 1.9]);
});

// ── Cascos de barco por cuadernas ───────────────────────────────────────────────────
type CascoBarco = {
  L: number; B: number; D: number; calado: number;
  /** Media manga relativa (0–1) en t (0 popa, 1 proa). */
  planta: (t: number) => number;
  /** Arrufo: lo que sube la borda sobre D en t (m). */
  arrufo: (t: number) => number;
  /** Fondo relativo de la quilla en t (1 = calado). */
  fondo?: (t: number) => number;
  /** Exponente de la sección (1 = en V; 0,5 = redonda; 0,3 = de fondo plano). */
  seccion?: number;
  /** Retirada de la regala hacia dentro (tumblehome) en fracción de la media manga. */
  retirada?: number;
  tex?: THREE.Texture;
};
const geoCasco = (c: CascoBarco) => {
  const N = 28, K = 7;
  const pos: number[] = [], uv: number[] = [];
  const pts: THREE.Vector3[][] = [];
  const s = c.seccion ?? 0.55;
  for (let i = 0; i <= N; i++) {
    const tt = i / N;
    const hw = (c.B / 2) * Math.max(0.015, c.planta(tt));
    const zk = -c.calado * (c.fondo ? c.fondo(tt) : 1);
    const zg = c.D - c.calado + c.arrufo(tt);
    const fila: THREE.Vector3[] = [];
    for (let j = 0; j <= K; j++) {
      const a = (j / K) * Math.PI / 2;
      let x = hw * Math.pow(Math.sin(a), s);
      const z = zg - (zg - zk) * Math.cos(a);
      // Por encima de la manga máxima (dos tercios del puntal), la regala se retira.
      const fz = (z - (zk + (zg - zk) * 0.6)) / ((zg - zk) * 0.4);
      if (c.retirada && fz > 0) x *= 1 - c.retirada * fz * fz;
      fila.push(V(x, (tt - 0.5) * c.L, z));
    }
    pts.push(fila);
  }
  const zmin = -c.calado, zmax = c.D - c.calado + Math.max(c.arrufo(0), c.arrufo(1), c.arrufo(0.5));
  const tri = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, lado: number) => {
    for (const p of lado > 0 ? [a, b, d] : [a, d, b]) {
      pos.push(p.x * lado, p.y, p.z);
      uv.push(p.y / c.L + 0.5, (p.z - zmin) / (zmax - zmin));
    }
  };
  for (const lado of [1, -1]) {
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < K; j++) {
        const a = pts[i][j], b = pts[i + 1][j], cc = pts[i + 1][j + 1], d = pts[i][j + 1];
        tri(a, b, cc, -lado);
        tri(a, cc, d, -lado);
      }
    }
    // Espejo de popa y roda: abanico desde el eje.
    for (const i of [0, N]) {
      const f = pts[i];
      const centro = V(0, f[0].y, (f[0].z + f[K].z) / 2);
      for (let j = 0; j < K; j++) tri(centro, f[j], f[j + 1], i === 0 ? lado : -lado);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return {geo, borda: (tt: number) => c.D - c.calado + c.arrufo(tt), media: (tt: number) => (c.B / 2) * Math.max(0.015, c.planta(tt))};
};
/** Cubierta: placa a la altura de la borda (menos `bajo`), con la planta del casco. */
const geoCubierta = (c: CascoBarco, bajo: number, desde = 0.02, hasta = 0.98) => {
  const pts: THREE.Vector2[] = [];
  const N = 24;
  const ret = 1 - (c.retirada ?? 0) * 0.9;
  for (let i = 0; i <= N; i++) {
    const tt = desde + (hasta - desde) * i / N;
    pts.push(new THREE.Vector2((c.B / 2) * Math.max(0.015, c.planta(tt)) * ret * 0.97, (tt - 0.5) * c.L));
  }
  for (let i = N; i >= 0; i--) {
    const tt = desde + (hasta - desde) * i / N;
    pts.push(new THREE.Vector2(-(c.B / 2) * Math.max(0.015, c.planta(tt)) * ret * 0.97, (tt - 0.5) * c.L));
  }
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), {depth: 0.12, bevelEnabled: false});
  // Sigue el arrufo: cada vértice sube con el de su cuaderna.
  const p = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const tt = p.getY(i) / c.L + 0.5;
    p.setZ(i, p.getZ(i) + c.D - c.calado + c.arrufo(tt) - bajo);
  }
  geo.computeVertexNormals();
  return geo;
};
const tablazon = (k: string, base: string, franjas: {z0: number; z1: number; color: string}[], portas?: {z: number; n: number; alto: number; desde: number; hasta: number}[]) =>
  lienzo(k, 1024, 256, (c, w, h) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    // Tracas: líneas horizontales y juntas escalonadas.
    for (let y = 0; y < h; y += 9) {
      c.fillStyle = 'rgba(0,0,0,0.13)';
      c.fillRect(0, y, w, 1);
      for (let x = (y * 37) % 120; x < w; x += 120 + azar() * 60) c.fillRect(x, y, 1, 9);
    }
    for (const f of franjas) {
      c.fillStyle = f.color;
      c.fillRect(0, h * (1 - f.z1), w, h * (f.z1 - f.z0));
    }
    for (const p of portas ?? []) {
      c.fillStyle = '#17120E';
      for (let i = 0; i < p.n; i++) {
        const x = w * (p.desde + (p.hasta - p.desde) * (i + 0.5) / p.n);
        c.fillRect(x - 7, h * (1 - p.z) - p.alto / 2, 14, p.alto);
      }
    }
    grano(c, w, h, 4000, 0.05);
  });
/** Vela cuadra abombada (w × h) con su lienzo, colgada de una verga a la altura z, en y. */
const vela = (g: THREE.Group, tex: THREE.Texture, k: string, w: number, h: number, y: number, z: number, bombeo = 0.12, x = 0) => {
  const geo = new THREE.PlaneGeometry(w, h, 8, 6);
  const p = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / w, v = p.getY(i) / h;
    p.setZ(i, (1 - 4 * u * u) * (1 - 4 * v * v * 0.6) * bombeo * w);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, conMapa(k, tex, 0.9, true));
  m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z - h / 2);
  g.add(m);
};
const panoVela = (k: string, fondo: string, dibujar?: (c: CanvasRenderingContext2D, w: number, h: number) => void) =>
  lienzo(`vela|${k}|${fondo}`, 256, 256, (c, w, h) => {
    c.fillStyle = fondo;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(0,0,0,0.07)';
    for (let x = 0; x < w; x += 18) c.fillRect(x, 0, 2, h); // paños cosidos
    dibujar?.(c, w, h);
    grano(c, w, h, 1500, 0.05);
  });

/** Trirreme ateniense (reconstrucción Olympias, 1987): 36,9 × 5,45 m, 170 remeros en tres órdenes. */
const trirreme = (color: string) => pieza(18, () => {
  const g = new THREE.Group();
  const t = new Taller();
  // Coates, Platis y Shaw, «The Trireme Trials 1988»: eslora 36,9 m, manga 5,45 m (con apostis), calado 1,1 m.
  const c: CascoBarco = {L: 34, B: 3.9, D: 2.4, calado: 1.1, seccion: 0.6,
    planta: (x) => Math.pow(Math.sin(Math.PI * Math.min(1, x * 1.05)), 0.55),
    arrufo: (x) => (x < 0.12 ? (0.12 - x) * 18 : x > 0.93 ? (x - 0.93) * 8 : 0),
    tex: tablazon('trirreme', '#5B4330', [{z0: 0.0, z1: 0.42, color: '#2B2420'}, {z0: 0.42, z1: 0.48, color: color}],
      [{z: 0.62, n: 27, alto: 10, desde: 0.18, hasta: 0.86}, {z: 0.73, n: 29, alto: 10, desde: 0.16, hasta: 0.88}])};
  const {geo, borda} = geoCasco(c);
  g.add(new THREE.Mesh(geo, conMapa('casco-trirreme', c.tex!, 0.75)));
  g.add(new THREE.Mesh(geoCubierta(c, 0.15), std('#8A6A48', 0.85)));
  // Apostis (caja de remos de los tranitas) a cada banda.
  for (const x of [-1, 1]) t.add(std('#5B4330', 0.8), CAJA(), T(x * 2.35, 0.5, borda(0.5) - 0.5, 0, 0, 0, 0.9, 24, 0.4));
  // Espolón de bronce (≈ 2 m; el de Atlit pesa 465 kg) y ojos de proa.
  t.bar(std(BRONCE, 0.35, 0.85), V(0, 16.2, -0.25), V(0, 18.6, -0.15), 0.28, 6, 0.3);
  for (const x of [-0.6, 0.6]) t.add(std('#EDE6D6', 0.5), ESF(6, 4), T(x, 15.6, 0.9, 0, 0, 0, 0.06, 0.2, 0.15));
  // Remos: 3 órdenes (31 tranitas, 27 zigitas, 27 talamitas por banda).
  const remo = std('#BFA27A', 0.7);
  for (const lado of [-1, 1]) {
    for (const [n, z, x0, larg] of [[31, 1.35, 2.75, 4.2], [27, 0.95, 1.9, 4.2], [27, 0.55, 1.85, 4.2]] as const) {
      for (let i = 0; i < n; i++) {
        const y = -10.5 + (21.5 * (i + 0.5)) / n;
        const a = V(lado * x0, y, z);
        t.bar(remo, a, V(lado * (x0 + larg * 0.92), y - 0.6, -0.15), 0.035, 3);
      }
    }
  }
  // Popa curvada hacia dentro (aphlaston) y mástil con la vela recogida a medias.
  t.bar(std('#5B4330', 0.8), V(0, -16.5, 3.4), V(0, -15.4, 4.6), 0.18, 5, 0.4);
  t.bar(std(MADERA_OSC, 0.75), V(0, 3, borda(0.6)), V(0, 3, 12), 0.13, 6);
  t.bar(std(MADERA_OSC, 0.75), V(-5.5, 3, 11.4), V(5.5, 3, 11.4), 0.07, 5);
  vela(g, panoVela('trirreme', LINO, (cc, w, h) => {
    cc.fillStyle = color;
    cc.fillRect(0, h * 0.82, w, h * 0.12);
  }), 'vela-trirreme', 10.5, 7.5, 3, 11.4, 0.08);
  t.mallas(g);
  return normalizar(g, [36.9, 5.45, 12.2], false, {naval: true, manga: 5.45, proa: 0.5, popa: -0.5});
});

// ── Edad Media ──────────────────────────────────────────────────────────────────────

/** Caballeros: 6 de frente × 2 filas, lanza calada, gran yelmo y gualdrapa del bando (s. XIII–XIV). */
const caballeros = (color: string) => pieza(21, () => {
  const g = new THREE.Group();
  const t = new Taller();
  const pelos = ['#5A3E2A', '#2F2723', '#8A6542', '#D8CFC0'];
  for (let fila = 0; fila < 2; fila++) {
    for (let col = 0; col < 6; col++) {
      const x = (col - 2.5) * 1.4 + entre(-0.05, 0.05);
      const y = (0.5 - fila) * 3.4;
      t.en(T(x, y, 0), () => {
        caballo(t, pelos[(col + fila) % pelos.length], color, 0.15);
        jinete(t, {casco: 'yelmo', escudo: 'cometa', arma: 'lanza', bando: color, tine: 'ambos', coraza: 'malla', calada: fila === 0, alzada: 0.25});
      });
    }
  }
  // Pendón del bando en la segunda fila.
  asta(t, g, 0.7, -2.3, 4.6, {tex: panoCruz(color), w: 1.0, h: 0.8, k: 'pendon-caballeros'});
  t.mallas(g);
  return normalizar(g, [7.2, 8.4, 4.6]);
});

/** Piqueros (schiltron escocés o cuadro suizo): 10 × 6, las cuatro primeras filas con la pica calada. */
const piqueros = (color: string) => pieza(22, () => {
  const g = new THREE.Group();
  const t = new Taller();
  bloque(t, {frente: 10, fondo: 6, paso: [0.95, 1.1], kit: (fila) => ({casco: 'capelina', escudo: 'nada', arma: 'pica', bando: color,
    tine: 'tunica', coraza: 'peto', calada: fila < 4, alzada: 0.05 + fila * 0.04})});
  t.mallas(g);
  return normalizar(g, [9.8, 9.6, 5.4]);
});

/** Arqueros largos ingleses (Crécy, Azincourt): 10 × 3 en orden abierto tras una fila de estacas. */
const arquerosLargos = (color: string) => pieza(23, () => {
  const g = new THREE.Group();
  const t = new Taller();
  bloque(t, {frente: 10, fondo: 3, paso: [1.25, 1.5], desorden: 0.15, kit: () => ({casco: 'capelina', escudo: 'nada', arma: 'arco-largo', bando: color, tine: 'tunica'})});
  // Estacas afiladas clavadas en diagonal (Gesta Henrici Quinti: estacas de 6 pies ≈ 1,8 m).
  for (let i = 0; i < 14; i++) t.bar(std(MADERA, 0.8), V(-6.5 + i, 2.6, 0), V(-6.5 + i, 3.6, 1.1), 0.04, 4, 0.2);
  t.mallas(g);
  return normalizar(g, [5.2, 13.5, 2.2]);
});

/** Trabuquete de contrapeso: el de Warwick (2005), de 18 m con el brazo alzado; caja de contrapeso, honda y bastidor. */
const trabuquete = () => pieza(24, () => {
  const g = new THREE.Group();
  const t = new Taller();
  const m = std(MADERA, 0.78);
  const mo = std(MADERA_OSC, 0.78);
  // Bastidor: dos pórticos en A sobre largueros de 9 m; eje a 7,5 m; brazo de 15 m en relación 1:4,5 (Chevedden).
  const zeje = 7.5;
  for (const x of [-1.4, 1.4]) {
    t.add(mo, CAJA(), T(x, 0, 0, 0, 0, 0, 0.45, 9, 0.45));
    t.bar(m, V(x, -3.6, 0.4), V(x, 0, zeje), 0.2, 4);
    t.bar(m, V(x, 3.6, 0.4), V(x, 0, zeje), 0.2, 4);
    t.bar(m, V(x, -1.8, 4), V(x, 1.8, 4), 0.16, 4);
  }
  for (const y of [-3.8, 3.8]) t.add(mo, CAJA(), T(0, y, 0, 0, 0, 0, 3.4, 0.45, 0.45));
  t.bar(std(HIERRO, 0.45, 0.7), V(-1.7, 0, zeje), V(1.7, 0, zeje), 0.14, 8);
  // Brazo alzado (posición de tiro, casi vertical hacia atrás) y caja de contrapeso colgando delante.
  const ang = 0.42;
  const corto = 2.7, largo = 12.3;
  const pc = V(0, Math.sin(ang) * corto, zeje - Math.cos(ang) * corto);
  const pl = V(0, -Math.sin(ang) * largo, zeje + Math.cos(ang) * largo);
  t.bar(m, pc, pl, 0.24, 6, 0.55);
  t.add(mo, CAJA(), T(0, pc.y + 0.2, pc.z - 2.7, 0, 0, 0, 2.2, 2.2, 2.3));
  for (const x of [-0.9, 0.9]) t.bar(std(HIERRO, 0.5, 0.6), V(x, pc.y, pc.z), V(x, pc.y + 0.2, pc.z - 0.4), 0.06, 4);
  // Honda: cuerdas y bolsa con la piedra.
  const bolsa = V(0, pl.y - 2.6, pl.z - 5.5);
  t.bar(std(CUERDA, 0.9), pl, bolsa, 0.03, 3);
  t.bar(std(CUERDA, 0.9), pl.clone().add(V(0, 0.3, -0.3)), bolsa, 0.03, 3);
  t.add(std('#A39A8C', 0.95), ESF(7, 5), T(bolsa.x, bolsa.y, bolsa.z - 0.25, 0, 0, 0, 0.32));
  t.add(std(CUERO, 0.8), ESF(6, 4), T(bolsa.x, bolsa.y, bolsa.z - 0.2, 0, 0, 0, 0.38, 0.38, 0.25));
  // Torno de tensado.
  t.add(mo, CIL(8), T(-1.9, -2.5, 1.0, 0, Math.PI / 2, 0, 0.35, 0.35, 0.3));
  t.add(mo, CIL(8), T(1.6, -2.5, 1.0, 0, Math.PI / 2, 0, 0.35, 0.35, 0.3));
  t.mallas(g);
  return normalizar(g, [11.5, 3.6, 18]);
});

/** Piedra: sillares pintados en un lienzo en metros (1 px ≈ 2 cm). */
const piedra = () => lienzo('sillares', 512, 512, (c, w, h) => {
  c.fillStyle = '#B9AE98';
  c.fillRect(0, 0, w, h);
  const filas = 16;
  for (let f = 0; f < filas; f++) {
    const y = (f * h) / filas;
    let x = (f % 2) * -20;
    while (x < w) {
      const l = 40 + azar() * 40;
      const v = Math.floor(165 + azar() * 30);
      c.fillStyle = `rgb(${v + 12},${v + 4},${v - 12})`;
      c.fillRect(x + 1, y + 1, l - 2, h / filas - 2);
      x += l;
    }
  }
  grano(c, w, h, 6000, 0.06);
});

/** Lienzo de muralla con dos torres cilíndricas y torre puerta (castillo genérico s. XIII). */
const castillo = (color: string) => pieza(25, () => {
  const g = new THREE.Group();
  const t = new Taller();
  const tex = piedra();
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const sillar = conMapa('sillar', tex, 0.95);
  const geoMuro = (w: number, l: number, h: number) => {
    const geo = new THREE.BoxGeometry(w, l, h).translate(0, 0, h / 2);
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    const n = geo.getAttribute('normal') as THREE.BufferAttribute;
    const p = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) { // UV en metros (un lienzo = 10 m)
      const ax = Math.abs(n.getX(i)) > 0.5;
      uv.setXY(i, (ax ? p.getY(i) : p.getX(i)) / 10, p.getZ(i) / 10);
    }
    return geo;
  };
  const muro = (x: number, y: number, w: number, l: number, h: number, rz = 0) => {
    const m = new THREE.Mesh(geoMuro(w, l, h), sillar);
    m.position.set(x, y, 0);
    m.rotation.z = rz;
    g.add(m);
  };
  // Medidas típicas de castillos de los s. XII–XIII (Caernarfon, Carcasona): lienzos de 10–12 m de alto y 2,5–3 m de
  // grueso, torres de 16–20 m; genérico, no un castillo concreto.
  const H = 11;
  muro(-14, 0, 22, 2.8, H);
  muro(14, 0, 22, 2.8, H);
  const almena = (x0: number, x1: number, y: number, z: number) => {
    for (let x = x0; x < x1; x += 1.6) t.add(std('#B3A790', 0.95), CAJA(), T(x + 0.45, y, z, 0, 0, 0, 0.9, 0.6, 1.0));
  };
  for (const s of [-1, 1]) almena(s < 0 ? -25 : 3, s < 0 ? -3 : 25, 1.1, H);
  // Torres de flanco con cubierta cónica y la torre puerta con su arco.
  const torre = (x: number, h: number, r: number) => {
    const geo = new THREE.CylinderGeometry(r, r * 1.08, h, 16, 1).rotateX(Math.PI / 2).translate(0, 0, h / 2);
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (2 * Math.PI * r) / 10, uv.getY(i) * h / 10);
    const m = new THREE.Mesh(geo, sillar);
    m.position.set(x, 0.6, 0);
    g.add(m);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      t.add(std('#B3A790', 0.95), CAJA(), T(x + Math.cos(a) * (r - 0.35), 0.6 + Math.sin(a) * (r - 0.35), h, 0, 0, a, 0.6, 1.0, 1.0));
    }
    t.add(std('#4E5A64', 0.7), CONO(16), T(x, 0.6, h + 1.0, 0, 0, 0, r + 0.4, r + 0.4, r * 1.6));
    for (let k = 0; k < 3; k++) t.add(std(NEGRO, 0.9), CAJA(), T(x, 0.6 + r, h * (0.35 + k * 0.2), 0, 0, 0, 0.25, 0.1, 1.0)); // saeteras
  };
  torre(-25.5, 17, 4);
  torre(25.5, 17, 4);
  muro(0, 0.4, 9, 7.5, 15);
  almena(-4.5, 4.5, 4.15, 15);
  almena(-4.5, 4.5, -3.35, 15);
  t.add(std('#1E1813', 0.9), CAJA(), T(0, 4.2, 0, 0, 0, 0, 3.6, 0.1, 5.0));
  t.add(std('#1E1813', 0.9), CIL(12), T(0, 4.2, 5.0, Math.PI / 2, 0, 0, 1.8, 1.8, 0.1).multiply(T(0, 0, -0.5)));
  t.add(std(HIERRO, 0.5, 0.6), CAJA(), T(0, 4.25, 3.2, 0, 0, 0, 3.4, 0.08, 1.8)); // rastrillo a medio subir
  // Estandarte del señor sobre la torre puerta.
  asta(t, g, 0, 0.4, 21, {tex: panoCruz(color, '#E8C55A'), w: 3.2, h: 2.2, k: 'pendon-castillo'});
  t.mallas(g);
  return normalizar(g, [8, 59, 21]);
});

/** Drakkar (Skuldelev 2, Roskilde, construido en Dublín c. 1042): 30 m × 3,8 m, 60 remos. */
const drakkar = (color: string) => pieza(26, () => {
  const g = new THREE.Group();
  const t = new Taller();
  // Museo de Barcos Vikingos de Roskilde: eslora ≈ 30 m, manga ≈ 3,8 m, calado ≈ 1 m. Cabeza de dragón: de las
  // crónicas y de la de Oseberg; ninguna se conserva en un barco de guerra (incierta).
  const c: CascoBarco = {L: 28, B: 3.8, D: 1.9, calado: 1.0, seccion: 0.75,
    planta: (x) => Math.pow(Math.sin(Math.PI * x), 0.7),
    arrufo: (x) => Math.pow(Math.abs(x - 0.5) * 2, 3.2) * 2.2,
    fondo: (x) => 0.75 + 0.25 * Math.sin(Math.PI * x),
    tex: tablazon('drakkar', '#6E5135', [{z0: 0, z1: 0.3, color: '#2D2621'}])};
  const {geo, borda} = geoCasco(c);
  g.add(new THREE.Mesh(geo, conMapa('casco-drakkar', c.tex!, 0.75)));
  g.add(new THREE.Mesh(geoCubierta(c, 0.5, 0.07, 0.93), std('#8E7051', 0.85)));
  // Roda y codaste alzados (la roda acaba en la cabeza de dragón).
  const roda = [V(0, 13.6, 1.1), V(0, 14.5, 2.4), V(0, 14.7, 3.4)];
  t.bar(std('#6E5135', 0.75), roda[0], roda[1], 0.18, 5);
  t.bar(std('#6E5135', 0.75), roda[1], roda[2], 0.16, 5);
  t.add(std('#3D2E21', 0.7), CAJA(), T(0, 14.95, 3.55, 0.35, 0, 0, 0.3, 0.75, 0.32));
  t.add(std('#B23A26', 0.6), CAJA(), T(0, 15.3, 3.45, 0.35, 0, 0, 0.1, 0.25, 0.06));
  t.bar(std('#6E5135', 0.75), V(0, -13.6, 1.1), V(0, -14.5, 2.4), 0.18, 5);
  t.bar(std('#6E5135', 0.75), V(0, -14.5, 2.4), V(0, -14.3, 3.2), 0.16, 5, 0.6);
  // Escudos en la regala (alternos: bando y amarillo) y 30 remos por banda.
  for (const lado of [-1, 1]) {
    for (let i = 0; i < 26; i++) {
      const y = -10 + (20 * (i + 0.5)) / 26;
      const tt = y / 28 + 0.5;
      const hw = (3.8 / 2) * Math.pow(Math.sin(Math.PI * tt), 0.7);
      t.add(std(i % 2 ? color : '#D9B44A', 0.65), CIL(12), T(lado * (hw + 0.05), y, borda(tt) - 0.35, 0, lado * Math.PI / 2, 0, 0.45, 0.45, 0.04));
      t.add(std(HIERRO, 0.4, 0.7), CUP(6), T(lado * (hw + 0.09), y, borda(tt) - 0.35, 0, lado * Math.PI / 2, 0, 0.09));
    }
    for (let i = 0; i < 30; i++) {
      const y = -11 + (22 * (i + 0.5)) / 30;
      t.bar(std('#BFA27A', 0.7), V(lado * 1.7, y, 0.75), V(lado * 6.3, y - 0.4, -0.1), 0.04, 3);
    }
  }
  // Mástil con vela cuadra a franjas (lana: rojo y blanco; la de franjas es reconstrucción, incierta).
  t.bar(std(MADERA_OSC, 0.75), V(0, 0.5, 0.6), V(0, 0.5, 13), 0.16, 6);
  t.bar(std(MADERA_OSC, 0.75), V(-5.5, 0.5, 12.3), V(5.5, 0.5, 12.3), 0.09, 5);
  vela(g, panoVela(`drakkar|${color}`, '#EFE6D2', (cc, w, h) => {
    cc.fillStyle = color;
    for (let x = 0; x < w; x += 64) cc.fillRect(x, 0, 32, h);
  }), `vela-drakkar|${color}`, 11, 8, 0.5, 12.3, 0.16);
  for (const x of [-1, 1]) t.bar(std(CUERDA, 0.9), V(0, 0.5, 13), V(x * 1.8, -2, borda(0.42)), 0.025, 3);
  t.bar(std(CUERDA, 0.9), V(0, 0.5, 13), V(0, 12, borda(0.93)), 0.025, 3);
  t.mallas(g);
  return normalizar(g, [30, 3.8, 13.2], false, {naval: true, manga: 3.8, proa: 0.5, popa: -0.5});
});

/** Coca hanseática (coca de Bremen, 1380): 23,3 × 7,6 m, castillo de popa, una vela cuadra. */
const coca = (color: string) => pieza(27, () => {
  const g = new THREE.Group();
  const t = new Taller();
  // Deutsches Schiffahrtsmuseum (Bremerhaven): eslora 23,27 m, manga 7,62 m, puntal 4,26 m; mástil ≈ 25 m (reconstrucción
  // Kogge «Ubena von Bremen»: incierto ±10 %).
  const c: CascoBarco = {L: 21, B: 7.6, D: 4.3, calado: 2.1, seccion: 0.35,
    planta: (x) => Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + x * 0.92)), 0.45),
    arrufo: (x) => Math.pow(Math.abs(x - 0.5) * 2, 2.5) * 1.3,
    tex: tablazon('coca', '#6A5038', [{z0: 0, z1: 0.36, color: '#2C2521'}, {z0: 0.86, z1: 0.9, color: '#3B2C20'}])};
  const {geo, borda} = geoCasco(c);
  g.add(new THREE.Mesh(geo, conMapa('casco-coca', c.tex!, 0.75)));
  g.add(new THREE.Mesh(geoCubierta(c, 0.4, 0.04, 0.96), std('#8E7051', 0.85)));
  // Roda recta muy lanzada y codaste recto con timón de codaste.
  t.bar(std('#6A5038', 0.75), V(0, 10.4, -2.0), V(0, 12.2, borda(1) + 0.3), 0.2, 5);
  t.bar(std('#6A5038', 0.75), V(0, -10.5, -2.0), V(0, -11.3, borda(0) + 0.2), 0.22, 5);
  t.add(std(MADERA_OSC, 0.75), CAJA(), T(0, -11.6, -1.8, 0, 0, 0, 0.15, 0.9, 3.8));
  // Castillo de popa almenado.
  t.add(std('#6A5038', 0.8), CAJA(), T(0, -8.0, borda(0.12) - 0.2, 0, 0, 0, 6.2, 5.2, 2.2));
  for (let i = 0; i < 9; i++) for (const x of [-3.0, 3.0]) t.add(std('#5B4430', 0.8), CAJA(), T(x, -10.3 + i * 0.6, borda(0.12) + 2.0, 0, 0, 0, 0.2, 0.35, 0.5));
  // Mástil, verga y vela cuadra con la cruz de la ciudad (por defecto, la de la Hansa: blanco y rojo).
  t.bar(std(MADERA_OSC, 0.75), V(0, 0.8, 0), V(0, 0.8, 25), 0.28, 7);
  t.bar(std(MADERA_OSC, 0.75), V(-7, 0.8, 22), V(7, 0.8, 22), 0.13, 5);
  t.add(std(MADERA_OSC, 0.75), CIL(8), T(0, 0.8, 23.5, 0, 0, 0, 0.6, 0.6, 1.0)); // cofa
  vela(g, panoVela(`coca|${color}`, '#EDE3CC', (cc, w, h) => {
    cc.fillStyle = color;
    cc.fillRect(w / 2 - 20, 20, 40, h - 40);
    cc.fillRect(30, h / 2 - 20, w - 60, 40);
  }), `vela-coca|${color}`, 13.5, 13, 0.8, 22, 0.13);
  for (const x of [-1, 1]) for (const y of [-2, 1, 4]) t.bar(std(CUERDA, 0.9), V(0, 0.8, 23), V(x * 3.6, y, borda(0.5 + y / 21)), 0.03, 3);
  t.bar(std(CUERDA, 0.9), V(0, 0.8, 24), V(0, 12.2, borda(1) + 0.3), 0.03, 3);
  t.mallas(g);
  return normalizar(g, [23.3, 7.6, 27], false, {naval: true, manga: 7.6, proa: 0.5, popa: -0.5});
});

// ── Edad Moderna ────────────────────────────────────────────────────────────────────

/** Tercio: cuadro de picas (10 × 8) con dos «mangas» de arcabuceros a los lados y la bandera de Borgoña. */
const tercio = (color: string) => pieza(31, () => {
  const g = new THREE.Group();
  const t = new Taller();
  const tunica = mezclar(color, '#C9B48E', 0.35);
  bloque(t, {frente: 8, fondo: 8, paso: [1.0, 1.0], kit: (fila) => ({casco: 'morrion', escudo: 'nada', arma: 'pica', bando: tunica,
    tine: 'tunica', coraza: 'peto', calada: fila < 4, alzada: 0.05 + fila * 0.035})});
  for (const s of [-1, 1]) bloque(t, {frente: 4, fondo: 5, paso: [1.2, 1.3], desorden: 0.12, kit: () => ({casco: 'morrion', escudo: 'nada',
    arma: 'mosquete', bando: tunica, tine: 'tunica'})}, s * 7.3, 2.0);
  asta(t, g, 0.4, 0.2, 6.2, {tex: panoBorgona(), w: 2.0, h: 1.8, k: 'bandera-borgona'});
  t.mallas(g);
  return normalizar(g, [9, 19.5, 6.2]);
});

/** Mosqueteros en línea (12 × 3; la primera fila rodilla en tierra disparando). */
const mosqueteros = (color: string) => pieza(32, () => {
  const g = new THREE.Group();
  const t = new Taller();
  for (let fila = 0; fila < 3; fila++) {
    for (let col = 0; col < 12; col++) {
      const x = (col - 5.5) * 0.85 + entre(-0.04, 0.04);
      const y = (1 - fila) * 1.0;
      const k: Kit = {casco: 'tricornio', escudo: 'nada', arma: 'mosquete', bando: color, tine: 'tunica', calzon: '#D9CFBC', calada: fila < 2};
      // Rodilla en tierra: la figura baja medio metro (las piernas se hunden: la casaca larga las tapa).
      t.en(T(x, y, fila === 0 ? -0.45 : 0), () => hombre(t, k));
    }
  }
  t.mallas(g);
  return normalizar(g, [3.6, 10.4, 2.0]);
});

/** Cañón de campaña de 12 libras, sistema Gribeauval (1765): tubo de 2,29 m, ruedas de 1,47 m, contera de flecha. */
const canon = () => pieza(33, () => {
  const g = new THREE.Group();
  const t = new Taller();
  // Medidas del sistema Gribeauval (Tables de construction, 1792): tubo de 12 = 2,29 m; ruedas de ≈ 1,4–1,5 m.
  const r = 0.73;
  for (const x of [-0.78, 0.78]) t.en(T(x, 0, r), () => rueda(t, r, 12, 0.06, HIERRO));
  t.bar(std(HIERRO, 0.5, 0.6), V(-0.86, 0, r), V(0.86, 0, r), 0.06, 6);
  // Gualderas (flecha doble) que bajan hasta la contera, pintadas en verde oliva (el color de la artillería francesa).
  const verde = std('#59603A', 0.7);
  for (const x of [-0.2, 0.2]) t.bar(verde, V(x, 0.25, r + 0.08), V(x * 0.6, -2.7, 0.14), 0.1, 4);
  t.add(verde, CAJA(), T(0, -2.75, 0, 0, 0, 0, 0.42, 0.35, 0.22));
  // Tubo de bronce: se estrecha a la boca, con refuerzos, muñones y cascabel.
  const b = std('#9C7A3C', 0.35, 0.85);
  const a = V(0, -0.9, r + 0.2), boca = V(0, 1.39, r + 0.32);
  t.bar(b, a, boca, 0.14, 12, 1.45);
  for (const f of [0.15, 0.45, 0.62, 0.97]) t.add(b, CIL(12), M4().compose(a.clone().lerp(boca, f), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), boca.clone().sub(a).normalize()), V(0.17 - f * 0.04, 0.17 - f * 0.04, 0.05)));
  t.add(b, ESF(6, 4), T(0, -0.98, r + 0.2, 0, 0, 0, 0.09));
  t.add(std(NEGRO, 0.6), CIL(10), M4().compose(boca.clone().add(V(0, 0.005, 0.0005)), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), boca.clone().sub(a).normalize()), V(0.065, 0.065, 0.01)));
  t.mallas(g);
  return normalizar(g, [4.2, 1.9, 1.75]);
});

/** Galeón español de fines del s. XVI (tipo del galeón «Andalucía», réplica de 2010): 49 m, tres palos y mesana latina. */
const galeon = (color: string) => pieza(34, () => {
  const g = new THREE.Group();
  const t = new Taller();
  // Fundación Nao Victoria: galeón Andalucía, eslora 49 m (total), manga 10 m, calado ≈ 3,4 m. Altura del palo mayor
  // ≈ 35–40 m (incierta).
  const c: CascoBarco = {L: 41, B: 10, D: 6.4, calado: 3.4, seccion: 0.45, retirada: 0.18,
    planta: (x) => Math.min(1, x < 0.2 ? 0.62 + x * 1.9 : Math.pow(Math.sin(Math.PI * Math.min(1, (x - 0.2) / 0.8 * 0.5 + 0.5)), 0.6)),
    arrufo: (x) => (x < 0.25 ? (0.25 - x) * 14 : 0) + Math.pow(Math.max(0, x - 0.75) * 4, 2) * 1.6,
    tex: tablazon(`galeon|${color}`, '#5C4129', [{z0: 0, z1: 0.32, color: '#E2D9C2'}, {z0: 0.32, z1: 0.36, color: '#2A221D'}, {z0: 0.82, z1: 0.92, color: color}],
      [{z: 0.58, n: 11, alto: 14, desde: 0.18, hasta: 0.85}, {z: 0.74, n: 9, alto: 12, desde: 0.22, hasta: 0.8}])};
  const {geo, borda} = geoCasco(c);
  g.add(new THREE.Mesh(geo, conMapa(`casco-galeon|${color}`, c.tex!, 0.7)));
  g.add(new THREE.Mesh(geoCubierta(c, 0.9, 0.25, 0.8), std('#9A7A55', 0.85)));
  // Alcázar escalonado a popa (con galería) y castillo de proa bajo.
  t.add(std('#5C4129', 0.75), CAJA(), T(0, -15.5, borda(0.2) - 1.6, 0, 0, 0, 8.6, 9.5, 3.0));
  t.add(std('#5C4129', 0.75), CAJA(), T(0, -18.5, borda(0.1) - 0.6, 0, 0, 0, 7.0, 4.5, 2.6));
  t.add(std(color, 0.7), CAJA(), T(0, -20.55, borda(0.05) - 2.0, 0, 0, 0, 6.6, 0.3, 1.2)); // espejo pintado
  t.add(std('#5C4129', 0.75), CAJA(), T(0, 14.5, borda(0.85) - 1.0, 0, 0, 0, 7.4, 6, 2.0));
  // Beque (espolón de proa) y bauprés.
  t.bar(std('#5C4129', 0.75), V(0, 19.5, borda(0.95) - 1.6), V(0, 24, borda(0.95) - 1.0), 0.35, 5, 0.4);
  t.bar(std(MADERA_OSC, 0.75), V(0, 18, borda(0.9)), V(0, 28.5, borda(0.9) + 6), 0.22, 6, 0.6);
  // Palos: trinquete, mayor (con dos velas cuadras) y mesana.
  const palo = (y: number, alto: number, velas: [number, number, number][]) => {
    t.bar(std(MADERA_OSC, 0.75), V(0, y, 0), V(0, y, alto), 0.4, 8, 0.45);
    for (const [w, h, z] of velas) {
      t.bar(std(MADERA_OSC, 0.75), V(-w / 2 - 0.5, y, z), V(w / 2 + 0.5, y, z), 0.14, 5);
      vela(g, panoVela(`galeon${h > 9}`, '#EAE0C8', (cc, ww, hh) => {
        if (h > 9) { // cruz de Borgoña en la mayor
          cc.strokeStyle = '#B5231E';
          cc.lineWidth = 18;
          cc.beginPath(); cc.moveTo(40, 40); cc.lineTo(ww - 40, hh - 40); cc.moveTo(ww - 40, 40); cc.lineTo(40, hh - 40); cc.stroke();
        }
      }), `vela-galeon|${h > 9}`, w, h, y + 0.4, z, 0.1);
    }
  };
  palo(12, 30, [[13, 9, 18], [9, 6, 28]]);
  palo(-1, 38, [[17, 11.5, 23.5], [12, 7.5, 35]]);
  t.bar(std(MADERA_OSC, 0.75), V(0, -13, borda(0.2)), V(0, -13, 26), 0.3, 7);
  t.bar(std(MADERA_OSC, 0.75), V(0, -18, borda(0.2) + 2), V(0, -7, 25), 0.1, 4); // entena latina
  const lat = new THREE.BufferGeometry().setFromPoints([V(0, -17.6, borda(0.2) + 2.6), V(0, -7.4, 24.4), V(0, -13, borda(0.2) + 2.6)]);
  lat.computeVertexNormals();
  g.add(new THREE.Mesh(lat, new THREE.MeshStandardMaterial({color: '#EAE0C8', roughness: 0.9, side: THREE.DoubleSide})));
  // Jarcia (obenques y estayes).
  const cuerda = std(CUERDA, 0.9);
  for (const [y, alto] of [[12, 27], [-1, 34], [-13, 22]] as const) {
    for (const x of [-1, 1]) for (const dy of [-3, -1.2, 0.6]) t.bar(cuerda, V(0, y, alto), V(x * 4.8, y + dy, borda(0.5 + (y + dy) / 41) - 0.2), 0.035, 3);
  }
  t.bar(cuerda, V(0, 12, 29), V(0, 27, borda(0.9) + 5.5), 0.04, 3);
  t.bar(cuerda, V(0, -1, 37), V(0, 12, 22), 0.04, 3);
  // Gallardete del bando en el tope del mayor.
  asta(t, g, 0, -1, 41.5, {tex: panoCruz(color), w: 3.5, h: 1.4, k: `gallardete|${color}`});
  t.mallas(g);
  return normalizar(g, [49, 10, 42], false, {naval: true, manga: 10, proa: 0.5, popa: -0.5});
});

/** Navío de línea de primera clase (HMS Victory, 1765): 104 cañones en tres puentes, librea de Nelson. */
const navio = (color: string) => pieza(35, () => {
  const g = new THREE.Group();
  const t = new Taller();
  // National Museum of the Royal Navy: eslora total 69,34 m (57 m de batería), manga 15,8 m, calado 8,76 m; palo mayor
  // 62,5 m sobre la flotación.
  const c: CascoBarco = {L: 57, B: 15.8, D: 15.5, calado: 8.76, seccion: 0.4, retirada: 0.22,
    planta: (x) => Math.min(1, x < 0.15 ? 0.66 + x * 2.3 : Math.pow(Math.sin(Math.PI * Math.min(1, (x - 0.15) / 0.85 * 0.5 + 0.5)), 0.55)),
    arrufo: (x) => (x < 0.18 ? (0.18 - x) * 9 : 0) + Math.pow(Math.max(0, x - 0.8) * 5, 2) * 0.4,
    // Librea «Nelson chequer»: franjas ocre a la altura de cada batería con las tapas de las portas en negro.
    tex: tablazon(`navio|${color}`, NEGRO, [{z0: 0, z1: 0.38, color: '#B9AE96'}, {z0: 0.47, z1: 0.53, color: '#D2A54A'},
      {z0: 0.62, z1: 0.68, color: '#D2A54A'}, {z0: 0.77, z1: 0.83, color: '#D2A54A'}],
    [{z: 0.5, n: 15, alto: 13, desde: 0.1, hasta: 0.92}, {z: 0.65, n: 15, alto: 12, desde: 0.1, hasta: 0.92}, {z: 0.8, n: 15, alto: 11, desde: 0.12, hasta: 0.9}])};
  const {geo, borda} = geoCasco(c);
  g.add(new THREE.Mesh(geo, conMapa(`casco-navio|${color}`, c.tex!, 0.65)));
  g.add(new THREE.Mesh(geoCubierta(c, 0.8, 0.03, 0.97), std('#A08463', 0.85)));
  // Popa con galerías y espejo, mascarón y beque.
  t.add(std('#D2A54A', 0.6), CAJA(), T(0, -28.6, borda(0.02) - 6, 0, 0, 0, 12, 0.5, 5.8));
  for (let k = 0; k < 3; k++) t.add(std('#2B3445', 0.2, 0.6), CAJA(), T(0, -28.85, borda(0.02) - 5.4 + k * 1.8, 0, 0, 0, 10, 0.1, 0.9));
  t.bar(std('#D2A54A', 0.7), V(0, 27.5, borda(0.97) - 4), V(0, 32.5, borda(0.97) - 1.5), 0.6, 6, 0.4);
  t.bar(std(MADERA_OSC, 0.75), V(0, 28, borda(1)), V(0, 40, borda(1) + 9), 0.4, 7, 0.5); // bauprés
  // Palos con sus cofas y tres órdenes de velas cuadras (aferradas las bajas: navío en combate).
  const palo = (y: number, alto: number, velas: [number, number, number][]) => {
    t.bar(std('#8B6B44', 0.75), V(0, y, 0), V(0, y, alto), 0.55, 8, 0.4);
    for (const [w, , z] of velas) t.bar(std(MADERA_OSC, 0.75), V(-w / 2 - 0.8, y, z), V(w / 2 + 0.8, y, z), 0.2, 5, 0.6);
    for (const [w, h, z] of velas) {
      vela(g, panoVela('navio', '#ECE4D0'), 'vela-navio', w, h, y + 0.6, z, 0.11);
    }
    t.add(std(MADERA_OSC, 0.75), CIL(8), T(0, y, velas[0][2] + 1.2, 0, 0, 0, 2.6, 2.0, 0.4));
  };
  palo(18, 54, [[22, 12, 34], [16, 9, 45.5]]);
  palo(-2, 62.5, [[26, 13, 38], [19, 10, 51], [13, 6, 60]]);
  palo(-19, 45, [[17, 9, 30], [12, 7, 40]]);
  const cuerda = std(CUERDA, 0.9);
  for (const [y, alto] of [[18, 44], [-2, 49], [-19, 36]] as const) {
    for (const x of [-1, 1]) for (const dy of [-5, -2.5, 0]) t.bar(cuerda, V(0, y, alto), V(x * 8.2, y + dy, borda(0.5 + (y + dy) / 57)), 0.05, 3);
  }
  t.bar(cuerda, V(0, 18, 50), V(0, 39, borda(1) + 8.5), 0.06, 3);
  t.bar(cuerda, V(0, -2, 58), V(0, 18, 46), 0.05, 3);
  t.bar(cuerda, V(0, -19, 42), V(0, -2, 40), 0.05, 3);
  // Enseña de popa (el color del bando; por defecto la blanca de la Royal Navy).
  asta(t, g, 0, -29.5, borda(0.02) + 8, {tex: panoCruz(color, '#C8302A'), w: 7, h: 4.5, k: `ensena|${color}`});
  t.mallas(g);
  return normalizar(g, [69.3, 15.8, 64], false, {naval: true, manga: 15.8, proa: 0.5, popa: -0.5});
});

/** Batallón de línea napoleónico en columna de ataque (frente de 12, fondo de 6), con el águila delante. */
const columnaNapoleonica = (color: string) => pieza(36, () => {
  const g = new THREE.Group();
  const t = new Taller();
  // Columna de división: dos compañías de frente (≈ 2 × 70 hombres en 3 filas) → en la pieza, 12 × 6 figuras
  // (1 figura ≈ 6 hombres de un batallón de ≈ 840; Reglamento de 1791). Paso lateral real ≈ 0,65 m (codo con codo).
  bloque(t, {frente: 12, fondo: 6, paso: [0.7, 0.9], desorden: 0.04, kit: () => ({casco: 'chaco', escudo: 'nada', arma: 'fusil', bando: color,
    tine: 'tunica', calzon: '#ECE6DA', alzada: 0.18})});
  // Águila con su bandera, delante del centro.
  const x = 0.35, y = 3.3;
  t.en(T(x - 0.3, y, 0), () => hombre(t, {casco: 'chaco', escudo: 'nada', arma: 'nada', bando: color, tine: 'tunica', calzon: '#ECE6DA'}));
  t.add(std(ORO, 0.3, 0.85), ESF(6, 4), T(x, y, 3.05, 0, 0, 0, 0.12, 0.08, 0.1));
  t.add(std(ORO, 0.3, 0.85), CAJA(), T(x, y, 3.08, 0, 0, 0, 0.42, 0.04, 0.16));
  asta(t, g, x, y, 3.0, {tex: panoTricolor(), w: 1.0, h: 1.0, k: 'bandera-1804'});
  t.mallas(g);
  return normalizar(g, [6.5, 8.6, 3.2]);
});

/** Bandera del Rey británica (Union de 1801: cruces de San Jorge, San Andrés y San Patricio), la de los regimientos de línea. */
const panoUnion = () => lienzo('union-1801', 256, 256, (c, w, h) => {
  c.fillStyle = '#1F3A7A';
  c.fillRect(0, 0, w, h);
  const aspa = (color: string, ancho: number) => {
    c.strokeStyle = color;
    c.lineWidth = ancho;
    c.beginPath();
    c.moveTo(0, 0); c.lineTo(w, h); c.moveTo(w, 0); c.lineTo(0, h);
    c.stroke();
  };
  aspa('#F2ECDD', 44);
  aspa('#C8302A', 14);
  c.fillStyle = '#F2ECDD';
  c.fillRect(w / 2 - 34, 0, 68, h);
  c.fillRect(0, h / 2 - 34, w, 68);
  c.fillStyle = '#C8302A';
  c.fillRect(w / 2 - 20, 0, 40, h);
  c.fillRect(0, h / 2 - 20, w, 40);
  grano(c, w, h, 700, 0.04);
});

/** Línea británica a dos filas (Waterloo, 1815): 16 de frente × 2, casaca roja, chacó «Belgic» y la bandera del Rey. */
const lineaBritanica = (color: string) => pieza(37, () => {
  const g = new THREE.Group();
  const t = new Taller();
  // Dundas (Rules and Regulations, 1792): 22 pulgadas (0,56 m) por hombre; Wellington formaba a dos filas, no a tres.
  for (let fila = 0; fila < 2; fila++) {
    for (let col = 0; col < 16; col++) {
      const x = (col - 7.5) * 0.56 + entre(-0.03, 0.03);
      const y = (0.5 - fila) * 0.85 + entre(-0.03, 0.03);
      t.en(T(x, y, 0, 0, 0, entre(-0.04, 0.04)), () => {
        hombre(t, {casco: 'chaco-belga', escudo: 'nada', arma: 'fusil', bando: color, tine: 'tunica', calzon: '#6F747A',
          calada: fila === 0, alzada: 0.12, paso: entre(0.05, 0.14)});
        // Correajes blancos cruzados al pecho (cartuchera y bayoneta).
        const blanco = std('#ECE6DA', 0.8);
        t.add(blanco, CAJA(), T(0, 0.15, 1.1, 0, 0.55, 0, 0.05, 0.012, 0.5));
        t.add(blanco, CAJA(), T(0, 0.152, 1.1, 0, -0.55, 0, 0.05, 0.012, 0.5));
      });
    }
  }
  // Bandera del Rey tras el centro, con el alférez (ensign) y el sargento de la guardia del color.
  t.en(T(-0.3, -1.6, 0), () => hombre(t, {casco: 'chaco-belga', escudo: 'nada', arma: 'nada', bando: color, tine: 'tunica', calzon: '#6F747A'}));
  asta(t, g, 0, -1.6, 3.0, {tex: panoUnion(), w: 1.1, h: 1.0, k: 'union-1801'});
  t.mallas(g);
  return normalizar(g, [3.6, 9.5, 3.0]);
});

/** Coraceros franceses (1815): 8 de frente × 2 filas, rodilla con rodilla, espada alzada a la carga. */
const coraceros = (color: string) => pieza(38, () => {
  const g = new THREE.Group();
  const t = new Taller();
  // Ordenanza de caballería de 1804: escuadrón a dos filas, ≈ 1 m por jinete y ≈ 1 longitud de caballo entre filas.
  // Caballos de coracero: 1,55–1,60 m a la cruz (los más altos de la Grande Armée), casi todos negros o castaños.
  const pelos = ['#2F2723', '#4A3426', '#3A2A20', '#5A3E2A'];
  for (let fila = 0; fila < 2; fila++) {
    for (let col = 0; col < 8; col++) {
      const x = (col - 3.5) * 1.0 + entre(-0.05, 0.05);
      const y = (0.5 - fila) * 3.0 + entre(-0.12, 0.12);
      t.en(T(x, y, 0, 0, 0, entre(-0.04, 0.04), 1.03), () => {
        caballo(t, pelos[(col * 3 + fila) % pelos.length], undefined, 0.18);
        // Mantilla de silla del color del bando con galón blanco (modelo 1812).
        t.add(std(color, 0.85), CAJA(), T(0, -0.35, 1.4, 0, 0, 0, 0.66, 0.5, 0.06));
        jinete(t, {casco: 'coracero', escudo: 'nada', arma: 'sable', bando: color, tine: 'tunica', coraza: 'peto', calzon: '#ECE6DA'});
      });
    }
  }
  // Estandarte del regimiento (águila con bandera de 1804) en la segunda fila.
  t.add(std(ORO, 0.3, 0.85), ESF(6, 4), T(0.5, -1.4, 4.05, 0, 0, 0, 0.1, 0.07, 0.09));
  asta(t, g, 0.5, -1.4, 4.0, {tex: panoTricolor(), w: 0.7, h: 0.7, k: 'bandera-1804'});
  t.mallas(g);
  return normalizar(g, [6.6, 8.6, 4.1]);
});

/** Muro de escudos anglosajón (Hastings, 1066): 12 de frente × 4, escudos solapados delante, huscarles con hacha danesa. */
const muroEscudos = (color: string) => pieza(28, () => {
  const g = new THREE.Group();
  const t = new Taller();
  // ≈ 0,6 m por hombre para que los escudos (0,8–0,9 m) se solapen; fondo de ≈ 1 m (incierto: no hay manual de la época).
  // Primera fila: huscarles con cota de malla (Tapiz de Bayeux, escenas 51–52), escudo redondo o de cometa, y hacha danesa
  // en uno de cada tres; detrás, el fyrd con lanza y casi sin malla.
  for (let fila = 0; fila < 4; fila++) {
    for (let col = 0; col < 12; col++) {
      const x = (col - 5.5) * 0.62 + entre(-0.04, 0.04);
      const y = (1.5 - fila) * 1.0 + entre(-0.06, 0.06);
      const huscarle = fila === 0;
      const k: Kit = {casco: huscarle || azar() < 0.5 ? 'nasal' : 'nada', escudo: (col + fila) % 3 === 0 ? 'cometa' : 'redondo',
        arma: huscarle && col % 3 === 1 ? 'hacha' : 'lanza', bando: color, tine: 'escudo', coraza: huscarle ? 'malla' : 'nada',
        calada: fila < 2, alzada: 0.1 + fila * 0.05, paso: entre(0.05, 0.15)};
      t.en(T(x, y, 0, 0, 0, entre(-0.05, 0.05)), () => hombre(t, {...k, bando: azar() < 0.3 ? mezclar(color, '#E8DCC2', 0.35) : color}));
    }
  }
  // El dragón de Wessex (estandarte de Haroldo en el Tapiz de Bayeux): manga roja en forma de dragón sobre un asta.
  const dragon = std('#B3261E', 0.8);
  t.bar(std(MADERA_OSC, 0.7), V(0.3, -2.4, 0), V(0.3, -2.4, 3.3), 0.025, 5);
  t.add(std(ORO, 0.35, 0.8), ESF(6, 4), T(0.3, -2.35, 3.3, 0, 0, 0, 0.1, 0.16, 0.1));
  t.bar(dragon, V(0.3, -2.45, 3.27), V(0.3, -3.3, 3.05), 0.12, 6, 0.3);
  t.mallas(g);
  return normalizar(g, [5.6, 8.0, 3.4]);
});

/** Carro falcado persa (Gaugamela, 331 a. C.): cuatro caballos, auriga acorazado y hoces en el eje, el yugo y la lanza. */
const carroFalcado = (color: string) => pieza(29, () => {
  const g = new THREE.Group();
  const t = new Taller();
  const hierro = std(ACERO, 0.3, 0.85);
  // Jenofonte (Anábasis 1.8.10): hoces de ≈ 2 codos (≈ 0,9 m) que salen de los ejes y otras bajo la caja hacia el suelo;
  // Ciropedia 6.1.29–30: ruedas fuertes, eje largo, un solo auriga acorazado hasta los ojos en una caja alta; Diodoro (17.53):
  // en Gaugamela, puntas de lanza delante del tiro y cuchillas de 3 palmos en el yugo. Ruedas de ≈ 1 m de 12 radios
  // (relieves de Persépolis; incierto ±15 %). Cuatro caballos de frente (Jenofonte, Ciropedia 6.1.51).
  const ye = -1.9, r = 0.5;
  for (const x of [-1.05, 1.05]) t.en(T(x, ye, r), () => rueda(t, r, 12, 0.06, HIERRO));
  t.bar(std(MADERA_OSC, 0.7), V(-1.2, ye, r), V(1.2, ye, r), 0.05, 6);
  // Hoces del eje: curvas, hacia fuera y algo atrás (dos tramos por hoz).
  for (const s of [-1, 1]) {
    const a = V(s * 1.2, ye, r), m = V(s * 1.65, ye - 0.05, r + 0.05), b = V(s * 2.1, ye - 0.3, r - 0.08);
    t.bar(hierro, a, m, 0.035, 4, 0.7);
    t.bar(hierro, m, b, 0.03, 4, 0.1);
  }
  // Caja alta de mimbre y cuero (hasta el pecho del auriga) del color del bando, con hoces bajo ella hacia el suelo.
  t.add(std(MADERA, 0.7), CAJA(), T(0, ye + 0.15, 0.62, 0, 0, 0, 1.0, 0.7, 0.05));
  t.add(std(color, 0.75), CIL(10, 1), T(0, ye + 0.15, 0.66, 0, 0, 0, 0.5, 0.36, 0.72));
  t.add(std(ORO, 0.4, 0.7), CIL(10), T(0, ye + 0.15, 1.36, 0, 0, 0, 0.52, 0.38, 0.04));
  for (const x of [-0.35, 0.35]) t.bar(hierro, V(x, ye + 0.2, 0.62), V(x * 1.4, ye - 0.25, 0.08), 0.025, 4, 0.1);
  // Lanza de tiro con la punta que sobresale del tiro, yugo ancho con cuchillas en las puntas.
  t.bar(std(MADERA_OSC, 0.7), V(0, ye + 0.45, 0.66), V(0, 1.75, 1.3), 0.05, 5);
  t.bar(hierro, V(0, 1.75, 1.3), V(0, 2.55, 1.3), 0.03, 4, 0);
  t.bar(std(MADERA_OSC, 0.7), V(-1.25, 1.55, 1.38), V(1.25, 1.55, 1.38), 0.04, 5);
  for (const s of [-1, 1]) t.bar(hierro, V(s * 1.25, 1.55, 1.38), V(s * 1.6, 1.4, 1.3), 0.03, 4, 0.1);
  // Cuatro caballos con petral de bronce (Jenofonte, Anábasis 1.8.7: caballos acorazados en el ejército de Ciro).
  const pelos = ['#D8CFC0', '#8A6542', '#B88E62', '#E6DCC8'];
  [-0.96, -0.32, 0.32, 0.96].forEach((x, i) => t.en(T(x, 0.25, 0, 0, 0, 0, 0.9), () => {
    caballo(t, pelos[i], undefined, 0.2);
    t.add(std(BRONCE, 0.35, 0.8), CIL(8, 0.9), T(0, 0.82, 1.0, -0.3, 0, 0, 0.26, 0.12, 0.42));
  }));
  // Auriga acorazado (escamas de bronce) con casco y las riendas.
  t.en(T(0, ye + 0.15, 0.66, 0, 0, 0, 0.95), () => hombre(t, {casco: 'gorro', escudo: 'nada', arma: 'nada', bando: color, tine: 'tunica',
    coraza: 'bronce', cresta: '#8C7A5E', paso: 0.05}));
  // Torso visible sobre la caja: coraza de escamas, hombreras, brazos adelantados con las manos en las riendas y casco
  // cónico con carrilleras y cimera (relieves de Persépolis; incierto).
  const bronce = std(BRONCE, 0.35, 0.8), carne = std('#C89A74', 0.8);
  t.add(bronce, CIL(10, 0.8), T(0, ye + 0.15, 1.4, 0, 0, 0, 0.2, 0.15, 0.42));
  for (const s of [-1, 1]) {
    t.add(bronce, ESF(8, 6), T(s * 0.2, ye + 0.15, 1.78, 0, 0, 0, 0.1, 0.1, 0.07));
    t.bar(bronce, V(s * 0.21, ye + 0.15, 1.76), V(s * 0.2, ye + 0.38, 1.55), 0.045, 5);
    t.bar(carne, V(s * 0.2, ye + 0.38, 1.55), V(s * 0.14, ye + 0.62, 1.52), 0.035, 5);
  }
  t.add(carne, ESF(10, 8), T(0, ye + 0.17, 1.98, 0, 0, 0, 0.1, 0.11, 0.12));
  t.add(bronce, CIL(10, 0.15), T(0, ye + 0.15, 2.06, 0, 0, 0, 0.12, 0.12, 0.16));
  t.add(std('#8C7A5E', 0.9), CAJA(), T(0, ye + 0.12, 2.25, 0, 0, 0, 0.025, 0.2, 0.08));
  // Riendas: de cada mano a los bocados de los cuatro caballos.
  for (const s of [-1, 1]) for (const x of [0.32, 0.96]) t.bar(std(CUERO, 0.8), V(s * 0.14, ye + 0.64, 1.52), V(s * x, 1.95, 1.62), 0.008, 3);
  t.mallas(g);
  return normalizar(g, [5.1, 4.2, 2.1]);
});

// ── Estandartes de época (fichas: el estandarte solo, a la altura de una figura) ──────

/** Estandarte genérico: asta, travesaño y paño (o remate), normalizado a su altura. */
const estandarte = (n: number, alto: number, pano: (color: string) => {tex: THREE.Texture; w: number; h: number; k: string} | null, remate: (t: Taller) => void, travesano = 0) =>
  (color: string) => pieza(n, () => {
    const g = new THREE.Group();
    const t = new Taller();
    // Peana de tierra (para que se lea como ficha sobre el mapa) y asta.
    t.add(std('#6E5B43', 0.95), CIL(16), T(0, 0, 0, 0, 0, 0, 0.55, 0.55, 0.12));
    const p = pano(color);
    if (travesano && p) {
      // Vexillum: paño colgado de un travesaño (no de lado).
      t.bar(std(MADERA_OSC, 0.7), V(0, 0, 0.1), V(0, 0, alto), 0.035, 6);
      t.bar(std(MADERA_OSC, 0.7), V(-p.w / 2 - 0.08, 0, travesano), V(p.w / 2 + 0.08, 0, travesano), 0.025, 5);
      const geo = new THREE.PlaneGeometry(p.w, p.h, 6, 6);
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin((pos.getY(i) / p.h + 0.5) * Math.PI * 1.3) * 0.04);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, conMapa(p.k, p.tex, 0.85, true));
      m.rotation.x = Math.PI / 2;
      m.position.set(0, 0.03, travesano - p.h / 2);
      g.add(m);
      for (const x of [-1, 0, 1]) t.bar(std(ORO, 0.4, 0.7), V(x * p.w * 0.4, 0.03, travesano - p.h), V(x * p.w * 0.4, 0.03, travesano - p.h - 0.18), 0.012, 3);
    } else asta(t, g, 0, 0, alto, p ?? undefined);
    remate(t);
    t.mallas(g);
    return normalizar(g, [0.9, 0.9, alto + 0.4], true);
  });
const aguila = (t: Taller, z: number, oro = ORO) => {
  const o = std(oro, 0.28, 0.9);
  t.add(o, CAJA(), T(0, 0, z, 0, 0, 0, 0.3, 0.25, 0.12)); // peana
  t.add(o, ESF(7, 5), T(0, 0.02, z + 0.25, 0, 0, 0, 0.1, 0.16, 0.14));
  t.add(o, ESF(6, 4), T(0, 0.15, z + 0.38, 0, 0, 0, 0.06));
  t.add(o, CONO(4), T(0, 0.24, z + 0.37, -Math.PI / 2, 0, 0, 0.025, 0.025, 0.06));
  for (const s of [-1, 1]) t.add(o, CAJA(), T(s * 0.24, -0.02, z + 0.38, 0, 0.55 * s, 0, 0.42, 0.1, 0.03)); // alas alzadas
};

const ESTANDARTE_SPQR = estandarte(41, 2.9, (color) => ({tex: panoTexto(color, 'SPQR'), w: 0.75, h: 0.7, k: `spqr|${color}`}),
  (t) => aguila(t, 2.9), 2.55);
const AGUILA_NAPOLEON = estandarte(42, 2.6, () => ({tex: panoTricolor(), w: 1.1, h: 1.1, k: 'bandera-1804'}), (t) => aguila(t, 2.6));
const ESTANDARTE_CUERVO = estandarte(43, 3.0, (color) => ({tex: panoCuervo(mezclar(color, '#F0E6D0', 0.75)), w: 1.2, h: 0.9, k: `cuervo|${color}`}),
  (t) => t.add(std(HIERRO, 0.4, 0.7), CONO(4), T(0, 0, 3.0, 0, 0, 0, 0.04, 0.04, 0.3)));
const PENDON_MEDIEVAL = estandarte(44, 3.4, (color) => ({tex: panoCruz(color), w: 1.3, h: 1.0, k: `pendon|${color}`}),
  (t) => t.add(std(ORO, 0.35, 0.8), ESF(6, 4), T(0, 0, 3.45, 0, 0, 0, 0.07)));
const BANDERA_BORGONA = estandarte(45, 3.4, () => ({tex: panoBorgona(), w: 1.4, h: 1.25, k: 'bandera-borgona'}),
  (t) => t.add(std(HIERRO, 0.4, 0.7), CONO(4), T(0, 0, 3.4, 0, 0, 0, 0.045, 0.045, 0.3)));

// ══ Registro ═════════════════════════════════════════════════════════════════════════

export const EJERCITOS_ANTIGUOS: Record<string, PiezaEpoca> = {
  // Antigüedad
  'falange-hoplita': {nombre: 'Falange hoplita (Grecia antigua)', tipo: 'infanteria', epoca: 'Antigüedad', origen: 'GRC',
    metros: [8.4, 9.6, 2.8], color: '#9C2F23', crear: (_p, c) => falange(c ?? '#9C2F23'),
    sinonimos: ['falange', 'hoplitas', 'hoplita', 'phalanx', 'hoplites', 'espartanos', 'griegos', 'falange macedonia'],
    nota: 'Fragmento de 10 × 8 hombres (8 de fondo: Tucídides 5.68), a ≈ 0,9 m por hombre en orden cerrado (Asclepiódoto 4); ' +
      'aspis de 0,9 m, dory de 2,1–2,7 m. Una falange real tenía cientos de hombres de frente.'},
  'cohorte-romana': {nombre: 'Legión romana (cohorte)', tipo: 'infanteria', epoca: 'Antigüedad', origen: 'ITA',
    metros: [22, 31, 3.3], color: '#A3261E', crear: (_p, c) => cohorte(c ?? '#A3261E'),
    sinonimos: ['legion', 'legion romana', 'cohorte', 'legionarios', 'romanos', 'centuria', 'legion romana cohorte', 'roman legion', 'cohort'],
    nota: 'Cohorte de 480 hombres: 6 centurias de 80 (Pseudo-Higino, Vegecio); cada centuria a 1 figura ≈ 7 hombres, con su ' +
      'centurión y su signum. Separación por hombre ≈ 1,8 m (Polibio 18.30; discutida: incierta ±30 %).'},
  'caballeria-antigua': {nombre: 'Caballería antigua (turma, 30 jinetes)', tipo: 'caballeria', epoca: 'Antigüedad', origen: 'ITA',
    metros: [9, 14, 3.3], color: '#7A2A22', crear: (_p, c) => turma(c ?? '#7A2A22'),
    sinonimos: ['caballeria', 'caballeria romana', 'turma', 'jinetes', 'equites', 'caballeria antigua', 'cavalry', 'hetairoi', 'companeros'],
    nota: 'Turma de 30 jinetes en 3 filas de 10 (Polibio 6.25); caballos de ≈ 1,45–1,5 m a la cruz (talla de la época, menor que hoy).'},
  'arqueros-antiguos': {nombre: 'Arqueros (Antigüedad)', tipo: 'infanteria', epoca: 'Antigüedad', origen: 'GRC',
    metros: [5.6, 10, 1.9], color: '#5E6B3A', crear: (_p, c) => arqueros(c ?? '#5E6B3A'),
    sinonimos: ['arqueros', 'arqueros cretenses', 'arqueros escitas', 'archers', 'saeteros', 'toxotai'],
    nota: 'Fragmento de 8 × 4 en orden abierto (≈ 1,3 m por hombre); arco compuesto de ≈ 1,2 m.'},
  'carro-de-guerra': {nombre: 'Carro de guerra (Egipto, Imperio Nuevo)', tipo: 'caballeria', epoca: 'Antigüedad', origen: 'EGY',
    metros: [4.4, 2.4, 2.1], color: '#2F5D8A', crear: (_p, c) => carro(c ?? '#2F5D8A'),
    sinonimos: ['carro de guerra', 'carros de guerra', 'chariot', 'war chariot', 'carro egipcio', 'carro hitita', 'cuadriga', 'biga'],
    nota: 'Carros de Tutankamón (Museo Egipcio de El Cairo): ruedas de 6 radios de ≈ 0,9 m, eje de ≈ 2,3 m; auriga y arquero. ' +
      'Largo con los caballos ≈ 4,4 m (incierto ±10 %).'},
  'elefante-de-guerra': {nombre: 'Elefante de guerra (con torre)', tipo: 'caballeria', epoca: 'Antigüedad', origen: 'IND',
    metros: [6.0, 2.0, 4.6], color: '#8A2F2A', crear: (_p, c) => elefante(c ?? '#8A2F2A'),
    sinonimos: ['elefante', 'elefantes', 'elefante de guerra', 'elefantes de guerra', 'war elephant', 'elefantes de anibal', 'elefantes de pirro'],
    nota: 'Elefante asiático macho: 2,5–3 m a la cruz (Shoshani y Tassy, 1996); torre de madera con dos tiradores (seléucidas, Pirro). ' +
      'Los de Aníbal eran africanos de bosque, más pequeños (≈ 2,4 m): incierto.'},
  'balista-romana': {nombre: 'Balista romana (torsión)', tipo: 'maquina', epoca: 'Antigüedad', origen: 'ITA',
    metros: [2.3, 2.2, 1.9], color: MADERA, crear: () => balista(),
    sinonimos: ['balista', 'ballista', 'catapulta', 'escorpion', 'scorpio', 'catapulta romana', 'artilleria romana', 'maquina de asedio'],
    nota: 'Proporciones de Vitruvio (10.10) y reconstrucciones de D. Baatz y A. Wilkins; tamaño de una balista de campaña (incierto ±20 %).'},
  trirreme: {nombre: 'Trirreme (Atenas, s. V a. C.)', tipo: 'buque', epoca: 'Antigüedad', origen: 'GRC',
    metros: [36.9, 5.45, 12.2], color: '#2F5D8A', crear: (_p, c) => trirreme(c ?? '#2F5D8A'),
    sinonimos: ['trireme', 'trirremes', 'galera griega', 'galera antigua', 'birreme', 'quinquerreme', 'olympias', 'flota ateniense'],
    nota: 'Reconstrucción Olympias (1987; Coates, Platis y Shaw): 36,9 × 5,45 m, 170 remeros en 3 órdenes, espolón de bronce. ' +
      'Mástil de ≈ 11 m estimado (los trirremes lo arriaban para combatir).'},
  // Edad Media
  caballeros: {nombre: 'Caballeros (carga de lanzas, s. XIII)', tipo: 'caballeria', epoca: 'Edad Media', origen: 'FRA',
    metros: [7.2, 8.4, 4.6], color: '#2E4E8C', crear: (_p, c) => caballeros(c ?? '#2E4E8C'),
    sinonimos: ['caballero', 'caballeros', 'knights', 'caballeria pesada', 'caballeria medieval', 'templarios', 'cruzados', 'hospitalarios'],
    nota: 'Fragmento de 6 × 2 jinetes con lanza calada, gran yelmo y gualdrapa; caballos de guerra de ≈ 1,5 m a la cruz ' +
      '(estudios osteológicos de A. Ameen y otros, 2021).'},
  piqueros: {nombre: 'Infantería con picas (cuadro suizo o schiltron)', tipo: 'infanteria', epoca: 'Edad Media', origen: 'CHE',
    metros: [9.8, 9.6, 5.4], color: '#6D2B25', crear: (_p, c) => piqueros(c ?? '#6D2B25'),
    sinonimos: ['picas', 'pica', 'piqueros', 'pikemen', 'schiltron', 'cuadro suizo', 'suizos', 'lansquenetes', 'infanteria medieval'],
    nota: 'Fragmento de 10 × 6; picas de 4,5–5,5 m (Hall, «Weapons and Warfare in Renaissance Europe»), 4 filas caladas.'},
  'arqueros-largos': {nombre: 'Arqueros largos ingleses', tipo: 'infanteria', epoca: 'Edad Media', origen: 'GBR',
    metros: [5.2, 13.5, 2.2], color: '#3E6A3A', crear: (_p, c) => arquerosLargos(c ?? '#3E6A3A'),
    sinonimos: ['arco largo', 'longbowmen', 'arqueros ingleses', 'arqueros galeses', 'azincourt', 'crecy'],
    nota: 'Arcos de 1,87–2,11 m (los del Mary Rose, 1545); estacas de 6 pies (Gesta Henrici Quinti). Fragmento de 10 × 3.'},
  trabuquete: {nombre: 'Trabuquete de contrapeso', tipo: 'maquina', epoca: 'Edad Media', origen: 'FRA',
    metros: [11.5, 3.6, 18], color: MADERA, crear: () => trabuquete(),
    sinonimos: ['trebuchet', 'trabuco', 'fundibulo', 'maquina de asedio medieval', 'catapulta medieval', 'warwolf'],
    nota: 'Reconstrucción del castillo de Warwick (2005): 18 m con el brazo alzado; brazo de 15 m en relación ≈ 1:4,5 (P. Chevedden). ' +
      'Proporciones del bastidor estimadas (±15 %).'},
  'castillo-muralla': {nombre: 'Castillo (lienzo de muralla con torres)', tipo: 'fortificacion', epoca: 'Edad Media', origen: 'FRA',
    metros: [8, 59, 21], color: '#9C2F23', crear: (_p, c) => castillo(c ?? '#9C2F23'),
    sinonimos: ['castillo', 'muralla', 'fortaleza', 'murallas', 'castle', 'fortificacion', 'torre puerta', 'asedio'],
    nota: 'Genérico (s. XII–XIII): lienzos de 11 m y torres de 17 m como en Caernarfon o Carcasona; no reproduce un castillo concreto.'},
  drakkar: {nombre: 'Drakkar vikingo (Skuldelev 2)', tipo: 'buque', epoca: 'Edad Media', origen: 'DNK',
    metros: [30, 3.8, 13.2], color: '#A3261E', crear: (_p, c) => drakkar(c ?? '#A3261E'),
    sinonimos: ['langskip', 'barco vikingo', 'vikingos', 'longship', 'snekkja', 'skeid', 'drakar'],
    nota: 'Skuldelev 2 (Museo de Barcos Vikingos de Roskilde): ≈ 30 × 3,8 m, 60 remos. La cabeza de dragón y la vela a franjas ' +
      'son reconstrucciones (inciertas).'},
  coca: {nombre: 'Coca hanseática (coca de Bremen)', tipo: 'buque', epoca: 'Edad Media', origen: 'DEU',
    metros: [23.3, 7.6, 27], color: '#B5231E', crear: (_p, c) => coca(c ?? '#B5231E'),
    sinonimos: ['cog', 'coca de bremen', 'kogge', 'hansa', 'barco medieval', 'nave medieval'],
    nota: 'Coca de Bremen de 1380 (Deutsches Schiffahrtsmuseum): 23,27 × 7,62 m, puntal 4,26 m. Mástil ≈ 25 m (réplica Ubena von ' +
      'Bremen; incierto ±10 %).'},
  // Edad Moderna
  tercio: {nombre: 'Tercio (picas y mangas de arcabuceros)', tipo: 'infanteria', epoca: 'Edad Moderna', origen: 'ESP',
    metros: [9, 19.5, 6.2], color: '#B5231E', crear: (_p, c) => tercio(c ?? '#B5231E'),
    sinonimos: ['tercios', 'tercios espanoles', 'tercio espanol', 'tercios de flandes', 'pike and shot', 'escuadron de picas'],
    nota: 'Fragmento: cuadro de picas de 8 × 8 con dos mangas de 4 × 5 arcabuceros y la cruz de Borgoña. Un tercio tenía ' +
      '≈ 1.500–3.000 hombres (Ordenanza de Génova, 1536); picas de ≈ 5 m.'},
  mosqueteros: {nombre: 'Mosqueteros en línea (s. XVII–XVIII)', tipo: 'infanteria', epoca: 'Edad Moderna', origen: 'FRA',
    metros: [3.6, 10.4, 2.0], color: '#2E4E8C', crear: (_p, c) => mosqueteros(c ?? '#2E4E8C'),
    sinonimos: ['mosquetero', 'mosqueteros', 'musketeers', 'arcabuceros', 'infanteria de linea', 'linea de fuego', 'casacas rojas'],
    nota: 'Tres filas (la primera rodilla en tierra), 0,85 m por hombre; mosquete de ≈ 1,5 m. Fragmento de 12 × 3.'},
  'canon-de-campana': {nombre: 'Cañón de campaña de 12 libras (Gribeauval)', tipo: 'maquina', epoca: 'Edad Moderna', origen: 'FRA',
    metros: [4.2, 1.9, 1.75], color: '#59603A', crear: () => canon(),
    sinonimos: ['canon', 'cañon', 'cañón', 'canones', 'artilleria', 'cannon', 'field gun', 'pieza de artilleria', 'gribeauval', 'napoleon 12'],
    nota: 'Sistema Gribeauval (1765): tubo de 12 libras de 2,29 m y ruedas de ≈ 1,45 m; largo con la flecha ≈ 4,2 m (±10 %).'},
  galeon: {nombre: 'Galeón español (s. XVI)', tipo: 'buque', epoca: 'Edad Moderna', origen: 'ESP',
    metros: [49, 10, 42], color: '#B5231E', crear: (_p, c) => galeon(c ?? '#B5231E'),
    sinonimos: ['galeon', 'galeón', 'galleon', 'galeon espanol', 'flota de indias', 'armada invencible', 'nao'],
    nota: 'Tipo de la réplica Galeón Andalucía (Fundación Nao Victoria, 2010): eslora 49 m, manga 10 m. Altura de arboladura ' +
      'estimada (35–42 m: incierta).'},
  'navio-de-linea': {nombre: 'Navío de línea (HMS Victory)', tipo: 'buque', epoca: 'Edad Moderna', origen: 'GBR',
    metros: [69.3, 15.8, 64], color: '#F2ECDD', crear: (_p, c) => navio(c ?? '#F2ECDD'),
    sinonimos: ['navio', 'navio de linea', 'ship of the line', 'hms victory', 'victory', 'santisima trinidad', 'trafalgar', 'tres puentes'],
    nota: 'HMS Victory (National Museum of the Royal Navy): 69,34 m de eslora total, manga 15,8 m, palo mayor 62,5 m; 104 cañones ' +
      'en tres puentes con la librea de Nelson. Vale para el Santísima Trinidad hasta tener pieza propia.'},
  'infanteria-napoleonica': {nombre: 'Infantería napoleónica (columna de ataque)', tipo: 'infanteria', epoca: 'Edad Moderna', origen: 'FRA',
    metros: [6.5, 8.6, 3.2], color: '#21409A', crear: (_p, c) => columnaNapoleonica(c ?? '#21409A'),
    sinonimos: ['napoleonicos', 'grande armee', 'grande armée', 'infanteria francesa', 'columna', 'batallon', 'guardia imperial', 'casacas azules'],
    nota: 'Columna de división de un batallón de ≈ 840 hombres (Reglamento de 1791) a 1 figura ≈ 6 hombres, con chacó y fusil ' +
      'Charleville (1,52 m) y el águila con la bandera modelo 1804.'},
  // Piezas propias de batallas concretas (Hastings, Gaugamela, Waterloo)
  'muro-de-escudos': {nombre: 'Muro de escudos anglosajón (Hastings, 1066)', tipo: 'infanteria', epoca: 'Edad Media', origen: 'GBR',
    metros: [5.6, 8.0, 3.4], color: '#B3261E', crear: (_p, c) => muroEscudos(c ?? '#B3261E'),
    sinonimos: ['muro de escudos', 'shield wall', 'shieldwall', 'huscarles', 'housecarls', 'fyrd', 'anglosajones', 'sajones',
      'ejercito de haroldo', 'infanteria sajona', 'hastings'],
    nota: 'Fragmento de 12 × 4 a ≈ 0,6 m por hombre (escudos de 0,8–0,9 m solapados; separación incierta ±20 %): huscarles ' +
      'con cota de malla, casco de nasal, escudo redondo o de cometa y hacha danesa en la primera fila, el fyrd con lanza ' +
      'detrás (Tapiz de Bayeux, escenas 51–52). El dragón de Wessex, como en el Tapiz.'},
  'carro-falcado': {nombre: 'Carro falcado persa (Gaugamela, 331 a. C.)', tipo: 'caballeria', epoca: 'Antigüedad', origen: 'IRN',
    metros: [5.1, 4.2, 2.1], color: '#B3362B', crear: (_p, c) => carroFalcado(c ?? '#B3362B'),
    sinonimos: ['carro falcado', 'carros falcados', 'scythed chariot', 'carro persa', 'carros persas', 'carro de hoces',
      'quadriga persa', 'gaugamela', 'cunaxa'],
    nota: 'Hoces de ≈ 0,9 m en los ejes y bajo la caja (Jenofonte, Anábasis 1.8.10), un auriga acorazado y cuatro caballos ' +
      '(Ciropedia 6.1.29–30 y 6.1.51), punta de lanza y cuchillas en el yugo en Gaugamela (Diodoro 17.53). Darío llevó ≈ 200 ' +
      '(Arriano 3.8.6). Ruedas de ≈ 1 m (Persépolis; incierto ±15 %).'},
  coraceros: {nombre: 'Coraceros franceses (1815)', tipo: 'caballeria', epoca: 'Edad Moderna', origen: 'FRA',
    metros: [6.6, 8.6, 4.1], color: '#21409A', crear: (_p, c) => coraceros(c ?? '#21409A'),
    sinonimos: ['coraceros', 'coracero', 'cuirassiers', 'cuirassier', 'caballeria napoleonica', 'caballeria pesada francesa',
      'carga de ney', 'caballeria francesa', 'cargas de caballeria waterloo'],
    nota: 'Fragmento de un escuadrón a dos filas, 8 × 2 rodilla con rodilla (≈ 1 m por jinete; Ordenanza de 1804): casco de ' +
      'acero con cimera de latón y crin, coraza, casaca azul y espada recta An XIII (hoja de 0,97 m); caballos de 1,55–1,60 m.'},
  'infanteria-de-linea': {nombre: 'Infantería de línea británica (1815, dos filas)', tipo: 'infanteria', epoca: 'Edad Moderna', origen: 'GBR',
    metros: [3.6, 9.5, 3.0], color: '#B3261E', crear: (_p, c) => lineaBritanica(c ?? '#B3261E'),
    sinonimos: ['infanteria de linea', 'infanteria britanica', 'casacas rojas', 'redcoats', 'line infantry', 'linea britanica',
      'wellington', 'linea de dos filas', 'brown bess'],
    nota: 'Fragmento de 16 × 2 a 0,56 m por hombre (22 pulgadas: Dundas, 1792); Wellington formaba a dos filas. Chacó ' +
      '«Belgic» de 1812, casaca roja, pantalón gris y mosquete Brown Bess India Pattern (1,40 m) con bayoneta; la bandera del Rey.'},
  // Estandartes
  'estandarte-spqr': {nombre: 'Estandarte SPQR (vexillum y águila)', tipo: 'estandarte', epoca: 'Antigüedad', origen: 'ITA',
    metros: [0.9, 0.9, 3.3], color: '#A3261E', crear: (_p, c) => ESTANDARTE_SPQR(c ?? '#A3261E'),
    sinonimos: ['spqr', 'aquila', 'vexillum', 'aguila romana', 'estandarte romano', 'roma'],
    nota: 'Vexillum de paño rojo con SPQR bajo el águila (aquila); ≈ 3 m de alto (relieves de la Columna Trajana).'},
  'aguila-napoleonica': {nombre: 'Águila napoleónica con bandera (1804)', tipo: 'estandarte', epoca: 'Edad Moderna', origen: 'FRA',
    metros: [0.9, 0.9, 3.0], color: '#21409A', crear: () => AGUILA_NAPOLEON('#21409A'),
    sinonimos: ['aguila imperial', 'aguila francesa', 'bandera napoleonica', 'napoleon', 'aigle'],
    nota: 'Águila de bronce dorado de Thomire sobre bandera modelo 1804 (rombo blanco con «Empereur Napoléon»).'},
  'estandarte-cuervo': {nombre: 'Estandarte del cuervo (vikingo)', tipo: 'estandarte', epoca: 'Edad Media', origen: 'DNK',
    metros: [0.9, 0.9, 3.4], color: '#A3261E', crear: (_p, c) => ESTANDARTE_CUERVO(c ?? '#A3261E'),
    sinonimos: ['cuervo', 'raven banner', 'hrafnsmerki', 'estandarte vikingo', 'bandera vikinga'],
    nota: 'Hrafnsmerki: descrito en la Crónica Anglosajona (878) y en sagas; ningún original conservado (aspecto incierto).'},
  'pendon-medieval': {nombre: 'Pendón medieval (cruz)', tipo: 'estandarte', epoca: 'Edad Media', origen: 'FRA',
    metros: [0.9, 0.9, 3.8], color: '#2E4E8C', crear: (_p, c) => PENDON_MEDIEVAL(c ?? '#2E4E8C'),
    sinonimos: ['pendon', 'estandarte medieval', 'bandera medieval', 'cruzada', 'banner'],
    nota: 'Pendón de paño con cruz (genérico: el color, el del bando).'},
  'bandera-borgona': {nombre: 'Bandera de la cruz de Borgoña (tercios)', tipo: 'estandarte', epoca: 'Edad Moderna', origen: 'ESP',
    metros: [0.9, 0.9, 3.8], color: '#B5231E', crear: () => BANDERA_BORGONA('#B5231E'),
    sinonimos: ['cruz de borgona', 'aspa de borgona', 'bandera tercios', 'aspa de san andres', 'bandera espanola antigua'],
    nota: 'Aspa roja de troncos nudosos sobre blanco, enseña de los ejércitos de la Monarquía Hispánica (s. XVI–XVIII).'},
};
