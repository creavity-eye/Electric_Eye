// Arsenal por país · MISILES EMBLEMÁTICOS DE CADA PAÍS (segunda tanda de misiles).
// Completa src/armas-misiles.ts (Tomahawk, Kalibr, Kinzhal, DF-21D, Fateh-110, Hwasong-17/18, BrahMos, Kheibar Shekan,
// DF-26, Taurus y sus lanzadores) con los misiles que identifican a cada país en un vídeo: Shaheen-III y Babur
// (Pakistán), Agni-V y Prithvi-II (India), Neptune (Ucrania), Hsiung Feng III (Taiwán), Storm Shadow/SCALP y Exocet
// (Reino Unido y Francia), NSM (Noruega), Hyunmoo-5 (Corea del Sur), Tipo 12 mejorado (Japón), Tayfun (Turquía), la
// familia iraní (Sejjil, Emad, Fattah-1, Khorramshahr-4, Paveh), Jericho III (Israel), las fuerzas estratégicas rusas
// (Yars, Sarmat, Zircon, Kh-101), las de EE. UU. (Minuteman III en su silo, Sentinel, Dark Eagle, ATACMS, PrSM,
// JASSM-ER, Harpoon, SM-6), China (DF-17, DF-5C, YJ-21) y Corea del Norte (KN-23). Cada misil va suelto (para vuelos)
// y, cuando su lanzador es característico, también el lanzador o TEL.
//
// Medidas: las publicadas (CSIS Missile Threat, fabricante, fichas oficiales) se citan en el comentario de cada pieza;
// donde no se publican (casi todo lo iraní, norcoreano y los programas nuevos), estimación por fotografía marcada con
// «≈» y su margen. `metros` es la caja del modelo tal como se construye ([largo, ancho, alto]; en los misiles, el
// ancho y el alto incluyen alas y aletas).
//
// Ejes como src/modelos-reales.ts: x = derecha, y = adelante (morro/cabina), z = arriba. Cada pieza se normaliza a
// largo (eje y) = 1 con las medidas reales en userData.metros; los vehículos apoyan en z = 0 y los misiles se centran
// en el origen y llevan userData.vuela. Mismo acabado y mismas utilidades que src/armas-misiles.ts (copiadas aquí para
// que la familia sea autónoma): perfiles extruidos con bisel, sólidos de revolución con aros y costuras, ruedas de tacos,
// camuflaje del país proyectado en metros con relieve de paneles, oclusión y barro en el color de vértice.
import * as THREE from 'three';
import {fundirConRodaje} from './ruedas3d';
import {mergeGeometries, toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

export type Arma = {
  nombre: string;
  tipo: 'avion' | 'helicoptero' | 'blindado' | 'buque' | 'submarino' | 'misil' | 'defensa' | 'lanzador';
  origen: string;
  paises: string[];
  metros: [number, number, number];
  crear: (pais?: string) => THREE.Group;
  /** false: la pintura es la misma para todos sus usuarios (el original no lleva marcas nacionales; prueba del catálogo). */
  pintura?: false;
};

// ── Utilidades ───────────────────────────────────────────────────────────────────

/** Azar con semilla: texturas y piezas idénticas en cada carga (renders reproducibles). */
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

const geos = new Map<string, THREE.BufferGeometry>();
const memo = (k: string, f: () => THREE.BufferGeometry) => {
  let g = geos.get(k);
  if (!g) {
    g = f();
    geos.set(k, g);
  }
  return g;
};

/** Oclusión barata en el color de vértice: la base de cada volumen más oscura (o blanco si `ao` es falso). */
const conAO = (geo: THREE.BufferGeometry, ao = true, minimo = 0.66, rampa = 0) => {
  if (geo.getAttribute('color')) return geo;
  const p = geo.getAttribute('position');
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const alto = Math.max(1e-6, bb.max.z - bb.min.z);
  const r = rampa > 0 ? rampa : Math.min(alto, 3);
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = ao ? Math.min(1, (p.getZ(i) - bb.min.z) / r) : 1;
    c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = ao ? minimo + (1 - minimo) * Math.sqrt(t) : 1;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
};

/**
 * Barro y polvo en el color de vértice: pardo junto al suelo, limpio a partir de `limpio` metros (z de la geometría,
 * que en estas piezas es la altura real: se hornean en su sitio).
 */
const ensuciar = (geo: THREE.BufferGeometry, limpio: number, semilla = 1) => {
  const r = azar(semilla);
  const p = geo.getAttribute('position');
  const polvo = new THREE.Color('#8E7A5E');
  const blanco = new THREE.Color(1, 1, 1);
  const c = new Float32Array(p.count * 3);
  const k = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const t = limpio > 0 ? THREE.MathUtils.smoothstep(p.getZ(i), 0.2, limpio) : 1;
    k.copy(polvo).lerp(blanco, t).multiplyScalar(0.93 + r() * 0.08);
    c.set([k.r, k.g, k.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
};

// Materiales: nuevos por pieza (cada instancia se puede fundir sola); geometrías y texturas, compartidas.
let mats = new Map<string, THREE.Material>();
const mat = <M extends THREE.Material>(k: string, f: () => M): M => {
  let m = mats.get(k) as M | undefined;
  if (!m) {
    m = f();
    mats.set(k, m);
  }
  return m;
};
const std = (color: string, rug = 0.75, metal = 0, plano = false) =>
  mat(`s${color}|${rug}|${metal}|${plano}`, () => new THREE.MeshStandardMaterial({color, roughness: rug, metalness: metal,
    vertexColors: true, flatShading: plano}));
const luz = (color: string, intensidad = 1.6) => mat(`l${color}|${intensidad}`, () => {
  const m = new THREE.MeshStandardMaterial({color, emissive: color, emissiveIntensity: intensidad * 0.45, roughness: 0.3,
    vertexColors: true});
  m.userData.luzDia = intensidad * 0.45;
  m.userData.luzNoche = intensidad;
  return m;
});
const vidrio = () => mat('vidrio', () => new THREE.MeshPhysicalMaterial({color: '#202B33', roughness: 0.05, metalness: 0.2,
  clearcoat: 1, envMapIntensity: 1.8, vertexColors: true}));
const goma = () => std('#1E1F21', 0.92);
const oscuro = () => std('#26282A', 0.6, 0.35);
const acero = () => std('#8A8F93', 0.35, 0.8);
const cromo = () => std('#C9CDD0', 0.18, 0.95);

const poner = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(conAO(geo), m);
  o.position.set(x, y, z);
  g.add(o);
  return o;
};

/** Caja con centro en (x, y) y base en z. */
const geoCaja = (w: number, l: number, h: number) => memo(`c${w}|${l}|${h}`, () => conAO(new THREE.BoxGeometry(w, l, h).translate(0, 0, h / 2)));
const caja = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number) =>
  poner(g, geoCaja(w, l, h), m, x, y, z);

/** Caja redondeada horneada en su sitio (base en z), con barro hasta `limpio` m. */
const cajaS = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number, limpio = 1.4,
  radio = 0.12) => poner(g, memo(`rs${w}|${l}|${h}|${z}|${limpio}|${radio}`, () => ensuciar(new RoundedBoxGeometry(w, l, h,
  Math.min(w, l, h) > 0.6 ? 2 : 1, Math.min(w, l, h) * radio).translate(0, 0, z + h / 2), limpio, Math.round(z * 10 + h * 7 + w * 3))), m, x, y, 0);
// (Un paso de redondeo en las cajas pequeñas y dos en las grandes: la mitad de triángulos y el mismo brillo en el canto.)

/** Losa centrada (sin hornear), para piezas giradas: parabrisas, rejillas inclinadas, paneles. */
const losa = (g: THREE.Object3D, m: THREE.Material, w: number, t: number, h: number) =>
  poner(g, memo(`lo${w}|${t}|${h}`, () => conAO(new THREE.BoxGeometry(w, t, h), false)), m);

const geoCil = (r1: number, r2: number, h: number, lados = 16) =>
  memo(`z${r1}|${r2}|${h}|${lados}`, () => conAO(new THREE.CylinderGeometry(r2, r1, h, lados).rotateX(Math.PI / 2).translate(0, 0, h / 2)));
/** Cilindro vertical con base en z. */
const cilindro = (g: THREE.Object3D, m: THREE.Material, r1: number, r2: number, h: number, x: number, y: number, z: number, lados = 16) =>
  poner(g, geoCil(r1, r2, h, lados), m, x, y, z);
/** Cilindros tumbados a lo largo de x / de y, centrados. */
const geoCilX = (r: number, largo: number, lados = 16) =>
  memo(`x${r}|${largo}|${lados}`, () => conAO(new THREE.CylinderGeometry(r, r, largo, lados).rotateZ(Math.PI / 2), false));
const geoCilY = (r: number, largo: number, lados = 16) =>
  memo(`y${r}|${largo}|${lados}`, () => conAO(new THREE.CylinderGeometry(r, r, largo, lados), false));

/** Tubo recto entre dos puntos (pistones, barandillas, antenas, cables). */
const barra = (g: THREE.Object3D, m: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r: number, lados = 8) => {
  const d = new THREE.Vector3().subVectors(b, a);
  const o = poner(g, memo(`b${r}|${lados}`, () => conAO(new THREE.CylinderGeometry(r, r, 1, lados), false)), m);
  o.position.copy(a).addScaledVector(d, 0.5);
  o.scale.y = d.length();
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return o;
};
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/**
 * Sólido de revolución a lo largo de y (misiles, contenedores, depósitos): perfil [y, radio]. La v de la textura
 * recorre el largo en proporción a los metros (las bandas y costuras caen donde se dibujan).
 */
const geoTornoY = (perfil: [number, number][], lados = 24) => memo(`ty${lados}|${JSON.stringify(perfil)}`, () => {
  const geo = new THREE.LatheGeometry(perfil.map(([y, r]) => new THREE.Vector2(Math.max(1e-4, r), y)), lados);
  const p = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const ys = perfil.map((q) => q[0]);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  for (let i = 0; i < p.count; i++) uv.setY(i, (p.getY(i) - y0) / Math.max(1e-6, y1 - y0));
  return conAO(geo, false);
});
const tornoY = (g: THREE.Object3D, m: THREE.Material, perfil: [number, number][], lados = 24, x = 0, y = 0, z = 0) =>
  poner(g, geoTornoY(perfil, lados), m, x, y, z);

/**
 * Perfil lateral (y, z) extruido a lo ancho (x), centrado en x, con bisel y normales suavizadas en los cantos: la
 * forma de cabinas, guardabarros, carenados y largueros.
 */
const perfil = (puntos: [number, number][], ancho: number, bisel = 0.05, limpio = 1.4) =>
  memo(`pf${JSON.stringify(puntos)}|${ancho}|${bisel}|${limpio}`, () => {
    const s = new THREE.Shape(puntos.map(([y, z]) => new THREE.Vector2(y, z)));
    const fondo = Math.max(0.005, ancho - 2 * bisel);
    const geo = new THREE.ExtrudeGeometry(s, {depth: fondo, bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel * 0.8,
      bevelSegments: 2, curveSegments: 12});
    // (sx, sy, sz) → (x = sz, y = sx, z = sy): el perfil queda en el plano y-z y se extruye a lo largo de x.
    geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)).translate(-fondo / 2, 0, 0);
    return ensuciar(toCreasedNormals(geo, 0.6), limpio, puntos.length * 7 + Math.round(ancho * 13));
  });

/**
 * Aleta o ala plana: planta en (radial, y) con grosor, girada `ang` alrededor del eje y (0 = hacia +x, π/2 = arriba).
 * Bordes redondeados por bisel, como en modelos-reales.
 */
const geoAleta = (puntos: [number, number][], grosor: number) => memo(`al${JSON.stringify(puntos)}|${grosor}`, () => {
  const s = new THREE.Shape(puntos.map(([a, b]) => new THREE.Vector2(a, b)));
  const e = new THREE.ExtrudeGeometry(s, {depth: grosor * 0.3, bevelEnabled: true, bevelThickness: grosor * 0.35,
    bevelSize: grosor * 0.4, bevelOffset: -grosor * 0.4, bevelSegments: 2, curveSegments: 4});
  return conAO(toCreasedNormals(e.translate(0, 0, -grosor * 0.15), 0.9), false);
});
const aleta = (g: THREE.Object3D, m: THREE.Material, puntos: [number, number][], grosor: number, ang: number, y = 0, x = 0, z = 0) => {
  const o = poner(g, geoAleta(puntos, grosor), m, x, y, z);
  o.rotation.y = -ang;
  return o;
};

// ── Texturas de lienzo (compartidas) ─────────────────────────────────────────────

