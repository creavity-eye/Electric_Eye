// Arsenal por país · MISILES, LANZADORES Y DEFENSA ANTIAÉREA.
// Lanzadores autopropulsados (TEL), radares de tiro y misiles sueltos (para vuelos), todo procedural y en metros con
// las medidas públicas de cada sistema; donde no se publican, estimación a partir de fotografías (marcado «≈» en el
// comentario de la pieza). Ejes como src/modelos-reales.ts: x = derecha, y = adelante (morro/cabina), z = arriba.
// Cada pieza se normaliza a largo (eje y) = 1, con las medidas reales en userData.metros = [largo, ancho, alto]. Los
// vehículos apoyan en z = 0 con la planta centrada; los misiles se centran en el origen y llevan userData.vuela.
//
// Nivel de acabado = el de los vehículos civiles aprobados (src/modelos-civiles-ciudad.ts): cabinas y guardabarros
// por perfiles extruidos con bisel y normales suavizadas, ruedas de revolución con tacos en relieve y llanta con
// tuercas, contenedores y misiles de revolución con aros y costuras, barro y oclusión en el color de vértice. La
// pintura es el camuflaje del país (`crear(pais)`), proyectado en coordenadas del vehículo (la mancha no cambia de
// escala de una chapa a otra) con relieve de paneles y remaches. Insignias pequeñas y genéricas: banderita por
// colores en las puertas y, en los ejércitos que lo usan, número táctico. Sin logotipos ni marcas de fabricante.
//
// No se repiten piezas que ya existen: la Cúpula de Hierro (lanzador, radar y Tamir) está en src/modelos-nuevos.ts,
// y el misil de crucero genérico y el Shahed-136 en src/modelos-reales.ts.
import * as THREE from 'three';
import {fundirConRodaje} from './ruedas3d';
import {enConjunto, mergeGeometries, toCreasedNormals} from './fusion3d';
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
  // Siria: la bandera oficial desde 2025 (verde, blanco y negro con tres estrellas rojas).
  SYR: y_(fH('#007A3D', '#FFFFFF', '#000000'), (c, w, h) => {
    for (const k of [-1, 0, 1]) estrella(c, w / 2 + k * w * 0.16, h / 2, h * 0.12, '#CE1126');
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
const texMisil = (clave: string, L: number, base: string, bandas: Banda[], costuras: number[], bandera?: [string, number, number?, boolean?]) => {
  // La bandera pintada es la del país que lo usa (la pieza se construye por país); sin dibujo de esa bandera, la de origen.
  const operador = bandera ? (BANDERAS[paisActual] ? paisActual : bandera[0]) : '';
  return lienzo(`misil|${clave}|${operador}|${bandera?.[3] ? 'erguido' : ''}`, 512, 1024, (c, w, h) => {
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
      const [, y, radio, erguido] = bandera;
      const pais = operador;
      const r = radio ?? L / 26;
      const alto = Math.min(0.95, Math.max(0.16, r * 0.85));
      const pxLargo = ((alto * 1.5) / L) * h;
      const pxAlto = (alto / (2 * Math.PI * r)) * w;
      for (const u of [0.25, 0.75]) {
        c.save();
        c.translate(u * w, vy(y));
        // En la cara +x el giro de −90° deja la bandera derecha; en la −x (vista desde el otro lado) hace falta +90°.
        if (erguido) {
          // Misil que se muestra de pie en su lanzador: la bandera se lee con el misil vertical (franjas perpendiculares
          // al eje), derecha en las dos caras.
          const pxAncho = ((alto * 1.5) / (2 * Math.PI * r)) * w;
          const pxAlto2 = (alto / L) * h;
          if (u > 0.5) c.rotate(Math.PI);
          c.translate(-pxAncho / 2, -pxAlto2 / 2);
          (BANDERAS[pais] ?? fH('#555'))(c, pxAncho, pxAlto2);
          c.restore();
          continue;
        }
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

/**
 * 9M723 (Iskander-M): 7,3 m, Ø 0,92 m; ojiva ojival, cuerpo cilíndrico con el carenado del cono de cola y cuatro
 * aletas pequeñas con timones de chorro. Cola en y = 0.
 */
const misil9M723 = (g: THREE.Object3D) => {
  const L = 7.3;
  const r = 0.46;
  const t = texMisil('9m723', L, '#5E6A4C', [[4.95, 5.0, '#2B2E2A'], [0, 0.5, '#3D4535']], [1.6, 3.4, 5.0, 6.0]);
  tornoY(g, pinturaMisil(t), [[0, 0.36], [0.35, 0.44], [0.6, r], [4.9, r], ...ojiva(4.9, L, r)], 40);
  conducto(g, std('#4E5841', 0.55, 0.2), 0.7, 4.8, r);
  for (let k = 0; k < 4; k++) aleta(g, std('#4E5841', 0.55, 0.2), [[r - 0.02, 0.15], [0.92, 0.3], [0.92, 0.75], [r - 0.02, 1.25]], 0.05, Math.PI / 4 + k * Math.PI / 2);
  tobera(g, 0.24, 0.12);
};

/** Fateh-110: 8,86 m, Ø 0,61 m; ojiva cónica, cuatro canards en la sección de guía y cuatro aletas de cola en delta truncado. */
const misilFateh = (g: THREE.Object3D, bandera = true, erguido = false) => {
  const L = 8.86;
  const r = 0.305;
  const t = texMisil(erguido ? 'fateh-erguido' : 'fateh', L, '#C9C8BE', [[6.7, 8.86, '#3F4A3A'], [0, 0.35, '#4A4D49']], [2.6, 4.9, 6.7, 7.6], bandera ? ['IRN', 5.6, 0.305, erguido] : undefined);
  tornoY(g, pinturaMisil(t), [[0, 0.27], [0.25, r], [6.7, r], ...ojiva(6.7, L, r)], 32);
  conducto(g, std('#8E8F88', 0.5, 0.2), 1.3, 6.6, r, Math.PI / 2, 0.06);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2;
    aleta(g, std('#55594F', 0.5, 0.2), [[r - 0.02, 0.1], [0.78, 0.25], [0.78, 0.55], [r - 0.02, 1.2]], 0.04, a);
    aleta(g, std('#55594F', 0.5, 0.2), [[r - 0.02, 6.95], [0.47, 7.05], [0.47, 7.2], [r - 0.02, 7.4]], 0.03, a);
  }
  tobera(g, 0.2, 0.12);
};

/**
 * Shahab-3: 16 m, Ø 1,25–1,32 m (derivado del Nodong); ojiva cónica, cuerpo de propulsante líquido con la junta de la
 * cabeza y cuatro aletas trapezoidales en la cola.
 */
const misilShahab = (g: THREE.Object3D) => {
  const L = 16;
  const r = 0.63;
  const t = texMisil('shahab3', L, '#C4C2B3', [[12.2, 12.4, '#2A2D2A'], [13.4, 16, '#3E4838'], [0, 1.2, '#585D53']], [1.2, 5.5, 9.4, 12.3, 13.4], ['IRN', 10.5, 0.63, true]);
  tornoY(g, pinturaMisil(t), [[0, 0.56], [0.3, r], [12.3, r], ...ojiva(12.3, L, r, 14)], 40);
  conducto(g, std('#8E8F88', 0.5, 0.2), 2.4, 12.2, r, Math.PI / 2, 0.1);
  for (let k = 0; k < 4; k++) aleta(g, std('#5B6056', 0.5, 0.2), [[r - 0.03, 0.05], [1.5, 0.1], [1.5, 0.75], [r - 0.03, 2.3]], 0.07, k * Math.PI / 2);
  tobera(g, 0.42, 0.25);
};

/**
 * Hwasong-17: ≈ 24–25 m, Ø ≈ 2,4–2,5 m (estimaciones por fotografía del desfile de 2020 y del lanzamiento de 2022).
 * Dos etapas, la primera con cuatro motores (cuatro toberas), cabeza ojival larga; gris oscuro con la bandera pintada.
 */
const misilHwasong17 = (g: THREE.Object3D) => {
  const L = 24.4;
  const r = 1.24;
  const t = texMisil('hwasong17', L, '#3E4245', [[0, 0.6, '#2B2D2F'], [14.6, 14.9, '#D9D6CB'], [20.8, 21.0, '#D9D6CB']], [0.6, 6.0, 11.2, 14.75, 18.0, 20.9], ['PRK', 9.0, 1.24]);
  tornoY(g, pinturaMisil(t), [[0, 1.12], [0.3, r], [14.7, r], [14.8, 1.2], [20.9, 1.2], ...ojiva(20.9, L, 1.2, 16)], 48);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2;
    tobera(g, 0.36, 0.45, Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62);
  }
  // Canalizaciones exteriores a lo largo de la primera etapa.
  for (const s of [-1, 1]) poner(g, geoCilY(0.07, 13.5, 8), std('#35383B', 0.5, 0.3), s * r * 0.98, 7.4, r * 0.18);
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
    // El conjunto (enConjunto) viaja en la geometría para que el visor de Objetos lo recupere tras fundir.
    if (m.userData.conjunto) x.userData.conjunto = m.userData.conjunto;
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

// ── Defensa antiaérea rusa y china ───────────────────────────────────────────────

type Vertical = {yP: number; zP: number; r: number; L: number; cols: number[]; filas: number[]; aros?: number};
/**
 * Paquete de contenedores de lanzamiento vertical (S-400, HQ-9): izado a 90° sobre el pivote trasero, de modo que los
 * tubos quedan de pie detrás del vehículo; vigas del erector, abrazaderas, pistones y placa de apoyo.
 */
const paqueteVertical = (g: THREE.Object3D, v: Vertical, zCubierta: number) => {
  const b = brazo(g, v.yP, v.zP, Math.PI / 2);
  const m = pinturaContenedor();
  const zMax = Math.max(...v.filas) + v.r * 1.1;
  const xMax = Math.max(...v.cols.map(Math.abs)) + v.r * 1.1;
  vigasErector(b, v.L + 0.3, xMax - 0.1, 0, 0.24);
  for (const x of v.cols) for (const z of v.filas) contenedor(b, m, v.r, v.L, v.aros ?? 4, x, z, 16);
  // Abrazaderas del paquete: marcos de pletina alrededor de los tubos.
  for (const y of [v.L * 0.18, v.L * 0.5, v.L * 0.82]) {
    caja(b, camo(), xMax * 2, 0.16, 0.08, 0, y, zMax);
    for (const s of [-1, 1]) caja(b, camo(), 0.08, 0.16, zMax - 0.1, s * xMax, y, 0.1);
  }
  // Pistones de izado (dos), anclados en la cubierta.
  for (const s of [-1, 1]) piston(g, V(s * (xMax - 0.15), v.yP + 3.2, zCubierta + 0.15), enBrazo(b, s * (xMax - 0.15), 3.0, 0.12), 0.11);
  // Placa de apoyo y cables al pie de los tubos.
  cajaS(g, camo(), xMax * 2 + 0.4, 0.5, 0.45, 0, v.yP - 0.1, v.zP - 0.45, 0.8, 0.15);
  for (const x of v.cols) barra(g, oscuro(), V(x * 0.8, v.yP + 0.4, zCubierta + 0.05), V(x, v.yP - 0.3, v.zP + 0.35), 0.03, 6);
  return b;
};

/**
 * S-400 «Triumf»: lanzador 5P85SM2-01 sobre MAZ-543M (8×8). Chasis de 11,65 × 3,05 m con las cabinas partidas a ambos
 * lados del motor y ejes a 2,2 + 3,3 + 2,2 m; ruedas 1500×600-635 (Ø 1,5 m). Cuatro contenedores 48N6/40N6 de ≈ 7,5 m ×
 * Ø ≈ 0,6 m en paquete 2×2, izados en vertical detrás del vehículo, con los cuatro gatos apoyados. Cotas del módulo de
 * equipos y del erector: estimadas por fotografía.
 */
const s400 = () => {
  const g = new THREE.Group();
  const R = 0.76;
  const ejes = [4.25, 2.05, -1.25, -3.45];
  bastidor(g, -5.85, 5.4, 0.95, 0.55);
  tren(g, {ejes, R, ar: 0.6, via: 1.2}, ejes);
  for (const s of [-1, 1]) cabina(g, {x: s * 1.0, yF: 5.85, largo: 2.45, ancho: 1.05, z0: 1.0, alto: 1.95, hMorro: 0.78, ret: 0.12,
    incl: 0.42, panos: 1, arco: [4.25, R, R + 0.1], rejilla: false});
  // Motor entre las cabinas: capó con rejilla y parachoques central.
  cajaS(g, camo(), 0.9, 2.3, 1.05, 0, 4.7, 1.15, 1.6, 0.12);
  caja(g, rejilla(), 0.7, 0.04, 0.6, 0, 5.86, 1.3);
  cajaS(g, oscuro(), 0.95, 0.3, 0.32, 0, 5.92, 0.88, 1.0, 0.2);
  // Plataforma, módulo de equipos tras las cabinas, cofres entre ejes.
  plataforma(g, 3.0, -5.9, 3.35, 1.42);
  modulo(g, 2.8, 1.8, 1.2, 0, 2.35, 1.64);
  cilindro(g, oscuro(), 0.2, 0.2, 0.35, 0.9, 2.0, 2.84, 12);
  for (const s of [-1, 1]) {
    cajaS(g, camo(), 0.4, 1.7, 0.5, s * 1.25, 0.4, 0.9, 1.2, 0.15);
    poner(g, geoCilY(0.25, 1.4, 16), camo(), s * 1.22, -2.35, 1.12);
  }
  paqueteVertical(g, {yP: -5.85, zP: 1.3, r: 0.3, L: 7.5, cols: [-0.34, 0.34], filas: [0.56, 1.24], aros: 4}, 1.64);
  for (const s of [-1, 1]) {
    gato(g, s * 1.62, -5.5, 1.45, s * 0.3);
    gato(g, s * 1.62, 0.6, 1.45, s * 0.3);
  }
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * S-300PS / PMU «Favorit» (SA-10B Grumble): lanzador 5P85S sobre el mismo MAZ-543M (8×8, 11,65 × 3,05 m, ruedas de
 * Ø 1,5 m). Lo que lo distingue del 5P85SM2 del S-400: cuatro contenedores 5P85 más finos y cortos (≈ 7,0 m × Ø ≈ 0,53 m
 * para el 5V55) con los aros de refuerzo muy marcados, y la cabina de control F2K con su generador detrás de las cabinas
 * del camión (el 5P85S es el lanzador «jefe» de la batería). Fuentes visuales libres: Wikimedia Commons (categorías
 * «S-300PS» y «5P85S», desfiles de Kiev y museos). Cotas de la cabina y del erector: estimadas por fotografía.
 */
const s300 = () => {
  const g = new THREE.Group();
  const R = 0.76;
  const ejes = [4.25, 2.05, -1.25, -3.45];
  bastidor(g, -5.85, 5.4, 0.95, 0.55);
  tren(g, {ejes, R, ar: 0.6, via: 1.2}, ejes);
  for (const s of [-1, 1]) cabina(g, {x: s * 1.0, yF: 5.85, largo: 2.45, ancho: 1.05, z0: 1.0, alto: 1.95, hMorro: 0.78, ret: 0.12,
    incl: 0.42, panos: 1, arco: [4.25, R, R + 0.1], rejilla: false});
  cajaS(g, camo(), 0.9, 2.3, 1.05, 0, 4.7, 1.15, 1.6, 0.12);
  caja(g, rejilla(), 0.7, 0.04, 0.6, 0, 5.86, 1.3);
  cajaS(g, oscuro(), 0.95, 0.3, 0.32, 0, 5.92, 0.88, 1.0, 0.2);
  plataforma(g, 3.0, -5.9, 3.35, 1.42);
  // Cabina de control F2K: más alta y larga que el módulo del S-400, con el generador y su escape delante.
  modulo(g, 2.9, 2.3, 1.45, 0, 1.9, 1.64);
  cajaS(g, camo(), 1.2, 0.7, 0.75, 0.75, 3.35, 1.64, 1.0, 0.12);
  cilindro(g, oscuro(), 0.09, 0.09, 0.6, 1.2, 3.4, 2.7, 10);
  for (const s of [-1, 1]) {
    cajaS(g, camo(), 0.4, 1.4, 0.5, s * 1.25, -0.2, 0.9, 1.2, 0.15);
    poner(g, geoCilY(0.25, 1.4, 16), camo(), s * 1.22, -2.35, 1.12);
  }
  paqueteVertical(g, {yP: -5.85, zP: 1.3, r: 0.27, L: 7.0, cols: [-0.31, 0.31], filas: [0.53, 1.15], aros: 7}, 1.64);
  for (const s of [-1, 1]) {
    gato(g, s * 1.62, -5.5, 1.45, s * 0.3);
    gato(g, s * 1.62, 0.6, 1.45, s * 0.3);
  }
  return normalizar(g, {tipo: 'defensa'});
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

/**
 * 92N6E «Grave Stone», radar de tiro del S-400, sobre MZKT-7930 (8×8, ≈ 12,7 × 3,07 m): cabina ancha de una pieza,
 * cabina de operadores y antena plana de barrido electrónico (≈ 3,4 × 2,8 m) izada sobre su torreta giratoria. Cotas
 * de la antena y del mástil: estimadas por fotografía.
 */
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
const radar92n6 = () => {
  const g = new THREE.Group();
  mzkt7930(g);
  plataforma(g, 3.0, -6.25, 3.4, 1.4);
  modulo(g, 2.9, 4.6, 2.0, 0, 0.95, 1.62);
  cajaS(g, camo(), 2.95, 0.12, 0.15, 0, 0.95, 3.62, 0, 0.2);
  for (const s of [-1, 1]) {
    cajaS(g, camo(), 0.4, 1.4, 0.5, s * 1.25, 0.9, 0.9, 1.2, 0.15);
    gato(g, s * 1.62, -5.8, 1.45, s * 0.3);
    gato(g, s * 1.62, 1.1, 1.45, s * 0.3);
  }
  // Torreta, mástil y antena (mira hacia atrás y algo a la izquierda, inclinada 18°).
  const t = new THREE.Group();
  t.position.set(0, -4.2, 1.62);
  t.rotation.z = -Math.PI / 2 - 0.35;
  g.add(t);
  cilindro(t, camo(), 1.2, 1.1, 0.5, 0, 0, 0, 28);
  cajaS(t, camo(), 1.0, 1.0, 2.3, 0, 0, 0.5, 0, 0.1);
  const a = new THREE.Group();
  a.position.set(0, 0.55, 3.9);
  a.rotation.x = 0.32;
  t.add(a);
  const cara = texCaraRadar('92n6', '#8E9078', (c, w, h) => rejillaElementos(c, 30, 30, w - 60, h - 60, 14));
  cajaS(a, camo(), 3.4, 0.55, 2.8, 0, 0, -1.4, 0, 0.05);
  calco(a, cara, 3.25, 2.65, 0, 0.28, 0, '+y');
  // Nervios y armarios en la trasera de la antena.
  for (const x of [-1.1, 0, 1.1]) cajaS(a, camo(), 0.18, 0.35, 2.6, x, -0.42, -1.3, 0, 0.2);
  modulo(a, 1.2, 0.5, 1.0, 0, -0.8, -0.6);
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * HQ-9 (HHQ-9 terrestre): lanzador TEL sobre Taian TAS5501 (8×8, ≈ 13 × 3,1 m), cabina avanzada de una pieza y cuatro
 * contenedores redondos de ≈ 7 m × Ø ≈ 0,7 m izados en vertical. Cotas estimadas por fotografías de desfiles.
 */
const hq9 = () => {
  const g = new THREE.Group();
  const R = 0.7;
  const ejes = [4.45, 2.95, -1.05, -2.55];
  bastidor(g, -6.0, 6.0, 0.9, 0.55);
  tren(g, {ejes, R, ar: 0.52, via: 1.2}, [4.45, -1.05, -2.55]);
  cabina(g, {yF: 6.35, largo: 2.6, ancho: 3.0, z0: 1.05, alto: 1.8, hMorro: 0.95, ret: 0.4, incl: 0.55, panos: 2, filas: 1,
    arco: [4.45, R, R + 0.1]});
  plataforma(g, 3.0, -6.0, 3.6, 1.38);
  modulo(g, 2.9, 1.9, 1.55, 0, 2.6, 1.6);
  caja(g, rejilla(), 1.2, 0.03, 0.6, 0, 3.56, 2.3);
  for (const s of [-1, 1]) {
    cajaS(g, camo(), 0.4, 1.9, 0.48, s * 1.28, 0.95, 0.88, 1.2, 0.15);
    gato(g, s * 1.62, -5.6, 1.42, s * 0.3);
    gato(g, s * 1.62, 1.6, 1.42, s * 0.3);
  }
  paqueteVertical(g, {yP: -5.95, zP: 1.3, r: 0.35, L: 7.0, cols: [-0.4, 0.4], filas: [0.62, 1.42], aros: 3}, 1.6);
  return normalizar(g, {tipo: 'defensa'});
};

// ── Defensa antiaérea de EE. UU. e Israel ────────────────────────────────────────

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

/**
 * Patriot PAC-3: estación de lanzamiento M903 sobre semirremolque M860 enganchado a la tractora M983 HEMTT
 * (≈ 17 m en conjunto). Cuatro contenedores de PAC-3 (cuatro misiles cada uno) apilados 2×2, elevados a 38° sobre la
 * torreta de orientación (hacia la cabeza del remolque), con el grupo electrógeno en la cabeza del remolque. Cotas del lanzador: estimadas.
 */
const patriot = () => {
  const g = new THREE.Group();
  enConjunto(g, 'M983 HEMTT tractor', () => hemtt(g, 8.5, [7.35, 5.85, 2.05, 0.6], 1.3));
  const z = 1.62;
  enConjunto(g, 'M860 semi-trailer', () => semirremolque(g, {yF: 2.7, yR: -9.0, z, ejes: [-6.6, -7.9], R: 0.55, ancho: 2.44}));
  enConjunto(g, 'Launcher generator set (15 kW)', () => modulo(g, 2.2, 1.5, 1.2, 0, 1.6, z + 0.18));
  // Torreta y lanzador: pivote en la cola, las bocas arriba y hacia la cabeza del remolque.
  const t = new THREE.Group();
  t.position.set(0, -6.2, z + 0.18);
  g.add(t);
  enConjunto(g, 'Launcher turntable', () => {
    cilindro(t, camo(), 1.1, 1.0, 0.3, 0, 0, 0, 28);
    cajaS(t, camo(), 2.3, 3.6, 0.45, 0, 0.4, 0.3, 0, 0.1);
  });
  const b = enConjunto(g, 'Elevation beams and rams', () => brazo(t, -1.6, 0.95, 0.66));
  const m = pinturaContenedor();
  const bocas = texBocas(2, 2, '#8B8670');
  enConjunto(g, 'PAC-3 missile canisters (4 × 4 missiles)', () => {
    for (const x of [-0.56, 0.56]) for (const zz of [0.08, 1.12]) {
      cajaS(b, m, 1.08, 5.6, 1.0, x, 2.8, zz, 0, 0.05);
      calco(b, bocas, 0.98, 0.9, x, 5.605, zz + 0.5, '+y');
      for (const y of [0.6, 2.8, 5.0]) caja(b, camo(), 1.12, 0.12, 1.04, x, y, zz - 0.02);
    }
  });
  enConjunto(g, 'Elevation beams and rams', () => {
    vigasErector(b, 5.4, 0.85, -0.2, 0.25);
    for (const s of [-1, 1]) piston(t, V(s * 0.9, 1.6, 0.75), enBrazo(b, s * 0.9, 2.6, -0.1), 0.1);
  });
  enConjunto(g, 'Outrigger jacks', () => {
    for (const s of [-1, 1]) {
      gato(g, s * 1.45, -8.4, z - 0.05, s * 0.2);
      gato(g, s * 1.45, -1.0, z - 0.05, s * 0.2);
    }
  });
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * AN/MPQ-65, radar del Patriot: grupo de antena en el semirremolque M860 tras la M983. Cara de ≈ 2,9 × 3,5 m con la
 * antena principal (Ø 2,44 m, 5161 elementos), la de IFF y los canceladores de lóbulos laterales, inclinada 22,5°.
 */
const radarPatriot = () => {
  const g = new THREE.Group();
  enConjunto(g, 'M983 HEMTT tractor', () => hemtt(g, 8.5, [7.35, 5.85, 2.05, 0.6], 1.3));
  const z = 1.62;
  enConjunto(g, 'M860 semi-trailer', () => semirremolque(g, {yF: 2.7, yR: -7.4, z, ejes: [-5.2, -6.5], R: 0.55, ancho: 2.44}));
  enConjunto(g, 'Equipment shelter', () => modulo(g, 2.3, 3.6, 1.8, 0, 0.6, z + 0.18));
  const a = new THREE.Group();
  a.position.set(0, -5.4, z + 0.18);
  a.rotation.z = -Math.PI / 2 - 0.25;
  g.add(a);
  enConjunto(g, 'Antenna pedestal', () => cajaS(a, camo(), 2.3, 2.6, 0.6, 0, 0.3, 0, 0, 0.1));
  const p = new THREE.Group();
  p.position.set(0, 0.9, 0.6);
  p.rotation.x = 0.39;
  a.add(p);
  enConjunto(g, 'AN/MPQ-65 antenna array (main, IFF and sidelobe cancellers)', () => {
    cajaS(p, camo(), 2.9, 0.7, 3.5, 0, 0, 0, 0, 0.05);
    const cara = texCaraRadar('mpq65', '#A79C80', (c, w, h) => {
      const cx = w / 2;
      const cy = h * 0.44;
      const r = w * 0.4;
      circulo(c, cx, cy, r + 6, 'rgba(0,0,0,0.25)');
      circulo(c, cx, cy, r, '#B5AB8E');
      rejillaElementos(c, cx - r, cy - r, 2 * r, 2 * r, 9, (x, y) => Math.hypot(x - cx, y - cy) < r - 6);
      // IFF y canceladores (rectángulos y círculos pequeños bajo la principal).
      c.fillStyle = '#968C72';
      c.fillRect(w * 0.12, h * 0.86, w * 0.76, h * 0.07);
      for (const x of [0.12, 0.88]) circulo(c, w * x, h * 0.1, w * 0.05, '#968C72');
    });
    calco(p, cara, 2.8, 3.4, 0, 0.36, 1.75, '+y');
    for (const x of [-1, 1]) cajaS(p, camo(), 0.25, 0.4, 3.3, x * 1.05, -0.5, 0.1, 0, 0.2);
  });
  enConjunto(g, 'Outrigger jacks', () => {
    for (const s of [-1, 1]) {
      gato(g, s * 1.45, -6.9, z - 0.05, s * 0.2);
      gato(g, s * 1.45, -0.5, z - 0.05, s * 0.2);
    }
  });
  return normalizar(g, {tipo: 'defensa'});
};

/**
 * THAAD: lanzador sobre M1120 HEMTT LHS (8×8). ≈ 12 × 3,25 m (cifras del fabricante para el lanzador); paquete de ocho
 * contenedores (2 × 4) elevado sobre el pivote trasero, con el armario de control tras la cabina y gatos traseros.
 */
const thaad = () => {
  const g = new THREE.Group();
  const zb = hemtt(g, 6.0, [4.85, 3.35, -2.55, -4.05]);
  plataforma(g, 2.5, -6.0, 2.9, zb + 0.35);
  modulo(g, 2.4, 1.3, 1.25, 0, 2.15, zb + 0.55);
  for (const s of [-1, 1]) cajaS(g, camo(), 0.35, 2.3, 0.5, s * 1.1, 0.4, 0.75, 1.2, 0.15);
  const t = new THREE.Group();
  t.position.set(0, -5.7, zb + 0.55);
  g.add(t);
  const b = brazo(t, 0, 0.3, 0.92);
  const m = pinturaContenedor();
  cajaS(b, m, 2.7, 6.6, 1.4, 0, 3.3, 0.15, 0, 0.04);
  calco(b, texBocas(4, 2, '#8E8A76'), 2.6, 1.3, 0, 6.605, 0.85, '+y');
  for (const y of [0.4, 2.2, 4.2, 6.2]) caja(b, camo(), 2.78, 0.14, 1.48, 0, y, 0.11);
  for (const s of [-1, 1]) caja(b, oscuro(), 0.03, 6.0, 0.05, s * 1.36, 3.3, 0.9);
  vigasErector(b, 6.4, 1.0, -0.12, 0.27);
  for (const s of [-1, 1]) piston(t, V(s * 1.0, 3.6, 0.1), enBrazo(b, s * 1.0, 2.8, -0.05), 0.12);
  for (const s of [-1, 1]) gato(g, s * 1.3, -5.4, zb + 0.45, s * 0.1);
  return normalizar(g, {tipo: 'defensa'});
};

/** Camión táctico de cabina adelantada de 6×6 (Irán, Israel): cabina plana alta, parabrisas de dos hojas y visera. */
const camionCabover = (g: THREE.Object3D, yF: number, ejes: number[], yQuinta?: number) => {
  const zb = tractora(g, {yF, ejes, R: 0.56, ar: 0.4, via: 0.98, ancho: 2.5, yQuinta,
    cab: {largo: 2.05, alto: 1.95, hMorro: 1.0, ret: 0.06, incl: 0.14, panos: 2}});
  cajaS(g, camo(), 2.4, 0.3, 0.06, 0, yF - 0.15, zb + 2.08, 0, 0.3);
  return zb;
};

/**
 * Arrow 3 (Hetz 3): lanzador remolcado de seis contenedores (2 × 3) de ≈ 7 m × Ø ≈ 0,9 m (estimados), izado casi
 * vertical sobre el pivote trasero; tractora 6×6 de cabina adelantada. Las cotas del sistema no se publican.
 */
const arrow3 = () => {
  const g = new THREE.Group();
  camionCabover(g, 8.4, [7.2, 3.6, 2.25], 2.9);
  const z = 1.6;
  semirremolque(g, {yF: 4.0, yR: -7.4, z, ejes: [-4.6, -5.9], R: 0.56, ancho: 2.5});
  modulo(g, 2.3, 1.6, 1.3, 0, 2.9, z + 0.18);
  const b = brazo(g, -7.2, z + 0.4, 1.38);
  const m = pinturaContenedor();
  for (const x of [-0.95, 0, 0.95]) for (const zz of [0.6, 1.55]) contenedor(b, m, 0.44, 7.0, 3, x, zz, 16);
  for (const y of [0.9, 3.5, 6.1]) {
    caja(b, camo(), 3.0, 0.16, 0.1, 0, y, 2.06);
    for (const s of [-1, 1]) caja(b, camo(), 0.1, 0.16, 1.95, s * 1.45, y, 0.12);
  }
  vigasErector(b, 7.2, 1.2, 0, 0.24);
  for (const s of [-1, 1]) piston(g, V(s * 1.0, -3.2, z + 0.2), enBrazo(b, s * 1.0, 3.2, 0.1), 0.12);
  cajaS(g, camo(), 2.6, 0.5, 0.4, 0, -7.25, z - 0.35, 0.8, 0.15);
  for (const s of [-1, 1]) {
    gato(g, s * 1.5, -6.8, z - 0.05, s * 0.25);
    gato(g, s * 1.5, 0.5, z - 0.05, s * 0.25);
  }
  return normalizar(g, {tipo: 'defensa'});
};

// ── Lanzadores de misiles balísticos y cohetes ───────────────────────────────────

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

/**
 * Iskander-M: lanzador 9P78-1 sobre MZKT-7930 (8×8): 13,07 × 3,07 × 3,3 m en marcha. Dos misiles 9M723 en el
 * compartimento de carga con las tapas abiertas: uno izado en vertical detrás del vehículo y el otro en su cuna.
 */
const iskander = () => {
  const g = new THREE.Group();
  mzkt7930(g);
  plataforma(g, 3.0, -6.25, 3.4, 1.4);
  modulo(g, 2.9, 1.5, 1.3, 0, 2.6, 1.62);
  // Compartimento de los misiles: costados bajos, mamparo y las dos tapas abiertas hacia fuera.
  for (const s of [-1, 1]) {
    cajaS(g, camo(), 0.12, 7.6, 0.75, s * 1.42, -2.35, 1.62, 0, 0.2);
    const tapa = new THREE.Group();
    tapa.position.set(s * 1.46, -2.35, 2.37);
    tapa.rotation.y = s * -1.95;
    g.add(tapa);
    cajaS(tapa, camo(), 1.3, 7.5, 0.08, s * 0.65, 0, 0, 0, 0.3);
    for (const y of [-3, -1, 1, 3]) caja(tapa, camo(), 1.25, 0.08, 0.1, s * 0.65, y, 0.06);
  }
  cajaS(g, camo(), 2.9, 0.15, 0.9, 0, 1.75, 1.62, 0, 0.1);
  // Misil en su cuna (izquierda) y misil izado (derecha) con su brazo.
  const cuna = brazo(g, -6.0, 2.25, 0);
  cuna.position.x = -0.65;
  for (const y of [1.2, 4.2]) abrazadera(cuna, 0.47, y);
  misil9M723(cuna);
  const b = brazo(g, -6.05, 1.75, Math.PI / 2);
  b.position.x = 0.65;
  b.updateMatrix();
  const m = new THREE.Group();
  m.position.z = 0.62;
  b.add(m);
  misil9M723(m);
  cajaS(b, camo(), 0.4, 6.4, 0.3, 0, 3.4, 0, 0, 0.2);
  for (const y of [1.2, 4.2]) {
    const a = abrazadera(b, 0.47, y);
    a.position.z = 0.62;
    a.rotation.y = Math.PI;
  }
  for (const s of [-0.12, 0.12]) piston(g, V(0.65 + s, -1.8, 1.72), enBrazo(b, s, 2.6, 0.15), 0.1);
  cajaS(g, camo(), 1.0, 0.5, 0.45, 0.65, -6.1, 1.2, 0.8, 0.15);
  for (const s of [-1, 1]) {
    gato(g, s * 1.62, -5.75, 1.45, s * 0.3);
    gato(g, s * 1.62, 1.2, 1.45, s * 0.3);
  }
  return normalizar(g, {tipo: 'lanzador'});
};

/**
 * DF-41 (CSS-20): TEL de 16×16 (HTF5980, ocho ejes) con el contenedor de ≈ 21 m × Ø ≈ 2,25 m en posición de marcha;
 * cabina ancha de cuatro puertas, cofres laterales y brazos del erector plegados. ≈ 22 × 3,4 × 4,4 m (estimado).
 */
const df41 = () => {
  const g = new THREE.Group();
  const R = 0.72;
  const ejes = [9.3, 7.75, 4.55, 3.0, -1.6, -3.15, -6.35, -7.9];
  bastidor(g, -10.9, 10.2, 0.92, 0.6);
  tren(g, {ejes, R, ar: 0.58, via: 1.36, lados: 18}, [9.3]);
  cabina(g, {yF: 11.0, largo: 3.6, ancho: 3.3, z0: 1.05, alto: 1.95, hMorro: 0.9, ret: 0.35, incl: 0.5, panos: 2, filas: 2,
    arco: [9.3, R, R + 0.1]});
  plataforma(g, 3.1, -10.9, 7.3, 1.45, 0.2);
  // Cofres laterales entre grupos de ejes y depósitos.
  for (const s of [-1, 1]) {
    modulo(g, 0.55, 1.9, 0.9, s * 1.35, 1.0, 1.66);
    modulo(g, 0.55, 2.1, 0.9, s * 1.35, -4.75, 1.66);
    poner(g, geoCilY(0.28, 1.5, 16), camo(), s * 1.3, 6.15, 1.1);
  }
  modulo(g, 3.0, 1.3, 1.45, 0, 6.6, 1.65);
  // Contenedor tumbado sobre cunas, con el erector plegado debajo.
  const b = brazo(g, -11.3, 3.1, 0);
  contenedor(b, pinturaContenedor(), 1.12, 20.3, 6, 0, 0, 28);
  for (const y of [2.5, 9.5, 16.5]) {
    const a = abrazadera(b, 1.18, y, 0.35);
    a.rotation.y = 0;
  }
  for (const s of [-1, 1]) {
    cajaS(g, camo(), 0.35, 17.5, 0.42, s * 0.75, -2.2, 1.66, 0, 0.15);
    piston(g, V(s * 0.75, 4.6, 2.0), V(s * 0.75, -1.5, 2.1), 0.2);
  }
  for (const y of [-9.0, -2.0, 4.6]) cajaS(g, camo(), 2.3, 0.45, 0.4, 0, y, 1.66, 0, 0.15);
  return normalizar(g, {tipo: 'lanzador'});
};

/**
 * Hwasong-17: TEL de 11 ejes (22 ruedas), el mayor lanzador móvil conocido: ≈ 26 × 3,6 m (estimado por fotografía del
 * desfile de octubre de 2020), con el misil de ≈ 24,4 m tumbado en su cuna y la cola sobresaliendo por detrás.
 */
const hwasong17Tel = () => {
  const g = new THREE.Group();
  const R = 0.72;
  const ejes = [11.9, 10.3, 7.0, 5.4, 3.8, -0.6, -2.2, -3.8, -8.3, -9.9, -11.5];
  bastidor(g, -12.7, 13.0, 0.92, 0.6);
  tren(g, {ejes, R, ar: 0.6, via: 1.48, lados: 18}, [11.9]);
  cabina(g, {yF: 13.6, largo: 3.4, ancho: 3.55, z0: 1.05, alto: 2.05, hMorro: 1.0, ret: 0.3, incl: 0.55, panos: 2, filas: 2,
    arco: [11.9, R, R + 0.1]});
  plataforma(g, 3.4, -12.7, 10.0, 1.48, 0.2);
  for (const s of [-1, 1]) {
    modulo(g, 0.55, 2.0, 0.9, s * 1.45, 8.65, 1.7);
    modulo(g, 0.55, 2.5, 0.9, s * 1.45, 1.6, 1.7);
    modulo(g, 0.55, 3.0, 0.9, s * 1.45, -6.05, 1.7);
  }
  modulo(g, 3.3, 1.1, 1.3, 0, 9.4, 1.68);
  // Cuna del erector y misil (la cola sobresale ≈ 1,7 m).
  const b = brazo(g, -14.4, 3.05, 0);
  misilHwasong17(b);
  for (const y of [1.6, 7.5, 13.0, 18.0]) abrazadera(b, 1.25, y, 0.4);
  for (const s of [-1, 1]) {
    cajaS(g, camo(), 0.4, 20.0, 0.45, s * 0.85, -2.6, 1.68, 0, 0.15);
    piston(g, V(s * 0.85, 7.4, 2.2), V(s * 0.85, 0.5, 2.25), 0.24);
  }
  return normalizar(g, {tipo: 'lanzador'});
};

/**
 * Shahab-3: TEL semirremolque con el misil (16 m) izado en vertical sobre su mesa de lanzamiento, enganchado a una
 * tractora 6×6 de cabina adelantada. ≈ 19 m en conjunto (estimado por fotografías de los desfiles).
 */
const shahab3Tel = () => {
  const g = new THREE.Group();
  camionCabover(g, 9.2, [8.0, 4.6, 3.25], 3.9);
  const z = 1.6;
  semirremolque(g, {yF: 5.0, yR: -8.3, z, ejes: [-5.4, -6.7], R: 0.56, ancho: 2.5});
  modulo(g, 2.3, 2.0, 1.4, 0, 3.6, z + 0.18);
  // Erector vertical: misil sobre la mesa de lanzamiento, detrás del remolque.
  const b = brazo(g, -8.4, z + 0.5, Math.PI / 2);
  const m = new THREE.Group();
  m.position.z = 0.95;
  b.add(m);
  misilShahab(m);
  // Bastidor abierto del erector: dos largueros con celosía y tres abrazaderas que abrazan el misil por detrás.
  for (const s of [-1, 1]) cajaS(b, camo(), 0.2, 14.0, 0.3, s * 0.55, 7.2, 0, 0, 0.15);
  for (let i = 0; i < 9; i++) {
    const y0 = 0.4 + i * 1.5;
    caja(b, camo(), 1.1, 0.14, 0.18, 0, y0, 0.06);
    if (i < 8) barra(b, camo(), V(-0.5, y0, 0.15), V(0.5, y0 + 1.5, 0.15), 0.045, 6);
  }
  for (const y of [3.0, 7.5, 12.0]) {
    const a = abrazadera(b, 0.66, y, 0.3);
    a.position.z = 0.95;
    a.rotation.y = Math.PI;
    for (const s of [-1, 1]) barra(b, camo(), V(s * 0.55, y, 0.25), V(s * 0.62, y, 0.9), 0.06, 6);
  }
  for (const s of [-1, 1]) piston(g, V(s * 0.5, -3.0, z + 0.2), enBrazo(b, s * 0.5, 6.0, 0.1), 0.16);
  // Mesa de lanzamiento: anillo deflector sobre cuatro patas.
  const yM = -8.4 - 0.95;
  cilindro(g, oscuro(), 0.85, 0.85, 0.15, 0, yM, z + 0.33, 24);
  poner(g, memo('deflector', () => conAO(new THREE.ConeGeometry(0.5, 0.45, 16).rotateX(-Math.PI / 2).translate(0, 0, -0.22), false)),
    acero(), 0, yM, z + 0.33);
  for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) barra(g, oscuro(), V(dx * 0.6, yM + dy * 0.6, z + 0.35), V(dx * 1.1, yM + dy * 1.1, 0.02), 0.07, 8);
  for (const s of [-1, 1]) gato(g, s * 1.5, -7.6, z - 0.05, s * 0.25);
  return normalizar(g, {tipo: 'lanzador'});
};

/**
 * Fateh-110: lanzador sobre camión 6×6 de cabina adelantada con un misil (8,86 m) en su raíl, elevado a 70° sobre el
 * pivote trasero. ≈ 10,5 × 2,5 m (estimado; también lanza Fateh-313 y Zolfaghar con otro raíl).
 */
const fatehTel = () => {
  const g = new THREE.Group();
  const zb = camionCabover(g, 4.9, [3.7, -0.4, -1.75]);
  plataforma(g, 2.5, -3.4, 2.4, zb + 0.32);
  modulo(g, 2.4, 1.0, 1.1, 0, 1.85, zb + 0.52);
  const b = brazo(g, -3.2, zb + 0.9, 1.22);
  for (const s of [-1, 1]) cajaS(b, camo(), 0.12, 8.4, 0.24, s * 0.22, 4.2, 0, 0, 0.15);
  for (const y of [0.4, 2.6, 5.0, 7.4]) {
    caja(b, camo(), 0.56, 0.14, 0.12, 0, y, 0.1);
    for (const s of [-1, 1]) barra(b, camo(), V(s * 0.22, y, 0.2), V(s * 0.3, y, 0.5), 0.04, 6);
  }
  const m = new THREE.Group();
  m.position.set(0, 0.2, 0.62);
  b.add(m);
  misilFateh(m, true, true);
  for (const s of [-1, 1]) piston(g, V(s * 0.4, 0.2, zb + 0.55), enBrazo(b, s * 0.3, 3.0, 0.0), 0.11);
  for (const s of [-1, 1]) gato(g, s * 1.42, -3.0, zb + 0.4, s * 0.15);
  return normalizar(g, {tipo: 'lanzador'});
};

/**
 * HIMARS M142: camión FMTV 6×6 de 5 t con cabina blindada; 7,0 × 2,4 × 3,2 m. Un contenedor de seis cohetes GMLRS
 * (o un ATACMS) en la torreta trasera, aquí elevado hacia delante sobre la cabina.
 */
const himars = () => {
  const g = new THREE.Group();
  const R = 0.59;
  const ejes = [2.3, -1.55, -2.9];
  const zb = R + 0.15;
  bastidor(g, -3.5, 3.3, zb, 0.48);
  tren(g, {ejes, R, ar: 0.42, via: 0.98}, [2.3]);
  cabina(g, {yF: 3.5, largo: 2.15, ancho: 2.4, z0: zb + 0.2, alto: 1.95, hMorro: 1.0, ret: 0.1, incl: 0.16, panos: 2, blindada: true,
    arco: [2.3, R, R + 0.12]});
  plataforma(g, 2.4, -3.5, 1.3, zb + 0.45, 0.18);
  for (const s of [-1, 1]) {
    cajaS(g, camo(), 0.45, 1.0, 0.55, s * 0.95, 0.5, 0.45, 1.0, 0.15);
    poner(g, geoCilY(0.24, 0.9, 14), lisa('#3B3D3A'), s * 0.9, -0.4, 0.75);
  }
  // Torreta, cuna y contenedor (las bocas, hacia la cabina).
  const t = new THREE.Group();
  t.position.set(0, -2.0, zb + 0.63);
  g.add(t);
  cilindro(t, camo(), 0.95, 0.9, 0.25, 0, 0, 0, 24);
  cajaS(t, camo(), 1.9, 2.0, 0.35, 0, 0.2, 0.25, 0, 0.1);
  const b = brazo(t, -1.4, 0.75, 0.38);
  cajaS(b, pinturaContenedor(), 1.75, 4.6, 0.95, 0, 2.3, 0.12, 0, 0.04);
  calco(b, texBocas(3, 2, '#7C7966'), 1.6, 0.8, 0, 4.605, 0.6, '+y');
  for (const y of [0.3, 2.3, 4.3]) caja(b, camo(), 1.82, 0.12, 1.0, 0, y, 0.1);
  vigasErector(b, 4.4, 0.7, -0.14, 0.22);
  for (const s of [-1, 1]) piston(t, V(s * 0.7, 0.9, 0.5), enBrazo(b, s * 0.7, 2.0, -0.14), 0.09);
  return normalizar(g, {tipo: 'lanzador'});
};

// ── Misiles sueltos (vuelos) ─────────────────────────────────────────────────────

/** Toma de aire ventral de los misiles de crucero (carenado en perfil). */
const tomaVentral = (g: THREE.Object3D, m: THREE.Material, y0: number, largo: number, r: number, ancho: number) => {
  poner(g, perfil([[y0, -r * 0.6], [y0 + largo * 0.35, -r - 0.09], [y0 + largo, -r - 0.09], [y0 + largo, -r * 0.6]], ancho, 0.02, 0), m);
  poner(g, memo(`bocaToma${ancho}`, () => conAO(new THREE.PlaneGeometry(ancho * 0.8, 0.07).rotateX(Math.PI / 2).rotateZ(Math.PI), false)),
    std('#121314', 0.9), 0, y0 + largo + 0.002, -r - 0.05);
};

/**
 * BGM-109 Tomahawk (Bloque IV): 5,56 m sin acelerador, Ø 0,518 m, envergadura 2,67 m. Alas medias rectas
 * desplegadas, cola cruciforme en X, toma ventral del turbofán. Gris claro con banda amarilla (cabeza explosiva).
 */
const tomahawk = () => {
  const g = new THREE.Group();
  const L = 5.56;
  const r = 0.259;
  const t = texMisil('tomahawk', L, '#BFC2BE', [[4.8, 5.56, '#7A7E80'], [3.75, 3.85, '#C9A23A'], [0, 0.25, '#55595C']], [0.25, 1.4, 2.6, 3.8, 4.8]);
  tornoY(g, pinturaMisil(t), [[0, 0.17], [0.25, r], [4.75, r], ...ojiva(4.75, L, r, 10)], 40);
  conducto(g, std('#A9ADAA', 0.5, 0.25), 0.6, 4.6, r, Math.PI / 2 + 0.5, 0.06);
  // Ranura de las alas, ventana del DSMAC bajo la ojiva y antena de GPS en el lomo.
  losa(g, std('#2A2C2E', 0.6), 0.05, 0.36, 0.02).position.set(0, 2.92, r + 0.002);
  poner(g, memo('dsmac', () => conAO(new THREE.CircleGeometry(0.06, 16).rotateX(Math.PI), false)), vidrio(), 0, 4.95, -r * 0.82).rotation.x = 0.5;
  cajaS(g, std('#3A3C3E', 0.5, 0.3), 0.08, 0.16, 0.03, 0, 3.9, r - 0.01, 0, 0.3);
  aleta(g, std('#A9ADAA', 0.5, 0.25), [[r, 2.75], [1.335, 2.75], [1.335, 3.08], [r, 3.08]], 0.035, 0, 0, 0, -0.04);
  aleta(g, std('#A9ADAA', 0.5, 0.25), [[r, 2.75], [1.335, 2.75], [1.335, 3.08], [r, 3.08]], 0.035, Math.PI, 0, 0, -0.04);
  for (let k = 0; k < 4; k++) aleta(g, std('#A9ADAA', 0.5, 0.25), [[r - 0.02, 0.05], [0.62, 0.12], [0.62, 0.32], [r - 0.02, 0.5]], 0.03, Math.PI / 4 + k * Math.PI / 2);
  tomaVentral(g, std('#A9ADAA', 0.5, 0.25), 0.9, 0.7, r, 0.3);
  tornoY(g, std('#2E3032', 0.4, 0.6), [[-0.08, 0.1], [0, 0.13]], 14);
  return normalizar(g, {tipo: 'misil', vuela: true});
};

/** Kalibr 3M-14 (versión de ataque a tierra, lanzado desde buque o submarino): 6,2 m, Ø 0,533 m, envergadura 3,08 m. */
const kalibr = () => {
  const g = new THREE.Group();
  const L = 6.2;
  const r = 0.2665;
  const t = texMisil('kalibr', L, '#6F7868', [[5.45, 6.2, '#2D3130'], [0, 0.2, '#3C4039']], [0.2, 1.5, 3.0, 4.4, 5.45]);
  tornoY(g, pinturaMisil(t), [[0, 0.2], [0.2, r], [5.0, r], ...ojiva(5.0, L, r)], 40);
  conducto(g, std('#5E665A', 0.5, 0.2), 0.5, 4.9, r, Math.PI / 2 - 0.5, 0.06);
  losa(g, std('#2A2C2E', 0.6), 0.05, 0.42, 0.02).position.set(0, 3.2, r + 0.002);
  aleta(g, std('#5E665A', 0.5, 0.2), [[r, 3.0], [1.54, 3.12], [1.54, 3.34], [r, 3.42]], 0.035, 0, 0, 0, 0.02);
  aleta(g, std('#5E665A', 0.5, 0.2), [[r, 3.0], [1.54, 3.12], [1.54, 3.34], [r, 3.42]], 0.035, Math.PI, 0, 0, 0.02);
  for (let k = 0; k < 4; k++) aleta(g, std('#5E665A', 0.5, 0.2), [[r - 0.02, 0.0], [0.65, 0.12], [0.65, 0.3], [r - 0.02, 0.55]], 0.03, Math.PI / 4 + k * Math.PI / 2);
  tomaVentral(g, std('#5E665A', 0.5, 0.2), 0.75, 0.75, r, 0.32);
  tornoY(g, std('#2E3032', 0.4, 0.6), [[-0.06, 0.09], [0, 0.12]], 14);
  return normalizar(g, {tipo: 'misil', vuela: true});
};

/** Kh-47M2 Kinzhal: ≈ 7,2 m, Ø ≈ 0,92 m (derivado del 9M723), en vuelo: sin el cono de cola, con su chorro. */
const kinzhal = () => {
  const g = new THREE.Group();
  const L = 7.2;
  const r = 0.46;
  const t = texMisil('kinzhal', L, '#5A5F64', [[6.0, 7.2, '#3C4044'], [4.8, 4.9, '#D8D6CE']], [1.2, 3.0, 4.85, 6.0]);
  tornoY(g, pinturaMisil(t), [[0, 0.38], [0.4, r], [4.9, r], ...ojiva(4.9, L, r)], 40);
  conducto(g, std('#4C5156', 0.5, 0.25), 0.9, 4.8, r);
  for (let k = 0; k < 4; k++) aleta(g, std('#4C5156', 0.5, 0.25), [[r - 0.02, 0.1], [0.85, 0.22], [0.85, 0.55], [r - 0.02, 1.05]], 0.05, Math.PI / 4 + k * Math.PI / 2);
  tobera(g, 0.26, 0.12);
  llama(g, [[-3.0, 0], [-1.6, 0.3], [-0.12, 0.28]], '#FF7A28');
  llama(g, [[-1.6, 0], [-0.8, 0.17], [-0.12, 0.2]], '#FFE6B0');
  return normalizar(g, {tipo: 'misil', vuela: true});
};

/**
 * DF-21D (CSS-5 Mod 5), «matador de portaaviones»: 10,7 m, Ø 1,4 m; dos etapas y vehículo de reentrada bicónico con
 * cuatro aletas de control. En vuelo con el chorro de la primera etapa.
 */
const df21d = () => {
  const g = new THREE.Group();
  const L = 10.7;
  const r = 0.7;
  const t = texMisil('df21d', L, '#5A6450', [[7.2, 10.7, '#E2E1DA'], [4.6, 4.75, '#E2E1DA'], [0, 0.4, '#3C4237']], [0.4, 4.7, 7.2, 8.6]);
  tornoY(g, pinturaMisil(t), [[0, 0.62], [0.4, r], [4.7, r], [4.75, 0.66], [7.2, 0.66], [8.6, 0.48], [9.9, 0.2], [10.45, 0.08], [10.62, 0.03], [L, 0.001]], 40);
  conducto(g, std('#4A5342', 0.5, 0.2), 0.5, 4.6, r, Math.PI / 2, 0.09);
  conducto(g, std('#4A5342', 0.5, 0.2), 4.8, 7.1, 0.66, Math.PI / 2, 0.08);
  for (let k = 0; k < 4; k++) aleta(g, std('#CFCEC6', 0.5, 0.2), [[0.47, 7.35], [0.78, 7.5], [0.78, 7.75], [0.42, 8.2]], 0.05, Math.PI / 4 + k * Math.PI / 2);
  tobera(g, 0.45, 0.2);
  llama(g, [[-4.6, 0], [-2.2, 0.55], [-0.2, 0.42]], '#FF7A28');
  llama(g, [[-2.4, 0], [-1.1, 0.3], [-0.2, 0.32]], '#FFE6B0');
  return normalizar(g, {tipo: 'misil', vuela: true});
};

const fatehSuelto = () => {
  const g = new THREE.Group();
  misilFateh(g);
  llama(g, [[-3.6, 0], [-1.8, 0.32], [-0.12, 0.2]], '#FF7A28');
  llama(g, [[-1.9, 0], [-0.9, 0.17], [-0.12, 0.15]], '#FFE6B0');
  return normalizar(g, {tipo: 'misil', vuela: true});
};

const hwasongSuelto = () => {
  const g = new THREE.Group();
  misilHwasong17(g);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2;
    const ll = new THREE.Group();
    ll.position.set(Math.cos(a) * 0.62, -0.45, Math.sin(a) * 0.62);
    g.add(ll);
    llama(ll, [[-7.5, 0], [-3.5, 0.6], [0, 0.33]], '#FF7A28');
    llama(ll, [[-3.8, 0], [-1.8, 0.3], [0, 0.26]], '#FFE6B0');
  }
  return normalizar(g, {tipo: 'misil', vuela: true});
};

/**
 * BrahMos (indo-ruso): 8,4 m, Ø 0,6 m; estatorreactor con toma frontal anular y cono central, alas medias en X y
 * cuatro aletas de cola. Blanco con bandas grises.
 */
const brahmos = () => {
  const g = new THREE.Group();
  const L = 8.4;
  const r = 0.3;
  const t = texMisil('brahmos', L, '#E3E4DF', [[7.4, 7.55, '#4A5562'], [0, 0.3, '#5A5F64'], [3.5, 3.6, '#4A5562']], [0.3, 2.5, 4.6, 6.4, 7.5]);
  tornoY(g, pinturaMisil(t), [[0, 0.25], [0.3, r], [7.5, r], [8.2, 0.27], [L, 0.25], [L - 0.05, 0.2], [L - 0.4, 0.17]], 40);
  conducto(g, std('#C9CBC7', 0.45, 0.2), 0.6, 7.4, r, Math.PI / 2, 0.06);
  // Cono central de la toma (espiga del estatorreactor) y boca oscura.
  tornoY(g, std('#B9BCBD', 0.35, 0.6), [[L - 0.5, 0.15], [L - 0.1, 0.11], [L + 0.18, 0.001]], 18);
  poner(g, memo('bocaBrahmos', () => conAO(new THREE.RingGeometry(0.15, 0.25, 24).rotateX(-Math.PI / 2), false)), std('#141516', 0.9), 0, L - 0.03, 0);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2;
    aleta(g, std('#C9CBC7', 0.45, 0.2), [[r - 0.02, 3.6], [0.62, 4.0], [0.62, 4.25], [r - 0.02, 4.6]], 0.035, a);
    aleta(g, std('#C9CBC7', 0.45, 0.2), [[r - 0.02, 0.05], [0.75, 0.15], [0.75, 0.42], [r - 0.02, 0.95]], 0.035, a);
  }
  tobera(g, 0.2, 0.1);
  llama(g, [[-2.2, 0], [-1.1, 0.2], [-0.1, 0.18]], '#FF9A48');
  return normalizar(g, {tipo: 'misil', vuela: true});
};

/**
 * Taurus KEPD 350 (germano-sueco): 5,1 m de largo, cuerpo de 1,08 m de ancho y ≈ 0,7 m de alto (sección de costados
 * achaflanados), alas altas en flecha de 2,06 m de envergadura, cuatro aletas de cola y toma ventral. Gris.
 */
const taurus = () => {
  const g = new THREE.Group();
  const gris = lisa('#7D8287', 0.55);
  // Cuerpo: torno de ocho caras achatado (sección achaflanada) con la proa en cuña.
  const c = tornoY(g, gris, [[0, 0.32], [0.15, 0.5], [3.9, 0.54], [4.6, 0.5], [4.95, 0.34], [5.1, 0.001]], 8);
  c.rotation.y = Math.PI / 8;
  c.scale.set(1, 1, 0.66);
  // Alas en flecha sobre el lomo y aletas de cola en X.
  for (const s of [0, Math.PI]) aleta(g, lisa('#6E7378', 0.55), [[0.3, 2.35], [1.03, 1.95], [1.03, 2.2], [0.3, 2.95]], 0.04, s, 0, 0, 0.36);
  for (let k = 0; k < 4; k++) aleta(g, lisa('#6E7378', 0.55), [[0.25, 0.0], [0.62, 0.05], [0.62, 0.25], [0.25, 0.6]], 0.03, Math.PI / 4 + k * Math.PI / 2);
  cajaS(g, lisa('#6E7378', 0.55), 0.5, 0.9, 0.08, 0, 2.6, 0.32, 0, 0.3);
  tomaVentral(g, lisa('#6E7378', 0.55), 0.7, 0.9, 0.34, 0.42);
  tornoY(g, std('#2E3032', 0.4, 0.6), [[-0.05, 0.12], [0.02, 0.15]], 14);
  return normalizar(g, {tipo: 'misil', vuela: true});
};

// ── Misiles añadidos: Kheibar Shekan, Hwasong-18 y DF-26 ─────────────────────────

/**
 * Kheibar Shekan (Irán, presentado en febrero de 2022; 1 450 km según el CGRI): ≈ 10,5 m × Ø ≈ 0,8 m, estimados por
 * fotografía (Irán no publica cotas; ±0,5 m de largo). Propulsante sólido, cuerpo esbelto sin aletas de cola (control
 * por tobera) y cabeza bicónica maniobrable con cuatro aletas pequeñas en su base; gris con la cabeza oscura.
 */
const misilKheibar = (g: THREE.Object3D, erguido = false) => {
  const L = 10.5;
  const r = 0.4;
  const t = texMisil(erguido ? 'kheibar-erguido' : 'kheibar', L, '#BDBDB3', [[6.8, 10.5, '#3B4239'], [0, 0.3, '#4A4D49'], [3.35, 3.45, '#3B4239']], [0.3, 3.4, 6.8, 8.1],
    ['IRN', 4.9, 0.4, erguido]);
  tornoY(g, pinturaMisil(t), [[0, 0.35], [0.3, r], [6.8, r], [7.1, 0.385], [8.1, 0.31], [9.6, 0.15], [10.35, 0.05], [L, 0.001]], 36);
  conducto(g, std('#8E8F88', 0.5, 0.2), 0.6, 6.6, r, Math.PI / 2, 0.07);
  for (let k = 0; k < 4; k++) {
    aleta(g, std('#34392F', 0.5, 0.2), [[0.37, 7.1], [0.62, 7.22], [0.62, 7.42], [0.34, 7.85]], 0.035, Math.PI / 4 + k * Math.PI / 2);
  }
  tobera(g, 0.27, 0.14);
};

const kheibarSuelto = () => {
  const g = new THREE.Group();
  misilKheibar(g);
  llama(g, [[-4.2, 0], [-2.0, 0.42], [-0.14, 0.26]], '#FF7A28');
  llama(g, [[-2.2, 0], [-1.0, 0.22], [-0.14, 0.2]], '#FFE6B0');
  return normalizar(g, {tipo: 'misil', vuela: true});
};

/**
 * Kheibar Shekan: lanzador sobre camión 6×6 de cabina adelantada con el misil en su raíl, alzado a 55° sobre el pivote
 * trasero (como en el vídeo de presentación). ≈ 10,8 m de largo con el raíl alzado (estimado).
 */
const kheibarTel = () => {
  const g = new THREE.Group();
  const zb = camionCabover(g, 5.6, [4.4, 0.1, -1.25]);
  plataforma(g, 2.5, -4.3, 3.1, zb + 0.32);
  modulo(g, 2.4, 1.1, 1.1, 0, 2.5, zb + 0.52);
  const b = brazo(g, -4.1, zb + 0.95, 0.96);
  for (const s of [-1, 1]) cajaS(b, camo(), 0.14, 9.6, 0.28, s * 0.3, 4.8, 0, 0, 0.15);
  for (const y of [0.4, 3.0, 5.6, 8.4]) {
    caja(b, camo(), 0.74, 0.16, 0.14, 0, y, 0.1);
    for (const s of [-1, 1]) barra(b, camo(), V(s * 0.3, y, 0.22), V(s * 0.4, y, 0.62), 0.045, 6);
  }
  const m = new THREE.Group();
  m.position.set(0, 0.25, 0.78);
  b.add(m);
  misilKheibar(m, true);
  for (const s of [-1, 1]) piston(g, V(s * 0.45, 0.6, zb + 0.55), enBrazo(b, s * 0.35, 3.4, 0.0), 0.12);
  for (const s of [-1, 1]) gato(g, s * 1.42, -3.8, zb + 0.4, s * 0.15);
  // Deflector de chorro bajo la cola del misil.
  cajaS(g, oscuro(), 1.4, 0.6, 0.12, 0, -4.7, 0.02, 0, 0.2);
  return normalizar(g, {tipo: 'lanzador'});
};

/**
 * Hwasong-18 (Corea del Norte, primer ensayo en abril de 2023): misil intercontinental de tres etapas de propulsante
 * sólido y lanzamiento en frío desde su contenedor. ≈ 24 m × Ø ≈ 2,0 m (estimaciones por fotografía de los desfiles de
 * 2023: entre 20 y 25 m según el análisis); tobera única por etapa, cabeza ojival, gris oscuro con la bandera pintada.
 */
const misilHwasong18 = (g: THREE.Object3D) => {
  const L = 24;
  const r = 1.0;
  const t = texMisil('hwasong18', L, '#33373A', [[0, 0.5, '#26282A'], [11.1, 11.3, '#D9D6CB'], [17.4, 17.6, '#D9D6CB']], [0.5, 5.8, 11.2, 14.4, 17.5,
    20.4], ['PRK', 8.2, 1.0]);
  tornoY(g, pinturaMisil(t), [[0, 0.92], [0.4, r], [17.5, r], [17.6, 0.95], [20.4, 0.95], ...ojiva(20.4, L, 0.95, 16)], 44);
  for (const s of [-1, 1]) poner(g, geoCilY(0.06, 10.5, 8), std('#2A2D30', 0.5, 0.3), s * r * 0.98, 6.0, r * 0.22);
  tobera(g, 0.72, 0.6);
};

const hwasong18Suelto = () => {
  const g = new THREE.Group();
  misilHwasong18(g);
  llama(g, [[-14, 0], [-6.5, 1.5], [-0.6, 0.72]], '#FF7A28');
  llama(g, [[-7, 0], [-3.2, 0.8], [-0.6, 0.6]], '#FFE6B0');
  return normalizar(g, {tipo: 'misil', vuela: true});
};

/**
 * Hwasong-18: TEL de nueve ejes (18 ruedas) con el contenedor de lanzamiento en frío en posición de marcha: ≈ 24,5 ×
 * 3,5 m; contenedor de ≈ 22,5 m × Ø ≈ 2,3 m con aros de refuerzo y la tapa de proa. Cotas estimadas por fotografía de
 * los desfiles de febrero y julio de 2023 (±1 m de largo).
 */
const hwasong18Tel = () => {
  const g = new THREE.Group();
  const R = 0.7;
  const ejes = [10.3, 8.75, 5.5, 3.95, 0.7, -0.85, -4.6, -6.15, -7.7];
  bastidor(g, -10.8, 11.4, 0.92, 0.6);
  tren(g, {ejes, R, ar: 0.58, via: 1.42, lados: 18}, [10.3]);
  cabina(g, {yF: 12.0, largo: 3.3, ancho: 3.45, z0: 1.05, alto: 2.0, hMorro: 0.95, ret: 0.3, incl: 0.55, panos: 2, filas: 2,
    arco: [10.3, R, R + 0.1]});
  plataforma(g, 3.3, -10.8, 8.5, 1.46, 0.2);
  for (const s of [-1, 1]) {
    modulo(g, 0.55, 1.8, 0.9, s * 1.42, 7.1, 1.68);
    modulo(g, 0.55, 2.2, 0.9, s * 1.42, 2.3, 1.68);
    modulo(g, 0.55, 2.1, 0.9, s * 1.42, -2.7, 1.68);
  }
  modulo(g, 3.2, 1.2, 1.35, 0, 8.0, 1.66);
  // Contenedor tumbado en su cuna, con el erector plegado y los gatos de nivelación.
  const b = brazo(g, -12.3, 3.05, 0);
  contenedor(b, pinturaContenedor(), 1.15, 22.5, 7, 0, 0, 28);
  for (const y of [2.0, 8.0, 14.0, 19.5]) abrazadera(b, 1.2, y, 0.38);
  for (const s of [-1, 1]) {
    cajaS(g, camo(), 0.4, 18.0, 0.45, s * 0.82, -1.6, 1.66, 0, 0.15);
    piston(g, V(s * 0.82, 6.6, 2.15), V(s * 0.82, 0.2, 2.2), 0.24);
    for (const y of [-9.6, 9.0]) gato(g, s * 1.72, y, 1.45, s * 0.25);
  }
  // Mesa de lanzamiento plegada bajo la cola del contenedor.
  cilindro(g, oscuro(), 1.1, 1.1, 0.25, 0, -11.6, 1.15, 24);
  return normalizar(g, {tipo: 'lanzador'});
};

/**
 * DF-26 (CSS-18, China): misil balístico de alcance intermedio de dos etapas sólidas, 14 m × Ø 1,4 m (CSIS Missile
 * Threat). Cuerpo verde oliva con la cabeza clara y cuatro aletas pequeñas en la cola de la cabeza.
 */
const misilDf26 = (g: THREE.Object3D) => {
  const L = 14;
  const r = 0.7;
  const t = texMisil('df26', L, '#5A6450', [[9.6, 14, '#E2E1DA'], [6.2, 6.35, '#E2E1DA'], [0, 0.4, '#3C4237']], [0.4, 6.3, 9.6, 11.2]);
  tornoY(g, pinturaMisil(t), [[0, 0.62], [0.4, r], [6.3, r], [6.35, 0.68], [9.6, 0.68], [11.2, 0.5], [12.9, 0.22], [13.7, 0.08], [L, 0.001]], 40);
  conducto(g, std('#4A5342', 0.5, 0.2), 0.5, 6.2, r, Math.PI / 2, 0.09);
  for (let k = 0; k < 4; k++) aleta(g, std('#CFCEC6', 0.5, 0.2), [[0.62, 9.7], [0.95, 9.85], [0.95, 10.15], [0.55, 10.7]], 0.05, Math.PI / 4 + k * Math.PI / 2);
  tobera(g, 0.5, 0.25);
};

const df26Suelto = () => {
  const g = new THREE.Group();
  misilDf26(g);
  llama(g, [[-6, 0], [-2.8, 0.75], [-0.25, 0.48]], '#FF7A28');
  llama(g, [[-3, 0], [-1.4, 0.4], [-0.25, 0.36]], '#FFE6B0');
  return normalizar(g, {tipo: 'misil', vuela: true});
};

/**
 * DF-26: TEL de seis ejes (12×12, chasis tipo HTF5680) con el contenedor de ≈ 15,5 m × Ø ≈ 1,75 m en marcha;
 * ≈ 18,5 × 3,3 m (estimado por fotografía del desfile de 2015; ±0,5 m).
 */
const df26Tel = () => {
  const g = new THREE.Group();
  const R = 0.68;
  const ejes = [7.4, 5.9, 2.7, 1.2, -4.0, -5.5];
  bastidor(g, -8.4, 8.4, 0.92, 0.58);
  tren(g, {ejes, R, ar: 0.55, via: 1.34, lados: 18}, [7.4]);
  cabina(g, {yF: 9.15, largo: 3.2, ancho: 3.25, z0: 1.05, alto: 1.9, hMorro: 0.9, ret: 0.35, incl: 0.5, panos: 2, filas: 2,
    arco: [7.4, R, R + 0.1]});
  plataforma(g, 3.05, -8.4, 5.7, 1.44, 0.2);
  for (const s of [-1, 1]) {
    modulo(g, 0.55, 1.6, 0.85, s * 1.32, -1.4, 1.64);
    poner(g, geoCilY(0.27, 1.4, 16), camo(), s * 1.28, 4.3, 1.1);
  }
  modulo(g, 3.0, 1.2, 1.35, 0, 5.0, 1.64);
  const b = brazo(g, -9.6, 2.9, 0);
  contenedor(b, pinturaContenedor(), 0.88, 15.5, 5, 0, 0, 24);
  for (const y of [2.0, 7.5, 13.0]) abrazadera(b, 0.93, y, 0.32);
  for (const s of [-1, 1]) {
    cajaS(g, camo(), 0.32, 12.5, 0.4, s * 0.65, -2.4, 1.64, 0, 0.15);
    piston(g, V(s * 0.65, 3.6, 1.95), V(s * 0.65, -1.6, 2.05), 0.18);
    gato(g, s * 1.62, -7.6, 1.42, s * 0.25);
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

const OTAN_PATRIOT = ['USA', 'DEU', 'JPN', 'SAU', 'POL', 'ISR', 'KOR', 'TWN', 'UKR', 'ESP', 'NLD', 'GRC', 'ROU', 'SWE', 'CHE', 'ARE',
  'QAT', 'KWT', 'BHR'];
const USUARIOS_S400 = ['RUS', 'CHN', 'IND', 'TUR', 'BLR'];

/**
 * Misiles, lanzadores y defensa antiaérea. `metros` = [largo, ancho, alto] del modelo tal como se construye (con los
 * contenedores izados donde la pieza los muestra izados); las cifras publicadas y lo estimado, en cada constructor.
 */
export const ARMAS_MISILES: Record<string, Arma> = Object.fromEntries([
  pieza('s-400', {nombre: 'S-400 Triumf (lanzador 5P85SM2)', tipo: 'defensa', origen: 'RUS', paises: USUARIOS_S400, metros: [13.2, 3.6, 9.4]}, s400),
  pieza('s-300', {nombre: 'S-300PS / PMU (lanzador 5P85S)', tipo: 'defensa', origen: 'RUS',
    paises: ['UKR', 'RUS', 'BLR', 'IRN', 'GRC', 'BGR', 'SVK', 'ARM', 'AZE', 'KAZ', 'CHN', 'VNM', 'DZA', 'EGY', 'VEN', 'SYR'],
    metros: [12.7, 3.6, 8.9]}, s300),
  pieza('radar-92n6', {nombre: 'Radar 92N6E (S-400)', tipo: 'defensa', origen: 'RUS', paises: USUARIOS_S400, metros: [13.0, 3.6, 6.7]}, radar92n6),
  pieza('hq-9', {nombre: 'HQ-9 (lanzador)', tipo: 'defensa', origen: 'CHN', paises: ['CHN', 'PAK', 'TKM', 'UZB'], metros: [13.4, 3.6, 8.9]}, hq9),
  pieza('patriot', {nombre: 'Patriot PAC-3 (lanzador M903)', tipo: 'defensa', origen: 'USA', paises: OTAN_PATRIOT, metros: [17.9, 2.9, 5.2]}, patriot),
  pieza('radar-patriot', {nombre: 'Radar Patriot AN/MPQ-65', tipo: 'defensa', origen: 'USA', paises: OTAN_PATRIOT, metros: [16.3, 2.9, 5.6]}, radarPatriot),
  pieza('thaad', {nombre: 'THAAD (lanzador)', tipo: 'defensa', origen: 'USA', paises: ['USA', 'SAU', 'ARE', 'KOR'], metros: [12.4, 2.9, 7.2]}, thaad),
  pieza('arrow-3', {nombre: 'Arrow 3 (lanzador)', tipo: 'defensa', origen: 'ISR', paises: ['ISR', 'DEU'], metros: [17.6, 3.1, 8.9]}, arrow3),
  pieza('iskander', {nombre: 'Iskander-M (lanzador 9P78-1)', tipo: 'lanzador', origen: 'RUS', paises: ['RUS', 'BLR', 'ARM', 'DZA'], metros: [13.3, 3.6, 8.9]}, iskander),
  pieza('df-41', {nombre: 'DF-41 (lanzador 16×16)', tipo: 'lanzador', origen: 'CHN', paises: ['CHN'], metros: [22.3, 3.3, 4.4]}, df41),
  pieza('hwasong-17-tel', {nombre: 'Hwasong-17 (lanzador de 11 ejes)', tipo: 'lanzador', origen: 'PRK', paises: ['PRK'], metros: [28.0, 3.6, 4.6]}, hwasong17Tel),
  pieza('shahab-3-tel', {nombre: 'Shahab-3 (lanzador)', tipo: 'lanzador', origen: 'IRN', paises: ['IRN'], metros: [19.4, 2.9, 17.9]}, shahab3Tel),
  pieza('fateh-110-tel', {nombre: 'Fateh-110 (lanzador)', tipo: 'lanzador', origen: 'IRN', paises: ['IRN'], metros: [9.8, 2.9, 10.2]}, fatehTel),
  pieza('himars', {nombre: 'HIMARS M142', tipo: 'lanzador', origen: 'USA', paises: ['USA', 'POL', 'UKR', 'AUS', 'TWN', 'SGP', 'ROU', 'EST', 'LTU', 'LVA', 'MAR', 'ITA'], metros: [7.2, 2.9, 3.4]}, himars),
  pieza('tomahawk', {pintura: false, nombre: 'Tomahawk (misil de crucero)', tipo: 'misil', origen: 'USA', paises: ['USA', 'GBR', 'AUS', 'JPN', 'NLD'], metros: [5.64, 2.67, 0.6]}, tomahawk),
  pieza('kalibr', {nombre: 'Kalibr 3M-14 (misil de crucero)', tipo: 'misil', origen: 'RUS', paises: ['RUS'], metros: [6.26, 3.08, 0.62]}, kalibr),
  pieza('kinzhal', {nombre: 'Kh-47M2 Kinzhal (misil hipersónico)', tipo: 'misil', origen: 'RUS', paises: ['RUS'], metros: [7.32, 1.7, 1.7]}, kinzhal),
  // SAU: Arabia Saudí compró DF-21 (versión convencional, no la antibuque D) según fuentes abiertas (Newsweek 2014,
  // CSIS); sin confirmación oficial: incertidumbre alta.
  pieza('df-21d', {pintura: false, nombre: 'DF-21D (balístico antibuque)', tipo: 'misil', origen: 'CHN', paises: ['CHN', 'SAU'], metros: [10.9, 1.56, 1.56]}, df21d),
  pieza('fateh-110', {nombre: 'Fateh-110 (misil balístico)', tipo: 'misil', origen: 'IRN', paises: ['IRN', 'SYR'], metros: [8.98, 1.56, 1.56]}, fatehSuelto),
  pieza('hwasong-17', {nombre: 'Hwasong-17 (misil intercontinental)', tipo: 'misil', origen: 'PRK', paises: ['PRK'], metros: [24.9, 2.5, 2.5]}, hwasongSuelto),
  pieza('brahmos', {pintura: false, nombre: 'BrahMos (misil de crucero supersónico)', tipo: 'misil', origen: 'IND', paises: ['IND', 'RUS', 'PHL'], metros: [8.68, 1.5, 1.5]}, brahmos),
  pieza('kheibar-shekan', {nombre: 'Kheibar Shekan (misil balístico)', tipo: 'misil', origen: 'IRN', paises: ['IRN'], metros: [10.6, 0.89, 0.89]}, kheibarSuelto),
  pieza('kheibar-shekan-tel', {nombre: 'Kheibar Shekan (lanzador)', tipo: 'lanzador', origen: 'IRN', paises: ['IRN'], metros: [10.8, 3.48, 10.9]}, kheibarTel),
  pieza('hwasong-18', {nombre: 'Hwasong-18 (misil intercontinental)', tipo: 'misil', origen: 'PRK', paises: ['PRK'], metros: [24.6, 2.08, 2.0]}, hwasong18Suelto),
  pieza('hwasong-18-tel', {nombre: 'Hwasong-18 (lanzador de 9 ejes)', tipo: 'lanzador', origen: 'PRK', paises: ['PRK'], metros: [24.9, 4.23, 5.45]}, hwasong18Tel),
  pieza('df-26', {nombre: 'DF-26 (misil balístico de alcance intermedio)', tipo: 'misil', origen: 'CHN', paises: ['CHN'], metros: [14.3, 1.4, 1.43]}, df26Suelto),
  pieza('df-26-tel', {nombre: 'DF-26 (lanzador 12×12)', tipo: 'lanzador', origen: 'CHN', paises: ['CHN'], metros: [19.0, 4.03, 5.35]}, df26Tel),
  pieza('taurus', {pintura: false, nombre: 'Taurus KEPD 350 (misil de crucero)', tipo: 'misil', origen: 'DEU', paises: ['DEU', 'ESP', 'KOR'], metros: [5.17, 2.06, 0.75]}, taurus),
]);

/** Triángulos de una pieza (contando instancias), para el catálogo y los presupuestos. */
export const triangulosMisiles = (p: THREE.Object3D) => {
  let n = 0;
  p.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = m.geometry;
    n += (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3 * ((o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1);
  });
  return Math.round(n);
};
