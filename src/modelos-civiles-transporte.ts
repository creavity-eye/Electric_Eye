// Catálogo civil: transporte, logística y vehículos. Piezas procedimentales con proporciones reales.
// Cada pieza se construye en metros con las medidas públicas de su clase de referencia y se normaliza a largo 1 (como
// src/modelos-reales.ts). Ejes: x = derecha (estribor), y = adelante (proa / morro), z = arriba; z = 0 es el suelo (o la
// flotación en los buques; los aviones tienen el origen en el eje del fuselaje porque vuelan).
// Acabado "maqueta de lujo": materiales PBR (pintura con barniz, cristal, goma, aluminio), degradado de oclusión por
// vértice para que nada se vea plano y luces emisivas pequeñas (faros, luces de navegación).
// Genérico a propósito: siluetas reconocibles por clase, sin logotipos, marcas ni libreas de empresas reales.
import * as THREE from 'three';
import {mergeGeometries, toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {azar, texDesgaste} from './kit-vehiculos';

type V3 = [number, number, number];

// ── Geometrías y materiales compartidos ─────────────────────────────────────────────────

const geos = new Map<string, THREE.BufferGeometry>();
const memo = (k: string, f: () => THREE.BufferGeometry) => {
  let g = geos.get(k);
  if (!g) {
    g = f();
    geos.set(k, g);
  }
  return g;
};

const mats = new Map<string, THREE.Material>();
const mat = (k: string, f: () => THREE.Material) => {
  let m = mats.get(k);
  if (!m) {
    m = f();
    mats.set(k, m);
  }
  return m;
};

/** Pintura o plástico (estándar). Todas llevan color por vértice: el degradado de oclusión lo multiplica. */
const lacado = (color: string, rug = 0.55, metal = 0.05) =>
  mat(`l${color}|${rug}|${metal}`, () => new THREE.MeshStandardMaterial({color, roughness: rug, metalness: metal, vertexColors: true}));
/** Pintura de automóvil: base metalizada con capa de barniz (brillo nítido encima de un reflejo suave). */
const carroceria = (color: string, metal = 0.45) => mat(`p${color}|${metal}`, () => new THREE.MeshPhysicalMaterial({color, metalness: metal,
  roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, vertexColors: true}));
/** Metal desnudo (aluminio, cromo, acero inoxidable). */
const metal = (color: string, rug = 0.3, plano = false) => mat(`m${color}|${rug}|${plano}`, () => new THREE.MeshStandardMaterial({color,
  roughness: rug, metalness: 0.85, vertexColors: true, flatShading: plano}));
const cristal = () => mat('cristal', () => new THREE.MeshPhysicalMaterial({color: '#18232D', roughness: 0.04, metalness: 0.3,
  clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.5, vertexColors: true}));
const goma = () => lacado('#1C1D1F', 0.92, 0);
/** Luz emisiva (faros, pilotos, luces de navegación); no recibe sombra. */
const luz = (color: string, intensidad = 2) => mat(`e${color}|${intensidad}`, () => new THREE.MeshStandardMaterial({color,
  emissive: color, emissiveIntensity: intensidad, roughness: 0.4, vertexColors: true}));

/** Lienzo pintado una vez y compartido (corrugado, balcones, álabes, reflejos). Repetible. */
const texturas = new Map<string, THREE.CanvasTexture>();
const lienzo = (clave: string, w: number, h: number, dibujar: (c: CanvasRenderingContext2D, w: number, h: number) => void) => {
  let t = texturas.get(clave);
  if (!t) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    dibujar(cv.getContext('2d')!, w, h);
    t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    texturas.set(clave, t);
  }
  return t;
};
/** Variante de dos caras de un material (chapas abiertas: guardabarros). */
const doble = (m: THREE.Material) => mat(`${m.uuid}|2`, () => {
  const c = m.clone();
  c.side = THREE.DoubleSide;
  return c;
});

/** Rejilla de radiador: lamas oscuras con canto iluminado y marco. */
const rejilla = () => mat('rejilla', () => new THREE.MeshStandardMaterial({map: lienzo('rejilla', 128, 128, (c, w, h) => {
  c.fillStyle = '#2B2D30';
  c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 8) {
    c.fillStyle = '#0E0F11';
    c.fillRect(4, y + 2, w - 8, 4);
    c.fillStyle = 'rgba(255,255,255,0.16)';
    c.fillRect(4, y + 6, w - 8, 1);
  }
  c.strokeStyle = '#55595D';
  c.lineWidth = 4;
  c.strokeRect(2, 2, w - 4, h - 4);
}), roughness: 0.55, metalness: 0.5, vertexColors: true}));

/**
 * Degradado de oclusión por vértice: la base de cada pieza un poco más oscura que su techo y las caras que miran al
 * suelo, más todavía. Multiplica el color por vértice que ya tuviera la geometría.
 */
const ao = (geo: THREE.BufferGeometry, abajo = 0.62) => {
  geo.computeBoundingBox();
  const b = geo.boundingBox!;
  const p = geo.attributes.position;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const n = geo.attributes.normal;
  const previo = geo.attributes.color as THREE.BufferAttribute | undefined;
  const c = new Float32Array(p.count * 3);
  const alto = Math.max(1e-6, b.max.z - b.min.z);
  for (let i = 0; i < p.count; i++) {
    const t = (p.getZ(i) - b.min.z) / alto;
    let f = abajo + (1 - abajo) * Math.sqrt(t);
    if (n.getZ(i) < -0.5) f *= 0.72;
    for (let k = 0; k < 3; k++) c[i * 3 + k] = f * (previo ? previo.getComponent(i, k) : 1);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
};

/** Color por vértice según la posición (bandas de librea, cristales del morro, vientre gris de un avión). */
const colorear = (geo: THREE.BufferGeometry, f: (x: number, y: number, z: number, nz: number) => string | null) => {
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const c = new Float32Array(p.count * 3);
  const col = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const v = f(p.getX(i), p.getY(i), p.getZ(i), n.getZ(i));
    if (v) col.set(v).convertSRGBToLinear();
    else col.setRGB(1, 1, 1);
    col.toArray(c, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
};

const poner = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
  if (!geo.attributes.color) ao(geo);
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  g.add(o);
  return o;
};

const gCaja = (w: number, l: number, h: number) => memo(`c${w}|${l}|${h}`, () => new THREE.BoxGeometry(w, l, h).translate(0, 0, h / 2));
/** Caja con centro en (x, y) y base en z. */
const caja = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number) =>
  poner(g, gCaja(w, l, h), m, x, y, z);
const gCajaR = (w: number, l: number, h: number, r: number) =>
  memo(`r${w}|${l}|${h}|${r}`, () => new RoundedBoxGeometry(w, l, h, 2, Math.min(r, w / 2, l / 2, h / 2) * 0.999).translate(0, 0, h / 2));
/** Caja con aristas redondeadas (cabinas, contenedores, carrocerías de autobús). */
const cajaR = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, r: number, x: number, y: number, z: number) =>
  poner(g, gCajaR(w, l, h, r), m, x, y, z);
/** Cilindro vertical con base en z. */
const cilZ = (g: THREE.Object3D, m: THREE.Material, r1: number, r2: number, h: number, x: number, y: number, z: number, lados = 16) =>
  poner(g, memo(`z${r1}|${r2}|${h}|${lados}`, () => new THREE.CylinderGeometry(r2, r1, h, lados).rotateX(Math.PI / 2).translate(0, 0, h / 2)),
    m, x, y, z);
/** Cilindro tumbado a lo largo de y, centrado en (x, y, z). */
const cilY = (g: THREE.Object3D, m: THREE.Material, r: number, largo: number, x: number, y: number, z: number, lados = 16) =>
  poner(g, memo(`y${r}|${largo}|${lados}`, () => new THREE.CylinderGeometry(r, r, largo, lados)), m, x, y, z);
/** Cilindro tumbado a lo largo de x, centrado en (x, y, z). */
const cilX = (g: THREE.Object3D, m: THREE.Material, r: number, largo: number, x: number, y: number, z: number, lados = 16) =>
  poner(g, memo(`x${r}|${largo}|${lados}`, () => new THREE.CylinderGeometry(r, r, largo, lados).rotateZ(Math.PI / 2)), m, x, y, z);
const esfera = (g: THREE.Object3D, m: THREE.Material, r: number, x: number, y: number, z: number) =>
  poner(g, memo(`s${r}`, () => new THREE.SphereGeometry(r, 12, 8)), m, x, y, z);

/** Barra recta entre dos puntos (tirantes, celosías, barandillas). */
const barra = (g: THREE.Object3D, m: THREE.Material, a: V3, b: V3, r: number, lados = 6) => {
  const va = new THREE.Vector3(...a);
  const d = new THREE.Vector3(...b).sub(va);
  const o = poner(g, memo(`b${r}|${lados}`, () => ao(new THREE.CylinderGeometry(r, r, 1, lados), 0.9)), m);
  o.scale.set(1, d.length(), 1);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  o.position.copy(va).addScaledVector(d, 0.5);
  return o;
};

/** Polígono plano (cristales sobre caras inclinadas), por las dos caras. */
const poligono = (g: THREE.Object3D, m: THREE.Material, pts: V3[]) => {
  const pos: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) pos.push(...pts[0], ...pts[i], ...pts[i + 1], ...pts[0], ...pts[i + 1], ...pts[i]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return poner(g, ao(geo, 1), m);
};

/** Perfil lateral (y, z) extruido a lo ancho (x), centrado en x = 0; con bisel opcional. */
const gPerfil = (clave: string, pts: [number, number][], ancho: number, bisel = 0) => memo(`f${clave}`, () => {
  const s = new THREE.Shape(pts.map(([y, z]) => new THREE.Vector2(y, z)));
  const geo = new THREE.ExtrudeGeometry(s, {depth: ancho - 2 * bisel, bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel,
    bevelSegments: 3, curveSegments: 12});
  // (X, Y, Z) de la extrusión → (x = Z, y = X, z = Y): una rotación (permutación cíclica), conserva las normales.
  geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1));
  geo.translate(-(ancho - 2 * bisel) / 2, 0, 0);
  // Normales suavizadas en los biseles y vivas en las aristas de verdad (cantos con brillo, caras planas).
  return toCreasedNormals(geo, 0.6);
});

/** Planta (x, y) extruida hacia arriba desde z = 0. */
const gPlanta = (clave: string, pts: [number, number][], alto: number) => memo(`h${clave}|${alto}`, () =>
  new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), {depth: alto, bevelEnabled: false,
    curveSegments: 10}));

// ── Taller: secciones extruidas, chapa con paneles y pintura con desgaste ───────────────
// Lo que sube las piezas pesadas (locomotora, grúas, superestructuras) al nivel de la maquinaria civil aprobada
// (src/modelos-civiles-ciudad.ts, src/kit-vehiculos.ts): perfiles con bisel y normales con pliegue en lugar de cajas,
// texturas de lienzo con semilla fija (juntas, puertas, rejillas, ventanas, regueros) y barniz con desgaste.

/** Coordenadas de textura en metros por proyección de caja (u, v según la cara): la textura mide lo mismo en todas. */
const uvMetros = (geo: THREE.BufferGeometry) => {
  if (geo.userData.uvMetros) return geo;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [ax, ay, az] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    if (az >= ax && az >= ay) {
      uv[i * 2] = p.getX(i);
      uv[i * 2 + 1] = p.getY(i);
    } else if (ax >= ay) {
      uv[i * 2] = p.getY(i);
      uv[i * 2 + 1] = p.getZ(i);
    } else {
      uv[i * 2] = p.getX(i);
      uv[i * 2 + 1] = p.getZ(i);
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.userData.uvMetros = true;
  return geo;
};

/**
 * Sección (x, z) extruida a lo largo de y, de y0 a y1, con bisel y normales con pliegue (capós, cabinas, vigas cajón,
 * depósitos). uv en metros: en los costados u = z (altura) y v = y; en techos, suelos y testeros u = uTecho (una franja
 * lisa de la textura de paneles) y v = y.
 */
const gSeccion = (clave: string, pts: [number, number][], y0: number, y1: number, bisel = 0, uTecho = 3.05) => memo(`sec${clave}`, () => {
  const depth = Math.max(0.01, y1 - y0 - 2 * bisel);
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
  const geo = new THREE.ExtrudeGeometry(s, {depth, bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel * 0.8,
    bevelSegments: 3, curveSegments: 10});
  // (X, Y, Z) de la extrusión → (x = X, y = −Z, z = Y): una rotación (conserva el sentido de las caras).
  geo.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1)).translate(0, y1 - bisel, 0);
  const out = toCreasedNormals(geo, 0.6);
  const p = out.attributes.position;
  const n = out.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : uTecho;
    uv[i * 2 + 1] = p.getY(i);
  }
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
});

/** Contorno de un rectángulo de ancho w (centrado en x) y alto h (desde z0) con las esquinas redondeadas. */
const rectRedondo = (w: number, h: number, r: number, z0 = 0, rAbajo = 0): [number, number][] => {
  const pts: [number, number][] = [];
  const arco = (cx: number, cz: number, rr: number, a0: number, a1: number) => {
    if (rr <= 0) {
      pts.push([cx, cz]);
      return;
    }
    for (let i = 0; i <= 6; i++) {
      const a = a0 + ((a1 - a0) * i) / 6;
      pts.push([cx + Math.cos(a) * rr, cz + Math.sin(a) * rr]);
    }
  };
  arco(-w / 2 + rAbajo, z0 + rAbajo, rAbajo, Math.PI, Math.PI * 1.5);
  arco(w / 2 - rAbajo, z0 + rAbajo, rAbajo, -Math.PI / 2, 0);
  arco(w / 2 - r, z0 + h - r, r, 0, Math.PI / 2);
  arco(-w / 2 + r, z0 + h - r, r, Math.PI / 2, Math.PI);
  return pts;
};

/** Textura repetida en metros: copia del lienzo con su propio repeat (u mide `mu` metros y v `mv`). */
const enMetros = (t: THREE.CanvasTexture, mu: number, mv = mu) => {
  const k = `${t.uuid}|${mu}|${mv}`;
  let c = texturas.get(k);
  if (!c) {
    c = t.clone();
    c.wrapS = c.wrapT = THREE.RepeatWrapping;
    c.repeat.set(1 / mu, 1 / mv);
    c.needsUpdate = true;
    texturas.set(k, c);
  }
  return c;
};

/**
 * Chapa de capó con puertas (tesela de 3,2 m de alto × 1,2 m de largo, u = altura, v = largo): junta vertical de
 * puerta, juntas de zócalo y alero, tirador, rejilla de lamas en lo alto, regueros de hollín desde el techo y polvo
 * abajo. La franja u > 2,95 m es el techo (liso, con hollín). Se multiplica por el color de la pintura.
 */
