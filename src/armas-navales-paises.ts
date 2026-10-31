// Arsenal naval por país (segunda tanda): los buques y submarinos que faltaban a los países más activos — EE. UU.
// (Arleigh Burke Flight III, Ford, Ohio, Columbia), India, Pakistán, Brasil, España, Italia, Australia, Suecia, Taiwán,
// Egipto, Arabia Saudí, Turquía, Canadá, Vietnam, Indonesia, Tailandia, Argelia, Japón, Corea del Sur, Israel, Irán y
// Ucrania (dron naval Magura V5).
// Mismo oficio que src/armas-buques.ts (de donde se copian las herramientas: este módulo no lo importa para no tocarlo):
// cascos por secciones con abanico, arrufo, roda lanzada y espejo; franja de flotación y mugre; superestructuras de
// planos inclinados con chapa proyectada en metros; radares AESA con su rejilla, celdas VLS, torres de cañón facetadas,
// cubiertas de vuelo pintadas en un lienzo en metros; submarinos de revolución con losetas anecoicas. Construido en
// metros con las cifras públicas de cada clase y normalizado a eslora 1 (los metros, en userData.metros). Ejes como en
// src/modelos-reales.ts: x = estribor, y = proa, z = arriba, z = 0 es la flotación. `crear(pais)` cambia el gris de la
// marina, el número de costado y la bandera de popa; la forma es la misma. Sin escudos ni logotipos.
// Medidas: eslora y manga de fuentes abiertas (fichas oficiales de cada marina y astillero, Jane's resumido en
// Wikipedia); las alturas de superestructura y mástil son estimaciones sobre fotos (±10–15 %) salvo donde se diga.
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {enConjunto, mergeGeometries, toCreasedNormals} from './fusion3d';

export type Arma = {
  nombre: string;
  tipo: 'avion' | 'helicoptero' | 'blindado' | 'buque' | 'submarino' | 'misil' | 'defensa' | 'lanzador';
  origen: string;
  paises: string[];
  metros: [number, number, number];
  crear: (pais?: string) => THREE.Group;
};

// ── Materiales ─────────────────────────────────────────────────────────────────────

// Nuevos por pieza (se vacía al empezar cada una: así se puede fundir una sin tocar las demás); texturas compartidas.
let mats = new Map<string, THREE.Material>();
const mat = <M extends THREE.Material>(k: string, f: () => M): M => {
  let m = mats.get(k) as M | undefined;
  if (!m) {
    m = f();
    mats.set(k, m);
  }
  return m;
};
/** Pintura satinada con la oclusión en el color de vértice. */
const std = (color: string, rug = 0.7, metal = 0.15) =>
  mat(`s|${color}|${rug}|${metal}`, () => new THREE.MeshStandardMaterial({color, roughness: rug, metalness: metal, vertexColors: true}));
/** Luz de navegación: color propio, sin sombrear. */
const luz = (color: string) => mat(`l|${color}`, () => new THREE.MeshBasicMaterial({color}));
const cristal = () => std('#16202A', 0.07, 0.85);
const ROJO_NAV = '#FF3B30';
const VERDE_NAV = '#38E07B';
const BLANCO_NAV = '#FFF6E0';
const RADOMO = '#E3E5E2';

// ── Geometría compartida ─────────────────────────────────────────────────────────

const geos = new Map<string, THREE.BufferGeometry>();
const memo = (k: string, f: () => THREE.BufferGeometry) => {
  let g = geos.get(k);
  if (!g) {
    g = f();
    geos.set(k, g);
  }
  return g;
};

const poner = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  g.add(o);
  return o;
};
/** Pieza fina (mástiles, antenas, barandillas): no proyecta sombra, sería una raya suelta en el agua. */
const fina = <T extends THREE.Object3D>(o: T) => {
  o.userData.sinSombra = true;
  return o;
};

/** Caja con centro en (x, y) y base en z. */
const caja = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number) =>
  poner(g, memo(`c${w}|${l}|${h}`, () => new THREE.BoxGeometry(w, l, h).translate(0, 0, h / 2)), m, x, y, z);
/** Bloque de cantos redondeados: el canto atrapa el reflejo y dibuja la arista. */
const bloque = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number,
  r = Math.min(w, l, h) * 0.12) =>
  poner(g, memo(`rb${w}|${l}|${h}|${r}`, () => new RoundedBoxGeometry(w, l, h, 2, r).translate(0, 0, h / 2)), m, x, y, z);

/**
 * Bloque de costados inclinados (superestructura de sigilo): base w × l, los costados se retiran `lado` m hacia dentro
 * al subir, la cara de proa `proa` m hacia popa y la de popa `popa` m hacia proa. Caras planas (aristas vivas).
 */
const geoTronco = (w: number, l: number, h: number, lado: number, proa: number, popa: number) =>
  memo(`t${w}|${l}|${h}|${lado}|${proa}|${popa}`, () => {
    const b = [[-w / 2, -l / 2, 0], [w / 2, -l / 2, 0], [w / 2, l / 2, 0], [-w / 2, l / 2, 0]];
    const wt = w / 2 - lado;
    const t = [[-wt, -l / 2 + popa, h], [wt, -l / 2 + popa, h], [wt, l / 2 - proa, h], [-wt, l / 2 - proa, h]];
    const caras = [[t[0], t[1], t[2], t[3]], [b[0], b[1], t[1], t[0]], [b[1], b[2], t[2], t[1]], [b[2], b[3], t[3], t[2]],
      [b[3], b[0], t[0], t[3]]];
    const pos: number[] = [];
    for (const [p, q, r, s] of caras) pos.push(...p, ...q, ...r, ...p, ...r, ...s);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    return geo;
  });
const tronco = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number,
  lado = 0, proa = 0, popa = 0) => poner(g, geoTronco(w, l, h, lado, proa, popa), m, x, y, z);

/**
 * Losa facetada: planta (x, y) con los costados inclinados hacia dentro (techo = planta encogida un factor k hacia su
 * centro). Torres de cañón de sigilo, mástiles integrados, islas de portaaviones.
 */
const geoLosa = (puntos: [number, number][], alto: number, k: number, invertir = false) => memo(`l${JSON.stringify(puntos)}|${alto}|${k}|${invertir}`, () => {
  const cx = puntos.reduce((a, p) => a + p[0], 0) / puntos.length;
  const cy = puntos.reduce((a, p) => a + p[1], 0) / puntos.length;
  const techo = puntos.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k] as [number, number]);
  const pos: number[] = [];
  const tri = (p: number[], q: number[], r: number[], fuera: [number, number, number]) => {
    const n = new THREE.Vector3().crossVectors(new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]),
      new THREE.Vector3(r[0] - p[0], r[1] - p[1], r[2] - p[2]));
    if (n.dot(new THREE.Vector3(...fuera)) < 0) pos.push(...p, ...r, ...q);
    else pos.push(...p, ...q, ...r);
  };
  // invertir: la planta entera arriba (en z = alto) y la encogida abajo (faldones bajo una cubierta de vuelo).
  const [zb, zt] = invertir ? [alto, 0] : [0, alto];
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(techo.map(([x, y]) => new THREE.Vector2(x, y)), [])) {
    tri([...techo[a], zt], [...techo[b], zt], [...techo[c], zt], [0, 0, invertir ? -1 : 1]);
  }
  for (let i = 0; i < puntos.length; i++) {
    const j = (i + 1) % puntos.length;
    const fuera: [number, number, number] = [(puntos[i][0] + puntos[j][0]) / 2 - cx, (puntos[i][1] + puntos[j][1]) / 2 - cy, 0];
    tri([...puntos[i], zb], [...puntos[j], zb], [...techo[j], zt], fuera);
    tri([...puntos[i], zb], [...techo[j], zt], [...techo[i], zt], fuera);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
});
const losa = (g: THREE.Object3D, m: THREE.Material, puntos: [number, number][], alto: number, z: number, k = 0.85, x = 0, y = 0) =>
  poner(g, geoLosa(puntos, alto, k), m, x, y, z);
/** Faldón: la planta entera arriba (en z + alto) y encogida abajo: el vuelo de una cubierta sobre el casco. */
const faldon = (g: THREE.Object3D, m: THREE.Material, puntos: [number, number][], alto: number, z: number, k: number) =>
  poner(g, geoLosa(puntos, alto, k, true), m, 0, 0, z);
/** Centro (a la altura fraccional fz) y normal exterior de la cara i de una losa: para colgar paneles de radar. */
const caraLosa = (puntos: [number, number][], i: number, alto: number, k: number, fz = 0.5) => {
  const cx = puntos.reduce((a, p) => a + p[0], 0) / puntos.length;
  const cy = puntos.reduce((a, p) => a + p[1], 0) / puntos.length;
  const j = (i + 1) % puntos.length;
  const enc = (p: [number, number]) => new THREE.Vector3(cx + (p[0] - cx) * k, cy + (p[1] - cy) * k, alto);
  const b0 = new THREE.Vector3(puntos[i][0], puntos[i][1], 0);
  const b1 = new THREE.Vector3(puntos[j][0], puntos[j][1], 0);
  const t0 = enc(puntos[i]);
  const t1 = enc(puntos[j]);
  const p = b0.clone().add(b1).multiplyScalar(0.5 * (1 - fz)).add(t0.clone().add(t1).multiplyScalar(0.5 * fz));
  const n = new THREE.Vector3().crossVectors(b1.clone().sub(b0), t0.clone().sub(b0)).normalize();
  if (n.x * ((b0.x + b1.x) / 2 - cx) + n.y * ((b0.y + b1.y) / 2 - cy) < 0) n.negate();
  return {p, n, ancho: b0.distanceTo(b1)};
};

/** Cilindro vertical con base en z. */
const cilindro = (g: THREE.Object3D, m: THREE.Material, r1: number, r2: number, h: number, x: number, y: number, z: number, lados = 14) =>
  poner(g, memo(`z${r1}|${r2}|${h}|${lados}`, () => new THREE.CylinderGeometry(r2, r1, h, lados).rotateX(Math.PI / 2).translate(0, 0, h / 2)),
    m, x, y, z);
/** Esfera (o elipsoide) centrada en (x, y, z). */
const esfera = (g: THREE.Object3D, m: THREE.Material, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, seg = 12) => {
  const o = poner(g, memo(`e${r}|${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.7)))), m, x, y, z);
  o.scale.set(sx, sy, sz);
  return o;
};
/** Media esfera con la base en z (radomos). */
const cupula = (g: THREE.Object3D, m: THREE.Material, r: number, x: number, y: number, z: number, seg = 14) =>
  poner(g, memo(`m${r}|${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(3, Math.round(seg / 2)), 0, Math.PI * 2, 0, Math.PI / 2)
    .rotateX(Math.PI / 2)), m, x, y, z);
/** Sólido de revolución a lo largo de y (cascos de submarino, cañas, botes): perfil [y, radio]. */
const geoRevolucion = (perfil: [number, number][], lados = 16) =>
  memo(`rev${JSON.stringify(perfil)}|${lados}`, () => new THREE.LatheGeometry(perfil.map(([y, r]) => new THREE.Vector2(Math.max(1e-4, r), y)), lados));
const revolucion = (g: THREE.Object3D, m: THREE.Material, perfil: [number, number][], lados = 16, x = 0, y = 0, z = 0) =>
  poner(g, geoRevolucion(perfil, lados), m, x, y, z);
/** Tubo recto entre dos puntos (puntales, patas de mástil, antenas). */
const barra = (g: THREE.Object3D, m: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r: number, lados = 6) => {
  const d = new THREE.Vector3().subVectors(b, a);
  const o = poner(g, memo(`b${r}|${lados}`, () => new THREE.CylinderGeometry(r, r, 1, lados)), m);
  o.position.copy(a).addScaledVector(d, 0.5);
  o.scale.y = d.length();
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return fina(o);
};
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Prisma de una planta (x, y), con bisel suave opcional (normales suavizadas en el canto). */
const planta = (g: THREE.Object3D, m: THREE.Material | THREE.Material[], puntos: [number, number][], alto: number, z: number, bisel = 0) =>
  poner(g, memo(`pl${JSON.stringify(puntos)}|${alto}|${bisel}`, () => {
    const e = new THREE.ExtrudeGeometry(new THREE.Shape(puntos.map(([x, y]) => new THREE.Vector2(x, y))), {depth: Math.max(0.01, alto - 2 * bisel),
      bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel, bevelOffset: -bisel, bevelSegments: 2, curveSegments: 8});
    e.translate(0, 0, bisel);
    return bisel > 0 ? toCreasedNormals(e, 0.7) : e;
  }), m, 0, 0, z);
/** Planta simétrica: medio contorno de estribor (x ≥ 0) de proa a popa; se refleja a babor. */
const simetrica = (mitad: [number, number][]): [number, number][] => {
  const vuelta = mitad.slice().reverse().map(([x, y]) => [-x, y] as [number, number]);
  return [...mitad, ...vuelta].filter((p, i, a) => i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
};
/**
 * Perfil lateral (y, z) extruido a lo ancho (x), centrado, con bisel y normales suavizadas: torres de cañón, rampas,
 * mamparos con forma.
 */
const perfil = (g: THREE.Object3D, m: THREE.Material, puntos: [number, number][], ancho: number, x: number, y: number, z: number, bisel = 0.08) =>
  poner(g, memo(`pf${JSON.stringify(puntos)}|${ancho}|${bisel}`, () => {
    const fondo = Math.max(0.01, ancho - 2 * bisel);
    const e = new THREE.ExtrudeGeometry(new THREE.Shape(puntos.map(([a, b]) => new THREE.Vector2(a, b))), {depth: fondo,
      bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel * 0.8, bevelSegments: 2, curveSegments: 10});
    // (sx, sy, sz) → (x = sz, y = sx, z = sy)
    e.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)).translate(-fondo / 2, 0, 0);
    return toCreasedNormals(e, 0.6);
  }), m, x, y, z);

/**
 * Panel plano colgado de una cara: centro p, normal n (la cara exterior), ancho en horizontal y alto a lo largo de la
 * pendiente. Radares AESA, cristaleras, números y puertas sobre planos inclinados.
 */
const panel = (g: THREE.Object3D, m: THREE.Material, ancho: number, alto: number, grosor: number, p: THREE.Vector3, n: THREE.Vector3,
  redondeo = 0) => {
  const nn = n.clone().normalize();
  const der = Math.abs(nn.z) > 0.98 ? V(1, 0, 0) : V(0, 0, 1).cross(nn).normalize();
  const arr = nn.clone().cross(der).normalize();
  const geo = redondeo > 0
    ? memo(`pr${ancho}|${alto}|${grosor}|${redondeo}`, () => new RoundedBoxGeometry(ancho, alto, grosor, 1, redondeo))
    : memo(`pc${ancho}|${alto}|${grosor}`, () => new THREE.BoxGeometry(ancho, alto, grosor));
  const o = poner(g, geo, m);
  o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(der, arr, nn));
  o.position.copy(p).addScaledVector(nn, grosor / 2);
  return o;
};

const normalizar = (g: THREE.Group, largo: number, datos: Record<string, unknown>) => {
  const n = new THREE.Group();
  g.scale.setScalar(1 / largo);
  n.add(g);
  Object.assign(n.userData, datos);
  return n;
};

// ── Texturas de lienzo (semilla fija) ───────────────────────────────────────────────

const texturas = new Map<string, THREE.CanvasTexture>();
const lienzo = (clave: string, w: number, h: number, dibujar: (c: CanvasRenderingContext2D, w: number, h: number) => void, repetir = false) => {
  let t = texturas.get(clave);
  if (!t) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    dibujar(cv.getContext('2d')!, w, h);
    t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repetir) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    texturas.set(clave, t);
  }
  return t;
};
const azar = (semilla: number) => {
  let s = semilla >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
};
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

/**
 * Chapa de superestructura (multiplica la pintura; se proyecta en metros): juntas de mamparo, retoques de pintura,
 * regueros de óxido que bajan de los remaches y algo de mugre al pie. `oxido`: 0 limpio … 2 muy castigado.
 */
const texChapa = (oxido: number) => lienzo(`chapa|${oxido}`, 256, 256, (c, w, h) => {
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  const r = azar(41);
  for (let i = 0; i < 26; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.05)';
    c.fillRect(r() * w, r() * h, 10 + r() * 50, 6 + r() * 26);
  }
  c.fillStyle = 'rgba(0,0,0,0.11)';
  for (const v of [0.33, 0.66, 0.995]) c.fillRect(0, Math.round(h * v), w, 1);
  for (let x = 0; x < w; x += w / 5) c.fillRect(Math.round(x + (r() - 0.5) * 6), 0, 1, h);
  const n = Math.round(18 * oxido);
  for (let i = 0; i < n; i++) {
    const x = r() * w;
    const y0 = Math.floor(r() * 3) * (h / 3) + 1;
    const largo = h * (0.08 + r() * 0.25);
    const gr = c.createLinearGradient(0, y0, 0, y0 + largo);
    const a = 0.12 + r() * 0.2;
    gr.addColorStop(0, `rgba(120,72,40,${a})`);
    gr.addColorStop(1, 'rgba(120,72,40,0)');
    c.fillStyle = gr;
    c.fillRect(x, y0, 1 + r() * 2, largo);
  }
  for (let i = 0; i < 900; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)';
    c.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2);
  }
}, true);
/** Pintura de superestructura con chapa proyectada en metros (paso = metros por baldosa de textura). */
const chapa = (color: string, oxido: number, paso = 9) => mat(`ch|${color}|${oxido}|${paso}`, () => {
  const m = new THREE.MeshStandardMaterial({color, map: texChapa(Math.round(oxido * 2) / 2), roughness: 0.62, metalness: 0.18,
    vertexColors: true});
  m.userData.uvMundo = paso;
  return m;
});

/**
 * Costado del casco (u: metros de eslora / 48, v: de la flotación a la cubierta): tracas y cuadernas, regueros de óxido
 * bajo los imbornales, retoques claros y la mugre verdosa de la flotación. `oxido` sube la cantidad y el tono.
 */
const texCostado = (oxido: number) => lienzo(`costado|${oxido}`, 1024, 256, (c, w, h) => {
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  const r = azar(23);
  for (let i = 0; i < 40; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.045)';
    c.fillRect(r() * w, r() * h * 0.8, 8 + r() * 60, 6 + r() * 30);
  }
  c.fillStyle = 'rgba(0,0,0,0.08)';
  for (const v of [0.3, 0.55, 0.8]) c.fillRect(0, Math.round(h * (1 - v)), w, 1);
  for (let x = 0; x < w; x += w / 12) c.fillRect(Math.round(x), 0, 1, h);
  // Imbornales: bocas oscuras bajo la cubierta con su reguero.
  const n = Math.round(14 + 30 * oxido);
  for (let i = 0; i < n; i++) {
    const x = r() * w;
    const largo = h * (0.15 + r() * (r() < 0.25 ? 0.65 : 0.3));
    const y0 = r() < 0.7 ? 3 : h * (0.15 + r() * 0.4);
    const gr = c.createLinearGradient(0, y0, 0, y0 + largo);
    const a = (0.1 + r() * 0.2) * Math.min(1.6, 0.6 + oxido * 0.5);
    gr.addColorStop(0, `rgba(124,72,38,${a})`);
    gr.addColorStop(1, 'rgba(124,72,38,0)');
    c.fillStyle = gr;
    c.fillRect(x, y0, 1.5 + r() * 3, largo);
    if (y0 < 4 && r() < 0.5) {
      c.fillStyle = 'rgba(30,32,34,0.55)';
      c.fillRect(x - 1, 3, 4, 3);
    }
  }
  const m = c.createLinearGradient(0, h * 0.62, 0, h);
  m.addColorStop(0, 'rgba(48,58,48,0)');
  m.addColorStop(1, `rgba(48,58,48,${0.22 + 0.1 * oxido})`);
  c.fillStyle = m;
  c.fillRect(0, h * 0.62, w, h * 0.38);
}, true);

/** Cubierta antideslizante (u, v en metros / 14): manchas, parches de reparación y argollas de trinca. */
const texCubierta = () => lienzo('cubierta', 256, 256, (c, w, h) => {
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  const r = azar(9);
  for (let i = 0; i < 18; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.35)';
    c.fillRect(r() * w, r() * h, 20 + r() * 60, 20 + r() * 60);
  }
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = r() < 0.55 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.12)';
    c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
  c.fillStyle = 'rgba(0,0,0,0.25)';
  for (let x = 9; x < w; x += 37) for (let y = 9; y < h; y += 37) c.fillRect(x, y, 2, 2);
}, true);

/** Celdas VLS: rejilla de tapas con los módulos de ocho marcados (cada celda, 32 px). */
const texVLS = (filas: number, cols: number, estilo: 'cuadrada' | 'redonda' = 'cuadrada') =>
  lienzo(`vls${filas}x${cols}|${estilo}`, cols * 32, filas * 32, (c, w, h) => {
    c.fillStyle = '#3C4146';
    c.fillRect(0, 0, w, h);
    const r = azar(filas * 31 + cols);
    for (let i = 0; i < filas; i++) for (let j = 0; j < cols; j++) {
      const v = 116 + Math.floor(r() * 18);
      c.fillStyle = `rgb(${v},${v + 5},${v + 9})`;
      if (estilo === 'redonda') {
        c.beginPath();
        c.arc(j * 32 + 16, i * 32 + 16, 12.5, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = 'rgba(0,0,0,0.3)';
        c.fillRect(j * 32 + 14, i * 32 + 4, 4, 24);
      } else {
        c.fillRect(j * 32 + 3, i * 32 + 3, 26, 26);
        c.fillStyle = 'rgba(0,0,0,0.28)';
        c.fillRect(j * 32 + 3, i * 32 + 26, 26, 3);
        c.fillStyle = 'rgba(255,255,255,0.15)';
        c.fillRect(j * 32 + 3, i * 32 + 3, 26, 2);
      }
    }
    c.strokeStyle = 'rgba(20,22,24,0.9)';
    c.lineWidth = 3;
    for (let j = 4; j < cols; j += 4) {
      c.beginPath();
      c.moveTo(j * 32, 0);
      c.lineTo(j * 32, h);
      c.stroke();
    }
    for (let i = 2; i < filas; i += 2) {
      c.beginPath();
      c.moveTo(0, i * 32);
      c.lineTo(w, i * 32);
      c.stroke();
    }
  });

/** Cara de radar AESA: marco y rejilla de módulos (losetas) con matices; el reflejo lo da el barniz. */
const texAESA = () => lienzo('aesa', 128, 128, (c, w, h) => {
  c.fillStyle = '#2F3439';
  c.fillRect(0, 0, w, h);
  const r = azar(77);
  for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
    const v = 52 + Math.floor(r() * 14);
    c.fillStyle = `rgb(${v},${v + 4},${v + 9})`;
    c.fillRect(j * 8 + 1, i * 8 + 1, 6, 6);
  }
  c.strokeStyle = '#7E868D';
  c.lineWidth = 6;
  c.strokeRect(3, 3, w - 6, h - 6);
});

/** Cubierta de vuelo de popa: círculo de toma, líneas de aproximación y borde. */
const texHelipuerto = (estilo: 'otan' | 'h' = 'otan') => lienzo(`heli|${estilo}`, 192, 256, (c, w, h) => {
  c.fillStyle = '#5A5F63';
  c.fillRect(0, 0, w, h);
  const r = azar(3);
  for (let i = 0; i < 400; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.05)';
    c.fillRect(r() * w, r() * h, 2 + r() * 8, 1 + r() * 4);
  }
  c.strokeStyle = 'rgba(238,238,232,0.92)';
  c.lineWidth = 5;
  c.beginPath();
  c.arc(w / 2, h * 0.5, w * 0.3, 0, Math.PI * 2);
  c.stroke();
  if (estilo === 'h') {
    c.fillStyle = 'rgba(238,238,232,0.92)';
    c.fillRect(w * 0.4, h * 0.42, 6, h * 0.16);
    c.fillRect(w * 0.6 - 6, h * 0.42, 6, h * 0.16);
    c.fillRect(w * 0.4, h * 0.5 - 3, w * 0.2, 6);
  }
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(w / 2, 4);
  c.lineTo(w / 2, h - 4);
  c.stroke();
  c.strokeStyle = 'rgba(230,190,60,0.85)';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(6, h * 0.2);
  c.lineTo(w - 6, h * 0.2);
  c.stroke();
  c.strokeStyle = 'rgba(238,238,232,0.6)';
  c.lineWidth = 3;
  c.strokeRect(5, 5, w - 10, h - 10);
});

/** Barandilla: pasamanos, guardamancebo y candeleros (transparente entre medias). */
const texBarandilla = () => lienzo('barandilla', 256, 32, (c, w, h) => {
  c.clearRect(0, 0, w, h);
  c.fillStyle = 'rgba(205,210,212,1)';
  c.fillRect(0, 1, w, 3);
  c.fillRect(0, 15, w, 2);
  for (let x = 0; x < w; x += 32) c.fillRect(x, 1, 3, h - 1);
}, true);

/** Cajón de bote o puerta estanca: marco y bisagras (multiplica). */
const texPuerta = () => lienzo('puerta', 64, 96, (c, w, h) => {
  c.fillStyle = '#C9CCCD';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#4A4F53';
  c.lineWidth = 4;
  c.strokeRect(4, 4, w - 8, h - 8);
  c.fillStyle = '#4A4F53';
  c.fillRect(w * 0.75, h * 0.45, 6, 10);
});

// ── Pintura por marina ───────────────────────────────────────────────────────────

/**
 * Esquema de cada marina (aproximado a ojo sobre fotos públicas; ningún gris es un código oficial): casco,
 * superestructura, cubierta, número de costado (relleno y sombra) y cuánto óxido se le ve de media.
 */
type Esquema = {casco: string; sup: string; cubierta: string; vuelo: string; num: string; sombra: string | null; oxido: number};
const ESQUEMAS: Record<string, Esquema> = {
  CHN: {casco: '#8A959C', sup: '#98A2A8', cubierta: '#5B6560', vuelo: '#5E6466', num: '#F4F4F0', sombra: '#1C1F22', oxido: 0.5},
  RUS: {casco: '#7A858C', sup: '#86919A', cubierta: '#5D504A', vuelo: '#55595C', num: '#F4F4F0', sombra: '#1C1F22', oxido: 1.4},
  GBR: {casco: '#7B8389', sup: '#848C92', cubierta: '#4F5458', vuelo: '#52575B', num: '#1D2023', sombra: null, oxido: 0.7},
  FRA: {casco: '#939BA0', sup: '#A0A7AB', cubierta: '#565B5F', vuelo: '#585D60', num: '#F4F4F0', sombra: '#1C1F22', oxido: 0.6},
  ITA: {casco: '#8C959B', sup: '#98A0A5', cubierta: '#53585C', vuelo: '#55595D', num: '#1D2023', sombra: null, oxido: 0.6},
  EGY: {casco: '#8F979B', sup: '#9AA1A5', cubierta: '#585C5E', vuelo: '#585C5E', num: '#1D2023', sombra: null, oxido: 0.9},
  JPN: {casco: '#858D93', sup: '#929AA0', cubierta: '#50565A', vuelo: '#54595D', num: '#F4F4F0', sombra: '#1C1F22', oxido: 0.4},
  KOR: {casco: '#89929A', sup: '#959EA5', cubierta: '#4F575C', vuelo: '#53595D', num: '#F4F4F0', sombra: '#1C1F22', oxido: 0.5},
  ISR: {casco: '#7E868B', sup: '#899196', cubierta: '#50555A', vuelo: '#50555A', num: '#F4F4F0', sombra: '#1C1F22', oxido: 0.7},
  IRN: {casco: '#8E9496', sup: '#9BA0A2', cubierta: '#5A5E5E', vuelo: '#5A5E5E', num: '#F4F4F0', sombra: '#1C1F22', oxido: 1.7},
  IND: {casco: '#939A9F', sup: '#9FA6AA', cubierta: '#565C60', vuelo: '#595E61', num: '#F4F4F0', sombra: '#1C1F22', oxido: 0.8},
  TUR: {casco: '#8A9297', sup: '#969DA2', cubierta: '#52575B', vuelo: '#55595C', num: '#F4F4F0', sombra: '#1C1F22', oxido: 0.6},
  AUS: {casco: '#7C858B', sup: '#889096', cubierta: '#4E5458', vuelo: '#52575B', num: '#F4F4F0', sombra: '#1C1F22', oxido: 0.6},
  USA: {casco: '#8E959B', sup: '#A2A9AE', cubierta: '#5C6166', vuelo: '#585D62', num: '#F4F4F0', sombra: '#1C1F22', oxido: 0.7},
  // Marinas nuevas de este módulo (también a ojo sobre fotos públicas).
  ESP: {casco: '#8A9399', sup: '#97A0A5', cubierta: '#54595D', vuelo: '#56595C', num: '#1D2023', sombra: null, oxido: 0.6},
  BRA: {casco: '#8D969B', sup: '#9AA2A7', cubierta: '#56595C', vuelo: '#585C5E', num: '#1D2023', sombra: null, oxido: 0.7},
  PAK: {casco: '#8F979C', sup: '#9CA3A8', cubierta: '#585D60', vuelo: '#5A5E61', num: '#1D2023', sombra: null, oxido: 0.8},
  SWE: {casco: '#69736E', sup: '#737D78', cubierta: '#4C5350', vuelo: '#4F5552', num: '#E8ECE8', sombra: null, oxido: 0.3},
  TWN: {casco: '#86909A', sup: '#929CA5', cubierta: '#50575D', vuelo: '#53595E', num: '#F4F4F0', sombra: '#1C1F22', oxido: 0.7},
  SAU: {casco: '#959CA0', sup: '#A1A8AB', cubierta: '#5A5E61', vuelo: '#5A5E61', num: '#1D2023', sombra: null, oxido: 0.6},
  CAN: {casco: '#7F888E', sup: '#8B9399', cubierta: '#4F5559', vuelo: '#52575B', num: '#1D2023', sombra: null, oxido: 0.8},
  VNM: {casco: '#8E979B', sup: '#9AA2A6', cubierta: '#56605A', vuelo: '#5A5E61', num: '#F4F4F0', sombra: '#1C1F22', oxido: 1.0},
  IDN: {casco: '#8B9499', sup: '#97A0A4', cubierta: '#55595C', vuelo: '#585C5F', num: '#F4F4F0', sombra: '#1C1F22', oxido: 0.9},
  THA: {casco: '#8E969B', sup: '#9AA1A6', cubierta: '#56595C', vuelo: '#585C5F', num: '#F4F4F0', sombra: '#1C1F22', oxido: 0.9},
  DZA: {casco: '#8C9498', sup: '#98A0A4', cubierta: '#55595C', vuelo: '#585C5F', num: '#1D2023', sombra: null, oxido: 0.8},
  // Emiratos: gris claro; Corea del Norte: gris azulado oscuro (fotos de KCNA del Choe Hyon), sin sombra en el número.
  ARE: {casco: '#9AA1A5', sup: '#A7AEB1', cubierta: '#5A5F62', vuelo: '#5A5E61', num: '#1D2023', sombra: null, oxido: 0.5},
  PRK: {casco: '#5E676E', sup: '#6A737A', cubierta: '#4A4F52', vuelo: '#4C5154', num: '#F4F4F0', sombra: null, oxido: 1.2},
  UKR: {casco: '#5F676C', sup: '#6B7378', cubierta: '#454B4F', vuelo: '#4A5054', num: '#F4F4F0', sombra: null, oxido: 0.4},
};
const esquema = (pais: string) => ESQUEMAS[pais] ?? ESQUEMAS.USA;

