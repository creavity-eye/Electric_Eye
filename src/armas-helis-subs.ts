// Arsenal por país · HELICÓPTEROS Y SUBMARINOS QUE FALTABAN al índice de arsenales (servidor/datos/arsenales.json):
// AH-64D Apache Longbow (Israel, Japón, Grecia), AH-1J/S Cobra (Irán), Mi-24D «Hind» (Corea del Norte, Polonia),
// AS565 Panther (Brasil) y los submarinos Type 209/1400 (Egipto, Indonesia), Type 214 (Turquía, Grecia) y clase
// Victoria / Upholder (Canadá).
// No inventa herramientas: reutiliza el kit de los arsenales aprobados —
//   · KIT_AEREO (src/armas-aereo-defensa.ts): helicóptero en tándem (`tandem`), fuselajes por secciones (superelipses
//     con Catmull-Rom), superficies NACA, cristaleras con marcos, rotores con su cabeza y el disco del giro, góndolas de
//     motor, lanzacohetes, torretas de cañón, pintura por país con escarapela calcada y el mismo `pieza` (materiales
//     nuevos por instancia y giro de rotores en el mapa).
//   · KIT_NAVAL (src/armas-navales-paises.ts): `submarinoCfg` (casco de revolución con losetas anecoicas, vela NACA,
//     planos de proa en el casco, cola en cruz o en X, hélice de palas, número en la vela y enseña en el mástil).
// Ejes como src/modelos-reales.ts: x = derecha, y = adelante (morro, proa), z = arriba; en metros y normalizado a largo 1
// (userData.metros, medido sobre el modelo tal como se construye: helicópteros con los rotores).
// Medidas: ficha pública del fabricante o de la fuerza armada (y su resumen en Wikipedia / Army Recognition / Naval
// Technology), citadas en cada pieza; lo que no se publica va marcado «≈» o «estimado».
import * as THREE from 'three';
import {KIT_AEREO, type PinturasAereo} from './armas-aereo-defensa';
import {KIT_NAVAL} from './armas-navales-paises';

export type ArmaHeliSub = {
  nombre: string;
  tipo: 'avion' | 'helicoptero' | 'dron' | 'blindado' | 'buque' | 'submarino' | 'misil' | 'defensa' | 'lanzador';
  origen: string;
  paises: string[];
  metros: [number, number, number];
  crear: (pais?: string) => THREE.Group;
  sinonimos?: string[];
  animar?: (o: THREE.Object3D, t: number) => void;
};

const H = KIT_AEREO;
const N = KIT_NAVAL;
type Esq = PinturasAereo['defecto'];
const liso = (base: string): Esq => H.liso(base);
const manchas = (base: string, ...m: string[]): Esq => ({...H.liso(base), manchas: m, estilo: 'manchas'});

// ══ HELICÓPTEROS ══════════════════════════════════════════════════════════════════

/** Patines de tubo (Cobra): dos tubos con la punta levantada y dos travesaños curvos hasta el vientre. */
const patines = (g: THREE.Group, x: number, y0: number, y1: number, z: number, travesanos: [number, number][], r = 0.04) => {
  const m = H.std('#4A4E52', 0.45, 0.55);
  for (const s of [-1, 1]) {
    H.barra(g, m, H.V(s * x, y1, z), H.V(s * x, y0, z), r, 8);
    H.barra(g, m, H.V(s * x, y0, z), H.V(s * x, y0 + 0.35, z + 0.22), r, 8);
    for (const [y, zv] of travesanos) {
      H.barra(g, m, H.V(s * x, y, z), H.V(s * x * 0.85, y, z + 0.45), r * 1.1, 8);
      H.barra(g, m, H.V(s * x * 0.85, y, z + 0.45), H.V(s * 0.3, y, zv), r * 1.1, 8);
    }
  }
};

/**
 * AH-64D Apache Longbow (Boeing): 17,73 m de largo con los rotores girando, fuselaje de 15,47 m, rotor cuatripala de
 * 14,63 m, 4,95 m de alto hasta la cúpula del radar, envergadura de las alas 5,23 m (Boeing; FAS «AH-64D Longbow
 * Apache»; Army Technology). Por fuera es casi el AH-64E (la E cambia motores, transmisión y palas compuestas): cabina en
 * tándem escalonada, TADS/PNVS en el morro, M230 bajo la barbilla, cajas de aviónica (EFAB) a los costados, escapes
 * «black hole» y rotor de cola en tijera. Lo que lo distingue es el radar de control de tiro AN/APG-78 Longbow en el
 * mástil — un «champiñón» sobre el cubo, con su soporte—, que aquí va siempre montado, y el armamento típico de la D:
 * lanzadores M299 de cuatro Hellfire fuera y lanzacohetes M261 dentro. Saraf israelí, AH-64DJ japonés y AH-64D griego.
 */