const texCapo = () => lienzo('capo', 512, 256, (c, w, h) => {
  const r = azar(203);
  const px = w / 3.2;
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  // Junta vertical de puerta (v = 0) con su canto iluminado, y juntas de zócalo y alero.
  c.fillStyle = 'rgba(30,30,30,0.55)';
  c.fillRect(0.12 * px, 0, 2.8 * px, 3);
  c.fillStyle = 'rgba(255,255,255,0.5)';
  c.fillRect(0.12 * px, 3, 2.8 * px, 1);
  for (const u of [0.12, 2.92]) {
    c.fillStyle = 'rgba(30,30,30,0.5)';
    c.fillRect(u * px, 0, 3, h);
  }
  // Tirador y cerradura.
  c.fillStyle = 'rgba(40,40,40,0.75)';
  c.fillRect(1.3 * px, 14, 0.06 * px, 26);
  c.fillRect(1.5 * px, 18, 0.05 * px, 8);
  // Rejilla de lamas (entrada de aire del motor) en lo alto de cada puerta.
  for (let u = 2.15; u < 2.55; u += 0.045) {
    c.fillStyle = 'rgba(20,20,20,0.6)';
    c.fillRect(u * px, 40, 0.025 * px, h - 80);
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.fillRect((u + 0.026) * px, 40, 2, h - 80);
  }
  // Polvo y barro abajo; hollín que baja del techo en regueros.
  const pol = c.createLinearGradient(0, 0, 0.7 * px, 0);
  pol.addColorStop(0, 'rgba(120,95,70,0.35)');
  pol.addColorStop(1, 'rgba(120,95,70,0)');
  c.fillStyle = pol;
  c.fillRect(0, 0, 0.7 * px, h);
  for (let i = 0; i < 7; i++) {
    const v = r() * h;
    const largo = (0.6 + r() * 1.4) * px;
    const g = c.createLinearGradient(2.95 * px, 0, 2.95 * px - largo, 0);
    g.addColorStop(0, `rgba(40,36,32,${0.05 + r() * 0.07})`);
    g.addColorStop(1, 'rgba(40,36,32,0)');
    c.fillStyle = g;
    c.fillRect(2.95 * px - largo, v, largo, 2 + r() * 5);
  }
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(60,52,44,${r() * 0.08})`;
    c.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
  }
  // Techo: hollín en manchas.
  for (let i = 0; i < 40; i++) {
    c.fillStyle = `rgba(35,32,30,${0.04 + r() * 0.07})`;
    c.beginPath();
    c.arc((2.97 + r() * 0.2) * px, r() * h, 3 + r() * 12, 0, Math.PI * 2);
    c.fill();
  }
});

/** Pintura de locomotora o grúa: barniz suave, paneles en el mapa y relieve de juntas. */
const pinturaPaneles = (color: string, t: THREE.Texture, rug = 0.45) => mat(`pp${color}|${t.uuid}|${rug}`, () => new THREE.MeshPhysicalMaterial({
  color, map: t, bumpMap: t, bumpScale: 1.2, roughness: rug, metalness: 0.12, clearcoat: 0.5, clearcoatRoughness: 0.32, vertexColors: true}));

/** Desgaste genérico (motas, regueros, arañazos) en una tesela de 6 m, para pintar chapa grande con uv en metros. */
const texDesgasteM = () => enMetros(texDesgaste(), 6);
/** Pintura industrial con desgaste y barniz (grúas, cascos, casetas). */
const pinturaGastada = (color: string, rug = 0.5) => mat(`pg${color}|${rug}`, () => new THREE.MeshPhysicalMaterial({color,
  map: texDesgasteM(), roughness: rug, metalness: 0.15, clearcoat: 0.35, clearcoatRoughness: 0.4, vertexColors: true}));

/** Rejilla de ventilador vista desde arriba: anillos concéntricos, radios y el aspa oscura debajo (uv 0–1). */
const texVentilador = () => lienzo('ventilador', 256, 256, (c, w) => {
  const m = w / 2;
  c.fillStyle = '#15171A';
  c.fillRect(0, 0, w, w);
  c.fillStyle = '#2E3236';
  for (let k = 0; k < 5; k++) {
    c.beginPath();
    c.ellipse(m, m, m * 0.9, m * 0.22, (k / 5) * Math.PI, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = '#8D9399';
  c.lineWidth = 3;
  for (let r = m * 0.12; r < m; r += m * 0.1) {
    c.beginPath();
    c.arc(m, m, r, 0, Math.PI * 2);
    c.stroke();
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    c.beginPath();
    c.moveTo(m, m);
    c.lineTo(m + Math.cos(a) * m, m + Math.sin(a) * m);
    c.stroke();
  }
  c.lineWidth = 8;
  c.strokeStyle = '#5C6166';
  c.beginPath();
  c.arc(m, m, m - 5, 0, Math.PI * 2);
  c.stroke();
});

// ── Superficies por secciones (lofts) ───────────────────────────────────────────────────

/**
 * Estación de un loft: a la altura y, sección superelíptica de ancho w entre zb y zt, centrada en x. n es el exponente
 * de la mitad de arriba (2 = elipse, 4–8 = caja redondeada) y nb el de la de abajo. Con ellas salen carrocerías,
 * fuselajes, cascos, morros de tren y cisternas con la misma función.
 */
type Est = {y: number; w: number; zb: number; zt: number; x?: number; n?: number; nb?: number};

const CAMPOS = ['y', 'w', 'zb', 'zt', 'x', 'n', 'nb'] as const;
const valor = (e: Est, c: (typeof CAMPOS)[number]) => e[c] ?? (c === 'x' ? 0 : c === 'n' ? 2 : c === 'nb' ? e.n ?? 2 : 0);

/** Interpolación cúbica monótona (sin rebotes) entre estaciones: k pasos por tramo. */
const suavizar = (est: Est[], k: number): Est[] => {
  if (k <= 1) return est;
  const out: Est[] = [];
  const pend = (c: (typeof CAMPOS)[number], i: number) => {
    const a = i > 0 ? valor(est[i], c) - valor(est[i - 1], c) : 0;
    const b = i < est.length - 1 ? valor(est[i + 1], c) - valor(est[i], c) : 0;
    if (i === 0) return b;
    if (i === est.length - 1) return a;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  for (let i = 0; i < est.length - 1; i++) {
    for (let j = 0; j < k; j++) {
      const t = j / k;
      const h00 = 2 * t ** 3 - 3 * t ** 2 + 1;
      const h10 = t ** 3 - 2 * t ** 2 + t;
      const h01 = -2 * t ** 3 + 3 * t ** 2;
      const h11 = t ** 3 - t ** 2;
      const e: Est = {y: 0, w: 0, zb: 0, zt: 0};
      for (const c of CAMPOS) {
        const v = h00 * valor(est[i], c) + h10 * pend(c, i) + h01 * valor(est[i + 1], c) + h11 * pend(c, i + 1);
        (e as Record<string, number>)[c] = c === 'y' ? valor(est[i], 'y') + t * (valor(est[i + 1], 'y') - valor(est[i], 'y')) : v;
      }
      e.w = Math.max(0.0005, e.w);
      out.push(e);
    }
  }
  out.push(est[est.length - 1]);
  return out;
};

const gLoft = (clave: string, est0: Est[], lados = 24, k = 3, color?: (x: number, y: number, z: number, nz: number) => string | null,
  abajo = 0.62) => memo(`L${clave}`, () => {
  const est = suavizar([...est0].sort((a, b) => a.y - b.y), k);
  const pos: number[] = [];
  const idx: number[] = [];
  for (const e of est) {
    const zc = (e.zb + e.zt) / 2;
    const h = (e.zt - e.zb) / 2;
    const a = e.w / 2;
    const x0 = e.x ?? 0;
    for (let j = 0; j < lados; j++) {
      const th = (j / lados) * Math.PI * 2;
      const c = Math.cos(th);
      const s = Math.sin(th);
      const ex = 2 / (s < 0 ? e.nb ?? e.n ?? 2 : e.n ?? 2);
      pos.push(x0 + a * Math.sign(c) * Math.abs(c) ** ex, e.y, zc + h * Math.sign(s) * Math.abs(s) ** ex);
    }
  }
  for (let i = 0; i < est.length - 1; i++) {
    for (let j = 0; j < lados; j++) {
      const a = i * lados + j;
      const b = i * lados + ((j + 1) % lados);
      const c = (i + 1) * lados + ((j + 1) % lados);
      const d = (i + 1) * lados + j;
      idx.push(a, c, b, a, d, c);
    }
  }
  // Tapas con vértices propios (si no, la normal se doblaría 90° en el borde).
  for (const [i, sentido] of [[0, 1], [est.length - 1, -1]] as const) {
    const base = pos.length / 3;
    const e = est[i];
    pos.push(e.x ?? 0, e.y, (e.zb + e.zt) / 2);
    for (let j = 0; j < lados; j++) pos.push(pos[(i * lados + j) * 3], pos[(i * lados + j) * 3 + 1], pos[(i * lados + j) * 3 + 2]);
    for (let j = 0; j < lados; j++) {
      const p = base + 1 + j;
      const q = base + 1 + ((j + 1) % lados);
      if (sentido === 1) idx.push(base, p, q);
      else idx.push(base, q, p);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  if (color) colorear(geo, color);
  return ao(geo, abajo);
});

// ── Ruedas ────────────────────────────────────────────────────────────────────────────

/** Banda de rodadura de carretera: surcos longitudinales, laminillas, flancos con anillos (u = vuelta, v = flanco-banda-flanco). */
const texNeumatico = () => lienzo('neumatico', 512, 128, (c, w, h) => {
  c.fillStyle = '#26272A';
  c.fillRect(0, 0, w, h);
  // Flancos: anillos finos y un leve polvo de carretera.
  for (const [a, b] of [[0, 0.28], [0.72, 1]]) {
    const gr = c.createLinearGradient(0, a * h, 0, b * h);
    gr.addColorStop(a === 0 ? 0 : 1, 'rgba(120,112,100,0.28)');
    gr.addColorStop(a === 0 ? 1 : 0, 'rgba(120,112,100,0.02)');
    c.fillStyle = gr;
    c.fillRect(0, a * h, w, (b - a) * h);
    c.fillStyle = 'rgba(255,255,255,0.07)';
    c.fillRect(0, (a + 0.1) * h, w, 1);
  }
  // Banda: tacos claros entre cuatro surcos y laminillas oblicuas.
  c.fillStyle = '#3B3D40';
  c.fillRect(0, 0.3 * h, w, 0.4 * h);
  c.fillStyle = '#121314';
  for (const v of [0.36, 0.45, 0.55, 0.64]) c.fillRect(0, v * h - 1.5, w, 3);
  for (let x = 0; x < w; x += w / 48) {
    c.fillRect(x, 0.3 * h, 2, 0.06 * h);
    c.fillRect(x + 4, 0.46 * h, 2, 0.08 * h);
    c.fillRect(x, 0.64 * h, 2, 0.06 * h);
  }
});

/** Neumático de revolución (eje x) con flancos redondeados; la v de la textura recorre flanco-banda-flanco. */
const gNeumatico = (r: number, w: number, ri = r * 0.62) => memo(`n${r}|${w}`, () => {
  const a = w / 2;
  const k = Math.min(0.22 * r, w * 0.34);
  const pts: [number, number, number][] = [[ri, -a * 0.9, 0], [r - k, -a, 0.18], [r - k * 0.35, -a * 0.94, 0.25], [r - k * 0.05, -a * 0.78, 0.3],
    [r, -a * 0.55, 0.36], [r, 0, 0.5], [r, a * 0.55, 0.64], [r - k * 0.05, a * 0.78, 0.7], [r - k * 0.35, a * 0.94, 0.75], [r - k, a, 0.82],
    [ri, a * 0.9, 1]];
  const geo = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 40);
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, pts[i % pts.length][2]);
  return ao(geo.rotateZ(-Math.PI / 2), 0.8);
});

/**
 * Rueda completa: neumático con banda y laminillas (relieve), llanta abierta con disco embutido, buje y tuercas.
 * Eje a lo largo de x; el disco mira hacia fuera (signo de x).
 */
const rueda = (g: THREE.Object3D, r: number, w: number, x: number, y: number, z: number, llanta: THREE.Material = metal('#B9BEC3', 0.35)) => {
  const ri = r * 0.62;
  const lado = Math.sign(x) || 1;
  const vueltas = Math.max(2, Math.round(r * 6));
  const neum = mat(`neum${vueltas}`, () => {
    const t = texNeumatico().clone();
    t.repeat.set(vueltas, 1);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({map: t, bumpMap: t, bumpScale: 3, roughness: 0.88, vertexColors: true});
  });
  const rg = new THREE.Group();
  rg.position.set(x, y, z);
  g.add(rg);
  poner(rg, gNeumatico(r, w, ri), neum);
  poner(rg, memo(`aro${ri}|${w}`, () => ao(new THREE.CylinderGeometry(ri, ri, w * 0.86, 28, 1, true).rotateZ(Math.PI / 2), 0.85)), doble(llanta));
  // Disco embutido con buje saliente y corona de tuercas, en la cara exterior.
  const disco = poner(rg, memo(`disco${ri}`, () => ao(new THREE.LatheGeometry([[ri * 0.99, 0], [ri * 0.9, -0.03 * ri], [ri * 0.58, -0.2 * ri],
    [ri * 0.3, -0.22 * ri], [0.001, -0.22 * ri]].map(([a, b]) => new THREE.Vector2(a, b)), 28).rotateZ(-Math.PI / 2), 0.9)), llanta);
  disco.position.x = lado * w * 0.43;
  disco.scale.x = lado;
  const buje = poner(rg, memo(`buje${ri}|${w}`, () => {
    const piezas: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(ri * 0.22, ri * 0.26, w * 0.16, 14).rotateZ(Math.PI / 2).toNonIndexed()];
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * Math.PI * 2;
      piezas.push(new THREE.CylinderGeometry(ri * 0.035, ri * 0.035, w * 0.1, 6).rotateZ(Math.PI / 2)
        .translate(w * 0.03, Math.cos(t) * ri * 0.36, Math.sin(t) * ri * 0.36).toNonIndexed());
    }
    return ao(mergeGeometries(piezas)!, 0.9);
  }), metal('#9EA3A8', 0.3));
  buje.position.x = lado * w * 0.36;
  buje.scale.x = lado;
};
/** Rueda gemela (ejes traseros de camión y autobús). */
const ruedaDoble = (g: THREE.Object3D, r: number, w: number, x: number, y: number, z: number) => {
  const s = Math.sign(x) || 1;
  rueda(g, r, w, x, y, z);
  rueda(g, r, w, x - s * (w + 0.04), y, z);
};

/** Paso de rueda: disco negro mate en el costado de la carrocería, detrás de la rueda (el hueco del guardabarros). */
const pasoRueda = (g: THREE.Object3D, r: number, x: number, y: number, z: number) =>
  cilX(g, lacado('#0E0F10', 0.95, 0), r, 0.02, x, y, z, 20);

/** Guardabarros: media chapa cilíndrica abierta sobre una rueda (eje en x), con el borde un poco por debajo del eje. */
const guardabarros = (g: THREE.Object3D, m: THREE.Material, r: number, ancho: number, x: number, y: number, z: number, arco = 1.15) =>
  poner(g, memo(`gb${r}|${ancho}|${arco}`, () => ao(new THREE.CylinderGeometry(r, r, ancho, 20, 1, true, -(Math.PI * arco) / 2, Math.PI * arco)
    .rotateZ(Math.PI / 2), 0.8)), doble(m), x, y, z);

/**
 * Posa un punto sobre una superficie: lanza un rayo horizontal desde fuera hacia el eje (x = 0, z = zEje) a la altura
 * y, con ángulo th respecto a la vertical (+z), y devuelve el punto de impacto despegado `sep` por la normal.
 */
const sobre = (mallas: THREE.Object3D[], y: number, th: number, zEje: number, sep = 0.03): V3 => {
  const o = new THREE.Vector3(Math.sin(th) * 40, y, zEje + Math.cos(th) * 40);
  const r = new THREE.Raycaster(o, new THREE.Vector3(0, y, zEje).sub(o).normalize());
  const h = r.intersectObjects(mallas, false)[0];
  if (!h) return [Math.sin(th) * 0.01, y, zEje];
  const n = h.face!.normal.clone();
  return [h.point.x + n.x * sep, h.point.y + n.y * sep, h.point.z + n.z * sep];
};

/**
 * Cinta posada sobre una superficie curva (líneas de librea, franjas que siguen un morro): para cada y, dos puntos
 * de la superficie a los ángulos th0 y th1 (desde +z) alrededor del eje de altura zEje(y).
 */
const cinta = (g: THREE.Object3D, m: THREE.Material, superficie: THREE.Object3D[], ys: number[], th0: number, th1: number,
  zEje: (y: number) => number, sep = 0.025) => {
  const pos: number[] = [];
  const filas = ys.map((y) => [sobre(superficie, y, th0, zEje(y), sep), sobre(superficie, y, th1, zEje(y), sep)]);
  for (let i = 0; i < filas.length - 1; i++) {
    const [a, b] = filas[i];
    const [c, d] = filas[i + 1];
    pos.push(...a, ...c, ...b, ...b, ...c, ...d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return poner(g, ao(geo, 1), doble(m));
};

/** Parche curvo posado sobre una superficie: rejilla de puntos (ys × ángulos) lanzados con `sobre` (cristales de cabina). */
const parche = (g: THREE.Object3D, m: THREE.Material, superficie: THREE.Object3D[], y0: number, y1: number, th0: number, th1: number,
  zEje: number, sep = 0.025, ny = 5, nt = 6) => {
  const filas: V3[][] = [];
  for (let i = 0; i <= ny; i++) {
    const y = y0 + ((y1 - y0) * i) / ny;
    const fila: V3[] = [];
    for (let j = 0; j <= nt; j++) fila.push(sobre(superficie, y, th0 + ((th1 - th0) * j) / nt, zEje, sep));
    filas.push(fila);
  }
  // Una sola cara, hacia fuera (con dos caras, la sombra propia de la cara trasera ensucia el cristal).
  const [A, B, C] = [filas[0][0], filas[0][1], filas[1][0]].map((v) => new THREE.Vector3(...v));
  const normal = new THREE.Vector3().crossVectors(C.clone().sub(A), B.clone().sub(A));
  const fuera = A.clone().sub(new THREE.Vector3(0, A.y, zEje));
  const giro = normal.dot(fuera) < 0;
  // Indexada: normales suaves (el reflejo del cielo corre por el cristal sin facetas).
  const pos = filas.flat().flat();
  const idx: number[] = [];
  const k = (i: number, j: number) => i * (nt + 1) + j;
  for (let i = 0; i < ny; i++) for (let j = 0; j < nt; j++) {
    const [a, b, c, d] = [k(i, j), k(i, j + 1), k(i + 1, j), k(i + 1, j + 1)];
    if (giro) idx.push(a, b, c, b, d, c);
    else idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return poner(g, ao(geo, 1), m);
};

// ── Normalización ─────────────────────────────────────────────────────────────────────

const normalizar = (g: THREE.Group, largo: number, datos: Record<string, unknown> = {}) => {
  const n = new THREE.Group();
  g.scale.setScalar(1 / largo);
  n.add(g);
  Object.assign(n.userData, {civil: true, largoReal: largo}, datos);
  return n;
};

// ── Paletas ───────────────────────────────────────────────────────────────────────────

const BLANCO = '#F1F2F0';
const GRIS_VIENTRE = '#C7CCD1';
const NEGRO = '#151618';
const COLORES_CONTENEDOR = ['#A4452F', '#2F5D8A', '#C7A13A', '#3F7A5A', '#8D9297', '#D4D2CA', '#6C3F5E', '#B5652B', '#244A6B', '#7A2E2A'];

// ══ CARRETERA ═══════════════════════════════════════════════════════════════════════════

/**
 * Coche eléctrico (berlina tipo Model 3, genérica): 4,69 × 1,85 × 1,44 m, batalla 2,875 m, llanta 18" (neumático de
 * 0,67 m). Medidas públicas; la silueta de la carrocería es aproximada (±3 cm). Techo de cristal entero.
 */
const cocheElectrico = () => {
  const g = new THREE.Group();
  const pintura = carroceria('#9C1C22');
  poner(g, gLoft('coche-cuerpo', [
    {y: -2.345, w: 1.1, zb: 0.5, zt: 0.92, n: 4},
    {y: -2.3, w: 1.5, zb: 0.36, zt: 0.98, n: 5},
    {y: -2.0, w: 1.77, zb: 0.24, zt: 1.02, n: 5},
    {y: -1.3, w: 1.84, zb: 0.17, zt: 1.0, n: 5},
    {y: 0, w: 1.85, zb: 0.16, zt: 0.97, n: 5},
    {y: 1.2, w: 1.85, zb: 0.16, zt: 0.9, n: 5},
    {y: 1.9, w: 1.8, zb: 0.18, zt: 0.81, n: 5},
    {y: 2.25, w: 1.62, zb: 0.24, zt: 0.72, n: 4},
    {y: 2.345, w: 1.2, zb: 0.4, zt: 0.62, n: 3},
  ], 32, 4, undefined, 0.5), pintura);
  // Habitáculo: una sola pieza de cristal (parabrisas, techo y luneta), como el techo panorámico de referencia.
  poner(g, gLoft('coche-cristal', [
    {y: -2.0, w: 1.3, zb: 0.98, zt: 1.02, n: 3.5},
    {y: -1.75, w: 1.42, zb: 0.94, zt: 1.12, n: 3.5},
    {y: -1.0, w: 1.52, zb: 0.88, zt: 1.37, n: 3.5},
    {y: -0.2, w: 1.56, zb: 0.85, zt: 1.44, n: 3.5},
    {y: 0.5, w: 1.6, zb: 0.83, zt: 1.36, n: 3.5},
    {y: 1.2, w: 1.72, zb: 0.8, zt: 0.9, n: 3.5},
  ], 28, 4, undefined, 1), cristal());
  // Retrovisores, faros y ruedas.
  for (const s of [-1, 1]) {
    caja(g, pintura, 0.2, 0.1, 0.11, s * 0.98, 0.98, 0.95);
    // Faros rasgados y piloto trasero corrido.
    const faro = caja(g, luz('#F4F8FF', 3), 0.3, 0.06, 0.045, s * 0.58, 2.2, 0.64);
    faro.rotation.z = s * 0.35;
    caja(g, luz('#E0201C', 2.2), 0.5, 0.04, 0.06, s * 0.52, -2.32, 0.88);
    for (const y of [1.475, -1.4]) {
      pasoRueda(g, 0.4, s * 0.915, y, 0.36);
      rueda(g, 0.334, 0.235, s * 0.84, y, 0.334, metal('#8A9096', 0.35));
    }
  }
  caja(g, lacado('#202225', 0.7), 1.4, 0.06, 0.12, 0, 2.33, 0.3); // toma de aire inferior
  return normalizar(g, 4.69);
};

/**
 * Pickup eléctrico de paneles planos (silueta tipo Cybertruck, genérica): 5,68 × 2,03 × 1,79 m, batalla 3,81 m,
 * neumático de 0,88 m. Acero inoxidable cepillado, línea del techo en triángulo, pasos de rueda trapezoidales.
 */
const pickupElectrico = () => {
  const g = new THREE.Group();
  const acero = metal('#B9BDC1', 0.34, true);
  const fy = 1.75; // eje delantero
  const ry = -2.06; // eje trasero
  const arco = (c: number): [number, number][] => [[c + 0.7, 0.46], [c + 0.48, 0.98], [c - 0.48, 0.98], [c - 0.7, 0.46]];
  const perfil: [number, number][] = [[2.84, 1.02], [2.84, 0.62], [2.56, 0.46], ...arco(fy), ...arco(ry), [-2.6, 0.46], [-2.84, 0.58],
    [-2.84, 1.3], [-0.25, 1.79]];
  const geo = memo('pickup-cuerpo', () => {
    const base = gPerfil('pickup-perfil', perfil, 2.02, 0.02).clone();
    // Costados que se recogen hacia el techo (de 1,0 m de semiancho a 0,63 m arriba).
    const p = base.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = THREE.MathUtils.clamp((p.getZ(i) - 1.0) / 0.79, 0, 1);
      p.setX(i, p.getX(i) * (1 - 0.37 * t));
    }
    base.computeVertexNormals();
    return ao(base, 0.55);
  });
  poner(g, geo, acero);
  const hw = (z: number) => 1.01 * (1 - 0.37 * THREE.MathUtils.clamp((z - 1.0) / 0.79, 0, 1));
  const zDel = (y: number) => 1.02 + (2.84 - y) * (0.77 / 3.09);
  const zTras = (y: number) => 1.79 - (-0.25 - y) * (0.49 / 2.59);
  const vid = cristal();
  // Parabrisas sobre el plano inclinado delantero y ventanillas sobre los costados.
  const p0 = 1.3;
  const p1 = -0.12;
  poligono(g, vid, [[-hw(zDel(p0)) * 0.86, p0, zDel(p0) + 0.012], [hw(zDel(p0)) * 0.86, p0, zDel(p0) + 0.012],
    [hw(zDel(p1)) * 0.9, p1, zDel(p1) + 0.012], [-hw(zDel(p1)) * 0.9, p1, zDel(p1) + 0.012]]);
  for (const s of [-1, 1]) {
    const zb = 1.13;
    const pts: V3[] = [[1.25, zb, 0], [1.25, zDel(1.25) - 0.07, 0], [-0.25, 1.72, 0], [-1.05, zTras(-1.05) - 0.07, 0], [-1.05, zb, 0]]
      .map(([y, z]) => [s * (hw(z) + 0.012), y, z] as V3);
    poligono(g, vid, pts);
    // Barras de luz de lado a lado (rasgo de la clase): blanca delante, roja detrás.
    for (const c of [fy, ry]) {
      pasoRueda(g, 0.52, s * 0.99, c, 0.62);
      rueda(g, 0.44, 0.285, s * 0.88, c, 0.44, metal('#3A3F45', 0.45));
    }
  }
  caja(g, luz('#F2F7FF', 3.2), 1.9, 0.03, 0.035, 0, 2.85, 0.98);
  caja(g, luz('#E3231D', 2.4), 1.9, 0.03, 0.04, 0, -2.85, 1.24);
  // Faldón negro de los bajos.
  caja(g, lacado('#1B1C1E', 0.8), 1.86, 5.0, 0.12, 0, 0.0, 0.42);
  return normalizar(g, 5.68);
};

/**
 * Autobús urbano eléctrico de piso bajo: 12,0 × 2,55 × 3,3 m (con las baterías del techo), batalla 5,9 m, neumático
 * 275/70 R22.5 (0,96 m). Proporciones de un estándar europeo de 12 m; colores genéricos.
 */
const autobus = () => {
  const g = new THREE.Group();
  const blanco = carroceria('#F3F4F2', 0.15);
  const cian = carroceria('#1E7FA6', 0.35);
  // Carrocería: perfil lateral con los pasos de rueda recortados, extruido con canto redondeado; faldón cian.
  const arco = (yc: number): [number, number][] => Array.from({length: 13}, (_, i) => {
    const t = (i / 12) * Math.PI;
    return [yc + Math.cos(t) * 0.6, 0.48 + Math.sin(t) * 0.6] as [number, number];
  });
  const perfilBus: [number, number][] = [[5.92, 0.3], ...arco(3.3), ...arco(-2.6), [-5.95, 0.3], [-6.0, 3.0], [-5.8, 3.08], [5.75, 3.08],
    [6.0, 2.9], [6.02, 0.35]];
  poner(g, memo('bus-cuerpo', () => ao(colorear(gPerfil('bus-perfil', perfilBus, 2.55, 0.1).clone(), (_x, _y, z) => (z < 0.85 ? '#1E7FA6' : null)),
    0.6)), blanco);
  // Cristal con reflejos diagonales del cielo (el rasgo que hace leer "ventana" a distancia).
  const brillo = lienzo('reflejo', 512, 64, (c, w, h) => {
    c.fillStyle = '#1A242E';
    c.fillRect(0, 0, w, h);
    for (const [x0, a, an] of [[40, 0.28, 46], [110, 0.12, 14], [250, 0.22, 60], [330, 0.1, 12], [430, 0.2, 30]]) {
      const gr = c.createLinearGradient(x0, 0, x0 + an, 0);
      gr.addColorStop(0, 'rgba(220,235,255,0)');
      gr.addColorStop(0.5, `rgba(220,235,255,${a})`);
      gr.addColorStop(1, 'rgba(220,235,255,0)');
      c.fillStyle = gr;
      c.beginPath();
      c.moveTo(x0 + 18, 0);
      c.lineTo(x0 + an + 18, 0);
      c.lineTo(x0 + an - 18, h);
      c.lineTo(x0 - 18, h);
      c.fill();
    }
  });
  const vid = mat('cristal-bus', () => new THREE.MeshPhysicalMaterial({map: brillo, roughness: 0.05, metalness: 0.2, clearcoat: 1,
    clearcoatRoughness: 0.02, vertexColors: true}));
  // Banda de ventanas con montantes; puertas dobles (lado derecho); parabrisas de una pieza.
  for (const s of [-1, 1]) {
    caja(g, vid, 0.03, 9.8, 1.45, s * 1.272, -0.75, 1.2);
    caja(g, lacado('#13181D', 0.4), 0.02, 9.9, 0.08, s * 1.276, -0.75, 1.15); // junta inferior
    caja(g, cian, 0.02, 11.6, 0.1, s * 1.28, 0, 1.08); // franja de librea
    for (let y = -5.4; y <= 3.9; y += 1.32) caja(g, blanco, 0.04, 0.09, 1.45, s * 1.28, y, 1.2);
    for (const y of [-2.6, 3.3]) cilX(g, lacado('#0E0F10', 0.95, 0), 0.6, 2.3, 0, y, 0.48, 24); // hueco del paso de rueda
    rueda(g, 0.48, 0.3, s * 1.1, 3.3, 0.48, metal('#C5C9CD', 0.35));
    ruedaDoble(g, 0.48, 0.28, s * 1.12, -2.6, 0.48);
    caja(g, lacado('#262A2E', 0.6), 0.04, 9.5, 0.07, s * 1.28, -0.8, 2.72); // canal del techo
  }
  for (const y of [4.6, -0.1]) {
    caja(g, lacado('#22272C', 0.25, 0.4), 0.05, 1.25, 2.3, 1.275, y, 0.4);
    caja(g, vid, 0.02, 1.05, 1.6, 1.3, y, 0.9); // puertas acristaladas
  }
  // Retrovisores "de antena" que cuelgan sobre el parabrisas, y rejilla de la climatización trasera.
  for (const sx of [-1, 1]) {
    barra(g, lacado('#202326', 0.5), [sx * 1.2, 5.8, 2.75], [sx * 1.55, 6.25, 2.5], 0.03);
    barra(g, lacado('#202326', 0.5), [sx * 1.55, 6.25, 2.5], [sx * 1.55, 6.3, 2.1], 0.03);
    cajaR(g, lacado('#202326', 0.4), 0.12, 0.08, 0.38, 0.03, sx * 1.55, 6.3, 1.75);
  }
  caja(g, rejilla(), 1.4, 0.03, 0.5, 0, -6.01, 0.75);
  caja(g, vid, 2.3, 0.04, 1.95, 0, 6.0, 0.9);
  caja(g, luz('#FFB341', 2.6), 1.6, 0.03, 0.22, 0, 6.0, 2.68); // indicador de línea (LED ámbar)
  for (const s of [-1, 1]) {
    caja(g, luz('#F4F8FF', 3), 0.32, 0.03, 0.1, s * 0.95, 6.0, 0.62);
    caja(g, luz('#E3231D', 2.2), 0.12, 0.03, 0.42, s * 1.12, -6.0, 0.7);
  }
  caja(g, vid, 1.8, 0.04, 0.9, 0, -6.0, 1.9);
  // Paquetes de baterías y climatización en el techo.
  const techo = lacado('#D9DCDE', 0.5, 0.2);
  cajaR(g, techo, 1.9, 4.6, 0.3, 0.12, 0, 2.2, 3.03);
  cajaR(g, techo, 1.7, 1.8, 0.34, 0.12, 0, -3.6, 3.03);
  return normalizar(g, 12.0);
};

// ── Camión articulado ────────────────────────────────────────────────────────────────

/**
 * Tractora convencional de morro largo (tipo norteamericano con litera, ~7 m) con el frontal en y = yF.
 * Medidas: ancho 2,5 m, alto con deflector 4,05 m. Proporciones aproximadas de una tractora aerodinámica de 2020.
 */
const tractora = (g: THREE.Group, yF: number, color: string) => {
  const pintura = carroceria(color);
  const cromo = metal('#D7DBDE', 0.16);
  const negro = lacado('#202225', 0.65);
  const y = (d: number) => yF - d; // distancia desde el paragolpes
  // Bastidor y largueros.
  caja(g, lacado('#2A2C2F', 0.7, 0.3), 0.9, 7.2, 0.3, 0, y(3.75), 0.85);
  // Capó aerodinámico.
  poner(g, gLoft('tractora-capo', [
    {y: -2.05, w: 2.3, zb: 0.95, zt: 2.25, n: 3, nb: 6},
    {y: -1.0, w: 2.2, zb: 0.85, zt: 2.05, n: 3, nb: 6},
    {y: -0.15, w: 1.95, zb: 0.8, zt: 1.72, n: 3, nb: 6},
    {y: 0, w: 1.6, zb: 0.86, zt: 1.55, n: 3, nb: 6},
  ], 28, 3, undefined, 0.6), pintura, 0, yF, 0);
  // Calandra, paragolpes y faros.
  caja(g, cromo, 1.15, 0.06, 0.62, 0, y(0.02), 0.95);
  caja(g, rejilla(), 1.0, 0.05, 0.56, 0, y(-0.02), 0.98);
  // Visera parasol, luces de gálibo ámbar sobre la cabina y bocinas neumáticas en el techo.
  caja(g, pintura, 2.3, 0.32, 0.06, 0, y(2.22), 3.12);
  for (let k = 0; k < 5; k++) caja(g, luz('#FFB020', 2.5), 0.1, 0.05, 0.05, -0.5 + k * 0.25, y(2.08), 3.18);
  for (const sx of [-0.35, 0.35]) cilY(g, cromo, 0.05, 0.55, sx, y(2.85), 3.32, 10);
  // Marco del parabrisas (montantes) y manillas.
  for (const sx of [-1, 1]) barra(g, negro, [sx * 1.1, y(2.04), 2.34], [sx * 1.08, y(2.42), 3.08], 0.035);
  barra(g, negro, [0, y(2.04), 2.35], [0, y(2.42), 3.07], 0.025);
  cajaR(g, lacado('#BFC4C8', 0.35, 0.6), 2.45, 0.32, 0.42, 0.08, 0, y(0.05), 0.42);
  for (const s of [-1, 1]) {
    const f = caja(g, luz('#F3F7FF', 3), 0.42, 0.06, 0.12, s * 0.78, y(0.14), 1.16);
    f.rotation.z = s * 0.45;
  }
  // Cabina con parabrisas inclinado, y litera con deflector que enrasa con el semirremolque.
  poner(g, gLoft('tractora-cabina', [
    {y: -3.85, w: 2.48, zb: 1.05, zt: 3.25, n: 6},
    {y: -0.3, w: 2.46, zb: 1.05, zt: 3.25, n: 6},
    {y: 0.1, w: 2.4, zb: 1.05, zt: 2.6, n: 6},
    {y: 0.2, w: 2.32, zb: 1.05, zt: 2.3, n: 6},
  ], 28, 2, undefined, 0.55), pintura, 0, y(2.15), 0);
  poner(g, gLoft('tractora-deflector', [
    {y: -2.0, w: 2.55, zb: 3.0, zt: 4.05, n: 5},
    {y: -0.6, w: 2.52, zb: 3.0, zt: 4.05, n: 5},
    {y: 0.35, w: 2.3, zb: 3.0, zt: 3.3, n: 4},
  ], 24, 3, undefined, 0.8), pintura, 0, y(3.95), 0);
  const vid = cristal();
  poligono(g, vid, [[-1.08, y(2.06), 2.36], [1.08, y(2.06), 2.36], [1.06, y(2.42), 3.06], [-1.06, y(2.42), 3.06]]);
  for (const s of [-1, 1]) {
    caja(g, vid, 0.02, 0.85, 0.62, s * 1.245, y(2.95), 2.3);
    // Retrovisores, depósitos de combustible cromados, escalones y chimeneas.
    barra(g, negro, [s * 1.2, y(2.3), 2.6], [s * 1.45, y(2.2), 2.6], 0.025);
    caja(g, negro, 0.08, 0.14, 0.55, s * 1.47, y(2.2), 2.2);
    cilY(g, cromo, 0.33, 1.25, s * 0.98, y(4.6), 0.82, 20);
    caja(g, lacado('#2D3033', 0.7), 0.25, 0.9, 0.06, s * 1.15, y(2.95), 0.5);
    cilZ(g, cromo, 0.1, 0.1, 2.85, s * 1.13, y(6.0), 1.25, 12);
    // Faldón aerodinámico entre ejes.
    caja(g, pintura, 0.04, 1.6, 0.55, s * 1.24, y(4.4), 0.45);
  }
  // Quinta rueda y ejes: dirección + tándem motriz.
  caja(g, lacado('#1E1F21', 0.5, 0.4), 1.6, 1.3, 0.12, 0, y(6.5), 1.12);
  for (const s of [-1, 1]) {
    rueda(g, 0.525, 0.3, s * 1.06, y(1.05), 0.525, metal('#C9CDD1', 0.25));
    guardabarros(g, pintura, 0.66, 0.44, s * 1.07, y(1.05), 0.53, 1.2);
    for (const d of [6.1, 7.4]) {
      ruedaDoble(g, 0.525, 0.28, s * 1.1, y(d), 0.525);
      guardabarros(g, lacado('#1E1F21', 0.55, 0.2), 0.64, 0.68, s * 0.97, y(d), 0.53, 0.55);
    }
    caja(g, goma(), 0.62, 0.03, 0.62, s * 0.97, y(8.0), 0.2); // faldilla
  }
};

/**
 * Camión articulado: tractora + semirremolque caja seca de 53 pies (16,15 × 2,6 × 4,1 m). Largo total ≈ 22,2 m (típico
 * en EE. UU.: 21–23 m según la tractora). Caja blanca con postes laterales, faldones aerodinámicos y puertas traseras.
 */
const camionCarga = () => {
  const g = new THREE.Group();
  const L = 22.2;
  tractora(g, L / 2, '#1E3E73');
  const yT = L / 2 - 6.0; // frontal del semirremolque (sobre la quinta rueda)
  const largo = 16.15;
  const yc = yT - largo / 2;
  const blanco = lacado('#EEEFEC', 0.45, 0.05);
  cajaR(g, blanco, 2.6, largo, 2.85, 0.05, 0, yc, 1.22);
  // Postes laterales (una geometría fundida) y largueros superior e inferior.
  const postes = memo('postes-53', () => {
    const piezas: THREE.BufferGeometry[] = [];
    for (let i = 0; i <= 26; i++) for (const s of [-1, 1]) piezas.push(new THREE.BoxGeometry(0.05, 0.08, 2.7).translate(s * 1.315, -largo / 2 + 0.3 + i * 0.6, 1.35));
    return ao(mergeGeometries(piezas)!, 0.85);
  });
  poner(g, postes, lacado('#C9CCCB', 0.4, 0.3), 0, yc, 1.22);
  for (const s of [-1, 1]) {
    caja(g, lacado('#BFC3C5', 0.35, 0.6), 0.06, largo, 0.12, s * 1.31, yc, 1.2);
    caja(g, lacado('#BFC3C5', 0.35, 0.6), 0.06, largo, 0.1, s * 1.31, yc, 3.98);
    caja(g, lacado('#3C4044', 0.6), 0.03, 8.5, 0.72, s * 1.2, yc + 1.5, 0.45); // faldón aerodinámico
  }
  // Puertas traseras: dos hojas, bisagras y barras de cierre, pilotos y parachoques.
  const yr = yT - largo;
  const herraje = metal('#9AA0A5', 0.4);
  caja(g, lacado('#E2E3E0', 0.45), 2.5, 0.04, 2.7, 0, yr - 0.01, 1.28);
  caja(g, lacado('#55595D', 0.6), 0.03, 0.05, 2.7, 0, yr - 0.03, 1.28);
  for (const x of [-0.85, -0.4, 0.4, 0.85]) caja(g, herraje, 0.04, 0.05, 2.6, x, yr - 0.04, 1.32);
  for (const s of [-1, 1]) caja(g, luz('#E3231D', 2.2), 0.22, 0.04, 0.12, s * 1.05, yr - 0.05, 1.32);
  caja(g, lacado('#2B2E31', 0.5, 0.5), 2.3, 0.12, 0.12, 0, yr + 0.2, 0.55);
  // Patas de apoyo y tándem trasero deslizante.
  for (const s of [-1, 1]) {
    caja(g, lacado('#2B2E31', 0.6, 0.4), 0.12, 0.12, 1.0, s * 0.9, yT - 2.6, 0.2);
    for (const d of [1.7, 2.95]) ruedaDoble(g, 0.525, 0.28, s * 1.1, yr + d, 0.525);
    caja(g, goma(), 0.62, 0.03, 0.6, s * 0.97, yr + 0.9, 0.22); // faldillas
  }
  caja(g, lacado('#2B2E31', 0.6, 0.4), 1.0, 4.0, 0.25, 0, yr + 2.3, 0.95);
  return normalizar(g, L);
};

/**
 * Camión cisterna: tractora + semirremolque cisterna de aluminio pulido para combustible (≈ 13 m, 2,4 × 1,9 m de
 * sección elíptica, ~40 m³). Largo total ≈ 19,5 m. Pasarela superior con cuatro bocas de carga y placas naranja.
 */
const camionCisterna = () => {
  const g = new THREE.Group();
  const L = 19.6;
  tractora(g, L / 2, '#A8231F');
  const yT = L / 2 - 6.15;
  const largo = 13.2;
  const yc = yT - largo / 2;
  const alu = metal('#D2D7DC', 0.2);
  poner(g, gLoft('cisterna', [
    {y: -largo / 2, w: 1.6, zb: 1.75, zt: 3.05, n: 2},
    {y: -largo / 2 + 0.12, w: 2.25, zb: 1.48, zt: 3.3, n: 2.2},
    {y: -largo / 2 + 0.35, w: 2.4, zb: 1.42, zt: 3.36, n: 2.2},
    {y: largo / 2 - 0.35, w: 2.4, zb: 1.42, zt: 3.36, n: 2.2},
    {y: largo / 2 - 0.12, w: 2.25, zb: 1.48, zt: 3.3, n: 2.2},
    {y: largo / 2, w: 1.6, zb: 1.75, zt: 3.05, n: 2},
  ], 36, 3, undefined, 0.7), alu, 0, yc, 0);
  // Aros de refuerzo (ligeramente mayores que la virola).
  for (let i = 1; i < 6; i++) poner(g, gLoft('cisterna-aro', [{y: -0.06, w: 2.44, zb: 1.4, zt: 3.38, n: 2.2}, {y: 0.06, w: 2.44, zb: 1.4, zt: 3.38, n: 2.2}],
    36, 1, undefined, 0.8), metal('#AEB4BA', 0.35), 0, yc - largo / 2 + (i * largo) / 6, 0);
  // Pasarela con barandilla abatible y bocas de hombre.
  caja(g, lacado('#8E9499', 0.5, 0.6), 0.6, largo - 1.6, 0.06, 0, yc, 3.36);
  for (let i = 0; i < 4; i++) {
    const yb = yc - largo / 2 + 2.2 + i * 2.95;
    cilZ(g, metal('#C3C8CD', 0.3), 0.3, 0.28, 0.16, 0, yb, 3.38, 18);
    for (const s of [-1, 1]) barra(g, metal('#C3C8CD', 0.3), [s * 0.32, yb - 1.2, 3.42], [s * 0.32, yb - 1.2, 3.85], 0.02);
  }
  for (const s of [-1, 1]) barra(g, metal('#C3C8CD', 0.3), [s * 0.32, yc - largo / 2 + 1.0, 3.85], [s * 0.32, yc + largo / 2 - 1.0, 3.85], 0.02);
  // Placas naranja de mercancía peligrosa (genéricas), cajón de válvulas, guardabarros y ejes.
  for (const yy of [yc - largo / 2 - 0.02, yc + largo / 2 + 0.02]) caja(g, lacado('#E57A1E', 0.5), 0.4, 0.02, 0.3, 0, yy, 2.0);
  for (const s of [-1, 1]) caja(g, lacado('#E57A1E', 0.5), 0.02, 0.4, 0.3, s * 1.21, yc, 2.25);
  caja(g, lacado('#3A3E42', 0.6, 0.4), 2.0, 2.4, 0.5, 0, yc + 0.5, 0.95);
  for (const s of [-1, 1]) {
    for (const d of [1.4, 2.65]) ruedaDoble(g, 0.525, 0.28, s * 1.1, yc - largo / 2 + d, 0.525);
    caja(g, lacado('#2B2E31', 0.6, 0.4), 0.12, 0.12, 1.1, s * 0.9, yT - 2.2, 0.25);
    caja(g, luz('#E3231D', 2.2), 0.04, 0.2, 0.1, s * 1.15, yc - largo / 2 + 0.1, 1.2);
  }
  caja(g, lacado('#2B2E31', 0.6, 0.4), 1.0, largo - 1.0, 0.3, 0, yc, 1.1);
  return normalizar(g, L);
};

// ══ FERROCARRIL ═══════════════════════════════════════════════════════════════════════════

/** Vía: balasto en trapecio, traviesas cada 0,6 m (una geometría) y dos carriles (ancho 1,435 m). */
const via = (g: THREE.Group, largo: number) => {
  poner(g, memo(`balasto${largo}`, () => {
    const b = [[-2.2, -largo / 2, 0], [2.2, -largo / 2, 0], [2.2, largo / 2, 0], [-2.2, largo / 2, 0]];
    const t = [[-1.6, -largo / 2, 0.42], [1.6, -largo / 2, 0.42], [1.6, largo / 2, 0.42], [-1.6, largo / 2, 0.42]];
    const caras = [[t[0], t[1], t[2], t[3]], [b[0], b[1], t[1], t[0]], [b[1], b[2], t[2], t[1]], [b[2], b[3], t[3], t[2]], [b[3], b[0], t[0], t[3]]];
    const pos: number[] = [];
    for (const [p, q, r, s] of caras) pos.push(...p, ...q, ...r, ...p, ...r, ...s);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    return ao(geo, 0.7);
  }), lacado('#8B8379', 0.98, 0));
  poner(g, memo(`traviesas${largo}`, () => {
    const piezas: THREE.BufferGeometry[] = [];
    for (let y = -largo / 2 + 0.3; y < largo / 2; y += 0.6) piezas.push(new THREE.BoxGeometry(2.6, 0.25, 0.16).translate(0, y, 0.5));
    return ao(mergeGeometries(piezas)!, 0.8);
  }), lacado('#6E6862', 0.9, 0));
  for (const s of [-1, 1]) caja(g, metal('#A9AEB3', 0.35), 0.08, largo, 0.16, s * 0.7175, 0, 0.58);
};
const Z_CARRIL = 0.74;

/** Rueda ferroviaria de revolución (eje x): llanta con pestaña hacia dentro (−x local), disco cóncavo y cubo. */
const gRuedaFerro = (r: number) => memo(`rf${r}`, () => ao(new THREE.LatheGeometry([[0.09, -0.07], [r * 0.55, -0.06], [r * 0.9, -0.075],
  [r + 0.032, -0.075], [r + 0.032, -0.055], [r, -0.04], [r, 0.07], [r * 0.93, 0.075], [r * 0.6, 0.02], [r * 0.3, 0.05], [0.09, 0.05]]
  .map(([a, b]) => new THREE.Vector2(a, b)), 28).rotateZ(-Math.PI / 2), 0.85));

/** Muelle helicoidal (eje z), de radio rm y alto h. */
const gMuelle = (rm: number, h: number) => memo(`muelle${rm}|${h}`, () => {
  const vueltas = 3.5;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const a = t * vueltas * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * rm, Math.sin(a) * rm, t * h));
  }
  return ao(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, rm * 0.24, 5), 0.85);
});

/**
 * Bogie de fundición (tipo Hi-Ad de tres ejes en la locomotora, Barber de dos en los vagones): bastidor lateral por
 * perfil (larguero arqueado con las mandíbulas de las cajas de grasa), cajas de grasa con su tapa, muelles helicoidales,
 * traviesa, cilindros de freno con zapatas, ruedas con pestaña sobre ejes montados.
 */
const bogie = (g: THREE.Group, y: number, ejes: number, r: number, paso: number) => {
  const gris = pinturaGastada('#2C2F33', 0.6);
  const L = paso * (ejes - 1) + 1.3;
  const zt = r + 0.5;
  const zl = r - 0.12;
  // Larguero lateral: arriba recto con los extremos achaflanados; abajo, mandíbulas sobre cada eje.
  const pts: [number, number][] = [[-L / 2, zt - 0.22], [-L / 2 + 0.2, zt], [L / 2 - 0.2, zt], [L / 2, zt - 0.22], [L / 2, zl + 0.1]];
  for (let k = ejes - 1; k >= 0; k--) {
    const ya = (k - (ejes - 1) / 2) * paso;
    pts.push([ya + 0.32, zl], [ya + 0.32, r + 0.12], [ya - 0.32, r + 0.12], [ya - 0.32, zl]);
    if (k > 0) pts.push([ya - paso / 2 + 0.2, zl - 0.1], [ya - paso / 2 - 0.2, zl - 0.1]);
  }
  pts.push([-L / 2, zl + 0.1]);
  const larguero = gPerfil(`larguero${ejes}|${r}|${paso}`, pts, 0.2, 0.03);
  for (const s of [-1, 1]) poner(g, larguero, gris, s * 0.98, y, Z_CARRIL);
  // Traviesa central con la placa del pivote y los muelles a ambos lados.
  caja(g, gris, 1.8, 0.7, 0.32, 0, y, Z_CARRIL + r + 0.05);
  const acero = metal('#6E7378', 0.4);
  for (let k = 0; k < ejes; k++) {
    const yy = y + (k - (ejes - 1) / 2) * paso;
    for (const s of [-1, 1]) {
      poner(g, gRuedaFerro(r), acero, s * 0.7175, yy, Z_CARRIL + r).scale.x = s;
      cajaR(g, pinturaGastada('#33373B', 0.55), 0.3, 0.42, 0.36, 0.05, s * 1.0, yy, Z_CARRIL + r - 0.2); // caja de grasa
      cilX(g, metal('#8A9096', 0.35), r * 0.22, 0.06, s * 1.17, yy, Z_CARRIL + r - 0.02, 12); // tapa del eje
      poner(g, gMuelle(0.08, 0.3), metal('#7E848A', 0.35), s * 1.0, yy, Z_CARRIL + r + 0.16);
      // Zapata de freno contra la llanta y su cilindro.
      caja(g, lacado('#1E2023', 0.7, 0.3), 0.12, 0.08, 0.32, s * 0.72, yy + r + 0.06, Z_CARRIL + r - 0.16);
    }
    cilX(g, gris, 0.075, 1.44, 0, yy, Z_CARRIL + r, 8);
  }
  for (const s of [-1, 1]) {
    for (const d of [-0.2, 0.2]) poner(g, gMuelle(0.11, 0.32), metal('#7E848A', 0.35), s * 0.82, y + d, Z_CARRIL + r + 0.37);
    cilY(g, pinturaGastada('#4A4F55', 0.5), 0.11, 0.45, s * 1.18, y + paso * 0.5, Z_CARRIL + r + 0.32, 12); // cilindro de freno
  }
};

/** Contenedor ISO con costados corrugados (una geometría por tamaño; el color, en el material). */
const gContenedor = (largo: number, alto: number) => memo(`cont${largo}|${alto}`, () => {
  const piezas: THREE.BufferGeometry[] = [new THREE.BoxGeometry(2.42, largo, alto).translate(0, 0, alto / 2)];
  for (let y = -largo / 2 + 0.25; y < largo / 2 - 0.2; y += 0.3) {
    for (const s of [-1, 1]) piezas.push(new THREE.BoxGeometry(0.04, 0.12, alto - 0.18).translate(s * 1.22, y, alto / 2));
  }
  // Puertas: cuatro barras de cierre en un extremo; marcos de esquina.
  for (const x of [-0.75, -0.3, 0.3, 0.75]) piezas.push(new THREE.BoxGeometry(0.05, 0.05, alto - 0.2).translate(x, -largo / 2 - 0.02, alto / 2));
  for (const s of [-1, 1]) for (const t of [-1, 1]) piezas.push(new THREE.BoxGeometry(0.12, 0.12, alto).translate(s * 1.17, t * (largo / 2 - 0.06), alto / 2));
  return ao(mergeGeometries(piezas.map((p) => p.toNonIndexed()))!, 0.7);
});
const contenedor = (g: THREE.Group, largo: number, alto: number, color: string, x: number, y: number, z: number) =>
  poner(g, gContenedor(largo, alto), lacado(color, 0.7, 0.15), x, y, z);

/**
 * Locomotora diésel-eléctrica de mercancías (clase ES44AC/SD70ACe, genérica): 22,3 × 3,1 × 4,7 m sobre el carril, dos
 * bogies de tres ejes a 13,8 m entre pivotes (rueda de 1,07 m). Medidas de catálogo de la clase (GE ES44AC: 73' 2" ×
 * 10' 3" × 15' 5"); las cotas de capó, cabina y alas del radiador, estimadas por fotografía (±10 cm).
 * Capó largo por sección extruida con puertas, lamas y regueros de hollín; abultamiento del freno dinámico tras la
 * cabina; sección de radiadores con las «alas» que se abren arriba y dos ventiladores; cabina de seguridad con morro
 * inclinado, parabrisas partido, ventanillas, aire acondicionado y bocina; depósito de combustible, quitanieves,
 * enganches, escalerillas, pasamanos y faros. Librea genérica: naranja con bastidor negro y franja reflectante.
 */
const locomotora = (g: THREE.Group, yc: number) => {
  const naranja = pinturaPaneles('#D9661E', enMetros(texCapo(), 3.2, 1.2));
  const naranjaLiso = pinturaGastada('#D9661E', 0.42);
  const negro = pinturaGastada('#1F2124', 0.6);
  const amarillo = lacado('#E8C21E', 0.5);
  const y = (d: number) => yc + d;
  const zd = Z_CARRIL + 1.5; // cubierta (pasillos)
  // Bastidor: larguero con la franja reflectante, chapa de la cubierta y pasillos con chapa estriada.
  cajaR(g, negro, 3.1, 22.0, 0.45, 0.04, 0, y(0), zd - 0.45);
  caja(g, lacado('#F2EFE6', 0.4), 3.12, 18.6, 0.1, 0, y(-0.6), zd - 0.3);
  for (const s of [-1, 1]) {
    // Escalerillas en las cuatro esquinas: largueros y tres peldaños por debajo del bastidor; asideros amarillos.
    for (const d of [-10.35, 10.35]) {
      for (const sy of [-0.42, 0.42]) caja(g, negro, 0.06, 0.06, 1.15, s * 1.5, y(d + sy), Z_CARRIL + 0.25);
      for (let k = 0; k < 3; k++) caja(g, metal('#5A5F64', 0.5), 0.3, 0.84, 0.04, s * 1.38, y(d), Z_CARRIL + 0.3 + k * 0.38);
      barra(g, amarillo, [s * 1.55, y(d - 0.45), zd], [s * 1.55, y(d - 0.45), zd + 1.0], 0.025);
      barra(g, amarillo, [s * 1.55, y(d + 0.45), zd], [s * 1.55, y(d + 0.45), zd + 1.0], 0.025);
    }
  }
  // Depósito de combustible entre bogies (sección redondeada abajo) con su indicador y boca de carga.
  poner(g, gSeccion('loco-deposito', rectRedondo(2.5, 1.05, 0.12, 0, 0.42), -3.8, 3.4, 0.08), pinturaGastada('#2A2D30', 0.6),
    0, yc, Z_CARRIL + 0.32);
  for (const s of [-1, 1]) {
    cilX(g, metal('#AEB4BA', 0.3), 0.09, 0.06, s * 1.25, y(1.2), Z_CARRIL + 0.95, 12);
    cilX(g, lacado('#3B3F43', 0.5, 0.5), 0.12, 0.08, s * 1.25, y(-2.6), Z_CARRIL + 1.15, 12);
  }
  // Depósitos de aire y tuberías bajo el bastidor (lado izquierdo), a la vista entre el depósito y los bogies.
  for (const d of [-4.6, 4.6]) cilY(g, lacado('#3A3D41', 0.5, 0.4), 0.22, 1.2, -0.9, y(d), Z_CARRIL + 0.85, 12);
  for (const d of [-6.9, 6.9]) bogie(g, y(d), 3, 0.535, 2.0);
  // Capó largo: sección de 2,55 m con las esquinas de arriba redondeadas, de la cabina a los radiadores.
  poner(g, gSeccion('loco-capo', rectRedondo(2.55, 2.95, 0.32), -7.2, 1.45, 0.06), naranja, 0, yc, zd);
  // Freno dinámico tras la cabina: el capó se ensancha y sube; rejillas de las resistencias en el techo.
  poner(g, gSeccion('loco-freno', rectRedondo(3.0, 3.18, 0.28), 1.35, 4.05, 0.06), naranja, 0, yc, zd);
  for (const s of [-1, 1]) caja(g, rejilla(), 0.9, 2.2, 0.03, s * 0.75, y(2.7), zd + 3.17);
  caja(g, rejilla(), 0.03, 1.4, 1.1, -1.505, y(3.2), zd + 1.6); // toma de aire inercial (lado izquierdo)
  // Radiadores: las alas se abren arriba (2,55 → 3,1 m) con los paneles del radiador en el tramo inclinado.
  const ala: [number, number][] = [[-1.275, 0], [1.275, 0], [1.275, 1.55], [1.55, 2.2], [1.55, 2.98], [1.42, 3.12], [-1.42, 3.12],
    [-1.55, 2.98], [-1.55, 2.2], [-1.275, 1.55]];
  poner(g, gSeccion('loco-radiador', ala, -10.75, -7.15, 0.05), naranja, 0, yc, zd);
  const inc = Math.atan2(1.55 - 1.275, 2.2 - 1.55);
  for (const s of [-1, 1]) {
    const p = caja(g, rejilla(), 0.03, 3.2, 0.7, s * 1.29, y(-8.95), zd + 1.55);
    p.rotation.y = s * inc;
    caja(g, rejilla(), 0.03, 3.2, 0.62, s * 1.565, y(-8.95), zd + 2.28);
  }
  // Dos ventiladores en el techo del radiador (Ø 1,5 m), con su aro.
  for (const d of [-9.85, -8.05]) {
    poner(g, memo('ventilador-loco', () => ao(new THREE.CircleGeometry(0.75, 32), 1)), mat('vent-loco', () => new THREE.MeshStandardMaterial({
      map: texVentilador(), roughness: 0.6, metalness: 0.4, vertexColors: true})), 0, y(d), zd + 3.18);
    poner(g, memo('aro-vent', () => ao(new THREE.TorusGeometry(0.77, 0.05, 6, 32), 1)), negro, 0, y(d), zd + 3.17);
  }
  // Escape (silenciador rectangular con la boca oscura) y tapas de registro en el techo del capó.
  cajaR(g, naranjaLiso, 0.55, 1.1, 0.32, 0.08, 0, y(-1.6), zd + 2.92);
  caja(g, lacado('#151618', 0.9), 0.36, 0.8, 0.02, 0, y(-1.6), zd + 3.24);
  for (const d of [-5.6, -4.0, 0.2]) cajaR(g, naranjaLiso, 1.2, 0.9, 0.06, 0.02, 0, y(d), zd + 2.94);
  // Cabina: sección de 3,05 m con techo redondeado; morro bajo inclinado delante, parabrisas partido.
  poner(g, gSeccion('loco-cabina', rectRedondo(3.05, 3.25, 0.26), 4.05, 7.0, 0.07), naranja, 0, yc, zd);
  poner(g, gPerfil('loco-morro2', [[0, 0], [2.55, 0], [2.7, 0.12], [2.7, 1.12], [2.45, 1.4], [0, 1.95]], 2.75, 0.09), naranjaLiso, 0, y(7.0), zd);
  const vid = cristal();
  const marco = lacado('#1A1B1D', 0.6, 0.2);
  for (const s of [-1, 1]) {
    // Parabrisas (dos hojas con su marco), ventanillas laterales y la franja del techo.
    caja(g, marco, 1.28, 0.05, 0.98, s * 0.73, y(7.06), zd + 2.0);
    caja(g, vid, 1.18, 0.05, 0.88, s * 0.73, y(7.09), zd + 2.05);
    caja(g, marco, 0.05, 1.86, 0.92, s * 1.585, y(5.55), zd + 1.98);
    caja(g, vid, 0.05, 0.84, 0.82, s * 1.6, y(6.0), zd + 2.03);
    caja(g, vid, 0.05, 0.84, 0.82, s * 1.6, y(5.08), zd + 2.03);
    // Faros de cuneta en el quitanieves, luces de cola y placas de número (cajas claras) en el frontal de la cabina.
    cilY(g, luz('#FFF6D8', 3.2), 0.1, 0.06, s * 1.05, y(9.72), zd - 0.3, 14);
    cilY(g, lacado('#1A1B1D', 0.5, 0.3), 0.13, 0.08, s * 1.05, y(9.68), zd - 0.3, 14);
    caja(g, lacado('#EFEDE6', 0.4), 0.55, 0.04, 0.24, s * 0.95, y(7.04), zd + 3.0);
    cilY(g, luz('#FF5A3C', 1.5), 0.07, 0.05, s * 1.2, y(-11.0), zd + 2.6, 10);
    // Pasamanos: barandilla amarilla con candeleros por los pasillos (del morro a la cola).
    barra(g, amarillo, [s * 1.5, y(-10.6), zd + 1.0], [s * 1.5, y(4.0), zd + 1.0], 0.025);
    for (let d = -10.6; d <= 4.0; d += 1.46) barra(g, amarillo, [s * 1.5, y(d), zd], [s * 1.5, y(d), zd + 1.0], 0.02);
    barra(g, amarillo, [s * 1.4, y(7.1), zd + 0.95], [s * 1.4, y(9.6), zd + 0.95], 0.025);
  }
  // Puerta del morro, faros dobles en lo alto del morro y visera.
  caja(g, marco, 0.62, 0.04, 1.0, 0.75, y(9.73), zd + 0.08);
  for (const s of [-1, 1]) cilY(g, luz('#FFF6D8', 3.5), 0.11, 0.06, s * 0.22, y(9.66), zd + 1.08, 14);
  caja(g, marco, 0.75, 0.05, 0.3, 0, y(9.64), zd + 0.94);
  // Techo de la cabina: aire acondicionado, bocina de tres trompetas, antenas y la cúpula del GPS.
  cajaR(g, lacado('#E9E7E0', 0.5), 1.4, 1.2, 0.38, 0.1, 0, y(4.75), zd + 3.2);
  for (const [dx, dl] of [[-0.12, 0.42], [0, 0.3], [0.12, 0.36]] as [number, number][]) {
    cilY(g, metal('#C3C7CB', 0.25), 0.045, dl, dx + 0.6, y(6.1 + dl / 2), zd + 3.35, 10);
  }
  cilZ(g, lacado('#E9E7E0', 0.5), 0.12, 0.1, 0.12, -0.7, y(6.3), zd + 3.22, 12);
  barra(g, lacado('#1A1B1D', 0.5), [-1.0, y(5.4), zd + 3.22], [-1.0, y(5.4), zd + 3.75], 0.015, 4);
  // Testeros: quitanieves amarillo, enganche de garras y mangueras de freno en los dos extremos.
  for (const sy of [-1, 1]) {
    const ye = sy * 11.15;
    const plow = poner(g, gPerfil('loco-quitanieves', [[-0.15, 0.98], [0.2, 0.98], [0.32, 0.5], [0.12, 0.13], [-0.15, 0.13]], 2.95, 0.03),
      amarillo, 0, y(ye - sy * 0.2), Z_CARRIL);
    plow.scale.y = sy;
    cajaR(g, negro, 0.36, 0.7, 0.32, 0.05, 0, y(ye + sy * 0.15), Z_CARRIL + 0.72);
    cajaR(g, metal('#4E5358', 0.45), 0.42, 0.22, 0.28, 0.05, 0, y(ye + sy * 0.5), Z_CARRIL + 0.74);
    for (const s of [-1, 1]) barra(g, lacado('#1A1B1D', 0.8), [s * 0.5, y(ye), Z_CARRIL + 0.9], [s * 0.45, y(ye + sy * 0.3), Z_CARRIL + 0.55], 0.04, 6);
  }
  caja(g, lacado('#151618', 0.9), 2.4, 0.04, 2.2, 0, y(-10.78), zd + 0.5); // testero trasero del radiador (rejilla de salida)
  caja(g, rejilla(), 2.2, 0.04, 2.0, 0, y(-10.8), zd + 0.6);
};

/** Vagón plataforma de doble pila (well car, ~21 m): contenedor de 40' abajo y de 53' (doméstico) arriba. */
const vagonDoblePila = (g: THREE.Group, yc: number, colores: [string, string]) => {
  const gris = lacado('#4C5156', 0.65, 0.3);
  for (const s of [-1, 1]) caja(g, gris, 0.3, 19.6, 1.3, s * 1.42, yc, Z_CARRIL + 0.7);
  caja(g, gris, 2.6, 18.4, 0.15, 0, yc, Z_CARRIL + 0.55);
  for (const d of [-9.4, 9.4]) {
    caja(g, gris, 3.0, 1.6, 0.6, 0, yc + d, Z_CARRIL + 1.0);
    bogie(g, yc + d, 2, 0.42, 1.75);
  }
  contenedor(g, 12.19, 2.59, colores[0], 0, yc, Z_CARRIL + 0.7);
  contenedor(g, 16.15, 2.9, colores[1], 0, yc, Z_CARRIL + 3.31);
};

/** Tolva abierta para carbón (≈ 16,3 × 3,2 × 3,9 m), tres tolvas inclinadas y la carga en caballón. */
const vagonTolva = (g: THREE.Group, yc: number) => {
  const cuerpo = lacado('#6B3A2C', 0.75, 0.25);
  caja(g, lacado('#2C2F33', 0.6, 0.4), 1.0, 16.3, 0.3, 0, yc, Z_CARRIL + 1.0);
  cajaR(g, cuerpo, 3.2, 15.4, 2.2, 0.06, 0, yc, Z_CARRIL + 1.9);
  for (const d of [-4.6, 0, 4.6]) {
    poner(g, memo('tolva-boca', () => {
      const geo = new THREE.CylinderGeometry(1.5, 0.45, 1.3, 4, 1).rotateY(Math.PI / 4).rotateX(Math.PI / 2).translate(0, 0, 0.65);
      geo.scale(1.35, 1.0, 1);
      return geo;
    }), cuerpo, 0, yc + d, Z_CARRIL + 0.6);
  }
  for (let d = -7; d <= 7; d += 1.4) for (const s of [-1, 1]) caja(g, lacado('#5A3024', 0.7, 0.3), 0.04, 0.12, 2.1, s * 1.62, yc + d, Z_CARRIL + 1.95);
  poner(g, gLoft('carbon', [
    {y: -7.5, w: 3.0, zb: 3.9, zt: 4.1, n: 3}, {y: -6.5, w: 3.1, zb: 3.9, zt: 4.75, n: 2}, {y: 6.5, w: 3.1, zb: 3.9, zt: 4.75, n: 2},
    {y: 7.5, w: 3.0, zb: 3.9, zt: 4.1, n: 3},
  ], 18, 2, undefined, 0.75), lacado('#1D1D1F', 0.95, 0), 0, yc, Z_CARRIL);
  for (const d of [-6.8, 6.8]) bogie(g, yc + d, 2, 0.42, 1.75);
};

/** Tren de mercancías: locomotora + dos vagones de doble pila + dos tolvas de carbón, sobre su vía (≈ 103 m). */
const trenMercancias = () => {
  const g = new THREE.Group();
  const L = 103;
  via(g, L + 4);
  let y = L / 2 - 11.15;
  locomotora(g, y);
  y -= 11.15 + 0.9 + 10.5;
  vagonDoblePila(g, y, ['#2F5D8A', '#C7A13A']);
  y -= 21.9;
  vagonDoblePila(g, y, ['#A4452F', '#D4D2CA']);
  y -= 10.5 + 0.9 + 8.15;
  vagonTolva(g, y);
  y -= 17.2;
  vagonTolva(g, y);
  return normalizar(g, L);
};

/**
 * Tren de alta velocidad (morro largo tipo Shinkansen N700, genérico): composición corta de tres coches,
 * 27,35 + 25 + 27,35 m, ancho 3,38 m, alto 3,6 m sobre carril; morro aerodinámico de ~10,7 m. Total ≈ 80 m.
 */
const trenAltaVelocidad = () => {
  const g = new THREE.Group();
  const L = 80.5;
  via(g, L + 4);
  const blanco = carroceria('#F4F5F3', 0.1);
  const azul = carroceria('#1F4FA0', 0.35);
  const z0 = Z_CARRIL;
  const seccion = (y: number): Est => ({y, w: 3.38, zb: z0 + 0.45, zt: z0 + 3.6, n: 3.5, nb: 6});
  const coche = (yc: number, largo: number, morro: 0 | 1 | -1) => {
    const ext = largo / 2;
    if (morro === 0) {
      poner(g, gLoft('ave-medio', [seccion(-ext), seccion(ext)], 36, 1, undefined, 0.6), blanco, 0, yc, 0);
    } else {
      // Morro en y > 0 (se refleja para la cola). s = distancia desde la punta.
      const est: Est[] = [
        {y: -ext, w: 3.38, zb: z0 + 0.45, zt: z0 + 3.6, n: 3.5, nb: 6},
        {y: ext - 10.7, w: 3.38, zb: z0 + 0.45, zt: z0 + 3.6, n: 3.5, nb: 6},
        {y: ext - 8.4, w: 3.38, zb: z0 + 0.45, zt: z0 + 3.38, n: 3.2, nb: 6},
        {y: ext - 6.8, w: 3.36, zb: z0 + 0.45, zt: z0 + 2.78, n: 2.8, nb: 6},
        {y: ext - 5.0, w: 3.2, zb: z0 + 0.45, zt: z0 + 1.98, n: 2.5, nb: 5},
        {y: ext - 2.6, w: 2.75, zb: z0 + 0.46, zt: z0 + 1.42, n: 2.4, nb: 4},
        {y: ext - 0.7, w: 1.6, zb: z0 + 0.5, zt: z0 + 1.0, n: 2.2, nb: 3},
        {y: ext, w: 0.25, zb: z0 + 0.62, zt: z0 + 0.78, n: 2},
      ];
      const geo = gLoft(`ave-morro${largo}`, est, 48, 4, undefined, 0.6);
      const o = poner(g, geo, blanco, 0, yc, 0);
      if (morro === -1) o.scale.y = -1;
      o.updateMatrixWorld(true);
      // Sobre la superficie del morro (rayos): parabrisas de la cabina en cuatro gajos y la franja azul que lo recorre.
      const yN = (d: number) => yc + morro * (ext - d);
      const eje = () => z0 + 1.5;
      const ys = (d0: number, d1: number, paso: number) => {
        const r: number[] = [];
        for (let d = d0; d <= d1 + 1e-6; d += paso) r.push(yN(d));
        return r;
      };
      for (let k = 0; k < 4; k++) {
        const t0 = -0.62 + k * 0.31;
        parche(g, cristal(), [o], yN(5.3), yN(7.6), t0 + 0.015, t0 + 0.295, z0 + 1.5, 0.04, 6, 3);
      }
      // Marco negro del parabrisas y franjas azules (gruesa y fina) siguiendo la curva del morro.
      cinta(g, lacado('#151A20', 0.4), [o], ys(5.15, 5.3, 0.15), -0.66, 0.66, eje, 0.015);
      for (const sx of [-1, 1]) {
        cinta(g, azul, [o], ys(0.9, 11, 0.3), sx * 1.56, sx * 1.68, () => z0 + 1.38, 0.02);
        cinta(g, azul, [o], ys(1.6, 11, 0.3), sx * 1.47, sx * 1.5, () => z0 + 1.38, 0.02);
      }
      for (const s of [-1, 1]) caja(g, luz('#F3F8FF', 3), 0.32, 0.25, 0.08, s * 0.62, yc + morro * (ext - 1.25), z0 + 1.15);
    }
    // Franja azul y ventanas en la parte de sección constante.
    const y0 = morro === 1 ? -ext + 0.6 : morro === -1 ? -ext + 10.0 : -ext + 0.6;
    const y1 = morro === 1 ? ext - 10.0 : ext - 0.6;
    for (const s of [-1, 1]) {
      const largoF = y1 - y0;
      caja(g, azul, 0.03, largoF, 0.32, s * 1.69, yc + (y0 + y1) / 2, z0 + 1.2);
      caja(g, azul, 0.03, largoF, 0.06, s * 1.69, yc + (y0 + y1) / 2, z0 + 1.62);
      for (let yy = y0 + 1.6; yy < y1 - 1.2; yy += 1.04) caja(g, cristal(), 0.04, 0.62, 0.52, s * 1.68, yc + yy, z0 + 2.1);
      // Puertas (algo más fuera que la franja: si comparten plano, parpadean) con su ventanilla.
      for (const yy of [y0 + 0.6, y1 - 0.6]) {
        caja(g, lacado('#C8CCD0', 0.4), 0.03, 0.85, 1.9, s * 1.705, yc + yy, z0 + 0.9);
        caja(g, cristal(), 0.03, 0.4, 0.5, s * 1.715, yc + yy, z0 + 2.05);
      }
    }
    for (const d of [-ext + 3.0, ext - 3.0]) bogie(g, yc + d, 2, 0.43, 2.5);
  };
  coche(L / 2 - 13.675, 27.35, 1);
  coche(0, 25, 0);
  coche(-L / 2 + 13.675, 27.35, -1);
  // Fuelles entre coches y pantógrafo con su carenado en el coche central.
  for (const s of [-1, 1]) poner(g, gLoft('fuelle', [{y: -0.3, w: 3.0, zb: z0 + 0.6, zt: z0 + 3.4, n: 3.5}, {y: 0.3, w: 3.0, zb: z0 + 0.6, zt: z0 + 3.4, n: 3.5}],
    24, 1, undefined, 0.6), lacado('#2E3236', 0.85), 0, s * 12.8, 0);
  cajaR(g, lacado('#DDE0E2', 0.4, 0.3), 1.2, 3.6, 0.35, 0.15, 0, 4.0, z0 + 3.55);
  const panto = metal('#7E858C', 0.4);
  const aislador = lacado('#B54A2E', 0.4, 0.1);
  for (const [x, y] of [[-0.45, 2.9], [0.45, 2.9], [-0.45, 4.9], [0.45, 4.9]]) cilZ(g, aislador, 0.07, 0.06, 0.32, x, y, z0 + 3.9, 8);
  caja(g, panto, 1.1, 2.3, 0.08, 0, 3.9, z0 + 4.22); // bastidor base
  barra(g, panto, [-0.3, 3.0, z0 + 4.3], [0, 4.5, z0 + 4.95], 0.05); // brazo inferior
  barra(g, panto, [0.3, 3.0, z0 + 4.3], [0, 4.5, z0 + 4.95], 0.05);
  barra(g, panto, [0, 4.5, z0 + 4.95], [0, 3.3, z0 + 5.55], 0.04); // brazo superior
  caja(g, panto, 1.5, 0.14, 0.06, 0, 3.3, z0 + 5.55); // frotador
  for (const sx of [-1, 1]) barra(g, panto, [sx * 0.75, 3.3, z0 + 5.58], [sx * 0.95, 3.3, z0 + 5.45], 0.025); // cuernos
  return normalizar(g, L);
};

// ══ AVIACIÓN ═════════════════════════════════════════════════════════════════════════════

/** Ala por secciones a lo largo de la envergadura (x): [x, borde de ataque en y, cuerda, z, espesor]. */
const gAla = (clave: string, secciones: [number, number, number, number, number][]) => memo(`ala${clave}`, () => {
  const est: Est[] = secciones.map(([x, ba, cuerda, z, esp]) => ({y: x, w: cuerda, x: -(ba - cuerda / 2), zb: z - esp / 2, zt: z + esp / 2, n: 2}));
  const geo = gLoft(`alaL${clave}`, est, 16, 2, undefined, 0.85).clone();
  // El loft avanza en y; se gira para que la envergadura quede en x (y_loft → x, x_loft → −y).
  return geo.rotateZ(-Math.PI / 2);
});

/** Góndola de motor turbofán (torno a lo largo de y) con boca cromada y tobera oscura; frontal en y = largo. */
const gGondola = (r: number, largo: number) => memo(`gondola${r}|${largo}`, () => {
  const p = [[0.02, -0.12], [0.3, -0.06], [0.38, 0], [0.5, 0.0], [0.56, 0.12], [0.78, 0.3], [0.86, 0.33], [0.95, 0.38], [1.0, 0.62],
    [0.97, 0.88], [0.9, 0.97], [0.84, 1.0], [0.74, 1.0]].map(([a, b]) => new THREE.Vector2(a * r, b * largo));
  const geo = new THREE.LatheGeometry(p, 28);
  colorear(geo, (_x, y) => (y > largo * 0.955 ? '#D5DADE' : y < largo * 0.3 ? '#5C636A' : y < largo * 0.36 ? '#C9A24A' : LIBREA));
  return ao(geo, 0.75);
});

/** Cara del fan: álabes curvos de titanio sobre fondo oscuro. */
const texFan = () => lienzo('fan', 256, 256, (c, w, h) => {
  c.fillStyle = '#16191C';
  c.fillRect(0, 0, w, h);
  c.translate(w / 2, h / 2);
  for (let i = 0; i < 22; i++) {
    c.save();
    c.rotate((i / 22) * Math.PI * 2);
    const gr = c.createLinearGradient(0, 0, 120, 0);
    gr.addColorStop(0, '#5E656C');
    gr.addColorStop(1, '#A9B0B7');
    c.fillStyle = gr;
    c.beginPath();
    c.moveTo(22, -3);
    c.quadraticCurveTo(70, -2, 126, 10);
    c.lineTo(126, 22);
    c.quadraticCurveTo(70, 8, 22, 4);
    c.fill();
    c.restore();
  }
});

/** Librea genérica (sin aerolínea real): azul noche en vientre, góndolas y deriva; filete dorado. */
const LIBREA = '#24497A';
const ACENTO = '#D4A84A';
/** Deriva: azul noche con un emblema abstracto (anillo dorado y dos arcos blancos). */
const texCola = () => lienzo('cola', 256, 256, (c, w, h) => {
  c.fillStyle = LIBREA;
  c.fillRect(0, 0, w, h);
  c.strokeStyle = ACENTO;
  c.lineWidth = 9;
  c.beginPath();
  c.arc(w * 0.62, h * 0.42, 44, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = '#F4F5F3';
  c.lineWidth = 7;
  for (const k of [0, 1]) {
    c.beginPath();
    c.arc(w * 0.62 - 10 + k * 16, h * 0.42 + 26, 40, Math.PI * 1.15, Math.PI * 1.75);
    c.stroke();
  }
  c.fillStyle = ACENTO;
  c.fillRect(0, h - 14, w, 6);
});

type OpcionesAvion = {
  largo: number; envergadura: number; radio: number; motores: number[]; rMotor: number; lMotor: number;
  /** Distancia del morro al borde de ataque en la raíz del ala. */
  raizAla: number; cuerdaRaiz: number; cuerdaPunta: number; flecha: number; diedro: number;
  joroba?: boolean; ventanillas: boolean; aleta: boolean; clave: string;
  /** Aparcado: tren de aterrizaje fuera y origen en el suelo (si no, en vuelo con las compuertas cerradas). */
  tierra?: boolean;
};

/** Avión de reacción de fuselaje ancho (librea neutra: blanco con vientre gris). */
const avion = (o: OpcionesAvion) => {
  const g = new THREE.Group();
  const L = o.largo;
  const R = o.radio;
  const yN = L / 2; // morro
  const blanco = carroceria(BLANCO, 0.05);
  const s = (d: number) => yN - d; // distancia desde el morro → y
  const fuselaje: Est[] = [
    {y: s(0), w: R * 0.2, zb: -R * 0.32, zt: -R * 0.14},
    {y: s(0.35), w: R * 0.6, zb: -R * 0.47, zt: R * 0.0},
    {y: s(0.9), w: R * 0.88, zb: -R * 0.57, zt: R * 0.18},
    {y: s(2.8), w: R * 1.42, zb: -R * 0.82, zt: R * 0.55},
    {y: s(5.5), w: R * 1.82, zb: -R * 0.95, zt: R * 0.82},
    {y: s(9.5), w: R * 2, zb: -R, zt: R},
    {y: s(L * 0.66), w: R * 2, zb: -R, zt: R},
    {y: s(L * 0.76), w: R * 1.8, zb: -R * 0.62, zt: R * 0.97},
    {y: s(L * 0.88), w: R * 1.15, zb: R * -0.02, zt: R * 0.86},
    {y: s(L * 0.97), w: R * 0.42, zb: R * 0.38, zt: R * 0.66},
    {y: s(L), w: R * 0.16, zb: R * 0.47, zt: R * 0.55},
  ];
  // Vientre gris claro; cristales de la cabina de vuelo; costura de la puerta de morro en el carguero.
  const fus = poner(g, gLoft(`fuselaje-${o.clave}`, fuselaje, 48, 4, (_x, y, z) => {
    const d = yN - y;
    return z < -R * 0.36 ? LIBREA : null;
  }, 0.78), blanco);
  // Altura del eje del fuselaje a cada y (interpolando las estaciones): los rayos de la librea apuntan a él.
  const zEje = (y: number) => {
    for (let i = 0; i < fuselaje.length - 1; i++) {
      const [a, b] = [fuselaje[i], fuselaje[i + 1]];
      if (y <= a.y && y >= b.y) {
        const t = (a.y - y) / (a.y - b.y);
        return ((a.zb + a.zt) / 2) * (1 - t) + ((b.zb + b.zt) / 2) * t;
      }
    }
    return 0;
  };
  const superficie: THREE.Object3D[] = [fus];
  if (o.joroba) {
    // Cubierta superior corta del 747 carguero: joroba hasta ~1/3 de la eslora, con la cabina de vuelo arriba.
    // Arranca casi en la punta del morro para que el perfil suba de un solo trazo hasta el techo de la cubierta superior.
    superficie.push(poner(g, gLoft(`joroba-${o.clave}`, [
      {y: s(1.6), w: R * 0.62, zb: -R * 0.1, zt: R * 0.38, n: 2.2},
      {y: s(3.2), w: R * 1.2, zb: -R * 0.15, zt: R * 0.92, n: 2.1},
      {y: s(6.0), w: R * 1.6, zb: -R * 0.1, zt: R * 1.28, n: 2.1},
      {y: s(9.5), w: R * 1.74, zb: -R * 0.1, zt: R * 1.42, n: 2.1},
      {y: s(22), w: R * 1.74, zb: -R * 0.1, zt: R * 1.42, n: 2.1},
      {y: s(28), w: R * 1.55, zb: -R * 0.1, zt: R * 1.16, n: 2.1},
      {y: s(32), w: R * 1.0, zb: 0, zt: R * 0.9, n: 2.2},
    ], 36, 4, undefined, 0.95), blanco));
  }
  for (const m of superficie) m.updateMatrixWorld(true);
  // Filete dorado sobre el límite blanco/azul, de morro a cola, siguiendo la curva del fuselaje.
  const ysFilete: number[] = [];
  for (let d = 3.2; d < L * 0.9; d += 0.7) ysFilete.push(s(d));
  for (const lado of [-1, 1]) cinta(g, lacado(ACENTO, 0.35, 0.4), [fus], ysFilete, lado * 1.88, lado * 1.95, zEje);
  // Escape del APU en la punta de la cola.
  cilY(g, lacado('#2A2D31', 0.5, 0.6), R * 0.09, 0.6, 0, s(L) - 0.05, R * 0.51, 14);
  // Cabina de vuelo: parabrisas y ventanillas laterales como paneles de cristal posados sobre el morro (rayos).
  const panel = (d0: number, d1: number, t0: number, t1: number, zEje: number) =>
    parche(g, cristal(), superficie, s(d0), s(d1), t0, t1, zEje, 0.06, 3, 5);
  const cabina: [number, number, number, number][] = o.joroba
    ? [[4.7, 5.5, 0.05, 0.42], [5.6, 6.3, 0.5, 0.86], [6.4, 6.9, 0.56, 0.9]]
    : [[2.35, 3.3, 0.05, 0.52], [3.4, 4.15, 0.58, 0.98], [4.25, 4.85, 0.64, 0.98]];
  for (const lado of [-1, 1]) for (const [d0, d1, t0, t1] of cabina) panel(d0, d1, lado * t0, lado * t1, o.joroba ? R * 0.62 : -R * 0.12);
  if (o.joroba) {
    // Costura de la puerta de morro abatible: anillo que baja bajo la joroba y rodea el vientre (bisagra arriba).
    const costura = lacado('#868D94', 0.5, 0.2);
    let previo: V3 | null = null;
    for (let th = 0.95; th <= Math.PI * 2 - 0.95 + 1e-6; th += 0.16) {
      const p = sobre(superficie, s(7.1 + Math.abs(th - Math.PI) * 0.35), th, 0, 0.012);
      if (previo) barra(g, costura, previo, p, 0.035, 4);
      previo = p;
    }
  }
  // Líneas de paneles (juntas circunferenciales) en el tramo cilíndrico.
  const anillo = gLoft(`anillo${R}`, [{y: -0.04, w: 2 * R + 0.03, zb: -R - 0.015, zt: R + 0.015}, {y: 0.04, w: 2 * R + 0.03, zb: -R - 0.015,
    zt: R + 0.015}], 48, 1, undefined, 0.9);
  for (let d = 11; d < L * 0.65; d += 5.6) poner(g, anillo, lacado('#C9CED3', 0.5, 0.1), 0, s(d), 0);
  // Compuertas del tren de aterrizaje (morro y principal) en el vientre.
  const compuerta = lacado('#B3B9BF', 0.5, 0.2);
  const tapa = (d: number, largo: number, ancho: number, x: number) => {
    const p = sobre(superficie, s(d), Math.PI, 0, 0.0);
    caja(g, compuerta, ancho, largo, 0.05, x, s(d), p[2] - 0.03);
  };
  tapa(6.5, 3.2, 0.9, 0);
  for (const x of [-1.05, 1.05]) tapa(o.raizAla + o.cuerdaRaiz * 0.75, 4.2, 1.5, x);
  // Ventanillas (una geometría) y puertas.
  if (o.ventanillas) {
    const zV = R * 0.3;
    const xV = Math.sqrt(R * R - zV * zV) + 0.015;
    poner(g, memo(`ventanillas-${o.clave}`, () => {
      const piezas: THREE.BufferGeometry[] = [];
      for (let d = 10; d < L * 0.74; d += 0.53) {
        if ([0.2, 0.36, 0.55].some((f) => Math.abs(d - L * f) < 1.4)) continue;
        for (const lado of [-1, 1]) piezas.push(new RoundedBoxGeometry(0.06, 0.26, 0.38, 1, 0.02).translate(lado * xV, s(d), zV));
      }
      return mergeGeometries(piezas)!;
    }), lacado('#1A2129', 0.2, 0.3));
    for (const f of [0.1, 0.2, 0.36, 0.55, 0.72]) {
      // Puerta: solo el contorno (junta fina), como se ve en el avión real.
      const junta = lacado('#AEB4BA', 0.5);
      for (const lado of [-1, 1]) {
        const xj = lado * (xV - 0.005);
        for (const dy of [-0.55, 0.55]) caja(g, junta, 0.03, 0.04, 1.9, xj, s(L * f) + dy, zV - 1.25);
        for (const dz of [-1.25, 0.65]) caja(g, junta, 0.03, 1.14, 0.04, xj, s(L * f), zV + dz);
      }
    }
  } else {
    // Puerta lateral de carga (popa izquierda) del carguero.
    caja(g, lacado('#D5D9DC', 0.5), 0.05, 4.0, 3.1, -(R - 0.08), s(L * 0.66), -R * 0.55);
  }
  // Carenado ventral del encastre del ala.
  poner(g, gLoft(`carenado-${o.clave}`, [
    {y: s(o.raizAla - 3), w: R * 1.2, zb: -R * 0.9, zt: -R * 0.3},
    {y: s(o.raizAla + 2), w: R * 1.75, zb: -R * 1.18, zt: -R * 0.2},
    {y: s(o.raizAla + o.cuerdaRaiz + 1), w: R * 1.7, zb: -R * 1.12, zt: -R * 0.2},
    {y: s(o.raizAla + o.cuerdaRaiz + 6), w: R * 1.0, zb: -R * 0.9, zt: -R * 0.3},
  ], 24, 3, () => LIBREA, 0.8), blanco);
  // Alas con flecha, diedro y estrechamiento; winglets curvos (opcional).
  const semi = o.envergadura / 2;
  const tg = Math.tan((o.flecha * Math.PI) / 180);
  const dz = Math.tan((o.diedro * Math.PI) / 180);
  const yRaiz = s(o.raizAla);
  const quiebro = semi * 0.32;
  const alaGeo = gAla(o.clave, [
    [0, yRaiz + 1, o.cuerdaRaiz + 1.5, -R * 0.62, o.cuerdaRaiz * 0.13],
    [R, yRaiz - R * tg * 0.6, o.cuerdaRaiz, -R * 0.6, o.cuerdaRaiz * 0.12],
    [quiebro, yRaiz - quiebro * tg, o.cuerdaRaiz * 0.62, -R * 0.6 + (quiebro - R) * dz, o.cuerdaRaiz * 0.07],
    [semi - 0.4, yRaiz - (semi - 0.4) * tg, o.cuerdaPunta, -R * 0.6 + (semi - R) * dz, o.cuerdaPunta * 0.11],
    [semi, yRaiz - semi * tg - 0.3, o.cuerdaPunta * 0.6, -R * 0.6 + (semi - R) * dz, o.cuerdaPunta * 0.06],
  ]);
  const gris = lacado('#D7DADD', 0.45, 0.1);
  // Punto del extradós del ala a la envergadura x y fracción de cuerda f (interpola las secciones de alaGeo).
  const secAla: [number, number, number, number, number][] = [
    [R, yRaiz - R * tg * 0.6, o.cuerdaRaiz, -R * 0.6, o.cuerdaRaiz * 0.12],
    [quiebro, yRaiz - quiebro * tg, o.cuerdaRaiz * 0.62, -R * 0.6 + (quiebro - R) * dz, o.cuerdaRaiz * 0.07],
    [semi - 0.4, yRaiz - (semi - 0.4) * tg, o.cuerdaPunta, -R * 0.6 + (semi - R) * dz, o.cuerdaPunta * 0.11],
  ];
  const puntoAla = (lado: number, x: number, f: number): V3 => {
    let i = 0;
    while (i < secAla.length - 2 && x > secAla[i + 1][0]) i++;
    const [a, b] = [secAla[i], secAla[i + 1]];
    const t = THREE.MathUtils.clamp((x - a[0]) / (b[0] - a[0]), 0, 1);
    const k = (j: number) => a[j] * (1 - t) + b[j] * t;
    const cuerda = k(2);
    const espesor = k(4);
    // Perfil elíptico: el extradós a la fracción f sube 2·√(f(1−f)) de la media altura.
    return [lado * x, k(1) - f * cuerda, k(3) + (espesor / 2) * 2 * Math.sqrt(f * (1 - f)) + 0.02];
  };
  const zPunta = -R * 0.6 + (semi - R) * dz;
  const yPunta = yRaiz - semi * tg;
  for (const lado of [-1, 1]) {
    const a = poner(g, alaGeo, gris);
    a.scale.x = lado;
    // Juntas de flaps, alerones y slats sobre el extradós (líneas finas a fracción de cuerda).
    const junta = lacado('#8E959C', 0.5, 0.2);
    const linea = (x0: number, x1: number, f: number) => barra(g, junta, puntoAla(lado, x0, f), puntoAla(lado, x1, f), 0.035, 4);
    linea(R + 0.6, quiebro, 0.72);
    linea(quiebro, semi * 0.74, 0.74);
    linea(semi * 0.75, semi - 1.2, 0.76);
    linea(R + 1.2, semi - 1.0, 0.13);
    for (const xs of [quiebro, semi * 0.745, semi - 1.2]) barra(g, junta, puntoAla(lado, xs, 0.72), puntoAla(lado, xs, 0.99), 0.035, 4);
    if (o.aleta) {
      // Winglet combado (tipo A350): sale de la punta en curva suave hacia arriba, con flecha y estrechamiento. Se
      // construye como un ala cuya envergadura es la altura (gAla) y se gira para ponerla de pie; z de la sección →
      // desplazamiento hacia fuera.
      const c0 = o.cuerdaPunta * 0.95;
      const wl = memo(`winglet-${o.clave}`, () => gAla(`wl-${o.clave}`, [
        [0, 0, c0, 0, c0 * 0.1],
        [0.5, -0.25, c0 * 0.9, -0.38, c0 * 0.09],
        [1.2, -0.7, c0 * 0.78, -0.68, c0 * 0.08],
        [2.4, -1.4, c0 * 0.6, -0.86, c0 * 0.07],
        [4.3, -2.5, c0 * 0.36, -0.95, c0 * 0.06],
      ]).clone().rotateY(-Math.PI / 2));
      const w = poner(g, wl, carroceria(LIBREA, 0.2), lado * (semi - 0.45), yRaiz - (semi - 0.45) * tg + 0.05, zPunta);
      w.scale.x = lado;
    }
    // Luces de navegación: verde a estribor, roja a babor; destellos blancos en las puntas.
    esfera(g, luz(lado > 0 ? '#36FF7A' : '#FF2A2A', 4), 0.22, lado * (semi + 0.05), yPunta - 0.2, zPunta + 0.05);
    // Carenados de los rieles de los flaps (tres por ala).
    for (const f of [0.3, 0.5, 0.7]) {
      const xs = semi * f;
      const cuerda = o.cuerdaRaiz + (o.cuerdaPunta - o.cuerdaRaiz) * Math.min(1, (xs - R) / (semi - R)) * 1.15;
      const yb = yRaiz - xs * tg - cuerda * 0.62;
      poner(g, gLoft('carril-flap', [{y: -2.6, w: 0.42, zb: -0.55, zt: 0, n: 2}, {y: 0, w: 0.5, zb: -0.7, zt: 0, n: 2}, {y: 1.6, w: 0.2, zb: -0.2, zt: 0, n: 2}],
        12, 3, () => '#BFC4C9', 0.8), gris, lado * xs, yb, -R * 0.6 + (xs - R) * dz - 0.2);
    }
    // Motores bajo el ala, adelantados respecto al borde de ataque, con su pilón.
    for (const xm of o.motores) {
      const yBA = yRaiz - xm * tg;
      const zAla = -R * 0.6 + (xm - R) * dz;
      const yFrente = yBA + o.lMotor * 0.62;
      const zM = zAla - o.rMotor * 1.15;
      poner(g, gGondola(o.rMotor, o.lMotor), blanco, lado * xm, yFrente - o.lMotor, zM);
      // Fan oscuro con cono cromado.
      cilY(g, lacado('#202428', 0.5, 0.6), o.rMotor * 0.84, 0.1, lado * xm, yFrente - o.lMotor * 0.07, zM, 24);
      poner(g, memo(`fan${o.rMotor}`, () => ao(new THREE.CircleGeometry(o.rMotor * 0.84, 32).rotateX(-Math.PI / 2), 1)),
        mat('fan', () => new THREE.MeshStandardMaterial({map: texFan(), roughness: 0.35, metalness: 0.6, vertexColors: true})),
        lado * xm, yFrente - o.lMotor * 0.015, zM);
      poner(g, memo(`cono${o.rMotor}`, () => new THREE.ConeGeometry(o.rMotor * 0.26, o.rMotor * 0.5, 16)), metal('#C9CED2', 0.2),
        lado * xm, yFrente - o.lMotor * 0.05 + o.rMotor * 0.24, zM);
      poner(g, gPerfil(`pilon-${o.clave}`, [[0, 0], [o.lMotor * 0.95, 0], [o.lMotor * 0.55, o.rMotor * 1.3], [-o.lMotor * 0.2, o.rMotor * 1.25]],
        0.5, 0.05), blanco, lado * xm, yFrente - o.lMotor * 0.98, zM + o.rMotor * 0.7);
    }
  }
  // Deriva y estabilizadores.
  const yCola = s(L * 0.8);
  const hDeriva = R * 3.0;
  // La cara de la extrusión lleva UV = coordenadas del perfil (m): se ajusta la textura a la caja de la deriva.
  const cola = mat(`cola${o.clave}`, () => {
    const t = texCola().clone();
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(1 / (L * 0.205), 1 / hDeriva);
    t.offset.set(1, 0);
    return new THREE.MeshPhysicalMaterial({map: t, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.08, vertexColors: true});
  });
  poner(g, gPerfil(`deriva-${o.clave}`, [[0, 0], [-L * 0.17, R * 0.1], [-L * 0.205, hDeriva], [-L * 0.155, hDeriva]], 0.7, 0.12),
    cola, 0, yCola, R * 0.75);
  esfera(g, luz('#FFFFFF', 3), 0.2, 0, s(L) - 0.1, R * 0.52);
  esfera(g, luz('#FF3B30', 4), 0.18, 0, s(L * 0.45), R + 0.12);
  esfera(g, luz('#FF3B30', 4), 0.18, 0, s(L * 0.45), -R * 1.18);
  const semiCola = o.envergadura * 0.17;
  const estab = gAla(`estab-${o.clave}`, [
    [0, yCola - L * 0.04, L * 0.1, R * 0.45, 0.6],
    [semiCola, yCola - L * 0.04 - semiCola * Math.tan(0.66), L * 0.032, R * 0.45 + semiCola * 0.12, 0.2],
  ]);
  for (const lado of [-1, 1]) poner(g, estab, gris).scale.x = lado;
  if (!o.tierra) return normalizar(g, L, {vuela: true});
  // Aparcado: tren fuera (patas cromadas, ruedas con llanta, compuertas abiertas) y todo subido hasta el suelo.
  const alto = R + 2.9; // del eje del fuselaje al suelo
  const pata = metal('#C8CDD2', 0.25);
  const compuertaAbierta = lacado(LIBREA, 0.5, 0.2);
  const rN = 0.6;
  barra(g, pata, [0, s(6.2), -R * 0.9], [0, s(6.2), -alto + rN], 0.13, 10);
  for (const x of [-0.32, 0.32]) rueda(g, rN, 0.32, x, s(6.2), -alto + rN, metal('#B8BDC2', 0.3));
  for (const x of [-0.5, 0.5]) caja(g, compuertaAbierta, 0.05, 2.2, 0.8, x, s(6.6), -R * 0.95 - 0.8);
  const rM = 0.66;
  const yM = s(o.raizAla + o.cuerdaRaiz * 0.72);
  const patas = o.joroba ? [-5.4, -1.9, 1.9, 5.4] : [-5.6, 5.6];
  for (const xm of patas) {
    const zTop = Math.abs(xm) > 3 ? -R * 0.62 : -R * 0.95;
    barra(g, pata, [xm, yM, zTop], [xm, yM, -alto + rM + 0.2], 0.2, 10);
    barra(g, pata, [xm, yM + 1.2, zTop], [xm, yM, -alto + rM + 1.0], 0.08, 6); // tornapuntas
    caja(g, lacado('#6B7178', 0.4, 0.6), 0.3, 4.0, 0.3, xm, yM, -alto + rM - 0.15); // balancín del bogie
    const ejes = o.joroba ? 2 : 3;
    for (let k = 0; k < ejes; k++) {
      const yy = yM + (k - (ejes - 1) / 2) * 1.5;
      for (const dx of [-0.48, 0.48]) rueda(g, rM, 0.42, xm + dx, yy, -alto + rM, metal('#B8BDC2', 0.3));
    }
    caja(g, compuertaAbierta, 0.06, 2.6, 1.4, xm + Math.sign(xm) * 0.6, yM, zTop - 1.5);
  }
  g.position.z = alto;
  const raiz = new THREE.Group();
  raiz.add(g);
  return normalizar(raiz, L);
};

/**
 * Avión de pasajeros de fuselaje ancho, birreactor (clase 777-300ER / A350-1000, genérico): 73,9 m de largo, 64,8 m de
 * envergadura, fuselaje de 6,2 m, flecha 31,6°; dos turbofán de góndola de ~4,1 m. Winglets curvos de tipo A350.
 */
const avionPasajeros = () => avion({clave: 'pax', largo: 73.9, envergadura: 64.8, radio: 3.1, motores: [9.8], rMotor: 2.05, lMotor: 7.3,
  raizAla: 25.5, cuerdaRaiz: 13.5, cuerdaPunta: 2.6, flecha: 31.6, diedro: 6, ventanillas: true, aleta: true});

/**
 * Avión de carga (clase 747-8F, genérico): 76,3 m de largo, 68,4 m de envergadura, cuatro motores, cubierta superior
 * corta (joroba) y puerta de morro abatible (se marca la costura). Sin ventanillas en la cabina principal.
 */
/** El mismo birreactor aparcado: tren de aterrizaje fuera (bogies de seis ruedas) y origen en el suelo. */
const avionPasajerosTierra = () => avion({clave: 'pax', largo: 73.9, envergadura: 64.8, radio: 3.1, motores: [9.8], rMotor: 2.05, lMotor: 7.3,
  raizAla: 25.5, cuerdaRaiz: 13.5, cuerdaPunta: 2.6, flecha: 31.6, diedro: 6, ventanillas: true, aleta: true, tierra: true});

const avionCarga = () => avion({clave: 'carga', largo: 76.3, envergadura: 68.4, radio: 3.25, motores: [11.9, 21.1], rMotor: 1.6,
  lMotor: 5.6, raizAla: 27.5, cuerdaRaiz: 15.0, cuerdaPunta: 3.0, flecha: 37.5, diedro: 7, joroba: true, ventanillas: false, aleta: false});

// ══ PUERTO ═══════════════════════════════════════════════════════════════════════════════

const ROJO_GRUA = '#B8352B';

/** Planta rectangular con las esquinas achaflanadas (pilares cajón, casetas), extruida hacia arriba; uv en metros. */
const gPilar = (w: number, l: number, h: number, ch: number) => memo(`pilar${w}|${l}|${h}|${ch}`, () => {
  const [a, b] = [w / 2, l / 2];
  const s = new THREE.Shape([[-a + ch, -b], [a - ch, -b], [a, -b + ch], [a, b - ch], [a - ch, b], [-a + ch, b], [-a, b - ch], [-a, -b + ch]]
    .map(([x, y]) => new THREE.Vector2(x, y)));
  return uvMetros(toCreasedNormals(new THREE.ExtrudeGeometry(s, {depth: h, bevelEnabled: false}), 0.5));
});

/** Caseta de chapa grecada: planta de esquinas redondeadas extruida (uv en metros: nervios verticales cada 0,3 m). */
const gCaseta = (w: number, l: number, h: number, r: number) => memo(`caseta${w}|${l}|${h}|${r}`, () => {
  const s = new THREE.Shape();
  const [a, b] = [w / 2, l / 2];
  s.moveTo(-a + r, -b);
  s.lineTo(a - r, -b);
  s.quadraticCurveTo(a, -b, a, -b + r);
  s.lineTo(a, b - r);
  s.quadraticCurveTo(a, b, a - r, b);
  s.lineTo(-a + r, b);
  s.quadraticCurveTo(-a, b, -a, b - r);
  s.lineTo(-a, -b + r);
  s.quadraticCurveTo(-a, -b, -a + r, -b);
  const geo = new THREE.ExtrudeGeometry(s, {depth: h, bevelEnabled: false, curveSegments: 4});
  // uv: u = recorrido horizontal (x o y según la cara), v = altura; el techo, liso.
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getZ(i)) > 0.5) uv.setXY(i, 0.02, 0.02);
    else uv.setXY(i, Math.abs(n.getX(i)) > Math.abs(n.getY(i)) ? p.getY(i) : p.getX(i), p.getZ(i));
  }
  return toCreasedNormals(geo, 0.5);
});

/** Chapa grecada (nervios verticales cada 0,3 m; tesela de 1,2 × 3 m) con regueros: casetas, salas de máquinas. */
const texGrecada = () => enMetros(lienzo('grecada', 128, 256, (c, w, h) => {
  const r = azar(311);
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) {
    const x0 = (i / 4) * w;
    const g = c.createLinearGradient(x0, 0, x0 + w / 4, 0);
    g.addColorStop(0, '#B9B9B9');
    g.addColorStop(0.3, '#FFFFFF');
    g.addColorStop(0.62, '#E2E2E2');
    g.addColorStop(1, '#A2A2A2');
    c.fillStyle = g;
    c.fillRect(x0, 0, w / 4 + 1, h);
  }
  for (let i = 0; i < 6; i++) {
    const x = r() * w;
    const g = c.createLinearGradient(0, 0, 0, h * (0.3 + r() * 0.5));
    g.addColorStop(0, `rgba(90,70,50,${0.08 + r() * 0.1})`);
    g.addColorStop(1, 'rgba(90,70,50,0)');
    c.fillStyle = g;
    c.fillRect(x, 0, 2 + r() * 4, h);
  }
}), 1.2, 3);

/** Piso de rejilla (tramex) de pasarelas y plataformas, en una tesela de 1 m. */
const texTramex = () => enMetros(lienzo('tramex', 64, 64, (c, w, h) => {
  c.fillStyle = '#2A2D30';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#9DA3A8';
  for (let x = 0; x < w; x += 6) c.fillRect(x, 0, 2, h);
  for (let y = 0; y < h; y += 16) c.fillRect(0, y, w, 1);
}), 1);

/** Escalera de tramos en zigzag con descansillos, pegada a un pilar (de z0 a z1, en el plano x = x0, a lo largo de y). */
const escaleraZigzag = (g: THREE.Object3D, m: THREE.Material, x: number, y: number, z0: number, z1: number, tramo = 4.2) => {
  let z = z0;
  let s = 1;
  while (z < z1 - 0.5) {
    const zz = Math.min(z1, z + tramo);
    barra(g, m, [x, y - s * 1.6, z], [x, y + s * 1.6, zz], 0.07, 4);
    barra(g, m, [x + 0.45, y - s * 1.6, z + 1], [x + 0.45, y + s * 1.6, zz + 1], 0.03, 4);
    caja(g, m, 0.9, 0.9, 0.08, x, y + s * 2.0, zz);
    z = zz;
    s = -s;
  }
};

/**
 * Grúa pórtico de muelle (STS, ship-to-shore, clase post-Panamax): ancho de vía 30,5 m, pórtico de 27 m entre patas,
 * pluma a 47 m sobre el carril con 65 m de alcance al agua y 25 m de retroalcance; vértice del bastidor en A a ~80 m.
 * Agua hacia +y. Medidas típicas de fabricante (±10 %). Origen en el carril del lado del agua.
 * Patas y vigas cajón con chaflán y pintura con desgaste; pluma de dos vigas que se afinan en la punta con su bisagra
 * (se abate), carriles del carro, pasarelas de tramex con barandilla; sala de máquinas de chapa grecada; cabina del
 * gruista acristalada con el frente inclinado; bojes de traslación con sus ruedas y el tambor del cable en tierra;
 * escalera en zigzag por una pata; spreader con aletas guía en las esquinas.
 */
const construirGrua = () => {
  const g = new THREE.Group();
  const rojo = pinturaGastada(ROJO_GRUA, 0.5);
  const blanco = pinturaGastada('#ECEDEA', 0.5);
  const gris = pinturaGastada('#3A3E42', 0.55);
  const amarillo = pinturaGastada('#E8B323', 0.5);
  const baranda = lacado('#E9E9E4', 0.5, 0.2);
  const yA = 0; // carril del lado del agua
  const yT = -30.5; // carril de tierra
  const xP = 13.5;
  const zP = 47; // pluma
  // Bojes de traslación: viga balancín sobre dos bojes de dos ruedas, topes, y la pata cajón encima.
  for (const x of [-xP, xP]) {
    for (const y of [yA, yT]) {
      poner(g, gPerfil('balancin-sts', [[-3.6, 0.9], [3.6, 0.9], [3.6, 1.7], [2.2, 2.1], [-2.2, 2.1], [-3.6, 1.7]], 1.2, 0.06), gris, x, y, 0)
        .rotation.z = Math.PI / 2;
      for (const d of [-2.7, -1.0, 1.0, 2.7]) {
        cajaR(g, gris, 1.4, 1.2, 0.8, 0.12, x + d, y, 0.35);
        cilY(g, metal('#5B6066', 0.45), 0.45, 0.3, x + d, y, 0.45, 18);
      }
      for (const d of [-3.75, 3.75]) cilX(g, lacado('#1F2124', 0.8), 0.25, 0.4, x + d, y, 1.3, 12); // topes
      poner(g, gPilar(1.9, 1.9, zP - 2.1, 0.32), rojo, x, y, 2.1);
    }
    // Viga de pórtico a lo largo de y (cajón achaflanado) y cruces de san Andrés en el costado.
    poner(g, gSeccion('sts-portico-y', [[-0.7, 0], [0.7, 0], [0.7, 2.0], [0.5, 2.3], [-0.5, 2.3], [-0.7, 2.0]], yT, yA, 0.1, 2.5), rojo, x, 0, 14);
    barra(g, rojo, [x, yA, 16.3], [x, yT, zP - 1], 0.45, 10);
    barra(g, rojo, [x, yT, 16.3], [x, yA, zP - 1], 0.45, 10);
  }
  for (const y of [yA, yT]) poner(g, gPerfil('sts-portico-x', [[-0.8, 0], [0.8, 0], [0.8, 2.0], [0.55, 2.3], [-0.55, 2.3], [-0.8, 2.0]],
    27, 0.1), rojo, 0, y, 14);
  // Tambor del cable de alimentación en el lado de tierra.
  cilX(g, gris, 2.0, 1.4, xP + 1.7, yT, 5.2, 28);
  cilX(g, lacado('#1B1C1E', 0.8), 1.7, 1.45, xP + 1.7, yT, 5.2, 28);
  caja(g, gris, 0.8, 1.2, 4.2, xP + 1.3, yT, 2.1);
  // Escalera en zigzag por la pata de tierra (a la sala de máquinas) con su descansillo.
  escaleraZigzag(g, lacado('#E9E9E4', 0.5, 0.2), -xP - 1.4, yT, 2.1, zP);
  // Viga transversal superior (bajo la pluma) y vigas de la pluma: dos cajones que se afinan en la punta y en la cola.
  for (const x of [-xP, xP]) poner(g, gSeccion('sts-viga-sup', [[-0.8, 0], [0.8, 0], [0.8, 3.0], [0.6, 3.2], [-0.6, 3.2], [-0.8, 3.0]],
    yT - 2, yA + 2, 0.1, 3.4), rojo, x, 0, zP + 1.6);
  for (const y of [yA, yT]) poner(g, gPerfil('sts-traviesa-sup', [[-0.9, 0], [0.9, 0], [0.9, 2.2], [-0.9, 2.2]], 27, 0.1), rojo, 0, y, zP + 0.4);
  const yCola = yT - 25;
  for (const x of [-3.2, 3.2]) {
    // Tramo de tierra (fijo) y tramo del agua (abatible, con la bisagra en el carril del agua).
    poner(g, gPerfil('sts-pluma-tierra', [[yCola, 0.8], [yCola + 4, 0], [yA + 1.2, 0], [yA + 1.2, 3.6], [yCola, 3.6]], 1.5, 0.08), rojo, x, 0, zP);
    poner(g, gPerfil('sts-pluma-agua', [[yA + 1.4, 0], [56, 0], [65, 1.1], [65, 2.9], [58, 3.6], [yA + 1.4, 3.6]], 1.5, 0.08), rojo, x, 0, zP);
    cilX(g, metal('#8E949A', 0.35), 0.55, 1.8, x, yA + 1.3, zP + 1.6, 16); // bisagra de la pluma
    // Carril del carro en el ala inferior, por dentro.
    caja(g, metal('#A9AEB3', 0.35), 0.12, 65 - yCola - 6, 0.16, x - Math.sign(x) * 0.85, (65 + yCola) / 2 - 1, zP + 0.05);
  }
  // Riostras inferiores en celosía (tubos) entre las dos vigas.
  for (let y = yCola + 2; y < 62; y += 9) {
    barra(g, rojo, [-2.5, y, zP + 0.3], [2.5, y, zP + 0.3], 0.22, 8);
    barra(g, rojo, [-2.5, y, zP + 0.3], [2.5, y + 9, zP + 0.3], 0.16, 8);
  }
  // Pasarelas laterales de tramex con barandilla (pasamanos, listón y candeleros).
  const tramex = mat('tramex', () => new THREE.MeshStandardMaterial({map: texTramex(), roughness: 0.6, metalness: 0.5, vertexColors: true}));
  for (const s of [-1, 1]) {
    poner(g, uvMetros(gCaja(1.2, 112, 0.12)), tramex, s * 4.6, 5, zP + 3.5);
    for (const zz of [1.1, 0.55]) barra(g, baranda, [s * 5.2, -51, zP + 3.6 + zz], [s * 5.2, 61, zP + 3.6 + zz], zz > 1 ? 0.05 : 0.03, 4);
    for (let y = -51; y <= 61; y += 2.5) barra(g, baranda, [s * 5.2, y, zP + 3.6], [s * 5.2, y, zP + 4.7], 0.035, 4);
    for (let y = -51; y <= 61; y += 6) barra(g, gris, [s * 4.0, y, zP + 3.5], [s * 4.6, y, zP + 3.5], 0.08, 4);
  }
  // Bastidor en A y tirantes delanteros y traseros (tubos), cabeza del bastidor con poleas.
  const apice: V3 = [0, -9, 80];
  for (const x of [-xP, xP]) {
    barra(g, rojo, [x, yA, zP + 4.8], [x * 0.25, apice[1], apice[2]], 0.75, 12);
    barra(g, rojo, [x, yT, zP + 4.8], [x * 0.25, apice[1], apice[2]], 0.75, 12);
  }
  // Travesaños del bastidor en A (al 40 % de las patas, delante y detrás).
  for (const ya of [yA, yT]) {
    const p = (x: number): V3 => [x + 0.4 * (x * 0.25 - x), ya + 0.4 * (apice[1] - ya), zP + 4.8 + 0.4 * (apice[2] - zP - 4.8)];
    barra(g, rojo, p(-xP), p(xP), 0.45, 10);
  }
  poner(g, gPerfil('sts-cabeza', [[-1.6, 0], [1.6, 0], [1.2, 2.6], [-1.2, 2.6]], 8, 0.12), rojo, 0, apice[1], apice[2] - 1.6);
  for (const x of [-3.2, 3.2]) {
    for (const y of [22, 44, 64]) barra(g, rojo, [x * 0.9, apice[1], apice[2]], [x, y, zP + 3.6], 0.3, 8);
    barra(g, rojo, [x * 0.9, apice[1], apice[2]], [x, yCola + 3, zP + 3.6], 0.4, 8);
  }
  // Sala de máquinas en el retroalcance: chapa grecada, techo con aleros, rejillas, puertas y climatizadores.
  const grecada = mat('grecada-blanca', () => new THREE.MeshStandardMaterial({color: '#ECEDEA', map: texGrecada(), roughness: 0.55, metalness: 0.2,
    vertexColors: true}));
  poner(g, gCaseta(13, 13, 7.5, 0.6), grecada, 0, yT - 14, zP + 3.6);
  poner(g, gCajaR(13.6, 13.6, 0.45, 0.15), blanco, 0, yT - 14, zP + 11.1);
  for (const s of [-1, 1]) {
    caja(g, rejilla(), 0.05, 6, 1.6, s * 6.52, yT - 14, zP + 7.6);
    caja(g, lacado('#5A5F64', 0.5, 0.3), 0.05, 1.1, 2.2, s * 6.52, yT - 9.5, zP + 3.7);
  }
  for (const dx of [-3.5, 0, 3.5]) cajaR(g, lacado('#C9CCCE', 0.5, 0.2), 2.2, 1.6, 0.9, 0.12, dx, yT - 18.5, zP + 11.55);
  // Carro: bastidor con cuatro ruedas sobre los carriles y las poleas del cable.
  const yC = 26;
  cajaR(g, blanco, 8, 6, 1.8, 0.15, 0, yC, zP + 0.4);
  for (const sx of [-1, 1]) for (const dy of [-2.2, 2.2]) cilX(g, metal('#5B6066', 0.45), 0.45, 0.3, sx * 2.35, yC + dy, zP + 0.3, 16);
  // Cabina del gruista colgada bajo el carro: perfil con el frente inclinado hacia el buque, cristal en frente, costados
  // y suelo, con montantes.
  caja(g, gris, 0.5, 0.5, 1.6, 2.6, yC + 0.6, zP - 1.2);
  const xc = 2.6;
  const zc = zP - 4.1;
  poner(g, gPerfil('sts-cabina', [[-1.8, 0.3], [-1.5, 0], [0.8, 0], [1.9, 1.2], [1.9, 2.4], [1.6, 2.9], [-1.8, 2.9]], 3.0, 0.1), blanco,
    xc, yC + 0.6, zc);
  const vid = cristal();
  poligono(g, vid, [[xc - 1.38, yC + 0.6 + 0.98, zc + 0.02], [xc + 1.38, yC + 0.6 + 0.98, zc + 0.02], [xc + 1.38, yC + 0.6 + 2.0, zc + 1.16],
    [xc - 1.38, yC + 0.6 + 2.0, zc + 1.16]]);
  poligono(g, vid, [[xc - 1.38, yC + 0.6 + 2.0, zc + 1.25], [xc + 1.38, yC + 0.6 + 2.0, zc + 1.25], [xc + 1.38, yC + 0.6 + 2.0, zc + 2.35],
    [xc - 1.38, yC + 0.6 + 2.0, zc + 2.35]]);
  for (const sx of [-1, 1]) {
    poligono(g, vid, [[xc + sx * 1.6, yC + 0.6 - 1.2, zc + 0.9], [xc + sx * 1.6, yC + 0.6 + 1.5, zc + 0.9], [xc + sx * 1.6, yC + 0.6 + 1.5, zc + 2.4],
      [xc + sx * 1.6, yC + 0.6 - 1.2, zc + 2.4]]);
    barra(g, gris, [xc + sx * 0.45, yC + 0.6 + 0.9, zc + 0.05], [xc + sx * 0.45, yC + 0.6 + 1.98, zc + 2.4], 0.035, 4);
  }
  caja(g, luz('#FFF4D6', 2.5), 0.6, 0.1, 0.25, xc, yC + 2.6, zc + 2.6);
  // Poleas: en el carro, en la punta de la pluma y en el retroalcance.
  const polea = lacado('#3A3E42', 0.4, 0.6);
  for (const [px, py, pz] of [[-1.4, yC - 2.6, zP + 2.4], [1.4, yC - 2.6, zP + 2.4], [-1.4, yC + 2.6, zP + 2.4], [1.4, yC + 2.6, zP + 2.4],
    [-1.6, 63, zP + 4.4], [1.6, 63, zP + 4.4], [-1.6, yCola + 2, zP + 4.4], [1.6, yCola + 2, zP + 4.4]] as V3[]) {
    cilX(g, polea, 0.9, 0.35, px, py, pz, 18);
    cilX(g, metal('#AEB4BA', 0.3), 0.25, 0.45, px, py, pz, 10);
  }
  // Cables de elevación (cuatro), bloque de cabeza con sus poleas y spreader telescópico con aletas guía y cierres.
  const zS = 22.4;
  for (const dx of [-1.2, 1.2]) for (const dy of [-2, 2]) barra(g, metal('#555B61', 0.4), [dx, yC + dy, zP + 0.3], [dx * 0.9, yC + dy * 0.7, zS + 3.2], 0.05, 4);
  poner(g, gPerfil('sts-cabezal', [[-1.6, 0], [1.6, 0], [1.6, 0.7], [1.1, 1.1], [-1.1, 1.1], [-1.6, 0.7]], 2.4, 0.08), amarillo, 0, yC, zS + 2.1);
  for (const dx of [-0.8, 0.8]) cilX(g, polea, 0.5, 0.3, dx, yC, zS + 2.9, 14);
  poner(g, gSeccion('spreader-viga', rectRedondo(1.2, 0.7, 0.12), -6.1, 6.1, 0.05), amarillo, 0, yC, zS + 0.8);
  for (const dy of [-6.0, 6.0]) poner(g, gPerfil('spreader-testero', [[-0.25, 0], [0.25, 0], [0.25, 0.6], [-0.25, 0.8]], 2.44, 0.04), amarillo, 0, yC + dy, zS + 0.6);
  for (const sx of [-1, 1]) caja(g, amarillo, 0.22, 12.2, 0.4, sx * 1.1, yC, zS + 0.95);
  for (const sx of [-1, 1]) for (const dy of [-6.0, 6.0]) {
    caja(g, lacado('#2B2E31', 0.5, 0.5), 0.35, 0.35, 0.5, sx * 1.05, yC + dy, zS + 0.15);
    // Aleta guía (abatida hacia abajo) en la esquina.
    const a = caja(g, lacado('#E2A21B', 0.5, 0.2), 0.05, 0.6, 0.9, sx * 1.28, yC + dy + Math.sign(dy) * 0.1, zS - 0.5);
    a.rotation.y = -sx * 0.25;
  }
  // Contenedor colgando del spreader (la escena típica del muelle).
  contenedor(g, 12.19, 2.59, '#2F5D8A', 0, yC, zS - 2.6);
  // Focos bajo la pluma y luces de obstáculo en la punta de la pluma y el ápice.
  for (const y of [10, 30, 50]) for (const sx of [-1, 1]) caja(g, luz('#FFF4D6', 1.4), 0.5, 0.5, 0.3, sx * 3.2, y, zP - 0.3);
  esfera(g, luz('#FF3B30', 4), 0.6, 0, 65, zP + 4.2);
  esfera(g, luz('#FF3B30', 4), 0.6, 0, apice[1], apice[2] + 1.2);
  return g;
};
const gruaPortico = () => normalizar(construirGrua(), 121, {origen: 'carril del lado del agua en el origen; pluma hacia +y'});

/** Hormigón de muelle (tesela de 20 m): losas con juntas, manchas de aceite, rodadas de neumático y polvo. */
const texMuelle = () => enMetros(lienzo('muelle', 512, 512, (c, w, h) => {
  const r = azar(421);
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 2200; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '90,85,75'},${r() * 0.07})`;
    c.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 6);
  }
  // Juntas de losa cada 10 m.
  c.fillStyle = 'rgba(70,66,60,0.16)';
  for (let k = 0; k < 2; k++) {
    c.fillRect((k * w) / 4, 0, 2, h);
    c.fillRect(0, (k * h) / 4, w, 2);
  }
  // Manchas de aceite y rodadas.
  for (let i = 0; i < 7; i++) {
    const x = r() * w;
    const y = r() * h;
    const rr = 6 + r() * 26;
    const g = c.createRadialGradient(x, y, 0, x, y, rr);
    g.addColorStop(0, `rgba(40,38,36,${0.1 + r() * 0.15})`);
    g.addColorStop(1, 'rgba(40,38,36,0)');
    c.fillStyle = g;
    c.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  c.fillStyle = 'rgba(50,48,46,0.07)';
  for (let i = 0; i < 6; i++) {
    const y = r() * h;
    c.fillRect(0, y, w, 5);
    c.fillRect(0, y + 22, w, 5);
  }
}), 20);

