// Arsenal por país · CARROS DE COMBATE Y BLINDADOS. Modelos 3D procedurales (Three.js) de los carros, vehículos de
// combate de infantería, blindados de ruedas y obuses autopropulsados más representativos de los ejércitos más
// activos. Mismo listón que los vehículos de src/modelos-civiles-ciudad.ts (perfil(), ruedaReal()): cascos de perfil
// extruido con bisel y normales suaves, torres «lofteadas» entre plantas reales (cuñas, mejillas, ajetreo), cañones de
// revolución con funda térmica y evacuador, tren de rodaje de verdad (ruedas de rodaje con banda de goma, rueda motriz
// dentada, tensora, rodillos de retorno y una oruga de tejas una a una que abraza el recorrido), losetas reactivas,
// lanzagranadas de humo, visores, estaciones de armas, cestas con carga, polvo en el color de vértice y camuflaje
// nacional pintado en lienzo con semilla fija.
// Ejes como src/modelos-reales.ts: x = derecha, y = adelante (boca del cañón), z = arriba. Se construye en metros y se
// normaliza a largo 1 (cañón al frente incluido), base en z = 0; las medidas reales quedan en userData.metros
// ([largo, ancho, alto]). crear(pais) cambia solo la pintura (esquema del país) y las marcas pequeñas (banderita
// hexagonal de src/banderas.ts y número táctico); la forma es la misma. Sin logotipos ni escudos.
// Medidas: las de ficha pública (fabricante, Wikipedia, Army Recognition); donde la cifra es dudosa se dice al lado.
import * as THREE from 'three';
import {mergeGeometries, toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {dibujarBandera, hayBandera} from './banderas';

export type Arma = {
  nombre: string;
  tipo: 'avion' | 'helicoptero' | 'blindado' | 'buque' | 'submarino' | 'misil' | 'defensa' | 'lanzador';
  origen: string;
  paises: string[];
  metros: [number, number, number];
  crear: (pais?: string) => THREE.Group;
};

// ── Utilidades ───────────────────────────────────────────────────────────────────

/** Azar con semilla: texturas y piezas idénticas en cada carga. */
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
const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

// Geometrías compartidas entre piezas y copias.
const geos = new Map<string, THREE.BufferGeometry>();
const memo = (k: string, f: () => THREE.BufferGeometry) => {
  let g = geos.get(k);
  if (!g) {
    g = f();
    geos.set(k, g);
  }
  return g;
};

// Materiales nuevos por pieza (para fundir una copia sin tocar las demás); texturas compartidas.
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

/**
 * Coordenadas de textura planas por cara, en metros/paso: cada vértice se proyecta sobre el plano de su normal (eje u
 * horizontal dentro de la cara, v a lo largo de la pendiente). Sin estiramientos en glacis y cuñas inclinadas, y el
 * camuflaje y la retícula de reactivas salen a escala real en cualquier forma.
 */
const PASO_CAMO = 6;
const proyectar = (geo: THREE.BufferGeometry, paso = PASO_CAMO) => {
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  const p = geo.getAttribute('position');
  const n = geo.getAttribute('normal');
  const uv = new Float32Array(p.count * 2);
  const N = new THREE.Vector3();
  const T1 = new THREE.Vector3();
  const T2 = new THREE.Vector3();
  const P = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    N.set(n.getX(i), n.getY(i), n.getZ(i));
    P.set(p.getX(i), p.getY(i), p.getZ(i));
    if (Math.abs(N.z) > 0.97) {
      T1.set(1, 0, 0);
      T2.set(0, Math.sign(N.z) || 1, 0);
    } else {
      T1.set(-N.y, N.x, 0).normalize();
      T2.crossVectors(N, T1);
    }
    uv[i * 2] = P.dot(T1) / paso;
    uv[i * 2 + 1] = P.dot(T2) / paso;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
};

/**
 * Polvo y oclusión en el color de vértice. Con `limpio` > 0, z es la altura real (geometría horneada en su sitio):
 * pardo junto al suelo, limpio a partir de `limpio` m, y algo más oscuro en las caras que miran abajo. Con
 * `limpio` = 0 (piezas sueltas de torre), solo una variación suave y la oscuridad de las caras inferiores.
 */
const POLVO = new THREE.Color('#9C8768');
const ensuciar = (geo: THREE.BufferGeometry, limpio: number, semilla = 1) => {
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  const r = azar(semilla);
  const p = geo.getAttribute('position');
  const n = geo.getAttribute('normal');
  const c = new Float32Array(p.count * 3);
  const k = new THREE.Color();
  const blanco = new THREE.Color(1, 1, 1);
  for (let i = 0; i < p.count; i++) {
    const t = limpio > 0 ? THREE.MathUtils.smoothstep(p.getZ(i), 0.2, limpio) : 1;
    k.copy(POLVO).lerp(blanco, 0.25 + 0.75 * t);
    const abajo = Math.max(0, -n.getZ(i));
    k.multiplyScalar((0.94 + r() * 0.06) * (1 - 0.3 * abajo));
    c[i * 3] = k.r;
    c[i * 3 + 1] = k.g;
    c[i * 3 + 2] = k.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
};
/** Acabado de una geometría pintada: UV de camuflaje + polvo/oclusión. */
const acabar = (geo: THREE.BufferGeometry, limpio = 0, semilla = 1) => ensuciar(proyectar(geo), limpio, semilla);
/** Acabado neutro (piezas sin camuflaje): solo oclusión y variación. */
const neutro = (geo: THREE.BufferGeometry) => {
  if (!geo.getAttribute('color')) ensuciar(geo, 0, 7);
  return geo;
};

const poner = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(neutro(geo), m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  g.add(o);
  return o;
};

/** Subgrupo colocado y girado (rx: cabeceo, rz: guiñada), para conjuntos inclinados. */
const sub = (g: THREE.Object3D, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  const s = new THREE.Group();
  s.position.set(x, y, z);
  s.rotation.set(rx, ry, rz, 'ZXY');
  g.add(s);
  return s;
};

/** Caja redondeada pintada, horneada en su sitio (base en z) con polvo hasta `limpio` m. */
const cajaP = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number,
  limpio = 0, radio = 0.1) => poner(g, memo(`cp${w}|${l}|${h}|${x}|${y}|${z}|${limpio}|${radio}`, () =>
  acabar(new RoundedBoxGeometry(w, l, h, 1, Math.min(w, l, h) * radio).translate(x, y, z + h / 2), limpio, hash(`${x}${y}${z}`))), m);

/** Caja simple (geometría compartida), base en z. */
const caja = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number) =>
  poner(g, memo(`c${w}|${l}|${h}`, () => acabar(new THREE.BoxGeometry(w, l, h).translate(0, 0, h / 2))), m, x, y, z);

/**
 * Perfil lateral (y, z) extruido a lo ancho (x), centrado en x = 0, con bisel y normales suavizadas en los cantos.
 * Cascos, glacis, faldones.
 */
const perfil = (clave: string, puntos: [number, number][], ancho: number, bisel = 0.04, limpio = 1.2) => memo(`pf${clave}`, () => {
  const s = new THREE.Shape(puntos.map(([y, z]) => new THREE.Vector2(y, z)));
  const fondo = Math.max(0.005, ancho - 2 * bisel);
  const geo = new THREE.ExtrudeGeometry(s, {depth: fondo, bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel * 0.8,
    bevelSegments: 2, curveSegments: 12});
  geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)).translate(-fondo / 2, 0, 0);
  return acabar(toCreasedNormals(geo, 0.6), limpio, hash(clave));
});

/** Planta (x, y) extruida en altura desde z (placas, tapas, techos con su contorno). */
const placa = (clave: string, puntos: [number, number][], alto: number, z: number, bisel = 0.02, limpio = 0) => memo(`pl${clave}`, () => {
  const s = new THREE.Shape(puntos.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(s, {depth: Math.max(0.005, alto - 2 * bisel), bevelEnabled: bisel > 0, bevelThickness: bisel,
    bevelSize: bisel * 0.8, bevelSegments: 2, curveSegments: 8}).translate(0, 0, z + bisel);
  return acabar(toCreasedNormals(geo, 0.6), limpio, hash(clave));
});

/** Contorno simétrico: media planta del lado derecho (x ≥ 0) de proa a popa → anillo completo en sentido antihorario. */
const sim = (media: [number, number][]): [number, number][] => {
  const der = media.slice();
  const izq = media.slice().reverse().filter(([x]) => Math.abs(x) > 1e-6).map(([x, y]) => [-x, y] as [number, number]);
  const anillo = [...der, ...izq];
  return THREE.ShapeUtils.isClockWise(anillo.map(([x, y]) => new THREE.Vector2(x, y))) ? anillo.reverse() : anillo;
};

/**
 * Sólido «lofteado» entre anillos horizontales (mismo número de puntos) a distintas alturas: torres con frentes en
 * cuña, mejillas inclinadas y techos más estrechos que la base. Tapas arriba y abajo; cantos vivos.
 */
const loft = (clave: string, anillos: [number, number][][], zs: number[], limpio = 0) => memo(`lf${clave}`, () => {
  const n = anillos[0].length;
  const pos: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => pos.push(...a, ...b, ...c);
  const P = (k: number, i: number) => [anillos[k][i % n][0], anillos[k][i % n][1], zs[k]];
  const ccw = anillos.map((a) => !THREE.ShapeUtils.isClockWise(a.map(([x, y]) => new THREE.Vector2(x, y))));
  for (let k = 0; k < anillos.length - 1; k++) {
    for (let i = 0; i < n; i++) {
      const a0 = P(k, i);
      const a1 = P(k, i + 1);
      const b0 = P(k + 1, i);
      const b1 = P(k + 1, i + 1);
      if (ccw[0]) {
        tri(a0, a1, b1);
        tri(a0, b1, b0);
      } else {
        tri(a0, b1, a1);
        tri(a0, b0, b1);
      }
    }
  }
  for (const [k, arriba] of [[anillos.length - 1, true], [0, false]] as const) {
    const contorno = anillos[k].map(([x, y]) => new THREE.Vector2(x, y));
    for (const [i0, i1, i2] of THREE.ShapeUtils.triangulateShape(contorno, [])) {
      const a = P(k, i0);
      const b = P(k, i1);
      const c = P(k, i2);
      const z = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if ((z > 0) === arriba) tri(a, b, c);
      else tri(a, c, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return acabar(toCreasedNormals(geo, 0.5), limpio, hash(clave));
});

/** Anillo desplazado hacia dentro (techos de torre más estrechos): escala respecto a un centro. */
const encoger = (a: [number, number][], kx: number, ky: number, cy = 0, dy = 0): [number, number][] =>
  a.map(([x, y]) => [x * kx, cy + (y - cy) * ky + dy]);

/** Revolución a lo largo de y: perfil [y, radio] (cañones, tubos, cilindros de visor). */
const tuboY = (clave: string, prof: [number, number][], lados = 16) => memo(`ty${clave}|${lados}`, () => {
  const g = new THREE.LatheGeometry(prof.map(([y, r]) => new THREE.Vector2(Math.max(1e-4, r), y)), lados);
  return g;
});
/** Revolución a lo largo de x (ruedas): perfil [x, radio]. */
const tornoX = (clave: string, prof: [number, number][], lados = 20) => memo(`tx${clave}|${lados}`, () =>
  new THREE.LatheGeometry(prof.map(([x, r]) => new THREE.Vector2(Math.max(1e-4, r), x)), lados).rotateZ(-Math.PI / 2));
/** Cilindro vertical (base en z). */
const cilZ = (r1: number, r2: number, h: number, lados = 16) =>
  memo(`z${r1}|${r2}|${h}|${lados}`, () => acabar(new THREE.CylinderGeometry(r2, r1, h, lados).rotateX(Math.PI / 2).translate(0, 0, h / 2)));
const cilX = (r: number, l: number, lados = 12) => memo(`x${r}|${l}|${lados}`, () => new THREE.CylinderGeometry(r, r, l, lados).rotateZ(Math.PI / 2));
const cilY = (r: number, l: number, lados = 12) => memo(`y${r}|${l}|${lados}`, () => new THREE.CylinderGeometry(r, r, l, lados));

/** Tubo recto entre dos puntos (barandillas, cables, antenas, puntales). */
const barra = (g: THREE.Object3D, m: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r: number, lados = 6) => {
  const d = new THREE.Vector3().subVectors(b, a);
  const o = poner(g, memo(`b${r}|${lados}`, () => new THREE.CylinderGeometry(r, r, 1, lados)), m);
  o.position.copy(a).addScaledVector(d, 0.5);
  o.scale.y = d.length();
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return o;
};
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Instancias: [x, y, z, rz?, rx?, escala?]. */
const repetir = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, lugares: number[][]) => {
  const im = new THREE.InstancedMesh(neutro(geo), m, lugares.length);
  const o = new THREE.Object3D();
  lugares.forEach(([x, y, z, rz = 0, rx = 0, esc = 1], i) => {
    o.position.set(x, y, z);
    o.rotation.set(rx, 0, rz, 'ZXY');
    o.scale.setScalar(esc);
    o.updateMatrix();
    im.setMatrixAt(i, o.matrix);
  });
  im.castShadow = true;
  im.receiveShadow = true;
  g.add(im);
  return im;
};

/** Normaliza a largo (y) = 1, planta centrada y base en z = 0; guarda [largo, ancho, alto] reales. */
const normalizar = (g: THREE.Group, datos: Record<string, unknown> = {}) => {
  g.updateMatrixWorld(true);
  // Caja de medidas sin antenas ni mástiles (marcados con userData.fuera).
  const bb = new THREE.Box3();
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !o.userData.fuera) bb.expandByObject(o, false);
  });
  const t = bb.getSize(new THREE.Vector3());
  const c = bb.getCenter(new THREE.Vector3());
  g.position.set(-c.x, -c.y, -bb.min.z);
  const n = new THREE.Group();
  const esc = new THREE.Group();
  esc.scale.setScalar(1 / t.y);
  esc.add(g);
  n.add(esc);
  Object.assign(n.userData, {metros: [+t.y.toFixed(2), +t.x.toFixed(2), +t.z.toFixed(2)], tipo: 'blindado', ...datos});
  return n;
};

// ── Pintura nacional ─────────────────────────────────────────────────────────────

type Patron = 'liso' | 'otan' | 'digital' | 'astillas' | 'bandas';
type Esquema = {base: string; manchas: string[]; patron: Patron; numero?: string};
/**
 * Esquemas por país (ISO-3). Colores aproximados de las pinturas de servicio: Bundeswehr RAL 6031/8027/9021, verde
 * ruso 3-tono, «gris Sinaí» israelí, CARC 686A tostado (EE. UU.), digital del EPL, astillas suecas, desierto
 * del Golfo, bandas verde/pardo de la JGSDF… Sin escudos: la nacionalidad la dan la pintura y una banderita.
 */
const ESQUEMAS: Record<string, Esquema> = {
  DEU: {base: '#48533A', manchas: ['#4E3F2F', '#232420'], patron: 'otan'},
  ESP: {base: '#55603F', manchas: ['#6B5639', '#2A2A22'], patron: 'otan'},
  POL: {base: '#4D5838', manchas: ['#2C2E24', '#6B5A3D'], patron: 'otan'},
  HUN: {base: '#56603D', manchas: ['#6A5536', '#2A2A21'], patron: 'otan'},
  NLD: {base: '#4F5A3B', manchas: ['#5E4A33', '#26271F'], patron: 'otan'},
  DNK: {base: '#525C3E', manchas: ['#2A2C24'], patron: 'otan'},
  NOR: {base: '#4F5A3B', manchas: ['#2A2C23', '#6A5A3F'], patron: 'otan'},
  FIN: {base: '#56603F', manchas: ['#2A2C23', '#76704F'], patron: 'otan'},
  SWE: {base: '#5A6646', manchas: ['#2E3326', '#7E7A5A', '#46503A'], patron: 'astillas'},
  CAN: {base: '#4E5A3C', manchas: ['#2B2D25'], patron: 'otan'},
  GRC: {base: '#56603E', manchas: ['#6B5638', '#2A2A21'], patron: 'otan'},
  TUR: {base: '#596142', manchas: ['#6C5739', '#2B2B22'], patron: 'otan'},
  SGP: {base: '#4E5A3A', manchas: ['#2A2C23', '#5E4C35'], patron: 'otan'},
  HRV: {base: '#566040', manchas: ['#2B2B22', '#6A5A3F'], patron: 'otan'},
  LTU: {base: '#545E3E', manchas: ['#2A2B22', '#695A40'], patron: 'otan'},
  EST: {base: '#545E3E', manchas: ['#2A2B22', '#6A5A40'], patron: 'otan'},
  ROU: {base: '#555F3D', manchas: ['#2B2C23', '#6B5A3C'], patron: 'otan'},
  AUS: {base: '#4D5537', manchas: ['#6B5A3E', '#2A2A22'], patron: 'otan'},
  UKR: {base: '#4E5637', manchas: ['#2A2B23', '#76704E'], patron: 'otan'},
  RUS: {base: '#4D5734', manchas: ['#8A8160', '#272820'], patron: 'otan'},
  BLR: {base: '#4F5935', manchas: ['#25261F'], patron: 'otan'},
  AZE: {base: '#5A6240', manchas: ['#A99B74', '#2A2A22'], patron: 'otan'},
  IND: {base: '#B29A6A', manchas: ['#5C683C', '#6B4C30'], patron: 'otan'},
  DZA: {base: '#BEA57A', manchas: ['#8A6C47'], patron: 'otan'},
  EGY: {base: '#C3AD84', manchas: [], patron: 'liso'},
  IRQ: {base: '#B9A37A', manchas: [], patron: 'liso'},
  VNM: {base: '#4B5A36', manchas: [], patron: 'liso'},
  CHN: {base: '#5E6A45', manchas: ['#3D492C', '#8D8B63', '#2B3022'], patron: 'digital'},
  KOR: {base: '#4E5A3A', manchas: ['#6B5A3F', '#25261F', '#8C8462'], patron: 'otan'},
  ISR: {base: '#878A70', manchas: [], patron: 'liso'},
  FRA: {base: '#4D5A3B', manchas: ['#5E4B33'], patron: 'otan'},
  ARE: {base: '#C2A980', manchas: ['#9D7F58'], patron: 'otan'},
  JOR: {base: '#B49C74', manchas: [], patron: 'liso'},
  GBR: {base: '#4B5539', manchas: ['#1F201C'], patron: 'otan'},
  JPN: {base: '#4F5B3E', manchas: ['#5E4A34'], patron: 'bandas'},
  PRK: {base: '#3F4B2E', manchas: [], patron: 'liso'},
  IRN: {base: '#B39B6F', manchas: ['#7C6847', '#5B6440'], patron: 'otan'},
  USA: {base: '#B5A27A', manchas: [], patron: 'liso'},
  SAU: {base: '#C1AA82', manchas: [], patron: 'liso'},
  KWT: {base: '#C2AB83', manchas: [], patron: 'liso'},
  QAT: {base: '#BFA67D', manchas: ['#957955'], patron: 'otan'},
  LBN: {base: '#56603F', manchas: [], patron: 'liso'},
  IDN: {base: '#4E5A3A', manchas: ['#2B2C23', '#6B5A3D'], patron: 'otan'},
  VEN: {base: '#4F5A3A', manchas: ['#2B2C23', '#6B5A3D'], patron: 'otan'},
  TKM: {base: '#B7A37C', manchas: ['#7F6A49'], patron: 'otan'},
  CYP: {base: '#56603F', manchas: ['#6A5A3E'], patron: 'otan'},
  SYR: {base: '#9C9064', manchas: [], patron: 'liso'},
  // Usuarios de src/armas-terrestres-paises.ts (Al-Khalid, Guarani, Ariete, CM-34, VT-4…).
  PAK: {base: '#5A5E3E', manchas: ['#7A6644', '#2C2C22'], patron: 'otan'},
  BRA: {base: '#4E5638', manchas: ['#2B2C22', '#5F4B33'], patron: 'otan'},
  ITA: {base: '#4F5739', manchas: ['#5B4A36', '#232320'], patron: 'otan'},
  TWN: {base: '#55603F', manchas: ['#2A2D24', '#76694A', '#3E4A30'], patron: 'otan'},
  THA: {base: '#5A6342', manchas: ['#2B2C22', '#7B6847', '#3A4A2E'], patron: 'otan'},
  NGA: {base: '#6B6A48', manchas: ['#8C7752', '#3B3D2C'], patron: 'otan'},
  ARG: {base: '#525B3C', manchas: ['#2B2C22', '#6A5A3E'], patron: 'otan'},
  PHL: {base: '#4E5A3A', manchas: ['#2B2C23', '#6B5A3D'], patron: 'otan'},
  MYS: {base: '#4E5A3A', manchas: ['#2A2B22', '#5E4C35'], patron: 'otan'},
  AUT: {base: '#4F5A3B', manchas: [], patron: 'liso'},
  CHE: {base: '#535C3D', manchas: ['#2B2C23', '#6A5A3E'], patron: 'otan'},
  CZE: {base: '#4E5838', manchas: ['#2A2B22', '#6B5A3D'], patron: 'otan'},
  SVK: {base: '#4E5838', manchas: ['#2A2B22', '#6B5A3D'], patron: 'otan'},
  KAZ: {base: '#56603F', manchas: ['#2B2C22', '#8A8160'], patron: 'otan'},
  ARM: {base: '#56603F', manchas: ['#6A5A3E', '#2B2C22'], patron: 'otan'},
  BGD: {base: '#4F5A3A', manchas: ['#2B2C22', '#6A5A3E'], patron: 'otan'},
  ETH: {base: '#9E9068', manchas: ['#5C5A3E'], patron: 'otan'},
  GEO: {base: '#4F5A3A', manchas: ['#2B2C22'], patron: 'otan'},
  MAR: {base: '#BBA57E', manchas: ['#8E7653'], patron: 'otan'},
  LVA: {base: '#545E3E', manchas: ['#2A2B22', '#695A40'], patron: 'otan'},
};
const ESQUEMA_DEFECTO: Esquema = {base: '#4F5A3A', manchas: ['#2B2C23', '#6A5A3E'], patron: 'otan'};
const esquema = (pais: string) => ESQUEMAS[pais] ?? ESQUEMA_DEFECTO;

/** Mancha blanda de contorno irregular (alargada y girada), repetida en los bordes para teselar sin costura. */
const mancha = (c: CanvasRenderingContext2D, r: () => number, x: number, y: number, rad: number, color: string, w: number, h: number,
  angular = false) => {
  const m = angular ? 5 + Math.floor(r() * 3) : 11;
  const radios = Array.from({length: m}, () => rad * (0.55 + r() * 0.65));
  const giro = r() * Math.PI;
  const largo = angular ? 1.2 + r() * 1.6 : 1.4 + r() * 0.9;
  c.fillStyle = color;
  for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
    c.save();
    c.translate(x + dx, y + dy);
    c.rotate(giro);
    c.scale(largo, 1);
    c.beginPath();
    const pts = radios.map((rr, i) => [Math.cos((i / m) * Math.PI * 2) * rr, Math.sin((i / m) * Math.PI * 2) * rr]);
    if (angular) {
      pts.forEach(([px, py], i) => c[i ? 'lineTo' : 'moveTo'](px, py));
    } else {
      const mid = (i: number) => [(pts[i][0] + pts[(i + 1) % m][0]) / 2, (pts[i][1] + pts[(i + 1) % m][1]) / 2];
      c.moveTo(mid(m - 1)[0], mid(m - 1)[1]);
      for (let i = 0; i < m; i++) c.quadraticCurveTo(pts[i][0], pts[i][1], mid(i)[0], mid(i)[1]);
    }
    c.closePath();
    c.fill();
    c.restore();
  }
};

/** Camuflaje con desgaste: dibujo del país + moteado del color base + polvo, churretes y arañazos. 1 tesela = 6 m. */
const texCamo = (e: Esquema) => lienzo(`camo|${e.base}|${e.manchas.join()}|${e.patron}`, 512, 512, (c, w, h) => {
  const r = azar(hash(e.base + e.patron));
  c.fillStyle = e.base;
  c.fillRect(0, 0, w, h);
  // Moteado suave del color base (la pintura nunca es uniforme).
  // Manchas de borde difuso (degradado radial) y poco contraste: en los esquemas lisos (gris Sinaí, CARC) un círculo de
  // borde duro se leía como camuflaje de lunares.
  for (let i = 0; i < 90; i++) {
    const k = 0.95 + r() * 0.1;
    const b = new THREE.Color(e.base).multiplyScalar(k);
    const x = r() * w;
    const y = r() * h;
    const rad = 14 + r() * 34;
    const rgb = `${b.r * 255 | 0},${b.g * 255 | 0},${b.b * 255 | 0}`;
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
      const gr = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      gr.addColorStop(0, `rgba(${rgb},0.4)`);
      gr.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = gr;
      c.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    }
  }
  if (e.patron === 'otan' || e.patron === 'astillas') {
    e.manchas.forEach((color, k) => {
      const n = [7, 6, 5][k] ?? 4;
      for (let i = 0; i < n; i++) mancha(c, r, r() * w, r() * h, 38 + r() * 34 - k * 6, color, w, h, e.patron === 'astillas');
    });
  } else if (e.patron === 'bandas') {
    // JGSDF: bandas pardas anchas y onduladas en diagonal sobre el verde.
    for (const color of e.manchas) {
      for (let i = 0; i < 3; i++) {
        const y0 = (i / 3) * h + r() * 40;
        c.fillStyle = color;
        for (const dy of [-h, 0, h]) {
          c.beginPath();
          for (let x = -10; x <= w + 10; x += 16) c.lineTo(x, y0 + dy + x * 0.35 + Math.sin(x / 50 + i) * 18);
          for (let x = w + 10; x >= -10; x -= 16) c.lineTo(x, y0 + dy + 52 + x * 0.35 + Math.sin(x / 41 + i * 2) * 14);
          c.closePath();
          c.fill();
        }
      }
    }
  } else if (e.patron === 'digital') {
    // Pixelado del EPL: ruido periódico (tesela sin costura), un umbral por color, celdas de 6 px (~7 cm).
    const cel = 6;
    const ondas = e.manchas.map(() => Array.from({length: 6}, () => [1 + Math.floor(r() * 4), 1 + Math.floor(r() * 4), r() * 6.28,
      r() < 0.5 ? 1 : -1]));
    for (let y = 0; y < h; y += cel) for (let x = 0; x < w; x += cel) {
      let elegido = '';
      e.manchas.forEach((color, k) => {
        let s = 0;
        for (const [kx, ky, f, sg] of ondas[k]) s += Math.sin(2 * Math.PI * (kx * x / w + sg * ky * y / h) + f);
        if (s > 1.3 + k * 0.25) elegido = color;
      });
      if (elegido) {
        c.fillStyle = elegido;
        c.fillRect(x, y, cel, cel);
      }
    }
  }
  // Desgaste: polvo en motas, churretes verticales, arañazos claros, alguna mancha de aceite.
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = r() < 0.65 ? `rgba(190,170,130,${0.05 + r() * 0.12})` : `rgba(20,18,14,${0.04 + r() * 0.07})`;
    const s = 1 + r() * 2.5;
    c.fillRect(r() * w, r() * h, s, s);
  }
  for (let i = 0; i < 50; i++) {
    const x = r() * w;
    const y = r() * h;
    const g = c.createLinearGradient(x, y, x, y + 60 + r() * 80);
    g.addColorStop(0, 'rgba(40,34,26,0.10)');
    g.addColorStop(1, 'rgba(40,34,26,0)');
    c.fillStyle = g;
    c.fillRect(x, y, 2 + r() * 4, 140);
  }
  c.strokeStyle = 'rgba(225,215,190,0.28)';
  c.lineWidth = 0.8;
  for (let i = 0; i < 70; i++) {
    const x = r() * w;
    const y = r() * h;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + (r() - 0.5) * 26, y + (r() - 0.5) * 10);
    c.stroke();
  }
});

