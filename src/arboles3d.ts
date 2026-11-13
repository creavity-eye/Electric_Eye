// Árboles de la ciudad 3D (src/ciudad3d.ts): las teselas de OpenMapTiles no traen árboles sueltos, así que se plantan
// aquí a partir de lo que sí traen, con una capa Three.js instanciada:
//   · parques, jardines y bosques (landcover: subclass park, garden, wood, forest…): arbolado con claros, más denso en
//     el bosque, sin pisar el césped de los parterres (subclass grass/meadow, que OSM dibuja dentro del parque) ni los
//     edificios;
//   · alineaciones en las avenidas (transportation class trunk/primary/secondary/tertiary a nivel): una fila a cada lado,
//     en la acera, cada ~9 m, con su alcorque. Cuánto se arbolan las calles depende del aspecto de la ciudad.
// Especies por región (aspecto de la ciudad) y por sitio: plátano de sombra en los bulevares (copa ancha y clara),
// frondosas redondeadas (tilo, roble, encina), coníferas en los bosques del norte, pino piñonero y ciprés en la región
// mediterránea, palmeras en la tropical y la árida. Cada copa es un racimo de bolas deformadas con oclusión en el color
// de vértice (oscura abajo y dentro, clara arriba), con tono, tamaño, giro y proporciones variables por árbol; reciben
// el sol de la ciudad y la sombra de los edificios (si un edificio tapa el sol a la altura de la copa, la copa sale en
// sombra) y proyectan una sombra alargada en la dirección del sol, además de la de contacto al pie.
// Las posiciones salen de una rejilla fija en el mundo con desplazamiento pseudoaleatorio por celda: el mismo árbol en el
// mismo sitio en la vista previa y en el vídeo, fotograma a fotograma. Se replantan al cargar teselas nuevas o al salir
// la cámara de la zona plantada, nunca en cada fotograma. Tope de 24 000 árboles; ≈ 150–600 triángulos por copa de cerca.
// Nivel de detalle: la copa cuya anchura en pantalla baja de COPA_LEJOS_PX píxeles se dibuja con su versión lejana (las
// mismas matas con la cuarta parte de caras; conos, husos y hojas con menos lados) y las que caen fuera del encuadre no
// se dibujan. Se decide en cada fotograma solo con la cámara de ese fotograma: vista previa y vídeo dan lo mismo.
import type {CustomLayerInterface, GeoJSONFeature, Map as MapLibre} from 'maplibre-gl';
import {MercatorCoordinate} from 'maplibre-gl';
import * as THREE from 'three';
import {mergeGeometries, mergeVertices} from './fusion3d';
import {solCiudad} from './sol-ciudad';
import {FUENTE_CIUDAD, PREFIJO_CIUDAD} from './ciudad3d';
import {geoAlcorque} from './ciudad-vida-piezas';
import {elevacion, hayTerreno, versionTerreno} from './terreno-ciudad';
import {OPTIMIZAR_3D} from './optimizar3d';
import {reloj, toca} from './trozos';
import {enRendimiento} from './fluidez';
import {situarCamara} from './camara-capa3d';
import {despejado, versionDespejes} from './zonas-despejadas';

/** Cuánto arbolado lleva cada aspecto de ciudad (src/ciudad3d.ts): densidad en parques y en avenidas, y su verde. */
export type ConfigArboles = {activo: boolean; noche: boolean; calles: number; parques: number; verdes: string[]; aspecto?: string};
const POR_DEFECTO: ConfigArboles = {activo: false, noche: false, calles: 0.6, parques: 1, verdes: ['#6E8A52', '#7C9659', '#62804C', '#88A062']};
let config: ConfigArboles = POR_DEFECTO;
/** Lo fija construirEstilo con la ciudad 3D (src/estilos.ts). */
export const configurarArboles = (c: Partial<ConfigArboles>) => {
  config = {...POR_DEFECTO, ...c};
  for (const capa of capas) capa.reconfigurar();
};

const MAX = 24000;
const ZOOM_MIN = 14.2;
const VERDE_PARQUE = ['park', 'garden', 'wood', 'forest', 'recreation_ground', 'village_green', 'cemetery', 'scrub'];
const CESPED = ['grass', 'meadow', 'golf_course', 'allotments', 'flowerbed'];
/** Semiancho de calzada (m) por clase, como en src/ciudad3d.ts (ANCHO_VIA) más la acera hasta la fila de árboles. */
const SEMIANCHO: Record<string, number> = {trunk: 10, primary: 8.5, secondary: 7, tertiary: 6};

