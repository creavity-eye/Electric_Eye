// Objetos técnicos del catálogo 3D (pestaña Objetos): vasija de un PWR Westinghouse de 4 lazos, tarjeta GeForce RTX 2080
// (TU104) y el humanoide Tesla Optimus Gen 2. Se construyen con la misma `Pieza` que los ferrocarriles históricos, así que
// graban sus primitivas con conjuntos con nombre (parte/enParte) y salen igual en el visor 3D y en «Anatomía exacta».
// Cada cifra lleva su fuente en `fuente`; lo que es proporción sobre la foto de referencia lleva su ±%.
import * as THREE from 'three';
import {M, nueva, Pieza, type Referencia} from './ferrocarriles-historicos';
import {optimusGen2, ROBOTS_HUMANOIDES} from './robots-humanoides';

type V3 = [number, number, number];
export type ObjetoTecnico = {
  nombre: string;
  nombre_en: string;
  tipo: string;
  pais: string;
  metros: [number, number, number];
  fuente: string;
  fuente_en: string;
  url_fuente: string;
  /** Foto de referencia en Commons (si la hay). */
  referencia?: Referencia;
  /** Fabricante y masa publicada (robots humanoides); `estimado` si alguna cifra no es pública. */
  fabricante?: string;
  masa?: string;
  masa_en?: string;
  estimado?: boolean;
  /** Azimut de la Ilustración (grados; por defecto 33). */
  azimut?: number;
  /** Pie de figura: atribución y avisos («esquemático»), ES / EN. */
  pie: string;
  pie_en: string;
  sinonimos: string[];
  crear: () => THREE.Group;
};

/** Cilindro abierto de eje z con un sector quitado (corte): `abierto` radianes de hueco centrados en `rumbo`. */
const virola = (r: number, alto: number, abierto: number, rumbo: number) =>
  // three.js: x = r·sin θ, z = r·cos θ antes de girar el eje y → z; tras girar +90° en x, z pasa a −y.
  new THREE.CylinderGeometry(r, r, alto, 64, 1, true, rumbo + abierto / 2, Math.PI * 2 - abierto);
const EJE_Z: V3 = [Math.PI / 2, 0, 0];

// ══ 1 · Vasija de presión de un PWR Westinghouse de 4 lazos ═══════════════════════════════════════
// MIT 22.06 (2010), «Typical 4-loop reactor vessel parameters» y tabla del núcleo de 4 lazos: largo total 13,36 m,
// Ø interior 4,39 m, cara de tobera a 3,33 m (entrada) y 3,12 m (salida) del eje, 193 elementos de 264 barras 17×17,
// paso 215 mm, 24 tubos guía, barrilete Ø 3,76/3,87 m, 3,66 m de combustible activo, 53 RCCA de longitud completa
// (+8 de longitud parcial, no dibujadas). Espesor 216 mm: MHI, «Major Systems» (4 lazos). Elemento de ≈4 m: Wikipedia.
const RI = 4.39 / 2;
const RO = RI + 0.216;
const PASO = 0.215;
const FILAS = [7, 11, 13, 13, 15, 15, 15, 15, 15, 15, 15, 13, 13, 11, 7];
/** Centros (x, y) de los 193 elementos del núcleo. */
const nucleo = (): [number, number][] =>
  FILAS.flatMap((n, i) => Array.from({length: n}, (_, j): [number, number] => [(j - (n - 1) / 2) * PASO, (i - 7) * PASO]));
/** 53 posiciones de barras de control: tablero de ajedrez, las más centrales (reparto esquemático, no el mapa real). */
const posRCCA = () =>
  nucleo().filter(([x, y]) => (Math.round(x / PASO) + Math.round(y / PASO)) % 2 === 0)
    .sort((a, b) => Math.hypot(...a) - Math.hypot(...b)).slice(0, 53);

