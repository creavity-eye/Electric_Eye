// Arsenal por país · SISTEMAS PROPIOS QUE FALTABAN a los países con menos cobertura del catálogo (Egipto, Vietnam,
// Singapur, Indonesia, Australia, Italia, Brasil, Polonia, Reino Unido…) y a los grandes que aún no tenían sus piezas
// más reconocibles (Francia, Alemania, Japón, Corea del Sur). Blindados, artillería y defensa antiaérea; destructores,
// fragatas, submarinos y buques de asalto; aviones, un helicóptero y drones.
// No inventa herramientas: reutiliza las de los arsenales ya aprobados, que exportan su kit para esto —
//   · KIT_BLINDADOS (src/armas-blindados.ts) y KIT_TERRESTRE (src/armas-terrestres-paises.ts): cascos de perfil
//     extruido con bisel, cascos de ruedas lofteados, tren de rodaje con tejas una a una, neumáticos con llanta
//     beadlock, cabinas de camión, cañones de revolución, camuflaje nacional en lienzo con semilla fija.
//   · KIT_NAVAL (src/armas-navales-paises.ts): cascos por secciones con abanico y arrufo, superestructuras de planos
//     inclinados, radares AESA, celdas VLS, cubiertas de vuelo pintadas en metros, submarinos con losetas anecoicas.
//   · KIT_AVIONES (src/armas-aviones-occidente.ts): fuselajes por secciones (superelipses con Catmull-Rom), alas y
//     derivas con perfil NACA, cabinas con marco, pintura con barniz suave y escarapelas calcadas sobre la chapa.
//   · KIT_AEREO (src/armas-aereo-defensa.ts): helicópteros en tándem, rotores con disco del giro y drones MALE.
// Ejes como src/modelos-reales.ts: x = derecha (estribor), y = adelante (proa), z = arriba; en metros y normalizado a
// largo 1 (userData.metros). crear(pais) cambia solo la pintura, el número y las insignias pequeñas.
// Arabia Saudí, Tailandia y Argelia: sin sistema propio relevante que modelar (sus fuerzas son de material importado;
// lo propio —el Al-Masmak saudí, el DTI-1 tailandés, el Nimr argelino— es menor o una licencia). Revisado en el banco
// (scripts/arsenal-huecos, vista «detalle» con su país): F-15, Typhoon, Bradley, CAESAR y LAV saudíes salen con arena
// y escarapela verde; F-16, Gripen, VT-4 y Stryker tailandeses, con su escarapela y bandera; Su-30, T-90M, BMP-3 y Fahd
// argelinos, con arena y su escarapela. El Abrams (M1A2S saudí, M1A1 egipcio, kuwaití, iraquí y marroquí, M1A1 AIM
// australiano, M1A2 SEPv3 polaco, M1A2T taiwanés) es la pieza m1-abrams: la geometría de `tanque` con su pintura y bandera.
// Medidas: ficha pública del fabricante o de la fuerza armada (y su resumen en Wikipedia / Army Recognition / Naval
// Technology). Lo que no se publica o varía entre fuentes va marcado «≈» o «estimado» en el comentario de cada pieza.
import * as THREE from 'three';
import {KIT_BLINDADOS, type MatsBlindado as Mats} from './armas-blindados';
import {KIT_TERRESTRE} from './armas-terrestres-paises';
import {KIT_NAVAL, type CascoNaval, type KitNaval} from './armas-navales-paises';
import {KIT_AVIONES, type SecAvion as Sec, type SecAlaAvion as SecAla} from './armas-aviones-occidente';
import {animarRotores, KIT_AEREO, type PinturasAereo} from './armas-aereo-defensa';
import {REALES} from './modelos-reales';

export type ArmaHueco = {
  nombre: string;
  tipo: 'avion' | 'helicoptero' | 'dron' | 'blindado' | 'buque' | 'submarino' | 'misil' | 'defensa' | 'lanzador';
  origen: string;
  paises: string[];
  metros: [number, number, number];
  crear: (pais?: string) => THREE.Group;
  sinonimos?: string[];
  animar?: (o: THREE.Object3D, t: number) => void;
};

type P2 = [number, number];
type Rueda3 = [number, number, number];

// ══ BLINDADOS, ARTILLERÍA Y DEFENSA ANTIAÉREA TERRESTRE ═══════════════════════════════

const {memo, mat, poner, sub, cajaP, caja, perfil, sim, loft, encoger, tuboY, cilZ, cilX, cilY, barra, V, repetir, normalizar, materiales,
  marca, tren, canon, visor, panoramico, lanzahumos, rws, escotilla, cesta, losetas, antena, faros, pilotos, cable, nueva, numero,
  guardabarros, rejillasMotor, faldones, ovalo, glacis, ametralladora, bota, cascoSovietico, bidon} = KIT_BLINDADOS;
const {cuerpo, ejes, faldillas, trampilla, ventana, periscopios, autocanon, modulo, radarPlano, cabina, bastidor, guardabarrosEjes, tras, gato,
  obusMontado, pala, torreVCI, detallesRuedas, camionLanzador, cromado} = KIT_TERRESTRE;

/** Casco de cadenas «occidental» de VCI: inferior en cuña y superior con glacis; devuelve la cota del techo. */
const cascoCadenas = (g: THREE.Object3D, M: Mats, clave: string, o: {yr: number; yf: number; cub: number; anchoInf: number; ancho: number;
  zg: number; yg: number; nariz?: number}) => {
  const {yr, yf, cub} = o;
  poner(g, perfil(`ph-${clave}-inf`, [[yr + 0.06, 0.64], [yr + 0.22, 0.48], [yf - 0.95, 0.48], [yf, o.zg - 0.08], [yf, o.zg + 0.04],
    [yr + 0.06, o.zg + 0.04]], o.anchoInf, 0.04, 1.2), M.pintura);
  poner(g, perfil(`ph-${clave}-sup`, [[yr, o.zg - 0.02], [yf - 0.25, o.zg - 0.02], [yf + 0.04, o.zg + 0.08], [yf + 0.04, o.nariz ?? o.zg + 0.2],
    [o.yg, cub], [yr + 0.14, cub], [yr, cub - 0.14]], o.ancho, 0.05, 1.3), M.pintura);
  return cub;
};

/** Puerta trasera (rampa) con bisagras y su ventanilla. */
const puertaTrasera = (g: THREE.Object3D, M: Mats, y: number, z0: number, w: number, h: number) => {
  cajaP(g, M.liso, w, 0.06, h, 0, y - 0.03, z0, 0, 0.1);
  for (const s of [-1, 1]) caja(g, M.pavon, 0.1, 0.08, 0.16, s * w * 0.42, y - 0.06, z0 + 0.06);
  caja(g, M.vidrio, 0.18, 0.02, 0.12, w * 0.25, y - 0.065, z0 + h * 0.7);
  caja(g, M.pavon, 0.04, 0.06, 0.22, -w * 0.3, y - 0.07, z0 + h * 0.5);
};

// ── Detalle de segunda pasada: lo que separa una caja lisa de un blindado de verdad ──────────
// Escotillas con bisagra y asa, periscopios, cofres atornillados, rejillas enmarcadas, ganchos de remolque, placas de
// blindaje añadido, bocachas ranuradas y extractores de humos, llantas en las ruedas de rodaje; y para los de ruedas
// y camiones, faros con aro, retrovisores en brazo, peldaños y patas de anclaje. Geometrías compartidas (memo) y los
// materiales de la pieza: optimizar3d.ts los funde por material sin que cambie nada aquí.

/** Gancho de remolque: orejeta atornillada y gancho en U con su pasador; `dir` = +1 a proa, −1 a popa. */
const ganchos = (g: THREE.Object3D, M: Mats, x: number, y: number, z: number, dir: number) => {
  const u = memo('ph-gancho', () => new THREE.TorusGeometry(0.075, 0.026, 6, 12, Math.PI).rotateY(Math.PI / 2));
  for (const s of [-1, 1]) {
    cajaP(g, M.pavon, 0.18, 0.12, 0.22, s * x, y, z - 0.11, 0, 0.2);
    poner(g, u, M.acero, s * x, y + dir * 0.06, z - 0.02).rotation.z = dir > 0 ? 0 : Math.PI;
    poner(g, cilX(0.022, 0.24, 6), M.acero, s * x, y + dir * 0.04, z - 0.02);
  }
};

/** Cofre de equipo atornillado: caja con la tapa que vuela, bisagras por dentro y dos cierres de palanca por fuera. */
const cofre = (g: THREE.Object3D, M: Mats, w: number, l: number, h: number, x: number, y: number, z: number, frente = false) => {
  cajaP(g, M.pintura, w, l, h, x, y, z, 0, 0.08);
  cajaP(g, M.pintura, w + 0.04, l + 0.04, 0.05, x, y, z + h, 0, 0.3);
  const s = Math.sign(x) || 1;
  for (const d of [-0.3, 0.3]) {
    if (frente) {
      caja(g, M.acero, 0.06, 0.03, 0.1, x + d * w, y + l / 2 + 0.012, z + h - 0.14);
    } else {
      caja(g, M.acero, 0.03, 0.06, 0.1, x + s * (w / 2 + 0.012), y + d * l, z + h - 0.14);
      caja(g, M.pavon, 0.03, 0.12, 0.04, x - s * (w / 2 + 0.01), y + d * l, z + h - 0.02);
    }
  }
};

/** Rejilla de motor enmarcada: bastidor de pletina, lamas, travesaños y dos asas para levantarla. */
const rejillaMarco = (g: THREE.Object3D, M: Mats, w: number, l: number, x: number, y: number, z: number) => {
  cajaP(g, M.pavon, w + 0.08, l + 0.08, 0.03, x, y, z, 0, 0.2);
  caja(g, M.rejilla, w, l, 0.02, x, y, z + 0.025);
  for (let k = 1; k < 4; k++) caja(g, M.pavon, w, 0.025, 0.022, x, y - l / 2 + (k * l) / 4, z + 0.035);
  for (const d of [-1, 1]) {
    barra(g, M.acero, V(x - w * 0.18, y + d * l * 0.4, z + 0.07), V(x + w * 0.18, y + d * l * 0.4, z + 0.07), 0.012, 5);
    for (const e of [-1, 1]) barra(g, M.acero, V(x + e * w * 0.18, y + d * l * 0.4, z + 0.03), V(x + e * w * 0.18, y + d * l * 0.4, z + 0.075), 0.012, 4);
  }
};

/** Escotilla rectangular de techo: tapa con nervio, dos bisagras, asa y cerrojo. */
const escotillaR = (g: THREE.Object3D, M: Mats, w: number, l: number, x: number, y: number, z: number) => {
  cajaP(g, M.pintura, w + 0.08, l + 0.08, 0.04, x, y, z, 0, 0.25);
  trampilla(g, M, w, l, x, y, z + 0.04);
  caja(g, M.liso, w * 0.8, 0.05, 0.03, x, y, z + 0.09);
  barra(g, M.acero, V(x - w * 0.15, y + l * 0.35, z + 0.14), V(x + w * 0.15, y + l * 0.35, z + 0.14), 0.013, 5);
  caja(g, M.acero, 0.08, 0.05, 0.05, x + w * 0.38, y + l * 0.35, z + 0.09);
};

/** Periscopios en abanico delante de una escotilla (conductor): bloques de visión que miran a proa (`giro` = guiñada). */
const periscopiosFrente = (g: THREE.Object3D, M: Mats, x: number, y: number, z: number, n = 3, giro = 0) => {
  for (let i = 0; i < n; i++) {
    const a = giro + (i - (n - 1) / 2) * 0.42;
    const p = sub(g, x + Math.sin(-a) * 0.36, y + Math.cos(a) * 0.36, z, 0, 0, a);
    cajaP(p, M.liso, 0.2, 0.12, 0.11, 0, 0, 0, 0, 0.2);
    caja(p, M.vidrio, 0.15, 0.02, 0.055, 0, 0.065, 0.035);
    caja(p, M.pavon, 0.22, 0.05, 0.02, 0, 0.05, 0.11);
  }
};

/** Placa de blindaje añadido sobre una cara lateral (±x): placa gruesa con su marco de pernos (4 × 2). */
const placaAdd = (g: THREE.Object3D, M: Mats, gr: number, l: number, h: number, x: number, y: number, z: number) => {
  modulo(g, M, gr, l, h, x, y, z);
  const s = Math.sign(x) || 1;
  repetir(g, memo('ph-perno', () => cilX(0.02, 0.022, 6)), M.acero, [-0.12, 0.12].flatMap((a) => [-1, 1].map((b) =>
    [x + s * (gr / 2 + 0.005), y + a * l, z + h / 2 + b * h * 0.36])));
};

/** Placa de blindaje de techo (MEXAS y similares): losa fina con cuatro pernos de cabeza grande. */
const placaTecho = (g: THREE.Object3D, M: Mats, w: number, l: number, x: number, y: number, z: number) => {
  cajaP(g, M.pintura, w, l, 0.06, x, y, z, 0, 0.3);
  repetir(g, memo('ph-pernoT', () => cilZ(0.03, 0.028, 0.03, 6)), M.acero, [-1, 1].flatMap((a) => [-1, 1].map((b) =>
    [x + a * w * 0.4, y + b * l * 0.4, z + 0.06])));
};

/** Bocacha ranurada (freno de boca) al final de un tubo de radio r a lo largo de y: manguito y tres lumbreras por lado. */
const bocacha = (g: THREE.Object3D, M: Mats, y: number, r: number, largo = r * 7) => {
  poner(g, tuboY(`ph-bocacha${r}|${largo}`, [[0, r * 1.05], [0.01, r * 1.7], [largo, r * 1.7], [largo + 0.01, r * 1.25], [largo + 0.02, r * 0.7]], 14),
    M.acero, 0, y, 0);
  const lum: number[][] = [];
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) lum.push([s * r * 1.62, y + largo * (0.22 + k * 0.26), 0]);
  repetir(g, memo(`ph-lumbrera${r}|${largo}`, () => new THREE.BoxGeometry(r * 0.5, largo * 0.15, r * 1.6)), M.negro, lum);
};

/** Extractor de humos (evacuador): manguito abombado en el tubo, de y a y + largo. */
const extractor = (g: THREE.Object3D, M: Mats, y: number, r: number, largo: number, m?: THREE.Material) =>
  poner(g, tuboY(`ph-extractor${r}|${largo}`, [[0, r * 1.02], [largo * 0.18, r * 1.65], [largo * 0.82, r * 1.65], [largo, r * 1.02]], 16),
    m ?? M.liso, 0, y, 0);

/**
 * Boca de un cañón automático (`largo`, radio r, a lo largo de y desde el muñón): freno de boca ranurado al final y
 * manguito abombado hacia la mitad (el evacuador de humos de los de tubo largo; en el Mk44 y el MK30-2, el anillo de
 * la espoleta programable, que se ve igual).
 */
const bocaVCI = (c: THREE.Object3D, M: Mats, largo: number, r: number) => {
  bocacha(c, M, largo - 0.3, r, 0.3);
  extractor(c, M, largo * 0.52, r * 1.05, 0.34, M.pavon);
};

/** Pernos de las losas de blindaje añadido que ya están puestas (cara exterior en x, centradas en y, de z0 a z1). */
const pernosLosa = (g: THREE.Object3D, M: Mats, x: number, ys: number[], l: number, z0: number, z1: number) => {
  const s = Math.sign(x) || 1;
  const p: number[][] = [];
  for (const y of ys) for (const a of [-0.4, 0, 0.4]) for (const z of [z0 + 0.1, z1 - 0.1]) p.push([x + s * 0.008, y + a * l, z]);
  repetir(g, memo('ph-pernoL', () => cilX(0.028, 0.03, 6)), M.acero, p);
};

/** Lumbreras del freno de boca de doble deflector del kit (canon con freno): huecos negros entre los deflectores. */
const lumbreras = (c: THREE.Object3D, M: Mats, largo: number, r: number) => {
  for (const s of [-1, 1]) caja(c, M.negro, r * 0.3, 0.11, r * 2.0, s * r * 1.62, largo - 0.42, -r);
};

/**
 * Tren de cadenas con llantas: el tren del kit (banda de goma, plato y buje en cada rueda) y, además, el aro de acero
 * de la llanta en la cara exterior de cada rueda de rodaje y la corona de tornillos del cubo.
 */
const trenLlantas = (g: THREE.Object3D, M: Mats, cfg: Parameters<typeof tren>[2]) => {
  tren(g, M, cfg);
  const aros: number[][] = [];
  const tuercas: number[][] = [];
  for (const s of [-1, 1]) for (const [y, z, r] of cfg.ruedas) {
    const x = s * (cfg.x + cfg.ancho / 2 + 0.006);
    aros.push([x, y, z, 0, 0, r]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      tuercas.push([x + s * 0.01, y + Math.cos(a) * r * 0.36, z + Math.sin(a) * r * 0.36]);
    }
  }
  repetir(g, memo('ph-llanta', () => new THREE.TorusGeometry(0.84, 0.05, 5, 24).rotateY(Math.PI / 2)), M.acero, aros);
  repetir(g, memo('ph-tuercaR', () => cilX(0.022, 0.04, 6)), M.acero, tuercas);
};

/** Faro con aro: carcasa, aro cromado, vidrio y rejilla de protección, mirando a +y (o −y si `atras`). */
const faroAro = (g: THREE.Object3D, M: Mats, x: number, y: number, z: number, r = 0.1) => {
  poner(g, cilY(r * 1.25, 0.1, 16), M.pavon, x, y, z);
  poner(g, memo(`ph-aroFaro${r}`, () => new THREE.TorusGeometry(r * 1.1, r * 0.16, 6, 18).rotateX(Math.PI / 2)), cromado(), x, y + 0.05, z);
  poner(g, cilY(r * 0.95, 0.03, 16), M.faro, x, y + 0.05, z);
  for (const dx of [-0.5, 0, 0.5]) caja(g, M.negro, 0.012, 0.012, r * 2.2, x + dx * r, y + 0.085, z - r * 1.1);
};

/** Retrovisor de camión: brazo tubular desde el montante y espejo grande con el pequeño debajo. `s` = lado (±1). */
const espejo = (g: THREE.Object3D, M: Mats, s: number, x: number, y: number, z: number) => {
  const b = V(x + s * 0.32, y + 0.08, z + 0.05);
  barra(g, M.negro, V(x, y, z), b, 0.016, 5);
  barra(g, M.negro, V(x, y, z - 0.35), V(b.x, b.y, b.z - 0.38), 0.014, 5);
  cajaP(g, M.negro, 0.07, 0.12, 0.34, b.x + s * 0.03, b.y, b.z - 0.36, 0, 0.2);
  caja(g, M.vidrio, 0.008, 0.09, 0.28, b.x + s * 0.03, b.y - 0.062, b.z - 0.33);
  cajaP(g, M.negro, 0.06, 0.12, 0.14, b.x + s * 0.04, b.y, b.z - 0.56, 0, 0.2);
};

/** Peldaños de acceso (chapa estriada en dos alturas con su larguero) y asidero vertical al lado. */
const peldanos = (g: THREE.Object3D, M: Mats, x: number, y: number, z: number, n = 2, asidero = 0.7) => {
  const s = Math.sign(x) || 1;
  for (let k = 0; k < n; k++) cajaP(g, M.acero, 0.26, 0.38, 0.03, x, y, z - 0.08 - k * 0.32, 0, 0.2);
  for (const d of [-0.2, 0.2]) caja(g, M.pavon, 0.24, 0.025, n * 0.32 + 0.05, x, y + d, z - 0.08 - (n - 0.6) * 0.32);
  if (asidero) barra(g, M.acero, V(x + s * 0.13, y + 0.26, z + 0.15), V(x + s * 0.13, y + 0.26, z + 0.15 + asidero), 0.015, 6);
};

/** Pata de anclaje plegada (estabilizador recogido): cilindro con su vástago y la zapata, atornillado al costado. */
const pataPlegada = (g: THREE.Object3D, M: Mats, x: number, y: number, z: number, alto = 0.75) => {
  const s = Math.sign(x) || 1;
  cajaP(g, M.pavon, 0.16, 0.3, 0.2, x - s * 0.08, y, z - 0.1, 0, 0.15);
  poner(g, cilZ(0.075, 0.075, alto, 12), M.liso, x, y, z - alto);
  poner(g, cilZ(0.045, 0.045, 0.22, 10), cromado(), x, y, z - alto - 0.18);
  poner(g, cilZ(0.17, 0.15, 0.06, 14), M.pavon, x, y, z - alto - 0.24);
  for (const d of [-0.04, 0.04]) barra(g, M.negro, V(x + s * 0.06, y + d, z - 0.15), V(x + s * 0.08, y + d, z - alto + 0.1), 0.01, 4);
};

/** Válvula de inflado central (CTIS) en el cubo de cada rueda: racor giratorio y latiguillo hacia el casco. */
const ctis = (g: THREE.Object3D, M: Mats, ys: number[], R: number, via: number, ancho: number) => {
  for (const y of ys) for (const s of [-1, 1]) {
    const x = s * (via + ancho * 0.5 + 0.02);
    poner(g, cilX(0.05, 0.06, 8), M.acero, x, y, R);
    barra(g, M.negro, V(x, y, R), V(x - s * 0.05, y + 0.12, R + R * 0.62), 0.012, 4);
  }
};

/**
 * Ajax (General Dynamics UK), vehículo de exploración del Ejército británico sobre casco ASCOD 2. ≈ 7,62 m, ≈ 3,35 m de
 * ancho, ≈ 3,0 m de alto (GDUK; redondeado: 38–42 t). Siete ruedas de rodaje y motriz delante, casco alto con módulos
 * atornillados en los faldones, torre biplaza con el cañón CT40 de 40 mm (telescópico, tubo grueso sin freno de
 * boca), el gran visor Orion del tirador, el panorámico del jefe y lanzagranadas.
 */
const ajax = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  trenLlantas(g, M, {x: 1.38, ancho: 0.55, ruedas: Array.from({length: 7}, (_, i) => [-2.55 + i * 0.8, 0.42, 0.32] as Rueda3),
    motriz: [3.05, 0.78, 0.29], tensora: [-3.25, 0.66, 0.29], rodillos: [[-1.8, 1.0, 0.07], [0.1, 1.02, 0.07], [2.0, 1.0, 0.07]], paso: 0.15});
  const cub = cascoCadenas(g, M, 'ajax', {yr: -3.55, yf: 3.6, cub: 2.12, anchoInf: 2.2, ancho: 3.2, zg: 1.12, yg: 1.85, nariz: 1.36});
  faldones(g, M, {x: 1.64, y0: -3.45, y1: 3.4, z0: 0.6, z1: 1.45, n: 7, pesados: 7, grueso: 0.09, tornillos: true});
  // Glacis: rejillas del motor (delante a la derecha), escotilla del conductor a la izquierda con sus periscopios;
  // ganchos, escotilla de techo trasera y la puerta trasera.
  const gl = glacis(g, 3.64, 1.36, 1.85, 2.12);
  rejillaMarco(gl.s, M, 1.0, 0.9, 0.72, 0.2, 0.0);
  rejillaMarco(gl.s, M, 0.5, 0.4, 0.72, -0.55, 0.0);
  periscopiosFrente(gl.s, M, -0.75, -0.6, 0.02, 3);
  escotilla(g, M, -0.75, 2.05, 1.95, 0.27, 0);
  ganchos(g, M, 0.85, 3.65, 1.08, 1);
  ganchos(g, M, 0.85, -3.58, 0.85, -1);
  escotillaR(g, M, 0.7, 0.7, 0, -2.75, 2.12);
  puertaTrasera(g, M, -3.56, 0.6, 1.25, 1.2);
  faros(g, M, 1.2, 3.58, 1.25);
  pilotos(g, M, 1.4, -3.57, 1.85);
  guardabarros(g, M, 1.38, 3.42, 1.15, 0.56, 0.42, 0.4);
  for (const s of [-1, 1]) {
    cable(g, M, s * 1.5, -3.0, -0.8, cub + 0.02);
    cofre(g, M, 0.36, 1.6, 0.42, s * 1.42, -2.55, cub);
    marca(g, pais, numero('ajax', pais), s, s * 1.69, -2.4, 1.2, 0.2);
  }
  const t = torreVCI(g, M, 'ajax', {y: -0.45, z: cub, yf: 1.25, yr: -1.55, w: 1.28, h: 0.82, cuna: 0.42, largo: 2.85, r: 0.052, freno: false,
    humos: 5, caida: 0.82, panor: [-0.75, -0.85], tirador: [0.62, 0.35]});
  // CT40: camisa gruesa hasta media caña (el cañón telescópico es de calibre grueso y sin freno).
  const cam = sub(t, 0, 1.2, 0.36);
  poner(cam, tuboY('ph-ct40', [[0.1, 0.12], [1.15, 0.11], [1.2, 0.075], [2.6, 0.07], [2.62, 0.082], [2.85, 0.08], [2.86, 0.05]], 14), M.pavon);
  // Manguito de boca y anillo del tubo (el CT40 no lleva freno de boca de lumbreras grandes: lo marca el manguito).
  bocacha(cam, M, 2.6, 0.05, 0.26);
  extractor(cam, M, 1.7, 0.072, 0.32, M.pavon);
  placaTecho(t, M, 1.2, 0.7, 0, -0.95, 0.82);
  // Visor Orion del tirador: caja alta a la derecha, con dos ventanas y capuchón.
  visor(t, M, 0.62, 0.62, 0.52, 0.62, 0.35, 0.8, 2);
  cajaP(t, M.pintura, 1.6, 0.5, 0.3, 0, -1.7, 0.2, 0, 0.1);
  for (const s of [-1, 1]) cajaP(t, M.pintura, 0.18, 1.3, 0.4, s * 1.32, -0.55, 0.12, 0, 0.1);
  antena(g, M, 1.3, -3.2, cub, 2.2);
  antena(g, M, -1.3, -3.2, cub, 2.2);
  return normalizar(g, {torre: true});
};

/**
 * SPz Puma (PSM: Rheinmetall y KNDS), vehículo de combate de infantería de la Bundeswehr. 7,6 m, 3,9 m de ancho con el
 * blindaje de nivel C, ≈ 3,6 m de alto (PSM). Seis ruedas de rodaje con orugas de banda de goma y motriz delante,
 * enormes placas de blindaje en los costados (le dan su silueta de caja ancha), torre no tripulada plana y baja con el
 * cañón MK30-2/ABM de 30 mm en su caja, el lanzador de Spike (MELLS) a la izquierda y el PERI R17 del jefe.
 */
const puma = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  trenLlantas(g, M, {x: 1.42, ancho: 0.52, ruedas: Array.from({length: 6}, (_, i) => [-2.25 + i * 0.9, 0.45, 0.35] as Rueda3),
    motriz: [2.85, 0.84, 0.3], tensora: [-3.0, 0.7, 0.3], rodillos: [[-1.6, 1.04, 0.07], [0.2, 1.06, 0.07], [1.9, 1.04, 0.07]], paso: 0.11,
    grosor: 0.07});
  const cub = cascoCadenas(g, M, 'puma', {yr: -3.4, yf: 3.35, cub: 2.2, anchoInf: 2.3, ancho: 3.0, zg: 1.18, yg: 1.55, nariz: 1.45});
  // Blindaje de nivel C: losas gruesas de canto vivo a los costados, del borde de la oruga al techo.
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) cajaP(g, M.pintura, 0.24, 1.6, 0.98, s * 1.82, 2.4 - k * 1.65, 0.62, 1.3, 0.04);
    cajaP(g, M.pintura, 0.36, 6.5, 0.55, s * 1.72, -0.1, 1.6, 1.3, 0.05);
    lanzahumos(g, M, s * 1.6, 2.55, 2.12, 4, s * -0.2, s * -0.7, 0.45);
    marca(g, pais, numero('puma', pais), s, s * 1.945, -1.4, 1.2, 0.24);
  }
  cajaP(g, M.pintura, 3.5, 0.6, 0.42, 0, 3.0, 1.2, 1.2, 0.08);
  for (const s of [-1, 1]) pernosLosa(g, M, s * 1.94, [2.4, 0.75, -0.9, -2.55], 1.6, 0.62, 1.6);
  // Glacis: rejillas del motor (delante a la derecha) y la escotilla del conductor a la izquierda con sus periscopios;
  // ganchos a proa y popa, escotillas de techo y cofres en la popa.
  const gl = glacis(g, 3.39, 1.45, 1.55, 2.2);
  rejillaMarco(gl.s, M, 1.0, 0.9, 0.72, 0.15, 0.0);
  rejillaMarco(gl.s, M, 0.5, 0.35, 0.72, -0.55, 0.0);
  periscopiosFrente(gl.s, M, -0.8, -0.55, 0.02, 3);
  escotilla(g, M, -0.8, 2.0, 2.0, 0.27, 0);
  ganchos(g, M, 0.9, 3.42, 1.15, 1);
  ganchos(g, M, 0.9, -3.43, 0.88, -1);
  for (const s of [-1, 1]) {
    escotillaR(g, M, 0.6, 0.8, s * 0.6, -2.55, cub);
    cofre(g, M, 0.5, 0.32, 0.3, s * 1.15, -3.2, cub, true);
  }
  puertaTrasera(g, M, -3.41, 0.62, 1.3, 1.3);
  faros(g, M, 1.4, 3.32, 1.4);
  pilotos(g, M, 1.5, -3.42, 1.9);
  // Torre RCT30: losa baja de planta en cuña, caja del cañón en el eje y MELLS a la izquierda.
  const t = sub(g, 0.1, -0.3, cub);
  const base = sim([[0, 1.0], [0.55, 1.0], [1.0, 0.55], [1.0, -1.15], [0.86, -1.35], [0, -1.35]]);
  poner(t, loft('ph-puma-torre', [encoger(base, 0.97, 0.98), base, encoger(base, 0.86, 0.88, -1.35)], [-0.02, 0.08, 0.5]), M.pintura);
  const c = sub(t, 0, 0.95, 0.24);
  cajaP(c, M.pintura, 0.46, 0.8, 0.36, 0, -0.1, -0.18, 0, 0.1);
  autocanon(c, M, 'puma', 3.2, 0.036, true);
  bocaVCI(c, M, 3.2, 0.036);
  placaTecho(t, M, 1.3, 0.6, 0, -0.95, 0.5);
  const sp = sub(t, -1.12, -0.35, 0.3);
  cajaP(sp, M.pintura, 0.36, 1.5, 0.44, 0, 0, 0, 0, 0.1);
  for (const dz of [0.11, 0.33]) poner(sp, cilY(0.065, 0.02, 12), M.negro, 0, 0.76, dz);
  visor(t, M, 0.38, 0.4, 0.3, -0.45, 0.55, 0.48, 1);
  // PERI R17: periscopio alto del jefe a la derecha.
  poner(t, cilZ(0.17, 0.15, 0.35, 16), M.pintura, 0.55, -0.55, 0.48);
  cajaP(t, M.pintura, 0.4, 0.38, 0.32, 0.55, -0.55, 0.83, 0, 0.2);
  caja(t, M.vidrio, 0.28, 0.02, 0.16, 0.55, -0.35, 0.92);
  antena(g, M, 1.3, -3.0, cub, 2.0);
  antena(g, M, -1.3, -3.0, cub, 2.0);
  return normalizar(g, {torre: true});
};

