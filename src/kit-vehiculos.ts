// Taller de vehículos pesados: las piezas comunes de la maquinaria del catálogo civil (src/modelos-civiles-ciudad.ts:
// tractor, cosechadora, camión minero), copiadas aquí para que el equipo militar (lanzador y radar de la Cúpula de
// Hierro, torre de Starship) tenga el mismo acabado sin tocar aquel archivo: neumáticos de revolución con tacos en
// relieve, llantas con disco embutido y tuercas, perfiles extruidos con bisel y normales suavizadas, cajas
// redondeadas con polvo en la base (color de vértice), pintura con barniz y desgaste, rejillas y vidrio de cabina.
// Todos los materiales usan vertexColors: cada geometría lleva oclusión o polvo en su color de vértice (conAO).
import * as THREE from 'three';
import {toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Azar con semilla: las texturas y las piezas salen idénticas en cada carga (renders reproducibles). */
export const azar = (semilla: number) => {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// Geometrías compartidas entre todas las piezas y copias.
const geos = new Map<string, THREE.BufferGeometry>();

export const memo = (k: string, f: () => THREE.BufferGeometry) => {
  let g = geos.get(k);
  if (!g) {
    g = f();
    geos.set(k, g);
  }
  return g;
};

/**
 * Oclusión ambiental barata en el color de vértice: la base de cada volumen (z local) más oscura, aclarando hasta
 * `rampa` metros. Todas las geometrías la llevan (los materiales usan vertexColors), o blanco si `ao` es falso.
 */
export const conAO = (geo: THREE.BufferGeometry, ao = true, minimo = 0.62, rampa = 0) => {
  if (geo.getAttribute('color')) return geo;
  const p = geo.getAttribute('position');
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const alto = Math.max(1e-6, bb.max.z - bb.min.z);
  const r = rampa > 0 ? rampa : Math.min(alto, 30);
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = ao ? Math.min(1, (p.getZ(i) - bb.min.z) / r) : 1;
    const v = minimo + (1 - minimo) * Math.sqrt(t);
    c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = ao ? v : 1;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
};

// Materiales: nuevos por pieza (así se puede fundir una sin tocar a las demás); las texturas sí se comparten.
let mats = new Map<string, THREE.Material>();

export const mat = <M extends THREE.Material>(k: string, f: () => M): M => {
  let m = mats.get(k) as M | undefined;
  if (!m) {
    m = f();
    mats.set(k, m);
  }
  return m;
};

/** Material estándar con oclusión en vértices. */
export const std = (color: string, rug = 0.8, metal = 0, plano = false) =>
  mat(`s${color}|${rug}|${metal}|${plano}`, () => new THREE.MeshStandardMaterial({color, roughness: rug, metalness: metal,
    vertexColors: true, flatShading: plano}));

/** Material que brilla (balizas, luces): emisivo fuerte, sin sombra. */
export const luz = (color: string, intensidad = 2.5) => mat(`l${color}|${intensidad}`, () => {
  const m = new THREE.MeshStandardMaterial({color, emissive: color, emissiveIntensity: intensidad * 0.45, roughness: 0.4,
    vertexColors: true});
  m.userData.luzDia = intensidad * 0.45;
  m.userData.luzNoche = intensidad;
  return m;
});

export const poner = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(conAO(geo), m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  g.add(o);
  return o;
};

/** Caja con centro en (x, y) y base en z. */
const geoCaja = (w: number, l: number, h: number) => memo(`c${w}|${l}|${h}`, () => conAO(new THREE.BoxGeometry(w, l, h).translate(0, 0, h / 2)));

export const caja = (g: THREE.Object3D, m: THREE.Material | THREE.Material[], w: number, l: number, h: number, x: number, y: number, z: number) =>
  poner(g, geoCaja(w, l, h), m, x, y, z);

/** Caja de aristas redondeadas (carrocerías): el brillo en los cantos da volumen aun a pocos píxeles. */
export const cajaR = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number) =>
  poner(g, memo(`r${w}|${l}|${h}`, () => conAO(new RoundedBoxGeometry(w, l, h, 2, Math.min(w, l, h) * 0.14).translate(0, 0, h / 2),
    true, 0.7, h)), m, x, y, z);

/** Cilindro vertical con base en z. */
const geoCil = (r1: number, r2: number, h: number, lados = 16, abierto = false) =>
  memo(`z${r1}|${r2}|${h}|${lados}|${abierto}`, () => conAO(new THREE.CylinderGeometry(r2, r1, h, lados, 1, abierto)
    .rotateX(Math.PI / 2).translate(0, 0, h / 2)));

export const cilindro = (g: THREE.Object3D, m: THREE.Material | THREE.Material[], r1: number, r2: number, h: number, x: number, y: number,
  z: number, lados = 16) => poner(g, geoCil(r1, r2, h, lados), m, x, y, z);

/** Cilindro tumbado a lo largo de x (ruedas, depósitos, tuberías), centrado en (x, y, z). */
export const geoCilX = (r: number, largo: number, lados = 16) =>
  memo(`x${r}|${largo}|${lados}`, () => conAO(new THREE.CylinderGeometry(r, r, largo, lados).rotateZ(Math.PI / 2), false));

/** Igual, a lo largo de y. */
export const geoCilY = (r: number, largo: number, lados = 16) =>
  memo(`y${r}|${largo}|${lados}`, () => conAO(new THREE.CylinderGeometry(r, r, largo, lados), false));

/** Tubo recto entre dos puntos (cables, celosías, puntales). */
export const barra = (g: THREE.Object3D, m: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r: number, lados = 6) => {
  const d = new THREE.Vector3().subVectors(b, a);
  const o = poner(g, memo(`b${r}|${lados}`, () => conAO(new THREE.CylinderGeometry(r, r, 1, lados), false)), m);
  o.position.copy(a).addScaledVector(d, 0.5);
  o.scale.y = d.length();
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return o;
};

/** Instancias de una geometría (ventiladores, coches, árboles, generadores): [x, y, z, giro?, escala?]. */
export const repetir = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[],
  lugares: number[][], colores?: (i: number) => THREE.Color, escalaXYZ?: (i: number) => [number, number, number]) => {
  const im = new THREE.InstancedMesh(conAO(geo), m, lugares.length);
  const o = new THREE.Object3D();
  lugares.forEach(([x, y, z, giro = 0, esc = 1], i) => {
    o.position.set(x, y, z);
    o.rotation.set(0, 0, giro);
    const e = escalaXYZ?.(i);
    if (e) o.scale.set(e[0] * esc, e[1] * esc, e[2] * esc);
    else o.scale.setScalar(esc);
    o.updateMatrix();
    im.setMatrixAt(i, o.matrix);
    if (colores) im.setColorAt(i, colores(i));
  });
  im.castShadow = true;
  im.receiveShadow = true;
  g.add(im);
  return im;
};

