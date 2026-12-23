// Arsenal por país · HELICÓPTEROS, DRONES Y DEFENSA ANTIAÉREA.
// Helicópteros de ataque y de transporte, drones (MALE, merodeadores y uno naval) y sistemas antiaéreos de corto y
// medio alcance de los ejércitos más activos, todo procedural y en metros con las medidas publicadas (fuente en cada
// pieza; lo que no se publica va marcado como estimado o «≈»). Ejes como src/modelos-reales.ts: x = derecha, y =
// adelante (morro, cabina), z = arriba. Cada pieza se normaliza a largo (eje y) = 1, con las medidas del modelo en
// userData.metros = [largo, ancho, alto]: helicópteros con los rotores (largo total y diámetro del rotor), drones con
// la envergadura. Aeronaves centradas en el origen (userData.vuela); vehículos con la base en z = 0; el dron naval,
// con la flotación en z = 0 (userData.naval, manga, proa y popa como los buques).
//
// Acabado al nivel de los vehículos aprobados (src/modelos-civiles-ciudad.ts) y de los demás arsenales: fuselajes y
// carenados por secciones (superelipses interpoladas con Catmull-Rom), alas, derivas y estabilizadores con perfil
// NACA, palas de rotor con su planta y punta en flecha, cabezas de rotor con horquillas, disco translúcido del giro,
// cristaleras con marcos, lanzacohetes con sus bocas, misiles de revolución; camiones con cabina de perfil extruido y
// ruedas de tacos, cadenas de tejas una a una sobre ruedas dobles, radares de barrido electrónico con su rejilla de
// elementos. Pintura de camuflaje del país (`crear(pais)`) proyectada en metros con relieve de paneles y remaches,
// barro y oclusión en el color de vértice. Insignias pequeñas y genéricas por colores: escarapela en el botalón o en
// las alas y, en los vehículos, banderita en la puerta y número táctico donde se usa. Sin logotipos de fabricantes.
//
// Las utilidades de geometría, pintura, ruedas y cabinas son las de src/armas-misiles.ts (y las de secciones y perfiles
// de src/armas-aviones-occidente.ts), copiadas aquí para que cada arsenal sea un módulo independiente.
import * as THREE from 'three';
import {velocidadRotor} from './obturador';
import {mergeGeometries, toCreasedNormals} from './fusion3d';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

export type Arma = {
  nombre: string;
  tipo: 'avion' | 'helicoptero' | 'dron' | 'blindado' | 'buque' | 'submarino' | 'misil' | 'defensa' | 'lanzador';
  origen: string;
  paises: string[];
  metros: [number, number, number];
  crear: (pais?: string) => THREE.Group;
  /** false: la pintura es la misma para todos sus usuarios (el original no lleva marcas nacionales; prueba del catálogo). */
  pintura?: false;
  /** Giro de rotores y hélices en el instante t (s), para la capa del mapa. */
  animar?: (o: THREE.Object3D, t: number) => void;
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
  // Francia: verde OTAN con manchas pardas y negras; Noruega, verde OTAN.
  FRA: {base: '#545A3E', manchas: ['#2B2C26', '#6B5A3E'], estilo: 'manchas'}, NOR: OTAN, VNM: {base: '#4F5933', manchas: [], estilo: 'liso'},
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
  FRA: fV('#002395', '#FFFFFF', '#ED2939'), VNM: y_(fH('#DA251D'), (c, w, h) => estrella(c, w / 2, h / 2, h * 0.3, '#FFCD00')),
  NOR: y_(fH('#BA0C2F'), (c, w, h) => {
    c.fillStyle = '#FFFFFF';
    c.fillRect(w * 0.27, 0, w * 0.18, h);
    c.fillRect(0, h * 0.38, w, h * 0.24);
    c.fillStyle = '#00205B';
    c.fillRect(w * 0.31, 0, w * 0.1, h);
    c.fillRect(0, h * 0.44, w, h * 0.12);
  }),
  IDN: fH('#CE1126', '#FFFFFF'), AZE: fH('#0092BC', '#E4002B', '#00AF66'), IRQ: fH('#CE1126', '#FFFFFF', '#000000'),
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
  capo?: number; // capó delante del parabrisas (camiones de morro: Ural, KrAZ, Astra); 0 = cabina adelantada
  visera?: boolean; // visera parasol sobre el parabrisas
  rejas?: boolean; // rejas protectoras de los faros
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
  const capo = c.capo ?? 0;
  const yD = c.yF - capo - c.ret;
  // Base del parabrisas: sobre el frontal en las cabinas adelantadas; tras el capó, más arriba, en las de morro.
  const zB = capo > 0 ? c.z0 + c.alto * 0.55 : zD + 0.04;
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
  pts.push([c.yF - 0.06, c.z0], [c.yF, c.z0 + 0.06], [c.yF, zD - 0.05], [c.yF - 0.05, zD]);
  if (capo > 0) pts.push([c.yF - capo, zD + 0.08], [yD, zB]);
  else pts.push([yD, zB]);
  pts.push([yE, zE], [yE - 0.16, zT], [yR + 0.1, zT], [yR, zT - 0.1]);
  const cuerpo = camo();
  poner(g, perfil(pts, c.ancho, 0.07, 1.6), cuerpo, x, 0, 0);
  // El bisel ensancha el contorno del perfil 0,056 m: lo que va pegado al frontal o al parabrisas se adelanta eso.
  const fuera = 0.07 * 0.8 + 0.006;
  // Parabrisas: hojas sobre el plano inclinado, con su marco (la pintura asoma entre las hojas).
  const dy = yE - yD;
  const dz = zE - zB;
  const L = Math.hypot(dy, dz);
  const ang = Math.atan2(-dy, dz);
  const nY = dz / L;
  const nZ = -dy / L;
  const panos = c.panos ?? 2;
  const util = c.ancho - 0.26;
  const wp = (util - 0.08 * (panos - 1)) / panos;
  const hp = (c.blindada ? 0.7 : 0.84) * L;
  // Marco del parabrisas partido (pavonado), un pelo detrás de las hojas: el parteluz se ve entre las dos.
  const mc = losa(g, oscuro(), util + 0.1, 0.025, hp + 0.1);
  mc.position.set(x, (yD + yE) / 2 + nY * (fuera - 0.012), (zB + zE) / 2 + nZ * (fuera - 0.012));
  mc.rotation.x = ang;
  for (let i = 0; i < panos; i++) {
    const px = x - util / 2 + wp / 2 + i * (wp + 0.08);
    const o = losa(g, vidrio(), wp, 0.03, hp);
    o.position.set(px, (yD + yE) / 2 + nY * fuera, (zB + zE) / 2 + nZ * fuera);
    o.rotation.x = ang;
    // Limpiaparabrisas.
    const base = V(px - wp * 0.1, yD + nY * (fuera + 0.02) - dy * 0.08, zB + nZ * (fuera + 0.02) + dz * 0.08);
    barra(g, oscuro(), base, base.clone().add(V(wp * 0.3, dy * 0.55, dz * 0.55)), 0.008, 4);
  }
  // Ventanillas laterales (una por fila de puertas) y juntas de puertas.
  const yAt = (z: number) => yD + ((z - zB) / dz) * dy;
  const zw0 = zB + 0.08;
  const zw1 = zT - (c.blindada ? 0.3 : 0.2);
  const filas = c.filas ?? 1;
  const largoPuerta = Math.min(1.05, (c.largo - capo - c.ret - c.incl - 0.25) / filas);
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
      // Escalerilla de dos peldaños (chapa estriada entre dos largueros) y asidero junto a la puerta.
      const yp = (yJ + y1) / 2;
      const xp = x + s * (c.ancho / 2 - 0.12);
      for (const dz2 of [0.36, 0.74]) caja(g, acero(), 0.3, 0.42, 0.035, xp, yp, c.z0 - dz2);
      for (const dy2 of [-0.22, 0.22]) caja(g, oscuro(), 0.3, 0.025, 0.46, xp, yp + dy2, c.z0 - 0.78);
      barra(g, acero(), V(xc + s * 0.05, yJ + 0.06, c.z0 + 0.05), V(xc + s * 0.05, yJ + 0.06, zw0 - 0.05), 0.014, 6);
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
    caja(g, vidrio(), 0.008, 0.08, 0.24, b.x + s * 0.03, b.y - 0.055, b.z - 0.3);
    const esp2 = caja(g, oscuro(), 0.05, 0.12, 0.14, b.x + s * 0.04, b.y, b.z - 0.52);
    esp2.rotation.z = s * 0.35;
  }
  // Visera parasol y ventana trasera.
  if (c.visera !== false) {
    const vis = poner(g, memo(`visera${c.ancho}`, () => conAO(new THREE.BoxGeometry(c.ancho - 0.12, 0.32, 0.03), false)), camo(), x, yE + 0.06, zT - 0.03);
    vis.rotation.x = -0.12;
  }
  caja(g, oscuro(), c.ancho * 0.44, 0.02, 0.34, x, yR - 0.012, zT - 0.57);
  caja(g, vidrio(), c.ancho * 0.4, 0.02, 0.3, x, yR - 0.02, zT - 0.55);
  // Frontal: parachoques, faros con aro, rejilla, luces de gálibo.
  cajaS(g, oscuro(), c.ancho + 0.06, 0.26, 0.3, x, c.yF + 0.1, c.z0 - 0.12, 1.0, 0.2);
  const yFr = c.yF + fuera;
  if (c.faros !== false) for (const s of [-1, 1]) {
    poner(g, geoCilY(0.12, 0.08, 14), oscuro(), x + s * (c.ancho / 2 - 0.3), yFr, c.z0 + 0.38);
    const xF = x + s * (c.ancho / 2 - 0.3);
    poner(g, geoCilY(0.085, 0.04, 14), luz('#FFF2D0'), xF, yFr + 0.045, c.z0 + 0.38);
    poner(g, geoCilY(0.09, 0.012, 14), vidrio(), xF, yFr + 0.07, c.z0 + 0.38);
    if (c.rejas !== false) {
      for (const dx of [-0.06, 0, 0.06]) caja(g, oscuro(), 0.012, 0.012, 0.24, xF + dx, yFr + 0.09, c.z0 + 0.26);
      caja(g, oscuro(), 0.24, 0.012, 0.012, xF, yFr + 0.09, c.z0 + 0.375);
    }
    caja(g, luz('#FFB04A'), 0.1, 0.03, 0.06, x + s * (c.ancho / 2 - 0.08), yFr, c.z0 + 0.35);
  }
  if (c.rejilla !== false) {
    const wr = Math.min(1.3, c.ancho * 0.5);
    const hr = capo > 0 ? c.hMorro * 0.72 : c.hMorro * 0.5;
    caja(g, rejilla(), wr, 0.04, hr, x, yFr - 0.015, c.z0 + (capo > 0 ? 0.12 : c.hMorro * 0.28));
    caja(g, oscuro(), wr + 0.08, 0.05, 0.05, x, yFr - 0.01, c.z0 + (capo > 0 ? 0.12 + hr : c.hMorro * 0.78));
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

type Banda = [number, number, string]; // de y0 a y1 (metros desde la cola), color
/**
 * Cuerpo de misil: color base con bandas, costuras de los tramos, filas de remaches, rótulos de servicio sin texto
 * (rectángulos de plantilla) y, si se pide, una bandera pintada (Corea del Norte e Irán la pintan en sus misiles).
 */
const texMisil = (clave: string, L: number, base: string, bandas: Banda[], costuras: number[], bandera?: [string, number]) =>
  lienzo(`misil|${clave}`, 512, 1024, (c, w, h) => {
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
      const [pais, y] = bandera;
      for (const u of [0.25, 0.75]) {
        c.save();
        c.translate(u * w - 40, vy(y) - 26);
        (BANDERAS[pais] ?? fH('#555'))(c, 80, 52);
        c.restore();
      }
    }
  });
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
  // Los rotores y hélices (userData.rotor) se funden aparte, cada uno en su pivote, para que la capa pueda girarlos.
  const rotores: THREE.Object3D[] = [];
  raiz.traverse((o) => { if (o !== raiz && o.userData.rotor) rotores.push(o); });
  const enRotor = (o: THREE.Object3D) => {
    for (let q: THREE.Object3D | null = o; q && q !== raiz; q = q.parent) if (q.userData.rotor) return true;
    return false;
  };
  raiz.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || enRotor(m)) return;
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
  for (const r of rotores) {
    // Pivote con la posición y la orientación del rotor (su eje de giro es la z local) y, dentro, el rotor fundido.
    const piv = new THREE.Group();
    m4.multiplyMatrices(inv, r.matrixWorld).decompose(piv.position, piv.quaternion, piv.scale);
    const giro = fundir(r as THREE.Group);
    giro.name = 'rotor';
    giro.userData.rotor = r.userData.rotor;
    piv.add(giro);
    g.add(piv);
  }
  return g;
};

/**
 * Normaliza a largo (y) = 1. Vehículos: base en z = 0 y planta centrada. Misiles (`vuela`): centrados en el origen.
 * Guarda las medidas reales en userData.metros = [largo, ancho, alto].
 */
const normalizar = (g: THREE.Group, datos: Record<string, unknown> = {}) => {
  const f = fundir(g);
  const bb = new THREE.Box3();
  // La llama no cuenta para las medidas.
  for (const o of f.children) if (o.name !== 'llama') bb.expandByObject(o);
  const t = bb.getSize(new THREE.Vector3());
  const c = bb.getCenter(new THREE.Vector3());
  // Vehículos: base en el suelo; aeronaves: centradas; buques: la flotación (z = 0 del modelo) se queda donde está.
  f.position.set(-c.x, -c.y, datos.naval ? 0 : datos.vuela ? -c.z : -bb.min.z);
  const n = new THREE.Group();
  const esc = new THREE.Group();
  esc.scale.setScalar(1 / t.y);
  esc.add(f);
  n.add(esc);
  Object.assign(n.userData, {metros: [+t.y.toFixed(2), +t.x.toFixed(2), +t.z.toFixed(2)], ...datos});
  return n;
};

/** Textura de la cara de un radar de barrido electrónico: rejilla de elementos y marco (gris o beige). */
const texCaraRadar = (clave: string, fondo: string, dibujo: (c: CanvasRenderingContext2D, w: number, h: number) => void) =>
  lienzo(`radar|${clave}`, 512, 512, (c, w, h) => {
    c.fillStyle = fondo;
    c.fillRect(0, 0, w, h);
    dibujo(c, w, h);
    c.strokeStyle = 'rgba(0,0,0,0.35)';
    c.lineWidth = 10;
    c.strokeRect(5, 5, w - 10, h - 10);
  });
const rejillaElementos = (c: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, paso: number, forma?: (x: number, y: number) => boolean) => {
  for (let y = y0; y < y0 + h; y += paso) for (let x = x0 + ((y / paso) % 2) * paso * 0.5; x < x0 + w; x += paso) {
    if (forma && !forma(x, y)) continue;
    c.fillStyle = 'rgba(40,40,36,0.5)';
    c.fillRect(x, y, paso * 0.55, paso * 0.55);
  }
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

// ── Aeronaves: cuerpos por secciones y superficies con perfil (de src/armas-aviones-occidente.ts) ──────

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


// ── Aeronaves: chapa, cristales, rotores, hélices y armas ────────────────────────

/** Chapa lisa: normales con pliegue (las aristas vivas siguen vivas) y oclusión suave. Devuelve geometría sin índice. */
const alisar = (geo: THREE.BufferGeometry, pliegue = 0.9, aoMin = 0.74) =>
  conAO(toCreasedNormals(geo.index ? orientar(geo) : geo, pliegue), true, aoMin);

/** Simétrica (x → −x) de una geometría sin índice, con el sentido de los triángulos corregido. */
const espejo = (geo: THREE.BufferGeometry) => {
  const e = geo.clone().applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
  invertir(e);
  return e;
};

/** Marca una malla como chapa pintada: es donde se pegan los calcos de las insignias (rayos contra la pieza). */
const chapa = <T extends THREE.Object3D>(o: T) => {
  o.userData.pintado = true;
  return o;
};

type OpcionesCuerpo = {n?: number; sub?: number; pliegue?: number; m?: THREE.Material; espejado?: boolean};
/** Cuerpo por secciones (fuselaje, góndola, carenado, casco) en la pintura de la pieza; `espejado` añade su simétrico. */
const cuerpo = (g: THREE.Object3D, clave: string, secs: Sec[], o: OpcionesCuerpo = {}) => {
  const m = o.m ?? camo();
  const geo = memo(`cu${clave}`, () => alisar(geoSecciones(secs, o.n ?? 28, o.sub ?? 3), o.pliegue ?? 1.0));
  const a = chapa(poner(g, geo, m));
  if (o.espejado) chapa(poner(g, memo(`cu${clave}|e`, () => espejo(geo)), m));
  return a;
};

/** Superficie con perfil NACA (ala, plano, deriva); simétrica por defecto. */
const plano = (g: THREE.Object3D, clave: string, secs: SecAla[], espejado = true, m: THREE.Material = camo(), divisiones = 9) => {
  const geo = memo(`pl${clave}`, () => alisar(geoSuperficie(secs, divisiones), 0.62, 0.86));
  chapa(poner(g, geo, m));
  if (espejado) chapa(poner(g, memo(`pl${clave}|e`, () => espejo(geo)), m));
};

/**
 * Cristalera: casco de cristal oscuro por secciones (asoma por encima de la chapa: lo de dentro queda tapado) y los
 * marcos pintados en las y dadas, un pelo por fuera del cristal.
 */
const cristalera = (g: THREE.Object3D, clave: string, secs: Sec[], marcos: number[] = [], arco: [number, number] = [-0.2, Math.PI + 0.2]) => {
  poner(g, memo(`cr${clave}`, () => alisar(geoSecciones(secs, 26, 3), 1.25, 0.9)), vidrio());
  for (const y of marcos) {
    const s = seccionEn(secs, y);
    const a = [y + 0.035, s[1] + 0.02, s[2] + 0.02, s[3], s[4], s[5], s[6], s[7]];
    const b = [y - 0.035, ...a.slice(1)];
    chapa(poner(g, memo(`mc${clave}|${y}`, () => alisar(geoSecciones([a, b], 22, 1, arco), 1.2)), camo()));
  }
};

/** Disco del giro: degradado radial translúcido (cubo, palas borrosas y la punta pintada algo más marcada). */
const texDisco = () => lienzo('discoRotor', 256, 256, (c, w, h) => {
  c.clearRect(0, 0, w, h);
  const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gr.addColorStop(0, 'rgba(30,32,34,0)');
  gr.addColorStop(0.1, 'rgba(30,32,34,0.22)');
  gr.addColorStop(0.2, 'rgba(36,38,40,0.1)');
  gr.addColorStop(0.86, 'rgba(36,38,40,0.13)');
  gr.addColorStop(0.95, 'rgba(30,32,34,0.26)');
  gr.addColorStop(0.975, 'rgba(225,215,150,0.22)');
  gr.addColorStop(1, 'rgba(30,32,34,0)');
  c.fillStyle = gr;
  c.fillRect(0, 0, w, h);
});
const matDisco = (fuerza: number) => mat(`disco${fuerza}`, () => new THREE.MeshBasicMaterial({map: texDisco(), transparent: true,
  opacity: fuerza, depthWrite: false, side: THREE.DoubleSide}));

/** Pala de rotor o de hélice: planta de r0 a R a lo largo de +x, cuerda c, punta en flecha; perfil fino con bisel. */
const geoPala = (r0: number, R: number, c: number, e: number, flecha: number) => memo(`pala${r0}|${R}|${c}|${e}|${flecha}`, () => {
  const pts: [number, number][] = [[r0, c * 0.32], [r0 + c * 0.8, c * 0.5], [R - c * flecha * 1.6, c * 0.5], [R, c * (0.5 - flecha)],
    [R, -c * 0.5], [r0 + c * 0.8, -c * 0.5], [r0, -c * 0.32]];
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(s, {depth: e * 0.4, bevelEnabled: true, bevelThickness: e * 0.3, bevelSize: Math.min(c * 0.2, e * 0.5),
    bevelSegments: 1, curveSegments: 2}).translate(0, 0, -e * 0.2);
  return conAO(toCreasedNormals(geo, 0.8), false);
});

type Rotor = {
  x?: number; y: number; z: number; R: number; palas: number; c: number;
  /** Giro de la primera pala (rad). */
  giro?: number;
  /** Eje: 'z' rotor principal; 'x' rotor de cola (a un costado, según el signo de x); 'y' hélice (adelante o atrás). */
  eje?: 'z' | 'x' | 'y';
  /** Inclinación del eje del rotor de cola hacia arriba (rad), como el del UH-60. */
  cant?: number;
  r0?: number; cubo?: number; e?: number; flecha?: number;
  /** Rotor de cola en tijera (dos pares a 55°). */
  tijera?: boolean;
  /** Opacidad del disco del giro (0 = sin disco). */
  disco?: number;
  color?: string;
};
/** Rotor o hélice completos: palas, cabeza con sus horquillas y el disco tenue del giro. */
const rotor = (g: THREE.Object3D, o: Rotor) => {
  const r = new THREE.Group();
  const x = o.x ?? 0;
  r.position.set(x, o.y, o.z);
  if (o.eje === 'x') r.rotation.set(0, (x >= 0 ? 1 : -1) * (Math.PI / 2 - (o.cant ?? 0)), 0);
  if (o.eje === 'y') r.rotation.x = -Math.PI / 2;
  // Velocidad de giro para la capa del mapa (rad/s, lenta a propósito: a 30 imágenes por segundo un rotor real
  // de 5 vueltas por segundo parecería quieto o girando al revés). Sentido alterno según el eje.
  r.userData.rotor = {vel: (o.eje === 'x' ? 14 : o.eje === 'y' ? 18 : 7) * ((o.giro ?? 0.35) > 0.6 ? -1 : 1), R: o.R};
  g.add(r);
  const cubo = o.cubo ?? Math.max(0.04, o.R * 0.055);
  const pala = geoPala(o.r0 ?? cubo * 1.5, o.R, o.c, o.e ?? Math.max(0.025, o.c * 0.13), o.flecha ?? 0.3);
  const m = std(o.color ?? '#2A2C2E', 0.55, 0.25);
  const giro = o.giro ?? 0.35;
  for (let k = 0; k < o.palas; k++) {
    const a = giro + (o.tijera ? [0, 0.96, Math.PI, Math.PI + 0.96][k % 4] : (k * Math.PI * 2) / o.palas);
    poner(r, pala, m).rotation.z = a;
    // Horquilla de la pala junto al cubo.
    const h = poner(r, memo(`horq${cubo}`, () => conAO(new THREE.BoxGeometry(cubo * 2.2, cubo * 0.8, cubo * 0.7).translate(cubo * 1.1, 0, 0), false)),
      std('#3C3F42', 0.45, 0.6));
    h.rotation.z = a;
  }
  cilindro(r, std('#3C3F42', 0.45, 0.6), cubo, cubo * 0.75, cubo * 1.3, 0, 0, -cubo * 0.65, 14);
  cilindro(r, std('#55595D', 0.4, 0.7), cubo * 0.45, cubo * 0.3, cubo * 0.5, 0, 0, cubo * 0.6, 10);
  if ((o.disco ?? 0.5) > 0) {
    const d = poner(r, memo(`disco${o.R}`, () => conAO(new THREE.CircleGeometry(o.R, 48), false)), matDisco(o.disco ?? 0.5));
    d.position.z = 0.012;
  }
  return r;
};

/** Mástil del rotor: tubo con la cubierta del plato oscilante y las bieletas. */
const mastil = (g: THREE.Object3D, y: number, z0: number, z1: number, r = 0.16) => {
  cilindro(g, std('#3A3D40', 0.45, 0.55), r, r * 0.85, z1 - z0, 0, y, z0, 14);
  cilindro(g, camo(), r * 2.4, r * 1.8, 0.22, 0, y, z0, 18);
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI * 2) / 3 + 0.4;
    barra(g, std('#5A5E62', 0.4, 0.7), V(Math.cos(a) * r * 1.7, y + Math.sin(a) * r * 1.7, z0 + 0.2),
      V(Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2, z1 - 0.05), 0.022, 5);
  }
};

/** Rueda de aeronave: neumático liso de revolución (eje x), llanta clara y buje. */
const ruedaAero = (g: THREE.Object3D, R: number, ancho: number, x: number, y: number, z: number) => {
  poner(g, geoNeumatico(R, ancho, R * 0.58, 18), goma(), x, y, z);
  poner(g, geoCilX(R * 0.6, ancho * 0.84, 16), std('#8A8F93', 0.4, 0.6), x, y, z);
  poner(g, geoCilX(R * 0.22, ancho * 1.08, 10), oscuro(), x, y, z);
};

/** Pata de tren: amortiguador (camisa y vástago cromado) de la rueda hasta el punto de anclaje. */
const pata = (g: THREE.Object3D, rueda: THREE.Vector3, anclaje: THREE.Vector3, r = 0.05) => {
  const m = rueda.clone().lerp(anclaje, 0.45);
  barra(g, cromo(), rueda, m, r * 0.7, 8);
  barra(g, std('#4A4E52', 0.5, 0.5), m, anclaje, r, 8);
};

/** Bocas de un lanzacohetes (19 o 20 tubos) en su cara frontal, con fondo transparente fuera del cilindro. */
const texCohetes = (n: number) => lienzo(`cohetes${n}`, 128, 128, (c, w, h) => {
  c.clearRect(0, 0, w, h);
  circulo(c, w / 2, h / 2, w * 0.49, '#3A3D37');
  const tubos: [number, number][] = [[0, 0]];
  const anillos = n >= 19 ? [6, 12] : [6];
  anillos.forEach((k, i) => {
    for (let j = 0; j < k; j++) tubos.push([(i + 1) * 0.28, (j / k) * Math.PI * 2 + i * 0.1]);
  });
  for (const [rr, a] of tubos) {
    const x = w / 2 + Math.cos(a) * rr * w * 0.62;
    const y = h / 2 + Math.sin(a) * rr * w * 0.62;
    circulo(c, x, y, w * 0.075, '#6E7168');
    circulo(c, x, y, w * 0.058, '#0B0C0D');
  }
});