/**
 * Atlas del contenedor ISO para las pilas (una geometría de 12 triángulos, instanciada): costados grecados con los
 * largueros y los postes de esquina (mitad de abajo), puertas con las cuatro barras de cierre (arriba a la izquierda)
 * y techo abollado (arriba a la derecha). Blanco: el color lo pone cada instancia.
 */
const texContenedorAtlas = () => lienzo('contenedor-atlas', 512, 512, (c, w, h) => {
  const r = azar(509);
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  // Costados (canvas y 256–512): 48 nervios trapezoidales, largueros arriba y abajo, postes de esquina.
  for (let i = 0; i < 48; i++) {
    const x0 = (i / 48) * w;
    const g = c.createLinearGradient(x0, 0, x0 + w / 48, 0);
    g.addColorStop(0, '#9C9C9C');
    g.addColorStop(0.25, '#FFFFFF');
    g.addColorStop(0.6, '#D8D8D8');
    g.addColorStop(1, '#8E8E8E');
    c.fillStyle = g;
    c.fillRect(x0, 256, w / 48 + 1, 256);
  }
  c.fillStyle = '#6A6A6A';
  c.fillRect(0, 256, w, 10);
  c.fillRect(0, 500, w, 12);
  c.fillRect(0, 256, 9, 256);
  c.fillRect(w - 9, 256, 9, 256);
  for (let i = 0; i < 10; i++) {
    const x = r() * w;
    const g = c.createLinearGradient(0, 266, 0, 266 + 60 + r() * 140);
    g.addColorStop(0, `rgba(110,70,40,${0.15 + r() * 0.2})`);
    g.addColorStop(1, 'rgba(110,70,40,0)');
    c.fillStyle = g;
    c.fillRect(x, 266, 2 + r() * 3, 200);
  }
  // Puertas (x 0–256, y 0–256): marco, junta central, cuatro barras de cierre con sus levas, bisagras.
  c.fillStyle = '#7A7A7A';
  c.fillRect(0, 0, 256, 256);
  c.fillStyle = '#E4E4E4';
  c.fillRect(10, 12, 236, 232);
  c.fillStyle = '#5A5A5A';
  c.fillRect(126, 12, 4, 232);
  for (const x of [40, 96, 160, 216]) {
    c.fillStyle = '#4A4A4A';
    c.fillRect(x - 3, 14, 6, 228);
    c.fillStyle = '#FFFFFF';
    c.fillRect(x - 1, 14, 1, 228);
    c.fillStyle = '#3A3A3A';
    c.fillRect(x - 7, 110, 14, 20);
  }
  for (const y of [30, 90, 160, 220]) {
    c.fillStyle = '#5A5A5A';
    c.fillRect(10, y, 8, 12);
    c.fillRect(238, y, 8, 12);
  }
  // Techo (x 256–512, y 0–256): chapa con abolladuras suaves y óxido en las esquinas.
  c.fillStyle = '#D9D9D9';
  c.fillRect(256, 0, 256, 256);
  for (let i = 0; i < 12; i++) {
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.fillRect(256 + (i * 256) / 12, 0, 6, 256);
  }
  for (let i = 0; i < 30; i++) {
    c.fillStyle = `rgba(120,80,50,${r() * 0.18})`;
    c.beginPath();
    c.arc(256 + r() * 256, r() * 256, 2 + r() * 10, 0, Math.PI * 2);
    c.fill();
  }
});

