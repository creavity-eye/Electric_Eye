// Arsenal por país · ARMAS TERRESTRES PROPIAS DE CADA PAÍS. Completa src/armas-blindados.ts (carros y blindados
// «estrella») con los sistemas terrestres propios de los países del top 30 que faltaban: carros (Al-Khalid, Ariete,
// VT-4, Type 15, Karrar…), vehículos de combate de infantería y transportes (CV90, Pizarro, Rosomak, Guarani, Stryker,
// Namer, Redback…), obuses (Krab, Archer, Bohdana, Msta-S, M109A7, Fırtına, PCL-181, Koksan) y lanzacohetes
// (ASTROS II, Homar-K, Chunmoo, Pinaka, PHL-16, TOS-1A, KN-25).
// Mismo listón y mismas herramientas que src/armas-blindados.ts (KIT_BLINDADOS): cascos de perfil extruido con bisel,
// torres «lofteadas» entre plantas reales, cañones de revolución, tren de rodaje con tejas una a una, neumáticos
// militares de verdad, polvo y oclusión en el color de vértice y camuflaje nacional en lienzo con semilla fija. Las
// cabinas de camión, los contenedores de cohetes y los obuses sobre ruedas son de este archivo.
// Ejes como src/modelos-reales.ts: x = derecha, y = adelante, z = arriba; en metros y normalizado a largo 1
// (userData.metros = [largo, ancho, alto]). crear(pais) cambia solo la pintura y las marcas pequeñas.
// Medidas: ficha pública (fabricante, Wikipedia, Army Recognition). Lo que no se publica o varía entre fuentes va
// marcado como «≈» o «estimado» en el comentario de cada pieza.
import * as THREE from 'three';
import {KIT_BLINDADOS, type Arma, type MatsBlindado as Mats} from './armas-blindados';

const {memo, mat, lienzo, poner, sub, cajaP, caja, perfil, sim, loft, encoger, tuboY, tornoX, cilZ, cilX, cilY, barra, V, repetir,
  normalizar, materiales, marca, tren, canon, visor, panoramico, lanzahumos, rws, escotilla, cesta, losetas, antena, faros, pilotos,
  cable, ruedaReal, nueva, numero, guardabarros, rejillasMotor, faldones, cunas, ovalo, glacis, ametralladora, bota, cascoSovietico,
  cascoOccidental, acabar} = KIT_BLINDADOS;

type P2 = [number, number];
type Rueda3 = [number, number, number];

// ── Ayudas de forma ──────────────────────────────────────────────────────────────

/** Media planta de un anillo de casco (proa en yF, popa en yR, semiancho w, chaflanes de esquina cf y cr). */
const anillo = (yF: number, yR: number, w: number, cf = 0.15, cr = 0.1): P2[] =>
  sim([[0, yF], [w - Math.max(0.01, cf), yF], [w, yF - Math.max(0.01, cf)], [w, yR + Math.max(0.01, cr)], [w - Math.max(0.01, cr), yR], [0, yR]]);

type Nivel = {z: number; yF: number; yR: number; w: number; cf?: number; cr?: number};
/** Casco de blindado de ruedas: sólido «lofteado» entre niveles (fondo en V, pantoque, costado, techo con glacis). */
const cuerpo = (g: THREE.Object3D, M: Mats, clave: string, niveles: Nivel[], m?: THREE.Material) =>
  poner(g, loft(`tp-${clave}`, niveles.map((n) => anillo(n.yF, n.yR, n.w, n.cf, n.cr)), niveles.map((n) => n.z), 1.3), m ?? M.pintura);

/** Ejes de un blindado de ruedas o de un camión: neumáticos militares con llanta beadlock, palier y diferencial. */
const ejes = (g: THREE.Object3D, M: Mats, ys: number[], R: number, ancho: number, via: number) => {
  for (const y of ys) {
    for (const s of [-1, 1]) ruedaReal(g, M, R, ancho, s * via, y, R);
    poner(g, cilX(0.09, via * 2 - ancho, 10), M.pavon, 0, y, R);
    cajaP(g, M.pavon, 0.42, 0.4, 0.34, 0, y, R - 0.2, 0, 0.15);
  }
};

/** Faldillas de goma detrás de cada rueda (blindados de ruedas). */
const faldillas = (g: THREE.Object3D, M: Mats, ys: number[], R: number, x: number) => {
  for (const y of ys) for (const s of [-1, 1]) caja(g, M.goma, 0.32, 0.02, R * 0.75, s * x, y - R - 0.08, R * 0.25);
};

/** Escotilla rectangular con bisagras (techos de transportes). */
const trampilla = (g: THREE.Object3D, M: Mats, w: number, l: number, x: number, y: number, z: number, m?: THREE.Material) => {
  cajaP(g, m ?? M.liso, w, l, 0.05, x, y, z, 0, 0.2);
  for (const d of [-0.3, 0.3]) caja(g, M.pavon, 0.08, 0.1, 0.05, x + d * w, y - l / 2, z + 0.02);
};

/** Ventana blindada (vidrio grueso con marco) en el costado ±x o en el frente (eje y). */
const ventana = (g: THREE.Object3D, M: Mats, w: number, h: number, x: number, y: number, z: number, frontal = false) => {
  if (frontal) {
    caja(g, M.pavon, w + 0.08, 0.04, h + 0.08, x, y, z - 0.04);
    caja(g, M.vidrio, w, 0.02, h, x, y + 0.025, z);
  } else {
    caja(g, M.pavon, 0.04, w + 0.08, h + 0.08, x, y, z - 0.04);
    caja(g, M.vidrio, 0.02, w, h, x + Math.sign(x) * 0.025, y, z);
  }
};

/** Bloques de visión (periscopios) en fila a lo largo de un costado. */
const periscopios = (g: THREE.Object3D, M: Mats, x: number, ys: number[], z: number) => {
  for (const y of ys) {
    cajaP(g, M.liso, 0.12, 0.22, 0.1, x, y, z, 0, 0.2);
    caja(g, M.vidrio, 0.02, 0.16, 0.05, x + Math.sign(x) * 0.065, y, z + 0.03);
  }
};

/** Cañón automático: camisa, tubo y bocacha (perfil de revolución a lo largo de y, desde el muñón). */
const autocanon = (g: THREE.Object3D, M: Mats, clave: string, largo: number, r: number, freno = true) => poner(g, tuboY(`tp-ac${clave}`, [
  [0, r * 2.2], [0.45, r * 2.2], [0.47, r * 1.5], [largo * 0.32, r * 1.4], [largo * 0.34, r * 1.05], [largo - (freno ? 0.3 : 0.05), r],
  ...(freno ? [[largo - 0.3, r * 1.55], [largo - 0.02, r * 1.55], [largo, r * 1.2]] as P2[] : [[largo, r * 1.15]] as P2[]), [largo, r * 0.55],
  [largo - 0.1, r * 0.5]], 12), M.pavon);

/** Placa de blindaje adicional atornillada (módulos de costado): caja fina con pernos en las esquinas. */
const modulo = (g: THREE.Object3D, M: Mats, gr: number, l: number, h: number, x: number, y: number, z: number) => {
  cajaP(g, M.pintura, gr, l, h, x, y, z, 1.3, 0.08);
  const s = Math.sign(x) || 1;
  repetir(g, memo('tp-perno', () => cilX(0.022, 0.025, 6)), M.acero, [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) =>
    [x + s * (gr / 2 + 0.005), y + a * l * 0.38, z + h / 2 + b * h * 0.36]));
};

/** Defensa activa (Trophy, Iron Fist, Afganit): panel de radar plano en un soporte inclinado. */
const radarPlano = (g: THREE.Object3D, M: Mats, x: number, y: number, z: number, giro: number, w = 0.42, h = 0.3) => {
  const r = sub(g, x, y, z, 0, 0, giro);
  cajaP(r, M.pintura, w, 0.12, h, 0, 0, 0, 0, 0.12);
  caja(r, M.pavon, w * 0.85, 0.02, h * 0.75, 0, 0.065, h * 0.12);
  return r;
};

// ── Neumáticos y camiones ────────────────────────────────────────────────────────

type Cab = {
  yF: number; largo: number; ancho: number; z0: number; alto: number;
  /** Alto del frontal vertical (rejilla) desde z0; con `capo`, alto del capó. */
  hMorro: number;
  /** Retranqueo de la base del parabrisas respecto al frente (o al final del capó) e inclinación del parabrisas. */
  ret: number; incl: number;
  /** Capó delante del parabrisas (cabina de morro: KrAZ, Iveco); 0 = cabina adelantada. */
  capo?: number;
  /** Ventanillas pequeñas de cabina blindada. */
  blindada?: boolean;
  /** Filas de puertas (cabinas dobles). */
  filas?: number;
  x?: number;
};

/**
 * Cabina de camión militar: perfil lateral extruido con bisel (frontal, capó si lo hay, parabrisas inclinado, techo
 * con canto redondeado), parabrisas de dos hojas con marco y limpiaparabrisas, ventanillas laterales que siguen la
 * inclinación, juntas de puertas, manillas, estribos, retrovisores, parachoques, faros con aro, rejilla, escotilla
 * de techo y antena. Devuelve la altura del techo.
 */
const cabina = (g: THREE.Object3D, M: Mats, clave: string, c: Cab) => {
  const x = c.x ?? 0;
  const capo = c.capo ?? 0;
  const yR = c.yF - c.largo;
  const zT = c.z0 + c.alto;
  const zD = c.z0 + c.hMorro;
  const yD = c.yF - capo - c.ret;
  const yE = yD - c.incl;
  const zE = zT - 0.12;
  const pts: P2[] = [[yR, c.z0 + 0.15], [yR + 0.1, c.z0], [c.yF - 0.08, c.z0], [c.yF, c.z0 + 0.08], [c.yF, zD - 0.08], [c.yF - 0.08, zD]];
  if (capo > 0) {
    // Capó con ligera caída hacia delante y la base del parabrisas un poco más alta (cubrejuntas).
    const zP = c.z0 + c.alto * 0.55;
    pts.splice(4, 2, [c.yF, zD - 0.12], [c.yF - 0.12, zD]);
    pts.push([c.yF - capo, zD + 0.06], [yD, zP]);
  } else {
    pts.push([yD, zD + 0.04]);
  }
  const zB = capo > 0 ? c.z0 + c.alto * 0.55 : zD + 0.04;
  pts.push([yE, zE], [yE - 0.14, zT], [yR + 0.1, zT], [yR, zT - 0.1]);
  poner(g, perfil(`tp-cab${clave}`, pts, c.ancho, 0.06, 1.6), M.pintura, x, 0, 0);
  const fuera = 0.06 * 0.8 + 0.008;
  // Parabrisas en el plano inclinado.
  const dy = yE - yD;
  const dz = zE - zB;
  const L = Math.hypot(dy, dz);
  const ang = Math.atan2(-dy, dz);
  const nY = dz / L;
  const nZ = -dy / L;
  const util = c.ancho - 0.3;
  const wp = (util - 0.08) / 2;
  const hp = (c.blindada ? 0.66 : 0.82) * L;
  const hoja = memo(`tp-hoja${wp}|${hp}`, () => new THREE.BoxGeometry(wp, 0.03, hp));
  const marco = memo(`tp-marco${util}|${hp}`, () => new THREE.BoxGeometry(util + 0.1, 0.025, hp + 0.1));
  const om = poner(g, marco, M.pavon, x, (yD + yE) / 2 + nY * (fuera - 0.01), (zB + zE) / 2 + nZ * (fuera - 0.01));
  om.rotation.x = ang;
  for (const i of [0, 1]) {
    const px = x - util / 2 + wp / 2 + i * (wp + 0.08);
    const o = poner(g, hoja, M.vidrio, px, (yD + yE) / 2 + nY * fuera, (zB + zE) / 2 + nZ * fuera);
    o.rotation.x = ang;
    const base = V(px - wp * 0.2, yD + nY * (fuera + 0.02) + dy * 0.1, zB + nZ * (fuera + 0.02) + dz * 0.1);
    barra(g, M.negro, base, base.clone().add(V(wp * 0.3, dy * 0.5, dz * 0.5)), 0.008, 4);
  }
  // Ventanillas laterales, juntas de puertas, manillas, estribos y retrovisores.
  const yAt = (z: number) => yD + ((z - zB) / dz) * dy;
  const zw0 = zB + 0.1;
  const zw1 = zT - (c.blindada ? 0.32 : 0.2);
  const filas = c.filas ?? 1;
  const lp = Math.min(1.1, (yAt(zw0) - yR - 0.2) / filas);
  for (const s of [-1, 1]) {
    const xc = x + s * (c.ancho / 2 + 0.006);
    for (let f = 0; f < filas; f++) {
      const y1 = yAt(zw0) - 0.12 - f * (lp + 0.05);
      const y0 = y1 - lp * (c.blindada ? 0.45 : 0.75);
      const pv: P2[] = f === 0 && !c.blindada ? [[y0, zw0], [y1, zw0], [yAt(zw1) - 0.12, zw1], [y0, zw1]] : [[y0, zw0], [y1, zw0], [y1, zw1], [y0, zw1]];
      poner(g, perfil(`tp-vent${clave}${f}`, pv, 0.02, 0, 0), M.vidrio, xc, 0, 0);
      const yJ = y1 - lp;
      caja(g, M.negro, 0.012, 0.022, zw1 - c.z0 - 0.08, xc, yJ, c.z0 + 0.06);
      caja(g, M.acero, 0.03, 0.14, 0.035, xc + s * 0.012, yJ + 0.2, zw0 - 0.16);
      // Escalerilla de dos peldaños (chapa estriada con largueros) y asidero junto a la puerta.
      const yp = (yJ + y1) / 2;
      const xp = x + s * (c.ancho / 2 - 0.12);
      for (const dz of [0.32, 0.68]) cajaP(g, M.acero, 0.3, 0.42, 0.035, xp, yp, c.z0 - dz, 0, 0.2);
      for (const dy of [-0.22, 0.22]) caja(g, M.pavon, 0.3, 0.025, 0.42, xp, yp + dy, c.z0 - 0.7);
      barra(g, M.acero, V(xc + s * 0.05, yJ + 0.06, c.z0 + 0.05), V(xc + s * 0.05, yJ + 0.06, zw0 - 0.05), 0.014, 6);
    }
    const a = V(x + s * (c.ancho / 2), yAt(zw1) - 0.05, zw1 - 0.1);
    const b = V(x + s * (c.ancho / 2 + 0.3), yAt(zw1) + 0.1, zw1 - 0.05);
    barra(g, M.negro, a, b, 0.017, 5);
    const esp = caja(g, M.negro, 0.06, 0.1, 0.3, b.x + s * 0.03, b.y, b.z - 0.32);
    esp.rotation.z = s * 0.2;
    const esp2 = caja(g, M.negro, 0.05, 0.12, 0.14, b.x + s * 0.04, b.y, b.z - 0.5);
    esp2.rotation.z = s * 0.35;
    caja(g, M.vidrio, 0.006, 0.08, 0.22, b.x + s * 0.03 - s * 0.034, b.y - 0.03, b.z - 0.28);
  }
  // Visera parasol sobre el parabrisas.
  const vis = poner(g, memo(`tp-visera${c.ancho}`, () => new THREE.BoxGeometry(c.ancho - 0.1, 0.32, 0.03)), M.pintura, x, yE + 0.08,
    zT - 0.04);
  vis.rotation.x = -0.12;
  // Frontal: parachoques con argollas, faros con aro, vidrio y rejilla protectora, intermitentes, rejilla de lamas.
  cajaP(g, M.pavon, c.ancho + 0.06, 0.24, 0.28, x, c.yF + 0.1, c.z0 - 0.12, 0, 0.2);
  const yFr = c.yF + fuera;
  const zF = c.z0 + 0.32;
  for (const s of [-1, 1]) {
    const xF = x + s * (c.ancho / 2 - 0.28);
    poner(g, cilY(0.12, 0.08, 16), M.pavon, xF, yFr, zF);
    poner(g, cilY(0.085, 0.03, 16), M.faro, xF, yFr + 0.045, zF);
    poner(g, cilY(0.09, 0.012, 16), M.vidrio, xF, yFr + 0.062, zF);
    for (const dx of [-0.06, 0, 0.06]) caja(g, M.negro, 0.012, 0.012, 0.24, xF + dx, yFr + 0.085, zF - 0.12);
    caja(g, M.negro, 0.24, 0.012, 0.012, xF, yFr + 0.085, zF - 0.003);
    caja(g, mat('tp-ambar', () => new THREE.MeshPhysicalMaterial({color: '#E88A1A', emissive: '#7A3A00', emissiveIntensity: 0.4, roughness: 0.15,
      clearcoat: 1, vertexColors: true})), 0.1, 0.03, 0.06, xF - s * 0.2, yFr + 0.02, zF - 0.03);
    poner(g, memo('tp-argolla', () => new THREE.TorusGeometry(0.06, 0.018, 6, 12).rotateX(Math.PI / 2)), M.acero, x + s * c.ancho * 0.3,
      c.yF + 0.24, c.z0 - 0.06);
    poner(g, cilZ(0.04, 0.04, 0.16, 8), M.pavon, x + s * c.ancho * 0.3, c.yF + 0.22, c.z0 - 0.14);
  }
  const wr = Math.min(1.2, c.ancho * 0.45);
  const hr = capo > 0 ? c.hMorro * 0.75 : c.hMorro * 0.45;
  cajaP(g, M.pavon, wr + 0.08, 0.04, hr + 0.08, x, yFr - 0.02, c.z0 + 0.06, 0, 0.2);
  const lamas: number[][] = [];
  for (let k = 0; k < Math.round(hr / 0.07); k++) lamas.push([x, yFr + 0.005, c.z0 + 0.13 + k * 0.07]);
  repetir(g, memo(`tp-lama${wr}`, () => new THREE.BoxGeometry(wr, 0.03, 0.025).rotateX(-0.5)), M.negro, lamas);
  // Techo: aro de escotilla con tapa, luces de gálibo, equipo de aire acondicionado (cabinas blindadas) y antena.
  const xe = x - c.ancho * 0.18;
  const ye = yR + (yE - yR) * 0.45;
  poner(g, cilZ(0.34, 0.32, 0.08, 20), M.pintura, xe, ye, zT);
  poner(g, cilZ(0.28, 0.27, 0.05, 20), M.liso, xe, ye, zT + 0.08);
  caja(g, M.acero, 0.06, 0.1, 0.06, xe + 0.3, ye, zT + 0.06);
  for (const s of [-1, 1]) caja(g, mat('tp-ambar2', () => new THREE.MeshPhysicalMaterial({color: '#E88A1A', emissive: '#7A3A00',
    emissiveIntensity: 0.6, roughness: 0.15, clearcoat: 1, vertexColors: true})), 0.08, 0.04, 0.05, x + s * (c.ancho / 2 - 0.15), yE - 0.15, zT);
  if (c.blindada) {
    cajaP(g, M.pintura, 0.8, 0.6, 0.22, x + c.ancho * 0.18, yR + 0.45, zT, 0, 0.15);
    caja(g, M.rejilla, 0.6, 0.02, 0.14, x + c.ancho * 0.18, yR + 0.14, zT + 0.04);
  }
  // Ventana trasera de la cabina.
  caja(g, M.pavon, c.ancho * 0.44, 0.02, 0.34, x, yR - 0.012, zT - 0.57);
  caja(g, M.vidrio, c.ancho * 0.4, 0.02, 0.3, x, yR - 0.02, zT - 0.55);
  antena(g, M, x + c.ancho / 2 - 0.15, yR + 0.25, zT, 2.0);
  return zT;
};

/** Bastidor: dos largueros con travesaños. */
const bastidor = (g: THREE.Object3D, M: Mats, y0: number, y1: number, z: number, sep = 0.5, alto = 0.3) => {
  for (const s of [-1, 1]) cajaP(g, M.pavon, 0.16, y1 - y0, alto, s * sep, (y0 + y1) / 2, z, 0, 0.1);
  for (let y = y0 + 0.3; y < y1; y += 1.5) caja(g, M.pavon, sep * 2, 0.12, alto * 0.7, 0, y, z + 0.04);
};

/**
 * Guardabarros por grupos de ejes juntos: chapa de techo plano con los extremos en chaflán y faldón de goma detrás.
 * `fuera`: ejes que cubre la cabina o la carrocería.
 */
const guardabarrosEjes = (g: THREE.Object3D, M: Mats, clave: string, ys: number[], R: number, ar: number, via: number, fuera: number[] = []) => {
  const lista = ys.filter((y) => !fuera.includes(y)).sort((a, b) => b - a);
  const grupos: number[][] = [];
  for (const y of lista) {
    const ult = grupos[grupos.length - 1];
    if (ult && ult[ult.length - 1] - y < 2 * R + 0.5) ult.push(y);
    else grupos.push([y]);
  }
  grupos.forEach((gr, i) => {
    const yA = gr[0] + R + 0.18;
    const yB = gr[gr.length - 1] - R - 0.18;
    const zt = 2 * R + 0.1;
    const zl = R + 0.2;
    const e = 0.05;
    const pts: P2[] = [[yA + 0.1, zl], [yA - 0.22, zt], [yB + 0.22, zt], [yB - 0.1, zl], [yB - 0.1 + e, zl - 0.02], [yB + 0.22 + e * 0.5, zt - e],
      [yA - 0.22 - e * 0.5, zt - e], [yA + 0.1 - e, zl - 0.02]];
    for (const s of [-1, 1]) {
      poner(g, perfil(`tp-gb${clave}${i}`, pts, ar + 0.18, 0.02, 0), M.pintura, s * via, 0, 0);
      caja(g, M.goma, ar + 0.08, 0.03, 0.42, s * via, yB - 0.06, zl - 0.42);
    }
  });
};