/** Lanzacohetes (B-8, LAU-61, Roketsan…): tubo de revolución a lo largo de y con la ojiva trasera y la cara de bocas. */
const portaCohetes = (g: THREE.Object3D, x: number, y: number, z: number, r: number, L: number, n = 19) => {
  const m = std('#4E5346', 0.62, 0.2);
  tornoY(g, m, [[-L / 2 - r * 0.6, r * 0.25], [-L / 2 - r * 0.2, r * 0.75], [-L / 2, r * 0.95], [L / 2 - 0.08, r], [L / 2, r * 0.97]], 18, x, y, z);
  caja(g, std('#3A3E36', 0.6, 0.3), r * 0.5, L * 0.6, 0.06, x, y, z + r * 0.92);
  calco(g, texCohetes(n), r * 1.94, r * 1.94, x, y + L / 2 + 0.004, z, '+y', true);
};

/** Misil anticarro o aire-tierra ligero (Hellfire, Ataka, HJ-10, UMTAS, Helina): cuerpo, ojiva y dos pares de aletas. */
const misilLigero = (g: THREE.Object3D, x: number, y: number, z: number, L: number, r: number, color = '#62675A') => {
  const m = std(color, 0.5, 0.2);
  tornoY(g, m, [[-L / 2, r * 0.85], [-L / 2 + 0.04, r], [L / 2 - r * 2.4, r], ...ojiva(L / 2 - r * 2.4, L / 2, r, 6)], 12, x, y, z);
  const f = r * 1.5;
  caja(g, m, f * 2, 0.14, 0.012, x, y - L / 2 + 0.1, z - 0.006);
  caja(g, m, 0.012, 0.14, f * 2, x, y - L / 2 + 0.1, z - f);
};

/** Lanzador de 2 × 2 misiles ligeros bajo su riel (M299, UMTAS, HJ-10…). */
const rackMisiles = (g: THREE.Object3D, x: number, y: number, z: number, L = 1.63, r = 0.09, color?: string) => {
  caja(g, std('#3E4239', 0.6, 0.3), r * 5.4, L * 0.78, 0.14, x, y, z - 0.14);
  caja(g, std('#3E4239', 0.6, 0.3), 0.05, L * 0.7, r * 4.8, x, y, z - 0.14 - r * 4.8);
  for (const dx of [-1, 1]) for (const k of [0, 1]) misilLigero(g, x + dx * r * 1.45, y, z - 0.2 - r - k * r * 2.5, L, r, color);
};

/** Ocho tubos de lanzamiento (Ataka, Vikhr): dos haces de 2 × 2 a los lados del pilón, con las tapas claras. */
const tubosMisiles = (g: THREE.Object3D, x: number, y: number, z: number, L = 1.9, r = 0.075) => {
  const m = std('#59604D', 0.6, 0.15);
  for (const dx of [-1, 1]) for (const k of [0, 1]) for (const j of [0, 1]) {
    const px = x + dx * (r * 2.2 + j * r * 2.1);
    const pz = z - 0.12 - r - k * r * 2.1;
    tornoY(g, m, [[-L / 2, r], [L / 2, r]], 10, px, y, pz);
    tornoY(g, std('#B7B39C', 0.6), [[L / 2, r * 1.02], [L / 2 + 0.03, r * 0.8], [L / 2 + 0.04, 0.001]], 10, px, y, pz);
  }
  caja(g, std('#3E4239', 0.6, 0.3), r * 9, L * 0.7, 0.1, x, y, z - 0.1);
};

/** Pilón bajo el ala: perfil afilado con su carga ('cohetes', 'ligeros', 'tubos', 'deposito'). */
type Carga = 'cohetes' | 'ligeros' | 'tubos' | 'deposito' | 'nada';
const pilon = (g: THREE.Object3D, x: number, y: number, z: number, carga: Carga, esc = 1) => {
  poner(g, perfil([[y + 0.45 * esc, z], [y + 0.3 * esc, z - 0.24 * esc], [y - 0.4 * esc, z - 0.24 * esc], [y - 0.55 * esc, z]], 0.1, 0.02, 0), camo(), x, 0, 0);
  const zc = z - 0.24 * esc;
  if (carga === 'cohetes') portaCohetes(g, x, y, zc - 0.22 * esc, 0.21 * esc, 1.65 * esc, 19);
  else if (carga === 'ligeros') rackMisiles(g, x, y, zc + 0.02, 1.63 * esc, 0.09 * esc);
  else if (carga === 'tubos') tubosMisiles(g, x, y, zc + 0.02, 1.9 * esc, 0.075 * esc);
  else if (carga === 'deposito') tornoY(g, camo(), [[-1.1 * esc, 0.02], [-0.8 * esc, 0.2 * esc], [0.6 * esc, 0.24 * esc], [1.0 * esc, 0.12 * esc],
    [1.15 * esc, 0.01]], 16, x, y, zc - 0.25 * esc);
};

/** Cañón en torreta bajo el morro (M230, 2A42, GSh-23…): torreta de revolución, horquilla, caña y bocacha. */
const canonMenton = (g: THREE.Object3D, y: number, z: number, largo: number, r = 0.045, torreta = 0.24, canas = 1) => {
  const metal = std('#2E3032', 0.42, 0.6);
  cilindro(g, camo(), torreta, torreta * 0.92, torreta * 0.5, 0, y, z, 16);
  poner(g, memo(`cupula${torreta}`, () => conAO(new THREE.SphereGeometry(torreta * 0.82, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), false)),
    metal, 0, y, z);
  for (const s of [-1, 1]) caja(g, metal, 0.05, torreta * 1.2, torreta * 0.9, s * torreta * 0.5, y + torreta * 0.2, z - torreta * 0.95);
  for (let i = 0; i < canas; i++) {
    const dx = canas > 1 ? (i - (canas - 1) / 2) * r * 2.3 : 0;
    tornoY(g, metal, [[0, r * 2.2], [largo * 0.25, r * 1.8], [largo * 0.3, r], [largo - 0.08, r], [largo - 0.08, r * 1.4], [largo, r * 1.4]], 10,
      dx, y + torreta * 0.4, z - torreta * 0.55);
  }
};

/** Bola de sensores electroópticos: cúpula giratoria con ventanas de cristal hacia delante. */
const bolaSensor = (g: THREE.Object3D, x: number, y: number, z: number, r: number) => {
  poner(g, memo(`bola${r}`, () => conAO(new THREE.SphereGeometry(r, 20, 14), false)), std('#3E4246', 0.38, 0.45), x, y, z);
  poner(g, memo(`bolav${r}`, () => conAO(new THREE.SphereGeometry(r * 1.01, 16, 10, -0.55, 1.1, 1.0, 0.9).rotateZ(Math.PI / 2), false)),
    vidrio(), x, y, z);
  cilindro(g, std('#3E4246', 0.5, 0.4), r * 0.55, r * 0.6, r * 0.5, x, y, z + r * 0.75, 12);
};

/** Bocas de admisión y escape (discos negros, mirando adelante o atrás). */
const boca = (g: THREE.Object3D, r: number, x: number, y: number, z: number, atras = false, color = '#0C0D0E') =>
  poner(g, memo(`boca${r}|${atras}`, () => conAO(new THREE.CircleGeometry(r, 18).rotateX(atras ? Math.PI / 2 : -Math.PI / 2), false)),
    std(color, 0.95), x, y, z);

/** Góndola de motor (eje y, con su simétrica a −x): toma delante, escape detrás. */
const gondola = (g: THREE.Object3D, clave: string, x: number, y0: number, y1: number, z: number, r: number, ancho = 1, alto = 1) => {
  const w = r * ancho;
  const h = r * alto;
  cuerpo(g, clave, [[y0, w * 0.78, z + h * 0.78, z - h * 0.78, z, 2.4, 2.4, x], [y0 - 0.22, w, z + h, z - h, z, 2.6, 2.6, x],
    [y1 + 0.45, w * 0.97, z + h * 0.97, z - h * 0.96, z, 2.6, 2.6, x], [y1, w * 0.72, z + h * 0.72, z - h * 0.72, z, 2.4, 2.4, x]],
  {n: 20, espejado: true});
  for (const s of [-1, 1]) {
    boca(g, Math.min(w, h) * 0.66, s * x, y0 + 0.004, z);
    boca(g, Math.min(w, h) * 0.6, s * x, y1 - 0.004, z, true, '#24201C');
  }
};

/** Hélice propulsora o tractora (eje y): cono de buje, palas y disco del giro. */
const helice = (g: THREE.Object3D, x: number, y: number, z: number, R: number, palas: number, c: number, atras = true) => {
  const cono = R * 0.16;
  tornoY(g, std('#3A3D40', 0.4, 0.5), atras
    ? [[0.02, cono * 0.9], [-cono * 0.4, cono], [-cono * 1.6, cono * 0.4], [-cono * 2, 0.001]]
    : [[-0.02, cono * 0.9], [cono * 0.4, cono], [cono * 1.6, cono * 0.4], [cono * 2, 0.001]], 14, x, y, z);
  rotor(g, {x, y: y + (atras ? -cono * 0.5 : cono * 0.5), z, R, palas, c, eje: 'y', cubo: cono * 0.6, r0: cono * 0.5, flecha: 0.25,
    disco: 0.4, e: Math.max(0.012, c * 0.12)});
};

// ── Insignias de aviación (escarapelas por colores, sin escudos) ───────────────────

type Dibujo = (c: CanvasRenderingContext2D, s: number) => void;
const aros = (...cols: string[]): Dibujo => (c, s) => cols.forEach((col, i) => circulo(c, s / 2, s / 2, (s / 2) * (1 - i / cols.length) - 1, col));
const estrella5 = (c: CanvasRenderingContext2D, cx: number, cy: number, r: number, col: string, k = 0.4) => {
  c.fillStyle = col;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / 5;
    const rr = i % 2 ? r * k : r;
    c.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a));
  }
  c.closePath();
  c.fill();
};
const ESCARAPELAS: Record<string, Dibujo> = {
  // EE. UU.: estrella y barras de baja visibilidad (gris oscuro), como en sus helicópteros y drones.
  USA: (c, s) => {
    c.fillStyle = '#3B4045';
    c.fillRect(s * 0.02, s * 0.42, s * 0.96, s * 0.17);
    circulo(c, s / 2, s / 2, s * 0.3, '#3B4045');
    estrella5(c, s / 2, s / 2 + s * 0.02, s * 0.27, '#7A828A');
  },
  // Rusia: estrella roja con borde blanco y azul.
  RUS: (c, s) => {
    estrella5(c, s / 2, s * 0.53, s * 0.48, '#1D3F8F', 0.42);
    estrella5(c, s / 2, s * 0.53, s * 0.42, '#F4F4F4', 0.42);
    estrella5(c, s / 2, s * 0.53, s * 0.35, '#D0202E', 0.42);
  },
  // China: estrella roja con borde amarillo entre dos barras rojas.
  CHN: (c, s) => {
    c.fillStyle = '#D0202E';
    c.fillRect(s * 0.02, s * 0.44, s * 0.96, s * 0.14);
    estrella5(c, s / 2, s * 0.53, s * 0.4, '#F2C230', 0.42);
    estrella5(c, s / 2, s * 0.53, s * 0.32, '#D0202E', 0.42);
  },
  GBR: aros('#3D5A86', '#B0B6BC', '#A4373A'), FRA: aros('#1D3F8F', '#F4F4F4', '#C8202F'), ITA: aros('#1A8A3F', '#F4F4F4', '#C8202F'),
  ESP: aros('#C8202F', '#F2C230', '#C8202F'), GRC: aros('#1D5AAE', '#F4F4F4', '#1D5AAE'), IND: aros('#F08A24', '#F4F4F4', '#178A3A'),
  SAU: aros('#1C7A3E', '#F4F4F4', '#1C7A3E'), JPN: aros('#F4F4F4', '#D0202E', '#D0202E'), QAT: aros('#8A1538', '#F4F4F4', '#8A1538'),
  EGY: aros('#C8202F', '#F4F4F4', '#1C1C1C'), PAK: aros('#1C6B3A', '#F4F4F4', '#1C6B3A'), AUS: aros('#1D3F8F', '#F4F4F4', '#C8202F'),
  NLD: aros('#C8202F', '#F4F4F4', '#1D3F8F'), NOR: aros('#C8202F', '#F4F4F4', '#1D3F8F'), TUR: aros('#E30A17', '#F4F4F4', '#E30A17'),
  IRN: aros('#239F40', '#F4F4F4', '#DA0000'), UKR: aros('#FFD500', '#0057B7'), DZA: aros('#006233', '#F4F4F4', '#D21034'),
  VNM: aros('#F2C230', '#DA251D'), AZE: aros('#0092BC', '#E4002B', '#00AF66'), MAR: aros('#C1272D', '#F4F4F4', '#006233'),
  THA: aros('#C8202F', '#F4F4F4', '#1D3F8F', '#F4F4F4', '#C8202F'), ARE: aros('#1C1C1C', '#F4F4F4', '#00732F', '#C8202F'),
  KWT: aros('#1C1C1C', '#F4F4F4', '#007A3D', '#CE1126'), BRA: aros('#1C8A3E', '#F2C230', '#1D3F8F'), IRQ: aros('#1C1C1C', '#F4F4F4', '#CE1126'),
  DEU: (c, s) => {
    c.fillStyle = '#F2F2F2';
    c.fillRect(s * 0.38, s * 0.06, s * 0.24, s * 0.88);
    c.fillRect(s * 0.06, s * 0.38, s * 0.88, s * 0.24);
    c.fillStyle = '#1C1C1C';
    c.fillRect(s * 0.43, s * 0.12, s * 0.14, s * 0.76);
    c.fillRect(s * 0.12, s * 0.43, s * 0.76, s * 0.14);
  },
  ISR: (c, s) => {
    aros('#2050A8', '#F4F4F4')(c, s);
    c.strokeStyle = '#2050A8';
    c.lineWidth = s * 0.06;
    for (const g0 of [0, Math.PI]) {
      c.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = g0 - Math.PI / 2 + (i * Math.PI * 2) / 3;
        c[i ? 'lineTo' : 'moveTo'](s / 2 + Math.cos(a) * s * 0.28, s / 2 + Math.sin(a) * s * 0.28);
      }
      c.closePath();
      c.stroke();
    }
  },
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
  },
  POL: (c, s) => {
    c.fillStyle = '#F4F4F4';
    c.fillRect(s * 0.1, s * 0.1, s * 0.8, s * 0.8);
    c.fillStyle = '#D0202E';
    c.fillRect(s * 0.14, s * 0.14, s * 0.36, s * 0.36);
    c.fillRect(s * 0.5, s * 0.5, s * 0.36, s * 0.36);
  },
  TWN: (c, s) => {
    aros('#1D3F8F')(c, s);
    estrella5(c, s / 2, s / 2, s * 0.38, '#F4F4F4', 0.62);
    circulo(c, s / 2, s / 2, s * 0.17, '#1D3F8F');
  },
  IDN: (c, s) => {
    aros('#D0202E', '#F4F4F4', '#D0202E')(c, s);
  },
};
const texEscarapela = (pais: string) => lienzo(`esc|${pais}`, 128, 128, (c, s) => {
  c.clearRect(0, 0, s, s);
  (ESCARAPELAS[pais] ?? aros('#5A6168', '#9AA1A7', '#5A6168'))(c, s);
});

const rayo = new THREE.Raycaster();
/**
 * Pega un calco plano sobre la chapa: lanza un rayo desde `desde` en la dirección `dir` contra las piezas pintadas
 * (userData.pintado) y lo apoya en el punto de impacto, orientado a la normal y con el «arriba» del dibujo hacia `arriba`.
 */
const calcar = (g: THREE.Group, t: THREE.Texture, ancho: number, alto: number, desde: number[], dir: number[], arriba = [0, 0, 1]) => {
  g.updateMatrixWorld(true);
  const blancos: THREE.Object3D[] = [];
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.userData.pintado) blancos.push(o); });
  rayo.set(V(desde[0], desde[1], desde[2]), V(dir[0], dir[1], dir[2]).normalize());
  const hit = rayo.intersectObjects(blancos, false)[0];
  if (!hit?.face) return;
  const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  if (n.dot(rayo.ray.direction) > 0) n.negate();
  const der = new THREE.Vector3().crossVectors(V(arriba[0], arriba[1], arriba[2]), n).normalize();
  const up = new THREE.Vector3().crossVectors(n, der).normalize();
  const o = poner(g, memo(`calcoA${ancho}|${alto}`, () => conAO(new THREE.PlaneGeometry(ancho, alto), false)), calcoMat(t, true));
  o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(der, up, n));
  o.position.copy(hit.point).addScaledVector(n, 0.012);
};

/** Escarapelas en los dos costados (helicópteros: en el botalón) y, si se da `ala`, en el extradós de las dos alas. */
const insignias = (g: THREE.Group, costado: [number, number] | null, tam: number, ala?: [number, number], tamAla = tam) => {
  const t = texEscarapela(paisActual);
  for (const s of [-1, 1]) {
    if (costado) calcar(g, t, tam, tam, [s * 40, costado[0], costado[1]], [-s, 0, 0]);
    if (ala) calcar(g, t, tamAla, tamAla, [s * ala[0], ala[1], 40], [0, 0, -1], [0, 1, 0]);
  }
};

// ── Helicópteros ─────────────────────────────────────────────────────────────────
// Ejes: y = morro, z = arriba, en metros, con el plano del rotor y el tren tal como vuelan (tren fijo a la vista; el
// retráctil del Ka-52, recogido). Las cotas de las secciones salen de las medidas publicadas (largo de fuselaje,
// diámetro de rotor, altura, envergadura de las alas) y de perfiles y fotografías; lo no publicado es estimado.

type Rueda = {x: number; y: number; z: number; R: number};
/** Helicóptero de ataque en tándem (AH-64, Mi-28, Z-10, T129, Tiger, LCH): las piezas que comparten, con sus cotas. */
type Tandem = {
  clave: string;
  fus: Sec[];
  cab: Sec[];
  marcos: number[];
  lomo: Sec[];
  mot: {x: number; y0: number; y1: number; z: number; r: number; ancho?: number; alto?: number};
  mastil: {y: number; z0: number; z1: number; r?: number};
  rotor: Rotor;
  cola: Rotor;
  deriva: SecAla[];
  estab?: SecAla[];
  /** Placas de punta del estabilizador (Tiger, T129, LCH, Z-10): [alto arriba, alto abajo]. */
  placas?: [number, number];
  ala: SecAla[];
  pilones: [number, Carga][];
  canon?: {y: number; z: number; largo: number; r?: number; torreta?: number; canas?: number};
  sensor?: {y: number; z: number; r: number};
  ruedas: Rueda[];
  cola_rueda?: Rueda;
  insignia: [number, number, number];
  escape?: 'caja' | 'abajo' | 'arriba';
};

const tandem = (o: Tandem) => {
  const g = new THREE.Group();
  const k = o.clave;
  cuerpo(g, `${k}fus`, o.fus, {n: 30});
  cuerpo(g, `${k}lomo`, o.lomo, {n: 22});
  cristalera(g, `${k}cab`, o.cab, o.marcos);
  // Montante central de la cristalera (el canto de los paneles planos de arriba).
  const c0 = o.cab[1];
  const c1 = o.cab[o.cab.length - 2];
  barra(g, camo(), V(0, c0[0], c0[2] + 0.01), V(0, c1[0], c1[2] + 0.01), 0.025, 5);
  const {x, y0, y1, z, r} = o.mot;
  gondola(g, `${k}mot`, x, y0, y1, z, r, o.mot.ancho, o.mot.alto);
  // Escapes con supresor de infrarrojos: cajas que echan el chorro hacia fuera (Apache), hacia abajo (Mi-28) o arriba.
  for (const s of [-1, 1]) {
    const e = o.escape ?? 'caja';
    const t = caja(g, std('#3A3C3A', 0.7, 0.3), r * 1.1, r * 2.2, r * 1.1, s * (x + r * 0.35), y1 - r * 0.9, z - r * 0.55);
    t.rotation.set(e === 'abajo' ? 0.5 : e === 'arriba' ? -0.5 : 0, 0, s * (e === 'caja' ? 0.45 : 0.2));
    boca(g, r * 0.42, s * (x + r * (e === 'caja' ? 0.95 : 0.5)), y1 - r * 2.0, z + (e === 'arriba' ? r * 0.3 : -r * 0.15), true, '#1E1A17');
  }
  mastil(g, o.mastil.y, o.mastil.z0, o.mastil.z1, o.mastil.r);
  rotor(g, o.rotor);
  rotor(g, {...o.cola, eje: 'x', disco: 0.45});
  plano(g, `${k}deriva`, o.deriva, false);
  if (o.estab) {
    plano(g, `${k}estab`, o.estab);
    if (o.placas) {
      const t = o.estab[o.estab.length - 1];
      plano(g, `${k}placa`, [[t[0] + 0.02, t[1] + 0.05, t[2] - o.placas[1], t[3] * 0.95, 0.05], [t[0] + 0.02, t[1] - 0.1, t[2] + o.placas[0],
        t[3] * 0.7, 0.04]]);
    }
  }
  // Rotor de cola: caja de engranajes en la punta de la deriva.
  cilindro(g, camo(), 0.13, 0.11, Math.abs(o.cola.x ?? 0) - 0.04, 0, o.cola.y, o.cola.z, 10).rotation.y = (o.cola.x ?? 0) > 0 ? Math.PI / 2 : -Math.PI / 2;
  plano(g, `${k}ala`, o.ala);
  const raiz = o.ala[0];
  const punta = o.ala[o.ala.length - 1];
  for (const [px, carga] of o.pilones) {
    const t = (px - raiz[0]) / (punta[0] - raiz[0]);
    const yb = raiz[1] + (punta[1] - raiz[1]) * t;
    const cu = raiz[3] + (punta[3] - raiz[3]) * t;
    const zz = raiz[2] + (punta[2] - raiz[2]) * t - (raiz[4] + (punta[4] - raiz[4]) * t) * 0.35;
    for (const s of [-1, 1]) pilon(g, s * px, yb - cu * 0.45, zz, carga);
  }
  if (o.canon) canonMenton(g, o.canon.y, o.canon.z, o.canon.largo, o.canon.r, o.canon.torreta, o.canon.canas);
  if (o.sensor) bolaSensor(g, 0, o.sensor.y, o.sensor.z, o.sensor.r);
  // Tren fijo: ruedas principales con su pata hasta el vientre y rueda de cola.
  for (const rd of o.ruedas) for (const s of [-1, 1]) {
    ruedaAero(g, rd.R, rd.R * 0.6, s * rd.x, rd.y, rd.z);
    const sv = seccionEn(o.fus, rd.y + 0.15);
    pata(g, V(s * (rd.x - rd.R * 0.35), rd.y, rd.z), V(s * sv[1] * 0.6, rd.y + 0.25, sv[3] + 0.12), 0.05);
    barra(g, std('#4A4E52', 0.5, 0.5), V(s * (rd.x - rd.R * 0.35), rd.y, rd.z), V(s * sv[1] * 0.7, rd.y - 0.6, sv[3] + 0.2), 0.035, 6);
  }
  if (o.cola_rueda) {
    const rd = o.cola_rueda;
    ruedaAero(g, rd.R, rd.R * 0.7, 0, rd.y, rd.z);
    const sv = seccionEn(o.fus, rd.y + 0.3);
    pata(g, V(0, rd.y, rd.z), V(0, rd.y + 0.35, sv[3] + 0.05), 0.035);
  }
  // Luces de navegación y baliza anticolisión.
  poner(g, memo('foco', () => conAO(new THREE.SphereGeometry(0.06, 8, 6), false)), luz('#FF3B30'), -punta[0], punta[1] - punta[3] * 0.5, punta[2]);
  poner(g, memo('foco', () => conAO(new THREE.SphereGeometry(0.06, 8, 6), false)), luz('#38E07B'), punta[0], punta[1] - punta[3] * 0.5, punta[2]);
  const [iy, iz, it] = o.insignia;
  insignias(g, [iy, iz], it);
  return g;
};

/**
 * AH-64E Apache Guardian (Boeing): 17,73 m de largo con los rotores girando, rotor de 14,63 m, 4,95 m de alto con el
 * radar Longbow, envergadura de las alas 5,23 m (fichas del Ejército de EE. UU. y del fabricante). Cabina en tándem
 * escalonada (tirador delante y abajo), TADS/PNVS en el morro, M230 bajo la barbilla, cajas de aviónica a los costados,
 * escapes «black hole», radar Longbow sobre el rotor, rotor de cola en tijera a babor.
 */