/**
 * Panzerhaubitze 2000 (KNDS Deutschland). 11,67 m con el tubo, casco 7,87 m, 3,58 m de ancho, ≈ 3,4 m de alto
 * (KNDS; el alto varía entre 3,06 y 3,43 m según se mida). Motor delante con la motriz delante, siete ruedas de
 * rodaje, torre de caja enorme retrasada sobre la popa (voladizo atrás), cañón de 155 mm L/52 con el freno de boca
 * de «pimentero» y el soporte de viaje en el glacis.
 */
const pzh2000 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  trenLlantas(g, M, {x: 1.45, ancho: 0.55, ruedas: Array.from({length: 7}, (_, i) => [-2.95 + i * 0.93, 0.44, 0.33] as Rueda3),
    motriz: [3.5, 0.8, 0.3], tensora: [-3.7, 0.66, 0.3], rodillos: [[-2.2, 1.0, 0.075], [0.0, 1.02, 0.075], [2.2, 1.0, 0.075]], paso: 0.16});
  cascoCadenas(g, M, 'pzh', {yr: -3.95, yf: 3.92, cub: 1.62, anchoInf: 2.3, ancho: 3.3, zg: 1.1, yg: 2.5, nariz: 1.25});
  faldones(g, M, {x: 1.7, y0: -3.85, y1: 3.75, z0: 0.62, z1: 1.38, n: 7, pesados: 0, fino: 0.05});
  // Glacis: rejillas del motor (delante a la izquierda) enmarcadas, escotilla del conductor a la derecha con sus tres
  // periscopios, ganchos de remolque a proa y popa, pilotos y la puerta trasera de la tripulación bajo el voladizo.
  const gl = glacis(g, 3.96, 1.25, 2.5, 1.62);
  rejillaMarco(gl.s, M, 1.1, 0.75, -0.62, 0.05, 0.0);
  rejillaMarco(gl.s, M, 0.5, 0.4, -0.62, -0.62, 0.0);
  periscopiosFrente(gl.s, M, 0.8, -0.5, 0.02, 3);
  escotilla(g, M, 0.8, 2.75, 1.45, 0.28, 0);
  faros(g, M, 1.25, 3.9, 1.18);
  ganchos(g, M, 0.95, 3.97, 0.98, 1);
  ganchos(g, M, 0.95, -3.98, 0.82, -1);
  pilotos(g, M, 1.4, -3.97, 1.3);
  puertaTrasera(g, M, -3.97, 0.7, 1.0, 0.75);
  for (const s of [-1, 1]) cable(g, M, s * 1.66, -3.2, 1.6, 1.25);
  guardabarros(g, M, 1.45, 3.75, 1.15, 0.58, 0.42, 0.42);
  // Soporte de viaje del tubo, abatido sobre el glacis.
  for (const s of [-1, 1]) barra(g, M.liso, V(s * 0.4, 3.05, 1.35), V(s * 0.13, 3.35, 1.86), 0.05);
  cajaP(g, M.liso, 0.44, 0.16, 0.12, 0, 3.35, 1.82, 0, 0.2);
  // Torre: caja alta de frente inclinado, voladizo trasero sobre la popa, cajones y la escotilla de munición.
  const t = sub(g, 0, -1.55, 1.62);
  const r0 = sim([[0, 2.05], [1.5, 2.05], [1.62, 1.75], [1.62, -2.55], [1.5, -2.72], [0, -2.72]]);
  const r1 = sim([[0, 1.45], [1.42, 1.45], [1.55, 1.2], [1.58, -2.5], [1.45, -2.68], [0, -2.68]]);
  poner(t, loft('ph-pzh-torre', [encoger(r0, 0.97, 0.98), r0, r1], [0, 0.14, 1.58]), M.pintura);
  for (const s of [-1, 1]) {
    cofre(t, M, 0.24, 1.6, 0.42, s * 1.74, -1.4, 0.75);
    caja(t, M.liso, 0.03, 0.9, 0.85, s * 1.635, 0.3, 0.3);
    // Puerta lateral de la torre: bisagras y manilla; placas de blindaje de techo con sus pernos.
    for (const z of [0.42, 0.98]) cajaP(t, M.pavon, 0.05, 0.1, 0.12, s * 1.655, 0.72, z, 0, 0.2);
    caja(t, M.acero, 0.03, 0.14, 0.04, s * 1.66, -0.05, 0.7);
    placaTecho(t, M, 1.0, 0.62, s * 0.78, 0.48, 1.58);
    placaTecho(t, M, 1.0, 1.0, s * 0.75, -1.8, 1.58);
    // Asideros a lo largo de los costados y del frente de la torre, y el cofre de herramientas en la mejilla.
    for (const y of [-0.5, -2.2]) {
      barra(t, M.acero, V(s * 1.64, y - 0.3, 1.32), V(s * 1.64, y + 0.3, 1.32), 0.016, 5);
      for (const d of [-0.3, 0.3]) barra(t, M.acero, V(s * 1.6, y + d, 1.32), V(s * 1.645, y + d, 1.32), 0.016, 4);
    }
    barra(t, M.acero, V(s * 0.9, 1.53, 1.25), V(s * 1.3, 1.53, 1.25), 0.016, 5);
    cofre(t, M, 0.55, 0.3, 0.38, s * 1.05, 2.15, 0.02, true);
    lanzahumos(t, M, s * 1.45, 1.85, 1.15, 4, s * -0.1, s * -0.6, 0.4);
    marca(t, pais, numero('pzh2000', pais), s, s * 1.645, -0.8, 0.7, 0.26);
  }
  caja(t, M.liso, 0.9, 0.04, 0.8, 0.5, -2.73, 0.45);
  escotilla(t, M, 0.8, -0.2, 1.58, 0.36, 4);
  ametralladora(t, M, 0.8, -0.3, 1.72, 0);
  escotilla(t, M, -0.8, -0.6, 1.58, 0.3, 0);
  visor(t, M, 0.42, 0.42, 0.32, -0.75, 1.05, 1.58, 1);
  cesta(t, M, 2.4, 0.35, 0.3, 0, -2.95, 0.65, 33);
  const c = sub(t, 0, 2.0, 0.72);
  cajaP(c, M.pintura, 0.95, 0.6, 0.78, 0, 0.12, -0.39, 0, 0.1);
  for (const s of [-1, 1]) poner(c, cilY(0.12, 1.3, 12), M.liso, s * 0.34, -0.35, -0.22);
  canon(c, M, 'ph-pzh', 6.85, 0.1, [3.1, 3.9], {freno: false, funda: false, sensor: false, manguito: 0.65});
  // Freno de boca de «pimentero»: manguito perforado al final del tubo.
  const fb = sub(c, 0, 6.5, 0);
  poner(fb, tuboY('ph-pimentero', [[0, 0.1], [0.02, 0.165], [0.62, 0.165], [0.64, 0.12], [0.66, 0.0001]], 16), M.acero);
  const agujeros: number[][] = [];
  for (let i = 0; i < 6; i++) for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    agujeros.push([Math.cos(a) * 0.166, 0.08 + i * 0.09, Math.sin(a) * 0.166, 0, 0, 1]);
  }
  repetir(fb, memo('ph-agujero', () => new THREE.SphereGeometry(0.028, 6, 4)), M.negro, agujeros);
  antena(t, M, -1.3, -2.3, 1.58, 2.0);
  return normalizar(g, {torre: true, artilleria: true});
};

/**
 * K21 (Hanwha Aerospace), vehículo de combate de infantería del Ejército surcoreano. ≈ 6,9 m, ≈ 3,4 m de ancho, ≈ 2,6 m
 * de alto (Hanwha; redondeado). Casco anfibio alto de costados lisos con los flotadores en los faldones, seis ruedas de
 * rodaje y motriz delante, torre biplaza con el cañón K40 de 40 mm (camisa perforada) y el lanzador doble de misiles
 * Raybolt a un lado.
 */
const k21 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  trenLlantas(g, M, {x: 1.35, ancho: 0.5, ruedas: Array.from({length: 6}, (_, i) => [-2.2 + i * 0.86, 0.42, 0.32] as Rueda3),
    motriz: [2.75, 0.78, 0.28], tensora: [-2.95, 0.64, 0.28], rodillos: [[-1.5, 0.98, 0.07], [0.1, 1.0, 0.07], [1.7, 0.98, 0.07]], paso: 0.15});
  const cub = cascoCadenas(g, M, 'k21', {yr: -3.3, yf: 3.3, cub: 1.9, anchoInf: 2.15, ancho: 3.1, zg: 1.1, yg: 1.6, nariz: 1.3});
  // Flotadores: faldones gruesos y lisos a toda la longitud.
  for (const s of [-1, 1]) {
    cajaP(g, M.pintura, 0.2, 6.3, 0.78, s * 1.62, -0.05, 0.62, 1.3, 0.25);
    marca(g, pais, numero('k21', pais), s, s * 1.725, -1.6, 1.0, 0.22);
  }
  rejillaMarco(g, M, 0.85, 0.7, 0.85, 1.15, 1.9);
  escotilla(g, M, -0.75, 1.95, 1.75, 0.27, 3);
  ganchos(g, M, 0.85, 3.34, 1.02, 1);
  ganchos(g, M, 0.85, -3.33, 0.82, -1);
  for (const s of [-1, 1]) cofre(g, M, 0.4, 0.9, 0.3, s * 1.25, -1.75, 1.9);
  puertaTrasera(g, M, -3.31, 0.6, 1.25, 1.1);
  for (const s of [-1, 1]) trampilla(g, M, 0.6, 0.9, s * 0.45, -2.5, cub);
  faros(g, M, 1.15, 3.3, 1.22);
  pilotos(g, M, 1.4, -3.32, 1.7);
  // Tabla rompeolas plegada sobre el glacis.
  const gl = glacis(g, 3.25, 1.3, 1.65, 1.88);
  cajaP(gl.s, M.pintura, 2.6, gl.largo * 0.8, 0.06, 0, 0.0, 0.04, 0, 0.1);
  const t = torreVCI(g, M, 'k21', {y: -0.4, z: cub, yf: 1.1, yr: -1.4, w: 1.08, h: 0.72, cuna: 0.38, largo: 3.0, r: 0.045, humos: 4});
  bocaVCI(sub(t, 0, 1.04, 0.324), M, 3.0, 0.045);
  for (const s of [-1, 1]) placaAdd(t, M, 0.06, 0.8, 0.4, s * 1.1, -0.2, 0.12);
  const cam = sub(t, 0, 1.0, 0.32);
  poner(cam, tuboY('ph-k21-camisa', [[0.4, 0.095], [1.75, 0.095], [1.77, 0.065]], 14), M.pavon);
  const ml = sub(t, 1.2, -0.5, 0.25);
  cajaP(ml, M.pintura, 0.36, 1.3, 0.38, 0, 0, 0, 0, 0.1);
  for (const dz of [0.1, 0.29]) poner(ml, cilY(0.06, 0.02, 12), M.negro, 0, 0.66, dz);
  antena(g, M, 1.25, -2.95, cub, 2.0);
  return normalizar(g, {torre: true});
};

/**
 * Borsuk (Huta Stalowa Wola), nuevo vehículo de combate de infantería anfibio del Ejército polaco. ≈ 7,6 m, ≈ 3,6 m de
 * ancho, ≈ 3,4 m de alto con la torre (HSW; redondeado: 28–33 t según el blindaje). Casco alto de proa en cuña con la
 * tabla rompeolas, seis ruedas de rodaje con motriz delante, la torre no tripulada ZSSW-30 (Mk44 de 30 mm y lanzador
 * doble de Spike) y rampa trasera.
 */
const borsuk = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  trenLlantas(g, M, {x: 1.42, ancho: 0.53, ruedas: Array.from({length: 6}, (_, i) => [-2.45 + i * 0.94, 0.44, 0.34] as Rueda3),
    motriz: [3.05, 0.82, 0.3], tensora: [-3.25, 0.68, 0.3], rodillos: [[-1.7, 1.02, 0.07], [0.2, 1.04, 0.07], [2.0, 1.02, 0.07]], paso: 0.15});
  const cub = cascoCadenas(g, M, 'borsuk', {yr: -3.7, yf: 3.7, cub: 2.22, anchoInf: 2.25, ancho: 3.35, zg: 1.2, yg: 1.95, nariz: 1.42});
  faldones(g, M, {x: 1.7, y0: -3.6, y1: 3.5, z0: 0.62, z1: 1.5, n: 6, pesados: 6, grueso: 0.1});
  const gl = glacis(g, 3.72, 1.42, 1.95, 2.22);
  cajaP(gl.s, M.pintura, 2.9, gl.largo * 0.85, 0.06, 0, 0.02, 0.04, 0, 0.1);
  rejillaMarco(g, M, 0.9, 1.0, 0.9, 1.25, 2.22);
  escotilla(g, M, -0.8, 2.15, 2.05, 0.27, 3);
  ganchos(g, M, 0.9, 3.74, 1.1, 1);
  ganchos(g, M, 0.9, -3.73, 0.88, -1);
  for (const s of [-1, 1]) {
    escotillaR(g, M, 0.6, 0.75, s * 0.6, -2.7, 2.22);
    cofre(g, M, 0.45, 0.32, 0.3, s * 1.2, -3.35, 2.22, true);
  }
  puertaTrasera(g, M, -3.71, 0.62, 1.35, 1.3);
  faros(g, M, 1.25, 3.68, 1.3);
  pilotos(g, M, 1.45, -3.72, 1.95);
  for (const s of [-1, 1]) {
    cable(g, M, s * 1.55, -3.2, -1.0, cub + 0.02);
    marca(g, pais, numero('borsuk', pais), s, s * 1.79, -2.0, 1.22, 0.22);
    lanzahumos(g, M, s * 1.5, 1.6, 2.15, 3, s * -0.2, s * -0.7, 0.45);
  }
  // ZSSW-30 (la misma torre del Rosomak).
  const t = sub(g, 0, -0.6, cub);
  const base = sim([[0, 1.0], [0.42, 1.0], [0.95, 0.6], [1.0, -0.85], [0.85, -1.15], [0, -1.2]]);
  poner(t, loft('ph-borsuk-zssw', [base, encoger(base, 0.78, 0.82, -1.2)], [0, 0.52]), M.pintura);
  const c = sub(t, 0, 0.9, 0.28);
  cajaP(c, M.pintura, 0.4, 0.3, 0.3, 0, 0.05, -0.15, 0, 0.12);
  autocanon(c, M, 'borsuk', 3.1, 0.036, true);
  bocaVCI(c, M, 3.1, 0.036);
  placaTecho(t, M, 1.1, 0.6, 0, -0.75, 0.52);
  const sp = sub(t, -0.95, -0.2, 0.25);
  cajaP(sp, M.pintura, 0.34, 1.3, 0.4, 0, 0, 0, 0, 0.1);
  for (const dz of [0.1, 0.3]) poner(sp, cilY(0.06, 0.02, 12), M.negro, 0, 0.66, dz);
  visor(t, M, 0.3, 0.32, 0.28, 0.45, 0.45, 0.52, 1);
  panoramico(t, M, 0.45, -0.55, 0.52, 0.42, 0.13);
  antena(g, M, 1.3, -3.3, cub, 2.0);
  antena(g, M, -1.3, -3.3, cub, 2.0);
  return normalizar(g, {torre: true});
};

/**
 * Bionix II (ST Engineering), vehículo de combate de infantería del Ejército de Singapur. ≈ 6,9 m, ≈ 2,7 m de ancho,
 * ≈ 2,6 m de alto (ST Engineering; redondeado). Casco bajo y compacto con cinco ruedas de rodaje y motriz delante,
 * placas de blindaje adicional atornilladas, torre biplaza con el Bushmaster II de 30 mm y lanzagranadas, puerta
 * trasera.
 */
const bionix = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  trenLlantas(g, M, {x: 1.12, ancho: 0.46, ruedas: Array.from({length: 5}, (_, i) => [-2.15 + i * 1.03, 0.4, 0.33] as Rueda3),
    motriz: [2.7, 0.74, 0.27], tensora: [-2.95, 0.62, 0.27], rodillos: [[-1.2, 0.96, 0.07], [1.2, 0.96, 0.07]], paso: 0.15});
  const cub = cascoCadenas(g, M, 'bionix', {yr: -3.25, yf: 3.3, cub: 1.72, anchoInf: 1.8, ancho: 2.62, zg: 1.02, yg: 1.85, nariz: 1.2});
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) modulo(g, M, 0.08, 1.2, 0.62, s * 1.35, 2.5 - k * 1.25, 0.6);
  const gl = glacis(g, 3.34, 1.2, 1.85, 1.72);
  rejillaMarco(gl.s, M, 0.8, 0.8, 0.6, 0.1, 0.0);
  periscopiosFrente(gl.s, M, -0.6, -0.45, 0.02, 3);
  escotilla(g, M, -0.6, 2.2, 1.55, 0.26, 0);
  ganchos(g, M, 0.75, 3.35, 0.95, 1);
  ganchos(g, M, 0.75, -3.27, 0.8, -1);
  puertaTrasera(g, M, -3.26, 0.6, 1.1, 1.0);
  for (const s of [-1, 1]) trampilla(g, M, 0.55, 0.85, s * 0.42, -2.45, cub);
  faros(g, M, 1.0, 3.28, 1.12);
  pilotos(g, M, 1.15, -3.27, 1.55);
  guardabarros(g, M, 1.12, 3.15, 1.05, 0.48, 0.38, 0.4);
  const t = torreVCI(g, M, 'bionix', {y: -0.3, z: cub, yf: 0.95, yr: -1.25, w: 0.98, h: 0.68, cuna: 0.35, largo: 2.6, r: 0.034, humos: 4});
  cesta(t, M, 1.4, 0.3, 0.25, 0, -1.4, 0.2, 51);
  bocaVCI(sub(t, 0, 0.89, 0.306), M, 2.6, 0.034);
  for (const s of [-1, 1]) placaAdd(t, M, 0.06, 0.7, 0.36, s * 1.0, -0.3, 0.12);
  for (const s of [-1, 1]) marca(g, pais, numero('bionix', pais), s, s * 1.4, -1.9, 1.0, 0.2);
  antena(g, M, 1.05, -2.9, cub, 2.0);
  return normalizar(g, {torre: true});
};

/**
 * Hunter AFV (ST Engineering), el primer blindado digital del Ejército de Singapur (2019). ≈ 6,9 m, ≈ 3,4 m de ancho,
 * ≈ 3,3 m de alto (estimado; 29,5 t). Casco alto de proa en cuña, seis ruedas de rodaje con orugas de banda de goma y
 * motriz delante, módulos de blindaje en los costados, torre no tripulada UT30 Mk2 con el Mk44 de 30 mm y un Spike a
 * cada lado.
 */
const hunterAfv = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  trenLlantas(g, M, {x: 1.32, ancho: 0.5, ruedas: Array.from({length: 6}, (_, i) => [-2.25 + i * 0.86, 0.43, 0.33] as Rueda3),
    motriz: [2.8, 0.8, 0.29], tensora: [-2.95, 0.66, 0.29], rodillos: [[-1.5, 1.0, 0.07], [0.2, 1.02, 0.07], [1.85, 1.0, 0.07]], paso: 0.11,
    grosor: 0.07});
  const cub = cascoCadenas(g, M, 'hunterafv', {yr: -3.35, yf: 3.4, cub: 2.15, anchoInf: 2.1, ancho: 3.1, zg: 1.15, yg: 1.7, nariz: 1.42});
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) modulo(g, M, 0.1, 1.25, 0.88, s * 1.6, 2.55 - k * 1.3, 0.6);
  const gl = glacis(g, 3.44, 1.42, 1.7, 2.15);
  rejillaMarco(gl.s, M, 0.95, 0.85, 0.7, 0.15, 0.0);
  rejillaMarco(gl.s, M, 0.5, 0.35, 0.7, -0.6, 0.0);
  periscopiosFrente(gl.s, M, -0.75, -0.55, 0.02, 3);
  escotilla(g, M, -0.75, 1.95, 2.0, 0.27, 0);
  ganchos(g, M, 0.85, 3.45, 1.1, 1);
  ganchos(g, M, 0.85, -3.38, 0.86, -1);
  for (const s of [-1, 1]) escotillaR(g, M, 0.6, 0.75, s * 0.6, -2.6, cub);
  puertaTrasera(g, M, -3.36, 0.62, 1.3, 1.3);
  faros(g, M, 1.2, 3.38, 1.32);
  pilotos(g, M, 1.4, -3.37, 1.9);
  const t = sub(g, 0, -0.5, cub);
  const base = sim([[0, 0.95], [0.4, 0.95], [0.9, 0.55], [0.95, -0.9], [0.8, -1.15], [0, -1.2]]);
  poner(t, loft('ph-ut30', [base, encoger(base, 0.8, 0.84, -1.2)], [0, 0.5]), M.pintura);
  const c = sub(t, 0, 0.85, 0.27);
  cajaP(c, M.pintura, 0.4, 0.32, 0.3, 0, 0.05, -0.15, 0, 0.12);
  autocanon(c, M, 'ut30', 3.0, 0.036, true);
  bocaVCI(c, M, 3.0, 0.036);
  placaTecho(t, M, 1.0, 0.55, 0, -0.75, 0.5);
  for (const s of [-1, 1]) {
    const sp = sub(t, s * 0.95, -0.25, 0.22);
    cajaP(sp, M.pintura, 0.24, 1.3, 0.26, 0, 0, 0, 0, 0.1);
    poner(sp, cilY(0.065, 0.02, 12), M.negro, 0, 0.66, 0.13);
    marca(g, pais, numero('hunter', pais), s, s * 1.655, -1.9, 1.2, 0.2);
    lanzahumos(g, M, s * 1.4, 1.75, 2.08, 3, s * -0.2, s * -0.7, 0.45);
  }
  visor(t, M, 0.3, 0.32, 0.28, 0.45, 0.4, 0.5, 1);
  panoramico(t, M, -0.45, -0.6, 0.5, 0.42, 0.13);
  antena(g, M, 1.25, -3.0, cub, 2.0);
  return normalizar(g, {torre: true});
};

/**
 * Ramses II (Egipto, con Teledyne): el T-54/T-55 remotorizado y con el tren de rodaje nuevo de seis ruedas de rodaje
 * con rodillos de retorno (el T-54 tiene cinco ruedas grandes sin ellos), cañón M68 de 105 mm con funda y evacuador,
 * telémetro láser sobre el manto y faldones. ≈ 9,2 m con el cañón, ≈ 3,3 m de ancho, ≈ 2,4 m de alto (estimado:
 * sobre las cotas del T-55 y fotos del desfile).
 */
const ramses2 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  trenLlantas(g, M, {x: 1.32, ancho: 0.58, ruedas: Array.from({length: 6}, (_, i) => [-2.25 + i * 0.84, 0.42, 0.33] as Rueda3),
    motriz: [-3.05, 0.68, 0.3], tensora: [2.9, 0.58, 0.28], rodillos: [[-1.7, 0.95, 0.075], [0.0, 0.97, 0.075], [1.7, 0.95, 0.075]],
    paso: 0.16});
  cascoSovietico(g, M, 'ramses', -3.25, 3.25, 1.4);
  faldones(g, M, {x: 1.6, y0: -3.1, y1: 3.0, z0: 0.66, z1: 1.08, n: 6, pesados: 0, fino: 0.04});
  for (const s of [-1, 1]) bidon(g, M, s * 0.55, -3.5, 1.15);
  // Escotilla del conductor con su periscopio en el glacis, ganchos de remolque y cable en el costado.
  const gl = glacis(g, 3.27, 0.92, 1.7, 1.4);
  escotilla(gl.s, M, 0, -0.45, 0.0, 0.26, 0);
  periscopiosFrente(gl.s, M, 0, -0.45, 0.02, 1);
  ganchos(g, M, 0.75, 3.28, 0.8, 1);
  ganchos(g, M, 0.75, -3.27, 0.7, -1);
  cable(g, M, 1.17, -2.2, 1.2, 1.2);
  // Torre de fundición en cúpula (la del T-54).
  const t = sub(g, 0, 0.55, 1.4);
  const an = [ovalo(28, 1.05, 1.12, 1.08, 2.3), ovalo(28, 1.1, 1.18, 1.14, 2.3), ovalo(28, 1.02, 1.08, 1.1, 2.2), ovalo(28, 0.82, 0.86, 0.95, 2.1),
    ovalo(28, 0.5, 0.52, 0.62, 2.0)];
  poner(t, loft('ph-ramses-torre', an, [-0.02, 0.1, 0.36, 0.62, 0.8]), M.pintura);
  const c = sub(t, 0, 0.95, 0.42);
  bota(c, M, 0.28, 0.12, 0.45);
  canon(c, M, 'ph-m68', 5.1, 0.075, [2.4, 2.9], {manguito: 0.45});
  // Telémetro láser (caja) sobre el manto, cúpula del jefe con ametralladora y proyector.
  cajaP(t, M.pintura, 0.36, 0.42, 0.26, 0.42, 0.7, 0.66, 0, 0.12);
  caja(t, M.vidrio, 0.22, 0.02, 0.12, 0.42, 0.92, 0.74);
  escotilla(t, M, -0.42, -0.1, 0.74, 0.34, 3);
  ametralladora(t, M, -0.42, -0.2, 0.88, 0.1);
  escotilla(t, M, 0.4, -0.35, 0.72, 0.28, 0);
  cofre(t, M, 1.4, 0.3, 0.32, 0, -1.08, 0.2, true);
  // Asideros a los lados de la cúpula y placas de blindaje añadido en los frentes de la torre.
  for (const s of [-1, 1]) {
    barra(t, M.acero, V(s * 0.95, -0.4, 0.45), V(s * 0.95, 0.3, 0.45), 0.016, 5);
    placaAdd(t, M, 0.08, 0.5, 0.3, s * 0.92, 0.55, 0.15);
  }
  antena(t, M, -0.7, -0.75, 0.74, 2.0);
  for (const s of [-1, 1]) marca(t, pais, numero('ramses', pais), s, s * 1.1, -0.2, 0.38, 0.2);
  return normalizar(g, {torre: true});
};

// ── Ruedas ───────────────────────────────────────────────────────────────────────

/**
 * Type 16 MCV (Mitsubishi Heavy Industries), cazacarros 8×8 de la Fuerza Terrestre de Autodefensa de Japón. 8,45 m con
 * el cañón, 2,98 m de ancho, 2,87 m de alto (JGSDF). Cuatro ejes casi equidistantes, motor delante a la derecha,
 * torre en punta de la familia del Type 10 con el cañón de 105 mm L/52 (funda, evacuador y freno de boca), cajones a
 * los costados de la torre y lanzagranadas. Pintura de bandas verde y pardo.
 */