/** Depósitos, cajón de baterías y escape detrás de la cabina. */
const tras = (g: THREE.Object3D, M: Mats, y: number, z: number, ancho: number) => {
  for (const s of [-1, 1]) {
    poner(g, memo('tp-deposito', () => acabar(new THREE.CylinderGeometry(0.28, 0.28, 1.1, 18))), M.liso, s * (ancho / 2 - 0.32), y - 0.6, z + 0.1);
    cajaP(g, M.pintura, 0.5, 0.6, 0.5, s * (ancho / 2 - 0.3), y - 1.45, z - 0.15, 1.0, 0.12);
  }
  poner(g, cilZ(0.08, 0.08, 1.7, 10), M.pavon, ancho / 2 - 0.22, y + 0.12, z + 0.5);
};

/** Gato estabilizador desplegado (lanzacohetes y obuses sobre ruedas). */
const gato = (g: THREE.Object3D, M: Mats, x: number, y: number, zArriba: number) => {
  // Brazo desde el larguero, cuerpo del cilindro con su tapa y latiguillos, vástago cromado y zapata con nervios.
  const s = Math.sign(x) || 1;
  cajaP(g, M.pintura, Math.abs(x) - 0.45, 0.2, 0.18, s * (0.45 + Math.abs(x)) / 2, y, zArriba - 0.12, 0, 0.15);
  cajaP(g, M.pintura, 0.26, 0.26, 0.5, x, y, zArriba - 0.45, 0, 0.15);
  poner(g, cilZ(0.15, 0.15, 0.06, 14), M.pavon, x, y, zArriba + 0.04);
  for (const d of [-0.05, 0.05]) barra(g, M.negro, V(x + d, y - 0.13, zArriba - 0.1), V(s * 0.45, y - 0.1 + d, zArriba - 0.05), 0.012, 5);
  poner(g, cilZ(0.075, 0.075, Math.max(0.1, zArriba - 0.55), 12), cromado(), x, y, 0.12);
  poner(g, cilZ(0.32, 0.27, 0.08, 18), M.pavon, x, y, 0);
  poner(g, cilZ(0.12, 0.1, 0.08, 12), M.pavon, x, y, 0.07);
  for (let k = 0; k < 4; k++) {
    const nervio = caja(g, M.pavon, 0.03, 0.42, 0.06, x, y, 0.07);
    nervio.rotation.z = (k * Math.PI) / 4;
  }
};

/** Cromo de vástagos hidráulicos. */
const cromado = () => mat('tp-cromo', () => new THREE.MeshStandardMaterial({color: '#D4D7DA', roughness: 0.12, metalness: 1,
  vertexColors: true}));

/**
 * Contenedor de cohetes: caja de `filas` × `cols` tubos de calibre `cal` (m) y largo `largo`, en un subgrupo con el
 * pivote abajo atrás; boca delantera con los tubos (aros y tapas) y zunchos de refuerzo.
 */
const contenedor = (g: THREE.Object3D, M: Mats, o: {filas: number; cols: number; cal: number; largo: number; x?: number; y: number; z: number;
  elev?: number; tapas?: string; m?: THREE.Material}) => {
  const paso = o.cal * 1.22;
  const w = o.cols * paso + 0.14;
  const h = o.filas * paso + 0.14;
  const s = sub(g, o.x ?? 0, o.y, o.z, o.elev ?? 0);
  cajaP(s, o.m ?? M.pintura, w, o.largo, h, 0, o.largo / 2, 0, 0, 0.04);
  // Zunchos de refuerzo, cantoneras longitudinales, cáncamos de izado y asas.
  for (const k of [0.12, 0.5, 0.88]) cajaP(s, M.liso, w + 0.05, 0.1, h + 0.05, 0, o.largo * k, -0.025, 0, 0.1);
  for (const sx of [-1, 1]) for (const sz of [0, 1]) caja(s, M.liso, 0.06, o.largo - 0.02, 0.06, sx * (w / 2 - 0.01), o.largo / 2, sz * (h - 0.05) - 0.005);
  const izado = memo('tp-cancamo', () => new THREE.TorusGeometry(0.05, 0.016, 6, 10).rotateY(Math.PI / 2));
  repetir(s, izado, M.acero, [-1, 1].flatMap((sx) => [0.12, 0.88].map((k) => [sx * (w / 2 - 0.08), o.largo * k + 0.08, h + 0.04])));
  for (const sx of [-1, 1]) for (const k of [0.3, 0.7]) {
    barra(s, M.acero, V(sx * (w / 2 + 0.03), o.largo * k - 0.12, h * 0.55), V(sx * (w / 2 + 0.03), o.largo * k + 0.12, h * 0.55), 0.012, 5);
  }
  // Boca delantera: placa frontal, ánimas abiertas (oscuras, con fondo) y aro de acero en cada tubo.
  caja(s, M.pavon, w - 0.04, 0.03, h - 0.04, 0, o.largo + 0.005, 0.02);
  const bocas: number[][] = [];
  for (let f = 0; f < o.filas; f++) for (let c = 0; c < o.cols; c++) {
    bocas.push([(c - (o.cols - 1) / 2) * paso, o.largo + 0.022, h / 2 + (f - (o.filas - 1) / 2) * paso, 0, Math.PI / 2]);
  }
  const r = o.cal / 2;
  repetir(s, memo(`tp-boca${r}`, () => new THREE.TorusGeometry(r * 1.02, r * 0.12, 4, 12)), M.acero, bocas);
  repetir(s, memo(`tp-anima${r}`, () => mergeAnima(r)), mat('tp-anima', () => new THREE.MeshStandardMaterial({color: '#0B0B0A', roughness: 1})), bocas.map(([bx, by, bz]) => [bx, by, bz]));
  // Popa: tapas abombadas de cada tubo (las que se rompen al disparar), con su anillo.
  const tapa = mat(`tp-tapa${o.tapas ?? '#3A3B36'}`, () => new THREE.MeshStandardMaterial({color: o.tapas ?? '#3A3B36', roughness: 0.75,
    vertexColors: true}));
  caja(s, M.pavon, w - 0.04, 0.03, h - 0.04, 0, -0.03, 0.02);
  const popa = bocas.map(([bx, , bz]) => [bx, -0.045, bz]);
  repetir(s, memo(`tp-domo${r}`, () => new THREE.SphereGeometry(r * 0.92, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI).scale(1, 0.35, 1)),
    tapa, popa);
  repetir(s, memo(`tp-arot${r}`, () => new THREE.TorusGeometry(r * 0.95, r * 0.07, 3, 10).rotateX(Math.PI / 2)), M.acero, popa);
  // Cable umbilical: del costado de la caja, en catenaria, hacia la cuna.
  const sx = (o.x ?? 0) >= 0 ? 1 : -1;
  const p0 = V(sx * (w / 2 + 0.03), 0.25, h * 0.3);
  const p1 = V(sx * (w / 2 + 0.12), 0.05, -0.15);
  const p2 = V(sx * (w / 2 - 0.1), 0.2, -0.35);
  barra(s, M.negro, p0, p1, 0.022, 6);
  barra(s, M.negro, p1, p2, 0.022, 6);
  caja(s, M.pavon, 0.08, 0.14, 0.12, p0.x, p0.y, p0.z - 0.06);
  barra(s, M.negro, V(sx * (w / 2 + 0.025), 0.3, h * 0.82), V(sx * (w / 2 + 0.025), o.largo * 0.9, h * 0.82), 0.015, 5);
  return s;
};

/**
 * Ánima de un tubo de cohetes vista desde la boca: disco negro mate con un anillo en sombra (el interior del tubo),
 * mirando adelante (+y).
 */
const mergeAnima = (r: number) => new THREE.RingGeometry(0, r * 0.94, 12, 1).rotateX(-Math.PI / 2);

/**
 * Obús sobre camión: afuste giratorio en la popa con manto y recuperadores, tubo de 155 mm con evacuador y freno de
 * boca apuntando adelante sobre la cabina (posición de marcha) y su apoyo de viaje.
 */
const obusMontado = (g: THREE.Object3D, M: Mats, clave: string, o: {y: number; z: number; largo: number; apoyoY: number; apoyoZ: number;
  escudo?: [number, number, number]; elev?: number}) => {
  const base = sub(g, 0, o.y, o.z);
  poner(base, cilZ(0.95, 0.9, 0.18, 24), M.liso);
  for (const s of [-1, 1]) cajaP(base, M.pintura, 0.18, 1.3, 0.75, s * 0.42, 0.1, 0.15, 0, 0.12);
  if (o.escudo) {
    const [w, l, h] = o.escudo;
    cajaP(base, M.pintura, w, l, h, 0, -0.1, 0.15, 0, 0.06);
  }
  const c = sub(base, 0, 0.25, 0.75, o.elev ?? 0);
  cajaP(c, M.pintura, 0.7, 1.0, 0.55, 0, 0.1, -0.27, 0, 0.1);
  for (const s of [-1, 1]) poner(c, cilY(0.1, 1.6, 12), M.liso, s * 0.24, -0.35, -0.25);
  caja(c, M.pavon, 0.5, 1.0, 0.45, 0, -1.0, -0.22);
  canon(c, M, `tp-obus${clave}`, o.largo, 0.095, [o.largo * 0.42, o.largo * 0.52], {freno: true, funda: false, sensor: false, manguito: 0.55});
  // Apoyo de viaje: horquilla sobre dos puntales.
  for (const s of [-1, 1]) barra(g, M.liso, V(s * 0.4, o.apoyoY, o.apoyoZ - 0.55), V(s * 0.15, o.apoyoY, o.apoyoZ), 0.04);
  cajaP(g, M.liso, 0.42, 0.14, 0.1, 0, o.apoyoY, o.apoyoZ, 0, 0.2);
  return base;
};

/** Pala de anclaje trasera (obuses sobre ruedas). */
const pala = (g: THREE.Object3D, M: Mats, y: number, z: number, ancho: number) => {
  const p = sub(g, 0, y, z, 0.5);
  cajaP(p, M.pintura, ancho, 0.08, 0.8, 0, 0, -0.75, 0, 0.1);
  for (const s of [-1, 1]) barra(g, M.liso, V(s * ancho * 0.35, y + 0.4, z + 0.05), V(s * ancho * 0.35, y - 0.05, z - 0.45), 0.05);
};

/**
 * Torre de vehículo de combate de infantería: casco lofteado con frente en cuña y costados que caen hacia dentro,
 * manto con cañón automático y coaxial, visor del tirador, panorámico del jefe y lanzagranadas en el frente.
 */
type TorreVCI = {x?: number; y: number; z: number; yf: number; yr: number; w: number; h: number; cuna?: number; largo: number; r?: number;
  freno?: boolean; humos?: number; panor?: P2; tirador?: P2; caida?: number};
const torreVCI = (g: THREE.Object3D, M: Mats, clave: string, o: TorreVCI) => {
  const t = sub(g, o.x ?? 0, o.y, o.z);
  const cu = o.cuna ?? 0.4;
  const base = sim([[0, o.yf], [o.w * 0.42, o.yf], [o.w, o.yf - cu], [o.w, o.yr + 0.25], [o.w * 0.86, o.yr], [0, o.yr]]);
  const k = o.caida ?? 0.8;
  poner(t, loft(`tp-tv${clave}`, [encoger(base, 0.97, 0.98), base, encoger(base, k, 0.86, o.yr)], [-0.02, 0.1, o.h]), M.pintura);
  const c = sub(t, 0, o.yf - 0.06, o.h * 0.45);
  cajaP(c, M.pintura, 0.52, 0.32, 0.36, 0, 0.06, -0.18, 0, 0.14);
  autocanon(c, M, clave, o.largo, o.r ?? 0.035, o.freno ?? true);
  poner(c, cilY(0.016, 0.7, 6), M.pavon, 0.2, 0.35, 0.02);
  const [tx, ty] = o.tirador ?? [-o.w * 0.45, o.yf - 0.55];
  visor(t, M, 0.34, 0.38, 0.28, tx, ty, o.h - 0.02, 1);
  const [px, py] = o.panor ?? [o.w * 0.45, o.yr + 0.55];
  panoramico(t, M, px, py, o.h - 0.02, 0.44, 0.14);
  if (o.humos !== 0) for (const s of [-1, 1]) lanzahumos(t, M, s * o.w * 0.92, o.yf - cu - 0.15, o.h * 0.55, o.humos ?? 4, s * -0.15, s * -0.75, 0.45);
  antena(t, M, -o.w * 0.7, o.yr + 0.25, o.h - 0.02, 1.9);
  return t;
};

// ── Carros de combate ────────────────────────────────────────────────────────────

/** Tren de seis ruedas de la familia T-72 / Type 90-II (rueda motriz detrás, tres rodillos). */
const tren6 = (g: THREE.Object3D, M: Mats, o: {x?: number; y0?: number; paso?: number; r?: number; ancho?: number; estilo?: 'disco' | 'radios';
  yr?: number; yf?: number; delante?: boolean}) => {
  const x = o.x ?? 1.4;
  const y0 = o.y0 ?? -2.2;
  const p = o.paso ?? 0.86;
  const r = o.r ?? 0.36;
  const yr = o.yr ?? y0 - 0.95;
  const yf = o.yf ?? y0 + 5 * p + 0.85;
  const atras: Rueda3 = [yr, r + 0.36, r * 0.86];
  const alante: Rueda3 = [yf, r + 0.24, r * 0.78];
  tren(g, M, {x, ancho: o.ancho ?? 0.58, ruedas: Array.from({length: 6}, (_, i) => [y0 + i * p, r + 0.085, r] as Rueda3),
    motriz: o.delante ? [yf, r + 0.36, r * 0.86] : atras, tensora: o.delante ? [yr, r + 0.26, r * 0.8] : alante,
    rodillos: [[y0 + 0.6, r + 0.62, 0.075], [y0 + 2.5 * p, r + 0.64, 0.075], [y0 + 5 * p - 0.6, r + 0.62, 0.075]], estilo: o.estilo ?? 'disco',
    paso: 0.16});
};

/**
 * Al-Khalid (Heavy Industries Taxila + Norinco), carro de la familia Type 90-II / MBT-2000. 10,07 m con cañón, 3,5 m
 * de ancho, 2,3 m de alto (Wikipedia, HIT); casco ≈ 6,9 m. Seis ruedas de rodaje, motor ucraniano 6TD-2 detrás, torre
 * soldada de costados rectos con cuñas de blindaje compuesto delante, ajetreo con cesta, cúpula del jefe con
 * ametralladora de 12,7 mm, visor del tirador a la derecha, cañón de 125 mm con funda y evacuador.
 */
const alKhalid = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren6(g, M, {y0: -2.2, paso: 0.86, estilo: 'radios'});
  cascoOccidental(g, M, 'tp-alk', {yr: -3.45, yf: 3.45, zs: 1.02, cub: 1.42, yg: 1.95, ancho: 3.25, conductor: 0});
  faldones(g, M, {x: 1.64, y0: -3.3, y1: 3.3, z0: 0.62, z1: 1.36, n: 7, pesados: 2, grueso: 0.1, fino: 0.04, ligero: M.sombra});
  for (const s of [-1, 1]) cajaP(g, M.pintura, 0.5, 1.1, 0.3, s * 1.3, -2.4, 1.42, 0, 0.12);
  const t = sub(g, 0, 0.2, 1.42);
  const base = sim([[0, 1.12], [0.55, 1.12], [1.2, 0.8], [1.28, 0.2], [1.28, -1.05], [1.12, -1.6], [0, -1.66]]);
  poner(t, loft('tp-alk-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.9, 0.92, -0.25)], [-0.02, 0.1, 0.72]), M.pintura);
  cunas(t, M.pintura, 'tp-alk-cuna', [[0.42, 1.08], [1.26, 0.78], [1.3, 0.98], [0.42, 1.72]], [[0.42, 1.08], [1.2, 0.78], [1.22, 0.86], [0.42, 1.32]],
    [0.06, 0.34, 0.7]);
  for (const s of [-1, 1]) {
    cajaP(t, M.pintura, 0.24, 1.1, 0.4, s * 1.4, -0.9, 0.18, 0, 0.12);
    lanzahumos(t, M, s * 1.32, 0.45, 0.5, 4, s * -0.2, s * -0.8, 0.45);
    marca(t, pais, numero('alk', pais), s, s * 1.525, -0.9, 0.38, 0.2);
  }
  cajaP(t, M.pintura, 1.9, 0.5, 0.42, 0, -1.85, 0.16, 0, 0.12);
  cesta(t, M, 2.2, 0.45, 0.3, 0, -2.3, 0.22, 31);
  const c = sub(t, 0, 1.1, 0.4);
  cajaP(c, M.pintura, 0.66, 0.5, 0.48, 0, 0.2, -0.24, 0, 0.1);
  canon(c, M, 'tp-alk', 5.65, 0.085, [2.4, 2.95], {manguito: 0.55});
  visor(t, M, 0.46, 0.5, 0.34, 0.55, 0.5, 0.7, 2);
  escotilla(t, M, -0.55, -0.4, 0.7, 0.34, 4);
  ametralladora(t, M, -0.55, -0.5, 0.84, 0.15);
  escotilla(t, M, 0.55, -0.55, 0.7, 0.28, 0);
  antena(t, M, -0.9, -1.35, 0.7, 2.0);
  antena(t, M, 0.9, -1.35, 0.7, 2.0);
  return normalizar(g, {torre: true});
};

/**
 * VT-4 / MBT-3000 (Norinco), carro de exportación: Tailandia, Pakistán y Nigeria. ≈ 10,1 m con cañón, 3,5 m de ancho,
 * 2,3 m de alto (Norinco/Army Recognition; cifras redondeadas). Glacis y faldones con losetas FY-4, torre de módulos
 * en cuña con losetas, ajetreo largo, panorámico del jefe, estación de armas con 12,7 mm, bancos de lanzagranadas en
 * los costados y cañón de 125 mm con funda y evacuador.
 */
const vt4 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren6(g, M, {y0: -2.3, paso: 0.9, estilo: 'radios'});
  cascoOccidental(g, M, 'tp-vt4', {yr: -3.65, yf: 3.62, zs: 1.02, cub: 1.45, yg: 2.0, ancho: 3.3, conductor: 0});
  const gl = glacis(g, 3.6, 1.12, 2.0, 1.45);
  losetas(sub(gl.s, 0, 0, 0), M, 6, 3, 0.4, gl.largo / 3 - 0.03, 0.1, 0.025, M.era);
  faldones(g, M, {x: 1.66, y0: -3.5, y1: 3.45, z0: 0.62, z1: 1.38, n: 7, pesados: 3, grueso: 0.15, pesado: M.era, fino: 0.05});
  const t = sub(g, 0, 0.15, 1.45);
  const base = sim([[0, 1.15], [0.5, 1.15], [1.42, 0.7], [1.5, -0.4], [1.48, -1.95], [1.32, -2.3], [0, -2.35]]);
  poner(t, loft('tp-vt4-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.93, 0.95, -0.6)], [-0.02, 0.1, 0.76]), M.pintura);
  cunas(t, M.era, 'tp-vt4-cuna', [[0.42, 1.05], [1.48, 0.62], [1.55, 0.88], [0.42, 2.25]], [[0.42, 1.05], [1.4, 0.62], [1.44, 0.74], [0.42, 1.5]],
    [0.05, 0.36, 0.76]);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 2; k++) modulo(t, M, 0.12, 0.62, 0.48, s * 1.56, -0.65 - k * 0.66, 0.16);
    lanzahumos(t, M, s * 1.58, -1.75, 0.6, 5, s * -0.3, s * -0.95, 0.5, 2, 0.04);
    marca(t, pais, numero('vt4', pais), s, s * 1.625, -0.98, 0.4, 0.18);
  }
  cesta(t, M, 2.4, 0.45, 0.3, 0, -2.55, 0.3, 41);
  const c = sub(t, 0, 1.15, 0.42);
  cajaP(c, M.pintura, 0.66, 0.55, 0.5, 0, 0.24, -0.25, 0, 0.1);
  canon(c, M, 'tp-vt4', 5.6, 0.085, [2.45, 3.0], {manguito: 0.6});
  visor(t, M, 0.5, 0.52, 0.36, 0.75, 0.5, 0.76, 2);
  panoramico(t, M, 0.62, -0.45, 0.76, 0.52, 0.17);
  escotilla(t, M, -0.6, -0.6, 0.78, 0.3, 2);
  rws(t, M, -0.6, -0.9, 0.82, 0.8);
  for (const s of [-1, 1]) radarPlano(t, M, s * 1.25, 0.65, 0.76, s * -0.6, 0.22, 0.16);
  antena(t, M, 1.1, -2.0, 0.76, 2.0);
  antena(t, M, -1.1, -2.0, 0.76, 2.0);
  return normalizar(g, {torre: true});
};