const ah64 = () => {
  const g = tandem({
    clave: 'ah64',
    fus: [[5.55, 0.12, -0.05, -0.42, -0.25, 2.2, 2.2], [5.2, 0.4, 0.3, -0.7, -0.2, 3, 3], [4.4, 0.5, 0.55, -0.85, -0.15, 3.5, 3.5],
      [3.0, 0.56, 0.75, -0.95, -0.1, 3.5, 3.8], [1.5, 0.62, 1.05, -1.0, -0.05, 3.5, 3.8], [0.0, 0.66, 1.2, -0.98, 0.0, 3.5, 3.6],
      [-1.5, 0.62, 1.1, -0.85, 0.05, 3.2, 3.2], [-2.8, 0.44, 0.9, -0.45, 0.2, 2.8, 2.6], [-4.4, 0.27, 0.7, -0.1, 0.3, 2.4, 2.4],
      [-7.9, 0.19, 0.6, 0.14, 0.36, 2.2, 2.2], [-8.7, 0.15, 0.58, 0.2, 0.38, 2.2, 2.2]],
    cab: [[4.55, 0.06, 0.52, 0.42, 0.46, 3, 2], [4.3, 0.42, 0.95, 0.3, 0.45, 3.2, 2], [3.3, 0.47, 1.18, 0.3, 0.5, 3.2, 2],
      [2.85, 0.48, 1.22, 0.3, 0.5, 3.2, 2], [2.7, 0.48, 1.55, 0.3, 0.55, 3.2, 2], [1.8, 0.49, 1.72, 0.3, 0.6, 3.2, 2],
      [1.0, 0.45, 1.68, 0.3, 0.6, 3.2, 2], [0.75, 0.12, 1.45, 0.5, 0.7, 3, 2]],
    marcos: [4.3, 3.3, 2.78, 1.8, 0.98],
    lomo: [[1.0, 0.2, 1.45, 1.0, 1.1, 2.5, 2], [0.6, 0.5, 1.6, 0.9, 1.15, 3, 2], [-1.0, 0.55, 1.6, 0.9, 1.15, 3, 2],
      [-2.6, 0.4, 1.35, 0.8, 1.0, 2.6, 2], [-3.4, 0.08, 1.05, 0.75, 0.9, 2.2, 2]],
    mot: {x: 0.95, y0: 0.55, y1: -2.3, z: 1.05, r: 0.36},
    mastil: {y: 0, z0: 1.5, z1: 2.4},
    rotor: {y: 0, z: 2.5, R: 7.315, palas: 4, c: 0.53, flecha: 0.4},
    cola: {x: -0.34, y: -8.6, z: 2.05, R: 1.4, palas: 4, c: 0.25, tijera: true},
    deriva: derivaSecs(0, 0.5, 0, [[0, -7.55, 1.25, 0.2], [1.95, -8.35, 0.75, 0.12]]),
    estab: [[0.15, -8.15, 0.48, 0.62, 0.08], [1.7, -8.3, 0.48, 0.5, 0.06]],
    ala: [[0.6, 0.45, 0.15, 1.05, 0.15], [2.6, 0.3, 0.2, 0.75, 0.09]],
    pilones: [[1.35, 'cohetes'], [2.25, 'ligeros']],
    canon: {y: 2.55, z: -0.98, largo: 1.7, r: 0.045, torreta: 0.25},
    ruedas: [{x: 1.0, y: 2.45, z: -1.55, R: 0.32}],
    cola_rueda: {x: 0, y: -7.5, z: -0.3, R: 0.17},
    insignia: [-4.9, 0.42, 0.5],
  });
  // Cajas de aviónica (EFAB) a los costados de la cabina, de la torreta a las alas.
  cuerpo(g, 'ah64efab', [[4.1, 0.03, -0.25, -0.55, -0.4, 2, 2, 0.5], [3.6, 0.2, -0.05, -0.72, -0.38, 2.6, 2.6, 0.6],
    [0.6, 0.22, 0.02, -0.72, -0.35, 2.6, 2.6, 0.66], [-0.3, 0.05, -0.1, -0.55, -0.32, 2.2, 2.2, 0.6]], {n: 16, espejado: true});
  // TADS/PNVS: tambor de la torreta con las dos «orejas» de ventanas y el sensor de pilotaje encima.
  const verdeOsc = std('#3C4234', 0.7, 0.1);
  poner(g, geoCilX(0.4, 0.66, 20), verdeOsc, 0, 5.15, -0.42);
  for (const s of [-1, 1]) {
    cajaS(g, verdeOsc, 0.2, 0.55, 0.42, s * 0.46, 5.15, -0.62, 0, 0.1);
    caja(g, vidrio(), 0.03, 0.3, 0.24, s * 0.565, 5.22, -0.55);
  }
  caja(g, vidrio(), 0.3, 0.04, 0.22, 0, 5.55, -0.55);
  poner(g, memo('pnvs', () => conAO(new THREE.SphereGeometry(0.17, 14, 10).scale(1, 1, 0.9), false)), verdeOsc, 0, 4.95, 0.12);
  caja(g, vidrio(), 0.14, 0.04, 0.1, 0, 5.11, 0.06);
  // Radar Longbow (AN/APG-78) sobre el rotor: soporte y cúpula aplanada.
  cilindro(g, verdeOsc, 0.14, 0.14, 0.42, 0, 0, 2.6, 10);
  poner(g, memo('longbow', () => conAO(new THREE.SphereGeometry(0.58, 22, 12).scale(1, 1, 0.48), false)), std('#4B513F', 0.7, 0.1), 0, 0, 3.1);
  // Cortacables delante de las cabinas.
  barra(g, std('#5A5E62', 0.4, 0.6), V(0, 4.5, 0.55), V(0, 4.15, 1.35), 0.02, 5);
  return normalizar(g, {vuela: true, modelo: 'AH-64E'});
};

/**
 * Mi-28NM «Havoc»: fuselaje de 17,01 m, rotor de cinco palas de 17,2 m, envergadura 4,88 m (Mil). Cabinas acorazadas
 * de cristal plano en tándem, cañón 2A42 de 30 mm en torreta bajo el morro, bola de sensores en la nariz, radar N025E
 * sobre el rotor, escapes hacia abajo, rotor de cola en tijera a estribor en lo alto de la deriva, rueda de cola.
 */
const mi28 = () => {
  const g = tandem({
    clave: 'mi28',
    fus: [[7.7, 0.15, 0.0, -0.5, -0.3, 2.2, 2.2], [7.2, 0.45, 0.45, -0.85, -0.25, 3, 3], [6.0, 0.6, 0.7, -1.05, -0.2, 3.5, 3.8],
      [4.2, 0.72, 1.0, -1.15, -0.1, 3.8, 4], [2.0, 0.8, 1.35, -1.15, 0.0, 3.8, 4], [0.0, 0.85, 1.45, -1.05, 0.05, 3.5, 3.6],
      [-1.8, 0.75, 1.35, -0.85, 0.15, 3.2, 3.2], [-3.2, 0.5, 1.1, -0.4, 0.3, 2.8, 2.6], [-5.0, 0.32, 0.88, 0.0, 0.42, 2.4, 2.4],
      [-8.6, 0.24, 0.9, 0.28, 0.58, 2.2, 2.2], [-9.3, 0.18, 0.95, 0.38, 0.64, 2.2, 2.2]],
    cab: [[7.0, 0.08, 0.55, 0.45, 0.5, 3, 2], [6.7, 0.5, 1.05, 0.4, 0.5, 4, 2], [5.4, 0.55, 1.3, 0.4, 0.55, 4, 2], [4.9, 0.56, 1.35, 0.4, 0.55, 4, 2],
      [4.7, 0.56, 1.85, 0.4, 0.6, 4, 2], [3.6, 0.58, 2.0, 0.4, 0.65, 4, 2], [2.8, 0.5, 1.95, 0.5, 0.7, 4, 2], [2.5, 0.12, 1.7, 0.8, 0.9, 3, 2]],
    marcos: [6.65, 5.6, 4.8, 3.8, 2.78],
    lomo: [[2.8, 0.3, 1.75, 1.2, 1.3, 2.5, 2], [2.2, 0.62, 1.95, 1.0, 1.35, 3, 2], [-1.2, 0.65, 1.95, 1.0, 1.35, 3, 2],
      [-3.0, 0.45, 1.6, 0.9, 1.2, 2.6, 2], [-3.8, 0.1, 1.25, 0.9, 1.05, 2.2, 2]],
    mot: {x: 1.02, y0: 1.7, y1: -2.5, z: 1.55, r: 0.42},
    mastil: {y: 0.5, z0: 2.0, z1: 2.85, r: 0.18},
    rotor: {y: 0.5, z: 2.95, R: 8.6, palas: 5, c: 0.67, flecha: 0.3},
    cola: {x: 0.36, y: -9.15, z: 2.95, R: 1.92, palas: 4, c: 0.3, tijera: true},
    deriva: derivaSecs(0, 0.75, 0, [[0, -8.25, 1.6, 0.24], [2.45, -9.35, 1.05, 0.14]]),
    estab: [[0.2, -8.0, 0.78, 0.75, 0.08], [1.45, -8.2, 0.82, 0.55, 0.06]],
    ala: [[0.8, 0.9, 0.38, 1.3, 0.18], [2.45, 0.75, 0.18, 1.0, 0.1]],
    pilones: [[1.35, 'cohetes'], [2.1, 'tubos']],
    canon: {y: 5.55, z: -1.12, largo: 2.4, r: 0.06, torreta: 0.32},
    sensor: {y: 7.55, z: -0.28, r: 0.36},
    ruedas: [{x: 1.15, y: 4.6, z: -1.78, R: 0.36}],
    cola_rueda: {x: 0, y: -8.6, z: -0.1, R: 0.2},
    insignia: [-5.6, 0.55, 0.62],
    escape: 'abajo',
  });
  // Radar N025E sobre el cubo y lanzabengalas en las puntas de las alas.
  cilindro(g, camo(), 0.13, 0.13, 0.45, 0, 0.5, 3.1, 10);
  poner(g, memo('n025', () => conAO(new THREE.SphereGeometry(0.62, 22, 12).scale(1, 1, 0.62), false)), camo(), 0, 0.5, 3.7);
  for (const s of [-1, 1]) tornoY(g, camo(), [[-0.55, 0.05], [-0.45, 0.13], [0.35, 0.13], [0.55, 0.07]], 12, s * 2.5, 0.25, 0.16);
  return normalizar(g, {vuela: true, modelo: 'Mi-28NM'});
};

/**
 * Z-10 (Changhe/AVIC): fuselaje de 14,15 m, rotor de cinco palas de 13,0 m, alto 3,85 m (cifras publicadas por la
 * prensa china; aproximadas). Fuselaje anguloso de baja firma, cabinas escalonadas de cristal plano, bola de
 * sensores en el morro, cañón bajo la barbilla, escapes hacia arriba, HJ-10 y cohetes en las alas.
 */
const z10 = () => {
  const g = tandem({
    clave: 'z10',
    fus: [[6.7, 0.12, -0.1, -0.5, -0.3, 1.8, 1.8], [6.2, 0.42, 0.35, -0.8, -0.25, 2.2, 2.4], [5.0, 0.52, 0.6, -0.95, -0.2, 2.6, 2.8],
      [3.2, 0.6, 0.95, -1.0, -0.1, 2.8, 3], [1.2, 0.68, 1.15, -0.95, 0.0, 2.8, 3], [-0.6, 0.66, 1.15, -0.85, 0.05, 2.6, 2.8],
      [-2.2, 0.48, 0.95, -0.45, 0.2, 2.2, 2.2], [-3.8, 0.28, 0.72, -0.1, 0.3, 1.9, 1.9], [-6.9, 0.2, 0.65, 0.15, 0.38, 1.8, 1.8],
      [-7.6, 0.16, 0.65, 0.22, 0.4, 1.8, 1.8]],
    cab: [[5.8, 0.06, 0.62, 0.5, 0.55, 2, 2], [5.5, 0.44, 1.0, 0.4, 0.5, 2.2, 2], [4.4, 0.48, 1.22, 0.4, 0.55, 2.2, 2], [3.95, 0.49, 1.25, 0.4, 0.55, 2.2, 2],
      [3.8, 0.5, 1.62, 0.4, 0.6, 2.2, 2], [2.7, 0.52, 1.75, 0.4, 0.65, 2.2, 2], [1.9, 0.45, 1.68, 0.5, 0.7, 2.2, 2], [1.6, 0.12, 1.45, 0.8, 0.9, 2, 2]],
    marcos: [5.45, 4.5, 3.88, 2.8, 1.85],
    lomo: [[1.9, 0.25, 1.55, 1.0, 1.15, 2.2, 2], [1.4, 0.58, 1.72, 0.9, 1.2, 2.4, 2], [-1.0, 0.6, 1.7, 0.9, 1.2, 2.4, 2],
      [-2.6, 0.38, 1.35, 0.85, 1.05, 2.2, 2], [-3.2, 0.08, 1.1, 0.85, 0.95, 2, 2]],
    mot: {x: 0.98, y0: 1.2, y1: -2.2, z: 1.22, r: 0.36, alto: 1.1},
    mastil: {y: 0.3, z0: 1.7, z1: 2.4},
    rotor: {y: 0.3, z: 2.5, R: 6.5, palas: 5, c: 0.45, flecha: 0.35},
    cola: {x: 0.3, y: -7.25, z: 2.2, R: 1.4, palas: 4, c: 0.24},
    deriva: derivaSecs(0, 0.55, 0, [[0, -6.6, 1.2, 0.18], [1.9, -7.4, 0.75, 0.12]]),
    estab: [[0.15, -6.05, 0.5, 0.6, 0.07], [1.35, -6.2, 0.5, 0.45, 0.05]],
    placas: [0.45, 0.2],
    ala: [[0.62, 0.55, 0.25, 1.05, 0.15], [2.2, 0.4, 0.2, 0.75, 0.09]],
    pilones: [[1.25, 'cohetes'], [2.0, 'ligeros']],
    canon: {y: 3.4, z: -1.02, largo: 1.6, r: 0.045, torreta: 0.24},
    sensor: {y: 6.55, z: -0.4, r: 0.38},
    ruedas: [{x: 0.95, y: 3.6, z: -1.45, R: 0.3}],
    cola_rueda: {x: 0, y: -6.5, z: -0.12, R: 0.16},
    insignia: [-4.6, 0.45, 0.52],
    escape: 'arriba',
  });
  return normalizar(g, {vuela: true, modelo: 'Z-10'});
};

/**
 * T129 ATAK (TUSAŞ, de la A129 Mangusta): 14,54 m de largo total, rotor de cinco palas de 11,9 m, alto 3,4 m (TUSAŞ).
 * Fuselaje estrecho, cabinas escalonadas, FLIR en el morro, cañón de tres tubos de 20 mm, UMTAS y cohetes en las alas,
 * rotor de cola bipala a babor y estabilizador con placas.
 */
const t129 = () => {
  const g = tandem({
    clave: 't129',
    fus: [[6.15, 0.1, -0.05, -0.4, -0.25, 2.2, 2.2], [5.7, 0.36, 0.3, -0.66, -0.2, 2.8, 3], [4.6, 0.45, 0.5, -0.8, -0.15, 3.2, 3.4],
      [3.0, 0.5, 0.8, -0.88, -0.1, 3.2, 3.4], [1.3, 0.56, 1.0, -0.85, 0.0, 3.2, 3.4], [-0.3, 0.56, 1.05, -0.75, 0.05, 3, 3],
      [-1.8, 0.42, 0.9, -0.4, 0.2, 2.6, 2.4], [-3.3, 0.24, 0.66, -0.05, 0.3, 2.3, 2.3], [-6.0, 0.17, 0.6, 0.15, 0.36, 2.2, 2.2],
      [-6.6, 0.14, 0.6, 0.2, 0.38, 2.2, 2.2]],
    cab: [[5.3, 0.06, 0.5, 0.4, 0.45, 2.6, 2], [5.05, 0.38, 0.88, 0.3, 0.42, 2.8, 2], [4.0, 0.42, 1.08, 0.3, 0.48, 2.8, 2], [3.6, 0.43, 1.12, 0.3, 0.5, 2.8, 2],
      [3.45, 0.44, 1.45, 0.3, 0.55, 2.8, 2], [2.4, 0.45, 1.58, 0.3, 0.6, 2.8, 2], [1.6, 0.4, 1.52, 0.4, 0.65, 2.6, 2], [1.35, 0.1, 1.3, 0.7, 0.85, 2.4, 2]],
    marcos: [5.0, 4.1, 3.52, 2.5, 1.55],
    lomo: [[1.6, 0.22, 1.4, 0.9, 1.0, 2.4, 2], [1.1, 0.48, 1.55, 0.85, 1.05, 2.8, 2], [-0.9, 0.5, 1.5, 0.85, 1.05, 2.8, 2],
      [-2.3, 0.32, 1.2, 0.8, 0.95, 2.4, 2], [-2.9, 0.07, 1.0, 0.8, 0.88, 2.2, 2]],
    mot: {x: 0.8, y0: 0.9, y1: -2.0, z: 1.1, r: 0.3},
    mastil: {y: 0, z0: 1.5, z1: 2.0, r: 0.14},
    rotor: {y: 0, z: 2.1, R: 5.95, palas: 5, c: 0.4, flecha: 0.35},
    cola: {x: -0.26, y: -6.25, z: 1.78, R: 1.15, palas: 2, c: 0.24},
    deriva: derivaSecs(0, 0.5, 0, [[0, -5.6, 1.1, 0.16], [1.55, -6.3, 0.7, 0.1]]),
    estab: [[0.12, -5.2, 0.42, 0.55, 0.07], [1.2, -5.3, 0.42, 0.42, 0.05]],
    placas: [0.35, 0.15],
    ala: [[0.55, 0.3, 0.2, 0.85, 0.13], [1.95, 0.2, 0.15, 0.65, 0.08]],
    pilones: [[1.1, 'cohetes'], [1.75, 'ligeros']],
    canon: {y: 3.6, z: -0.9, largo: 1.4, r: 0.03, torreta: 0.22, canas: 3},
    sensor: {y: 6.05, z: -0.3, r: 0.32},
    ruedas: [{x: 0.85, y: 3.3, z: -1.3, R: 0.27}],
    cola_rueda: {x: 0, y: -5.4, z: -0.08, R: 0.15},
    insignia: [-4.0, 0.42, 0.44],
  });
  return normalizar(g, {vuela: true, modelo: 'T129 ATAK'});
};

/**
 * Tiger HAD/UHT (Airbus Helicopters): fuselaje de 14,08 m, rotor cuatripala de 13,0 m, alto 3,83 m (Airbus). Piloto
 * delante y artillero detrás (al revés que el Apache), visor Strix sobre el techo, cañón de 30 mm bajo la barbilla
 * (HAD), rotor de cola tripala a estribor y estabilizador con placas en la punta del botalón.
 */
const tiger = () => {
  const g = tandem({
    clave: 'tiger',
    fus: [[7.0, 0.08, -0.05, -0.3, -0.2, 2, 2], [6.4, 0.36, 0.25, -0.6, -0.15, 2.6, 2.8], [5.2, 0.48, 0.5, -0.8, -0.1, 3, 3.2],
      [3.6, 0.56, 0.82, -0.9, -0.05, 3.2, 3.4], [1.8, 0.64, 1.05, -0.88, 0.0, 3.2, 3.4], [0.0, 0.66, 1.1, -0.8, 0.05, 3, 3.2],
      [-1.6, 0.55, 1.0, -0.55, 0.15, 2.8, 2.6], [-3.2, 0.3, 0.75, -0.1, 0.3, 2.4, 2.3], [-6.4, 0.2, 0.62, 0.12, 0.36, 2.2, 2.2],
      [-7.0, 0.16, 0.62, 0.2, 0.38, 2.2, 2.2]],
    cab: [[6.0, 0.06, 0.55, 0.45, 0.5, 2.6, 2], [5.7, 0.42, 0.95, 0.35, 0.48, 2.8, 2], [4.5, 0.47, 1.15, 0.35, 0.52, 2.8, 2], [4.05, 0.48, 1.2, 0.35, 0.55, 2.8, 2],
      [3.9, 0.49, 1.5, 0.35, 0.6, 2.8, 2], [2.8, 0.5, 1.62, 0.35, 0.65, 2.8, 2], [2.05, 0.44, 1.56, 0.45, 0.7, 2.6, 2], [1.8, 0.12, 1.35, 0.75, 0.9, 2.4, 2]],
    marcos: [5.65, 4.55, 3.98, 2.85, 2.0],
    lomo: [[2.0, 0.25, 1.45, 0.95, 1.05, 2.4, 2], [1.4, 0.6, 1.62, 0.85, 1.1, 2.8, 2], [-1.0, 0.62, 1.6, 0.85, 1.1, 2.8, 2],
      [-2.6, 0.36, 1.25, 0.8, 1.0, 2.4, 2], [-3.2, 0.08, 1.02, 0.8, 0.9, 2.2, 2]],
    mot: {x: 0.85, y0: 1.0, y1: -2.4, z: 1.2, r: 0.32},
    mastil: {y: 0.2, z0: 1.6, z1: 2.2},
    rotor: {y: 0.2, z: 2.3, R: 6.5, palas: 4, c: 0.5, flecha: 0.2},
    cola: {x: 0.3, y: -6.6, z: 1.95, R: 1.35, palas: 3, c: 0.3},
    deriva: derivaSecs(0, 0.5, 0, [[0, -6.0, 1.1, 0.16], [1.7, -6.7, 0.75, 0.1]]),
    estab: [[0.15, -5.6, 0.45, 0.6, 0.07], [1.25, -5.7, 0.45, 0.5, 0.05]],
    placas: [0.4, 0.25],
    ala: [[0.62, 0.55, 0.25, 1.0, 0.14], [2.2, 0.45, 0.15, 0.75, 0.08]],
    pilones: [[1.3, 'cohetes'], [2.0, 'ligeros']],
    canon: {y: 4.4, z: -0.98, largo: 1.5, r: 0.05, torreta: 0.26},
    sensor: {y: 6.85, z: -0.12, r: 0.16},
    ruedas: [{x: 0.95, y: 3.4, z: -1.35, R: 0.3}],
    cola_rueda: {x: 0, y: -5.9, z: -0.12, R: 0.16},
    insignia: [-4.4, 0.45, 0.46],
  });
  // Visor Strix del artillero sobre el techo de la cabina trasera.
  cilindro(g, camo(), 0.12, 0.1, 0.3, 0, 3.2, 1.55, 10);
  bolaSensor(g, 0, 3.2, 2.02, 0.22);
  return normalizar(g, {vuela: true, modelo: 'Tiger HAD'});
};

/**
 * LCH Prachand (HAL): 15,8 m de largo, rotor cuatripala de 13,3 m, alto 4,7 m (HAL). Fuselaje muy estrecho con
 * cabinas en tándem, torreta electroóptica sobre el morro, cañón M621 de 20 mm bajo la barbilla, cohetes y Helina.
 */
const lch = () => {
  const g = tandem({
    clave: 'lch',
    fus: [[7.1, 0.08, 0.0, -0.35, -0.2, 2, 2], [6.5, 0.34, 0.3, -0.62, -0.15, 2.6, 2.8], [5.2, 0.42, 0.55, -0.8, -0.1, 3, 3.2],
      [3.5, 0.48, 0.85, -0.9, -0.05, 3, 3.4], [1.6, 0.58, 1.08, -0.88, 0.0, 3, 3.4], [-0.2, 0.6, 1.12, -0.78, 0.05, 3, 3.2],
      [-1.8, 0.48, 1.0, -0.5, 0.15, 2.6, 2.6], [-3.4, 0.26, 0.75, -0.05, 0.3, 2.3, 2.3], [-6.9, 0.18, 0.66, 0.15, 0.38, 2.2, 2.2],
      [-7.5, 0.15, 0.66, 0.22, 0.4, 2.2, 2.2]],
    cab: [[6.05, 0.06, 0.58, 0.48, 0.52, 2.6, 2], [5.8, 0.38, 0.98, 0.38, 0.48, 2.8, 2], [4.7, 0.42, 1.15, 0.38, 0.52, 2.8, 2], [4.25, 0.43, 1.2, 0.38, 0.55, 2.8, 2],
      [4.1, 0.44, 1.52, 0.38, 0.6, 2.8, 2], [3.0, 0.45, 1.66, 0.38, 0.65, 2.8, 2], [2.2, 0.4, 1.6, 0.48, 0.7, 2.6, 2], [1.95, 0.1, 1.4, 0.78, 0.9, 2.4, 2]],
    marcos: [5.75, 4.75, 4.18, 3.05, 2.15],
    lomo: [[2.2, 0.24, 1.5, 1.0, 1.1, 2.4, 2], [1.6, 0.55, 1.7, 0.9, 1.15, 2.8, 2], [-1.2, 0.58, 1.68, 0.9, 1.15, 2.8, 2],
      [-2.8, 0.34, 1.3, 0.85, 1.05, 2.4, 2], [-3.4, 0.07, 1.05, 0.85, 0.95, 2.2, 2]],
    mot: {x: 0.85, y0: 1.1, y1: -2.6, z: 1.25, r: 0.32},
    mastil: {y: 0, z0: 1.7, z1: 2.3},
    rotor: {y: 0, z: 2.4, R: 6.65, palas: 4, c: 0.5, flecha: 0.3},
    cola: {x: -0.3, y: -7.1, z: 2.1, R: 1.3, palas: 4, c: 0.24},
    deriva: derivaSecs(0, 0.55, 0, [[0, -6.4, 1.15, 0.17], [1.8, -7.2, 0.75, 0.1]]),
    estab: [[0.15, -5.9, 0.48, 0.62, 0.07], [1.3, -6.0, 0.48, 0.5, 0.05]],
    placas: [0.38, 0.2],
    ala: [[0.58, 0.55, 0.25, 1.0, 0.14], [2.1, 0.45, 0.18, 0.75, 0.08]],
    pilones: [[1.2, 'cohetes'], [1.9, 'ligeros']],
    canon: {y: 4.4, z: -1.0, largo: 1.3, r: 0.04, torreta: 0.24},
    sensor: {y: 6.75, z: 0.28, r: 0.3},
    ruedas: [{x: 0.9, y: 3.8, z: -1.4, R: 0.3}],
    cola_rueda: {x: 0, y: -6.3, z: -0.05, R: 0.15},
    insignia: [-4.8, 0.48, 0.48],
  });
  return normalizar(g, {vuela: true, modelo: 'LCH Prachand'});
};

/**
 * Ka-52 «Alligator» (Kamov): fuselaje de 13,53 m, dos rotores coaxiales tripala de 14,5 m, alto 4,93 m, envergadura
 * 7,34 m (Kamov / Russian Helicopters). Cabina de dos plazas lado a lado tras el radomo del radar Arbalet, bola
 * GOES-451 bajo el morro, cañón 2A42 a estribor, alas con tres pilones y lanzabengalas en las puntas, cola con placas
 * y sin rotor de cola. Tren retráctil: recogido.
 */
