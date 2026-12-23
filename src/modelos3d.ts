// Modelos 3D de verdad sobre el mapa (Three.js en una capa propia de MapLibre).
// Las unidades (tanques, barcos, aviones, drones, misiles…) se construyen aquí con piezas geométricas de baja
// poligonización, con luz y sombra reales: se ven con volumen al inclinar o girar la cámara, como en la referencia.
// Si en public/modelos/lista.json hay modelos .glb (p. ej. de Kenney o Quaternius, CC0), se usan en su lugar.
import type {CustomLayerInterface, Map as MapLibre} from 'maplibre-gl';
import {MercatorCoordinate} from 'maplibre-gl';
import {precargarEstaciones} from './estaciones-espaciales';
import {ajustarAFicha, ESCALA_PIEZAS, metrosPorUnidadPieza, MARCADOR_PX, medidasModelo, medirCuerpo} from './escala-real';
import * as THREE from 'three';
import {calidezPiezas, kDorada, luzPiezas, marcarPiezas3d} from './luz-piezas3d';
import {CEL_BLANDO, escalaUnidadesJuego, CEL_PASOS, colorVida, CONTORNO_COLOR, CONTORNO_GROSOR, normalesSuavizadas, segmentosVida, TEXTURA_JUEGO_N, texturaJuego, bordesJuego, NITIDEZ_JUEGO, posicionesPieza, SUCIEDAD_ALTURA, type ClaseJuego} from './videojuego';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {desfaseZoom} from './camara';
import {REALES, TAMANO_RELATIVO} from './modelos-reales';
import {NUEVOS, TAMANO_NUEVOS} from './modelos-nuevos';
import {catalogo3d, piezaPorClave, resolverPieza, SINONIMOS_LEGADO as SINONIMOS} from './catalogo3d';
import {animarEstela, crearEstela, crearSombra, POS_SOL, ponerSombra, siluetaSombra, SOL_AZIMUT} from './estelas';
import {animarMovimiento, crearMovimiento, type Movimiento} from './movimiento-unidades';
import {agruparEjes, prepararRodaje} from './ruedas3d';
import {fijarDetalle as fijarDetalleLod, mallasLod, OPTIMIZAR_3D, optimizarPieza, partesCitadas} from './optimizar3d';
import {situarCamara} from './camara-capa3d';
import {registrarMovimiento, velocidadRotor} from './obturador';

export type Modelo3d = {
  /** Nombre del modelo (tanque, barco, avion, dron, dron-ala, shahed, enjambre, misil, helicoptero, submarino). */
  modelo: string;
  en: [number, number];
  /** Rumbo en grados (0 = norte, sentido horario). */
  rumbo: number;
  /** Color del bando (banda, bandera). */
  color: string;
  op: number;
  /** Tamaño relativo (1 = normal: unos 70 px de largo). */
  tam: number;
  /** Para fichas y peanas: imagen de la cara (icono, retrato) y su clave para reutilizarla. */
  cara?: HTMLCanvasElement;
  clave?: string;
  /** Fichas: 'blanco' para las de emblema sobre blanco. */
  fondo?: string;
  /** Fichas: radio del hexágono / lado del lienzo de la cara (la cara puede sobresalir: la bandera va por fuera). */
  radioCara?: number;
  /** Fichas: color del canto (la cara oscurecida un 18 %). */
  canto?: string;
  /** Buques: marcha de 0 (parado, solo una estela leve si tiene rumbo) a 1 (a toda máquina). Pinta la estela. */
  velocidad?: number;
  /** Piezas del arsenal por país (src/catalogo3d.ts): ISO-3 cuya pintura lleva (camuflaje, escarapela, número). */
  pais?: string;
  /** Posición en una columna de vehículos (0 = cabeza): desfasa el polvo y el cabeceo de cada unidad. */
  semilla?: number;
  /** Aviones: llama de postquemador en la cola. */
  postquemador?: boolean;
  /** Unidades de tierra en ruta: segundos a toda marcha rodados (giro de ruedas y orugas, src/movimiento-unidades.ts). */
  rodado?: number;
  /** Estilo videojuego: vida de la unidad de 0 (destruida) a 1 (intacta) que muestra su barra de vida (por defecto, 1). */
  vida?: number;
};


const limpiar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Nombre del modelo 3D para un icono, o null si no hay modelo (se queda la figura plana). */
export const modeloPara = (icono: string | undefined): string | null => {
  if (!icono) return null;
  // La clave exacta de una pieza del catálogo manda (p. ej. «cohete», el civil; la pila de Starship es «starship-completo»).
  if (piezaPorClave(icono) && CONSTRUCTORES[icono]) return icono;
  const legado = SINONIMOS[icono] ?? SINONIMOS[icono.replace(/️/g, '')] ?? SINONIMOS[limpiar(icono)];
  const n = legado ?? limpiar(icono);
  if (CONSTRUCTORES[n] || externos.has(n)) return n;
  // Catálogo 3D (src/catalogo3d.ts): clave, nombre o sinónimo («F-35I», «Kheibar», «Cúpula de Hierro», «Burj Khalifa»).
  // Un sinónimo antiguo vacío (soldado, infante) quiere decir «sin modelo»: no se busca más.
  if (legado === undefined) {
    const c = resolverPieza(icono);
    if (c && CONSTRUCTORES[c]) return c;
    if (!avisados.has(icono)) {
      avisados.add(icono);
      console.warn(`[modelos 3D] «${icono}» no es ninguna pieza del catálogo: se queda la figura plana.`);
    }
  }
  return null;
};
const avisados = new Set<string>();

/** Tamaño relativo con que se ve un modelo en el mapa (1 ≈ 70 px de largo). */
/** Piezas a escala real del último fotograma (prueba: scripts/prueba-escala-real.mjs, vía window.eeEscalaPiezas). */
const registroEscala: {modelo: string; lat: number; escala: number; metroMerc: number; pieza: THREE.Object3D; marcador: boolean}[] = [];
/**
 * Medidas en el mapa (m) de cada pieza a escala real del último fotograma: caja del cuerpo de la pieza tal como está
 * puesta × la escala de su raíz ÷ metros de Mercator en su latitud, frente a su ficha. `marcador`: no llegaba a
 * MARCADOR_PX y se vio su marcador plano en su lugar.
 */
export const medidasEnMapa = () => registroEscala.map((r) => {
  const pz = piezaPorClave(r.modelo)!;
  const md = medidasModelo(pz.tipo, medirCuerpo(r.pieza));
  const k = r.escala / r.metroMerc;
  return {modelo: r.modelo, tipo: pz.tipo, lat: r.lat, ficha: pz.metros, mapa: [md.largo * k, md.ancho * k, md.alto * k], marcador: r.marcador};
});
/** Metros reales por unidad del modelo (src/escala-real.ts); null si la pieza no tiene ficha con medidas. */
const metrosPorUnidadDe = (modelo: string, g: THREE.Object3D) => metrosPorUnidadPieza(modelo, g);
/** Mayor medida de la ficha (m): decide si la pieza a escala real llega a verse o queda su marcador. */
const mayorMetros = (modelo: string) => Math.max(...(piezaPorClave(modelo)?.metros ?? [0]));
/**
 * Largo con que se dibuja una unidad (m): el de su ficha a escala real o, con `piezasNoAEscala`, el «destacado» de antes
 * (~70 px × tam a ese zoom, NO a escala). Lo usan la ruta (src/capas.ts: la línea acaba dos esloras detrás) y las
 * multitudes de época (src/multitud.ts).
 */
export const largoUnidadM = (modelo: string, tam: number, lat: number, zoom: number) => {
  const m = piezaPorClave(modelo)?.metros;
  if (m && !ESCALA_PIEZAS.noAEscala) return m[0];
  return (70 * tam * tamanoDe(modelo) * 40075e3 * Math.cos((lat * Math.PI) / 180)) / (512 * Math.pow(2, zoom));
};
export const tamanoDe = (modelo: string) => TAMANO_RELATIVO[modelo] ?? TAMANO_NUEVOS[modelo] ?? piezaPorClave(modelo)?.tam ?? 1;

// ── Piezas ─────────────────────────────────────────────────────────────────────────
// Ejes del modelo: x = derecha, y = morro (adelante), z = arriba. Largo total ≈ 1.

type Mats = {casco: THREE.Material; gris: THREE.Material; oscuro: THREE.Material; bando: THREE.Material; cristal: THREE.Material};

const mat = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({color, flatShading: true, roughness: 0.72, metalness: 0.05, ...extra});

const caja = (g: THREE.Group, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number) => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, l, h), m);
  o.position.set(x, y, z);
  g.add(o);
  return o;
};

/** Cilindro a lo largo del morro (eje y). */
const tubo = (g: THREE.Group, m: THREE.Material, r1: number, r2: number, l: number, x: number, y: number, z: number, lados = 10) => {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, l, lados), m);
  o.position.set(x, y, z);
  g.add(o);
  return o;
};

/** Cilindro vertical (eje z). */
const torre = (g: THREE.Group, m: THREE.Material, r1: number, r2: number, h: number, x: number, y: number, z: number, lados = 8) => {
  const o = tubo(g, m, r1, r2, h, x, y, z, lados);
  o.rotation.x = Math.PI / 2;
  return o;
};

/** Placa plana a partir de un contorno (x, y), con grosor hacia arriba. */
const placa = (g: THREE.Group, m: THREE.Material, puntos: [number, number][], grosor: number, z: number) => {
  const s = new THREE.Shape(puntos.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(s, {depth: grosor, bevelEnabled: false});
  const o = new THREE.Mesh(geo, m);
  o.position.z = z;
  g.add(o);
  return o;
};

/** Contorno simétrico: se da la mitad derecha de morro a cola y se refleja. */
const simetrico = (mitad: [number, number][]): [number, number][] =>
  [...mitad, ...mitad.slice().reverse().map(([x, y]) => [-x, y] as [number, number])].filter((p, i, a) =>
    i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);

const banderita = (g: THREE.Group, m: Mats, x: number, y: number, z: number, alto = 0.16) => {
  tubo(g, m.oscuro, 0.006, 0.006, alto, x, y, z + alto / 2, 4).rotation.x = Math.PI / 2;
  caja(g, m.bando, 0.006, 0.09, 0.055, x, y - 0.045, z + alto - 0.03);
};

// Una textura por lienzo, compartida por todas las fichas iguales (una hilera de 30 fichas = una sola subida de 512 px).
const texturas = new WeakMap<HTMLCanvasElement, THREE.CanvasTexture>();
const texturaDe = (cv: HTMLCanvasElement) => {
  let t = texturas.get(cv);
  if (!t) {
    t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texturas.set(cv, t);
  }
  return t;
};

/** Plano de pie que mira hacia -y (hacia la cámara cuando el rumbo de la pieza es el de la cámara). */
const cartel = (g: THREE.Group, cv: HTMLCanvasElement, ancho: number, alto: number, z: number, y = 0) => {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto),
    // Sin brillo: la cara es una impresión, como en una ficha de juego de mesa. El borde recortado usa la cobertura del
    // multimuestreo (alphaToCoverage) para no chispear cuando la ficha mide 12–15 px; sin multimuestreo, el umbral.
    // Material propio por pieza (el bucle de render ajusta su opacidad); la textura sí se comparte.
    new THREE.MeshBasicMaterial({map: texturaDe(cv), color: '#FFFFFF', alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide}));
  o.rotation.x = Math.PI / 2;
  o.position.set(0, y, z);
  g.add(o);
  return o;
};