const type16 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.56;
  const ys = [2.15, 0.85, -0.7, -2.0];
  ejes(g, M, ys, R, 0.36, 1.13);
  cuerpo(g, M, 'ph-type16', [{z: 0.48, yF: 2.75, yR: -2.75, w: 0.85}, {z: 1.0, yF: 3.25, yR: -3.2, w: 1.24, cf: 0.4}, {z: 1.55, yF: 3.05,
    yR: -3.2, w: 1.42, cf: 0.25}, {z: 1.85, yF: 2.0, yR: -3.15, w: 1.36, cf: 0.2}]);
  faldillas(g, M, ys, R, 1.13);
  rejillaMarco(g, M, 0.8, 0.8, 0.55, 2.3, 1.85);
  detallesRuedas(g, M, {yf: 3.27, yr: -3.22, zf: 1.15, zr: 1.6, w: 1.24, techo: 1.89, conductor: [-0.6, 2.2], rampa: false});
  ctis(g, M, ys, R, 1.13, 0.36);
  ganchos(g, M, 0.7, -3.24, 1.05, -1);
  for (const s of [-1, 1]) {
    cofre(g, M, 0.34, 1.0, 0.3, s * 1.05, -2.55, 1.85);
    espejo(g, M, s, s * 1.32, 2.75, 1.75);
  }
  caja(g, M.liso, 0.8, 0.05, 0.85, 0, -3.23, 0.85);
  const t = sub(g, 0, -0.55, 1.85);
  const base = sim([[0, 1.45], [0.35, 1.45], [1.15, 0.75], [1.28, 0.1], [1.28, -1.4], [1.15, -1.75], [0, -1.8]]);
  poner(t, loft('ph-type16-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.86, 0.88, -1.8)], [-0.02, 0.1, 0.72]), M.pintura);
  for (const s of [-1, 1]) {
    cofre(t, M, 0.22, 1.5, 0.4, s * 1.36, -0.75, 0.15);
    placaAdd(t, M, 0.06, 0.7, 0.34, s * 1.27, 0.35, 0.18);
    lanzahumos(t, M, s * 1.15, 0.55, 0.52, 4, s * -0.2, s * -0.8, 0.45);
    marca(g, pais, numero('type16', pais), s, s * 1.43, -1.5, 1.3, 0.2);
  }
  const c = sub(t, 0, 1.35, 0.42);
  cajaP(c, M.pintura, 0.58, 0.42, 0.44, 0, 0.15, -0.22, 0, 0.1);
  canon(c, M, 'ph-type16', 4.75, 0.07, [1.9, 2.4], {manguito: 0.5, freno: true});
  lumbreras(c, M, 4.75, 0.07);
  visor(t, M, 0.4, 0.42, 0.3, -0.6, 0.45, 0.7, 2);
  panoramico(t, M, 0.6, -0.35, 0.72, 0.5, 0.16);
  escotilla(t, M, 0.6, -0.95, 0.72, 0.3, 2);
  ametralladora(t, M, 0.6, -1.05, 0.8, 0.1);
  antena(t, M, -0.95, -1.6, 0.72, 2.0);
  return normalizar(g, {torre: true, ruedas: true});
};

/**
 * VBM Freccia (Iveco–Leonardo), vehículo de combate de infantería 8×8 del Ejército italiano sobre el casco del
 * Centauro. 8,56 m, 2,99 m de ancho, 3,18 m de alto con la torre (cifras publicadas: varían ±0,1 m entre fuentes).
 * Proa en cuña con el motor delante, ejes en dos parejas, compartimento de tropa alto con rampa trasera, torre
 * Hitfist Plus con el cañón de 25 mm y un lanzador de Spike a cada lado.
 */
const freccia = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.6;
  const ys = [2.85, 1.5, -1.25, -2.6];
  ejes(g, M, ys, R, 0.38, 1.17);
  cuerpo(g, M, 'ph-freccia', [{z: 0.5, yF: 3.5, yR: -3.85, w: 0.88}, {z: 1.1, yF: 4.25, yR: -4.2, w: 1.28, cf: 0.45}, {z: 1.75, yF: 4.0,
    yR: -4.2, w: 1.45, cf: 0.28}, {z: 2.25, yF: 2.7, yR: -4.15, w: 1.32, cf: 0.2}]);
  faldillas(g, M, ys, R, 1.17);
  const glF = glacis(g, 4.0, 1.75, 2.7, 2.25);
  rejillaMarco(glF.s, M, 0.9, 0.8, -0.6, 0.05, 0.0);
  detallesRuedas(g, M, {yf: 4.28, yr: -4.22, zf: 1.25, zr: 1.95, w: 1.28, techo: 2.29, conductor: [0.62, 2.6]});
  ctis(g, M, ys, R, 1.17, 0.38);
  ganchos(g, M, 0.7, -4.24, 1.15, -1);
  for (const s of [-1, 1]) {
    for (const y of [2.2, -1.9, -3.4]) placaAdd(g, M, 0.07, 0.9, 0.42, s * 1.47, y, 1.22);
    espejo(g, M, s, s * 1.42, 3.4, 2.0);
    escotillaR(g, M, 0.55, 0.7, s * 0.6, -2.3, 2.25);
  }
  for (const s of [-1, 1]) {
    periscopios(g, M, s * 1.32, [-1.4, -2.3, -3.2], 2.2);
    for (const y of [2.15, -1.9]) caja(g, M.sombra, 0.06, 0.6, 0.35, s * 1.4, y, 0.85);
    marca(g, pais, numero('freccia', pais), s, s * 1.47, 0.2, 1.6, 0.22);
  }
  trampilla(g, M, 0.9, 0.9, 0, -3.3, 2.25);
  const t = sub(g, 0, 0.0, 2.25);
  const base = sim([[0, 1.0], [0.45, 1.0], [0.95, 0.55], [1.0, -0.8], [0.85, -1.1], [0, -1.15]]);
  poner(t, loft('ph-hitfist', [encoger(base, 0.97, 0.98), base, encoger(base, 0.8, 0.84, -1.15)], [-0.02, 0.08, 0.6]), M.pintura);
  const c = sub(t, 0, 0.95, 0.3);
  cajaP(c, M.pintura, 0.46, 0.32, 0.34, 0, 0.05, -0.17, 0, 0.12);
  autocanon(c, M, 'hitfist', 2.8, 0.032, true);
  bocaVCI(c, M, 2.8, 0.032);
  for (const s of [-1, 1]) {
    const sp = sub(t, s * 1.08, -0.3, 0.3);
    cajaP(sp, M.pintura, 0.26, 1.3, 0.28, 0, 0, 0, 0, 0.1);
    poner(sp, cilY(0.065, 0.02, 12), M.negro, 0, 0.66, 0.14);
    lanzahumos(t, M, s * 0.92, 0.5, 0.42, 3, s * -0.2, s * -0.8, 0.45);
  }
  visor(t, M, 0.34, 0.36, 0.28, -0.5, 0.45, 0.6, 1);
  panoramico(t, M, 0.5, -0.55, 0.6, 0.44, 0.14);
  antena(g, M, 1.15, -3.8, 2.25, 2.0);
  antena(g, M, -1.15, -3.8, 2.25, 2.0);
  return normalizar(g, {torre: true, ruedas: true});
};

/**
 * VBCI (Nexter–Renault Trucks Defense, hoy KNDS France y Arquus), vehículo de combate de infantería 8×8 del Ejército
 * francés. 7,6 m, 2,98 m de ancho, ≈ 3,0 m de alto con la torre (KNDS). Casco alto de costados casi verticales con
 * cajones, conductor delante a la izquierda y motor a la derecha, ejes en dos parejas, torre monoplaza Dragar con el
 * cañón M811 de 25 mm y rampa trasera.
 */
const vbci = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.6;
  const ys = [2.55, 1.2, -1.05, -2.45];
  ejes(g, M, ys, R, 0.38, 1.15);
  cuerpo(g, M, 'ph-vbci', [{z: 0.5, yF: 3.2, yR: -3.45, w: 0.88}, {z: 1.05, yF: 3.8, yR: -3.8, w: 1.3, cf: 0.4}, {z: 1.85, yF: 3.6,
    yR: -3.8, w: 1.42, cf: 0.25}, {z: 2.32, yF: 2.35, yR: -3.75, w: 1.33, cf: 0.18}]);
  faldillas(g, M, ys, R, 1.15);
  const glV = glacis(g, 3.6, 1.85, 2.35, 2.32);
  rejillaMarco(glV.s, M, 0.9, 0.85, 0.6, 0.0, 0.0);
  detallesRuedas(g, M, {yf: 3.83, yr: -3.83, zf: 1.2, zr: 2.0, w: 1.3, techo: 2.36, conductor: [-0.62, 2.35]});
  ctis(g, M, ys, R, 1.15, 0.38);
  ganchos(g, M, 0.7, -3.85, 1.15, -1);
  for (const s of [-1, 1]) {
    espejo(g, M, s, s * 1.4, 3.1, 2.1);
    escotillaR(g, M, 0.55, 0.7, s * 0.6, -2.0, 2.32);
    cofre(g, M, 0.3, 0.32, 0.28, s * 1.0, -3.55, 2.32, true);
  }
  for (const s of [-1, 1]) {
    cajaP(g, M.pintura, 0.2, 2.3, 0.45, s * 1.48, -1.85, 1.75, 0, 0.1);
    periscopios(g, M, s * 1.33, [-1.0, -2.0, -3.0], 2.28);
    for (const y of [1.85, -1.75]) caja(g, M.sombra, 0.06, 0.55, 0.35, s * 1.37, y, 0.85);
    marca(g, pais, numero('vbci', pais), s, s * 1.445, 0.3, 1.55, 0.22);
  }
  trampilla(g, M, 0.9, 0.9, 0, -2.9, 2.32);
  const t = sub(g, 0, 0.3, 2.32);
  const base = sim([[0, 0.85], [0.4, 0.85], [0.82, 0.5], [0.85, -0.7], [0.72, -0.95], [0, -1.0]]);
  poner(t, loft('ph-dragar', [encoger(base, 0.97, 0.98), base, encoger(base, 0.82, 0.86, -1.0)], [-0.02, 0.08, 0.62]), M.pintura);
  const c = sub(t, 0, 0.8, 0.32);
  cajaP(c, M.pintura, 0.42, 0.3, 0.32, 0, 0.05, -0.16, 0, 0.12);
  autocanon(c, M, 'm811', 2.75, 0.032, false);
  bocaVCI(c, M, 2.75, 0.032);
  for (const s of [-1, 1]) placaAdd(t, M, 0.05, 0.6, 0.3, s * 0.86, -0.3, 0.12);
  visor(t, M, 0.34, 0.36, 0.3, -0.42, 0.35, 0.62, 1);
  escotilla(t, M, 0.38, -0.45, 0.62, 0.28, 2);
  for (const s of [-1, 1]) lanzahumos(t, M, s * 0.78, 0.35, 0.42, 3, s * -0.2, s * -0.8, 0.45);
  antena(g, M, 1.15, -3.4, 2.32, 2.0);
  antena(g, M, -1.15, -3.4, 2.32, 2.0);
  return normalizar(g, {torre: true, ruedas: true});
};

/**
 * VBMR Griffon (KNDS France, Arquus y Thales), transporte blindado 6×6 del programa Scorpion. ≈ 7,8 m, 2,5 m de ancho,
 * ≈ 3,4 m de alto con la estación de armas (DGA; redondeado). Morro alto con el gran parabrisas blindado de dos
 * hojas y ventanas laterales en la cabina, un eje delante y dos atrás, caja de tropa alta, puerta trasera y la
 * estación remota Protector con ametralladora de 12,7 mm y el detector acústico Pilar.
 */
const griffon = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.6;
  const ys = [2.45, -1.15, -2.55];
  ejes(g, M, ys, R, 0.4, 1.0);
  cuerpo(g, M, 'ph-griffon', [{z: 0.55, yF: 3.2, yR: -3.55, w: 0.86}, {z: 1.15, yF: 3.85, yR: -3.85, w: 1.2, cf: 0.3}, {z: 1.75, yF: 3.6,
    yR: -3.85, w: 1.25, cf: 0.2}, {z: 2.15, yF: 2.95, yR: -3.85, w: 1.24, cf: 0.25}, {z: 2.72, yF: 2.4, yR: -3.8, w: 1.15, cf: 0.25}]);
  faldillas(g, M, ys, R, 1.0);
  // Parabrisas blindado de dos hojas en el plano inclinado del frente y ventanas laterales de la cabina.
  const gl = glacis(g, 3.0, 2.12, 2.42, 2.7);
  for (const s of [-1, 1]) {
    caja(gl.s, M.pavon, 0.98, 0.6, 0.03, s * 0.52, 0, 0.01);
    caja(gl.s, M.vidrio, 0.9, 0.52, 0.02, s * 0.52, 0, 0.035);
    ventana(g, M, 0.7, 0.42, s * 1.22, 2.2, 2.08);
    for (const y of [-0.5, -1.6, -2.7]) {
      caja(g, M.pavon, 0.04, 0.32, 0.26, s * 1.23, y, 2.1);
      caja(g, M.vidrio, 0.02, 0.24, 0.18, s * 1.25, y, 2.14);
    }
    marca(g, pais, numero('griffon', pais), s, s * 1.235, 0.6, 1.55, 0.22);
    for (const y of [2.45]) caja(g, M.sombra, 0.06, 0.6, 0.35, s * 1.18, y, 0.95);
  }
  caja(g, M.rejilla, 0.7, 0.04, 0.5, 0, 3.86, 1.35);
  detallesRuedas(g, M, {yf: 3.88, yr: -3.88, zf: 1.3, zr: 2.2, w: 1.2, techo: 2.76, conductor: [-0.45, 1.9], rampa: false});
  ctis(g, M, ys, R, 1.0, 0.4);
  ganchos(g, M, 0.6, -3.9, 0.95, -1);
  for (const s of [-1, 1]) {
    faroAro(g, M, s * 0.62, 3.88, 1.55, 0.08);
    espejo(g, M, s, s * 1.22, 2.75, 2.45);
    peldanos(g, M, s * 1.05, -3.6, 0.95, 2, 0);
    // Placas de blindaje añadido de la caja de tropa y la puerta lateral del jefe de pieza.
    for (const y of [-0.5, -2.0]) placaAdd(g, M, 0.06, 1.2, 0.5, s * 1.27, y, 1.2);
  }
  for (const s of [-1, 1]) cofre(g, M, 0.5, 0.35, 0.3, s * 0.65, -3.5, 2.72, true);
  rejillaMarco(g, M, 0.7, 0.6, 0.55, 1.6, 2.72);
  caja(g, M.liso, 1.1, 0.05, 1.6, 0, -3.89, 0.95);
  caja(g, M.vidrio, 0.2, 0.02, 0.14, 0.3, -3.92, 2.2);
  rws(g, M, 0.2, -0.3, 2.72, 1.0);
  // Pilar (detector acústico de disparos): mástil corto con su cabeza esférica.
  poner(g, cilZ(0.03, 0.03, 0.5, 8), M.pavon, -0.8, -2.8, 2.72);
  poner(g, memo('ph-pilar', () => new THREE.SphereGeometry(0.11, 12, 8)), M.liso, -0.8, -2.8, 3.25);
  for (const s of [-1, 1]) lanzahumos(g, M, s * 0.95, 1.9, 2.72, 3, s * -0.2, s * -0.7, 0.45);
  antena(g, M, 1.0, -3.5, 2.72, 2.0);
  return normalizar(g, {ruedas: true});
};

/**
 * Detalle de carrocería de un 4×4 protegido (MRAP): faros con aro, juntas de puertas con bisagras y manillas,
 * peldaños bajo cada puerta, retrovisores en brazo, ganchos a proa y popa, barandilla de techo y bisagras de la
 * puerta trasera. `hw`: semiancho del costado a la altura de las puertas.
 */
const detalleMRAP = (g: THREE.Object3D, M: Mats, o: {hw: number; yF: number; yR: number; faros: P2; espejo: P2; puertas: number[]; lp: number;
  zp0: number; zp1: number; ganchos: [number, number, number]; techo?: [number, number, number, number]}) => {
  for (const s of [-1, 1]) {
    faroAro(g, M, s * o.faros[0], o.yF, o.faros[1], 0.09);
    const xc = s * (o.hw + 0.006);
    for (const y1 of o.puertas) {
      const y0 = y1 - o.lp;
      for (const y of [y0, y1]) caja(g, M.negro, 0.012, 0.022, o.zp1 - o.zp0, xc, y, o.zp0);
      caja(g, M.negro, 0.012, o.lp, 0.022, xc, (y0 + y1) / 2, o.zp1);
      for (const z of [o.zp0 + 0.2, o.zp1 - 0.25]) cajaP(g, M.pavon, 0.05, 0.1, 0.14, xc + s * 0.012, y1 - 0.04, z, 0, 0.2);
      caja(g, M.acero, 0.035, 0.16, 0.04, xc + s * 0.015, y0 + 0.2, (o.zp0 + o.zp1) / 2);
      peldanos(g, M, s * (o.hw - 0.08), (y0 + y1) / 2, o.zp0, 1, 0);
    }
    espejo(g, M, s, s * o.hw, o.espejo[0], o.espejo[1]);
  }
  ganchos(g, M, o.ganchos[0], o.yF + 0.02, o.ganchos[1], 1);
  ganchos(g, M, o.ganchos[0], o.yR - 0.02, o.ganchos[2], -1);
  if (o.techo) {
    const [w, y0, y1, z] = o.techo;
    for (const s of [-1, 1]) {
      barra(g, M.pavon, V(s * w, y0, z + 0.12), V(s * w, y1, z + 0.12), 0.02, 6);
      for (const y of [y0, (y0 + y1) / 2, y1]) barra(g, M.pavon, V(s * w, y, z), V(s * w, y, z + 0.12), 0.02, 5);
    }
  }
};

/**
 * Bushmaster PMV (Thales Australia), vehículo protegido 4×4 del Ejército australiano (también en el Reino Unido,
 * Países Bajos, Japón, Indonesia y Ucrania). 7,18 m, 2,48 m de ancho, 2,65 m de alto (Thales). Capó del motor
 * delante, parabrisas de dos hojas, caja de tropa alta en V con ventanas blindadas a los costados, puerta trasera
 * con su ventanilla y escotillas de techo con la ametralladora.
 */
const bushmaster = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.6;
  const ys = [2.15, -1.75];
  ejes(g, M, ys, R, 0.42, 0.95);
  // Casco en V (bajo) y carrocería de perfil extruido: capó inclinado, parabrisas, techo largo y popa vertical.
  cuerpo(g, M, 'ph-bushmaster-v', [{z: 0.42, yF: 2.2, yR: -3.2, w: 0.45}, {z: 0.98, yF: 3.4, yR: -3.55, w: 1.15, cf: 0.2}]);
  poner(g, perfil('ph-bushmaster', [[-3.58, 0.95], [3.45, 0.95], [3.58, 1.12], [3.55, 1.45], [2.2, 1.68], [1.75, 2.55], [-3.5, 2.6],
    [-3.6, 2.45]], 2.48, 0.06, 1.4), M.pintura);
  // Parabrisas de dos hojas en el plano inclinado.
  const gl = glacis(g, 2.2, 1.68, 1.75, 2.55);
  for (const s of [-1, 1]) {
    caja(gl.s, M.pavon, 1.0, gl.largo * 0.82, 0.03, s * 0.55, 0, 0.05);
    caja(gl.s, M.vidrio, 0.9, gl.largo * 0.72, 0.02, s * 0.55, 0, 0.075);
  }
  for (const s of [-1, 1]) {
    for (const y of [1.2, -0.2, -1.2, -2.2]) ventana(g, M, 0.48, 0.42, s * 1.24, y, 1.95);
    guardabarros(g, M, 1.0, 2.15, 1.25, 0.55, 1.4, 0.05);
    marca(g, pais, numero('bushmaster', pais), s, s * 1.245, -2.9, 1.55, 0.2);
    caja(g, M.liso, 0.3, 1.6, 0.36, s * 1.2, -0.3, 0.98);
  }
  caja(g, M.rejilla, 1.1, 0.04, 0.32, 0, 3.6, 1.2);
  pilotos(g, M, 1.1, -3.6, 1.6);
  detalleMRAP(g, M, {hw: 1.24, yF: 3.57, yR: -3.6, faros: [0.88, 1.36], espejo: [2.0, 2.4], puertas: [1.75], lp: 1.0, zp0: 1.0, zp1: 2.5,
    ganchos: [0.6, 0.95, 0.95], techo: [1.0, -3.3, 1.5, 2.6]});
  ctis(g, M, ys, R, 0.95, 0.42);
  for (const s of [-1, 1]) cofre(g, M, 0.32, 1.1, 0.4, s * 1.4, -1.0, 0.95);
  cajaP(g, M.pavon, 2.4, 0.2, 0.24, 0, 3.62, 0.85, 0, 0.2);
  caja(g, M.liso, 1.0, 0.05, 1.45, 0, -3.62, 1.0);
  caja(g, M.vidrio, 0.36, 0.02, 0.3, 0, -3.65, 1.95);
  for (const y of [0.6, -1.5]) escotilla(g, M, 0, y, 2.58, 0.36, 0);
  ametralladora(g, M, 0, 0.5, 2.68, 0);
  cajaP(g, M.pintura, 0.6, 0.04, 0.35, 0, 0.82, 2.68, 0, 0.1);
  antena(g, M, 1.0, -3.2, 2.6, 2.0);
  return normalizar(g, {ruedas: true});
};

/**
 * Hawkei (Thales Australia), vehículo ligero protegido 4×4 del Ejército australiano (aerotransportable bajo un CH-47).
 * ≈ 5,7 m, ≈ 2,5 m de ancho, ≈ 2,3 m de alto (estimado sobre la ficha de Thales: varía con la versión de cuatro o dos
 * puertas). Capó ancho y corto, cabina blindada de cuatro puertas con parabrisas de dos hojas, caja trasera baja.
 */
const hawkei = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.55;
  const ys = [1.75, -1.6];
  ejes(g, M, ys, R, 0.4, 0.95);
  cuerpo(g, M, 'ph-hawkei-v', [{z: 0.4, yF: 2.2, yR: -2.6, w: 0.5}, {z: 0.92, yF: 2.8, yR: -2.85, w: 1.15, cf: 0.25}]);
  poner(g, perfil('ph-hawkei', [[-2.85, 0.9], [2.75, 0.9], [2.88, 1.08], [2.82, 1.38], [1.55, 1.52], [1.05, 2.25], [-0.9, 2.3], [-1.0, 1.45],
    [-2.85, 1.42]], 2.42, 0.06, 1.4), M.pintura);
  const gl = glacis(g, 1.55, 1.52, 1.05, 2.25);
  for (const s of [-1, 1]) {
    caja(gl.s, M.pavon, 0.98, gl.largo * 0.8, 0.03, s * 0.55, 0, 0.05);
    caja(gl.s, M.vidrio, 0.88, gl.largo * 0.7, 0.02, s * 0.55, 0, 0.075);
    for (const y of [0.6, -0.4]) ventana(g, M, 0.55, 0.4, s * 1.22, y, 1.72);
    guardabarros(g, M, 1.0, 1.75, 1.18, 0.52, 1.3, 0.05);
    cajaP(g, M.pintura, 0.06, 1.8, 0.32, s * 1.17, -1.95, 1.42, 0, 0.2);
    marca(g, pais, numero('hawkei', pais), s, s * 1.215, 0.1, 1.15, 0.18);
  }
  caja(g, M.rejilla, 1.2, 0.04, 0.3, 0, 2.89, 1.15);
  detalleMRAP(g, M, {hw: 1.21, yF: 2.87, yR: -2.86, faros: [0.88, 1.26], espejo: [1.3, 2.05], puertas: [1.0, -0.05], lp: 0.95, zp0: 0.95,
    zp1: 2.2, ganchos: [0.6, 0.92, 0.95], techo: [0.9, -0.85, 0.85, 2.3]});
  ctis(g, M, ys, R, 0.95, 0.4);
  pilotos(g, M, 1.05, -2.86, 1.25);
  cajaP(g, M.pavon, 2.4, 0.2, 0.22, 0, 2.92, 0.8, 0, 0.2);
  caja(g, M.liso, 1.0, 1.6, 0.35, 0, -1.9, 1.42);
  escotilla(g, M, 0, -0.3, 2.28, 0.34, 0);
  rws(g, M, 0, -0.3, 2.36, 0.8);
  antena(g, M, 1.0, -0.8, 2.3, 2.0);
  return normalizar(g, {ruedas: true});
};

/**
 * Fahd (Kader Factory, Egipto), transporte blindado 4×4 sobre bastidor Mercedes-Benz LAP 1117. 6,0 m, 2,45 m de ancho,
 * 2,1 m de alto (Kader). Carrocería blindada de caja con el morro en punta, parabrisas con contraventanas blindadas
 * abiertas, troneras con visores en los costados, puertas traseras y escotillas de techo.
 */
const fahd = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.52;
  const ys = [1.65, -1.55];
  ejes(g, M, ys, R, 0.36, 0.92);
  cuerpo(g, M, 'ph-fahd', [{z: 0.5, yF: 2.45, yR: -2.9, w: 0.95}, {z: 0.95, yF: 3.0, yR: -3.0, w: 1.18, cf: 0.35}, {z: 1.6, yF: 2.55,
    yR: -3.0, w: 1.2, cf: 0.25}, {z: 2.08, yF: 1.6, yR: -2.95, w: 1.05, cf: 0.2}]);
  faldillas(g, M, ys, R, 0.92);
  const gl = glacis(g, 2.55, 1.6, 1.6, 2.08);
  for (const s of [-1, 1]) {
    caja(gl.s, M.pavon, 0.72, 0.52, 0.03, s * 0.42, -0.04, 0.01);
    caja(gl.s, M.vidrio, 0.64, 0.44, 0.02, s * 0.42, -0.04, 0.035);
    caja(gl.s, M.liso, 0.72, 0.05, 0.3, s * 0.42, 0.36, 0.04);
    for (const y of [0.3, -0.8, -1.9]) {
      poner(g, cilX(0.045, 0.06, 10), M.negro, s * 1.2, y, 1.45);
      caja(g, M.vidrio, 0.02, 0.2, 0.1, s * 1.2, y, 1.65);
    }
    marca(g, pais, numero('fahd', pais), s, s * 1.205, -1.2, 1.05, 0.18);
  }
  caja(g, M.rejilla, 0.6, 0.6, 0.02, 0, 2.35, 1.72);
  detallesRuedas(g, M, {yf: 3.02, yr: -3.02, zf: 1.05, zr: 1.75, w: 1.18, techo: 2.12, conductor: [-0.45, 1.2], rampa: false});
  ctis(g, M, ys, R, 0.92, 0.36);
  ganchos(g, M, 0.55, -3.04, 0.85, -1);
  for (const s of [-1, 1]) {
    espejo(g, M, s, s * 1.2, 2.3, 1.85);
    peldanos(g, M, s * 1.02, -2.7, 0.92, 1, 0);
    // Puerta lateral con su ventanilla de tirador, bisagras y manilla; cofre de equipo.
    caja(g, M.negro, 0.012, 0.022, 0.95, s * 1.215, 0.0, 0.98);
    caja(g, M.negro, 0.012, 0.022, 0.95, s * 1.215, 0.9, 0.98);
    for (const z of [1.15, 1.7]) cajaP(g, M.pavon, 0.05, 0.08, 0.12, s * 1.225, 0.88, z, 0, 0.2);
    cofre(g, M, 0.3, 0.9, 0.35, s * 1.32, -2.0, 0.6);
  }
  rejillaMarco(g, M, 0.6, 0.5, 0.45, -2.3, 2.08);
  for (const s of [-1, 1]) caja(g, M.liso, 0.75, 0.05, 1.15, s * 0.42, -3.03, 0.8);
  for (const y of [-0.5, -1.7]) escotilla(g, M, 0, y, 2.08, 0.32, 0);
  antena(g, M, 0.95, -2.6, 2.08, 2.0);
  return normalizar(g, {ruedas: true});
};

/**
 * CAESAR (KNDS France), obús de 155 mm L/52 sobre camión 6×6 de cabina blindada (Renault Sherpa 5 / Arquus). 10,0 m,
 * 2,55 m de ancho, 3,7 m de alto (KNDS; versión de 6×6). Cabina adelantada, cama trasera con el afuste abierto en la
 * popa (sin torre: el tubo, la cuna y los recuperadores a la vista), el tubo en marcha apuntando adelante sobre la
 * cabina con su apoyo, y la gran pala de anclaje trasera que baja al disparar.
 */