const ka52 = () => {
  const g = new THREE.Group();
  const fus: Sec[] = [[7.0, 0.12, 0.05, -0.25, -0.1, 2, 2], [6.6, 0.48, 0.4, -0.6, -0.1, 2.2, 2.2], [5.8, 0.68, 0.65, -0.85, -0.1, 2.6, 2.8],
    [4.4, 0.8, 0.85, -0.95, -0.05, 3, 3.2], [2.6, 0.82, 1.05, -1.0, 0.0, 3.2, 3.4], [0.6, 0.8, 1.15, -0.95, 0.05, 3.2, 3.4],
    [-1.4, 0.68, 1.05, -0.6, 0.15, 3, 2.8], [-2.8, 0.42, 0.8, -0.15, 0.3, 2.6, 2.4], [-6.0, 0.26, 0.65, 0.15, 0.4, 2.2, 2.2],
    [-6.6, 0.22, 0.68, 0.2, 0.42, 2.2, 2.2]];
  cuerpo(g, 'ka52fus', fus, {n: 30});
  // Radomo del Arbalet: punta más clara.
  cuerpo(g, 'ka52radomo', [[7.08, 0.1, 0.08, -0.22, -0.08, 2, 2], [6.75, 0.42, 0.34, -0.52, -0.1, 2.2, 2.2], [6.45, 0.52, 0.46, -0.66, -0.1, 2.2, 2.2]],
    {n: 24, m: std('#6E7466', 0.6, 0.1)});
  cristalera(g, 'ka52cab', [[5.6, 0.1, 0.75, 0.6, 0.65, 2.6, 2], [5.3, 0.66, 1.2, 0.5, 0.62, 2.8, 2], [4.0, 0.72, 1.55, 0.5, 0.7, 2.8, 2],
    [3.0, 0.7, 1.6, 0.6, 0.8, 2.6, 2], [2.6, 0.2, 1.45, 0.85, 1.0, 2.2, 2]], [5.25, 4.1, 3.05]);
  barra(g, camo(), V(0, 5.4, 1.12), V(0, 4.0, 1.58), 0.03, 5);
  cuerpo(g, 'ka52lomo', [[2.8, 0.35, 1.55, 1.0, 1.15, 2.4, 2], [2.2, 0.65, 1.75, 0.95, 1.2, 2.8, 2], [-1.0, 0.65, 1.75, 0.95, 1.2, 2.8, 2],
    [-2.6, 0.4, 1.35, 0.85, 1.05, 2.4, 2], [-3.2, 0.1, 1.08, 0.85, 0.95, 2.2, 2]], {n: 22});
  gondola(g, 'ka52mot', 1.05, 1.8, -2.2, 1.3, 0.38);
  for (const s of [-1, 1]) {
    const e = caja(g, std('#3A3C3A', 0.7, 0.3), 0.36, 0.7, 0.4, s * 1.25, -2.55, 0.95);
    e.rotation.x = 0.55;
  }
  // Rotores coaxiales: mástil alto con el carenado entre los dos cubos.
  mastil(g, 0.5, 1.7, 3.95, 0.18);
  rotor(g, {y: 0.5, z: 2.55, R: 7.25, palas: 3, c: 0.52, flecha: 0.3, giro: 0.2, disco: 0.35});
  rotor(g, {y: 0.5, z: 3.95, R: 7.25, palas: 3, c: 0.52, flecha: 0.3, giro: 0.75, disco: 0.35});
  tornoY(g, camo(), [[2.75, 0.32], [3.1, 0.3], [3.7, 0.22]], 14, 0, 0.5, 0).rotation.x = Math.PI / 2;
  poner(g, memo('ka52cubo', () => conAO(new THREE.SphereGeometry(0.3, 14, 8).scale(1, 1, 0.8), false)), camo(), 0, 0.5, 4.1);
  // Cola: estabilizador con placas y deriva central.
  plano(g, 'ka52estab', [[0.2, -5.55, 0.58, 0.9, 0.1], [1.7, -5.8, 0.58, 0.7, 0.07]]);
  plano(g, 'ka52placa', [[1.72, -5.45, 0.05, 1.0, 0.07], [1.72, -5.85, 1.45, 0.6, 0.05]]);
  plano(g, 'ka52deriva', derivaSecs(0, 0.55, 0, [[0, -5.5, 1.3, 0.18], [1.65, -6.45, 0.7, 0.1]]), false);
  // Alas con tres pilones y lanzabengalas UV-26 en las puntas.
  const ala: SecAla[] = [[0.85, 0.9, 0.42, 1.4, 0.18], [3.55, 0.7, 0.32, 1.1, 0.1]];
  plano(g, 'ka52ala', ala);
  for (const [px, carga] of [[1.55, 'cohetes'], [2.35, 'tubos'], [3.1, 'cohetes']] as [number, Carga][]) {
    const t = (px - 0.85) / 2.7;
    for (const s of [-1, 1]) pilon(g, s * px, 0.9 - 0.2 * t - 0.6, 0.42 - 0.1 * t - 0.05, carga, 0.9);
  }
  for (const s of [-1, 1]) tornoY(g, camo(), [[-0.75, 0.05], [-0.6, 0.15], [0.45, 0.15], [0.7, 0.06]], 12, s * 3.62, 0.25, 0.35);
  // Cañón 2A42 a estribor, en su carenado lateral.
  cuerpo(g, 'ka52canon', [[3.6, 0.05, -0.35, -0.6, -0.48, 2, 2, 0.88], [3.2, 0.2, -0.25, -0.72, -0.48, 2.4, 2.4, 0.92],
    [0.9, 0.2, -0.25, -0.72, -0.48, 2.4, 2.4, 0.92], [0.4, 0.05, -0.38, -0.6, -0.48, 2, 2, 0.88]], {n: 16});
  tornoY(g, std('#2E3032', 0.42, 0.6), [[3.4, 0.065], [5.5, 0.06], [5.5, 0.085], [5.65, 0.085]], 10, 0.92, 0, -0.48);
  bolaSensor(g, 0, 5.1, -1.05, 0.36);
  insignias(g, [-4.2, 0.45], 0.62);
  return normalizar(g, {vuela: true, modelo: 'Ka-52'});
};

/**
 * Mi-17 (Mi-8MTV-5 / Mi-171): fuselaje de 18,42 m, rotor de cinco palas de 21,29 m, alto 4,76 m (Russian Helicopters).
 * Morro acristalado, carenado de los motores TV3-117 con los filtros de polvo en las tomas, escapes a los costados,
 * depósitos exteriores, ojos de buey, puerta corredera, compuertas traseras en concha, soportes de armas con
 * lanzacohetes B-8, rotor de cola tripala a babor, tren triciclo fijo con rueda de morro doble.
 */
const mi17 = () => {
  const g = new THREE.Group();
  const fus: Sec[] = [[8.25, 0.12, 0.3, -0.4, -0.1, 2, 2], [7.9, 0.75, 0.95, -0.85, 0.0, 2, 2.2], [7.2, 1.1, 1.35, -1.05, 0.05, 2.2, 2.6],
    [6.0, 1.2, 1.55, -1.15, 0.1, 2.6, 3.2], [3.0, 1.25, 1.65, -1.2, 0.1, 3, 3.6], [-1.0, 1.25, 1.65, -1.2, 0.1, 3, 3.6],
    [-2.6, 1.2, 1.6, -1.0, 0.15, 3, 3.2], [-3.4, 0.9, 1.4, -0.35, 0.35, 2.6, 2.4], [-4.4, 0.45, 1.2, 0.25, 0.65, 2.2, 2.2],
    [-9.5, 0.28, 1.0, 0.5, 0.75, 2.2, 2.2], [-10.4, 0.24, 1.0, 0.55, 0.78, 2.2, 2.2]];
  cuerpo(g, 'mi17fus', fus, {n: 32});
  cristalera(g, 'mi17cab', [[8.3, 0.12, 0.62, 0.15, 0.4, 2, 2], [7.95, 0.79, 1.08, -0.25, 0.42, 2.2, 2], [7.3, 1.14, 1.45, -0.2, 0.5, 2.4, 2],
    [6.7, 1.22, 1.6, 0.3, 0.6, 2.6, 2], [6.5, 0.3, 1.55, 0.8, 1.0, 2, 2]], [7.95, 7.3, 6.75], [-0.35, Math.PI + 0.35]);
  // Carenado de motores y caja de transmisión.
  cuerpo(g, 'mi17lomo', [[6.6, 0.3, 1.75, 1.4, 1.5, 2, 2], [6.1, 0.92, 2.35, 1.4, 1.6, 2.6, 2], [1.5, 0.96, 2.45, 1.4, 1.6, 3, 2],
    [-1.5, 0.86, 2.4, 1.4, 1.6, 2.8, 2], [-3.2, 0.5, 2.1, 1.3, 1.5, 2.4, 2], [-4.0, 0.15, 1.7, 1.2, 1.4, 2.2, 2]], {n: 24});
  // Filtros de polvo (PZU) delante de las tomas y escapes curvos a los costados.
  for (const s of [-1, 1]) {
    tornoY(g, camo(), [[6.0, 0.38], [6.35, 0.37], [6.6, 0.28], [6.75, 0.001]], 18, s * 0.5, 0, 1.98);
    tornoY(g, std('#2C2B29', 0.7, 0.4), [[0.0, 0.26], [1.1, 0.24]], 12, s * 1.02, 0.6, 1.92).rotation.z = s * 0.5;
    boca(g, 0.22, s * 1.3, 0.0, 1.92, true, '#1E1A17');
  }
  mastil(g, 0.8, 2.4, 2.95, 0.2);
  rotor(g, {y: 0.8, z: 3.05, R: 10.645, palas: 5, c: 0.52, flecha: 0.08, disco: 0.42});
  // Cola: deriva en flecha con el rotor de cola a babor y estabilizador en el botalón.
  plano(g, 'mi17deriva', derivaSecs(0, 0.85, 0, [[0, -9.0, 1.4, 0.22], [2.1, -10.15, 0.9, 0.15]]), false);
  rotor(g, {x: -0.36, y: -10.05, z: 2.62, R: 1.955, palas: 3, c: 0.26, eje: 'x', disco: 0.45});
  plano(g, 'mi17estab', [[0.2, -8.0, 0.8, 0.9, 0.08], [1.5, -8.15, 0.76, 0.7, 0.06]]);
  // Ojos de buey, puerta corredera y compuertas traseras.
  for (const s of [-1, 1]) {
    for (const y of [4.6, 3.4, 2.2, 1.0, -0.2]) {
      if (s < 0 && y > 4) continue;
      poner(g, geoCilX(0.2, 0.06, 18), vidrio(), s * 1.25, y, 0.55);
    }
    caja(g, oscuro(), 0.02, 0.06, 1.7, s * 1.27, -2.6, -0.95);
  }
  caja(g, oscuro(), 0.03, 1.3, 0.04, -1.265, 5.0, 0.95);
  caja(g, oscuro(), 0.03, 0.04, 1.85, -1.265, 5.65, -0.9);
  caja(g, oscuro(), 0.03, 0.04, 1.85, -1.265, 4.35, -0.9);
  // Depósitos exteriores de combustible.
  for (const s of [-1, 1]) tornoY(g, camo(), [[1.0, 0.05], [1.2, 0.38], [1.5, 0.48], [3.4, 0.48], [3.7, 0.38], [3.9, 0.05]], 18, s * 1.55, 0, -0.62);
  // Soportes de armas con dos lanzacohetes B-8 por lado.
  for (const s of [-1, 1]) {
    poner(g, perfil([[0.5, 0.2], [0.2, -0.15], [-1.0, -0.15], [-1.3, 0.2]], 1.6, 0.04, 0), camo(), s * 2.0, 0, -0.05);
    for (const px of [1.85, 2.6]) portaCohetes(g, s * px, -0.35, -0.55, 0.26, 2.0, 20);
    barra(g, oscuro(), V(s * 1.25, -0.4, -0.95), V(s * 2.4, -0.4, -0.2), 0.04, 6);
  }
  // Tren triciclo fijo: rueda de morro doble y principales con sus patas en V.
  for (const s of [-1, 1]) ruedaAero(g, 0.3, 0.2, s * 0.22, 6.55, -1.65);
  pata(g, V(0, 6.55, -1.65), V(0, 6.3, -1.0), 0.06);
  for (const s of [-1, 1]) {
    ruedaAero(g, 0.42, 0.3, s * 2.0, -1.2, -1.55);
    pata(g, V(s * 1.85, -1.2, -1.55), V(s * 1.2, -1.05, 0.0), 0.08);
    barra(g, std('#4A4E52', 0.5, 0.5), V(s * 1.85, -1.2, -1.55), V(s * 0.9, -1.3, -1.15), 0.05, 6);
    barra(g, std('#4A4E52', 0.5, 0.5), V(s * 1.85, -1.2, -1.55), V(s * 0.9, -0.2, -1.15), 0.05, 6);
  }
  // Patín de cola.
  barra(g, std('#4A4E52', 0.5, 0.5), V(0, -9.4, 0.5), V(0, -9.7, -0.15), 0.04, 6);
  insignias(g, [-6.0, 0.95], 0.7);
  return normalizar(g, {vuela: true, modelo: 'Mi-17'});
};

/**
 * Familia del UH-60 Black Hawk (Sikorsky): fuselaje de 15,26 m (19,76 m con los rotores), rotor cuatripala de 16,36 m,
 * alto 5,13 m (ficha del Ejército de EE. UU.). Cabina con dos puertas correderas, motores T700 a los lados de la caja
 * de transmisión con los supresores IR, rotor de cola inclinado 20° a estribor, estabilizador grande en la base de la
 * deriva y tren fijo con rueda de cola. El Z-20 chino (Harbin) es de la misma configuración con rotor de cinco palas y
 * bola de sensores; sus medidas no se publican (≈ las del UH-60).
 */
const halcon = (clave: string, palas: number, bola: boolean) => () => {
  const g = new THREE.Group();
  const fus: Sec[] = [[6.95, 0.15, 0.35, -0.25, 0.05, 2, 2], [6.6, 0.6, 0.75, -0.7, 0.05, 2.2, 2.4], [5.7, 0.95, 1.05, -0.95, 0.05, 2.4, 3],
    [4.4, 1.1, 1.25, -1.05, 0.1, 2.8, 3.6], [1.0, 1.12, 1.35, -1.05, 0.1, 3, 3.8], [-1.4, 1.05, 1.3, -0.9, 0.15, 3, 3.4],
    [-2.6, 0.7, 1.15, -0.3, 0.4, 2.6, 2.4], [-4.0, 0.42, 1.0, 0.25, 0.6, 2.2, 2.2], [-7.2, 0.3, 0.95, 0.45, 0.7, 2.2, 2.2],
    [-7.9, 0.24, 0.95, 0.5, 0.72, 2.2, 2.2]];
  cuerpo(g, `${clave}fus`, fus, {n: 32});
  cristalera(g, `${clave}cab`, [[6.98, 0.16, 0.55, 0.15, 0.3, 2, 2], [6.55, 0.68, 1.05, -0.05, 0.4, 2.2, 2], [5.5, 1.01, 1.38, 0.05, 0.55, 2.4, 2],
    [4.5, 1.15, 1.45, 0.3, 0.7, 2.6, 2], [4.3, 0.4, 1.4, 0.9, 1.0, 2.2, 2]], [6.5, 5.55, 4.6], [-0.3, Math.PI + 0.3]);
  // Ventanas de las puertas correderas y juntas de las puertas.
  for (const s of [-1, 1]) {
    caja(g, vidrio(), 0.04, 0.85, 0.5, s * 1.12, 3.2, 0.55);
    caja(g, vidrio(), 0.04, 0.7, 0.5, s * 1.12, 1.6, 0.55);
    for (const y of [3.85, 0.85]) caja(g, oscuro(), 0.02, 0.04, 1.9, s * 1.135, y, -0.85);
    caja(g, oscuro(), 0.02, 3.0, 0.04, s * 1.135, 2.35, 1.05);
  }
  cuerpo(g, `${clave}lomo`, [[4.2, 0.3, 1.55, 1.2, 1.3, 2.2, 2], [3.6, 0.85, 1.95, 1.1, 1.35, 2.8, 2], [-0.8, 0.85, 1.95, 1.1, 1.35, 2.8, 2],
    [-2.6, 0.5, 1.6, 1.0, 1.25, 2.4, 2], [-3.4, 0.12, 1.3, 1.0, 1.15, 2.2, 2]], {n: 24});
  gondola(g, `${clave}mot`, 0.78, 1.7, -1.5, 1.85, 0.32);
  for (const s of [-1, 1]) {
    const e = caja(g, std('#3A3C3A', 0.7, 0.3), 0.4, 0.9, 0.42, s * 1.05, -2.05, 1.6);
    e.rotation.z = s * 0.45;
  }
  mastil(g, 0.8, 1.95, 2.45, 0.17);
  rotor(g, {y: 0.8, z: 2.55, R: 8.18, palas, c: 0.53, flecha: 0.4, disco: 0.42});
  plano(g, `${clave}deriva`, derivaSecs(0, 0.9, 0, [[0, -6.6, 1.4, 0.2], [2.1, -7.7, 0.8, 0.12]]), false);
  rotor(g, {x: 0.36, y: -7.4, z: 2.4, R: 1.67, palas: 4, c: 0.25, eje: 'x', cant: 0.35, disco: 0.45});
  plano(g, `${clave}estab`, [[0.25, -6.3, 0.68, 1.0, 0.1], [2.2, -6.4, 0.68, 0.85, 0.07]]);
  if (bola) bolaSensor(g, 0, 6.6, -0.82, 0.3);
  // Tren fijo: principales con brazo y amortiguador, rueda de cola.
  for (const s of [-1, 1]) {
    ruedaAero(g, 0.38, 0.25, s * 1.42, 2.9, -1.45);
    pata(g, V(s * 1.3, 2.9, -1.45), V(s * 1.0, 3.1, -0.3), 0.06);
    barra(g, std('#4A4E52', 0.5, 0.5), V(s * 1.3, 2.9, -1.45), V(s * 0.6, 2.4, -1.0), 0.05, 6);
  }
  ruedaAero(g, 0.2, 0.14, 0, -6.4, 0.0);
  pata(g, V(0, -6.4, 0.0), V(0, -6.1, 0.55), 0.04);
  insignias(g, [-4.8, 0.85], 0.62);
  return normalizar(g, {vuela: true, modelo: clave === 'z20' ? 'Z-20' : 'UH-60M'});
};

/**
 * CH-47F Chinook (Boeing): fuselaje de 15,87 m (30,14 m con los rotores), dos rotores tripala en tándem de 18,29 m,
 * alto 5,68 m (Boeing / Ejército de EE. UU.). Pilón delantero bajo y trasero alto con los dos T55 a sus costados,
 * depósitos laterales, rampa trasera, ventanillas cuadradas y cuatro ruedas fijas.
 */
const ch47 = () => {
  const g = new THREE.Group();
  const fus: Sec[] = [[7.7, 0.3, 0.5, -0.6, 0.0, 2, 2], [7.3, 0.95, 0.95, -1.0, 0.0, 2.2, 2.6], [6.4, 1.25, 1.25, -1.15, 0.0, 2.8, 3.4],
    [4.8, 1.35, 1.4, -1.2, 0.0, 4, 4.5], [-5.5, 1.35, 1.4, -1.2, 0.0, 4, 4.5], [-6.8, 1.33, 1.45, -0.6, 0.2, 4, 3.5], [-7.9, 1.3, 1.5, 0.1, 0.5, 4, 3]];
  cuerpo(g, 'ch47fus', fus, {n: 32});
  cristalera(g, 'ch47cab', [[7.75, 0.32, 0.6, 0.1, 0.35, 2, 2], [7.32, 1.0, 1.1, -0.45, 0.3, 2.2, 2], [6.4, 1.3, 1.38, -0.1, 0.5, 2.6, 2],
    [5.9, 1.39, 1.46, 0.3, 0.7, 3, 2], [5.7, 0.4, 1.4, 1.0, 1.1, 2, 2]], [7.3, 6.6, 5.95], [-0.3, Math.PI + 0.3]);
  // Pilones de los rotores, túnel dorsal y depósitos laterales.
  cuerpo(g, 'ch47pilA', [[-3.0, 0.3, 1.5, 1.2, 1.3, 2, 2], [-3.8, 0.95, 2.6, 1.2, 1.5, 2.6, 2], [-6.6, 1.0, 3.3, 1.2, 1.6, 2.8, 2],
    [-7.6, 0.85, 3.2, 1.2, 1.6, 2.6, 2], [-8.0, 0.3, 2.9, 1.6, 1.8, 2.2, 2]], {n: 24});
  cuerpo(g, 'ch47pilD', [[6.4, 0.3, 1.6, 1.3, 1.4, 2, 2], [5.8, 0.62, 2.0, 1.2, 1.5, 2.4, 2], [4.6, 0.62, 2.05, 1.2, 1.5, 2.4, 2],
    [4.0, 0.25, 1.6, 1.3, 1.4, 2, 2]], {n: 20});
  cajaS(g, camo(), 0.75, 8.2, 0.32, 0, -0.1, 1.32, 0, 0.3);
  cuerpo(g, 'ch47dep', [[4.6, 0.06, -0.35, -0.85, -0.6, 2, 2, 1.38], [4.2, 0.36, -0.2, -1.15, -0.62, 2.6, 2.4, 1.48],
    [-4.2, 0.36, -0.2, -1.15, -0.62, 2.6, 2.4, 1.48], [-4.8, 0.06, -0.35, -0.85, -0.6, 2, 2, 1.38]], {n: 18, espejado: true});
  gondola(g, 'ch47mot', 1.32, -4.4, -7.6, 2.05, 0.42);
  // Ventanillas cuadradas, puerta delantera y rampa.
  for (const s of [-1, 1]) {
    for (const y of [3.6, 2.2, 0.8, -0.6, -2.0, -3.4]) caja(g, vidrio(), 0.04, 0.38, 0.38, s * 1.36, y, 0.42);
    caja(g, oscuro(), 0.02, 0.04, 1.4, s * 1.37, -6.7, -1.0);
  }
  caja(g, oscuro(), 0.02, 0.9, 0.03, 1.365, 4.9, 0.85);
  // Rotores en tándem (giran en sentidos opuestos).
  mastil(g, 5.45, 2.0, 2.45, 0.22);
  mastil(g, -6.75, 3.25, 3.65, 0.22);
  rotor(g, {y: 5.45, z: 2.55, R: 9.145, palas: 3, c: 0.81, flecha: 0.12, giro: 0.4, disco: 0.38});
  rotor(g, {y: -6.75, z: 3.75, R: 9.145, palas: 3, c: 0.81, flecha: 0.12, giro: 1.2, disco: 0.38});
  // Cuatro ruedas fijas (dobles delante).
  for (const s of [-1, 1]) {
    for (const dx of [0, 0.32]) ruedaAero(g, 0.45, 0.28, s * (1.55 + dx), 3.7, -1.65);
    pata(g, V(s * 1.6, 3.7, -1.65), V(s * 1.4, 3.75, -1.0), 0.08);
    ruedaAero(g, 0.45, 0.3, s * 1.65, -3.6, -1.65);
    pata(g, V(s * 1.6, -3.6, -1.65), V(s * 1.45, -3.5, -1.0), 0.08);
  }
  insignias(g, [-5.2, 0.55], 0.85);
  return normalizar(g, {vuela: true, modelo: 'CH-47F'});
};

// ── Drones ───────────────────────────────────────────────────────────────────────
// En vuelo: tren retráctil recogido; el fijo (TB2, Mohajer-6), a la vista. Las alas con perfil y las colas en V, en H
// o convencionales salen de geoSuperficie; las hélices, de rotor() con el eje hacia delante o hacia atrás.

/** Antena de comunicaciones (cuchilla) sobre el lomo o bajo el vientre. */
const cuchilla = (g: THREE.Object3D, x: number, y: number, z: number, alto: number, abajo = false) => {
  const a = poner(g, perfil([[0.06, 0], [-0.02, alto], [-0.12, alto], [-0.1, 0]], 0.025, 0.008, 0), std('#3A3E42', 0.5, 0.3), x, y, z);
  if (abajo) a.rotation.y = Math.PI;
  return a;
};

/**
 * Bayraktar TB2 (Baykar): 6,5 m de largo, 12 m de envergadura, 2,2 m de alto (Baykar). Fuselaje fino con el morro
 * redondeado, ala alta recta, dos vigas de cola unidas por la cola en V invertida, hélice propulsora bipala entre las
 * vigas, tren triciclo fijo y bola de sensores bajo el morro.
 */
const tb2 = () => {
  const g = new THREE.Group();
  cuerpo(g, 'tb2fus', [[3.25, 0.04, 0.12, -0.02, 0.04, 2, 2], [3.05, 0.2, 0.25, -0.16, 0.04, 2, 2], [2.4, 0.31, 0.34, -0.27, 0.04, 2.2, 2.2],
    [0.9, 0.32, 0.36, -0.26, 0.05, 2.4, 2.4], [-0.3, 0.26, 0.3, -0.18, 0.06, 2.2, 2.2], [-0.95, 0.12, 0.17, -0.04, 0.06, 2, 2]], {n: 26});
  plano(g, 'tb2ala', [[0.15, 0.72, 0.36, 0.85, 0.11], [2.5, 0.68, 0.42, 0.72, 0.08], [6.0, 0.6, 0.5, 0.42, 0.05]]);
  // Vigas de cola y cola en V invertida (las dos superficies bajan hasta unirse bajo el eje).
  cuerpo(g, 'tb2viga', [[0.55, 0.04, 0.44, 0.36, 0.4, 2, 2, 1.15], [0.35, 0.075, 0.47, 0.33, 0.4, 2, 2, 1.15], [-2.95, 0.06, 0.45, 0.35, 0.4, 2, 2, 1.15],
    [-3.15, 0.03, 0.42, 0.38, 0.4, 2, 2, 1.15]], {n: 12, espejado: true});
  plano(g, 'tb2cola', [[1.15, -2.45, 0.4, 0.62, 0.05], [0.04, -2.6, -0.32, 0.45, 0.04]]);
  helice(g, 0, -0.98, 0.06, 0.82, 2, 0.12);
  // Tren fijo: rueda de morro y principales con patas de ballesta.
  ruedaAero(g, 0.11, 0.07, 0, 2.35, -0.78);
  pata(g, V(0, 2.35, -0.78), V(0, 2.3, -0.2), 0.025);
  for (const s of [-1, 1]) {
    ruedaAero(g, 0.14, 0.08, s * 0.62, 0.15, -0.78);
    barra(g, std('#5A5E62', 0.45, 0.5), V(s * 0.6, 0.15, -0.76), V(s * 0.22, 0.25, -0.18), 0.03, 6);
  }
  bolaSensor(g, 0, 2.55, -0.36, 0.17);
  cuchilla(g, 0, 1.2, 0.36, 0.2);
  insignias(g, [1.6, 0.05], 0.3, [4.4, 0.3], 0.42);
  return normalizar(g, {vuela: true, modelo: 'Bayraktar TB2'});
};