const oscurecerHex = (hex: string, k: number) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * (1 - k)).toString(16).padStart(2, '0')).join('')}`;
};

const CONSTRUCTORES: Record<string, (m: Mats, d?: Modelo3d) => THREE.Group> = {
  // Ficha hexagonal de pie, de verdad en 3D: disco de seis lados con grosor mínimo de cartón (cara lateral de 2–3 px en
  // fichas de 40–46 px, f_0156), canto de la cara oscurecida un 18 % y la cara impresa pegada a él (sin hueco).
  ficha: (m, d) => {
    const g = new THREE.Group();
    // Sin patita: la ficha se apoya en su vértice de abajo. Color plano, sin luces: el canto mide la cara ×0,82.
    const canto = new THREE.MeshBasicMaterial({color: d?.canto ?? oscurecerHex(d?.color ?? '#B08A5B', 0.18)});
    const cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 6), [canto, canto, canto]);
    cuerpo.position.z = 0.5;
    g.add(cuerpo);
    const lado = 0.5 / (d?.radioCara ?? 0.4525);
    if (d?.cara) cartel(g, d.cara, lado, lado, 0.5, -0.032);
    return g;
  },
  // Peana: base hexagonal del color del bando con la figura de pie encima.
  peana: (m, d) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.1, 6), [m.casco, m.bando, m.oscuro]);
    base.rotation.x = Math.PI / 2;
    base.position.z = 0.05;
    g.add(base);
    if (d?.cara) cartel(g, d.cara, 0.8, 0.8, 0.5);
    return g;
  },
  tanque: (m) => {
    const g = new THREE.Group();
    caja(g, m.oscuro, 0.13, 0.86, 0.12, 0.2, 0, 0.06);
    caja(g, m.oscuro, 0.13, 0.86, 0.12, -0.2, 0, 0.06);
    placa(g, m.bando, simetrico([[0.0, 0.46], [0.2, 0.4], [0.24, 0.3], [0.24, -0.42], [0.0, -0.42]]), 0.1, 0.08);
    const t = torre(g, m.bando, 0.15, 0.17, 0.1, 0, -0.06, 0.23, 7);
    t.scale.set(1, 1, 1);
    caja(g, m.casco, 0.12, 0.12, 0.04, 0, -0.16, 0.3);
    tubo(g, m.oscuro, 0.018, 0.024, 0.55, 0, 0.32, 0.24, 8);
    return g;
  },
  barco: (m) => {
    const g = new THREE.Group();
    placa(g, m.oscuro, simetrico([[0, 0.5], [0.07, 0.3], [0.09, 0.0], [0.08, -0.46], [0, -0.48]]), 0.05, 0);
    placa(g, m.casco, simetrico([[0, 0.5], [0.075, 0.3], [0.1, 0.0], [0.09, -0.46], [0, -0.48]]), 0.05, 0.05);
    caja(g, m.gris, 0.12, 0.12, 0.012, 0, -0.38, 0.104);
    caja(g, m.casco, 0.13, 0.22, 0.07, 0, -0.02, 0.135);
    caja(g, m.casco, 0.09, 0.1, 0.07, 0, 0.03, 0.2);
    caja(g, m.oscuro, 0.092, 0.012, 0.02, 0, 0.081, 0.215);
    torre(g, m.gris, 0.008, 0.012, 0.18, 0, -0.02, 0.32, 5);
    caja(g, m.gris, 0.08, 0.01, 0.01, 0, -0.02, 0.36);
    torre(g, m.casco, 0.04, 0.045, 0.04, 0, 0.26, 0.12, 8);
    tubo(g, m.gris, 0.007, 0.009, 0.12, 0, 0.33, 0.13, 6);
    caja(g, m.gris, 0.06, 0.08, 0.05, 0, -0.2, 0.125);
    banderita(g, m, 0, -0.44, 0.1);
    return g;
  },
  // Petrolero: casco largo y bajo, cubierta roja con tuberías y puente blanco a popa.
  petrolero: (m) => {
    const g = new THREE.Group();
    placa(g, m.oscuro, simetrico([[0, 0.5], [0.08, 0.38], [0.1, 0.2], [0.1, -0.46], [0, -0.48]]), 0.05, 0);
    placa(g, mat('#8E3B2E'), simetrico([[0, 0.49], [0.075, 0.38], [0.095, 0.2], [0.095, -0.45], [0, -0.47]]), 0.012, 0.05);
    caja(g, m.gris, 0.012, 0.66, 0.012, 0, 0.04, 0.068);
    for (const y of [0.3, 0.12, -0.06, -0.24]) caja(g, m.gris, 0.15, 0.012, 0.01, 0, y, 0.068);
    caja(g, m.casco, 0.15, 0.1, 0.09, 0, -0.39, 0.105);
    caja(g, m.casco, 0.1, 0.07, 0.05, 0, -0.39, 0.17);
    torre(g, m.bando, 0.02, 0.022, 0.06, 0, -0.44, 0.17, 6);
    return g;
  },
  // Portacontenedores: casco oscuro y pilas de contenedores de colores.
  portacontenedores: (m) => {
    const g = new THREE.Group();
    placa(g, m.oscuro, simetrico([[0, 0.5], [0.08, 0.36], [0.105, 0.15], [0.105, -0.46], [0, -0.48]]), 0.06, 0);
    const colores = ['#B5543C', '#3E6E8E', '#C9A447', '#5D7F52', '#8A8F96', '#A2442F'].map((c) => mat(c));
    let n = 0;
    for (let y = 0.3; y > -0.32; y -= 0.075) {
      for (const x of [-0.06, 0, 0.06]) {
        const alto = 0.03 + ((n * 7) % 3) * 0.022;
        caja(g, colores[n++ % colores.length], 0.055, 0.068, alto, x, y, 0.06 + alto / 2);
      }
    }
    caja(g, m.casco, 0.19, 0.06, 0.12, 0, -0.38, 0.12);
    caja(g, m.casco, 0.21, 0.03, 0.02, 0, -0.38, 0.19);
    return g;
  },
  portaaviones: (m) => {
    const g = new THREE.Group();
    placa(g, m.oscuro, simetrico([[0, 0.5], [0.08, 0.36], [0.1, 0], [0.09, -0.48], [0, -0.48]]), 0.06, 0);
    placa(g, m.gris, simetrico([[0, 0.5], [0.12, 0.42], [0.16, 0.1], [0.16, -0.48], [0, -0.48]]), 0.02, 0.06);
    caja(g, m.casco, 0.05, 0.14, 0.12, 0.13, -0.08, 0.14);
    caja(g, m.casco, 0.006, 0.6, 0.002, 0.0, 0.0, 0.081);
    banderita(g, m, 0.13, -0.06, 0.2);
    return g;
  },
  submarino: (m) => {
    const g = new THREE.Group();
    const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.82, 4, 10), m.oscuro);
    c.position.z = 0.03;
    c.scale.z = 0.8;
    g.add(c);
    caja(g, m.oscuro, 0.05, 0.14, 0.11, 0, 0.12, 0.11);
    caja(g, m.oscuro, 0.16, 0.025, 0.008, 0, 0.14, 0.12);
    caja(g, m.oscuro, 0.2, 0.05, 0.01, 0, -0.42, 0.03);
    caja(g, m.bando, 0.052, 0.04, 0.02, 0, 0.12, 0.17);
    return g;
  },
  avion: (m) => {
    const g = new THREE.Group();
    tubo(g, m.casco, 0.045, 0.055, 0.78, 0, -0.06, 0, 8);
    tubo(g, m.gris, 0.0, 0.045, 0.2, 0, 0.42, 0, 8);
    placa(g, m.casco, simetrico([[0.04, 0.2], [0.46, -0.16], [0.46, -0.22], [0.04, -0.18]]), 0.015, -0.01);
    placa(g, m.casco, simetrico([[0.04, -0.3], [0.2, -0.44], [0.2, -0.48], [0.04, -0.44]]), 0.012, -0.005);
    const deriva = placa(g, m.bando, [[0, -0.22], [0, -0.48], [0.18, -0.48]], 0.012, 0);
    deriva.rotation.y = -Math.PI / 2;
    deriva.position.x = -0.006;
    const cab = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), m.cristal);
    cab.scale.set(0.8, 2.2, 0.8);
    cab.position.set(0, 0.2, 0.04);
    g.add(cab);
    return g;
  },
  'dron-ala': (m) => {
    const g = new THREE.Group();
    tubo(g, m.casco, 0.035, 0.03, 0.62, 0, 0.02, 0, 8);
    const morro = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), m.casco);
    morro.scale.set(1, 1.4, 1);
    morro.position.set(0, 0.32, 0.01);
    g.add(morro);
    placa(g, m.casco, simetrico([[0.03, 0.12], [0.5, 0.08], [0.5, 0.03], [0.03, 0.0]]), 0.012, 0.01);
    for (const s of [1, -1]) {
      const v = placa(g, m.bando, [[0, -0.22], [0, -0.32], [0.14, -0.34], [0.14, -0.3]], 0.01, 0);
      v.rotation.y = s * -Math.PI / 3.2;
    }
    torre(g, m.oscuro, 0.012, 0.012, 0.01, 0, -0.29, 0, 6);
    return g;
  },
  shahed: (m) => {
    const g = new THREE.Group();
    tubo(g, m.gris, 0.035, 0.04, 0.6, 0, 0.04, 0.01, 8);
    tubo(g, m.bando, 0.0, 0.035, 0.12, 0, 0.4, 0.01, 8);
    placa(g, m.gris, simetrico([[0.03, 0.18], [0.44, -0.3], [0.44, -0.38], [0.03, -0.26]]), 0.014, 0.0);
    for (const s of [1, -1]) {
      const d = placa(g, m.oscuro, [[0, -0.24], [0, -0.38], [0.1, -0.38]], 0.008, 0);
      d.rotation.y = -Math.PI / 2;
      d.position.x = s * 0.43;
    }
    torre(g, m.oscuro, 0.02, 0.02, 0.06, 0, -0.27, 0.0, 6).rotation.set(0, 0, 0);
    return g;
  },
  dron: (m) => {
    const g = new THREE.Group();
    caja(g, m.casco, 0.2, 0.26, 0.08, 0, 0, 0);
    caja(g, m.bando, 0.12, 0.08, 0.03, 0, 0.06, 0.05);
    for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      // Brazo del centro al rotor: largo a lo largo de su eje y girado hacia la diagonal (x, y).
      const brazo = caja(g, m.oscuro, 0.04, 0.38, 0.025, x * 0.135, y * 0.135, 0.02);
      brazo.rotation.z = Math.atan2(-x, y);
      torre(g, m.oscuro, 0.03, 0.03, 0.05, x * 0.27, y * 0.27, 0.04, 8);
      torre(g, m.cristal, 0.15, 0.15, 0.006, x * 0.27, y * 0.27, 0.07, 16);
    }
    return g;
  },
  misil: (m) => {
    const g = new THREE.Group();
    tubo(g, m.casco, 0.045, 0.045, 0.72, 0, -0.06, 0, 10);
    tubo(g, m.bando, 0.0, 0.045, 0.2, 0, 0.4, 0, 10);
    tubo(g, m.bando, 0.046, 0.046, 0.04, 0, -0.1, 0, 10);
    for (let k = 0; k < 4; k++) {
      const a = placa(g, m.gris, [[0, -0.28], [0, -0.42], [0.12, -0.44], [0.12, -0.38]], 0.008, 0);
      a.rotation.y = (k * Math.PI) / 2;
    }
    // Estela de fuego.
    tubo(g, mat('#FFB347', {emissive: '#FF7A1A', emissiveIntensity: 1.2}), 0.035, 0.0, 0.16, 0, -0.5, 0, 8);
    return g;
  },
  helicoptero: (m) => {
    const g = new THREE.Group();
    const cuerpo = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), m.bando);
    cuerpo.scale.set(1, 1.8, 1);
    cuerpo.position.set(0, 0.12, 0);
    g.add(cuerpo);
    tubo(g, m.bando, 0.03, 0.015, 0.46, 0, -0.26, 0.03, 6);
    caja(g, m.oscuro, 0.012, 0.08, 0.1, 0.0, -0.46, 0.07);
    torre(g, m.oscuro, 0.015, 0.015, 0.06, 0, 0.12, 0.11, 6);
    torre(g, m.cristal, 0.42, 0.42, 0.004, 0, 0.12, 0.14, 24);
    caja(g, m.oscuro, 0.012, 0.36, 0.012, 0.1, 0.12, -0.11);
    caja(g, m.oscuro, 0.012, 0.36, 0.012, -0.1, 0.12, -0.11);
    return g;
  },
  enjambre: (m) => {
    const g = new THREE.Group();
    for (const [x, y] of [[0, 0.3], [-0.3, 0.05], [0.3, 0.05], [-0.15, -0.25], [0.15, -0.25]]) {
      const d = CONSTRUCTORES.shahed(m);
      d.scale.setScalar(0.42);
      d.position.set(x, y, (x * 7 + y * 3) % 0.08);
      g.add(d);
    }
    return g;
  },
};

// Cada pieza (salvo fichas y peanas, que llevan su cara) se construye una vez por país o color (plantilla), se funde por
// material con su detalle lejano (src/optimizar3d.ts) y las copias la clonan: comparten geometrías, materiales y
// texturas, sin duplicar ningún búfer. La capa solo da materiales propios a una copia cuando la funde (ver
// Capa3d.privatizar). Con ?r3d=0 en la dirección, como antes: sin plantilla ni fusión (para medir el antes y el después).
const plantillas = new Map<string, THREE.Group>();
/** Copia de la plantilla: geometrías y materiales compartidos (sin optimización, materiales propios como antes). */
const clonar = (g: THREE.Group) => {
  const c = g.clone(true);
  if (!OPTIMIZAR_3D) {
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.material) m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone();
    });
  }
  return c;
};
/**
 * Escala real (src/escala-real.ts, docs/ESCALA-REAL.md): mide la pieza recién hecha contra su ficha y, si su ancho o su
 * alto comparables se apartan más de un 2 %, la mete en un grupo con la corrección por eje. El userData sigue en la raíz.
 */
const corregirAFicha = (clave: string, g: THREE.Group): THREE.Group => {
  const a = ajustarAFicha(clave, g);
  if (!a || a.eje.every((x) => x === 1)) return g;
  const interior = new THREE.Group();
  interior.scale.set(...a.eje);
  for (const h of [...g.children]) interior.add(h);
  g.add(interior);
  return g;
};
const plantilla = (k: string, crear: () => THREE.Group) => {
  let g = plantillas.get(k);
  if (!g) {
    g = crear();
    // Unidades de tierra: ruedas y orugas que giran (src/ruedas3d.ts), reconocidas antes de fundir por material.
    const tierra = claseMovimiento(k.split('|')[0])?.tipo === 'tierra';
    if (tierra) prepararRodaje(g);
    if (OPTIMIZAR_3D) optimizarPieza(g);
    // Y los ejes iguales, en una malla instanciada por material (una llamada de dibujo para todos).
    if (tierra && OPTIMIZAR_3D) agruparEjes(g);
    // Escala real: se mide la pieza ya fundida, tal como la dibuja la capa (docs/ESCALA-REAL.md).
    g = corregirAFicha(k.split('|')[0], g);
    plantillas.set(k, g);
  }
  // El userData de la raíz va aparte: clone() lo pasaría por JSON (los Vector3 de boca y dirección del lanzador
  // saldrían planos y las partes citadas, la torre de Starship y sus palillos, se serializarían enteras). Se copia por
  // referencia y lo que apunta a partes de la plantilla pasa a apuntar a las de la copia (mismo orden de recorrido).
  const u = g.userData;
  g.userData = {};
  const c = clonar(g);
  g.userData = u;
  const citadas = partesCitadas(u);
  if (!citadas.size) c.userData = {...u};
  else {
    const a: THREE.Object3D[] = [], b: THREE.Object3D[] = [];
    g.traverse((x) => a.push(x));
    c.traverse((x) => b.push(x));
    const par = new Map(a.map((x, i) => [x, b[i]]));
    const de = (x: unknown) => ((x as THREE.Object3D)?.isObject3D ? par.get(x as THREE.Object3D) ?? x : x);
    c.userData = Object.fromEntries(Object.entries(u).map(([k2, v]) => [k2, Array.isArray(v) ? v.map(de) : de(v)]));
  }
  return c;
};
// Las unidades usan los modelos con proporciones reales (src/modelos-reales.ts); las fichas y peanas, los de arriba.
for (const [nombre, f] of Object.entries(REALES)) {
  CONSTRUCTORES[nombre] = (m, d) => {
    const bando = d?.color ?? '#C74227';
    // Las militares pasan por el catálogo: así llevan el acabado PBR (src/acabado-pbr.ts) como el arsenal por país.
    const pz = piezaPorClave(nombre);
    const hacer = () => (pz?.familia === 'militar' ? pz.crear(undefined, bando) : f({bando}));
    return OPTIMIZAR_3D ? plantilla(`${nombre}|${bando}`, hacer) : hacer();
  };
}
// Piezas nuevas (src/modelos-nuevos.ts): Starship, Super Heavy, torre, lanzador y radar de la Cúpula de Hierro, Tamir.
for (const [nombre, f] of Object.entries(NUEVOS)) {
  const hacer = () => (piezaPorClave(nombre)?.familia === 'militar' ? piezaPorClave(nombre)!.crear() : f());
  CONSTRUCTORES[nombre] = () => (OPTIMIZAR_3D ? plantilla(nombre, hacer) : hacer());
}
// Todo el catálogo 3D (src/catalogo3d.ts): arsenal por país (con la pintura de d.pais), monumentos y piezas civiles.
for (const p of catalogo3d()) {
  if (CONSTRUCTORES[p.clave]) continue;
  // Las piezas de época se tiñen con el color del bando: una plantilla por color.
  CONSTRUCTORES[p.clave] = (_m, d) => plantilla(`${p.clave}|${p.pintura ? (d?.pais ?? '') : ''}${p.bando ? `|${d?.color ?? ''}` : ''}`,
    () => p.crear(d?.pais || undefined, p.bando ? d?.color : undefined));
}
const enjambre = (bando: string) => {
  const g = new THREE.Group();
  for (const [x, y] of [[0, 0.3], [-0.3, 0.05], [0.3, 0.05], [-0.15, -0.25], [0.15, -0.25]]) {
    const s = REALES.shahed({bando});
    s.scale.setScalar(0.42);
    s.position.set(x, y, (x * 7 + y * 3) % 0.08);
    g.add(s);
  }
  return g;
};
CONSTRUCTORES.enjambre = (_m, d) => {
  const bando = d?.color ?? '#C74227';
  return OPTIMIZAR_3D ? plantilla(`enjambre|${bando}`, () => enjambre(bando)) : enjambre(bando);
};

/** Pone una pieza (de crearPieza o de la capa) en su detalle lejano o en el completo; sin detalle lejano, no hace nada. */
export const fijarDetalle = fijarDetalleLod;

/**
 * Pieza 3D suelta por nombre (clave, nombre o sinónimo del catálogo), con la pintura de `pais` y el color del bando:
 * para usarla fuera de esta capa (el proyectil de un ataque, src/capa-ataques.ts). Null si no existe.
 */
export const crearPieza = (nombre: string, pais?: string, color = '#C74227'): THREE.Group | null => {
  const c = modeloPara(nombre);
  if (!c || c === 'ficha' || c === 'peana' || !CONSTRUCTORES[c]) return null;
  return CONSTRUCTORES[c](null as unknown as Mats, {modelo: c, en: [0, 0], rumbo: 0, color, op: 1, tam: 1, ...(pais ? {pais} : {})});
};

/**
 * Pieza para un primer plano (src/plano-detalle.ts): la misma construcción que crearPieza pero sin plantilla ni fusión por
 * material (optimizarPieza), en su detalle completo. Cada parte conserva su malla: el holograma y los rayos X la miden.
 */
export const crearPiezaDetalle = (nombre: string, pais?: string, color = '#C74227'): THREE.Group | null => {
  const c = modeloPara(nombre);
  if (!c || c === 'ficha' || c === 'peana' || !CONSTRUCTORES[c]) return null;
  let g: THREE.Group;
  if (REALES[c]) g = REALES[c]({bando: color});
  else if (NUEVOS[c]) g = NUEVOS[c]();
  else {
    const pz = catalogo3d().find((x) => x.clave === c);
    g = pz ? pz.crear(pais || undefined, color) : crearPieza(c, pais, color)!;
  }
  fijarDetalleLod(g, false);
  return g;
};

// Azimut del sol, fijo en el mundo (135°: sureste; src/estelas.ts). La sombra de las fichas cae al lado contrario
// (noroeste): con la cámara mirando al norte queda a la izquierda y algo por detrás de la ficha, medio tapada por ella,
// como en f_0118, f_0133 y f_0143. Si cayera hacia la cámara se leería como una segunda ficha oscura delante de cada una.
// Las unidades 3D usan el mismo sol: su sombra es la silueta proyectada (estelas.ts) y su luz viene del mismo lado.
/** Centro de la sombra respecto al pie de la ficha, en altos de ficha (≈0,6 anchos: f_0156, f_0050). */
const SOMBRA_DESPLAZAMIENTO = 0.55;

/**
 * Alto mínimo de una ficha o peana (px en el encuadre de referencia de 540 de alto, tam 1): lo menor medido en los
 * planos generales de la referencia (12–15 px). Por debajo de zoom ~5,3 la escala de mundo bajaría de ahí.
 */
const FICHA_MIN_PX = 12;
/** Techo: de cerca (z 10) la escala de mundo daba 226 px, un hexágono 3D enorme tapando la ciudad (20-10). */
const FICHA_MAX_PX = 72;
/** Alto en pantalla (px a 540 de referencia) de una ficha de tam 1 al zoom dado: escala de mundo entre suelo y techo. */
const fichaPx = (z: number) => Math.min(FICHA_MAX_PX, Math.max(FICHA_MIN_PX, 51 * Math.pow(1.86, z - 7.6)));

/** A qué altura vuela cada modelo (en largos del modelo); los que van por tierra o mar, en 0. */
const ALTURA: Record<string, number> = {ficha: 0, peana: 0, avion: 0.75, 'dron-ala': 0.6, shahed: 0.5, enjambre: 0.5, dron: 0.45, misil: 0.55, helicoptero: 0.4};
/** Altura de vuelo de un modelo: la de arriba o la de su pieza del catálogo (aviones, misiles, satélites…). */
/** Qué movimiento con vida lleva una pieza: polvo en tierra (carros, blindados, lanzadores), condensación en aviones. */
const claseMovimiento = (modelo: string): {tipo: 'tierra' | 'aire'; orugas?: boolean; motores?: 1 | 2} | null => {
  if (esNaval(modelo)) return null;
  const pz = piezaPorClave(modelo);
  const tipo = pz?.tipo;
  if (modelo === 'tanque' || modelo === 'tanque-sep' || tipo === 'blindado' || tipo === 'lanzador') {
    // Ruedas (8×8, camiones lanzadores): sin bandas de rodadura de oruga.
    const ruedas = /\b\d+\s?[x×]\s?\d+\b|btr|stryker|boxer|centauro|c[eé]sar|rueda|camión|camion|tel\b/i.test(`${pz?.nombre ?? ''} ${modelo}`) || tipo === 'lanzador';
    return {tipo: 'tierra', orugas: !ruedas};
  }
  if (modelo === 'avion' || tipo === 'avion') {
    const mono = /f-35|f-16|gripen|jas|j-35|j-10|f-22|su-57|mirage/i.test(`${pz?.nombre ?? ''} ${modelo}`) && !/f-22|su-57/i.test(modelo);
    return {tipo: 'aire', motores: mono ? 1 : 2};
  }
  return null;
};

const alturaDe = (modelo: string) => ALTURA[modelo] ?? piezaPorClave(modelo)?.altura ?? 0;

// ── Modelos externos (.glb) ─────────────────────────────────────────────────────────

const externos = new Map<string, THREE.Group>();
let cargaExternos: Promise<void> | null = null;
/** Carga los .glb de public/modelos/lista.json, si hay: {"tanque": {"archivo": "tanque.glb", "giro": 0}}. */
export const precargarModelos = () => {
  cargaExternos ??= (async () => {
    await precargarEstaciones();
    try {
      const base = new URL('modelos/', document.baseURI).href;
      const r = await fetch(base + 'lista.json');
      if (!r.ok) return;
      const lista = (await r.json()) as Record<string, {archivo: string; giro?: number}>;
      const loader = new GLTFLoader();
      await Promise.all(Object.entries(lista).map(async ([nombre, d]) => {
        try {
          const gltf = await loader.loadAsync(base + d.archivo);
          const g = new THREE.Group();
          const m = gltf.scene;
          m.rotation.x = Math.PI / 2; // glTF tiene y arriba; aquí z es arriba
          m.rotation.y = ((d.giro ?? 0) * Math.PI) / 180;
          g.add(m);
          g.updateMatrixWorld(true);
          const caja3 = new THREE.Box3().setFromObject(g);
          const tam = caja3.getSize(new THREE.Vector3());
          const c = caja3.getCenter(new THREE.Vector3());
          const k = 1 / Math.max(tam.x, tam.y, 1e-6);
          m.position.set(-c.x, -c.y, -caja3.min.z);
          const envoltura = new THREE.Group();
          g.scale.setScalar(k);
          envoltura.add(g);
          externos.set(limpiar(nombre), envoltura);
        } catch (e) {
          console.warn('[modelos3d] no pude cargar', d.archivo, e);
        }
      }));
    } catch {
      /* sin lista: solo modelos propios */
    }
  })();
  return cargaExternos;
};

// ── Capa de MapLibre ────────────────────────────────────────────────────────────────

/**
 * Mancha de contacto de un casco: elipse difusa (manga ×1,4, eslora ×1,04), negra al 0,2 en el centro. Más ancha y
 * oscura (manga ×2,6, 0,35) sobresalía casi una manga por cada lado y, sumada a la sombra proyectada, la doblaba.
 */
let texContacto: THREE.CanvasTexture | null = null;
export const crearContacto = (manga: number) => {
  if (!texContacto) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const c = cv.getContext('2d')!;
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.7)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    texContacto = new THREE.CanvasTexture(cv);
  }
  const mat = new THREE.MeshBasicMaterial({map: texContacto, transparent: true, opacity: 0.2, depthWrite: false, color: '#0B1418'});
  const o = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.08, manga * 2 * 1.4), 1.04), mat);
  o.position.z = 0.001;
  o.renderOrder = -3;
  o.frustumCulled = false;
  return o;
};

/**
 * Marca del bando bajo un buque militar: elipse plana de su color, ceñida al casco (1,4 mangas a cada lado), con relleno
 * al 0,15 y un filo fino y nítido (geometría, no textura: la textura de 64×256 estirada salía difusa, con aspecto de
 * videojuego). Los mercantes no la llevan: son neutros (un petrolero con anillo rojo parecía un enemigo).
 */
const MERCANTES_3D = new Set(['petrolero', 'portacontenedores', 'granelero']);
const NAVALES_3D = new Set([...MERCANTES_3D, 'portaaviones', 'destructor', 'barco', 'submarino']);
/** Buques (genéricos o del catálogo: destructores, portaaviones y submarinos por país, metaneros, plataformas…). */
const esNaval = (modelo: string) => NAVALES_3D.has(modelo) || Boolean(piezaPorClave(modelo)?.naval);
/** Lo que no lleva la marca del bando bajo el casco: mercantes y piezas civiles. */
const esNeutral = (modelo: string) => MERCANTES_3D.has(modelo) || piezaPorClave(modelo)?.familia === 'civil';
const crearMarca = (manga: number, color: string) => {
  const a = Math.max(0.05, manga * 1.4);
  const b = 0.55;
  const elipse = (rx: number, ry: number) => {
    const sh = new THREE.Shape();
    sh.absellipse(0, 0, rx, ry, 0, Math.PI * 2, false, 0);
    return sh;
  };
  const g = new THREE.Group();
  const relleno = new THREE.MeshBasicMaterial({color, transparent: true, opacity: 0.15, depthWrite: false});
  const filo = new THREE.MeshBasicMaterial({color, transparent: true, opacity: 0.55, depthWrite: false});
  relleno.userData.propio = true;
  filo.userData.propio = true;
  const grosor = 0.012;
  const anillo = elipse(a, b);
  anillo.holes.push(new THREE.Path().absellipse(0, 0, a - grosor, b - grosor, 0, Math.PI * 2, true, 0) as unknown as THREE.Path);
  const mr = new THREE.Mesh(new THREE.ShapeGeometry(elipse(a, b), 48), relleno);
  const mf = new THREE.Mesh(new THREE.ShapeGeometry(anillo, 48), filo);
  for (const o of [mr, mf]) {
    o.renderOrder = -4;
    o.frustumCulled = false;
    g.add(o);
  }
  g.position.z = 0.0005;
  return g;
};

/**
 * Anillo de selección de juego (estilo videojuego, H fase 2) bajo las unidades de tierra de un bando: círculo de su
 * color con filo luminoso y halo tenue, como la selección de un RTS. Va en todas las unidades militares de superficie
 * no navales (los buques ya llevan su marca); la capa lo enciende solo con el acabado 'videojuego'. Materiales propios.
 */
export const RADIO_ANILLO_JUEGO = 0.62;
const crearAnilloJuego = (color: string) => {
  const g = new THREE.Group();
  const r = RADIO_ANILLO_JUEGO;
  // Sin prueba de profundidad (H fase 2): a ras de suelo, el relieve ×2 tapaba a veces su arco trasero. Se pinta antes
  // que la pieza (renderOrder −4), así que la pieza, que sí escribe profundidad, sigue quedando por encima.
  const halo = new THREE.MeshBasicMaterial({color, transparent: true, opacity: 0.18, depthWrite: false, depthTest: false});
  const filo = new THREE.MeshBasicMaterial({color: new THREE.Color(color).lerp(new THREE.Color('#FFFFFF'), 0.35),
    transparent: true, opacity: 0.9, depthWrite: false, depthTest: false});
  halo.userData.propio = true;
  filo.userData.propio = true;
  const mh = new THREE.Mesh(new THREE.RingGeometry(r * 0.78, r * 1.08, 64), halo);
  const mf = new THREE.Mesh(new THREE.RingGeometry(r * 0.94, r, 64), filo);
  for (const o of [mh, mf]) {
    o.renderOrder = -4;
    o.frustumCulled = false;
    g.add(o);
  }
  // Barra de vida de juego (H fase 2, quinta tanda): placa oscura y relleno verde de cinco segmentos, de pie en el
  // borde sur del anillo. Va en un pivote que la capa contragira con la unidad: queda siempre de cara a la cámara de
  // estrategia (que mira desde el sur) aunque la unidad gire. Materiales propios, como el anillo.
  const pivote = new THREE.Group();
  const placa = new THREE.MeshBasicMaterial({color: '#0B1410', transparent: true, opacity: 0.75, depthWrite: false, depthTest: false});
  const vida = new THREE.MeshBasicMaterial({color: '#58F27A', transparent: true, opacity: 0.95, depthWrite: false, depthTest: false});
  placa.userData.propio = true;
  vida.userData.propio = true;
  const barra = new THREE.Group();
  const fondo = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.3, r * 0.2), placa);
  fondo.renderOrder = 5;
  barra.add(fondo);
  for (let k = 0; k < 5; k++) {
    const seg = new THREE.Mesh(new THREE.PlaneGeometry(r * 0.22, r * 0.12), vida);
    seg.position.set(-r * 0.52 + k * r * 0.26, 0, 0.0001);
    seg.renderOrder = 6;
    barra.add(seg);
  }
  barra.rotation.x = Math.PI / 2;
  barra.position.set(0, -r * 1.25, r * 0.9);
  for (const o of barra.children) o.frustumCulled = false;
  pivote.add(barra);
  g.add(pivote);
  g.position.z = 0.0006;
  g.visible = false;
  return g;
};

/** Pulso del anillo de selección de juego: 0..1 con un latido de ~1,4 s (escala y brillo del halo). */
export const pulsoAnilloJuego = (t: number) => 0.5 + 0.5 * Math.sin(t * Math.PI * 1.4);

/**
 * Luz de las unidades 3D (la usan el mapa y la hoja de catálogo de scripts/catalogo-3d): luz de estudio de tres puntos
 * sobre el sol fijo que proyecta las sombras. Clave cálida desde el sol, relleno frío y suave del lado contrario (las
 * caras en sombra se siguen leyendo, azuladas como bajo cielo abierto) y un contraluz rasante que despega el perfil de
 * la pieza del mapa. Con `renderer`, además, el reflejo de un estudio (RoomEnvironment prefiltrado) para que la pintura
 * satinada, los cristales y los metales brillen en los cantos, y tone mapping neutro (sin el virado al amarillo de ACES).
 * En el mapa el entorno se crea en el primer render (ver Capa3d.render), no aquí: onAdd corre dentro del ciclo de
 * MapLibre y la generación del PMREM cambia el estado del contexto.
 */
export const iluminar = (escena: THREE.Scene, renderer?: THREE.WebGLRenderer, aspecto: Aspecto3d = 'estudio') => {
  const hemi = new THREE.HemisphereLight('#E9F1FF', '#9A8F82', 0.85);
  hemi.name = 'luz-cielo';
  const sol = new THREE.DirectionalLight('#FFF1DC', 2.6);
  sol.name = 'luz-sol';
  sol.position.copy(POS_SOL); // ejes del mundo: x este, y norte, z arriba
  const relleno = new THREE.DirectionalLight('#BFD4F2', 0.75);
  relleno.name = 'luz-relleno';
  relleno.position.set(-POS_SOL.x, -POS_SOL.y, 0.7);
  const contra = new THREE.DirectionalLight('#F4F8FF', 1.35);
  contra.name = 'luz-contra';
  contra.position.set(-POS_SOL.y, POS_SOL.x, 0.35);
  escena.add(hemi, sol, sol.target, relleno, relleno.target, contra, contra.target);
  aplicarAspecto3d(escena, aspecto, renderer);
  if (renderer) ponerEntorno(escena, renderer);
};

/**
 * Acabado de las piezas 3D: 'estudio' (maqueta de atlas, el de siempre) o 'videojuego' (estrategia en tiempo real:
 * sol cálido y duro, relleno frío bajo, contraluz fuerte que recorta la silueta, reflejos más vivos y curva ACES con
 * más exposición: colores saturados y contraste de juego). Solo cambia luces, entorno y tonos de la escena; los
 * materiales compartidos entre piezas no se tocan (otra escena con el acabado de estudio los vería cambiados).
 */
export type Aspecto3d = 'estudio' | 'videojuego';
export const ACABADOS_3D: Record<Aspecto3d, {cielo: [string, string, number]; sol: [string, number]; relleno: [string, number];
  contra: [string, number]; entorno: number; tonos: THREE.ToneMapping; exposicion: number}> = {
  estudio: {cielo: ['#E9F1FF', '#9A8F82', 0.85], sol: ['#FFF1DC', 2.6], relleno: ['#BFD4F2', 0.75], contra: ['#F4F8FF', 1.35],
    entorno: 0.45, tonos: THREE.NeutralToneMapping, exposicion: 0.92},
  videojuego: {cielo: ['#CFE4FF', '#5E6B3A', 0.55], sol: ['#FFD9A0', 2.9], relleno: ['#7FA6E0', 0.5], contra: ['#E8F6FF', 1.7],
    // Exposición 1,18 → 0,95 y sol 3,6 → 2,9 (24-10): los carros salían lavados en blanco, sin su camuflaje.
    entorno: 0.55, tonos: THREE.ACESFilmicToneMapping, exposicion: 0.95},
};

/** Pone en la escena el acabado pedido (las luces deben venir de iluminar). Devuelve true si cambió algo. */
export const aplicarAspecto3d = (escena: THREE.Scene, aspecto: Aspecto3d, renderer?: THREE.WebGLRenderer) => {
  if (escena.userData.aspecto3d === aspecto) return false;
  const a = ACABADOS_3D[aspecto];
  escena.userData.aspecto3d = aspecto;
  const hemi = escena.getObjectByName('luz-cielo') as THREE.HemisphereLight | undefined;
  if (hemi) {
    hemi.color.set(a.cielo[0]);
    hemi.groundColor.set(a.cielo[1]);
    hemi.intensity = a.cielo[2];
  }
  for (const [nombre, [color, intensidad]] of [['luz-sol', a.sol], ['luz-relleno', a.relleno], ['luz-contra', a.contra]] as const) {
    const l = escena.getObjectByName(nombre) as THREE.DirectionalLight | undefined;
    if (l) {
      l.color.set(color);
      l.intensity = intensidad;
    }
  }
  if (escena.environment) escena.environmentIntensity = a.entorno;
  if (renderer && escena.environment) {
    renderer.toneMapping = a.tonos;
    renderer.toneMappingExposure = a.exposicion;
  }
  return true;
};

const entornos = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
/** Reflejo de estudio (uno por renderer) y tone mapping. Llamar con el contexto en manos de Three.js. */
export const ponerEntorno = (escena: THREE.Scene, renderer: THREE.WebGLRenderer) => {
  let t = entornos.get(renderer);
  if (!t) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    t = pmrem.fromScene(new RoomEnvironment(), 0.04, 0.1, 100, {size: 64}).texture;
    pmrem.dispose();
    entornos.set(renderer, t);
  }
  const a = ACABADOS_3D[(escena.userData.aspecto3d as Aspecto3d) ?? 'estudio'];
  escena.environment = t;
  escena.environmentIntensity = a.entorno;
  renderer.toneMapping = a.tonos;
  renderer.toneMappingExposure = a.exposicion;
};

/**
 * Lo que no es una pieza sombreada (caras de ficha, sombras, marcas, luces de posición) queda fuera del tone mapping:
 * conserva los colores calibrados contra la referencia.
 */
export const fueraDeTonos = (o: THREE.Object3D) => o.traverse((x) => {
  const mm = (x as THREE.Mesh).material;
  if (mm) for (const m of Array.isArray(mm) ? mm : [mm]) if (!(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) m.toneMapped = false;
});

/** Clase de pieza con materiales de juego (H fase 2, séptima tanda): carros, aviones y buques; el resto, null. */
export const claseJuego = (modelo: string): ClaseJuego => {
  if (modelo === 'ficha' || modelo === 'peana') return null;
  if (esNaval(modelo)) return 'buque';
  const c = claseMovimiento(modelo);
  const tipo = piezaPorClave(modelo)?.tipo;
  // Mercantes del catálogo (petroleros, metaneros…) aunque no lleven la marca naval.
  if (tipo === 'mercante') return 'buque';
  if (c?.tipo === 'aire') return 'avion';
  // Drones (genéricos, de ala, Shahed, enjambre) y helicópteros: mismos clones cel y contorno (novena tanda).
  if (/^(dron|dron-ala|shahed|enjambre)$/.test(modelo) || tipo === 'dron') return 'dron';
  if (modelo === 'helicoptero' || tipo === 'helicoptero') return 'helicoptero';
  // Sobre ruedas: lanzadores (camiones TEL) y blindados de ruedas (8×8); con orugas, carro.
  if (c?.tipo === 'tierra') return c.orugas ? 'carro' : 'ruedas';
  return null;
};

/**
 * Clon de juego de un material de pieza: la luz directa difusa pasa por bandas suaves (src/videojuego.ts, escalonCel;
 * CEL_PASOS bandas por unidad de luminancia, fundido CEL_BLANDO). El reflejo, el entorno y la luz del cielo no se tocan.
 * Siempre un clon: el material de partida (compartido entre copias y escenas) queda intacto (regla 22).
 */
const materialCel = (x: THREE.Material, clase: ClaseJuego = null, escala = 1, altura?: THREE.Vector2) => {
  const n = x.clone();
  n.userData = {...x.userData, juego: true};
  const tex = clase ? texturaClase(clase) : null;
  n.onBeforeCompile = (sh) => {
    if (tex) {
      // Texturas de juego (tanda PBR): triplanar en coordenadas de la malla (sin UV), rugosidad, suciedad y bordes gastados.
      sh.uniforms.mapaJuego = {value: tex};
      sh.uniforms.escalaJuego = {value: escala};
      sh.uniforms.mediaJuego = {value: tex.userData.media};
      // Cota de la pieza (mínimo, 1/alto) para la suciedad por altura real (tanda final).
      sh.uniforms.alturaJuego = {value: altura ?? new THREE.Vector2(0, 1)};
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float bordeJuego;\nattribute vec3 posJuego;\nattribute vec3 norJuego;\nvarying vec3 vPosJ;\nvarying vec3 vNorJ;\nvarying float vBordeJ;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPosJ = posJuego; vNorJ = norJuego; vBordeJ = bordeJuego;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D mapaJuego;\nuniform float escalaJuego;\nuniform vec4 mediaJuego;\nuniform vec2 alturaJuego;\nvarying vec3 vPosJ;\nvarying vec3 vNorJ;\nvarying float vBordeJ;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        vec3 nJ = normalize(vNorJ);
        vec3 bJ = pow(abs(nJ), vec3(4.0)); bJ /= (bJ.x + bJ.y + bJ.z + 1e-5);
        vec3 pJ = vPosJ * escalaJuego;
        vec4 tJ = texture2D(mapaJuego, pJ.yz) * bJ.x + texture2D(mapaJuego, pJ.xz) * bJ.y + texture2D(mapaJuego, pJ.xy) * bJ.z;
        // Nitidez por tamaño en pantalla (tanda PBR 2): 1/fwidth = píxeles por mosaico; en piezas pequeñas el detalle
        // se funde a su media (sin manchas de camuflaje ni relieve que parpadee). Igual que nitidezJuego (videojuego.ts).
        float pxJ = 1.0 / max(length(fwidth(pJ)), 1e-6);
        float nitJ = smoothstep(${NITIDEZ_JUEGO.desde.toFixed(1)}, ${NITIDEZ_JUEGO.hasta.toFixed(1)}, pxJ);
        tJ = mix(mediaJuego, tJ, nitJ);
        // Relieve (abolladuras y remaches, canal A): gradiente de pantalla de la altura, como el bump de three.js.
        {
          vec2 dHJ = vec2(dFdx(tJ.a), dFdy(tJ.a)) * ${RELIEVE_JUEGO.toFixed(2)} * nitJ;
          vec3 sxJ = dFdx(-vViewPosition), syJ = dFdy(-vViewPosition);
          vec3 r1J = cross(syJ, normal), r2J = cross(normal, sxJ);
          float detJ = dot(sxJ, r1J) * faceDirection;
          vec3 grJ = sign(detJ) * (dHJ.x * r1J + dHJ.y * r2J);
          vec3 nnJ = abs(detJ) * normal - grJ;
          if (dot(nnJ, nnJ) > 1e-12) normal = normalize(nnJ);
        }
        roughnessFactor = clamp(roughnessFactor * mix(0.7, 1.3, tJ.r), 0.04, 1.0);
        // Caras que miran abajo (z arriba en la pieza; antes se leía y, que es el largo: ensuciaba la popa).
        float abajoJ = 0.55 + 0.45 * smoothstep(0.3, -0.7, nJ.z);
        // Suciedad por altura real en la pieza (tanda final): entera abajo, SUCIEDAD_ALTURA.arriba en lo alto (suciedadAltura).
        float hJ = clamp((vPosJ.z - alturaJuego.x) * alturaJuego.y, 0.0, 1.0);
        float altJ = mix(1.0, ${SUCIEDAD_ALTURA.arriba.toFixed(2)}, smoothstep(0.0, ${SUCIEDAD_ALTURA.hasta.toFixed(2)}, hJ));
        float sucJ = tJ.g * abajoJ * altJ;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.6, 0.53, 0.42), sucJ * 0.55);
        float gasJ = smoothstep(0.35, 0.75, vBordeJ * (0.6 + tJ.b * 0.8)) * mix(0.35, 1.0, nitJ);
        diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.45 + 0.06, vec3(1.0)), gasJ * 0.5);
        roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.75, gasJ);
      }`);
    }
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {
        float lJ = dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114));
        float fJ = lJ * ${CEL_PASOS.toFixed(1)};
        float qJ = (floor(fJ) + smoothstep(${(0.5 - CEL_BLANDO).toFixed(3)}, ${(0.5 + CEL_BLANDO).toFixed(3)}, fract(fJ))) / ${CEL_PASOS.toFixed(1)};
        reflectedLight.directDiffuse *= lJ > 1e-4 ? qJ / lJ : 0.0;
      }`);
  };
  n.customProgramCacheKey = () => (tex ? 'cel-juego-tex' : 'cel-juego');
  return n;
};

/**
 * Texturas de juego (tanda PBR): una DataTexture por clase, generada la primera vez (src/videojuego.ts, texturaJuego) y
 * compartida por todas las piezas de esa clase; marcada `propio` y fuera de los materiales (no la libera quien libere
 * una pieza). Coste: TEXTURA_JUEGO_N² × 4 bytes por clase (64 KB), como mucho seis.
 */
const TEXTURA_REPETICION = 3;
/** Fuerza del relieve de juego (abolladuras y remaches): escala del gradiente de altura, como bumpScale. */
const RELIEVE_JUEGO = 0.35;
const texturasJuego = new Map<Exclude<ClaseJuego, null>, THREE.DataTexture>();
const texturaClase = (clase: Exclude<ClaseJuego, null>) => {
  let t = texturasJuego.get(clase);
  if (t) return t;
  const datos = texturaJuego(clase), media = [0, 0, 0, 0];
  for (let k = 0; k < datos.length; k++) media[k & 3] += datos[k];
  t = new THREE.DataTexture(datos, TEXTURA_JUEGO_N, TEXTURA_JUEGO_N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace;
  // media: valor medio de cada canal (0..1), al que el shader funde el detalle en piezas pequeñas.
  t.userData = {propio: true, texturaJuego: clase, media: new THREE.Vector4(...media.map((m) => m / (255 * TEXTURA_JUEGO_N ** 2)))};
  t.needsUpdate = true;
  texturasJuego.set(clase, t);
  return t;
};

/**
 * Atributo `bordeJuego` de una geometría (0 en caras lisas, →1 en aristas vivas: cuánto se separa la normal dura de la
 * media). Se añade una vez; los materiales que no lo leen lo ignoran (no cambia posiciones, normales ni índices).
 */
const ponerBordes = (g: THREE.BufferGeometry) => {
  if (g.attributes.bordeJuego || !g.attributes.normal) return;
  const pos = g.attributes.position, nor = g.attributes.normal;
  const p = new Float32Array(pos.count * 3), n = new Float32Array(pos.count * 3);
  for (let v = 0; v < pos.count; v++) {
    p[v * 3] = pos.getX(v); p[v * 3 + 1] = pos.getY(v); p[v * 3 + 2] = pos.getZ(v);
    n[v * 3] = nor.getX(v); n[v * 3 + 1] = nor.getY(v); n[v * 3 + 2] = nor.getZ(v);
  }
  g.setAttribute('bordeJuego', new THREE.BufferAttribute(bordesJuego(p, n, pos.count), 1));
};

/**
 * Atributos `posJuego` y `norJuego` (tanda final): posición y normal de cada vértice en coordenadas de la pieza, para que
 * el triplanar tenga la misma escala en todas las mallas y la suciedad lea la altura real. Si la geometría ya los tiene
 * con otra matriz (compartida por mallas colocadas en sitios distintos), la malla pasa a una copia ligera que comparte
 * los demás atributos; los materiales que no los leen (estudio) los ignoran.
 */
const ponerPieza = (m: THREE.Mesh, mp: THREE.Matrix4) => {
  const clave = mp.elements.map((e) => e.toFixed(5)).join(',');
  let g = m.geometry;
  if (!g.attributes.position) return;
  if (g.userData.claveJuego === clave && g.attributes.posJuego) return;
  if (g.userData.claveJuego !== undefined) {
    const c = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(g.attributes)) if (k !== 'posJuego' && k !== 'norJuego') c.setAttribute(k, a);
    if (g.index) c.setIndex(g.index);
    for (const gr of g.groups) c.addGroup(gr.start, gr.count, gr.materialIndex);
    c.boundingBox = g.boundingBox;
    c.boundingSphere = g.boundingSphere;
    c.userData = {...g.userData};
    m.geometry = g = c;
  }
  const pos = g.attributes.position, n = pos.count;
  const p = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) { p[v * 3] = pos.getX(v); p[v * 3 + 1] = pos.getY(v); p[v * 3 + 2] = pos.getZ(v); }
  g.setAttribute('posJuego', new THREE.BufferAttribute(posicionesPieza(p, n, mp.elements), 3));
  const nor = g.attributes.normal;
  if (nor) {
    const nm = new THREE.Matrix3().getNormalMatrix(mp).elements, q = new Float32Array(n * 3);
    for (let v = 0; v < n; v++) {
      const x = nor.getX(v), y = nor.getY(v), z = nor.getZ(v);
      const a = nm[0] * x + nm[3] * y + nm[6] * z, b = nm[1] * x + nm[4] * y + nm[7] * z, d = nm[2] * x + nm[5] * y + nm[8] * z;
      const l = Math.hypot(a, b, d) || 1;
      q[v * 3] = a / l; q[v * 3 + 1] = b / l; q[v * 3 + 2] = d / l;
    }
    g.setAttribute('norJuego', new THREE.BufferAttribute(q, 3));
  }
  g.userData.claveJuego = clave;
};

/** Tope del grosor del contorno: fracción de la mayor medida de cada malla (prepararJuego). */
const CONTORNO_PARTE = 0.03;

/** Material del contorno de silueta invertida: caras traseras empujadas por la normal, color de tinta (propio). */
const materialContorno = (grosor: number) => {
  const m = new THREE.MeshBasicMaterial({color: CONTORNO_COLOR, side: THREE.BackSide, transparent: false});
  m.userData = {propio: true, contornoJuego: true};
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>\n  transformed += normalize(normalContorno) * ${grosor.toFixed(5)};`);
    // Tanda PBR 2: la tinta se aleja de la cámara 2× su grosor: sigue asomando en la silueta (sobre el fondo, lejos) pero
    // pierde la prueba de profundidad frente a la superficie de al lado (cubiertas: no tapa con manchas lo que rodea).
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>',
      `#include <project_vertex>\n  mvPosition.xyz += normalize(mvPosition.xyz) * ${(grosor * 2).toFixed(5)} * length(modelViewMatrix[0].xyz);\n  gl_Position = projectionMatrix * mvPosition;`);
    sh.vertexShader = 'attribute vec3 normalContorno;\n' + sh.vertexShader;
  };
  m.customProgramCacheKey = () => `contorno-juego-${grosor}`;
  return m;
};