/**
 * Karrar (Ministerio de Defensa iraní, 2017), carro de la escuela del T-90MS sobre casco de T-72. ≈ 9,6 m con cañón,
 * ≈ 3,7 m de ancho, ≈ 2,3 m de alto (estimado por fotografías; no hay ficha oficial). Torre soldada con cuña de
 * reactivas delante y en las mejillas, gran ajetreo, panorámico del jefe, estación remota, lanzagranadas en el
 * frente, faldones con reactivas, rejilla en la popa y cañón de 125 mm con funda y evacuador.
 */
const karrar = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.4, ancho: 0.58, ruedas: Array.from({length: 6}, (_, i) => [-2.05 + i * 0.81, 0.46, 0.375] as Rueda3),
    motriz: [-3.05, 0.72, 0.31], tensora: [2.98, 0.6, 0.28], rodillos: [[-1.6, 0.98, 0.075], [-0.05, 1.0, 0.075], [1.5, 0.98, 0.075]],
    estilo: 'radios', paso: 0.155});
  cascoSovietico(g, M, 'tp-karrar', -3.48, 3.47, 1.4);
  const gl = glacis(g, 3.42, 0.95, 1.95, 1.4);
  losetas(sub(gl.s, 0, 0, 0), M, 5, 3, 0.4, gl.largo / 3 - 0.03, 0.12, 0.02, M.era);
  faldones(g, M, {x: 1.74, y0: -3.25, y1: 3.15, z0: 0.6, z1: 1.12, n: 8, pesados: 4, grueso: 0.16, pesado: M.era, ligero: M.sombra, fino: 0.03});
  for (const s of [-1, 1]) caja(g, M.rejilla, 0.04, 1.5, 0.42, s * 1.8, -2.55, 1.15);
  caja(g, M.rejilla, 2.6, 0.04, 0.5, 0, -3.62, 1.0);
  const t = sub(g, 0, 0.25, 1.4);
  const base = sim([[0, 1.15], [0.6, 1.15], [1.18, 0.88], [1.25, 0.2], [1.25, -0.95], [1.12, -1.32], [0, -1.36]]);
  poner(t, loft('tp-karrar-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.88, 0.9, -0.15)], [-0.02, 0.1, 0.66]), M.pintura);
  cunas(t, M.era, 'tp-karrar-cuna', [[0.34, 1.0], [1.26, 0.18], [1.36, 0.48], [0.34, 2.02]], [[0.34, 1.0], [1.18, 0.18], [1.24, 0.34], [0.34, 1.32]],
    [0.04, 0.32, 0.68]);
  cajaP(t, M.pintura, 2.1, 1.0, 0.52, 0, -1.75, 0.08, 0, 0.1);
  for (const s of [-1, 1]) caja(t, M.rejilla, 0.03, 1.1, 0.58, s * 1.1, -1.75, 0.05);
  const c = sub(t, 0, 1.05, 0.38);
  bota(c, M, 0.28, 0.13, 0.55);
  canon(c, M, 'tp-karrar', 4.95, 0.085, [2.35, 2.9], {manguito: 0.55});
  visor(t, M, 0.5, 0.55, 0.4, 0.58, 0.55, 0.66, 2);
  panoramico(t, M, 0.58, -0.3, 0.66, 0.52, 0.17);
  escotilla(t, M, -0.5, -0.3, 0.66, 0.34, 2);
  rws(t, M, -0.5, -0.5, 0.74, 0.85);
  for (const s of [-1, 1]) lanzahumos(t, M, s * 0.98, 0.4, 0.64, 6, s * -0.1, s * -0.9, 0.4);
  antena(t, M, -0.85, -1.1, 0.66, 2.0);
  for (const s of [-1, 1]) marca(t, pais, numero('karrar', pais), s, s * 1.26, -0.5, 0.28, 0.2);
  return normalizar(g, {torre: true});
};

/**
 * C1 Ariete (Iveco–Oto Melara). 9,67 m con cañón, casco 7,59 m, 3,60 m de ancho, 2,50 m de alto (Wikipedia, Esercito
 * Italiano). Siete ruedas de rodaje y cuatro rodillos, casco de glacis largo, torre larga y baja de costados casi
 * verticales con frente en cuña muy marcado, ajetreo hasta la popa, visor panorámico SCOPE del jefe, visor del
 * tirador, cañón de 120/44 con funda y evacuador y lanzagranadas en los costados.
 */
const ariete = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.45, ancho: 0.62, ruedas: Array.from({length: 7}, (_, i) => [-2.5 + i * 0.79, 0.44, 0.35] as Rueda3),
    motriz: [-3.4, 0.74, 0.33], tensora: [3.25, 0.62, 0.3], rodillos: [[-2.0, 0.95, 0.085], [-0.6, 0.97, 0.085], [0.8, 0.97, 0.085],
      [2.2, 0.95, 0.085]], paso: 0.165});
  cascoOccidental(g, M, 'tp-ariete', {yr: -3.8, yf: 3.8, zs: 1.1, cub: 1.5, yg: 2.5, ancho: 3.35, conductor: 0.55});
  faldones(g, M, {x: 1.68, y0: -3.65, y1: 3.7, z0: 0.6, z1: 1.46, n: 7, pesados: 2, grueso: 0.1, fino: 0.05});
  const t = sub(g, 0, 0.25, 1.5);
  const base = sim([[0, 1.32], [0.48, 1.32], [1.42, 1.0], [1.58, 0.45], [1.58, -2.25], [1.45, -2.78], [0, -2.82]]);
  poner(t, loft('tp-ariete-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.94, 0.94, -2.8, 0.05)], [-0.02, 0.1, 0.74]), M.pintura);
  for (const s of [-1, 1]) {
    cajaP(t, M.pintura, 0.2, 1.3, 0.42, s * 1.66, -1.7, 0.18, 0, 0.1);
    lanzahumos(t, M, s * 1.6, 0.25, 0.5, 4, s * -0.15, s * -0.7, 0.45);
    marca(t, pais, numero('ariete', pais), s, s * 1.765, -1.7, 0.38, 0.2);
  }
  cesta(t, M, 2.5, 0.4, 0.3, 0, -3.0, 0.3, 51);
  const c = sub(t, 0, 1.3, 0.42);
  cajaP(c, M.pintura, 0.8, 0.45, 0.52, 0, 0.18, -0.26, 0, 0.1);
  canon(c, M, 'tp-ariete', 5.35, 0.088, [2.3, 2.85], {manguito: 0.6});
  visor(t, M, 0.48, 0.5, 0.34, 0.75, 0.55, 0.72, 2);
  panoramico(t, M, 0.7, -0.6, 0.72, 0.55, 0.17);
  escotilla(t, M, 0.65, -1.15, 0.74, 0.32, 0);
  escotilla(t, M, -0.65, -0.95, 0.74, 0.3, 2);
  ametralladora(t, M, -0.65, -1.05, 0.82, 0.1);
  antena(t, M, 1.15, -2.3, 0.74, 2.0);
  antena(t, M, -1.15, -2.3, 0.74, 2.0);
  return normalizar(g, {torre: true});
};

/**
 * ZTZ-15 / Type 15 (Norinco), carro ligero de montaña; exportado como VT-5. ≈ 9,2 m con cañón, ≈ 3,3 m de ancho,
 * ≈ 2,5 m de alto (estimado; 33–36 t). Seis ruedas de rodaje pequeñas con suspensión hidroneumática, torre de caja
 * con módulos atornillados, ajetreo con cesta, bancos de lanzagranadas, panorámico del jefe, estación remota y cañón
 * de 105 mm con funda y evacuador.
 */
const ztz15 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.3, ancho: 0.5, ruedas: Array.from({length: 6}, (_, i) => [-2.15 + i * 0.83, 0.42, 0.33] as Rueda3),
    motriz: [-3.05, 0.7, 0.29], tensora: [2.92, 0.6, 0.27], rodillos: [[-1.7, 0.92, 0.07], [-0.1, 0.94, 0.07], [1.5, 0.92, 0.07]], paso: 0.15});
  cascoOccidental(g, M, 'tp-ztz15', {yr: -3.3, yf: 3.3, zs: 1.02, cub: 1.4, yg: 2.1, ancho: 3.05, conductor: -0.5});
  faldones(g, M, {x: 1.53, y0: -3.2, y1: 3.2, z0: 0.6, z1: 1.32, n: 6, pesados: 2, grueso: 0.1, fino: 0.04});
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) cajaP(g, M.pintura, 0.36, 0.7, 0.26, s * 1.32, -2.5 + k * 0.8, 1.4, 0, 0.12);
  const t = sub(g, 0, 0.2, 1.4);
  const base = sim([[0, 1.15], [0.48, 1.15], [1.25, 0.88], [1.35, 0.4], [1.35, -1.5], [1.24, -1.9], [0, -1.95]]);
  poner(t, loft('tp-ztz15-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.93, 0.93, -1.95, 0.03)], [-0.02, 0.1, 0.74]), M.pintura);
  for (const s of [-1, 1]) {
    modulo(t, M, 0.12, 0.75, 0.5, s * 1.41, 0.3, 0.14);
    modulo(t, M, 0.12, 0.75, 0.5, s * 1.41, -0.5, 0.14);
    lanzahumos(t, M, s * 1.42, -1.35, 0.55, 4, s * -0.35, s * -1.0, 0.5, 2, 0.04);
    marca(t, pais, numero('ztz15', pais), s, s * 1.475, -0.1, 0.36, 0.18);
  }
  cesta(t, M, 2.2, 0.45, 0.3, 0, -2.15, 0.3, 61);
  const c = sub(t, 0, 1.1, 0.42);
  cajaP(c, M.pintura, 0.6, 0.45, 0.46, 0, 0.18, -0.23, 0, 0.1);
  canon(c, M, 'tp-ztz15', 5.0, 0.075, [2.1, 2.6], {manguito: 0.5});
  visor(t, M, 0.44, 0.48, 0.34, 0.65, 0.45, 0.72, 2);
  panoramico(t, M, 0.62, -0.5, 0.72, 0.5, 0.16);
  escotilla(t, M, -0.55, -0.6, 0.74, 0.3, 2);
  rws(t, M, -0.55, -0.9, 0.78, 0.75);
  for (const s of [-1, 1]) radarPlano(t, M, s * 1.1, 0.75, 0.72, s * -0.6, 0.2, 0.14);
  antena(t, M, 1.0, -1.6, 0.74, 2.0);
  return normalizar(g, {torre: true});
};

/**
 * Kaplan MT / Harimau (FNSS + PT Pindad), carro medio turco-indonesio. ≈ 9,2 m con cañón, ≈ 3,2 m de ancho, ≈ 2,7 m
 * de alto (estimado; casco ≈ 7 m, 32–35 t). Motor delante a la derecha (rueda motriz delante), seis ruedas de rodaje,
 * torre Cockerill 3105 con ajetreo y costados inclinados, cañón de 105 mm con funda, evacuador y freno de boca,
 * visores del jefe y del tirador y lanzagranadas.
 */
const kaplanMT = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren6(g, M, {x: 1.32, y0: -2.25, paso: 0.86, r: 0.33, ancho: 0.52, delante: true});
  poner(g, perfil('tp-kmt-inf', [[-3.4, 0.62], [-3.25, 0.46], [2.6, 0.46], [3.45, 1.0], [3.45, 1.1], [-3.4, 1.1]], 2.1, 0.04, 1.2), M.pintura);
  poner(g, perfil('tp-kmt-sup', [[-3.45, 1.04], [3.2, 1.04], [3.48, 1.12], [3.48, 1.28], [2.0, 1.66], [-3.3, 1.7], [-3.45, 1.58]], 3.05, 0.05, 1.2),
    M.pintura);
  faldones(g, M, {x: 1.55, y0: -3.35, y1: 3.35, z0: 0.6, z1: 1.45, n: 6, pesados: 6, grueso: 0.1});
  caja(g, M.rejilla, 0.9, 0.9, 0.02, 0.75, 1.75, 1.63);
  escotilla(g, M, -0.75, 2.2, 1.6, 0.28, 3);
  caja(g, M.liso, 1.3, 0.05, 1.0, 0, -3.47, 0.6);
  faros(g, M, 1.2, 3.4, 1.2);
  pilotos(g, M, 1.35, -3.48, 1.5);
  guardabarros(g, M, 1.32, 3.35, 1.12, 0.55, 0.4, 0.4);
  const t = sub(g, 0, -0.75, 1.7);
  const base = sim([[0, 1.05], [0.45, 1.05], [1.12, 0.72], [1.2, 0.3], [1.2, -1.45], [1.05, -1.9], [0, -1.95]]);
  poner(t, loft('tp-kmt-torre', [encoger(base, 0.97, 0.97), base, encoger(base, 0.84, 0.9, -1.95)], [-0.02, 0.1, 0.72]), M.pintura);
  for (const s of [-1, 1]) {
    cajaP(t, M.pintura, 0.18, 1.0, 0.36, s * 1.25, -1.0, 0.18, 0, 0.1);
    lanzahumos(t, M, s * 1.18, 0.35, 0.5, 4, s * -0.2, s * -0.8, 0.45);
    marca(g, pais, numero('kmt', pais), s, s * 1.61, 0.2, 1.05, 0.2);
  }
  cesta(t, M, 2.0, 0.4, 0.28, 0, -2.15, 0.28, 71);
  const c = sub(t, 0, 1.0, 0.4);
  cajaP(c, M.pintura, 0.6, 0.45, 0.46, 0, 0.18, -0.23, 0, 0.1);
  canon(c, M, 'tp-kmt', 5.3, 0.07, [2.2, 2.7], {manguito: 0.5, freno: true});
  panoramico(t, M, 0.55, -0.6, 0.72, 0.5, 0.16);
  visor(t, M, 0.4, 0.42, 0.3, -0.6, 0.3, 0.7, 1);
  escotilla(t, M, -0.55, -0.7, 0.72, 0.3, 0);
  rws(t, M, -0.55, -1.15, 0.72, 0.7);
  antena(t, M, 0.95, -1.6, 0.72, 2.0);
  return normalizar(g, {torre: true});
};

/** Casco y tren de la familia ASCOD (Pizarro, Ulan, M10 Booker): siete ruedas, motor delante a la derecha. */
const cascoASCOD = (g: THREE.Object3D, M: Mats, clave: string, o: {yr: number; yf: number; cub: number; ancho: number}) => {
  const {yr, yf, cub} = o;
  const n = 7;
  const p = (yf - yr - 1.6) / (n - 1);
  tren(g, M, {x: 1.3, ancho: 0.5, ruedas: Array.from({length: n}, (_, i) => [yr + 0.85 + i * p, 0.4, 0.31] as Rueda3),
    motriz: [yf - 0.35, 0.74, 0.28], tensora: [yr + 0.2, 0.62, 0.27], rodillos: [[yr + 1.4, 0.88, 0.07], [(yr + yf) / 2, 0.9, 0.07],
      [yf - 1.4, 0.88, 0.07]], paso: 0.15});
  poner(g, perfil(`tp-${clave}-inf`, [[yr + 0.05, 0.6], [yr + 0.2, 0.45], [yf - 0.65, 0.45], [yf + 0.05, 0.98], [yf + 0.05, 1.06], [yr + 0.05, 1.06]],
    2.1, 0.04, 1.2), M.pintura);
  poner(g, perfil(`tp-${clave}-sup`, [[yr, 1.0], [yf - 0.15, 1.0], [yf + 0.08, 1.1], [yf + 0.08, 1.22], [yf - 1.3, cub], [yr + 0.12, cub],
    [yr, cub - 0.12]], o.ancho, 0.05, 1.2), M.pintura);
  faldones(g, M, {x: o.ancho / 2 - 0.02, y0: yr + 0.1, y1: yf - 0.05, z0: 0.58, z1: cub - 0.08, n: 6, pesados: 6, grueso: 0.08});
  caja(g, M.rejilla, 0.85, 0.8, 0.02, 0.7, yf - 1.6, cub);
  escotilla(g, M, -0.7, yf - 1.55, cub - 0.04, 0.28, 3);
  caja(g, M.liso, 1.15, 0.05, 1.05, 0.25, yr - 0.03, 0.6);
  faros(g, M, o.ancho / 2 - 0.3, yf + 0.05, 1.18);
  pilotos(g, M, o.ancho / 2 - 0.2, yr - 0.02, cub - 0.2);
  guardabarros(g, M, 1.3, yf - 0.05, 1.12, 0.52, 0.4, 0.4);
  for (const s of [-1, 1]) cable(g, M, s * (o.ancho / 2 - 0.15), yr + 0.6, yr + 2.6, cub + 0.02);
};

/**
 * Pizarro (Santa Bárbara Sistemas / GDELS), familia ASCOD. 6,83 m, 3,15 m de ancho, 2,65 m de alto (Ejército de
 * Tierra / GDELS). Torre biplaza con cañón Mauser MK30-2 de 30 mm y coaxial, visor del tirador, panorámico del jefe,
 * lanzagranadas, puerta trasera y módulos de blindaje atornillados en los costados.
 */
const pizarro = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  cascoASCOD(g, M, 'pizarro', {yr: -3.4, yf: 3.35, cub: 1.82, ancho: 3.1});
  torreVCI(g, M, 'pizarro', {y: -0.4, z: 1.82, yf: 1.0, yr: -1.2, w: 1.02, h: 0.68, largo: 3.0, r: 0.036, humos: 4});
  antena(g, M, 1.25, -3.0, 1.82, 2.0);
  for (const s of [-1, 1]) marca(g, pais, numero('pizarro', pais), s, s * 1.6, -2.0, 1.25, 0.2);
  return normalizar(g, {torre: true});
};

/**
 * M10 Booker (General Dynamics), carro de apoyo de infantería sobre casco derivado del ASCOD. ≈ 9,4 m con cañón,
 * ≈ 3,4 m de ancho, ≈ 2,9 m de alto (estimado; 38–42 t). El Ejército de EE. UU. canceló el programa en 2025 tras las
 * primeras entregas. Torre grande con ajetreo, cañón M35 de 105 mm con funda y evacuador, estación remota y visores.
 */
const booker = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  cascoASCOD(g, M, 'booker', {yr: -3.55, yf: 3.5, cub: 1.85, ancho: 3.3});
  const t = sub(g, 0, -0.65, 1.85);
  const base = sim([[0, 1.25], [0.5, 1.25], [1.32, 0.88], [1.45, 0.25], [1.45, -1.4], [1.3, -1.92], [0, -1.97]]);
  poner(t, loft('tp-booker-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.86, 0.9, -1.97)], [-0.02, 0.1, 0.78]), M.pintura);
  for (const s of [-1, 1]) {
    modulo(t, M, 0.1, 0.9, 0.5, s * 1.5, -0.6, 0.15);
    lanzahumos(t, M, s * 1.38, 0.4, 0.55, 4, s * -0.2, s * -0.8, 0.45);
    marca(t, pais, numero('m10', pais), s, s * 1.556, -0.6, 0.4, 0.18);
  }
  cesta(t, M, 2.3, 0.4, 0.3, 0, -2.2, 0.3, 81);
  const c = sub(t, 0, 1.2, 0.42);
  cajaP(c, M.pintura, 0.58, 0.45, 0.46, 0, 0.18, -0.23, 0, 0.1);
  canon(c, M, 'tp-m35', 5.0, 0.072, [2.0, 2.5], {manguito: 0.5});
  visor(t, M, 0.42, 0.45, 0.32, 0.65, 0.45, 0.76, 2);
  panoramico(t, M, 0.6, -0.65, 0.76, 0.5, 0.16);
  escotilla(t, M, -0.6, -0.75, 0.78, 0.3, 0);
  rws(t, M, -0.6, -1.2, 0.78, 0.75);
  antena(t, M, 1.1, -1.75, 0.78, 2.0);
  return normalizar(g, {torre: true});
};

// ── Vehículos de combate de infantería y transportes de cadenas ─────────────────

/**
 * CV90 (BAE Systems Hägglunds), versión CV9040 sueca. 6,55 m, 3,1 m de ancho, 2,7 m de alto (BAE/FMV). Motor delante
 * (rueda motriz delante), siete ruedas de rodaje sin rodillos de retorno, casco de glacis muy inclinado, puerta
 * trasera grande, torre biplaza con el Bofors L/70 de 40 mm (tubo grueso con camisa perforada), panorámico del jefe y
 * lanzagranadas. Pintura de astillas de las Fuerzas Armadas suecas.
 */
const cv90 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.3, ancho: 0.53, ruedas: Array.from({length: 7}, (_, i) => [-2.3 + i * 0.72, 0.4, 0.3] as Rueda3),
    motriz: [2.72, 0.76, 0.27], tensora: [-2.95, 0.62, 0.27], paso: 0.15});
  poner(g, perfil('tp-cv90-inf', [[-3.15, 0.62], [-3.0, 0.46], [2.35, 0.46], [3.25, 1.0], [3.25, 1.08], [-3.15, 1.08]], 2.1, 0.04, 1.2), M.pintura);
  poner(g, perfil('tp-cv90-sup', [[-3.2, 1.02], [3.02, 1.02], [3.27, 1.12], [3.27, 1.24], [1.65, 1.76], [-3.05, 1.8], [-3.2, 1.68]], 3.05, 0.05, 1.2),
    M.pintura);
  faldones(g, M, {x: 1.53, y0: -3.1, y1: 3.1, z0: 0.6, z1: 1.38, n: 6, pesados: 6, grueso: 0.07});
  caja(g, M.rejilla, 0.8, 0.85, 0.02, 0.7, 2.1, 1.67);
  escotilla(g, M, -0.7, 2.2, 1.6, 0.27, 3);
  caja(g, M.liso, 1.25, 0.05, 1.1, 0, -3.27, 0.6);
  for (const s of [-1, 1]) trampilla(g, M, 0.6, 0.95, s * 0.45, -2.45, 1.8);
  faros(g, M, 1.1, 3.22, 1.2);
  pilotos(g, M, 1.35, -3.24, 1.55);
  guardabarros(g, M, 1.3, 3.15, 1.12, 0.52, 0.4, 0.4);
  const t = torreVCI(g, M, 'cv9040', {y: -0.55, z: 1.8, yf: 1.05, yr: -1.35, w: 1.12, h: 0.72, cuna: 0.35, largo: 3.0, r: 0.05, humos: 4});
  // Camisa perforada del Bofors (más gruesa que el tubo) y cargadores a los lados del manto.
  const cam = sub(t, 0, 0.95, 0.32);
  poner(cam, tuboY('tp-cv-camisa', [[0.5, 0.1], [1.7, 0.1], [1.72, 0.07]], 14), M.pavon);
  for (const s of [-1, 1]) cajaP(t, M.pintura, 0.18, 0.9, 0.3, s * 1.18, -0.6, 0.2, 0, 0.1);
  for (const s of [-1, 1]) marca(g, pais, numero('cv90', pais), s, s * 1.57, -1.9, 1.15, 0.2);
  return normalizar(g, {torre: true});
};