const Z_BRIDA = 11.0;
const ALTO_TAPA = 1.6;
const Z_TOPE = 13.36;
const pwr = () => {
  const p = new Pieza();
  const acero = M.pintura('#8C9399', 0.5);
  const interior = M.pintura('#B7BDC2', 0.45);
  const combustible = M.pintura('#C9B98A', 0.5);
  const barras = M.pintura('#3D4248', 0.4);
  const corte = Math.PI / 2;
  const rumbo = Math.PI * 0.75;
  const arco = (r: number, n: number, f: (t: number) => [number, number]) => Array.from({length: n + 1}, (_, i) => f(i / n));
  p.enParte('Lower head and lower plenum', () => {
    // Fondo hemisférico (radio exterior de la virola) y el pleno inferior que encierra.
    p.torno(acero, arco(RO, 16, (t) => [RO * Math.sin((t * Math.PI) / 2), RO * (1 - Math.cos((t * Math.PI) / 2))]), [0, 0, 0], 48);
  });
  p.enParte('Vessel shell', () => {
    const alto = Z_BRIDA - RO;
    p.add(acero, virola(RO, alto, corte, rumbo), [0, 0, RO + alto / 2], EJE_Z);
    p.add(acero, virola(RI, alto, corte, rumbo), [0, 0, RO + alto / 2], EJE_Z);
    // Brida de la vasija (más gruesa, ±15 % sobre la foto de la NRC).
    p.add(acero, virola(RO + 0.25, 0.6, corte, rumbo), [0, 0, Z_BRIDA - 0.3], EJE_Z);
  });
  p.enParte('Closure head', () => {
    p.torno(acero, arco(RO + 0.25, 16, (t) => [(RO + 0.25) * Math.cos((t * Math.PI) / 2), t === 0 ? 0 : ALTO_TAPA * Math.sin((t * Math.PI) / 2)]), [0, 0, Z_BRIDA], 48);
  });
  p.enParte('CRDM nozzles', () => {
    for (const [x, y] of posRCCA()) {
      const r = Math.hypot(x, y) / (RO + 0.25);
      const z0 = Z_BRIDA + ALTO_TAPA * Math.sqrt(Math.max(0, 1 - r * r)) - 0.1;
      p.cil(barras, 0.052, Z_TOPE - z0, [x, y, (z0 + Z_TOPE) / 2], 'z', 14);
    }
  });
  // 4 lazos: 4 toberas de entrada y 4 de salida, alternas, a la altura de los internos superiores (±15 % sobre la foto).
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    p.enParte(k % 2 ? 'Outlet nozzles' : 'Inlet nozzles', () => {
      p.barra(acero, [c * (RI - 0.05), s * (RI - 0.05), 9.9], [c * (k % 2 ? 3.12 : 3.33), s * (k % 2 ? 3.12 : 3.33), 9.9], 0.45, 24);
    });
  }
  p.enParte('Core barrel', () => {
    p.add(interior, virola(3.87 / 2, Z_BRIDA - 2.0, corte, rumbo), [0, 0, (Z_BRIDA + 2.0) / 2], EJE_Z);
    p.add(interior, virola(3.76 / 2, Z_BRIDA - 2.0, corte, rumbo), [0, 0, (Z_BRIDA + 2.0) / 2], EJE_Z);
  });
  p.enParte('Lower core support plate', () => {
    p.cil(interior, 1.85, 0.4, [0, 0, 2.5], 'z', 48);
  });
  p.enParte('Fuel assemblies', () => {
    // ≈4 m de largo por elemento (Wikipedia, «Nuclear fuel»; 3,66 m activos, MIT 22.06); sección algo menor que el paso de 215 mm.
    for (const [x, y] of nucleo()) p.caja(combustible, 0.212, 0.212, 4.0, [x, y, 2.7 + 2.0]);
  });
  p.enParte('Upper internals', () => {
    p.cil(interior, 1.85, 0.12, [0, 0, 6.86], 'z', 48);
    p.cil(interior, 1.85, 0.3, [0, 0, 10.55], 'z', 48);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      p.barra(interior, [Math.cos(a) * 1.55, Math.sin(a) * 1.55, 6.92], [Math.cos(a) * 1.55, Math.sin(a) * 1.55, 10.4], 0.06, 10);
    }
  });
  p.enParte('Control rods (RCCA)', () => {
    // Retiradas (reactor en potencia): el haz de 24 varillas de cada RCCA, dibujado como una barra por grupo.
    for (const [x, y] of posRCCA()) p.barra(barras, [x, y, 6.2], [x, y, 10.4], 0.075, 10);
  });
  return p.grupo(Z_TOPE, {tipo: 'tecnico'});
};

