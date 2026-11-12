// Monumentos y rascacielos de Asia, Oriente Medio, África y Oceanía: modelos 3D procedurales (sin modelos externos)
// con medidas reales. Cada medida lleva su fuente o su incertidumbre en un comentario junto a la pieza; las fuentes
// son las cifras oficiales del propietario o del CTBUH (Skyscraper Center) cuando existen, y si no, Wikipedia
// (consultadas de memoria: este servidor no llega a la web; ver «Incertidumbre» en cada pieza).
// Ejes como en src/modelos-reales.ts y src/modelos-civiles-ciudad.ts: x = derecha (este), y = adelante (norte),
// z = arriba. Se construye en metros y se normaliza a dimensión mayor = 1 con la base en z = 0, la planta centrada y
// las medidas reales en userData.metros.
// Acabado al nivel de la maquinaria civil (src/kit-vehiculos.ts): perfiles con bisel y normales con pliegue, texturas
// de lienzo con semilla fija (muro cortina con reflejo de cielo horneado, piedra por hiladas, mármol, teja vidriada,
// azulejo, celosía), oclusión ambiental en el color de vértice (base de cada volumen y suelo más oscuros), pintura
// por bandas en el color de vértice. Las piezas de un mismo material se funden en una sola malla (pocas llamadas de
// dibujo); los materiales son nuevos por pieza y las texturas y geometrías base se comparten.
import * as THREE from 'three';
import {mergeGeometries, toCreasedNormals} from './fusion3d';
import {azar, lienzo} from './kit-vehiculos';

// ── Taller: piezas por material, fundidas al final ──────────────────────────────────

export type V3 = [number, number, number];
export type P2 = [number, number];

/** Material con el tamaño de su tesela de textura en metros (u, v): las piezas calculan sus uv con él. */
export type MatT = THREE.Material & {userData: {tile?: P2}};

export type OpcPieza = {
  matriz?: THREE.Matrix4;
  /** Color de pintura multiplicado en el color de vértice (bandas, tonos de piedra). */
  color?: string | THREE.Color;
  /** 'caja': uv proyectadas por la normal dominante en metros de mundo; 'propia': las de la geometría, en metros. */
  uv?: 'caja' | 'propia' | 'unidad';
  /** Repeticiones de la textura con uv 'unidad' (u, v). */
  rep?: P2;
  /** Oclusión en la base de la pieza: oscurecimiento mínimo y altura de la rampa (m). */
  ao?: number; rampa?: number;
  /** Pliegue de normales (radianes); 0 = deja las normales de la geometría. */
  pliegue?: number;
};

export class Taller {
  partes = new Map<string, THREE.BufferGeometry[]>();
  constructor(public mats: Record<string, MatT>) {}

  pieza(k: string, geo: THREE.BufferGeometry, o: OpcPieza = {}) {
    if (!this.mats[k]) throw new Error(`material sin definir: ${k}`);
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    if (o.matriz) g.applyMatrix4(o.matriz);
    if (o.pliegue) g = toCreasedNormals(g, o.pliegue);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const [tu, tv] = this.mats[k].userData.tile ?? [10, 10];
    if (o.uv === 'propia' && g.getAttribute('uv')) {
      const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tu, uv.getY(i) / tv);
    } else if (o.uv === 'unidad' && o.rep && g.getAttribute('uv')) {
      const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * o.rep[0], uv.getY(i) * o.rep[1]);
    } else if (o.uv !== 'unidad' || !g.getAttribute('uv')) {
      // Proyección de caja: la cara mira a x → (y, z); a y → (x, z); a z → (x, y).
      const uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) {
        const ax = Math.abs(n.getX(i));
        const ay = Math.abs(n.getY(i));
        const az = Math.abs(n.getZ(i));
        let u: number;
        let v: number;
        if (az > ax && az > ay) {
          u = p.getX(i);
          v = p.getY(i);
        } else if (ax > ay) {
          u = p.getY(i) * Math.sign(n.getX(i) || 1);
          v = p.getZ(i);
        } else {
          u = -p.getX(i) * Math.sign(n.getY(i) || 1);
          v = p.getZ(i);
        }
        uv[i * 2] = u / tu;
        uv[i * 2 + 1] = v / tv;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    // Color de vértice: pintura × oclusión de la base de la pieza × oclusión junto al suelo.
    g.computeBoundingBox();
    const z0 = g.boundingBox!.min.z;
    const alto = Math.max(0.01, g.boundingBox!.max.z - z0);
    const rampa = o.rampa ?? Math.min(alto, 8);
    const minimo = o.ao ?? 0.72;
    const base = new THREE.Color(o.color ?? '#FFFFFF');
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i);
      const local = minimo + (1 - minimo) * Math.sqrt(Math.min(1, (z - z0) / rampa));
      const suelo = 0.7 + 0.3 * Math.sqrt(Math.min(1, Math.max(0, z) / 14));
      const k = local * suelo;
      c[i * 3] = base.r * k;
      c[i * 3 + 1] = base.g * k;
      c[i * 3 + 2] = base.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    let l = this.partes.get(k);
    if (!l) this.partes.set(k, (l = []));
    l.push(g);
    return this;
  }

  volcar(grupo: THREE.Group) {
    for (const [k, l] of this.partes) {
      const geo = mergeGeometries(l)!;
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, this.mats[k]);
      m.castShadow = !this.mats[k].userData.sinSombra;
      m.receiveShadow = true;
      m.name = k;
      grupo.add(m);
    }
    this.partes.clear();
    return grupo;
  }
}

// ── Matrices ─────────────────────────────────────────────────────────────────────

export const M = (x = 0, y = 0, z = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rz), new THREE.Vector3(sx, sy, sz));

/** Cilindro unidad (eje y, alto 1, centrado) llevado de a a b con radio r. */
export const entre = (a: V3, b: V3, r: number, r2 = r) => {
  const va = new THREE.Vector3(...a);
  const d = new THREE.Vector3(...b).sub(va);
  const largo = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  // r2 se aplica con un cilindro cónico aparte (ver tuboG); aquí solo el radio medio.
  return new THREE.Matrix4().compose(va.addScaledVector(d, 0.5), q, new THREE.Vector3((r + r2) / 2, largo, (r + r2) / 2));
};

// ── Geometrías base (compartidas) ────────────────────────────────────────────────

const geos = new Map<string, THREE.BufferGeometry>();
export const memo = (k: string, f: () => THREE.BufferGeometry) => {
  let g = geos.get(k);
  if (!g) geos.set(k, (g = f()));
  return g;
};

/** Caja con base en z = 0, centrada en planta. */
export const cajaG = (w: number, l: number, h: number) => memo(`c${w}|${l}|${h}`, () => new THREE.BoxGeometry(w, l, h).translate(0, 0, h / 2));
/** Caja unidad (para escalar con la matriz). */
export const caja1 = () => memo('c1', () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5));
/** Cilindro vertical con base en z = 0. */
export const cilG = (r1: number, r2: number, h: number, lados = 24, abierto = false) =>
  memo(`z${r1}|${r2}|${h}|${lados}|${abierto}`, () => new THREE.CylinderGeometry(r2, r1, h, lados, 1, abierto).rotateX(Math.PI / 2).translate(0, 0, h / 2));
/** Tubo unidad para barras (eje y, alto 1, radio 1). */
export const tuboG = (lados = 6) => memo(`t${lados}`, () => new THREE.CylinderGeometry(1, 1, 1, lados, 1, true));
export const esferaG = (r: number, ws = 24, hs = 16, tMax = Math.PI) =>
  memo(`e${r}|${ws}|${hs}|${tMax}`, () => new THREE.SphereGeometry(r, ws, hs, 0, Math.PI * 2, 0, tMax).rotateX(Math.PI / 2));

/** Sólido de revolución (eje z) a partir de un perfil (radio, z). */
export const tornoG = (clave: string, perfil: P2[], lados = 32) => memo(`to${clave}|${lados}`, () =>
  new THREE.LatheGeometry(perfil.map(([r, z]) => new THREE.Vector2(Math.max(r, 1e-4), z)), lados).rotateX(Math.PI / 2));

/** Firma corta de los parámetros de una extrusión: la clave de la memoria la lleva (dos piezas con la misma clave y otro perfil no se pisan). */
const firmaExtrusion = (puntos: P2[], fondo: number, bisel: number, agujeros: P2[][]) => {
  const s = JSON.stringify([puntos, fondo, bisel, agujeros]);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
};
/** Claves de extrusión pedidas con perfiles distintos (antes compartían geometría por error): clave → firmas. */
export const CLAVES_EXTRUSION = new Map<string, Set<string>>();

/**
 * Revisión de todas las extrusiones construidas (scripts/monumentos-mas/extrusiones.mjs): volumen con signo (> 0 si las caras
 * miran hacia fuera), fracción de triángulos cuya normal guardada contradice su orden de vértices, y claves repetidas.
 */
export const revisarExtrusiones = () => {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3();
  const piezas = [...geos.entries()].filter(([k]) => k.startsWith('ex')).map(([k, g]) => {
    const p = g.attributes.position, no = g.attributes.normal;
    let vol = 0, malas = 0, tris = 0;
    for (let i = 0; i + 2 < p.count; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
      vol += a.dot(b.clone().cross(c)) / 6;
      n.subVectors(b, a).cross(m.subVectors(c, a));
      if (n.lengthSq() < 1e-12) continue;
      tris++;
      if (no) {
        m.fromBufferAttribute(no, i).add(b.fromBufferAttribute(no, i + 1)).add(c.fromBufferAttribute(no, i + 2));
        if (m.dot(n) < 0) malas++;
      }
    }
    return {clave: k.slice(2), volumen: +vol.toFixed(3), triangulos: tris, normalesContrarias: malas};
  });
  return {piezas, repetidas: [...CLAVES_EXTRUSION].filter(([, f]) => f.size > 1).map(([k, f]) => ({clave: k, perfiles: f.size}))};
};

/** Perfil (x, z) extruido a lo largo de y, centrado; con bisel opcional. */
export const extruirG = (clave: string, puntos: P2[], fondo: number, bisel = 0, agujeros: P2[][] = []) => {
  const firma = firmaExtrusion(puntos, fondo, bisel, agujeros);
  let f = CLAVES_EXTRUSION.get(clave);
  if (!f) CLAVES_EXTRUSION.set(clave, f = new Set());
  f.add(firma);
  return extruirSin(`${clave}|${firma}`, puntos, fondo, bisel, agujeros);
};
const extruirSin = (clave: string, puntos: P2[], fondo: number, bisel = 0, agujeros: P2[][] = []) => memo(`ex${clave}`, () => {
  const s = new THREE.Shape(puntos.map(([x, z]) => new THREE.Vector2(x, z)));
  for (const h of agujeros) s.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, z))));
  const d = Math.max(0.01, fondo - 2 * bisel);
  const g = new THREE.ExtrudeGeometry(s, {depth: d, bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel * 0.8,
    bevelSegments: 2, curveSegments: 24});
  // (sx, sy, sz) → (x = sx, y = sz, z = sy).
  g.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1)).translate(0, -d / 2, 0);
  // El intercambio y ↔ z es un espejo: invierte el orden de los vértices y las caras quedarían del revés (se vería el
  // interior de la pieza y no su exterior). Se restituye el orden de cada triángulo intercambiando el 2.º y el 3.º vértice.
  for (const a of Object.values(g.attributes)) {
    const n = a.itemSize;
    for (let i = 0; i + 2 < a.count; i += 3) for (let k = 0; k < n; k++) {
      const v = a.array[(i + 1) * n + k];
      a.array[(i + 1) * n + k] = a.array[(i + 2) * n + k];
      a.array[(i + 2) * n + k] = v;
    }
  }
  return g;
});