/**
 * Geometría de la copia de contorno (décima tanda): comparte posiciones e índices con la malla, pero suma un atributo
 * propio `normalContorno` con las normales suavizadas (media de las normales de todos los vértices que caen en el mismo
 * punto). Empujar por la normal dura abre grietas en las aristas vivas (cada cara se separa por su lado); con la normal
 * media, las caras que comparten arista se desplazan juntas y la silueta queda cerrada. La geometría original no se toca.
 */
const geomContorno = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
const geometriaContorno = (g: THREE.BufferGeometry) => {
  let c = geomContorno.get(g);
  if (c) return c;
  const pos = g.attributes.position, nor = g.attributes.normal;
  c = new THREE.BufferGeometry();
  c.setAttribute('position', pos);
  if (g.index) c.setIndex(g.index);
  c.setAttribute('normal', nor);
  const p = new Float32Array(pos.count * 3), n = new Float32Array(pos.count * 3);
  for (let v = 0; v < pos.count; v++) {
    p[v * 3] = pos.getX(v); p[v * 3 + 1] = pos.getY(v); p[v * 3 + 2] = pos.getZ(v);
    n[v * 3] = nor.getX(v); n[v * 3 + 1] = nor.getY(v); n[v * 3 + 2] = nor.getZ(v);
  }
  c.setAttribute('normalContorno', new THREE.BufferAttribute(normalesSuavizadas(p, n, pos.count), 3));
  c.boundingSphere = g.boundingSphere;
  c.boundingBox = g.boundingBox;
  c.userData = {propio: true, contornoJuego: true};
  geomContorno.set(g, c);
  return c;
};

