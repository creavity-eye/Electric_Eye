// Monumentos de América y Europa: 33 piezas procedurales (sin modelos externos) con medidas reales.
// Mismo acabado que la maquinaria de src/modelos-civiles-ciudad.ts: siluetas fieles, normales suaves donde la pieza
// es curva, texturas de lienzo con semilla fija (sillares, mármol, celosía, pátina de cobre, muro cortina…), oclusión
// en el color de vértice (bases y encuentros más oscuros) y PBR (MeshStandard/MeshPhysical).
// Ejes como en todo el repo: x = derecha, y = adelante, z = arriba. Cada pieza se construye en metros y se normaliza a
// dimensión mayor = 1 con la base en z = 0 y la planta centrada; las medidas del modelo quedan en userData.metros.
//
// Fuentes de las medidas: fichas técnicas oficiales de cada monumento (NPS, Architect of the Capitol, SETE Tour Eiffel,
// Centre des monuments nationaux, Parlamento británico, Golden Gate Bridge District, Canada Lands Co., Opera di Pisa,
// Junta Constructora de la Sagrada Família…) y Wikipedia en inglés/español (consultadas de memoria: aquí no hay
// internet). Cada función anota la cifra y su incertidumbre: «±» donde la medida es una estimación a partir de
// planos o fotografías (retranqueos, anchos de alas, alturas de pabellones), sin «±» donde es la cifra oficial.
import * as THREE from 'three';
import {mergeGeometries, toCreasedNormals} from './fusion3d';
import {azar, lienzo, memo, repetir} from './kit-vehiculos';

// ── Utilidades ───────────────────────────────────────────────────────────────────

type P2 = [number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PI = Math.PI;

// Materiales: nuevos por pieza (así se puede fundir una sin tocar a las demás); las texturas sí se comparten.
let mats = new Map<string, THREE.Material>();
const mat = <M extends THREE.Material>(k: string, f: () => M): M => {
  let m = mats.get(k) as M | undefined;
  if (!m) {
    m = f();
    mats.set(k, m);
  }
  return m;
};
const nueva = (f: () => THREE.Group) => () => {
  const antes = mats;
  mats = new Map();
  try {
    return f();
  } finally {
    mats = antes;
  }
};

/** Ruido suave determinista (suma de senos) para variar el tono de la piedra por zonas. */
const ruido = (x: number, y: number, z: number) =>
  (Math.sin(x * 0.071 + z * 0.033) + Math.sin(y * 0.083 - x * 0.021) + Math.sin(z * 0.057 + y * 0.041)) / 3;

/**
 * Horneado común: proyección triplanar en metros (cada triángulo toma el plano al que más mira: las texturas miden lo
 * mismo en cualquier pieza) y oclusión en el color de vértice (base de cada volumen más oscura hasta `rampa` metros,
 * con manchas suaves de intemperie). `uv = false` conserva las UV propias (tornos, cintas).
 */
const hornear = (geo0: THREE.BufferGeometry, o: {ao?: number; rampa?: number; uv?: boolean; manchas?: number} = {}) => {
  const geo = geo0.index ? geo0.toNonIndexed() : geo0;
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  const p = geo.getAttribute('position');
  if (o.uv !== false) {
    const uv = new Float32Array(p.count * 2);
    const a = V(), b = V(), c = V(), n = V();
    for (let i = 0; i + 2 < p.count; i += 3) {
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, i + 1);
      c.fromBufferAttribute(p, i + 2);
      n.subVectors(c, b).cross(V().subVectors(a, b));
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      for (let k = 0; k < 3; k++) {
        const x = p.getX(i + k), y = p.getY(i + k), z = p.getZ(i + k);
        let u: number, v: number;
        if (az >= ax && az >= ay) [u, v] = [x, y];
        else if (ax >= ay) [u, v] = [n.x > 0 ? y : -y, z];
        else [u, v] = [n.y > 0 ? -x : x, z];
        uv[(i + k) * 2] = u;
        uv[(i + k) * 2 + 1] = v;
      }
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const alto = Math.max(1e-6, bb.max.z - bb.min.z);
  const rampa = o.rampa ?? Math.min(alto, 25);
  const min = o.ao ?? 0.6;
  const manchas = o.manchas ?? 0.07;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, (p.getZ(i) - bb.min.z) / rampa);
    const v = (min + (1 - min) * Math.sqrt(t)) * (1 - manchas * 0.5 + manchas * 0.5 * ruido(p.getX(i), p.getY(i), p.getZ(i)));
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
};

const malla = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  g.add(o);
  return o;
};

/** Caja con centro de planta en (x, y) y base en z. */
const caja = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number, ao = 0.6) =>
  malla(g, memo(`mae:c${w}|${l}|${h}|${ao}`, () => hornear(new THREE.BoxGeometry(w, l, h).translate(0, 0, h / 2), {ao})), m, x, y, z);

/** Cilindro (o prisma de `lados`) vertical con base en z; `fase` gira las aristas. */
const cil = (g: THREE.Object3D, m: THREE.Material, r1: number, r2: number, h: number, x: number, y: number, z: number, lados = 24,
  fase = 0) => malla(g, memo(`mae:z${r1}|${r2}|${h}|${lados}|${fase}`, () => hornear(new THREE.CylinderGeometry(r2, r1, h, lados, 1,
  false, fase).rotateX(PI / 2).translate(0, 0, h / 2))), m, x, y, z);

/** Pieza de revolución (r, z) alrededor del eje z. `uvPropia` deja la u en la vuelta y la v en la altura. */
const geoTorno = (clave: string, pts: P2[], lados = 32, uvPropia = false, suave = true) => memo(`mae:t${clave}`, () => {
  const g = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(Math.max(0.0001, r), z)), lados).rotateX(PI / 2);
  if (uvPropia) {
    const p = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    const z0 = pts[0][1], z1 = pts[pts.length - 1][1];
    for (let i = 0; i < p.count; i++) uv.setY(i, (p.getZ(i) - z0) / Math.max(1e-6, z1 - z0));
  }
  const h = hornear(suave ? g : g, {uv: !uvPropia});
  if (!suave) h.computeVertexNormals();
  return h;
});
const torno = (g: THREE.Object3D, m: THREE.Material, clave: string, pts: P2[], x = 0, y = 0, z = 0, lados = 32, uvPropia = false) =>
  malla(g, geoTorno(clave, pts, lados, uvPropia), m, x, y, z);

/** Contorno en planta (x, y) extruido hacia arriba `h` metros, con huecos opcionales. */
const forma = (contorno: P2[], huecos: P2[][] = []) => {
  const s = new THREE.Shape(contorno.map(([a, b]) => new THREE.Vector2(a, b)));
  for (const h of huecos) s.holes.push(new THREE.Path(h.map(([a, b]) => new THREE.Vector2(a, b))));
  return s;
};
const geoExtr = (clave: string, contorno: P2[], h: number, huecos: P2[][] = [], bisel = 0) => memo(`mae:e${clave}`, () => {
  const geo = new THREE.ExtrudeGeometry(forma(contorno, huecos), {depth: h - 2 * bisel, bevelEnabled: bisel > 0, bevelThickness: bisel,
    bevelSize: bisel * 0.8, bevelSegments: 2, curveSegments: 24});
  geo.translate(0, 0, bisel);
  return hornear(bisel > 0 ? toCreasedNormals(geo, 0.6) : geo);
});
const extr = (g: THREE.Object3D, m: THREE.Material, clave: string, contorno: P2[], h: number, x = 0, y = 0, z = 0, huecos: P2[][] = [],
  bisel = 0) => malla(g, geoExtr(clave, contorno, h, huecos, bisel), m, x, y, z);

/** Perfil en el plano (x, z) extruido a lo largo de y (grosor centrado): fachadas con arcos, frontones. */
const geoPerfilXZ = (clave: string, contorno: P2[], grosor: number, huecos: P2[][] = []) => memo(`mae:px${clave}`, () => {
  const geo = new THREE.ExtrudeGeometry(forma(contorno, huecos), {depth: grosor, bevelEnabled: false, curveSegments: 16});
  geo.rotateX(PI / 2).translate(0, grosor / 2, 0);
  return hornear(geo);
});
const perfilXZ = (g: THREE.Object3D, m: THREE.Material, clave: string, contorno: P2[], grosor: number, x = 0, y = 0, z = 0,
  huecos: P2[][] = [], giro = 0) => {
  const o = malla(g, geoPerfilXZ(clave, contorno, grosor, huecos), m, x, y, z);
  o.rotation.z = giro;
  return o;
};

/** Contorno de un hueco de arco (medio punto u ojival) de ancho w y altura total h, centrado en c sobre z0. */
const arco = (c: number, z0: number, w: number, h: number, ojival = false, n = 14): P2[] => {
  const r = w / 2;
  const pts: P2[] = [[c - r, z0], [c + r, z0]];
  if (!ojival) {
    const zA = z0 + h - r;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * PI;
      pts.push([c + Math.cos(a) * r, zA + Math.sin(a) * r]);
    }
  } else {
    // Ojiva equilátera: dos arcos de radio w con centro en el arranque contrario.
    const zA = z0 + h - w * 0.866;
    for (let i = 0; i <= n; i++) pts.push([c - r + Math.cos((i / n) * PI / 3) * w, zA + Math.sin((i / n) * PI / 3) * w]);
    for (let i = 1; i <= n; i++) pts.push([c + r + Math.cos(PI * 2 / 3 + (i / n) * PI / 3) * w, zA + Math.sin(PI * 2 / 3 + (i / n) * PI / 3) * w]);
  }
  return pts;
};

/**
 * Sólido por secciones horizontales (todas con el mismo número de vértices, convexas, en sentido antihorario):
 * rascacielos ahusados, obeliscos, torres retorcidas. Tapas en abanico.
 */
const geoLoft = (clave: string, niveles: {z: number; pts: P2[]}[], tapas = true, suave = false) => memo(`mae:l${clave}`, () => {
  const pos: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => pos.push(...a, ...b, ...c);
  const n = niveles[0].pts.length;
  for (let j = 0; j + 1 < niveles.length; j++) {
    const A = niveles[j], B = niveles[j + 1];
    for (let i = 0; i < n; i++) {
      const i2 = (i + 1) % n;
      const a = [A.pts[i][0], A.pts[i][1], A.z], b = [A.pts[i2][0], A.pts[i2][1], A.z];
      const c = [B.pts[i2][0], B.pts[i2][1], B.z], d = [B.pts[i][0], B.pts[i][1], B.z];
      tri(a, b, c);
      tri(a, c, d);
    }
  }
  if (tapas) {
    const T = niveles[niveles.length - 1], B = niveles[0];
    for (let i = 1; i + 1 < n; i++) {
      tri([T.pts[0][0], T.pts[0][1], T.z], [T.pts[i][0], T.pts[i][1], T.z], [T.pts[i + 1][0], T.pts[i + 1][1], T.z]);
      tri([B.pts[0][0], B.pts[0][1], B.z], [B.pts[i + 1][0], B.pts[i + 1][1], B.z], [B.pts[i][0], B.pts[i][1], B.z]);
    }
  }
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  if (suave) geo = toCreasedNormals(geo, 0.5);
  return hornear(geo, {rampa: 30});
});
const loft = (g: THREE.Object3D, m: THREE.Material, clave: string, niveles: {z: number; pts: P2[]}[], x = 0, y = 0, z = 0) =>
  malla(g, geoLoft(clave, niveles), m, x, y, z);

/** Rectángulo (w × l) como sección de loft, centrado. */
const rect = (w: number, l: number, cx = 0, cy = 0): P2[] => [[cx - w / 2, cy - l / 2], [cx + w / 2, cy - l / 2], [cx + w / 2, cy + l / 2],
  [cx - w / 2, cy + l / 2]];
/** Polígono regular de n lados y radio r (circunscrito). */
const poli = (n: number, r: number, fase = 0, sx = 1, sy = 1): P2[] =>
  Array.from({length: n}, (_, i) => [Math.cos(fase + (i / n) * PI * 2) * r * sx, Math.sin(fase + (i / n) * PI * 2) * r * sy] as P2);

/**
 * Varillas de sección cuadrada entre pares de puntos, todas en una sola geometría (tirantes, péndolas, radios,
 * celosías): miles de barras en una llamada de dibujo.
 */
const geoVarillas = (segs: [THREE.Vector3, THREE.Vector3][], r: number) => {
  const pos: number[] = [];
  const nor: number[] = [];
  const up = V(0, 0, 1);
  for (const [a, b] of segs) {
    const d = V().subVectors(b, a);
    if (d.lengthSq() < 1e-8) continue;
    d.normalize();
    const e1 = V().crossVectors(d, Math.abs(d.z) > 0.9 ? V(1, 0, 0) : up).normalize();
    const e2 = V().crossVectors(d, e1).normalize();
    const esq = [e1.clone().add(e2), e1.clone().sub(e2), e1.clone().negate().sub(e2), e1.clone().negate().add(e2)].map((v) => v.multiplyScalar(r));
    for (let k = 0; k < 4; k++) {
      const p0 = esq[k], p1 = esq[(k + 1) % 4];
      const n = p0.clone().add(p1).normalize();
      const q = [a.clone().add(p0), a.clone().add(p1), b.clone().add(p1), b.clone().add(p0)];
      for (const idx of [0, 1, 2, 0, 2, 3]) {
        pos.push(q[idx].x, q[idx].y, q[idx].z);
        nor.push(n.x, n.y, n.z);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return hornear(geo, {ao: 0.85, rampa: 40, manchas: 0});
};
const varillas = (g: THREE.Object3D, m: THREE.Material, segs: [THREE.Vector3, THREE.Vector3][], r: number) =>
  segs.length ? malla(g, geoVarillas(segs, r), m) : undefined;

/** Tubo suave por una lista de puntos (cables, aristas curvas). */
const tubo = (g: THREE.Object3D, m: THREE.Material, pts: THREE.Vector3[], r: number, radial = 8, tramos = 0) =>
  malla(g, hornear(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), tramos || Math.max(8, pts.length * 3), r, radial, false),
    {uv: false, ao: 0.9, manchas: 0}), m);

/** Banda entre dos polilíneas (misma longitud): u de 0 a 1 entre ellas, v dada por punto. Caras de celosía, muros curvos. */
const geoBanda = (izq: THREE.Vector3[], der: THREE.Vector3[], v: number[], u1 = 1) => {
  const pos: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i + 1 < izq.length; i++) {
    const q = [izq[i], der[i], der[i + 1], izq[i + 1]];
    const t = [[0, v[i]], [u1, v[i]], [u1, v[i + 1]], [0, v[i + 1]]];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(q[k].x, q[k].y, q[k].z);
      uv.push(t[k][0], t[k][1]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return hornear(geo, {uv: false, ao: 0.8, rampa: 30, manchas: 0.04});
};

/**
 * Muro vertical a lo largo de una curva en planta (lista de puntos [x, y]) desde z0 con altura alto(i) en cada punto;
 * u = metros recorridos / paso, v = (z - z0) / H. Para fachadas curvas con textura propia (arcadas del Coliseo).
 */
const geoMuroCurvo = (pts: P2[], z0: number, alto: (i: number) => number, H: number, paso: number) => {
  let s = 0;
  const pos: number[] = [], uv: number[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const d = Math.hypot(bx - ax, by - ay);
    const ha = alto(i), hb = alto(i + 1);
    const q = [[ax, ay, z0], [bx, by, z0], [bx, by, z0 + hb], [ax, ay, z0 + ha]];
    const t = [[s / paso, 0], [(s + d) / paso, 0], [(s + d) / paso, hb / H], [s / paso, ha / H]];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(...q[k]);
      uv.push(t[k][0], t[k][1]);
    }
    s += d;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return hornear(geo, {uv: false, ao: 0.7, rampa: 20});
};

/** Puntos de una elipse (semiejes a, b) entre los ángulos t0 y t1 (radianes, antihorario). */
const elipse = (a: number, b: number, t0: number, t1: number, n: number, cx = 0, cy = 0): P2[] =>
  Array.from({length: n + 1}, (_, i) => {
    const t = t0 + (t1 - t0) * (i / n);
    return [cx + Math.cos(t) * a, cy + Math.sin(t) * b] as P2;
  });

/** Anillo plano (corona elíptica) entre dos elipses, en z; para forjados, cornisas y gradas. */
const geoCorona = (a0: number, b0: number, a1: number, b1: number, z0: number, z1: number, t0: number, t1: number, n: number) => {
  const izq = elipse(a0, b0, t0, t1, n).map(([x, y]) => V(x, y, z0));
  const der = elipse(a1, b1, t0, t1, n).map(([x, y]) => V(x, y, z1));
  const v = izq.map((_, i) => i * 0.5);
  return geoBanda(izq, der, v, 1);
};

/** Columnas iguales (instancias) en una lista de posiciones [x, y, z]. */
const columnas = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, lugares: number[][]) => repetir(g, geo, m, lugares);

/**
 * Columna clásica de revolución: basa, fuste con éntasis y capitel (dórico: equino y ábaco; jónico/corintio: campana).
 * Radio inferior r, altura total h.
 */
const geoColumna = (r: number, h: number, orden: 'dorico' | 'jonico' | 'corintio' = 'dorico', lados = 16) =>
  memo(`mae:col${r}|${h}|${orden}|${lados}`, () => {
    const pts: P2[] = [];
    if (orden !== 'dorico') pts.push([r * 1.35, 0], [r * 1.35, h * 0.025], [r * 1.18, h * 0.04], [r * 1.05, h * 0.055]);
    else pts.push([r, 0]);
    const f0 = orden === 'dorico' ? 0 : h * 0.06;
    const f1 = h * (orden === 'dorico' ? 0.9 : 0.87);
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      pts.push([r * (1 - 0.18 * t * t + 0.03 * Math.sin(t * PI)), f0 + (f1 - f0) * t]);
    }
    if (orden === 'dorico') pts.push([r * 0.86, h * 0.92], [r * 1.18, h * 0.955], [r * 1.3, h * 0.96], [r * 1.3, h], [0, h]);
    else pts.push([r * 0.9, h * 0.89], [r * 1.12, h * 0.95], [r * 1.38, h * 0.965], [r * 1.38, h], [0, h]);
    const geo = new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), lados).rotateX(PI / 2);
    // Estrías: la v sube por el fuste y la u da la vuelta (textura de estrías verticales).
    return hornear(geo, {uv: false, ao: 0.62, rampa: h * 0.4});
  });

/** Columnas a lo largo de un segmento (n columnas de a a b, extremos incluidos). */
const filaCol = (a: P2, b: P2, n: number, z: number): number[][] =>
  Array.from({length: n}, (_, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z];
  });

/** Frontón triangular (perfil x-z) de ancho w, altura h, fondo l, sobre z, mirando a ±y. */
const fronton = (g: THREE.Object3D, m: THREE.Material, w: number, h: number, l: number, x: number, y: number, z: number, giro = 0) =>
  perfilXZ(g, m, `front${w}|${h}|${l}`, [[-w / 2, 0], [w / 2, 0], [0, h]], l, x, y, z, [], giro);

/** Tejado a dos aguas (perfil y-z extruido en x) de ancho w (x), fondo l (y), altura h, sobre z. */
const tejado2 = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number, giro = 0) => {
  const o = perfilXZ(g, m, `tej${w}|${l}|${h}`, [[-l / 2, 0], [l / 2, 0], [0, h]], w, x, y, z);
  o.rotation.z = PI / 2 + giro;
  return o;
};

/** Normaliza a dimensión mayor = 1, base en z = 0 y planta centrada. Guarda las medidas reales en userData. */
const normalizar = (g: THREE.Group, datos: Record<string, unknown> = {}) => {
  g.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(g);
  const t = bb.getSize(V());
  const mayor = Math.max(t.x, t.y, t.z);
  const c = bb.getCenter(V());
  g.position.set(-c.x, -c.y, -bb.min.z);
  const n = new THREE.Group();
  const esc = new THREE.Group();
  esc.scale.setScalar(1 / mayor);
  esc.add(g);
  n.add(esc);
  Object.assign(n.userData, {metros: [+t.x.toFixed(1), +t.y.toFixed(1), +t.z.toFixed(1)], tipo: 'monumento', ...datos});
  return n;
};

// ── Texturas de lienzo (compartidas, con semilla fija) ───────────────────────────

const rgba = (r: number, g: number, b: number, a: number) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

/** Sillería: hiladas de sillares con juntas, variación de tono por pieza, poros y churretes de lluvia (casi blanca). */
const texSillar = (clave: string, hiladas: number, porHilada: number, junta = 0.22, contraste = 0.1, semilla = 3) =>
  lienzo(`mae:sillar${clave}`, 512, 512, (c, w, h) => {
    const r = azar(semilla);
    c.fillStyle = '#E9E6E0';
    c.fillRect(0, 0, w, h);
    const hh = h / hiladas;
    for (let f = 0; f < hiladas; f++) {
      const bw = w / porHilada;
      const off = (f % 2) * bw * 0.5;
      for (let k = -1; k <= porHilada; k++) {
        const x = k * bw + off + (r() - 0.5) * bw * 0.15;
        const v = 1 - contraste + r() * contraste * 2;
        c.fillStyle = rgba(236 * v, 232 * v, 224 * v, 1);
        c.fillRect(x, f * hh, bw, hh);
        c.fillStyle = `rgba(80,72,62,${junta})`;
        c.fillRect(x, f * hh, 2, hh);
      }
      c.fillStyle = `rgba(80,72,62,${junta * 1.2})`;
      c.fillRect(0, f * hh, w, 2);
      c.fillStyle = 'rgba(255,255,255,0.18)';
      c.fillRect(0, f * hh + 2, w, 1);
    }
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = r() < 0.5 ? `rgba(70,62,52,${r() * 0.12})` : `rgba(255,255,255,${r() * 0.12})`;
      c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
    // Churretes: la lluvia oscurece bajo las juntas.
    for (let i = 0; i < 40; i++) {
      const x = r() * w;
      const y = r() * h;
      const gr = c.createLinearGradient(0, y, 0, y + 60 + r() * 120);
      gr.addColorStop(0, 'rgba(60,55,50,0.10)');
      gr.addColorStop(1, 'rgba(60,55,50,0)');
      c.fillStyle = gr;
      c.fillRect(x, y, 3 + r() * 6, 180);
    }
  });

/** Mármol: fondo cálido casi blanco, vetas grises finas y pátina. */
const texMarmol = () => lienzo('mae:marmol', 512, 512, (c, w, h) => {
  const r = azar(11);
  c.fillStyle = '#F2EFE8';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    c.strokeStyle = `rgba(120,115,108,${0.05 + r() * 0.12})`;
    c.lineWidth = 0.6 + r() * 1.6;
    c.beginPath();
    let x = r() * w, y = r() * h;
    c.moveTo(x, y);
    for (let k = 0; k < 12; k++) {
      x += (r() - 0.3) * 60;
      y += (r() - 0.5) * 40;
      c.lineTo(x, y);
    }
    c.stroke();
  }
  for (let f = 0; f < 6; f++) {
    c.fillStyle = 'rgba(90,82,70,0.16)';
    c.fillRect(0, (f * h) / 6, w, 1.5);
  }
  for (let i = 0; i < 6000; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '110,100,85'},${r() * 0.08})`;
    c.fillRect(r() * w, r() * h, 2, 2);
  }
});

/** Ladrillo rojo con llagas claras (Kremlin, contrafuertes del Coliseo). */
const texLadrillo = (clave = 'rojo', base = [168, 64, 48]) => lienzo(`mae:ladrillo${clave}`, 512, 512, (c, w, h) => {
  const r = azar(21);
  c.fillStyle = '#D9CDBA';
  c.fillRect(0, 0, w, h);
  const fh = h / 32;
  const bw = w / 8;
  for (let f = 0; f < 32; f++) {
    for (let k = -1; k < 9; k++) {
      const v = 0.82 + r() * 0.3;
      c.fillStyle = rgba(base[0] * v, base[1] * v, base[2] * v, 1);
      c.fillRect(k * bw + (f % 2) * bw / 2 + 1.5, f * fh + 1.5, bw - 3, fh - 3);
    }
  }
  for (let i = 0; i < 4000; i++) {
    c.fillStyle = `rgba(40,20,15,${r() * 0.12})`;
    c.fillRect(r() * w, r() * h, 2, 2);
  }
});

/** Pátina de cobre (verdete): verde agua con churretes más claros y manchas de bronce. */
const texCobre = () => lienzo('mae:cobre', 512, 512, (c, w, h) => {
  const r = azar(31);
  c.fillStyle = '#74B49C';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 220; i++) {
    const x = r() * w;
    const gr = c.createLinearGradient(0, 0, 0, h);
    const cl = r() < 0.6 ? '150,210,190' : '60,120,100';
    gr.addColorStop(0, `rgba(${cl},0)`);
    gr.addColorStop(r(), `rgba(${cl},${0.1 + r() * 0.2})`);
    gr.addColorStop(1, `rgba(${cl},0)`);
    c.fillStyle = gr;
    c.fillRect(x, 0, 2 + r() * 8, h);
  }
  for (let i = 0; i < 300; i++) {
    c.fillStyle = `rgba(${r() < 0.8 ? '70,90,70' : '120,85,55'},${r() * 0.2})`;
    c.beginPath();
    c.arc(r() * w, r() * h, 1 + r() * 5, 0, PI * 2);
    c.fill();
  }
});

/** Cubierta metálica de junta alzada (plomo, zinc, pizarra): bandas verticales finas (casi blanca). */
const texCubierta = () => lienzo('mae:cubierta', 256, 256, (c, w, h) => {
  const r = azar(41);
  c.fillStyle = '#E4E6E8';
  c.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) {
    c.fillStyle = 'rgba(40,45,50,0.35)';
    c.fillRect(x, 0, 2, h);
    c.fillStyle = 'rgba(255,255,255,0.4)';
    c.fillRect(x + 2, 0, 1, h);
  }
  for (let i = 0; i < 3000; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '50,55,60'},${r() * 0.1})`;
    c.fillRect(r() * w, r() * h, 2, 2);
  }
});

/** Celosía de hierro roblonado: marco, cruz de San Andrés y celosía secundaria; fondo transparente (alphaTest). */
const texCelosia = () => lienzo('mae:celosia', 256, 256, (c, w, h) => {
  c.clearRect(0, 0, w, h);
  c.strokeStyle = '#FFFFFF';
  c.lineCap = 'square';
  const linea = (x0: number, y0: number, x1: number, y1: number, a: number) => {
    c.lineWidth = a;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    c.stroke();
  };
  // Celosía secundaria fina (rombos) dentro de los montantes.
  c.strokeStyle = 'rgba(235,235,235,1)';
  for (let k = -8; k <= 8; k++) {
    linea(k * 32, 0, k * 32 + h, h, 3);
    linea(k * 32, h, k * 32 + h, 0, 3);
  }
  c.strokeStyle = '#FFFFFF';
  linea(0, 0, w, h, 13);
  linea(w, 0, 0, h, 13);
  linea(0, h / 2, w, h / 2, 9);
  c.lineWidth = 22;
  c.strokeRect(0, 0, w, h);
});

/** Viga de celosía Warren (triángulos) para tableros de puentes y pasarelas; transparente entre barras. */
const texWarren = () => lienzo('mae:warren', 256, 128, (c, w, h) => {
  c.clearRect(0, 0, w, h);
  c.strokeStyle = '#FFFFFF';
  c.lineWidth = 12;
  c.strokeRect(0, 6, w, h - 12);
  c.lineWidth = 9;
  c.beginPath();
  for (let k = 0; k <= 4; k++) {
    c.moveTo(k * w / 4, h);
    c.lineTo(k * w / 4 + w / 8, 0);
    c.lineTo(k * w / 4 + w / 4, h);
  }
  c.stroke();
  c.lineWidth = 5;
  for (let k = 0; k <= 4; k++) {
    c.beginPath();
    c.moveTo(k * w / 4 + w / 8, 0);
    c.lineTo(k * w / 4 + w / 8, h);
    c.stroke();
  }
});

type OpcVentanas = {muro: string; cielo: string; suelo: string; marco: string; cols: number; filas: number; hu: number; hv: number;
  alfeizar: number; enjuta?: string; bandas?: number; colorBanda?: string; semilla?: number; verticales?: boolean};
/**
 * Fachada de ventanas: `cols` módulos × `filas` plantas por tesela. El cristal lleva un reflejo de cielo horneado
 * (claro arriba, oscuro abajo) para que se lea aun sin mapa de entorno. `verticales` une las ventanas en franjas
 * (rascacielos art déco: pilares de piedra continuos y enjutas metálicas).
 */
const texVentanas = (clave: string, o: OpcVentanas) => lienzo(`mae:v${clave}`, 512, 512, (c, w, h) => {
  const r = azar(o.semilla ?? 5);
  c.fillStyle = o.muro;
  c.fillRect(0, 0, w, h);
  const mw = w / o.cols, mh = h / o.filas;
  for (let f = 0; f < o.filas; f++) {
    for (let k = 0; k < o.cols; k++) {
      const x = k * mw + mw * (1 - o.hu) / 2;
      const y = f * mh + mh * (1 - o.hv - o.alfeizar);
      const ww = mw * o.hu, hh = mh * o.hv;
      const gr = c.createLinearGradient(0, y, 0, y + hh);
      const t = r() * 0.25;
      gr.addColorStop(0, o.cielo);
      gr.addColorStop(0.55 + t, o.suelo);
      gr.addColorStop(1, o.suelo);
      c.fillStyle = gr;
      c.fillRect(x, y, ww, hh);
      if (o.enjuta) {
        c.fillStyle = o.enjuta;
        c.fillRect(x, y + hh, ww, mh * o.alfeizar + mh * (1 - o.hv - o.alfeizar));
        c.fillStyle = 'rgba(255,255,255,0.15)';
        c.fillRect(x, y + hh, ww, 1);
      }
      c.strokeStyle = o.marco;
      c.lineWidth = 1.5;
      c.strokeRect(x, y, ww, hh);
      if (r() < 0.25) {
        c.fillStyle = `rgba(255,250,235,${0.05 + r() * 0.1})`;
        c.fillRect(x + 1, y + 1, ww - 2, hh * 0.4);
      }
    }
    if (o.bandas && f % o.bandas === 0) {
      c.fillStyle = o.colorBanda ?? 'rgba(0,0,0,0.2)';
      c.fillRect(0, f * mh, w, mh * 0.12);
    }
  }
  for (let i = 0; i < 2500; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '40,40,40'},${r() * 0.05})`;
    c.fillRect(r() * w, r() * h, 2, 2);
  }
});

/** Hierba y tierra para explanadas y céspedes. */
const texHierba = () => lienzo('mae:hierba', 256, 256, (c, w, h) => {
  const r = azar(51);
  c.fillStyle = '#7E9C5A';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? '160,190,110' : '60,85,40'},${r() * 0.25})`;
    c.fillRect(r() * w, r() * h, 2, 2);
  }
});

/** Roca caliza con grietas y vegetación rala (Acrópolis, Corcovado, isla). */
const texRoca = () => lienzo('mae:roca', 512, 512, (c, w, h) => {
  const r = azar(61);
  c.fillStyle = '#B9AD98';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? '220,210,190' : '110,98,80'},${0.08 + r() * 0.16})`;
    c.beginPath();
    c.ellipse(r() * w, r() * h, 4 + r() * 30, 3 + r() * 14, r() * PI, 0, PI * 2);
    c.fill();
  }
  c.strokeStyle = 'rgba(70,60,48,0.35)';
  for (let i = 0; i < 60; i++) {
    c.lineWidth = 0.8 + r() * 1.5;
    c.beginPath();
    let x = r() * w, y = r() * h;
    c.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += (r() - 0.5) * 50;
      y += r() * 40;
      c.lineTo(x, y);
    }
    c.stroke();
  }
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(${90 + r() * 30 | 0},${110 + r() * 30 | 0},${60 + r() * 20 | 0},${0.3 + r() * 0.3})`;
    c.beginPath();
    c.arc(r() * w, r() * h, 2 + r() * 6, 0, PI * 2);
    c.fill();
  }
});