/** Planta (x, y) extruida en altura h desde z = 0. */
export const plantaG = (clave: string, puntos: P2[], h: number, bisel = 0) => memo(`pl${clave}|${h}`, () => {
  const s = new THREE.Shape(puntos.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(s, {depth: h, bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel,
    bevelSegments: 2, curveSegments: 24});
});

// ── Plantas en coordenadas polares (anillos con el mismo número de puntos) ───────────

/** Radio de la planta en la dirección θ (formas estrelladas respecto al origen). */
export type Polar = (t: number) => number;

/** Polígono convexo que contiene el origen: distancia del rayo al primer lado. */
export const convexo = (pts: P2[]): Polar => {
  const lados = pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length];
    let nx = b[1] - a[1];
    let ny = -(b[0] - a[0]);
    const l = Math.hypot(nx, ny);
    nx /= l;
    ny /= l;
    let d = nx * a[0] + ny * a[1];
    if (d < 0) {
      nx = -nx;
      ny = -ny;
      d = -d;
    }
    return [nx, ny, d];
  });
  return (t) => {
    const ux = Math.cos(t);
    const uy = Math.sin(t);
    let r = Infinity;
    for (const [nx, ny, d] of lados) {
      const k = nx * ux + ny * uy;
      if (k > 1e-9) r = Math.min(r, d / k);
    }
    // El origen en un lado (d = 0) o fuera del polígono no tiene rayo válido: radio 0 en lugar de infinito.
    return Number.isFinite(r) ? r : 0;
  };
};
/** Disco de centro (cx, cy) y radio ρ: alcance lejano del rayo (0 si no lo corta). */
export const disco = (cx: number, cy: number, rho: number): Polar => (t) => {
  const b = Math.cos(t) * cx + Math.sin(t) * cy;
  const d = b * b - (cx * cx + cy * cy - rho * rho);
  return d < 0 ? 0 : Math.max(0, b + Math.sqrt(d));
};
export const union = (...fs: Polar[]): Polar => (t) => Math.max(...fs.map((f) => f(t)));
export const circulo = (r: number): Polar => () => r;
/** Rectángulo girado (contiene el origen). */
export const rect = (x0: number, x1: number, y0: number, y1: number, giro = 0): Polar => {
  const c = Math.cos(giro);
  const s = Math.sin(giro);
  return convexo(([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as P2[]).map(([x, y]) => [x * c - y * s, x * s + y * c] as P2));
};
export const poligono = (n: number, R: number, giro = 0, esquina = 0): Polar => {
  const pts: P2[] = [];
  for (let i = 0; i < n; i++) {
    const a = giro + (i / n) * Math.PI * 2;
    if (esquina <= 0) {
      pts.push([Math.cos(a) * R, Math.sin(a) * R]);
      continue;
    }
    // Esquina redondeada: arco de radio `esquina` tangente a los dos lados.
    const medio = Math.PI / n;
    const dc = R - esquina / Math.cos(medio);
    for (let k = -4; k <= 4; k++) {
      const b = a + (k / 4) * (Math.PI / 2 - medio + 0.0001) ;
      pts.push([Math.cos(a) * dc + Math.cos(b) * esquina, Math.sin(a) * dc + Math.sin(b) * esquina]);
    }
  }
  return convexo(pts);
};
/** Superelipse |x/a|^p + |y/b|^p = 1 (p = 2 elipse, p grande rectángulo de esquinas redondas). */
export const superelipse = (a: number, b: number, p: number): Polar => (t) =>
  1 / Math.pow(Math.pow(Math.abs(Math.cos(t) / a), p) + Math.pow(Math.abs(Math.sin(t) / b), p), 1 / p);

export const radios = (f: Polar, N: number) => Array.from({length: N}, (_, i) => f((i / N) * Math.PI * 2));

export type Anillo = {z: number; pts: V3[]};
/** Anillo de una planta polar a la altura z, escalada y girada. */
export const anillo = (r: number[], z: number, esc = 1, giro = 0, cx = 0, cy = 0, escY = esc): Anillo => ({z, pts: r.map((ri, i) => {
  const a = (i / r.length) * Math.PI * 2;
  const x = Math.cos(a) * ri * esc;
  const y = Math.sin(a) * ri * escY;
  return [cx + x * Math.cos(giro) - y * Math.sin(giro), cy + x * Math.sin(giro) + y * Math.cos(giro), z] as V3;
})});

/**
 * Superficie que une anillos de N puntos (mismo número en todos), con tapas opcionales. uv en metros: u = longitud
 * de arco del anillo, v = altura acumulada a lo largo de la superficie (las ventanas miden igual en toda la torre).
 */
export const loftG = (anillos: Anillo[], tapaAbajo = true, tapaArriba = true) => {
  const N = anillos[0].pts.length;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let vAcum = 0;
  anillos.forEach((an, j) => {
    if (j > 0) {
      // v sigue la superficie (media de la distancia entre anillos), no solo la altura: cubre cornisas y planos.
      let d = 0;
      for (let i = 0; i < N; i += Math.max(1, N >> 4)) {
        const a = anillos[j - 1].pts[i];
        const b = an.pts[i];
        d += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      }
      vAcum += d / Math.ceil(N / Math.max(1, N >> 4));
    }
    let u = 0;
    for (let i = 0; i <= N; i++) {
      const p = an.pts[i % N];
      if (i > 0) {
        const q = an.pts[i - 1];
        u += Math.hypot(p[0] - q[0], p[1] - q[1]);
      }
      pos.push(p[0], p[1], p[2]);
      uv.push(u, vAcum);
    }
  });
  const fila = N + 1;
  for (let j = 0; j < anillos.length - 1; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * fila + i;
      const b = a + 1;
      const c = a + fila;
      const d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const partes: THREE.BufferGeometry[] = [g.toNonIndexed()];
  const tapa = (an: Anillo, arriba: boolean) => {
    const c2 = an.pts.map(([x, y]) => new THREE.Vector2(x, y));
    const tris = THREE.ShapeUtils.triangulateShape(c2, []);
    const tp: number[] = [];
    const tuv: number[] = [];
    for (const t of tris) {
      // Orientación: la tapa de arriba mira a +z y la de abajo a −z (se corrige triángulo a triángulo).
      const [a, b, c] = t.map((k) => an.pts[k]);
      const z = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      const orden = (z > 0) === arriba ? t : [t[0], t[2], t[1]];
      for (const k of orden) {
        tp.push(an.pts[k][0], an.pts[k][1], an.pts[k][2]);
        tuv.push(an.pts[k][0], an.pts[k][1]);
      }
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3));
    tg.setAttribute('uv', new THREE.Float32BufferAttribute(tuv, 2));
    partes.push(tg);
  };
  if (tapaAbajo) tapa(anillos[0], false);
  if (tapaArriba) tapa(anillos[anillos.length - 1], true);
  const r = mergeGeometries(partes)!;
  r.computeVertexNormals();
  return r;
};

// ── Texturas de lienzo (semilla fija) ─────────────────────────────────────────────

export const mezcla = (a: string, b: string, t: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
export const variar = (color: string, r: () => number, cuanto: number) => {
  const c = new THREE.Color(color);
  const k = 1 + (r() - 0.5) * 2 * cuanto;
  return `rgb(${Math.min(255, c.r * 255 * k) | 0},${Math.min(255, c.g * 255 * k) | 0},${Math.min(255, c.b * 255 * k) | 0})`;
};

export type Muro = {
  clave: string;
  /** Módulos (columnas) y plantas de la tesela, y su tamaño en metros. */
  cols: number; filas: number; modU: number; modV: number;
  cielo: string; suelo: string; montante: string;
  /** Grosor del montante (fracción del módulo) y de la banda de forjado (fracción de planta). */
  gm?: number; forjado?: number; colorForjado?: string;
  /** Aletas verticales cada n módulos (acero inoxidable) y su color. */
  aletas?: number; colorAletas?: string;
  /** Reflejo de cielo horneado (0-1). */
  brillo?: number;
  /** Variación de tono de los paños. */
  ruido?: number;
};

/** Muro cortina: paños con reflejo de cielo (arriba claro, abajo oscuro), montantes, forjados y aletas. */
export const texMuro = (f: Muro) => lienzo(`aa-muro-${f.clave}`, 512, 512, (c, W, H) => pintarMuro(c, W, H, f));
const pintarMuro = (c: CanvasRenderingContext2D, W: number, H: number, f: Muro) => {
  const r = azar(f.clave.length * 131 + f.cols * 7 + f.filas);
  const cw = W / f.cols;
  const ch = H / f.filas;
  for (let j = 0; j < f.filas; j++) {
    for (let i = 0; i < f.cols; i++) {
      const g = c.createLinearGradient(0, j * ch, 0, (j + 1) * ch);
      g.addColorStop(0, variar(f.cielo, r, f.ruido ?? 0.06));
      g.addColorStop(1, variar(f.suelo, r, f.ruido ?? 0.08));
      c.fillStyle = g;
      c.fillRect(i * cw, j * ch, cw, ch);
      // Algún paño con cortina o reflejo distinto.
      if (r() < 0.12) {
        c.fillStyle = `rgba(235,232,225,${0.1 + r() * 0.15})`;
        c.fillRect(i * cw, j * ch, cw, ch * (0.3 + r() * 0.5));
      }
    }
  }
  // Reflejo de cielo: degradado diagonal que recorre la tesela (nubes muy suaves).
  const ref = c.createLinearGradient(0, 0, W * 0.7, H);
  ref.addColorStop(0, 'rgba(255,255,255,0.25)');
  ref.addColorStop(0.4, 'rgba(255,255,255,0.02)');
  ref.addColorStop(0.75, 'rgba(255,255,255,0.14)');
  ref.addColorStop(1, 'rgba(0,0,0,0.06)');
  c.globalAlpha = f.brillo ?? 0.6;
  c.fillStyle = ref;
  c.fillRect(0, 0, W, H);
  c.globalAlpha = 1;
  const gm = Math.max(1, cw * (f.gm ?? 0.07));
  c.fillStyle = f.montante;
  for (let i = 0; i <= f.cols; i++) c.fillRect(i * cw - gm / 2, 0, gm, H);
  if (f.forjado) {
    c.fillStyle = f.colorForjado ?? f.montante;
    for (let j = 0; j <= f.filas; j++) c.fillRect(0, j * ch - (ch * f.forjado) / 2, W, ch * f.forjado);
  } else {
    for (let j = 0; j <= f.filas; j++) c.fillRect(0, j * ch - gm / 2, W, gm);
  }
  if (f.aletas) {
    for (let i = 0; i <= f.cols; i += f.aletas) {
      const x = i * cw;
      const g = c.createLinearGradient(x - gm * 1.5, 0, x + gm * 1.5, 0);
      g.addColorStop(0, mezcla(f.colorAletas ?? '#C8CDD2', '#FFFFFF', 0.4));
      g.addColorStop(0.5, f.colorAletas ?? '#C8CDD2');
      g.addColorStop(1, mezcla(f.colorAletas ?? '#C8CDD2', '#000000', 0.35));
      c.fillStyle = g;
      c.fillRect(x - gm * 1.5, 0, gm * 3, H);
    }
  }
};

/** Ruido de grano (multiplica el color): hormigón, enlucido, piedra lisa. */
export const texGrano = (clave: string, base: string, mota: string, densidad = 9000, vetas = 0) => lienzo(`aa-grano-${clave}`, 512, 512, (c, W, H) => {
  const r = azar(clave.length * 977 + 3);
  c.fillStyle = base;
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < densidad; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(255,255,255,${r() * 0.07})` : mota.replace('A', (r() * 0.1).toFixed(3));
    const s = 1 + r() * r() * 4;
    c.fillRect(r() * W, r() * H, s, s);
  }
  // Vetas (mármol): curvas finas grises y suaves.
  for (let i = 0; i < vetas; i++) {
    c.strokeStyle = `rgba(120,118,112,${0.05 + r() * 0.1})`;
    c.lineWidth = 0.6 + r() * 1.6;
    c.beginPath();
    let x = r() * W;
    let y = r() * H;
    c.moveTo(x, y);
    for (let k = 0; k < 12; k++) {
      x += (r() - 0.3) * 50;
      y += (r() - 0.5) * 40;
      c.lineTo(x, y);
    }
    c.stroke();
  }
  // Manchas de lluvia verticales.
  for (let i = 0; i < 40; i++) {
    const x = r() * W;
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(60,55,50,0)');
    g.addColorStop(0.5, `rgba(60,55,50,${0.02 + r() * 0.04})`);
    g.addColorStop(1, 'rgba(60,55,50,0)');
    c.fillStyle = g;
    c.fillRect(x, 0, 2 + r() * 8, H);
  }
});

/** Sillería por hiladas: bloques de altura `hilada` con juntas y caras con tono variable (v = altura). */
export const texSilleria = (clave: string, base: string, filas: number, bloquesPorFila: number, junta: string, irregular = 0.3) =>
  lienzo(`aa-sill-${clave}`, 512, 512, (c, W, H) => {
    const r = azar(clave.length * 41 + filas);
    c.fillStyle = junta;
    c.fillRect(0, 0, W, H);
    const fh = H / filas;
    for (let j = 0; j < filas; j++) {
      let x = -r() * (W / bloquesPorFila);
      while (x < W) {
        const bw = (W / bloquesPorFila) * (1 - irregular / 2 + r() * irregular);
        c.fillStyle = variar(base, r, 0.1);
        // Cara del bloque: algo de erosión en los cantos (rect algo más pequeño y redondeado).
        c.fillRect(x + 1.2, j * fh + 1.2, bw - 2.4, fh - 2.4);
        const g = c.createLinearGradient(0, j * fh, 0, (j + 1) * fh);
        g.addColorStop(0, 'rgba(255,255,255,0.12)');
        g.addColorStop(1, 'rgba(0,0,0,0.12)');
        c.fillStyle = g;
        c.fillRect(x + 1.2, j * fh + 1.2, bw - 2.4, fh - 2.4);
        x += bw;
      }
    }
    for (let i = 0; i < 4000; i++) {
      c.fillStyle = `rgba(${r() < 0.5 ? '255,250,240' : '70,55,40'},${r() * 0.08})`;
      c.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2);
    }
  });

/** Teja vidriada china: canales verticales (v a lo largo de la pendiente) con brillo en el lomo. */
export const texTeja = (clave: string, color: string, canales = 16) => lienzo(`aa-teja-${clave}`, 256, 256, (c, W, H) => {
  const r = azar(canales * 13 + clave.length);
  const cw = W / canales;
  for (let i = 0; i < canales; i++) {
    const g = c.createLinearGradient(i * cw, 0, (i + 1) * cw, 0);
    g.addColorStop(0, mezcla(color, '#000000', 0.45));
    g.addColorStop(0.3, mezcla(color, '#FFFFFF', 0.25));
    g.addColorStop(0.55, color);
    g.addColorStop(1, mezcla(color, '#000000', 0.35));
    c.fillStyle = g;
    c.fillRect(i * cw, 0, cw, H);
  }
  // Juntas de cada pieza a lo largo del canal.
  for (let y = 0; y < H; y += H / 12) {
    c.fillStyle = 'rgba(0,0,0,0.18)';
    c.fillRect(0, y, W, 1.5);
  }
  for (let i = 0; i < 600; i++) {
    c.fillStyle = `rgba(80,60,40,${r() * 0.1})`;
    c.fillRect(r() * W, r() * H, 2, 2);
  }
});

/** Celosía de acero (alfa): rombos diagonales con montantes y anillos; transparente entre barras. */
const texCelosia = (clave: string, color: string, n = 4, grosor = 0.07, horiz = true) => lienzo(`aa-cel-${clave}`, 256, 256, (c, W, H) => {
  c.clearRect(0, 0, W, H);
  c.strokeStyle = color;
  c.lineCap = 'square';
  c.lineWidth = W * grosor;
  const p = W / n;
  for (let i = -n; i <= 2 * n; i++) {
    c.beginPath();
    c.moveTo(i * p, 0);
    c.lineTo(i * p + H, H);
    c.stroke();
    c.beginPath();
    c.moveTo(i * p, 0);
    c.lineTo(i * p - H, H);
    c.stroke();
  }
  if (horiz) {
    c.lineWidth = W * grosor * 0.8;
    for (let j = 0; j <= n; j++) {
      c.beginPath();
      c.moveTo(0, j * p);
      c.lineTo(W, j * p);
      c.stroke();
    }
  }
});

// ── Materiales (nuevos por pieza; las texturas se comparten) ───────────────────────

let mats = new Map<string, MatT>();
export const mat = (k: string, f: () => THREE.Material, tile?: P2): MatT => {
  let m = mats.get(k);
  if (!m) {
    m = f() as MatT;
    if (tile) m.userData.tile = tile;
    mats.set(k, m);
  }
  return m;
};
export const std = (color: string, rug = 0.8, metal = 0, tile?: P2) => mat(`s${color}|${rug}|${metal}`,
  () => new THREE.MeshStandardMaterial({color, roughness: rug, metalness: metal, vertexColors: true}), tile);

/** Vidrio de fachada: tesela de muro cortina, barniz y reflejos (con mapa de entorno, si la escena lo tiene). */
// userData.ventanas: fachada con vanos (src/hitos3d.ts le enciende las ventanas de noche).
export const vidrio = (f: Muro, tinte = '#FFFFFF', rug = 0.18, metal = 0.45) => mat(`v${f.clave}|${tinte}`, () => Object.assign(new THREE.MeshPhysicalMaterial({
  color: tinte, map: texMuro(f), roughness: rug, metalness: metal, clearcoat: 0.6, clearcoatRoughness: 0.15, envMapIntensity: 1.3,
  vertexColors: true}), {userData: {ventanas: true}}), [f.cols * f.modU, f.filas * f.modV]);

export const acero = (color = '#C9CED3', rug = 0.32) => mat(`ac${color}|${rug}`, () => new THREE.MeshStandardMaterial({color, roughness: rug,
  metalness: 0.85, vertexColors: true}));
export const oro = () => mat('oro', () => new THREE.MeshPhysicalMaterial({color: '#E8B54A', roughness: 0.22, metalness: 1, clearcoat: 0.4,
  vertexColors: true}));
export const grano = (clave: string, base: string, mota = 'rgba(60,50,40,A)', tile: P2 = [12, 12], rug = 0.85, vetas = 0) =>
  mat(`gr${clave}`, () => new THREE.MeshStandardMaterial({color: '#FFFFFF', map: texGrano(clave, base, mota, 9000, vetas), roughness: rug,
    vertexColors: true}), tile);
export const silleria = (clave: string, base: string, filas: number, bloques: number, junta: string, tile: P2, irregular = 0.3, relieve = 2) =>
  mat(`si${clave}`, () => {
    const t = texSilleria(clave, base, filas, bloques, junta, irregular);
    return new THREE.MeshStandardMaterial({color: '#FFFFFF', map: t, bumpMap: t, bumpScale: relieve, roughness: 0.9, vertexColors: true});
  }, tile);
export const teja = (clave: string, color: string, tile: P2 = [4, 6]) => mat(`te${clave}`, () => {
  const t = texTeja(clave, color);
  return new THREE.MeshPhysicalMaterial({color: '#FFFFFF', map: t, bumpMap: t, bumpScale: 1.5, roughness: 0.35, clearcoat: 0.5,
    vertexColors: true});
}, tile);
export const celosia = (clave: string, color: string, tile: P2, n = 4, grosor = 0.07, horiz = true) => mat(`ce${clave}`, () => new THREE.MeshStandardMaterial({
  color: '#FFFFFF', map: texCelosia(clave, color, n, grosor, horiz), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.45,
  metalness: 0.5, vertexColors: true}), tile);
export const luz = (color: string, k = 2) => mat(`l${color}|${k}`, () => {
  const m = new THREE.MeshStandardMaterial({color, emissive: color, emissiveIntensity: k * 0.45, roughness: 0.4, vertexColors: true});
  m.userData.luzDia = k * 0.45;
  m.userData.luzNoche = k;
  m.userData.sinSombra = true;
  return m;
});
export const agua = () => mat('agua', () => new THREE.MeshPhysicalMaterial({color: '#3F7F9C', roughness: 0.08, metalness: 0.1, clearcoat: 1,
  vertexColors: true}));

/**
 * Normaliza a dimensión mayor = 1, base en z = 0 y planta centrada. Guarda las medidas reales en userData.metros y, en
 * userData.origen, dónde cae el centro de la caja respecto al origen de la pieza [este, norte] en metros (para colocar en el
 * mapa el punto real del monumento: posición del centro = punto + origen, girado por el rumbo).
 */
export const normalizar = (g: THREE.Group, datos: Record<string, unknown> = {}) => {
  g.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(g);
  const t = bb.getSize(new THREE.Vector3());
  const mayor = Math.max(t.x, t.y, t.z);
  const c = bb.getCenter(new THREE.Vector3());
  g.position.set(-c.x, -c.y, -bb.min.z);
  const n = new THREE.Group();
  const esc = new THREE.Group();
  esc.scale.setScalar(1 / mayor);
  esc.add(g);
  n.add(esc);
  Object.assign(n.userData, {metros: [+t.x.toFixed(1), +t.y.toFixed(1), +t.z.toFixed(1)], origen: [+c.x.toFixed(1), +c.y.toFixed(1)], ...datos});
  return n;
};

/** Baliza roja de aviación (algo exagerada para que se lea a escala de mapa). */
export const baliza = (t: Taller, x: number, y: number, z: number, r = 1.2) => t.pieza('baliza', esferaG(r, 10, 8), {matriz: M(x, y, z), ao: 1});

/** Haz de barras rectas [a, b, radio] en un material (celosías de acero, tirantes). */
export const barras = (t: Taller, k: string, lista: [V3, V3, number][], lados = 6, color?: string) => {
  for (const [a, b, r] of lista) t.pieza(k, tuboG(lados), {matriz: entre(a, b, r), ao: 0.9, rampa: 4, color});
};

/** Prisma de planta polar entre z0 y z1 (sin escalado), con material k. */
export const prisma = (t: Taller, k: string, f: Polar, z0: number, z1: number, N = 64, o: OpcPieza = {}) =>
  t.pieza(k, loftG([anillo(radios(f, N), z0), anillo(radios(f, N), z1)]), {uv: 'propia', pliegue: 0.5, ...o});

/** Tramos de torre: cada uno con su planta (radios N) entre z0 y z1, escalado lineal de e0 a e1 y giro; entre tramos, cornisa plana. */
export type Tramo = {z0: number; z1: number; r: number[]; e0?: number; e1?: number; g0?: number; g1?: number; pasos?: number};
export const pilaG = (tramos: Tramo[], tapaArriba = true) => {
  const an: Anillo[] = [];
  for (const t of tramos) {
    const pasos = t.pasos ?? 1;
    for (let i = 0; i <= pasos; i++) {
      const k = i / pasos;
      an.push(anillo(t.r, t.z0 + (t.z1 - t.z0) * k, (t.e0 ?? 1) + ((t.e1 ?? t.e0 ?? 1) - (t.e0 ?? 1)) * k, (t.g0 ?? 0) + ((t.g1 ?? t.g0 ?? 0) - (t.g0 ?? 0)) * k));
    }
  }
  return loftG(an, true, tapaArriba);
};

/** Aguja: tramos de cilindro apilados [z0, z1, r0, r1] con anillos de mantenimiento; baliza en la punta. */
export const aguja = (t: Taller, k: string, x: number, y: number, tramos: [number, number, number, number][], lados = 12) => {
  for (const [z0, z1, r0, r1] of tramos) t.pieza(k, cilG(r0, r1, z1 - z0, lados), {matriz: M(x, y, z0), pliegue: 0.6, ao: 0.9});
  const ult = tramos[tramos.length - 1];
  baliza(t, x, y, ult[1], Math.max(0.6, ult[3] * 1.4));
};

// ── Burj Khalifa (Dubái) ──────────────────────────────────────────────────────────
// 828 m (CTBUH; azotea ocupada 585,7 m, aguja hasta 828). Planta en «Y» (flor de Hymenocallis): núcleo hexagonal y
// tres alas a 120°, con 27 retranqueos que avanzan en espiral (cada uno recorta un ala). Incertidumbre: el largo de
// las alas en la base (~72 m desde el centro; huella ~150 m) y el reparto exacto de los retranqueos son aproximados
// a partir de los planos publicados por SOM; la altura de cada retranqueo se reparte de 70 a 585 m.
const burjKhalifa = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'khalifa', cols: 16, filas: 8, modU: 1.5, modV: 3.9, cielo: '#C3D0DA', suelo: '#5C6C79', montante: '#D9DEE2',
      aletas: 1, colorAletas: '#E4E8EB', gm: 0.06, brillo: 0.7}),
    cornisa: acero('#AEB6BC', 0.35), aguja: acero('#D6DADD', 0.25), podio: grano('khal-podio', '#B9B3A6'),
    agua: agua(), baliza: luz('#FF2A1A', 3),
  });
  const N = 144;
  const alas = [Math.PI / 2, Math.PI / 2 + (2 * Math.PI) / 3, Math.PI / 2 + (4 * Math.PI) / 3];
  const planta = (L: number[], w: number, nucleo: number): number[] => {
    const fs: Polar[] = [poligono(6, nucleo, Math.PI / 6)];
    alas.forEach((a, i) => {
      if (L[i] <= nucleo) return;
      fs.push(rect(-nucleo / 2, L[i] - w / 2, -w / 2, w / 2, a));
      fs.push(disco(Math.cos(a) * (L[i] - w / 2), Math.sin(a) * (L[i] - w / 2), w / 2));
    });
    return radios(union(...fs), N);
  };
  const L = [72, 72, 72];
  const tramos: Tramo[] = [];
  const nRet = 27;
  let z = 0;
  for (let i = 0; i <= nRet; i++) {
    const z1 = i === nRet ? 585 : 70 + (515 * i) / nRet;
    const w = 30 - 12 * (i / nRet);
    tramos.push({z0: z, z1, r: planta(L, w, 19 - 4 * (i / nRet))});
    z = z1;
    L[i % 3] -= 5.9;
  }
  t.pieza('vidrio', pilaG(tramos), {uv: 'propia', pliegue: 0.45, ao: 0.8, rampa: 10});
  // Cornisas de cada retranqueo (planta técnica más oscura): un anillo fino justo bajo cada cambio.
  for (const tr of tramos.slice(0, -1)) t.pieza('cornisa', loftG([anillo(tr.r, tr.z1 - 2.2, 1.01), anillo(tr.r, tr.z1, 1.01)], false, false), {uv: 'propia', pliegue: 0.45, ao: 0.9});
  // Remate acristalado (585-662 m) y aguja de acero hasta 828 m.
  const nucleo = radios(poligono(6, 16, Math.PI / 6, 3), 48);
  t.pieza('vidrio', pilaG([{z0: 585, z1: 662, r: nucleo, e0: 1, e1: 0.45, pasos: 6}]), {uv: 'propia', pliegue: 0.6, ao: 0.95});
  aguja(t, 'aguja', 0, 0, [[662, 700, 5.5, 4.5], [700, 760, 4.2, 2.8], [760, 800, 2.6, 1.4], [800, 828, 1.2, 0.3]]);
  for (const zr of [700, 760, 800]) t.pieza('aguja', cilG(5.6 - (zr - 662) / 40, 5.6 - (zr - 662) / 40, 1.2, 16), {matriz: M(0, 0, zr - 0.6)});
  // Podio bajo y estanque (Dubai Fountain queda fuera: solo el espejo de agua que rodea la base).
  t.pieza('podio', loftG([anillo(planta([92, 92, 92], 44, 30), 0), anillo(planta([92, 92, 92], 44, 30), 6)]), {uv: 'propia', pliegue: 0.5});
  t.pieza('agua', loftG([anillo(radios(circulo(118), 64), 0), anillo(radios(circulo(118), 64), 0.4)]), {uv: 'propia'});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Shanghai Tower (Shanghái) ─────────────────────────────────────────────────────
// 632 m (CTBUH), 128 plantas, Gensler 2015. Piel exterior de planta triangular redondeada con una muesca vertical,
// que gira 120° y se estrecha (~83 m de diámetro en la base a ~42 m arriba); nueve zonas separadas por plantas de
// refugio. Incertidumbre: la ley de estrechamiento (aquí potencia 1,15) y el radio de las esquinas son aproximados.
const shanghaiTower = () => {
  const g = new THREE.Group();
  const muro: Muro = {clave: 'shanghai', cols: 16, filas: 8, modU: 1.6, modV: 4.4, cielo: '#C9D8E1', suelo: '#6D8494', montante: '#E2E7EA',
    gm: 0.05, brillo: 0.75};
  const t = new Taller({
    vidrio: vidrio(muro), corona: mat('vcorona', () => new THREE.MeshPhysicalMaterial({color: '#FFFFFF', map: texMuro(muro), roughness: 0.2,
      metalness: 0.45, side: THREE.DoubleSide, vertexColors: true}), [muro.cols * muro.modU, muro.filas * muro.modV]),
    banda: acero('#9FA9B0', 0.4), interior: vidrio({clave: 'shanghai-int', cols: 8, filas: 8, modU: 2, modV: 4.4, cielo: '#8EA3B0', suelo: '#2E3E4A', montante: '#9AA7AF'}),
    podio: vidrio({clave: 'shanghai-pod', cols: 12, filas: 4, modU: 2, modV: 5, cielo: '#AFC1CC', suelo: '#45596A', montante: '#C9D1D6', forjado: 0.18, colorForjado: '#D9DCDD'}),
    techo: std('#8D9396', 0.7), baliza: luz('#FF2A1A', 3),
  });
  const N = 120;
  const muesca = (f: Polar): Polar => (a) => {
    // Muesca en «V» en uno de los vértices (a = 90°): la piel se hunde un 9 % en una franja de ±4°.
    const d = Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2)));
    return f(a) * (1 - 0.09 * Math.max(0, 1 - d / 0.07));
  };
  const base = radios(muesca(poligono(3, 50, Math.PI / 2, 15)), N);
  const H = 632;
  const esc = (z: number) => 1 - 0.49 * Math.pow(Math.min(z, 600) / 600, 1.15);
  const giro = (z: number) => (z / H) * (2 * Math.PI) / 3;
  const an: Anillo[] = [];
  for (let z = 0; z <= 582; z += 6) an.push(anillo(base, z, esc(z), giro(z)));
  t.pieza('vidrio', loftG(an, true, false), {uv: 'propia', pliegue: 0.5, ao: 0.8, rampa: 10});
  // Corona: la piel sigue hasta 632 m abierta (se ven los dos lados), con el borde superior en pico sobre la muesca.
  const corona: Anillo[] = [];
  for (let z = 582; z <= 632; z += 5) {
    const a = anillo(base, z, esc(z), giro(z));
    const k = (z - 582) / 50;
    a.pts = a.pts.map(([x, y], i) => {
      const ang = (i / N) * Math.PI * 2;
      const d = Math.abs(Math.atan2(Math.sin(ang - Math.PI / 2), Math.cos(ang - Math.PI / 2)));
      return [x, y, 582 + (z - 582) * (1 - k * 0.55 * Math.min(1, d / 2.4))] as V3;
    });
    corona.push(a);
  }
  t.pieza('corona', loftG(corona, false, false), {uv: 'propia', pliegue: 0.5, ao: 1});
  // Torre interior (cilíndrica) asomando en la corona, con cubierta técnica.
  t.pieza('interior', cilG(19, 19, 30, 40), {matriz: M(0, 0, 575), pliegue: 0.6, ao: 1});
  t.pieza('techo', cilG(19, 14, 4, 40), {matriz: M(0, 0, 605)});
  // Plantas de refugio: ocho cinturones algo salientes y más oscuros.
  for (let i = 1; i <= 8; i++) {
    const z = i * 66;
    t.pieza('banda', loftG([anillo(base, z - 1.6, esc(z) * 1.012, giro(z)), anillo(base, z + 1.6, esc(z) * 1.012, giro(z))], false, false), {uv: 'propia', pliegue: 0.5, ao: 1});
  }
  baliza(t, 0, 0, 611);
  // Podio de cinco plantas, curvo, al pie.
  t.pieza('podio', loftG([anillo(radios(superelipse(78, 52, 2.6), 64), 0, 1, 0.5, -10, -8), anillo(radios(superelipse(78, 52, 2.6), 64), 26, 1, 0.5, -10, -8)]),
    {uv: 'propia', pliegue: 0.5});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Taipei 101 (Taipéi) ───────────────────────────────────────────────────────────
// 508 m con el pináculo (CTBUH; azotea 449,2 m), 101 plantas, C. Y. Lee 2004. Base troncopiramidal hasta la planta
// 26 y ocho módulos de ocho plantas abiertos hacia fuera (~7°), como un tallo de bambú; esquinas en doble diente
// de sierra; discos «ruyi» en las cuatro caras sobre la base. Incertidumbre: anchos de planta (~62 m en la base,
// ~48-56 m en los módulos) leídos de alzados publicados; el centro comercial anexo no se incluye.
const taipei101 = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'taipei', cols: 12, filas: 8, modU: 1.6, modV: 4.4, cielo: '#9CC3BC', suelo: '#2E5853', montante: '#B9CCC7',
      forjado: 0.1, colorForjado: '#46706A', brillo: 0.6}, '#FFFFFF', 0.16, 0.4),
    cornisa: acero('#A7B7B4', 0.35), ruyi: acero('#C7CDC9', 0.3), aguja: acero('#C9CDD0', 0.3), baliza: luz('#FF2A1A', 3),
    plaza: grano('taipei-plaza', '#B6AFA4'),
  });
  const N = 96;
  const diente = (a: number, n: number) => radios(union(rect(-a, a, -(a - 2 * n), a - 2 * n), rect(-(a - 2 * n), a - 2 * n, -a, a),
    rect(-(a - n), a - n, -(a - n), a - n)), N);
  // Base: 0-114 m, de 62 a 52 m de ancho.
  t.pieza('vidrio', pilaG([{z0: 0, z1: 114, r: diente(31, 2.6), e0: 1, e1: 26 / 31, pasos: 4}]), {uv: 'propia', pliegue: 0.4, ao: 0.75, rampa: 12});
  // Ocho módulos de 35,2 m abiertos hacia fuera.
  const r8 = diente(28, 2.4);
  for (let i = 0; i < 8; i++) {
    const z0 = 114 + i * 35.2;
    t.pieza('vidrio', pilaG([{z0, z1: z0 + 35.2, r: r8, e0: 24 / 28, e1: 1}]), {uv: 'propia', pliegue: 0.4, ao: 0.82, rampa: 6});
    t.pieza('cornisa', pilaG([{z0: z0 + 33.4, z1: z0 + 35.2, r: r8, e0: 1.02, e1: 1.02}]), {uv: 'propia', pliegue: 0.4, ao: 1});
  }
  // Remate: plantas 91-101 en tres escalones y pináculo de 60 m.
  const zt = 114 + 8 * 35.2;
  const rq = radios(rect(-1, 1, -1, 1), 32);
  t.pieza('vidrio', pilaG([{z0: zt, z1: zt + 6, r: rq, e0: 15, e1: 15}, {z0: zt + 6, z1: zt + 26, r: rq, e0: 20, e1: 22},
    {z0: zt + 26, z1: zt + 40, r: rq, e0: 17, e1: 18.5}, {z0: zt + 40, z1: 449.2, r: rq, e0: 12, e1: 12.5}]), {uv: 'propia', pliegue: 0.4, ao: 0.9});
  aguja(t, 'aguja', 0, 0, [[449.2, 460, 6, 5], [460, 480, 3.5, 3], [480, 500, 2.2, 1.6], [500, 508, 1.2, 0.3]], 8);
  for (const z of [458, 466, 474]) t.pieza('aguja', cilG(5.2, 5.2, 1.4, 8), {matriz: M(0, 0, z)});
  // Discos ruyi (~12 m) a media altura de la base, uno por cara.
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const m = new THREE.Matrix4().makeRotationZ(a).multiply(new THREE.Matrix4().makeTranslation(27.6, 0, 100))
      .multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2 - 0.09));
    t.pieza('ruyi', memo('ruyi', () => new THREE.TorusGeometry(5, 1.1, 8, 24)), {matriz: m, ao: 1, pliegue: 0.7});
    t.pieza('ruyi', memo('ruyi-d', () => new THREE.CylinderGeometry(4.2, 4.2, 0.8, 24).rotateX(Math.PI / 2)), {matriz: m, ao: 1});
  }
  t.pieza('plaza', cajaG(110, 110, 1.2), {});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Torres Petronas (Kuala Lumpur) ────────────────────────────────────────────────
// 451,9 m (CTBUH), 88 plantas, César Pelli 1998. Planta de estrella de ocho puntas (dos cuadrados girados 45°) con
// lóbulos circulares en los ángulos entrantes; ~46,2 m de diámetro; retranqueos en las plantas 60, 73, 82, 85 y 88;
// pináculo de ~73 m. Puente aéreo de dos plantas (41-42, a 170 m) de 58,4 m, con patas en «A» desde la planta 29.
// Anexo circular («bustle») de 44 plantas por torre. Incertidumbre: escalas de cada retranqueo y posición de los
// anexos (aquí hacia el norte, abiertos ±35°), aproximadas.
const petronas = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'petronas', cols: 16, filas: 8, modU: 1.4, modV: 4.26, cielo: '#A9BAC5', suelo: '#3D4C57', montante: '#C9CED2',
      forjado: 0.34, colorForjado: '#C4CACE', aletas: 2, colorAletas: '#D9DDE0', brillo: 0.5}, '#FFFFFF', 0.22, 0.6),
    acero: acero('#CDD2D6', 0.28), puente: acero('#B9C0C5', 0.35), baliza: luz('#FF2A1A', 3), plaza: grano('petronas-plaza', '#BDB5A6'),
  });
  const N = 128;
  const a = 23.1 / Math.SQRT2;
  const ri = a / Math.cos(Math.PI / 8);
  const lobs: Polar[] = [];
  for (let k = 0; k < 8; k++) {
    const ang = Math.PI / 8 + (k * Math.PI) / 4;
    lobs.push(disco(Math.cos(ang) * ri, Math.sin(ang) * ri, 3.4));
  }
  const estrella = radios(union(rect(-a, a, -a, a), rect(-a, a, -a, a, Math.PI / 4), ...lobs), N);
  const torre = (cx: number, lado: number) => {
    const P = (z0: number, z1: number, e: number): Tramo => ({z0, z1, r: estrella, e0: e, e1: e});
    const tr = [P(0, 255, 1), P(255, 311, 0.88), P(311, 349, 0.75), P(349, 362, 0.62), P(362, 375, 0.5)];
    const geo = pilaG(tr).translate(cx, 0, 0);
    t.pieza('vidrio', geo, {uv: 'propia', pliegue: 0.45, ao: 0.78, rampa: 12});
    // Anillos de acero en cada retranqueo (balcón con pináculos).
    for (const x of tr.slice(1)) t.pieza('acero', pilaG([{z0: x.z0 - 3, z1: x.z0, r: estrella, e0: (x.e0 ?? 1) * 1.1, e1: (x.e0 ?? 1) * 1.1}]).translate(cx, 0, 0), {uv: 'propia', pliegue: 0.5});
    // Pináculo: torreta, anillo-esfera y mástil (375-451,9 m).
    aguja(t, 'acero', cx, 0, [[375, 392, 8, 6.5], [392, 405, 3.6, 3.2], [405, 432, 2.4, 1.6], [432, 451.9, 1.2, 0.25]], 16);
    t.pieza('acero', memo('pet-bola', () => new THREE.SphereGeometry(4.6, 20, 12)), {matriz: M(cx, 0, 410), pliegue: 0.8});
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      barras(t, 'acero', [[[cx + Math.cos(ang) * 6.5, Math.sin(ang) * 6.5, 392], [cx + Math.cos(ang) * 1.5, Math.sin(ang) * 1.5, 418], 0.45]]);
    }
    // Anexo circular de 44 plantas.
    const angA = Math.PI / 2 + lado * 0.6;
    const ax = cx + Math.cos(angA) * 27;
    const ay = Math.sin(angA) * 27;
    t.pieza('vidrio', cilG(11.5, 11.5, 165, 40), {matriz: M(ax, ay, 0), pliegue: 0.6, ao: 0.78, rampa: 12});
    t.pieza('acero', cilG(10.5, 7, 12, 40), {matriz: M(ax, ay, 165), pliegue: 0.6});
  };
  const sep = 58.4 / 2 + 22;
  torre(-sep, -1);
  torre(sep, 1);
  // Puente aéreo (plantas 41-42) y patas en «A» desde la planta 29.
  t.pieza('puente', cajaG(2 * sep - 30, 6.5, 9), {matriz: M(0, 0, 170), ao: 0.85});
  t.pieza('puente', cajaG(2 * sep - 30, 7.2, 0.8), {matriz: M(0, 0, 179)});
  for (const s of [-1, 1]) {
    barras(t, 'puente', [[[s * (sep - 17), 2.8, 124], [0, 2.8, 170], 0.9], [[s * (sep - 17), -2.8, 124], [0, -2.8, 170], 0.9]], 10);
    t.pieza('puente', esferaG(1.6, 10, 8), {matriz: M(s * (sep - 17), 0, 124)});
  }
  t.pieza('plaza', cajaG(2 * sep + 90, 110, 1.2), {matriz: M(0, 10, 0)});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Torre de Tokio (Tokio) ────────────────────────────────────────────────────────
// 332,9 m (Nippon Denpatō, 1958); celosía de acero de cuatro patas, ~80 m de lado en la base; Main Deck a 145-155 m
// y Top Deck a ~250 m; pintada en bandas blanco y naranja internacional (norma de aviación). Incertidumbre: la curva
// de las patas (anchos a cada altura) y el número exacto de bandas, aproximados a partir de fotografías y alzados.
const tokyoTower = () => {
  const g = new THREE.Group();
  const t = new Taller({
    pintura: mat('tt-pint', () => new THREE.MeshPhysicalMaterial({color: '#FFFFFF', roughness: 0.45, metalness: 0.2, clearcoat: 0.4, vertexColors: true})),
    mirador: vidrio({clave: 'tt-mirador', cols: 12, filas: 4, modU: 2, modV: 3.5, cielo: '#B7CAD6', suelo: '#3E5262', montante: '#E4E4E0', forjado: 0.22, colorForjado: '#F2F0EA'}),
    blanco: std('#EDEBE6', 0.6), base: vidrio({clave: 'tt-base', cols: 12, filas: 4, modU: 3, modV: 4, cielo: '#C2CED6', suelo: '#59636B', montante: '#E1DED8', forjado: 0.3, colorForjado: '#EAE7E1'}),
    baliza: luz('#FF2A1A', 3),
  });
  const naranja = '#E8531F';
  const blanco = '#F1EFEA';
  // Bandas (z0, z1, color) del cuerpo: naranja abajo, alternando arriba.
  const color = (z: number) => {
    if (z < 95) return naranja;
    const bandas = [95, 120, 145, 175, 200, 225, 250, 275, 295, 315];
    const i = bandas.findIndex((b) => z < b);
    return (i === -1 ? bandas.length : i) % 2 === 1 ? blanco : naranja;
  };
  // Semiancho de las patas (eje de cada pata) con la altura.
  const perfil: P2[] = [[0, 40], [20, 31], [45, 23], [80, 16.5], [115, 12.8], [145, 10.6], [160, 9.8], [200, 7.6], [245, 5.6], [255, 5.2], [270, 3.4]];
  const w = (z: number) => {
    for (let i = 1; i < perfil.length; i++) {
      if (z <= perfil[i][0]) {
        const [z0, w0] = perfil[i - 1];
        const [z1, w1] = perfil[i];
        return w0 + ((w1 - w0) * (z - z0)) / (z1 - z0);
      }
    }
    return perfil[perfil.length - 1][1];
  };
  const esq: P2[] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  // Niveles de la celosía: más juntos arriba.
  const niveles: number[] = [0];
  while (niveles[niveles.length - 1] < 270) {
    const z = niveles[niveles.length - 1];
    niveles.push(Math.min(270, z + (z < 60 ? 15 : z < 150 ? 11 : 8)));
  }
  const lista: [V3, V3, number, string][] = [];
  for (let i = 0; i < niveles.length - 1; i++) {
    const z0 = niveles[i];
    const z1 = niveles[i + 1];
    const w0 = w(z0);
    const w1 = w(z1);
    const c = color((z0 + z1) / 2);
    const rp = 1.5 - (1.1 * z0) / 270;
    for (let k = 0; k < 4; k++) {
      const [sx, sy] = esq[k];
      const [tx, ty] = esq[(k + 1) % 4];
      // Pata (montante de esquina, doble para dar grosor).
      lista.push([[sx * w0, sy * w0, z0], [sx * w1, sy * w1, z1], rp, c]);
      lista.push([[sx * (w0 - 1.6), sy * (w0 - 1.6), z0], [sx * (w1 - 1.6), sy * (w1 - 1.6), z1], rp * 0.6, c]);
      // Cara: horizontal arriba y cruz de San Andrés (no en el arco de la base).
      lista.push([[sx * w1, sy * w1, z1], [tx * w1, ty * w1, z1], rp * 0.55, c]);
      if (z0 >= 45) {
        lista.push([[sx * w0, sy * w0, z0], [tx * w1, ty * w1, z1], rp * 0.4, c]);
        lista.push([[tx * w0, ty * w0, z0], [sx * w1, sy * w1, z1], rp * 0.4, c]);
      }
    }
  }
  // Arcos de la base: en cada cara, un arco de celosía de pata a pata (0-45 m).
  for (let k = 0; k < 4; k++) {
    const [sx, sy] = esq[k];
    const [tx, ty] = esq[(k + 1) % 4];
    const pts: V3[] = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      const z = 6 + 39 * Math.sin(Math.PI * u) ** 0.6;
      const ww = w(z);
      pts.push([(sx + (tx - sx) * u) * ww, (sy + (ty - sy) * u) * ww, z]);
    }
    for (let i = 0; i < 12; i++) lista.push([pts[i], pts[i + 1], 0.8, naranja]);
    for (let i = 1; i < 12; i += 2) {
      const [x, y, z] = pts[i];
      lista.push([pts[i], [x * 1.0, y * 1.0, 45], 0.35, naranja]);
      void z;
    }
  }
  for (const [a, b, r, c] of lista) t.pieza('pintura', tuboG(6), {matriz: entre(a, b, r), color: c, ao: 0.92, rampa: 6});
  // Antena superior (270-332,9 m): mástil escalonado en bandas.
  const mastil: [number, number, number, number][] = [[270, 285, 2.6, 2.3], [285, 300, 1.9, 1.7], [300, 315, 1.4, 1.2], [315, 332.9, 0.8, 0.3]];
  mastil.forEach(([z0, z1, r0, r1], i) => t.pieza('pintura', cilG(r0, r1, z1 - z0, 10), {matriz: M(0, 0, z0), color: i % 2 ? blanco : naranja, pliegue: 0.7, ao: 0.95}));
  baliza(t, 0, 0, 332.9, 0.8);
  // Main Deck (dos plantas, 145-157 m, ~36 m) y Top Deck (~248-253 m), acristalados.
  t.pieza('mirador', loftG([anillo(radios(poligono(8, 20, Math.PI / 8), 8), 145, 0.92), anillo(radios(poligono(8, 20, Math.PI / 8), 8), 150, 1.0),
    anillo(radios(poligono(8, 20, Math.PI / 8), 8), 157, 0.96)]), {uv: 'propia', pliegue: 0.3, ao: 0.85});
  t.pieza('blanco', cilG(18.8, 15, 2.2, 8), {matriz: M(0, 0, 157).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 8))});
  t.pieza('mirador', loftG([anillo(radios(poligono(8, 9.5, Math.PI / 8), 8), 247), anillo(radios(poligono(8, 9.5, Math.PI / 8), 8), 254)]), {uv: 'propia', pliegue: 0.3});
  t.pieza('blanco', cilG(9.5, 7, 1.6, 8), {matriz: M(0, 0, 254).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 8))});
  // Edificio FootTown bajo las patas (5 plantas).
  t.pieza('base', cajaG(68, 58, 22), {matriz: M(0, -2, 0), ao: 0.8});
  t.pieza('blanco', cajaG(69, 59, 1.4), {matriz: M(0, -2, 22)});
  return normalizar(t.volcar(g), {tipo: 'torre'});
};

// ── Utilidades de monumentos: arcos, anillos rectangulares, superficies y prismas inclinados ──────────────

/** Anillo rectangular [x0, x1] × [y0, y1] con n puntos por lado (antihorario desde (x1, y0)). */
export const anilloRect = (x0: number, x1: number, y0: number, y1: number, z: number, n = 4): Anillo => {
  const pts: V3[] = [];
  const lados: [P2, P2][] = [[[x1, y0], [x1, y1]], [[x1, y1], [x0, y1]], [[x0, y1], [x0, y0]], [[x0, y0], [x1, y0]]];
  for (const [a, b] of lados) {
    for (let i = 0; i < n; i++) {
      const k = i / n;
      pts.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, z]);
    }
  }
  return {z, pts};
};

/**
 * Semiluz de un arco a la altura z: arranque en zs con semiluz s y clave en zc. Si la flecha (zc − zs) no pasa de s,
 * arco de medio punto o rebajado (elipse); si la pasa, apuntado de dos centros (arco persa / mogol).
 */
export const semiluz = (z: number, s: number, zs: number, zc: number) => {
  if (z <= zs) return s;
  if (z >= zc) return 0;
  const h = zc - zs;
  if (h <= s + 1e-6) return s * Math.sqrt(Math.max(0, 1 - ((z - zs) / h) ** 2));
  const c = (h * h - s * s) / (2 * s);
  return Math.max(0, -c + Math.sqrt((s + c) ** 2 - (z - zs) ** 2));
};
/** Contorno (x, z) de un vano en arco desde z0, de derecha a izquierda pasando por la clave. */
export const arcoPts = (s: number, zs: number, zc: number, z0 = 0, n = 16): P2[] => {
  const pts: P2[] = [[s, z0]];
  const zk = (i: number) => zs + (zc - zs) * Math.sin((Math.PI / 2) * (i / n));
  for (let i = 0; i < n; i++) pts.push([semiluz(zk(i), s, zs, zc), zk(i)]);
  pts.push([0, zc]);
  for (let i = n - 1; i >= 0; i--) pts.push([-semiluz(zk(i), s, zs, zc), zk(i)]);
  pts.push([-s, z0]);
  return pts;
};

/** Hornacina o vano ciego en arco: lámina de grosor g con la cara en el plano x-z (mira a ±y), puesta con la matriz. */
export const vanoG = (clave: string, s: number, zs: number, zc: number, g: number, z0 = 0) => extruirG(`vano${clave}`, arcoPts(s, zs, zc, z0), g);

/** Superficie paramétrica (u, v ∈ [0, 1]) con normales suaves; uv en metros según la función dada. */
export const superficieG = (nu: number, nv: number, f: (u: number, v: number) => V3, fuv: (u: number, v: number) => P2) => {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      pos.push(...f(i / nu, j / nv));
      uv.push(...fuv(i / nu, j / nv));
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      idx.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};

/** Prisma de planta poligonal (antihoraria) desde z0 hasta una altura por vértice (cubierta plana inclinada). */
export const prismaInclinadoG = (pts: P2[], z0: number, zs: number[]) => {
  const pos: number[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ax, ay] = pts[i];
    const [bx, by] = pts[j];
    pos.push(ax, ay, z0, bx, by, z0, bx, by, zs[j], ax, ay, z0, bx, by, zs[j], ax, ay, zs[i]);
  }
  for (let i = 1; i < n - 1; i++) {
    pos.push(pts[0][0], pts[0][1], zs[0], pts[i][0], pts[i][1], zs[i], pts[i + 1][0], pts[i + 1][1], zs[i + 1]);
    pos.push(pts[0][0], pts[0][1], z0, pts[i + 1][0], pts[i + 1][1], z0, pts[i][0], pts[i][1], z0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
};

/** Media esfera (cúpula) de radio r abierta hacia abajo, o un cuarto de esfera (semicúpula) hacia +x (girar con la matriz). */
export const cupulaG = (r: number, cuarto = false, lados = 32) => memo(`cup${r}|${cuarto}|${lados}`, () => cuarto
  ? new THREE.SphereGeometry(r, lados, 10, 0, Math.PI, 0, Math.PI / 2).rotateX(Math.PI / 2).rotateZ(Math.PI / 2)
  : new THREE.SphereGeometry(r, lados, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2));

/** Tejado a cuatro aguas con aleros curvos (chino o japonés): anillos rectangulares de la planta del alero a la cumbrera. */
export const tejadoG = (clave: string, a: number, b: number, perfil: [number, number, number][], levante = 0, n = 10) => memo(`tej${clave}`, () => {
  // perfil: [entrante en x, entrante en y, altura]; el primero es el alero. levante: subida de las esquinas del alero.
  const an = perfil.map(([ix, iy, z], j) => {
    const r = anilloRect(-(a - ix), a - ix, -(b - iy), b - iy, z, n);
    if (levante && j <= 1) {
      const k = j === 0 ? 1 : 0.35;
      r.pts = r.pts.map(([x, y, zz]) => {
        const ex = Math.abs(x) / (a - ix);
        const ey = Math.abs(y) / (b - iy);
        return [x, y, zz + levante * k * Math.pow(Math.min(ex, ey), 6)] as V3;
      });
    }
    return r;
  });
  return loftG(an, true, true);
});

// ── Texturas propias de los monumentos ───────────────────────────────────────────

/** Azulejo de cuerda seca: paños azules con lazo menudo y ventana en arco con celosía (una por tesela). */
export const texAzulejo = (clave: string, fondo: string, motivo: string, ventana: boolean) => lienzo(`aa-azul-${clave}`, 256, 512, (c, W, H) => {
  const r = azar(clave.length * 71 + 5);
  c.fillStyle = fondo;
  c.fillRect(0, 0, W, H);
  // Lazo menudo: rejilla de rombos con botón claro.
  const p = 32;
  for (let y = 0; y < H; y += p) {
    for (let x = 0; x < W; x += p) {
      c.fillStyle = variar(motivo, r, 0.15);
      c.beginPath();
      c.moveTo(x + p / 2, y + 3);
      c.lineTo(x + p - 3, y + p / 2);
      c.lineTo(x + p / 2, y + p - 3);
      c.lineTo(x + 3, y + p / 2);
      c.closePath();
      c.fill();
      c.fillStyle = 'rgba(250,245,225,0.75)';
      c.fillRect(x + p / 2 - 2, y + p / 2 - 2, 4, 4);
    }
  }
  if (ventana) {
    // Ventana en arco de medio punto con celosía (oscura) y marco claro.
    const x0 = W * 0.22;
    const x1 = W * 0.78;
    const yA = H * 0.3;
    const yB = H * 0.88;
    c.fillStyle = '#E9E2C8';
    c.beginPath();
    c.moveTo(x0 - 8, yB + 8);
    c.lineTo(x0 - 8, yA);
    c.arc(W / 2, yA, (x1 - x0) / 2 + 8, Math.PI, 0);
    c.lineTo(x1 + 8, yB + 8);
    c.fill();
    c.fillStyle = '#1D2A35';
    c.beginPath();
    c.moveTo(x0, yB);
    c.lineTo(x0, yA);
    c.arc(W / 2, yA, (x1 - x0) / 2, Math.PI, 0);
    c.lineTo(x1, yB);
    c.fill();
    c.strokeStyle = 'rgba(200,190,160,0.55)';
    c.lineWidth = 2;
    for (let y = yA - (x1 - x0) / 2; y < yB; y += 14) {
      c.beginPath();
      c.moveTo(x0, y);
      c.lineTo(x1, y);
      c.stroke();
    }
    for (let x = x0; x < x1; x += 14) {
      c.beginPath();
      c.moveTo(x, yA - (x1 - x0) / 2);
      c.lineTo(x, yB);
      c.stroke();
    }
  }
  // Cenefas de inscripción arriba y abajo.
  c.fillStyle = '#123E7A';
  c.fillRect(0, 0, W, H * 0.07);
  c.fillRect(0, H * 0.95, W, H * 0.05);
  c.fillStyle = 'rgba(240,235,215,0.8)';
  for (let x = 4; x < W; x += 9) c.fillRect(x, H * 0.02 + r() * 6, 4 + r() * 4, 3);
});

/** Teja cerámica en espiga (Ópera de Sídney): piezas brillantes y mates en chevron, blanco crema. */
const texEspiga = () => lienzo('aa-espiga', 512, 512, (c, W, H) => {
  const r = azar(1957);
  c.fillStyle = '#CFCBBE';
  c.fillRect(0, 0, W, H);
  const n = 16;
  const p = W / n;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      // Cada panel de tejas («lid») tiene los bordes de pieza mate y el centro brillante.
      const borde = i % 4 === 0 || j % 6 === 0;
      c.fillStyle = borde ? variar('#DCD6C4', r, 0.03) : variar('#F4F1E8', r, 0.025);
      c.fillRect(i * p + 1, j * p + 1, p - 2, p - 2);
    }
  }
  c.strokeStyle = 'rgba(150,140,120,0.5)';
  c.lineWidth = 2;
  for (let i = 0; i <= n; i += 4) {
    c.beginPath();
    c.moveTo(i * p, 0);
    c.lineTo(i * p, H);
    c.stroke();
  }
  // Chevrones: líneas en V entre costillas.
  c.strokeStyle = 'rgba(160,150,130,0.35)';
  c.lineWidth = 1.5;
  for (let i = 0; i < n; i += 4) {
    for (let y = -H; y < H * 2; y += p * 3) {
      c.beginPath();
      c.moveTo(i * p, y);
      c.lineTo(i * p + 2 * p, y + p * 1.5);
      c.lineTo(i * p + 4 * p, y);
      c.stroke();
    }
  }
});

/** Muro cortina con la retícula diagonal irregular de la estructura (CCTV) pintada encima. */
const texMuroDiag = (f: Muro, color: string) => lienzo(`aa-diag-${f.clave}`, 1024, 1024, (c, W, H) => {
  pintarMuro(c, W, H, f);
  c.strokeStyle = color;
  c.lineCap = 'square';
  // Diagonales más densas donde la estructura trabaja más (doble trazo al azar) y abiertas en el resto.
  const r = azar(2008);
  c.lineWidth = 4;
  for (let i = -12; i < 24; i++) {
    const paso = 1 + (r() < 0.45 ? 1 : 0);
    for (let k = 0; k < paso; k++) {
      const x = (i + k * 0.5) * (W / 12);
      c.beginPath();
      c.moveTo(x, H);
      c.lineTo(x + H * (r() < 0.5 ? 1 : -1), 0);
      c.stroke();
    }
  }
  c.lineWidth = 4;
  for (let y = 0; y <= H; y += H / 8) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(W, y);
    c.stroke();
  }
});

/** Vidrio con la tesela de retícula diagonal. */
const vidrioDiag = (f: Muro, color: string, tile: P2, rug = 0.2, metal = 0.45) => mat(`vd${f.clave}`, () =>
  new THREE.MeshPhysicalMaterial({color: '#FFFFFF', map: texMuroDiag(f, color), roughness: rug, metalness: metal, clearcoat: 0.6,
    clearcoatRoughness: 0.15, envMapIntensity: 1.3, vertexColors: true}), tile);

/** Material con un lienzo cualquiera (azulejo, teja en espiga...). */
export const conTextura = (k: string, tex: THREE.Texture, tile: P2, rug = 0.6, extra: THREE.MeshPhysicalMaterialParameters = {}) => mat(k, () =>
  new THREE.MeshPhysicalMaterial({color: '#FFFFFF', map: tex, roughness: rug, vertexColors: true, ...extra}), tile);

// ── Tokyo Skytree (Tokio) ─────────────────────────────────────────────────────────
// 634 m (Tobu Tower Skytree, 2012). Celosía de tubos de acero en «Skytree white» (blanco azulado, aijiro) sobre una
// planta en triángulo equilátero de ~68 m de lado que se vuelve circular hacia los 300 m (perfiles «sori» y «mukuri»),
// con el pilar central de hormigón (shinbashira, 375 m) dentro. Tembo Deck en 340-350 m y Tembo Galleria (rampa en
// espiral) en 445-450 m; mástil de antenas de ~497 a 634 m. Incertidumbre: diámetros de cada nivel (Tembo Deck
// ~Ø 46 m, Galleria ~Ø 33 m, fuste ~Ø 26 m a 330 m) estimados de fotografías.
const tokyoSkytree = () => {
  const g = new THREE.Group();
  const t = new Taller({
    celosia: celosia('skytree', '#E6ECEF', [9, 9], 3, 0.09), anillo: acero('#DDE3E6', 0.35), nucleo: grano('skytree-nucleo', '#C9CCCB'),
    mirador: vidrio({clave: 'skytree-mir', cols: 12, filas: 4, modU: 2, modV: 3.4, cielo: '#C7D6DF', suelo: '#4A5B68', montante: '#EEF1F2',
      forjado: 0.2, colorForjado: '#F3F5F6'}),
    blanco: std('#EEF1F2', 0.45, 0.2), baliza: luz('#FF2A1A', 3), base: grano('skytree-base', '#B5B1A8'),
  });
  const N = 96;
  const tri = radios(poligono(3, 39.3, Math.PI / 2, 6), N);
  const rc = (z: number) => 26 - 13 * Math.min(1, z / 330);
  const e = (z: number) => 1 - 0.62 * Math.min(1, z / 330);
  const kz = (z: number) => {
    const u = Math.min(1, z / 300);
    return u * u * (3 - 2 * u);
  };
  const ring = (z: number) => tri.map((rt) => (1 - kz(z)) * rt * e(z) + kz(z) * rc(z));
  const an: Anillo[] = [];
  for (let z = 0; z <= 495; z += z < 330 ? 10 : 15) an.push(anillo(z < 330 ? ring(z) : radios(circulo(z < 450 ? 13 : 8.5), N), z));
  t.pieza('celosia', loftG(an, false, false), {uv: 'propia', ao: 0.85, rampa: 20});
  // Anillos horizontales cada 25 m y patas de esquina (tubos gruesos) siguiendo los vértices del triángulo.
  for (let z = 25; z < 330; z += 25) t.pieza('anillo', loftG([anillo(ring(z), z - 0.8, 1.01), anillo(ring(z), z + 0.8, 1.01)], false, false), {uv: 'propia', ao: 1});
  for (let k = 0; k < 3; k++) {
    const i = Math.round((k * N) / 3);
    const a = (i / N) * Math.PI * 2;
    const pts: V3[] = [];
    for (let z = 0; z <= 330; z += 15) pts.push([Math.cos(a) * ring(z)[i], Math.sin(a) * ring(z)[i], z]);
    barras(t, 'anillo', pts.slice(1).map((p, j) => [pts[j], p, 2.2 - j * 0.06] as [V3, V3, number]), 8);
  }
  // Pilar central de hormigón.
  t.pieza('nucleo', cilG(8, 7, 375, 24), {pliegue: 0.6, ao: 0.7, rampa: 40});
  // Tembo Deck (340-350 m, tres plantas) y Tembo Galleria (445-450 m).
  t.pieza('blanco', cilG(14, 23, 6, 48), {matriz: M(0, 0, 334), pliegue: 0.6});
  t.pieza('mirador', cilG(23, 23, 11, 48), {matriz: M(0, 0, 340), pliegue: 0.6});
  t.pieza('blanco', cilG(23.6, 15, 6, 48), {matriz: M(0, 0, 351), pliegue: 0.6});
  t.pieza('blanco', cilG(13, 16.5, 4, 48), {matriz: M(0, 0, 441), pliegue: 0.6});
  t.pieza('mirador', cilG(16.5, 16.5, 7, 48), {matriz: M(0, 0, 445), pliegue: 0.6});
  t.pieza('blanco', cilG(16.8, 9, 4, 48), {matriz: M(0, 0, 452), pliegue: 0.6});
  // Mástil de antenas (497-634 m) en tramos con plataformas.
  aguja(t, 'blanco', 0, 0, [[495, 540, 6.5, 5.5], [540, 585, 4.6, 3.8], [585, 615, 2.8, 2.2], [615, 634, 1.4, 0.4]], 16);
  for (const z of [520, 560, 600]) t.pieza('anillo', cilG(7.5 - (z - 520) / 25, 7.5 - (z - 520) / 25, 1.5, 16), {matriz: M(0, 0, z)});
  // Zócalo triangular de cuatro plantas (el centro comercial Tokyo Solamachi queda fuera).
  t.pieza('base', loftG([anillo(radios(poligono(3, 52, Math.PI / 2, 12), 48), 0), anillo(radios(poligono(3, 52, Math.PI / 2, 12), 48), 16)]), {uv: 'propia', pliegue: 0.5});
  return normalizar(t.volcar(g), {tipo: 'torre'});
};

// ── Torre de la Perla Oriental (Shanghái) ─────────────────────────────────────────
// 468 m (1994). Tres columnas de Ø 9 m y tres patas inclinadas (~60°) que llegan a la esfera baja (Ø 50 m, centro a
// ~93 m); esfera alta Ø 45 m (centro a ~263 m) y «módulo espacial» Ø 14 m a ~350 m; cinco esferas menores entre las
// dos grandes y tres en la base. Esferas acristaladas en rosa-magenta. Incertidumbre: radio de la planta de columnas
// (~11 m) y apoyos de las patas (~42 m del eje), estimados.
const perlaOriental = () => {
  const g = new THREE.Group();
  const esfera: Muro = {clave: 'perla', cols: 10, filas: 6, modU: 3, modV: 3, cielo: '#E57AA6', suelo: '#7E1E4B', montante: '#D7C9CF', gm: 0.08, brillo: 0.7};
  const t = new Taller({
    esfera: mat('perla-esf', () => new THREE.MeshPhysicalMaterial({color: '#FFFFFF', map: texMuro(esfera), roughness: 0.15, metalness: 0.5,
      clearcoat: 0.8, vertexColors: true})),
    hormigon: grano('perla-horm', '#E3E1DC', 'rgba(70,60,50,A)', [14, 14], 0.7), acero: acero('#D2D6D9', 0.3), baliza: luz('#FF2A1A', 3),
    plata: acero('#B8BEC4', 0.25), base: grano('perla-base', '#BDB6AA'),
  });
  const rc = 11;
  for (let k = 0; k < 3; k++) {
    const a = Math.PI / 2 + (k * 2 * Math.PI) / 3;
    const x = Math.cos(a) * rc;
    const y = Math.sin(a) * rc;
    t.pieza('hormigon', cilG(4.5, 4.5, 290, 20), {matriz: M(x, y, 0), pliegue: 0.6, ao: 0.75, rampa: 20});
    // Pata inclinada desde ~42 m del eje hasta la esfera baja, con su esfera de apoyo.
    const b = a + Math.PI / 3;
    const pie: V3 = [Math.cos(b) * 42, Math.sin(b) * 42, 0];
    const cabeza: V3 = [Math.cos(b) * 12, Math.sin(b) * 12, 74];
    t.pieza('hormigon', tuboG(16), {matriz: entre(pie, cabeza, 3.6), pliegue: 0.6, ao: 0.8});
    t.pieza('esfera', esferaG(6, 20, 14), {matriz: M(pie[0], pie[1], 4), uv: 'unidad', rep: [4, 2], pliegue: 0.8});
    // Esferas menores entre las dos grandes (alternas en las columnas).
    t.pieza('esfera', esferaG(5.5, 18, 12), {matriz: M(x * 1.55, y * 1.55, 150 + k * 22), uv: 'unidad', rep: [3, 2]});
    if (k < 2) t.pieza('esfera', esferaG(5.5, 18, 12), {matriz: M(-x * 1.4, -y * 1.4, 200 + k * 18), uv: 'unidad', rep: [3, 2]});
  }
  // Anillos de unión de las columnas.
  for (const z of [140, 190, 230]) t.pieza('hormigon', cilG(rc + 5.5, rc + 5.5, 3, 24), {matriz: M(0, 0, z)});
  t.pieza('esfera', esferaG(25, 40, 28), {matriz: M(0, 0, 93), uv: 'unidad', rep: [14, 7], pliegue: 0.8, ao: 0.85});
  t.pieza('esfera', esferaG(22.5, 40, 28), {matriz: M(0, 0, 263), uv: 'unidad', rep: [12, 6], pliegue: 0.8, ao: 0.9});
  // Cinturones plateados (miradores) de las esferas.
  t.pieza('plata', cilG(25.4, 25.4, 3, 48), {matriz: M(0, 0, 91)});
  t.pieza('plata', cilG(22.9, 22.9, 3, 48), {matriz: M(0, 0, 261)});
  // Fuste superior, módulo espacial y antena.
  t.pieza('hormigon', cilG(6, 4.5, 70, 20), {matriz: M(0, 0, 284), pliegue: 0.6});
  t.pieza('esfera', esferaG(7, 24, 16), {matriz: M(0, 0, 350), uv: 'unidad', rep: [5, 3], pliegue: 0.8});
  aguja(t, 'acero', 0, 0, [[356, 380, 3.2, 2.8], [380, 420, 2.4, 1.8], [420, 450, 1.5, 1], [450, 468, 0.8, 0.25]], 12);
  t.pieza('base', loftG([anillo(radios(circulo(52), 64), 0), anillo(radios(circulo(48), 64), 6)]), {uv: 'propia'});
  return normalizar(t.volcar(g), {tipo: 'torre'});
};

// ── Jin Mao (Shanghái) ────────────────────────────────────────────────────────────
// 420,5 m (CTBUH), 88 plantas, SOM 1999. Pagoda moderna: planta cuadrada con esquinas en doble escalón (~54 m) que se
// estrecha en 16 tramos, cada uno 1/8 más bajo que el anterior, con cornisa volada en cada tramo; corona escalonada y
// aguja. Muro cortina con retícula de aluminio plateado. Incertidumbre: anchos de cada tramo (de 54 a ~30 m)
// estimados de alzados.
const jinMao = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'jinmao', cols: 12, filas: 8, modU: 1.5, modV: 4, cielo: '#9EB0BC', suelo: '#2F3B45', montante: '#D5D9DC',
      forjado: 0.16, colorForjado: '#C6CCD0', aletas: 2, colorAletas: '#E1E4E6', brillo: 0.55}, '#FFFFFF', 0.2, 0.55),
    cornisa: acero('#C9CED2', 0.3), aguja: acero('#D4D8DB', 0.25), baliza: luz('#FF2A1A', 3), podio: grano('jinmao-pod', '#A9A49B'),
  });
  const N = 96;
  const diente = (a: number, n: number) => radios(union(rect(-a, a, -(a - 2 * n), a - 2 * n), rect(-(a - 2 * n), a - 2 * n, -a, a),
    rect(-(a - n), a - n, -(a - n), a - n)), N);
  const planta = diente(27, 3.2);
  let z = 0;
  let h = 47;
  for (let i = 0; i < 16; i++) {
    const e0 = 1 - 0.45 * (i / 16);
    const e1 = e0 - 0.012;
    t.pieza('vidrio', pilaG([{z0: z, z1: z + h, r: planta, e0, e1}]), {uv: 'propia', pliegue: 0.4, ao: i === 0 ? 0.75 : 0.88, rampa: 8});
    // Cornisa volada de cada tramo.
    t.pieza('cornisa', pilaG([{z0: z + h - 1.6, z1: z + h, r: planta, e0: e1 + 0.04, e1: e1 + 0.05}]), {uv: 'propia', pliegue: 0.4, ao: 1});
    z += h;
    h *= 7 / 8;
  }
  // Corona en cuatro escalones y aguja hasta 420,5 m.
  const e = 1 - 0.45;
  t.pieza('vidrio', pilaG([{z0: z, z1: z + 10, r: planta, e0: e * 0.92, e1: e * 0.86}, {z0: z + 10, z1: z + 18, r: planta, e0: e * 0.72, e1: e * 0.66},
    {z0: z + 18, z1: z + 26, r: planta, e0: e * 0.5, e1: e * 0.42}, {z0: z + 26, z1: z + 34, r: planta, e0: e * 0.3, e1: e * 0.2}]), {uv: 'propia', pliegue: 0.4, ao: 0.95});
  for (const [dz, k] of [[10, 0.92], [18, 0.72], [26, 0.5]] as P2[]) t.pieza('cornisa', pilaG([{z0: z + dz - 1, z1: z + dz, r: planta, e0: e * k, e1: e * k}]), {uv: 'propia', pliegue: 0.4});
  aguja(t, 'aguja', 0, 0, [[z + 34, z + 50, 3, 2.4], [z + 50, 400, 1.8, 1.2], [400, 420.5, 0.9, 0.2]], 8);
  t.pieza('podio', cajaG(110, 80, 20), {matriz: M(0, -20, 0), ao: 0.8});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Ping An Finance Center (Shenzhen) ─────────────────────────────────────────────
// 599,1 m (CTBUH; la aguja de 60 m prevista no se instaló), 115 plantas, KPF 2017. Planta cuadrada de ~56 m con
// esquinas achaflanadas por las que suben ocho megapilares; nervios verticales de acero inoxidable en las caras y
// coronación que se afila en punta desde ~550 m. Incertidumbre: chaflanes (~10 m) y ley de estrechamiento estimados.
const pingAn = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'pingan', cols: 16, filas: 8, modU: 1.5, modV: 4.6, cielo: '#B6C4CE', suelo: '#46525C', montante: '#DADDE0',
      aletas: 1, colorAletas: '#EDEFF0', gm: 0.08, brillo: 0.6}, '#FFFFFF', 0.18, 0.55),
    pilar: acero('#D9DCDE', 0.3), corona: acero('#E2E5E7', 0.22), baliza: luz('#FF2A1A', 3), podio: grano('pingan-pod', '#B4AFA6'),
  });
  const N = 96;
  const a = 28;
  const ch = 10;
  const planta = radios(convexo([[a, -a + ch], [a, a - ch], [a - ch, a], [-a + ch, a], [-a, a - ch], [-a, -a + ch], [-a + ch, -a], [a - ch, -a]]), N);
  const e = (z: number) => 1 - 0.18 * Math.pow(Math.min(z, 550) / 550, 1.4);
  const an: Anillo[] = [];
  for (let z = 0; z <= 550; z += 25) an.push(anillo(planta, z, e(z)));
  // Coronación: se afila de 550 a 599,1 m.
  for (const [z, k] of [[565, 0.72], [578, 0.48], [590, 0.24], [599.1, 0.03]] as P2[]) an.push(anillo(planta, z, e(550) * k));
  t.pieza('vidrio', loftG(an, true, true), {uv: 'propia', pliegue: 0.35, ao: 0.78, rampa: 14});
  // Megapilares en los chaflanes (dos por chaflán).
  for (let k = 0; k < 4; k++) {
    const ang = Math.PI / 4 + (k * Math.PI) / 2;
    for (const s of [-1, 1]) {
      const d = (a - ch / 2) * Math.SQRT2 * 0.98;
      const off = s * ch * 0.28;
      const px = (z: number) => (Math.cos(ang) * d - Math.sin(ang) * off) * e(z) * 1.01;
      const py = (z: number) => (Math.sin(ang) * d + Math.cos(ang) * off) * e(z) * 1.01;
      const pts: [V3, V3, number][] = [];
      for (let z = 0; z < 550; z += 50) pts.push([[px(z), py(z), z], [px(z + 50), py(z + 50), z + 50], 1.3]);
      barras(t, 'pilar', pts, 8);
    }
  }
  // Fajas de las plantas técnicas cada ~90 m.
  for (let z = 90; z < 550; z += 90) t.pieza('corona', loftG([anillo(planta, z - 1.5, e(z) * 1.012), anillo(planta, z + 1.5, e(z) * 1.012)], false, false), {uv: 'propia', pliegue: 0.4});
  baliza(t, 0, 0, 599.1, 1);
  t.pieza('podio', cajaG(120, 90, 30), {matriz: M(0, -15, 0), ao: 0.8});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Sede de la CCTV (Pekín) ───────────────────────────────────────────────────────
// 234 m, OMA (Koolhaas y Scheeren) 2012. Bucle continuo: dos torres que se inclinan 6° unidas abajo por una base de
// nueve plantas en «L» y arriba por un voladizo en «L» de 13 plantas que vuela sobre la esquina sin apoyo. Fachada de
// vidrio gris con la retícula diagonal de la estructura. Incertidumbre: plantas de las torres (~50 × 42 m) y huella
// total (~140 × 130 m) estimadas.
const cctvPekin = () => {
  const g = new THREE.Group();
  const f: Muro = {clave: 'cctv', cols: 16, filas: 16, modU: 2.5, modV: 4.2, cielo: '#C3C8CB', suelo: '#7D858A', montante: '#A9AFB3', gm: 0.04, brillo: 0.6};
  const t = new Taller({
    vidrio: vidrioDiag(f, '#4A5054', [40, 67], 0.25, 0.35), techo: std('#8E9294', 0.75), plaza: grano('cctv-plaza', '#BBB5AA'),
  });
  const tg = Math.tan(THREE.MathUtils.degToRad(6));
  const corte = (dx: number, dy: number) => new THREE.Matrix4().makeShear(0, 0, 0, 0, dx, dy);
  // Torre 1 (suroeste) se inclina al norte; torre 2 (noreste) se inclina al oeste. Arranque del voladizo a 162 m.
  const zv = 162;
  t.pieza('vidrio', cajaG(50, 42, zv), {matriz: M(-48, -42, 0).multiply(corte(0, tg)), ao: 0.78, rampa: 12});
  t.pieza('vidrio', cajaG(42, 50, zv), {matriz: M(48, 42, 0).multiply(corte(-tg, 0)), ao: 0.78, rampa: 12});
  // Base en «L» (9 plantas, ~50 m): de la torre 1 al este y luego al norte hasta la torre 2.
  t.pieza('vidrio', cajaG(142, 42, 50), {matriz: M(-2, -42, 0), ao: 0.78, rampa: 10});
  t.pieza('vidrio', cajaG(42, 88, 50), {matriz: M(48, 23, 0), ao: 0.78, rampa: 10});
  // Voladizo en «L» (162-234 m) sobre las cabezas inclinadas (torre 1: y −46…−4; torre 2: x 10…52), que vuela sobre
  // la esquina noroeste (x −73…−23, y 17…67), sin apoyo debajo.
  for (const [w, l, x, y] of [[50, 113, -48, 10.5], [75, 50, 14.5, 42]]) {
    t.pieza('vidrio', cajaG(w, l, 72), {matriz: M(x, y, zv), ao: 0.9, rampa: 6});
    t.pieza('techo', cajaG(w - 1, l - 1, 0.8), {matriz: M(x, y, zv + 72)});
  }
  t.pieza('plaza', cajaG(200, 190, 0.8), {});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Lotte World Tower (Seúl) ──────────────────────────────────────────────────────
// 554,5 m (CTBUH), 123 plantas, KPF 2017. Cono de planta cuadrada con esquinas redondeadas (~69 m en la base) que se
// afila suavemente; una costura vertical en el centro de cada cara; linterna de celosía abierta en lo alto (desde
// ~500 m). Vidrio plateado claro. Incertidumbre: ley de estrechamiento y ancho a 500 m (~27 m) estimados.
const lotteWorldTower = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'lotte', cols: 16, filas: 8, modU: 1.5, modV: 4.2, cielo: '#D3DEE5', suelo: '#7B8C98', montante: '#EEF1F3',
      gm: 0.05, brillo: 0.75}, '#FFFFFF', 0.15, 0.4),
    costura: acero('#6F7B83', 0.4), linterna: celosia('lotte', '#E9EDF0', [8, 8], 4, 0.07), baliza: luz('#FF2A1A', 3),
    podio: vidrio({clave: 'lotte-pod', cols: 10, filas: 4, modU: 3, modV: 5, cielo: '#C4CED4', suelo: '#59666E', montante: '#DADFE2', forjado: 0.25, colorForjado: '#E4E6E7'}),
  });
  const N = 128;
  const base = superelipse(34.5, 34.5, 5);
  const costura: Polar = (a) => {
    let d = Infinity;
    for (let k = 0; k < 4; k++) d = Math.min(d, Math.abs(Math.atan2(Math.sin(a - (k * Math.PI) / 2), Math.cos(a - (k * Math.PI) / 2))));
    return base(a) * (1 - 0.035 * Math.max(0, 1 - d / 0.05));
  };
  const r = radios(costura, N);
  const e = (z: number) => 1 - 0.66 * Math.pow(z / 554.5, 1.55);
  const an: Anillo[] = [];
  for (let z = 0; z <= 500; z += 20) an.push(anillo(r, z, e(z)));
  t.pieza('vidrio', loftG(an, true, true), {uv: 'propia', pliegue: 0.5, ao: 0.78, rampa: 14});
  const lin: Anillo[] = [];
  for (let z = 500; z <= 554.5; z += 54.5 / 4) lin.push(anillo(r, z, e(z) * (1 - 0.7 * ((z - 500) / 54.5) ** 1.5)));
  t.pieza('linterna', loftG(lin, false, false), {uv: 'propia', pliegue: 0.5, ao: 1});
  // Costuras: listón oscuro en el centro de cada cara.
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const pts: [V3, V3, number][] = [];
    for (let z = 0; z < 500; z += 50) {
      const p0 = base(a) * e(z) * 0.975;
      const p1 = base(a) * e(z + 50) * 0.975;
      pts.push([[Math.cos(a) * p0, Math.sin(a) * p0, z], [Math.cos(a) * p1, Math.sin(a) * p1, z + 50], 0.9]);
    }
    barras(t, 'costura', pts, 6);
  }
  baliza(t, 0, 0, 554.5, 1);
  t.pieza('podio', loftG([anillo(radios(superelipse(95, 60, 3), 64), 0, 1, 0, 0, -50), anillo(radios(superelipse(95, 60, 3), 64), 32, 1, 0, 0, -50)]), {uv: 'propia', pliegue: 0.5});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Hotel Ryugyong (Pionyang) ─────────────────────────────────────────────────────
// 330 m, 105 plantas (iniciado en 1987; fachada de vidrio terminada en 2011, sin abrir). Pirámide de tres alas a 120°,
// cada una con caras a ~75°, que convergen en un cono de ocho anillos y un remate. Incertidumbre: largo de las alas
// en la base (~100 m desde el eje) y ancho (~36 m) estimados de fotografías y planos de la época.
const ryugyong = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'ryugyong', cols: 16, filas: 8, modU: 1.6, modV: 3.2, cielo: '#CBD8E1', suelo: '#7890A0', montante: '#DCE3E8',
      gm: 0.05, brillo: 0.8}, '#FFFFFF', 0.16, 0.4),
    anillo: acero('#7D8A93', 0.4), hormigon: grano('ryu-horm', '#A9A69F'), baliza: luz('#FF2A1A', 3),
  });
  const N = 192;
  const alas = [Math.PI / 2, Math.PI / 2 + (2 * Math.PI) / 3, Math.PI / 2 + (4 * Math.PI) / 3];
  const planta = (L: number, w: number) => radios(union(...alas.map((a) => rect(-w / 2, L, -w / 2, w / 2, a)), poligono(6, w * 0.62, 0)), N);
  const an: Anillo[] = [];
  for (let z = 0; z <= 255; z += 15) {
    const k = z / 255;
    an.push(anillo(planta(100 - 82 * k, 36 - 12 * k), z));
  }
  t.pieza('vidrio', loftG(an, true, true), {uv: 'propia', pliegue: 0.3, ao: 0.78, rampa: 14});
  // Cono superior (255-315 m) con ocho anillos salientes y remate.
  const cono: Tramo[] = [];
  for (let i = 0; i < 8; i++) {
    const z0 = 255 + i * 7.5;
    cono.push({z0, z1: z0 + 7.5, r: radios(circulo(1), 48), e0: 26 - i * 2.4, e1: 24.5 - i * 2.4});
    t.pieza('anillo', cilG(26.6 - i * 2.4, 26.6 - i * 2.4, 1.6, 48), {matriz: M(0, 0, z0 + 6)});
  }
  t.pieza('vidrio', pilaG(cono), {uv: 'propia', pliegue: 0.5, ao: 0.95});
  t.pieza('hormigon', cilG(8, 5, 12, 24), {matriz: M(0, 0, 315), pliegue: 0.6});
  aguja(t, 'anillo', 0, 0, [[327, 330, 2, 0.5]], 8);
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Bank of China Tower (Hong Kong) ───────────────────────────────────────────────
// 367,4 m con los mástiles (CTBUH; azotea 315 m), 72 plantas, I. M. Pei 1990. Planta cuadrada de 52 m partida por las
// diagonales en cuatro prismas triangulares que terminan a distinta altura (plantas 25, 38, 51 y 70) con cubiertas
// inclinadas de vidrio; las riostras en «X» de la estructura se leen en blanco sobre el vidrio. Zócalo de granito.
// Incertidumbre: altura de cada módulo de «X» (~52 m) y pendiente de las cubiertas estimadas.
const bankOfChina = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'boc', cols: 16, filas: 12, modU: 1.62, modV: 4.33, cielo: '#9DB0BF', suelo: '#2F3E4B', montante: '#B9C4CC',
      gm: 0.05, brillo: 0.6}, '#FFFFFF', 0.16, 0.5),
    riostra: std('#E9ECEE', 0.4, 0.3), mastil: acero('#D3D7DA', 0.3), granito: silleria('boc-gran', '#8E8A84', 6, 4, '#6B6762', [12, 9], 0.2, 1),
    baliza: luz('#FF2A1A', 3),
  });
  const a = 26;
  const C: P2 = [0, 0];
  // Cuadrantes (antihorario): sur, este, norte, oeste, con la altura del vértice central de su cubierta.
  const quad: {pts: P2[]; z: number}[] = [
    {pts: [C, [-a, -a], [a, -a]], z: 117},
    {pts: [C, [a, -a], [a, a]], z: 175},
    {pts: [C, [a, a], [-a, a]], z: 233},
    {pts: [C, [-a, a], [-a, -a]], z: 315},
  ];
  const zb = 18;
  quad.forEach(({pts, z}, i) => {
    const caida = i === 3 ? 22 : 15;
    t.pieza('vidrio', prismaInclinadoG(pts, zb, [z, z - caida, z - caida]), {ao: 0.82, rampa: 12});
    // Riostras de la cara exterior: módulos en «X» de ~52 m, montantes de esquina y fajas horizontales.
    const [p, q] = [pts[1], pts[2]];
    const n: P2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const ln = Math.hypot(n[0], n[1]);
    const off = (u: P2): P2 => [u[0] + (n[0] / ln) * 0.6, u[1] + (n[1] / ln) * 0.6];
    const P = off(p);
    const Q = off(q);
    const tope = z - caida;
    const lista: [V3, V3, number][] = [[[P[0], P[1], zb], [P[0], P[1], tope], 1.1], [[Q[0], Q[1], zb], [Q[0], Q[1], tope], 1.1]];
    const mod = (tope - zb) / Math.max(1, Math.round((tope - zb) / 52));
    for (let z0 = zb; z0 < tope - 1; z0 += mod) {
      const z1 = z0 + mod;
      lista.push([[P[0], P[1], z0], [Q[0], Q[1], z1], 0.8], [[Q[0], Q[1], z0], [P[0], P[1], z1], 0.8], [[P[0], P[1], z1], [Q[0], Q[1], z1], 0.7]);
    }
    barras(t, 'riostra', lista, 6);
  });
  // Mástiles gemelos sobre la cubierta del último prisma (hasta 367,4 m).
  for (const y of [-14, 14]) aguja(t, 'mastil', -16, y, [[290, 330, 1.6, 1.2], [330, 367.4, 0.9, 0.3]], 8);
  t.pieza('granito', loftG([anilloRect(-48, 48, -40, 40, 0), anilloRect(-48, 48, -40, 40, zb)]), {uv: 'propia', pliegue: 0.3, ao: 0.8});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Burj Al Arab (Dubái) ──────────────────────────────────────────────────────────
// 321 m con el mástil (Atkins, Tom Wright, 1999), sobre una isla artificial a 280 m de la costa. Planta en «V»: dos
// alas de habitaciones que se juntan en la espina (mástil) del lado del mar, y entre sus extremos la vela de tejido
// de PTFE blanco (atrio) que mira a tierra y se curva hasta cerrarse en la espina a ~200 m. Exoesqueleto de tubos
// blancos en «X» sobre las alas, helipuerto volado a ~210 m y restaurante Al Muntaha volado a ~200 m. Incertidumbre:
// fondo de la «V» (~95 m) y apertura de las alas (±22°) estimados de fotografías.
const burjAlArab = () => {
  const g = new THREE.Group();
  const t = new Taller({
    ala: vidrio({clave: 'arab', cols: 12, filas: 8, modU: 1.8, modV: 3.6, cielo: '#9FC0C8', suelo: '#365860', montante: '#E9ECEB',
      forjado: 0.12, colorForjado: '#F2F3F1', brillo: 0.6}),
    vela: mat('arab-vela', () => new THREE.MeshPhysicalMaterial({color: '#F7F6F2', roughness: 0.55, sheen: 0.5, side: THREE.DoubleSide, vertexColors: true})),
    tubo: std('#F4F4F1', 0.4, 0.2), helipuerto: std('#E2E3DF', 0.6), isla: grano('arab-isla', '#D8C9A6', 'rgba(120,95,60,A)', [10, 10]),
    agua: agua(), baliza: luz('#FF2A1A', 3), muntaha: vidrio({clave: 'arab-mun', cols: 8, filas: 2, modU: 2, modV: 3, cielo: '#A9C2CC', suelo: '#38525B', montante: '#F0F0EE'}),
  });
  const yE = 40;
  const D = (z: number) => 95 * Math.pow(Math.max(0, 1 - Math.pow(z / 206, 2.4)), 0.55) + 4;
  const ap = THREE.MathUtils.degToRad(22);
  const nAla = 8;
  const nVela = 16;
  const extremos = (z: number): [P2, P2] => {
    const d = D(z);
    return [[-Math.sin(ap) * d, yE - Math.cos(ap) * d], [Math.sin(ap) * d, yE - Math.cos(ap) * d]];
  };
  const alaAn: Anillo[] = [];
  const velaAn: Anillo[] = [];
  for (let z = 0; z <= 206; z += 206 / 24) {
    const [w, e] = extremos(z);
    const pts: V3[] = [];
    // Sentido antihorario: espina → extremo oeste → extremo este → espina.
    for (let i = 0; i <= nAla; i++) pts.push([w[0] * (i / nAla), yE + (w[1] - yE) * (i / nAla), z]);
    for (let i = nAla; i >= 0; i--) pts.push([e[0] * (i / nAla), yE + (e[1] - yE) * (i / nAla), z]);
    alaAn.push({z, pts});
    // Vela: arco que abomba hacia tierra (−y) entre los extremos.
    const vp: V3[] = [];
    const flecha = D(z) * 0.16;
    for (let i = 0; i <= nVela; i++) {
      const u = i / nVela;
      vp.push([w[0] + (e[0] - w[0]) * u, w[1] - Math.sin(Math.PI * u) * flecha, z]);
    }
    velaAn.push({z, pts: vp});
  }
  // Las alas se tejen como cinta abierta (dos caras) y la vela como lámina.
  t.pieza('ala', loftG(alaAn, false, false), {uv: 'propia', pliegue: 0.5, ao: 0.8, rampa: 10});
  t.pieza('vela', loftG(velaAn, false, false), {uv: 'propia', pliegue: 0.8, ao: 0.85, rampa: 10});
  // Cubierta: tapa a la altura 206 (el anillo ya casi cerrado sobre la espina).
  t.pieza('tubo', cilG(6, 4, 4, 16), {matriz: M(0, yE - 4, 204)});
  // Exoesqueleto: grandes «X» de tubo blanco en las aristas de las alas.
  const lista: [V3, V3, number][] = [];
  for (const s of [-1, 1]) {
    const pz = [0, 60, 110, 150, 180, 200];
    for (let i = 0; i < pz.length - 1; i++) {
      const [w0, e0] = extremos(pz[i]);
      const [w1, e1] = extremos(pz[i + 1]);
      const p0 = s < 0 ? w0 : e0;
      const p1 = s < 0 ? w1 : e1;
      lista.push([[p0[0] * 1.03, p0[1] - 1.5, pz[i]], [p1[0] * 1.03, p1[1] - 1.5, pz[i + 1]], 2.2]);
      lista.push([[p0[0] * 1.03, p0[1] - 1.5, pz[i]], [p1[0] * 0.45, yE + (p1[1] - yE) * 0.45, pz[i + 1]], 1.3]);
      lista.push([[p0[0] * 0.45, yE + (p0[1] - yE) * 0.45, pz[i]], [p1[0] * 1.03, p1[1] - 1.5, pz[i + 1]], 1.3]);
    }
  }
  barras(t, 'tubo', lista, 10);
  // Espina-mástil del lado del mar (hasta 321 m) con travesaños.
  t.pieza('tubo', cilG(4.5, 3.5, 206, 16), {matriz: M(0, yE + 3, 0), pliegue: 0.6});
  aguja(t, 'tubo', 0, yE + 3, [[206, 260, 3.4, 2.4], [260, 300, 2.2, 1.4], [300, 321, 1.2, 0.4]], 12);
  for (const z of [225, 250]) barras(t, 'tubo', [[[-7, yE + 3, z], [7, yE + 3, z], 0.7]], 8);
  // Helipuerto (~Ø 24 m) volado al oeste y Al Muntaha volado al este.
  t.pieza('helipuerto', cilG(12, 12, 1.4, 32), {matriz: M(-32, yE - 18, 210)});
  barras(t, 'tubo', [[[-24, yE - 14, 209], [-6, yE - 6, 190], 1.1], [[-24, yE - 22, 209], [-6, yE - 10, 190], 1.1]], 8);
  t.pieza('muntaha', esferaG(9, 24, 12), {matriz: M(30, yE - 14, 200).multiply(new THREE.Matrix4().makeScale(2.2, 1, 0.65)), uv: 'unidad', rep: [6, 2], pliegue: 0.8});
  // Isla artificial (en gota) y mar alrededor.
  const islaR = radios(union(disco(0, 20, 62), disco(0, -30, 46)), 64);
  t.pieza('isla', loftG([anillo(islaR, 0, 1.06), anillo(islaR, 6.5, 1)]), {uv: 'propia', pliegue: 0.6, ao: 0.9});
  t.pieza('agua', loftG([anillo(radios(circulo(1), 64), 0, 115, 0, 0, -5, 120), anillo(radios(circulo(1), 64), 0.5, 115, 0, 0, -5, 120)]), {uv: 'propia'});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Kingdom Centre (Riad) ─────────────────────────────────────────────────────────
// 302,3 m (CTBUH), 41 plantas, Ellerbe Becket y Omrania 2002. Planta en lente (~75 × 38 m) cuya mitad alta se abre en
// un vano parabólico invertido (desde ~183 m) entre dos cuernos unidos arriba por la Sky Bridge (~56 m, a ~300 m).
// Vidrio plateado reflectante. Incertidumbre: anchos de la lente y del vano estimados de alzados.
const kingdomCentre = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'kingdom', cols: 16, filas: 8, modU: 1.6, modV: 4.2, cielo: '#D2DCE2', suelo: '#7A8A96', montante: '#B9C3C9',
      gm: 0.05, brillo: 0.8}, '#FFFFFF', 0.14, 0.45),
    puente: acero('#B6BEC4', 0.3), podio: grano('kingdom-pod', '#C9BBA3', 'rgba(110,85,55,A)'), baliza: luz('#FF2A1A', 3),
  });
  const X = (z: number) => (z < 150 ? 37.5 : 37.5 - 9 * ((z - 150) / 152.3) ** 1.6);
  const B = (x: number) => 19 * Math.sqrt(Math.max(0, 1 - (x / 39) ** 2)) + 0.6;
  const zv = 183;
  // Vano: parábola con el fondo en 183 m y 50 m de ancho a 302 m.
  const xi = (z: number) => (z <= zv ? 0 : 25 * Math.sqrt((z - zv) / (302.3 - zv)));
  const n = 24;
  const lente = (x0: number, x1: number, z: number): Anillo => {
    const pts: V3[] = [];
    for (let i = 0; i <= n; i++) {
      const x = x1 + (x0 - x1) * (i / n);
      pts.push([x, B(x), z]);
    }
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * (i / n);
      pts.push([x, -B(x), z]);
    }
    return {z, pts};
  };
  const abajo: Anillo[] = [];
  for (let z = 0; z <= zv; z += zv / 12) abajo.push(lente(-X(z), X(z), z));
  t.pieza('vidrio', loftG(abajo, true, false), {uv: 'propia', pliegue: 0.6, ao: 0.78, rampa: 14});
  for (const s of [-1, 1]) {
    const cuerno: Anillo[] = [];
    for (let k = 0; k <= 16; k++) {
      const z = zv + ((302.3 - zv) * k) / 16;
      const x0 = Math.max(xi(z), 0.01);
      const x1 = Math.max(X(z), x0 + 0.5);
      const a = lente(x0, x1, z);
      if (s < 0) a.pts = a.pts.map(([x, y, zz]) => [-x, -y, zz] as V3);
      cuerno.push(a);
    }
    t.pieza('vidrio', loftG(cuerno, false, true), {uv: 'propia', pliegue: 0.6, ao: 1});
  }
  // Sky Bridge: tubo con celosía entre los cuernos a ~296 m.
  t.pieza('puente', cajaG(54, 4.2, 4.5), {matriz: M(0, 0, 293.5), ao: 0.9});
  barras(t, 'puente', [[[-26, 0, 289], [26, 0, 289], 0.5], [[-26, 2, 293.5], [0, 2, 289], 0.35], [[26, 2, 293.5], [0, 2, 289], 0.35]], 6);
  baliza(t, -28, 0, 302.3, 0.9);
  baliza(t, 28, 0, 302.3, 0.9);
  t.pieza('podio', loftG([anillo(radios(superelipse(105, 70, 4), 64), 0), anillo(radios(superelipse(105, 70, 4), 64), 18)]), {uv: 'propia', pliegue: 0.5, ao: 0.85});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Torre Azadi (Teherán) ─────────────────────────────────────────────────────────
// 45 m (Hossein Amanat, 1971), revestida de ~8.000 bloques de mármol blanco de Isfahán. Arco apuntado persa en el eje
// largo (~63 m de base) y arco menor en el transversal (~42 m), con los costados que se curvan hacia un cuerpo
// superior rematado en bóveda. Incertidumbre: huella (63 × 42 m), luces y claves de los arcos (21 y 13 m) estimadas.
const torreAzadi = () => {
  const g = new THREE.Group();
  const t = new Taller({
    marmol: silleria('azadi', '#E9E5DB', 10, 6, '#C9C2B4', [6, 4.5], 0.4, 1.2), sombra: std('#6F6A60', 0.9),
    turquesa: std('#3F8E93', 0.5, 0.1), plaza: grano('azadi-plaza', '#C6BBA6'),
  });
  // Semiancho X(z) del eje largo y semifondo B(z) del corto: hiperbólicos hasta el cuello (~30 m).
  const X = (z: number) => (z < 30 ? 11 + 20.5 * Math.pow(1 - z / 30, 1.9) : 11 - 0.12 * (z - 30));
  const Bz = (z: number) => (z < 30 ? 8.5 + 12.5 * Math.pow(1 - z / 30, 1.9) : 8.5 - 0.08 * (z - 30));
  const sA = 9.5;
  const zsA = 5;
  const zcA = 22;
  const sB = 4.5;
  const zsB = 4;
  const zcB = 13;
  const n = 4;
  const dz = 1;
  // Pilares (z < 13): cuatro piezas en las esquinas; luego dos patas (z < 22) y el cuerpo entero.
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const an: Anillo[] = [];
      for (let z = 0; z <= zcB + 1e-6; z += dz) {
        const x0 = Math.min(semiluz(z, sA, zsA, zcA), X(z) - 0.5);
        const y0 = Math.min(semiluz(z, sB, zsB, zcB), Bz(z) - 0.5);
        const r = anilloRect(x0, X(z), y0, Bz(z), z, n);
        r.pts = r.pts.map(([x, y, zz]) => [x * sx, y * sy, zz] as V3);
        // Un espejo simple invierte el sentido del anillo: se reordena para que las normales sigan hacia fuera.
        if (sx * sy < 0) r.pts.reverse();
        an.push(r);
      }
      t.pieza('marmol', loftG(an, true, false), {uv: 'propia', pliegue: 0.6, ao: 0.82, rampa: 6});
    }
  }
  for (const sx of [-1, 1]) {
    const an: Anillo[] = [];
    for (let z = zcB; z <= zcA + 1e-6; z += dz) {
      const x0 = Math.max(0.02, semiluz(z, sA, zsA, zcA));
      const r = anilloRect(x0, X(z), -Bz(z), Bz(z), z, n);
      r.pts = r.pts.map(([x, y, zz]) => [x * sx, y * sx, zz] as V3);
      an.push(r);
    }
    t.pieza('marmol', loftG(an, false, false), {uv: 'propia', pliegue: 0.6, ao: 1});
  }
  const cuerpo: Anillo[] = [];
  for (let z = zcA; z <= 38; z += 2) cuerpo.push(anilloRect(-X(z), X(z), -Bz(z), Bz(z), z, n));
  // Bóveda superior: el rectángulo se redondea y cierra hasta 45 m.
  for (const [z, k] of [[40.5, 0.92], [42.5, 0.75], [44, 0.5], [45, 0.12]] as P2[]) cuerpo.push(anilloRect(-X(38) * k, X(38) * k, -Bz(38) * Math.sqrt(k), Bz(38) * Math.sqrt(k), z, n));
  t.pieza('marmol', loftG(cuerpo, false, true), {uv: 'propia', pliegue: 0.6, ao: 1});
  // Celosía de ventanas turquesa del cuerpo superior (bajo la bóveda), en las cuatro caras.
  for (const [w, x, y, rz] of [[X(34) * 1.2, 0, -Bz(34), 0], [X(34) * 1.2, 0, Bz(34), 0], [Bz(34) * 1.1, X(34), 0, Math.PI / 2], [Bz(34) * 1.1, -X(34), 0, Math.PI / 2]] as [number, number, number, number][]) {
    t.pieza('turquesa', cajaG(w, 0.6, 3.2), {matriz: M(x, y, 33.5, rz)});
  }
  // Plaza Azadi: óvalo ajardinado alrededor (se recorta a ~100 × 70 m; la real mide ~650 × 300 m).
  t.pieza('plaza', loftG([anillo(radios(superelipse(50, 36, 2), 64), 0), anillo(radios(superelipse(50, 36, 2), 64), 0.6)]), {uv: 'propia'});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Torre Milad (Teherán) ─────────────────────────────────────────────────────────
// 435 m hasta la antena (2007; la 6.ª torre de telecomunicaciones más alta). Fuste octogonal de hormigón, cabeza de
// 12 plantas en acero y vidrio entre ~250 y ~315 m (la más grande del mundo en su tipo), mástil de 120 m y base
// escalonada de seis plantas. Incertidumbre: diámetros del fuste (~28 a ~19 m) y de la cabeza (~62 m) estimados.
const torreMilad = () => {
  const g = new THREE.Group();
  const t = new Taller({
    hormigon: grano('milad', '#D9D6CF', 'rgba(70,60,50,A)', [14, 14], 0.75),
    cabeza: vidrio({clave: 'milad', cols: 16, filas: 6, modU: 2, modV: 3.6, cielo: '#9DB7C9', suelo: '#304657', montante: '#E3E6E8',
      forjado: 0.3, colorForjado: '#EEF0F1'}),
    blanco: std('#ECEDEB', 0.5, 0.2), mastil: acero('#D3D7DA', 0.3), baliza: luz('#FF2A1A', 3),
    base: vidrio({clave: 'milad-base', cols: 10, filas: 4, modU: 3, modV: 4.5, cielo: '#A7B6C0', suelo: '#45535D', montante: '#D6D9DB', forjado: 0.35, colorForjado: '#DCDDDA'}),
  });
  const oct = radios(poligono(8, 1, Math.PI / 8, 0.12), 64);
  t.pieza('hormigon', pilaG([{z0: 0, z1: 250, r: oct, e0: 15, e1: 10.5, pasos: 5}, {z0: 250, z1: 330, r: oct, e0: 10.5, e1: 9.5}]), {uv: 'propia', pliegue: 0.5, ao: 0.75, rampa: 30});
  // Cabeza: perfil de revolución en bandas de vidrio y cornisas blancas.
  const perfil: P2[] = [[10.5, 246], [22, 252], [29, 258], [31, 264], [31, 276], [30, 286], [27, 296], [22, 305], [16, 312], [12, 316]];
  t.pieza('cabeza', tornoG('milad', perfil, 48), {uv: 'caja', pliegue: 0.6, ao: 0.85});
  for (const [z, r] of [[258, 29.3], [264, 31.3], [276, 31.3], [286, 30.3], [296, 27.3], [305, 22.3]] as P2[]) t.pieza('blanco', cilG(r, r, 1.2, 48), {matriz: M(0, 0, z - 0.6)});
  aguja(t, 'mastil', 0, 0, [[330, 360, 5, 4], [360, 395, 3.4, 2.6], [395, 420, 2, 1.3], [420, 435, 1, 0.3]], 12);
  for (const z of [345, 380, 408]) t.pieza('blanco', cilG(6 - (z - 345) / 20, 6 - (z - 345) / 20, 2, 16), {matriz: M(0, 0, z)});
  // Base escalonada (plaza de acceso) en octógono.
  const b8 = radios(poligono(8, 1, Math.PI / 8, 0.1), 64);
  t.pieza('base', pilaG([{z0: 0, z1: 12, r: b8, e0: 58, e1: 56}, {z0: 12, z1: 22, r: b8, e0: 44, e1: 42}, {z0: 22, z1: 30, r: b8, e0: 30, e1: 28}]), {uv: 'propia', pliegue: 0.4, ao: 0.8});
  return normalizar(t.volcar(g), {tipo: 'torre'});
};

// ── Cúpula de la Roca (Jerusalén) ─────────────────────────────────────────────────
// Omeya, 691-692. Octógono de 20,59 m de lado (~54 m entre vértices), muros de ~11 m con zócalo de mármol y azulejo
// otomano (s. XVI, renovado en el XX) con siete ventanas por lado; tambor de Ø ~24 m con 16 ventanas y cúpula dorada
// algo apuntada de Ø 20,44 m (interior); remate a ~35 m sobre la explanada. Incertidumbre: altura del tambor y perfil
// exacto de la cúpula estimados de alzados; la explanada se simplifica a una plataforma de piedra.
const cupulaDeLaRoca = () => {
  const g = new THREE.Group();
  const t = new Taller({
    marmol: grano('roca-marmol', '#E4DED1', 'rgba(90,80,70,A)', [6, 6], 0.55, 30),
    azulejo: conTextura('roca-azul', texAzulejo('roca', '#2C66B0', '#4FA4D8', true), [20.59 / 7, 6.2], 0.4, {clearcoat: 0.6}),
    tambor: conTextura('roca-tambor', texAzulejo('roca-t', '#245BA3', '#5BB1DC', true), [24 * Math.PI / 16, 7.5], 0.4, {clearcoat: 0.6}),
    plomo: grano('roca-plomo', '#8E9396', 'rgba(40,45,50,A)', [5, 5], 0.6), oro: oro(),
    losa: silleria('roca-losa', '#D9CFBC', 8, 5, '#B9AE98', [10, 8], 0.3, 0.6), cornisa: std('#E8E2D4', 0.6),
  });
  const R8 = 20.59 / (2 * Math.sin(Math.PI / 8));
  const oct = radios(poligono(8, R8, Math.PI / 8), 8);
  t.pieza('marmol', loftG([anillo(oct, 1.2), anillo(oct, 6.2)]), {uv: 'propia', pliegue: 0.3, ao: 0.82, rampa: 4});
  t.pieza('azulejo', loftG([anillo(oct, 6.2), anillo(oct, 12.4)], false, false), {uv: 'propia', pliegue: 0.3, ao: 1});
  // Parapeto y cornisa; cubierta de plomo a una vertiente hasta el tambor.
  t.pieza('cornisa', loftG([anillo(oct, 12.4, 1.004), anillo(oct, 13, 1.004)]), {uv: 'propia', pliegue: 0.3});
  t.pieza('plomo', loftG([anillo(radios(poligono(8, R8 - 0.6, Math.PI / 8), 32), 12.6), anillo(radios(circulo(12.4), 32), 15.2)], false, false), {uv: 'propia', pliegue: 0.3});
  // Puertas: cuatro pórticos en los lados cardinales (porche sobre columnas).
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const ri = R8 * Math.cos(Math.PI / 8);
    const m = M(Math.cos(a) * (ri + 1.6), Math.sin(a) * (ri + 1.6), 1.2, a + Math.PI / 2);
    t.pieza('marmol', cajaG(9, 3.2, 7.5), {matriz: m, ao: 0.8});
    t.pieza('plomo', cajaG(9.6, 3.6, 0.6), {matriz: m.clone().multiply(M(0, 0, 7.5))});
    t.pieza('cornisa', vanoG('roca-puerta', 2, 3.6, 5.6, 0.4), {matriz: m.clone().multiply(M(0, -1.65, 0)), color: '#4E4A42'});
  }
  // Tambor (15-23,5 m) con 16 ventanas y cúpula dorada apuntada (23,5-34 m) con remate de media luna (~35,5 m).
  t.pieza('tambor', cilG(12, 12, 8.5, 32, true), {matriz: M(0, 0, 15), uv: 'unidad', rep: [16, 1], pliegue: 0.6});
  t.pieza('cornisa', cilG(12.4, 12.4, 0.7, 32), {matriz: M(0, 0, 23.3)});
  const domo: P2[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * (Math.PI / 2);
    domo.push([11.9 * Math.cos(a) ** 0.92, 23.9 + 10.3 * Math.sin(a) ** 1.12]);
  }
  t.pieza('oro', tornoG('roca-domo', domo, 48), {pliegue: 0.8, ao: 0.95});
  t.pieza('oro', tornoG('roca-remate', [[0.9, 34], [0.6, 34.6], [0.7, 35], [0.25, 35.4], [0.05, 35.6]], 12), {pliegue: 0.8});
  t.pieza('oro', memo('roca-luna', () => new THREE.TorusGeometry(0.55, 0.12, 6, 16, Math.PI * 1.4).rotateX(Math.PI / 2)), {matriz: M(0, 0, 36.1)});
  // Plataforma de la explanada con escalinata al sur.
  t.pieza('losa', loftG([anilloRect(-45, 45, -42, 42, 0), anilloRect(-45, 45, -42, 42, 1.2)]), {uv: 'propia', pliegue: 0.3});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Santa Sofía (Estambul) ────────────────────────────────────────────────────────
// 537 (Antemio de Tralles e Isidoro de Mileto). Cuerpo de ~82 × 73 m; cúpula de Ø 31-33 m con 40 ventanas y 40
// contrafuertes en el tambor, clave a 55,6 m; dos semicúpulas este y oeste con exedras; grandes contrafuertes al
// norte y al sur; nártex al oeste. Cuatro alminares otomanos (s. XV-XVI) de ~60 m. Enlucido ocre rosado y cubiertas
// de plomo. Incertidumbre: alturas de naves (~24 m), contrafuertes (~38 m) y alminares estimadas.
const santaSofia = () => {
  const g = new THREE.Group();
  const t = new Taller({
    muro: grano('sofia', '#D79C76', 'rgba(110,60,40,A)', [8, 8], 0.9), plomo: grano('sofia-plomo', '#80888D', 'rgba(30,35,40,A)', [4, 4], 0.55),
    ventana: std('#2E2B28', 0.6), alminar: grano('sofia-alm', '#E3DCCE', 'rgba(90,80,70,A)', [4, 4], 0.7), ladrillo: grano('sofia-lad', '#B4705A', 'rgba(80,40,30,A)', [3, 3]),
    oro: oro(),
  });
  // Naves laterales y cuerpo principal (este-oeste en x).
  t.pieza('muro', cajaG(74, 70, 24), {ao: 0.75, rampa: 8});
  t.pieza('plomo', loftG([anilloRect(-37.5, 37.5, -35.5, 35.5, 24), anilloRect(-30, 30, -28, 28, 28)], false, true), {uv: 'propia', pliegue: 0.3});
  // Nártex y exonártex al oeste.
  t.pieza('muro', cajaG(12, 66, 17), {matriz: M(-43, 0, 0), ao: 0.78});
  t.pieza('plomo', loftG([anilloRect(-49.5, -36.5, -33.5, 33.5, 17), anilloRect(-46, -40, -33, 33, 20)], false, true), {uv: 'propia', pliegue: 0.3});
  // Muros tímpano norte y sur bajo la cúpula, con ventanales.
  t.pieza('muro', cajaG(32, 34, 17), {matriz: M(0, 0, 24), ao: 0.95});
  for (const s of [-1, 1]) {
    for (let i = -3; i <= 3; i++) t.pieza('ventana', cajaG(2.2, 0.4, 6), {matriz: M(i * 3.6, s * 17.05, 30)});
    // Contrafuertes norte y sur (cuatro grandes machones).
    for (const x of [-15, 15]) {
      t.pieza('muro', cajaG(9, 12, 38), {matriz: M(x, s * 30, 0), ao: 0.75});
      t.pieza('plomo', loftG([anilloRect(x - 4.5, x + 4.5, s * 30 - 6, s * 30 + 6, 38), anilloRect(x - 3, x + 3, s * 30 - 4, s * 30 + 4, 40)], false, true), {uv: 'propia', pliegue: 0.3});
    }
  }
  // Semicúpulas este y oeste (r 15,5 m, arranque 34 m) y exedras menores.
  for (const s of [-1, 1]) {
    t.pieza('muro', cajaG(16, 32, 10), {matriz: M(s * 16, 0, 24), ao: 0.95});
    t.pieza('plomo', cupulaG(15.6, true, 32), {matriz: M(s * 16, 0, 34, s > 0 ? 0 : Math.PI), pliegue: 0.8});
    for (const y of [-9, 9]) t.pieza('plomo', cupulaG(6.5, true, 20), {matriz: M(s * 26, y, 26, (s > 0 ? 0 : Math.PI) + Math.sign(y) * 0.35 * s), pliegue: 0.8});
  }
  // Ábside al este.
  t.pieza('muro', cilG(8, 8, 22, 20), {matriz: M(37, 0, 0), pliegue: 0.5});
  t.pieza('plomo', cupulaG(8, true, 20), {matriz: M(37, 0, 22), pliegue: 0.8});
  // Tambor con 40 ventanas y contrafuertes, y cúpula (Ø 31 m, clave 55,6 m).
  t.pieza('muro', cilG(16.4, 16.4, 4.5, 40), {matriz: M(0, 0, 41), pliegue: 0.6});
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    t.pieza('muro', cajaG(1.4, 2.2, 5), {matriz: M(Math.cos(a) * 17, Math.sin(a) * 17, 41, a + Math.PI / 2), ao: 0.9});
    const b = a + Math.PI / 40;
    t.pieza('ventana', cajaG(1.1, 0.3, 2.6), {matriz: M(Math.cos(b) * 16.45, Math.sin(b) * 16.45, 41.8, b + Math.PI / 2)});
  }
  const domo: P2[] = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * (Math.PI / 2);
    domo.push([16.6 * Math.cos(a), 45.5 + 10.1 * Math.sin(a)]);
  }
  t.pieza('plomo', tornoG('sofia-domo', domo, 48), {pliegue: 0.8, ao: 0.95});
  t.pieza('oro', tornoG('sofia-rem', [[0.8, 55.4], [0.3, 56.6], [0.05, 57.2]], 10), {});
  // Cuatro alminares: dos de piedra al oeste, uno de ladrillo al sureste y uno de piedra al noreste.
  for (const [x, y, k, h] of [[-50, 36, 'alminar', 60], [-50, -36, 'alminar', 60], [40, -38, 'ladrillo', 55], [40, 38, 'alminar', 58]] as [number, number, string, number][]) {
    t.pieza('alminar', cajaG(5.5, 5.5, 10), {matriz: M(x, y, 0), ao: 0.8});
    t.pieza(k, cilG(2.3, 1.9, h - 14, 16), {matriz: M(x, y, 10), pliegue: 0.6});
    for (const z of [h * 0.55, h * 0.75]) t.pieza('alminar', cilG(2.4, 3.1, 1.2, 16), {matriz: M(x, y, z), pliegue: 0.6});
    t.pieza('plomo', cilG(2, 0.15, 12, 16), {matriz: M(x, y, h - 4), pliegue: 0.6});
    t.pieza('oro', cilG(0.2, 0.05, 2.5, 6), {matriz: M(x, y, h + 8)});
  }
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Pirámides de Guiza (El Cairo) ─────────────────────────────────────────────────
// Keops: base 230,3 m, 146,6 m originales y 138,5 m hoy (sin revestimiento ni piramidión; cúspide plana de ~10 m).
// Kefrén: base 215,3 m, 136,4 m hoy, con restos del revestimiento de caliza en la cúspide. Micerino: 102,2 × 104,6 m,
// 61 m hoy. Pirámides de las reinas (G1-a/b/c y G3-a/b/c, ~30-45 m de base) y la Esfinge (73 × 19 × 20 m). Posiciones
// relativas a Keops desde sus coordenadas (29,9792 N 31,1342 E): Kefrén (−328, −344) m, Micerino (−569, −744) m,
// Esfinge (+328, −433) m. Incertidumbre: tamaños de las pirámides menores y forma de la Esfinge, simplificados.
const piramidesGiza = () => {
  const g = new THREE.Group();
  const t = new Taller({
    piedra: silleria('giza', '#C9A877', 18, 7, '#8E7350', [16, 14], 0.5, 3), caliza: grano('giza-caliza', '#DCCBA6', 'rgba(120,100,70,A)', [10, 10], 0.7),
    arena: grano('giza-arena', '#D8BF8E', 'rgba(140,110,70,A)', [30, 30], 0.95), esfinge: silleria('giza-esf', '#C29E6C', 10, 5, '#8E7350', [6, 6], 0.5, 1.5),
  });
  /** Pirámide de base cuadrada (lado s) y altura h, truncada a la altura ht (cúspide plana). */
  const piramide = (k: string, x: number, y: number, s: number, h: number, ht = h, giro = 0) => {
    const e = 1 - ht / h;
    t.pieza(k, cilG((s / 2) * Math.SQRT2, (s / 2) * Math.SQRT2 * e, ht, 4), {matriz: M(x, y, 0, Math.PI / 4 + giro), ao: 0.85, rampa: 20});
  };
  piramide('piedra', 0, 0, 230.3, 146.6, 138.5);
  piramide('piedra', -328, -344, 215.3, 143.5, 112);
  // Kefrén: cúspide (~24 m) con el revestimiento original.
  t.pieza('caliza', cilG((215.3 / 2) * Math.SQRT2 * (1 - 112 / 143.5), (215.3 / 2) * Math.SQRT2 * (1 - 136.4 / 143.5), 24.4, 4), {matriz: M(-328, -344, 112, Math.PI / 4), ao: 1});
  piramide('piedra', -569, -744, 103.4, 65.5, 61);
  // Pirámides de las reinas: al este de Keops y al sur de Micerino.
  for (const [x, y] of [[150, -10], [150, -65], [150, -118]] as P2[]) piramide('piedra', x, y, 46, 30, 28);
  for (const [x, y] of [[-520, -835], [-570, -835], [-620, -835]] as P2[]) piramide('piedra', x, y, 38, 26, 22);
  // Esfinge (mira al este): cuerpo, patas, cabeza con némes.
  const ex = 328;
  const ey = -433;
  t.pieza('esfinge', cajaG(52, 19, 13), {matriz: M(ex - 10, ey, 0), ao: 0.8});
  t.pieza('esfinge', cajaG(20, 5, 3.2), {matriz: M(ex + 22, ey - 5.5, 0)});
  t.pieza('esfinge', cajaG(20, 5, 3.2), {matriz: M(ex + 22, ey + 5.5, 0)});
  t.pieza('esfinge', cajaG(11, 10, 8), {matriz: M(ex + 9, ey, 9), ao: 0.9});
  t.pieza('esfinge', cajaG(5.5, 4.4, 6.5), {matriz: M(ex + 12, ey, 13.5), ao: 0.95});
  t.pieza('esfinge', cajaG(7, 11, 2), {matriz: M(ex + 8, ey, 18)});
  // Meseta de arena bajo el conjunto.
  t.pieza('arena', loftG([anillo(radios(superelipse(560, 600, 3), 64), 0, 1, 0, -120, -400), anillo(radios(superelipse(560, 600, 3), 64), 0.4, 1, 0, -120, -400)]), {uv: 'propia'});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Taj Mahal (Agra) ──────────────────────────────────────────────────────────────
// 1632-1653, mármol blanco de Makrana. Plinto de ~95 m de lado y ~7 m; mausoleo octogonal irregular de ~57 m con un
// pishtaq (iwán) de ~33 m en cada cara; cúpula bulbosa sobre tambor con remate dorado a 73 m del suelo; cuatro
// chhatris en las esquinas de la cubierta y cuatro alminares de ~40 m en las esquinas del plinto. Incertidumbre:
// perfil exacto del bulbo (Ø ~18 m de tambor, máximo ~22 m) y chaflanes (~14 m) estimados de alzados.
const tajMahal = () => {
  const g = new THREE.Group();
  const t = new Taller({
    marmol: grano('taj', '#F1EDE4', 'rgba(110,100,90,A)', [8, 8], 0.45, 40), sombra: std('#7C7468', 0.7), oro: oro(),
    arenisca: silleria('taj-roja', '#A65A43', 6, 4, '#7E3F2E', [10, 6], 0.3, 1), jardin: std('#5D7A45', 0.95), agua: agua(),
  });
  const zP = 6.7;
  t.pieza('marmol', loftG([anilloRect(-47.5, 47.5, -47.5, 47.5, 0), anilloRect(-47.5, 47.5, -47.5, 47.5, zP)]), {uv: 'propia', pliegue: 0.3, ao: 0.82});
  // Arcadas ciegas del plinto.
  for (let k = 0; k < 4; k++) {
    for (let i = -6; i <= 6; i++) {
      const a = (k * Math.PI) / 2;
      const m = M(Math.cos(a) * 47.6 - Math.sin(a) * i * 6.8, Math.sin(a) * 47.6 + Math.cos(a) * i * 6.8, 0.6, a + Math.PI / 2);
      t.pieza('sombra', vanoG('taj-plinto', 2.1, 3.2, 5.4, 0.3), {matriz: m});
    }
  }
  // Mausoleo: octógono irregular (cuadrado de 56,6 m con chaflanes de ~14 m), hasta 38 m.
  const a = 28.3;
  const c = 10;
  const planta = radios(convexo([[a, -a + c], [a, a - c], [a - c, a], [-a + c, a], [-a, a - c], [-a, -a + c], [-a + c, -a], [a - c, -a]]), 8);
  t.pieza('marmol', loftG([anillo(planta, zP), anillo(planta, zP + 30)]), {uv: 'propia', pliegue: 0.3, ao: 0.85});
  // Pishtaq (iwán) en las cuatro caras: marco saliente y gran arco apuntado en sombra; chaflanes con dos arcos.
  for (let k = 0; k < 4; k++) {
    const ang = (k * Math.PI) / 2;
    const m = M(Math.cos(ang) * a, Math.sin(ang) * a, zP, ang + Math.PI / 2);
    t.pieza('marmol', cajaG(29, 2, 33), {matriz: m.clone().multiply(M(0, -0.6, 0)), ao: 0.9});
    t.pieza('sombra', vanoG('taj-iwan', 8.5, 15, 28, 0.6, 0), {matriz: m.clone().multiply(M(0, -1.4, 0))});
    // Alminaretes (guldasta) a los lados del pishtaq.
    for (const s of [-1, 1]) t.pieza('marmol', cilG(0.6, 0.6, 37, 8), {matriz: m.clone().multiply(M(s * 14.5, -1.2, 0))});
    const ch = ang + Math.PI / 4;
    const dc = (a - c / 2) * Math.SQRT2 * 0.995;
    const mc = M(Math.cos(ch) * dc, Math.sin(ch) * dc, zP, ch + Math.PI / 2);
    for (const z of [1.5, 15.5]) t.pieza('sombra', vanoG('taj-chaflan', 3.4, 7.5, 12.5, 0.4), {matriz: mc.clone().multiply(M(0, 0.05, z))});
  }
  // Tambor y cúpula bulbosa (clave del bulbo ~68 m) con remate dorado hasta 73 m.
  t.pieza('marmol', cilG(10.5, 10.5, 7, 40), {matriz: M(0, 0, zP + 30), pliegue: 0.6});
  const bulbo: P2[] = [[10.5, 43.7], [11.6, 46], [12.3, 49], [12.4, 52], [11.8, 55], [10.2, 58], [7.8, 61], [5, 63.6], [2.8, 65.5], [1.2, 67], [0.5, 68]];
  t.pieza('marmol', tornoG('taj-bulbo', bulbo, 48), {pliegue: 0.9, ao: 0.95});
  t.pieza('oro', tornoG('taj-remate', [[0.9, 67.6], [1.1, 68.5], [0.5, 69.2], [0.8, 70], [0.35, 70.8], [0.6, 71.4], [0.15, 72.4], [0.05, 73]], 12), {pliegue: 0.8});
  // Chhatris en las esquinas de la cubierta.
  for (let k = 0; k < 4; k++) {
    const ang = Math.PI / 4 + (k * Math.PI) / 2;
    const x = Math.cos(ang) * 22;
    const y = Math.sin(ang) * 22;
    t.pieza('marmol', cilG(4, 4, 1, 8), {matriz: M(x, y, zP + 30)});
    for (let i = 0; i < 8; i++) {
      const b = (i / 8) * Math.PI * 2;
      t.pieza('marmol', cilG(0.35, 0.35, 5, 6), {matriz: M(x + Math.cos(b) * 3.4, y + Math.sin(b) * 3.4, zP + 31)});
    }
    t.pieza('marmol', cilG(4.3, 4.3, 0.8, 8), {matriz: M(x, y, zP + 36)});
    t.pieza('marmol', tornoG('taj-chh', [[3.6, 0], [3.9, 1.2], [3.4, 2.6], [2, 3.8], [0.6, 4.6], [0.1, 5]], 24), {matriz: M(x, y, zP + 36.8), pliegue: 0.8});
    t.pieza('oro', cilG(0.25, 0.05, 1.6, 6), {matriz: M(x, y, zP + 41.8)});
  }
  // Alminares (~40 m) en las esquinas del plinto, con tres balcones y chhatri.
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const x = sx * 43;
      const y = sy * 43;
      t.pieza('marmol', cilG(3, 2.3, 33, 16), {matriz: M(x, y, zP), pliegue: 0.6, ao: 0.85});
      for (const z of [11, 21, 31]) t.pieza('marmol', cilG(3.4, 3.4, 1, 16), {matriz: M(x, y, zP + z)});
      for (let i = 0; i < 8; i++) {
        const b = (i / 8) * Math.PI * 2;
        t.pieza('marmol', cilG(0.2, 0.2, 2.6, 4), {matriz: M(x + Math.cos(b) * 2, y + Math.sin(b) * 2, zP + 33)});
      }
      t.pieza('marmol', tornoG('taj-min', [[2.4, 0], [2.6, 0.8], [2.1, 1.8], [1, 2.8], [0.1, 3.4]], 16), {matriz: M(x, y, zP + 35.6), pliegue: 0.8});
      t.pieza('oro', cilG(0.15, 0.04, 1.2, 6), {matriz: M(x, y, zP + 39)});
    }
  }
  // Terraza de arenisca roja y arranque del canal con jardín al sur.
  t.pieza('arenisca', loftG([anilloRect(-60, 60, -62, 52, 0), anilloRect(-60, 60, -62, 52, 1.1)]), {uv: 'propia', pliegue: 0.3});
  t.pieza('jardin', cajaG(120, 36, 0.6), {matriz: M(0, -80, 0)});
  t.pieza('agua', cajaG(6, 36, 0.8), {matriz: M(0, -80, 0)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Puerta de la India (Nueva Delhi) ──────────────────────────────────────────────
// 42 m (Edwin Lutyens, 1931), arenisca de Bharatpur: zócalo rojo y cuerpo beige. Arco de medio punto de 9,1 m de luz
// en el eje este-oeste, entablamento con la inscripción, ático escalonado y cuenco poco profundo en lo alto.
// Incertidumbre: huella (~24 × 11 m) y altura del arco (~18,6 m) estimadas de alzados.
const puertaDeLaIndia = () => {
  const g = new THREE.Group();
  const t = new Taller({
    piedra: silleria('india', '#D9C3A0', 16, 5, '#B39A76', [8, 9], 0.3, 1.2), roja: silleria('india-roja', '#A35B45', 4, 3, '#7A3F2F', [6, 3], 0.3, 1),
    sombra: std('#5E5144', 0.8), plaza: grano('india-plaza', '#C2B49B'), cesped: std('#6B8A4E', 0.95),
  });
  // Cuerpo: alzado (x, z) con el vano en arco, extruido a lo largo de y (11 m) — la puerta mira al este (±x en planta → giro).
  const contorno: P2[] = [[12, 2], [12, 26], [-12, 26], [-12, 2], ...arcoPts(4.55, 14, 18.6, 2).reverse()];
  const cuerpo = extruirG('india-cuerpo', contorno, 11, 0.15);
  const giro = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
  t.pieza('piedra', cuerpo, {matriz: giro, ao: 0.8, rampa: 6, uv: 'caja'});
  t.pieza('roja', loftG([anilloRect(-6.5, 6.5, -13.5, 13.5, 0), anilloRect(-6.5, 6.5, -13.5, 13.5, 2)]), {uv: 'propia', pliegue: 0.3, ao: 0.8});
  // Pilastras, impostas y cornisas.
  for (const s of [-1, 1]) {
    for (const yy of [-10.5, -6.3, 6.3, 10.5]) t.pieza('piedra', cajaG(0.8, 1.4, 22), {matriz: M(s * 5.7, yy, 2)});
    t.pieza('sombra', vanoG('india-nicho', 1.4, 7, 8.6, 0.3, 4), {matriz: M(s * 5.62, -8.4, 0, Math.PI / 2)});
    t.pieza('sombra', vanoG('india-nicho', 1.4, 7, 8.6, 0.3, 4), {matriz: M(s * 5.62, 8.4, 0, Math.PI / 2)});
    // Placa de la inscripción «INDIA» (en relieve oscuro).
    t.pieza('sombra', cajaG(0.3, 8, 1.8), {matriz: M(s * 5.62, 0, 22.5)});
  }
  t.pieza('piedra', cajaG(12.4, 25, 1), {matriz: M(0, 0, 21)});
  t.pieza('piedra', cajaG(12.6, 25.4, 1.2), {matriz: M(0, 0, 26)});
  // Ático escalonado y cuenco.
  t.pieza('piedra', cajaG(10, 18, 4.5), {matriz: M(0, 0, 27.2), ao: 0.95});
  t.pieza('piedra', cajaG(10.6, 18.6, 0.8), {matriz: M(0, 0, 31.7)});
  t.pieza('piedra', cajaG(8, 12, 3), {matriz: M(0, 0, 32.5)});
  t.pieza('piedra', cajaG(6.4, 8, 2.5), {matriz: M(0, 0, 35.5)});
  t.pieza('piedra', tornoG('india-cuenco', [[0.1, 38], [2.2, 38], [3, 39.2], [4, 40.6], [4.3, 41.4], [4.2, 42], [0.1, 42]], 32), {pliegue: 0.7});
  // Glorieta hexagonal de la Kartavya Path (recortada) con su césped.
  t.pieza('plaza', loftG([anillo(radios(poligono(6, 30, 0, 4), 64), 0), anillo(radios(poligono(6, 30, 0, 4), 64), 0.3)]), {uv: 'propia'});
  t.pieza('cesped', loftG([anillo(radios(poligono(6, 40, 0, 6), 64), -0.05), anillo(radios(poligono(6, 40, 0, 6), 64), 0.15)]), {uv: 'propia'});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Marina Bay Sands (Singapur) ───────────────────────────────────────────────────
// Moshe Safdie 2010. Tres torres de 55 plantas (194 m), cada una con dos patas: la del oeste vertical y la del este
// curvada hasta apoyarse en ella arriba (como dos naipes); encima el SkyPark de 340 m en casco de barco que vuela
// 67 m al norte, con la piscina infinita en el borde oeste. Incertidumbre: grueso de las patas (~18 m), ancho de cada
// torre (~38 m) y separación (~117 m entre ejes, deducida de los 340 − 67 m) estimados.
const marinaBaySands = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'mbs', cols: 12, filas: 8, modU: 1.6, modV: 3.5, cielo: '#C4D2DA', suelo: '#596B76', montante: '#E4E7E8',
      forjado: 0.28, colorForjado: '#EEEFEE', brillo: 0.6}),
    casco: acero('#CFD4D6', 0.4), piscina: agua(), arbol: std('#4E7A3A', 0.9), plaza: grano('mbs-plaza', '#BDB7AA'),
  });
  const H = 194;
  for (const yc of [-117.5, 0, 117.5]) {
    // Pata oeste (recta) y pata este (curva hacia el oeste con la altura).
    t.pieza('vidrio', loftG([anilloRect(-32, -14, yc - 19, yc + 19, 0), anilloRect(-32, -14, yc - 19, yc + 19, H)]), {uv: 'propia', pliegue: 0.3, ao: 0.78, rampa: 12});
    const an: Anillo[] = [];
    for (let k = 0; k <= 12; k++) {
      const z = (H * k) / 12;
      const xc = 23 - 28 * Math.pow(z / H, 1.7);
      an.push(anilloRect(xc - 9, xc + 9, yc - 19, yc + 19, z));
    }
    t.pieza('vidrio', loftG(an), {uv: 'propia', pliegue: 0.3, ao: 0.78, rampa: 12});
  }
  // SkyPark: casco de 340 m (de y −136,5 a 203,5) con la proa volada al norte.
  const casco: P2[] = [[-40, -136.5], [8, -136.5], [8, 168], [-4, 203.5], [-28, 203.5], [-40, 168]];
  t.pieza('casco', prismaInclinadoG(casco, H - 3, casco.map(() => H + 6)), {ao: 0.9, rampa: 4});
  t.pieza('casco', prismaInclinadoG(casco.map(([x, y]) => [x * 0.96 - 0.6, y * 0.985] as P2), H - 5, casco.map(() => H - 3)), {ao: 0.9});
  t.pieza('piscina', cajaG(9, 146, 0.8), {matriz: M(-35, -60, H + 6)});
  t.pieza('piscina', cajaG(9, 100, 0.8), {matriz: M(-35, 100, H + 6)});
  for (let y = -125; y < 190; y += 9) t.pieza('arbol', esferaG(2.6, 10, 8), {matriz: M(1 + (y % 2), y, H + 8.2), ao: 0.95});
  t.pieza('plaza', cajaG(120, 360, 1), {matriz: M(-10, 30, 0)});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Ópera de Sídney (Sídney) ──────────────────────────────────────────────────────
// Jørn Utzon, 1973. ~183 × 120 m sobre Bennelong Point; conchas de nervios prefabricados, todas tomadas de una
// misma esfera de radio 75,2 m, cubiertas por ~1.056.000 tejas suecas blanco crema (brillantes y mates en espiga).
// Dos salas (Concert Hall al oeste, Joan Sutherland Theatre al este), cada una con tres conchas que miran al norte y
// una al sur, y el restaurante Bennelong con dos conchas pequeñas; podio de hormigón con aplacado de granito rosado y
// la Escalinata Monumental al sur. La concha más alta llega a 67 m sobre el mar. Incertidumbre: cada concha se aproxima
// por una lámina con la misma huella, altura y abombado (no por el triángulo esférico exacto).
const operaSidney = () => {
  const g = new THREE.Group();
  const t = new Taller({
    teja: conTextura('opera-teja', texEspiga(), [7, 7], 0.35, {clearcoat: 0.5, side: THREE.DoubleSide}),
    nervio: std('#E3DED0', 0.6), cristal: mat('opera-cristal', () => new THREE.MeshPhysicalMaterial({color: '#6E5A45', roughness: 0.1, metalness: 0.6,
      clearcoat: 1, side: THREE.DoubleSide, vertexColors: true})),
    podio: silleria('opera-podio', '#B68C78', 6, 3, '#8E6A5A', [10, 9], 0.2, 1), escalera: silleria('opera-esc', '#C3A08C', 12, 4, '#9C7C6A', [8, 4], 0.2, 0.6),
    agua: agua(),
  });
  const zb = 9;
  /** Concha: pie en (cx, y0), boca en y0 + dir·L, ancho W y altura H sobre el podio. */
  const concha = (cx: number, y0: number, dir: number, L: number, W: number, H: number) => {
    const boca = (tt: number): V3 => [cx + (tt * W) / 2, y0 + dir * L * (1 + 0.1 * (1 - tt * tt)), zb + H * Math.pow(Math.max(0, 1 - tt * tt), 0.8)];
    const f = (u: number, v: number): V3 => {
      const tt = u * 2 - 1;
      const m = boca(tt);
      const b = 0.17 * H * Math.sin(Math.PI * v) * (1 - tt * tt);
      return [cx + (m[0] - cx) * v, y0 + (m[1] - y0) * v, zb + (m[2] - zb) * v + b];
    };
    const largo = Math.hypot(L, H);
    t.pieza('teja', superficieG(24, 20, f, (u, v) => [(u * 2 - 1) * W * 0.5, v * largo]), {uv: 'propia', ao: 0.8, rampa: 8});
    // Canto visible del borde de la boca y la arista central (nervio).
    const borde: [V3, V3, number][] = [];
    for (let i = 0; i < 16; i++) borde.push([boca(-1 + (2 * i) / 16), boca(-1 + (2 * (i + 1)) / 16), 0.55]);
    for (let i = 0; i < 12; i++) borde.push([f(0.5, i / 12), f(0.5, (i + 1) / 12), 0.35]);
    barras(t, 'nervio', borde, 6);
    // Muro de vidrio bajo la boca (algo retranqueado), hasta el podio.
    t.pieza('cristal', superficieG(16, 1, (u, v) => {
      const m = boca(u * 2 - 1);
      const y = y0 + dir * L * 0.9;
      return [m[0] * 0.98 + cx * 0.02, y + (m[1] - y) * v * 0.95, zb + (m[2] - zb) * v * 0.97];
    }, (u, v) => [u * W, v * H]), {ao: 0.9});
  };
  for (const [cx, k] of [[-26, 1], [24, 0.88]] as P2[]) {
    concha(cx, -50 * k, 1, 58 * k, 46 * k, 58 * k);
    concha(cx, -14 * k, 1, 46 * k, 42 * k, 46 * k);
    concha(cx, 16 * k, 1, 36 * k, 36 * k, 32 * k);
    concha(cx, -46 * k, -1, 38 * k, 44 * k, 44 * k);
  }
  // Restaurante Bennelong (suroeste).
  concha(-52, -88, 1, 12, 20, 15);
  concha(-52, -86, -1, 10, 18, 12);
  // Podio con aplacado de granito y Escalinata Monumental (~90 m) al sur.
  t.pieza('podio', loftG([anilloRect(-64, 60, -100, 83, 0), anilloRect(-64, 60, -100, 83, zb)]), {uv: 'propia', pliegue: 0.3, ao: 0.8});
  for (let i = 0; i < 8; i++) t.pieza('escalera', cajaG(92, 3, zb - (i + 1) * (zb / 9)), {matriz: M(-4, -101.5 - i * 3, 0)});
  t.pieza('agua', loftG([anilloRect(-95, 92, -125, 112, -0.4), anilloRect(-95, 92, -125, 112, 0.2)]), {uv: 'propia'});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Puente de la Bahía de Sídney (Sídney) ─────────────────────────────────────────
// 1932 (Dorman Long). Arco de celosía de acero de 503 m de luz entre rótulas; cordón superior a 134 m sobre el mar en
// la clave, tablero a 49 m y 48,8 m de ancho; largo total con accesos 1149 m; cuatro pilonos de granito de 89 m.
// Canto de la celosía 18 m en la clave y 57 m en los arranques; dos planos de arco a ~30 m; 28 paneles de 18,3 m.
// Incertidumbre: rasante de los accesos y forma de las orillas simplificadas.
const puenteBahiaSidney = () => {
  const g = new THREE.Group();
  const t = new Taller({
    acero: mat('sid-acero', () => new THREE.MeshStandardMaterial({color: '#8C9297', roughness: 0.55, metalness: 0.45, vertexColors: true})),
    tablero: std('#5F6266', 0.7, 0.2), granito: silleria('sid-granito', '#B9A88E', 14, 4, '#8F806A', [12, 12], 0.3, 1.5),
    sombra: std('#4C4740', 0.8), orilla: grano('sid-orilla', '#7E8C5E', 'rgba(50,60,30,A)', [20, 20], 0.95), agua: agua(),
  });
  const S = 251.5;
  const zTop = (y: number) => 134 - 74 * (y / S) ** 2;
  const zBot = (y: number) => 116 - 113 * (y / S) ** 2;
  const zd = 49;
  const n = 28;
  const lista: [V3, V3, number][] = [];
  for (const x of [-15, 15]) {
    for (let i = 0; i < n; i++) {
      const y0 = -S + (2 * S * i) / n;
      const y1 = -S + (2 * S * (i + 1)) / n;
      lista.push([[x, y0, zTop(y0)], [x, y1, zTop(y1)], 1.5], [[x, y0, zBot(y0)], [x, y1, zBot(y1)], 2]);
      lista.push([[x, y1, zBot(y1)], [x, y1, zTop(y1)], 0.9]);
      lista.push(i % 2 ? [[x, y0, zBot(y0)], [x, y1, zTop(y1)], 0.7] : [[x, y0, zTop(y0)], [x, y1, zBot(y1)], 0.7]);
      // Péndolas y montantes del tablero (de la celosía al tablero), salvo donde casi se tocan.
      if (Math.abs(zBot(y1) - zd) > 3 && i < n - 1) lista.push([[x, y1, zBot(y1)], [x, y1, zd], zBot(y1) > zd ? 0.45 : 0.9]);
    }
    lista.push([[x, -S, zBot(-S)], [x, -S, zTop(-S)], 1.2]);
  }
  // Arriostramiento entre los dos planos (cordón superior e inferior).
  for (let i = 0; i < n; i++) {
    const y0 = -S + (2 * S * i) / n;
    const y1 = -S + (2 * S * (i + 1)) / n;
    lista.push([[-15, y0, zTop(y0)], [15, y1, zTop(y1)], 0.4], [[15, y0, zTop(y0)], [-15, y1, zTop(y1)], 0.4], [[-15, y1, zTop(y1)], [15, y1, zTop(y1)], 0.5]);
    if (zBot(y1) > zd + 8) lista.push([[-15, y1, zBot(y1)], [15, y1, zBot(y1)], 0.6]);
  }
  barras(t, 'acero', lista, 6);
  // Tablero (1149 m) y vigas de los accesos.
  t.pieza('tablero', cajaG(48.8, 1149, 2.5), {matriz: M(0, 0, zd - 1.2), ao: 0.9});
  t.pieza('acero', cajaG(30, 1149 - 2 * (S + 30), 5), {matriz: M(0, 0, zd - 6), ao: 0.9});
  const suelo = (y: number) => Math.max(0, Math.min(40, ((Math.abs(y) - 300) / 275) * 40));
  for (let y = 300; y < 575; y += 46) {
    for (const s of [-1, 1]) {
      const z0 = suelo(y);
      t.pieza('granito', cajaG(6, 36, zd - 6 - z0), {matriz: M(0, s * y, z0), ao: 0.8});
    }
  }
  // Pilonos (89 m) a ambos lados del tablero en cada arranque, con el gran vano en arco.
  for (const s of [-1, 1]) {
    for (const x of [-36, 36]) {
      const y = s * (S + 18);
      t.pieza('granito', loftG([anilloRect(x - 11, x + 11, y - 15, y + 15, 0), anilloRect(x - 10, x + 10, y - 14, y + 14, 78)]), {uv: 'propia', pliegue: 0.3, ao: 0.8, rampa: 10});
      t.pieza('granito', loftG([anilloRect(x - 10.5, x + 10.5, y - 14.5, y + 14.5, 78), anilloRect(x - 8, x + 8, y - 12, y + 12, 89)]), {uv: 'propia', pliegue: 0.3});
      for (const sy of [-1, 1]) t.pieza('sombra', vanoG('sid-vano', 4, 60, 66, 0.4, 52), {matriz: M(x, y + sy * 14.05, 0)});
    }
    // Estribo bajo los pilonos y orilla que sube hasta la rasante.
    t.pieza('granito', cajaG(96, 40, 16), {matriz: M(0, s * (S + 18), 0), ao: 0.8});
    const pts: P2[] = s > 0 ? [[-90, 285], [90, 285], [90, 575], [-90, 575]] : [[-90, -575], [90, -575], [90, -285], [-90, -285]];
    t.pieza('orilla', prismaInclinadoG(pts, -0.5, s > 0 ? [2, 2, 42, 42] : [42, 42, 2, 2]), {ao: 1});
  }
  t.pieza('agua', cajaG(180, 570, 0.4), {});
  return normalizar(t.volcar(g), {tipo: 'puente'});
};

// ── Tiananmen, puerta de la Ciudad Prohibida (Pekín) ──────────────────────────────
// 1417, reconstruida en 1651 y 1969-1970. Torre de puerta (chenglou) de 9 × 5 crujías (62,77 × 27,2 m) sobre un
// basamento de ladrillo enlucido en rojo con cinco vanos en arco; altura total 34,7 m; doble alero con cubierta a
// cuatro aguas con hastial (xieshan) de teja vidriada amarilla; galería de columnas rojas, ménsulas (dougong) en azul
// y verde. Delante, el río Jinshui con cinco puentes de mármol blanco y dos huabiao. Incertidumbre: basamento
// (~118 × 40 × 13 m) y alturas de los aleros estimadas de alzados; el retrato de la fachada no se modela.
const tiananmen = () => {
  const g = new THREE.Group();
  const ventanal = lienzo('aa-tian-ventanal', 256, 256, (c, W, H) => {
    c.fillStyle = '#8E1F18';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#5A1410';
    c.fillRect(W * 0.08, H * 0.12, W * 0.84, H * 0.7);
    c.strokeStyle = '#C79A3E';
    c.lineWidth = 3;
    for (let i = -W; i < W * 2; i += 18) {
      c.beginPath();
      c.moveTo(W * 0.08 + i, H * 0.12);
      c.lineTo(W * 0.08 + i + H * 0.7, H * 0.82);
      c.stroke();
      c.beginPath();
      c.moveTo(W * 0.08 + i, H * 0.82);
      c.lineTo(W * 0.08 + i + H * 0.7, H * 0.12);
      c.stroke();
    }
    c.fillStyle = '#8E1F18';
    c.fillRect(0, 0, W * 0.08, H);
    c.fillRect(W * 0.92, 0, W * 0.08, H);
    c.fillRect(0, H * 0.82, W, H * 0.18);
  });
  const t = new Taller({
    muro: grano('tian-muro', '#A6382B', 'rgba(70,20,15,A)', [8, 8], 0.9), sombra: std('#2A1A16', 0.8),
    marmol: grano('tian-marmol', '#EDEBE4', 'rgba(90,85,80,A)', [5, 5], 0.6), columna: std('#A3241B', 0.45),
    ventanal: conTextura('tian-vent', ventanal, [62.77 / 9, 8], 0.6), dougong: std('#2E6E6A', 0.6), viga: std('#2F4E8A', 0.6),
    teja: teja('tian', '#E2A421', [4, 6]), cumbrera: std('#D49A22', 0.4, 0.2), agua: agua(), losa: grano('tian-losa', '#C2B9A8'),
  });
  // Basamento con talud (~118 × 40 m, 13 m) y cinco vanos al sur.
  t.pieza('muro', loftG([anilloRect(-59, 59, -20, 20, 0), anilloRect(-57.6, 57.6, -18.6, 18.6, 12.2)]), {uv: 'propia', pliegue: 0.3, ao: 0.8, rampa: 5});
  t.pieza('marmol', loftG([anilloRect(-58, 58, -19, 19, 12.2), anilloRect(-58, 58, -19, 19, 13)]), {uv: 'propia', pliegue: 0.3});
  for (const [x, s, zc] of [[0, 3.3, 8.8], [-16, 2.6, 7.2], [16, 2.6, 7.2], [-31, 2.1, 6], [31, 2.1, 6]]) {
    t.pieza('sombra', vanoG(`tian${s}`, s, zc - s, zc, 0.8), {matriz: M(x, -19.75, 0)});
  }
  // Pretil de mármol en el borde del basamento.
  for (const [w, l, x, y] of [[116, 0.5, 0, -18.9], [116, 0.5, 0, 18.9], [0.5, 38, -57.9, 0], [0.5, 38, 57.9, 0]]) t.pieza('marmol', cajaG(w, l, 1.2), {matriz: M(x, y, 13)});
  // Torre: plataforma, galería de columnas, muros con ventanales, ménsulas y doble alero.
  const z0 = 13;
  t.pieza('marmol', loftG([anilloRect(-34, 34, -15.5, 15.5, z0), anilloRect(-34, 34, -15.5, 15.5, z0 + 1.6)]), {uv: 'propia', pliegue: 0.3});
  const cx = 62.77 / 2;
  const cy = 27.2 / 2;
  for (let i = 0; i <= 9; i++) {
    for (const y of [-cy, cy]) t.pieza('columna', cilG(0.65, 0.6, 8, 12), {matriz: M(-cx + (i * 62.77) / 9, y, z0 + 1.6), pliegue: 0.7});
  }
  for (let j = 1; j < 5; j++) for (const x of [-cx, cx]) t.pieza('columna', cilG(0.65, 0.6, 8, 12), {matriz: M(x, -cy + (j * 27.2) / 5, z0 + 1.6), pliegue: 0.7});
  t.pieza('ventanal', loftG([anilloRect(-cx + 3.5, cx - 3.5, -cy + 3, cy - 3, z0 + 1.6), anilloRect(-cx + 3.5, cx - 3.5, -cy + 3, cy - 3, z0 + 9.6)]), {uv: 'propia', pliegue: 0.3, ao: 0.85});
  t.pieza('viga', loftG([anilloRect(-cx - 0.4, cx + 0.4, -cy - 0.4, cy + 0.4, z0 + 9.6), anilloRect(-cx - 0.4, cx + 0.4, -cy - 0.4, cy + 0.4, z0 + 10.6)]), {uv: 'propia', pliegue: 0.3});
  t.pieza('dougong', loftG([anilloRect(-cx - 0.4, cx + 0.4, -cy - 0.4, cy + 0.4, z0 + 10.6), anilloRect(-cx - 1.8, cx + 1.8, -cy - 1.8, cy + 1.8, z0 + 11.6)]), {uv: 'propia', pliegue: 0.3});
  // Alero inferior.
  t.pieza('teja', tejadoG('tian-bajo', cx + 4.5, cy + 4.5, [[0, 0, z0 + 11.4], [2.5, 2.5, z0 + 12.6], [5.6, 5.6, z0 + 14.4]], 1.2), {uv: 'propia', pliegue: 0.5, ao: 0.95});
  // Cuerpo alto y cubierta xieshan.
  const z1 = z0 + 12.4;
  t.pieza('ventanal', loftG([anilloRect(-cx + 4.5, cx - 4.5, -cy + 4, cy - 4, z1), anilloRect(-cx + 4.5, cx - 4.5, -cy + 4, cy - 4, z1 + 3.4)]), {uv: 'propia', pliegue: 0.3});
  t.pieza('dougong', loftG([anilloRect(-cx + 4.3, cx - 4.3, -cy + 3.8, cy - 3.8, z1 + 3.4), anilloRect(-cx + 2.5, cx - 2.5, -cy + 2, cy - 2, z1 + 4.2)]), {uv: 'propia', pliegue: 0.3});
  const a = cx + 3;
  const b = cy + 3;
  t.pieza('teja', tejadoG('tian-alto', a, b, [[0, 0, z1 + 4], [3, 4, z1 + 5.2], [5.5, 9, z1 + 6.6], [7, 13.5, z1 + 7.8], [7.6, b - 0.5, z1 + 8.4]], 1.5), {uv: 'propia', pliegue: 0.5, ao: 1});
  // Cumbrera con chiwen (remates) en los extremos.
  for (const sx of [-1, 1]) t.pieza('cumbrera', cajaG(1.4, 1.1, 1.3), {matriz: M(sx * (a - 7.6), 0, z1 + 8)});
  t.pieza('cumbrera', cajaG(2 * (a - 7.6), 0.9, 0.7), {matriz: M(0, 0, z1 + 8.1)});
  // Río Jinshui con cinco puentes de mármol, dos huabiao y explanada.
  t.pieza('losa', cajaG(150, 90, 0.05), {matriz: M(0, -20, -0.05)});
  t.pieza('agua', cajaG(140, 9, 0.25), {matriz: M(0, -44, -0.05)});
  const puente: P2[] = [[9, 0], [6, 1.1], [3, 1.7], [0, 1.9], [-3, 1.7], [-6, 1.1], [-9, 0], ...arcoPts(2.4, 0.3, 1.2, 0).reverse()];
  for (const [x, w] of [[0, 6], [-9, 4.5], [9, 4.5], [-18, 4], [18, 4]]) t.pieza('marmol', extruirG(`tian-pte${w}`, puente, w, 0.08), {matriz: M(x, -44, 0, Math.PI / 2), ao: 0.9});
  for (const x of [-24, 24]) {
    t.pieza('marmol', cilG(0.6, 0.55, 9.6, 8), {matriz: M(x, -54, 0), pliegue: 0.6});
    t.pieza('marmol', cajaG(3.2, 0.3, 0.8), {matriz: M(x, -54, 7.6)});
    t.pieza('marmol', cilG(1.1, 1.1, 0.5, 12), {matriz: M(x, -54, 9.6)});
  }
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Palacio Imperial: Nijūbashi y Fushimi-yagura (Tokio) ───────────────────────────
// Puente de piedra Seimon Ishibashi (1887, dos arcos, «puente de gafas», ~30 m) sobre el foso exterior; muralla de
// sillería (ishigaki) con talud curvo y la torre Fushimi-yagura (s. XVII, dos plantas, ~13 m) con alas tamon, muros
// de enlucido blanco y teja gris oscura. Incertidumbre: composición esquemática (posiciones relativas y tamaños
// estimados de fotografías); el palacio moderno, detrás, no se modela.
const palacioImperialTokio = () => {
  const g = new THREE.Group();
  const t = new Taller({
    piedra: silleria('kokyo', '#9A968C', 9, 5, '#6E6A62', [6, 4], 0.5, 1.5), granito: grano('kokyo-gran', '#C8C3B8', 'rgba(80,75,70,A)', [4, 4]),
    enlucido: grano('kokyo-enl', '#F2F0EA', 'rgba(90,90,80,A)', [5, 5], 0.8), teja: teja('kokyo', '#4C5156', [3, 5]),
    madera: std('#3A3734', 0.7), agua: agua(), cesped: std('#5E7F45', 0.95), farol: std('#2F2C28', 0.5, 0.4),
  });
  // Foso y orillas.
  t.pieza('agua', cajaG(220, 46, 0.4), {matriz: M(0, 0, -2)});
  t.pieza('cesped', cajaG(220, 30, 1), {matriz: M(0, -38, -1)});
  // Muralla con talud curvo (ishigaki), de 13 m sobre el agua.
  const muro: Anillo[] = [];
  for (let k = 0; k <= 6; k++) {
    const z = -2 + (15 * k) / 6;
    const entra = 6 * (1 - Math.cos((Math.PI / 2) * (k / 6)));
    muro.push(anilloRect(-110, 110, 23 + entra, 60, z));
  }
  t.pieza('piedra', loftG(muro), {uv: 'propia', pliegue: 0.5, ao: 0.8});
  t.pieza('cesped', cajaG(220, 31, 0.5), {matriz: M(0, 44.5, 13)});
  // Fushimi-yagura (dos plantas) y alas tamon.
  const zy = 13.5;
  t.pieza('enlucido', cajaG(18, 12, 6), {matriz: M(30, 36, zy), ao: 0.85});
  t.pieza('teja', tejadoG('kokyo-y1', 11, 8, [[0, 0, zy + 5.6], [2.2, 2.2, zy + 7], [3.6, 3.6, zy + 7.6]], 0.6), {matriz: M(30, 36, 0), uv: 'propia', pliegue: 0.5});
  t.pieza('enlucido', cajaG(13, 8, 4.4), {matriz: M(30, 36, zy + 7.2), ao: 0.9});
  t.pieza('teja', tejadoG('kokyo-y2', 8.4, 6, [[0, 0, zy + 11.2], [2.5, 2.5, zy + 12.8], [4, 5.4, zy + 14]], 0.6), {matriz: M(30, 36, 0), uv: 'propia', pliegue: 0.5});
  for (const s of [-1, 1]) {
    const x = 30 + s * 27;
    t.pieza('enlucido', cajaG(36, 7, 4.5), {matriz: M(x, 33, zy), ao: 0.85});
    t.pieza('teja', tejadoG('kokyo-tamon', 19.5, 4.8, [[0, 0, zy + 4.2], [1.5, 2.5, zy + 5.6], [1.6, 4.4, zy + 6.2]], 0.3), {matriz: M(x, 33, 0), uv: 'propia', pliegue: 0.5});
    for (let i = -3; i <= 3; i++) t.pieza('madera', cajaG(1.6, 0.3, 1.2), {matriz: M(x + i * 4.6, 29.4, zy + 2)});
  }
  // Seimon Ishibashi: dos arcos de granito sobre el foso, con pretiles y faroles.
  // Contorno con dos ojos abiertos por abajo: se recorre como un solo polígono (sin agujeros).
  const contorno: P2[] = [[16, -2], [16, 6.5], [-16, 6.5], [-16, -2], [-12.5, -2], ...arcoPts(5, -1.5, 4.8, -2).map(([x, z]) => [x - 7.5, z] as P2).reverse().slice(1, -1),
    [-2.5, -2], [2.5, -2], ...arcoPts(5, -1.5, 4.8, -2).map(([x, z]) => [x + 7.5, z] as P2).reverse().slice(1, -1), [12.5, -2]];
  t.pieza('granito', extruirG('kokyo-pte', contorno, 9, 0.1), {matriz: M(-50, 2, 0, Math.PI / 2), ao: 0.85});
  for (const s of [-1, 1]) {
    t.pieza('granito', cajaG(0.8, 32, 1.1), {matriz: M(-50 + s * 4.1, 2, 6.5)});
    for (const y of [-14, 14]) {
      t.pieza('farol', cilG(0.25, 0.2, 3.6, 8), {matriz: M(-50 + s * 4.1, 2 + y, 7.6)});
      t.pieza('farol', cajaG(0.9, 0.9, 1.2), {matriz: M(-50 + s * 4.1, 2 + y, 11.2)});
    }
  }
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Catálogo ──────────────────────────────────────────────────────────────────────

/** Cada pieza estrena sus materiales (así se puede fundir una sin tocar a las demás). */
export const nueva = (f: () => THREE.Group) => () => {
  const antes = mats;
  mats = new Map();
  try {
    return f();
  } finally {
    mats = antes;
  }
};

export type Monumento = {nombre: string; ciudad: string; metros: [number, number, number]; crear: () => THREE.Group};

export const MONUMENTOS_AA: Record<string, Monumento> = {
  'tokyo-tower': {nombre: 'Torre de Tokio', ciudad: 'Tokio', metros: [83, 83, 332.9], crear: nueva(tokyoTower)},
  'tokyo-skytree': {nombre: 'Tokyo Skytree', ciudad: 'Tokio', metros: [72, 64, 634], crear: nueva(tokyoSkytree)},
  'palacio-imperial-tokio': {nombre: 'Palacio Imperial (Nijūbashi)', ciudad: 'Tokio', metros: [220, 113, 30], crear: nueva(palacioImperialTokio)},
  'shanghai-tower': {nombre: 'Shanghai Tower', ciudad: 'Shanghái', metros: [156, 104, 632], crear: nueva(shanghaiTower)},
  'perla-oriental': {nombre: 'Torre de la Perla Oriental', ciudad: 'Shanghái', metros: [104, 104, 468], crear: nueva(perlaOriental)},
  'jin-mao': {nombre: 'Jin Mao', ciudad: 'Shanghái', metros: [110, 88, 420.5], crear: nueva(jinMao)},
  'ping-an': {nombre: 'Ping An Finance Center', ciudad: 'Shenzhen', metros: [120, 90, 599.1], crear: nueva(pingAn)},
  'cctv-pekin': {nombre: 'Sede de la CCTV', ciudad: 'Pekín', metros: [200, 190, 234], crear: nueva(cctvPekin)},
  'ciudad-prohibida-tiananmen': {nombre: 'Tiananmen (Ciudad Prohibida)', ciudad: 'Pekín', metros: [150, 90, 34.7], crear: nueva(tiananmen)},
  'bank-of-china': {nombre: 'Bank of China Tower', ciudad: 'Hong Kong', metros: [96, 80, 367.4], crear: nueva(bankOfChina)},
  'taipei-101': {nombre: 'Taipei 101', ciudad: 'Taipéi', metros: [110, 110, 508], crear: nueva(taipei101)},
  'lotte-world-tower': {nombre: 'Lotte World Tower', ciudad: 'Seúl', metros: [190, 145, 554.5], crear: nueva(lotteWorldTower)},
  ryugyong: {nombre: 'Hotel Ryugyong', ciudad: 'Pionyang', metros: [187, 168, 330], crear: nueva(ryugyong)},
  petronas: {nombre: 'Torres Petronas', ciudad: 'Kuala Lumpur', metros: [192, 110, 451.9], crear: nueva(petronas)},
  'marina-bay-sands': {nombre: 'Marina Bay Sands', ciudad: 'Singapur', metros: [120, 360, 204], crear: nueva(marinaBaySands)},
  'burj-khalifa': {nombre: 'Burj Khalifa', ciudad: 'Dubái', metros: [236, 236, 828], crear: nueva(burjKhalifa)},
  'burj-al-arab': {nombre: 'Burj Al Arab', ciudad: 'Dubái', metros: [230, 240, 321], crear: nueva(burjAlArab)},
  'kingdom-centre': {nombre: 'Kingdom Centre', ciudad: 'Riad', metros: [210, 140, 302.3], crear: nueva(kingdomCentre)},
  'torre-azadi': {nombre: 'Torre Azadi', ciudad: 'Teherán', metros: [100, 72, 45], crear: nueva(torreAzadi)},
  'torre-milad': {nombre: 'Torre Milad', ciudad: 'Teherán', metros: [65, 65, 435], crear: nueva(torreMilad)},
  'cupula-de-la-roca': {nombre: 'Cúpula de la Roca', ciudad: 'Jerusalén', metros: [90, 84, 36.4], crear: nueva(cupulaDeLaRoca)},
  'santa-sofia': {nombre: 'Santa Sofía', ciudad: 'Estambul', metros: [98, 82, 70], crear: nueva(santaSofia)},
  'piramides-giza': {nombre: 'Pirámides de Guiza', ciudad: 'El Cairo', metros: [1120, 1200, 138.5], crear: nueva(piramidesGiza)},
  'taj-mahal': {nombre: 'Taj Mahal', ciudad: 'Agra', metros: [120, 150, 73], crear: nueva(tajMahal)},
  'puerta-de-la-india': {nombre: 'Puerta de la India', ciudad: 'Nueva Delhi', metros: [53, 57, 42], crear: nueva(puertaDeLaIndia)},
  'opera-sidney': {nombre: 'Ópera de Sídney', ciudad: 'Sídney', metros: [187, 237, 67], crear: nueva(operaSidney)},
  'puente-bahia-sidney': {nombre: 'Puente de la Bahía', ciudad: 'Sídney', metros: [180, 1150, 134], crear: nueva(puenteBahiaSidney)},
};