/** Juego de materiales de una pieza para un país. */
const materiales = (pais: string) => {
  const e = esquema(pais);
  const base = e.base;
  return {
    e,
    /** Chapa pintada con el camuflaje del país (barniz mate). */
    pintura: mat(`pint${pais}`, () => new THREE.MeshPhysicalMaterial({color: '#FFFFFF', map: texCamo(e), roughness: 0.74, metalness: 0.08,
      clearcoat: 0.08, clearcoatRoughness: 0.7, envMapIntensity: 0.7, vertexColors: true})),
    /** Losetas reactivas: el camuflaje con la retícula de ladrillos en relieve (bump) y sus juntas oscuras. */
    era: mat(`era${pais}`, () => {
      const b = texLadrillos().clone();
      b.repeat.set(PASO_CAMO / 0.36, PASO_CAMO / 0.26);
      b.needsUpdate = true;
      return new THREE.MeshPhysicalMaterial({color: '#FFFFFF', map: texCamo(e), bumpMap: b, bumpScale: 3, aoMap: b, aoMapIntensity: 0.9,
        roughness: 0.78, metalness: 0.08, clearcoat: 0.05, envMapIntensity: 0.7, vertexColors: true});
    }),
    /** Color base liso (discos de rueda, fundas, tapas). */
    liso: mat(`liso${pais}`, () => new THREE.MeshPhysicalMaterial({color: base, roughness: 0.7, metalness: 0.1, clearcoat: 0.15,
      clearcoatRoughness: 0.6, vertexColors: true})),
    /** Base algo más oscura (bajos, interior de faldones). */
    sombra: mat(`somb${pais}`, () => new THREE.MeshStandardMaterial({color: new THREE.Color(base).multiplyScalar(0.62), roughness: 0.85,
      metalness: 0.05, vertexColors: true})),
    goma: mat('goma', () => new THREE.MeshStandardMaterial({color: '#1E1F1E', roughness: 0.92, vertexColors: true})),
    acero: mat('acero', () => new THREE.MeshStandardMaterial({color: '#55585A', roughness: 0.45, metalness: 0.75, vertexColors: true})),
    pavon: mat('pavon', () => new THREE.MeshStandardMaterial({color: '#2A2C2B', roughness: 0.5, metalness: 0.6, vertexColors: true})),
    negro: mat('negro', () => new THREE.MeshStandardMaterial({color: '#1A1B1A', roughness: 0.75, metalness: 0.2, vertexColors: true})),
    vidrio: mat('vidrio', () => new THREE.MeshPhysicalMaterial({color: '#1B2A33', roughness: 0.05, metalness: 0.3, clearcoat: 1,
      envMapIntensity: 1.8, vertexColors: true})),
    lona: mat(`lona${pais}`, () => new THREE.MeshStandardMaterial({color: new THREE.Color(base).lerp(new THREE.Color('#6E6A50'), 0.5),
      roughness: 1, vertexColors: true})),
    rejilla: mat('rejillaB', () => new THREE.MeshStandardMaterial({map: texRejilla(), roughness: 0.7, metalness: 0.4, vertexColors: true})),
    faro: mat('faroB', () => new THREE.MeshPhysicalMaterial({color: '#E8E4D2', emissive: '#FFF1C8', emissiveIntensity: 0.15,
      roughness: 0.1, clearcoat: 1, vertexColors: true})),
    rojo: mat('rojoB', () => new THREE.MeshStandardMaterial({color: '#8E1D17', emissive: '#6E0E0A', emissiveIntensity: 0.3,
      roughness: 0.3, vertexColors: true})),
  };
};
type Mats = ReturnType<typeof materiales>;

/** Retícula de ladrillos (losetas reactivas): blanco con juntas oscuras y tornillos. */
const texLadrillos = () => lienzo('ladrillos', 64, 64, (c, w, h) => {
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#3A3A3A';
  c.fillRect(0, 0, w, 4);
  c.fillRect(0, 0, 4, h);
  c.fillStyle = '#9A9A9A';
  for (const [x, y] of [[12, 12], [w - 12, 12], [12, h - 10], [w - 12, h - 10]]) c.fillRect(x - 2, y - 2, 4, 4);
}, false);

/** Rejilla de motor: lamas oscuras con canto claro. */
const texRejilla = () => lienzo('rejillaB', 128, 128, (c, w, h) => {
  c.fillStyle = '#34362F';
  c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 8) {
    c.fillStyle = '#111210';
    c.fillRect(3, y + 2, w - 6, 4);
    c.fillStyle = 'rgba(255,255,255,0.12)';
    c.fillRect(3, y + 6, w - 6, 1);
  }
});

// ── Marcas: banderita hexagonal y número táctico ─────────────────────────────────

/** Calcomanía: banderita del país (si src/banderas.ts la tiene; si no, ninguna) y número de tres cifras. */
const texMarca = (pais: string, numero: string, color: string, cruz: boolean) => lienzo(`marca|${pais}|${numero}|${color}|${cruz}`, 256, 96,
  (c, w, h) => {
    c.clearRect(0, 0, w, h);
    let x = 4;
    if (cruz) {
      // Cruz de hierro de la Bundeswehr (negra con borde blanco): forma geométrica genérica, no escudo.
      const s = 40;
      c.fillStyle = '#F2F2EE';
      c.fillRect(x + s - 14, h / 2 - s, 28, 2 * s);
      c.fillRect(x + s - s, h / 2 - 14, 2 * s, 28);
      c.fillStyle = '#121212';
      c.fillRect(x + s - 9, h / 2 - s + 4, 18, 2 * s - 8);
      c.fillRect(x + 4, h / 2 - 9, 2 * s - 8, 18);
      x += 2 * s + 12;
    } else if (hayBandera(pais)) {
      dibujarBandera(c, pais, x + 30, h / 2, 34);
      x += 70;
    }
    c.font = '700 62px "DejaVu Sans Mono", "Courier New", monospace';
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.globalAlpha = 0.85;
    c.fillText(numero, x, h / 2 + 3);
  });

/** Pega la marca en un costado (lado ±1) a la altura z, centrada en y; `tam` = alto de la marca en metros. */
const marca = (g: THREE.Object3D, pais: string, numero: string, lado: number, x: number, y: number, z: number, tam = 0.32,
  color = '#E9E6DA') => {
  const e = esquema(pais);
  const t = texMarca(pais, numero, e.numero ?? color, pais === 'DEU');
  const m = mat(`marca${pais}${numero}${lado}`, () => new THREE.MeshStandardMaterial({map: t, transparent: true, roughness: 0.8,
    polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false}));
  const geo = memo(`marca${tam}`, () => new THREE.PlaneGeometry(tam * 256 / 96, tam).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2));
  const o = new THREE.Mesh(geo, m);
  o.position.set(x + lado * 0.004, y, z);
  if (lado > 0) o.rotation.z = Math.PI;
  o.renderOrder = 2;
  g.add(o);
  return o;
};

// ── Tren de rodaje ───────────────────────────────────────────────────────────────

type Rodaje = {
  /** Centro del tren en x (positivo: lado derecho; se dibuja en ±x). */
  x: number;
  /** Ancho de la oruga. */
  ancho: number;
  /** Ruedas de rodaje: [y, z, radio]. */
  ruedas: [number, number, number][];
  /** Rueda motriz y tensora: [y, z, radio]. */
  motriz: [number, number, number];
  tensora: [number, number, number];
  /** Rodillos de retorno: [y, z, radio]. */
  rodillos?: [number, number, number][];
  /** Paso de la teja y grosor de la oruga. */
  paso?: number;
  grosor?: number;
  /** Estilo de rueda: 'disco' (OTAN, plato liso), 'radios' (soviética, con nervios), 'aleacion' (muchos taladros). */
  estilo?: 'disco' | 'radios' | 'aleacion';
  /** Rueda de rodaje doble (dos platos con hueco para la guía). */
  doble?: boolean;
};

/** Teja de oruga: placa de acero con dos tacos de goma, conectores en los extremos y un hueco para la guía. */
const texTeja = () => lienzo('teja', 64, 64, (c, w, h) => {
  c.fillStyle = '#383935';
  c.fillRect(0, 0, w, h);
  // Conectores (bordes de la teja a lo largo de v).
  c.fillStyle = '#585953';
  c.fillRect(0, 0, w, 7);
  c.fillRect(0, h - 7, w, 7);
  // Tacos de goma a cada lado de la guía.
  c.fillStyle = '#1D1E1D';
  c.fillRect(3, 9, w / 2 - 7, h - 18);
  c.fillRect(w / 2 + 4, 9, w / 2 - 7, h - 18);
  c.fillStyle = 'rgba(255,255,255,0.08)';
  c.fillRect(4, 12, w / 2 - 10, 2);
  c.fillRect(w / 2 + 6, 12, w / 2 - 10, 2);
  // Pernos de los conectores.
  c.fillStyle = '#8E8F88';
  for (const x of [3, w - 7]) for (const y of [1, h - 6]) c.fillRect(x, y, 4, 5);
});

/** Disco de rueda de rodaje (perfil [x, r], eje x), según estilo. Plato abombado, buje y tapacubos. */
const discoRueda = (r: number, a: number, estilo: string) => {
  const ri = r * 0.8;
  if (estilo === 'radios') {
    // Soviética: plato con resaltes radiales marcados (lo da el perfil escalonado) y gran buje.
    return tornoX(`dr${r}|${a}`, [[-a / 2, ri], [a * 0.05, ri * 0.82], [a * 0.12, ri * 0.55], [a * 0.3, ri * 0.5],
      [a * 0.34, ri * 0.3], [a * 0.58, ri * 0.25], [a * 0.62, 0]], 14);
  }
  return tornoX(`dd${r}|${a}`, [[-a / 2, ri], [a * 0.15, ri * 0.86], [a * 0.3, ri * 0.45], [a * 0.36, ri * 0.3],
    [a * 0.6, ri * 0.26], [a * 0.64, 0]], 14);
};
const bandaRueda = (r: number, a: number) => tornoX(`br${r}|${a}`, [[-a / 2, r * 0.8], [-a / 2, r * 0.97], [a / 2, r * 0.97],
  [a / 2, r * 0.8]], 14);

/** Rueda motriz: dos coronas dentadas y buje (eje x). */
const geoCorona = (r: number, dientes: number, grueso: number) => memo(`corona${r}|${dientes}|${grueso}`, () => {
  const s = new THREE.Shape();
  for (let i = 0; i < dientes; i++) {
    const a0 = (i / dientes) * Math.PI * 2;
    const da = (Math.PI * 2) / dientes;
    const pts = [[a0, r * 0.86], [a0 + da * 0.2, r * 1.0], [a0 + da * 0.45, r * 1.0], [a0 + da * 0.65, r * 0.86]];
    pts.forEach(([a, rr], k) => (i === 0 && k === 0 ? s.moveTo : s.lineTo).call(s, Math.cos(a) * rr, Math.sin(a) * rr));
  }
  s.closePath();
  const agujero = new THREE.Path();
  agujero.absarc(0, 0, r * 0.55, 0, Math.PI * 2, true);
  s.holes.push(agujero);
  // Shape en (y, z) extruido a lo largo de x.
  const geo = new THREE.ExtrudeGeometry(s, {depth: grueso, bevelEnabled: false, curveSegments: 16});
  geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)).translate(-grueso / 2, 0, 0);
  return geo;
});

/**
 * Recorrido de la oruga: tangentes exteriores entre círculos consecutivos (en sentido antihorario visto desde la
 * derecha: abajo hacia delante, arriba hacia atrás) y arcos sobre cada círculo. Devuelve una función s → punto.
 */
const recorrido = (circulos: [number, number, number][]) => {
  type Tramo = {l: number; f: (t: number) => [number, number, number]};
  const n = circulos.length;
  const fi: number[] = [];
  const fo: number[] = [];
  const tramos: Tramo[] = [];
  const tangentes: [number, number][][] = [];
  for (let i = 0; i < n; i++) {
    const [y1, z1, r1] = circulos[i];
    const [y2, z2, r2] = circulos[(i + 1) % n];
    const dy = y2 - y1;
    const dz = z2 - z1;
    const L = Math.hypot(dy, dz);
    const th = Math.atan2(dz, dy);
    const phi = th - Math.acos(THREE.MathUtils.clamp((r1 - r2) / L, -1, 1));
    fo[i] = phi;
    fi[(i + 1) % n] = phi;
    tangentes[i] = [[y1 + r1 * Math.cos(phi), z1 + r1 * Math.sin(phi)], [y2 + r2 * Math.cos(phi), z2 + r2 * Math.sin(phi)]];
  }
  for (let i = 0; i < n; i++) {
    const [yc, zc, r] = circulos[i];
    let a0 = fi[i];
    let a1 = fo[i];
    while (a1 < a0 - 1e-6) a1 += Math.PI * 2;
    if (a1 - a0 > Math.PI * 1.9) a1 = a0;
    const da = a1 - a0;
    if (da > 1e-4) tramos.push({l: da * r, f: (t) => {
      const a = a0 + da * t;
      return [yc + r * Math.cos(a), zc + r * Math.sin(a), a + Math.PI / 2];
    }});
    const [[ya, za], [yb, zb]] = tangentes[i];
    const ang = Math.atan2(zb - za, yb - ya);
    tramos.push({l: Math.hypot(yb - ya, zb - za), f: (t) => [ya + (yb - ya) * t, za + (zb - za) * t, ang]});
  }
  const total = tramos.reduce((s, t) => s + t.l, 0);
  return {total, punto: (s: number) => {
    let q = ((s % total) + total) % total;
    for (const t of tramos) {
      if (q <= t.l) return t.f(q / t.l);
      q -= t.l;
    }
    return tramos[0].f(0);
  }};
};

/**
 * Tren de rodaje completo, a los dos lados: ruedas de rodaje (banda de goma + plato + buje, instanciadas), rueda
 * motriz dentada, tensora, rodillos de retorno y la oruga de tejas una a una (con guías) que sigue el recorrido.
 */
const tren = (g: THREE.Object3D, M: Mats, cfg: Rodaje) => {
  const paso = cfg.paso ?? 0.17;
  const grosor = cfg.grosor ?? 0.09;
  const estilo = cfg.estilo ?? 'disco';
  const doble = cfg.doble ?? true;
  const A = cfg.ancho;
  // Recorrido: ruedas de abajo de atrás adelante, la delantera, los rodillos de delante atrás y la trasera.
  const delante = cfg.motriz[0] > cfg.tensora[0] ? cfg.motriz : cfg.tensora;
  const detras = delante === cfg.motriz ? cfg.tensora : cfg.motriz;
  const abajo = [...cfg.ruedas].sort((a, b) => a[0] - b[0]);
  const arriba = [...(cfg.rodillos ?? [])].sort((a, b) => b[0] - a[0]);
  const h = grosor / 2;
  const circ = [...abajo, delante, ...arriba, detras].map(([y, z, r]) => [y, z, r + h] as [number, number, number]);
  // Sin rodillos (orugas que apoyan arriba en las ruedas): la parte alta descansa en las ruedas de rodaje.
  if (!arriba.length) {
    const sup = [...abajo].sort((a, b) => b[0] - a[0]).map(([y, z, r]) => [y, z, r + h] as [number, number, number]);
    circ.splice(abajo.length + 1, 0, ...sup);
  }
  const rec = recorrido(circ);
  const n = Math.round(rec.total / paso);
  const p = rec.total / n;
  // Caras que nunca se ven (las testas de cada teja, pegadas a la vecina, y el fondo de la guía, apoyado en la teja)
  // fuera: 8 triángulos por teja en vez de 12 y 10 por guía en vez de 12, con el mismo aspecto y las mismas UV.
  const sinCaras = (geo: THREE.BoxGeometry, quitar: number[]) => {
    const idx = Array.from(geo.index!.array);
    geo.setIndex(idx.filter((_, i) => !quitar.includes(Math.floor(i / 6))));
    geo.clearGroups();
    return geo;
  };
  const teja = memo(`teja${A}|${p}|${grosor}`, () => {
    // Placa con tacos y conectores pintados; la guía central, solo en una de cada dos tejas (ver abajo).
    return sinCaras(new THREE.BoxGeometry(A, p * 0.96, grosor), [2, 3]);
  });
  const mTeja = mat('teja', () => new THREE.MeshStandardMaterial({map: texTeja(), roughness: 0.8, metalness: 0.45, vertexColors: true}));
  const huecoGuia = A * 0.14;
  const aR = doble ? (A - huecoGuia) / 2 : A * 0.9;
  for (const s of [-1, 1]) {
    const x = s * cfg.x;
    const tejas: number[][] = [];
    for (let i = 0; i < n; i++) {
      const [y, z, ang] = rec.punto(i * p);
      tejas.push([x, y, z, 0, ang]);
    }
    repetir(g, teja, mTeja, tejas);
    repetir(g, memo(`guia${A}|${grosor}`, () => sinCaras(new THREE.BoxGeometry(A * 0.09, p * 0.5, grosor * 1.2), [5]).translate(0, 0, grosor)), mTeja,
      tejas.filter((_, i) => i % 2 === 0));
    // Ruedas de rodaje: dos platos por estación (o uno), banda de goma, plato y tapacubos (instancias por radio).
    const xs = doble ? [x - s * (huecoGuia / 2 + aR / 2), x + s * (huecoGuia / 2 + aR / 2)] : [x];
    for (const rr of [...new Set(cfg.ruedas.map(([, , r]) => r))]) {
      const platos: number[][] = [];
      for (const [y, z, r] of cfg.ruedas) if (r === rr) for (const xp of xs) platos.push([xp, y, z, s > 0 ? 0 : Math.PI]);
      repetir(g, bandaRueda(rr, aR), M.goma, platos);
      repetir(g, discoRueda(rr, aR, estilo), M.liso, doble ? platos.filter((_, i) => i % 2 === 1) : platos);
      if (doble) repetir(g, cilX(rr * 0.8, aR * 0.6, 12), M.liso, platos.filter((_, i) => i % 2 === 0));
      repetir(g, tornoX(`tapa${rr}`, [[0, 0.24 * rr], [0.08 * rr, 0.22 * rr], [0.12 * rr, 0.12 * rr], [0.13 * rr, 0]], 10), M.pavon,
        platos.filter((_, i) => !doble || i % 2 === 1).map(([px, y, z, rz]) => [px + s * aR * 0.45, y, z, rz]));
    }
    // Rueda motriz: dos coronas dentadas, plato y buje grande.
    const [ym, zm, rm] = cfg.motriz;
    const corona = geoCorona(rm, Math.max(11, Math.round(rm * 36)), aR * 0.35);
    for (const xp of xs) poner(g, corona, M.acero, xp, ym, zm);
    poner(g, discoRueda(rm * 0.9, aR, 'disco'), M.liso, x + s * (doble ? huecoGuia / 2 + aR / 2 : 0), ym, zm).scale.x = s;
    poner(g, cilX(rm * 0.5, A * 0.9, 16), M.pavon, x, ym, zm);
    poner(g, cilX(rm * 0.3, A * 1.3, 14), M.acero, x + s * A * 0.15, ym, zm);
    // Rueda tensora: plato abierto y buje.
    const [yt, zt, rt] = cfg.tensora;
    for (const xp of xs) poner(g, discoRueda(rt, aR, 'disco'), M.liso, xp, yt, zt).scale.x = s;
    poner(g, cilX(rt * 0.85, A * 0.12, 18), M.acero, x, yt, zt);
    poner(g, cilX(rt * 0.3, A * 1.2, 12), M.pavon, x + s * A * 0.1, yt, zt);
    // Rodillos de retorno.
    for (const [y, z, r] of cfg.rodillos ?? []) {
      poner(g, cilX(r, A * 0.75, 12), M.goma, x, y, z);
      poner(g, cilX(r * 0.5, A * 1.05, 10), M.pavon, x + s * A * 0.12, y, z);
    }
    // Brazos de suspensión de cada estación (asoman entre rueda y casco).
    for (const [y, z, r] of cfg.ruedas) {
      const brazo = poner(g, memo('brazo', () => acabar(new THREE.BoxGeometry(0.12, 0.5, 0.14).translate(0, -0.2, 0))), M.sombra,
        x - s * A * 0.62, y, z + r * 0.15);
      brazo.rotation.x = 0.35;
    }
  }
};

// ── Cañón, visores, lanzagranadas, estaciones de armas, cestas ───────────────────

/**
 * Cañón de carro: tubo de revolución a lo largo de y desde el muñón (y = 0) con funda térmica en tramos (anillos),
 * evacuador de humos si `evacuador` = [y0, y1], boca y sensor de referencia de boca encima.
 */
const canon = (g: THREE.Object3D, M: Mats, clave: string, largo: number, r: number, evacuador: [number, number] | null,
  opciones: {freno?: boolean; funda?: boolean; sensor?: boolean; manguito?: number} = {}) => {
  const funda = opciones.funda ?? true;
  const ini = opciones.manguito ?? 0.9;
  const fin = largo - (opciones.freno ? 0.8 : 0.35);
  const n = funda ? 5 : 1;
  const tramo = (fin - ini) / n;
  const e = 0.004;
  const radio = (y: number) => {
    if (y < ini) return r * 1.5;
    if (evacuador) {
      const [e0, e1] = evacuador;
      if (y >= e0 && y <= e1) return r * 1.55;
    }
    const k = Math.min(n - 1, Math.floor((y - ini) / tramo));
    let rr = funda ? r * (1.18 - 0.04 * k) : r * (1.12 - 0.1 * (y - ini) / (fin - ini));
    const yk = ini + (k + 1) * tramo;
    if (funda && k < n - 1 && yk - y < 0.035) rr *= 1.08;
    return rr;
  };
  const ys = new Set<number>([0, ini - e, ini + e, fin]);
  for (let k = 1; k < n; k++) {
    const yk = ini + k * tramo;
    for (const y of [yk - 0.035 - e, yk - 0.035 + e, yk - e, yk + e]) ys.add(y);
  }
  if (evacuador) {
    const [e0, e1] = evacuador;
    ys.add(e0 - 0.12).add(e0).add(e1).add(e1 + 0.12);
  }
  const prof: [number, number][] = [...ys].filter((y) => y <= fin).sort((a, b) => a - b).map((y) => {
    if (evacuador && y > evacuador[0] - 0.12 - 1e-6 && y < evacuador[0]) return [y, radio(evacuador[0] - 0.13)];
    if (evacuador && y > evacuador[1] && y < evacuador[1] + 0.12 + 1e-6) return [y, radio(evacuador[1] + 0.13)];
    return [y, radio(y)];
  });
  if (evacuador) {
    // Rampas cónicas del evacuador.
    for (const [i, [y]] of prof.entries()) {
      if (Math.abs(y - (evacuador[0] - 0.12)) < 1e-6) prof[i][1] = radio(evacuador[0] - 0.13);
    }
  }
  const rf = prof[prof.length - 1][1];
  if (opciones.freno) {
    // Freno de boca de doble deflector (obuses).
    prof.push([fin + 0.02, r * 1.75], [fin + 0.3, r * 1.75], [fin + 0.32, r * 1.2], [fin + 0.44, r * 1.2], [fin + 0.46, r * 1.75],
      [largo - 0.03, r * 1.75], [largo, r * 1.3]);
  } else {
    prof.push([largo - 0.3, rf * 0.95], [largo - 0.28, r * 1.1], [largo - 0.02, r * 1.1], [largo, r * 0.85]);
  }
  prof.push([largo, r * 0.62], [largo - 0.25, r * 0.6]);
  const tubo = poner(g, tuboY(`canon${clave}`, prof, 18), funda ? M.liso : M.acero);
  if (opciones.sensor ?? true) {
    caja(g, M.pavon, r * 0.9, 0.14, r * 0.7, 0, largo - 0.42, r * 1.05);
    caja(g, M.negro, r * 0.5, 0.03, r * 0.35, 0, largo - 0.34, r * 1.25);
  }
  return tubo;
};

/** Visor: caja con ventana(s) de vidrio al frente y capuchón. */
const visor = (g: THREE.Object3D, M: Mats, w: number, l: number, h: number, x: number, y: number, z: number, ventanas = 1, m?: THREE.Material) => {
  cajaP(g, m ?? M.pintura, w, l, h, x, y, z, 0, 0.12);
  for (let i = 0; i < ventanas; i++) {
    const dx = ventanas === 1 ? 0 : (i / (ventanas - 1) - 0.5) * w * 0.5;
    caja(g, M.vidrio, Math.min(w * 0.36, w / ventanas * 0.8), 0.03, h * 0.5, x + dx, y + l / 2, z + h * 0.3);
  }
  caja(g, M.pavon, w * 1.02, 0.12, 0.03, x, y + l / 2 - 0.02, z + h - 0.01);
};

/** Visor panorámico de jefe: pedestal y cabeza giratoria con dos ventanas. */
const panoramico = (g: THREE.Object3D, M: Mats, x: number, y: number, z: number, alto = 0.45, r = 0.17, m?: THREE.Material) => {
  poner(g, cilZ(r * 1.15, r, alto * 0.6, 16), m ?? M.pintura, x, y, z);
  cajaP(g, m ?? M.pintura, r * 2.3, r * 2.1, alto * 0.45, x, y, z + alto * 0.58, 0, 0.25);
  caja(g, M.vidrio, r * 0.75, 0.03, alto * 0.22, x - r * 0.5, y + r * 1.06, z + alto * 0.68);
  caja(g, M.vidrio, r * 0.75, 0.03, alto * 0.22, x + r * 0.5, y + r * 1.06, z + alto * 0.68);
};

/**
 * Lanzagranadas de humo: `n` tubos en abanico (de `a0` a `a1`, guiñada) con elevación `elev`, sobre su soporte.
 */
const lanzahumos = (g: THREE.Object3D, M: Mats, x: number, y: number, z: number, n: number, a0: number, a1: number, elev = 0.5,
  filas = 1, r = 0.045) => {
  const s = sub(g, x, y, z);
  const tubos: number[][] = [];
  for (let f = 0; f < filas; f++) for (let i = 0; i < n; i++) {
    const a = n === 1 ? a0 : a0 + (a1 - a0) * (i / (n - 1));
    tubos.push([Math.sin(-a) * 0.02 * i, 0, f * r * 2.3, a, elev]);
  }
  const geo = memo(`tuboHumo${r}`, () => mergeGeometries([new THREE.CylinderGeometry(r, r, 0.32, 8, 1, true).translate(0, 0.16, 0),
    new THREE.CylinderGeometry(r * 1.2, r * 1.2, 0.05, 8).translate(0, 0.3, 0)]));
  repetir(s, geo, M.pavon, tubos.map(([dx, dy, dz, a, e]) => {
    return [dx + Math.cos(a) * 0, dy, dz, a, e];
  }));
  cajaP(s, M.liso, r * 2.6 * n * 0.6, 0.12, r * 2.4 * filas, 0, -0.04, -0.04, 0, 0.2);
  return s;
};