/**
 * Bayraktar Akıncı (Baykar): 12,2 m de largo, 20 m de envergadura, 4,1 m de alto (Baykar). Dos turbohélices en
 * góndolas sobre el ala con hélices tractoras, ala de diedro creciente con aletas en las puntas, cola en V, bola de
 * sensores bajo el morro y joroba de la antena de satélite. (Disposición de la cola y de las hélices según fotografías.)
 */
const akinci = () => {
  const g = new THREE.Group();
  cuerpo(g, 'akfus', [[6.1, 0.06, 0.2, -0.05, 0.08, 2, 2], [5.7, 0.36, 0.42, -0.32, 0.06, 2.2, 2.2], [4.6, 0.55, 0.62, -0.5, 0.06, 2.4, 2.6],
    [2.0, 0.6, 0.66, -0.52, 0.06, 2.6, 2.8], [-1.0, 0.56, 0.6, -0.45, 0.08, 2.6, 2.6], [-3.6, 0.36, 0.5, -0.22, 0.12, 2.2, 2.2],
    [-5.8, 0.14, 0.36, 0.02, 0.18, 2, 2], [-6.1, 0.06, 0.3, 0.08, 0.19, 2, 2]], {n: 28});
  cuerpo(g, 'aksat', [[5.3, 0.05, 0.6, 0.5, 0.55, 2, 2], [4.8, 0.42, 0.88, 0.4, 0.55, 2, 2], [3.4, 0.45, 0.86, 0.4, 0.55, 2, 2],
    [2.4, 0.08, 0.66, 0.5, 0.58, 2, 2]], {n: 20});
  plano(g, 'akala', [[0.4, 1.25, 0.38, 1.7, 0.24], [3.6, 1.0, 0.42, 1.3, 0.16], [8.0, 0.7, 0.85, 0.85, 0.09], [9.8, 0.55, 1.12, 0.65, 0.06]]);
  plano(g, 'akpunta', [[9.8, 0.55, 1.12, 0.65, 0.05], [10.0, 0.35, 1.85, 0.4, 0.03]]);
  gondola(g, 'akmot', 2.7, 2.1, -1.2, 0.28, 0.34, 1, 1.15);
  for (const s of [-1, 1]) helice(g, s * 2.7, 2.15, 0.28, 1.05, 3, 0.2, false);
  plano(g, 'akcola', [[0.15, -4.4, 0.42, 1.3, 0.1], [2.4, -5.15, 1.85, 0.6, 0.05]]);
  bolaSensor(g, 0, 4.4, -0.62, 0.3);
  cuchilla(g, 0, 0.6, 0.62, 0.3);
  cuchilla(g, 0, -1.5, -0.45, 0.25, true);
  // Misiles bajo el ala (MAM-L / Kuzgun, dos por lado).
  for (const s of [-1, 1]) for (const px of [4.4, 5.6]) {
    caja(g, std('#5A5E62', 0.5, 0.3), 0.08, 0.6, 0.18, s * px, 0.55, 0.32);
    misilLigero(g, s * px, 0.55, 0.12, 1.0, 0.08, '#8D928A');
  }
  insignias(g, [-3.6, 0.3], 0.45, [6.5, 0.6], 0.65);
  return normalizar(g, {vuela: true, modelo: 'Akıncı'});
};

/** Dron MALE de fuselaje único con hélice propulsora (Wing Loong II, CH-4, Hermes 900): las piezas comunes. */
type Male = {clave: string; fus: Sec[]; ala: SecAla[]; aletas?: SecAla[]; cola: SecAla[]; ventral?: SecAla[]; helice: [number, number, number, number];
  bola: [number, number, number]; misiles?: number[]; insignia: [number, number, number, number, number, number]};
const male = (o: Male) => {
  const g = new THREE.Group();
  cuerpo(g, `${o.clave}fus`, o.fus, {n: 28});
  plano(g, `${o.clave}ala`, o.ala);
  if (o.aletas) plano(g, `${o.clave}aleta`, o.aletas);
  plano(g, `${o.clave}cola`, o.cola);
  if (o.ventral) plano(g, `${o.clave}ventral`, o.ventral, false);
  const [hy, hz, hR, hp] = o.helice;
  helice(g, 0, hy, hz, hR, hp, hR * 0.17);
  bolaSensor(g, 0, o.bola[0], o.bola[1], o.bola[2]);
  const r = o.ala[0];
  for (const px of o.misiles ?? []) for (const s of [-1, 1]) {
    caja(g, std('#5A5E62', 0.5, 0.3), 0.08, 0.5, 0.16, s * px, r[1] - r[3] * 0.4, r[2] - 0.16);
    misilLigero(g, s * px, r[1] - r[3] * 0.4, r[2] - 0.34, 1.2, 0.085, '#8D928A');
  }
  cuchilla(g, 0, o.fus[2][0] - 1.2, o.fus[3][2], 0.22);
  const [cy, cz, ct, ax, ay, at] = o.insignia;
  insignias(g, [cy, cz], ct, [ax, ay], at);
  return g;
};

/**
 * Wing Loong II / GJ-2 (AVIC Chengdu): 11 m de largo, 20,5 m de envergadura, 4,1 m de alto (AVIC). Morro abultado de
 * la antena de satélite, ala baja con aletas en las puntas, cola en V con aleta ventral, hélice propulsora tripala,
 * seis soportes (dos por lado a la vista) y bola de sensores.
 */
const wingLoong2 = () => normalizar(male({
  clave: 'wl2',
  fus: [[5.5, 0.06, 0.18, -0.08, 0.05, 2, 2], [5.1, 0.42, 0.55, -0.32, 0.08, 2.2, 2.2], [4.0, 0.52, 0.66, -0.38, 0.1, 2.4, 2.4],
    [2.4, 0.46, 0.5, -0.38, 0.06, 2.4, 2.6], [0.0, 0.45, 0.42, -0.36, 0.04, 2.4, 2.6], [-2.6, 0.34, 0.36, -0.22, 0.06, 2.2, 2.2],
    [-4.8, 0.16, 0.24, -0.04, 0.1, 2, 2], [-5.15, 0.08, 0.2, 0.02, 0.1, 2, 2]],
  ala: [[0.4, 0.7, -0.05, 1.2, 0.17], [3.5, 0.5, 0.05, 0.95, 0.12], [9.9, 0.15, 0.32, 0.55, 0.06]],
  aletas: [[9.9, 0.15, 0.32, 0.55, 0.05], [10.15, 0.0, 1.0, 0.32, 0.03]],
  cola: [[0.15, -3.5, 0.28, 1.0, 0.08], [2.1, -4.25, 1.55, 0.5, 0.04]],
  ventral: derivaSecs(0, -0.2, Math.PI, [[0, -3.55, 0.95, 0.07], [0.95, -4.15, 0.55, 0.04]]),
  helice: [-5.2, 0.1, 1.2, 3],
  bola: [3.9, -0.5, 0.28],
  misiles: [3.0, 4.6],
  insignia: [-2.4, 0.15, 0.4, 6.5, 0.32, 0.6],
}), {vuela: true, modelo: 'Wing Loong II'});

/**
 * CH-4 «Caihong-4» (CASC): 8,5 m de largo, 18 m de envergadura (CASC); alto ≈ 3,4 m (estimado). Fuselaje fino, ala alta
 * recta sin aletas, cola en V con aleta ventral, hélice propulsora y cuatro soportes de armas.
 */
const ch4 = () => normalizar(male({
  clave: 'ch4',
  fus: [[4.25, 0.06, 0.12, -0.08, 0.02, 2, 2], [3.95, 0.3, 0.36, -0.26, 0.04, 2.2, 2.2], [3.0, 0.4, 0.46, -0.34, 0.05, 2.4, 2.4],
    [1.0, 0.4, 0.46, -0.32, 0.05, 2.4, 2.6], [-1.4, 0.32, 0.38, -0.22, 0.06, 2.2, 2.2], [-3.6, 0.14, 0.24, -0.02, 0.1, 2, 2],
    [-3.95, 0.07, 0.2, 0.03, 0.1, 2, 2]],
  ala: [[0.38, 0.75, 0.42, 0.95, 0.14], [3.2, 0.6, 0.48, 0.8, 0.1], [9.0, 0.35, 0.62, 0.45, 0.05]],
  cola: [[0.12, -2.75, 0.3, 0.85, 0.07], [1.75, -3.4, 1.35, 0.45, 0.04]],
  ventral: derivaSecs(0, -0.18, Math.PI, [[0, -2.8, 0.8, 0.06], [0.75, -3.3, 0.5, 0.04]]),
  helice: [-4.0, 0.08, 0.95, 3],
  bola: [3.2, -0.42, 0.24],
  misiles: [2.4, 3.6],
  insignia: [-1.8, 0.12, 0.34, 5.6, 0.62, 0.5],
}), {vuela: true, modelo: 'CH-4'});

/**
 * Hermes 900 «Kochav» (Elbit): 8,3 m de largo, 15 m de envergadura (Elbit); alto ≈ 2,6 m (estimado). Fuselaje con la
 * joroba de la antena de satélite, ala alta recta, cola en V y hélice propulsora en la punta de la cola.
 */
const hermes900 = () => normalizar(male({
  clave: 'h900',
  fus: [[4.15, 0.05, 0.1, -0.08, 0.02, 2, 2], [3.8, 0.3, 0.4, -0.25, 0.05, 2.2, 2.2], [2.9, 0.38, 0.58, -0.3, 0.08, 2.4, 2.4],
    [1.6, 0.38, 0.6, -0.3, 0.08, 2.4, 2.6], [0.0, 0.34, 0.46, -0.26, 0.06, 2.4, 2.4], [-2.2, 0.2, 0.3, -0.1, 0.08, 2.2, 2.2],
    [-3.85, 0.1, 0.2, 0.0, 0.1, 2, 2], [-4.0, 0.06, 0.18, 0.04, 0.1, 2, 2]],
  ala: [[0.32, 0.9, 0.5, 0.9, 0.13], [3.0, 0.82, 0.54, 0.75, 0.09], [7.5, 0.62, 0.62, 0.45, 0.05]],
  cola: [[0.1, -2.9, 0.28, 0.85, 0.06], [1.65, -3.45, 1.15, 0.45, 0.04]],
  helice: [-4.08, 0.1, 0.8, 2],
  bola: [3.1, -0.38, 0.22],
  insignia: [-1.4, 0.15, 0.3, 4.6, 0.85, 0.48],
}), {vuela: true, modelo: 'Hermes 900'});

/**
 * MQ-9A Reaper (General Atomics): 11 m de largo, 20 m de envergadura, 3,81 m de alto (hoja de la USAF, MQ-9 Reaper
 * fact sheet). Morro abultado de la antena de satélite, ala media recta y fina, cola en Y (V hacia arriba y aleta ventral),
 * turbohélice propulsor tripala, bola de sensores MTS-B bajo el morro y cuatro soportes con Hellfire / GBU-12.
 */
const mq9 = () => normalizar(male({
  clave: 'mq9',
  fus: [[5.5, 0.06, 0.2, -0.1, 0.06, 2, 2], [5.15, 0.4, 0.52, -0.34, 0.08, 2.2, 2.2], [4.1, 0.5, 0.62, -0.42, 0.08, 2.4, 2.4],
    [2.6, 0.44, 0.48, -0.42, 0.04, 2.4, 2.6], [0.2, 0.43, 0.42, -0.4, 0.02, 2.4, 2.6], [-2.4, 0.33, 0.36, -0.26, 0.05, 2.2, 2.2],
    [-4.9, 0.16, 0.24, -0.06, 0.1, 2, 2], [-5.3, 0.08, 0.2, 0.0, 0.1, 2, 2]],
  ala: [[0.4, 0.75, -0.02, 1.15, 0.15], [3.2, 0.62, 0.06, 0.95, 0.11], [10.0, 0.3, 0.3, 0.5, 0.05]],
  cola: [[0.12, -3.55, 0.25, 1.05, 0.08], [2.0, -4.35, 1.75, 0.55, 0.04]],
  ventral: derivaSecs(0, -0.24, Math.PI, [[0, -3.7, 1.05, 0.07], [1.05, -4.3, 0.6, 0.04]]),
  helice: [-5.35, 0.1, 1.15, 3],
  bola: [4.2, -0.52, 0.3],
  misiles: [2.9, 4.4],
  insignia: [-2.2, 0.12, 0.42, 6.6, 0.25, 0.62],
}), {vuela: true, modelo: 'MQ-9 Reaper'});

/**
 * Wing Loong I / GJ-1 (AVIC Chengdu): 9,05 m de largo, 14 m de envergadura, 2,77 m de alto (AVIC, Zhuhai 2012). Hermano
 * menor del Wing Loong II con la planta del Predator: morro abultado, ala media recta, cola en V invertida con aleta
 * ventral bajo la hélice propulsora bipala, bola de sensores bajo el morro y un soporte por ala.
 */
const wingLoong1 = () => normalizar(male({
  clave: 'wl1',
  fus: [[4.5, 0.05, 0.15, -0.07, 0.04, 2, 2], [4.2, 0.34, 0.44, -0.28, 0.06, 2.2, 2.2], [3.3, 0.42, 0.52, -0.34, 0.08, 2.4, 2.4],
    [2.0, 0.37, 0.4, -0.32, 0.04, 2.4, 2.6], [0.0, 0.35, 0.34, -0.3, 0.03, 2.4, 2.6], [-2.2, 0.26, 0.28, -0.18, 0.05, 2.2, 2.2],
    [-4.0, 0.12, 0.18, -0.02, 0.08, 2, 2], [-4.3, 0.06, 0.15, 0.02, 0.08, 2, 2]],
  ala: [[0.32, 0.6, 0.0, 0.9, 0.12], [2.6, 0.5, 0.06, 0.75, 0.09], [7.0, 0.25, 0.22, 0.4, 0.045]],
  cola: [[0.1, -3.0, 0.0, 0.85, 0.07], [1.55, -3.6, -1.05, 0.45, 0.04]],
  ventral: derivaSecs(0, -0.18, Math.PI, [[0, -3.55, 0.6, 0.05], [0.55, -3.85, 0.4, 0.035]]),
  helice: [-4.35, 0.08, 0.85, 2],
  bola: [3.3, -0.42, 0.24],
  misiles: [3.4],
  insignia: [-1.8, 0.1, 0.34, 4.8, 0.2, 0.48],
}), {vuela: true, modelo: 'Wing Loong I'});

/**
 * CH-5 «Caihong-5» (CASC): 11 m de largo, 21 m de envergadura (CASC, Zhuhai 2016); alto ≈ 3,7 m (estimado). Fuselaje
 * de sección cuadrada con el morro de la antena de satélite, ala alta recta, cola en V con aleta ventral, hélice
 * propulsora tripala y seis soportes a la vista (tres por ala) de los dieciséis que anuncia CASC.
 */
const ch5 = () => normalizar(male({
  clave: 'ch5',
  fus: [[5.5, 0.06, 0.16, -0.1, 0.03, 2, 2], [5.15, 0.4, 0.5, -0.36, 0.06, 2.4, 2.4], [4.1, 0.5, 0.62, -0.44, 0.08, 2.8, 2.8],
    [2.4, 0.5, 0.62, -0.42, 0.08, 3, 3], [0.0, 0.48, 0.58, -0.38, 0.08, 3, 3], [-2.4, 0.36, 0.44, -0.24, 0.1, 2.6, 2.6],
    [-4.9, 0.16, 0.26, -0.04, 0.12, 2, 2], [-5.3, 0.08, 0.22, 0.02, 0.12, 2, 2]],
  ala: [[0.45, 0.9, 0.52, 1.25, 0.16], [3.6, 0.75, 0.56, 1.05, 0.12], [10.5, 0.4, 0.7, 0.55, 0.05]],
  cola: [[0.14, -3.7, 0.38, 1.1, 0.08], [2.15, -4.5, 1.8, 0.55, 0.04]],
  ventral: derivaSecs(0, -0.22, Math.PI, [[0, -3.85, 1.0, 0.07], [0.95, -4.4, 0.6, 0.04]]),
  helice: [-5.35, 0.12, 1.2, 3],
  bola: [4.0, -0.55, 0.3],
  misiles: [2.6, 4.0, 5.4],
  insignia: [-2.2, 0.2, 0.42, 7.0, 0.62, 0.62],
}), {vuela: true, modelo: 'CH-5'});

/**
 * RQ-4B Global Hawk (Northrop Grumman): 14,5 m de largo, 39,9 m de envergadura, 4,7 m de alto (hoja de la USAF, RQ-4
 * Global Hawk fact sheet). Morro abultado de la antena de satélite, ala media de enorme alargamiento, turbofán AE 3007
 * en la góndola dorsal con la toma sobre el lomo, cola en V abierta y el carenado ventral de los sensores.
 */
const rq4 = () => {
  const g = new THREE.Group();
  cuerpo(g, 'rq4fus', [[7.25, 0.06, 0.2, -0.1, 0.06, 2, 2], [6.8, 0.5, 0.68, -0.42, 0.12, 2.2, 2.2], [5.4, 0.66, 0.86, -0.52, 0.16, 2.4, 2.4],
    [3.6, 0.6, 0.6, -0.52, 0.06, 2.4, 2.6], [0.0, 0.56, 0.52, -0.48, 0.04, 2.4, 2.6], [-3.2, 0.42, 0.42, -0.32, 0.06, 2.2, 2.2],
    [-6.0, 0.2, 0.26, -0.08, 0.1, 2, 2], [-6.6, 0.08, 0.18, 0.0, 0.1, 2, 2]], {n: 28});
  // Carenado ventral de los sensores (EISS / radar) bajo la parte delantera.
  cuerpo(g, 'rq4sen', [[4.6, 0.05, -0.4, -0.5, -0.45, 2, 2], [4.2, 0.3, -0.4, -0.7, -0.5, 2.2, 2], [2.4, 0.32, -0.4, -0.72, -0.5, 2.2, 2],
    [1.6, 0.06, -0.4, -0.52, -0.46, 2, 2]], {n: 18});
  plano(g, 'rq4ala', [[0.5, 0.95, 0.0, 1.55, 0.2], [4.0, 0.75, 0.12, 1.25, 0.14], [12.0, 0.25, 0.42, 0.8, 0.08], [19.95, -0.2, 0.68, 0.42, 0.04]]);
  // Góndola dorsal del turbofán: toma redonda delante y tobera entre las dos superficies de la cola.
  cuerpo(g, 'rq4mot', [[-1.6, 0.36, 1.05, 0.45, 0.75, 2, 2], [-2.2, 0.5, 1.3, 0.4, 0.86, 2.2, 2.2], [-4.6, 0.5, 1.32, 0.36, 0.86, 2.2, 2.2],
    [-6.4, 0.34, 1.12, 0.3, 0.72, 2, 2], [-7.2, 0.26, 1.0, 0.44, 0.72, 2, 2]], {n: 22});
  boca(g, 0.27, 0, -1.59, 0.75);
  boca(g, 0.22, 0, -7.21, 0.72, true, '#24201C');
  plano(g, 'rq4cola', [[0.2, -5.2, 0.55, 1.4, 0.1], [3.4, -6.4, 2.95, 0.65, 0.05]]);
  cuchilla(g, 0, 4.4, 0.85, 0.22);
  cuchilla(g, 0, -0.6, -0.48, 0.2, true);
  insignias(g, [-3.0, 0.1], 0.5, [10.0, 0.4], 0.8);
  return normalizar(g, {vuela: true, modelo: 'RQ-4B Global Hawk'});
};

/**
 * IAI Heron (Machatz-1): 8,5 m de largo, 16,6 m de envergadura (IAI); alto ≈ 2,3 m (estimado). El padre del Heron TP en
 * pequeño: góndola con la bola de sensores bajo el morro, ala alta recta, motor de pistón Rotax con hélice propulsora
 * bipala entre las dos vigas de cola, derivas en sus puntas unidas por el estabilizador alto.
 */
const heron1 = () => {
  const g = new THREE.Group();
  cuerpo(g, 'h1fus', [[2.9, 0.05, 0.14, -0.08, 0.04, 2, 2], [2.6, 0.3, 0.4, -0.3, 0.06, 2.2, 2.2], [1.9, 0.38, 0.52, -0.36, 0.08, 2.4, 2.4],
    [0.5, 0.38, 0.52, -0.34, 0.09, 2.6, 2.6], [-0.8, 0.3, 0.44, -0.2, 0.12, 2.4, 2.4], [-1.55, 0.16, 0.34, 0.0, 0.16, 2.2, 2.2],
    [-1.75, 0.08, 0.28, 0.08, 0.17, 2, 2]], {n: 26});
  plano(g, 'h1ala', [[0.3, 0.85, 0.56, 1.0, 0.14], [2.6, 0.78, 0.58, 0.9, 0.1], [8.3, 0.55, 0.7, 0.5, 0.05]]);
  cuerpo(g, 'h1viga', [[0.8, 0.04, 0.62, 0.5, 0.56, 2, 2, 1.25], [0.6, 0.075, 0.63, 0.48, 0.56, 2, 2, 1.25], [-5.3, 0.06, 0.61, 0.51, 0.56, 2, 2, 1.25],
    [-5.55, 0.03, 0.59, 0.53, 0.56, 2, 2, 1.25]], {n: 12, espejado: true});
  plano(g, 'h1deriva', derivaSecs(1.25, 0.58, 0, [[0, -4.6, 0.85, 0.08], [1.0, -5.05, 0.55, 0.05]]));
  plano(g, 'h1estab', [[0.0, -4.98, 1.56, 0.6, 0.06], [1.27, -5.0, 1.56, 0.57, 0.06]], true);
  helice(g, 0, -1.8, 0.17, 0.85, 2, 0.13);
  bolaSensor(g, 0, 2.2, -0.42, 0.22);
  cuchilla(g, 0, 0.0, 0.52, 0.2);
  insignias(g, [1.0, 0.2], 0.3, [5.2, 0.6], 0.46);
  return normalizar(g, {vuela: true, modelo: 'Heron'});
};

/**
 * Mohajer-6 (Qods): 5,7 m de largo, 10 m de envergadura (medios iraníes; alto ≈ 1,4 m estimado). Ala alta, dos vigas de
 * cola con el estabilizador entre las derivas (cola en H), hélice propulsora, tren triciclo fijo y bola de sensores;
 * dos bombas guiadas Qaem bajo el ala.
 */
const mohajer6 = () => {
  const g = new THREE.Group();
  cuerpo(g, 'm6fus', [[2.4, 0.05, 0.12, -0.08, 0.02, 2, 2], [2.15, 0.22, 0.28, -0.22, 0.03, 2.2, 2.2], [1.4, 0.3, 0.36, -0.3, 0.03, 2.6, 2.6],
    [-0.2, 0.3, 0.36, -0.28, 0.04, 2.6, 2.6], [-0.85, 0.2, 0.26, -0.14, 0.05, 2.2, 2.2], [-1.15, 0.1, 0.16, -0.02, 0.06, 2, 2]], {n: 24});
  plano(g, 'm6ala', [[0.2, 0.75, 0.38, 0.85, 0.12], [5.0, 0.65, 0.44, 0.6, 0.07]]);
  cuerpo(g, 'm6viga', [[0.6, 0.04, 0.4, 0.3, 0.35, 2, 2, 1.05], [0.4, 0.07, 0.42, 0.28, 0.35, 2, 2, 1.05], [-3.0, 0.055, 0.4, 0.3, 0.35, 2, 2, 1.05],
    [-3.2, 0.03, 0.38, 0.32, 0.35, 2, 2, 1.05]], {n: 12, espejado: true});
  plano(g, 'm6deriva', derivaSecs(1.05, 0.4, 0, [[0, -2.55, 0.65, 0.06], [0.7, -2.85, 0.4, 0.04]]));
  plano(g, 'm6estab', [[0.0, -2.62, 0.62, 0.55, 0.05], [1.07, -2.62, 0.62, 0.55, 0.05]], false);
  helice(g, 0, -1.18, 0.05, 0.6, 2, 0.11);
  ruedaAero(g, 0.1, 0.06, 0, 1.6, -0.62);
  pata(g, V(0, 1.6, -0.62), V(0, 1.55, -0.2), 0.022);
  for (const s of [-1, 1]) {
    ruedaAero(g, 0.12, 0.07, s * 0.55, -0.15, -0.62);
    barra(g, std('#5A5E62', 0.45, 0.5), V(s * 0.53, -0.15, -0.6), V(s * 0.2, -0.05, -0.22), 0.025, 6);
    caja(g, std('#5A5E62', 0.5, 0.3), 0.06, 0.4, 0.12, s * 2.4, 0.4, 0.3);
    misilLigero(g, s * 2.4, 0.4, 0.14, 1.3, 0.1, '#7F8478');
  }
  bolaSensor(g, 0, 1.9, -0.3, 0.15);
  insignias(g, [0.8, 0.0], 0.24, [3.6, 0.4], 0.38);
  return normalizar(g, {vuela: true, modelo: 'Mohajer-6'});
};

/**
 * Heron TP / Eitan (IAI): 14 m de largo, 26 m de envergadura (IAI); alto ≈ 3,7 m (estimado). Góndola con el morro de la
 * antena de satélite, ala alta, turbohélice propulsor entre las dos vigas de cola, derivas en sus puntas unidas por el
 * estabilizador alto.
 */