// ══ 2 · Tarjeta GeForce RTX 2080 Founders Edition (GPU TU104) ═══════════════════════════════════
// 266,74 × 115,7 mm, dos ranuras, TU104 de 545 mm², 8 GB GDDR6 / 256 bits, 6 + 8 pines: ficha de geektopia.es (datos de
// NVIDIA) y Wikipedia. El resto (PCB, sustrato, VRM, disipador) son proporciones sobre fotos, ±15 %.
const gpu = () => {
  const p = new Pieza();
  const verde = M.pintura('#1E3A2A', 0.6);
  const silicio = M.pintura('#3A3F5C', 0.18);
  const sustrato = M.pintura('#2E5E3E', 0.5);
  const negro = M.carbon();
  const alu = M.pintura('#B9BEC4', 0.3);
  const gris = M.pintura('#5A5E63', 0.4);
  const L = 0.26674;
  const H = 0.1157;
  const G = 0.0406; // dos ranuras de 20,32 mm (paso de ranura PCI Express)
  p.enParte('Backplate', () => p.caja(alu, H - 0.004, L - 0.012, 0.002, [0, 0, 0.001]));
  p.enParte('PCB', () => p.caja(verde, H - 0.012, L - 0.02, 0.0016, [0.002, 0.004, 0.0038]));
  const zc = 0.0046;
  p.enParte('GPU package substrate', () => p.caja(sustrato, 0.0375, 0.0375, 0.0012, [0.004, 0.012, zc + 0.0006]));
  p.enParte('GPU die', () => p.caja(silicio, Math.sqrt(545e-6), Math.sqrt(545e-6), 0.0008, [0.004, 0.012, zc + 0.0016]));
  p.enParte('GDDR6 memory', () => {
    const sitios: [number, number][] = [[-0.024, -0.018], [0.004, -0.024], [0.032, -0.018], [-0.024, 0.042], [0.004, 0.048], [0.032, 0.042], [-0.03, 0.012], [0.038, 0.012]];
    for (const [x, y] of sitios) p.caja(negro, 0.014, 0.012, 0.0011, [x, y, zc + 0.00055]);
  });
  p.enParte('VRM', () => {
    for (let i = 0; i < 8; i++) p.caja(gris, 0.009, 0.009, 0.006, [-0.036 + (i % 2) * 0.012, -0.06 - Math.floor(i / 2) * 0.012, zc + 0.003]);
    for (let i = 0; i < 6; i++) p.cil(alu, 0.004, 0.008, [0.03, -0.06 - i * 0.011, zc + 0.004], 'z', 12);
  });
  p.enParte('PCIe edge connector', () => p.caja(M.laton(), 0.008, 0.089, 0.0016, [-H / 2 + 0.002, 0.04, 0.0038]));
  p.enParte('Power connectors', () => {
    p.caja(negro, 0.009, 0.021, 0.013, [H / 2 - 0.01, -0.105, zc + 0.0065]);
    p.caja(negro, 0.009, 0.016, 0.013, [H / 2 - 0.01, -0.082, zc + 0.0065]);
  });
  p.enParte('Display outputs and bracket', () => {
    p.caja(alu, H, 0.0012, 0.0406, [0, L / 2, G / 2]);
    for (let i = 0; i < 5; i++) p.caja(negro, 0.014, 0.008, 0.007, [-0.04 + i * 0.019, L / 2 - 0.005, zc + 0.004]);
  });
  p.enParte('Vapour chamber and fins', () => {
    p.caja(M.cobre(), 0.05, 0.06, 0.003, [0.004, 0.012, zc + 0.0035]);
    for (let i = 0; i < 40; i++) p.caja(alu, 0.09, 0.0005, 0.024, [0.002, -0.11 + i * 0.0058, 0.0215]);
  });
  p.enParte('Shroud and fans', () => {
    p.caja(gris, H, L, 0.003, [0, 0, G - 0.0045]);
    for (const y of [-0.062, 0.07]) {
      p.cil(negro, 0.043, 0.004, [0.002, y, G - 0.001], 'z', 32);
      p.cil(gris, 0.014, 0.005, [0.002, y, G - 0.0005], 'z', 20);
    }
  });
  return p.grupo(L, {tipo: 'tecnico'});
};

