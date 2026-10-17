// Capa de MapLibre con los ataques en 3D (elementos 'ataque' del proyecto): misiles balísticos y de crucero,
// intercepciones, impactos, el lanzamiento de Starship y la Cúpula de Hierro (src/efectos-ataque.ts).
// Es una capa propia (no la de las unidades, src/modelos3d.ts) para no tocar su luz ni su caché: comparte el contexto
// WebGL del mapa igual que aquella. Cada ataque se construye una vez en su marco local, en metros, anclado en su
// origen; por fotograma solo se recoloca respecto al origen de la capa y se anima con el tiempo del proyecto.
//
// Escala: los vuelos van a escala real (alcance y apogeo en km); el humo y las piezas, exagerados en proporción al
// alcance (≈2 % de él), para que se lean igual en un plano de país que en uno de región. En el lanzamiento de Starship
// (src/mision-starship.ts) la trayectoria es la real y los vehículos, la torre y la nube se exageran ×35 (con mínimos
// en píxeles): el cohete mide ~4 km en el mapa.
import type {CustomLayerInterface, Map as MapLibre} from 'maplibre-gl';
import {MercatorCoordinate} from 'maplibre-gl';
import * as THREE from 'three';
import {
  type Amenaza, cupulaDeHierro, type Efecto, FOCO_PARTICULAS, impacto, intercepcion, modeloTamir, PANTALLA, RESOLUCION,
  trayectoriaBalistica, trayectoriaCrucero, trayectoriaInterceptor, vueloMisil,
} from './efectos-ataque';
import {POS_SOL} from './estelas';
import {EXAGERACION_LANZAMIENTO, misionStarship, rumboLanzamiento} from './mision-starship';
import {crearPieza} from './modelos3d';
import type {ElemAtaque, LonLat} from './proyecto';

export type Ataque3d = {e: ElemAtaque; op: number};

type Construido = {clave: string; ancla: MercatorCoordinate; metro: number; efecto: Efecto; usado: number};

/** Metros (x este, y norte) de un punto respecto al ancla, en su plano Mercator local. */
const local = (ancla: MercatorCoordinate, metro: number, p: LonLat) => {
  const c = MercatorCoordinate.fromLngLat({lng: p[0], lat: p[1]}, 0);
  return new THREE.Vector3((c.x - ancla.x) / metro, -(c.y - ancla.y) / metro, 0);
};

/**
 * Proyectil del catálogo 3D (Fateh-110/Kheibar, Shahed, Tomahawk…) con la pintura de su país, preparado como el cohete
 * genérico de vueloMisil: largo 1 sobre +y, la cola en y = 0 y el eje en z = 0. Null si no hay modelo o no existe.
 */
const proyectil = (e: ElemAtaque): THREE.Object3D | undefined => {
  if (!e.modelo) return undefined;
  const pieza = crearPieza(e.modelo, e.pais, e.color);
  if (!pieza) return undefined;
  const caja = new THREE.Box3().setFromObject(pieza);
  const largo = Math.max(1e-6, caja.max.y - caja.min.y);
  const g = new THREE.Group();
  pieza.position.set(-(caja.min.x + caja.max.x) / 2, -caja.min.y, -(caja.min.z + caja.max.z) / 2);
  g.add(pieza);
  g.scale.setScalar(1 / largo);
  const raiz = new THREE.Group();
  raiz.add(g);
  return raiz;
};