/** Estación de armas remota: pedestal, cuna con ametralladora, cajón de munición y cabeza de sensores. */
const rws = (g: THREE.Object3D, M: Mats, x: number, y: number, z: number, esc = 1, giro = 0, m?: THREE.Material) => {
  const s = sub(g, x, y, z, 0, 0, giro);
  s.scale.setScalar(esc);
  const p = m ?? M.liso;
  poner(s, cilZ(0.2, 0.18, 0.12, 14), p);
  cajaP(s, p, 0.36, 0.4, 0.28, 0, 0, 0.12, 0, 0.15);
  cajaP(s, p, 0.2, 0.3, 0.22, 0.3, -0.02, 0.14, 0, 0.12);
  caja(s, M.vidrio, 0.12, 0.02, 0.1, 0.3, 0.13, 0.22);
  caja(s, M.vidrio, 0.06, 0.02, 0.06, 0.24, 0.13, 0.17);
  cajaP(s, p, 0.18, 0.3, 0.2, -0.29, -0.04, 0.12, 0, 0.12);
  poner(s, cilY(0.03, 1.0, 8), M.pavon, 0.02, 0.62, 0.28);
  poner(s, cilY(0.045, 0.35, 8), M.pavon, 0.02, 0.28, 0.28);
  return s;
};

/** Escotilla redonda con periscopios alrededor. */
const escotilla = (g: THREE.Object3D, M: Mats, x: number, y: number, z: number, r = 0.32, periscopios = 4, m?: THREE.Material) => {
  poner(g, cilZ(r * 1.12, r * 1.08, 0.08, 20), m ?? M.pintura, x, y, z);
  poner(g, cilZ(r * 0.92, r * 0.85, 0.06, 20), m ?? M.liso, x, y, z + 0.08);
  for (let i = 0; i < periscopios; i++) {
    const a = Math.PI / 2 + (i - (periscopios - 1) / 2) * 0.5;
    const pz = sub(g, x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2, z, 0, 0, a - Math.PI / 2);
    cajaP(pz, M.liso, 0.16, 0.08, 0.1, 0, 0, 0, 0, 0.2);
    caja(pz, M.vidrio, 0.12, 0.02, 0.05, 0, 0.04, 0.03);
  }
};

/** Cesta trasera: suelo, barandillas de varilla y carga (lonas enrolladas, mochilas, cajas de munición). */
const cesta = (g: THREE.Object3D, M: Mats, ancho: number, fondo: number, alto: number, x: number, y: number, z: number, semilla = 1) => {
  caja(g, M.pavon, ancho, fondo, 0.04, x, y, z);
  const r = azar(semilla);
  const m = M.liso;
  for (const sx of [-1, 1]) barra(g, m, V(x + sx * ancho / 2, y + fondo / 2, z + alto), V(x + sx * ancho / 2, y - fondo / 2, z + alto), 0.02);
  barra(g, m, V(x - ancho / 2, y - fondo / 2, z + alto), V(x + ancho / 2, y - fondo / 2, z + alto), 0.02);
  for (let i = 0; i <= 6; i++) {
    const px = x - ancho / 2 + (ancho * i) / 6;
    barra(g, m, V(px, y - fondo / 2, z), V(px, y - fondo / 2, z + alto), 0.015);
  }
  for (const sx of [-1, 1]) for (const f of [0.5, -0.5]) barra(g, m, V(x + sx * ancho / 2, y + f * fondo, z), V(x + sx * ancho / 2, y + f * fondo, z + alto), 0.015);
  // Carga.
  const lona = M.lona;
  const cosas = 4 + Math.floor(r() * 2);
  for (let i = 0; i < cosas; i++) {
    const px = x - ancho / 2 + ancho * (i + 0.5) / cosas + (r() - 0.5) * 0.1;
    if (i % 2 === 0) {
      const o = poner(g, memo('rollo', () => acabar(new THREE.CapsuleGeometry(0.14, 0.4, 4, 10).rotateZ(Math.PI / 2))), lona, px, y, z + 0.17);
      o.rotation.z = (r() - 0.5) * 0.4;
    } else {
      cajaP(g, i % 3 ? lona : M.liso, 0.32 + r() * 0.15, fondo * 0.7, 0.22 + r() * 0.12, px, y, z + 0.04, 0, 0.3);
    }
  }
};

/** Losetas reactivas: rejilla nx × ny de bloques (w × l × h) en un subgrupo ya orientado, sobre el plano local xy. */
const losetas = (g: THREE.Object3D, M: Mats, nx: number, ny: number, w: number, l: number, h: number, hueco = 0.02, m?: THREE.Material) => {
  const lugares: number[][] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    lugares.push([(i - (nx - 1) / 2) * (w + hueco), (j - (ny - 1) / 2) * (l + hueco), 0]);
  }
  const geo = memo(`loseta${w}|${l}|${h}`, () => acabar(new THREE.BoxGeometry(w, l, h).translate(0, 0, h / 2)));
  repetir(g, geo, m ?? M.pintura, lugares);
  // Tornillos en las esquinas (dos por bloque).
  const t: number[][] = [];
  for (const [x, y] of lugares) for (const d of [-1, 1]) t.push([x + d * w * 0.32, y + l * 0.3, h]);
  repetir(g, memo('tornilloERA', () => new THREE.CylinderGeometry(0.018, 0.018, 0.02, 6).rotateX(Math.PI / 2)), M.acero, t);
};

/** Antena de látigo con su base. */
const antena = (g: THREE.Object3D, M: Mats, x: number, y: number, z: number, alto = 2.2) => {
  poner(g, cilZ(0.06, 0.05, 0.14, 8), M.pavon, x, y, z);
  barra(g, M.negro, V(x, y, z + 0.14), V(x, y - alto * 0.12, z + 0.14 + alto), 0.009, 4).userData.fuera = true;
};

/** Faro con rejilla de protección. */
const faros = (g: THREE.Object3D, M: Mats, x: number, y: number, z: number) => {
  for (const s of [-1, 1]) {
    cajaP(g, M.pavon, 0.22, 0.16, 0.14, s * x, y, z, 0, 0.2);
    caja(g, M.faro, 0.16, 0.02, 0.09, s * x, y + 0.08, z + 0.025);
  }
};
const pilotos = (g: THREE.Object3D, M: Mats, x: number, y: number, z: number) => {
  for (const s of [-1, 1]) {
    cajaP(g, M.pavon, 0.16, 0.1, 0.12, s * x, y, z, 0, 0.2);
    caja(g, M.rojo, 0.1, 0.02, 0.06, s * x, y - 0.05, z + 0.03);
  }
};

/** Cable de remolque enrollado en el costado (dos tramos con ojal). */
const cable = (g: THREE.Object3D, M: Mats, x: number, y0: number, y1: number, z: number) => {
  for (const dz of [0, 0.07]) barra(g, M.pavon, V(x, y0, z + dz), V(x, y1, z + dz), 0.022, 6);
  for (const y of [y0, y1]) poner(g, memo('ojal', () => new THREE.TorusGeometry(0.06, 0.018, 6, 12).rotateY(Math.PI / 2)), M.pavon, x, y, z + 0.035);
};

/** Bidón de 200 l (T-72): cilindro tumbado con aros. */
const bidon = (g: THREE.Object3D, M: Mats, x: number, y: number, z: number) => {
  poner(g, memo('bidon', () => acabar(new THREE.CylinderGeometry(0.29, 0.29, 0.88, 16).rotateZ(Math.PI / 2))), M.liso, x, y, z);
  for (const d of [-0.25, 0.25]) poner(g, memo('aroBidon', () => new THREE.TorusGeometry(0.295, 0.012, 4, 18).rotateY(Math.PI / 2)), M.sombra, x + d, y, z);
};

/** Rueda de vehículo (neumático militar con tacos y llanta beadlock), eje x. */
const texNeumatico = () => lienzo('neumaticoM', 1024, 256, (c, w, h) => {
  const r = azar(62);
  c.fillStyle = '#222322';
  c.fillRect(0, 0, w, h);
  for (const [a, b] of [[0, 0.3], [0.7, 1]]) {
    const g = c.createLinearGradient(0, a * h, 0, b * h);
    g.addColorStop(a === 0 ? 0 : 1, 'rgba(150,125,95,0.35)');
    g.addColorStop(a === 0 ? 1 : 0, 'rgba(150,125,95,0.05)');
    c.fillStyle = g;
    c.fillRect(0, a * h, w, (b - a) * h);
  }
  const paso = w / 14;
  for (let x = 0; x < w + paso; x += paso) {
    for (const lado of [-1, 1]) {
      const y0 = lado < 0 ? 0.3 * h : 0.7 * h;
      const dx = lado < 0 ? 0 : paso / 2;
      c.fillStyle = '#4A4C4C';
      c.beginPath();
      c.moveTo(x + dx, y0);
      c.lineTo(x + dx + paso * 0.45, 0.5 * h + lado * 0.03 * h);
      c.lineTo(x + dx + paso * 0.8, 0.5 * h + lado * 0.03 * h);
      c.lineTo(x + dx + paso * 0.35, y0);
      c.fill();
    }
  }
  for (let i = 0; i < 1500; i++) {
    c.fillStyle = `rgba(150,125,95,${r() * 0.25})`;
    c.fillRect(r() * w, r() * h, 2, 2);
  }
});
const geoNeumatico = (R: number, ancho: number, ri: number) => memo(`neu${R}|${ancho}|${ri}`, () => {
  const w = ancho / 2;
  const k = Math.min(0.2 * R, ancho * 0.32);
  const pts: [number, number, number][] = [[ri, -w * 0.9, 0], [R - k, -w, 0.2], [R - k * 0.35, -w * 0.94, 0.27], [R - k * 0.05, -w * 0.78, 0.31],
    [R, -w * 0.55, 0.36], [R, 0, 0.5], [R, w * 0.55, 0.64], [R - k * 0.05, w * 0.78, 0.69], [R - k * 0.35, w * 0.94, 0.73], [R - k, w, 0.8],
    [ri, w * 0.9, 1]];
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 40);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, pts[i % pts.length][2]);
  return g.rotateZ(Math.PI / 2);
});
const ruedaReal = (g: THREE.Object3D, M: Mats, R: number, ancho: number, x: number, y: number, z: number) => {
  const ri = R * 0.56;
  const lado = Math.sign(x) || 1;
  const goma = mat('neumM', () => {
    const t = texNeumatico().clone();
    t.repeat.set(3, 1);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({map: t, bumpMap: t, bumpScale: 6, roughness: 0.9, vertexColors: true});
  });
  const r = sub(g, x, y, z);
  poner(r, geoNeumatico(R, ancho, ri), goma);
  poner(r, memo(`aroM${ri}|${ancho}`, () => new THREE.CylinderGeometry(ri, ri, ancho * 0.88, 28, 1, true).rotateZ(Math.PI / 2)), M.liso);
  const disco = poner(r, tornoX(`discoM${ri}`, [[0, ri * 0.98], [0.02 * ri, ri * 0.75], [0.12 * ri, ri * 0.7], [0.16 * ri, ri * 0.35],
    [0.28 * ri, ri * 0.3], [0.3 * ri, 0]], 28), M.liso, lado * ancho * 0.36, 0, 0);
  disco.scale.x = lado;
  // Aro beadlock con tornillos y buje del reductor.
  const t: number[][] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    t.push([lado * ancho * 0.44, Math.cos(a) * ri * 0.84, Math.sin(a) * ri * 0.84]);
  }
  repetir(r, memo('tuercaM', () => cilX(0.018, 0.04, 6)), M.acero, t);
  poner(r, cilX(ri * 0.3, ancho * 0.3, 14), M.pavon, lado * ancho * 0.5, 0, 0);
};

/** Cada pieza estrena sus materiales. */
const nueva = (f: (pais: string) => THREE.Group, origen: string) => (pais?: string) => {
  const antes = mats;
  mats = new Map();
  try {
    return f((pais ?? origen).toUpperCase());
  } finally {
    mats = antes;
  }
};

/** Número táctico estable por pieza y país. */
const numero = (clave: string, pais: string) => String(100 + (hash(clave + pais) % 800));

// ── Piezas comunes de casco ──────────────────────────────────────────────────────

/** Guardabarros delanteros sobre las orugas (chapa inclinada) con su faldilla de goma. */
const guardabarros = (g: THREE.Object3D, M: Mats, x: number, y: number, z: number, ancho: number, largo: number, caida = 0.25) => {
  for (const s of [-1, 1]) {
    const o = cajaP(g, M.pintura, ancho, largo, 0.035, 0, 0, 0, 0, 0.3);
    o.position.set(s * x, y, z);
    o.rotation.x = -caida;
    caja(g, M.goma, ancho * 0.9, 0.02, 0.18, s * x, y + largo / 2 - 0.02, z - 0.2 - Math.sin(caida) * largo / 2);
  }
};

/** Rejillas de motor en la cubierta trasera (n paneles por lado del eje). */
const rejillasMotor = (g: THREE.Object3D, M: Mats, y0: number, y1: number, z: number, ancho: number, n = 2) => {
  const l = (y1 - y0) / n;
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    caja(g, M.rejilla, ancho * 0.42, l * 0.86, 0.02, s * ancho * 0.25, y0 + l * (i + 0.5), z);
  }
};

// ── 1. Leopard 2A7 ───────────────────────────────────────────────────────────────

/**
 * Leopard 2A7 (KNDS Deutschland). Casco 7,72 m, 10,97 m con el cañón al frente, 3,77 m de ancho con faldones,
 * 3,0 m de alto al visor PERI (2,64 al techo de la torre; fuente: Bundeswehr/KNDS). Siete ruedas de rodaje de
 * 700 mm, motriz atrás, cuatro rodillos de retorno. Torre con las cuñas de blindaje espaciado del 2A5 delante,
 * manto ancho, cañón L/55 con funda térmica y evacuador, visor EMES-15 del tirador, PERI R17 del jefe, estación de
 * armas FLW 200, lanzagranadas en los costados, cajones laterales y cesta trasera.
 */
const leopard2a7 = (pais: string, v: '2a7' | '2a6' | 'strv122' = '2a7') => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.45, ancho: 0.635, ruedas: Array.from({length: 7}, (_, i) => [-2.4 + i * 0.79, 0.44, 0.35] as [number, number, number]),
    motriz: [-3.3, 0.74, 0.33], tensora: [3.15, 0.62, 0.3], rodillos: [[-2.0, 0.95, 0.09], [-0.55, 0.97, 0.09], [0.9, 0.97, 0.09], [2.3, 0.95, 0.09]],
    paso: 0.165, estilo: 'disco'});
  // Casco inferior (entre orugas) y superior (sobre ellas) con el glacis largo y poco inclinado del Leopard 2.
  poner(g, perfil('leo-inf', [[-3.85, 0.66], [-3.7, 0.52], [3.0, 0.52], [3.9, 1.05], [3.9, 1.2], [-3.85, 1.2]], 2.25, 0.04, 1.3), M.pintura);
  poner(g, perfil('leo-sup', [[-3.92, 1.12], [3.5, 1.12], [3.93, 1.2], [3.88, 1.27], [2.6, 1.56], [-3.62, 1.58], [-3.92, 1.45]], 3.5, 0.05, 1.3), M.pintura);
  // Protección antiminas del fondo (2A7; el 2A6 base y el Strv 122 no la llevan).
  if (v === '2a7') poner(g, perfil('leo-minas', [[-2.9, 0.48], [2.8, 0.48], [3.0, 0.56], [-3.05, 0.56]], 1.9, 0.02, 1.0), M.sombra);
  // Faldones: tres módulos pesados delante (más gruesos, con tornillería) y paneles ligeros detrás.
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const y = 3.35 - k * 0.82;
      cajaP(g, M.pintura, 0.13, 0.8, 0.98, s * 1.83, y, 0.58, 1.3, 0.06);
      for (const dz of [0.2, 0.75]) for (const dy of [-0.28, 0.28]) {
        poner(g, cilX(0.025, 0.03, 6), M.acero, s * 1.9, y + dy, 0.58 + dz);
      }
    }
    for (let k = 0; k < 5; k++) cajaP(g, M.pintura, 0.06, 0.92, 0.88, s * 1.8, 1.5 - 0.42 - k * 0.94, 0.66, 1.3, 0.08);
    caja(g, M.goma, 0.05, 4.7, 0.12, s * 1.79, -1.3, 0.58);
  }
  guardabarros(g, M, 1.45, 3.75, 1.28, 0.66, 0.5, 0.35);
  // Cubierta: escotilla del conductor (delante a la derecha) con periscopios, rejillas de motor, cables y útiles.
  escotilla(g, M, 0.62, 2.55, 1.5, 0.3, 3);
  rejillasMotor(g, M, -3.55, -1.6, 1.58, 3.0, 2);
  cajaP(g, M.pintura, 2.6, 0.16, 0.12, 0, -1.5, 1.57, 0, 0.3);
  for (const s of [-1, 1]) {
    cable(g, M, s * 1.62, -1.2, 1.9, 1.6);
    cajaP(g, M.pintura, 0.4, 1.3, 0.3, s * 1.45, -2.6, 1.58, 0, 0.12);
  }
  faros(g, M, 1.5, 3.82, 1.25);
  pilotos(g, M, 1.5, -3.95, 1.3);
  for (const s of [-1, 1]) poner(g, memo('gancho', () => new THREE.TorusGeometry(0.08, 0.03, 6, 10).rotateX(Math.PI / 2)), M.acero, s * 0.7, -3.98, 0.95);
  // Torre: casco de la torre lofteado (ligera caída de los costados), cuñas delanteras de blindaje espaciado.
  const t = sub(g, 0, 0.45, 1.56);
  const baseT = sim([[0, 1.22], [0.5, 1.22], [1.45, 1.17], [1.63, 0.95], [1.63, -1.3], [1.52, -2.6], [1.3, -2.97], [0, -3.0]]);
  poner(t, loft('leo-torre', [encoger(baseT, 0.95, 0.97), baseT, encoger(baseT, 0.96, 0.98, -0.9)], [-0.02, 0.12, 0.84]), M.pintura);
  const cuna = (lado: number) => {
    const p = (pts: [number, number][]) => pts.map(([x, y]) => [lado * x, y] as [number, number]);
    const ord = (a: [number, number][]) => (lado > 0 ? a : a.reverse());
    return loft(`leo-cuna${lado}`, [ord(p([[0.5, 1.15], [1.66, 1.12], [1.66, 1.3], [0.5, 2.38]])), ord(p([[0.5, 1.15], [1.66, 1.12], [1.66, 1.3], [0.5, 2.38]])),
      ord(p([[0.5, 1.15], [1.6, 1.12], [1.6, 1.22], [0.5, 1.55]]))], [0.06, 0.4, 0.84]);
  };
  for (const s of [-1, 1]) poner(t, cuna(s), M.pintura);
  // Cajones laterales, lanzagranadas (dos bancos de cuatro por lado) y cesta trasera.
  for (const s of [-1, 1]) {
    cajaP(t, M.pintura, 0.22, 1.25, 0.5, s * 1.72, -1.95, 0.22, 0, 0.1);
    lanzahumos(t, M, s * 1.78, -0.75, 0.48, 4, s * -0.25, s * -0.9, 0.5, 2);
    antena(t, M, s * 1.1, -2.55, 0.84, 2.2);
  }
  cesta(t, M, 2.7, 0.55, 0.38, 0, -3.3, 0.3, 11);
  cajaP(t, M.pintura, 1.2, 0.4, 0.42, 0, -3.15, 0.36, 0, 0.12);
  // Techo: EMES-15 del tirador, PERI R17 del jefe, escotillas, FLW 200 y sensor de viento.
  visor(t, M, 0.55, 0.62, 0.38, 0.88, 0.75, 0.82, 2);
  escotilla(t, M, 0.72, -0.55, 0.84, 0.33, 0);
  panoramico(t, M, 0.62, 0.05, 0.84, 0.52, 0.17);
  escotilla(t, M, -0.7, -0.55, 0.84, 0.33, 2);
  if (v === '2a7') rws(t, M, -0.7, -1.15, 0.84, 0.9);
  else ametralladora(t, M, -0.7, -0.75, 0.98, 0);
  if (v === 'strv122') {
    // Strv 122: blindaje sueco adicional de techo (placas planas sobre toda la torre) y placa extra en el glacis.
    for (const [x, y, a, l] of [[0.95, -1.5, 0.9, 1.6], [-0.95, -1.7, 0.85, 1.4], [0, -2.5, 1.0, 0.8], [-0.95, 0.55, 0.75, 0.85]] as const) {
      cajaP(t, M.pintura, a, l, 0.06, x, y, 0.87, 0, 0.03);
    }
    poner(g, perfil('strv-glacis', [[2.75, 1.58], [3.55, 1.31], [3.58, 1.37], [2.78, 1.66]], 2.9, 0.03, 1.2), M.pintura);
  }
  barra(t, M.negro, V(0.1, -2.6, 0.84), V(0.1, -2.6, 1.35), 0.015);
  // Manto y cañón L/55 (en su grupo: eleva junto).
  const c = sub(t, 0, 1.3, 0.44);
  cajaP(c, M.pintura, 0.92, 0.72, 0.62, 0, 0.4, -0.31, 0, 0.08);
  // L/55 (2A6/2A7) o el L/44 más corto del Strv 122 (5,28 m frente a 6,6 m de tubo).
  if (v === 'strv122') canon(c, M, 'l44', 4.3, 0.09, [1.75, 2.25], {manguito: 0.78});
  else canon(c, M, 'l55', 5.35, 0.09, [2.2, 2.75], {manguito: 0.78});
  // Marcas: en los costados de la torre.
  for (const s of [-1, 1]) marca(t, pais, numero('leo', pais), s, s * 1.835, -1.95, 0.85, 0.22);
  return normalizar(g, {torre: true});
};

// ── Ayudas de carro (faldones, cuñas, cúpulas) ──────────────────────────────────

/** Faldones laterales: `pesados` módulos gruesos delante (con tornillería) y paneles finos detrás, de y1 a y0. */
const faldones = (g: THREE.Object3D, M: Mats, o: {x: number; y0: number; y1: number; z0: number; z1: number; n: number; pesados: number;
  grueso?: number; pesado?: THREE.Material; ligero?: THREE.Material; fino?: number; tornillos?: boolean}) => {
  const l = (o.y1 - o.y0) / o.n;
  for (const s of [-1, 1]) {
    const pernos: number[][] = [];
    for (let k = 0; k < o.n; k++) {
      const y = o.y1 - l * (k + 0.5);
      const pes = k < o.pesados;
      const gr = pes ? (o.grueso ?? 0.12) : (o.fino ?? 0.05);
      cajaP(g, pes ? (o.pesado ?? M.pintura) : (o.ligero ?? M.pintura), gr, l * 0.985, o.z1 - o.z0, s * (o.x + gr / 2), y, o.z0, 1.3, 0.06);
      if (pes && (o.tornillos ?? true)) {
        for (const dz of [0.15, o.z1 - o.z0 - 0.12]) for (const dy of [-l * 0.36, l * 0.36]) pernos.push([s * (o.x + gr + 0.005), y + dy, o.z0 + dz]);
      }
    }
    if (pernos.length) repetir(g, memo('pernoF', () => cilX(0.025, 0.03, 5)), M.acero, pernos);
  }
};

/** Par de cuñas de blindaje simétricas (lado derecho dado): planta abajo, la misma a media altura y la de arriba. */
const cunas = (t: THREE.Object3D, m: THREE.Material, clave: string, abajo: [number, number][], arriba: [number, number][],
  zs: [number, number, number]) => {
  for (const lado of [-1, 1]) {
    const p = (pts: [number, number][]) => {
      const q = pts.map(([x, y]) => [lado * x, y] as [number, number]);
      return lado > 0 ? q : q.reverse();
    };
    poner(t, loft(`${clave}${lado}`, [p(abajo), p(abajo), p(arriba)], zs), m);
  }
};

/** Contorno ovalado (torres de fundición): superelipse con radio delantero y trasero distintos, antihorario. */
const ovalo = (n: number, rx: number, yf: number, yr: number, e = 2.2, dy = 0): [number, number][] => {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2 - Math.PI / 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const sx = Math.sign(c) * Math.pow(Math.abs(c), 2 / e);
    const sy = Math.sign(s) * Math.pow(Math.abs(s), 2 / e);
    pts.push([rx * sx, dy + (s > 0 ? yf : yr) * sy]);
  }
  return pts;
};

/** Plano inclinado (glacis): subgrupo con su eje y a lo largo de la chapa, de (y0, z0) abajo-delante a (y1, z1). */
const glacis = (g: THREE.Object3D, y0: number, z0: number, y1: number, z1: number) => {
  const s = sub(g, 0, (y0 + y1) / 2, (z0 + z1) / 2, Math.atan2(z0 - z1, y0 - y1));
  return {s, largo: Math.hypot(y0 - y1, z0 - z1)};
};

/** Ametralladora pesada sobre afuste (cúpula de jefe soviética, carros sin estación remota). */
const ametralladora = (g: THREE.Object3D, M: Mats, x: number, y: number, z: number, giro = 0) => {
  const s = sub(g, x, y, z, 0, 0, giro);
  poner(s, cilZ(0.05, 0.05, 0.22, 8), M.pavon);
  cajaP(s, M.pavon, 0.14, 0.5, 0.14, 0, 0.05, 0.2, 0, 0.15);
  poner(s, cilY(0.025, 0.9, 8), M.pavon, 0, 0.7, 0.28);
  cajaP(s, M.liso, 0.16, 0.22, 0.16, 0.13, -0.05, 0.16, 0, 0.15);
  caja(s, M.pavon, 0.5, 0.03, 0.3, 0, 0.18, 0.12);
};

/** Tubo de evacuación (bota de lona) entre manto y cañón en torres soviéticas. */
const bota = (g: THREE.Object3D, M: Mats, r0: number, r1: number, l: number) =>
  poner(g, tuboY(`bota${r0}|${r1}|${l}`, [[0, r0], [l * 0.35, r0 * 0.85], [l * 0.7, (r0 + r1) / 2], [l, r1]], 16), M.lona);

/** Casco «soviético» (T-72/T-90): inferior en cuña, superior con glacis largo, guardabarros-repisa con cajones. */
const cascoSovietico = (g: THREE.Object3D, M: Mats, clave: string, yr: number, yf: number, cub: number) => {
  poner(g, perfil(`${clave}-inf`, [[yr + 0.05, 0.62], [yr + 0.2, 0.48], [yf - 0.5, 0.48], [yf, 0.85], [yf, 0.95], [yr + 0.05, 0.95]], 2.2, 0.03, 1.2), M.pintura);
  poner(g, perfil(`${clave}-sup`, [[yr, 0.92], [yf - 0.03, 0.88], [yf + 0.02, 0.92], [yf - 1.55, cub], [yr + 0.15, cub], [yr, cub - 0.18]], 2.3, 0.04, 1.2), M.pintura);
  // Repisas sobre las orugas, con depósitos y cajones de herramientas.
  for (const s of [-1, 1]) {
    cajaP(g, M.pintura, 0.62, yf - yr - 0.3, 0.04, s * 1.45, (yf + yr) / 2 - 0.1, 1.08, 1.2, 0.3);
    for (let k = 0; k < 3; k++) cajaP(g, M.pintura, 0.48, 0.85, 0.24, s * 1.45, yr + 0.75 + k * 0.95, 1.12, 0, 0.12);
    poner(g, memo('depositoRepisa', () => acabar(new THREE.CylinderGeometry(0.2, 0.2, 1.1, 12))), M.liso,
      s * 1.42, yr + 3.8, 1.32);
  }
  guardabarros(g, M, 1.45, yf - 0.15, 1.0, 0.6, 0.45, 0.45);
  // Pala de autoatrincheramiento bajo la proa, faros y escotilla del conductor en el eje.
  const pala = sub(g, 0, yf + 0.06, 0.52, 0.25);
  cajaP(pala, M.pintura, 2.05, 0.07, 0.36, 0, 0, 0, 0, 0.2);
  faros(g, M, 1.05, yf - 0.55, 1.05);
  rejillasMotor(g, M, yr + 0.25, yr + 2.2, cub, 2.2, 2);
  pilotos(g, M, 1.5, yr - 0.02, 1.1);
};