const texturas = new Map<string, THREE.CanvasTexture>();
const lienzo = (clave: string, w: number, h: number, dibujar: (c: CanvasRenderingContext2D, w: number, h: number) => void, color = true) => {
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
const rgba = (hex: string, a: number) => {
  const c = new THREE.Color(hex);
  return `rgba(${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0},${a})`;
};

/** Metros por tesela del camuflaje y del relieve de paneles (proyectados en coordenadas del vehículo). */
const TESELA = 6;

/** Esquema de pintura de un ejército: color base, manchas y estilo del dibujo. */
type Esquema = {base: string; manchas: string[]; estilo: 'liso' | 'manchas' | 'pixel' | 'bandas'; cont?: string; numero?: boolean};
const OTAN: Esquema = {base: '#4C5536', manchas: ['#2A2C25', '#5A4934'], estilo: 'manchas'};
const ARENA: Esquema = {base: '#C4AE86', manchas: [], estilo: 'liso'};
const RUSO: Esquema = {base: '#535E38', manchas: ['#2E3426', '#857D5E'], estilo: 'manchas', numero: true};
const ESQUEMAS: Record<string, Esquema> = {
  // Rusia y Bielorrusia: verde ruso con manchas negras y arena (las baterías de S-400 de los desfiles), número táctico.
  RUS: RUSO, BLR: RUSO, ARM: RUSO, DZA: {...ARENA, base: '#B9A27A', manchas: ['#8A7556'], estilo: 'manchas'},
  // China: verde del EPL con camuflaje digital (bloques), número táctico.
  CHN: {base: '#5E6644', manchas: ['#38402E', '#8E8A68', '#262A22'], estilo: 'pixel', numero: true},
  PAK: {base: '#6A6B4A', manchas: ['#3E4532', '#998D66'], estilo: 'manchas'},
  // India: tres colores (verde, pardo, arena).
  IND: {base: '#6B6844', manchas: ['#3B432E', '#93805C'], estilo: 'manchas'},
  TUR: {base: '#59603F', manchas: ['#383E2E', '#776649'], estilo: 'manchas'},
  // EE. UU.: arena CARC 686A (despliegues en Oriente Medio y la mayoría de fotos de Patriot, THAAD y HIMARS).
  USA: {base: '#B49E78', manchas: [], estilo: 'liso'},
  // OTAN europea: verde, pardo y negro.
  DEU: OTAN, POL: OTAN, ESP: OTAN, NLD: OTAN, ROU: OTAN, GRC: OTAN, SWE: {...OTAN, manchas: ['#2A2C25', '#6F7A55']},
  EST: OTAN, LTU: OTAN, LVA: OTAN, ITA: OTAN, CHE: OTAN, GBR: OTAN,
  UKR: {base: '#4E5631', manchas: ['#30352A'], estilo: 'manchas'},
  // Japón: verde oliva con bandas pardas (Fuerzas de Autodefensa).
  JPN: {base: '#596041', manchas: ['#4A3B2C'], estilo: 'bandas'},
  // Corea del Sur: cuatro colores.
  KOR: {base: '#56603F', manchas: ['#2D3127', '#6A5640', '#958E6C'], estilo: 'manchas'},
  TWN: {base: '#56603E', manchas: ['#2C3226', '#86805D'], estilo: 'manchas'},
  // Israel: «gris Sinaí», el caqui grisáceo de toda su artillería.
  ISR: {base: '#857F62', manchas: [], estilo: 'liso'},
  // Golfo: arena lisa.
  SAU: ARENA, ARE: ARENA, QAT: ARENA, KWT: ARENA, EGY: ARENA, BHR: ARENA,
  // Irán (CGRI): arena con manchas pardas y verdosas.
  IRN: {base: '#B5A078', manchas: ['#7B6748', '#8C8862'], estilo: 'manchas'},
  // Corea del Norte: verde oliva liso.
  PRK: {base: '#4B5534', manchas: [], estilo: 'liso', numero: true},
  AUS: {base: '#4F5839', manchas: ['#2A2C25', '#674E35'], estilo: 'manchas'},
  SGP: {base: '#4C5739', manchas: ['#2C3027', '#6D7A4E'], estilo: 'manchas'},
  MAR: ARENA,
  // Añadidos de esta familia: Francia (verde OTAN), Noruega, Omán y Grecia (para los usuarios del Exocet y del NSM).
  FRA: {base: '#56603F', manchas: ['#2D3127', '#6A5640'], estilo: 'manchas'}, NOR: OTAN, CAN: OTAN, NZL: OTAN, DNK: OTAN, BEL: OTAN,
  OMN: ARENA, BRA: OTAN, IDN: OTAN, MYS: OTAN, CHL: OTAN, PER: OTAN, ARG: OTAN, PHL: OTAN,
};
let esquema: Esquema = OTAN;
let paisActual = 'USA';

/** Camuflaje del esquema: manchas orgánicas (con continuidad en los bordes de la tesela), bloques o bandas. */
const texCamuflaje = (e: Esquema) => lienzo(`camo|${e.base}|${e.manchas.join()}|${e.estilo}`, 1024, 1024, (c, w, h) => {
  const r = azar(e.base.charCodeAt(1) * 31 + e.manchas.length);
  c.fillStyle = e.base;
  c.fillRect(0, 0, w, h);
  const envolver = (dibujo: (dx: number, dy: number) => void) => {
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) dibujo(dx, dy);
  };
  if (e.estilo === 'manchas' || e.estilo === 'bandas') {
    e.manchas.forEach((col, k) => {
      const n = e.estilo === 'bandas' ? 7 : 11 - k * 2;
      for (let i = 0; i < n; i++) {
        const cx = r() * w;
        const cy = r() * h;
        const rx = (e.estilo === 'bandas' ? 260 : 110) * (0.6 + r() * 0.8);
        const ry = (e.estilo === 'bandas' ? 45 : 70) * (0.6 + r() * 0.7);
        const giro = e.estilo === 'bandas' ? -0.5 + r() * 0.3 : r() * Math.PI;
        const lados = 9;
        const radios = Array.from({length: lados}, () => 0.65 + r() * 0.5);
        c.fillStyle = col;
        envolver((dx, dy) => {
          c.beginPath();
          for (let j = 0; j <= lados; j++) {
            const a = (j % lados) / lados * Math.PI * 2;
            const a2 = ((j + 0.5) % lados) / lados * Math.PI * 2;
            const px = (q: number, rr: number) => cx + dx + Math.cos(q) * rx * rr * Math.cos(giro) - Math.sin(q) * ry * rr * Math.sin(giro);
            const py = (q: number, rr: number) => cy + dy + Math.cos(q) * rx * rr * Math.sin(giro) + Math.sin(q) * ry * rr * Math.cos(giro);
            if (j === 0) c.moveTo(px(a, radios[0]), py(a, radios[0]));
            else c.quadraticCurveTo(px(a2 - Math.PI / lados, radios[j - 1] * 1.15), py(a2 - Math.PI / lados, radios[j - 1] * 1.15),
              px(a, radios[j % lados]), py(a, radios[j % lados]));
          }
          c.fill();
        });
      }
    });
  } else if (e.estilo === 'pixel') {
    // Camuflaje digital: racimos de bloques de 16 px.
    const b = 16;
    e.manchas.forEach((col, k) => {
      c.fillStyle = col;
      for (let i = 0; i < 26 - k * 6; i++) {
        let x = Math.floor(r() * w / b) * b;
        let y = Math.floor(r() * h / b) * b;
        for (let j = 0; j < 40; j++) {
          envolver((dx, dy) => c.fillRect(x + dx, y + dy, b, b));
          x += (Math.floor(r() * 3) - 1) * b;
          y += (Math.floor(r() * 3) - 1) * b;
        }
      }
    });
  }
  // Desgaste: motas, polvo y arañazos claros (como texDesgaste de los vehículos civiles).
  for (let i = 0; i < 2200; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(255,248,230,${r() * 0.05})` : `rgba(60,48,32,${r() * 0.07})`;
    const s = 1 + r() * r() * 6;
    c.fillRect(r() * w, r() * h, s, s);
  }
  c.strokeStyle = 'rgba(255,250,235,0.12)';
  for (let i = 0; i < 80; i++) {
    const x = r() * w;
    const y = r() * h;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + (r() - 0.5) * 40, y + (r() - 0.5) * 10);
    c.stroke();
  }
  c.strokeStyle = 'rgba(70,58,40,0.06)';
  for (let i = 0; i < 70; i++) {
    const x = r() * w;
    c.lineWidth = 2 + r() * 5;
    c.beginPath();
    c.moveTo(x, r() * h);
    c.lineTo(x + (r() - 0.5) * 8, r() * h);
    c.stroke();
  }
});

/** Relieve de chapa: juntas de paneles en rejilla irregular y filas de remaches (gris medio = plano). */
const texPaneles = () => lienzo('paneles', 512, 512, (c, w, h) => {
  const r = azar(91);
  c.fillStyle = '#808080';
  c.fillRect(0, 0, w, h);
  const xs = [0, 92, 210, 300, 404];
  const ys = [0, 70, 180, 260, 350, 440];
  c.strokeStyle = '#4A4A4A';
  c.lineWidth = 2.5;
  for (const x of xs) {
    c.beginPath();
    c.moveTo(x + 0.5, 0);
    c.lineTo(x + 0.5, h);
    c.stroke();
  }
  for (const y of ys) {
    c.beginPath();
    c.moveTo(0, y + 0.5);
    c.lineTo(w, y + 0.5);
    c.stroke();
  }
  // Remaches junto a algunas juntas.
  c.fillStyle = '#B0B0B0';
  for (const x of xs) {
    if (r() < 0.4) continue;
    for (let y = 6; y < h; y += 14) {
      c.beginPath();
      c.arc(x + 6, y, 1.8, 0, Math.PI * 2);
      c.fill();
    }
  }
  for (const y of ys) {
    if (r() < 0.5) continue;
    for (let x = 6; x < w; x += 14) {
      c.beginPath();
      c.arc(x, y + 6, 1.8, 0, Math.PI * 2);
      c.fill();
    }
  }
  for (let i = 0; i < 14; i++) {
    c.fillStyle = '#6C6C6C';
    c.fillRect(r() * w, r() * h, 18 + r() * 30, 3);
  }
}, false);

/** Pintura del vehículo: camuflaje del país, barniz militar mate, relieve de paneles. Proyección en metros. */
const camo = () => mat('camo', () => {
  const m = new THREE.MeshPhysicalMaterial({map: texCamuflaje(esquema), bumpMap: texPaneles(), bumpScale: 0.9, roughness: 0.7,
    metalness: 0.1, clearcoat: 0.12, clearcoatRoughness: 0.6, vertexColors: true});
  m.userData.triplanar = TESELA;
  return m;
});
/** Pintura lisa con relieve de paneles (contenedores, módulos), proyectada en metros como el camuflaje. */
const lisa = (color: string, rug = 0.62) => mat(`lisa${color}|${rug}`, () => {
  const m = new THREE.MeshPhysicalMaterial({color, bumpMap: texPaneles(), bumpScale: 0.7, roughness: rug, metalness: 0.12,
    clearcoat: 0.15, clearcoatRoughness: 0.5, vertexColors: true});
  m.userData.triplanar = TESELA;
  return m;
});
/** Color de los contenedores de misiles: el del esquema o el base. */
const pinturaContenedor = () => esquema.cont ? lisa(esquema.cont) : camo();

/** Neumático militar todoterreno: banda de tacos en V (con relieve), flancos con polvo. */
const texNeumatico = () => lienzo('neumatico', 512, 128, (c, w, h) => {
  const r = azar(61);
  c.fillStyle = '#232426';
  c.fillRect(0, 0, w, h);
  for (const [a, b] of [[0, 0.28], [0.72, 1]]) {
    const g = c.createLinearGradient(0, a * h, 0, b * h);
    g.addColorStop(a === 0 ? 0 : 1, 'rgba(150,125,95,0.4)');
    g.addColorStop(a === 0 ? 1 : 0, 'rgba(150,125,95,0.05)');
    c.fillStyle = g;
    c.fillRect(0, a * h, w, (b - a) * h);
  }
  const paso = w / 8;
  for (let x = -paso; x < w + paso; x += paso) {
    for (const lado of [-1, 1]) {
      const y0 = lado < 0 ? 0.28 * h : 0.72 * h;
      const dx = lado < 0 ? 0 : paso / 2;
      c.fillStyle = '#4B4D50';
      c.beginPath();
      c.moveTo(x + dx, y0);
      c.lineTo(x + dx + paso * 0.5, 0.5 * h + lado * 0.03 * h);
      c.lineTo(x + dx + paso * 0.8, 0.5 * h + lado * 0.03 * h);
      c.lineTo(x + dx + paso * 0.3, y0);
      c.fill();
    }
  }
  for (let i = 0; i < 900; i++) {
    c.fillStyle = `rgba(150,125,95,${r() * 0.25})`;
    c.fillRect(r() * w, r() * h, 2, 2);
  }
});

/** Rejilla: lamas oscuras con brillo en el canto (radiadores, tomas de aire de los grupos electrógenos). */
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
const rejilla = () => mat('rejilla', () => new THREE.MeshStandardMaterial({map: texRejilla(), roughness: 0.6, metalness: 0.4, vertexColors: true}));

// ── Insignias: banderitas por colores y números tácticos ─────────────────────────

type Pincel = (c: CanvasRenderingContext2D, w: number, h: number) => void;
const fH = (...cols: string[]): Pincel => (c, w, h) => cols.forEach((col, i) => {
  c.fillStyle = col;
  c.fillRect(0, (h * i) / cols.length, w, h / cols.length + 1);
});
const fV = (...cols: string[]): Pincel => (c, w, h) => cols.forEach((col, i) => {
  c.fillStyle = col;
  c.fillRect((w * i) / cols.length, 0, w / cols.length + 1, h);
});
const circulo = (c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) => {
  c.fillStyle = col;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
};
const estrella = (c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) => {
  c.fillStyle = col;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / 5;
    const rr = i % 2 ? r * 0.42 : r;
    c.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
  }
  c.fill();
};
const y_ = (a: Pincel, b: Pincel): Pincel => (c, w, h) => {
  a(c, w, h);
  b(c, w, h);
};
const BANDERAS: Record<string, Pincel> = {
  USA: y_(fH('#B22234', '#FFFFFF', '#B22234', '#FFFFFF', '#B22234', '#FFFFFF', '#B22234'), (c, w, h) => {
    c.fillStyle = '#3C3B6E';
    c.fillRect(0, 0, w * 0.42, h * 0.57);
  }),
  RUS: fH('#FFFFFF', '#0039A6', '#D52B1E'), BLR: fH('#C8313E', '#C8313E', '#4AA657'), ARM: fH('#D90012', '#0033A0', '#F2A800'),
  CHN: y_(fH('#DE2910'), (c, w, h) => estrella(c, w * 0.18, h * 0.28, h * 0.16, '#FFDE00')),
  IND: y_(fH('#FF9933', '#FFFFFF', '#138808'), (c, w, h) => circulo(c, w / 2, h / 2, h * 0.11, '#000080')),
  TUR: y_(fH('#E30A17'), (c, w, h) => {
    circulo(c, w * 0.38, h / 2, h * 0.25, '#FFFFFF');
    circulo(c, w * 0.42, h / 2, h * 0.2, '#E30A17');
    estrella(c, w * 0.56, h / 2, h * 0.1, '#FFFFFF');
  }),
  DEU: fH('#000000', '#DD0000', '#FFCE00'), POL: fH('#FFFFFF', '#DC143C'), UKR: fH('#0057B7', '#FFD700'),
  ESP: fH('#AA151B', '#F1BF00', '#F1BF00', '#AA151B'), NLD: fH('#AE1C28', '#FFFFFF', '#21468B'), ROU: fV('#002B7F', '#FCD116', '#CE1126'),
  // Brasil: verde con el rombo amarillo y el círculo azul (sin la banda ni las estrellas).
  BRA: y_(fH('#009739'), (c, w, h) => {
    c.fillStyle = '#FEDD00';
    c.beginPath();
    c.moveTo(w * 0.08, h / 2); c.lineTo(w / 2, h * 0.1); c.lineTo(w * 0.92, h / 2); c.lineTo(w / 2, h * 0.9);
    c.fill();
    circulo(c, w / 2, h / 2, h * 0.22, '#012169');
  }),
  ITA: fV('#009246', '#FFFFFF', '#CE2B37'), EST: fH('#0072CE', '#000000', '#FFFFFF'), LTU: fH('#FDB913', '#006A44', '#C1272D'),
  LVA: fH('#9E3039', '#9E3039', '#FFFFFF', '#9E3039', '#9E3039'), SWE: y_(fH('#006AA7'), (c, w, h) => {
    c.fillStyle = '#FECC00';
    c.fillRect(w * 0.3, 0, w * 0.13, h);
    c.fillRect(0, h * 0.42, w, h * 0.16);
  }),
  GRC: fH('#0D5EAF', '#FFFFFF', '#0D5EAF', '#FFFFFF', '#0D5EAF', '#FFFFFF', '#0D5EAF', '#FFFFFF', '#0D5EAF'),
  CHE: y_(fH('#DA291C'), (c, w, h) => {
    c.fillStyle = '#FFFFFF';
    c.fillRect(w * 0.44, h * 0.2, w * 0.12, h * 0.6);
    c.fillRect(w * 0.3, h * 0.42, w * 0.4, h * 0.16);
  }),
  GBR: y_(fH('#012169'), (c, w, h) => {
    c.fillStyle = '#FFFFFF';
    c.fillRect(w * 0.42, 0, w * 0.16, h);
    c.fillRect(0, h * 0.38, w, h * 0.24);
    c.fillStyle = '#C8102E';
    c.fillRect(w * 0.46, 0, w * 0.08, h);
    c.fillRect(0, h * 0.44, w, h * 0.12);
  }),
  JPN: y_(fH('#FFFFFF'), (c, w, h) => circulo(c, w / 2, h / 2, h * 0.3, '#BC002D')),
  KOR: y_(fH('#FFFFFF'), (c, w, h) => {
    circulo(c, w / 2, h / 2, h * 0.25, '#003478');
    c.fillStyle = '#C60C30';
    c.beginPath();
    c.arc(w / 2, h / 2, h * 0.25, Math.PI, 0);
    c.fill();
  }),
  TWN: y_(fH('#FE0000'), (c, w, h) => {
    c.fillStyle = '#000095';
    c.fillRect(0, 0, w / 2, h / 2);
    circulo(c, w / 4, h / 4, h * 0.11, '#FFFFFF');
  }),
  ISR: y_(fH('#FFFFFF'), (c, w, h) => {
    c.fillStyle = '#0038B8';
    c.fillRect(0, h * 0.1, w, h * 0.14);
    c.fillRect(0, h * 0.76, w, h * 0.14);
    c.strokeStyle = '#0038B8';
    c.lineWidth = h * 0.04;
    for (const s of [-1, 1]) {
      c.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = s * Math.PI / 2 + (i * Math.PI * 2) / 3;
        c.lineTo(w / 2 + Math.cos(a) * h * 0.17, h / 2 + Math.sin(a) * h * 0.17);
      }
      c.closePath();
      c.stroke();
    }
  }),
  SAU: y_(fH('#006C35'), (c, w, h) => {
    c.fillStyle = '#FFFFFF';
    c.fillRect(w * 0.25, h * 0.36, w * 0.5, h * 0.08);
    c.fillRect(w * 0.25, h * 0.64, w * 0.5, h * 0.04);
  }),
  ARE: y_(fH('#00732F', '#FFFFFF', '#000000'), (c, w, h) => {
    c.fillStyle = '#FF0000';
    c.fillRect(0, 0, w * 0.25, h);
  }),
  QAT: y_(fH('#FFFFFF'), (c, w, h) => {
    c.fillStyle = '#8A1538';
    c.fillRect(w * 0.32, 0, w, h);
  }),
  KWT: y_(fH('#007A3D', '#FFFFFF', '#CE1126'), (c, w, h) => {
    c.fillStyle = '#000000';
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(w * 0.25, h / 3);
    c.lineTo(w * 0.25, (h * 2) / 3);
    c.lineTo(0, h);
    c.fill();
  }),
  EGY: fH('#CE1126', '#FFFFFF', '#000000'), BHR: y_(fH('#CE1126'), (c, w, h) => {
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, w * 0.28, h);
  }),
  IRN: y_(fH('#239F40', '#FFFFFF', '#DA0000'), (c, w, h) => circulo(c, w / 2, h / 2, h * 0.09, '#DA0000')),
  PRK: y_(fH('#024FA2', '#FFFFFF', '#ED1C27', '#ED1C27', '#ED1C27', '#ED1C27', '#FFFFFF', '#024FA2'), (c, w, h) => {
    circulo(c, w * 0.33, h / 2, h * 0.2, '#FFFFFF');
    estrella(c, w * 0.33, h / 2, h * 0.19, '#ED1C27');
  }),
  AUS: y_(fH('#012169'), (c, w, h) => {
    estrella(c, w * 0.25, h * 0.72, h * 0.13, '#FFFFFF');
    for (const [x, y] of [[0.75, 0.25], [0.65, 0.5], [0.85, 0.45], [0.75, 0.8]]) estrella(c, w * x, h * y, h * 0.07, '#FFFFFF');
  }),
  SGP: y_(fH('#EF3340', '#FFFFFF'), (c, w, h) => {
    circulo(c, w * 0.17, h * 0.25, h * 0.16, '#FFFFFF');
    circulo(c, w * 0.21, h * 0.25, h * 0.15, '#EF3340');
  }),
  PAK: y_(fH('#01411C'), (c, w, h) => {
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, w * 0.25, h);
    circulo(c, w * 0.62, h / 2, h * 0.27, '#FFFFFF');
    circulo(c, w * 0.67, h * 0.45, h * 0.24, '#01411C');
  }),
  DZA: y_(fV('#006233', '#FFFFFF'), (c, w, h) => {
    circulo(c, w / 2, h / 2, h * 0.25, '#D21034');
    circulo(c, w * 0.55, h / 2, h * 0.2, '#FFFFFF');
  }),
  MAR: y_(fH('#C1272D'), (c, w, h) => estrella(c, w / 2, h / 2, h * 0.25, '#006233')),
  FRA: fV('#002395', '#FFFFFF', '#ED2939'),
  NOR: y_(fH('#BA0C2F'), (c, w, h) => {
    c.fillStyle = '#FFFFFF';
    c.fillRect(w * 0.27, 0, w * 0.18, h);
    c.fillRect(0, h * 0.38, w, h * 0.24);
    c.fillStyle = '#00205B';
    c.fillRect(w * 0.31, 0, w * 0.1, h);
    c.fillRect(0, h * 0.44, w, h * 0.12);
  }),
};

const texBandera = (pais: string) => lienzo(`bandera|${pais}`, 96, 64, (c, w, h) => {
  (BANDERAS[pais] ?? fH('#5A5E52'))(c, w, h);
  // Calco pintado: algo apagado y con roces.
  c.fillStyle = 'rgba(120,110,90,0.14)';
  c.fillRect(0, 0, w, h);
  const r = azar(pais.charCodeAt(0) * 7 + pais.charCodeAt(2));
  for (let i = 0; i < 60; i++) {
    c.fillStyle = `rgba(90,80,60,${r() * 0.25})`;
    c.fillRect(r() * w, r() * h, 2, 2);
  }
});
/** Número táctico pintado en blanco (sin fondo): tres cifras con semilla fija por pieza. */
const texNumero = (n: string) => lienzo(`num|${n}`, 128, 64, (c, w, h) => {
  c.clearRect(0, 0, w, h);
  c.fillStyle = 'rgba(236,233,222,0.92)';
  c.font = `bold ${h * 0.86}px "DejaVu Sans Mono", "Courier New", monospace`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(n, w / 2, h * 0.54);
});
const calcoMat = (t: THREE.Texture, transparente = false) => mat(`calco|${t.uuid}`, () => new THREE.MeshStandardMaterial({map: t,
  roughness: 0.75, transparent: transparente, alphaTest: transparente ? 0.3 : 0, polygonOffset: true, polygonOffsetFactor: -2,
  vertexColors: true}));
/** Calco plano (bandera, número) orientado a una cara: '+x', '-x', '+y', '-y'. */
const calco = (g: THREE.Object3D, t: THREE.Texture, w: number, h: number, x: number, y: number, z: number, cara: '+x' | '-x' | '+y' | '-y',
  transparente = false) => {
  const geo = memo(`calco${w}|${h}|${cara}`, () => {
    const p = new THREE.PlaneGeometry(w, h).rotateX(Math.PI / 2); // de cara a -y, u a lo largo de +x, v hacia +z
    if (cara === '+x') p.rotateZ(Math.PI / 2);
    if (cara === '-x') p.rotateZ(-Math.PI / 2);
    if (cara === '+y') p.rotateZ(Math.PI);
    return conAO(p, false);
  });
  return poner(g, geo, calcoMat(t, transparente), x, y, z);
};
let semillaNumero = 1;
const numeroTactico = () => String(100 + ((semillaNumero * 7919) % 899));

// ── Rodaje: ruedas, ejes, guardabarros, bastidor ─────────────────────────────────

/** Neumático de revolución (eje x) con flancos redondeados; la v de la textura recorre flanco-banda-flanco. */
const geoNeumatico = (R: number, ancho: number, ri: number, lados: number) => memo(`neu${R}|${ancho}|${ri}|${lados}`, () => {
  const w = ancho / 2;
  const k = Math.min(0.2 * R, ancho * 0.3);
  const pts: [number, number, number][] = [[ri, -w * 0.9, 0], [R - k, -w, 0.18], [R - k * 0.3, -w * 0.92, 0.27], [R, -w * 0.6, 0.36],
    [R, w * 0.6, 0.64], [R - k * 0.3, w * 0.92, 0.73], [R - k, w, 0.82], [ri, w * 0.9, 1]];
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), lados);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, pts[i % pts.length][2]);
  return conAO(g.rotateZ(Math.PI / 2), false);
});

/**
 * Rueda militar completa: neumático de tacos, llanta del color del vehículo con disco embutido, buje con la válvula
 * del inflado centralizado y 8 tuercas. Eje a lo largo de x; el disco mira hacia fuera (signo de x).
 */
const rueda = (g: THREE.Object3D, R: number, ancho: number, x: number, y: number, z = R, lados = 22) => {
  const ri = R * 0.55;
  const lado = Math.sign(x) || 1;
  const vueltas = Math.max(3, Math.round(R * 5));
  const neu = mat(`neum${vueltas}`, () => {
    const t = texNeumatico().clone();
    t.repeat.set(vueltas, 1);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({map: t, bumpMap: t, bumpScale: 4, roughness: 0.92, vertexColors: true});
  });
  const llanta = camo();
  const r = new THREE.Group();
  r.position.set(x, y, z);
  g.add(r);
  poner(r, geoNeumatico(R, ancho, ri, lados), neu);
  poner(r, memo(`aro${ri}|${ancho}`, () => conAO(new THREE.CylinderGeometry(ri, ri, ancho * 0.86, 16, 1, true).rotateZ(Math.PI / 2), false)), oscuro());
  const disco = poner(r, memo(`disco${ri}|${lado}`, () => conAO(new THREE.LatheGeometry([[ri * 0.99, 0], [ri * 0.88, -0.03 * ri],
    [ri * 0.45, -0.2 * ri], [0.001, -0.22 * ri]].map(([a, b]) => new THREE.Vector2(a, b)), 16).rotateZ(-lado * Math.PI / 2), false)), llanta);
  disco.position.x = lado * ancho * 0.42;
  poner(r, geoCilX(ri * 0.3, ancho * 0.5, 8), llanta, lado * ancho * 0.2, 0, 0);
  poner(r, geoCilX(ri * 0.12, 0.1, 6), oscuro(), lado * ancho * 0.47, 0, 0);
  // Tuercas (una sola geometría por corona) y tubo del inflado centralizado, del buje al borde del disco.
  poner(r, memo(`tuercas${ri}`, () => conAO(mergeGeometries(Array.from({length: 8}, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return new THREE.BoxGeometry(0.05, ri * 0.07, ri * 0.07).rotateX(a).translate(0, Math.cos(a) * ri * 0.22, Math.sin(a) * ri * 0.22);
  }))!, false)), acero(), lado * ancho * 0.45, 0, 0);
  if (lados > 20) barra(r, oscuro(), V(lado * ancho * 0.5, 0, 0), V(lado * ancho * 0.44, ri * 0.15, ri * 0.75), 0.012, 4);
  return r;
};

type Tren = {ejes: number[]; R: number; ar: number; via: number; lados?: number};
/**
 * Ejes con ruedas, diferenciales y guardabarros por grupos de ejes (los que van juntos comparten guardabarros, con su
 * faldón de goma detrás). `sinGuardabarros`: ejes cubiertos por la plataforma o por la cabina.
 */
const tren = (g: THREE.Object3D, t: Tren, sinGuardabarros: number[] = []) => {
  const {R, ar, via} = t;
  for (const y of t.ejes) {
    poner(g, geoCilX(0.1, via * 2 - ar * 0.6, 10), oscuro(), 0, y, R);
    caja(g, oscuro(), 0.5, 0.5, 0.42, 0, y, R - 0.24);
    for (const s of [-1, 1]) rueda(g, R, ar, s * via, y, R, t.lados);
  }
  // Grupos de ejes juntos (sin los que cubre la cabina o la plataforma).
  const ys = t.ejes.filter((y) => !sinGuardabarros.includes(y)).sort((a, b) => b - a);
  const grupos: number[][] = [];
  for (const y of ys) {
    const ult = grupos[grupos.length - 1];
    if (ult && ult[ult.length - 1] - y < 2 * R + 0.5) ult.push(y);
    else grupos.push([y]);
  }
  for (const gr of grupos) {
    const yA = gr[0] + R + 0.2;
    const yB = gr[gr.length - 1] - R - 0.2;
    const zt = 2 * R + 0.12;
    const zl = R + 0.25;
    const e = 0.05;
    const pts: [number, number][] = [[yA + 0.12, zl], [yA - 0.2, zt], [yB + 0.2, zt], [yB - 0.12, zl], [yB - 0.12 + e, zl - 0.02],
      [yB + 0.2 + e * 0.5, zt - e], [yA - 0.2 - e * 0.5, zt - e], [yA + 0.12 - e, zl - 0.02]];
    for (const s of [-1, 1]) {
      poner(g, perfil(pts, ar + 0.2, 0.02, 0), camo(), s * via, 0, 0);
      caja(g, goma(), ar + 0.1, 0.03, 0.45, s * via, yB - 0.1, zl - 0.45);
    }
  }
};

/** Bastidor: dos largueros con travesaños vistos por debajo. */
const bastidor = (g: THREE.Object3D, y0: number, y1: number, z: number, sep = 0.5, alto = 0.32) => {
  for (const s of [-1, 1]) cajaS(g, oscuro(), 0.16, y1 - y0, alto, s * sep, (y0 + y1) / 2, z, 1.0, 0.1);
  for (let y = y0 + 0.4; y < y1; y += 1.6) caja(g, oscuro(), sep * 2, 0.12, alto * 0.7, 0, y, z + 0.05);
};

/** Gato estabilizador desplegado: cuerpo, vástago cromado y zapata en el suelo. */
const gato = (g: THREE.Object3D, x: number, y: number, zArriba: number, brazo = 0) => {
  if (brazo) {
    cajaS(g, camo(), Math.abs(brazo) + 0.2, 0.26, 0.24, x - brazo / 2, y, zArriba - 0.1, 0, 0.15);
  }
  cajaS(g, camo(), 0.24, 0.24, 0.55, x, y, zArriba - 0.55, 0, 0.15);
  poner(g, geoCil(0.07, 0.07, zArriba - 0.6, 10), cromo(), x, y, 0.12);
  cilindro(g, oscuro(), 0.32, 0.26, 0.12, x, y, 0, 16);
};

/** Pistón hidráulico entre dos puntos: camisa pintada y vástago cromado. */
const piston = (g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number) => {
  const m = a.clone().lerp(b, 0.55);
  barra(g, camo(), a, m, r, 10);
  barra(g, cromo(), m.clone().lerp(a, 0.05), b, r * 0.6, 10);
  barra(g, oscuro(), a.clone().lerp(b, -0.02), a.clone().lerp(b, 0.04), r * 1.3, 10);
};

// ── Cabinas ──────────────────────────────────────────────────────────────────────

type Cab = {
  x?: number; yF: number; largo: number; ancho: number; z0: number; alto: number;
  hMorro: number; // altura del frontal vertical (rejilla) desde z0
  ret: number; // retranqueo de la base del parabrisas respecto al frente
  incl: number; // inclinación del parabrisas (metros hacia atrás de abajo arriba)
  arco?: [number, number, number]; // paso de rueda [y, z del eje, radio]
  panos?: number; // hojas del parabrisas
  rejilla?: boolean; faros?: boolean; filas?: number; // filas de puertas (cabinas dobles)
  blindada?: boolean; // ventanillas pequeñas
};

/**
 * Cabina militar: perfil lateral extruido (frontal, capó corto, parabrisas inclinado, techo con canto redondeado y
 * paso de rueda), parabrisas de una o dos hojas con limpiaparabrisas, ventanillas laterales que siguen la inclinación,
 * juntas de puertas, manillas, estribos, retrovisores, faros en el parachoques, rejilla, antena y bandera en la puerta.
 */
const cabina = (g: THREE.Object3D, c: Cab) => {
  const x = c.x ?? 0;
  const yR = c.yF - c.largo;
  const zT = c.z0 + c.alto;
  const zD = c.z0 + c.hMorro;
  const yD = c.yF - c.ret;
  const yE = yD - c.incl;
  const zE = zT - 0.14;
  const pts: [number, number][] = [[yR, c.z0 + 0.25], [yR + 0.12, c.z0]];
  if (c.arco) {
    const [yc, zc, ra] = c.arco;
    const t0 = Math.asin(THREE.MathUtils.clamp((c.z0 - zc) / ra, -1, 1));
    const yIni = yc - ra * Math.cos(t0);
    const yFin = yc + ra * Math.cos(t0);
    if (yIni > yR + 0.15) pts.push([yIni, c.z0]);
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const t = Math.PI - t0 - (Math.PI - 2 * t0) * (i / n);
      const py = yc + ra * Math.cos(t);
      if (py > yR + 0.15 && py < c.yF - 0.1) pts.push([py, zc + ra * Math.sin(t)]);
    }
    if (yFin < c.yF - 0.1) pts.push([yFin, c.z0]);
  }
  pts.push([c.yF - 0.06, c.z0], [c.yF, c.z0 + 0.06], [c.yF, zD - 0.05], [c.yF - 0.05, zD], [yD, zD + 0.04], [yE, zE],
    [yE - 0.16, zT], [yR + 0.1, zT], [yR, zT - 0.1]);
  const cuerpo = camo();
  poner(g, perfil(pts, c.ancho, 0.07, 1.6), cuerpo, x, 0, 0);
  // El bisel ensancha el contorno del perfil 0,056 m: lo que va pegado al frontal o al parabrisas se adelanta eso.
  const fuera = 0.07 * 0.8 + 0.006;
  // Parabrisas: hojas sobre el plano inclinado, con su marco (la pintura asoma entre las hojas).
  const dy = yE - yD;
  const dz = zE - (zD + 0.04);
  const L = Math.hypot(dy, dz);
  const ang = Math.atan2(-dy, dz);
  const nY = dz / L;
  const nZ = -dy / L;
  const panos = c.panos ?? 2;
  const util = c.ancho - 0.26;
  const wp = (util - 0.08 * (panos - 1)) / panos;
  const hp = (c.blindada ? 0.7 : 0.84) * L;
  for (let i = 0; i < panos; i++) {
    const px = x - util / 2 + wp / 2 + i * (wp + 0.08);
    const o = losa(g, vidrio(), wp, 0.03, hp);
    o.position.set(px, (yD + yE) / 2 + nY * fuera, (zD + 0.04 + zE) / 2 + nZ * fuera);
    o.rotation.x = ang;
    // Limpiaparabrisas.
    const base = V(px - wp * 0.1, yD + nY * (fuera + 0.02) - dy * 0.08, zD + 0.04 + nZ * (fuera + 0.02) + dz * 0.08);
    barra(g, oscuro(), base, base.clone().add(V(wp * 0.3, dy * 0.55, dz * 0.55)), 0.008, 4);
  }
  // Ventanillas laterales (una por fila de puertas) y juntas de puertas.
  const yAt = (z: number) => yD + ((z - zD - 0.04) / dz) * dy;
  const zw0 = zD + 0.12;
  const zw1 = zT - (c.blindada ? 0.3 : 0.2);
  const filas = c.filas ?? 1;
  const largoPuerta = Math.min(1.05, (c.largo - c.ret - c.incl - 0.25) / filas);
  for (const s of [-1, 1]) {
    const xc = x + s * (c.ancho / 2 + 0.004);
    for (let f = 0; f < filas; f++) {
      const y1 = yAt(zw0) - 0.14 - f * (largoPuerta + 0.06);
      const y0 = y1 - largoPuerta * (c.blindada ? 0.5 : 0.78);
      const pv: [number, number][] = f === 0
        ? [[y0, zw0], [y1, zw0], [yAt(zw1) - 0.14, zw1], [y0, zw1]]
        : [[y0, zw0], [y1, zw0], [y1, zw1], [y0, zw1]];
      poner(g, perfil(pv, 0.02, 0, 0), vidrio(), xc, 0, 0);
      // Junta trasera de la puerta, manilla y estribo.
      const yJ = y1 - largoPuerta;
      caja(g, oscuro(), 0.014, 0.025, zw1 - c.z0 - 0.1, xc, yJ, c.z0 + 0.08);
      caja(g, acero(), 0.03, 0.14, 0.035, xc + s * 0.01, yJ + 0.2, zw0 - 0.18);
      caja(g, oscuro(), 0.3, 0.5, 0.05, x + s * (c.ancho / 2 - 0.1), (yJ + y1) / 2, c.z0 - 0.38);
      caja(g, oscuro(), 0.3, 0.5, 0.05, x + s * (c.ancho / 2 - 0.1), (yJ + y1) / 2, c.z0 - 0.75);
      // Bandera en la primera puerta; número táctico debajo en los ejércitos que lo pintan.
      if (f === 0) {
        calco(g, texBandera(paisActual), 0.33, 0.22, xc + s * 0.006, (yJ + y1) / 2 + 0.05, zw0 - 0.35, s > 0 ? '+x' : '-x');
        if (esquema.numero) calco(g, texNumero(numeroTactico()), 0.5, 0.25, xc + s * 0.006, (yJ + y1) / 2 + 0.05, zw0 - 0.68,
          s > 0 ? '+x' : '-x', true);
      }
    }
    caja(g, oscuro(), 0.014, 0.025, zw1 - c.z0 - 0.1, xc, yAt(zw0) - 0.07, c.z0 + 0.08);
    // Retrovisor con brazo.
    const a = V(x + s * (c.ancho / 2), yAt(zw1) - 0.05, zw1 - 0.1);
    const b = V(x + s * (c.ancho / 2 + 0.32), yAt(zw1) + 0.12, zw1 - 0.05);
    barra(g, oscuro(), a, b, 0.018, 5);
    barra(g, oscuro(), b, b.clone().add(V(0, 0, -0.3)), 0.016, 5);
    const esp = caja(g, oscuro(), 0.06, 0.1, 0.32, b.x + s * 0.03, b.y, b.z - 0.34);
    esp.rotation.z = s * 0.2;
  }
  // Frontal: parachoques, faros con aro, rejilla, luces de gálibo.
  cajaS(g, oscuro(), c.ancho + 0.06, 0.26, 0.3, x, c.yF + 0.1, c.z0 - 0.12, 1.0, 0.2);
  const yFr = c.yF + fuera;
  if (c.faros !== false) for (const s of [-1, 1]) {
    poner(g, geoCilY(0.12, 0.08, 14), oscuro(), x + s * (c.ancho / 2 - 0.3), yFr, c.z0 + 0.38);
    poner(g, geoCilY(0.085, 0.08, 14), luz('#FFF2D0'), x + s * (c.ancho / 2 - 0.3), yFr + 0.02, c.z0 + 0.38);
    poner(g, geoCilY(0.04, 0.05, 8), luz('#FFB04A'), x + s * (c.ancho / 2 - 0.1), yFr, c.z0 + 0.38);
  }
  if (c.rejilla !== false) {
    const wr = Math.min(1.3, c.ancho * 0.5);
    caja(g, rejilla(), wr, 0.04, c.hMorro * 0.5, x, yFr - 0.015, c.z0 + c.hMorro * 0.28);
    caja(g, oscuro(), wr + 0.08, 0.05, 0.05, x, yFr - 0.01, c.z0 + c.hMorro * 0.78);
  }
  // Ganchos de remolque.
  for (const s of [-1, 1]) cilindro(g, oscuro(), 0.05, 0.05, 0.16, x + s * c.ancho * 0.28, c.yF + 0.18, c.z0 - 0.08, 8);
  // Techo: escotilla, antena de látigo y luces de gálibo.
  cilindro(g, camo(), 0.3, 0.28, 0.06, x - c.ancho * 0.18, yR + c.largo * 0.35, zT, 18);
  cilindro(g, oscuro(), 0.06, 0.05, 0.12, x + c.ancho / 2 - 0.15, yR + 0.25, zT, 8);
  barra(g, oscuro(), V(x + c.ancho / 2 - 0.15, yR + 0.25, zT + 0.1), V(x + c.ancho / 2 - 0.2, yR + 0.1, zT + 2.4), 0.008, 4);
  for (const s of [-1, 1]) caja(g, luz('#FFB04A', 1.2), 0.08, 0.04, 0.05, x + s * (c.ancho / 2 - 0.15), yE - 0.15, zT);
};

/** Cabina de camión táctico de la OTAN (HEMTT, FMTV, Actros) y tractora: cabina + rodaje + quinta rueda. */
type Tractora = {yF: number; ejes: number[]; R: number; ar: number; via: number; ancho: number; cab: Partial<Cab>; yQuinta?: number};
const tractora = (g: THREE.Object3D, t: Tractora) => {
  const zb = t.R + 0.15;
  const y0 = Math.min(...t.ejes) - t.R - 0.5;
  bastidor(g, y0, t.yF - 0.2, zb, 0.5);
  tren(g, {ejes: t.ejes, R: t.R, ar: t.ar, via: t.via}, [t.ejes[0]]);
  const largo = t.cab.largo ?? 2.2;
  cabina(g, {yF: t.yF, largo, ancho: t.ancho, z0: zb + 0.15, alto: 1.75, hMorro: 0.95, ret: 0.3, incl: 0.25, panos: 2,
    arco: [t.ejes[0], t.R, t.R + 0.12], ...t.cab});
  // Detrás de la cabina: depósitos de combustible y baterías a los lados, escape vertical y tomas de aire.
  const yC = t.yF - largo - 0.35;
  for (const s of [-1, 1]) {
    poner(g, geoCilY(0.3, 1.2, 18), lisa('#3B3D3A'), s * (t.ancho / 2 - 0.35), yC - 0.6, zb + 0.15);
    cajaS(g, camo(), 0.55, 0.7, 0.55, s * (t.ancho / 2 - 0.35), yC - 1.6, zb - 0.1, 1.0, 0.15);
  }
  cilindro(g, oscuro(), 0.09, 0.09, 1.9, t.ancho / 2 - 0.25, yC + 0.2, zb + 1.0, 10);
  cilindro(g, camo(), 0.22, 0.22, 0.7, -t.ancho / 2 + 0.3, yC + 0.15, zb + 1.5, 14);
  if (t.yQuinta !== undefined) {
    cilindro(g, oscuro(), 0.55, 0.55, 0.12, 0, t.yQuinta, zb + 0.32, 20);
    cajaS(g, oscuro(), 1.6, 1.4, 0.15, 0, t.yQuinta, zb + 0.2, 1.0, 0.1);
  }
  return zb;
};

// ── Contenedores y piezas de los lanzadores ──────────────────────────────────────

/** Contenedor cilíndrico de lanzamiento: a lo largo de +y desde y = 0, con aros de refuerzo y tapas abombadas. */
const contenedor = (g: THREE.Object3D, m: THREE.Material, r: number, L: number, aros = 4, x = 0, z = 0, lados = 20) => {
  const p: [number, number][] = [[0, 0.001], [0.001, r * 0.86], [0.04, r * 1.07], [0.2, r * 1.07], [0.22, r]];
  for (let i = 1; i <= aros; i++) {
    const y = (L * i) / (aros + 1);
    p.push([y - 0.09, r], [y - 0.07, r * 1.06], [y + 0.07, r * 1.06], [y + 0.09, r]);
  }
  p.push([L - 0.22, r], [L - 0.2, r * 1.07], [L - 0.04, r * 1.07], [L, r * 0.9], [L + r * 0.18, r * 0.6], [L + r * 0.24, 0.001]);
  return tornoY(g, m, p, lados, x, 0, z);
};

/** Bastidor del erector: dos vigas con travesaños y abrazaderas, en coordenadas del brazo (eje +y). */
const vigasErector = (b: THREE.Object3D, L: number, sep: number, z = 0, h = 0.25) => {
  for (const s of [-1, 1]) cajaS(b, camo(), 0.18, L, h, s * sep, L / 2, z, 0, 0.12);
  for (let y = 0.3; y < L; y += L / 5) caja(b, camo(), sep * 2, 0.14, h * 0.8, 0, y, z);
};

/** Brazo erector: grupo que gira alrededor del pivote (0, y, z); su +y local es el eje de los misiles. */
const brazo = (g: THREE.Object3D, y: number, z: number, angulo: number) => {
  const b = new THREE.Group();
  b.position.set(0, y, z);
  b.rotation.x = angulo;
  g.add(b);
  b.updateMatrix();
  return b;
};
const enBrazo = (b: THREE.Object3D, x: number, y: number, z: number) => V(x, y, z).applyMatrix4(b.matrix);

/** Caja de equipos (grupo electrógeno, armario de control) con puertas, rejillas y asideros. */
const modulo = (g: THREE.Object3D, w: number, l: number, h: number, x: number, y: number, z: number, m = camo()) => {
  cajaS(g, m, w, l, h, x, y, z, 0, 0.06);
  const nP = Math.max(1, Math.round(l / 1.1));
  for (const s of [-1, 1]) {
    for (let i = 0; i < nP; i++) {
      const yp = y - l / 2 + (l / nP) * (i + 0.5);
      caja(g, oscuro(), 0.012, 0.02, h * 0.8, x + s * (w / 2 + 0.003), yp - l / nP / 2 + 0.06, z + h * 0.1);
      caja(g, acero(), 0.03, 0.03, 0.18, x + s * (w / 2 + 0.01), yp + l / nP / 2 - 0.15, z + h * 0.45);
    }
    if (l > 1.5) caja(g, rejilla(), 0.02, 0.6, h * 0.35, x + s * (w / 2 + 0.006), y + l * 0.25, z + h * 0.5);
  }
};

/** Plataforma de carga con bordes redondeados y cantoneras. */
const plataforma = (g: THREE.Object3D, w: number, y0: number, y1: number, z: number, h = 0.22) => {
  cajaS(g, camo(), w, y1 - y0, h, 0, (y0 + y1) / 2, z, 0, 0.2);
  for (const s of [-1, 1]) caja(g, oscuro(), 0.05, y1 - y0 - 0.1, 0.06, s * (w / 2 - 0.02), (y0 + y1) / 2, z + h);
};

/** Bocas de los contenedores (PAC-3, THAAD, HIMARS): tapas frangibles en rejilla, sobre un frente plano. */
const texBocas = (cols: number, filas: number, color: string) => lienzo(`bocas|${cols}|${filas}|${color}`, 256, 256, (c, w, h) => {
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  const pw = w / cols;
  const ph = h / filas;
  for (let i = 0; i < cols; i++) for (let j = 0; j < filas; j++) {
    const cx = pw * (i + 0.5);
    const cy = ph * (j + 0.5);
    const r = Math.min(pw, ph) * 0.4;
    circulo(c, cx, cy, r * 1.08, 'rgba(0,0,0,0.35)');
    circulo(c, cx, cy, r, '#3B3E3A');
    c.strokeStyle = 'rgba(255,255,255,0.18)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(cx - r * 0.7, cy - r * 0.7);
    c.lineTo(cx + r * 0.7, cy + r * 0.7);
    c.moveTo(cx + r * 0.7, cy - r * 0.7);
    c.lineTo(cx - r * 0.7, cy + r * 0.7);
    c.stroke();
  }
  c.strokeStyle = 'rgba(0,0,0,0.4)';
  c.lineWidth = 4;
  c.strokeRect(2, 2, w - 4, h - 4);
});

// ── Misiles: texturas de cuerpo y piezas ────────────────────────────────────────

type Banda = [number, number, string]; // de y0 a y1 (metros desde la cola), color
/**
 * Cuerpo de misil: color base con bandas, costuras de los tramos, filas de remaches, rótulos de servicio sin texto
 * (rectángulos de plantilla) y, si se pide, una bandera pintada (Corea del Norte e Irán la pintan en sus misiles).
 */
const texMisil = (clave: string, L: number, base: string, bandas: Banda[], costuras: number[], bandera?: [string, number, number?]) => {
  // La bandera pintada es la del país que lo usa (la pieza se construye por país); sin dibujo de esa bandera, la de origen.
  const operador = bandera ? (BANDERAS[paisActual] ? paisActual : bandera[0]) : '';
  return lienzo(`misil|${clave}|${operador}`, 512, 1024, (c, w, h) => {
    const r = azar(clave.length * 131 + L * 7);
    const vy = (y: number) => (1 - y / L) * h;
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    // Brillo suave a lo largo (pintura satinada sin mapa de entorno).
    const gr = c.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0.05)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.05)');
    gr.addColorStop(1, 'rgba(0,0,0,0.05)');
    c.fillStyle = gr;
    c.fillRect(0, 0, w, h);
    for (const [a, b, col] of bandas) {
      c.fillStyle = col;
      c.fillRect(0, vy(b), w, vy(a) - vy(b));
    }
    for (const y of costuras) {
      c.fillStyle = 'rgba(20,20,20,0.55)';
      c.fillRect(0, vy(y) - 1, w, 2);
      c.fillStyle = 'rgba(255,255,255,0.12)';
      c.fillRect(0, vy(y) + 1, w, 1);
      c.fillStyle = 'rgba(30,30,30,0.35)';
      for (let x = 4; x < w; x += 10) c.fillRect(x, vy(y) + 5, 2, 2);
    }
    // Líneas de servicio a lo largo (pasacables) y plantillas.
    c.fillStyle = 'rgba(0,0,0,0.18)';
    c.fillRect(w * 0.5 - 3, vy(L * 0.92), 6, vy(L * 0.06) - vy(L * 0.92));
    for (let i = 0; i < 6; i++) {
      const y = L * (0.15 + r() * 0.65);
      c.fillStyle = r() < 0.5 ? 'rgba(20,20,20,0.6)' : 'rgba(240,236,220,0.65)';
      const x0 = (r() < 0.5 ? 0.2 : 0.7) * w;
      for (let j = 0; j < 3; j++) c.fillRect(x0, vy(y) + j * 9, 30 + r() * 50, 4);
    }
    if (bandera) {
      // Bandera pintada a lo largo del misil: se lee con el misil tumbado (la vaina hacia la cola, el borde superior
      // hacia arriba), así que sus franjas «horizontales» corren paralelas al eje. Tamaño en metros (alto ≈ 0,85 radios,
      // proporción 3:2) pasado a píxeles de la textura, que no tiene la misma escala a lo largo que alrededor.
      const [, y, radio] = bandera;
      const pais = operador;
      const r = radio ?? L / 26;
      const alto = Math.min(0.95, Math.max(0.16, r * 0.85));
      const pxLargo = ((alto * 1.5) / L) * h;
      const pxAlto = (alto / (2 * Math.PI * r)) * w;
      for (const u of [0.25, 0.75]) {
        c.save();
        c.translate(u * w, vy(y));
        // En la cara +x el giro de −90° deja la bandera derecha; en la −x (vista desde el otro lado) hace falta +90°.
        c.rotate(u < 0.5 ? -Math.PI / 2 : Math.PI / 2);
        c.translate(-pxLargo / 2, -pxAlto / 2);
        (BANDERAS[pais] ?? fH('#555'))(c, pxLargo, pxAlto);
        c.restore();
      }
    }
  });
};
const pinturaMisil = (t: THREE.Texture) => mat(`misil|${t.uuid}`, () => new THREE.MeshPhysicalMaterial({map: t, roughness: 0.45,
  metalness: 0.1, clearcoat: 0.35, clearcoatRoughness: 0.3, vertexColors: true}));

/** Llama o chorro: cono aditivo que se apaga hacia la punta (de modelos-reales). */
const llama = (g: THREE.Object3D, perfilLl: [number, number][], color: string) => {
  const geo = new THREE.LatheGeometry(perfilLl.map(([y, r]) => new THREE.Vector2(Math.max(1e-4, r), y)), 16);
  const pos = geo.getAttribute('position');
  const ys = perfilLl.map((p) => p[0]);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const base = new THREE.Color(color);
  const cs = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) base.clone().multiplyScalar(Math.pow((pos.getY(i) - y0) / (y1 - y0), 1.6)).toArray(cs, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(cs, 3));
  const m = mat(`llama${color}`, () => {
    const x = new THREE.MeshBasicMaterial({vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false});
    x.userData.aditivo = true;
    return x;
  });
  const o = new THREE.Mesh(geo, m);
  o.name = 'llama';
  g.add(o);
  return o;
};

/** Tobera de cohete: campana abierta oscura con boca incandescente. */
const tobera = (g: THREE.Object3D, rBoca: number, largo: number, x = 0, y = 0, z = 0) => {
  tornoY(g, std('#2E2F31', 0.45, 0.7), [[-largo, rBoca], [-largo * 0.55, rBoca * 0.8], [-largo * 0.1, rBoca * 0.55], [0, rBoca * 0.6]], 18, x, y, z);
  poner(g, memo(`boca${rBoca}`, () => conAO(new THREE.CircleGeometry(rBoca * 0.95, 18).rotateX(Math.PI / 2), false)), luz('#3A2A20', 0.6),
    x, y - largo * 0.6, z);
};

/** Ojiva tangente de la base y0 (radio r) a la punta y1, con la punta apenas redondeada: puntos [y, radio]. */
const ojiva = (y0: number, y1: number, r: number, n = 12): [number, number][] => {
  const L = y1 - y0;
  const rho = (r * r + L * L) / (2 * r);
  const pts: [number, number][] = [];
  for (let i = 1; i <= n; i++) {
    const x = (L * i) / n;
    pts.push([y0 + x, Math.max(0.001, Math.sqrt(Math.max(0, rho * rho - x * x)) + r - rho)]);
  }
  pts[n - 1] = [y1, 0.001];
  pts.splice(n - 1, 0, [y1 - L * 0.012, r * 0.06]);
  return pts;
};

/** Conducto de cables a lo largo del cuerpo (en el ángulo `ang` alrededor del eje y; π/2 = arriba). */
const conducto = (g: THREE.Object3D, m: THREE.Material, y0: number, y1: number, r: number, ang = Math.PI / 2, ancho = 0.07) => {
  const o = poner(g, memo(`cond${ancho}|${y1 - y0}`, () => conAO(new RoundedBoxGeometry(ancho, y1 - y0, ancho * 0.6, 1, ancho * 0.2), false)), m,
    Math.cos(ang) * r, (y0 + y1) / 2, Math.sin(ang) * r);
  o.rotation.y = -(ang - Math.PI / 2);
  return o;
};


// ── Normalización, fundido y catálogo ────────────────────────────────────────────

const ATRIBUTOS = ['position', 'normal', 'uv', 'color'];
/** Invierte el sentido de los triángulos (geometría no indexada) tras una matriz con determinante negativo. */
const invertir = (geo: THREE.BufferGeometry) => {
  for (const k of ATRIBUTOS) {
    const a = geo.getAttribute(k);
    if (!a) continue;
    for (let i = 0; i < a.count; i += 3) {
      for (let j = 0; j < a.itemSize; j++) {
        const t = a.getComponent(i + 1, j);
        a.setComponent(i + 1, j, a.getComponent(i + 2, j));
        a.setComponent(i + 2, j, t);
      }
    }
  }
};
/** Coordenadas de textura proyectadas por cara (triplanar por triángulo), en metros / tesela. */
const triplanar = (geo: THREE.BufferGeometry, tesela: number) => {
  const p = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    n.subVectors(c, b).cross(b.clone().sub(a));
    const ax = Math.abs(n.x);
    const ay = Math.abs(n.y);
    const az = Math.abs(n.z);
    for (let j = 0; j < 3; j++) {
      const x = p.getX(i + j);
      const y = p.getY(i + j);
      const z = p.getZ(i + j);
      if (ax >= ay && ax >= az) uv.setXY(i + j, y / tesela, z / tesela);
      else if (ay >= az) uv.setXY(i + j, x / tesela + 0.37, z / tesela);
      else uv.setXY(i + j, x / tesela + 0.61, y / tesela + 0.23);
    }
  }
};

/** Funde las mallas por material (una pieza de 600 mallas queda en 15–25 llamadas de dibujo). */
const fundir = (raiz: THREE.Group) => {
  raiz.updateMatrixWorld(true);
  const inv = raiz.matrixWorld.clone().invert();
  const porMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const m4 = new THREE.Matrix4();
  raiz.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const x = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    x.clearGroups();
    if (!x.getAttribute('uv')) x.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(x.getAttribute('position').count * 2), 2));
    if (!x.getAttribute('color')) conAO(x, false);
    if (!x.getAttribute('normal')) x.computeVertexNormals();
    for (const k of Object.keys(x.attributes)) if (!ATRIBUTOS.includes(k)) x.deleteAttribute(k);
    x.morphAttributes = {};
    m4.multiplyMatrices(inv, m.matrixWorld);
    x.applyMatrix4(m4);
    if (m4.determinant() < 0) invertir(x);
    const mm = m.material as THREE.Material;
    let lista = porMat.get(mm);
    if (!lista) porMat.set(mm, lista = []);
    lista.push(x);
  });
  const g = new THREE.Group();
  for (const [mm, lista] of porMat) {
    const geo = mergeGeometries(lista)!;
    const tes = mm.userData.triplanar as number | undefined;
    if (tes) triplanar(geo, tes);
    geo.computeBoundingSphere();
    const malla = new THREE.Mesh(geo, mm);
    const fina = Boolean(mm.userData.aditivo) || (mm as THREE.MeshStandardMaterial).transparent;
    malla.castShadow = !fina;
    malla.receiveShadow = !mm.userData.aditivo;
    if (mm.userData.aditivo) malla.name = 'llama';
    g.add(malla);
  }
  return g;
};

/**
 * Normaliza a largo (y) = 1. Vehículos: base en z = 0 y planta centrada. Misiles (`vuela`): centrados en el origen.
 * Guarda las medidas reales en userData.metros = [largo, ancho, alto].
 */
const normalizar = (g: THREE.Group, datos: Record<string, unknown> = {}) => {
  // Lanzadores: las ruedas y orugas quedan aparte, en sus pivotes, para girar en el mapa (src/ruedas3d.ts).
  const f = fundirConRodaje(g, fundir, datos.tipo === 'lanzador');
  const bb = new THREE.Box3();
  // La llama no cuenta para las medidas.
  for (const o of f.children) if (o.name !== 'llama') bb.expandByObject(o);
  const t = bb.getSize(new THREE.Vector3());
  const c = bb.getCenter(new THREE.Vector3());
  f.position.set(-c.x, -c.y, datos.vuela ? -c.z : -bb.min.z);
  const n = new THREE.Group();
  const esc = new THREE.Group();
  esc.scale.setScalar(1 / t.y);
  esc.add(f);
  n.add(esc);
  Object.assign(n.userData, {metros: [+t.y.toFixed(2), +t.x.toFixed(2), +t.z.toFixed(2)], ...datos});
  return n;
};

// ── Rodaje y camiones compartidos (copiados de src/armas-misiles.ts: cada familia es autónoma) ──────────────

/** MZKT-7930 (8×8, ≈ 12,7 × 3,07 m): cabina ancha de una pieza con la «nariz» del capó corto. */
const mzkt7930 = (g: THREE.Object3D) => {
  const R = 0.72;
  const ejes = [4.35, 2.65, -1.0, -2.7];
  bastidor(g, -6.2, 5.9, 0.92, 0.55);
  tren(g, {ejes, R, ar: 0.56, via: 1.22}, [4.35]);
  cabina(g, {yF: 6.3, largo: 2.85, ancho: 3.0, z0: 1.0, alto: 1.95, hMorro: 0.85, ret: 0.55, incl: 0.4, panos: 2, filas: 1,
    arco: [4.35, R, R + 0.1]});
  // Capó corto inclinado entre los faros (la «nariz» del MZKT).
  poner(g, perfil([[6.3, 1.0], [6.45, 1.05], [6.45, 1.7], [6.0, 1.95], [5.8, 1.95], [5.8, 1.0]], 1.5, 0.06, 1.4), camo(), 0, 0, 0);
  caja(g, rejilla(), 1.1, 0.04, 0.45, 0, 6.47, 1.15);
  return R;
};

type Remolque = {yF: number; yR: number; z: number; ejes: number[]; R: number; ancho: number};
/** Semirremolque: largueros con cuello sobre la quinta rueda, plataforma, ejes traseros, patas de apoyo y pilotos. */
const semirremolque = (g: THREE.Object3D, s: Remolque) => {
  const zb = s.z;
  for (const x of [-0.55, 0.55]) poner(g, perfil([[s.yR, zb - 0.45], [s.yF - 1.6, zb - 0.45], [s.yF - 1.1, zb - 0.15], [s.yF, zb - 0.15],
    [s.yF, zb], [s.yR, zb]], 0.22, 0.03, 1.2), oscuro(), x, 0, 0);
  plataforma(g, s.ancho, s.yR, s.yF, zb, 0.18);
  cilindro(g, acero(), 0.06, 0.06, 0.12, 0, s.yF - 0.9, zb - 0.27, 8);
  tren(g, {ejes: s.ejes, R: s.R, ar: 0.4, via: s.ancho / 2 - 0.3});
  for (const x of [-0.85, 0.85]) {
    cajaS(g, camo(), 0.16, 0.16, 0.7, x, s.yF - 2.4, zb - 0.72, 0, 0.1);
    cajaS(g, oscuro(), 0.3, 0.3, 0.05, x, s.yF - 2.4, zb - 0.78, 0, 0.1);
  }
  for (const x of [-1, 1]) {
    caja(g, luz('#B3261E', 1.0), 0.18, 0.04, 0.1, x * (s.ancho / 2 - 0.2), s.yR - 0.02, zb - 0.15);
    caja(g, oscuro(), 0.4, 0.06, 0.4, x * (s.ancho / 2 - 0.25), s.yR + 0.05, zb - 0.6);
  }
};

/** M983 HEMTT: tractora 8×8 de 2,44 m de ancho con cabina avanzada de frente alto. Devuelve la altura del bastidor. */
const hemtt = (g: THREE.Object3D, yF: number, ejes: number[], yQuinta?: number) => tractora(g, {yF, ejes, R: 0.62, ar: 0.42, via: 0.98,
  ancho: 2.44, yQuinta, cab: {largo: 2.3, alto: 1.95, hMorro: 1.1, ret: 0.42, incl: 0.32, panos: 2}});


/** Camión táctico de cabina adelantada de 6×6 (Irán, Israel): cabina plana alta, parabrisas de dos hojas y visera. */
const camionCabover = (g: THREE.Object3D, yF: number, ejes: number[], yQuinta?: number) => {
  const zb = tractora(g, {yF, ejes, R: 0.56, ar: 0.4, via: 0.98, ancho: 2.5, yQuinta,
    cab: {largo: 2.05, alto: 1.95, hMorro: 1.0, ret: 0.06, incl: 0.14, panos: 2}});
  cajaS(g, camo(), 2.4, 0.3, 0.06, 0, yF - 0.15, zb + 2.08, 0, 0.3);
  return zb;
};

/** Abrazadera de cuna: media corona alrededor de un misil tumbado (en coordenadas del brazo, eje y). */
const abrazadera = (b: THREE.Object3D, r: number, y: number, ancho = 0.25) => {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI + (Math.PI * i) / 12;
    pts.push([Math.cos(a) * (r + 0.08), Math.sin(a) * (r + 0.08)]);
  }
  for (let i = 12; i >= 0; i--) {
    const a = Math.PI + (Math.PI * i) / 12;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  // perfil() extruye en x: se gira para que la corona rodee el eje y.
  const o = poner(b, memo(`abr${r}|${ancho}`, () => {
    const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
    return conAO(new THREE.ExtrudeGeometry(s, {depth: ancho, bevelEnabled: false, curveSegments: 4}).rotateX(Math.PI / 2)
      .translate(0, ancho / 2, 0), false);
  }), camo(), 0, y, 0);
  return o;
};


// ── Ayudas de esta familia ───────────────────────────────────────────────────────

/** Cuerpo de misil de revolución con su pintura (bandas, costuras, rótulos y bandera); cola en y = 0. */
const cuerpo = (g: THREE.Object3D, clave: string, L: number, p: [number, number][], base: string, bandas: Banda[] = [],
  costuras: number[] = [], bandera?: [string, number], lados = 40) => {
  // Radio en la cota de la bandera (para pintarla con su proporción real).
  const rb = bandera ? p.reduce((m, [y, r], i) => (i && p[i - 1][0] <= bandera[1] && y >= bandera[1] ? Math.max(m, r) : m), 0) : 0;
  return tornoY(g, pinturaMisil(texMisil(clave, L, base, bandas, costuras, bandera && [bandera[0], bandera[1], rb || L / 26])), p, lados);
};

/** `n` aletas iguales repartidas alrededor del eje; la primera en el ángulo `a0` (π/4 = en X, 0 = en +). */
const aletas = (g: THREE.Object3D, m: THREE.Material, n: number, pts: [number, number][], grosor: number, a0 = Math.PI / 4) => {
  for (let k = 0; k < n; k++) aleta(g, m, pts, grosor, a0 + (k * 2 * Math.PI) / n);
};

/** Faldón o aro de refuerzo en relieve alrededor del cuerpo. */
const aro = (g: THREE.Object3D, m: THREE.Material, y: number, r: number, ancho = 0.12) =>
  tornoY(g, m, [[y - ancho / 2, r * 0.99], [y - ancho / 2 + 0.015, r * 1.02], [y + ancho / 2 - 0.015, r * 1.02], [y + ancho / 2, r * 0.99]], 36);

/** Chorro del motor detrás de la tobera: llama exterior anaranjada y núcleo claro. */
const chorro = (g: THREE.Object3D, r: number, largo: number, y0 = -0.15, x = 0, z = 0) => {
  const c = new THREE.Group();
  c.position.set(x, y0, z);
  g.add(c);
  llama(c, [[-largo, 0], [-largo * 0.48, r * 1.45], [0, r]], '#FF7A28');
  llama(c, [[-largo * 0.52, 0], [-largo * 0.25, r * 0.75], [0, r * 0.82]], '#FFE6B0');
};

/** Toma de aire ventral de los misiles de crucero (carenado en perfil). */
const tomaVentral = (g: THREE.Object3D, m: THREE.Material, y0: number, largo: number, r: number, ancho: number) => {
  poner(g, perfil([[y0, -r * 0.6], [y0 + largo * 0.35, -r - 0.09], [y0 + largo, -r - 0.09], [y0 + largo, -r * 0.6]], ancho, 0.02, 0), m);
  poner(g, memo(`bocaToma${ancho}`, () => conAO(new THREE.PlaneGeometry(ancho * 0.8, 0.07).rotateX(Math.PI / 2).rotateZ(Math.PI), false)),
    std('#121314', 0.9), 0, y0 + largo + 0.002, -r - 0.05);
};

/** Misil suelto (en vuelo): centrado en el origen, con userData.vuela. */
const suelto = (f: (g: THREE.Group) => void) => () => {
  const g = new THREE.Group();
  f(g);
  return normalizar(g, {tipo: 'misil', vuela: true});
};

/**
 * Cuerpo facetado de sección poligonal achatada (misiles furtivos: Storm Shadow, JASSM, Kh-101, NSM): torno de pocas
 * caras girado para que una cara quede abajo y escalado a lo ancho (sx) y a lo alto (sz).
 */
const facetado = (g: THREE.Object3D, m: THREE.Material, p: [number, number][], lados: number, sx: number, sz: number, z = 0) => {
  const s = new THREE.Group();
  s.scale.set(sx, 1, sz);
  s.position.z = z;
  g.add(s);
  // Normales con pliegue: cada cara plana se ve plana (los cantos vivos del diseño furtivo), la proa sigue redondeada.
  const c = poner(s, memo(`tf${lados}|${JSON.stringify(p)}`, () => toCreasedNormals(geoTornoY(p, lados).clone(), 0.5)), m);
  c.rotation.y = Math.PI / lados;
  return c;
};

/** Ventana del buscador (infrarrojo o electroóptico) en la proa: casquete oscuro y brillante. */
const buscador = (g: THREE.Object3D, y: number, r: number, z = 0) =>
  tornoY(g, vidrio(), [[y - 0.01, r], [y + r * 0.45, r * 0.85], [y + r * 0.85, r * 0.45], [y + r, 0.001]], 20, 0, 0, z);

/**
 * Tapa frontal de un cajón de lanzamiento: panel embutido con su marco, tornillería perimetral, líneas de rotura de la
 * tapa frangible en aspa, asas y una plantilla de aviso (rectángulos sin texto).
 */
const texTapa = (color: string) => lienzo(`tapa|${color}`, 256, 256, (c, w, h) => {
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(0,0,0,0.28)';
  c.fillRect(0, 0, w, 14);
  c.fillRect(0, h - 14, w, 14);
  c.fillRect(0, 0, 14, h);
  c.fillRect(w - 14, 0, 14, h);
  c.fillStyle = 'rgba(255,255,255,0.12)';
  c.fillRect(14, 14, w - 28, 3);
  c.fillRect(14, 14, 3, h - 28);
  c.fillStyle = 'rgba(0,0,0,0.1)';
  c.fillRect(30, 30, w - 60, h - 60);
  c.fillStyle = 'rgba(25,25,25,0.75)';
  for (let k = 26; k < w - 20; k += 22) for (const [x, y] of [[k, 22], [k, h - 22], [22, k], [w - 22, k]]) {
    c.beginPath();
    c.arc(x, y, 3.2, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = 'rgba(30,30,30,0.45)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(34, 34);
  c.lineTo(w - 34, h - 34);
  c.moveTo(w - 34, 34);
  c.lineTo(34, h - 34);
  c.stroke();
  c.fillStyle = 'rgba(240,236,220,0.7)';
  for (let j = 0; j < 3; j++) c.fillRect(w * 0.3, h * 0.62 + j * 9, w * 0.4 - j * 18, 4);
});

/**
 * Cajón de lanzamiento de sección rectangular a lo largo de +y desde y = 0 (centro de la sección en z): cuerpo de chapa,
 * cercos de refuerzo, marco frontal saliente con la tapa frangible (tornillería y líneas de rotura), tapa trasera con su
 * cerco, conducto de cables por un costado y orejetas de izado en el techo.
 */
const cajon = (g: THREE.Object3D, m: THREE.Material, w: number, h: number, L: number, x = 0, z = 0, aros = 3, bocas = '#6E6B5E') => {
  cajaS(g, m, w, L, h, x, L / 2, z - h / 2, 0, 0.06);
  for (let i = 1; i <= aros; i++) caja(g, m, w + 0.05, 0.09, h + 0.05, x, (L * i) / (aros + 1), z - h / 2 - 0.025);
  // Marco frontal: cuatro largueros salientes alrededor de la tapa.
  const e = 0.07;
  for (const s of [-1, 1]) {
    caja(g, m, e, 0.16, h + 0.08, x + s * (w / 2 + 0.005 - e / 2), L - 0.06, z - h / 2 - 0.04);
    caja(g, m, w + 0.08, 0.16, e, x, L - 0.06, z + s * (h / 2 + 0.005 - e / 2) - e / 2);
  }
  calco(g, texTapa(bocas), w - 0.04, h - 0.04, x, L + 0.002, z, '+y');
  // Tapa trasera con su cerco.
  caja(g, oscuro(), w + 0.06, 0.12, h + 0.06, x, 0.02, z - h / 2 - 0.03);
  calco(g, texTapa('#4A4C4A'), w - 0.06, h - 0.06, x, -0.042, z, '-y');
  caja(g, oscuro(), 0.04, L * 0.8, 0.05, x + w / 2 + 0.02, L / 2, z + h * 0.25);
  for (const y of [L * 0.2, L * 0.8]) caja(g, acero(), 0.1, 0.06, 0.08, x, y, z + h / 2);
};

/**
 * Bandas de sujeción de un haz de cajones: fleje de acero que rodea el conjunto (de x0 a x1 y de z0 a z1) en la cota `y`,
 * con su tensor.
 */
const fleje = (g: THREE.Object3D, y: number, x0: number, x1: number, z0: number, z1: number) => {
  const t = 0.025;
  const a = 0.12;
  caja(g, acero(), x1 - x0 + 2 * t, a, t, (x0 + x1) / 2, y, z1);
  caja(g, acero(), x1 - x0 + 2 * t, a, t, (x0 + x1) / 2, y, z0 - t);
  for (const x of [x0 - t / 2, x1 + t / 2]) caja(g, acero(), t, a, z1 - z0, x, y, z0);
  caja(g, oscuro(), 0.08, 0.18, 0.08, x1 + 0.04, y, (z0 + z1) / 2 - 0.04);
};

type Pesado = {R: number; ejes: number[]; via: number; ancho: number; yF: number; yR: number; cab?: Partial<Cab>; nariz?: boolean};
/**
 * Chasis de TEL pesado de 4 a 9 ejes (MZKT, Wanshan, los norcoreanos y surcoreanos): bastidor, tren con guardabarros
 * por grupos de ejes, cabina ancha de dos filas y plataforma. `nariz`: el capó corto de los MZKT. Devuelve la cota de
 * la plataforma.
 */
const chasisPesado = (g: THREE.Object3D, p: Pesado) => {
  const {R} = p;
  const z0 = R + 0.33;
  const zP = R + 0.76;
  const largo = p.cab?.largo ?? 3.3;
  bastidor(g, p.yR, p.yF - 0.6, R + 0.2, 0.6);
  tren(g, {ejes: p.ejes, R, ar: 0.58, via: p.via, lados: 18}, [p.ejes[0]]);
  cabina(g, {yF: p.yF, largo, ancho: p.ancho, z0, alto: 2.0, hMorro: 0.95, ret: 0.3, incl: 0.55, panos: 2, filas: 2,
    arco: [p.ejes[0], R, R + 0.1], ...p.cab});
  if (p.nariz) {
    poner(g, perfil([[p.yF, z0], [p.yF + 0.18, z0 + 0.05], [p.yF + 0.18, z0 + 0.7], [p.yF - 0.3, z0 + 0.95], [p.yF - 0.5, z0 + 0.95],
      [p.yF - 0.5, z0]], 1.7, 0.06, 1.4), camo(), 0, 0, 0);
    caja(g, rejilla(), 1.2, 0.04, 0.45, 0, p.yF + 0.2, z0 + 0.15);
  }
  plataforma(g, p.ancho - 0.2, p.yR, p.yF - largo - 0.15, zP, 0.2);
  return zP + 0.2;
};

/** Tapa de cola del contenedor de lanzamiento en frío (eje +y, cola en `y`): disco, nervios radiales y generador de gas. */
const culata = (g: THREE.Object3D, r: number, y: number, x = 0) => {
  poner(g, memo(`culata${r}`, () => conAO(new THREE.CylinderGeometry(r * 0.95, r * 0.95, 0.14, 28).translate(0, -0.07, 0), false)), oscuro(), x, y, 0);
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    const o = poner(g, memo(`nervio${r}`, () => conAO(new THREE.BoxGeometry(r * 0.8, 0.12, 0.09), false)), oscuro(),
      x + Math.cos(a) * r * 0.45, y - 0.2, Math.sin(a) * r * 0.45);
    o.rotation.y = -a;
  }
  poner(g, geoCilY(r * 0.2, 0.3, 14), acero(), x, y - 0.3, 0);
};

// ── Pakistán ─────────────────────────────────────────────────────────────────────

/**
 * Shaheen-III (Pakistán): balístico de alcance medio (2 750 km) de dos etapas sólidas, 19,3 m × Ø 1,4 m (CSIS Missile
 * Threat). Blanco, cabeza bicónica, cuatro aletas pequeñas en la cola (por fotografía de los desfiles) y la bandera.
 */
const misilShaheen3 = (g: THREE.Object3D) => {
  const L = 19.3;
  const r = 0.7;
  cuerpo(g, 'shaheen3', L, [[0, 0.62], [0.35, r], [9.6, r], [9.75, 0.69], [14.7, 0.69], [14.8, 0.68], [16.3, 0.57], [18.5, 0.2],
    [19.1, 0.06], [L, 0.001]], '#E4E3DA', [[0, 0.35, '#5B5E5A'], [9.55, 9.8, '#3E4A3C'], [14.6, 14.85, '#3E4A3C']],
  [3.2, 6.4, 9.7, 12.2, 14.75, 16.3], ['PAK', 11.6]);
  conducto(g, std('#B9BAB2', 0.5, 0.2), 0.5, 9.4, r, Math.PI / 2, 0.1);
  conducto(g, std('#B9BAB2', 0.5, 0.2), 9.9, 14.5, 0.69, Math.PI / 2, 0.08);
  aletas(g, std('#4D5A48', 0.5, 0.2), 4, [[r - 0.03, 0.08], [1.12, 0.22], [1.12, 0.62], [r - 0.03, 1.45]], 0.06);
  tobera(g, 0.5, 0.3);
};
const shaheen3 = suelto((g) => {
  misilShaheen3(g);
  chorro(g, 0.5, 9, -0.3);
});

/**
 * Shaheen-III: TEL de ocho ejes (16×16, chasis chino WS21200) con el misil al descubierto en su cuna y la cola
 * sobresaliendo por detrás. ≈ 24,5 × 3,4 m en conjunto (estimado por fotografía del desfile de 2015; ±1 m).
 */
const shaheen3Tel = () => {
  const g = new THREE.Group();
  const z = chasisPesado(g, {R: 0.7, ejes: [10.8, 9.3, 5.6, 4.1, 0.0, -1.5, -5.6, -7.1], via: 1.4, ancho: 3.35, yF: 12.4, yR: -8.8,
    cab: {largo: 3.4}});
  for (const s of [-1, 1]) {
    modulo(g, 0.55, 2.2, 0.9, s * 1.35, 2.05, z);
    modulo(g, 0.55, 2.4, 0.9, s * 1.35, -3.55, z);
    poner(g, geoCilY(0.28, 1.5, 16), camo(), s * 1.3, 7.45, 1.1);
  }
  modulo(g, 3.1, 1.1, 1.2, 0, 8.45, z);
  const b = brazo(g, -11.6, z + 1.2, 0);
  misilShaheen3(b);
  for (const y of [2.6, 8.6, 14.0]) abrazadera(b, 0.72, y, 0.35);
  for (const s of [-1, 1]) {
    cajaS(g, camo(), 0.4, 16.0, 0.42, s * 0.78, -1.6, z, 0, 0.15);
    piston(g, V(s * 0.78, 6.4, z + 0.5), V(s * 0.78, 0.0, z + 0.55), 0.22);
    for (const y of [-8.3, 7.0]) gato(g, s * 1.72, y, 1.45, s * 0.25);
  }
  cilindro(g, oscuro(), 0.9, 0.9, 0.22, 0, -8.6, 1.2, 24);
  return normalizar(g, {tipo: 'lanzador'});
};

/**
 * Babur (Hatf-VII), misil de crucero pakistaní: 6,25 m × Ø 0,52 m (CSIS Missile Threat); envergadura ≈ 2,6 m (estimada
 * por fotografía, ±0,2 m). Alas rectas a media altura, cola cruciforme y toma ventral del turborreactor; gris claro.
 */
const babur = suelto((g) => {
  const L = 6.25;
  const r = 0.26;
  cuerpo(g, 'babur', L, [[0, 0.17], [0.3, r], [5.2, r], ...ojiva(5.2, L, r, 10)], '#D2D3CC', [[5.6, 6.25, '#8E918C'], [0, 0.3, '#5E615E'],
    [3.95, 4.05, '#2F6B3A']], [0.3, 1.5, 2.9, 4.2, 5.2]);
  const m = std('#B8BAB4', 0.5, 0.25);
  conducto(g, m, 0.6, 5.0, r, Math.PI / 2 + 0.5, 0.06);
  losa(g, std('#2A2C2E', 0.6), 0.05, 0.4, 0.02).position.set(0, 3.12, r + 0.002);
  for (const s of [0, Math.PI]) aleta(g, m, [[r, 2.92], [1.3, 2.98], [1.3, 3.24], [r, 3.34]], 0.035, s, 0, 0, -0.03);
  aletas(g, m, 4, [[r - 0.02, 0.05], [0.6, 0.12], [0.6, 0.32], [r - 0.02, 0.55]], 0.03);
  tomaVentral(g, m, 0.95, 0.75, r, 0.3);
  tornoY(g, std('#2E3032', 0.4, 0.6), [[-0.08, 0.1], [0, 0.13]], 14);
});

// ── India ────────────────────────────────────────────────────────────────────────

/**
 * Agni-V (India): balístico intercontinental de tres etapas sólidas, 17,5 m × Ø 2,0 m (CSIS Missile Threat); se guarda
 * y se lanza desde su contenedor. Blanco con los anillos de las etapas en gris oscuro y la bandera.
 */
const misilAgni5 = (g: THREE.Object3D) => {
  const L = 17.5;
  const r = 1.0;
  cuerpo(g, 'agni5', L, [[0, 0.9], [0.35, r], [8.3, r], [8.4, 0.98], [12.6, 0.98], [12.7, 0.95], [14.6, 0.95], ...ojiva(14.6, L, 0.95, 14)],
    '#E9E8E1', [[0, 0.35, '#47494B'], [8.25, 8.45, '#2E3133'], [12.55, 12.75, '#2E3133'], [14.5, 14.65, '#2E3133']],
    [2.8, 5.6, 8.35, 10.5, 12.65, 14.6], ['IND', 10.6], 44);
  conducto(g, std('#BDBDB6', 0.5, 0.2), 0.5, 8.2, r, Math.PI / 2, 0.11);
  conducto(g, std('#BDBDB6', 0.5, 0.2), 8.6, 12.5, 0.98, Math.PI / 2, 0.09);
  tobera(g, 0.62, 0.35);
};
const agni5 = suelto((g) => {
  misilAgni5(g);
  chorro(g, 0.62, 10, -0.35);
});

/**
 * Agni-V: contenedor de ≈ 20 m × Ø ≈ 2,3 m sobre semirremolque de cinco ejes con su tractora 8×8 de cabina adelantada;
 * ≈ 30 m en conjunto. Cotas estimadas por fotografía del desfile del Día de la República (±1,5 m de largo).
 */
const agni5Tel = () => {
  const g = new THREE.Group();
  tractora(g, {yF: 13.4, ejes: [12.2, 10.7, 8.0, 6.6], R: 0.62, ar: 0.45, via: 1.05, ancho: 2.55, yQuinta: 7.3,
    cab: {largo: 2.4, alto: 1.95, hMorro: 1.05, ret: 0.15, incl: 0.2, panos: 2}});
  const z = 1.75;
  semirremolque(g, {yF: 8.4, yR: -16.0, z, ejes: [-9.6, -10.9, -12.2, -13.5, -14.8], R: 0.56, ancho: 2.9});
  modulo(g, 2.6, 1.5, 1.35, 0, 5.9, z + 0.18);
  const b = brazo(g, -16.5, z + 0.18 + 1.32, 0);
  contenedor(b, pinturaContenedor(), 1.15, 20.0, 7, 0, 0, 28);
  culata(b, 1.15, 0, 0);
  for (const y of [1.6, 7.6, 13.4, 18.6]) abrazadera(b, 1.2, y, 0.4);
  calco(b, texBandera('IND'), 0.9, 0.6, 1.17, 10.0, 0.2, '+x');
  calco(b, texBandera('IND'), 0.9, 0.6, -1.17, 10.0, 0.2, '-x');
  for (const s of [-1, 1]) {
    piston(g, V(s * 0.75, 3.2, z + 0.4), V(s * 0.75, -3.0, z + 0.45), 0.2);
    gato(g, s * 1.72, -15.4, z - 0.05, s * 0.25);
  }
  return normalizar(g, {tipo: 'lanzador'});
};

/**
 * Prithvi-II (India): balístico de corto alcance (350 km) de una etapa de propulsante líquido, 8,56 m × Ø 1,1 m (CSIS
 * Missile Threat). Cuatro aletas trapezoidales grandes en la cola; blanco con la cabeza gris.
 */
const prithvi2 = suelto((g) => {
  const L = 8.56;
  const r = 0.55;
  cuerpo(g, 'prithvi2', L, [[0, 0.5], [0.3, r], [6.5, r], ...ojiva(6.5, L, r, 12)], '#E3E2DA', [[6.5, 8.56, '#7F8487'], [0, 0.3, '#55585A'],
    [6.4, 6.5, '#2F3234']], [0.3, 2.4, 4.6, 6.45], ['IND', 4.0]);
  conducto(g, std('#C2C2BA', 0.5, 0.2), 0.8, 6.3, r, Math.PI / 2, 0.08);
  aletas(g, std('#B9BAB3', 0.5, 0.2), 4, [[r - 0.02, 0.05], [1.25, 0.2], [1.25, 0.75], [r - 0.02, 2.0]], 0.05);
  tobera(g, 0.36, 0.22);
  chorro(g, 0.36, 5, -0.22);
});

// ── Ucrania ──────────────────────────────────────────────────────────────────────

/**
 * R-360 Neptune (Ucrania, Luch): misil de crucero antibuque y de ataque a tierra, 5,05 m con el acelerador, Ø 0,38 m,
 * envergadura 1,33 m (ficha de la oficina de diseño Luch). Alas y timones en X, toma ventral y acelerador de cola con
 * sus aletas; gris verdoso.
 */
const misilNeptune = (g: THREE.Object3D) => {
  const L = 5.05;
  const r = 0.19;
  cuerpo(g, 'neptune', L, [[0, 0.17], [0.05, r], [0.85, r], [0.88, 0.183], [0.92, r], [4.55, r], ...ojiva(4.55, L, r, 9)], '#8F9791',
    [[0, 0.88, '#5E6660'], [4.75, 5.05, '#3D4247']], [0.88, 2.0, 3.2, 4.55], undefined, 32);
  const m = std('#7B827D', 0.5, 0.25);
  aletas(g, m, 4, [[r - 0.01, 2.35], [0.665, 2.5], [0.665, 2.68], [r - 0.01, 2.85]], 0.025);
  aletas(g, m, 4, [[r - 0.01, 0.98], [0.42, 1.04], [0.42, 1.18], [r - 0.01, 1.35]], 0.02);
  aletas(g, std('#4E5450', 0.5, 0.25), 4, [[r - 0.01, 0.05], [0.4, 0.1], [0.4, 0.28], [r - 0.01, 0.55]], 0.02, 0);
  tomaVentral(g, m, 1.5, 0.8, r, 0.2);
  tobera(g, 0.13, 0.08);
};
const neptune = suelto((g) => {
  misilNeptune(g);
  chorro(g, 0.13, 2.6, -0.08);
});

/**
 * Neptune: lanzador USPU-360 sobre camión KrAZ-7634NE (8×8, de capó), con el paquete de cuatro contenedores
 * cilíndricos (≈ 5,6 m × Ø 0,6 m) en marcha. ≈ 12 × 2,55 m (estimado por fotografía; ±0,5 m).
 */
const neptuneLanzador = () => {
  const g = new THREE.Group();
  const R = 0.62;
  const zb = R + 0.15;
  bastidor(g, -5.8, 6.0, zb, 0.5);
  tren(g, {ejes: [4.6, 3.0, -2.0, -3.45], R, ar: 0.44, via: 1.0}, [4.6]);
  cabina(g, {yF: 6.4, largo: 3.6, ancho: 2.5, z0: zb + 0.2, alto: 2.0, hMorro: 1.05, ret: 1.55, incl: 0.3, panos: 2, arco: [4.6, R, R + 0.12]});
  plataforma(g, 2.5, -5.8, 2.6, zb + 0.4, 0.2);
  modulo(g, 2.4, 1.3, 1.5, 0, 1.85, zb + 0.6);
  for (const s of [-1, 1]) {
    poner(g, geoCilY(0.26, 1.1, 16), lisa('#3B3D3A'), s * 1.0, 0.4, 0.95);
    cajaS(g, camo(), 0.5, 0.8, 0.5, s * 1.0, -0.9, 0.7, 1.0, 0.15);
  }
  // Paquete de cuatro contenedores con su bastidor, sobre el erector (las bocas hacia la cola).
  const t = new THREE.Group();
  t.position.set(0, 1.0, zb + 0.6);
  t.rotation.z = Math.PI;
  g.add(t);
  const b = brazo(t, 0, 0.35, 0.0);
  const m = pinturaContenedor();
  for (const x of [-0.36, 0.36]) for (const zz of [0.42, 1.12]) contenedor(b, m, 0.3, 5.6, 3, x, zz, 16);
  for (const y of [0.4, 2.8, 5.2]) {
    caja(b, camo(), 1.5, 0.16, 0.12, 0, y, 0.0);
    caja(b, camo(), 1.5, 0.16, 0.12, 0, y, 1.5);
    for (const s of [-1, 1]) caja(b, camo(), 0.1, 0.16, 1.55, s * 0.74, y, 0.0);
  }
  vigasErector(b, 5.6, 0.55, -0.22, 0.22);
  for (const s of [-1, 1]) gato(g, s * 1.42, -5.2, zb + 0.35, s * 0.15);
  return normalizar(g, {tipo: 'lanzador'});
};

// ── Taiwán ───────────────────────────────────────────────────────────────────────

/**
 * Hsiung Feng III (Taiwán, NCSIST): misil antibuque supersónico de estatorreactor, 6,1 m × Ø 0,46 m (CSIS Missile
 * Threat). Acelerador de cola con cuatro aletas, dos tomas laterales del estatorreactor y aletas medias pequeñas (la
 * disposición, por fotografía de las ferias TADTE). Blanco con la proa gris.
 */
const misilHF3 = (g: THREE.Object3D) => {
  const L = 6.1;
  const r = 0.23;
  cuerpo(g, 'hf3', L, [[0, 0.2], [0.05, r], [5.0, r], ...ojiva(5.0, L, r, 10)], '#E1E2DD', [[0, 1.2, '#9A9E9F'], [5.4, 6.1, '#6E7477'],
    [1.2, 1.26, '#2F3234']], [1.23, 2.5, 3.7, 5.0], undefined, 32);
  const m = std('#C7C9C5', 0.45, 0.2);
  for (const s of [-1, 1]) {
    poner(g, perfil([[1.6, -0.12], [3.1, -0.12], [3.55, -0.02], [3.55, 0.12], [1.6, 0.12]], 0.16, 0.025, 0), m, s * (r + 0.07), 0, 0);
    poner(g, memo('bocaHF3', () => conAO(new THREE.PlaneGeometry(0.12, 0.2).rotateX(Math.PI / 2).rotateZ(Math.PI), false)), std('#121314', 0.9),
      s * (r + 0.07), 3.553, 0.0);
  }
  aletas(g, m, 4, [[r - 0.01, 3.9], [0.42, 4.05], [0.42, 4.2], [r - 0.01, 4.4]], 0.02);
  aletas(g, std('#8E9294', 0.45, 0.25), 4, [[r - 0.01, 0.05], [0.55, 0.12], [0.55, 0.38], [r - 0.01, 0.8]], 0.025);
  tobera(g, 0.16, 0.08);
};
const hf3 = suelto((g) => {
  misilHF3(g);
  chorro(g, 0.16, 3.2, -0.08);
});

/**
 * Hsiung Feng III: lanzador costero móvil sobre camión 6×6 de cabina adelantada con cuatro cajones (2 × 2, ≈ 6,8 ×
 * 0,8 × 0,8 m) en marcha. ≈ 10 × 2,5 m (estimado por fotografía; ±0,5 m).
 */
const hf3Lanzador = () => {
  const g = new THREE.Group();
  const zb = camionCabover(g, 5.0, [3.8, -0.9, -2.25]);
  plataforma(g, 2.5, -4.6, 2.4, zb + 0.32);
  modulo(g, 2.4, 0.9, 1.4, 0, 1.9, zb + 0.52);
  const b = brazo(g, -4.9, zb + 0.95, 0.06);
  const m = pinturaContenedor();
  // Cuatro cajones de ≈ 0,8 m de lado separados por sus juntas, atados con tres flejes y apoyados en la cuna.
  for (const x of [-0.47, 0.47]) for (const zz of [0.47, 1.4]) cajon(b, m, 0.8, 0.8, 6.6, x, zz, 2, '#6F7362');
  for (const y of [0.9, 3.3, 5.7]) fleje(b, y, -0.89, 0.89, 0.05, 1.82);
  for (const y of [0.9, 3.3, 5.7]) caja(b, oscuro(), 1.9, 0.2, 0.14, 0, y, -0.08);
  vigasErector(b, 6.4, 0.6, -0.2, 0.2);
  for (const s of [-1, 1]) gato(g, s * 1.42, -4.2, zb + 0.4, s * 0.15);
  return normalizar(g, {tipo: 'lanzador'});
};

// ── Reino Unido, Francia, Noruega ────────────────────────────────────────────────

/**
 * Storm Shadow / SCALP EG (MBDA, franco-británico): 5,1 m de largo, envergadura 3,0 m; cuerpo de ≈ 0,63 × 0,48 m (la
 * ficha da 0,48 m de «diámetro»; sección trapecial de fondo plano), alas bajas en flecha leve, cola en X, toma ventral y
 * proa con la ventana del buscador infrarrojo. Gris.
 */
const stormShadow = suelto((g) => {
  const m = lisa('#7E8489', 0.5);
  facetado(g, m, [[0, 0.3], [0.15, 0.46], [4.2, 0.5], [4.7, 0.44], [5.0, 0.24], [5.1, 0.001]], 6, 0.63, 0.5);
  buscador(g, 4.98, 0.09);
  const a = lisa('#6E7378', 0.5);
  for (const s of [0, Math.PI]) aleta(g, a, [[0.26, 2.15], [1.5, 1.95], [1.5, 2.2], [0.26, 2.75]], 0.035, s, 0, 0, -0.17);
  aletas(g, a, 4, [[0.18, 0.0], [0.5, 0.05], [0.5, 0.25], [0.18, 0.55]], 0.03);
  cajaS(g, lisa('#6E7378', 0.5), 0.36, 0.9, 0.06, 0, 2.5, 0.23, 0, 0.3);
  tomaVentral(g, a, 1.1, 0.8, 0.24, 0.32);
  tornoY(g, std('#2E3032', 0.4, 0.6), [[-0.05, 0.11], [0.02, 0.14]], 14);
});

/**
 * Exocet MM40 Bloque 3 (MBDA, Francia): misil antibuque lanzado desde buque o desde tierra, 5,8 m × Ø 0,35 m,
 * envergadura 1,135 m (ficha de MBDA). Alas y aletas cruciformes en línea, proa del radomo oscura y dos tomas laterales
 * pequeñas del turborreactor.
 */
const exocet = suelto((g) => {
  const L = 5.8;
  const r = 0.175;
  cuerpo(g, 'exocet', L, [[0, 0.16], [0.05, r], [5.0, r], ...ojiva(5.0, L, r, 10)], '#D7D9D6', [[5.0, 5.8, '#2F3236'], [0, 0.9, '#B0B4B6'],
    [3.35, 3.42, '#C9A23A']], [0.9, 2.2, 3.4, 4.3, 5.0], undefined, 32);
  const m = std('#BFC2C0', 0.45, 0.25);
  aletas(g, m, 4, [[r - 0.01, 2.0], [0.5675, 2.55], [0.5675, 2.8], [r - 0.01, 2.85]], 0.025);
  aletas(g, m, 4, [[r - 0.01, 0.05], [0.47, 0.12], [0.47, 0.35], [r - 0.01, 0.6]], 0.022);
  for (const s of [-1, 1]) poner(g, perfil([[1.0, -0.06], [1.6, -0.07], [1.9, 0.0], [1.9, 0.06], [1.0, 0.06]], 0.08, 0.015, 0), m, s * (r + 0.03), 0, -0.03);
  tobera(g, 0.11, 0.06);
  chorro(g, 0.1, 1.6, -0.06);
});

/**
 * NSM (Naval Strike Missile, Kongsberg, Noruega): 3,95 m, 410 kg (Kongsberg). Cuerpo furtivo facetado de ≈ 0,7 ×
 * 0,45 m, alas en flecha plegables sobre el lomo (envergadura ≈ 1,4 m) y cuatro aletas de cola; tomas rasantes en los
 * costados bajos y buscador infrarrojo en la proa. Ancho, alto y envergadura estimados por fotografía (±0,1 m).
 */
const nsm = suelto((g) => {
  const m = lisa('#5F656A', 0.5);
  facetado(g, m, [[0, 0.28], [0.12, 0.4], [2.9, 0.43], [3.5, 0.36], [3.85, 0.18], [3.95, 0.001]], 6, 0.82, 0.52);
  buscador(g, 3.83, 0.08);
  const a = lisa('#555B60', 0.5);
  for (const s of [0, Math.PI]) aleta(g, a, [[0.2, 1.55], [0.7, 1.2], [0.7, 1.4], [0.2, 2.05]], 0.03, s, 0, 0, 0.12);
  aletas(g, a, 4, [[0.16, 0.0], [0.42, 0.04], [0.42, 0.2], [0.16, 0.42]], 0.025);
  for (const s of [-1, 1]) poner(g, perfil([[1.3, -0.1], [2.0, -0.12], [2.25, -0.04], [2.25, 0.0], [1.3, 0.0]], 0.07, 0.012, 0), a, s * 0.31, 0, -0.06);
  tornoY(g, std('#2E3032', 0.4, 0.6), [[-0.05, 0.08], [0.02, 0.1]], 14);
});

/**
 * Otomat Mk2 / Teseo Mk2 (OTO Melara–Matra, hoy MBDA Italia): misil antibuque de la Marina italiana y de Egipto, Arabia
 * Saudí, Perú, Venezuela… 4,46 m sin aceleradores, Ø 0,46 m, envergadura 1,19 m (ficha de MBDA / Wikipedia «Otomat»).
 * Su silueta es inconfundible: alas en flecha CRUCIFORMES a media eslora, cuatro aletas de cola en línea con ellas, DOS
 * TOMAS laterales del turborreactor en la panza (a ±45°) y los DOS ACELERADORES de pólvora sujetos a los costados de
 * la cola, abiertos en V, que se sueltan a los pocos segundos. Gris claro con la proa del radomo oscura.
 */
const otomat = suelto((g) => {
  const L = 4.46;
  const r = 0.23;
  cuerpo(g, 'otomat', L, [[0, 0.17], [0.12, r], [3.7, r], ...ojiva(3.7, L, r, 10)], '#CDD0CD', [[3.8, L, '#34383B'], [2.1, 2.16, '#C9A23A']],
    [0.6, 1.5, 2.6, 3.7], ['ITA', 3.2], 32);
  const m = std('#B8BCBA', 0.45, 0.25);
  // Alas en flecha (cruz en X) y aletas de cola en línea.
  aletas(g, m, 4, [[r - 0.01, 1.35], [0.595, 1.55], [0.595, 1.85], [r - 0.01, 2.55]], 0.03);
  aletas(g, m, 4, [[r - 0.01, 0.02], [0.5, 0.06], [0.5, 0.26], [r - 0.01, 0.55]], 0.024);
  // Dos tomas en la panza, a ±45°: carenados con su boca negra.
  for (const s of [-1, 1]) {
    const t = new THREE.Group();
    t.rotation.y = s * Math.PI / 4;
    g.add(t);
    tomaVentral(t, m, 1.1, 1.0, r, 0.2);
  }
  tobera(g, 0.13, 0.08);
  // Aceleradores: dos cilindros con tobera propia, abiertos hacia fuera en la cola.
  for (const s of [-1, 1]) {
    const b = new THREE.Group();
    b.position.set(s * (r + 0.13), 0.0, 0);
    b.rotation.z = -s * 0.06;
    g.add(b);
    tornoY(b, std('#A9ADAB', 0.5, 0.2), [[-0.35, 0.09], [-0.3, 0.11], [1.15, 0.11], [1.35, 0.06], [1.4, 0.001]], 16);
    tobera(b, 0.08, 0.06, 0, -0.35, 0);
    barra(b, std('#55595C', 0.5, 0.5), V(-s * 0.13, 0.2, 0), V(0, 0.2, 0), 0.02);
    barra(b, std('#55595C', 0.5, 0.5), V(-s * 0.13, 0.9, 0), V(0, 0.9, 0), 0.02);
    chorro(b, 0.08, 1.4, -0.4);
  }
});

/**
 * MANSUP (Míssil Antinavio Nacional de Superfície, Avibras/SIATT/Omnisys para la Marinha do Brasil; primer lote en
 * 2024-2025). Desarrollo nacional sobre la arquitectura del Exocet MM40: 5,7 m × Ø 0,35 m, ≈ 1,1 m de envergadura
 * (Marinha do Brasil / Poder Naval). Misma disposición cruciforme de alas y aletas que el MM40, con el buscador
 * nacional (radomo blanco más largo), acabado gris claro uniforme y la bandera brasileña en el fuste.
 */
const mansup = suelto((g) => {
  const L = 5.7;
  const r = 0.175;
  cuerpo(g, 'mansup', L, [[0, 0.16], [0.05, r], [4.75, r], ...ojiva(4.75, L, r, 12)], '#AEB4B5', [[4.75, L, '#E8E8E2'], [0, 0.85, '#8F9597'],
    [4.7, 4.76, '#2F3236'], [3.2, 3.27, '#2E7D3A']], [0.85, 2.1, 3.3, 4.2], ['BRA', 3.75], 32);
  const m = std('#9DA3A4', 0.45, 0.25);
  aletas(g, m, 4, [[r - 0.01, 1.95], [0.55, 2.5], [0.55, 2.75], [r - 0.01, 2.8]], 0.025);
  aletas(g, m, 4, [[r - 0.01, 0.05], [0.46, 0.12], [0.46, 0.34], [r - 0.01, 0.58]], 0.022);
  for (const s of [-1, 1]) poner(g, perfil([[1.0, -0.06], [1.6, -0.07], [1.9, 0.0], [1.9, 0.06], [1.0, 0.06]], 0.08, 0.015, 0), m, s * (r + 0.03), 0, -0.03);
  tobera(g, 0.11, 0.06);
  chorro(g, 0.1, 1.6, -0.06);
});

// ── Corea del Sur y Japón ────────────────────────────────────────────────────────

/**
 * Hyunmoo-5 (Corea del Sur): balístico «búnker buster» de cabeza de ≈ 8 t presentado en el desfile del 1 de octubre de
 * 2024. Solo se ha visto su contenedor sobre el TEL (desfile) y, de lejos, la salida del contenedor; no hay fotografía
 * del misil al descubierto ni cotas publicadas: ≈ 16 m × Ø ≈ 1,6 m (estimado por el contenedor; ±1,5 m). FORMA SUPUESTA,
 * tomada del Hyunmoo-4 del que deriva (fotografías de 2020 de la Agencia de Desarrollo de Defensa): cuerpo blanco sin
 * aletas, dos etapas sólidas con el anillo de unión oscuro y cabeza ojival.
 */
const misilHyunmoo5 = (g: THREE.Object3D) => {
  const L = 16;
  const r = 0.8;
  cuerpo(g, 'hyunmoo5', L, [[0, 0.72], [0.35, r], [8.6, r], [8.7, 0.78], [12.4, 0.78], ...ojiva(12.4, L, 0.78, 14)], '#ECECE6',
    [[0, 0.35, '#4E5153'], [8.55, 8.8, '#33373A'], [12.3, 12.5, '#33373A']], [2.9, 5.8, 8.65, 10.6, 12.4], ['KOR', 10.6], 44);
  conducto(g, std('#C3C4BE', 0.5, 0.2), 0.5, 8.4, r, Math.PI / 2, 0.1);
  tobera(g, 0.52, 0.32);
};
const hyunmoo5 = suelto((g) => {
  misilHyunmoo5(g);
  chorro(g, 0.52, 9, -0.32);
});

/**
 * Hyunmoo-5: TEL de nueve ejes (18 ruedas) con el contenedor de ≈ 17 m × Ø ≈ 1,9 m en marcha; ≈ 22 × 3,4 m (estimado
 * por fotografía del desfile de 2024; ±1 m).
 */
const hyunmoo5Tel = () => {
  const g = new THREE.Group();
  const z = chasisPesado(g, {R: 0.7, ejes: [9.6, 8.1, 4.9, 3.4, 0.2, -1.3, -4.7, -6.2, -7.7], via: 1.4, ancho: 3.35, yF: 11.2, yR: -9.2,
    cab: {largo: 3.3}});
  for (const s of [-1, 1]) {
    modulo(g, 0.55, 1.8, 0.85, s * 1.35, 6.5, z);
    modulo(g, 0.55, 2.0, 0.85, s * 1.35, 1.8, z);
    modulo(g, 0.55, 2.1, 0.85, s * 1.35, -3.0, z);
  }
  modulo(g, 3.1, 1.1, 1.3, 0, 7.4, z);
  const b = brazo(g, -10.0, z + 1.25, 0);
  contenedor(b, pinturaContenedor(), 0.95, 16.8, 6, 0, 0, 28);
  culata(b, 0.95, 0, 0);
  for (const y of [1.8, 7.5, 13.2]) abrazadera(b, 1.0, y, 0.36);
  for (const s of [-1, 1]) {
    cajaS(g, camo(), 0.36, 15.0, 0.4, s * 0.7, -1.9, z, 0, 0.15);
    piston(g, V(s * 0.7, 5.6, z + 0.45), V(s * 0.7, -0.6, z + 0.5), 0.2);
    for (const y of [-8.6, 6.0]) gato(g, s * 1.72, y, 1.45, s * 0.25);
  }
  return normalizar(g, {tipo: 'lanzador'});
};

/**
 * Tipo 12 mejorado (Japón, 12式地対艦誘導弾能力向上型): misil de crucero antibuque y de contraataque de largo alcance
 * (≈ 1 000 km). Coherente con las ilustraciones del Ministerio de Defensa y de ATLA (presupuestos de 2021-2023) y la
 * maqueta mostrada en DSEI Japan 2023: cuerpo furtivo de sección poligonal achatada, toma de aire ventral, alas largas
 * en flecha en la parte alta, cola de cuatro aletas y acelerador de cola para el lanzamiento desde tierra. Cotas no
 * publicadas: ≈ 9 m de largo con el acelerador, cuerpo de ≈ 0,7 × 0,5 m, envergadura ≈ 2,8 m (estimaciones por
 * proporciones de las ilustraciones; ±1 m de largo, ±0,4 m de envergadura). La disposición exacta de la cola (en X o
 * en cruz) no se distingue en las ilustraciones: se modela en X.
 */
const type12 = suelto((g) => {
  const m = lisa('#8E959B', 0.5);
  // Acelerador de cola (cilíndrico) y cuerpo de crucero facetado.
  tornoY(g, lisa('#6F777D', 0.5), [[0, 0.24], [0.06, 0.3], [1.6, 0.3], [1.66, 0.27]], 24);
  facetado(g, m, [[1.6, 0.36], [1.7, 0.48], [7.6, 0.5], [8.4, 0.4], [8.85, 0.18], [9.0, 0.001]], 6, 0.7, 0.55);
  buscador(g, 8.83, 0.09);
  const a = lisa('#7D848A', 0.5);
  for (const s of [0, Math.PI]) aleta(g, a, [[0.26, 4.6], [1.4, 4.25], [1.4, 4.45], [0.26, 5.3]], 0.035, s, 0, 0, 0.1);
  aletas(g, a, 4, [[0.22, 1.75], [0.62, 1.82], [0.62, 2.05], [0.22, 2.4]], 0.03);
  aletas(g, lisa('#5E666C', 0.5), 4, [[0.28, 0.05], [0.6, 0.1], [0.6, 0.3], [0.28, 0.6]], 0.03, 0);
  tomaVentral(g, a, 3.0, 1.1, 0.26, 0.36);
  tobera(g, 0.2, 0.1);
  chorro(g, 0.2, 3.5, -0.1);
});

// ── Turquía ──────────────────────────────────────────────────────────────────────

/**
 * Tayfun (Roketsan, Turquía): balístico de corto alcance (≈ 560 km), una etapa sólida; ≈ 6,5 m × Ø 0,61 m (cifras
 * de fuentes abiertas, Roketsan no publica cotas exactas; ±0,3 m). Ojiva larga y cuatro aletas de cola recortadas.
 */
const misilTayfun = (g: THREE.Object3D) => {
  const L = 6.5;
  const r = 0.305;
  cuerpo(g, 'tayfun', L, [[0, 0.27], [0.25, r], [4.4, r], ...ojiva(4.4, L, r, 12)], '#E6E6E1', [[4.4, 4.5, '#2D3033'], [0, 0.25, '#4C4F52'],
    [5.6, 6.5, '#3A3E41']], [0.25, 1.7, 3.1, 4.45], ['TUR', 3.5], 32);
  conducto(g, std('#C7C8C3', 0.5, 0.2), 0.5, 4.3, r, Math.PI / 2, 0.06);
  aletas(g, std('#3E4245', 0.5, 0.2), 4, [[r - 0.02, 0.05], [0.68, 0.15], [0.68, 0.45], [r - 0.02, 0.95]], 0.035);
  tobera(g, 0.2, 0.12);
};
const tayfun = suelto((g) => {
  misilTayfun(g);
  chorro(g, 0.2, 4, -0.12);
});

/**
 * Tayfun: lanzador sobre camión 8×8 de cabina adelantada con dos cajones de lanzamiento (≈ 7,2 × 1,0 × 1,0 m), alzados
 * 25° para la foto de presentación. ≈ 11,5 × 2,55 m (estimado por fotografía de IDEF; ±0,5 m).
 */
const tayfunTel = () => {
  const g = new THREE.Group();
  const zb = tractora(g, {yF: 6.0, ejes: [4.8, 3.3, -1.6, -3.0], R: 0.6, ar: 0.44, via: 1.0, ancho: 2.55,
    cab: {largo: 2.3, alto: 2.0, hMorro: 1.05, ret: 0.1, incl: 0.18, panos: 2}});
  cajaS(g, camo(), 2.45, 0.3, 0.06, 0, 5.85, zb + 2.13, 0, 0.3);
  plataforma(g, 2.5, -5.4, 3.1, zb + 0.32);
  modulo(g, 2.4, 1.0, 1.35, 0, 2.5, zb + 0.52);
  const b = brazo(g, -5.2, zb + 0.95, 0.42);
  const m = pinturaContenedor();
  for (const x of [-0.56, 0.56]) cajon(b, m, 1.02, 1.02, 7.2, x, 0.68, 3, '#7A7869');
  vigasErector(b, 7.0, 0.7, -0.12, 0.24);
  for (const s of [-1, 1]) piston(g, V(s * 0.75, -0.6, zb + 0.55), enBrazo(b, s * 0.75, 3.2, -0.12), 0.12);
  for (const s of [-1, 1]) gato(g, s * 1.42, -4.9, zb + 0.4, s * 0.15);
  return normalizar(g, {tipo: 'lanzador'});
};

// ── Irán ─────────────────────────────────────────────────────────────────────────

/**
 * Sejjil (Irán): balístico de alcance medio (≈ 2 000 km) de dos etapas sólidas, 18 m × Ø 1,25 m (CSIS Missile Threat).
 * Cabeza bicónica, faldón entre etapas y cuatro aletas trapezoidales en la cola; gris claro con la cabeza oscura.
 */
const sejjil = suelto((g) => {
  const L = 18;
  const r = 0.625;
  cuerpo(g, 'sejjil', L, [[0, 0.56], [0.3, r], [9.2, r], [9.4, 0.61], [14.2, 0.61], [14.3, 0.6], [15.9, 0.45], [17.6, 0.12], [L, 0.001]],
    '#C9C8BE', [[14.3, 18, '#3F4A3A'], [0, 0.3, '#4A4D49'], [9.2, 9.4, '#3F4A3A']], [3.0, 6.1, 9.3, 11.8, 14.3], ['IRN', 11.5], 44);
  aro(g, std('#9E9D94', 0.5, 0.2), 9.3, 0.625, 0.22);
  conducto(g, std('#8E8F88', 0.5, 0.2), 0.6, 9.0, r, Math.PI / 2, 0.09);
  aletas(g, std('#55594F', 0.5, 0.2), 4, [[r - 0.02, 0.05], [1.35, 0.15], [1.35, 0.6], [r - 0.02, 1.8]], 0.06);
  tobera(g, 0.42, 0.28);
  chorro(g, 0.42, 9, -0.28);
});

/**
 * Emad (Irán): derivado del Shahab-3 con cabeza maniobrable, 15,5 m × Ø 1,25 m (CSIS Missile Threat); propulsante
 * líquido, cabeza en «biberón» con cuatro aletas de control pequeñas y cuatro aletas de cola.
 */
const emad = suelto((g) => {
  const L = 15.5;
  const r = 0.625;
  cuerpo(g, 'emad', L, [[0, 0.56], [0.3, r], [11.2, r], [11.3, 0.6], [12.2, 0.42], [12.6, 0.42], [13.1, 0.5], [14.4, 0.3], [15.2, 0.08], [L, 0.001]],
    '#BCBDB3', [[11.3, 15.5, '#2E3530'], [0, 1.0, '#585D53'], [7.9, 8.0, '#2E3530']], [1.0, 4.4, 7.95, 11.25], ['IRN', 9.5], 44);
  conducto(g, std('#8E8F88', 0.5, 0.2), 1.2, 11.0, r, Math.PI / 2, 0.1);
  aletas(g, std('#5B6056', 0.5, 0.2), 4, [[r - 0.03, 0.05], [1.45, 0.1], [1.45, 0.75], [r - 0.03, 2.2]], 0.07, 0);
  aletas(g, std('#2A302B', 0.5, 0.2), 4, [[0.46, 13.2], [0.7, 13.3], [0.7, 13.5], [0.42, 13.85]], 0.035);
  tobera(g, 0.42, 0.25);
  chorro(g, 0.42, 8, -0.25);
});

/**
 * Fattah-1 (Irán, presentado en junio de 2023 como «hipersónico»): dos etapas sólidas, la segunda con tobera orientable
 * y cabeza cónica larga con cuatro aletas pequeñas. Irán no publica cotas: ≈ 12 m × Ø ≈ 0,8 m (estimado por fotografía,
 * ±0,8 m de largo).
 */
const fattah1 = suelto((g) => {
  const L = 12;
  const r = 0.4;
  cuerpo(g, 'fattah1', L, [[0, 0.36], [0.3, r], [6.9, r], [7.05, 0.385], [8.0, 0.36], [11.6, 0.07], [L, 0.001]], '#E2E1D9',
    [[7.0, 12, '#2C2F31'], [0, 0.3, '#4A4D49'], [4.0, 4.1, '#2C2F31']], [0.3, 2.3, 4.6, 6.95, 8.0], ['IRN', 5.4], 36);
  conducto(g, std('#B5B5AD', 0.5, 0.2), 0.6, 6.7, r, Math.PI / 2, 0.07);
  aletas(g, std('#24272A', 0.5, 0.2), 4, [[0.35, 8.05], [0.6, 8.2], [0.6, 8.4], [0.3, 8.9]], 0.035);
  tobera(g, 0.27, 0.15);
  chorro(g, 0.27, 6, -0.15);
});

/**
 * Khorramshahr-4 («Kheibar», Irán, mayo de 2023): balístico de propulsante líquido hipergólico, ≈ 13 m × Ø 1,5 m
 * (CSIS Missile Threat para la familia Khorramshahr); corto y ancho, sin aletas, con la cabeza tricónica oscura.
 */
const khorramshahr4 = suelto((g) => {
  const L = 13;
  const r = 0.75;
  cuerpo(g, 'khorramshahr4', L, [[0, 0.68], [0.35, r], [8.9, r], [9.0, 0.73], [10.6, 0.6], [12.2, 0.24], [12.85, 0.06], [L, 0.001]],
    '#D0CFC6', [[9.0, 13, '#2F3632'], [0, 0.35, '#4E514D'], [5.5, 5.6, '#2F3632']], [2.6, 5.55, 8.95], ['IRN', 6.8], 44);
  aro(g, std('#A9A89F', 0.5, 0.2), 8.95, 0.75, 0.2);
  for (const a of [Math.PI / 2 - 0.25, Math.PI / 2 + 0.25]) conducto(g, std('#8E8F88', 0.5, 0.2), 0.6, 8.7, r, a, 0.09);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    tobera(g, 0.2, 0.22, Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34);
  }
  chorro(g, 0.6, 8, -0.22);
});

/**
 * Paveh (Irán, febrero de 2023): misil de crucero de largo alcance (1 650 km según el CGRI), de la familia del Soumar y
 * el Hoveyzeh: alas en flecha a media altura, cola en X y el turborreactor colgado bajo la cola. ≈ 7,5 m × Ø ≈ 0,6 m,
 * envergadura ≈ 3 m (estimados por fotografía; ±0,5 m).
 */
const paveh = suelto((g) => {
  const L = 7.5;
  const r = 0.3;
  cuerpo(g, 'paveh', L, [[0, 0.16], [0.6, r], [6.6, r], ...ojiva(6.6, L, r, 10)], '#9DA197', [[6.9, 7.5, '#4B5048'], [3.5, 3.58, '#C9A23A']],
    [0.6, 2.0, 3.5, 5.0, 6.6], ['IRN', 5.6], 32);
  const m = std('#848980', 0.5, 0.25);
  for (const s of [0, Math.PI]) aleta(g, m, [[r, 3.4], [1.5, 2.95], [1.5, 3.2], [r, 4.1]], 0.04, s, 0, 0, 0.0);
  aletas(g, m, 4, [[r - 0.04, 0.6], [0.72, 0.4], [0.72, 0.6], [r - 0.04, 1.15]], 0.03);
  // Turborreactor en su pilón bajo la cola.
  poner(g, perfil([[0.9, -r + 0.05], [1.9, -r + 0.05], [1.6, -r - 0.2], [1.1, -r - 0.2]], 0.08, 0.015, 0), m);
  tornoY(g, std('#3F4440', 0.45, 0.5), [[0.35, 0.12], [0.5, 0.16], [1.75, 0.17], [1.95, 0.15]], 18, 0, 0, -r - 0.33);
  tornoY(g, std('#1E2022', 0.6, 0.5), [[1.95, 0.13], [1.96, 0.001]], 14, 0, 0, -r - 0.33);
  chorro(g, 0.08, 1.2, 0.3, 0, -r - 0.33);
});

// ── Israel ───────────────────────────────────────────────────────────────────────

/**
 * Jericho III (Israel): balístico intercontinental de tres etapas sólidas, 15,5 m × Ø 1,56 m (CSIS Missile Threat).
 * FORMA SUPUESTA: Israel nunca ha mostrado el misil; solo hay fotografías lejanas de los ensayos desde Palmachim
 * (2008-2020), en las que se ve un cuerpo blanco sin aletas saliendo de la nube. Se modela con las proporciones de la
 * familia Shavit/Jericho (etapas sólidas con faldones claros y cofia ojival), sin aletas ni rótulos. Diámetro y largo:
 * los de CSIS (±0,5 m según la fuente); el reparto entre etapas es una conjetura.
 */
const jericho3 = suelto((g) => {
  const L = 15.5;
  const r = 0.78;
  cuerpo(g, 'jericho3', L, [[0, 0.7], [0.3, r], [7.4, r], [7.5, 0.76], [11.4, 0.76], [11.5, 0.72], [12.6, 0.72], ...ojiva(12.6, L, 0.72, 14)],
    '#EEEEEA', [[0, 0.3, '#45484A'], [7.35, 7.55, '#2E3133'], [11.35, 11.55, '#2E3133']], [2.5, 5.0, 7.45, 9.5, 11.45, 12.6], undefined, 44);
  for (const [y, rr] of [[7.45, 0.78], [11.45, 0.76]] as [number, number][]) aro(g, std('#C9C9C4', 0.45, 0.2), y, rr, 0.2);
  conducto(g, std('#C9C9C4', 0.45, 0.2), 0.5, 7.2, r, Math.PI / 2, 0.09);
  tobera(g, 0.5, 0.3);
  chorro(g, 0.5, 9, -0.3);
});

// ── Rusia ────────────────────────────────────────────────────────────────────────

/**
 * RS-24 Yars (SS-29): intercontinental de tres etapas sólidas, ≈ 22,5 m × Ø ≈ 2,0 m (fuentes abiertas; CSIS da
 * 20,9 m para la versión móvil y la del Topol-M es 22,7 m: ±1 m). Verde oscuro, cabeza ojival con la cofia.
 */
const misilYars = (g: THREE.Object3D) => {
  const L = 22.5;
  const r = 0.95;
  cuerpo(g, 'yars', L, [[0, 0.86], [0.4, r], [10.8, r], [10.9, 0.9], [16.4, 0.9], [16.5, 0.86], [18.4, 0.86], ...ojiva(18.4, L, 0.86, 16)],
    '#4C5642', [[0, 0.4, '#30352C'], [10.75, 10.95, '#2A2E28'], [16.35, 16.55, '#2A2E28'], [18.4, 22.5, '#5D6652']],
    [3.6, 7.2, 10.85, 13.6, 16.45, 18.4], undefined, 44);
  conducto(g, std('#3F4837', 0.5, 0.2), 0.6, 10.6, r, Math.PI / 2, 0.11);
  conducto(g, std('#3F4837', 0.5, 0.2), 11.1, 16.2, 0.9, Math.PI / 2, 0.09);
  tobera(g, 0.65, 0.4);
};
const yars = suelto((g) => {
  misilYars(g);
  chorro(g, 0.65, 12, -0.4);
});

/**
 * Yars: lanzador móvil sobre MZKT-79221 (16×16, 22,7 × 3,4 m; ficha del fabricante) con el contenedor de ≈ 22 m ×
 * Ø ≈ 2,3 m en marcha (estimado). Cabina ancha con el capó corto de los MZKT, ocho ejes en dos grupos y gatos.
 */
const yarsTel = () => {
  const g = new THREE.Group();
  const z = chasisPesado(g, {R: 0.78, ejes: [9.7, 8.0, 6.3, 4.6, -1.9, -3.6, -5.3, -7.0], via: 1.38, ancho: 3.35, yF: 11.15, yR: -11.4,
    nariz: true, cab: {largo: 2.8, ret: 0.55, incl: 0.4, filas: 1}});
  for (const s of [-1, 1]) {
    modulo(g, 0.55, 3.6, 0.9, s * 1.35, 1.35, z);
    poner(g, geoCilY(0.3, 1.6, 16), camo(), s * 1.3, -9.2, 1.2);
  }
  modulo(g, 3.1, 1.4, 1.4, 0, 7.4, z);
  const b = brazo(g, -11.9, z + 1.35, 0);
  contenedor(b, pinturaContenedor(), 1.15, 18.7, 7, 0, 0, 28);
  culata(b, 1.15, 0, 0);
  for (const y of [1.5, 7.0, 12.5, 17.5]) abrazadera(b, 1.2, y, 0.4);
  for (const s of [-1, 1]) {
    cajaS(g, camo(), 0.4, 17.5, 0.45, s * 0.82, -2.6, z, 0, 0.15);
    piston(g, V(s * 0.82, 5.6, z + 0.5), V(s * 0.82, -1.0, z + 0.55), 0.24);
    for (const y of [-10.6, 5.6]) gato(g, s * 1.72, y, 1.5, s * 0.25);
  }
  return normalizar(g, {tipo: 'lanzador'});
};

/**
 * RS-28 Sarmat (SS-X-29): intercontinental pesado de silo, de propulsante líquido; ≈ 35,5 m × Ø 3,0 m (CSIS Missile
 * Threat; cifras rusas no confirmadas). Dos etapas, cofia ojival grande y faldón de cola.
 */
const sarmat = suelto((g) => {
  const L = 35.5;
  const r = 1.5;
  cuerpo(g, 'sarmat', L, [[0, 1.36], [0.5, r], [21.0, r], [21.1, 1.46], [28.0, 1.46], [28.1, 1.5], [30.0, 1.5], ...ojiva(30.0, L, 1.5, 16)],
    '#5A604F', [[0, 0.5, '#3A3E34'], [20.95, 21.15, '#E1E0D6'], [28.0, 35.5, '#D8D8CE']], [5.2, 10.5, 15.8, 21.05, 24.5, 28.05], undefined, 48);
  for (const a of [Math.PI / 2 - 0.35, Math.PI / 2 + 0.35]) conducto(g, std('#474D3F', 0.5, 0.2), 0.8, 20.6, r, a, 0.14);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    tobera(g, 0.45, 0.55, Math.cos(a) * 0.72, 0, Math.sin(a) * 0.72);
  }
  chorro(g, 1.3, 18, -0.55);
});

/**
 * 3M22 Zircon (Tsirkon): misil antibuque hipersónico de estatorreactor de combustión supersónica. Cotas estimadas por los
 * restos fotografiados en Kiev (2024) y el tamaño de la celda 3S14: ≈ 9 m con el acelerador, Ø ≈ 0,6 m (±1 m de largo).
 * Proa en cuña con la toma ventral, aletas de cola pequeñas y acelerador con sus aletas.
 */
const zircon = suelto((g) => {
  const L = 9;
  const r = 0.3;
  cuerpo(g, 'zircon', L, [[0, 0.27], [0.08, r], [2.2, r], [2.25, 0.29], [2.3, r], [7.2, r], [8.6, 0.13], [L, 0.03]], '#5C6166',
    [[0, 2.25, '#40454A'], [7.2, 9, '#2E3236']], [2.25, 4.0, 5.6, 7.2], undefined, 32);
  const m = std('#4C5156', 0.5, 0.25);
  // Toma ventral de la cuña y cajón del estatorreactor bajo el cuerpo.
  poner(g, perfil([[2.6, -r * 0.5], [2.9, -r - 0.12], [6.6, -r - 0.12], [7.0, -r * 0.4]], 0.34, 0.03, 0), m);
  poner(g, memo('bocaZircon', () => conAO(new THREE.PlaneGeometry(0.28, 0.1).rotateX(Math.PI / 2).rotateZ(Math.PI), false)),
    std('#121314', 0.9), 0, 6.62, -r - 0.07);
  aletas(g, m, 4, [[r - 0.01, 2.35], [0.62, 2.45], [0.62, 2.62], [r - 0.01, 2.95]], 0.03);
  aletas(g, std('#3A3E42', 0.5, 0.25), 4, [[r - 0.01, 0.05], [0.72, 0.12], [0.72, 0.38], [r - 0.01, 0.85]], 0.035, 0);
  tobera(g, 0.2, 0.1);
  chorro(g, 0.2, 4, -0.1);
});

/**
 * Kh-101 (Rusia): misil de crucero furtivo lanzado desde Tu-95MS y Tu-160, 7,45 m de largo, envergadura ≈ 3 m (fichas
 * de fuentes abiertas). Cuerpo facetado de ≈ 0,74 m, alas plegables bajo el vientre desplegadas, cola en X y el motor
 * TRDD-50 colgado bajo la cola. Gris azulado.
 */
const kh101 = suelto((g) => {
  const m = lisa('#7D858B', 0.5);
  facetado(g, m, [[0, 0.3], [0.5, 0.48], [6.4, 0.52], [7.0, 0.4], [7.35, 0.16], [7.45, 0.001]], 6, 0.74, 0.62);
  const a = lisa('#6E767C', 0.5);
  for (const s of [0, Math.PI]) aleta(g, a, [[0.3, 3.7], [1.5, 3.45], [1.5, 3.65], [0.3, 4.3]], 0.04, s, 0, 0, -0.12);
  aletas(g, a, 4, [[0.2, 0.25], [0.62, 0.15], [0.62, 0.35], [0.2, 0.85]], 0.03);
  poner(g, perfil([[0.9, -0.12], [1.9, -0.12], [1.65, -0.42], [1.15, -0.42]], 0.09, 0.015, 0), a);
  tornoY(g, std('#3F4448', 0.45, 0.5), [[0.4, 0.13], [0.55, 0.17], [1.85, 0.18], [2.05, 0.16]], 18, 0, 0, -0.55);
  tornoY(g, std('#1E2022', 0.6, 0.5), [[2.05, 0.14], [2.06, 0.001]], 14, 0, 0, -0.55);
  chorro(g, 0.09, 1.3, 0.4, 0, -0.55);
});

// ── Estados Unidos ───────────────────────────────────────────────────────────────

/**
 * LGM-30G Minuteman III: intercontinental de tres etapas sólidas, 18,2 m × Ø 1,67 m (ficha de la Fuerza Aérea de
 * EE. UU.). Etapas gris oscuro con los faldones claros, cofia de la cabeza Mk 21 blanca y rótulo.
 */
const misilMinuteman = (g: THREE.Object3D) => {
  const L = 18.2;
  const r = 0.835;
  cuerpo(g, 'minuteman3', L, [[0, 0.78], [0.3, r], [7.5, r], [7.6, 0.66], [7.8, 0.66], [11.6, 0.66], [11.7, 0.56], [11.9, 0.56], [14.2, 0.56],
    [14.3, 0.66], [15.6, 0.66], [17.6, 0.2], [18.05, 0.05], [L, 0.001]], '#45484B',
  [[14.3, 18.2, '#E3E3DE'], [7.5, 7.85, '#B4B6B4'], [11.6, 11.95, '#B4B6B4'], [3.6, 3.75, '#E3E3DE']], [2.2, 4.8, 7.55, 9.6, 11.65, 14.25],
  ['USA', 9.4], 44);
  conducto(g, std('#5A5D60', 0.5, 0.25), 0.5, 7.3, r, Math.PI / 2, 0.1);
  conducto(g, std('#5A5D60', 0.5, 0.25), 7.9, 11.5, 0.66, Math.PI / 2, 0.08);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    tobera(g, 0.24, 0.3, Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42);
  }
};
const minuteman3 = suelto((g) => {
  misilMinuteman(g);
  chorro(g, 0.75, 10, -0.3);
});

/**
 * Minuteman III en su silo (Launch Facility): el misil sale del tubo (Ø 3,66 m, ≈ 24 m de hondo) con el chorro dentro
 * y la nube de vapor en la boca; tapa de hormigón de ≈ 110 t corrida sobre sus raíles, brocal, explanada de grava y
 * hormigón, mástil de antenas, sensores y la valla. ≈ 22 × 15 m de recinto (estimado por fotografía aérea de los silos
 * de Malmstrom, Minot y F. E. Warren).
 */
const minutemanSilo = () => {
  const g = new THREE.Group();
  const hormigon = lisa('#B8B3A8', 0.85);
  const grava = lisa('#A39C8E', 0.95);
  cajaS(g, grava, 15.0, 22.0, 0.15, 0, 0, 0, 0, 0.05);
  cajaS(g, hormigon, 10.0, 13.0, 0.35, 0, 1.0, 0.0, 0, 0.04);
  // Brocal del silo: anillo de hormigón con la boca oscura.
  const v = new THREE.Group();
  v.rotation.x = Math.PI / 2;
  g.add(v);
  tornoY(v, hormigon, [[0.0, 2.9], [0.55, 2.9], [0.75, 2.7], [0.75, 1.9], [0.0, 1.83]], 40, 0, 0, -1.0);
  tornoY(v, std('#141515', 0.95), [[0.05, 1.86], [0.06, 0.001]], 32, 0, 0, -1.0);
  // Tapa corrida hacia atrás sobre sus raíles.
  for (const s of [-1, 1]) caja(g, acero(), 0.25, 9.0, 0.3, s * 2.0, -3.3, 0.35);
  cajaS(g, hormigon, 4.6, 4.4, 1.0, 0, -5.4, 0.62, 0, 0.06);
  caja(g, oscuro(), 4.4, 0.12, 0.08, 0, -3.2, 1.62);
  // Misil saliendo, con la nube en la boca y el chorro dentro del tubo.
  const m = new THREE.Group();
  m.position.set(0, -1.0, 0.25);
  v.add(m);
  misilMinuteman(m);
  chorro(m, 0.8, 6, -0.3);
  const humo = mat('humo', () => new THREE.MeshStandardMaterial({color: '#E4E0D8', roughness: 1, transparent: true, opacity: 0.9,
    vertexColors: true}));
  const r = azar(77);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + r() * 0.3;
    const d = 2.6 + r() * 1.2;
    const s = 0.9 + r() * 0.8;
    poner(g, memo('nube', () => conAO(new THREE.IcosahedronGeometry(1, 2), false)), humo, Math.cos(a) * d, 1.0 + Math.sin(a) * d, 0.5 + r() * 0.6)
      .scale.set(s, s, s * 0.7);
  }
  // Mástil de antenas, armario de sensores y valla perimetral.
  cilindro(g, oscuro(), 0.12, 0.1, 9.0, 4.2, 6.5, 0.35, 8);
  for (const zz of [3.5, 6.0, 8.5]) caja(g, acero(), 1.0, 0.08, 0.08, 4.2, 6.5, zz);
  cajaS(g, lisa('#D6D2C6', 0.6), 1.2, 1.6, 1.6, -3.6, 6.4, 0.35, 0, 0.08);
  for (const [x, y] of [[-3.6, -6.5], [3.6, -6.5], [-3.6, 8.0], [3.6, 7.6]]) cilindro(g, acero(), 0.08, 0.08, 1.2, x, y, 0.35, 8);
  const xs = [-7.2, 7.2];
  const ys = [-10.7, 10.7];
  for (const x of xs) for (let y = ys[0]; y <= ys[1] + 0.01; y += 2.675) cilindro(g, acero(), 0.05, 0.05, 2.2, x, y, 0.15, 6);
  for (const y of ys) for (let x = xs[0]; x <= xs[1] + 0.01; x += 2.4) cilindro(g, acero(), 0.05, 0.05, 2.2, x, y, 0.15, 6);
  // Malla de simple torsión: rombos de alambre con transparencia por recorte (proyectada en metros, 1 m por tesela).
  const malla = mat('malla', () => {
    const t = lienzo('malla', 128, 128, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.strokeStyle = 'rgba(150,155,158,1)';
      c.lineWidth = 2.2;
      for (let i = -8; i <= 16; i++) {
        c.beginPath();
        c.moveTo(i * 16, 0);
        c.lineTo(i * 16 + h, h);
        c.moveTo(i * 16, h);
        c.lineTo(i * 16 + h, 0);
        c.stroke();
      }
    });
    const m = new THREE.MeshStandardMaterial({map: t, alphaTest: 0.35, roughness: 0.5, metalness: 0.6, vertexColors: true,
      side: THREE.DoubleSide});
    m.userData.triplanar = 1;
    return m;
  });
  for (const x of xs) caja(g, malla, 0.02, 21.4, 2.0, x, 0, 0.2);
  for (const y of ys) caja(g, malla, 14.4, 0.02, 2.0, 0, y, 0.2);
  return normalizar(g, {tipo: 'lanzador'});
};

/**
 * LGM-35A Sentinel (Northrop Grumman): sucesor del Minuteman III, en desarrollo. Sin cotas publicadas: ha de caber en
 * los silos del Minuteman, así que ≈ 18 m × Ø ≈ 1,7 m (estimado; la forma, de las ilustraciones del fabricante). Tres
 * etapas sólidas blancas y cofia ojival.
 */
const sentinel = suelto((g) => {
  const L = 18;
  const r = 0.85;
  cuerpo(g, 'sentinel', L, [[0, 0.78], [0.3, r], [8.2, r], [8.3, 0.8], [12.6, 0.8], [12.7, 0.74], [14.4, 0.74], ...ojiva(14.4, L, 0.74, 14)],
    '#EDEDE9', [[0, 0.3, '#404346'], [8.15, 8.35, '#33373A'], [12.55, 12.75, '#33373A'], [14.4, 18, '#C9CBCC']], [2.7, 5.4, 8.25, 10.4, 12.65, 14.4],
    ['USA', 10.2], 44);
  conducto(g, std('#C9CACA', 0.45, 0.2), 0.5, 8.0, r, Math.PI / 2, 0.1);
  tobera(g, 0.56, 0.32);
  chorro(g, 0.56, 9, -0.32);
});

/**
 * LRHW Dark Eagle (Ejército de EE. UU.): misil de dos etapas con el planeador hipersónico común (C-HGB). Ø 0,88 m (34,5
 * pulgadas, dato oficial); largo ≈ 10 m (estimado, ±0,7 m). Blanco con el planeador bicónico oscuro.
 */
const misilDarkEagle = (g: THREE.Object3D) => {
  const L = 10;
  const r = 0.44;
  cuerpo(g, 'darkeagle', L, [[0, 0.4], [0.25, r], [4.6, r], [4.7, 0.43], [7.3, 0.43], [7.35, 0.42], [8.4, 0.31], [9.8, 0.06], [L, 0.001]],
    '#ECEBE6', [[7.35, 10, '#2B2E31'], [0, 0.25, '#45484A'], [4.6, 4.75, '#2B2E31']], [1.6, 3.1, 4.65, 6.0, 7.35], ['USA', 6.0], 36);
  conducto(g, std('#C6C6C1', 0.45, 0.2), 0.5, 4.4, r, Math.PI / 2, 0.07);
  aletas(g, std('#3C4043', 0.5, 0.2), 4, [[r - 0.02, 0.05], [0.72, 0.12], [0.72, 0.35], [r - 0.02, 0.75]], 0.04);
  tobera(g, 0.3, 0.18);
};
const darkEagle = suelto((g) => {
  misilDarkEagle(g);
  chorro(g, 0.3, 6, -0.18);
});

/**
 * Dark Eagle: lanzador de la batería (TEL) sobre semirremolque M870A4 modificado con dos contenedores de ≈ 11,5 m ×
 * Ø ≈ 1,1 m, enganchado a la tractora M983A4 HEMTT; ≈ 21 m en conjunto (estimado por fotografía del Ejército; ±1 m).
 */
const darkEagleTel = () => {
  const g = new THREE.Group();
  hemtt(g, 9.4, [8.25, 6.75, 2.95, 1.5], 2.2);
  const z = 1.62;
  semirremolque(g, {yF: 3.6, yR: -11.4, z, ejes: [-7.6, -8.9, -10.2], R: 0.55, ancho: 2.6});
  modulo(g, 2.4, 1.5, 1.35, 0, 2.3, z + 0.18);
  const b = brazo(g, -11.6, z + 0.18 + 0.85, 0);
  const m = pinturaContenedor();
  for (const x of [-0.62, 0.62]) {
    contenedor(b, m, 0.55, 11.5, 4, x, 0, 24);
    culata(b, 0.55, 0, x);
  }
  for (const y of [1.2, 5.8, 10.4]) {
    caja(b, camo(), 2.5, 0.25, 0.2, 0, y, -0.75);
    for (const s of [-1, 1]) caja(b, camo(), 0.12, 0.25, 1.0, s * 1.24, y, -0.65);
  }
  vigasErector(b, 11.2, 0.6, -0.85, 0.24);
  for (const s of [-1, 1]) {
    piston(g, V(s * 0.6, 1.0, z + 0.4), V(s * 0.6, -4.0, z + 0.45), 0.16);
    gato(g, s * 1.45, -11.0, z - 0.05, s * 0.2);
    gato(g, s * 1.45, -0.5, z - 0.05, s * 0.2);
  }
  return normalizar(g, {tipo: 'lanzador'});
};

/**
 * MGM-140 ATACMS (Lockheed Martin): balístico táctico lanzado desde HIMARS o M270, 3,98 m × Ø 0,61 m (ficha de
 * Lockheed Martin); cuatro aletas de control en la cola (envergadura ≈ 1,4 m, estimada). Verde oliva con la ojiva gris.
 */
const atacms = suelto((g) => {
  const L = 3.98;
  const r = 0.305;
  cuerpo(g, 'atacms', L, [[0, 0.28], [0.12, r], [2.5, r], ...ojiva(2.5, L, r, 10)], '#5D6447', [[2.5, 3.98, '#8A8F8C'], [0, 0.12, '#3B4030'],
    [1.75, 1.82, '#C9A23A']], [0.12, 1.0, 1.8, 2.5], undefined, 32);
  conducto(g, std('#4D543B', 0.5, 0.2), 0.4, 2.4, r, Math.PI / 2, 0.06);
  aletas(g, std('#4D543B', 0.5, 0.2), 4, [[r - 0.02, 0.06], [0.7, 0.12], [0.7, 0.4], [r - 0.02, 0.62]], 0.035);
  tobera(g, 0.2, 0.08);
  chorro(g, 0.2, 3, -0.08);
});

/**
 * PrSM (Precision Strike Missile, Lockheed Martin): sustituto del ATACMS, dos por contenedor; 3,96 m (13 pies) ×
 * Ø ≈ 0,43 m (estimado por el contenedor). Esbelto, ojiva larga y cuatro aletas pequeñas plegables en la cola.
 */
const prsm = suelto((g) => {
  const L = 3.96;
  const r = 0.215;
  cuerpo(g, 'prsm', L, [[0, 0.19], [0.1, r], [2.6, r], ...ojiva(2.6, L, r, 12)], '#E4E4DF', [[3.3, 3.96, '#33373A'], [0, 0.1, '#55585A'],
    [2.0, 2.06, '#C9A23A']], [0.1, 1.2, 2.0, 2.6], undefined, 28);
  conducto(g, std('#C3C4C0', 0.45, 0.2), 0.3, 2.5, r, Math.PI / 2, 0.05);
  aletas(g, std('#3A3E41', 0.5, 0.2), 4, [[r - 0.01, 0.05], [0.42, 0.1], [0.42, 0.3], [r - 0.01, 0.42]], 0.025);
  tobera(g, 0.14, 0.06);
  chorro(g, 0.14, 2.6, -0.06);
});

/**
 * AGM-158B JASSM-ER (Lockheed Martin): misil de crucero furtivo, 4,27 m, envergadura 2,4 m (ficha de Lockheed Martin);
 * cuerpo trapecial de ≈ 0,55 × 0,45 m, alas en flecha sobre el lomo, deriva única plegable, toma ventral y proa del
 * buscador infrarrojo. Gris.
 */
const jassm = suelto((g) => {
  const m = lisa('#7A8085', 0.5);
  facetado(g, m, [[0, 0.25], [0.2, 0.42], [3.4, 0.45], [3.95, 0.3], [4.2, 0.12], [4.27, 0.001]], 4, 0.68, 0.56);
  buscador(g, 4.17, 0.07);
  const a = lisa('#6B7176', 0.5);
  for (const s of [0, Math.PI]) aleta(g, a, [[0.2, 1.8], [1.2, 1.35], [1.2, 1.55], [0.2, 2.35]], 0.03, s, 0, 0, 0.13);
  aleta(g, a, [[0.18, 0.05], [0.62, 0.0], [0.62, 0.2], [0.18, 0.55]], 0.03, Math.PI / 2);
  tomaVentral(g, a, 0.9, 0.7, 0.19, 0.28);
  tornoY(g, std('#2E3032', 0.4, 0.6), [[-0.04, 0.09], [0.02, 0.11]], 14);
});

/**
 * AGM-84 Harpoon (Boeing): antibuque lanzado desde avión, 3,84 m × Ø 0,343 m, envergadura 0,914 m (ficha de la Armada de
 * EE. UU.; la versión de buque, RGM-84, lleva además un acelerador: 4,63 m). Alas y aletas cruciformes, toma ventral.
 */
const harpoon = suelto((g) => {
  const L = 3.84;
  const r = 0.1715;
  cuerpo(g, 'harpoon', L, [[0, 0.15], [0.08, r], [3.2, r], [3.75, 0.11], [L, 0.03]], '#DCDDD8', [[3.2, 3.84, '#3A3D40'], [0, 0.08, '#55585A'],
    [2.5, 2.56, '#C9A23A']], [0.6, 1.5, 2.5, 3.2], undefined, 28);
  const m = std('#BEC1BE', 0.45, 0.25);
  aletas(g, m, 4, [[r - 0.01, 1.7], [0.457, 1.95], [0.457, 2.1], [r - 0.01, 2.15]], 0.02);
  aletas(g, m, 4, [[r - 0.01, 0.04], [0.38, 0.1], [0.38, 0.25], [r - 0.01, 0.4]], 0.018);
  tomaVentral(g, m, 0.75, 0.55, r, 0.18);
  tornoY(g, std('#2E3032', 0.4, 0.6), [[-0.04, 0.07], [0, 0.09]], 14);
});

/**
 * Kh-35 Uran (3M24, Zvezda; el «Harpoonski»): antibuque subsónico. Versión de buque 3M24 con su acelerador: 4,4 m,
 * Ø 0,42 m, envergadura 1,33 m (ficha de Tactical Missiles Corp. / Wikipedia «Kh-35»). Morro ojival corto con el radar
 * ARGS-35, cuatro alas cruciformes rectangulares plegables a mitad del cuerpo, cuatro timones en la cola, toma ventral
 * del turborreactor y el acelerador sólido corto con sus cuatro aletas. Pintura gris claro de la marina vietnamita.
 */
const kh35 = suelto((g) => {
  const L = 4.4;
  const r = 0.21;
  cuerpo(g, 'kh35', L, [[0, 0.17], [0.05, 0.2], [0.55, 0.2], [0.6, r], [3.75, r], [4.15, 0.15], [4.32, 0.07], [L, 0.02]], '#CFD3CF',
    [[0, 0.6, '#5E6461'], [3.75, L, '#E8E8E2'], [2.2, 2.26, '#B23A2E']], [0.6, 1.3, 2.4, 3.75], undefined, 28);
  const m = std('#BFC3BF', 0.45, 0.25);
  aletas(g, m, 4, [[r - 0.01, 1.85], [0.665, 1.95], [0.665, 2.45], [r - 0.01, 2.6]], 0.02);
  aletas(g, m, 4, [[r - 0.01, 0.62], [0.42, 0.66], [0.42, 0.9], [r - 0.01, 1.05]], 0.018);
  aletas(g, std('#3E4240', 0.5, 0.3), 4, [[0.19, 0.02], [0.4, 0.04], [0.4, 0.28], [0.19, 0.42]], 0.016);
  tomaVentral(g, m, 1.15, 0.8, r, 0.22);
  tornoY(g, std('#2E3032', 0.4, 0.6), [[-0.04, 0.08], [0, 0.1]], 14);
});

/**
 * RBS 15 Mk3 (Saab / Diehl): antibuque de las corbetas Visby y de las baterías costeras suecas. 4,33 m, Ø 0,5 m,
 * envergadura 1,4 m (ficha de Saab). Morro ojival con radar, dos pares de alas en flecha cruciformes muy atrás, cuatro
 * timones en flecha en la cola y la toma del turborreactor TRI 60 bajo el cuerpo; los dos aceleradores laterales del
 * lanzamiento desde buque se sueltan nada más salir y no se modelan.
 */
const rbs15 = suelto((g) => {
  const L = 4.33;
  const r = 0.25;
  cuerpo(g, 'rbs15', L, [[0, 0.2], [0.06, 0.24], [0.15, r], [3.45, r], ...ojiva(3.45, L, r, 10)], '#C9CDC8',
    [[3.45, L, '#E4E4DE'], [0, 0.15, '#4A4E4C'], [2.9, 2.95, '#C9A23A']], [0.15, 1.2, 2.3, 3.45], undefined, 30);
  const m = std('#B9BDB8', 0.45, 0.25);
  aletas(g, m, 4, [[r - 0.01, 1.05], [0.7, 0.85], [0.7, 1.05], [r - 0.01, 2.05]], 0.022);
  aletas(g, m, 4, [[r - 0.01, 0.0], [0.47, -0.08], [0.47, 0.1], [r - 0.01, 0.55]], 0.018, 0);
  tomaVentral(g, m, 0.75, 0.75, r, 0.24);
  tornoY(g, std('#2E3032', 0.4, 0.6), [[-0.04, 0.09], [0, 0.11]], 14);
});

/**
 * SM-6 (RIM-174 ERAM, Raytheon): interceptor y antibuque lanzado desde VLS; 6,55 m con el acelerador Mk 72, Ø 0,34 m
 * (misil) y 0,53 m (acelerador), envergadura 1,57 m (aletas del acelerador). Fichas de Raytheon y de la Armada.
 */
const sm6 = suelto((g) => {
  const L = 6.55;
  cuerpo(g, 'sm6', L, [[0, 0.24], [0.08, 0.265], [1.7, 0.265], [1.8, 0.17], [5.3, 0.17], ...ojiva(5.3, L, 0.17, 10)], '#E5E5E0',
    [[0, 1.8, '#EDEDE8'], [5.95, 6.55, '#2D3033'], [3.4, 3.48, '#C9A23A'], [1.75, 1.85, '#3A3D40']], [0.9, 1.8, 3.0, 4.2, 5.3], undefined, 32);
  const m = std('#C8C9C5', 0.45, 0.2);
  aletas(g, m, 4, [[0.25, 0.08], [0.785, 0.15], [0.785, 0.45], [0.25, 0.75]], 0.03);
  aletas(g, m, 4, [[0.16, 1.95], [0.5, 2.05], [0.5, 2.3], [0.16, 2.5]], 0.02);
  aletas(g, m, 4, [[0.16, 2.6], [0.26, 2.7], [0.26, 4.3], [0.16, 4.6]], 0.012);
  tobera(g, 0.18, 0.1);
  chorro(g, 0.18, 3.2, -0.1);
});

// ── China ────────────────────────────────────────────────────────────────────────

/**
 * Cuña de planeador (waverider): de la sección `base` (polígono [x, z] cerrado, en y = yBase) a la punta [y, z], con
 * caras planas (normales por cara) y la tapa de la base.
 */
const cuna = (base: [number, number][], yBase: number, punta: [number, number]) => memo(`cuna${JSON.stringify(base)}|${yBase}|${punta}`, () => {
  const v: number[] = [];
  const n = base.length;
  for (let i = 0; i < n; i++) {
    const [x0, z0] = base[i];
    const [x1, z1] = base[(i + 1) % n];
    v.push(x0, yBase, z0, x1, yBase, z1, 0, punta[0], punta[1]);
  }
  const [cx, cz] = [0, base.reduce((a, b) => a + b[1], 0) / n];
  for (let i = 0; i < n; i++) {
    const [x0, z0] = base[i];
    const [x1, z1] = base[(i + 1) % n];
    v.push(x1, yBase, z1, x0, yBase, z0, cx, yBase, cz);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2));
  geo.computeVertexNormals();
  return conAO(geo, false);
});

/**
 * DF-17 (China): balístico de alcance medio con planeador hipersónico DF-ZF, 11 m × Ø 0,88 m (CSIS Missile Threat).
 * Primera etapa verde oliva y el planeador en cuña achatada de fondo plano, con dos aletas grandes de cola y dos dorsales.
 */
const misilDf17 = (g: THREE.Object3D) => {
  const r = 0.44;
  cuerpo(g, 'df17', 11, [[0, 0.4], [0.35, r], [7.0, r], [7.05, 0.42], [7.3, 0.42]], '#596350', [[0, 0.35, '#3A4135'], [6.9, 7.3, '#E2E1DA']],
    [2.4, 4.7, 7.0], undefined, 36);
  conducto(g, std('#4A5342', 0.5, 0.2), 0.5, 6.8, r, Math.PI / 2, 0.07);
  aletas(g, std('#4A5342', 0.5, 0.2), 4, [[r - 0.02, 0.05], [0.68, 0.15], [0.68, 0.4], [r - 0.02, 0.8]], 0.035);
  // Planeador DF-ZF en cuña (waverider), según las fotografías del desfile de 2019: planta triangular de ≈ 3,6 m,
  // vientre plano, lomo facetado (dos caras laterales bajas, dos altas y un lomo estrecho) y la punta algo caída.
  // Cotas del planeador estimadas (±0,3 m): base de ≈ 1,0 × 0,6 m sobre el adaptador del acelerador.
  const pl = lisa('#DEDDD5', 0.45);
  tornoY(g, pl, [[7.25, 0.43], [7.42, 0.41], [7.43, 0.001]], 36);
  const base: [number, number][] = [[-0.5, -0.3], [-0.33, 0.08], [-0.12, 0.3], [0.12, 0.3], [0.33, 0.08], [0.5, -0.3]];
  poner(g, cuna(base, 7.42, [10.95, -0.08]), pl);
  // Borde de ataque oscuro (protección térmica) a lo largo de las aristas inferiores.
  for (const sg of [-1, 1]) barra(g, std('#3A3C3E', 0.5, 0.3), V(sg * 0.5, 7.45, -0.3), V(0, 10.93, -0.085), 0.018, 5);
  // Aletas traseras: dos grandes en las aristas del vientre, abiertas hacia abajo, y dos dorsales pequeñas en V.
  for (const sg of [-1, 1]) {
    aleta(g, pl, [[0.5, 7.42], [1.0, 7.38], [1.0, 7.62], [0.5, 8.45]], 0.04, sg > 0 ? -0.5 : Math.PI + 0.5, 0, 0, -0.04);
    aleta(g, pl, [[0.26, 7.45], [0.6, 7.43], [0.6, 7.6], [0.26, 8.05]], 0.03, Math.PI / 2 - sg * 0.6, 0, 0, 0.0);
  }
  tobera(g, 0.3, 0.18);
};
const df17 = suelto((g) => {
  misilDf17(g);
  chorro(g, 0.3, 6, -0.18);
});

/**
 * DF-17: TEL de cinco ejes (10×10) con el misil al descubierto en su cuna (desfile de 2019); ≈ 15 × 3,1 m (estimado por
 * fotografía; ±0,6 m).
 */
const df17Tel = () => {
  const g = new THREE.Group();
  const z = chasisPesado(g, {R: 0.66, ejes: [5.6, 4.1, 0.2, -1.3, -2.8], via: 1.3, ancho: 3.1, yF: 7.2, yR: -6.6, cab: {largo: 3.0}});
  for (const s of [-1, 1]) {
    modulo(g, 0.55, 1.8, 0.8, s * 1.22, -4.5, z);
    poner(g, geoCilY(0.26, 1.3, 16), camo(), s * 1.18, 2.2, 1.05);
  }
  modulo(g, 2.8, 1.0, 1.1, 0, 3.4, z);
  const b = brazo(g, -7.6, z + 1.0, 0);
  misilDf17(b);
  for (const y of [1.6, 5.4]) abrazadera(b, 0.46, y, 0.3);
  for (const s of [-1, 1]) {
    cajaS(g, camo(), 0.3, 9.0, 0.35, s * 0.55, -2.4, z, 0, 0.15);
    piston(g, V(s * 0.55, 2.4, z + 0.4), V(s * 0.55, -2.4, z + 0.45), 0.15);
    gato(g, s * 1.6, -6.0, 1.4, s * 0.2);
  }
  return normalizar(g, {tipo: 'lanzador'});
};

/**
 * DF-5C (China): intercontinental pesado de silo y propulsante líquido, de la familia DF-5 (32,6 m × Ø 3,35 m, CSIS
 * Missile Threat); presentado en el desfile de septiembre de 2025 en tres tramos. Dos etapas, cofia ojival de las
 * cabezas múltiples y cuatro aletas estabilizadoras en la cola.
 */
const df5c = suelto((g) => {
  const L = 32.6;
  const r = 1.675;
  cuerpo(g, 'df5c', L, [[0, 1.55], [0.4, r], [20.2, r], [20.3, 1.62], [26.2, 1.62], [26.3, 1.55], [28.0, 1.55], ...ojiva(28.0, L, 1.55, 16)],
    '#56614D', [[0, 0.4, '#3A4135'], [20.15, 20.35, '#E2E1DA'], [26.2, 32.6, '#E4E3DC']], [5.0, 10.0, 15.1, 20.25, 23.2, 26.25], undefined, 48);
  for (const a of [Math.PI / 2 - 0.3, Math.PI / 2 + 0.3]) conducto(g, std('#48523F', 0.5, 0.2), 0.8, 19.8, r, a, 0.14);
  aletas(g, std('#48523F', 0.5, 0.2), 4, [[r - 0.03, 0.1], [2.8, 0.25], [2.8, 1.2], [r - 0.03, 3.0]], 0.09);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    tobera(g, 0.42, 0.6, Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8);
  }
  chorro(g, 1.4, 18, -0.6);
});

/**
 * YJ-21 (China): antibuque hipersónico lanzado desde las celdas verticales de los destructores Tipo 055. Cotas
 * estimadas por las fotografías de 2022 y por la celda (≈ 9 m × Ø ≈ 0,7 m; ±1 m): acelerador con cuatro aletas y
 * cabeza cónica larga con cuatro aletas de control.
 */
const yj21 = suelto((g) => {
  const L = 9;
  const r = 0.35;
  cuerpo(g, 'yj21', L, [[0, 0.32], [0.25, r], [5.2, r], [5.3, 0.33], [5.6, 0.32], [8.7, 0.06], [L, 0.001]], '#E2E2DC',
    [[0, 0.25, '#45484A'], [5.15, 5.6, '#3A3E41'], [7.6, 9, '#7D8285']], [1.8, 3.5, 5.25, 5.6], undefined, 32);
  conducto(g, std('#C1C2BE', 0.45, 0.2), 0.4, 5.0, r, Math.PI / 2, 0.06);
  aletas(g, std('#3A3E41', 0.5, 0.2), 4, [[r - 0.02, 0.05], [0.78, 0.12], [0.78, 0.42], [r - 0.02, 0.9]], 0.035);
  aletas(g, std('#3A3E41', 0.5, 0.2), 4, [[0.3, 5.65], [0.52, 5.75], [0.52, 5.95], [0.27, 6.4]], 0.025);
  tobera(g, 0.24, 0.14);
  chorro(g, 0.24, 5, -0.14);
});

// ── Corea del Norte ──────────────────────────────────────────────────────────────

/**
 * KN-23 (Hwasong-11Ga, Corea del Norte): balístico de corto alcance de trayectoria deprimida, de aspecto parecido al
 * Iskander; ≈ 7,5 m × Ø ≈ 0,95 m (estimado por fotografía; CSIS da 7,5 m; ±0,3 m). Cuerpo ojival, cono de cola y
 * cuatro aletas pequeñas con timones de chorro; verde grisáceo.
 */
const misilKn23 = (g: THREE.Object3D) => {
  const L = 7.5;
  const r = 0.475;
  cuerpo(g, 'kn23', L, [[0, 0.36], [0.4, 0.44], [0.7, r], [4.9, r], ...ojiva(4.9, L, r, 12)], '#5C6252', [[0, 0.7, '#3E433A'], [4.85, 4.95, '#2A2D28']],
    [1.7, 3.4, 4.9, 6.0], ['PRK', 3.0], 36);
  conducto(g, std('#4C5244', 0.55, 0.2), 0.8, 4.8, r, Math.PI / 2, 0.07);
  aletas(g, std('#4C5244', 0.55, 0.2), 4, [[r - 0.02, 0.15], [0.9, 0.28], [0.9, 0.62], [r - 0.02, 1.15]], 0.045);
  tobera(g, 0.25, 0.12);
};
const kn23 = suelto((g) => {
  misilKn23(g);
  chorro(g, 0.25, 5, -0.12);
});

/**
 * KN-23: lanzador de ruedas de cuatro ejes (8×8) con dos misiles al descubierto en sus cunas (desfile de 2018-2020);
 * ≈ 11 × 3,0 m (estimado por fotografía; ±0,5 m).
 */
const kn23Tel = () => {
  const g = new THREE.Group();
  const z = chasisPesado(g, {R: 0.66, ejes: [3.9, 2.3, -1.6, -3.2], via: 1.3, ancho: 3.0, yF: 5.6, yR: -5.2, cab: {largo: 2.8, filas: 1}});
  modulo(g, 2.8, 1.0, 1.15, 0, 2.0, z);
  for (const x of [-0.72, 0.72]) {
    const b = brazo(g, -5.8, z + 0.85, 0);
    b.position.x = x;
    misilKn23(b);
    for (const y of [1.3, 4.0]) abrazadera(b, 0.49, y, 0.3);
    cajaS(g, camo(), 0.3, 6.0, 0.3, x, -2.4, z, 0, 0.15);
    piston(g, V(x, 1.2, z + 0.3), V(x, -2.0, z + 0.32), 0.12);
  }
  for (const s of [-1, 1]) {
    gato(g, s * 1.55, -4.8, 1.4, s * 0.2);
    gato(g, s * 1.55, 1.0, 1.4, s * 0.2);
  }
  return normalizar(g, {tipo: 'lanzador'});
};

// ── Catálogo ─────────────────────────────────────────────────────────────────────

/** Semilla corta de una cadena (números tácticos). */
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/**
 * Cada `crear(pais)` estrena sus materiales (se puede fundir una instancia sin tocar las demás). La pieza se construye
 * una vez por país y luego se clona (geometrías compartidas, materiales nuevos).
 */
const fabricar = (clave: string, origen: string, f: () => THREE.Group) => {
  const plantillas = new Map<string, THREE.Group>();
  return (pais?: string) => {
    const p = (pais ?? origen).toUpperCase();
    let pl = plantillas.get(p);
    if (!pl) {
      const antes = {mats, esquema, paisActual};
      mats = new Map();
      esquema = ESQUEMAS[p] ?? ESQUEMAS[origen] ?? OTAN;
      paisActual = p;
      semillaNumero = hash(clave + p);
      try {
        pl = f();
      } finally {
        ({mats, esquema, paisActual} = antes);
      }
      Object.assign(pl.userData, {clave, pais: p});
      plantillas.set(p, pl);
    }
    const copia = pl.clone(true);
    copia.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.material = (m.material as THREE.Material).clone();
    });
    return copia;
  };
};

const pieza = (clave: string, a: Omit<Arma, 'crear'>, f: () => THREE.Group): [string, Arma] =>
  [clave, {...a, crear: fabricar(clave, a.origen, f)}];

/** Usuarios del Exocet (lista parcial: armadas con MM38/MM40 en servicio). */
const USUARIOS_EXOCET = ['FRA', 'BRA', 'ARG', 'CHL', 'PER', 'GRC', 'EGY', 'MAR', 'ARE', 'QAT', 'SAU', 'OMN', 'IDN', 'MYS', 'PAK', 'IND'];
/** Usuarios del NSM (pedidos firmados hasta 2025). */
const USUARIOS_NSM = ['NOR', 'POL', 'USA', 'ESP', 'AUS', 'DEU', 'NLD', 'GBR', 'CAN', 'LVA', 'ROU', 'MYS', 'BEL', 'DNK', 'NZL'];
/** Usuarios del Harpoon (lista parcial). */
const USUARIOS_HARPOON = ['USA', 'GBR', 'JPN', 'KOR', 'AUS', 'CAN', 'SAU', 'EGY', 'ISR', 'TUR', 'TWN', 'IND', 'PAK', 'ESP', 'DEU', 'NLD',
  'GRC', 'DNK', 'SGP', 'THA', 'ARE', 'QAT', 'PRT', 'CHL', 'BRA', 'MEX'];

/**
 * Misiles emblemáticos de cada país y sus lanzadores. `metros` = [largo, ancho, alto] del modelo tal como se construye
 * (sin la llama); las cifras publicadas y lo estimado, en cada constructor.
 */
export const ARMAS_MISILES_PAISES: Record<string, Arma> = Object.fromEntries([
  // Pakistán e India
  pieza('shaheen-3', {nombre: 'Shaheen-III (misil balístico de alcance medio)', tipo: 'misil', origen: 'PAK', paises: ['PAK'], metros: [19.6, 1.61, 1.61]}, shaheen3),
  pieza('shaheen-3-tel', {nombre: 'Shaheen-III (lanzador de 8 ejes)', tipo: 'lanzador', origen: 'PAK', paises: ['PAK'], metros: [24.53, 4.13, 5.43]}, shaheen3Tel),
  pieza('babur', {nombre: 'Babur (misil de crucero)', tipo: 'misil', origen: 'PAK', paises: ['PAK'], metros: [6.33, 2.6, 0.86]}, babur),
  pieza('agni-5', {nombre: 'Agni-V (misil intercontinental)', tipo: 'misil', origen: 'IND', paises: ['IND'], metros: [17.85, 2, 2.03]}, agni5),
  pieza('agni-5-tel', {nombre: 'Agni-V (lanzador con contenedor)', tipo: 'lanzador', origen: 'IND', paises: ['IND'], metros: [30.58, 4.08, 5.27]}, agni5Tel),
  pieza('prithvi-2', {nombre: 'Prithvi-II (misil balístico)', tipo: 'misil', origen: 'IND', paises: ['IND'], metros: [8.78, 1.79, 1.79]}, prithvi2),
  // Ucrania y Taiwán
  pieza('neptune', {nombre: 'R-360 Neptune (misil de crucero)', tipo: 'misil', origen: 'UKR', paises: ['UKR'], metros: [5.13, 0.95, 0.95]}, neptune),
  pieza('neptune-lanzador', {nombre: 'Neptune (lanzador USPU-360)', tipo: 'lanzador', origen: 'UKR', paises: ['UKR'], metros: [12.43, 3.48, 5.37]}, neptuneLanzador),
  pieza('hsiung-feng-3', {nombre: 'Hsiung Feng III (misil antibuque)', tipo: 'misil', origen: 'TWN', paises: ['TWN'], metros: [6.18, 0.79, 0.79]}, hf3),
  pieza('hsiung-feng-3-lanzador', {nombre: 'Hsiung Feng III (lanzador costero)', tipo: 'lanzador', origen: 'TWN', paises: ['TWN'], metros: [10.23, 3.48, 5.21]}, hf3Lanzador),
  // Europa
  pieza('storm-shadow', {pintura: false, nombre: 'Storm Shadow / SCALP EG (misil de crucero)', tipo: 'misil', origen: 'GBR', paises: ['GBR', 'FRA', 'ITA', 'SAU', 'ARE', 'QAT', 'EGY', 'GRC', 'IND', 'UKR'], metros: [5.15, 3, 0.72]}, stormShadow),
  pieza('exocet', {pintura: false, nombre: 'Exocet MM40 (misil antibuque)', tipo: 'misil', origen: 'FRA', paises: USUARIOS_EXOCET, metros: [5.86, 0.81, 0.81]}, exocet),
  pieza('otomat', {pintura: false, nombre: 'Otomat Mk2 / Teseo (misil antibuque)', tipo: 'misil', origen: 'ITA',
    paises: ['ITA', 'EGY', 'SAU', 'PER', 'VEN', 'NGA', 'KEN', 'LBY', 'BGD', 'IRQ'], metros: [4.46, 1.19, 1.19]}, otomat),
  pieza('mansup', {pintura: false, nombre: 'MANSUP (misil antibuque brasileño)', tipo: 'misil', origen: 'BRA', paises: ['BRA'],
    metros: [5.7, 1.1, 1.1]}, mansup),
  pieza('nsm', {pintura: false, nombre: 'NSM (misil antibuque)', tipo: 'misil', origen: 'NOR', paises: USUARIOS_NSM, metros: [4, 1.4, 0.6]}, nsm),
  // Asia oriental y Turquía
  pieza('hyunmoo-5', {nombre: 'Hyunmoo-5 (misil balístico)', tipo: 'misil', origen: 'KOR', paises: ['KOR'], metros: [16.32, 1.6, 1.63]}, hyunmoo5),
  pieza('hyunmoo-5-tel', {nombre: 'Hyunmoo-5 (lanzador de 9 ejes)', tipo: 'lanzador', origen: 'KOR', paises: ['KOR'], metros: [21.88, 4.13, 5.43]}, hyunmoo5Tel),
  pieza('type-12-mejorado', {nombre: 'Tipo 12 mejorado (misil de crucero)', tipo: 'misil', origen: 'JPN', paises: ['JPN'], metros: [9.1, 2.8, 1.2]}, type12),
  pieza('tayfun', {nombre: 'Tayfun (misil balístico)', tipo: 'misil', origen: 'TUR', paises: ['TUR'], metros: [6.62, 0.98, 0.98]}, tayfun),
  pieza('tayfun-tel', {nombre: 'Tayfun (lanzador)', tipo: 'lanzador', origen: 'TUR', paises: ['TUR'], metros: [11.9, 3.48, 5.74]}, tayfunTel),
  // Irán
  pieza('sejjil', {nombre: 'Sejjil (misil balístico de alcance medio)', tipo: 'misil', origen: 'IRN', paises: ['IRN'], metros: [18.28, 1.93, 1.93]}, sejjil),
  pieza('emad', {nombre: 'Emad (misil balístico)', tipo: 'misil', origen: 'IRN', paises: ['IRN'], metros: [15.75, 2.9, 2.9]}, emad),
  pieza('fattah-1', {nombre: 'Fattah-1 (misil hipersónico)', tipo: 'misil', origen: 'IRN', paises: ['IRN'], metros: [12.15, 0.86, 0.86]}, fattah1),
  pieza('khorramshahr-4', {nombre: 'Khorramshahr-4 (misil balístico)', tipo: 'misil', origen: 'IRN', paises: ['IRN'], metros: [13.22, 1.53, 1.53]}, khorramshahr4),
  pieza('paveh', {nombre: 'Paveh (misil de crucero)', tipo: 'misil', origen: 'IRN', paises: ['IRN'], metros: [7.5, 3, 1.32]}, paveh),
  // Israel
  pieza('jericho-3', {nombre: 'Jericho III (misil intercontinental)', tipo: 'misil', origen: 'ISR', paises: ['ISR'], metros: [15.8, 1.59, 1.6]}, jericho3),
  // Rusia
  pieza('yars', {nombre: 'RS-24 Yars (misil intercontinental)', tipo: 'misil', origen: 'RUS', paises: ['RUS'], metros: [22.9, 1.9, 1.93]}, yars),
  pieza('yars-tel', {nombre: 'Yars (lanzador MZKT-79221)', tipo: 'lanzador', origen: 'RUS', paises: ['RUS'], metros: [23.73, 4.13, 5.51]}, yarsTel),
  pieza('sarmat', {nombre: 'RS-28 Sarmat (misil intercontinental pesado)', tipo: 'misil', origen: 'RUS', paises: ['RUS'], metros: [36.05, 3, 3]}, sarmat),
  pieza('zircon', {nombre: '3M22 Zircon (misil hipersónico)', tipo: 'misil', origen: 'RUS', paises: ['RUS'], metros: [9.1, 1.44, 1.44]}, zircon),
  pieza('kh-101', {nombre: 'Kh-101 (misil de crucero)', tipo: 'misil', origen: 'RUS', paises: ['RUS'], metros: [7.45, 3, 1.17]}, kh101),
  // Estados Unidos
  pieza('minuteman-3', {nombre: 'Minuteman III (misil intercontinental)', tipo: 'misil', origen: 'USA', paises: ['USA'], metros: [18.5, 1.67, 1.7]}, minuteman3),
  pieza('minuteman-3-silo', {nombre: 'Minuteman III (lanzamiento desde silo)', tipo: 'lanzador', origen: 'USA', paises: ['USA'], metros: [22, 15, 18.5]}, minutemanSilo),
  pieza('sentinel', {nombre: 'LGM-35 Sentinel (misil intercontinental)', tipo: 'misil', origen: 'USA', paises: ['USA'], metros: [18.32, 1.7, 1.73]}, sentinel),
  pieza('dark-eagle', {nombre: 'Dark Eagle (misil hipersónico)', tipo: 'misil', origen: 'USA', paises: ['USA'], metros: [10.18, 1.03, 1.03]}, darkEagle),
  pieza('dark-eagle-tel', {nombre: 'Dark Eagle (lanzador)', tipo: 'lanzador', origen: 'USA', paises: ['USA'], metros: [21.68, 3.54, 5.27]}, darkEagleTel),
  pieza('atacms', {pintura: false, nombre: 'ATACMS (misil balístico táctico)', tipo: 'misil', origen: 'USA', paises: ['USA', 'UKR', 'POL', 'KOR', 'TWN', 'GRC', 'TUR', 'ROU', 'BHR', 'EST', 'MAR', 'ARE'], metros: [4.06, 1, 1]}, atacms),
  pieza('prsm', {pintura: false, nombre: 'PrSM (misil balístico de precisión)', tipo: 'misil', origen: 'USA', paises: ['USA', 'AUS'], metros: [4.02, 0.6, 0.6]}, prsm),
  pieza('jassm-er', {pintura: false, nombre: 'JASSM-ER (misil de crucero furtivo)', tipo: 'misil', origen: 'USA', paises: ['USA', 'AUS', 'POL', 'FIN', 'JPN', 'NLD', 'KOR'], metros: [4.31, 2.4, 0.92]}, jassm),
  pieza('kh-35', {pintura: false, nombre: 'Kh-35 Uran (misil antibuque)', tipo: 'misil', origen: 'RUS', paises: ['RUS', 'VNM', 'IND', 'DZA', 'IDN', 'MMR'],
    metros: [4.4, 0.95, 0.95]}, kh35),
  pieza('rbs-15', {pintura: false, nombre: 'RBS 15 Mk3 (misil antibuque)', tipo: 'misil', origen: 'SWE', paises: ['SWE', 'FIN', 'DEU', 'POL', 'HRV', 'THA'],
    metros: [4.33, 1.0, 1.0]}, rbs15),
  pieza('harpoon', {pintura: false, nombre: 'AGM-84 Harpoon (misil antibuque)', tipo: 'misil', origen: 'USA', paises: USUARIOS_HARPOON, metros: [3.88, 0.65, 0.65]}, harpoon),
  pieza('sm-6', {pintura: false, nombre: 'SM-6 (misil antiaéreo y antibuque)', tipo: 'misil', origen: 'USA', paises: ['USA', 'JPN', 'AUS', 'KOR', 'DEU', 'NLD'], metros: [6.65, 1.12, 1.12]}, sm6),
  // China y Corea del Norte
  pieza('df-17', {nombre: 'DF-17 (misil con planeador hipersónico)', tipo: 'misil', origen: 'CHN', paises: ['CHN'], metros: [11.18, 1.6, 0.98]}, df17),
  pieza('df-17-tel', {nombre: 'DF-17 (lanzador 10×10)', tipo: 'lanzador', origen: 'CHN', paises: ['CHN'], metros: [15.21, 3.88, 5.39]}, df17Tel),
  pieza('df-5c', {nombre: 'DF-5C (misil intercontinental pesado)', tipo: 'misil', origen: 'CHN', paises: ['CHN'], metros: [33.2, 4, 4]}, df5c),
  pieza('yj-21', {nombre: 'YJ-21 (misil antibuque hipersónico)', tipo: 'misil', origen: 'CHN', paises: ['CHN'], metros: [9.14, 1.12, 1.12]}, yj21),
  pieza('kn-23', {nombre: 'KN-23 (misil balístico)', tipo: 'misil', origen: 'PRK', paises: ['PRK', 'RUS'], metros: [7.62, 1.29, 1.29]}, kn23),
  pieza('kn-23-tel', {nombre: 'KN-23 (lanzador 8×8)', tipo: 'lanzador', origen: 'PRK', paises: ['PRK'], metros: [11.75, 3.78, 5.39]}, kn23Tel),
]);

/** Triángulos de una pieza (contando instancias), para el banco de pruebas y los presupuestos. */
export const triangulosMisilesPaises = (p: THREE.Object3D) => {
  let n = 0;
  p.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = m.geometry;
    n += (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3 * ((o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1);
  });
  return Math.round(n);
};
