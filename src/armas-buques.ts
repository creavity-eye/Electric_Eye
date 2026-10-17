// Arsenal naval por país: buques de superficie y submarinos distintivos de las marinas más activas.
// Todo procedural (Three.js), construido en metros con las medidas públicas de la clase de referencia y normalizado a
// eslora 1 (los metros, en userData.metros). Ejes como en src/modelos-reales.ts: x = estribor, y = proa, z = arriba,
// z = 0 es la flotación. El Nimitz y el Arleigh Burke ya están en modelos-reales.ts: aquí no se repiten.
// Acabado: cascos por secciones con normales suaves (abanico, arrufo, roda lanzada, espejo), franja de flotación,
// costados con juntas de chapa, regueros de óxido bajo los imbornales y mugre de la flotación; superestructuras de
// planos inclinados (sigilo) con chapa proyectada en metros; paneles de radar AESA con su rejilla de módulos, celdas
// VLS, torres de cañón facetadas, marcas de cubierta, número de costado y una bandera de popa pequeña. La pintura cambia
// con `crear(pais)` (gris de cada marina, número y bandera); la forma es la misma. Sin escudos ni logotipos.
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries, toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';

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
    case 'PRK':
      franjas(['#024FA2', '#FFFFFF', '#ED1C27', '#ED1C27', '#ED1C27', '#ED1C27', '#FFFFFF', '#024FA2']);
      disco(w * 0.34, h / 2, h * 0.2, '#FFFFFF');
      estrella(w * 0.34, h / 2, h * 0.18, '#ED1C27');
      break;
    case 'USA':
      franjas(Array.from({length: 13}, (_, i) => (i % 2 ? '#FFFFFF' : '#B22234')));
      c.fillStyle = '#3C3B6E';
      c.fillRect(0, 0, w * 0.42, h * 0.54);
      break;
    default:
      c.fillStyle = '#9AA0A4';
      c.fillRect(0, 0, w, h);
  }
};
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
};
type Casco = {
  altura: (y: number) => number;
  media: (y: number) => number;
  /** Punto del costado de estribor a la altura z en y, con su normal (para números y escobenes). */
  costado: (y: number, z: number) => {x: number; n: THREE.Vector3};
  eslora: number;
};
const completa = (f: FormaCasco) => ({arrufo: 0, lanzamiento: 0, proa: 0.35, popa: 0.12, espejo: 0.75, llenado: 2, redondez: 1.2,
  ensanche: 0.92, franja: 1, calado: 1.5, borde: 0.5, ...f});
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
  return flotacion ? h * f.ensanche : h;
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
    return {h, zb, ts: [0, k, k + (1 - k) * 0.2, k + (1 - k) * 0.45, k + (1 - k) * 0.7, k + (1 - k) * 0.88, 1]};
  };
  const xEn = (y: number, t: number) => {
    const xb = mediaManga(f, y, true);
    const xa = media(y);
    return xb + (xa - xb) * Math.pow(t, 1.5);
  };
  const gCostado = memo('casco' + clave, () => {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const grupos: [number, number, number][] = [];
    const F = 9; // dos filas bajo el agua + siete sobre ella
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
        grupos.push([desde, idx.length - desde, fila <= 2 ? 1 : 0]);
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
    grupos.push([desdeF, idx.length - desdeF, 1]);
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
    grupos.push([desde, 6, 1]);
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
  const cub = mat(`cub|${e.cubierta}`, () => new THREE.MeshStandardMaterial({color: e.cubierta, map: texCubierta(), roughness: 0.92, metalness: 0.04,
    vertexColors: true}));
  poner(g, gCostado, [costadoM, banda]);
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
 * caña. tipo: 'phalanx' | '1130' (chino, 11 cañas) | 'ak630' | 'goalkeeper' | 'ram' (lanzador de 21 celdas).
 */
const ciws = (g: THREE.Object3D, gris: THREE.Material, x: number, y: number, z: number, tipo: 'phalanx' | '1130' | 'ak630' | 'goalkeeper' | 'ram',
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

// ── Buques de superficie ──────────────────────────────────────────────────────────

/**
 * Destructor Type 055 (clase Renhai, CHN): 180 m × 20 m (cifras públicas: 180 × 20 m, ~13 000 t). Proa cerrada de
 * sigilo, cañón H/PJ-38 de 130 mm, 64 celdas VLS a proa y 48 a popa, superestructura de planos inclinados con los
 * cuatro radares Type 346B y un mástil integrado con caras de banda X, chimenea única, hangar doble con el HHQ-10 y
 * cubierta de vuelo. Alturas de la superestructura y del mástil: estimadas sobre fotos (±10 %).
 */
const type055 = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const c = casco(g, {eslora: 180, manga: 20, francobordo: 7.5, arrufo: 3.2, lanzamiento: 9, proa: 0.42, popa: 0.12, espejo: 0.82,
    llenado: 1.85, redondez: 1.15, ensanche: 0.9, franja: 1.1}, e);
  amurada(g, c, k.sup2, 62, 1.3);
  escoben(g, c, 80, 6.4, 0.7);
  numeroCasco(g, c, numero, e, 66, 3.4);
  // Cañón de 130 mm y los rompeolas.
  const zc = c.altura(60);
  canon(g, k.sup, 0, 61, zc, 4.6, 6.2, 2.6, 8.5, 0.16);
  // VLS de proa: 64 celdas (8 × 8) en una cubierta algo elevada.
  tronco(g, k.sup, 15, 14, 1.0, 0, 46, c.altura(46) - 0.2, 0.4, 0.4, 0.4);
  vls(g, 0, 46, c.altura(46) + 0.8, 8, 8, 1.55);
  // Superestructura delantera: bloque de 18,4 × 34 m con las cuatro esquinas achaflanadas (ahí van los radares S
  // Type 346B, orientados a 45°) y el puente encima, también de costados inclinados.
  const z0 = c.altura(20);
  const sup = k.sup;
  const p1: [number, number][] = [[4.2, 35], [9.2, 30], [9.2, 6.5], [6.2, 1], [-6.2, 1], [-9.2, 6.5], [-9.2, 30], [-4.2, 35]];
  losa(g, sup, p1, 8.5, z0, 0.86);
  for (const [i, w] of [[0, 5.6], [2, 4.9], [4, 4.9], [6, 5.6]] as const) {
    const {p, n} = caraLosa(p1, i, 8.5, 0.86, 0.5);
    aesa(g, w, 5.4, p.add(V(0, 0, z0)), n);
  }
  const p2: [number, number][] = [[3.4, 29.5], [6.6, 26.5], [6.6, 8], [-6.6, 8], [-6.6, 26.5], [-3.4, 29.5]];
  losa(g, sup, p2, 4.2, z0 + 8.5, 0.88);
  for (const [i, w, m] of [[5, 6.2, 5], [0, 4.0, 3], [4, 4.0, 3]] as const) {
    const {p, n} = caraLosa(p2, i, 4.2, 0.88, 0.62);
    cristalera(g, w, 1.25, p.add(V(0, 0, z0 + 8.5)), n, m);
  }
  for (const s of [-1, 1]) caja(g, sup, 2.6, 3.0, 0.3, s * 7.6, 24, z0 + 8.2); // alerones
  lucesCostado(g, 8.8, 24, z0 + 8.8);
  // CIWS Type 1130 en la terraza delante del puente.
  ciws(g, sup, 0, 31.2, z0 + 8.5, '1130');
  // Mástil integrado: torre de sigilo de planta octogonal que se estrecha, con las caras de banda X y el tope.
  const zm = z0 + 12.7;
  const planta8: [number, number][] = [[2.4, 13.5], [4.4, 11.5], [4.4, 5.5], [2.4, 3.5], [-2.4, 3.5], [-4.4, 5.5], [-4.4, 11.5], [-2.4, 13.5]];
  losa(g, sup, planta8, 11, zm, 0.62);
  for (const i of [0, 2, 4, 6]) {
    const {p, n} = caraLosa(planta8, i, 11, 0.62, 0.55);
    aesa(g, 2.6, 3.4, p.add(V(0, 0, zm)), n, 0.25);
  }
  for (const i of [1, 3, 5, 7]) {
    const {p, n} = caraLosa(planta8, i, 11, 0.62, 0.25);
    aesa(g, 1.6, 1.6, p.add(V(0, 0, zm)), n, 0.2);
  }
  // Tope: anillo de guerra electrónica, mastelero con radomos y la luz.
  cilindro(g, sup, 2.2, 1.9, 2.4, 0, 8.5, zm + 11, 12);
  cilindro(g, std('#C9CDD0', 0.5, 0.15), 1.9, 1.9, 1.2, 0, 8.5, zm + 13.4, 16);
  mastilFino(g, sup, 0, 8.5, zm + 14.6, 7, 4.5);
  esfera(g, k.blanco, 0.75, 1.6, 8.5, zm + 15.6, 1, 1, 1, 12);
  // Antenas de comunicaciones por satélite (radomos) en las aletas del techo.
  for (const s of [-1, 1]) {
    cilindro(g, sup, 0.5, 0.5, 1.0, s * 4.3, 3.2, z0 + 12.7, 8);
    esfera(g, k.blanco, 1.1, s * 4.3, 3.2, z0 + 14.3, 1, 1, 1, 12);
  }
  // Chimenea única (dos tomas en un solo guardacalor), con rejillas de aspiración.
  const zf = c.altura(-12);
  tronco(g, sup, 13, 17, 9.5, 0, -10, zf, 2.2, 3, 2.4);
  for (const s of [-1, 1]) panel(g, std('#3A3F44', 0.8, 0.2), 6, 4, 0.1, V(s * 5.9, -10, zf + 4.5), V(s * 1, 0, 0.23));
  bocaHumo(g, 6.5, 2.4, 0, -8.2, zf + 9.5);
  bocaHumo(g, 6.5, 2.4, 0, -11.6, zf + 9.5);
  // Cajones de los botes en los costados (puertas cerradas, a la altura de la chimenea).
  for (const s of [-1, 1]) puerta(g, 9, 3, V(s * (c.media(-1) - 0.6), -1, c.altura(-1) + 2.4), V(s, 0, 0.12), e.sup);
  tronco(g, sup, 17.2, 24, 4.6, 0, -2, c.altura(-2), 0.6, 0.5, 0.5);
  // VLS de popa: 48 celdas (6 × 8).
  tronco(g, sup, 15, 11.5, 1.0, 0, -26, c.altura(-26) - 0.2, 0.4, 0.4, 0.4);
  vls(g, 0, -26, c.altura(-26) + 0.8, 6, 8, 1.55);
  // Hangar doble con el HHQ-10 (lanzador de 24 celdas) y su radar en el techo.
  const zh = c.altura(-45);
  tronco(g, sup, 17.5, 22, 7, 0, -44, zh, 1, 0.6, 0.2);
  for (const s of [-1, 1]) puerta(g, 6.6, 5.6, V(s * 3.8, -55.05, zh + 2.9), V(0, -1, 0), '#7F878C');
  ciws(g, sup, 0, -41, zh + 7, 'ram', Math.PI);
  cupula(g, k.blanco, 1.2, 0, -50, zh + 7, 12);
  // Cubierta de vuelo con su marca; barandillas y bandera de popa.
  helipuerto(g, c, -88, -56);
  barandilla(g, c, -89, -56);
  barandilla(g, c, -45, 58);
  herrajes(g, c, [72, 56, -60, -84]);
  ensena(g, pais, 0, -89.5, c.altura(-89.5), 2.6);
  fina(esfera(g, luz(BLANCO_NAV), 0.3, 0, -89.8, c.altura(-89.8) + 1.2, 1, 1, 1, 6));
  return normalizar(g, 180, {naval: true, manga: 10 / 180, proa: 0.5, popa: -0.5, metros: [180, 20, 42]});
};

/**
 * Destructor Type 052D (clase Luyang III, CHN): 157 m × 17 m (cifras públicas). Cañón de 130 mm, 32 + 32 celdas VLS,
 * puente con dos caras del radar Type 346A en las amuras y otras dos a popa de la base del mástil cerrado (con el
 * radomo esférico en el tope), chimenea única, mástil de popa con el radar de vigilancia de gran antena plana
 * (identificación del modelo exacto incierta: se modela como una antena plana giratoria), hangar con el HHQ-10.
 */
const type052d = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const c = casco(g, {eslora: 157, manga: 17, francobordo: 6.8, arrufo: 3, lanzamiento: 8, proa: 0.42, popa: 0.12, espejo: 0.8,
    llenado: 1.9, redondez: 1.15, ensanche: 0.9, franja: 1}, e);
  escoben(g, c, 70, 6, 0.6);
  numeroCasco(g, c, numero, e, 58, 3.0);
  // Rompeolas en V delante del cañón.
  const yr = 60;
  for (const s of [-1, 1]) {
    const o = caja(g, k.sup2, 0.3, 7.5, 1.1, s * 2.6, yr, c.altura(yr) - 0.1);
    o.rotation.z = s * 0.75;
  }
  canon(g, k.sup, 0, 52, c.altura(52), 4.2, 5.8, 2.4, 8, 0.15);
  vls(g, 0, 40, c.altura(40) + 0.35, 4, 8, 1.55);
  // CIWS Type 730 sobre su pedestal (posición B).
  bloque(g, k.sup, 4.5, 4.5, 2.8, 0, 32.5, c.altura(32.5), 0.3);
  ciws(g, k.sup, 0, 32.5, c.altura(32.5) + 2.8, '1130');
  const z0 = c.altura(16);
  const p1: [number, number][] = [[3.6, 29.5], [7.6, 25.5], [7.8, 5], [-7.8, 5], [-7.6, 25.5], [-3.6, 29.5]];
  losa(g, k.sup, p1, 8.6, z0, 0.88);
  for (const i of [0, 4]) {
    const {p, n} = caraLosa(p1, i, 8.6, 0.88, 0.45);
    aesa(g, 4.9, 4.8, p.add(V(0, 0, z0)), n);
  }
  const p2: [number, number][] = [[3.0, 26], [5.6, 23.4], [5.6, 14], [-5.6, 14], [-5.6, 23.4], [-3.0, 26]];
  losa(g, k.sup, p2, 3.3, z0 + 8.6, 0.9);
  for (const [i, w, m] of [[5, 5.4, 4], [0, 3.3, 2], [4, 3.3, 2]] as const) {
    const {p, n} = caraLosa(p2, i, 3.3, 0.9, 0.6);
    cristalera(g, w, 1.15, p.add(V(0, 0, z0 + 8.6)), n, m);
  }
  for (const s of [-1, 1]) caja(g, k.sup, 2.4, 2.8, 0.28, s * 7.0, 22, z0 + 8.4);
  lucesCostado(g, 8.1, 22, z0 + 9);
  // Base del mástil con las dos caras de popa y torre cerrada con el radomo del Type 364 encima.
  const pm: [number, number][] = [[3.4, 14], [6, 11.4], [6, 4], [3.4, 1.4], [-3.4, 1.4], [-6, 4], [-6, 11.4], [-3.4, 14]];
  const zm = z0 + 8.6;
  losa(g, k.sup, pm, 6.5, zm, 0.8);
  for (const i of [2, 4]) {
    const {p, n} = caraLosa(pm, i, 6.5, 0.8, 0.45);
    aesa(g, 3.6, 4.6, p.add(V(0, 0, zm)), n);
  }
  losa(g, k.sup, [[1.6, 9.5], [2.6, 8.5], [2.6, 5.5], [1.6, 4.5], [-1.6, 4.5], [-2.6, 5.5], [-2.6, 8.5], [-1.6, 9.5]], 7.5, zm + 6.5, 0.6);
  cilindro(g, k.sup, 1.0, 1.0, 1.0, 0, 7, zm + 14, 10);
  esfera(g, k.blanco, 1.9, 0, 7, zm + 16.6, 1, 1, 0.95, 16);
  fina(caja(g, k.sup, 6.5, 0.25, 0.25, 0, 7, zm + 12.2));
  mastilFino(g, k.sup, 0, 6.2, zm + 18.4, 4.5, 2.5);
  // Chimenea: guardacalor de costados inclinados con las dos bocas.
  const zf = c.altura(-12);
  tronco(g, k.sup, 11, 15, 8, 0, -11, zf, 1.6, 2.2, 1.4);
  for (const s of [-1, 1]) panel(g, std('#3A3F44', 0.8, 0.2), 5, 3.4, 0.1, V(s * 4.75, -11, zf + 3.6), V(s, 0, 0.2));
  bocaHumo(g, 5.4, 2.2, 0, -9.4, zf + 8);
  bocaHumo(g, 5.4, 2.2, 0, -12.6, zf + 8);
  tronco(g, k.sup, 14.5, 19, 3.6, 0, -2, c.altura(-2), 0.5, 0.5, 0.5);
  for (const s of [-1, 1]) {
    bote(g, 6.5, s * 7.1, 0, c.altura(0) + 3.9);
    fina(caja(g, k.sup, 0.3, 0.3, 4, s * 7.9, 2.6, c.altura(2.6)));
    fina(caja(g, k.sup, 0.3, 0.3, 4, s * 7.9, -2.6, c.altura(-2.6)));
  }
  // Mástil de popa con la gran antena plana de vigilancia.
  const ya = -24;
  const za = c.altura(ya);
  tronco(g, k.sup, 7, 6, 7, 0, ya, za, 1.6, 1.2, 1.2);
  cilindro(g, k.sup, 0.8, 0.7, 2.2, 0, ya, za + 7, 10);
  const ant = new THREE.Group();
  ant.position.set(0, ya, za + 9.4);
  ant.rotation.z = 0.5;
  g.add(ant);
  caja(ant, k.oscuro, 8.4, 0.5, 3.6, 0, 0, 0);
  panel(ant, mat('aesa', () => new THREE.MeshStandardMaterial({map: texAESA(), roughness: 0.38, metalness: 0.45})), 8, 3.3, 0.05,
    V(0, 0.26, 1.8), V(0, 1, 0));
  vls(g, 0, -34, c.altura(-34) + 0.35, 4, 8, 1.55);
  // Hangar con el HHQ-10 y la cubierta de vuelo.
  const zh = c.altura(-46);
  tronco(g, k.sup, 15, 15, 6.2, 0, -46, zh, 0.8, 0.5, 0.15);
  puerta(g, 6, 5, V(0, -53.45, zh + 2.6), V(0, -1, 0), '#7F878C');
  ciws(g, k.sup, 0, -44, zh + 6.2, 'ram', Math.PI);
  helipuerto(g, c, -77, -54);
  barandilla(g, c, -78, -54);
  barandilla(g, c, -46, 66);
  herrajes(g, c, [62, 47, -56, -74]);
  ensena(g, pais, 0, -78.2, c.altura(-78.2), 2.3);
  return normalizar(g, 157, {naval: true, manga: 8.5 / 157, proa: 0.5, popa: -0.5, metros: [157, 17, 38]});
};

/**
 * Fragata Almirante Gorshkov (proyecto 22350, RUS): 135 m × 16 m (cifras públicas). Cañón A-192 de 130 mm,
 * 32 celdas Redut (antiaéreas) y 16 UKSK (Kalibr, Oniks, Zircón), torre piramidal con las cuatro caras del radar
 * Poliment y el radar Furke en el tope, chimenea integrada, dos CIWS a los lados del hangar. Alturas estimadas.
 */
const gorshkov = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const c = casco(g, {eslora: 135, manga: 16, francobordo: 6.4, arrufo: 2.8, lanzamiento: 7, proa: 0.42, popa: 0.12, espejo: 0.8,
    llenado: 1.9, redondez: 1.15, ensanche: 0.9, franja: 1}, e);
  escoben(g, c, 60, 5.6, 0.55);
  numeroCasco(g, c, numero, e, 51, 2.8);
  canon(g, k.sup, 0, 45, c.altura(45), 4.0, 5.4, 2.3, 7.2, 0.15);
  vls(g, 0, 35, c.altura(35) + 0.35, 4, 8, 1.3, 'redonda');
  vls(g, 0, 27.5, c.altura(27.5) + 0.35, 2, 8, 1.75);
  const z0 = c.altura(14);
  const p1: [number, number][] = [[4.5, 24], [7, 21], [7.2, 3], [-7.2, 3], [-7, 21], [-4.5, 24]];
  losa(g, k.sup, p1, 6.6, z0, 0.9);
  const {p: pv, n: nv} = caraLosa(p1, 5, 6.6, 0.9, 0.75);
  cristalera(g, 7.5, 1.2, pv.add(V(0, 0, z0)), nv, 6);
  for (const i of [0, 4]) {
    const {p, n} = caraLosa(p1, i, 6.6, 0.9, 0.75);
    cristalera(g, 2.8, 1.1, p.add(V(0, 0, z0)), n, 2);
  }
  for (const s of [-1, 1]) caja(g, k.sup, 2.2, 2.6, 0.26, s * 7.6, 20.5, z0 + 5.6);
  lucesCostado(g, 8.5, 20.5, z0 + 6.1);
  // Torre del Poliment: pirámide truncada de planta cuadrada achaflanada, con las cuatro caras en lo alto.
  const zt = z0 + 6.6;
  const pt: [number, number][] = [[3, 17], [5, 15], [5, 7], [3, 5], [-3, 5], [-5, 7], [-5, 15], [-3, 17]];
  losa(g, k.sup, pt, 10, zt, 0.62);
  for (const i of [0, 2, 4, 6]) {
    const {p, n} = caraLosa(pt, i, 10, 0.62, 0.62);
    aesa(g, 2.6, 2.9, p.add(V(0, 0, zt)), n, 0.3);
  }
  // Tope: plataforma, el Furke (antena plana giratoria) y el mastelero.
  bloque(g, k.sup, 4.2, 4.2, 0.6, 0, 11, zt + 10, 0.1);
  cilindro(g, k.sup, 0.7, 0.6, 2.2, 0, 11, zt + 10.6, 10);
  const fu = caja(g, k.oscuro, 4.6, 0.6, 2.2, 0, 11, zt + 12.8);
  fu.rotation.z = 0.7;
  mastilFino(g, k.sup, 0, 11, zt + 15, 5, 3.2);
  esfera(g, k.blanco, 0.8, 1.9, 13, zt + 10.6 + 0.8, 1, 1, 1, 12);
  // Chimenea integrada y bloque central.
  const zf = c.altura(-6);
  tronco(g, k.sup, 13, 18, 4.2, 0, -6, zf, 0.6, 0.8, 0.8);
  tronco(g, k.sup, 7.5, 9, 5, 0, -6, zf + 4.2, 1.1, 1.6, 1.4);
  bocaHumo(g, 4, 3.2, 0, -6.6, zf + 9.2);
  for (const s of [-1, 1]) {
    bote(g, 6, s * 6.4, -4, c.altura(-4) + 3.4);
  }
  // Hangar con los dos CIWS a los lados del techo.
  const zh = c.altura(-30);
  tronco(g, k.sup, 13.5, 16, 5.6, 0, -29, zh, 0.6, 0.5, 0.15);
  puerta(g, 5.6, 4.6, V(0, -36.95, zh + 2.4), V(0, -1, 0), '#7A8288');
  for (const s of [-1, 1]) ciws(g, k.sup, s * 4.6, -25, zh + 5.6, 'ak630', Math.PI);
  cupula(g, k.blanco, 0.9, 0, -32, zh + 5.6, 12);
  helipuerto(g, c, -66, -38, 'h');
  barandilla(g, c, -67, -38);
  barandilla(g, c, -30, 56);
  herrajes(g, c, [54, 40, -40, -62]);
  ensena(g, pais, 0, -67.2, c.altura(-67.2), 2.2);
  return normalizar(g, 135, {naval: true, manga: 8 / 135, proa: 0.5, popa: -0.5, metros: [135, 16, 34]});
};

