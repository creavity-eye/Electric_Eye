// Arsenal 3D: aviones de combate y de apoyo de Rusia, China y otros países de Asia (Su-57, familia Flanker, MiG-29,
// Tu-160, J-20, J-10C, J-35, H-6K, JF-17, Tejas, F-14 iraní, Kowsar, Il-76 y KJ-500).
// Todo procedural (sin modelos externos) y en metros con las medidas públicas de cada avión; se normaliza a largo 1
// (userData.metros guarda largo, envergadura y alto reales). Ejes como en src/modelos-reales.ts: x = derecha
// (estribor), y = proa, z = arriba; el origen queda en el eje del fuselaje, centrado en planta (los aviones vuelan).
// Cómo se construyen, para que no sean «cajas con alas»:
// · Fuselajes por secciones (lofting): cada estación da semiancho, techo, quilla, altura del canto (chine) y la
//   «cuadratura» de la superelipse, interpoladas con cúbicas monótonas; así salen el morro aplanado del Su-57, los
//   cantos del J-20 o el lomo redondo del MiG-29 con normales suaves de verdad.
// · Alas, canards y derivas con perfil aerodinámico (NACA de 4 cifras simétrico) entre secciones de envergadura:
//   el borde de ataque brilla y el de salida corta fino, como en el avión.
// · Pintura por país (`crear(pais)`): lienzo de camuflaje con semilla fija (astillas, manchas, píxeles o liso) con
//   líneas de paneles, remaches, tapas de registro y regueros de suciedad horneados, más un relieve de paneles en
//   bumpMap; barniz suave (clearcoat). El vientre lleva su propio color (azul claro ruso, gris claro…).
// · Insignias pequeñas proyectadas sobre la piel (DecalGeometry): escarapela del país en derivas y alas, número de
//   costado en el morro. Colores genéricos, sin escudos detallados ni logotipos.
// · Oclusión en color de vértice (más oscuro hacia abajo), cristal de cabina con reflejo y piloto dentro, toberas con
//   pétalos, IRST, sondas, antenas y el armamento visible típico de cada uno.
import * as THREE from 'three';
import {DecalGeometry} from 'three/addons/geometries/DecalGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export type Arma = {
  nombre: string;
  tipo: 'avion' | 'helicoptero' | 'blindado' | 'buque' | 'submarino' | 'misil' | 'defensa' | 'lanzador';
  origen: string;
  paises: string[];
  metros: [number, number, number];
  crear: (pais?: string) => THREE.Group;
};

type V3 = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ── Utilidades ───────────────────────────────────────────────────────────────────

/** Azar con semilla: texturas y detalles idénticos en cada carga. */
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

// Geometrías compartidas entre todas las copias de un modelo (las claves llevan el nombre del avión).
const geos = new Map<string, THREE.BufferGeometry>();
const memo = (k: string, f: () => THREE.BufferGeometry) => {
  let g = geos.get(k);
  if (!g) {
    g = f();
    geos.set(k, g);
  }
  return g;
};

// Texturas de lienzo compartidas.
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
    t.anisotropy = 8;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    texturas.set(clave, t);
  }
  return t;
};

/**
 * Oclusión barata en el color de vértice según la normal: lo que mira al suelo, más oscuro (vientres, intradós,
 * bajos de las tomas); lo que mira al cielo, limpio. Si la geometría no tiene normales, blanco.
 */
const conAO = (geo: THREE.BufferGeometry, minimo = 0.66) => {
  if (geo.getAttribute('color')) return geo;
  const p = geo.getAttribute('position');
  const n = geo.getAttribute('normal');
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const nz = n ? n.getZ(i) : 1;
    const t = THREE.MathUtils.smoothstep(nz, -0.95, 0.55);
    const k = minimo + (1 - minimo) * t;
    c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
};

// Materiales: nuevos por pieza (cada `crear` estrena los suyos para poder fundir una copia sin tocar las demás).
let mats = new Map<string, THREE.Material>();
const mat = <M extends THREE.Material>(k: string, f: () => M): M => {
  let m = mats.get(k) as M | undefined;
  if (!m) {
    m = f();
    mats.set(k, m);
  }
  return m;
};
const std = (color: string, rug = 0.6, metal = 0.2) =>
  mat(`s${color}|${rug}|${metal}`, () => new THREE.MeshStandardMaterial({color, roughness: rug, metalness: metal, vertexColors: true}));
/** Luz de navegación o de formación: emite un poco. */
const luz = (color: string) => mat(`l${color}`, () => new THREE.MeshStandardMaterial({color, emissive: color, emissiveIntensity: 1.4,
  roughness: 0.3, vertexColors: true}));

const poner = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(conAO(geo), m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  g.add(o);
  return o;
};

/** Refleja en x (lado izquierdo) una geometría construida a la derecha, con el sentido de las caras corregido. */
const espejo = (geo: THREE.BufferGeometry) => memo(`${geo.uuid}|espejo`, () => {
  const g = geo.clone().scale(-1, 1, 1);
  const idx = g.getIndex();
  if (idx) {
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i + 1);
      idx.setX(i + 1, idx.getX(i + 2));
      idx.setX(i + 2, a);
    }
  }
  return g;
});

/** Pone una geometría de la derecha y su reflejo a la izquierda. */
const par = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) =>
  [poner(g, geo, m, x, y, z), poner(g, espejo(geo), m, -x, y, z)];

// ── Interpolación ────────────────────────────────────────────────────────────────

/** Cúbica monótona (Fritsch–Carlson): pasa por los puntos sin rebosar (un morro no se abomba entre dos estaciones). */
const monotona = (xs: number[], ys: number[]) => {
  const n = xs.length;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const m: number[] = [d[0]];
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  m.push(d[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
};

// ── Mallas por anillos ───────────────────────────────────────────────────────────

/**
 * Malla a partir de anillos del mismo tamaño (secciones de fuselaje o de ala). Calcula las normales sobre la malla
 * entera (cerrada o abierta) y la parte en tramos [k0, k1] de cada anillo (techo y vientre), que comparten normales
 * en la costura: el cambio de pintura no deja arista. uv(i, k, p) da la uv en metros.
 */
const mallaAnillos = (anillos: V3[][], cerrado: boolean, tramos: [number, number][],
  uv: (i: number, k: number, p: V3) => [number, number]) => {
  const M = anillos[0].length;
  const N = anillos.length;
  const pos = new Float32Array(N * M * 3);
  anillos.forEach((a, i) => a.forEach((p, k) => p.toArray(pos, (i * M + k) * 3)));
  const idx: number[] = [];
  const kmax = cerrado ? M : M - 1;
  for (let i = 0; i < N - 1; i++) {
    for (let k = 0; k < kmax; k++) {
      const a = i * M + k;
      const b = (i + 1) * M + k;
      const c = i * M + ((k + 1) % M);
      const d = (i + 1) * M + ((k + 1) % M);
      idx.push(a, b, c, c, b, d);
    }
  }
  const todo = new THREE.BufferGeometry();
  todo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  todo.setIndex(idx);
  todo.computeVertexNormals();
  const nor = todo.getAttribute('normal');
  return tramos.map(([k0, k1]) => {
    const L = k1 - k0 + 1;
    const p2 = new Float32Array(N * L * 3);
    const n2 = new Float32Array(N * L * 3);
    const u2 = new Float32Array(N * L * 2);
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < L; j++) {
        const k = (k0 + j) % M;
        const s = i * M + k;
        const o = i * L + j;
        p2[o * 3] = pos[s * 3];
        p2[o * 3 + 1] = pos[s * 3 + 1];
        p2[o * 3 + 2] = pos[s * 3 + 2];
        n2[o * 3] = nor.getX(s);
        n2[o * 3 + 1] = nor.getY(s);
        n2[o * 3 + 2] = nor.getZ(s);
        const [uu, vv] = uv(i, k0 + j, anillos[i][k]);
        u2[o * 2] = uu;
        u2[o * 2 + 1] = vv;
      }
    }
    const ix: number[] = [];
    for (let i = 0; i < N - 1; i++) {
      for (let j = 0; j < L - 1; j++) {
        const a = i * L + j;
        const b = (i + 1) * L + j;
        ix.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p2, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(n2, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(u2, 2));
    g.setIndex(ix);
    return conAO(g);
  });
};

/** Tapa plana (abanico) de un anillo, con la normal hacia `fuera`. */
const tapa = (anillo: V3[], fuera: V3) => {
  const c = anillo.reduce((s, p) => s.add(p), v(0, 0, 0)).multiplyScalar(1 / anillo.length);
  const pts = [c, ...anillo];
  const g = new THREE.BufferGeometry().setFromPoints(pts);
  const idx: number[] = [];
  for (let k = 0; k < anillo.length; k++) {
    const a = 1 + k;
    const b = 1 + ((k + 1) % anillo.length);
    const n = new THREE.Vector3().subVectors(pts[a], c).cross(new THREE.Vector3().subVectors(pts[b], c));
    if (n.dot(fuera) >= 0) idx.push(0, a, b);
    else idx.push(0, b, a);
  }
  g.setIndex(idx);
  g.computeVertexNormals();
  const uv = new Float32Array(pts.length * 2);
  pts.forEach((p, i) => {
    uv[i * 2] = p.x;
    uv[i * 2 + 1] = p.y + p.z;
  });
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return conAO(g);
};

// ── Fuselajes (lofting) ──────────────────────────────────────────────────────────

/**
 * Estación de fuselaje: [y, semiancho, techo, quilla, canto, cuadratura arriba, cuadratura abajo].
 * El canto (chine) es la altura del ancho máximo; la cuadratura es el exponente de la superelipse (2 = elipse,
 * 3–4 = sección de cajón con cantos vivos como un J-20 o un Su-57).
 */
type Est = [number, number, number, number, number?, number?, number?];

type Loft = {arriba: THREE.BufferGeometry; abajo: THREE.BufferGeometry; anillos: V3[][]};

const seccion = (w: number, zt: number, zb: number, zm: number, nt: number, nb: number, M: number, y: number, x0 = 0) => {
  const pts: V3[] = [];
  for (let k = 0; k < M; k++) {
    const t = (k / M) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const arriba = s >= 0;
    const n = arriba ? nt : nb;
    const x = w * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
    const h = arriba ? zt - zm : zm - zb;
    const z = zm + h * Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
    pts.push(v(x0 + x, y, z));
  }
  return pts;
};

/**
 * Fuselaje (o góndola, o toma de aire) por estaciones de proa a popa o al revés; `anillos` = cuántas secciones,
 * `lados` = puntos por sección (múltiplo de 4). Devuelve techo y vientre por separado (dos pinturas).
 */
const loft = (clave: string, est: Est[], anillos = 48, lados = 32, x0 = 0, rango?: [number, number]): Loft => {
  const e = est.slice().sort((a, b) => a[0] - b[0]);
  const ys = e.map((s) => s[0]);
  const f = [1, 2, 3, 4, 5, 6].map((j) => monotona(ys, e.map((s) => (s[j] ?? (j === 4 ? (s[2] + s[3]) / 2 : 2)) as number)));
  // `rango`: solo un tramo (p. ej. el radomo), con la misma interpolación que el fuselaje entero: empalman sin escalón.
  const y0 = rango ? rango[0] : ys[0];
  const y1 = rango ? rango[1] : ys[ys.length - 1];
  const rs: V3[][] = [];
  for (let i = 0; i < anillos; i++) {
    const u = i / (anillos - 1);
    // Más secciones en los extremos (morro, tobera) que en el tramo recto.
    const t = 0.5 - 0.5 * Math.cos(Math.PI * u);
    const y = y0 + (y1 - y0) * (0.35 * u + 0.65 * t);
    rs.push(seccion(Math.max(0.004, f[0](y)), f[1](y), f[2](y), f[3](y), f[4](y), f[5](y), lados, y, x0));
  }
  const M = lados;
  // u: longitud de arco desde el canto derecho (m); v: y (m).
  const arcos = rs.map((a) => {
    const s = [0];
    for (let k = 1; k <= M; k++) s.push(s[k - 1] + a[k % M].distanceTo(a[k - 1]));
    return s;
  });
  const g = memo(clave, () => {
    const [arriba, abajo] = mallaAnillos(rs, true, [[0, M / 2], [M / 2, M]], (i, k, p) => [arcos[i][k], p.y]);
    return mergeGeometries([arriba, abajo], true);
  });
  return {arriba: subgrupo(clave, g, 0), abajo: subgrupo(clave, g, 1), anillos: rs};
};

/** Saca el grupo `n` de una geometría fundida con grupos (techo / vientre) como geometría propia. */
const subgrupo = (clave: string, g: THREE.BufferGeometry, n: number) => memo(`${clave}|g${n}`, () => {
  const gr = g.groups[n];
  const r = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) r.setAttribute(k, a);
  r.setIndex(Array.from(g.getIndex()!.array.slice(gr.start, gr.start + gr.count)));
  return r;
});

// ── Superficies sustentadoras ────────────────────────────────────────────────────

/** Sección de envergadura: [x, y del borde de ataque, cuerda, z, espesor relativo]. */
type Sec = [number, number, number, number, number];

/** Semiespesor NACA 00xx (borde de salida cerrado) en la fracción de cuerda c. */
const naca = (c: number) => 5 * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4);

/**
 * Ala, canard, estabilizador o deriva (en el marco local: envergadura en x, cuerda en −y, espesor en z), con perfil
 * simétrico entre secciones y tapa en la punta. Devuelve extradós e intradós.
 */
const superficie = (clave: string, secs: Sec[], n = 12): Loft => {
  const rs: V3[][] = [];
  for (const [x, yba, cuerda, z, esp] of secs) {
    const ring: V3[] = [];
    // Extradós del borde de salida al de ataque, intradós de vuelta (el borde de salida, una sola vez).
    for (let i = n; i >= 0; i--) {
      const c = (1 - Math.cos((Math.PI * i) / n)) / 2;
      ring.push(v(x, yba - c * cuerda, z + naca(c) * esp * cuerda));
    }
    for (let i = 1; i < n; i++) {
      const c = (1 - Math.cos((Math.PI * i) / n)) / 2;
      ring.push(v(x, yba - c * cuerda, z - naca(c) * esp * cuerda));
    }
    rs.push(ring);
  }
  const g = memo(clave, () => {
    const [arriba, abajo] = mallaAnillos(rs, true, [[0, n], [n, 2 * n]], (_i, _k, p) => [p.x, p.y]);
    const punta = tapa(rs[rs.length - 1], v(1, 0, 0));
    return mergeGeometries([mergeGeometries([arriba, punta]), abajo], true);
  });
  return {arriba: subgrupo(clave, g, 0), abajo: subgrupo(clave, g, 1), anillos: rs};
};

/** Pone un ala (o estabilizador) a ambos lados con sus dos pinturas. */
const alas = (g: THREE.Object3D, s: Loft, p: Pinturas, x = 0, y = 0, z = 0) =>
  ({arriba: par(g, s.arriba, p.piel, x, y, z), abajo: par(g, s.abajo, p.vientre, x, y, z)});

/**
 * Deriva (o aleta ventral): la superficie se levanta (envergadura → z) y se inclina `cant` rad hacia fuera.
 * Pone las dos si `doble` (a ±x), o una centrada.
 */