// ── 2. T-72B3 ────────────────────────────────────────────────────────────────────

/**
 * T-72B3 (mod. 2016, Uralvagonzavod). Casco 6,86 m, 9,53 m con cañón, 3,59 m de ancho, 2,23 m al techo de la torre.
 * Torre de fundición en cúpula con la «herradura» de Kontakt-5 delante, visor Sosna-U, cúpula de jefe con
 * ametralladora, lanzagranadas Tucha, faldones de goma con Kontakt-5 delante, bidones de 200 l y tronco de
 * autorrescate atrás. Seis ruedas de rodaje de 750 mm y tres rodillos.
 */
const t72b3 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.4, ancho: 0.58, ruedas: Array.from({length: 6}, (_, i) => [-2.05 + i * 0.81, 0.46, 0.375] as [number, number, number]),
    motriz: [-3.0, 0.72, 0.31], tensora: [2.95, 0.6, 0.28], rodillos: [[-1.6, 0.98, 0.075], [-0.05, 1.0, 0.075], [1.5, 0.98, 0.075]],
    estilo: 'radios', paso: 0.155});
  cascoSovietico(g, M, 't72', -3.43, 3.45, 1.38);
  // Kontakt-5 en el glacis.
  const gl = glacis(g, 3.4, 0.95, 1.95, 1.38);
  cajaP(gl.s, M.era, 2.05, gl.largo * 0.92, 0.13, 0, 0, 0.0, 0, 0.05);
  faldones(g, M, {x: 1.74, y0: -3.25, y1: 3.15, z0: 0.62, z1: 1.1, n: 8, pesados: 3, grueso: 0.14, pesado: M.era, ligero: M.sombra, fino: 0.03});
  // Atrás: dos bidones de 200 l y el tronco de autorrescate.
  for (const s of [-1, 1]) bidon(g, M, s * 0.55, -3.68, 1.12);
  poner(g, memo('tronco', () => acabar(new THREE.CylinderGeometry(0.13, 0.13, 3.3, 10).rotateZ(Math.PI / 2))),
    mat('madera', () => new THREE.MeshStandardMaterial({color: '#6A5038', roughness: 0.95, vertexColors: true})), 0, -3.62, 1.52);
  // Torre de fundición.
  const t = sub(g, 0, 0.35, 1.38);
  const an = [ovalo(28, 1.06, 1.15, 1.12, 2.4), ovalo(28, 1.12, 1.22, 1.18, 2.4), ovalo(28, 1.08, 1.16, 1.15, 2.4), ovalo(28, 0.95, 1.0, 1.05, 2.3),
    ovalo(28, 0.72, 0.76, 0.84, 2.2)];
  poner(t, loft('t72-torre', an, [-0.02, 0.08, 0.3, 0.52, 0.68]), M.pintura);
  // Herradura de Kontakt-5 sobre el frente de la cúpula y ladrillos en el techo.
  cunas(t, M.era, 't72-k5', [[0.3, 0.95], [1.02, 0.3], [1.16, 0.62], [0.3, 1.58]], [[0.3, 0.95], [0.98, 0.32], [1.05, 0.5], [0.3, 1.18]],
    [0.06, 0.3, 0.66]);
  for (const s of [-1, 1]) {
    const tp = sub(t, s * 0.5, 0.62, 0.66, -0.12);
    losetas(tp, M, 2, 2, 0.28, 0.3, 0.07, 0.02, M.era);
  }
  // Cañón 2A46M-5: bota de lona, funda térmica y evacuador.
  const c = sub(t, 0, 1.0, 0.4);
  bota(c, M, 0.3, 0.13, 0.5);
  canon(c, M, '2a46', 4.85, 0.085, [2.3, 2.85], {manguito: 0.5});
  // Techo: Sosna-U del tirador (derecha), cúpula del jefe con ametralladora y proyector, escotilla del cargador.
  visor(t, M, 0.48, 0.5, 0.36, 0.5, 0.42, 0.6, 2);
  escotilla(t, M, -0.45, -0.05, 0.62, 0.36, 3);
  ametralladora(t, M, -0.45, -0.15, 0.78, 0.1);
  poner(t, cilY(0.11, 0.12, 14), M.liso, -0.85, 0.2, 0.86);
  caja(t, M.faro, 0.16, 0.02, 0.16, -0.85, 0.26, 0.78);
  escotilla(t, M, 0.45, -0.4, 0.62, 0.28, 0);
  // Tucha: cuatro tubos a cada lado del frente; cajón trasero y esnórquel.
  for (const s of [-1, 1]) lanzahumos(t, M, s * 0.82, 0.62, 0.58, 4, s * -0.15, s * -0.75, 0.45);
  cajaP(t, M.pintura, 1.5, 0.35, 0.38, 0, -1.12, 0.16, 0, 0.15);
  poner(t, cilX(0.11, 1.6, 12), M.liso, 0, -1.25, 0.6);
  antena(t, M, -0.7, -0.75, 0.62, 2.0);
  for (const s of [-1, 1]) marca(t, pais, numero('t72', pais), s, s * 1.135, -0.3, 0.33, 0.2);
  return normalizar(g, {torre: true});
};

// ── 3. T-90M ─────────────────────────────────────────────────────────────────────

/**
 * T-90M «Proryv-3» (Uralvagonzavod, 2020). 9,63 m con cañón, casco 6,95 m, 3,78 m de ancho, ~2,2 m al techo de la
 * torre. Torre soldada con la gran cuña de Relikt delante y en las mejillas, ajetreo de munición en jaula de
 * rejilla, Sosna-U, panorámico PK-5 del jefe, estación de armas con Kord, Tucha de seis tubos por lado, faldones con
 * Relikt delante, rejilla antirrocket en los costados del motor. Ruedas de 750 mm como el T-72.
 */
const t90m = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.4, ancho: 0.58, ruedas: Array.from({length: 6}, (_, i) => [-2.05 + i * 0.81, 0.46, 0.375] as [number, number, number]),
    motriz: [-3.05, 0.72, 0.31], tensora: [2.98, 0.6, 0.28], rodillos: [[-1.6, 0.98, 0.075], [-0.05, 1.0, 0.075], [1.5, 0.98, 0.075]],
    estilo: 'radios', paso: 0.155});
  cascoSovietico(g, M, 't90', -3.48, 3.47, 1.4);
  const gl = glacis(g, 3.42, 0.95, 1.95, 1.4);
  // Relikt del glacis en chevron: dos placas que se encuentran en el eje.
  for (const s of [-1, 1]) {
    const p = sub(gl.s, s * 0.52, 0, 0, 0, 0, s * 0.12);
    cajaP(p, M.era, 1.0, gl.largo * 0.92, 0.15, 0, 0, 0, 0, 0.05);
  }
  faldones(g, M, {x: 1.74, y0: -3.25, y1: 3.15, z0: 0.6, z1: 1.12, n: 8, pesados: 4, grueso: 0.16, pesado: M.era, ligero: M.sombra, fino: 0.03});
  for (const s of [-1, 1]) caja(g, M.rejilla, 0.04, 1.6, 0.42, s * 1.8, -2.55, 1.15);
  // Torre soldada y cuña de Relikt.
  const t = sub(g, 0, 0.3, 1.4);
  const base = sim([[0, 1.2], [0.55, 1.2], [1.12, 0.92], [1.2, 0.3], [1.2, -0.9], [1.05, -1.22], [0, -1.26]]);
  poner(t, loft('t90-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.86, 0.9, -0.1)], [-0.02, 0.1, 0.64]), M.pintura);
  cunas(t, M.era, 't90-relikt', [[0.32, 1.0], [1.22, 0.15], [1.32, 0.42], [0.32, 2.0]], [[0.32, 1.0], [1.15, 0.15], [1.2, 0.32], [0.32, 1.3]],
    [0.04, 0.3, 0.66]);
  // Ajetreo de munición en jaula de rejilla.
  cajaP(t, M.pintura, 1.95, 0.95, 0.5, 0, -1.65, 0.1, 0, 0.1);
  for (const s of [-1, 1]) caja(t, M.rejilla, 0.03, 1.05, 0.56, s * 1.03, -1.65, 0.07);
  caja(t, M.rejilla, 2.08, 0.03, 0.56, 0, -2.17, 0.07);
  // Cañón 2A46M-4.
  const c = sub(t, 0, 1.05, 0.38);
  bota(c, M, 0.28, 0.13, 0.55);
  canon(c, M, '2a46m4', 4.95, 0.085, [2.35, 2.9], {manguito: 0.55});
  // Techo: Sosna-U, PK-5, estación con Kord, escotillas.
  visor(t, M, 0.5, 0.55, 0.4, 0.55, 0.55, 0.64, 2);
  panoramico(t, M, 0.55, -0.25, 0.64, 0.5, 0.17);
  escotilla(t, M, -0.48, -0.25, 0.64, 0.34, 2);
  rws(t, M, -0.48, -0.45, 0.72, 0.85);
  for (const s of [-1, 1]) lanzahumos(t, M, s * 0.95, 0.35, 0.62, 6, s * -0.1, s * -0.9, 0.4);
  antena(t, M, -0.8, -1.0, 0.64, 2.0);
  for (const s of [-1, 1]) marca(t, pais, numero('t90', pais), s, s * 1.21, -0.45, 0.25, 0.2);
  return normalizar(g, {torre: true});
};

// ── 4. T-14 Armata ───────────────────────────────────────────────────────────────

/**
 * T-14 Armata (Uralvagonzavod). 10,8 m con cañón, casco ~8,7 m, 3,5 m de ancho, 3,3 m de alto (cifras de
 * desfile; producción en serie incierta). Casco alto con Malachit en el glacis, siete ruedas de rodaje, faldones
 * enteros con módulos reactivos, torre no tripulada facetada con radares AESA en las esquinas, lanzadores Afganit
 * alrededor de la base, cañón 2A82-1M sin evacuador (no hay dotación en la torre) y estación de armas remota.
 */
const t14 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.4, ancho: 0.6, ruedas: Array.from({length: 7}, (_, i) => [-2.65 + i * 0.86, 0.45, 0.36] as [number, number, number]),
    motriz: [-3.75, 0.78, 0.33], tensora: [3.68, 0.64, 0.3], rodillos: [[-2.3, 1.02, 0.08], [-0.5, 1.04, 0.08], [1.3, 1.04, 0.08], [2.9, 1.0, 0.08]],
    paso: 0.165});
  poner(g, perfil('t14-inf', [[-4.25, 0.7], [-4.1, 0.5], [3.55, 0.5], [4.3, 1.1], [4.3, 1.2], [-4.25, 1.2]], 2.2, 0.04, 1.3), M.pintura);
  poner(g, perfil('t14-sup', [[-4.3, 1.14], [4.08, 1.14], [4.35, 1.24], [2.75, 1.7], [-4.0, 1.72], [-4.3, 1.52]], 3.0, 0.05, 1.3), M.pintura);
  const gl = glacis(g, 4.3, 1.25, 2.75, 1.7);
  cajaP(gl.s, M.era, 2.9, gl.largo * 0.9, 0.16, 0, -0.02, 0, 0, 0.05);
  faldones(g, M, {x: 1.62, y0: -4.2, y1: 4.0, z0: 0.6, z1: 1.68, n: 9, pesados: 4, grueso: 0.2, pesado: M.era, fino: 0.07});
  for (const s of [-1, 1]) caja(g, M.rejilla, 0.03, 1.4, 0.7, s * 1.71, -3.3, 0.85);
  guardabarros(g, M, 1.4, 4.2, 1.3, 0.62, 0.4, 0.4);
  escotilla(g, M, 0, 2.3, 1.7, 0.32, 3);
  escotilla(g, M, 0.75, 2.0, 1.7, 0.3, 0);
  escotilla(g, M, -0.75, 2.0, 1.7, 0.3, 0);
  rejillasMotor(g, M, -4.0, -2.0, 1.72, 2.8, 2);
  faros(g, M, 1.2, 4.12, 1.25);
  pilotos(g, M, 1.4, -4.33, 1.35);
  // Torre no tripulada, facetada.
  const t = sub(g, 0, 0.1, 1.72);
  const r0 = sim([[0, 1.25], [0.55, 1.25], [1.18, 0.75], [1.25, -1.1], [1.12, -1.9], [0, -1.98]]);
  const r1 = sim([[0, 1.62], [0.6, 1.62], [1.36, 0.85], [1.4, -1.1], [1.25, -2.05], [0, -2.12]]);
  const r2 = sim([[0, 0.95], [0.5, 0.95], [1.12, 0.5], [1.2, -1.05], [1.06, -1.85], [0, -1.92]]);
  poner(t, loft('t14-torre', [r0, r1, r2], [0, 0.32, 0.86]), M.pintura);
  // Radares AESA en las cuatro esquinas, Afganit en la base.
  for (const s of [-1, 1]) {
    const pf = sub(t, s * 1.16, 0.95, 0.6, 0, 0, s * -0.85);
    cajaP(pf, M.pavon, 0.42, 0.06, 0.24, 0, 0, 0, 0, 0.2);
    const pt = sub(t, s * 1.25, -1.5, 0.6, 0, 0, s * -Math.PI / 2);
    cajaP(pt, M.pavon, 0.42, 0.06, 0.24, 0, 0, 0, 0, 0.2);
    const tubos: number[][] = [];
    for (let k = 0; k < 5; k++) tubos.push([s * 1.38, 0.45 - k * 0.3, 0.18, s * -Math.PI / 2, 0.3]);
    repetir(t, memo('afganit', () => mergeGeometries([new THREE.CylinderGeometry(0.075, 0.075, 0.42, 12).translate(0, 0.21, 0),
      new THREE.CylinderGeometry(0.09, 0.09, 0.05, 12).translate(0, 0.4, 0)])), M.pavon, tubos);
    cajaP(t, M.liso, 0.18, 1.5, 0.22, s * 1.4, -0.15, 0.05, 0, 0.15);
    marca(t, pais, numero('t14', pais), s, s * 1.405, -1.0, 0.45, 0.2);
  }
  // Cañón 2A82-1M y manto pequeño.
  const c = sub(t, 0, 1.15, 0.4);
  cajaP(c, M.pintura, 0.5, 0.6, 0.42, 0, 0.3, -0.21, 0, 0.1);
  canon(c, M, '2a82', 5.25, 0.09, null, {manguito: 0.65});
  // Techo: visor del tirador, panorámico del jefe, estación remota de 7,62 mm.
  visor(t, M, 0.45, 0.45, 0.32, 0.6, 0.3, 0.86, 2);
  panoramico(t, M, 0.55, -0.6, 0.86, 0.48, 0.16);
  rws(t, M, -0.35, -0.9, 0.86, 0.75);
  antena(t, M, -0.9, -1.6, 0.86, 2.0);
  return normalizar(g, {torre: true});
};

// ── 5. Type 99A ──────────────────────────────────────────────────────────────────

/**
 * Type 99A / ZTZ-99A (Norinco). ~11 m con cañón, casco ~7,6 m, 3,5 m de ancho, ~2,4 m de alto (cifras públicas
 * aproximadas). Torre soldada en punta de flecha con losetas FY en las cuñas, ajetreo largo, dispositivo láser de
 * defensa activa en el techo, panorámico del jefe, ametralladora de 12,7 mm, lanzagranadas en los costados
 * traseros, glacis y faldones con reactivas. Seis ruedas de rodaje grandes (linaje T-72) y pintura digital.
 */
const type99a = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.45, ancho: 0.6, ruedas: Array.from({length: 6}, (_, i) => [-2.35 + i * 0.92, 0.47, 0.38] as [number, number, number]),
    motriz: [-3.35, 0.75, 0.32], tensora: [3.28, 0.62, 0.29], rodillos: [[-1.9, 1.02, 0.075], [-0.1, 1.04, 0.075], [1.7, 1.02, 0.075]],
    estilo: 'radios', paso: 0.16});
  poner(g, perfil('t99-inf', [[-3.75, 0.64], [-3.6, 0.5], [3.2, 0.5], [3.78, 0.95], [3.78, 1.05], [-3.75, 1.05]], 2.25, 0.03, 1.2), M.pintura);
  poner(g, perfil('t99-sup', [[-3.8, 1.0], [3.75, 0.98], [3.82, 1.03], [2.1, 1.45], [-3.6, 1.46], [-3.8, 1.3]], 3.3, 0.04, 1.2), M.pintura);
  const gl = glacis(g, 3.75, 1.05, 2.1, 1.45);
  const lg = sub(gl.s, 0, 0, 0.0);
  losetas(lg, M, 6, 4, 0.36, gl.largo / 4 - 0.03, 0.1, 0.025, M.era);
  faldones(g, M, {x: 1.68, y0: -3.6, y1: 3.55, z0: 0.62, z1: 1.32, n: 7, pesados: 3, grueso: 0.15, pesado: M.era, fino: 0.05});
  guardabarros(g, M, 1.45, 3.62, 1.12, 0.62, 0.42, 0.4);
  escotilla(g, M, 0, 2.4, 1.4, 0.3, 3);
  rejillasMotor(g, M, -3.5, -1.6, 1.46, 3.0, 2);
  faros(g, M, 1.2, 3.62, 1.12);
  pilotos(g, M, 1.4, -3.82, 1.25);
  for (const s of [-1, 1]) cable(g, M, s * 1.55, -1.0, 1.6, 1.47);
  // Torre en punta de flecha.
  const t = sub(g, 0, 0.25, 1.46);
  const base = sim([[0, 1.15], [0.45, 1.15], [1.45, 0.62], [1.52, -1.2], [1.4, -2.3], [0, -2.4]]);
  poner(t, loft('t99-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.94, 0.96, -0.6)], [-0.02, 0.1, 0.78]), M.pintura);
  cunas(t, M.era, 't99-cuna', [[0.42, 1.05], [1.5, 0.5], [1.55, 0.78], [0.42, 2.42]], [[0.42, 1.05], [1.42, 0.5], [1.45, 0.62], [0.42, 1.55]],
    [0.05, 0.36, 0.8]);
  // Cajones del ajetreo y lanzagranadas en los costados traseros (cinco por lado).
  for (const s of [-1, 1]) {
    cajaP(t, M.pintura, 0.24, 1.3, 0.45, s * 1.56, -1.5, 0.2, 0, 0.12);
    lanzahumos(t, M, s * 1.62, -0.55, 0.52, 5, s * -0.2, s * -0.7, 0.55);
    marca(t, pais, numero('t99', pais), s, s * 1.685, -1.5, 0.43, 0.2);
  }
  cesta(t, M, 2.4, 0.45, 0.3, 0, -2.6, 0.3, 21);
  // Cañón de 125 mm con funda y evacuador.
  const c = sub(t, 0, 1.2, 0.42);
  cajaP(c, M.pintura, 0.7, 0.55, 0.52, 0, 0.25, -0.26, 0, 0.1);
  canon(c, M, 'zpt98', 5.45, 0.085, [2.45, 3.0], {manguito: 0.6});
  // Techo: visor del tirador, panorámico del jefe, defensa láser, ametralladora de 12,7 mm.
  visor(t, M, 0.5, 0.55, 0.38, 0.78, 0.55, 0.78, 2);
  panoramico(t, M, 0.6, -0.35, 0.78, 0.5, 0.17);
  escotilla(t, M, 0.6, -0.95, 0.8, 0.3, 0);
  escotilla(t, M, -0.62, -0.75, 0.8, 0.3, 2);
  const laser = sub(t, -0.65, -0.05, 0.8);
  cajaP(laser, M.pintura, 0.45, 0.4, 0.3, 0, 0, 0, 0, 0.15);
  poner(laser, memo('domoLaser', () => new THREE.SphereGeometry(0.16, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2)), M.vidrio, 0, 0, 0.3);
  ametralladora(t, M, -0.62, -0.85, 0.88, 0);
  antena(t, M, 1.1, -2.1, 0.78, 2.0);
  antena(t, M, -1.1, -2.1, 0.78, 2.0);
  return normalizar(g, {torre: true});
};

// ── Carros occidentales ──────────────────────────────────────────────────────────

/**
 * Casco «occidental» (Leopard 2 y descendientes): inferior en cuña entre orugas, superior sobre ellas con glacis
 * largo de poca pendiente, cubierta plana, rejillas de motor, faros, pilotos, ganchos y cables. `zs` = fondo de
 * las barcazas sobre la oruga; `cub` = cubierta; `yg` = donde el glacis encuentra la cubierta.
 */
const cascoOccidental = (g: THREE.Object3D, M: Mats, clave: string, o: {yr: number; yf: number; zs: number; cub: number; yg: number;
  ancho: number; anchoInf?: number; nariz?: number; motor?: [number, number]; conductor?: number}) => {
  const {yr, yf, zs, cub, yg} = o;
  const nariz = o.nariz ?? zs + 0.12;
  poner(g, perfil(`${clave}-inf`, [[yr + 0.07, 0.66], [yr + 0.22, 0.52], [yf - 0.9, 0.52], [yf, zs - 0.05], [yf, zs + 0.08], [yr + 0.07, zs + 0.08]],
    o.anchoInf ?? 2.2, 0.04, 1.3), M.pintura);
  poner(g, perfil(`${clave}-sup`, [[yr, zs], [yf - 0.42, zs], [yf + 0.03, zs + 0.08], [yf, nariz], [yg, cub], [yr + 0.3, cub], [yr, cub - 0.12]],
    o.ancho, 0.05, 1.3), M.pintura);
  poner(g, perfil(`${clave}-minas`, [[yr + 0.9, 0.48], [yf - 1.1, 0.48], [yf - 0.9, 0.56], [yr + 0.75, 0.56]], 1.9, 0.02, 1.0), M.sombra);
  const [m0, m1] = o.motor ?? [yr + 0.25, yr + 2.2];
  rejillasMotor(g, M, m0, m1, cub, o.ancho - 0.5, 2);
  escotilla(g, M, o.conductor ?? 0.6, yg - 0.05, cub - 0.06, 0.3, 3);
  faros(g, M, o.ancho / 2 - 0.25, yf - 0.05, zs + 0.13);
  pilotos(g, M, o.ancho / 2 - 0.2, yr - 0.02, cub - 0.25);
  for (const s of [-1, 1]) {
    poner(g, memo('gancho', () => new THREE.TorusGeometry(0.08, 0.03, 6, 10).rotateX(Math.PI / 2)), M.acero, s * 0.7, yr - 0.06, zs - 0.15);
    cable(g, M, s * (o.ancho / 2 - 0.12), yr + 2.4, yg - 0.6, cub + 0.03);
  }
  guardabarros(g, M, o.ancho / 2 - 0.3, yf - 0.1, zs + 0.15, 0.62, 0.45, 0.35);
};

// ── 6. K2 Black Panther ──────────────────────────────────────────────────────────

/**
 * K2 Black Panther (Hyundai Rotem). 10,8 m con cañón, casco 7,5 m, 3,6 m de ancho, 2,4 m de alto. Seis ruedas de
 * rodaje con suspensión hidroneumática, torre con frente en cuña de módulos, ajetreo largo con el cargador
 * automático, radar milimétrico y detectores láser en las esquinas del techo, panorámico KCPS del jefe, visor KGPS
 * del tirador, cañón CN08 L/55 y lanzagranadas en los costados.
 */
const k2 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.45, ancho: 0.6, ruedas: Array.from({length: 6}, (_, i) => [-2.25 + i * 0.88, 0.45, 0.36] as [number, number, number]),
    motriz: [-3.2, 0.74, 0.32], tensora: [3.08, 0.62, 0.29], rodillos: [[-1.8, 0.97, 0.085], [0, 0.99, 0.085], [1.8, 0.97, 0.085]], paso: 0.16});
  cascoOccidental(g, M, 'k2', {yr: -3.75, yf: 3.75, zs: 1.1, cub: 1.52, yg: 2.45, ancho: 3.35, conductor: -0.55});
  faldones(g, M, {x: 1.68, y0: -3.6, y1: 3.65, z0: 0.6, z1: 1.5, n: 7, pesados: 3, grueso: 0.12, fino: 0.06});
  const t = sub(g, 0, 0.35, 1.52);
  const base = sim([[0, 1.25], [0.5, 1.25], [1.52, 1.08], [1.64, 0.6], [1.64, -1.5], [1.5, -2.7], [0, -2.8]]);
  poner(t, loft('k2-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.95, 0.97, -0.8)], [-0.02, 0.1, 0.78]), M.pintura);
  cunas(t, M.pintura, 'k2-cuna', [[0.45, 1.18], [1.64, 1.0], [1.64, 1.22], [0.45, 2.15]], [[0.45, 1.18], [1.58, 1.0], [1.58, 1.08], [0.45, 1.42]],
    [0.05, 0.38, 0.78]);
  // Radar milimétrico y detectores láser en las esquinas delanteras; lanzagranadas en los costados.
  for (const s of [-1, 1]) {
    const r = sub(t, s * 1.35, 0.95, 0.78, 0, 0, s * -0.5);
    cajaP(r, M.pintura, 0.3, 0.2, 0.2, 0, 0, 0, 0, 0.2);
    caja(r, M.pavon, 0.24, 0.02, 0.14, 0, 0.1, 0.03);
    lanzahumos(t, M, s * 1.7, -0.2, 0.5, 4, s * -0.2, s * -0.8, 0.5, 2);
    cajaP(t, M.pintura, 0.2, 1.3, 0.45, s * 1.72, -1.8, 0.2, 0, 0.12);
    marca(t, pais, numero('k2', pais), s, s * 1.825, -1.8, 0.42, 0.2);
  }
  cesta(t, M, 2.6, 0.5, 0.32, 0, -3.05, 0.25, 31);
  const c = sub(t, 0, 1.25, 0.42);
  cajaP(c, M.pintura, 0.88, 0.62, 0.56, 0, 0.32, -0.28, 0, 0.08);
  canon(c, M, 'cn08', 5.45, 0.09, [2.35, 2.9], {manguito: 0.7});
  visor(t, M, 0.5, 0.55, 0.36, 0.85, 0.65, 0.78, 2);
  panoramico(t, M, 0.55, -0.25, 0.78, 0.5, 0.17);
  escotilla(t, M, 0.6, -0.85, 0.8, 0.32, 0);
  escotilla(t, M, -0.65, -0.65, 0.8, 0.3, 2);
  ametralladora(t, M, -0.65, -0.75, 0.88, 0);
  antena(t, M, 1.1, -2.4, 0.78, 2.0);
  antena(t, M, -1.1, -2.4, 0.78, 2.0);
  return normalizar(g, {torre: true});
};

// ── 7. Merkava Mk IV ─────────────────────────────────────────────────────────────

/**
 * Merkava Mk IV (MANTAK/IMI). 9,04 m con cañón, casco 7,6 m, 3,72 m de ancho, 2,66 m de alto. Motor delante:
 * rueda motriz DELANTE, glacis larguísimo hasta la torre retrasada, puerta trasera. Torre muy baja en punta de
 * flecha, ajetreo largo con la cortina de cadenas con bolas, sistema Trophy (radares y lanzadores a los costados),
 * cañón MG253 con funda, visores del jefe y del tirador, ametralladora y mortero de 60 mm en el techo.
 */
const merkava4 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.45, ancho: 0.64, ruedas: Array.from({length: 6}, (_, i) => [-2.45 + i * 0.9, 0.47, 0.38] as [number, number, number]),
    motriz: [3.3, 0.78, 0.34], tensora: [-3.35, 0.66, 0.31], rodillos: [[-1.9, 1.03, 0.085], [0.1, 1.05, 0.085], [2.0, 1.03, 0.085]], paso: 0.17});
  poner(g, perfil('mk4-inf', [[-3.75, 0.66], [-3.6, 0.5], [3.15, 0.5], [3.92, 1.04], [3.92, 1.15], [-3.75, 1.15]], 2.25, 0.04, 1.3), M.pintura);
  poner(g, perfil('mk4-sup', [[-3.82, 1.12], [3.55, 1.12], [3.95, 1.05], [3.95, 1.18], [0.85, 1.8], [-3.6, 1.84], [-3.82, 1.72]], 3.3, 0.05, 1.3), M.pintura);
  poner(g, perfil('mk4-minas', [[-2.9, 0.48], [2.8, 0.48], [3.0, 0.56], [-3.05, 0.56]], 1.9, 0.02, 1.0), M.sombra);
  // Glacis con módulos de blindaje y rejillas de admisión del motor delante (motor delantero).
  rejillasMotor(g, M, 1.4, 2.9, 1.5, 1.6, 1);
  faldones(g, M, {x: 1.68, y0: -3.75, y1: 3.75, z0: 0.62, z1: 1.55, n: 6, pesados: 6, grueso: 0.14});
  for (const s of [-1, 1]) cajaP(g, M.lona, 0.5, 0.9, 0.42, s * 1.3, -3.25, 1.84, 0, 0.3);
  // Puerta trasera y escalones; faros delante.
  caja(g, M.liso, 0.9, 0.05, 0.9, 0, -3.84, 0.75);
  faros(g, M, 1.4, 3.92, 1.2);
  pilotos(g, M, 1.5, -3.86, 1.55);
  escotilla(g, M, -0.5, 1.2, 1.66, 0.3, 3);
  // Torre baja en punta de flecha; la boca del cañón sale de la punta.
  const t = sub(g, 0, -0.55, 1.84);
  const r0 = sim([[0, 2.15], [0.22, 2.15], [1.08, 0.85], [1.55, -0.3], [1.6, -1.6], [1.45, -2.3], [0, -2.35]]);
  const r1 = sim([[0, 2.45], [0.24, 2.45], [1.18, 0.95], [1.65, -0.3], [1.7, -1.65], [1.55, -2.42], [0, -2.48]]);
  const r2 = sim([[0, 1.75], [0.2, 1.75], [1.02, 0.7], [1.5, -0.3], [1.56, -1.55], [1.4, -2.28], [0, -2.32]]);
  poner(t, loft('mk4-torre', [r0, r1, r2], [0.12, 0.38, 0.78]), M.pintura);
  // Cortina de cadenas con bolas bajo el ajetreo.
  const bolas: number[][] = [];
  for (let i = 0; i <= 22; i++) {
    const a = (i / 22) * Math.PI;
    const x = Math.cos(a) * 1.55;
    const y = -1.95 - Math.sin(a) * 0.48;
    for (let k = 0; k < 3; k++) bolas.push([x, y, 0.32 - k * 0.1]);
  }
  repetir(t, memo('bola', () => new THREE.SphereGeometry(0.045, 6, 4)), M.pavon, bolas);
  // Trophy: radares en los costados delanteros y lanzadores a los costados traseros.
  for (const s of [-1, 1]) {
    const rad = sub(t, s * 1.32, 0.35, 0.42, 0, 0, s * -0.45);
    cajaP(rad, M.pintura, 0.22, 0.5, 0.36, 0, 0, 0, 0, 0.12);
    caja(rad, M.pavon, 0.02, 0.4, 0.26, s * 0.11, 0, 0.05);
    const lz = sub(t, s * 1.7, -0.9, 0.45);
    cajaP(lz, M.pintura, 0.32, 0.55, 0.3, 0, 0, 0, 0, 0.15);
    poner(lz, memo('domoTrophy', () => new THREE.SphereGeometry(0.15, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2)), M.liso, 0, 0, 0.3);
    lanzahumos(t, M, s * 1.55, -0.35, 0.62, 3, s * -0.4, s * -0.9, 0.6);
    marca(t, pais, numero('mk4', pais), s, s * 1.6, -1.45, 0.5, 0.2);
  }
  // Cañón MG253 y manto pequeño en la punta.
  const c = sub(t, 0, 1.75, 0.42);
  cajaP(c, M.pintura, 0.42, 0.55, 0.36, 0, 0.1, -0.18, 0, 0.12);
  canon(c, M, 'mg253', 4.35, 0.09, [2.0, 2.5], {manguito: 0.5});
  // Techo: visor del tirador, panorámico del jefe, escotillas, ametralladora y mortero.
  visor(t, M, 0.42, 0.5, 0.32, 0.55, 0.65, 0.76, 2);
  panoramico(t, M, 0.65, -0.35, 0.76, 0.48, 0.16);
  escotilla(t, M, 0.65, -0.95, 0.78, 0.32, 0);
  escotilla(t, M, -0.65, -0.85, 0.78, 0.3, 0);
  ametralladora(t, M, -0.65, -0.95, 0.86, 0.15);
  const mort = sub(t, -0.95, -0.2, 0.78, 0.5);
  poner(mort, cilY(0.05, 0.75, 10), M.pavon, 0, 0.3, 0.05);
  antena(t, M, 1.2, -1.9, 0.78, 2.0);
  antena(t, M, -1.2, -1.9, 0.78, 2.0);
  return normalizar(g, {torre: true});
};

