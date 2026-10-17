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
// Medidas: ficha pública del fabricante o de la fuerza armada (y su resumen en Wikipedia / Army Recognition / Naval
// Technology). Lo que no se publica o varía entre fuentes va marcado «≈» o «estimado» en el comentario de cada pieza.
import * as THREE from 'three';
import {KIT_BLINDADOS, type MatsBlindado as Mats} from './armas-blindados';
import {KIT_TERRESTRE} from './armas-terrestres-paises';
import {KIT_NAVAL, type CascoNaval, type KitNaval} from './armas-navales-paises';
import {KIT_AVIONES, type SecAvion as Sec, type SecAlaAvion as SecAla} from './armas-aviones-occidente';
import {KIT_AEREO, type PinturasAereo} from './armas-aereo-defensa';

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
  obusMontado, pala, torreVCI, detallesRuedas, camionLanzador} = KIT_TERRESTRE;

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

/**
 * Ajax (General Dynamics UK), vehículo de exploración del Ejército británico sobre casco ASCOD 2. ≈ 7,62 m, ≈ 3,35 m de
 * ancho, ≈ 3,0 m de alto (GDUK; redondeado: 38–42 t). Siete ruedas de rodaje y motriz delante, casco alto con módulos
 * atornillados en los faldones, torre biplaza con el cañón CT40 de 40 mm (telescópico, tubo grueso sin freno de
 * boca), el gran visor Orion del tirador, el panorámico del jefe y lanzagranadas.
 */