/**
 * Fragata FREMM (FRA clase Aquitaine, ITA clase Bergamini, EGY Tahya Misr): 142 m × 20 m (Aquitaine; la italiana,
 * 144 m). Superestructura monolítica con el mástil piramidal del radar (Herakles en las francesas), 32 celdas Sylver,
 * contenedores antibuque cruzados, chimenea inclinada, hangar y cubierta de vuelo. Cañón: 76 mm en FRA/EGY, 127/64
 * en ITA (variante de propósito general). El resto de diferencias entre versiones no se modela.
 */
const fremm = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const c = casco(g, {eslora: 142, manga: 19.7, francobordo: 7, arrufo: 2.6, lanzamiento: 8, proa: 0.42, popa: 0.12, espejo: 0.85,
    llenado: 1.85, redondez: 1.2, ensanche: 0.88, franja: 1}, e);
  amurada(g, c, k.sup2, 44, 1.0);
  escoben(g, c, 64, 6, 0.55);
  numeroCasco(g, c, numero, e, 52, 3.0);
  if (pais === 'ITA') canon(g, k.sup, 0, 50, c.altura(50), 4.0, 5.6, 2.3, 7.5, 0.14);
  else canon(g, k.sup, 0, 50, c.altura(50), 3.2, 4.2, 2.4, 4.6, 0.09, 'oto');
  vls(g, 0, 39, c.altura(39) + 0.35, 4, 8, 1.45);
  const z0 = c.altura(16);
  const p1: [number, number][] = [[6.5, 32], [9.2, 28], [9.4, 2], [-9.4, 2], [-9.2, 28], [-6.5, 32]];
  losa(g, k.sup, p1, 7.4, z0, 0.9);
  const p2: [number, number][] = [[4, 28], [6.6, 25.5], [6.6, 14], [-6.6, 14], [-6.6, 25.5], [-4, 28]];
  losa(g, k.sup, p2, 3.4, z0 + 7.4, 0.9);
  for (const [i, w, m] of [[5, 7, 5], [0, 3.3, 2], [4, 3.3, 2]] as const) {
    const {p, n} = caraLosa(p2, i, 3.4, 0.9, 0.6);
    cristalera(g, w, 1.2, p.add(V(0, 0, z0 + 7.4)), n, m);
  }
  lucesCostado(g, 8, 24, z0 + 8);
  // Mástil piramidal (una sola pieza, sigilo) con la antena plana del radar giratorio en el tope.
  const zm = z0 + 7.4;
  const pm: [number, number][] = [[2.6, 13], [4.6, 11], [4.6, 4], [2.6, 2], [-2.6, 2], [-4.6, 4], [-4.6, 11], [-2.6, 13]];
  losa(g, k.sup, pm, 13, zm, 0.42);
  for (const s of [-1, 1]) cilindro(g, k.blanco, 0.6, 0.6, 1.2, s * 2.5, 7.5, zm + 9, 10);
  cilindro(g, k.sup, 0.9, 0.8, 1.8, 0, 7.5, zm + 13, 10);
  const her = new THREE.Group();
  her.position.set(0, 7.5, zm + 15.2);
  her.rotation.z = 0.4;
  g.add(her);
  tronco(her, k.sup, 3.8, 1.8, 2.8, 0, 0, 0, 0.2, 0.25, 0.25);
  for (const s of [-1, 1]) panel(her, mat('aesa', () => new THREE.MeshStandardMaterial({map: texAESA(), roughness: 0.38, metalness: 0.45})),
    3.2, 2.4, 0.05, V(0, s * 0.8, 1.35), V(0, s, 0.18));
  mastilFino(g, k.sup, 0, 7.5, zm + 18, 4, 2.6);
  // Contenedores antibuque (Exocet / Teseo) cruzados y chimenea inclinada de boca negra.
  tronco(g, k.sup, 14, 10, 2.4, 0, -3, c.altura(-3), 0.4, 0.4, 0.4);
  lanzadores(g, std('#9AA0A4', 0.6, 0.2), -3, c.altura(-3) + 2.6, 4, 6, 0.42);
  const zf = c.altura(-15);
  tronco(g, k.sup, 9, 12, 8.5, 0, -14, zf, 1.5, 3.2, -1.4);
  bocaHumo(g, 5, 4, 0, -15.4, zf + 8.5);
  for (const s of [-1, 1]) {
    puerta(g, 8, 2.6, V(s * (c.media(-22) - 0.5), -22, c.altura(-22) + 1.8), V(s, 0, 0.12), e.sup);
  }
  tronco(g, k.sup, 17.5, 16, 3.6, 0, -22, c.altura(-22), 0.5, 0.5, 0.5);
  const zh = c.altura(-38);
  tronco(g, k.sup, 15, 20, 6.4, 0, -36, zh, 0.7, 0.6, 0.15);
  puerta(g, 6.4, 5.2, V(0, -45.95, zh + 2.7), V(0, -1, 0), '#7F878C');
  if (pais === 'ITA') canon(g, k.sup, 0, -33, zh + 6.4, 2.6, 3.4, 1.8, 3.6, 0.08, 'oto');
  helipuerto(g, c, -70, -47);
  barandilla(g, c, -71, -47);
  barandilla(g, c, -38, 44);
  herrajes(g, c, [58, 44, -50, -66]);
  ensena(g, pais, 0, -70.6, c.altura(-70.6), 2.2);
  return normalizar(g, 142, {naval: true, manga: 9.85 / 142, proa: 0.5, popa: -0.5, metros: [142, 19.7, 36]});
};