/** Estrías verticales de columna (la u da la vuelta: 20 estrías). */
const texEstrias = () => lienzo('mae:estrias', 256, 64, (c, w, h) => {
  c.fillStyle = '#F4F1EA';
  c.fillRect(0, 0, w, h);
  for (let k = 0; k < 20; k++) {
    const x = (k * w) / 20;
    const gr = c.createLinearGradient(x, 0, x + w / 20, 0);
    gr.addColorStop(0, 'rgba(90,80,65,0.32)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.1)');
    gr.addColorStop(1, 'rgba(90,80,65,0.32)');
    c.fillStyle = gr;
    c.fillRect(x, 0, w / 20, h);
  }
});

// ── Materiales ───────────────────────────────────────────────────────────────────

/** Copia de una textura con su repetición en metros (las UV horneadas están en metros). */
const enMetros = (t: THREE.Texture, tu: number, tv = tu) => {
  const k = t.clone();
  k.repeat.set(1 / tu, 1 / tv);
  k.needsUpdate = true;
  return k;
};

/** Piedra de sillería del color dado (tesela de `tesela` metros, 8 hiladas). */
const piedra = (color: string, tesela = 6, rug = 0.86, hiladas = 8, porHilada = 4, semilla = 3) =>
  mat(`pie${color}|${tesela}|${hiladas}|${porHilada}`, () => {
    const t = enMetros(texSillar(`${hiladas}|${porHilada}|${semilla}`, hiladas, porHilada, 0.22, 0.08, semilla), tesela);
    return new THREE.MeshStandardMaterial({color, map: t, bumpMap: t, bumpScale: 1.2, roughness: rug, vertexColors: true});
  });
const marmol = (color = '#F1EBDD', tesela = 5) => mat(`mar${color}|${tesela}`, () => {
  const t = enMetros(texMarmol(), tesela);
  return new THREE.MeshStandardMaterial({color, map: t, bumpMap: t, bumpScale: 0.6, roughness: 0.55, vertexColors: true});
});
const ladrillo = (color = '#FFFFFF', tesela = 4, clave = 'rojo', base = [168, 64, 48]) => mat(`lad${color}|${tesela}|${clave}`, () => {
  const t = enMetros(texLadrillo(clave, base), tesela);
  return new THREE.MeshStandardMaterial({color, map: t, bumpMap: t, bumpScale: 1, roughness: 0.9, vertexColors: true});
});
const cobre = (tesela = 8) => mat(`cob${tesela}`, () => {
  const t = enMetros(texCobre(), tesela);
  return new THREE.MeshStandardMaterial({color: '#FFFFFF', map: t, roughness: 0.55, metalness: 0.35, vertexColors: true});
});
/** Cobre de UV propia (tornos): tesela en vueltas y alturas. */
const cobreUV = (ru = 2, rv = 1) => mat(`cobuv${ru}|${rv}`, () => {
  const t = texCobre().clone();
  t.repeat.set(ru, rv);
  t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({color: '#FFFFFF', map: t, roughness: 0.55, metalness: 0.35, vertexColors: true});
});
const cubierta = (color: string, tesela = 4, metal = 0.5) => mat(`cub${color}|${tesela}`, () => {
  const t = enMetros(texCubierta(), tesela);
  return new THREE.MeshStandardMaterial({color, map: t, bumpMap: t, bumpScale: 0.8, roughness: 0.5, metalness: metal, vertexColors: true});
});
const std = (color: string, rug = 0.8, metal = 0) => mat(`s${color}|${rug}|${metal}`, () =>
  new THREE.MeshStandardMaterial({color, roughness: rug, metalness: metal, vertexColors: true}));
const acero = (color: string, rug = 0.45) => mat(`ac${color}|${rug}`, () =>
  new THREE.MeshPhysicalMaterial({color, roughness: rug, metalness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.4, vertexColors: true}));
const dorado = () => mat('oro', () => new THREE.MeshPhysicalMaterial({color: '#E2B85A', roughness: 0.28, metalness: 0.9, clearcoat: 0.4,
  vertexColors: true}));
const inox = () => mat('inox', () => new THREE.MeshPhysicalMaterial({color: '#D9DEE2', roughness: 0.18, metalness: 0.95, clearcoat: 0.6,
  vertexColors: true}));
/** Celosía metálica con huecos (alphaTest también en la sombra). Las UV de la pieza dan el tamaño del módulo. */
const celosia = (color: string, rx = 1, ry = 1) => mat(`cel${color}|${rx}|${ry}`, () => {
  const t = texCelosia().clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({color, map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4,
    vertexColors: true});
});
const warren = (color: string, metros: number, alto = 1) => mat(`war${color}|${metros}|${alto}`, () => {
  const t = texWarren().clone();
  t.repeat.set(1 / metros, alto);
  t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({color, map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.4,
    vertexColors: true});
});
const ventanas = (clave: string, o: OpcVentanas, modU: number, modV: number, rug = 0.3, metal = 0.25) => mat(`ven${clave}`, () => {
  const t = enMetros(texVentanas(clave, o), o.cols * modU, o.filas * modV);
  // userData.ventanas: fachada con vanos (src/hitos3d.ts le enciende las ventanas de noche).
  return Object.assign(new THREE.MeshPhysicalMaterial({map: t, roughness: rug, metalness: metal, clearcoat: 0.5, clearcoatRoughness: 0.2,
    vertexColors: true}), {userData: {ventanas: true}});
});
const vidrio = (color = '#6F8FA6', opacidad = 0.55) => mat(`vid${color}|${opacidad}`, () => new THREE.MeshPhysicalMaterial({color,
  roughness: 0.05, metalness: 0.3, transparent: true, opacity: opacidad, clearcoat: 1, envMapIntensity: 1.5, vertexColors: true,
  side: THREE.DoubleSide, depthWrite: false}));
const hierba = () => mat('hierba', () => {
  const t = enMetros(texHierba(), 12);
  return new THREE.MeshStandardMaterial({color: '#FFFFFF', map: t, roughness: 0.95, vertexColors: true});
});
const roca = (color = '#FFFFFF', tesela = 40) => mat(`roca${color}|${tesela}`, () => {
  const t = enMetros(texRoca(), tesela);
  return new THREE.MeshStandardMaterial({color, map: t, bumpMap: t, bumpScale: 2, roughness: 0.95, vertexColors: true});
});
/** Fuste estriado (columnas clásicas): la textura da la vuelta una vez y sube una vez. */
const estriado = (color: string) => mat(`est${color}`, () => new THREE.MeshStandardMaterial({color, map: texEstrias(), bumpMap: texEstrias(),
  bumpScale: 2, roughness: 0.6, vertexColors: true}));
const agua = () => mat('agua', () => new THREE.MeshPhysicalMaterial({color: '#4E7E96', roughness: 0.08, metalness: 0.1, clearcoat: 1,
  vertexColors: true}));

// ── Utilidades de monumento ──────────────────────────────────────────────────────

/** Triángulos sueltos (x, y, z por vértice) con normales planas: caras talladas que el loft no resuelve. */
const geoTris = (clave: string, f: () => number[], suave = false) => memo(`mae:tr${clave}`, () => {
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(f(), 3));
  geo.computeVertexNormals();
  if (suave) geo = toCreasedNormals(geo, 0.5);
  return hornear(geo, {rampa: 30});
});

/** Pirámide de base rectangular w × l y altura h (cubiertas, pirámides de cristal, tejados de torre). */
const piramide = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number) =>
  malla(g, geoTris(`pir${w}|${l}|${h}`, () => {
    const b = [[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l / 2], [-w / 2, l / 2]];
    const t: number[] = [];
    for (let i = 0; i < 4; i++) {
      const p = b[i], q = b[(i + 1) % 4];
      t.push(p[0], p[1], 0, q[0], q[1], 0, 0, 0, h);
    }
    return t;
  }), m, x, y, z);

/** Cúpula de revolución: casquete elíptico de radio R y flecha H (más un tambor de `tambor` metros). */
const cupulaPts = (R: number, H: number, tambor = 0, n = 14): P2[] => {
  const pts: P2[] = [[R, 0]];
  if (tambor) pts.push([R, tambor]);
  for (let i = 1; i <= n; i++) {
    const t = (i / n) * PI / 2;
    pts.push([Math.cos(t) * R, tambor + Math.sin(t) * H]);
  }
  return pts;
};

/** Bulbo ruso (cebolla): radio de cuello r0, panza R, alto H; acaba en punta. */
const bulboPts = (r0: number, R: number, H: number, n = 18): P2[] => {
  const pts: P2[] = [[r0, 0]];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    // Panza al 35 % de la altura y punta cóncava (la cebolla «se estira» arriba).
    const r = t < 0.35 ? r0 + (R - r0) * Math.sin((t / 0.35) * PI / 2) : R * Math.pow(Math.cos(((t - 0.35) / 0.65) * PI / 2), 1.6);
    pts.push([Math.max(0.01, r), t * H]);
  }
  return pts;
};

/** Anillo de n posiciones [x, y, z, giro] en un círculo (o elipse) de radio r. */
const anillo = (n: number, r: number, z: number, fase = 0, ry = r, cx = 0, cy = 0): number[][] =>
  Array.from({length: n}, (_, i) => {
    const a = fase + (i / n) * PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry, z, a];
  });

/** Catenaria aproximada (parábola) entre dos puntos con flecha f bajo la cuerda: cables de puentes colgantes. */
const parabola = (a: THREE.Vector3, b: THREE.Vector3, f: number, n = 24) =>
  Array.from({length: n + 1}, (_, i) => {
    const t = i / n;
    return a.clone().lerp(b, t).setZ(a.z + (b.z - a.z) * t - 4 * f * t * (1 - t));
  });

/** Material que brilla de noche (ventanas, fanales): convención userData.luzNoche de las piezas civiles. */
const luminoso = (m: THREE.MeshStandardMaterial, color: string, noche = 0.9) => {
  m.emissive = new THREE.Color(color);
  m.emissiveIntensity = 0;
  m.userData.luzNoche = noche;
  m.userData.luzDia = 0;
  return m;
};

// ── Texturas propias de monumento ────────────────────────────────────────────────

/** Esfera de reloj victoriana (Big Ben): opal blanco, cifras romanas, aro dorado y agujas. */
const texReloj = () => lienzo('mae:reloj', 256, 256, (c, w, h) => {
  c.fillStyle = '#2B2A26';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#C9A24A';
  c.beginPath();
  c.arc(w / 2, h / 2, w * 0.47, 0, PI * 2);
  c.fill();
  c.fillStyle = '#F4EEDC';
  c.beginPath();
  c.arc(w / 2, h / 2, w * 0.42, 0, PI * 2);
  c.fill();
  c.strokeStyle = '#1D1B18';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * PI * 2;
    c.lineWidth = i % 5 === 0 ? 7 : 2;
    const r0 = i % 5 === 0 ? 0.31 : 0.37;
    c.beginPath();
    c.moveTo(w / 2 + Math.cos(a) * w * r0, h / 2 + Math.sin(a) * h * r0);
    c.lineTo(w / 2 + Math.cos(a) * w * 0.41, h / 2 + Math.sin(a) * h * 0.41);
    c.stroke();
  }
  c.lineCap = 'round';
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(w / 2, h / 2);
  c.lineTo(w / 2 + w * 0.2, h / 2 - h * 0.1);
  c.moveTo(w / 2, h / 2);
  c.lineTo(w / 2 - w * 0.04, h / 2 - h * 0.34);
  c.stroke();
}, true);

/** Arcada romana (Coliseo): una arcada por tesela en u; en v los cuatro órdenes (toscano, jónico, corintio, ático). */
const texArcadaColiseo = () => lienzo('mae:arcadaCol', 128, 512, (c, w, h) => {
  const r = azar(71);
  c.fillStyle = '#E6DCC6';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 3000; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '110,95,70'},${r() * 0.18})`;
    c.fillRect(r() * w, r() * h, 2, 2);
  }
  // Niveles de abajo arriba (fracciones de la altura total de 48 m): 10,5 · 11,9 · 11,6 · 14 m.
  const niveles = [[0, 10.5], [10.5, 22.4], [22.4, 34], [34, 48]].map(([a, b]) => [h - (b / 48) * h, h - (a / 48) * h]);
  niveles.forEach(([y0, y1], k) => {
    const alto = y1 - y0;
    // Cornisa del nivel y semicolumna adosada.
    c.fillStyle = 'rgba(80,66,48,0.35)';
    c.fillRect(0, y0, w, alto * 0.05);
    c.fillStyle = 'rgba(255,248,230,0.45)';
    c.fillRect(0, y0 + alto * 0.05, w, alto * 0.02);
    c.fillStyle = 'rgba(255,250,235,0.35)';
    c.fillRect(0, y0, w * 0.1, alto);
    c.fillStyle = 'rgba(90,75,55,0.35)';
    c.fillRect(w * 0.1, y0, 2, alto);
    if (k < 3) {
      // Hueco del arco (transparente).
      const ax = w * 0.22, aw = w * 0.56, ab = y1 - alto * 0.02, at = y0 + alto * 0.2;
      c.save();
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = '#000000'; // opaco: destination-out borra según el alfa de la fuente
      c.beginPath();
      c.moveTo(ax, ab);
      c.lineTo(ax, at + aw / 2);
      c.arc(ax + aw / 2, at + aw / 2, aw / 2, PI, 0);
      c.lineTo(ax + aw, ab);
      c.closePath();
      c.fill();
      c.restore();
      c.strokeStyle = 'rgba(95,80,58,0.55)';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(ax + aw / 2, at + aw / 2, aw / 2 + 2, PI, 0);
      c.stroke();
    } else {
      // Ático: ventana cuadrada cada dos módulos y ménsulas.
      c.fillStyle = 'rgba(40,32,24,0.85)';
      c.fillRect(w * 0.4, y0 + alto * 0.45, w * 0.22, alto * 0.2);
      c.fillStyle = 'rgba(80,66,48,0.4)';
      c.fillRect(w * 0.45, y0 + alto * 0.08, w * 0.1, alto * 0.06);
    }
  });
});

/** Arcada de la Torre de Pisa: un arco de medio punto sobre columna por tesela (transparente en el hueco). */
const texArcadaPisa = () => lienzo('mae:arcadaPisa', 128, 256, (c, w, h) => {
  c.fillStyle = '#F2EEE4';
  c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(150,140,125,0.35)';
  for (let y = 0; y < h; y += 16) c.fillRect(0, y, w, 1);
  c.save();
  c.globalCompositeOperation = 'destination-out';
  c.fillStyle = '#000000'; // opaco: destination-out borra según el alfa de la fuente
  c.beginPath();
  c.moveTo(w * 0.1, h);
  c.lineTo(w * 0.1, h * 0.42);
  c.arc(w / 2, h * 0.42, w * 0.4, PI, 0);
  c.lineTo(w * 0.9, h);
  c.closePath();
  c.fill();
  c.restore();
  c.fillStyle = '#E9E3D6';
  c.fillRect(0, 0, w * 0.1, h);
  c.fillRect(w * 0.9, 0, w * 0.1, h);
  c.fillStyle = 'rgba(90,80,65,0.4)';
  c.fillRect(0, 0, w, h * 0.06);
});

/** Paño gótico perpendicular (Westminster): ventanas altas apuntadas en franjas, junquillos y antepechos calados. */
const texGotico = () => lienzo('mae:gotico', 256, 512, (c, w, h) => {
  const r = azar(81);
  c.fillStyle = '#EDE3CC';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 4000; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '120,100,70'},${r() * 0.12})`;
    c.fillRect(r() * w, r() * h, 2, 2);
  }
  const cols = 4, filas = 2;
  for (let f = 0; f < filas; f++) {
    for (let k = 0; k < cols; k++) {
      const x = k * w / cols + w / cols * 0.22, ww = w / cols * 0.56;
      const y0 = f * h / filas + h / filas * 0.12, y1 = (f + 1) * h / filas - h / filas * 0.12;
      c.fillStyle = '#3C4148';
      c.beginPath();
      c.moveTo(x, y1);
      c.lineTo(x, y0 + ww * 0.6);
      c.quadraticCurveTo(x, y0, x + ww / 2, y0 - ww * 0.15);
      c.quadraticCurveTo(x + ww, y0, x + ww, y0 + ww * 0.6);
      c.lineTo(x + ww, y1);
      c.fill();
      c.fillStyle = 'rgba(160,190,210,0.35)';
      c.fillRect(x + 2, y0 + ww * 0.4, ww / 2 - 3, (y1 - y0) * 0.5);
      c.fillStyle = '#EDE3CC';
      c.fillRect(x + ww / 2 - 1.5, y0 + ww * 0.1, 3, y1 - y0);
      c.fillRect(x, (y0 + y1) / 2, ww, 3);
    }
    c.fillStyle = 'rgba(95,80,58,0.4)';
    c.fillRect(0, (f + 1) * h / filas - 6, w, 6);
  }
  // Junquillos verticales entre paños.
  for (let k = 0; k <= cols; k++) {
    c.fillStyle = 'rgba(255,250,235,0.5)';
    c.fillRect(k * w / cols - 3, 0, 3, h);
    c.fillStyle = 'rgba(95,80,58,0.35)';
    c.fillRect(k * w / cols, 0, 2, h);
  }
});

/** Franjas helicoidales de las cebollas de San Basilio (colores dados; la u da la vuelta, la v sube). */
const texFranjas = (clave: string, colores: string[], vueltas = 1, rombos = false) => lienzo(`mae:franjas${clave}`, 512, 512, (c, w, h) => {
  const n = colores.length * 4;
  if (rombos) {
    const paso = w / 8;
    for (let y = 0; y < h + paso; y += paso / 2) {
      for (let x = 0; x < w + paso; x += paso) {
        c.fillStyle = colores[((y / (paso / 2)) | 0) % colores.length];
        const ox = ((y / (paso / 2)) | 0) % 2 ? paso / 2 : 0;
        c.beginPath();
        c.moveTo(x + ox, y - paso / 2);
        c.lineTo(x + ox + paso / 2, y);
        c.lineTo(x + ox, y + paso / 2);
        c.lineTo(x + ox - paso / 2, y);
        c.fill();
      }
    }
  } else {
    for (let i = -n; i < 2 * n; i++) {
      c.fillStyle = colores[((i % colores.length) + colores.length) % colores.length];
      c.beginPath();
      const x0 = (i / n) * w;
      c.moveTo(x0, h);
      c.lineTo(x0 + w / n, h);
      c.lineTo(x0 + w / n + w * vueltas, 0);
      c.lineTo(x0 + w * vueltas, 0);
      c.fill();
    }
  }
  c.strokeStyle = 'rgba(255,255,255,0.35)';
  c.lineWidth = 2;
  for (let i = 0; i < n; i++) {
    c.beginPath();
    c.moveTo((i / n) * w, h);
    c.lineTo((i / n) * w + w * vueltas, 0);
    c.stroke();
  }
});