/** Construye el efecto de un ataque en metros, con el origen del ataque en (0, 0, 0). */
const construir = (e: ElemAtaque, ancla: MercatorCoordinate, metro: number): Efecto => {
  const O = new THREE.Vector3();
  const D = local(ancla, metro, e.destino);
  const alcance = Math.max(1000, O.distanceTo(D));
  const tam = Math.max(0.2, e.tamano || 1);
  // Largo del misil en el mapa: 6 % del alcance. Un ataque se encuadra con el alcance ocupando media pantalla o más,
  // así que el misil mide 40–70 px como las unidades 3D (un balístico sobre 1.300 km: 80 km; un Qassam sobre 20 km: 1,2 km).
  const largo = alcance * 0.06 * tam;
  const apogeo = (e.apogeoKm ?? Math.min(300, alcance / 4000)) * 1000;
  const inicio = e.desde;
  const dur = Math.max(0.5, e.duracion || 8);
  const efectos: Efecto[] = [];
  const perpendicular = new THREE.Vector3(-(D.y - O.y), D.x - O.x, 0).normalize();
  const defensa = e.defensa ? local(ancla, metro, e.defensa)
    : D.clone().addScaledVector(perpendicular, alcance * 0.12).addScaledVector(D.clone().normalize(), -alcance * 0.05);
  switch (e.modo) {
    case 'impacto':
      efectos.push(impacto(D, inicio, 6000 * tam));
      break;
    case 'crucero': {
      const puntos = [O, ...(e.paso ?? []).map((p) => local(ancla, metro, p)), D];
      const altura = Math.max(largo * 0.35, 300);
      efectos.push(vueloMisil({trayectoria: trayectoriaCrucero(puntos, altura, altura * 4), inicio, duracion: dur, papel: 'ataque',
        escala: largo, bloque: e.color, vidaHumo: Math.max(4, dur * 0.5), modelo: proyectil(e)}));
      efectos.push(impacto(D, inicio + dur, largo * 1.5));
      break;
    }
    case 'interceptado': {
      const tr = trayectoriaBalistica(O, D, apogeo);
      const f = 0.72;
      const enc = tr(f);
      const vuelo = Math.max(1.2, dur * 0.3);
      efectos.push(vueloMisil({trayectoria: tr, inicio, duracion: dur, fin: f, papel: 'ataque', escala: largo, bloque: e.color,
        vidaHumo: Math.max(4, dur * 0.6), modelo: proyectil(e)}));
      efectos.push(vueloMisil({trayectoria: trayectoriaInterceptor(defensa, new THREE.Vector3(0, 0, 1), enc),
        inicio: inicio + f * dur - vuelo, duracion: vuelo, papel: 'defensa', escala: largo * 0.8, modelo: modeloTamir(),
        vidaHumo: Math.max(3, dur * 0.4)}));
      efectos.push(intercepcion(enc, inicio + f * dur, largo * 0.8));
      break;
    }
    case 'lanzamiento': {
      // Misión completa (src/mision-starship.ts): la traza sigue la Tierra real desde el origen con el rumbo al destino.
      const rumbo = rumboLanzamiento(e.origen, e.destino);
      efectos.push(misionStarship({en: O, escala: EXAGERACION_LANZAMIENTO * tam, inicio, rumbo, fases: e.fases, regreso: e.regreso,
        telemetria: e.telemetria, hitos: e.hitos, origen: e.origen, aMundo: (p) => local(ancla, metro, p)}));
      break;
    }
    case 'cupula': {
      const n = Math.min(12, Math.max(1, Math.round(e.cantidad ?? 6)));
      const dir = D.clone().sub(O).normalize();
      const amenazas: Amenaza[] = Array.from({length: n}, (_, i) => {
        const k = n > 1 ? i / (n - 1) - 0.5 : 0;
        const desde = O.clone().addScaledVector(perpendicular, k * alcance * 0.18).addScaledVector(dir, Math.sin(i * 2.1) * alcance * 0.03);
        const hasta = D.clone().addScaledVector(perpendicular, (k * 0.25 + 0.05 * Math.sin(i * 1.7)) * alcance)
          .addScaledVector(dir, Math.cos(i * 1.3) * alcance * 0.05);
        const salida = inicio + (i / n) * dur * 0.2;
        const d = dur * (0.95 + 0.05 * Math.sin(i * 2.3));
        // Una de cada cinco se queda corta y cae en descampado, antes del blanco: no se intercepta.
        const cae = n >= 4 && i % 5 === 4;
        if (cae) hasta.addScaledVector(dir, -alcance * 0.3);
        const encuentro = inicio + dur * 0.78 + i * 0.12;
        return {desde, hasta, apogeo: apogeo * (0.9 + 0.2 * Math.sin(i * 3.1)), inicio: salida, duracion: d,
          intercepta: cae ? null : Math.min(0.9, (encuentro - salida) / d)};
      });
      efectos.push(cupulaDeHierro({en: defensa, escalaPiezas: Math.max(20, alcance * 0.004) * tam, escalaMisil: alcance * 0.045 * tam,
        amenazas, bloque: e.color, vueloInterceptor: Math.max(1.2, dur * 0.18), separacion: alcance * 0.0006}));
      break;
    }
    default: {
      // 'balistico'
      efectos.push(vueloMisil({trayectoria: trayectoriaBalistica(O, D, apogeo), inicio, duracion: dur, papel: 'ataque', escala: largo,
        bloque: e.color, vidaHumo: Math.max(4, dur * 0.6), modelo: proyectil(e)}));
      efectos.push(impacto(D, inicio + dur, largo * 1.5));
    }
  }
  const grupo = new THREE.Group();
  for (const x of efectos) grupo.add(x.grupo);
  return {grupo, actualizar: (t) => efectos.forEach((x) => x.actualizar(t)), liberar: () => efectos.forEach((x) => x.liberar())};
};