const caesar = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.58;
  const ys = [3.0, -0.6, -2.0];
  ejes(g, M, ys, R, 0.45, 1.0);
  ctis(g, M, ys, R, 1.0, 0.45);
  bastidor(g, M, -3.6, 3.9, R + 0.18, 0.46, 0.32);
  guardabarrosEjes(g, M, 'ph-caesar', ys, R, 0.45, 1.0, [3.0]);
  const zT = cabinaSherpa(g, M);
  tras(g, M, 1.7, R + 0.45, 2.45);
  // Cama con cofres de munición a los costados (tapas con cierres), bidones y la caja de herramientas.
  cajaP(g, M.pintura, 2.45, 2.6, 0.32, 0, -0.9, R + 0.45, 1.2, 0.08);
  for (const s of [-1, 1]) {
    cofre(g, M, 0.55, 1.6, 0.75, s * 0.92, -0.5, R + 0.77);
    marca(g, pais, numero('caesar', pais), s, s * 1.2, -0.5, R + 1.15, 0.22);
    // Peldaños de subida a la cama y asidero.
    peldanos(g, M, s * 1.12, -1.55, R + 0.72, 2, 0.6);
  }
  // Afuste abierto en la popa: muñones sobre dos gualderas, cuna con los recuperadores y el tubo hacia la cabina.
  const yA = -2.45;
  const zA = zT + 0.3;
  for (const s of [-1, 1]) {
    poner(g, perfil(`ph-caesar-gual${s}`, [[yA - 0.8, R + 0.45], [yA + 0.9, R + 0.45], [yA + 0.3, zA + 0.15], [yA - 0.35, zA + 0.15]], 0.12, 0.02,
      0), M.pintura, s * 0.5, 0, 0);
    // Nervios y aligeramientos de la gualdera, y el sector de puntería.
    caja(g, M.sombra, 0.02, 0.5, 0.5, s * 0.565, yA + 0.1, R + 0.85);
    poner(g, cilX(0.2, 0.05, 18), M.pavon, s * 0.58, yA, zA);
  }
  const c = sub(g, 0, yA, zA, 0.02);
  poner(c, cilX(0.16, 1.1, 14), M.pavon);
  cajaP(c, M.pintura, 0.62, 2.4, 0.42, 0, -0.1, -0.26, 0, 0.1);
  for (const s of [-1, 1]) poner(c, cilY(0.1, 2.0, 12), M.liso, s * 0.24, 0.2, 0.18);
  cajaP(c, M.pavon, 0.5, 0.9, 0.48, 0, -1.25, -0.24, 0, 0.1);
  canon(c, M, 'ph-caesar', 8.4, 0.095, [3.8, 4.6], {freno: true, funda: false, sensor: false, manguito: 0.9});
  // Freno de boca de doble deflector con sus lumbreras y radar de velocidad inicial sobre la cuna.
  for (const s of [-1, 1]) caja(c, M.negro, 0.02, 0.24, 0.12, s * 0.168, 7.76, -0.06);
  cajaP(c, M.pintura, 0.24, 0.3, 0.2, 0.32, 0.6, 0.12, 0, 0.15);
  caja(c, M.vidrio, 0.16, 0.02, 0.1, 0.32, 0.76, 0.18);
  // Apoyo del tubo en marcha, sobre el techo de la cabina.
  for (const s of [-1, 1]) barra(g, M.liso, V(s * 0.38, 3.2, zT), V(s * 0.12, 3.2, zA - 0.06), 0.04);
  cajaP(g, M.liso, 0.4, 0.14, 0.08, 0, 3.2, zA - 0.1, 0, 0.2);
  // Pata de anclaje: la pala trasera grande (es lo que ancla el CAESAR al disparar: no lleva gatos), recogida en la
  // popa con sus dos cilindros hidráulicos, los dientes y la articulación.
  const p = sub(g, 0, -3.65, R + 0.55, 0.55);
  cajaP(p, M.pintura, 2.2, 0.1, 1.0, 0, 0, -0.95, 0, 0.08);
  for (const k of [-0.6, 0, 0.6]) caja(p, M.liso, 0.06, 0.14, 0.9, k, 0.07, -0.9);
  const dientes: number[][] = [];
  for (let i = 0; i < 7; i++) dientes.push([-0.9 + i * 0.3, 0, -1.02, 0, 0]);
  repetir(p, memo('ph-diente', () => new THREE.ConeGeometry(0.07, 0.16, 4).rotateX(Math.PI)), M.acero, dientes);
  poner(p, cilX(0.08, 2.0, 12), M.pavon, 0, 0.05, 0.02);
  for (const s of [-1, 1]) {
    barra(g, M.liso, V(s * 0.75, -3.0, R + 0.62), V(s * 0.75, -3.4, R + 0.25), 0.07);
    barra(g, cromado(), V(s * 0.75, -3.4, R + 0.25), V(s * 0.75, -3.62, R + 0.0), 0.04);
  }
  pilotos(g, M, 1.05, -3.6, R + 0.3);
  ganchos(g, M, 0.7, -3.62, R + 0.25, -1);
  return normalizar(g, {artilleria: true, ruedas: true});
};

/**
 * Cabina blindada del Sherpa 5 del CAESAR (Arquus): cabina adelantada de costados que se recogen al subir, frente casi
 * vertical con la rejilla y el parachoques, parabrisas blindado de dos hojas muy inclinado con su marco y limpias,
 * puertas con ventanilla pequeña, retrovisores en brazo, peldaños, faros con aro, escotilla y equipo de aire en el
 * techo. Cotas sobre fotos (estimadas). Devuelve la altura del techo.
 */
const cabinaSherpa = (g: THREE.Object3D, M: Mats) => {
  const z0 = 1.15;
  const zP = 2.02;
  const zT = 2.57;
  const yF = 4.16;
  const yR = 1.85;
  cuerpo(g, M, 'ph-sherpa', [{z: z0, yF: yF - 0.04, yR, w: 1.2, cf: 0.12, cr: 0.08}, {z: 1.7, yF: yF + 0.04, yR, w: 1.24, cf: 0.16, cr: 0.08},
    {z: zP, yF, yR, w: 1.24, cf: 0.18, cr: 0.08}, {z: zT, yF: 3.72, yR: yR + 0.02, w: 1.1, cf: 0.22, cr: 0.1}]);
  // Parabrisas: marco y dos hojas en el plano inclinado, con su montante central y los limpias.
  const gl = glacis(g, yF + 0.01, zP + 0.03, 3.74, zT - 0.03);
  caja(gl.s, M.pavon, 2.0, gl.largo * 0.86, 0.03, 0, 0, 0.01);
  for (const s of [-1, 1]) {
    caja(gl.s, M.vidrio, 0.9, gl.largo * 0.7, 0.02, s * 0.5, 0.02, 0.035);
    barra(gl.s, M.negro, V(s * 0.75, -gl.largo * 0.32, 0.06), V(s * 0.45, gl.largo * 0.1, 0.06), 0.008, 4);
  }
  caja(gl.s, M.pintura, 0.1, gl.largo * 0.86, 0.05, 0, 0, 0.02);
  // Frente: rejilla de lamas enmarcada, parachoques con argollas, faros con aro, intermitentes y ganchos.
  cajaP(g, M.pavon, 1.25, 0.04, 0.5, 0, yF + 0.05, 1.22, 0, 0.2);
  const lamas: number[][] = [];
  for (let k = 0; k < 6; k++) lamas.push([0, yF + 0.08, 1.28 + k * 0.07]);
  repetir(g, memo('ph-lamaSherpa', () => new THREE.BoxGeometry(1.15, 0.03, 0.025).rotateX(-0.5)), M.negro, lamas);
  cajaP(g, M.pavon, 2.5, 0.26, 0.3, 0, yF + 0.14, 0.86, 0, 0.2);
  for (const s of [-1, 1]) {
    faroAro(g, M, s * 0.9, yF + 0.06, 1.42, 0.1);
    caja(g, M.faro, 0.12, 0.03, 0.06, s * 0.9, yF + 0.07, 1.62);
    caja(g, mat('ph-ambar', () => new THREE.MeshPhysicalMaterial({color: '#E88A1A', emissive: '#7A3A00', emissiveIntensity: 0.4, roughness: 0.15,
      clearcoat: 1, vertexColors: true})), 0.12, 0.03, 0.06, s * 1.1, yF + 0.27, 1.06);
  }
  ganchos(g, M, 0.55, yF + 0.28, 0.98, 1);
  // Costados: puertas (junta, bisagras y manilla), ventanilla blindada, peldaños, asideros y retrovisores.
  for (const s of [-1, 1]) {
    const xc = s * 1.245;
    for (const y of [3.72, 2.62]) caja(g, M.negro, 0.012, 0.022, 1.0, xc, y, z0 + 0.1);
    caja(g, M.negro, 0.012, 1.1, 0.022, xc, 3.17, z0 + 1.1);
    for (const z of [1.4, 1.95]) cajaP(g, M.pavon, 0.04, 0.1, 0.12, xc + s * 0.01, 3.7, z, 0, 0.2);
    caja(g, M.acero, 0.03, 0.16, 0.04, xc + s * 0.015, 2.82, 1.62);
    ventana(g, M, 0.52, 0.34, s * 1.205, 3.12, 2.08);
    peldanos(g, M, s * 1.08, 3.17, z0 - 0.02, 2, 0);
    barra(g, M.acero, V(s * 1.29, 2.55, 1.35), V(s * 1.29, 2.55, 2.2), 0.016, 6);
    espejo(g, M, s, s * 1.2, 3.86, 2.35);
  }
  // Techo: escotilla del jefe con su ametralladora, equipo de aire acondicionado con rejilla, gálibos y antena.
  escotilla(g, M, -0.42, 2.7, zT, 0.3, 0);
  cajaP(g, M.pintura, 0.8, 0.55, 0.22, 0.4, 2.25, zT, 0, 0.15);
  caja(g, M.rejilla, 0.62, 0.02, 0.14, 0.4, 1.97, zT + 0.04);
  for (const s of [-1, 1]) caja(g, mat('ph-ambar', () => new THREE.MeshPhysicalMaterial({color: '#E88A1A'})), 0.08, 0.04, 0.05, s * 0.9, 3.55, zT);
  antena(g, M, 0.95, 2.0, zT, 2.0);
  // Ventana trasera.
  caja(g, M.pavon, 0.9, 0.02, 0.34, 0, yR - 0.012, zT - 0.6);
  caja(g, M.vidrio, 0.8, 0.02, 0.26, 0, yR - 0.02, zT - 0.56);
  return zT;
};

/**
 * Sky Sabre (MBDA, versión británica del Land Ceptor): lanzador iLauncher con los contenedores de los misiles CAMM
 * de pie en la popa de un camión Rheinmetall MAN HX77 8×8 de cabina alta adelantada. ≈ 10,2 m, 2,55 m de ancho,
 * ≈ 4,6 m de alto con los contenedores izados (estimado sobre fotos del despliegue en Polonia). Ocho contenedores
 * de ≈ 3,2 m (2 × 4) en su bastidor abierto; el radar Giraffe AMB y el puesto de mando van en otros vehículos.
 */
const skySabre = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.62;
  const zb = camionLanzador(g, M, 'ph-skysabre', {ys: [3.75, 2.3, -1.85, -3.25], R, ar: 0.46, via: 1.0, yFin: -4.4,
    cab: {yF: 4.95, largo: 2.3, ancho: 2.5, z0: 1.38, alto: 1.95, hMorro: 1.15, ret: 0.3, incl: 0.3, blindada: false, filas: 1}});
  // Caja de equipos tras la cabina y bastidor del iLauncher en la popa.
  cajaP(g, M.pintura, 2.3, 1.2, 1.1, 0, 1.2, zb + 0.4, 1.2, 0.08);
  const zL = zb + 0.42;
  const b = sub(g, 0, -3.0, zL);
  cajaP(b, M.liso, 2.2, 2.0, 0.18, 0, 0, 0, 0, 0.1);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) barra(b, M.liso, V(sx * 0.95, sy * 0.85, 0.18), V(sx * 0.95, sy * 0.85, 3.35), 0.05);
  for (const z of [0.9, 2.1, 3.3]) for (const sx of [-1, 1]) caja(b, M.liso, 0.08, 1.8, 0.08, sx * 0.95, 0, z);
  // Contenedores: cajas de sección cuadrada con tapa clara, nervios y cáncamos.
  const tapa = mat('ph-camm-tapa', () => new THREE.MeshStandardMaterial({color: '#B9B7A6', roughness: 0.7, vertexColors: true}));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const x = (i - 1.5) * 0.44;
    const y = (j - 0.5) * 0.46 - 0.1;
    cajaP(b, M.pintura, 0.4, 0.4, 3.2, x, y, 0.2, 0, 0.06);
    caja(b, tapa, 0.33, 0.33, 0.03, x, y, 3.4);
    for (const z of [0.8, 1.8, 2.8]) caja(b, M.liso, 0.42, 0.42, 0.05, x, y, z);
  }
  cajaP(b, M.pintura, 1.0, 0.6, 0.6, 0, 0.75, 0.2, 0, 0.1);
  // Caja de equipos: puertas de registro con cierres, rejilla del grupo electrógeno y escalerilla.
  for (const s of [-1, 1]) {
    for (const y of [1.5, 0.9]) {
      caja(g, M.negro, 0.012, 0.54, 0.86, s * 1.156, y, zb + 0.52);
      caja(g, M.acero, 0.03, 0.05, 0.12, s * 1.165, y - 0.2, zb + 0.95);
    }
    cofre(g, M, 0.3, 1.1, 0.42, s * 1.12, -0.65, zb - 0.45);
  }
  rejillaMarco(g, M, 0.9, 0.5, 0, 1.2, zb + 1.5);
  peldanos(g, M, 1.18, 0.38, zb + 0.15, 2, 0.9);
  ctis(g, M, [3.75, 2.3, -1.85, -3.25], R, 1.0, 0.46);
  ganchos(g, M, 0.6, -4.42, zb - 0.1, -1);
  for (const s of [-1, 1]) {
    gato(g, M, s * 1.2, -4.0, zb + 0.2);
    gato(g, M, s * 1.2, 0.3, zb + 0.2);
    marca(g, pais, numero('skysabre', pais), s, s * 1.26, 3.8, 2.3, 0.2);
  }
  antena(g, M, 1.1, 0.7, zb + 1.5, 2.2);
  return normalizar(g, {tipo: 'defensa', ruedas: true});
};

/**
 * Poprad (PIT-RADWAR), sistema antiaéreo de muy corto alcance del Ejército polaco: torreta con cuatro misiles Piorun
 * (dos contenedores a cada lado) y la cabeza optrónica en el centro, sobre el blindado 4×4 AMZ Żubr-P. ≈ 6,9 m,
 * ≈ 2,5 m de ancho, ≈ 3,5 m de alto con la torreta (estimado: no hay ficha completa publicada).
 */
const poprad = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.58;
  const ys = [2.05, -1.95];
  ejes(g, M, ys, R, 0.42, 0.98);
  cuerpo(g, M, 'ph-zubr-v', [{z: 0.45, yF: 2.3, yR: -3.0, w: 0.55}, {z: 1.0, yF: 3.3, yR: -3.4, w: 1.2, cf: 0.2}]);
  poner(g, perfil('ph-zubr', [[-3.42, 0.98], [3.3, 0.98], [3.45, 1.15], [3.4, 1.5], [2.0, 1.72], [1.45, 2.55], [-3.35, 2.6], [-3.45, 2.45]],
    2.5, 0.06, 1.4), M.pintura);
  const gl = glacis(g, 2.0, 1.72, 1.45, 2.55);
  for (const s of [-1, 1]) {
    caja(gl.s, M.pavon, 1.0, gl.largo * 0.8, 0.03, s * 0.55, 0, 0.05);
    caja(gl.s, M.vidrio, 0.9, gl.largo * 0.7, 0.02, s * 0.55, 0, 0.075);
    for (const y of [1.0, -0.1]) ventana(g, M, 0.5, 0.4, s * 1.25, y, 1.95);
    guardabarros(g, M, 1.0, 2.05, 1.25, 0.55, 1.4, 0.05);
    marca(g, pais, numero('poprad', pais), s, s * 1.255, -1.9, 1.55, 0.2);
  }
  caja(g, M.rejilla, 1.1, 0.04, 0.32, 0, 3.47, 1.25);
  pilotos(g, M, 1.1, -3.44, 1.6);
  detalleMRAP(g, M, {hw: 1.25, yF: 3.43, yR: -3.45, faros: [0.88, 1.36], espejo: [1.9, 2.3], puertas: [1.42, 0.32], lp: 1.04, zp0: 1.02,
    zp1: 2.36, ganchos: [0.62, 0.98, 0.98], techo: [1.0, -3.1, 0.7, 2.6]});
  ctis(g, M, ys, R, 0.98, 0.42);
  // Patas de anclaje recogidas en las cuatro esquinas (bajan para nivelar la torreta; posición estimada sobre fotos)
  // y cofres de equipo en la popa.
  for (const s of [-1, 1]) {
    for (const y of [2.95, -3.0]) pataPlegada(g, M, s * 1.3, y, 1.25, 0.55);
    cofre(g, M, 0.28, 1.0, 0.45, s * 1.39, -2.45, 1.12);
    escotillaR(g, M, 0.55, 0.6, s * 0.55, 0.9, 2.56);
  }
  cajaP(g, M.pavon, 2.4, 0.2, 0.24, 0, 3.5, 0.85, 0, 0.2);
  caja(g, M.liso, 1.0, 0.05, 1.4, 0, -3.46, 1.0);
  // Torreta: pedestal giratorio, cabeza optrónica en el centro y dos lanzadores dobles de Piorun a los lados.
  const t = sub(g, 0, -1.4, 2.6, 0, 0, 0.35);
  poner(t, cilZ(0.55, 0.5, 0.25, 20), M.pintura);
  cajaP(t, M.pintura, 0.7, 0.8, 0.55, 0, 0, 0.25, 0, 0.12);
  const cab = sub(t, 0, 0.05, 0.62, 0.12);
  cajaP(cab, M.pintura, 0.5, 0.55, 0.45, 0, 0, 0, 0, 0.15);
  for (const [dx, dz, w] of [[-0.12, 0.25, 0.14], [0.1, 0.28, 0.12], [0.0, 0.1, 0.2]] as const) caja(cab, M.vidrio, w, 0.02, w * 0.7, dx, 0.28, dz);
  for (const s of [-1, 1]) {
    const lz = sub(t, s * 0.6, 0.1, 0.72, 0.12);
    cajaP(lz, M.pintura, 0.3, 0.5, 0.08, 0, 0, -0.08, 0, 0.1);
    for (const dx of [-0.08, 0.08]) {
      poner(lz, tuboY('ph-piorun', [[-0.8, 0.0001], [-0.79, 0.055], [0.75, 0.055], [0.8, 0.065], [0.81, 0.0001]], 12), M.pintura, dx, 0, 0.07);
      poner(lz, cilY(0.05, 0.015, 12), M.negro, dx, 0.81, 0.07);
    }
  }
  antena(g, M, 1.0, -3.0, 2.6, 2.0);
  return normalizar(g, {tipo: 'defensa', ruedas: true});
};

/** Color dominante de la bandera: el gallardete de la antena trasera del Abrams. */
const GALLARDETE: Record<string, string> = {USA: '#3C3B6E', SAU: '#006C35', EGY: '#CE1126', KWT: '#007A3D', IRQ: '#CE1126', AUS: '#012169',
  POL: '#DC143C', MAR: '#C1272D', TWN: '#000095', UKR: '#0057B7'};
/** Los cuatro camuflajes de `tanque` (src/modelos-reales.ts) y el tono con que se repinta cada uno con la pintura del país. */
const TONOS_M1: Record<string, string> = {'6b7350': '#FFFFFF', '646a4b': '#F0F0EC', '6e6c52': '#E6DFCB', '4a4f36': '#C6C6BE'};

/**
 * M1 Abrams con pintura de país (M1A2 SEP con TUSK: 9,77 m con el cañón, 3,66 m de ancho, 2,44 m de alto; US Army /
 * General Dynamics). Es la MISMA geometría de la pieza genérica `tanque` de src/modelos-reales.ts (oruga de eslabones,
 * siete ruedas dobles, losetas ARAT, torre con mejillas en cuña, CITV, cesta), sin tocarla: se toma ya fundida y solo
 * se cambian sus cuatro camuflajes por el lienzo del país del kit de blindados (arena lisa saudí, egipcia, kuwaití e
 * iraquí; el verde OTAN polaco y australiano; el CARC tostado de EE. UU.), con la banderita y el número táctico en los
 * cajones de la torre y el gallardete del color de la bandera.
 */
const m1Abrams = (pais: string) => {
  const base = REALES.tanque({bando: GALLARDETE[pais] ?? '#3C3B6E'});
  const cuerpo = base.children[0];
  cuerpo.scale.setScalar(1);
  base.remove(cuerpo);
  const g = new THREE.Group();
  g.add(cuerpo);
  const M = materiales(pais);
  const pint = M.pintura as THREE.MeshPhysicalMaterial;
  cuerpo.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    // Antenas y gallardete fuera de la caja de medidas (como en el resto del arsenal).
    if (m.userData.sinSombra) m.userData.fuera = true;
    m.castShadow = !m.userData.sinSombra;
    m.receiveShadow = true;
    if (Array.isArray(m.material)) return;
    const mt = m.material as THREE.MeshStandardMaterial;
    const tono = mt.map && TONOS_M1[mt.color.getHexString()];
    if (!tono) return;
    // Las uv de la pieza fundida van en metros / paso (userData.uvMundo); el lienzo del país, en metros / 6.
    const paso = (mt.userData.uvMundo as number | undefined) ?? 3.2;
    const nuevo = mat(`m1|${pais}|${tono}|${paso}`, () => {
      const c = pint.clone();
      c.map = pint.map!.clone();
      c.map.repeat.set(paso / 6, paso / 6);
      c.map.needsUpdate = true;
      c.color.set(tono);
      return c;
    });
    m.material = nuevo;
  });
  // Banderita y número en las caras exteriores de los cajones laterales de la torre (x = ±1,98 m).
  for (const s of [-1, 1]) marca(cuerpo, pais, numero('m1-abrams', pais), s, s * 1.985, -1.2, 1.72, 0.26);
  // `tanque` está modelado en unidades de 12,35 de largo con el cañón: a metros (9,77 m), para que userData.metros
  // diga la verdad (el alto queda en 2,44 m, el publicado).
  cuerpo.scale.setScalar(9.77 / 12.35);
  return normalizar(g, {torre: true});
};

const terrestre = (clave: string, a: Omit<ArmaHueco, 'crear'>, f: (pais: string) => THREE.Group): [string, ArmaHueco] =>
  [clave, {...a, crear: nueva(f, a.origen)}];

// ══ BUQUES Y SUBMARINOS ════════════════════════════════════════════════════════════

const N = KIT_NAVAL;

// Marinas nuevas en el kit naval (grises a ojo sobre fotos públicas; ningún color es un código oficial).
Object.assign(N.ESQUEMAS, {
  DEU: {casco: '#848D93', sup: '#90989E', cubierta: '#50565A', vuelo: '#53585C', num: '#1D2023', sombra: null, oxido: 0.4},
  GRC: {casco: '#8C969C', sup: '#98A1A6', cubierta: '#52585C', vuelo: '#55595D', num: '#F4F4F0', sombra: '#1C1F22', oxido: 0.6},
  POL: {casco: '#7D878D', sup: '#899399', cubierta: '#4F565A', vuelo: '#52585C', num: '#F4F4F0', sombra: '#1C1F22', oxido: 0.5},
  SGP: {casco: '#7F8A90', sup: '#8B959B', cubierta: '#4E5559', vuelo: '#51575B', num: '#F4F4F0', sombra: '#1C1F22', oxido: 0.4},
});
// Enseñas simplificadas por colores (sin escudos): Alemania, tricolor horizontal; Singapur, rojo y blanco con la
// media luna y las cinco estrellas en blanco.
Object.assign(N.ENSENAS_EXTRA, {
  // Grecia: nueve franjas azules y blancas con la cruz blanca en el cantón azul.
  GRC: (c: CanvasRenderingContext2D, w: number, h: number) => {
    for (let i = 0; i < 9; i++) {
      c.fillStyle = i % 2 ? '#FFFFFF' : '#0D5EAF';
      c.fillRect(0, (h * i) / 9, w, h / 9 + 1);
    }
    c.fillStyle = '#0D5EAF';
    c.fillRect(0, 0, (h * 5) / 9, (h * 5) / 9);
    c.fillStyle = '#FFFFFF';
    c.fillRect((h * 2) / 9, 0, h / 9, (h * 5) / 9);
    c.fillRect(0, (h * 2) / 9, (h * 5) / 9, h / 9);
  },
  // Polonia: blanco sobre rojo (la enseña de guerra lleva además el escudo; aquí se omite).
  POL: (c: CanvasRenderingContext2D, w: number, h: number) => {
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, w, h / 2);
    c.fillStyle = '#DC143C';
    c.fillRect(0, h / 2, w, h / 2);
  },
  DEU: (c: CanvasRenderingContext2D, w: number, h: number) => {
    ['#111111', '#DD0000', '#FFCE00'].forEach((col, i) => {
      c.fillStyle = col;
      c.fillRect(0, (h * i) / 3, w, h / 3 + 1);
    });
  },
  SGP: (c: CanvasRenderingContext2D, w: number, h: number) => {
    c.fillStyle = '#EF3340';
    c.fillRect(0, 0, w, h / 2);
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, h / 2, w, h / 2);
    c.beginPath();
    c.arc(w * 0.2, h * 0.25, h * 0.17, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#EF3340';
    c.beginPath();
    c.arc(w * 0.24, h * 0.25, h * 0.16, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#FFFFFF';
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      c.fillRect(w * 0.33 + Math.cos(a) * h * 0.08 - 1.5, h * 0.25 + Math.sin(a) * h * 0.08 - 1.5, 3, 3);
    }
  },
});

/** Casco de fragata o destructor con los rasgos comunes (escobén, número de costado). */
const cascoBuque = (g: THREE.Object3D, k: KitNaval, L: number, M: number, numero: string, o: {francobordo: number; arrufo?: number;
  lanzamiento?: number; abanico?: number; yNum?: number; altoNum?: number; espejo?: number}) => {
  const c = N.casco(g, {eslora: L, manga: M, francobordo: o.francobordo, arrufo: o.arrufo ?? 3, lanzamiento: o.lanzamiento ?? 9, proa: 0.43,
    popa: 0.1, espejo: o.espejo ?? 0.88, llenado: 1.8, redondez: 1.15, ensanche: 0.87, abanico: o.abanico ?? 0.25, franja: 1.1, espuma: 0.65}, k.e);
  N.escoben(g, c, L / 2 - L * 0.07, o.francobordo - 0.5, 0.6);
  N.numeroCasco(g, c, numero, k.e, o.yNum ?? L / 2 - L * 0.12, o.altoNum ?? 3.4);
  return c;
};

// ── Detalle de segunda pasada (al nivel del Arleigh Burke): rompeolas, puertas estancas, portillos, rejillas de
// ventilación, balsas salvavidas en sus bastidores, radomos SATCOM, vergas con antenas y látigos en la borda. ──

/** Rompeolas en V delante del cañón (castillo). */
const rompeolas = (g: THREE.Object3D, k: KitNaval, c: CascoNaval, y: number, manga: number) => {
  for (const s of [-1, 1]) N.caja(g, k.sup2, 0.3, manga * 0.33, 1.0, s * manga * 0.13, y, c.altura(y) - 0.1).rotation.z = s * 0.7;
};

/**
 * Costados de una superestructura de losa (semiancho w en la base, techo escalado kk, alto h desde z0): puertas
 * estancas a ambas bandas, filas de portillos y rejillas de ventilación, siguiendo la inclinación del costado.
 */
const costados = (g: THREE.Object3D, k: KitNaval, w: number, kk: number, h: number, z0: number, o: {puertas?: number[]; portillos?: [number, number, number];
  rejillas?: number[]}) => {
  const lado = (f: number, s: number) => ({x: s * (w * (1 - (1 - kk) * f) + 0.02), n: V(s, 0, ((1 - kk) * w) / h).normalize()});
  const oscuro = N.std('#2A2E31', 0.7, 0.2);
  const rejilla = N.std('#3B4044', 0.85, 0.25);
  for (const s of [-1, 1]) {
    for (const y of o.puertas ?? []) {
      const {x, n} = lado(1.15 / h, s);
      N.puerta(g, 1.0, 1.9, V(x, y, z0 + 1.15), n, k.e.sup);
    }
    if (o.portillos) {
      const [y0, y1, m] = o.portillos;
      const {x, n} = lado(0.62, s);
      for (let i = 0; i < m; i++) N.panel(g, oscuro, 0.5, 0.5, 0.05, V(x, y0 + ((y1 - y0) * i) / Math.max(1, m - 1), z0 + h * 0.62), n, 0.12);
    }
    for (const y of o.rejillas ?? []) {
      const {x, n} = lado(0.35, s);
      N.panel(g, rejilla, 1.8, 1.0, 0.06, V(x, y, z0 + h * 0.35), n);
      for (let j = 0; j < 4; j++) N.panel(g, oscuro, 1.6, 0.06, 0.08, V(x, y, z0 + h * 0.35 - 0.36 + j * 0.24), n);
    }
  }
};

/** Bastidor de balsas salvavidas (contenedores blancos tumbados, de dos en dos) a lo largo de y, en x. */
const balsas = (g: THREE.Object3D, x: number, y0: number, y1: number, z: number) => {
  const geo = N.memo('ph-balsa', () => new THREE.CapsuleGeometry(0.32, 0.8, 4, 10).rotateZ(Math.PI / 2));
  const blanco = N.std('#E6E7E2', 0.6, 0.05);
  const n = Math.max(1, Math.round((y1 - y0) / 0.9));
  for (let i = 0; i < n; i++) for (const dz of [0.35, 1.0]) N.poner(g, geo, blanco, x, y0 + ((y1 - y0) * (i + 0.5)) / n, z + dz);
  N.caja(g, N.std('#55595C', 0.6, 0.4), 1.6, y1 - y0, 0.08, x, (y0 + y1) / 2, z);
};

/** Radomo SATCOM sobre su pedestal. */
const satcom = (g: THREE.Object3D, k: KitNaval, x: number, y: number, z: number, r = 1.0) => {
  N.cilindro(g, k.sup, r * 0.5, r * 0.55, r * 0.8, x, y, z, 10);
  N.esfera(g, k.blanco, r, x, y, z + r * 1.6, 1, 1, 1, 14);
};

/** Verga con antenas colgadas y látigos, cruzada en un mástil (x, y, z). */
const verga = (g: THREE.Object3D, k: KitNaval, x: number, y: number, z: number, ancho: number) => {
  N.fina(N.caja(g, k.sup, ancho, 0.25, 0.25, x, y, z));
  for (const d of [-0.42, -0.2, 0.2, 0.42]) N.fina(N.cilindro(g, k.metal, 0.06, 0.04, 1.4, x + d * ancho, y, z - 1.4, 4));
  for (const d of [-0.5, 0.5]) N.fina(N.cilindro(g, k.metal, 0.05, 0.02, 2.4, x + d * ancho, y, z + 0.25, 4));
};

/** Látigos de radio en la borda (pares a ambas bandas en las y dadas). */
const latigos = (g: THREE.Object3D, k: KitNaval, c: CascoNaval, ys: number[], alto = 7) => {
  for (const y of ys) for (const s of [-1, 1]) N.fina(N.cilindro(g, k.metal, 0.09, 0.03, alto, s * (c.media(y) - 0.4), y, c.altura(y), 4));
};