/** Materiales de juego de una instancia: originales, clones cel y contornos (se crean la primera vez que se piden). */
type Juego = {orig: Map<THREE.Mesh, THREE.Material | THREE.Material[]>; cel: Map<THREE.Mesh, THREE.Material | THREE.Material[]>;
  mapa: Map<THREE.Material, THREE.Material>; contornos: THREE.Mesh[]; tinta: THREE.MeshBasicMaterial; activo: boolean};

/**
 * Prepara los materiales de juego de una pieza: clona cada material opaco y no propio (los compartidos no se tocan) y
 * añade bajo cada malla una copia con el material de contorno (comparte posiciones, con normales suavizadas propias;
 * sin sombra propia). El grosor va
 * en unidades de la malla: las piezas están normalizadas a largo 1 (la capa escala la raíz), así que es una fracción del
 * largo (CONTORNO_GROSOR) salvo en mallas con escala propia, donde se compensa con su escala media.
 */
const prepararJuego = (modelo: THREE.Object3D, clase: ClaseJuego = null): Juego => {
  const orig = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const cel = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const mapa = new Map<THREE.Material, THREE.Material>();
  const contornos: THREE.Mesh[] = [];
  // Escala de la textura (tanda final): TEXTURA_REPETICION mosaicos por largo de pieza en coordenadas de la pieza (atributo
  // posJuego), igual para todas las mallas y materiales; antes la fijaba la escala de la primera malla de cada material.
  const mallas: THREE.Mesh[] = [];
  modelo.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.material) mallas.push(m);
  });
  modelo.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(modelo.matrixWorld).invert();
  // Cota de la pieza (para la suciedad por altura): caja de todas las mallas en coordenadas de la pieza.
  const cajaPieza = new THREE.Box3();
  for (const m of mallas) {
    m.geometry.boundingBox ?? m.geometry.computeBoundingBox();
    cajaPieza.union(m.geometry.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)));
  }
  const altura = cajaPieza.isEmpty() ? new THREE.Vector2(0, 1)
    : new THREE.Vector2(cajaPieza.min.z, 1 / Math.max(cajaPieza.max.z - cajaPieza.min.z, 1e-6)); // z arriba en la pieza
  const conv = (x: THREE.Material) => {
    if (x.userData.propio || x.transparent || !(x as THREE.MeshStandardMaterial).isMeshStandardMaterial) return x;
    let n = mapa.get(x);
    if (!n) mapa.set(x, (n = materialCel(x, clase, TEXTURA_REPETICION, altura)));
    return n;
  };
  const tintas = new Map<number, THREE.MeshBasicMaterial>();
  let tinta: THREE.MeshBasicMaterial | null = null;
  for (const m of mallas) {
    orig.set(m, m.material);
    if (clase) {
      if (!(m as THREE.InstancedMesh).isInstancedMesh) ponerBordes(m.geometry);
      ponerPieza(m, new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    }
    cel.set(m, Array.isArray(m.material) ? m.material.map(conv) : conv(m.material));
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    // Contorno solo en mallas opacas normales (no las instanciadas, ni cristales, estelas o marcas propias).
    if ((m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || m.userData.propio
      || mats.every((x) => x.transparent || x.userData.propio) || !m.geometry.attributes.normal) continue;
    const s = new THREE.Vector3();
    new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld).decompose(new THREE.Vector3(), new THREE.Quaternion(), s);
    const escala = (Math.abs(s.x) + Math.abs(s.y) + Math.abs(s.z)) / 3 || 1;
    // Tanda PBR 2: el grosor no pasa de una fracción (CONTORNO_PARTE) de la mayor medida de la propia malla: en piezas con
    // muchas partes pequeñas (cubiertas de buques: torres, mástiles, aviones a bordo) el contorno a grosor fijo tapaba la
    // cubierta con manchas de tinta y el buque salía como camuflaje.
    m.geometry.boundingBox ?? m.geometry.computeBoundingBox();
    const tam = m.geometry.boundingBox!.getSize(new THREE.Vector3());
    // Tanda final: la fracción se toma de la medida intermedia de la malla, no de la mayor: un casco largo y bajo (portaaviones)
    // tenía un tope de 3 % de su largo, más grueso que su propio costado, y la tinta asomaba como una mancha en ese lado.
    const medio = [tam.x, tam.y, tam.z].sort((a, b) => a - b)[1];
    const g = Math.round(Math.min(CONTORNO_GROSOR / escala, medio * CONTORNO_PARTE) * 1e5) / 1e5;
    let t = tintas.get(g);
    if (!t) tintas.set(g, (t = materialContorno(g)));
    tinta ??= t;
    const c = new THREE.Mesh(geometriaContorno(m.geometry), t);
    c.userData = {sinSombra: true, propio: true, contornoJuego: true};
    c.visible = false;
    c.renderOrder = m.renderOrder - 1;
    c.raycast = () => {};
    m.add(c);
    contornos.push(c);
  }
  return {orig, cel, mapa, contornos, tinta: tinta ?? materialContorno(CONTORNO_GROSOR), activo: false};
};