/** Piedra de Montjuïc calada (Sagrada Família): ranuras inclinadas en hélice que dejan ver el hueco del campanario. */
const texCalado = () => lienzo('mae:calado', 256, 512, (c, w, h) => {
  const r = azar(91);
  c.fillStyle = '#E2D3B3';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 5000; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? '255,250,235' : '110,90,60'},${r() * 0.18})`;
    c.fillRect(r() * w, r() * h, 2, 2);
  }
  c.fillStyle = '#3B3128';
  for (let f = 0; f < 22; f++) {
    for (let k = 0; k < 6; k++) {
      const x = k * w / 6 + (f % 2) * w / 12, y = f * h / 22;
      c.beginPath();
      c.ellipse(x + w / 24, y + h / 44, w / 40, h / 70, -0.6, 0, PI * 2);
      c.fill();
    }
  }
  c.fillStyle = 'rgba(90,70,45,0.18)';
  for (let f = 0; f < 22; f++) c.fillRect(0, f * h / 22, w, 2);
});

/** Granito o hierro pintado sin juntas (fustes, pilas, tableros). */
const liso = (color: string, rug = 0.7, metal = 0) => std(color, rug, metal);
const reloj = () => mat('reloj', () => luminoso(new THREE.MeshStandardMaterial({map: texReloj(), roughness: 0.4, vertexColors: true}),
  '#FFE9B8', 0.8));
const arcadaColiseo = (ru: number) => mat(`arcCol${ru}`, () => {
  const t = texArcadaColiseo().clone();
  t.repeat.set(ru, 1);
  t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.92, vertexColors: true});
});
const arcadaPisa = (ru: number) => mat(`arcPisa${ru}`, () => {
  const t = texArcadaPisa().clone();
  t.repeat.set(ru, 1);
  t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, vertexColors: true});
});
const gotico = (tu = 7, tv = 14) => mat(`got${tu}|${tv}`, () => {
  const t = enMetros(texGotico(), tu, tv);
  return new THREE.MeshStandardMaterial({color: '#E9D9B6', map: t, bumpMap: t, bumpScale: 0.6, roughness: 0.85, vertexColors: true});
});
const franjas = (clave: string, colores: string[], vueltas = 1, rombos = false, ru = 1) => mat(`fr${clave}`, () => {
  const t = texFranjas(clave, colores, vueltas, rombos).clone();
  t.repeat.set(ru, 1);
  t.needsUpdate = true;
  return new THREE.MeshPhysicalMaterial({map: t, roughness: 0.35, metalness: 0.1, clearcoat: 0.6, vertexColors: true});
});
const calado = (ru = 3, rv = 2) => mat(`cal${ru}|${rv}`, () => {
  const t = texCalado().clone();
  t.repeat.set(ru, rv);
  t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({map: t, bumpMap: t, bumpScale: 1.2, roughness: 0.85, vertexColors: true});
});

// ── Nueva York ───────────────────────────────────────────────────────────────────

/**
 * Empire State Building (1931). 443,2 m con la antena; azotea 381 m (planta 102 a 373 m). Solar de 129 × 57 m
 * (424 × 187 pies). Retranqueos en las plantas 6, 21, 25, 30, 72, 81 y 85 (alturas de cada retranqueo ±3 m;
 * anchos de los cuerpos ±3 m, medidos sobre planos publicados). Caliza de Indiana con franjas verticales de ventanas y
 * enjutas de aluminio; mástil de amarre art déco y antena.
 */
const empireState = () => {
  const g = new THREE.Group();
  const fach = ventanas('esb', {muro: '#D6CCB8', cielo: '#A9BCC8', suelo: '#38434C', marco: '#7E8488', cols: 4, filas: 4, hu: 0.46,
    hv: 0.6, alfeizar: 0.22, enjuta: '#8D9396', semilla: 7}, 1.6, 3.8);
  const pie = piedra('#D9D0BE', 5, 0.85, 6, 3);
  // Basamento de 5 plantas en todo el solar, con zócalo de granito.
  caja(g, liso('#5C5650', 0.6), 129.4, 57.4, 4, 0, 0, 0);
  caja(g, fach, 129, 57, 25, 0, 0, 0);
  caja(g, pie, 130, 58, 1.2, 0, 0, 24.5);
  // Cuerpo hasta la planta 21 y 25/30, con planta en cruz (alas y patios de luz).
  caja(g, fach, 112, 44, 56, 0, 2, 25);
  caja(g, fach, 92, 52, 56, 0, 0, 25);
  caja(g, fach, 98, 38, 16, 0, 2, 81);
  caja(g, fach, 76, 46, 16, 0, 0, 81);
  caja(g, fach, 80, 36, 19, 0, 2, 97);
  caja(g, fach, 62, 44, 19, 0, 0, 97);
  // Fuste de la torre (plantas 30–72): planta en cruz con esquinas rehundidas.
  caja(g, fach, 61, 30, 159, 0, 0, 116);
  caja(g, fach, 47, 42, 159, 0, 0, 116);
  // Pilastras de esquina y pináculos de caliza que marcan la verticalidad.
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    caja(g, pie, 2.4, 2.4, 160, sx * 30.4, sy * 14.8, 116);
    caja(g, pie, 2.4, 2.4, 160, sx * 23.3, sy * 20.8, 116);
  }
  // Plantas 72–81–85.
  caja(g, fach, 47, 30, 35, 0, 0, 275);
  caja(g, fach, 38, 34, 35, 0, 0, 275);
  caja(g, fach, 38, 24, 14, 0, 0, 310);
  caja(g, fach, 30, 28, 14, 0, 0, 310);
  caja(g, pie, 32, 26, 1.5, 0, 0, 324);
  // Mástil de amarre (plantas 86–102): octógono con aletas verticales y linterna.
  const ac = acero('#B9BEC2', 0.35);
  cil(g, fach, 10.5, 9.5, 18, 0, 0, 325, 8, PI / 8);
  for (const p of anillo(8, 10.2, 325, PI / 8)) caja(g, ac, 0.9, 0.9, 20, p[0], p[1], 325);
  cil(g, pie, 11.2, 11.2, 1.2, 0, 0, 343, 8, PI / 8);
  cil(g, fach, 8.6, 7.4, 16, 0, 0, 344, 8, PI / 8);
  for (const p of anillo(8, 8.3, 344, PI / 8)) caja(g, ac, 0.7, 0.7, 17, p[0], p[1], 344);
  torno(g, ac, 'esbCupula', [[7.6, 0], [7.4, 4], [6.2, 8], [4.2, 11.5], [2.4, 13.5], [1.4, 15]], 0, 0, 360, 8);
  // Antena (1950/1985), 70 m, con anillos de servicio.
  cil(g, liso('#6C7074', 0.5, 0.6), 1.4, 0.35, 70.2, 0, 0, 373);
  for (const z of [380, 392, 404, 418]) cil(g, ac, 1.6, 1.6, 0.6, 0, 0, z, 12);
  return normalizar(g, {altura: 443.2});
};

/**
 * One World Trade Center (2014). 541,3 m con la aguja; azotea 417 m. Basamento cúbico de 61 × 61 m y 57 m de alto
 * (186 pies) con lamas de vidrio; el fuste corta las aristas del cuadrado en ocho triángulos isósceles hasta un
 * cuadrado girado 45° de 44 m de lado arriba (las caras verticales de 61 m de base y las inclinadas se alternan).
 * Aguja de 124 m (base de 7 m ±1).
 */
const oneWtc = () => {
  const g = new THREE.Group();
  const cristal = ventanas('owtc', {muro: '#9FB4C2', cielo: '#DCE7EF', suelo: '#5E7889', marco: '#B5C2CA', cols: 4, filas: 6, hu: 0.94,
    hv: 0.86, alfeizar: 0.06, semilla: 9}, 1.52, 4.1, 0.12, 0.6);
  const base = ventanas('owtcBase', {muro: '#C0C7CC', cielo: '#E2E8EC', suelo: '#93A0A8', marco: '#D9DEE1', cols: 16, filas: 2, hu: 0.5,
    hv: 0.98, alfeizar: 0.01, semilla: 4}, 0.8, 5, 0.25, 0.7);
  caja(g, liso('#4A4D50', 0.6), 62, 62, 3, 0, 0, 0);
  caja(g, base, 61, 61, 57, 0, 0, 0);
  const R = 30.5, z0 = 57, z1 = 404;
  const c: P2[] = [[R, -R], [R, R], [-R, R], [-R, -R]];
  const m: P2[] = [[R, 0], [0, R], [-R, 0], [0, -R]];
  malla(g, geoTris('owtc', () => {
    const t: number[] = [];
    for (let k = 0; k < 4; k++) {
      const a = c[k], b = c[(k + 1) % 4], mt = m[k], mn = m[(k + 1) % 4];
      t.push(a[0], a[1], z0, b[0], b[1], z0, mt[0], mt[1], z1);
      t.push(b[0], b[1], z0, mn[0], mn[1], z1, mt[0], mt[1], z1);
    }
    t.push(m[0][0], m[0][1], z1, m[1][0], m[1][1], z1, m[2][0], m[2][1], z1);
    t.push(m[0][0], m[0][1], z1, m[2][0], m[2][1], z1, m[3][0], m[3][1], z1);
    return t;
  }), cristal);
  // Aristas de acero inoxidable sobre los ocho pliegues.
  const ino = inox();
  const pliegues: [THREE.Vector3, THREE.Vector3][] = [];
  for (let k = 0; k < 4; k++) {
    pliegues.push([V(c[k][0], c[k][1], z0), V(m[k][0], m[k][1], z1)]);
    pliegues.push([V(c[(k + 1) % 4][0], c[(k + 1) % 4][1], z0), V(m[k][0], m[k][1], z1)]);
  }
  varillas(g, ino, pliegues, 0.45);
  // Pretil de cristal (404–417 m) y corona del mástil.
  extr(g, cristal, 'owtcPretil', m.map(([x, y]) => [x * 1.0, y * 1.0] as P2), 13, 0, 0, z1, [m.map(([x, y]) => [x * 0.9, y * 0.9] as P2)]);
  cil(g, liso('#9DA3A8', 0.4, 0.6), 8, 8, 6, 0, 0, z1, 16);
  cil(g, ino, 6.5, 3.6, 10, 0, 0, 410, 16);
  // Aguja con anillos de mantenimiento (el de la base, de 15 m ±2).
  cil(g, ino, 1.9, 0.5, 121.3, 0, 0, 420, 12);
  for (const [z, r] of [[430, 7.2], [455, 4.5], [480, 3.3], [505, 2.2]]) {
    torno(g, ino, `owtcAro${r}`, [[r, 0], [r, 1.2], [r - 0.6, 1.2], [r - 0.6, 0]], 0, 0, z, 24);
    for (const p of anillo(4, r * 0.5, z, 0)) varillas(g, ino, [[V(0, 0, z + 0.6), V(p[0] * 2, p[1] * 2, z + 0.6)]], 0.18);
  }
  return normalizar(g, {altura: 541.3});
};

/**
 * Edificio Chrysler (1930). 318,9 m con la aguja (azotea habitable 282 m). Solar de 61 × 50 m (±2); retranqueos a la
 * planta 16, 23 y 30 (±4 m); fuste de 41 m (±2) entre las plantas 31 y 61, con las gárgolas de águila en la 61; corona
 * de acero inoxidable Nirosta de siete arcos escalonados con ventanas triangulares en abanico y aguja de 56 m.
 */
const chrysler = () => {
  const g = new THREE.Group();
  const fach = ventanas('chr', {muro: '#E3DDD2', cielo: '#AFC0CC', suelo: '#3D4650', marco: '#808487', cols: 4, filas: 4, hu: 0.44,
    hv: 0.58, alfeizar: 0.22, enjuta: '#5F6264', semilla: 13}, 1.7, 3.7);
  const ladr = piedra('#D9D3C8', 4, 0.85, 12, 6, 5);
  const ino = mat('inoxChr', () => new THREE.MeshPhysicalMaterial({color: '#E9EDF0', roughness: 0.12, metalness: 1, clearcoat: 0.8,
    vertexColors: true}));
  caja(g, liso('#3E3A36', 0.5), 61.5, 50.5, 5, 0, 0, 0);
  caja(g, fach, 61, 50, 62, 0, 0, 0);
  caja(g, ladr, 62, 51, 1.2, 0, 0, 61);
  caja(g, fach, 54, 44, 26, 0, 0, 62);
  caja(g, ladr, 55, 45, 1, 0, 0, 87.5);
  caja(g, fach, 47, 41, 26, 0, 0, 88);
  // Planta 30: friso de tapacubos y radiadores (ladrillo gris oscuro en bandas) y gárgolas de los radiadores.
  caja(g, liso('#55595C', 0.4, 0.4), 48, 42, 3, 0, 0, 113);
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) caja(g, ino, 3, 3, 3, sx * 24, sy * 21, 113);
  // Fuste con esquinas rehundidas.
  caja(g, fach, 41, 33, 125, 0, 0, 116);
  caja(g, fach, 33, 41, 125, 0, 0, 116);
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) caja(g, ladr, 1.4, 1.4, 125, sx * 19.8, sy * 15.8, 116);
  // Planta 61: águilas de acero en las esquinas.
  caja(g, liso('#4A4D50', 0.4, 0.4), 42, 42, 2, 0, 0, 241);
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const ag = malla(g, memo('mae:aguila', () => hornear(new THREE.ConeGeometry(1.4, 7, 4).rotateZ(PI / 2).rotateX(PI / 2)
      .translate(3.5, 0, 0))), ino, sx * 19, sy * 19, 242);
    ag.rotation.z = Math.atan2(sy, sx);
  }
  // Corona: siete niveles de bóveda de arista (dos perfiles de arco cruzados), cada uno más estrecho y alto.
  let z = 243, s = 34;
  for (let k = 0; k < 7; k++) {
    const h = 11.5 - k * 0.8;
    const perfil: P2[] = [[-s / 2, 0], [s / 2, 0], ...Array.from({length: 13}, (_, i) => {
      const a = (i / 12) * PI;
      return [Math.cos(a) * s / 2, h * 0.4 + Math.sin(a) * h * 0.6] as P2;
    })];
    perfilXZ(g, ino, `chrCor${k}`, perfil, s, 0, 0, z);
    perfilXZ(g, ino, `chrCor${k}`, perfil, s, 0, 0, z, [], PI / 2);
    // Ventanas triangulares en abanico (vanos oscuros) bajo cada arco.
    const vent = std('#2B2E33', 0.3, 0.2);
    luminoso(vent as THREE.MeshStandardMaterial, '#FFE7B0', 1.2);
    for (const giro of [0, PI / 2, PI, -PI / 2]) {
      for (let i = 0; i < 5; i++) {
        const a = PI * (0.2 + i * 0.15);
        const o = malla(g, memo(`mae:chrTri${k}`, () => hornear(new THREE.ConeGeometry(s * 0.035, h * 0.5, 3).rotateX(PI / 2)
          .translate(0, 0, h * 0.25))), vent, 0, 0, z + h * 0.35);
        o.position.x = Math.cos(giro) * (s / 2 + 0.2) - Math.sin(giro) * Math.cos(a) * s * 0.36;
        o.position.y = Math.sin(giro) * (s / 2 + 0.2) + Math.cos(giro) * Math.cos(a) * s * 0.36;
        o.position.z = z + Math.sin(a) * h * 0.35;
      }
    }
    z += h * 0.78;
    s *= 0.79;
  }
  // Aguja (vértice de 56 m).
  cil(g, ino, 1.8, 0.05, 318.9 - z, 0, 0, z, 8);
  return normalizar(g, {altura: 318.9});
};

/**
 * Estatua de la Libertad (1886). Del suelo a la antorcha 92,99 m; estatua 46,05 m (talón–cabeza 33,86 m, cabeza
 * 5,26 m, brazo derecho 12,8 m, cintura 10,67 m, tabla 7,19 × 4,14 × 0,61 m: cifras del NPS). Pedestal de granito de
 * 27,13 m sobre cimiento de hormigón (12,8 m ±1) y la estrella de once puntas de Fort Wood (radio 47 m ±3, muros de
 * 7 m ±1). Mira al sureste: aquí, a −y. Cobre con pátina; la llama, dorada.
 */
const estatuaLibertad = () => {
  const g = new THREE.Group();
  const gran = piedra('#C9BBA4', 4, 0.88, 6, 3, 9);
  const muro = piedra('#BCAF98', 5, 0.9, 10, 5, 11);
  const cob = cobre(6);
  // Fuerte en estrella: once puntas.
  const estrella: P2[] = [];
  for (let i = 0; i < 22; i++) {
    const a = PI / 2 + (i / 22) * PI * 2;
    const r = i % 2 ? 33 : 47;
    estrella.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  extr(g, muro, 'libEstrella', estrella, 7, 0, 0, 0, [], 0.4);
  malla(g, memo('mae:libCesped', () => hornear(new THREE.CircleGeometry(30, 11, PI / 2).translate(0, 0, 0.05))), hierba(), 0, 0, 7);
  // Cimiento troncopiramidal de hormigón (28 → 20 m).
  loft(g, piedra('#C4BBAB', 6, 0.9, 4, 2, 13), 'libCimiento', [{z: 0, pts: rect(28, 28)}, {z: 12.8, pts: rect(20.5, 20.5)}], 0, 0, 7);
  // Pedestal de Hunt: base, logias con columnas dóricas, balcón y coronación.
  const zp = 19.8;
  caja(g, gran, 19.5, 19.5, 6, 0, 0, zp);
  loft(g, gran, 'libPedCuerpo', [{z: 0, pts: rect(17.6, 17.6)}, {z: 12, pts: rect(16, 16)}], 0, 0, zp + 6);
  const col = geoColumna(0.42, 5.4, 'dorico', 12);
  const ldo = std('#2F2A25', 0.9);
  for (const giro of [0, PI / 2, PI, -PI / 2]) {
    const cx = Math.sin(giro), cy = -Math.cos(giro);
    const o = caja(g, ldo, 9, 1.2, 6.5, cx * 8.0, cy * 8.0, zp + 11);
    o.rotation.z = giro;
    const l: number[][] = [];
    for (let i = 0; i < 4; i++) {
      const t = -3.3 + i * 2.2;
      l.push([cx * 8.4 + cy * t, cy * 8.4 - cx * t, zp + 11]);
    }
    columnas(g, col, std('#C2B49C', 0.85), l);
  }
  caja(g, gran, 18.4, 18.4, 1.4, 0, 0, zp + 18);
  loft(g, gran, 'libPedArriba', [{z: 0, pts: rect(15.4, 15.4)}, {z: 7.7, pts: rect(13.2, 13.2)}], 0, 0, zp + 19.4);
  caja(g, gran, 14.6, 14.6, 1.0, 0, 0, zp + 26.1);
  const zs = zp + 27.13;
  // Estatua (sistema local: base de la estatua en zs; mira a −y; su brazo derecho es −x).
  const pliegue = (z: number, rx: number, ry: number, amp: number, fase: number): {z: number; pts: P2[]} => ({z: zs + z, pts:
    Array.from({length: 56}, (_, i) => {
      const a = (i / 56) * PI * 2;
      const r = 1 + amp * (Math.sin(a * 9 + fase) * 0.6 + Math.sin(a * 17 + fase * 2) * 0.4);
      return [Math.cos(a) * rx * r, Math.sin(a) * ry * r] as P2;
    })});
  malla(g, geoLoft('libTunica', [
    pliegue(0, 6.9, 6.0, 0.05, 0), pliegue(1.2, 6.8, 5.8, 0.06, 0.3), pliegue(6, 6.4, 5.4, 0.055, 0.7), pliegue(12, 6.0, 5.1, 0.05, 1.1),
    pliegue(16, 5.9, 4.9, 0.045, 1.4), pliegue(20, 6.0, 4.6, 0.04, 1.8), pliegue(23.5, 6.2, 4.2, 0.03, 2.1),
    pliegue(25.6, 5.4, 3.8, 0.02, 2.4), pliegue(26.8, 2.6, 2.3, 0.0, 2.4), pliegue(27.6, 1.5, 1.6, 0.0, 2.4)], true, true), cob);
  // Cabeza (5,26 m de barbilla a coronilla) y rostro hacia −y.
  const cab = malla(g, memo('mae:libCabeza', () => hornear(new THREE.SphereGeometry(1, 24, 16).scale(1.52, 1.75, 2.63), {uv: true})),
    cob, 0, 0.2, zs + 30.3);
  cab.rotation.x = -0.12;
  malla(g, memo('mae:libNariz', () => hornear(new THREE.ConeGeometry(0.35, 1.48, 6).rotateX(-PI / 2 - 0.35))), cob, 0, -1.65, zs + 30.3);
  // Diadema y siete rayos (2,7 m) en abanico.
  torno(g, cob, 'libDiadema', [[1.75, 0], [1.85, 0.3], [1.85, 0.9], [1.7, 1.1]], 0, 0.25, zs + 31.7, 24);
  const rayo = memo('mae:libRayo', () => hornear(new THREE.ConeGeometry(0.32, 2.9, 4).translate(0, 1.45, 0).rotateX(PI / 2)));
  for (let i = 0; i < 7; i++) {
    const a = -PI * 0.92 + (i / 6) * PI * 0.84 - PI * 0.04;
    const o = malla(g, rayo, cob, Math.cos(a) * 1.7, 0.25 + Math.sin(a) * 1.7, zs + 32.3);
    o.rotation.set(0, 0, 0);
    o.lookAt(o.position.x * 3, (o.position.y - 0.25) * 3 + 0.25, zs + 32.3 + 2.4);
    o.rotateX(-PI / 2);
  }
  // Brazo derecho levantado (12,8 m), mano y antorcha con llama dorada.
  const hombro = V(-4.6, 0.6, zs + 25), mano = V(-6.3, -0.6, zs + 36.4);
  malla(g, hornear(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([hombro, V(-5.3, 0.3, zs + 30), V(-5.9, -0.1, zs + 34.5), mano]),
    16, 1.35, 12), {uv: true}), cob);
  malla(g, memo('mae:libManga', () => hornear(new THREE.SphereGeometry(1.9, 14, 10).scale(1, 1, 1.5))), cob, -4.8, 0.7, zs + 25.6);
  malla(g, memo('mae:libMano', () => hornear(new THREE.SphereGeometry(1.25, 12, 10).scale(1, 0.9, 1.4))), cob, mano.x, mano.y, mano.z + 0.4);
  cil(g, cob, 0.65, 0.85, 3.4, mano.x, mano.y, mano.z + 1.2, 12);
  torno(g, cob, 'libCopa', [[0.9, 0], [1.7, 0.9], [2.2, 1.4], [2.3, 1.9], [0.01, 1.9]], mano.x, mano.y, mano.z + 3.9, 16);
  const llama = dorado();
  torno(g, llama, 'libLlama', [[1.8, 0], [1.9, 0.8], [1.5, 2.0], [0.8, 3.1], [0.01, 4.0]], mano.x, mano.y, mano.z + 5.6, 12);
  luminoso(llama as unknown as THREE.MeshStandardMaterial, '#FFC860', 1.5);
  // Brazo izquierdo recogido sosteniendo la tabla (JULY IV MDCCLXXVI) contra el costado.
  malla(g, hornear(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(4.8, 0.3, zs + 24.8), V(6.0, -0.6, zs + 20.5),
    V(5.6, -2.4, zs + 19.2), V(4.6, -3.0, zs + 21.0)]), 14, 1.1, 10), {uv: true}), cob);
  const tabla = caja(g, cob, 4.14, 0.61, 7.19, 5.4, -2.9, zs + 16.4);
  tabla.rotation.set(-0.18, 0.12, 0.08);
  // Manto cruzado sobre el hombro izquierdo: un pliegue ancho y plano que cae en diagonal por delante.
  const manto = malla(g, memo('mae:libManto', () => hornear(new THREE.CapsuleGeometry(1.1, 15, 6, 12).scale(2.2, 0.55, 1))), cob,
    0.6, -4.7, zs + 17.5);
  manto.rotation.set(0.12, 0.62, 0);
  return normalizar(g, {altura: 92.99});
};

/**
 * Puente de Brooklyn (1883). Vano central 486,3 m; vanos laterales 283,5 m; torres de granito y caliza de 84,3 m sobre
 * el agua, de 42,7 × 18 m en la base con dos arcos apuntados; tablero de 26 m a 41 m sobre el agua. Cuatro cables
 * de 40 cm (dibujados a ×3 para que se lean a escala de mapa), péndolas verticales y los tirantes diagonales en
 * abanico desde las torres. Anclajes de 39 × 36 × 27 m (±3). Los viaductos de acceso no se modelan.
 */
const puenteBrooklyn = () => {
  const g = new THREE.Group();
  const gran = piedra('#C2B49B', 5, 0.88, 8, 3, 15);
  const cab = acero('#9E9E98', 0.5);
  const xT = 486.3 / 2, xA = xT + 283.5;
  const zT = 84.3, zD = 41;
  // Torres: tres pilas, dos arcos ojivales, cornisa y remate.
  for (const sx of [-1, 1]) {
    const perfil: P2[] = [[-21.35, 0], [21.35, 0], [21.35, zT - 6], [-21.35, zT - 6]];
    const huecos = [arco(-10.6, zD - 1, 10.2, 35, true), arco(10.6, zD - 1, 10.2, 35, true)];
    const o = perfilXZ(g, gran, 'bkTorre', perfil, 17, sx * xT, 0, 0, huecos, PI / 2);
    o.userData.torre = true;
    loft(g, gran, 'bkTorreBase', [{z: 0, pts: rect(22, 47)}, {z: 14, pts: rect(19, 44)}], sx * xT, 0, 0);
    caja(g, gran, 18.5, 44, 2, sx * xT, 0, zT - 7);
    caja(g, gran, 16, 42.7, 5, sx * xT, 0, zT - 5);
    for (const y of [-17, 0, 17]) caja(g, gran, 7, 8, 3.2, sx * xT, y, zT - 3.2);
  }
  // Anclajes.
  for (const sx of [-1, 1]) {
    caja(g, gran, 39, 36, 27, sx * (xA + 19.5), 0, 0);
    caja(g, gran, 40, 37, 1.5, sx * (xA + 19.5), 0, 26);
  }
  // Tablero (26 m) con vigas de celosía Warren en los bordes y las dos medianas.
  const largo = 2 * xA;
  caja(g, liso('#6F6A62', 0.85), largo, 26, 0.8, 0, 0, zD);
  const war = warren('#8A8B86', 7.6, 1);
  for (const y of [-12.8, -4.2, 4.2, 12.8]) {
    malla(g, memo(`mae:bkViga${largo}`, () => {
      const p = new THREE.PlaneGeometry(largo, 5.2).rotateX(PI / 2).translate(0, 0, 2.6);
      const uv = p.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * largo);
      return hornear(p, {uv: false, ao: 0.85, manchas: 0});
    }), war, 0, y, zD - 4.2);
  }
  caja(g, liso('#9C8F7C', 0.9), largo, 7, 0.5, 0, 0, zD + 4.6);
  // Cables principales, péndolas y tirantes.
  const yC = [-12.8, -4.2, 4.2, 12.8];
  const susp: [THREE.Vector3, THREE.Vector3][] = [];
  const tir: [THREE.Vector3, THREE.Vector3][] = [];
  for (const y of yC) {
    const centro = parabola(V(-xT, y, zT - 1), V(xT, y, zT - 1), zT - 1 - (zD + 5), 40);
    tubo(g, cab, centro, 0.6, 8, 80);
    for (const sx of [-1, 1]) tubo(g, cab, parabola(V(sx * xT, y, zT - 1), V(sx * xA, y, 26), 9, 20), 0.6, 8, 40);
    for (let x = -xT + 7.6; x < xT - 1; x += 7.6) {
      const t = (x + xT) / (2 * xT);
      const zc = zT - 1 - 4 * (zT - 1 - (zD + 5)) * t * (1 - t);
      susp.push([V(x, y, zD + 4), V(x, y, zc)]);
    }
    for (const sx of [-1, 1]) {
      for (let x = xT + 7.6; x < xA - 2; x += 7.6) {
        const t = (x - xT) / (xA - xT);
        const zc = zT - 1 + (26 - zT + 1) * t - 4 * 9 * t * (1 - t);
        susp.push([V(sx * x, y, zD + 4), V(sx * x, y, zc)]);
      }
      // Tirantes diagonales en abanico, a ambos lados de la torre.
      for (let k = 1; k <= 12; k++) for (const lado of [-1, 1]) tir.push([V(sx * xT, y, zT - 3), V(sx * (xT + lado * k * 12), y, zD + 4)]);
    }
  }
  varillas(g, cab, susp, 0.22);
  varillas(g, cab, tir, 0.25);
  return normalizar(g, {altura: zT});
};

// ── Washington y alrededores ─────────────────────────────────────────────────────

/** Pórtico clásico: fila de n columnas de radio r y alto h entre xa y xb, entablamento y frontón opcional (mira a −y). */
const portico = (g: THREE.Object3D, mPiedra: THREE.Material, mCol: THREE.Material, o: {x: number; y: number; z: number; ancho: number;
  fondo: number; n: number; r: number; h: number; orden?: 'dorico' | 'jonico' | 'corintio'; fronton?: number; filas?: number; giro?: number}) => {
  const q = new THREE.Group();
  const col = geoColumna(o.r, o.h, o.orden ?? 'corintio', 14);
  const l: number[][] = [];
  for (let f = 0; f < (o.filas ?? 1); f++) l.push(...filaCol([-o.ancho / 2 + o.r * 1.4, -o.fondo / 2 + o.r * 1.4 + f * o.r * 5],
    [o.ancho / 2 - o.r * 1.4, -o.fondo / 2 + o.r * 1.4 + f * o.r * 5], o.n, 0));
  columnas(q, col, mCol, l);
  caja(q, mPiedra, o.ancho + 0.6, o.fondo + 0.6, 0.8, 0, 0, -0.8);
  const ent = o.h * 0.22;
  caja(q, mPiedra, o.ancho, o.fondo, ent, 0, 0, o.h);
  caja(q, mPiedra, o.ancho + 0.8, o.fondo + 0.8, ent * 0.25, 0, 0, o.h + ent);
  if (o.fronton) {
    fronton(q, mPiedra, o.ancho + 0.8, o.fronton, o.fondo + 0.8, 0, 0, o.h + ent * 1.25);
    // Tímpano rehundido (sombra) en la cara delantera.
    fronton(q, std('#B8B0A0', 0.9), o.ancho * 0.86, o.fronton * 0.78, 0.4, 0, -o.fondo / 2 - 0.25, o.h + ent * 1.25 + o.fronton * 0.08);
  }
  q.position.set(o.x, o.y, o.z);
  q.rotation.z = o.giro ?? 0;
  g.add(q);
  return q;
};

/** Balaustrada (pretil de balaústres) a lo largo de x, de largo L, centrada en (x, y) sobre z. */
const balaustrada = (g: THREE.Object3D, m: THREE.Material, L: number, x: number, y: number, z: number, giro = 0, alto = 1.1) => {
  const q = new THREE.Group();
  caja(q, m, L, 0.6, 0.18, 0, 0, alto - 0.18);
  caja(q, m, L, 0.7, 0.15, 0, 0, 0);
  const n = Math.max(2, Math.round(L / 0.45));
  columnas(q, memo(`mae:balaustre${alto}`, () => geoTorno(`balaustre${alto}`, [[0.09, 0], [0.16, alto * 0.15], [0.09, alto * 0.45],
    [0.13, alto * 0.62], [0.08, alto * 0.82], [0.0001, alto * 0.82]], 8)), m, Array.from({length: n}, (_, i) => [-L / 2 + (i + 0.5) * L / n,
    0, 0.15]));
  q.position.set(x, y, z);
  q.rotation.z = giro;
  g.add(q);
  return q;
};

/**
 * Capitolio de los Estados Unidos. 229 m de largo (751 pies) por 107 m de fondo (350 pies); 88 m hasta la cimera de
 * la Estatua de la Libertad (288 pies). Cuerpo central de Bulfinch con el pórtico oriental, galerías y las alas del
 * Senado (norte, +x) y de la Cámara (sur, −x) con sus pórticos. Cúpula de hierro fundido de Walter (1866): basa,
 * peristilo de 36 columnas, ático, casquete nervado, linterna con 12 columnas y la estatua de bronce de 5,9 m. Alturas
 * parciales de la cúpula y anchos de las alas ±2 m. Mármol blanco y arenisca pintada; la fachada este mira a −y.
 */
const capitolio = () => {
  const g = new THREE.Group();
  const marm = piedra('#EEEAE1', 5, 0.75, 8, 3, 17);
  const fach = ventanas('capitolio', {muro: '#EFEBE2', cielo: '#8899A6', suelo: '#2F363C', marco: '#D9D4C9', cols: 2, filas: 2, hu: 0.38,
    hv: 0.55, alfeizar: 0.2, semilla: 19}, 4.4, 6.5, 0.7, 0);
  const techo = cubierta('#7F918A', 3, 0.3);
  const blanco = marmol('#F2F0EA', 6);
  // Terraza de Olmsted al oeste (+y) y zócalo general.
  caja(g, marm, 229, 92, 3, 0, 0, 0);
  // Cuerpo central (Bulfinch) y su ampliación oriental (1960).
  malla(g, geoExtr('capCentro', rect(106, 66), 22, [], 0), [techo, fach], 0, 4, 3);
  for (const s of [-1, 1]) {
    // Galerías de enlace y alas del Senado y de la Cámara.
    malla(g, geoExtr('capEnlace', rect(18, 48), 21, [], 0), [techo, fach], s * 62, 6, 3);
    malla(g, geoExtr('capAla', rect(44, 74), 22, [], 0), [techo, fach], s * 92.5, 2, 3);
    portico(g, marm, blanco, {x: s * 92.5, y: -38.5, z: 11, ancho: 34, fondo: 6, n: 8, r: 0.75, h: 10.6, fronton: 4.4});
    caja(g, marm, 34, 9, 8, s * 92.5, -39, 3);
    balaustrada(g, marm, 44, s * 92.5, -35, 25);
    balaustrada(g, marm, 44, s * 92.5, 39, 25);
    // Cubiertas bajas a dos aguas de las alas (cobre).
    tejado2(g, techo, 40, 70, 3.2, s * 92.5, 2, 25);
  }
  // Pórtico oriental del cuerpo central: 24 columnas en doble fila y frontón, sobre la escalinata.
  portico(g, marm, blanco, {x: 0, y: -33, z: 11, ancho: 46, fondo: 12, n: 8, r: 0.8, h: 11.3, fronton: 5.6, filas: 2});
  caja(g, marm, 46, 14, 8, 0, -33, 3);
  loft(g, marm, 'capEscalinata', [{z: 0, pts: rect(30, 22, 0, -11)}, {z: 8, pts: rect(30, 2, 0, -1)}], 0, -40, 3);
  balaustrada(g, marm, 106, 0, -29, 25);
  balaustrada(g, marm, 106, 0, 37, 25);
  // Cúpula: basa, peristilo, ático, casquete nervado, linterna y estatua.
  const zc = 25;
  cil(g, marm, 26, 25, 4, 0, 4, zc, 36);
  cil(g, fach, 23.5, 23.5, 6, 0, 4, zc + 4, 36);
  cil(g, blanco, 24.5, 24.5, 1, 0, 4, zc + 10, 36);
  cil(g, fach, 18.6, 18.6, 12.6, 0, 4, zc + 11, 36);
  columnas(g, geoColumna(0.62, 10.6, 'corintio', 12), blanco, anillo(36, 21.4, zc + 11, 0, 21.4, 0, 4));
  cil(g, blanco, 22.6, 22.6, 2.2, 0, 4, zc + 21.6, 36);
  torno(g, blanco, 'capBalaus', [[22.6, 0], [22.6, 1.2], [22.2, 1.2], [22.2, 0]], 0, 4, zc + 23.8, 36);
  cil(g, fach, 18.2, 17.6, 8, 0, 4, zc + 23.8, 36);
  cil(g, blanco, 18.8, 18.8, 1.2, 0, 4, zc + 31.8, 36);
  torno(g, blanco, 'capCasquete', cupulaPts(17.4, 17.5, 0, 16), 0, 4, zc + 33, 48);
  // Nervios del casquete.
  const nerv: THREE.Vector3[][] = [];
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * PI * 2;
    nerv.push(Array.from({length: 9}, (_, i) => {
      const t = (i / 8) * PI / 2 * 0.92;
      return V(Math.cos(a) * Math.cos(t) * 17.65, 4 + Math.sin(a) * Math.cos(t) * 17.65, zc + 33 + Math.sin(t) * 17.75);
    }));
  }
  for (const n of nerv) tubo(g, blanco, n, 0.32, 5, 16);
  // Linterna (tholos) de 12 columnas, cupulín y estatua de la Libertad armada (bronce).
  const zl = zc + 47;
  cil(g, blanco, 5.2, 5.2, 1, 0, 4, zl, 24);
  cil(g, fach, 3.4, 3.4, 6, 0, 4, zl + 1, 24);
  columnas(g, geoColumna(0.32, 5.6, 'corintio', 10), blanco, anillo(12, 4.4, zl + 1, 0, 4.4, 0, 4));
  cil(g, blanco, 5.0, 5.0, 1.0, 0, 4, zl + 6.6, 24);
  torno(g, blanco, 'capCupulin', cupulaPts(4.6, 2.6, 0, 8), 0, 4, zl + 7.6, 24);
  const bronce = acero('#4C4237', 0.5);
  cil(g, bronce, 0.9, 0.7, 1.4, 0, 4, zl + 10, 12);
  torno(g, bronce, 'capEstatua', [[0.9, 0], [1.1, 1.5], [0.8, 3.2], [0.5, 3.7], [0.55, 4.1], [0.35, 4.5], [0.01, 4.6]], 0, 4, zl + 11.4, 12);
  return normalizar(g, {altura: 88});
};

/**
 * Monumento a Washington (1884). 169,046 m; base del fuste 16,8 m de lado, 10,5 m a 152 m de altura, piramidión de
 * 16,8 m con la punta de aluminio. El mármol cambia de tono a 46 m (la obra se paró de 1854 a 1879). Anillo de 50
 * banderas de los estados (radio 33 m ±3) en la loma de césped.
 */
const monumentoWashington = () => {
  const g = new THREE.Group();
  // La cota 0 es la plaza de la entrada, desde donde se mide la altura oficial; la loma de césped baja alrededor.
  torno(g, hierba(), 'mwLoma', [[62, 0], [52, 0.08], [40, 0.12], [0.01, 0.15]], 0, 0, 0, 48);
  cil(g, piedra('#D9D2C3', 4, 0.9, 2, 4, 23), 40, 40, 0.2, 0, 0, 0, 48);
  const z0 = 0.05;
  const abajo = piedra('#EFE9DD', 4, 0.75, 12, 3, 25);
  const arriba = piedra('#E4D8C6', 4, 0.75, 12, 3, 27);
  const lado = (z: number) => 16.8 - (16.8 - 10.5) * (z / 152.4);
  loft(g, abajo, 'mwFusteA', [{z: 0, pts: rect(lado(0), lado(0))}, {z: 46, pts: rect(lado(46), lado(46))}], 0, 0, z0);
  loft(g, arriba, 'mwFusteB', [{z: 0, pts: rect(lado(46), lado(46))}, {z: 106.4, pts: rect(10.5, 10.5)}], 0, 0, z0 + 46);
  piramide(g, arriba, 10.5, 10.5, 169.046 - 152.4 - z0, 0, 0, z0 + 152.4);
  // Ventanillas del mirador (dos por cara, a 150 m).
  const ve = std('#222428', 0.4);
  for (const giro of [0, PI / 2, PI, -PI / 2]) {
    for (const t of [-1.6, 1.6]) {
      const o = caja(g, ve, 1.0, 0.3, 1.6, Math.sin(giro) * 5.3 + Math.cos(giro) * t, -Math.cos(giro) * 5.3 + Math.sin(giro) * t, z0 + 147);
      o.rotation.z = giro;
    }
  }
  caja(g, std('#3A3631', 0.6), 2.4, 0.4, 3, 0, -8.45, z0);
  // Mástiles y banderas.
  const mastil = memo('mae:mwMastil', () => hornear(new THREE.CylinderGeometry(0.1, 0.16, 12, 6).rotateX(PI / 2).translate(0, 0, 6)));
  const lugares = anillo(50, 33, z0, PI / 2);
  columnas(g, mastil, acero('#D7D9DA', 0.4), lugares);
  const bandera = memo('mae:mwBandera', () => hornear(new THREE.BoxGeometry(2.4, 0.05, 1.3).translate(1.2, 0, 10.9)));
  repetir(g, bandera, std('#FFFFFF', 0.8), lugares.map(([x, y, z, a]) => [x, y, z, a + PI / 2]), (i) => new THREE.Color(i % 3 === 0
    ? '#B22234' : i % 3 === 1 ? '#F3F1EC' : '#3C3B6E'));
  return normalizar(g, {altura: 169.046});
};

/**
 * Lincoln Memorial (1922). 57,8 × 36,1 m y 30 m de alto (189,7 × 118,5 × 99 pies). 36 columnas dóricas de 13,4 m y
 * 2,26 m de diámetro en la base (12 en la fachada larga, 8 en la corta), friso con los nombres de los estados, ático
 * retranqueado con guirnaldas y la cella con la estatua de Lincoln al fondo. Terrazas y escalinata al este (−y)
 * (anchos de las terrazas ±3 m).
 */
const lincolnMemorial = () => {
  const g = new THREE.Group();
  const marm = piedra('#F1EEE6', 5, 0.7, 6, 3, 29);
  const col = marmol('#F6F4EE', 6);
  // Terrazas: muro de contención, escalinata en dos tramos y la plataforma.
  caja(g, marm, 92, 70, 2.2, 0, 4, 0);
  loft(g, marm, 'lmEscalera', [{z: 0, pts: rect(40, 26, 0, -13)}, {z: 5.4, pts: rect(40, 2, 0, -1)}], 0, -18.2, 0);
  caja(g, marm, 64, 42, 5.4, 0, 2, 0);
  caja(g, marm, 61, 39.4, 1.6, 0, 2, 5.4);
  // Cella.
  caja(g, marm, 46, 26, 19, 0, 2, 7);
  caja(g, std('#2F2B27', 0.95), 14, 0.4, 13, 0, -11.1, 7);
  const zc = 7;
  const lugares = [...filaCol([-27.4, -15.7], [27.4, -15.7], 12, zc), ...filaCol([-27.4, 19.7], [27.4, 19.7], 12, zc),
    ...filaCol([-27.4, -15.7], [-27.4, 19.7], 8, zc).slice(1, -1), ...filaCol([27.4, -15.7], [27.4, 19.7], 8, zc).slice(1, -1)];
  columnas(g, geoColumna(1.13, 13.4, 'dorico', 20), estriado('#F4F2EA'), lugares);
  // Entablamento, friso de los estados y ático.
  caja(g, marm, 58.4, 37.8, 2.0, 0, 2, zc + 13.4);
  caja(g, std('#E3DFD5', 0.8), 58.6, 38, 1.6, 0, 2, zc + 15.4);
  for (const p of [...filaCol([-27, -17.05], [27, -17.05], 36, zc + 15.6)]) caja(g, std('#B9B3A6', 0.9), 0.6, 0.1, 1.0, p[0], p[1], p[2]);
  caja(g, marm, 59, 38.6, 0.9, 0, 2, zc + 17);
  caja(g, marm, 50.6, 30.2, 4.3, 0, 2, zc + 17.9);
  // Guirnaldas del ático (48 estados de 1922) y remate.
  for (const p of filaCol([-23, -13.15], [23, -13.15], 12, zc + 20.0)) {
    const o = malla(g, memo('mae:lmGuirnalda', () => hornear(new THREE.TorusGeometry(0.9, 0.18, 6, 12, PI).rotateX(PI / 2).rotateZ(PI))),
      std('#C9C1AE', 0.85), p[0], p[1], p[2]);
    o.rotation.x = PI;
  }
  caja(g, marm, 51.4, 31, 0.8, 0, 2, zc + 22.2);
  // Estatua de Lincoln sentado (5,8 m) en la penumbra de la cella.
  caja(g, marm, 5, 4, 3, 0, 4, 7);
  malla(g, memo('mae:lmLincoln', () => hornear(new THREE.CapsuleGeometry(1.6, 2.4, 4, 10).scale(1.1, 0.9, 1))), marmol('#EDE9DF'), 0, 4, 12.6);
  return normalizar(g, {altura: 30});
};

/**
 * Casa Blanca. Residencia ejecutiva de 51,2 × 25,9 m (168 × 85 pies) y 21,3 m de alto por el sur (70 pies);
 * pórtico sur semicircular de seis columnas jónicas con el balcón Truman (mira a −y) y pórtico norte con frontón.
 * Columnatas y alas este y oeste (Despacho Oval al extremo del ala oeste) más bajas (anchos ±3 m).
 */
const casaBlanca = () => {
  const g = new THREE.Group();
  const fach = ventanas('casaBlanca', {muro: '#F4F2EC', cielo: '#A8B7C2', suelo: '#3A4148', marco: '#FFFFFF', cols: 1, filas: 1, hu: 0.4,
    hv: 0.55, alfeizar: 0.22, semilla: 31}, 4.3, 5.6, 0.8, 0);
  const blanco = marmol('#F7F6F2', 6);
  const techo = cubierta('#8B9093', 2.5, 0.4);
  // Planta baja (sótano visto al sur), dos plantas nobles, cornisa y balaustrada; cubierta casi plana.
  caja(g, blanco, 52, 26.6, 4.4, 0, 0, 0);
  malla(g, geoExtr('cbCuerpo', rect(51.2, 25.9), 13.2, [], 0), [techo, fach], 0, 0, 4.4);
  caja(g, blanco, 52, 26.7, 1.0, 0, 0, 17.6);
  balaustrada(g, blanco, 51.2, 0, -12.9, 18.6);
  balaustrada(g, blanco, 51.2, 0, 12.9, 18.6);
  loft(g, techo, 'cbTejado', [{z: 0, pts: rect(49, 24)}, {z: 2.4, pts: rect(38, 12)}], 0, 0, 18.6);
  for (const x of [-18, -6, 6, 18]) caja(g, blanco, 1.6, 3.2, 3.6, x, 0, 20);
  // Pórtico sur: hemiciclo de seis columnas jónicas sobre el sótano y el balcón Truman.
  const rs = 8.2;
  columnas(g, geoColumna(0.55, 10.6, 'jonico', 14), blanco, Array.from({length: 6}, (_, i) => {
    const a = PI + (i / 5) * PI;
    return [Math.cos(a) * rs, -12.95 + Math.sin(a) * rs * 0.82, 4.4];
  }));
  torno(g, blanco, 'cbHemiciclo', [[rs + 0.8, 0], [rs + 0.8, 4.4], [0.01, 4.4]], 0, -12.95, 0, 24);
  malla(g, geoExtr('cbTambor', elipse(rs - 1.4, (rs - 1.4) * 0.82, PI, 2 * PI, 16), 13.2), fach, 0, -12.95, 4.4);
  malla(g, memo('mae:cbCornisa', () => hornear(new THREE.CylinderGeometry(rs + 0.8, rs + 0.8, 1.6, 24, 1, false, PI / 2, PI)
    .rotateX(PI / 2).scale(1, 0.82, 1).translate(0, 0, 0.8))), blanco, 0, -12.95, 15);
  caja(g, blanco, 9, 2.4, 0.4, 0, -14.4, 9.4);
  // Pórtico norte (Pennsylvania Avenue): cuatro columnas jónicas y frontón.
  portico(g, blanco, blanco, {x: 0, y: 17.9, z: 4.4, ancho: 18, fondo: 9, n: 4, r: 0.6, h: 11, orden: 'jonico', fronton: 3.2,
    filas: 2, giro: PI});
  // Columnatas y alas.
  for (const s of [-1, 1]) {
    caja(g, blanco, 40, 7, 4.6, s * 45.6, -4, 0);
    columnas(g, geoColumna(0.32, 3.8, 'dorico', 10), blanco, filaCol([s * 27, -7.8], [s * 64, -7.8], 14, 0));
    caja(g, blanco, 40, 8.4, 0.8, s * 45.6, -4.6, 3.8);
    malla(g, geoExtr('cbAla', rect(28, 30), 8.5, [], 0), [techo, fach], s * 80, 2, 0);
    balaustrada(g, blanco, 28, s * 80, -13, 8.5);
  }
  // Despacho Oval (saliente del ala oeste, al sur) y prado.
  malla(g, geoExtr('cbOval', elipse(5.6, 4.5, 0, 2 * PI, 24), 5.5), [techo, fach], -80, -14.5, 0);
  return normalizar(g, {altura: 21.3});
};

/**
 * Pentágono (1943). Lado exterior de 281 m (921 pies), 23,5 m de alto (77 pies), cinco plantas sobre rasante y
 * cinco anillos concéntricos (A–E) separados por patios de luz; patio central de 2 ha. Profundidad de cada anillo
 * 16 m ±2 y patios de 9,8 m ±1 (suman los 119 m entre la fachada y el patio central); diez pasillos radiales.
 */
const pentagono = () => {
  const g = new THREE.Group();
  const fach = ventanas('pentagono', {muro: '#D7D1C2', cielo: '#9FB0BC', suelo: '#3A434A', marco: '#C9C3B5', cols: 1, filas: 1, hu: 0.46,
    hv: 0.52, alfeizar: 0.24, semilla: 37}, 3.0, 4.2, 0.85, 0);
  const techo = cubierta('#7C8183', 3, 0.3);
  const k = 1 / Math.cos(PI / 5);
  const ap0 = 281 / (2 * Math.tan(PI / 5));
  const pent = (ap: number) => poli(5, ap * k, -PI / 2 + PI / 5);
  for (let i = 0; i < 5; i++) {
    const ext = ap0 - i * (16 + 9.75);
    const alto = i === 0 ? 22.3 : 21.5 - i * 0.6; // + 1,2 m de lucernarios = 23,5 m
    malla(g, geoExtr(`pent${i}`, pent(ext), alto, [pent(ext - 16).reverse()]), [techo, fach], 0, 0, 0);
    // Lucernarios y casetones en la cubierta de cada anillo.
    malla(g, geoExtr(`pentLuc${i}`, pent(ext - 5.5), 1.2, [pent(ext - 10.5).reverse()]), cubierta('#9A9E9F', 2, 0.3), 0, 0, alto);
  }
  // Pasillos radiales que cruzan los patios de luz.
  for (let j = 0; j < 10; j++) {
    const a = -PI / 2 + PI / 5 + (j / 10) * PI * 2 + PI / 10;
    const r0 = ap0 - 4 * 25.75 - 16, r1 = ap0 - 8;
    const o = caja(g, fach, 9, r1 - r0, 14, Math.cos(a) * (r0 + r1) / 2, Math.sin(a) * (r0 + r1) / 2, 0);
    o.rotation.z = a - PI / 2;
  }
  // Patio central de césped con el pabellón.
  malla(g, geoExtr('pentPatio', pent(ap0 - 4 * 25.75 - 16), 0.3), hierba(), 0, 0, 0);
  malla(g, geoExtr('pentPabellon', poli(8, 6), 4), [cubierta('#5E5C58', 2), fach], 0, 0, 0.3);
  return normalizar(g, {altura: 23.5});
};

// ── París ────────────────────────────────────────────────────────────────────────

/** Interpolación suave (Catmull-Rom monótona en la práctica) de una tabla [z, valor] ordenada por z. */
const tabla = (pts: P2[], z: number) => {
  if (z <= pts[0][0]) return pts[0][1];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [z0, v0] = pts[i], [z1, v1] = pts[i + 1];
    if (z > z1) continue;
    const t = (z - z0) / (z1 - z0);
    const m0 = i > 0 ? (v1 - pts[i - 1][1]) / (z1 - pts[i - 1][0]) * (z1 - z0) : v1 - v0;
    const m1 = i + 2 < pts.length ? (pts[i + 2][1] - v0) / (pts[i + 2][0] - z0) * (z1 - z0) : v1 - v0;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * v0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * v1 + (t3 - t2) * m1;
  }
  return pts[pts.length - 1][1];
};

/**
 * Torre Eiffel (1889). 330 m con las antenas (2022); base de 124,9 m entre las aristas exteriores de las patas;
 * primera planta a 57,6 m (70,7 m de lado), segunda a 115,7 m (40,96 m), tercera a 276,1 m. Pudelado pintado de
 * «marrón Torre Eiffel». El perfil de las aristas sigue la tabla de semianchos de abajo (±1,5 m entre plantas,
 * leído de los planos de Eiffel); las patas, de 26 m de lado al pie, se juntan sobre la segunda planta. Celosía con
 * huecos (alphaTest) para que se vea a través, aristas macizas y los arcos decorativos de la primera planta.
 */
const torreEiffel = () => {
  const g = new THREE.Group();
  const hierro = '#6E5642';
  const cel = celosia(hierro, 1 / 7, 1 / 7);
  const mac = acero(hierro, 0.6);
  const W: P2[] = [[0, 62.45], [30, 46.5], [57.6, 35.4], [90, 26], [115.7, 20.5], [160, 14.6], [200, 11.0], [240, 8.2], [276.1, 6.1],
    [290, 5.2]];
  const S: P2[] = [[0, 26], [57.6, 15], [115.7, 10]];
  const anchoAt = (z: number) => tabla(W, z);
  // Patas (0 → 115,7 m): cuatro troncos de celosía que siguen la curva.
  const niveles = Array.from({length: 13}, (_, i) => (i / 12) * 115.7);
  for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const secciones = niveles.map((z) => {
      const w = anchoAt(z), s = tabla(S, z), c = w - s / 2;
      return {z, pts: rect(s, s, sx * c, sy * c)};
    });
    malla(g, geoLoft(`eifPata${sx}${sy}`, secciones, false), cel);
    // Aristas macizas de la pata.
    const ar: [THREE.Vector3, THREE.Vector3][] = [];
    for (let i = 0; i + 1 < secciones.length; i++) for (let k = 0; k < 4; k++) {
      const a = secciones[i].pts[k], b = secciones[i + 1].pts[k];
      ar.push([V(a[0], a[1], secciones[i].z), V(b[0], b[1], secciones[i + 1].z)]);
    }
    varillas(g, mac, ar, 0.7);
    // Zapata de mampostería.
    caja(g, piedra('#BDB3A2', 4, 0.9, 4, 2), 28, 28, 2.4, sx * 49.4, sy * 49.4, 0);
  }
  // Fuste superior (115,7 → 276 m) y su prolongación hasta la tercera planta.
  const sup = Array.from({length: 11}, (_, i) => 115.7 + (i / 10) * (290 - 115.7)).map((z) => ({z, pts: rect(anchoAt(z) * 2,
    anchoAt(z) * 2)}));
  malla(g, geoLoft('eifFuste', sup, false), cel);
  const ar: [THREE.Vector3, THREE.Vector3][] = [];
  for (let i = 0; i + 1 < sup.length; i++) for (let k = 0; k < 4; k++) {
    const a = sup[i].pts[k], b = sup[i + 1].pts[k];
    ar.push([V(a[0], a[1], sup[i].z), V(b[0], b[1], sup[i + 1].z)]);
  }
  varillas(g, mac, ar, 0.55);
  // Arcos decorativos de la primera planta, uno por cara, apoyados en las caras interiores de las patas.
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * PI * 2;
    const pts = Array.from({length: 17}, (_, i) => {
      const t = i / 16;
      const xx = -1 + 2 * t;
      const z = 12 + Math.sqrt(Math.max(0, 1 - xx * xx)) * 37.5;
      const w = anchoAt(z) - 1;
      const u = xx * (anchoAt(z) - tabla(S, z) * 0.95);
      return V(Math.cos(a) * w - Math.sin(a) * u, Math.sin(a) * w + Math.cos(a) * u, z);
    });
    tubo(g, mac, pts, 1.1, 6, 32);
  }
  // Plantas: vigas perimetrales de celosía, forjado y pabellones.
  const planta = (z: number, lado: number, hueco: number, alto: number, clave: string) => {
    malla(g, geoExtr(`eifPl${clave}`, rect(lado, lado), 1.2, [rect(hueco, hueco)]), std('#4E4034', 0.8), 0, 0, z);
    malla(g, geoExtr(`eifVi${clave}`, rect(lado, lado), alto, [rect(lado - 1.2, lado - 1.2)]), cel, 0, 0, z - alto);
    caja(g, mac, lado + 0.6, lado + 0.6, 0.8, 0, 0, z + 1.2);
  };
  planta(57.6, 70.7, 34, 7, '1');
  planta(115.7, 40.96, 17, 5, '2');
  for (const s of [-1, 1]) {
    caja(g, vidrio('#8FA7B5', 0.7), 50, 5, 5, 0, s * 30, 58.8);
    caja(g, vidrio('#8FA7B5', 0.7), 5, 50, 5, s * 30, 0, 58.8);
    caja(g, std('#5A4A3C', 0.8), 26, 7, 4, 0, s * 15, 116.9);
  }
  // Tercera planta cerrada, campanil, faro y antenas.
  caja(g, std('#5A4A3C', 0.7), 16.5, 16.5, 1, 0, 0, 276.1);
  caja(g, vidrio('#9DB2BF', 0.75), 14, 14, 5, 0, 0, 277.1);
  caja(g, mac, 16.5, 16.5, 1.2, 0, 0, 282.1);
  cil(g, cel, 6.5, 4.8, 9, 0, 0, 283.3, 4, PI / 4);
  cil(g, mac, 4.4, 3.4, 4, 0, 0, 292.3, 8);
  torno(g, mac, 'eifCupula', cupulaPts(3.4, 3.2, 0, 8), 0, 0, 296.3, 12);
  cil(g, std('#E6E3DC', 0.6), 1.3, 1.1, 14, 0, 0, 299.5, 10);
  cil(g, std('#C9372C', 0.6), 0.9, 0.5, 16.1, 0, 0, 313.5, 10);
  return normalizar(g, {altura: 330});
};

/**
 * Arco de Triunfo de la Estrella (1836). 50 m de alto, 45 m de ancho y 22 m de fondo; arco mayor de 29,19 m de alto
 * y 14,62 m de luz; arcos transversales de 18,68 × 8,44 m. Cornisa, ático con 30 escudos, frisos y los cuatro grupos
 * escultóricos de las pilas (relieves de 11,6 m ±1). Piedra de Château-Landon.
 */
const arcoTriunfo = () => {
  const g = new THREE.Group();
  const pie = piedra('#E4DAC5', 4.5, 0.85, 9, 3, 33);
  const zA = 21.88; // arranque del arco mayor: 29,19 − 14,62/2
  // Pilas con el arco transversal (perfil en y-z extruido en x).
  const ancho = 45, fondo = 22, pila = (ancho - 14.62) / 2;
  for (const s of [-1, 1]) {
    perfilXZ(g, pie, 'atPila', [[-fondo / 2, 0], [-4.22, 0], ...arco(0, 0, 8.44, 18.68).slice(2).reverse().map(([a, b]) => [a, b] as P2),
      [4.22, 0], [fondo / 2, 0], [fondo / 2, zA + 0.1], [-fondo / 2, zA + 0.1]], pila, s * (ancho / 2 - pila / 2), 0, 0, [], PI / 2);
    // Zócalo y grupos escultóricos (La Marsellesa, El Triunfo, La Resistencia, La Paz).
    caja(g, pie, pila + 0.8, fondo + 0.8, 3.2, s * (ancho / 2 - pila / 2), 0, 0);
    for (const sy of [-1, 1]) {
      caja(g, std('#CFC4AE', 0.9), 9, 1.6, 11.6, s * (ancho / 2 - pila / 2), sy * (fondo / 2 + 0.7), 3.2);
      // Grupo escultórico: figuras en relieve alto (cápsulas) alrededor de una figura alada.
      const fig = memo('mae:atFigura', () => hornear(new THREE.CapsuleGeometry(0.75, 3.2, 4, 8).rotateX(PI / 2)));
      const xg = s * (ancho / 2 - pila / 2), yg = sy * (fondo / 2 + 1.6);
      repetir(g, fig, std('#BDB19A', 0.95), [[xg - 2.4, yg, 5.2, 0, 1], [xg, yg, 6.0, 0, 1.25], [xg + 2.4, yg, 5.2, 0, 1],
        [xg - 1.2, yg, 9.4, 0, 0.9], [xg + 1.3, yg, 9.8, 0, 0.9]]);
      const ala = caja(g, std('#BDB19A', 0.95), 5.5, 0.5, 1.4, xg, yg, 11.3);
      ala.rotation.y = 0.35;
    }
  }
  // Cuerpo superior con el intradós del arco mayor (perfil x-z con la muesca del arco).
  const sem = Array.from({length: 17}, (_, i) => {
    const a = PI - (i / 16) * PI;
    return [Math.cos(a) * 7.31, zA + Math.sin(a) * 7.31] as P2;
  });
  perfilXZ(g, pie, 'atCuerpo', [[-ancho / 2, zA], [-7.31, zA], ...sem.slice(1, -1), [7.31, zA], [ancho / 2, zA], [ancho / 2, 37.5],
    [-ancho / 2, 37.5]], fondo, 0, 0, 0);
  // Friso, cornisa, ático con escudos y remate.
  caja(g, std('#D8CDB6', 0.85), ancho + 0.6, fondo + 0.6, 3.4, 0, 0, 33);
  caja(g, pie, ancho + 1.6, fondo + 1.6, 1.6, 0, 0, 37.5);
  caja(g, pie, ancho + 0.4, fondo + 0.4, 9.6, 0, 0, 39.1);
  const escudo = memo('mae:atEscudo', () => hornear(new THREE.CylinderGeometry(0.8, 0.8, 0.3, 12).translate(0, 0.15, 0)));
  const esc: number[][] = [];
  for (let i = 0; i < 10; i++) for (const sy of [-1, 1]) esc.push([-20 + i * 4.44, sy * (fondo / 2 + 0.2), 43.6, sy > 0 ? 0 : PI]);
  for (let i = 0; i < 5; i++) for (const sx of [-1, 1]) esc.push([sx * (ancho / 2 + 0.2), -8.8 + i * 4.4, 43.6, sx > 0 ? -PI / 2 : PI / 2]);
  repetir(g, escudo, std('#CBBFA7', 0.8), esc);
  caja(g, pie, ancho + 0.8, fondo + 0.8, 1.3, 0, 0, 48.7);
  // Llama del Soldado Desconocido bajo el arco.
  caja(g, std('#5D5B57', 0.6), 3, 1.6, 0.25, 0, 0, 0);
  return normalizar(g, {altura: 50});
};

/**
 * Notre-Dame de París (1163–1345; restaurada en 2024). 128 m de largo, 48 m en el crucero; torres de 69 m; aguja de
 * Viollet-le-Duc de 96 m (reconstruida igual); cumbrera de la nave a 43 m (bóveda a 33 m). Fachada oeste de 41 m
 * (±1) a −y: tres portadas, galería de los reyes, rosetón de 9,6 m, gran galería y torres con lancetas. Naves
 * laterales dobles, arbotantes y cabecera con girola. Plomo en la cubierta.
 */
const notreDame = () => {
  const g = new THREE.Group();
  const pie = piedra('#DCD2BE', 4, 0.88, 10, 4, 35);
  const plomo = cubierta('#6F7C85', 2.5, 0.6);
  const oscuro = std('#3A3530', 0.9);
  const vidr = std('#2C3540', 0.3, 0.2);
  luminoso(vidr as THREE.MeshStandardMaterial, '#E8B070', 0.8);
  const y0 = -64;
  // Fachada: cuerpo bajo, torres y galería.
  caja(g, pie, 41, 12, 46, 0, y0 + 6, 0);
  for (const s of [-1, 1]) caja(g, pie, 14.5, 14.5, 69, s * 13.25, y0 + 7.25, 0);
  // Portadas abocinadas (tres ojivas oscuras con arquivoltas).
  for (const [x, w] of [[-13.25, 7.5], [0, 8.8], [13.25, 7.5]] as P2[]) {
    perfilXZ(g, oscuro, `ndPorta${w}`, arco(0, 0, w, 15, true), 0.4, x, y0 - 0.15, 1);
    perfilXZ(g, pie, `ndArqui${w}`, [...arco(0, 0, w + 3, 17.5, true)], 0.6, x, y0 - 0.5, 0, [arco(0, 0.0, w, 15.6, true)]);
  }
  // Galería de los reyes (28 estatuas) y antepecho.
  caja(g, std('#CFC5B0', 0.9), 41.4, 1.4, 3.6, 0, y0 - 0.2, 20);
  for (let i = 0; i < 28; i++) caja(g, oscuro, 0.7, 0.3, 2.6, -19.5 + i * 1.44, y0 - 0.95, 20.4);
  // Rosetón oeste (9,6 m) con tracería y las ventanas geminadas de las torres.
  malla(g, memo('mae:ndRoseton', () => hornear(new THREE.CircleGeometry(4.8, 32).rotateX(PI / 2))), vidr, 0, y0 - 0.05, 31);
  torno(g, pie, 'ndRosaAro', [[5.2, 0], [5.2, 0.6], [4.6, 0.6], [4.6, 0]], 0, y0 - 0.3, 31, 32).rotation.x = PI / 2;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * PI * 2;
    const o = caja(g, pie, 0.25, 0.3, 4.6, Math.cos(a) * 2.3, y0 - 0.3, 31 + Math.sin(a) * 2.3);
    o.rotation.y = -a + PI / 2;
  }
  for (const s of [-1, 1]) {
    perfilXZ(g, vidr, 'ndVentTorre', arco(0, 0, 3.2, 9, true), 0.3, s * 13.25, y0 - 0.1, 26);
    // Lancetas del campanario (dos por cara, en las cuatro caras de cada torre).
    for (const lado of [-1, 1]) {
      perfilXZ(g, oscuro, 'ndLanceta', arco(0, 0, 2.6, 16, true), 0.3, s * 13.25 + lado * 3.4, y0 - 0.1, 49);
      perfilXZ(g, oscuro, 'ndLanceta', arco(0, 0, 2.6, 16, true), 0.3, s * 20.6, y0 + 7.25 + lado * 3.4, 49, [], PI / 2);
      perfilXZ(g, oscuro, 'ndLanceta', arco(0, 0, 2.6, 16, true), 0.3, s * 5.9, y0 + 7.25 + lado * 3.4, 49, [], PI / 2);
    }
    caja(g, pie, 15.2, 15.2, 1.2, s * 13.25, y0 + 7.25, 69 - 1.2);
    for (const [cx, cy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) cil(g, pie, 0.6, 0.1, 3.5, s * 13.25 + cx * 6.8, y0 + 7.25 + cy * 6.8, 69, 6);
  }
  // Gran galería calada entre las torres.
  for (let i = 0; i < 8; i++) perfilXZ(g, oscuro, 'ndGaleria', arco(0, 0, 1.0, 6, true), 0.3, -4.2 + i * 1.2, y0 - 0.1, 38.5);
  // Nave central, naves laterales dobles, crucero y coro.
  const yN0 = y0 + 12, yN1 = 64 - 14;
  caja(g, pie, 13, yN1 - yN0, 33, 0, (yN0 + yN1) / 2, 0);
  tejado2(g, plomo, yN1 - yN0, 13.6, 10, 0, (yN0 + yN1) / 2, 33, PI / 2);
  for (const s of [-1, 1]) {
    caja(g, pie, 14, yN1 - yN0, 13, s * 13.5, (yN0 + yN1) / 2, 0);
    malla(g, geoTris('ndAgua', () => {
      const L = yN1 - yN0;
      return [0, -L / 2, 0, 14, -L / 2, -4, 14, L / 2, -4, 0, -L / 2, 0, 14, L / 2, -4, 0, L / 2, 0];
    }), plomo, s * 6.5, (yN0 + yN1) / 2, 17).scale.x = s;
    // Ventanales del claristorio.
    for (let y = yN0 + 4; y < yN1 - 2; y += 6.2) perfilXZ(g, vidr, 'ndClaristorio', arco(0, 0, 2.6, 8, true), 0.3, s * 6.55, y, 22, [], PI / 2);
    // Arbotantes: estribo, pináculo y arco hasta el muro de la nave.
    for (let y = yN0 + 3; y < yN1; y += 6.2) {
      caja(g, pie, 2.2, 2.8, 22, s * 20.5, y, 0);
      cil(g, pie, 0.9, 0.05, 6, s * 20.5, y, 22, 4, PI / 4);
      tubo(g, pie, [V(s * 20.5, y, 20.5), V(s * 15.5, y, 26.5), V(s * 10.5, y, 29.5), V(s * 6.6, y, 30.5)], 0.6, 5, 12);
    }
  }
  // Crucero con rosetones norte y sur.
  const yC = 9;
  caja(g, pie, 48, 14, 33, 0, yC, 0);
  tejado2(g, plomo, 48, 14.6, 10, 0, yC, 33);
  for (const s of [-1, 1]) {
    fronton(g, pie, 14, 10, 1, s * 24.2, yC, 33, PI / 2);
    malla(g, memo('mae:ndRosaLat', () => hornear(new THREE.CircleGeometry(6.5, 32).rotateY(PI / 2))), vidr, s * 24.05, yC, 22);
  }
  // Cabecera: ábside y girola semicirculares.
  const yA = yN1;
  malla(g, geoExtr('ndGirola', elipse(27, 14, 0, PI, 16), 13), [plomo, pie], 0, yA, 0);
  malla(g, geoExtr('ndAbside', elipse(6.5, 7, 0, PI, 12), 33), [plomo, pie], 0, yA, 0);
  torno(g, plomo, 'ndCasquete', [[6.8, 0], [5.0, 4], [0.01, 10]], 0, yA, 33, 12).scale.set(1, 1.05, 1);
  for (let k = 0; k <= 6; k++) {
    const a = (k / 6) * PI;
    const ex = Math.cos(a), ey = Math.sin(a);
    caja(g, pie, 2.2, 2.2, 21, ex * 25, yA + ey * 16, 0);
    tubo(g, pie, [V(ex * 25, yA + ey * 16, 20), V(ex * 16, yA + ey * 11, 27), V(ex * 7, yA + ey * 7.4, 30.5)], 0.6, 5, 10);
  }
  // Aguja de Viollet-le-Duc sobre el crucero (43 → 96 m) con el gallo.
  const zA = 43;
  cil(g, plomo, 5.6, 5.0, 10, 0, yC, zA - 2, 8, PI / 8);
  for (let k = 0; k < 8; k++) {
    const a = PI / 8 + (k / 8) * PI * 2;
    cil(g, plomo, 0.7, 0.05, 7, Math.cos(a) * 5.4, yC + Math.sin(a) * 5.4, zA + 6, 6);
  }
  cil(g, plomo, 4.8, 0.15, 95 - zA - 8, 0, yC, zA + 8, 8, PI / 8);
  cil(g, dorado(), 0.4, 0.05, 1.4, 0, yC, 94.6, 6);
  return normalizar(g, {altura: 96});
};

/**
 * Pirámide del Louvre (I. M. Pei, 1989): 35,42 m de lado y 21,64 m de alto, rombos de vidrio sobre malla de acero.
 * Tres pirámides pequeñas (5 m ±0,5), siete estanques triangulares y el marco del Cour Napoléon: alas Richelieu
 * (norte), Denon (sur) y Sully (este) con sus pabellones de cubierta abuhardillada (ala de 25 m ±2 de fondo, cornisa a
 * 20 m ±2, pabellones a 35 m ±3; el patio mide unos 230 × 120 m ±10).
 */
const louvrePiramide = () => {
  const g = new THREE.Group();
  const pie = piedra('#E6DCC6', 4, 0.85, 10, 4, 37);
  const fach = ventanas('louvre', {muro: '#E3D8C2', cielo: '#B2C1CB', suelo: '#3D454B', marco: '#F2EBDD', cols: 1, filas: 1, hu: 0.42,
    hv: 0.6, alfeizar: 0.2, semilla: 41}, 4.6, 6.5, 0.8, 0);
  const pizarra = cubierta('#4E5459', 2, 0.35);
  // Explanada de piedra del patio.
  caja(g, piedra('#CFC6B4', 8, 0.95, 4, 2, 43), 230, 120, 0.3, 0, 0, 0);
  // Pirámide de cristal y su malla en rombos.
  const L = 35.42, Hp = 21.64, px = 20;
  piramide(g, vidrio('#8DA6B3', 0.5), L, L, Hp, px, 0, 0.3);
  const segs: [THREE.Vector3, THREE.Vector3][] = [];
  const b = [[-L / 2, -L / 2], [L / 2, -L / 2], [L / 2, L / 2], [-L / 2, L / 2]].map(([x, y]) => V(px + x, y, 0.3));
  const A = V(px, 0, 0.3 + Hp);
  for (let k = 0; k < 4; k++) {
    const p = b[k], q = b[(k + 1) % 4];
    segs.push([p, A]);
    for (let i = 1; i < 18; i++) {
      const t = i / 18;
      const B = p.clone().lerp(q, t);
      segs.push([B, q.clone().multiplyScalar(t).add(A.clone().multiplyScalar(1 - t))]);
      segs.push([B, p.clone().multiplyScalar(1 - t).add(A.clone().multiplyScalar(t))]);
    }
  }
  varillas(g, acero('#5E6366', 0.4), segs, 0.09);
  // Pirámides pequeñas y estanques.
  for (const [x, y] of [[px, -36], [px, 36], [px + 36, 0]]) piramide(g, vidrio('#8DA6B3', 0.5), 8, 8, 5, x, y, 0.3);
  const ag = agua();
  for (let k = 0; k < 7; k++) {
    const a = PI * 0.25 + (k / 7) * PI * 1.5 + PI;
    const r0 = 28;
    malla(g, geoExtr('louvreEst', [[0, -7], [11, 0], [0, 7]], 0.5), [ag, pie], px + Math.cos(a) * r0, Math.sin(a) * r0, 0.15)
      .rotation.z = a;
  }
  // Alas del palacio con mansardas y pabellones.
  const ala = (x: number, y: number, largo: number, fondo: number, giro: number) => {
    const q = new THREE.Group();
    malla(q, geoExtr(`louvreAla${largo}`, rect(largo, fondo), 20, [], 0), [pizarra, fach], 0, 0, 0);
    caja(q, pie, largo + 0.6, fondo + 0.6, 1.2, 0, 0, 19.4);
    tejado2(q, pizarra, largo, fondo - 2, 8, 0, 0, 20.6);
    for (let t = -largo / 2 + 5; t < largo / 2 - 3; t += 4.6) for (const s of [-1, 1]) caja(q, pie, 1.6, 1.2, 2.4, t, s * (fondo / 2 - 3.5), 22);
    q.position.set(x, y, 0);
    q.rotation.z = giro;
    g.add(q);
  };
  ala(-5, -72.5, 250, 25, 0);
  ala(-5, 72.5, 250, 25, 0);
  ala(107.5, 0, 120, 25, PI / 2);
  const pabellon = (x: number, y: number, w: number) => {
    malla(g, geoExtr(`louvrePab${w}`, rect(w, 28), 24, [], 0), [pizarra, fach], x, y, 0);
    caja(g, pie, w + 1, 29, 1.4, x, y, 23.4);
    loft(g, pizarra, `louvreMans${w}`, [{z: 0, pts: rect(w, 28)}, {z: 7, pts: rect(w - 6, 22)}, {z: 11, pts: rect(w * 0.35, 6)}], x, y, 24.8);
  };
  pabellon(-25, -72.5, 30);
  pabellon(-25, 72.5, 30);
  pabellon(107.5, 0, 32);
  pabellon(107.5, -72.5, 26);
  pabellon(107.5, 72.5, 26);
  return normalizar(g, {altura: 35.8});
};

// ── Londres ──────────────────────────────────────────────────────────────────────

/**
 * Palacio de Westminster y Torre Elizabeth (Big Ben). Fachada al Támesis de 265 m (a −y); Torre Victoria de 98,5 m y
 * 23 m de lado; torre central octogonal de 91 m; Torre Elizabeth de 96 m y 12 m de lado, esferas de 7 m de diámetro
 * con el centro a 55 m, campanario abierto y chapitel de hierro con la luz Ayrton. Westminster Hall (73 × 20 m).
 * Anchos de las crujías interiores y alturas de cumbrera ±3 m. Caliza de Anston color miel; plomo y hierro.
 */
const bigBenWestminster = () => {
  const g = new THREE.Group();
  const got = gotico(6.5, 13);
  const pie = piedra('#E2CFA6', 4, 0.88, 10, 4, 45);
  const plomo = cubierta('#5F6B70', 2, 0.6);
  const hierroOsc = acero('#2F3436', 0.5);
  const oro = dorado();
  const pinaculo = memo('mae:wmPinaculo', () => hornear(new THREE.ConeGeometry(0.55, 4.5, 6).rotateX(PI / 2).translate(0, 0, 2.25)));
  // Crujía del río y pabellones.
  const crujia = (x: number, y: number, largo: number, fondo: number, alto: number, giro = 0) => {
    const q = new THREE.Group();
    caja(q, got, largo, fondo, alto, 0, 0, 0);
    tejado2(q, plomo, largo, fondo, fondo * 0.45, 0, 0, alto);
    const l: number[][] = [];
    for (let t = -largo / 2 + 2; t <= largo / 2 - 2; t += 6.5) for (const s of [-1, 1]) l.push([t, s * fondo / 2, alto]);
    columnas(q, pinaculo, pie, l);
    q.position.set(x, y, 0);
    q.rotation.z = giro;
    g.add(q);
  };
  crujia(0, 0, 250, 18, 22);
  for (const x of [-118, -60, 0, 60, 118]) {
    caja(g, got, 16, 22, 28, x, 0, 0);
    piramide(g, plomo, 16, 22, 7, x, 0, 28);
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      cil(g, got, 1.5, 1.5, 30, x + sx * 7.6, sy * 10.6, 0, 8);
      cil(g, plomo, 1.7, 0.1, 6, x + sx * 7.6, sy * 10.6, 30, 8);
    }
  }
  // Crujías interiores (Lores, Comunes, galerías) y patios.
  crujia(0, 40, 200, 16, 24);
  crujia(0, 78, 170, 14, 20);
  for (const x of [-95, -30, 30, 95]) crujia(x, 39, 76, 13, 20, PI / 2);
  // Westminster Hall (medieval): cubierta alta a dos aguas.
  crujia(70, 112, 73, 20, 21, 0);
  // Torre central octogonal (91 m) sobre el vestíbulo.
  cil(g, got, 9, 9, 50, 0, 40, 0, 8, PI / 8);
  for (let k = 0; k < 8; k++) {
    const a = PI / 8 + (k / 8) * PI * 2;
    cil(g, got, 1.3, 1.3, 56, Math.cos(a) * 9, 40 + Math.sin(a) * 9, 0, 8);
    cil(g, plomo, 1.4, 0.1, 9, Math.cos(a) * 9, 40 + Math.sin(a) * 9, 56, 8);
  }
  cil(g, plomo, 8.6, 0.3, 41, 0, 40, 50, 8, PI / 8);
  // Torre Victoria (98,5 m), con torretas en las esquinas y mástil.
  const vx = -120, vy = 70;
  caja(g, got, 23, 23, 86, vx, vy, 0);
  perfilXZ(g, std('#3A3530', 0.9), 'wmArcoReal', arco(0, 0, 10, 16, true), 0.3, vx, vy - 11.6, 0);
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    cil(g, got, 2.3, 2.3, 90, vx + sx * 10.8, vy + sy * 10.8, 0, 8);
    cil(g, plomo, 2.4, 0.15, 6.5, vx + sx * 10.8, vy + sy * 10.8, 90, 8);
  }
  for (let t = -8; t <= 8; t += 4) for (const s of [-1, 1]) {
    columnas(g, pinaculo, pie, [[vx + t, vy + s * 11.5, 86], [vx + s * 11.5, vy + t, 86]]);
  }
  cil(g, acero('#E8E6E0', 0.4), 0.25, 0.15, 12.5, vx, vy, 86, 6);
  caja(g, std('#C8102E', 0.7), 6, 0.1, 3.4, vx + 3, vy, 94.6);
  // Torre Elizabeth (96 m).
  const ex = 133, ey = 14;
  caja(g, got, 12, 12, 52, ex, ey, 0);
  caja(g, pie, 13.2, 13.2, 1.2, ex, ey, 52);
  caja(g, got, 13.6, 13.6, 10, ex, ey, 53.2);
  for (const giro of [0, PI / 2, PI, -PI / 2]) {
    const nx = Math.sin(giro), ny = -Math.cos(giro);
    const o = malla(g, memo('mae:wmEsfera', () => hornear(new THREE.CircleGeometry(3.5, 40).rotateX(PI / 2), {uv: false})), reloj(),
      ex + nx * 6.86, ey + ny * 6.86, 58.2);
    o.rotation.z = giro;
    const marco = caja(g, oro, 8.6, 0.2, 0.5, ex + nx * 6.9, ey + ny * 6.9, 62.4);
    marco.rotation.z = giro;
  }
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    cil(g, pie, 0.9, 0.9, 12, ex + sx * 6.3, ey + sy * 6.3, 52, 8);
    cil(g, oro, 0.95, 0.05, 4.5, ex + sx * 6.3, ey + sy * 6.3, 64, 8);
  }
  // Campanario abierto (arcadas oscuras), chapitel de hierro con nervios dorados, luz Ayrton y aguja.
  caja(g, got, 11.6, 11.6, 9, ex, ey, 63.2);
  for (const giro of [0, PI / 2, PI, -PI / 2]) {
    for (const t of [-2.6, 0, 2.6]) {
      const o = perfilXZ(g, std('#2A2724', 0.9), 'wmCampanario', arco(0, 0, 1.8, 6.4, true), 0.3, ex + Math.sin(giro) * 5.85
        + Math.cos(giro) * t, ey - Math.cos(giro) * 5.85 + Math.sin(giro) * t, 64.4);
      o.rotation.z = giro;
    }
  }
  caja(g, pie, 12.4, 12.4, 0.8, ex, ey, 72.2);
  piramide(g, hierroOsc, 11.4, 11.4, 13, ex, ey, 73);
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) varillas(g, oro, [[V(ex + sx * 5.7, ey + sy * 5.7, 73),
    V(ex + sx * 0.9, ey + sy * 0.9, 84.5)]], 0.18);
  cil(g, hierroOsc, 1.6, 1.4, 4, ex, ey, 84.5, 8, PI / 8);
  const ayrton = std('#E9D9A4', 0.4);
  luminoso(ayrton as THREE.MeshStandardMaterial, '#FFE6A0', 1.6);
  cil(g, ayrton, 1.2, 1.2, 1.6, ex, ey, 85.4, 8, PI / 8);
  cil(g, hierroOsc, 1.5, 0.05, 7.5, ex, ey, 88.5, 8, PI / 8);
  return normalizar(g, {altura: 98.5});
};

/**
 * Tower Bridge (1894). 244 m entre estribos; vano central basculante de 61 m; torres de 65 m sobre pilas en el río;
 * pasarelas altas a 42 m sobre la pleamar; vanos laterales colgados de 82,3 m (de eje de torre a estribo). Torres de
 * granito de Cornualles y piedra de Portland (planta 21 × 35 m ±2) con cuatro torretas; acero pintado de azul y
 * blanco (repintado de 2010).
 */
const towerBridge = () => {
  const g = new THREE.Group();
  const pie = piedra('#D9D5CC', 4, 0.85, 10, 4, 47);
  const gran = piedra('#B9B3A8', 4, 0.9, 6, 3, 49);
  const azul = acero('#3D6E9E', 0.45);
  const blanco = acero('#EEF0F0', 0.5);
  const plomo = cubierta('#5A6469', 2, 0.6);
  const xT = 30.5 + 10.5, xE = xT + 82.3, zD = 9;
  for (const s of [-1, 1]) {
    // Pila con tajamares y torre.
    extr(g, gran, 'tbPila', [[-13, -20], [0, -28], [13, -20], [13, 20], [0, 28], [-13, 20]], 6, s * xT, 0, 0);
    caja(g, gran, 21, 35, 4, s * xT, 0, 6);
    caja(g, pie, 19, 31, 44, s * xT, 0, 10);
    perfilXZ(g, std('#2F2C29', 0.9), 'tbArcoTorre', arco(0, 0, 9, 13, true), 0.4, s * xT, -15.6, 10.2, [], 0);
    for (const yy of [-6.6, 6.6]) for (const z of [24, 36]) perfilXZ(g, std('#3A3631', 0.8), 'tbVent', arco(0, 0, 2.2, 6, true), 0.4,
      s * xT + yy * 0.6, -15.6, z);
    caja(g, pie, 20, 32, 1.2, s * xT, 0, 54);
    piramide(g, plomo, 15, 26, 6, s * xT, 0, 55.2);
    caja(g, plomo, 3.2, 8, 2.2, s * xT, 0, 61.2);
    cil(g, oro2(), 0.3, 0.05, 1.6, s * xT, 0, 63.4, 6);
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      cil(g, pie, 2.6, 2.6, 48, s * xT + sx * 9.5, sy * 15.5, 10, 8);
      cil(g, plomo, 2.8, 0.2, 5.5, s * xT + sx * 9.5, sy * 15.5, 58, 8);
    }
    // Torre del estribo, en tierra.
    caja(g, gran, 16, 30, 12, s * (xE + 4), 0, 0);
    caja(g, pie, 12, 22, 18, s * (xE + 4), 0, 12);
    piramide(g, plomo, 12, 22, 5, s * (xE + 4), 0, 30);
  }
  // Pasarelas altas (dos vigas de celosía azul) y tablero.
  const war = warren('#3D6E9E', 6.1, 1);
  for (const y of [-6.5, 6.5]) {
    const largo = 2 * xT - 19;
    malla(g, memo(`mae:tbPas${largo}`, () => {
      const p = new THREE.PlaneGeometry(largo, 5.5).rotateX(PI / 2).translate(0, 0, 2.75);
      const uv = p.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * largo);
      return hornear(p, {uv: false, ao: 0.9, manchas: 0});
    }), war, 0, y - 2.3, 42);
    caja(g, azul, largo, 4.6, 0.6, 0, y, 42);
    caja(g, blanco, largo, 4.8, 0.5, 0, y, 47.5);
    caja(g, vidrio('#9CB4C2', 0.6), largo, 0.2, 4.8, 0, y + 2.2, 42.6);
  }
  caja(g, std('#5C5852', 0.85), 2 * xE, 14, 1.0, 0, 0, zD);
  for (const y of [-7.2, 7.2]) caja(g, azul, 2 * xE, 0.5, 1.6, 0, y, zD + 1);
  // Báscula (el vano central, cerrado) con la junta en el centro.
  caja(g, std('#2E2C2A', 0.6), 0.25, 14.2, 1.05, 0, 0, zD);
  // Cadenas de los vanos laterales (cadena de pletinas azul) y péndolas blancas.
  const pend: [THREE.Vector3, THREE.Vector3][] = [];
  for (const s of [-1, 1]) for (const y of [-7.2, 7.2]) {
    const a = V(s * (xT + 10), y, 44), b = V(s * xE, y, 24);
    const pts = Array.from({length: 21}, (_, i) => {
      const t = i / 20;
      return a.clone().lerp(b, t).setZ(44 + (24 - 44) * t - 34 * Math.sin(t * PI) * (1 - t * 0.35));
    });
    tubo(g, azul, pts, 0.9, 6, 40);
    for (let i = 2; i < 20; i += 2) pend.push([V(pts[i].x, y, zD + 1.5), pts[i]]);
  }
  varillas(g, blanco, pend, 0.2);
  return normalizar(g, {altura: 65});
};
const oro2 = () => dorado();

/**
 * London Eye (2000). 135 m de alto; rueda de 120 m de diámetro con el buje a 75 m; 32 cápsulas de 10 t (8 m de
 * largo ±0,5) fuera de la llanta; 64 radios de cable; caballete en A inclinado hacia tierra con tirantes de retenida.
 * La rueda está en el plano x-z (mira a −y, al río).
 */
const londonEye = () => {
  const g = new THREE.Group();
  const blanco = acero('#F1F3F4', 0.4);
  const zH = 69.7, R = 60;
  // Llanta: dos tubos principales y celosía triangular entre ellos.
  const llanta = (r: number, y: number) => Array.from({length: 97}, (_, i) => {
    const a = (i / 96) * PI * 2;
    return V(Math.cos(a) * r, y, zH + Math.sin(a) * r);
  });
  for (const [r, y] of [[R, -3], [R, 3], [R - 4, 0]] as P2[]) tubo(g, blanco, llanta(r, y), 0.55, 8, 192);
  const cel: [THREE.Vector3, THREE.Vector3][] = [];
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * PI * 2, b = ((i + 1) / 96) * PI * 2;
    const p = (r: number, y: number, t: number) => V(Math.cos(t) * r, y, zH + Math.sin(t) * r);
    cel.push([p(R, -3, a), p(R - 4, 0, b)], [p(R, 3, a), p(R - 4, 0, b)], [p(R, -3, a), p(R, 3, a)]);
  }
  varillas(g, blanco, cel, 0.18);
  // Buje (eje de 23 m) y radios.
  cil(g, blanco, 2.2, 2.2, 23, 0, 0, 0, 16).rotation.set(PI / 2, 0, 0);
  g.children[g.children.length - 1].position.set(0, 11.5, zH);
  torno(g, blanco, 'leBuje', [[0.01, -3], [3.4, -2.2], [3.6, 0], [3.4, 2.2], [0.01, 3]], 0, 0, zH, 16).rotation.x = PI / 2;
  const radios: [THREE.Vector3, THREE.Vector3][] = [];
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * PI * 2;
    for (const y of [-10, 10]) radios.push([V(0, y, zH), V(Math.cos(a) * (R - 4), 0, zH + Math.sin(a) * (R - 4))]);
  }
  varillas(g, acero('#B9BEC2', 0.4), radios, 0.12);
  // Cápsulas (ovoides de vidrio con bastidor blanco), horizontales en y.
  const caps = memo('mae:leCapsula', () => hornear(new THREE.SphereGeometry(1, 16, 10).scale(2.1, 4.2, 2.1), {uv: true}));
  const vid = vidrio('#B6CAD4', 0.6);
  const lugares = Array.from({length: 32}, (_, i) => {
    const a = (i / 32) * PI * 2 + PI / 64;
    return [Math.cos(a) * (R + 3.2), 0, zH + Math.sin(a) * (R + 3.2)];
  });
  repetir(g, caps, vid, lugares);
  const aro = memo('mae:leAro', () => hornear(new THREE.TorusGeometry(2.15, 0.15, 6, 18).rotateX(PI / 2)));
  repetir(g, aro, blanco, lugares.flatMap(([x, , z]) => [[x, -2.6, z], [x, 2.6, z]]));
  // Caballete en A (patas a tierra hacia +y) y tirantes.
  const patas: [THREE.Vector3, THREE.Vector3][] = [[V(-20, 52, 0), V(-2, 12, zH)], [V(20, 52, 0), V(2, 12, zH)]];
  for (const [a, b] of patas) tubo(g, blanco, [a, a.clone().lerp(b, 0.5), b], 1.5, 10, 4);
  varillas(g, blanco, [[V(-11, 32, 37), V(11, 32, 37)]], 0.6);
  varillas(g, acero('#9EA4A8', 0.4), [[V(0, 12, zH), V(-14, 110, 0)], [V(0, 12, zH), V(14, 110, 0)], [V(0, 12, zH), V(0, 118, 0)]], 0.16);
  for (const [a] of patas) caja(g, std('#9A958C', 0.9), 6, 6, 2, a.x, a.y, 0);
  // Embarcadero bajo la rueda.
  caja(g, std('#5D6266', 0.7), 60, 10, 1.4, 0, -2, 0);
  caja(g, vidrio('#9FB6C3', 0.6), 40, 6, 3, 0, -2, 1.4);
  return normalizar(g, {altura: 135});
};

/**
 * The Shard (Renzo Piano, 2012). 309,6 m; 95 plantas; planta de unos 58 × 52 m (±2) que se estrecha en ocho
 * «esquirlas» de vidrio inclinadas que no se tocan en la cima (la última, a 309,6 m, abierta). Vidrio extra claro
 * con persianas: aquí blanco azulado.
 */
const theShard = () => {
  const g = new THREE.Group();
  const vid = ventanas('shard', {muro: '#B8CAD4', cielo: '#EAF1F5', suelo: '#7E95A3', marco: '#D9E2E7', cols: 4, filas: 6, hu: 0.96,
    hv: 0.88, alfeizar: 0.04, semilla: 53}, 1.5, 3.9, 0.1, 0.5);
  const base: P2[] = [[29, -12], [22, 24], [6, 26], [-20, 22], [-29, 6], [-26, -18], [-8, -26], [16, -25]];
  const nivel = (z: number) => {
    const t = z / 288;
    const e = 1 - t * 0.93;
    return {z, pts: base.map(([x, y]) => [x * e, y * e] as P2)};
  };
  malla(g, geoLoft('shardNucleo', [0, 60, 120, 180, 240, 288].map(nivel)), vid);
  // Ocho esquirlas: planos sueltos por delante de cada cara, con la punta a distinta altura.
  const tops = [309.6, 300, 296, 304, 292, 298, 302, 294];
  malla(g, geoTris('shardEsq', () => {
    const t: number[] = [];
    for (let k = 0; k < 8; k++) {
      const a = base[k], b = base[(k + 1) % 8];
      const off = 1.6;
      const nx = (b[1] - a[1]), ny = -(b[0] - a[0]);
      const ln = Math.hypot(nx, ny);
      const ox = (nx / ln) * off, oy = (ny / ln) * off;
      const zt = tops[k];
      const e = 1 - (zt / 288) * 0.93;
      const mx = ((a[0] + b[0]) / 2) * e * 0.9, my = ((a[1] + b[1]) / 2) * e * 0.9;
      const p = [a[0] + ox, a[1] + oy, 0], q = [b[0] + ox, b[1] + oy, 0], r = [mx + ox * 0.3, my + oy * 0.3, zt];
      t.push(...p, ...q, ...r, ...q, ...p, ...r);
    }
    return t;
  }), ventanas('shardEsq', {muro: '#CFDCE3', cielo: '#F4F8FA', suelo: '#93A9B6', marco: '#E6EDF0', cols: 4, filas: 6, hu: 0.96,
    hv: 0.88, alfeizar: 0.04, semilla: 55}, 1.5, 3.9, 0.08, 0.5));
  // Agujas de acero de la coronación.
  const ino = inox();
  varillas(g, ino, tops.map((zt, k) => {
    const a = base[k];
    const e = 1 - (zt / 288) * 0.93;
    return [V(a[0] * 0.08, a[1] * 0.08, 280), V(a[0] * e * 0.9, a[1] * e * 0.9, zt - 2)] as [THREE.Vector3, THREE.Vector3];
  }), 0.35);
  // Podio de la estación de London Bridge.
  caja(g, std('#6B6F72', 0.7), 64, 58, 3.5, 0, 0, 0);
  return normalizar(g, {altura: 309.6});
};

// ── San Francisco, Toronto y Río de Janeiro ──────────────────────────────────────

/**
 * Puente Golden Gate (1937). Vano central de 1.280 m; vanos laterales de 343 m; torres de 227 m sobre el agua
 * (piernas de 16 × 10 m ±1 en la base, retranqueadas en cada pórtico); tablero de 27,4 m con gálibo de 67 m y viga
 * de rigidez de 7,6 m; cables de 92 cm (dibujados a ×2) con péndolas cada 15,24 m. Naranja internacional. Los
 * viaductos de acceso y el arco de Fort Point no se modelan.
 */
const goldenGate = () => {
  const g = new THREE.Group();
  const naranja = acero('#C0362C', 0.55);
  const hormigon = piedra('#B9B2A6', 6, 0.92, 4, 2, 57);
  const xT = 640, xA = xT + 343, zT = 227, zD = 67;
  for (const s of [-1, 1]) {
    // Pila con defensa de hormigón.
    extr(g, hormigon, 'ggPila', [[-24, -30], [0, -46], [24, -30], [24, 30], [0, 46], [-24, 30]], 12, s * xT, 0, 0);
    // Piernas escalonadas (cuatro tramos) y pórticos art déco.
    for (const sy of [-1, 1]) {
      const tramos = [[12, 75, 16, 10], [75, 110, 14.6, 9.0], [110, 145, 13.2, 8.2], [145, 180, 11.8, 7.4], [180, zT - 3, 10.4, 6.6]];
      for (const [z0, z1, lx, ly] of tramos) caja(g, naranja, lx, ly, z1 - z0, s * xT, sy * (15.5 - (16 - lx) * 0.2), z0);
      caja(g, naranja, 12, 8, 3, s * xT, sy * 14.6, zT - 3);
    }
    for (const [z, h] of [[84, 10], [128, 9], [166, 8], [205, 9]]) {
      caja(g, naranja, 9, 24, h, s * xT, 0, z);
      // Paneles rehundidos (sombra) del pórtico.
      for (const sx of [-1, 1]) for (const yy of [-6, 0, 6]) caja(g, acero('#8E2A22', 0.6), 0.3, 4, h * 0.6, s * xT + sx * 4.55, yy, z + h * 0.2);
    }
    // Arriostramiento en X bajo el tablero.
    varillas(g, naranja, [[V(s * xT, -13, 14), V(s * xT, 13, 60)], [V(s * xT, 13, 14), V(s * xT, -13, 60)]], 1.2);
    // Anclajes y pilonos de los vanos laterales.
    caja(g, hormigon, 50, 44, 40, s * (xA + 25), 0, 0);
    caja(g, hormigon, 12, 34, 30, s * (xA - 5), 0, 40);
  }
  // Tablero: calzada y vigas de rigidez de celosía.
  const largo = 2 * xA;
  caja(g, std('#5B5752', 0.8), largo, 27.4, 0.8, 0, 0, zD + 7.6);
  const war = warren('#C0362C', 15.24, 1);
  for (const y of [-13.7, 13.7]) {
    malla(g, memo(`mae:ggViga${largo}`, () => {
      const p = new THREE.PlaneGeometry(largo, 7.6).rotateX(PI / 2).translate(0, 0, 3.8);
      const uv = p.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * largo);
      return hornear(p, {uv: false, ao: 0.9, manchas: 0});
    }), war, 0, y, zD);
    caja(g, naranja, largo, 0.6, 1.4, 0, y, zD + 8.4);
  }
  caja(g, naranja, largo, 27.4, 0.6, 0, 0, zD);
  // Cables principales y péndolas.
  const pend: [THREE.Vector3, THREE.Vector3][] = [];
  for (const y of [-13.7, 13.7]) {
    const zMin = zD + 10;
    tubo(g, naranja, parabola(V(-xT, y, zT - 1), V(xT, y, zT - 1), zT - 1 - zMin, 60), 0.92, 8, 120);
    for (let x = -xT + 15.24; x < xT; x += 15.24) {
      const t = (x + xT) / (2 * xT);
      pend.push([V(x, y, zD + 8.4), V(x, y, zT - 1 - 4 * (zT - 1 - zMin) * t * (1 - t))]);
    }
    for (const s of [-1, 1]) {
      const a = V(s * xT, y, zT - 1), b = V(s * (xA + 5), y, 42);
      tubo(g, naranja, parabola(a, b, 30, 24), 0.92, 8, 48);
      for (let x = xT + 15.24; x < xA - 4; x += 15.24) {
        const t = (x - xT) / (xA + 5 - xT);
        pend.push([V(s * x, y, zD + 8.4), V(s * x, y, zT - 1 + (42 - zT + 1) * t - 4 * 30 * t * (1 - t))]);
      }
    }
  }
  varillas(g, naranja, pend, 0.3);
  return normalizar(g, {altura: zT});
};

/**
 * CN Tower (1976). 553,33 m. Núcleo hexagonal de hormigón con tres contrafuertes en Y que se estrechan hasta el
 * cuerpo principal (342–360 m: LookOut, EdgeWalk y el restaurante giratorio a 351 m), el SkyPod a 447 m y la antena
 * de 102 m. Radio de los contrafuertes al pie 33 m ±3; diámetro del cuerpo principal 44 m ±2.
 */
const cnTower = () => {
  const g = new THREE.Group();
  const horm = piedra('#D8D4CC', 8, 0.9, 3, 1, 59);
  const vid = ventanas('cn', {muro: '#5E676D', cielo: '#B8CCD8', suelo: '#2F3B44', marco: '#80898E', cols: 8, filas: 1, hu: 0.9,
    hv: 0.8, alfeizar: 0.1, semilla: 61}, 2.2, 4, 0.15, 0.4);
  const R = (z: number) => 33 - (33 - 7.5) * Math.pow(z / 335, 0.7);
  const w = (z: number) => 8.5 - 3.5 * (z / 335);
  const zs = [0, 30, 70, 120, 180, 240, 300, 335];
  const sec = zs.map((z) => ({z, pts: rect(R(z), w(z), R(z) / 2, 0)}));
  for (let k = 0; k < 3; k++) malla(g, geoLoft('cnPata', sec), horm).rotation.z = PI / 2 + (k / 3) * PI * 2;
  cil(g, horm, 8.5, 7.0, 342, 0, 0, 0, 6, PI / 6);
  // Cuerpo principal.
  torno(g, horm, 'cnPod', [[7.5, 0], [12, 4], [19, 9], [22.5, 12], [22.5, 12.6]], 0, 0, 330, 36);
  cil(g, vid, 22.5, 22.5, 6.5, 0, 0, 342.6, 36);
  cil(g, horm, 23.4, 23.4, 1.6, 0, 0, 349.1, 36);
  cil(g, vid, 21.6, 21.6, 5.5, 0, 0, 350.7, 36);
  torno(g, horm, 'cnPodTecho', [[22.3, 0], [22.3, 1.2], [18, 3.5], [12, 6.5], [7, 9]], 0, 0, 356.2, 36);
  // Fuste superior, SkyPod y antena.
  cil(g, horm, 6.4, 5.2, 90, 0, 0, 362, 6, PI / 6);
  torno(g, horm, 'cnSky', [[5.3, 0], [8.2, 3], [8.6, 5], [8.2, 8], [5, 10]], 0, 0, 442, 24);
  cil(g, vid, 8.62, 8.62, 2.6, 0, 0, 446.4, 24);
  cil(g, std('#E9E6E0', 0.6), 3.4, 2.4, 50, 0, 0, 452, 12);
  cil(g, std('#F1EEE8', 0.6), 2.2, 0.6, 51.3, 0, 0, 502, 12);
  for (const z of [470, 490, 510, 530]) cil(g, acero('#A3A8AC', 0.4), 3.1 - (z - 470) * 0.04, 3.1 - (z - 470) * 0.04, 1.2, 0, 0, z, 12);
  const baliza = std('#E03A2E', 0.5);
  luminoso(baliza as THREE.MeshStandardMaterial, '#FF3020', 2);
  cil(g, baliza, 0.6, 0.6, 1.2, 0, 0, 552.1, 8);
  return normalizar(g, {altura: 553.33});
};

/**
 * Cristo Redentor (1931). Estatua de 30 m sobre pedestal de 8 m; brazos de 28 m de punta a punta; cabeza de 3,75 m;
 * hormigón armado revestido de teselas de esteatita gris clara. Terrazas del mirador del Corcovado (escaleras y
 * plataformas de 40 × 22 m ±4). Mira al sureste, a la bahía: aquí, a −y.
 */
const cristoRedentor = () => {
  const g = new THREE.Group();
  const est = piedra('#E2E0D8', 1.4, 0.8, 12, 6, 63);
  const horm = piedra('#CFC9BC', 3, 0.9, 6, 3, 65);
  // Terrazas y escalinata del mirador, sobre la roca de la cumbre.
  extr(g, roca('#C9BBA2', 30), 'crRoca', [[-24, -16], [-8, -22], [14, -20], [26, -6], [22, 14], [4, 22], [-16, 18], [-26, 4]], 5, 0, 0, 0,
    [], 1.2);
  caja(g, horm, 40, 22, 1.2, 0, 0, 5);
  caja(g, horm, 16, 14, 2.4, 0, 0, 6.2);
  for (const s of [-1, 1]) balaustradaSimple(g, horm, 40, 0, s * 11, 6.2);
  // Pedestal (8 m) con la capilla.
  loft(g, horm, 'crPedestal', [{z: 0, pts: rect(9.5, 9.5)}, {z: 7.4, pts: rect(8.6, 8.6)}], 0, 0, 8.6);
  caja(g, horm, 9.4, 9.4, 0.6, 0, 0, 16);
  caja(g, std('#3A3732', 0.9), 2.2, 0.2, 3, 0, -4.8, 8.6);
  const zs = 16.6;
  // Túnica con pliegues verticales, más ancha abajo.
  const sec = (z: number, rx: number, ry: number, amp: number) => ({z: zs + z, pts: Array.from({length: 48}, (_, i) => {
    const a = (i / 48) * PI * 2;
    const r = 1 + amp * Math.sin(a * 11);
    return [Math.cos(a) * rx * r, Math.sin(a) * ry * r] as P2;
  })});
  malla(g, geoLoft('crTunica', [sec(0, 3.7, 3.0, 0.045), sec(6.5, 3.35, 2.6, 0.04), sec(14, 3.2, 2.3, 0.03), sec(19.5, 3.5, 2.2, 0.025),
    sec(23.2, 4.0, 2.2, 0.01), sec(24.4, 3.4, 2.0, 0), sec(25.3, 1.2, 1.2, 0)], true, true), est);
  // Brazos abiertos (28 m) con las mangas colgantes y manos.
  for (const s of [-1, 1]) {
    tubo(g, est, [V(s * 2.6, 0, zs + 23.4), V(s * 7, 0, zs + 23.5), V(s * 11.5, 0, zs + 23.4), V(s * 13.2, -0.1, zs + 23.2)], 1.05, 12, 16);
    // Manga colgante: paño plano bajo el brazo, ancho junto al cuerpo y estrecho en la muñeca.
    const manga = perfilXZ(g, est, 'crManga', [[0, 0.6], [2.2, 0.15], [5.4, -0.9], [8.4, -0.5], [10.4, 0.2], [10.6, 1.1], [0, 1.2]], 1.5,
      s * 2.4, 0.05, zs + 22.6);
    manga.scale.x = s;
    malla(g, memo('mae:crMano', () => hornear(new THREE.SphereGeometry(1, 12, 8).scale(1.6, 0.45, 1.0))), est, s * 13.9, -0.1, zs + 23.1);
  }
  // Cabeza (3,75 m) inclinada hacia delante y cabello.
  malla(g, memo('mae:crCuello', () => hornear(new THREE.CylinderGeometry(0.95, 1.1, 1.6, 12).rotateX(PI / 2).translate(0, 0, 0.8))), est,
    0, -0.1, zs + 24.9);
  const cab = malla(g, memo('mae:crCabeza', () => hornear(new THREE.SphereGeometry(1, 18, 14).scale(1.25, 1.4, 1.85))), est, 0, -0.25,
    zs + 28.1);
  cab.rotation.x = 0.18;
  malla(g, memo('mae:crPelo', () => hornear(new THREE.SphereGeometry(1, 14, 10, 0, PI * 2, 0, PI * 0.55).scale(1.32, 1.46, 1.5))), est,
    0, -0.12, zs + 28.4);
  // Corazón en relieve.
  malla(g, memo('mae:crCorazon', () => hornear(new THREE.SphereGeometry(0.55, 10, 8).scale(1, 0.4, 1))), est, -0.9, -2.15, zs + 20.8);
  return normalizar(g, {altura: 38 + 8.6});
};

/** Pretil macizo bajo (terrazas, miradores). */
const balaustradaSimple = (g: THREE.Object3D, m: THREE.Material, L: number, x: number, y: number, z: number, giro = 0) => {
  const o = caja(g, m, L, 0.5, 1.1, x, y, z);
  o.rotation.z = giro;
  return o;
};

/** Copia de un material visible por las dos caras (muros curvos finos que se ven por dentro y por fuera). */
const doble = (m: THREE.Material) => mat(`doble${m.uuid}`, () => {
  const c = m.clone();
  c.side = THREE.DoubleSide;
  return c;
});

// ── Roma, Ciudad del Vaticano y Pisa ─────────────────────────────────────────────

/**
 * Coliseo (anfiteatro Flavio, 80 d. C.). Elipse de 189 × 156 m y 48 m de alto; arena de 87 × 55 m; 80 arcos por
 * nivel en tres órdenes (toscano, jónico, corintio) y ático con ventanas; niveles de 10,5 · 11,9 · 11,6 · 14 m (±0,5).
 * Ruina tal cual: el anillo exterior solo se conserva entero en el lado norte (+y, 41 % del perímetro, con los
 * espolones de ladrillo de Stern y Valadier en los extremos); al sur asoma el segundo anillo (34 m). Hipogeo a la
 * vista y la plataforma de madera reconstruida sobre un tercio de la arena. Travertino.
 */
const coliseo = () => {
  const g = new THREE.Group();
  const trav = piedra('#E2D6BD', 4, 0.92, 8, 3, 67);
  const travD = doble(trav);
  const ladr = ladrillo('#E8DCCB', 3, 'romano', [170, 128, 98]);
  const a = 94.5, b = 78;
  const perim = (aa: number, bb: number) => PI * (3 * (aa + bb) - Math.sqrt((3 * aa + bb) * (aa + 3 * bb)));
  const n = 160;
  // Anillo exterior conservado (arco norte) con remate quebrado en los extremos.
  const t0 = PI * 0.08, t1 = PI * 0.92;
  const ext = elipse(a, b, t0, t1, n / 2);
  const paso1 = perim(a, b) / 80;
  const rotura = (i: number, N: number) => {
    const d = Math.min(i, N - i);
    return d >= 6 ? 48 : 48 - (6 - d) * 6.5;
  };
  malla(g, geoMuroCurvo(ext, 0, (i) => rotura(i, ext.length - 1), 48, paso1), arcadaColiseo(1));
  // Segundo anillo (completo) y tercer anillo (muro macizo bajo la cavea).
  const a2 = a - 5.6, b2 = b - 5.6;
  const anillo2 = elipse(a2, b2, 0, PI * 2, n);
  const paso2 = perim(a2, b2) / 80;
  malla(g, geoMuroCurvo(anillo2, 0, (i) => {
    const t = (i / n) * PI * 2;
    return t > t0 - 0.05 && t < t1 + 0.05 ? 48 : 34 - Math.abs(Math.sin(t * 7)) * 3;
  }, 48, paso2), arcadaColiseo(1));
  // Forjados de los pasillos entre los dos anillos (solo donde se conserva el exterior).
  for (const z of [10.5, 22.4, 34]) malla(g, geoCorona(a2, b2, a, b, z, z, t0, t1, 40), trav);
  const a3 = a - 12, b3 = b - 12;
  malla(g, geoMuroCurvo(elipse(a3, b3, 0, PI * 2, n), 0, () => 26, 1, 1), doble(piedra('#A89A80', 4, 0.95, 8, 3, 67)));
  // Cavea arruinada (ladrillo de las bóvedas a la vista) que baja hasta el podio.
  const aP = 43.5 + 4, bP = 27.5 + 4;
  malla(g, geoCorona(aP, bP, a3, b3, 5, 26, 0, PI * 2, n), ladr);
  malla(g, geoCorona(a3, b3, a2, b2, 26, 30, 0, PI * 2, n), ladr);
  // Muros radiales (cunei) que asoman bajo la cavea en el lado sur.
  const rad = memo('mae:colRadial', () => hornear(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5)));
  const radiales: number[][] = [];
  for (let k = 0; k < 80; k++) {
    const t = (k / 80) * PI * 2;
    if (t > t0 && t < t1) continue;
    radiales.push([Math.cos(t) * (a2 - 3.3), Math.sin(t) * (b2 - 3.3), 0, Math.atan2(Math.sin(t) / b2, Math.cos(t) / a2)]);
  }
  repetir(g, rad, ladr, radiales, undefined, () => [5.5, 1.4, 25]);
  // Podio y arena: hipogeo (galerías paralelas al eje mayor) y plataforma de madera al este.
  malla(g, geoMuroCurvo(elipse(aP, bP, 0, PI * 2, 64), 0, () => 5, 1, 1), travD);
  malla(g, memo('mae:colFondo', () => hornear(new THREE.CircleGeometry(1, 48).scale(43.5, 27.5, 1))), std('#7B6A55', 0.95), 0, 0, 0.05);
  const muros: number[][] = [];
  for (let y = -24; y <= 24; y += 3.2) {
    const L = 2 * 43.5 * Math.sqrt(Math.max(0, 1 - (y / 27.5) ** 2)) - 3;
    if (L > 4) muros.push([0, y, 0, 0, 1, L]);
  }
  repetir(g, memo('mae:colHipo', () => hornear(new THREE.BoxGeometry(1, 0.9, 5.5).translate(0, 0, 2.75))), ladr, muros.map(([x, y]) =>
    [x, y, 0]), undefined, (i) => [muros[i][5], 1, 1]);
  malla(g, geoExtr('colTarima', elipse(43.5, 27.5, -PI * 0.3, PI * 0.3, 16), 0.4), std('#9A7552', 0.85), 0, 0, 5.4);
  // Espolones de ladrillo en los extremos del anillo exterior.
  for (const t of [t0, t1]) {
    const x = Math.cos(t) * a, y = Math.sin(t) * b;
    const o = loft(g, ladr, 'colEspolon', [{z: 0, pts: rect(14, 9)}, {z: 40, pts: rect(4, 9)}], x, y, 0);
    o.rotation.z = Math.atan2(y, x) + (t < PI / 2 ? -PI / 2 : PI / 2) * 0.9;
  }
  // Explanada de travertino.
  malla(g, geoCorona(a, b, a + 9, b + 9, 0.02, 0.02, 0, PI * 2, 64), piedra('#CFC4AD', 6, 0.95, 4, 2, 69));
  return normalizar(g, {altura: 48});
};

/**
 * Basílica de San Pedro y plaza de Bernini. Fachada de Maderno de 114,7 m de ancho y 45,5 m de alto; basílica de
 * 220 m de largo; cúpula de Miguel Ángel de 136,57 m hasta la cruz (42 m de diámetro exterior ±1, tambor con 16
 * contrafuertes de columnas pareadas, linterna); cúpulas menores. Plaza oval de 240 m de ancho con la columnata de
 * cuatro filas (284 columnas, 140 santos), el obelisco de 25,5 m (41 m con basa y cruz) y las dos fuentes. Fondo del
 * óvalo 196 m ±6; nave y crucero, anchos ±4 m.
 */
const sanPedro = () => {
  const g = new THREE.Group();
  const trav = piedra('#E9DFC9', 5, 0.85, 8, 3, 71);
  const fach = ventanas('sanPedro', {muro: '#E6DBC4', cielo: '#7E8C96', suelo: '#2E3236', marco: '#F2EADA', cols: 1, filas: 1, hu: 0.35,
    hv: 0.5, alfeizar: 0.25, semilla: 73}, 6, 9, 0.85, 0);
  const plomo = cubierta('#8C9497', 3, 0.5);
  const cupula = cubierta('#7F8E95', 2.2, 0.55);
  const col = geoColumna(1.4, 27.5, 'corintio', 16);
  // Cuerpo de la basílica (planta de cruz latina) con cubiertas a dos aguas.
  malla(g, geoExtr('spNave', rect(58, 112, 0, 56 + 12), 46, [], 0), [plomo, fach], 0, 0, 0);
  tejado2(g, plomo, 112, 30, 8, 0, 68, 46, PI / 2);
  malla(g, geoExtr('spCrucero', rect(140, 58, 0, 150), 46, [], 0), [plomo, fach], 0, 0, 0);
  tejado2(g, plomo, 120, 30, 8, 0, 150, 46);
  for (const s of [-1, 1]) {
    malla(g, geoExtr('spAbsLat', elipse(29, 18, s > 0 ? -PI / 2 : PI / 2, s > 0 ? PI / 2 : PI * 1.5, 16), 46), [plomo, fach], s * 70, 150, 0);
  }
  malla(g, geoExtr('spAbside', elipse(29, 26, 0, PI, 16), 46), [plomo, fach], 0, 179, 0);
  // Fachada: ático, ocho columnas gigantes y cuatro pilastras, frontón central, balcón de las bendiciones, relojes.
  caja(g, trav, 114.7, 12, 38, 0, 6, 0);
  columnas(g, col, marmol('#EFE7D6'), [-26, -14, -4.5, 4.5, 14, 26].map((x) => [x, -0.8, 1.5]).concat([[-50, -0.4, 1.5], [-38, -0.4, 1.5],
    [38, -0.4, 1.5], [50, -0.4, 1.5]]));
  caja(g, trav, 116, 13.5, 1.5, 0, 6, 0);
  caja(g, trav, 115.4, 13.4, 5.5, 0, 6, 29);
  fronton(g, trav, 34, 6.5, 13.6, 0, 6, 34.5);
  caja(g, trav, 115, 12, 7.5, 0, 6.5, 38);
  for (const x of [-30, -20, -10, 10, 20, 30]) perfilXZ(g, std('#2E2A26', 0.9), 'spVano', arco(0, 0, 4.5, 8.5), 0.3, x, -0.1, 6);
  // Santos del ático (Cristo, el Bautista y once apóstoles, 5,7 m).
  const santo = memo('mae:spSanto', () => hornear(new THREE.CapsuleGeometry(0.75, 3.8, 4, 8).rotateX(PI / 2).translate(0, 0, 2.6)));
  repetir(g, santo, marmol('#E9E3D6'), Array.from({length: 13}, (_, i) => [-42 + i * 7, 1, 45.5]));
  for (const s of [-1, 1]) {
    caja(g, trav, 12, 12, 45.5, s * 63, 6, 0);
    malla(g, memo('mae:spReloj', () => hornear(new THREE.CircleGeometry(2.6, 32).rotateX(PI / 2), {uv: false})), reloj(), s * 63, -0.1, 39);
    torno(g, cupula, 'spCupulaReloj', cupulaPts(3.6, 4, 2, 8), s * 63, 6, 45.5, 16);
  }
  // Tambor, cúpula nervada de doble casquete, linterna y cruz.
  const yC = 150, zT = 46;
  cil(g, trav, 25, 25, 6, 0, yC, zT, 32);
  cil(g, fach, 21.5, 21.5, 20, 0, yC, zT + 6, 32);
  for (let k = 0; k < 16; k++) {
    const t = (k / 16) * PI * 2;
    const o = caja(g, trav, 3.4, 5.5, 20, Math.cos(t) * 22.8, yC + Math.sin(t) * 22.8, zT + 6);
    o.rotation.z = t;
    columnas(g, geoColumna(0.7, 15.5, 'corintio', 10), marmol('#EFE7D6'), [-1.4, 1.4].map((d) => [Math.cos(t) * 25.3 - Math.sin(t) * d,
      yC + Math.sin(t) * 25.3 + Math.cos(t) * d, zT + 6]));
  }
  cil(g, trav, 25.6, 25.6, 3, 0, yC, zT + 26, 32);
  const zD = zT + 33.27;
  cil(g, trav, 22, 21.5, zD - zT - 29, 0, yC, zT + 29, 32);
  // Casquete algo apuntado (perfil de Della Porta).
  const perfil: P2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = (i / 16) * PI / 2;
    perfil.push([21.2 * Math.cos(t) * (1 - 0.06 * Math.sin(t)), 33 * Math.sin(t) ** 0.95]);
  }
  perfil[16] = [5.2, 32.6];
  torno(g, cupula, 'spCasquete', perfil, 0, yC, zD, 48);
  for (let k = 0; k < 16; k++) {
    const t = (k / 16) * PI * 2;
    tubo(g, trav, perfil.slice(0, 16).map(([r, z]) => V(Math.cos(t) * (r + 0.4), yC + Math.sin(t) * (r + 0.4), zD + z)), 0.65, 5, 20);
  }
  // Linterna con 16 columnas pareadas, cupulín, bola y cruz.
  const zL = zD + 32.6;
  cil(g, trav, 6.2, 6.2, 1.2, 0, yC, zL, 16);
  cil(g, fach, 4.3, 4.3, 9, 0, yC, zL + 1.2, 16);
  columnas(g, geoColumna(0.42, 8, 'corintio', 8), marmol('#EFE7D6'), anillo(16, 5.5, zL + 1.2, 0, 5.5, 0, yC));
  cil(g, trav, 6.0, 6.0, 1.4, 0, yC, zL + 9.6, 16);
  torno(g, cupula, 'spCupulin', [[5.2, 0], [4.6, 2.4], [2.6, 5], [1.2, 6.5], [0.8, 7]], 0, yC, zL + 11, 16);
  malla(g, memo('mae:spBola', () => hornear(new THREE.SphereGeometry(1.25, 14, 10))), dorado(), 0, yC, zL + 19.1);
  caja(g, dorado(), 0.5, 0.5, 4.4, 0, yC, zL + 20.3);
  caja(g, dorado(), 2.6, 0.5, 0.5, 0, yC, zL + 23.1);
  // Cúpulas menores (Gregoriana y Clementina).
  for (const s of [-1, 1]) {
    cil(g, fach, 6.2, 6.2, 8, s * 40, 112, 46, 16);
    torno(g, cupula, 'spMenor', cupulaPts(6.6, 8, 0, 10), s * 40, 112, 54, 24);
    cil(g, trav, 1.6, 1.4, 5, s * 40, 112, 62, 8);
  }
  // Plaza: piazza retta, óvalo con columnata de cuatro filas y estatuas, obelisco y fuentes.
  const pav = piedra('#C9BCA3', 7, 0.95, 4, 2, 75);
  malla(g, geoExtr('spRetta', [[-57, 0], [-46, -96], [46, -96], [57, 0]], 0.3), pav, 0, 0, 0);
  const yO = -96 - 98, aO = 120, bO = 98;
  malla(g, memo('mae:spOvalo', () => hornear(new THREE.CircleGeometry(1, 64).scale(aO, bO, 1))), pav, 0, yO, 0.2);
  const colT = geoColumna(0.8, 13, 'dorico', 12);
  const santos: number[][] = [];
  for (const s of [-1, 1]) {
    const ta = s > 0 ? -1.15 : PI - 1.15, tb = s > 0 ? 1.15 : PI + 1.15;
    for (let f = 0; f < 4; f++) {
      columnas(g, colT, trav, elipse(aO + 2 + f * 4.6, bO + 2 + f * 4.6, ta, tb, 34, 0, yO).map(([x, y]) => [x, y, 0.3]));
    }
    malla(g, geoCorona(aO, bO, aO + 18, bO + 18, 13.3, 13.3, ta, tb, 40), trav, 0, yO, 0);
    malla(g, geoMuroCurvo(elipse(aO, bO, ta, tb, 40, 0, yO), 13.3, () => 3.6, 1, 1), doble(trav));
    malla(g, geoMuroCurvo(elipse(aO + 18, bO + 18, ta, tb, 40, 0, yO), 13.3, () => 3.6, 1, 1), doble(trav));
    malla(g, geoCorona(aO, bO, aO + 18, bO + 18, 16.9, 16.9, ta, tb, 40), trav, 0, yO, 0);
    santos.push(...elipse(aO + 1, bO + 1, ta, tb, 34, 0, yO).map(([x, y]) => [x, y, 15.2]));
    // Brazos rectos hacia la fachada.
    const p0: P2 = [s * (aO + 9) * Math.cos(1.15), yO + (bO + 9) * Math.sin(1.15)];
    const p1: P2 = [s * 62, -2];
    const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const o = caja(g, fach, 12, L, 17, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, 0);
    o.rotation.z = -Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
  }
  repetir(g, santo, marmol('#E9E3D6'), santos.map(([x, y, z]) => [x, y, z - 1.5, 0, 0.6]));
  // Obelisco vaticano (25,5 m; 41 m con basa y cruz) y fuentes de Maderno y Bernini.
  loft(g, trav, 'spObBasa', [{z: 0, pts: rect(8, 8)}, {z: 8.25, pts: rect(6.2, 6.2)}], 0, yO, 0.2);
  loft(g, piedra('#C8A68A', 3, 0.7, 4, 1, 77), 'spObelisco', [{z: 0, pts: rect(2.7, 2.7)}, {z: 25.3, pts: rect(1.8, 1.8)}], 0, yO, 8.45);
  piramide(g, piedra('#C8A68A', 3, 0.7, 4, 1, 77), 1.8, 1.8, 1.4, 0, yO, 33.75);
  caja(g, dorado(), 0.3, 0.3, 5.2, 0, yO, 35.1);
  for (const s of [-1, 1]) {
    torno(g, trav, 'spFuente', [[7, 0], [7, 0.9], [6.4, 0.9], [6.4, 0.4], [1.2, 0.4], [1.0, 3.5], [3.5, 4], [3.5, 4.5], [0.8, 4.6], [0.6, 6.6],
      [2, 7], [0.01, 7.3]], s * 48, yO, 0.2, 24);
    malla(g, memo('mae:spAgua', () => hornear(new THREE.CircleGeometry(6.4, 24).translate(0, 0, 0.75))), agua(), s * 48, yO, 0.2);
  }
  return normalizar(g, {altura: 136.57});
};

/**
 * Torre de Pisa (campanile, 1372). 55,86 m por el lado bajo y 56,67 m por el alto; inclinación de 3,97° (tras la
 * consolidación de 2001) hacia el sur, aquí −y. Diámetro exterior en la base 15,48 m; planta baja con 15 arcos
 * ciegos, seis galerías de 30 arcos y el campanario. Mármol blanco de San Giuliano.
 */
const torrePisa = () => {
  const g = new THREE.Group();
  const marm = marmol('#F2EEE5', 4);
  const t = new THREE.Group();
  const R = 7.74;
  cil(t, marm, R + 0.3, R + 0.3, 1.2, 0, 0, 0, 32);
  cil(t, marm, R, R, 11.4, 0, 0, 1.2, 32);
  columnas(t, geoColumna(0.38, 9.2, 'corintio', 8), marm, anillo(15, R + 0.2, 1.4));
  for (let k = 0; k < 15; k++) {
    const a = (k / 15 + 1 / 30) * PI * 2;
    const o = perfilXZ(t, std('#DCD5C6', 0.7), 'pisaCiego', arco(0, 0, 2.6, 8.4), 0.2, Math.cos(a) * (R + 0.02), Math.sin(a) * (R + 0.02),
      2.0);
    o.rotation.z = a + PI / 2;
  }
  let z = 12.6;
  for (let k = 0; k < 6; k++) {
    const h = 6.28;
    torno(t, marm, `pisaCornisa`, [[R + 0.55, 0], [R + 0.55, 0.7], [R - 0.2, 0.7], [R - 0.2, 0]], 0, 0, z, 40);
    cil(t, std('#A8A091', 0.8), R - 1.5, R - 1.5, h, 0, 0, z, 32);
    torno(t, arcadaPisa(30), 'pisaGaleria', [[R, 0], [R, h - 0.7]], 0, 0, z + 0.7, 60, true);
    z += h;
  }
  torno(t, marm, 'pisaCornisa', [[R + 0.55, 0], [R + 0.55, 0.7], [R - 0.2, 0.7], [R - 0.2, 0]], 0, 0, z, 40);
  const Rb = 5.6;
  cil(t, std('#A8A091', 0.8), Rb - 0.6, Rb - 0.6, 3.6, 0, 0, z + 0.7, 24);
  torno(t, arcadaPisa(16), 'pisaCampanario', [[Rb, 0], [Rb, 3.6]], 0, 0, z + 0.7, 48, true);
  cil(t, marm, Rb + 0.3, Rb + 0.3, 0.6, 0, 0, z + 4.3, 32);
  torno(t, cubierta('#8D8F8C', 2, 0.4), 'pisaTecho', [[Rb, 0], [3.5, 0.5], [0.01, 0.7]], 0, 0, z + 4.9, 24);
  t.rotation.x = THREE.MathUtils.degToRad(3.97);
  t.position.z = -0.4;
  g.add(t);
  // Prado de la Piazza dei Miracoli.
  malla(g, memo('mae:pisaPrado', () => hornear(new THREE.CircleGeometry(22, 32).translate(0, -2, 0.02))), hierba());
  return normalizar(g, {altura: 56.67});
};

// ── Barcelona ────────────────────────────────────────────────────────────────────

/**
 * Sagrada Família (Gaudí, 1882–2026). Torre de Jesucristo de 172,5 m con la cruz (coronada en 2026), torre de la
 * Virgen (138 m, estrella de 12 puntas), cuatro evangelistas (135 m), cuatro campanarios de la fachada del
 * Nacimiento (98–107 m, al este, +x) y cuatro de la Pasión (107–112 m, al oeste); nave de 90 × 45 m con bóvedas a
 * 45 m y el crucero de 60 m. Fachada de la Gloria (−y) aún sin torres. Alturas de los campanarios ±2 m.
 */
const sagradaFamilia = () => {
  const g = new THREE.Group();
  const pie = piedra('#D9C9A8', 4, 0.9, 10, 4, 79);
  const cal = calado(4, 3);
  const mosaico = franjas('sagrada', ['#C33A2C', '#E9B940', '#F4EFE6', '#3B7A57'], 0, true, 4);
  const blanco = std('#F2EFE8', 0.5);
  // Nave y crucero.
  caja(g, pie, 45, 90, 30, 0, 0, 0);
  caja(g, pie, 60, 30, 30, 0, 6, 0);
  tejado2(g, piedra('#CDB98F', 3, 0.9, 12, 4, 79), 90, 22, 9, 0, 0, 30, PI / 2);
  tejado2(g, piedra('#CDB98F', 3, 0.9, 12, 4, 79), 60, 22, 9, 0, 6, 30);
  // Linternas de los lucernarios sobre las naves laterales (hiperboloides).
  const linterna = memo('mae:sfLinterna', () => geoTorno('sfLinterna', [[2.4, 0], [1.4, 3], [1.1, 5], [1.7, 7], [0.01, 9]], 12));
  const lint: number[][] = [];
  for (let y = -36; y <= 40; y += 8) for (const s of [-1, 1]) lint.push([s * 18, y, 30]);
  repetir(g, linterna, pie, lint);
  repetir(g, memo('mae:sfFruto', () => hornear(new THREE.SphereGeometry(1.1, 10, 8))), mosaico, lint.map(([x, y, z]) => [x, y, z + 9.6]));
  // Ábside.
  malla(g, geoExtr('sfAbside', elipse(22.5, 16, 0, PI, 16), 32), [pie, pie], 0, 45, 0);
  // Campanarios: tronco cilíndrico, paraboloide calado y pináculo de mosaico (obispal).
  const campanario = (x: number, y: number, h: number, r: number) => {
    const hc = h * 0.42, hp = h * 0.44, hf = h - hc - hp;
    cil(g, pie, r, r * 0.92, hc, x, y, 0, 16);
    torno(g, cal, `sfPar${h}`, Array.from({length: 9}, (_, i) => {
      const t = i / 8;
      return [Math.max(0.6, r * 0.92 * Math.sqrt(1 - t * 0.93)), t * hp] as P2;
    }), x, y, hc, 16, true);
    torno(g, mosaico, `sfPin${h}`, [[r * 0.3, 0], [r * 0.55, hf * 0.15], [r * 0.48, hf * 0.45], [r * 0.25, hf * 0.8], [0.01, hf]], x, y,
      hc + hp, 10, true);
    malla(g, memo('mae:sfBola', () => hornear(new THREE.SphereGeometry(1, 10, 8))), blanco, x, y, h - hf * 0.12);
  };
  [98, 107, 107, 98].forEach((h, i) => campanario(28, -21 + i * 14, h, 4.6));
  [107, 112, 112, 107].forEach((h, i) => campanario(-28, -21 + i * 14, h, 4.6));
  // Torres centrales: evangelistas, Virgen y Jesucristo (piedra clara y vidrio, aristas de cerámica blanca).
  const central = (x: number, y: number, h: number, r: number, clave: string) => {
    const pts: P2[] = [[r, 0], [r * 0.97, h * 0.35], [r * 0.85, h * 0.6], [r * 0.62, h * 0.8], [r * 0.3, h * 0.94], [0.01, h]];
    torno(g, cal, `sfCen${clave}`, pts, x, y, 0, 12, true);
    const ner: [THREE.Vector3, THREE.Vector3][] = [];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * PI * 2;
      for (let i = 0; i + 1 < pts.length; i++) {
        ner.push([V(x + Math.cos(a) * pts[i][0] * 1.01, y + Math.sin(a) * pts[i][0] * 1.01, pts[i][1]),
          V(x + Math.cos(a) * pts[i + 1][0] * 1.01, y + Math.sin(a) * pts[i + 1][0] * 1.01, pts[i + 1][1])]);
      }
    }
    varillas(g, blanco, ner, 0.35);
  };
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    central(sx * 13, 6 + sy * 13, 135, 5.2, 'ev');
    malla(g, memo('mae:sfSimbolo', () => hornear(new THREE.IcosahedronGeometry(1.6, 0))), dorado(), sx * 13, 6 + sy * 13, 135.5);
  }
  central(0, 36, 138, 6.5, 'maria');
  const estrella = std('#F7F3E8', 0.3);
  luminoso(estrella as THREE.MeshStandardMaterial, '#FFF2CC', 1.6);
  malla(g, memo('mae:sfEstrella', () => hornear(new THREE.IcosahedronGeometry(3.75, 0))), estrella, 0, 36, 140);
  central(0, 6, 155, 9, 'jesus');
  // Cruz de cuatro brazos de la torre de Jesucristo (17 m de vidrio y cerámica blanca).
  const cruz = std('#FBFAF6', 0.35);
  luminoso(cruz as THREE.MeshStandardMaterial, '#FFFFFF', 1.2);
  caja(g, cruz, 2.6, 2.6, 17.5, 0, 6, 155);
  caja(g, cruz, 13.6, 2.6, 2.6, 0, 6, 164);
  caja(g, cruz, 2.6, 13.6, 2.6, 0, 6, 164);
  // Fachada de la Gloria en obra (pórtico bajo) y escalinata.
  caja(g, pie, 50, 10, 18, 0, -50, 0);
  for (let i = 0; i < 7; i++) cil(g, pie, 1.3, 1.1, 16, -18 + i * 6, -55.5, 0, 12);
  return normalizar(g, {altura: 172.5});
};

// ── Berlín ───────────────────────────────────────────────────────────────────────

/**
 * Puerta de Brandeburgo (Langhans, 1791). 26 m de alto con la cuadriga, 65,5 m de ancho (con las casetas
 * laterales) y 11 m de fondo; doce columnas dóricas de 15 m (1,75 m de diámetro) en dos filas, cinco pasos (el
 * central de 5,65 m); entablamento con triglifos, ático con relieves y la cuadriga de cobre de Schadow (5 m ±0,3).
 * Arenisca de Elba. Mira al este, al Pariser Platz: aquí, a −y.
 */
const puertaBrandeburgo = () => {
  const g = new THREE.Group();
  const are = piedra('#E3D9C3', 3.5, 0.88, 10, 3, 81);
  const cobreV = cobre(3);
  const col = geoColumna(0.875, 13.5, 'dorico', 18);
  const xs = [-14.8, -9.25, -3.7, 3.7, 9.25, 14.8];
  caja(g, are, 33.4, 12.4, 1.5, 0, 0, 0);
  columnas(g, col, estriado('#ECE3CF'), [...xs.map((x) => [x, -4.6, 1.5]), ...xs.map((x) => [x, 4.6, 1.5])]);
  // Muros entre los pasos (de columna a columna, en fondo).
  for (const x of xs) caja(g, are, 1.5, 8.2, 13.5, x, 0, 1.5);
  // Entablamento con triglifos y metopas, cornisa, ático escalonado con relieve.
  caja(g, are, 33.2, 11.4, 1.6, 0, 0, 15);
  caja(g, are, 33.2, 11.4, 1.8, 0, 0, 16.6);
  const trig = memo('mae:bbTriglifo', () => hornear(new THREE.BoxGeometry(0.8, 0.15, 1.6).translate(0, 0, 0.8)));
  repetir(g, trig, std('#CDBF9F', 0.9), Array.from({length: 28}, (_, i) => [-15.9 + i * 1.18, -5.76, 16.7]).concat(
    Array.from({length: 28}, (_, i) => [-15.9 + i * 1.18, 5.76, 16.7, PI])));
  caja(g, are, 34, 12.2, 0.8, 0, 0, 18.4);
  caja(g, are, 21, 9, 1.6, 0, 0, 19.2);
  caja(g, std('#CFC4AA', 0.9), 15, 0.3, 1.2, 0, -4.6, 19.4);
  caja(g, are, 14, 7, 0.6, 0, 0, 20.8);
  // Cuadriga: cuatro caballos, carro y Victoria con la vara de la cruz de hierro y el águila (mira a −y).
  const zq = 21.4;
  const caballo = memo('mae:bbCaballo', () => {
    const cuerpo = new THREE.CapsuleGeometry(0.55, 1.6, 4, 8).rotateX(PI / 2).rotateX(PI / 2).translate(0, 0, 1.8);
    const cuello = new THREE.CapsuleGeometry(0.3, 0.9, 4, 6).rotateX(0.6).translate(0, -1.35, 2.6);
    const cabeza = new THREE.CapsuleGeometry(0.22, 0.6, 4, 6).rotateX(1.3).translate(0, -1.85, 3.0);
    const patas = [[-0.3, -0.9], [0.3, -0.9], [-0.3, 0.9], [0.3, 0.9]].map(([x, y]) =>
      new THREE.CylinderGeometry(0.11, 0.09, 1.5, 5).rotateX(PI / 2).translate(x, y, 0.75));
    patas[0].rotateX(-0.6).translate(0, -0.3, 0.5);
    const geo = mergeGeometries([cuerpo, cuello, cabeza, ...patas].map((x) => x.toNonIndexed()));
    return hornear(geo, {ao: 0.75});
  });
  repetir(g, caballo, cobreV, [-1.95, -0.65, 0.65, 1.95].map((x, i) => [x, -1.6, zq, (i - 1.5) * 0.08]));
  loft(g, cobreV, 'bbCarro', [{z: 0, pts: rect(2.6, 1.6)}, {z: 1.4, pts: rect(2.8, 1.9)}], 0, 0.6, zq + 0.4);
  for (const s of [-1, 1]) {
    const r = malla(g, memo('mae:bbRueda', () => hornear(new THREE.TorusGeometry(0.75, 0.08, 6, 16).rotateY(PI / 2))), cobreV, s * 1.45,
      0.7, zq + 0.8);
    r.userData.rueda = true;
  }
  malla(g, memo('mae:bbVictoria', () => hornear(new THREE.CapsuleGeometry(0.42, 2.0, 4, 8).rotateX(PI / 2).translate(0, 0, 1.4))), cobreV,
    0, 0.8, zq + 0.9);
  for (const s of [-1, 1]) {
    const ala = caja(g, cobreV, 1.6, 0.12, 0.7, s * 0.9, 1.1, zq + 3.0);
    ala.rotation.y = -s * 0.7;
  }
  varillas(g, cobreV, [[V(0.6, 0.7, zq + 1.5), V(0.8, 0.2, zq + 4.6)]], 0.06);
  torno(g, cobreV, 'bbCorona', [[0.55, 0], [0.6, 0.1], [0.55, 0.2]], 0.82, 0.18, zq + 4.0, 12).rotation.x = PI / 2;
  // Casetas laterales (Torhäuser) con pórticos dóricos.
  for (const s of [-1, 1]) {
    caja(g, are, 8.5, 8, 10, s * 21, 0, 0);
    caja(g, are, 8, 30, 8.5, s * 28.6, 2, 0);
    caja(g, are, 8.8, 31, 1.1, s * 28.6, 2, 8.5);
    columnas(g, geoColumna(0.45, 7.2, 'dorico', 12), estriado('#ECE3CF'), filaCol([s * 25.2, -15], [s * 32, -15], 4, 1.3));
    caja(g, are, 8.5, 3.4, 1.3, s * 28.6, -14.4, 0);
    caja(g, are, 8.5, 3.2, 1.0, s * 28.6, -14.4, 8.5);
    fronton(g, are, 8.8, 1.8, 3.2, s * 28.6, -14.4, 9.5);
  }
  return normalizar(g, {altura: 26});
};

/**
 * Reichstag (Wallot, 1894; Foster, 1999). 137 × 97 m; cornisa a 26 m ±1, torres de esquina a 40 m ±2; cúpula de
 * vidrio de 40 m de diámetro y 23,5 m de alto (cima a 47 m) con 24 costillas, 17 anillos, las dos rampas
 * helicoidales y el cono de 360 espejos. Pórtico oeste (−y) de seis columnas corintias con «DEM DEUTSCHEN VOLKE».
 * Dos patios interiores a ambos lados del salón de plenos (30 × 50 m ±4).
 */
const reichstag = () => {
  const g = new THREE.Group();
  const are = piedra('#C9BB9D', 4, 0.9, 10, 4, 83);
  const fach = ventanas('reichstag', {muro: '#CABC9E', cielo: '#94A5B0', suelo: '#30383E', marco: '#B6A887', cols: 1, filas: 1, hu: 0.42,
    hv: 0.55, alfeizar: 0.22, semilla: 85}, 4.8, 7, 0.85, 0);
  const techo = cubierta('#6F7476', 3, 0.4);
  malla(g, geoExtr('rtCuerpo', rect(137, 97), 23, [rect(30, 50, -38, 0), rect(30, 50, 38, 0)], 0), [techo, fach], 0, 0, 0);
  caja(g, are, 138.4, 98.4, 2.6, 0, 0, 0);
  caja(g, are, 138, 98, 1.4, 0, 0, 21.6);
  // Torres de esquina con banderas.
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    malla(g, geoExtr('rtTorre', rect(22, 22), 32, [], 0), [techo, fach], sx * 57.5, sy * 37.5, 0);
    caja(g, are, 23, 23, 2, sx * 57.5, sy * 37.5, 32);
    cil(g, acero('#D8DADB', 0.4), 0.15, 0.12, 13, sx * 57.5, sy * 37.5, 34, 6);
    const tela = new THREE.Group();
    ['#111111', '#DD0000', '#FFCC00'].forEach((c, i) => caja(tela, std(c, 0.8), 4.8, 0.08, 1.0, 2.4, 0, 2 - i * 1.0));
    tela.position.set(sx * 57.5, sy * 37.5, 43.6);
    g.add(tela);
  }
  // Pórtico oeste.
  caja(g, are, 44, 12, 4, 0, -54, 0);
  loft(g, are, 'rtEscalinata', [{z: 0, pts: rect(36, 10, 0, -5)}, {z: 4, pts: rect(36, 1, 0, -0.5)}], 0, -60, 0);
  columnas(g, geoColumna(1.0, 17, 'corintio', 14), marmol('#DCCFB3'), filaCol([-15, -57], [15, -57], 6, 4));
  caja(g, are, 36, 10, 3.4, 0, -54, 21);
  caja(g, std('#3A3631', 0.6), 22, 0.3, 1.0, 0, -59.1, 22.2);
  fronton(g, are, 37, 6, 10.6, 0, -54, 24.4);
  // Salón de plenos y cúpula de Foster.
  caja(g, are, 44, 50, 22.7, 0, 0, 0);
  caja(g, std('#9AA0A2', 0.6), 46, 46, 0.8, 0, 0, 22.7);
  const zc = 23.5;
  torno(g, vidrio('#B7CBD3', 0.38), 'rtCupula', cupulaPts(20, 23.5, 0, 16), 0, 0, zc, 48);
  const ac = acero('#C5CACD', 0.35);
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * PI * 2;
    tubo(g, ac, cupulaPts(20.1, 23.3, 0, 12).slice(0, 12).map(([r, z]) => V(Math.cos(a) * r, Math.sin(a) * r, zc + z)), 0.28, 4, 16);
  }
  for (let i = 1; i <= 16; i++) {
    const t = (i / 17) * PI / 2;
    const r = Math.cos(t) * 20.15, z = zc + Math.sin(t) * 23.55;
    torno(g, ac, `rtAnillo${i}`, [[r + 0.15, 0], [r + 0.15, 0.25], [r - 0.15, 0.25], [r - 0.15, 0]], 0, 0, z, 48);
  }
  // Rampas helicoidales (dos, desfasadas media vuelta) y cono de espejos.
  for (const fase of [0, PI]) {
    tubo(g, std('#E6E8E8', 0.5), Array.from({length: 61}, (_, i) => {
      const t = i / 60;
      const z = 1.5 + t * 19;
      const rr = Math.cos(Math.asin(Math.min(0.99, z / 23.5))) * 20 - 1.6;
      return V(Math.cos(fase + t * PI * 3) * rr, Math.sin(fase + t * PI * 3) * rr, zc + z);
    }), 0.7, 5, 120);
  }
  torno(g, inox(), 'rtCono', [[2.5, 0], [4, 6], [6.5, 13], [8.5, 17.5], [8.2, 17.6], [0.01, 17.6]], 0, 0, zc, 24);
  torno(g, ac, 'rtOculo', [[6.2, 0], [6.2, 0.8], [5.6, 0.8], [5.6, 0]], 0, 0, zc + 22.6, 24);
  return normalizar(g, {altura: 47});
};

// ── Moscú ────────────────────────────────────────────────────────────────────────

/**
 * Plaza Roja: catedral de San Basilio (1561) y torre Spásskaya del Kremlin. San Basilio: iglesia central de la
 * Intercesión con chapitel de 47,5 m; cuatro iglesias octogonales grandes en los puntos cardinales y cuatro menores
 * en diagonal, cada una con su cúpula de cebolla de franjas; galería de ladrillo rojo (huella 50 × 50 m ±5) y el
 * campanario. Torre Spásskaya: 71 m con la estrella de rubí (3,75 m), reloj de 6,12 m. Muralla de ladrillo de
 * 5–19 m con almenas de cola de golondrina (aquí 15 m ±2). La catedral queda a 120 m de la torre (±10).
 * Completan la Plaza Roja la torre Nikólskaya (70,4 m), la del Senado (34,3 m), la Beklemíshevskaya (46,2 m), el
 * Mausoleo de Lenin (12 m, gradas de 24 × 18 m ±2) y el adoquinado; tras la muralla asoman la cúpula del Palacio del
 * Senado (24,8 m de diámetro ±2), la catedral de la Dormición y el campanario de Iván el Grande (81 m). Las
 * distancias dentro del recinto están comprimidas (±30 m) para que la pieza siga siendo compacta. Orientación como en
 * la realidad: +x a lo largo de la plaza hacia el sur-sureste (San Basilio), −y hacia el Kremlin (oeste-suroeste).
 */
const kremlinSanBasilio = () => {
  const g = new THREE.Group();
  const lad = ladrillo('#FFFFFF', 3.5, 'kremlin', [150, 46, 38]);
  const blanco = std('#F1EDE4', 0.75);
  const verde = cubierta('#3E7A5A', 2, 0.35);
  const oro = dorado();
  // Muralla del Kremlin (eje x, en y = −60) con almenas.
  const wy = -60, x0 = -130, x1 = 50;
  caja(g, lad, x1 - x0, 6, 15, (x0 + x1) / 2, wy, 0);
  const almena = memo('mae:krAlmena', () => {
    // Merlón gibelino (cola de golondrina): rectángulo con la muesca en V arriba.
    const p = new THREE.Shape([[-1, 0], [1, 0], [1, 2.6], [0, 1.7], [-1, 2.6]].map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(p, {depth: 1.6, bevelEnabled: false}).rotateX(PI / 2).translate(0, 0.8, 0);
    return hornear(geo, {ao: 0.8});
  });
  const alm: number[][] = [];
  for (let x = x0 + 1.5; x < x1; x += 3.2) alm.push([x, wy + 2.2, 15]);
  repetir(g, almena, lad, alm);
  caja(g, lad, x1 - x0, 3.6, 0.6, (x0 + x1) / 2, wy - 1.2, 15);
  // Torre Spásskaya.
  const sx = -40, sy = wy;
  caja(g, lad, 16, 16, 30, sx, sy, 0);
  perfilXZ(g, std('#2C2622', 0.9), 'krPuerta', arco(0, 0, 5, 9), 0.3, sx, sy + 8.05, 0);
  caja(g, blanco, 16.6, 16.6, 1.2, sx, sy, 30);
  caja(g, lad, 13, 13, 10, sx, sy, 31.2);
  for (const giro of [0, PI / 2, PI, -PI / 2]) {
    const o = malla(g, memo('mae:krReloj', () => hornear(new THREE.CircleGeometry(3.06, 32).rotateX(PI / 2), {uv: false})), reloj(),
      sx + Math.sin(giro) * 6.55, sy - Math.cos(giro) * 6.55, 36.4);
    o.rotation.z = giro;
  }
  for (const [cx, cy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    cil(g, blanco, 0.7, 0.7, 4, sx + cx * 7, sy + cy * 7, 31.2, 8);
    cil(g, oro, 0.7, 0.05, 3, sx + cx * 7, sy + cy * 7, 35.2, 8);
  }
  caja(g, blanco, 13.6, 13.6, 1.0, sx, sy, 41.2);
  cil(g, lad, 5.6, 5.2, 9, sx, sy, 42.2, 8, PI / 8);
  for (let k = 0; k < 8; k++) {
    const a = PI / 8 + (k / 8) * PI * 2;
    cil(g, blanco, 0.45, 0.45, 9, sx + Math.cos(a) * 5.5, sy + Math.sin(a) * 5.5, 42.2, 6);
  }
  cil(g, verde, 5.6, 0.6, 15, sx, sy, 51.2, 8, PI / 8);
  cil(g, oro, 0.4, 0.2, 2, sx, sy, 66.2, 8);
  const rubi = std('#D0182A', 0.25);
  luminoso(rubi as THREE.MeshStandardMaterial, '#FF2A2A', 1.4);
  const estrella = malla(g, memo('mae:krEstrella', () => {
    const p: THREE.Vector2[] = [];
    for (let i = 0; i < 10; i++) {
      const a = PI / 2 + (i / 10) * PI * 2;
      const r = i % 2 ? 0.75 : 1.875;
      p.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
    }
    return hornear(new THREE.ExtrudeGeometry(new THREE.Shape(p), {depth: 0.5, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.15})
      .rotateX(PI / 2).translate(0, 0.25, 0), {ao: 1});
  }), rubi, sx, sy, 69.1);
  // San Basilio.
  const bx = 40, by = 50;
  caja(g, lad, 50, 50, 7, bx, by, 0);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
    perfilXZ(g, blanco, 'sbArquito', arco(0, 0, 2.6, 4.2), 0.3, bx - 20 + i * 5, by + s * 25.1, 1.2);
  }
  const iglesia = (x: number, y: number, rt: number, ht: number, rb: number, hb: number, colores: string[], clave: string, rombos = false) => {
    cil(g, lad, rt, rt * 0.95, ht, x, y, 7, 8, PI / 8);
    for (let k = 0; k < 8; k++) {
      const a = PI / 8 + (k / 8) * PI * 2;
      fronton(g, blanco, rt * 0.7, rt * 0.45, 0.4, x + Math.cos(a) * rt * 0.93, y + Math.sin(a) * rt * 0.93, 7 + ht - rt * 0.3, a + PI / 2);
    }
    cil(g, blanco, rb * 0.55, rb * 0.55, 1, x, y, 7 + ht, 16);
    cil(g, lad, rb * 0.5, rb * 0.5, hb * 0.35, x, y, 8 + ht, 16);
    torno(g, franjas(clave, colores, 1, rombos), `sb${clave}`, bulboPts(rb * 0.5, rb, hb), x, y, 8 + ht + hb * 0.35, 24, true);
    cil(g, oro, 0.25, 0.1, 3.5, x, y, 8 + ht + hb * 1.35, 6);
    caja(g, oro, 1.4, 0.15, 0.15, x, y, 8 + ht + hb * 1.35 + 2.6);
  };
  // Iglesia central de la Intercesión: octógono, kokóshniks y chapitel con su cebollita.
  cil(g, lad, 7, 7, 16, bx, by, 7, 8, PI / 8);
  for (let k = 0; k < 8; k++) {
    const a = PI / 8 + (k / 8) * PI * 2;
    fronton(g, blanco, 4.5, 3, 0.5, bx + Math.cos(a) * 6.6, by + Math.sin(a) * 6.6, 23, a + PI / 2);
  }
  cil(g, std('#E9E2D1', 0.8), 6.4, 1.6, 15, bx, by, 26, 8, PI / 8);
  cil(g, oro, 1.5, 1.5, 1.4, bx, by, 41, 8);
  torno(g, oro, 'sbCentral', bulboPts(0.9, 1.9, 3.4), bx, by, 42.4, 16);
  caja(g, oro, 0.2, 0.2, 1.8, bx, by, 45.7);
  const cardinal: [number, number, string[], boolean][] = [[0, -13, ['#2E7D4F', '#F2EEE6'], false], [13, 0, ['#C7362B', '#F2EEE6'], false],
    [0, 13, ['#2F6FA8', '#F2C94C'], false], [-13, 0, ['#E2A33A', '#3D7A50'], true]];
  cardinal.forEach(([dx, dy, c, r], i) => iglesia(bx + dx, by + dy, 4.6, 16, 3.6, 6.2, c, `card${i}`, r));
  const diag: [number, number, string[], boolean][] = [[10, -10, ['#C7362B', '#2E7D4F'], true], [10, 10, ['#E2A33A', '#2F6FA8'], false],
    [-10, 10, ['#3D7A50', '#E2A33A'], false], [-10, -10, ['#2F6FA8', '#F2EEE6'], true]];
  diag.forEach(([dx, dy, c, r], i) => iglesia(bx + dx, by + dy, 3.0, 11, 2.6, 4.6, c, `diag${i}`, r));
  // Campanario (al sureste) con chapitel.
  caja(g, lad, 6, 6, 14, bx + 22, by + 20, 0);
  cil(g, blanco, 3.6, 3.6, 6, bx + 22, by + 20, 14, 8, PI / 8);
  cil(g, verde, 3.8, 0.4, 9, bx + 22, by + 20, 20, 8, PI / 8);
  torno(g, oro, 'sbCampanario', bulboPts(0.5, 1.1, 2.0), bx + 22, by + 20, 29, 12);
  // Torre Nikólskaya (70,4 m, extremo norte de la plaza): cuerpo cuadrado, octógono gótico calado y chapitel verde.
  const nx = x0 + 6;
  caja(g, lad, 13, 13, 26, nx, wy, 0);
  perfilXZ(g, std('#2C2622', 0.9), 'krPuertaN', arco(0, 0, 4.4, 8), 0.3, nx, wy + 6.55, 0);
  caja(g, blanco, 13.6, 13.6, 1, nx, wy, 26);
  cil(g, lad, 5.8, 5.4, 14, nx, wy, 27, 8, PI / 8);
  for (const p of anillo(8, 5.6, 27, PI / 8)) cil(g, blanco, 0.4, 0.3, 16, p[0] + nx, p[1] + wy, 27, 6);
  cil(g, verde, 5.4, 0.5, 24, nx, wy, 41, 8, PI / 8);
  malla(g, estrella.geometry, rubi, nx, wy, 66.6);
  // Torre del Senado (34,3 m) y Mausoleo de Lenin (12 m, granito rojo y labradorita negra en gradas) al pie de la muralla.
  const mx = -90;
  caja(g, lad, 9, 9, 22, mx, wy, 0);
  cil(g, verde, 4.8, 0.4, 12.3, mx, wy, 22, 4, PI / 4);
  const granito = piedra('#8A3A32', 2, 0.55, 6, 3, 81);
  const negro = std('#2B2828', 0.4);
  const gradas: [number, number, number, THREE.Material][] = [[24, 18, 3.2, granito], [21, 15.6, 0.6, negro], [19, 13.6, 2.4, granito],
    [16.6, 11.6, 0.5, negro], [14.6, 9.8, 2.0, granito], [12, 8, 0.5, negro], [10, 6.6, 1.6, granito]];
  let zm = 0;
  for (const [w, l, h, m] of gradas) {
    caja(g, m, w, l, h, mx, wy + 16, zm);
    zm += h;
  }
  for (let i = 0; i < 6; i++) cil(g, negro, 0.25, 0.25, 1.2, mx - 4 + i * 1.6, wy + 16 + 3.2, zm, 8);
  caja(g, granito, 10, 6.6, 0.8, mx, wy + 16, zm + 1.2);
  // Tribunas laterales del mausoleo, gradas bajas de granito gris.
  for (const s of [-1, 1]) caja(g, piedra('#8E8B86', 3, 0.85, 4, 3, 83), 30, 6, 2.2, mx + s * 30, wy + 8, 0);
  // Torre Beklemíshevskaya (46,2 m), redonda, en la esquina sureste de la muralla.
  cil(g, lad, 7, 6.2, 30, x1, wy, 0, 24);
  cil(g, blanco, 7.2, 7.2, 1, x1, wy, 30, 24);
  cil(g, lad, 4, 3.8, 5, x1, wy, 31, 8, PI / 8);
  cil(g, verde, 4.2, 0.3, 10.2, x1, wy, 36, 8, PI / 8);
  // Detrás de la muralla: Palacio del Senado (cúpula verde con la bandera), catedral de la Dormición y el campanario
  // de Iván el Grande (81 m), los hitos que asoman desde la Plaza Roja. Posiciones ±15 m.
  const amarillo = std('#E6CF9A', 0.85);
  const fachSenado = ventanas('krSenado', {muro: '#E3C98F', cielo: '#B9C6CC', suelo: '#3E4246', marco: '#F4EFE4', cols: 2, filas: 1,
    hu: 0.4, hv: 0.55, alfeizar: 0.22, semilla: 87}, 3.2, 6.6, 0.8, 0);
  const senado = (x: number, y: number) => caja(g, fachSenado, 70, 18, 20, x, y, 0);
  senado(-90, -100);
  caja(g, blanco, 71, 19, 1.2, -90, -100, 20);
  cil(g, amarillo, 12, 12, 8, -90, -100, 20, 24);
  torno(g, verde, 'krCupulaSenado', cupulaPts(12.4, 8), -90, -100, 28, 32);
  cil(g, blanco, 0.2, 0.2, 9, -90, -100, 36, 6);
  caja(g, std('#C8322A', 0.8), 3, 0.1, 2, -88.5, -100, 42);
  // Dormición: cubo blanco y cinco cúpulas doradas.
  const piedraBlanca = piedra('#F2EEE4', 3, 0.85, 10, 3, 89);
  caja(g, piedraBlanca, 26, 34, 22, 0, -130, 0);
  // Zakomaras (remates de medio punto de cada crujía) y ventanas estrechas.
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) perfilXZ(g, piedraBlanca, 'krZakomara', arco(0, 0, 8.6, 4.3), 0.8, -8.66 + k * 8.66, -130 + s * 16.6, 22);
    for (let k = 0; k < 4; k++) perfilXZ(g, piedraBlanca, 'krZakomaraL', arco(0, 0, 8.5, 4.25), 0.8, s * 12.6, -130 - 12.75 + k * 8.5, 22,
      [], PI / 2);
    for (let k = 0; k < 3; k++) caja(g, std('#3A3631', 0.9), 1.0, 0.2, 3.4, -8.66 + k * 8.66, -130 + s * 17.05, 13);
  }
  for (const [dx, dy, r] of [[0, 0, 3.6], [-7, -9, 2.6], [7, -9, 2.6], [-7, 9, 2.6], [7, 9, 2.6]]) {
    cil(g, blanco, r * 0.9, r * 0.9, 7, dx, -130 + dy, 22, 16);
    torno(g, oro, `krDorm${r}`, bulboPts(r * 0.85, r * 1.15, r * 2.2), dx, -130 + dy, 29, 20);
  }
  // Campanario de Iván el Grande: octógonos superpuestos con arcadas, tambor y cúpula dorada (81 m).
  const ix = 40, iy = -130;
  const pisos: [number, number][] = [[9, 22], [8, 16], [7, 13], [6, 10]];
  let zi = 0;
  for (const [r, h] of pisos) {
    cil(g, blanco, r, r * 0.97, h, ix, iy, zi, 8, PI / 8);
    for (let k = 0; k < 8; k++) {
      const a = PI / 8 + (k / 8) * PI * 2 + PI / 8;
      perfilXZ(g, std('#3A3631', 0.9), `krIvanArco${r}`, arco(0, 0, r * 0.3, h * 0.45), 0.3, ix + Math.cos(a) * r * 0.9,
        iy + Math.sin(a) * r * 0.9, zi + h * 0.25, [], a + PI / 2);
    }
    cil(g, blanco, r * 1.05, r * 1.05, 0.8, ix, iy, zi + h, 8, PI / 8);
    zi += h + 0.8;
  }
  cil(g, blanco, 4.6, 4.6, 6, ix, iy, zi, 16);
  torno(g, oro, 'krIvanBulbo', bulboPts(4.4, 5.6, 8), ix, iy, zi + 6, 24);
  cil(g, oro, 0.2, 0.15, 2.6, ix, iy, zi + 14, 6);
  caja(g, oro, 1.8, 0.2, 0.2, ix, iy, zi + 15.8);
  // Adoquinado de la Plaza Roja (granito gris en hiladas).
  caja(g, piedra('#A8A39A', 3, 0.95, 10, 6, 85), 190, 75, 0.15, -45, -20, -0.15);
  return normalizar(g, {altura: 81});
};

/**
 * Moscow City (Moskva-City). Torre Federación Este 374 m (planta triangular de lados curvos), Mercury City 338,8 m
 * (vidrio bronce, aristas escalonadas), OKO sur 354 m, Neva Towers 345 y 302 m, Evolución 246 m (girada 156°),
 * Ciudad de las Capitales (Moscú 302 m, San Petersburgo 257 m: bloques apilados y girados), Eurasia 309 m e
 * Imperia 239 m. Posiciones relativas y plantas ±10 m, a partir del plano del distrito; alturas oficiales.
 */
const moscuCity = () => {
  const g = new THREE.Group();
  const vid = (clave: string, muro: string, cielo: string, suelo: string, semilla: number) => ventanas(`mc${clave}`, {muro, cielo, suelo,
    marco: muro, cols: 4, filas: 6, hu: 0.94, hv: 0.84, alfeizar: 0.08, semilla}, 1.6, 4, 0.12, 0.55);
  const azul = vid('azul', '#7F9CB2', '#D3E1EA', '#4D6C82', 89);
  const bronce = vid('bronce', '#9C7A55', '#E2C9A4', '#5E4630', 91);
  const gris = vid('gris', '#8E979D', '#DCE3E7', '#4E585E', 93);
  const verdoso = vid('verde', '#7FA39D', '#D5E7E3', '#4A6A65', 95);
  const plat = std('#5F6467', 0.7);
  caja(g, plat, 330, 260, 2, 10, 0, 0);
  // Federación: torre este (triángulo redondeado con aguja) y oeste.
  const triRed = (r: number) => Array.from({length: 24}, (_, i) => {
    const a = (i / 24) * PI * 2;
    const k = 1 + 0.16 * Math.cos(3 * a);
    return [Math.cos(a) * r * k, Math.sin(a) * r * k] as P2;
  });
  malla(g, geoLoft('mcFedE', [0, 120, 240, 330].map((z) => ({z, pts: triRed(34 - z * 0.035)}))), azul, -70, 50, 2);
  cil(g, inox(), 3, 0.3, 42, -70, 50, 332, 8);
  malla(g, geoLoft('mcFedO', [0, 240].map((z) => ({z, pts: triRed(26)}))), azul, -110, 30, 2);
  // Mercury City: planta en cruz achaflanada que se estrecha en escalones inclinados.
  const merc = (e: number): P2[] => [[24 * e, -10], [24 * e, 10], [10, 22 * e], [-10, 22 * e], [-24 * e, 10], [-24 * e, -10], [-10, -22 * e],
    [10, -22 * e]];
  malla(g, geoLoft('mcMercury', [{z: 0, pts: merc(1)}, {z: 200, pts: merc(1)}, {z: 336.8, pts: merc(0.55)}]), bronce, 30, 55, 2);
  // OKO sur (354 m) y norte (245 m).
  malla(g, geoLoft('mcOkoS', [{z: 0, pts: rect(40, 40)}, {z: 330, pts: rect(36, 36)}, {z: 352, pts: rect(14, 36)}]), gris, 70, -40, 2);
  malla(g, geoLoft('mcOkoN', [{z: 0, pts: rect(34, 34)}, {z: 243, pts: rect(30, 30)}]), gris, 115, -5, 2);
  // Neva Towers (zigzag de fachada).
  const neva = (h: number, clave: string, x: number, y: number) => {
    malla(g, geoLoft(`mcNeva${clave}`, [{z: 0, pts: rect(34, 30)}, {z: h - 6, pts: rect(34, 30)}, {z: h - 2, pts: rect(20, 30)}]), verdoso,
      x, y, 2);
    for (let z = 10; z < h - 10; z += 8) caja(g, std('#D9DEE0', 0.5), 34.6, 30.6, 0.6, x, y, z + 2);
  };
  neva(345, 'A', 130, 75);
  neva(302, 'B', 150, 30);
  // Evolución: 156° de giro en 55 plantas.
  const evo = (z: number) => {
    const t = z / 246;
    const a = t * PI * 156 / 180;
    return {z, pts: Array.from({length: 16}, (_, i) => {
      const b = (i / 16) * PI * 2;
      const rx = 26 * Math.cos(b), ry = 15 * Math.sin(b);
      return [rx * Math.cos(a) - ry * Math.sin(a), rx * Math.sin(a) + ry * Math.cos(a)] as P2;
    })};
  };
  malla(g, geoLoft('mcEvo', Array.from({length: 25}, (_, i) => evo((i / 24) * 244))), gris, -100, -70, 2);
  // Ciudad de las Capitales: bloques apilados y girados.
  for (const [x, y, h, clave] of [[-20, -80, 302, 'Mos'], [20, -95, 257, 'Spb']] as [number, number, number, string][]) {
    const n = Math.round(h / 22);
    for (let i = 0; i < n; i++) {
      const o = caja(g, i % 2 ? azul : gris, 30, 30, h / n, x, y, 2 + (i * h) / n);
      o.rotation.z = (i % 3) * 0.08 * (clave === 'Mos' ? 1 : -1);
    }
  }
  // Eurasia (309 m) e Imperia (239 m, cubierta curva).
  malla(g, geoLoft('mcEurasia', [{z: 0, pts: rect(42, 36)}, {z: 280, pts: rect(42, 36)}, {z: 307, pts: rect(10, 36)}]), azul, -10, 10, 2);
  malla(g, geoLoft('mcImperia', [{z: 0, pts: elipse(32, 16, 0, PI * 2, 24).slice(0, 24)}, {z: 237, pts: elipse(32, 16, 0, PI * 2, 24)
    .slice(0, 24)}]), verdoso, 90, 110, 2);
  // Puente comercial Bagratión (cubierto) sobre el río al este.
  caja(g, vidrio('#A9C0CC', 0.6), 20, 120, 14, 175, -20, 8);
  return normalizar(g, {altura: 374});
};

// ── Atenas ───────────────────────────────────────────────────────────────────────

/**
 * Acrópolis de Atenas. Roca caliza de unos 270 × 156 m en la meseta (±10) y 70 m sobre la ciudad (±5).
 * Partenón (447–432 a. C.): estilóbato de 69,5 × 30,9 m, 8 × 17 columnas dóricas de 10,43 m y 1,9 m de diámetro,
 * 13,72 m hasta la cornisa y frontones de 3,3 m; tal como está hoy, sin cubierta y con la cella arruinada. Erecteión con la
 * tribuna de las cariátides, Propileos y el templo de Atenea Niké al oeste. Mármol pentélico con pátina dorada.
 */
const acropolisPartenon = () => {
  const g = new THREE.Group();
  const marm = piedra('#E9DCC0', 3, 0.85, 8, 3, 97);
  const col = estriado('#EADFC6');
  const zR = 70;
  // Roca: meseta y cantiles escalonados (contorno irregular).
  const contorno = (e: number, semilla: number): P2[] => {
    const r = azar(semilla);
    return Array.from({length: 28}, (_, i) => {
      const a = (i / 28) * PI * 2;
      const k = 1 + (r() - 0.5) * 0.08;
      return [Math.cos(a) * 140 * e * k, Math.sin(a) * 78 * e * k * (1 + 0.15 * Math.cos(a))] as P2;
    });
  };
  const rc = roca('#E7DBC6', 35);
  // Cantiles: un solo faldón por niveles con el mismo número de puntos y desplome irregular (más ancho abajo).
  const niveles = [[0, 1.2, 3], [10, 1.15, 5], [28, 1.09, 7], [46, 1.05, 9], [60, 1.02, 11], [zR, 1.0, 13]].map(([z, e, sem]) => ({z,
    pts: contorno(e, 3).map(([x, y], i) => {
      const r = azar(sem * 100 + i)();
      return [x * (1 + (r - 0.5) * 0.035), y * (1 + (r - 0.5) * 0.05)] as P2;
    })}));
  malla(g, geoLoft('acCantil', niveles, false), rc);
  malla(g, geoExtr('acMeseta', niveles[niveles.length - 1].pts, 0.4), roca('#F2E8D6', 60), 0, 0, zR - 0.4);
  // Rampa de acceso al oeste.
  loft(g, std('#C6B693', 0.95), 'acRampa', [{z: 0, pts: rect(40, 26, -40, 0)}, {z: 50, pts: rect(4, 26, -2, 0)}], -150, 0, 18);
  // Partenón: crepidoma de tres gradas, peristilo, entablamento, frontones y cella arruinada.
  const px = 25, py = -18;
  caja(g, marm, 72.3, 33.7, 0.55, px, py, zR);
  caja(g, marm, 70.9, 32.3, 0.55, px, py, zR + 0.55);
  caja(g, marm, 69.5, 30.9, 0.55, px, py, zR + 1.1);
  const zs = zR + 1.65;
  const lugares = [...filaCol([px - 33.7, py - 14.1], [px + 33.7, py - 14.1], 17, zs), ...filaCol([px - 33.7, py + 14.1], [px + 33.7, py + 14.1],
    17, zs), ...filaCol([px - 33.7, py - 14.1], [px - 33.7, py + 14.1], 8, zs).slice(1, -1), ...filaCol([px + 33.7, py - 14.1],
    [px + 33.7, py + 14.1], 8, zs).slice(1, -1)];
  // Hueco de la explosión de 1687 en el lado sur (columnas que faltan).
  const enPie = lugares.filter(([x, y]) => !(y < py && x > px - 9 && x < px + 3));
  columnas(g, geoColumna(0.95, 10.43, 'dorico', 20), col, enPie);
  const zE = zs + 10.43;
  // Entablamento: arquitrabe, friso de triglifos y cornisa (con el hueco sur).
  for (const [x0, x1] of [[px - 34.8, px - 9.5], [px + 2.5, px + 34.8]]) caja(g, marm, x1 - x0, 2.2, 3.3, (x0 + x1) / 2, py - 14.1, zE);
  caja(g, marm, 69.6, 2.2, 3.3, px, py + 14.1, zE);
  for (const s of [-1, 1]) caja(g, marm, 2.2, 30.4, 3.3, px + s * 33.7, py, zE);
  const trig = memo('mae:acTriglifo', () => hornear(new THREE.BoxGeometry(0.85, 0.12, 1.3).translate(0, 0, 0.65)));
  const tr: number[][] = [];
  for (let i = 0; i < 33; i++) {
    const x = px - 33.6 + i * 2.1;
    tr.push([x, py + 15.25, zE + 1.35, PI]);
    if (!(x > px - 9.5 && x < px + 2.5)) tr.push([x, py - 15.25, zE + 1.35]);
  }
  repetir(g, trig, std('#CDBE9F', 0.9), tr);
  for (const s of [-1, 1]) {
    fronton(g, marm, 30.9, 3.3, 2.0, px + s * 33.8, py, zE + 3.3, PI / 2);
    // Esculturas del frontón (las que quedan): figuras recostadas.
    for (const t of [-0.32, -0.18, 0.2, 0.34]) {
      const f = caja(g, std('#D4C6A6', 0.9), 0.9, 1.6, 1.0 + (0.4 - Math.abs(t)) * 3, px + s * 34.4, py + t * 30, zE + 3.3);
      f.rotation.z = 0.2;
    }
  }
  // Cella: muros arruinados, el opistodomo y el pronaos con sus seis columnas.
  for (const s of [-1, 1]) caja(g, marm, 48, 1.2, 4.5 + (s > 0 ? 3 : 0), px, py + s * 9.4, zs);
  caja(g, marm, 1.2, 19.6, 10.4, px - 13, py, zs);
  caja(g, marm, 1.2, 19.6, 3.0, px + 24, py, zs);
  columnas(g, geoColumna(0.85, 10.0, 'dorico', 16), col, [...filaCol([px - 27, py - 8.6], [px - 27, py + 8.6], 6, zs), ...filaCol([px + 28.5,
    py - 8.6], [px + 28.5, py + 8.6], 6, zs)]);
  // Erecteión con la tribuna de las cariátides (al sur) y pórticos jónicos norte y este.
  const ex = -20, ey = 34;
  caja(g, marm, 23.5, 11.6, 1.0, ex, ey, zR);
  caja(g, marm, 23.5, 11.6, 9.5, ex, ey, zR + 1);
  tejado2(g, marm, 23.5, 11.6, 1.6, ex, ey, zR + 10.5);
  columnas(g, geoColumna(0.4, 6.6, 'jonico', 12), col, filaCol([ex + 12.4, ey - 5], [ex + 12.4, ey + 5], 6, zR + 1));
  caja(g, marm, 1.6, 11.6, 1.6, ex + 12.4, ey, zR + 7.6);
  caja(g, marm, 10.8, 7, 2.6, ex - 7, ey + 9.3, zR - 3);
  columnas(g, geoColumna(0.42, 7.6, 'jonico', 12), col, [...filaCol([ex - 11.5, ey + 12.1], [ex - 2.5, ey + 12.1], 4, zR - 0.4),
    [ex - 11.5, ey + 9.0, zR - 0.4], [ex - 2.5, ey + 9.0, zR - 0.4]]);
  caja(g, marm, 11, 7, 1.6, ex - 7, ey + 9.5, zR + 7.2);
  const cariatide = memo('mae:acCariatide', () => {
    const cuerpo = new THREE.CapsuleGeometry(0.38, 1.4, 4, 8).rotateX(PI / 2).translate(0, 0, 1.1).toNonIndexed();
    const cabeza = new THREE.SphereGeometry(0.22, 8, 6).translate(0, 0, 2.1).toNonIndexed();
    const capitel = new THREE.CylinderGeometry(0.4, 0.28, 0.35, 8).rotateX(PI / 2).translate(0, 0, 2.45).toNonIndexed();
    return hornear(mergeGeometries([cuerpo, cabeza, capitel]), {ao: 0.7});
  });
  caja(g, marm, 7.2, 4.6, 1.8, ex - 7.5, ey - 8.1, zR + 1);
  repetir(g, cariatide, marmol('#EDE3CF'), [...filaCol([ex - 10.2, ey - 9.6], [ex - 4.8, ey - 9.6], 4, zR + 2.8), [ex - 10.2, ey - 7.4,
    zR + 2.8], [ex - 4.8, ey - 7.4, zR + 2.8]].map(([x, y, z]) => [x, y, z, 0, 1.0]));
  caja(g, marm, 7.4, 4.8, 0.8, ex - 7.5, ey - 8.1, zR + 5.4);
  // Propileos (oeste): cuerpo central de seis columnas dóricas y alas.
  const qx = -112;
  caja(g, marm, 26, 22, 1.2, qx, 0, zR);
  columnas(g, geoColumna(0.78, 8.8, 'dorico', 16), col, [...filaCol([qx - 11, -9], [qx - 11, 9], 6, zR + 1.2), ...filaCol([qx + 9, -9],
    [qx + 9, 9], 6, zR + 1.2)]);
  for (const s of [-1, 1]) caja(g, marm, 22, 1.4, 8.8, qx - 1, s * 9.8, zR + 1.2);
  caja(g, marm, 22.4, 20.6, 2.6, qx - 1, 0, zR + 10);
  fronton(g, marm, 20.6, 2.4, 1.6, qx - 11.8, 0, zR + 12.6, PI / 2);
  caja(g, marm, 14, 12, 7.5, qx - 6, 21, zR);
  caja(g, marm, 10, 9, 7.5, qx - 6, -20, zR);
  // Templo de Atenea Niké sobre el bastión suroeste.
  const nx = -128, ny = -30;
  caja(g, marm, 10, 9, 2, nx, ny, zR - 2);
  caja(g, marm, 8.3, 5.6, 0.6, nx, ny, zR);
  caja(g, marm, 4.2, 4.6, 4.4, nx, ny, zR + 0.6);
  columnas(g, geoColumna(0.26, 4.1, 'jonico', 10), col, [...filaCol([nx - 3.6, ny - 2.4], [nx - 3.6, ny + 2.4], 4, zR + 0.6),
    ...filaCol([nx + 3.6, ny - 2.4], [nx + 3.6, ny + 2.4], 4, zR + 0.6)]);
  caja(g, marm, 8.3, 5.6, 1.0, nx, ny, zR + 4.7);
  tejado2(g, marm, 8.3, 5.6, 0.9, nx, ny, zR + 5.7);
  return normalizar(g, {altura: zR + 13.7});
};

// ── Seattle y Ciudad de México ───────────────────────────────────────────────────

/**
 * Space Needle (Seattle, 1962). 184,4 m (605 pies) hasta la punta del pararrayos; restaurante giratorio (The Loupe)
 * a 152,4 m y mirador a 158,5 m (500 y 520 pies, cifras del propietario). Tres pares de patas de acero en trípode que
 * se estrechan hasta la «cintura» a 114 m ±5 y se abren bajo el platillo; radio de las patas al pie 19 m ±2. Platillo
 * («top house») de 42,4 m de diámetro ±1 con el halo de aletas alrededor del mirador; núcleo de ascensores de 7 m ±1
 * y plataforma SkyLine a 30,5 m (100 pies). Pavimento y pabellón de la base simplificados.
 */
const spaceNeedle = () => {
  const g = new THREE.Group();
  const blanco = acero('#F1EFEA', 0.45);
  const gris = acero('#D2D5D7', 0.4);
  const horm = piedra('#CFCAC0', 4, 0.9, 4, 2, 71);
  // Plaza y pabellón de entrada (anillo bajo de vidrio, 2018).
  cil(g, horm, 34, 34, 0.4, 0, 0, 0, 48);
  cil(g, vidrio('#7C97A8', 0.75), 20, 20, 5, 0, 0, 0.4, 48);
  cil(g, gris, 21, 21, 0.6, 0, 0, 5.4, 48);
  // Patas: cada una de las seis es una viga triangulada (tres cordones con diagonales), en pares a 0°, 120° y 240°.
  const zC = 114, zP = 150;
  const radio = (z: number) => z < zC ? 19 - 13.6 * Math.pow(z / zC, 0.6) : 5.4 + (12.6 - 5.4) * Math.pow((z - zC) / (zP - zC), 1.4);
  const sep = (z: number) => z < zC ? 5.2 - 3.6 * (z / zC) : 1.6 + 2.6 * ((z - zC) / (zP - zC));
  const cordones: [THREE.Vector3, THREE.Vector3][] = [];
  const diag: [THREE.Vector3, THREE.Vector3][] = [];
  const pata = (a: number, s: number, dz: number) => (z: number) => {
    const r = radio(z) + dz;
    const t = s * sep(z);
    return V(Math.cos(a) * r - Math.sin(a) * t, Math.sin(a) * r + Math.cos(a) * t, z);
  };
  for (let k = 0; k < 3; k++) {
    const a = PI / 2 + (k / 3) * PI * 2;
    for (const s of [-1, 1]) {
      const c = [pata(a, s - 0.12 * s, 0.7), pata(a, s + 0.12 * s, 0.7), pata(a, s, -0.5)];
      const pts = (f: (z: number) => THREE.Vector3) => Array.from({length: 31}, (_, i) => f((i / 30) * zP));
      for (const f of c) tubo(g, blanco, pts(f), 0.6, 6, 60);
      for (let i = 0; i < 40; i++) {
        const z0 = (i / 40) * zP, z1 = ((i + 1) / 40) * zP;
        diag.push([c[i % 3](z0), c[(i + 1) % 3](z1)]);
      }
    }
    // Riostra entre las dos patas del par cada 15 m.
    for (let z = 15; z < zP; z += 15) cordones.push([pata(a, -1, 0.1)(z), pata(a, 1, 0.1)(z)]);
  }
  varillas(g, blanco, [...cordones, ...diag], 0.14);
  // Anillos que atan el trípode (cintura y arranque del platillo).
  for (const z of [zC, 138]) torno(g, blanco, `snAro${z}`, [[radio(z) + 1.3, 0], [radio(z) + 1.3, 1.2], [radio(z) - 0.9, 1.2],
    [radio(z) - 0.9, 0]], 0, 0, z, 36);
  // Núcleo de ascensores y cabinas doradas en el exterior del núcleo.
  cil(g, gris, 3.6, 3.6, zP, 0, 0, 0, 16);
  const cab = std('#D9A441', 0.4, 0.5);
  for (const [a, z] of [[0.3, 62], [2.4, 101], [4.5, 128]]) caja(g, cab, 2.4, 2.4, 3.4, Math.cos(a) * 4.6, Math.sin(a) * 4.6, z).rotation.z = a;
  // Plataforma SkyLine a 30,5 m.
  torno(g, blanco, 'snSkyline', [[3.6, 0], [radio(30.5) + 2.5, 0.4], [radio(30.5) + 2.5, 1.6], [3.6, 2.4]], 0, 0, 29.6, 36);
  // Platillo: panza troncocónica, restaurante acristalado, mirador con barandilla de cristal, halo y cubierta.
  torno(g, blanco, 'snPanza', [[5, 0], [9, 1.2], [15, 3], [19.6, 4.6], [21.2, 6.2]], 0, 0, 146.2, 48);
  const vid = ventanas('sn', {muro: '#C9CDD0', cielo: '#D8E3EA', suelo: '#4A5966', marco: '#E8EAEA', cols: 6, filas: 1, hu: 0.9,
    hv: 0.86, alfeizar: 0.06, semilla: 73}, 2.2, 5.6, 0.12, 0.45);
  cil(g, vid, 20.6, 20.6, 5.6, 0, 0, 152.4, 48);
  cil(g, blanco, 21.6, 21.6, 0.6, 0, 0, 158, 48);
  cil(g, vid, 17.4, 17.4, 4.4, 0, 0, 158.6, 40);
  cil(g, vidrio('#BFD3DE', 0.35), 21.4, 21.4, 2.6, 0, 0, 158.6, 48);
  // Halo: aletas radiales que suben desde el mirador hasta la corona.
  const halo: [THREE.Vector3, THREE.Vector3][] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * PI * 2;
    halo.push([V(Math.cos(a) * 21.4, Math.sin(a) * 21.4, 158.7), V(Math.cos(a) * 21.0, Math.sin(a) * 21.0, 164.5)]);
  }
  varillas(g, blanco, halo, 0.22);
  torno(g, blanco, 'snCorona', [[21.4, 0], [21.6, 0.9], [18, 1.6], [12, 3.0], [6, 4.4], [2.2, 5.4]], 0, 0, 163, 48);
  // Pararrayos y baliza.
  cil(g, gris, 1.6, 0.9, 6, 0, 0, 168, 12);
  cil(g, acero('#D9DCDE', 0.35), 0.5, 0.12, 10.2, 0, 0, 174, 8);
  const baliza = std('#E03A2E', 0.5);
  luminoso(baliza as THREE.MeshStandardMaterial, '#FF3020', 2);
  cil(g, baliza, 0.45, 0.45, 0.8, 0, 0, 176.5, 8);
  return normalizar(g, {altura: 184.4});
};

/**
 * Torre Latinoamericana (Ciudad de México, 1956). 182 m con la antena (Wikipedia), 44 plantas; azotea con el
 * mirador a 139 m ±4. Solar de 34 × 38 m ±3 en la esquina de Madero y Eje Central; muro cortina de aluminio y vidrio
 * azulado con bandas horizontales; retranqueos escalonados en las plantas 37–44 (±3 m por escalón) y mástil de celosía
 * de 40 m ±5. Primer rascacielos con cimentación sobre pilotes de fricción en suelo lacustre.
 */
const torreLatinoamericana = () => {
  const g = new THREE.Group();
  const fach = ventanas('tla', {muro: '#9AA7AE', cielo: '#B9D0DE', suelo: '#304657', marco: '#C9D0D3', cols: 6, filas: 4, hu: 0.92,
    hv: 0.62, alfeizar: 0.22, enjuta: '#7D8C95', semilla: 75}, 1.7, 3.6, 0.18, 0.45);
  const alu = acero('#C3C9CC', 0.4);
  // Basamento comercial (plantas 1–2) con marquesina.
  caja(g, liso('#4D5154', 0.6), 34.6, 38.6, 1.2, 0, 0, 0);
  caja(g, vidrio('#5D7484', 0.85), 33, 37, 8, 0, 0, 1.2);
  caja(g, alu, 35.6, 39.6, 0.8, 0, 0, 9.2);
  // Fuste (plantas 3–36) con montantes de aluminio en las esquinas.
  caja(g, fach, 34, 38, 122, 0, 0, 10);
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) caja(g, alu, 1.0, 1.0, 122, sx * 16.8, sy * 18.8, 10);
  for (let z = 10; z < 132; z += 3.6 * 4) caja(g, alu, 34.4, 38.4, 0.35, 0, 0, z);
  // Retranqueos de la coronación y mirador.
  const esc: [number, number, number][] = [[28, 32, 7.2], [22, 26, 7.2], [16, 18, 7.2]];
  let z = 132;
  for (const [w, l, h] of esc) {
    caja(g, alu, w + 1.2, l + 1.2, 0.6, 0, 0, z);
    caja(g, fach, w, l, h, 0, 0, z + 0.6);
    z += h + 0.6;
  }
  caja(g, alu, 17.2, 19.2, 1.2, 0, 0, z);
  z += 1.2;
  // Mástil de celosía de sección cuadrada que se estrecha, con antena final.
  const zA = 182;
  const mast: [THREE.Vector3, THREE.Vector3][] = [];
  const lado = (zz: number) => 3.2 - 2.4 * ((zz - z) / (zA - 6 - z));
  const esq = (zz: number, k: number) => {
    const l = lado(zz);
    return V((k === 0 || k === 3 ? -1 : 1) * l, (k < 2 ? -1 : 1) * l, zz);
  };
  const paso = 3;
  for (let zz = z; zz < zA - 6 - 0.1; zz += paso) for (let k = 0; k < 4; k++) {
    const z1 = Math.min(zA - 6, zz + paso);
    mast.push([esq(zz, k), esq(z1, k)], [esq(zz, k), esq(z1, (k + 1) % 4)], [esq(z1, k), esq(z1, (k + 1) % 4)]);
  }
  varillas(g, std('#D24A3A', 0.6, 0.3), mast, 0.16);
  cil(g, acero('#D9DCDE', 0.35), 0.35, 0.1, 6, 0, 0, zA - 6, 8);
  return normalizar(g, {altura: zA});
};

/**
 * Ángel de la Independencia (Ciudad de México, 1910). 45 m en total: basamento y columna corintia hasta 38 m ±1 (fuste de 3,6 m de
 * diámetro ±0,4, anillos con los nombres de los insurgentes) sobre basamento escalonado cuadrado de 24 m ±2 de lado,
 * con las cuatro estatuas sedentes de bronce en las esquinas (la Ley, la Justicia, la Guerra y la Paz) y el león
 * guiado por un niño al frente; Victoria alada de bronce dorado de 6,7 m con la corona de laurel y la cadena rota.
 * La Victoria mira al noreste, hacia el centro por el Paseo de la Reforma (incierto ±20°): aquí, a −y.
 */
const angelIndependencia = () => {
  const g = new THREE.Group();
  const can = piedra('#D8D1C2', 3, 0.85, 8, 3, 77);
  const bronce = acero('#4E5A4A', 0.55);
  const oro = dorado();
  // Glorieta y escalinata de cuatro escalones.
  cil(g, piedra('#BDB6A8', 6, 0.92, 4, 2, 79), 22, 22, 0.3, 0, 0, 0, 64);
  for (let i = 0; i < 4; i++) caja(g, can, 24 - i * 1.4, 24 - i * 1.4, 0.45, 0, 0, 0.3 + i * 0.45);
  const zB = 0.3 + 4 * 0.45;
  // Basamento cuadrado con cornisa y las cuatro estatuas en las esquinas sobre sus pedestales.
  caja(g, can, 15, 15, 5.2, 0, 0, zB);
  caja(g, can, 16, 16, 0.8, 0, 0, zB + 5.2);
  const sentada = memo('mae:aiSentada', () => {
    const cuerpo = new THREE.CapsuleGeometry(0.7, 1.3, 4, 10).rotateX(PI / 2).translate(0, 0, 1.6).toNonIndexed();
    const piernas = new THREE.BoxGeometry(1.4, 1.8, 1.1).translate(0, -0.7, 0.55).toNonIndexed();
    const cabeza = new THREE.SphereGeometry(0.42, 10, 8).translate(0, 0.05, 3.0).toNonIndexed();
    return hornear(mergeGeometries([cuerpo, piernas, cabeza]), {ao: 0.75});
  });
  const esquinas: number[][] = [];
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    caja(g, can, 3.4, 3.4, 2.4, sx * 9.6, sy * 9.6, zB);
    esquinas.push([sx * 9.6, sy * 9.6, zB + 2.4, Math.atan2(sy, sx) + PI / 2]);
  }
  repetir(g, sentada, bronce, esquinas);
  // León con el niño al frente (sur).
  const leon = memo('mae:aiLeon', () => {
    const cuerpo = new THREE.CapsuleGeometry(0.75, 2.4, 4, 10).rotateX(0).translate(0, 0, 1.0).toNonIndexed();
    const melena = new THREE.SphereGeometry(0.95, 10, 8).translate(0, -1.6, 1.6).toNonIndexed();
    const nino = new THREE.CapsuleGeometry(0.3, 0.9, 4, 8).rotateX(PI / 2).translate(0.9, -1.2, 1.0).toNonIndexed();
    return hornear(mergeGeometries([cuerpo, melena, nino]), {ao: 0.75});
  });
  caja(g, can, 3.6, 4.6, 1.2, 0, -9.4, zB);
  malla(g, leon, bronce, 0, -9.4, zB + 1.2);
  // Pedestal de la columna con las placas.
  const zP = zB + 6;
  loft(g, can, 'aiPedestal', [{z: 0, pts: rect(8.6, 8.6)}, {z: 5.5, pts: rect(7.4, 7.4)}], 0, 0, zP);
  for (const giro of [0, PI / 2, PI, -PI / 2]) {
    const o = caja(g, bronce, 3.2, 0.2, 2.2, Math.sin(giro) * 3.95, -Math.cos(giro) * 3.95, zP + 1.6);
    o.rotation.z = giro;
  }
  caja(g, can, 7.8, 7.8, 0.7, 0, 0, zP + 5.5);
  // Columna: basa, fuste con éntasis y anillos de nombres, capitel corintio dorado.
  const zC = zP + 6.2;
  const hC = 36 - zC;
  torno(g, can, 'aiBasa', [[2.6, 0], [2.6, 0.5], [2.25, 0.8], [2.15, 1.3], [1.85, 1.6]], 0, 0, zC, 32);
  malla(g, memo('mae:aiFuste', () => hornear(new THREE.LatheGeometry([[1.85, 0], [1.8, hC * 0.3], [1.62, hC * 0.75], [1.5, hC - 3.4]]
    .map(([a, b]) => new THREE.Vector2(a, b)), 32).rotateX(PI / 2), {uv: false, ao: 0.8, rampa: 8})), estriado('#E2DACA'), 0, 0, zC + 1.6);
  for (const t of [0.12, 0.3, 0.48]) {
    const zz = zC + 1.6 + (hC - 3.4) * t;
    const r = 1.85 - 0.35 * t + 0.12;
    torno(g, oro, `aiAnillo${t}`, [[r, 0], [r, 0.6], [r - 0.2, 0.6], [r - 0.2, 0]], 0, 0, zz, 32);
  }
  const zK = zC + hC - 1.8;
  torno(g, oro, 'aiCapitel', [[1.5, 0], [1.75, 0.6], [2.15, 1.3], [2.5, 1.8], [2.5, 2.3], [0.01, 2.3]], 0, 0, zK, 32);
  caja(g, can, 4.4, 4.4, 0.8, 0, 0, zK + 2.3);
  cil(g, oro, 1.2, 1.0, 0.9, 0, 0, zK + 3.1, 16);
  // Victoria alada (6,7 m): túnica, cuerpo, alas abiertas hacia atrás, brazo derecho alzado con la corona y cadena.
  const zV = zK + 4.0;
  const tunica = memo('mae:aiTunica', () => hornear(new THREE.LatheGeometry([[0.9, 0], [0.75, 1.2], [0.55, 2.4], [0.5, 3.2], [0.62, 3.8],
    [0.55, 4.3], [0.3, 4.6], [0.01, 4.6]].map(([a, b]) => new THREE.Vector2(a, b)), 16).rotateX(PI / 2), {uv: false, ao: 0.85}));
  malla(g, tunica, oro, 0, 0, zV).rotation.y = 0.12;
  malla(g, memo('mae:aiCabeza', () => hornear(new THREE.SphereGeometry(0.32, 12, 10))), oro, 0.55, -0.05, zV + 4.95);
  const ala = memo('mae:aiAla', () => {
    const s = new THREE.Shape([[0, 0], [0.8, 0.6], [2.0, 1.9], [2.6, 3.4], [2.2, 3.0], [1.9, 2.0], [1.4, 1.2], [0.6, 0.4]]
      .map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(s, {depth: 0.12, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05})
      .rotateX(PI / 2).translate(0, 0.06, 0);
    return hornear(geo, {ao: 0.9});
  });
  for (const s of [-1, 1]) {
    const o = malla(g, ala, oro, -0.3, s * 0.3, zV + 3.6);
    o.rotation.set(0, 0, PI + s * 0.55);
    o.scale.set(1, 1, 1);
  }
  tubo(g, oro, [V(0.2, -0.45, zV + 4.1), V(0.5, -0.55, zV + 4.9), V(0.8, -0.5, zV + 5.8), V(0.95, -0.45, zV + 6.25)], 0.13, 6, 12);
  torno(g, oro, 'aiCorona', [[0.38, 0], [0.42, 0.06], [0.38, 0.12], [0.3, 0.06]], 0.95, -0.45, zV + 6.35, 16);
  tubo(g, oro, [V(0.1, 0.45, zV + 4.1), V(0.4, 0.75, zV + 3.6), V(0.7, 0.85, zV + 3.2)], 0.12, 6, 10);
  tubo(g, acero('#8A7A55', 0.5), [V(0.7, 0.85, zV + 3.2), V(0.8, 0.95, zV + 2.6), V(0.75, 1.0, zV + 2.1)], 0.06, 4, 8);
  return normalizar(g, {altura: 45});
};

// ── Catálogo ─────────────────────────────────────────────────────────────────────
type Monumento = {nombre: string; ciudad: string; metros: [number, number, number]; crear: () => THREE.Group;
  sinonimos?: string[]};
export const MONUMENTOS_AE: Record<string, Monumento> = {
  'empire-state': {nombre: 'Empire State Building', ciudad: 'Nueva York', metros: [130, 58, 443.2], crear: nueva(empireState)},
  'one-wtc': {nombre: 'One World Trade Center', ciudad: 'Nueva York', metros: [62, 62, 541.3], crear: nueva(oneWtc)},
  chrysler: {nombre: 'Edificio Chrysler', ciudad: 'Nueva York', metros: [62, 51, 318.9], crear: nueva(chrysler)},
  'estatua-libertad': {nombre: 'Estatua de la Libertad', ciudad: 'Nueva York', metros: [93.9, 93, 92.9], crear: nueva(estatuaLibertad)},
  'puente-brooklyn': {nombre: 'Puente de Brooklyn', ciudad: 'Nueva York', metros: [1132.3, 47, 84.3], crear: nueva(puenteBrooklyn)},
};
Object.assign(MONUMENTOS_AE, {
  capitolio: {nombre: 'Capitolio', ciudad: 'Washington', metros: [229, 108, 88], crear: nueva(capitolio)},
  'monumento-washington': {nombre: 'Monumento a Washington', ciudad: 'Washington', metros: [124, 124, 169], crear: nueva(monumentoWashington)},
  'casa-blanca': {nombre: 'Casa Blanca', ciudad: 'Washington', metros: [188, 44.8, 23.6], crear: nueva(casaBlanca)},
  'lincoln-memorial': {nombre: 'Lincoln Memorial', ciudad: 'Washington', metros: [92, 83.2, 30], crear: nueva(lincolnMemorial)},
  pentagono: {nombre: 'Pentágono', ciudad: 'Arlington (Washington)', metros: [454.7, 432.4, 23.5], crear: nueva(pentagono)},
});
Object.assign(MONUMENTOS_AE, {
  'torre-eiffel': {nombre: 'Torre Eiffel', ciudad: 'París', metros: [126.8, 126.8, 330], crear: nueva(torreEiffel)},
  'arco-triunfo': {nombre: 'Arco de Triunfo', ciudad: 'París', metros: [46.6, 27.1, 50], crear: nueva(arcoTriunfo)},
  'notre-dame': {nombre: 'Notre-Dame', ciudad: 'París', metros: [54, 132.2, 96], crear: nueva(notreDame)},
  'louvre-piramide': {nombre: 'Louvre y su pirámide', ciudad: 'París', metros: [254.3, 174, 35.8], crear: nueva(louvrePiramide)},
  'big-ben-westminster': {nombre: 'Big Ben y Westminster', ciudad: 'Londres', metros: [273.5, 134.9, 98.5], crear: nueva(bigBenWestminster)},
  'tower-bridge': {nombre: 'Tower Bridge', ciudad: 'Londres', metros: [270.6, 56, 65], crear: nueva(towerBridge)},
  'london-eye': {nombre: 'London Eye', ciudad: 'Londres', metros: [130.8, 129.6, 135.9], crear: nueva(londonEye)},
  'the-shard': {nombre: 'The Shard', ciudad: 'Londres', metros: [64, 58, 309.6], crear: nueva(theShard)},
});
Object.assign(MONUMENTOS_AE, {
  'golden-gate': {nombre: 'Puente Golden Gate', ciudad: 'San Francisco', metros: [2066, 92, 227], crear: nueva(goldenGate)},
  'space-needle': {nombre: 'Space Needle', ciudad: 'Seattle', metros: [68, 68, 184.4], crear: nueva(spaceNeedle)},
  'torre-latinoamericana': {nombre: 'Torre Latinoamericana', ciudad: 'Ciudad de México', metros: [35.6, 39.6, 182], crear: nueva(torreLatinoamericana)},
  'angel-independencia': {nombre: 'Ángel de la Independencia', ciudad: 'Ciudad de México', metros: [44, 44, 45.3], crear: nueva(angelIndependencia)},
  'cn-tower': {nombre: 'CN Tower', ciudad: 'Toronto', metros: [61.4, 56.4, 553.3], crear: nueva(cnTower)},
  'cristo-redentor': {nombre: 'Cristo Redentor', ciudad: 'Río de Janeiro', metros: [54, 46, 46.7], crear: nueva(cristoRedentor)},
  coliseo: {nombre: 'Coliseo', ciudad: 'Roma', metros: [207, 174, 48], crear: nueva(coliseo)},
  'san-pedro': {nombre: 'San Pedro del Vaticano', ciudad: 'Ciudad del Vaticano', metros: [276, 504.9, 136.6], crear: nueva(sanPedro)},
  'sagrada-familia': {nombre: 'Sagrada Família', ciudad: 'Barcelona', metros: [65.2, 117.8, 172.5], crear: nueva(sagradaFamilia)},
  'puerta-brandeburgo': {nombre: 'Puerta de Brandeburgo', ciudad: 'Berlín', metros: [66, 33.6, 26], crear: nueva(puertaBrandeburgo)},
  reichstag: {nombre: 'Reichstag', ciudad: 'Berlín', metros: [138.4, 119.2, 47.2], crear: nueva(reichstag)},
  'kremlin-san-basilio': {nombre: 'Kremlin y San Basilio', ciudad: 'Moscú', metros: [205.5, 222.4, 80.9], crear: nueva(kremlinSanBasilio)},
  'moscu-city': {nombre: 'Moscow City', ciudad: 'Moscú', metros: [340, 260, 374], crear: nueva(moscuCity)},
  'acropolis-partenon': {nombre: 'Acrópolis y Partenón', ciudad: 'Atenas', metros: [382.8, 191.4, 88.7], crear: nueva(acropolisPartenon)},
  'torre-pisa': {nombre: 'Torre de Pisa', ciudad: 'Pisa', metros: [44, 44, 56.7], crear: nueva(torrePisa)},
});

// Otros nombres con los que se busca cada pieza (inglés y nombres populares).
const SINONIMOS: Record<string, string[]> = {
  'one-wtc': ['One World Trade Center', 'Freedom Tower', 'Torre de la Libertad'], 'estatua-libertad': ['Statue of Liberty'],
  'puente-brooklyn': ['Brooklyn Bridge'], capitolio: ['US Capitol', 'Capitol'], 'casa-blanca': ['White House'],
  'monumento-washington': ['Washington Monument'], pentagono: ['Pentagon'], 'torre-eiffel': ['Eiffel Tower', 'Tour Eiffel'],
  'arco-triunfo': ["Arc de Triomphe"], 'louvre-piramide': ['Louvre', 'Pirámide del Louvre'],
  'big-ben-westminster': ['Big Ben', 'Palacio de Westminster', 'Parlamento británico', 'Houses of Parliament'],
  'golden-gate': ['Golden Gate Bridge'], 'cristo-redentor': ['Christ the Redeemer', 'Corcovado'],
  'angel-independencia': ['El Ángel', 'Columna de la Independencia'], coliseo: ['Colosseum', 'Colosseo'],
  'san-pedro': ["St. Peter's Basilica", 'Basílica de San Pedro', 'Vaticano'], 'sagrada-familia': ['Sagrada Familia'],
  'puerta-brandeburgo': ['Brandenburger Tor', 'Brandenburg Gate'], reichstag: ['Bundestag'],
  'kremlin-san-basilio': ['Kremlin', 'Plaza Roja', 'San Basilio', 'Red Square'], 'acropolis-partenon': ['Partenón', 'Parthenon',
    'Acrópolis'], 'torre-pisa': ['Torre inclinada de Pisa', 'Leaning Tower of Pisa'],
};
for (const [k, l] of Object.entries(SINONIMOS)) if (MONUMENTOS_AE[k]) MONUMENTOS_AE[k].sinonimos = l;