/** Panel octogonal SPY-1 (Aegis), en la cara de una superestructura. */
const spy1 = (g: THREE.Object3D, r: number, p: THREE.Vector3, n: THREE.Vector3) => {
  const o = poner(g, memo(`spy${r}`, () => new THREE.CylinderGeometry(r, r, 0.4, 8).rotateY(Math.PI / 8).rotateX(Math.PI / 2)),
    mat('spy', () => new THREE.MeshStandardMaterial({color: '#C4CBD1', map: texAESA(), roughness: 0.5, metalness: 0.2})));
  o.position.copy(p).addScaledVector(n.clone().normalize(), 0.2);
  o.lookAt(o.position.clone().add(n));
  return o;
};

type CfgAegis = {
  eslora: number; manga: number; francobordo: number; alto: number;
  canonY: number; vlsProa: [number, number, number][]; vlsPopa: [number, number, number][];
  ciwsProa: 'phalanx' | 'goalkeeper'; ciwsPopa: 'phalanx' | 'ram';
  sup: [number, number]; mastil: 'cerrado' | 'celosia' | 'torre'; chimeneas: number[]; ssm: [number, number]; hangar: [number, number];
  spy: number; numeroY: number;
};
/**
 * Destructor Aegis de la familia Maya / Sejong / Hobart: misma idea (cuatro caras SPY-1D octogonales en una
 * superestructura delantera alta, cañón de 127 mm, VLS Mk 41 a proa y popa), con las proporciones, mástil, chimeneas,
 * CIWS y número de cada clase.
 */
const aegis = (pais: string, numero: string, f: CfgAegis) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const L = f.eslora;
  const c = casco(g, {eslora: L, manga: f.manga, francobordo: f.francobordo, arrufo: 3.2, lanzamiento: 8, proa: 0.44, popa: 0.12,
    espejo: 0.82, llenado: 1.9, redondez: 1.15, ensanche: 0.9, franja: 1.1}, e);
  escoben(g, c, L / 2 - 11, f.francobordo * 0.8, 0.6);
  numeroCasco(g, c, numero, e, f.numeroY, 3.4);
  canon(g, k.sup, 0, f.canonY, c.altura(f.canonY), 4.2, 5.6, 2.2, 8.5, 0.15);
  for (const [y, fi, co] of f.vlsProa) vls(g, 0, y, c.altura(y) + 0.35, fi, co, 1.45);
  // Superestructura delantera: dos niveles inclinados, puente con alerones, cuatro SPY-1D.
  const [y0, y1] = f.sup;
  const ym = (y0 + y1) / 2;
  const z0 = c.altura(ym);
  const w = f.manga - 3.4;
  const p1: [number, number][] = [[w * 0.28, y1], [w / 2, y1 - 4], [w / 2, y0 + 3], [w * 0.36, y0], [-w * 0.36, y0], [-w / 2, y0 + 3], [-w / 2, y1 - 4],
    [-w * 0.28, y1]];
  losa(g, k.sup, p1, f.alto, z0, 0.86);
  const p2: [number, number][] = [[w * 0.2, y1 - 3], [w * 0.36, y1 - 6], [w * 0.36, y0 + 6], [-w * 0.36, y0 + 6], [-w * 0.36, y1 - 6], [-w * 0.2, y1 - 3]];
  losa(g, k.sup, p2, 3.4, z0 + f.alto, 0.9);
  for (const [i, ww, m] of [[5, w * 0.36, 4], [0, 3.6, 2], [4, 3.6, 2]] as const) {
    const {p, n} = caraLosa(p2, i, 3.4, 0.9, 0.6);
    cristalera(g, ww, 1.2, p.add(V(0, 0, z0 + f.alto)), n, m);
  }
  for (const s of [-1, 1]) caja(g, k.sup, 2.6, 3, 0.3, s * (w * 0.36 + 0.8), y1 - 7, z0 + f.alto - 0.2);
  lucesCostado(g, w * 0.36 + 2, y1 - 7, z0 + f.alto + 0.4);
  // SPY-1D: dos caras de proa en las amuras del primer nivel y dos de popa en las aletas.
  for (const i of [0, 6, 2, 4]) {
    const {p, n} = caraLosa(p1, i, f.alto, 0.86, 0.62);
    spy1(g, f.spy, p.add(V(0, 0, z0)), n);
  }
  // CIWS de proa en la terraza delante del puente.
  bloque(g, k.sup, 4, 4, 2.4, 0, y1 + 2.5, c.altura(y1 + 2.5), 0.3);
  ciws(g, k.sup, 0, y1 + 2.5, c.altura(y1 + 2.5) + 2.4, f.ciwsProa);
  // Mástil.
  const zm = z0 + f.alto + 3.4;
  const ymst = y0 + 9;
  if (f.mastil === 'celosia') {
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      barra(g, k.sup, V(sx * 2.4, ymst + sy * 2.4, zm), V(sx * 0.6, ymst - 2 + sy * 0.6, zm + 15), 0.18);
    }
    for (const t of [0.3, 0.6]) bloque(g, k.sup, 4.8 - t * 3.4, 4.8 - t * 3.4, 0.3, 0, ymst - t * 2, zm + t * 15, 0.08);
    fina(caja(g, k.sup, 9, 0.3, 0.3, 0, ymst - 1.6, zm + 12));
    caja(g, k.oscuro, 4.2, 0.5, 0.8, 0, ymst - 1.2, zm + 10);
    mastilFino(g, k.sup, 0, ymst - 2, zm + 15, 5, 3);
  } else {
    const pm: [number, number][] = [[1.8, ymst + 3], [3, ymst + 1.8], [3, ymst - 2.5], [1.8, ymst - 3.6], [-1.8, ymst - 3.6], [-3, ymst - 2.5],
      [-3, ymst + 1.8], [-1.8, ymst + 3]];
    const alto = f.mastil === 'torre' ? 13 : 9;
    losa(g, k.sup, pm, alto, zm, 0.55);
    for (const t of f.mastil === 'torre' ? [0.45, 0.8] : [0.7]) {
      fina(bloque(g, k.sup, 6 - t * 3.5, 6 - t * 3.5, 0.3, 0, ymst - 0.3, zm + alto * t, 0.08));
    }
    fina(caja(g, k.sup, 8, 0.3, 0.3, 0, ymst, zm + alto * 0.9));
    caja(g, k.oscuro, 4.2, 0.5, 0.8, 0, ymst + 1, zm + alto * 0.62);
    esfera(g, k.blanco, 0.9, 0, ymst - 0.3, zm + alto + 0.6, 1, 1, 1, 12);
    mastilFino(g, k.sup, 0, ymst - 0.3, zm + alto + 1.4, 5, 3);
  }
  // Chimeneas, SSM entre ellas y botes.
  for (const y of f.chimeneas) {
    const zf = c.altura(y);
    tronco(g, k.sup, 6.5, 8.5, 7, 0, y, zf, 1, 1.2, 1.2);
    bocaHumo(g, 3.4, 4.6, 0, y, zf + 7);
  }
  const [tubos, ys] = f.ssm;
  tronco(g, k.sup, f.manga - 6, 12, 3, 0, ys, c.altura(ys), 0.6, 0.6, 0.6);
  lanzadores(g, std('#8E959A', 0.6, 0.2), ys, c.altura(ys) + 3.2, tubos, 5, 0.38);
  for (const s of [-1, 1]) {
    const yb = f.chimeneas[f.chimeneas.length - 1] - 7;
    bote(g, 7, s * (c.media(yb) - 1.2), yb, c.altura(yb) + 1.8);
    fina(caja(g, k.sup, 0.3, 0.3, 3, s * (c.media(yb) - 0.4), yb + 2.2, c.altura(yb)));
    fina(caja(g, k.sup, 0.3, 0.3, 3, s * (c.media(yb) - 0.4), yb - 2.2, c.altura(yb)));
  }
  for (const [y, fi, co] of f.vlsPopa) vls(g, 0, y, c.altura(y) + 0.35, fi, co, 1.45);
  // Hangar (doble), CIWS de popa encima, cubierta de vuelo.
  const [h0, h1] = f.hangar;
  const zh = c.altura((h0 + h1) / 2);
  tronco(g, k.sup, f.manga - 3, h1 - h0, 6, 0, (h0 + h1) / 2, zh, 0.8, 0.6, 0.15);
  for (const s of [-1, 1]) puerta(g, (f.manga - 5) / 2 - 0.6, 4.8, V(s * (f.manga - 5) / 4, h0 + 0.05, zh + 2.6), V(0, -1, 0), '#7F878C');
  ciws(g, k.sup, 0, h0 + 4, zh + 6, f.ciwsPopa, Math.PI);
  helipuerto(g, c, -L / 2 + 2, h0 - 1);
  barandilla(g, c, -L / 2 + 1, h0 - 1);
  barandilla(g, c, h1, f.canonY + 6);
  herrajes(g, c, [L / 2 - 16, f.canonY - 6, h0 - 4, -L / 2 + 8]);
  ensena(g, pais, 0, -L / 2 + 0.6, c.altura(-L / 2 + 0.6), 2.4);
  return normalizar(g, L, {naval: true, manga: f.manga / 2 / L, proa: 0.5, popa: -0.5, metros: [L, f.manga, f.francobordo + f.alto + 26]});
};