type Instancia = {raiz: THREE.Object3D; giro: THREE.Object3D; modelo: THREE.Object3D; mats: THREE.Material[]; sombra: THREE.Mesh;
  estela: THREE.Mesh | null; mov: Movimiento | null; contacto: THREE.Mesh | null; marca: THREE.Group | null;
  /** Anillo de selección del estilo videojuego (unidades de tierra de un bando; oculto con el acabado de estudio). */
  anillo: THREE.Group | null;
  /** Materiales de la pieza compartidos con las demás copias (hasta que se funde: ver privatizar). */
  compartidos: boolean;
  /** Mallas de cada nivel de detalle (vacías si la pieza no tiene detalle lejano) y el nivel puesto. */
  lod: {alto: THREE.Object3D[]; bajo: THREE.Object3D[]}; lejos: boolean | null;
  /** Materiales de juego (cel y contorno) de carros, aviones y buques con el estilo videojuego; null hasta pedirlos. */
  juego: Juego | null};

/**
 * Nivel de detalle por tamaño en pantalla, con histéresis: por debajo de LOD_LEJOS_PX píxeles (largo de la pieza en el
 * búfer de dibujo) pasa al detalle lejano y no vuelve al completo hasta superar LOD_CERCA_PX. A esos tamaños lo que
 * quita el detalle lejano (tornillería, remaches, la curvatura fina de ruedas y tubos) mide menos de 2 píxeles: el
 * cambio no se ve. Las piezas del mapa miden 50–200 px (a escala de país, siempre en el lejano); los primeros planos
 * del catálogo y de la misión, cientos: completo. La decisión solo cambia al cruzar el umbral contrario, así que dentro
 * de un plano no oscila; en el vídeo los fotogramas se pintan en orden (vista previa y render dan lo mismo) y la primera
 * vez se decide por el punto medio.
 */