const texturas = new Map<string, THREE.CanvasTexture>();

export const lienzo = (clave: string, w: number, h: number, dibujar: (c: CanvasRenderingContext2D, w: number, h: number) => void,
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

/** Neumático: flancos lisos con polvo y banda de tacos en V (con relieve por bumpMap). */
const texNeumatico = () => lienzo('neumatico', 1024, 256, (c, w, h) => {
  const r = azar(61);
  c.fillStyle = '#242527';
  c.fillRect(0, 0, w, h);
  // Flancos: anillos finos y polvo que sube desde la llanta.
  for (const [a, b] of [[0, 0.3], [0.7, 1]]) {
    const g = c.createLinearGradient(0, a * h, 0, b * h);
    g.addColorStop(a === 0 ? 0 : 1, 'rgba(150,125,95,0.35)');
    g.addColorStop(a === 0 ? 1 : 0, 'rgba(150,125,95,0.05)');
    c.fillStyle = g;
    c.fillRect(0, a * h, w, (b - a) * h);
    c.fillStyle = 'rgba(255,255,255,0.05)';
    c.fillRect(0, (a + 0.12) * h, w, 2);
  }
  // Banda: 12 pares de tacos en V por tesela, con canto iluminado.
  const paso = w / 12;
  for (let x = 0; x < w + paso; x += paso) {
    for (const lado of [-1, 1]) {
      const y0 = lado < 0 ? 0.3 * h : 0.7 * h;
      const dx = lado < 0 ? 0 : paso / 2;
      c.fillStyle = '#4A4C4F';
      c.beginPath();
      c.moveTo(x + dx, y0);
      c.lineTo(x + dx + paso * 0.55, 0.5 * h + lado * 0.02 * h);
      c.lineTo(x + dx + paso * 0.85, 0.5 * h + lado * 0.02 * h);
      c.lineTo(x + dx + paso * 0.3, y0);
      c.fill();
    }
  }
  for (let i = 0; i < 1500; i++) {
    c.fillStyle = `rgba(150,125,95,${r() * 0.25})`;
    c.fillRect(r() * w, r() * h, 2, 2);
  }
});

/** Rejilla de radiador: lamas horizontales oscuras con brillo en el canto. */
const texRejilla = () => lienzo('rejilla', 128, 128, (c, w, h) => {
  c.fillStyle = '#2B2D30';
  c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 8) {
    c.fillStyle = '#0E0F11';
    c.fillRect(4, y + 2, w - 8, 4);
    c.fillStyle = 'rgba(255,255,255,0.12)';
    c.fillRect(4, y + 6, w - 8, 1);
  }
  c.strokeStyle = '#4A4D51';
  c.lineWidth = 4;
  c.strokeRect(2, 2, w - 4, h - 4);
});