const heronTp = () => {
  const g = new THREE.Group();
  cuerpo(g, 'htfus', [[4.6, 0.06, 0.25, -0.1, 0.08, 2, 2], [4.2, 0.48, 0.66, -0.42, 0.1, 2.2, 2.2], [3.0, 0.62, 0.86, -0.55, 0.12, 2.4, 2.4],
    [1.0, 0.6, 0.86, -0.52, 0.14, 2.6, 2.6], [-1.2, 0.48, 0.74, -0.32, 0.18, 2.4, 2.4], [-2.4, 0.26, 0.55, -0.02, 0.24, 2.2, 2.2],
    [-2.75, 0.12, 0.42, 0.12, 0.26, 2, 2]], {n: 28});
  plano(g, 'htala', [[0.4, 1.4, 0.92, 1.6, 0.22], [4.0, 1.25, 0.96, 1.35, 0.15], [13.0, 0.85, 1.12, 0.7, 0.06]]);
  cuerpo(g, 'htviga', [[1.2, 0.06, 1.0, 0.82, 0.9, 2, 2, 2.1], [0.9, 0.12, 1.02, 0.78, 0.9, 2, 2, 2.1], [-8.2, 0.09, 0.98, 0.82, 0.9, 2, 2, 2.1],
    [-8.6, 0.04, 0.95, 0.85, 0.9, 2, 2, 2.1]], {n: 12, espejado: true});
  plano(g, 'htderiva', derivaSecs(2.1, 0.92, 0, [[0, -7.2, 1.3, 0.12], [1.5, -7.9, 0.85, 0.08]]));
  plano(g, 'htestab', [[0.0, -7.75, 2.38, 0.9, 0.08], [2.12, -7.8, 2.38, 0.85, 0.08]], true);
  helice(g, 0, -2.8, 0.26, 1.25, 3, 0.2);
  bolaSensor(g, 0, 3.4, -0.6, 0.3);
  cuchilla(g, 0, 0.2, 0.86, 0.3);
  insignias(g, [1.6, 0.3], 0.45, [8.0, 0.95], 0.7);
  return normalizar(g, {vuela: true, modelo: 'Heron TP'});
};

/**
 * Orlan-10 (STC, San Petersburgo): 1,8 m de largo, 3,1 m de envergadura (STC; alto ≈ 0,6 m estimado). Fuselaje de
 * cajón con la cámara en una cúpula bajo el vientre, ala alta, motor de pistón con hélice tractora y cola convencional.
 */
const orlan10 = () => {
  const g = new THREE.Group();
  cuerpo(g, 'orfus', [[0.82, 0.05, 0.06, -0.04, 0.01, 2, 2], [0.7, 0.1, 0.11, -0.1, 0.01, 3, 3], [0.2, 0.11, 0.13, -0.12, 0.01, 4, 4],
    [-0.35, 0.09, 0.11, -0.08, 0.02, 3, 3], [-0.92, 0.03, 0.06, 0.0, 0.03, 2, 2]], {n: 20, pliegue: 1.3});
  plano(g, 'orala', [[0.08, 0.3, 0.15, 0.3, 0.04], [1.55, 0.27, 0.18, 0.24, 0.03]]);
  plano(g, 'orestab', [[0.02, -0.72, 0.04, 0.2, 0.02], [0.42, -0.75, 0.04, 0.16, 0.015]]);
  plano(g, 'orderiva', derivaSecs(0, 0.05, 0, [[0, -0.7, 0.24, 0.02], [0.24, -0.82, 0.14, 0.015]]), false);
  helice(g, 0, 0.84, 0.02, 0.3, 2, 0.045, false);
  poner(g, memo('orcam', () => conAO(new THREE.SphereGeometry(0.08, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), false)), vidrio(), 0, 0.25, -0.12);
  insignias(g, [-0.3, 0.05], 0.08, [0.9, 0.2], 0.14);
  return normalizar(g, {vuela: true, modelo: 'Orlan-10'});
};

/**
 * ZALA Lancet-3 (munición merodeadora): 1,65 m de largo (ZALA; envergadura de las alas en X ≈ 1 m y Ø ≈ 0,2 m estimados).
 * Cuerpo cilíndrico con la cabeza óptica acristalada, dos juegos de alas en X (delante y detrás) y hélice propulsora.
 */
const lancet = () => {
  const g = new THREE.Group();
  const r = 0.1;
  cuerpo(g, 'lafus', [[0.86, 0.02, r * 0.2, -r * 0.2, 0, 2, 2], [0.78, r * 0.8, r * 0.8, -r * 0.8, 0, 2, 2], [0.6, r, r, -r, 0, 2.4, 2.4],
    [-0.6, r, r, -r, 0, 2.4, 2.4], [-0.75, r * 0.7, r * 0.7, -r * 0.7, 0, 2, 2], [-0.8, r * 0.4, r * 0.4, -r * 0.4, 0, 2, 2]], {n: 20});
  poner(g, memo('lacab', () => conAO(new THREE.SphereGeometry(r * 0.82, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2), false)),
    vidrio(), 0, 0.8, 0);
  for (const [y, sp, cu] of [[0.4, 0.48, 0.18], [-0.48, 0.5, 0.2]] as [number, number, number][]) {
    for (let k = 0; k < 4; k++) {
      const grupo = new THREE.Group();
      grupo.rotation.y = Math.PI / 4 + (k * Math.PI) / 2;
      g.add(grupo);
      plano(grupo, `laala${y}`, [[r * 0.8, y, 0, cu, 0.018], [sp, y - 0.03, 0, cu * 0.75, 0.012]], false);
    }
  }
  helice(g, 0, -0.82, 0, 0.2, 2, 0.035);
  return normalizar(g, {vuela: true, modelo: 'Lancet-3'});
};

/**
 * Switchblade 600 (AeroVironment): 1,3 m de largo y 15 kg (AeroVironment); Ø ≈ 0,15 m y envergadura desplegada
 * ≈ 1 m (estimados). Cuerpo de tubo con la cabeza de guerra y la cámara en el morro, alas delanteras arriba y traseras
 * abajo (desplegadas en tijera al salir del tubo), aletas de cola y hélice propulsora.
 */
const switchblade = () => {
  const g = new THREE.Group();
  const r = 0.075;
  cuerpo(g, 'swfus', [[0.66, 0.02, r * 0.3, -r * 0.3, 0, 2, 2], [0.6, r * 0.85, r * 0.85, -r * 0.85, 0, 2, 2], [0.45, r, r, -r, 0, 2.2, 2.2],
    [-0.55, r, r, -r, 0, 2.2, 2.2], [-0.62, r * 0.6, r * 0.6, -r * 0.6, 0, 2, 2]], {n: 20});
  poner(g, memo('swcam', () => conAO(new THREE.SphereGeometry(r * 0.45, 12, 8), false)), vidrio(), 0, 0.62, -r * 0.35);
  plano(g, 'swala1', [[0.0, 0.25, r * 0.95, 0.11, 0.012], [0.52, 0.15, r * 1.05, 0.08, 0.01]]);
  plano(g, 'swala2', [[0.0, -0.3, -r * 0.95, 0.11, 0.012], [0.5, -0.38, -r * 1.05, 0.08, 0.01]]);
  for (const s of [-1, 1]) plano(g, `swaleta${s}`, derivaSecs(0, s * r * 0.6, s > 0 ? 0 : Math.PI, [[0, -0.42, 0.1, 0.008], [0.1, -0.48, 0.06, 0.006]]), false);
  helice(g, 0, -0.64, 0, 0.14, 2, 0.03);
  return normalizar(g, {vuela: true, modelo: 'Switchblade 600'});
};

/**
 * Sea Baby (SBU, Ucrania): dron naval de superficie de ≈ 6 m de eslora y ≈ 2 m de manga (cifras públicas aproximadas;
 * las cotas del casco son estimadas por fotografía). Casco de lancha en V muy bajo, cubierta cerrada con el carenado
 * del motor y la toma de aire, mástil corto con la cámara, antenas y el chorro de agua a popa. Flota en z = 0.
 */
const seaBaby = () => {
  const g = new THREE.Group();
  const casco: Sec[] = [[3.0, 0.05, 0.42, 0.25, 0.4, 2, 1.2], [2.6, 0.55, 0.45, -0.1, 0.35, 2.4, 1.3], [1.6, 0.9, 0.42, -0.32, 0.25, 3, 1.4],
    [0.0, 1.0, 0.4, -0.4, 0.2, 3.4, 1.5], [-2.2, 0.98, 0.38, -0.4, 0.18, 3.6, 1.6], [-2.95, 0.94, 0.36, -0.36, 0.18, 3.8, 1.8]];
  cuerpo(g, 'sbcasco', casco, {n: 28, m: std('#2E3236', 0.62, 0.15), pliegue: 0.7});
  // Cubierta cerrada con la caja de electrónica, carenado del motor y la toma de aire con su capuchón.
  cajaS(g, std('#3A3F44', 0.6, 0.15), 1.2, 1.7, 0.32, 0, -1.0, 0.36, 0, 0.3);
  cajaS(g, std('#3A3F44', 0.6, 0.15), 0.9, 1.0, 0.22, 0, 0.6, 0.38, 0, 0.3);
  cilindro(g, std('#2A2D30', 0.6, 0.2), 0.12, 0.12, 0.35, 0.25, -1.7, 0.68, 12);
  cilindro(g, std('#2A2D30', 0.6, 0.2), 0.03, 0.03, 0.55, -0.3, -1.3, 0.68, 6);
  cilindro(g, std('#2A2D30', 0.6, 0.2), 0.02, 0.015, 0.9, 0.35, -1.4, 0.68, 6);
  cilindro(g, std('#2A2D30', 0.6, 0.2), 0.05, 0.04, 0.3, 0, 0.9, 0.6, 10);
  bolaSensor(g, 0, 0.9, 1.0, 0.1);
  // Antena de satélite (cúpula blanca) y chorro de agua a popa.
  poner(g, memo('sbsat', () => conAO(new THREE.SphereGeometry(0.16, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), false)),
    std('#CFCFC8', 0.5, 0.05), -0.25, -0.4, 0.68);
  poner(g, geoCilY(0.15, 0.3, 14), std('#4A4E52', 0.5, 0.5), 0, -3.05, 0.0);
  calco(g, texBandera(paisActual), 0.33, 0.22, 1.0, -1.0, 0.25, '+x');
  calco(g, texBandera(paisActual), 0.33, 0.22, -1.0, -1.0, 0.25, '-x');
  return normalizar(g, {naval: true, manga: 1.0 / 6.1, proa: 0.5, popa: -0.5});
};

// ── Defensa antiaérea: orugas, paquetes de contenedores y radares ────────────────

/** Teja de oruga (de src/armas-blindados.ts): placa con dos tacos de goma, conectores y pernos. */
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



type Orugas = {x: number; ancho: number; ruedas: [number, number, number][]; motriz: [number, number, number];
  tensora: [number, number, number]; rodillos?: [number, number, number][]};
/**
 * Tren de orugas a los dos lados: tejas una a una siguiendo el recorrido (ruedas de rodaje, motriz, rodillos de
 * retorno y tensora), ruedas dobles con banda de goma y plato abombado, rueda motriz dentada y brazos de suspensión.
 */
const orugas = (g: THREE.Object3D, o: Orugas) => {
  const grosor = 0.08;
  const h = grosor / 2;
  const abajo = [...o.ruedas].sort((a, b) => a[0] - b[0]);
  const delante = o.motriz[0] > o.tensora[0] ? o.motriz : o.tensora;
  const detras = delante === o.motriz ? o.tensora : o.motriz;
  const arriba = [...(o.rodillos ?? [])].sort((a, b) => b[0] - a[0]);
  const rec = recorrido([...abajo, delante, ...arriba, detras].map(([y, z, r]) => [y, z, r + h] as [number, number, number]));
  const n = Math.round(rec.total / 0.16);
  const p = rec.total / n;
  const mt = mat('teja', () => new THREE.MeshStandardMaterial({map: texTeja(), roughness: 0.8, metalness: 0.45, vertexColors: true}));
  const teja = memo(`teja${o.ancho}|${p.toFixed(4)}`, () => conAO(new THREE.BoxGeometry(o.ancho, p * 0.93, grosor), false));
  const guia = memo(`guia${o.ancho}`, () => conAO(new THREE.BoxGeometry(o.ancho * 0.1, 0.07, grosor * 1.4).translate(0, 0, grosor), false));
  const disco = (r: number, a: number) => geoTornoY([[-a / 2, r * 0.8], [a * 0.1, r * 0.72], [a * 0.3, r * 0.4], [a * 0.5, r * 0.3], [a * 0.55, 0.001]], 16);
  for (const s of [-1, 1]) {
    const x = s * o.x;
    for (let i = 0; i < n; i++) {
      const [y, z, ang] = rec.punto(i * p);
      poner(g, teja, mt, x, y, z).rotation.x = ang;
      if (i % 2 === 0) poner(g, guia, mt, x, y, z).rotation.x = ang;
    }
    const aR = o.ancho * 0.4;
    for (const [y, z, r] of o.ruedas) for (const d of [-1, 1]) {
      const xp = x + d * o.ancho * 0.25;
      // Banda de goma (anillo: deja ver el plato) y plato abombado del color del vehículo.
      poner(g, memo(`banda${r}|${aR}`, () => conAO(new THREE.LatheGeometry([[-aR / 2, r * 0.74], [-aR / 2, r * 0.95], [-aR / 2 + 0.03, r],
        [aR / 2 - 0.03, r], [aR / 2, r * 0.95], [aR / 2, r * 0.74]].map(([yy, rr]) => new THREE.Vector2(rr, yy)), 22).rotateZ(Math.PI / 2), false)),
      goma(), xp, y, z);
      const pl = poner(g, disco(r, aR), camo(), xp, y, z);
      pl.rotation.z = d * s > 0 ? -Math.PI / 2 : Math.PI / 2;
    }
    for (const [y, z, r] of o.ruedas) {
      const b = caja(g, std('#2F322C', 0.7, 0.3), 0.1, 0.5, 0.12, x - s * o.ancho * 0.6, y - 0.2, z + r * 0.1);
      b.rotation.x = 0.35;
    }
    // Rueda motriz: corona dentada (dientes fundidos en una geometría) y buje.
    const [ym, zm, rm] = o.motriz;
    poner(g, geoCilX(rm * 0.85, o.ancho * 0.7, 18), acero(), x, ym, zm);
    poner(g, memo(`dientes${rm}|${o.ancho}`, () => conAO(mergeGeometries(Array.from({length: 13}, (_, i) => {
      const a = (i / 13) * Math.PI * 2;
      return new THREE.BoxGeometry(o.ancho * 0.6, rm * 0.22, rm * 0.2).rotateX(a).translate(0, Math.cos(a) * rm * 0.95, Math.sin(a) * rm * 0.95);
    }))!, false)), acero(), x, ym, zm);
    poner(g, geoCilX(rm * 0.4, o.ancho * 1.1, 12), oscuro(), x, ym, zm);
    const [yt, zt, rt] = o.tensora;
    for (const d of [-1, 1]) poner(g, geoCilX(rt * 0.95, aR, 18), acero(), x + d * o.ancho * 0.25, yt, zt);
    poner(g, geoCilX(rt * 0.35, o.ancho * 1.05, 12), oscuro(), x, yt, zt);
    for (const [y, z, r] of o.rodillos ?? []) {
      poner(g, geoCilX(r, o.ancho * 0.7, 12), goma(), x, y, z);
      poner(g, geoCilX(r * 0.45, o.ancho * 0.95, 10), oscuro(), x, y, z);
    }
  }
};

/**
 * Casco de vehículo de orugas: perfil lateral extruido (abajo estrecho, entre las orugas; arriba ancho, sobre ellas),
 * guardabarros con faldón, faros, ganchos y cajas de herramientas. `perfil` en (y, z).
 */
const cascoOrugas = (g: THREE.Object3D, bajo: [number, number][], alto: [number, number][], anchoBajo: number, anchoAlto: number,
  yF: number, zFaros: number) => {
  poner(g, perfil(bajo, anchoBajo, 0.06, 1.3), camo(), 0, 0, 0);
  poner(g, perfil(alto, anchoAlto, 0.06, 1.3), camo(), 0, 0, 0);
  for (const s of [-1, 1]) {
    poner(g, geoCilY(0.1, 0.1, 12), oscuro(), s * (anchoAlto / 2 - 0.25), yF + 0.02, zFaros);
    poner(g, geoCilY(0.07, 0.1, 12), luz('#FFF2D0'), s * (anchoAlto / 2 - 0.25), yF + 0.05, zFaros);
    cilindro(g, oscuro(), 0.06, 0.06, 0.18, s * anchoBajo * 0.3, yF - 0.05, zFaros - 0.45, 8);
  }
  calco(g, texBandera(paisActual), 0.36, 0.24, anchoAlto / 2 + 0.006, yF - 1.0, zFaros + 0.02, '+x');
  calco(g, texBandera(paisActual), 0.36, 0.24, -anchoAlto / 2 - 0.006, yF - 1.0, zFaros + 0.02, '-x');
  if (esquema.numero) {
    calco(g, texNumero(numeroTactico()), 0.6, 0.3, anchoAlto / 2 + 0.006, yF - 1.8, zFaros + 0.02, '+x', true);
    calco(g, texNumero(numeroTactico()), 0.6, 0.3, -anchoAlto / 2 - 0.006, yF - 1.8, zFaros + 0.02, '-x', true);
  }
};

type Paquete = {y: number; z: number; ang: number; cols: number; filas: number; L: number; lado: number; redondo?: boolean; x?: number;
  /** Alto de cada celda (contenedores rectangulares; por defecto, `lado`). */
  alto?: number;
  /** Columnas por módulo: los módulos van separados por un hueco (SAMP/T: dos módulos de 2 × 2). */
  modulo?: number;
  /** Cajón cerrado alrededor de los contenedores (KM-SAM): solo se ven las tapas. */
  cerrado?: boolean;
  /** Color de las tapas de las bocas. */
  tapas?: string};
/**
 * Paquete de contenedores izado en su brazo (pivote en (x, y, z), ángulo `ang` sobre la horizontal; mayor que π/2,
 * inclinado hacia atrás): `cols` × `filas` contenedores redondos, cuadrados o rectangulares de `lado` × `alto` y largo
 * `L`, en uno o varios módulos, con marcos de pletina o cajón cerrado, vigas del erector y las tapas de las bocas.
 */
const paquete = (g: THREE.Object3D, p: Paquete) => {
  const b = brazo(g, p.y, p.z, p.ang);
  if (p.x) b.position.x = p.x, b.updateMatrix();
  const m = pinturaContenedor();
  const h = p.alto ?? p.lado;
  const mod = p.modulo ?? p.cols;
  const hueco = 0.32;
  const nMod = Math.ceil(p.cols / mod);
  const W = p.cols * p.lado + (nMod - 1) * hueco;
  const H = p.filas * h;
  const bocas = texBocas(1, 1, p.tapas ?? '#8B8670');
  const xCol = (i: number) => -W / 2 + p.lado * (i + 0.5) + Math.floor(i / mod) * hueco;
  for (let i = 0; i < p.cols; i++) for (let j = 0; j < p.filas; j++) {
    const x = xCol(i);
    const z = 0.12 + (j + 0.5) * h;
    if (p.redondo) {
      if (!p.cerrado) contenedor(b, m, p.lado * 0.46, p.L, 3, x, z, 18);
      else poner(b, memo(`tapaR${p.lado}`, () => conAO(new THREE.CircleGeometry(p.lado * 0.4, 20).rotateX(-Math.PI / 2), false)),
        std(p.tapas ?? '#8B8670', 0.7), x, p.L + 0.012, z);
    } else {
      if (!p.cerrado) cajaS(b, m, p.lado * 0.94, p.L, h * 0.94, x, p.L / 2, z - h * 0.47, 0, 0.06);
      calco(b, bocas, p.lado * 0.84, h * 0.84, x, p.L + 0.006, z, '+y');
    }
  }
  if (p.cerrado) {
    // Cajón con nervios horizontales y la cara superior a ras de las tapas.
    cajaS(b, m, W + 0.1, p.L, H + 0.1, 0, p.L / 2, 0.07, 0, 0.03);
    for (let y = 0.4; y < p.L - 0.2; y += 0.9) {
      caja(b, m, W + 0.16, 0.08, 0.05, 0, y, H + 0.16);
      for (const s of [-1, 1]) caja(b, m, 0.05, 0.08, H + 0.1, s * (W / 2 + 0.07), y, 0.07);
    }
  } else {
    for (const y of [p.L * 0.12, p.L * 0.5, p.L * 0.88]) {
      for (let k = 0; k < nMod; k++) {
        const x0 = xCol(k * mod) - p.lado / 2;
        const x1 = xCol(Math.min(p.cols, (k + 1) * mod) - 1) + p.lado / 2;
        const wm = x1 - x0;
        caja(b, camo(), wm + 0.12, 0.14, 0.07, (x0 + x1) / 2, y, H + 0.12);
        caja(b, camo(), wm + 0.12, 0.14, 0.07, (x0 + x1) / 2, y, 0.05);
        for (const s of [x0 - 0.04, x1 + 0.04]) caja(b, camo(), 0.07, 0.14, H + 0.1, s, y, 0.06);
      }
    }
  }
  vigasErector(b, p.L + 0.2, Math.max(0.3, W / 2 - 0.15), -0.12, 0.24);
  return b;
};

/** Pistones de izado de un paquete: de la cubierta (yA, zA) al brazo (a `enY` metros del pivote). */
const izado = (g: THREE.Object3D, b: THREE.Object3D, sep: number, yA: number, zA: number, enY: number) => {
  for (const s of [-1, 1]) piston(g, V(s * sep, yA, zA), enBrazo(b, s * sep, enY, -0.1), 0.1);
};

/** Cara de radar plano de barrido electrónico (rejilla de elementos) pegada a una losa: w × h, mirando a +y del grupo. */
const caraRadar = (g: THREE.Object3D, clave: string, w: number, h: number, fondo: string, redondo = false) => {
  const t = texCaraRadar(clave, fondo, (c, cw, ch) => {
    if (redondo) {
      circulo(c, cw / 2, ch / 2, cw * 0.46, 'rgba(0,0,0,0.25)');
      rejillaElementos(c, cw * 0.06, ch * 0.06, cw * 0.88, ch * 0.88, 12, (x, y) => Math.hypot(x - cw / 2, y - ch / 2) < cw * 0.42);
    } else rejillaElementos(c, 24, 24, cw - 48, ch - 48, 13);
  });
  cajaS(g, camo(), w + 0.1, 0.3, h + 0.1, 0, -0.15, -(h + 0.1) / 2, 0, 0.05);
  calco(g, t, w, h, 0, 0.004, 0, '+y');
};

/** Vehículo de ruedas con su cabina: el chasis táctico de cada sistema (cabina avanzada, ejes y ruedas). */
const camion = (g: THREE.Object3D, yF: number, ejes: number[], R = 0.62, ancho = 2.55, cab: Partial<Cab> = {}) =>
  tractora(g, {yF, ejes, R, ar: 0.44, via: ancho / 2 - 0.3, ancho, cab: {largo: 2.3, alto: 1.95, hMorro: 1.05, ret: 0.35, incl: 0.3, panos: 2, ...cab}});

/**
 * Pantsir-S1 (KBP Tula) sobre KamAZ-6560 (8×8): ≈ 11,8 × 2,55 m, alto en combate ≈ 5,9 m con el radar de exploración
 * levantado (cifras de KBP redondeadas; las cotas de la torre, estimadas). Torre con el radar de seguimiento redondo
 * delante, el de exploración plano arriba, dos haces de seis contenedores 57E6 y dos cañones dobles 2A38M.
 */
const pantsir = () => {
  const g = new THREE.Group();
  const zb = camion(g, 5.9, [4.65, 3.15, -1.65, -3.15]);
  const zc = zb + 0.57;
  plataforma(g, 2.55, -4.6, 3.3, zb + 0.35);
  modulo(g, 2.5, 2.4, 1.55, 0, 2.0, zc);
  modulo(g, 2.3, 1.4, 0.95, 0, -0.35, zc);
  for (const s of [-1, 1]) gato(g, s * 1.45, -4.3, zb + 0.3, s * 0.15);
  const t = new THREE.Group();
  t.position.set(0, -2.6, zc);
  t.rotation.z = 0.25;
  g.add(t);
  cilindro(t, camo(), 1.05, 1.0, 0.25, 0, 0, 0, 28);
  cajaS(t, camo(), 1.7, 2.1, 1.15, 0, 0, 0.25, 0, 0.1);
  // Radar de seguimiento (antena redonda) en la cara delantera.
  const rs = new THREE.Group();
  rs.position.set(0, 1.2, 1.0);
  rs.rotation.x = -0.12;
  t.add(rs);
  poner(rs, geoCilY(0.78, 0.32, 28), camo(), 0, -0.16, 0);
  calco(rs, texCaraRadar('pantsirS', '#7F8371', (c, w, h) => {
    circulo(c, w / 2, h / 2, w * 0.47, '#8E927E');
    rejillaElementos(c, w * 0.05, h * 0.05, w * 0.9, h * 0.9, 11, (x, y) => Math.hypot(x - w / 2, y - h / 2) < w * 0.44);
  }), 1.5, 1.5, 0, 0.005, 0, '+y');
  // Radar de exploración: mástil y antena plana inclinada sobre la parte trasera de la torre.
  cilindro(t, camo(), 0.18, 0.16, 0.6, 0, -0.55, 1.4, 12);
  const re = new THREE.Group();
  re.position.set(0, -0.45, 2.45);
  re.rotation.x = -0.3;
  t.add(re);
  caraRadar(re, 'pantsirE', 2.2, 0.85, '#888C78');
  // Haces de misiles y cañones a los dos lados, algo elevados.
  for (const s of [-1, 1]) {
    const b = new THREE.Group();
    b.position.set(s * 1.3, -0.9, 0.75);
    b.rotation.x = 0.22;
    t.add(b);
    cajaS(b, camo(), 0.35, 0.8, 0.5, -s * 0.3, 0.6, -0.3, 0, 0.1);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) contenedor(b, pinturaContenedor(), 0.1, 3.2, 2, (i - 0.5) * 0.23, -0.25 + j * 0.23, 14);
    for (const y of [0.4, 2.8]) caja(b, camo(), 0.55, 0.12, 0.8, 0, y, -0.42);
    // Cañón doble 2A38M encima del haz.
    cajaS(b, camo(), 0.38, 1.1, 0.32, 0, 0.6, 0.48, 0, 0.12);
    for (const dx of [-0.08, 0.08]) tornoY(b, std('#2E3032', 0.42, 0.6), [[1.0, 0.05], [3.4, 0.035], [3.4, 0.05], [3.55, 0.05]], 10, dx, 0, 0.64);
  }
  return normalizar(g, {tipo: 'defensa'});
};

