// Árboles de la ciudad 3D (src/ciudad3d.ts): las teselas de OpenMapTiles no traen árboles sueltos, así que se plantan
// aquí a partir de lo que sí traen, con una capa Three.js instanciada (dos mallas: copas y troncos, más una de sombras):
//   · parques, jardines y bosques (landcover: subclass park, garden, wood, forest…): arbolado con claros, más denso en
//     el bosque, sin pisar el césped de los parterres (subclass grass/meadow, que OSM dibuja dentro del parque) ni los
//     edificios;
//   · alineaciones en las avenidas (transportation class trunk/primary/secondary/tertiary a nivel): una fila a cada lado,
//     en la acera, cada ~9 m. Cuánto se arbolan las calles depende del aspecto de la ciudad (París, casi todas).
// Las posiciones salen de una rejilla fija en el mundo con desplazamiento pseudoaleatorio por celda: el mismo árbol en el
// mismo sitio en la vista previa y en el vídeo, fotograma a fotograma. Se replantan al cargar teselas nuevas o al salir
// la cámara de la zona plantada, nunca en cada fotograma (durante la reproducción no se recalcula nada si no llegan
// teselas). Barato: ≈ 100 triángulos por árbol en una sola llamada de dibujo, tope de 24 000 árboles.
import type {CustomLayerInterface, GeoJSONFeature, Map as MapLibre} from 'maplibre-gl';
import {MercatorCoordinate} from 'maplibre-gl';
import * as THREE from 'three';
import {SOL_AZIMUT, SOMBRA_POR_ALTURA} from './estelas';
import {FUENTE_CIUDAD, PREFIJO_CIUDAD} from './ciudad3d';

/** Cuánto arbolado lleva cada aspecto de ciudad (src/ciudad3d.ts): densidad en parques y en avenidas, y su verde. */
export type ConfigArboles = {activo: boolean; noche: boolean; calles: number; parques: number; verdes: string[]};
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

type Anillo = [number, number][];
type Poli = {anillos: Anillo[]; caja: [number, number, number, number]};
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
}

