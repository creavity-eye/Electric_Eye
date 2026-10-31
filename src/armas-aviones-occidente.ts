// Arsenal 3D · aviones occidentales y aliados: cazas F-15, F-16, F/A-18, F-22, Rafale, Typhoon, Gripen, KF-21, KAAN y F-2,
// bombarderos furtivos B-2 y B-21, el cisterna KC-46 y el avión de alerta temprana E-7. (El F-35 lo rehace otra
// familia; aquí no está.)
// Todo procedural, en metros con las medidas publicadas (fuente en cada pieza; lo estimado va marcado). Ejes como en
// src/modelos-reales.ts: x = derecha, y = proa, z = arriba; el origen en el centro de la pieza (los aviones vuelan) y
// todo escalado a largo 1 (los metros, en userData.metros). Avión en vuelo: tren recogido.
// Técnica: fuselajes por secciones (superelipses interpoladas con Catmull-Rom: el morro ojival, las aristas de los
// furtivos y los vientres planos salen de los exponentes), alas y derivas con perfil NACA de verdad, toberas de
// revolución con pétalos, cabinas de cristal con marco. Pintura con barniz suave, camuflaje y paneles con remaches en
// un lienzo con semilla fija, proyectado por cara (sin costuras estiradas), vientre en su color propio, oclusión en el
// color de vértice y escarapelas pequeñas pegadas sobre la superficie (rayos contra la propia pieza). `crear(pais)`
// cambia solo el esquema de pintura y las insignias.
import * as THREE from 'three';
import {enConjunto, toCreasedNormals} from './fusion3d';
import {REALES} from './modelos-reales';

export type Arma = {
  nombre: string;
  tipo: 'avion' | 'helicoptero' | 'blindado' | 'buque' | 'submarino' | 'misil' | 'defensa' | 'lanzador';
  origen: string;
  paises: string[];
  metros: [number, number, number];
  crear: (pais?: string) => THREE.Group;
};

// ── Utilidades ───────────────────────────────────────────────────────────────────

/** Azar con semilla: lienzos idénticos en cada carga (renders reproducibles). */
const azar = (semilla: number) => {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// Geometrías compartidas entre todas las copias.
const geos = new Map<string, THREE.BufferGeometry>();
const memo = (k: string, f: () => THREE.BufferGeometry) => {
  let g = geos.get(k);
  if (!g) {
    g = f();
    geos.set(k, g);
  }
  return g;
};

// Materiales: nuevos por pieza (para fundir una sin tocar a las demás); las texturas sí se comparten.
let mats = new Map<string, THREE.Material>();
const mat = <M extends THREE.Material>(k: string, f: () => M): M => {
  let m = mats.get(k) as M | undefined;
  if (!m) {
    m = f();
    mats.set(k, m);
  }
  return m;
};

const texturas = new Map<string, THREE.CanvasTexture>();
const lienzo = (clave: string, w: number, h: number, dibujar: (c: CanvasRenderingContext2D, w: number, h: number) => void,
  color = true) => {
  let t = texturas.get(clave);
  if (!t) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    dibujar(cv.getContext('2d')!, w, h);
    t = new THREE.CanvasTexture(cv);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    texturas.set(clave, t);
  }
  return t;
};

// ── Geometría: acabado común ─────────────────────────────────────────────────────

/** Metros que abarca una repetición del lienzo de pintura (paneles de ~1 m, manchas de camuflaje de 2–5 m). */
const TEJA = 9;

/**
 * Da la vuelta a los triángulos si la pieza está del revés: volumen con signo (respecto al centroide) negativo. Más fiable
 * que mirar la normal de cada cara contra el centroide, que en las alas finas y flechadas se equivoca.
 */
const orientar = (geo: THREE.BufferGeometry) => {
  const p = geo.getAttribute('position');
  const idx = geo.index!;
  const c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) c.x += p.getX(i), c.y += p.getY(i), c.z += p.getZ(i);
  c.divideScalar(p.count);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3();
  let vol = 0;
  for (let i = 0; i < idx.count; i += 3) {
    a.fromBufferAttribute(p, idx.getX(i)).sub(c);
    b.fromBufferAttribute(p, idx.getX(i + 1)).sub(c);
    d.fromBufferAttribute(p, idx.getX(i + 2)).sub(c);
    vol += a.dot(n.crossVectors(b, d));
  }
  if (vol < 0) {
    const arr = idx.array as Uint32Array;
    for (let i = 0; i < arr.length; i += 3) [arr[i + 1], arr[i + 2]] = [arr[i + 2], arr[i + 1]];
  }
  return geo;
};

/**
 * Acabado de una pieza pintada (ya en su sitio y orientación): normales con pliegue, uv por cara proyectadas en el eje
 * dominante (en metros / TEJA: el camuflaje no se estira en los costados), grupo 0 = cara de arriba y costados, grupo
 * 1 = vientre (otro color, como el contrasombreado real) y oclusión en el color de vértice (bajos más oscuros).
 */
const acabar = (geo: THREE.BufferGeometry, pliegue = 0.75, aoMin = 0.74) => {
  if (geo.index) orientar(geo);
  const g = toCreasedNormals(geo, pliegue);
  const p = g.getAttribute('position');
  const nrm = g.getAttribute('normal');
  const tri = p.count / 3;
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const alto = Math.max(1e-3, bb.max.z - bb.min.z);
  const arriba: number[] = [];
  const abajo: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const caras: THREE.Vector3[] = [];
  for (let t = 0; t < tri; t++) {
    a.fromBufferAttribute(p, t * 3);
    b.fromBufferAttribute(p, t * 3 + 1);
    c.fromBufferAttribute(p, t * 3 + 2);
    n.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
    caras.push(n.clone());
    (n.z < -0.42 ? abajo : arriba).push(t);
  }
  const orden = [...arriba, ...abajo];
  const pos = new Float32Array(p.count * 3), nor = new Float32Array(p.count * 3), uv = new Float32Array(p.count * 2);
  const col = new Float32Array(p.count * 3);
  orden.forEach((t, i) => {
    const f = caras[t];
    const ax = Math.abs(f.x), ay = Math.abs(f.y), az = Math.abs(f.z);
    for (let k = 0; k < 3; k++) {
      const s = t * 3 + k, d = i * 3 + k;
      const x = p.getX(s), y = p.getY(s), z = p.getZ(s);
      pos.set([x, y, z], d * 3);
      nor.set([nrm.getX(s), nrm.getY(s), nrm.getZ(s)], d * 3);
      const [u, v] = az >= ax && az >= ay ? [x, y] : ax >= ay ? [y, z] : [x, z];
      uv.set([u / TEJA, v / TEJA], d * 2);
      const h = Math.min(1, (z - bb.min.z) / alto);
      const o = aoMin + (1 - aoMin) * Math.sqrt(h);
      col.set([o, o, o], d * 3);
    }
  });
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  r.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  r.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  r.setAttribute('color', new THREE.BufferAttribute(col, 3));
  r.addGroup(0, arriba.length * 3, 0);
  r.addGroup(arriba.length * 3, abajo.length * 3, 1);
  return r;
};

/** Copia simétrica (x → −x) de una geometría ya acabada: mismo orden de triángulos, sentido corregido. */
const espejar = (geo: THREE.BufferGeometry) => {
  const g = geo.clone();
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    p.setX(i, -p.getX(i));
    n?.setX(i, -n.getX(i));
  }
  for (const nombre of Object.keys(g.attributes)) {
    const at = g.getAttribute(nombre) as THREE.BufferAttribute;
    const k = at.itemSize;
    const arr = at.array as Float32Array;
    for (let t = 0; t < at.count; t += 3) {
      for (let j = 0; j < k; j++) {
        const i1 = (t + 1) * k + j, i2 = (t + 2) * k + j;
        [arr[i1], arr[i2]] = [arr[i2], arr[i1]];
      }
    }
  }
  return g;
};

/** Oclusión simple (sin grupos ni uv nuevas) para piezas de un solo material. */
const conAO = (geo: THREE.BufferGeometry, aoMin = 0.7) => {
  if (geo.getAttribute('color')) return geo;
  const p = geo.getAttribute('position');
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const alto = Math.max(1e-3, bb.max.z - bb.min.z);
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.fill(aoMin + (1 - aoMin) * Math.sqrt(Math.min(1, (p.getZ(i) - bb.min.z) / alto)), i * 3, i * 3 + 3);
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
};

const poner = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(geo.getAttribute('color') ? geo : conAO(geo), m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  g.add(o);
  return o;
};

// ── Fuselajes por secciones ──────────────────────────────────────────────────────

/**
 * Sección transversal: [y, semiancho, z de arriba, z de abajo, z de la manga (ancho máximo), exponente de arriba,
 * exponente de abajo, x del centro]. Exponente 2 = elipse; más = caja redondeada (vientres planos); menos de 2 =
 * rombo (aristas de los furtivos).
 */
type Sec = number[];
const completar = (s: Sec) => [s[0], s[1], s[2], s[3], s[4] ?? (s[2] + s[3]) / 2, s[5] ?? 2, s[6] ?? 2, s[7] ?? 0];
const catmull = (p0: number, p1: number, p2: number, p3: number, t: number) =>
  0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
/** Interpola las secciones con Catmull-Rom (curvas suaves de morro y cola con pocas cifras). */
const suavizar = (secs: Sec[], sub: number) => {
  const S = secs.map(completar);
  const out: number[][] = [];
  for (let i = 0; i < S.length - 1; i++) {
    const a = S[Math.max(0, i - 1)], b = S[i], c = S[i + 1], d = S[Math.min(S.length - 1, i + 2)];
    for (let k = 0; k < sub; k++) {
      const t = k / sub;
      const s = b.map((_, j) => catmull(a[j], b[j], c[j], d[j], t));
      s[1] = Math.max(0.004, s[1]);
      s[5] = Math.max(0.8, s[5]);
      s[6] = Math.max(0.8, s[6]);
      // Sin sobrepasos: z de arriba ≥ manga ≥ z de abajo.
      s[2] = Math.max(s[2], s[4] + 0.004);
      s[3] = Math.min(s[3], s[4] - 0.004);
      out.push(s);
    }
  }
  out.push(S[S.length - 1]);
  return out;
};
const punto = (s: number[], fi: number): [number, number, number] => {
  const [y, w, zt, zb, zm, pt, pb, x0] = s;
  const c = Math.cos(fi), sn = Math.sin(fi);
  const p = sn >= 0 ? pt : pb;
  return [x0 + w * Math.sign(c) * Math.pow(Math.abs(c), 2 / p), y,
    zm + (sn >= 0 ? zt - zm : zm - zb) * Math.sign(sn) * Math.pow(Math.abs(sn), 2 / p)];
};

/** Sólido por secciones (cerrado en los extremos) o, con `arco`, solo el tramo de ángulos [fi0, fi1] (marcos). */
const geoSecciones = (secs: Sec[], n = 28, sub = 3, arco?: [number, number], tapas: [boolean, boolean] = [true, true]) => {
  const S = suavizar(secs, sub);
  const pos: number[] = [];
  const idx: number[] = [];
  const m = arco ? n + 1 : n;
  for (const s of S) for (let k = 0; k < m; k++) {
    const fi = arco ? arco[0] + ((arco[1] - arco[0]) * k) / n : (k / n) * Math.PI * 2;
    pos.push(...punto(s, fi));
  }
  for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < (arco ? n : m); k++) {
    const k2 = (k + 1) % m;
    const a = i * m + k, b = (i + 1) * m + k, c = i * m + k2, d = (i + 1) * m + k2;
    idx.push(a, b, c, b, d, c);
  }
  if (!arco) {
    for (const [i, sgn] of [[0, 1], [S.length - 1, -1]]) {
      if (!tapas[i ? 1 : 0]) continue;
      const c = pos.length / 3;
      const s = S[i];
      pos.push(s[7], s[0], s[4]);
      for (let k = 0; k < m; k++) {
        const a = i * m + k, b = i * m + ((k + 1) % m);
        if (sgn > 0) idx.push(c, a, b); else idx.push(c, b, a);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
};

/** Sección interpolada (lineal) a una y dada: para marcos, tapas de toma de aire, etc. */
const seccionEn = (secs: Sec[], y: number): number[] => {
  const S = secs.map(completar);
  const asc = S[0][0] < S[S.length - 1][0];
  for (let i = 0; i < S.length - 1; i++) {
    const [a, b] = asc ? [S[i], S[i + 1]] : [S[i + 1], S[i]];
    if (y >= a[0] && y <= b[0]) {
      const t = (y - a[0]) / Math.max(1e-6, b[0] - a[0]);
      return a.map((v, j) => v + (b[j] - v) * t);
    }
  }
  return S[0];
};

// ── Alas, planos y derivas con perfil ────────────────────────────────────────────

/** Sección de superficie: [x, y del borde de ataque, z, cuerda, espesor máximo (m)]. */
type SecAla = number[];
/** Semiespesor del perfil simétrico NACA 00xx (borde de salida cerrado) en u ∈ [0, 1] de la cuerda, para espesor máximo 1. */
const naca = (u: number) => (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4) / 0.2;

/**
 * Superficie sustentadora (ala, plano, canard, deriva) por secciones: el espesor va perpendicular a la envergadura en
 * el plano x-z, así que la misma función sirve para alas con diedro y para derivas verticales o inclinadas.
 */
const geoSuperficie = (secs: SecAla[], m = 11) => {
  const a = secs[0], b = secs[secs.length - 1];
  const sx = b[0] - a[0], sz = b[2] - a[2];
  const L = Math.hypot(sx, sz) || 1;
  const tx = -sz / L, tz = sx / L;
  const us: number[] = [];
  for (let k = 0; k <= m; k++) us.push((1 - Math.cos((Math.PI * k) / m)) / 2);
  // Anillo: extradós del borde de salida al de ataque y vuelta por el intradós.
  const anillo: [number, number][] = [];
  for (let k = m; k >= 0; k--) anillo.push([us[k], 1]);
  for (let k = 1; k < m; k++) anillo.push([us[k], -1]);
  const R = anillo.length;
  const pos: number[] = [];
  const idx: number[] = [];
  for (const [x, yb, z, c, t] of secs) {
    for (const [u, lado] of anillo) {
      const h = lado * Math.max(0.006, t * naca(u));
      pos.push(x + tx * h, yb - u * c, z + tz * h);
    }
  }
  for (let i = 0; i < secs.length - 1; i++) for (let k = 0; k < R; k++) {
    const k2 = (k + 1) % R;
    idx.push(i * R + k, (i + 1) * R + k, i * R + k2, (i + 1) * R + k, (i + 1) * R + k2, i * R + k2);
  }
  for (const [i, sgn] of [[0, 1], [secs.length - 1, -1]]) {
    const [x, yb, z, c] = secs[i];
    const ci = pos.length / 3;
    pos.push(x, yb - c * 0.4, z);
    for (let k = 0; k < R; k++) {
      const a1 = i * R + k, b1 = i * R + ((k + 1) % R);
      if (sgn > 0) idx.push(ci, a1, b1); else idx.push(ci, b1, a1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
};

/** Secciones de una deriva: [altura sobre la base, y del borde de ataque, cuerda, espesor] → SecAla con inclinación. */
const derivaSecs = (x0: number, z0: number, inclinacion: number, secs: number[][]): SecAla[] =>
  secs.map(([h, yb, c, t]) => [x0 + h * Math.sin(inclinacion), yb, z0 + h * Math.cos(inclinacion), c, t]);

// ── Pintura, camuflaje y paneles ─────────────────────────────────────────────────

/** Esquema de pintura: colores de arriba (base + manchas), del vientre y el dibujo del camuflaje. */
type Esquema = {base: string; manchas?: string[]; bajo: string; dibujo?: 'liso' | 'manchas' | 'bandas' | 'sombra'; brillo?: number};
const ESQUEMAS: Record<string, Esquema> = {
  // Grises de la USAF: F-15EX/C «Mod Eagle» (FS 36251 y 36176, aprox.), F-16 (FS 36270/36118) y Navy (FS 36320/36375).
  'gris-eagle': {base: '#8C949B', manchas: ['#6F7880'], bajo: '#A3AAB0', dibujo: 'manchas'},
  'gris-oscuro': {base: '#5E656C', bajo: '#666E75', dibujo: 'liso'},
  'gris-viper': {base: '#8B9298', manchas: ['#5E666D'], bajo: '#ABB1B5', dibujo: 'sombra'},
  'gris-navy': {base: '#8A9197', manchas: ['#7A8288'], bajo: '#ADB3B7', dibujo: 'manchas'},
  'gris-otan': {base: '#8F969C', bajo: '#A1A8AD', dibujo: 'liso'},
  'gris-claro': {base: '#9DA4A9', bajo: '#B1B6B9', dibujo: 'liso'},
  // Rafale francés: gris oscuro uniforme; el indio y el qatarí, dos grises.
  'gris-rafale': {base: '#5F676E', bajo: '#6A727A', dibujo: 'liso'},
  'gris-dos-tonos': {base: '#7A8289', manchas: ['#5B636A'], bajo: '#8F969B', dibujo: 'manchas'},
  // Desierto israelí de tres tonos (arena, marrón, verde oliva) con vientre azul claro (F-15I, F-16I).
  'desierto-isr': {base: '#C3A472', manchas: ['#9C7650', '#8A8758'], bajo: '#AEBCC4', dibujo: 'manchas'},
  // Desierto egipcio de dos tonos (Rafale EM): arena y marrón.
  'desierto-egy': {base: '#C2A270', manchas: ['#8E6B47'], bajo: '#B8BDBF', dibujo: 'manchas'},
  // «Fantasma del Egeo» griego: azul grisáceo de dos tonos.
  'egeo': {base: '#7F93A6', manchas: ['#5F7489'], bajo: '#A9B9C5', dibujo: 'bandas'},
  // F-2 japonés: azul marino de dos tonos con vientre azul claro.
  'azul-f2': {base: '#3F5F8E', manchas: ['#2D4670', '#5C80AE'], bajo: '#93AECB', dibujo: 'bandas'},
  // F-22: gris medio con manchas de un gris algo más oscuro (FS 36170/36176, aprox.) y un brillo metálico leve.
  'gris-raptor': {base: '#737A80', manchas: ['#60676D'], bajo: '#737A80', dibujo: 'manchas', brillo: 0.6},
  // Bombarderos furtivos: gris carbón uniforme, casi mate.
  'furtivo': {base: '#4A5056', bajo: '#4E545A', dibujo: 'liso', brillo: 0.25},
  'furtivo-claro': {base: '#6F767C', bajo: '#737A80', dibujo: 'liso', brillo: 0.3},
  // Desierto de dos tonos de los F-16E/F Block 60 emiratíes (arena y marrón claro), vientre gris arena (a ojo, sin código).
  'desierto-uae': {base: '#C7AE84', manchas: ['#9E8160'], bajo: '#C9C3B3', dibujo: 'manchas'},
  // CF-188 canadiense: dos grises de la US Navy (FS 36320 / 36375 aprox.) con la falsa cabina pintada en el vientre.
  'gris-cf188': {base: '#7F878D', manchas: ['#959CA1'], bajo: '#A6ADB1', dibujo: 'sombra'},
  // Cisternas y AEW: gris claro uniforme.
  'gris-cisterna': {base: '#8E959B', bajo: '#9AA1A6', dibujo: 'liso'},
};

/** Contorno irregular cerrado (mancha de camuflaje) dibujado con repetición en los bordes del lienzo. */
const mancha = (c: CanvasRenderingContext2D, r: () => number, x: number, y: number, rx: number, ry: number, giro: number, W: number) => {
  const n = 14;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 0.7 + r() * 0.5;
    const px = Math.cos(a) * rx * k, py = Math.sin(a) * ry * k;
    pts.push([px * Math.cos(giro) - py * Math.sin(giro), px * Math.sin(giro) + py * Math.cos(giro)]);
  }
  for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) {
    c.beginPath();
    for (let i = 0; i <= n; i++) {
      const [a1, b1] = pts[i % n];
      const [a2, b2] = pts[(i + 1) % n];
      const mx = (a1 + a2) / 2, my = (b1 + b2) / 2;
      if (i === 0) c.moveTo(x + ox + mx, y + oy + my);
      else c.quadraticCurveTo(x + ox + a1, y + oy + b1, x + ox + mx, y + oy + my);
    }
    c.closePath();
    c.fill();
  }
};

/** Líneas de panel, remaches, tapas de registro y desgaste: se pintan sobre el color base de cada esquema. */
const dibujarPaneles = (c: CanvasRenderingContext2D, W: number, semilla: number, oscuro = 'rgba(25,30,36,0.32)') => {
  const r = azar(semilla);
  const px = W / TEJA; // píxeles por metro
  // Juntas largas (cuadernas y largueros) a ~1,1 m con saltos, y cortes cortos que forman paneles desiguales.
  c.strokeStyle = oscuro;
  c.lineWidth = 1.3;
  const filas = 8;
  for (let i = 0; i < filas; i++) {
    const y = ((i + 0.5) * W) / filas + (r() - 0.5) * 10;
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(W, y);
    c.stroke();
    let x = r() * px;
    while (x < W) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x, y + W / filas);
      c.stroke();
      x += px * (0.6 + r() * 1.4);
    }
  }
  // Remaches: hileras de puntos a ambos lados de las juntas largas.
  c.fillStyle = 'rgba(25,30,36,0.28)';
  for (let i = 0; i < filas; i++) {
    const y = ((i + 0.5) * W) / filas;
    for (let x = 3; x < W; x += 6) {
      c.fillRect(x, y - 4, 1.2, 1.2);
      c.fillRect(x + 3, y + 4, 1.2, 1.2);
    }
  }
  // Tapas de registro con tornillos en las esquinas.
  c.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    const x = r() * W, y = r() * W, w = px * (0.2 + r() * 0.5), h = px * (0.15 + r() * 0.35);
    c.strokeStyle = 'rgba(25,30,36,0.25)';
    c.strokeRect(x, y, w, h);
    c.fillStyle = 'rgba(25,30,36,0.3)';
    for (const [a, b] of [[x + 2, y + 2], [x + w - 3, y + 2], [x + 2, y + h - 3], [x + w - 3, y + h - 3]]) c.fillRect(a, b, 1.3, 1.3);
  }
  // Paneles retocados (otro tono de la misma pintura) y desgaste suave.
  for (let i = 0; i < 18; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.045)';
    c.fillRect(Math.floor(r() * 8) * (W / 8), Math.floor(r() * filas) * (W / filas) + W / filas / 2, W / 8, W / filas);
  }
  for (let i = 0; i < 900; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)';
    c.fillRect(r() * W, r() * W, 2 + r() * 10, 1 + r() * 2);
  }
};