/** Misil antiaéreo con alas largas de poca envergadura (9M317, Akash): cuerpo, ojiva, alas y timones de cola. */
const misilSam = (g: THREE.Object3D, x: number, y: number, z: number, L: number, r: number, color = '#C9CCC2') => {
  const m = std(color, 0.5, 0.12);
  tornoY(g, m, [[-L / 2, r * 0.85], [-L / 2 + 0.08, r], [L / 2 - r * 4, r], ...ojiva(L / 2 - r * 4, L / 2, r, 8)], 16, x, y, z);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    aleta(g, m, [[r, -L * 0.2], [r * 2.4, -L * 0.15], [r * 2.4, L * 0.1], [r, L * 0.2]], 0.02, a, y, x, z);
    aleta(g, m, [[r, -L / 2 + 0.02], [r * 3, -L / 2 + 0.08], [r * 3, -L / 2 + 0.35], [r, -L / 2 + 0.6]], 0.025, a, y, x, z);
  }
};

/**
 * Tor-M2 (9A331M sobre GM-355): 7,5 × 3,3 m, 5,1 m de alto con el radar de exploración desplegado (Almaz-Antey). Casco de
 * orugas con seis ruedas, torre con el radar de seguimiento de barrido electrónico delante, el de exploración plano
 * arriba y ocho misiles en dos módulos verticales bajo las tapas del techo.
 */