const LOD_LEJOS_PX = 180;
const LOD_CERCA_PX = 230;

class Capa3d implements CustomLayerInterface {
  id = 'mm-3d';
  type = 'custom' as const;
  renderingMode = '3d' as const;
  private map!: MapLibre;
  private renderer!: THREE.WebGLRenderer;
  private camara = new THREE.Camera();
  /** Proyección × vista de MapLibre con el origen local de la capa (lo que antes iba entero en projectionMatrix). */
  private total = new THREE.Matrix4();
  private escena = new THREE.Scene();
  private cache = new Map<string, Instancia[]>(); // varias piezas iguales (un convoy) = varias instancias
  datos: Modelo3d[] = [];
  /** Tiempo del proyecto (s): anima las estelas de forma reproducible. */
  tiempo = 0;
  /** Acabado de las piezas (src/estilos.ts: 'videojuego' en el estilo del mismo nombre). */
  aspecto: Aspecto3d = 'estudio';

  private gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  private luces = false;
  /** Número de fotograma pintado y el último en que se usó cada clave de la caché (para soltar las que sobran). */
  private fotograma = 0;
  private usoClave = new Map<string, number>();

  onAdd(map: MapLibre, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    // La capa se vuelve a añadir tras cada cambio de estilo: el contexto WebGL es el mismo (el lienzo del mapa no
    // cambia), así que se reutiliza el renderer. Uno nuevo por recarga dejaba programas y búferes huérfanos en la GPU
    // (4 recargas: 12 programas creados y ninguno borrado).
    if (!this.renderer || this.gl !== gl) {
      this.renderer?.dispose();
      this.renderer = new THREE.WebGLRenderer({canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true});
      this.renderer.autoClear = false;
      this.gl = gl;
    }
    // Luz de atlas: el mismo sol fijo que proyecta las sombras (sureste, alto) y un relleno suave del cielo, para que
    // las caras en sombra sigan leyéndose (maqueta bajo luz de estudio, no contraluz). Una sola vez: la escena se
    // conserva entre recargas y cada onAdd sumaba otro juego de luces (las piezas salían cada vez más claras).
    if (!this.luces) {
      iluminar(this.escena, this.renderer);
      this.luces = true;
    }
  }

  onRemove() {
    for (const clave of [...this.cache.keys()]) this.soltar(clave);
    this.renderer?.renderLists.dispose();
  }