/** Contenedor de 40' para las pilas: caja con las uv en el atlas (largo a lo largo de x). */
const gContenedorPila = () => memo('contenedor-pila', () => {
  const geo = new THREE.BoxGeometry(12.0, 2.38, 2.5).translate(0, 0, 1.25);
  const uv = geo.attributes.uv;
  // Caras: +x, −x (puertas y frente), +y, −y (costados), +z, −z (techo y suelo).
  const regiones: [number, number, number, number][] = [[0, 0.5, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0, 0, 1, 0.5], [0, 0, 1, 0.5],
    [0.5, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]];
  for (let f = 0; f < 6; f++) {
    const [u0, v0, du, dv] = regiones[f];
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, u0 + uv.getX(i) * du, v0 + uv.getY(i) * dv);
    }
  }
  return ao(geo, 0.72);
});

/**
 * Grúa pórtico de patio sobre neumáticos (RTG, 6 filas + carril de camión, 1 sobre 5): ≈ 23,5 m de luz entre ejes de
 * patas, 18 m de alto bajo el carro, batalla de 7,2 m; dos neumáticos por esquina. Marco local: traslación a lo largo
 * de y, luz a lo largo de x (se gira al colocarla). Medidas típicas de la clase (±10 %).
 */
const rtg = (g: THREE.Group, x: number, y: number, z: number) => {
  const r = new THREE.Group();
  r.position.set(x, y, z);
  r.rotation.z = Math.PI / 2;
  g.add(r);
  const blanco = pinturaGastada('#E9E9E4', 0.5);
  const amarillo = pinturaGastada('#E8B323', 0.5);
  const gris = pinturaGastada('#3A3E42', 0.55);
  const X = 11.75;
  for (const s of [-1, 1]) {
    // Viga carrilera con los bojes, cuatro neumáticos y la pata en A de cada lado.
    poner(r, gSeccion('rtg-carrilera', rectRedondo(1.0, 1.3, 0.12), -4.6, 4.6, 0.06, 1.4), blanco, s * X, 0, 1.0);
    for (const d of [-3.6, 3.6]) {
      cajaR(r, gris, 1.6, 1.4, 0.7, 0.1, s * X, d, 0.55);
      for (const dx of [-0.36, 0.36]) rueda(r, 0.78, 0.58, s * X + dx, d, 0.78);
    }
    for (const d of [-3.2, 3.2]) poner(r, gPilar(1.0, 1.0, 15.0, 0.18), blanco, s * X, d, 2.3);
    barra(r, blanco, [s * X, -3.2, 3.0], [s * X, 3.2, 13.5], 0.22, 8);
    barra(r, blanco, [s * X, 3.2, 3.0], [s * X, -3.2, 13.5], 0.22, 8);
    // Testero superior a lo largo de y.
    poner(r, gSeccion('rtg-testero', rectRedondo(1.1, 1.3, 0.12), -3.8, 3.8, 0.06, 1.4), blanco, s * X, 0, 17.3);
  }
  // Vigas principales sobre las pilas (a lo largo de x) con el carril del carro y la pasarela.
  for (const d of [-3.2, 3.2]) {
    poner(r, gPerfil('rtg-viga', [[-0.5, 0], [0.5, 0], [0.5, 1.5], [0.35, 1.65], [-0.35, 1.65], [-0.5, 1.5]], 2 * X + 1.0, 0.06), blanco, 0, d, 17.3);
    caja(r, metal('#A9AEB3', 0.35), 2 * X - 1, 0.1, 0.12, 0, d - Math.sign(d) * 0.25, 18.95);
  }
  // Grupo electrógeno (caseta grecada) y depósito sobre la viga carrilera del lado de tierra.
  const grecada = mat('grecada-gris', () => new THREE.MeshStandardMaterial({color: '#A9B0B5', map: texGrecada(), roughness: 0.55, metalness: 0.2,
    vertexColors: true}));
  poner(r, gCaseta(2.0, 4.6, 2.3, 0.25), grecada, -X - 1.6, 0, 1.4);
  cajaR(r, gris, 2.2, 4.8, 0.2, 0.06, -X - 1.6, 0, 3.7);
  cilZ(r, lacado('#2A2D30', 0.6, 0.3), 0.12, 0.12, 1.2, -X - 1.1, 1.6, 3.9, 8);
  cilY(r, lacado('#4C5156', 0.5, 0.3), 0.5, 2.4, -X - 1.7, -3.4, 2.0, 14);
  // Escalera de gato con aros por una pata, hasta la pasarela.
  for (const dy of [-0.3, 0.3]) barra(r, blanco, [-X - 0.7, 3.2 + dy, 2.3], [-X - 0.7, 3.2 + dy, 17.3], 0.03, 4);
  for (let zz = 6; zz < 17; zz += 1.2) poner(r, memo('aro-gato', () => ao(new THREE.TorusGeometry(0.4, 0.025, 4, 12, Math.PI).rotateY(Math.PI / 2)
    .rotateX(Math.PI / 2), 1)), blanco, -X - 1.05, 3.2, zz);
  // Carro con la cabina colgada a un lado, cables y spreader sobre la tercera fila.
  const xt = 2.5;
  cajaR(r, amarillo, 3.6, 7.4, 1.5, 0.15, xt, 0, 19.0);
  for (const d of [-2.6, 2.6]) for (const sx of [-1, 1]) cilX(r, metal('#5B6066', 0.45), 0.35, 0.25, xt + sx * 1.4, d * 1.23, 19.05, 14);
  cilX(r, gris, 0.55, 2.6, xt, 0, 20.1, 16); // tambor de elevación
  poner(r, gPerfil('rtg-cabina', [[-1.1, 0.25], [-0.9, 0], [0.5, 0], [1.1, 0.8], [1.1, 2.2], [-1.1, 2.2]], 1.9, 0.07), blanco, xt, 3.5, 15.6)
    .rotation.z = Math.PI / 2;
  caja(r, cristal(), 0.05, 1.6, 1.0, xt + 1.18, 3.5, 16.7);
  caja(r, cristal(), 1.6, 0.05, 1.0, xt, 3.5 + 1.0, 16.7);
  const zs = 11.2;
  for (const dx of [-1.0, 1.0]) for (const dy of [-2.4, 2.4]) barra(r, metal('#555B61', 0.4), [xt + dx, dy, 19.0], [xt + dx * 0.8, dy * 0.8, zs + 0.9], 0.04, 4);
  poner(r, gSeccion('rtg-spreader', rectRedondo(1.0, 0.6, 0.1), -6.0, 6.0, 0.04), amarillo, xt, 0, zs + 0.2).rotation.z = 0;
  for (const dy of [-6.0, 6.0]) caja(r, amarillo, 2.4, 0.4, 0.6, xt, dy, zs);
};