export const rejilla = () => mat('rejilla', () => new THREE.MeshStandardMaterial({map: texRejilla(), roughness: 0.6, metalness: 0.5, vertexColors: true}));

/** Desgaste de pintura: motas de barro, arañazos claros y chorretones (se multiplica por el color). */
export const texDesgaste = () => lienzo('desgaste', 512, 512, (c, w, h) => {
  const r = azar(71);
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) {
    const x = r() * w;
    const y = r() * h;
    const rad = 0.6 + r() * r() * 3.5;
    c.fillStyle = `rgba(${110 + r() * 30 | 0},${85 + r() * 25 | 0},${60 + r() * 20 | 0},${0.06 + r() * 0.16})`;
    c.beginPath();
    c.arc(x, y, rad, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = 'rgba(70,60,50,0.07)';
  for (let i = 0; i < 60; i++) {
    const x = r() * w;
    c.lineWidth = 1 + r() * 3;
    c.beginPath();
    c.moveTo(x, r() * h * 0.5);
    c.lineTo(x + (r() - 0.5) * 6, h);
    c.stroke();
  }
  c.strokeStyle = 'rgba(255,255,255,0.3)';
  c.lineWidth = 1;
  for (let i = 0; i < 60; i++) {
    const x = r() * w;
    const y = r() * h;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + (r() - 0.5) * 30, y + (r() - 0.5) * 8);
    c.stroke();
  }
});

/** Pintura de maquinaria: barniz, desgaste en el color y en la rugosidad. */
export const pinturaMaquina = (color: string, desgaste = true) => mat(`pm${color}|${desgaste}`, () => new THREE.MeshPhysicalMaterial({
  color, map: desgaste ? texDesgaste() : null, roughness: 0.42, metalness: 0.12, clearcoat: 0.55, clearcoatRoughness: 0.3,
  vertexColors: true}));

export const vidrioCabina = () => mat('vidrioCabina', () => new THREE.MeshPhysicalMaterial({color: '#25343E', roughness: 0.04, metalness: 0.1,
  transparent: true, opacity: 0.62, clearcoat: 1, envMapIntensity: 1.6, vertexColors: true}));

/**
 * Barro y polvo en el color de vértice: pardo junto al suelo, limpio a partir de `limpio` metros (z local, que en
 * estas piezas es la altura real: las geometrías se hornean en su sitio).
 */
export const ensuciar = (geo: THREE.BufferGeometry, limpio: number, semilla = 1) => {
  const r = azar(semilla);
  const p = geo.getAttribute('position');
  const polvo = new THREE.Color('#9A8263');
  const c = new Float32Array(p.count * 3);
  const k = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const t = THREE.MathUtils.smoothstep(p.getZ(i), 0.25, limpio);
    k.copy(polvo).lerp(new THREE.Color(1, 1, 1), t).multiplyScalar(0.93 + r() * 0.09);
    c[i * 3] = k.r;
    c[i * 3 + 1] = k.g;
    c[i * 3 + 2] = k.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
};

/** Caja redondeada horneada en su sitio (base en z), con barro hasta `limpio` m. */
export const cajaS = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number, limpio = 1.5,
  radio = 0.14) => poner(g, memo(`rs${w}|${l}|${h}|${z}|${limpio}|${radio}`, () => ensuciar(new RoundedBoxGeometry(w, l, h, 3,
  Math.min(w, l, h) * radio).translate(0, 0, z + h / 2), limpio, Math.round(z * 10 + h * 7))), m, x, y, 0);

/**
 * Perfil lateral (y, z) extruido a lo ancho (x), centrado en x, con bisel y normales suavizadas en los cantos.
 * Es la forma de capós, carrocerías, cajas de volteo y plataformas de corte.
 */
export const perfil = (clave: string, puntos: [number, number][], ancho: number, bisel = 0.05, limpio = 1.5) => memo(`pf${clave}`, () => {
  const s = new THREE.Shape(puntos.map(([y, z]) => new THREE.Vector2(y, z)));
  const fondo = Math.max(0.01, ancho - 2 * bisel);
  const geo = new THREE.ExtrudeGeometry(s, {depth: fondo, bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel * 0.8,
    bevelSegments: 3, curveSegments: 16});
  // (sx, sy, sz) → (x = sz, y = sx, z = sy): el perfil queda en el plano y-z y se extruye a lo largo de x.
  geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)).translate(-fondo / 2, 0, 0);
  return ensuciar(toCreasedNormals(geo, 0.6), limpio, clave.length);
});