const ah64d = () => {
  const g = H.tandem({
    clave: 'hs-ah64d',
    fus: [[5.55, 0.12, -0.05, -0.42, -0.25, 2.2, 2.2], [5.2, 0.4, 0.3, -0.7, -0.2, 3, 3], [4.4, 0.5, 0.55, -0.85, -0.15, 3.5, 3.5],
      [3.0, 0.56, 0.75, -0.95, -0.1, 3.5, 3.8], [1.5, 0.62, 1.05, -1.0, -0.05, 3.5, 3.8], [0.0, 0.66, 1.2, -0.98, 0.0, 3.5, 3.6],
      [-1.5, 0.62, 1.1, -0.85, 0.05, 3.2, 3.2], [-2.8, 0.44, 0.9, -0.45, 0.2, 2.8, 2.6], [-4.4, 0.27, 0.7, -0.1, 0.3, 2.4, 2.4],
      [-7.9, 0.19, 0.6, 0.14, 0.36, 2.2, 2.2], [-8.7, 0.15, 0.58, 0.2, 0.38, 2.2, 2.2]],
    cab: [[4.55, 0.06, 0.52, 0.42, 0.46, 3, 2], [4.3, 0.42, 0.95, 0.3, 0.45, 3.2, 2], [3.3, 0.47, 1.18, 0.3, 0.5, 3.2, 2],
      [2.85, 0.48, 1.22, 0.3, 0.5, 3.2, 2], [2.7, 0.48, 1.55, 0.3, 0.55, 3.2, 2], [1.8, 0.49, 1.72, 0.3, 0.6, 3.2, 2],
      [1.0, 0.45, 1.68, 0.3, 0.6, 3.2, 2], [0.75, 0.12, 1.45, 0.5, 0.7, 3, 2]],
    marcos: [4.3, 3.3, 2.78, 1.8, 0.98],
    lomo: [[1.0, 0.2, 1.45, 1.0, 1.1, 2.5, 2], [0.6, 0.5, 1.6, 0.9, 1.15, 3, 2], [-1.0, 0.55, 1.6, 0.9, 1.15, 3, 2],
      [-2.6, 0.4, 1.35, 0.8, 1.0, 2.6, 2], [-3.4, 0.08, 1.05, 0.75, 0.9, 2.2, 2]],
    mot: {x: 0.95, y0: 0.55, y1: -2.3, z: 1.05, r: 0.36},
    mastil: {y: 0, z0: 1.5, z1: 2.4},
    rotor: {y: 0, z: 2.5, R: 7.315, palas: 4, c: 0.53, flecha: 0.25},
    cola: {x: -0.34, y: -8.6, z: 2.05, R: 1.4, palas: 4, c: 0.25, tijera: true},
    deriva: H.derivaSecs(0, 0.5, 0, [[0, -7.55, 1.25, 0.2], [1.95, -8.35, 0.75, 0.12]]),
    estab: [[0.15, -8.15, 0.48, 0.62, 0.08], [1.7, -8.3, 0.48, 0.5, 0.06]],
    ala: [[0.6, 0.45, 0.15, 1.05, 0.15], [2.6, 0.3, 0.2, 0.75, 0.09]],
    pilones: [[1.35, 'cohetes'], [2.25, 'tubos']],
    canon: {y: 2.55, z: -0.98, largo: 1.7, r: 0.045, torreta: 0.25},
    ruedas: [{x: 1.0, y: 2.45, z: -1.55, R: 0.32}],
    cola_rueda: {x: 0, y: -7.5, z: -0.3, R: 0.17},
    insignia: [-4.9, 0.42, 0.5],
  });
  H.cuerpo(g, 'hs-ah64d-efab', [[4.1, 0.03, -0.25, -0.55, -0.4, 2, 2, 0.5], [3.6, 0.2, -0.05, -0.72, -0.38, 2.6, 2.6, 0.6],
    [0.6, 0.22, 0.02, -0.72, -0.35, 2.6, 2.6, 0.66], [-0.3, 0.05, -0.1, -0.55, -0.32, 2.2, 2.2, 0.6]], {n: 16, espejado: true});
  // TADS/PNVS: tambor de la torreta con las dos «orejas» de ventanas y el sensor de pilotaje encima.
  const verdeOsc = H.std('#3C4234', 0.7, 0.1);
  const tambor = H.cilindro(g, verdeOsc, 0.4, 0.4, 0.66, 0, 5.15, -0.42, 20);
  tambor.rotation.y = Math.PI / 2;
  for (const s of [-1, 1]) {
    H.cajaS(g, verdeOsc, 0.2, 0.55, 0.42, s * 0.46, 5.15, -0.62, 0, 0.1);
    H.caja(g, H.vidrio(), 0.03, 0.3, 0.24, s * 0.565, 5.22, -0.55);
  }
  H.caja(g, H.vidrio(), 0.3, 0.04, 0.22, 0, 5.55, -0.55);
  H.poner(g, H.memo('hs-pnvs', () => H.conAO(new THREE.SphereGeometry(0.17, 14, 10).scale(1, 1, 0.9), false)), verdeOsc, 0, 4.95, 0.12);
  H.caja(g, H.vidrio(), 0.14, 0.04, 0.1, 0, 5.11, 0.06);
  // Radar Longbow AN/APG-78 en el mástil: soporte, anillo de la base y cúpula aplanada con el borde marcado.
  const gr = H.std('#4B513F', 0.7, 0.1);
  H.cilindro(g, verdeOsc, 0.13, 0.15, 0.44, 0, 0, 2.62, 12);
  H.cilindro(g, gr, 0.3, 0.22, 0.1, 0, 0, 2.9, 20);
  H.poner(g, H.memo('hs-longbow', () => H.conAO(new THREE.SphereGeometry(0.6, 26, 14).scale(1, 1, 0.46), false)), gr, 0, 0, 3.12);
  H.poner(g, H.memo('hs-longbow-borde', () => new THREE.TorusGeometry(0.6, 0.03, 8, 32)), H.std('#3A3F33', 0.6, 0.1), 0, 0, 3.12);
  // Cortacables y antenas de cuchilla, sensores de alerta radar a los lados del morro.
  H.barra(g, H.std('#5A5E62', 0.4, 0.6), H.V(0, 4.5, 0.55), H.V(0, 4.15, 1.35), 0.02, 5);
  H.cuchilla(g, 0, -2.0, 1.2, 0.3);
  H.cuchilla(g, 0, 1.2, -1.0, 0.25, true);
  for (const s of [-1, 1]) H.caja(g, H.std('#3A3E42', 0.5, 0.3), 0.08, 0.14, 0.12, s * 0.45, 4.7, 0.2);
  return H.normalizar(g, {vuela: true, modelo: 'AH-64D'});
};

