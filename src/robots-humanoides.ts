// Robots humanoides del catálogo 3D (pestaña Objetos, tema «Robots humanoides»): Tesla Optimus Gen 2, Boston Dynamics
// Atlas eléctrico, Figure 02, Agility Digit, Unitree H1 y G1, 1X NEO, Apptronik Apollo y UBTECH Walker S1.
// Un solo esqueleto paramétrico (puntos de articulación por fracción de la altura, con pose de pie natural: rodillas y
// codos algo flexionados) y, por robot, su altura publicada, sus colores, su cabeza, sus manos y sus piernas. Todos con
// los mismos 9 conjuntos (Head, Neck, Torso and battery, Hips, Arms, Hands, Legs, Feet, Actuators), así el despiece, los
// rayos X y la Ilustración («Anatomía exacta») los tratan igual. Solo primitivas que la Ilustración dibuja tal cual:
// cilindros (rectos o cónicos, girados), esferas, barras, tornos y extrusiones sin bisel.
// Cifras: la altura y la masa de cada ficha son las del fabricante (o, si no las publica, las marcadas «estimado»);
// las proporciones de cada pieza salen de fotos de prensa, ±10 %, y el interior no es público: esquemático.
import * as THREE from 'three';
import {M, Pieza} from './ferrocarriles-historicos';
import type {ObjetoTecnico} from './objetos-tecnicos';

type V3 = [number, number, number];
type Mat = THREE.Material;

const Y = new THREE.Vector3(0, 1, 0);
/** Tronco de cono entre dos puntos (radio ra en a, rb en b): eslabones de brazos y piernas. */
const seg = (p: Pieza, m: Mat, a: V3, b: V3, ra: number, rb = ra, n = 22) => {
  const va = new THREE.Vector3(...a);
  const d = new THREE.Vector3(...b).sub(va);
  const largo = d.length();
  if (largo < 1e-5) return;
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.clone().normalize()), 'ZYX');
  p.add(m, new THREE.CylinderGeometry(rb, ra, largo, n, 1), va.addScaledVector(d, 0.5).toArray() as V3, [e.x, e.y, e.z]);
};
const bola = (p: Pieza, m: Mat, c: V3, r: number) => p.add(m, new THREE.SphereGeometry(r, 26, 18), c);
/** Disco (articulación) de eje x, y o z. */
const disco = (p: Pieza, m: Mat, c: V3, r: number, grueso: number, eje: 'x' | 'y' | 'z') => p.cil(m, r, grueso, c, eje, 28);
/** Banda curva (visor): sector de cilindro vertical de radio r, centrado al frente (−y), `ang` radianes de arco. */
const banda = (p: Pieza, m: Mat, c: V3, r: number, alto: number, ang: number, r2 = r) =>
  // CylinderGeometry: x = r·sin θ, z = r·cos θ; tras girar −90° en x, la z de la geometría pasa a −y (el frente).
  p.add(m, new THREE.CylinderGeometry(r2, r, alto, 40, 1, true, -ang / 2, ang), c, [Math.PI / 2, 0, 0]);
/** Perfil lateral (y, z) suavizado y extruido a lo ancho (x): torso, pelvis, carcasas de muslo. */
const perfilLateral = (p: Pieza, m: Mat, pts: [number, number][], ancho: number, cx = 0) => {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  s.splineThru(pts.slice(1).concat([pts[0]]).map(([u, v]) => new THREE.Vector2(u, v)));
  const g = new THREE.ExtrudeGeometry(s, {depth: ancho, bevelEnabled: false, curveSegments: 10});
  g.translate(0, 0, -ancho / 2);
  // (X, Y, Z) de la forma → (y, z, x) del mundo.
  g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1));
  p.add(m, g, [cx, 0, 0]);
};
/** Perfil frontal (x, z) suavizado y extruido en profundidad (y), con su cara delantera en y = y0 − grueso. */
const perfilFrontal = (p: Pieza, m: Mat, pts: [number, number][], grueso: number, y0: number) => {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  s.splineThru(pts.slice(1).concat([pts[0]]).map(([u, v]) => new THREE.Vector2(u, v)));
  const g = new THREE.ExtrudeGeometry(s, {depth: grueso, bevelEnabled: false, curveSegments: 10});
  // (X, Y, Z) → (x, z, −y).
  g.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1));
  p.add(m, g, [0, y0, 0]);
};
const mezcla = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mas = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

type Cabeza = 'optimus' | 'atlas' | 'figure' | 'digit' | 'h1' | 'g1' | 'neo' | 'apollo' | 'walker';
type Manos = 'cinco' | 'tres' | 'muñon' | 'pinza';
export type Diseno = {
  /** Altura de pie (m). */
  H: number;
  cabeza: Cabeza;
  manos: Manos;
  /** Piernas de ave (Digit): la articulación visible dobla hacia atrás. */
  inversas?: boolean;
  /** Proporciones (fracción de H) que cambian de un robot a otro. */
  hombroX?: number;
  caderaX?: number;
  pecho?: number;
  grosor?: number;
  cabezaAlto?: number;
  /** Altura de los hombros (fracción de H; Digit los lleva altos, casi sin cuello). */
  hombroZ?: number;
  /** Colores: carcasa, segunda carcasa (pecho, muslos), articulaciones, visor/cara y acento (luces). */
  c: {carcasa: string; segunda: string; junta: string; visor: string; acento?: string; rugCarcasa?: number};
  /** Forma del torso: escudo con pecho en V (Optimus, Walker), estrecho (Figure), caja (Digit), compacto (Atlas),
   *  delgado con la estructura a la vista (H1, G1), acolchado (NEO) o ancho (Apollo). */
  torso: 'escudo' | 'estrecho' | 'caja' | 'compacto' | 'delgado' | 'acolchado' | 'ancho';
  /** Altura de la cadera (fracción de H): piernas largas (H1) o cortas (Atlas). */
  caderaZ?: number;
  /** Motores grandes a la vista en cadera y rodilla (Unitree), factor de radio. */
  motores?: number;
  /** Grosor de los brazos (fracción de H, defecto 0,03). */
  brazo?: number;
  /** Dedos de los pies articulados (Optimus Gen 2). */
  dedosPie?: boolean;
};