  /** Quita de la escena las piezas de una clave y libera en la GPU sus geometrías, materiales y texturas. */
  /** Marcadores planos de las piezas a escala real que a este zoom no llegan a unos píxeles (no se agranda la pieza). */
  private marcas: THREE.Mesh[] = [];
  private marca(c: MercatorCoordinate, o: MercatorCoordinate, mundo: number, color: string, op: number, n: number) {
    let m = this.marcas[n];
    if (!m) {
      const borde = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24), new THREE.MeshBasicMaterial({color: '#FFFFFF', transparent: true, depthTest: false}));
      const punto = new THREE.Mesh(new THREE.CircleGeometry(0.36, 24), new THREE.MeshBasicMaterial({color, transparent: true, depthTest: false}));
      punto.position.z = 0.01;
      borde.add(punto);
      borde.renderOrder = punto.renderOrder = 1e6;
      this.marcas[n] = m = borde;
      this.escena.add(m);
    }
    const punto = m.children[0] as THREE.Mesh;
    (punto.material as THREE.MeshBasicMaterial).color.set(color);
    (punto.material as THREE.MeshBasicMaterial).opacity = op;
    (m.material as THREE.MeshBasicMaterial).opacity = op;
    m.position.set(c.x - o.x, -(c.y - o.y), 0);
    m.scale.setScalar((MARCADOR_PX * 1.4) / mundo);
    m.visible = op > 0.01;
  }

  private soltar(clave: string) {
    for (const i of this.cache.get(clave) ?? []) {
      this.escena.remove(i.raiz);
      liberar(i.raiz);
    }
    this.cache.delete(clave);
    this.usoClave.delete(clave);
  }

  private instancia(d: Modelo3d, n: number): Instancia {
    const clave = claveDe(d);
    const lista = this.cache.get(clave) ?? [];
    this.cache.set(clave, lista);
    if (lista[n]) return lista[n];
    let i: Instancia;
    const m: Mats = {
      casco: mat('#EEF0F1'), gris: mat('#A7AEB5'), oscuro: mat('#3B3F44'), bando: mat(d.color),
      cristal: mat('#2A3440', {roughness: 0.25, metalness: 0.3, transparent: true, opacity: 0.55}),
    };
    const externo = externos.get(d.modelo);
    const modelo = externo ? externo.clone(true) : CONSTRUCTORES[d.modelo](m, d);
    const pieza = d.modelo === 'ficha' || d.modelo === 'peana';
    // Sombra de las fichas: hexágono duro y entero (aunque la ficha se vea de canto, f_0161), negro al 0,36 (oscurece
    // ×0,64; medido ×0,62–0,65), escribiendo profundidad para que dos solapadas no se sumen (ver render). Las unidades
    // llevan su silueta proyectada por el mismo sol: nítida y sutil, como una maqueta sobre el mapa.
    let sombra: THREE.Mesh;
    if (pieza) {
      sombra = new THREE.Mesh(new THREE.CircleGeometry(0.5, 6),
        new THREE.MeshBasicMaterial({color: '#000000', transparent: true, opacity: 0.36, depthWrite: true, depthFunc: THREE.LessDepth}));
      (sombra.material as THREE.Material).userData.propio = true;
    } else sombra = crearSombra();
    const giro = new THREE.Group();
    giro.add(modelo);
    // Buques: estela de espuma en el marco del casco (gira con él).
    const estela = !pieza && modelo.userData.naval && !externo ? crearEstela(modelo.userData) : null;
    if (estela) giro.add(estela);
    // Polvo y bandas de rodadura en tierra; estelas de condensación (y postquemador) en los aviones.
    const clase = pieza || externo ? null : claseMovimiento(d.modelo);
    const mov = clase ? crearMovimiento(d.modelo, modelo, clase.tipo, clase) : null;
    if (mov) giro.add(mov.grupo);
    // Buques: sombra de contacto alargada bajo el casco (oscurece el agua pegada a la línea de flotación): sin ella
    // parecían flotar sobre el mapa.
    const naval = !pieza && Boolean(modelo.userData.naval);
    const manga = (modelo.userData.manga as number | undefined) ?? 0.06;
    // El carro también: sin ella, entre las cadenas y el suelo quedaba una rendija de luz (parecía levitar).
    const contacto = naval || d.modelo === 'tanque' || piezaPorClave(d.modelo)?.tipo === 'blindado' ? crearContacto(manga) : null;
    const marca = naval && !esNeutral(d.modelo) ? crearMarca(manga, d.color) : null;
    if (contacto) giro.add(contacto);
    if (marca) giro.add(marca);
    const anillo = !pieza && !naval && !esNeutral(d.modelo) && !(claseMovimiento(d.modelo)?.tipo === 'aire')
      ? crearAnilloJuego(d.color) : null;
    if (anillo) giro.add(anillo);
    const raiz = new THREE.Group();
    raiz.add(giro, sombra);
    raiz.visible = false;
    fueraDeTonos(raiz);
    const mats: THREE.Material[] = [];
    raiz.traverse((o) => {
      const mm = (o as THREE.Mesh).material;
      if (mm) for (const x of Array.isArray(mm) ? mm : [mm]) if (!mats.includes(x) && !x.userData.propio) mats.push(x);
    });
    const compartidos = OPTIMIZAR_3D && !externo && !pieza && Boolean(modelo.userData.optimizada);
    i = {raiz, giro, modelo, mats, sombra, estela, mov, contacto, marca, anillo, compartidos, lod: mallasLod(modelo), lejos: null, juego: null};
    this.escena.add(raiz);
    lista[n] = i;
    return i;
  }

  /**
   * Da materiales propios a una copia que comparte los de su plantilla (para fundirla sin tocar a las demás). Solo hace
   * falta al cambiar su opacidad: con todas opacas, las copias iguales comparten material (menos cambios de estado).
   */
  private privatizar(i: Instancia) {
    const nuevos = new Map<THREE.Material, THREE.Material>();
    const propio = (x: THREE.Material) => {
      if (x.userData.propio) return x;
      let n = nuevos.get(x);
      if (!n) {
        n = x.clone();
        // La opacidad de fábrica (la capa la guarda la primera vez que la toca).
        if (x.userData.op !== undefined) n.opacity = x.userData.op as number;
        nuevos.set(x, n);
      }
      return n;
    };
    i.modelo.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.material) m.material = Array.isArray(m.material) ? m.material.map(propio) : propio(m.material);
    });
    i.mats = i.mats.map((x) => nuevos.get(x) ?? x);
    i.compartidos = false;
  }

  /**
   * Enciende o apaga los materiales de juego de una pieza (estilo videojuego en carros, aviones y buques): cambia sus
   * mallas a los clones cel y muestra los contornos, o vuelve a los materiales de siempre. La lista de opacidades
   * (i.mats) sigue al juego puesto. Los contornos se funden con la pieza (opacidad por fotograma).
   */
  private ponerJuego(i: Instancia, activo: boolean, clase: ClaseJuego = null) {
    if (!activo && !i.juego?.activo) return;
    if (activo && !i.juego) {
      // Con materiales compartidos, primero los propios: el clon cel parte de ellos y la fusión ya no hace falta.
      if (i.compartidos) this.privatizar(i);
      i.juego = prepararJuego(i.modelo, clase);
    }
    const j = i.juego!;
    if (j.activo === activo) return;
    j.activo = activo;
    for (const [m, x] of activo ? j.cel : j.orig) m.material = x;
    for (const c of j.contornos) c.visible = activo;
    const vuelta = new Map([...j.mapa].map(([a, b]) => [b, a]));
    i.mats = i.mats.map((x) => (activo ? j.mapa.get(x) : vuelta.get(x)) ?? x);
  }

  /** Nivel de detalle de una pieza según su largo en píxeles (ver LOD_LEJOS_PX). */
  private detalle(i: Instancia, largo: number, ancho: number, alto: number) {
    if (!i.lod.bajo.length) return;
    const p = i.raiz.position;
    const z = i.giro.position.z * largo;
    const v = new THREE.Vector4();
    const m = this.total;
    const pantalla = (x: number, y: number) => {
      v.set(x, y, z, 1).applyMatrix4(m);
      return [(v.x / v.w) * ancho * 0.5, (v.y / v.w) * alto * 0.5];
    };
    const [x0, y0] = pantalla(p.x, p.y);
    const [x1, y1] = pantalla(p.x + largo, p.y);
    const [x2, y2] = pantalla(p.x, p.y + largo);
    const px = Math.max(Math.hypot(x1 - x0, y1 - y0), Math.hypot(x2 - x0, y2 - y0));
    const lejos = i.lejos === null ? px < (LOD_LEJOS_PX + LOD_CERCA_PX) / 2 : i.lejos ? px < LOD_CERCA_PX : px < LOD_LEJOS_PX;
    if (lejos === i.lejos) return;
    i.lejos = lejos;
    for (const x of i.lod.alto) x.visible = !lejos;
    for (const x of i.lod.bajo) x.visible = lejos;
  }

  render(gl: WebGLRenderingContext | WebGL2RenderingContext, opciones: {defaultProjectionData: {mainMatrix: ArrayLike<number>}}) {
    for (const lista of this.cache.values()) for (const i of lista) i.raiz.visible = false;
    const visibles = this.datos.filter((d) => d.op > 0.01);
    if (!visibles.length) return;
    const mundo = 512 * Math.pow(2, this.map.getZoom()); // píxeles CSS de todo el mapa Mercator
    const zRef = this.map.getZoom() - desfaseZoom(this.map.getContainer().clientHeight);
    // Todas las piezas en una sola pasada. Las posiciones van relativas a un origen cercano (la primera pieza) para
    // no perder precisión, y la y se invierte en la proyección: el modelo tiene el norte hacia +y y Mercator hacia −y;
    // como la matriz de MapLibre ya invierte otra vez, las caras quedan bien orientadas sin que Three.js las gire.
    const o = MercatorCoordinate.fromLngLat({lng: visibles[0].en[0], lat: visibles[0].en[1]}, 0);
    // Cámara real (src/camara-capa3d.ts): el ojo del sombreador en su sitio, no en el pie de la primera pieza; si no, el
    // barniz, el especular y el Fresnel se calculan con una dirección de vista falsa (columna negra con cono blanco).
    this.total.fromArray(Array.from(opciones.defaultProjectionData.mainMatrix))
      .multiply(new THREE.Matrix4().makeTranslation(o.x, o.y, 0).scale(new THREE.Vector3(1, -1, 1)));
    situarCamara(this.camara, this.total, 'modelos');
    // Obturador (src/obturador.ts): arco que recorre en la exposición la punta de cada rotor o hélice visible (ω · e · R en
    // px, con R de la pieza y la escala de este fotograma). Se evalúa solo con desenfoque de movimiento.
    {
      const total = this.total.clone();
      const cache = this.cache;
      registrarMovimiento(this, 'rotores', (c) => {
        const e = c.t1 - c.t0;
        let px = 0;
        const v = new THREE.Vector4();
        const enPx = (q: THREE.Vector3): [number, number] | null => {
          v.set(q.x, q.y, q.z, 1).applyMatrix4(total);
          return v.w > 1e-12 ? [((v.x / v.w + 1) / 2) * c.ancho, ((1 - v.y / v.w) / 2) * c.alto] : null;
        };
        for (const lista of cache.values()) for (const i of lista) {
          if (!i.raiz.visible) continue;
          i.modelo.traverseVisible((o) => {
            const r = o.userData.rotor as {vel: number; R?: number} | undefined;
            if (!r || o.name !== 'rotor' || !r.R) return;
            const centro = enPx(new THREE.Vector3().setFromMatrixPosition(o.matrixWorld));
            const borde = enPx(new THREE.Vector3(r.R, 0, 0).applyMatrix4(o.matrixWorld));
            const borde2 = enPx(new THREE.Vector3(0, r.R, 0).applyMatrix4(o.matrixWorld));
            if (!centro || !borde || !borde2) return;
            const rPx = Math.max(Math.hypot(borde[0] - centro[0], borde[1] - centro[1]), Math.hypot(borde2[0] - centro[0], borde2[1] - centro[1]));
            if (centro[0] < -rPx || centro[0] > c.ancho + rPx || centro[1] < -rPx || centro[1] > c.alto + rPx) return;
            px = Math.max(px, Math.abs(velocidadRotor(r)) * e * rPx);
          });
        }
        return px;
      }, this.tiempo);
    }
    const usados = new Map<string, number>();
    let nMarcas = 0;
    registroEscala.length = 0;
    for (const m of this.marcas) m.visible = false;
    // Sombras de fichas: cada una un pelo más baja que la anterior (en orden de dibujo) y escribiendo profundidad con
    // LessDepth: donde se solapan, la segunda queda detrás de la primera y el suelo se oscurece una sola vez. Con todas a
    // la misma altura la igualdad de profundidad decidiría píxel a píxel (motas). El paso (1/2000 del alto de una ficha
    // de tam 1) es muy inferior a un píxel y muy superior a la precisión del búfer de profundidad.
    const piezas = visibles.filter((d) => d.modelo === 'ficha' || d.modelo === 'peana').length;
    const pasoSombra = fichaPx(zRef) / (512 * Math.pow(2, zRef)) / 2000;
    let nSombra = 0;
    const hayBuques = visibles.some((d) => esNaval(d.modelo));
    // En planos generales (zoom de referencia < 5) las unidades encogen hasta el 55 % a z 3: con 70 px fijos, un mercante
    // salía más grande que Gabón en un plano de África entera y montaba sobre la costa.
    const caja = this.map.getContainer();
    // Estilo videojuego en 9:16: unidades al 70 % (como sus multitudes, src/multitud.ts) para que la batalla quepa.
    const reduccionGeneral = Math.min(1, Math.max(0.55, 0.55 + 0.225 * (zRef - 3)))
      * (this.aspecto === 'videojuego' ? escalaUnidadesJuego(caja.clientWidth, caja.clientHeight) : 1);
    for (const d of visibles) {
      const clave = claveDe(d);
      const n = usados.get(clave) ?? 0;
      usados.set(clave, n + 1);
      const i = this.instancia(d, n);
      const pieza = d.modelo === 'ficha' || d.modelo === 'peana';
      // Fichas y peanas a escala de mundo: crecen ×1,86 por nivel de zoom (medido en la referencia) y miden 51 px de
      // alto (44 de ancho) a 960 con tam 1 a z 7,6; 12–15 px en planos generales. zRef es el zoom del encuadre de
      // referencia (540 px de alto): así no dependen del tamaño de la ventana ni del formato (9:16). Las unidades
      // siguen con su tamaño en pantalla (~70 px de largo, según el tipo).
      // Unidades de tierra junto a buques: a la mitad (un tanque tan largo como un mercante de 300 m no se creía).
      const tierra = !pieza && hayBuques && alturaDe(d.modelo) === 0 && !esNaval(d.modelo) && piezaPorClave(d.modelo)?.familia !== 'monumento'
        ? 0.5 : 1;
      // Con suelo y techo (fichaPx): a zoom 4 la escala de mundo las dejaba en 5 px (un punto, sin hexágono que leer).
      const c = MercatorCoordinate.fromLngLat({lng: d.en[0], lat: d.en[1]}, 0);
      // Escala real (src/escala-real.ts, docs/ESCALA-REAL.md): metros de la ficha → unidades de Mercator en su latitud,
      // sin tamaño en pantalla, sin `tam`, sin reducir carros junto a buques. Si la pieza no llega a MARCADOR_PX, se ve su
      // marcador plano (fundido entre MARCADOR_PX y el doble), nunca la pieza agrandada.
      const mpu = !pieza && !ESCALA_PIEZAS.noAEscala ? metrosPorUnidadDe(d.modelo, i.modelo) : null;
      const largo = pieza
        ? (fichaPx(zRef) * d.tam) / (512 * Math.pow(2, zRef))
        : mpu !== null
          ? mpu * c.meterInMercatorCoordinateUnits()
          : (70 * d.tam * tierra * tamanoDe(d.modelo) * reduccionGeneral) / mundo;
      if (mpu !== null) registroEscala.push({modelo: d.modelo, lat: d.en[1], escala: largo, metroMerc: c.meterInMercatorCoordinateUnits(),
        pieza: i.modelo, marcador: mayorMetros(d.modelo) * c.meterInMercatorCoordinateUnits() * mundo < MARCADOR_PX});
      if (mpu !== null) {
        const px = mayorMetros(d.modelo) * c.meterInMercatorCoordinateUnits() * mundo;
        const kMarca = Math.min(1, Math.max(0, (2 * MARCADOR_PX - px) / MARCADOR_PX));
        if (kMarca > 0) this.marca(c, o, mundo, d.color, d.op * kMarca, nMarcas++);
        if (px < MARCADOR_PX) continue;
      }
      const altura = alturaDe(d.modelo);
      // Con relieve 3D (estilo videojuego, ×2) la pieza se apoya en el suelo del relieve: a cota 0 quedaba enterrada, el
      // anillo de selección no se veía y el carro salía lavado bajo la bruma del terreno (H fase 2, hoja de blindados).
      const cota = this.map.getTerrain() ? this.map.queryTerrainElevation({lng: d.en[0], lat: d.en[1]}) ?? 0 : 0;
      i.raiz.position.set(c.x - o.x, -(c.y - o.y), cota ? MercatorCoordinate.fromLngLat({lng: d.en[0], lat: d.en[1]}, cota).z : 0);
      i.raiz.scale.setScalar(largo);
      const giro = i.giro;
      giro.rotation.z = (-d.rumbo * Math.PI) / 180;
      giro.position.z = altura;
      if (pieza) {
        // Luz fija en el mundo: la sombra cae siempre hacia el mismo lado del mapa, gire como gire la cámara.
        const az = ((SOL_AZIMUT + 180) * Math.PI) / 180;
        // Fichas grandes (emblemas, líderes): sin sombra. Su hexágono proyectado, aun pegado al pie y tenue, se leía como un
        // bloque gris sobre el mar (TSMC y la base de Okinawa en el reel de Taiwán, juez de reels 19-10).
        const grande = d.tam > 1.5;
        const desp = grande ? SOMBRA_DESPLAZAMIENTO * 0.35 : SOMBRA_DESPLAZAMIENTO;
        i.sombra.position.set(desp * Math.sin(az), desp * Math.cos(az),
          ((piezas - nSombra) * pasoSombra) / largo);
        i.sombra.renderOrder = -100000 + nSombra++;
        i.sombra.rotation.z = Math.PI / 2 - az;
        (i.sombra.material as THREE.MeshBasicMaterial).opacity = (grande ? 0 : 0.36) * d.op;
        i.sombra.visible = !grande;
      } else {
        // Silueta proyectada por el sol fijo (cae al noroeste): pegada al casco en los buques, desplazada y más
        // tenue en lo que vuela.
        ponerSombra(i.sombra, siluetaSombra(d.modelo, i.modelo, d.rumbo, altura));
        (i.sombra.material as THREE.MeshBasicMaterial).opacity = (altura > 0 ? 0.2 / (1 + altura) : 0.3) * d.op;
        // Mancha de contacto corrida hacia donde cae la sombra (sol fijo en el mundo; el giro la llevaría con el casco).
        if (i.contacto) {
          const naval3d = esNaval(d.modelo);
          const az = ((SOL_AZIMUT + 180) * Math.PI) / 180;
          const r = (d.rumbo * Math.PI) / 180;
          const [wx, wy] = [Math.sin(az) * 0.012, Math.cos(az) * 0.012];
          i.contacto.position.set(wx * Math.cos(r) - wy * Math.sin(r), wx * Math.sin(r) + wy * Math.cos(r), 0.001);
          (i.contacto.material as THREE.MeshBasicMaterial).opacity = (naval3d ? 0.28 : 0.45) * d.op;
        }
        if (i.marca) {
          const [relleno, filo] = i.marca.children as THREE.Mesh[];
          (relleno.material as THREE.MeshBasicMaterial).opacity = 0.15 * d.op;
          (filo.material as THREE.MeshBasicMaterial).opacity = 0.55 * d.op;
        }
        if (i.anillo) {
          // Solo en el estilo videojuego y con la unidad en el suelo (lo que vuela no se «selecciona» en el mapa).
          i.anillo.visible = this.aspecto === 'videojuego' && altura <= 0;
          const [halo, filo, pivote] = i.anillo.children as [THREE.Mesh, THREE.Mesh, THREE.Group];
          // Anillo animado (pulso): el halo late en tamaño y brillo; el filo, apenas.
          const pulso = pulsoAnilloJuego(this.tiempo + (d.semilla ?? 0));
          halo.scale.setScalar(1 + 0.14 * pulso);
          (halo.material as THREE.MeshBasicMaterial).opacity = (0.06 + 0.08 * pulso) * d.op;
          (filo.material as THREE.MeshBasicMaterial).opacity = (0.5 + 0.15 * pulso) * d.op;
          // Barra de vida: contragirada con la unidad, siempre de cara al sur.
          pivote.quaternion.copy(i.giro.quaternion).invert();
          // Menos ruido en el choque: como en los juegos, la barra solo aparece cuando la unidad ha sufrido daño.
          pivote.visible = (d.vida ?? 1) < 0.999;
          // Valor real de la vida (campo `vida` de la unidad): segmentos llenos, el último a medias, y color por tramo.
          const [fondoBarra, ...segs] = pivote.children[0].children as THREE.Mesh[];
          (fondoBarra.material as THREE.MeshBasicMaterial).opacity = 0.75 * d.op;
          const llenos = segmentosVida(d.vida ?? 1), r = RADIO_ANILLO_JUEGO;
          const matVida = segs[0].material as THREE.MeshBasicMaterial;
          matVida.color.set(colorVida(d.vida ?? 1));
          matVida.opacity = 0.95 * d.op;
          segs.forEach((s, k) => {
            s.visible = llenos[k] > 0.01;
            s.scale.x = Math.max(0.01, llenos[k]);
            s.position.x = -r * 0.52 + k * r * 0.26 - (1 - llenos[k]) * r * 0.11;
          });
        }
        if (i.estela) animarEstela(i.estela, this.tiempo, d.velocidad ?? 0, d.op);
        if (i.mov) {
          animarMovimiento(i.mov, i.giro, {t: this.tiempo, velocidad: d.velocidad ?? 0, op: d.op, px: largo * mundo,
            res: [gl.drawingBufferWidth, gl.drawingBufferHeight], semilla: d.semilla ?? 0, postquemador: Boolean(d.postquemador),
            ...(d.rodado !== undefined ? {rodado: d.rodado} : {})});
        }
        piezaPorClave(d.modelo)?.animar?.(i.modelo, this.tiempo);
        if (i.estela) i.estela.visible = (d.velocidad ?? 0) > 0;
      }
      if (i.compartidos && d.op < 0.99) this.privatizar(i);
      if (!pieza) this.ponerJuego(i, this.aspecto === 'videojuego' && claseJuego(d.modelo) !== null, claseJuego(d.modelo));
      if (i.juego?.activo) {
        // Contornos: se funden con la pieza (con la pieza opaca, opacos: no se ordenan contra el resto).
        const tintas = new Set(i.juego.contornos.map((c) => c.material as THREE.MeshBasicMaterial));
        for (const t of tintas) {
          t.transparent = d.op < 0.99;
          t.opacity = d.op;
        }
      }
      if (!pieza) this.detalle(i, largo, gl.drawingBufferWidth, gl.drawingBufferHeight);
      for (const x of i.mats) {
        const base = (x.userData.op ??= x.opacity) as number;
        x.transparent = d.op < 0.99 || base < 1;
        x.opacity = base * d.op;
      }
      i.raiz.visible = true;
    }
    // Caché acotada: cada color o cara nueva (p. ej. al probar colores en el inspector) crea piezas nuevas. Las que no se
    // pintan desde hace un rato se sueltan cuando hay demasiadas claves.
    this.fotograma++;
    for (const clave of usados.keys()) this.usoClave.set(clave, this.fotograma);
    if (this.cache.size > MAX_CLAVES_3D) {
      const viejas = [...this.cache.keys()].filter((c) => !usados.has(c))
        .sort((a, b) => (this.usoClave.get(a) ?? 0) - (this.usoClave.get(b) ?? 0));
      for (const c of viejas.slice(0, this.cache.size - MAX_CLAVES_3D)) this.soltar(c);
    }
    this.renderer.resetState();
    // El reflejo de estudio se prefiltra una sola vez, aquí y no en onAdd: con el contexto ya en manos de Three.js.
    aplicarAspecto3d(this.escena, this.aspecto);
    if (!this.escena.environment) ponerEntorno(this.escena, this.renderer);
    else {
      const a = ACABADOS_3D[this.aspecto];
      this.renderer.toneMapping = a.tonos;
      this.renderer.toneMappingExposure = a.exposicion;
      this.escena.environmentIntensity = a.entorno;
    }
    // Hora dorada: el calor lo pone el sol 3D y el cielo enfría las sombras (src/luz-piezas3d.ts), no la película.
    const k = kDorada(calidezPiezas());
    if (k > 0) {
      const luz = luzPiezas(calidezPiezas());
      const sol = this.escena.getObjectByName('luz-sol') as THREE.DirectionalLight | undefined;
      const cielo = this.escena.getObjectByName('luz-cielo') as THREE.HemisphereLight | undefined;
      const base = new THREE.Color('#FFF1DE'); // el sol neutro de luzPiezas: se aplica solo el viraje relativo
      sol?.color.multiply(new THREE.Color(luz.sol.r / base.r, luz.sol.g / base.g, luz.sol.b / base.b));
      cielo?.color.lerp(luz.cielo, k);
      this.escena.userData.aspecto3d = undefined; // vuelve a fijar el acabado en el próximo fotograma
    }
    this.renderer.render(this.escena, this.camara);
    marcarPiezas3d(this.renderer, this.escena, this.camara);
    // Deja el contexto en el estado de fábrica (caras, mezcla, profundidad, viewport, programa): MapLibre vuelve a
    // fijar el suyo tras la capa, pero así ningún estado de Three.js (FRONT_FACE, CULL_FACE…) se cuela al siguiente pase.
    this.renderer.resetState();
  }
}