/**
 * Corbeta Sa'ar 6 (ISR, clase Magen): 90 m × 13,5 m (cifras públicas aproximadas). Mástil integrado con las cuatro
 * caras del radar EL/M-2248 MF-STAR, cañón Oto Melara 76 mm, celdas de C-Dome a proa y de Barak-8 a media eslora,
 * contenedores antibuque, estaciones Typhoon en los alerones, hangar y cubierta de vuelo. Sin número de costado visible
 * (la marina israelí no lo pinta grande).
 */
const saar6 = (pais: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const c = casco(g, {eslora: 90, manga: 13.5, francobordo: 5.6, arrufo: 2.2, lanzamiento: 5, proa: 0.4, popa: 0.12, espejo: 0.85,
    llenado: 1.9, redondez: 1.2, ensanche: 0.88, franja: 0.9}, e);
  escoben(g, c, 39, 4.6, 0.45);
  canon(g, k.sup, 0, 31, c.altura(31), 3.0, 4.0, 2.3, 4.6, 0.09, 'oto');
  vls(g, 0, 23.5, c.altura(23.5) + 0.3, 2, 6, 1.1, 'redonda');
  const z0 = c.altura(8);
  const p1: [number, number][] = [[3.8, 19], [6, 16.5], [6.2, -3], [-6.2, -3], [-6, 16.5], [-3.8, 19]];
  losa(g, k.sup, p1, 5.6, z0, 0.9);
  const {p: pv, n: nv} = caraLosa(p1, 5, 5.6, 0.9, 0.72);
  cristalera(g, 6.2, 1.1, pv.add(V(0, 0, z0)), nv, 5);
  for (const i of [0, 4]) {
    const {p, n} = caraLosa(p1, i, 5.6, 0.9, 0.72);
    cristalera(g, 2.4, 1.0, p.add(V(0, 0, z0)), n, 2);
  }
  // Estaciones de armas Typhoon en los alerones.
  for (const s of [-1, 1]) {
    caja(g, k.sup, 2.2, 2.6, 0.3, s * 6.4, 14.5, z0 + 4.4);
    bloque(g, k.sup, 1.1, 1.4, 0.8, s * 6.6, 14.5, z0 + 4.7, 0.15);
    revolucion(g, k.metal, [[0, 0.07], [1.6, 0.06], [1.61, 0.0001]], 6, s * 6.6, 15, z0 + 5.1);
  }
  lucesCostado(g, 7.6, 14, z0 + 5);
  // Mástil integrado: torre alta y cuadrada (achaflanada) con las cuatro caras del MF-STAR.
  const zm = z0 + 5.6;
  const pm: [number, number][] = [[2.4, 12], [3.8, 10.6], [3.8, 3.4], [2.4, 2], [-2.4, 2], [-3.8, 3.4], [-3.8, 10.6], [-2.4, 12]];
  losa(g, k.sup, pm, 10.5, zm, 0.72);
  for (const i of [7, 1, 3, 5]) {
    const {p, n} = caraLosa(pm, i, 10.5, 0.72, 0.62);
    aesa(g, 3.4, 3.6, p.add(V(0, 0, zm)), n, 0.3);
  }
  bloque(g, k.sup, 5.6, 5.6, 0.4, 0, 7, zm + 10.5, 0.1);
  cilindro(g, k.sup, 1.1, 1.0, 1.4, 0, 7, zm + 10.9, 10);
  cilindro(g, std('#C9CDD0', 0.5, 0.15), 1.0, 1.0, 0.8, 0, 7, zm + 12.3, 14);
  mastilFino(g, k.sup, 0, 7, zm + 13.1, 4, 2.6);
  // Barak-8 (32 celdas) y contenedores antibuque detrás del mástil; chimenea.
  vls(g, 0, -7.5, c.altura(-7.5) + 0.3, 4, 8, 1.15);
  lanzadores(g, std('#8C9398', 0.6, 0.2), -14, c.altura(-14) + 0.6, 4, 5, 0.36);
  const zf = c.altura(-20);
  tronco(g, k.sup, 7.5, 6, 5, 0, -20, zf, 1, 1, 0.6);
  bocaHumo(g, 3.6, 2.6, 0, -20, zf + 5);
  const zh = c.altura(-27);
  tronco(g, k.sup, 11, 9, 5, 0, -27, zh, 0.6, 0.4, 0.15);
  puerta(g, 5, 4, V(0, -31.45, zh + 2.1), V(0, -1, 0), '#7A8288');
  helipuerto(g, c, -44.5, -32);
  barandilla(g, c, -45, -32);
  barandilla(g, c, -24, 36);
  herrajes(g, c, [37, 27, -34, -42]);
  ensena(g, pais, 0, -44.7, c.altura(-44.7), 1.8);
  return normalizar(g, 90, {naval: true, manga: 6.75 / 90, proa: 0.5, popa: -0.5, metros: [90, 13.5, 26]});
};

/**
 * Fragata IRIS Jamaran (clase Moudge, IRN): 94 m × 11,1 m (cifras públicas aproximadas). Perfil clásico de la clase
 * Alvand de la que deriva: cañón de 76 mm a proa, puente de bloque con cristalera, mástil de celosía con los radares,
 * chimenea, dos lanzadores dobles de Noor (C-802), cañón de 40 mm a popa y cubierta para un helicóptero.
 */
const jamaran = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const c = casco(g, {eslora: 94, manga: 11.1, francobordo: 5, arrufo: 2.4, lanzamiento: 5, proa: 0.4, popa: 0.12, espejo: 0.85,
    llenado: 2, redondez: 1.2, ensanche: 0.9, franja: 0.8}, e);
  escoben(g, c, 41, 4.3, 0.45);
  numeroCasco(g, c, numero, e, 35, 2.4);
  canon(g, k.sup, 0, 32, c.altura(32), 2.8, 3.8, 2.2, 4.4, 0.09, 'oto');
  // Castillo y puente: bloques con cristalera corrida y alerones abiertos.
  const z0 = c.altura(16);
  bloque(g, k.sup, 9.2, 16, 2.6, 0, 18, z0, 0.2);
  bloque(g, k.sup, 8.4, 10, 2.8, 0, 20, z0 + 2.6, 0.2);
  cristalera(g, 7.2, 1.1, V(0, 25.02, z0 + 4.2), V(0, 1, 0.15), 7);
  for (const s of [-1, 1]) {
    cristalera(g, 4, 1.0, V(s * 4.22, 22.5, z0 + 4.2), V(s, 0, 0), 3);
    caja(g, k.sup, 1.6, 3, 0.25, s * 5.0, 22.5, z0 + 5.2);
  }
  lucesCostado(g, 5.9, 22.5, z0 + 5.6);
  bloque(g, k.sup, 6, 6, 2.2, 0, 19, z0 + 5.4, 0.2);
  // Radar de dirección de tiro sobre el puente y mástil de celosía con el radar de búsqueda.
  cilindro(g, k.sup, 0.7, 0.7, 1, 0, 20, z0 + 7.6, 10);
  cupula(g, k.blanco, 1.1, 0, 20, z0 + 8.6, 12);
  const ym = 13;
  const zm = z0 + 2.6;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) barra(g, k.sup, V(sx * 1.9, ym + sy * 1.9, zm), V(sx * 0.4, ym + sy * 0.4, zm + 12), 0.13);
  for (const t of [0.33, 0.66]) bloque(g, k.sup, 3.8 - t * 3, 3.8 - t * 3, 0.25, 0, ym, zm + t * 12, 0.06);
  const r = caja(g, k.oscuro, 4.6, 0.45, 0.7, 0, ym + 0.3, zm + 12);
  r.rotation.z = 0.3;
  fina(caja(g, k.sup, 5, 0.2, 0.2, 0, ym, zm + 10));
  mastilFino(g, k.sup, 0, ym, zm + 12.7, 3.5, 2);
  // Chimenea clásica con su tapa negra.
  const zf = c.altura(2);
  bloque(g, k.sup, 8.6, 12, 2.3, 0, 4, zf, 0.2);
  tronco(g, k.sup, 4.2, 6, 4.6, 0, 1.5, zf + 2.3, 0.4, 1, 0.3);
  bocaHumo(g, 2.8, 3.4, 0, 1.2, zf + 6.9);
  for (const s of [-1, 1]) bote(g, 5, s * 4.6, 6, zf + 2.6, '#E1E2DE');
  // Lanzadores dobles de Noor (C-802), cruzados.
  lanzadores(g, std('#A5AAAC', 0.6, 0.15), -8, c.altura(-8) + 0.5, 2, 6.5, 0.45);
  // Caseta de popa con el cañón de 40 mm y la cubierta de vuelo.
  const zh = c.altura(-20);
  bloque(g, k.sup, 8.6, 12, 3, 0, -20, zh, 0.2);
  canon(g, k.sup, 0, -17, zh + 3, 1.8, 2.4, 1.4, 2.8, 0.05, 'redondo').rotation.z = 0;
  helipuerto(g, c, -46, -27, 'h');
  barandilla(g, c, -46.5, -27);
  barandilla(g, c, -14, 30);
  herrajes(g, c, [39, 27, -30, -43]);
  ensena(g, pais, 0, -46.5, c.altura(-46.5), 1.8);
  return normalizar(g, 94, {naval: true, manga: 5.55 / 94, proa: 0.5, popa: -0.5, metros: [94, 11.1, 25]});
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

type TipoAvion = 'flanker' | 'mig29' | 'rafale' | 'f35' | 'helo' | 'tb3';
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
const fujian = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const c = casco(g, {eslora: 305, manga: 40, francobordo: 15, lanzamiento: 12, proa: 0.38, popa: 0.1, espejo: 0.85, llenado: 2.1,
    redondez: 1.3, ensanche: 0.93, franja: 1.6, borde: 0}, e);
  const zc = 21;
  const contorno: [number, number][] = [[0, 158], [9, 154], [17, 140], [22, 110], [27, 60], [33, 20], [37, -20], [38, -70], [36, -120], [32, -150],
    [28, -158], [-26, -158], [-31, -150], [-35, -120], [-38, -70], [-39, -30], [-38, 10], [-33, 50], [-26, 90], [-17, 125], [-9, 148]];
  const ang = (9 * Math.PI) / 180;
  cubiertaVuelo(g, k, c, 'fujian', contorno, zc, 2.4, (p) => {
    pistaAngulada(p, -3, -156, ang, 205, 24);
    catapulta(p, -5, 60, -5, 146);
    catapulta(p, 7, 52, 9, 138);
    catapulta(p, -16, -28, -29, 52);
    trazo(p, [[2, -150], [2, 150]], 'rgba(232,196,60,0.75)', 0.4, [5, 5]);
    ascensor(p, 30, 22, 38, 38);
    ascensor(p, 30, -66, 38, -50);
    rotular(p, numero, 0, 118, 16);
  });
  numeroCasco(g, c, numero, e, 135, 6, 9);
  escoben(g, c, 140, 8, 0.9);
  // Isla: dos niveles achaflanados, las cuatro caras del 346B en el superior y el mástil integrado con el radomo.
  const xi = 31;
  const p1: [number, number][] = [[xi - 2, 10], [xi + 3, 10], [xi + 4.6, 6], [xi + 4.6, -18], [xi + 3, -24], [xi - 3, -24], [xi - 4.6, -18], [xi - 4.6, 6]];
  losa(g, k.sup, p1, 10, zc, 0.92);
  const p2: [number, number][] = [[xi - 1.6, 6], [xi + 2, 6], [xi + 3.8, 3], [xi + 3.8, -12], [xi + 2, -15], [xi - 2, -15], [xi - 3.8, -12], [xi - 3.8, 3]];
  losa(g, k.sup, p2, 9, zc + 10, 0.88);
  for (const i of [7, 1, 3, 5]) {
    const {p, n} = caraLosa(p2, i, 9, 0.88, 0.45);
    aesa(g, 4.2, 4.6, p.add(V(0, 0, zc + 10)), n);
  }
  const {p: pv, n: nv} = caraLosa(p1, 0, 10, 0.92, 0.8);
  cristalera(g, 4.6, 1.4, pv.add(V(0, 0, zc)), nv, 4);
  for (const s of [-1, 1]) {
    const {p, n} = caraLosa(p1, s < 0 ? 6 : 2, 10, 0.92, 0.82);
    cristalera(g, 16, 1.3, p.add(V(0, 0, zc)), n, 10);
  }
  losa(g, k.sup, [[xi - 1.4, -1], [xi + 1.4, -1], [xi + 2.2, -3], [xi + 2.2, -8], [xi - 2.2, -8], [xi - 2.2, -3]], 7, zc + 19, 0.6);
  esfera(g, k.blanco, 1.7, xi, -4.3, zc + 27.6, 1, 1, 0.95, 16);
  mastilFino(g, k.sup, xi, -4.3, zc + 29, 5, 3);
  bocaHumo(g, 3.8, 4, xi, -20.5, zc + 10);
  for (const [x, y, t, r] of [[24, 120, '1130', -0.5], [-24, 118, 'ram', 0.5], [34, -146, '1130', -2.6], [-31, -146, 'ram', 2.6]] as const) {
    patrocinador(g, k, x, y, zc - 0.4, t, r);
  }
  // Ala embarcada.
  for (const [x, y, r] of [[22, 95, 2.3], [20, 80, 2.3], [18, 65, 2.3], [26, 40, 2.3]] as const) avion(g, 'flanker', x, y, zc, r);
  for (const [x, y, r] of [[28, -40, 1.6], [26, -55, 1.6], [24, -100, 1.9]] as const) avion(g, 'f35', x, y, zc, r, '#7D858B');
  avion(g, 'helo', 24, -125, zc, 1.9, '#8C959B');
  avion(g, 'helo', 12, -138, zc, 1.9, '#8C959B');
  ensena(g, pais, 0, -155, c.altura(-150) - 1, 3);
  return normalizar(g, 316, {naval: true, manga: 38 / 316, proa: 0.5, popa: -0.5, metros: [316, 76, 60]});
};