/** Lo que obliga a reconstruir un ataque: su geometría y su tiempo (el color y la opacidad no). */
const claveDe = (e: ElemAtaque) => JSON.stringify([e.id, e.modo, e.origen, e.destino, e.color, e.duracion, e.apogeoKm, e.paso,
  e.defensa, e.cantidad, e.tamano, e.desde, e.modelo, e.pais, e.fases, e.regreso, e.telemetria, e.hitos]);

class CapaAtaques implements CustomLayerInterface {
  id = 'mm-ataques-3d';
  type = 'custom' as const;
  renderingMode = '3d' as const;
  private map!: MapLibre;
  private renderer: THREE.WebGLRenderer | null = null;
  private gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  private camara = new THREE.Camera();
  private escena = new THREE.Scene();
  private hechos = new Map<string, Construido>();
  private fotograma = 0;
  datos: Ataque3d[] = [];
  tiempo = 0;

  constructor() {
    // Misma luz que la capa de las unidades: cielo suave y sol fijo del sureste.
    this.escena.add(new THREE.HemisphereLight('#FFFFFF', '#A39C93', 1.7));
    const sol = new THREE.DirectionalLight('#FFF8EE', 2.1);
    sol.position.copy(POS_SOL);
    this.escena.add(sol, sol.target);
  }

  onAdd(map: MapLibre, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    if (!this.renderer || this.gl !== gl) {
      this.renderer?.dispose();
      this.renderer = new THREE.WebGLRenderer({canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true});
      this.renderer.autoClear = false;
      this.gl = gl;
    }
  }

  onRemove() {
    for (const k of [...this.hechos.keys()]) this.soltar(k);
    this.renderer?.renderLists.dispose();
  }

  private soltar(clave: string) {
    const h = this.hechos.get(clave);
    if (!h) return;
    this.escena.remove(h.efecto.grupo);
    h.efecto.liberar();
    this.hechos.delete(clave);
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, opciones: {defaultProjectionData: {mainMatrix: ArrayLike<number>}}) {
    if (!this.renderer) return;
    const visibles = this.datos.filter((d) => d.op > 0.01);
    for (const h of this.hechos.values()) h.efecto.grupo.visible = false;
    if (!visibles.length) return;
    this.fotograma++;
    const o = MercatorCoordinate.fromLngLat({lng: visibles[0].e.origen[0], lat: visibles[0].e.origen[1]}, 0);
    this.camara.projectionMatrix = new THREE.Matrix4().fromArray(Array.from(opciones.defaultProjectionData.mainMatrix))
      .multiply(new THREE.Matrix4().makeTranslation(o.x, o.y, 0).scale(new THREE.Vector3(1, -1, 1)));
    let primero: Construido | null = null;
    const activos: [Construido, Ataque3d][] = [];
    for (const d of visibles) {
      const clave = claveDe(d.e);
      let h = this.hechos.get(clave);
      if (!h) {
        const ancla = MercatorCoordinate.fromLngLat({lng: d.e.origen[0], lat: d.e.origen[1]}, 0);
        const metro = ancla.meterInMercatorCoordinateUnits();
        h = {clave, ancla, metro, efecto: construir(d.e, ancla, metro), usado: 0};
        this.hechos.set(clave, h);
        this.escena.add(h.efecto.grupo);
      }
      h.usado = this.fotograma;
      const g = h.efecto.grupo;
      g.position.set(h.ancla.x - o.x, -(h.ancla.y - o.y), 0);
      g.scale.setScalar(h.metro);
      g.updateMatrixWorld(true);
      activos.push([h, d]);
      primero ??= h;
    }
    // Ataques que ya no están en el proyecto (editados o borrados): fuera de la GPU.
    for (const [k, h] of this.hechos) if (h.usado !== this.fotograma) this.soltar(k);
    // Primero la medida de la pantalla (foco de las partículas y proyección): los efectos la usan al animarse para
    // dar a la cabeza, la estela y los estallidos un tamaño mínimo en píxeles.
    if (primero) this.fijarFoco(primero);
    RESOLUCION.value.set(this.gl!.drawingBufferWidth, this.gl!.drawingBufferHeight);
    PANTALLA.matriz.copy(this.camara.projectionMatrix);
    PANTALLA.activa = true;
    // Cámara de seguimiento (src/camara.ts): mira a un punto en el aire, no al suelo.
    PANTALLA.seguir = this.map.getCenterElevation() > 50;
    for (const [h, d] of activos) {
      h.efecto.actualizar(this.tiempo);
      // El fundido del elemento: casi fuera, se quita (los efectos ya se encienden y apagan solos en su tiempo).
      h.efecto.grupo.visible = d.op > 0.3;
    }
    PANTALLA.activa = false;
    PANTALLA.seguir = false;
    this.renderer.resetState();
    this.renderer.render(this.escena, this.camara);
    this.renderer.resetState();
  }