// ══ 3 · Tesla Optimus Gen 2 ═════════════════════════════════════════════════════════════════
// Con el esqueleto común de los humanoides (src/robots-humanoides.ts): 173 cm y 57 kg (Tesla), manos de 5 dedos y 11 GDL,
// dedos de los pies articulados (Gen 2, dic. 2023). Proporciones sobre la foto CC BY 2.0 de Steve Jurvetson, ±10 %.
const optimus = optimusGen2;

const C = 'https://commons.wikimedia.org/wiki/';
const ref = (archivo: string, commons: string, licencia: string, autor: string): Referencia => ({archivo: `docs/img/ref-objetos/${archivo}`, commons: C + commons, licencia, autor});

export const OBJETOS_TECNICOS: Record<string, ObjetoTecnico> = Object.fromEntries(Object.entries({
  'vasija-pwr': {nombre: 'Vasija de presión de un PWR (Westinghouse, 4 lazos)', nombre_en: 'PWR reactor pressure vessel (Westinghouse 4-loop)', tipo: 'tecnico', pais: 'USA',
    metros: [6.66, 6.66, Z_TOPE],
    fuente: 'MIT 22.06 (2010), parámetros de una vasija Westinghouse de 4 lazos: 13,36 m de largo total, Ø interior 4,39 m, caras de tobera a 3,33 m (entrada) y 3,12 m (salida), 193 elementos 17×17 de 264 barras, paso 215 mm, barrilete Ø 3,76/3,87 m, 3,66 m activos, 53 RCCA (+8 de longitud parcial, no dibujadas); MHI «Major Systems» (espesor 216 mm, 4 lazos); Wikipedia «Nuclear fuel» (elementos de ≈4 m). Brida, tapa, Ø de toberas, internos y altura del barrilete: proporciones sobre la foto de la NRC, ±15 %; reparto de las 53 barras y de sus manguitos, esquemático',
    fuente_en: 'MIT 22.06 (2010), typical Westinghouse 4-loop vessel parameters: 13.36 m overall, 4.39 m ID, nozzle faces at 3.33 m (inlet) and 3.12 m (outlet), 193 17×17 assemblies of 264 rods, 215 mm pitch, core barrel 3.76/3.87 m ID/OD, 3.66 m active fuel, 53 RCCAs (+8 part-length, not drawn); MHI “Major Systems” (216 mm wall, 4-loop); Wikipedia “Nuclear fuel” (≈4 m assemblies). Flange, head, nozzle bore, internals and barrel height: proportions from the NRC photo, ±15 %; layout of the 53 rods and their nozzles schematic',
    url_fuente: 'https://ocw.mit.edu/courses/22-06-engineering-of-nuclear-systems-fall-2010/resources/mit22_06f10_lec06a/',
    referencia: ref('reactor-tapa-vasija-nrc.jpg', 'File:Reactor_Vessel_head.jpg', 'Dominio público (U.S. NRC)', 'U.S. NRC'),
    pie: 'Vista en corte (un cuarto de virola y barrilete retirado). Foto de referencia: tapa de vasija, U.S. NRC, dominio público.',
    pie_en: 'Cutaway (a quarter of the shell and barrel removed). Reference photo: vessel head, U.S. NRC, public domain.',
    sinonimos: ['reactor', 'pwr', 'vasija', 'reactor nuclear', 'reactor vessel', 'westinghouse'], crear: pwr},
  'gpu-rtx-2080': {nombre: 'Tarjeta gráfica GeForce RTX 2080 (GPU TU104)', nombre_en: 'GeForce RTX 2080 graphics card (TU104 GPU)', tipo: 'tecnico', pais: 'USA',
    metros: [0.26674, 0.1157, 0.0406],
    fuente: 'Ficha de la RTX 2080 Founders Edition en geektopia.es (datos de NVIDIA): 266,74 × 115,7 mm, dos ranuras, TU104 de 545 mm², 8 GB GDDR6 en bus de 256 bits, 225 W, 1 conector de 6 pines y 1 de 8; Wikipedia «GeForce 20 series» (TU104: 545 mm²). PCB, sustrato, tamaño y sitio de los 8 chips (8 GB / 256 bits), VRM y disipador: proporciones sobre fotos, ±15 %',
    fuente_en: 'RTX 2080 Founders Edition sheet on geektopia.es (NVIDIA data): 266.74 × 115.7 mm, dual slot, 545 mm² TU104, 8 GB GDDR6 on a 256-bit bus, 225 W, one 6-pin and one 8-pin connector; Wikipedia “GeForce 20 series” (TU104: 545 mm²). PCB, substrate, size and place of the 8 chips (8 GB / 256-bit), VRM and heatsink: proportions from photos, ±15 %',
    url_fuente: 'https://www.geektopia.es/es/product/nvidia/geforce-rtx-2080-founders-edition/',
    referencia: ref('gpu-nvidia-tu104-die.jpg', 'File:Nvidia@12nm@Turing@TU104@GeForce_RTX_2080@S_TAIWAN_1841A1_PKYN44.000_TU104-400-A1_DSC06278-DSC06349_-_ZS-retouched_(50914791771).jpg', 'CC0', 'Fritzchens Fritz'),
    pie: 'Foto de referencia del die TU104: Fritzchens Fritz, CC0. Disposición de memoria y VRM esquemática.',
    pie_en: 'TU104 die reference photo: Fritzchens Fritz, CC0. Memory and VRM layout schematic.',
    sinonimos: ['gpu', 'rtx 2080', 'tarjeta grafica', 'nvidia', 'tu104', 'graphics card'], crear: gpu},
  'optimus-gen2': {nombre: 'Robot humanoide Tesla Optimus (Gen 2)', nombre_en: 'Tesla Optimus humanoid robot (Gen 2)', tipo: 'tecnico', pais: 'USA',
    fabricante: 'Tesla', masa: '57 kg (cifra de Tesla: 125 lb; la Gen 2 se anunció 10 kg más ligera que la Gen 1)', masa_en: '57 kg (Tesla’s figure: 125 lb; Gen 2 was announced 10 kg lighter than Gen 1)',
    metros: [0.6, 0.3, 1.73],
    fuente: 'Tesla, Tesla Bot (AI Day 2021): 5 ft 8 in (1,73 m) y 125 lb (57 kg); Tesla, vídeo «Optimus Gen 2» (12-12-2023): manos de 11 grados de libertad, dedos de los pies articulados, 10 kg menos; Wikipedia «Optimus (robot)»; Robotics 24/7 sobre el AI Day 2022 (28 actuadores). Proporciones sobre la foto de Steve Jurvetson (CC BY 2.0), ±10 %; el interior (batería, reparto de actuadores) no es público y es esquemático',
    fuente_en: 'Tesla, Tesla Bot (AI Day 2021): 5 ft 8 in (1.73 m) and 125 lb (57 kg); Tesla, “Optimus Gen 2” video (12 Dec 2023): 11-DoF hands, articulated toes, 10 kg lighter; Wikipedia “Optimus (robot)”; Robotics 24/7 on AI Day 2022 (28 actuators). Proportions from Steve Jurvetson’s photo (CC BY 2.0), ±10 %; the internals (battery, actuator layout) are not public and are schematic',
    url_fuente: 'https://www.robotics247.com/article/tesla_shares_more_details_about_optimus_humanoid_robot/tesla',
    referencia: ref('tesla-optimus-jurvetson.jpg', 'File:Latest_Tesla_Optimus_Humanoid_Robot.jpg', 'CC BY 2.0', 'Steve Jurvetson'),
    pie: 'Esquemático: el interior no es público. Foto de referencia: «Latest Tesla Optimus Humanoid Robot», Steve Jurvetson, CC BY 2.0 (https://creativecommons.org/licenses/by/2.0/).',
    pie_en: 'Schematic: the internals are not public. Reference photo: “Latest Tesla Optimus Humanoid Robot”, Steve Jurvetson, CC BY 2.0 (https://creativecommons.org/licenses/by/2.0/).',
    sinonimos: ['optimus', 'tesla bot', 'humanoide', 'robot humanoide', 'humanoid robot'], crear: optimus},
  ...ROBOTS_HUMANOIDES,
} as Record<string, ObjetoTecnico>).map(([k, v]) => [k, {...v, ...(k === 'optimus-gen2' || k in ROBOTS_HUMANOIDES ? {azimut: 213} : {}), crear: nueva(v.crear)}]));

/** Claves del tema «Robots humanoides» de la biblioteca de Objetos. */
export const HUMANOIDES = new Set(['optimus-gen2', ...Object.keys(ROBOTS_HUMANOIDES)]);