/**
 * AS21 Redback (Hanwha Aerospace), elegido por Australia (129 unidades). ≈ 7,4 m, ≈ 3,6 m de ancho, ≈ 3,3 m de alto
 * (estimado; 42 t). Orugas de banda de goma, motor delante, casco alto con módulos de blindaje en los costados, torre
 * T2000 con cañón Mk44 de 30 mm, lanzador doble de Spike en el costado izquierdo y radares Iron Fist en las esquinas.
 */
const redback = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.38, ancho: 0.55, ruedas: Array.from({length: 6}, (_, i) => [-2.3 + i * 0.88, 0.43, 0.34] as Rueda3),
    motriz: [2.95, 0.8, 0.3], tensora: [-3.1, 0.66, 0.29], rodillos: [[-1.7, 0.98, 0.07], [0.1, 1.0, 0.07], [1.9, 0.98, 0.07]], paso: 0.11,
    grosor: 0.07});
  poner(g, perfil('tp-rb-inf', [[-3.45, 0.66], [-3.3, 0.5], [2.55, 0.5], [3.55, 1.05], [3.55, 1.15], [-3.45, 1.15]], 2.2, 0.04, 1.2), M.pintura);
  poner(g, perfil('tp-rb-sup', [[-3.5, 1.1], [3.3, 1.1], [3.58, 1.2], [3.58, 1.38], [1.85, 1.98], [-3.35, 2.02], [-3.5, 1.9]], 3.2, 0.05, 1.3),
    M.pintura);
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) modulo(g, M, 0.1, 1.08, 0.85, s * 1.67, 2.75 - k * 1.12, 0.62);
  caja(g, M.rejilla, 0.85, 0.9, 0.02, 0.75, 2.35, 1.83);
  escotilla(g, M, -0.75, 2.35, 1.8, 0.27, 3);
  caja(g, M.liso, 1.3, 0.05, 1.2, 0, -3.52, 0.62);
  faros(g, M, 1.2, 3.5, 1.28);
  pilotos(g, M, 1.4, -3.52, 1.75);
  const t = torreVCI(g, M, 'redback', {y: -0.6, z: 2.02, yf: 1.15, yr: -1.55, w: 1.25, h: 0.75, cuna: 0.45, largo: 3.1, r: 0.036, humos: 4,
    caida: 0.84});
  // Spike: caja de dos misiles en el costado izquierdo; Iron Fist en las esquinas del techo.
  const sp = sub(t, -1.45, -0.6, 0.25);
  cajaP(sp, M.pintura, 0.36, 1.4, 0.4, 0, 0, 0, 0, 0.1);
  for (const dz of [0.1, 0.3]) poner(sp, cilY(0.06, 0.02, 12), M.negro, 0, 0.71, dz);
  for (const s of [-1, 1]) {
    radarPlano(t, M, s * 1.05, 0.75, 0.75, s * -0.7, 0.25, 0.2);
    radarPlano(t, M, s * 1.1, -1.25, 0.75, s * -2.3, 0.25, 0.2);
    marca(g, pais, numero('redback', pais), s, s * 1.725, -2.0, 1.25, 0.2);
  }
  antena(g, M, 1.3, -3.1, 2.02, 2.0);
  return normalizar(g, {torre: true});
};

/**
 * ZBD-04A (Norinco), vehículo de combate de infantería del EPL. ≈ 7,2 m, ≈ 3,2 m de ancho, ≈ 2,5 m de alto (estimado;
 * ≈ 24 t). Casco anfibio con glacis largo y tabla rompeolas, motor delante, módulos de blindaje en los costados,
 * puerta trasera y torre de linaje BMP-3 con el cañón-lanzador de 100 mm y el cañón de 30 mm coaxial.
 */
const zbd04 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.3, ancho: 0.42, ruedas: Array.from({length: 6}, (_, i) => [-2.25 + i * 0.86, 0.42, 0.32] as Rueda3),
    motriz: [2.95, 0.78, 0.27], tensora: [-3.05, 0.68, 0.26], rodillos: [[-1.6, 0.95, 0.07], [0.0, 0.97, 0.07], [1.6, 0.95, 0.07]],
    estilo: 'radios', paso: 0.14});
  poner(g, perfil('tp-zbd-inf', [[-3.55, 0.68], [-3.35, 0.48], [2.6, 0.48], [3.6, 1.02], [3.6, 1.1], [-3.55, 1.1]], 2.2, 0.04, 1.2), M.pintura);
  poner(g, perfil('tp-zbd-sup', [[-3.6, 1.05], [3.48, 1.05], [3.62, 1.1], [1.3, 1.7], [-3.45, 1.74], [-3.6, 1.55]], 3.1, 0.05, 1.2), M.pintura);
  const gl = glacis(g, 3.58, 1.1, 1.3, 1.7);
  cajaP(gl.s, M.pintura, 2.7, 0.85, 0.06, 0, 0.35, 0.02, 0, 0.2);
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) modulo(g, M, 0.08, 1.2, 0.5, s * 1.6, 2.5 - k * 1.25, 0.66);
  caja(g, M.rejilla, 0.8, 0.9, 0.02, 0.7, 0.9, 1.68);
  for (const s of [-1, 1]) caja(g, M.liso, 0.7, 0.05, 0.7, s * 0.45, -3.62, 0.8);
  for (const s of [-1, 1]) trampilla(g, M, 0.6, 1.0, s * 0.5, -2.7, 1.74);
  faros(g, M, 1.0, 3.45, 1.15);
  pilotos(g, M, 1.4, -3.6, 1.45);
  const t = sub(g, 0, -0.35, 1.72);
  const base = sim([[0, 0.98], [0.5, 0.98], [1.02, 0.55], [1.08, -0.62], [0.9, -0.98], [0, -1.02]]);
  poner(t, loft('tp-zbd-torre', [encoger(base, 0.97, 0.97), base, encoger(base, 0.8, 0.82, -0.1)], [-0.02, 0.08, 0.55]), M.pintura);
  const c = sub(t, 0, 0.88, 0.28);
  cajaP(c, M.pintura, 0.72, 0.4, 0.38, 0.05, 0.1, -0.19, 0, 0.12);
  poner(c, tuboY('tp-zbd100', [[0, 0.1], [0.3, 0.1], [0.32, 0.075], [1.1, 0.075], [1.12, 0.1], [1.5, 0.1], [1.52, 0.072], [3.0, 0.068],
    [3.02, 0.08], [3.12, 0.08], [3.13, 0.05]], 14), M.liso);
  autocanon(c, M, 'zbd30', 2.75, 0.026, true).position.x = 0.26;
  visor(t, M, 0.36, 0.4, 0.3, -0.5, 0.35, 0.55, 1);
  panoramico(t, M, 0.5, -0.4, 0.55, 0.42, 0.14);
  for (const s of [-1, 1]) lanzahumos(t, M, s * 0.88, 0.45, 0.32, 4, s * -0.2, s * -0.7, 0.45);
  antena(t, M, -0.6, -0.7, 0.55, 2.0);
  for (const s of [-1, 1]) marca(g, pais, numero('zbd04', pais), s, s * 1.645, 0.0, 0.95, 0.2);
  return normalizar(g, {torre: true});
};

/**
 * AMPV M1283 (BAE Systems), sustituto del M113 sobre componentes del Bradley, versión de propósito general.
 * ≈ 6,9 m, ≈ 3,6 m de ancho, ≈ 2,9 m de alto (estimado; 36 t). Sin torre: casco alto de techo plano, motor delante
 * a la derecha, losetas en los costados, rampa trasera y estación remota con ametralladora de 12,7 mm.
 */
const ampv = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.35, ancho: 0.53, ruedas: Array.from({length: 6}, (_, i) => [-2.2 + i * 0.84, 0.4, 0.305] as Rueda3),
    motriz: [2.82, 0.74, 0.28], tensora: [-2.95, 0.64, 0.27], rodillos: [[-1.6, 0.92, 0.07], [0.0, 0.94, 0.07], [1.6, 0.92, 0.07]], paso: 0.15});
  poner(g, perfil('tp-ampv-inf', [[-3.25, 0.62], [-3.1, 0.48], [2.6, 0.48], [3.3, 1.0], [3.3, 1.1], [-3.25, 1.1]], 2.15, 0.04, 1.2), M.pintura);
  poner(g, perfil('tp-ampv-sup', [[-3.3, 1.02], [3.0, 1.02], [3.32, 1.12], [3.32, 1.35], [2.05, 2.15], [-3.2, 2.2], [-3.3, 2.08]], 3.05, 0.05, 1.3),
    M.pintura);
  for (const s of [-1, 1]) {
    cajaP(g, M.pintura, 0.06, 6.0, 0.5, s * 1.56, -0.15, 0.58, 1.2, 0.08);
    losetas(sub(g, s * 1.56, -0.4, 1.62, 0, s * Math.PI / 2, 0), M, 2, 8, 0.42, 0.62, 0.1, 0.03, M.era);
  }
  caja(g, M.rejilla, 0.8, 0.9, 0.02, 0.8, 1.7, 2.18);
  escotilla(g, M, -0.75, 1.9, 2.18, 0.28, 3);
  escotilla(g, M, 0.4, -0.6, 2.2, 0.36, 4);
  rws(g, M, 0.4, -0.85, 2.32, 1.0);
  trampilla(g, M, 1.2, 1.0, -0.3, -2.4, 2.2);
  caja(g, M.liso, 1.8, 0.1, 1.5, 0, -3.36, 0.6);
  faros(g, M, 1.2, 3.28, 1.2);
  pilotos(g, M, 1.3, -3.38, 1.9);
  guardabarros(g, M, 1.35, 3.2, 1.1, 0.55, 0.4, 0.4);
  antena(g, M, 1.25, -2.9, 2.2, 2.0);
  antena(g, M, -1.25, -2.9, 2.2, 2.0);
  for (const s of [-1, 1]) marca(g, pais, numero('ampv', pais), s, s * 1.53, -2.6, 2.05, 0.18);
  return normalizar(g);
};

/**
 * Namer (Merkava Tank Office), transporte pesado sobre el casco del Merkava IV. 7,45 m, 3,75 m de ancho, ≈ 2,7 m de
 * alto (IDF; alto con la estación de armas, estimado). Rueda motriz delante, faldones pesados, casco alto con glacis
 * largo, rampa trasera, estación Samson con ametralladora y radares Trophy en las esquinas delanteras.
 */
const namer = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.45, ancho: 0.64, ruedas: Array.from({length: 6}, (_, i) => [-2.45 + i * 0.9, 0.47, 0.38] as Rueda3),
    motriz: [3.15, 0.78, 0.34], tensora: [-3.25, 0.66, 0.31], rodillos: [[-1.9, 1.03, 0.085], [0.1, 1.05, 0.085], [2.0, 1.03, 0.085]], paso: 0.17});
  poner(g, perfil('tp-namer-inf', [[-3.65, 0.66], [-3.5, 0.5], [3.05, 0.5], [3.72, 1.04], [3.72, 1.15], [-3.65, 1.15]], 2.25, 0.04, 1.3), M.pintura);
  poner(g, perfil('tp-namer-sup', [[-3.72, 1.12], [3.45, 1.12], [3.74, 1.06], [3.74, 1.2], [1.1, 2.12], [-3.5, 2.16], [-3.72, 2.02]], 3.4, 0.05, 1.3),
    M.pintura);
  faldones(g, M, {x: 1.72, y0: -3.65, y1: 3.65, z0: 0.62, z1: 1.6, n: 6, pesados: 6, grueso: 0.16});
  for (const s of [-1, 1]) cajaP(g, M.pintura, 0.12, 4.2, 0.5, s * 1.72, -1.4, 1.6, 0, 0.08);
  rejillasMotor(g, M, 1.6, 2.9, 1.55, 1.6, 1);
  caja(g, M.liso, 1.5, 0.06, 1.35, 0, -3.78, 0.65);
  escotilla(g, M, -0.6, 1.2, 1.95, 0.3, 3);
  escotilla(g, M, 0.45, -0.3, 2.16, 0.36, 4);
  rws(g, M, 0.45, -0.55, 2.26, 1.0);
  trampilla(g, M, 1.0, 1.0, -0.6, -2.3, 2.16);
  for (const s of [-1, 1]) {
    radarPlano(g, M, s * 1.45, 0.6, 2.0, s * -0.5, 0.36, 0.28);
    lanzahumos(g, M, s * 1.3, 1.4, 1.9, 4, s * -0.2, s * -0.8, 0.5);
    marca(g, pais, numero('namer', pais), s, s * 1.83, -1.4, 1.85, 0.2);
  }
  faros(g, M, 1.4, 3.7, 1.2);
  pilotos(g, M, 1.5, -3.78, 1.75);
  antena(g, M, 1.3, -3.2, 2.16, 2.0);
  antena(g, M, -1.3, -3.2, 2.16, 2.0);
  return normalizar(g);
};

/**
 * ACV-15 (FNSS), vehículo de infantería de la familia AIFV/M113 del Ejército turco. 5,26 m, 2,82 m de ancho,
 * 2,62 m de alto (FNSS). Casco de aluminio de caja con frontal inclinado, cinco ruedas de rodaje, rueda motriz
 * delante, rampa trasera, troneras en los costados y torre monoplaza con escudo y cañón de 25 mm.
 */
const acv15 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.15, ancho: 0.38, ruedas: Array.from({length: 5}, (_, i) => [-1.85 + i * 0.86, 0.4, 0.31] as Rueda3),
    motriz: [2.2, 0.74, 0.25], tensora: [-2.3, 0.6, 0.25], paso: 0.14});
  poner(g, perfil('tp-acv15', [[-2.6, 0.5], [-2.5, 0.42], [1.95, 0.42], [2.6, 1.05], [2.6, 1.15], [1.85, 1.85], [-2.55, 1.88], [-2.62, 1.75]],
    2.68, 0.05, 1.2), M.pintura);
  for (const s of [-1, 1]) {
    caja(g, M.sombra, 0.04, 4.6, 0.32, s * 1.38, -0.15, 0.62);
    for (const y of [-0.4, -1.3]) poner(g, cilX(0.05, 0.06, 10), M.negro, s * 1.35, y, 1.3);
    periscopios(g, M, s * 1.3, [-0.4, -1.3], 1.85);
  }
  caja(g, M.rejilla, 0.7, 0.6, 0.02, 0.7, 1.4, 1.86);
  escotilla(g, M, -0.6, 1.3, 1.86, 0.26, 3);
  caja(g, M.liso, 1.4, 0.06, 1.2, 0, -2.66, 0.5);
  trampilla(g, M, 1.0, 0.9, 0, -1.9, 1.88);
  faros(g, M, 0.9, 2.45, 1.15);
  pilotos(g, M, 1.1, -2.64, 1.6);
  // Torre monoplaza con escudo frontal.
  const t = sub(g, 0.2, -0.1, 1.88);
  poner(t, cilZ(0.62, 0.58, 0.22, 20), M.pintura);
  const base = sim([[0, 0.55], [0.35, 0.55], [0.55, 0.3], [0.55, -0.45], [0.4, -0.6], [0, -0.62]]);
  poner(t, loft('tp-acv15-torre', [base, encoger(base, 0.85, 0.85, -0.6)], [0.22, 0.62]), M.pintura);
  const c = sub(t, 0, 0.55, 0.42);
  cajaP(c, M.pintura, 0.6, 0.12, 0.42, 0, 0.0, -0.21, 0, 0.1);
  autocanon(c, M, 'acv15', 2.4, 0.03, true);
  poner(c, cilY(0.014, 0.5, 6), M.pavon, -0.18, 0.25, 0);
  for (const s of [-1, 1]) lanzahumos(t, M, s * 0.55, 0.3, 0.42, 3, s * -0.2, s * -0.7, 0.45);
  antena(g, M, 1.1, -2.3, 1.88, 1.9);
  for (const s of [-1, 1]) marca(g, pais, numero('acv15', pais), s, s * 1.35, 0.55, 1.45, 0.18);
  return normalizar(g, {torre: true});
};

// ── Armas sobre casco de T-72 ───────────────────────────────────────────────────

/** Tren y casco del T-72 (BMPT, TOS-1A): seis ruedas de 750 mm con nervios, tres rodillos, guardabarros-repisa. */
const baseT72 = (g: THREE.Object3D, M: Mats, clave: string) => {
  tren(g, M, {x: 1.4, ancho: 0.58, ruedas: Array.from({length: 6}, (_, i) => [-2.05 + i * 0.81, 0.46, 0.375] as Rueda3),
    motriz: [-3.0, 0.72, 0.31], tensora: [2.95, 0.6, 0.28], rodillos: [[-1.6, 0.98, 0.075], [-0.05, 1.0, 0.075], [1.5, 0.98, 0.075]],
    estilo: 'radios', paso: 0.155});
  cascoSovietico(g, M, clave, -3.43, 3.45, 1.38);
  const gl = glacis(g, 3.4, 0.95, 1.95, 1.38);
  cajaP(gl.s, M.era, 2.05, gl.largo * 0.92, 0.13, 0, 0, 0, 0, 0.05);
};

/**
 * BMPT «Terminator» (Uralvagonzavod), vehículo de apoyo a carros sobre casco de T-72. ≈ 7,2 m, 3,46 m de ancho,
 * 3,37 m de alto (UVZ; largo estimado con los cañones). Módulo de combate bajo y no tripulado con dos cañones 2A42 de
 * 30 mm sobre la cuna, dos lanzadores blindados de Ataka a los costados, reactivas en el frente y faldones con
 * reactivas. Rusia, Argelia y Kazajistán.
 */
