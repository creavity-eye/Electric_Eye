// Monumentos 3D en su sitio real, sobre la ciudad de OpenStreetMap (src/ciudad3d.ts).
// Registro: cada monumento por su clave ('torre-eiffel', 'empire-state'…) con su posición [lon, lat], su rumbo (hacia
// dónde mira el eje +y del modelo, en grados desde el norte en sentido horario), su altura real y el radio de su huella.
// Los modelos los construyen otros módulos (src/monumentos-*.ts, que exportan Record<string, () => THREE.Group>); aquí se
// buscan en tiempo de ejecución (import.meta.glob), así que este archivo compila y funciona aunque aún no exista ninguno:
// sin modelo, el monumento no se pinta y el edificio de OSM se queda como está. Con modelo, el edificio de OSM que hay en
// el círculo de la huella se oculta (filtro 'distance' en las capas de edificios) para que no haya dos volúmenes.
// Fuentes de posición y medidas: coordenadas de Wikipedia/OSM (grado decimal, ±10 m salvo nota); alturas oficiales de
// Wikipedia/CTBUH. Donde el rumbo o la posición no son seguros va «incierto» en la nota.
import type {CustomLayerInterface, Map as MapLibre} from 'maplibre-gl';
import {MercatorCoordinate} from 'maplibre-gl';
import * as THREE from 'three';
import {iluminar} from './modelos3d';
import {OPTIMIZAR_3D, optimizarPieza} from './optimizar3d';
import {FUENTE_CIUDAD, PREFIJO_CIUDAD, type ZonaOculta} from './ciudad3d';
import {claveHito, HITOS, normalHito as normal} from './hitos-registro';
// Posición ajustada a OSM en tiempo de ejecución (src/hitos-ajuste.ts): la del registro si no hay ajuste.
import {posicionHito, vigilarAjustes} from './hitos-ajuste';

// El registro (posición, rumbo, altura y huella de cada monumento, alias y claveHito) vive en src/hitos-registro.ts,
// sin dependencias de mapa ni de Three.js: lo comparten esta capa, el catálogo 3D (src/catalogo3d.ts) y el servidor.
export {claveHito, HITOS, type Hito} from './hitos-registro';

// ── Modelos (búsqueda dinámica) ─────────────────────────────────────────────────────
type Constructor = () => THREE.Group;
const constructores = new Map<string, Constructor>();

/** Añade constructores de monumentos (lo usan los módulos de monumentos y el banco de pruebas). */
export const registrarMonumentos = (lista: Record<string, Constructor>) => {
  for (const [k, f] of Object.entries(lista)) if (typeof f === 'function') constructores.set(claveHito(k) ?? normal(k), f);
};

// Cada src/monumentos-*.ts se carga aparte y solo si hay ciudad 3D. Vale cualquier export que sea un objeto de
// funciones (p. ej. `export const MONUMENTOS_PARIS: Record<string, () => THREE.Group>`).
const modulos = import.meta.glob<Record<string, unknown>>('./monumentos-*.ts');
let cargados: Promise<void> | null = null;
export const cargarMonumentos = () => cargados ??= (async () => {
  for (const [ruta, cargar] of Object.entries(modulos)) {
    try {
      const m = await cargar();
      for (const v of Object.values(m)) {
        if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
        // Vale {clave: () => Group} o {clave: {crear: () => Group, …}} (formato de monumentos-asia-africa.ts).
        const lista = Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, f]) =>
          [k, typeof f === 'function' ? f : (f as {crear?: unknown} | null)?.crear]).filter(([, f]) => typeof f === 'function'));
        if (Object.keys(lista).length) registrarMonumentos(lista as Record<string, Constructor>);
      }
    } catch (e) {
      console.warn('[hitos] no se pudo cargar', ruta, e);
    }
  }
})();

/** Monumentos que se pueden pintar: los del registro con modelo. */
export const hitosDisponibles = () => Object.keys(HITOS).filter((k) => constructores.has(k));

// ── Estado del estilo actual (lo fija construirEstilo) ──────────────────────────────
let activos: string[] = [];
let deNoche = false;
/**
 * Fija los monumentos del estilo y devuelve sus huellas (para ocultar los edificios de OSM). `ocultar`: claves que no
 * se quieren (la pieza las quita con opciones.hitosFuera).
 */
export const prepararHitos = async (o: {hitos3d?: boolean; hitosFuera?: string[]; noche?: boolean}): Promise<ZonaOculta[]> => {
  deNoche = Boolean(o.noche);
  if (o.hitos3d === false) {
    activos = [];
    return [];
  }
  await cargarMonumentos();
  const fuera = new Set((o.hitosFuera ?? []).map((k) => claveHito(k) ?? k));
  activos = hitosDisponibles().filter((k) => !fuera.has(k));
  return activos.map((k) => ({en: posicionHito(k), radio: HITOS[k].radio}));
};