/** Planta de 6 puntos de un bloque o puente (proa en punta roma), para N.losa / N.puente. */
const bloque6 = (w: number, y0: number, y1: number, cf = 2.6): P2[] =>
  [[w / 2 - cf, y1], [w / 2, y1 - cf], [w / 2, y0], [-w / 2, y0], [-w / 2, y1 - cf], [-w / 2 + cf, y1]];

/**
 * Destructor Type 45 / clase Daring (BAE Systems, Reino Unido): 152,4 m × 21,2 m (Royal Navy). Su silueta es la del
 * gran mástil piramidal de proa coronado por la esfera del radar SAMPSON (a ≈ 40 m del agua), y la del radar de
 * vigilancia S1850M girando sobre el mástil de popa. Cañón Mk 8 Mod 1 de 4,5" con escudo facetado, 48 celdas Sylver
 * A50 del Sea Viper delante del puente, chimenea grande entre los mástiles, Harpoon y Phalanx en el combés, hangar
 * para un Merlin o un Wildcat y cubierta de vuelo. Alturas estimadas sobre fotos (±10 %).
 */
const type45 = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = N.kit(pais);
  const L = 152.4;
  const M = 21.2;
  const c = cascoBuque(g, k, L, M, numero, {francobordo: 7.6, arrufo: 3.4, lanzamiento: 10, abanico: 0.3, yNum: 56, altoNum: 3.8});
  N.amurada(g, c, k.sup2, 50, 1.2);
  N.canon(g, k.sup, 0, 55, c.altura(55), 3.4, 5.0, 2.0, 7.4, 0.13, 'sigilo');
  N.vls(g, 0, 44, c.altura(44) + 0.35, 6, 8, 1.3);
  // Superestructura de proa: bloque alto de costados inclinados y el puente encima.
  const z0 = c.altura(24) - 0.2;
  N.losa(g, k.sup, bloque6(16.2, 8, 37, 4), 7.6, z0, 0.9);
  const zb = z0 + 7.6;
  N.puente(g, k, bloque6(13.6, 20, 35, 3.6), 3.4, zb, 7.6, 31);
  // Mástil piramidal de proa: tronco de cuatro caras que se estrecha mucho, plataformas y la esfera del SAMPSON.
  const zm = zb + 3.4;
  const base = N.chaflan(9.0, 11, 1.4, 25);
  const techo = N.chaflan(3.4, 3.8, 0.6, 24);
  N.prisma(g, k.sup, base, techo, 15.5, zm);
  for (const i of [1, 5]) {
    const cp = N.caraPrisma(base, techo, i, 15.5, zm, 0.35);
    N.puerta(g, 1.0, 1.9, cp.p, cp.n, k.e.sup);
  }
  const zs = zm + 15.5;
  N.cilindro(g, k.sup, 1.3, 1.1, 1.2, 0, 24, zs, 14);
  N.esfera(g, N.std('#E8EAE6', 0.45, 0.08), 2.6, 0, 24, zs + 3.4, 1, 1, 0.95, 20);
  N.mastilFino(g, k.sup, 0, 24, zs + 5.9, 4.5, 2.6);
  for (const s of [-1, 1]) {
    N.cilindro(g, k.sup, 0.7, 0.7, 0.8, s * 4.6, 33.5, zb + 3.4, 10);
    N.cupula(g, k.blanco, 0.85, s * 4.6, 33.5, zb + 4.2, 12);
  }
  // Combés: cubierta 01 larga con la chimenea, Harpoon cruzados, Phalanx y los botes en sus nichos.
  N.caseta(g, k.sup, 14.5, 42, 3.0, 0, -11, c.altura(-11), 0.4, 0.4, 0.3, 2.6);
  N.chimenea(g, k, 7.6, 11, 7.5, 0, 1, c.altura(1) + 3.0);
  N.lanzadores(g, N.std('#8E959A', 0.6, 0.2), 4, c.altura(4) + 3.4, 4, 4.6, 0.36);
  for (const s of [-1, 1]) N.ciws(g, k.sup, s * 5.4, -6, c.altura(-6) + 3.0, 'phalanx', s * -1.2);
  N.botes(g, k, c, -12, c.altura(-12) + 3.4, 8);
  // Mástil de popa con el S1850M (la antena grande que gira) sobre el bloque del hangar.
  const zp = c.altura(-24) + 3.0;
  N.losa(g, k.sup, [[3.2, -19], [4.4, -20.2], [4.4, -28], [-4.4, -28], [-4.4, -20.2], [-3.2, -19]], 9.5, zp, 0.62);
  N.radarGiratorio(g, k, 0, -23.6, zp + 9.5, 7.6, 2.6, 0.7, 0.7);
  N.mastilFino(g, k.sup, 0, -26.5, zp + 9.5, 4, 2);
  const zh = N.hangar(g, k, c, 15.5, -47, -31, 6.0);
  N.cupula(g, k.blanco, 1.1, 0, -36, zh, 12);
  rompeolas(g, k, c, 61, M);
  costados(g, k, 8.1, 0.9, 7.6, z0, {puertas: [12, 30], portillos: [18, 32, 6], rejillas: [24]});
  for (const s of [-1, 1]) balsas(g, s * 6.3, -24, -14, c.altura(-11) + 3.0);
  for (const s of [-1, 1]) satcom(g, k, s * 4.2, -26.5, zp + 9.5, 1.0);
  verga(g, k, 0, 24, zs + 5.0, 6.5);
  latigos(g, k, c, [36, -36]);
  N.popa(g, c, pais, -47, 47, 2.6);
  return N.normalizar(g, L, {naval: true, manga: M / 2 / L, proa: 0.5, popa: -0.5, metros: [L, M, 40]});
};

/**
 * Fragata Type 26 / clase City (BAE Systems, Reino Unido; la Hunter australiana es la misma plataforma): 149,9 m ×
 * 20,8 m (Royal Navy). Cañón Mk 45 Mod 4 de 5" con escudo de sigilo, 24 celdas Mk 41 y los silos del Sea Ceptor
 * (CAMM) delante del puente y en el combés, mástil integrado con el radar Artisan 997 girando en lo alto, chimenea
 * única, la gran bahía de misiones abierta en el costado de estribor, hangar para un Merlin y cubierta de vuelo.
 * La variante Hunter cambia el mástil por la torre del radar CEAFAR2 (cuatro caras planas grandes) y lleva 32 celdas.
 * Alturas estimadas sobre fotos e infografías (±10 %).
 */
const type26 = (pais: string, numero: string, variante: 'gbr' | 'aus') => {
  const g = new THREE.Group();
  const k = N.kit(pais);
  const L = variante === 'aus' ? 151.4 : 149.9;
  const M = 20.8;
  const c = cascoBuque(g, k, L, M, numero, {francobordo: 7.4, arrufo: 3.2, lanzamiento: 10, abanico: 0.3, yNum: 55, altoNum: 3.6});
  N.amurada(g, c, k.sup2, 50, 1.2);
  N.canon(g, k.sup, 0, 56, c.altura(56), 3.4, 5.0, 2.0, 8.8, 0.14, 'sigilo');
  N.vls(g, 0, 46.5, c.altura(46.5) + 0.35, variante === 'aus' ? 4 : 3, 8, 1.3);
  // Silos del CAMM: celdas pequeñas y redondas («mushroom farm»).
  N.vls(g, 0, 39.5, c.altura(39.5) + 0.35, 3, 8, 0.85, 'redonda');
  const z0 = c.altura(22) - 0.2;
  N.losa(g, k.sup, bloque6(17.4, 2, 36, 4.2), 7.8, z0, 0.9);
  const zb = z0 + 7.8;
  N.puente(g, k, bloque6(14.6, 20, 34, 3.6), 3.4, zb, 8, 30);
  const zm = zb + 3.4;
  if (variante === 'gbr') {
    // Mástil integrado: tronco de caras planas con el Artisan girando arriba.
    const base = N.chaflan(8.6, 12, 1.6, 23);
    const techo = N.chaflan(4.6, 6.4, 1.0, 22.4);
    N.prisma(g, k.sup, base, techo, 11, zm);
    N.radarGiratorio(g, k, 0, 22.4, zm + 11, 4.6, 2.4, 0.5, 0.6);
    N.mastilFino(g, k.sup, 0, 20.6, zm + 11, 6, 3);
  } else {
    // Torre del CEAFAR2: bloque alto de caras verticales con los cuatro paneles grandes en las esquinas.
    const base = N.chaflan(11.5, 13.5, 3.6, 24);
    const techo = N.chaflan(10.6, 12.4, 3.2, 23.8);
    N.prisma(g, k.sup, base, techo, 10.5, zm);
    for (const i of [0, 2, 4, 6]) {
      const cp = N.caraPrisma(base, techo, i, 10.5, zm, 0.58);
      N.aesa(g, 4.2, 4.6, cp.p, cp.n, 0.3);
    }
    N.mastilFino(g, k.sup, 0, 24, zm + 10.5, 7, 3.2);
  }
  // Combés: bloque largo con la chimenea, los silos de popa del CAMM y la bahía de misiones abierta a estribor.
  N.caseta(g, k.sup, 16.5, 46, 3.2, 0, -9, c.altura(-9), 0.4, 0.4, 0.3, 2.6);
  N.chimenea(g, k, 7.2, 10, 7.0, 0, 6, c.altura(6) + 3.2);
  N.vls(g, 0, -10, c.altura(-10) + 3.25, 3, 4, 0.85, 'redonda');
  N.lanzadores(g, N.std('#8E959A', 0.6, 0.2), -19, c.altura(-19) + 3.6, 4, 4.6, 0.36);
  for (const s of [-1, 1]) N.ciws(g, k.sup, s * 5.8, -26, c.altura(-26) + 3.2, 'phalanx', s * -1.4);
  const bahia = c.costado(-14, 4.2);
  N.panel(g, N.std('#2A2D30', 0.8, 0.1), 12, 3.4, 0.06, V(bahia.x + 0.05, -14, 4.2), bahia.n);
  N.botes(g, k, c, 0, c.altura(0) + 3.6, 8);
  const zh = N.hangar(g, k, c, 16, -50, -34, 6.6);
  N.mastilFino(g, k.sup, 0, -36, zh, 5, 2);
  rompeolas(g, k, c, 62, M);
  costados(g, k, 8.7, 0.9, 7.8, z0, {puertas: [8, 28], portillos: [14, 32, 7], rejillas: [20]});
  for (const s of [-1, 1]) balsas(g, s * 7.0, -28, -18, c.altura(-9) + 3.2);
  for (const s of [-1, 1]) satcom(g, k, s * 4.6, -4, c.altura(-9) + 3.2, 1.1);
  verga(g, k, 0, variante === 'gbr' ? 20.6 : 24, zm + (variante === 'gbr' ? 15.5 : 15), 6.5);
  latigos(g, k, c, [38, -38]);
  N.popa(g, c, pais, -50, 47, 2.6);
  return N.normalizar(g, L, {naval: true, manga: M / 2 / L, proa: 0.5, popa: -0.5, metros: [L, M, 40]});
};

/**
 * Fragata clase Horizon (Forbin D620, Francia; Italia tiene la Andrea Doria): 152,87 m × 20,3 m (Marine nationale).
 * Dos Oto Melara de 76 mm uno junto al otro delante del puente (rasgo poco habitual de las francesas), 48 celdas
 * Sylver A50 del Aster, superestructura alta y lisa con el mástil de proa cerrado coronado por el radomo del EMPAR,
 * el radar de vigilancia S1850M en el mástil de popa, Exocet cruzados en el combés, hangar para un NH90 y cubierta
 * de vuelo. Alturas y la forma del radomo, estimadas sobre fotos (±10 %).
 */
const horizon = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = N.kit(pais);
  const L = 152.87;
  const M = 20.3;
  const c = cascoBuque(g, k, L, M, numero, {francobordo: 7.4, arrufo: 3.0, lanzamiento: 9, abanico: 0.26, yNum: 57, altoNum: 3.6});
  N.amurada(g, c, k.sup2, 52, 1.0);
  for (const s of [-1, 1]) N.canon(g, k.sup, s * 3.4, 50, c.altura(50), 3.0, 4.2, 1.9, 4.6, 0.1, 'oto');
  N.vls(g, 0, 39.5, c.altura(39.5) + 0.35, 6, 8, 1.3);
  const z0 = c.altura(20) - 0.2;
  N.losa(g, k.sup, bloque6(17, 0, 34, 4), 8.2, z0, 0.92);
  const zb = z0 + 8.2;
  N.puente(g, k, bloque6(14.4, 18, 32, 3.4), 3.4, zb, 7.6, 28);
  // Mástil de proa cerrado (cuatro caras) con el radomo del EMPAR arriba.
  const zm = zb + 3.4;
  const base = N.chaflan(8.4, 10.5, 1.8, 20);
  const techo = N.chaflan(4.2, 5.0, 0.9, 19.4);
  N.prisma(g, k.sup, base, techo, 12, zm);
  N.cilindro(g, k.sup, 1.6, 1.5, 1.0, 0, 19.4, zm + 12, 16);
  const rad = N.std('#E6E8E3', 0.45, 0.08);
  N.cilindro(g, rad, 2.6, 2.4, 2.4, 0, 19.4, zm + 13, 20);
  N.cupula(g, rad, 2.4, 0, 19.4, zm + 15.4, 18);
  N.mastilFino(g, k.sup, 0, 19.4, zm + 17.6, 4.5, 2.4);
  // Combés y mástil de popa con el S1850M; chimenea entre ambos.
  N.caseta(g, k.sup, 15, 44, 3.0, 0, -10, c.altura(-10), 0.4, 0.4, 0.3, 2.6);
  N.chimenea(g, k, 7.4, 10, 7.2, 0, 2, c.altura(2) + 3.0, true);
  N.lanzadores(g, N.std('#8E959A', 0.6, 0.2), -10, c.altura(-10) + 3.4, 4, 5.8, 0.4);
  const zp = c.altura(-20) + 3.0;
  N.losa(g, k.sup, [[3.0, -15], [4.2, -16.2], [4.2, -24], [-4.2, -24], [-4.2, -16.2], [-3.0, -15]], 10, zp, 0.6);
  N.radarGiratorio(g, k, 0, -19.6, zp + 10, 7.6, 2.6, 0.3, 0.7);
  N.botes(g, k, c, -8, c.altura(-8) + 3.4, 7);
  const zh = N.hangar(g, k, c, 15, -50, -32, 6.2);
  N.mastilFino(g, k.sup, 0, -35, zh, 4, 2);
  rompeolas(g, k, c, 60, M);
  costados(g, k, 8.5, 0.92, 8.2, z0, {puertas: [6, 26], portillos: [12, 30, 7], rejillas: [18]});
  for (const s of [-1, 1]) balsas(g, s * 6.4, -28, -20, c.altura(-10) + 3.0);
  for (const s of [-1, 1]) satcom(g, k, s * 3.6, -18, zp + 10, 0.9);
  verga(g, k, 0, 19.4, zm + 20.5, 6);
  latigos(g, k, c, [40, -38]);
  N.popa(g, c, pais, -50, 49, 2.6);
  return N.normalizar(g, L, {naval: true, manga: M / 2 / L, proa: 0.5, popa: -0.5, metros: [L, M, 42]});
};

/**
 * Fragata F125 / clase Baden-Württemberg (TKMS–Lürssen, Alemania): 149,52 m × 18,8 m (Marina alemana). Dos islas:
 * la de proa con la torre cuadrada del radar TRS-4D (cuatro caras planas) y el puente, la de popa con el segundo
 * mástil y la chimenea; cañón Otobreda de 127 mm, dos lanzadores RAM, Harpoon cruzados en el combés, cuatro botes
 * en nichos de los costados y hangar para dos helicópteros. Alturas estimadas sobre fotos (±10 %).
 */
const f125 = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = N.kit(pais);
  const L = 149.52;
  const M = 18.8;
  const c = cascoBuque(g, k, L, M, numero, {francobordo: 7.6, arrufo: 3.0, lanzamiento: 9, abanico: 0.28, yNum: 55, altoNum: 3.6});
  N.amurada(g, c, k.sup2, 50, 1.1);
  N.canon(g, k.sup, 0, 52, c.altura(52), 3.8, 5.4, 2.3, 7.4, 0.14, 'redondo');
  N.bloque(g, k.sup, 4.2, 4.4, 2.2, 0, 43, c.altura(43), 0.3);
  N.ciws(g, k.sup, 0, 43, c.altura(43) + 2.2, 'ram');
  // Isla de proa: bloque, puente y la torre del TRS-4D.
  const z0 = c.altura(24) - 0.2;
  N.losa(g, k.sup, bloque6(16, 12, 38, 4), 7.6, z0, 0.92);
  const zb = z0 + 7.6;
  N.puente(g, k, bloque6(13.6, 22, 36, 3.4), 3.4, zb, 7.2, 32);
  const zm = zb + 3.4;
  const base = N.chaflan(8.6, 9.6, 2.4, 26);
  const techo = N.chaflan(7.4, 8.4, 2.0, 25.8);
  N.prisma(g, k.sup, base, techo, 11.5, zm);
  for (const i of [0, 2, 4, 6]) {
    const cp = N.caraPrisma(base, techo, i, 11.5, zm, 0.66);
    N.aesa(g, 2.6, 3.0, cp.p, cp.n, 0.25);
  }
  N.mastilFino(g, k.sup, 0, 26, zm + 11.5, 6, 3);
  // Combés bajo con los botes en sus nichos y los Harpoon; isla de popa con su mástil y la chimenea.
  N.caseta(g, k.sup, 14.8, 22, 2.8, 0, 1, c.altura(1), 0.4, 0.4, 0.3, 2.4);
  N.lanzadores(g, N.std('#8E959A', 0.6, 0.2), 1, c.altura(1) + 3.2, 4, 4.6, 0.36);
  for (const y of [8, -6]) for (const s of [-1, 1]) {
    const cp = c.costado(y, 4.6);
    N.panel(g, N.std('#2A2D30', 0.8, 0.1), 9, 2.6, 0.06, V(s * (cp.x + 0.05), y, 4.6), V(s * cp.n.x, cp.n.y, cp.n.z));
    N.bote(g, 7.5, s * (cp.x - 1.6), y, 4.3);
  }
  const zi = c.altura(-20) - 0.2;
  N.losa(g, k.sup, [[5.5, -10], [7.4, -12], [7.4, -30], [-7.4, -30], [-7.4, -12], [-5.5, -10]], 6.4, zi, 0.92);
  N.chimenea(g, k, 6.6, 8, 6.0, 0, -24.5, zi + 6.4);
  const b2 = N.chaflan(5.4, 6, 1.4, -15);
  N.prisma(g, k.sup, b2, N.chaflan(3.2, 3.6, 0.8, -15.3), 8.5, zi + 6.4);
  N.mastilFino(g, k.sup, 0, -15.3, zi + 14.9, 5, 2.6);
  N.cupula(g, k.blanco, 1.0, 0, -15.3, zi + 14.9, 10);
  const zh = N.hangar(g, k, c, 16.2, -50, -31, 6.4, 2);
  N.ciws(g, k.sup, 0, -33.5, zh, 'ram', Math.PI);
  rompeolas(g, k, c, 60, M);
  costados(g, k, 8.0, 0.92, 7.6, z0, {puertas: [16, 34], portillos: [20, 36, 6], rejillas: [26]});
  costados(g, k, 7.4, 0.92, 6.4, zi, {puertas: [-14], rejillas: [-24]});
  for (const s of [-1, 1]) satcom(g, k, s * 3.2, -27, zi + 6.4, 1.0);
  verga(g, k, 0, 26, zm + 15.5, 6.5);
  latigos(g, k, c, [36, -38]);
  N.popa(g, c, pais, -50, 47, 2.6);
  return N.normalizar(g, L, {naval: true, manga: M / 2 / L, proa: 0.5, popa: -0.5, metros: [L, M, 40]});
};

/**
 * Fragata clase Mogami (FFM, Mitsubishi Heavy Industries, Japón): 133 m × 16,3 m (JMSDF). Diseño de sigilo muy limpio:
 * costados y superestructura de grandes planos lisos, el mástil integrado UNICORN (un cilindro facetado alto que
 * encierra las antenas) sobre el puente, cañón Mk 45 de 5" de escudo de sigilo, 16 celdas Mk 41, ocho misiles Type 17
 * en el combés y SeaRAM sobre el hangar. Alturas estimadas sobre fotos (±10 %).
 */
const mogami = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = N.kit(pais);
  const L = 133;
  const M = 16.3;
  const c = cascoBuque(g, k, L, M, numero, {francobordo: 7.2, arrufo: 2.6, lanzamiento: 8, abanico: 0.3, yNum: 49, altoNum: 3.8});
  N.amurada(g, c, k.sup2, 40, 1.5);
  N.canon(g, k.sup, 0, 47, c.altura(47), 3.4, 5.0, 2.0, 8.8, 0.14, 'sigilo');
  N.vls(g, 0, 38.5, c.altura(38.5) + 0.35, 2, 8, 1.3);
  // Superestructura única, larga y de planos lisos, del puente al hangar.
  const z0 = c.altura(10) - 0.2;
  N.losa(g, k.sup, [[4.6, 33], [7.6, 29], [7.6, -14], [-7.6, -14], [-7.6, 29], [-4.6, 33]], 6.8, z0, 0.92);
  const zb = z0 + 6.8;
  N.puente(g, k, bloque6(13, 18, 31, 3.4), 3.2, zb, 6.4, 27);
  // UNICORN: tronco octogonal alto que se estrecha, con una banda de antenas y el mastelero.
  const zm = zb + 3.2;
  N.revolucion(g, k.sup, [[0, 3.6], [11, 2.6], [11.6, 2.2], [11.62, 0.0001]], 8, 0, 22.5, zm).rotation.x = Math.PI / 2;
  N.cilindro(g, N.std('#7E878D', 0.6, 0.2), 3.15, 3.05, 1.6, 0, 22.5, zm + 5.2, 8);
  N.mastilFino(g, k.sup, 0, 22.5, zm + 11.6, 4.5, 2.2);
  N.lanzadores(g, N.std('#8E959A', 0.6, 0.2), 4, c.altura(4) + 0.4 + 6.8, 4, 5.2, 0.38);
  N.botes(g, k, c, -2, c.altura(-2) + 3.0, 7);
  const zh = N.hangar(g, k, c, 13.2, -42, -14, 6.4);
  N.ciws(g, k.sup, 0, -17, zh, 'ram', Math.PI);
  rompeolas(g, k, c, 54, M);
  costados(g, k, 7.6, 0.92, 6.8, z0, {puertas: [24, -8], portillos: [8, 26, 6], rejillas: [14, 0]});
  for (const s of [-1, 1]) balsas(g, s * 6.6, -12, -4, z0 + 6.8);
  satcom(g, k, 0, 9, z0 + 6.8, 0.9);
  latigos(g, k, c, [30, -32]);
  N.popa(g, c, pais, -42, 40, 2.4);
  return N.normalizar(g, L, {naval: true, manga: M / 2 / L, proa: 0.5, popa: -0.5, metros: [L, M, 34]});
};

/**
 * Fragata clase Formidable (ST Engineering / DCNS, Singapur; derivada de la La Fayette francesa): 114,8 m × 16,3 m
 * (RSN). Casco y superestructura de sigilo de costados inclinados, mástil piramidal con el radar Herakles, cañón Oto
 * de 76 mm, 32 celdas Sylver A43 del Aster 15, ocho Harpoon en el combés, chimenea baja y hangar para el S-70B.
 * Alturas estimadas sobre fotos (±10 %).
 */
const formidable = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = N.kit(pais);
  const L = 114.8;
  const M = 16.3;
  const c = cascoBuque(g, k, L, M, numero, {francobordo: 6.8, arrufo: 2.6, lanzamiento: 7, abanico: 0.3, yNum: 42, altoNum: 3.2});
  N.amurada(g, c, k.sup2, 34, 1.4);
  N.canon(g, k.sup, 0, 40, c.altura(40), 3.0, 4.2, 1.9, 4.6, 0.1, 'oto');
  N.vls(g, 0, 32, c.altura(32) + 0.35, 4, 8, 1.15);
  const z0 = c.altura(10) - 0.2;
  N.losa(g, k.sup, [[4.2, 27], [7.0, 24], [7.0, -6], [-7.0, -6], [-7.0, 24], [-4.2, 27]], 6.6, z0, 0.88);
  const zb = z0 + 6.6;
  N.puente(g, k, bloque6(12, 13, 25.5, 3), 3.0, zb, 5.8, 22);
  // Mástil piramidal de sigilo con el Herakles y las antenas.
  const zm = zb + 3.0;
  const base = N.chaflan(6.4, 8, 1.2, 15.5);
  const techo = N.chaflan(2.4, 2.8, 0.5, 15);
  N.prisma(g, k.sup, base, techo, 10, zm);
  N.radarGiratorio(g, k, 0, 15, zm + 10, 3.0, 2.0, 0.6, 0.5);
  N.mastilFino(g, k.sup, 0, 14, zm + 13.4, 3.5, 2);
  N.chimenea(g, k, 6.4, 8, 3.6, 0, -1, zb);
  N.lanzadores(g, N.std('#8E959A', 0.6, 0.2), -10, c.altura(-10) + 0.4, 4, 4.6, 0.36);
  N.botes(g, k, c, 2, c.altura(2) + 3.0, 6.5);
  const zh = N.hangar(g, k, c, 13, -38, -16, 6.0);
  N.mastilFino(g, k.sup, 0, -19, zh, 4, 1.8);
  rompeolas(g, k, c, 46, M);
  costados(g, k, 7.0, 0.88, 6.6, z0, {puertas: [20, -2], portillos: [6, 22, 5], rejillas: [12]});
  for (const s of [-1, 1]) balsas(g, s * 5.9, -4, 4, z0 + 6.6);
  for (const s of [-1, 1]) satcom(g, k, s * 3.0, 6, zb, 0.8);
  verga(g, k, 0, 14, zm + 16, 5);
  latigos(g, k, c, [28, -30]);
  N.popa(g, c, pais, -38, 34, 2.2);
  return N.normalizar(g, L, {naval: true, manga: M / 2 / L, proa: 0.5, popa: -0.5, metros: [L, M, 32]});
};

/**
 * Corbeta lanzamisiles Molniya (Proyecto 12418, Rusia; Vietnam construyó la mayoría en Ba Son): 56,9 m × 10,2 m
 * (Almaz). Cañón AK-176M de 76 mm a proa, cuatro lanzadores cuádruples de Kh-35 Uran (dos por banda, en ángulo) en el
 * combés, superestructura con el mástil del radar Positive-E en su radomo, dos AK-630 a popa y el director de tiro.
 * Pintura gris de la Armada popular de Vietnam con su número de costado. Alturas estimadas (±10 %).
 */
const molniya = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = N.kit(pais);
  const L = 56.9;
  const M = 10.2;
  const c = N.casco(g, {eslora: L, manga: M, francobordo: 3.8, arrufo: 1.6, lanzamiento: 4.5, proa: 0.45, popa: 0.06, espejo: 0.9, llenado: 1.6,
    redondez: 1.1, ensanche: 0.88, franja: 0.7, calado: 1.2, borde: 0.3, espuma: 0.75}, k.e);
  N.escoben(g, c, 24, 3.1, 0.35);
  N.numeroCasco(g, c, numero, k.e, 18, 1.8);
  N.canon(g, k.sup, 0, 18.5, c.altura(18.5), 2.2, 3.0, 1.4, 3.6, 0.08, 'redondo');
  const z0 = c.altura(6);
  N.losa(g, k.sup, [[2.4, 13], [4.2, 11], [4.2, -3], [-4.2, -3], [-4.2, 11], [-2.4, 13]], 3.2, z0, 0.9);
  const zb = z0 + 3.2;
  N.puente(g, k, [[1.9, 11.8], [3.4, 10.2], [3.4, 6], [-3.4, 6], [-3.4, 10.2], [-1.9, 11.8]], 2.2, zb, 3.6, 8.5);
  // Mástil de celosía con el radomo del Positive-E y antenas.
  const tope = N.celosia(g, k.sup, 0, 4.2, zb + 2.2, 5.5, 2.2, 1.0, 2, 0.3);
  N.esfera(g, k.blanco, 1.2, tope.x, tope.y, tope.z + 1.1, 1, 1, 0.85, 14);
  N.mastilFino(g, k.sup, 0, tope.y - 0.6, tope.z + 2.0, 2.6, 1.4);
  // Lanzadores cuádruples de Uran: haces inclinados a ambas bandas, dos por banda.
  const m = N.std('#7E868B', 0.6, 0.25);
  for (const s of [-1, 1]) for (const y of [-2, -7.5]) {
    const h = new THREE.Group();
    h.position.set(s * 2.8, y, c.altura(y) + 0.5);
    h.rotation.set(0.2, 0, s * 0.35);
    g.add(h);
    N.bloque(h, m, 1.6, 4.4, 1.5, 0, 0, 0, 0.1);
    N.panel(h, N.std('#3A3E42', 0.7, 0.2), 1.4, 1.3, 0.04, V(0, 2.22, 0.75), V(0, 1, 0));
  }
  N.caseta(g, k.sup, 6.4, 7, 2.2, 0, -14.5, c.altura(-14.5));
  for (const s of [-1, 1]) N.ciws(g, k.sup, s * 1.9, -17, c.altura(-17) + 2.2, 'ak630', Math.PI + s * 0.4);
  N.cupula(g, k.blanco, 0.7, 0, -12.5, c.altura(-12.5) + 2.2, 10);
  N.barandilla(g, c, -L / 2 + 0.6, -19);
  N.barandilla(g, c, 13, 26);
  N.herrajes(g, c, [23, -24]);
  costados(g, k, 4.2, 0.9, 3.2, z0, {puertas: [8, -1], portillos: [1, 10, 4]});
  for (const s of [-1, 1]) balsas(g, s * 3.6, -12.5, -10.5, c.altura(-11) + 0.1);
  verga(g, k, 0, tope.y, tope.z - 0.5, 3.4);
  latigos(g, k, c, [10, -20], 4.5);
  N.ensena(g, pais, 0, -L / 2 + 0.4, c.altura(-L / 2 + 0.4), 1.4);
  return N.normalizar(g, L, {naval: true, manga: M / 2 / L, proa: 0.5, popa: -0.5, metros: [L, M, 20]});
};