const tor = () => {
  const g = new THREE.Group();
  orugas(g, {x: 1.25, ancho: 0.5, ruedas: [-2.4, -1.45, -0.5, 0.45, 1.4, 2.35].map((y) => [y, 0.36, 0.33] as [number, number, number]),
    motriz: [3.3, 0.72, 0.32], tensora: [-3.3, 0.62, 0.3], rodillos: [[-1.9, 1.05, 0.1], [0, 1.08, 0.1], [1.9, 1.08, 0.1]]});
  // Casco GM-355: proa en cuña con el glacis inclinado, techo plano, guardabarros sobre las orugas.
  cascoOrugas(g, [[-3.6, 0.5], [3.3, 0.5], [3.8, 0.95], [3.8, 1.25], [-3.6, 1.25]], [[-3.75, 1.15], [3.75, 1.15], [3.85, 1.35],
    [3.05, 1.82], [-3.7, 1.82], [-3.8, 1.6]], 2.1, 3.3, 3.8, 1.38);
  // Escotillas del conductor y del jefe de vehículo en el glacis, con sus periscopios; rejilla del motor detrás.
  for (const [x, r] of [[-0.75, 0.3], [0.55, 0.26]] as [number, number][]) {
    cilindro(g, camo(), r, r * 0.95, 0.08, x, 2.65, 1.78, 18);
    cilindro(g, camo(), r * 0.85, r * 0.8, 0.06, x, 2.65, 1.86, 18);
    for (const dx of [-0.12, 0.12]) cajaS(g, vidrio(), 0.14, 0.06, 0.08, x + dx, 2.65 + r * 0.9, 1.78, 0, 0.2);
  }
  caja(g, rejilla(), 2.2, 0.9, 0.03, 0, -3.15, 1.82);
  for (const s of [-1, 1]) {
    cajaS(g, camo(), 0.4, 1.2, 0.35, s * 1.42, -2.8, 1.82, 0, 0.15);
    // Faldones de goma sobre el ramal superior de la oruga.
    caja(g, std('#232422', 0.9), 0.04, 6.8, 0.32, s * 1.66, -0.05, 0.9);
  }
  // Torre: cuerpo de perfil achaflanado algo retrasado.
  const t = new THREE.Group();
  t.position.set(0, -0.7, 1.82);
  t.rotation.z = -0.2;
  g.add(t);
  poner(t, perfil([[-1.75, 0], [1.3, 0], [1.75, 0.5], [1.75, 0.95], [1.45, 1.6], [-1.55, 1.6], [-1.75, 1.4]], 2.7, 0.08, 0), camo(), 0, 0, 0);
  // Radar de seguimiento de fase en el frente: carcasa inclinada con la cara de elementos y, a su lado, el
  // seguidor de televisión en su cajón acristalado.
  const rs = new THREE.Group();
  rs.position.set(0.15, 1.95, 1.0);
  rs.rotation.x = -0.4;
  t.add(rs);
  caraRadar(rs, 'torS', 1.45, 0.95, '#7E8270');
  cajaS(t, camo(), 0.42, 0.55, 0.4, -1.05, 1.75, 0.8, 0, 0.15);
  caja(t, vidrio(), 0.3, 0.02, 0.22, -1.05, 2.03, 0.9);
  // Dos módulos verticales de cuatro misiles bajo las tapas del techo (ocho escotillas con sus bisagras).
  for (const x of [-0.5, 0.5]) {
    cajaS(t, camo(), 0.9, 1.6, 0.1, x, 0.05, 1.6, 0, 0.1);
    for (const dx of [-0.22, 0.22]) for (const yy of [-0.35, 0.45]) {
      cajaS(t, camo(), 0.4, 0.74, 0.05, x + dx, yy, 1.7, 0, 0.2);
      caja(t, oscuro(), 0.32, 0.05, 0.05, x + dx, yy - 0.37, 1.7);
    }
  }
  // Radar de exploración desplegado en la trasera del techo: horquilla, eje y antena plana inclinada atrás.
  for (const s of [-1, 1]) {
    cajaS(t, camo(), 0.2, 0.45, 0.55, s * 1.05, -1.25, 1.6, 0, 0.15);
    barra(t, camo(), V(s * 1.05, -1.25, 2.1), V(s * 1.05, -1.4, 2.55), 0.07, 8);
  }
  poner(t, geoCilX(0.08, 2.2, 12), oscuro(), 0, -1.4, 2.55);
  const ra = new THREE.Group();
  ra.position.set(0, -1.4, 3.05);
  ra.rotation.x = -0.35;
  t.add(ra);
  caraRadar(ra, 'torE', 2.9, 0.95, '#85897A');
  for (const x of [-1.0, 0, 1.0]) cajaS(ra, camo(), 0.12, 0.2, 0.95, x, -0.42, -0.5, 0, 0.2);
  // Armarios a los costados de la torre, antenas de mando y del IFF.
  for (const s of [-1, 1]) {
    cajaS(t, camo(), 0.25, 1.6, 0.7, s * 1.42, 0.1, 0.5, 0, 0.15);
    for (const k of [0.3, 0.75]) caja(t, acero(), 0.03, 0.12, 0.04, s * 1.555, -0.4 + k, 0.85);
  }
  barra(t, oscuro(), V(1.2, -1.6, 1.6), V(1.25, -1.7, 3.1), 0.012, 4);
  cilindro(t, camo(), 0.12, 0.1, 0.35, -1.2, -1.6, 1.6, 10);
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * Buk-M2 (TELAR 9A317 sobre GM-569): 9,3 × 3,25 m, 3,8 m de alto en marcha (Almaz-Antey). Casco largo de orugas,
 * torre con el radar de iluminación 9S35M2 delante y el lanzador con cuatro misiles 9M317 (5,55 m, Ø 0,36 m)
 * elevados. El Buk-M3 lleva seis misiles en contenedores sobre el mismo chasis.
 */
const buk = () => {
  const g = new THREE.Group();
  orugas(g, {x: 1.27, ancho: 0.5, ruedas: [-3.0, -1.9, -0.8, 0.3, 1.4, 2.5].map((y) => [y, 0.37, 0.34] as [number, number, number]),
    motriz: [3.75, 0.72, 0.33], tensora: [-3.95, 0.62, 0.3], rodillos: [[-2.4, 1.07, 0.1], [-0.3, 1.1, 0.1], [1.9, 1.1, 0.1]]});
  cascoOrugas(g, [[-4.2, 0.5], [4.0, 0.5], [4.4, 0.95], [4.4, 1.25], [-4.2, 1.25]], [[-4.4, 1.15], [4.2, 1.15], [4.45, 1.45],
    [3.6, 1.85], [-4.4, 1.85]], 2.1, 3.25, 4.35, 1.45);
  cajaS(g, camo(), 2.2, 1.6, 0.5, 0, 2.8, 1.85, 0, 0.12);
  const t = new THREE.Group();
  t.position.set(0, -1.0, 1.85);
  g.add(t);
  cilindro(t, camo(), 1.1, 1.05, 0.2, 0, 0, 0, 28);
  cajaS(t, camo(), 2.3, 2.4, 0.75, 0, -0.1, 0.2, 0, 0.12);
  // Radar de iluminación 9S35: tambor con la antena delante.
  const r = new THREE.Group();
  r.position.set(0, 1.45, 1.2);
  t.add(r);
  poner(r, geoCilX(0.6, 1.3, 24), camo(), 0, -0.2, 0);
  caraRadar(r, 'buk', 1.0, 0.95, '#7E8270', true);
  // Lanzador: viga con los cuatro misiles en sus raíles, elevado.
  const b = brazo(t, -1.2, 1.15, 0.38);
  cajaS(b, camo(), 2.6, 3.4, 0.22, 0, 1.6, -0.25, 0, 0.1);
  for (const x of [-0.95, -0.32, 0.32, 0.95]) {
    caja(b, oscuro(), 0.12, 4.0, 0.1, x, 2.2, -0.05);
    misilSam(b, x, 2.4, 0.28, 5.55, 0.18);
  }
  for (const s of [-1, 1]) piston(t, V(s * 0.9, 0.2, 0.9), enBrazo(b, s * 0.9, 1.4, -0.2), 0.09);
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * Akash (DRDO / BDL), versión del Ejército: lanzador de orugas (chasis de carro modificado; ≈ 7 × 3,4 m, estimado) con
 * tres misiles Akash de 5,78 m y Ø 0,35 m (DRDO) en raíles elevados sobre una torreta giratoria. Las tomas del
 * estatorreactor van a los costados del cuerpo.
 */
const akash = () => {
  const g = new THREE.Group();
  orugas(g, {x: 1.35, ancho: 0.58, ruedas: [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((y) => [y, 0.38, 0.36] as [number, number, number]),
    motriz: [-3.25, 0.72, 0.33], tensora: [3.3, 0.62, 0.3]});
  cascoOrugas(g, [[-3.5, 0.55], [3.2, 0.55], [3.6, 1.0], [3.6, 1.3], [-3.5, 1.3]], [[-3.6, 1.2], [3.4, 1.2], [3.65, 1.4], [2.9, 1.75], [-3.6, 1.75]],
    2.2, 3.4, 3.6, 1.4);
  const t = new THREE.Group();
  t.position.set(0, -0.7, 1.75);
  g.add(t);
  cilindro(t, camo(), 1.0, 0.95, 0.35, 0, 0, 0, 24);
  for (const s of [-1, 1]) cajaS(t, camo(), 0.25, 1.0, 0.8, s * 0.9, 0, 0.3, 0, 0.12);
  const b = brazo(t, -1.2, 0.95, 0.3);
  cajaS(b, camo(), 2.3, 2.4, 0.2, 0, 1.4, -0.2, 0, 0.1);
  for (const x of [-0.78, 0, 0.78]) {
    caja(b, oscuro(), 0.1, 3.4, 0.1, x, 1.7, 0);
    misilSam(b, x, 2.2, 0.3, 5.78, 0.175, '#D8D6CC');
    for (const s of [-1, 1]) cajaS(b, std('#BFC0B6', 0.5, 0.1), 0.12, 1.6, 0.14, x + s * 0.2, 1.2, 0.24, 0, 0.3);
  }
  for (const s of [-1, 1]) piston(t, V(s * 0.9, 0.3, 0.9), enBrazo(b, s * 0.7, 1.2, -0.15), 0.08);
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * NASAMS (Kongsberg / Raytheon): lanzador LCHR de seis AMRAAM en contenedores cuadrados (2 × 3) sobre una corona
 * giratoria, poco elevado (≈ 30°), aquí sobre camión 6×6 de cabina adelantada tipo Scania (los noruegos; muchos son
 * remolcados). ≈ 9 × 2,55 m (estimado).
 */
const nasams = () => {
  const g = new THREE.Group();
  const zb = camion(g, 4.6, [3.4, -1.6, -2.95], 0.58, 2.55, {largo: 2.2, alto: 2.0, hMorro: 1.15, ret: 0.15, incl: 0.2});
  const zc = zb + 0.57;
  plataforma(g, 2.5, -4.1, 1.6, zb + 0.35);
  modulo(g, 2.3, 0.9, 1.0, 0, 1.1, zc);
  const t = new THREE.Group();
  t.position.set(0, -1.9, zc);
  t.rotation.z = 0.35;
  g.add(t);
  cilindro(t, camo(), 0.85, 0.8, 0.3, 0, 0, 0, 24);
  cajaS(t, camo(), 1.6, 1.4, 0.5, 0, 0, 0.3, 0, 0.12);
  const b = paquete(t, {y: -1.6, z: 0.85, ang: 0.5, cols: 3, filas: 2, L: 4.0, lado: 0.56, alto: 0.5, tapas: '#7E7B66'});
  izado(t, b, 0.55, 0.6, 0.8, 1.5);
  for (const s of [-1, 1]) gato(g, s * 1.42, -3.7, zb + 0.3, s * 0.15);
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * IRIS-T SLM (Diehl): lanzador de ocho misiles IRIS-T SL en contenedores cuadrados delgados (2 × 4), de pie en un
 * bastidor abierto sobre camión MAN HX 8×8 de cabina alta adelantada (≈ 10,5 × 2,55 m; cotas estimadas por fotografía).
 */
const irisT = () => {
  const g = new THREE.Group();
  const zb = camion(g, 5.3, [4.0, 2.5, -1.9, -3.3], 0.62, 2.55, {largo: 2.4, alto: 2.05, hMorro: 1.2, ret: 0.3, incl: 0.32});
  const zc = zb + 0.57;
  plataforma(g, 2.5, -4.8, 2.6, zb + 0.35);
  modulo(g, 2.3, 1.2, 1.2, 0, 2.0, zc);
  modulo(g, 1.0, 1.6, 0.9, 0.7, -0.2, zc);
  const b = paquete(g, {y: -4.6, z: zc + 0.2, ang: Math.PI / 2, cols: 4, filas: 2, L: 3.6, lado: 0.36, tapas: '#9A9682'});
  izado(g, b, 0.5, -2.0, zc + 0.05, 1.4);
  for (const s of [-1, 1]) gato(g, s * 1.42, -4.3, zb + 0.3, s * 0.15);
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * SAMP/T (Eurosam): lanzador MLT de ocho Aster 30 en dos módulos separados de cuatro contenedores redondos (2 × 2),
 * izados en vertical sobre camión Astra 8×8 de morro (capó delante de la cabina); ≈ 11 × 2,55 m (estimado).
 */
const sampt = () => {
  const g = new THREE.Group();
  const zb = camion(g, 5.9, [4.0, 2.6, -2.0, -3.4], 0.62, 2.55, {largo: 3.3, capo: 1.25, alto: 1.9, hMorro: 1.0, ret: 0.15, incl: 0.4});
  const zc = zb + 0.57;
  plataforma(g, 2.5, -5.1, 1.7, zb + 0.35);
  modulo(g, 2.4, 1.0, 1.35, 0, 1.15, zc);
  const b = paquete(g, {y: -4.9, z: zc + 0.25, ang: Math.PI / 2, cols: 4, filas: 2, L: 5.8, lado: 0.5, redondo: true, modulo: 2});
  izado(g, b, 0.9, -1.8, zc + 0.05, 2.0);
  for (const s of [-1, 1]) for (const y of [-4.6, 0.6]) gato(g, s * 1.42, y, zb + 0.3, s * 0.15);
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * David's Sling / Honda de David (Rafael / Raytheon): lanzador de doce Stunner en contenedores rectangulares estrechos
 * (2 × 6), izado a ≈ 70° sobre camión MAN TGS 8×8 de cabina alta y redondeada (≈ 10 × 2,55 m; estimado por fotografía).
 */
const hondaDavid = () => {
  const g = new THREE.Group();
  const zb = camion(g, 5.2, [3.9, 2.5, -1.8, -3.2], 0.6, 2.55, {largo: 2.3, alto: 2.15, hMorro: 1.25, ret: 0.15, incl: 0.55});
  const zc = zb + 0.57;
  plataforma(g, 2.5, -4.6, 2.4, zb + 0.35);
  modulo(g, 2.3, 1.0, 1.1, 0, 1.8, zc);
  const b = paquete(g, {y: -4.5, z: zc + 0.2, ang: 1.2, cols: 6, filas: 2, L: 4.6, lado: 0.34, alto: 0.44, tapas: '#B4AE95'});
  izado(g, b, 0.75, -1.4, zc + 0.05, 1.8);
  for (const s of [-1, 1]) gato(g, s * 1.42, -4.2, zb + 0.3, s * 0.15);
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * Bavar-373 (Irán): lanzador de cuatro Sayyad-4 en contenedores cuadrados grandes (2 × 2, ≈ 0,85 m de lado) izados en
 * vertical sobre camión 8×8 de cabina adelantada cuadrada (cotas estimadas por las fotografías publicadas por Irán).
 */
const bavar = () => {
  const g = new THREE.Group();
  const zb = camion(g, 5.8, [4.5, 3.0, -2.2, -3.6], 0.64, 2.6, {largo: 2.1, alto: 1.95, hMorro: 1.2, ret: 0.05, incl: 0.12, blindada: true});
  const zc = zb + 0.57;
  plataforma(g, 2.55, -5.3, 3.3, zb + 0.35);
  modulo(g, 2.4, 1.6, 1.4, 0, 2.3, zc);
  const b = paquete(g, {y: -5.1, z: zc + 0.25, ang: Math.PI / 2, cols: 2, filas: 2, L: 7.4, lado: 0.85, tapas: '#A59874'});
  izado(g, b, 0.6, -1.6, zc + 0.05, 2.4);
  for (const s of [-1, 1]) {
    gato(g, s * 1.45, -4.8, zb + 0.3, s * 0.15);
    gato(g, s * 1.45, 0.4, zb + 0.3, s * 0.15);
  }
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * Khordad-15 (Irán): TELAR con su radar de barrido electrónico de pie tras la cabina y cuatro Sayyad-3 en contenedores
 * cuadrados (2 × 2) que se izan inclinados hacia atrás desde el pivote delantero, sobre camión 6×6 de morro (cotas
 * estimadas por fotografía).
 */
const khordad = () => {
  const g = new THREE.Group();
  const zb = camion(g, 5.6, [4.2, -1.6, -3.0], 0.62, 2.55, {largo: 3.2, capo: 1.35, alto: 1.9, hMorro: 1.05, ret: 0.1, incl: 0.3});
  const zc = zb + 0.57;
  plataforma(g, 2.5, -4.6, 1.95, zb + 0.35);
  // Radar del TELAR: mástil corto y antena plana grande, de pie, mirando adelante.
  cajaS(g, camo(), 1.4, 0.7, 0.5, 0, 1.6, zc, 0, 0.1);
  const r = new THREE.Group();
  r.position.set(0, 1.75, zc + 1.95);
  r.rotation.x = -0.18;
  g.add(r);
  caraRadar(r, 'khordad', 2.3, 1.5, '#A9A084');
  cilindro(g, camo(), 0.18, 0.16, 0.9, 0, 1.55, zc + 0.5, 12);
  const b = paquete(g, {y: 0.8, z: zc + 0.25, ang: Math.PI - 0.95, cols: 2, filas: 2, L: 6.0, lado: 0.62, tapas: '#9C9478'});
  izado(g, b, 0.55, -2.4, zc + 0.05, 2.2);
  for (const s of [-1, 1]) gato(g, s * 1.42, -4.3, zb + 0.3, s * 0.15);
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * KM-SAM / Cheongung (LIG Nex1 / Hanwha): lanzador vertical de ocho misiles en un cajón cerrado (2 × 4, solo se ven
 * las tapas redondas) sobre camión 8×8 de cabina adelantada (≈ 10,5 × 2,55 m; cotas estimadas por fotografía).
 */
const kmsam = () => {
  const g = new THREE.Group();
  const zb = camion(g, 5.4, [4.1, 2.6, -1.9, -3.3], 0.62, 2.55, {largo: 2.5, alto: 1.9, hMorro: 1.05, ret: 0.35, incl: 0.38, filas: 1});
  const zc = zb + 0.57;
  plataforma(g, 2.5, -4.9, 2.6, zb + 0.35);
  modulo(g, 2.3, 1.1, 1.25, 0, 2.0, zc);
  const b = paquete(g, {y: -4.7, z: zc + 0.25, ang: Math.PI / 2, cols: 4, filas: 2, L: 4.9, lado: 0.5, redondo: true, cerrado: true,
    tapas: '#CFC9B2'});
  izado(g, b, 0.7, -1.5, zc + 0.05, 1.8);
  for (const s of [-1, 1]) gato(g, s * 1.42, -4.4, zb + 0.3, s * 0.15);
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * Sky Bow III / Tien Kung III (NCSIST, Taiwán): lanzador de cuatro contenedores rectangulares altos en una sola fila
 * (1 × 4), elevado ≈ 45°, sobre camión pesado 6×6 de morro largo (cotas estimadas por fotografías de desfiles).
 */
const tienKung = () => {
  const g = new THREE.Group();
  const zb = camion(g, 5.5, [3.9, -1.7, -3.1], 0.62, 2.55, {largo: 3.4, capo: 1.6, alto: 1.85, hMorro: 1.1, ret: 0.1, incl: 0.25});
  const zc = zb + 0.57;
  plataforma(g, 2.5, -4.6, 1.8, zb + 0.35);
  modulo(g, 2.3, 0.8, 1.0, 0, 1.35, zc);
  const b = paquete(g, {y: -4.4, z: zc + 0.2, ang: 0.78, cols: 4, filas: 1, L: 5.8, lado: 0.55, alto: 0.95, tapas: '#868A72'});
  izado(g, b, 0.75, -1.2, zc + 0.05, 2.0);
  for (const s of [-1, 1]) gato(g, s * 1.42, -4.2, zb + 0.3, s * 0.15);
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * HQ-22 (CASIC; exportación FK-3): TEL de cuatro misiles en contenedores redondos grandes (2 × 2, ≈ 7 m × Ø ≈ 0,8 m)
 * elevados ≈ 60° sobre un Taian 8×8 de cabina doble muy ancha (cotas estimadas por fotografías del desfile de 2019;
 * el FK-3 declara cuatro misiles por lanzador).
 */
const hq22 = () => {
  const g = new THREE.Group();
  const zb = camion(g, 6.3, [4.6, 3.1, -1.1, -2.6], 0.7, 3.0, {hMorro: 0.95, ret: 0.4, incl: 0.55, largo: 2.7, filas: 2});
  const zc = zb + 0.57;
  plataforma(g, 3.0, -5.9, 3.3, zb + 0.35);
  modulo(g, 2.9, 1.5, 1.4, 0, 2.5, zc);
  const b = paquete(g, {y: -5.7, z: zc + 0.25, ang: 1.05, cols: 2, filas: 2, L: 7.0, lado: 0.86, redondo: true});
  izado(g, b, 0.6, -1.4, zc + 0.05, 2.4);
  for (const s of [-1, 1]) {
    gato(g, s * 1.65, -5.4, zb + 0.3, s * 0.25);
    gato(g, s * 1.65, 1.4, zb + 0.3, s * 0.25);
  }
  return normalizar(g, {tipo: 'defensa'});
};

// ── Pinturas de las aeronaves (por modelo y país) ────────────────────────────────
// Colores aproximados a partir de fotografías (los FS/RAL exactos varían por lote y desgaste). Los vehículos de defensa
// usan el camuflaje terrestre de su ejército (ESQUEMAS).

const liso = (base: string): Esquema => ({base, manchas: [], estilo: 'liso'});
const manchas = (base: string, ...m: string[]): Esquema => ({base, manchas: m, estilo: 'manchas'});
// Verde de aviación del Ejército de EE. UU. (FS 34031, aprox.) y desiertos del Golfo y Egipto.
const VERDE_US = liso('#4A503F');
const DESIERTO = manchas('#B9A07A', '#866F50');
const ARENA_A = liso('#BFA783');
type Pinturas = {defecto: Esquema; paises?: Record<string, Esquema>};
const P_APACHE: Pinturas = {defecto: VERDE_US, paises: {
  ISR: liso('#4F5242'), GBR: liso('#4B5146'), JPN: manchas('#5A5F43', '#3B4231'), KOR: liso('#4D5340'), IND: liso('#545A52'),
  EGY: DESIERTO, SAU: manchas('#B79E78', '#7D6A4E'), NLD: liso('#4F5550'), GRC: liso('#505641'), TWN: manchas('#5C6457', '#3E453D'),
  QAT: ARENA_A, POL: liso('#4C5340'), ARE: ARENA_A, KWT: ARENA_A, MAR: DESIERTO, AUS: liso('#4F5443'), IDN: manchas('#4F583E', '#2F3428')}};
const RUS_AIRE = manchas('#5A6351', '#363D31', '#7C7F6B');
const P_RUSO: Pinturas = {defecto: RUS_AIRE, paises: {EGY: DESIERTO, DZA: DESIERTO, IRQ: manchas('#A79270', '#6E6248'),
  IND: liso('#5A5E4B'), CHN: manchas('#5D6656', '#3D4538'), PAK: manchas('#5D6345', '#4A3C2C'), IDN: manchas('#4F583E', '#2F3428'),
  VNM: liso('#4F5933'), KAZ: manchas('#5D6551', '#3A4134'), BLR: RUS_AIRE, MEX: liso('#5B6150'), PER: liso('#5B6150')}};
const P_CHINA: Pinturas = {defecto: manchas('#5F6859', '#3E463C', '#7E8679')};
const P_Z20: Pinturas = {defecto: liso('#666E68')};
const P_HALCON: Pinturas = {defecto: VERDE_US, paises: {ISR: liso('#55574A'), TUR: liso('#4E5344'), JPN: manchas('#5A5F43', '#3B4231'),
  KOR: liso('#4D5340'), TWN: manchas('#5C6457', '#3E453D'), SAU: DESIERTO, EGY: DESIERTO, AUS: liso('#4F5443'), POL: liso('#4C5340'),
  BRA: liso('#56604A'), COL: liso('#56604A'), MEX: liso('#5B6150'), THA: liso('#56604A'), SWE: liso('#4C5347'), ARE: ARENA_A}};
const P_CHINOOK: Pinturas = {defecto: VERDE_US, paises: {GBR: liso('#4B5146'), AUS: liso('#4F5443'), JPN: manchas('#5A5F43', '#3B4231'),
  KOR: liso('#4D5340'), IND: liso('#62676A'), NLD: liso('#5B6064'), ESP: liso('#535A47'), EGY: DESIERTO, SAU: DESIERTO,
  TUR: liso('#4E5344'), ITA: liso('#525848'), CAN: liso('#4D5346'), GRC: liso('#505641')}};
const P_T129: Pinturas = {defecto: liso('#5C635E'), paises: {PAK: manchas('#5D6345', '#4A3C2C'), PHL: liso('#5A6150')}};
const P_TIGER: Pinturas = {defecto: manchas('#4E5640', '#3A3A2E', '#2B2D27'), paises: {
  DEU: manchas('#4D5641', '#2F3529', '#5E5240'), ESP: manchas('#59603F', '#6E5A3F'), AUS: manchas('#4E553E', '#5E4B36')}};
const P_LCH: Pinturas = {defecto: {base: '#5E655B', manchas: ['#3F463F', '#7C8277'], estilo: 'pixel'}};
const GRIS_DRON = liso('#B4BABF');
const P_TB2: Pinturas = {defecto: GRIS_DRON, paises: {UKR: liso('#8F979C'), POL: liso('#8F979C'), AZE: liso('#A9AFB3')}};
const P_GRIS: Pinturas = {defecto: liso('#9DA3A8')};
const P_CLARO: Pinturas = {defecto: liso('#C3C7C9')};
const P_REAPER: Pinturas = {defecto: liso('#8E959B'), paises: {FRA: liso('#9AA1A6'), ITA: liso('#9AA1A6'), ESP: liso('#9AA1A6')}};
const P_HAWK: Pinturas = {defecto: liso('#A7ADB2'), paises: {JPN: liso('#B4B9BC'), KOR: liso('#B4B9BC')}};
const P_LANCET: Pinturas = {defecto: liso('#5A6156')};
const P_ORLAN: Pinturas = {defecto: liso('#9AA4AC')};
const P_SWITCH: Pinturas = {defecto: liso('#A89A7C')};
const P_SEABABY: Pinturas = {defecto: liso('#2E3236')};

// ── Catálogo ─────────────────────────────────────────────────────────────────────

/** Semilla corta de una cadena (números tácticos). */
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

// ── Defensa antiaérea que faltaba al arsenal por país, tanda 4 (S-300VM, Pongae-5, Siper) ─────────

/**
 * S-300VM «Antey-2500» (SA-23 Gladiator/Giant; Almaz-Antey): lanzador TELAR 9A83M sobre el chasis de orugas Obyekt 830
 * (derivado del MT-T), ≈ 9,96 × 3,38 m y 3,8 m de alto en marcha (Rosoboronexport / Wikipedia «S-300V»). Lo que lo
 * distingue del S-300PS de ruedas: orugas con siete ruedas por lado, cabina blindada adelantada, y CUATRO contenedores
 * gruesos del 9M83M (misil de 7,9 m, Ø 0,91 m en su contenedor según Almaz-Antey; 2 × 2) izados en vertical detrás, con
 * la antena del radar de iluminación 9S32 alzada en su mástil entre la cabina y el paquete. El cargador-lanzador 9A84M
 * comparte chasis. Cotas del mástil y de los contenedores en fotografía de desfile: estimadas (±10 %).
 */
const s300vm = () => {
  const g = new THREE.Group();
  orugas(g, {x: 1.32, ancho: 0.58, ruedas: Array.from({length: 7}, (_, i) => [-3.6 + i * 1.12, 0.4, 0.37] as [number, number, number]),
    motriz: [4.3, 0.78, 0.35], tensora: [-4.4, 0.68, 0.32], rodillos: [[-2.8, 1.18, 0.1], [-0.6, 1.2, 0.1], [1.6, 1.2, 0.1], [3.4, 1.18, 0.1]]});
  cascoOrugas(g, [[-4.75, 0.55], [4.4, 0.55], [4.95, 1.05], [4.95, 1.35], [-4.75, 1.35]], [[-4.95, 1.25], [4.75, 1.25], [4.98, 1.5],
    [4.3, 1.9], [-4.95, 1.9]], 2.2, 3.38, 4.95, 1.55);
  // Cabina blindada adelantada con sus tres ventanillas y escotillas en el techo.
  poner(g, perfil([[2.6, 1.9], [4.6, 1.9], [4.4, 2.65], [3.9, 2.95], [2.6, 2.95]], 3.2, 0.06, 1.3), camo(), 0, 0, 0);
  for (const x of [-1.0, 0, 1.0]) caja(g, vidrio(), 0.55, 0.03, 0.26, x, 4.55, 2.15);
  for (const x of [-0.8, 0.8]) cilindro(g, camo(), 0.3, 0.28, 0.08, x, 3.3, 2.95, 16);
  // Radar de iluminación 9S32: mástil abatible y antena plana redonda inclinada al cielo.
  const zc = 1.9;
  cajaS(g, camo(), 2.8, 1.6, 0.9, 0, 1.6, zc, 0, 0.1);
  cilindro(g, camo(), 0.22, 0.18, 1.5, 0, 1.4, zc + 0.9, 12);
  const r = new THREE.Group();
  r.position.set(0, 1.55, zc + 2.95);
  r.rotation.x = -0.45;
  g.add(r);
  caraRadar(r, 's300vm', 1.6, 1.6, '#7E8270', true);
  // Módulo de equipos y el grupo electrógeno a los costados; paquete de cuatro contenedores en vertical detrás.
  modulo(g, 2.9, 1.4, 1.0, 0, -0.1, zc);
  for (const s of [-1, 1]) cajaS(g, camo(), 0.3, 2.4, 0.4, s * 1.55, -2.6, zc, 0, 0.12);
  const b = paquete(g, {y: -4.6, z: zc + 0.2, ang: Math.PI / 2, cols: 2, filas: 2, L: 8.4, lado: 1.0, redondo: true, tapas: '#8E8A72'});
  izado(g, b, 0.8, -1.8, zc + 0.05, 2.6);
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * Pongae-5 (KN-06; Corea del Norte, desfile de octubre de 2010, pruebas 2017): lanzador de TRES contenedores redondos en
 * fila, izados en vertical sobre camión 6×6 de cabina adelantada (copia local del Tatra/Taebaeksan), con un aspecto muy
 * parecido al del S-300PS (KCNA / Wikipedia «KN-06»; Corea del Norte no publica cotas: el contenedor de ≈ 7 m × Ø ≈ 0,7 m
 * y el camión de ≈ 9,5 × 2,5 m están estimados sobre las fotos del desfile). Pintura: verde oliva norcoreano liso.
 */
const pongae5 = () => {
  const g = new THREE.Group();
  const zb = camion(g, 4.7, [3.3, -1.4, -2.8], 0.62, 2.5, {largo: 2.2, alto: 1.95, hMorro: 1.15, ret: 0.1, incl: 0.2, blindada: true});
  const zc = zb + 0.57;
  plataforma(g, 2.5, -4.6, 2.0, zb + 0.35);
  modulo(g, 2.3, 1.1, 1.15, 0, 1.35, zc);
  cajaS(g, camo(), 0.9, 0.7, 0.6, 0.6, 0.35, zc, 0, 0.12);
  const b = paquete(g, {y: -4.45, z: zc + 0.2, ang: Math.PI / 2, cols: 3, filas: 1, L: 7.0, lado: 0.72, redondo: true, tapas: '#8A8A70'});
  izado(g, b, 0.7, -1.3, zc + 0.05, 2.4);
  for (const s of [-1, 1]) for (const y of [-4.3, 0.2]) gato(g, s * 1.4, y, zb + 0.3, s * 0.15);
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * Siper Blok 1 (ROKETSAN / ASELSAN, defensa antiaérea de largo alcance turca, en servicio desde 2024): lanzador de cuatro
 * contenedores cuadrados (2 × 2) izados en vertical sobre camión 8×8 de cabina adelantada (ROKETSAN, IDEF 2023;
 * Wikipedia «Siper (missile)»). ROKETSAN no publica cotas del lanzador: contenedor de ≈ 7 m × 0,75 m de lado y camión de
 * ≈ 11 × 2,55 m estimados sobre las fotografías de la feria (±10 %). Pintura: verde OTAN turco con manchas.
 */
const siper = () => {
  const g = new THREE.Group();
  const zb = camion(g, 5.6, [4.25, 2.8, -1.9, -3.3], 0.64, 2.55, {largo: 2.4, alto: 2.0, hMorro: 1.15, ret: 0.25, incl: 0.35});
  const zc = zb + 0.57;
  plataforma(g, 2.55, -5.2, 2.85, zb + 0.35);
  modulo(g, 2.4, 1.3, 1.3, 0, 2.05, zc);
  modulo(g, 1.0, 1.5, 0.85, -0.7, -0.15, zc);
  const b = paquete(g, {y: -5.0, z: zc + 0.25, ang: Math.PI / 2, cols: 2, filas: 2, L: 7.0, lado: 0.78, tapas: '#9A9682'});
  izado(g, b, 0.6, -1.6, zc + 0.05, 2.3);
  for (const s of [-1, 1]) for (const y of [-4.8, 0.6]) gato(g, s * 1.42, y, zb + 0.3, s * 0.15);
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * Cada `crear(pais)` estrena sus materiales (se puede fundir una instancia sin tocar las demás). La pieza se construye
 * una vez por país y luego se clona (geometrías compartidas, materiales nuevos). La pintura es la del modelo para ese
 * país (`pinturas`) o, en los vehículos, el camuflaje terrestre de su ejército.
 */
const fabricar = (clave: string, origen: string, f: () => THREE.Group, pinturas?: Pinturas) => {
  const plantillas = new Map<string, THREE.Group>();
  return (pais?: string) => {
    const p = (pais ?? origen).toUpperCase();
    let pl = plantillas.get(p);
    if (!pl) {
      const antes = {mats, esquema, paisActual};
      mats = new Map();
      esquema = pinturas ? pinturas.paises?.[p] ?? pinturas.defecto : ESQUEMAS[p] ?? ESQUEMAS[origen] ?? OTAN;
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

const pieza = (clave: string, a: Omit<Arma, 'crear'>, f: () => THREE.Group, pinturas?: Pinturas): [string, Arma] =>
  [clave, {...a, crear: fabricar(clave, a.origen, f, pinturas), ...(a.tipo === 'helicoptero' || a.tipo === 'dron' ? {animar: (o: THREE.Object3D,
    t: number) => animarRotores(o, t)} : {})}];

const USUARIOS_MI17 = ['RUS', 'IND', 'CHN', 'PAK', 'IDN', 'VNM', 'EGY', 'KAZ', 'BLR', 'DZA', 'IRQ', 'MEX', 'PER'];
const USUARIOS_UH60 = ['USA', 'ISR', 'TUR', 'JPN', 'KOR', 'TWN', 'SAU', 'EGY', 'AUS', 'POL', 'BRA', 'COL', 'MEX', 'THA', 'SWE', 'ARE'];
const USUARIOS_AH64 = ['USA', 'ISR', 'GBR', 'JPN', 'KOR', 'IND', 'EGY', 'SAU', 'NLD', 'GRC', 'TWN', 'QAT', 'POL', 'ARE', 'KWT', 'MAR', 'AUS', 'IDN'];

/**
 * Helicópteros, drones y defensa antiaérea. `metros` = [largo, ancho, alto] del modelo tal como se construye (con los
 * rotores y las envergaduras; los vehículos, con lo izado donde la pieza lo muestra izado). Las cifras publicadas y lo
 * estimado, en el comentario de cada constructor.
 */
/**
 * Animación de rotores y hélices (Pieza3d.animar): gira cada pivote marcado con userData.rotor alrededor de su eje.
 * Sirve para cualquier pieza de este módulo; las que no tienen rotores no hacen nada.
 */
export const animarRotores = (o: THREE.Object3D, t: number) => {
  o.traverse((x) => {
    const r = x.userData.rotor as {vel: number; R?: number} | undefined;
    if (r && x.name === 'rotor') x.rotation.z = (t * velocidadRotor(r)) % (Math.PI * 2);
  });
};

export const ARMAS_AEREO_DEFENSA: Record<string, Arma> = Object.fromEntries([
  // Helicópteros
  pieza('ah-64e', {nombre: 'AH-64E Apache Guardian (helicóptero de ataque)', tipo: 'helicoptero', origen: 'USA', paises: USUARIOS_AH64,
    metros: [17.32, 14.63, 5.32]}, ah64, P_APACHE),
  pieza('ka-52', {nombre: 'Ka-52 Alligator (helicóptero de ataque)', tipo: 'helicoptero', origen: 'RUS', paises: ['RUS', 'EGY'],
    metros: [14.9, 14.5, 5.8]}, ka52, P_RUSO),
  pieza('mi-28nm', {nombre: 'Mi-28NM Havoc (helicóptero de ataque)', tipo: 'helicoptero', origen: 'RUS', paises: ['RUS', 'DZA', 'IRQ'],
    metros: [20.22, 17.2, 7.01]}, mi28, P_RUSO),
  pieza('mi-17', {nombre: 'Mi-17 / Mi-8 (helicóptero de transporte)', tipo: 'helicoptero', origen: 'RUS', paises: USUARIOS_MI17,
    metros: [23.49, 21.29, 6.55]}, mi17, P_RUSO),
  pieza('z-10', {nombre: 'Z-10 (helicóptero de ataque)', tipo: 'helicoptero', origen: 'CHN', paises: ['CHN', 'PAK'],
    metros: [15.58, 13, 5.35]}, z10, P_CHINA),
  pieza('z-20', {nombre: 'Z-20 (helicóptero utilitario)', tipo: 'helicoptero', origen: 'CHN', paises: ['CHN'],
    metros: [18.09, 16.36, 5.8]}, halcon('z20', 5, true), P_Z20),
  pieza('uh-60', {nombre: 'UH-60 Black Hawk (helicóptero utilitario)', tipo: 'helicoptero', origen: 'USA', paises: USUARIOS_UH60,
    metros: [18.05, 16.36, 5.8]}, halcon('uh60', 4, false), P_HALCON),
  pieza('ch-47', {nombre: 'CH-47F Chinook (helicóptero de carga)', tipo: 'helicoptero', origen: 'USA',
    paises: ['USA', 'GBR', 'AUS', 'JPN', 'KOR', 'IND', 'NLD', 'ESP', 'EGY', 'SAU', 'TUR', 'ITA', 'CAN', 'GRC'], metros: [30.49, 18.31, 6.4]}, ch47, P_CHINOOK),
  pieza('t129', {nombre: 'T129 ATAK (helicóptero de ataque)', tipo: 'helicoptero', origen: 'TUR', paises: ['TUR', 'PAK', 'PHL'],
    metros: [13.77, 11.9, 4.5]}, t129, P_T129),
  pieza('tiger', {nombre: 'Tiger (helicóptero de ataque)', tipo: 'helicoptero', origen: 'FRA', paises: ['FRA', 'DEU', 'ESP', 'AUS'],
    metros: [14.97, 13, 4.95]}, tiger, P_TIGER),
  pieza('lch-prachand', {nombre: 'LCH Prachand (helicóptero de ataque ligero)', tipo: 'helicoptero', origen: 'IND', paises: ['IND'],
    metros: [15.5, 13.3, 5.1]}, lch, P_LCH),
  // Drones
  pieza('bayraktar-tb2', {nombre: 'Bayraktar TB2 (dron armado)', tipo: 'dron', origen: 'TUR',
    paises: ['TUR', 'UKR', 'AZE', 'QAT', 'POL', 'MAR', 'PAK', 'ETH', 'NGA', 'KWT', 'IDN'], metros: [6.5, 12, 1.8]}, tb2, P_TB2),
  pieza('akinci', {nombre: 'Bayraktar Akıncı (dron de ataque pesado)', tipo: 'dron', origen: 'TUR', paises: ['TUR', 'PAK', 'AZE', 'SAU'],
    metros: [12.2, 20.03, 2.79]}, akinci, P_GRIS),
  pieza('wing-loong-2', {nombre: 'Wing Loong II (dron armado)', tipo: 'dron', origen: 'CHN', paises: ['CHN', 'ARE', 'SAU', 'EGY', 'PAK', 'NGA'],
    metros: [11.08, 20.33, 2.72]}, wingLoong2, P_CLARO),
  pieza('mq-9', {nombre: 'MQ-9A Reaper (dron armado)', tipo: 'dron', origen: 'USA',
    paises: ['USA', 'GBR', 'FRA', 'ITA', 'ESP', 'NLD', 'POL', 'BEL', 'TWN', 'IND', 'MAR', 'JPN'], metros: [11.22, 20, 3.06]}, mq9, P_REAPER),
  pieza('rq-4b', {nombre: 'RQ-4B Global Hawk (dron de reconocimiento estratégico)', tipo: 'dron', origen: 'USA', paises: ['USA', 'JPN', 'KOR'],
    metros: [14.46, 39.9, 3.7]}, rq4, P_HAWK),
  pieza('heron-1', {nombre: 'IAI Heron (dron MALE)', tipo: 'dron', origen: 'ISR', paises: ['ISR', 'IND', 'TUR', 'AZE', 'BRA', 'MAR', 'SGP', 'GRC', 'ECU'],
    metros: [8.71, 16.6, 2.27]}, heron1, P_CLARO),
  pieza('wing-loong-1', {nombre: 'Wing Loong I (dron armado)', tipo: 'dron', origen: 'CHN', paises: ['CHN', 'EGY', 'ARE', 'SAU', 'KAZ', 'UZB', 'NGA', 'PAK'],
    metros: [9.12, 14, 2]}, wingLoong1, P_CLARO),
  pieza('ch-5', {nombre: 'CH-5 Caihong (dron armado pesado)', tipo: 'dron', origen: 'CHN', paises: ['CHN', 'DZA'],
    metros: [11.23, 21, 2.99]}, ch5, P_CLARO),
  pieza('ch-4', {nombre: 'CH-4 Caihong (dron armado)', tipo: 'dron', origen: 'CHN', paises: ['CHN', 'IRQ', 'SAU', 'EGY', 'JOR', 'PAK', 'DZA'],
    metros: [8.55, 18, 2.3]}, ch4, P_CLARO),
  pieza('mohajer-6', {nombre: 'Mohajer-6 (dron armado)', tipo: 'dron', origen: 'IRN', paises: ['IRN', 'RUS', 'VEN', 'ETH', 'SDN'],
    metros: [5.71, 10, 1.84]}, mohajer6, P_GRIS),
  pieza('orlan-10', {nombre: 'Orlan-10 (dron de reconocimiento)', tipo: 'dron', origen: 'RUS', paises: ['RUS', 'BLR'],
    metros: [1.9, 3.1, 0.6]}, orlan10, P_ORLAN),
  pieza('lancet', {nombre: 'Lancet-3 (munición merodeadora)', tipo: 'dron', origen: 'RUS', paises: ['RUS'], metros: [1.76, 0.72, 0.72]}, lancet, P_LANCET),
  pieza('heron-tp', {nombre: 'Heron TP / Eitan (dron MALE)', tipo: 'dron', origen: 'ISR', paises: ['ISR', 'DEU', 'IND', 'GRC', 'MAR'],
    metros: [13.59, 26, 3.41]}, heronTp, P_CLARO),
  pieza('hermes-900', {nombre: 'Hermes 900 (dron MALE)', tipo: 'dron', origen: 'ISR',
    paises: ['ISR', 'CHE', 'BRA', 'CHL', 'COL', 'MEX', 'THA', 'AZE', 'PHL'], metros: [8.49, 15, 1.87]}, hermes900, P_CLARO),
  pieza('switchblade-600', {pintura: false, nombre: 'Switchblade 600 (munición merodeadora)', tipo: 'dron', origen: 'USA', paises: ['USA', 'UKR', 'TWN'],
    metros: [1.34, 1.04, 0.29]}, switchblade, P_SWITCH),
  pieza('sea-baby', {nombre: 'Sea Baby (dron naval)', tipo: 'buque', origen: 'UKR', paises: ['UKR'], metros: [6.2, 2.01, 1.99]}, seaBaby, P_SEABABY),
  // Defensa antiaérea
  pieza('pantsir-s1', {nombre: 'Pantsir-S1 (cañones y misiles antiaéreos)', tipo: 'defensa', origen: 'RUS',
    paises: ['RUS', 'ARE', 'SYR', 'DZA', 'IRQ', 'SRB'], metros: [10.75, 3.8, 5.27]}, pantsir),
  pieza('tor-m2', {nombre: 'Tor-M2 (defensa antiaérea de corto alcance)', tipo: 'defensa', origen: 'RUS', paises: ['RUS', 'BLR', 'EGY', 'IRN', 'CHN'],
    metros: [7.76, 3.52, 5.52]}, tor),
  pieza('buk-m2', {nombre: 'Buk-M2 (lanzador TELAR 9A317)', tipo: 'defensa', origen: 'RUS', paises: ['RUS', 'BLR', 'UKR', 'EGY', 'SYR', 'VNM', 'AZE'],
    metros: [8.96, 3.26, 5.24]}, buk),
  pieza('s-300vm', {nombre: 'S-300VM Antey-2500 (lanzador 9A83M)', tipo: 'defensa', origen: 'RUS', paises: ['RUS', 'EGY', 'VEN', 'BLR'],
    metros: [11.84, 3.4, 10.75]}, s300vm),
  pieza('pongae-5', {nombre: 'Pongae-5 / KN-06 (lanzador)', tipo: 'defensa', origen: 'PRK', paises: ['PRK'], metros: [10.29, 3.44, 8.74]}, pongae5),
  pieza('siper', {nombre: 'Siper Blok 1 (lanzador)', tipo: 'defensa', origen: 'TUR', paises: ['TUR'], metros: [12.58, 3.48, 8.81]}, siper),
  pieza('nasams', {nombre: 'NASAMS (lanzador)', tipo: 'defensa', origen: 'NOR',
    paises: ['NOR', 'USA', 'FIN', 'ESP', 'NLD', 'LTU', 'IDN', 'AUS', 'UKR', 'QAT', 'TWN', 'HUN', 'OMN', 'EGY'], metros: [8.99, 3.48, 5.28]}, nasams),
  pieza('iris-t-slm', {nombre: 'IRIS-T SLM (lanzador)', tipo: 'defensa', origen: 'DEU', paises: ['DEU', 'UKR', 'EGY', 'SVN', 'EST', 'LVA', 'CHE', 'AUT', 'BGR'],
    metros: [11.04, 3.48, 5.37]}, irisT),
  pieza('samp-t', {nombre: 'SAMP/T Mamba (lanzador)', tipo: 'defensa', origen: 'FRA', paises: ['FRA', 'ITA', 'UKR', 'SGP', 'DNK'],
    metros: [12.22, 3.48, 7.59]}, sampt),
  pieza('davids-sling', {nombre: 'Honda de David (lanzador)', tipo: 'defensa', origen: 'ISR', paises: ['ISR', 'FIN'], metros: [10.84, 3.48, 6.16]}, hondaDavid),
  pieza('bavar-373', {nombre: 'Bavar-373 (lanzador)', tipo: 'defensa', origen: 'IRN', paises: ['IRN'], metros: [13.02, 3.54, 9.21]}, bavar),
  pieza('khordad-15', {nombre: 'Khordad-15 (lanzador)', tipo: 'defensa', origen: 'IRN', paises: ['IRN'], metros: [10.45, 3.48, 6.69]}, khordad),
  pieza('km-sam', {nombre: 'KM-SAM Cheongung (lanzador)', tipo: 'defensa', origen: 'KOR', paises: ['KOR', 'ARE', 'SAU', 'IRQ'], metros: [11.54, 3.48, 6.69]}, kmsam),
  pieza('sky-bow-3', {nombre: 'Sky Bow III / Tien Kung III (lanzador)', tipo: 'defensa', origen: 'TWN', paises: ['TWN'], metros: [10.85, 3.48, 6.35]}, tienKung),
  pieza('akash', {nombre: 'Akash (lanzador)', tipo: 'defensa', origen: 'IND', paises: ['IND', 'ARM'], metros: [7.38, 3.41, 4.58]}, akash),
  pieza('hq-22', {nombre: 'HQ-22 (lanzador)', tipo: 'defensa', origen: 'CHN', paises: ['CHN', 'SRB'], metros: [13.8, 3.94, 8.62]}, hq22),
]);

/**
 * Herramientas de este módulo para src/armas-paises-huecos.ts: el mismo `pieza` (pintura por país y materiales nuevos
 * por instancia), los helicópteros en tándem, los drones MALE, rotores, hélices, camiones y paquetes de contenedores.
 */
export const KIT_AEREO = {pieza, fabricar, tandem, male, cuerpo, plano, cristalera, rotor, mastil, ruedaAero, pata, helice, bolaSensor, gondola,
  boca, insignias, normalizar, camion, paquete, izado, modulo, plataforma, gato, caraRadar, misilLigero, misilSam, canonMenton, pilon, cuchilla,
  camo, std, luz, vidrio, oscuro, acero, goma, caja, cajaS, cilindro, barra, V, tornoY, poner, memo, conAO, derivaSecs, seccionEn, perfil, calco,
  texBandera, liso, manchas, brazo, enBrazo, piston, contenedor, vigasErector, rueda};
export type PinturasAereo = Pinturas;