/**
 * Tractora de terminal (cabina de un solo asiento desplazada a la izquierda, quinta rueda elevable) con su chasis
 * portacontenedores de 40' y el contenedor. Morro hacia +y; (x, y) es el centro de la tractora.
 */
const tractoraTerminal = (g: THREE.Group, x: number, y: number, z: number, color: string, colorCont: string) => {
  const t = new THREE.Group();
  t.position.set(x, y, z);
  g.add(t);
  const pint = pinturaGastada(color, 0.45);
  const negro = pinturaGastada('#26282B', 0.6);
  caja(t, negro, 1.0, 5.6, 0.35, 0, -0.4, 0.75);
  poner(t, gPerfil('tt-cabina', [[-0.9, 0], [1.0, 0], [1.1, 0.9], [0.95, 2.15], [-0.9, 2.25]], 1.45, 0.06), pint, -0.55, 1.6, 1.05);
  caja(t, cristal(), 1.2, 0.05, 0.9, -0.55, 1.6 + 1.08, 2.15);
  for (const s of [-1, 1]) caja(t, cristal(), 0.05, 1.3, 0.85, -0.55 + s * 0.76, 1.65, 2.15);
  poner(t, gPerfil('tt-capo', [[-1.0, 0], [1.2, 0], [1.25, 0.9], [-1.0, 1.0]], 1.0, 0.05), pint, 0.75, 1.7, 1.05);
  cilZ(t, luz('#FFA81E', 2.5), 0.1, 0.1, 0.14, -0.55, 1.4, 3.35, 10);
  cilZ(t, lacado('#2A2D30', 0.6, 0.3), 0.07, 0.07, 1.6, 0.2, 0.7, 2.0, 8);
  cilZ(t, negro, 0.55, 0.55, 0.14, 0, -1.6, 1.2, 18); // quinta rueda
  for (const [d, rr] of [[2.0, 0.55], [-1.6, 0.55]] as [number, number][]) for (const s of [-1, 1]) rueda(t, rr, 0.4, s * 1.05, d, rr);
  // Chasis portacontenedores: largueros, cuello de cisne, testeros con los cierres y eje doble atrás.
  for (const s of [-1, 1]) caja(t, negro, 0.2, 12.4, 0.35, s * 0.5, -8.0, 1.05);
  for (const d of [-13.8, -2.0]) caja(t, negro, 2.44, 0.3, 0.3, 0, d, 1.1);
  for (const d of [-12.6, -11.3]) for (const s of [-1, 1]) rueda(t, 0.5, 0.36, s * 1.0, d, 0.5);
  contenedor(t, 12.19, 2.59, colorCont, 0, -7.9, 1.4);
};