const bmpt = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  baseT72(g, M, 'tp-bmpt');
  faldones(g, M, {x: 1.74, y0: -3.25, y1: 3.15, z0: 0.62, z1: 1.12, n: 8, pesados: 8, grueso: 0.14, pesado: M.era});
  const t = sub(g, 0, 0.2, 1.38);
  const base = sim([[0, 1.15], [0.6, 1.15], [1.18, 0.75], [1.25, -0.9], [1.1, -1.3], [0, -1.35]]);
  poner(t, loft('tp-bmpt-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.88, 0.85, -0.1)], [-0.02, 0.1, 0.56]), M.pintura);
  cunas(t, M.era, 'tp-bmpt-cuna', [[0.3, 1.0], [1.2, 0.5], [1.28, 0.75], [0.3, 1.5]], [[0.3, 1.0], [1.12, 0.5], [1.15, 0.6], [0.3, 1.2]],
    [0.04, 0.25, 0.56]);
  // Cuna elevada con los dos 2A42 y la coaxial.
  const c = sub(t, 0, 0.25, 0.56);
  cajaP(c, M.pintura, 0.9, 1.2, 0.42, 0, 0, 0, 0, 0.12);
  for (const s of [-1, 1]) {
    const k = sub(c, s * 0.2, 0.6, 0.24);
    autocanon(k, M, 'bmpt2a42', 2.6, 0.03, true);
  }
  // Lanzadores Ataka: cajas blindadas de dos misiles a cada costado.
  for (const s of [-1, 1]) {
    const a = sub(t, s * 1.32, -0.2, 0.25);
    cajaP(a, M.pintura, 0.36, 2.2, 0.5, 0, 0, 0, 0, 0.08);
    for (const dz of [0.14, 0.36]) poner(a, cilY(0.075, 0.02, 12), M.negro, 0, 1.11, dz);
    marca(t, pais, numero('bmpt', pais), s, s * 1.505, -0.6, 0.48, 0.18);
  }
  visor(t, M, 0.42, 0.45, 0.36, 0.55, -0.55, 0.56, 2);
  panoramico(t, M, -0.55, -0.65, 0.56, 0.6, 0.17);
  cajaP(t, M.pintura, 2.0, 0.5, 0.4, 0, -1.55, 0.08, 0, 0.12);
  antena(t, M, -0.8, -1.1, 0.56, 2.0);
  return normalizar(g, {torre: true});
};

/**
 * TOS-1A «Solntsepyok» (Omsktransmash), lanzacohetes termobáricos sobre casco de T-72. ≈ 9,5 m, 3,6 m de ancho,
 * ≈ 2,6 m de alto (cifras habituales de exportación; alto estimado). Haz de 24 tubos de 220 mm (4 × 6) en una caja
 * blindada sobre la torre giratoria, pala de autoatrincheramiento y reactivas en el glacis. Rusia, Argelia, Arabia
 * Saudí, Irak, Azerbaiyán, Kazajistán y Armenia.
 */
const tos1a = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  baseT72(g, M, 'tp-tos1a');
  faldones(g, M, {x: 1.74, y0: -3.25, y1: 3.15, z0: 0.62, z1: 1.12, n: 8, pesados: 0, ligero: M.sombra, fino: 0.03});
  const t = sub(g, 0, -0.4, 1.38);
  poner(t, cilZ(1.0, 0.95, 0.12, 24), M.pintura);
  for (const s of [-1, 1]) cajaP(t, M.pintura, 0.2, 1.4, 0.2, s * 0.72, -0.2, 0.1, 0, 0.1);
  const caj = contenedor(t, M, {filas: 4, cols: 6, cal: 0.22, largo: 5.7, y: -2.85, z: 0.24, elev: 0.04, tapas: '#2E2F2B'});
  // Blindaje lateral y cilindros de elevación.
  for (const s of [-1, 1]) {
    cajaP(caj, M.pintura, 0.05, 5.2, 1.25, s * 0.9, 2.75, -0.05, 0, 0.06);
    barra(t, M.liso, V(s * 0.55, 0.5, 0.25), V(s * 0.55, 0.85, 0.26), 0.07, 10);
    marca(caj, pais, numero('tos1a', pais), s, s * 0.93, 1.5, 0.7, 0.24);
  }
  visor(g, M, 0.4, 0.4, 0.32, -0.9, 1.1, 1.38, 1);
  antena(g, M, 1.0, -2.6, 1.38, 2.0);
  return normalizar(g, {tipo: 'lanzador'});
};

// ── Obuses de cadenas ───────────────────────────────────────────────────────────

/**
 * 2S19 Msta-S (Uraltransmash). 11,92 m con el tubo, casco 7,15 m, 3,58 m de ancho, 2,99 m de alto (Wikipedia,
 * fabricante). Tren del T-80 con seis ruedas y rodillos, casco del T-72 con pala, torre enorme de caja con frente
 * inclinado, cúpula del jefe con ametralladora de 12,7 mm, obús 2A64 de 152 mm con evacuador y freno de boca.
 */
const mstaS = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.42, ancho: 0.58, ruedas: Array.from({length: 6}, (_, i) => [-2.2 + i * 0.85, 0.45, 0.36] as Rueda3),
    motriz: [-3.15, 0.72, 0.31], tensora: [3.05, 0.6, 0.28], rodillos: [[-1.9, 0.98, 0.07], [-0.9, 1.0, 0.07], [0.1, 1.0, 0.07], [1.1, 1.0, 0.07],
      [2.1, 0.98, 0.07]], paso: 0.155});
  cascoSovietico(g, M, 'tp-msta', -3.55, 3.55, 1.4);
  faldones(g, M, {x: 1.74, y0: -3.35, y1: 3.3, z0: 0.62, z1: 1.12, n: 8, pesados: 0, ligero: M.sombra, fino: 0.03});
  const t = sub(g, 0, -0.55, 1.4);
  const r0 = sim([[0, 1.6], [1.05, 1.6], [1.55, 1.25], [1.6, -2.35], [1.45, -2.65], [0, -2.7]]);
  const r1 = sim([[0, 1.0], [0.95, 1.0], [1.45, 0.75], [1.52, -2.3], [1.38, -2.6], [0, -2.65]]);
  poner(t, loft('tp-msta-torre', [encoger(r0, 0.97, 0.98), r0, r1], [0, 0.18, 1.25]), M.pintura);
  for (const s of [-1, 1]) {
    caja(t, M.liso, 0.03, 0.8, 0.7, s * 1.6, -1.2, 0.25);
    cajaP(t, M.pintura, 0.22, 1.0, 0.38, s * 1.68, -2.0, 0.55, 0, 0.12);
    lanzahumos(t, M, s * 1.5, 1.0, 0.85, 3, s * -0.2, s * -0.7, 0.4);
    marca(t, pais, numero('msta', pais), s, s * 1.605, 0.0, 0.65, 0.24);
  }
  escotilla(t, M, -0.8, -0.8, 1.25, 0.36, 3);
  ametralladora(t, M, -0.8, -0.9, 1.4, 0);
  escotilla(t, M, 0.8, -1.2, 1.25, 0.3, 0);
  visor(t, M, 0.4, 0.42, 0.32, 0.75, 0.3, 1.24, 1);
  const c = sub(t, 0, 1.5, 0.6);
  cajaP(c, M.pintura, 0.85, 0.6, 0.7, 0, 0.15, -0.35, 0, 0.1);
  for (const s of [-1, 1]) poner(c, cilY(0.11, 1.3, 12), M.liso, s * 0.3, -0.35, -0.22);
  canon(c, M, 'tp-2a64', 7.2, 0.1, [3.0, 3.8], {freno: true, funda: false, sensor: false, manguito: 0.6});
  antena(t, M, -1.3, -2.3, 1.25, 2.0);
  return normalizar(g, {torre: true, artilleria: true});
};

/**
 * M109A7 Paladin (BAE Systems), última versión de la familia M109 (los M109A5/A6 de Arabia Saudí, Egipto, Taiwán,
 * Tailandia, Brasil y Grecia comparten la silueta). ≈ 9,7 m con el tubo, ≈ 3,6 m de ancho, ≈ 3,3 m de alto (cifras
 * variables según fuente y versión). Rueda motriz delante, siete ruedas de rodaje, torre de caja enorme con puertas
 * laterales y ajetreo, cúpula con M2, obús M284 de 155 mm L/39 con evacuador y freno de boca y soporte de viaje.
 */
const m109a7 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.35, ancho: 0.5, ruedas: Array.from({length: 7}, (_, i) => [-2.55 + i * 0.78, 0.4, 0.31] as Rueda3),
    motriz: [2.95, 0.74, 0.28], tensora: [-3.15, 0.62, 0.27], rodillos: [[-1.6, 0.9, 0.07], [0.6, 0.92, 0.07]], paso: 0.15});
  poner(g, perfil('tp-m109-inf', [[-3.4, 0.6], [-3.25, 0.45], [2.7, 0.45], [3.35, 0.98], [3.35, 1.08], [-3.4, 1.08]], 2.15, 0.04, 1.2), M.pintura);
  poner(g, perfil('tp-m109-sup', [[-3.45, 1.0], [3.15, 1.0], [3.38, 1.1], [3.38, 1.22], [2.3, 1.55], [-3.35, 1.58], [-3.45, 1.45]], 3.15, 0.05, 1.2),
    M.pintura);
  faldones(g, M, {x: 1.56, y0: -3.35, y1: 3.3, z0: 0.6, z1: 1.38, n: 6, pesados: 0, fino: 0.04});
  caja(g, M.rejilla, 0.9, 0.7, 0.02, 0.7, 2.6, 1.42);
  escotilla(g, M, -0.75, 2.6, 1.4, 0.27, 3);
  faros(g, M, 1.15, 3.35, 1.15);
  guardabarros(g, M, 1.35, 3.25, 1.12, 0.52, 0.4, 0.4);
  for (const s of [-1, 1]) barra(g, M.liso, V(s * 0.35, 2.8, 1.3), V(s * 0.12, 3.2, 1.78), 0.045);
  cajaP(g, M.liso, 0.4, 0.15, 0.12, 0, 3.2, 1.75, 0, 0.2);
  const t = sub(g, 0, -0.75, 1.58);
  const r0 = sim([[0, 1.55], [1.2, 1.55], [1.55, 1.3], [1.58, -2.75], [1.48, -2.95], [0, -3.0]]);
  const r1 = sim([[0, 1.05], [1.1, 1.05], [1.48, 0.9], [1.52, -2.7], [1.42, -2.9], [0, -2.95]]);
  poner(t, loft('tp-m109-torre', [encoger(r0, 0.97, 0.98), r0, r1], [0, 0.15, 1.3]), M.pintura);
  for (const s of [-1, 1]) {
    caja(t, M.liso, 0.03, 0.9, 0.8, s * 1.58, -0.9, 0.25);
    cajaP(t, M.pintura, 0.25, 1.4, 0.4, s * 1.7, -2.1, 0.55, 0, 0.12);
    marca(t, pais, numero('m109', pais), s, s * 1.585, 0.3, 0.75, 0.24);
  }
  cesta(t, M, 2.8, 0.45, 0.35, 0, -3.2, 0.5, 91);
  escotilla(t, M, 0.85, -0.9, 1.3, 0.36, 4);
  ametralladora(t, M, 0.85, -1.0, 1.44, 0);
  escotilla(t, M, -0.85, -1.2, 1.3, 0.3, 0);
  panoramico(t, M, -0.65, 0.55, 1.3, 0.4, 0.14);
  const c = sub(t, 0, 1.3, 0.55);
  cajaP(c, M.pintura, 0.8, 0.55, 0.62, 0, 0.15, -0.31, 0, 0.1);
  for (const s of [-1, 1]) poner(c, cilY(0.1, 1.1, 12), M.liso, s * 0.3, -0.3, -0.2);
  canon(c, M, 'tp-m284', 6.25, 0.095, [2.6, 3.3], {freno: true, funda: false, sensor: false, manguito: 0.55});
  antena(t, M, -1.3, -2.6, 1.3, 2.0);
  antena(t, M, 1.3, -2.6, 1.3, 2.0);
  return normalizar(g, {torre: true, artilleria: true});
};

/** Casco y tren del K9 (Krab, Fırtına): rueda motriz delante, seis ruedas, glacis con el soporte de viaje del tubo. */
const cascoK9 = (g: THREE.Object3D, M: Mats, clave: string) => {
  tren(g, M, {x: 1.4, ancho: 0.55, ruedas: Array.from({length: 6}, (_, i) => [-2.45 + i * 0.94, 0.42, 0.33] as Rueda3),
    motriz: [3.2, 0.74, 0.3], tensora: [-3.3, 0.64, 0.29], rodillos: [[-1.9, 0.95, 0.075], [0.0, 0.97, 0.075], [1.9, 0.95, 0.075]], paso: 0.155});
  poner(g, perfil(`tp-${clave}-inf`, [[-3.65, 0.66], [-3.5, 0.48], [3.0, 0.48], [3.72, 1.0], [3.72, 1.1], [-3.65, 1.1]], 2.25, 0.04, 1.2), M.pintura);
  poner(g, perfil(`tp-${clave}-sup`, [[-3.72, 1.04], [3.45, 1.04], [3.74, 1.12], [3.74, 1.25], [2.2, 1.58], [-3.6, 1.6], [-3.72, 1.5]], 3.2, 0.05,
    1.2), M.pintura);
  faldones(g, M, {x: 1.62, y0: -3.6, y1: 3.6, z0: 0.62, z1: 1.38, n: 6, pesados: 0, fino: 0.05});
  rejillasMotor(g, M, 2.3, 3.2, 1.45, 1.8, 1);
  escotilla(g, M, -0.75, 2.6, 1.42, 0.28, 3);
  faros(g, M, 1.2, 3.7, 1.2);
  pilotos(g, M, 1.4, -3.73, 1.4);
  guardabarros(g, M, 1.4, 3.6, 1.15, 0.58, 0.4, 0.4);
  for (const s of [-1, 1]) barra(g, M.liso, V(s * 0.35, 2.9, 1.3), V(s * 0.12, 3.25, 1.75), 0.045);
  cajaP(g, M.liso, 0.4, 0.15, 0.12, 0, 3.25, 1.72, 0, 0.2);
};

/**
 * AHS Krab (Huta Stalowa Wola): torre del AS-90 británico (con el tubo de 155 mm L/52) sobre el casco del K9 coreano.
 * ≈ 12,0 m con el tubo, 3,58 m de ancho, ≈ 3,1 m de alto (HSW; redondeado). Torre de caja alta de costados
 * verticales y techo plano, cúpula con ametralladora, lanzagranadas delante, obús con evacuador y freno de boca.
 */
const krab = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  cascoK9(g, M, 'krab');
  const t = sub(g, 0, -0.6, 1.6);
  const r0 = sim([[0, 1.75], [1.3, 1.75], [1.62, 1.5], [1.65, -2.75], [1.55, -3.05], [0, -3.1]]);
  const r1 = sim([[0, 1.45], [1.25, 1.45], [1.58, 1.25], [1.62, -2.72], [1.52, -3.02], [0, -3.07]]);
  poner(t, loft('tp-krab-torre', [encoger(r0, 0.97, 0.98), r0, r1], [0, 0.12, 1.32]), M.pintura);
  for (const s of [-1, 1]) {
    caja(t, M.liso, 0.03, 0.85, 0.8, s * 1.655, -0.4, 0.25);
    cajaP(t, M.pintura, 0.24, 1.3, 0.36, s * 1.76, -2.0, 0.6, 0, 0.12);
    lanzahumos(t, M, s * 1.45, 1.55, 0.95, 4, s * -0.1, s * -0.6, 0.4);
    marca(t, pais, numero('krab', pais), s, s * 1.665, 0.75, 0.75, 0.24);
  }
  caja(t, M.liso, 0.7, 0.04, 0.6, 0.6, -3.1, 0.35);
  escotilla(t, M, 0.85, -1.0, 1.32, 0.36, 4);
  ametralladora(t, M, 0.85, -1.1, 1.46, 0);
  escotilla(t, M, -0.85, -1.3, 1.32, 0.3, 0);
  visor(t, M, 0.4, 0.42, 0.3, -0.6, 0.9, 1.32, 1);
  const c = sub(t, 0, 1.75, 0.6);
  cajaP(c, M.pintura, 0.9, 0.55, 0.72, 0, 0.12, -0.36, 0, 0.1);
  for (const s of [-1, 1]) poner(c, cilY(0.11, 1.2, 12), M.liso, s * 0.33, -0.3, -0.2);
  canon(c, M, 'tp-krab', 7.2, 0.1, [3.3, 4.2], {freno: true, funda: false, sensor: false, manguito: 0.6});
  antena(t, M, -1.3, -2.6, 1.32, 2.0);
  return normalizar(g, {torre: true, artilleria: true});
};

/**
 * T-155 Fırtına (MKE / Aselsan), K9 fabricado bajo licencia en Turquía con electrónica y cúpula propias.
 * ≈ 12,0 m con el tubo, ≈ 3,5 m de ancho, ≈ 2,7 m de alto (como el K9). Torre de caja con frente inclinado y
 * voladizo trasero, cúpula con ametralladora, obús de 155 mm L/52 con evacuador y freno de boca. Turquía y Azerbaiyán.
 */
const firtina = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  cascoK9(g, M, 'firtina');
  const t = sub(g, 0, -0.6, 1.6);
  const r0 = sim([[0, 1.9], [1.55, 1.9], [1.62, 1.6], [1.62, -2.95], [1.5, -3.1], [0, -3.1]]);
  const r1 = sim([[0, 1.2], [1.45, 1.2], [1.55, 0.95], [1.58, -2.9], [1.45, -3.05], [0, -3.05]]);
  poner(t, loft('tp-firtina-torre', [encoger(r0, 0.97, 0.98), r0, r1], [0.0, 0.15, 1.12]), M.pintura);
  for (const s of [-1, 1]) {
    caja(t, M.liso, 0.03, 0.85, 0.75, s * 1.62, -0.6, 0.2);
    cajaP(t, M.pintura, 0.25, 1.2, 0.35, s * 1.72, -2.0, 0.55, 0, 0.12);
    lanzahumos(t, M, s * 1.5, 1.3, 0.8, 4, s * -0.2, s * -0.7, 0.4);
    marca(t, pais, numero('t155', pais), s, s * 1.625, 0.4, 0.65, 0.24);
  }
  caja(t, M.liso, 0.7, 0.04, 0.6, -0.6, -3.1, 0.35);
  // Cúpula turca: más alta, con escudo y la ametralladora a la izquierda.
  poner(t, cilZ(0.42, 0.38, 0.22, 18), M.pintura, -0.85, -1.0, 1.12);
  escotilla(t, M, -0.85, -1.0, 1.34, 0.32, 5);
  ametralladora(t, M, -0.85, -1.1, 1.48, 0);
  escotilla(t, M, 0.85, -1.2, 1.12, 0.3, 0);
  panoramico(t, M, 0.6, 0.55, 1.12, 0.42, 0.14);
  const c = sub(t, 0, 1.6, 0.55);
  cajaP(c, M.pintura, 0.85, 0.6, 0.7, 0, 0.15, -0.35, 0, 0.1);
  for (const s of [-1, 1]) poner(c, cilY(0.11, 1.2, 12), M.liso, s * 0.32, -0.3, -0.2);
  canon(c, M, 'tp-t155', 7.3, 0.1, [3.4, 4.3], {freno: true, funda: false, sensor: false, manguito: 0.6});
  antena(t, M, 1.3, -2.6, 1.12, 2.0);
  return normalizar(g, {torre: true, artilleria: true});
};

/**
 * M1989 Koksan (Corea del Norte), cañón autopropulsado de 170 mm sobre chasis de Type 59 (T-54 chino). Las fuentes dan
 * entre 12 y 15 m con el tubo, ≈ 3,3 m de ancho, ≈ 3 m de alto (estimado). Cinco ruedas grandes sin rodillos, casco
 * bajo, afuste abierto en la popa con escudo, recuperadores, tubo larguísimo con freno de boca multicámara y pala de
 * anclaje trasera; en marcha, el tubo descansa sobre un soporte en la proa. Corea del Norte e Irán.
 */
const koksan = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.35, ancho: 0.58, ruedas: Array.from({length: 5}, (_, i) => [-2.15 + i * 1.02, 0.5, 0.41] as Rueda3),
    motriz: [-3.1, 0.66, 0.31], tensora: [2.95, 0.62, 0.28], estilo: 'radios', paso: 0.16});
  poner(g, perfil('tp-koksan-inf', [[-3.25, 0.62], [-3.1, 0.48], [2.7, 0.48], [3.25, 0.95], [3.25, 1.05], [-3.25, 1.05]], 2.1, 0.04, 1.2), M.pintura);
  poner(g, perfil('tp-koksan-sup', [[-3.3, 1.0], [3.2, 1.0], [3.3, 1.06], [1.8, 1.4], [-3.15, 1.42], [-3.3, 1.3]], 3.25, 0.05, 1.2), M.pintura);
  for (const s of [-1, 1]) cajaP(g, M.pintura, 0.5, 6.2, 0.04, s * 1.42, 0, 1.0, 1.2, 0.3);
  escotilla(g, M, -0.6, 2.1, 1.38, 0.28, 2);
  faros(g, M, 1.0, 3.2, 1.05);
  rejillasMotor(g, M, 0.0, 1.3, 1.42, 2.2, 1);
  // Soporte de viaje en la proa.
  for (const s of [-1, 1]) barra(g, M.liso, V(s * 0.35, 2.6, 1.38), V(s * 0.1, 2.75, 2.05), 0.05);
  cajaP(g, M.liso, 0.35, 0.15, 0.1, 0, 2.75, 2.02, 0, 0.2);
  // Afuste abierto: plataforma, escudo, recuperadores y tubo.
  const t = sub(g, 0, -2.3, 1.42);
  cajaP(t, M.pintura, 2.6, 1.8, 0.2, 0, 0, 0, 0, 0.1);
  for (const s of [-1, 1]) cajaP(t, M.pintura, 0.12, 1.4, 0.95, s * 0.55, 0.1, 0.2, 0, 0.1);
  const esc = sub(t, 0, 0.75, 0.2, -0.2);
  cajaP(esc, M.pintura, 1.6, 0.06, 0.95, 0, 0, 0, 0, 0.1);
  const c = sub(t, 0, 0.25, 0.9);
  cajaP(c, M.pintura, 0.6, 0.9, 0.5, 0, -0.1, -0.25, 0, 0.1);
  for (const s of [-1, 1]) poner(c, cilY(0.1, 1.8, 12), M.liso, s * 0.24, 0.2, -0.22);
  canon(c, M, 'tp-koksan', 9.6, 0.105, [4.6, 5.2], {freno: true, funda: false, sensor: false, manguito: 1.3});
  pala(g, M, -3.35, 1.0, 2.2);
  antena(g, M, 1.2, -1.0, 1.42, 1.8);
  for (const s of [-1, 1]) marca(g, pais, numero('koksan', pais), s, s * 1.67, 0.4, 1.2, 0.2);
  return normalizar(g, {torre: true, artilleria: true});
};