/**
 * Portaaviones Almirante Kuznetsov (proyecto 1143.5, RUS): 305 m × 72 m (cifras públicas). Rampa de salto de 14°
 * a proa, doce silos de Granit a ras de cubierta, pista en ángulo, isla grande con las caras planas del radar
 * Mars-Passat, mástil y chimenea; Su-33 y Ka-27 en cubierta. Alturas de la isla estimadas.
 */
const kuznetsov = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const c = casco(g, {eslora: 290, manga: 35, francobordo: 13, lanzamiento: 12, proa: 0.38, popa: 0.1, espejo: 0.82, llenado: 2.1,
    redondez: 1.3, ensanche: 0.93, franja: 1.5, borde: 0}, e);
  const zc = 18;
  const contorno: [number, number][] = [[0, 152], [8, 149], [14, 140], [18, 120], [22, 80], [30, 20], [33, -30], [32, -100], [29, -135],
    [25, -150], [-22, -150], [-27, -140], [-32, -100], [-37, -40], [-37, 0], [-31, 40], [-23, 80], [-17, 115], [-13, 140], [-7, 149]];
  const ang = (7 * Math.PI) / 180;
  const v = cubiertaVuelo(g, k, c, 'kuznetsov', contorno, zc, 2.4, (p) => {
    pistaAngulada(p, -2, -148, ang, 180, 22);
    trazo(p, [[0, -60], [0, 108]], 'rgba(240,240,232,0.7)', 0.5, [6, 4]);
    for (const xx of [-14, 14]) trazo(p, [[xx * 0.4, 30], [xx * 0.8, 108]], 'rgba(240,240,232,0.55)', 0.4);
    // Silos de Granit: doce tapas redondas (4 × 3) a ras de cubierta.
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      p.c.fillStyle = 'rgba(70,74,78,0.9)';
      p.c.beginPath();
      p.c.arc(p.X(-6 + j * 6), p.Y(62 + i * 8), 2.3 * p.m, 0, Math.PI * 2);
      p.c.fill();
      p.c.strokeStyle = 'rgba(25,27,29,0.8)';
      p.c.lineWidth = 0.3 * p.m;
      p.c.stroke();
    }
    ascensor(p, 24, -10, 32, 6);
    ascensor(p, 26, -88, 33, -72);
    for (const [x, y, n] of [[-24, -100, '1'], [-18, -60, '2'], [-12, -20, '3']] as const) tomaHeli(p, x, y, 4.5, n);
  });
  const lado = k.sup2;
  rampa(g, v, lado, (y) => anchoEn(contorno, y)[0] + 0.3, (y) => anchoEn(contorno, y)[1] - 0.3, 110, 151.5, 7, 'kuznetsov', 4.5);
  numeroCasco(g, c, numero, e, 128, 5, 8);
  escoben(g, c, 135, 7, 0.9);
  // Isla: bloque largo de tres niveles, caras del Mars-Passat arriba, mástil cilíndrico con radomos y chimenea a popa.
  const xi = 27;
  const p1: [number, number][] = [[xi - 4, 14], [xi + 4, 14], [xi + 5, 10], [xi + 5, -46], [xi - 5, -46], [xi - 5, 10]];
  losa(g, k.sup, p1, 8, zc, 0.95);
  const p2: [number, number][] = [[xi - 3.4, 10], [xi + 3.4, 10], [xi + 4.4, 6], [xi + 4.4, -20], [xi - 4.4, -20], [xi - 4.4, 6]];
  losa(g, k.sup, p2, 8, zc + 8, 0.93);
  const p3: [number, number][] = [[xi - 4, 4], [xi + 4, 4], [xi + 4, -14], [xi - 4, -14]];
  losa(g, k.sup, p3, 9, zc + 16, 0.9);
  for (const i of [0, 1, 2, 3]) {
    const {p, n, ancho} = caraLosa(p3, i, 9, 0.9, 0.5);
    aesa(g, Math.min(ancho - 1.2, 6.5), 6.5, p.add(V(0, 0, zc + 16)), n, 0.4);
  }
  for (const s of [-1, 1]) {
    const {p, n} = caraLosa(p2, s < 0 ? 4 : 2, 8, 0.93, 0.75);
    cristalera(g, 22, 1.4, p.add(V(0, 0, zc + 8)), n, 12);
  }
  const {p: pv, n: nv} = caraLosa(p2, 0, 8, 0.93, 0.75);
  cristalera(g, 6, 1.4, pv.add(V(0, 0, zc + 8)), nv, 5);
  cilindro(g, k.sup, 2.6, 2.0, 12, xi, -5, zc + 25, 12);
  for (const zz of [29, 33]) fina(caja(g, k.sup, 9, 0.4, 0.4, xi, -5, zc + zz));
  for (const s of [-1, 1]) esfera(g, k.blanco, 1.3, xi + s * 3.6, -5, zc + 33.6, 1, 1, 1, 12);
  esfera(g, k.blanco, 1.8, xi, -5, zc + 38.4, 1, 1, 1, 14);
  mastilFino(g, k.sup, xi, -5, zc + 40, 5, 3.4);
  // Chimenea: guardacalor alto e inclinado con la boca negra.
  tronco(g, k.sup, 8.4, 16, 12, xi, -31, zc + 8, 1.2, 2.2, 0.4);
  bocaHumo(g, 5.6, 10, xi, -31.5, zc + 20);
  for (const [x, y, r] of [[18, 112, -0.4], [-17, 112, 0.4], [31, -140, -2.6], [-26, -142, 2.6]] as const) patrocinador(g, k, x, y, zc - 0.5, 'ak630', r);
  for (const [x, y, r] of [[22, 60, 2.2], [24, 44, 2.2], [26, 28, 2.2], [24, -75, 1.7], [-6, -128, 3.1]] as const) avion(g, 'flanker', x, y, zc, r, '#8A9AA6');
  avion(g, 'helo', 26, -100, zc, 1.9, '#7C8A80');
  avion(g, 'helo', 16, -130, zc, 2.2, '#7C8A80');
  ensena(g, pais, 0, -147, c.altura(-145) - 1, 3);
  return normalizar(g, 305, {naval: true, manga: 36 / 305, proa: 0.5, popa: -0.5, metros: [305, 72, 61]});
};

/**
 * Portaaviones Queen Elizabeth (GBR): 284 m × 73 m (cifras públicas). Dos islas (la de proa, navegación con el radar
 * S1850M; la de popa, control de vuelo con el Artisan), rampa de salto de 12° a babor de la proa, dos ascensores de
 * borde a estribor, F-35B y Merlin. Letras «QE» en la cubierta de popa; sin número de costado.
 */
const queenElizabeth = (pais: string, letras: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const c = casco(g, {eslora: 274, manga: 39, francobordo: 13.5, lanzamiento: 10, proa: 0.36, popa: 0.1, espejo: 0.85, llenado: 2.1,
    redondez: 1.4, ensanche: 0.94, franja: 1.6, borde: 0}, e);
  const zc = 19;
  const contorno: [number, number][] = [[-14, 142], [6, 142], [14, 136], [22, 118], [30, 70], [35, 20], [36, -40], [34, -110], [30, -136],
    [26, -142], [-24, -142], [-30, -132], [-35, -100], [-37, -40], [-37, 10], [-34, 60], [-28, 100], [-22, 124]];
  const v = cubiertaVuelo(g, k, c, 'queen-elizabeth', contorno, zc, 2.4, (p) => {
    // Calle de despegue corto hacia la rampa y tomas verticales numeradas a babor.
    trazo(p, [[-14, -120], [-14, 112]], 'rgba(240,240,232,0.85)', 0.6);
    for (const xx of [-24, -4]) trazo(p, [[xx, -40], [xx, 112]], 'rgba(240,240,232,0.6)', 0.4, [5, 4]);
    for (let i = 0; i < 6; i++) tomaHeli(p, -24, -112 + i * 24, 6, String(i + 1));
    rotular(p, letras, -2, -128, 14);
    ascensor(p, 28, 0, 36, 22);
    ascensor(p, 27, -88, 35, -68);
    trazo(p, [[8, -136], [8, 100]], 'rgba(232,196,60,0.6)', 0.35, [4, 4]);
  });
  rampa(g, v, k.sup2, (y) => anchoEn(contorno, y)[0] + 0.3, () => 2, 112, 142, 6, 'queen-elizabeth', 4);
  escoben(g, c, 120, 7, 0.9);
  // Islas gemelas: costados inclinados, cristaleras, chimenea en cada una.
  const xi = 31;
  const isla = (y0: number, y1: number, alto: number) => {
    const pl: [number, number][] = [[xi - 3, y1], [xi + 3.5, y1], [xi + 4.5, y1 - 3], [xi + 4.5, y0], [xi - 4.5, y0], [xi - 4.5, y1 - 3]];
    losa(g, k.sup, pl, alto, zc, 0.86);
    return pl;
  };
  const pf = isla(28, 58, 20);
  const {p: p0, n: n0} = caraLosa(pf, 0, 20, 0.86, 0.82);
  cristalera(g, 6, 2, p0.add(V(0, 0, zc)), n0, 6);
  for (const i of [5, 1]) {
    const {p, n} = caraLosa(pf, i, 20, 0.86, 0.82);
    cristalera(g, 3, 1.8, p.add(V(0, 0, zc)), n, 2);
  }
  tronco(g, k.sup, 6, 8, 5, xi, 34, zc + 20, 0.8, 1.6, 0.4);
  bocaHumo(g, 3.6, 4.2, xi, 33.5, zc + 25);
  // S1850M: gran antena plana giratoria sobre un pedestal a proa de la chimenea.
  cilindro(g, k.sup, 1.2, 1.0, 3, xi, 47, zc + 20, 10);
  const s18 = new THREE.Group();
  s18.position.set(xi, 47, zc + 23);
  s18.rotation.z = 0.6;
  g.add(s18);
  caja(s18, k.oscuro, 8, 1.2, 3.6, 0, 0, 0);
  for (const s of [-1, 1]) panel(s18, mat('aesa', () => new THREE.MeshStandardMaterial({map: texAESA(), roughness: 0.38, metalness: 0.45})),
    7.6, 3.3, 0.05, V(0, s * 0.61, 1.8), V(0, s, 0));
  mastilFino(g, k.sup, xi, 52, zc + 20, 9, 5);
  const pa = isla(-48, -20, 17);
  // Control de vuelo (Flyco): gran cristalera mirando a babor y a popa.
  for (const [i, w] of [[4, 22], [3, 7]] as const) {
    const {p, n} = caraLosa(pa, i, 17, 0.86, 0.85);
    cristalera(g, w, 2.2, p.add(V(0, 0, zc)), n, i === 4 ? 12 : 5);
  }
  tronco(g, k.sup, 6, 8, 5, xi, -26, zc + 17, 0.8, 0.4, 1.6);
  bocaHumo(g, 3.6, 4.2, xi, -25.5, zc + 22);
  // Artisan: radar giratorio pequeño en lo alto de un mástil cerrado.
  losa(g, k.sup, [[xi - 1.4, -36], [xi + 1.4, -36], [xi + 1.4, -42], [xi - 1.4, -42]], 7, zc + 17, 0.7);
  const art = caja(g, k.oscuro, 4.4, 0.8, 2.2, xi, -39, zc + 24.2);
  art.rotation.z = 0.9;
  mastilFino(g, k.sup, xi, -39, zc + 26.4, 5, 3);
  for (const [x, y, r] of [[22, 120, -0.5], [-27, -136, 2.6], [32, -134, -2.6]] as const) patrocinador(g, k, x, y, zc - 0.6, 'phalanx', r);
  for (const [x, y, r] of [[26, 100, 2.4], [24, 86, 2.4], [22, 72, 2.4], [28, -2, 1.9], [26, -60, 1.6], [24, -110, 1.9]] as const) avion(g, 'f35', x, y, zc, r);
  avion(g, 'helo', 24, 12, zc, 1.6, '#4F5A52');
  avion(g, 'helo', 14, -128, zc, 1.9, '#4F5A52');
  ensena(g, pais, 0, -138, c.altura(-137) - 1, 3);
  return normalizar(g, 284, {naval: true, manga: 37 / 284, proa: 0.5, popa: -0.5, metros: [284, 73, 56]});
};

