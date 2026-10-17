// Piezas de bajo detalle para la vida de calle de la ciudad 3D (src/ciudad-vida3d.ts): una sola geometría por pieza, en
// metros (x derecha, y adelante, z arriba), con el color en el vértice (oclusión al pie, cristales, ruedas) y la parte que
// se tiñe por instancia en blanco. Pensadas para instanciarse por miles: pocas decenas o cientos de triángulos.
//   · coche, taxi y autobús: los del kit urbano (src/kit-urbano.ts); el coche y el taxi, con su geometría de fondo
//     (geometriaCocheSimple), y el autobús, aplanado (aplanar: toda la pieza en una geometría con el color de cada
//     material horneado en el vértice);
//   · farola (columna de fundición verde en París, de acero gris en el resto), peatón, traviesa y carril, pretil de muelle;
//   · barcos: bateau-mouche (≈ 30 × 6 m, el de los Bateaux Parisiens/Mouches: casco oscuro y cabina acristalada larga),
//     péniche de gálibo Freycinet (38,5 × 5,05 m, la medida de las esclusas francesas desde 1879) y lancha (6 × 2,2 m).
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {geometriaCocheSimple, KIT_URBANO} from './kit-urbano';

/** Geometría no indexada con solo posición, normal y color (lo que piden mergeGeometries y los materiales de aquí). */
const limpia = (g: THREE.BufferGeometry, color: THREE.Color | string, ao = 0) => {
  const x = (g.index ? g.toNonIndexed() : g.clone());
  for (const k of Object.keys(x.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') x.deleteAttribute(k);
  if (!x.getAttribute('normal')) x.computeVertexNormals();
  const p = x.getAttribute('position');
  const prev = x.getAttribute('color') as THREE.BufferAttribute | undefined;
  const c = new THREE.Color(color);
  x.computeBoundingBox();
  const z0 = x.boundingBox!.min.z;
  const z1 = x.boundingBox!.max.z;
  const arr = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    // Oclusión: hasta `ao` más oscuro al pie de la pieza.
    const k = ao > 0 ? 1 - ao * (1 - THREE.MathUtils.clamp((p.getZ(i) - z0) / Math.max(1e-3, z1 - z0), 0, 1)) : 1;
    const [r, gg, b] = prev ? [prev.getX(i), prev.getY(i), prev.getZ(i)] : [1, 1, 1];
    arr.set([c.r * r * k, c.g * gg * k, c.b * b * k], i * 3);
  }
  x.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return x;
};
const caja = (w: number, l: number, h: number, x: number, y: number, z: number, color: string, ao = 0) =>
  limpia(new THREE.BoxGeometry(w, l, h).translate(x, y, z + h / 2), color, ao);
const cil = (r1: number, r2: number, h: number, x: number, y: number, z: number, color: string, lados = 6) =>
  limpia(new THREE.CylinderGeometry(r2, r1, h, lados).rotateX(Math.PI / 2).translate(x, y, z + h / 2), color);
const unir = (partes: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(partes)!;
  g.computeBoundingSphere();
  return g;
};
/** Prisma de planta `pts` (x, y) extruido de z0 a z1. */
const prisma = (pts: [number, number][], z0: number, z1: number, color: string, ao = 0) => {
  const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
  return limpia(new THREE.ExtrudeGeometry(s, {depth: z1 - z0, bevelEnabled: false}).translate(0, 0, z0), color, ao);
};

/**
 * Toda una pieza del kit en una geometría: cada malla (y cada instancia) con su transformación y el color de su
 * material multiplicado por el de vértice; las texturas se pierden (a la distancia del tráfico no se ven). Devuelve la
 * geometría en metros, base en z = 0, frente a +y.
 */
export const aplanar = (pieza: THREE.Object3D, minimo = 0) => {
  pieza.updateMatrixWorld(true);
  const metros = (pieza.userData.metros as number[] | undefined) ?? [1, 1, 1];
  const escala = Math.max(...metros);
  const partes: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4();
  const mi = new THREE.Matrix4();
  pieza.traverse((o) => {
    const malla = o as THREE.Mesh;
    if (!malla.isMesh || !malla.visible) return;
    const mat = (Array.isArray(malla.material) ? malla.material[0] : malla.material) as THREE.MeshStandardMaterial;
    if (mat.transparent && mat.opacity < 0.3) return;
    const color = mat.color ? mat.color.clone() : new THREE.Color('#888888');
    // Lo que brilla (faros, rótulos) sale algo más claro.
    if (mat.emissive && mat.emissiveIntensity > 0) color.lerp(mat.emissive, 0.3);
    const inst = o as THREE.InstancedMesh;
    const n = inst.isInstancedMesh ? inst.count : 1;
    if (!malla.geometry.boundingBox) malla.geometry.computeBoundingBox();
    const caja = malla.geometry.boundingBox!;
    for (let i = 0; i < n; i++) {
      m.copy(malla.matrixWorld);
      if (inst.isInstancedMesh) {
        inst.getMatrixAt(i, mi);
        m.multiply(mi);
      }
      const total = new THREE.Matrix4().makeScale(escala, escala, escala).multiply(m);
      // Piezas menores que `minimo` (tornillos, tiradores, retrovisores): fuera, a esta distancia no se ven.
      if (minimo > 0 && caja.clone().applyMatrix4(total).getSize(new THREE.Vector3()).length() < minimo) continue;
      const g = limpia(malla.geometry, color);
      g.applyMatrix4(total);
      partes.push(g);
    }
  });
  return unir(partes);
};

// ── Tráfico ──────────────────────────────────────────────────────────────────────────────────────────────────────

let memoCoche: THREE.BufferGeometry | null = null;
/** Coche de fondo del kit (4,7 × 1,8 m): carrocería blanca para teñir por instancia. */
export const geoCoche = () => (memoCoche ??= unir([limpia(geometriaCocheSimple(), '#FFFFFF')]));

let memoTaxi: THREE.BufferGeometry | null = null;
/** Taxi de Nueva York: el coche de fondo con el rótulo luminoso del techo (todo se tiñe de amarillo por instancia). */
export const geoTaxi = () => (memoTaxi ??= unir([geoCoche(), caja(0.78, 0.26, 0.24, 0, -0.25, 1.43, '#FFFFFF')]));

const memoBus = new Map<string, THREE.BufferGeometry>();
/** Autobús del kit (urbano de 12 m o de dos pisos), aplanado: ≈ 2–4 mil triángulos, pocos por vista. */
export const geoAutobus = (variante: 'urbano' | 'dos-pisos' = 'urbano') => {
  let g = memoBus.get(variante);
  if (!g) {
    try {
      g = aplanar(KIT_URBANO['autobus-urbano'].crear(variante), 0.9);
    } catch {
      // Sin lienzo (pruebas en node): una caja con cristales.
      g = unir([caja(2.55, 12, 2.6, 0, 0, 0.3, '#F2F2EE', 0.3), caja(2.6, 10, 0.9, 0, 0.3, 1.5, '#26323A')]);
    }
    memoBus.set(variante, g);
  }
  return g;
};

let memoCocheLejos: THREE.BufferGeometry | null = null;
/**
 * El coche de lejos (más allá de ~300 m de la cámara, donde mide menos de 20 px): la silueta del de fondo en tres cajas
 * (carrocería, habitáculo con cristales y techo) y sus luces; 60 triángulos en vez de 560.
 */
export const geoCocheLejos = () => (memoCocheLejos ??= unir([
  caja(1.78, 4.6, 0.62, 0, 0, 0.3, '#FFFFFF', 0.35), caja(1.56, 2.5, 0.46, 0, -0.15, 0.92, '#26313A'),
  caja(1.5, 1.05, 0.05, 0, -0.2, 1.38, '#FFFFFF'), caja(1.8, 0.04, 0.12, 0, 2.3, 0.62, '#E8E6DC'), caja(1.8, 0.04, 0.12, 0, -2.3, 0.72, '#5A1214'),
]));
let memoBusLejos: THREE.BufferGeometry | null = null;
/** El autobús de lejos: caja con la banda de ventanas (el color, el del kit urbano: blanco con franja azul). */
export const geoAutobusLejos = () => (memoBusLejos ??= unir([caja(2.55, 12, 2.55, 0, 0, 0.3, '#F2F2EE', 0.3),
  caja(2.6, 10.8, 1.05, 0, 0.3, 1.45, '#26323A'), caja(2.6, 11.4, 0.18, 0, 0, 0.75, '#1F5FA8')]));

/** Colores de coche habituales (los del kit: grises, blanco, negro, plata, azul, rojo…). */
export const COLORES_COCHE = ['#D9DADB', '#2B2E33', '#9AA0A6', '#F1F1EE', '#4A5866', '#7A2A2A', '#2F4A6B', '#5E6A60', '#B5B0A5',
  '#1D1F22', '#E6E4DE', '#3B4250'];

// ── Mobiliario ───────────────────────────────────────────────────────────────────────────────────────────────────

const memoFarola = new Map<string, THREE.BufferGeometry>();
/**
 * Farola de 8 m con brazo hacia la calzada (+x) y luminaria; la parte que se enciende de noche va aparte
 * (geoLuminaria). París: columna de fundición verde oscuro (#2E3B33, la de la ciudad); en el resto, acero gris.
 */
export const geoFarola = (paris: boolean) => {
  const k = paris ? 'p' : 'g';
  let g = memoFarola.get(k);
  if (!g) {
    const col = paris ? '#2E3B33' : '#6E7378';
    g = unir([
      cil(0.2, 0.16, 0.9, 0, 0, 0, col, 8), cil(0.11, 0.07, 7.2, 0, 0, 0.9, col, 6),
      caja(1.5, 0.08, 0.08, 0.7, 0, 7.75, col), caja(0.55, 0.3, 0.16, 1.35, 0, 7.6, paris ? '#1F2622' : '#4A4F55'),
    ]);
    memoFarola.set(k, g);
  }
  return g;
};
/**
 * Farola de lejos (más allá de FAROLA_LEJOS m de la cámara, src/ciudad-vida3d.ts): el mismo poste, brazo y cabeza con
 * cajas (36 triángulos en vez de 80); allí el poste mide menos de un píxel de ancho y no se distingue del cilindro.
 */
const memoFarolaLejos = new Map<string, THREE.BufferGeometry>();
export const geoFarolaLejos = (paris: boolean) => {
  const k = paris ? 'p' : 'g';
  let g = memoFarolaLejos.get(k);
  if (!g) {
    const col = paris ? '#2E3B33' : '#6E7378';
    g = unir([caja(0.2, 0.2, 7.9, 0, 0, 0, col), caja(1.5, 0.08, 0.08, 0.7, 0, 7.75, col),
      caja(0.55, 0.3, 0.16, 1.35, 0, 7.6, paris ? '#1F2622' : '#4A4F55')]);
    memoFarolaLejos.set(k, g);
  }
  return g;
};
/** La luminaria de la farola (en su sitio: x 1,35, z 7,55): blanca para teñir (gris de día, ámbar de noche). */
let memoLuminaria: THREE.BufferGeometry | null = null;
export const geoLuminaria = () => (memoLuminaria ??= unir([caja(0.44, 0.24, 0.07, 1.35, 0, 7.53, '#FFFFFF')]));
/** Altura y saliente de la luz de la farola (para el halo y la mancha de luz). */
export const LUZ_FAROLA = {x: 1.35, z: 7.5};

let memoCuerpo: THREE.BufferGeometry | null = null;
let memoCabeza: THREE.BufferGeometry | null = null;
/** Peatón de 1,7 m: piernas oscuras, torso y brazos (se tiñen por instancia: la ropa) y la cabeza aparte (la piel). */
export const geoPeaton = () => (memoCuerpo ??= unir([
  caja(0.13, 0.16, 0.82, -0.09, 0, 0, '#3A3C40'), caja(0.13, 0.16, 0.82, 0.09, 0, 0, '#3A3C40'),
  caja(0.42, 0.24, 0.62, 0, 0, 0.8, '#FFFFFF', 0.2), caja(0.1, 0.12, 0.56, -0.26, 0, 0.84, '#FFFFFF'),
  caja(0.1, 0.12, 0.56, 0.26, 0, 0.84, '#FFFFFF'),
]));
export const geoCabeza = () => (memoCabeza ??= unir([limpia(new THREE.IcosahedronGeometry(0.12, 1).translate(0, 0, 1.56), '#FFFFFF'),
  caja(0.1, 0.1, 0.06, 0, 0, 1.42, '#FFFFFF')]));
export const COLORES_ROPA = ['#2B3442', '#6E2B2B', '#D8D3C8', '#33473A', '#1F1F22', '#8A7458', '#3E5C7A', '#A8A39A', '#5B3C55', '#C2A35E'];
export const COLORES_PIEL = ['#E8C6A8', '#D2A483', '#A87452', '#7A4E33', '#F0D2BA'];

let memoSombrilla: THREE.BufferGeometry | null = null;
/**
 * Terraza de café: sombrilla de 2,6 m (lona blanca para teñir por instancia, mástil oscuro) con su velador redondo y dos
 * sillas: lo que se ve en la acera delante de un café o un restaurante.
 */
export const geoSombrilla = () => (memoSombrilla ??= (() => {
  const lona = limpia(new THREE.ConeGeometry(1.3, 0.45, 8, 1).rotateX(Math.PI / 2).translate(0, 0, 2.15 + 0.225), '#FFFFFF');
  const faldon = limpia(new THREE.CylinderGeometry(1.3, 1.3, 0.12, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 2.09), '#FFFFFF');
  return unir([lona, faldon, cil(0.03, 0.03, 2.2, 0, 0, 0, '#2B2B2B', 5), cil(0.36, 0.36, 0.04, 0, 0, 0.72, '#D9D6CF', 10),
    cil(0.04, 0.04, 0.72, 0, 0, 0, '#3A3A3A', 4), caja(0.42, 0.42, 0.05, 0.7, 0, 0.45, '#5C4A3A'), caja(0.42, 0.42, 0.05, -0.7, 0, 0.45, '#5C4A3A'),
    caja(0.42, 0.05, 0.45, 0.7, 0.2, 0.45, '#5C4A3A'), caja(0.42, 0.05, 0.45, -0.7, -0.2, 0.45, '#5C4A3A')]);
})());
export const COLORES_LONA = ['#F2EEE4', '#9E2B25', '#1F3B5A', '#2F5A3C', '#E8DCC0', '#C9A24A', '#F4F4F2', '#5B2A3A'];

/** Traviesa de hormigón (2,6 × 0,26 × 0,16 m, la monobloque europea) y carril (perfil de 7 × 15 cm, largo 1 en y). */
let memoTraviesa: THREE.BufferGeometry | null = null;
let memoCarril: THREE.BufferGeometry | null = null;
export const geoTraviesa = () => (memoTraviesa ??= unir([caja(2.6, 0.26, 0.16, 0, 0, 0, '#FFFFFF')]));
export const geoCarril = () => (memoCarril ??= unir([caja(0.07, 1, 0.15, 0, 0, 0.12, '#FFFFFF')]));
/** Pretil de muelle: 0,5 m de ancho y 1 de alto, largo 1 en y (se estira por tramo); coronación más clara. */
let memoPretil: THREE.BufferGeometry | null = null;
export const geoPretil = () => (memoPretil ??= unir([caja(0.5, 1, 0.85, 0, 0, 0, '#D9D0BF', 0.25), caja(0.62, 1, 0.12, 0, 0, 0.85, '#EDE6D8')]));

let memoSemaforo: THREE.BufferGeometry | null = null;
/**
 * Semáforo de columna del kit urbano (3,6 m, cabeza vehicular de tres focos a 2,3–3,25 m mirando a −y y cabeza peatonal
 * de lado), aplanado. Los focos se pintan apagados: el encendido (geoFoco) va aparte, según la fase del cruce.
 */
export const geoSemaforo = () => (memoSemaforo ??= (() => {
  try {
    const g = aplanar(KIT_URBANO.semaforo.crear('columna'), 0.05);
    g.computeBoundingBox();
    // Al pie, en el centro del poste (normalizar centra la caja de la pieza, que incluye la cabeza peatonal).
    const b = g.boundingBox!;
    g.translate(0, 0, -b.min.z);
    return g;
  } catch {
    return unir([cil(0.08, 0.06, 3.3, 0, 0, 0, '#2D3133', 8), caja(0.32, 0.25, 0.95, 0, 0.12, 2.3, '#24282A')]);
  }
})());
/** El foco encendido: un disco de 0,22 m delante de la cabeza (blanco: se tiñe por instancia). */
let memoFoco: THREE.BufferGeometry | null = null;
export const geoFoco = () => (memoFoco ??= unir([caja(0.24, 0.05, 0.24, 0, 0, -0.12, '#FFFFFF')]));
/** Posición de los focos en el poste: y delante de la cabeza, z de cada uno (rojo, ámbar, verde; índice = estado). */
export const FOCOS_SEMAFORO = {y: -0.04, z: [3.08, 2.78, 2.48]};

/** Alcorque: el cuadrado de tierra con rejilla al pie de los árboles de la acera (1,3 m). */
let memoAlcorque: THREE.BufferGeometry | null = null;
export const geoAlcorque = () => (memoAlcorque ??= unir([caja(1.4, 1.4, 0.04, 0, 0, 0, '#8E877C'), caja(1.18, 1.18, 0.05, 0, 0, 0, '#4E4337')]));

// ── Barcos ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** Planta de casco con proa afilada a +y y popa roma: largo L, manga B. */
const planta = (L: number, B: number, proa = 0.22): [number, number][] => {
  const y1 = L / 2, y0 = -L / 2, h = B / 2;
  const pts: [number, number][] = [[-h * 0.92, y0], [h * 0.92, y0], [h, y0 + L * 0.08], [h, y1 - L * proa]];
  for (let i = 1; i <= 6; i++) {
    const t = i / 6;
    pts.push([h * Math.cos(t * Math.PI / 2) ** 1.2, y1 - L * proa * (1 - Math.sin(t * Math.PI / 2))]);
  }
  for (let i = 5; i >= 1; i--) {
    const t = i / 6;
    pts.push([-h * Math.cos(t * Math.PI / 2) ** 1.2, y1 - L * proa * (1 - Math.sin(t * Math.PI / 2))]);
  }
  pts.push([-h, y1 - L * proa], [-h, y0 + L * 0.08]);
  return pts;
};
const encoger = (pts: [number, number][], kx: number, ky: number, dy = 0): [number, number][] => pts.map(([x, y]) => [x * kx, y * ky + dy]);

let memoMouche: THREE.BufferGeometry | null = null;
/** Bateau-mouche: casco azul noche, franja blanca, cabina acristalada casi de proa a popa, techo blanco. */
export const geoBateauMouche = () => (memoMouche ??= (() => {
  const p = planta(30, 6.2, 0.18);
  return unir([
    prisma(p, -0.4, 0.75, '#1F2C3D', 0.35), prisma(encoger(p, 1.0, 1.0), 0.75, 0.95, '#EDEDE8'),
    prisma(encoger(p, 0.86, 0.8, -1.2), 0.95, 2.45, '#5D7F8E'), prisma(encoger(p, 0.88, 0.82, -1.2), 2.45, 2.6, '#F4F4F0'),
    // Montantes de la cabina: franjas oscuras sobre el vidrio.
    ...Array.from({length: 9}, (_, i) => caja(5.5, 0.18, 1.5, 0, -11 + i * 2.5, 0.95, '#E8E8E2')),
    caja(1.6, 2.2, 0.9, 0, -13.2, 2.6, '#F4F4F0'),
  ]);
})());

let memoPeniche: THREE.BufferGeometry | null = null;
/** Péniche Freycinet (38,5 × 5,05 m): casco negro con borda roja, bodega con escotillas, timonera blanca a popa. */
export const geoPeniche = () => (memoPeniche ??= (() => {
  const p = planta(38.5, 5.05, 0.1);
  return unir([
    prisma(p, -0.5, 1.0, '#202224', 0.3), prisma(p, 1.0, 1.25, '#7A2A24'),
    caja(4.2, 27, 0.75, 0, 2.5, 1.0, '#6B5A45'), ...Array.from({length: 7}, (_, i) => caja(4.3, 0.14, 0.82, 0, -10.2 + i * 4.2, 1.0, '#4A3E31')),
    caja(3.4, 3.2, 2.2, 0, -16.2, 1.0, '#ECEAE2', 0.2), caja(3.6, 3.5, 0.15, 0, -16.2, 3.2, '#3D4246'),
    caja(2.6, 0.06, 0.7, 0, -14.58, 2.1, '#2C3A42'),
  ]);
})());

let memoLancha: THREE.BufferGeometry | null = null;
/** Lancha o barca de paseo (6 × 2,2 m): casco blanco, consola y toldo. */
export const geoLancha = () => (memoLancha ??= (() => {
  const p = planta(6, 2.2, 0.35);
  return unir([prisma(p, -0.2, 0.55, '#F2F2EE', 0.3), prisma(encoger(p, 0.8, 0.8), 0.55, 0.62, '#B9A78A'),
    caja(0.8, 0.7, 0.7, 0, -0.4, 0.62, '#2E4A5C')]);
})());

/** Medidas (largo, manga) de cada barco, para colocarlos en el cauce. */
export const BARCOS = {mouche: [30, 6.2], peniche: [38.5, 5.05], lancha: [6, 2.2]} as const;