// ── Especies ────────────────────────────────────────────────────────────────────────────────────────────────────
type Especie = 'redonda' | 'platano' | 'conifera' | 'pino' | 'cipres' | 'palmera';
const ESPECIES: Especie[] = ['redonda', 'platano', 'conifera', 'pino', 'cipres', 'palmera'];
type Mezcla = [Especie, number][];
/** Qué se planta en cada aspecto: en las aceras, en los parques y en los bosques. */
const FLORA: Record<string, {calle: Mezcla; parque: Mezcla; bosque: Mezcla}> = {
  paris: {calle: [['platano', 0.85], ['redonda', 0.15]], parque: [['redonda', 0.55], ['platano', 0.3], ['conifera', 0.15]],
    bosque: [['redonda', 0.7], ['conifera', 0.3]]},
  europa: {calle: [['platano', 0.5], ['redonda', 0.5]], parque: [['redonda', 0.6], ['conifera', 0.25], ['platano', 0.15]],
    bosque: [['redonda', 0.55], ['conifera', 0.45]]},
  mediterranea: {calle: [['platano', 0.55], ['redonda', 0.2], ['pino', 0.15], ['palmera', 0.1]],
    parque: [['pino', 0.32], ['cipres', 0.22], ['redonda', 0.36], ['palmera', 0.1]], bosque: [['pino', 0.45], ['redonda', 0.4], ['cipres', 0.15]]},
  norteamerica: {calle: [['redonda', 0.7], ['platano', 0.3]], parque: [['redonda', 0.65], ['conifera', 0.25], ['platano', 0.1]],
    bosque: [['redonda', 0.5], ['conifera', 0.5]]},
  asia: {calle: [['redonda', 0.55], ['platano', 0.45]], parque: [['redonda', 0.6], ['pino', 0.2], ['conifera', 0.2]],
    bosque: [['redonda', 0.6], ['conifera', 0.4]]},
  arido: {calle: [['palmera', 0.7], ['redonda', 0.3]], parque: [['palmera', 0.5], ['redonda', 0.3], ['cipres', 0.2]],
    bosque: [['redonda', 0.6], ['pino', 0.4]]},
  tropical: {calle: [['palmera', 0.55], ['redonda', 0.45]], parque: [['redonda', 0.55], ['palmera', 0.45]],
    bosque: [['redonda', 0.85], ['palmera', 0.15]]},
};
const elegir = (m: Mezcla, r: number): Especie => {
  let a = 0;
  for (const [e, p] of m) {
    a += p;
    if (r < a) return e;
  }
  return m[m.length - 1][0];
};
/** Tamaño de cada especie: radio de copa [min, máx] y altura total [min, máx], en metros (medias de árboles urbanos). */
const TAMAÑO: Record<Especie, {r: [number, number]; h: [number, number]; verde?: string}> = {
  redonda: {r: [3, 5], h: [9, 15]},
  platano: {r: [4.6, 6.6], h: [15, 23], verde: '#86A05A'}, // Platanus × hispanica: 20–30 m en los bulevares
  conifera: {r: [2.2, 3.4], h: [13, 21], verde: '#4C6A45'},
  pino: {r: [4.2, 6.2], h: [12, 18], verde: '#5F7A48'}, // Pinus pinea: copa en parasol a 10–15 m
  cipres: {r: [1.0, 1.5], h: [11, 18], verde: '#3E5A3A'}, // Cupressus sempervirens: columna de 1–3 m de ancho
  palmera: {r: [3.4, 4.6], h: [9, 16], verde: '#6E9150'},
};