// ── 8. Leclerc ───────────────────────────────────────────────────────────────────

/**
 * Leclerc (Nexter/KNDS France). 9,87 m con cañón, casco 6,88 m, 3,60 m de ancho (3,71 con faldones), 2,53 m de
 * alto. Seis ruedas de rodaje, torre compacta con dos bloques frontales a los lados del cañón (frente casi
 * vertical), cargador automático en el ajetreo, visor HL-60 del tirador en caseta a la izquierda, panorámico
 * HL-70 del jefe, lanzadores Galix en bloques de nueve a los costados traseros y bidones de combustible atrás.
 */
const leclerc = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.43, ancho: 0.635, ruedas: Array.from({length: 6}, (_, i) => [-2.0 + i * 0.8, 0.42, 0.33] as [number, number, number]),
    motriz: [-2.95, 0.72, 0.31], tensora: [2.85, 0.6, 0.28], rodillos: [[-1.6, 0.94, 0.08], [0, 0.96, 0.08], [1.6, 0.94, 0.08]], paso: 0.16});
  cascoOccidental(g, M, 'leclerc', {yr: -3.44, yf: 3.44, zs: 1.08, cub: 1.48, yg: 2.25, ancho: 3.4, conductor: -0.55});
  faldones(g, M, {x: 1.7, y0: -3.35, y1: 3.4, z0: 0.58, z1: 1.45, n: 6, pesados: 2, grueso: 0.13, fino: 0.06});
  for (const s of [-1, 1]) bidon(g, M, s * 0.6, -3.72, 1.2);
  const t = sub(g, 0, 0.3, 1.48);
  const base = sim([[0, 1.3], [0.45, 1.3], [1.5, 1.25], [1.62, 1.05], [1.62, -1.2], [1.5, -2.55], [0, -2.62]]);
  poner(t, loft('leclerc-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.96, 0.98, -0.6)], [-0.02, 0.1, 0.8]), M.pintura);
  // Bloques frontales casi verticales (con un ligero bisel arriba).
  cunas(t, M.pintura, 'leclerc-bloque', [[0.45, 1.2], [1.6, 1.2], [1.6, 1.85], [0.45, 1.85]], [[0.45, 1.2], [1.56, 1.2], [1.56, 1.6], [0.45, 1.68]],
    [0.05, 0.6, 0.8]);
  // Caseta del HL-60 a la izquierda del manto y panorámico HL-70 del jefe.
  cajaP(t, M.pintura, 0.5, 0.75, 0.5, -0.82, 1.15, 0.8, 0, 0.1);
  caja(t, M.vidrio, 0.3, 0.03, 0.2, -0.82, 1.53, 1.05);
  poner(t, cilZ(0.2, 0.18, 0.35, 16), M.pintura, 0.7, 0.2, 0.8);
  poner(t, memo('domoHL70', () => acabar(new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2))), M.pintura,
    0.7, 0.2, 1.15);
  caja(t, M.vidrio, 0.2, 0.03, 0.12, 0.7, 0.4, 1.12);
  escotilla(t, M, 0.6, -0.5, 0.8, 0.32, 0);
  escotilla(t, M, -0.62, -0.4, 0.8, 0.3, 2);
  ametralladora(t, M, -0.62, -0.5, 0.88, 0);
  // Galix: bloques de 3 × 3 tubos a cada lado, al final de la torre.
  for (const s of [-1, 1]) {
    for (let f = 0; f < 3; f++) lanzahumos(t, M, s * 1.66, -1.05 - f * 0.12, 0.35 + f * 0.12, 3, s * -1.2, s * -1.5, 0.35);
    marca(t, pais, numero('leclerc', pais), s, s * 1.625, -1.9, 0.45, 0.2);
  }
  cajaP(t, M.pintura, 2.4, 0.35, 0.45, 0, -2.75, 0.2, 0, 0.12);
  const c = sub(t, 0, 1.3, 0.42);
  cajaP(c, M.pintura, 0.86, 0.6, 0.55, 0, 0.3, -0.28, 0, 0.08);
  canon(c, M, 'cn120', 5.15, 0.09, null, {manguito: 0.7});
  antena(t, M, 1.2, -2.2, 0.8, 2.0);
  antena(t, M, -1.2, -2.2, 0.8, 2.0);
  return normalizar(g, {torre: true});
};

// ── 9. Challenger 3 ──────────────────────────────────────────────────────────────

/**
 * Challenger 3 (RBSL). ~11,5 m con cañón, casco ~8,3 m, 3,5 m de ancho (4,2 m con blindaje añadido), ~2,5 m de
 * alto (cifras del Challenger 2 base; las del 3 aún no son públicas del todo). Seis ruedas, faldones Dorchester,
 * torre baja de costados planos y frente muy inclinado con los nuevos módulos, Trophy, visores Orion (jefe) y
 * Ares (tirador), cañón de ánima lisa L55A1 con funda y evacuador, cestas a los costados del ajetreo.
 */
const challenger3 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.42, ancho: 0.635, ruedas: Array.from({length: 6}, (_, i) => [-2.5 + i * 0.98, 0.46, 0.37] as [number, number, number]),
    motriz: [-3.6, 0.78, 0.33], tensora: [3.5, 0.64, 0.3], rodillos: [[-2.0, 1.0, 0.085], [-0.4, 1.02, 0.085], [1.2, 1.02, 0.085], [2.7, 1.0, 0.085]],
    paso: 0.17});
  cascoOccidental(g, M, 'cr3', {yr: -4.1, yf: 4.1, zs: 1.1, cub: 1.52, yg: 2.75, ancho: 3.3, nariz: 1.28, conductor: 0});
  faldones(g, M, {x: 1.66, y0: -4.0, y1: 4.05, z0: 0.6, z1: 1.5, n: 8, pesados: 4, grueso: 0.16, fino: 0.06});
  const t = sub(g, 0, 0.1, 1.52);
  const r0 = sim([[0, 1.0], [0.35, 1.0], [1.42, 0.8], [1.64, 0.25], [1.64, -1.55], [1.52, -2.3], [0, -2.35]]);
  const r1 = sim([[0, 0.25], [0.32, 0.25], [1.25, 0.12], [1.52, -0.05], [1.55, -1.5], [1.45, -2.22], [0, -2.27]]);
  poner(t, loft('cr3-torre', [encoger(r0, 0.96, 0.97), r0, r1], [-0.02, 0.12, 0.76]), M.pintura);
  // Módulos frontales nuevos (losas inclinadas a los lados del manto) y en los costados.
  for (const s of [-1, 1]) {
    const m = sub(t, s * 0.95, 0.75, 0.36, -0.95, 0, s * 0.12);
    cajaP(m, M.pintura, 0.95, 0.75, 0.12, 0, 0, 0, 0, 0.1);
    cajaP(t, M.pintura, 0.16, 1.4, 0.55, s * 1.7, -0.25, 0.12, 0, 0.1);
    // Trophy: radar en la esquina delantera, lanzador detrás.
    const rad = sub(t, s * 1.5, 0.45, 0.62, 0, 0, s * -0.5);
    cajaP(rad, M.pintura, 0.2, 0.42, 0.3, 0, 0, 0, 0, 0.12);
    const lz = sub(t, s * 1.62, -1.2, 0.6);
    cajaP(lz, M.pintura, 0.3, 0.5, 0.26, 0, 0, 0, 0, 0.15);
    poner(lz, memo('domoTrophy', () => new THREE.SphereGeometry(0.15, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2)), M.liso, 0, 0, 0.26);
    lanzahumos(t, M, s * 1.58, 0.15, 0.6, 5, s * -0.15, s * -0.8, 0.5);
    cesta(t, M, 0.45, 1.0, 0.3, s * 1.82, -1.85, 0.2, 41 + s);
    marca(t, pais, numero('cr3', pais), s, s * 1.785, -0.25, 0.4, 0.2);
  }
  cesta(t, M, 2.6, 0.45, 0.32, 0, -2.6, 0.25, 43);
  const c = sub(t, 0, 0.45, 0.4);
  cajaP(c, M.pintura, 0.55, 0.55, 0.5, 0, 0.22, -0.25, 0, 0.1);
  canon(c, M, 'l55a1', 5.95, 0.09, [2.6, 3.15], {manguito: 0.6});
  // Orion del jefe (alto, a la derecha) y Ares del tirador (delante).
  panoramico(t, M, 0.7, -0.45, 0.76, 0.55, 0.18);
  visor(t, M, 0.45, 0.45, 0.32, 0.75, 0.15, 0.7, 2);
  escotilla(t, M, 0.62, -1.05, 0.76, 0.32, 0);
  escotilla(t, M, -0.62, -0.75, 0.76, 0.3, 2);
  rws(t, M, -0.62, -1.25, 0.76, 0.8);
  antena(t, M, 1.2, -2.0, 0.76, 2.0);
  return normalizar(g, {torre: true});
};

// ── 10. Type 10 ──────────────────────────────────────────────────────────────────

/**
 * Type 10 / 10式戦車 (Mitsubishi). 9,42 m con cañón, 3,24 m de ancho, 2,3 m de alto; casco ~7,1 m (aprox.).
 * Cinco ruedas de rodaje, torre modular con frente en cuña de cajas, costados con módulos, ajetreo largo, visor
 * panorámico del jefe, visor del tirador, ametralladora de 12,7 mm, lanzagranadas a los costados y cañón de 120 mm
 * L/44 con funda. Pintura de bandas verde y pardo de la JGSDF.
 */
const type10 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.32, ancho: 0.6, ruedas: Array.from({length: 5}, (_, i) => [-2.15 + i * 1.03, 0.44, 0.35] as [number, number, number]),
    motriz: [-3.1, 0.74, 0.32], tensora: [3.0, 0.62, 0.29], rodillos: [[-1.6, 0.96, 0.08], [0.0, 0.98, 0.08], [1.6, 0.96, 0.08]], paso: 0.16});
  cascoOccidental(g, M, 'type10', {yr: -3.55, yf: 3.55, zs: 1.08, cub: 1.46, yg: 2.35, ancho: 3.05, conductor: 0.55});
  faldones(g, M, {x: 1.53, y0: -3.45, y1: 3.45, z0: 0.6, z1: 1.44, n: 6, pesados: 2, grueso: 0.12, fino: 0.06});
  const t = sub(g, 0, 0.3, 1.46);
  const base = sim([[0, 1.15], [0.42, 1.15], [1.38, 0.95], [1.48, 0.6], [1.48, -1.4], [1.35, -2.5], [0, -2.55]]);
  poner(t, loft('type10-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.95, 0.97, -0.7)], [-0.02, 0.1, 0.74]), M.pintura);
  // Cuñas de cajas: dos escalones (módulos) en lugar de una losa continua.
  cunas(t, M.pintura, 'type10-cuna', [[0.42, 1.1], [1.48, 0.85], [1.48, 1.2], [0.42, 1.95]], [[0.42, 1.1], [1.44, 0.85], [1.44, 1.0], [0.42, 1.45]],
    [0.05, 0.42, 0.74]);
  for (const s of [-1, 1]) {
    cajaP(t, M.pintura, 0.22, 1.6, 0.5, s * 1.58, -1.3, 0.15, 0, 0.1);
    lanzahumos(t, M, s * 1.55, 0.5, 0.55, 4, s * -0.1, s * -0.6, 0.5);
    marca(t, pais, numero('type10', pais), s, s * 1.695, -1.3, 0.4, 0.2);
  }
  cesta(t, M, 2.3, 0.45, 0.3, 0, -2.75, 0.22, 51);
  const c = sub(t, 0, 1.15, 0.4);
  cajaP(c, M.pintura, 0.8, 0.58, 0.5, 0, 0.3, -0.25, 0, 0.08);
  canon(c, M, 'type10', 4.85, 0.09, [2.15, 2.65], {manguito: 0.68});
  visor(t, M, 0.46, 0.5, 0.34, 0.8, 0.55, 0.74, 2);
  panoramico(t, M, 0.45, -0.35, 0.74, 0.5, 0.16);
  escotilla(t, M, 0.55, -0.95, 0.76, 0.3, 0);
  escotilla(t, M, -0.6, -0.7, 0.76, 0.3, 2);
  ametralladora(t, M, -0.6, -0.8, 0.84, 0);
  antena(t, M, 1.05, -2.2, 0.74, 2.0);
  return normalizar(g, {torre: true});
};

// ── 11. Altay ────────────────────────────────────────────────────────────────────

/**
 * Altay (BMC/Otokar, Turquía). ~10,3 m con cañón, casco 7,3 m, 3,9 m de ancho, 2,6 m de alto. Siete ruedas de
 * rodaje, torre de caras planas con frente en cuña poco pronunciada y módulos laterales, ajetreo con cesta,
 * estación de armas SARP, panorámico del jefe y cañón de 120 mm L/55 con funda y evacuador.
 */
const altay = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.5, ancho: 0.63, ruedas: Array.from({length: 7}, (_, i) => [-2.4 + i * 0.78, 0.44, 0.34] as [number, number, number]),
    motriz: [-3.3, 0.74, 0.32], tensora: [3.15, 0.62, 0.29], rodillos: [[-2.0, 0.97, 0.085], [-0.5, 0.99, 0.085], [1.0, 0.99, 0.085], [2.4, 0.97, 0.085]],
    paso: 0.165});
  cascoOccidental(g, M, 'altay', {yr: -3.65, yf: 3.65, zs: 1.1, cub: 1.55, yg: 2.4, ancho: 3.5, conductor: 0});
  faldones(g, M, {x: 1.82, y0: -3.55, y1: 3.6, z0: 0.6, z1: 1.52, n: 7, pesados: 3, grueso: 0.14, fino: 0.06});
  const t = sub(g, 0, 0.3, 1.55);
  const base = sim([[0, 1.25], [0.45, 1.25], [1.55, 1.1], [1.68, 0.8], [1.68, -1.5], [1.55, -2.6], [0, -2.65]]);
  poner(t, loft('altay-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.95, 0.97, -0.7)], [-0.02, 0.1, 0.8]), M.pintura);
  cunas(t, M.pintura, 'altay-cuna', [[0.45, 1.2], [1.68, 1.05], [1.68, 1.45], [0.45, 1.95]], [[0.45, 1.2], [1.62, 1.05], [1.62, 1.25], [0.45, 1.5]],
    [0.05, 0.5, 0.8]);
  for (const s of [-1, 1]) {
    cajaP(t, M.pintura, 0.18, 1.9, 0.62, s * 1.76, -0.6, 0.1, 0, 0.08);
    lanzahumos(t, M, s * 1.85, 0.6, 0.45, 4, s * -0.15, s * -0.7, 0.5, 2);
    marca(t, pais, numero('altay', pais), s, s * 1.855, -0.9, 0.42, 0.2);
  }
  cesta(t, M, 2.7, 0.5, 0.32, 0, -2.95, 0.25, 61);
  const c = sub(t, 0, 1.25, 0.42);
  cajaP(c, M.pintura, 0.86, 0.6, 0.56, 0, 0.3, -0.28, 0, 0.08);
  canon(c, M, 'altay', 5.25, 0.09, [2.3, 2.85], {manguito: 0.7});
  visor(t, M, 0.5, 0.55, 0.36, 0.85, 0.6, 0.8, 2);
  panoramico(t, M, 0.6, -0.3, 0.8, 0.5, 0.17);
  escotilla(t, M, 0.6, -0.95, 0.82, 0.32, 0);
  escotilla(t, M, -0.65, -0.7, 0.82, 0.3, 2);
  rws(t, M, -0.65, -1.25, 0.82, 0.85);
  antena(t, M, 1.15, -2.3, 0.8, 2.0);
  return normalizar(g, {torre: true});
};

// ── 12. Arjun Mk1A ───────────────────────────────────────────────────────────────

/**
 * Arjun Mk1A (DRDO/HVF Avadi). 10,64 m con cañón, casco ~7,7 m, 3,86 m de ancho, 2,32 m al techo de la torre.
 * Siete ruedas de rodaje, torre de losas verticales (estilo Leopard 2A4) con blindaje Kanchan y reactivas en el
 * frente, glacis con reactivas, panorámico del jefe, visor del tirador, estación de armas y cañón estriado de
 * 120 mm con funda y evacuador. Camuflaje de desierto indio.
 */
const arjun = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.5, ancho: 0.62, ruedas: Array.from({length: 7}, (_, i) => [-2.45 + i * 0.8, 0.44, 0.35] as [number, number, number]),
    motriz: [-3.4, 0.74, 0.32], tensora: [3.2, 0.62, 0.29], rodillos: [[-2.0, 0.97, 0.085], [-0.5, 0.99, 0.085], [1.0, 0.99, 0.085], [2.4, 0.97, 0.085]],
    paso: 0.165});
  cascoOccidental(g, M, 'arjun', {yr: -3.85, yf: 3.85, zs: 1.1, cub: 1.5, yg: 2.55, ancho: 3.5, conductor: 0.6});
  const gl = glacis(g, 3.85, 1.22, 2.55, 1.5);
  losetas(sub(gl.s, 0, 0, 0.0), M, 7, 3, 0.4, gl.largo / 3 - 0.03, 0.09, 0.025, M.era);
  faldones(g, M, {x: 1.82, y0: -3.75, y1: 3.75, z0: 0.6, z1: 1.48, n: 7, pesados: 2, grueso: 0.13, fino: 0.06});
  const t = sub(g, 0, 0.45, 1.5);
  const base = sim([[0, 1.55], [0.5, 1.55], [1.55, 1.5], [1.66, 1.2], [1.66, -1.3], [1.55, -2.5], [0, -2.55]]);
  poner(t, loft('arjun-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.96, 0.98, -0.5)], [-0.02, 0.1, 0.82]), M.pintura);
  // Reactivas en el frente de la torre, a los lados del manto.
  for (const s of [-1, 1]) {
    const f = sub(t, s * 1.05, 1.58, 0.42, Math.PI / 2);
    losetas(f, M, 3, 2, 0.32, 0.3, 0.08, 0.02, M.era);
    lanzahumos(t, M, s * 1.72, -0.4, 0.5, 4, s * -0.2, s * -0.8, 0.5, 2);
    cajaP(t, M.pintura, 0.2, 1.3, 0.5, s * 1.75, -1.6, 0.18, 0, 0.1);
    marca(t, pais, numero('arjun', pais), s, s * 1.855, -1.6, 0.44, 0.2);
  }
  cesta(t, M, 2.6, 0.5, 0.32, 0, -2.85, 0.25, 71);
  const c = sub(t, 0, 1.45, 0.42);
  cajaP(c, M.pintura, 0.95, 0.55, 0.6, 0, 0.3, -0.3, 0, 0.08);
  canon(c, M, 'arjun', 5.0, 0.092, [2.2, 2.75], {manguito: 0.65});
  visor(t, M, 0.5, 0.55, 0.36, 0.85, 0.85, 0.82, 2);
  panoramico(t, M, 0.6, -0.1, 0.82, 0.5, 0.17);
  escotilla(t, M, 0.6, -0.75, 0.84, 0.32, 0);
  escotilla(t, M, -0.65, -0.55, 0.84, 0.3, 2);
  rws(t, M, -0.65, -1.1, 0.84, 0.85);
  antena(t, M, 1.15, -2.2, 0.82, 2.0);
  return normalizar(g, {torre: true});
};

// ── 13. Chonma-216 (silueta genérica) ────────────────────────────────────────────

/**
 * Chonma-216 / «Chonma-20» (Corea del Norte, desfile de 2020): silueta genérica a partir de fotos de desfile; no hay
 * cifras fiables (~10 × 3,5 × 2,4 m, estimado). Casco largo de siete ruedas con reactivas en glacis y faldones,
 * torre angulosa con frente de losetas, sensores de protección activa en las esquinas, lanzador doble de misiles
 * Bulsae al costado, estación de armas de 14,5 mm, lanzagranadas y cañón de 125 mm con funda y evacuador.
 */
const chonma = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.4, ancho: 0.58, ruedas: Array.from({length: 7}, (_, i) => [-2.5 + i * 0.8, 0.45, 0.34] as [number, number, number]),
    motriz: [-3.45, 0.72, 0.31], tensora: [3.3, 0.6, 0.28], rodillos: [[-1.9, 0.97, 0.075], [0.1, 0.99, 0.075], [2.0, 0.97, 0.075]],
    estilo: 'radios', paso: 0.155});
  cascoOccidental(g, M, 'chonma', {yr: -3.85, yf: 3.85, zs: 1.08, cub: 1.48, yg: 2.3, ancho: 3.3, conductor: 0});
  const gl = glacis(g, 3.85, 1.2, 2.3, 1.48);
  losetas(sub(gl.s, 0, 0, 0), M, 6, 4, 0.42, gl.largo / 4 - 0.03, 0.1, 0.025, M.era);
  faldones(g, M, {x: 1.66, y0: -3.75, y1: 3.75, z0: 0.6, z1: 1.45, n: 8, pesados: 5, grueso: 0.15, pesado: M.era, fino: 0.05});
  const t = sub(g, 0, 0.3, 1.48);
  const r0 = sim([[0, 1.35], [0.5, 1.35], [1.3, 0.85], [1.4, -1.0], [1.28, -2.1], [0, -2.15]]);
  const r1 = sim([[0, 1.75], [0.55, 1.75], [1.45, 0.95], [1.52, -1.0], [1.4, -2.25], [0, -2.3]]);
  const r2 = sim([[0, 1.0], [0.45, 1.0], [1.2, 0.6], [1.32, -1.0], [1.2, -2.0], [0, -2.05]]);
  poner(t, loft('chonma-torre', [r0, r1, r2], [0, 0.3, 0.8]), M.pintura);
  for (const s of [-1, 1]) {
    const f = sub(t, s * 0.95, 1.55, 0.35, Math.PI / 2 - 0.35, 0, s * -0.45);
    losetas(f, M, 3, 2, 0.3, 0.28, 0.08, 0.02, M.era);
    const sen = sub(t, s * 1.32, 0.7, 0.72, 0, 0, s * -0.7);
    cajaP(sen, M.pavon, 0.32, 0.08, 0.26, 0, 0, 0, 0, 0.2);
    lanzahumos(t, M, s * 1.45, -0.2, 0.55, 4, s * -0.2, s * -0.75, 0.5);
    marca(t, pais, numero('chonma', pais), s, s * 1.53, -1.2, 0.35, 0.2);
  }
  // Lanzador doble de misiles en el costado derecho.
  const lm = sub(t, 1.62, -0.6, 0.45, 0.05);
  for (const dx of [-0.1, 0.1]) poner(lm, cilY(0.09, 1.3, 12), M.liso, dx, 0, 0.1);
  cajaP(lm, M.pavon, 0.4, 0.2, 0.15, 0, -0.1, -0.12, 0, 0.2);
  const c = sub(t, 0, 1.3, 0.42);
  cajaP(c, M.pintura, 0.6, 0.6, 0.45, 0, 0.3, -0.22, 0, 0.1);
  canon(c, M, 'chonma', 5.0, 0.085, [2.3, 2.85], {manguito: 0.65});
  visor(t, M, 0.45, 0.5, 0.34, 0.7, 0.45, 0.8, 2);
  panoramico(t, M, 0.55, -0.45, 0.8, 0.5, 0.16);
  rws(t, M, -0.55, -0.7, 0.8, 0.95);
  antena(t, M, -1.0, -1.7, 0.8, 2.0);
  return normalizar(g, {torre: true});
};