/**
 * Portaaviones Charles de Gaulle (FRA): 261,5 m × 64,4 m (cifras públicas). Propulsión nuclear (sin chimenea), isla
 * adelantada a estribor con el radar 3D plano, dos catapultas C-13 (proa y pista en ángulo), dos ascensores de borde a
 * popa de la isla, Rafale M en cubierta.
 */
const charlesDeGaulle = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const c = casco(g, {eslora: 250, manga: 31.5, francobordo: 12, lanzamiento: 9, proa: 0.38, popa: 0.1, espejo: 0.85, llenado: 2.1,
    redondez: 1.3, ensanche: 0.93, franja: 1.4, borde: 0}, e);
  const zc = 16.5;
  const contorno: [number, number][] = [[0, 130], [7, 126], [13, 112], [18, 80], [22, 40], [26, -10], [26, -80], [23, -115], [19, -128],
    [-17, -128], [-22, -115], [-27, -70], [-32, -20], [-32, 10], [-27, 45], [-19, 80], [-12, 108], [-6, 124]];
  const ang = (8.3 * Math.PI) / 180;
  cubiertaVuelo(g, k, c, 'charles-de-gaulle', contorno, zc, 2.2, (p) => {
    pistaAngulada(p, -2, -126, ang, 155, 20);
    catapulta(p, -1, 48, -1, 124);
    catapulta(p, -14, -14, -24, 56);
    ascensor(p, 20, -22, 26, -6);
    ascensor(p, 20, -70, 26, -54);
    trazo(p, [[3, -120], [3, 120]], 'rgba(232,196,60,0.6)', 0.35, [4, 4]);
    rotular(p, numero, 0, 100, 12);
  });
  escoben(g, c, 112, 6, 0.8);
  const xi = 21;
  const p1: [number, number][] = [[xi - 2.6, 50], [xi + 3, 50], [xi + 4, 46], [xi + 4, 16], [xi - 4, 16], [xi - 4, 46]];
  losa(g, k.sup, p1, 10, zc, 0.9);
  const p2: [number, number][] = [[xi - 2.2, 46], [xi + 2.6, 46], [xi + 3.4, 43], [xi + 3.4, 24], [xi - 3.4, 24], [xi - 3.4, 43]];
  losa(g, k.sup, p2, 7, zc + 10, 0.9);
  const {p: pv, n: nv} = caraLosa(p2, 0, 7, 0.9, 0.7);
  cristalera(g, 4.6, 1.5, pv.add(V(0, 0, zc + 10)), nv, 4);
  const {p: pb, n: nb} = caraLosa(p2, 5, 7, 0.9, 0.7);
  cristalera(g, 3, 1.4, pb.add(V(0, 0, zc + 10)), nb, 2);
  const {p: pl, n: nl} = caraLosa(p1, 4, 10, 0.9, 0.8);
  cristalera(g, 24, 1.6, pl.add(V(0, 0, zc)), nl, 12);
  // Radar 3D plano (antena giratoria) y mástil con radomos.
  cilindro(g, k.sup, 1.1, 1.0, 2.6, xi, 30, zc + 17, 10);
  const rd = new THREE.Group();
  rd.position.set(xi, 30, zc + 19.6);
  rd.rotation.z = 1.1;
  g.add(rd);
  caja(rd, k.oscuro, 6.6, 1.0, 4.4, 0, 0, 0);
  panel(rd, mat('aesa', () => new THREE.MeshStandardMaterial({map: texAESA(), roughness: 0.38, metalness: 0.45})), 6.2, 4.0, 0.05,
    V(0, 0.51, 2.2), V(0, 1, 0));
  losa(g, k.sup, [[xi - 1.6, 42], [xi + 1.6, 42], [xi + 1.6, 37], [xi - 1.6, 37]], 6, zc + 17, 0.7);
  for (const s of [-1, 1]) esfera(g, k.blanco, 1, xi + s * 2.4, 39.5, zc + 21.2, 1, 1, 1, 12);
  mastilFino(g, k.sup, xi, 39.5, zc + 23, 7, 4);
  // Sylver (Aster 15) en los patrocinadores de proa y de popa.
  for (const [x, y] of [[17, 92], [-15, 96]] as const) {
    bloque(g, k.sup2, 7, 8, 1.4, x, y, zc - 1.6, 0.2);
    vls(g, x, y, zc - 0.4, 4, 4, 1.3);
  }
  for (const [x, y, r] of [[22, 60, 2.3], [20, 72, 2.3], [24, -40, 1.6], [23, -88, 1.7], [-8, -116, 3.1], [4, -116, 3.1]] as const) avion(g, 'rafale', x, y, zc, r);
  avion(g, 'helo', 18, 4, zc, 1.6, '#5B6766');
  ensena(g, pais, 0, -124, c.altura(-123) - 1, 2.8);
  return normalizar(g, 261.5, {naval: true, manga: 32 / 261.5, proa: 0.5, popa: -0.5, metros: [261.5, 64.4, 50]});
};

/**
 * Portaaviones INS Vikrant (IND): 262 m × 62 m (cifras públicas). Rampa de salto a proa, isla a estribor con las
 * cuatro caras del radar EL/M-2248 MF-STAR y la chimenea, pista en ángulo, MiG-29K en cubierta.
 */
const vikrant = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const c = casco(g, {eslora: 252, manga: 33, francobordo: 12, lanzamiento: 10, proa: 0.38, popa: 0.1, espejo: 0.85, llenado: 2.1,
    redondez: 1.3, ensanche: 0.93, franja: 1.4, borde: 0}, e);
  const zc = 17;
  const contorno: [number, number][] = [[0, 131], [7, 127], [12, 115], [16, 90], [22, 40], [27, -10], [28, -70], [26, -110], [22, -127],
    [-20, -127], [-24, -112], [-28, -70], [-33, -20], [-33, 15], [-26, 55], [-18, 90], [-13, 115], [-7, 127]];
  const ang = (8 * Math.PI) / 180;
  const v = cubiertaVuelo(g, k, c, 'vikrant', contorno, zc, 2.2, (p) => {
    pistaAngulada(p, -2, -125, ang, 150, 20);
    trazo(p, [[-3, -20], [-3, 95]], 'rgba(240,240,232,0.75)', 0.5, [6, 4]);
    trazo(p, [[6, 10], [6, 95]], 'rgba(240,240,232,0.6)', 0.4, [6, 4]);
    ascensor(p, 22, 30, 29, 44);
    ascensor(p, 20, -100, 27, -86);
    for (const [x, y, n] of [[-20, -95, '1'], [-14, -55, '2']] as const) tomaHeli(p, x, y, 4.5, n);
  });
  rampa(g, v, k.sup2, (y) => anchoEn(contorno, y)[0] + 0.3, (y) => anchoEn(contorno, y)[1] - 0.3, 96, 130.5, 6, 'vikrant', 4);
  numeroCasco(g, c, numero, e, 112, 5, 8);
  escoben(g, c, 118, 6.5, 0.85);
  const xi = 24;
  const p1: [number, number][] = [[xi - 3, 14], [xi + 3.5, 14], [xi + 4.5, 10], [xi + 4.5, -28], [xi - 4.5, -28], [xi - 4.5, 10]];
  losa(g, k.sup, p1, 9, zc, 0.94);
  const p2: [number, number][] = [[xi - 2.4, 11], [xi + 2.4, 11], [xi + 3.8, 8], [xi + 3.8, -2], [xi + 2.4, -5], [xi - 2.4, -5], [xi - 3.8, -2], [xi - 3.8, 8]];
  losa(g, k.sup, p2, 10, zc + 9, 0.85);
  for (const i of [7, 1, 3, 5]) {
    const {p, n} = caraLosa(p2, i, 10, 0.85, 0.6);
    aesa(g, 3.4, 3.8, p.add(V(0, 0, zc + 9)), n, 0.3);
  }
  const {p: pv, n: nv} = caraLosa(p2, 0, 10, 0.85, 0.3);
  cristalera(g, 4.2, 1.3, pv.add(V(0, 0, zc + 9)), nv, 4);
  const {p: pl, n: nl} = caraLosa(p1, 4, 9, 0.94, 0.8);
  cristalera(g, 20, 1.4, pl.add(V(0, 0, zc)), nl, 10);
  cilindro(g, k.sup, 1.4, 1.1, 5, xi, 3, zc + 19, 10);
  esfera(g, k.blanco, 1.4, xi, 3, zc + 25.2, 1, 1, 1, 14);
  mastilFino(g, k.sup, xi, 3, zc + 26.6, 5, 3.4);
  tronco(g, k.sup, 7.5, 14, 9, xi, -18, zc + 9, 1, 2.4, 0.6);
  bocaHumo(g, 4.6, 8, xi, -18.5, zc + 18);
  for (const [x, y, r] of [[15, 100, -0.5], [-15, 100, 0.5], [24, -120, -2.6], [-22, -120, 2.6]] as const) patrocinador(g, k, x, y, zc - 0.5, 'ak630', r);
  for (const [x, y, r] of [[18, 75, 2.3], [20, 60, 2.3], [22, 46, 2.3], [24, -48, 1.6], [22, -64, 1.6], [-6, -114, 3.1]] as const) avion(g, 'mig29', x, y, zc, r, '#8D969C');
  avion(g, 'helo', 20, -100, zc, 1.9, '#79838A');
  ensena(g, pais, 0, -123, c.altura(-122) - 1, 2.8);
  return normalizar(g, 262, {naval: true, manga: 31 / 262, proa: 0.5, popa: -0.5, metros: [262, 62, 52]});
};

/**
 * Portahelicópteros Kaga (clase Izumo, JPN), con la proa cuadrada de su conversión para F-35B: 248 m × 38 m (cifras
 * públicas). Cubierta corrida, isla larga a estribor con dos chimeneas y las caras del FCS-3, Phalanx y SeaRAM en los
 * extremos, cinco tomas numeradas y el número en la proa.
 */