/** Bolardo de cabeza de seta (torno), negro. */
const gBolardo = () => memo('bolardo', () => ao(new THREE.LatheGeometry([[0, 0], [0.42, 0], [0.42, 0.08], [0.3, 0.12], [0.26, 0.55], [0.38, 0.62],
  [0.42, 0.72], [0.3, 0.8], [0, 0.8]].map(([a, b]) => new THREE.Vector2(a, b)), 16).rotateX(Math.PI / 2), 0.7));

/**
 * Terminal de contenedores (tramo corto): muelle de 300 m × 140 m a +4 m sobre el agua, tres grúas STS sobre la línea
 * de atraque (agua hacia +y), seis bloques de apilado (hasta 4 alturas), dos grúas pórtico de patio (RTG), tractoras
 * de terminal y torres de iluminación. Losas de hormigón con juntas y manchas, cantil con defensas de goma y bolardos.
 */
const terminal = () => {
  const g = new THREE.Group();
  const hormigon = mat('muelle', () => new THREE.MeshStandardMaterial({color: '#C3C0B8', map: texMuelle(), roughness: 0.92, vertexColors: true}));
  const zM = 4;
  poner(g, uvMetros(gCaja(300, 140, zM + 2)), hormigon, 0, -70 + 2, -2);
  // Cantil: viga de coronación, defensas de goma (cilindro y escudo) cada 14 m, bolardos y escalas.
  poner(g, gPerfil('cantil', [[-0.8, -2.2], [0.6, -2.2], [0.6, zM + 0.25], [-0.8, zM + 0.25]], 300, 0.05), pinturaGastada('#B5B1A8', 0.9), 0, 2.0, 0);
  const goma = lacado('#1E1F21', 0.85);
  for (let x = -140; x <= 140; x += 14) {
    cilY(g, goma, 0.75, 0.9, x, 3.0, 1.3, 16);
    cajaR(g, pinturaGastada('#2C2F33', 0.7), 3.0, 0.35, 2.6, 0.08, x, 3.6, 0.0);
    poner(g, gBolardo(), lacado('#232527', 0.5, 0.4), x + 7, 1.4, zM);
    if ((x + 140) % 56 === 0) for (let k = 0; k < 6; k++) caja(g, metal('#8E949A', 0.4), 0.6, 0.06, 0.05, x + 3.5, 2.7, 0.5 + k * 0.6);
  }
  // Carriles de las grúas y marcas viales.
  const linea = lacado('#F1EFE8', 0.7);
  for (const y of [-2, -32.5]) {
    caja(g, metal('#8E949A', 0.4), 300, 0.3, 0.14, 0, y, zM);
    caja(g, lacado('#5A5650', 0.9), 300, 1.2, 0.02, 0, y, zM);
  }
  for (const y of [-12, -18, -24, -40]) caja(g, linea, 300, 0.3, 0.03, 0, y, zM);
  for (let x = -145; x < 145; x += 6) caja(g, lacado('#E8C21E', 0.7), 3, 0.2, 0.03, x, -45, zM);
  // Bloques de apilado: contenedores instanciados (una llamada de dibujo) con color por instancia y algo de variación.
  const lugares: number[][] = [];
  const colores: THREE.Color[] = [];
  let n = 0;
  const rr = azar(77);
  for (const bx of [-95, 0, 95]) {
    for (const by of [-62, -108]) {
      for (let fila = 0; fila < 6; fila++) {
        for (let bahia = 0; bahia < 6; bahia++) {
          const alturas = 1 + ((n * 7 + fila * 3 + bahia * 5 + (bx > 0 ? 2 : 0)) % 4);
          for (let k = 0; k < alturas; k++) {
            lugares.push([bx - 37 + bahia * 12.8 + 6.4 + (rr() - 0.5) * 0.25, by - 8 + fila * 2.7, zM + k * 2.6]);
            colores.push(new THREE.Color(COLORES_CONTENEDOR[(n * 3 + k * 7 + fila) % COLORES_CONTENEDOR.length]).multiplyScalar(0.72 + rr() * 0.22));
          }
          n++;
        }
      }
    }
  }
  const pila = new THREE.InstancedMesh(gContenedorPila(), mat('contenedor-pila', () => new THREE.MeshStandardMaterial({map: texContenedorAtlas(),
    bumpMap: texContenedorAtlas(), bumpScale: 1.5, roughness: 0.68, metalness: 0.2, vertexColors: true})), lugares.length);
  const o = new THREE.Object3D();
  lugares.forEach(([x, y, z], i) => {
    o.position.set(x, y, z);
    o.updateMatrix();
    pila.setMatrixAt(i, o.matrix);
    pila.setColorAt(i, colores[i]);
  });
  g.add(pila);
  // Buque atracado bajo las grúas (cadenas de valor, 27-10): la terminal se lee como puerto aunque no haya barco en el
  // mapa. Casco oscuro con franja roja de flotación, superestructura blanca a popa y bahías de contenedores de colores.
  const yB = 21;
  caja(g, lacado('#2C3644', 0.55, 0.2), 240, 30, 13, -4, yB, -4);
  caja(g, lacado('#7A3A2E', 0.7, 0.1), 240.4, 30.4, 1.6, -4, yB, -0.6);
  caja(g, lacado('#4E5358', 0.9, 0.05), 236, 28, 0.3, -4, yB, 9);
  poner(g, memo('proa-atracado', () => ao(new THREE.CylinderGeometry(15, 15, 13, 20, 1, false, 0, Math.PI).rotateX(Math.PI / 2).translate(0, 0, 2.5), 0.8)),
    lacado('#2C3644', 0.55, 0.2), 116, yB, 0);
  caja(g, lacado('#E3E5E3', 0.5, 0.1), 14, 26, 20, -112, yB, 9);
  caja(g, cristal(), 14.2, 26.2, 1.4, -112, yB, 26);
  caja(g, lacado('#3E6F86', 0.5, 0.2), 5, 5, 8, -120, yB, 22);
  const abordo: number[][] = [];
  const colAbordo: THREE.Color[] = [];
  for (let bahia = 0; bahia < 16; bahia++) for (let fila = 0; fila < 10; fila++) {
    const alturas = 2 + Math.floor(rr() * 4);
    for (let k = 0; k < alturas; k++) {
      abordo.push([-96 + bahia * 13.2, yB - 12 + fila * 2.65, 9.3 + k * 2.6]);
      colAbordo.push(new THREE.Color(COLORES_CONTENEDOR[Math.floor(rr() * COLORES_CONTENEDOR.length)]).multiplyScalar(0.75 + rr() * 0.25));
    }
  }
  const carga = new THREE.InstancedMesh(gContenedorPila(), pila.material as THREE.Material, abordo.length);
  abordo.forEach(([x, y, z], i) => {
    o.position.set(x, y, z);
    o.updateMatrix();
    carga.setMatrixAt(i, o.matrix);
    carga.setColorAt(i, colAbordo[i]);
  });
  g.add(carga);
  // Grúas de patio (RTG) a horcajadas de dos bloques.
  rtg(g, -60, -62, zM);
  rtg(g, 40, -108, zM);
  // Torres de iluminación de 35 m con su corona de proyectores.
  for (const [x, y] of [[-140, -130], [-46, -130], [49, -130], [140, -130]] as [number, number][]) {
    cilZ(g, metal('#AEB4B9', 0.35), 0.55, 0.28, 35, x, y, zM, 12);
    poner(g, memo('corona-luz', () => ao(new THREE.TorusGeometry(1.6, 0.12, 6, 20), 1)), lacado('#5A5F64', 0.5, 0.4), x, y, zM + 35);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      caja(g, luz('#FFF4D6', 1.2), 0.6, 0.6, 0.35, x + Math.cos(a) * 1.6, y + Math.sin(a) * 1.6, zM + 34.7);
    }
  }
  // Tres grúas STS sobre los carriles (la pluma sobre el agua).
  for (const x of [-100, 0, 100]) {
    const c = construirGrua();
    c.position.set(x, -2, zM);
    g.add(c);
  }
  // Tractoras de terminal con chasis portacontenedores bajo las grúas.
  for (const [x, col, cc] of [[-96, '#D9A21E', '#2F5D8A'], [4, '#D9A21E', '#A4452F'], [92, '#D9A21E', '#3F7A5A']] as [number, string, string][]) {
    tractoraTerminal(g, x, -10.5, zM, col, cc);
  }
  return normalizar(g, 300, {origen: 'cantil del muelle en y = 0; agua hacia +y'});
};