const geoDeriva = (s: Loft, cant: number, lado: 1 | -1, cara: 'arriba' | 'abajo') =>
  memo(`${s[cara].uuid}|der|${cant}|${lado}`, () => {
    const geo = s[cara].clone().applyMatrix4(new THREE.Matrix4().makeRotationY(cant - Math.PI / 2));
    return lado < 0 ? espejo(geo) : geo;
  });
/** Derivas a ±x (o una centrada si x = 0). Una aleta ventral es una deriva con cant > π/2 (apunta hacia abajo). */
const derivas = (g: THREE.Object3D, s: Loft, p: Pinturas, x: number, y: number, z: number, cant: number) => {
  const out: THREE.Mesh[] = [];
  for (const lado of (x === 0 ? [1] : [1, -1]) as (1 | -1)[]) {
    for (const cara of ['arriba', 'abajo'] as const) out.push(poner(g, geoDeriva(s, cant, lado, cara), p.piel, lado * x, y, z));
  }
  return out;
};

// ── Piezas de revolución ─────────────────────────────────────────────────────────

/** Sólido de revolución a lo largo de y: perfil [y, radio]. uv: u alrededor (0–1), v a lo largo. */
const torno = (clave: string, perfil: [number, number][], lados = 24) => memo(clave, () => {
  const g = new THREE.LatheGeometry(perfil.map(([y, r]) => new THREE.Vector2(Math.max(1e-4, r), y)), lados);
  // El torno gira alrededor de y (justo el eje de proa); se gira para que la costura quede abajo.
  g.rotateY(Math.PI / 2);
  return conAO(g);
});

/** Tubo recto entre dos puntos (sondas, antenas, puntales). */
const barra = (g: THREE.Object3D, m: THREE.Material, a: V3, b: V3, r: number, lados = 6) => {
  const d = new THREE.Vector3().subVectors(b, a);
  const o = poner(g, memo(`barra${r}|${lados}`, () => new THREE.CylinderGeometry(r, r, 1, lados)), m);
  o.position.copy(a).addScaledVector(d, 0.5);
  o.scale.y = d.length();
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return o;
};

const esfera = (g: THREE.Object3D, m: THREE.Material, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
  const o = poner(g, memo(`esf${r}`, () => new THREE.SphereGeometry(r, 18, 12)), m, x, y, z);
  o.scale.set(sx, sy, sz);
  return o;
};

/** Caja con centro en (x, y, z). */
const caja = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number) =>
  poner(g, memo(`caja${w}|${l}|${h}`, () => new THREE.BoxGeometry(w, l, h)), m, x, y, z);

// ── Texturas ─────────────────────────────────────────────────────────────────────

/** Metros que abarca una tesela de camuflaje y paneles (las uv van en metros). */
const TESELA = 12;
const PX = 1024;

/**
 * Líneas de paneles: cuadernas (líneas de v constante) cada ~1,1–1,6 m, largueros cortados, hileras de remaches,
 * tapas de registro con tornillos. Blanco = chapa; gris = junta. Se usa como relieve (bumpMap) y se multiplica en
 * el color de cada camuflaje.
 */
const dibujarPaneles = (c: CanvasRenderingContext2D, w: number, h: number, alfa = 1) => {
  const r = azar(91);
  const m = w / TESELA; // píxeles por metro
  c.save();
  c.globalAlpha = alfa;
  c.strokeStyle = 'rgba(25,30,36,0.55)';
  c.lineWidth = 1.6;
  // Cuadernas (anillos del fuselaje): líneas horizontales en la tesela.
  const filas: number[] = [];
  for (let y = 0; y < h; y += m * (1.1 + r() * 0.5)) filas.push(y);
  for (const y of filas) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w, y);
    c.stroke();
  }
  // Largueros: tramos verticales entre cuadernas, desalineados.
  for (let i = 0; i < filas.length; i++) {
    const y0 = filas[i];
    const y1 = filas[i + 1] ?? h;
    for (let x = r() * m; x < w; x += m * (0.7 + r() * 0.9)) {
      c.beginPath();
      c.moveTo(x, y0);
      c.lineTo(x, y1);
      c.stroke();
    }
  }
  // Remaches junto a las cuadernas.
  c.fillStyle = 'rgba(25,30,36,0.35)';
  for (const y of filas) for (let x = 2; x < w; x += 6) c.fillRect(x, y + 4, 1.6, 1.6);
  // Tapas de registro con tornillos en las esquinas.
  c.lineWidth = 1.2;
  for (let i = 0; i < 46; i++) {
    const x = r() * w;
    const y = r() * h;
    const a = m * (0.18 + r() * 0.45);
    const b = m * (0.12 + r() * 0.3);
    c.strokeRect(x, y, a, b);
    for (const [dx, dy] of [[2, 2], [a - 3, 2], [2, b - 3], [a - 3, b - 3]]) c.fillRect(x + dx, y + dy, 1.5, 1.5);
  }
  c.restore();
};
const texRelieve = () => lienzo('relieve-paneles', PX, PX, (c, w, h) => {
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  dibujarPaneles(c, w, h);
}, false);

/** Patrones de camuflaje (todos teselables). */
type Camo = {tipo: 'liso' | 'astillas' | 'manchas' | 'pixeles' | 'franjas'; colores: string[]; semilla?: number; escala?: number};

/** Dibuja una forma en las 9 posiciones de la tesela (para que el patrón empalme). */
const envolver = (c: CanvasRenderingContext2D, w: number, h: number, f: () => void) => {
  for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
    c.save();
    c.translate(dx, dy);
    f();
    c.restore();
  }
};

const texCamo = (cm: Camo) => lienzo(`camo|${JSON.stringify(cm)}`, PX, PX, (c, w, h) => {
  const r = azar(cm.semilla ?? 17);
  const [base, ...otros] = cm.colores;
  const m = (w / TESELA) * (cm.escala ?? 1);
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  if (cm.tipo === 'astillas') {
    // Polígonos angulosos alargados a lo largo del avión (como el esquema «splinter» ruso).
    for (let i = 0; i < 26; i++) {
      const col = otros[i % otros.length];
      const cx = r() * w;
      const cy = r() * h;
      const n = 4 + Math.floor(r() * 3);
      const pts: [number, number][] = [];
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + r() * 0.6;
        const rad = m * (0.9 + r() * 1.6);
        pts.push([cx + Math.cos(a) * rad * 0.8, cy + Math.sin(a) * rad * 1.5]);
      }
      envolver(c, w, h, () => {
        c.fillStyle = col;
        c.beginPath();
        pts.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.closePath();
        c.fill();
      });
    }
  } else if (cm.tipo === 'manchas') {
    // Manchas de borde blando y contorno ondulado (desierto iraní, tropical indonesio).
    for (let i = 0; i < 30; i++) {
      const col = otros[i % otros.length];
      const cx = r() * w;
      const cy = r() * h;
      const rad = m * (0.9 + r() * 1.4);
      const fase = r() * 6;
      envolver(c, w, h, () => {
        c.fillStyle = col;
        c.beginPath();
        for (let k = 0; k <= 40; k++) {
          const a = (k / 40) * Math.PI * 2;
          const rr = rad * (1 + 0.28 * Math.sin(a * 3 + fase) + 0.14 * Math.sin(a * 5 + fase * 2));
          const x = cx + Math.cos(a) * rr * 0.85;
          const y = cy + Math.sin(a) * rr * 1.35;
          if (k) c.lineTo(x, y);
          else c.moveTo(x, y);
        }
        c.fill();
      });
    }
  } else if (cm.tipo === 'pixeles') {
    // Píxeles: manchas grandes hechas de cuadros (Su-57, MiG-29 ucraniano).
    const p = m * 0.2;
    const cols = Math.round(w / p);
    const filas = Math.round(h / p);
    const celdas: number[] = new Array(cols * filas).fill(0);
    for (let i = 0; i < 90; i++) {
      const col = 1 + (i % otros.length);
      const cx = r() * cols;
      const cy = r() * filas;
      const rx = 2 + r() * 4;
      const ry = 3 + r() * 7;
      for (let a = -12; a <= 12; a++) for (let b = -16; b <= 16; b++) {
        const dx = a / rx;
        const dy = b / ry;
        if (dx * dx + dy * dy > 1 + (r() - 0.5) * 0.6) continue;
        const X = (((Math.round(cx) + a) % cols) + cols) % cols;
        const Y = (((Math.round(cy) + b) % filas) + filas) % filas;
        celdas[Y * cols + X] = col;
      }
    }
    for (let Y = 0; Y < filas; Y++) for (let X = 0; X < cols; X++) {
      const k = celdas[Y * cols + X];
      if (!k) continue;
      c.fillStyle = otros[k - 1];
      c.fillRect(X * (w / cols), Y * (h / filas), w / cols + 0.5, h / filas + 0.5);
    }
  } else if (cm.tipo === 'franjas') {
    // Bandas onduladas transversales (esquema «tiburón» de algunos Flanker): anchas, de borde suave.
    for (let i = 0; i < 9; i++) {
      const col = otros[i % otros.length];
      const y0 = r() * h;
      const ancho = m * (0.8 + r() * 1.2);
      const fase = r() * 6;
      envolver(c, w, h, () => {
        c.fillStyle = col;
        c.beginPath();
        for (let x = 0; x <= w; x += 16) c.lineTo(x, y0 + Math.sin(x / (m * 2.2) + fase) * m * 0.9);
        for (let x = w; x >= 0; x -= 16) c.lineTo(x, y0 + ancho + Math.sin(x / (m * 2.6) + fase + 1) * m * 0.7);
        c.closePath();
        c.fill();
      });
    }
  }
  // Variación de tono (pintura retocada en paneles sueltos) y regueros de suciedad a lo largo del flujo (en v).
  for (let i = 0; i < 70; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)';
    c.fillRect(r() * w, r() * h, m * (0.3 + r() * 0.9), m * (0.3 + r() * 0.8));
  }
  for (let i = 0; i < 160; i++) {
    const x = r() * w;
    const y = r() * h;
    const gr = c.createLinearGradient(x, y, x, y + m * 1.2);
    gr.addColorStop(0, 'rgba(30,28,25,0.09)');
    gr.addColorStop(1, 'rgba(30,28,25,0)');
    c.fillStyle = gr;
    c.fillRect(x, y, 1 + r() * 2.5, m * 1.2);
  }
  dibujarPaneles(c, w, h, 0.32);
});

// ── Pinturas por país ────────────────────────────────────────────────────────────

/** Insignias genéricas por colores (sin escudos). */
type Insignia = 'rus' | 'chn' | 'ind' | 'irn' | 'prk' | 'pak' | 'dza' | 'egy' | 'idn' | 'vnm' | 'pol' | 'ukr' | 'mys' | 'kaz' | 'blr'
  | 'mmr' | 'nga' | 'aze' | 'syr' | 'per' | 'ven' | 'srb' | 'jor';

type Esquema = {
  camo: Camo;
  vientre: string; // color del intradós y la panza
  radomo: string;
  insignia: Insignia;
  numero: string; // color del número de costado
  brillo?: number; // barniz (0 mate furtivo – 0,4 satinado)
};

type Pinturas = {piel: THREE.Material; vientre: THREE.Material; radomo: THREE.Material; esq: Esquema};

const pintura = (cm: Camo | string, brillo: number, clave: string) => mat(`p|${clave}|${JSON.stringify(cm)}|${brillo}`, () => {
  const camo: Camo = typeof cm === 'string' ? {tipo: 'liso', colores: [cm]} : cm;
  const t = texCamo(camo).clone();
  t.repeat.set(1 / TESELA, 1 / TESELA);
  t.needsUpdate = true;
  const b = texRelieve().clone();
  b.repeat.set(1 / TESELA, 1 / TESELA);
  b.needsUpdate = true;
  return new THREE.MeshPhysicalMaterial({map: t, bumpMap: b, bumpScale: 0.7, roughness: 0.62 - brillo * 0.45, metalness: 0.12,
    clearcoat: brillo, clearcoatRoughness: 0.45, vertexColors: true});
});

const pinturas = (esq: Esquema): Pinturas => ({
  piel: pintura(esq.camo, esq.brillo ?? 0.25, 'piel'),
  vientre: pintura(esq.vientre, esq.brillo ?? 0.25, 'vientre'),
  radomo: pintura(esq.radomo, (esq.brillo ?? 0.25) * 0.6, 'radomo'),
  esq,
});

// Paletas de referencia (aproximadas a partir de fotos; los FS exactos varían con cada lote y repintado).
const AZUL_VIENTRE_RUSO = '#B3C6D3';
const GRIS_CLARO = '#B5BCC1';