  /**
   * Píxeles por metro a distancia 1 para las partículas (gl_PointSize = tamaño · foco / w): se mide proyectando un
   * segmento de 1 km paralelo a la pantalla (perpendicular al rumbo de la cámara) en el ancla del primer ataque.
   */
  private fijarFoco(h: Construido) {
    const m = new THREE.Matrix4().multiplyMatrices(this.camara.projectionMatrix, h.efecto.grupo.matrixWorld);
    const b = (this.map.getBearing() * Math.PI) / 180;
    const L = 1000;
    // Se mide en el centro de la vista (con su elevación), no en el ancla: con la cámara de seguimiento sobre el Índico
    // el ancla (Starbase) queda a miles de km, casi en el horizonte, y la medida salía absurda (llamas y halos
    // gigantes); y si quedaba detrás de la cámara, se quedaba la del fotograma anterior.
    const cen = this.map.getCenter();
    const mc = MercatorCoordinate.fromLngLat(cen, this.map.getCenterElevation());
    const p0 = new THREE.Vector3((mc.x - h.ancla.x) / h.metro, -(mc.y - h.ancla.y) / h.metro, mc.z / h.metro);
    const a = new THREE.Vector4(p0.x, p0.y, p0.z, 1).applyMatrix4(m);
    const c = new THREE.Vector4(p0.x + Math.cos(b) * L, p0.y - Math.sin(b) * L, p0.z, 1).applyMatrix4(m);
    const gl = this.gl!;
    const dx = (c.x / c.w - a.x / a.w) * gl.drawingBufferWidth / 2;
    const dy = (c.y / c.w - a.y / a.w) * gl.drawingBufferHeight / 2;
    const px = Math.hypot(dx, dy);
    if (Number.isFinite(px) && px > 0 && a.w > 0) FOCO_PARTICULAS.value = (px * a.w) / L;
  }
}

const capas = new WeakMap<MapLibre, CapaAtaques>();

/** Pone los ataques del fotograma (crea la capa la primera vez, o tras un cambio de estilo). */
export const fijarAtaques = (map: MapLibre, datos: Ataque3d[], t: number) => {
  let capa = capas.get(map);
  if (!capa) {
    if (!datos.length) return;
    capa = new CapaAtaques();
    capas.set(map, capa);
  }
  if (!map.getLayer(capa.id)) {
    if (!datos.length) return;
    // Con las unidades 3D: encima de los rótulos del mapa y debajo de las etiquetas y los textos de la historia.
    const antes = ['mm-columnas', 'mm-fichas-sombra', 'mm-fichas', 'mm-pins-papel', 'mm-textos'].find((id) => map.getLayer(id));
    map.addLayer(capa, antes);
  }
  capa.datos = datos;
  capa.tiempo = t;
  map.triggerRepaint();
};