// ══ BUQUES ════════════════════════════════════════════════════════════════════════════════

/**
 * Casco por secciones: eslora L, manga B, francobordo F; proa lanzada (la roda sube y se adelanta), popa de espejo.
 * Color por vértice: antiincrustante rojo bajo la flotación, costado, franja y cubierta.
 */
const cascoBuque = (clave: string, L: number, B: number, F: number, colores: {costado: string; cubierta: string; banda?: string;
  bandaZ?: number; alto?: string; altoZ?: number}) => {
  const est: Est[] = [];
  const pasos = 26;
  for (let i = 0; i <= pasos; i++) {
    const t = -1 + (2 * i) / pasos;
    let w = B;
    if (t > 0.45) w = B * Math.sqrt(Math.max(0, 1 - ((t - 0.45) / 0.55) ** 2.4));
    if (t < -0.78) w = B * (0.84 + 0.16 * Math.sqrt(Math.max(0, 1 - ((-0.78 - t) / 0.22) ** 2)));
    const arrufo = t > 0.6 ? ((t - 0.6) / 0.4) ** 2 * F * 0.22 : 0;
    const quilla = t > 0.88 ? -2 + ((t - 0.88) / 0.12) ** 1.5 * (F * 0.7) : t < -0.96 ? -2 + ((-0.96 - t) / 0.04) * 3 : -2;
    est.push({y: (t * L) / 2, w: Math.max(w, B * 0.03), zb: quilla, zt: F + arrufo, n: 9, nb: 4});
  }
  return gLoft(`casco-${clave}`, est, 36, 2, (_x, _y, z, nz) => {
    if (nz > 0.8 && z > F * 0.9) return colores.cubierta;
    if (z < 0.4) return '#7A2E26';
    if (colores.banda && z < (colores.bandaZ ?? 2.5)) return colores.banda;
    if (colores.alto && z > (colores.altoZ ?? F)) return colores.alto;
    return colores.costado;
  }, 0.7);
};

/** Bulbo de proa: elipsoide que asoma en la flotación bajo la roda. */
const bulbo = (g: THREE.Group, yProa: number, manga: number) =>
  poner(g, memo(`bulbo${manga}`, () => colorear(new THREE.SphereGeometry(1, 20, 12).scale(manga * 0.09, 9, 2.4), (_x, _y, z) =>
    (z < 0.2 ? '#7A2E26' : '#2B3A50'))), lisa('#FFFFFF'), 0, yProa - 5, -1.7);
const lisa = (color: string) => lacado(color, 0.45, 0.1);

/** Maquinillas de amarre y bitas (proa y popa). */
const amarre = (g: THREE.Group, y: number, z: number, manga: number) => {
  const verde = lacado('#4E6B5A', 0.7, 0.2);
  for (const sx of [-1, 1]) {
    cilX(g, lacado('#3C4248', 0.5, 0.5), 1.0, 2.4, sx * manga * 0.18, y, z + 1.2, 14);
    caja(g, verde, 1.2, 1.6, 1.0, sx * manga * 0.18 + sx * 1.8, y, z);
    for (const dy of [-3, 3]) for (const dx of [0, 0.9]) cilZ(g, lacado('#2B2E31', 0.5, 0.5), 0.35, 0.35, 1.0, sx * (manga * 0.42 - dx), y + dy, z, 10);
  }
};

/** Emblema genérico de chimenea: disco azul con anillo dorado, a ambos costados (semi: media anchura de la chimenea). */
const emblema = (g: THREE.Group, semi: number, y: number, z: number, r: number) => {
  for (const sx of [-1, 1]) {
    cilX(g, lacado('#24497A', 0.4), r, 0.12, sx * semi, y, z, 28);
    poner(g, memo(`aro-emb${r}`, () => ao(new THREE.TorusGeometry(r * 0.7, r * 0.1, 8, 32).rotateY(Math.PI / 2), 1)), lacado('#D4A84A', 0.35, 0.5),
      sx * (semi + 0.07), y, z);
  }
};

/**
 * Chimenea con la librea genérica, en tramos apilados de la misma planta (superelipse de largo × ancho): fuste blanco,
 * filete dorado, banda azul y corona negra; dos escapes asoman arriba. (x, y, z): centro de la base.
 */
const chimenea = (g: THREE.Group, clave: string, largo: number, ancho: number, alto: number, y: number, z: number) => {
  const planta: [number, number][] = [];
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * Math.PI * 2;
    const [c, sn] = [Math.cos(a), Math.sin(a)];
    planta.push([(ancho / 2) * Math.sign(c) * Math.abs(c) ** (2 / 3), (largo / 2) * Math.sign(sn) * Math.abs(sn) ** (2 / 3)]);
  }
  const tramos: [number, number, string][] = [[0, 0.62, '#F0F0EC'], [0.62, 0.66, '#D4A84A'], [0.66, 0.9, '#1C3D6E'], [0.9, 1, '#1C1F22']];
  for (const [a, b, color] of tramos) poner(g, gPlanta(`chim-${clave}-${a}`, planta, alto * (b - a)), lacado(color, 0.45, 0.1), 0, y, z + alto * a);
  for (const dx of [-ancho * 0.13, ancho * 0.13]) cilZ(g, lacado('#2A2D31', 0.6, 0.4), ancho * 0.06, ancho * 0.06, 2.2, dx, y + largo * 0.1, z + alto - 0.6, 12);
};

/**
 * Mástil de radar: poste troncocónico, plataforma con barandilla, dos radares de barra abierta (banda X y S) sobre sus
 * pedestales, verga con las luces y antenas de látigo, cúpulas de satélite y luz de tope.
 */
const mastilRadar = (g: THREE.Group, x: number, y: number, z: number, alto: number, m: THREE.Material) => {
  cilZ(g, m, 0.45, 0.28, alto, x, y, z, 12);
  const zp = z + alto * 0.55;
  cilZ(g, m, 2.2, 2.2, 0.18, x, y, zp, 20);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    barra(g, m, [x + Math.cos(a) * 2.1, y + Math.sin(a) * 2.1, zp + 0.18], [x + Math.cos(a) * 2.1, y + Math.sin(a) * 2.1, zp + 1.1], 0.03, 4);
  }
  poner(g, memo('baranda-mastil', () => ao(new THREE.TorusGeometry(2.1, 0.035, 4, 24), 1)), m, x, y, zp + 1.1);
  const negro = lacado('#2A2D31', 0.5, 0.4);
  for (const [dy, ancho, zr] of [[1.2, 5.5, zp + 0.18], [-1.3, 4.2, z + alto * 0.82]] as [number, number, number][]) {
    cilZ(g, lacado('#D9DBDC', 0.45, 0.2), 0.3, 0.3, 0.5, x, y + dy, zr, 10);
    poner(g, gSeccion(`radar${ancho}`, rectRedondo(0.25, 0.4, 0.1), -ancho / 2, ancho / 2, 0.03), negro, x, y + dy, zr + 0.5).rotation.z = Math.PI / 2;
  }
  // Verga con luces y antenas; dos cúpulas de satélite en la cara de popa.
  barra(g, m, [x - 3.4, y, z + alto * 0.9], [x + 3.4, y, z + alto * 0.9], 0.08, 6);
  for (const dx of [-3.0, -1.5, 1.5, 3.0]) barra(g, lacado('#DDDDDD', 0.4), [x + dx, y, z + alto * 0.9], [x + dx, y, z + alto * 0.9 + 2.2], 0.025, 4);
  for (const sx of [-1, 1]) {
    cilZ(g, m, 0.25, 0.25, 0.9, x + sx * 1.6, y - 1.8, zp + 0.18, 8);
    esfera(g, lacado('#F2F2EE', 0.35), 0.75, x + sx * 1.6, y - 1.8, zp + 1.5);
  }
  esfera(g, luz('#FFFFFF', 3), 0.45, x, y, z + alto + 0.3);
};

/** Ventanas de habilitación (tesela de 3 m × una cubierta de 2,8 m; u = horizontal, v = altura): marco, cristal con cielo. */
const texVentanasBuque = () => enMetros(lienzo('ventanas-buque', 256, 256, (c, w, h) => {
  const r = azar(613);
  const pu = w / 3;
  const pv = h / 2.8;
  const g0 = c.createLinearGradient(0, 0, 0, h);
  g0.addColorStop(0, '#FFFFFF');
  g0.addColorStop(1, '#ECECE8');
  c.fillStyle = g0;
  c.fillRect(0, 0, w, h);
  // Ventana de 1,2 × 0,95 m con su marco y reflejo de cielo.
  const [x0, x1, y0, y1] = [0.9 * pu, 2.1 * pu, h - 1.95 * pv, h - 1.0 * pv];
  c.fillStyle = '#B9BEC2';
  c.fillRect(x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 8);
  const gv = c.createLinearGradient(0, y0, 0, y1);
  gv.addColorStop(0, '#7E95A6');
  gv.addColorStop(0.45, '#3A4D5C');
  gv.addColorStop(1, '#1E2A34');
  c.fillStyle = gv;
  c.fillRect(x0, y0, x1 - x0, y1 - y0);
  c.fillStyle = 'rgba(255,255,255,0.25)';
  c.fillRect(x0, y0, x1 - x0, 3);
  // Junta de cubierta (abajo) y un reguero de óxido bajo la ventana, de vez en cuando.
  c.fillStyle = 'rgba(60,60,60,0.35)';
  c.fillRect(0, h - 3, w, 3);
  const g1 = c.createLinearGradient(0, y1, 0, y1 + 0.7 * pv);
  g1.addColorStop(0, `rgba(140,90,50,${0.12 + r() * 0.1})`);
  g1.addColorStop(1, 'rgba(140,90,50,0)');
  c.fillStyle = g1;
  c.fillRect(x0 + (x1 - x0) * r(), y1, 3, 0.7 * pv);
}), 3, 2.8);

/** Ventanal del puente (tesela de 1,6 m × 3,2 m): cristal inclinado de 1,1 a 2,6 m con montantes, chapa blanca. */
const texPuente = () => enMetros(lienzo('puente', 64, 128, (c, w, h) => {
  const pv = h / 3.2;
  c.fillStyle = '#F4F4F1';
  c.fillRect(0, 0, w, h);
  const [y0, y1] = [h - 2.6 * pv, h - 1.1 * pv];
  const gv = c.createLinearGradient(0, y0, 0, y1);
  gv.addColorStop(0, '#8BA2B2');
  gv.addColorStop(0.5, '#33485A');
  gv.addColorStop(1, '#18232D');
  c.fillStyle = gv;
  c.fillRect(0, y0, w, y1 - y0);
  c.fillStyle = '#C9CDD0';
  c.fillRect(0, y0, 3, y1 - y0);
  c.fillRect(0, y0 - 3, w, 3);
  c.fillStyle = 'rgba(60,60,60,0.35)';
  c.fillRect(0, h - 2, w, 2);
}), 1.6, 3.2);

/** Planta extruida con uv en metros: en las paredes u = recorrido horizontal (x o y) y v = altura; techo y suelo, (x, y). */
const gPlantaUV = (clave: string, pts: [number, number][], alto: number) => memo(`hu${clave}|${alto}`, () => {
  const geo = gPlanta(clave, pts, alto).clone();
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getZ(i)) > 0.5) uv.setXY(i, p.getX(i), p.getY(i));
    else uv.setXY(i, Math.abs(n.getX(i)) > Math.abs(n.getY(i)) ? p.getY(i) : p.getX(i), p.getZ(i));
  }
  return geo;
});