// ── 14. Zulfiqar-3 ───────────────────────────────────────────────────────────────

/**
 * Zulfiqar-3 (Irán, Grupo Industrial Shahid Kolah-Dooz). Cifras no publicadas: ~9,6 m con cañón, ~3,6 m de ancho,
 * ~2,5 m de alto (estimado). Tren de seis ruedas con rodillos (herencia M48/M60), torre soldada de caras planas
 * con frente inclinado (aire de Abrams), cesta trasera, cúpula con ametralladora y cañón de 125 mm con funda y
 * evacuador. Pintura arena con manchas.
 */
const zulfiqar = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.42, ancho: 0.6, ruedas: Array.from({length: 6}, (_, i) => [-2.3 + i * 0.9, 0.46, 0.36] as [number, number, number]),
    motriz: [-3.25, 0.76, 0.32], tensora: [3.15, 0.66, 0.3], rodillos: [[-2.0, 1.02, 0.09], [-0.6, 1.04, 0.09], [0.8, 1.04, 0.09], [2.2, 1.02, 0.09]],
    paso: 0.165});
  cascoOccidental(g, M, 'zulfiqar', {yr: -3.6, yf: 3.6, zs: 1.1, cub: 1.5, yg: 2.25, ancho: 3.3, conductor: 0});
  faldones(g, M, {x: 1.66, y0: -3.5, y1: 3.5, z0: 0.68, z1: 1.45, n: 6, pesados: 2, grueso: 0.1, fino: 0.05});
  const t = sub(g, 0, 0.3, 1.5);
  const r0 = sim([[0, 1.25], [0.4, 1.25], [1.25, 0.9], [1.55, 0.2], [1.55, -1.3], [1.4, -2.2], [0, -2.25]]);
  const r1 = sim([[0, 0.6], [0.38, 0.6], [1.15, 0.45], [1.45, 0.05], [1.48, -1.25], [1.33, -2.12], [0, -2.17]]);
  poner(t, loft('zulf-torre', [encoger(r0, 0.96, 0.97), r0, r1], [-0.02, 0.12, 0.72]), M.pintura);
  for (const s of [-1, 1]) {
    lanzahumos(t, M, s * 1.5, 0.45, 0.5, 4, s * -0.2, s * -0.8, 0.5);
    cajaP(t, M.pintura, 0.2, 1.0, 0.42, s * 1.6, -1.3, 0.15, 0, 0.12);
    marca(t, pais, numero('zulf', pais), s, s * 1.705, -1.3, 0.38, 0.2);
  }
  cesta(t, M, 2.5, 0.5, 0.3, 0, -2.5, 0.22, 81);
  const c = sub(t, 0, 0.95, 0.4);
  cajaP(c, M.pintura, 0.6, 0.6, 0.5, 0, 0.25, -0.25, 0, 0.1);
  canon(c, M, 'zulf', 4.8, 0.085, [2.2, 2.75], {manguito: 0.6});
  visor(t, M, 0.45, 0.5, 0.32, 0.75, 0.15, 0.72, 2);
  escotilla(t, M, 0.6, -0.7, 0.72, 0.34, 3);
  ametralladora(t, M, 0.6, -0.8, 0.8, 0);
  escotilla(t, M, -0.6, -0.6, 0.72, 0.3, 0);
  antena(t, M, -1.1, -1.8, 0.72, 2.0);
  return normalizar(g, {torre: true});
};

// ── 15. M2A3 Bradley ─────────────────────────────────────────────────────────────

/**
 * M2A3/A4 Bradley (BAE Systems). 6,55 m, 3,61 m de ancho con losetas, 2,98 m de alto (a la caja del TOW). Rueda
 * motriz DELANTE (motor delante a la derecha), seis ruedas de rodaje, casco de caja con glacis inclinado y rampa
 * trasera, losetas reactivas BRAT en los costados, torre biplaza con cañón M242 de 25 mm, lanzador doble de TOW
 * plegado a la izquierda, visor independiente del jefe (CIV) y lanzagranadas en el frente de la torre.
 */
const bradley = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.32, ancho: 0.53, ruedas: Array.from({length: 6}, (_, i) => [-2.2 + i * 0.84, 0.4, 0.305] as [number, number, number]),
    motriz: [2.82, 0.74, 0.28], tensora: [-2.95, 0.64, 0.27], rodillos: [[-1.6, 0.92, 0.07], [0.0, 0.94, 0.07], [1.6, 0.92, 0.07]], paso: 0.15});
  poner(g, perfil('m2-inf', [[-3.2, 0.62], [-3.05, 0.48], [2.6, 0.48], [3.27, 1.0], [3.27, 1.1], [-3.2, 1.1]], 2.1, 0.04, 1.2), M.pintura);
  poner(g, perfil('m2-sup', [[-3.28, 1.02], [2.95, 1.02], [3.28, 1.12], [3.28, 1.3], [1.85, 1.98], [-3.12, 1.98], [-3.28, 1.86]], 3.0, 0.05, 1.2),
    M.pintura);
  // Costados: faldón y dos hileras de losetas BRAT; rampa trasera; rejilla del motor delante a la derecha.
  for (const s of [-1, 1]) {
    cajaP(g, M.pintura, 0.06, 6.1, 0.55, s * 1.53, -0.1, 0.6, 1.2, 0.08);
    const lado = sub(g, s * 1.56, -0.3, 1.45, 0, s * Math.PI / 2, 0);
    losetas(lado, M, 2, 9, 0.38, 0.6, 0.1, 0.03, M.era);
  }
  cajaP(g, M.pintura, 1.8, 0.1, 1.2, 0, -3.3, 0.6, 1.2, 0.08);
  caja(g, M.rejilla, 0.8, 0.9, 0.02, 0.85, 1.6, 1.98);
  escotilla(g, M, -0.75, 1.75, 1.98, 0.28, 3);
  escotilla(g, M, 0, -2.4, 1.98, 0.42, 0);
  faros(g, M, 1.2, 3.25, 1.2);
  pilotos(g, M, 1.3, -3.3, 1.75);
  guardabarros(g, M, 1.32, 3.2, 1.1, 0.55, 0.4, 0.4);
  // Torre biplaza, algo a la derecha del eje.
  const t = sub(g, 0.15, -0.3, 1.98);
  const base = sim([[0, 1.0], [0.5, 1.0], [0.95, 0.65], [1.0, -0.8], [0.85, -1.15], [0, -1.2]]);
  poner(t, loft('m2-torre', [encoger(base, 0.97, 0.97), base, encoger(base, 0.86, 0.85, -0.1)], [-0.02, 0.1, 0.6]), M.pintura);
  // Lanzador de TOW plegado a la izquierda (caja con las dos bocas) y su brazo.
  const tow = sub(t, -1.22, -0.25, 0.18);
  cajaP(tow, M.pintura, 0.42, 1.35, 0.42, 0, 0, 0, 0, 0.1);
  for (const dz of [0.11, 0.31]) caja(tow, M.negro, 0.32, 0.02, 0.16, 0, 0.68, dz - 0.08);
  caja(tow, M.pavon, 0.15, 0.4, 0.15, 0.25, -0.2, 0.15);
  // Cañón de 25 mm con su manto y el freno de boca; ametralladora coaxial.
  const c = sub(t, 0, 0.95, 0.3);
  cajaP(c, M.pintura, 0.5, 0.35, 0.36, 0, 0.1, -0.18, 0, 0.12);
  poner(c, tuboY('m242', [[0, 0.06], [0.6, 0.06], [0.62, 0.035], [2.35, 0.03], [2.36, 0.045], [2.55, 0.045], [2.56, 0.02]], 10), M.pavon);
  poner(c, cilY(0.018, 0.7, 6), M.pavon, 0.18, 0.4, 0);
  // Techo: ISU del tirador, CIV del jefe, escotillas; lanzagranadas en las esquinas delanteras.
  visor(t, M, 0.38, 0.42, 0.3, -0.45, 0.45, 0.6, 1);
  panoramico(t, M, 0.55, -0.55, 0.6, 0.45, 0.15);
  escotilla(t, M, -0.4, -0.45, 0.6, 0.28, 0);
  for (const s of [-1, 1]) lanzahumos(t, M, s * 0.8, 0.85, 0.35, 4, s * -0.05, s * -0.6, 0.45);
  antena(t, M, -0.7, -1.0, 0.6, 2.0);
  antena(g, M, 1.3, -2.9, 1.98, 1.8);
  for (const s of [-1, 1]) marca(g, pais, numero('m2', pais), s, s * 1.565, -2.65, 1.42, 0.18);
  return normalizar(g, {torre: true});
};

// ── 16. BMP-3 ────────────────────────────────────────────────────────────────────

/**
 * BMP-3 (Kurganmashzavod). 7,14 m, 3,15 m de ancho, 2,30 m de alto. Casco bajo y anfibio con el largo glacis y su
 * tabla rompeolas, dos ametralladoras de proa en las esquinas, seis ruedas de rodaje, puertas traseras, torre baja
 * con el cañón-lanzador 2A70 de 100 mm y el cañón 2A72 de 30 mm coaxial a la derecha, lanzagranadas Tucha.
 */
const bmp3 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.28, ancho: 0.38, ruedas: Array.from({length: 6}, (_, i) => [-2.2 + i * 0.86, 0.42, 0.32] as [number, number, number]),
    motriz: [-3.05, 0.78, 0.27], tensora: [2.95, 0.7, 0.26], rodillos: [[-1.6, 0.95, 0.07], [0.0, 0.97, 0.07], [1.6, 0.95, 0.07]],
    estilo: 'radios', paso: 0.14});
  poner(g, perfil('bmp3-inf', [[-3.5, 0.68], [-3.3, 0.48], [2.6, 0.48], [3.57, 1.02], [3.57, 1.1], [-3.5, 1.1]], 2.2, 0.04, 1.2), M.pintura);
  poner(g, perfil('bmp3-sup', [[-3.55, 1.05], [3.45, 1.05], [3.6, 1.1], [1.25, 1.66], [-3.4, 1.7], [-3.55, 1.5]], 3.1, 0.05, 1.2), M.pintura);
  // Tabla rompeolas plegada sobre el glacis; ametralladoras de proa en las esquinas.
  const gl = glacis(g, 3.55, 1.1, 1.25, 1.66);
  cajaP(gl.s, M.pintura, 2.7, 0.9, 0.06, 0, 0.35, 0.02, 0, 0.2);
  for (const s of [-1, 1]) {
    poner(g, memo('rotula', () => acabar(new THREE.SphereGeometry(0.14, 12, 8))), M.pintura, s * 1.2, 2.65, 1.32);
    poner(g, cilY(0.02, 0.5, 6), M.pavon, s * 1.2, 2.95, 1.32);
    cajaP(g, M.sombra, 0.04, 6.4, 0.42, s * 1.55, -0.1, 0.65, 1.2, 0.2);
  }
  // Puertas traseras y escotillas del techo; rejillas.
  for (const s of [-1, 1]) caja(g, M.liso, 0.7, 0.05, 0.7, s * 0.45, -3.57, 0.8);
  for (const s of [-1, 1]) caja(g, M.liso, 0.6, 1.0, 0.03, s * 0.5, -2.7, 1.7);
  rejillasMotor(g, M, -1.9, -1.3, 1.7, 2.6, 1);
  escotilla(g, M, 0, 1.6, 1.62, 0.28, 3);
  faros(g, M, 1.0, 3.4, 1.15);
  pilotos(g, M, 1.4, -3.56, 1.45);
  // Torre baja.
  const t = sub(g, 0, -0.1, 1.68);
  const base = sim([[0, 0.95], [0.5, 0.95], [1.0, 0.55], [1.05, -0.6], [0.88, -0.95], [0, -1.0]]);
  poner(t, loft('bmp3-torre', [encoger(base, 0.97, 0.97), base, encoger(base, 0.82, 0.82, -0.1)], [-0.02, 0.08, 0.52]), M.pintura);
  const c = sub(t, 0, 0.85, 0.28);
  cajaP(c, M.pintura, 0.7, 0.4, 0.36, 0.05, 0.1, -0.18, 0, 0.12);
  poner(c, tuboY('2a70', [[0, 0.1], [0.3, 0.1], [0.32, 0.075], [1.1, 0.075], [1.12, 0.1], [1.5, 0.1], [1.52, 0.072], [3.0, 0.068], [3.02, 0.08],
    [3.12, 0.08], [3.13, 0.05]], 14), M.liso);
  poner(c, tuboY('2a72', [[0, 0.05], [0.4, 0.05], [0.42, 0.028], [2.75, 0.026], [2.76, 0.035], [2.9, 0.035], [2.91, 0.015]], 10), M.pavon, 0.24, 0, 0.0);
  visor(t, M, 0.36, 0.4, 0.3, -0.5, 0.35, 0.52, 1);
  panoramico(t, M, 0.5, -0.35, 0.52, 0.42, 0.14);
  for (const s of [-1, 1]) lanzahumos(t, M, s * 0.85, 0.45, 0.32, 3, s * -0.2, s * -0.7, 0.45);
  antena(t, M, -0.6, -0.7, 0.52, 2.0);
  for (const s of [-1, 1]) marca(g, pais, numero('bmp3', pais), s, s * 1.575, -1.4, 1.35, 0.2);
  return normalizar(g, {torre: true});
};

// ── 17. Boxer 8×8 ────────────────────────────────────────────────────────────────

/**
 * Boxer (ARTEC: KNDS + Rheinmetall), versión de transporte con estación FLW 200. 7,93 m, 2,99 m de ancho, 2,37 m
 * al techo del módulo. Ocho ruedas de ~1,25 m (14.00 R20), módulo de conducción con nariz en cuña y módulo de
 * misión intercambiable detrás, costados con ligera caída, rampa trasera, escotilla y periscopios del conductor
 * delante a la derecha, lanzagranadas y estación de armas remota.
 */
const boxer = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const R = 0.63;
  for (const y of [2.55, 1.2, -1.05, -2.45]) for (const s of [-1, 1]) ruedaReal(g, M, R, 0.37, s * 1.28, y, R);
  poner(g, perfil('boxer-inf', [[-3.6, 0.7], [-3.3, 0.5], [3.0, 0.5], [3.85, 1.05], [3.85, 1.34], [-3.7, 1.34]], 1.95, 0.05, 1.3), M.pintura);
  poner(g, loft('boxer-sup', [
    sim([[0, 3.95], [1.38, 3.9], [1.48, 3.4], [1.48, -3.85], [1.4, -3.96], [0, -3.96]]),
    sim([[0, 3.92], [1.45, 3.85], [1.5, 3.4], [1.5, -3.85], [1.42, -3.96], [0, -3.96]]),
    sim([[0, 2.75], [1.25, 2.7], [1.32, 2.4], [1.32, -3.8], [1.25, -3.92], [0, -3.92]]),
  ], [1.3, 1.65, 2.37], 1.3), M.pintura);
  // Arcos de rueda y faldones entre ejes; rampa trasera; nariz.
  for (const s of [-1, 1]) {
    for (const y of [1.88, -1.75]) cajaP(g, M.sombra, 0.1, 0.55, 0.5, s * 1.4, y, 0.85, 1.3, 0.1);
    cajaP(g, M.pintura, 0.12, 0.7, 0.3, s * 1.4, 0.07, 1.0, 1.3, 0.1);
    lanzahumos(g, M, s * 1.25, 2.6, 2.2, 4, s * -0.2, s * -0.7, 0.4);
    marca(g, pais, numero('boxer', pais), s, s * 1.51, -0.8, 1.48, 0.22);
  }
  caja(g, M.liso, 1.6, 0.06, 1.3, 0, -3.97, 0.75);
  // Conductor delante a la derecha (escotilla con tres periscopios) y rejillas del motor a la izquierda.
  escotilla(g, M, 0.6, 2.55, 2.27, 0.3, 3);
  caja(g, M.rejilla, 0.9, 1.1, 0.02, -0.55, 2.0, 2.37);
  escotilla(g, M, -0.55, -2.0, 2.37, 0.34, 0);
  escotilla(g, M, 0.55, -2.0, 2.37, 0.34, 0);
  rws(g, M, 0, -0.5, 2.37, 1.1);
  faros(g, M, 1.15, 3.88, 1.42);
  pilotos(g, M, 1.25, -3.98, 1.9);
  antena(g, M, -1.2, -3.6, 2.37, 2.2);
  antena(g, M, 1.2, -3.6, 2.37, 2.2);
  return normalizar(g, {torre: false, ruedas: true});
};

// ── 18. K9 Thunder ───────────────────────────────────────────────────────────────

/**
 * K9 Thunder (Hanwha Aerospace). 12,0 m con cañón, casco 7,44 m, 3,40 m de ancho, 2,73 m de alto. Motor delante:
 * rueda motriz DELANTE, seis ruedas de rodaje, glacis con el soporte de viaje del tubo, torre grande de caja con
 * frente inclinado y puertas, cúpula del jefe con ametralladora de 12,7 mm y obús de 155 mm L/52 con evacuador y
 * freno de boca de doble deflector.
 */
const k9 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.4, ancho: 0.55, ruedas: Array.from({length: 6}, (_, i) => [-2.45 + i * 0.94, 0.42, 0.33] as [number, number, number]),
    motriz: [3.2, 0.74, 0.3], tensora: [-3.3, 0.64, 0.29], rodillos: [[-1.9, 0.95, 0.075], [0.0, 0.97, 0.075], [1.9, 0.95, 0.075]], paso: 0.155});
  poner(g, perfil('k9-inf', [[-3.65, 0.66], [-3.5, 0.48], [3.0, 0.48], [3.72, 1.0], [3.72, 1.1], [-3.65, 1.1]], 2.25, 0.04, 1.2), M.pintura);
  poner(g, perfil('k9-sup', [[-3.72, 1.04], [3.45, 1.04], [3.74, 1.12], [3.74, 1.25], [2.2, 1.58], [-3.6, 1.6], [-3.72, 1.5]], 3.2, 0.05, 1.2), M.pintura);
  faldones(g, M, {x: 1.62, y0: -3.6, y1: 3.6, z0: 0.62, z1: 1.38, n: 6, pesados: 0, fino: 0.05});
  rejillasMotor(g, M, 2.3, 3.2, 1.45, 1.8, 1);
  escotilla(g, M, -0.75, 2.6, 1.42, 0.28, 3);
  faros(g, M, 1.2, 3.7, 1.2);
  pilotos(g, M, 1.4, -3.73, 1.4);
  guardabarros(g, M, 1.4, 3.6, 1.15, 0.58, 0.4, 0.4);
  // Soporte de viaje del tubo (abatido sobre el glacis).
  for (const s of [-1, 1]) barra(g, M.liso, V(s * 0.35, 2.9, 1.3), V(s * 0.12, 3.25, 1.75), 0.045);
  cajaP(g, M.liso, 0.4, 0.15, 0.12, 0, 3.25, 1.72, 0, 0.2);
  // Torre de caja: frente inclinado, costados verticales, voladizo trasero sobre la popa.
  const t = sub(g, 0, -0.6, 1.6);
  const r0 = sim([[0, 1.9], [1.55, 1.9], [1.62, 1.6], [1.62, -2.95], [1.5, -3.1], [0, -3.1]]);
  const r1 = sim([[0, 1.25], [1.45, 1.25], [1.55, 1.0], [1.58, -2.9], [1.45, -3.05], [0, -3.05]]);
  poner(t, loft('k9-torre', [encoger(r0, 0.97, 0.98), r0, r1], [0.0, 0.15, 1.12]), M.pintura);
  for (const s of [-1, 1]) {
    caja(t, M.liso, 0.03, 0.85, 0.75, s * 1.62, -0.6, 0.2);
    cajaP(t, M.pintura, 0.25, 1.2, 0.35, s * 1.72, -2.0, 0.55, 0, 0.12);
    lanzahumos(t, M, s * 1.5, 1.3, 0.8, 4, s * -0.2, s * -0.7, 0.4);
    marca(t, pais, numero('k9', pais), s, s * 1.625, 0.4, 0.65, 0.24);
  }
  caja(t, M.liso, 0.7, 0.04, 0.6, 0.6, -3.1, 0.35);
  escotilla(t, M, 0.85, -0.9, 1.12, 0.36, 4);
  ametralladora(t, M, 0.85, -1.0, 1.26, 0);
  escotilla(t, M, -0.85, -1.2, 1.12, 0.3, 0);
  panoramico(t, M, -0.55, 0.6, 1.12, 0.4, 0.14);
  // Obús de 155 mm L/52: manto grande, tubo desnudo con evacuador y freno de boca.
  const c = sub(t, 0, 1.6, 0.55);
  cajaP(c, M.pintura, 0.85, 0.6, 0.7, 0, 0.15, -0.35, 0, 0.1);
  poner(c, cilY(0.11, 1.2, 12), M.liso, -0.32, -0.3, -0.2);
  poner(c, cilY(0.11, 1.2, 12), M.liso, 0.32, -0.3, -0.2);
  canon(c, M, 'k9', 7.3, 0.1, [3.4, 4.3], {freno: true, funda: false, sensor: false, manguito: 0.6});
  antena(t, M, -1.3, -2.6, 1.12, 2.0);
  return normalizar(g, {torre: true, artilleria: true});
};

// ── Catálogo ─────────────────────────────────────────────────────────────────────

// ── Carros que faltaban al arsenal por país (T-64BV, Challenger 2, Type 96A) ────────────────

/**
 * T-64BV (Járkov/Malyshev, Ucrania; el carro más numeroso de Ucrania). Casco 6,54 m, 9,23 m con cañón, 3,42 m de ancho,
 * 2,17 m al techo de la torre (ficha de Malyshev / Wikipedia). Lo que lo separa del T-72 a simple vista: seis ruedas de
 * rodaje PEQUEÑAS (Ø 550 mm, de llanta de acero con amortiguación interior) y cuatro rodillos de retorno, torre más baja
 * y achatada cubierta entera de ladrillos Kontakt-1 (frente, mejillas y techo) y glacis también con Kontakt-1, cajón de
 * lanzagranadas 902A de cuatro tubos a cada lado, cúpula del jefe con la NSVT y faldones de goma. Fuentes visuales libres:
 * fotos de Wikimedia Commons (categoría «T-64BV», desfiles de Kiev 2016-2018). Pintura: verde ucraniano.
 */
const t64bv = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.38, ancho: 0.54, ruedas: Array.from({length: 6}, (_, i) => [-2.15 + i * 0.84, 0.36, 0.275] as [number, number, number]),
    motriz: [-3.0, 0.62, 0.3], tensora: [2.92, 0.56, 0.27], rodillos: [[-2.05, 0.9, 0.07], [-0.7, 0.92, 0.07], [0.65, 0.92, 0.07], [2.0, 0.9, 0.07]],
    paso: 0.14});
  cascoSovietico(g, M, 't64', -3.27, 3.27, 1.3);
  // Kontakt-1 en el glacis: tres filas de ladrillos en V.
  const gl = glacis(g, 3.22, 0.92, 1.8, 1.3);
  losetas(gl.s, M, 6, 3, 0.3, gl.largo / 3 - 0.03, 0.09, 0.025, M.era);
  faldones(g, M, {x: 1.66, y0: -3.1, y1: 3.0, z0: 0.6, z1: 1.04, n: 8, pesados: 0, grueso: 0.03, ligero: M.sombra, fino: 0.03});
  for (const s of [-1, 1]) bidon(g, M, s * 0.55, -3.5, 1.05);
  poner(g, memo('tronco', () => acabar(new THREE.CylinderGeometry(0.13, 0.13, 3.3, 10).rotateZ(Math.PI / 2))),
    mat('madera', () => new THREE.MeshStandardMaterial({color: '#6A5038', roughness: 0.95, vertexColors: true})), 0, -3.45, 1.45);
  // Torre: fundición baja y ancha.
  const t = sub(g, 0, 0.3, 1.3);
  const an = [ovalo(28, 1.08, 1.12, 1.14, 2.3), ovalo(28, 1.14, 1.18, 1.18, 2.3), ovalo(28, 1.06, 1.1, 1.12, 2.3), ovalo(28, 0.86, 0.9, 0.98, 2.2)];
  poner(t, loft('t64-torre', an, [-0.02, 0.08, 0.36, 0.56]), M.pintura);
  // Ladrillos Kontakt-1 en el frente (dos filas en arco), las mejillas y el techo.
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const a = 0.18 + k * 0.3;
      const b = sub(t, s * Math.sin(a) * 1.14, Math.cos(a) * 1.12, 0.18, -0.25, 0, s * -a);
      losetas(b, M, 1, 2, 0.3, 0.12, 0.2, 0.02, M.era);
    }
    const tp = sub(t, s * 0.5, 0.55, 0.57, -0.1);
    losetas(tp, M, 2, 2, 0.26, 0.28, 0.06, 0.02, M.era);
    lanzahumos(t, M, s * 0.98, 0.25, 0.42, 4, s * -0.1, s * -0.6, 0.45);
    marca(t, pais, numero('t64', pais), s, s * 1.15, -0.4, 0.28, 0.2);
  }
  // Cañón KBA-3 de 125 mm con funda térmica y evacuador; bota de lona en el manto.
  const c = sub(t, 0, 1.0, 0.36);
  bota(c, M, 0.3, 0.13, 0.45);
  canon(c, M, 'kba3', 4.6, 0.085, [2.2, 2.75], {manguito: 0.45});
  // Techo: visor del tirador 1G46 a la derecha, cúpula del jefe con NSVT a la izquierda, escotilla del tirador.
  visor(t, M, 0.42, 0.42, 0.3, 0.48, 0.42, 0.56, 2);
  escotilla(t, M, -0.48, -0.1, 0.56, 0.36, 4);
  ametralladora(t, M, -0.48, -0.2, 0.72, 0.15);
  escotilla(t, M, 0.45, -0.38, 0.56, 0.28, 0);
  poner(t, cilX(0.1, 1.5, 12), M.liso, 0, -1.15, 0.38);
  cajaP(t, M.pintura, 1.4, 0.3, 0.3, 0, -1.08, 0.08, 0, 0.15);
  antena(t, M, -0.65, -0.75, 0.56, 2.0);
  return normalizar(g, {torre: true});
};