const brillo = (color: string) => new THREE.MeshPhysicalMaterial({color, emissive: color, emissiveIntensity: 1.1, roughness: 0.3});
const metal = (color: string, rug = 0.32) => new THREE.MeshPhysicalMaterial({color, roughness: rug, metalness: 0.75, clearcoat: 0.3, clearcoatRoughness: 0.3});

/** Construye un humanoide de pie (z arriba, frente hacia −y). */
export const humanoide = (d: Diseno) => () => {
  const p = new Pieza();
  const H = d.H;
  const k = (f: number) => f * H;
  const carcasa = M.pintura(d.c.carcasa, d.c.rugCarcasa ?? 0.26);
  const segunda = M.pintura(d.c.segunda, 0.3);
  const junta = metal(d.c.junta);
  const visor = M.pintura(d.c.visor, 0.08);
  const acento = brillo(d.c.acento ?? '#7FD8FF');
  const hx = k(d.hombroX ?? 0.118);
  const cx = k(d.caderaX ?? 0.056);
  const gr = d.grosor ?? 1;
  const pecho = k(d.pecho ?? 0.07);
  // Cotas de las articulaciones (fracción de la altura, antropometría de Drillis y Contini adaptada a robot, ±10 %).
  const zTob = k(0.05);
  const zRod = zTob + (k(d.caderaZ ?? 0.505) - zTob) * 0.5;
  const zCad = k(d.caderaZ ?? 0.505);
  const zCin = zCad + k(0.095);
  const zHom = k(d.hombroZ ?? 0.815);
  const zCodo = k(0.625);
  const zMun = k(0.47);
  const altoCab = k(d.cabezaAlto ?? 0.13);
  // La cabeza remata la altura publicada: su base, justo debajo.
  const zCuello = H - altoCab;

  for (const s of [-1, 1]) {
    // ── Pierna: cadera → rodilla → tobillo, con las rodillas algo flexionadas (postura de equilibrio de estos robots).
    const cad: V3 = [s * cx, 0, zCad];
    const rod: V3 = d.inversas ? [s * cx * 1.05, -k(0.075), k(0.33)] : [s * cx * 1.04, -k(0.022), zRod];
    const talon: V3 = [s * cx * 1.05, k(0.05), k(0.12)];
    const tob: V3 = d.inversas ? [s * cx * 1.08, -k(0.005), zTob] : [s * cx * 1.08, k(0.004), zTob];
    const rMuslo = k(0.042) * gr;
    const rPierna = k(0.033) * gr;
    p.enParte('Legs', () => {
      // Muslo: núcleo y carcasa que lo envuelve (más gruesa arriba, como los muslos de estos robots).
      seg(p, segunda, mezcla(cad, rod, 0.08), mezcla(cad, rod, 0.86), rMuslo, rMuslo * 0.72);
      seg(p, carcasa, mezcla(cad, rod, 0.12), mezcla(cad, rod, 0.62), rMuslo * 1.12, rMuslo * 0.95);
      if (d.inversas) {
        seg(p, segunda, mezcla(rod, talon, 0.1), mezcla(rod, talon, 0.9), rPierna, rPierna * 0.7);
        seg(p, carcasa, mezcla(talon, tob, 0.05), mezcla(talon, tob, 0.9), rPierna * 0.62, rPierna * 0.5);
      } else {
        // Espinilla: pantorrilla con el actuador lineal detrás (su bulto) y la tibia delante.
        seg(p, segunda, mezcla(rod, tob, 0.1), mezcla(rod, tob, 0.9), rPierna, rPierna * 0.62);
        seg(p, carcasa, mas(mezcla(rod, tob, 0.12), [0, k(0.012), 0]), mas(mezcla(rod, tob, 0.55), [0, k(0.008), 0]), rPierna * 1.05, rPierna * 0.8);
        seg(p, carcasa, mas(mezcla(rod, tob, 0.12), [0, -k(0.012), 0]), mas(mezcla(rod, tob, 0.8), [0, -k(0.008), 0]), rPierna * 0.7, rPierna * 0.5);
      }
    });
    p.enParte('Actuators', () => {
      const mo = d.motores ?? 1;
      disco(p, junta, mas(cad, [s * k(0.012) * (mo - 1), 0, 0]), k(0.036) * gr * mo, k(0.05) * Math.max(1, mo * 0.9), 'x');
      disco(p, junta, rod, k(0.03) * gr * mo, k(0.05) * gr, 'x');
      // Motor del muslo a la vista (Unitree: el gran actuador de la rodilla va arriba, junto a la cadera).
      if (mo > 1) disco(p, junta, mas(mezcla(cad, rod, 0.35), [s * k(0.03), 0, 0]), k(0.034) * mo, k(0.03), 'x');
      if (d.inversas) disco(p, junta, talon, k(0.022), k(0.04), 'x');
      disco(p, junta, tob, k(0.019), k(0.04), 'x');
    });
    p.enParte('Feet', () => {
      const L = k(d.cabeza === 'g1' ? 0.17 : 0.145);
      const A = k(0.055);
      const resto = d.dedosPie ? 0.74 : 1;
      const yB = tob[1] + L * 0.3;
      const yJ = yB - L * resto;
      const yF = yB - L;
      const xf = tob[0] + s * k(0.004);
      // Pie de robot: placa plana (suela) con el bloque del tobillo encima; la puntera es un segmento aparte si
      // los dedos están articulados (Optimus Gen 2).
      p.caja(segunda, A, yB - yJ, k(0.012), [xf, (yB + yJ) / 2, k(0.006)]);
      p.caja(carcasa, A * 0.82, (yB - yJ) * 0.7, k(0.01), [xf, yB - (yB - yJ) * 0.38, k(0.017)]);
      seg(p, junta, [xf, tob[1], k(0.022)], [xf, tob[1], tob[2]], k(0.018), k(0.015), 16);
      if (d.dedosPie) {
        disco(p, junta, [xf, yJ - k(0.003), k(0.009)], k(0.007), A * 0.9, 'x');
        const l = yJ - k(0.006) - yF;
        p.caja(segunda, A * 0.94, l, k(0.011), [xf, yF + l / 2, k(0.0055)]);
      }
    });

    // ── Brazo: hombro → codo → muñeca, colgando con el codo algo doblado y la mano delante del muslo.
    const hom: V3 = [s * hx, 0, zHom];
    const codo: V3 = [s * (hx + k(0.012)), k(0.03), zCodo];
    const mun: V3 = [s * (hx + k(0.002)), -k(0.03), zMun];
    const rBrazo = k(d.brazo ?? 0.03) * gr;
    p.enParte('Arms', () => {
      seg(p, carcasa, mezcla(hom, codo, 0.12), mezcla(hom, codo, 0.85), rBrazo, rBrazo * 0.85);
      seg(p, segunda, mezcla(codo, mun, 0.1), mezcla(codo, mun, 0.9), rBrazo * 0.88, rBrazo * 0.62);
      // Carcasa del hombro (cúpula sobre la articulación).
      bola(p, carcasa, mas(hom, [s * k(0.004), 0, k(0.004)]), k(0.033) * gr);
    });
    p.enParte('Actuators', () => {
      disco(p, junta, mas(hom, [-s * k(0.026), 0, 0]), k(0.034) * gr, k(0.022), 'x');
      disco(p, junta, codo, k(0.024) * gr, k(0.046) * gr, 'x');
      disco(p, junta, mun, k(0.017), k(0.03), 'y');
    });
    p.enParte('Hands', () => mano(p, d.manos, mun, s, k, {carcasa, segunda, junta, visor}));
  }

  // ── Pelvis y cintura.
  p.enParte('Hips', () => {
    perfilFrontal(p, segunda, [[-cx - k(0.028), zCad + k(0.035)], [-cx * 0.35, zCad - k(0.035)], [cx * 0.35, zCad - k(0.035)], [cx + k(0.028), zCad + k(0.035)],
      [cx + k(0.03), zCin + k(0.01)], [-cx - k(0.03), zCin + k(0.01)]], pecho * 1.15, pecho * 0.58);
    seg(p, junta, [0, 0, zCin - k(0.01)], [0, 0, zCin + k(0.04)], k(0.05), k(0.05));
  });

  // ── Torso: perfil lateral (pecho que sale, espalda con la batería) extruido, y el panel del pecho.
  p.enParte('Torso and battery', () => torso(p, d, {hx, pecho, zCin, zHom, k}, {carcasa, segunda, junta, visor, acento}));
  p.enParte('Neck', () => seg(p, junta, [0, 0, zHom], [0, k(0.004), zCuello + k(0.01)], k(0.024), k(0.021)));
  p.enParte('Head', () => cabeza(p, d, zCuello, altoCab, k, {carcasa, segunda, visor, acento}));
  return p.grupo(H, {tipo: 'tecnico'});
};