/**
 * Lancha lanzamisiles KCR-60M / clase Sampari (PT PAL, Indonesia): ≈ 59,8 m × 8,1 m (PT PAL; redondeado). Casco de
 * acero de proa fina, superestructura compacta con el puente y un mástil de radar, cañón Bofors de 57 mm a proa, dos
 * lanzadores dobles de C-705 a popa y cañón de 20 mm. Alturas estimadas (±15 %).
 */
const kcr60 = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = N.kit(pais);
  const L = 59.8;
  const M = 8.1;
  const c = N.casco(g, {eslora: L, manga: M, francobordo: 3.4, arrufo: 1.5, lanzamiento: 4.5, proa: 0.46, popa: 0.06, espejo: 0.9, llenado: 1.6,
    redondez: 1.05, ensanche: 0.88, franja: 0.6, calado: 1.0, borde: 0.25, espuma: 0.8}, k.e);
  N.escoben(g, c, 25, 2.8, 0.3);
  N.numeroCasco(g, c, numero, k.e, 19, 1.7);
  N.canon(g, k.sup, 0, 19, c.altura(19), 2.0, 2.8, 1.3, 3.4, 0.07, 'sigilo');
  const z0 = c.altura(6);
  N.losa(g, k.sup, [[2.0, 13], [3.5, 11.2], [3.5, -5], [-3.5, -5], [-3.5, 11.2], [-2.0, 13]], 3.0, z0, 0.9);
  const zb = z0 + 3.0;
  N.puente(g, k, [[1.6, 12], [2.9, 10.6], [2.9, 6], [-2.9, 6], [-2.9, 10.6], [-1.6, 12]], 2.2, zb, 3.1, 9);
  const pm: P2[] = [[0.9, 5.6], [1.4, 5.0], [1.4, 2.2], [0.9, 1.6], [-0.9, 1.6], [-1.4, 2.2], [-1.4, 5.0], [-0.9, 5.6]];
  N.losa(g, k.sup, pm, 4.2, zb + 2.2, 0.55);
  N.radarGiratorio(g, k, 0, 3.6, zb + 6.4, 2.0, 0.6, 0.5, 0.3);
  N.mastilFino(g, k.sup, 0, 2.6, zb + 6.4, 2.6, 1.4);
  N.lanzadores(g, N.std('#8E959A', 0.6, 0.2), -14, c.altura(-14) + 0.3, 2, 4.4, 0.3);
  N.cilindro(g, k.sup, 0.5, 0.45, 0.8, 0, -21, c.altura(-21), 8);
  N.barra(g, k.metal, V(0, -21, c.altura(-21) + 0.7), V(0, -19.6, c.altura(-21) + 0.8), 0.05);
  N.bote(g, 4.5, 0, -7.5, c.altura(-7.5) + 0.4);
  N.barandilla(g, c, -L / 2 + 0.6, -6);
  N.barandilla(g, c, 13, 27);
  N.herrajes(g, c, [24, -25]);
  costados(g, k, 3.5, 0.9, 3.0, z0, {puertas: [8, -3], portillos: [-2, 10, 5]});
  for (const s of [-1, 1]) balsas(g, s * 2.9, -4.5, -2.8, z0 + 3.0);
  satcom(g, k, 0, -3, z0 + 3.0, 0.7);
  latigos(g, k, c, [12, -18], 4.5);
  N.ensena(g, pais, 0, -L / 2 + 0.4, c.altura(-L / 2 + 0.4), 1.3);
  return N.normalizar(g, L, {naval: true, manga: M / 2 / L, proa: 0.5, popa: -0.5, metros: [L, M, 17]});
};

/**
 * Buque de asalto anfibio Trieste (L9890, Fincantieri, Italia): 245 m de eslora y cubierta de vuelo de ≈ 230 m × 36 m
 * (Marina Militare). Dos islas separadas a estribor (la de proa con el puente y la de popa con el control de vuelo),
 * rampa de salto de 12° a proa desplazada a babor, dos ascensores laterales, dique inundable a popa. F-35B, AV-8B y
 * helicópteros en cubierta. Alturas de las islas y posiciones, estimadas sobre fotos.
 */
const trieste = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = N.kit(pais);
  const c = N.casco(g, {eslora: 245, manga: 33, francobordo: 15, lanzamiento: 9, proa: 0.3, popa: 0.06, espejo: 0.95, llenado: 2.2,
    redondez: 1.4, ensanche: 0.95, franja: 1.4, borde: 0}, k.e);
  const zc = 17.5;
  const contorno: P2[] = [[-14, 121], [-2, 121], [6, 114], [13, 100], [18, 70], [18, -118], [16, -122], [-17, -122], [-18, -116], [-18, 80], [-17, 104]];
  const v = N.cubiertaVuelo(g, k, c, 'trieste', contorno, zc, 2.0, (p) => {
    N.trazo(p, [[-2, -118], [-2, 96]], 'rgba(240,240,232,0.8)', 0.5, [6, 4]);
    for (let i = 0; i < 6; i++) N.tomaHeli(p, -4, -100 + i * 31, 5.5, String(i + 1));
    N.ascensor(p, 8, -40, 18, -26);
    N.ascensor(p, -18, -84, -8, -70);
    N.rotular(p, numero.replace('L', ''), -3, 78, 9);
  });
  // Rampa de 12° desplazada a babor: ocupa solo la mitad izquierda de la proa.
  N.rampa(g, v, k.sup2, (y) => N.anchoEn(contorno, y)[0] + 0.3, (y) => Math.min(N.anchoEn(contorno, y)[1] - 0.3, 2), 100, 120.5, 5.6, 'trieste');
  N.numeroCasco(g, c, numero, k.e, 100, 4.6, 8);
  N.escoben(g, c, 108, 6.6, 0.85);
  // Isla de proa (puente, mástil con el radar de doble banda) e isla de popa (control de vuelo, chimenea y mástil).
  const xi = 14.2;
  const zt1 = N.isla(g, k, xi, 18, 52, 7.2, zc, 8, 6, [34, 50]);
  const b1 = N.chaflan(5.4, 7, 1.4, 40, xi);
  const t1 = N.chaflan(4.2, 5.6, 1.1, 40, xi);
  N.prisma(g, k.sup, b1, t1, 8, zt1);
  for (const i of [0, 2, 4, 6]) {
    const cp = N.caraPrisma(b1, t1, i, 8, zt1, 0.6);
    N.aesa(g, 1.8, 2.4, cp.p, cp.n, 0.22);
  }
  N.mastilFino(g, k.sup, xi, 40, zt1 + 8, 6, 3);
  const zt2 = N.isla(g, k, xi, -46, -10, 7.2, zc, 8, 5, [-24, -12]);
  N.caseta(g, k.sup, 5, 7.5, 6, xi, -36, zc + 8);
  N.bocaHumo(g, 3.2, 4.4, xi, -36.4, zc + 14);
  N.radarGiratorio(g, k, xi, -17, zt2, 5.6, 2.0, 0.8, 0.5);
  N.mastilFino(g, k.sup, xi, -20, zt2, 6, 2.6);
  for (const [x, y, r] of [[16.5, 92, -0.6], [-16, -118, 2.6]] as const) N.patrocinador(g, k, x, y, zc - 0.6, 'ram', r);
  for (const [x, y, r] of [[8, 70, 2.4], [8, 56, 2.4], [-10, 44, 2.4]] as const) N.avion(g, 'f35', x, y, zc, r, '#6E757A');
  N.avion(g, 'harrier', -10, 4, zc, 0.2, '#7D868C');
  for (const [x, y, r] of [[-5, -100, 0], [-5, -69, 0], [8, -88, 1.6]] as const) N.avion(g, 'helo', x, y, zc, r, '#6E7A70');
  // Balsas salvavidas en las bandas bajo la cubierta de vuelo, SATCOM y vergas de las islas, látigos.
  for (const s of [-1, 1]) for (const y of [40, -10, -60]) balsas(g, s * 17.2, y - 5, y + 5, zc - 3.2);
  for (const y of [20, 46]) satcom(g, k, xi, y, zt1, 1.2);
  verga(g, k, xi, 40, zt1 + 13, 6);
  N.ensena(g, pais, 0, -120, zc - 3, 2.8);
  return N.normalizar(g, 245, {naval: true, manga: 18 / 245, proa: 0.5, popa: -0.5, metros: [245, 36, 50]});
};

/**
 * Portahelicópteros Izumo (DDH-183, JMSDF) tal como sirve de portahelicópteros: 248 m × 38 m (cifras públicas), con la
 * proa trapezoidal de cubierta que se estrecha (el Kaga, pieza aparte, ya tiene la proa cuadrada de su conversión para
 * F-35B). Isla larga a estribor con dos chimeneas y las caras del FCS-3, Phalanx y SeaRAM en los extremos, cinco
 * tomas numeradas, SH-60K y un MCH-101 en cubierta.
 */
const izumo = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = N.kit(pais);
  const c = N.casco(g, {eslora: 240, manga: 33, francobordo: 13.5, lanzamiento: 8, proa: 0.34, popa: 0.1, espejo: 0.88, llenado: 2.2,
    redondez: 1.4, ensanche: 0.93, franja: 1.4, borde: 0}, k.e);
  const zc = 17;
  const contorno: P2[] = [[-5, 124], [5, 124], [16, 100], [20, 64], [20, -110], [18, -124], [-18, -124], [-20, -110], [-20, 64], [-16, 100]];
  N.cubiertaVuelo(g, k, c, 'izumo', contorno, zc, 2.4, (p) => {
    N.trazo(p, [[-4, -118], [-4, 116]], 'rgba(240,240,232,0.8)', 0.5, [6, 4]);
    for (let i = 0; i < 5; i++) N.tomaHeli(p, -4, -95 + i * 42, 6.5, String(i + 1));
    N.trazo(p, [[-14, -118], [-14, 96]], 'rgba(232,196,60,0.65)', 0.35);
    N.rotular(p, numero, -4, 108, 9);
    N.ascensor(p, -6, 40, 6, 58);
    N.ascensor(p, 13, -58, 20, -42);
  });
  N.numeroCasco(g, c, numero, k.e, 104, 6, 8.5);
  N.escoben(g, c, 108, 7, 0.85);
  const xi = 19;
  N.losa(g, k.sup, [[xi - 3, 26], [xi + 4, 26], [xi + 5, 22], [xi + 5, -40], [xi - 3, -40], [xi - 4, -36], [xi - 4, 22]], 9, zc, 0.95);
  const p2: P2[] = [[xi - 2.6, 22], [xi + 3.6, 22], [xi + 4.2, 18], [xi + 4.2, 4], [xi - 3.4, 4], [xi - 3.4, 18]];
  N.losa(g, k.sup, p2, 6, zc + 9, 0.92);
  const cv = N.caraLosa(p2, 0, 6, 0.92, 0.6);
  N.cristalera(g, 6, 1.5, cv.p.add(V(0, 0, zc + 9)), cv.n, 6);
  const cl = N.caraLosa(p2, 4, 6, 0.92, 0.6);
  N.cristalera(g, 12, 1.4, cl.p.add(V(0, 0, zc + 9)), cl.n, 8);
  const pm: P2[] = [[xi - 1.4, 16], [xi + 1.4, 16], [xi + 2.6, 14], [xi + 2.6, 9], [xi - 2.6, 9], [xi - 2.6, 14]];
  N.losa(g, k.sup, pm, 9, zc + 15, 0.66);
  for (const i of [0, 2, 3, 4]) {
    const cp = N.caraLosa(pm, i, 9, 0.66, 0.45);
    N.aesa(g, 2.2, 2.6, cp.p.add(V(0, 0, zc + 15)), cp.n, 0.25);
  }
  N.mastilFino(g, k.sup, xi, 12, zc + 24, 7, 4.5);
  for (const y of [-6, -26]) {
    N.tronco(g, k.sup, 6.5, 10, 7, xi + 0.6, y, zc + 9, 0.8, 1.6, 0.6);
    N.bocaHumo(g, 4, 6, xi + 0.6, y - 0.4, zc + 16);
  }
  for (const [x, y, t, r] of [[12, 112, 'phalanx', -0.4], [-12, 112, 'ram', 0.4], [15, -120, 'ram', -2.7], [-15, -120, 'phalanx', 2.7]] as const) {
    N.patrocinador(g, k, x, y, zc - 0.6, t, r);
  }
  for (const [x, y, r] of [[-4, -95, 0], [-4, -53, 0], [-4, -11, 0], [10, 70, 1.6]] as const) N.avion(g, 'helo', x, y, zc, r, '#7C868D');
  N.avion(g, 'helo', 10, 84, zc, 1.6, '#5E6A70');
  for (const s of [-1, 1]) for (const y of [50, 0, -60]) balsas(g, s * 19.6, y - 5, y + 5, zc - 3.2);
  for (const y of [-14, 20]) satcom(g, k, xi, y, zc + 9, 1.2);
  verga(g, k, xi, 12, zc + 30, 7);
  N.ensena(g, pais, 0, -121, c.altura(-120) - 1, 2.8);
  return N.normalizar(g, 248, {naval: true, manga: 19 / 248, proa: 0.5, popa: -0.5, metros: [248, 38, 48]});
};

/**
 * Fragata FDI (Frégate de Défense et d'Intervention, Naval Group; «Belharra» de exportación): francesas clase Amiral
 * Ronarc'h y griegas clase Kimon (FDI HN, cuatro). 121,6 m × 17,7 m, 4.500 t (Naval Group / Marine nationale). Rasgos
 * que la delatan: la PROA INVERTIDA (la roda avanza bajo el agua y la cubierta queda atrás) y el gran MÁSTIL INTEGRADO
 * PSIM, una torre de cuatro caras que se estrecha con las cuatro antenas planas del radar Sea Fire, sobre un puente
 * corrido; cañón Oto 76/62 Super Rapido, 16 celdas Sylver A50 del Aster 30 delante del puente, ocho Exocet MM40 en el
 * combés, chimeneas bajas a las bandas y hangar para un NH90. Las griegas añaden RAM sobre el hangar. Alturas
 * estimadas sobre fotos (±10 %).
 */
const fdi = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = N.kit(pais);
  const L = 121.6;
  const M = 17.7;
  const c = cascoBuque(g, k, L, M, numero, {francobordo: 7.0, arrufo: 1.6, lanzamiento: 0.6, abanico: 0.2, yNum: 44, altoNum: 3.4});
  // Proa invertida: la roda baja hacia proa desde la cubierta y avanza bajo la flotación (cuña de casco).
  N.perfil(g, k.sup2, [[L / 2 - 1.2, -1.2], [L / 2 + 2.4, -1.2], [L / 2 + 2.6, 0.4], [L / 2 - 1.4, c.altura(L / 2 - 1.4) - 0.2]], 2.2, 0, 0, 0, 0.3);
  N.perfil(g, k.sup2, [[L / 2 - 5, -1.2], [L / 2 - 1.2, -1.2], [L / 2 - 1.4, c.altura(L / 2 - 2) - 0.2], [L / 2 - 6, c.altura(L / 2 - 6) - 0.4]],
    4.2, 0, 0, 0, 0.3);
  N.amurada(g, c, k.sup2, 40, 1.4);
  N.canon(g, k.sup, 0, 44, c.altura(44), 3.0, 4.2, 1.9, 4.6, 0.1, 'oto');
  N.vls(g, 0, 36, c.altura(36) + 0.35, 2, 8, 1.3);
  // Superestructura de proa (puente) y el PSIM encima.
  const z0 = c.altura(14) - 0.2;
  N.losa(g, k.sup, [[4.6, 32], [7.8, 28.5], [7.8, -4], [-7.8, -4], [-7.8, 28.5], [-4.6, 32]], 6.8, z0, 0.9);
  const zb = z0 + 6.8;
  N.puente(g, k, bloque6(13.6, 18, 30.5, 3.2), 3.2, zb, 6.6, 27);
  const zm = zb + 3.2;
  const base = N.chaflan(9.4, 10.4, 2.6, 22);
  const techo = N.chaflan(5.2, 5.8, 1.4, 21.4);
  N.prisma(g, k.sup, base, techo, 15, zm);
  for (const i of [0, 2, 4, 6]) {
    const cp = N.caraPrisma(base, techo, i, 15, zm, 0.5);
    N.aesa(g, 3.0, 3.6, cp.p, cp.n, 0.25);
  }
  // Remate del PSIM: anillo de antenas de guerra electrónica y radomos.
  N.cilindro(g, k.sup, 2.6, 2.4, 2.2, 0, 21.4, zm + 15, 8);
  N.cupula(g, k.blanco, 1.3, 0, 21.4, zm + 17.2, 12);
  N.mastilFino(g, k.sup, 0, 21.0, zm + 18.4, 4.0, 2.2);
  // Combés con los Exocet cruzados, chimeneas bajas a las bandas y botes.
  N.lanzadores(g, N.std('#8E959A', 0.6, 0.2), -8, c.altura(-8) + 0.4, 4, 5.8, 0.4);
  for (const s of [-1, 1]) N.chimenea(g, k, 3.0, 5.2, 2.6, s * 5.0, -1, zb - 0.2, false, 0.6);
  N.botes(g, k, c, -14, c.altura(-14) + 2.8, 7);
  const zh = N.hangar(g, k, c, 13.4, -38, -20, 6.2);
  if (pais === 'GRC') N.ciws(g, k.sup, 0, -23, zh, 'ram', Math.PI);
  else N.mastilFino(g, k.sup, 0, -23, zh, 3.5, 1.8);
  rompeolas(g, k, c, 50, M);
  costados(g, k, 7.8, 0.9, 6.8, z0, {puertas: [24, 2], portillos: [6, 26, 6], rejillas: [12]});
  for (const s of [-1, 1]) balsas(g, s * 6.4, -2, 6, zb);
  satcom(g, k, 0, 2, zb, 0.9);
  verga(g, k, 0, 21.0, zm + 21.5, 5);
  latigos(g, k, c, [34, -34]);
  N.popa(g, c, pais, -38, 38, 2.4);
  return N.normalizar(g, L, {naval: true, manga: M / 2 / L, proa: 0.5, popa: -0.5, metros: [L, M, 38]});
};

/**
 * Fragata clase Miecznik (programa polaco, PGZ–Babcock, sobre el diseño Arrowhead 140 de la Type 31 británica; la
 * primera, ORP Wicher, botada en 2025; tres encargadas). 138,7 m × 19,75 m, ≈ 7.000 t (Babcock / PGZ). Casco de la
 * Arrowhead con el castillo alto y largo y la proa lanzada; un bloque de superestructura largo con el puente adelantado
 * y el MÁSTIL CERRADO de cuatro caras con el radar AESA Thales NS200 arriba; cañón Bofors 57 mm Mk3 a proa, celdas
 * del CAMM (Sea Ceptor) en el castillo, NSM en el combés, chimenea ancha a popa del mástil y hangar para el AW101.
 * Armamento según lo publicado por PGZ y Babcock (puede cambiar en construcción); alturas estimadas (±10 %).
 */
const miecznik = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = N.kit(pais);
  const L = 138.7;
  const M = 19.75;
  const c = cascoBuque(g, k, L, M, numero, {francobordo: 7.8, arrufo: 3.2, lanzamiento: 10, abanico: 0.28, yNum: 52, altoNum: 3.6});
  N.amurada(g, c, k.sup2, 48, 1.2);
  N.canon(g, k.sup, 0, 52, c.altura(52), 3.2, 5.0, 2.0, 4.2, 0.08, 'sigilo');
  N.vls(g, 0, 43.5, c.altura(43.5) + 0.35, 3, 8, 1.05, 'redonda');
  const z0 = c.altura(16) - 0.2;
  N.losa(g, k.sup, [[5.0, 38], [8.6, 34.5], [8.6, -12], [-8.6, -12], [-8.6, 34.5], [-5.0, 38]], 7.0, z0, 0.92);
  const zb = z0 + 7.0;
  N.puente(g, k, bloque6(15.2, 24, 36.5, 3.4), 3.3, zb, 7.4, 32);
  // Mástil cerrado de cuatro caras con el NS200 (las cuatro caras planas arriba) y el mastelero.
  const zm = zb + 3.3;
  const base = N.chaflan(8.2, 9.2, 2.0, 27);
  const techo = N.chaflan(5.6, 6.2, 1.4, 26.6);
  N.prisma(g, k.sup, base, techo, 13, zm);
  for (const i of [0, 2, 4, 6]) {
    const cp = N.caraPrisma(base, techo, i, 13, zm, 0.78);
    N.aesa(g, 2.6, 2.6, cp.p, cp.n, 0.25);
  }
  N.cupula(g, k.blanco, 1.1, 0, 26.6, zm + 13, 12);
  N.mastilFino(g, k.sup, 0, 26.6, zm + 14.1, 5.0, 2.6);
  N.chimenea(g, k, 7.6, 9.0, 6.4, 0, 6, zb, true);
  N.lanzadores(g, N.std('#8E959A', 0.6, 0.2), -4, c.altura(-4) + 7.4, 4, 4.2, 0.36);
  N.botes(g, k, c, -6, c.altura(-6) + 3.2, 8);
  const zh = N.hangar(g, k, c, 15.6, -48, -14, 7.0);
  N.ciws(g, k.sup, 0, -17, zh, 'phalanx', Math.PI);
  rompeolas(g, k, c, 58, M);
  costados(g, k, 8.6, 0.92, 7.0, z0, {puertas: [30, 0], portillos: [12, 32, 7], rejillas: [20, -6]});
  for (const s of [-1, 1]) balsas(g, s * 7.2, -10, 0, zb);
  for (const s of [-1, 1]) satcom(g, k, s * 3.8, 14, zb, 1.0);
  verga(g, k, 0, 26.6, zm + 17.5, 6.5);
  latigos(g, k, c, [40, -40]);
  N.popa(g, c, pais, -48, 46, 2.6);
  return N.normalizar(g, L, {naval: true, manga: M / 2 / L, proa: 0.5, popa: -0.5, metros: [L, M, 40]});
};

const naval = (clave: string, a: Omit<ArmaHueco, 'crear'>, f: (pais: string) => THREE.Group): [string, ArmaHueco] =>
  [clave, {...a, crear: N.nueva(clave, a.origen, a.paises, f)}];
const submarino = (clave: string, a: Omit<ArmaHueco, 'crear'>, f: (pais: string) => Parameters<typeof N.submarinoCfg>[1]): [string, ArmaHueco] =>
  [clave, {...a, crear: N.nueva(clave, a.origen, a.paises, (p) => N.submarinoCfg(p, f(p)))}];
const num = (tabla: Record<string, string>, pais: string, defecto: string) => tabla[pais] ?? defecto;

// ══ AVIONES, HELICÓPTERO Y DRONES ══════════════════════════════════════════════════

const A = KIT_AVIONES;

// Esquemas de pintura nuevos en el kit de aviones (a ojo sobre fotos públicas).
Object.assign(A.ESQUEMAS, {
  // A-29 de la FAB: verde oscuro y gris en manchas, vientre gris claro.
  'verde-tucano': {base: '#5A6450', manchas: ['#3F4A3D', '#7D8274'], bajo: '#A3AAAD', dibujo: 'manchas'},
  // MQ-28: gris oscuro uniforme de baja observabilidad.
  'gris-ghost-bat': {base: '#5C6267', bajo: '#62686D', dibujo: 'liso', brillo: 0.3},
  // M-346 de la Aeronautica Militare: gris claro.
  'gris-m346': {base: '#8E959B', bajo: '#9EA5AA', dibujo: 'liso'},
  // F-4E iraní: «Asia Minor» de tres tonos (arena, marrón y gris verdoso) con vientre gris claro.
  'asia-minor': {base: '#C2A47A', manchas: ['#8A6A49', '#7C8278'], bajo: '#B9BEC0', dibujo: 'manchas'},
} satisfies Record<string, unknown>);

// ── Detalle de segunda pasada (al nivel del F-35 y los cazas aprobados): juntas de los mandos (alerones, flaps,
// timones), paneles de registro y remaches calcados sobre la chapa, antenas de cuchilla, balizas anticolisión, sonda
// pitot y pilones. Las juntas se sacan de las propias secciones de cada superficie (borde de salida = ataque − cuerda).

/** Junta de mando: contorno oscuro con la línea de la bisagra (calco con recorte alfa). */
const texMando = () => A.lienzo('ph-mando', 128, 128, (c, w, h) => {
  c.clearRect(0, 0, w, h);
  c.strokeStyle = '#262A2E';
  c.lineWidth = 5;
  c.strokeRect(3, 3, w - 6, h - 6);
  c.lineWidth = 3;
  c.setLineDash([10, 8]);
  c.beginPath();
  c.moveTo(3, 14);
  c.lineTo(w - 3, 14);
  c.stroke();
});
/** Paneles de registro y filas de remaches (calco con recorte alfa). */
const texPaneles = () => A.lienzo('ph-paneles', 256, 256, (c, w, h) => {
  c.clearRect(0, 0, w, h);
  c.strokeStyle = '#2C3035';
  c.lineWidth = 3;
  for (const [x, y, a, b] of [[20, 24, 90, 70], [140, 30, 90, 50], [40, 130, 70, 90], [150, 120, 80, 110], [8, 6, 240, 244]]) c.strokeRect(x, y, a, b);
  c.fillStyle = '#2C3035';
  for (let y = 12; y < h; y += 10) for (const x of [6, w - 8]) c.fillRect(x, y, 3, 3);
  for (let x = 12; x < w; x += 10) c.fillRect(x, 112, 3, 3);
});

/** Estación de una superficie (secciones [x, y ataque, z, cuerda, espesor]) a la fracción f de su envergadura. */
const enSuperficie = (secs: SecAla[], f: number) => {
  const d = [0];
  for (let i = 1; i < secs.length; i++) d.push(d[i - 1] + Math.hypot(secs[i][0] - secs[i - 1][0], secs[i][2] - secs[i - 1][2]));
  const t = f * d[d.length - 1];
  let i = 1;
  while (i < secs.length - 1 && d[i] < t) i++;
  const k = (t - d[i - 1]) / Math.max(1e-6, d[i] - d[i - 1]);
  return secs[i - 1].map((v, j) => v + (secs[i][j] - v) * k);
};

/**
 * Mando de vuelo calcado en una superficie: de la fracción f0 a f1 de la envergadura, `prof` de la cuerda desde el
 * borde de salida. Horizontal (alas, planos): por arriba y a las dos bandas; vertical (deriva): por los dos costados.
 */
const mando = (g: THREE.Group, secs: SecAla[], f0: number, f1: number, prof: number, espejo = true) => {
  const m = A.matCalco(texMando(), 'ph-mando');
  const a = enSuperficie(secs, f0), b = enSuperficie(secs, f1), c = enSuperficie(secs, (f0 + f1) / 2);
  const cuerda = c[3] * prof;
  const yc = c[1] - c[3] + cuerda / 2 + 0.02;
  if (Math.abs(b[2] - a[2]) > Math.abs(b[0] - a[0])) {
    for (const s of [-1, 1]) A.calcar(g, m, cuerda, Math.abs(b[2] - a[2]), [c[0] + s * 30, yc, c[2]], [-s, 0, 0], [0, 0, 1]);
  } else {
    for (const s of espejo ? [-1, 1] : [1]) A.calcar(g, m, Math.abs(b[0] - a[0]), cuerda, [s * c[0], yc, 30], [0, 0, -1], [0, 1, 0]);
  }
};

/**
 * Detalle común de un avión: paneles de registro sobre el lomo (`paneles`, y de cada calco y su ancho), antenas de
 * cuchilla en el lomo y el vientre, baliza roja anticolisión arriba y abajo, sonda pitot en el morro y pilones bajo el
 * ala (x de cada uno, mirrored), colgados del intradós.
 */
const aderezoAvion = (g: THREE.Group, fus: Sec[], o: {paneles?: [number, number][]; lomo?: number[]; vientre?: number[]; baliza?: number;
  pitot?: [number, number, number, number]; pilones?: {ala: SecAla[]; xs: number[]; largo: number}}) => {
  const mp = A.matCalco(texPaneles(), 'ph-paneles');
  for (const [y, w] of o.paneles ?? []) A.calcar(g, mp, w, w * 1.1, [0, y, 30], [0, 0, -1], [0, 1, 0]);
  const gris = A.std('#3A3F44', 0.5, 0.4);
  const cuchilla = A.memo('ph-antena', () => A.conAO(new THREE.BoxGeometry(0.035, 0.26, 0.2).translate(0, 0, 0.1)
    .applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, 0, -0.6, 0)), 1));
  for (const y of o.lomo ?? []) A.poner(g, cuchilla, gris, 0, y, A.seccionEn(fus, y)[2] - 0.01);
  for (const y of o.vientre ?? []) A.poner(g, cuchilla, gris, 0, y, A.seccionEn(fus, y)[3] + 0.01).rotation.y = Math.PI;
  if (o.baliza !== undefined) {
    const sec = A.seccionEn(fus, o.baliza);
    const geo = A.memo('ph-baliza', () => new THREE.SphereGeometry(0.06, 10, 6));
    for (const z of [sec[2] + 0.03, sec[3] - 0.03]) A.poner(g, geo, A.luz('#FF2A1F', 1.6), 0, o.baliza, z).castShadow = false;
  }
  if (o.pitot) {
    const [x, y, z, l] = o.pitot;
    A.barra(g, A.std('#9AA0A5', 0.3, 0.8), [x, y, z], [x, y + l, z], 0.015);
  }
  if (o.pilones) {
    const {ala, xs, largo} = o.pilones;
    for (const x of xs) {
      const f = (x - ala[0][0]) / (ala[ala.length - 1][0] - ala[0][0]);
      const sec = enSuperficie(ala, Math.min(1, Math.max(0, f)));
      const yc = sec[1] - sec[3] * 0.45;
      for (const s of [-1, 1]) {
        const p = A.poner(g, A.memo(`ph-pilon${largo}`, () => A.conAO(new THREE.BoxGeometry(0.07, largo, largo * 0.22).translate(0, 0, -largo * 0.11), 0.8)),
          A.std('#5D6268', 0.6, 0.3), s * x, yc, sec[2] - sec[4] * 0.3);
        p.castShadow = true;
      }
    }
  }
};