/**
 * Challenger 2 (Vickers / BAE Systems, 1998-; en servicio británico hasta la llegada del Challenger 3 y donado a
 * Ucrania). Casco 8,33 m, 11,55 m con cañón, 3,52 m de ancho, 2,49 m de alto (MoD / Army Technology). Torre Chobham /
 * Dorchester de caras planas muy inclinadas con el gran cajón del TOGS II sobre el manto, periscopio estabilizado del jefe
 * VS580 adelantado a la izquierda, visor del tirador a la derecha, cañón estriado L30A1 de 120 mm con funda y evacuador
 * en mitad del tubo, cajones a los costados de la torre y cesta trasera; seis ruedas de rodaje con Hydrogas.
 * Fuentes visuales libres: Wikimedia Commons («Challenger 2», OGL del MoD británico). Pintura: verde OTAN.
 */
const challenger2 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.42, ancho: 0.635, ruedas: Array.from({length: 6}, (_, i) => [-2.45 + i * 0.97, 0.46, 0.37] as [number, number, number]),
    motriz: [-3.5, 0.78, 0.33], tensora: [3.42, 0.64, 0.3], rodillos: [[-1.95, 1.0, 0.085], [-0.35, 1.02, 0.085], [1.2, 1.02, 0.085], [2.65, 1.0, 0.085]],
    paso: 0.17});
  cascoOccidental(g, M, 'cr2', {yr: -4.15, yf: 4.15, zs: 1.1, cub: 1.5, yg: 2.7, ancho: 3.3, nariz: 1.26, conductor: 0});
  faldones(g, M, {x: 1.66, y0: -4.0, y1: 4.05, z0: 0.6, z1: 1.48, n: 8, pesados: 3, grueso: 0.14, fino: 0.05});
  const t = sub(g, 0, 0.0, 1.5);
  // Torre de caras planas: frente en cuña muy tendida, mejillas rectas y ajetreo largo.
  const r0 = sim([[0, 1.15], [0.4, 1.15], [1.3, 0.85], [1.62, 0.2], [1.62, -1.6], [1.5, -2.4], [0, -2.45]]);
  const r1 = sim([[0, 0.3], [0.35, 0.3], [1.2, 0.15], [1.48, -0.1], [1.5, -1.55], [1.4, -2.3], [0, -2.35]]);
  poner(t, loft('cr2-torre', [encoger(r0, 0.96, 0.97), r0, r1], [-0.02, 0.1, 0.72]), M.pintura);
  for (const s of [-1, 1]) {
    cajaP(t, M.pintura, 0.3, 1.2, 0.42, s * 1.72, -1.2, 0.12, 0, 0.12);
    lanzahumos(t, M, s * 1.45, 0.25, 0.55, 5, s * -0.1, s * -0.7, 0.5);
    marca(t, pais, numero('cr2', pais), s, s * 1.885, -1.2, 0.35, 0.2);
  }
  cesta(t, M, 2.4, 0.5, 0.32, 0, -2.7, 0.2, 51);
  // Cañón L30A1 (estriado) con la funda y el evacuador hacia la mitad; manto ancho.
  const c = sub(t, 0, 0.35, 0.38);
  cajaP(c, M.pintura, 0.75, 0.6, 0.5, 0, 0.25, -0.25, 0, 0.1);
  canon(c, M, 'l30a1', 6.25, 0.09, [2.4, 3.0], {manguito: 0.6});
  // TOGS II: cajón blindado sobre el manto, a la derecha, con su puerta frontal.
  const tg = sub(t, 0.55, 0.62, 0.42);
  cajaP(tg, M.pintura, 0.5, 0.75, 0.38, 0, 0, 0, 0, 0.1);
  caja(tg, M.sombra, 0.36, 0.03, 0.24, 0, 0.385, 0.18);
  // Periscopio VS580 del jefe (izquierda, adelantado) y visor del tirador (derecha).
  panoramico(t, M, -0.55, 0.05, 0.72, 0.55, 0.17);
  visor(t, M, 0.38, 0.4, 0.3, 0.75, -0.05, 0.68, 1);
  escotilla(t, M, -0.62, -0.75, 0.72, 0.34, 6);
  escotilla(t, M, 0.65, -0.9, 0.72, 0.3, 2);
  ametralladora(t, M, 0.65, -1.05, 0.82, 0);
  antena(t, M, 1.2, -2.0, 0.72, 2.0);
  antena(t, M, -1.2, -2.0, 0.72, 2.0);
  return normalizar(g, {torre: true});
};

/**
 * Type 96A / ZTZ-96A (Norinco; ≈ 2.500 en el EPL, el carro chino más numeroso). Casco ≈ 6,33 m, 9,33 m con cañón,
 * 3,37 m de ancho, 2,29 m de alto (Army Recognition / Wikipedia). Casco de la familia T-72/Type 85 con seis ruedas de
 * rodaje grandes y tres rodillos; torre soldada con la «punta de flecha» de bloques FY-4 en el frente, faldones con
 * paneles FY-4 delante, lanzagranadas en los costados, cesta trasera, visor del tirador y del jefe, ametralladora de
 * 12,7 mm, y el cañón ZPT-98 de 125 mm con funda. Fuentes visuales libres: Wikimedia Commons («Type 96A», Biatlón de
 * Tanques 2014-2018). Pintura: camuflaje digital del EPL.
 */
const type96a = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.38, ancho: 0.58, ruedas: Array.from({length: 6}, (_, i) => [-2.1 + i * 0.82, 0.46, 0.375] as [number, number, number]),
    motriz: [-3.05, 0.72, 0.31], tensora: [2.98, 0.6, 0.28], rodillos: [[-1.6, 0.98, 0.075], [-0.05, 1.0, 0.075], [1.5, 0.98, 0.075]],
    estilo: 'radios', paso: 0.155});
  cascoSovietico(g, M, 't96', -3.2, 3.15, 1.36);
  const gl = glacis(g, 3.1, 0.95, 1.65, 1.36);
  losetas(gl.s, M, 5, 3, 0.36, gl.largo / 3 - 0.03, 0.1, 0.025, M.era);
  faldones(g, M, {x: 1.68, y0: -3.1, y1: 3.1, z0: 0.62, z1: 1.12, n: 7, pesados: 3, grueso: 0.13, pesado: M.era, fino: 0.04});
  for (const s of [-1, 1]) bidon(g, M, s * 0.55, -3.45, 1.1);
  // Torre soldada de caras planas con ajetreo y la flecha de FY-4 delante.
  const t = sub(g, 0, 0.3, 1.36);
  const base = sim([[0, 1.05], [0.5, 1.05], [1.2, 0.6], [1.3, -0.9], [1.15, -1.7], [0, -1.8]]);
  poner(t, loft('t96-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.9, 0.93, -0.4)], [-0.02, 0.1, 0.62]), M.pintura);
  cunas(t, M.era, 't96-cuna', [[0.38, 1.0], [1.3, 0.48], [1.36, 0.72], [0.38, 2.05]], [[0.38, 1.0], [1.22, 0.48], [1.26, 0.6], [0.38, 1.4]],
    [0.04, 0.3, 0.64]);
  for (const s of [-1, 1]) {
    lanzahumos(t, M, s * 1.36, -0.45, 0.42, 4, s * -0.2, s * -0.7, 0.55);
    cajaP(t, M.pintura, 0.2, 0.9, 0.36, s * 1.36, -1.25, 0.14, 0, 0.12);
    marca(t, pais, numero('t96', pais), s, s * 1.465, -1.25, 0.33, 0.2);
  }
  cesta(t, M, 2.0, 0.42, 0.28, 0, -1.98, 0.25, 31);
  const c = sub(t, 0, 1.05, 0.36);
  cajaP(c, M.pintura, 0.62, 0.5, 0.46, 0, 0.22, -0.23, 0, 0.1);
  canon(c, M, 'zpt98-96', 4.95, 0.085, [2.3, 2.85], {manguito: 0.55});
  visor(t, M, 0.42, 0.45, 0.32, 0.6, 0.45, 0.62, 2);
  panoramico(t, M, 0.55, -0.35, 0.62, 0.42, 0.15);
  escotilla(t, M, 0.55, -0.85, 0.64, 0.28, 0);
  escotilla(t, M, -0.55, -0.55, 0.64, 0.3, 2);
  ametralladora(t, M, -0.55, -0.65, 0.72, 0);
  antena(t, M, 0.95, -1.6, 0.62, 2.0);
  antena(t, M, -0.95, -1.6, 0.62, 2.0);
  return normalizar(g, {torre: true});
};

// ── Carros que faltaban al arsenal por país, tanda 2 (K1A1, Leopard 1A5, Gepard, Leopard 2A4, M60T, T-90S) ───────

/** Tren y casco del Leopard 1 (compartidos por el Leopard 1A5 y el Gepard): siete ruedas, cuatro rodillos, faldón de goma. */
const casco1 = (g: THREE.Object3D, M: Mats, clave: string) => {
  tren(g, M, {x: 1.31, ancho: 0.55, ruedas: Array.from({length: 7}, (_, i) => [-2.55 + i * 0.8, 0.43, 0.345] as [number, number, number]),
    motriz: [-3.35, 0.7, 0.3], tensora: [3.2, 0.6, 0.28], rodillos: [[-2.0, 0.93, 0.07], [-0.65, 0.95, 0.07], [0.7, 0.95, 0.07], [2.05, 0.93, 0.07]],
    paso: 0.15});
  cascoOccidental(g, M, clave, {yr: -3.55, yf: 3.55, zs: 1.02, cub: 1.42, yg: 2.25, ancho: 3.25, nariz: 1.12, conductor: 0.75});
  faldones(g, M, {x: 1.6, y0: -3.3, y1: 3.4, z0: 0.62, z1: 1.02, n: 7, pesados: 0, grueso: 0.03, ligero: M.goma, fino: 0.03});
};

/**
 * Leopard 1A5 (KMW; el 1A5BR es el lote ex-Bundeswehr entregado a Brasil en 2009-2012, ≈ 220 unidades). 9,54 m con
 * cañón, casco 7,09 m, 3,37 m de ancho, 2,61 m de alto (ficha KMW / Wikipedia «Leopard 1»). Lo que lo distingue: casco
 * bajo y largo con siete ruedas pequeñas y cuatro rodillos, faldón de goma, torre de fundición del 1A1 envuelta en placas
 * espaciadas soldadas (frente en cuña, mejillas planas) y el visor EMES 18 a la derecha del techo, cañón L7A3 de 105 mm
 * con funda térmica y evacuador, cesta trasera y lanzagranadas de cuatro tubos a cada lado.
 * Fuentes visuales libres: Wikimedia Commons («Leopard 1A5BR», Exército Brasileiro). Pintura: verde oliva brasileño.
 */
const leopard1a5 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  casco1(g, M, 'leo1');
  const t = sub(g, 0, 0.2, 1.42);
  const base = sim([[0, 1.25], [0.45, 1.25], [1.35, 0.85], [1.55, 0.2], [1.55, -1.25], [1.35, -1.9], [0, -1.95]]);
  poner(t, loft('leo1-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.9, 0.92, -0.3)], [-0.02, 0.1, 0.8]), M.pintura);
  for (const s of [-1, 1]) {
    lanzahumos(t, M, s * 1.5, -0.6, 0.5, 4, s * -0.2, s * -0.8, 0.5);
    cajaP(t, M.pintura, 0.18, 0.8, 0.38, s * 1.55, -1.35, 0.15, 0, 0.12);
    marca(t, pais, numero('leo1', pais), s, s * 1.645, -1.35, 0.35, 0.2);
  }
  cesta(t, M, 2.3, 0.45, 0.3, 0, -2.2, 0.25, 15);
  const c = sub(t, 0, 1.25, 0.4);
  cajaP(c, M.pintura, 0.6, 0.35, 0.44, 0, 0.1, -0.22, 0, 0.1);
  canon(c, M, 'l7a3', 5.2, 0.075, [2.4, 2.85], {manguito: 0.45});
  // EMES 18 (caja del visor del tirador a la derecha), periscopio TRP del jefe a la izquierda, escotillas.
  visor(t, M, 0.55, 0.7, 0.35, 0.65, 0.45, 0.8, 2);
  panoramico(t, M, -0.6, -0.15, 0.8, 0.42, 0.15);
  escotilla(t, M, -0.6, -0.65, 0.8, 0.32, 6);
  escotilla(t, M, 0.6, -0.65, 0.8, 0.28, 0);
  ametralladora(t, M, 0.6, -0.8, 0.88, 0);
  antena(t, M, 0.95, -1.7, 0.8, 2.0);
  antena(t, M, -0.95, -1.7, 0.8, 2.0);
  return normalizar(g, {torre: true});
};

/**
 * Flakpanzer Gepard 1A2 (KMW; Brasil recibió 34 ex-alemanes en 2013; también Ucrania, Rumanía, Catar). Casco del Leopard 1
 * con la torre ancha y alta de dos cañones Oerlikon KDA de 35 mm por fuera de los costados, radar de vigilancia (antena
 * parabólica trasera abatible) y radar de seguimiento en el frente. 7,68 m con cañones, 3,71 m de ancho, 3,29 m con el
 * radar plegado (ficha KMW / Wikipedia «Flakpanzer Gepard»). Fuentes visuales libres: Wikimedia Commons («Gepard 1A2»).
 */
const gepard1a2 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  casco1(g, M, 'gep');
  const t = sub(g, 0, -0.1, 1.42);
  const base = sim([[0, 1.15], [0.9, 1.15], [1.25, 0.8], [1.25, -1.5], [1.05, -1.75], [0, -1.75]]);
  poner(t, loft('gep-torre', [encoger(base, 0.97, 0.98), base, encoger(base, 0.95, 0.96, -0.3)], [-0.02, 0.1, 1.15]), M.pintura);
  // Radar de seguimiento: plato en su cúpula delante.
  poner(t, cilY(0.45, 0.3, 20), M.pintura, 0, 1.25, 0.65);
  poner(t, cilY(0.4, 0.04, 20), M.sombra, 0, 1.41, 0.65);
  // Radar de vigilancia MPDR 12: antena plana ancha sobre su mástil detrás (desplegada).
  const r = sub(t, 0, -1.25, 1.15);
  poner(r, cilZ(0.12, 0.14, 0.35, 10), M.pintura);
  cajaP(r, M.liso, 1.9, 0.14, 0.75, 0, -0.05, 0.3, 0, 0.2);
  caja(r, M.sombra, 1.7, 0.02, 0.6, 0, 0.03, 0.37);
  // Cañones KDA de 35 mm en su cajón a cada lado, con freno y sensor de velocidad en boca.
  for (const s of [-1, 1]) {
    const c = sub(t, s * 1.45, 0.1, 0.55);
    cajaP(c, M.pintura, 0.4, 1.7, 0.55, 0, -0.35, -0.27, 0, 0.12);
    poner(c, cilY(0.05, 2.9, 10), M.pavon, 0, 1.95, 0);
    poner(c, cilY(0.08, 0.3, 10), M.pavon, 0, 3.35, 0);
    poner(c, cilY(0.075, 0.5, 10), M.liso, 0, 0.75, 0);
    marca(t, pais, numero('gep', pais), s, s * 1.27, -0.8, 0.6, 0.2);
  }
  // Visor del jefe y periscopios en el techo; lanzagranadas en las mejillas.
  panoramico(t, M, -0.45, 0.2, 1.15, 0.4, 0.15);
  escotilla(t, M, 0.45, 0.0, 1.15, 0.3, 3);
  for (const s of [-1, 1]) lanzahumos(t, M, s * 0.85, 0.95, 0.85, 4, s * -0.1, s * -0.6, 0.5);
  return normalizar(g, {torre: true, tipo: 'defensa'});
};

/**
 * K1A1 (Hyundai Rotem, 1999-2010; ≈ 480 en el Ejército de Corea del Sur, con más de 1.000 K1 en total). 9,67 m con
 * cañón, casco 7,48 m, 3,6 m de ancho, 2,25 m de alto (ficha de Hyundai Rotem / Wikipedia «K1 88-Tank»). Torre muy baja
 * de caras planas tipo M1 (de la que deriva), frente en cuña tendida, cajón grande del KGPS a la derecha y periscopio
 * KCPS del jefe, cañón KM256 de 120 mm sin evacuador visible pero con funda, seis ruedas con suspensión mixta
 * hidroneumática, tres rodillos, faldones de acero. Fuentes visuales libres: Wikimedia Commons («K1A1»). Pintura: ROKA.
 */
const k1a1 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.42, ancho: 0.6, ruedas: Array.from({length: 6}, (_, i) => [-2.4 + i * 0.94, 0.42, 0.33] as [number, number, number]),
    motriz: [-3.35, 0.72, 0.32], tensora: [3.25, 0.62, 0.29], rodillos: [[-1.6, 0.95, 0.08], [0.2, 0.97, 0.08], [1.95, 0.95, 0.08]], paso: 0.16});
  cascoOccidental(g, M, 'k1', {yr: -3.74, yf: 3.74, zs: 1.02, cub: 1.38, yg: 2.55, ancho: 3.45, nariz: 1.12, conductor: 0});
  faldones(g, M, {x: 1.75, y0: -3.6, y1: 3.65, z0: 0.62, z1: 1.32, n: 7, pesados: 2, grueso: 0.1, fino: 0.04});
  const t = sub(g, 0, 0.1, 1.38);
  const r0 = sim([[0, 1.75], [0.35, 1.75], [1.3, 1.05], [1.62, 0.6], [1.62, -1.25], [1.5, -2.15], [0, -2.2]]);
  const r1 = sim([[0, 0.85], [0.35, 0.85], [1.15, 0.5], [1.45, 0.2], [1.48, -1.2], [1.38, -2.05], [0, -2.1]]);
  poner(t, loft('k1-torre', [encoger(r0, 0.96, 0.97), r0, r1], [-0.02, 0.08, 0.62]), M.pintura);
  for (const s of [-1, 1]) {
    lanzahumos(t, M, s * 1.4, 0.4, 0.5, 6, s * -0.1, s * -0.7, 0.45);
    cajaP(t, M.pintura, 0.25, 1.1, 0.38, s * 1.6, -1.3, 0.14, 0, 0.12);
    marca(t, pais, numero('k1', pais), s, s * 1.73, -1.3, 0.33, 0.2);
  }
  cesta(t, M, 2.4, 0.45, 0.3, 0, -2.45, 0.2, 21);
  const c = sub(t, 0, 0.7, 0.32);
  cajaP(c, M.pintura, 0.7, 0.55, 0.42, 0, 0.2, -0.21, 0, 0.1);
  canon(c, M, 'km256', 5.4, 0.085, null, {manguito: 0.55});
  visor(t, M, 0.45, 0.6, 0.32, 0.72, 0.35, 0.62, 2);
  panoramico(t, M, -0.65, -0.1, 0.62, 0.45, 0.16);
  escotilla(t, M, -0.65, -0.65, 0.62, 0.34, 6);
  escotilla(t, M, 0.65, -0.65, 0.62, 0.3, 0);
  ametralladora(t, M, -0.65, -0.85, 0.7, 0);
  antena(t, M, 1.1, -1.8, 0.62, 2.0);
  antena(t, M, -1.1, -1.8, 0.62, 2.0);
  return normalizar(g, {torre: true});
};

/**
 * Leopard 2A4 (KMW, 1985-1992; Turquía 339, Grecia, España, Chile, Polonia, Finlandia, Singapur…). 9,67 m con cañón,
 * casco 7,72 m, 3,75 m de ancho, 2,79 m de alto (ficha KMW / Wikipedia «Leopard 2»). Frente de torre VERTICAL y plano (sin
 * las cuñas del 2A5/2A7), cañón Rh-120 L/44 más corto, EMES-15 en el techo delante a la derecha, PERI R17 del jefe,
 * lanzagranadas en los costados, cajones y cesta atrás; siete ruedas y cuatro rodillos como el 2A7.
 * Fuentes visuales libres: Wikimedia Commons («Leopard 2A4 TLF», Kara Kuvvetleri). Pintura: verde OTAN turco.
 */
const leopard2a4 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.45, ancho: 0.635, ruedas: Array.from({length: 7}, (_, i) => [-2.4 + i * 0.79, 0.44, 0.35] as [number, number, number]),
    motriz: [-3.3, 0.74, 0.33], tensora: [3.15, 0.62, 0.3], rodillos: [[-2.0, 0.95, 0.09], [-0.55, 0.97, 0.09], [0.9, 0.97, 0.09], [2.3, 0.95, 0.09]],
    paso: 0.165, estilo: 'disco'});
  cascoOccidental(g, M, 'leo2a4', {yr: -3.86, yf: 3.86, zs: 1.12, cub: 1.56, yg: 2.6, ancho: 3.5, nariz: 1.22, conductor: 0.62});
  faldones(g, M, {x: 1.82, y0: -3.75, y1: 3.75, z0: 0.6, z1: 1.52, n: 8, pesados: 3, grueso: 0.12, fino: 0.06});
  const t = sub(g, 0, 0.45, 1.56);
  const base = sim([[0, 1.2], [1.6, 1.2], [1.63, 0.95], [1.63, -1.3], [1.52, -2.6], [1.3, -2.97], [0, -3.0]]);
  poner(t, loft('leo2a4-torre', [encoger(base, 0.96, 0.98), base, encoger(base, 0.97, 0.99, -0.9)], [-0.02, 0.12, 0.84]), M.pintura);
  for (const s of [-1, 1]) {
    cajaP(t, M.pintura, 0.22, 1.25, 0.5, s * 1.72, -1.95, 0.22, 0, 0.1);
    lanzahumos(t, M, s * 1.72, -0.75, 0.48, 4, s * -0.25, s * -0.9, 0.5, 2);
    antena(t, M, s * 1.1, -2.55, 0.84, 2.2);
    marca(t, pais, numero('leo2a4', pais), s, s * 1.835, -1.95, 0.85, 0.22);
  }
  cesta(t, M, 2.7, 0.55, 0.38, 0, -3.3, 0.3, 12);
  // EMES-15 en su caja adelantada (el «ojo» a la derecha del frente), PERI R17 del jefe, escotillas y MG3.
  visor(t, M, 0.55, 0.7, 0.36, 0.88, 0.85, 0.84, 2);
  panoramico(t, M, 0.62, 0.05, 0.84, 0.52, 0.17);
  escotilla(t, M, 0.72, -0.55, 0.84, 0.33, 0);
  escotilla(t, M, -0.7, -0.55, 0.84, 0.33, 2);
  ametralladora(t, M, -0.7, -0.75, 0.92, 0);
  const c = sub(t, 0, 1.22, 0.44);
  cajaP(c, M.pintura, 0.9, 0.3, 0.6, 0, 0.12, -0.3, 0, 0.08);
  canon(c, M, 'l44', 4.4, 0.09, [1.7, 2.2], {manguito: 0.6});
  return normalizar(g, {torre: true});
};

/**
 * M60T «Sabra» (IMI/Elbit para Turquía, 170 M60A1 modernizados 2007-2009). Casco del M60 (6,95 m) con la torre de
 * fundición envuelta en módulos de blindaje pasivo de caras planas (frente en cuña, mejillas en caja, ajetreo alargado),
 * cañón liso MG253 de 120 mm con funda y evacuador, cúpula del jefe baja con ametralladora, seis ruedas y tres rodillos
 * del M60, faldones nuevos. ≈ 9,4 m con cañón, 3,63 m de ancho, ≈ 3,05 m de alto (Elbit / Wikipedia «Sabra (tank)»;
 * el alto es estimado sin la cúpula del M60). Fuentes visuales libres: Wikimedia Commons («M60T», Kara Kuvvetleri).
 */
const m60t = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.42, ancho: 0.71, ruedas: Array.from({length: 6}, (_, i) => [-2.15 + i * 0.84, 0.43, 0.33] as [number, number, number]),
    motriz: [-3.05, 0.74, 0.33], tensora: [3.05, 0.62, 0.3], rodillos: [[-1.5, 1.0, 0.08], [0.1, 1.02, 0.08], [1.7, 1.0, 0.08]], paso: 0.17});
  cascoOccidental(g, M, 'm60', {yr: -3.47, yf: 3.47, zs: 1.08, cub: 1.55, yg: 2.25, ancho: 3.4, nariz: 1.2, conductor: 0});
  faldones(g, M, {x: 1.8, y0: -3.35, y1: 3.4, z0: 0.65, z1: 1.2, n: 7, pesados: 3, grueso: 0.12, fino: 0.04});
  const t = sub(g, 0, 0.2, 1.55);
  const base = sim([[0, 1.95], [0.4, 1.95], [1.4, 1.0], [1.6, 0.5], [1.6, -1.2], [1.4, -2.55], [0, -2.6]]);
  poner(t, loft('m60t-torre', [encoger(base, 0.96, 0.97), base, encoger(base, 0.88, 0.9, -0.3)], [-0.02, 0.1, 0.95]), M.pintura);
  // Juntas de los módulos de blindaje: franjas oscuras en las mejillas.
  for (const s of [-1, 1]) {
    for (const y of [0.0, -0.6]) caja(t, M.sombra, 0.02, 0.03, 0.75, s * 1.6, y, 0.12);
    lanzahumos(t, M, s * 1.55, -0.95, 0.6, 6, s * -0.2, s * -0.8, 0.5);
    cajaP(t, M.pintura, 0.22, 1.0, 0.45, s * 1.68, -1.75, 0.2, 0, 0.12);
    marca(t, pais, numero('m60t', pais), s, s * 1.8, -1.75, 0.42, 0.2);
  }
  cesta(t, M, 2.5, 0.45, 0.32, 0, -2.85, 0.3, 61);
  const c = sub(t, 0, 1.15, 0.5);
  cajaP(c, M.pintura, 0.7, 0.5, 0.5, 0, 0.2, -0.25, 0, 0.1);
  canon(c, M, 'mg253', 5.3, 0.085, [2.0, 2.55], {manguito: 0.6});
  // Cúpula baja del jefe con su ametralladora, visor del tirador y escotilla del cargador.
  poner(t, cilZ(0.42, 0.45, 0.22, 16), M.pintura, 0.6, -0.6, 0.95);
  escotilla(t, M, 0.6, -0.6, 1.17, 0.32, 6);
  ametralladora(t, M, 0.6, -0.75, 1.25, 0);
  visor(t, M, 0.4, 0.5, 0.3, 0.75, 0.35, 0.95, 1);
  escotilla(t, M, -0.65, -0.6, 0.95, 0.3, 0);
  antena(t, M, -1.0, -2.0, 0.95, 2.0);
  antena(t, M, 1.0, -2.2, 0.95, 2.0);
  return normalizar(g, {torre: true});
};