/** Bandera de popa de cada marina, simplificada por colores (sin escudos). Lienzo 96 × 64. */
const dibujarEnsena = (c: CanvasRenderingContext2D, pais: string, w: number, h: number) => {
  const franjas = (cols: string[], vertical = false) => cols.forEach((col, i) => {
    c.fillStyle = col;
    if (vertical) c.fillRect((w * i) / cols.length, 0, w / cols.length + 1, h);
    else c.fillRect(0, (h * i) / cols.length, w, h / cols.length + 1);
  });
  const estrella = (cx: number, cy: number, r: number, col: string, giro = 0) => {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + giro + (Math.PI * i) / 5;
      const rr = i % 2 ? r * 0.42 : r;
      c[i ? 'lineTo' : 'moveTo'](cx + rr * Math.cos(a), cy + rr * Math.sin(a));
    }
    c.closePath();
    c.fillStyle = col;
    c.fill();
  };
  const disco = (cx: number, cy: number, r: number, col: string) => {
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.fillStyle = col;
    c.fill();
  };
  const union = (x: number, y: number, uw: number, uh: number) => {
    c.save();
    c.beginPath();
    c.rect(x, y, uw, uh);
    c.clip();
    c.fillStyle = '#012169';
    c.fillRect(x, y, uw, uh);
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = uh * 0.2;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + uw, y + uh);
    c.moveTo(x + uw, y);
    c.lineTo(x, y + uh);
    c.stroke();
    c.strokeStyle = '#C8102E';
    c.lineWidth = uh * 0.07;
    c.stroke();
    c.fillStyle = '#FFFFFF';
    c.fillRect(x + uw * 0.4, y, uw * 0.2, uh);
    c.fillRect(x, y + uh * 0.35, uw, uh * 0.3);
    c.fillStyle = '#C8102E';
    c.fillRect(x + uw * 0.44, y, uw * 0.12, uh);
    c.fillRect(x, y + uh * 0.4, uw, uh * 0.2);
    c.restore();
  };
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  switch (pais) {
    case 'CHN': case 'VNM':
      c.fillStyle = '#DE2910';
      c.fillRect(0, 0, w, h);
      if (pais === 'VNM') estrella(w / 2, h / 2, h * 0.32, '#FFDE00');
      else {
        estrella(w * 0.17, h * 0.27, h * 0.16, '#FFDE00');
        for (const [x, y] of [[0.33, 0.1], [0.4, 0.2], [0.4, 0.34], [0.33, 0.44]]) estrella(w * x, h * y, h * 0.055, '#FFDE00', 0.4);
      }
      break;
    case 'RUS': // San Andrés: aspa azul sobre blanco.
      c.strokeStyle = '#1D4E9E';
      c.lineWidth = h * 0.17;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(w, h);
      c.moveTo(w, 0);
      c.lineTo(0, h);
      c.stroke();
      break;
    case 'GBR': case 'AUS':
      if (pais === 'GBR') {
        c.fillStyle = '#C8102E';
        c.fillRect(0, h * 0.42, w, h * 0.16);
        c.fillRect(w * 0.46, 0, w * 0.08, h);
      } else {
        for (const [x, y, r] of [[0.75, 0.2, 0.08], [0.62, 0.48, 0.08], [0.75, 0.82, 0.08], [0.88, 0.42, 0.07], [0.25, 0.75, 0.11]]) {
          estrella(w * x, h * y, h * r, '#012169');
        }
      }
      union(0, 0, w / 2, h / 2);
      break;
    case 'FRA': franjas(['#002395', '#FFFFFF', '#ED2939'], true); break;
    case 'ITA': franjas(['#009246', '#FFFFFF', '#CE2B37'], true); break;
    case 'EGY':
      franjas(['#CE1126', '#FFFFFF', '#000000']);
      disco(w / 2, h / 2, h * 0.09, '#C09300');
      break;
    case 'JPN': { // Enseña de la Fuerza Marítima: disco rojo desplazado y dieciséis rayos.
      const cx = w * 0.42;
      const cy = h / 2;
      c.fillStyle = '#BC002D';
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        c.beginPath();
        c.moveTo(cx, cy);
        c.lineTo(cx + Math.cos(a - 0.1) * w * 1.2, cy + Math.sin(a - 0.1) * w * 1.2);
        c.lineTo(cx + Math.cos(a + 0.1) * w * 1.2, cy + Math.sin(a + 0.1) * w * 1.2);
        c.fill();
      }
      disco(cx, cy, h * 0.28, '#BC002D');
      break;
    }
    case 'KOR':
      c.beginPath();
      c.arc(w / 2, h / 2, h * 0.24, Math.PI, 0);
      c.fillStyle = '#CD2E3A';
      c.fill();
      c.beginPath();
      c.arc(w / 2, h / 2, h * 0.24, 0, Math.PI);
      c.fillStyle = '#0047A0';
      c.fill();
      c.fillStyle = '#000000';
      for (const [x, y] of [[0.18, 0.2], [0.82, 0.2], [0.18, 0.8], [0.82, 0.8]]) {
        for (let k = 0; k < 3; k++) c.fillRect(w * x - 7, h * y - 6 + k * 4.5, 14, 2.6);
      }
      break;
    case 'ISR':
      c.fillStyle = '#0038B8';
      c.fillRect(0, h * 0.1, w, h * 0.13);
      c.fillRect(0, h * 0.77, w, h * 0.13);
      c.strokeStyle = '#0038B8';
      c.lineWidth = 2.6;
      for (const s of [1, -1]) {
        c.beginPath();
        c.moveTo(w / 2, h / 2 - s * h * 0.17);
        c.lineTo(w / 2 + h * 0.15, h / 2 + s * h * 0.09);
        c.lineTo(w / 2 - h * 0.15, h / 2 + s * h * 0.09);
        c.closePath();
        c.stroke();
      }
      break;
    case 'IRN':
      franjas(['#239F40', '#FFFFFF', '#DA0000']);
      disco(w / 2, h / 2, h * 0.08, '#DA0000');
      break;
    case 'IND': // Enseña naval: bandera nacional en el cantón y el octógono azul.
      franjas(['#FF9933', '#FFFFFF', '#138808']);
      c.fillStyle = '#FFFFFF';
      c.fillRect(w * 0.42, 0, w * 0.58, h);
      c.fillRect(0, h * 0.5, w, h * 0.5);
      c.fillStyle = '#000080';
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        c[i ? 'lineTo' : 'moveTo'](w * 0.72 + Math.cos(a) * h * 0.2, h * 0.5 + Math.sin(a) * h * 0.2);
      }
      c.fill();
      disco(w * 0.21, h * 0.25, h * 0.05, '#000080');
      break;
    case 'TUR':
      c.fillStyle = '#E30A17';
      c.fillRect(0, 0, w, h);
      disco(w * 0.38, h / 2, h * 0.25, '#FFFFFF');
      disco(w * 0.42, h / 2, h * 0.2, '#E30A17');
      estrella(w * 0.56, h / 2, h * 0.12, '#FFFFFF', -0.3);
      break;
    case 'DZA':
      franjas(['#006233', '#FFFFFF'], true);
      disco(w / 2, h / 2, h * 0.22, '#D21034');
      disco(w * 0.54, h / 2, h * 0.18, '#FFFFFF');
      estrella(w * 0.58, h / 2, h * 0.1, '#D21034');
      break;
    case 'ARE': // Franja roja vertical al asta y verde, blanco y negro.
      franjas(['#00732F', '#FFFFFF', '#000000']);
      c.fillStyle = '#FF0000';
      c.fillRect(0, 0, w * 0.25, h);
      break;
    case 'PRK':
      franjas(['#024FA2', '#FFFFFF', '#ED1C27', '#ED1C27', '#ED1C27', '#ED1C27', '#FFFFFF', '#024FA2']);
      disco(w * 0.34, h / 2, h * 0.2, '#FFFFFF');
      estrella(w * 0.34, h / 2, h * 0.18, '#ED1C27');
      break;
    case 'ESP': franjas(['#AA151B', '#F1BF00', '#F1BF00', '#AA151B']); break;
    case 'BRA':
      c.fillStyle = '#009C3B';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#FFDF00';
      c.beginPath();
      c.moveTo(w * 0.5, h * 0.1);
      c.lineTo(w * 0.92, h * 0.5);
      c.lineTo(w * 0.5, h * 0.9);
      c.lineTo(w * 0.08, h * 0.5);
      c.fill();
      disco(w / 2, h / 2, h * 0.21, '#002776');
      break;
    case 'PAK':
      c.fillStyle = '#01411C';
      c.fillRect(w * 0.25, 0, w * 0.75, h);
      disco(w * 0.62, h / 2, h * 0.27, '#FFFFFF');
      disco(w * 0.67, h * 0.45, h * 0.24, '#01411C');
      estrella(w * 0.72, h * 0.38, h * 0.1, '#FFFFFF', 0.3);
      break;
    case 'SWE':
      c.fillStyle = '#006AA7';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#FECC00';
      c.fillRect(w * 0.31, 0, w * 0.13, h);
      c.fillRect(0, h * 0.4, w, h * 0.2);
      break;
    case 'TWN':
      c.fillStyle = '#FE0000';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#000095';
      c.fillRect(0, 0, w / 2, h / 2);
      estrella(w / 4, h / 4, h * 0.17, '#FFFFFF');
      disco(w / 4, h / 4, h * 0.08, '#000095');
      disco(w / 4, h / 4, h * 0.065, '#FFFFFF');
      break;
    case 'SAU': // Verde con la espada blanca (sin la inscripción).
      c.fillStyle = '#006C35';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#FFFFFF';
      c.fillRect(w * 0.22, h * 0.66, w * 0.56, h * 0.05);
      for (let i = 0; i < 5; i++) c.fillRect(w * (0.26 + i * 0.1), h * 0.3, w * 0.06, h * 0.06);
      break;
    case 'CAN': {
      franjas(['#D80621', '#FFFFFF', '#FFFFFF', '#D80621'], true);
      // Hoja de arce simplificada: estrella de once puntas y el pecíolo.
      c.beginPath();
      for (let i = 0; i < 22; i++) {
        const a = -Math.PI / 2 + (Math.PI * i) / 11;
        const rr = i % 2 ? h * 0.12 : h * 0.27;
        c[i ? 'lineTo' : 'moveTo'](w / 2 + rr * Math.cos(a), h * 0.48 + rr * Math.sin(a));
      }
      c.fillStyle = '#D80621';
      c.fill();
      c.fillRect(w / 2 - 1.5, h * 0.55, 3, h * 0.25);
      break;
    }
    case 'IDN': franjas(['#CE1126', '#FFFFFF']); break;
    case 'THA': franjas(['#A51931', '#F4F5F8', '#2D2A4A', '#2D2A4A', '#F4F5F8', '#A51931']); break;
    case 'UKR': franjas(['#0057B7', '#FFD700']); break;
    case 'USA':
      franjas(Array.from({length: 13}, (_, i) => (i % 2 ? '#FFFFFF' : '#B22234')));
      c.fillStyle = '#3C3B6E';
      c.fillRect(0, 0, w * 0.42, h * 0.54);
      break;
    default:
      if (ENSENAS_EXTRA[pais]) ENSENAS_EXTRA[pais](c, w, h);
      else {
        c.fillStyle = '#9AA0A4';
        c.fillRect(0, 0, w, h);
      }
  }
};
/** Enseñas de marinas que añaden otros módulos (src/armas-paises-huecos.ts: Alemania, Singapur, Polonia…). */
const ENSENAS_EXTRA: Record<string, (c: CanvasRenderingContext2D, w: number, h: number) => void> = {};
const texEnsena = (pais: string) => lienzo(`ensena|${pais}`, 96, 64, (c, w, h) => dibujarEnsena(c, pais, w, h));

/** Bandera de popa en su asta (pequeña y discreta: la marina ya la dice el gris y el número). */
const ensena = (g: THREE.Object3D, pais: string, x: number, y: number, z: number, tam: number) => {
  fina(cilindro(g, std('#2F3337', 0.5, 0.4), tam * 0.025, tam * 0.02, tam * 1.3, x, y, z, 5));
  const m = mat(`ens|${pais}`, () => new THREE.MeshStandardMaterial({map: texEnsena(pais), roughness: 0.85, side: THREE.DoubleSide}));
  const o = fina(poner(g, memo(`ensena${tam}`, () => {
    // Paño con una ondulación suave (no una tabla).
    const p = new THREE.PlaneGeometry(tam, tam * 0.66, 6, 1);
    const pos = p.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin((pos.getX(i) / tam + 0.5) * Math.PI * 1.6) * tam * 0.06);
    p.computeVertexNormals();
    // Vaina (lado del cantón, u = 0) junto al asta y el paño hacia popa: se ve del derecho por babor y del revés por
    // estribor, como una bandera de tela (antes la vaina quedaba en el extremo suelto).
    return p.rotateX(Math.PI / 2).rotateZ(-Math.PI / 2).translate(0, -tam / 2, 0);
  }), m, x, y, z + tam * 0.95));
  o.userData.sinAO = true;
};