type Mats = {carcasa: Mat; segunda: Mat; junta: Mat; visor: Mat};

/** Torso de cada robot: lo que más cambia su silueta después de la cabeza. */
const torso = (p: Pieza, d: Diseno, c: {hx: number; pecho: number; zCin: number; zHom: number; k: (f: number) => number}, m: Mats & {acento: Mat}) => {
  const {hx, pecho, zCin, zHom, k} = c;
  const w = hx - k(0.025);
  const silueta = (mat: Mat, cintura: number, hombro: number, fondo: number, y0: number, alto = 0.035) =>
    perfilFrontal(p, mat, [[-w * cintura, zCin], [w * cintura, zCin], [w * (cintura + 0.18), zCin + k(0.07)], [w * hombro, zHom - k(0.06)], [w * hombro * 0.92, zHom + k(0.02)],
      [w * 0.35, zHom + k(alto)], [-w * 0.35, zHom + k(alto)], [-w * hombro * 0.92, zHom + k(0.02)], [-w * hombro, zHom - k(0.06)], [-w * (cintura + 0.18), zCin + k(0.07)]], fondo, y0);
  const panelV = (mat: Mat, ancho: number) => perfilFrontal(p, mat, [[-w * ancho, zHom - k(0.005)], [w * ancho, zHom - k(0.005)], [w * ancho * 0.87, zHom - k(0.09)],
    [w * 0.35, zCin + k(0.055)], [-w * 0.35, zCin + k(0.055)], [-w * ancho * 0.87, zHom - k(0.09)]], k(0.012), -pecho * 0.98);
  const bateria = (ancho: number) => p.caja(m.segunda, w * 2 * ancho, k(0.03), k(0.13), [0, pecho * 1.0, (zCin + zHom) / 2]);
  switch (d.torso) {
    case 'escudo':
      silueta(m.carcasa, 0.62, 1, pecho * 1.9, pecho * 0.95);
      panelV(m.segunda, 0.92);
      bateria(0.66);
      if (d.c.acento) p.caja(m.acento, w * 0.6, k(0.004), k(0.008), [0, -pecho * 1.12, zHom - k(0.06)]);
      break;
    case 'estrecho':
      // Figure 02: torso estrecho y alto, negro mate, con un panel liso al frente y la batería integrada.
      silueta(m.carcasa, 0.52, 0.86, pecho * 1.8, pecho * 0.9);
      perfilFrontal(p, m.segunda, [[-w * 0.5, zHom - k(0.02)], [w * 0.5, zHom - k(0.02)], [w * 0.42, zCin + k(0.05)], [-w * 0.42, zCin + k(0.05)]], k(0.01), -pecho * 0.92);
      p.caja(m.acento, w * 0.5, k(0.003), k(0.004), [0, -pecho * 0.92 - k(0.011), zHom - k(0.03)]);
      bateria(0.5);
      break;
    case 'caja':
      // Digit: torso caja ancha, más alta que honda, con la «cara» de luces en lo alto del pecho.
      p.caja(m.carcasa, w * 2.05, pecho * 2.1, zHom - zCin + k(0.04), [0, 0, (zCin + zHom) / 2 + k(0.01)]);
      p.caja(m.segunda, w * 1.7, k(0.01), (zHom - zCin) * 0.55, [0, -pecho * 1.05 - k(0.005), zCin + (zHom - zCin) * 0.45]);
      p.caja(m.visor, w * 1.2, k(0.006), k(0.05), [0, -pecho * 1.05 - k(0.003), zHom - k(0.02)]);
      for (const s of [-1, 1]) p.cil(m.acento, k(0.011), k(0.004), [s * w * 0.32, -pecho * 1.05 - k(0.007), zHom - k(0.02)], 'y', 20);
      break;
    case 'compacto':
      // Atlas eléctrico: tronco gris compacto y redondeado (torno), cintura giratoria a la vista.
      p.torno(m.carcasa, [[w * 0.55, 0], [w * 0.78, k(0.06)], [w * 0.95, (zHom - zCin) * 0.62], [w * 0.88, zHom - zCin + k(0.01)], [w * 0.4, zHom - zCin + k(0.045)], [0, zHom - zCin + k(0.05)]],
        [0, 0, zCin], 40);
      p.cil(m.segunda, w * 0.62, k(0.03), [0, 0, zCin + k(0.005)], 'z', 36);
      p.caja(m.segunda, w * 1.1, k(0.04), k(0.12), [0, w * 0.82, (zCin + zHom) / 2]);
      break;
    case 'delgado': {
      // Unitree H1 / G1: torso estrecho, la estructura y los motores a la vista.
      silueta(m.carcasa, 0.48, 0.82, pecho * 1.7, pecho * 0.85);
      p.caja(m.segunda, w * 0.9, k(0.01), (zHom - zCin) * 0.6, [0, -pecho * 0.85 - k(0.005), zCin + (zHom - zCin) * 0.5]);
      for (const s of [-1, 1]) p.barra(m.junta, [s * w * 0.55, -pecho * 0.86, zCin + k(0.02)], [s * w * 0.8, -pecho * 0.86, zHom - k(0.03)], k(0.006), 10);
      p.cil(m.junta, w * 0.4, k(0.035), [0, 0, zCin + k(0.01)], 'z', 28);
      break;
    }
    case 'acolchado':
      // NEO: cuerpo de tela acolchada, redondo, con costuras horizontales (anillos).
      p.torno(m.carcasa, [[w * 0.62, 0], [w * 0.8, k(0.05)], [w * 0.92, (zHom - zCin) * 0.6], [w * 0.86, zHom - zCin], [w * 0.45, zHom - zCin + k(0.04)], [0, zHom - zCin + k(0.045)]],
        [0, 0, zCin], 40);
      for (const t of [0.25, 0.5, 0.75]) p.add(m.segunda, new THREE.TorusGeometry(w * (0.8 + 0.12 * Math.sin(t * Math.PI)), k(0.004), 8, 40), [0, 0, zCin + (zHom - zCin) * t]);
      break;
    case 'ancho':
      // Apollo: tronco ancho y redondeado, pecho blanco con el panel oscuro y la franja de color de Apptronik.
      silueta(m.carcasa, 0.78, 1.06, pecho * 2.0, pecho * 1.0, 0.045);
      perfilFrontal(p, m.segunda, [[-w * 0.72, zHom - k(0.02)], [w * 0.72, zHom - k(0.02)], [w * 0.6, zCin + k(0.06)], [-w * 0.6, zCin + k(0.06)]], k(0.01), -pecho * 1.01);
      p.caja(m.acento, w * 1.3, k(0.004), k(0.012), [0, -pecho * 1.01 - k(0.011), zCin + k(0.045)]);
      bateria(0.7);
      break;
  }
};
/** Mano colgando de la muñeca `w` (lado s), palma hacia el muslo (−s en x). */
const mano = (p: Pieza, tipo: Manos, w: V3, s: number, k: (f: number) => number, m: Mats) => {
  const [x, y, z] = w;
  if (tipo === 'muñon') {
    // Sin mano (H1 de serie): remate redondo del antebrazo.
    bola(p, m.segunda, [x, y, z - k(0.02)], k(0.022));
    return;
  }
  const largoPalma = k(0.055);
  const anchoPalma = k(0.05);
  const grueso = k(0.02);
  const zP = z - k(0.012) - largoPalma / 2;
  p.caja(m.segunda, grueso, anchoPalma, largoPalma, [x, y, zP]);
  p.caja(m.carcasa, grueso * 0.45, anchoPalma * 0.92, largoPalma * 0.85, [x + s * grueso * 0.6, y, zP]);
  const zBase = zP - largoPalma / 2;
  const dedo = (y0: number, largo: number, r: number, n = 3) => {
    // Falanges que se curvan hacia la palma (−s x) y algo al frente: mano relajada.
    let a: V3 = [x - s * grueso * 0.1, y0, zBase];
    let ang = 0.18;
    for (let i = 0; i < n; i++) {
      const l = largo * [0.42, 0.33, 0.25][i] * (3 / n);
      const b: V3 = [a[0] - s * Math.sin(ang) * l, a[1] - l * 0.12, a[2] - Math.cos(ang) * l];
      seg(p, i % 2 ? m.carcasa : m.segunda, a, b, r, r * 0.9, 10);
      a = b;
      ang += 0.32;
    }
  };
  if (tipo === 'cinco') {
    const largos = [0.044, 0.05, 0.047, 0.04];
    for (let i = 0; i < 4; i++) dedo(y - anchoPalma * 0.4 + (i * anchoPalma * 0.8) / 3, k(largos[i]), k(0.0055));
    // Pulgar: sale del lado de la palma, adelante y abajo, oponible.
    const a: V3 = [x - s * grueso * 0.55, y - anchoPalma * 0.42, zP + largoPalma * 0.15];
    const b: V3 = [x - s * k(0.02), y - anchoPalma * 0.62, zP - largoPalma * 0.15];
    const c: V3 = [x - s * k(0.03), y - anchoPalma * 0.6, zP - largoPalma * 0.45];
    seg(p, m.segunda, a, b, k(0.0068), k(0.006), 10);
    seg(p, m.carcasa, b, c, k(0.006), k(0.0052), 10);
  } else if (tipo === 'tres') {
    for (let i = 0; i < 3; i++) dedo(y - anchoPalma * 0.35 + (i * anchoPalma * 0.7) / 2, k(0.05), k(0.008), 2);
    seg(p, m.segunda, [x - s * grueso * 0.5, y - anchoPalma * 0.45, zP], [x - s * k(0.026), y - anchoPalma * 0.55, zP - largoPalma * 0.4], k(0.008), k(0.007), 10);
  } else {
    // Pinza (Digit, G1 de serie): dos garras.
    for (const o of [-1, 1]) seg(p, m.segunda, [x, y + o * anchoPalma * 0.3, zBase], [x - s * k(0.012), y + o * anchoPalma * 0.18, zBase - k(0.04)], k(0.009), k(0.006), 10);
  }
};