const kaga = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const c = casco(g, {eslora: 240, manga: 33, francobordo: 13.5, lanzamiento: 8, proa: 0.34, popa: 0.1, espejo: 0.88, llenado: 2.2,
    redondez: 1.4, ensanche: 0.93, franja: 1.4, borde: 0}, e);
  const zc = 17;
  const contorno: [number, number][] = [[-12, 124], [12, 124], [19, 108], [20, 60], [20, -110], [18, -124], [-18, -124], [-20, -110], [-20, 60],
    [-19, 108]];
  cubiertaVuelo(g, k, c, 'kaga', contorno, zc, 2.4, (p) => {
    trazo(p, [[-4, -118], [-4, 118]], 'rgba(240,240,232,0.8)', 0.5, [6, 4]);
    for (let i = 0; i < 5; i++) tomaHeli(p, -4, -95 + i * 42, 6.5, String(i + 1));
    trazo(p, [[-14, -118], [-14, 118]], 'rgba(232,196,60,0.65)', 0.35);
    rotular(p, numero, -4, 112, 9);
    ascensor(p, -6, 40, 6, 58);
    ascensor(p, 13, -58, 20, -42);
  });
  numeroCasco(g, c, numero, e, 104, 6, 8.5);
  escoben(g, c, 108, 7, 0.85);
  // Isla larga: base, dos chimeneas, puente y el mástil con las caras del FCS-3.
  const xi = 19;
  const p1: [number, number][] = [[xi - 3, 26], [xi + 4, 26], [xi + 5, 22], [xi + 5, -40], [xi - 3, -40], [xi - 4, -36], [xi - 4, 22]];
  losa(g, k.sup, p1, 9, zc, 0.95);
  const p2: [number, number][] = [[xi - 2.6, 22], [xi + 3.6, 22], [xi + 4.2, 18], [xi + 4.2, 4], [xi - 3.4, 4], [xi - 3.4, 18]];
  losa(g, k.sup, p2, 6, zc + 9, 0.92);
  const {p: pv, n: nv} = caraLosa(p2, 0, 6, 0.92, 0.6);
  cristalera(g, 6, 1.5, pv.add(V(0, 0, zc + 9)), nv, 6);
  const {p: pl, n: nl} = caraLosa(p2, 4, 6, 0.92, 0.6);
  cristalera(g, 12, 1.4, pl.add(V(0, 0, zc + 9)), nl, 8);
  const pm: [number, number][] = [[xi - 1.4, 16], [xi + 1.4, 16], [xi + 2.6, 14], [xi + 2.6, 9], [xi - 2.6, 9], [xi - 2.6, 14]];
  losa(g, k.sup, pm, 9, zc + 15, 0.66);
  for (const i of [0, 2, 3, 4]) {
    const {p, n} = caraLosa(pm, i, 9, 0.66, 0.45);
    aesa(g, 2.2, 2.6, p.add(V(0, 0, zc + 15)), n, 0.25);
  }
  mastilFino(g, k.sup, xi, 12, zc + 24, 7, 4.5);
  for (const y of [-6, -26]) {
    tronco(g, k.sup, 6.5, 10, 7, xi + 0.6, y, zc + 9, 0.8, 1.6, 0.6);
    bocaHumo(g, 4, 6, xi + 0.6, y - 0.4, zc + 16);
  }
  for (const [x, y, t, r] of [[14, 118, 'phalanx', -0.4], [-14, 118, 'ram', 0.4], [15, -120, 'ram', -2.7], [-15, -120, 'phalanx', 2.7]] as const) {
    patrocinador(g, k, x, y, zc - 0.6, t, r);
  }
  avion(g, 'f35', 12, 70, zc, 2.3);
  avion(g, 'f35', 12, 54, zc, 2.3);
  for (const [x, y, r] of [[10, -70, 1.6], [10, -88, 1.6], [-4, -95, 0]] as const) avion(g, 'helo', x, y, zc, r, '#7C868D');
  ensena(g, pais, 0, -121, c.altura(-120) - 1, 2.8);
  return normalizar(g, 248, {naval: true, manga: 19 / 248, proa: 0.5, popa: -0.5, metros: [248, 38, 48]});
};

/**
 * Buque de asalto anfibio TCG Anadolu (L-400, TUR), derivado del Juan Carlos I: 231 m × 32 m (cifras públicas). Rampa
 * de salto a proa, isla a estribor, dique inundable con su compuerta en la popa y drones Bayraktar TB3 en cubierta.
 */
const anadolu = (pais: string, numero: string) => {
  const g = new THREE.Group();
  const k = kit(pais);
  const e = k.e;
  const c = casco(g, {eslora: 226, manga: 32, francobordo: 14.5, lanzamiento: 6, proa: 0.3, popa: 0.06, espejo: 0.95, llenado: 2.3,
    redondez: 1.5, ensanche: 0.96, franja: 1.3, borde: 0}, e);
  const zc = 16.5;
  const contorno: [number, number][] = [[-6, 115], [6, 115], [12, 108], [16, 92], [16, -110], [14, -115], [-14, -115], [-16, -110], [-16, 92],
    [-12, 108]];
  const v = cubiertaVuelo(g, k, c, 'anadolu', contorno, zc, 1.8, (p) => {
    trazo(p, [[-2, -110], [-2, 92]], 'rgba(240,240,232,0.8)', 0.5, [6, 4]);
    for (let i = 0; i < 6; i++) tomaHeli(p, -4, -98 + i * 30, 5.5, String(i + 1));
    ascensor(p, -6, -40, 6, -26);
    ascensor(p, -6, -100, 6, -88);
    rotular(p, numero.replace('L-', ''), -3, 78, 9);
  });
  rampa(g, v, k.sup2, (y) => anchoEn(contorno, y)[0] + 0.3, (y) => anchoEn(contorno, y)[1] - 0.3, 88, 114.5, 5, 'anadolu');
  numeroCasco(g, c, numero, e, 94, 4.4, 8);
  escoben(g, c, 100, 6.5, 0.8);
  // Compuerta del dique en el espejo de popa.
  puerta(g, 15, 9, V(0, -113.05, 5.6), V(0, -1, 0), '#6C7378');
  const xi = 14;
  const p1: [number, number][] = [[xi - 2.6, 14], [xi + 3.4, 14], [xi + 4.4, 10], [xi + 4.4, -30], [xi - 3.4, -30], [xi - 3.4, 10]];
  losa(g, k.sup, p1, 9, zc, 0.94);
  const p2: [number, number][] = [[xi - 2.2, 10], [xi + 2.8, 10], [xi + 3.6, 7], [xi + 3.6, -6], [xi - 2.8, -6], [xi - 2.8, 7]];
  losa(g, k.sup, p2, 6, zc + 9, 0.9);
  const {p: pv, n: nv} = caraLosa(p2, 0, 6, 0.9, 0.6);
  cristalera(g, 4.6, 1.4, pv.add(V(0, 0, zc + 9)), nv, 4);
  const {p: pl, n: nl} = caraLosa(p1, 4, 9, 0.94, 0.8);
  cristalera(g, 16, 1.3, pl.add(V(0, 0, zc)), nl, 10);
  losa(g, k.sup, [[xi - 1.4, 5], [xi + 1.4, 5], [xi + 2, 3], [xi + 2, -1], [xi - 2, -1], [xi - 2, 3]], 8, zc + 15, 0.6);
  const r3 = caja(g, k.oscuro, 4.6, 0.8, 2.2, xi, 2, zc + 23);
  r3.rotation.z = 0.5;
  mastilFino(g, k.sup, xi, 2, zc + 25.2, 5, 3);
  tronco(g, k.sup, 6.5, 10, 6, xi + 0.4, -20, zc + 9, 0.8, 1.6, 0.6);
  bocaHumo(g, 4, 6, xi + 0.4, -20.4, zc + 15);
  for (const [x, y, r] of [[11, 106, -0.4], [-12, -110, 2.7]] as const) patrocinador(g, k, x, y, zc - 0.5, 'phalanx', r);
  for (const [x, y, r] of [[6, 60, 2.4], [6, 48, 2.4], [6, 36, 2.4], [-8, -70, 0.2], [-8, -55, 0.2]] as const) avion(g, 'tb3', x, y, zc, r);
  avion(g, 'helo', 6, -100, zc, 1.6, '#6E7A70');
  avion(g, 'helo', -4, -36, zc, 0, '#6E7A70');
  ensena(g, pais, 0, -113, zc - 3, 2.6);
  return normalizar(g, 231, {naval: true, manga: 16 / 231, proa: 0.5, popa: -0.5, metros: [231, 32, 45]});
};

// ── Submarinos ──────────────────────────────────────────────────────────────────────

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
const mastilesVela = (g: THREE.Object3D, y: number, z: number, n: number) => {
  const m = std('#3A3E42', 0.4, 0.45);
  for (let i = 0; i < n; i++) fina(cilindro(g, m, 0.22 - i * 0.02, 0.18 - i * 0.02, 1.6 + (i % 2) * 1.2, 0, y - i * 1.5, z, 8));
};

/** Cubierta de paseo (casing) del lomo: franja antideslizante algo más clara con escotillas. */
const lomo = (g: THREE.Object3D, y0: number, y1: number, z: number, ancho: number) => {
  // La textura de cubierta es clara: se tiñe al gris oscuro del casco para que el paseo se lea apenas más claro.
  calco(g, texCubierta(), ancho, y1 - y0, 0, (y0 + y1) / 2, z, 0, '#4E5357');
};

/**
 * SSBN clase Borei (proyecto 955A, RUS): 170 m × 13,5 m (cifras públicas). Vela adelantada, joroba de los 16 tubos
 * de Bulava, propulsión a chorro con tobera y timones horizontales con aletas en las puntas.
 */
const borei = (pais: string) => {
  const g = new THREE.Group();
  const L = 170;
  const R = 6.75;
  const zc = -R * 0.5;
  const m = anecoico('#232628', [22, 70]);
  revolucion(g, m, perfilSub(L, R, 0.13, 0.26, 0.28), 32, 0, 0, zc);
  const zt = zc + R;
  vela(g, m, 58, 21, 4.4, zt - 1.2, 10.2);
  mastilesVela(g, 52, zt + 9, 4);
  // Joroba de los tubos: casco de revolución aplanado y ensanchado sobre el lomo.
  const j = revolucion(g, m, [[-42, 0.0001], [-36, 3.2], [-26, 4.4], [30, 4.4], [36, 3.2], [40, 0.0001]], 20, 0, 0, zt - 1.6);
  j.scale.set(1.15, 1, 0.95);
  calco(g, texTubos(8, 2), 7.4, 30, 0, -2, zt + 2.6);
  lomo(g, 38, 70, zt - 0.05, 2.6);
  // Cola: tobera, timones en cruz y planos con aletas en las puntas.
  tobera(g, std('#2B2E30', 0.5, 0.3), -84, zc, 2.6, 6);
  plano(g, m, [[0, -70], [7.5, -73], [7.5, -77], [0, -78]], 0.6, zc);
  for (const s of [-1, 1]) aleta(g, m, [[-73, zc - 2], [-77, zc - 2], [-77.5, zc + 2.4], [-74.5, zc + 2.4]], 0.4, s * 7.5);
  aleta(g, m, [[-70, zc + 4.5], [-78, zc + 3.1], [-79, zt + 4.2], [-74, zt + 4.2]], 0.7);
  topeVela(g, pais, 44, zt + 9, 2.2);
  return normalizar(g, L, {naval: true, manga: R / L, proa: 0.5, popa: -0.5, sub: true, metros: [170, 13.5, 13]});
};

/**
 * SSBN Type 094 (clase Jin, CHN): 137 m × 11 m (cifras públicas aproximadas). Vela con timones de inmersión, joroba
 * de los 12 tubos de JL-2/JL-3, hélice de siete palas y timones en cruz.
 */
const type094 = (pais: string) => {
  const g = new THREE.Group();
  const L = 137;
  const R = 5.5;
  const zc = -R * 0.5;
  const m = anecoico('#2C3236', [18, 56]);
  revolucion(g, m, perfilSub(L, R, 0.12, 0.25, 0.1), 32, 0, 0, zc);
  const zt = zc + R;
  vela(g, m, 46, 15, 3.6, zt - 1, 8.4);
  plano(g, m, [[0, 41], [6.2, 39.5], [6.2, 37.5], [0, 37]], 0.45, zt + 5.2);
  mastilesVela(g, 42, zt + 7.4, 3);
  const j = revolucion(g, m, [[-30, 0.0001], [-25, 2.8], [-18, 3.8], [22, 3.8], [27, 2.8], [31, 0.0001]], 20, 0, 0, zt - 1.2);
  j.scale.set(1.15, 1, 1);
  calco(g, texTubos(6, 2), 6.6, 22.5, 0, 2, zt + 2.6);
  lomo(g, 30, 58, zt - 0.05, 2.2);
  helice(g, -68.6, zc, 3.4, 7);
  plano(g, m, [[0, -57], [6, -60], [6, -63], [0, -64]], 0.5, zc);
  aleta(g, m, [[-57, zc + 3.4], [-64, zc + 1.8], [-64.6, zt + 3.4], [-60.4, zt + 3.4]], 0.6);
  topeVela(g, pais, 39, zt + 7.4, 1.9);
  return normalizar(g, L, {naval: true, manga: R / L, proa: 0.5, popa: -0.5, sub: true, metros: [137, 11, 11]});
};

/**
 * SSN clase Astute (GBR): 97 m × 11,3 m (cifras públicas). Vela alta con el carenado bulboso en su pie de proa,
 * propulsión a chorro y timones en cruz.
 */