/**
 * AH-1J SeaCobra / AH-1S Cobra (Bell): fuselaje de 13,59 m, 16,26 m con los rotores, rotor bipala de 13,41 m
 * (cuerda 0,69 m), rotor de cola bipala de 2,59 m, 4,15 m de alto, envergadura de las alas cortas 3,28 m, fuselaje de
 * solo 0,99 m de ancho (Bell; ficha del USMC; Jane's / Wikipedia «Bell AH-1 SuperCobra» y «AH-1 Cobra»). Cabina en
 * tándem estrecha con el tirador delante, torreta M197 de 20 mm de tres cañas bajo la barbilla, mira TOW en el morro
 * (AH-1J International / AH-1S), joroba del motor (T400 doble en la J, T53 en la S), escape hacia arriba, aletas
 * cortas con lanzacohetes y tubos TOW, patines de tubo y rotor de cola a estribor. Irán (AH-1J), Japón y Pakistán (S/F).
 */
const ah1 = () => {
  const g = H.tandem({
    clave: 'hs-ah1',
    fus: [[4.75, 0.08, -0.12, -0.42, -0.28, 2, 2], [4.4, 0.3, 0.08, -0.6, -0.24, 2.6, 2.6], [3.5, 0.42, 0.22, -0.72, -0.2, 3, 3.2],
      [2.0, 0.48, 0.35, -0.8, -0.15, 3.2, 3.4], [0.5, 0.5, 0.45, -0.8, -0.1, 3.2, 3.4], [-1.0, 0.48, 0.45, -0.72, -0.05, 3, 3.2],
      [-2.5, 0.34, 0.4, -0.38, 0.05, 2.6, 2.6], [-4.0, 0.22, 0.32, -0.08, 0.12, 2.4, 2.4], [-7.9, 0.14, 0.26, 0.06, 0.16, 2.2, 2.2],
      [-8.75, 0.11, 0.26, 0.1, 0.18, 2.2, 2.2]],
    cab: [[4.35, 0.05, 0.12, 0.02, 0.07, 3, 2], [4.1, 0.34, 0.55, 0.0, 0.2, 3, 2], [3.1, 0.4, 0.78, 0.1, 0.3, 3, 2],
      [2.6, 0.41, 0.82, 0.15, 0.32, 3, 2], [2.45, 0.42, 1.02, 0.2, 0.38, 3, 2], [1.5, 0.43, 1.12, 0.25, 0.42, 3, 2],
      [0.85, 0.37, 1.08, 0.3, 0.46, 3, 2], [0.6, 0.1, 0.95, 0.5, 0.62, 3, 2]],
    marcos: [4.08, 3.1, 2.52, 1.5, 0.88],
    lomo: [[0.85, 0.14, 0.95, 0.42, 0.55, 2.5, 2], [0.45, 0.38, 1.15, 0.4, 0.62, 3, 2], [-1.6, 0.42, 1.12, 0.4, 0.62, 3, 2],
      [-2.8, 0.3, 0.88, 0.35, 0.5, 2.6, 2], [-3.6, 0.06, 0.55, 0.3, 0.42, 2.2, 2]],
    mot: {x: 0.36, y0: 0.0, y1: -2.3, z: 0.92, r: 0.22},
    mastil: {y: 0, z0: 1.1, z1: 2.3, r: 0.13},
    rotor: {y: 0, z: 2.42, R: 6.705, palas: 2, c: 0.69, flecha: 0, giro: 0.35},
    cola: {x: 0.27, y: -8.3, z: 1.35, R: 1.295, palas: 2, c: 0.21},
    deriva: H.derivaSecs(0, 0.25, 0, [[0, -7.35, 1.3, 0.18], [1.5, -8.25, 0.75, 0.12]]),
    estab: [[0.12, -4.95, 0.12, 0.55, 0.08], [1.05, -5.1, 0.12, 0.42, 0.06]],
    ala: [[0.45, 0.65, -0.28, 0.95, 0.15], [1.64, 0.5, -0.33, 0.7, 0.09]],
    pilones: [[0.9, 'cohetes'], [1.45, 'tubos']],
    canon: {y: 3.85, z: -0.78, largo: 1.45, r: 0.032, torreta: 0.26, canas: 3},
    sensor: {y: 4.55, z: -0.22, r: 0.19},
    ruedas: [],
    insignia: [-4.6, 0.17, 0.38],
    escape: 'arriba',
  });
  // Patines de tubo con dos travesaños y patín de cola bajo la deriva.
  patines(g, 1.05, 3.0, -1.7, -1.55, [[1.9, -0.72], [-0.7, -0.6]]);
  H.barra(g, H.std('#4A4E52', 0.45, 0.55), H.V(0, -7.6, 0.05), H.V(0, -8.1, -0.3), 0.03, 6);
  // Carenado del rotor (la «cabeza» de la J, sin horquillas de cuatro palas), barra de estabilización y antenas.
  H.cuchilla(g, 0, -1.8, 1.05, 0.3);
  H.cuchilla(g, 0, 1.0, -0.8, 0.3, true);
  for (const s of [-1, 1]) H.caja(g, H.std('#3A3E42', 0.5, 0.3), 0.07, 0.12, 0.1, s * 0.3, 4.4, 0.0);
  H.poner(g, H.memo('hs-balizaC', () => new THREE.SphereGeometry(0.05, 10, 6)), H.luz('#FF2A1F'), 0, -3.0, 0.82).castShadow = false;
  return H.normalizar(g, {vuela: true, modelo: 'AH-1J'});
};