// ── Capa Three.js ───────────────────────────────────────────────────────────────────
/** Mancha de contacto (sombra suave al pie), compartida por todos los monumentos. */
let texturaContacto: THREE.CanvasTexture | null = null;
const contacto = () => {
  if (!texturaContacto) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d')!;
    const r = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    r.addColorStop(0, 'rgba(40,30,20,0.55)');
    r.addColorStop(0.6, 'rgba(40,30,20,0.25)');
    r.addColorStop(1, 'rgba(40,30,20,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    texturaContacto = new THREE.CanvasTexture(cv);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({map: texturaContacto, transparent: true, depthWrite: false, toneMapped: false}));
  m.renderOrder = -10;
  return m;
};

/**
 * Halo del monumento: un charco de luz cálida en el suelo alrededor del pie (mezcla aditiva) que lo separa de la trama
 * de edificios de alrededor; de noche, más fuerte (los focos que lo alumbran). Textura compartida.
 */
let texturaHalo: THREE.CanvasTexture | null = null;
const halo = () => {
  if (!texturaHalo) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d')!;
    const r = g.createRadialGradient(64, 64, 10, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,236,200,0.55)');
    r.addColorStop(0.45, 'rgba(255,226,180,0.28)');
    r.addColorStop(1, 'rgba(255,220,170,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    texturaHalo = new THREE.CanvasTexture(cv);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({map: texturaHalo, transparent: true,
    depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, opacity: 0.6}));
  m.renderOrder = -9;
  return m;
};

type Pieza = {raiz: THREE.Group; modelo: THREE.Object3D; escala: number; halo: THREE.Mesh};

class CapaHitos implements CustomLayerInterface {
  id = 'ee-hitos';
  type = 'custom' as const;
  renderingMode = '3d' as const;
  private map!: MapLibre;
  private renderer: THREE.WebGLRenderer | null = null;
  private gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  private camara = new THREE.Camera();
  private escena = new THREE.Scene();
  private piezas = new Map<string, Pieza>();
  private noche: boolean | null = null;
  private luces: THREE.Light[] = [];

  onAdd(map: MapLibre, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    if (!this.renderer || this.gl !== gl) {
      this.renderer?.dispose();
      this.renderer = new THREE.WebGLRenderer({canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true});
      this.renderer.autoClear = false;
      this.gl = gl;
    }
  }

  /** Luz de las piezas (la de src/modelos3d.ts); de noche, luna tenue y focos cálidos desde el pie. */
  private alumbrar() {
    if (this.noche === deNoche) return;
    this.noche = deNoche;
    for (const l of this.luces) this.escena.remove(l);
    const antes = new Set(this.escena.children);
    iluminar(this.escena, this.renderer!);
    this.luces = this.escena.children.filter((c) => !antes.has(c)) as THREE.Light[];
    // El reflejo de estudio (ponerEntorno, 0,45) alumbraba el monumento casi como de día: de noche, apenas.
    // En la ciudad el monumento se alumbra como sus vecinos (sol del mapa, cielo), no como una maqueta de estudio: con el
    // contraluz de estudio (1,35) y el reflejo de entorno (0,45) sobre el vidrio con barniz, el Empire State o la torre de
    // Bogotá salían como una columna blanca quemada (lámina docs/img/brutal/ciudades-nueva-york.jpg, 12-11).
    this.escena.environmentIntensity = deNoche ? 0.0 : 0.12;
    for (const l of this.luces) {
      if (l.name === 'luz-contra') l.intensity *= 0.3;
      if (l.name === 'luz-relleno') l.intensity *= 0.6;
    }
    if (deNoche) {
      for (const l of this.luces) l.intensity *= 0.18;
      // Focos flojos: con 1,6 y 1,2 (y aún con 0,75 y 0,6) el monumento salía casi blanco, quemado contra la ciudad apagada.
      const focos = new THREE.HemisphereLight('#1B2236', '#FFB466', 0.5);
      const foco = new THREE.DirectionalLight('#FFC27A', 0.45);
      foco.position.set(0.3, -0.4, -0.25); // desde abajo: monumentos iluminados con focos al pie
      this.escena.add(focos, foco, foco.target);
      this.luces.push(focos, foco);
    }
  }