const ESQ = {
  // Su-57: «píxel» de tres grises azulados (gris claro, azul grisáceo y gris oscuro), también por debajo.
  su57: {camo: {tipo: 'pixeles', colores: ['#A9B3BB', '#7A8996', '#4D5965'], semilla: 5}, vientre: '#9DAAB4', radomo: '#8C979F',
    insignia: 'rus', numero: '#2B3A63', brillo: 0.12} as Esquema,
  // Su-35S / Su-30SM: astillas en dos azules grisáceos, panza azul claro.
  flankerRus: {camo: {tipo: 'astillas', colores: ['#8D9DAB', '#5E6F81', '#6F8193'], semilla: 11}, vientre: AZUL_VIENTRE_RUSO,
    radomo: '#C9CFD3', insignia: 'rus', numero: '#C2262E'} as Esquema,
  // MiG-29 ruso: dos grises con matiz azul (el «Fulcrum» clásico) y vientre gris claro.
  migRus: {camo: {tipo: 'astillas', colores: ['#9AA6AF', '#6E7F8C'], semilla: 23}, vientre: '#C3CDD3', radomo: '#D3D7D8',
    insignia: 'rus', numero: '#2F55A4'} as Esquema,
  // Tu-160: blanco antidestello entero.
  tu160: {camo: {tipo: 'liso', colores: ['#E9ECEC']}, vientre: '#E4E7E8', radomo: '#E9ECEC', insignia: 'rus', numero: '#C2262E',
    brillo: 0.35} as Esquema,
  il76Rus: {camo: {tipo: 'liso', colores: ['#A8B0B6']}, vientre: '#B7BEC3', radomo: '#3E4348', insignia: 'rus', numero: '#2B2E33',
    brillo: 0.3} as Esquema,
  // China: gris azulado claro uniforme (J-10C, J-35, H-6K) o gris oscuro furtivo (J-20).
  chnClaro: {camo: {tipo: 'liso', colores: ['#949DA4']}, vientre: '#A7AFB4', radomo: '#AEB4B8', insignia: 'chn', numero: '#1E2124'} as Esquema,
  chnFlanker: {camo: {tipo: 'astillas', colores: ['#9AA7B1', '#6F8090'], semilla: 31}, vientre: '#B9C6CE', radomo: '#BFC6CA',
    insignia: 'chn', numero: '#1E2124'} as Esquema,
  // J-16: gris medio uniforme de baja visibilidad, radomo gris oscuro (fotos del EPL de 2016 en adelante).
  j16: {camo: {tipo: 'liso', colores: ['#7B848C']}, vientre: '#8C949B', radomo: '#4E555C', insignia: 'chn', numero: '#2B2F33',
    brillo: 0.15} as Esquema,
  j20: {camo: {tipo: 'liso', colores: ['#5A6169']}, vientre: '#5E656C', radomo: '#565D65', insignia: 'chn', numero: '#B8BEC4',
    brillo: 0.1} as Esquema,
  h6: {camo: {tipo: 'liso', colores: ['#A7AFB5']}, vientre: '#B9C0C5', radomo: '#E4E6E4', insignia: 'chn', numero: '#1E2124',
    brillo: 0.3} as Esquema,
  // India: dos grises (Su-30MKI, MiG-29UPG) o gris de superioridad aérea (Tejas).
  ind: {camo: {tipo: 'astillas', colores: ['#7C858D', '#5D666F'], semilla: 41}, vientre: '#A2AAB0', radomo: '#9CA4AA', insignia: 'ind',
    numero: '#1E2124'} as Esquema,
  indClaro: {camo: {tipo: 'liso', colores: ['#A2AAB0']}, vientre: '#B4BBC0', radomo: '#8E979D', insignia: 'ind', numero: '#1E2124'} as Esquema,
  // Irán: desierto de tres tonos (tipo «Asia Minor» de los F-14) y vientre gris claro.
  irn: {camo: {tipo: 'manchas', colores: ['#C2A47A', '#8A6A49', '#6F7B80'], semilla: 53}, vientre: '#C9CED1', radomo: '#D8D6CF',
    insignia: 'irn', numero: '#1E2124'} as Esquema,
  // Corea del Norte: verde oliva y gris verdoso (incierto: hay MiG-29 norcoreanos también en dos grises).
  prk: {camo: {tipo: 'astillas', colores: ['#7D8A72', '#56604D', '#9A9F8A'], semilla: 61}, vientre: '#B8C3C4', radomo: '#C8CCCA',
    insignia: 'prk', numero: '#1E2124'} as Esquema,
  // Pakistán: dos grises (JF-17, J-10CE).
  pak: {camo: {tipo: 'astillas', colores: ['#9AA2A8', '#6F7980'], semilla: 71}, vientre: '#B4BBC0', radomo: '#8F969B', insignia: 'pak',
    numero: '#1E2124'} as Esquema,
  // Egipto: arena y marrón claro (Su-35SE y MiG-29M egipcios).
  egy: {camo: {tipo: 'manchas', colores: ['#C9B48E', '#9C8462', '#B19D78'], semilla: 79}, vientre: '#C4CCD1', radomo: '#CFCBC0',
    insignia: 'egy', numero: '#1E2124'} as Esquema,
  // Argelia: gris azulado en dos tonos.
  dza: {camo: {tipo: 'astillas', colores: ['#919FAA', '#66788A'], semilla: 83}, vientre: '#BAC6CD', radomo: '#C6CBCE', insignia: 'dza',
    numero: '#1E2124'} as Esquema,
  // Indonesia: verde, arena y marrón (incierto; los Flanker indonesios han llevado también gris).
  idn: {camo: {tipo: 'manchas', colores: ['#B5A47E', '#6E7556', '#7F6247'], semilla: 89}, vientre: '#BFC6C9', radomo: '#C6C3B8',
    insignia: 'idn', numero: '#1E2124'} as Esquema,
  // Vietnam: camuflaje marino de azules (Su-30MK2V).
  vnm: {camo: {tipo: 'manchas', colores: ['#7FA2BC', '#3F6487', '#B3C8D6'], semilla: 97}, vientre: '#C7D5DE', radomo: '#C9D0D5',
    insignia: 'vnm', numero: '#C2262E'} as Esquema,
  // Polonia: dos grises oscuros. Ucrania: «píxel» gris azulado.
  pol: {camo: {tipo: 'astillas', colores: ['#7B848C', '#555E67'], semilla: 101}, vientre: '#A2AAB0', radomo: '#8D959B', insignia: 'pol',
    numero: '#1E2124'} as Esquema,
  ukr: {camo: {tipo: 'pixeles', colores: ['#9AA6AF', '#6B7B88', '#4C5966'], semilla: 107}, vientre: '#B6C3CB', radomo: '#A9B3B9',
    insignia: 'ukr', numero: '#2F55A4'} as Esquema,
  mys: {camo: {tipo: 'astillas', colores: ['#8C969D', '#5E6870', '#737E86'], semilla: 113}, vientre: '#B0B8BD', radomo: '#A0A8AD',
    insignia: 'mys', numero: '#1E2124'} as Esquema,
};

/** Variante de un esquema con otra insignia (p. ej. Su-30 de Kazajistán con la pintura rusa). */
const con = (e: Esquema, insignia: Insignia): Esquema => ({...e, insignia});

// ── Insignias y números ──────────────────────────────────────────────────────────

const estrella = (c: CanvasRenderingContext2D, cx: number, cy: number, R: number, r = R * 0.382, puntas = 5) => {
  c.beginPath();
  for (let i = 0; i < puntas * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / puntas;
    const rr = i % 2 ? r : R;
    c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  c.closePath();
};
const disco = (c: CanvasRenderingContext2D, colores: string[], w: number) => {
  colores.forEach((col, i) => {
    c.fillStyle = col;
    c.beginPath();
    c.arc(w / 2, w / 2, (w / 2 - 2) * (1 - i / colores.length), 0, Math.PI * 2);
    c.fill();
  });
};

/** Escarapela (o estrella) del país, sobre fondo transparente. */
const texInsignia = (ins: Insignia) => lienzo(`ins|${ins}`, 256, 256, (c, w) => {
  const m = w / 2;
  switch (ins) {
    case 'rus': // Estrella roja con borde blanco y azul (desde 2010).
      c.lineJoin = 'miter';
      estrella(c, m, m + 6, m - 6);
      c.fillStyle = '#2F55A4';
      c.fill();
      estrella(c, m, m + 6, m - 22);
      c.fillStyle = '#FFFFFF';
      c.fill();
      estrella(c, m, m + 6, m - 34);
      c.fillStyle = '#D0262E';
      c.fill();
      break;
    case 'chn': // Estrella roja con borde amarillo, centro amarillo y barras laterales rojas.
      c.fillStyle = '#E2B53A';
      c.fillRect(4, m - 20, w - 8, 40);
      c.fillStyle = '#C8242B';
      c.fillRect(10, m - 14, w - 20, 28);
      estrella(c, m, m + 8, m - 30);
      c.fillStyle = '#E2B53A';
      c.fill();
      estrella(c, m, m + 8, m - 42);
      c.fillStyle = '#C8242B';
      c.fill();
      c.fillStyle = '#E2B53A';
      c.beginPath();
      c.arc(m, m + 8, 14, 0, Math.PI * 2);
      c.fill();
      break;
    case 'ind': disco(c, ['#F08A24', '#FFFFFF', '#2A8A3A'], w); break;
    case 'irn': disco(c, ['#2B8A3A', '#FFFFFF', '#C8242B'], w); break;
    case 'egy': disco(c, ['#C8242B', '#FFFFFF', '#1E1E1E'], w); break;
    case 'dza': disco(c, ['#2B8A3A', '#FFFFFF', '#C8242B'], w); break; // verde, blanco y centro rojo (aprox.)
    case 'pak': disco(c, ['#1F6B3A', '#FFFFFF', '#1F6B3A'], w); break;
    case 'syr': disco(c, ['#C8242B', '#FFFFFF', '#2B8A3A'], w); break;
    case 'mys': disco(c, ['#2F55A4', '#FFFFFF', '#C8242B', '#E2B53A'], w); break;
    case 'kaz': disco(c, ['#2AA6D6', '#E2B53A'], w); break;
    case 'blr': disco(c, ['#2B8A3A', '#C8242B'], w); break;
    case 'aze': disco(c, ['#2F8FD0', '#C8242B', '#2B8A3A'], w); break;
    case 'nga': disco(c, ['#2B8A3A', '#FFFFFF'], w); break;
    case 'mmr': disco(c, ['#E2B53A', '#2B8A3A', '#C8242B'], w); break;
    case 'per': disco(c, ['#C8242B', '#FFFFFF', '#C8242B'], w); break;
    case 'ven': disco(c, ['#E2B53A', '#2F55A4', '#C8242B'], w); break;
    case 'srb': disco(c, ['#C8242B', '#2F55A4', '#FFFFFF'], w); break;
    case 'jor': disco(c, ['#1E1E1E', '#FFFFFF', '#2B8A3A', '#C8242B'], w); break;
    case 'prk': // Estrella roja sobre disco blanco con aros rojo y azul.
      disco(c, ['#2F55A4', '#C8242B', '#FFFFFF'], w);
      estrella(c, m, m + 5, m * 0.62);
      c.fillStyle = '#C8242B';
      c.fill();
      break;
    case 'vnm': // Estrella amarilla sobre disco rojo con aro amarillo.
      disco(c, ['#E2B53A', '#C8242B'], w);
      estrella(c, m, m + 5, m * 0.55);
      c.fillStyle = '#F2CC3A';
      c.fill();
      break;
    case 'idn': // Pentágono rojo y blanco.
      for (const [rad, col] of [[m - 4, '#C8242B'], [m * 0.55, '#FFFFFF']] as [number, string][]) {
        c.beginPath();
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
          c.lineTo(m + Math.cos(a) * rad, m + 8 + Math.sin(a) * rad);
        }
        c.closePath();
        c.fillStyle = col;
        c.fill();
      }
      break;
    case 'pol': { // Damero rojo y blanco.
      const l = w - 24;
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
        c.fillStyle = (i + j) % 2 ? '#C8242B' : '#FFFFFF';
        c.fillRect(12 + (i * l) / 2, 12 + (j * l) / 2, l / 2, l / 2);
      }
      c.strokeStyle = '#C8242B';
      c.lineWidth = 6;
      c.strokeRect(12, 12, l, l);
      break;
    }
    case 'ukr': // Disco azul con aro amarillo y tridente simplificado.
      disco(c, ['#E2B53A', '#2F55A4'], w);
      c.strokeStyle = '#F2CC3A';
      c.lineWidth = 14;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(m, m - 60);
      c.lineTo(m, m + 60);
      c.moveTo(m - 50, m - 45);
      c.lineTo(m - 50, m + 25);
      c.lineTo(m + 50, m + 25);
      c.lineTo(m + 50, m - 45);
      c.stroke();
      break;
  }
});