/** Número de costado (o letras) en lienzo transparente: relleno y, si la marina lo usa, sombra desplazada. */
const texNumero = (texto: string, color: string, sombra: string | null) => lienzo(`num|${texto}|${color}|${sombra}`, 64 * Math.max(2, texto.length), 96,
  (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.font = `bold ${Math.round(h * 0.86)}px "Arial Narrow", Arial, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (sombra) {
      c.fillStyle = sombra;
      c.fillText(texto, w / 2 + 4, h / 2 + 6);
    }
    c.fillStyle = color;
    c.fillText(texto, w / 2, h / 2 + 2);
  });
const matNumero = (texto: string, e: Esquema) => mat(`num|${texto}|${e.num}`, () => new THREE.MeshStandardMaterial({
  map: texNumero(texto, e.num, e.sombra), transparent: true, alphaTest: 0.25, roughness: 0.7, polygonOffset: true,
  polygonOffsetFactor: -2, polygonOffsetUnits: -2}));

/** Calco plano sobre una cubierta (en z), centrado en (x, y). */
const calco = (g: THREE.Object3D, tex: THREE.Texture, ancho: number, largo: number, x: number, y: number, z: number, giro = 0,
  color = '#FFFFFF') => {
  const m = mat(`calco|${tex.uuid}|${color}`, () => new THREE.MeshStandardMaterial({map: tex, color, roughness: 0.85, metalness: 0.05, polygonOffset: true,
    polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexColors: true}));
  const o = poner(g, memo(`p${ancho}|${largo}`, () => new THREE.PlaneGeometry(ancho, largo)), m, x, y, z);
  o.rotation.z = giro;
  return o;
};

/** Panel AESA (cara de radar): losa fina con su rejilla de módulos, en el centro p mirando a n. */
const aesa = (g: THREE.Object3D, ancho: number, alto: number, p: THREE.Vector3, n: THREE.Vector3, grosor = 0.35) =>
  panel(g, mat('aesa', () => new THREE.MeshStandardMaterial({map: texAESA(), roughness: 0.38, metalness: 0.45})), ancho, alto, grosor, p, n,
    Math.min(0.12, grosor * 0.4));

// ── Espuma y estela ──────────────────────────────────────────────────────────────

/**
 * Espuma (semilla fija): manchas y filamentos blancos que se desvanecen en v (v = 0 pegado al casco, v = 1 fuera);
 * en u se repite. Sirve para la orla de la flotación y, girada, para la estela.
 */
const texEspuma = () => lienzo('espuma', 256, 128, (c, w, h) => {
  c.clearRect(0, 0, w, h);
  const r = azar(61);
  for (let i = 0; i < 2600; i++) {
    const v = Math.pow(r(), 1.7);
    const a = (1 - v) * (0.25 + r() * 0.55);
    c.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
    const x = r() * w;
    const y = v * h;
    c.fillRect(x, y, 2 + r() * (12 - v * 9), 1 + r() * 2.5);
    if (x > w - 14) c.fillRect(x - w, y, 2 + r() * 6, 1 + r() * 2);
  }
  const gr = c.createLinearGradient(0, 0, 0, h * 0.35);
  gr.addColorStop(0, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = gr;
  c.fillRect(0, 0, w, h * 0.35);
}, true);
const matEspuma = () => mat('espuma', () => {
  // Copia propia sin volteo: v = 0 (pegado al casco) es la fila de arriba del lienzo, la densa.
  const t = texEspuma().clone();
  t.flipY = false;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return new THREE.MeshBasicMaterial({map: t, transparent: true, depthWrite: false, opacity: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4,
    polygonOffsetUnits: -4});
});

/**
 * Orla de espuma en la flotación (más ancha en la ola de proa y en la aleta de popa) y estela de popa: lavado central
 * que se abre y se apaga hacia atrás, con dos brazos de Kelvin (≈19°) muy suaves. `ancho(y)`: media manga en la
 * flotación; `espejo`: media manga del espejo. Todo a ras de agua y sin sombra.
 */
const espuma = (g: THREE.Object3D, ancho: (y: number) => number, y0: number, y1: number, velocidad: number, espejo: number) => {
  const L = y1 - y0;
  const clave = `esp|${L.toFixed(2)}|${velocidad}|${ancho(0).toFixed(2)}|${ancho(y1 - L * 0.1).toFixed(2)}|${espejo.toFixed(2)}`;
  const geo = memo(clave, () => {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const N = 40;
    const z = Math.max(0.05, L * 0.0012);
    const quad = (a: number, b: number, c: number, d: number) => idx.push(a, b, c, a, c, d);
    // Orla a cada banda y por la proa (cerrando en la roda).
    for (const s of [1, -1]) {
      const base = pos.length / 3;
      for (let i = 0; i <= N; i++) {
        const y = y0 + (L * i) / N;
        const x = ancho(y);
        const proa = THREE.MathUtils.smoothstep(y, y1 - L * 0.22, y1);
        const w = L * (0.012 + 0.06 * velocidad * proa + 0.02 * velocidad * (1 - THREE.MathUtils.smoothstep(y, y0, y0 + L * 0.2)));
        pos.push(s * x, y, z, s * (x + w), y + w * 0.6 * proa, z);
        uv.push(y / 14, 0, y / 14, 1);
      }
      for (let i = 0; i < N; i++) {
        const a = base + i * 2;
        if (s > 0) quad(a, a + 2, a + 3, a + 1);
        else quad(a, a + 1, a + 3, a + 2);
      }
    }
    if (velocidad > 0) {
      // Lavado de popa: de la anchura del espejo a 1,8 veces, en 0,45 esloras; v a lo largo (se apaga al final).
      const largo = L * 0.45 * velocidad;
      const base = pos.length / 3;
      const M = 12;
      for (let i = 0; i <= M; i++) {
        const t = i / M;
        const y = y0 - largo * t;
        const w = espejo * (0.9 + 0.9 * Math.sqrt(t));
        pos.push(-w, y, z, w, y, z);
        // El lavado empieza ya algo abierto (v = 0,3): pegado al espejo no es una sábana blanca.
        const v = 0.3 + 0.7 * t;
        uv.push(0, v, (w * 2) / 14, v);
      }
      for (let i = 0; i < M; i++) {
        const a = base + i * 2;
        quad(a, a + 1, a + 3, a + 2);
      }
      // Brazos de Kelvin: tiras finas que salen de la aleta abriéndose ~19°.
      for (const s of [1, -1]) {
        const b = pos.length / 3;
        const t19 = Math.tan((19.5 * Math.PI) / 180);
        for (let i = 0; i <= M; i++) {
          const t = i / M;
          const y = y0 + L * 0.05 - largo * 1.2 * t;
          const x = s * (espejo + (y0 + L * 0.05 - y) * t19);
          const w = L * 0.01 * (1 + 2 * t);
          pos.push(x, y, z, x + s * w, y - w * 0.3, z);
          uv.push(y / 14, 0.15 + 0.85 * t, y / 14, 1);
        }
        for (let i = 0; i < M; i++) {
          const a = b + i * 2;
          if (s > 0) quad(a, a + 2, a + 3, a + 1);
          else quad(a, a + 1, a + 3, a + 2);
        }
      }
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    out.setIndex(idx);
    out.computeVertexNormals();
    out.userData.sinAO = true;
    return out;
  });
  const o = fina(poner(g, geo, matEspuma()));
  o.renderOrder = 1;
  return o;
};

// ── Casco por secciones ──────────────────────────────────────────────────────────

type FormaCasco = {
  eslora: number;
  manga: number;
  /** Altura de la cubierta sobre la flotación en la maestra (m). */
  francobordo: number;
  /** Subida de la cubierta hacia la proa (m). */
  arrufo?: number;
  /** Retraso de la roda en la flotación respecto a la cubierta (m): proa lanzada. */
  lanzamiento?: number;
  /** Fracción de eslora del afinado de proa; de popa y ancho del espejo (fracción de la manga). */
  proa?: number;
  popa?: number;
  espejo?: number;
  /** Exponente del afinado (2 = fina) y redondez de la roda en planta (1 = afilada). */
  llenado?: number;
  redondez?: number;
  /** Manga en la flotación / manga en cubierta (el abanico de los costados). */
  ensanche?: number;
  /** Alto de la franja de flotación sobre el agua (m) y calado modelado (m) bajo ella. */
  franja?: number;
  calado?: number;
  /** Ancho del trancanil (borde claro de la cubierta, m). */
  borde?: number;
  /** Abanico de proa: cuánto se recoge además la flotación en el tercio de proa (0 = nada; 0,3 = muy marcado). */
  abanico?: number;
  /** Espuma en la flotación y estela a popa (velocidad relativa 0…1; 0 = parado, sin estela). */
  espuma?: number;
};
type Casco = {
  altura: (y: number) => number;
  media: (y: number) => number;
  /** Punto del costado de estribor a la altura z en y, con su normal (para números y escobenes). */
  costado: (y: number, z: number) => {x: number; n: THREE.Vector3};
  eslora: number;
};
const completa = (f: FormaCasco) => ({arrufo: 0, lanzamiento: 0, proa: 0.35, popa: 0.12, espejo: 0.75, llenado: 2, redondez: 1.2,
  ensanche: 0.92, franja: 1, calado: 1.5, borde: 0.5, abanico: 0.18, espuma: 0.6, ...f});
/** 0 en la popa y la maestra, 1 en el tercio de proa (transición suave): dónde actúa el abanico. */
const enProa = (L: number, y: number) => THREE.MathUtils.smoothstep(y, L / 2 - 0.36 * L, L / 2 - 0.06 * L);
const mediaManga = (f: ReturnType<typeof completa>, y: number, flotacion: boolean) => {
  const L = f.eslora;
  const yRoda = L / 2 - (flotacion ? f.lanzamiento : 0);
  const inicio = L / 2 - f.proa * L;
  if (y >= yRoda) return 0;
  let h = f.manga / 2;
  if (y > inicio) {
    const u = (y - inicio) / (yRoda - inicio);
    h *= Math.pow(Math.max(0, 1 - Math.pow(u, f.llenado)), 1 / f.redondez);
  }
  const finPopa = -L / 2 + f.popa * L;
  if (y < finPopa) h *= 1 - (1 - f.espejo) * Math.pow((finPopa - y) / (f.popa * L), 1.7);
  return flotacion ? h * (f.ensanche - f.abanico * enProa(L, y)) : h;
};

/**
 * Casco generado por secciones: costados con abanico curvo y sombreado suave, franja de flotación oscura (y un poco
 * de obra viva bajo el agua, para los planos bajos), cubierta con arrufo y trancanil, roda lanzada y espejo de popa.
 */
const casco = (g: THREE.Object3D, forma: FormaCasco, e: Esquema): Casco => {
  const f = completa(forma);
  const L = f.eslora;
  const altura = (y: number) => f.francobordo + f.arrufo * Math.pow(Math.max(0, y / (L / 2)), 2.2);
  const media = (y: number) => mediaManga(f, y, false);
  const clave = JSON.stringify(f);
  const N = 56;
  const ys = Array.from({length: N + 1}, (_, i) => -L / 2 + (L * (1 - Math.cos((Math.PI * i) / N))) / 2);
  const hMax = f.francobordo + f.arrufo;
  const yRodaF = L / 2 - f.lanzamiento;
  const zBajo = (y: number) => (y > yRodaF ? (altura(y) * (y - yRodaF)) / Math.max(1e-6, f.lanzamiento) : 0);
  const filas = (y: number) => {
    const h = altura(y);
    const zb = zBajo(y);
    // La franja va a altura fija (no sube por la roda): donde la roda arranca por encima, no hay franja.
    const k = THREE.MathUtils.clamp((f.franja - zb) / Math.max(1e-6, h - zb), 0, 1);
    return {h, zb, ts: [0, k * 0.45, k, k + (1 - k) * 0.2, k + (1 - k) * 0.45, k + (1 - k) * 0.7, k + (1 - k) * 0.88, 1]};
  };
  const xEn = (y: number, t: number) => {
    const xb = mediaManga(f, y, true);
    const xa = media(y);
    // Con abanico la curva del costado se hace cóncava a proa: casi vertical abajo y abierta arriba.
    return xb + (xa - xb) * Math.pow(t, 1.5 + 1.6 * f.abanico * enProa(L, y));
  };
  const gCostado = memo('casco' + clave, () => {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const grupos: [number, number, number][] = [];
    const F = 10; // dos filas bajo el agua + ocho sobre ella (la primera, antiincrustante rojo)
    const lado = (s: number) => {
      const base = pos.length / 3;
      for (const y of ys) {
        const {h, zb, ts} = filas(y);
        const xb = mediaManga(f, y, true);
        for (const zz of [-f.calado, -f.calado * 0.45]) {
          // A proa de la roda en la flotación no hay obra viva: el vértice se recoge en la roda (sin aleta central).
          const q = -zz / f.calado;
          const z = y > yRodaF ? zb : zz;
          pos.push(s * xb * (1 - 0.35 * q * q), y, z);
          uv.push(y / 48, z / hMax);
        }
        for (const t of ts) {
          const z = zb + (h - zb) * t;
          pos.push(s * xEn(y, t), y, z);
          uv.push(y / 48, z / hMax);
        }
      }
      const tri = (a: number, b: number, c: number) => (s > 0 ? idx.push(a, b, c) : idx.push(a, c, b));
      for (let fila = 0; fila < F - 1; fila++) {
        const desde = idx.length;
        for (let i = 0; i < N; i++) {
          const a = base + i * F + fila;
          const b = base + (i + 1) * F + fila;
          tri(a, b, b + 1);
          tri(a, b + 1, a + 1);
        }
        grupos.push([desde, idx.length - desde, fila <= 2 ? 2 : fila === 3 ? 1 : 0]);
      }
      return base;
    };
    const b0 = lado(1);
    const b1 = lado(-1);
    // Fondo plano (no se ve casi nunca; cierra el casco en los planos rasantes).
    const desdeF = idx.length;
    for (let i = 0; i < N; i++) {
      const a = b0 + i * F;
      const b = b0 + (i + 1) * F;
      const c = b1 + i * F;
      const d = b1 + (i + 1) * F;
      idx.push(a, c, d, a, d, b);
    }
    grupos.push([desdeF, idx.length - desdeF, 2]);
    // Espejo de popa (vértices propios: arista viva).
    const yP = ys[0];
    const {h: hP} = filas(yP);
    const xP = media(yP);
    const xF = mediaManga(f, yP, true);
    const b = pos.length / 3;
    pos.push(-xF, yP, -f.calado, xF, yP, -f.calado, xF, yP, f.franja, -xF, yP, f.franja, xP, yP, hP, -xP, yP, hP);
    uv.push(0, -0.1, 0.3, -0.1, 0.3, f.franja / hMax, 0, f.franja / hMax, 0.3, 1, 0, 1);
    const desde = idx.length;
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    grupos.push([desde, 6, 2]);
    const d2 = idx.length;
    idx.push(b + 3, b + 4, b + 2, b + 3, b + 5, b + 4);
    grupos.push([d2, 6, 0]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    for (const [s0, n, m] of grupos) geo.addGroup(s0, n, m);
    geo.computeVertexNormals();
    return geo;
  });
  const gCubierta = memo('cubierta' + clave, () => {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (const y of ys) {
      const h = altura(y);
      const x = media(y);
      const xi = Math.max(0, x - f.borde);
      pos.push(-x, y, h, -xi, y, h, xi, y, h, x, y, h);
      uv.push(-x / 14, y / 14, -xi / 14, y / 14, xi / 14, y / 14, x / 14, y / 14);
    }
    const grupos: [number, number, number][] = [];
    for (const col of [0, 1, 2]) {
      const desde = idx.length;
      for (let i = 0; i < N; i++) {
        const a = i * 4 + col;
        const c = (i + 1) * 4 + col;
        idx.push(a, a + 1, c + 1, a, c + 1, c);
      }
      grupos.push([desde, idx.length - desde, col === 1 ? 1 : 0]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    for (const [s0, n, m] of grupos) geo.addGroup(s0, n, m);
    geo.computeVertexNormals();
    return geo;
  });
  const lisa = mat(`casco|${e.casco}`, () => new THREE.MeshStandardMaterial({color: e.casco, roughness: 0.6, metalness: 0.18, vertexColors: true}));
  const costadoM = mat(`costado|${e.casco}|${e.oxido}`, () => new THREE.MeshStandardMaterial({color: e.casco, map: texCostado(Math.round(e.oxido * 2) / 2),
    roughness: 0.6, metalness: 0.18, vertexColors: true}));
  const banda = std('#24272A', 0.8, 0.05);
  // Obra viva con antiincrustante rojo oscuro: asoma una franja fina entre el agua y la banda negra de flotación.
  const rojo = mat('antiincrustante', () => new THREE.MeshStandardMaterial({color: '#6E2A24', map: texCostado(1), roughness: 0.85, metalness: 0.05,
    vertexColors: true}));
  const cub = mat(`cub|${e.cubierta}`, () => new THREE.MeshStandardMaterial({color: e.cubierta, map: texCubierta(), roughness: 0.92, metalness: 0.04,
    vertexColors: true}));
  poner(g, gCostado, [costadoM, banda, rojo]);
  if (f.espuma > 0) {
    const yR = L / 2 - f.lanzamiento;
    espuma(g, (y) => mediaManga(f, Math.min(y, yR - 0.01), true), -L / 2, yR, f.espuma, mediaManga(f, -L / 2, true));
  }
  poner(g, gCubierta, [lisa, cub]);
  const costado = (y: number, z: number) => {
    const {h, zb} = filas(y);
    const t = THREE.MathUtils.clamp((z - zb) / Math.max(1e-6, h - zb), 0, 1);
    const x = xEn(y, t);
    const dt = 0.02;
    const dxdt = (xEn(y, Math.min(1, t + dt)) - xEn(y, Math.max(0, t - dt))) / (Math.min(1, t + dt) - Math.max(0, t - dt));
    const dzdt = h - zb;
    const dxdy = (xEn(y + 0.5, t) - xEn(y - 0.5, t)) / 1;
    // Normal = (∂/∂y) × (∂/∂t): sigue el abanico y el afinado de la proa.
    return {x, n: V(dzdt, -dxdy * dzdt, -dxdt).normalize()};
  };
  return {altura, media, costado, eslora: L};
};

/** Número de costado a ambas bandas (a proa), pegado al abanico del casco. */
const numeroCasco = (g: THREE.Object3D, c: Casco, texto: string, e: Esquema, y: number, alto: number, z?: number) => {
  const zc = z ?? c.altura(y) * 0.5 + 0.4;
  const m = matNumero(texto, e);
  const ancho = alto * (64 * Math.max(2, texto.length)) / 96;
  for (const s of [1, -1]) {
    const {x, n} = c.costado(y, zc);
    const nn = V(s * n.x, n.y, n.z);
    const o = panel(g, m, ancho, alto, 0.01, V(s * (x + 0.05), y, zc), nn);
    o.userData.sinAO = true;
    fina(o);
  }
};

/** Barandilla a ambas bandas entre y0 e y1 (a lo largo del trancanil). */
const barandilla = (g: THREE.Object3D, c: Casco, y0: number, y1: number, alto = 1.1) => {
  const m = mat('barandilla', () => {
    const t = texBarandilla().clone();
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({map: t, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.3});
  });
  const n = Math.max(2, Math.round((y1 - y0) / 4));
  for (const s of [1, -1]) {
    const pos: number[] = [];
    const uv: number[] = [];
    let u = 0;
    for (let i = 0; i <= n; i++) {
      const y = y0 + ((y1 - y0) * i) / n;
      const x = s * Math.max(0, c.media(y) - 0.15);
      const z = c.altura(y);
      if (i > 0) {
        const yp = y0 + ((y1 - y0) * (i - 1)) / n;
        u += Math.hypot(y - yp, x - s * Math.max(0, c.media(yp) - 0.15)) / 8;
      }
      pos.push(x, y, z, x, y, z + alto);
      uv.push(u, 0, u, 1);
    }
    const idx: number[] = [];
    for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.userData.sinAO = true;
    fina(poner(g, geo, m));
  }
};

/** Amurada de proa (costado que sigue por encima de la cubierta, de y0 a la roda): proas cerradas de sigilo. */
const amurada = (g: THREE.Object3D, c: Casco, m: THREE.Material, y0: number, alto: number) => {
  const n = 14;
  const pos: number[] = [];
  const idx: number[] = [];
  const yR = c.eslora / 2;
  for (let i = 0; i <= n; i++) {
    const y = y0 + ((yR - 0.3 - y0) * i) / n;
    const x = c.media(y);
    const z = c.altura(y);
    const h = alto * Math.min(1, (i / n) * 3);
    const xo = x + h * 0.08; // sigue el abanico
    pos.push(x, y, z, xo, y, z + h, -x, y, z, -xo, y, z + h);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 4;
    const b = a + 4;
    idx.push(a, b, b + 1, a, b + 1, a + 1); // estribor
    idx.push(a + 2, b + 3, b + 2, a + 2, a + 3, b + 3); // babor
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const dm = mat(`amurada|${(m as THREE.MeshStandardMaterial).color.getHexString()}`, () => {
    const s = (m as THREE.MeshStandardMaterial).clone();
    s.side = THREE.DoubleSide;
    return s;
  });
  poner(g, geo, dm);
};

/** Escobén (boca del ancla) con su ancla y el reguero de óxido, a ambas amuras. */
const escoben = (g: THREE.Object3D, c: Casco, y: number, z: number, r: number) => {
  const oscuro = std('#1E2124', 0.8, 0.2);
  const ancla = std('#2A2D30', 0.5, 0.5);
  const oxido = mat('reguero', () => new THREE.MeshStandardMaterial({color: '#7A4A2A', transparent: true, opacity: 0.45, roughness: 0.9,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1}));
  for (const s of [1, -1]) {
    const {x, n} = c.costado(y, z);
    const nn = V(s * n.x, n.y, n.z);
    fina(panel(g, oscuro, r * 2, r * 1.6, 0.05, V(s * x, y, z), nn, r * 0.3));
    fina(panel(g, ancla, r * 1.4, r * 1.8, 0.25, V(s * x, y, z - r * 0.6), nn, 0.08));
    const o = fina(panel(g, oxido, r * 0.5, z * 0.7, 0.01, V(s * (x + 0.02), y + r * 0.3, z * 0.55), nn));
    o.userData.sinAO = true;
  }
};

/** Bitas de amarre (pares de bolardos) y tapas de registro a lo largo de la cubierta, a ambas bandas. */
const herrajes = (g: THREE.Object3D, c: Casco, ys: number[]) => {
  const m = std('#3B4045', 0.6, 0.35);
  for (const y of ys) for (const s of [-1, 1]) {
    const x = s * (c.media(y) - 1.1);
    const z = c.altura(y);
    for (const d of [-0.35, 0.35]) cilindro(g, m, 0.17, 0.15, 0.55, x, y + d, z, 8);
    caja(g, m, 0.5, 1.2, 0.12, x, y, z);
  }
};

// ── Equipos ──────────────────────────────────────────────────────────────────────

/**
 * Torre de cañón de sigilo (130 mm chino H/PJ-38, Mk 45 Mod 4, A-192): escudo facetado de planta hexagonal, caña con
 * su manguito y freno de boca, anillo de base. `r`: ancho del escudo.
 */
const canon = (g: THREE.Object3D, m: THREE.Material, x: number, y: number, z: number, ancho: number, largo: number, alto: number,
  cana: number, calibre: number, tipo: 'sigilo' | 'redondo' | 'oto' = 'sigilo') => {
  const metal = std('#3A3E42', 0.45, 0.5);
  const t = new THREE.Group();
  t.position.set(x, y, z);
  g.add(t);
  cilindro(t, m, ancho * 0.42, ancho * 0.42, 0.5, 0, 0, 0, 18);
  if (tipo === 'sigilo') {
    const w = ancho / 2;
    losa(t, m, [[0, largo * 0.55], [w * 0.75, largo * 0.4], [w, -largo * 0.1], [w * 0.9, -largo * 0.45], [-w * 0.9, -largo * 0.45],
      [-w, -largo * 0.1], [-w * 0.75, largo * 0.4]], alto, 0.5, 0.72);
  } else if (tipo === 'redondo') {
    perfil(t, m, [[-largo * 0.45, 0], [largo * 0.42, 0], [largo * 0.5, alto * 0.35], [largo * 0.3, alto * 0.95], [-largo * 0.2, alto],
      [-largo * 0.45, alto * 0.7]], ancho, 0, 0, 0.5, 0.25);
  } else {
    // Oto Melara 76/62: cúpula de fibra (redondeada) sobre un pedestal corto.
    esfera(t, m, ancho / 2, 0, -largo * 0.05, 0.5 + alto * 0.1, 1, largo / ancho, (alto * 1.6) / ancho, 16);
  }
  const zC = 0.5 + alto * 0.45;
  const yC = tipo === 'oto' ? largo * 0.3 : largo * 0.45;
  revolucion(t, metal, [[0, calibre * 1.9], [0.8, calibre * 1.6], [1.2, calibre * 1.05], [cana - 0.6, calibre * 0.95], [cana - 0.55, calibre * 1.4],
    [cana, calibre * 1.35], [cana + 0.01, 0.0001]], 10, 0, yC, zC).rotation.x = 0.03;
  return t;
};

/** Bloque de celdas VLS: brazola, tapas pintadas y la junta perimetral. */
const vls = (g: THREE.Object3D, x: number, y: number, z: number, filas: number, cols: number, paso = 1.45,
  estilo: 'cuadrada' | 'redonda' = 'cuadrada') => {
  const w = cols * paso;
  const l = filas * paso;
  bloque(g, std('#4E555B', 0.7, 0.2), w + 0.6, l + 0.6, 0.45, x, y, z - 0.05, 0.12);
  calco(g, texVLS(filas, cols, estilo), w, l, x, y, z + 0.41);
};

/**
 * CIWS de cañón rotativo: pedestal, cuerpo, radomo (blanco en Phalanx/Goalkeeper; gris en los chinos y rusos) y la
 * caña. tipo: 'phalanx' | '1130' (chino, 11 cañas) | 'ak630' | 'goalkeeper' | 'ram' (lanzador de 21 celdas) | 'meroka'
 * (español: dos filas de seis cañas de 20 mm bajo una caja con el radar Lynx encima).
 */
const ciws = (g: THREE.Object3D, gris: THREE.Material, x: number, y: number, z: number, tipo: 'phalanx' | '1130' | 'ak630' | 'goalkeeper' | 'ram' | 'meroka',
  rumbo = 0) => {
  const t = new THREE.Group();
  t.position.set(x, y, z);
  t.rotation.z = rumbo;
  g.add(t);
  const metal = std('#33373B', 0.45, 0.5);
  const blanco = std(RADOMO, 0.45, 0.08);
  if (tipo === 'phalanx') {
    cilindro(t, gris, 1.1, 1.0, 1.0, 0, 0, 0, 12);
    bloque(t, gris, 1.5, 1.6, 1.0, 0, -0.2, 1.0, 0.15);
    cilindro(t, blanco, 0.75, 0.75, 1.0, 0, -0.35, 2.0, 14);
    cupula(t, blanco, 0.75, 0, -0.35, 3.0, 14);
    revolucion(t, metal, [[0, 0.22], [2.0, 0.16], [2.01, 0.0001]], 8, 0, 0.5, 1.6);
  } else if (tipo === 'goalkeeper') {
    cilindro(t, gris, 1.2, 1.1, 1.2, 0, 0, 0, 12);
    tronco(t, gris, 2.2, 2.6, 1.6, 0, 0, 1.2, 0.3, 0.4, 0.2);
    caja(t, std('#3E4448', 0.5, 0.4), 1.4, 0.2, 0.9, 0, -1.0, 3.0);
    revolucion(t, metal, [[0, 0.24], [2.4, 0.2], [2.41, 0.0001]], 8, 0, 1.2, 1.9);
  } else if (tipo === 'meroka') {
    cilindro(t, gris, 1.1, 1.0, 0.9, 0, 0, 0, 12);
    bloque(t, gris, 1.9, 2.2, 1.3, 0, -0.2, 0.9, 0.18);
    bloque(t, std('#3E4448', 0.5, 0.4), 1.2, 0.9, 0.8, 0, -0.5, 2.2, 0.12);
    for (let fila = 0; fila < 2; fila++) for (let i = 0; i < 6; i++) {
      revolucion(t, metal, [[0, 0.07], [1.9, 0.06], [1.91, 0.0001]], 6, (i - 2.5) * 0.18, 0.85, 1.3 + fila * 0.22);
    }
  } else if (tipo === 'ram') {
    cilindro(t, gris, 1.0, 0.9, 1.0, 0, 0, 0, 12);
    bloque(t, blanco, 1.5, 2.6, 1.6, 0, 0.2, 1.1, 0.25);
    panel(t, mat('ram', () => new THREE.MeshStandardMaterial({map: texVLS(4, 5, 'redonda'), roughness: 0.6})), 1.3, 1.3, 0.06,
      V(0, 1.5, 1.9), V(0, 1, 0));
  } else {
    // Torreta cerrada de sigilo (Type 1130 / AK-630): cuerpo facetado y la caña asomando por la tronera.
    const s = tipo === '1130' ? 1.25 : 1;
    cilindro(t, gris, 1.0 * s, 0.95 * s, 0.6, 0, 0, 0, 12);
    losa(t, gris, [[0, 1.3 * s], [1.0 * s, 0.7 * s], [1.05 * s, -1.0 * s], [-1.05 * s, -1.0 * s], [-1.0 * s, 0.7 * s]], 1.5 * s, 0.6, 0.7);
    revolucion(t, metal, [[0, 0.22 * s], [1.9 * s, 0.18 * s], [1.91 * s, 0.0001]], 8, 0, 0.9 * s, 0.6 + 0.7 * s);
    if (tipo === '1130') cupula(t, gris, 0.5, 0, -0.6, 0.6 + 1.5 * s, 10);
  }
  return t;
};

/** Lanzadores de misiles antibuque en contenedor (Harpoon, YJ, C-802/Noor, Exocet, Gabriel): haces cruzados. */
const lanzadores = (g: THREE.Object3D, m: THREE.Material, y: number, z: number, tubos: number, largo: number, r: number, cruzado = true,
  separacion = 0) => {
  for (const [lado, giro] of cruzado ? [[1, 1.15], [-1, -1.15]] as const : [[1, 0], [-1, 0]] as const) {
    const haz = new THREE.Group();
    for (let k = 0; k < tubos; k++) {
      const fila = Math.floor(k / 2);
      const col = k % 2;
      if (r > 0.45) bloque(haz, m, r * 2, largo, r * 2, (col - 0.5) * r * 2.15, 0, fila * r * 2.1, 0.12);
      else revolucion(haz, m, [[-largo / 2, 0.0001], [-largo / 2 + 0.01, r], [largo / 2, r], [largo / 2 + 0.01, 0.0001]], 10,
        (col - 0.5) * r * 2.15, 0, r + fila * r * 2.1).rotation.y = 0;
    }
    caja(haz, std('#3E4448', 0.6, 0.3), r * 4.6, 0.3, r * 2 * Math.ceil(tubos / 2), 0, largo * 0.35, 0);
    caja(haz, std('#3E4448', 0.6, 0.3), r * 4.6, 0.3, r * 2 * Math.ceil(tubos / 2), 0, -largo * 0.35, 0);
    haz.rotation.set(0.12, 0, giro);
    haz.position.set(lado * separacion, y + (cruzado ? lado * largo * 0.18 : 0), z);
    g.add(haz);
  }
};

/** Bote (RHIB) en su pescante: casco gris oscuro con flotador naranja apagado o negro. */
const bote = (g: THREE.Object3D, largo: number, x: number, y: number, z: number, color = '#2E3236') => {
  const m = std(color, 0.75, 0.05);
  const b = revolucion(g, m, [[-largo / 2, largo * 0.12], [-largo * 0.3, largo * 0.17], [largo * 0.25, largo * 0.16], [largo * 0.45, largo * 0.09],
    [largo / 2, 0.0001]], 10, x, y, z);
  b.scale.set(1, 1, 0.6);
  bloque(g, std('#C9CCCD', 0.6, 0.1), largo * 0.12, largo * 0.15, largo * 0.07, x, y + largo * 0.05, z + largo * 0.05, 0.05);
};

/** Mástil de antenas: cilindro fino con vergas, látigos y luz de tope. */
const mastilFino = (g: THREE.Object3D, m: THREE.Material, x: number, y: number, z: number, alto: number, verga: number) => {
  fina(cilindro(g, m, alto * 0.05, alto * 0.025, alto, x, y, z, 6));
  fina(caja(g, m, verga, alto * 0.025, alto * 0.025, x, y, z + alto * 0.7));
  for (const s of [-1, 1]) fina(cilindro(g, std('#2E3135', 0.5, 0.4), 0.05, 0.03, alto * 0.25, x + s * verga * 0.45, y, z + alto * 0.7, 4));
  fina(esfera(g, luz(BLANCO_NAV), alto * 0.025, x, y, z + alto + 0.1, 1, 1, 1, 6));
};

/** Luces de costado: roja a babor, verde a estribor. */
const lucesCostado = (g: THREE.Object3D, x: number, y: number, z: number, r = 0.3) => {
  fina(esfera(g, luz(ROJO_NAV), r, -x, y, z, 1, 1, 1, 6));
  fina(esfera(g, luz(VERDE_NAV), r, x, y, z, 1, 1, 1, 6));
};

/** Cristalera de puente sobre una cara inclinada (centro, normal), con montantes. */
const cristalera = (g: THREE.Object3D, ancho: number, alto: number, p: THREE.Vector3, n: THREE.Vector3, montantes = 6, colorMarco = '#B9BEC1') => {
  panel(g, cristal(), ancho, alto, 0.12, p, n);
  const marco = std(colorMarco, 0.55, 0.2);
  const nn = n.clone().normalize();
  const der = Math.abs(nn.z) > 0.98 ? V(1, 0, 0) : V(0, 0, 1).cross(nn).normalize();
  for (let k = 0; k <= montantes; k++) {
    panel(g, marco, 0.12, alto, 0.16, p.clone().addScaledVector(der, -ancho / 2 + (ancho * k) / montantes), nn);
  }
};

/** Puerta estanca o cierre de cajón sobre una cara. */
const puerta = (g: THREE.Object3D, ancho: number, alto: number, p: THREE.Vector3, n: THREE.Vector3, color: string) =>
  panel(g, mat(`puerta|${color}`, () => new THREE.MeshStandardMaterial({color, map: texPuerta(), roughness: 0.65, metalness: 0.2})),
    ancho, alto, 0.08, p, n);

// ── Oclusión falsa y fusión de mallas ───────────────────────────────────────────────

/** Color de vértice: más oscuro al pie y por debajo, con bandas de chapa muy suaves. */
const sombrearVertices = (geo: THREE.BufferGeometry) => {
  if (geo.userData.ao) return;
  geo.userData.ao = true;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const cs = new Float32Array(pos.count * 3);
  geo.computeBoundingBox();
  const b = geo.boundingBox!;
  const alto = b.max.z - b.min.z;
  const tam = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, alto, 1e-6);
  const banda = tam / 22;
  const limpio = Boolean(geo.userData.sinAO);
  for (let i = 0; i < pos.count; i++) {
    let k = 1;
    if (!limpio) {
      const t = alto > tam * 0.02 ? (pos.getZ(i) - b.min.z) / alto : 1;
      k = 0.68 + 0.32 * Math.pow(t, 0.55);
      if (nor.getZ(i) < -0.4) k *= 0.8;
      k *= 1 + 0.05 * (hash(Math.floor(pos.getY(i) / banda) * 7.13 + Math.floor(pos.getX(i) / banda) * 131.7) - 0.5);
    }
    cs[i * 3] = cs[i * 3 + 1] = cs[i * 3 + 2] = k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cs, 3));
};
const ATRIBUTOS = ['position', 'normal', 'uv', 'color'];
/** UV por proyección en caja (en metros / paso): la chapa sigue sin costuras de un bloque a otro. */
const proyectar = (geo: THREE.BufferGeometry, paso?: number) => {
  if (!paso) return geo;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const [ax, ay, az] = [Math.abs(nor.getX(i)), Math.abs(nor.getY(i)), Math.abs(nor.getZ(i))];
    const [x, y, z] = [pos.getX(i) / paso, pos.getY(i) / paso, pos.getZ(i) / paso];
    if (az >= ax && az >= ay) uv.setXY(i, x, y);
    else if (ax >= ay) uv.setXY(i, y + 0.37, z);
    else uv.setXY(i, x + 0.61, z);
  }
  uv.needsUpdate = true;
  return geo;
};
/** Funde las mallas de una pieza que comparten material (y si proyectan sombra) en una. */
const compactar = (n: THREE.Group, nombre: string) => {
  const g = n.children[0];
  n.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert();
  const grupos = new Map<string, {mat: THREE.Material; fina: boolean; mallas: THREE.Mesh[]; idx: number[]}>();
  let i = 0;
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    i++;
    sombrearVertices(m.geometry);
    if (Array.isArray(m.material)) return;
    const k = `${m.material.uuid}|${m.userData.sinSombra ? 1 : 0}`;
    let gr = grupos.get(k);
    if (!gr) grupos.set(k, gr = {mat: m.material, fina: Boolean(m.userData.sinSombra), mallas: [], idx: []});
    gr.mallas.push(m);
    gr.idx.push(i);
  });
  for (const gr of grupos.values()) {
    const paso = gr.mat.userData.uvMundo as number | undefined;
    if (gr.mallas.length < 2 && !paso) continue;
    const geo = memo(`fundida|${nombre}|${gr.idx.join(',')}`, () => proyectar(mergeGeometries(gr.mallas.map((m) => {
      const x = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      x.clearGroups();
      if (!x.attributes.uv) x.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(x.attributes.position.count * 2), 2));
      for (const a of Object.keys(x.attributes)) if (!ATRIBUTOS.includes(a)) x.deleteAttribute(a);
      x.morphAttributes = {};
      x.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      return x;
    }))!, paso));
    geo.userData.ao = true;
    for (const m of gr.mallas) m.removeFromParent();
    const o = poner(g, geo, gr.mat);
    if (gr.fina) o.userData.sinSombra = true;
  }
  const vacios: THREE.Object3D[] = [];
  g.traverse((o) => {
    if (o !== g && !(o as THREE.Mesh).isMesh && !o.children.length) vacios.push(o);
  });
  for (const o of vacios) o.removeFromParent();
};

// ── Kit de un buque ──────────────────────────────────────────────────────────────

/** Materiales de un buque de superficie para un país. */
const kit = (pais: string) => {
  const e = esquema(pais);
  return {
    e,
    sup: chapa(e.sup, e.oxido),
    sup2: chapa(e.casco, e.oxido),
    oscuro: std('#3A3F44', 0.55, 0.3),
    negro: std('#1E2124', 0.75, 0.2),
    metal: std('#33373B', 0.45, 0.5),
    blanco: std(RADOMO, 0.45, 0.08),
    cub: mat(`cubsup|${e.cubierta}`, () => new THREE.MeshStandardMaterial({color: e.cubierta, map: texCubierta(), roughness: 0.92, metalness: 0.04,
      vertexColors: true})),
  };
};
type Kit = ReturnType<typeof kit>;

/** Escape de chimenea: boca oscura con un velo de hollín. */
const bocaHumo = (g: THREE.Object3D, w: number, l: number, x: number, y: number, z: number) => {
  caja(g, std('#191B1D', 0.95, 0), w, l, 0.3, x, y, z);
  caja(g, std('#2C2F31', 0.9, 0.05), w * 1.1, l * 1.1, 0.12, x, y, z - 0.05);
};

/** Cubierta de vuelo de popa con su marca (calco) y las redes de seguridad en el borde. */
const helipuerto = (g: THREE.Object3D, c: Casco, y0: number, y1: number, estilo: 'otan' | 'h' = 'otan') => {
  const yc = (y0 + y1) / 2;
  const ancho = Math.min(c.media(y1), c.media(yc)) * 2 - 1.2;
  calco(g, texHelipuerto(estilo), ancho, y1 - y0, 0, yc, c.altura(yc) + 0.04);
};

/** Panel octogonal SPY-1 (Aegis), en la cara de una superestructura. */
const spy1 = (g: THREE.Object3D, r: number, p: THREE.Vector3, n: THREE.Vector3) => {
  const o = poner(g, memo(`spy${r}`, () => new THREE.CylinderGeometry(r, r, 0.4, 8).rotateY(Math.PI / 8).rotateX(Math.PI / 2)),
    mat('spy', () => new THREE.MeshStandardMaterial({color: '#C4CBD1', map: texAESA(), roughness: 0.5, metalness: 0.2})));
  o.position.copy(p).addScaledVector(n.clone().normalize(), 0.2);
  o.lookAt(o.position.clone().add(n));
  return o;
};


// ── Portaaviones y buques de asalto ─────────────────────────────────────────────────

/** Corte de una poligonal con la horizontal y: [x mínima, x máxima]. */
const anchoEn = (poly: [number, number][], y: number): [number, number] => {
  let a = Infinity;
  let b = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % poly.length];
    if ((y0 <= y && y1 >= y) || (y1 <= y && y0 >= y)) {
      const x = y1 === y0 ? x0 : x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
      a = Math.min(a, x, y1 === y0 ? x1 : x);
      b = Math.max(b, x, y1 === y0 ? x1 : x);
    }
  }
  return [a, b];
};

type Pintor = {c: CanvasRenderingContext2D; X: (x: number) => number; Y: (y: number) => number; m: number};
/** Línea de cubierta en metros (ancho en m; trazo discontinuo opcional en m). */
const trazo = (p: Pintor, pts: [number, number][], color: string, ancho: number, guion: number[] = []) => {
  p.c.strokeStyle = color;
  p.c.lineWidth = Math.max(1, ancho * p.m);
  p.c.setLineDash(guion.map((d) => d * p.m));
  p.c.beginPath();
  pts.forEach(([x, y], i) => p.c[i ? 'lineTo' : 'moveTo'](p.X(x), p.Y(y)));
  p.c.stroke();
  p.c.setLineDash([]);
};
/** Texto pintado en cubierta, derecho visto desde popa (alto en m). */
const rotular = (p: Pintor, texto: string, x: number, y: number, alto: number, color = 'rgba(240,240,232,0.92)', giro = 0) => {
  p.c.save();
  p.c.translate(p.X(x), p.Y(y));
  p.c.rotate(giro);
  p.c.fillStyle = color;
  p.c.font = `bold ${Math.round(alto * p.m)}px Arial, sans-serif`;
  p.c.textAlign = 'center';
  p.c.textBaseline = 'middle';
  p.c.fillText(texto, 0, 0);
  p.c.restore();
};
/** Ascensor de borde o central: rectángulo con su junta oscura y un rayado de seguridad. */
const ascensor = (p: Pintor, x0: number, y0: number, x1: number, y1: number) => {
  p.c.fillStyle = 'rgba(0,0,0,0.08)';
  p.c.fillRect(p.X(Math.min(x0, x1)), p.Y(Math.max(y0, y1)), Math.abs(x1 - x0) * p.m, Math.abs(y1 - y0) * p.m);
  trazo(p, [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], 'rgba(20,22,24,0.6)', 0.35);
  trazo(p, [[x0 + 0.8, y0 + 0.8], [x1 - 0.8, y0 + 0.8], [x1 - 0.8, y1 - 0.8], [x0 + 0.8, y1 - 0.8], [x0 + 0.8, y0 + 0.8]], 'rgba(232,190,60,0.7)', 0.3, [1.5, 1.5]);
};
/** Catapulta: ranura oscura, guías y el deflector de chorro al arranque. */
const catapulta = (p: Pintor, x0: number, y0: number, x1: number, y1: number) => {
  trazo(p, [[x0, y0], [x1, y1]], 'rgba(18,20,22,0.85)', 0.5);
  const d = Math.hypot(x1 - x0, y1 - y0);
  const nx = (-(y1 - y0) / d) * 1.4;
  const ny = ((x1 - x0) / d) * 1.4;
  for (const s of [-1, 1]) trazo(p, [[x0 + s * nx, y0 + s * ny], [x1 + s * nx, y1 + s * ny]], 'rgba(235,235,228,0.55)', 0.22, [3, 3]);
  const bx = x0 - ((x1 - x0) / d) * 4;
  const by = y0 - ((y1 - y0) / d) * 4;
  trazo(p, [[bx - nx * 4, by - ny * 4], [bx + nx * 4, by + ny * 4]], 'rgba(60,64,68,0.9)', 2.4);
};
/** Pista en ángulo: eje discontinuo, bordes y umbral, desde (x0, y0) con el ángulo a babor (rad) y largo dado. */
const pistaAngulada = (p: Pintor, x0: number, y0: number, angulo: number, largo: number, ancho: number, color = 'rgba(240,240,232,0.85)') => {
  const dx = -Math.sin(angulo);
  const dy = Math.cos(angulo);
  const nx = dy;
  const ny = -dx;
  const x1 = x0 + dx * largo;
  const y1 = y0 + dy * largo;
  trazo(p, [[x0, y0], [x1, y1]], color, 0.5, [6, 4]);
  for (const s of [-1, 1]) trazo(p, [[x0 + s * nx * ancho / 2, y0 + s * ny * ancho / 2], [x1 + s * nx * ancho / 2, y1 + s * ny * ancho / 2]], color, 0.6);
  trazo(p, [[x0 - nx * ancho / 2 + dx * 8, y0 - ny * ancho / 2 + dy * 8], [x0 + nx * ancho / 2 + dx * 8, y0 + ny * ancho / 2 + dy * 8]], color, 1);
  // Cables de frenado: cuatro rayas transversales a un tercio de la pista.
  for (let k = 0; k < 4; k++) {
    const t = 30 + k * 12;
    trazo(p, [[x0 - nx * ancho * 0.45 + dx * t, y0 - ny * ancho * 0.45 + dy * t], [x0 + nx * ancho * 0.45 + dx * t, y0 + ny * ancho * 0.45 + dy * t]],
      'rgba(30,32,34,0.7)', 0.25);
  }
};
/** Toma de helicóptero (círculo con su número). */
const tomaHeli = (p: Pintor, x: number, y: number, r: number, n?: string, color = 'rgba(240,240,232,0.85)') => {
  p.c.strokeStyle = color;
  p.c.lineWidth = 0.5 * p.m;
  p.c.beginPath();
  p.c.arc(p.X(x), p.Y(y), r * p.m, 0, Math.PI * 2);
  p.c.stroke();
  if (n) rotular(p, n, x, y, r * 0.9, color);
};

type Vuelo = {altura: number; contorno: [number, number][]; uv: (x: number, y: number) => [number, number]; mCubierta: THREE.Material};
/**
 * Cubierta de vuelo: losa extruida del contorno real (aprox.), con el antideslizante, el borde y las marcas pintadas
 * en un lienzo en metros; faldones que bajan del borde al casco (los voladizos y patrocinadores bajo la cubierta).
 */
const cubiertaVuelo = (g: THREE.Object3D, k: Kit, c: Casco, clave: string, contorno: [number, number][], z: number, grosor: number,
  marcas: (p: Pintor) => void): Vuelo => {
  const xs = contorno.map((p) => p[0]);
  const ys = contorno.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const W = x1 - x0;
  const L = y1 - y0;
  const m = 2048 / L;
  const tex = lienzo(`vuelo|${clave}|${k.e.vuelo}`, Math.ceil(W * m), 2048, (cx) => {
    const p: Pintor = {c: cx, X: (x) => (x - x0) * m, Y: (y) => (y1 - y) * m, m};
    cx.fillStyle = k.e.vuelo;
    cx.fillRect(0, 0, W * m, 2048);
    const r = azar(clave.length * 17 + 3);
    for (let i = 0; i < 70; i++) {
      cx.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.035)';
      cx.fillRect(r() * W * m, r() * 2048, (5 + r() * 14) * m, (5 + r() * 22) * m);
    }
    for (let i = 0; i < 9000; i++) {
      cx.fillStyle = r() < 0.55 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.05)';
      cx.fillRect(r() * W * m, r() * 2048, 1 + r() * 2, 1 + r() * 2);
    }
    // Manchas de neumático y de escape en la zona de toma (popa).
    for (let i = 0; i < 40; i++) {
      cx.fillStyle = 'rgba(15,15,15,0.06)';
      cx.fillRect(p.X(-W * 0.2 + r() * W * 0.25), p.Y(y0 + 20 + r() * L * 0.3), (0.6 + r()) * m, (8 + r() * 25) * m);
    }
    // Línea de seguridad blanca a 1 m del borde.
    trazo(p, [...contorno.map(([x, y]) => [x - Math.sign(x) * 1.2, y - Math.sign(y) * 1.2] as [number, number]), [contorno[0][0], contorno[0][1] - 1.2]],
      'rgba(235,235,228,0.55)', 0.35, [4, 2]);
    marcas(p);
  });
  const mCubierta = mat(`vuelo|${clave}`, () => new THREE.MeshStandardMaterial({map: tex, roughness: 0.86, metalness: 0.05, vertexColors: true}));
  const uv = (x: number, y: number): [number, number] => [(x - x0) / W, (y - y0) / L];
  const geo = memo(`vuelo|${clave}`, () => {
    const e = new THREE.ExtrudeGeometry(new THREE.Shape(contorno.map(([x, y]) => new THREE.Vector2(x, y))), {depth: grosor, bevelEnabled: false});
    const pos = e.attributes.position as THREE.BufferAttribute;
    const u = e.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < u.count; i++) u.setXY(i, ...uv(pos.getX(i), pos.getY(i)));
    return e;
  });
  poner(g, geo, [mCubierta, k.sup2], 0, 0, z - grosor);
  // Faldón: del borde de la cubierta (abajo) al costado del casco, a la altura de su cubierta.
  const fal = memo(`faldon|${clave}`, () => {
    const pos: number[] = [];
    const zA = z - grosor;
    const base = contorno.map(([x, y]) => {
      const h = Math.max(0, c.media(y) - 0.4);
      return [THREE.MathUtils.clamp(x, -h, h), y, Math.min(c.altura(y), zA - 0.2)];
    });
    for (let i = 0; i < contorno.length; i++) {
      const j = (i + 1) % contorno.length;
      const a = [contorno[i][0], contorno[i][1], zA];
      const b = [contorno[j][0], contorno[j][1], zA];
      pos.push(...a, ...base[j], ...b, ...a, ...base[i], ...base[j]);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.computeVertexNormals();
    return out;
  });
  poner(g, fal, mat(`faldon|${k.e.casco}`, () => {
    const s = (k.sup2 as THREE.MeshStandardMaterial).clone();
    s.side = THREE.DoubleSide;
    return s;
  }));
  return {altura: z, contorno, uv, mCubierta};
};

/** Rampa de salto (ski-jump) entre y0 e y1: sube en arco hasta `alto`, con los costados y el frente. */
const rampa = (g: THREE.Object3D, v: Vuelo, lado: THREE.Material, xa: (y: number) => number, xb: (y: number) => number, y0: number, y1: number,
  alto: number, clave: string, bajo = 0) => {
  // `bajo`: cuánto bajan el frente y los costados por debajo de la cubierta (la proa abierta de Kuznetsov o Queen Elizabeth es un
  // mamparo macizo bajo el labio de la rampa, no una lámina suelta).
  const geo = memo(`rampa|${clave}`, () => {
    const N = 16;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const h = (t: number) => alto * (1 - Math.cos((t * Math.PI) / 2)) / (1 - Math.cos(Math.PI / 2));
    for (let i = 0; i <= N; i++) {
      const y = y0 + ((y1 - y0) * i) / N;
      const z = v.altura + h(i / N);
      for (const x of [xa(y), xb(y)]) {
        pos.push(x, y, z);
        uv.push(...v.uv(x, y));
      }
    }
    for (let i = 0; i < N; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
    const nTop = idx.length;
    // Costados y frente (vértices propios: arista viva).
    const lados = (x: (y: number) => number, s: number) => {
      const b = pos.length / 3;
      for (let i = 0; i <= N; i++) {
        const y = y0 + ((y1 - y0) * i) / N;
        pos.push(x(y), y, v.altura - 0.05 - bajo, x(y), y, v.altura + h(i / N));
        uv.push(0, 0, 0, 0);
      }
      for (let i = 0; i < N; i++) {
        const a = b + i * 2;
        if (s > 0) idx.push(a, a + 2, a + 3, a, a + 3, a + 1);
        else idx.push(a, a + 3, a + 2, a, a + 1, a + 3);
      }
    };
    lados(xb, 1);
    lados(xa, -1);
    const b = pos.length / 3;
    const zf = v.altura - 0.05 - bajo;
    pos.push(xa(y1), y1, zf, xb(y1), y1, zf, xb(y1), y1, v.altura + alto, xa(y1), y1, v.altura + alto);
    uv.push(0, 0, 0, 0, 0, 0, 0, 0);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    out.setIndex(idx);
    out.addGroup(0, nTop, 0);
    out.addGroup(nTop, idx.length - nTop, 1);
    out.computeVertexNormals();
    return out;
  });
  const ladoD = mat(`rampaLado|${(lado as THREE.MeshStandardMaterial).color.getHexString()}`, () => {
    const s = (lado as THREE.MeshStandardMaterial).clone();
    s.side = THREE.DoubleSide;
    return s;
  });
  poner(g, geo, [v.mCubierta, ladoD]);
};

type TipoAvion = 'flanker' | 'mig29' | 'rafale' | 'f35' | 'helo' | 'tb3' | 'hornet' | 'harrier';
/**
 * Avión o helicóptero embarcado, a escala de cubierta (siluetas simplificadas: fuselaje de revolución, alas y
 * derivas de perfil, cabina). Su-33/J-15 ('flanker'), MiG-29K, Rafale M, F-35B/J-35, helicóptero con las palas
 * plegadas y Bayraktar TB3.
 */
const avion = (g: THREE.Object3D, tipo: TipoAvion, x: number, y: number, z: number, giro: number, color?: string) => {
  const a = new THREE.Group();
  a.position.set(x, y, z);
  a.rotation.z = giro;
  g.add(a);
  const m = std(color ?? (tipo === 'f35' ? '#62686D' : tipo === 'tb3' ? '#C8CCCC' : '#929BA1'), 0.5, 0.25);
  const cab = std('#1A2630', 0.08, 0.85);
  const fus = (L: number, r: number, zc: number, sx: number) => {
    const o = revolucion(a, m, [[-L / 2, r * 0.6], [-L / 2 + L * 0.06, r], [L * 0.16, r], [L * 0.34, r * 0.62], [L * 0.47, r * 0.18], [L / 2, 0.0001]], 10, 0, 0, zc);
    o.scale.set(sx, 1, 0.75);
  };
  const deriva = (pts: [number, number][], xx: number, cant: number) => {
    const o = perfil(a, m, pts, 0.2, xx, 0, 0, 0.05);
    o.rotation.y = cant;
  };
  if (tipo === 'flanker' || tipo === 'mig29') {
    const s = tipo === 'mig29' ? 0.79 : 1;
    a.scale.setScalar(s);
    fus(21.9, 1.0, 1.9, 1.5);
    planta(a, m, simetrica([[0, 6], [1.6, 2.5], [7.3, -4.2], [7.3, -5.2], [2, -5.4], [0, -5.4]]), 0.22, 1.7);
    planta(a, m, simetrica([[0, -6.4], [2, -6.6], [4.4, -9.2], [4.4, -10], [2, -10], [0, -9.6]]), 0.16, 1.6);
    if (tipo === 'flanker') planta(a, m, simetrica([[0, 6.6], [2.4, 4.8], [2.4, 4.2], [0, 4.6]]), 0.12, 2.0);
    for (const sx of [-1, 1]) deriva([[-5.6, 2.2], [-9.4, 2.2], [-10.4, 5.6], [-9.2, 5.6]], sx * 1.9, sx * 0.08);
    esfera(a, cab, 0.6, 0, 6.8, 2.55, 0.85, 2.3, 0.75, 10);
  } else if (tipo === 'rafale') {
    fus(15.3, 0.85, 1.6, 1.3);
    planta(a, m, simetrica([[0, 3.5], [1, 2], [5.45, -5.5], [5.45, -6.3], [0, -6.3]]), 0.18, 1.35);
    planta(a, m, simetrica([[0, 4.9], [2.3, 3.7], [2.3, 3.2], [0, 3.4]]), 0.1, 1.85);
    deriva([[-3.5, 2.1], [-7.3, 2.1], [-7.6, 5.2], [-6.4, 5.2]], 0, 0);
    esfera(a, cab, 0.5, 0, 4.4, 2.25, 0.85, 2.4, 0.75, 10);
  } else if (tipo === 'f35') {
    fus(15.6, 1.15, 1.6, 1.55);
    planta(a, m, simetrica([[0, 2.6], [1.3, 1.3], [5.35, -3.2], [5.35, -4.4], [1.4, -4.4], [0, -4.4]]), 0.2, 1.45);
    planta(a, m, simetrica([[0, -5], [1.4, -5.1], [3.4, -6.8], [3.4, -7.6], [1.4, -7.6], [0, -7.6]]), 0.14, 1.45);
    for (const sx of [-1, 1]) deriva([[-3.8, 2.1], [-6.6, 2.1], [-7.3, 4.5], [-6.2, 4.5]], sx * 1.3, sx * 0.42);
    esfera(a, cab, 0.55, 0, 4.0, 2.4, 0.85, 2.3, 0.75, 10);
  } else if (tipo === 'hornet') {
    // F/A-18E/F: 18,3 m de largo, 13,6 m de envergadura (alas plegadas en cubierta: 9,9 m), dos derivas canteadas.
    fus(18.3, 0.95, 1.7, 1.45);
    planta(a, m, simetrica([[0, 5.6], [1.2, 3.2], [2.4, 0.4], [4.95, -2.2], [4.95, -3.4], [1.6, -3.6], [0, -3.6]]), 0.2, 1.5);
    planta(a, m, simetrica([[0, -5.4], [1.6, -5.4], [3.4, -7.6], [3.4, -8.4], [1.4, -8.6], [0, -8.6]]), 0.14, 1.45);
    for (const sx of [-1, 1]) deriva([[-4.6, 2.0], [-7.6, 2.0], [-8.4, 5.0], [-7.0, 5.0]], sx * 1.2, sx * 0.35);
    esfera(a, cab, 0.55, 0, 5.6, 2.4, 0.85, 2.3, 0.75, 10);
  } else if (tipo === 'harrier') {
    // AV-8B: 14,1 m de largo, 9,25 m de envergadura, ala alta en flecha y tomas de aire laterales grandes.
    fus(14.1, 0.9, 1.6, 1.3);
    planta(a, m, simetrica([[0, 1.2], [1.4, 0.6], [4.6, -2.0], [4.6, -2.6], [1.4, -2.2], [0, -2.2]]), 0.16, 2.35);
    planta(a, m, simetrica([[0, -4.8], [0.6, -4.9], [2.2, -6.2], [2.2, -6.7], [0.5, -6.6], [0, -6.6]]), 0.12, 1.7);
    deriva([[-4.4, 2.0], [-6.4, 2.0], [-6.9, 4.0], [-6.0, 4.0]], 0, 0);
    for (const sx of [-1, 1]) esfera(a, m, 0.55, sx * 1.0, 1.6, 1.7, 1, 2.2, 1, 8);
    esfera(a, cab, 0.5, 0, 3.8, 2.3, 0.85, 2.2, 0.75, 10);
  } else if (tipo === 'helo') {
    const o = revolucion(a, m, [[-4.5, 0.6], [-3.5, 1.3], [2.5, 1.4], [4.2, 1.0], [5, 0.0001]], 10, 0, 0, 1.9);
    o.scale.set(1, 1, 1.05);
    revolucion(a, m, [[-11, 0.25], [-4, 0.55]], 8, 0, 0, 2.3);
    deriva([[-9.6, 2.2], [-11.2, 2.2], [-11.6, 4.8], [-10.6, 4.8]], 0, 0);
    cilindro(a, std('#3A3E42', 0.5, 0.4), 0.35, 0.3, 0.7, 0, 0.2, 3.3, 8);
    for (const s of [-1, 1]) for (const d of [0.3, 0.9]) caja(a, std('#2F3337', 0.6, 0.2), 0.45, 8.5, 0.1, s * d, -3.6, 3.9 + d * 0.15);
    caja(a, cab, 2.2, 0.2, 0.8, 0, 4.2, 2.1);
  } else {
    fus(8.35, 0.48, 1.25, 1.05);
    planta(a, m, simetrica([[0, 0.7], [7, 0.3], [7, -0.5], [0, -0.8]]), 0.14, 1.45);
    for (const sx of [-1, 1]) deriva([[-3.2, 1.25], [-4.2, 1.25], [-4.4, 2.3], [-3.8, 2.3]], sx * 0.5, sx * 0.7);
    cilindro(a, std('#2F3337', 0.6, 0.2), 0.12, 0.12, 0.05, 0, -4.2, 1.25, 6);
  }
  return a;
};

/** Patrocinador con CIWS en el borde de la cubierta, algo por debajo de ella. */
const patrocinador = (g: THREE.Object3D, k: Kit, x: number, y: number, z: number, tipo: Parameters<typeof ciws>[5], rumbo = 0) => {
  bloque(g, k.sup2, 6, 7, 1.4, x, y, z - 1.4, 0.2);
  ciws(g, k.sup, x, y, z, tipo, rumbo);
};

/**
 * Portaaviones Fujian (Type 003, CHN): 316 m × 76 m de cubierta (cifras públicas aproximadas). Tres catapultas
 * electromagnéticas (dos a proa y una en la pista en ángulo), isla pequeña a estribor con las cuatro caras del radar
 * Type 346B, dos ascensores de borde, J-15 y J-35 en cubierta. Alturas de la isla estimadas.
 */


/** Losetas anecoicas: rejilla fina con alguna loseta más clara o desprendida (multiplica el negro). */
const texLosetas = () => lienzo('losetas', 128, 128, (c, w, h) => {
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  const r = azar(5);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const v = r();
    if (v < 0.14) {
      c.fillStyle = v < 0.03 ? 'rgba(0,0,0,0.35)' : `rgba(255,255,255,${0.3 + r() * 0.3})`;
      c.fillRect(j * 16, i * 16, 16, 16);
    }
  }
  c.fillStyle = 'rgba(0,0,0,0.28)';
  for (let k = 0; k < 8; k++) {
    c.fillRect(0, k * 16, w, 1);
    c.fillRect(k * 16 + (k % 2) * 8, 0, 1, h);
  }
}, true);
const anecoico = (color: string, rep: [number, number]) => mat(`anec|${color}|${rep}`, () => {
  const t = texLosetas().clone();
  t.repeat.set(rep[0], rep[1]);
  t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({color, map: t, roughness: 0.48, metalness: 0.25, vertexColors: true});
});
/** Tapas de los tubos de misiles balísticos: pares de discos con su junta (lienzo filas × columnas). */
const texTubos = (filas: number, cols: number) => lienzo(`tubos${filas}x${cols}`, cols * 48, filas * 48, (c, w, h) => {
  c.fillStyle = '#2C3033';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < filas; i++) for (let j = 0; j < cols; j++) {
    c.fillStyle = '#3B4044';
    c.beginPath();
    c.arc(j * 48 + 24, i * 48 + 24, 20, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(10,12,14,0.9)';
    c.lineWidth = 2.5;
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.08)';
    c.fillRect(j * 48 + 22, i * 48 + 8, 4, 32);
  }
});

/** Perfil de casco de submarino [y, r]: proa elíptica, cuerpo cilíndrico y cola cónica que acaba en `punta`·R. */
const perfilSub = (L: number, R: number, proa: number, popa: number, punta = 0.06): [number, number][] => {
  const pts: [number, number][] = [];
  const yb = L / 2 - proa * L;
  const yp = -L / 2 + popa * L;
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    pts.push([-L / 2 + u * popa * L, R * (punta + (1 - punta) * Math.pow(1 - Math.pow(1 - u, 2.2), 0.9))]);
  }
  pts.push([(yp + yb) / 2, R]);
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    pts.push([yb + u * proa * L, R * Math.sqrt(Math.max(0, 1 - u * u))]);
  }
  return pts.map(([y, r]) => [Math.round(y * 100) / 100, Math.round(r * 1000) / 1000] as [number, number]);
};

/** Vela (torreta): planta de perfil hidrodinámico (NACA 00xx) con el canto superior redondeado. */
const vela = (g: THREE.Object3D, m: THREE.Material, yProa: number, largo: number, ancho: number, z: number, alto: number) => {
  const mitad: [number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const t = Math.pow(i / 14, 1.6);
    const yt = 10 * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t * t * t - 0.1015 * t * t * t * t);
    mitad.push([Math.max(0.05, (ancho / 2) * yt / 0.5 * 0.5), yProa - t * largo]);
  }
  mitad[0] = [0, yProa];
  return planta(g, m, simetrica(mitad.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100] as [number, number])), alto, z,
    Math.min(0.45, ancho * 0.12));
};

/** Timón o plano: perfil fino de cantos redondeados (planta en x, y), con su grosor. El pie del timón vertical se apoya en el radio real de la cola. */
const plano = (g: THREE.Object3D, m: THREE.Material, mitad: [number, number][], grosor: number, z: number) =>
  planta(g, m, simetrica(mitad), grosor, z - grosor / 2, grosor * 0.3);
/** Aleta vertical (perfil en y, z), centrada en x. */
const aleta = (g: THREE.Object3D, m: THREE.Material, pts: [number, number][], grosor: number, x = 0) => perfil(g, m, pts, grosor, x, 0, 0, grosor * 0.3);

/** Hélice de palas a la vista (cono del núcleo y n palas de bronce oscuro). */
const helice = (g: THREE.Object3D, y: number, z: number, r: number, palas: number) => {
  const m = std('#4A4234', 0.4, 0.7);
  revolucion(g, m, [[y - r * 0.5, 0.0001], [y - r * 0.2, r * 0.22], [y + r * 0.3, r * 0.25]], 10, 0, 0, z);
  for (let i = 0; i < palas; i++) {
    const a = (i / palas) * Math.PI * 2;
    const p = poner(g, memo(`pala${r}`, () => new THREE.BoxGeometry(r * 0.38, r * 0.12, r * 0.95).translate(0, 0, r * 0.55)), m, 0, y, z);
    p.rotation.set(0, a, 0);
    p.rotateZ(0.5);
  }
};

/** Tobera de propulsión a chorro (pump-jet): anillo grueso de revolución en la cola. */
const tobera = (g: THREE.Object3D, m: THREE.Material, y: number, z: number, r: number, largo: number) =>
  poner(g, geoRevolucion([[y, r * 0.8], [y, r * 0.95], [y + largo * 0.45, r * 1.04], [y + largo, r * 0.98], [y + largo, r * 0.86], [y, r * 0.8]], 24),
    m, 0, 0, z);

/** Bandera y luz de tope en el mástil de la vela (en superficie). */
const topeVela = (g: THREE.Object3D, pais: string, y: number, z: number, tam: number) => {
  ensena(g, pais, 0, y, z, tam);
  fina(esfera(g, luz(BLANCO_NAV), tam * 0.08, 0, y + 0.4, z + tam * 1.5, 1, 1, 1, 6));
};

/** Mástiles izables (periscopio, radar, comunicaciones) que asoman de la vela. */
const mastilesVela = (g: THREE.Object3D, y: number, z: number, n: number, k = 1) => {
  const m = std('#3A3E42', 0.4, 0.45);
  for (let i = 0; i < n; i++) fina(cilindro(g, m, (0.22 - i * 0.02) * k, (0.18 - i * 0.02) * k, (1.6 + (i % 2) * 1.2) * k, 0, y - i * 1.5 * k, z, 8));
};

/** Cubierta de paseo (casing) del lomo: franja antideslizante algo más clara con escotillas. */
const lomo = (g: THREE.Object3D, y0: number, y1: number, z: number, ancho: number) => {
  // La textura de cubierta es clara: se tiñe al gris oscuro del casco para que el paseo se lea apenas más claro.
  calco(g, texCubierta(), ancho, y1 - y0, 0, (y0 + y1) / 2, z, 0, '#4E5357');
};

/**
 * Cada pieza estrena sus materiales y, al final, se funden sus mallas por material. Sin país, o con el del fabricante
 * cuando el fabricante no la usa (el catálogo pasa el origen por defecto: la Al Riyadh es francesa de astillero pero solo
 * la usa Arabia Saudí), sale con la pintura de su primer usuario.
 */
const nueva = (clave: string, origen: string, usuarios: string[], f: (pais: string) => THREE.Group) => (pais?: string) => {
  let p = (pais ?? usuarios[0] ?? origen).toUpperCase();
  if (p === origen && !usuarios.includes(origen) && usuarios.length) p = usuarios[0];
  mats = new Map();
  const g = f(p);
  compactar(g, `${clave}|${p}`);
  return g;
};

const numero = (tabla: Record<string, string>, pais: string, defecto: string) => tabla[pais] ?? defecto;

// ── Equipos que añade esta tanda ──────────────────────────────────────────────────

const matAESA = () => mat('aesa', () => new THREE.MeshStandardMaterial({map: texAESA(), roughness: 0.38, metalness: 0.45}));

/**
 * Antena de radar giratoria (SMART-S Mk2, LW-08, SR2410C, TRS-3D/4D, Lanza, DRBV-15C…): pedestal, cuerpo y la cara
 * radiante a proa y a popa (las de doble cara lo son de verdad; en las demás la trasera se ve como el armazón).
 */
const radarGiratorio = (g: THREE.Object3D, k: Kit, x: number, y: number, z: number, ancho: number, alto: number, giro = 0.5,
  fondo = Math.max(0.4, alto * 0.22)) => {
  cilindro(g, k.sup, Math.min(0.8, ancho * 0.14), Math.min(0.7, ancho * 0.12), 1.1, x, y, z, 10);
  cilindro(g, k.metal, 0.4, 0.4, 0.5, x, y, z + 1.1, 8);
  const a = new THREE.Group();
  a.position.set(x, y, z + 1.6 + alto / 2);
  a.rotation.z = giro;
  g.add(a);
  bloque(a, k.oscuro, ancho, fondo, alto, 0, 0, -alto / 2, Math.min(0.12, fondo * 0.25));
  for (const s of [-1, 1]) panel(a, matAESA(), ancho * 0.93, alto * 0.86, 0.04, V(0, (s * fondo) / 2, 0), V(0, s, 0));
  return a;
};

/** Mástil de celosía de cuatro patas que se estrecha (y se inclina a popa `rake` m), con anillos y cruces. */
const celosia = (g: THREE.Object3D, m: THREE.Material, x: number, y: number, z: number, alto: number, base: number, cima: number,
  pisos = 3, rake = 0) => {
  const esq: [number, number][] = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  const en = (t: number, sx: number, sy: number) => {
    const w = (base + (cima - base) * t) / 2;
    return V(x + sx * w, y - rake * t + sy * w, z + alto * t);
  };
  for (const [sx, sy] of esq) barra(g, m, en(0, sx, sy), en(1, sx, sy), 0.13);
  for (let i = 1; i <= pisos + 1; i++) {
    const t = i / (pisos + 1);
    const t0 = (i - 1) / (pisos + 1);
    for (let j = 0; j < 4; j++) {
      const [ax, ay] = esq[j];
      const [bx, by] = esq[(j + 1) % 4];
      barra(g, m, en(t, ax, ay), en(t, bx, by), 0.07, 4);
      barra(g, m, en(t0, ax, ay), en(t, bx, by), 0.06, 4);
    }
  }
  bloque(g, m, cima + 0.8, cima + 0.8, 0.3, x, y - rake, z + alto, 0.08);
  return {x, y: y - rake, z: z + alto + 0.3};
};

/** Lanzacohetes antisubmarino RBU-6000: doce tubos en herradura sobre su montaje. */
const rbu = (g: THREE.Object3D, k: Kit, x: number, y: number, z: number) => {
  const t = new THREE.Group();
  t.position.set(x, y, z);
  g.add(t);
  cilindro(t, k.sup, 0.9, 0.85, 0.7, 0, 0, 0, 10);
  bloque(t, k.sup, 1.4, 1.2, 0.9, 0, 0, 0.7, 0.12);
  for (let i = 0; i < 12; i++) {
    const a = Math.PI * (0.15 + (0.7 * i) / 11);
    const o = revolucion(t, k.metal, [[-0.9, 0.0001], [-0.89, 0.12], [0.9, 0.12], [0.91, 0.0001]], 6, Math.cos(a) * 0.55, 0.2, 1.4 + Math.sin(a) * 0.5);
    o.rotation.x = 0.35;
  }
};

/** Cara de un radar AN/SPY-6 (EASR o AMDR): losa cuadrada con su rejilla de módulos y el marco claro. */
const spy6 = (g: THREE.Object3D, lado: number, p: THREE.Vector3, n: THREE.Vector3) => {
  panel(g, std('#AEB5BA', 0.55, 0.2), lado + 0.5, lado + 0.5, 0.3, p, n, 0.1);
  panel(g, mat('spy6', () => new THREE.MeshStandardMaterial({color: '#C8CED2', map: texAESA(), roughness: 0.42, metalness: 0.3})), lado, lado, 0.42,
    p, n, 0.06);
};

/** Puente: dos niveles de losa (el de debajo ya puesto), cristalera a proa y en las amuras, alerones y luces. */
const puente = (g: THREE.Object3D, k: Kit, pts: [number, number][], alto: number, z: number, alerones: number, yAlerones: number) => {
  losa(g, k.sup, pts, alto, z, 0.9);
  const n = pts.length;
  // Contorno de seis puntos: cara de proa = la última (n-1 → 0), amuras = 0 y n-2.
  for (const [i, frac, m] of [[n - 1, 0.86, 4], [0, 0.85, 2], [n - 2, 0.85, 2]] as const) {
    const c = caraLosa(pts, i, alto, 0.9, 0.62);
    cristalera(g, c.ancho * frac, Math.min(1.3, alto * 0.38), c.p.add(V(0, 0, z)), c.n, m);
  }
  for (const s of [-1, 1]) caja(g, k.sup, 2.2, 2.6, 0.28, s * alerones, yAlerones, z + alto - 0.5);
  lucesCostado(g, alerones + 1, yAlerones, z + alto);
};

// ── Superestructuras de planos inclinados ─────────────────────────────────────────

type Planta = [number, number][];
/** Rectángulo de planta con las cuatro esquinas achaflanadas (c m), centrado en (cx, cy). Caras: 0 amura de estribor,
 * 1 costado de estribor, 2 aleta de estribor, 3 popa, 4 aleta de babor, 5 costado de babor, 6 amura de babor, 7 proa. */
const chaflan = (w: number, l: number, c: number, cy = 0, cx = 0): Planta => {
  const a = w / 2;
  const b = l / 2;
  return [[cx + a - c, cy + b], [cx + a, cy + b - c], [cx + a, cy - b + c], [cx + a - c, cy - b], [cx - a + c, cy - b], [cx - a, cy - b + c],
    [cx - a, cy + b - c], [cx - a + c, cy + b]];
};
/**
 * Prisma entre dos plantas del mismo número de vértices: la base en z y el techo en z + alto. Caras planas (aristas
 * vivas), cada una inclinada lo que pida el techo: superestructuras de sigilo, chimeneas con caída, hangares.
 */
const geoPrisma = (base: Planta, techo: Planta, alto: number) => memo(`pr${JSON.stringify(base)}|${JSON.stringify(techo)}|${alto}`, () => {
  const cx = base.reduce((a, p) => a + p[0], 0) / base.length;
  const cy = base.reduce((a, p) => a + p[1], 0) / base.length;
  const pos: number[] = [];
  const tri = (p: number[], q: number[], r: number[], fuera: [number, number, number]) => {
    const n = new THREE.Vector3().crossVectors(new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), new THREE.Vector3(r[0] - p[0], r[1] - p[1], r[2] - p[2]));
    if (n.dot(new THREE.Vector3(...fuera)) < 0) pos.push(...p, ...r, ...q);
    else pos.push(...p, ...q, ...r);
  };
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(techo.map(([x, y]) => new THREE.Vector2(x, y)), [])) {
    tri([...techo[a], alto], [...techo[b], alto], [...techo[c], alto], [0, 0, 1]);
  }
  for (let i = 0; i < base.length; i++) {
    const j = (i + 1) % base.length;
    const fuera: [number, number, number] = [(base[i][0] + base[j][0]) / 2 - cx, (base[i][1] + base[j][1]) / 2 - cy, 0];
    tri([...base[i], 0], [...base[j], 0], [...techo[j], alto], fuera);
    tri([...base[i], 0], [...techo[j], alto], [...techo[i], alto], fuera);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
});
const prisma = (g: THREE.Object3D, m: THREE.Material, base: Planta, techo: Planta, alto: number, z: number) => poner(g, geoPrisma(base, techo, alto), m, 0, 0, z);
/** Centro (a la altura fraccional fz, ya en z) y normal exterior de la cara i de un prisma; ancho de la cara a esa altura. */
const caraPrisma = (base: Planta, techo: Planta, i: number, alto: number, z: number, fz = 0.5) => {
  const cx = base.reduce((a, p) => a + p[0], 0) / base.length;
  const cy = base.reduce((a, p) => a + p[1], 0) / base.length;
  const j = (i + 1) % base.length;
  const b0 = V(base[i][0], base[i][1], z);
  const b1 = V(base[j][0], base[j][1], z);
  const t0 = V(techo[i][0], techo[i][1], z + alto);
  const t1 = V(techo[j][0], techo[j][1], z + alto);
  const p = b0.clone().add(b1).multiplyScalar(0.5 * (1 - fz)).add(t0.clone().add(t1).multiplyScalar(0.5 * fz));
  const n = new THREE.Vector3().crossVectors(b1.clone().sub(b0), t0.clone().sub(b0)).normalize();
  if (n.x * ((b0.x + b1.x) / 2 - cx) + n.y * ((b0.y + b1.y) / 2 - cy) < 0) n.negate();
  const ancho = b0.distanceTo(b1) * (1 - fz) + t0.distanceTo(t1) * fz;
  return {p, n, ancho};
};
/**
 * Caseta de planos inclinados: planta w × l achaflanada, costados que se retiran `lado` m al subir, la cara de proa
 * `proa` m y la de popa `popa` m. Sustituye a las cajas rectas en cubiertas 01, casetas, hangares y bloques.
 */
const caseta = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number,
  lado = h * 0.12, proa = h * 0.22, popa = h * 0.08, c = Math.min(w, l) * 0.14) => {
  const base = chaflan(w, l, c, y, x);
  const techo = chaflan(w - 2 * lado, l - proa - popa, c * 0.85, y + (popa - proa) / 2, x);
  prisma(g, m, base, techo, h, z);
  return {base, techo};
};

/**
 * Chimenea inclinada a popa: planta achaflanada que se estrecha y cae `caida` m hacia popa, rejillas de aspiración en
 * los costados, banda de hollín y tapa que vuela un poco sobre el tronco, con una boca (o dos, `doble`) y los tubos.
 */
const chimenea = (g: THREE.Object3D, k: Kit, w: number, l: number, h: number, x: number, y: number, z: number, doble = false, caida = h * 0.2) => {
  const base = chaflan(w, l, w * 0.2, y, x);
  const wt = w * 0.8;
  const lt = l * 0.74;
  const yt = y - caida;
  const techo = chaflan(wt, lt, wt * 0.2, yt, x);
  prisma(g, k.sup, base, techo, h, z);
  for (const i of [1, 5]) {
    const {p, n, ancho} = caraPrisma(base, techo, i, h, z, 0.42);
    panel(g, std('#3A3F44', 0.8, 0.2), ancho * 0.6, h * 0.3, 0.08, p, n);
  }
  // Banda de hollín y tapa.
  const t2 = chaflan(wt * 0.98, lt * 0.98, wt * 0.2, yt, x);
  prisma(g, mat('hollinChimenea', () => new THREE.MeshStandardMaterial({color: '#3B3E40', roughness: 0.9, metalness: 0.1, vertexColors: true})),
    chaflan(wt * 1.01, lt * 1.01, wt * 0.2, yt, x), t2, 0.9, z + h - 0.9);
  prisma(g, k.sup, chaflan(wt * 1.12, lt * 1.1, wt * 0.22, yt, x), chaflan(wt * 1.1, lt * 1.08, wt * 0.22, yt, x), 0.35, z + h);
  const zt = z + h + 0.35;
  if (doble) {
    for (const s of [-1, 1]) {
      bocaHumo(g, wt * 0.36, lt * 0.62, x + s * wt * 0.22, yt, zt);
      cilindro(g, k.negro, wt * 0.08, wt * 0.08, 1.0, x + s * wt * 0.22, yt - lt * 0.2, zt, 10);
    }
  } else {
    bocaHumo(g, wt * 0.66, lt * 0.62, x, yt, zt);
    for (const dx of [-0.25, 0, 0.25]) cilindro(g, k.negro, wt * 0.07, wt * 0.07, 1.1, x + dx * wt, yt - lt * 0.18, zt, 10);
  }
};

/** Hangar de planos inclinados con su puerta (o dos) mirando a popa, entre y0 (popa) e y1. */
const hangar = (g: THREE.Object3D, k: Kit, c: Casco, ancho: number, y0: number, y1: number, alto: number, puertas = 1) => {
  const zh = c.altura((y0 + y1) / 2);
  caseta(g, k.sup, ancho, y1 - y0, alto, 0, (y0 + y1) / 2, zh, 0.75, 0.6, 0, Math.min(ancho, y1 - y0) * 0.1);
  const wp = puertas === 1 ? ancho * 0.55 : ancho * 0.36;
  for (let i = 0; i < puertas; i++) {
    const x = puertas === 1 ? 0 : (i - 0.5) * ancho * 0.44;
    puerta(g, wp, alto * 0.78, V(x, y0 - 0.05 + 0.12, zh + alto * 0.41), V(0, -1, 0), '#7F878C');
  }
  return zh + alto;
};

/** Pescantes con un bote a cada banda, en y. */
const botes = (g: THREE.Object3D, k: Kit, c: Casco, y: number, z: number, largo = 6.5) => {
  for (const s of [-1, 1]) {
    const x = s * (c.media(y) - 1.1);
    bote(g, largo, x, y, z);
    for (const d of [-0.36, 0.36]) fina(caja(g, k.sup, 0.25, 0.25, z - c.altura(y) + 0.9, s * (c.media(y) - 0.35), y + d * largo, c.altura(y)));
  }
};

/** Popa común: cubierta de vuelo con marca, barandillas, herrajes, bandera y luz de alcance. */
const popa = (g: THREE.Object3D, c: Casco, pais: string, yHangar: number, yProa: number, tam: number, estilo: 'otan' | 'h' = 'otan') => {
  const L = c.eslora;
  helipuerto(g, c, -L / 2 + 1.5, yHangar - 0.5, estilo);
  barandilla(g, c, -L / 2 + 0.8, yHangar - 0.5);
  barandilla(g, c, yHangar + 2, yProa);
  herrajes(g, c, [L / 2 - L * 0.08, yProa - 4, -L / 2 + L * 0.05]);
  ensena(g, pais, 0, -L / 2 + 0.6, c.altura(-L / 2 + 0.6), tam);
  fina(esfera(g, luz(BLANCO_NAV), 0.25, 0, -L / 2 + 0.3, c.altura(-L / 2) + 1.1, 1, 1, 1, 6));
};

// ── Buques de superficie ──────────────────────────────────────────────────────────

/**
 * Destructor Arleigh Burke Flight III (USA, DDG-125 Jack H. Lucas): 155,3 m × 20,1 m (US Navy). Silueta del Burke:
 * manga ancha y castillo largo con el Mk 45 Mod 4 muy adelantado y las 32 celdas Mk 41 justo detrás; una sola
 * superestructura de proa alta y maciza, de paredes inclinadas hacia dentro, con las CUATRO caras del radar en sus
 * esquinas achaflanadas a 45° (dos a proa, dos a popa: en el Flight III, AN/SPY-6(V)1 de ≈4,3 m de lado, más grandes
 * que las octogonales SPY-1D); el puente encima con la cristalera corrida y el mástil trípode inclinado a popa que
 * sale de su techo. Dos chimeneas trapezoidales altas, caídas a popa, con la tapa ancha que oculta los escapes; 64
 * celdas a popa, hangar doble más bajo que el bloque de proa y cubierta de vuelo. Alturas estimadas sobre fotos
 * (±10 %); el mástil del Flight III es más robusto que el del IIA y su geometría exacta es aproximada.
 */
const burke3 = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 155.3;
  const M = 20.1;
  // Casco: proa muy lanzada y abierta, arrufo marcado, manga ancha que llega casi a popa.
  const c = casco(g, {eslora: L, manga: M, francobordo: 7.2, arrufo: 3.6, lanzamiento: 10, proa: 0.44, popa: 0.1, espejo: 0.88,
    llenado: 1.8, redondez: 1.1, ensanche: 0.87, abanico: 0.32, franja: 1.1, espuma: 0.7}, e);
  escoben(g, c, 66, 7, 0.65);
  numeroCasco(g, c, numero, e, 59, 3.6);
  // Castillo: rompeolas en V, cañón adelantado y el VLS de proa justo detrás.
  for (const s of [-1, 1]) caja(g, k.sup2, 0.3, 7, 1.0, s * 2.8, 57.5, c.altura(57.5) - 0.1).rotation.z = s * 0.7;
  canon(g, k.sup, 0, 51.5, c.altura(51.5), 3.4, 5.0, 2.0, 9.2, 0.14);
  vls(g, 0, 42, c.altura(42) + 0.35, 4, 8, 1.45);
  // Superestructura de proa: un bloque macizo de y = 1 a 31, paredes que se recogen al subir y las esquinas
  // achaflanadas a 45° donde van las cuatro caras del radar, casi de pie a techo.
  const z0 = c.altura(16) - 0.3;
  const H = 10.4;
  const fb = chaflan(17.6, 30, 6.0, 16);
  const ft = chaflan(14.2, 26.2, 4.8, 15.9);
  prisma(g, k.sup, fb, ft, H, z0);
  for (const i of [0, 6, 2, 4]) {
    const {p, n} = caraPrisma(fb, ft, i, H, z0, 0.5);
    panel(g, std('#B2B9BE', 0.55, 0.2), 6.2, 7.2, 0.25, p, n, 0.12);
    spy6(g, 5.4, p, n);
  }
  // Puerta y portillos en los costados del bloque.
  for (const s of [-1, 1]) {
    const {p, n} = caraPrisma(fb, ft, s > 0 ? 1 : 5, H, z0, 0.3);
    puerta(g, 1.2, 2.1, p.clone().add(V(0, -4, 0)), n, e.sup);
  }
  // Phalanx de proa en su pedestal, delante del bloque.
  bloque(g, k.sup, 3.6, 3.6, 2.6, 0, 33.6, c.altura(33.6), 0.3);
  ciws(g, k.sup, 0, 33.6, c.altura(33.6) + 2.6, 'phalanx');
  // Puente: casi tan ancho como el techo, cristalera corrida por la proa y las amuras, alerones que vuelan.
  const zb = z0 + H;
  const pb = chaflan(13.4, 15.6, 3.4, 21.0);
  const pt = chaflan(12.6, 14.2, 3.0, 20.4);
  prisma(g, k.sup, pb, pt, 3.4, zb);
  for (const [i, f, m] of [[7, 0.92, 6], [0, 0.9, 3], [6, 0.9, 3], [1, 0.55, 3], [5, 0.55, 3]] as const) {
    const cp = caraPrisma(pb, pt, i, 3.4, zb, 0.62);
    cristalera(g, cp.ancho * f, 1.3, cp.p, cp.n, m);
  }
  bloque(g, k.sup, M - 1.6, 2.4, 0.3, 0, 24, zb + 2.8, 0.08);
  lucesCostado(g, M / 2 - 1.2, 24, zb + 3.3);
  // Techo del puente: directores de tiro y radomos.
  for (const s of [-1, 1]) {
    cilindro(g, k.sup, 0.8, 0.8, 0.9, s * 4.4, 15.4, zb + 3.4, 10);
    cupula(g, k.blanco, 0.95, s * 4.4, 15.4, zb + 4.3, 12);
  }
  // Mástil trípode que sale del techo del puente y se inclina a popa: dos patas a proa, una a popa, plataformas,
  // el SPQ-9B, dos vergas con sus antenas y el mastelero.
  const zm = zb + 3.4;
  const ym = 19;
  const top = V(0, ym - 7.5, zm + 15);
  for (const [ax, ay] of [[-3.0, ym + 1.5], [3.0, ym + 1.5], [0, ym - 4.2]] as const) barra(g, k.sup, V(ax, ay, zm), top, 0.3, 8);
  const en = (t: number) => V(0, ym - 7.5 * t, zm + 15 * t);
  for (const [t, w] of [[0.42, 4.6], [0.72, 3.2]] as const) {
    const q = en(t);
    bloque(g, k.sup, w, w * 0.8, 0.3, 0, q.y - 0.5, q.z, 0.08);
  }
  for (const [t, w] of [[0.62, 9], [0.86, 6.2]] as const) {
    const q = en(t);
    fina(caja(g, k.sup, w, 0.3, 0.3, 0, q.y, q.z));
    for (const s of [-1, 1]) fina(cilindro(g, k.metal, 0.05, 0.04, 1.8, s * (w / 2 - 0.3), q.y, q.z, 4));
  }
  const q = en(0.48);
  const spq = caja(g, k.oscuro, 2.6, 0.45, 1.1, 0, q.y + 1.2, q.z + 0.3);
  spq.rotation.z = 0.4;
  esfera(g, k.blanco, 0.6, 0, top.y, top.z + 0.5, 1, 1, 1, 10);
  mastilFino(g, k.sup, 0, top.y, top.z + 1.1, 5, 2.2);
  // Combés: cubierta 01 baja entre las chimeneas, botes a las bandas.
  caseta(g, k.sup, 13.6, 40, 2.7, 0, -15.5, c.altura(-15.5), 0.3, 0.3, 0.3, 2.4);
  botes(g, k, c, -21, c.altura(-21) + 3.4, 7);
  // Chimeneas: troncos trapezoidales altos, caídos a popa; tapa ancha que vuela y esconde los escapes.
  const chimeneaBurke = (y: number, z: number, h: number) => {
    const base = chaflan(5.8, 9.6, 1.2, y);
    const caida = 2.4;
    const techo = chaflan(4.5, 6.6, 0.9, y - caida);
    prisma(g, k.sup, base, techo, h, z);
    for (const i of [1, 5]) for (let j = 0; j < 4; j++) {
      const cp = caraPrisma(base, techo, i, h, z, 0.18 + j * 0.09);
      panel(g, std('#2E3134', 0.8, 0.15), cp.ancho * 0.55, 0.22, 0.06, cp.p, cp.n);
    }
    const zt = z + h;
    prisma(g, k.sup, chaflan(5.6, 8.0, 1.1, y - caida), chaflan(5.4, 7.8, 1.0, y - caida), 0.55, zt);
    prisma(g, std('#2A2C2E', 0.9, 0.05), chaflan(5.0, 7.2, 0.9, y - caida), chaflan(4.9, 7.1, 0.9, y - caida), 0.62, zt);
  };
  chimeneaBurke(-3, c.altura(-3) + 2.7, 10.5);
  chimeneaBurke(-29, c.altura(-29) + 2.7, 9.4);
  // Popa: 64 celdas, hangar doble más bajo con el Phalanx encima y la cubierta de vuelo.
  vls(g, 0, -43, c.altura(-43) + 0.35, 8, 8, 1.45);
  const zh = hangar(g, k, c, 16.6, -63.5, -50, 5.6, 2);
  ciws(g, k.sup, 0, -52.5, zh, 'phalanx', Math.PI);
  popa(g, c, pais, -63.5, 47, 2.4);
  return normalizar(g, L, {naval: true, manga: M / 2 / L, proa: 0.5, popa: -0.5, metros: [L, M, 48]});
};

/**
 * Destructor Visakhapatnam (proyecto 15B, IND; la clase Kolkata, 15A, es casi igual): 163 m × 17,4 m (Indian Navy).
 * Mástil integrado con las cuatro caras del MF-STAR, cañón de 76 mm, dos RBU-6000 a proa, 32 celdas Barak-8 (16 a
 * proa y 16 a popa) y 16 de BrahMos detrás del cañón, chimenea ancha, mástil de popa con el LW-08 giratorio, cuatro
 * AK-630 y hangar doble. Reparto de las celdas aproximado sobre fotos.
 */
const visakhapatnam = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 163;
  const c = casco(g, {eslora: L, manga: 17.4, francobordo: 7.2, arrufo: 3.2, lanzamiento: 8.5, proa: 0.43, popa: 0.11, espejo: 0.82,
    llenado: 1.85, redondez: 1.15, ensanche: 0.88, franja: 1.1}, e);
  escoben(g, c, 70, 6.6, 0.6);
  numeroCasco(g, c, numero, e, 63, 3.4);
  canon(g, k.sup, 0, 57, c.altura(57), 3.2, 4.4, 2.0, 5.0, 0.1, 'oto');
  for (const s of [-1, 1]) rbu(g, k, s * 3.4, 49, c.altura(49));
  vls(g, 0, 42.5, c.altura(42.5) + 0.35, 2, 8, 1.4);
  vls(g, 0, 35, c.altura(35) + 0.35, 2, 8, 1.75);
  const z0 = c.altura(16);
  const p1: [number, number][] = [[3.8, 29], [8, 25], [8, 2], [-8, 2], [-8, 25], [-3.8, 29]];
  losa(g, k.sup, p1, 8.2, z0, 0.9);
  const zb = z0 + 8.2;
  puente(g, k, [[3.2, 26], [6.2, 23.4], [6.2, 15], [-6.2, 15], [-6.2, 23.4], [-3.2, 26]], 3.2, zb, 7.2, 21);
  for (const s of [-1, 1]) ciws(g, k.sup, s * 5.8, 5.4, zb, 'ak630', s * 0.9);
  // Mástil integrado del MF-STAR: torre octogonal que se estrecha, caras en los chaflanes, anillo y tope.
  const pm: [number, number][] = [[2.6, 14.2], [4.6, 12.2], [4.6, 6], [2.6, 4], [-2.6, 4], [-4.6, 6], [-4.6, 12.2], [-2.6, 14.2]];
  losa(g, k.sup, pm, 11, zb, 0.6);
  for (const i of [1, 3, 5, 7]) {
    const {p, n} = caraLosa(pm, i, 11, 0.6, 0.6);
    aesa(g, 2.7, 3.2, p.add(V(0, 0, zb)), n, 0.25);
  }
  cilindro(g, k.sup, 1.9, 1.7, 2.2, 0, 9.1, zb + 11, 12);
  cilindro(g, std('#C9CDD0', 0.5, 0.15), 1.7, 1.7, 1.0, 0, 9.1, zb + 13.2, 16);
  esfera(g, k.blanco, 0.9, 0, 9.1, zb + 15.1, 1, 1, 1, 12);
  mastilFino(g, k.sup, 0, 9.1, zb + 16, 5.5, 3.6);
  // Cubierta 01, chimenea ancha de dos bocas y mástil de popa con el LW-08.
  caseta(g, k.sup, 15, 30, 3, 0, -10, c.altura(-10));
  chimenea(g, k, 9.4, 11, 7.2, 0, -8, c.altura(-8) + 3, true);
  const za = c.altura(-20.5) + 3;
  caseta(g, k.sup, 6.4, 5.6, 6.5, 0, -20.5, za);
  radarGiratorio(g, k, 0, -20.5, za + 6.5, 7.2, 2.8, 0.6);
  botes(g, k, c, 1.5, c.altura(1.5) + 3.8);
  vls(g, 0, -31, c.altura(-31) + 0.35, 2, 8, 1.4);
  const zh = hangar(g, k, c, 15.6, -59, -38, 6.4, 2);
  for (const s of [-1, 1]) ciws(g, k.sup, s * 5.2, -40.5, zh, 'ak630', s * 2.3);
  cupula(g, k.blanco, 1.1, 0, -44, zh, 12);
  popa(g, c, pais, -59, 52, 2.4);
  return normalizar(g, L, {naval: true, manga: 17.4 / 2 / L, proa: 0.5, popa: -0.5, metros: [L, 17.4, 45]});
};

/**
 * Fragata PNS Tughril (Type 054A/P, PAK, de astillero chino): 134,1 m × 16 m (cifras públicas del Type 054A). Cañón
 * de 76 mm en torre de sigilo, 32 celdas VLS, dos lanzadores cuádruples antibuque cruzados en el combés, chimenea
 * de dos bocas, el radar giratorio SR2410C en el mástil de popa, dos Type 1130 sobre el hangar.
 */
const tughril = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 134.1;
  const c = casco(g, {eslora: L, manga: 16, francobordo: 6.6, arrufo: 3, lanzamiento: 7.5, proa: 0.42, popa: 0.11, espejo: 0.82,
    llenado: 1.85, redondez: 1.15, ensanche: 0.88, franja: 1}, e);
  escoben(g, c, 58, 6, 0.55);
  numeroCasco(g, c, numero, e, 51, 3.2);
  for (const s of [-1, 1]) caja(g, k.sup2, 0.3, 6, 0.9, s * 2.4, 48.5, c.altura(48.5) - 0.1).rotation.z = s * 0.75;
  canon(g, k.sup, 0, 44, c.altura(44), 3.0, 4.0, 1.9, 4.6, 0.09);
  vls(g, 0, 35, c.altura(35) + 0.35, 4, 8, 1.4);
  const z0 = c.altura(16);
  const p1: [number, number][] = [[3.6, 28.5], [7.2, 25], [7.2, 6], [-7.2, 6], [-7.2, 25], [-3.6, 28.5]];
  losa(g, k.sup, p1, 7.8, z0, 0.88);
  const zb = z0 + 7.8;
  puente(g, k, [[3, 25.8], [5.8, 23.2], [5.8, 15], [-5.8, 15], [-5.8, 23.2], [-3, 25.8]], 3, zb, 6.6, 21);
  // Mástil de proa cerrado con el radomo y los directores de tiro.
  losa(g, k.sup, [[1.8, 14], [3, 12.6], [3, 8], [1.8, 6.8], [-1.8, 6.8], [-3, 8], [-3, 12.6], [-1.8, 14]], 8.5, zb, 0.55);
  esfera(g, k.blanco, 1.5, 0, 10.4, zb + 10, 1, 1, 0.95, 14);
  mastilFino(g, k.sup, 0, 10.4, zb + 11.3, 4.5, 3);
  for (const s of [-1, 1]) {
    cilindro(g, k.sup, 0.8, 0.8, 1, s * 3.4, 18, zb + 3, 10);
    cupula(g, k.blanco, 0.95, s * 3.4, 18, zb + 4, 12);
  }
  lanzadores(g, std('#8E959A', 0.6, 0.2), 1.5, c.altura(1.5) + 0.5, 4, 6.5, 0.42);
  // Chimenea y mástil de popa con el SR2410C.
  caseta(g, k.sup, 13.4, 20, 3, 0, -14, c.altura(-14));
  chimenea(g, k, 10, 9, 6.4, 0, -9.5, c.altura(-9.5) + 3, true);
  const za = c.altura(-19.5) + 3;
  caseta(g, k.sup, 5.6, 4.6, 5, 0, -19.5, za);
  radarGiratorio(g, k, 0, -19.5, za + 5, 4.4, 3.6, 0.45, 0.7);
  botes(g, k, c, -3, c.altura(-3) + 2.8);
  const zh = hangar(g, k, c, 14, -45, -24.5, 6);
  for (const s of [-1, 1]) ciws(g, k.sup, s * 4.4, -27.5, zh, '1130', s * 2.4);
  popa(g, c, pais, -45, 40, 2.2);
  return normalizar(g, L, {naval: true, manga: 8 / L, proa: 0.5, popa: -0.5, metros: [L, 16, 38]});
};

/**
 * Fragata Tamandaré (MEKO A-100MB, BRA, diseño alemán de TKMS construido en Itajaí): 107,2 m × 15,95 m (Marinha do
 * Brasil). Costados en X de sigilo, cañón de 76 mm, 12 celdas Sea Ceptor, mástil piramidal con el TRS-4D giratorio,
 * ocho Exocet MM40 cruzados, chimenea baja, hangar con el 40 mm encima y cubierta de vuelo.
 */
const tamandare = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 107.2;
  const c = casco(g, {eslora: L, manga: 15.95, francobordo: 6.3, arrufo: 2.6, lanzamiento: 6, proa: 0.42, popa: 0.12, espejo: 0.86,
    llenado: 1.85, redondez: 1.2, ensanche: 0.86, franja: 0.9}, e);
  amurada(g, c, k.sup2, 32, 1.1);
  escoben(g, c, 46, 5.4, 0.5);
  numeroCasco(g, c, numero, e, 40, 2.8);
  canon(g, k.sup, 0, 36, c.altura(36), 3.0, 4.2, 1.9, 4.6, 0.1, 'oto');
  vls(g, 0, 29, c.altura(29) + 0.35, 3, 4, 1.2);
  const z0 = c.altura(14);
  const p1: [number, number][] = [[3.4, 25], [6.8, 21.6], [6.8, 3], [-6.8, 3], [-6.8, 21.6], [-3.4, 25]];
  losa(g, k.sup, p1, 7, z0, 0.86);
  const zb = z0 + 7;
  puente(g, k, [[2.8, 22.6], [5.4, 20.2], [5.4, 13.5], [-5.4, 13.5], [-5.4, 20.2], [-2.8, 22.6]], 2.8, zb, 6.2, 18);
  const pm: [number, number][] = [[2.2, 12.6], [3.6, 11.2], [3.6, 5.2], [2.2, 4], [-2.2, 4], [-3.6, 5.2], [-3.6, 11.2], [-2.2, 12.6]];
  losa(g, k.sup, pm, 8, zb, 0.52);
  radarGiratorio(g, k, 0, 8.3, zb + 8, 3.4, 2.5, 0.5, 0.6);
  mastilFino(g, k.sup, 0, 6.2, zb + 8, 5, 2.6);
  lanzadores(g, std('#8E959A', 0.6, 0.2), -3, c.altura(-3) + 0.4, 4, 5.8, 0.4);
  caseta(g, k.sup, 12, 14, 2.6, 0, -11, c.altura(-11));
  chimenea(g, k, 7, 7, 4.2, 0, -10, c.altura(-10) + 2.6);
  botes(g, k, c, -12, c.altura(-12) + 2.6, 6);
  const zh = hangar(g, k, c, 12.6, -31, -17.5, 5.6);
  canon(g, k.sup, 0, -21, zh, 1.7, 2.2, 1.1, 2.6, 0.05).rotation.z = Math.PI;
  popa(g, c, pais, -31, 32, 2);
  return normalizar(g, L, {naval: true, manga: 15.95 / 2 / L, proa: 0.5, popa: -0.5, metros: [L, 15.95, 32]});
};

/**
 * Fragata Álvaro de Bazán (F-100, ESP): 146,7 m × 18,6 m (Armada). Aegis con las cuatro caras octogonales del
 * SPY-1D en una superestructura alta, cañón Mk 45 de escudo redondeado, 48 celdas Mk 41 a proa, mástil cerrado,
 * chimenea única, Harpoon cruzados, hangar con el Meroka encima. La Hobart australiana deriva de ella. El mástil
 * cerrado (y no de celosía como en la Hobart) es una lectura de fotos.
 */
const f100 = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 146.7;
  const M = 18.6;
  const c = casco(g, {eslora: L, manga: M, francobordo: 6.8, arrufo: 3.2, lanzamiento: 8, proa: 0.44, popa: 0.11, espejo: 0.84,
    llenado: 1.9, redondez: 1.15, ensanche: 0.88, franja: 1.1}, e);
  escoben(g, c, 62, 6, 0.6);
  numeroCasco(g, c, numero, e, 56, 3.3);
  canon(g, k.sup, 0, 52.5, c.altura(52.5), 3.6, 5.4, 2.4, 8, 0.14, 'redondo');
  vls(g, 0, 41, c.altura(41) + 0.35, 6, 8, 1.45);
  const z0 = c.altura(18);
  const w = M - 3.4;
  const y0 = 4;
  const y1 = 33;
  const p1: [number, number][] = [[w * 0.28, y1], [w / 2, y1 - 4], [w / 2, y0 + 3], [w * 0.36, y0], [-w * 0.36, y0], [-w / 2, y0 + 3], [-w / 2, y1 - 4],
    [-w * 0.28, y1]];
  losa(g, k.sup, p1, 10.5, z0, 0.86);
  for (const i of [0, 6, 2, 4]) {
    const {p, n} = caraLosa(p1, i, 10.5, 0.86, 0.6);
    spy1(g, 2.0, p.add(V(0, 0, z0)), n);
  }
  const zb = z0 + 10.5;
  puente(g, k, [[w * 0.2, y1 - 3], [w * 0.36, y1 - 6], [w * 0.36, y0 + 9], [-w * 0.36, y0 + 9], [-w * 0.36, y1 - 6], [-w * 0.2, y1 - 3]], 3.4, zb,
    w * 0.36 + 0.9, y1 - 8);
  // Mástil cerrado que se estrecha, con plataformas, la verga y el radomo del tope.
  const zm = zb + 3.4;
  const pm: [number, number][] = [[1.8, 16], [3, 14.8], [3, 10.5], [1.8, 9.4], [-1.8, 9.4], [-3, 10.5], [-3, 14.8], [-1.8, 16]];
  losa(g, k.sup, pm, 12, zm, 0.5);
  fina(bloque(g, k.sup, 4.6, 4.6, 0.3, 0, 12.7, zm + 6, 0.08));
  fina(caja(g, k.sup, 8.5, 0.3, 0.3, 0, 12.7, zm + 10.6));
  caja(g, k.oscuro, 4, 0.5, 0.8, 0, 13.8, zm + 7.4).rotation.z = 0.3;
  esfera(g, k.blanco, 0.85, 0, 12.7, zm + 12.6, 1, 1, 1, 12);
  mastilFino(g, k.sup, 0, 12.7, zm + 13.4, 5, 3);
  // Combés: chimenea única de dos bocas, botes y Harpoon cruzados.
  caseta(g, k.sup, M - 4, 30, 3, 0, -14, c.altura(-14));
  chimenea(g, k, 7.4, 11, 8, 0, -8, c.altura(-8) + 3, true);
  botes(g, k, c, -2, c.altura(-2) + 3.4, 7);
  lanzadores(g, std('#8E959A', 0.6, 0.2), -22, c.altura(-22) + 3.3, 4, 5, 0.38);
  const zh = hangar(g, k, c, M - 3.4, -55, -36, 6.2);
  ciws(g, k.sup, 0, -39, zh, 'meroka', Math.PI);
  cupula(g, k.blanco, 0.9, 0, -45, zh, 10);
  popa(g, c, pais, -55, 48, 2.4);
  return normalizar(g, L, {naval: true, manga: M / 2 / L, proa: 0.5, popa: -0.5, metros: [L, M, 48]});
};

/**
 * Fragata Al Riyadh (F3000S, SAU; derivada de la La Fayette francesa): 133 m × 17,2 m (Naval Group). Costados lisos
 * inclinados con la amurada cerrada, cañón Oto de 76 mm, 16 celdas Sylver para el Aster 15, mástil piramidal alto
 * con el radar de vigilancia giratorio, chimenea trapezoidal, Exocet cruzados, mástil de popa con el Arabel bajo
 * su cúpula, hangar y cubierta de vuelo.
 */
const alRiyadh = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 133;
  const c = casco(g, {eslora: L, manga: 17.2, francobordo: 6.8, arrufo: 2.6, lanzamiento: 7, proa: 0.42, popa: 0.1, espejo: 0.86,
    llenado: 1.85, redondez: 1.15, ensanche: 0.86, franja: 1}, e);
  amurada(g, c, k.sup2, 24, 1.6);
  escoben(g, c, 56, 5.8, 0.55);
  numeroCasco(g, c, numero, e, 50, 3.2);
  canon(g, k.sup, 0, 46, c.altura(46), 3.2, 4.4, 2.0, 4.8, 0.1, 'oto');
  vls(g, 0, 37.5, c.altura(37.5) + 0.35, 2, 8, 1.4);
  // Superestructura continua de costados inclinados (de la proa del puente al hangar) y el puente encima.
  const z0 = c.altura(0);
  const p1: [number, number][] = [[3.8, 31], [7.4, 27], [7.4, -48], [6.2, -51], [-6.2, -51], [-7.4, -48], [-7.4, 27], [-3.8, 31]];
  losa(g, k.sup, p1, 3, z0, 0.96);
  const zb = z0 + 3;
  losa(g, k.sup, [[3.4, 28], [6.6, 25], [6.6, 12], [-6.6, 12], [-6.6, 25], [-3.4, 28]], 4.2, zb, 0.88);
  puente(g, k, [[2.8, 26], [5.6, 23.2], [5.6, 15], [-5.6, 15], [-5.6, 23.2], [-2.8, 26]], 2.8, zb + 4.2, 6.2, 19);
  // Mástil piramidal (rasgo La Fayette) con el radar giratorio arriba.
  const pm: [number, number][] = [[3.6, 13], [5, 11.4], [5, 4], [-5, 4], [-5, 11.4], [-3.6, 13]];
  losa(g, k.sup, pm, 12, zb + 4.2, 0.42);
  radarGiratorio(g, k, 0, 8.5, zb + 16.2, 4.8, 1.8, 0.7, 0.5);
  mastilFino(g, k.sup, 0, 7, zb + 16.2, 4.5, 3);
  chimenea(g, k, 8.4, 12, 8, 0, -10, zb, true);
  lanzadores(g, std('#8E959A', 0.6, 0.2), -22, zb + 0.3, 4, 5.8, 0.4);
  const za = zb;
  losa(g, k.sup, [[2.4, -26], [3.6, -27.5], [3.6, -33], [-3.6, -33], [-3.6, -27.5], [-2.4, -26]], 6.5, za, 0.55);
  cilindro(g, k.blanco, 1.4, 1.4, 1.6, 0, -29.7, za + 6.5, 16);
  cupula(g, k.blanco, 1.4, 0, -29.7, za + 8.1, 16);
  botes(g, k, c, -4, zb + 1, 6);
  const zh = hangar(g, k, c, 13, -51, -36, 5.8);
  cupula(g, k.blanco, 0.9, 0, -39, zh, 10);
  popa(g, c, pais, -51, 40, 2.2);
  return normalizar(g, L, {naval: true, manga: 17.2 / 2 / L, proa: 0.5, popa: -0.5, metros: [L, 17.2, 38]});
};

/**
 * Corbeta TCG Heybeliada, clase Ada (MILGEM, TUR): 99,56 m × 14,4 m (STM / Armada turca). Cañón Oto de 76 mm,
 * mástil integrado con el SMART-S Mk2 arriba, chimenea integrada, ocho Harpoon cruzados, hangar con el RAM encima.
 * Ucrania encargó dos (Hetman Ivan Mazepa).
 */
const ada = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 99.56;
  const c = casco(g, {eslora: L, manga: 14.4, francobordo: 6, arrufo: 2.6, lanzamiento: 6, proa: 0.42, popa: 0.12, espejo: 0.85,
    llenado: 1.85, redondez: 1.2, ensanche: 0.88, franja: 0.9}, e);
  escoben(g, c, 42, 5.2, 0.5);
  numeroCasco(g, c, numero, e, 37, 2.8);
  canon(g, k.sup, 0, 33, c.altura(33), 3.0, 4.2, 1.9, 4.6, 0.1, 'oto');
  const z0 = c.altura(13);
  losa(g, k.sup, [[3.2, 25], [6.4, 21.6], [6.4, 2], [-6.4, 2], [-6.4, 21.6], [-3.2, 25]], 6.8, z0, 0.88);
  const zb = z0 + 6.8;
  puente(g, k, [[2.6, 22.6], [5, 20.2], [5, 13], [-5, 13], [-5, 20.2], [-2.6, 22.6]], 2.8, zb, 5.8, 18);
  const pm: [number, number][] = [[2.2, 12.4], [3.6, 11], [3.6, 4.8], [2.2, 3.6], [-2.2, 3.6], [-3.6, 4.8], [-3.6, 11], [-2.2, 12.4]];
  losa(g, k.sup, pm, 9, zb, 0.5);
  for (const i of [0, 7, 1]) {
    const {p, n} = caraLosa(pm, i, 9, 0.5, 0.3);
    aesa(g, 1.1, 1.2, p.add(V(0, 0, zb)), n, 0.15);
  }
  radarGiratorio(g, k, 0, 8, zb + 9, 4.4, 1.8, 0.5, 0.5);
  mastilFino(g, k.sup, 0, 6.4, zb + 9, 4.5, 2.6);
  caseta(g, k.sup, 11.4, 16, 2.6, 0, -9, c.altura(-9));
  chimenea(g, k, 7.6, 7, 4.6, 0, -6.5, c.altura(-6.5) + 2.6);
  lanzadores(g, std('#8E959A', 0.6, 0.2), -14.5, c.altura(-14.5) + 2.9, 4, 5, 0.38);
  botes(g, k, c, 0.5, c.altura(0.5) + 2.6, 6);
  const zh = hangar(g, k, c, 11.6, -35, -22.5, 5.4);
  ciws(g, k.sup, 0, -25, zh, 'ram', Math.PI);
  popa(g, c, pais, -35, 30, 2);
  return normalizar(g, L, {naval: true, manga: 14.4 / 2 / L, proa: 0.5, popa: -0.5, metros: [L, 14.4, 30]});
};

/**
 * Fragata HMCS Halifax (FFH 330, CAN, tras la modernización HCM): 134,2 m × 16,4 m (Royal Canadian Navy). Bofors de
 * 57 mm, superestructura de proa con mástil de celosía alto y el SMART-S Mk2, chimenea grande con los dos Mk 48 de
 * ESSM pegados a sus costados, Harpoon, hangar del CH-148 con el Phalanx encima.
 */
const halifax = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 134.2;
  const c = casco(g, {eslora: L, manga: 16.4, francobordo: 6.4, arrufo: 3, lanzamiento: 7, proa: 0.43, popa: 0.11, espejo: 0.8,
    llenado: 1.9, redondez: 1.15, ensanche: 0.9, franja: 1}, e);
  escoben(g, c, 58, 5.6, 0.55);
  numeroCasco(g, c, numero, e, 51, 3.4);
  canon(g, k.sup, 0, 46.5, c.altura(46.5), 2.8, 3.8, 1.7, 4.4, 0.07);
  const z0 = c.altura(24);
  losa(g, k.sup, [[4.4, 37], [7, 34], [7, 13], [-7, 13], [-7, 34], [-4.4, 37]], 6.4, z0, 0.95);
  const zb = z0 + 6.4;
  puente(g, k, [[3.6, 34.6], [6, 32.2], [6, 25], [-6, 25], [-6, 32.2], [-3.6, 34.6]], 3, zb, 6.6, 30);
  const tope = celosia(g, k.sup, 0, 19.5, zb, 14, 4.4, 1.6, 3, 1.2);
  radarGiratorio(g, k, tope.x, tope.y, tope.z, 4.4, 1.8, 0.6, 0.5);
  mastilFino(g, k.sup, 0, tope.y - 1.4, tope.z, 5, 3);
  // Combés y chimenea con los Mk 48. Chimenea en crujía: se buscó si va desplazada a una banda y no hay prueba clara.
  // Las fuentes consultadas (naval-technology.com, seaforces.org, naval-encyclopedia.com; 2026-10) ponen los dos Mk 48
  // «a babor y a estribor de la chimenea», simétricos, y solo citan una neumática en su costado de estribor; ninguna
  // habla de chimenea descentrada. Incertidumbre abierta: sin planos ni fotos cenitales contrastadas.
  caseta(g, k.sup, 14.6, 42, 2.8, 0, -8, c.altura(-8));
  const zf = c.altura(-4) + 2.8;
  chimenea(g, k, 7.2, 12, 9.5, 0, -4, zf, true);
  for (const s of [-1, 1]) {
    bloque(g, k.sup, 1.9, 4.6, 3.4, s * 4.6, -4, zf, 0.12);
    calco(g, texVLS(4, 2, 'cuadrada'), 1.6, 4.2, s * 4.6, -4, zf + 3.42);
  }
  lanzadores(g, std('#8E959A', 0.6, 0.2), -21, c.altura(-21) + 3.1, 4, 5, 0.38);
  botes(g, k, c, 6, c.altura(6) + 2.8, 6.5);
  const zh = hangar(g, k, c, 13.6, -48, -31, 6);
  ciws(g, k.sup, 0, -34, zh, 'phalanx', Math.PI);
  popa(g, c, pais, -48, 42, 2.3);
  return normalizar(g, L, {naval: true, manga: 16.4 / 2 / L, proa: 0.5, popa: -0.5, metros: [L, 16.4, 40]});
};

/**
 * Fragata Gepard 3.9 (VNM, de astillero ruso; Dinh Tien Hoang HQ-011): 102,2 m × 13,1 m (Zelenodolsk). Cañón AK-176M,
 * CIWS a proa, superestructura rusa de costados casi verticales, mástil de celosía con el radar Pozitiv bajo su
 * cúpula, chimenea, dos lanzadores cuádruples de Kh-35 cruzados y dos AK-630 a popa. Sin hangar (primera tanda).
 */
const gepard = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 102.2;
  const c = casco(g, {eslora: L, manga: 13.1, francobordo: 6, arrufo: 2.8, lanzamiento: 6, proa: 0.42, popa: 0.1, espejo: 0.82,
    llenado: 1.85, redondez: 1.15, ensanche: 0.88, franja: 0.9}, e);
  escoben(g, c, 43, 5.2, 0.5);
  numeroCasco(g, c, numero, e, 38, 2.9);
  canon(g, k.sup, 0, 34, c.altura(34), 2.8, 3.8, 1.8, 4.4, 0.1, 'redondo');
  bloque(g, k.sup, 3.4, 3.6, 2.0, 0, 26.5, c.altura(26.5), 0.25);
  ciws(g, k.sup, 0, 26.5, c.altura(26.5) + 2, 'ak630');
  const z0 = c.altura(12);
  losa(g, k.sup, [[3.6, 23], [6.0, 20.4], [6.0, 2], [-6.0, 2], [-6.0, 20.4], [-3.6, 23]], 6.6, z0, 0.94);
  const zb = z0 + 6.6;
  puente(g, k, [[3, 21], [5.2, 18.6], [5.2, 12], [-5.2, 12], [-5.2, 18.6], [-3, 21]], 2.8, zb, 5.8, 16.5);
  const tope = celosia(g, k.sup, 0, 7.5, zb, 9.5, 3.4, 1.5, 2, 0.6);
  esfera(g, k.blanco, 1.5, tope.x, tope.y, tope.z + 1.2, 1, 1, 0.8, 14);
  mastilFino(g, k.sup, 0, tope.y, tope.z + 2.4, 4, 2.6);
  caseta(g, k.sup, 10.6, 16, 2.6, 0, -9, c.altura(-9));
  chimenea(g, k, 7, 8, 5.4, 0, -6.5, c.altura(-6.5) + 2.6, true);
  lanzadores(g, std('#7E868B', 0.6, 0.25), -15, c.altura(-15) + 2.9, 4, 4.6, 0.36);
  // Caseta de popa con los dos AK-630 y el director de tiro.
  const zp = c.altura(-30);
  caseta(g, k.sup, 9.2, 10, 3.2, 0, -30, zp);
  for (const s of [-1, 1]) ciws(g, k.sup, s * 2.6, -32, zp + 3.2, 'ak630', Math.PI + s * 0.5);
  cupula(g, k.blanco, 0.9, 0, -27.5, zp + 3.2, 10);
  botes(g, k, c, -2, c.altura(-2) + 2.4, 6);
  barandilla(g, c, -L / 2 + 0.8, -36);
  barandilla(g, c, -22, 30);
  herrajes(g, c, [44, 30, -40, -48]);
  ensena(g, pais, 0, -L / 2 + 0.6, c.altura(-L / 2 + 0.6), 2);
  return normalizar(g, L, {naval: true, manga: 13.1 / 2 / L, proa: 0.5, popa: -0.5, metros: [L, 13.1, 30]});
};

/**
 * Fragata KRI Raden Eddy Martadinata (SIGMA 10514, IDN, diseño neerlandés de Damen): 105,11 m × 14,02 m (Damen).
 * Cañón Oto de 76 mm, 12 celdas VL MICA, mástil integrado con el SMART-S Mk2, ocho Exocet cruzados, chimenea, hangar
 * con el Millennium de 35 mm.
 */
const martadinata = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 105.11;
  const c = casco(g, {eslora: L, manga: 14.02, francobordo: 6.2, arrufo: 2.6, lanzamiento: 6, proa: 0.42, popa: 0.12, espejo: 0.85,
    llenado: 1.85, redondez: 1.2, ensanche: 0.88, franja: 0.9}, e);
  escoben(g, c, 45, 5.2, 0.5);
  numeroCasco(g, c, numero, e, 39, 2.9);
  canon(g, k.sup, 0, 35, c.altura(35), 3.0, 4.2, 1.9, 4.6, 0.1, 'oto');
  vls(g, 0, 28.5, c.altura(28.5) + 0.35, 2, 6, 1.15);
  const z0 = c.altura(14);
  losa(g, k.sup, [[3.2, 25], [6.4, 21.6], [6.4, 4], [-6.4, 4], [-6.4, 21.6], [-3.2, 25]], 6.8, z0, 0.88);
  const zb = z0 + 6.8;
  puente(g, k, [[2.6, 22.6], [5, 20.2], [5, 14], [-5, 14], [-5, 20.2], [-2.6, 22.6]], 2.8, zb, 5.8, 18);
  const pm: [number, number][] = [[2.2, 13.4], [3.4, 12], [3.4, 6.4], [2.2, 5.2], [-2.2, 5.2], [-3.4, 6.4], [-3.4, 12], [-2.2, 13.4]];
  losa(g, k.sup, pm, 8.4, zb, 0.5);
  radarGiratorio(g, k, 0, 9.3, zb + 8.4, 4.4, 1.8, 0.4, 0.5);
  mastilFino(g, k.sup, 0, 7.6, zb + 8.4, 4.5, 2.6);
  lanzadores(g, std('#8E959A', 0.6, 0.2), -4, c.altura(-4) + 0.4, 4, 5.8, 0.4);
  caseta(g, k.sup, 11.2, 14, 2.6, 0, -15, c.altura(-15));
  chimenea(g, k, 6.4, 6.4, 4.4, 0, -12.5, c.altura(-12.5) + 2.6);
  botes(g, k, c, -16, c.altura(-16) + 2.6, 6);
  const zh = hangar(g, k, c, 11.4, -34, -22, 5.4);
  ciws(g, k.sup, 0, -24.5, zh, 'goalkeeper', Math.PI);
  popa(g, c, pais, -34, 30, 2);
  return normalizar(g, L, {naval: true, manga: 14.02 / 2 / L, proa: 0.5, popa: -0.5, metros: [L, 14.02, 31]});
};

/**
 * Fragata MEKO A-200AN (Erradii 910, DZA; Egipto tiene la A-200EN): 121 m × 16,34 m (TKMS). Costados en X, cañón Oto
 * de 127 mm, 32 celdas Umkhonto, mástil piramidal con el TRS-3D, RBS-15 cruzados y, rasgo de la clase, sin chimenea:
 * los escapes salen por los costados de popa, cerca de la flotación. Hangar grande y cubierta de vuelo.
 */
const mekoA200 = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 121;
  const c = casco(g, {eslora: L, manga: 16.34, francobordo: 6.6, arrufo: 2.8, lanzamiento: 7, proa: 0.42, popa: 0.11, espejo: 0.86,
    llenado: 1.85, redondez: 1.2, ensanche: 0.86, franja: 1}, e);
  amurada(g, c, k.sup2, 36, 1.0);
  escoben(g, c, 51, 5.8, 0.55);
  numeroCasco(g, c, numero, e, 45, 3.1);
  canon(g, k.sup, 0, 43.5, c.altura(43.5), 3.6, 5.0, 2.2, 7.2, 0.13);
  vls(g, 0, 34.5, c.altura(34.5) + 0.35, 4, 8, 1.2);
  const z0 = c.altura(17);
  losa(g, k.sup, [[3.6, 29], [7.2, 25.4], [7.2, 5], [-7.2, 5], [-7.2, 25.4], [-3.6, 29]], 7.6, z0, 0.86);
  const zb = z0 + 7.6;
  puente(g, k, [[3, 26.4], [5.8, 23.8], [5.8, 16], [-5.8, 16], [-5.8, 23.8], [-3, 26.4]], 2.9, zb, 6.6, 21);
  const pm: [number, number][] = [[2.4, 15], [3.8, 13.6], [3.8, 7.4], [2.4, 6], [-2.4, 6], [-3.8, 7.4], [-3.8, 13.6], [-2.4, 15]];
  losa(g, k.sup, pm, 9.4, zb, 0.5);
  radarGiratorio(g, k, 0, 10.5, zb + 9.4, 3.8, 2.3, 0.6, 0.6);
  mastilFino(g, k.sup, 0, 8.6, zb + 9.4, 4.5, 2.6);
  for (const s of [-1, 1]) {
    cilindro(g, k.sup, 0.7, 0.7, 0.9, s * 4.2, 21, zb + 2.9, 10);
    cupula(g, k.blanco, 0.8, s * 4.2, 21, zb + 3.8, 10);
  }
  lanzadores(g, std('#8E959A', 0.6, 0.2), -2, c.altura(-2) + 0.4, 4, 4.4, 0.55);
  botes(g, k, c, -10, c.altura(-10) + 2.6, 6.5);
  // Escapes en los costados de popa (sin chimenea): bocas oscuras con su velo de hollín.
  const hollin = mat('hollin', () => new THREE.MeshStandardMaterial({color: '#2A2C2E', transparent: true, opacity: 0.35, roughness: 0.95,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1}));
  for (const s of [-1, 1]) for (const y of [-38, -41.5]) {
    const {x, n} = c.costado(y, 2.6);
    panel(g, k.negro, 1.4, 0.9, 0.05, V(s * x, y, 2.6), V(s * n.x, n.y, n.z), 0.2);
    fina(panel(g, hollin, 3.4, 2.4, 0.01, V(s * (x + 0.03), y - 1.6, 3.4), V(s * n.x, n.y, n.z))).userData.sinAO = true;
  }
  const zh = hangar(g, k, c, 14, -40, -14, 6.4);
  losa(g, k.sup, [[1.6, -16], [2.6, -17], [2.6, -21], [-2.6, -21], [-2.6, -17], [-1.6, -16]], 4.4, zh, 0.6);
  cupula(g, k.blanco, 1.0, 0, -18.5, zh + 4.4, 12);
  ciws(g, k.sup, 0, -32, zh, 'goalkeeper', Math.PI);
  popa(g, c, pais, -40, 38, 2.2);
  return normalizar(g, L, {naval: true, manga: 16.34 / 2 / L, proa: 0.5, popa: -0.5, metros: [L, 16.34, 34]});
};

/**
 * Corbeta HSwMS Visby (K31, SWE): 72,7 m × 10,4 m (FMV / Saab Kockums). Casco y superestructura de fibra de carbono
 * de planos lisos y muy inclinados, sin mástil a la vista (el Sea Giraffe AMB va dentro de la pirámide del techo),
 * cañón Bofors de 57 mm en cúpula facetada con la caña corta, cubierta de vuelo a popa y pintura gris verdosa.
 */
const visby = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 72.7;
  const c = casco(g, {eslora: L, manga: 10.4, francobordo: 4.4, arrufo: 1.2, lanzamiento: 3, proa: 0.46, popa: 0.06, espejo: 0.94,
    llenado: 1.55, redondez: 1.0, ensanche: 0.84, franja: 0.7, calado: 1.2, borde: 0.15}, e);
  amurada(g, c, k.sup2, 18, 0.9);
  numeroCasco(g, c, numero, e, 27, 2.2);
  // Cúpula del 57 mm: facetada, con la caña asomando poco.
  canon(g, k.sup, 0, 23, c.altura(23), 2.9, 3.8, 1.5, 2.0, 0.07);
  // Superestructura: una sola losa muy inclinada, la cristalera en las tres caras de proa y la pirámide del radar.
  const z0 = c.altura(0);
  const p1: [number, number][] = [[2.6, 18], [4.6, 13.5], [4.6, -15], [3.4, -18.5], [-3.4, -18.5], [-4.6, -15], [-4.6, 13.5], [-2.6, 18]];
  losa(g, k.sup, p1, 4.8, z0, 0.78);
  for (const [i, f] of [[7, 0.8], [0, 0.6], [6, 0.6]] as const) {
    const cl = caraLosa(p1, i, 4.8, 0.78, 0.7);
    cristalera(g, cl.ancho * f, 0.7, cl.p.add(V(0, 0, z0)), cl.n, 3, '#5E6864');
  }
  const pm: [number, number][] = [[2.4, 9], [3.4, 6.6], [3.4, -2], [-3.4, -2], [-3.4, 6.6], [-2.4, 9]];
  const zp = z0 + 4.8;
  losa(g, k.sup, pm, 5.2, zp, 0.36);
  fina(cilindro(g, k.sup, 0.12, 0.08, 3.2, 0, 3, zp + 5.2, 6));
  fina(esfera(g, luz(BLANCO_NAV), 0.12, 0, 3, zp + 8.5, 1, 1, 1, 6));
  lucesCostado(g, 4.2, 12, z0 + 3.4, 0.2);
  // Escotillas de los lanzadores internos a media eslora (RBS-15 bajo cubierta): tapas a ras.
  for (const s of [-1, 1]) puerta(g, 3, 1.4, V(s * (c.media(-21) - 0.9), -21, c.altura(-21) + 0.6), V(s, 0, 0.3), e.sup);
  helipuerto(g, c, -L / 2 + 1, -20, 'h');
  barandilla(g, c, -L / 2 + 0.6, -19);
  herrajes(g, c, [30, -34]);
  ensena(g, pais, 0, -L / 2 + 0.5, c.altura(-L / 2 + 0.5), 1.6);
  return normalizar(g, L, {naval: true, manga: 10.4 / 2 / L, proa: 0.5, popa: -0.5, metros: [L, 10.4, 17]});
};

/**
 * Corbeta Tuo Chiang (PGG-618, TWN): catamarán de proas perforadoras de 60,4 m × 14 m (Lung Teh / Armada de la
 * República de China). Dos cascos finos bajo un casco superior de costados inclinados, cañón Oto de 76 mm,
 * superestructura con su mástil piramidal, lanzadores de Hsiung Feng II/III en la cubierta de popa y Phalanx a popa.
 * Altura del casco superior y del mástil: estimadas.
 */
const tuoChiang = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 60.4;
  for (const s of [-1, 1]) {
    const h = new THREE.Group();
    h.position.x = s * 4.9;
    g.add(h);
    casco(h, {eslora: 58, manga: 4.2, francobordo: 2.6, arrufo: 0.6, lanzamiento: 0, proa: 0.3, popa: 0.04, espejo: 0.92, llenado: 1.5,
      redondez: 1.0, ensanche: 0.94, franja: 0.6, calado: 1.4, borde: 0.1}, e);
  }
  // Casco superior: losa de costados inclinados que monta sobre los dos cascos, con la cubierta encima.
  const zc = 2.2;
  const alto = 3.4;
  const pc: [number, number][] = [[3.2, 30.2], [7, 21], [7, -28.6], [6.2, -29.8], [-6.2, -29.8], [-7, -28.6], [-7, 21], [-3.2, 30.2]];
  losa(g, k.sup2, pc, alto, zc, 0.9);
  const zd = zc + alto;
  planta(g, k.cub, pc.map(([x, y]) => [x * 0.88, y * 0.95 - 0.8] as [number, number]), 0.06, zd);
  const cs = caraLosa(pc, 1, alto, 0.9, 0.55);
  for (const s of [-1, 1]) {
    const o = fina(panel(g, matNumero(numero, e), 5, 2.1, 0.01, V(s * (cs.p.x + 0.06), 10, zc + cs.p.z), V(s * cs.n.x, cs.n.y, cs.n.z)));
    o.userData.sinAO = true;
  }
  canon(g, k.sup, 0, 17, zd, 2.9, 4.0, 1.8, 4.4, 0.1, 'oto');
  const p1: [number, number][] = [[2.4, 11.5], [5.2, 8.4], [5.2, -6], [-5.2, -6], [-5.2, 8.4], [-2.4, 11.5]];
  losa(g, k.sup, p1, 3.6, zd, 0.84);
  for (const [i, m] of [[5, 3], [0, 2], [4, 2]] as const) {
    const cl = caraLosa(p1, i, 3.6, 0.84, 0.7);
    cristalera(g, cl.ancho * 0.8, 0.9, cl.p.add(V(0, 0, zd)), cl.n, m);
  }
  const zp = zd + 3.6;
  losa(g, k.sup, [[1.8, 4.5], [2.8, 3.2], [2.8, -2.4], [-2.8, -2.4], [-2.8, 3.2], [-1.8, 4.5]], 5.4, zp, 0.45);
  radarGiratorio(g, k, 0, 1.3, zp + 5.4, 2.6, 1.0, 0.6, 0.35);
  mastilFino(g, k.sup, 0, 0, zp + 5.4, 3.5, 2.2);
  lucesCostado(g, 4.8, 6, zd + 2.6, 0.22);
  for (const y of [-12, -19.5]) lanzadores(g, std('#7E868B', 0.6, 0.25), y, zd + 0.3, 4, 4.4, 0.5, false, 2.6);
  ciws(g, k.sup, 0, -26, zd, 'phalanx', Math.PI);
  ensena(g, pais, 0, -29.6, zd, 1.4);
  return normalizar(g, L, {naval: true, manga: 7 / L, proa: 0.5, popa: -0.5, metros: [L, 14, 20]});
};

// ── Portaaviones y buques de asalto ─────────────────────────────────────────────────

/**
 * Isla de un portaaviones o buque de asalto: dos niveles de losa a estribor (planta de seis puntos, proa a proa),
 * cristalera del puente a proa y a babor (mirando a la cubierta), bloque alto encima. Devuelve la cota del techo.
 */
const isla = (g: THREE.Object3D, k: Kit, xi: number, y0: number, y1: number, ancho: number, z: number, h1: number, h2: number, l2: [number, number]) => {
  const w = ancho / 2;
  const p1: [number, number][] = [[xi - w + 1.4, y1], [xi + w - 1.4, y1], [xi + w, y1 - 3], [xi + w, y0], [xi - w, y0], [xi - w, y1 - 3]];
  losa(g, k.sup, p1, h1, z, 0.95);
  const [a, b] = l2;
  const w2 = w - 0.7;
  const p2: [number, number][] = [[xi - w2 + 1, b], [xi + w2 - 1, b], [xi + w2, b - 2.4], [xi + w2, a], [xi - w2, a], [xi - w2, b - 2.4]];
  losa(g, k.sup, p2, h2, z + h1, 0.92);
  const {p: pv, n: nv, ancho: av} = caraLosa(p2, 0, h2, 0.92, 0.66);
  cristalera(g, av * 0.85, 1.3, pv.add(V(0, 0, z + h1)), nv, 4);
  const {p: pl, n: nl} = caraLosa(p2, 4, h2, 0.92, 0.66);
  cristalera(g, (b - a) * 0.7, 1.2, pl.add(V(0, 0, z + h1)), nl, 8);
  const {p: pl1, n: nl1} = caraLosa(p1, 4, h1, 0.95, 0.75);
  cristalera(g, (y1 - y0) * 0.5, 1.1, pl1.add(V(0, 0, z)), nl1, 8, '#9FA6AA');
  // Detalle de la isla: cristalera también a estribor, cajas de guerra electrónica, radomos de satélite en las
  // esquinas del techo, pasarela con su barandilla y puertas estancas al pie.
  const {p: pe, n: ne} = caraLosa(p2, 2, h2, 0.92, 0.66);
  cristalera(g, (b - a) * 0.5, 1.1, pe.add(V(0, 0, z + h1)), ne, 6);
  const zt = z + h1 + h2;
  for (const s of [-1, 1]) {
    const xs = xi + s * (w2 - 1.6);
    cilindro(g, k.sup, 0.6, 0.6, 0.8, xs, b - 3.4, zt, 10);
    esfera(g, k.blanco, 0.95, xs, b - 3.4, zt + 1.6, 1, 1, 1, 12);
    bloque(g, k.oscuro, 0.5, 2.2, 1.6, xi + s * (w2 - 0.1), (a + b) / 2, z + h1 + h2 * 0.25, 0.08);
  }
  bloque(g, k.sup, 2 * w2 + 1.2, 1.4, 0.25, xi, b - 0.6, z + h1 - 0.25, 0.06);
  for (const yy of [y0 + 3, (y0 + y1) / 2]) puerta(g, 1.2, 2.2, V(xi - w + 0.02, yy, z + 1.2), V(-1, 0, 0), '#8C949A');
  return zt;
};

/**
 * Portaaviones USS Gerald R. Ford (CVN-78, USA): 337 m de eslora y 78 m de cubierta (US Navy). La isla, más pequeña
 * que la del Nimitz y unos 40 m más a popa, lleva las tres caras planas del radar de doble banda (SPY-3/SPY-4; en los
 * siguientes, EASR); cuatro catapultas electromagnéticas, tres ascensores (dos a estribor por delante de la isla y
 * uno a babor, a popa), pista en ángulo de 9°. Super Hornet, F-35C y helicópteros en cubierta. Altura de la isla
 * estimada.
 */
const ford = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const c = enConjunto(g, 'Hull', () => casco(g, {eslora: 317, manga: 41, francobordo: 15, lanzamiento: 12, proa: 0.36, popa: 0.1, espejo: 0.86, llenado: 2.1,
    redondez: 1.3, ensanche: 0.93, franja: 1.6, borde: 0}, e));
  const zc = 20.5;
  const contorno: [number, number][] = [[0, 168], [9, 165], [17, 152], [22, 125], [26, 92], [36, 62], [38, 0], [38, -70], [36, -120], [32, -150],
    [26, -164], [-22, -164], [-28, -150], [-32, -110], [-35, -60], [-39, -20], [-40, 12], [-36, 50], [-28, 90], [-18, 125], [-9, 155]];
  const ang = (9 * Math.PI) / 180;
  enConjunto(g, 'Flight deck (angled deck, EMALS catapult tracks, aircraft elevators)', () => {
    cubiertaVuelo(g, k, c, 'ford', contorno, zc, 2.6, (p) => {
      pistaAngulada(p, -4, -162, ang, 215, 26);
      catapulta(p, -5, 70, -5, 158);
      catapulta(p, 8, 64, 10, 152);
      catapulta(p, -14, -30, -27, 50);
      catapulta(p, -26, -40, -38, 34);
      trazo(p, [[2, -158], [2, 160]], 'rgba(232,196,60,0.7)', 0.4, [5, 5]);
      ascensor(p, 29, 30, 38, 46);
      ascensor(p, 29, 4, 38, 20);
      ascensor(p, -34, -104, -25, -88);
      rotular(p, numero, 0, 128, 18);
      rotular(p, numero, 6, -150, 10, 'rgba(240,240,232,0.7)', Math.PI);
    });
  });
  enConjunto(g, 'Hawse pipe', () => {
    escoben(g, c, 145, 8.6, 1.0);
  });
  // Isla: pequeña y retrasada; tres caras del radar de doble banda (proa, aleta de estribor y aleta de babor).
  const xi = 31.5;
  const yi = -42;
  const p1: [number, number][] = [[xi - 3.4, yi + 10], [xi + 3.4, yi + 10], [xi + 4.8, yi + 6.5], [xi + 4.8, yi - 13], [xi - 4.8, yi - 13], [xi - 4.8, yi + 6.5]];
  const p2: [number, number][] = [[xi - 2.4, yi + 7], [xi + 2.4, yi + 7], [xi + 4.0, yi + 5], [xi + 4.0, yi - 6], [xi + 2.4, yi - 8.4], [xi - 2.4, yi - 8.4],
    [xi - 4.0, yi - 6], [xi - 4.0, yi + 5]];
  enConjunto(g, 'Island', () => {
    losa(g, k.sup, p1, 10, zc, 0.95);
    losa(g, k.sup, p2, 9.5, zc + 10, 0.92);
  });
  enConjunto(g, 'Dual Band Radar faces (AN/SPY-3 and AN/SPY-4)', () => {
    for (const i of [0, 3, 5]) {
      const {p, n, ancho} = caraLosa(p2, i, 9.5, 0.92, 0.45);
      aesa(g, Math.min(ancho - 0.5, 4.4), 4.4, p.add(V(0, 0, zc + 10)), n, 0.35);
    }
  });
  enConjunto(g, 'Island', () => {
    for (const [i, an] of [[0, 5.4], [5, 16]] as const) {
      const {p, n} = caraLosa(p1, i, 10, 0.95, 0.82);
      cristalera(g, an, 1.3, p.add(V(0, 0, zc)), n, Math.round(an / 1.4));
    }
    const {p: pb, n: nb} = caraLosa(p2, 0, 9.5, 0.92, 0.88);
    cristalera(g, 4, 1.1, pb.add(V(0, 0, zc + 10)), nb, 4);
  });
  enConjunto(g, 'Hull number', () => {
    // Números de la isla y mástil de antenas con el radomo; bocas de humo a popa del techo.
    const mN = matNumero(numero, e);
    for (const s of [-1, 1]) {
      const {p, n} = caraLosa(p1, s > 0 ? 2 : 4, 10, 0.95, 0.45);
      fina(panel(g, mN, 5.4, 4, 0.01, p.add(V(s * 0.06, -3, zc)), n)).userData.sinAO = true;
    }
  });
  const zt = zc + 19.5;
  enConjunto(g, 'Mast and radome', () => {
    losa(g, k.sup, [[xi - 1.4, yi + 2], [xi + 1.4, yi + 2], [xi + 2, yi + 0.6], [xi + 2, yi - 3], [xi - 2, yi - 3], [xi - 2, yi + 0.6]], 6, zt, 0.6);
    esfera(g, k.blanco, 1.5, xi, yi - 0.5, zt + 7.3, 1, 1, 0.95, 14);
    fina(caja(g, k.sup, 8, 0.3, 0.3, xi, yi - 0.5, zt + 5));
    mastilFino(g, k.sup, xi, yi - 0.5, zt + 8.6, 6, 3);
  });
  enConjunto(g, 'Exhaust uptakes', () => {
    bocaHumo(g, 3, 2.6, xi, yi - 6.6, zt);
  });
  for (const [x, y, t, r] of [[26, 140, 'ram', -0.5], [-24, 132, 'phalanx', 0.5], [33, -152, 'phalanx', -2.6], [-27, -153, 'ram', 2.6]] as const) {
    enConjunto(g, t === 'ram' ? 'RAM launchers (Mk 49)' : 'Phalanx CIWS', () => patrocinador(g, k, x, y, zc - 0.4, t, r));
  }
  // Ala embarcada: Super Hornet a proa (estribor), F-35C en la popa de la isla y en la cintura, helicópteros a popa.
  enConjunto(g, 'F/A-18E/F Super Hornets', () => {
    for (const [x, y, r] of [[24, 112, 2.3], [22, 96, 2.3], [20, 80, 2.3], [28, 62, 2.3], [-30, 30, 0.6], [-31, 14, 0.6]] as const) {
      avion(g, 'hornet', x, y, zc, r, '#8F989F');
    }
  });
  enConjunto(g, 'F-35C Lightning II', () => {
    for (const [x, y, r] of [[30, -70, 1.6], [28, -84, 1.6], [-25, -72, 3.1]] as const) avion(g, 'f35', x, y, zc, r, '#7A8186');
  });
  enConjunto(g, 'SH-60 Seahawk helicopters', () => {
    avion(g, 'helo', 26, -128, zc, 1.9, '#8C959B');
    avion(g, 'helo', 14, -140, zc, 1.9, '#8C959B');
  });
  enConjunto(g, 'Ensign', () => {
    ensena(g, pais, 0, -160, c.altura(-155) - 1, 3);
  });
  return normalizar(g, 337, {naval: true, manga: 39 / 337, proa: 0.5, popa: -0.5, metros: [337, 78, 62]});
};

/**
 * Buque de proyección estratégica (LHD) de la familia Juan Carlos I (Navantia): 230,8 m × 32 m (Armada). Rampa de
 * salto de 12°, isla larga a estribor con el mástil del radar, compuerta del dique a popa. Variantes: el L-61
 * español (Harrier AV-8B y helicópteros) y el HMAS Canberra australiano (L02; solo helicópteros, otro tope de mástil).
 * El TCG Anadolu turco, del mismo diseño, ya está en src/armas-buques.ts.
 */
const bpe = (pais: string, numero: string, variante: 'esp' | 'aus') => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const clave = `bpe-${variante}`;
  const c = casco(g, {eslora: 226, manga: 32, francobordo: 14.5, lanzamiento: 6, proa: 0.3, popa: 0.06, espejo: 0.95, llenado: 2.3,
    redondez: 1.5, ensanche: 0.96, franja: 1.3, borde: 0}, e);
  const zc = 16.5;
  const contorno: [number, number][] = [[-6, 115], [6, 115], [12, 108], [16, 92], [16, -110], [14, -115], [-14, -115], [-16, -110], [-16, 92],
    [-12, 108]];
  const corto = numero.replace(/\D/g, '');
  const v = cubiertaVuelo(g, k, c, clave, contorno, zc, 1.8, (p) => {
    trazo(p, [[-3, -110], [-3, 92]], 'rgba(240,240,232,0.8)', 0.5, [6, 4]);
    trazo(p, [[-11, -108], [-11, 92]], 'rgba(240,240,232,0.55)', 0.35);
    for (let i = 0; i < 6; i++) tomaHeli(p, -5, -96 + i * 29, 5.4, String(i + 1));
    // Ascensores (Navantia; losbarcosdeeugenio.com): el de proa a estribor de la senda de vuelo, por delante de la
    // isla (17 × 11,2 m); el de popa en el extremo, en crujía (13,3 × 13,6 m).
    ascensor(p, 3, 18, 14.2, 35);
    ascensor(p, -6.8, -114, 6.8, -100.7);
    rotular(p, corto, -4, 80, 10);
  });
  rampa(g, v, k.sup2, (y) => anchoEn(contorno, y)[0] + 0.3, (y) => anchoEn(contorno, y)[1] - 0.3, 89, 114.5, 5.2, clave);
  numeroCasco(g, c, numero, e, 95, 4.4, 8);
  escoben(g, c, 101, 6.5, 0.8);
  puerta(g, 15, 9, V(0, -113.05, 5.6), V(0, -1, 0), '#6C7378');
  const zt = isla(g, k, 13.2, -32, 16, 7, zc, 9, 6, [-4, 12]);
  if (variante === 'esp') {
    // Mástil de celosía con el radar Lanza y la verga.
    const tope = celosia(g, k.sup, 13.2, 6, zt, 9, 3.4, 1.5, 2, 0.6);
    radarGiratorio(g, k, tope.x, tope.y, tope.z, 4.8, 2.2, 0.5, 0.6);
    mastilFino(g, k.sup, 13.2, tope.y - 1.2, tope.z, 5, 3.2);
  } else {
    // Mástil cerrado con la cúpula del radar de vigilancia y los radomos de comunicaciones.
    losa(g, k.sup, [[11.8, 9], [14.6, 9], [15.4, 7], [15.4, 2], [11, 2], [11, 7]], 8, zt, 0.6);
    esfera(g, k.blanco, 1.9, 13.2, 5.5, zt + 9.6, 1, 1, 0.9, 16);
    mastilFino(g, k.sup, 13.2, 5.5, zt + 11.2, 4, 2.6);
    for (const s of [-1, 1]) esfera(g, k.blanco, 0.9, 13.2 + s * 2.4, -2, zt + 0.9, 1, 1, 1, 10);
  }
  // Chimenea de la isla, a popa.
  caseta(g, k.sup, 6, 9.5, 6, 13.6, -20, zc + 9);
  bocaHumo(g, 4, 5.6, 13.6, -20.4, zc + 15);
  for (const [x, y, r] of [[11, 106, -0.4], [-12, -110, 2.7]] as const) patrocinador(g, k, x, y, zc - 0.5, 'phalanx', r);
  if (variante === 'esp') {
    for (const [x, y, r] of [[6, 80, 2.4], [6, 66, 2.4], [6, 52, 2.4], [6, 38, 2.4], [8, -48, 2.4], [8, -62, 2.4], [-9, -60, 0.15]] as const) {
      avion(g, 'harrier', x, y, zc, r, '#7D868C');
    }
    avion(g, 'helo', 6, -96, zc, 1.6, '#6E7A70');
    avion(g, 'helo', -5, -38, zc, 0, '#6E7A70');
  } else {
    for (const [x, y, r] of [[6, 74, 2.4], [6, 58, 2.4], [6, 40, 2.4], [-5, -9, 0], [-5, -67, 0], [8, -50, 1.6], [8, -66, 1.6], [6, -96, 1.6]] as const) {
      avion(g, 'helo', x, y, zc, r, '#6F767A');
    }
  }
  ensena(g, pais, 0, -113, zc - 3, 2.6);
  return normalizar(g, 231, {naval: true, manga: 16 / 231, proa: 0.5, popa: -0.5, metros: [230.8, 32, 50]});
};

/**
 * Portaaviones Cavour (C 550, ITA): 244 m de eslora, cubierta de 220 m × 34 m (39 m con patrocinadores) (Marina
 * Militare). Rampa de salto de 12°, isla larga a estribor con dos mástiles (EMPAR a proa y RAN-40L a popa) y dos
 * chimeneas, celdas Sylver del Aster 15 en el patrocinador de estribor (posición aproximada), dos Oto de 76 mm en
 * los patrocinadores de popa. F-35B, AV-8B y helicópteros en cubierta.
 */
const cavour = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const c = casco(g, {eslora: 244, manga: 29.1, francobordo: 14.5, lanzamiento: 9, proa: 0.32, popa: 0.07, espejo: 0.92, llenado: 2.2,
    redondez: 1.4, ensanche: 0.95, franja: 1.4, borde: 0}, e);
  const zc = 17;
  const contorno: [number, number][] = [[-7, 120], [7, 120], [13, 111], [17, 92], [20, 44], [20, -112], [17.5, -120], [-16, -120], [-18.5, -112],
    [-18.5, 52], [-15.5, 92], [-12, 111]];
  const v = cubiertaVuelo(g, k, c, 'cavour', contorno, zc, 2.0, (p) => {
    trazo(p, [[-4, -116], [-4, 94]], 'rgba(240,240,232,0.8)', 0.5, [6, 4]);
    for (const s of [-1, 1]) trazo(p, [[-4 + s * 7, -110], [-4 + s * 7, 94]], 'rgba(240,240,232,0.5)', 0.35);
    for (let i = 0; i < 5; i++) tomaHeli(p, -11, -100 + i * 34, 5, String(i + 1));
    ascensor(p, 8, -70, 20, -56);
    ascensor(p, -18.5, -36, -8, -24);
    rotular(p, numero, -4, -96, 9, 'rgba(240,240,232,0.85)', Math.PI);
  });
  rampa(g, v, k.sup2, (y) => anchoEn(contorno, y)[0] + 0.3, (y) => anchoEn(contorno, y)[1] - 0.3, 95, 119.5, 5.2, 'cavour');
  numeroCasco(g, c, numero, e, 102, 4.6, 8);
  escoben(g, c, 108, 6.6, 0.85);
  // Isla: bloque largo; mástil de proa con el EMPAR, dos chimeneas, mástil de popa con el RAN-40L.
  const xi = 15.4;
  const zt = isla(g, k, xi, -46, 30, 8, zc, 8.5, 6, [8, 27]);
  const tope = celosia(g, k.sup, xi, 17, zt, 8, 3.6, 1.6, 2, 0.4);
  radarGiratorio(g, k, tope.x, tope.y, tope.z, 3.4, 2.6, 0.4, 0.7);
  mastilFino(g, k.sup, xi, tope.y - 1.6, tope.z, 5, 3);
  for (const y of [-2, -14]) {
    caseta(g, k.sup, 5.6, 8, 6.5, xi, y, zc + 8.5);
    bocaHumo(g, 3.6, 4.4, xi, y - 0.3, zc + 15);
  }
  const zp = zc + 8.5;
  losa(g, k.sup, [[xi - 2.2, -26], [xi + 2.2, -26], [xi + 3, -28], [xi + 3, -38], [xi - 3, -38], [xi - 3, -28]], 7, zp, 0.6);
  radarGiratorio(g, k, xi, -32, zp + 7, 7.4, 2.4, 0.9, 0.6);
  // Celdas Sylver en el patrocinador de estribor y los Oto de popa.
  bloque(g, k.sup2, 6, 13, 1.2, 17, 66, zc - 1.2, 0.2);
  vls(g, 17, 66, zc + 0.05, 8, 4, 1.25);
  for (const [x, y, r] of [[17, -116, -2.5], [-16, -116, 2.5]] as const) {
    bloque(g, k.sup2, 6, 7, 1.4, x, y, zc - 1.6, 0.2);
    canon(g, k.sup, x, y, zc - 0.2, 2.8, 3.8, 1.8, 4.4, 0.1, 'oto').rotation.z = r;
  }
  for (const [x, y, r] of [[8, 72, 2.4], [8, 58, 2.4], [8, 44, 2.4]] as const) avion(g, 'f35', x, y, zc, r, '#6E757A');
  for (const [x, y, r] of [[-10, -54, 0.2], [-10, -68, 0.2]] as const) avion(g, 'harrier', x, y, zc, r, '#7D868C');
  avion(g, 'helo', 8, -92, zc, 1.6, '#6E7A70');
  avion(g, 'helo', -11, 12, zc, 0, '#6E7A70');
  ensena(g, pais, 0, -118, zc - 3, 2.8);
  return normalizar(g, 244, {naval: true, manga: 19.5 / 244, proa: 0.5, popa: -0.5, metros: [244, 39, 52]});
};

/**
 * Portaaviones HTMS Chakri Naruebet (911, THA, construido por Bazán en Ferrol): 182,65 m × 22,5 m de casco y
 * cubierta de 174,6 m × 27,5 m (Real Armada Tailandesa). Rampa de salto de 12°, isla a estribor con mástil y
 * chimenea, helicópteros S-70B en cubierta (los AV-8S se retiraron en 2006).
 */
const chakri = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 182.65;
  const c = casco(g, {eslora: L, manga: 22.5, francobordo: 12, lanzamiento: 7, proa: 0.34, popa: 0.07, espejo: 0.9, llenado: 2.1,
    redondez: 1.35, ensanche: 0.94, franja: 1.2, borde: 0}, e);
  const zc = 14.4;
  const contorno: [number, number][] = [[-6, 89], [6, 89], [11, 83], [13.5, 62], [14, -82], [12, -88], [-12, -88], [-13.5, -82], [-13.5, 62],
    [-11, 83]];
  const v = cubiertaVuelo(g, k, c, 'chakri', contorno, zc, 1.8, (p) => {
    trazo(p, [[-3, -84], [-3, 66]], 'rgba(240,240,232,0.8)', 0.5, [6, 4]);
    for (let i = 0; i < 5; i++) tomaHeli(p, -4, -66 + i * 28, 5, String(i + 1));
    // Dos ascensores de 13,5 × 13,5 m (navypedia): uno en crujía por delante de la isla, con la grúa a su estribor
    // (globalsecurity.org), y el otro en el borde de popa, como en el Príncipe de Asturias del que deriva.
    ascensor(p, -6.75, 24, 6.75, 37.5);
    ascensor(p, -6.75, -87.5, 6.75, -74);
    rotular(p, numero, -3, 58, 7, 'rgba(240,240,232,0.85)', Math.PI);
  });
  rampa(g, v, k.sup2, (y) => anchoEn(contorno, y)[0] + 0.3, (y) => anchoEn(contorno, y)[1] - 0.3, 66, 88.5, 4.4, 'chakri');
  numeroCasco(g, c, numero, e, 72, 4, 7);
  escoben(g, c, 78, 6, 0.75);
  const xi = 11;
  const zt = isla(g, k, xi, -30, 6, 6, zc, 7.5, 5.5, [-14, 3]);
  const tope = celosia(g, k.sup, xi, -2, zt, 8, 3, 1.4, 2, 0.5);
  radarGiratorio(g, k, tope.x, tope.y, tope.z, 4.2, 1.6, 0.5, 0.5);
  mastilFino(g, k.sup, xi, tope.y - 1.2, tope.z, 4.5, 2.8);
  caseta(g, k.sup, 5, 9, 6, xi + 0.3, -21, zc + 7.5);
  bocaHumo(g, 3.2, 5.2, xi + 0.3, -21.4, zc + 13.5);
  for (const [x, y, r] of [[10, -86, -2.6], [-10, -86, 2.6]] as const) patrocinador(g, k, x, y, zc - 0.4, 'phalanx', r);
  for (const [x, y, r] of [[5, 54, 2.4], [5, 40, 2.4], [5, 26, 2.4], [-4, 18, 0], [-4, -38, 0], [6, -60, 1.6]] as const) avion(g, 'helo', x, y, zc, r, '#7B8580');
  ensena(g, pais, 0, -87, zc - 2.5, 2.2);
  return normalizar(g, L, {naval: true, manga: 14 / L, proa: 0.5, popa: -0.5, metros: [L, 27.5, 42]});
};

/**
 * Buque de asalto Gamal Abdel Nasser (clase Mistral, EGY, de astillero francés): 199 m × 32 m (Naval Group).
 * Cubierta corrida sin rampa con seis tomas, isla adelantada a estribor con el puente y el mástil del radar 3D,
 * proa alta y redonda, compuerta del dique a popa. Helicópteros (Ka-52K/NH90) en cubierta. Francia usa tres iguales.
 */
const mistral = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 199;
  const c = casco(g, {eslora: L, manga: 32, francobordo: 15.5, lanzamiento: 3, proa: 0.24, popa: 0.05, espejo: 0.96, llenado: 2.5,
    redondez: 1.9, ensanche: 0.97, franja: 1.3, borde: 0}, e);
  const zc = 17.5;
  const contorno: [number, number][] = [[-8, 99.5], [8, 99.5], [13.5, 95], [16, 84], [16, -99], [-16, -99], [-16, 84], [-13.5, 95]];
  cubiertaVuelo(g, k, c, 'mistral', contorno, zc, 1.8, (p) => {
    trazo(p, [[-3, -96], [-3, 92]], 'rgba(240,240,232,0.8)', 0.5, [6, 4]);
    for (let i = 0; i < 6; i++) tomaHeli(p, -5, -76 + i * 30, 5.6, String(i + 1));
    // Ascensores (13 t los dos): el principal en la popa, en crujía (≈ 225 m²), y el auxiliar en cubierta justo a
    // popa de la isla (≈ 120 m²) (seaforces.org, globalsecurity.org); la banda del auxiliar no está clara en las
    // fuentes: se deja a estribor, en la vertical de la isla.
    ascensor(p, -7.5, -98.5, 7.5, -84);
    ascensor(p, 4.5, -11, 15.5, 0);
    rotular(p, numero.replace(/\D/g, ''), -4, 86, 7);
  });
  numeroCasco(g, c, numero, e, 82, 4.2, 9);
  escoben(g, c, 88, 7, 0.85);
  puerta(g, 15, 9, V(0, -L / 2 + 0.45, 5.6), V(0, -1, 0), '#6C7378');
  const zt = isla(g, k, 12.4, 2, 46, 7, zc, 8.5, 6, [26, 43]);
  const pm: [number, number][] = [[11, 38], [13.8, 38], [14.6, 36], [14.6, 31], [10.2, 31], [10.2, 36]];
  losa(g, k.sup, pm, 7.5, zt, 0.55);
  radarGiratorio(g, k, 12.4, 34.5, zt + 7.5, 3.6, 2.2, 0.4, 0.6);
  mastilFino(g, k.sup, 12.4, 33, zt + 7.5, 5, 3);
  caseta(g, k.sup, 5.6, 8, 5, 12.8, 10, zc + 8.5);
  bocaHumo(g, 3.6, 4.6, 12.8, 9.6, zc + 13.5);
  // Simbad (dos Mistral antiaéreos) en un patrocinador a proa y otro a popa.
  for (const [x, y] of [[12, 94], [-12, -96]] as const) {
    bloque(g, k.sup2, 4, 4.4, 1.2, x, y, zc - 1.2, 0.2);
    cilindro(g, k.sup, 0.5, 0.4, 1.3, x, y, zc, 8);
    for (const s of [-1, 1]) revolucion(g, k.blanco, [[-0.9, 0.0001], [-0.88, 0.1], [0.9, 0.1], [0.91, 0.0001]], 8, x + s * 0.45, y, zc + 1.4);
  }
  for (const [x, y, r] of [[5, 78, 2.4], [5, 64, 2.4], [-5, 14, 0], [-5, -46, 0], [7, -24, 1.6], [7, -40, 1.6], [7, -56, 1.6]] as const) {
    avion(g, 'helo', x, y, zc, r, '#7C8578');
  }
  ensena(g, pais, 0, -98, zc - 3, 2.4);
  return normalizar(g, L, {naval: true, manga: 16 / L, proa: 0.5, popa: -0.5, metros: [L, 32, 46]});
};

// ── Submarinos ──────────────────────────────────────────────────────────────────────

/** Radio del casco de presión a la altura y (interpolando el perfil [y, r]). */
const radioEn = (perfil: [number, number][], y: number) => {
  for (let i = 1; i < perfil.length; i++) {
    const [y0, r0] = perfil[i - 1];
    const [y1, r1] = perfil[i];
    if ((y >= y0 && y <= y1) || (y <= y0 && y >= y1)) return y1 === y0 ? r1 : r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return 0;
};

type CfgSub = {
  /** Eslora, radio (media manga), afinado de proa y de popa (fracción de eslora), radio de la punta de cola (fracción de R). */
  L: number; R: number; proa: number; popa: number; punta: number;
  /** Negro del casco y repeticiones de las losetas [alrededor, a lo largo]. */
  color: string; rep: [number, number];
  /** Vela: proa en y, largo, ancho y alto sobre el lomo; planos de la vela (envergadura a cada lado, 0 = sin ellos). */
  vela: {y: number; largo: number; ancho: number; alto: number; planos: number};
  /** Planos de proa retráctiles (envergadura a cada lado), si los lleva en el casco. */
  planosProa?: number;
  /** Timones en cruz o en X; aletas verticales en las puntas de los planos horizontales (Ohio). */
  cola: 'cruz' | 'x'; aletas?: boolean;
  propulsor: 'helice' | 'tobera'; palas?: number;
  /** Joroba de los tubos de misiles balísticos: de y0 a y1, alto sobre el lomo, filas de tubos (dos columnas). */
  joroba?: {y0: number; y1: number; alto: number; filas: number};
  /** Tapas de celdas verticales (KSS-III, Columbia corto): centro y, filas × columnas. */
  celdas?: {y: number; filas: number; cols: number};
  numero?: string | null;
  metros: [number, number, number];
};

/**
 * Submarino de revolución: casco con losetas anecoicas, vela de perfil NACA con o sin planos, joroba de los tubos de
 * misiles si es lanzamisiles, cola en cruz o en X (rasgo de los diseños suecos, japoneses, españoles y del Columbia),
 * hélice de palas o tobera, número blanco en la vela si la marina lo pinta y la bandera en el mástil.
 */
const submarinoCfg = (pais: string, f: CfgSub) => {
  const g = new THREE.Group();
  const {L, R} = f;
  const zc = -R * 0.5;
  const m = anecoico(f.color, f.rep);
  const perfilC = perfilSub(L, R, f.proa, f.popa, f.punta);
  revolucion(g, m, perfilC, 30, 0, 0, zc);
  // Espuma donde el casco corta el agua (el eje va medio radio bajo la flotación) y una estela corta.
  const corte = (y: number) => Math.sqrt(Math.max(0, radioEn(perfilC, y) ** 2 - (R * 0.5) ** 2));
  let yc0 = -L / 2;
  while (corte(yc0) < R * 0.25 && yc0 < 0) yc0 += L * 0.01;
  let yc1 = L / 2;
  while (corte(yc1) < R * 0.1 && yc1 > 0) yc1 -= L * 0.005;
  espuma(g, corte, yc0, yc1, 0.35, corte(yc0));
  const zt = zc + R;
  const v = f.vela;
  vela(g, m, v.y, v.largo, v.ancho, zt - 0.8, v.alto + 0.8);
  if (v.planos > 0) {
    const yp = v.y - v.largo * 0.16;
    const cu = Math.min(3.6, v.largo * 0.28);
    plano(g, m, [[0, yp], [v.ancho / 2 + v.planos, yp - cu * 0.3], [v.ancho / 2 + v.planos, yp - cu * 0.95], [0, yp - cu]], 0.38, zt + v.alto * 0.62);
  }
  mastilesVela(g, v.y - v.largo * 0.32, zt + v.alto, R < 2.5 ? 2 : 4, Math.min(1, R / 3.2));
  lomo(g, -L * 0.3, L * 0.36, zt - 0.04, Math.min(2.6, R * 0.42));
  if (f.planosProa) {
    const yb = L / 2 - L * 0.1;
    const rb = radioEn(perfilC, yb);
    plano(g, m, [[0, yb + 0.6], [rb + f.planosProa, yb - 0.4], [rb + f.planosProa, yb - 1.8], [0, yb - 2.2]], 0.3, zc + R * 0.42);
  }
  if (f.joroba) {
    const {y0, y1, alto, filas} = f.joroba;
    const a = Math.max(2.6, R * 0.62);
    const j = revolucion(g, m, [[y0, 0.0001], [y0 + 4, a * 0.78], [y0 + 9, a], [y1 - 9, a], [y1 - 4, a * 0.78], [y1, 0.0001]], 20, 0, 0, zt - a + alto);
    j.scale.set(1.1, 1, 0.9);
    calco(g, texTubos(filas, 2), a * 1.5, y1 - y0 - 12, 0, (y0 + y1) / 2, zt + alto * 0.9 + 0.02);
  }
  if (f.celdas) calco(g, texTubos(f.celdas.filas, f.celdas.cols), f.celdas.cols * 1.5, f.celdas.filas * 1.5, 0, f.celdas.y, zt + 0.04);
  // Cola: superficies con la raíz dentro del casco cónico.
  const yF = -L / 2 + L * 0.13;
  const yT = -L / 2 + L * 0.045;
  const cu = yF - yT;
  const rF = radioEn(perfilC, yF);
  const rT = radioEn(perfilC, yT);
  const span = R * 1.05;
  const aletaCola = (h: THREE.Object3D) => aleta(h, m, [[yF, rF * 0.55], [yT, rT * 0.55], [yT, rT + span], [yF - cu * 0.42, rT + span]], 0.5);
  if (f.cola === 'cruz') {
    plano(g, m, [[0, yF], [rT + span, yF - cu * 0.42], [rT + span, yT], [0, yT]], 0.5, zc);
    for (const a of [0, Math.PI]) {
      const h = new THREE.Group();
      h.position.z = zc;
      h.rotation.y = a;
      g.add(h);
      aletaCola(h);
    }
    if (f.aletas) {
      for (const s of [-1, 1]) aleta(g, m, [[yF - cu * 0.42, zc - 1.6], [yT, zc - 1.6], [yT, zc + 1.6], [yF - cu * 0.42, zc + 1.6]], 0.35, s * (rT + span));
    }
  } else {
    for (const a of [Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4]) {
      const h = new THREE.Group();
      h.position.z = zc;
      h.rotation.y = a;
      g.add(h);
      aletaCola(h);
    }
  }
  if (f.propulsor === 'tobera') tobera(g, std('#2B2E30', 0.5, 0.3), -L / 2 - R * 0.55, zc, R * 0.42, R * 0.95);
  else helice(g, -L / 2 - R * 0.12, zc, R * 0.5, f.palas ?? 7);
  if (f.numero) {
    const e = esquema(pais);
    const largo = Math.min(v.largo * 0.4, 0.9 * f.numero.length + 0.6);
    for (const s of [-1, 1]) {
      const o = fina(panel(g, matNumero(f.numero, {...e, num: '#ECEDE8', sombra: null}), largo, (largo * 96) / (64 * Math.max(2, f.numero.length)),
        0.01, V(s * (v.ancho / 2 + 0.03), v.y - v.largo * 0.3, zt + v.alto * 0.3), V(s, 0, 0)));
      o.userData.sinAO = true;
    }
  }
  topeVela(g, pais, v.y - v.largo * 0.62, zt + v.alto, Math.max(1.1, R * 0.36));
  return normalizar(g, L, {naval: true, manga: R / L, proa: 0.5, popa: -0.5, sub: true, metros: f.metros});
};

// ── Lanchas y drones de superficie ──────────────────────────────────────────────────

/**
 * Lancha rápida de la Guardia Revolucionaria (tipo Zolfaghar / Peykaap: ~17 m × 3,6 m, cifras aproximadas): casco
 * de planeo, cabina baja con su parabrisas, dos tubos de misiles antibuque a popa y una ametralladora a proa.
 */
const lancha = (g: THREE.Object3D, k: Kit, pais: string, x: number, y: number, giro: number) => {
  const b = new THREE.Group();
  b.position.set(x, y, 0);
  b.rotation.z = giro;
  g.add(b);
  const c = casco(b, {eslora: 17, manga: 3.6, francobordo: 1.3, arrufo: 0.35, lanzamiento: 1.8, proa: 0.48, popa: 0.03, espejo: 0.96,
    llenado: 1.5, redondez: 1.0, ensanche: 0.88, franja: 0.18, calado: 0.5, borde: 0.1}, k.e);
  const z = c.altura(1);
  perfil(b, k.sup, [[-2.4, 0], [3.4, 0], [4.4, 0.9], [3.6, 1.5], [-1.6, 1.5], [-2.4, 1.1]], 2.3, 0, 0, z, 0.1);
  cristalera(b, 2, 0.5, V(0, 4.0, z + 1.2), V(0, 0.75, 0.66), 3, '#3A3F44');
  for (const s of [-1, 1]) {
    revolucion(b, k.oscuro, [[-6.8, 0.0001], [-6.78, 0.24], [-3.4, 0.24], [-3.38, 0.0001]], 10, s * 0.95, 0, c.altura(-5) + 0.4).rotation.x = 0.1;
    caja(b, k.metal, 0.2, 0.3, 0.4, s * 0.95, -4.6, c.altura(-5));
  }
  cilindro(b, k.metal, 0.22, 0.18, 0.7, 0, 6, c.altura(6), 8);
  barra(b, k.metal, V(0, 6, c.altura(6) + 0.6), V(0, 7.4, c.altura(6) + 0.75), 0.05);
  fina(cilindro(b, k.metal, 0.05, 0.03, 1.4, 0, -1.4, z + 1.5, 4));
  ensena(b, pais, 0, -8.2, c.altura(-8.2), 0.8);
};

// ── Buques que faltaban al arsenal por país, tanda 4 (Baynunah, Choe Hyon) ─────────────────────

/**
 * Corbeta clase Baynunah (ARE, P171 Baynunah; CMN / Abu Dhabi Ship Building, seis unidades 2011-2017): 71,3 m × 11 m
 * (ficha de CMN / Wikipedia «Baynunah-class corvette»). Casco corto y ancho con castillo corrido: Oto Melara de 76 mm
 * Super Rapido a proa con las ocho celdas Mk 56 de ESSM justo detrás, superestructura de proa con el puente y el mástil
 * integrado de caras planas con el Sea Giraffe AMB arriba, chimenea baja, dos lanzadores dobles de MM40 Exocet Block 3
 * cruzados en el combés, el RAM Mk 49 sobre el hangar y la cubierta de vuelo del helicóptero ligero a popa. Alturas de
 * superestructura estimadas sobre fotografías (±10 %). Pintura: gris claro de la marina emiratí.
 */
const baynunah = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 71.3;
  const c = casco(g, {eslora: L, manga: 11, francobordo: 4.6, arrufo: 1.9, lanzamiento: 4.4, proa: 0.42, popa: 0.13, espejo: 0.86,
    llenado: 1.85, redondez: 1.2, ensanche: 0.88, franja: 0.7}, e);
  escoben(g, c, 30, 3.9, 0.4);
  numeroCasco(g, c, numero, e, 26, 2.2);
  canon(g, k.sup, 0, 23.5, c.altura(23.5), 2.6, 3.6, 1.6, 4.0, 0.08, 'oto');
  vls(g, 0, 18.4, c.altura(18.4) + 0.3, 2, 4, 0.9);
  const z0 = c.altura(9);
  losa(g, k.sup, [[2.4, 16.4], [4.6, 14.2], [4.6, 1], [-4.6, 1], [-4.6, 14.2], [-2.4, 16.4]], 2.6, z0, 0.9);
  const zb = z0 + 2.6;
  puente(g, k, [[2.0, 15.2], [3.9, 13.3], [3.9, 8.5], [-3.9, 8.5], [-3.9, 13.3], [-2.0, 15.2]], 2.4, zb, 4.6, 12.5);
  // Mástil integrado: tronco de pirámide de caras planas con los paneles del IFF y el Sea Giraffe AMB en su tope.
  const pm: [number, number][] = [[1.6, 8], [2.6, 7], [2.6, 3.2], [1.6, 2.2], [-1.6, 2.2], [-2.6, 3.2], [-2.6, 7], [-1.6, 8]];
  losa(g, k.sup, pm, 6.2, zb, 0.55);
  for (const i of [0, 7]) {
    const {p, n} = caraLosa(pm, i, 6.2, 0.55, 0.45);
    aesa(g, 0.8, 0.9, p.add(V(0, 0, zb)), n, 0.12);
  }
  radarGiratorio(g, k, 0, 5.1, zb + 6.2, 3.2, 1.3, 0.6, 0.4);
  mastilFino(g, k.sup, 0, 4.2, zb + 6.2, 3.6, 2.0);
  // Combés: caseta baja, chimenea y los Exocet cruzados.
  caseta(g, k.sup, 7.8, 12, 2.2, 0, -5, c.altura(-5));
  chimenea(g, k, 4.6, 4.4, 3.0, 0, -3.2, c.altura(-3.2) + 2.2);
  lanzadores(g, std('#8E959A', 0.6, 0.2), -9.2, c.altura(-9.2) + 2.3, 2, 5.0, 0.42);
  botes(g, k, c, 1.8, c.altura(1.8) + 1.8, 5);
  // Hangar del helicóptero con el RAM encima, mirando a popa; cubierta de vuelo hasta el espejo.
  const zh = hangar(g, k, c, 8.2, -21.5, -12.2, 4.0);
  ciws(g, k.sup, 0, -14.5, zh, 'ram', Math.PI);
  popa(g, c, pais, -21.5, 18, 1.6);
  return normalizar(g, L, {naval: true, manga: 11 / 2 / L, proa: 0.5, popa: -0.5, metros: [L, 11, 22]});
};

/**
 * Destructor Choe Hyon (PRK, casco 51; botado en Nampo en abril de 2025; el segundo, Kang Kon, en Chongjin). ≈ 144 m ×
 * ≈ 17,5 m y ≈ 5.000 t según las estimaciones de 38 North y CSIS sobre las fotos de KCNA (Wikipedia «Choe Hyon-class
 * destroyer»; Corea del Norte no publica cotas). Lo que lo distingue: castillo largo con el cañón de 127 mm muy a proa y
 * un gran bloque de celdas verticales detrás, superestructura de proa maciza con las cuatro caras planas del radar en
 * un mástil piramidal y dos montajes tipo Pantsir-M a sus lados, chimenea única cuadrada, más celdas en el combés y a
 * popa, montajes de 30 mm y la cubierta de vuelo con hangar. Alturas y reparto de celdas estimados sobre las fotos
 * (±10 %). Pintura: gris azulado oscuro de la marina norcoreana.
 */
const choeHyon = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 144;
  const c = casco(g, {eslora: L, manga: 17.5, francobordo: 6.8, arrufo: 3.2, lanzamiento: 8, proa: 0.43, popa: 0.11, espejo: 0.82,
    llenado: 1.85, redondez: 1.15, ensanche: 0.88, franja: 1.0}, e);
  escoben(g, c, 61, 6.2, 0.6);
  numeroCasco(g, c, numero, e, 54, 3.4);
  canon(g, k.sup, 0, 50, c.altura(50), 3.4, 4.6, 2.1, 5.6, 0.12, 'sigilo');
  // Gran bloque de celdas de proa (lo que más llama la atención en las fotos de KCNA).
  vls(g, 0, 40.5, c.altura(40.5) + 0.35, 3, 8, 1.45);
  vls(g, 0, 34.5, c.altura(34.5) + 0.35, 2, 8, 1.75);
  const z0 = c.altura(12);
  const p1: [number, number][] = [[4.2, 29], [8.0, 25.4], [8.0, 1], [-8.0, 1], [-8.0, 25.4], [-4.2, 29]];
  losa(g, k.sup, p1, 8.0, z0, 0.9);
  const zb = z0 + 8.0;
  puente(g, k, [[3.4, 26.4], [6.4, 23.6], [6.4, 15], [-6.4, 15], [-6.4, 23.6], [-3.4, 26.4]], 3.2, zb, 7.4, 21);
  // Montajes tipo Pantsir-M a los costados del bloque de proa.
  for (const s of [-1, 1]) {
    bloque(g, k.sup, 2.6, 2.8, 1.0, s * 6.3, 10, zb, 0.2);
    ciws(g, k.sup, s * 6.3, 10, zb + 1.0, 'ak630', s * 0.9);
  }
  // Mástil piramidal con las cuatro caras del radar en los chaflanes, anillo de antenas, tope y mástil fino.
  const pm: [number, number][] = [[3.0, 14.4], [5.0, 12.4], [5.0, 5.6], [3.0, 3.6], [-3.0, 3.6], [-5.0, 5.6], [-5.0, 12.4], [-3.0, 14.4]];
  losa(g, k.sup, pm, 12, zb, 0.55);
  for (const i of [1, 3, 5, 7]) {
    const {p, n} = caraLosa(pm, i, 12, 0.55, 0.55);
    aesa(g, 2.9, 3.4, p.add(V(0, 0, zb)), n, 0.25);
  }
  cilindro(g, k.sup, 1.8, 1.6, 2.4, 0, 9, zb + 12, 12);
  cilindro(g, std('#C9CDD0', 0.5, 0.15), 1.6, 1.6, 1.0, 0, 9, zb + 14.4, 16);
  esfera(g, k.blanco, 0.9, 0, 9, zb + 16.3, 1, 1, 1, 12);
  mastilFino(g, k.sup, 0, 9, zb + 17.2, 6, 3.8);
  // Combés: caseta, chimenea única, celdas del centro, antibuque cruzados y botes.
  caseta(g, k.sup, 15, 26, 3, 0, -9, c.altura(-9));
  chimenea(g, k, 8.6, 9, 7.6, 0, -6, c.altura(-6) + 3);
  vls(g, 0, -16, c.altura(-16) + 3.35, 2, 6, 1.45);
  lanzadores(g, std('#7E868B', 0.6, 0.25), -24, c.altura(-24) + 0.3, 4, 6.0, 0.4);
  botes(g, k, c, 1, c.altura(1) + 3.6, 7);
  // Celdas de popa, hangar con dos montajes de 30 mm encima y la cubierta de vuelo.
  vls(g, 0, -30.5, c.altura(-30.5) + 0.35, 2, 8, 1.45);
  const zh = hangar(g, k, c, 15, -52, -35, 6.2);
  for (const s of [-1, 1]) ciws(g, k.sup, s * 5, -37.5, zh, 'ak630', s * 2.3);
  cupula(g, k.blanco, 1.0, 0, -41, zh, 12);
  popa(g, c, pais, -52, 46, 2.4);
  return normalizar(g, L, {naval: true, manga: 17.5 / 2 / L, proa: 0.5, popa: -0.5, metros: [L, 17.5, 44]});
};

/** Enjambre de lanchas rápidas del CGRI (IRN): ocho en dos cuñas escalonadas (formación ilustrativa). */
const enjambre = (pais: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const pos: [number, number][] = [[0, 34], [-12, 20], [12, 20], [-24, 6], [24, 6], [-6, -10], [6, -10], [0, -26]];
  const r = azar(19);
  for (const [x, y] of pos) lancha(g, k, pais, x, y, (r() - 0.5) * 0.12);
  return normalizar(g, 77, {naval: true, manga: 28 / 77, proa: 0.5, popa: -0.5, metros: [77, 56, 4]});
};

/**
 * Dron naval Magura V5 (UKR): 5,5 m × 1,5 m, ~0,6 m de francobordo (cifras publicadas por la inteligencia militar
 * ucraniana; aproximadas). Casco bajo de planeo gris oscuro, joroba con la carga, mástil corto con la cámara y la
 * antena, tobera de chorro a popa y una franja azul y amarilla pequeña.
 */
const magura = (pais: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = 5.5;
  const c = casco(g, {eslora: L, manga: 1.5, francobordo: 0.42, arrufo: 0.12, lanzamiento: 0.7, proa: 0.5, popa: 0.03, espejo: 0.95,
    llenado: 1.45, redondez: 1.0, ensanche: 0.9, franja: 0.06, calado: 0.22, borde: 0.04}, e);
  const z = c.altura(0);
  // Joroba de la carga: perfil bajo que se estrecha a proa (más estrecha que la cubierta, con su bisel).
  perfil(g, k.sup, [[-2.3, 0], [0.6, 0], [1.3, 0.1], [0.8, 0.22], [-1.9, 0.22], [-2.3, 0.14]], 0.78, 0, 0, z - 0.02, 0.06);
  cilindro(g, k.oscuro, 0.05, 0.045, 0.3, 0, 0.6, z + 0.2, 8);
  esfera(g, k.negro, 0.07, 0, 0.62, z + 0.54, 1, 1, 1, 10);
  fina(cilindro(g, k.metal, 0.01, 0.007, 0.45, 0.1, 0.45, z + 0.2, 4));
  cilindro(g, std('#D8DAD6', 0.5, 0.1), 0.13, 0.13, 0.035, 0, -0.9, z + 0.2, 14);
  revolucion(g, k.negro, [[-0.25, 0.0001], [-0.24, 0.12], [0.2, 0.15], [0.21, 0.0001]], 10, 0, -L / 2 - 0.08, 0.05);
  const franja = lienzo(`franja|${pais}`, 64, 32, (cx, w, h) => dibujarEnsena(cx, pais, w, h));
  for (const s of [-1, 1]) {
    const {x, n} = c.costado(1.2, 0.3);
    fina(panel(g, mat(`franja|${pais}`, () => new THREE.MeshStandardMaterial({map: franja, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2})),
      0.2, 0.13, 0.005, V(s * (x + 0.01), 1.2, 0.3), V(s * n.x, n.y, n.z))).userData.sinAO = true;
  }
  return normalizar(g, L, {naval: true, manga: 0.75 / L, proa: 0.5, popa: -0.5, metros: [L, 1.5, 1.2]});
};

// ── Catálogo ────────────────────────────────────────────────────────────────────

const sub = (clave: string, origen: string, usuarios: string[], f: (pais: string) => CfgSub) =>
  nueva(clave, origen, usuarios, (p) => submarinoCfg(p, f(p)));

export const ARMAS_NAVALES_PAISES: Record<string, Arma> = {
  // EE. UU.
  'arleigh-burke-iii': {nombre: 'Arleigh Burke Flight III (destructor)', tipo: 'buque', origen: 'USA', paises: ['USA'], metros: [155.3, 20.1, 48],
    crear: nueva('arleigh-burke-iii', 'USA', ['USA'], (p) => burke3(p, '125'))},
  ford: {nombre: 'USS Gerald R. Ford (portaaviones)', tipo: 'buque', origen: 'USA', paises: ['USA'], metros: [337, 78, 62],
    crear: nueva('ford', 'USA', ['USA'], (p) => ford(p, '78'))},
  ohio: {nombre: 'Clase Ohio (submarino nuclear lanzamisiles)', tipo: 'submarino', origen: 'USA', paises: ['USA'], metros: [170.7, 12.8, 14],
    crear: sub('ohio', 'USA', ['USA'], () => ({L: 170.7, R: 6.4, proa: 0.11, popa: 0.24, punta: 0.1, color: '#1F2224', rep: [20, 70],
      vela: {y: 52, largo: 13.5, ancho: 3.4, alto: 8.6, planos: 5.6}, cola: 'cruz', aletas: true, propulsor: 'helice', palas: 7,
      joroba: {y0: -36, y1: 40, alto: 1.6, filas: 12}, metros: [170.7, 12.8, 14]}))},
  columbia: {nombre: 'Clase Columbia (submarino nuclear lanzamisiles)', tipo: 'submarino', origen: 'USA', paises: ['USA'], metros: [171, 13.1, 14],
    crear: sub('columbia', 'USA', ['USA'], () => ({L: 171, R: 6.55, proa: 0.11, popa: 0.25, punta: 0.3, color: '#1E2123', rep: [20, 70],
      vela: {y: 50, largo: 14, ancho: 3.5, alto: 8.4, planos: 5.4}, cola: 'x', propulsor: 'tobera',
      joroba: {y0: -14, y1: 38, alto: 1.4, filas: 8}, metros: [171, 13.1, 14]}))},
  // India
  visakhapatnam: {nombre: 'Visakhapatnam / Kolkata (destructor)', tipo: 'buque', origen: 'IND', paises: ['IND'], metros: [163, 17.4, 45],
    crear: nueva('visakhapatnam', 'IND', ['IND'], (p) => visakhapatnam(p, 'D66'))},
  arihant: {nombre: 'INS Arihant (submarino nuclear lanzamisiles)', tipo: 'submarino', origen: 'IND', paises: ['IND'], metros: [111.6, 11, 12],
    crear: sub('arihant', 'IND', ['IND'], () => ({L: 111.6, R: 5.5, proa: 0.13, popa: 0.27, punta: 0.1, color: '#25292B', rep: [16, 46],
      vela: {y: 33, largo: 12.5, ancho: 3.2, alto: 7, planos: 4.4}, cola: 'cruz', propulsor: 'helice', palas: 7,
      joroba: {y0: -6, y1: 20, alto: 1.8, filas: 2}, metros: [111.6, 11, 12]}))},
  // Pakistán
  tughril: {nombre: 'PNS Tughril, Type 054A/P (fragata)', tipo: 'buque', origen: 'CHN', paises: ['PAK'], metros: [134.1, 16, 38],
    crear: nueva('tughril', 'CHN', ['PAK'], (p) => tughril(p, '261'))},
  // Brasil
  tamandare: {nombre: 'Tamandaré, MEKO A-100 (fragata)', tipo: 'buque', origen: 'BRA', paises: ['BRA'], metros: [107.2, 15.95, 32],
    crear: nueva('tamandare', 'BRA', ['BRA'], (p) => tamandare(p, 'F200'))},
  riachuelo: {nombre: 'Riachuelo, Scorpène (submarino convencional)', tipo: 'submarino', origen: 'FRA', paises: ['BRA', 'IND', 'CHL', 'MYS'],
    metros: [71.6, 6.2, 11],
    crear: sub('riachuelo', 'FRA', ['BRA', 'IND', 'CHL', 'MYS'], (p) => ({L: 71.6, R: 3.1, proa: 0.13, popa: 0.28, punta: 0.12, color: '#2A2E30',
      rep: [10, 30], vela: {y: 15, largo: 9, ancho: 2.4, alto: 5.4, planos: 0}, planosProa: 2.6, cola: 'cruz', propulsor: 'helice', palas: 7,
      numero: numero({BRA: 'S40', IND: 'S21'}, p, '') || null, metros: [71.6, 6.2, 11]}))},
  // España
  'juan-carlos-i': {nombre: 'Juan Carlos I (buque de proyección estratégica)', tipo: 'buque', origen: 'ESP', paises: ['ESP'], metros: [230.8, 32, 50],
    crear: nueva('juan-carlos-i', 'ESP', ['ESP'], (p) => bpe(p, 'L61', 'esp'))},
  'alvaro-de-bazan': {nombre: 'Álvaro de Bazán F-100 (fragata Aegis)', tipo: 'buque', origen: 'ESP', paises: ['ESP'], metros: [146.7, 18.6, 48],
    crear: nueva('alvaro-de-bazan', 'ESP', ['ESP'], (p) => f100(p, 'F101'))},
  's-80': {nombre: 'S-80 Isaac Peral (submarino convencional)', tipo: 'submarino', origen: 'ESP', paises: ['ESP'], metros: [80.8, 7.3, 12],
    crear: sub('s-80', 'ESP', ['ESP'], () => ({L: 80.8, R: 3.65, proa: 0.13, popa: 0.27, punta: 0.12, color: '#2A2D2F', rep: [11, 34],
      vela: {y: 17, largo: 10, ancho: 2.6, alto: 5.8, planos: 0}, planosProa: 2.8, cola: 'x', propulsor: 'helice', palas: 7, numero: 'S-81',
      metros: [80.8, 7.3, 12]}))},
  // Italia
  cavour: {nombre: 'Cavour (portaaviones)', tipo: 'buque', origen: 'ITA', paises: ['ITA'], metros: [244, 39, 52],
    crear: nueva('cavour', 'ITA', ['ITA'], (p) => cavour(p, '550'))},
  // Australia
  'canberra-lhd': {nombre: 'HMAS Canberra (buque de asalto)', tipo: 'buque', origen: 'ESP', paises: ['AUS'], metros: [230.8, 32, 50],
    crear: nueva('canberra-lhd', 'ESP', ['AUS'], (p) => bpe(p, 'L02', 'aus'))},
  collins: {nombre: 'Clase Collins (submarino convencional)', tipo: 'submarino', origen: 'AUS', paises: ['AUS'], metros: [77.4, 7.8, 12],
    crear: sub('collins', 'AUS', ['AUS'], () => ({L: 77.4, R: 3.9, proa: 0.12, popa: 0.26, punta: 0.12, color: '#25282A', rep: [12, 32],
      vela: {y: 20, largo: 11, ancho: 2.7, alto: 5.6, planos: 0}, planosProa: 3, cola: 'x', propulsor: 'helice', palas: 7, metros: [77.4, 7.8, 12]}))},
  // Suecia
  visby: {nombre: 'Clase Visby (corbeta furtiva)', tipo: 'buque', origen: 'SWE', paises: ['SWE'], metros: [72.7, 10.4, 17],
    crear: nueva('visby', 'SWE', ['SWE'], (p) => visby(p, 'K31'))},
  gotland: {nombre: 'Clase Gotland (submarino AIP)', tipo: 'submarino', origen: 'SWE', paises: ['SWE'], metros: [60.4, 6.2, 10],
    crear: sub('gotland', 'SWE', ['SWE'], () => ({L: 60.4, R: 3.1, proa: 0.14, popa: 0.28, punta: 0.12, color: '#2C3032', rep: [10, 26],
      vela: {y: 13.5, largo: 8, ancho: 2.2, alto: 4.6, planos: 2.4}, cola: 'x', propulsor: 'helice', palas: 7, metros: [60.4, 6.2, 10]}))},
  // Taiwán
  'hai-kun': {nombre: 'Hai Kun (submarino convencional)', tipo: 'submarino', origen: 'TWN', paises: ['TWN'], metros: [70, 8, 12],
    crear: sub('hai-kun', 'TWN', ['TWN'], () => ({L: 70, R: 4, proa: 0.14, popa: 0.28, punta: 0.12, color: '#25292B', rep: [12, 30],
      vela: {y: 14, largo: 10, ancho: 2.6, alto: 5.6, planos: 0}, planosProa: 3, cola: 'x', propulsor: 'helice', palas: 7, numero: '711',
      metros: [70, 8, 12]}))},
  'tuo-chiang': {nombre: 'Tuo Chiang (corbeta catamarán)', tipo: 'buque', origen: 'TWN', paises: ['TWN'], metros: [60.4, 14, 20],
    crear: nueva('tuo-chiang', 'TWN', ['TWN'], (p) => tuoChiang(p, '618'))},
  // Egipto (y Francia)
  'gamal-abdel-nasser': {nombre: 'Gamal Abdel Nasser, clase Mistral (buque de asalto)', tipo: 'buque', origen: 'FRA', paises: ['EGY', 'FRA'],
    metros: [199, 32, 46], crear: nueva('gamal-abdel-nasser', 'FRA', ['EGY', 'FRA'], (p) => mistral(p, numero({FRA: 'L9013'}, p, '1010')))},
  // Arabia Saudí
  'al-riyadh': {nombre: 'Al Riyadh, F3000S (fragata)', tipo: 'buque', origen: 'FRA', paises: ['SAU'], metros: [133, 17.2, 38],
    crear: nueva('al-riyadh', 'FRA', ['SAU'], (p) => alRiyadh(p, '812'))},
  // Turquía
  baynunah: {nombre: 'Clase Baynunah (corbeta)', tipo: 'buque', origen: 'ARE', paises: ['ARE'], metros: [71.3, 11, 22],
    crear: nueva('baynunah', 'ARE', ['ARE'], (p) => baynunah(p, 'P171'))},
  'choe-hyon': {nombre: 'Clase Choe Hyon (destructor)', tipo: 'buque', origen: 'PRK', paises: ['PRK'], metros: [144, 17.5, 44],
    crear: nueva('choe-hyon', 'PRK', ['PRK'], (p) => choeHyon(p, '51'))},
  'milgem-ada': {nombre: 'Clase Ada, MILGEM (corbeta)', tipo: 'buque', origen: 'TUR', paises: ['TUR', 'UKR'], metros: [99.56, 14.4, 30],
    crear: nueva('milgem-ada', 'TUR', ['TUR', 'UKR'], (p) => ada(p, numero({UKR: 'F211'}, p, 'F511')))},
  // Canadá
  halifax: {nombre: 'Clase Halifax (fragata)', tipo: 'buque', origen: 'CAN', paises: ['CAN'], metros: [134.2, 16.4, 40],
    crear: nueva('halifax', 'CAN', ['CAN'], (p) => halifax(p, '330'))},
  // Vietnam
  'gepard-39': {nombre: 'Gepard 3.9 (fragata)', tipo: 'buque', origen: 'RUS', paises: ['VNM', 'RUS'], metros: [102.2, 13.1, 30],
    crear: nueva('gepard-39', 'RUS', ['VNM', 'RUS'], (p) => gepard(p, numero({RUS: '691'}, p, '011')))},
  // Indonesia
  martadinata: {nombre: 'Martadinata, SIGMA 10514 (fragata)', tipo: 'buque', origen: 'NLD', paises: ['IDN'], metros: [105.11, 14.02, 31],
    crear: nueva('martadinata', 'NLD', ['IDN'], (p) => martadinata(p, '331'))},
  // Tailandia
  'chakri-naruebet': {nombre: 'HTMS Chakri Naruebet (portaaviones ligero)', tipo: 'buque', origen: 'ESP', paises: ['THA'], metros: [182.65, 27.5, 42],
    crear: nueva('chakri-naruebet', 'ESP', ['THA'], (p) => chakri(p, '911'))},
  // Argelia (y Egipto)
  'meko-a200': {nombre: 'MEKO A-200AN (fragata)', tipo: 'buque', origen: 'DEU', paises: ['DZA', 'EGY'], metros: [121, 16.34, 34],
    crear: nueva('meko-a200', 'DEU', ['DZA', 'EGY'], (p) => mekoA200(p, numero({EGY: '1003'}, p, '910')))},
  // Japón
  taigei: {nombre: 'Clase Taigei (submarino convencional)', tipo: 'submarino', origen: 'JPN', paises: ['JPN'], metros: [84, 9.1, 13],
    crear: sub('taigei', 'JPN', ['JPN'], () => ({L: 84, R: 4.55, proa: 0.13, popa: 0.27, punta: 0.12, color: '#232628', rep: [13, 36],
      vela: {y: 23, largo: 12, ancho: 2.8, alto: 6.4, planos: 3.2}, cola: 'x', propulsor: 'helice', palas: 7, numero: '513', metros: [84, 9.1, 13]}))},
  // Corea del Sur
  'kss-iii': {nombre: 'KSS-III Dosan Ahn Changho (submarino)', tipo: 'submarino', origen: 'KOR', paises: ['KOR'], metros: [83.5, 9.6, 13],
    crear: sub('kss-iii', 'KOR', ['KOR'], () => ({L: 83.5, R: 4.8, proa: 0.13, popa: 0.27, punta: 0.12, color: '#25292B', rep: [13, 36],
      vela: {y: 22, largo: 12.5, ancho: 2.9, alto: 6.2, planos: 3.2}, cola: 'x', propulsor: 'helice', palas: 7, celdas: {y: 4, filas: 3, cols: 2},
      numero: '083', metros: [83.5, 9.6, 13]}))},
  // Israel
  dolphin: {nombre: 'Clase Dolphin (submarino convencional)', tipo: 'submarino', origen: 'DEU', paises: ['ISR'], metros: [68.6, 6.8, 11],
    crear: sub('dolphin', 'DEU', ['ISR'], () => ({L: 68.6, R: 3.4, proa: 0.13, popa: 0.28, punta: 0.12, color: '#2A2E30', rep: [10, 28],
      vela: {y: 15, largo: 9.5, ancho: 2.4, alto: 5, planos: 0}, planosProa: 2.6, cola: 'cruz', propulsor: 'helice', palas: 7,
      metros: [68.6, 6.8, 11]}))},
  // Irán
  'submarino-ghadir': {nombre: 'Clase Ghadir (minisubmarino)', tipo: 'submarino', origen: 'IRN', paises: ['IRN'], metros: [29, 2.75, 5.5],
    crear: sub('submarino-ghadir', 'IRN', ['IRN'], () => ({L: 29, R: 1.4, proa: 0.16, popa: 0.3, punta: 0.12, color: '#30353A', rep: [6, 12],
      vela: {y: 6, largo: 4.6, ancho: 1.1, alto: 2.6, planos: 0}, planosProa: 0.55, cola: 'cruz', propulsor: 'helice', palas: 5,
      metros: [29, 2.75, 5.5]}))},
  'enjambre-irgc': {nombre: 'Enjambre de lanchas rápidas del CGRI', tipo: 'buque', origen: 'IRN', paises: ['IRN'], metros: [77, 56, 4],
    crear: nueva('enjambre-irgc', 'IRN', ['IRN'], (p) => enjambre(p))},
  // Ucrania
  'magura-v5': {nombre: 'Magura V5 (dron naval)', tipo: 'buque', origen: 'UKR', paises: ['UKR'], metros: [5.5, 1.5, 1.2],
    crear: nueva('magura-v5', 'UKR', ['UKR'], (p) => magura(p))},
};

/**
 * Herramientas de este módulo para src/armas-paises-huecos.ts: casco por secciones, kit de materiales por marina,
 * equipos (cañones, VLS, CIWS, radares, mástiles), superestructuras inclinadas, cubiertas de vuelo, submarinos y
 * `nueva` (materiales nuevos por pieza y fusión de mallas). ESQUEMAS y ENSENAS_EXTRA admiten marinas nuevas.
 */
export const KIT_NAVAL = {ESQUEMAS, ENSENAS_EXTRA, esquema, kit, casco, nueva, numero, normalizar, mat, std, luz, memo, poner, fina, caja, bloque,
  tronco, losa, faldon, caraLosa, cilindro, esfera, cupula, revolucion, barra, V, planta, simetrica, perfil, panel, lienzo, azar, calco, aesa,
  numeroCasco, barandilla, amurada, escoben, herrajes, canon, vls, ciws, lanzadores, bote, mastilFino, lucesCostado, cristalera, puerta, bocaHumo,
  helipuerto, ensena, matAESA, radarGiratorio, celosia, rbu, puente, chaflan, prisma, caraPrisma, caseta, chimenea, hangar, botes, popa,
  cubiertaVuelo, rampa, avion, patrocinador, isla, anchoEn, trazo, rotular, ascensor, tomaHeli, submarinoCfg, texVLS, BLANCO_NAV, ROJO_NAV,
  VERDE_NAV};
export type CfgSubNaval = CfgSub;
export type KitNaval = Kit;
export type CascoNaval = Casco;