/**
 * Mi-24D «Hind-D» (Mil): fuselaje de 17,51 m, 19,79 m con los rotores, rotor de cinco palas de 17,3 m, rotor de cola
 * tripala de 3,91 m a babor, 6,5 m de alto (en tierra), envergadura de las alas 6,66 m (Mil / Russian Helicopters;
 * Jane's; Wikipedia «Mil Mi-24»). Dos burbujas acristaladas escalonadas (tirador delante y piloto detrás: la «doble
 * burbuja» que distingue a la D de la A), ametralladora Yak-B de cuatro cañones en torreta bajo el morro, góndola de la
 * guía Raduga-F y antena de mando de los misiles a los lados de la barbilla, compartimento de tropa con ventanillas,
 * motores TV3-117 sobre el fuselaje con escapes a los lados, alas con anhedral, cuatro soportes con lanzacohetes UB-32
 * y rieles de punta para los misiles Falanga, tren triciclo retráctil (recogido, en vuelo). Polonia y Corea del Norte.
 */
const mi24d = () => {
  const g = H.tandem({
    clave: 'hs-mi24',
    fus: [[6.9, 0.1, -0.22, -0.6, -0.4, 2, 2], [6.5, 0.36, 0.1, -0.86, -0.36, 2.6, 2.6], [5.6, 0.5, 0.35, -1.0, -0.3, 3, 3.2],
      [4.5, 0.62, 0.55, -1.1, -0.25, 3.2, 3.4], [3.2, 0.82, 0.95, -1.2, -0.15, 3.4, 3.6], [1.5, 0.88, 1.1, -1.2, -0.1, 3.6, 3.8],
      [-1.0, 0.88, 1.1, -1.15, -0.05, 3.6, 3.8], [-2.6, 0.78, 1.0, -0.95, 0.05, 3.2, 3.2], [-4.0, 0.5, 0.8, -0.4, 0.2, 2.6, 2.6],
      [-5.6, 0.32, 0.66, 0.0, 0.32, 2.4, 2.4], [-9.6, 0.22, 0.6, 0.2, 0.4, 2.2, 2.2], [-10.45, 0.18, 0.62, 0.28, 0.45, 2.2, 2.2]],
    cab: [[6.55, 0.06, 0.12, 0.02, 0.07, 3, 2], [6.3, 0.42, 0.55, -0.05, 0.25, 3.2, 2], [5.4, 0.52, 0.92, 0.1, 0.42, 3.2, 2],
      [4.85, 0.54, 0.98, 0.2, 0.48, 3.2, 2], [4.62, 0.58, 1.48, 0.35, 0.62, 3.2, 2], [3.7, 0.62, 1.66, 0.5, 0.75, 3.2, 2],
      [3.05, 0.52, 1.6, 0.65, 0.85, 3, 2], [2.8, 0.12, 1.38, 0.95, 1.05, 3, 2]],
    marcos: [6.28, 5.4, 4.72, 3.7, 3.0],
    lomo: [[3.0, 0.3, 1.4, 0.9, 1.0, 2.5, 2], [2.6, 0.72, 1.78, 0.9, 1.1, 3, 2], [-1.5, 0.76, 1.82, 0.9, 1.15, 3, 2],
      [-3.2, 0.55, 1.55, 0.8, 1.0, 2.6, 2], [-4.2, 0.1, 1.1, 0.75, 0.85, 2.2, 2]],
    mot: {x: 0.98, y0: 2.5, y1: -1.6, z: 1.5, r: 0.4},
    mastil: {y: 0, z0: 1.8, z1: 2.32, r: 0.2},
    rotor: {y: 0, z: 2.42, R: 8.65, palas: 5, c: 0.58, flecha: 0.1},
    cola: {x: -0.42, y: -10.05, z: 2.4, R: 1.955, palas: 3, c: 0.3},
    deriva: H.derivaSecs(0, 0.6, 0, [[0, -8.85, 1.55, 0.22], [2.1, -10.2, 1.0, 0.14]]),
    estab: [[0.2, -8.3, 0.5, 0.85, 0.08], [1.65, -8.45, 0.5, 0.65, 0.06]],
    ala: [[0.85, 0.35, -0.05, 1.7, 0.2], [3.33, 0.1, -0.58, 1.15, 0.1]],
    pilones: [[1.55, 'cohetes'], [2.4, 'cohetes']],
    canon: {y: 6.15, z: -0.72, largo: 0.95, r: 0.03, torreta: 0.3, canas: 4},
    ruedas: [],
    insignia: [-6.2, 0.45, 0.62],
  });
  const gris = H.std('#3A3E42', 0.5, 0.3);
  // Góndola de la guía Raduga-F (babor) y antena de mando de los Falanga (estribor) bajo el morro; sonda de datos de aire.
  H.tornoY(g, H.camo(), [[-0.4, 0.04], [-0.3, 0.14], [0.3, 0.15], [0.45, 0.08], [0.5, 0.001]], 14, -0.5, 5.7, -0.88);
  H.caja(g, H.vidrio(), 0.12, 0.03, 0.1, -0.5, 6.21, -0.86);
  H.tornoY(g, gris, [[-0.25, 0.05], [0.2, 0.08], [0.35, 0.001]], 10, 0.48, 5.8, -0.9);
  H.barra(g, H.std('#9AA0A5', 0.3, 0.8), H.V(0.3, 6.4, -0.3), H.V(0.3, 7.6, -0.25), 0.018, 6);
  // Compartimento de tropa: ventanillas (tres por lado) y las dos hojas de la puerta.
  for (const s of [-1, 1]) {
    for (const y of [2.2, 1.4, 0.6]) H.caja(g, H.vidrio(), 0.04, 0.34, 0.3, s * 0.88, y, 0.32);
    H.caja(g, H.oscuro(), 0.02, 0.04, 1.4, s * 0.895, 2.65, -0.25);
    H.caja(g, H.oscuro(), 0.02, 0.04, 1.4, s * 0.895, 0.05, -0.25);
    H.caja(g, H.oscuro(), 0.02, 2.6, 0.04, s * 0.895, 1.35, -0.92);
  }
  // Rieles de punta de ala con dos misiles Falanga cada uno (cajas de lanzamiento finas con el misil asomando).
  for (const s of [-1, 1]) {
    H.caja(g, H.camo(), 0.12, 1.3, 0.1, s * 3.33, -0.45, -0.72);
    for (const dz of [-0.15, -0.38]) {
      H.tornoY(g, H.std('#7E8378', 0.5, 0.2), [[-0.6, 0.06], [0.45, 0.07], [0.62, 0.001]], 10, s * 3.33, -0.4, -0.72 + dz);
      H.caja(g, H.std('#7E8378', 0.5, 0.2), 0.32, 0.14, 0.02, s * 3.33, -0.95, -0.72 + dz);
    }
  }
  // Tomas de aire con su borde y antenas, baliza.
  for (const s of [-1, 1]) H.poner(g, H.memo('hs-mi24-toma', () => new THREE.TorusGeometry(0.33, 0.05, 8, 24)), gris, s * 0.98, 2.52, 1.5)
    .rotation.x = Math.PI / 2;
  H.cuchilla(g, 0, -3.8, 1.2, 0.35);
  H.cuchilla(g, 0, -1.5, -1.12, 0.3, true);
  H.poner(g, H.memo('hs-balizaM', () => new THREE.SphereGeometry(0.06, 10, 6)), H.luz('#FF2A1F'), 0, -4.6, 0.95).castShadow = false;
  return H.normalizar(g, {vuela: true, modelo: 'Mi-24D'});
};