// ── Blindados de ruedas ─────────────────────────────────────────────────────────

/** Detalles comunes de un 8×8/6×6: faros, pilotos, ganchos, rampa o puertas traseras y escotilla del conductor. */
const detallesRuedas = (g: THREE.Object3D, M: Mats, o: {yf: number; yr: number; zf: number; zr: number; w: number; techo: number;
  conductor: P2; rampa?: boolean; xf?: number}) => {
  faros(g, M, o.xf ?? Math.min(o.w - 0.25, o.w * 0.62), o.yf, o.zf);
  pilotos(g, M, o.w - 0.15, o.yr, o.zr);
  for (const s of [-1, 1]) poner(g, memo('tp-gancho', () => new THREE.TorusGeometry(0.07, 0.025, 6, 10).rotateX(Math.PI / 2)), M.acero,
    s * 0.45, o.yf + 0.02, o.zf - 0.15);
  escotilla(g, M, o.conductor[0], o.conductor[1], o.techo - 0.04, 0.27, 3);
  if (o.rampa ?? true) {
    caja(g, M.liso, 1.5, 0.05, 1.15, 0, o.yr - 0.02, 0.85);
    caja(g, M.liso, 0.55, 0.05, 0.85, 0.3, o.yr - 0.05, 1.0);
  }
};

/**
 * KTO Rosomak (Rosomak S.A., licencia de la Patria AMV), con la torre no tripulada ZSSW-30. 7,7 m, 2,8 m de ancho,
 * ≈ 2,9 m de alto con la torre (casco 2,3 m; Rosomak S.A.). Proa en cuña alta, costados con resalte sobre las ruedas,
 * cuatro ejes de ruedas de 14.00 R20, rampa trasera, ZSSW-30 con Mk44 de 30 mm y lanzador doble de Spike.
 */
const rosomak = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.6;
  const ys = [2.55, 1.15, -0.85, -2.25];
  ejes(g, M, ys, R, 0.38, 1.17);
  cuerpo(g, M, 'rosomak', [{z: 0.48, yF: 3.05, yR: -3.4, w: 0.85}, {z: 1.1, yF: 3.85, yR: -3.85, w: 1.28, cf: 0.4}, {z: 1.72, yF: 3.55, yR: -3.85,
    w: 1.4, cf: 0.25}, {z: 2.28, yF: 2.15, yR: -3.78, w: 1.22, cf: 0.2}]);
  faldillas(g, M, ys, R, 1.17);
  for (const s of [-1, 1]) for (const y of [1.85, -1.55]) caja(g, M.sombra, 0.06, 0.55, 0.35, s * 1.36, y, 0.85);
  caja(g, M.rejilla, 0.85, 1.0, 0.02, -0.6, 2.15, 2.28);
  detallesRuedas(g, M, {yf: 3.9, yr: -3.88, zf: 1.25, zr: 1.95, w: 1.28, techo: 2.32, conductor: [0.6, 2.1]});
  const t = sub(g, 0, -0.75, 2.28);
  const base = sim([[0, 1.0], [0.42, 1.0], [0.95, 0.6], [1.0, -0.85], [0.85, -1.15], [0, -1.2]]);
  poner(t, loft('tp-zssw', [base, encoger(base, 0.78, 0.82, -1.2)], [0, 0.5]), M.pintura);
  const c = sub(t, 0, 0.9, 0.28);
  cajaP(c, M.pintura, 0.4, 0.3, 0.3, 0, 0.05, -0.15, 0, 0.12);
  autocanon(c, M, 'zssw', 3.1, 0.036, true);
  const sp = sub(t, -0.95, -0.2, 0.25);
  cajaP(sp, M.pintura, 0.34, 1.3, 0.4, 0, 0, 0, 0, 0.1);
  for (const dz of [0.1, 0.3]) poner(sp, cilY(0.06, 0.02, 12), M.negro, 0, 0.66, dz);
  visor(t, M, 0.3, 0.32, 0.28, 0.45, 0.45, 0.5, 1);
  panoramico(t, M, 0.45, -0.55, 0.5, 0.42, 0.13);
  for (const s of [-1, 1]) {
    lanzahumos(g, M, s * 1.2, 2.2, 2.05, 3, s * -0.2, s * -0.7, 0.45);
    marca(g, pais, numero('rosomak', pais), s, s * 1.41, -1.0, 1.6, 0.22);
  }
  antena(g, M, 1.15, -3.5, 2.28, 2.0);
  antena(g, M, -1.15, -3.5, 2.28, 2.0);
  return normalizar(g, {torre: true, ruedas: true});
};

/**
 * VBTP-MR Guarani (Iveco Defence Vehicles – Ejército Brasileño), 6×6 anfibio. 6,91 m, 2,7 m de ancho, 2,34 m de alto
 * al techo (Exército Brasileiro). Proa en cuña con glacis largo, motor delante a la derecha, tres ejes, rampa trasera,
 * periscopios y estación remota REMAX con ametralladora de 12,7 mm. Brasil, Argentina y Filipinas.
 */
const guarani = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.56;
  const ys = [2.15, 0.15, -1.4];
  ejes(g, M, ys, R, 0.36, 1.12);
  cuerpo(g, M, 'guarani', [{z: 0.5, yF: 2.7, yR: -3.15, w: 0.85}, {z: 1.08, yF: 3.45, yR: -3.45, w: 1.22, cf: 0.4}, {z: 1.75, yF: 3.15,
    yR: -3.45, w: 1.33, cf: 0.25}, {z: 2.34, yF: 1.75, yR: -3.4, w: 1.17, cf: 0.2}]);
  faldillas(g, M, ys, R, 1.12);
  caja(g, M.rejilla, 0.8, 0.9, 0.02, 0.6, 2.0, 2.34);
  detallesRuedas(g, M, {yf: 3.48, yr: -3.48, zf: 1.2, zr: 1.95, w: 1.22, techo: 2.38, conductor: [-0.55, 1.95]});
  for (const s of [-1, 1]) periscopios(g, M, s * 1.12, [0.6, -0.4, -1.4], 2.3);
  escotilla(g, M, 0.0, -0.6, 2.34, 0.36, 0);
  rws(g, M, 0.0, -0.6, 2.42, 0.95);
  trampilla(g, M, 0.9, 0.9, 0, -2.5, 2.34);
  for (const s of [-1, 1]) {
    lanzahumos(g, M, s * 1.05, 1.95, 2.05, 4, s * -0.2, s * -0.7, 0.45);
    marca(g, pais, numero('guarani', pais), s, s * 1.34, -1.5, 1.55, 0.22);
  }
  antena(g, M, 1.0, -3.1, 2.34, 2.0);
  return normalizar(g, {ruedas: true});
};

/**
 * Centauro II (Iveco–Oto Melara), cazacarros 8×8 con torre HITFACT MkII y cañón de 120/45 mm. ≈ 9,9 m con el
 * cañón (casco ≈ 8,3 m), 3,12 m de ancho, ≈ 2,7 m de alto (CIO; largo con cañón estimado). Cuatro ejes en dos parejas,
 * proa en cuña, torre grande en punta con ajetreo, cañón con funda, evacuador y freno de boca. Italia y Brasil.
 */
const centauro2 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.62;
  const ys = [2.85, 1.45, -1.15, -2.55];
  ejes(g, M, ys, R, 0.4, 1.25);
  cuerpo(g, M, 'centauro2', [{z: 0.5, yF: 3.4, yR: -3.8, w: 0.9}, {z: 1.1, yF: 4.15, yR: -4.15, w: 1.32, cf: 0.45}, {z: 1.7, yF: 3.95,
    yR: -4.15, w: 1.52, cf: 0.3}, {z: 2.0, yF: 2.8, yR: -4.1, w: 1.42, cf: 0.2}]);
  faldillas(g, M, ys, R, 1.25);
  caja(g, M.rejilla, 1.0, 1.1, 0.02, 0.6, -3.2, 2.0);
  detallesRuedas(g, M, {yf: 4.18, yr: -4.18, zf: 1.25, zr: 1.75, w: 1.32, techo: 2.04, conductor: [-0.65, 2.75], rampa: false});
  caja(g, M.liso, 0.7, 0.05, 0.8, -0.6, -4.18, 0.95);
  const t = sub(g, 0, 0.0, 2.0);
  const base = sim([[0, 1.55], [0.4, 1.55], [1.25, 0.9], [1.38, 0.2], [1.38, -2.1], [1.22, -2.55], [0, -2.6]]);
  poner(t, loft('tp-hitfact', [encoger(base, 0.96, 0.97), base, encoger(base, 0.88, 0.9, -2.6)], [-0.02, 0.1, 0.72]), M.pintura);
  for (const s of [-1, 1]) {
    cajaP(t, M.pintura, 0.2, 1.3, 0.38, s * 1.44, -1.3, 0.16, 0, 0.1);
    lanzahumos(t, M, s * 1.32, 0.45, 0.5, 4, s * -0.2, s * -0.8, 0.45);
    marca(g, pais, numero('centauro', pais), s, s * 1.53, -1.9, 1.5, 0.22);
  }
  cesta(t, M, 2.2, 0.4, 0.28, 0, -2.75, 0.28, 101);
  const c = sub(t, 0, 1.45, 0.42);
  cajaP(c, M.pintura, 0.62, 0.45, 0.46, 0, 0.16, -0.23, 0, 0.1);
  canon(c, M, 'tp-centauro', 5.45, 0.085, [2.2, 2.75], {manguito: 0.55, freno: true});
  panoramico(t, M, 0.6, -0.45, 0.72, 0.52, 0.17);
  visor(t, M, 0.42, 0.45, 0.3, 0.65, 0.35, 0.7, 2);
  escotilla(t, M, -0.6, -0.7, 0.72, 0.3, 2);
  ametralladora(t, M, -0.6, -0.8, 0.8, 0.1);
  antena(t, M, 1.0, -2.0, 0.72, 2.0);
  return normalizar(g, {torre: true, ruedas: true});
};

/**
 * Pindad Anoa, transporte 6×6 del Ejército indonesio. ≈ 6,0 m, 2,5 m de ancho, ≈ 2,2 m de alto al techo (Pindad;
 * redondeado). Frontal alto con ventanas blindadas y contraventanas, tres ejes iguales, puertas traseras, troneras y
 * aro de ametralladora de 12,7 mm con escudo en el techo.
 */
const anoa = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.55;
  const ys = [1.95, 0.4, -1.15];
  ejes(g, M, ys, R, 0.34, 1.02);
  cuerpo(g, M, 'anoa', [{z: 0.5, yF: 2.45, yR: -2.85, w: 0.8}, {z: 1.0, yF: 3.0, yR: -3.0, w: 1.18, cf: 0.25}, {z: 1.75, yF: 2.7, yR: -3.0,
    w: 1.24, cf: 0.15}, {z: 2.18, yF: 1.65, yR: -2.95, w: 1.1, cf: 0.15}]);
  faldillas(g, M, ys, R, 1.02);
  // Ventanas blindadas en el plano inclinado del frontal (con sus contraventanas abiertas encima).
  const gl = glacis(g, 2.72, 1.75, 1.65, 2.18);
  for (const s of [-1, 1]) {
    caja(gl.s, M.pavon, 0.72, 0.62, 0.03, s * 0.42, -0.02, 0.01);
    caja(gl.s, M.vidrio, 0.62, 0.52, 0.02, s * 0.42, -0.02, 0.035);
    caja(gl.s, M.liso, 0.72, 0.05, 0.3, s * 0.42, 0.42, 0.03);
  }
  for (const s of [-1, 1]) for (const y of [0.0, -1.0, -2.0]) poner(g, cilX(0.045, 0.06, 10), M.negro, s * 1.26, y, 1.45);
  caja(g, M.rejilla, 0.7, 0.6, 0.02, -0.6, 2.2, 1.9);
  detallesRuedas(g, M, {yf: 3.02, yr: -3.02, zf: 1.15, zr: 1.8, w: 1.18, techo: 2.22, conductor: [-0.5, 1.2], rampa: false});
  for (const s of [-1, 1]) caja(g, M.liso, 0.75, 0.05, 1.2, s * 0.42, -3.03, 0.75);
  // Aro con escudo y ametralladora de 12,7 mm.
  const t = sub(g, 0, -0.6, 2.18);
  poner(t, cilZ(0.5, 0.48, 0.12, 20), M.liso);
  for (const [a, w] of [[0, 0.7], [0.75, 0.35], [-0.75, 0.35]] as P2[]) {
    const e = sub(t, Math.sin(a) * 0.48, Math.cos(a) * 0.48, 0.12, -0.15, 0, -a);
    cajaP(e, M.pintura, w, 0.04, 0.48, 0, 0, 0, 0, 0.1);
  }
  ametralladora(t, M, 0, 0.1, 0.12, 0);
  for (const s of [-1, 1]) marca(g, pais, numero('anoa', pais), s, s * 1.25, -1.6, 1.45, 0.2);
  antena(g, M, 1.0, -2.6, 2.18, 2.0);
  return normalizar(g, {ruedas: true});
};

/**
 * LAV 6.0 (GDLS-Canada), 8×8 de la familia LAV III con casco en doble V. ≈ 7,0 m, ≈ 2,8 m de ancho, ≈ 3,0 m de alto
 * con la torre (estimado). Proa en cuña muy inclinada, ejes en dos parejas, rampa trasera, torre biplaza con el M242
 * de 25 mm, coaxial, visores y lanzagranadas; cajones de carga a los costados. Canadá y Arabia Saudí.
 */
const lav6 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.57;
  const ys = [2.4, 1.2, -0.95, -2.15];
  ejes(g, M, ys, R, 0.36, 1.1);
  cuerpo(g, M, 'lav6', [{z: 0.42, yF: 2.7, yR: -3.25, w: 0.7}, {z: 1.05, yF: 3.5, yR: -3.5, w: 1.24, cf: 0.45}, {z: 1.75, yF: 3.2, yR: -3.5,
    w: 1.38, cf: 0.25}, {z: 2.15, yF: 1.9, yR: -3.45, w: 1.2, cf: 0.2}]);
  faldillas(g, M, ys, R, 1.1);
  for (const s of [-1, 1]) cajaP(g, M.pintura, 0.2, 2.0, 0.42, s * 1.44, -2.1, 1.7, 0, 0.12);
  caja(g, M.rejilla, 0.75, 0.9, 0.02, 0.62, 1.95, 2.15);
  detallesRuedas(g, M, {yf: 3.52, yr: -3.52, zf: 1.2, zr: 1.9, w: 1.24, techo: 2.19, conductor: [-0.55, 1.95]});
  torreVCI(g, M, 'lav6', {y: -0.3, z: 2.15, yf: 0.8, yr: -1.0, w: 0.9, h: 0.6, cuna: 0.35, largo: 2.6, r: 0.03, humos: 4, caida: 0.75});
  for (const s of [-1, 1]) marca(g, pais, numero('lav6', pais), s, s * 1.39, -0.6, 1.5, 0.2);
  antena(g, M, 1.1, -3.1, 2.15, 2.0);
  antena(g, M, -1.1, -3.1, 2.15, 2.0);
  return normalizar(g, {torre: true, ruedas: true});
};

/**
 * CM-34 «Yunpao» (Arsenal 209, Taiwán), 8×8 de la familia CM-32 con torre de 30 mm. ≈ 7,0 m, ≈ 2,7 m de ancho,
 * ≈ 3,0 m de alto con la torre (estimado; casco CM-32: 7,0 × 2,7 × 2,2 m). Proa en cuña alta, costados con resalte,
 * cuatro ejes iguales, rampa trasera y torre biplaza con el Mk44 de 30 mm.
 */
const cm34 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.58;
  const ys = [2.45, 1.1, -0.95, -2.3];
  ejes(g, M, ys, R, 0.38, 1.1);
  cuerpo(g, M, 'cm34', [{z: 0.5, yF: 2.9, yR: -3.3, w: 0.82}, {z: 1.12, yF: 3.5, yR: -3.5, w: 1.25, cf: 0.35}, {z: 1.8, yF: 3.3, yR: -3.5,
    w: 1.35, cf: 0.25}, {z: 2.22, yF: 2.0, yR: -3.45, w: 1.2, cf: 0.2}]);
  faldillas(g, M, ys, R, 1.1);
  for (const s of [-1, 1]) cajaP(g, M.pintura, 0.08, 6.2, 0.1, s * 1.37, -0.1, 1.72, 0, 0.3);
  caja(g, M.rejilla, 0.8, 0.95, 0.02, -0.6, 2.0, 2.22);
  detallesRuedas(g, M, {yf: 3.52, yr: -3.52, zf: 1.25, zr: 1.95, w: 1.25, techo: 2.26, conductor: [0.55, 2.0]});
  torreVCI(g, M, 'cm34', {y: -0.35, z: 2.22, yf: 1.0, yr: -1.15, w: 1.0, h: 0.66, cuna: 0.4, largo: 3.1, r: 0.036, humos: 4, caida: 0.78});
  for (const s of [-1, 1]) marca(g, pais, numero('cm34', pais), s, s * 1.36, -1.6, 1.45, 0.2);
  antena(g, M, 1.1, -3.1, 2.22, 2.0);
  return normalizar(g, {torre: true, ruedas: true});
};

/**
 * M1126 Stryker ICV (GDLS), 8×8 del Ejército de EE. UU. 6,95 m, 2,72 m de ancho, 2,64 m de alto (US Army). Casco de
 * caja con proa en cuña, repisa sobre las ruedas y costados que caen hacia dentro, estación remota M151 Protector,
 * escotillas, rampa trasera y bloques de visión. EE. UU., Tailandia y Ucrania.
 */
const stryker = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.58;
  const ys = [2.45, 1.25, -0.95, -2.15];
  ejes(g, M, ys, R, 0.38, 1.04);
  cuerpo(g, M, 'stryker', [{z: 0.55, yF: 2.85, yR: -3.35, w: 0.78}, {z: 1.05, yF: 3.45, yR: -3.47, w: 1.22, cf: 0.4}, {z: 1.45, yF: 3.3,
    yR: -3.47, w: 1.36, cf: 0.3}, {z: 2.2, yF: 2.25, yR: -3.42, w: 1.14, cf: 0.2}]);
  faldillas(g, M, ys, R, 1.04);
  caja(g, M.rejilla, 0.8, 0.9, 0.02, 0.6, 1.95, 2.18);
  detallesRuedas(g, M, {yf: 3.48, yr: -3.5, zf: 1.15, zr: 1.85, w: 1.22, techo: 2.24, conductor: [-0.6, 2.0]});
  escotilla(g, M, 0.1, 0.3, 2.2, 0.36, 5);
  rws(g, M, 0.1, 0.05, 2.32, 1.0);
  for (const s of [-1, 1]) trampilla(g, M, 0.75, 1.3, s * 0.5, -2.3, 2.2);
  for (const s of [-1, 1]) {
    lanzahumos(g, M, s * 1.05, 2.2, 2.0, 4, s * -0.2, s * -0.75, 0.45);
    marca(g, pais, numero('stryker', pais), s, s * 1.31, -1.6, 1.62, 0.2);
  }
  antena(g, M, 1.0, -3.1, 2.2, 2.2);
  antena(g, M, -1.0, -3.1, 2.2, 2.2);
  return normalizar(g, {ruedas: true});
};

/**
 * Eitan (Fuerzas de Defensa de Israel), transporte 8×8. ≈ 8,0 m, ≈ 3,0 m de ancho, ≈ 2,8 m de alto (estimado; 30–35 t).
 * Casco alto con frontal ancho y ventanas blindadas del conductor y el jefe, cuatro ejes, rampa trasera, estación
 * remota Samson y radares Trophy en las esquinas.
 */
const eitan = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.62;
  const ys = [2.75, 1.35, -1.25, -2.65];
  ejes(g, M, ys, R, 0.4, 1.15);
  cuerpo(g, M, 'eitan', [{z: 0.5, yF: 3.35, yR: -3.7, w: 0.85}, {z: 1.15, yF: 3.98, yR: -3.98, w: 1.32, cf: 0.3}, {z: 1.9, yF: 3.7, yR: -3.98,
    w: 1.46, cf: 0.25}, {z: 2.38, yF: 2.55, yR: -3.92, w: 1.32, cf: 0.2}]);
  faldillas(g, M, ys, R, 1.15);
  const gl = glacis(g, 3.72, 1.9, 2.55, 2.38);
  for (const s of [-1, 1]) {
    caja(gl.s, M.pavon, 0.7, 0.55, 0.03, s * 0.5, 0.05, 0.01);
    caja(gl.s, M.vidrio, 0.6, 0.45, 0.02, s * 0.5, 0.05, 0.035);
  }
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) modulo(g, M, 0.08, 1.6, 0.55, s * 1.5, 2.4 - k * 1.7, 1.25);
  caja(g, M.rejilla, 0.8, 1.0, 0.02, 0.6, -3.2, 2.38);
  detallesRuedas(g, M, {yf: 4.0, yr: -4.0, zf: 1.3, zr: 2.05, w: 1.32, techo: 2.42, conductor: [-0.5, 2.15]});
  escotilla(g, M, 0.3, -0.4, 2.38, 0.36, 4);
  rws(g, M, 0.3, -0.65, 2.5, 1.0);
  for (const s of [-1, 1]) {
    radarPlano(g, M, s * 1.25, 2.4, 2.38, s * -0.55, 0.38, 0.28);
    radarPlano(g, M, s * 1.25, -3.5, 2.38, s * -2.4, 0.38, 0.28);
    marca(g, pais, numero('eitan', pais), s, s * 1.5, 0.05, 1.05, 0.22);
  }
  antena(g, M, 1.0, -3.4, 2.38, 2.0);
  return normalizar(g, {ruedas: true});
};