/** Planta rectangular de esquinas redondeadas (x, y), centrada en el origen. */
const plantaRedonda = (w: number, l: number, r: number): [number, number][] => {
  const pts: [number, number][] = [];
  const esq: [number, number, number][] = [[w / 2 - r, l / 2 - r, 0], [-w / 2 + r, l / 2 - r, Math.PI / 2], [-w / 2 + r, -l / 2 + r, Math.PI],
    [w / 2 - r, -l / 2 + r, Math.PI * 1.5]];
  for (const [cx, cy, a0] of esq) for (let i = 0; i <= 4; i++) {
    const a = a0 + (i / 4) * (Math.PI / 2);
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
};

/** Bote salvavidas cerrado (casco y techo de una pieza, naranja), proa hacia +y: eslora l, manga b. */
const gBote = (l: number, b: number) => gLoft(`bote${l}|${b}`, [
  {y: 0, w: b * 0.7, zb: 0.4, zt: b * 0.8, n: 2.6}, {y: l * 0.12, w: b, zb: 0, zt: b * 0.95, n: 3}, {y: l * 0.75, w: b, zb: 0, zt: b * 0.95, n: 3},
  {y: l * 0.95, w: b * 0.45, zb: 0.3, zt: b * 0.75, n: 2.4}, {y: l, w: 0.1, zb: 0.6, zt: b * 0.6, n: 2},
], 16, 3, (_x, _y, z) => (z < 0.25 ? '#E6E2DA' : null), 0.8);

/**
 * Habilitación de buque mercante a popa: bloque de `niveles` cubiertas con ventanas (textura en metros) y aleros en
 * cada cubierta, puente de gobierno una cubierta más arriba con ventanal corrido y visera, alerones de banda a banda
 * con sus casetas acristaladas, cubierta de compás con barandilla y mástil de radar, escaleras exteriores en zigzag,
 * balsas salvavidas y bote de caída libre en su rampa a popa. y: cara de proa del bloque; devuelve la z del techo.
 */
const habilitacion = (g: THREE.Group, y: number, z: number, ancho: number, fondo: number, niveles: number, manga: number, yBote: number) => {
  const blanco = lacado('#F0F0EC', 0.5);
  const ventanas = mat('ventanas-buque', () => new THREE.MeshStandardMaterial({map: texVentanasBuque(), roughness: 0.45, metalness: 0.1,
    vertexColors: true}));
  const yc = y - fondo / 2;
  const h = niveles * 2.8;
  poner(g, gPlantaUV(`hab${ancho}|${fondo}`, plantaRedonda(ancho, fondo, 1.2), h), ventanas, 0, yc, z);
  for (let k = 1; k <= niveles; k++) poner(g, gCajaR(ancho + 0.9, fondo + 0.9, 0.22, 0.1), blanco, 0, yc, z + k * 2.8 - 0.22);
  // Puente: una cubierta más, retranqueado por detrás, con el ventanal corrido y la visera.
  const zP = z + h;
  const fp = fondo * 0.6;
  const puente = mat('puente', () => new THREE.MeshStandardMaterial({map: texPuente(), roughness: 0.35, metalness: 0.1, vertexColors: true}));
  poner(g, gPlantaUV(`puente${ancho}|${fp}`, plantaRedonda(ancho + 1, fp, 1.0), 3.2), puente, 0, y - fp / 2, zP);
  poner(g, gCajaR(ancho + 2.4, fp + 1.6, 0.3, 0.12), blanco, 0, y - fp / 2 + 0.4, zP + 3.2);
  caja(g, blanco, ancho - 2, 0.9, 0.08, 0, y + 0.45, zP + 2.75); // visera
  // Alerones: plataforma de banda a banda con su antepecho y una caseta acristalada en cada extremo.
  const xa = manga / 2 - 0.6;
  for (const s of [-1, 1]) {
    const largo = xa - ancho / 2;
    caja(g, blanco, largo, 4.2, 0.3, s * (ancho / 2 + largo / 2), y - 2.1, zP - 0.3);
    caja(g, blanco, largo, 0.12, 1.1, s * (ancho / 2 + largo / 2), y - 0.06, zP);
    for (let k = 0; k < 5; k++) barra(g, blanco, [s * (ancho / 2 + 0.4 + (k / 4) * (largo - 1)), y - 1.9, zP - 0.3],
      [s * (ancho / 2 + 0.4 + (k / 4) * (largo - 1)) * 0.9, y - 1.9, zP - 3.3], 0.1, 6); // ménsulas
    cajaR(g, blanco, 2.6, 3.6, 2.6, 0.25, s * (xa - 1.3), y - 2.1, zP);
    caja(g, cristal(), 2.4, 0.06, 1.2, s * (xa - 1.3), y - 0.28, zP + 1.1);
    caja(g, cristal(), 0.06, 3.0, 1.2, s * (xa + 0.02), y - 2.1, zP + 1.1);
    // Escalera exterior en zigzag por el costado del bloque, balsas salvavidas en su soporte.
    escaleraZigzag(g, blanco, s * (ancho / 2 + 0.9), y - fondo * 0.62, z, zP - 0.3, 2.8);
    for (let k = 0; k < 3; k++) cilY(g, lacado('#F2F2EE', 0.4), 0.45, 1.5, s * (ancho / 2 + 0.7), y - fondo + 2 + k * 1.1, z + 2.8 * 2 + 0.5, 12);
  }
  // Cubierta de compás: barandilla perimetral.
  for (const sx of [-1, 1]) barra(g, blanco, [sx * (ancho / 2), y - fp, zP + 4.4], [sx * (ancho / 2), y, zP + 4.4], 0.04, 4);
  barra(g, blanco, [-ancho / 2, y, zP + 4.4], [ancho / 2, y, zP + 4.4], 0.04, 4);
  // Bote de caída libre en su rampa a popa (inclinado 35°), con los raíles y el pescante de recogida.
  const naranja = lacado('#E8731E', 0.45);
  const rampa = new THREE.Group();
  rampa.position.set(0, yBote, z + 4.5);
  rampa.rotation.x = 0.6;
  g.add(rampa);
  poner(rampa, gBote(9.5, 3.2), naranja, 0, -4.75, 0.35);
  for (const s of [-1, 1]) caja(rampa, lacado('#C9CCCE', 0.5, 0.4), 0.3, 11, 0.3, s * 1.1, 0, 0);
  for (const s of [-1, 1]) barra(g, lacado('#C9CCCE', 0.5, 0.4), [s * 1.1, yBote + 4, z], [s * 1.1, yBote - 2, z + 4.0], 0.2, 6);
  return zP + 4.4;
};

/**
 * Metanero GNL de tanques esféricos Moss (clase de 145 000–180 000 m³): 288 m × 49 m, cinco esferas de ~41 m de
 * diámetro cubiertas por domos que asoman ~25 m sobre la cubierta. Medidas típicas; la altura de los domos, ±3 m.
 */
const metanero = () => {
  const g = new THREE.Group();
  const L = 288;
  const B = 49;
  const F = 15;
  poner(g, cascoBuque('gnl', L, B, F, {costado: '#2B3A50', cubierta: '#5E7A6A', banda: '#F0EFEA', bandaZ: 0, alto: '#2B3A50'}),
    carroceria('#FFFFFF', 0.05));
  const R = 21;
  const domo = memo('domo-moss', () => ao(new THREE.SphereGeometry(R, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), 0.78));
  const crema = lacado('#F2EFE6', 0.45, 0.05);
  for (let i = 0; i < 5; i++) {
    const y = 103 - i * 46;
    cilZ(g, crema, R, R, 7, 0, y, F, 40); // faldón
    poner(g, domo, crema, 0, y, F + 7);
    cilZ(g, lacado('#9EA4A8', 0.5, 0.4), 3.2, 3.2, 1.6, 0, y, F + 7 + R - 0.3, 18); // cúpula de la bóveda (tomas)
    poner(g, memo('anillo-domo', () => ao(new THREE.TorusGeometry(R + 0.4, 0.45, 6, 48), 0.9)), lacado('#7E868C', 0.5, 0.3), 0, y, F + 7);
  }
  // Pasarela elevada por el crucero de los domos (de cúpula a cúpula), apoyada en caballetes entre esferas.
  const zP = F + 7 + R + 0.5;
  const acero = lacado('#B9BEC2', 0.5, 0.5);
  caja(g, acero, 2.4, 4 * 46, 1.0, 0, 103 - 2 * 46, zP);
  for (const sx of [-1, 1]) barra(g, lacado('#E3C24A', 0.5), [sx * 1.2, 103, zP + 2.1], [sx * 1.2, 103 - 4 * 46, zP + 2.1], 0.06, 4);
  for (let i = 0; i < 4; i++) {
    const yv = 103 - 23 - i * 46;
    for (const sx of [-1, 1]) barra(g, acero, [sx * 2.6, yv, F], [sx * 0.9, yv, zP], 0.35, 6);
    barra(g, acero, [-2.2, yv, F + 9], [2.2, yv, F + 9], 0.2, 4);
  }
  // Pasarela y tubería sobre cubierta (a estribor de los domos), colector a media eslora con su grúa.
  // Tuberías de carga y de vapor (tres por banda) sobre caballetes cada 6 m.
  for (const s of [-1, 1]) {
    for (const [dx, r] of [[-0.6, 0.38], [0.15, 0.3], [0.8, 0.22]] as [number, number][]) {
      cilY(g, lacado(r > 0.35 ? '#C9CCCE' : '#B4B9BD', 0.45, 0.5), r, 230, s * (21.5 + dx), 15, F + 1.4, 12);
    }
    for (let yy = -98; yy <= 128; yy += 6) caja(g, lacado('#8F969B', 0.55, 0.4), 2.4, 0.25, 1.0, s * 21.6, yy, F);
  }
  caja(g, lacado('#B6BBBF', 0.5, 0.5), 46, 3, 3, 0, -20.5, F);
  cilZ(g, lacado('#E3C24A', 0.5), 1, 1, 9, 18, -20.5, F, 10);
  // Castillo de proa y habilitación a popa (puente, alerones, bote de caída libre), chimenea con la librea.
  poner(g, gPerfil('castillo-gnl', [[125, 0], [139, 0], [139, 2.6], [125, 3.4]], 34, 0.15), pinturaGastada('#5E7A6A', 0.7), 0, 0, F + 0.4);
  const z = habilitacion(g, -112, F, 36, 18, 6, B, -140.5);
  chimenea(g, 'gnl', 11, 9.5, 24, -134, F);
  emblema(g, 4.78, -134, F + 10.5, 2.4);
  mastilRadar(g, 0, -117, z, 11, lacado('#F0F0EC', 0.5));
  // Proa: palo trinquete, maquinillas y bulbo; popa: maquinillas.
  barra(g, lacado('#E3C24A', 0.5), [0, 128, F + 3], [0, 128, F + 18], 0.4, 8);
  esfera(g, luz('#FFFFFF', 3), 0.5, 0, 128, F + 18.4);
  amarre(g, 136, F + 3, B);
  amarre(g, -140, F, B);
  bulbo(g, L / 2, B);
  return normalizar(g, L, {naval: true, manga: B / 2 / L, proa: 0.5, popa: -0.5});
};

/**
 * Proa de crucero: amurada alta que cierra la cubierta de amarre (sigue la línea del casco y su arrufo, con las
 * aberturas de las estachas), cadenas de las anclas de las maquinillas a los escobenes, anclas en sus nichos a ambas
 * bandas y palo de proa con la luz de fondeo. Casco: el de cascoBuque (misma fórmula de manga y arrufo).
 */
const proaCrucero = (g: THREE.Group, L: number, F: number, y0: number, alto: number, mBlanco: THREE.Material, casco: THREE.Mesh) => {
  const arrufo = (y: number) => {
    const t = (2 * y) / L;
    return t > 0.6 ? ((t - 0.6) / 0.4) ** 2 * F * 0.22 : 0;
  };
  // Manga real del casco (el loft suaviza la fórmula): rayo horizontal desde estribor hacia el eje, bajo la regala.
  casco.updateMatrixWorld(true);
  const rayo = new THREE.Raycaster();
  const semi = (y: number) => {
    rayo.set(new THREE.Vector3(80, y, F + arrufo(y) - 0.6), new THREE.Vector3(-1, 0, 0));
    const h = rayo.intersectObject(casco, false)[0];
    return h ? Math.max(0.3, h.point.x - 0.04) : 0.3;
  };
  const y1 = L / 2 - 1.2;
  const n = 40;
  // Amurada: niveles de altura (0, 2,2, 3,6, alto) y caras con color por triángulo (aberturas oscuras de las estachas).
  const niveles = [0, 3.0, 4.0, alto];
  const pos: number[] = [];
  const col: number[] = [];
  const blanco = new THREE.Color('#F4F4F1');
  const hueco = new THREE.Color('#24292E');
  const quad = (a: V3, b: V3, c: V3, d: V3, k: THREE.Color) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) col.push(k.r, k.g, k.b);
  };
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const ya = y0 + ((y1 - y0) * i) / n;
      const yb = y0 + ((y1 - y0) * (i + 1)) / n;
      const [wa, wb] = [semi(ya), semi(yb)];
      const [za, zb] = [F + arrufo(ya) - 1.2, F + arrufo(yb) - 1.2];
      for (let k = 0; k < niveles.length - 1; k++) {
        const abierto = k === 1 && ((ya > y0 + 7 && yb < y0 + 9.5) || (ya > y0 + 20 && yb < y0 + 22));
        const P = (y: number, w: number, z: number, dz: number, dentro = 0): V3 => [s * (w - dentro), y, z + dz];
        const [a, b, c, d] = [P(ya, wa, za, niveles[k]), P(yb, wb, zb, niveles[k]), P(yb, wb, zb, niveles[k + 1]), P(ya, wa, za, niveles[k + 1])];
        if (s > 0) quad(a, b, c, d, abierto ? hueco : blanco);
        else quad(a, d, c, b, abierto ? hueco : blanco);
      }
      // Remate superior (tapa de 0,4 m) hacia dentro.
      const [a, b] = [[s * wa, ya, za + alto] as V3, [s * wb, yb, zb + alto] as V3];
      const [c, d] = [[s * (wb - 0.4), yb, zb + alto] as V3, [s * (wa - 0.4), ya, za + alto] as V3];
      if (s > 0) quad(a, d, c, b, blanco);
      else quad(a, b, c, d, blanco);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  poner(g, geo, doble(casco.material as THREE.Material));
  void mBlanco;
  // Cadenas de las maquinillas a los escobenes, y anclas en sus nichos (casco lanzado: se orientan con la tangente).
  const yAn = L / 2 - 14;
  const w = semi(yAn);
  const giro = Math.atan2(semi(yAn - 1) - semi(yAn + 1), 2);
  const negro = lacado('#202326', 0.6, 0.4);
  for (const s of [-1, 1]) {
    barra(g, negro, [s * 4.4, y0 + 8, F + arrufo(y0 + 8) + 1.2], [s * (w - 1.2), yAn, F + arrufo(yAn) + 0.2], 0.16, 6);
    const nicho = new THREE.Group();
    nicho.position.set(s * (w + 0.02), yAn, F - 2.4);
    nicho.rotation.z = s * giro;
    g.add(nicho);
    caja(nicho, lacado('#1A1D20', 0.9), 0.08, 3.2, 2.6, 0, 0, -0.4);
    caja(nicho, negro, 0.35, 0.35, 2.2, s * 0.15, 0, -0.2); // caña
    caja(nicho, negro, 0.4, 1.9, 0.45, s * 0.2, 0, -0.55); // cruz
    for (const dy of [-0.85, 0.85]) {
      const u = caja(nicho, negro, 0.35, 0.3, 1.0, s * 0.22, dy, -0.5);
      u.rotation.x = -Math.sign(dy) * 0.45; // uñas
    }
  }
  // Palo de proa con la luz de fondeo.
  barra(g, lacado('#E3E3DE', 0.5), [0, L / 2 - 8, F + arrufo(L / 2 - 8)], [0, L / 2 - 8, F + arrufo(L / 2 - 8) + 9], 0.22, 8);
  esfera(g, luz('#FFFFFF', 3), 0.35, 0, L / 2 - 8, F + arrufo(L / 2 - 8) + 9.3);
};

/**
 * Puente de crucero de banda a banda: frente curvo con el ventanal corrido inclinado, techo con alero, alerones que
 * vuelan 4 m sobre el costado con sus ménsulas y casetas acristaladas en los extremos.
 */
const puenteCrucero = (g: THREE.Group, yF: number, z: number, B: number, blanco: THREE.Material) => {
  const ancho = B + 10;
  const fondo = 9;
  const pts: [number, number][] = [[-ancho / 2, -fondo], [ancho / 2, -fondo], [ancho / 2, -1.2]];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const x = ancho / 2 - t * ancho;
    pts.push([x, -1.2 + 1.2 * Math.cos((x / (ancho / 2)) * (Math.PI / 2))]);
  }
  const puente = mat('puente', () => new THREE.MeshStandardMaterial({map: texPuente(), roughness: 0.35, metalness: 0.1, vertexColors: true}));
  poner(g, gPlantaUV('puente-crucero', pts, 3.2), puente, 0, yF, z);
  poner(g, gPlantaUV('techo-puente-crucero', pts.map(([x, y]) => [x * 1.02, y * 1.05 + 0.5] as [number, number]), 0.35), blanco, 0, yF, z + 3.2);
  caja(g, blanco, ancho - 4, 0.8, 0.08, 0, yF + 0.6, z + 2.75); // visera
  for (const s of [-1, 1]) {
    for (const dy of [-7.5, -2]) barra(g, blanco, [s * (B / 2 + 1), yF + dy, z - 4], [s * (ancho / 2 - 0.4), yF + dy, z], 0.18, 6);
    caja(g, cristal(), 0.06, 7.0, 1.4, s * (ancho / 2 + 0.03), yF - 4.5, z + 1.1);
  }
};

/** Planta de cubierta de crucero: rectángulo con proa redondeada; largo l (popa en −l/2), ancho w. */
const plantaCrucero = (l: number, w: number, proa: number): [number, number][] => {
  const pts: [number, number][] = [[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l / 2 - proa]];
  for (let i = 1; i < 12; i++) {
    const a = (i / 12) * Math.PI;
    pts.push([(w / 2) * Math.cos(a), l / 2 - proa + proa * Math.sin(a)]);
  }
  pts.push([-w / 2, l / 2 - proa]);
  return pts;
};

/**
 * Crucero (gran buque de pasaje, genérico): 330 m × 40 m (casco), 15 cubiertas, ~65 m sobre la flotación. Casco
 * blanco con franja azul, superestructura con balcones (bandas de cristal), cubierta de piscinas, botes salvavidas
 * naranja a ambos costados y chimenea a popa. Proporciones de los cruceros de 150 000–200 000 GT.
 */
const crucero = () => {
  const g = new THREE.Group();
  const L = 330;
  const B = 40;
  const F = 14;
  const casco = poner(g, cascoBuque('crucero', L, B, F, {costado: '#F4F4F1', cubierta: '#8C9A90', banda: '#1D3557', bandaZ: 4}),
    carroceria('#FFFFFF', 0.05));
  const blanco = lacado('#F6F6F3', 0.4, 0.05);
  // Balcones: textura en metros (las paredes de una extrusión llevan UV en unidades de mundo), un camarote cada 7 m.
  const balcon = (alto: number) => mat(`balcon${alto}`, () => {
    const t = lienzo('balcones', 128, 96, (c, w, h) => {
      c.fillStyle = '#2A3946';
      c.fillRect(0, 0, w, h);
      const gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, 'rgba(160,190,215,0.25)');
      gr.addColorStop(0.6, 'rgba(160,190,215,0)');
      c.fillStyle = gr;
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,214,150,0.18)';
      c.fillRect(20, 10, 70, 40);
      c.fillStyle = '#E9EDF0';
      c.fillRect(0, 0, 7, h); // mampara entre balcones
      c.fillStyle = 'rgba(190,215,235,0.55)';
      c.fillRect(0, h * 0.62, w, h * 0.38); // barandilla de cristal
      c.fillStyle = '#F2F4F5';
      c.fillRect(0, h * 0.6, w, 3);
    }).clone();
    t.needsUpdate = true;
    t.repeat.set(1 / 7, 1 / alto);
    return new THREE.MeshStandardMaterial({map: t, roughness: 0.3, metalness: 0.15, vertexColors: true});
  });
  // Cubiertas: losa blanca (barandilla) + banda de cristal (balcones) retranqueada, de abajo arriba.
  let z = F;
  for (let k = 0; k < 13; k++) {
    const l = 280 - Math.max(0, k - 8) * 9;
    const w = B + 2 - Math.max(0, k - 10) * 3;
    const yc = -5 + (k > 8 ? -(k - 8) * 3 : 0);
    const proa = 22 + k * 1.3;
    const h = k < 2 ? 4.5 : 3.0;
    poner(g, gPlanta(`cr-v${k}`, plantaCrucero(l - 1.6, w - 1.6, proa - 0.8), h - 1.0), balcon(h - 1.0), 0, yc, z);
    poner(g, gPlanta(`cr-b${k}`, plantaCrucero(l, w, proa), 1.0), blanco, 0, yc, z + h - 1.0);
    z += h;
  }
  // Puente con alerones de banda a banda y cristalera frontal.
  puenteCrucero(g, 128.6, F + 30, B, blanco);
  // Cubierta de piscinas: cubierta de teca, dos piscinas, toboganes y chimenea.
  const zt = z;
  poner(g, gPlanta('cr-teca', plantaCrucero(200, 30, 18), 0.3), lacado('#B88C5E', 0.8), 0, -20, zt);
  for (const [y, l] of [[30, 26], [-10, 18]] as [number, number][]) {
    caja(g, lacado('#E7E2D6', 0.5), 14, l + 3, 0.5, 0, y, zt + 0.2);
    caja(g, luz('#3FC1E0', 0.35), 12, l, 0.55, 0, y, zt + 0.2);
  }
  for (const [c, x] of [['#E84A3A', -8], ['#F2B233', -5]] as [string, number][]) {
    const t = poner(g, memo(`tobogan${x}`, () => ao(new THREE.TorusGeometry(6, 0.7, 8, 24, Math.PI * 1.5), 0.9)), lacado(c, 0.35, 0.1), x, -48, zt + 7);
    t.rotation.x = Math.PI / 2;
  }
  chimenea(g, 'crucero', 22, 11, 19, -80, zt);
  caja(g, lacado('#F6F6F3', 0.4), 18, 24, 3.2, 0, 40, zt + 0.2);
  // Botes salvavidas naranja en un nicho del costado.
  const bote = memo('bote', () => ao(new THREE.CapsuleGeometry(1.8, 7, 4, 10).rotateX(Math.PI / 2).translate(0, 0, 1.8), 0.8));
  for (const s of [-1, 1]) {
    // Nicho oscuro corrido con los botes en sus pescantes (dos filas de cubierta, como en los grandes cruceros).
    caja(g, lacado('#3A4450', 0.6, 0.2), 0.6, 170, 6.0, s * (B / 2 + 0.2), -5, F + 3.5);
    for (let i = 0; i < 12; i++) {
      const y = 76 - i * 14.5;
      poner(g, bote, lacado('#F07A1D', 0.45), s * (B / 2 + 1.0), y, F + 5.2);
      for (const dy of [-3.5, 3.5]) barra(g, blanco, [s * (B / 2 + 0.2), y + dy, F + 9.4], [s * (B / 2 + 1.6), y + dy, F + 8.8], 0.22);
    }
  }
  esfera(g, luz('#FFFFFF', 3), 0.6, 0, 112, zt + 8);
  emblema(g, 5.53, -80, zt + 7.5, 2.8);
  mastilRadar(g, 0, 104, zt, 9, blanco);
  // Tumbonas en filas sobre la teca (una geometría) y sombrillas de colores junto a las piscinas.
  poner(g, memo('tumbonas', () => {
    const piezas: THREE.BufferGeometry[] = [];
    for (const yy of [48, 40, 14, 4, -26]) for (let x = -12; x <= 12; x += 1.6) if (Math.abs(x) > 8) piezas.push(new THREE.BoxGeometry(0.8, 2.0, 0.35)
      .translate(x, yy, 0.5).toNonIndexed());
    return ao(mergeGeometries(piezas)!, 0.8);
  }), lacado('#F4F1EA', 0.6), 0, 0, zt);
  for (const [x, yy, c] of [[-10, 34, '#E84A3A'], [10, 34, '#2F7FB8'], [-10, -2, '#F2B233'], [10, -2, '#E84A3A']] as [number, number, string][]) {
    cilZ(g, lacado(c, 0.6), 2.2, 0.15, 0.9, x, yy, zt + 2.4, 12);
    barra(g, lacado('#DDDDDD', 0.5), [x, yy, zt + 0.3], [x, yy, zt + 2.6], 0.08, 4);
  }
  // Ojos de buey en dos filas a lo largo del casco y bulbo de proa.
  poner(g, memo('ojos-buey', () => {
    const piezas: THREE.BufferGeometry[] = [];
    for (const zz of [7.5, 10.5]) for (let yy = -140; yy < 125; yy += 3.2) for (const sx of [-1, 1]) piezas.push(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 10)
      .rotateZ(Math.PI / 2).translate(sx * (B / 2 + 0.03), yy, zz).toNonIndexed());
    return ao(mergeGeometries(piezas)!, 1);
  }), lacado('#1E2A36', 0.2, 0.4));
  bulbo(g, L / 2, B);
  // Castillo de proa: maquinillas de amarre y bitas; amarre también en la popa.
  amarre(g, 138, F + 1.0, B * 0.7);
  proaCrucero(g, L, F, 128, 5.2, blanco, casco);
  amarre(g, -158, F, B);
  barra(g, blanco, [0, 112, zt], [0, 112, zt + 8], 0.4);
  return normalizar(g, L, {naval: true, manga: (B + 2) / 2 / L, proa: 0.5, popa: -0.5});
};

// ══ Exportación ═══════════════════════════════════════════════════════════════════════

// Cada pieza estrena sus materiales (así se puede fundir o teñir una sin tocar las demás del mismo tipo); las
// geometrías sí se comparten entre todas.
const nueva = (f: () => THREE.Group) => () => {
  mats.clear();
  return f();
};

export const CIVILES_TRANSPORTE: Record<string, () => THREE.Group> = Object.fromEntries(Object.entries({
  'camion-carga': camionCarga,
  'camion-cisterna': camionCisterna,
  'tren-mercancias': trenMercancias,
  'tren-alta-velocidad': trenAltaVelocidad,
  'avion-pasajeros': avionPasajeros,
  'avion-pasajeros-tierra': avionPasajerosTierra,
  'avion-carga': avionCarga,
  'grua-portico': gruaPortico,
  'terminal-contenedores': terminal,
  'metanero-moss': metanero,
  crucero,
  'coche-electrico': cocheElectrico,
  'pickup-electrico': pickupElectrico,
  autobus,
}).map(([k, f]) => [k, nueva(f)]));

/** Tamaño relativo en el mapa (misma escala que TAMANO_RELATIVO de modelos-reales: petrolero 1,3; tanque 0,8). */
export const TAMANO_RELATIVO_CIVIL: Record<string, number> = {
  'camion-carga': 0.72, 'camion-cisterna': 0.68, 'tren-mercancias': 1.25, 'tren-alta-velocidad': 1.15,
  'avion-pasajeros': 0.85, 'avion-pasajeros-tierra': 0.85, 'avion-carga': 0.88, 'grua-portico': 1.3, 'terminal-contenedores': 1.7,
  'metanero-moss': 1.3, crucero: 1.4, 'coche-electrico': 0.5, 'pickup-electrico': 0.55, autobus: 0.62,
};

/** Rótulo en castellano de cada pieza (para la galería y el catálogo). */
export const NOMBRES_CIVIL: Record<string, string> = {
  'camion-carga': 'Camión de carga (53 pies)', 'camion-cisterna': 'Camión cisterna', 'tren-mercancias': 'Tren de mercancías',
  'tren-alta-velocidad': 'Tren de alta velocidad', 'avion-pasajeros': 'Avión de pasajeros', 'avion-pasajeros-tierra': 'Avión de pasajeros (en tierra)',
  'avion-carga': 'Avión de carga',
  'grua-portico': 'Grúa pórtico (STS)', 'terminal-contenedores': 'Terminal de contenedores', 'metanero-moss': 'Metanero GNL (Moss)',
  crucero: 'Crucero', 'coche-electrico': 'Coche eléctrico', 'pickup-electrico': 'Pickup eléctrico', autobus: 'Autobús eléctrico',
};

/** Medidas reales de referencia (m): largo × ancho × alto. Los aviones dan la envergadura como ancho. */
export const MEDIDAS_CIVIL: Record<string, [number, number, number]> = {
  'camion-carga': [22.2, 2.6, 4.1], 'camion-cisterna': [19.6, 2.55, 3.9], 'tren-mercancias': [103, 3.1, 4.7],
  'tren-alta-velocidad': [80.5, 3.38, 3.6], 'avion-pasajeros': [73.9, 64.8, 18.5], 'avion-pasajeros-tierra': [73.9, 64.8, 18.5], 'avion-carga': [76.3, 68.4, 19.4],
  'grua-portico': [121, 30, 82], 'terminal-contenedores': [300, 140, 86], 'metanero-moss': [288, 49, 50], crucero: [330, 42, 65],
  'coche-electrico': [4.69, 1.85, 1.44], 'pickup-electrico': [5.68, 2.03, 1.79], autobus: [12.0, 2.55, 3.3],
};