/**
 * AS565 Panther (Eurocopter, hoy Airbus Helicopters; versión militar del Dauphin): fuselaje de 12,11 m, 13,68 m con los
 * rotores, rotor cuatripala de 11,94 m, fenestron de 11 palas en la deriva, 3,99 m de alto (Airbus Helicopters, ficha
 * del AS565 MBe; Wikipedia «Eurocopter AS565 Panther»). Morro redondo, parabrisas grande, dos Arriel sobre la cabina,
 * puertas correderas, botalón que se afina hasta la deriva con el fenestron, estabilizador con placas en las puntas y tren
 * triciclo retráctil (recogido). El HM-1 Pantera del Ejército brasileño (verde oliva); en las marinas, gris.
 */
const panther = () => {
  const g = new THREE.Group();
  H.cuerpo(g, 'hs-panther-fus', [[4.45, 0.1, -0.22, -0.5, -0.36, 2, 2], [4.1, 0.55, 0.12, -0.8, -0.32, 2.4, 2.6],
    [3.2, 0.8, 0.5, -0.9, -0.2, 2.8, 3.2], [1.5, 0.88, 0.75, -0.92, -0.1, 3, 3.6], [-0.5, 0.88, 0.75, -0.9, -0.1, 3, 3.6],
    [-1.8, 0.75, 0.7, -0.6, 0.0, 2.8, 3], [-2.7, 0.42, 0.6, -0.08, 0.25, 2.4, 2.4], [-3.6, 0.28, 0.5, 0.1, 0.3, 2.2, 2.2],
    [-6.1, 0.2, 0.46, 0.16, 0.32, 2.2, 2.2], [-6.5, 0.18, 0.46, 0.18, 0.32, 2, 2]], {n: 32});
  H.cristalera(g, 'hs-panther-cab', [[4.47, 0.12, -0.08, -0.3, -0.2, 2, 2], [4.1, 0.6, 0.32, -0.45, -0.1, 2.2, 2],
    [3.3, 0.84, 0.66, -0.35, 0.1, 2.4, 2], [2.5, 0.91, 0.8, 0.0, 0.4, 2.6, 2], [2.3, 0.35, 0.8, 0.55, 0.65, 2.2, 2]], [4.1, 3.3, 2.55], [-0.3, Math.PI + 0.3]);
  // Lomo con los dos Arriel, caja de transmisión y carenado del mástil.
  H.cuerpo(g, 'hs-panther-lomo', [[2.4, 0.25, 0.92, 0.6, 0.7, 2.2, 2], [1.9, 0.66, 1.2, 0.6, 0.75, 2.8, 2], [-1.6, 0.66, 1.2, 0.6, 0.75, 2.8, 2],
    [-2.8, 0.35, 1.0, 0.5, 0.65, 2.4, 2], [-3.4, 0.1, 0.75, 0.45, 0.6, 2.2, 2]], {n: 24});
  H.gondola(g, 'hs-panther-mot', 0.42, 0.4, -2.3, 1.08, 0.23);
  const escape = H.std('#3A3C3A', 0.7, 0.3);
  for (const s of [-1, 1]) {
    H.cilindro(g, escape, 0.13, 0.15, 0.4, s * 0.45, -2.45, 1.05, 12).rotation.x = Math.PI / 2 - 0.3;
    H.boca(g, 0.11, s * 0.45, -2.65, 1.12, true, '#1E1A17');
    // Tomas de los motores (rejillas) a los lados del lomo.
    H.caja(g, H.oscuro(), 0.02, 0.5, 0.22, s * 0.67, 1.2, 0.98);
  }
  H.mastil(g, 0, 1.2, 1.62, 0.14);
  H.rotor(g, {y: 0, z: 1.72, R: 5.97, palas: 4, c: 0.385, flecha: 0.3, disco: 0.42});
  // Deriva gruesa con el fenestron (conducto con su anillo, rotor carenado de 11 palas, estátor) y la aleta de arriba.
  H.plano(g, 'hs-panther-deriva', H.derivaSecs(0, 0.0, 0, [[0, -5.75, 1.7, 0.24], [0.95, -5.95, 1.45, 0.22], [1.75, -6.75, 0.65, 0.13]]), false);
  const yF = -6.55, zF = 0.48, rF = 0.5;
  const negro = H.std('#1B1D1E', 0.8, 0.2);
  for (const s of [-1, 1]) {
    H.poner(g, H.memo('hs-fen-disco', () => new THREE.CircleGeometry(rF, 32).rotateY(Math.PI / 2)), negro, s * 0.205, yF, zF).rotation.y = s > 0 ? 0 : Math.PI;
    H.poner(g, H.memo('hs-fen-anillo', () => new THREE.TorusGeometry(rF, 0.045, 8, 32).rotateY(Math.PI / 2)), H.camo(), s * 0.2, yF, zF);
  }
  H.rotor(g, {x: 0.21, y: yF, z: zF, R: rF * 0.9, palas: 11, c: 0.07, eje: 'x', disco: 0.2, cubo: 0.1});
  for (const a of [0.4, 1.6, 2.9]) H.barra(g, H.oscuro(), H.V(0.17, yF, zF), H.V(0.17, yF + Math.cos(a) * rF, zF + Math.sin(a) * rF), 0.015, 5);
  // Estabilizador horizontal con placas verticales en las puntas.
  H.plano(g, 'hs-panther-estab', [[0.18, -5.0, 0.38, 0.6, 0.1], [1.2, -5.1, 0.38, 0.5, 0.08]]);
  H.plano(g, 'hs-panther-placa', [[1.22, -5.02, 0.12, 0.55, 0.08], [1.22, -5.12, 0.78, 0.42, 0.06]]);
  // Ventanas de las puertas correderas, juntas y la puerta del piloto.
  for (const s of [-1, 1]) {
    H.caja(g, H.vidrio(), 0.04, 0.85, 0.55, s * 0.885, 1.35, 0.25);
    H.caja(g, H.vidrio(), 0.04, 0.55, 0.45, s * 0.86, -0.25, 0.25);
    for (const y of [1.95, 0.45, -0.75]) H.caja(g, H.oscuro(), 0.02, 0.04, 1.4, s * 0.895, y, -0.15);
    H.caja(g, H.oscuro(), 0.02, 2.7, 0.04, s * 0.895, 0.6, -0.85);
    // Huecos del tren principal recogido en los carenados laterales.
    H.cuerpo(g, `hs-panther-tren${s}`, [[-0.2, 0.03, -0.55, -0.85, -0.7, 2, 2, s * 0.85], [-0.5, 0.16, -0.5, -0.95, -0.72, 2.4, 2.4, s * 0.88],
      [-1.5, 0.16, -0.5, -0.92, -0.7, 2.4, 2.4, s * 0.85], [-1.8, 0.03, -0.55, -0.82, -0.68, 2, 2, s * 0.8]], {n: 14});
  }
  // Antenas, baliza, sonda pitot y escarapela en el botalón.
  H.cuchilla(g, 0, -1.2, 1.18, 0.3);
  H.cuchilla(g, 0, 0.6, -0.9, 0.28, true);
  H.barra(g, H.std('#9AA0A5', 0.3, 0.8), H.V(0.3, 4.0, 0.05), H.V(0.3, 4.6, 0.05), 0.012, 5);
  H.poner(g, H.memo('hs-balizaP', () => new THREE.SphereGeometry(0.05, 10, 6)), H.luz('#FF2A1F'), 0, -3.4, 0.78).castShadow = false;
  H.insignias(g, [-4.3, 0.33], 0.42);
  return H.normalizar(g, {vuela: true, modelo: 'AS565 Panther'});
};