/** Claves (modelo, color, cara) con piezas en memoria antes de soltar las menos usadas. */
const MAX_CLAVES_3D = 48;

/**
 * Libera en la GPU todo lo de un objeto: geometrías, materiales y sus texturas. Las texturas compartidas (caras de ficha,
 * mancha de contacto) y las geometrías compartidas se pueden liberar sin miedo: Three.js las vuelve a subir si otra
 * pieza las usa después.
 */
const liberar = (o: THREE.Object3D) => {
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    m.geometry?.dispose();
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const mt of mats) {
      for (const v of Object.values(mt)) if (v instanceof THREE.Texture) v.dispose();
      mt.dispose();
    }
  });
};

/** Libera la textura de una cara de ficha que ya no se usa (src/capas.ts la llama al sacarla de su caché). */
export const liberarCara = (cv: HTMLCanvasElement) => {
  texturas.get(cv)?.dispose();
  texturas.delete(cv);
};

const claveDe = (d: Modelo3d) => `${d.modelo}|${d.color}|${d.clave ?? ''}|${d.pais ?? ''}`;

const capas = new WeakMap<MapLibre, Capa3d>();

/** Pone los modelos 3D del fotograma. La capa se crea (o se vuelve a crear tras un cambio de estilo) aquí. */
export const fijarModelos = (map: MapLibre, datos: Modelo3d[], t = 0, aspecto: Aspecto3d = 'estudio') => {
  let capa = capas.get(map);
  if (!capa) {
    capa = new Capa3d();
    capas.set(map, capa);
  }
  if (!map.getLayer(capa.id)) {
    if (!datos.length) return;
    // Encima de los rótulos del mapa (países, ciudades): en la referencia las fichas siempre los tapan («KUWAIT» en
    // f_0156). Debajo de las etiquetas de la propia pieza y de los textos libres, que deben leerse.
    const antes = ['mm-columnas', 'mm-fichas-sombra', 'mm-fichas', 'mm-pins-papel', 'mm-textos'].find((id) => map.getLayer(id));
    map.addLayer(capa, antes);
  }
  capa.datos = datos;
  capa.tiempo = t;
  capa.aspecto = aspecto;
  map.triggerRepaint();
};