/** Cabezas: cada robot se reconoce por la suya. */
const cabeza = (p: Pieza, d: Diseno, z0: number, alto: number, k: (f: number) => number, m: {carcasa: Mat; segunda: Mat; visor: Mat; acento: Mat}) => {
  const huevo = (mat: Mat, r: number, h: number, zb: number) =>
    p.torno(mat, [[0, 0], [r * 0.62, h * 0.03], [r * 0.92, h * 0.22], [r, h * 0.5], [r * 0.93, h * 0.75], [r * 0.7, h * 0.93], [r * 0.32, h * 0.995], [0, h]], [0, 0, zb], 40);
  const r = alto * 0.42;
  switch (d.cabeza) {
    case 'optimus':
    case 'walker':
    case 'figure':
    case 'h1': {
      // Huevo con la cara negra brillante que la envuelve (Optimus, Walker S, Figure, H1).
      huevo(d.cabeza === 'figure' || d.cabeza === 'h1' ? m.segunda : m.carcasa, r, alto, z0);
      const ang = d.cabeza === 'h1' ? Math.PI * 1.15 : d.cabeza === 'figure' ? Math.PI * 0.95 : Math.PI * 0.9;
      const zc = z0 + alto * (d.cabeza === 'optimus' ? 0.47 : 0.52);
      const hv = alto * (d.cabeza === 'optimus' ? 0.5 : d.cabeza === 'figure' ? 0.42 : 0.36);
      banda(p, m.visor, [0, 0, zc], r * 1.015, hv, ang, r * 0.985);
      if (d.cabeza === 'h1') p.cil(m.visor, r * 0.28, k(0.012), [0, 0, z0 + alto * 0.99], 'z', 24);
      break;
    }
    case 'atlas': {
      // Atlas eléctrico (2024): disco con el aro de luz delante, sobre un cuello corto.
      p.cil(m.carcasa, r * 1.05, alto * 0.55, [0, -alto * 0.05, z0 + alto * 0.5], 'y', 44);
      p.add(m.acento, new THREE.TorusGeometry(r * 0.78, k(0.006), 12, 48), [0, -alto * 0.33, z0 + alto * 0.5], [Math.PI / 2, 0, 0]);
      p.cil(m.visor, r * 0.72, k(0.006), [0, -alto * 0.33, z0 + alto * 0.5], 'y', 40);
      break;
    }
    case 'digit': {
      // Digit no tiene cabeza humana: sobre el torso, el soporte del sensor y el LiDAR giratorio (cilindro).
      p.caja(m.segunda, r * 1.4, r * 1.1, alto * 0.25, [0, 0, z0 + alto * 0.12]);
      p.cil(m.visor, r * 0.55, alto * 0.45, [0, 0, z0 + alto * 0.48], 'z', 32);
      p.cil(m.carcasa, r * 0.6, alto * 0.1, [0, 0, z0 + alto * 0.76], 'z', 32);
      p.cil(m.segunda, r * 0.45, alto * 0.2, [0, 0, z0 + alto * 0.9], 'z', 28);
      break;
    }
    case 'g1': {
      // G1: cabeza redonda oscura con la cara clara y el lidar arriba.
      bola(p, m.segunda, [0, 0, z0 + alto * 0.5], r);
      banda(p, m.visor, [0, 0, z0 + alto * 0.5], r * 1.01, alto * 0.38, Math.PI * 0.75);
      p.cil(m.carcasa, r * 0.42, alto * 0.12, [0, 0, z0 + alto * 0.98], 'z', 24);
      break;
    }
    case 'neo': {
      // NEO: cabeza redonda de tela con «orejas» circulares y la cara oscura.
      huevo(m.carcasa, r, alto, z0);
      banda(p, m.visor, [0, 0, z0 + alto * 0.5], r * 1.01, alto * 0.36, Math.PI * 0.7);
      for (const s of [-1, 1]) p.cil(m.segunda, r * 0.32, k(0.012), [s * r * 0.98, 0, z0 + alto * 0.5], 'x', 28);
      break;
    }
    case 'apollo': {
      // Apollo: cabeza grande y amable, carcasa blanca y pantalla con dos ojos.
      huevo(m.carcasa, r * 1.08, alto, z0);
      banda(p, m.visor, [0, 0, z0 + alto * 0.5], r * 1.1, alto * 0.42, Math.PI * 0.72);
      for (const s of [-1, 1]) p.cil(m.acento, r * 0.12, k(0.004), [s * r * 0.36, -r * 1.12, z0 + alto * 0.52], 'y', 20);
      break;
    }
  }
};