/**
 * T-90S «Bhishma» (Uralvagonzavod / HVF Avadi; ≈ 1.000 en el Ejército indio). 9,53 m con cañón, casco 6,86 m, 3,78 m de
 * ancho, 2,23 m de alto (Rosoboronexport / Wikipedia «T-90»). Lo que lo separa del T-90M: torre de FUNDICIÓN redondeada
 * (lotes de 2001) con las cuñas de Kontakt-5 en el frente, los dos proyectores infrarrojos del Shtora-1 a los lados del
 * cañón (ventanas rojas), sin ajetreo de rejilla; glacis con Kontakt-5, seis ruedas grandes y tres rodillos, faldones con
 * placas de goma. Fuentes visuales libres: Wikimedia Commons («T-90 Bhishma», desfiles de Nueva Delhi). Pintura: arena y
 * verde del Ejército indio.
 */
const t90s = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  tren(g, M, {x: 1.4, ancho: 0.58, ruedas: Array.from({length: 6}, (_, i) => [-2.05 + i * 0.81, 0.46, 0.375] as [number, number, number]),
    motriz: [-3.05, 0.72, 0.31], tensora: [2.98, 0.6, 0.28], rodillos: [[-1.6, 0.98, 0.075], [-0.05, 1.0, 0.075], [1.5, 0.98, 0.075]],
    estilo: 'radios', paso: 0.155});
  cascoSovietico(g, M, 't90s', -3.43, 3.43, 1.4);
  const gl = glacis(g, 3.38, 0.95, 1.95, 1.4);
  losetas(gl.s, M, 5, 2, 0.4, gl.largo / 2 - 0.03, 0.12, 0.025, M.era);
  faldones(g, M, {x: 1.72, y0: -3.2, y1: 3.15, z0: 0.6, z1: 1.1, n: 8, pesados: 3, grueso: 0.12, pesado: M.era, ligero: M.goma, fino: 0.03});
  for (const s of [-1, 1]) bidon(g, M, s * 0.55, -3.65, 1.12);
  // Torre de fundición redondeada (anillos ovalados) y las cuñas de Kontakt-5.
  const t = sub(g, 0, 0.3, 1.4);
  const an = [ovalo(28, 1.12, 1.15, 1.18, 1.95), ovalo(28, 1.17, 1.2, 1.22, 1.95), ovalo(28, 1.06, 1.1, 1.12, 1.9), ovalo(28, 0.82, 0.86, 0.92, 1.8)];
  poner(t, loft('t90s-torre', an, [-0.02, 0.1, 0.4, 0.62]), M.pintura);
  cunas(t, M.era, 't90s-k5', [[0.32, 1.0], [1.2, 0.3], [1.3, 0.55], [0.32, 1.85]], [[0.32, 1.0], [1.12, 0.3], [1.18, 0.42], [0.32, 1.25]],
    [0.04, 0.3, 0.62]);
  const c = sub(t, 0, 1.05, 0.38);
  bota(c, M, 0.28, 0.13, 0.55);
  canon(c, M, '2a46m5', 4.95, 0.085, [2.35, 2.9], {manguito: 0.55});
  // Shtora-1: dos proyectores infrarrojos con ventana roja a los lados del manto.
  for (const s of [-1, 1]) {
    cajaP(t, M.pintura, 0.36, 0.34, 0.3, s * 0.5, 1.45, 0.52, 0, 0.15);
    caja(t, M.rojo, 0.26, 0.03, 0.2, s * 0.5, 1.63, 0.57);
    lanzahumos(t, M, s * 1.05, -0.2, 0.42, 6, s * -0.1, s * -0.9, 0.4);
    marca(t, pais, numero('t90s', pais), s, s * 1.2, -0.6, 0.22, 0.2);
  }
  visor(t, M, 0.45, 0.5, 0.36, 0.55, 0.45, 0.66, 2);
  escotilla(t, M, -0.48, -0.25, 0.66, 0.34, 2);
  ametralladora(t, M, -0.48, -0.4, 0.74, 0);
  escotilla(t, M, 0.48, -0.45, 0.66, 0.3, 0);
  poner(t, cilX(0.1, 1.5, 12), M.liso, 0, -1.25, 0.4);
  antena(t, M, -0.8, -1.0, 0.66, 2.0);
  return normalizar(g, {torre: true});
};

// ── Tanda 5: T-55 (Vietnam) y Oerlikon Skyshield 35 mm (Indonesia) ──────────────────────────────

/**
 * T-54B / T-55 (Járkov y Ómsk, 1947-1981; el carro más numeroso del Ejército Popular de Vietnam, ≈ 850 T-54/T-55 según
 * IISS Military Balance). Casco 6,45 m, 9,20 m con el cañón al frente, 3,27 m de ancho, 2,35 m de alto (ficha de
 * Wikipedia «T-54/T-55», Zaloga «T-54 and T-55 Main Battle Tanks 1944-2004»). Lo que lo distingue de los T-62/T-72:
 * CINCO ruedas de rodaje grandes (Ø 830 mm) sin rodillos de retorno con el hueco característico entre la 1.ª y la 2.ª,
 * motriz atrás, torre de fundición en cúpula perfecta («media naranja»), cañón D-10T2S de 100 mm con el evacuador de
 * humos junto a la boca, proyector L-2 a la derecha del manto, ametralladora DShK de 12,7 mm sobre la escotilla del
 * cargador, tres depósitos exteriores en la repisa derecha, dos bidones de 200 l atrás y casco sin pala. El T-54B y el
 * T-55 solo se distinguen por la seta de ventilación del techo; una pieza sirve para los dos. Fuentes visuales libres:
 * Wikimedia Commons («T-54 in Vietnam», Museo de Historia Militar de Hanói; desfile del 2 de septiembre).
 */
const t55 = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  const yr = -3.2;
  const yf = 3.25;
  tren(g, M, {x: 1.3, ancho: 0.56, ruedas: [2.05, 1.05, 0.2, -0.65, -1.5].map((y) => [y, 0.5, 0.415] as [number, number, number]),
    motriz: [-2.95, 0.62, 0.32], tensora: [2.92, 0.56, 0.3], paso: 0.14, estilo: 'radios'});
  // Casco: inferior en cuña, superior con glacis de 60°, repisas largas sobre las orugas.
  poner(g, perfil('t55-inf', [[yr + 0.05, 0.6], [yr + 0.2, 0.46], [yf - 0.55, 0.46], [yf, 0.82], [yf, 0.92], [yr + 0.05, 0.92]], 2.15, 0.03, 1.2), M.pintura);
  poner(g, perfil('t55-sup', [[yr, 0.9], [yf - 0.03, 0.86], [yf + 0.02, 0.9], [yf - 1.45, 1.32], [yr + 0.12, 1.32], [yr, 1.16]], 2.3, 0.04, 1.2), M.pintura);
  for (const s of [-1, 1]) cajaP(g, M.pintura, 0.55, yf - yr - 0.15, 0.035, s * 1.36, (yf + yr) / 2, 1.06, 1.2, 0.3);
  guardabarros(g, M, 1.36, yf - 0.1, 0.98, 0.55, 0.45, 0.4);
  // Repisa derecha: tres depósitos exteriores; izquierda: cajones de repuestos y depósito de aceite.
  for (let k = 0; k < 3; k++) {
    poner(g, memo('depT55', () => acabar(new THREE.CylinderGeometry(0.2, 0.2, 0.95, 14).rotateX(Math.PI / 2))), M.liso, 1.36, -2.45 + k * 1.05, 1.3);
    poner(g, memo('flejeT55', () => new THREE.TorusGeometry(0.205, 0.012, 4, 16)), M.sombra, 1.36, -2.45 + k * 1.05, 1.3);
  }
  for (let k = 0; k < 3; k++) cajaP(g, M.pintura, 0.45, 0.75, 0.28, -1.36, -2.3 + k * 1.15, 1.1, 0, 0.12);
  cajaP(g, M.pintura, 0.45, 0.6, 0.3, -1.36, 1.6, 1.1, 0, 0.12);
  // Glacis con la nervadura «salpicadero» en V y faros; escotilla del conductor a la izquierda.
  const gl = glacis(g, yf, 0.9, yf - 1.45, 1.32);
  cajaP(gl.s, M.pintura, 2.0, 0.06, 0.05, 0, 0.15, 0.0, 0, 0.3);
  faros(g, M, 0.95, yf - 0.6, 1.08);
  escotilla(g, M, -0.6, 1.55, 1.3, 0.26, 2);
  // Motor: rejillas, techo trasero inclinado y los dos bidones de 200 l.
  rejillasMotor(g, M, yr + 0.3, yr + 1.9, 1.32, 2.0, 2);
  for (const s of [-1, 1]) bidon(g, M, s * 0.55, yr - 0.12, 1.0);
  pilotos(g, M, 1.4, yr - 0.02, 1.0);
  cable(g, M, -1.15, -1.4, 1.2, 1.32);
  // Torre de fundición en cúpula: casi semiesférica, 0,95 m sobre el techo del casco.
  const t = sub(g, 0, 0.55, 1.32);
  const an = [ovalo(32, 1.1, 1.12, 1.08, 2.15), ovalo(32, 1.12, 1.14, 1.1, 2.15), ovalo(32, 1.05, 1.06, 1.05, 2.1),
    ovalo(32, 0.88, 0.88, 0.9, 2.05), ovalo(32, 0.62, 0.6, 0.66, 2.0), ovalo(32, 0.3, 0.28, 0.34, 2.0)];
  poner(t, loft('t55-torre', an, [-0.02, 0.08, 0.32, 0.6, 0.82, 0.93]), M.pintura);
  // Cañón D-10T2S de 100 mm (sin funda, evacuador cerca de la boca) con manto y bota de lona.
  const c = sub(t, 0, 0.95, 0.42);
  cajaP(c, M.pintura, 0.5, 0.28, 0.36, 0, 0.0, -0.18, 0, 0.2);
  bota(c, M, 0.2, 0.1, 0.4);
  canon(c, M, 'd10t2s', 4.3, 0.07, [3.4, 3.8], {funda: false, sensor: false, manguito: 0.45});
  // Proyector L-2 a la derecha del manto (unido al cañón) y visor del tirador TSh-2.
  poner(c, cilY(0.12, 0.22, 16), M.pavon, 0.45, 0.1, 0.12);
  caja(c, M.faro, 0.18, 0.02, 0.18, 0.45, 0.22, 0.03);
  visor(t, M, 0.22, 0.25, 0.14, 0.42, 0.6, 0.66, 1);
  // Techo: cúpula del jefe (izquierda) con su proyector OU-3, escotilla del cargador (derecha) con la DShK, seta de ventilación.
  escotilla(t, M, -0.42, -0.1, 0.84, 0.34, 4);
  poner(t, cilY(0.07, 0.12, 12), M.pavon, -0.42, 0.25, 1.02);
  escotilla(t, M, 0.42, -0.2, 0.84, 0.3, 0);
  ametralladora(t, M, 0.42, -0.3, 0.98, 0);
  poner(t, memo('setaT55', () => acabar(new THREE.SphereGeometry(0.13, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2))), M.liso, 0, 0.25, 0.92);
  // Esnórquel en el costado trasero de la torre y asideros.
  poner(t, cilX(0.1, 1.6, 12), M.liso, 0, -1.12, 0.32);
  for (const s of [-1, 1]) {
    barra(t, M.pavon, V(s * 1.0, -0.5, 0.35), V(s * 0.9, 0.3, 0.42), 0.015, 5);
    marca(t, pais, numero('t55', pais), s, s * 1.09, -0.3, 0.3, 0.2);
  }
  antena(t, M, -0.75, -0.6, 0.6, 2.0);
  return normalizar(g, {torre: true});
};

/**
 * Oerlikon Skyshield 35 mm (Rheinmetall Air Defence, Zúrich; Indonesia compró 6 baterías en 2007 para la Fuerza Aérea —
 * Paskhas — y es su único cañón antiaéreo moderno). Una batería son una unidad de sensores y dos cañones revólver
 * Skyshield; la pieza es el CAÑÓN, que es lo que se reconoce. Cañón revólver Oerlikon 35/1000 (35 × 228 mm, 1.000
 * disparos/min, tubo L/90 de 3,15 m con el anillo de bobinas que programa la munición AHEAD en la boca), torre
 * desatendida de caras planas con el cargador de 252 cartuchos detrás, sobre una base cuadrada con cuatro brazos
 * de nivelación. Medidas: tubo 3,15 m (L/90 de 35 mm), unidad ≈ 3,5 t (folleto Rheinmetall «Skyshield»); planta y
 * alto de la torre ≈ estimados de las fotos (Wikimedia Commons «Skyshield», Paskhas TNI-AU, y Rheinmetall Defence).
 */
const skyshield = (pais: string) => {
  const g = new THREE.Group();
  const M = materiales(pais);
  // Base: plataforma cuadrada sobre cuatro brazos con gatos y pies.
  cajaP(g, M.pintura, 2.2, 2.2, 0.32, 0, 0, 0.35, 0.3, 0.12);
  for (const a of [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4]) {
    const b = sub(g, 0, 0, 0.42, 0, 0, a);
    cajaP(b, M.pintura, 0.18, 1.0, 0.16, 0, 1.45, 0, 0.3, 0.15);
    poner(b, cilZ(0.06, 0.06, 0.5, 10), M.acero, 0, 1.9, -0.32);
    poner(b, cilZ(0.2, 0.22, 0.05, 16), M.pavon, 0, 1.9, -0.42);
  }
  for (const s of [-1, 1]) cajaP(g, M.pintura, 0.12, 0.6, 0.12, s * 1.15, 0, 0.25, 0.3, 0.2);
  // Pedestal y anillo de giro.
  poner(g, cilZ(0.75, 0.8, 0.16, 28), M.sombra, 0, 0, 0.67);
  poner(g, cilZ(0.82, 0.82, 0.05, 28), M.acero, 0, 0, 0.83);
  // Torre: caja de caras planas biseladas, frente en cuña y cargador detrás.
  const t = sub(g, 0, 0, 0.88);
  const base = sim([[0, 1.0], [0.55, 1.0], [0.9, 0.6], [0.9, -1.0], [0.7, -1.25], [0, -1.25]]);
  poner(t, loft('sky-torre', [encoger(base, 0.97, 0.97), base, encoger(base, 0.92, 0.9, -0.15)], [0, 0.1, 1.05]), M.pintura);
  // Ranura del cañón y su cuna, munición y portillos de servicio.
  caja(t, M.sombra, 0.32, 0.05, 0.55, 0, 0.98, 0.35);
  for (const s of [-1, 1]) {
    caja(t, M.sombra, 0.02, 0.7, 0.45, s * 0.91, -0.2, 0.3);
    cajaP(t, M.pintura, 0.08, 0.5, 0.4, s * 0.92, 0.5, 0.35, 0, 0.2);
    marca(t, pais, numero('skyshield', pais), s, s * 0.93, -0.6, 0.55, 0.2);
  }
  cajaP(t, M.liso, 1.3, 0.45, 0.5, 0, -1.35, 0.25, 0, 0.12);
  // Cañón revólver 35/1000: caja del mecanismo (asoma delante) y tubo L/90 con las tres bobinas AHEAD en la boca.
  const c = sub(t, 0, 0.75, 0.62, 0.32);
  cajaP(c, M.pavon, 0.3, 0.6, 0.32, 0, 0.1, -0.16, 0, 0.15);
  poner(c, tuboY('sky-tubo', [[0, 0.075], [0.5, 0.07], [0.52, 0.055], [3.0, 0.045], [3.15, 0.045], [3.15, 0.02], [3.0, 0.02]], 16), M.acero, 0, 0.4, 0);
  for (let k = 0; k < 3; k++) {
    poner(c, memo(`skyBob${k}`, () => acabar(new THREE.CylinderGeometry(0.085, 0.085, 0.09, 18))), M.pavon, 0, 0.4 + 2.72 + k * 0.13, 0);
  }
  // Mira de reserva y antena de enlace con la unidad de sensores.
  cajaP(t, M.pavon, 0.18, 0.22, 0.16, -0.55, 0.3, 1.05, 0, 0.2);
  antena(t, M, 0.6, -1.0, 1.05, 1.4);
  return normalizar(g, {tipo: 'defensa'});
};

export const ARMAS_BLINDADOS: Record<string, Arma> = {
  'leopard-2a7': {nombre: 'Leopard 2A7 (carro de combate)', tipo: 'blindado', origen: 'DEU',
    paises: ['DEU', 'ESP', 'POL', 'HUN', 'QAT', 'NLD', 'DNK', 'SWE', 'FIN', 'NOR', 'CAN', 'GRC', 'TUR', 'SGP', 'UKR', 'LTU'],
    metros: [10.97, 3.77, 3.0], crear: nueva(leopard2a7, 'DEU')},
  't-90m': {nombre: 'T-90M (carro de combate)', tipo: 'blindado', origen: 'RUS', paises: ['RUS', 'IND', 'DZA', 'EGY', 'AZE', 'VNM', 'IRQ', 'TKM'],
    metros: [9.63, 3.78, 2.22], crear: nueva(t90m, 'RUS')},
  't-14': {nombre: 'T-14 Armata (carro de combate)', tipo: 'blindado', origen: 'RUS', paises: ['RUS'],
    metros: [10.8, 3.5, 3.3], crear: nueva(t14, 'RUS')},
  't-72b3': {nombre: 'T-72B3 (carro de combate)', tipo: 'blindado', origen: 'RUS', paises: ['RUS', 'BLR', 'UKR'],
    metros: [9.53, 3.59, 2.23], crear: nueva(t72b3, 'RUS')},
  'type-99a': {nombre: 'Type 99A (carro de combate)', tipo: 'blindado', origen: 'CHN', paises: ['CHN'],
    metros: [11.0, 3.5, 2.4], crear: nueva(type99a, 'CHN')},
  k2: {nombre: 'K2 Black Panther (carro de combate)', tipo: 'blindado', origen: 'KOR', paises: ['KOR', 'POL'],
    metros: [10.8, 3.6, 2.4], crear: nueva(k2, 'KOR')},
  'merkava-4': {nombre: 'Merkava Mk IV (carro de combate)', tipo: 'blindado', origen: 'ISR', paises: ['ISR'],
    metros: [9.04, 3.72, 2.66], crear: nueva(merkava4, 'ISR')},
  leclerc: {nombre: 'Leclerc (carro de combate)', tipo: 'blindado', origen: 'FRA', paises: ['FRA', 'ARE', 'JOR'],
    metros: [9.87, 3.71, 2.53], crear: nueva(leclerc, 'FRA')},
  'challenger-3': {nombre: 'Challenger 3 (carro de combate)', tipo: 'blindado', origen: 'GBR', paises: ['GBR'],
    metros: [11.5, 3.5, 2.5], crear: nueva(challenger3, 'GBR')},
  'challenger-2': {nombre: 'Challenger 2 (carro de combate)', tipo: 'blindado', origen: 'GBR', paises: ['GBR', 'UKR', 'OMN'],
    metros: [11.55, 3.52, 2.49], crear: nueva(challenger2, 'GBR')},
  // Leopard 2A6 (Grecia 2A6 HEL, Canadá 2A6M): torre en cuña del 2A5 y cañón L/55, sin la estación FLW 200 del 2A7.
  // 10,97 × 3,75 × 3,0 m (KNDS / Army Technology).
  'leopard-2a6': {nombre: 'Leopard 2A6 (carro de combate)', tipo: 'blindado', origen: 'DEU', paises: ['DEU', 'GRC', 'CAN', 'ESP', 'NLD', 'PRT', 'FIN', 'UKR'],
    metros: [10.97, 3.75, 3.0], crear: nueva((p) => leopard2a7(p, '2a6'), 'DEU')},
  // Stridsvagn 122 (Leopard 2 «Improved» sueco, 1996-): cañón L/44, blindaje de techo y glacis suecos. 9,97 × 3,75 × 3,0 m
  // (Försvarsmakten / Wikipedia «Stridsvagn 122»).
  'strv-122': {nombre: 'Stridsvagn 122 (carro de combate)', tipo: 'blindado', origen: 'SWE', paises: ['SWE', 'UKR'],
    metros: [9.97, 3.75, 3.0], crear: nueva((p) => leopard2a7(p, 'strv122'), 'SWE')},
  't-64bv': {nombre: 'T-64BV (carro de combate)', tipo: 'blindado', origen: 'UKR', paises: ['UKR', 'RUS'],
    metros: [9.23, 3.42, 2.17], crear: nueva(t64bv, 'UKR')},
  'type-96a': {nombre: 'Type 96A (carro de combate)', tipo: 'blindado', origen: 'CHN', paises: ['CHN'],
    metros: [9.33, 3.37, 2.29], crear: nueva(type96a, 'CHN')},
  'k1a1': {nombre: 'K1A1 (carro de combate)', tipo: 'blindado', origen: 'KOR', paises: ['KOR'],
    metros: [9.67, 3.6, 2.25], crear: nueva(k1a1, 'KOR')},
  'leopard-1a5': {nombre: 'Leopard 1A5 (carro de combate)', tipo: 'blindado', origen: 'DEU', paises: ['BRA', 'CHL', 'GRC', 'UKR'],
    metros: [9.54, 3.37, 2.61], crear: nueva(leopard1a5, 'BRA')},
  'leopard-2a4': {nombre: 'Leopard 2A4 (carro de combate)', tipo: 'blindado', origen: 'DEU',
    paises: ['TUR', 'GRC', 'ESP', 'CHL', 'POL', 'FIN', 'SGP', 'IDN', 'CAN', 'PRT'], metros: [9.67, 3.75, 2.79], crear: nueva(leopard2a4, 'TUR')},
  'm60t': {nombre: 'M60T Sabra (carro de combate)', tipo: 'blindado', origen: 'TUR', paises: ['TUR'],
    metros: [9.4, 3.63, 3.05], crear: nueva(m60t, 'TUR')},
  't-90s': {nombre: 'T-90S Bhishma (carro de combate)', tipo: 'blindado', origen: 'RUS', paises: ['IND', 'DZA', 'AZE', 'TKM', 'UGA'],
    metros: [9.53, 3.78, 2.23], crear: nueva(t90s, 'IND')},
  'gepard-1a2': {nombre: 'Gepard 1A2 (antiaéreo autopropulsado)', tipo: 'defensa', origen: 'DEU', paises: ['BRA', 'UKR', 'ROU', 'QAT', 'JOR'],
    metros: [7.68, 3.71, 3.29], crear: nueva(gepard1a2, 'BRA')},
  'type-10': {nombre: 'Type 10 (carro de combate)', tipo: 'blindado', origen: 'JPN', paises: ['JPN'],
    metros: [9.42, 3.24, 2.3], crear: nueva(type10, 'JPN')},
  altay: {nombre: 'Altay (carro de combate)', tipo: 'blindado', origen: 'TUR', paises: ['TUR'],
    metros: [10.3, 3.9, 2.6], crear: nueva(altay, 'TUR')},
  'arjun-mk1a': {nombre: 'Arjun Mk1A (carro de combate)', tipo: 'blindado', origen: 'IND', paises: ['IND'],
    metros: [10.64, 3.86, 2.32], crear: nueva(arjun, 'IND')},
  'chonma-216': {nombre: 'Chonma-216 (carro de combate, silueta genérica)', tipo: 'blindado', origen: 'PRK', paises: ['PRK'],
    metros: [10.0, 3.5, 2.4], crear: nueva(chonma, 'PRK')},
  'zulfiqar-3': {nombre: 'Zulfiqar-3 (carro de combate)', tipo: 'blindado', origen: 'IRN', paises: ['IRN'],
    metros: [9.6, 3.6, 2.5], crear: nueva(zulfiqar, 'IRN')},
  'm2-bradley': {nombre: 'M2A3 Bradley (vehículo de combate de infantería)', tipo: 'blindado', origen: 'USA',
    paises: ['USA', 'SAU', 'UKR', 'HRV', 'LBN'], metros: [6.55, 3.61, 2.98], crear: nueva(bradley, 'USA')},
  'bmp-3': {nombre: 'BMP-3 (vehículo de combate de infantería)', tipo: 'blindado', origen: 'RUS',
    paises: ['RUS', 'ARE', 'KWT', 'IDN', 'DZA', 'VEN', 'AZE', 'TKM', 'CYP'], metros: [7.14, 3.15, 2.3], crear: nueva(bmp3, 'RUS')},
  boxer: {nombre: 'Boxer 8×8 (blindado de ruedas)', tipo: 'blindado', origen: 'DEU', paises: ['DEU', 'NLD', 'LTU', 'AUS', 'GBR'],
    metros: [7.93, 2.99, 2.37], crear: nueva(boxer, 'DEU')},
  'k9-thunder': {nombre: 'K9 Thunder (obús autopropulsado)', tipo: 'blindado', origen: 'KOR',
    paises: ['KOR', 'POL', 'IND', 'TUR', 'FIN', 'NOR', 'EST', 'EGY', 'AUS', 'ROU', 'VNM'], metros: [12.0, 3.4, 2.73], crear: nueva(k9, 'KOR')},
  't-55': {nombre: 'T-54B / T-55 (carro de combate)', tipo: 'blindado', origen: 'RUS',
    paises: ['VNM', 'EGY', 'SYR', 'IRQ', 'IRN', 'PRK', 'LAO', 'KHM', 'MMR', 'CUB', 'AGO', 'ETH', 'SRB', 'UKR', 'RUS'],
    metros: [9.42, 3.5, 2.73], crear: nueva(t55, 'VNM')},
  skyshield: {nombre: 'Oerlikon Skyshield 35 mm (cañón antiaéreo)', tipo: 'defensa', origen: 'CHE', paises: ['IDN', 'PAK', 'CHE'],
    metros: [5.8, 3.31, 2.69], crear: nueva(skyshield, 'IDN')},
};

/** Triángulos de una pieza (contando instancias). */
export const triangulosBlindado = (pieza: THREE.Object3D) => {
  let n = 0;
  pieza.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = m.geometry;
    const t = (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3;
    n += t * ((o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1);
  });
  return Math.round(n);
};

/**
 * Herramientas de construcción compartidas con src/armas-terrestres-paises.ts: la misma pintura por país, el mismo tren
 * de rodaje, cañones, ruedas y acabados (y el mismo `nueva`, que estrena materiales por pieza).
 */
export const KIT_BLINDADOS = {azar, hash, memo, mat, lienzo, acabar, poner, sub, cajaP, caja, perfil, placa, sim, loft, encoger, tuboY,
  tornoX, cilZ, cilX, cilY, barra, V, repetir, normalizar, materiales, esquema, marca, tren, canon, visor, panoramico, lanzahumos, rws,
  escotilla, cesta, losetas, antena, faros, pilotos, cable, bidon, ruedaReal, nueva, numero, guardabarros, rejillasMotor, faldones, cunas,
  ovalo, glacis, ametralladora, bota, cascoSovietico, cascoOccidental};
export type MatsBlindado = Mats;
