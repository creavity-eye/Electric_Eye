// Arsenal por país · SEGUNDA TANDA DE APROXIMACIONES QUE FALTABAN al índice de arsenales (servidor/datos/arsenales.json):
// el puesto de tiro RBS 70 / RBS 70 NG (Brasil, Canadá), el lanzador ligero Starstreak LML (Indonesia, junto al
// Skyshield), y los submarinos Agosta 90B (Pakistán) y clase Hai Lung (Taiwán).
// No inventa herramientas: reutiliza los kits de los arsenales aprobados —
//   · KIT_BLINDADOS (src/armas-blindados.ts): cajas con bisel, tubos de revolución, barras, camuflaje nacional en lienzo,
//     banderita y `normalizar` (caja de medidas en metros, largo 1).
//   · KIT_NAVAL (src/armas-navales-paises.ts): `submarinoCfg` (casco de revolución con losetas anecoicas, vela, planos,
//     cola en cruz, hélice de palas, número en la vela y enseña en el mástil).
// El T-90SA argelino y el T-90S vietnamita no necesitan pieza nueva: son la pieza t-90s (que ya tiene «t-90sa» de sinónimo).
// Ejes como src/modelos-reales.ts: x = derecha, y = adelante (boca del tubo, proa), z = arriba; en metros.
// Medidas: ficha pública del fabricante o de la fuerza armada (y su resumen en Wikipedia / Army Recognition / Naval
// Technology), citadas en cada pieza; lo que no se publica va marcado «≈» o «estimado».
import * as THREE from 'three';
import {KIT_BLINDADOS} from './armas-blindados';
import {KIT_NAVAL} from './armas-navales-paises';

export type ArmaAprox2 = {
  nombre: string;
  tipo: 'avion' | 'helicoptero' | 'dron' | 'blindado' | 'buque' | 'submarino' | 'misil' | 'defensa' | 'lanzador';
  origen: string;
  paises: string[];
  metros: [number, number, number];
  crear: (pais?: string) => THREE.Group;
  sinonimos?: string[];
};

const {poner, sub, cajaP, caja, tuboY, cilZ, cilY, barra, V, normalizar, materiales, marca, nueva, numero} = KIT_BLINDADOS;
const N = KIT_NAVAL;
type M = ReturnType<typeof materiales>;

// ══ DEFENSA ANTIAÉREA DE MUY CORTO ALCANCE (puestos de tiro sobre trípode) ═══════════════

/** Trípode de patas de tubo con zapatas, desde el cubo (z = h) hasta un radio r en el suelo; con zapatas de goma. */
const tripode = (g: THREE.Object3D, Mt: M, h: number, r: number, angulos: number[]) => {
  poner(g, cilZ(0.09, 0.07, 0.16, 16), Mt.liso, 0, 0, h - 0.12);
  for (const a of angulos) {
    const pie = V(Math.sin(a) * r, Math.cos(a) * r, 0.04);
    barra(g, Mt.liso, V(Math.sin(a) * 0.06, Math.cos(a) * 0.06, h - 0.06), pie, 0.022, 8);
    // Zapata.
    poner(g, cilZ(0.07, 0.06, 0.03, 12), Mt.goma, pie.x, pie.y, 0);
  }
};

/** Asiento del tirador en el brazo trasero (cojín, respaldo bajo y estribos). */
const asiento = (g: THREE.Object3D, Mt: M, y: number, z: number) => {
  barra(g, Mt.liso, V(0, -0.05, z * 0.9), V(0, y, z), 0.025, 8);
  cajaP(g, Mt.negro, 0.38, 0.32, 0.07, 0, y, z, 0, 0.3);
  cajaP(g, Mt.negro, 0.34, 0.06, 0.24, 0, y - 0.17, z + 0.05, 0, 0.3);
  for (const s of [-1, 1]) barra(g, Mt.acero, V(s * 0.12, y + 0.05, z), V(s * 0.25, y + 0.35, 0.18), 0.012, 6);
};