/** Hélice tractora o propulsora (eje y): cono, palas y disco del giro, en un pivote «rotor» que anima animarRotores. */
const heliceAvion = (g: THREE.Object3D, y: number, z: number, R: number, palas: number, cuerda: number, color = '#2A2C2E') => {
  const r = new THREE.Group();
  r.name = 'rotor';
  r.position.set(0, y, z);
  r.rotation.x = -Math.PI / 2;
  r.userData.rotor = {vel: 18};
  g.add(r);
  const pala = A.memo(`ph-pala${R}|${cuerda}`, () => {
    const s = new THREE.Shape([new THREE.Vector2(R * 0.12, -cuerda * 0.35), new THREE.Vector2(R * 0.55, -cuerda * 0.5), new THREE.Vector2(R * 0.97,
      -cuerda * 0.32), new THREE.Vector2(R, 0), new THREE.Vector2(R * 0.97, cuerda * 0.28), new THREE.Vector2(R * 0.55, cuerda * 0.45),
    new THREE.Vector2(R * 0.12, cuerda * 0.3)]);
    return A.conAO(new THREE.ExtrudeGeometry(s, {depth: cuerda * 0.08, bevelEnabled: true, bevelThickness: cuerda * 0.04, bevelSize: cuerda * 0.04,
      bevelSegments: 1}).translate(0, 0, -cuerda * 0.04), 0.85);
  });
  for (let k = 0; k < palas; k++) {
    const o = A.poner(r, pala, A.std(color, 0.55, 0.3));
    o.rotation.z = (k * Math.PI * 2) / palas + 0.3;
    o.rotation.x = 0.25;
  }
  const disco = A.poner(r, A.memo(`ph-disco${R}`, () => new THREE.CircleGeometry(R, 40)), A.mat('ph-discoHelice', () => new THREE.MeshBasicMaterial({
    color: '#2A2C2E', transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide})));
  disco.castShadow = false;
  return r;
};

/**
 * Leonardo M-346 Master (Italia): entrenador avanzado y caza ligero biplaza y bimotor. 11,49 m × 9,72 m × 4,76 m
 * (Leonardo). Cabina en tándem con la burbuja escalonada, extensiones de raíz (LEX) largas que cubren las tomas de
 * aire laterales, ala media de poca flecha con raíles en las puntas, una deriva y planos de cola enterizos, dos
 * toberas juntas. Italia, Israel (Lavi), Singapur, Polonia, Grecia, Qatar, Azerbaiyán, Turkmenistán y Nigeria.
 */
const M346_FUS: Sec[] = [[11.49, 0.02, 0.1, 0.02, 0.06], [10.9, 0.28, 0.36, -0.2, 0.06], [10.0, 0.42, 0.56, -0.36, 0.04, 2.2, 2.4],
  [8.8, 0.48, 0.66, -0.44, 0.0, 2.3, 2.5], [7.5, 0.56, 0.7, -0.5, 0.0, 2.5, 2.6], [6.0, 0.86, 0.66, -0.55, 0.0, 3, 2.6],
  [4.0, 0.9, 0.58, -0.55, 0.0, 3.2, 2.6], [2.0, 0.82, 0.5, -0.5, 0.0, 3, 2.6], [0.6, 0.72, 0.42, -0.42, 0.0, 2.6, 2.4]];
const m346 = (pais?: string) => {
  const P = A.pintura(A.esquema('gris-m346', {ISR: 'gris-otan', POL: 'gris-dos-tonos', QAT: 'gris-dos-tonos'}, pais));
  const g = new THREE.Group();
  A.fuselaje(g, P, 'ph-m346', M346_FUS, 32);
  A.toma(g, P, 'ph-m346', [[7.4, 0.3, 0.1, -0.56, -0.22, 2, 2, 0.84], [6.6, 0.32, 0.1, -0.58, -0.22, 2.2, 2.2, 0.86],
    [5.2, 0.26, 0.06, -0.5, -0.2, 2.4, 2.2, 0.82], [4.2, 0.1, 0.0, -0.36, -0.15, 2, 2, 0.72]], true);
  A.superficie(g, P, 'ph-m346lex', [[0.5, 9.0, 0.06, 4.2, 0.08], [1.25, 5.4, 0.04, 0.45, 0.03]]);
  A.superficie(g, P, 'ph-m346ala', [[0.8, 5.4, -0.05, 3.1, 0.24], [4.86, 3.35, 0.0, 1.2, 0.06]]);
  A.superficie(g, P, 'ph-m346plano', [[0.6, 1.4, 0.05, 1.6, 0.1], [2.35, 0.3, 0.05, 0.75, 0.04]]);
  A.superficie(g, P, 'ph-m346deriva', A.derivaSecs(0, 0.45, 0, [[0, 3.3, 2.7, 0.16], [2.35, 1.05, 1.0, 0.06]]), false);
  for (const s of [-1, 1]) A.tobera(g, s * 0.36, 0.62, 0.0, 0.3, 0.6);
  A.cabina(g, P, 'ph-m346', [[9.95, 0.04, 0.62, 0.54, 0.58], [9.5, 0.36, 0.98, 0.5, 0.52], [8.4, 0.44, 1.22, 0.52, 0.52],
    [6.9, 0.42, 1.2, 0.55, 0.55], [6.2, 0.08, 0.9, 0.62, 0.62]], [9.45, 7.7], false, [8.75, 7.3]);
  A.barra(g, A.std('#3A3F44', 0.4, 0.6), [0, 11.49, 0.06], [0, 11.85, 0.06], 0.014);
  for (const s of [-1, 1]) A.barra(g, A.std('#5A6066', 0.6, 0.3), [s * 4.9, 3.0, 0.0], [s * 4.9, 4.6, 0.0], 0.04);
  A.lucesPunta(g, 4.9, 3.6, 0.06);
  A.insignias(g, pais ?? 'ITA', [3.0, 4.4], 0.7, [0, 4.8, 0.2], [0, 1.6, 2.0]);
  // Mandos: alerones y flaps, timones de profundidad (planos enterizos: solo la junta del borde), timón de dirección.
  const ala: SecAla[] = [[0.8, 5.4, -0.05, 3.1, 0.24], [4.86, 3.35, 0.0, 1.2, 0.06]];
  mando(g, ala, 0.55, 0.92, 0.28);
  mando(g, ala, 0.08, 0.52, 0.3);
  mando(g, A.derivaSecs(0, 0.45, 0, [[0, 3.3, 2.7, 0.16], [2.35, 1.05, 1.0, 0.06]]), 0.15, 0.85, 0.3);
  aderezoAvion(g, M346_FUS, {paneles: [[6.6, 0.7], [4.6, 0.8], [2.6, 0.7]], lomo: [6.0, 3.5], vientre: [7.0, 4.0], baliza: 5.2,
    pilones: {ala, xs: [1.6, 2.6, 3.6], largo: 1.0}});
  return A.normalizar(g, {modelo: 'M-346'});
};

/**
 * KAI FA-50 Fighting Eagle (Corea del Sur): caza ligero biplaza derivado del entrenador T-50, con la ayuda de Lockheed
 * Martin (por eso su aire de F-16 pequeño). 13,14 m × 9,45 m × 4,82 m (KAI). Morro con el radar, tomas de aire
 * laterales bajo las LEX, ala trapezoidal con raíles y AIM-9 en las puntas, una deriva, un motor F404 y su tobera.
 * Corea del Sur, Polonia, Filipinas, Irak, Indonesia (T-50i), Tailandia (T-50TH) y Malasia.
 */
const FA50_FUS: Sec[] = [[13.14, 0.02, 0.12, 0.02, 0.07], [12.5, 0.3, 0.4, -0.2, 0.08], [11.5, 0.45, 0.62, -0.36, 0.06, 2.2, 2.4],
  [10.2, 0.52, 0.74, -0.44, 0.02, 2.3, 2.5], [8.8, 0.58, 0.78, -0.5, 0.0, 2.5, 2.6], [7.0, 0.86, 0.72, -0.55, 0.0, 3, 2.6],
  [5.0, 0.86, 0.66, -0.55, 0.0, 3.2, 2.6], [3.0, 0.7, 0.6, -0.48, 0.0, 3, 2.6], [1.2, 0.55, 0.52, -0.4, 0.0, 2.6, 2.4],
  [0.6, 0.48, 0.48, -0.36, 0.0, 2.2, 2.2]];
const fa50 = (pais?: string) => {
  const P = A.pintura(A.esquema('gris-dos-tonos', {POL: 'gris-otan', IDN: 'gris-otan', THA: 'gris-claro'}, pais));
  const g = new THREE.Group();
  A.fuselaje(g, P, 'ph-fa50', FA50_FUS, 32);
  A.toma(g, P, 'ph-fa50', [[8.5, 0.31, 0.1, -0.6, -0.25, 2, 2, 0.84], [7.6, 0.33, 0.1, -0.62, -0.25, 2.2, 2.2, 0.86],
    [6.0, 0.27, 0.06, -0.55, -0.22, 2.4, 2.2, 0.82], [4.6, 0.1, 0.0, -0.38, -0.15, 2, 2, 0.7]], true);
  A.superficie(g, P, 'ph-fa50lex', [[0.55, 10.3, 0.08, 4.5, 0.08], [1.3, 6.6, 0.06, 0.5, 0.03]]);
  A.superficie(g, P, 'ph-fa50ala', [[0.8, 6.65, 0.0, 3.85, 0.24], [4.6, 3.95, 0.02, 1.15, 0.05]]);
  A.superficie(g, P, 'ph-fa50plano', [[0.6, 1.75, -0.05, 1.95, 0.1], [2.65, 0.5, -0.12, 0.9, 0.04]]);
  A.superficie(g, P, 'ph-fa50deriva', A.derivaSecs(0, 0.5, 0, [[0, 3.95, 3.05, 0.18], [2.65, 1.6, 1.1, 0.06]]), false);
  A.tobera(g, 0, 0.62, 0.02, 0.44, 0.85);
  A.cabina(g, P, 'ph-fa50', [[11.4, 0.04, 0.66, 0.56, 0.6], [10.9, 0.38, 1.04, 0.52, 0.54], [9.8, 0.46, 1.3, 0.54, 0.54],
    [8.1, 0.44, 1.28, 0.56, 0.56], [7.2, 0.1, 0.9, 0.64, 0.64]], [10.85, 8.95], false, [9.95, 8.55]);
  A.barra(g, A.std('#3A3F44', 0.4, 0.6), [0, 13.14, 0.07], [0, 13.5, 0.07], 0.016);
  for (const s of [-1, 1]) A.misil(g, s * 4.7, 4.45, 0.02, 2.87, 0.064);
  A.lucesPunta(g, 4.55, 4.4, 0.1);
  A.insignias(g, pais ?? 'KOR', [2.9, 5.6], 0.75, [0, 5.4, 0.2], [0, 2.0, 2.2]);
  const ala: SecAla[] = [[0.8, 6.65, 0.0, 3.85, 0.24], [4.6, 3.95, 0.02, 1.15, 0.05]];
  mando(g, ala, 0.5, 0.9, 0.3);
  mando(g, ala, 0.1, 0.48, 0.28);
  mando(g, [[0.6, 1.75, -0.05, 1.95, 0.1], [2.65, 0.5, -0.12, 0.9, 0.04]], 0.1, 0.9, 0.35);
  mando(g, A.derivaSecs(0, 0.5, 0, [[0, 3.95, 3.05, 0.18], [2.65, 1.6, 1.1, 0.06]]), 0.12, 0.8, 0.3);
  // Cañón M197 en la raíz izquierda (boca oscura) y pilones con depósito central.
  A.poner(g, A.memo('ph-fa50boca', () => new THREE.CylinderGeometry(0.05, 0.05, 0.08, 10)), A.boca(), -0.58, 10.2, 0.05);
  aderezoAvion(g, FA50_FUS, {paneles: [[7.6, 0.8], [5.4, 0.85], [3.2, 0.75]], lomo: [6.6, 4.0], vientre: [8.0, 4.5], baliza: 5.6,
    pilones: {ala, xs: [1.7, 2.8, 3.7], largo: 1.1}});
  return A.normalizar(g, {modelo: 'FA-50'});
};

/**
 * McDonnell Douglas F-4E Phantom II (Irán, Turquía, Grecia). 19,2 m × 11,7 m × 5,0 m (USAF / Boeing). Lo que lo hace
 * inconfundible: morro largo con el carenado del cañón M61 debajo, cabina en tándem con la burbuja escalonada, grandes
 * tomas laterales con la placa separadora, ala baja con los paneles exteriores en diedro de 12° y el «diente de perro»
 * en el pliegue, estabilizadores enterizos con 23° de anhedro bajo la deriva y las dos toberas J79 bajo el cono de
 * cola. Fuentes visuales libres: Wikimedia Commons («F-4E Phantom II», fotos de la USAF de dominio público y de las
 * fuerzas aéreas iraní, turca y griega). Irán: camuflaje «Asia Minor» de tres tonos desierto.
 */
const F4_FUS: Sec[] = [[19.2, 0.02, 0.06, -0.02, 0.02], [18.5, 0.3, 0.3, -0.3, 0.0], [17.0, 0.48, 0.5, -0.52, -0.02, 2.2, 2.3],
  [15.5, 0.55, 0.62, -0.64, -0.02, 2.4, 2.4], [14.0, 0.58, 0.72, -0.7, 0.0, 2.5, 2.4], [12.5, 0.6, 0.78, -0.72, 0.0, 2.6, 2.4],
  [10.0, 0.64, 0.74, -0.72, 0.0, 2.8, 2.6], [7.0, 0.9, 0.62, -0.72, 0.0, 3, 2.6], [4.2, 0.95, 0.56, -0.64, 0.0, 3, 2.6],
  [3.2, 0.55, 0.62, -0.12, 0.25, 2.4, 2.4], [0.4, 0.14, 0.72, 0.42, 0.58, 2, 2]];
const F4_ALA: SecAla[] = [[0.9, 12.3, -0.36, 5.6, 0.34], [3.6, 9.65, -0.33, 3.45, 0.17]];
const F4_PUNTA: SecAla[] = [[3.6, 9.9, -0.33, 3.25, 0.15], [5.85, 8.55, 0.15, 1.75, 0.07]];
const F4_PLANO: SecAla[] = [[0.3, 2.7, 0.55, 2.45, 0.13], [2.65, 0.95, -0.45, 1.0, 0.05]];
const F4_DERIVA = A.derivaSecs(0, 0.7, 0, [[0, 5.3, 4.3, 0.2], [2.7, 1.65, 1.45, 0.07]]);
const f4e = (pais?: string) => {
  const P = A.pintura(A.esquema('asia-minor', {TUR: 'gris-dos-tonos', GRC: 'egeo'}, pais));
  const g = new THREE.Group();
  A.fuselaje(g, P, 'ph-f4', F4_FUS, 32);
  // Tomas laterales grandes (casi rectangulares) y la placa separadora delante de cada una.
  A.toma(g, P, 'ph-f4', [[13.3, 0.4, 0.42, -0.64, -0.1, 4, 4, 0.98], [12.3, 0.42, 0.42, -0.66, -0.1, 4, 4, 1.0],
    [10.0, 0.4, 0.38, -0.64, -0.1, 3, 3, 0.94], [7.6, 0.2, 0.2, -0.46, -0.1, 2.5, 2.5, 0.74]], true);
  for (const s of [-1, 1]) A.poner(g, A.memo('ph-f4placa', () => A.conAO(new THREE.BoxGeometry(0.04, 1.3, 1.0), 0.8)), P, s * 0.6, 13.75, -0.1);
  A.superficie(g, P, 'ph-f4ala', F4_ALA);
  A.superficie(g, P, 'ph-f4punta', F4_PUNTA);
  A.superficie(g, P, 'ph-f4plano', F4_PLANO);
  A.superficie(g, P, 'ph-f4deriva', F4_DERIVA, false);
  for (const s of [-1, 1]) A.tobera(g, s * 0.5, 3.4, -0.3, 0.42, 0.75);
  A.cabina(g, P, 'ph-f4', [[15.6, 0.04, 0.66, 0.6, 0.62], [15.0, 0.42, 1.12, 0.6, 0.62], [13.6, 0.48, 1.28, 0.62, 0.62],
    [11.4, 0.46, 1.24, 0.66, 0.66], [10.6, 0.1, 0.86, 0.7, 0.7]], [14.95, 13.0, 11.6], false, [14.0, 12.0]);
  // Carenado del M61 bajo el morro con su boca, y sonda de proa.
  A.barra(g, A.std('#4A4F54', 0.6, 0.3), [0, 15.0, -0.62], [0, 18.1, -0.5], 0.13);
  A.poner(g, A.memo('ph-f4boca', () => new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10)), A.boca(), 0, 18.15, -0.5);
  A.barra(g, A.std('#3A3F44', 0.4, 0.6), [0, 19.2, 0.04], [0, 19.6, 0.04], 0.016);
  // Depósito ventral de 600 galones y Sparrow semiempotrados.
  A.misil(g, 0, 11.5, -0.95, 5.0, 0.3);
  for (const s of [-1, 1]) for (const y of [12.3, 6.8]) A.misil(g, s * 0.45, y, -0.76, 3.66, 0.1);
  A.lucesPunta(g, 5.85, 8.0, 0.16);
  const ins = pais === 'IRN' || !pais ? 'IRN' : pais;
  A.insignias(g, ins, [4.6, 8.6], 0.9, [0, 9.0, 0.2], [0, 2.4, 2.4]);
  mando(g, F4_ALA, 0.35, 0.95, 0.25);
  mando(g, F4_PUNTA, 0.1, 0.9, 0.3);
  mando(g, F4_DERIVA, 0.12, 0.8, 0.28);
  aderezoAvion(g, F4_FUS, {paneles: [[9.5, 0.9], [7.0, 1.0], [5.0, 0.9]], lomo: [10.5, 6.0], vientre: [9.0], baliza: 8.0,
    pitot: [0, 19.2, 0.04, 0.4], pilones: {ala: F4_ALA, xs: [2.4], largo: 1.3}});
  return A.normalizar(g, {modelo: 'F-4E'});
};

/**
 * Embraer C-390 / KC-390 Millennium (Brasil): transporte táctico y cisterna. 35,2 m × 35,05 m × 11,84 m (Embraer).
 * Ala alta, dos turbofanes IAE V2500 bajo el ala, cola en T, carenados del tren principal a los costados del vientre,
 * rampa trasera bajo la cola levantada, cestas de reabastecimiento bajo las alas y la cabina con su parabrisas.
 * Brasil, Portugal, Hungría, Países Bajos, Austria, Suecia, Chequia, Eslovaquia y Corea del Sur.
 */
const KC390_FUS: Sec[] = [[35.2, 0.05, 0.0, -0.45, -0.25], [34.7, 0.8, 0.6, -1.05, -0.25], [33.8, 1.5, 1.4, -1.65, -0.12],
  [32.3, 1.98, 1.98, -1.98, 0.0], [30.0, 2.08, 2.08, -2.08, 0.0, 2.2, 2.6], [12.0, 2.08, 2.08, -2.08, 0.0, 2.2, 2.6],
  [8.0, 1.8, 2.02, -1.1, 0.35, 2.2, 2.4], [4.0, 1.0, 1.92, 0.25, 1.05], [1.0, 0.4, 1.82, 1.0, 1.4], [0.3, 0.12, 1.72, 1.3, 1.5]];
const kc390 = (pais?: string) => {
  const P = A.pintura(A.esquema('gris-cisterna', {}, pais));
  const g = new THREE.Group();
  A.fuselaje(g, P, 'ph-kc390', KC390_FUS, 36, 3);
  // Parabrisas: seis paños oscuros con su marco, cada uno calcado sobre el morro con un rayo hacia el eje (así siguen
  // la curva de la chapa).
  const pano = A.lienzo('ph-pano', 64, 64, (cx, w, h) => {
    cx.fillStyle = '#9AA1A6';
    cx.fillRect(0, 0, w, h);
    cx.fillStyle = '#26303A';
    cx.fillRect(6, 6, w - 12, h - 12);
    cx.fillStyle = 'rgba(170,195,215,0.4)';
    cx.fillRect(14, 10, 5, h - 20);
  });
  for (const a of [-0.78, -0.47, -0.16, 0.16, 0.47, 0.78]) {
    const d = [-Math.sin(a), -0.28, -Math.cos(a)];
    const p0 = [2.05 * Math.sin(a), 33.15, 1.75 * Math.cos(a) - 0.1];
    A.calcar(g, A.matCalco(pano, 'ph-pano'), 0.62, 0.62, p0.map((v, k) => v - d[k] * 8), d, [0, 1, 0]);
  }
  A.ventanillas(g, 2.08, 0.5, 30.5, 26.0, 1.4);
  // Carenados del tren principal.
  A.fuselaje(g, P, 'ph-kc390spon', [[20.0, 0.1, -0.9, -1.9, -1.4, 2, 2, 1.95], [19.0, 0.6, -0.6, -2.1, -1.35, 2.2, 2.2, 2.1],
    [13.0, 0.6, -0.6, -2.1, -1.35, 2.2, 2.2, 2.1], [11.8, 0.1, -0.9, -1.8, -1.4, 2, 2, 1.95]], 18, 2, true);
  A.superficie(g, P, 'ph-kc390ala', [[0.6, 22.0, 1.95, 5.4, 0.72], [7.5, 20.6, 1.95, 4.0, 0.5], [17.5, 18.6, 1.7, 1.75, 0.2]], true, 12);
  // Carenado del encastre del ala alta sobre el lomo.
  A.fuselaje(g, P, 'ph-kc390lomo', [[23.5, 0.1, 2.05, 1.6, 1.8, 2, 2], [22.4, 1.2, 2.55, 1.5, 1.9, 2.6, 2], [17.0, 1.2, 2.55, 1.5, 1.9, 2.6, 2],
    [15.0, 0.1, 2.1, 1.6, 1.8, 2, 2]], 20, 2);
  A.superficie(g, P, 'ph-kc390deriva', A.derivaSecs(0, 2.0, 0, [[0, 8.4, 6.2, 0.6], [5.0, 5.0, 3.6, 0.36], [6.3, 4.3, 3.0, 0.3]]), false);
  A.superficie(g, P, 'ph-kc390plano', [[0.12, 5.2, 8.25, 3.5, 0.3], [6.4, 3.2, 8.45, 1.7, 0.12]]);
  A.gondola(g, P, 'ph-kc390mot', 6.0, 25.2, 0.75, 1.08, 4.6, 1.45);
  for (const s of [-1, 1]) {
    A.poner(g, A.memo('ph-warp', () => A.conAO(new THREE.LatheGeometry([[0.001, 1.6], [0.26, 1.05], [0.34, 0.0], [0.3, -1.0], [0.2, -1.3]]
      .map(([a, b]) => new THREE.Vector2(a, b)), 16), 0.75)), P[1], s * 13.5, 19.6, 1.05);
    A.poner(g, A.memo('ph-warpPil', () => A.conAO(new THREE.BoxGeometry(0.14, 1.6, 0.5))), P[1], s * 13.5, 19.6, 1.5);
  }
  // Rampa y puerta trasera: junta oscura bajo la cola levantada.
  A.poner(g, A.memo('ph-rampa', () => A.conAO(new THREE.BoxGeometry(3.2, 6.0, 0.04).rotateX(-0.32))), A.std('#4A5056', 0.7, 0.2), 0, 7.5, -0.42);
  A.lucesPunta(g, 17.4, 17.4, 1.75);
  A.insignias(g, pais ?? 'BRA', [12.0, 19.2], 1.6, [0, 28.5, 0.3], [0, 4.4, 6.0]);
  // Mandos (alerones, flaps de dos tramos, timón y profundidad), carenados de los rieles de flap bajo el ala, sonda
  // de reabastecimiento sobre la cabina, puertas de paracaidistas y antenas.
  const ala: SecAla[] = [[0.6, 22.0, 1.95, 5.4, 0.72], [7.5, 20.6, 1.95, 4.0, 0.5], [17.5, 18.6, 1.7, 1.75, 0.2]];
  mando(g, ala, 0.66, 0.95, 0.3);
  mando(g, ala, 0.1, 0.36, 0.3);
  mando(g, ala, 0.38, 0.64, 0.3);
  mando(g, [[0.12, 5.2, 8.25, 3.5, 0.3], [6.4, 3.2, 8.45, 1.7, 0.12]], 0.05, 0.95, 0.35);
  mando(g, A.derivaSecs(0, 2.0, 0, [[0, 8.4, 6.2, 0.6], [5.0, 5.0, 3.6, 0.36], [6.3, 4.3, 3.0, 0.3]]), 0.1, 0.85, 0.32);
  for (const x of [4.5, 9.5, 14.0]) for (const s of [-1, 1]) {
    const e = enSuperficie(ala, (x - 0.6) / 16.9);
    A.poner(g, A.memo('ph-canoa', () => A.conAO(new THREE.CapsuleGeometry(0.16, 1.6, 4, 8).rotateX(Math.PI / 2).scale(1, 1, 1.6), 0.8)), P[1],
      s * x, e[1] - e[3] * 0.85, e[2] - 0.22);
  }
  A.barra(g, A.std('#5A6066', 0.5, 0.4), [0.75, 32.6, 1.85], [0.75, 35.0, 1.6], 0.06);
  const puertaM = A.matCalco(texMando(), 'ph-mando');
  for (const s of [-1, 1]) A.calcar(g, puertaM, 1.0, 1.8, [s * 30, 9.6, 0.2], [-s, 0, 0], [0, 0, 1]);
  A.calcar(g, puertaM, 1.0, 1.7, [30, 30.4, 0.3], [-1, 0, 0], [0, 0, 1]);
  aderezoAvion(g, KC390_FUS, {paneles: [[28.0, 1.8], [12.5, 1.8], [6.5, 1.6]], lomo: [26.0, 24.5, 10.0], vientre: [27.0, 22.0, 10.0], baliza: 13.0,
    pitot: [1.6, 33.2, 0.4, 0.45]});
  return A.normalizar(g, {modelo: 'KC-390'});
};

/**
 * Embraer A-29 Super Tucano (Brasil): avión de ataque ligero y entrenador de turbohélice. 11,38 m × 11,14 m × 3,97 m
 * (Embraer). Morro largo con el PT6A-68C y su hélice de cinco palas, los dos escapes a los costados, cabina en tándem
 * con la burbuja de dos piezas, ala baja recta con las ametralladoras de 12,7 mm en el borde de ataque y cola
 * convencional. Pintura verde y gris de la Fuerza Aérea Brasileña (gris en la mayoría de los exportados).
 */
const A29_FUS: Sec[] = [[11.05, 0.36, 0.36, -0.36, 0.0, 2, 2], [10.4, 0.48, 0.5, -0.48, 0.0, 2.2, 2.2], [9.0, 0.54, 0.6, -0.6, 0.0, 2.4, 2.4],
  [7.2, 0.55, 0.66, -0.62, 0.0, 2.6, 2.4], [5.2, 0.5, 0.62, -0.55, 0.02, 2.4, 2.4], [3.2, 0.32, 0.5, -0.3, 0.1, 2.2, 2.2],
  [1.2, 0.16, 0.42, 0.0, 0.2, 2, 2], [0.2, 0.08, 0.38, 0.1, 0.22, 2, 2]];