  private pieza(clave: string): Pieza | null {
    let p = this.piezas.get(clave);
    if (p) return p;
    const f = constructores.get(clave);
    if (!f) return null;
    let modelo: THREE.Object3D;
    try {
      modelo = f();
      // Una llamada de dibujo por material (src/optimizar3d.ts): San Pedro pasaba de 127 llamadas a una veintena.
      if (OPTIMIZAR_3D) optimizarPieza(modelo, {lod: false});
    } catch (e) {
      console.warn('[hitos] el modelo falló', clave, e);
      return null;
    }
    const h = HITOS[clave];
    // Escala a metros: con la altura real, por la caja del modelo; si no, por userData.metros (largo normalizado a 1).
    const caja = new THREE.Box3().setFromObject(modelo);
    const altoModelo = caja.max.z - caja.min.z;
    const escala = h.alto && altoModelo > 0 ? h.alto / altoModelo : Number(modelo.userData.metros) || h.radio * 2;
    const raiz = new THREE.Group();
    const giro = new THREE.Group();
    giro.rotation.z = (-h.rumbo * Math.PI) / 180;
    giro.add(modelo);
    const sombra = contacto();
    sombra.scale.setScalar((h.radio * 2.4) / escala);
    sombra.position.z = 0.02 / escala;
    const luz = halo();
    luz.scale.setScalar((h.radio * 3.4) / escala);
    luz.position.z = 0.04 / escala;
    raiz.add(sombra, luz, giro);
    this.escena.add(raiz);
    p = {raiz, modelo, escala, halo: luz};
    this.piezas.set(clave, p);
    return p;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, opciones: {defaultProjectionData: {mainMatrix: ArrayLike<number>}}) {
    for (const p of this.piezas.values()) p.raiz.visible = false;
    const z = this.map.getZoom();
    if (!activos.length || z < 12.6 || !this.renderer) return;
    const b = this.map.getBounds();
    const margen = 0.05;
    const vistos = activos.filter((k) => {
      const [lon, lat] = posicionHito(k);
      return lon > b.getWest() - margen && lon < b.getEast() + margen && lat > b.getSouth() - margen && lat < b.getNorth() + margen;
    });
    if (!vistos.length) return;
    this.alumbrar();
    // Como los edificios de OSM: brotan entre z13 y z14,2.
    const crecer = Math.min(1, Math.max(0.02, (z - 13) / 1.2));
    const [lng0, lat0] = posicionHito(vistos[0]);
    const o = MercatorCoordinate.fromLngLat({lng: lng0, lat: lat0}, 0);
    this.camara.projectionMatrix = new THREE.Matrix4().fromArray(Array.from(opciones.defaultProjectionData.mainMatrix))
      .multiply(new THREE.Matrix4().makeTranslation(o.x, o.y, 0).scale(new THREE.Vector3(1, -1, 1)));
    for (const k of vistos) {
      const p = this.pieza(k);
      if (!p) continue;
      const [lng, lat] = posicionHito(k);
      // Sobre el terreno 3D si lo hay (Corcovado, Montmartre, Namsan). Un modelo que trae su propia roca (incluyeTerreno,
      // la Acrópolis) se hunde esa altura: su meseta queda a ras del relieve real del punto.
      const suelo = this.map.getTerrain()
        ? (this.map.queryTerrainElevation({lng, lat}) ?? 0) - (HITOS[k].incluyeTerreno ?? 0) * crecer : 0;
      const c = MercatorCoordinate.fromLngLat({lng, lat}, suelo);
      const m = c.meterInMercatorCoordinateUnits() * p.escala;
      p.raiz.position.set(c.x - o.x, -(c.y - o.y), c.z);
      p.raiz.scale.set(m, m, m * crecer);
      p.raiz.visible = true;
      // Halo de los focos al pie: de noche, tenue; de día no hay focos que se vean.
      (p.halo.material as THREE.MeshBasicMaterial).opacity = deNoche ? 0.3 : 0;
    }
    this.renderer.resetState();
    this.renderer.render(this.escena, this.camara);
    this.renderer.resetState();
  }

  onRemove() {
    /* La escena se conserva entre recargas del estilo (mismo contexto): se vuelve a añadir la capa sin rehacer modelos. */
  }
}

const capasHitos = new WeakMap<MapLibre, CapaHitos>();

/**
 * Pone la capa de monumentos si el estilo tiene ciudad 3D y hay monumentos con modelo. Barata: se puede llamar en cada
 * fotograma (src/capas.ts, junto a las piezas 3D). Va debajo de las anotaciones de la pieza, encima de los edificios.
 */
export const fijarHitos = (map: MapLibre) => {
  vigilarAjustes(map); // auto-ajuste de hitos contra las teselas de OSM (también con solo el plano 2D)
  if (!activos.length || !map.getSource(FUENTE_CIUDAD)) return;
  let capa = capasHitos.get(map);
  if (!capa) {
    capa = new CapaHitos();
    capasHitos.set(map, capa);
  }
  if (!map.getLayer(capa.id)) {
    // Justo después de la última capa de la ciudad (los edificios): encima del suelo y debajo de las anotaciones.
    const capas = map.getStyle().layers;
    let i = capas.length - 1;
    while (i >= 0 && !capas[i].id.startsWith(PREFIJO_CIUDAD)) i--;
    map.addLayer(capa, capas[i + 1]?.id);
  }
};