type Arbol = {x: number; y: number; r: number; h: number; tono: number};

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
  private copas: THREE.InstancedMesh;
  private troncos: THREE.InstancedMesh;
  private sombras: THREE.InstancedMesh;
  private matCopa = new THREE.MeshLambertMaterial({color: '#FFFFFF'});
  private matTronco = new THREE.MeshLambertMaterial({color: '#5B4A3A'});
  private sol = new THREE.DirectionalLight('#FFF1DC', 2.2);
  private cielo = new THREE.HemisphereLight('#EEF3FF', '#6B604F', 1.25);
  /** Origen de la plantación (lon, lat) y zona plantada en metros locales. */
  private origen: {lng: number; lat: number; kx: number; ky: number} | null = null;
  private zona: [number, number, number, number] | null = null;
  private sucio = true;
  private ultimo = 0;
  private espera: ReturnType<typeof setTimeout> | null = null;
  private quitarEventos: (() => void) | null = null;

  constructor() {
    // Copa: icosaedro subdividido algo achatado (plátano de sombra, tilo); tronco: prisma de 5 caras.
    const copa = new THREE.IcosahedronGeometry(1, 1);
    copa.scale(1, 1, 0.86);
    this.copas = new THREE.InstancedMesh(copa, this.matCopa, MAX);
    const tronco = new THREE.CylinderGeometry(0.12, 0.17, 1, 5);
    tronco.rotateX(Math.PI / 2);
    tronco.translate(0, 0, 0.5);
    this.troncos = new THREE.InstancedMesh(tronco, this.matTronco, MAX);
    // Sombra: mancha difusa en el suelo, desplazada hacia donde cae la sombra del sol de la ciudad.
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g = cv.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    grad.addColorStop(0, 'rgba(30,26,18,0.62)');
    grad.addColorStop(0.55, 'rgba(30,26,18,0.4)');
    grad.addColorStop(1, 'rgba(30,26,18,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    this.sombras = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({map: tex, transparent: true, depthWrite: false, toneMapped: false}), MAX);
    this.sombras.renderOrder = -1;
    for (const m of [this.copas, this.troncos, this.sombras]) {
      m.count = 0;
      m.frustumCulled = false;
      this.raiz.add(m);
    }
    this.copas.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    // Sol de la ciudad (ancla mapa, src/ciudad3d.ts luzCiudad): azimut 135°, a 29° del cénit.
    const az = (SOL_AZIMUT * Math.PI) / 180;
    const el = Math.PI / 2 - Math.atan(SOMBRA_POR_ALTURA);
    this.sol.position.set(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
    this.escena.add(this.raiz, this.sol, this.sol.target, this.cielo);
    this.reconfigurar();
  }

  reconfigurar() {
    this.sol.intensity = config.noche ? 0.25 : 2.2;
    this.cielo.intensity = config.noche ? 0.35 : 1.25;
    this.cielo.color.set(config.noche ? '#3A4870' : '#EEF3FF');
    (this.sombras.material as THREE.MeshBasicMaterial).opacity = config.noche ? 0.25 : 1;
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
  }

  /** Lon/lat → metros locales respecto al origen. */
  private local(lng: number, lat: number): [number, number] {
    const o = this.origen!;
    return [(lng - o.lng) * o.kx, (lat - o.lat) * o.ky];
  }

  private plantar() {
    const map = this.map;
    const c = map.getCenter();
    // El origen se mantiene mientras la cámara siga cerca: así la rejilla de árboles no se mueve con ella.
    if (!this.origen || Math.abs(c.lng - this.origen.lng) * this.origen.kx > 15000 || Math.abs(c.lat - this.origen.lat) * this.origen.ky > 15000) {
      this.origen = {lng: c.lng, lat: c.lat, kx: 111320 * Math.cos((c.lat * Math.PI) / 180), ky: 110950};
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

    const poli = (f: GeoJSONFeature): Poli[] => {
      const g = f.geometry;
      const ps = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      return ps.map((anillos) => {
        const a = anillos.map((r) => r.map(([lng, lat]) => this.local(lng, lat)));
        const xs = a[0].map((p) => p[0]), ys = a[0].map((p) => p[1]);
        return {anillos: a, caja: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as [number, number, number, number]};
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
    for (const f of leer('building')) for (const p of poli(f)) if (p.caja[2] > zona[0] && p.caja[0] < zona[2] && p.caja[3] > zona[1] && p.caja[1] < zona[3]) edificios.add(p);
    const cesped = new Rejilla();
    const parques: {p: Poli; paso: number}[] = [];
    for (const f of leer('landcover')) {
      const sub = String(f.properties.subclass ?? '');
      const cls = String(f.properties.class ?? '');
      for (const p of poli(f)) {
        if (p.caja[2] < zona[0] || p.caja[0] > zona[2] || p.caja[3] < zona[1] || p.caja[1] > zona[3]) continue;
        if (CESPED.includes(sub) && cls !== 'wood') cesped.add(p);
        else if (cls === 'wood' || VERDE_PARQUE.includes(sub)) parques.push({p, paso: cls === 'wood' ? 7 : 10});
      }
    }
    const arboles: Arbol[] = [];
    const ocupado = new Set<number>();
    const celda = (x: number, y: number) => Math.round(x / 5) * 100003 + Math.round(y / 5);
    const libre = (x: number, y: number) => {
      const [i, j] = [Math.round(x / 5), Math.round(y / 5)];
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (ocupado.has((i + di) * 100003 + j + dj)) return false;
      return true;
    };
    const poner = (x: number, y: number, r: number, h: number, tono: number) => {
      ocupado.add(celda(x, y));
      arboles.push({x, y, r, h, tono});
    };
    // Parques: rejilla del mundo (anclada a la longitud/latitud, no al origen) con desplazamiento por celda.
    const o = this.origen;
    for (const {p, paso} of parques) {
      if (config.parques <= 0) break;
      const gx0 = Math.floor((p.caja[0] + o.lng * o.kx) / paso), gx1 = Math.ceil((p.caja[2] + o.lng * o.kx) / paso);
      const gy0 = Math.floor((p.caja[1] + o.lat * o.ky) / paso), gy1 = Math.ceil((p.caja[3] + o.lat * o.ky) / paso);
      for (let i = gx0; i <= gx1 && arboles.length < MAX; i++) {
        for (let j = gy0; j <= gy1 && arboles.length < MAX; j++) {
          const x = (i + 0.15 + hash(i, j, 1) * 0.7) * paso - o.lng * o.kx;
          const y = (j + 0.15 + hash(i, j, 2) * 0.7) * paso - o.lat * o.ky;
          if (!enZona(x, y) || !dentro(x, y, p)) continue;
          // Claros: el ruido deja sin árboles un tercio del parque (más en parques que en bosques).
          if (ruido(x + o.lng * o.kx, y + o.lat * o.ky) < (paso < 9 ? 0.18 : 0.38) || hash(i, j, 3) > config.parques) continue;
          if (cesped.toca(x, y) || edificios.toca(x, y) || !libre(x, y)) continue;
          poner(x, y, 3.4 + hash(i, j, 4) * 2.6, 10 + hash(i, j, 5) * 8, hash(i, j, 6));
        }
      }
    }
    // Avenidas: filas a ambos lados en la acera.
    if (config.calles > 0) {
      for (const f of leer('transportation')) {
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
            // Paso anclado a la longitud recorrida desde el vértice: sin árboles en los 7 m de cada cruce.
            for (let s = 7; s < L - 7; s += 9) {
              for (const lado of [-1, 1]) {
                const x = a[0] + t[0] * s + n[0] * semi * lado, y = a[1] + t[1] * s + n[1] * semi * lado;
                if (!enZona(x, y)) continue;
                const [hi, hj] = [Math.round(x + o.lng * o.kx), Math.round(y + o.lat * o.ky)];
                if (hash(hi, hj, 9) > config.calles || !libre(x, y) || edificios.toca(x, y)) continue;
                poner(x, y, 3.6 + hash(hi, hj, 4) * 1.6, 12 + hash(hi, hj, 5) * 5, hash(hi, hj, 6));
              }
            }
          }
        }
      }
    }
    this.volcar(arboles);
  }

  /** Pasa los árboles a las tres mallas instanciadas. */
  private volcar(arboles: Arbol[]) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const e = new THREE.Vector3();
    const color = new THREE.Color();
    const az = ((SOL_AZIMUT + 180) * Math.PI) / 180;
    const verdes = config.verdes.map((c) => new THREE.Color(c));
    const n = Math.min(MAX, arboles.length);
    for (let i = 0; i < n; i++) {
      const a = arboles[i];
      const fuste = Math.max(2.5, a.h - a.r * 1.75); // altura del tronco hasta el arranque de la copa
      // Copa
      m.compose(v.set(a.x, a.y, fuste + a.r * 0.82), q, e.set(a.r, a.r, a.r));
      this.copas.setMatrixAt(i, m);
      color.copy(verdes[Math.floor(a.tono * verdes.length) % verdes.length]);
      color.offsetHSL((a.tono - 0.5) * 0.03, 0, 0.04 + (a.tono - 0.5) * 0.08);
      if (config.noche) color.multiplyScalar(0.32);
      this.copas.setColorAt(i, color);
      // Tronco
      m.compose(v.set(a.x, a.y, 0), q, e.set(a.r * 1.4, a.r * 1.4, Math.max(1.5, fuste + a.r * 0.5)));
      this.troncos.setMatrixAt(i, m);
      // Sombra: la de la copa, desplazada su altura por la pendiente del sol.
      const d = (fuste + a.r * 0.6) * SOMBRA_POR_ALTURA;
      m.compose(v.set(a.x + Math.sin(az) * d, a.y + Math.cos(az) * d, 0.2), q, e.set(a.r * 2.6, a.r * 2.6, 1));
      this.sombras.setMatrixAt(i, m);
    }
    for (const malla of [this.copas, this.troncos, this.sombras]) {
      malla.count = n;
      malla.instanceMatrix.needsUpdate = true;
    }
    if (this.copas.instanceColor) this.copas.instanceColor.needsUpdate = true;
  }

  /** ¿Hay que replantar? Al llegar teselas o si la cámara sale de la zona plantada. */
  private revisar() {
    const map = this.map;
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
    this.plantar();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, opciones: {defaultProjectionData: {mainMatrix: ArrayLike<number>}}) {
    const z = this.map.getZoom();
    if (!config.activo || z < ZOOM_MIN || !this.renderer) return;
    this.revisar();
    if (!this.origen || !this.copas.count) return;
    const o = MercatorCoordinate.fromLngLat({lng: this.origen.lng, lat: this.origen.lat}, 0);
    this.camara.projectionMatrix = new THREE.Matrix4().fromArray(Array.from(opciones.defaultProjectionData.mainMatrix))
      .multiply(new THREE.Matrix4().makeTranslation(o.x, o.y, 0).scale(new THREE.Vector3(1, -1, 1)));
    // Brotan como los edificios (src/ciudad3d.ts), de ZOOM_MIN a ZOOM_MIN + 0,8.
    const crecer = Math.min(1, Math.max(0.05, (z - ZOOM_MIN) / 0.8));
    const k = o.meterInMercatorCoordinateUnits();
    this.raiz.scale.set(k, k, k * crecer);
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