// ══ Fichas ════════════════════════════════════════════════════════════════════════════════════
const EST = 'proporciones de cada pieza sobre fotos de prensa del fabricante, ±10 %; interior esquemático (no público)';
const EST_EN = 'part proportions from the maker’s press photos, ±10 %; internals schematic (not public)';
const sinFoto = (fabricante: string) => ({pie: `Esquemático: medidas del fabricante; forma de cada pieza y el interior, aproximados (${fabricante} no publica planos).`,
  pie_en: `Schematic: the maker’s overall size; each part’s shape and the internals are approximate (${fabricante} publishes no drawings).`});

export const ROBOTS_HUMANOIDES: Record<string, ObjetoTecnico> = {
  'atlas-electrico': {nombre: 'Robot humanoide Boston Dynamics Atlas (eléctrico, 2024)', nombre_en: 'Boston Dynamics Atlas humanoid robot (electric, 2024)', tipo: 'tecnico', pais: 'USA',
    fabricante: 'Boston Dynamics', masa: 'no publicada', masa_en: 'not published', estimado: true,
    metros: [0.6, 0.35, 1.5],
    fuente: `Boston Dynamics, «Electric New Atlas» (17-4-2024): Atlas totalmente eléctrico con cabeza de aro de luz y manos de tres dedos; no publicó altura ni masa. Altura ≈1,5 m ESTIMADA (la del Atlas hidráulico y las fotos de prensa); ${EST}`,
    fuente_en: `Boston Dynamics, “Electric New Atlas” (17 Apr 2024): fully electric Atlas with a ring-light head and three-finger hands; no height or mass published. Height ≈1.5 m ESTIMATED (the hydraulic Atlas’s and press photos); ${EST_EN}`,
    url_fuente: 'https://bostondynamics.com/blog/electric-new-atlas/', ...sinFoto('Boston Dynamics'),
    sinonimos: ['atlas', 'boston dynamics', 'humanoide', 'robot humanoide', 'humanoid robot'],
    crear: humanoide({H: 1.5, cabeza: 'atlas', torso: 'compacto', caderaZ: 0.47, brazo: 0.035, manos: 'tres', grosor: 1.28, hombroX: 0.13, caderaX: 0.064, pecho: 0.075, cabezaAlto: 0.13,
      c: {carcasa: '#8F959B', segunda: '#34373B', junta: '#5D6268', visor: '#101214', acento: '#F4F1E6', rugCarcasa: 0.5}})},
  'figure-02': {nombre: 'Robot humanoide Figure 02', nombre_en: 'Figure 02 humanoid robot', tipo: 'tecnico', pais: 'USA',
    fabricante: 'Figure AI', masa: '70 kg', masa_en: '70 kg',
    metros: [0.55, 0.3, 1.68],
    fuente: `Figure AI, presentación de Figure 02 (6-8-2024): 5 ft 6 in (1,68 m) y 70 kg, manos de 16 grados de libertad, según la cobertura de IoT World Today; ${EST}`,
    fuente_en: `Figure AI, Figure 02 launch (6 Aug 2024): 5 ft 6 in (1.68 m) and 70 kg, 16-DoF hands, as reported by IoT World Today; ${EST_EN}`,
    url_fuente: 'https://www.iotworldtoday.com/robotics/humanoid-robot-startup-figure-ai-unveils-next-generation-robot', ...sinFoto('Figure AI'),
    sinonimos: ['figure', 'figure 02', 'figure ai', 'humanoide', 'robot humanoide', 'humanoid robot'],
    crear: humanoide({H: 1.68, cabeza: 'figure', torso: 'estrecho', hombroX: 0.108, caderaX: 0.05, grosor: 0.95, brazo: 0.027, manos: 'cinco', pecho: 0.068, cabezaAlto: 0.125,
      c: {carcasa: '#1B1C1E', segunda: '#2B2D30', junta: '#8A8F96', visor: '#050506', rugCarcasa: 0.75}})},
  'agility-digit': {nombre: 'Robot humanoide Agility Robotics Digit', nombre_en: 'Agility Robotics Digit humanoid robot', tipo: 'tecnico', pais: 'USA',
    fabricante: 'Agility Robotics', masa: '≈65 kg', masa_en: '≈65 kg',
    metros: [0.55, 0.4, 1.75],
    fuente: `Agility Robotics, ficha de Digit: 175 cm y ≈65 kg, carga de 16 kg (recogida en humanoid.guide); piernas de ave con la articulación hacia atrás; ${EST}`,
    fuente_en: `Agility Robotics, Digit spec sheet: 175 cm and ≈65 kg, 16 kg payload (as listed by humanoid.guide); bird-like legs bending backwards; ${EST_EN}`,
    url_fuente: 'https://humanoid.guide/product/digit/', ...sinFoto('Agility Robotics'),
    sinonimos: ['digit', 'agility', 'agility robotics', 'humanoide', 'robot humanoide', 'humanoid robot'],
    crear: humanoide({H: 1.75, cabeza: 'digit', torso: 'caja', manos: 'pinza', inversas: true, hombroZ: 0.84, hombroX: 0.12, caderaX: 0.06, pecho: 0.075, cabezaAlto: 0.075,
      c: {carcasa: '#B9BDC2', segunda: '#43474D', junta: '#2A2D31', visor: '#0B0C0E', acento: '#6FE3FF'}})},
  'unitree-h1': {nombre: 'Robot humanoide Unitree H1', nombre_en: 'Unitree H1 humanoid robot', tipo: 'tecnico', pais: 'CHN',
    fabricante: 'Unitree Robotics', masa: '≈47 kg', masa_en: '≈47 kg',
    metros: [0.57, 0.22, 1.8],
    fuente: `Unitree, ficha del H1: ≈180 cm y ≈47 kg (unitree.com/h1); de serie sin manos; ${EST}`,
    fuente_en: `Unitree, H1 spec sheet: ≈180 cm and ≈47 kg (unitree.com/h1); no hands as standard; ${EST_EN}`,
    url_fuente: 'https://www.unitree.com/h1/', ...sinFoto('Unitree'),
    sinonimos: ['h1', 'unitree', 'unitree h1', 'humanoide', 'robot humanoide', 'humanoid robot'],
    crear: humanoide({H: 1.8, cabeza: 'h1', torso: 'delgado', caderaZ: 0.545, motores: 1.4, brazo: 0.024, manos: 'muñon', grosor: 0.8, hombroX: 0.11, caderaX: 0.052, pecho: 0.055, cabezaAlto: 0.12,
      c: {carcasa: '#1E1F22', segunda: '#2E3034', junta: '#A8ADB3', visor: '#08090A', rugCarcasa: 0.45}})},
  'unitree-g1': {nombre: 'Robot humanoide Unitree G1', nombre_en: 'Unitree G1 humanoid robot', tipo: 'tecnico', pais: 'CHN',
    fabricante: 'Unitree Robotics', masa: '≈35 kg (con batería)', masa_en: '≈35 kg (with battery)',
    metros: [0.45, 0.2, 1.32],
    fuente: `Unitree, ficha del G1: 1320 × 450 × 200 mm de pie y ≈35 kg con batería (unitree.com/g1; otra página de Unitree da 1270 mm); ${EST}`,
    fuente_en: `Unitree, G1 spec sheet: 1320 × 450 × 200 mm standing and ≈35 kg with battery (unitree.com/g1; another Unitree page gives 1270 mm); ${EST_EN}`,
    url_fuente: 'https://www.unitree.com/g1/', ...sinFoto('Unitree'),
    sinonimos: ['g1', 'unitree', 'unitree g1', 'humanoide', 'robot humanoide', 'humanoid robot'],
    crear: humanoide({H: 1.32, cabeza: 'g1', torso: 'delgado', caderaZ: 0.47, motores: 1.3, manos: 'pinza', grosor: 1.0, hombroX: 0.125, caderaX: 0.06, pecho: 0.065, cabezaAlto: 0.14,
      c: {carcasa: '#A3A8AE', segunda: '#2B2D31', junta: '#5E636A', visor: '#E9ECEF', acento: '#7FD8FF'}})},
  '1x-neo': {nombre: 'Robot humanoide 1X NEO', nombre_en: '1X NEO humanoid robot', tipo: 'tecnico', pais: 'NOR',
    fabricante: '1X Technologies (Noruega / EE. UU.)', masa: '≈30 kg (66 lb)', masa_en: '≈30 kg (66 lb)',
    metros: [0.5, 0.28, 1.68],
    fuente: `1X Technologies, NEO (presentación de octubre de 2025): 5 ft 6 in (1,68 m) y 66 lb (≈30 kg), con funda de tejido blando (según IoT World Today y la ficha de 1x.tech); ${EST}`,
    fuente_en: `1X Technologies, NEO (October 2025 launch): 5 ft 6 in (1.68 m) and 66 lb (≈30 kg), with a soft knit suit (per IoT World Today and the 1x.tech sheet); ${EST_EN}`,
    url_fuente: 'https://iotworldtoday.com/robotics/lightweight-humanoid-robot-designed-to-automate-home-chores', ...sinFoto('1X'),
    sinonimos: ['neo', '1x', '1x neo', 'humanoide', 'robot humanoide', 'humanoid robot'],
    crear: humanoide({H: 1.68, cabeza: 'neo', torso: 'acolchado', brazo: 0.035, manos: 'cinco', grosor: 1.2, pecho: 0.065, cabezaAlto: 0.13,
      c: {carcasa: '#CFC3B1', segunda: '#A99C89', junta: '#6B655C', visor: '#17181A', rugCarcasa: 0.9}})},
  'apptronik-apollo': {nombre: 'Robot humanoide Apptronik Apollo', nombre_en: 'Apptronik Apollo humanoid robot', tipo: 'tecnico', pais: 'USA',
    fabricante: 'Apptronik', masa: '≈73 kg (160 lb)', masa_en: '≈73 kg (160 lb)',
    metros: [0.6, 0.32, 1.73],
    fuente: `Apptronik, Apollo (presentado el 23-8-2023): 5 ft 8 in (1,73 m) y 160 lb (≈73 kg), carga de 55 lb (según Engadget y AME); ${EST}`,
    fuente_en: `Apptronik, Apollo (unveiled 23 Aug 2023): 5 ft 8 in (1.73 m) and 160 lb (≈73 kg), 55 lb payload (per Engadget and AME); ${EST_EN}`,
    url_fuente: 'https://www.engadget.com/apptroniks-apollo-is-the-latest-humanoid-robot-to-beat-tesla-to-market-164246161.html', ...sinFoto('Apptronik'),
    sinonimos: ['apollo', 'apptronik', 'humanoide', 'robot humanoide', 'humanoid robot'],
    crear: humanoide({H: 1.73, cabeza: 'apollo', torso: 'ancho', brazo: 0.033, manos: 'cinco', grosor: 1.15, hombroX: 0.125, caderaX: 0.06, pecho: 0.075, cabezaAlto: 0.15,
      c: {carcasa: '#F0F0EE', segunda: '#3A3E44', junta: '#62676E', visor: '#0C0D0F', acento: '#2FB7C9'}})},
  'ubtech-walker-s': {nombre: 'Robot humanoide UBTECH Walker S1', nombre_en: 'UBTECH Walker S1 humanoid robot', tipo: 'tecnico', pais: 'CHN',
    fabricante: 'UBTECH Robotics', masa: '≈76 kg (estimado: las fichas de terceros dan 70–77 kg)', masa_en: '≈76 kg (estimate: third-party sheets give 70–77 kg)', estimado: true,
    metros: [0.6, 0.32, 1.72],
    fuente: `UBTECH, Walker S1 (2024), humanoide industrial: ≈1,72 m y ≈76 kg según fichas de terceros (aiwiki, moonlakeai), que difieren en ±2 cm y ±7 kg: ESTIMADO; ${EST}`,
    fuente_en: `UBTECH, Walker S1 (2024), industrial humanoid: ≈1.72 m and ≈76 kg per third-party sheets (aiwiki, moonlakeai), which differ by ±2 cm and ±7 kg: ESTIMATE; ${EST_EN}`,
    url_fuente: 'https://aiwiki.ai/wiki/ubtech_walker_s1', ...sinFoto('UBTECH'),
    sinonimos: ['walker', 'walker s', 'walker s1', 'ubtech', 'humanoide', 'robot humanoide', 'humanoid robot'],
    crear: humanoide({H: 1.72, cabeza: 'walker', torso: 'escudo', manos: 'cinco', grosor: 1.1, hombroX: 0.122, caderaX: 0.058, pecho: 0.072, cabezaAlto: 0.135,
      c: {carcasa: '#EEF0F2', segunda: '#1D3F7A', junta: '#565B62', visor: '#0A0B0D', acento: '#3D86FF'}})},
};

/** Tesla Optimus Gen 2 con el mismo esqueleto: 173 cm, pecho negro, cara negra brillante, manos de 5 dedos y dedos de los pies. */
export const optimusGen2 = humanoide({H: 1.73, cabeza: 'optimus', torso: 'escudo', brazo: 0.027, manos: 'cinco', dedosPie: true, hombroX: 0.118, caderaX: 0.055, pecho: 0.066, cabezaAlto: 0.125,
  c: {carcasa: '#ECEDEF', segunda: '#141517', junta: '#4A4E54', visor: '#060607', rugCarcasa: 0.22}});