/** Número de costado (dos o tres cifras) con perfil fino de contraste. */
const texNumero = (texto: string, color: string) => lienzo(`num|${texto}|${color}`, 256, 128, (c, w, h) => {
  c.font = `700 ${h * 0.82}px "Arial Narrow", Arial, sans-serif`;
  const ancho = c.measureText(texto).width;
  if (ancho > w * 0.92) c.font = `700 ${(h * 0.82 * w * 0.92) / ancho}px "Arial Narrow", Arial, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = 7;
  c.strokeStyle = color === '#1E2124' || color === '#2B2E33' ? 'rgba(255,255,255,0)' : 'rgba(255,255,255,0.9)';
  c.strokeText(texto, w / 2, h / 2 + 4);
  c.fillStyle = color;
  c.fillText(texto, w / 2, h / 2 + 4);
});

/**
 * Deja solo los triángulos del calco que miran hacia el proyector: la caja de DecalGeometry atraviesa derivas y alas
 * finas y pegaba en la cara opuesta una copia espejada (prueba de banderas, scripts/qa-catalogo/banderas.mjs).
 */
const soloDeCara = (geo: THREE.BufferGeometry, normal: V3) => {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  const n = normal.clone().normalize();
  const quedan: number[] = [];
  // Normal de cara (orden de los vértices): la de los vértices se promedia en los cantos finos y deja pasar alguno.
  const tri = new THREE.Triangle();
  const t = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    tri.setFromAttributeAndIndices(pos, i, i + 1, i + 2).getNormal(t);
    if (t.dot(n) > 0.05) quedan.push(i);
  }
  if (quedan.length * 3 === pos.count) return geo;
  const copia = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
    const arr = new Float32Array(quedan.length * 3 * a.itemSize);
    quedan.forEach((i, j) => {
      for (let k = 0; k < 3; k++) for (let c = 0; c < a.itemSize; c++) arr[(j * 3 + k) * a.itemSize + c] = a.getComponent(i + k, c);
    });
    return new THREE.BufferAttribute(arr, a.itemSize);
  };
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', copia(pos));
  r.setAttribute('normal', copia(nor));
  r.setAttribute('uv', copia(uv));
  geo.dispose();
  return r;
};

/**
 * Calcomanía proyectada sobre la piel (DecalGeometry): `mallas` son las que recibe, en el sistema del grupo raíz
 * (que aún no está escalado). `normal` mira hacia fuera de la superficie.
 */
const calcar = (g: THREE.Group, mallas: THREE.Mesh[], tex: THREE.Texture, p: V3, normal: V3, ancho: number, alto: number, giro = 0) => {
  g.updateMatrixWorld(true);
  const ayuda = new THREE.Object3D();
  ayuda.position.copy(p);
  ayuda.up.set(...((Math.abs(normal.z) > 0.7 ? [0, 1, 0] : [0, 0, 1]) as [number, number, number]));
  ayuda.lookAt(p.clone().add(normal));
  ayuda.rotateZ(giro);
  const m = mat(`calco|${tex.uuid}`, () => new THREE.MeshStandardMaterial({map: tex, alphaTest: 0.5, roughness: 0.6, metalness: 0.05,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4}));
  for (const malla of mallas) {
    const geo = soloDeCara(new DecalGeometry(malla, p, ayuda.rotation, v(ancho, alto, Math.max(ancho, alto) * 1.2)), normal);
    if (!geo.getAttribute('position').count) continue;
    const o = new THREE.Mesh(geo, m);
    o.receiveShadow = true;
    g.add(o);
  }
};

/**
 * Insignia del país a ambos lados (x ±) o sobre las dos alas (normal z). En las derivas dobles (`aletas`), también en
 * su cara interior, como en los Flanker y Fulcrum reales; antes solo llegaba ahí, espejada, la que atravesaba la deriva.
 */
const insignias = (g: THREE.Group, mallas: THREE.Mesh[], p: Pinturas, x: number, y: number, z: number, tam: number,
  normal: 'lado' | 'arriba' | 'abajo', inclinacion = 0, interior = false) => {
  const t = texInsignia(p.esq.insignia);
  for (const s of [1, -1]) {
    if (normal === 'lado') {
      const n = v(s * Math.cos(inclinacion), 0, Math.sin(inclinacion));
      calcar(g, mallas, t, v(s * x, y, z), n, tam, tam);
      if (interior) calcar(g, mallas, t, v(s * x, y, z), n.clone().negate(), tam, tam);
    } else calcar(g, mallas, t, v(s * x, y, z), v(0, 0, normal === 'arriba' ? 1 : -1), tam, tam);
  }
};
const numeros = (g: THREE.Group, mallas: THREE.Mesh[], p: Pinturas, texto: string, x: number, y: number, z: number, alto: number) => {
  const t = texNumero(texto, p.esq.numero);
  for (const s of [1, -1]) calcar(g, mallas, t, v(s * x, y, z), v(s, 0, 0), alto * 2, alto);
};

// ── Detalles comunes ─────────────────────────────────────────────────────────────

/** Cristal de cabina: tintado (dorado en los furtivos), con reflejo; deja ver piloto y asiento. */
const vidrio = (tinte: string) => mat(`vidrio|${tinte}`, () => new THREE.MeshPhysicalMaterial({color: tinte, roughness: 0.04,
  metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.58, envMapIntensity: 1.6,
  vertexColors: true}));

/**
 * Cabina: burbuja de cristal (loft de media sección) con marcos, piloto (casco y hombros) y asiento eyectable.
 * est: estaciones [y, semiancho, alto sobre la base]; marcos: y de los arcos.
 */
const cabina = (g: THREE.Object3D, clave: string, est: [number, number, number][], zBase: number, tinte: string,
  marcos: number[], pilotos: number[], marco: THREE.Material) => {
  est = est.slice().sort((a, b) => a[0] - b[0]);
  const ys = est.map((e) => e[0]);
  const fw = monotona(ys, est.map((e) => e[1]));
  const fh = monotona(ys, est.map((e) => e[2]));
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const M = 20;
  const anillo = (y: number) => {
    const pts: V3[] = [];
    for (let k = 0; k <= M; k++) {
      const t = (k / M) * Math.PI;
      const c = Math.cos(t);
      const s = Math.sin(t);
      pts.push(v(fw(y) * Math.sign(c) * Math.pow(Math.abs(c), 0.85), y, zBase + fh(y) * Math.pow(s, 0.8)));
    }
    return pts;
  };
  const rs: V3[][] = [];
  for (let i = 0; i < 24; i++) rs.push(anillo(y0 + ((y1 - y0) * i) / 23));
  const geo = memo(`cab|${clave}`, () => mallaAnillos(rs, false, [[0, M]], (_i, k, p) => [k / M, p.y])[0]);
  poner(g, geo, vidrio(tinte));
  for (const ym of marcos) {
    const pts = anillo(ym).map((p) => p.multiply(v(1.03, 1, 1)).add(v(0, 0, 0.012)));
    const tubo = memo(`marco|${clave}|${ym}`, () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.022, 5));
    poner(g, tubo, marco);
  }
  // Piloto: casco blanco-gris con visera oscura, hombros; asiento negro detrás.
  for (const yp of pilotos) {
    const h = fh(yp);
    esfera(g, std('#D7D9D6', 0.45, 0.05), 0.15, 0, yp, zBase + h * 0.55, 1, 1.1, 1.05);
    esfera(g, std('#1C2026', 0.15, 0.6), 0.13, 0, yp + 0.06, zBase + h * 0.53, 1.05, 1, 0.75);
    caja(g, std('#4C5246', 0.8, 0), 0.42, 0.24, 0.3, 0, yp - 0.02, zBase + h * 0.2);
    caja(g, std('#25282B', 0.7, 0.2), 0.5, 0.14, 0.95, 0, yp - 0.3, zBase + h * 0.3);
  }
};

/**
 * Tobera de pétalos (convergente-divergente): anillo exterior con pétalos marcados, interior oscuro con el cono del
 * quemador y un resplandor tenue. `inclinada`: rad hacia arriba del eje (empuje vectorial).
 */
const texPetalos = () => lienzo('petalos', 256, 64, (c, w, h) => {
  const gr = c.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#6B6560');
  gr.addColorStop(0.5, '#4A4643');
  gr.addColorStop(1, '#8A7A66');
  c.fillStyle = gr;
  c.fillRect(0, 0, w, h);
  const n = 24;
  for (let i = 0; i < n; i++) {
    const x = (i / n) * w;
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.fillRect(x, 0, 2, h);
    c.fillStyle = 'rgba(255,255,255,0.10)';
    c.fillRect(x + 3, 0, 3, h);
    c.fillStyle = `rgba(${90 + (i % 3) * 20},${70 + (i % 2) * 20},${120},0.12)`; // pavonado por el calor
    c.fillRect(x + 6, h * 0.3, w / n - 8, h * 0.7);
  }
});
const tobera = (g: THREE.Object3D, clave: string, x: number, y: number, z: number, r: number, largo: number, inclinada = 0) => {
  const metal = mat('tobera', () => {
    const t = texPetalos().clone();
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({map: t, roughness: 0.42, metalness: 0.8, vertexColors: true, side: THREE.DoubleSide});
  });
  const t = new THREE.Group();
  t.position.set(x, y, z);
  t.rotation.x = -inclinada;
  g.add(t);
  // Exterior: arranca al radio de la góndola y se estrecha; el labio, con espesor.
  poner(t, torno(`tob|${clave}|${r}|${largo}`, [[0, r * 1.0], [-largo * 0.45, r * 0.96], [-largo, r * 0.86], [-largo - 0.02, r * 0.8],
    [-largo + 0.12, r * 0.78], [-largo * 0.3, r * 0.82]], 28), metal);
  poner(t, torno(`tobi|${r}`, [[-0.2, r * 0.8], [-0.6, r * 0.6], [-0.75, r * 0.15], [-0.78, 0]], 20), std('#26221F', 0.7, 0.5));
  // Turbina al fondo: casi negra, con un rescoldo tenue (motor en régimen de crucero, sin poscombustión).
  const brasa = mat('brasa', () => new THREE.MeshStandardMaterial({color: '#1E1612', emissive: '#7A3414', emissiveIntensity: 0.35,
    roughness: 0.7}));
  poner(t, memo(`brasa${r}`, () => new THREE.CircleGeometry(r * 0.3, 16).rotateX(Math.PI / 2)), brasa, 0, -0.74, 0);
  return t;
};

/** Boca de toma de aire: tapa oscura un poco metida, con el cono o la rampa sugeridos por el degradado. */
const bocaOscura = () => std('#14171A', 0.85, 0.1);

/**
 * Misil aire-aire o de crucero sobre su lanzador: cuerpo de revolución, ojiva, aletas en cruz (o rejilla, R-77) y
 * pilón. Coordenadas del morro del misil.
 */
const misil = (g: THREE.Object3D, tipo: 'r73' | 'r77' | 'r27' | 'pl15' | 'pl10' | 'crucero' | 'phoenix' | 'aim9' | 'deposito',
  x: number, y: number, z: number, pilon = 0.3) => {
  const blanco = std('#D9DCDA', 0.5, 0.1);
  const gris = std('#9DA4A8', 0.5, 0.2);
  const oscuro = std('#3E4448', 0.5, 0.3);
  const d: Record<string, [number, number, string]> = {
    r73: [2.9, 0.085, 'can'], r77: [3.6, 0.1, 'rej'], r27: [4.0, 0.115, 'mar'], pl15: [4.0, 0.1, 'cru'], pl10: [3.0, 0.08, 'cru'],
    crucero: [6.4, 0.26, 'cru'], phoenix: [3.96, 0.19, 'cru'], aim9: [2.87, 0.064, 'can'], deposito: [5.2, 0.38, 'dep'],
  };
  const [L, r, aletas] = d[tipo];
  const m = new THREE.Group();
  m.position.set(x, y, z - pilon - r);
  g.add(m);
  // Pilón aerodinámico hasta el ala.
  if (pilon > 0) {
    poner(g, memo(`pilon${L}|${pilon}|${r}`, () => {
      const h = pilon + r * 0.4;
      const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(-L * 0.5, 0), new THREE.Vector2(-L * 0.42, -h),
        new THREE.Vector2(-L * 0.05, -h)]);
      const geo = new THREE.ExtrudeGeometry(s, {depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1});
      geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)).translate(-0.025, 0, 0);
      geo.computeVertexNormals();
      return geo;
    }), gris, x, y - L * 0.15, z + 0.02);
  }
  const cuerpo = tipo === 'deposito' ? gris : tipo === 'crucero' ? std('#AEB4B6', 0.5, 0.2) : blanco;
  poner(m, torno(`mis|${tipo}`, tipo === 'deposito'
    ? [[-L, 0.02], [-L * 0.92, r * 0.6], [-L * 0.75, r], [-L * 0.3, r], [-L * 0.08, r * 0.7], [0, 0.02]]
    : [[-L, r * 0.85], [-L * 0.97, r], [-L * 0.2, r], [-L * 0.08, r * 0.75], [-0.02, r * 0.18], [0, 0.001]], 16), cuerpo);
  if (tipo !== 'deposito' && tipo !== 'crucero') {
    // Ojiva (buscador) de otro tono y franja de carga de guerra.
    poner(m, torno(`ojiva|${tipo}`, [[-L * 0.12, r * 1.005], [-L * 0.07, r * 0.86], [-0.02, r * 0.2], [0, 0.001]], 16),
      tipo === 'r73' || tipo === 'aim9' ? std('#BFA36A', 0.25, 0.6) : oscuro);
    poner(m, torno(`franja|${tipo}`, [[-L * 0.42, r * 1.01], [-L * 0.36, r * 1.01]], 16), std('#C7A23A', 0.6, 0.1));
  }
  // Aletas en cruz (x), cola y, si toca, canards o aletas medias.
  const aleta = (y0: number, cuerda: number, alto: number) => memo(`aleta${cuerda}|${alto}`, () => superficieSimple(cuerda, alto, 0.012));
  const cola = aletas === 'rej' ? null : aleta(0, L * 0.12, r * 2.2);
  for (let i = 0; i < 4; i++) {
    const giro = Math.PI / 4 + (i * Math.PI) / 2;
    if (aletas === 'dep') break;
    if (cola) {
      const a = poner(m, cola, gris, 0, -L * 0.88, 0);
      a.rotation.y = giro;
    } else {
      // Aletas de rejilla del R-77: marco plano perpendicular al flujo.
      const a = poner(m, memo('rejilla', () => new THREE.BoxGeometry(0.02, 0.06, 0.22).translate(0, 0, 0.11 + r)), oscuro, 0, -L + 0.08, 0);
      a.rotation.y = giro;
    }
    if (aletas === 'can') {
      const a = poner(m, aleta(0, L * 0.06, r * 1.6), gris, 0, -L * 0.14, 0);
      a.rotation.y = giro;
    }
    if (aletas === 'mar' || aletas === 'cru') {
      const a = poner(m, aleta(0, L * (aletas === 'mar' ? 0.16 : 0.1), r * (aletas === 'mar' ? 2.4 : 1.4)), gris, 0, -L * 0.42, 0);
      a.rotation.y = giro;
    }
  }
  return m;
};

/** Aleta plana trapezoidal (cuerda en −y, altura en +z desde z=0, espesor en x). */
const superficieSimple = (cuerda: number, alto: number, espesor: number) => {
  const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(-cuerda, 0), new THREE.Vector2(-cuerda * 0.9, alto),
    new THREE.Vector2(-cuerda * 0.45, alto)]);
  const geo = new THREE.ExtrudeGeometry(s, {depth: espesor, bevelEnabled: false});
  // (sx, sy, sz) → (x = sz, y = sx, z = sy)
  geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)).translate(-espesor / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
};

/** Normaliza a largo 1 (centrado en planta, eje del fuselaje en z = 0) y guarda las medidas reales. */
const normalizar = (g: THREE.Group, largo: number) => {
  const bb = new THREE.Box3().setFromObject(g);
  g.position.set(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, 0);
  const n = new THREE.Group();
  const esc = new THREE.Group();
  esc.add(g);
  esc.scale.setScalar(1 / largo);
  n.add(esc);
  const metros: [number, number, number] = [+(bb.max.y - bb.min.y).toFixed(2), +(bb.max.x - bb.min.x).toFixed(2),
    +(bb.max.z - bb.min.z).toFixed(2)];
  Object.assign(n.userData, {vuela: true, metros, largoReal: largo});
  return n;
};

/** Esquema según el país: el de la tabla, o el de origen con la insignia del país si es usuario conocido. */
const elegir = (pais: string | undefined, origen: Esquema, tabla: Record<string, Esquema>, usuarios: Record<string, Insignia> = {}) => {
  const k = (pais ?? '').toUpperCase();
  if (tabla[k]) return tabla[k];
  if (usuarios[k]) return con(origen, usuarios[k]);
  return origen;
};

/** Luces de navegación (roja a babor, verde a estribor) en las puntas. */
const lucesPunta = (g: THREE.Object3D, x: number, y: number, z: number) => {
  esfera(g, luz('#FF3B30'), 0.06, -x, y, z);
  esfera(g, luz('#38E07B'), 0.06, x, y, z);
};

// ══ RUSIA ════════════════════════════════════════════════════════════════════════

/**
 * Su-57 (Felon): 20,1 m de largo, 14,1 m de envergadura, 4,6 m de alto con el tren fuera (fuente: Sukhoi/UAC,
 * cifras públicas). Cuerpo integrado ancho y plano con el morro de cantos vivos, LEVCON (raíces móviles del borde de
 * ataque) delante del ala, góndolas muy separadas con tomas trapezoidales bajo los LEVCON, derivas enteramente
 * móviles inclinadas, estabilizadores enteros, aguijón de cola entre las toberas y la bola IRST 101KS-V delante del
 * parabrisas, a la derecha. Cabina de cristal dorado con un solo marco. Proporciones de planta medidas sobre la
 * vista en planta pública (±0,3 m).
 */
const su57 = (pais?: string) => {
  const p = pinturas(elegir(pais, ESQ.su57, {}, {}));
  const g = new THREE.Group();
  const est: Est[] = [
    [10.05, 0.01, 0.02, -0.01, 0.0, 2, 2],
    [9.5, 0.24, 0.19, -0.17, -0.02, 2.3, 2.3],
    [8.4, 0.5, 0.4, -0.36, -0.06, 2.8, 2.8],
    [6.9, 0.74, 0.62, -0.5, -0.1, 3.2, 3],
    [5.0, 0.92, 0.8, -0.56, -0.12, 3.2, 3.2],
    [3.0, 1.05, 0.98, -0.5, -0.12, 3, 3.4],
    [0.0, 1.0, 0.92, -0.4, -0.1, 3, 3.4],
    [-4.0, 0.85, 0.72, -0.3, -0.05, 3, 3.4],
    [-8.0, 0.55, 0.5, -0.15, 0.05, 3, 3.4],
    [-10.6, 0.22, 0.32, -0.02, 0.14, 3, 3],
  ];
  const radomo = loft('su57-radomo', est, 18, 36, 0, [8.3, 10.05]);
  const proa = loft('su57-proa', est, 56, 36, 0, [-10.6, 8.3]);
  const piel: THREE.Mesh[] = [];
  poner(g, radomo.arriba, p.radomo);
  poner(g, radomo.abajo, p.radomo);
  piel.push(poner(g, proa.arriba, p.piel), poner(g, proa.abajo, p.vientre));
  // Cuerpo sustentador: ancho, plano, con canto bajo; se funde con el ala y lleva el túnel entre motores.
  const cuerpo = loft('su57-cuerpo', [
    [5.2, 0.5, 0.55, -0.35, -0.1, 3, 3],
    [3.8, 1.5, 0.62, -0.32, -0.04, 4, 4],
    [1.5, 2.25, 0.62, -0.3, 0.0, 4.5, 4],
    [-3.0, 2.35, 0.58, -0.28, 0.02, 4.5, 4],
    [-7.0, 2.05, 0.5, -0.22, 0.05, 4.5, 4],
    [-9.4, 1.35, 0.42, -0.18, 0.08, 4, 4],
    [-10.0, 0.4, 0.3, -0.06, 0.1, 3, 3],
  ], 44, 40);
  piel.push(poner(g, cuerpo.arriba, p.piel), poner(g, cuerpo.abajo, p.vientre));
  // Góndolas de los motores bajo el cuerpo, con la toma trapezoidal (boca inclinada hacia dentro).
  const gondola = loft('su57-gondola', [
    [3.9, 0.5, -0.1, -0.86, -0.5, 6, 6],
    [3.4, 0.6, -0.08, -0.92, -0.5, 6, 6],
    [0.0, 0.66, -0.1, -0.9, -0.5, 4, 4],
    [-6.0, 0.62, -0.12, -0.84, -0.48, 3, 3],
    [-8.8, 0.56, -0.2, -0.8, -0.48, 2.4, 2.4],
  ], 30, 28);
  par(g, gondola.arriba, p.vientre, 1.32, 0, 0);
  par(g, gondola.abajo, p.vientre, 1.32, 0, 0);
  par(g, memo('su57-boca', () => tapa(gondola.anillos[0], v(0, 1, 0)).translate(0, -0.25, 0)), bocaOscura(), 1.32, 0, 0);
  // Ala de flecha moderada con el borde de salida casi recto; LEVCON delante.
  const ala = alas(g, superficie('su57-ala', [[1.6, 1.8, 8.4, 0.12, 0.045], [2.6, 0.75, 7.25, 0.1, 0.042], [7.05, -4.35, 1.5, 0.02, 0.035]]), p);
  alas(g, superficie('su57-levcon', [[1.0, 5.2, 3.6, 0.3, 0.035], [1.9, 3.75, 2.3, 0.2, 0.03], [2.75, 1.95, 0.85, 0.12, 0.03]], 8), p);
  // Estabilizadores enteros y derivas móviles inclinadas 26°.
  alas(g, superficie('su57-estab', [[1.6, -6.7, 3.5, 0.08, 0.04], [5.0, -9.0, 1.3, 0.02, 0.035]], 10), p);
  const deriva = superficie('su57-deriva', [[0, -4.4, 3.9, 0, 0.045], [2.7, -6.95, 1.55, 0, 0.035]], 10);
  const aletas = derivas(g, deriva, p, 1.75, 0, 0.5, 0.45);
  // Toberas con aguijón central entre ellas.
  for (const s of [-1, 1]) tobera(g, 'su57', s * 1.32, -8.8, -0.5, 0.56, 0.9);
  // Cabina: dorada, un solo marco; IRST a la derecha delante del parabrisas.
  cabina(g, 'su57', [[7.7, 0.04, 0.04], [6.8, 0.42, 0.38], [5.5, 0.56, 0.6], [4.2, 0.5, 0.55], [3.1, 0.2, 0.22]], 0.62, '#8A7440', [6.05],
    [5.3], std('#3A4048', 0.5, 0.3));
  esfera(g, vidrio('#2B3036'), 0.17, 0.32, 7.75, 0.52, 1, 1, 0.8);
  // Antenas y luces.
  caja(g, std('#3A3F44', 0.6, 0.2), 0.04, 0.5, 0.18, 0, 1.8, 0.98);
  lucesPunta(g, 7.05, -5.0, 0.03);
  // Insignias: estrella en las derivas y sobre las alas; número de costado azul en el morro.
  insignias(g, aletas, p, 2.32, -6.3, 1.75, 0.9, 'lado', -0.45, true);
  insignias(g, ala.arriba, p, 5.2, -4.4, 0.1, 1.0, 'arriba');
  numeros(g, piel, p, '51', 0.85, 6.6, -0.12, 0.42);
  return normalizar(g, 20.1);
};

// ── Ayudas de montaje ────────────────────────────────────────────────────────────

/** Fuselaje con radomo de otro tono: un solo juego de estaciones, cortado en y = yRadomo. Devuelve las mallas de piel. */
const fuselaje = (g: THREE.Object3D, p: Pinturas, clave: string, est: Est[], yRadomo: number, anillos = 40, lados = 32) => {
  const ys = est.map((e) => e[0]);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const r = loft(`${clave}-radomo`, est, 14, lados, 0, [yRadomo, y1]);
  const f = loft(`${clave}-fus`, est, anillos, lados, 0, [y0, yRadomo]);
  poner(g, r.arriba, p.radomo);
  poner(g, r.abajo, p.radomo);
  return {mallas: [poner(g, f.arriba, p.piel), poner(g, f.abajo, p.vientre)], loft: f};
};

/** Cuerpo pintado (techo con camuflaje, vientre con su color), centrado o a pares en ±x0. */
const cuerpo = (g: THREE.Object3D, p: Pinturas, l: Loft, x0 = 0, vientreTodo = false) => x0 === 0
  ? [poner(g, l.arriba, vientreTodo ? p.vientre : p.piel), poner(g, l.abajo, p.vientre)]
  : [...par(g, l.arriba, vientreTodo ? p.vientre : p.piel, x0, 0, 0), ...par(g, l.abajo, p.vientre, x0, 0, 0)];

/** Toma de aire: góndola con la boca oscura metida `fondo` m. */
const toma = (g: THREE.Object3D, p: Pinturas, clave: string, est: Est[], x0: number, anillos = 26, lados = 28, fondo = 0.3,
  vientreTodo = true) => {
  const l = loft(clave, est, anillos, lados);
  const mallas = cuerpo(g, p, l, x0, vientreTodo);
  const ys = est.map((e) => e[0]);
  const delante = ys[0] > ys[ys.length - 1] ? 0 : l.anillos.length - 1;
  const boca = memo(`${clave}-boca`, () => tapa(l.anillos[delante], v(0, 1, 0)).translate(0, -fondo, 0));
  if (x0 === 0) poner(g, boca, bocaOscura());
  else par(g, boca, bocaOscura(), x0, 0, 0);
  return mallas;
};

/** Ala de flecha variable: el panel exterior gira `delta` rad hacia atrás alrededor del pivote (±px, py, pz). */
const alaPivotante = (g: THREE.Object3D, s: Loft, p: Pinturas, px: number, py: number, pz: number, delta: number) => {
  const out: THREE.Mesh[] = [];
  for (const lado of [1, -1]) {
    const piv = new THREE.Group();
    piv.position.set(lado * px, py, pz);
    piv.rotation.z = -lado * delta;
    g.add(piv);
    out.push(poner(piv, lado > 0 ? s.arriba : espejo(s.arriba), p.piel), poner(piv, lado > 0 ? s.abajo : espejo(s.abajo), p.vientre));
  }
  return out;
};

/** Punta de un ala pivotante: el punto (x, y) del panel, girado `delta` hacia atrás alrededor del pivote (px, py). */
const puntaPivotada = (px: number, py: number, x: number, y: number, delta: number): [number, number] =>
  [px + x * Math.cos(delta) + y * Math.sin(delta), py - x * Math.sin(delta) + y * Math.cos(delta)];

/** Punto de una deriva (para su insignia): a la altura `h` de la envergadura, cuerda media. */
const enDeriva = (x: number, z: number, cant: number, h: number) => [x + h * Math.sin(cant), z + h * Math.cos(cant)];

// ══ RUSIA (continuación) ════════════════════════════════════════════════════════

/**
 * Familia Flanker: Su-35S (monoplaza, sin canards, toberas vectoriales, contramedidas en las puntas: 21,9 × 15,3 ×
 * 5,9 m) y Su-30 (biplaza en tándem con canards: Su-30MKI/SM, 21,9 × 14,7 × 6,4 m). Fuentes: Sukhoi/UAC, HAL.
 * Silueta: morro caído con la bola IRST, LERX curvos, «centroplano» plano entre góndolas muy separadas con tomas
 * rectangulares, derivas verticales sobre vigas exteriores con aletas ventrales y el aguijón de cola largo.
 */
const flanker = (biplaza: boolean, j16 = false) => (pais?: string) => {
  const tabla: Record<string, Esquema> = j16 ? {CHN: ESQ.j16} : biplaza
    ? {RUS: ESQ.flankerRus, IND: ESQ.ind, CHN: ESQ.chnFlanker, DZA: ESQ.dza, IDN: ESQ.idn, VNM: ESQ.vnm, MYS: ESQ.mys}
    : {RUS: ESQ.flankerRus, CHN: ESQ.chnFlanker, EGY: ESQ.egy, IRN: con(ESQ.flankerRus, 'irn')};
  const p = pinturas(elegir(pais, j16 ? ESQ.j16 : ESQ.flankerRus, tabla, {KAZ: 'kaz', BLR: 'blr', VEN: 'ven', MMR: 'mmr', ARM: 'srb'}));
  const k = j16 ? 'j16' : biplaza ? 'su30' : 'su35';
  const g = new THREE.Group();
  const {mallas: piel} = fuselaje(g, p, 'flanker', [
    [11.0, 0.01, 0.02, -0.02, -0.05, 2, 2], [10.3, 0.3, 0.2, -0.32, -0.08, 2.2, 2.2], [9.0, 0.55, 0.44, -0.55, -0.08, 2.3, 2.3],
    [7.6, 0.7, 0.62, -0.64, -0.06, 2.4, 2.4], [5.6, 0.8, 0.82, -0.64, -0.04, 2.5, 2.5], [3.5, 0.84, 0.98, -0.6, 0, 2.6, 2.8],
    [1.0, 0.8, 0.96, -0.5, 0, 2.6, 3], [-4.0, 0.7, 0.78, -0.38, 0.04, 2.6, 3], [-8.0, 0.5, 0.55, -0.22, 0.08, 2.5, 3],
    [-10.9, 0.24, 0.3, -0.02, 0.12, 2.4, 2.4],
  ], 9.0, 44, 32);
  piel.push(...cuerpo(g, p, loft('flanker-centro', [
    [5.6, 0.5, 0.42, -0.36, -0.12, 3, 3], [3.0, 1.6, 0.5, -0.38, -0.06, 4, 4], [0, 2.3, 0.55, -0.36, -0.02, 4.5, 4],
    [-5.0, 2.4, 0.5, -0.32, 0.0, 4.5, 4], [-8.5, 2.0, 0.42, -0.26, 0.04, 4.5, 4], [-9.6, 1.3, 0.35, -0.2, 0.06, 4, 3.5],
    [-10.2, 0.5, 0.3, -0.1, 0.1, 3, 3],
  ], 30, 32)));
  // Tomas rectangulares inclinadas bajo el centroplano y góndolas hasta las toberas.
  toma(g, p, 'flanker-gondola', [[4.3, 0.55, -0.22, -1.22, -0.72, 9, 9], [3.5, 0.6, -0.18, -1.3, -0.74, 8, 8], [0, 0.62, -0.18, -1.2, -0.7, 5, 5],
    [-5.0, 0.6, -0.18, -1.0, -0.6, 3, 3], [-8.6, 0.58, -0.14, -0.95, -0.55, 2.2, 2.2]], 1.35, 26, 28, 0.35);
  // Vigas de cola exteriores (llevan derivas y estabilizadores).
  cuerpo(g, p, loft('flanker-viga', [[-2.0, 0.03, 0.04, -0.03, 0], [-4.0, 0.3, 0.28, -0.24, 0], [-9.2, 0.28, 0.26, -0.24, 0],
    [-10.0, 0.08, 0.08, -0.06, 0]], 18, 16), 2.3);
  // LERX curvo y ala de 42° con las puntas cortadas.
  alas(g, superficie('flanker-lerx', [[0.75, 6.4, 5.4, 0.12, 0.03], [1.7, 3.7, 3.2, 0.1, 0.03], [2.9, 1.5, 1.4, 0.06, 0.03]], 8), p);
  const ala = alas(g, superficie('flanker-ala', [[1.8, 1.7, 6.6, 0.08, 0.045], [3.0, 0.6, 5.3, 0.06, 0.043], [7.2, -3.25, 1.75, 0.0, 0.035]]), p);
  alas(g, superficie('flanker-estab', [[2.3, -7.0, 3.2, -0.04, 0.04], [6.4, -9.6, 1.25, -0.06, 0.035]], 10), p);
  const deriva = superficie('flanker-deriva', [[0, -4.4, 3.8, 0, 0.045], [3.5, -7.4, 1.7, 0, 0.035]], 10);
  const aletas = derivas(g, deriva, p, 2.3, 0, 0.22, 0);
  // Remates dieléctricos oscuros en lo alto de las derivas y aletas ventrales.
  for (const s of [-1, 1]) caja(g, std('#30353A', 0.6, 0.1), 0.1, 1.5, 0.22, s * 2.3, -8.15, 3.75);
  derivas(g, superficie('flanker-ventral', [[0, -5.2, 1.8, 0, 0.05], [0.9, -6.2, 1.0, 0, 0.04]], 6), p, 2.3, 0, -0.2, Math.PI - 0.08);
  if (biplaza && !j16) alas(g, superficie('su30-canard', [[0.8, 5.0, 1.9, 0.32, 0.035], [2.9, 3.85, 0.85, 0.32, 0.03]], 8), p);
  for (const s of [-1, 1]) tobera(g, k, s * 1.35, -8.6, -0.55, 0.58, 1.0, biplaza ? 0 : 0.03);
  // Cabina: burbuja con marco del parabrisas y, en el Su-30, dos pilotos en tándem con arco intermedio.
  cabina(g, k, biplaza
    ? [[8.55, 0.04, 0.04], [7.7, 0.44, 0.4], [6.4, 0.56, 0.62], [4.0, 0.56, 0.64], [2.9, 0.38, 0.45], [2.0, 0.08, 0.1]]
    : [[8.55, 0.04, 0.04], [7.7, 0.44, 0.4], [6.4, 0.56, 0.62], [5.0, 0.52, 0.6], [3.8, 0.24, 0.3]],
  0.6, '#33424D', biplaza ? [7.55, 5.0] : [7.55], biplaza ? [6.3, 4.0] : [6.0], std('#4A535B', 0.5, 0.3));
  esfera(g, vidrio('#2B3036'), 0.17, 0.3, 8.75, 0.55, 1, 1, 0.8);
  barra(g, std('#3A3F44', 0.4, 0.6), v(0, 10.95, 0), v(0, 11.9, 0), 0.03);
  // Puntas: contramedidas (Su-35) o raíles con R-73 (Su-30). Armamento: R-77 bajo las tomas, R-27 y R-73 bajo el ala.
  if (!biplaza) for (const s of [-1, 1]) poner(g, torno('flanker-cme', [[-3.0, 0.02], [-2.8, 0.15], [-0.4, 0.15], [0, 0.02]], 14),
    std('#3A3F44', 0.5, 0.2), s * 7.3, -2.2, 0);
  else for (const s of [-1, 1]) misil(g, j16 ? 'pl10' : 'r73', s * 7.3, -2.5, 0.05, 0);
  if (j16) for (const s of [-1, 1]) {
    misil(g, 'pl15', s * 1.35, 1.5, -1.22, 0.12);
    misil(g, 'pl15', s * 4.2, -0.4, -0.08, 0.3);
    misil(g, 'pl10', s * 5.8, -1.7, -0.06, 0.25);
  }
  else for (const s of [-1, 1]) {
    misil(g, 'r77', s * 1.35, 1.5, -1.22, 0.12);
    misil(g, 'r27', s * 4.2, -0.4, -0.08, 0.3);
    misil(g, 'r73', s * 5.8, -1.7, -0.06, 0.25);
  }
  lucesPunta(g, 7.1, -3.9, 0.05);
  const [xi, zi] = enDeriva(2.3, 0.22, 0, 1.9);
  insignias(g, aletas, p, xi + 0.06, -6.6, zi, 1.0, 'lado', 0, true);
  insignias(g, ala.arriba, p, 5.5, -2.6, 0.12, 1.1, 'arriba');
  numeros(g, piel, p, j16 ? '61' : biplaza ? '24' : '07', 0.8, 7.9, -0.1, 0.5);
  return normalizar(g, 21.9);
};

/**
 * MiG-29 (Fulcrum, 9.12/9.13 y derivados): 17,32 × 11,36 × 4,73 m (fuente: RSK MiG). Derivas dobles algo abiertas
 * sobre las góndolas, LERX grandes con las rejillas de las tomas auxiliares, tomas en cuña bajo los LERX, morro con la
 * bola IRST delante del parabrisas, burbuja de cabina con marco y depósito ventral entre las tomas.
 */
const mig29 = (pais?: string) => {
  const p = pinturas(elegir(pais, ESQ.migRus, {RUS: ESQ.migRus, PRK: ESQ.prk, IND: ESQ.ind, DZA: ESQ.dza, POL: ESQ.pol, UKR: ESQ.ukr,
    EGY: ESQ.egy, IRN: con(ESQ.migRus, 'irn')}, {SYR: 'syr', SRB: 'srb', PER: 'per', KAZ: 'kaz', MMR: 'mmr', BLR: 'blr'}));
  const g = new THREE.Group();
  const {mallas: piel} = fuselaje(g, p, 'mig29', [
    [8.7, 0.01, 0.02, -0.02, -0.03, 2, 2], [8.0, 0.25, 0.2, -0.26, -0.04, 2.2, 2.2], [6.6, 0.5, 0.44, -0.48, -0.05, 2.3, 2.3],
    [5.0, 0.62, 0.62, -0.55, -0.04, 2.4, 2.5], [3.4, 0.66, 0.86, -0.5, 0, 2.5, 2.8], [1.2, 0.62, 0.84, -0.4, 0, 2.5, 3],
    [-2.0, 0.56, 0.68, -0.3, 0.04, 2.5, 3], [-6.0, 0.4, 0.45, -0.16, 0.08, 2.5, 3], [-8.1, 0.18, 0.24, 0.0, 0.1, 2.3, 2.3],
  ], 6.6, 40, 32);
  piel.push(...cuerpo(g, p, loft('mig29-centro', [
    [4.9, 0.5, 0.4, -0.3, -0.08, 3, 3], [2.5, 1.75, 0.46, -0.3, -0.02, 4.5, 4], [-3.0, 1.95, 0.42, -0.28, 0, 4.5, 4],
    [-6.4, 1.6, 0.36, -0.2, 0.04, 4.5, 4], [-7.5, 0.9, 0.3, -0.14, 0.06, 4, 3],
  ], 26, 32)));
  toma(g, p, 'mig29-toma', [[3.3, 0.44, -0.22, -1.08, -0.65, 9, 9], [2.6, 0.5, -0.16, -1.14, -0.66, 7, 7], [-2.0, 0.52, -0.14, -1.0, -0.56, 3.5, 3.5],
    [-6.7, 0.46, -0.12, -0.82, -0.48, 2.2, 2.2]], 1.25, 24, 28, 0.3);
  // LERX con las cinco rejillas de las tomas auxiliares sobre cada uno.
  const lerx = alas(g, superficie('mig29-lerx', [[0.55, 5.1, 4.8, 0.06, 0.03], [1.9, 2.4, 2.6, 0.03, 0.03], [3.1, 0.75, 1.3, 0.0, 0.03]], 8), p);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) caja(g, std('#23272B', 0.8, 0.1), 0.42, 0.07, 0.03, s * 1.25, 2.2 - i * 0.16, 0.11);
  const ala = alas(g, superficie('mig29-ala', [[1.8, 1.2, 5.0, 0.0, 0.045], [5.68, -2.35, 1.45, -0.1, 0.035]]), p);
  alas(g, superficie('mig29-estab', [[1.3, -4.9, 2.7, -0.08, 0.04], [3.9, -7.0, 1.05, -0.12, 0.035]], 10), p);
  const cant = 0.11;
  const aletas = derivas(g, superficie('mig29-deriva', [[0, -2.9, 3.4, 0, 0.045], [2.75, -5.6, 1.35, 0, 0.035]], 10), p, 1.55, 0, 0.3, cant);
  for (const s of [-1, 1]) tobera(g, 'mig29', s * 1.25, -6.7, -0.48, 0.46, 0.85);
  cabina(g, 'mig29', [[6.35, 0.04, 0.04], [5.5, 0.42, 0.38], [4.3, 0.53, 0.6], [3.1, 0.46, 0.55], [2.2, 0.14, 0.16]], 0.56, '#2F3E48',
    [5.4], [4.2], std('#4A535B', 0.5, 0.3));
  esfera(g, vidrio('#2B3036'), 0.15, 0.25, 6.5, 0.5, 1, 1, 0.8);
  barra(g, std('#3A3F44', 0.4, 0.6), v(0, 8.65, 0), v(0, 9.6, 0), 0.03);
  for (const s of [-1, 1]) {
    misil(g, 'r27', s * 3.0, 0.2, -0.04, 0.3);
    misil(g, 'r73', s * 4.4, -0.9, -0.08, 0.25);
  }
  misil(g, 'deposito', 0, 2.0, -0.55, 0.15);
  lucesPunta(g, 5.6, -2.9, -0.06);
  const [xi, zi] = enDeriva(1.55, 0.3, cant, 1.4);
  insignias(g, aletas, p, xi + 0.08, -4.6, zi, 0.85, 'lado', -cant, true);
  insignias(g, ala.arriba, p, 4.2, -1.6, 0.0, 0.9, 'arriba');
  void lerx;
  numeros(g, piel, p, '33', 0.6, 5.0, -0.12, 0.42);
  return normalizar(g, 17.32);
};

/**
 * Tu-160 (Blackjack): 54,1 m de largo, 55,7 m de envergadura abierta (20°) y 35,6 m plegada (65°), 13,1 m de alto
 * (fuente: Tupolev/UAC). Aquí con las alas a 35°. Fuselaje fundido con el gran guante fijo, dos góndolas dobles bajo
 * el guante con tomas rectangulares partidas, deriva enorme con la parte alta enteramente móvil y estabilizadores a
 * media altura. Blanco antidestello entero.
 */
const tu160 = (pais?: string) => {
  const p = pinturas(elegir(pais, ESQ.tu160, {}));
  const g = new THREE.Group();
  const {mallas: piel} = fuselaje(g, p, 'tu160', [
    [27.0, 0.02, 0.03, -0.03, -0.1, 2, 2], [25.4, 0.65, 0.5, -0.65, -0.1, 2.1, 2.1], [22.4, 1.3, 1.25, -1.2, -0.05, 2.2, 2.2],
    [19.0, 1.55, 1.7, -1.32, 0, 2.3, 2.3], [14.0, 1.7, 1.75, -1.35, 0, 2.3, 2.4], [5.0, 1.8, 1.6, -1.25, 0, 2.4, 2.6],
    [-8.0, 1.6, 1.45, -1.05, 0.05, 2.4, 2.6], [-18.0, 1.05, 1.05, -0.65, 0.1, 2.3, 2.4], [-25.0, 0.6, 0.7, -0.3, 0.12, 2.2, 2.2],
    [-27.0, 0.25, 0.3, -0.08, 0.12, 2, 2],
  ], 24.6, 52, 32);
  // Guante fijo (perfil grueso) y su carenado de raíz.
  const guante = alas(g, superficie('tu160-guante', [[1.2, 16.5, 27.0, -0.1, 0.06], [3.5, 9.0, 18.0, -0.1, 0.065], [6.8, 2.8, 9.5, -0.15, 0.08]], 12), p);
  piel.push(...guante.arriba);
  // Góndolas dobles bajo el guante: toma rectangular con tabique central, dos toberas cada una.
  toma(g, p, 'tu160-gondola', [[4.0, 1.5, -0.55, -2.3, -1.45, 9, 9], [2.8, 1.62, -0.5, -2.45, -1.5, 7, 7], [-6.0, 1.65, -0.5, -2.45, -1.5, 5, 5],
    [-12.0, 1.6, -0.55, -2.3, -1.42, 3.5, 3.5], [-15.2, 1.5, -0.6, -2.2, -1.4, 3, 3]], 4.7, 26, 28, 0.6);
  for (const s of [-1, 1]) {
    caja(g, std('#D9DCDC', 0.5, 0.1), 0.08, 1.4, 1.7, s * 4.7, 3.55, -1.5);
    for (const d of [-0.78, 0.78]) tobera(g, 'tu160', s * 4.7 + d, -15.2, -1.42, 0.68, 1.6);
  }
  // Ala exterior de flecha variable: pivote en el borde del guante.
  const delta = (35 - 20) * (Math.PI / 180);
  const exterior = alaPivotante(g, superficie('tu160-ala', [[0, 2.2, 6.2, 0, 0.06], [3, 1.2, 5.2, 0, 0.055], [21.0, -5.3, 2.2, -0.05, 0.045]], 12),
    p, 6.6, 0.2, -0.15, delta);
  // Deriva con la parte superior móvil (junta marcada) y estabilizadores enteros a media altura.
  const deriva = superficie('tu160-deriva', [[0, -14.0, 12.5, 0, 0.05], [3.2, -17.6, 8.6, 0, 0.045], [6.8, -22.6, 4.6, 0, 0.04]], 12);
  const aleta = derivas(g, deriva, p, 0, 0, 0.8, 0);
  caja(g, std('#B8BDBE', 0.5, 0.1), 0.62, 9.5, 0.06, 0, -19.4, 3.95);
  alas(g, superficie('tu160-estab', [[0.25, -19.2, 7.6, 0, 0.05], [6.6, -24.4, 2.8, 0, 0.04]], 10), p, 0, 0, 3.0);
  // Cabina de cuatro tripulantes: parabrisas de paneles con marcos gruesos.
  cabina(g, 'tu160', [[21.6, 0.15, 0.05], [20.6, 0.95, 0.45], [18.6, 1.2, 0.62], [17.2, 1.0, 0.5], [16.4, 0.3, 0.12]], 1.32, '#26323A',
    [20.9, 20.2, 19.4, 18.4], [], std('#C9CDCE', 0.5, 0.1));
  // Sonda de reabastecimiento retraída (tapa) y cono de cola con antenas.
  caja(g, std('#3A3F44', 0.5, 0.3), 0.3, 2.2, 0.08, 0, 23.4, 1.08);
  poner(g, torno('tu160-cola', [[-29.2, 0.02], [-28.6, 0.22], [-27.0, 0.3]], 14), std('#C9CDCE', 0.5, 0.1), 0, 0, 0.12);
  lucesPunta(g, ...puntaPivotada(6.6, 0.2, 21.0, -5.3 - 1.1, delta), -0.2);
  insignias(g, aleta, p, 0.06, -21.5, 6.2, 2.4, 'lado');
  numeros(g, piel, p, '11', 1.6, 18.0, -0.2, 0.9);
  void exterior;
  return normalizar(g, 54.1);
};

// ══ CHINA ════════════════════════════════════════════════════════════════════════

/**
 * J-20 (Mighty Dragon): ~20,4 m de largo, ~13 m de envergadura, ~4,45 m de alto (cifras no oficiales; estimaciones
 * de fotos, ±0,5 m). Morro de cantos vivos, canards enteros con diedro, LERX, ala en delta, tomas laterales DSI
 * tras la cabina, derivas enteramente móviles inclinadas, aletas ventrales abiertas y toberas juntas con el cono de
 * cola entre ellas. Cabina dorada sin marcos salvo uno. Gris oscuro furtivo.
 */
const j20 = (pais?: string) => {
  const p = pinturas(elegir(pais, ESQ.j20, {}));
  const g = new THREE.Group();
  const {mallas: piel} = fuselaje(g, p, 'j20', [
    [10.3, 0.01, 0.02, -0.02, -0.02, 2, 2], [9.6, 0.25, 0.17, -0.22, -0.06, 3, 2.6], [8.0, 0.56, 0.44, -0.46, -0.09, 3.6, 3.2],
    [6.2, 0.78, 0.66, -0.58, -0.11, 3.6, 3.4], [4.5, 0.9, 0.8, -0.62, -0.12, 3.6, 3.6], [2.0, 1.15, 0.86, -0.65, -0.1, 3.8, 3.8],
    [-2.0, 1.35, 0.8, -0.65, -0.06, 4, 4], [-6.0, 1.35, 0.72, -0.6, -0.02, 4, 4], [-8.8, 1.2, 0.6, -0.55, 0, 3.6, 3.6],
    [-10.0, 1.05, 0.5, -0.5, 0, 3.2, 3.2],
  ], 8.0, 44, 36);
  piel.push(...toma(g, p, 'j20-toma', [[4.5, 0.4, 0.45, -0.55, -0.05, 5, 5], [3.2, 0.55, 0.55, -0.6, 0, 4, 4], [-1.0, 0.5, 0.5, -0.6, 0, 3.6, 3.6],
    [-6.0, 0.34, 0.3, -0.45, 0, 3, 3], [-8.0, 0.04, 0.05, -0.05, 0, 2, 2]], 1.2, 26, 28, 0.3, false));
  // Joroba DSI (protuberancia sobre la boca) en la cara interior de cada toma.
  for (const s of [-1, 1]) esfera(g, p.piel, 0.32, s * 1.05, 3.9, 0.1, 0.55, 1.4, 1.2);
  alas(g, superficie('j20-canard', [[1.0, 3.4, 2.9, 0.15, 0.035], [4.1, 1.4, 1.15, 0.45, 0.03]], 8), p);
  alas(g, superficie('j20-lerx', [[1.2, 1.6, 3.6, 0.0, 0.03], [2.7, -0.5, 1.7, -0.02, 0.03]], 8), p);
  const ala = alas(g, superficie('j20-ala', [[1.3, 0.2, 9.0, -0.05, 0.04], [6.5, -5.0, 2.1, -0.12, 0.03]]), p);
  const cant = 0.48;
  const aletas = derivas(g, superficie('j20-deriva', [[0, -5.4, 3.5, 0, 0.04], [2.2, -7.5, 1.6, 0, 0.032]], 10), p, 1.15, 0, 0.55, cant);
  derivas(g, superficie('j20-ventral', [[0, -6.3, 2.2, 0, 0.04], [0.9, -7.4, 1.1, 0, 0.035]], 6), p, 0.95, 0, -0.5, Math.PI - 0.5);
  for (const s of [-1, 1]) tobera(g, 'j20', s * 0.62, -10.0, -0.02, 0.5, 0.95);
  poner(g, torno('j20-cono', [[-11.3, 0.03], [-10.6, 0.2], [-9.8, 0.3]], 14), p.piel, 0, 0, 0.02);
  cabina(g, 'j20', [[8.4, 0.04, 0.04], [7.4, 0.42, 0.38], [6.2, 0.55, 0.6], [4.8, 0.45, 0.5], [3.6, 0.15, 0.18]], 0.62, '#8A7440', [7.1], [5.9],
    std('#3A4048', 0.5, 0.3));
  // EOTS facetado bajo el morro.
  esfera(g, vidrio('#3A3020'), 0.16, 0, 8.5, -0.46, 1, 1.6, 0.7);
  lucesPunta(g, 6.45, -5.9, -0.12);
  const [xi, zi] = enDeriva(1.15, 0.55, cant, 1.2);
  insignias(g, aletas, p, xi + 0.05, -6.6, zi, 0.75, 'lado', -cant, true);
  insignias(g, ala.arriba, p, 4.8, -4.0, 0.0, 0.85, 'arriba');
  numeros(g, piel, p, '78271', 0.75, 6.8, -0.05, 0.3);
  return normalizar(g, 20.4);
};

/**
 * J-10C (Vigorous Dragon): 16,9 × 9,75 × 5,43 m (fuente: AVIC, cifras públicas). Monomotor canard-delta: toma DSI
 * ventral bajo la cabina, canards cerca de la toma, delta de doble flecha, deriva única alta y dos aletas ventrales.
 */
const j10 = (pais?: string) => {
  const p = pinturas(elegir(pais, ESQ.chnClaro, {CHN: ESQ.chnClaro, PAK: ESQ.pak}));
  const g = new THREE.Group();
  const {mallas: piel} = fuselaje(g, p, 'j10', [
    [8.45, 0.01, 0.02, -0.02, -0.02, 2, 2], [7.8, 0.25, 0.22, -0.26, -0.04, 2.3, 2.3], [6.4, 0.48, 0.45, -0.46, -0.02, 2.4, 2.4],
    [4.8, 0.58, 0.62, -0.5, 0, 2.5, 2.5], [3.0, 0.62, 0.8, -0.5, 0, 2.6, 2.6], [0, 0.68, 0.72, -0.55, 0, 2.6, 2.6],
    [-4.0, 0.65, 0.62, -0.6, 0, 2.5, 2.5], [-7.4, 0.55, 0.5, -0.5, 0, 2.3, 2.3],
  ], 6.4, 40, 32);
  piel.push(...toma(g, p, 'j10-toma', [[4.4, 0.55, -0.3, -1.25, -0.82, 6, 6], [3.6, 0.62, -0.25, -1.32, -0.82, 5, 5], [0, 0.6, -0.3, -1.2, -0.75, 4, 4],
    [-3.5, 0.5, -0.4, -0.9, -0.6, 3, 3], [-5.2, 0.1, -0.5, -0.62, -0.56, 2, 2]], 0, 24, 28, 0.3));
  esfera(g, p.vientre, 0.34, 0, 4.0, -0.4, 1.3, 1.3, 0.7); // joroba DSI
  alas(g, superficie('j10-canard', [[0.45, 3.6, 1.9, -0.05, 0.035], [2.55, 2.25, 0.8, 0.05, 0.03]], 8), p);
  const ala = alas(g, superficie('j10-ala', [[0.55, 1.5, 7.7, -0.12, 0.04], [2.5, -1.2, 5.0, -0.14, 0.04], [4.88, -3.6, 2.0, -0.16, 0.035]]), p);
  const aleta = derivas(g, superficie('j10-deriva', [[0, -2.6, 4.3, 0, 0.045], [2.9, -5.7, 1.6, 0, 0.035]], 10), p, 0, 0, 0.55, 0);
  derivas(g, superficie('j10-ventral', [[0, -4.7, 1.9, 0, 0.04], [0.75, -5.6, 1.0, 0, 0.035]], 6), p, 0.5, 0, -0.5, Math.PI - 0.45);
  tobera(g, 'j10', 0, -7.4, 0, 0.5, 1.0);
  cabina(g, 'j10', [[6.9, 0.04, 0.04], [6.1, 0.4, 0.36], [4.9, 0.5, 0.6], [3.5, 0.4, 0.48], [2.6, 0.14, 0.16]], 0.58, '#2F3E48', [6.0], [4.8],
    std('#4A535B', 0.5, 0.3));
  for (const s of [-1, 1]) {
    misil(g, 'pl15', s * 2.0, 0.2, -0.16, 0.25);
    misil(g, 'pl10', s * 3.9, -1.8, -0.17, 0.22);
  }
  lucesPunta(g, 4.85, -4.6, -0.16);
  insignias(g, aleta, p, 0.05, -4.3, 2.0, 0.9, 'lado');
  insignias(g, ala.arriba, p, 3.3, -2.8, -0.1, 0.9, 'arriba');
  numeros(g, piel, p, pais === 'PAK' ? '23' : '61', 0.55, 5.6, -0.15, 0.36);
  return normalizar(g, 16.9);
};

/**
 * J-35 / FC-31 (Gyrfalcon): ~17,3 × 11,5 × 4,8 m (cifras de AVIC para el FC-31; el J-35 naval y el J-35A pueden
 * diferir ±0,5 m). Bimotor furtivo de ala trapezoidal: morro de cantos, tomas DSI laterales, derivas inclinadas,
 * estabilizadores enteros y toberas juntas.
 */
const j35 = (pais?: string) => {
  const p = pinturas(elegir(pais, ESQ.chnClaro, {CHN: ESQ.chnClaro, PAK: ESQ.pak}));
  const g = new THREE.Group();
  const {mallas: piel} = fuselaje(g, p, 'j35', [
    [8.65, 0.01, 0.02, -0.02, -0.02, 2, 2], [8.0, 0.24, 0.17, -0.22, -0.05, 3, 2.6], [6.6, 0.55, 0.45, -0.45, -0.08, 3.4, 3],
    [5.0, 0.75, 0.65, -0.55, -0.1, 3.4, 3.2], [3.0, 1.1, 0.76, -0.6, -0.1, 3.6, 3.4], [0, 1.6, 0.78, -0.6, -0.05, 4, 3.6],
    [-4.0, 1.6, 0.68, -0.55, 0, 4, 3.6], [-7.2, 1.1, 0.5, -0.45, 0, 3.5, 3], [-8.2, 0.9, 0.4, -0.4, 0, 3, 3],
  ], 6.6, 42, 36);
  piel.push(...toma(g, p, 'j35-toma', [[3.6, 0.36, 0.4, -0.5, -0.05, 5, 5], [2.5, 0.5, 0.45, -0.55, 0, 4, 4], [-1.0, 0.45, 0.4, -0.55, 0, 3.5, 3.5],
    [-3.2, 0.05, 0.05, -0.05, 0, 2, 2]], 1.25, 22, 28, 0.3, false));
  for (const s of [-1, 1]) esfera(g, p.piel, 0.28, s * 1.08, 3.0, 0.08, 0.5, 1.3, 1.1);
  const ala = alas(g, superficie('j35-ala', [[1.4, 0.6, 5.7, -0.05, 0.04], [5.75, -2.6, 1.5, -0.1, 0.035]]), p);
  alas(g, superficie('j35-estab', [[1.0, -4.8, 3.0, -0.12, 0.04], [4.2, -6.8, 1.3, -0.12, 0.035]], 10), p);
  const cant = 0.42;
  const aletas = derivas(g, superficie('j35-deriva', [[0, -3.0, 3.2, 0, 0.04], [2.3, -5.0, 1.4, 0, 0.032]], 10), p, 1.1, 0, 0.5, cant);
  for (const s of [-1, 1]) tobera(g, 'j35', s * 0.56, -8.2, -0.02, 0.45, 0.85);
  cabina(g, 'j35', [[7.0, 0.04, 0.04], [6.2, 0.4, 0.35], [5.0, 0.5, 0.55], [3.8, 0.4, 0.46], [2.8, 0.12, 0.15]], 0.56, '#8A7440', [6.0], [4.9],
    std('#3A4048', 0.5, 0.3));
  esfera(g, vidrio('#3A3020'), 0.13, 0, 7.0, -0.42, 1, 1.5, 0.7);
  lucesPunta(g, 5.7, -3.4, -0.1);
  const [xi, zi] = enDeriva(1.1, 0.5, cant, 1.2);
  insignias(g, aletas, p, xi + 0.05, -4.1, zi, 0.7, 'lado', -cant, true);
  insignias(g, ala.arriba, p, 4.2, -1.9, 0.0, 0.8, 'arriba');
  numeros(g, piel, p, '35001', 0.68, 5.6, -0.1, 0.28);
  return normalizar(g, 17.3);
};

/**
 * H-6K: 34,8 × 33,0 × 10,36 m (medidas del Tu-16/H-6 de base; el H-6K mantiene la célula). Morro macizo de radar
 * (sin acristalar, a diferencia del H-6 original), cabina escalonada, ala en flecha de 35° con diedro negativo,
 * turbofanes D-30KP-2 en las raíces con tomas agrandadas, carenados del tren detrás del ala y seis pilones con
 * misiles de crucero CJ-20/KD-20.
 */
const h6k = (pais?: string) => {
  const p = pinturas(elegir(pais, ESQ.h6, {}));
  const g = new THREE.Group();
  const {mallas: piel} = fuselaje(g, p, 'h6k', [
    [17.4, 0.03, 0.03, -0.03, -0.2, 2, 2], [16.4, 0.75, 0.6, -0.75, -0.15, 2, 2], [14.4, 1.25, 1.2, -1.2, -0.05, 2, 2],
    [11.8, 1.4, 1.65, -1.35, 0, 2, 2.1], [9.5, 1.45, 1.55, -1.4, 0, 2, 2.1], [-6.0, 1.4, 1.42, -1.35, 0, 2, 2.1],
    [-12.0, 1.1, 1.1, -0.95, 0.1, 2, 2], [-16.5, 0.55, 0.62, -0.35, 0.2, 2, 2], [-17.4, 0.3, 0.38, -0.08, 0.25, 2, 2],
  ], 14.9, 46, 32);
  const ala = alas(g, superficie('h6k-ala', [[1.3, 4.6, 7.8, -0.45, 0.12], [4.6, 2.4, 6.2, -0.55, 0.11], [16.5, -6.6, 2.5, -1.25, 0.08]]), p);
  toma(g, p, 'h6k-gondola', [[5.9, 0.85, 0.42, -1.02, -0.25, 2.2, 2.2], [4.6, 1.05, 0.62, -1.15, -0.25, 2.2, 2.2], [-4.0, 1.0, 0.55, -1.05, -0.25, 2.2, 2.2],
    [-5.6, 0.7, 0.38, -0.76, -0.2, 2.1, 2.1]], 2.65, 24, 28, 0.4, false);
  // Toberas justo detrás del borde de salida, como en el Tu-16/H-6 (no en góndolas largas).
  for (const s of [-1, 1]) tobera(g, 'h6k', s * 2.65, -5.6, -0.2, 0.62, 0.7);
  cuerpo(g, p, loft('h6k-tren', [[-0.5, 0.05, 0.0, -0.05, -0.02], [-1.8, 0.52, 0.15, -0.72, -0.25], [-7.5, 0.5, 0.15, -0.62, -0.25],
    [-10.6, 0.06, -0.02, -0.2, -0.12]], 18, 20), 6.4, true).forEach((m) => (m.position.z = -0.95));
  const deriva = superficie('h6k-deriva', [[0, -9.4, 7.2, 0, 0.08], [5.2, -15.7, 2.7, 0, 0.06]], 12);
  const aleta = derivas(g, deriva, p, 0, 0, 1.1, 0);
  alas(g, superficie('h6k-estab', [[0.4, -12.3, 4.5, 0, 0.07], [5.5, -15.9, 1.8, 0.2, 0.06]], 10), p, 0, 0, 0.55);
  cabina(g, 'h6k', [[13.9, 0.2, 0.06], [12.9, 0.95, 0.5], [11.4, 1.05, 0.55], [10.2, 0.6, 0.3]], 1.3, '#26323A', [13.3, 12.6, 11.9], [],
    std('#9EA6AC', 0.5, 0.2));
  for (const s of [-1, 1]) for (const [x, yy] of [[4.6, 3.4], [7.6, 1.2], [10.6, -1.0]]) misil(g, 'crucero', s * x, yy, -0.6 - x * 0.04, 0.35);
  poner(g, torno('h6k-cola', [[-18.6, 0.05], [-18.0, 0.28], [-17.2, 0.38]], 14), std('#3A3F44', 0.5, 0.2), 0, 0, 0.25);
  lucesPunta(g, 16.4, -7.5, -1.2);
  insignias(g, aleta, p, 0.1, -12.9, 3.6, 1.6, 'lado');
  insignias(g, ala.arriba, p, 12.5, -3.4, -0.75, 1.8, 'arriba');
  numeros(g, piel, p, '20017', 1.45, 13.4, 0.2, 0.55);
  return normalizar(g, 34.8);
};

// ══ PAKISTÁN, INDIA E IRÁN ═══════════════════════════════════════════════════════

/**
 * JF-17 Thunder (Bloque II/III): 14,93 × 9,45 × 4,77 m (fuente: PAC Kamra). Monomotor con tomas DSI laterales,
 * LERX, ala trapezoidal media con raíles en las puntas, estabilizadores enteros bajos, deriva con carenado en la punta
 * y aletas ventrales.
 */
const jf17 = (pais?: string) => {
  const p = pinturas(elegir(pais, ESQ.pak, {PAK: ESQ.pak}, {MMR: 'mmr', NGA: 'nga', AZE: 'aze'}));
  const g = new THREE.Group();
  const {mallas: piel} = fuselaje(g, p, 'jf17', [
    [7.45, 0.01, 0.02, -0.02, -0.02, 2, 2], [6.8, 0.24, 0.2, -0.24, -0.04, 2.2, 2.2], [5.5, 0.48, 0.42, -0.45, -0.04, 2.4, 2.4],
    [4.0, 0.58, 0.62, -0.5, 0, 2.5, 2.5], [2.0, 0.62, 0.76, -0.55, 0, 2.6, 2.6], [-1.0, 0.7, 0.66, -0.6, 0, 2.6, 2.6],
    [-5.0, 0.6, 0.55, -0.55, 0, 2.5, 2.5], [-7.1, 0.48, 0.48, -0.45, 0, 2.3, 2.3],
  ], 5.5, 38, 32);
  piel.push(...toma(g, p, 'jf17-toma', [[2.6, 0.32, 0.25, -0.58, -0.15, 5, 5], [1.8, 0.4, 0.3, -0.62, -0.15, 4, 4], [-2.0, 0.38, 0.3, -0.56, -0.1, 3, 3],
    [-4.2, 0.05, 0.04, -0.06, -0.02, 2, 2]], 0.88, 22, 24, 0.3, false));
  for (const s of [-1, 1]) esfera(g, p.piel, 0.2, s * 0.62, 2.3, -0.12, 0.6, 1.4, 1.1);
  alas(g, superficie('jf17-lerx', [[0.6, 3.0, 3.4, 0.08, 0.03], [1.6, 0.5, 1.3, 0.04, 0.03]], 8), p);
  const ala = alas(g, superficie('jf17-ala', [[0.8, 0.5, 4.2, 0.0, 0.045], [4.3, -2.2, 1.3, -0.05, 0.035]]), p);
  alas(g, superficie('jf17-estab', [[0.6, -5.0, 2.2, -0.35, 0.04], [2.85, -6.4, 1.0, -0.42, 0.035]], 10), p);
  const aleta = derivas(g, superficie('jf17-deriva', [[0, -2.6, 3.7, 0, 0.045], [2.5, -5.1, 1.5, 0, 0.035]], 10), p, 0, 0, 0.5, 0);
  poner(g, torno('jf17-punta', [[-6.9, 0.02], [-6.6, 0.12], [-5.0, 0.13], [-4.7, 0.02]], 12), std('#30353A', 0.6, 0.1), 0, 0, 3.0);
  derivas(g, superficie('jf17-ventral', [[0, -4.6, 1.5, 0, 0.04], [0.6, -5.3, 0.8, 0, 0.035]], 6), p, 0.42, 0, -0.45, Math.PI - 0.5);
  tobera(g, 'jf17', 0, -7.1, 0, 0.46, 0.85);
  cabina(g, 'jf17', [[5.9, 0.04, 0.04], [5.1, 0.38, 0.33], [3.9, 0.48, 0.55], [2.6, 0.38, 0.42], [1.8, 0.12, 0.12]], 0.56, '#2F3E48', [5.0], [3.8],
    std('#4A535B', 0.5, 0.3));
  barra(g, std('#3A3F44', 0.4, 0.6), v(0, 7.4, 0), v(0, 8.2, 0), 0.025);
  for (const s of [-1, 1]) misil(g, 'aim9', s * 4.45, -1.8, 0.0, 0);
  misil(g, 'deposito', 0, 1.6, -0.6, 0.12);
  lucesPunta(g, 4.3, -3.2, -0.05);
  insignias(g, aleta, p, 0.05, -4.0, 1.9, 0.8, 'lado');
  insignias(g, ala.arriba, p, 3.0, -1.5, 0.0, 0.75, 'arriba');
  numeros(g, piel, p, '18-117', 0.5, 4.4, -0.15, 0.3);
  return normalizar(g, 14.93);
};

/**
 * HAL Tejas (LCA Mk1/Mk1A): 13,2 × 8,2 × 4,4 m (fuente: HAL/ADA). Delta compuesto sin cola horizontal (raíz de 62°,
 * tramo exterior de 50°), tomas laterales bajo la raíz del ala, deriva única y cabina de burbuja.
 */
const tejas = (pais?: string) => {
  const p = pinturas(elegir(pais, ESQ.indClaro, {IND: ESQ.indClaro}));
  const g = new THREE.Group();
  const {mallas: piel} = fuselaje(g, p, 'tejas', [
    [6.6, 0.01, 0.02, -0.02, -0.02, 2, 2], [6.0, 0.22, 0.2, -0.22, -0.03, 2.2, 2.2], [4.8, 0.45, 0.4, -0.42, -0.03, 2.4, 2.4],
    [3.4, 0.55, 0.6, -0.48, 0, 2.5, 2.5], [1.5, 0.58, 0.72, -0.5, 0, 2.6, 2.6], [-2.0, 0.62, 0.6, -0.55, 0, 2.6, 2.6],
    [-5.0, 0.5, 0.5, -0.45, 0, 2.5, 2.5], [-6.2, 0.45, 0.45, -0.42, 0, 2.3, 2.3],
  ], 4.8, 38, 32);
  piel.push(...toma(g, p, 'tejas-toma', [[1.7, 0.3, -0.05, -0.65, -0.35, 5, 5], [0.9, 0.36, 0.0, -0.7, -0.35, 4, 4], [-2.0, 0.32, 0.05, -0.6, -0.3, 3, 3],
    [-3.6, 0.05, -0.2, -0.3, -0.25, 2, 2]], 0.72, 22, 24, 0.3));
  const ala = alas(g, superficie('tejas-ala', [[0.5, 1.7, 7.8, 0.0, 0.04], [1.6, 0.0, 6.2, -0.02, 0.04], [4.1, -3.2, 2.9, -0.06, 0.035]]), p);
  const aleta = derivas(g, superficie('tejas-deriva', [[0, -2.0, 3.6, 0, 0.045], [2.5, -4.9, 1.2, 0, 0.035]], 10), p, 0, 0, 0.5, 0);
  tobera(g, 'tejas', 0, -6.2, 0, 0.45, 0.8);
  cabina(g, 'tejas', [[5.0, 0.04, 0.04], [4.3, 0.36, 0.32], [3.2, 0.46, 0.55], [2.1, 0.36, 0.42], [1.3, 0.1, 0.1]], 0.55, '#2F3E48', [4.2], [3.1],
    std('#4A535B', 0.5, 0.3));
  barra(g, std('#3A3F44', 0.4, 0.6), v(0, 6.55, 0), v(0, 7.3, 0), 0.025);
  for (const s of [-1, 1]) {
    misil(g, 'r73', s * 3.5, -2.6, -0.1, 0.22);
    misil(g, 'pl15', s * 2.2, -0.9, -0.08, 0.25);
  }
  misil(g, 'deposito', 0, 0.8, -0.55, 0.1);
  lucesPunta(g, 4.05, -6.0, -0.06);
  insignias(g, aleta, p, 0.05, -3.4, 1.8, 0.8, 'lado');
  insignias(g, ala.arriba, p, 2.6, -3.6, 0.04, 0.85, 'arriba');
  numeros(g, piel, p, 'LA5033', 0.5, 4.0, -0.1, 0.26);
  return normalizar(g, 13.2);
};

/**
 * F-14A Tomcat de la Fuerza Aérea iraní: 19,1 m de largo, 19,55 m de envergadura abierta (20°) y 11,65 m plegada
 * (68°), 4,88 m de alto (fuente: Grumman/US Navy). Aquí a 30°. Góndolas muy separadas con tomas rectangulares,
 * «panqueque» plano entre ellas, guantes fijos, cabina en tándem, cápsula TCS bajo el morro, derivas dobles casi
 * verticales, Phoenix bajo el túnel y Sidewinder en los pilones del guante. Desierto de tres tonos («Asia Minor»).
 */
const f14 = (pais?: string) => {
  const p = pinturas(elegir(pais, ESQ.irn, {}));
  const g = new THREE.Group();
  const {mallas: piel} = fuselaje(g, p, 'f14', [
    [9.55, 0.01, 0.02, -0.02, -0.02, 2, 2], [8.8, 0.3, 0.28, -0.3, -0.02, 2.2, 2.2], [7.5, 0.55, 0.52, -0.52, 0, 2.3, 2.3],
    [6.0, 0.68, 0.72, -0.6, 0, 2.5, 2.5], [4.2, 0.75, 0.96, -0.6, 0, 2.5, 2.8], [2.0, 0.75, 0.92, -0.55, 0, 2.5, 3],
    [-2.0, 0.7, 0.66, -0.4, 0.05, 2.5, 3], [-5.0, 0.5, 0.48, -0.28, 0.06, 2.5, 3], [-7.0, 0.2, 0.25, -0.1, 0.06, 2.4, 2.4],
  ], 7.6, 40, 32);
  piel.push(...cuerpo(g, p, loft('f14-panqueque', [
    [3.2, 0.8, 0.5, -0.32, -0.04, 3, 3], [0.5, 2.6, 0.45, -0.32, 0, 5, 4], [-5.0, 2.7, 0.4, -0.3, 0, 5, 4],
    [-8.5, 2.3, 0.3, -0.2, 0, 5, 4], [-9.6, 1.3, 0.18, -0.1, 0.04, 4, 3],
  ], 28, 32)));
  toma(g, p, 'f14-gondola', [[2.6, 0.62, 0.26, -1.05, -0.4, 9, 9], [1.6, 0.7, 0.3, -1.08, -0.4, 6, 6], [-4.0, 0.68, 0.25, -0.95, -0.35, 3, 3],
    [-8.6, 0.58, 0.15, -0.85, -0.35, 2.2, 2.2]], 1.95, 24, 28, 0.35);
  alas(g, superficie('f14-guante', [[0.75, 4.4, 7.6, 0.06, 0.04], [2.0, 1.6, 4.6, 0.06, 0.045], [3.5, -0.3, 2.6, 0.06, 0.05]], 8), p);
  const delta = (30 - 20) * (Math.PI / 180);
  const exterior = alaPivotante(g, superficie('f14-ala', [[0, 1.4, 4.2, 0, 0.05], [6.6, -1.2, 1.7, -0.05, 0.04]]), p, 3.2, -1.0, 0.06, delta);
  alas(g, superficie('f14-estab', [[2.4, -6.3, 3.3, -0.22, 0.04], [5.0, -8.7, 1.4, -0.26, 0.035]], 10), p);
  const cant = 0.09;
  const aletas = derivas(g, superficie('f14-deriva', [[0, -4.2, 3.5, 0, 0.045], [2.6, -6.5, 1.4, 0, 0.035]], 10), p, 1.75, 0, 0.32, cant);
  derivas(g, superficie('f14-ventral', [[0, -5.6, 1.6, 0, 0.04], [0.6, -6.4, 1.0, 0, 0.035]], 6), p, 1.95, 0, -0.95, Math.PI - 0.15);
  for (const s of [-1, 1]) tobera(g, 'f14', s * 1.95, -8.6, -0.35, 0.58, 1.0);
  cabina(g, 'f14', [[6.7, 0.04, 0.04], [5.9, 0.45, 0.4], [4.6, 0.56, 0.62], [2.4, 0.55, 0.6], [1.3, 0.18, 0.2]], 0.62, '#2F3E48', [5.75, 3.55],
    [4.3, 2.55], std('#4A535B', 0.5, 0.3));
  poner(g, torno('f14-tcs', [[7.0, 0.02], [7.15, 0.14], [7.9, 0.15], [8.0, 0.05]], 12), std('#2B3036', 0.3, 0.5), 0, 0, -0.66);
  for (const [x, yy] of [[0.6, 2.2], [-0.6, 2.2], [0.6, -2.6], [-0.6, -2.6]]) misil(g, 'phoenix', x, yy, -0.3, 0.12);
  for (const s of [-1, 1]) misil(g, 'aim9', s * 2.6, 2.4, -0.05, 0.22);
  lucesPunta(g, ...puntaPivotada(3.2, -1.0, 6.6, -1.2 - 0.85, delta), 0.0);
  const [xi, zi] = enDeriva(1.75, 0.32, cant, 1.3);
  insignias(g, aletas, p, xi + 0.07, -5.5, zi, 0.8, 'lado', -cant, true);
  insignias(g, piel, p, 0.75, 0.6, 0.35, 0.65, 'lado');
  numeros(g, piel, p, '3-6024', 0.7, 6.2, -0.2, 0.3);
  void exterior;
  return normalizar(g, 19.1);
};

// ── Catálogo ─────────────────────────────────────────────────────────────────────

/** Cada `crear` estrena sus materiales (así se puede fundir una copia sin tocar a las demás). */
const nueva = (f: (pais?: string) => THREE.Group) => (pais?: string) => {
  const antes = mats;
  mats = new Map();
  try {
    return f(pais);
  } finally {
    mats = antes;
  }
};

export const ARMAS_AVIONES_ORIENTE: Record<string, Arma> = {
  'su-57': {nombre: 'Su-57 (caza furtivo)', tipo: 'avion', origen: 'RUS', paises: ['RUS'], metros: [20.1, 14.1, 4.6], crear: nueva(su57)},
  'su-35': {nombre: 'Su-35 (caza)', tipo: 'avion', origen: 'RUS', paises: ['RUS', 'CHN', 'EGY', 'IRN'], metros: [21.9, 15.3, 5.9],
    crear: nueva(flanker(false))},
  'su-30': {nombre: 'Su-30 (caza biplaza)', tipo: 'avion', origen: 'RUS',
    paises: ['RUS', 'IND', 'CHN', 'DZA', 'VNM', 'IDN', 'MYS', 'KAZ', 'BLR', 'VEN', 'MMR', 'ARM'], metros: [21.9, 14.7, 6.4],
    crear: nueva(flanker(true))},
  'mig-29': {nombre: 'MiG-29 (caza)', tipo: 'avion', origen: 'RUS',
    paises: ['RUS', 'PRK', 'IND', 'DZA', 'POL', 'UKR', 'EGY', 'IRN', 'SYR', 'SRB', 'PER', 'KAZ', 'MMR', 'BLR'], metros: [17.32, 11.36, 4.73],
    crear: nueva(mig29)},
  'tu-160': {nombre: 'Tu-160 (bombardero estratégico)', tipo: 'avion', origen: 'RUS', paises: ['RUS'], metros: [54.1, 55.7, 13.1],
    crear: nueva(tu160)},
  // Shenyang J-16 (China): Flanker biplaza sin canards (derivado del Su-30MKK/J-11B), 21,9 × 14,7 × 6,36 m (Shenyang /
  // Wikipedia); misiles PL-15 y PL-10, radar AESA y gris de baja visibilidad. Fotos libres: Wikimedia Commons «Shenyang J-16».
  'j-16': {nombre: 'J-16 (caza biplaza)', tipo: 'avion', origen: 'CHN', paises: ['CHN'], metros: [21.9, 14.7, 6.36],
    crear: nueva(flanker(true, true))},
  'j-20': {nombre: 'J-20 (caza furtivo)', tipo: 'avion', origen: 'CHN', paises: ['CHN'], metros: [20.4, 13.0, 4.45], crear: nueva(j20)},
  'j-10c': {nombre: 'J-10C (caza)', tipo: 'avion', origen: 'CHN', paises: ['CHN', 'PAK'], metros: [16.9, 9.75, 5.43], crear: nueva(j10)},
  'j-35': {nombre: 'J-35 (caza furtivo)', tipo: 'avion', origen: 'CHN', paises: ['CHN', 'PAK'], metros: [17.3, 11.5, 4.8], crear: nueva(j35)},
  'h-6k': {nombre: 'H-6K (bombardero)', tipo: 'avion', origen: 'CHN', paises: ['CHN'], metros: [34.8, 33.0, 10.36], crear: nueva(h6k)},
  'jf-17': {nombre: 'JF-17 Thunder (caza)', tipo: 'avion', origen: 'PAK', paises: ['PAK', 'MMR', 'NGA', 'AZE'], metros: [14.93, 9.45, 4.77],
    crear: nueva(jf17)},
  tejas: {nombre: 'HAL Tejas (caza ligero)', tipo: 'avion', origen: 'IND', paises: ['IND'], metros: [13.2, 8.2, 4.4], crear: nueva(tejas)},
  'f-14-irn': {nombre: 'F-14 Tomcat iraní (interceptor)', tipo: 'avion', origen: 'USA', paises: ['IRN'], metros: [19.1, 19.55, 4.88],
    crear: nueva(f14)},
};

/** Triángulos de una pieza (para el informe y los presupuestos de render). */
export const triangulosArma = (pieza: THREE.Object3D) => {
  let n = 0;
  pieza.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = m.geometry;
    n += (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3;
  });
  return Math.round(n);
};