const a29 = (pais?: string) => {
  const P = A.pintura(A.esquema('gris-dos-tonos', {BRA: 'verde-tucano', COL: 'verde-tucano', ECU: 'verde-tucano'}, pais));
  const g = new THREE.Group();
  A.fuselaje(g, P, 'ph-a29', A29_FUS, 30);
  // Cono de la hélice y la hélice de cinco palas (2,38 m de diámetro).
  A.poner(g, A.memo('ph-a29cono', () => A.conAO(new THREE.LatheGeometry([[0.001, 0.42], [0.14, 0.34], [0.26, 0.15], [0.31, 0.0]]
    .map(([a, b]) => new THREE.Vector2(a, b)), 18), 0.85)), A.std('#2E3134', 0.4, 0.4), 0, 11.0, 0);
  heliceAvion(g, 11.15, 0, 1.19, 5, 0.24);
  for (const s of [-1, 1]) {
    A.poner(g, A.memo('ph-a29escape', () => A.conAO(new THREE.CylinderGeometry(0.11, 0.13, 0.4, 12).rotateZ(Math.PI / 2))), A.std('#3B3632', 0.5, 0.6),
      s * 0.58, 9.55, 0.05).rotation.y = s * 0.4;
  }
  A.superficie(g, P, 'ph-a29ala', [[0.5, 6.7, -0.45, 2.35, 0.32], [5.57, 6.0, -0.15, 1.1, 0.12]]);
  A.superficie(g, P, 'ph-a29plano', [[0.2, 1.35, 0.25, 1.35, 0.12], [2.3, 0.85, 0.32, 0.7, 0.06]]);
  A.superficie(g, P, 'ph-a29deriva', A.derivaSecs(0, 0.35, 0, [[0, 2.05, 1.95, 0.16], [1.65, 0.6, 0.9, 0.08]]), false);
  A.cabina(g, P, 'ph-a29', [[8.45, 0.04, 0.66, 0.58, 0.62], [8.0, 0.38, 0.98, 0.56, 0.58], [7.0, 0.44, 1.2, 0.58, 0.58],
    [5.4, 0.42, 1.18, 0.6, 0.6], [4.6, 0.1, 0.82, 0.62, 0.62]], [7.95, 6.2], false, [7.05, 5.9]);
  for (const s of [-1, 1]) A.barra(g, A.std('#2E3134', 0.4, 0.6), [s * 1.6, 6.6, -0.38], [s * 1.6, 7.25, -0.38], 0.025);
  A.lucesPunta(g, 5.5, 5.6, -0.1);
  A.insignias(g, pais ?? 'BRA', [3.6, 5.6], 0.7, [0, 2.4, 0.25], [0, 0.9, 1.4]);
  const ala: SecAla[] = [[0.5, 6.7, -0.45, 2.35, 0.32], [5.57, 6.0, -0.15, 1.1, 0.12]];
  mando(g, ala, 0.55, 0.92, 0.28);
  mando(g, ala, 0.08, 0.52, 0.28);
  mando(g, [[0.2, 1.35, 0.25, 1.35, 0.12], [2.3, 0.85, 0.32, 0.7, 0.06]], 0.08, 0.92, 0.4);
  mando(g, A.derivaSecs(0, 0.35, 0, [[0, 2.05, 1.95, 0.16], [1.65, 0.6, 0.9, 0.08]]), 0.1, 0.85, 0.38);
  aderezoAvion(g, A29_FUS, {paneles: [[9.6, 0.8], [8.2, 0.85], [2.6, 0.5]], lomo: [4.0], vientre: [6.5, 3.6], baliza: 3.6,
    pilones: {ala, xs: [1.6, 2.6, 3.6], largo: 0.9}});
  return A.normalizar(g, {modelo: 'A-29'});
};

/**
 * Boeing MQ-28 Ghost Bat (Australia): dron de combate colaborativo («loyal wingman») de la RAAF. ≈ 11,7 m de largo
 * (Boeing); envergadura ≈ 7,3 m y alto ≈ 2,5 m estimados sobre fotos. Fuselaje de sigilo con aristas laterales, morro
 * intercambiable sin cabina, tomas de aire a los costados, ala en flecha, dos derivas inclinadas hacia fuera y una
 * tobera. La posición exacta de las tomas es una lectura de fotos.
 */
const MQ28_FUS: Sec[] = [[11.7, 0.02, 0.05, 0.0, 0.02, 1.4, 1.4], [10.8, 0.45, 0.32, -0.2, 0.04, 1.4, 1.5],
  [9.4, 0.7, 0.48, -0.32, 0.04, 1.5, 1.6], [7.5, 0.95, 0.56, -0.38, 0.03, 1.7, 1.8], [5.0, 1.0, 0.5, -0.38, 0.02, 1.8, 1.8],
  [2.5, 0.85, 0.4, -0.32, 0.02, 1.7, 1.7], [0.6, 0.55, 0.3, -0.25, 0.02, 1.6, 1.6]];
const mq28 = (pais?: string) => {
  const P = A.pintura(A.esquema('gris-ghost-bat', {}, pais));
  const g = new THREE.Group();
  A.fuselaje(g, P, 'ph-mq28', MQ28_FUS, 30);
  A.toma(g, P, 'ph-mq28', [[8.3, 0.22, 0.28, -0.22, 0.03, 1.6, 1.6, 0.98], [7.5, 0.24, 0.3, -0.24, 0.03, 1.8, 1.8, 1.0],
    [6.0, 0.18, 0.24, -0.2, 0.02, 2, 2, 0.95], [4.8, 0.06, 0.1, -0.06, 0.02, 2, 2, 0.85]], true);
  A.superficie(g, P, 'ph-mq28ala', [[0.9, 6.5, -0.05, 4.1, 0.22], [3.65, 3.25, -0.02, 1.4, 0.06]]);
  A.superficie(g, P, 'ph-mq28deriva', A.derivaSecs(0.6, 0.3, 0.6, [[0, 2.5, 2.1, 0.12], [1.4, 0.95, 0.95, 0.05]]));
  A.tobera(g, 0, 0.55, 0.02, 0.34, 0.5);
  // Ventana del sensor en el morro.
  A.poner(g, A.memo('ph-mq28sensor', () => A.conAO(new THREE.SphereGeometry(0.16, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2))),
    A.cristal(true), 0, 10.4, -0.2);
  A.lucesPunta(g, 3.6, 2.6, 0.0);
  A.insignias(g, pais ?? 'AUS', [2.2, 4.4], 0.5, undefined, undefined);
  const ala: SecAla[] = [[0.9, 6.5, -0.05, 4.1, 0.22], [3.65, 3.25, -0.02, 1.4, 0.06]];
  mando(g, ala, 0.45, 0.95, 0.25);
  mando(g, ala, 0.05, 0.42, 0.2);
  aderezoAvion(g, MQ28_FUS, {paneles: [[8.6, 0.9], [6.6, 1.2], [4.2, 1.1], [2.2, 0.9]], lomo: [5.6, 3.0], vientre: [7.0, 3.8], baliza: 4.4});
  return A.normalizar(g, {modelo: 'MQ-28'});
};

// ── Helicóptero y dron táctico (kit de src/armas-aereo-defensa.ts) ───────────────────

const H = KIT_AEREO;

/**
 * Agusta A129 Mangusta (hoy AW129D, Leonardo; Italia): helicóptero de ataque en tándem. Fuselaje de 12,28 m, rotor
 * cuatripala de 11,9 m, 3,35 m de alto (Leonardo). Cabinas escalonadas de cristal plano, cañón M197 de 20 mm de tres
 * cañas bajo la barbilla, sensor en el morro, alas cortas con lanzacohetes y misiles Spike, rotor de cola bipala a
 * babor y rueda de cola. El AW249 Fenice, su sucesor (en entrega desde 2025), es mayor; hasta tener pieza propia
 * usa este modelo.
 */
const a129 = () => {
  const g = H.tandem({
    clave: 'ph-a129',
    fus: [[6.35, 0.07, -0.1, -0.3, -0.2, 2, 2], [5.8, 0.32, 0.2, -0.55, -0.15, 2.6, 2.8], [4.8, 0.44, 0.45, -0.72, -0.1, 3, 3.2],
      [3.4, 0.5, 0.72, -0.82, -0.05, 3.2, 3.4], [1.8, 0.56, 0.92, -0.82, 0.0, 3.2, 3.4], [0.0, 0.6, 1.0, -0.75, 0.05, 3, 3.2],
      [-1.5, 0.5, 0.92, -0.5, 0.15, 2.8, 2.6], [-3.0, 0.26, 0.7, -0.08, 0.3, 2.4, 2.3], [-5.6, 0.17, 0.58, 0.12, 0.36, 2.2, 2.2],
      [-5.95, 0.14, 0.58, 0.2, 0.38, 2.2, 2.2]],
    cab: [[5.4, 0.06, 0.5, 0.4, 0.45, 2.6, 2], [5.1, 0.38, 0.85, 0.32, 0.44, 2.8, 2], [4.0, 0.43, 1.05, 0.32, 0.48, 2.8, 2],
      [3.6, 0.44, 1.1, 0.32, 0.5, 2.8, 2], [3.45, 0.45, 1.38, 0.32, 0.55, 2.8, 2], [2.5, 0.46, 1.5, 0.32, 0.6, 2.8, 2],
      [1.8, 0.4, 1.45, 0.42, 0.65, 2.6, 2], [1.6, 0.1, 1.25, 0.7, 0.85, 2.4, 2]],
    marcos: [5.05, 4.0, 3.52, 2.55, 1.75],
    lomo: [[1.8, 0.22, 1.35, 0.9, 1.0, 2.4, 2], [1.2, 0.55, 1.5, 0.8, 1.05, 2.8, 2], [-1.0, 0.56, 1.48, 0.8, 1.05, 2.8, 2],
      [-2.4, 0.32, 1.18, 0.75, 0.95, 2.4, 2], [-3.0, 0.08, 0.95, 0.75, 0.85, 2.2, 2]],
    mot: {x: 0.78, y0: 0.9, y1: -2.2, z: 1.1, r: 0.29},
    mastil: {y: 0.2, z0: 1.5, z1: 2.0},
    rotor: {y: 0.2, z: 2.1, R: 5.95, palas: 4, c: 0.45, flecha: 0.25},
    cola: {x: -0.28, y: -5.85, z: 1.75, R: 1.12, palas: 2, c: 0.25},
    deriva: H.derivaSecs(0, 0.5, 0, [[0, -5.25, 1.0, 0.15], [1.55, -5.95, 0.7, 0.1]]),
    estab: [[0.15, -5.0, 0.45, 0.55, 0.07], [1.1, -5.1, 0.45, 0.45, 0.05]],
    ala: [[0.6, 0.4, 0.15, 0.95, 0.13], [1.95, 0.3, 0.08, 0.7, 0.08]],
    pilones: [[1.15, 'cohetes'], [1.8, 'ligeros']],
    canon: {y: 4.2, z: -0.85, largo: 1.3, r: 0.035, torreta: 0.22, canas: 3},
    sensor: {y: 6.25, z: -0.12, r: 0.17},
    ruedas: [{x: 0.85, y: 2.9, z: -1.25, R: 0.26}],
    cola_rueda: {x: 0, y: -5.3, z: -0.08, R: 0.14},
    insignia: [-3.8, 0.42, 0.42],
  });
  // Cortacables arriba (sobre la cabina) y abajo (bajo la barbilla), sensores de alerta radar a los lados del morro y de
  // la cola, peldaños y asideros de las cabinas, antenas de cuchilla, baliza anticolisión y la sonda pitot doble.
  H.cuchilla(g, 0, 3.75, 1.36, 0.42);
  H.cuchilla(g, 0, 4.75, -0.7, 0.32, true);
  const gris = H.std('#3A3E42', 0.5, 0.3);
  for (const s of [-1, 1]) {
    H.caja(g, gris, 0.08, 0.14, 0.12, s * 0.36, 5.55, 0.02);
    H.caja(g, gris, 0.08, 0.14, 0.12, s * 0.17, -5.75, 0.62);
    for (const [y, z] of [[3.0, -0.55], [2.0, -0.4]] as const) H.caja(g, H.acero(), 0.08, 0.2, 0.03, s * 0.6, y, z);
    H.barra(g, H.acero(), H.V(s * 0.47, 4.4, 0.9), H.V(s * 0.47, 3.7, 1.1), 0.014, 5);
    H.barra(g, H.std('#9AA0A5', 0.3, 0.8), H.V(s * 0.12, 6.2, -0.05), H.V(s * 0.12, 6.75, -0.05), 0.012, 5);
  }
  for (const y of [-1.4, -2.6]) H.caja(g, gris, 0.03, 0.22, 0.16, 0, y, 1.0 + (y + 1.4) * -0.15);
  H.caja(g, gris, 0.03, 0.22, 0.14, 0, 1.0, -0.84);
  H.poner(g, H.memo('ph-balizaH', () => new THREE.SphereGeometry(0.05, 10, 6)), H.luz('#FF2A1F'), 0, -4.4, 0.78).castShadow = false;
  return H.normalizar(g, {vuela: true, modelo: 'A129 Mangusta'});
};

/**
 * Watchkeeper WK450 (Thales UK y Elbit, Reino Unido): dron táctico del Ejército británico derivado del Hermes 450.
 * ≈ 6,5 m × 10,95 m (Thales); alto ≈ 2,2 m estimado. Fuselaje fino con la joroba del enlace, ala alta recta, cola en
 * V, hélice propulsora, bola optrónica y el radar I-Master en una góndola bajo el vientre, y tren triciclo fijo.
 */
const watchkeeper = () => {
  const g = H.male({
    clave: 'ph-wk450',
    fus: [[3.25, 0.05, 0.1, -0.06, 0.02, 2, 2], [2.95, 0.24, 0.3, -0.2, 0.04, 2.2, 2.2], [2.2, 0.3, 0.44, -0.26, 0.06, 2.4, 2.4],
      [1.0, 0.3, 0.46, -0.26, 0.06, 2.4, 2.6], [-0.2, 0.27, 0.38, -0.22, 0.06, 2.4, 2.4], [-1.8, 0.16, 0.24, -0.08, 0.08, 2.2, 2.2],
      [-3.05, 0.08, 0.16, 0.0, 0.08, 2, 2], [-3.2, 0.05, 0.14, 0.03, 0.08, 2, 2]],
    ala: [[0.28, 0.75, 0.47, 0.75, 0.11], [2.4, 0.7, 0.5, 0.62, 0.08], [5.47, 0.55, 0.56, 0.38, 0.04]],
    cola: [[0.08, -2.35, 0.22, 0.7, 0.05], [1.25, -2.8, 0.95, 0.38, 0.03]],
    helice: [-3.25, 0.08, 0.6, 2],
    bola: [1.9, -0.32, 0.16],
    insignia: [-1.2, 0.12, 0.25, 3.6, 0.72, 0.4],
  });
  // Radar I-Master bajo el vientre y tren triciclo fijo.
  H.cuerpo(g, 'ph-wk-radar', [[0.9, 0.04, -0.24, -0.3, -0.27, 2, 2], [0.6, 0.15, -0.22, -0.46, -0.32, 2.2, 2.2], [-0.4, 0.15, -0.22, -0.46, -0.32, 2.2, 2.2],
    [-0.7, 0.04, -0.24, -0.3, -0.27, 2, 2]], {n: 14});
  H.ruedaAero(g, 0.09, 0.05, 0, 2.5, -0.62);
  H.pata(g, H.V(0, 2.5, -0.62), H.V(0, 2.45, -0.2), 0.02);
  for (const s of [-1, 1]) {
    H.ruedaAero(g, 0.1, 0.06, s * 0.62, 0.15, -0.62);
    H.barra(g, H.std('#5A5E62', 0.45, 0.5), H.V(s * 0.6, 0.15, -0.6), H.V(s * 0.18, 0.25, -0.22), 0.022, 6);
  }
  // Antenas del enlace de datos sobre la joroba y bajo el vientre, baliza, sonda pitot y bandas de los alerones.
  const gris = H.std('#3A3E42', 0.5, 0.3);
  for (const y of [1.4, 0.2]) H.caja(g, gris, 0.02, 0.14, 0.14, 0, y, 0.46);
  H.caja(g, gris, 0.02, 0.14, 0.12, 0, -1.0, -0.24);
  H.poner(g, H.memo('ph-balizaW', () => new THREE.SphereGeometry(0.03, 8, 6)), H.luz('#FF2A1F'), 0, -0.6, 0.39).castShadow = false;
  H.barra(g, H.std('#9AA0A5', 0.3, 0.8), H.V(0.18, 3.0, -0.05), H.V(0.18, 3.45, -0.05), 0.008, 5);
  for (const s of [-1, 1]) H.caja(g, H.std('#5C6166', 0.6, 0.2), 2.2, 0.02, 0.012, s * 4.1, 0.13, 0.555);
  return H.normalizar(g, {vuela: true, modelo: 'Watchkeeper'});
};

const P_MANGUSTA: PinturasAereo = {defecto: H.liso('#545B48')};
const P_WATCHKEEPER: PinturasAereo = {defecto: H.liso('#8E969B')};

const avion = (clave: string, a: Omit<ArmaHueco, 'crear'>, f: (pais?: string) => THREE.Group): [string, ArmaHueco] => {
  const b = A.arma({...a, tipo: 'avion'}, f);
  return [clave, {...a, crear: b.crear}];
};
/** La hélice del avión gira en el mapa (pivote «rotor», como los helicópteros). */
const conRotor = ([k, a]: [string, ArmaHueco]): [string, ArmaHueco] => [k, {...a, animar: animarRotores}];
const aereo = (clave: string, a: Omit<ArmaHueco, 'crear'>, f: () => THREE.Group, p: PinturasAereo): [string, ArmaHueco] => {
  const [, b] = H.pieza(clave, a as Parameters<typeof H.pieza>[1], f, p);
  return [clave, {...a, crear: b.crear, ...(b.animar ? {animar: b.animar} : {})}];
};

// ══ CATÁLOGO ══════════════════════════════════════════════════════════════════════

export const ARMAS_PAISES_HUECOS: Record<string, ArmaHueco> = Object.fromEntries([
  terrestre('ajax', {nombre: 'Ajax (vehículo de exploración)', tipo: 'blindado', origen: 'GBR', paises: ['GBR'], metros: [7.62, 3.35, 3.0]}, ajax),
  terrestre('puma', {nombre: 'SPz Puma (vehículo de combate de infantería)', tipo: 'blindado', origen: 'DEU', paises: ['DEU'], metros: [7.6, 3.9, 3.6]}, puma),
  terrestre('pzh-2000', {nombre: 'PzH 2000 (obús autopropulsado)', tipo: 'blindado', origen: 'DEU', paises: ['DEU', 'ITA', 'NLD', 'GRC', 'LTU', 'HRV', 'HUN', 'UKR', 'QAT'], metros: [11.67, 3.58, 3.4]}, pzh2000),
  terrestre('k21', {nombre: 'K21 (vehículo de combate de infantería)', tipo: 'blindado', origen: 'KOR', paises: ['KOR'], metros: [6.9, 3.4, 2.6]}, k21),
  terrestre('borsuk', {nombre: 'Borsuk (vehículo de combate de infantería)', tipo: 'blindado', origen: 'POL', paises: ['POL'], metros: [7.6, 3.6, 3.4]}, borsuk),
  terrestre('bionix-2', {nombre: 'Bionix II (vehículo de combate de infantería)', tipo: 'blindado', origen: 'SGP', paises: ['SGP'], metros: [6.9, 2.7, 2.6]}, bionix),
  terrestre('hunter-afv', {nombre: 'Hunter AFV (vehículo de combate de infantería)', tipo: 'blindado', origen: 'SGP', paises: ['SGP'], metros: [6.9, 3.4, 3.3]}, hunterAfv),
  terrestre('ramses-ii', {nombre: 'Ramses II (carro de combate)', tipo: 'blindado', origen: 'EGY', paises: ['EGY'], metros: [9.2, 3.3, 2.4]}, ramses2),
  terrestre('type-16-mcv', {nombre: 'Type 16 MCV (cazacarros 8×8)', tipo: 'blindado', origen: 'JPN', paises: ['JPN'], metros: [8.45, 2.98, 2.87]}, type16),
  terrestre('freccia', {nombre: 'VBM Freccia (vehículo de combate 8×8)', tipo: 'blindado', origen: 'ITA', paises: ['ITA'], metros: [8.56, 2.99, 3.18]}, freccia),
  terrestre('vbci', {nombre: 'VBCI (vehículo de combate 8×8)', tipo: 'blindado', origen: 'FRA', paises: ['FRA', 'QAT'], metros: [7.6, 2.98, 3.0]}, vbci),
  terrestre('griffon', {nombre: 'VBMR Griffon (transporte blindado 6×6)', tipo: 'blindado', origen: 'FRA', paises: ['FRA', 'BEL'], metros: [7.8, 2.5, 3.4]}, griffon),
  terrestre('bushmaster', {nombre: 'Bushmaster (vehículo protegido 4×4)', tipo: 'blindado', origen: 'AUS', paises: ['AUS', 'NLD', 'GBR', 'JPN', 'IDN', 'UKR', 'NZL', 'FJI'], metros: [7.18, 2.48, 2.65]}, bushmaster),
  terrestre('hawkei', {nombre: 'Hawkei (vehículo ligero protegido 4×4)', tipo: 'blindado', origen: 'AUS', paises: ['AUS'], metros: [5.7, 2.5, 2.3]}, hawkei),
  terrestre('fahd', {nombre: 'Fahd (transporte blindado 4×4)', tipo: 'blindado', origen: 'EGY', paises: ['EGY', 'DZA', 'KWT', 'SDN'], metros: [6.0, 2.45, 2.1]}, fahd),
  terrestre('caesar', {nombre: 'CAESAR (obús sobre camión)', tipo: 'blindado', origen: 'FRA', paises: ['FRA', 'SAU', 'IDN', 'THA', 'DNK', 'CZE', 'BEL', 'LTU', 'UKR', 'MAR', 'EST', 'ARM'], metros: [10.0, 2.55, 3.7]}, caesar),
  terrestre('sky-sabre', {nombre: 'Sky Sabre / Land Ceptor (lanzador de CAMM)', tipo: 'defensa', origen: 'GBR', paises: ['GBR'], metros: [10.2, 2.55, 4.6]}, skySabre),
  terrestre('m1-abrams', {nombre: 'M1 Abrams (carro de combate)', tipo: 'blindado', origen: 'USA',
    paises: ['USA', 'SAU', 'EGY', 'KWT', 'IRQ', 'AUS', 'POL', 'MAR', 'TWN', 'UKR'], metros: [9.77, 3.66, 2.44],
    sinonimos: ['abrams', 'm1a2', 'm1a2s', 'm1 abrams', 'm1a1', 'm1a2 sep', 'm1a2 sepv3', 'm1a2t', 'abrams saudi']}, m1Abrams),
  terrestre('poprad', {nombre: 'Poprad con misiles Piorun (defensa antiaérea)', tipo: 'defensa', origen: 'POL', paises: ['POL'], metros: [6.9, 2.5, 3.5]}, poprad),
  // Buques y submarinos (números de costado: el del primer buque de la clase; Hunter, ilustrativo)
  naval('type-45', {nombre: 'Type 45 Daring (destructor)', tipo: 'buque', origen: 'GBR', paises: ['GBR'], metros: [152.4, 21.2, 40]},
    (p) => type45(p, 'D32')),
  naval('type-26', {nombre: 'Type 26 City (fragata)', tipo: 'buque', origen: 'GBR', paises: ['GBR'], metros: [149.9, 20.8, 40]},
    (p) => type26(p, 'F88', 'gbr')),
  naval('hunter', {nombre: 'Clase Hunter (fragata)', tipo: 'buque', origen: 'AUS', paises: ['AUS'], metros: [151.4, 20.8, 40]},
    (p) => type26(p, '01', 'aus')),
  naval('horizon', {nombre: 'Clase Horizon (fragata antiaérea)', tipo: 'buque', origen: 'FRA', paises: ['FRA', 'ITA'], metros: [152.87, 20.3, 42]},
    (p) => horizon(p, num({ITA: 'D553'}, p, 'D620'))),
  naval('f125', {nombre: 'F125 Baden-Württemberg (fragata)', tipo: 'buque', origen: 'DEU', paises: ['DEU'], metros: [149.52, 18.8, 40]},
    (p) => f125(p, 'F222')),
  naval('mogami', {nombre: 'Clase Mogami (fragata furtiva)', tipo: 'buque', origen: 'JPN', paises: ['JPN'], metros: [133, 16.3, 34]},
    (p) => mogami(p, '1')),
  naval('izumo', {nombre: 'Izumo (portahelicópteros)', tipo: 'buque', origen: 'JPN', paises: ['JPN'], metros: [248, 38, 48]},
    (p) => izumo(p, '183')),
  naval('trieste', {nombre: 'Trieste (buque de asalto anfibio)', tipo: 'buque', origen: 'ITA', paises: ['ITA'], metros: [245, 36, 50]},
    (p) => trieste(p, 'L9890')),
  naval('formidable', {nombre: 'Clase Formidable (fragata)', tipo: 'buque', origen: 'SGP', paises: ['SGP'], metros: [114.8, 16.3, 32]},
    (p) => formidable(p, '68')),
  naval('kcr-60', {nombre: 'KCR-60M Sampari (lancha lanzamisiles)', tipo: 'buque', origen: 'IDN', paises: ['IDN'], metros: [59.8, 8.1, 17]},
    (p) => kcr60(p, '628')),
  naval('molniya', {nombre: 'Molniya, proyecto 12418 (corbeta lanzamisiles)', tipo: 'buque', origen: 'RUS', paises: ['VNM', 'RUS'],
    metros: [56.9, 10.2, 20]}, (p) => molniya(p, num({RUS: '991'}, p, '377'))),
  naval('fdi', {nombre: 'FDI Belharra / Amiral Ronarc\'h / Kimon (fragata)', tipo: 'buque', origen: 'FRA', paises: ['FRA', 'GRC'],
    metros: [121.6, 17.7, 38], sinonimos: ['fdi', 'fdi hn', 'belharra', 'amiral ronarch', 'kimon', 'fragata fdi', 'frégate de défense et d\'intervention']},
    (p) => fdi(p, num({GRC: 'F601'}, p, 'D660'))),
  naval('miecznik', {nombre: 'Clase Miecznik (fragata)', tipo: 'buque', origen: 'POL', paises: ['POL'], metros: [138.7, 19.75, 40],
    sinonimos: ['miecznik', 'wicher', 'orp wicher', 'arrowhead 140 polaca', 'fragata miecznik']}, (p) => miecznik(p, '251')),
  submarino('suffren', {nombre: 'Suffren, clase Barracuda (submarino nuclear de ataque)', tipo: 'submarino', origen: 'FRA', paises: ['FRA'],
    metros: [99.5, 8.8, 13]}, () => ({L: 99.5, R: 4.4, proa: 0.12, popa: 0.27, punta: 0.3, color: '#1F2224', rep: [14, 40],
    vela: {y: 25, largo: 11, ancho: 2.7, alto: 5.6, planos: 0}, planosProa: 3.4, cola: 'x', propulsor: 'tobera', metros: [99.5, 8.8, 13]})),
  submarino('type-212a', {nombre: 'Type 212A (submarino AIP)', tipo: 'submarino', origen: 'DEU', paises: ['DEU', 'ITA'], metros: [56, 6.8, 11]},
    () => ({L: 56, R: 3.4, proa: 0.14, popa: 0.3, punta: 0.12, color: '#2A2E30', rep: [10, 24],
      vela: {y: 11, largo: 9.5, ancho: 2.3, alto: 4.4, planos: 2.4}, cola: 'x', propulsor: 'helice', palas: 7, metros: [56, 6.8, 11]})),
  submarino('invincible-218sg', {nombre: 'Clase Invincible, Type 218SG (submarino AIP)', tipo: 'submarino', origen: 'DEU', paises: ['SGP'],
    metros: [70, 6.3, 11]}, () => ({L: 70, R: 3.15, proa: 0.14, popa: 0.29, punta: 0.12, color: '#26292B', rep: [11, 28],
    vela: {y: 15, largo: 10, ancho: 2.4, alto: 5, planos: 2.4}, cola: 'x', propulsor: 'helice', palas: 7, metros: [70, 6.3, 11]})),
  // Aviones, helicóptero y drones
  avion('m-346', {nombre: 'M-346 Master (entrenador y caza ligero)', tipo: 'avion', origen: 'ITA',
    paises: ['ITA', 'ISR', 'SGP', 'POL', 'GRC', 'QAT', 'AZE', 'TKM', 'NGA'], metros: [11.49, 9.72, 4.76]}, m346),
  avion('fa-50', {nombre: 'FA-50 Fighting Eagle (caza ligero)', tipo: 'avion', origen: 'KOR', paises: ['KOR', 'POL', 'PHL', 'IRQ', 'IDN', 'THA', 'MYS'],
    metros: [13.14, 9.45, 4.82]}, fa50),
  avion('kc-390', {nombre: 'KC-390 Millennium (transporte y cisterna)', tipo: 'avion', origen: 'BRA',
    paises: ['BRA', 'PRT', 'HUN', 'NLD', 'AUT', 'SWE', 'CZE', 'SVK', 'KOR'], metros: [35.2, 35.05, 11.84]}, kc390),
  conRotor(avion('a-29', {nombre: 'A-29 Super Tucano (ataque ligero)', tipo: 'avion', origen: 'BRA',
    paises: ['BRA', 'COL', 'CHL', 'ECU', 'DOM', 'IDN', 'PHL', 'NGA', 'LBN', 'PRT'], metros: [11.38, 11.14, 3.97]}, a29)),
  avion('f-4e', {nombre: 'F-4E Phantom II (caza bombardero)', tipo: 'avion', origen: 'USA', paises: ['IRN', 'TUR', 'GRC'],
    metros: [19.2, 11.7, 5.0], sinonimos: ['f-4', 'f4', 'phantom', 'phantom ii', 'f-4e', 'f4e', 'f-4 phantom']}, f4e),
  avion('mq-28', {nombre: 'MQ-28 Ghost Bat (dron de combate)', tipo: 'dron', origen: 'AUS', paises: ['AUS'], metros: [11.7, 7.3, 2.5]}, mq28),
  aereo('a129-mangusta', {nombre: 'A129 Mangusta (helicóptero de ataque)', tipo: 'helicoptero', origen: 'ITA', paises: ['ITA'],
    metros: [14.29, 11.9, 3.35]}, a129, P_MANGUSTA),
  aereo('watchkeeper', {nombre: 'Watchkeeper WK450 (dron táctico)', tipo: 'dron', origen: 'GBR', paises: ['GBR'], metros: [6.5, 10.95, 2.2]},
    watchkeeper, P_WATCHKEEPER),
]);