const VERDE_US = liso('#4A503F');
const ARENA = liso('#BFA783');
const DESIERTO = manchas('#B9A07A', '#866F50');
const P_AH64D: PinturasAereo = {defecto: VERDE_US, paises: {ISR: liso('#4F5242'), JPN: manchas('#5A5F43', '#3B4231'), GRC: liso('#505641'),
  NLD: liso('#4F5550'), SGP: liso('#56594F'), KWT: ARENA, ARE: ARENA, EGY: DESIERTO}};
// Cobra iraní: arena y pardo de las fotos del IRIAA; japonés, verde y oliva; paquistaní, verde con pardo.
const P_COBRA: PinturasAereo = {defecto: manchas('#B49A70', '#7A6448'), paises: {JPN: manchas('#5A5F43', '#3B4231'),
  PAK: manchas('#5D6345', '#4A3C2C')}};
// Hind: verde y pardo soviéticos; polaco, verde liso con oliva oscuro; norcoreano, verde oliva liso.
const P_HIND: PinturasAereo = {defecto: manchas('#5A6351', '#7A6A4C', '#363D31'), paises: {POL: manchas('#556048', '#3A4232'),
  PRK: liso('#5B6148'), DZA: DESIERTO, VNM: liso('#4F5933')}};
// Panther: verde oliva del Ejército brasileño; gris naval en las marinas.
const GRIS_NAVAL = liso('#7D878F');
const P_PANTHER: PinturasAereo = {defecto: liso('#4E5440'), paises: {FRA: GRIS_NAVAL, ISR: liso('#7A8188'), IDN: GRIS_NAVAL, MEX: GRIS_NAVAL,
  SAU: GRIS_NAVAL, ARE: GRIS_NAVAL}};