const astute = (pais: string) => {
  const g = new THREE.Group();
  const L = 97;
  const R = 5.65;
  const zc = -R * 0.5;
  const m = anecoico('#25282A', [18, 40]);
  revolucion(g, m, perfilSub(L, R, 0.16, 0.3, 0.32), 32, 0, 0, zc);
  const zt = zc + R;
  vela(g, m, 31, 14, 3.4, zt - 1, 8.2);
  esfera(g, m, 2.4, 0, 29.6, zt + 0.4, 0.75, 1.3, 0.9, 16);
  mastilesVela(g, 27, zt + 7.2, 4);
  lomo(g, 14, 36, zt - 0.05, 2);
  tobera(g, std('#2B2E30', 0.5, 0.3), -48.5, zc, 2.2, 5);
  plano(g, m, [[0, -36], [6.5, -39], [6.5, -42], [0, -43]], 0.5, zc);
  aleta(g, m, [[-36, zc + 4.4], [-43, zc + 3.2], [-44, zt + 3.4], [-40, zt + 3.4]], 0.6);
  topeVela(g, pais, 21, zt + 7.2, 1.8);
  return normalizar(g, L, {naval: true, manga: R / L, proa: 0.5, popa: -0.5, sub: true, metros: [97, 11.3, 11]});
};

/**
 * Submarino de misiles balísticos clase Sinpo (Gorae, PRK), genérico: 67 m × 6,6 m (estimaciones de imágenes de
 * satélite; incierto). Vela grande con el tubo del misil balístico en su interior (la tapa, arriba), timones en la
 * vela, hélice y timones en cruz.
 */
const sinpo = (pais: string) => {
  const g = new THREE.Group();
  const L = 67;
  const R = 3.3;
  const zc = -R * 0.45;
  const m = anecoico('#33383A', [10, 28]);
  revolucion(g, m, perfilSub(L, R, 0.15, 0.28, 0.1), 28, 0, 0, zc);
  const zt = zc + R;
  vela(g, m, 14, 13, 3.2, zt - 0.8, 6.6);
  plano(g, m, [[0, 11], [4.4, 9.8], [4.4, 8.4], [0, 8]], 0.35, zt + 3.6);
  cilindro(g, std('#2A2E31', 0.6, 0.3), 1.2, 1.2, 0.12, 0, 6, zt + 5.8, 16);
  mastilesVela(g, 11.5, zt + 5.8, 2);
  lomo(g, 8, 26, zt - 0.05, 1.4);
  helice(g, -33.4, zc, 1.8, 6);
  plano(g, m, [[0, -24], [3.6, -26.5], [3.6, -28.5], [0, -29.5]], 0.35, zc);
  aleta(g, m, [[-24, zc + 2.6], [-29.5, zc + 1.5], [-30, zt + 2.4], [-27, zt + 2.4]], 0.4);
  topeVela(g, pais, 3, zt + 5.8, 1.4);
  return normalizar(g, L, {naval: true, manga: R / L, proa: 0.5, popa: -0.5, sub: true, metros: [67, 6.6, 9]});
};

/**
 * Submarino convencional clase Kilo (proyecto 636.3, RUS; también CHN, IND, IRN, VNM, DZA): 73,8 m × 9,9 m (cifras
 * públicas). Casco grueso de proa roma, cubierta corrida y plana (casing) de lado a lado, vela de techo plano,
 * hélice de siete palas y timones en cruz.
 */
const kilo = (pais: string, numero: string | null) => {
  const g = new THREE.Group();
  const L = 73.8;
  const R = 4.95;
  const zc = -R * 0.55;
  const m = anecoico('#2A2D2F', [14, 30]);
  revolucion(g, m, perfilSub(L, R, 0.2, 0.3, 0.12), 28, 0, 0, zc);
  const zt = zc + R;
  // Casing: lomo plano y ancho que corre casi de proa a popa.
  planta(g, m, simetrica([[0, 30], [1.6, 28], [2.4, 22], [2.6, 0], [2.4, -18], [1.2, -26], [0, -27]]), 1.2, zt - 0.9, 0.3);
  lomo(g, -20, 26, zt + 0.32, 3.2);
  vela(g, m, 14, 13, 3.6, zt, 6.4);
  caja(g, m, 2.4, 6, 0.3, 0, 7.6, zt + 6.4);
  mastilesVela(g, 10, zt + 6.6, 4);
  if (numero) {
    const e = esquema(pais);
    for (const s of [-1, 1]) fina(panel(g, matNumero(numero, e), 3.2, 1.6, 0.01, V(s * 1.62, 9, zt + 4.4), V(s, 0, 0))).userData.sinAO = true;
  }
  helice(g, -37.2, zc, 2.6, 7);
  plano(g, m, [[0, -27], [5, -30], [5, -32.5], [0, -33.5]], 0.45, zc);
  aleta(g, m, [[-27, zt - 0.6], [-33.5, zt - 0.6], [-34, zt + 2.8], [-30.6, zt + 2.8]], 0.5);
  topeVela(g, pais, 2, zt + 6.4, 1.5);
  return normalizar(g, L, {naval: true, manga: R / L, proa: 0.5, popa: -0.5, sub: true, metros: [73.8, 9.9, 12]});
};

// ── Catálogo ────────────────────────────────────────────────────────────────────

/** Cada pieza estrena sus materiales y, al final, se funden sus mallas por material. */
const nueva = (clave: string, origen: string, f: (pais: string) => THREE.Group) => (pais?: string) => {
  const p = (pais ?? origen).toUpperCase();
  mats = new Map();
  const g = f(p);
  compactar(g, `${clave}|${p}`);
  return g;
};

const numero = (tabla: Record<string, string>, pais: string, defecto: string) => tabla[pais] ?? defecto;

export const ARMAS_BUQUES: Record<string, Arma> = {
  'type-055': {nombre: 'Type 055 Renhai (destructor)', tipo: 'buque', origen: 'CHN', paises: ['CHN'], metros: [180, 20, 42],
    crear: nueva('type-055', 'CHN', (p) => type055(p, numero({CHN: '101'}, p, '101')))},
  'type-052d': {nombre: 'Type 052D Luyang III (destructor)', tipo: 'buque', origen: 'CHN', paises: ['CHN'], metros: [157, 17, 38],
    crear: nueva('type-052d', 'CHN', (p) => type052d(p, '173'))},
  gorshkov: {nombre: 'Almirante Gorshkov (fragata)', tipo: 'buque', origen: 'RUS', paises: ['RUS'], metros: [135, 16, 34],
    crear: nueva('gorshkov', 'RUS', (p) => gorshkov(p, '454'))},
  fremm: {nombre: 'FREMM (fragata)', tipo: 'buque', origen: 'FRA', paises: ['FRA', 'ITA', 'EGY', 'MAR', 'IDN'], metros: [142, 19.7, 36],
    crear: nueva('fremm', 'FRA', (p) => fremm(p, numero({FRA: 'D650', ITA: 'F590', EGY: '1001', MAR: '701', IDN: '370'}, p, 'D650')))},
  maya: {nombre: 'Clase Maya (destructor Aegis)', tipo: 'buque', origen: 'JPN', paises: ['JPN'], metros: [170, 21, 52],
    crear: nueva('maya', 'JPN', (p) => aegis(p, '179', {eslora: 170, manga: 21, francobordo: 7.2, alto: 9, canonY: 64,
      vlsProa: [[50, 8, 8]], vlsPopa: [[-40, 4, 8]], ciwsProa: 'phalanx', ciwsPopa: 'phalanx', sup: [10, 40], mastil: 'cerrado',
      chimeneas: [-6, -26], ssm: [4, -16], hangar: [-60, -45], spy: 2.0, numeroY: 70}))},
  sejong: {nombre: 'Sejong el Grande KDX-III (destructor Aegis)', tipo: 'buque', origen: 'KOR', paises: ['KOR'], metros: [165.9, 21.4, 54],
    crear: nueva('sejong', 'KOR', (p) => aegis(p, '991', {eslora: 165.9, manga: 21.4, francobordo: 7.4, alto: 10, canonY: 63,
      vlsProa: [[50.5, 6, 8], [41, 4, 8]], vlsPopa: [[-38, 6, 8]], ciwsProa: 'goalkeeper', ciwsPopa: 'ram', sup: [6, 34], mastil: 'torre',
      chimeneas: [-6, -24], ssm: [4, -15], hangar: [-60, -46], spy: 2.1, numeroY: 68}))},
  hobart: {nombre: 'Clase Hobart (destructor Aegis)', tipo: 'buque', origen: 'AUS', paises: ['AUS'], metros: [146.7, 18.6, 46],
    crear: nueva('hobart', 'AUS', (p) => aegis(p, '39', {eslora: 146.7, manga: 18.6, francobordo: 6.6, alto: 10.5, canonY: 54,
      vlsProa: [[41, 6, 8]], vlsPopa: [], ciwsProa: 'phalanx', ciwsPopa: 'phalanx', sup: [8, 34], mastil: 'celosia',
      chimeneas: [-10], ssm: [4, -21], hangar: [-50, -34], spy: 1.9, numeroY: 58}))},
  'saar-6': {nombre: "Sa'ar 6 (corbeta)", tipo: 'buque', origen: 'DEU', paises: ['ISR'], metros: [90, 13.5, 26],
    crear: nueva('saar-6', 'ISR', (p) => saar6(p))},
  jamaran: {nombre: 'IRIS Jamaran (fragata Moudge)', tipo: 'buque', origen: 'IRN', paises: ['IRN'], metros: [94, 11.1, 25],
    crear: nueva('jamaran', 'IRN', (p) => jamaran(p, '76'))},
  fujian: {nombre: 'Fujian Type 003 (portaaviones)', tipo: 'buque', origen: 'CHN', paises: ['CHN'], metros: [316, 76, 60],
    crear: nueva('fujian', 'CHN', (p) => fujian(p, '18'))},
  kuznetsov: {nombre: 'Almirante Kuznetsov (portaaviones)', tipo: 'buque', origen: 'RUS', paises: ['RUS'], metros: [305, 72, 61],
    crear: nueva('kuznetsov', 'RUS', (p) => kuznetsov(p, '063'))},
  'queen-elizabeth': {nombre: 'Queen Elizabeth (portaaviones)', tipo: 'buque', origen: 'GBR', paises: ['GBR'], metros: [284, 73, 56],
    crear: nueva('queen-elizabeth', 'GBR', (p) => queenElizabeth(p, 'QE'))},
  'charles-de-gaulle': {nombre: 'Charles de Gaulle (portaaviones)', tipo: 'buque', origen: 'FRA', paises: ['FRA'], metros: [261.5, 64.4, 50],
    crear: nueva('charles-de-gaulle', 'FRA', (p) => charlesDeGaulle(p, '91'))},
  vikrant: {nombre: 'INS Vikrant (portaaviones)', tipo: 'buque', origen: 'IND', paises: ['IND'], metros: [262, 62, 52],
    crear: nueva('vikrant', 'IND', (p) => vikrant(p, 'R11'))},
  kaga: {nombre: 'Kaga, clase Izumo (portaaviones ligero)', tipo: 'buque', origen: 'JPN', paises: ['JPN'], metros: [248, 38, 48],
    crear: nueva('kaga', 'JPN', (p) => kaga(p, '184'))},
  anadolu: {nombre: 'TCG Anadolu (buque de asalto)', tipo: 'buque', origen: 'TUR', paises: ['TUR'], metros: [231, 32, 45],
    crear: nueva('anadolu', 'TUR', (p) => anadolu(p, 'L-400'))},
  borei: {nombre: 'Borei (submarino nuclear lanzamisiles)', tipo: 'submarino', origen: 'RUS', paises: ['RUS'], metros: [170, 13.5, 13],
    crear: nueva('borei', 'RUS', (p) => borei(p))},
  'type-094': {nombre: 'Type 094 Jin (submarino nuclear lanzamisiles)', tipo: 'submarino', origen: 'CHN', paises: ['CHN'], metros: [137, 11, 11],
    crear: nueva('type-094', 'CHN', (p) => type094(p))},
  astute: {nombre: 'Clase Astute (submarino nuclear de ataque)', tipo: 'submarino', origen: 'GBR', paises: ['GBR'], metros: [97, 11.3, 11],
    crear: nueva('astute', 'GBR', (p) => astute(p))},
  sinpo: {nombre: 'Clase Sinpo (submarino lanzamisiles)', tipo: 'submarino', origen: 'PRK', paises: ['PRK'], metros: [67, 6.6, 9],
    crear: nueva('sinpo', 'PRK', (p) => sinpo(p))},
  kilo: {nombre: 'Clase Kilo 636 (submarino convencional)', tipo: 'submarino', origen: 'RUS', paises: ['RUS', 'CHN', 'IND', 'IRN', 'VNM', 'DZA'],
    metros: [73.8, 9.9, 12], crear: nueva('kilo', 'RUS', (p) => kilo(p, numero({IRN: '901', IND: 'S63', VNM: 'HQ-182', DZA: '031'}, p, '') || null))},
};