/** Hash entero → [0, 1) (determinista: el mismo árbol en cada fotograma y en cada equipo). */
const hash = (a: number, b: number, s = 0) => {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(s, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Ruido de valor suave (celdas de 60 m): claros y bosquetes en los parques. */
const ruido = (x: number, y: number) => {
  const [cx, cy] = [Math.floor(x / 60), Math.floor(y / 60)];
  const [fx, fy] = [x / 60 - cx, y / 60 - cy];
  const s = (t: number) => t * t * (3 - 2 * t);
  const a = hash(cx, cy, 7), b = hash(cx + 1, cy, 7), c = hash(cx, cy + 1, 7), d = hash(cx + 1, cy + 1, 7);
  return a + (b - a) * s(fx) + (c - a) * s(fy) + (a - b - c + d) * s(fx) * s(fy);
};

// ── Geometrías (copa de radio ~1 centrada en z = 0; tronco de alto 1) ───────────────────────────────────────────────
/** Mientras se construyen las geometrías lejanas (ver geometrias(true)). */
let lejos = false;
/** Anchura en pantalla (px del búfer de dibujo) por debajo de la cual una copa usa su versión lejana. */
const COPA_LEJOS_PX = 14;
/** Pone color de vértice: oscuro abajo y hacia el eje (oclusión), claro arriba, con motas de hojas. */
const colorear = (g: THREE.BufferGeometry, semilla: number, oscuro = 0.5) => {
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const p = g.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const t = (z - bb.min.z) / Math.max(1e-3, bb.max.z - bb.min.z);
    const radial = Math.min(1, Math.hypot(x, y) / Math.max(1e-3, (bb.max.x - bb.min.x) / 2));
    const motas = 0.92 + 0.16 * Math.sin(x * 5.3 + semilla) * Math.sin(y * 4.7 - semilla) * Math.sin(z * 6.1 + semilla * 0.5);
    const k = (oscuro + (1 - oscuro) * (0.35 + 0.65 * t) * (0.75 + 0.25 * radial)) * motas * (0.9 + 0.25 * t * t);
    c.set([k, k, k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
};
/** Bola deformada (icosaedro subdividido con ruido): una mata de la copa. */
const bola = (cx: number, cy: number, cz: number, r: number, sz: number, semilla: number, detalle = lejos ? 0 : 1) => {
  const g = new THREE.IcosahedronGeometry(r, detalle);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + 0.18 * Math.sin(x / r * 3.3 + semilla) * Math.cos(y / r * 2.9 - semilla) + 0.1 * Math.sin(z / r * 4.7 + semilla * 2);
    p.setXYZ(i, cx + x * k, cy + y * k, cz + z * k * sz);
  }
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const m = mergeVertices(g);
  m.computeVertexNormals();
  return m.toNonIndexed();
};
const racimo = (matas: [number, number, number, number][], sz: number, semilla: number, oscuro = 0.5) => {
  const g = mergeGeometries(matas.map(([x, y, z, r], i) => bola(x, y, z, r, sz, semilla + i * 1.7)))!;
  return colorear(g, semilla, oscuro);
};
const geometrias = (enLejos = false): Record<Especie, THREE.BufferGeometry[]> => {
  lejos = enLejos;
  try {
    return geometrias2();
  } finally {
    lejos = false;
  }
};
const geometrias2 = (): Record<Especie, THREE.BufferGeometry[]> => {
  // Frondosa redondeada: una mata central y cinco alrededor, algo más bajas; dos variantes.
  const redonda = [0, 1].map((v) => racimo(([[0, 0, 0.12, 0.72], [0.42, 0.12, -0.08, 0.55], [-0.38, 0.28, -0.05, 0.52],
    [0.05, -0.45, -0.1, 0.55], [-0.25, -0.2, 0.32, 0.45], [0.3, 0.35, 0.3, 0.42 + v * 0.08]] as [number, number, number, number][])
    .map(([x, y, z, r]) => [x * (v ? 0.9 : 1), y, z, r] as [number, number, number, number]), 0.92, 3 + v * 5));
  // Plátano: copa ancha y alta, en cúpula con matas sueltas (luz entre ellas).
  const platano = [0, 1].map((v) => racimo([[0, 0, 0.18, 0.62], [0.5, 0.1, 0, 0.5], [-0.48, 0.18, 0.04, 0.48], [0.12, -0.52, -0.02, 0.5],
    [-0.2, 0.5, 0.05, 0.47], [0.35, -0.28, 0.4, 0.4], [-0.32, -0.3, 0.36, 0.38], [0.1, 0.25, 0.52, 0.36 + v * 0.06]], 0.95, 11 + v * 3, 0.55));
  // Conífera: tres conos apilados (z de −1 a 1).
  const conifera = [0, 1].map((v) => {
    const partes = [[0.95, -1, 0.95], [0.72, -0.35, 0.85], [0.48, 0.25, 0.8]].map(([r, z0, h], i) => {
      const g = new THREE.ConeGeometry(r, h, lejos ? 6 : 8, lejos ? 1 : 2).rotateX(Math.PI / 2).translate(0, 0, z0 + h / 2);
      const p = g.getAttribute('position');
      for (let k = 0; k < p.count; k++) {
        const a = Math.atan2(p.getY(k), p.getX(k));
        const f = 1 + 0.12 * Math.sin(a * 5 + i + v * 2);
        p.setXY(k, p.getX(k) * f, p.getY(k) * f);
      }
      g.deleteAttribute('uv');
      g.deleteAttribute('normal');
      return g.toNonIndexed();
    });
    const g = mergeGeometries(partes)!;
    g.computeVertexNormals();
    return colorear(g, 21 + v, 0.45);
  });
  // Pino piñonero: parasol aplanado de matas en corona.
  const pino = [0, 1].map((v) => racimo([[0, 0, 0.05, 0.55], [0.55, 0.1, 0, 0.45], [-0.5, 0.2, -0.02, 0.45], [0.1, -0.55, 0, 0.45],
    [-0.15, 0.55, 0.02, 0.42], [0.42, -0.42, -0.04, 0.38], [-0.45, -0.38, 0.0, 0.4 + v * 0.05]], 0.42, 31 + v * 2, 0.45));
  // Ciprés: huso de revolución (z de −1 a 1) con ondulación.
  const cipres = [0, 1].map((v) => {
    const np = lejos ? 6 : 11;
    const perfil = Array.from({length: np}, (_, i) => {
      const t = i / (np - 1);
      return new THREE.Vector2(Math.max(0.02, Math.sin(Math.PI * Math.pow(t, 0.8)) * (1 - 0.3 * t) * (0.95 + 0.08 * Math.sin(t * 17 + v))), -1 + 2 * t);
    });
    const g = new THREE.LatheGeometry(perfil, lejos ? 6 : 9).rotateX(Math.PI / 2);
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    const n = g.toNonIndexed();
    n.computeVertexNormals();
    return colorear(n, 41 + v, 0.5);
  });
  // Palmera: corona de 10 hojas arqueadas (cintas que caen) y un penacho central.
  const palmera = [0, 1].map((v) => {
    const hojas: THREE.BufferGeometry[] = [];
    const N = 10;
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2 + v * 0.3;
      const pts: number[] = [];
      const seg = lejos ? 2 : 5;
      for (let i = 0; i <= seg; i++) {
        const t = i / seg;
        const z = 0.25 + 0.35 * Math.sin(t * Math.PI * 0.7) - 0.75 * t * t * (0.8 + 0.15 * (k % 3));
        const w = 0.2 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 0.02;
        const [cx, cy] = [Math.cos(a) * t, Math.sin(a) * t];
        const [nx, ny] = [-Math.sin(a) * w, Math.cos(a) * w];
        pts.push(cx + nx, cy + ny, z, cx - nx, cy - ny, z - 0.03);
      }
      const pos: number[] = [];
      for (let i = 0; i < seg; i++) {
        const [a0, a1, b0, b1] = [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 3].map((j) => pts.slice(j * 3, j * 3 + 3));
        pos.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      hojas.push(g);
    }
    const penacho = bola(0, 0, 0.2, 0.22, 1, 51 + v, 0);
    penacho.deleteAttribute('uv');
    hojas.push(penacho);
    const g = mergeGeometries(hojas)!;
    return colorear(g, 61 + v, 0.6);
  });
  return {redonda, platano, conifera, pino, cipres, palmera};
};

type Anillo = [number, number][];
type Poli = {anillos: Anillo[]; caja: [number, number, number, number]; h: number};
const dentro = (x: number, y: number, p: Poli) => {
  const [x0, y0, x1, y1] = p.caja;
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  let c = false;
  for (const r of p.anillos) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i], [xj, yj] = r[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
  }
  return c;
};
/** Rejilla de cajas para buscar rápido en qué polígonos puede caer un punto (celdas de 80 m). */
class Rejilla {
  private celdas = new Map<number, Poli[]>();
  private clave = (i: number, j: number) => i * 100003 + j;
  add(p: Poli) {
    for (let i = Math.floor(p.caja[0] / 80); i <= Math.floor(p.caja[2] / 80); i++) {
      for (let j = Math.floor(p.caja[1] / 80); j <= Math.floor(p.caja[3] / 80); j++) {
        const k = this.clave(i, j);
        const l = this.celdas.get(k);
        if (l) l.push(p);
        else this.celdas.set(k, [p]);
      }
    }
  }
  toca(x: number, y: number) {
    for (const p of this.celdas.get(this.clave(Math.floor(x / 80), Math.floor(y / 80))) ?? []) if (dentro(x, y, p)) return true;
    return false;
  }
  /** Altura del edificio más alto en (x, y), 0 si no hay. */
  altura(x: number, y: number) {
    let h = 0;
    for (const p of this.celdas.get(this.clave(Math.floor(x / 80), Math.floor(y / 80))) ?? []) if (p.h > h && dentro(x, y, p)) h = p.h;
    return h;
  }
}

type Arbol = {x: number; y: number; r: number; h: number; tono: number; esp: Especie; calle: boolean; giro: number; sombra: number;
  /** Altura del suelo (relieve 3D; 0 sin él). */
  z: number};

class CapaArboles implements CustomLayerInterface {
  id = PREFIJO_CIUDAD + 'arboles';
  type = 'custom' as const;
  renderingMode = '3d' as const;
  private map!: MapLibre;
  private renderer: THREE.WebGLRenderer | null = null;
  private gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  private camara = new THREE.Camera();
  private escena = new THREE.Scene();
  private raiz = new THREE.Group();
  /** Copas: una malla instanciada por especie y variante. */
  private copas = new Map<string, THREE.InstancedMesh>();
  /** Las mismas copas con la geometría lejana (ver COPA_LEJOS_PX). */
  private copasLejos = new Map<string, THREE.InstancedMesh>();
  /** Copa de cada árbol plantado: malla (especie y variante), matriz, color, centro y radio (para el nivel de detalle). */
  private copa = {clave: [] as string[], mat: new Float32Array(0), col: new Float32Array(0), cen: new Float32Array(0), rad: new Float32Array(0)};
  /** Matriz de la cámara con la que se repartieron las copas (se repite solo si cambia). */
  private repartida: number[] | null = null;
  private troncos: THREE.InstancedMesh;
  private estipites: THREE.InstancedMesh;
  private sombras: THREE.InstancedMesh;
  private alcorques: THREE.InstancedMesh;
  private matCopa = new THREE.MeshLambertMaterial({color: '#FFFFFF', vertexColors: true});
  private matTronco = new THREE.MeshLambertMaterial({color: '#6A5A48'});
  private matEstipite = new THREE.MeshLambertMaterial({color: '#8A7A64', vertexColors: true});
  private sol = new THREE.DirectionalLight('#FFF1DC', 2.3);
  private cielo = new THREE.HemisphereLight('#EEF3FF', '#6B604F', 1.15);
  /** Origen de la plantación (lon, lat) y zona plantada en metros locales. */
  private origen: {lng: number; lat: number; kx: number; ky: number} | null = null;
  private zona: [number, number, number, number] | null = null;
  private sucio = true;
  private versionDespejes = -1;
  private ultimo = 0;
  private espera: ReturnType<typeof setTimeout> | null = null;
  private quitarEventos: (() => void) | null = null;

  constructor() {
    const geos = geometrias();
    const geosLejos = geometrias(true);
    for (const e of ESPECIES) {
      for (const [mapa, gs] of [[this.copas, geos[e]], [this.copasLejos, geosLejos[e]]] as const) {
        gs.forEach((g, v) => {
          const m = new THREE.InstancedMesh(g, this.matCopa, MAX);
          m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
          mapa.set(`${e}${v}`, m);
        });
      }
    }
    // Tronco: prisma de 6 caras algo cónico; estípite de palmera: más fino, con anillos en el color de vértice.
    const tronco = new THREE.CylinderGeometry(0.11, 0.17, 1, 6);
    tronco.rotateX(Math.PI / 2);
    tronco.translate(0, 0, 0.5);
    this.troncos = new THREE.InstancedMesh(tronco, this.matTronco, MAX);
    const estipite = new THREE.CylinderGeometry(0.06, 0.08, 1, 6, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5).toNonIndexed();
    {
      const p = estipite.getAttribute('position');
      const c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const k = 0.8 + 0.2 * Math.abs(Math.sin(p.getZ(i) * 40));
        c.set([k, k, k], i * 3);
      }
      estipite.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    this.estipites = new THREE.InstancedMesh(estipite, this.matEstipite, MAX);
    // Sombra: mancha difusa en el suelo (la de la copa, alargada hacia donde cae, y la de contacto al pie).
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g = cv.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 3, 32, 32, 32);
    grad.addColorStop(0, 'rgba(30,26,18,0.66)');
    grad.addColorStop(0.55, 'rgba(30,26,18,0.42)');
    grad.addColorStop(1, 'rgba(30,26,18,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    this.sombras = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({map: tex, transparent: true, depthWrite: false, toneMapped: false}), MAX * 2);
    this.sombras.renderOrder = -1;
    this.alcorques = new THREE.InstancedMesh(geoAlcorque(), new THREE.MeshLambertMaterial({color: '#FFFFFF', vertexColors: true}), MAX);
    for (const m of [...this.copas.values(), ...this.copasLejos.values(), this.troncos, this.estipites, this.sombras, this.alcorques]) {
      m.count = 0;
      m.frustumCulled = false;
      this.raiz.add(m);
    }
    // Sol de la ciudad (src/sol-ciudad.ts, el de los edificios): se vuelve a leer en reconfigurar().
    const az = (solCiudad.azimut * Math.PI) / 180;
    const el = (solCiudad.elevacion * Math.PI) / 180;
    this.sol.position.set(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
    this.raiz.add(this.sol, this.sol.target, this.cielo);
    this.escena.add(this.raiz);
    this.reconfigurar();
  }

  reconfigurar() {
    {
      const az = (solCiudad.azimut * Math.PI) / 180, el = (solCiudad.elevacion * Math.PI) / 180;
      this.sol.position.set(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
    }
    this.sol.intensity = config.noche ? 0.25 : 2.3;
    this.cielo.intensity = config.noche ? 0.35 : 1.15;
    this.cielo.color.set(config.noche ? '#3A4870' : '#EEF3FF');
    (this.sombras.material as THREE.MeshBasicMaterial).opacity = config.noche ? 0.25 : 1;
    this.matTronco.color.set(config.noche ? '#2A241D' : '#6A5A48');
    this.matEstipite.color.set(config.noche ? '#35302A' : '#8A7A64');
    (this.alcorques.material as THREE.MeshLambertMaterial).color.setScalar(config.noche ? 0.3 : 1);
    this.sucio = true;
    this.map?.triggerRepaint();
  }

  onAdd(map: MapLibre, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    if (!this.renderer || this.gl !== gl) {
      this.renderer?.dispose();
      this.renderer = new THREE.WebGLRenderer({canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true});
      this.renderer.autoClear = false;
      this.gl = gl;
    }
    this.quitarEventos?.();
    const alCargar = (e: {sourceId?: string; tile?: unknown}) => {
      if (e.sourceId === FUENTE_CIUDAD && e.tile) this.sucio = true;
    };
    map.on('sourcedata', alCargar);
    this.quitarEventos = () => map.off('sourcedata', alCargar);
    this.sucio = true;
  }

  onRemove() {
    this.quitarEventos?.();
    this.quitarEventos = null;
    if (this.espera) clearTimeout(this.espera);
    this.planta = null; // una plantación a medias se abandona (al volver, entera)
    this.sucio = true;
  }

  /** Lon/lat → metros locales respecto al origen. */
  private local(lng: number, lat: number): [number, number] {
    const o = this.origen!;
    return [(lng - o.lng) * o.kx, (lat - o.lat) * o.ky];
  }

  /**
   * Plantación por trozos (src/trozos.ts), como la vida de calle: cada fotograma sigue hasta gastar su presupuesto y,
   * mientras tanto, se ven los árboles de antes (se cambian todos juntos en volcar) y el mapa sigue «sucio» (el vídeo no
   * graba ese fotograma; allí el presupuesto es infinito y se planta de una vez).
   */
  private planta: Generator<void, void> | null = null;
  /** Sin dibujar mientras se planta con un origen nuevo (lo de antes saldría desplazado). */
  private oculto = false;
  private seguirPlantando() {
    reloj.t0 = performance.now();
    if (!this.planta!.next().done) {
      (this.map as unknown as {_sourcesDirty: boolean})._sourcesDirty = true;
      this.map.triggerRepaint();
      return;
    }
    this.planta = null;
    this.oculto = false;
    this.map.triggerRepaint();
  }

  private *plantar(): Generator<void, void> {
    const map = this.map;
    const c = map.getCenter();
    // El origen se mantiene mientras la cámara siga cerca: así la rejilla de árboles no se mueve con ella. Escalas de
    // Mercator en el origen (en y, los 111 319 m por grado del ecuador: así el árbol cae justo donde MapLibre pinta la
    // acera; con los 110 950 del elipsoide se desviaba 10 m a 3 km).
    if (!this.origen || Math.abs(c.lng - this.origen.lng) * this.origen.kx > 15000 || Math.abs(c.lat - this.origen.lat) * this.origen.ky > 15000) {
      const ky = 40075016.686 / 360;
      if (this.origen) this.oculto = true;
      this.origen = {lng: c.lng, lat: c.lat, kx: ky * Math.cos((c.lat * Math.PI) / 180), ky};
    }
    // Zona: lo que se ve más un margen (y no más de 6 km de lado: a 60° de inclinación el horizonte queda lejos).
    const b = map.getBounds();
    const [x0, y0] = this.local(b.getWest(), b.getSouth());
    const [x1, y1] = this.local(b.getEast(), b.getNorth());
    const [cx, cy] = this.local(c.lng, c.lat);
    const m = 0.15;
    const zona: [number, number, number, number] = [
      Math.max(x0 - (x1 - x0) * m, cx - 3000), Math.max(y0 - (y1 - y0) * m, cy - 3000),
      Math.min(x1 + (x1 - x0) * m, cx + 3000), Math.min(y1 + (y1 - y0) * m, cy + 3000)];
    this.zona = zona;
    const enZona = (x: number, y: number) => x >= zona[0] && x <= zona[2] && y >= zona[1] && y <= zona[3];

    const poli = (f: GeoJSONFeature, h = 0): Poli[] => {
      const g = f.geometry;
      const ps = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      return ps.map((anillos) => {
        const a = anillos.map((r) => r.map(([lng, lat]) => this.local(lng, lat)));
        const xs = a[0].map((p) => p[0]), ys = a[0].map((p) => p[1]);
        return {anillos: a, caja: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as [number, number, number, number], h};
      });
    };
    const leer = (capa: string) => {
      try {
        return map.querySourceFeatures(FUENTE_CIUDAD, {sourceLayer: capa});
      } catch {
        return [];
      }
    };
    const edificios = new Rejilla();
    for (const f of leer('building')) {
      if (toca()) yield;
      if (f.properties.hide_3d === true) continue;
      const h = Number(f.properties.render_height ?? 8) || 8;
      for (const p of poli(f, h)) {
        if (p.caja[2] > zona[0] - 80 && p.caja[0] < zona[2] + 80 && p.caja[3] > zona[1] - 80 && p.caja[1] < zona[3] + 80) edificios.add(p);
      }
    }
    const cesped = new Rejilla();
    const parques: {p: Poli; paso: number; bosque: boolean}[] = [];
    for (const f of leer('landcover')) {
      const sub = String(f.properties.subclass ?? '');
      const cls = String(f.properties.class ?? '');
      for (const p of poli(f)) {
        if (p.caja[2] < zona[0] || p.caja[0] > zona[2] || p.caja[3] < zona[1] || p.caja[1] > zona[3]) continue;
        if (CESPED.includes(sub) && cls !== 'wood') cesped.add(p);
        else if (cls === 'wood' || VERDE_PARQUE.includes(sub)) parques.push({p, paso: cls === 'wood' ? 7 : 10, bosque: cls === 'wood'});
      }
    }
    const flora = FLORA[config.aspecto ?? ''] ?? FLORA.europa;
    const arboles: Arbol[] = [];
    const ocupado = new Set<number>();
    const celda = (x: number, y: number) => Math.round(x / 5) * 100003 + Math.round(y / 5);
    const libre = (x: number, y: number) => {
      // Claros desbrozados (plataformas de lanzamiento, src/zonas-despejadas.ts): ahí no se planta.
      if (despejado(this.origen!.lng + x / this.origen!.kx, this.origen!.lat + y / this.origen!.ky)) return false;
      const [i, j] = [Math.round(x / 5), Math.round(y / 5)];
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (ocupado.has((i + di) * 100003 + j + dj)) return false;
      return true;
    };
    const poner = (x: number, y: number, esp: Especie, ra: number, rb: number, tono: number, calle: boolean) => {
      ocupado.add(celda(x, y));
      const t = TAMAÑO[esp];
      arboles.push({x, y, r: t.r[0] + (t.r[1] - t.r[0]) * ra, h: t.h[0] + (t.h[1] - t.h[0]) * rb, tono, esp, calle, giro: tono * 6.283, sombra: 1,
        z: 0});
    };
    // Parques: rejilla del mundo (anclada a la longitud/latitud, no al origen) con desplazamiento por celda.
    const o = this.origen;
    // Modo rendimiento de la vista previa (src/fluidez.ts): la mitad de árboles.
    const k = enRendimiento(this.map) ? 0.5 : 1;
    const densidad = {parques: config.parques * k, calles: config.calles * k};
    for (const {p, paso, bosque} of parques) {
      if (densidad.parques <= 0) break;
      if (toca()) yield;
      const gx0 = Math.floor((p.caja[0] + o.lng * o.kx) / paso), gx1 = Math.ceil((p.caja[2] + o.lng * o.kx) / paso);
      const gy0 = Math.floor((p.caja[1] + o.lat * o.ky) / paso), gy1 = Math.ceil((p.caja[3] + o.lat * o.ky) / paso);
      for (let i = gx0; i <= gx1 && arboles.length < MAX; i++) {
        for (let j = gy0; j <= gy1 && arboles.length < MAX; j++) {
          const x = (i + 0.15 + hash(i, j, 1) * 0.7) * paso - o.lng * o.kx;
          const y = (j + 0.15 + hash(i, j, 2) * 0.7) * paso - o.lat * o.ky;
          if (!enZona(x, y) || !dentro(x, y, p)) continue;
          // Claros: el ruido deja sin árboles un tercio del parque (más en parques que en bosques).
          if (ruido(x + o.lng * o.kx, y + o.lat * o.ky) < (paso < 9 ? 0.18 : 0.38) || hash(i, j, 3) > densidad.parques) continue;
          if (cesped.toca(x, y) || edificios.toca(x, y) || !libre(x, y)) continue;
          // Especie por bosquetes (celdas de 40 m): los árboles de una misma especie se agrupan, como en un parque real.
          const r = hash(Math.floor((x + o.lng * o.kx) / 40), Math.floor((y + o.lat * o.ky) / 40), 8) * 0.7 + hash(i, j, 9) * 0.3;
          poner(x, y, elegir(bosque ? flora.bosque : flora.parque, r), hash(i, j, 4), hash(i, j, 5), hash(i, j, 6), false);
        }
      }
    }
    // Avenidas: filas a ambos lados en la acera, de una especie por tramo (las alineaciones son de una sola especie).
    if (densidad.calles > 0) {
      for (const f of leer('transportation')) {
        if (toca()) yield;
        const cls = String(f.properties.class ?? '');
        const semi = SEMIANCHO[cls];
        if (!semi || f.properties.brunnel === 'bridge' || f.properties.brunnel === 'tunnel' || f.properties.ramp) continue;
        const g = f.geometry;
        const lineas = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
        for (const l of lineas) {
          const pts = l.map(([lng, lat]) => this.local(lng, lat));
          for (let k = 0; k + 1 < pts.length && arboles.length < MAX; k++) {
            const [a, b2] = [pts[k], pts[k + 1]];
            const L = Math.hypot(b2[0] - a[0], b2[1] - a[1]);
            if (L < 12) continue;
            const t = [(b2[0] - a[0]) / L, (b2[1] - a[1]) / L];
            const n = [-t[1], t[0]];
            const esp = elegir(flora.calle, hash(Math.round((a[0] + o.lng * o.kx) / 50), Math.round((a[1] + o.lat * o.ky) / 50), 10));
            // Paso anclado a la longitud recorrida desde el vértice: sin árboles en los 7 m de cada cruce.
            for (let s = 7; s < L - 7; s += 9) {
              for (const lado of [-1, 1]) {
                const x = a[0] + t[0] * s + n[0] * semi * lado, y = a[1] + t[1] * s + n[1] * semi * lado;
                if (!enZona(x, y)) continue;
                const [hi, hj] = [Math.round(x + o.lng * o.kx), Math.round(y + o.lat * o.ky)];
                if (hash(hi, hj, 9) > densidad.calles || !libre(x, y) || edificios.toca(x, y)) continue;
                // En la acera, la copa no pasa mucho de la anchura de la acera: los plátanos de bulevar, podados.
                poner(x, y, esp, 0.2 + hash(hi, hj, 4) * 0.4, 0.3 + hash(hi, hj, 5) * 0.5, hash(hi, hj, 6), true);
              }
            }
          }
        }
      }
    }
    // Sombra de los edificios sobre las copas: si al ir hacia el sol algún edificio pasa por encima del rayo que sale de
    // la copa (sube 1/0,55 m por metro), la copa queda en sombra.
    const az = (solCiudad.azimut * Math.PI) / 180;
    const [sx, sy] = [Math.sin(az), Math.cos(az)];
    for (const a of arboles) {
      if (toca()) yield;
      const zc = a.h - a.r * 0.9;
      for (let d = 3; d < 80; d += 4) {
        const hb = edificios.altura(a.x + sx * d, a.y + sy * d);
        if (hb > zc + d / solCiudad.porAltura) {
          a.sombra = 0.6;
          break;
        }
      }
    }
    // Relieve 3D: cada árbol, al suelo (src/terreno-ciudad.ts).
    if (hayTerreno(map)) for (const a of arboles) a.z = elevacion(map, o.lng + a.x / o.kx, o.lat + a.y / o.ky);
    this.versionTerreno = versionTerreno(map);
    this.volcar(arboles);
  }
  private versionTerreno = 0;

  /** Pasa los árboles a las mallas instanciadas. */
  private volcar(arboles: Arbol[]) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const e = new THREE.Vector3();
    const eje = new THREE.Vector3(0, 0, 1);
    const color = new THREE.Color();
    const sombraAz = ((solCiudad.azimut + 180) * Math.PI) / 180;
    const [dx, dy] = [Math.sin(sombraAz), Math.cos(sombraAz)];
    const qSombra = new THREE.Quaternion().setFromAxisAngle(eje, Math.atan2(dy, dx) - Math.PI / 2);
    const verdes = config.verdes.map((c) => new THREE.Color(c));
    const verdeEsp = Object.fromEntries(ESPECIES.map((k) => [k, TAMAÑO[k].verde ? new THREE.Color(TAMAÑO[k].verde) : null]));
    let [nt, ne, ns, na] = [0, 0, 0, 0];
    const n = Math.min(MAX, arboles.length);
    const copa = {clave: new Array<string>(n), mat: new Float32Array(n * 16), col: new Float32Array(n * 3), cen: new Float32Array(n * 3),
      rad: new Float32Array(n)};
    for (let i = 0; i < n; i++) {
      const a = arboles[i];
      const clave = `${a.esp}${a.tono < 0.5 ? 0 : 1}`;
      copa.clave[i] = clave;
      q.setFromAxisAngle(eje, a.giro);
      // Copa: centro y semiejes por especie (el ciprés, una columna; el pino, un parasol en lo alto).
      // Frondosas: copa algo más alta que ancha y fuste de 3–6 m (el plátano, la copa alta y ancha de los bulevares).
      let [rx, rz, zc] = [a.r, a.r * 1.05, a.h - a.r * 1.0];
      if (a.esp === 'conifera') [rx, rz, zc] = [a.r, (a.h - 1.5) / 2, 1.5 + (a.h - 1.5) / 2];
      else if (a.esp === 'cipres') [rx, rz, zc] = [a.r, (a.h - 0.6) / 2, 0.6 + (a.h - 0.6) / 2];
      else if (a.esp === 'pino') [rx, rz, zc] = [a.r, a.r * 0.9, a.h - a.r * 0.35];
      else if (a.esp === 'palmera') [rx, rz, zc] = [a.r, a.r, a.h - 0.4];
      else if (a.esp === 'platano') [rz, zc] = [a.r * 1.3, a.h - a.r * 1.25];
      const ex = 0.9 + 0.2 * a.tono;
      color.copy(verdeEsp[a.esp] ?? verdes[Math.floor(a.tono * verdes.length) % verdes.length]);
      color.offsetHSL((a.tono - 0.5) * 0.05, (a.tono - 0.5) * 0.1, (a.tono - 0.5) * 0.08);
      if (a.sombra < 1) color.multiplyScalar(a.sombra).offsetHSL(0.02, -0.05, 0);
      if (config.noche) color.multiplyScalar(0.32);
      color.toArray(copa.col, i * 3);
      // Tronco hasta dentro de la copa (la palmera: estípite hasta la corona, algo inclinado).
      if (a.esp === 'palmera') {
        const fuste = a.h - 0.3;
        const incl = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(a.giro), Math.sin(a.giro), 0), 0.06 + a.tono * 0.08);
        m.compose(v.set(a.x, a.y, a.z), incl, e.set(3.2, 3.2, fuste));
        this.estipites.setMatrixAt(ne++, m);
        const off = new THREE.Vector3(0, 0, fuste).applyQuaternion(incl);
        m.compose(v.set(a.x + off.x, a.y + off.y, a.z + off.z), q, e.set(rx, rx, rz));
      } else {
        const fuste = a.esp === 'conifera' || a.esp === 'cipres' ? Math.min(3, a.h * 0.25) : zc - rz * 0.3;
        const grosor = (a.esp === 'platano' ? 2.2 : a.esp === 'pino' ? 1.9 : 1.6) * (0.8 + a.r * 0.08);
        m.compose(v.set(a.x, a.y, a.z), q, e.set(grosor, grosor, Math.max(1.5, fuste)));
        this.troncos.setMatrixAt(nt++, m);
        m.compose(v.set(a.x, a.y, a.z + zc), q, e.set(rx * ex, rx * (2 - ex), rz));
      }
      m.toArray(copa.mat, i * 16);
      v.setFromMatrixPosition(m).toArray(copa.cen, i * 3);
      copa.rad[i] = Math.max(rx, rz);
      // Sombra de la copa, desplazada y alargada hacia donde cae, y la de contacto al pie.
      const d = zc * solCiudad.porAltura;
      const largo = rx * 2.1 + rz * 2 * solCiudad.porAltura * 0.9;
      m.compose(v.set(a.x + dx * d, a.y + dy * d, a.z + 0.2), qSombra, e.set(rx * 2.2, largo, 1));
      this.sombras.setMatrixAt(ns++, m);
      m.compose(v.set(a.x, a.y, a.z + 0.22), q, e.set(rx * 0.9, rx * 0.9, 1));
      this.sombras.setMatrixAt(ns++, m);
      if (a.calle) {
        m.compose(v.set(a.x, a.y, a.z + 0.02), q, e.set(1, 1, 1));
        this.alcorques.setMatrixAt(na++, m);
      }
    }
    this.copa = copa;
    this.repartida = null;
    this.troncos.count = nt;
    this.estipites.count = ne;
    this.sombras.count = ns;
    this.alcorques.count = na;
    for (const x of [this.troncos, this.estipites, this.sombras, this.alcorques]) x.instanceMatrix.needsUpdate = true;
    this.plantados = n;
  }
  plantados = 0;

  /** ¿Hay que replantar? Al llegar teselas o si la cámara sale de la zona plantada. */
  private revisar() {
    const map = this.map;
    if (this.planta) {
      this.seguirPlantando();
      return;
    }
    if (this.zona && this.origen) {
      const b = map.getBounds();
      const [x0, y0] = this.local(b.getWest(), b.getSouth());
      const [x1, y1] = this.local(b.getEast(), b.getNorth());
      const [cx, cy] = this.local(map.getCenter().lng, map.getCenter().lat);
      const z = this.zona;
      // Fuera si lo visible cercano (hasta 3 km del centro) se sale de la zona.
      if (Math.max(x0, cx - 3000) < z[0] - 1 || Math.max(y0, cy - 3000) < z[1] - 1 || Math.min(x1, cx + 3000) > z[2] + 1 ||
        Math.min(y1, cy + 3000) > z[3] + 1) this.sucio = true;
    }
    // Llegan teselas del relieve: los árboles vuelven a su suelo.
    if (hayTerreno(map) && versionTerreno(map) !== this.versionTerreno) this.sucio = true;
    if (versionDespejes() !== this.versionDespejes) { this.versionDespejes = versionDespejes(); this.sucio = true; }
    if (!this.sucio) return;
    // Con todas las teselas ya cargadas se planta en este mismo fotograma (el vídeo espera a 'idle': así el fotograma
    // que se graba ya lleva sus árboles). Mientras cargan, como mucho cada 0,4 s, con un repintado de recogida.
    const ahora = performance.now();
    if (!map.isSourceLoaded(FUENTE_CIUDAD) && ahora - this.ultimo < 400) {
      this.espera ??= setTimeout(() => {
        this.espera = null;
        map.triggerRepaint();
      }, 420);
      return;
    }
    this.sucio = false;
    this.ultimo = ahora;
    this.planta = this.plantar();
    this.seguirPlantando();
  }

  /**
   * Reparte las copas entre las mallas de cerca y de lejos según su anchura en pantalla con la cámara de este fotograma
   * (`M`: metros locales → recorte), y deja fuera las que no caen en el encuadre.
   */
  private repartir(M: THREE.Matrix4, ancho: number, alto: number) {
    const e = M.elements;
    if (this.repartida && this.repartida.every((x, i) => x === e[i])) return;
    this.repartida = [...e];
    const {clave, mat, col, cen, rad} = this.copa;
    const cuenta = new Map<string, number>();
    const cuentaLejos = new Map<string, number>();
    // Píxeles por metro a profundidad w: K / w. K, con un segmento de 1 m perpendicular a la mirada en el centro del mapa.
    const v = new THREE.Vector4();
    const inv = M.clone().invert();
    const ojo = new THREE.Vector4(0, 0, 1, 0).applyMatrix4(inv);
    const centro = new THREE.Vector4(0, 0, 0.5, 1).applyMatrix4(inv);
    const [cx, cy, cz] = [centro.x / centro.w, centro.y / centro.w, centro.z / centro.w];
    let [dx, dy] = Math.abs(ojo.w) > 1e-12 ? [cx - ojo.x / ojo.w, cy - ojo.y / ojo.w] : [0, 1];
    const l = Math.hypot(dx, dy) || 1;
    [dx, dy] = [dx / l, dy / l];
    v.set(cx, cy, cz, 1).applyMatrix4(M);
    const [x0, y0, w0] = [v.x / v.w, v.y / v.w, v.w];
    v.set(cx - dy, cy + dx, cz, 1).applyMatrix4(M);
    const K = Math.hypot((v.x / v.w - x0) * ancho * 0.5, (v.y / v.w - y0) * alto * 0.5) * w0;
    for (let i = 0; i < clave.length; i++) {
      const [x, y, z] = [cen[i * 3], cen[i * 3 + 1], cen[i * 3 + 2]];
      const w = e[3] * x + e[7] * y + e[11] * z + e[15];
      const r = rad[i];
      let deLejos = false;
      if (OPTIMIZAR_3D) {
        // Fuera del encuadre (con el margen de la copa): no se dibuja.
        if (w <= r * 0.05) continue;
        const px = (2 * r * K) / w;
        const mx = w * (1.05 + (2 * px) / ancho), my = w * (1.05 + (2 * px) / alto);
        const xc = e[0] * x + e[4] * y + e[8] * z + e[12], yc = e[1] * x + e[5] * y + e[9] * z + e[13];
        if (Math.abs(xc) > mx || Math.abs(yc) > my) continue;
        deLejos = px < COPA_LEJOS_PX;
      }
      const mapa = deLejos ? cuentaLejos : cuenta;
      const malla = (deLejos ? this.copasLejos : this.copas).get(clave[i])!;
      const k = mapa.get(clave[i]) ?? 0;
      mapa.set(clave[i], k + 1);
      malla.instanceMatrix.array.set(mat.subarray(i * 16, i * 16 + 16), k * 16);
      malla.instanceColor!.array.set(col.subarray(i * 3, i * 3 + 3), k * 3);
    }
    for (const [mallas, n] of [[this.copas, cuenta], [this.copasLejos, cuentaLejos]] as const) {
      for (const [k, malla] of mallas) {
        malla.count = n.get(k) ?? 0;
        malla.instanceMatrix.needsUpdate = true;
        malla.instanceColor!.needsUpdate = true;
      }
    }
  }

  render(gl: WebGLRenderingContext | WebGL2RenderingContext, opciones: {defaultProjectionData: {mainMatrix: ArrayLike<number>}}) {
    const z = this.map.getZoom();
    if (!config.activo || z < ZOOM_MIN || !this.renderer) return;
    this.revisar();
    if (!this.origen || !this.plantados || this.oculto) return;
    const o = MercatorCoordinate.fromLngLat({lng: this.origen.lng, lat: this.origen.lat}, 0);
    // El giro de la y (norte en metros, sur en Mercator) va en la escala de la raíz y no en la proyección: así Three.js
    // sabe que el modelo está espejado y no descarta las caras de delante (antes se veía el revés de las copas).
    const total = new THREE.Matrix4().fromArray(Array.from(opciones.defaultProjectionData.mainMatrix))
      .multiply(new THREE.Matrix4().makeTranslation(o.x, o.y, 0));
    // Cámara real (src/camara-capa3d.ts): ojo del sombreador en su sitio para el brillo de hojas y troncos.
    situarCamara(this.camara, total, 'arboles');
    // Brotan como los edificios (src/ciudad3d.ts), de ZOOM_MIN a ZOOM_MIN + 0,8.
    const crecer = Math.min(1, Math.max(0.05, (z - ZOOM_MIN) / 0.8));
    const k = o.meterInMercatorCoordinateUnits();
    this.raiz.scale.set(k, -k, k * crecer);
    this.raiz.updateMatrix();
    // Sin optimizar (?r3d=0), como antes: todas las copas de cerca, también las que no se ven (se reparten una vez).
    this.repartir(OPTIMIZAR_3D ? total.clone().multiply(this.raiz.matrix) : new THREE.Matrix4(),
      gl.drawingBufferWidth, gl.drawingBufferHeight);
    this.alcorques.visible = z >= 15.5;
    this.renderer.resetState();
    this.renderer.render(this.escena, this.camara);
    this.renderer.resetState();
  }
}

const capas = new Set<CapaArboles>();
const porMapa = new WeakMap<MapLibre, CapaArboles>();

/**
 * Pone la capa de árboles si el estilo lleva la ciudad 3D. Barata: se puede llamar en cada fotograma (src/capas.ts, con
 * los monumentos). Va justo encima de la última capa de la ciudad (los edificios comparten con ella el búfer de
 * profundidad: un árbol detrás de una casa queda tapado).
 */
export const fijarArboles = (map: MapLibre) => {
  if (!config.activo || !map.getSource(FUENTE_CIUDAD)) return;
  let capa = porMapa.get(map);
  if (!capa) {
    capa = new CapaArboles();
    porMapa.set(map, capa);
    capas.add(capa);
  }
  if (!map.getLayer(capa.id)) {
    const lista = map.getStyle().layers;
    let i = lista.length - 1;
    while (i >= 0 && !lista[i].id.startsWith(PREFIJO_CIUDAD)) i--;
    map.addLayer(capa, lista[i + 1]?.id);
  }
};