const aereo = (clave: string, a: Omit<ArmaHeliSub, 'crear'>, f: () => THREE.Group, p: PinturasAereo): [string, ArmaHeliSub] => {
  const [, b] = H.pieza(clave, a as Parameters<typeof H.pieza>[1], f, p);
  return [clave, {...a, crear: b.crear, ...(b.animar ? {animar: b.animar} : {})}];
};

// ══ SUBMARINOS ════════════════════════════════════════════════════════════════════

// Grecia en el kit naval (gris a ojo sobre fotos públicas) y su enseña simplificada: nueve franjas y la cruz blanca.
Object.assign(N.ESQUEMAS, {
  GRC: {casco: '#848D93', sup: '#90989E', cubierta: '#50565A', vuelo: '#53585C', num: '#F4F4F0', sombra: '#1C1F22', oxido: 0.5},
});
Object.assign(N.ENSENAS_EXTRA, {
  GRC: (c: CanvasRenderingContext2D, w: number, h: number) => {
    for (let i = 0; i < 9; i++) {
      c.fillStyle = i % 2 ? '#FFFFFF' : '#0D5EAF';
      c.fillRect(0, (h * i) / 9, w, h / 9 + 1);
    }
    c.fillStyle = '#0D5EAF';
    c.fillRect(0, 0, w * 0.4, (h * 5) / 9);
    c.fillStyle = '#FFFFFF';
    c.fillRect(w * 0.16, 0, w * 0.08, (h * 5) / 9);
    c.fillRect(0, (h * 2) / 9, w * 0.4, h / 9);
  },
});

const submarino = (clave: string, a: Omit<ArmaHeliSub, 'crear'>, f: (pais: string) => Parameters<typeof N.submarinoCfg>[1]): [string, ArmaHeliSub] =>
  [clave, {...a, crear: N.nueva(clave, a.origen, a.paises, (p) => N.submarinoCfg(p, f(p)))}];

/**
 * Type 209/1400 (HDW / TKMS): 62 m de eslora, 6,2 m de manga, 1.454 t en superficie (TKMS; Naval Technology «Type 209
 * Submarine»; el 209/1400mod egipcio, 62 m × 6,2 m; el Nagapasa indonesio —Chang Bogo mejorado de DSME—, 61,3 m ×
 * 6,25 m). Casco único con proa redonda, vela baja y corta sin planos, planos de proa retráctiles en el casco, cola en
 * cruz y hélice de siete palas. Número en la vela donde la marina lo pinta (Indonesia, 403; Egipto, sin número).
 */