/**
 * RBS 70 / RBS 70 NG (Saab Bofors Dynamics): puesto de tiro de tres piezas —trípode con asiento (≈ 35 kg), unidad de
 * puntería (35 kg en el RBS 70, 44 kg la del NG con cámara térmica) y el misil en su tubo-contenedor (misil Mk2/Bolide
 * de 1,32 m y 106 mm; tubo ≈ 1,75 m de largo, ≈ 0,15 m de diámetro). Guiado por haz láser (Saab, «RBS 70 NG» ficha
 * técnica; Wikipedia «RBS 70»; Army Recognition). El tirador va sentado detrás, con la unidad de puntería delante de la
 * cara y el tubo a su derecha, elevado ≈ 15°. Aquí, la unidad de puntería del NG (caja mayor con la ventana del láser,
 * el canal diurno y el térmico): la del RBS 70 clásico brasileño es más pequeña pero la silueta es la misma.
 * Alto ≈ 1,6 m con el tubo elevado (estimado sobre fotos públicas del Ejército Brasileño y de las Fuerzas Canadienses).
 */
const rbs70 = (pais: string) => {
  const g = new THREE.Group();
  const Mt = materiales(pais);
  const h = 0.92;
  tripode(g, Mt, h, 0.78, [0, (2 * Math.PI) / 3, (-2 * Math.PI) / 3].map((a) => a + Math.PI / 3));
  asiento(g, Mt, -0.72, 0.56);
  // Cabeza giratoria con su horquilla de elevación.
  const cab = sub(g, 0, 0, h, 0, 0, 0);
  poner(cab, cilZ(0.12, 0.11, 0.1, 20), Mt.liso);
  for (const s of [-1, 1]) cajaP(cab, Mt.liso, 0.05, 0.16, 0.3, s * 0.18, 0, 0.06, 0, 0.2);
  barra(cab, Mt.acero, V(-0.22, 0, 0.3), V(0.42, 0, 0.3), 0.028, 12);
  const el = sub(cab, 0, 0, 0.3, 0.26, 0, 0);
  // Unidad de puntería (izquierda del eje, delante de la cara del tirador): caja con capó, ventanas y ocular.
  cajaP(el, Mt.pintura, 0.3, 0.46, 0.3, -0.06, 0.02, -0.12, 0, 0.12);
  cajaP(el, Mt.liso, 0.26, 0.2, 0.08, -0.06, 0.07, 0.18, 0, 0.3);
  for (const [dx, dz, r] of [[-0.12, 0.08, 0.05], [0.0, 0.08, 0.045], [-0.06, -0.04, 0.035]] as const) {
    const v = poner(el, cilY(r, 0.03, 18), Mt.vidrio, -0.06 + dx + 0.06, 0.255, dz);
    v.rotation.set(0, 0, 0);
  }
  poner(el, cilY(0.035, 0.12, 12), Mt.negro, -0.06, -0.27, 0.02);
  cajaP(el, Mt.negro, 0.16, 0.05, 0.1, -0.06, -0.32, -0.03, 0, 0.4);
  // Asas y empuñaduras del tirador.
  for (const s of [-1, 1]) {
    barra(el, Mt.negro, V(-0.06 + s * 0.2, -0.12, -0.06), V(-0.06 + s * 0.24, -0.2, -0.16), 0.02, 8);
  }
  // Tubo del misil a la derecha: tubo-contenedor con tapas, abrazaderas y la caja de la batería/IFF.
  const ty = sub(el, 0.3, 0.12, 0.02, 0, 0, 0);
  poner(ty, tuboY('a2-rbs70', [[-0.87, 0.0001], [-0.86, 0.072], [-0.8, 0.078], [0.78, 0.078], [0.86, 0.072], [0.87, 0.0001]], 20), Mt.pintura);
  for (const y of [-0.5, 0.15, 0.55]) poner(ty, cilY(0.083, 0.05, 20), Mt.liso, 0, y, 0);
  poner(ty, cilY(0.074, 0.015, 20), Mt.negro, 0, 0.875, 0);
  poner(ty, cilY(0.074, 0.015, 20), Mt.negro, 0, -0.875, 0);
  cajaP(ty, Mt.liso, 0.12, 0.26, 0.1, 0.0, -0.45, -0.17, 0, 0.3);
  barra(ty, Mt.acero, V(-0.08, 0.15, 0), V(-0.26, 0.05, -0.1), 0.02, 8);
  barra(ty, Mt.acero, V(-0.08, -0.5, 0), V(-0.26, -0.2, -0.1), 0.02, 8);
  for (const s of [-1, 1]) marca(ty, pais, numero('rbs-70', pais), s, s * 0.079, -0.1, 0.0, 0.07);
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * Starstreak LML (Thales Air Defence, Belfast): lanzador ligero múltiple —trípode con asiento, unidad de puntería
 * ADAD/óptica y tres misiles listos— de 1,39 m de tubo y 130 mm de diámetro por misil (Starstreak: 1,397 m, 0,13 m,
 * 14 kg; Thales «Starstreak HVM»; Wikipedia «Starstreak»; Army Technology). Disposición de los tubos en triángulo a la
 * derecha del eje (dos abajo y uno arriba) y la cabeza de puntería a la izquierda (≈ sobre fotos públicas del LML
 * indonesio, Kopasgat/Arhanud). Alto ≈ 1,7 m. El Oerlikon Skyshield (cañones revólver de 35 mm) que acompaña al
 * Starstreak en Indonesia no tiene pieza propia: esta es la cara reconocible de la defensa de muy corto alcance.
 */
const starstreak = (pais: string) => {
  const g = new THREE.Group();
  const Mt = materiales(pais);
  const h = 0.98;
  tripode(g, Mt, h, 0.85, [Math.PI / 3, Math.PI, -Math.PI / 3]);
  asiento(g, Mt, -0.78, 0.58);
  const cab = sub(g, 0, 0, h, 0, 0, 0);
  poner(cab, cilZ(0.14, 0.13, 0.12, 20), Mt.liso);
  for (const s of [-1, 1]) cajaP(cab, Mt.liso, 0.05, 0.2, 0.34, s * 0.24, 0, 0.08, 0, 0.2);
  barra(cab, Mt.acero, V(-0.3, 0, 0.36), V(0.32, 0, 0.36), 0.03, 12);
  const el = sub(cab, 0, 0, 0.36, 0.2, 0, 0);
  // Cabeza de puntería a la izquierda: caja con la óptica, visera y ocular hacia el asiento.
  cajaP(el, Mt.pintura, 0.28, 0.4, 0.28, -0.46, 0.0, -0.1, 0, 0.12);
  cajaP(el, Mt.liso, 0.32, 0.16, 0.04, -0.46, 0.12, 0.18, 0, 0.3);
  poner(el, cilY(0.06, 0.03, 18), Mt.vidrio, -0.46, 0.215, 0.04);
  poner(el, cilY(0.035, 0.03, 14), Mt.vidrio, -0.4, 0.215, -0.05);
  poner(el, cilY(0.035, 0.14, 12), Mt.negro, -0.46, -0.26, 0.04);
  for (const s of [-1, 1]) barra(el, Mt.negro, V(s * 0.16, -0.15, -0.1), V(s * 0.2, -0.28, -0.22), 0.022, 8);
  // Tres tubos en triángulo a la derecha, con su cuna y tapas.
  const cuna = sub(el, 0.32, 0.05, 0.02, 0, 0, 0);
  cajaP(cuna, Mt.liso, 0.36, 0.08, 0.32, 0, -0.3, -0.03, 0, 0.1);
  cajaP(cuna, Mt.liso, 0.36, 0.08, 0.32, 0, 0.3, -0.03, 0, 0.1);
  for (const [dx, dz] of [[-0.075, -0.0], [0.075, -0.0], [0, 0.13]] as const) {
    poner(cuna, tuboY('a2-hvm', [[-0.7, 0.0001], [-0.69, 0.062], [-0.64, 0.068], [0.64, 0.068], [0.69, 0.062], [0.7, 0.0001]], 18), Mt.pintura,
      dx, 0, dz + 0.06);
    poner(cuna, cilY(0.064, 0.012, 18), Mt.negro, dx, 0.705, dz + 0.06);
  }
  for (const s of [-1, 1]) marca(cuna, pais, numero('starstreak', pais), s, s * 0.181, -0.3, 0.13, 0.08);
  return normalizar(g, {tipo: 'defensa'});
};

const terrestre = (clave: string, a: Omit<ArmaAprox2, 'crear'>, f: (pais: string) => THREE.Group): [string, ArmaAprox2] =>
  [clave, {...a, crear: nueva(f, a.origen)}];

// ══ SUBMARINOS ════════════════════════════════════════════════════════════════════

const submarino = (clave: string, a: Omit<ArmaAprox2, 'crear'>, f: (pais: string) => Parameters<typeof N.submarinoCfg>[1]): [string, ArmaAprox2] =>
  [clave, {...a, crear: N.nueva(clave, a.origen, a.paises, (p) => N.submarinoCfg(p, f(p)))}];

/**
 * Agosta 90B (DCN / Naval Group; clase Khalid de Pakistán): 67,57 m de eslora, 6,8 m de manga, 1.510 t en superficie
 * (Naval Technology «Agosta 90B Class Submarine»; Wikipedia «Agosta-class submarine»; el Hamza, con el módulo AIP MESMA,
 * 76,2 m). Casco único de proa roma, vela alta y corta con el canto delantero vertical, sin planos en la vela, planos
 * de proa en el casco, cola en cruz y hélice de siete palas. Número de casco en la vela (Khalid S137, Saad S138, Hamza
 * S139). La pieza es la versión sin MESMA (Khalid, Saad); Francia y España (Agosta clásico, de baja) comparten forma.
 */
const cfgAgosta = (p: string) => ({L: 67.57, R: 3.4, proa: 0.13, popa: 0.31, punta: 0.12, color: '#24282A', rep: [11, 28] as [number, number],
  vela: {y: 14, largo: 9, ancho: 2.2, alto: 4.6, planos: 0}, planosProa: 1.7, cola: 'cruz' as const, propulsor: 'helice' as const, palas: 7,
  numero: N.numero({PAK: 'S137'}, p, '') || null, metros: [67.57, 6.8, 12.3] as [number, number, number]});

/**
 * Clase Hai Lung (Wilton-Fijenoord, derivada de la Zwaardvis neerlandesa; Taiwán, 1987-88): 66,92 m de eslora, 8,4 m de
 * manga, 2.376 t en superficie (Wikipedia «Hai Lung-class submarine»; Naval Technology; Jane's). Casco de lágrima corto y
 * grueso del diseño Albacore/Barbel, vela alta con planos de inmersión en la vela, sin planos en el casco, cola en cruz y
 * una sola hélice de siete palas. Números en la vela: Hai Lung 793 y Hai Hu 794.
 */
const cfgHaiLung = () => ({L: 66.92, R: 4.2, proa: 0.17, popa: 0.36, punta: 0.12, color: '#22262A', rep: [12, 28] as [number, number],
  vela: {y: 12, largo: 10, ancho: 2.5, alto: 5, planos: 2.6}, cola: 'cruz' as const, propulsor: 'helice' as const, palas: 7,
  numero: '793', metros: [66.92, 8.4, 14] as [number, number, number]});

// ══ CATÁLOGO ══════════════════════════════════════════════════════════════════════

export const ARMAS_APROX_2: Record<string, ArmaAprox2> = Object.fromEntries([
  terrestre('rbs-70', {nombre: 'RBS 70 / RBS 70 NG (puesto de tiro antiaéreo)', tipo: 'defensa', origen: 'SWE',
    paises: ['SWE', 'BRA', 'CAN', 'AUS', 'CZE', 'FIN', 'LVA', 'LTU', 'NOR', 'PAK', 'SGP', 'THA', 'IRL', 'UKR', 'IDN', 'ARE'],
    metros: [1.83, 1.5, 1.6]}, rbs70),
  terrestre('starstreak', {nombre: 'Starstreak LML (lanzador antiaéreo ligero)', tipo: 'defensa', origen: 'GBR',
    paises: ['IDN', 'GBR', 'THA', 'ZAF', 'UKR'], metros: [1.7, 1.6, 1.7]}, starstreak),
  submarino('agosta-90b', {nombre: 'Agosta 90B / clase Khalid (submarino convencional)', tipo: 'submarino', origen: 'FRA', paises: ['PAK', 'FRA'],
    metros: [67.57, 6.8, 12.3]}, cfgAgosta),
  submarino('hai-lung', {nombre: 'Clase Hai Lung (submarino convencional)', tipo: 'submarino', origen: 'NLD', paises: ['TWN'],
    metros: [66.92, 8.4, 14]}, cfgHaiLung),
]);