const ajax = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.38, ancho: 0.55, ruedas: Array.from({length: 7}, (_, i) => [-2.55 + i * 0.8, 0.42, 0.32] as Rueda3),
    motriz: [3.05, 0.78, 0.29], tensora: [-3.25, 0.66, 0.29], rodillos: [[-1.8, 1.0, 0.07], [0.1, 1.02, 0.07], [2.0, 1.0, 0.07]], paso: 0.15});
  const cub = cascoCadenas(g, M, 'ajax', {yr: -3.55, yf: 3.6, cub: 2.12, anchoInf: 2.2, ancho: 3.2, zg: 1.12, yg: 1.85, nariz: 1.36});
  faldones(g, M, {x: 1.64, y0: -3.45, y1: 3.4, z0: 0.6, z1: 1.45, n: 7, pesados: 7, grueso: 0.09, tornillos: true});
  rejillasMotor(g, M, 2.15, 2.95, 1.85, 1.6, 1);
  escotilla(g, M, -0.75, 2.05, 1.95, 0.27, 3);
  puertaTrasera(g, M, -3.56, 0.6, 1.25, 1.2);
  faros(g, M, 1.2, 3.58, 1.25);
  pilotos(g, M, 1.4, -3.57, 1.85);
  guardabarros(g, M, 1.38, 3.42, 1.15, 0.56, 0.42, 0.4);
  for (const s of [-1, 1]) {
    cable(g, M, s * 1.5, -3.0, -0.8, cub + 0.02);
    cajaP(g, M.pintura, 0.36, 1.6, 0.42, s * 1.42, -2.55, cub, 0, 0.1);
    marca(g, pais, numero('ajax', pais), s, s * 1.69, -2.4, 1.2, 0.2);
  }
  const t = torreVCI(g, M, 'ajax', {y: -0.45, z: cub, yf: 1.25, yr: -1.55, w: 1.28, h: 0.82, cuna: 0.42, largo: 2.85, r: 0.052, freno: false,
    humos: 5, caida: 0.82, panor: [-0.75, -0.85], tirador: [0.62, 0.35]});
  // CT40: camisa gruesa hasta media caña (el cañón telescópico es de calibre grueso y sin freno).
  const cam = sub(t, 0, 1.2, 0.36);
  poner(cam, tuboY('ph-ct40', [[0.1, 0.12], [1.15, 0.11], [1.2, 0.075], [2.6, 0.07], [2.62, 0.082], [2.85, 0.08], [2.86, 0.05]], 14), M.pavon);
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
  tren(g, M, {x: 1.42, ancho: 0.52, ruedas: Array.from({length: 6}, (_, i) => [-2.25 + i * 0.9, 0.45, 0.35] as Rueda3),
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
  rejillasMotor(g, M, 1.9, 2.8, 2.05, 1.5, 1);
  escotilla(g, M, -0.8, 2.0, 2.0, 0.27, 3);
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
  tren(g, M, {x: 1.45, ancho: 0.55, ruedas: Array.from({length: 7}, (_, i) => [-2.95 + i * 0.93, 0.44, 0.33] as Rueda3),
    motriz: [3.5, 0.8, 0.3], tensora: [-3.7, 0.66, 0.3], rodillos: [[-2.2, 1.0, 0.075], [0.0, 1.02, 0.075], [2.2, 1.0, 0.075]], paso: 0.16});
  cascoCadenas(g, M, 'pzh', {yr: -3.95, yf: 3.92, cub: 1.62, anchoInf: 2.3, ancho: 3.3, zg: 1.1, yg: 2.5, nariz: 1.25});
  faldones(g, M, {x: 1.7, y0: -3.85, y1: 3.75, z0: 0.62, z1: 1.38, n: 7, pesados: 0, fino: 0.05});
  rejillasMotor(g, M, 2.35, 3.3, 1.5, 1.8, 1);
  escotilla(g, M, 0.8, 2.75, 1.45, 0.28, 3);
  faros(g, M, 1.25, 3.9, 1.18);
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
    cajaP(t, M.pintura, 0.24, 1.6, 0.42, s * 1.74, -1.4, 0.75, 0, 0.12);
    caja(t, M.liso, 0.03, 0.9, 0.85, s * 1.635, 0.3, 0.3);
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
  tren(g, M, {x: 1.35, ancho: 0.5, ruedas: Array.from({length: 6}, (_, i) => [-2.2 + i * 0.86, 0.42, 0.32] as Rueda3),
    motriz: [2.75, 0.78, 0.28], tensora: [-2.95, 0.64, 0.28], rodillos: [[-1.5, 0.98, 0.07], [0.1, 1.0, 0.07], [1.7, 0.98, 0.07]], paso: 0.15});
  const cub = cascoCadenas(g, M, 'k21', {yr: -3.3, yf: 3.3, cub: 1.9, anchoInf: 2.15, ancho: 3.1, zg: 1.1, yg: 1.6, nariz: 1.3});
  // Flotadores: faldones gruesos y lisos a toda la longitud.
  for (const s of [-1, 1]) {
    cajaP(g, M.pintura, 0.2, 6.3, 0.78, s * 1.62, -0.05, 0.62, 1.3, 0.25);
    marca(g, pais, numero('k21', pais), s, s * 1.725, -1.6, 1.0, 0.22);
  }
  rejillasMotor(g, M, 2.0, 2.8, 1.72, 1.4, 1);
  escotilla(g, M, -0.75, 1.95, 1.75, 0.27, 3);
  puertaTrasera(g, M, -3.31, 0.6, 1.25, 1.1);
  for (const s of [-1, 1]) trampilla(g, M, 0.6, 0.9, s * 0.45, -2.5, cub);
  faros(g, M, 1.15, 3.3, 1.22);
  pilotos(g, M, 1.4, -3.32, 1.7);
  // Tabla rompeolas plegada sobre el glacis.
  const gl = glacis(g, 3.25, 1.3, 1.65, 1.88);
  cajaP(gl.s, M.pintura, 2.6, gl.largo * 0.8, 0.06, 0, 0.0, 0.04, 0, 0.1);
  const t = torreVCI(g, M, 'k21', {y: -0.4, z: cub, yf: 1.1, yr: -1.4, w: 1.08, h: 0.72, cuna: 0.38, largo: 3.0, r: 0.045, humos: 4});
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
  tren(g, M, {x: 1.42, ancho: 0.53, ruedas: Array.from({length: 6}, (_, i) => [-2.45 + i * 0.94, 0.44, 0.34] as Rueda3),
    motriz: [3.05, 0.82, 0.3], tensora: [-3.25, 0.68, 0.3], rodillos: [[-1.7, 1.02, 0.07], [0.2, 1.04, 0.07], [2.0, 1.02, 0.07]], paso: 0.15});
  const cub = cascoCadenas(g, M, 'borsuk', {yr: -3.7, yf: 3.7, cub: 2.22, anchoInf: 2.25, ancho: 3.35, zg: 1.2, yg: 1.95, nariz: 1.42});
  faldones(g, M, {x: 1.7, y0: -3.6, y1: 3.5, z0: 0.62, z1: 1.5, n: 6, pesados: 6, grueso: 0.1});
  const gl = glacis(g, 3.72, 1.42, 1.95, 2.22);
  cajaP(gl.s, M.pintura, 2.9, gl.largo * 0.85, 0.06, 0, 0.02, 0.04, 0, 0.1);
  rejillasMotor(g, M, 2.25, 3.1, 1.95, 1.4, 1);
  escotilla(g, M, -0.8, 2.15, 2.05, 0.27, 3);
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
  tren(g, M, {x: 1.12, ancho: 0.46, ruedas: Array.from({length: 5}, (_, i) => [-2.15 + i * 1.03, 0.4, 0.33] as Rueda3),
    motriz: [2.7, 0.74, 0.27], tensora: [-2.95, 0.62, 0.27], rodillos: [[-1.2, 0.96, 0.07], [1.2, 0.96, 0.07]], paso: 0.15});
  const cub = cascoCadenas(g, M, 'bionix', {yr: -3.25, yf: 3.3, cub: 1.72, anchoInf: 1.8, ancho: 2.62, zg: 1.02, yg: 1.85, nariz: 1.2});
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) modulo(g, M, 0.08, 1.2, 0.62, s * 1.35, 2.5 - k * 1.25, 0.6);
  rejillasMotor(g, M, 2.0, 2.85, 1.55, 1.2, 1);
  escotilla(g, M, -0.6, 2.2, 1.55, 0.26, 3);
  puertaTrasera(g, M, -3.26, 0.6, 1.1, 1.0);
  for (const s of [-1, 1]) trampilla(g, M, 0.55, 0.85, s * 0.42, -2.45, cub);
  faros(g, M, 1.0, 3.28, 1.12);
  pilotos(g, M, 1.15, -3.27, 1.55);
  guardabarros(g, M, 1.12, 3.15, 1.05, 0.48, 0.38, 0.4);
  const t = torreVCI(g, M, 'bionix', {y: -0.3, z: cub, yf: 0.95, yr: -1.25, w: 0.98, h: 0.68, cuna: 0.35, largo: 2.6, r: 0.034, humos: 4});
  cesta(t, M, 1.4, 0.3, 0.25, 0, -1.4, 0.2, 51);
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
  tren(g, M, {x: 1.32, ancho: 0.5, ruedas: Array.from({length: 6}, (_, i) => [-2.25 + i * 0.86, 0.43, 0.33] as Rueda3),
    motriz: [2.8, 0.8, 0.29], tensora: [-2.95, 0.66, 0.29], rodillos: [[-1.5, 1.0, 0.07], [0.2, 1.02, 0.07], [1.85, 1.0, 0.07]], paso: 0.11,
    grosor: 0.07});
  const cub = cascoCadenas(g, M, 'hunterafv', {yr: -3.35, yf: 3.4, cub: 2.15, anchoInf: 2.1, ancho: 3.1, zg: 1.15, yg: 1.7, nariz: 1.42});
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) modulo(g, M, 0.1, 1.25, 0.88, s * 1.6, 2.55 - k * 1.3, 0.6);
  rejillasMotor(g, M, 1.9, 2.75, 1.95, 1.4, 1);
  escotilla(g, M, -0.75, 1.95, 2.0, 0.27, 3);
  puertaTrasera(g, M, -3.36, 0.62, 1.3, 1.3);
  faros(g, M, 1.2, 3.38, 1.32);
  pilotos(g, M, 1.4, -3.37, 1.9);
  const t = sub(g, 0, -0.5, cub);
  const base = sim([[0, 0.95], [0.4, 0.95], [0.9, 0.55], [0.95, -0.9], [0.8, -1.15], [0, -1.2]]);
  poner(t, loft('ph-ut30', [base, encoger(base, 0.8, 0.84, -1.2)], [0, 0.5]), M.pintura);
  const c = sub(t, 0, 0.85, 0.27);
  cajaP(c, M.pintura, 0.4, 0.32, 0.3, 0, 0.05, -0.15, 0, 0.12);
  autocanon(c, M, 'ut30', 3.0, 0.036, true);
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
  tren(g, M, {x: 1.32, ancho: 0.58, ruedas: Array.from({length: 6}, (_, i) => [-2.25 + i * 0.84, 0.42, 0.33] as Rueda3),
    motriz: [-3.05, 0.68, 0.3], tensora: [2.9, 0.58, 0.28], rodillos: [[-1.7, 0.95, 0.075], [0.0, 0.97, 0.075], [1.7, 0.95, 0.075]],
    paso: 0.16});
  cascoSovietico(g, M, 'ramses', -3.25, 3.25, 1.4);
  faldones(g, M, {x: 1.6, y0: -3.1, y1: 3.0, z0: 0.66, z1: 1.08, n: 6, pesados: 0, fino: 0.04});
  for (const s of [-1, 1]) bidon(g, M, s * 0.55, -3.5, 1.15);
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
  cajaP(t, M.pintura, 1.4, 0.3, 0.32, 0, -1.08, 0.2, 0, 0.12);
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
  caja(g, M.rejilla, 0.9, 0.9, 0.02, 0.55, 2.05, 1.85);
  detallesRuedas(g, M, {yf: 3.27, yr: -3.22, zf: 1.15, zr: 1.6, w: 1.24, techo: 1.89, conductor: [-0.6, 2.2], rampa: false});
  caja(g, M.liso, 0.8, 0.05, 0.85, 0, -3.23, 0.85);
  const t = sub(g, 0, -0.55, 1.85);
  const base = sim([[0, 1.45], [0.35, 1.45], [1.15, 0.75], [1.28, 0.1], [1.28, -1.4], [1.15, -1.75], [0, -1.8]]);
  poner(t, loft('ph-type16-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.86, 0.88, -1.8)], [-0.02, 0.1, 0.72]), M.pintura);
  for (const s of [-1, 1]) {
    cajaP(t, M.pintura, 0.22, 1.5, 0.4, s * 1.36, -0.75, 0.15, 0, 0.1);
    lanzahumos(t, M, s * 1.15, 0.55, 0.52, 4, s * -0.2, s * -0.8, 0.45);
    marca(g, pais, numero('type16', pais), s, s * 1.43, -1.5, 1.3, 0.2);
  }
  const c = sub(t, 0, 1.35, 0.42);
  cajaP(c, M.pintura, 0.58, 0.42, 0.44, 0, 0.15, -0.22, 0, 0.1);
  canon(c, M, 'ph-type16', 4.75, 0.07, [1.9, 2.4], {manguito: 0.5, freno: true});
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
  caja(g, M.rejilla, 1.0, 1.0, 0.02, -0.6, 2.85, 2.25);
  detallesRuedas(g, M, {yf: 4.28, yr: -4.22, zf: 1.25, zr: 1.95, w: 1.28, techo: 2.29, conductor: [0.62, 2.6]});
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
  caja(g, M.rejilla, 0.9, 1.0, 0.02, 0.6, 2.4, 2.32);
  detallesRuedas(g, M, {yf: 3.83, yr: -3.83, zf: 1.2, zr: 2.0, w: 1.3, techo: 2.36, conductor: [-0.62, 2.35]});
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
  faros(g, M, 0.9, 3.55, 1.38);
  pilotos(g, M, 1.1, -3.6, 1.6);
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
  faros(g, M, 0.9, 2.84, 1.28);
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
  bastidor(g, M, -3.6, 3.9, R + 0.18, 0.46, 0.32);
  guardabarrosEjes(g, M, 'ph-caesar', ys, R, 0.45, 1.0, [3.0]);
  const zT = cabina(g, M, 'ph-caesar', {yF: 4.15, largo: 2.3, ancho: 2.45, z0: 1.15, alto: 1.42, hMorro: 0.9, ret: 0.2, incl: 0.45,
    blindada: true, filas: 1});
  tras(g, M, 1.7, R + 0.45, 2.45);
  // Cama con cofres de munición a los costados.
  cajaP(g, M.pintura, 2.45, 2.6, 0.32, 0, -0.9, R + 0.45, 1.2, 0.08);
  for (const s of [-1, 1]) {
    cajaP(g, M.pintura, 0.55, 1.6, 0.75, s * 0.92, -0.5, R + 0.77, 1.0, 0.1);
    marca(g, pais, numero('caesar', pais), s, s * 1.2, -0.5, R + 1.15, 0.22);
  }
  // Afuste abierto en la popa: muñones sobre dos gualderas, cuna con los recuperadores y el tubo hacia la cabina.
  const yA = -2.45;
  const zA = zT + 0.3;
  for (const s of [-1, 1]) {
    poner(g, perfil(`ph-caesar-gual${s}`, [[yA - 0.8, R + 0.45], [yA + 0.9, R + 0.45], [yA + 0.3, zA + 0.15], [yA - 0.35, zA + 0.15]], 0.12, 0.02,
      0), M.pintura, s * 0.5, 0, 0);
  }
  const c = sub(g, 0, yA, zA, 0.02);
  poner(c, cilX(0.16, 1.1, 14), M.pavon);
  cajaP(c, M.pintura, 0.62, 2.4, 0.42, 0, -0.1, -0.26, 0, 0.1);
  for (const s of [-1, 1]) poner(c, cilY(0.1, 2.0, 12), M.liso, s * 0.24, 0.2, 0.18);
  cajaP(c, M.pavon, 0.5, 0.9, 0.48, 0, -1.25, -0.24, 0, 0.1);
  canon(c, M, 'ph-caesar', 8.4, 0.095, [3.8, 4.6], {freno: true, funda: false, sensor: false, manguito: 0.9});
  // Apoyo del tubo en marcha, sobre el techo de la cabina.
  for (const s of [-1, 1]) barra(g, M.liso, V(s * 0.38, 3.2, zT), V(s * 0.12, 3.2, zA - 0.06), 0.04);
  cajaP(g, M.liso, 0.4, 0.14, 0.08, 0, 3.2, zA - 0.1, 0, 0.2);
  // Pala de anclaje grande, recogida en la popa con sus dos cilindros.
  const p = sub(g, 0, -3.65, R + 0.55, 0.55);
  cajaP(p, M.pintura, 2.2, 0.1, 1.0, 0, 0, -0.95, 0, 0.08);
  for (const k of [-0.6, 0, 0.6]) caja(p, M.liso, 0.06, 0.14, 0.9, k, 0.07, -0.9);
  for (const s of [-1, 1]) barra(g, M.liso, V(s * 0.75, -3.0, R + 0.62), V(s * 0.75, -3.62, R + 0.0), 0.06);
  return normalizar(g, {artilleria: true, ruedas: true});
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
  faros(g, M, 0.9, 3.42, 1.38);
  pilotos(g, M, 1.1, -3.44, 1.6);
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

const terrestre = (clave: string, a: Omit<ArmaHueco, 'crear'>, f: (pais: string) => THREE.Group): [string, ArmaHueco] =>
  [clave, {...a, crear: nueva(f, a.origen)}];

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
  terrestre('poprad', {nombre: 'Poprad con misiles Piorun (defensa antiaérea)', tipo: 'defensa', origen: 'POL', paises: ['POL'], metros: [6.9, 2.5, 3.5]}, poprad),
]);