/** Guardabarros: sector de corona (y, z) alrededor del eje (yc, zc), de θ0 a θ1 (0 = hacia delante). */
export const guardabarros = (clave: string, yc: number, zc: number, r: number, grosor: number, ancho: number, t0: number, t1: number) => {
  const pts: [number, number][] = [];
  const n = 18;
  for (let i = 0; i <= n; i++) {
    const t = t0 + (t1 - t0) * (i / n);
    pts.push([yc + Math.cos(t) * (r + grosor), zc + Math.sin(t) * (r + grosor)]);
  }
  for (let i = n; i >= 0; i--) {
    const t = t0 + (t1 - t0) * (i / n);
    pts.push([yc + Math.cos(t) * r, zc + Math.sin(t) * r]);
  }
  return perfil(clave, pts, ancho, Math.min(0.03, grosor * 0.3), 0.8);
};

/** Neumático de revolución (eje x) con flancos redondeados; la v de la textura recorre flanco-banda-flanco. */
const geoNeumatico = (R: number, ancho: number, ri: number) => memo(`neu${R}|${ancho}|${ri}`, () => {
  const w = ancho / 2;
  const k = Math.min(0.2 * R, ancho * 0.32);
  const pts: [number, number, number][] = [[ri, -w * 0.9, 0], [R - k, -w, 0.2], [R - k * 0.35, -w * 0.94, 0.27], [R - k * 0.05, -w * 0.78, 0.31],
    [R, -w * 0.55, 0.36], [R, 0, 0.5], [R, w * 0.55, 0.64], [R - k * 0.05, w * 0.78, 0.69], [R - k * 0.35, w * 0.94, 0.73], [R - k, w, 0.8],
    [ri, w * 0.9, 1]];
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 56);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, pts[i % pts.length][2]);
  return conAO(g.rotateZ(Math.PI / 2), false);
});

/** Rueda completa: neumático con tacos, llanta de color con disco embutido, buje y tuercas. Eje a lo largo de x. */
export const ruedaReal = (g: THREE.Object3D, R: number, ancho: number, fraccionLlanta: number, x: number, y: number, z: number, colorLlanta: string) => {
  const ri = R * fraccionLlanta;
  const lado = Math.sign(x) || 1;
  const vueltas = Math.max(2, Math.round(R * 2));
  const goma = mat(`neum${vueltas}`, () => {
    const t = texNeumatico().clone();
    t.repeat.set(vueltas, 1);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({map: t, bumpMap: t, bumpScale: 6, roughness: 0.9, vertexColors: true});
  });
  const llanta = mat(`llanta${colorLlanta}`, () => new THREE.MeshPhysicalMaterial({color: colorLlanta, roughness: 0.4, metalness: 0.3,
    clearcoat: 0.4, vertexColors: true, side: THREE.DoubleSide}));
  const r = new THREE.Group();
  r.position.set(x, y, z);
  g.add(r);
  poner(r, geoNeumatico(R, ancho, ri), goma);
  poner(r, memo(`aro${ri}|${ancho}`, () => conAO(new THREE.CylinderGeometry(ri, ri, ancho * 0.88, 40, 1, true).rotateZ(Math.PI / 2), false)), llanta);
  // Disco embutido (cónico) en la cara exterior.
  const disco = poner(r, memo(`disco${ri}`, () => conAO(new THREE.LatheGeometry([[ri * 0.98, 0], [ri * 0.9, -0.02 * ri], [ri * 0.55, -0.16 * ri],
    [ri * 0.3, -0.18 * ri], [0.001, -0.18 * ri]].map(([a, b]) => new THREE.Vector2(a, b)), 40).rotateZ(-Math.PI / 2), false)), llanta);
  disco.position.x = lado * ancho * 0.42;
  disco.scale.x = lado;
  poner(r, geoCilX(ri * 0.24, ancho * 0.5, 16), std('#3A3C3F', 0.4, 0.7), lado * ancho * 0.22, 0, 0);
  const tuercas: number[][] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    tuercas.push([lado * ancho * 0.48, Math.cos(a) * ri * 0.17, Math.sin(a) * ri * 0.17]);
  }
  repetir(r, geoCilX(ri * 0.025, ri * 0.06, 6), std('#C9CBCD', 0.3, 0.9), tuercas);
};

/** Luz de trabajo / faro (emite un poco de día y más de noche). */
export const faro = () => luz('#FFF4D6', 1.6);