/**
 * BTR-82A (Arzamas), 8×8 anfibio. 7,65 m, 2,9 m de ancho, ≈ 2,8 m de alto con la torre (Wikipedia; casco del BTR-80).
 * Casco en barca con nariz en doble cuña, costados que caen hacia dentro, puertas laterales entre el 2.º y el 3.er eje,
 * tabla rompeolas, hidrochorro detrás y torreta BPPU con el 2A72 de 30 mm y la PKT. Rusia, Bielorrusia, Kazajistán y Siria.
 */
const btr82a = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.56;
  const ys = [2.6, 1.25, -0.7, -2.05];
  ejes(g, M, ys, R, 0.33, 1.13);
  cuerpo(g, M, 'btr82', [{z: 0.5, yF: 3.0, yR: -3.25, w: 0.85}, {z: 1.0, yF: 3.82, yR: -3.82, w: 1.3, cf: 0.7, cr: 0.3}, {z: 1.6, yF: 3.4,
    yR: -3.75, w: 1.44, cf: 0.4, cr: 0.25}, {z: 2.05, yF: 1.85, yR: -3.6, w: 1.12, cf: 0.25}]);
  faldillas(g, M, ys, R, 1.13);
  // Puertas laterales (entre el 2.º y el 3.er eje), troneras, rompeolas y tomas del motor detrás.
  for (const s of [-1, 1]) {
    const p = sub(g, s * 1.38, 0.28, 1.25, 0, 0, 0);
    caja(p, M.liso, 0.04, 0.6, 0.55, 0, 0, 0);
    for (const y of [1.6, -1.3, -2.6]) poner(g, cilX(0.04, 0.06, 10), M.negro, s * 1.42, y, 1.4);
  }
  const gl = glacis(g, 3.4, 1.6, 1.85, 2.05);
  cajaP(gl.s, M.pintura, 1.9, 0.5, 0.05, 0, -0.1, 0.02, 0, 0.2);
  caja(g, M.rejilla, 1.6, 1.2, 0.02, 0, -2.7, 2.0);
  detallesRuedas(g, M, {yf: 3.84, yr: -3.84, zf: 1.02, zr: 1.7, w: 1.2, techo: 2.09, conductor: [-0.45, 1.75], rampa: false, xf: 0.4});
  for (const s of [-1, 1]) ventana(g, M, 0.4, 0.3, s * 0.45, 3.2, 1.62, true);
  // BPPU: torreta troncocónica con el 2A72 y la coaxial.
  const t = sub(g, -0.15, 1.0, 2.05);
  poner(t, cilZ(0.68, 0.55, 0.38, 18), M.pintura);
  const c = sub(t, 0, 0.55, 0.22);
  cajaP(c, M.pintura, 0.36, 0.3, 0.26, 0, 0.0, -0.13, 0, 0.12);
  autocanon(c, M, 'btr2a72', 2.65, 0.028, true);
  poner(c, cilY(0.015, 0.6, 6), M.pavon, 0.16, 0.3, 0);
  visor(t, M, 0.26, 0.3, 0.22, 0.32, 0.15, 0.38, 1);
  for (const s of [-1, 1]) lanzahumos(t, M, s * 0.55, -0.2, 0.25, 3, s * -1.2, s * -1.9, 0.5);
  escotilla(g, M, 0.55, 0.5, 2.05, 0.28, 0);
  for (const s of [-1, 1]) marca(g, pais, numero('btr82', pais), s, s * 1.42, -1.4, 1.35, 0.22);
  antena(g, M, 1.0, -3.2, 2.05, 2.2);
  return normalizar(g, {torre: true, ruedas: true});
};

/**
 * Kozak-2 (Práktika, Ucrania), blindado MRAP 4×4. ≈ 6,0 m, ≈ 2,5 m de ancho, ≈ 2,7 m de alto con la estación de armas
 * (estimado; versiones sobre chasis Iveco y MAN). Capó del motor delante, cápsula blindada en V con parabrisas de dos
 * hojas, ventanillas pequeñas, dos filas de puertas, puerta trasera y estación remota.
 */
const kozak = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.55;
  ejes(g, M, [1.9, -1.75], R, 0.36, 0.95);
  bastidor(g, M, -2.9, 2.6, 0.75, 0.42, 0.25);
  poner(g, perfil('tp-kozak-v', [[-2.95, 0.95], [-2.8, 0.62], [1.2, 0.62], [1.45, 0.95]], 1.7, 0.03, 1.2), M.pintura);
  const zT = cabina(g, M, 'kozak', {yF: 3.0, largo: 5.95, ancho: 2.4, z0: 0.95, alto: 1.55, hMorro: 0.72, capo: 1.25, ret: 0.15, incl: 0.4,
    blindada: true, filas: 2});
  guardabarrosEjes(g, M, 'kozak', [1.9, -1.75], R, 0.36, 0.95);
  caja(g, M.liso, 0.9, 0.05, 1.2, 0, -2.98, 1.05);
  rws(g, M, 0, -0.6, zT, 0.9);
  for (const s of [-1, 1]) marca(g, pais, numero('kozak', pais), s, s * 1.21, -1.9, 1.7, 0.2);
  return normalizar(g, {ruedas: true});
};

// ── Artillería y lanzacohetes sobre ruedas ──────────────────────────────────────

/**
 * Archer (BAE Systems Bofors), obús FH77BW L52 sobre el dúmper articulado Volvo A30D 6×6. 14,1 m, 3,0 m de ancho,
 * 3,3 m de alto (FMV / BAE). Cabina blindada de frente plano sobre el eje delantero, articulación, módulo trasero de
 * caja con el cargador automático, tubo de 155 mm L/52 sobre la cabina en posición de marcha con su apoyo, y gatos
 * traseros. Suecia, Reino Unido y Ucrania.
 */
const archer = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.78;
  ejes(g, M, [3.85, -1.55, -3.15], R, 0.6, 1.0);
  bastidor(g, M, -4.6, 4.6, R + 0.2, 0.45, 0.32);
  guardabarrosEjes(g, M, 'archer', [-1.55, -3.15], R, 0.6, 1.0);
  const zT = cabina(g, M, 'archer', {yF: 4.85, largo: 2.3, ancho: 2.85, z0: 1.45, alto: 1.5, hMorro: 0.7, ret: 0.15, incl: 0.5, blindada: true});
  // Paso de rueda delantero en la caja bajo la cabina y articulación.
  for (const s of [-1, 1]) cajaP(g, M.pintura, 0.5, 1.9, 0.12, s * 1.0, 3.85, 2 * R + 0.12, 0, 0.3);
  poner(g, cilZ(0.35, 0.35, 0.6, 16), M.pavon, 0, 2.2, R + 0.2);
  // Módulo trasero: caja del cargador con el techo escalonado.
  poner(g, perfil('tp-archer-mod', [[-4.7, 1.45], [-4.55, 1.05], [1.3, 1.05], [1.6, 1.4], [1.6, 2.3], [0.4, 2.75], [-4.3, 2.8], [-4.7, 2.5]], 2.9, 0.06,
    1.4), M.pintura);
  for (const s of [-1, 1]) {
    caja(g, M.liso, 0.03, 1.2, 0.9, s * 1.455, -2.6, 1.5);
    cajaP(g, M.pintura, 0.18, 2.4, 0.3, s * 1.52, -0.8, 2.3, 0, 0.12);
    marca(g, pais, numero('archer', pais), s, s * 1.46, -1.2, 1.7, 0.26);
  }
  for (const s of [-1, 1]) gato(g, M, s * 1.1, -4.35, 1.25);
  // Afuste y tubo en marcha (horizontal, sobre la cabina, con apoyo en el techo).
  const c = sub(g, 0, -2.4, 2.95);
  cajaP(c, M.pintura, 1.1, 2.2, 0.55, 0, -0.2, -0.3, 0, 0.1);
  for (const s of [-1, 1]) poner(c, cilY(0.11, 1.8, 12), M.liso, s * 0.33, 0.4, -0.12);
  canon(c, M, 'tp-archer', 10.9, 0.098, [5.0, 6.0], {freno: true, funda: false, sensor: false, manguito: 1.5});
  for (const s of [-1, 1]) barra(g, M.liso, V(s * 0.35, 3.6, zT), V(s * 0.12, 3.6, 2.88), 0.04);
  cajaP(g, M.liso, 0.4, 0.14, 0.08, 0, 3.6, 2.85, 0, 0.2);
  return normalizar(g, {artilleria: true, ruedas: true});
};

/**
 * 2S22 Bohdana (Kramatorsk, Ucrania), obús de 155 mm L/52 sobre camión KrAZ-6322 6×6 con cabina blindada de morro.
 * ≈ 12 m con el tubo, ≈ 2,6 m de ancho, ≈ 3,4 m de alto (estimado: no hay ficha publicada). Capó largo, cabina
 * blindada de ventanillas pequeñas, plataforma trasera con el afuste giratorio, tubo sobre la cabina en marcha y
 * pala de anclaje.
 */
const bohdana = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.64;
  const ys = [4.1, -0.55, -2.0];
  ejes(g, M, ys, R, 0.5, 0.98);
  bastidor(g, M, -3.4, 5.2, R + 0.18, 0.48, 0.32);
  guardabarrosEjes(g, M, 'bohdana', ys, R, 0.5, 0.98, [4.1]);
  const zT = cabina(g, M, 'bohdana', {yF: 5.25, largo: 3.4, ancho: 2.5, z0: 1.2, alto: 1.65, hMorro: 0.75, capo: 1.5, ret: 0.1, incl: 0.3,
    blindada: true});
  for (const s of [-1, 1]) cajaP(g, M.pintura, 0.55, 1.6, 0.06, s * 1.0, 4.4, 2 * R + 0.1, 0, 0.3);
  tras(g, M, 1.75, R + 0.5, 2.5);
  // Plataforma trasera elevada, afuste y tubo.
  cajaP(g, M.pintura, 2.5, 3.6, 0.4, 0, -1.4, R + 0.5, 1.2, 0.08);
  cajaP(g, M.pintura, 1.8, 1.8, 0.85, 0, -1.6, R + 0.9, 0, 0.08);
  obusMontado(g, M, 'bohdana', {y: -1.6, z: R + 1.75, largo: 8.9, apoyoY: 2.3, apoyoZ: zT + 0.15, escudo: [1.6, 0.06, 0.7]});
  pala(g, M, -3.45, R + 0.55, 2.0);
  for (const s of [-1, 1]) {
    gato(g, M, s * 1.15, 0.6, R + 0.55);
    marca(g, pais, numero('bohdana', pais), s, s * 1.26, -1.0, R + 0.72, 0.24);
  }
  return normalizar(g, {artilleria: true, ruedas: true});
};

/**
 * PCL-181 (Norinco), obús de 155 mm L/52 sobre camión 6×6 de cabina blindada adelantada; exportado como SH-15.
 * ≈ 10,5 m con el tubo, ≈ 2,55 m de ancho, ≈ 3,4 m de alto (estimado; ≈ 25 t). Cabina doble de cuatro puertas,
 * afuste trasero con escudo, tubo con evacuador y freno de boca sobre la cabina en marcha, pala y gatos. China,
 * Pakistán y Etiopía.
 */
const pcl181 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.6;
  const ys = [3.4, -0.6, -2.0];
  ejes(g, M, ys, R, 0.46, 0.98);
  bastidor(g, M, -3.3, 4.3, R + 0.18, 0.48, 0.3);
  guardabarrosEjes(g, M, 'pcl181', ys, R, 0.46, 0.98, [3.4]);
  const zT = cabina(g, M, 'pcl181', {yF: 4.45, largo: 2.7, ancho: 2.5, z0: 1.15, alto: 1.7, hMorro: 0.95, ret: 0.22, incl: 0.45, blindada: true,
    filas: 2});
  tras(g, M, 1.6, R + 0.45, 2.5);
  cajaP(g, M.pintura, 2.45, 3.3, 0.38, 0, -1.4, R + 0.45, 1.2, 0.08);
  cajaP(g, M.pintura, 1.7, 1.7, 0.9, 0, -1.55, R + 0.83, 0, 0.08);
  obusMontado(g, M, 'pcl181', {y: -1.55, z: R + 1.73, largo: 8.4, apoyoY: 1.95, apoyoZ: zT + 0.12, escudo: [1.9, 1.3, 0.75]});
  pala(g, M, -3.35, R + 0.5, 1.9);
  for (const s of [-1, 1]) {
    gato(g, M, s * 1.15, 0.7, R + 0.5);
    marca(g, pais, numero('pcl181', pais), s, s * 1.235, -1.0, R + 0.7, 0.22);
  }
  return normalizar(g, {artilleria: true, ruedas: true});
};

/** Camión lanzador: bastidor, ejes, guardabarros, cabina y lo de detrás de la cabina. Devuelve la altura del bastidor. */
const camionLanzador = (g: THREE.Object3D, M: Mats, clave: string, o: {ys: number[]; R: number; ar: number; via: number; cab: Cab;
  yFin: number; cubiertos?: number[]}) => {
  ejes(g, M, o.ys, o.R, o.ar, o.via);
  const zb = o.R + 0.18;
  bastidor(g, M, o.yFin, o.cab.yF - 0.2, zb, 0.48, 0.32);
  guardabarrosEjes(g, M, clave, o.ys, o.R, o.ar, o.via, o.cubiertos ?? o.ys.filter((y) => y > o.cab.yF - o.cab.largo));
  cabina(g, M, clave, o.cab);
  for (const s of [-1, 1]) {
    for (const y of o.ys.filter((y) => y > o.cab.yF - o.cab.largo)) cajaP(g, M.pintura, o.ar + 0.25, 1.5, 0.06, s * o.via, y, o.cab.z0 - 0.02, 0, 0.3);
  }
  tras(g, M, o.cab.yF - o.cab.largo - 0.15, zb + 0.3, o.cab.ancho);
  // Plataforma: chapa estriada sobre el bastidor (de la cabina a la popa), cofres laterales entre ejes, barra de
  // pilotos y defensa trasera.
  const yCab = o.cab.yF - o.cab.largo - 2.0;
  const largo = yCab - o.yFin;
  cajaP(g, M.pintura, o.cab.ancho - 0.1, largo, 0.1, 0, (yCab + o.yFin) / 2, zb + 0.3, 1.2, 0.2);
  caja(g, M.acero, o.cab.ancho - 0.3, largo - 0.2, 0.012, 0, (yCab + o.yFin) / 2, zb + 0.4);
  const traseros = o.ys.filter((y) => y < o.cab.yF - o.cab.largo).sort((a, b) => b - a);
  const libre = traseros.length ? traseros[0] + o.R + 0.3 : yCab;
  if (yCab - libre > 0.6) for (const s of [-1, 1]) {
    cajaP(g, M.pintura, 0.4, yCab - libre - 0.1, 0.5, s * (o.cab.ancho / 2 - 0.25), (yCab + libre) / 2, zb - 0.2, 1.0, 0.12);
    for (const k of [0.3, 0.7]) caja(g, M.acero, 0.02, 0.12, 0.04, s * (o.cab.ancho / 2 - 0.04), libre + (yCab - libre) * k, zb + 0.15);
  }
  cajaP(g, M.pavon, o.cab.ancho - 0.2, 0.12, 0.16, 0, o.yFin - 0.02, zb - 0.1, 0, 0.2);
  pilotos(g, M, o.cab.ancho / 2 - 0.25, o.yFin - 0.04, zb + 0.06);
  return zb;
};

/**
 * Torreta del lanzador: corona giratoria, cuna y pistones de elevación; devuelve el subgrupo de la cuna. En marcha,
 * como los MLRS reales, las bocas miran atrás (la torreta va girada media vuelta).
 */
const cunaLanzador = (g: THREE.Object3D, M: Mats, y: number, z: number, ancho: number, elev = 0.06) => {
  const t = sub(g, 0, y, z, 0, 0, Math.PI);
  poner(t, cilZ(0.8, 0.75, 0.2, 22), M.pavon);
  cajaP(t, M.pintura, ancho, 1.6, 0.35, 0, -0.3, 0.2, 0, 0.1);
  for (const s of [-1, 1]) barra(t, M.liso, V(s * ancho * 0.3, 0.6, 0.4), V(s * ancho * 0.3, 0.9, 0.62), 0.07, 10);
  return sub(t, 0, -1.2, 0.55, elev);
};

/**
 * K239 Chunmoo (Hanwha Aerospace), lanzacohetes múltiple sobre camión 8×8 de cabina blindada adelantada. ≈ 11 m,
 * ≈ 2,9 m de ancho, ≈ 3,3 m de alto (estimado). Dos contenedores de seis cohetes guiados de 239 mm (2 × 3) sobre
 * la torreta trasera. Corea del Sur, Emiratos, Arabia Saudí y Noruega; Polonia lo usa como Homar-K (pieza aparte).
 */
const chunmoo = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.6;
  const zb = camionLanzador(g, M, 'chunmoo', {ys: [4.4, 3.0, -1.1, -2.5], R, ar: 0.46, via: 1.08, yFin: -4.3,
    cab: {yF: 5.55, largo: 2.5, ancho: 2.75, z0: 1.3, alto: 1.75, hMorro: 0.95, ret: 0.25, incl: 0.45, blindada: true, filas: 2}});
  const cu = cunaLanzador(g, M, -1.9, zb + 0.32, 2.2);
  for (const s of [-1, 1]) contenedor(cu, M, {filas: 2, cols: 3, cal: 0.239, largo: 4.6, x: s * 0.6, y: -0.95, z: 0, tapas: '#3B3E33'});
  for (const s of [-1, 1]) {
    gato(g, M, s * 1.2, -3.9, zb + 0.2);
    marca(g, pais, numero('chunmoo', pais), s, s * 1.39, 4.1, 2.1, 0.2);
  }
  return normalizar(g, {tipo: 'lanzador', ruedas: true});
};

/**
 * Homar-K (WB Group / Hanwha), el Chunmoo coreano sobre el camión polaco Jelcz P882.57 8×8. ≈ 11,2 m, ≈ 2,55 m de
 * ancho, ≈ 3,4 m de alto (estimado). Cabina Jelcz más alta y de frente casi vertical, dos contenedores de seis cohetes
 * de 239 mm (o dos misiles CGR-080) y gatos traseros.
 */
const homarK = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.62;
  const zb = camionLanzador(g, M, 'homark', {ys: [4.5, 3.05, -1.15, -2.55], R, ar: 0.46, via: 1.0, yFin: -4.4,
    cab: {yF: 5.65, largo: 2.45, ancho: 2.5, z0: 1.35, alto: 1.85, hMorro: 1.05, ret: 0.15, incl: 0.25, blindada: true, filas: 1}});
  const cu = cunaLanzador(g, M, -2.0, zb + 0.32, 2.1);
  for (const s of [-1, 1]) contenedor(cu, M, {filas: 2, cols: 3, cal: 0.239, largo: 4.6, x: s * 0.6, y: -0.95, z: 0, tapas: '#3B3E33'});
  for (const s of [-1, 1]) {
    gato(g, M, s * 1.15, -4.0, zb + 0.2);
    marca(g, pais, numero('homark', pais), s, s * 1.265, 4.2, 2.2, 0.2);
  }
  return normalizar(g, {tipo: 'lanzador', ruedas: true});
};

/**
 * Pinaka (DRDO / Tata / L&T), lanzacohetes múltiple sobre Tatra T815 8×8. ≈ 12 m, ≈ 2,9 m de ancho, ≈ 3,3 m de alto
 * (estimado). Cabina Tatra adelantada, dos contenedores de seis cohetes de 214 mm (2 × 3) en la torreta trasera y
 * cuatro gatos estabilizadores. India y Armenia.
 */
const pinaka = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.62;
  const zb = camionLanzador(g, M, 'pinaka', {ys: [4.7, 3.3, -0.9, -2.3], R, ar: 0.46, via: 1.05, yFin: -4.6,
    cab: {yF: 5.85, largo: 2.25, ancho: 2.5, z0: 1.3, alto: 1.7, hMorro: 0.85, ret: 0.2, incl: 0.32}});
  const cu = cunaLanzador(g, M, -2.0, zb + 0.32, 2.1);
  for (const s of [-1, 1]) contenedor(cu, M, {filas: 2, cols: 3, cal: 0.214, largo: 5.0, x: s * 0.55, y: -1.15, z: 0, tapas: '#5B5F49'});
  for (const s of [-1, 1]) for (const y of [-4.2, 1.2]) gato(g, M, s * 1.2, y, zb + 0.2);
  for (const s of [-1, 1]) marca(g, pais, numero('pinaka', pais), s, s * 1.265, 4.45, 2.1, 0.2);
  return normalizar(g, {tipo: 'lanzador', ruedas: true});
};