const LADO = 1024;
/** Lienzo de pintura de un esquema: arriba (camuflaje) o vientre, con los paneles encima. */
const texPintura = (id: string, vientre: boolean) => lienzo(`pint|${id}|${vientre}`, LADO, LADO, (c, W) => {
  const e = ESQUEMAS[id];
  c.fillStyle = vientre ? e.bajo : e.base;
  c.fillRect(0, 0, W, W);
  const r = azar(id.length * 131 + (vientre ? 7 : 0));
  // Moteado muy leve: la pintura nunca es un color plano.
  for (let i = 0; i < 2500; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.012 + r() * 0.02})`;
    c.beginPath();
    c.arc(r() * W, r() * W, 4 + r() * 18, 0, Math.PI * 2);
    c.fill();
  }
  if (!vientre && e.manchas && e.dibujo !== 'liso') {
    const px = W / TEJA;
    e.manchas.forEach((col, j) => {
      c.fillStyle = col;
      const n = e.dibujo === 'bandas' ? 4 : e.dibujo === 'sombra' ? 3 : 5;
      for (let i = 0; i < n; i++) {
        const x = r() * W, y = r() * W;
        if (e.dibujo === 'bandas') mancha(c, r, x, y, px * (3 + r() * 2), px * (0.7 + r() * 0.5), 0.5 + j * 0.3 + r() * 0.6, W);
        else if (e.dibujo === 'sombra') mancha(c, r, x, y, px * (2.2 + r()), px * (1.6 + r()), r() * Math.PI, W);
        else mancha(c, r, x, y, px * (1.6 + r() * 1.6), px * (1.0 + r() * 1.2), r() * Math.PI, W);
      }
    });
  }
  dibujarPaneles(c, W, 11);
});

/** Relieve de los paneles (gris): solo las juntas, para el bumpMap. */
const texRelieve = () => lienzo('relieve', LADO, LADO, (c, W) => {
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, W, W);
  dibujarPaneles(c, W, 11, 'rgba(0,0,0,0.55)');
}, false);

/** Pintura de avión: [arriba y costados, vientre]. Barniz suave (clearcoat bajo), algo de metal en el reflejo. */
const pintura = (id: string): THREE.Material[] => {
  const e = ESQUEMAS[id] ?? ESQUEMAS['gris-otan'];
  const hacer = (vientre: boolean) => mat(`pint|${id}|${vientre}`, () => new THREE.MeshPhysicalMaterial({
    map: texPintura(id, vientre), bumpMap: texRelieve(), bumpScale: 0.9, roughness: 0.74 - (e.brillo ?? 0.5) * 0.12,
    // Pintura militar casi mate: barniz y reflejo especular flojos (si no, las alas planas vistas de canto se lavan de
    // reflejo y una pintura de desierto pasa a gris rosado).
    metalness: 0.04, clearcoat: (e.brillo ?? 0.5) * 0.14, clearcoatRoughness: 0.6, specularIntensity: 0.45, envMapIntensity: 0.65, vertexColors: true, side: THREE.DoubleSide,
  }));
  return [hacer(false), hacer(true)];
};

const std = (color: string, rug = 0.6, metal = 0.2) =>
  mat(`s${color}|${rug}|${metal}`, () => new THREE.MeshStandardMaterial({color, roughness: rug, metalness: metal, vertexColors: true}));
/** Negro de las bocas de las tomas de aire (absorbe la luz: así se lee como un agujero). */
const boca = () => mat('boca', () => new THREE.MeshStandardMaterial({color: '#0B0C0E', roughness: 0.95, metalness: 0, side: THREE.DoubleSide}));
/** Cristal de cabina: tintado oscuro con reflejo fuerte; el dorado de los furtivos lleva oro en la capa. */
const cristal = (dorado = false) => mat(`cristal${dorado}`, () => new THREE.MeshPhysicalMaterial({
  color: dorado ? '#B89A52' : '#6F8798', roughness: 0.03, metalness: dorado ? 0.45 : 0.1, clearcoat: 1, clearcoatRoughness: 0.03,
  envMapIntensity: 1.8, transparent: true, opacity: dorado ? 0.62 : 0.42, depthWrite: false, side: THREE.DoubleSide,
}));
/** Cristal opaco de las ventanillas de los aviones grandes (por dentro no hay nada que ver). */
const cristalOpaco = () => mat('cristalOpaco', () => new THREE.MeshPhysicalMaterial({color: '#25323D', roughness: 0.04, metalness: 0.3,
  clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6, vertexColors: true}));
/** Luz (navegación, escape): emite un poco de día, más de noche. */
const luz = (color: string, intensidad = 2) => mat(`l${color}|${intensidad}`, () => {
  const m = new THREE.MeshStandardMaterial({color, emissive: color, emissiveIntensity: intensidad * 0.5, roughness: 0.4});
  m.userData.luzDia = intensidad * 0.5;
  m.userData.luzNoche = intensidad;
  return m;
});

// ── Piezas comunes ───────────────────────────────────────────────────────────────

/** Pétalos de la tobera: franjas de metal quemado con juntas, en la uv que da la vuelta. */
const texTobera = () => lienzo('tobera', 256, 64, (c, w, h) => {
  const gr = c.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#77706A');
  gr.addColorStop(0.5, '#5B5652');
  gr.addColorStop(1, '#3B3836');
  c.fillStyle = gr;
  c.fillRect(0, 0, w, h);
  const n = 16;
  for (let i = 0; i < n; i++) {
    const x = (i / n) * w;
    c.fillStyle = i % 2 ? 'rgba(255,240,220,0.06)' : 'rgba(0,0,0,0.12)';
    c.fillRect(x, 0, w / n, h);
    c.fillStyle = 'rgba(15,12,10,0.6)';
    c.fillRect(x, 0, 1.5, h);
  }
});

/**
 * Tobera de revolución (eje y, hacia atrás): carenado que se estrecha, anillo de pétalos y, dentro, el cono del
 * escape con un resplandor tenue.
 */
const tobera = (g: THREE.Object3D, x: number, y: number, z: number, r: number, largo: number) => {
  const geo = memo(`tob${r}|${largo}`, () => {
    const pts = [[r, 0], [r * 0.97, -largo * 0.45], [r * 0.9, -largo], [r * 0.82, -largo * 0.96], [r * 0.8, -largo * 0.6]];
    const l = new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 28);
    const uv = l.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, i % pts.length / (pts.length - 1));
    return conAO(l, 0.85);
  });
  const metal = mat('tobera', () => {
    const t = texTobera().clone();
    t.repeat.set(1, 1);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({map: t, roughness: 0.42, metalness: 0.75, vertexColors: true, side: THREE.DoubleSide});
  });
  poner(g, geo, metal, x, y, z);
  const fondo = poner(g, memo(`tobf${r}`, () => conAO(new THREE.CircleGeometry(r * 0.8, 20).rotateX(Math.PI / 2), 1)), luz('#6B3A20', 0.6),
    x, y - largo * 0.6, z);
  fondo.castShadow = false;
};

/** Misil aire-aire en su raíl (eje y): cuerpo blanco grisáceo, ojiva, cuatro aletas de cola y cuatro canard. */
const misil = (g: THREE.Object3D, x: number, y: number, z: number, largo: number, r: number) => {
  const cuerpo = memo(`mis${largo}|${r}`, () => conAO(new THREE.LatheGeometry([[0.001, largo / 2], [r * 0.5, largo / 2 - r * 1.2],
    [r, largo / 2 - r * 3], [r, -largo / 2], [0.001, -largo / 2]].map(([a, b]) => new THREE.Vector2(a, b)), 12), 0.8));
  poner(g, cuerpo, std('#C9CCCA', 0.5, 0.1), x, y, z);
  const aleta = memo(`misa${largo}|${r}`, () => {
    const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(r * 2.4, -r * 1.6), new THREE.Vector2(r * 2.4, -r * 3),
      new THREE.Vector2(0, -r * 3.4)]);
    return conAO(new THREE.ExtrudeGeometry(s, {depth: r * 0.12, bevelEnabled: false}).translate(0, 0, -r * 0.06), 1);
  });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const o = poner(g, aleta, std('#B9BCBA', 0.5, 0.1), x, y - largo / 2 + r * 3.4, z);
    o.rotation.set(0, a, 0);
  }
  // Raíl de lanzamiento.
  poner(g, memo(`rail${largo}`, () => conAO(new THREE.BoxGeometry(r * 0.7, largo * 0.75, r * 1.2))), std('#5A6066', 0.6, 0.3), x, y, z + r * 1.3);
};

/** Luces de navegación: roja a babor (izquierda), verde a estribor. */
const lucesPunta = (g: THREE.Object3D, x: number, y: number, z: number) => {
  const geo = memo('foco', () => new THREE.SphereGeometry(0.07, 8, 6));
  poner(g, geo, luz('#FF3B30'), -x, y, z).castShadow = false;
  poner(g, geo, luz('#38E07B'), x, y, z).castShadow = false;
};

/** Barra recta entre dos puntos (sondas, antenas, pértigas). */
const barra = (g: THREE.Object3D, m: THREE.Material, a: number[], b: number[], r: number, lados = 8) => {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const d = vb.clone().sub(va);
  const o = poner(g, memo(`bar${r}|${lados}`, () => conAO(new THREE.CylinderGeometry(r, r, 1, lados), 1)), m);
  o.position.copy(va).addScaledVector(d, 0.5);
  o.scale.y = d.length();
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return o;
};

// ── Insignias ────────────────────────────────────────────────────────────────────

type Dibujo = (c: CanvasRenderingContext2D, s: number) => void;
const aros = (...colores: string[]): Dibujo => (c, s) => {
  colores.forEach((col, i) => {
    c.beginPath();
    c.arc(s / 2, s / 2, (s / 2) * (1 - i / colores.length) - 1, 0, Math.PI * 2);
    c.fillStyle = col;
    c.fill();
  });
};
const estrella = (c: CanvasRenderingContext2D, cx: number, cy: number, r: number, puntas = 5, k = 0.42) => {
  c.beginPath();
  for (let i = 0; i < puntas * 2; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / puntas;
    const rr = i % 2 ? r * k : r;
    c[i ? 'lineTo' : 'moveTo'](cx + rr * Math.cos(a), cy + rr * Math.sin(a));
  }
  c.closePath();
  c.fill();
};
const poligono = (c: CanvasRenderingContext2D, cx: number, cy: number, r: number, n: number) => {
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.PI * 2 * i) / n;
    c[i ? 'lineTo' : 'moveTo'](cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  c.closePath();
  c.fill();
};

/**
 * Escarapelas genéricas por colores (sin escudos detallados). Las de los aviones grises de EE. UU., Reino Unido y
 * Alemania van en baja visibilidad, como en servicio.
 */
const ESCARAPELAS: Record<string, Dibujo> = {
  USA: (c, s) => {
    // Estrella y barras en gris oscuro (baja visibilidad).
    c.fillStyle = '#41474D';
    c.fillRect(s * 0.02, s * 0.42, s * 0.96, s * 0.17);
    c.beginPath();
    c.arc(s / 2, s / 2, s * 0.3, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#7C848B';
    estrella(c, s / 2, s / 2 + s * 0.02, s * 0.27);
  },
  GBR: aros('#3D5A86', '#B0B6BC', '#A4373A'),
  DEU: (c, s) => {
    c.fillStyle = '#F2F2F2';
    c.fillRect(s * 0.38, s * 0.06, s * 0.24, s * 0.88);
    c.fillRect(s * 0.06, s * 0.38, s * 0.88, s * 0.24);
    c.fillStyle = '#1C1C1C';
    c.fillRect(s * 0.43, s * 0.12, s * 0.14, s * 0.76);
    c.fillRect(s * 0.12, s * 0.43, s * 0.76, s * 0.14);
  },
  FRA: aros('#C8202F', '#F4F4F4', '#1D3F8F'),
  ITA: aros('#C8202F', '#F4F4F4', '#1A8A3F'),
  ESP: aros('#C8202F', '#F2C230', '#C8202F'),
  GRC: aros('#1D5AAE', '#F4F4F4', '#1D5AAE'),
  // Irán (F-4E, F-5): aros verde, blanco y rojo.
  IRN: aros('#239F40', '#F4F4F4', '#DA0000'),
  IND: aros('#F08A24', '#F4F4F4', '#178A3A'),
  ISR: (c, s) => {
    aros('#2050A8', '#F4F4F4')(c, s);
    c.strokeStyle = '#2050A8';
    c.lineWidth = s * 0.06;
    for (const g of [0, Math.PI]) {
      c.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = g - Math.PI / 2 + (i * Math.PI * 2) / 3;
        c[i ? 'lineTo' : 'moveTo'](s / 2 + Math.cos(a) * s * 0.28, s / 2 + Math.sin(a) * s * 0.28);
      }
      c.closePath();
      c.stroke();
    }
  },
  SAU: aros('#1C7A3E', '#F4F4F4', '#1C7A3E'),
  JPN: aros('#F4F4F4', '#D0202E', '#D0202E'),
  KOR: (c, s) => {
    aros('#F4F4F4')(c, s);
    c.fillStyle = '#C8202F';
    c.beginPath();
    c.arc(s / 2, s / 2, s * 0.38, Math.PI, 0);
    c.fill();
    c.fillStyle = '#1D3F8F';
    c.beginPath();
    c.arc(s / 2, s / 2, s * 0.38, 0, Math.PI);
    c.fill();
    c.beginPath();
    c.arc(s / 2 + s * 0.19, s / 2, s * 0.19, Math.PI, 0);
    c.fill();
    c.fillStyle = '#C8202F';
    c.beginPath();
    c.arc(s / 2 - s * 0.19, s / 2, s * 0.19, 0, Math.PI);
    c.fill();
  },
  QAT: aros('#8A1538', '#F4F4F4', '#8A1538'),
  SGP: aros('#D0202E', '#F4F4F4', '#D0202E'),
  TUR: (c, s) => {
    // Cuadrados concéntricos rojo y blanco (aprox.).
    c.fillStyle = '#D0202E';
    c.fillRect(s * 0.08, s * 0.08, s * 0.84, s * 0.84);
    c.fillStyle = '#F4F4F4';
    c.fillRect(s * 0.27, s * 0.27, s * 0.46, s * 0.46);
  },
  EGY: aros('#C8202F', '#F4F4F4', '#1C1C1C'),
  POL: (c, s) => {
    c.fillStyle = '#F4F4F4';
    c.fillRect(s * 0.1, s * 0.1, s * 0.8, s * 0.8);
    c.fillStyle = '#D0202E';
    c.fillRect(s * 0.14, s * 0.14, s * 0.36, s * 0.36);
    c.fillRect(s * 0.5, s * 0.5, s * 0.36, s * 0.36);
  },
  TWN: (c, s) => {
    aros('#1D3F8F')(c, s);
    c.fillStyle = '#F4F4F4';
    estrella(c, s / 2, s / 2, s * 0.36, 12, 0.6);
    c.fillStyle = '#1D3F8F';
    c.beginPath();
    c.arc(s / 2, s / 2, s * 0.17, 0, Math.PI * 2);
    c.fill();
  },
  IDN: (c, s) => {
    c.fillStyle = '#D0202E';
    poligono(c, s / 2, s / 2 + s * 0.03, s * 0.46, 5);
    c.fillStyle = '#F4F4F4';
    poligono(c, s / 2, s / 2 + s * 0.03, s * 0.26, 5);
  },
  THA: aros('#C8202F', '#F4F4F4', '#1D3F8F', '#F4F4F4', '#C8202F'),
  PAK: aros('#1C6B3A', '#F4F4F4', '#1C6B3A'),
  AUS: aros('#1D3F8F', '#F4F4F4', '#C8202F'),
  SWE: (c, s) => {
    aros('#1D5AAE')(c, s);
    c.fillStyle = '#F2C230';
    for (const [a, b] of [[0.5, 0.3], [0.33, 0.62], [0.67, 0.62]]) {
      c.beginPath();
      c.arc(s * a, s * b, s * 0.11, 0, Math.PI * 2);
      c.fill();
    }
  },
  NLD: aros('#C8202F', '#F4F4F4', '#1D3F8F'),
  NOR: aros('#C8202F', '#F4F4F4', '#1D3F8F'),
  DNK: aros('#C8202F', '#F4F4F4', '#C8202F'),
  BEL: aros('#C8202F', '#F2C230', '#1C1C1C'),
  FIN: aros('#F4F4F4', '#1D5AAE', '#F4F4F4'),
  CHE: (c, s) => {
    c.fillStyle = '#D0202E';
    c.fillRect(s * 0.12, s * 0.12, s * 0.76, s * 0.76);
    c.fillStyle = '#F4F4F4';
    c.fillRect(s * 0.42, s * 0.24, s * 0.16, s * 0.52);
    c.fillRect(s * 0.24, s * 0.42, s * 0.52, s * 0.16);
  },
  // Emiratos: anillos con los colores de la bandera (simplificado; sin código oficial).
  ARE: aros('#00732F', '#FFFFFF', '#1A1A1A'),
  CAN: (c, s) => {
    aros('#1D3F8F', '#F4F4F4')(c, s);
    // Hoja de arce simplificada (estrella de once puntas roja).
    c.fillStyle = '#D0202E';
    c.beginPath();
    estrella(c, s / 2, s / 2 - s * 0.02, s * 0.2, 11, 0.55);
    c.fill();
  },
  BRA: (c, s) => {
    aros('#1C8A3E', '#F2C230', '#1D3F8F')(c, s);
    c.fillStyle = '#F4F4F4';
    estrella(c, s / 2, s / 2, s * 0.14);
  },
};
/** Bandera pequeña de la deriva, solo donde la llevan y es sencilla: franjas verticales u horizontales. */
const FRANJAS: Record<string, [boolean, string[]]> = {
  FRA: [true, ['#1D3F8F', '#F4F4F4', '#C8202F']], ITA: [true, ['#1A8A3F', '#F4F4F4', '#C8202F']],
  ESP: [false, ['#C8202F', '#F2C230', '#F2C230', '#C8202F']], IND: [false, ['#F08A24', '#F4F4F4', '#178A3A']],
  EGY: [false, ['#C8202F', '#F4F4F4', '#1C1C1C']], GRC: [false, ['#1D5AAE', '#F4F4F4', '#1D5AAE', '#F4F4F4', '#1D5AAE']],
  DEU: [false, ['#1C1C1C', '#D0202E', '#F2C230']], QAT: [true, ['#F4F4F4', '#8A1538', '#8A1538']],
  IDN: [false, ['#D0202E', '#F4F4F4']], THA: [false, ['#C8202F', '#F4F4F4', '#1D3F8F', '#1D3F8F', '#F4F4F4', '#C8202F']],
};

const texInsignia = (pais: string) => lienzo(`ins|${pais}`, 128, 128, (c, s) => {
  c.clearRect(0, 0, s, s);
  (ESCARAPELAS[pais] ?? aros('#5A6168', '#9AA1A7', '#5A6168'))(c, s);
});
const texFranjas = (pais: string) => lienzo(`fr|${pais}`, 96, 64, (c, w, h) => {
  const [vertical, cols] = FRANJAS[pais];
  cols.forEach((col, i) => {
    c.fillStyle = col;
    if (vertical) c.fillRect((i * w) / cols.length, 0, w / cols.length + 1, h);
    else c.fillRect(0, (i * h) / cols.length, w, h / cols.length + 1);
  });
});
const matCalco = (t: THREE.Texture, k: string) => mat(`calco${k}`, () => new THREE.MeshStandardMaterial({map: t, alphaTest: 0.5,
  transparent: false, roughness: 0.55, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2}));

const rayo = new THREE.Raycaster();
/**
 * Pega un calco plano sobre la superficie del avión: lanza un rayo desde `desde` en la dirección `dir` contra las
 * piezas pintadas y lo apoya en el punto de impacto, orientado a la normal y con el «arriba» del dibujo hacia `arriba`.
 */
const calcar = (g: THREE.Group, m: THREE.Material, ancho: number, alto: number, desde: number[], dir: number[], arriba: number[]) => {
  g.updateMatrixWorld(true);
  const blancos: THREE.Object3D[] = [];
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.userData.pintado) blancos.push(o); });
  rayo.set(new THREE.Vector3(...desde), new THREE.Vector3(...dir).normalize());
  const hit = rayo.intersectObjects(blancos, false)[0];
  if (!hit?.face) return;
  const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  if (n.dot(rayo.ray.direction) > 0) n.negate();
  const u = new THREE.Vector3(...arriba);
  const der = new THREE.Vector3().crossVectors(u, n).normalize();
  const up = new THREE.Vector3().crossVectors(n, der).normalize();
  const geo = memo(`calco${ancho}|${alto}`, () => conAO(new THREE.PlaneGeometry(ancho, alto), 1));
  const o = new THREE.Mesh(geo, m);
  o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(der, up, n));
  o.position.copy(hit.point).addScaledVector(n, 0.012);
  o.receiveShadow = true;
  o.userData.calco = true;
  g.add(o);
};

/**
 * Insignias de un país: escarapelas en el extradós de las dos alas y en los costados (en `ala` y `costado`, puntos
 * x, y del avión) y, si el país la lleva, bandera en la deriva (`deriva`: x, y, z de un punto de su cara).
 */
const insignias = (g: THREE.Group, pais: string, ala: [number, number], tam: number, costado?: [number, number, number],
  deriva?: [number, number, number]) => {
  const m = matCalco(texInsignia(pais), pais);
  for (const s of [-1, 1]) {
    calcar(g, m, tam, tam, [s * ala[0], ala[1], 30], [0, 0, -1], [0, 1, 0]);
    if (costado) calcar(g, m, tam * 0.7, tam * 0.7, [s * 30, costado[1], costado[2]], [-s, 0, 0], [0, 0, 1]);
  }
  if (deriva && FRANJAS[pais]) {
    const mf = matCalco(texFranjas(pais), `fr${pais}`);
    for (const s of [-1, 1]) calcar(g, mf, tam * 0.6, tam * 0.4, [s * 30 + deriva[0], deriva[1], deriva[2]], [-s, 0, 0], [0, 0, 1]);
  }
};

// ── Montaje ──────────────────────────────────────────────────────────────────────

/** Pieza pintada (con su simétrica si `espejo`). */
const pintado = (g: THREE.Object3D, P: THREE.Material[], geo: THREE.BufferGeometry, espejo = false) => {
  const o = poner(g, geo, P);
  o.userData.pintado = true;
  if (espejo) {
    const e = poner(g, memo(`${geo.uuid}|e`, () => espejar(geo)), P);
    e.userData.pintado = true;
  }
  return o;
};
const fuselaje = (g: THREE.Object3D, P: THREE.Material[], clave: string, secs: Sec[], n = 30, sub = 3, espejo = false) =>
  pintado(g, P, memo(`fus${clave}`, () => acabar(geoSecciones(secs, n, sub), 1.0)), espejo);
/** Conducto de toma de aire: como un fuselaje, abierto por delante (la primera sección es el labio) y con su boca negra. */
const toma = (g: THREE.Object3D, P: THREE.Material[], clave: string, secs: Sec[], espejo = false, n = 24) => {
  pintado(g, P, memo(`toma${clave}`, () => acabar(geoSecciones(secs, n, 3, undefined, [false, true]), 1.0)), espejo);
  bocaToma(g, clave, secs, secs[0][0], 0.14, espejo);
};
const superficie = (g: THREE.Object3D, P: THREE.Material[], clave: string, secs: SecAla[], espejo = true, m = 11) =>
  pintado(g, P, memo(`sup${clave}`, () => acabar(geoSuperficie(secs, m), 0.62, 0.85)), espejo);

/**
 * Cabina: burbuja de cristal (secciones), marcos del parabrisas y de la cubierta y, debajo, lo que se ve a través del
 * cristal: el fondo negro de la bañera (a la altura del lomo, hallada con un rayo), el asiento eyectable con su
 * reposacabezas, el casco del piloto y el visor del HUD. `asientos`: y de cada asiento (biplazas, dos).
 */
const cabina = (g: THREE.Group, P: THREE.Material[], clave: string, secs: Sec[], marcos: number[], dorado = false,
  asientos?: number[]) => {
  const S = secs.map(completar);
  const yMax = S[0][0], yMin = S[S.length - 1][0];
  const ys = asientos ?? [yMin + (yMax - yMin) * 0.42];
  // Lomo bajo la burbuja: rayo hacia abajo contra las piezas pintadas ya puestas.
  g.updateMatrixWorld(true);
  const blancos: THREE.Object3D[] = [];
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.userData.pintado) blancos.push(o); });
  const lomo = (y: number) => {
    rayo.set(new THREE.Vector3(0, y, 40), new THREE.Vector3(0, 0, -1));
    return rayo.intersectObjects(blancos, false)[0]?.point.z ?? seccionEn(secs, y)[4];
  };
  const zb = lomo((yMax + yMin) / 2);
  // Bañera: losa negra que ocupa la planta de la burbuja a la altura del lomo (un pelo por dentro del cristal).
  const banera = S.map((s) => {
    const [y, w, zt, , zm] = s;
    const z = Math.min(zt - 0.05, Math.max(zm, zb + 0.02));
    const k = Math.sqrt(Math.max(0, 1 - ((z - zm) / Math.max(1e-3, zt - zm)) ** 2));
    return [y, Math.max(0.01, w * k * 0.94), z + 0.015, z - 0.04, z, 4, 2, s[7]];
  });
  poner(g, memo(`banera${clave}`, () => conAO(acabar(geoSecciones(banera, 18, 2), 1.2, 0.6))), std('#16191C', 0.85, 0.1));
  const gris = std('#2B2F33', 0.7, 0.2);
  for (const y of ys) {
    const s = seccionEn(secs, y);
    const z0 = Math.max(zb + 0.02, s[4]);
    // El respaldo cae hacia atrás, donde la burbuja es más baja: se mide con la sección de detrás.
    const alto = Math.min(0.62, (Math.min(s[2], seccionEn(secs, y - 0.45)[2]) - z0) * 0.72);
    // Respaldo inclinado, reposacabezas y casco (gris oliva, visera oscura).
    const r = poner(g, memo('respaldo', () => conAO(new THREE.BoxGeometry(0.5, 0.12, 1).translate(0, 0, 0.5), 0.6)), gris, 0, y - 0.32, z0);
    r.scale.z = alto;
    r.rotation.x = -0.28;
    poner(g, memo('reposacabezas', () => conAO(new THREE.BoxGeometry(0.34, 0.16, 0.22), 0.7)), gris, 0, y - 0.32 - alto * 0.24, z0 + alto * 0.86);
    poner(g, memo('casco', () => conAO(new THREE.SphereGeometry(0.13, 14, 10).scale(0.95, 1.1, 1), 0.7)), std('#5E6255', 0.5, 0.1),
      0, y - 0.1 - alto * 0.18, z0 + alto * 0.74);
    poner(g, memo('visera', () => conAO(new THREE.SphereGeometry(0.135, 14, 8, -0.9, 1.8, 1.2, 0.9).rotateZ(Math.PI / 2), 1)),
      std('#1C1F22', 0.15, 0.6), 0, y - 0.1 - alto * 0.18, z0 + alto * 0.74);
  }
  // Visor del HUD tras el parabrisas: dos cristales verdosos en su soporte.
  const yh = yMax - (yMax - yMin) * 0.17;
  const sh = seccionEn(secs, yh);
  poner(g, memo('hud', () => conAO(new THREE.BoxGeometry(0.26, 0.02, 0.2).rotateX(0.35), 1)),
    mat('hudc', () => new THREE.MeshStandardMaterial({color: '#5C8F6A', roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.6})),
    0, yh, Math.max(zb + 0.12, sh[4] + 0.12));
  poner(g, memo(`cab${clave}`, () => conAO(acabar(geoSecciones(secs, 26, 4), 1.2, 0.35))), cristal(dorado)).castShadow = false;
  for (const y of marcos) {
    const s = seccionEn(secs, y);
    const a = [y + 0.05, s[1] * 1.05 + 0.025, s[2] + 0.03, s[3], s[4], s[5], s[6], s[7]];
    const b = [y - 0.05, s[1] * 1.05 + 0.025, s[2] + 0.03, s[3], s[4], s[5], s[6], s[7]];
    pintado(g, P, memo(`marco${clave}${y}`, () => acabar(geoSecciones([a, b], 20, 1, [-0.05, Math.PI + 0.05]), 1.2)));
  }
};

/**
 * Ventanas sobre una superficie de secciones: tiras de cristal entre `y0` y `y1` que siguen la forma (un pelo por
 * fuera), en los tramos de ángulo dados (fracciones de media vuelta: 0 = costado derecho, 0,5 = arriba).
 */
const ventanasArco = (g: THREE.Object3D, clave: string, secs: Sec[], y0: number, y1: number, tramos: number[][]) => {
  const v = [y0, y1].map((y) => { const s = seccionEn(secs, y); return [y, s[1] * 1.015 + 0.01, s[2] + 0.012, s[3], s[4], s[5], s[6], s[7]]; });
  for (const [a, b] of tramos) {
    poner(g, memo(`vent${clave}${a}`, () => conAO(acabar(geoSecciones(v, 10, 1, [a * Math.PI, b * Math.PI]), 1.2, 0.5))), cristalOpaco());
  }
};

/** Boca de una toma de aire: tapa negra con la forma de la sección, algo hundida tras el labio. */
const bocaToma = (g: THREE.Object3D, clave: string, secs: Sec[], y: number, hundida = 0.12, espejo = false) => {
  const s = seccionEn(secs, y);
  const k = 0.93;
  const t = [y - hundida, s[1] * k, s[4] + (s[2] - s[4]) * k, s[4] + (s[3] - s[4]) * k, s[4], s[5], s[6], s[7]];
  const t2 = [...t];
  t2[0] = y - hundida - 0.02;
  const geo = memo(`boca${clave}`, () => {
    const b = orientar(geoSecciones([t, t2], 24, 1)).toNonIndexed();
    b.computeVertexNormals();
    return conAO(b, 1);
  });
  poner(g, geo, boca());
  if (espejo) poner(g, memo(`boca${clave}|e`, () => espejar(geo)), boca());
};

/** Normaliza a largo 1 con el origen en el centro de la caja; guarda las medidas reales del modelo. */
const normalizar = (g: THREE.Group, datos: Record<string, unknown> = {}) => {
  g.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(g);
  const t = bb.getSize(new THREE.Vector3());
  const c = bb.getCenter(new THREE.Vector3());
  g.position.set(-c.x, -c.y, -c.z);
  const n = new THREE.Group();
  const esc = new THREE.Group();
  esc.scale.setScalar(1 / t.y);
  esc.add(g);
  n.add(esc);
  Object.assign(n.userData, {metros: [+t.y.toFixed(2), +t.x.toFixed(2), +t.z.toFixed(2)], vuela: true, ...datos});
  return n;
};

/** Esquema de pintura de un avión para un país: el propio del país si lo hay, si no el de serie. */
const esquema = (porDefecto: string, paises: Record<string, string>, pais?: string) => (pais && paises[pais]) || porDefecto;

// ── Familia F-16 (F-16 Block 70, F-16I Sufa y Mitsubishi F-2) ──────────────────────

type OpcionesF16 = {clave: string; dy: number; ala: SecAla[]; semiPlano: number; biplaza: boolean; cft: boolean; espina: boolean;
  marcos: number[]; tanques: boolean};

/**
 * F-16 y derivados: morro ojival con la cabina de burbuja muy adelantada, toma de aire ventral en «sonrisa», ala en
 * delta recortado con raíz extendida (strake) fundida en el fuselaje, una deriva con el carenado del paracaídas,
 * planos de cola con anhedro, dos aletas ventrales y misiles en las puntas de ala. `dy` alarga el morro (F-2).
 */
const familiaF16 = (o: OpcionesF16, P: THREE.Material[]) => {
  const g = new THREE.Group();
  const d = o.dy;
  const k = o.clave;
  enConjunto(g, 'Fuselage and nose radome', () => fuselaje(g, P, k, [[15.0 + d, 0.02, 0.34, 0.28, 0.31], [14.5 + d, 0.26, 0.55, 0.06, 0.3], [13.7 + d, 0.42, 0.74, -0.1, 0.3],
    [12.9 + d * 0.6, 0.5, 0.86, -0.2, 0.28, 2.2, 2.2], [11.8, 0.56, 0.92, -0.3, 0.2, 2.4, 2.4], [10.6, 0.62, 0.92, -0.36, 0.15, 2.6, 2.6],
    [9.0, 0.72, 0.88, -0.42, 0.1, 3, 3], [7.0, 0.8, 0.84, -0.48, 0.05, 3.4, 3.2], [4.5, 0.78, 0.8, -0.48, 0.05, 3.4, 3.2],
    [2.5, 0.66, 0.7, -0.45, 0.05, 3, 3], [1.0, 0.54, 0.56, -0.44, 0.06, 2.4, 2.4], [0.6, 0.5, 0.52, -0.42, 0.05, 2.2, 2.2]]));
  // Toma ventral: boca ancha y baja (la «sonrisa») que se funde con el vientre hacia atrás.
  const kt = d > 0.2 ? 1.06 : 1;
  enConjunto(g, 'Ventral engine air intake', () => toma(g, P, k, [[10.4, 0.5 * kt, -0.22, -1.18, -0.72, 2.6, 2.4], [9.0, 0.52 * kt, -0.2, -1.16, -0.72, 2.6, 2.6],
    [7.0, 0.54, -0.2, -1.0, -0.62, 2.6, 2.8], [5.0, 0.52, -0.2, -0.78, -0.5, 2.6, 2.8], [3.5, 0.45, -0.2, -0.56, -0.4, 2.4, 2.6]]));
  enConjunto(g, 'Wing', () => superficie(g, P, `${k}ala`, o.ala));
  enConjunto(g, 'Horizontal stabilators', () => superficie(g, P, `${k}plano`, [[0.5, 2.3, 0.05, 2.3, 0.12], [o.semiPlano, 0.75, -0.3, 0.95, 0.04]]));
  enConjunto(g, 'Vertical tail', () => superficie(g, P, `${k}deriva`, derivaSecs(0, 0.55, 0, [[0, 4.35, 3.7, 0.2], [0.3, 4.05, 3.35, 0.16], [2.75, 1.45, 1.15, 0.06]]), false));
  // Carenado del paracaídas de frenado en la base trasera de la deriva.
  enConjunto(g, 'Drag-chute fairing', () => fuselaje(g, P, `${k}chute`, [[1.6, 0.04, 0.92, 0.7, 0.8], [1.2, 0.2, 1.02, 0.55, 0.78], [0.3, 0.2, 1.02, 0.55, 0.78], [0.2, 0.14, 0.96, 0.62, 0.78]], 14, 2));
  enConjunto(g, 'Ventral fins', () => superficie(g, P, `${k}ventral`, derivaSecs(0.42, -0.38, Math.PI - 0.5, [[0, 2.7, 1.25, 0.05], [0.6, 2.4, 0.8, 0.03]])));
  enConjunto(g, o.clave === 'f16' ? 'F110-GE-129 engine nozzle' : 'Engine nozzle', () => tobera(g, 0, 0.62, 0.05, 0.48, 1.0));
  // Cabina de burbuja (monoplaza) o alargada (biplaza).
  enConjunto(g, 'Cockpit canopy', () => {
    const fin = o.biplaza ? 8.4 : 9.4;
    cabina(g, P, k, [[13.4 + d * 0.6, 0.04, 0.72, 0.62, 0.66], [13.0 + d * 0.6, 0.3, 1.12, 0.6, 0.62], [12.2, 0.44, 1.42, 0.62, 0.62],
      [o.biplaza ? 10.2 : 11.2, 0.45, 1.46, 0.64, 0.64], [fin + 0.8, 0.36, 1.27, 0.68, 0.68], [fin, 0.08, 0.98, 0.78, 0.78]], o.marcos, false, o.biplaza ? [11.75, 10.05] : undefined);
  });
  enConjunto(g, 'Nose pitot boom', () => barra(g, std('#3A3F44', 0.4, 0.6), [0, 15.0 + d, 0.31], [0, 15.45 + d, 0.31], 0.018));
  if (o.espina) {
    // Joroba dorsal del F-16I/D (aviónica) desde la cabina hasta la deriva.
    enConjunto(g, 'Dorsal avionics spine', () => fuselaje(g, P, `${k}espina`, [[9.2, 0.1, 1.0, 0.6, 0.8], [8.4, 0.36, 1.2, 0.5, 0.8, 2.2, 2], [5.5, 0.36, 1.12, 0.5, 0.8, 2.2, 2],
      [3.6, 0.2, 0.9, 0.55, 0.75], [3.0, 0.04, 0.78, 0.65, 0.72]], 18));
  }
  if (o.cft) {
    // Depósitos conformes sobre el encastre del ala, a ambos lados del lomo.
    enConjunto(g, 'Conformal fuel tanks', () => fuselaje(g, P, `${k}cft`, [[9.6, 0.04, 0.82, 0.62, 0.72, 2, 2, 0.74], [9.0, 0.26, 0.98, 0.5, 0.72, 2.4, 2, 0.76],
      [5.0, 0.28, 0.96, 0.5, 0.72, 2.4, 2, 0.78], [4.0, 0.06, 0.8, 0.62, 0.72, 2, 2, 0.74]], 18, 3, true));
  }
  // Misiles en las puntas de ala y, si va de ferry, dos depósitos subalares de 370 galones.
  const tip = o.ala[o.ala.length - 1];
  enConjunto(g, 'Wingtip missiles', () => {
    for (const s of [-1, 1]) misil(g, s * (tip[0] + 0.14), tip[1] - tip[3] * 0.5 + 0.4, tip[2] - 0.05, 3.65, 0.09);
  });
  if (o.tanques) enConjunto(g, '370-gallon external fuel tanks and pylons', () => {
    for (const s of [-1, 1]) {
      poner(g, memo('tanque370', () => conAO(new THREE.LatheGeometry([[0.001, 2.4], [0.18, 1.9], [0.33, 0.9], [0.34, -0.6], [0.22, -1.8],
        [0.001, -2.2]].map(([a, b]) => new THREE.Vector2(a, b)), 16), 0.75)), P[1], s * 2.35, 5.2, -0.62);
      poner(g, memo('pilon16', () => conAO(new THREE.BoxGeometry(0.08, 1.6, 0.4))), P[1], s * 2.35, 5.4, -0.15);
    }
  });
  enConjunto(g, 'Navigation lights', () => lucesPunta(g, tip[0] - 0.05, tip[1] - tip[3] * 0.3, tip[2] + 0.06));
  return g;
};

const f16 = (pais?: string) => {
  const P = pintura(esquema('gris-viper', {ISR: 'desierto-isr', GRC: 'egeo', PAK: 'gris-claro', EGY: 'gris-claro'}, pais));
  const g = familiaF16({clave: 'f16', dy: 0, ala: [[0.55, 11.0, 0.12, 7.6, 0.16], [1.0, 7.9, 0.12, 4.5, 0.17], [4.72, 4.67, 0.12, 1.1, 0.05]],
    semiPlano: 2.8, biplaza: false, cft: false, espina: false, marcos: [10.4], tanques: true}, P);
  enConjunto(g, 'National insignia', () => insignias(g, pais ?? 'USA', [3.0, 5.3], 0.85, [0, 8.6, -0.75], [0, 2.6, 2.2]));
  return normalizar(g, {modelo: 'F-16 Block 70'});
};

const f16i = (pais?: string) => {
  const P = pintura(esquema('desierto-isr', {}, pais));
  const g = familiaF16({clave: 'f16i', dy: 0, ala: [[0.55, 11.0, 0.12, 7.6, 0.16], [1.0, 7.9, 0.12, 4.5, 0.17], [4.72, 4.67, 0.12, 1.1, 0.05]],
    semiPlano: 2.8, biplaza: true, cft: true, espina: true, marcos: [12.0, 10.3], tanques: true}, P);
  insignias(g, pais ?? 'ISR', [3.0, 5.3], 0.85, [0, 8.6, -0.75], [0, 2.6, 2.2]);
  return normalizar(g, {modelo: 'F-16I Sufa'});
};

/** F-2: un F-16 agrandado (ala un 25 % mayor y menos flechada, morro más largo, cabina de tres piezas), azul marino. */
const f2 = (pais?: string) => {
  const P = pintura(esquema('azul-f2', {}, pais));
  const g = familiaF16({clave: 'f2', dy: 0.5, ala: [[0.55, 11.4, 0.12, 8.0, 0.17], [1.0, 8.5, 0.12, 5.1, 0.18], [5.42, 5.65, 0.12, 1.45, 0.05]],
    semiPlano: 3.05, biplaza: false, cft: false, espina: false, marcos: [13.15, 10.4], tanques: false}, P);
  insignias(g, pais ?? 'JPN', [3.4, 5.9], 0.9, [0, 8.6, -0.75], [0, 2.6, 2.2]);
  return normalizar(g, {modelo: 'Mitsubishi F-2'});
};

// ── F-15 Eagle II / Strike Eagle ─────────────────────────────────────────────────

/**
 * F-15 (EX/SA/I/K/QA; F-15J): fuselaje ancho y plano entre los dos motores, tomas rectangulares con rampa que vuela
 * por delante, ala grande de 45° con puntas recortadas, dos derivas verticales sobre las vigas de cola, planos de cola
 * que sobresalen tras las toberas, depósitos conformes (no en el F-15J, que además es monoplaza).
 */
const f15 = (pais?: string) => {
  const P = pintura(esquema('gris-eagle', {ISR: 'desierto-isr', KOR: 'gris-oscuro', SGP: 'gris-oscuro', QAT: 'gris-dos-tonos'}, pais));
  const g = new THREE.Group();
  const jpn = pais === 'JPN';
  fuselaje(g, P, 'f15', [[19.4, 0.02, 0.26, 0.18, 0.22], [18.7, 0.3, 0.56, -0.12, 0.22], [17.6, 0.5, 0.78, -0.32, 0.2],
    [16.4, 0.6, 0.9, -0.45, 0.15, 2.2, 2.4], [14.6, 0.66, 0.98, -0.52, 0.1, 2.4, 2.6], [13.0, 0.74, 1.0, -0.55, 0.1, 2.6, 3],
    [11.5, 1.1, 0.92, -0.58, 0.1, 3.2, 3.6], [9.5, 1.45, 0.8, -0.6, 0.1, 4, 4.5], [6.0, 1.5, 0.72, -0.6, 0.05, 4.5, 4.5],
    [3.0, 1.42, 0.66, -0.55, 0.05, 4.5, 4.5], [1.2, 1.25, 0.62, -0.55, 0.05, 4, 4]], 32);
  // Tomas rectangulares a los costados de la cabina y su rampa superior (el labio de arriba vuela por delante).
  toma(g, P, 'f15', [[13.6, 0.5, 0.62, -0.78, -0.08, 7, 7, 1.22], [12.2, 0.52, 0.62, -0.8, -0.08, 6, 6, 1.22], [10.0, 0.5, 0.62, -0.72, -0.05, 5, 5, 1.18],
    [7.0, 0.4, 0.55, -0.62, -0.03, 4, 4, 1.1], [5.0, 0.2, 0.4, -0.45, 0, 3, 3, 1.0]], true);
  for (const s of [-1, 1]) poner(g, memo('rampa15', () => conAO(new THREE.BoxGeometry(1.04, 0.9, 0.07))), P[0], s * 1.22, 13.85, 0.62).userData.pintado = true;
  if (!jpn) {
    fuselaje(g, P, 'f15cft', [[12.6, 0.05, 0.25, -0.2, 0.0, 2, 2, 1.72], [11.8, 0.3, 0.35, -0.6, -0.1, 3, 3, 1.75],
      [7.6, 0.3, 0.35, -0.6, -0.1, 3, 3, 1.75], [6.4, 0.06, 0.15, -0.3, -0.1, 2, 2, 1.68]], 18, 3, true);
    // Misiles AIM-120 en carga tangencial bajo los depósitos conformes.
    for (const s of [-1, 1]) for (const y of [8.4, 11.0]) misil(g, s * 1.8, y, -0.78, 3.65, 0.09);
  }
  superficie(g, P, 'f15ala', [[1.4, 10.6, 0.5, 5.8, 0.34], [5.9, 6.0, 0.4, 2.4, 0.09], [6.52, 5.0, 0.38, 1.4, 0.06]]);
  superficie(g, P, 'f15plano', [[1.6, 3.6, 0.1, 2.9, 0.14], [4.3, 0.6, 0.1, 1.0, 0.05]]);
  // Vigas de cola bajo las derivas.
  fuselaje(g, P, 'f15viga', [[5.8, 0.05, 0.45, 0.2, 0.3, 2, 2, 1.55], [5.0, 0.24, 0.58, 0.02, 0.3, 2.4, 2.4, 1.55],
    [1.0, 0.24, 0.52, 0.02, 0.28, 2.4, 2.4, 1.55], [0.0, 0.12, 0.42, 0.15, 0.28, 2, 2, 1.55]], 16, 3, true);
  superficie(g, P, 'f15deriva', derivaSecs(1.55, 0.5, 0.0, [[0, 5.3, 3.9, 0.22], [3.05, 2.05, 1.45, 0.07]]));
  for (const s of [-1, 1]) tobera(g, s * 0.62, 1.25, 0.05, 0.56, 1.2);
  const fin = jpn ? 13.4 : 12.0;
  cabina(g, P, 'f15' + (jpn ? 'j' : ''), [[17.0, 0.04, 0.82, 0.74, 0.76], [16.5, 0.36, 1.22, 0.7, 0.7], [15.6, 0.5, 1.5, 0.72, 0.72],
    [jpn ? 14.8 : 14.0, 0.52, 1.56, 0.74, 0.74], [fin + 0.8, 0.44, 1.38, 0.76, 0.76], [fin, 0.1, 1.05, 0.82, 0.82]], jpn ? [16.35] : [16.35, 14.4], false,
    jpn ? [15.2] : [15.45, 13.55]);
  lucesPunta(g, 6.5, 5.2, 0.42);
  insignias(g, pais ?? 'USA', [4.4, 5.9], 1.05, [0, 12.6, 0.1], [0, 3.4, 2.3]);
  return normalizar(g, {modelo: 'F-15EX'});
};

/**
 * F-16E/F Block 60 «Desert Falcon» (Emiratos, 80 entregados en 2004-2007; el F-16 más avanzado hasta el Block 70).
 * 15,06 × 9,45 × 5,09 m (ficha de Lockheed Martin; el alto con el lomo del F). Rasgos propios frente al Block 70: los
 * DEPÓSITOS CONFORMES sobre el encastre del ala y, en el biplaza F (el más visto), la joroba dorsal de aviónica; el
 * FLIR integrado de navegación sobre el morro, delante del parabrisas, y la toma ampliada del F110-GE-132. Pintura
 * de desierto de dos tonos de la UAEAF.
 */
const f16b60 = (pais?: string) => {
  const P = pintura(esquema('desierto-uae', {}, pais));
  const g = familiaF16({clave: 'f16b60', dy: 0, ala: [[0.55, 11.0, 0.12, 7.6, 0.16], [1.0, 7.9, 0.12, 4.5, 0.17], [4.72, 4.67, 0.12, 1.1, 0.05]],
    semiPlano: 2.8, biplaza: true, cft: true, espina: true, marcos: [12.0, 10.3], tanques: true}, P);
  // Torreta del FLIR integrado (AN/ASQ-32) encima del morro, con su ventana oscura.
  fuselaje(g, P, 'f16b60flir', [[14.3, 0.02, 0.62, 0.42, 0.5], [14.0, 0.13, 0.74, 0.42, 0.55], [13.55, 0.13, 0.76, 0.44, 0.58],
    [13.3, 0.04, 0.7, 0.5, 0.6]], 12, 2);
  poner(g, memo('flirb60', () => conAO(new THREE.SphereGeometry(0.1, 10, 8).scale(1, 0.6, 1))), cristalOpaco(), 0, 14.05, 0.66);
  insignias(g, pais ?? 'ARE', [3.0, 5.3], 0.85, [0, 8.6, -0.75], [0, 2.6, 2.2]);
  return normalizar(g, {modelo: 'F-16F Block 60'});
};

// ── F/A-18E/F Super Hornet ───────────────────────────────────────────────────────

/**
 * Super Hornet biplaza (F): extensiones del borde de ataque (LEX) muy largas que nacen junto a la cabina, tomas
 * trapezoidales bajo ellas, ala trapezoidal con poca flecha, dos derivas inclinadas hacia fuera por delante de los
 * planos de cola, dos toberas y Sidewinder en las puntas.
 */
const fa18 = (pais?: string) => {
  const P = pintura(esquema('gris-navy', {}, pais));
  const g = new THREE.Group();
  fuselaje(g, P, 'fa18', [[18.3, 0.02, 0.22, 0.12, 0.17], [17.5, 0.34, 0.5, -0.2, 0.15], [16.3, 0.54, 0.74, -0.4, 0.14],
    [14.8, 0.62, 0.86, -0.5, 0.1, 2.2, 2.4], [13.0, 0.66, 0.9, -0.55, 0.1, 2.3, 2.5], [11.0, 0.72, 0.86, -0.6, 0.1, 2.6, 2.6],
    [8.5, 1.0, 0.76, -0.64, 0.05, 3.5, 3], [5.0, 1.1, 0.7, -0.6, 0.05, 4, 3.5], [2.5, 1.0, 0.6, -0.5, 0.05, 4, 3],
    [1.0, 0.95, 0.52, -0.45, 0.02, 4, 3]], 32);
  // LEX: placa fina y ancha desde el costado de la cabina hasta el borde de ataque del ala.
  superficie(g, P, 'fa18lex', [[0.5, 15.4, 0.22, 7.6, 0.14], [1.15, 12.6, 0.22, 4.9, 0.12], [1.55, 10.2, 0.22, 2.4, 0.1], [1.75, 8.9, 0.22, 1.0, 0.06]]);
  toma(g, P, 'fa18', [[10.4, 0.36, 0.0, -0.82, -0.4, 1.5, 1.5, 1.08], [9.0, 0.38, 0.02, -0.82, -0.4, 1.7, 1.7, 1.06],
    [7.0, 0.34, 0.02, -0.7, -0.35, 2, 2, 1.0], [5.2, 0.2, 0.0, -0.5, -0.25, 2, 2, 0.9]], true);
  superficie(g, P, 'fa18ala', [[1.2, 8.6, 0.2, 4.8, 0.3], [6.81, 5.6, 0.2, 2.0, 0.08]]);
  superficie(g, P, 'fa18plano', [[0.9, 2.9, 0.05, 2.8, 0.14], [3.45, 0.75, 0.05, 1.25, 0.05]]);
  superficie(g, P, 'fa18deriva', derivaSecs(1.0, 0.5, 0.35, [[0, 6.3, 3.6, 0.2], [3.0, 3.7, 1.55, 0.07]]));
  for (const s of [-1, 1]) tobera(g, s * 0.55, 1.05, 0.04, 0.48, 1.05);
  cabina(g, P, 'fa18', [[16.4, 0.04, 0.78, 0.7, 0.72], [15.9, 0.34, 1.16, 0.66, 0.66], [15.0, 0.47, 1.42, 0.68, 0.68],
    [13.2, 0.48, 1.46, 0.7, 0.7], [11.8, 0.38, 1.25, 0.74, 0.74], [11.0, 0.08, 0.96, 0.8, 0.8]], [15.75, 13.6], false, [14.75, 13.0]);
  for (const s of [-1, 1]) misil(g, s * 6.95, 6.2, 0.2, 2.9, 0.064);
  // Depósitos de 480 galones bajo las alas (configuración habitual de patrulla y de cisterna compañera).
  for (const s of [-1, 1]) {
    poner(g, memo('tanque480', () => conAO(new THREE.LatheGeometry([[0.001, 2.7], [0.2, 2.1], [0.38, 1.0], [0.39, -0.8], [0.25, -2.0],
      [0.001, -2.5]].map(([a, b]) => new THREE.Vector2(a, b)), 16), 0.75)), P[1], s * 2.6, 6.0, -0.55);
    poner(g, memo('pilon18', () => conAO(new THREE.BoxGeometry(0.1, 1.8, 0.45))), P[1], s * 2.6, 6.3, -0.05);
  }
  lucesPunta(g, 6.75, 5.0, 0.24);
  insignias(g, pais ?? 'USA', [4.4, 6.3], 1.0, [0, 12.2, 0.1], [1.0, 4.6, 2.2]);
  return normalizar(g, {modelo: 'F/A-18F'});
};

/**
 * CF-188A/B Hornet (F/A-18A/B «Hornet clásico», RCAF; ≈ 75 en servicio hasta la llegada del F-35). 17,07 × 12,31 ×
 * 4,66 m (ficha de la RCAF / Boeing; 11,43 m de envergadura sin los misiles de punta). Frente al Super Hornet: un
 * metro y pico más corto, LEX ESTRECHOS con la ranura junto al fuselaje, tomas en «D» redondeadas (no los trapecios
 * del E/F), ala más pequeña de borde de ataque recto y derivas menores. Rasgo canadiense: la FALSA CABINA pintada en
 * el vientre bajo la real (para confundir al enemigo en el combate cercano) y la hoja de arce en el fuselaje.
 */
const cf188 = (pais?: string) => {
  const P = pintura(esquema('gris-cf188', {USA: 'gris-navy', AUS: 'gris-navy', ESP: 'gris-navy', FIN: 'gris-navy', CHE: 'gris-navy',
    KWT: 'gris-navy', MYS: 'gris-navy'}, pais));
  const g = new THREE.Group();
  fuselaje(g, P, 'cf188', [[17.07, 0.02, 0.2, 0.1, 0.15], [16.4, 0.3, 0.46, -0.18, 0.14], [15.3, 0.5, 0.7, -0.38, 0.13],
    [13.9, 0.58, 0.82, -0.48, 0.1, 2.2, 2.4], [12.2, 0.62, 0.86, -0.52, 0.1, 2.3, 2.5], [10.4, 0.68, 0.82, -0.56, 0.1, 2.6, 2.6],
    [8.0, 0.92, 0.72, -0.6, 0.05, 3.4, 3], [4.8, 1.0, 0.66, -0.56, 0.05, 3.8, 3.4], [2.4, 0.92, 0.56, -0.48, 0.05, 3.8, 3],
    [1.0, 0.88, 0.5, -0.42, 0.02, 3.8, 3]], 32);
  // LEX estrechos (la mitad de ancho que en el Super Hornet) con la ranura de capa límite junto al fuselaje.
  superficie(g, P, 'cf188lex', [[0.62, 14.5, 0.2, 6.5, 0.12], [0.95, 12.2, 0.2, 4.3, 0.1], [1.25, 10.0, 0.2, 2.2, 0.08], [1.45, 8.7, 0.2, 1.0, 0.05]]);
  for (const s of [-1, 1]) poner(g, memo('cf188ranura', () => conAO(new THREE.BoxGeometry(0.05, 3.4, 0.06))), boca(), s * 0.66, 11.6, 0.16);
  // Tomas en «D»: semicírculo hacia fuera, cara plana contra el fuselaje.
  toma(g, P, 'cf188', [[9.8, 0.34, -0.05, -0.8, -0.42, 2.0, 1.6, 1.0], [8.6, 0.36, -0.03, -0.8, -0.42, 2.0, 1.8, 0.99],
    [6.8, 0.32, -0.02, -0.68, -0.36, 2.2, 2.2, 0.94], [5.0, 0.18, -0.02, -0.48, -0.25, 2, 2, 0.85]], true);
  superficie(g, P, 'cf188ala', [[1.1, 8.0, 0.2, 4.3, 0.28], [5.72, 5.5, 0.2, 1.75, 0.08]]);
  superficie(g, P, 'cf188plano', [[0.85, 2.7, 0.05, 2.5, 0.13], [3.3, 0.85, 0.05, 1.1, 0.05]]);
  superficie(g, P, 'cf188deriva', derivaSecs(0.95, 0.48, 0.35, [[0, 5.9, 3.2, 0.19], [2.75, 3.6, 1.35, 0.07]]));
  for (const s of [-1, 1]) tobera(g, s * 0.5, 1.0, 0.04, 0.44, 1.0);
  cabina(g, P, 'cf188', [[15.3, 0.04, 0.74, 0.66, 0.68], [14.85, 0.32, 1.1, 0.62, 0.62], [14.0, 0.45, 1.36, 0.64, 0.64],
    [12.7, 0.46, 1.38, 0.66, 0.66], [11.6, 0.36, 1.18, 0.7, 0.7], [10.9, 0.08, 0.92, 0.76, 0.76]], [14.7], false, [13.4]);
  // Falsa cabina: silueta de cubierta en gris muy oscuro pintada bajo el morro.
  poner(g, memo('cf188falsa', () => conAO(new THREE.SphereGeometry(1, 16, 8).scale(0.34, 1.6, 0.05))), std('#2C3236', 0.55, 0.1), 0, 13.6, -0.5);
  for (const s of [-1, 1]) misil(g, s * 5.86, 5.9, 0.2, 2.9, 0.064);
  // Depósitos de 330 galones subalares (configuración de patrulla NORAD).
  for (const s of [-1, 1]) {
    poner(g, memo('tanque330', () => conAO(new THREE.LatheGeometry([[0.001, 2.3], [0.18, 1.8], [0.33, 0.9], [0.34, -0.7], [0.22, -1.7],
      [0.001, -2.1]].map(([a, b]) => new THREE.Vector2(a, b)), 16), 0.75)), P[1], s * 2.4, 5.8, -0.5);
    poner(g, memo('pilon188', () => conAO(new THREE.BoxGeometry(0.1, 1.6, 0.42))), P[1], s * 2.4, 6.1, -0.04);
  }
  lucesPunta(g, 5.66, 4.4, 0.24);
  insignias(g, pais ?? 'CAN', [3.9, 5.9], 0.95, [0, 11.4, 0.1], [0.95, 4.2, 2.0]);
  return normalizar(g, {modelo: 'CF-188 Hornet'});
};

// ── Dassault Rafale ──────────────────────────────────────────────────────────────

/**
 * Rafale: ala en delta de 48°, canard acoplado justo encima de las tomas, tomas semicirculares partidas bajo los
 * canard, deriva alta con la punta recortada, pértiga fija de reabastecimiento a la derecha del parabrisas y MICA en
 * las puntas.
 */
const rafale = (pais?: string) => {
  const P = pintura(esquema('gris-rafale', {IND: 'gris-dos-tonos', EGY: 'desierto-egy', GRC: 'egeo', QAT: 'gris-dos-tonos',
    IDN: 'gris-dos-tonos'}, pais));
  const g = new THREE.Group();
  fuselaje(g, P, 'rafale', [[15.2, 0.02, 0.16, 0.08, 0.12], [14.4, 0.3, 0.44, -0.16, 0.12], [13.4, 0.45, 0.64, -0.32, 0.1],
    [12.4, 0.52, 0.77, -0.42, 0.05, 2.2, 2.4], [11.2, 0.56, 0.84, -0.48, 0.0, 2.2, 2.5], [9.8, 0.62, 0.92, -0.52, 0.0, 2.4, 2.6],
    // Lomo alto tras la cabina y fuselaje ancho y plano donde se funde con el ala (el «cuerpo sustentador» del Rafale).
    [8.0, 0.92, 0.88, -0.56, -0.02, 3.2, 3], [5.5, 1.0, 0.76, -0.56, -0.02, 3.6, 3], [3.0, 0.92, 0.62, -0.5, 0.0, 3.2, 3],
    [1.0, 0.82, 0.5, -0.45, 0.0, 3, 3]], 32);
  toma(g, P, 'rafale', [[9.7, 0.32, 0.06, -0.66, -0.2, 2, 1.6, 0.86], [8.6, 0.34, 0.06, -0.66, -0.22, 2.2, 1.8, 0.88],
    [6.8, 0.3, 0.04, -0.6, -0.2, 2.4, 2, 0.84], [5.2, 0.14, 0.0, -0.45, -0.15, 2.4, 2, 0.78]], true);
  superficie(g, P, 'rafaleCanard', [[0.55, 10.7, 0.22, 2.0, 0.1], [2.05, 9.35, 0.3, 0.8, 0.04]]);
  superficie(g, P, 'rafaleAla', [[0.75, 8.3, -0.15, 7.0, 0.32], [5.45, 3.05, -0.12, 1.5, 0.06]]);
  superficie(g, P, 'rafaleDeriva', derivaSecs(0, 0.5, 0, [[0, 5.2, 4.2, 0.22], [2.4, 2.45, 1.5, 0.08], [2.95, 2.05, 1.0, 0.06]]), false);
  for (const s of [-1, 1]) tobera(g, s * 0.45, 1.05, 0.0, 0.42, 1.0);
  cabina(g, P, 'rafale', [[13.3, 0.04, 0.72, 0.62, 0.65], [12.7, 0.36, 1.1, 0.56, 0.58], [11.7, 0.46, 1.32, 0.58, 0.6],
    [10.4, 0.43, 1.27, 0.6, 0.6], [9.6, 0.1, 0.96, 0.7, 0.7]], [12.6]);
  // Pértiga fija de reabastecimiento en vuelo, a la derecha del parabrisas.
  barra(g, P[0], [0.27, 12.3, 0.56], [0.27, 13.7, 0.7], 0.045);
  barra(g, std('#3A3F44', 0.4, 0.6), [0.27, 13.7, 0.7], [0.27, 13.9, 0.72], 0.055);
  barra(g, std('#3A3F44', 0.4, 0.6), [0, 15.2, 0.12], [0, 15.6, 0.12], 0.018);
  for (const s of [-1, 1]) misil(g, s * 5.6, 2.4, -0.12, 3.1, 0.08);
  lucesPunta(g, 5.4, 2.7, -0.06);
  insignias(g, pais ?? 'FRA', [3.4, 4.6], 0.85, [0, 6.8, 0.1], [0, 2.4, 2.4]);
  return normalizar(g, {modelo: 'Rafale'});
};

// ── Eurofighter Typhoon ──────────────────────────────────────────────────────────

/**
 * Typhoon: canard muy adelantados bajo la cabina, toma ventral rectangular con el labio inferior móvil, delta de 53°,
 * deriva grande, dos toberas y las barquillas de guerra electrónica en las puntas de ala.
 */
const typhoon = (pais?: string) => {
  const P = pintura(esquema('gris-otan', {SAU: 'gris-claro', ESP: 'gris-claro'}, pais));
  const g = new THREE.Group();
  fuselaje(g, P, 'typhoon', [[15.96, 0.02, 0.2, 0.1, 0.15], [15.0, 0.34, 0.5, -0.2, 0.12], [13.8, 0.5, 0.72, -0.38, 0.1],
    [12.6, 0.56, 0.85, -0.45, 0.08, 2.2, 2.4], [11.3, 0.6, 0.88, -0.5, 0.05, 2.3, 2.5], [9.6, 0.68, 0.82, -0.55, 0.0, 2.6, 2.8],
    [7.5, 0.82, 0.72, -0.6, 0.0, 3, 3], [5.0, 0.85, 0.63, -0.6, 0.0, 3.2, 3], [2.5, 0.82, 0.55, -0.5, 0.0, 3, 3],
    [1.0, 0.8, 0.5, -0.45, 0.0, 3, 3]], 32);
  toma(g, P, 'typhoon', [[11.0, 0.62, -0.32, -1.2, -0.76, 3.2, 2.4], [9.6, 0.64, -0.3, -1.2, -0.76, 3, 2.6],
    [7.4, 0.62, -0.3, -1.05, -0.66, 3, 2.8], [5.4, 0.55, -0.3, -0.8, -0.55, 3, 2.8], [4.0, 0.45, -0.3, -0.6, -0.45, 2.6, 2.6]]);
  // Labio inferior de la toma (variable), un poco adelantado.
  poner(g, memo('labioTyphoon', () => conAO(new THREE.BoxGeometry(1.24, 0.5, 0.07))), P[1], 0, 11.05, -1.18).userData.pintado = true;
  superficie(g, P, 'typhoonCanard', [[0.5, 13.15, -0.12, 1.7, 0.09], [2.15, 11.95, -0.06, 0.7, 0.04]]);
  superficie(g, P, 'typhoonAla', [[0.8, 9.1, -0.08, 7.7, 0.32], [5.47, 2.9, -0.06, 1.25, 0.06]]);
  superficie(g, P, 'typhoonDeriva', derivaSecs(0, 0.5, 0, [[0, 5.6, 4.5, 0.22], [3.0, 2.25, 1.2, 0.07]]), false);
  for (const s of [-1, 1]) tobera(g, s * 0.46, 1.05, 0.0, 0.43, 1.0);
  cabina(g, P, 'typhoon', [[13.6, 0.04, 0.76, 0.66, 0.68], [13.0, 0.4, 1.15, 0.6, 0.62], [12.0, 0.48, 1.4, 0.62, 0.62],
    [10.6, 0.45, 1.35, 0.62, 0.62], [9.6, 0.1, 0.98, 0.7, 0.7]], [12.9]);
  barra(g, std('#3A3F44', 0.4, 0.6), [0, 15.96, 0.15], [0, 16.4, 0.15], 0.018);
  // Barquillas de guerra electrónica en las puntas (DASS).
  for (const s of [-1, 1]) {
    poner(g, memo('dassTyphoon', () => conAO(new THREE.LatheGeometry([[0.001, 0.9], [0.1, 0.65], [0.13, 0.2], [0.13, -0.6], [0.08, -0.85],
      [0.001, -0.9]].map(([a, b]) => new THREE.Vector2(a, b)), 12), 0.8)), P[0], s * 5.55, 2.4, -0.06);
  }
  lucesPunta(g, 5.55, 3.3, -0.06);
  insignias(g, pais ?? 'DEU', [3.3, 4.8], 0.85, [0, 6.6, 0.15], [0, 2.4, 2.4]);
  return normalizar(g, {modelo: 'Typhoon'});
};

// ── Saab JAS 39 Gripen E ─────────────────────────────────────────────────────────

/**
 * Gripen E: caza ligero monomotor, tomas en «D» a los costados de la cabina, canard de flecha acoplado justo delante
 * del ala, delta con diente de perro en el borde de ataque, deriva única y misiles IRIS-T en las puntas.
 */
const gripen = (pais?: string, c = false) => {
  // Gripen C (14,1 m): el tramo delante del ala es 1,1 m más corto que en el E (15,2 m). F encoge las cotas y > 6.
  const F = (y: number) => (c && y > 6 ? 6 + (y - 6) * (8.1 / 9.2) : y);
  const Fs = <T extends number[]>(ss: T[]) => ss.map((q) => [F(q[0]), ...q.slice(1)] as unknown as T);
  const P = pintura(esquema('gris-otan', {BRA: 'gris-dos-tonos', THA: 'gris-claro'}, pais));
  const g = new THREE.Group();
  fuselaje(g, P, c ? 'gripenC' : 'gripen', Fs([[15.2, 0.02, 0.15, 0.08, 0.1], [14.2, 0.32, 0.42, -0.2, 0.1], [13.0, 0.46, 0.62, -0.38, 0.08],
    [11.8, 0.52, 0.75, -0.45, 0.05, 2.2, 2.4], [10.6, 0.55, 0.8, -0.5, 0.0, 2.3, 2.5], [9.0, 0.6, 0.76, -0.52, 0.0, 2.5, 2.6],
    [7.0, 0.62, 0.68, -0.5, 0.0, 2.8, 2.8], [4.5, 0.62, 0.6, -0.48, 0.0, 2.8, 2.8], [2.2, 0.55, 0.52, -0.45, 0.0, 2.5, 2.5],
    [0.9, 0.48, 0.48, -0.42, 0.0, 2.2, 2.2]]), 30);
  toma(g, P, c ? 'gripenC' : 'gripen', Fs([[10.9, 0.3, 0.38, -0.46, -0.04, 1.7, 2, 0.74], [9.8, 0.32, 0.38, -0.48, -0.05, 1.9, 2.1, 0.76],
    [8.0, 0.28, 0.34, -0.44, -0.05, 2.2, 2.2, 0.72], [6.4, 0.12, 0.2, -0.3, -0.05, 2.2, 2.2, 0.62]]), true);
  superficie(g, P, c ? 'gripenCanardC' : 'gripenCanard', [[0.7, F(9.4), 0.22, 1.95, 0.1], [2.3, F(8.25), 0.24, 0.9, 0.04]]);
  superficie(g, P, 'gripenAla', [[0.7, 6.8, -0.18, 5.7, 0.26], [2.45, 5.05, -0.18, 3.65, 0.16], [2.5, 5.2, -0.18, 3.75, 0.15],
    [4.15, 2.95, -0.18, 1.4, 0.05]]);
  superficie(g, P, 'gripenDeriva', derivaSecs(0, 0.5, 0, [[0, 4.5, 3.6, 0.2], [2.4, 2.05, 1.05, 0.06]]), false);
  tobera(g, 0, 0.9, 0.0, 0.45, 0.95);
  cabina(g, P, c ? 'gripenC' : 'gripen', Fs([[12.6, 0.04, 0.7, 0.6, 0.62], [12.1, 0.36, 1.08, 0.55, 0.57], [11.0, 0.44, 1.28, 0.58, 0.58],
    [9.6, 0.4, 1.2, 0.58, 0.58], [8.7, 0.08, 0.88, 0.68, 0.68]]), [F(12.0)]);
  barra(g, std('#3A3F44', 0.4, 0.6), [0, F(15.2), 0.1], [0, F(15.2) + 0.45, 0.1], 0.016);
  for (const s of [-1, 1]) misil(g, s * 4.28, 2.4, -0.2, 2.94, 0.064);
  lucesPunta(g, 4.1, 2.4, -0.12);
  insignias(g, pais ?? 'SWE', [2.4, 4.0], 0.75, [0, 7.0, 0.15], [0, 2.2, 2.2]);
  return normalizar(g, {modelo: c ? 'Gripen C' : 'Gripen E'});
};

// ── Lockheed Martin F-22 Raptor ──────────────────────────────────────────────────

/**
 * F-22: fuselaje con aristas (sección en rombo en el morro, que se abre en las tomas), tomas «caret» inclinadas a los
 * costados de la cabina, ala en rombo (borde de ataque a 42°, de salida a −17°), planos de cola con la misma flecha
 * que sobresalen tras las toberas, dos derivas inclinadas 28° hacia fuera, toberas bidimensionales de empuje
 * vectorial (rectangulares) y cubierta de una pieza, sin marco, con cristal dorado. Cotas de planta a partir de la
 * planta publicada (aprox.).
 */
const f22 = (pais?: string) => {
  const P = pintura(esquema('gris-raptor', {}, pais));
  const g = new THREE.Group();
  fuselaje(g, P, 'f22', [[18.9, 0.02, 0.1, 0.03, 0.06, 1.4, 1.4], [18.0, 0.42, 0.36, -0.22, 0.05, 1.45, 1.5],
    [16.8, 0.68, 0.6, -0.36, 0.04, 1.55, 1.6], [15.4, 0.86, 0.8, -0.46, 0.04, 1.7, 1.7], [13.8, 0.98, 0.9, -0.54, 0.04, 1.9, 1.8],
    [12.0, 1.45, 0.86, -0.6, 0.04, 2.5, 2.1], [9.5, 1.9, 0.78, -0.62, 0.04, 3, 2.3], [6.5, 1.9, 0.72, -0.6, 0.04, 3, 2.3],
    [3.5, 1.62, 0.62, -0.52, 0.04, 3, 2.3], [1.3, 1.36, 0.52, -0.44, 0.04, 3, 2.3]], 32);
  toma(g, P, 'f22', [[13.3, 0.56, 0.36, -0.74, -0.18, 1.2, 1.3, 1.5], [12.0, 0.58, 0.4, -0.78, -0.18, 1.35, 1.4, 1.55],
    [9.6, 0.5, 0.38, -0.7, -0.18, 1.6, 1.6, 1.5], [7.4, 0.22, 0.22, -0.5, -0.15, 2, 2, 1.35]], true);
  superficie(g, P, 'f22ala', [[1.6, 11.4, 0.0, 8.1, 0.36], [3.5, 9.7, 0.02, 6.0, 0.22], [6.78, 6.56, 0.05, 1.6, 0.06]]);
  superficie(g, P, 'f22plano', [[1.25, 3.3, -0.02, 3.3, 0.16], [4.4, 0.5, -0.02, 1.05, 0.05]]);
  superficie(g, P, 'f22deriva', derivaSecs(1.5, 0.62, 0.49, [[0, 6.1, 3.9, 0.22], [2.55, 3.65, 1.55, 0.07]]));
  // Toberas 2D: carenado rectangular que se estrecha, con los flaps de arriba y abajo y la boca negra.
  for (const s of [-1, 1]) {
    const x = s * 0.66;
    fuselaje(g, P, `f22tob${s}`, [[1.5, 0.6, 0.44, -0.4, 0.02, 5, 5, x], [0.6, 0.6, 0.4, -0.36, 0.02, 6, 6, x],
      [-0.3, 0.56, 0.24, -0.2, 0.02, 7, 7, x]], 24, 2);
    poner(g, memo('f22boca', () => conAO(new THREE.BoxGeometry(0.98, 0.02, 0.34), 1)), boca(), x, -0.31, 0.02);
    poner(g, memo('f22brillo', () => new THREE.BoxGeometry(0.8, 0.01, 0.22)), luz('#6B3A20', 0.6), x, -0.3, 0.02).castShadow = false;
  }
  cabina(g, P, 'f22', [[16.6, 0.04, 0.76, 0.66, 0.68], [16.0, 0.44, 1.18, 0.6, 0.62], [14.9, 0.54, 1.46, 0.62, 0.62],
    [13.4, 0.5, 1.4, 0.62, 0.62], [12.2, 0.1, 1.0, 0.72, 0.72]], [], true, [14.6]);
  lucesPunta(g, 6.7, 5.4, 0.08);
  insignias(g, pais ?? 'USA', [4.0, 7.6], 0.95, [0, 9.6, 0.2], [1.5, 4.6, 2.0]);
  return normalizar(g, {modelo: 'F-22A'});
};

// ── KAI KF-21 Boramae ────────────────────────────────────────────────────────────

/**
 * KF-21: caza de 4,5 generación con forma de furtivo: fuselaje con aristas laterales (sección en rombo), tomas en
 * «caret» inclinadas junto a la cabina, ala trapezoidal de 40°, dos derivas inclinadas, planos de cola y dos toberas.
 */
const kf21 = (pais?: string) => {
  const P = pintura(esquema('gris-dos-tonos', {IDN: 'gris-otan'}, pais));
  const g = new THREE.Group();
  fuselaje(g, P, 'kf21', [[16.9, 0.02, 0.12, 0.05, 0.08, 1.5, 1.5], [15.9, 0.42, 0.42, -0.2, 0.06, 1.5, 1.6],
    [14.6, 0.62, 0.62, -0.32, 0.05, 1.6, 1.7], [13.3, 0.72, 0.76, -0.4, 0.05, 1.8, 1.8], [11.8, 0.82, 0.84, -0.46, 0.05, 2, 1.9],
    [9.8, 1.2, 0.78, -0.52, 0.05, 2.6, 2.2], [7.5, 1.35, 0.68, -0.56, 0.05, 3, 2.4], [5.0, 1.35, 0.62, -0.55, 0.05, 3, 2.4],
    [2.5, 1.25, 0.56, -0.5, 0.05, 3, 2.4], [1.1, 1.1, 0.5, -0.45, 0.05, 3, 2.4]], 32);
  toma(g, P, 'kf21', [[12.2, 0.4, 0.36, -0.62, -0.1, 1.25, 1.35, 1.08], [11.0, 0.42, 0.38, -0.64, -0.1, 1.4, 1.5, 1.1],
    [9.0, 0.36, 0.34, -0.58, -0.1, 1.7, 1.7, 1.06], [7.2, 0.18, 0.2, -0.4, -0.1, 2, 2, 1.0]], true);
  superficie(g, P, 'kf21ala', [[1.3, 9.7, 0.08, 5.3, 0.28], [5.6, 6.05, 0.05, 1.7, 0.07]]);
  superficie(g, P, 'kf21plano', [[1.1, 2.5, 0.0, 2.7, 0.14], [3.65, 0.45, 0.0, 1.1, 0.05]]);
  superficie(g, P, 'kf21deriva', derivaSecs(1.15, 0.5, 0.44, [[0, 5.4, 3.2, 0.2], [2.7, 2.8, 1.35, 0.07]]));
  for (const s of [-1, 1]) tobera(g, s * 0.6, 1.15, 0.05, 0.5, 1.05);
  cabina(g, P, 'kf21', [[14.5, 0.04, 0.74, 0.64, 0.66], [13.9, 0.42, 1.14, 0.58, 0.6], [12.9, 0.5, 1.4, 0.6, 0.6],
    [11.5, 0.46, 1.32, 0.6, 0.6], [10.4, 0.1, 0.96, 0.7, 0.7]], [13.75]);
  barra(g, std('#3A3F44', 0.4, 0.6), [0, 16.9, 0.08], [0, 17.2, 0.08], 0.016);
  for (const s of [-1, 1]) misil(g, s * 5.72, 5.3, 0.05, 2.9, 0.064);
  lucesPunta(g, 5.5, 4.9, 0.12);
  insignias(g, pais ?? 'KOR', [3.6, 6.6], 0.9, [0, 9.0, 0.2], [1.15, 3.6, 2.0]);
  return normalizar(g, {modelo: 'KF-21'});
};

// ── TUSAŞ TF KAAN ────────────────────────────────────────────────────────────────

/**
 * KAAN: caza furtivo bimotor grande; fuselaje de aristas vivas, tomas «caret» bajo las aristas, ala trapezoidal casi
 * en rombo, dos derivas muy inclinadas hacia fuera, planos de cola y cabina de cristal dorado.
 */
const kaan = (pais?: string) => {
  const P = pintura(esquema('furtivo-claro', {}, pais));
  const g = new THREE.Group();
  fuselaje(g, P, 'kaan', [[21.0, 0.02, 0.12, 0.05, 0.08, 1.3, 1.3], [19.8, 0.5, 0.48, -0.24, 0.06, 1.35, 1.4],
    [18.2, 0.78, 0.72, -0.4, 0.05, 1.45, 1.5], [16.6, 0.92, 0.92, -0.5, 0.05, 1.6, 1.6], [14.6, 1.1, 1.0, -0.56, 0.05, 1.8, 1.7],
    [12.2, 1.6, 0.92, -0.62, 0.05, 2.2, 1.9], [9.2, 1.8, 0.82, -0.66, 0.05, 2.6, 2], [6.0, 1.75, 0.75, -0.64, 0.05, 2.6, 2],
    [3.0, 1.55, 0.66, -0.58, 0.05, 2.6, 2], [1.4, 1.35, 0.6, -0.52, 0.05, 2.4, 2]], 32);
  toma(g, P, 'kaan', [[14.8, 0.5, 0.3, -0.75, -0.2, 1.2, 1.3, 1.42], [13.4, 0.52, 0.32, -0.78, -0.2, 1.35, 1.4, 1.45],
    [11.0, 0.45, 0.3, -0.7, -0.2, 1.6, 1.6, 1.4], [8.8, 0.22, 0.2, -0.5, -0.15, 2, 2, 1.3]], true);
  superficie(g, P, 'kaanAla', [[1.7, 12.0, 0.1, 7.6, 0.34], [7.0, 6.8, 0.05, 2.0, 0.08]]);
  superficie(g, P, 'kaanPlano', [[1.5, 3.2, 0.0, 3.3, 0.16], [4.6, 0.65, 0.0, 1.35, 0.05]]);
  superficie(g, P, 'kaanDeriva', derivaSecs(1.45, 0.6, 0.55, [[0, 6.6, 3.9, 0.22], [3.1, 3.4, 1.5, 0.07]]));
  for (const s of [-1, 1]) tobera(g, s * 0.78, 1.45, 0.05, 0.6, 1.25);
  cabina(g, P, 'kaan', [[18.2, 0.04, 0.84, 0.74, 0.76], [17.5, 0.48, 1.3, 0.68, 0.7], [16.3, 0.58, 1.6, 0.7, 0.7],
    [14.6, 0.54, 1.52, 0.7, 0.7], [13.4, 0.1, 1.08, 0.8, 0.8]], [17.35], true);
  lucesPunta(g, 6.9, 5.4, 0.1);
  insignias(g, pais ?? 'TUR', [4.6, 8.0], 1.05, [0, 11.2, 0.25], [1.45, 4.4, 2.3]);
  return normalizar(g, {modelo: 'KAAN'});
};

// ── Bombarderos furtivos ─────────────────────────────────────────────────────────

/** Ala volante por secciones: borde de ataque recto y borde de salida dado por puntos [x, y] (dientes de sierra). */
const alaVolante = (largo: number, flecha: number, salida: number[][], espesor: number[][], xs: number[]): SecAla[] => {
  const interp = (tabla: number[][], x: number) => {
    for (let i = 0; i < tabla.length - 1; i++) {
      const [x0, y0] = tabla[i], [x1, y1] = tabla[i + 1];
      if (x >= x0 && x <= x1) return y0 + ((y1 - y0) * (x - x0)) / Math.max(1e-6, x1 - x0);
    }
    return tabla[tabla.length - 1][1];
  };
  return xs.map((x) => {
    const yb = largo - x * Math.tan(flecha);
    return [x, yb, 0, yb - interp(salida, x), interp(espesor, x)];
  });
};

/**
 * B-2 Spirit: ala volante de 52,4 m con el borde de ataque recto a 33° y el de salida en doble «W»; joroba de la
 * cabina con cuatro ventanas, dos jorobas de motores con las tomas dentadas encima y los escapes en trinchera sobre el
 * extradós. Gris carbón casi mate. (Borde de salida trazado a partir de la planta publicada; cotas intermedias aprox.)
 */
const b2 = (pais?: string) => {
  const P = pintura(esquema('furtivo', {}, pais));
  const g = new THREE.Group();
  const secs = alaVolante(21.0, (33 * Math.PI) / 180, [[0, 0], [5.2, 3.4], [10.5, 0.4], [15.0, 3.3], [26.2, 2.0]],
    [[0, 2.9], [3.6, 2.5], [7.5, 1.6], [12.8, 1.0], [19, 0.55], [26.2, 0.14]], [0, 1.8, 3.6, 5.2, 7.5, 10.5, 12.8, 15.0, 19.0, 23.0, 26.2]);
  superficie(g, P, 'b2ala', secs, true, 14);
  const cab: Sec[] = [[19.2, 0.1, 0.6, 0.2, 0.4], [18.2, 1.0, 1.55, 0.2, 0.6, 2, 2], [16.6, 1.35, 1.95, 0.2, 0.7, 2.2, 2],
    [14.2, 1.3, 1.75, 0.2, 0.7, 2.2, 2], [12.0, 0.6, 1.4, 0.3, 0.8]];
  fuselaje(g, P, 'b2cab', cab, 24);
  // Cuatro ventanas de la cabina: dos parabrisas y dos laterales, pegados a la joroba (marco pintado entre ellos).
  ventanasArco(g, 'b2', cab, 17.95, 17.3, [[0.3, 0.47], [0.53, 0.7], [0.14, 0.27], [0.73, 0.86]]);
  // Jorobas de los motores con la boca dentada en lo alto y escapes en trinchera.
  toma(g, P, 'b2mot', [[14.4, 1.4, 1.7, 1.05, 1.35, 3, 2, 4.0], [13.0, 1.8, 1.9, 0.3, 1.0, 3, 2, 4.0], [9.0, 1.9, 1.8, 0.3, 0.9, 3, 2, 4.0],
    [5.6, 1.6, 1.4, 0.3, 0.8, 3, 2, 4.0], [4.2, 1.0, 0.9, 0.3, 0.6, 2, 2, 4.0]], true);
  for (const s of [-1, 1]) {
    // Escape en trinchera sobre el extradós y la cubierta clara (resistente al calor) que lo sigue hasta el borde.
    poner(g, memo('b2esc', () => conAO(new THREE.BoxGeometry(2.6, 1.4, 0.1), 1)), boca(), s * 4.0, 4.4, 0.3);
    poner(g, memo('b2cub', () => conAO(new THREE.BoxGeometry(3.0, 1.0, 0.05), 1)), std('#7A766F', 0.55, 0.5), s * 4.0, 3.35, 0.19);
  }
  lucesPunta(g, 26.0, 2.6, 0.0);
  insignias(g, pais ?? 'USA', [18.0, 6.5], 1.4);
  return normalizar(g, {modelo: 'B-2 Spirit'});
};

/**
 * B-21 Raider: silueta genérica a partir de las imágenes oficiales (no hay planos públicos). Ala volante más pequeña
 * que el B-2, borde de salida con una sola «W» suave, cabina con parabrisas anchos y bajos, tomas enrasadas sobre el
 * lomo. Medidas estimadas.
 */
const b21 = (pais?: string) => {
  const P = pintura(esquema('furtivo-claro', {}, pais));
  const g = new THREE.Group();
  const secs = alaVolante(16.5, (35 * Math.PI) / 180, [[0, 0], [4.6, 3.0], [9.0, 0.8], [20.0, 1.6]],
    [[0, 2.5], [3.0, 2.1], [6.0, 1.3], [10, 0.8], [15, 0.45], [20, 0.12]], [0, 1.5, 3.0, 4.6, 6.5, 9.0, 12.0, 15.0, 18.0, 20.0]);
  superficie(g, P, 'b21ala', secs, true, 14);
  fuselaje(g, P, 'b21cab', [[15.4, 0.1, 0.5, 0.2, 0.35], [14.6, 1.1, 1.3, 0.2, 0.5, 2, 2], [13.0, 1.4, 1.65, 0.2, 0.6, 2.4, 2],
    [10.5, 1.2, 1.45, 0.2, 0.6, 2.2, 2], [8.5, 0.4, 1.1, 0.3, 0.7]], 24);
  ventanasArco(g, 'b21', [[15.4, 0.1, 0.5, 0.2, 0.35], [14.6, 1.1, 1.3, 0.2, 0.5, 2, 2], [13.0, 1.4, 1.65, 0.2, 0.6, 2.4, 2],
    [10.5, 1.2, 1.45, 0.2, 0.6, 2.2, 2], [8.5, 0.4, 1.1, 0.3, 0.7]], 14.5, 14.0, [[0.2, 0.47], [0.53, 0.8]]);
  toma(g, P, 'b21mot', [[11.6, 0.9, 1.35, 0.95, 1.15, 3, 2, 2.6], [10.6, 1.1, 1.5, 0.3, 0.9, 3, 2, 2.6], [7.0, 1.1, 1.3, 0.3, 0.8, 3, 2, 2.6],
    [4.5, 0.6, 0.9, 0.3, 0.6, 2, 2, 2.6]], true);
  for (const s of [-1, 1]) poner(g, memo('b21esc', () => conAO(new THREE.BoxGeometry(1.6, 1.0, 0.1), 1)), boca(), s * 2.6, 3.4, 0.3);
  lucesPunta(g, 19.8, 2.0, 0.0);
  insignias(g, pais ?? 'USA', [13.5, 5.5], 1.2);
  return normalizar(g, {modelo: 'B-21 Raider'});
};

// ── Aviones grandes: cisterna y alerta temprana ──────────────────────────────────

/** Ventanillas de cabina de pasaje: hileras de cristal oscuro a ambos costados (instanciadas). */
const ventanillas = (g: THREE.Object3D, r: number, z: number, y0: number, y1: number, paso: number, huecos: [number, number][] = []) => {
  const lugares: number[][] = [];
  for (let y = y0; y > y1; y -= paso) {
    if (huecos.some(([a, b]) => y < a && y > b)) continue;
    for (const s of [-1, 1]) lugares.push([s * r, y]);
  }
  const im = new THREE.InstancedMesh(memo('ventanilla', () => conAO(new THREE.BoxGeometry(0.06, 0.24, 0.34), 0.5)), cristalOpaco(), lugares.length);
  const o = new THREE.Object3D();
  lugares.forEach(([x, y], i) => {
    o.position.set(x, y, z);
    o.updateMatrix();
    im.setMatrixAt(i, o.matrix);
  });
  g.add(im);
};

/** Góndola de turbofán (eje y): carenado con boca negra, cono de escape y pilón hasta el ala. */
const gondola = (g: THREE.Object3D, P: THREE.Material[], clave: string, x: number, y: number, z: number, r: number, largo: number,
  zAla: number) => {
  toma(g, P, clave, [[y, r * 0.92, z + r * 0.92, z - r * 0.92, z, 2, 2, x], [y - 0.3, r, z + r, z - r, z, 2, 2, x],
    [y - largo * 0.6, r * 0.95, z + r * 0.95, z - r * 0.92, z, 2, 2, x], [y - largo, r * 0.55, z + r * 0.55, z - r * 0.55, z, 2, 2, x]], true, 26);
  for (const s of [-1, 1]) {
    poner(g, memo(`cono${r}`, () => conAO(new THREE.LatheGeometry([[r * 0.45, 0], [r * 0.3, -r * 0.6], [0.01, -r * 1.1]]
      .map(([a, b]) => new THREE.Vector2(a, b)), 16), 0.8)), std('#4A4642', 0.4, 0.7), s * x, y - largo, z);
    const pil = poner(g, memo(`pilon${clave}`, () => conAO(new THREE.BoxGeometry(0.28, largo * 0.8, zAla - z))), P[0], s * x, y - largo * 0.55,
      (z + zAla) / 2 + r * 0.4);
    pil.userData.pintado = true;
  }
};

/**
 * KC-46 Pegasus (767-2C): fuselaje de 5 m de ancho, ala baja de 31,5°, dos turbofanes PW4062, deriva alta, pértiga de
 * reabastecimiento con sus aletas en V bajo la cola y cestas de manguera (WARP) bajo las alas.
 */
const kc46 = (pais?: string) => {
  const P = pintura(esquema('gris-cisterna', {}, pais));
  const g = new THREE.Group();
  const secs: Sec[] = [[48.6, 0.05, -0.3, -0.6, -0.45], [48.1, 0.75, 0.35, -1.2, -0.45], [47.3, 1.45, 1.15, -1.85, -0.35],
    [45.9, 2.2, 2.05, -2.35, -0.15], [43.5, 2.52, 2.5, -2.5, 0], [12.0, 2.52, 2.5, -2.5, 0], [6.5, 2.05, 2.35, -1.3, 0.5], [1.5, 0.8, 2.1, 0.9, 1.5], [0.4, 0.2, 1.9, 1.4, 1.65]];
  fuselaje(g, P, 'kc46', secs, 36, 3);
  // Parabrisas: banda de cristal sobre el morro.
  ventanasArco(g, 'kc46', secs, 47.2, 46.55, [[0.12, 0.3], [0.31, 0.49], [0.51, 0.69], [0.7, 0.88]]);
  ventanillas(g, 2.5, 0.75, 42.5, 10.0, 0.53, [[29.5, 22.5]]);
  superficie(g, P, 'kc46ala', [[2.2, 30.8, -1.7, 9.0, 1.1], [8.5, 26.5, -1.1, 5.4, 0.62], [24.05, 16.0, 0.2, 1.9, 0.2]], true, 12);
  superficie(g, P, 'kc46plano', [[1.5, 9.4, 1.2, 5.2, 0.5], [9.3, 3.4, 1.7, 1.8, 0.15]]);
  superficie(g, P, 'kc46deriva', derivaSecs(0, 2.2, 0, [[0, 11.0, 9.6, 0.9], [8.9, 3.2, 3.0, 0.3]]), false);
  gondola(g, P, 'kc46mot', 7.6, 31.8, -2.9, 1.42, 5.6, -1.4);
  // Pértiga de reabastecimiento bajo la cola, con su carenado y las aletas en V.
  const gris = std('#7E858B', 0.5, 0.4);
  barra(g, gris, [0, 4.6, -1.3], [0, -3.4, -4.6], 0.2, 12);
  barra(g, gris, [0, -3.4, -4.6], [0, -5.6, -5.5], 0.12, 10);
  for (const s of [-1, 1]) {
    const f = poner(g, memo('ruddevator', () => conAO(new THREE.BoxGeometry(1.6, 0.8, 0.05))), gris, s * 0.75, 0.6, -3.15);
    f.rotation.set(0.39, s * 0.6, 0);
  }
  // Cestas de manguera (WARP) bajo las alas.
  for (const s of [-1, 1]) {
    poner(g, memo('warp', () => conAO(new THREE.LatheGeometry([[0.001, 2.0], [0.32, 1.3], [0.42, 0.0], [0.38, -1.2], [0.25, -1.6]]
      .map(([a, b]) => new THREE.Vector2(a, b)), 16), 0.75)), P[1], s * 18.5, 20.0, -0.5);
    poner(g, memo('warpPil', () => conAO(new THREE.BoxGeometry(0.16, 2.0, 0.5))), P[1], s * 18.5, 20.0, -0.1);
  }
  lucesPunta(g, 24.0, 15.0, 0.25);
  insignias(g, pais ?? 'USA', [14.0, 22.0], 1.8, [0, 36.0, 0.5], [0, 7.0, 6.5]);
  return normalizar(g, {modelo: 'KC-46'});
};

/**
 * E-7 Wedgetail (737-700 AEW&C): fuselaje de 3,76 m de ancho, alas con winglets combados, dos CFM56 de góndola con
 * el fondo plano, radar MESA «sombrero de copa» sobre un pilón dorsal y dos aletas ventrales bajo la cola.
 */
const e7 = (pais?: string) => {
  const P = pintura(esquema('gris-cisterna', {}, pais));
  const g = new THREE.Group();
  const secs: Sec[] = [[33.6, 0.05, -0.2, -0.45, -0.32], [33.2, 0.55, 0.2, -0.9, -0.32], [32.5, 1.1, 0.85, -1.4, -0.25],
    [31.3, 1.7, 1.6, -1.8, -0.1], [29.6, 1.88, 1.88, -1.88, 0], [9.5, 1.88, 1.88, -1.88, 0], [5.0, 1.5, 1.8, -0.9, 0.4], [1.0, 0.5, 1.5, 0.7, 1.1], [0.3, 0.15, 1.35, 1.0, 1.2]];
  fuselaje(g, P, 'e7', secs, 34, 3);
  ventanasArco(g, 'e7', secs, 32.55, 32.05, [[0.12, 0.3], [0.31, 0.49], [0.51, 0.69], [0.7, 0.88]]);
  ventanillas(g, 1.86, 0.55, 28.5, 8.5, 0.5, [[25.5, 12.5]]);
  superficie(g, P, 'e7ala', [[1.6, 21.2, -1.25, 6.8, 0.8], [5.5, 18.6, -1.0, 4.2, 0.48], [17.6, 12.0, -0.2, 1.6, 0.16]], true, 12);
  // Winglets combados.
  superficie(g, P, 'e7winglet', derivaSecs(17.6, -0.2, 0.3, [[0, 12.0, 1.6, 0.14], [2.4, 10.4, 0.7, 0.06]]));
  superficie(g, P, 'e7plano', [[1.2, 7.4, 1.0, 4.2, 0.4], [7.2, 3.0, 1.2, 1.4, 0.12]]);
  superficie(g, P, 'e7deriva', derivaSecs(0, 1.6, 0, [[0, 9.6, 8.0, 0.75], [1.2, 8.6, 6.8, 0.6], [6.4, 3.6, 2.4, 0.25]]), false);
  superficie(g, P, 'e7ventral', derivaSecs(0.8, -0.2, Math.PI - 0.6, [[0, 5.0, 2.8, 0.1], [0.9, 4.5, 1.8, 0.06]]));
  gondola(g, P, 'e7mot', 4.9, 22.6, -1.9, 1.02, 4.2, -1.0);
  // Radar MESA: pilón dorsal y viga con el «sombrero de copa» central.
  fuselaje(g, P, 'e7pilon', [[18.4, 0.05, 2.8, 1.6, 2.2], [17.6, 0.32, 3.1, 1.5, 2.3, 3, 3], [15.0, 0.32, 3.1, 1.5, 2.3, 3, 3],
    [14.4, 0.05, 2.9, 1.6, 2.3]], 16, 2);
  fuselaje(g, P, 'e7mesa', [[21.6, 0.06, 3.7, 3.0, 3.35, 6, 6], [21.0, 0.36, 4.1, 2.85, 3.45, 7, 7], [11.4, 0.36, 4.1, 2.85, 3.45, 7, 7],
    [10.8, 0.06, 3.7, 3.0, 3.35, 6, 6]], 20, 2);
  fuselaje(g, P, 'e7copa', [[18.7, 0.06, 4.15, 3.95, 4.05, 6, 6], [18.2, 0.4, 4.85, 3.95, 4.2, 7, 7], [14.2, 0.4, 4.85, 3.95, 4.2, 7, 7],
    [13.7, 0.06, 4.15, 3.95, 4.05, 6, 6]], 20, 2);
  lucesPunta(g, 17.5, 11.0, 0.0);
  insignias(g, pais ?? 'AUS', [11.0, 16.0], 1.4, [0, 24.0, 0.4], [0, 5.0, 5.0]);
  return normalizar(g, {modelo: 'E-7'});
};

// ── F-35 Lightning II ────────────────────────────────────────────────────────────

/** Color del destello de cola del F-35 por país (el del bando en modelos-reales): el de su bandera o escarapela. */
const DESTELLO_F35: Record<string, string> = {USA: '#3A4656', ISR: '#2050A8', JPN: '#D0202E', KOR: '#1D3F8F', GBR: '#3D5A86',
  ITA: '#1A8A3F', AUS: '#C8202F', NLD: '#F07A1A', NOR: '#C8202F', DNK: '#C8202F', POL: '#C8202F', BEL: '#1C1C1C', CHE: '#D0202E',
  FIN: '#1D5AAE', SGP: '#D0202E', DEU: '#1C1C1C', CAN: '#D0202E'};
/**
 * Gris del recubrimiento por país: todos llevan el gris de baja observabilidad de serie (FS 36170 con los bordes
 * tratados); los F-35I israelíes y los japoneses salen algo más azulados en las fotos y los noruegos más oscuros.
 */
const GRIS_F35: Record<string, string> = {ISR: '#6A7178', JPN: '#6B7279', NOR: '#62676C'};

/**
 * F-35 Lightning II (F-35A; el F-35I Adir israelí es el mismo avión con aviónica propia): la geometría detallada de
 * src/modelos-reales.ts (caza furtivo: arista del morro, tomas DSI, burbuja ámbar, tobera en diente de sierra), con
 * crear(pais): gris del país, destello de cola y escarapelas pequeñas en las alas y los costados.
 */
const f35 = (pais?: string) => {
  const p = pais && DESTELLO_F35[pais] ? pais : 'USA';
  const base = REALES.avion({bando: DESTELLO_F35[p]});
  // La pieza de modelos-reales viene a largo 1: vuelve a metros para calcar las insignias sobre su superficie.
  const cuerpo = base.children[0];
  cuerpo.scale.setScalar(1);
  base.remove(cuerpo);
  const g = new THREE.Group();
  g.add(cuerpo);
  const gris = GRIS_F35[p];
  cuerpo.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const mt = m.material as THREE.MeshStandardMaterial;
    if (mt.transparent || (mt.blending ?? THREE.NormalBlending) !== THREE.NormalBlending) return;
    m.userData.pintado = true;
    // Los dos grises del recubrimiento (fuselaje y alas) cambian con el país; el resto (bordes, juntas, tobera), no.
    if (gris && mt.map && mt.color && ['6e7378', '767b80'].includes(mt.color.getHexString())) {
      m.material = mt.clone();
      (m.material as THREE.MeshStandardMaterial).color.set(mt.color.getHexString() === '6e7378' ? gris : new THREE.Color(gris).offsetHSL(0, 0, 0.03));
    }
  });
  enConjunto(g, 'National insignia', () => insignias(g, p, [3.9, -1.7], 0.95, [0, -3.4, 0.36]));
  return normalizar(g, {modelo: p === 'ISR' ? 'F-35I Adir' : 'F-35A'});
};

// ── Catálogo ─────────────────────────────────────────────────────────────────────

/** Cada pieza estrena sus materiales (así se puede fundir una sin tocar a las demás). */
/**
 * Cada pieza estrena sus materiales (así se puede fundir una sin tocar a las demás). Escala a largo 1 con el largo
 * publicado (`metros`, que es lo que guarda userData.metros); la caja real del modelo, con sondas y misiles, queda en
 * userData.caja.
 */
const nueva = (f: (pais?: string) => THREE.Group, metros: [number, number, number]) => (pais?: string) => {
  const antes = mats;
  mats = new Map();
  try {
    const n = f(pais?.toUpperCase());
    n.userData.caja = n.userData.metros;
    n.userData.metros = metros;
    n.children[0].scale.setScalar(1 / metros[0]);
    return n;
  } finally {
    mats = antes;
  }
};
/** Arma con sus medidas publicadas usadas también para la escala. */
const arma = (a: Omit<Arma, 'crear'>, f: (pais?: string) => THREE.Group): Arma => ({...a, crear: nueva(f, a.metros)});

export const ARMAS_AVIONES_OCCIDENTE: Record<string, Arma> = {
  // Boeing F-15EX: 19,43 × 13,05 × 5,65 m (F-15E/SA/I/K/QA iguales en planta; el F-15J es monoplaza y sin depósitos
  // conformes). crear(pais): ISR → F-15I del desierto, KOR/SGP → F-15K/SG gris oscuro, JPN → F-15J.
  'f-15': arma({nombre: 'F-15 Eagle (EX/SA/I/J/K, caza pesado)', tipo: 'avion', origen: 'USA',
    paises: ['USA', 'SAU', 'ISR', 'JPN', 'KOR', 'QAT', 'SGP', 'IDN'], metros: [19.43, 13.05, 5.65]}, f15),
  // Mitsubishi F-15J/DJ (JASDF, ≈ 200): monoplaza del F-15C sin depósitos conformes, 19,43 × 13,05 × 5,63 m (ficha JASDF);
  // gris de superioridad aérea con el hinomaru. Pieza propia para el arsenal de Japón (misma geometría que la f-15 'JPN').
  'f-15j': arma({nombre: 'F-15J Eagle (caza de superioridad aérea, Japón)', tipo: 'avion', origen: 'JPN', paises: ['JPN'],
    metros: [19.43, 13.05, 5.63]}, () => f15('JPN')),
  // Lockheed Martin F-16 (ficha de la USAF): 15,06 × 9,45 (sin misiles de punta) × 4,88 m.
  'f-16': arma({nombre: 'F-16 Block 70 Viper (caza polivalente)', tipo: 'avion', origen: 'USA',
    paises: ['USA', 'ISR', 'TUR', 'EGY', 'POL', 'TWN', 'KOR', 'IDN', 'THA', 'PAK', 'GRC', 'SGP', 'MAR', 'JOR', 'UKR'],
    metros: [15.06, 9.45, 4.88]}, f16),
  // F-16D Block 52+ israelí: mismas medidas en planta; la joroba dorsal sube el alto a ~5,1 m (estimado).
  'f-16i': arma({nombre: 'F-16I Sufa (caza de ataque)', tipo: 'avion', origen: 'USA', paises: ['ISR'], metros: [15.06, 9.45, 5.09]}, f16i),
  // F-16E/F Block 60 emiratí: 15,06 × 9,45 × 5,09 m (Lockheed Martin; alto del biplaza con el lomo).
  'f-16-block60': arma({nombre: 'F-16E/F Block 60 Desert Falcon (caza polivalente)', tipo: 'avion', origen: 'USA', paises: ['ARE'],
    metros: [15.06, 9.45, 5.09]}, f16b60),
  // McDonnell Douglas F/A-18A/B (CF-188 canadiense): 17,07 × 12,31 × 4,66 m (RCAF; envergadura con misiles de punta).
  'cf-188': arma({nombre: 'CF-188 / F/A-18A-D Hornet clásico (caza)', tipo: 'avion', origen: 'USA',
    paises: ['CAN', 'ESP', 'AUS', 'FIN', 'CHE', 'KWT', 'MYS', 'USA'], metros: [17.07, 12.31, 4.66]}, cf188),
  // Lockheed Martin F-35A (ficha del fabricante): 15,7 × 10,7 × 4,38 m. ISR → F-35I Adir.
  'f-35': arma({nombre: 'F-35 Lightning II (caza furtivo)', tipo: 'avion', origen: 'USA',
    paises: ['USA', 'ISR', 'JPN', 'KOR', 'GBR', 'ITA', 'AUS', 'NLD', 'NOR', 'DNK', 'POL', 'BEL', 'CHE', 'FIN', 'SGP', 'DEU', 'CAN'],
    metros: [15.7, 10.7, 4.38]}, f35),
  // Boeing F/A-18E/F: 18,31 × 13,62 × 4,88 m.
  'fa-18': arma({nombre: 'F/A-18E/F Super Hornet (caza embarcado)', tipo: 'avion', origen: 'USA', paises: ['USA', 'AUS', 'KWT'],
    metros: [18.31, 13.62, 4.88]}, fa18),
  // Lockheed Martin F-22A (ficha de la USAF): 18,9 × 13,6 × 5,1 m.
  'f-22': arma({nombre: 'F-22 Raptor (caza furtivo)', tipo: 'avion', origen: 'USA', paises: ['USA'], metros: [18.9, 13.6, 5.1]}, f22),
  // Dassault Rafale C: 15,27 × 10,90 × 5,34 m.
  rafale: arma({nombre: 'Rafale (caza polivalente)', tipo: 'avion', origen: 'FRA',
    paises: ['FRA', 'IND', 'EGY', 'IDN', 'GRC', 'QAT', 'HRV', 'ARE', 'SRB'], metros: [15.27, 10.9, 5.34]}, rafale),
  // Consorcio Eurofighter (DEU, GBR, ITA, ESP; aquí origen DEU): 15,96 × 10,95 × 5,28 m.
  typhoon: arma({nombre: 'Eurofighter Typhoon (caza polivalente)', tipo: 'avion', origen: 'DEU',
    paises: ['DEU', 'GBR', 'ITA', 'ESP', 'SAU', 'AUT', 'OMN', 'KWT', 'QAT', 'TUR'], metros: [15.96, 10.95, 5.28]}, typhoon),
  // Saab Gripen E: 15,2 × 8,6 × 4,5 m. Tailandia y Hungría vuelan el C/D (más corto, 14,1 m); el modelo es el E.
  gripen: arma({nombre: 'JAS 39 Gripen E (caza ligero)', tipo: 'avion', origen: 'SWE', paises: ['SWE', 'BRA', 'THA', 'HUN', 'CZE', 'ZAF'],
    metros: [15.2, 8.6, 4.5]}, gripen),
  // Saab JAS 39 Gripen C/D: 14,1 × 8,4 × 4,5 m (Saab / Försvarsmakten); el C es el monoplaza en servicio sueco.
  'gripen-c': arma({nombre: 'JAS 39 Gripen C/D (caza ligero)', tipo: 'avion', origen: 'SWE', paises: ['SWE', 'HUN', 'CZE', 'THA', 'ZAF'],
    metros: [14.1, 8.4, 4.5]}, (p) => gripen(p, true)),
  // KAI KF-21: 16,9 × 11,2 × 4,7 m.
  'kf-21': arma({nombre: 'KF-21 Boramae (caza 4,5 gen.)', tipo: 'avion', origen: 'KOR', paises: ['KOR', 'IDN'], metros: [16.9, 11.2, 4.7]}, kf21),
  // TUSAŞ KAAN: ~21 × 14 × 6 m (cifras redondas del fabricante; aproximadas).
  kaan: arma({nombre: 'TF KAAN (caza furtivo)', tipo: 'avion', origen: 'TUR', paises: ['TUR', 'IDN'], metros: [21, 14, 6]}, kaan),
  // Mitsubishi F-2A (JASDF): 15,52 × 11,13 × 4,96 m.
  'f-2': arma({nombre: 'Mitsubishi F-2 (caza de ataque)', tipo: 'avion', origen: 'JPN', paises: ['JPN'], metros: [15.52, 11.13, 4.96]}, f2),
  // Northrop Grumman B-2A (ficha de la USAF): 21,0 × 52,4 × 5,18 m (alto con el tren fuera; en vuelo, ~3,4 m).
  'b-2': arma({nombre: 'B-2 Spirit (bombardero furtivo)', tipo: 'avion', origen: 'USA', paises: ['USA'], metros: [21.0, 52.4, 5.18]}, b2),
  // B-21: sin cifras oficiales; ~16,5 × 40 × 4 m estimados a partir de las imágenes (más pequeño que el B-2).
  'b-21': arma({nombre: 'B-21 Raider (bombardero furtivo)', tipo: 'avion', origen: 'USA', paises: ['USA'], metros: [16.5, 40, 4]}, b21),
  // Boeing KC-46A: 50,5 × 48,1 × 15,9 m.
  'kc-46': arma({nombre: 'KC-46 Pegasus (avión cisterna)', tipo: 'avion', origen: 'USA', paises: ['USA', 'JPN', 'ISR'],
    metros: [50.5, 48.1, 15.9]}, kc46),
  // Boeing E-7A (737-700 AEW&C): 33,6 × 35,8 × 12,5 m.
  'e-7': arma({nombre: 'E-7 Wedgetail (alerta temprana)', tipo: 'avion', origen: 'USA', paises: ['AUS', 'KOR', 'TUR', 'GBR'],
    metros: [33.6, 35.8, 12.5]}, e7),
};

/**
 * Herramientas de este módulo para src/armas-paises-huecos.ts: fuselajes por secciones, superficies NACA, cabinas,
 * toberas, góndolas, pintura e insignias por país, y `arma` (materiales nuevos por pieza y escala por los metros).
 */
export const KIT_AVIONES = {arma, pintura, esquema, ESQUEMAS, fuselaje, toma, superficie, derivaSecs, cabina, tobera, misil, lucesPunta, barra,
  insignias, normalizar, ventanasArco, ventanillas, gondola, std, poner, memo, conAO, acabar, geoSecciones, seccionEn, boca, cristal, luz,
  pintado, bocaToma, calcar, matCalco, texInsignia, lienzo, mat};
export type SecAvion = Sec;
export type SecAlaAvion = SecAla;
