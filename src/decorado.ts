// Decorado de batalla del estilo «videojuego» (H fase 2, octava tanda, docs/ROADMAP.md): árboles (pino y copa) y casas
// low-poly instanciados (InstancedMesh, tres dibujos en total) sobre el relieve a escala de batalla. Qué y dónde lo decide
// sembrarDecorado (src/videojuego.ts, probada en Node); aquí solo se apoya cada pieza en la cota del terreno
// (queryTerrainElevation) y se pinta. Capa propia por debajo de los rótulos del mapa y de la capa de piezas (mm-3d), con
// sus propios materiales, luces y renderer (regla 22: no toca nada compartido con las piezas).
import type {CustomLayerInterface, Map as MapLibre} from 'maplibre-gl';
import {MercatorCoordinate} from 'maplibre-gl';
import * as THREE from 'three';
import {coberturaEn, indiceCobertura, MAX_DECORADO, sembrarDecorado, ZOOM_DECORADO, type IndiceCobertura,
  type PiezaDecorado} from './videojuego';
import {situarCamara} from './camara-capa3d';

/** Cobertura real del suelo (núcleos urbanos y bosque, datos libres locales): se carga una vez, al primer decorado. */
let cobertura: IndiceCobertura | null = null;
let cargaCobertura: Promise<void> | null = null;
const cargarCobertura = (alListo: () => void) => {
  const url = (f: string) => new URL(`data/tematicas/${f}`, document.baseURI).href;
  const leer = (f: string) => fetch(url(f)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  cargaCobertura ??= Promise.all([leer('areas-urbanas.geojson'), leer('bosques.geojson')]).then(([u, b]) => {
    if (u || b) cobertura = indiceCobertura(u, b);
  });
  void cargaCobertura.then(alListo);
};

/** Alto en píxeles de pantalla de cada tipo a escala 1 (un carro mide ~70 px de largo: el decorado queda por debajo). */
const ALTO_PX = {pino: 15, copa: 12, casa: 9} as const;

const geometria = (tipo: PiezaDecorado['tipo']) => {
  // Todas con Z arriba y la base en z = 0; alto 1 (la escala de la instancia da el tamaño).
  if (tipo === 'casa') {
    const g = new THREE.BoxGeometry(1.3, 0.9, 0.62).translate(0, 0, 0.31);
    const tejado = new THREE.CylinderGeometry(0.01, 0.62, 0.38, 4, 1).rotateY(Math.PI / 4).rotateX(Math.PI / 2)
      .scale(1.5, 1.05, 1).translate(0, 0, 0.81);
    return unir([g, tejado], [[1, 1, 1], [0.6, 0.43, 0.37]]);
  }
  const copa = tipo === 'pino'
    ? new THREE.ConeGeometry(0.3, 0.82, 6).rotateX(Math.PI / 2).translate(0, 0, 0.59)
    : new THREE.IcosahedronGeometry(0.34, 0).translate(0, 0, 0.62);
  const tronco = new THREE.CylinderGeometry(0.05, 0.06, 0.3, 5).rotateX(Math.PI / 2).translate(0, 0, 0.15);
  return unir([tronco, copa], [[0.42, 0.3, 0.2], [1, 1, 1]]);
};

/** Une geometrías no indexadas con color por vértice (tronco/copa, muro/tejado) en una sola: un dibujo por tipo. */
const unir = (gs: THREE.BufferGeometry[], tonos: number[][]) => {
  const pos: number[] = [], col: number[] = [];
  gs.forEach((g, k) => {
    const p = (g.index ? g.toNonIndexed() : g).getAttribute('position');
    for (let v = 0; v < p.count; v++) {
      pos.push(p.getX(v), p.getY(v), p.getZ(v));
      col.push(...tonos[k]);
    }
    g.dispose();
  });
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  r.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  r.computeVertexNormals();
  return r;
};

/** Tonos de juego por tipo (instanceColor, con variación por pieza): verdes saturados, muros claros y
 * tejados sobrios (terracota apagada por vértice; el tono gris de la pieza los lleva a pizarra). */
const TONOS: Record<PiezaDecorado['tipo'], string[]> = {
  pino: ['#2F6B3A', '#3A7A3F', '#285E35'],
  copa: ['#5C9A3C', '#6FA844', '#4E8A37'],
  casa: ['#E2D8C4', '#CFC6B4', '#D8CDB6', '#BDBAB2'],
};

class CapaDecorado implements CustomLayerInterface {
  id = 'mm-decorado';
  type = 'custom' as const;
  renderingMode = '3d' as const;
  activo = false;
  apartar: Array<[number, number]> = [];
  private map!: MapLibre;
  private renderer: THREE.WebGLRenderer | null = null;
  private gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  private camara = new THREE.Camera();
  private escena = new THREE.Scene();
  private mallas = new Map<PiezaDecorado['tipo'], THREE.InstancedMesh>();
  private clave = '';
  private cuenta = 0;
  private origen = new MercatorCoordinate(0, 0, 0);
  /** Piezas sembradas en el último cálculo (la prueba y el perfil lo leen). */
  sembradas = 0;

  constructor() {
    // Luz propia: cielo/suelo frío-cálido y un sol alto del sureste (el mismo lado que el de las piezas).
    this.escena.add(new THREE.HemisphereLight('#DCEBFF', '#4A5A3A', 1.4));
    const sol = new THREE.DirectionalLight('#FFF1D6', 2.2);
    sol.position.set(0.6, -0.8, 1.2);
    this.escena.add(sol);
    for (const tipo of ['pino', 'copa', 'casa'] as const) {
      const m = new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true});
      m.userData.propio = true;
      const malla = new THREE.InstancedMesh(geometria(tipo), m, MAX_DECORADO);
      malla.count = 0;
      malla.frustumCulled = false;
      malla.setColorAt(0, new THREE.Color());
      this.mallas.set(tipo, malla);
      this.escena.add(malla);
    }
  }

  onAdd(map: MapLibre, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    if (!this.renderer || this.gl !== gl) {
      this.renderer?.dispose();
      this.renderer = new THREE.WebGLRenderer({canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true});
      this.renderer.autoClear = false;
      this.gl = gl;
    }
    this.clave = '';
  }

  onRemove() {
    this.renderer?.renderLists.dispose();
  }

  /** Vuelve a sembrar si la vista cambió (o cada 30 fotogramas, mientras llegan las teselas de relieve). */
  private sembrar() {
    const z = this.map.getZoom(), b = this.map.getBounds();
    const clave = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map((v) => v.toFixed(3)).join() + `|${z.toFixed(2)}|${this.apartar.length}|${cobertura ? 1 : 0}`;
    if (clave === this.clave && ++this.cuenta % 30) return;
    this.clave = clave;
    const cota = (lng: number, lat: number) => this.map.queryTerrainElevation({lng, lat});
    if (!cobertura) cargarCobertura(() => { this.clave = ''; this.map.triggerRepaint(); });
    const idx = cobertura;
    const piezas = sembrarDecorado({oeste: b.getWest(), sur: b.getSouth(), este: b.getEast(), norte: b.getNorth(), zoom: z},
      this.apartar, cota, idx ? (lng, lat) => coberturaEn(idx, lng, lat) : undefined);
    this.sembradas = piezas.length;
    const c = this.map.getCenter();
    this.origen = MercatorCoordinate.fromLngLat(c, 0);
    const mundo = 512 * Math.pow(2, z);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    const eje = new THREE.Vector3(0, 0, 1), col = new THREE.Color();
    const n = {pino: 0, copa: 0, casa: 0};
    for (const d of piezas) {
      const malla = this.mallas.get(d.tipo)!;
      const k = n[d.tipo]++;
      const mc = MercatorCoordinate.fromLngLat({lng: d.lng, lat: d.lat}, cota(d.lng, d.lat) ?? 0);
      const alto = (ALTO_PX[d.tipo] * d.escala) / mundo;
      p.set(mc.x - this.origen.x, -(mc.y - this.origen.y), mc.z);
      q.setFromAxisAngle(eje, d.giro);
      s.set(alto, alto, alto);
      malla.setMatrixAt(k, m.compose(p, q, s));
      const tonos = TONOS[d.tipo];
      malla.setColorAt(k, col.set(tonos[Math.floor(d.escala * 97) % tonos.length]));
    }
    for (const [tipo, malla] of this.mallas) {
      malla.count = n[tipo];
      malla.instanceMatrix.needsUpdate = true;
      if (malla.instanceColor) malla.instanceColor.needsUpdate = true;
    }
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, opciones: {defaultProjectionData: {mainMatrix: ArrayLike<number>}}) {
    if (!this.activo || !this.renderer || !this.map.getTerrain() || this.map.getZoom() < ZOOM_DECORADO) return;
    this.sembrar();
    if (!this.sembradas) return;
    const o = this.origen;
    // Cámara real (src/camara-capa3d.ts): ojo del sombreador en su sitio, no en el origen local de la capa.
    situarCamara(this.camara, new THREE.Matrix4().fromArray(Array.from(opciones.defaultProjectionData.mainMatrix))
      .multiply(new THREE.Matrix4().makeTranslation(o.x, o.y, 0).scale(new THREE.Vector3(1, -1, 1))), 'decorado');
    this.renderer.resetState();
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.render(this.escena, this.camara);
    this.renderer.resetState();
  }
}

const capas = new WeakMap<MapLibre, CapaDecorado>();

/**
 * Enciende o apaga el decorado de batalla (solo con el estilo videojuego). `apartar`: posiciones [lng, lat] de unidades
 * y rótulos alrededor de las cuales no se siembra nada. La capa va bajo el primer rótulo del mapa (los nombres siempre
 * encima) y, por tanto, bajo las piezas 3D.
 */
export const fijarDecorado = (map: MapLibre, activo: boolean, apartar: Array<[number, number]> = []) => {
  let capa = capas.get(map);
  if (!capa) {
    if (!activo) return;
    capa = new CapaDecorado();
    capas.set(map, capa);
  }
  capa.activo = activo;
  capa.apartar = apartar;
  if (activo && !map.getLayer(capa.id)) {
    const rotulo = map.getStyle().layers.find((l) => l.type === 'symbol' || l.id === 'mm-3d')?.id;
    map.addLayer(capa, rotulo);
  }
  if (activo) map.triggerRepaint();
};