/**
 * ASTROS II Mk6 (Avibras), lanzacohetes AV-LMU sobre Tatra 6×6 de cabina blindada adelantada. ≈ 9,5 m, ≈ 2,9 m de
 * ancho, ≈ 3,3 m de alto (estimado). Contenedor de 32 cohetes SS-30 de 127 mm (4 × 8) en la torreta trasera.
 * Brasil, Arabia Saudí, Irak, Malasia e Indonesia.
 */
const astros = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.62;
  const zb = camionLanzador(g, M, 'astros', {ys: [3.35, -1.15, -2.55], R, ar: 0.46, via: 1.05, yFin: -3.9,
    cab: {yF: 4.45, largo: 2.3, ancho: 2.5, z0: 1.3, alto: 1.75, hMorro: 0.9, ret: 0.25, incl: 0.35, blindada: true}});
  const cu = cunaLanzador(g, M, -2.0, zb + 0.32, 2.2);
  contenedor(cu, M, {filas: 4, cols: 8, cal: 0.127, largo: 3.9, y: -0.75, z: 0, tapas: '#43463A'});
  for (const s of [-1, 1]) {
    gato(g, M, s * 1.15, -3.55, zb + 0.2);
    marca(g, pais, numero('astros', pais), s, s * 1.265, 3.95, 2.05, 0.2);
  }
  return normalizar(g, {tipo: 'lanzador', ruedas: true});
};

/**
 * PHL-16 / PCH-191 (Norinco), lanzacohetes de gran calibre sobre camión 8×8 de cabina ancha. ≈ 12 m, ≈ 3,0 m de
 * ancho, ≈ 3,4 m de alto (estimado). Dos contenedores de cohetes de 370 mm (aquí 2 × 2 por contenedor; también admite
 * 2 × 5 de 300 mm o misiles Fire Dragon) en la torreta trasera.
 */
const phl16 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.63;
  const zb = camionLanzador(g, M, 'phl16', {ys: [4.85, 3.4, -0.95, -2.35], R, ar: 0.48, via: 1.12, yFin: -4.7,
    cab: {yF: 6.05, largo: 2.75, ancho: 2.95, z0: 1.3, alto: 1.8, hMorro: 0.95, ret: 0.3, incl: 0.5, blindada: true, filas: 2}});
  const cu = cunaLanzador(g, M, -1.8, zb + 0.32, 2.3);
  for (const s of [-1, 1]) contenedor(cu, M, {filas: 2, cols: 2, cal: 0.37, largo: 5.4, x: s * 0.63, y: -1.25, z: 0, tapas: '#3E4733'});
  for (const s of [-1, 1]) for (const y of [-4.3, 1.2]) gato(g, M, s * 1.25, y, zb + 0.2);
  for (const s of [-1, 1]) marca(g, pais, numero('phl16', pais), s, s * 1.49, 4.6, 2.1, 0.2);
  return normalizar(g, {tipo: 'lanzador', ruedas: true});
};

/**
 * KN-25 (Corea del Norte), lanzacohetes «superpesado» de 600 mm en su versión de ruedas 8×8 (desfiles de 2019–2023).
 * ≈ 12,5 m, ≈ 2,9 m de ancho, ≈ 3,6 m de alto (estimado por fotografías). Cuatro tubos sueltos (2 × 2) con sus
 * zunchos sobre la cuna trasera, cabina adelantada y gatos.
 */
const kn25 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.62;
  const zb = camionLanzador(g, M, 'kn25', {ys: [4.8, 3.4, -1.0, -2.4], R, ar: 0.46, via: 1.05, yFin: -4.6,
    cab: {yF: 5.95, largo: 2.3, ancho: 2.5, z0: 1.3, alto: 1.65, hMorro: 0.9, ret: 0.3, incl: 0.4}});
  const cu = cunaLanzador(g, M, -0.95, zb + 0.32, 2.1, 0.04);
  // Cuatro tubos de 600 mm sueltos, con zunchos y tapas.
  const r = 0.33;
  for (const s of [-1, 1]) for (const f of [0, 1]) {
    const x = s * 0.36;
    const z = r + f * (2 * r + 0.04);
    poner(cu, tuboY('tp-kn25', [[0, r * 0.9], [0.05, r], [6.9, r], [6.95, r * 0.9]], 18), M.liso, x, -2.3, z);
    // Boca (atrás en marcha): ánima oscura y aro; culata (hacia la cabina): tapa abombada; zunchos y cables.
    poner(cu, memo(`tp-anima${r}`, () => mergeAnima(r)), mat('tp-anima', () => new THREE.MeshStandardMaterial({color: '#0B0B0A', roughness: 1})),
      x, 4.66, z);
    poner(cu, memo('tp-aro-kn25', () => new THREE.TorusGeometry(r * 0.98, 0.03, 6, 20).rotateX(Math.PI / 2)), M.acero, x, 4.66, z);
    poner(cu, memo('tp-domo-kn25', () => new THREE.SphereGeometry(r * 0.9, 16, 5, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI).scale(1, 0.4, 1)),
      M.pavon, x, -2.31, z);
    for (const k of [0.4, 2.8, 5.6]) poner(cu, cilY(r * 1.05, 0.12, 18), M.pavon, x, -2.3 + k, z);
    barra(cu, M.negro, V(x + s * r * 1.02, -2.0, z), V(x + s * r * 1.02, 4.3, z), 0.016, 5);
  }
  repetir(cu, memo('tp-cancamo', () => new THREE.TorusGeometry(0.05, 0.016, 6, 10).rotateY(Math.PI / 2)), M.acero,
    [-1, 1].flatMap((sx) => [-1.5, 3.8].map((y) => [sx * 0.36, y, 4 * r + 0.08])));
  for (const s of [-1, 1]) for (const y of [-4.2, 1.2]) gato(g, M, s * 1.2, y, zb + 0.2);
  for (const s of [-1, 1]) marca(g, pais, numero('kn25', pais), s, s * 1.265, 4.6, 2.0, 0.2);
  return normalizar(g, {tipo: 'lanzador', ruedas: true});
};

// ── Catálogo ─────────────────────────────────────────────────────────────────────

type ArmaT = Arma & {sinonimos?: string[]};
const pieza = (clave: string, a: Omit<ArmaT, 'crear'>, f: (pais: string) => THREE.Group): [string, ArmaT] =>
  [clave, {...a, crear: nueva(f, a.origen)}];

export const ARMAS_TERRESTRES_PAISES: Record<string, ArmaT> = Object.fromEntries([
  // Carros de combate
  pieza('al-khalid', {nombre: 'Al-Khalid (carro de combate)', tipo: 'blindado', origen: 'PAK', paises: ['PAK'], metros: [10.07, 3.5, 2.3],
    sinonimos: ['al khalid', 'alkhalid', 'mbt-2000', 'mbt 2000', 'tanque pakistani', 'pakistani tank']}, alKhalid),
  pieza('vt-4', {nombre: 'VT-4 (carro de combate)', tipo: 'blindado', origen: 'CHN', paises: ['THA', 'PAK', 'NGA'], metros: [10.1, 3.5, 2.3],
    sinonimos: ['vt4', 'mbt-3000', 'mbt 3000', 'haider', 'tanque tailandes', 'thai tank']}, vt4),
  pieza('karrar', {nombre: 'Karrar (carro de combate)', tipo: 'blindado', origen: 'IRN', paises: ['IRN'], metros: [9.6, 3.7, 2.3],
    sinonimos: ['karar', 'karrar tank', 'tanque karrar', 'كرار']}, karrar),
  pieza('ariete', {nombre: 'C1 Ariete (carro de combate)', tipo: 'blindado', origen: 'ITA', paises: ['ITA'], metros: [9.67, 3.6, 2.5],
    sinonimos: ['c1 ariete', 'ariete tank', 'tanque italiano', 'italian tank']}, ariete),
  pieza('ztz-15', {nombre: 'ZTZ-15 / Type 15 (carro ligero)', tipo: 'blindado', origen: 'CHN', paises: ['CHN', 'BGD'], metros: [9.2, 3.3, 2.5],
    sinonimos: ['type 15', 'tipo 15', 'ztz15', 'vt-5', 'vt5', 'tanque ligero chino', 'chinese light tank']}, ztz15),
  pieza('kaplan-mt', {nombre: 'Kaplan MT / Harimau (carro medio)', tipo: 'blindado', origen: 'TUR', paises: ['TUR', 'IDN'], metros: [9.2, 3.2, 2.7],
    sinonimos: ['kaplan', 'kaplan mt', 'harimau', 'modern medium weight tank', 'mmwt', 'tanque harimau']}, kaplanMT),
  pieza('m10-booker', {nombre: 'M10 Booker (carro de apoyo)', tipo: 'blindado', origen: 'USA', paises: ['USA'], metros: [9.4, 3.4, 2.9],
    sinonimos: ['m10', 'booker', 'mobile protected firepower', 'mpf']}, booker),
  pieza('centauro-ii', {nombre: 'Centauro II (cazacarros 8×8)', tipo: 'blindado', origen: 'ITA', paises: ['ITA', 'BRA'], metros: [9.9, 3.12, 2.7],
    sinonimos: ['centauro', 'centauro 2', 'vrc-105', 'b1 centauro']}, centauro2),
  // Combate de infantería y transportes de cadenas
  pieza('cv90', {nombre: 'CV90 (vehículo de combate de infantería)', tipo: 'blindado', origen: 'SWE',
    paises: ['SWE', 'NOR', 'DNK', 'FIN', 'NLD', 'EST', 'CHE', 'CZE', 'SVK', 'LTU', 'UKR'], metros: [6.55, 3.1, 2.7],
    sinonimos: ['cv9040', 'cv9035', 'cv9030', 'strf 9040', 'stridsfordon 90', 'combat vehicle 90']}, cv90),
  pieza('pizarro', {nombre: 'Pizarro / ASCOD (vehículo de combate de infantería)', tipo: 'blindado', origen: 'ESP', paises: ['ESP', 'AUT'],
    metros: [6.83, 3.15, 2.65], sinonimos: ['ascod', 'ulan', 'vcr pizarro', 'pizarro ifv']}, pizarro),
  pieza('redback', {nombre: 'AS21 Redback (vehículo de combate de infantería)', tipo: 'blindado', origen: 'KOR', paises: ['AUS'],
    metros: [7.4, 3.6, 3.3], sinonimos: ['as21', 'as-21', 'redback ifv']}, redback),
  pieza('zbd-04a', {nombre: 'ZBD-04A (vehículo de combate de infantería)', tipo: 'blindado', origen: 'CHN', paises: ['CHN'], metros: [7.2, 3.2, 2.5],
    sinonimos: ['zbd-04', 'zbd04', 'type 04', 'tipo 04', 'vci chino', 'chinese ifv']}, zbd04),
  pieza('ampv', {nombre: 'AMPV M1283 (transporte blindado)', tipo: 'blindado', origen: 'USA', paises: ['USA'], metros: [6.9, 3.6, 2.9],
    sinonimos: ['m1283', 'armored multi-purpose vehicle', 'sustituto del m113']}, ampv),
  pieza('namer', {nombre: 'Namer (transporte blindado pesado)', tipo: 'blindado', origen: 'ISR', paises: ['ISR'], metros: [7.45, 3.75, 2.7],
    sinonimos: ['namer apc', 'tigre', 'leopardo israeli', 'נמר']}, namer),
  pieza('acv-15', {nombre: 'ACV-15 (vehículo de combate de infantería)', tipo: 'blindado', origen: 'TUR', paises: ['TUR', 'MYS', 'PHL', 'ARE', 'JOR'],
    metros: [5.26, 2.82, 2.62], sinonimos: ['acv15', 'aifv', 'fnss acv', 'adnan']}, acv15),
  pieza('bmpt', {nombre: 'BMPT Terminator (vehículo de apoyo a carros)', tipo: 'blindado', origen: 'RUS', paises: ['RUS', 'DZA', 'KAZ'],
    metros: [7.2, 3.46, 3.37], sinonimos: ['terminator', 'bmpt-72', 'terminator 2', 'object 199', 'рамка']}, bmpt),
  // Blindados de ruedas
  pieza('rosomak', {nombre: 'KTO Rosomak (blindado 8×8)', tipo: 'blindado', origen: 'POL', paises: ['POL'], metros: [7.7, 2.8, 2.9],
    sinonimos: ['kto rosomak', 'rosomak-l', 'patria amv', 'amv', 'wolverine']}, rosomak),
  pieza('guarani', {nombre: 'VBTP-MR Guarani (blindado 6×6)', tipo: 'blindado', origen: 'BRA', paises: ['BRA', 'ARG', 'PHL'], metros: [6.91, 2.7, 2.34],
    sinonimos: ['vbtp', 'vbtp-mr', 'guarani 6x6', 'blindado brasileño']}, guarani),
  pieza('anoa', {nombre: 'Pindad Anoa (blindado 6×6)', tipo: 'blindado', origen: 'IDN', paises: ['IDN'], metros: [6.0, 2.5, 2.2],
    sinonimos: ['anoa 6x6', 'pindad anoa', 'apc indonesio']}, anoa),
  pieza('lav-6', {nombre: 'LAV 6.0 (blindado 8×8)', tipo: 'blindado', origen: 'CAN', paises: ['CAN', 'SAU'], metros: [7.0, 2.8, 3.0],
    sinonimos: ['lav 6', 'lav6', 'lav iii', 'lav-iii', 'lav 700', 'lav-25', 'light armoured vehicle']}, lav6),
  pieza('cm-34', {nombre: 'CM-34 Yunpao (blindado 8×8)', tipo: 'blindado', origen: 'TWN', paises: ['TWN'], metros: [7.0, 2.7, 3.0],
    sinonimos: ['cm34', 'yunpao', 'cm-32', 'clouded leopard', 'leopardo nebuloso', '雲豹']}, cm34),
  pieza('stryker', {nombre: 'M1126 Stryker (blindado 8×8)', tipo: 'blindado', origen: 'USA', paises: ['USA', 'THA', 'UKR'], metros: [6.95, 2.72, 2.64],
    sinonimos: ['m1126', 'stryker icv', 'icv']}, stryker),
  pieza('eitan', {nombre: 'Eitan (blindado 8×8)', tipo: 'blindado', origen: 'ISR', paises: ['ISR'], metros: [8.0, 3.0, 2.8],
    sinonimos: ['eitan apc', 'איתן']}, eitan),
  pieza('btr-82a', {nombre: 'BTR-82A (blindado 8×8)', tipo: 'blindado', origen: 'RUS', paises: ['RUS', 'BLR', 'KAZ', 'SYR'], metros: [7.65, 2.9, 2.8],
    sinonimos: ['btr', 'btr-82', 'btr82', 'btr-80', 'btr80', 'бтр-82а']}, btr82a),
  pieza('kozak-2', {nombre: 'Kozak-2 (blindado MRAP 4×4)', tipo: 'blindado', origen: 'UKR', paises: ['UKR'], metros: [6.0, 2.5, 2.7],
    sinonimos: ['kozak', 'kozak 2', 'kozak-2m1', 'cosaco', 'mrap ucraniano']}, kozak),
  // Artillería autopropulsada
  pieza('krab', {nombre: 'AHS Krab (obús autopropulsado)', tipo: 'blindado', origen: 'POL', paises: ['POL', 'UKR'], metros: [12.05, 3.58, 3.1],
    sinonimos: ['ahs krab', 'cangrejo', 'obus polaco']}, krab),
  pieza('msta-s', {nombre: '2S19 Msta-S (obús autopropulsado)', tipo: 'blindado', origen: 'RUS', paises: ['RUS', 'BLR', 'UKR', 'VEN', 'GEO', 'ETH', 'AZE'],
    metros: [11.92, 3.58, 2.99], sinonimos: ['2s19', 'msta', 'msta-sm', '2s19m2', 'obus ruso']}, mstaS),
  pieza('m109a7', {nombre: 'M109A7 Paladin (obús autopropulsado, familia M109)', tipo: 'blindado', origen: 'USA',
    paises: ['USA', 'SAU', 'EGY', 'TWN', 'THA', 'BRA', 'GRC'], metros: [9.7, 3.6, 3.3],
    sinonimos: ['m109', 'paladin', 'm109a6', 'm109a5', 'obus m109']}, m109a7),
  pieza('t-155-firtina', {nombre: 'T-155 Fırtına (obús autopropulsado)', tipo: 'blindado', origen: 'TUR', paises: ['TUR', 'AZE'], metros: [12.0, 3.4, 2.73],
    sinonimos: ['firtina', 'fırtına', 't-155', 't155', 'tormenta', 'firtina ii']}, firtina),
  pieza('koksan', {nombre: 'M1989 Koksan (cañón autopropulsado de 170 mm)', tipo: 'blindado', origen: 'PRK', paises: ['PRK', 'IRN'],
    metros: [12.5, 3.3, 3.0], sinonimos: ['m1989', 'm-1989', 'm1978', 'koksan gun', 'cañon norcoreano']}, koksan),
  pieza('archer', {nombre: 'Archer FH77BW L52 (obús sobre ruedas)', tipo: 'blindado', origen: 'SWE', paises: ['SWE', 'GBR', 'UKR'],
    metros: [14.1, 3.0, 3.3], sinonimos: ['fh77bw', 'fh-77bw', 'archer artillery', 'obus sueco']}, archer),
  pieza('bohdana', {nombre: '2S22 Bohdana (obús sobre ruedas)', tipo: 'blindado', origen: 'UKR', paises: ['UKR'], metros: [12.0, 2.6, 3.4],
    sinonimos: ['2s22', 'bogdana', 'bohdana howitzer', 'obus ucraniano', 'богдана']}, bohdana),
  pieza('pcl-181', {nombre: 'PCL-181 (obús sobre ruedas)', tipo: 'blindado', origen: 'CHN', paises: ['CHN', 'PAK', 'ETH'], metros: [10.5, 2.55, 3.4],
    sinonimos: ['pcl181', 'sh-15', 'sh15', 'obus chino']}, pcl181),
  // Lanzacohetes
  pieza('tos-1a', {nombre: 'TOS-1A Solntsepyok (lanzacohetes termobárico)', tipo: 'lanzador', origen: 'RUS',
    paises: ['RUS', 'DZA', 'SAU', 'IRQ', 'AZE', 'KAZ', 'ARM'], metros: [9.5, 3.6, 2.6],
    sinonimos: ['tos-1', 'tos1a', 'solntsepyok', 'solntsepek', 'buratino', 'termobarico']}, tos1a),
  pieza('chunmoo', {nombre: 'K239 Chunmoo (lanzacohetes múltiple)', tipo: 'lanzador', origen: 'KOR', paises: ['KOR', 'ARE', 'SAU', 'NOR'],
    metros: [11.0, 2.9, 3.3], sinonimos: ['k239', 'chunmoo mlrs', 'trueno celestial', '천무']}, chunmoo),
  pieza('homar-k', {nombre: 'Homar-K (lanzacohetes múltiple)', tipo: 'lanzador', origen: 'POL', paises: ['POL'], metros: [11.2, 2.55, 3.4],
    sinonimos: ['homar k', 'homar', 'langosta', 'k239 polaco']}, homarK),
  pieza('pinaka', {nombre: 'Pinaka (lanzacohetes múltiple)', tipo: 'lanzador', origen: 'IND', paises: ['IND', 'ARM'], metros: [12.0, 2.9, 3.3],
    sinonimos: ['pinaka mlrs', 'pinaka mk ii', 'lanzacohetes indio']}, pinaka),
  pieza('astros-ii', {nombre: 'ASTROS II (lanzacohetes múltiple)', tipo: 'lanzador', origen: 'BRA', paises: ['BRA', 'SAU', 'IRQ', 'MYS', 'IDN'],
    metros: [9.5, 2.9, 3.3], sinonimos: ['astros', 'astros 2', 'astros mk6', 'av-lmu', 'lanzacohetes brasileño']}, astros),
  pieza('phl-16', {nombre: 'PHL-16 (lanzacohetes de gran calibre)', tipo: 'lanzador', origen: 'CHN', paises: ['CHN'], metros: [12.0, 3.0, 3.4],
    sinonimos: ['phl16', 'pch-191', 'pch191', 'lanzacohetes chino']}, phl16),
  pieza('kn-25', {nombre: 'KN-25 (lanzacohetes de 600 mm)', tipo: 'lanzador', origen: 'PRK', paises: ['PRK'], metros: [12.5, 2.9, 3.6],
    sinonimos: ['kn25', 'kn 25', '600 mm', 'super-large mlrs', 'lanzacohetes norcoreano']}, kn25),
]);

/**
 * Herramientas de este módulo para src/armas-paises-huecos.ts (sistemas propios de los países con menos cobertura):
 * cascos de ruedas lofteados, ejes, cabinas de camión, obuses montados, torres de VCI y cascos K9/ASCOD.
 */
export const KIT_TERRESTRE = {anillo, cuerpo, ejes, faldillas, trampilla, ventana, periscopios, autocanon, modulo, radarPlano, cabina, bastidor,
  guardabarrosEjes, tras, gato, cromado, contenedor, obusMontado, pala, torreVCI, tren6, cascoASCOD, cascoK9, detallesRuedas, camionLanzador,
  cunaLanzador};