const cfg209 = (p: string) => ({L: 62, R: 3.1, proa: 0.14, popa: 0.3, punta: 0.12, color: '#25292B', rep: [10, 26] as [number, number],
  vela: {y: 12.5, largo: 8, ancho: 2.0, alto: 3.6, planos: 0}, planosProa: 1.5, cola: 'cruz' as const, propulsor: 'helice' as const, palas: 7,
  numero: N.numero({IDN: '403', TUR: 'S357', GRC: 'S118', KOR: '061', IND: 'S44', BRA: 'S30', COL: 'SO28', PER: 'SS31', CHL: 'SS22', ECU: 'S101'}, p, '') || null,
  metros: [62, 6.2, 11] as [number, number, number]});

/**
 * Type 214 (HDW / TKMS): 65 m de eslora (Papanikolis griego; los Reis turcos, 67,6 m), 6,3 m de manga, 1.700 t en
 * superficie, propulsión AIP por pilas de combustible (TKMS; Naval Technology «Type 214 Submarine»; Wikipedia). Casco
 * más largo que el 209, vela más alta y con el canto de proa redondeado, planos de proa en el casco, cola en cruz y
 * hélice de siete palas. Números: Grecia S120 (Papanikolis), Turquía S330 (Pirireis), Corea 072 (Son Won-il).
 */
const cfg214 = (p: string) => ({L: p === 'TUR' ? 67.6 : 65, R: 3.15, proa: 0.13, popa: 0.29, punta: 0.12, color: '#232729',
  rep: [11, 28] as [number, number], vela: {y: 13, largo: 9.5, ancho: 2.2, alto: 4.3, planos: 0}, planosProa: 1.6, cola: 'cruz' as const,
  propulsor: 'helice' as const, palas: 7, numero: N.numero({GRC: 'S120', TUR: 'S330', KOR: '072'}, p, '') || null,
  metros: [p === 'TUR' ? 67.6 : 65, 6.3, 12] as [number, number, number]});

/**
 * Clase Victoria (ex Upholder, Vickers Shipbuilding; Canadá desde 1998): 70,26 m de eslora, 7,6 m de manga, 2.168 t en
 * superficie (Marina Real Canadiense, «Victoria-class submarine»; Wikipedia «Upholder/Victoria-class submarine»). Casco
 * grueso de lágrima alargada, vela alta y larga sin planos, planos de proa en el casco, cola en cruz y hélice de siete
 * palas. Número de casco pintado en la vela (HMCS Victoria, 876).
 */
const cfgVictoria = () => ({L: 70.26, R: 3.8, proa: 0.15, popa: 0.31, punta: 0.12, color: '#22262A', rep: [12, 30] as [number, number],
  vela: {y: 15.5, largo: 11, ancho: 2.5, alto: 4.6, planos: 0}, planosProa: 1.9, cola: 'cruz' as const, propulsor: 'helice' as const, palas: 7,
  numero: '876', metros: [70.26, 7.6, 13] as [number, number, number]});

// ══ CATÁLOGO ══════════════════════════════════════════════════════════════════════

export const ARMAS_HELIS_SUBS: Record<string, ArmaHeliSub> = Object.fromEntries([
  aereo('ah-64d', {nombre: 'AH-64D Apache Longbow (helicóptero de ataque)', tipo: 'helicoptero', origen: 'USA',
    paises: ['ISR', 'JPN', 'GRC', 'NLD', 'SGP', 'KWT', 'ARE', 'EGY'], metros: [17.32, 14.63, 5.32]}, ah64d, P_AH64D),
  aereo('ah-1j', {nombre: 'AH-1J/S Cobra (helicóptero de ataque)', tipo: 'helicoptero', origen: 'USA', paises: ['IRN', 'JPN', 'PAK'],
    metros: [16.3, 13.41, 4.42]}, ah1, P_COBRA),
  aereo('mi-24d', {nombre: 'Mi-24D Hind (helicóptero de asalto)', tipo: 'helicoptero', origen: 'RUS', paises: ['POL', 'PRK', 'RUS', 'UKR', 'DZA', 'VNM'],
    metros: [20.7, 17.3, 5.78]}, mi24d, P_HIND),
  aereo('as565-panther', {nombre: 'AS565 Panther (helicóptero utilitario)', tipo: 'helicoptero', origen: 'FRA',
    paises: ['BRA', 'FRA', 'ISR', 'IDN', 'MEX', 'SAU', 'ARE'], metros: [13.42, 11.94, 3.27]}, panther, P_PANTHER),
  submarino('type-209', {nombre: 'Type 209/1400 (submarino convencional)', tipo: 'submarino', origen: 'DEU',
    paises: ['EGY', 'IDN', 'TUR', 'GRC', 'KOR', 'IND', 'BRA', 'COL', 'PER', 'CHL', 'ECU'], metros: [62, 6.2, 11]}, cfg209),
  submarino('type-214', {nombre: 'Type 214 (submarino AIP)', tipo: 'submarino', origen: 'DEU', paises: ['TUR', 'GRC', 'KOR', 'PRT'],
    metros: [65, 6.3, 12]}, cfg214),
  submarino('victoria', {nombre: 'Clase Victoria / Upholder (submarino convencional)', tipo: 'submarino', origen: 'GBR', paises: ['CAN'],
    metros: [70.26, 7.6, 13]}, cfgVictoria),
]);
