// Catálogo 3D civil: ciudades, salud, industria tecnológica, espacio, agricultura y minería.
// Todo procedural (sin modelos externos), en metros con medidas reales o plausibles de la clase de referencia; cada
// pieza se normaliza a dimensión mayor = 1 (largo, ancho o alto, la que sea mayor) con la base en z = 0 y el centro de
// la planta en el origen. Ejes como en src/modelos-reales.ts: x = derecha, y = adelante, z = arriba.
// Acabado: PBR (MeshStandard/MeshPhysical), fachadas con texturas de lienzo compartidas (muro cortina con reflejo de
// cielo "horneado", para que el cristal se lea aunque la escena no tenga mapa de entorno), oclusión ambiental en los
// colores de vértice (bases más oscuras), luces de ventana en el canal emisivo (apagadas de día: ver nocheCivil) y
// balizas rojas de aviación. Sin logotipos ni marcas.
import * as THREE from 'three';
import {mergeGeometries, toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

// ── Utilidades ───────────────────────────────────────────────────────────────────

/** Azar con semilla: las texturas y las piezas salen idénticas en cada carga (renders reproducibles). */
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

// Geometrías compartidas entre todas las piezas y copias.
const geos = new Map<string, THREE.BufferGeometry>();
const memo = (k: string, f: () => THREE.BufferGeometry) => {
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
const conAO = (geo: THREE.BufferGeometry, ao = true, minimo = 0.62, rampa = 0) => {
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
const mat = <M extends THREE.Material>(k: string, f: () => M): M => {
  let m = mats.get(k) as M | undefined;
  if (!m) {
    m = f();
    mats.set(k, m);
  }
  return m;
};
/** Material estándar con oclusión en vértices. */
const std = (color: string, rug = 0.8, metal = 0, plano = false) =>
  mat(`s${color}|${rug}|${metal}|${plano}`, () => new THREE.MeshStandardMaterial({color, roughness: rug, metalness: metal,
    vertexColors: true, flatShading: plano}));
/** Material que brilla (balizas, luces): emisivo fuerte, sin sombra. */
const luz = (color: string, intensidad = 2.5) => mat(`l${color}|${intensidad}`, () => {
  const m = new THREE.MeshStandardMaterial({color, emissive: color, emissiveIntensity: intensidad * 0.45, roughness: 0.4,
    vertexColors: true});
  m.userData.luzDia = intensidad * 0.45;
  m.userData.luzNoche = intensidad;
  return m;
});

const poner = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(conAO(geo), m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  g.add(o);
  return o;
};

/** Caja con centro en (x, y) y base en z. */
const geoCaja = (w: number, l: number, h: number) => memo(`c${w}|${l}|${h}`, () => conAO(new THREE.BoxGeometry(w, l, h).translate(0, 0, h / 2)));
const caja = (g: THREE.Object3D, m: THREE.Material | THREE.Material[], w: number, l: number, h: number, x: number, y: number, z: number) =>
  poner(g, geoCaja(w, l, h), m, x, y, z);

/** Caja de aristas redondeadas (carrocerías): el brillo en los cantos da volumen aun a pocos píxeles. */
const cajaR = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number) =>
  poner(g, memo(`r${w}|${l}|${h}`, () => conAO(new RoundedBoxGeometry(w, l, h, 2, Math.min(w, l, h) * 0.14).translate(0, 0, h / 2),
    true, 0.7, h)), m, x, y, z);

/** Cilindro vertical con base en z. */
const geoCil = (r1: number, r2: number, h: number, lados = 16, abierto = false) =>
  memo(`z${r1}|${r2}|${h}|${lados}|${abierto}`, () => conAO(new THREE.CylinderGeometry(r2, r1, h, lados, 1, abierto)
    .rotateX(Math.PI / 2).translate(0, 0, h / 2)));
const cilindro = (g: THREE.Object3D, m: THREE.Material | THREE.Material[], r1: number, r2: number, h: number, x: number, y: number,
  z: number, lados = 16) => poner(g, geoCil(r1, r2, h, lados), m, x, y, z);

/** Cilindro tumbado a lo largo de x (ruedas, depósitos, tuberías), centrado en (x, y, z). */
const geoCilX = (r: number, largo: number, lados = 16) =>
  memo(`x${r}|${largo}|${lados}`, () => conAO(new THREE.CylinderGeometry(r, r, largo, lados).rotateZ(Math.PI / 2), false));
/** Igual, a lo largo de y. */
const geoCilY = (r: number, largo: number, lados = 16) =>
  memo(`y${r}|${largo}|${lados}`, () => conAO(new THREE.CylinderGeometry(r, r, largo, lados), false));

/** Tubo recto entre dos puntos (cables, celosías, puntales). */
const barra = (g: THREE.Object3D, m: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r: number, lados = 6) => {
  const d = new THREE.Vector3().subVectors(b, a);
  const o = poner(g, memo(`b${r}|${lados}`, () => conAO(new THREE.CylinderGeometry(r, r, 1, lados), false)), m);
  o.position.copy(a).addScaledVector(d, 0.5);
  o.scale.y = d.length();
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return o;
};

/** Sólido de revolución vertical: perfil [radio, z]. */
const torno = (perfil: [number, number][], lados = 32) =>
  conAO(new THREE.LatheGeometry(perfil.map(([r, z]) => new THREE.Vector2(Math.max(1e-4, r), z)), lados).rotateX(Math.PI / 2));

/** Prisma a partir de una planta (x, y), con altura desde z. */
const planta = (g: THREE.Object3D, m: THREE.Material | THREE.Material[], puntos: [number, number][], alto: number, z: number) => {
  const geo = memo(`pl${JSON.stringify(puntos)}|${alto}`, () => conAO(new THREE.ExtrudeGeometry(
    new THREE.Shape(puntos.map(([x, y]) => new THREE.Vector2(x, y))), {depth: alto, bevelEnabled: false, curveSegments: 8})));
  return poner(g, geo, m, 0, 0, z);
};

/** Instancias de una geometría (ventiladores, coches, árboles, generadores): [x, y, z, giro?, escala?]. */
const repetir = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[],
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

/** Normaliza a dimensión mayor = 1, base en z = 0 y planta centrada. Guarda las medidas reales en userData. */
const normalizar = (g: THREE.Group, datos: Record<string, unknown> = {}) => {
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
  Object.assign(n.userData, {metros: [+t.x.toFixed(1), +t.y.toFixed(1), +t.z.toFixed(1)], ...datos});
  return n;
};

// ── Texturas de lienzo (compartidas) ─────────────────────────────────────────────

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
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    texturas.set(clave, t);
  }
  return t;
};

const mezcla = (a: string, b: string, t: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
const variar = (color: string, r: () => number, cuanto: number) => {
  const c = new THREE.Color(color);
  const k = 1 + (r() - 0.5) * 2 * cuanto;
  return `rgb(${Math.min(255, c.r * 255 * k) | 0},${Math.min(255, c.g * 255 * k) | 0},${Math.min(255, c.b * 255 * k) | 0})`;
};

type Fachada = {
  clave: string;
  /** Módulos (columnas) y plantas (filas) de una tesela; metros por módulo y por planta. */
  cols: number; filas: number; modU: number; modV: number;
  muro: string;
  /** Cristal: arriba y abajo de cada paño (reflejo de cielo). */
  cielo: string; suelo: string;
  /** Hueco de ventana en fracción del módulo y de la planta, y altura del alféizar. */
  hu: number; hv: number; alfeizar: number;
  montante: string;
  /** Fracción de ventanas encendidas de noche y sus colores. */
  luces: number; calidas: string[];
  rug: number; metal: number; brillo: number;
  /** Banda horizontal extra (forjados marcados) en fracción de planta. */
  forjado?: number; colorForjado?: string;
  /** Panel ciego (chapa) cada n módulos. */
  rayas?: number;
};

const FACHADAS: Record<string, Fachada> = {
  // Muro cortina de oficinas: paños de 1,5 m, plantas de 4 m, cristal azul verdoso con montantes claros.
  vidrio: {clave: 'vidrio', cols: 16, filas: 16, modU: 1.5, modV: 4, muro: '#24343F', cielo: '#8FB0C6', suelo: '#1C2F3D',
    hu: 0.94, hv: 0.78, alfeizar: 0.14, montante: '#C9D2D8', luces: 0.3, calidas: ['#FFD9A0', '#FFE7C2', '#DDEBFF'],
    rug: 0.14, metal: 0.35, brillo: 0.55, forjado: 0.12, colorForjado: '#3D5260'},
  // Vidrio oscuro frío (torres de muro cortina negro azulado).
  oscuro: {clave: 'oscuro', cols: 16, filas: 16, modU: 1.5, modV: 4, muro: '#161E25', cielo: '#6F8BA0', suelo: '#121B23',
    hu: 0.95, hv: 0.8, alfeizar: 0.12, montante: '#56636D', luces: 0.3, calidas: ['#FFE2B0', '#DDEBFF'],
    rug: 0.1, metal: 0.45, brillo: 0.6, forjado: 0.1, colorForjado: '#26313A'},
  // Vidrio más cálido (torres de bronce/champán).
  bronce: {clave: 'bronce', cols: 16, filas: 16, modU: 1.5, modV: 4, muro: '#3E342C', cielo: '#C9B79E', suelo: '#4A3B2E',
    hu: 0.92, hv: 0.74, alfeizar: 0.14, montante: '#B9AE9E', luces: 0.4, calidas: ['#FFD39A', '#FFE2B8'],
    rug: 0.16, metal: 0.4, brillo: 0.5, forjado: 0.14, colorForjado: '#6A5E52'},
  // Ventanas en banda con antepecho de piedra clara.
  oficina: {clave: 'oficina', cols: 12, filas: 12, modU: 1.8, modV: 3.8, muro: '#C9BFAE', cielo: '#7F9BB0', suelo: '#24394A',
    hu: 0.96, hv: 0.58, alfeizar: 0.3, montante: '#8E9AA2', luces: 0.45, calidas: ['#FFE0AE', '#FFF1D6'],
    rug: 0.5, metal: 0.05, brillo: 0.35},
  // Vivienda: muro cálido, huecos con marco y balcones aparte.
  residencial: {clave: 'residencial', cols: 12, filas: 12, modU: 2.7, modV: 3, muro: '#C89A72', cielo: '#9DB5C4', suelo: '#2E3E4A',
    hu: 0.5, hv: 0.62, alfeizar: 0.22, montante: '#F2EEE6', luces: 0.5, calidas: ['#FFC97A', '#FFD9A0', '#FFE9C9'],
    rug: 0.75, metal: 0, brillo: 0.3},
  // Hospital: paneles blancos y ventanas en banda verde azuladas.
  hospital: {clave: 'hospital', cols: 12, filas: 12, modU: 2.4, modV: 4, muro: '#E1E4E2', cielo: '#7FAEB4', suelo: '#1D3C46',
    hu: 0.86, hv: 0.5, alfeizar: 0.28, montante: '#B7C2C4', luces: 0.65, calidas: ['#E9F6FF', '#FFF4DC'],
    rug: 0.45, metal: 0.05, brillo: 0.35, forjado: 0.1, colorForjado: '#D5DADA'},
  // Nave industrial: chapa grecada vertical clara, banda alta de lucernario.
  industrial: {clave: 'industrial', cols: 24, filas: 4, modU: 1, modV: 4, muro: '#B4BBBF', cielo: '#9FB3C0', suelo: '#40525C',
    hu: 1, hv: 0.1, alfeizar: 0.82, montante: '#B5BABD', luces: 0.6, calidas: ['#E6F0FF'],
    rug: 0.55, metal: 0.25, brillo: 0.2, rayas: 1},
  // Sala blanca de una fábrica de chips: paneles blancos lisos sin ventanas, junta fina.
  sala: {clave: 'sala', cols: 8, filas: 4, modU: 3, modV: 5, muro: '#E4E6E4', cielo: '#E4E6E4', suelo: '#E4E6E4',
    hu: 0, hv: 0, alfeizar: 0, montante: '#D3D7D8', luces: 0, calidas: ['#000000'],
    rug: 0.4, metal: 0.1, brillo: 0},
};

/** Tesela de fachada: color y emisivo (ventanas encendidas). */
const texFachada = (f: Fachada) => {
  const W = 512;
  const H = 512;
  const r = azar(f.clave.length * 977 + 13);
  const encendidas: boolean[][] = [];
  // Ventanas encendidas por grupos (oficinas enteras, no motas sueltas).
  for (let j = 0; j < f.filas; j++) {
    const fila: boolean[] = [];
    const planta = r() < f.luces * 1.25;
    for (let i = 0; i < f.cols; i++) fila.push(planta ? r() < 0.82 : r() < f.luces * 0.25);
    encendidas.push(fila);
  }
  const color = lienzo(`fa-${f.clave}`, W, H, (c) => {
    c.fillStyle = f.muro;
    c.fillRect(0, 0, W, H);
    const cw = W / f.cols;
    const ch = H / f.filas;
    // Reflejo de cielo: un degradado diagonal que recorre la tesela entera (nubes muy suaves).
    const reflejo = c.createLinearGradient(0, 0, W * 0.6, H);
    reflejo.addColorStop(0, 'rgba(255,255,255,0.22)');
    reflejo.addColorStop(0.45, 'rgba(255,255,255,0.02)');
    reflejo.addColorStop(0.7, 'rgba(255,255,255,0.12)');
    reflejo.addColorStop(1, 'rgba(0,0,0,0.05)');
    for (let j = 0; j < f.filas; j++) {
      for (let i = 0; i < f.cols; i++) {
        const x0 = i * cw;
        const y0 = j * ch;
        if (f.rayas) {
          // Chapa grecada: nervios verticales con luz y sombra.
          const g = c.createLinearGradient(x0, 0, x0 + cw, 0);
          g.addColorStop(0, mezcla(f.muro, '#FFFFFF', 0.25));
          g.addColorStop(0.5, f.muro);
          g.addColorStop(0.85, mezcla(f.muro, '#000000', 0.18));
          g.addColorStop(1, mezcla(f.muro, '#FFFFFF', 0.1));
          c.fillStyle = g;
          c.fillRect(x0, y0, cw, ch);
        }
        if (f.hu <= 0) continue;
        const ww = cw * f.hu;
        const wh = ch * f.hv;
        const wx = x0 + (cw - ww) / 2;
        // y crece hacia abajo en el lienzo; la v de la textura, hacia arriba: el alféizar se mide desde abajo.
        const wy = y0 + ch - ch * f.alfeizar - wh;
        const g = c.createLinearGradient(0, wy, 0, wy + wh);
        g.addColorStop(0, variar(f.cielo, r, 0.1));
        g.addColorStop(1, variar(f.suelo, r, 0.12));
        c.fillStyle = g;
        c.fillRect(wx, wy, ww, wh);
        // Cortina o persiana a medio bajar en algunas.
        if (r() < 0.18) {
          c.fillStyle = 'rgba(230,225,215,0.35)';
          c.fillRect(wx, wy, ww, wh * (0.2 + r() * 0.5));
        }
        c.strokeStyle = f.montante;
        c.lineWidth = Math.max(1, cw * 0.06);
        c.strokeRect(wx, wy, ww, wh);
      }
      if (f.forjado) {
        c.fillStyle = f.colorForjado ?? f.muro;
        c.fillRect(0, j * ch + ch * (1 - f.forjado), W, ch * f.forjado);
      }
    }
    if (f.brillo > 0) {
      c.globalAlpha = f.brillo;
      c.fillStyle = reflejo;
      c.fillRect(0, 0, W, H);
      c.globalAlpha = 1;
    }
    // Juntas de panel (salas blancas, chapa).
    if (f.hu <= 0) {
      c.strokeStyle = f.montante;
      c.lineWidth = 2;
      for (let i = 0; i <= f.cols; i++) {
        c.beginPath();
        c.moveTo(i * cw, 0);
        c.lineTo(i * cw, H);
        c.stroke();
      }
      for (let j = 0; j <= f.filas; j++) {
        c.beginPath();
        c.moveTo(0, j * ch);
        c.lineTo(W, j * ch);
        c.stroke();
      }
    }
  });
  const emisivo = lienzo(`fe-${f.clave}`, W, H, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    const cw = W / f.cols;
    const ch = H / f.filas;
    for (let j = 0; j < f.filas; j++) {
      for (let i = 0; i < f.cols; i++) {
        if (f.hu <= 0 || !encendidas[j][i]) continue;
        const ww = cw * f.hu;
        const wh = ch * f.hv;
        const wx = i * cw + (cw - ww) / 2;
        const wy = j * ch + ch - ch * f.alfeizar - wh;
        const k = 0.55 + r() * 0.45;
        const base = new THREE.Color(f.calidas[(r() * f.calidas.length) | 0]).multiplyScalar(k);
        c.fillStyle = '#' + base.getHexString();
        c.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      }
    }
  });
  return {color, emisivo};
};

/** Material de fachada: tesela con oclusión, cristal brillante y luces de ventana para la variante nocturna. */
const fachada = (nombre: keyof typeof FACHADAS | string) => mat(`fa-${nombre}`, () => {
  const f = FACHADAS[nombre];
  const {color, emisivo} = texFachada(f);
  const m = new THREE.MeshPhysicalMaterial({map: color, emissiveMap: emisivo, emissive: '#FFFFFF', emissiveIntensity: 0,
    roughness: f.rug, metalness: f.metal, vertexColors: true, clearcoat: f.metal > 0.2 ? 0.5 : 0, clearcoatRoughness: 0.12});
  m.userData.luzDia = 0;
  m.userData.luzNoche = 1.0;
  return m;
});

/** Cubierta: hormigón/grava con juntas y manchas. */
const texCubierta = () => lienzo('cubierta', 256, 256, (c, w, h) => {
  const r = azar(7);
  c.fillStyle = '#9C9890';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '60,60,60'},${0.05 + r() * 0.08})`;
    c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
  c.strokeStyle = 'rgba(90,88,84,0.35)';
  c.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    c.beginPath();
    c.moveTo(i * w / 4, 0);
    c.lineTo(i * w / 4, h);
    c.moveTo(0, i * h / 4);
    c.lineTo(w, i * h / 4);
    c.stroke();
  }
});
const techo = () => mat('techo', () => new THREE.MeshStandardMaterial({map: texCubierta(), roughness: 0.92, vertexColors: true}));

/** Paneles solares: celdas azul noche con rejilla plateada. */
const texSolar = () => lienzo('solar', 256, 256, (c, w, h) => {
  const r = azar(21);
  c.fillStyle = '#C7CBCE';
  c.fillRect(0, 0, w, h);
  const n = 8;
  const s = w / n;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const g = c.createLinearGradient(i * s, j * s, i * s + s, j * s + s);
      const k = 0.85 + r() * 0.3;
      g.addColorStop(0, `rgb(${46 * k | 0},${64 * k | 0},${110 * k | 0})`);
      g.addColorStop(1, `rgb(${22 * k | 0},${32 * k | 0},${62 * k | 0})`);
      c.fillStyle = g;
      c.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
      c.strokeStyle = 'rgba(170,185,210,0.25)';
      c.lineWidth = 0.6;
      for (let q = 1; q < 4; q++) {
        c.beginPath();
        c.moveTo(i * s + q * s / 4, j * s + 2);
        c.lineTo(i * s + q * s / 4, j * s + s - 2);
        c.stroke();
      }
    }
  }
});
const solar = (repU = 1, repV = 1) => mat(`solar${repU}|${repV}`, () => {
  const t = texSolar().clone();
  t.repeat.set(repU, repV);
  t.needsUpdate = true;
  // Reflejo contenido: con más barniz, a contraluz el panel salía blanco y no se leía como solar.
  return new THREE.MeshPhysicalMaterial({map: t, roughness: 0.35, metalness: 0.2, clearcoat: 0.3, clearcoatRoughness: 0.2,
    envMapIntensity: 0.5, vertexColors: true});
});

/** Lámina dorada de aislamiento (MLI) arrugada: color y relieve. */
const texOro = () => lienzo('oro', 256, 256, (c, w, h) => {
  const r = azar(5);
  c.fillStyle = '#C9982E';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const x = r() * w;
    const y = r() * h;
    const g = c.createRadialGradient(x, y, 0, x, y, 6 + r() * 22);
    const claro = r() < 0.5;
    g.addColorStop(0, claro ? 'rgba(255,236,170,0.55)' : 'rgba(110,70,10,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x - 30, y - 30, 60, 60);
  }
});
const oro = () => mat('oro', () => new THREE.MeshStandardMaterial({map: texOro(), bumpMap: texOro(), bumpScale: 2.5, color: '#FFFFFF',
  roughness: 0.32, metalness: 0.75, vertexColors: true}));

/** Asfalto y aceras con calles (planta urbana). */
const texCalles = () => lienzo('calles', 512, 512, (c, w, h) => {
  const r = azar(33);
  c.fillStyle = '#ABA597';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 3000; i++) {
    c.fillStyle = `rgba(0,0,0,${r() * 0.05})`;
    c.fillRect(r() * w, r() * h, 2, 2);
  }
  c.fillStyle = '#5C5F62';
  for (const p of [0, 0.5]) {
    c.fillRect(p * w, 0, w * 0.07, h);
    c.fillRect(0, p * h, w, h * 0.07);
  }
  c.strokeStyle = '#E8E3C8';
  c.setLineDash([10, 10]);
  c.lineWidth = 2;
  for (const p of [0.035, 0.535]) {
    c.beginPath();
    c.moveTo(p * w, 0);
    c.lineTo(p * w, h);
    c.moveTo(0, p * h);
    c.lineTo(w, p * h);
    c.stroke();
  }
});

/** Aparcamiento: asfalto con plazas pintadas. */
const texParking = () => lienzo('parking', 256, 256, (c, w, h) => {
  c.fillStyle = '#6B6E70';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#E9E7DF';
  c.lineWidth = 2;
  for (let fila = 0; fila < 2; fila++) {
    const y0 = fila * h / 2;
    for (let i = 0; i <= 16; i++) {
      c.beginPath();
      c.moveTo(i * w / 16, y0 + 4);
      c.lineTo(i * w / 16, y0 + h * 0.2);
      c.stroke();
    }
  }
});
const parking = (repU: number, repV: number) => mat(`park${repU}|${repV}`, () => {
  const t = texParking().clone();
  t.repeat.set(repU, repV);
  t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({map: t, roughness: 0.95, vertexColors: true});
});

/** Helipuerto: círculo y H blancos sobre gris oscuro, borde con luces. */
const texHelipuerto = () => lienzo('helipuerto', 256, 256, (c, w, h) => {
  c.fillStyle = '#3B3F43';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#F2F2EE';
  c.lineWidth = 12;
  c.beginPath();
  c.arc(w / 2, h / 2, w * 0.4, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = '#F2C230';
  c.lineWidth = 5;
  c.strokeRect(6, 6, w - 12, h - 12);
  c.fillStyle = '#F2F2EE';
  const s = w * 0.07;
  c.fillRect(w * 0.33, h * 0.27, s, h * 0.46);
  c.fillRect(w * 0.67 - s, h * 0.27, s, h * 0.46);
  c.fillRect(w * 0.33, h * 0.5 - s / 2, w * 0.34, s);
});

/** Señal sanitaria genérica: cruz blanca sobre verde (señal de primeros auxilios ISO 7010, no el emblema de la Cruz
 * Roja/Media Luna Roja, que está protegido). */
const texCruz = () => lienzo('cruz', 128, 128, (c, w, h) => {
  c.fillStyle = '#12A150';
  c.beginPath();
  c.roundRect(4, 4, w - 8, h - 8, 14);
  c.fill();
  c.fillStyle = '#FFFFFF';
  c.fillRect(w * 0.4, h * 0.18, w * 0.2, h * 0.64);
  c.fillRect(w * 0.18, h * 0.4, w * 0.64, h * 0.2);
});

/** Chapa ondulada horizontal de silo, con relieve. */
const texOndulada = () => lienzo('ondulada', 64, 256, (c, w, h) => {
  for (let y = 0; y < h; y++) {
    const k = 0.5 + 0.5 * Math.sin((y / h) * Math.PI * 2 * 24);
    const v = (175 + k * 60) | 0;
    c.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
    c.fillRect(0, y, w, 1);
  }
  // Remaches en las juntas de anillo.
  c.fillStyle = 'rgba(70,70,70,0.5)';
  for (let y = 0; y < h; y += h / 4) for (let x = 0; x < w; x += 8) c.fillRect(x, y, 2, 2);
});

/** Hollín de reentrada en una primera etapa: rayas grises y negras que se funden con el blanco de la chapa. */
const texHollin = () => lienzo('hollin', 256, 512, (c, w, h) => {
  const r = azar(99);
  // Lienzo con flipY: la fila de abajo del lienzo es v = 0, la base de la etapa.
  c.fillStyle = '#ECEDEC';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 180; i++) {
    const x = r() * w;
    const largo = h * (0.25 + r() * 0.7);
    const g = c.createLinearGradient(0, h, 0, h - largo);
    const a = 0.25 + r() * 0.5;
    g.addColorStop(0, `rgba(30,28,26,${a})`);
    g.addColorStop(1, 'rgba(30,28,26,0)');
    c.fillStyle = g;
    c.fillRect(x, h - largo, 2 + r() * 8, largo);
  }
  const g = c.createLinearGradient(0, h, 0, h * 0.55);
  g.addColorStop(0, 'rgba(25,24,22,0.85)');
  g.addColorStop(1, 'rgba(25,24,22,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
});

/** Hormigón de plataforma (grande, con juntas de losa). */
const texHormigon = () => lienzo('hormigon', 256, 256, (c, w, h) => {
  const r = azar(3);
  c.fillStyle = '#9A968D';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 2000; i++) {
    c.fillStyle = `rgba(0,0,0,${r() * 0.06})`;
    c.fillRect(r() * w, r() * h, 2, 2);
  }
  c.strokeStyle = 'rgba(80,78,72,0.4)';
  for (let i = 0; i <= 8; i++) {
    c.beginPath();
    c.moveTo(i * w / 8, 0);
    c.lineTo(i * w / 8, h);
    c.moveTo(0, i * h / 8);
    c.lineTo(w, i * h / 8);
    c.stroke();
  }
});
const hormigon = (rep = 1) => mat(`horm${rep}`, () => {
  const t = texHormigon().clone();
  t.repeat.set(rep, rep);
  t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({map: t, roughness: 0.95, vertexColors: true});
});

// ── Volúmenes con fachada ────────────────────────────────────────────────────────

/**
 * Prisma con fachada teselada en metros (las ventanas miden lo mismo en cualquier edificio) y cubierta aparte.
 * Subdividido en altura para que la oclusión de la base no oscurezca la torre entera.
 */
const geoPrisma = (w: number, l: number, h: number, f: Fachada, tesTecho = 24) =>
  memo(`pr${w}|${l}|${h}|${f.clave}|${tesTecho}`, () => {
    const segs = Math.min(16, Math.max(1, Math.ceil(h / 10)));
    const g = new THREE.BoxGeometry(w, h, l, 1, segs, 1);
    const uv = g.getAttribute('uv');
    const idx = g.getIndex()!;
    const tu = f.cols * f.modU;
    const tv = f.filas * f.modV;
    for (const grupo of g.groups) {
      const i = grupo.materialIndex ?? 0;
      const [su, sv] = i < 2 ? [l / tu, h / tv] : i < 4 ? [w / tesTecho, l / tesTecho] : [w / tu, h / tv];
      const vistos = new Set<number>();
      for (let k = grupo.start; k < grupo.start + grupo.count; k++) vistos.add(idx.getX(k));
      for (const v of vistos) uv.setXY(v, uv.getX(v) * su, uv.getY(v) * sv);
    }
    g.rotateX(Math.PI / 2).translate(0, 0, h / 2);
    return conAO(g, true, 0.6, Math.min(h, 24));
  });

/** Bloque de edificio: fachada en los costados, cubierta arriba. */
const bloque = (g: THREE.Object3D, estilo: string, w: number, l: number, h: number, x: number, y: number, z = 0) => {
  const f = FACHADAS[estilo];
  const fa = fachada(estilo);
  return poner(g, geoPrisma(w, l, h, f), [fa, fa, techo(), techo(), fa, fa], x, y, z);
};

/** Torre cilíndrica o facetada (lados) con fachada, posible ahusamiento. */
const geoTorreRedonda = (r1: number, r2: number, h: number, lados: number, f: Fachada) =>
  memo(`tr${r1}|${r2}|${h}|${lados}|${f.clave}`, () => {
    const segs = Math.min(16, Math.max(1, Math.ceil(h / 12)));
    const g = new THREE.CylinderGeometry(r2, r1, h, lados, segs);
    const uv = g.getAttribute('uv');
    const idx = g.getIndex()!;
    const per = Math.PI * (r1 + r2);
    const tu = f.cols * f.modU;
    const tv = f.filas * f.modV;
    const lateral = g.groups[0];
    const vistos = new Set<number>();
    for (let k = lateral.start; k < lateral.start + lateral.count; k++) vistos.add(idx.getX(k));
    for (const v of vistos) uv.setXY(v, uv.getX(v) * Math.round(per / tu * 2) / 2, uv.getY(v) * h / tv);
    g.rotateX(Math.PI / 2).translate(0, 0, h / 2);
    return conAO(g, true, 0.6, Math.min(h, 24));
  });
const torreRedonda = (g: THREE.Object3D, estilo: string, r1: number, r2: number, h: number, x: number, y: number, z = 0, lados = 24) => {
  const fa = fachada(estilo);
  return poner(g, geoTorreRedonda(r1, r2, h, lados, FACHADAS[estilo]), [fa, techo(), techo()], x, y, z);
};

/** Baliza roja de aviación (exagerada ×3 para que se lea a escala de mapa). */
const baliza = (g: THREE.Object3D, x: number, y: number, z: number, r = 1.4) => {
  const o = poner(g, memo(`bal${r}`, () => conAO(new THREE.SphereGeometry(r, 10, 8), false)), luz('#FF2A1A', 3.2), x, y, z);
  o.castShadow = false;
  o.userData.sinSombra = true;
  return o;
};

/** Mástil de antena con baliza en la punta. */
const antena = (g: THREE.Object3D, x: number, y: number, z: number, alto: number, r = 0.6) => {
  cilindro(g, std('#9AA0A4', 0.4, 0.8), r, r * 0.4, alto, x, y, z, 8);
  baliza(g, x, y, z + alto, Math.max(1.2, r * 2));
};

/** Equipos de cubierta: climatizadoras, casetas de ascensor, depósitos. */
const equiposCubierta = (g: THREE.Object3D, w: number, l: number, x0: number, y0: number, z: number, semilla: number, n = 4) => {
  const r = azar(semilla);
  const gris = std('#A7AAAA', 0.6, 0.3);
  const claro = std('#D6D6D0', 0.7, 0.05);
  for (let i = 0; i < n; i++) {
    const a = 3 + r() * w * 0.25;
    const b = 3 + r() * l * 0.25;
    caja(g, r() < 0.5 ? gris : claro, a, b, 2 + r() * 3, x0 + (r() - 0.5) * (w - a) * 0.8, y0 + (r() - 0.5) * (l - b) * 0.8, z);
  }
};

/** Árboles: copas facetadas instanciadas con verdes variados. */
const geoCopa = () => memo('copa', () => {
  const g = new THREE.IcosahedronGeometry(1, 1);
  g.scale(1, 1, 1.15).translate(0, 0, 1.3);
  const t = new THREE.CylinderGeometry(0.12, 0.16, 0.6, 5).rotateX(Math.PI / 2).translate(0, 0, 0.3);
  return conAO(mergeGeometries([g, t.toNonIndexed()])!, true, 0.45, 2.2);
});
const arboles = (g: THREE.Object3D, lugares: number[][], semilla = 1, tam = 5) => {
  const r = azar(semilla);
  const verdes = ['#4E7A3A', '#5F8A44', '#3F6B35', '#6E9550', '#55803F'];
  return repetir(g, geoCopa(), mat('arbol', () => new THREE.MeshStandardMaterial({color: '#FFFFFF', roughness: 0.95,
    vertexColors: true, flatShading: true})),
  lugares.map(([x, y, z = 0]) => [x, y, z, r() * 6, tam * (0.7 + r() * 0.6)]),
  () => new THREE.Color(verdes[(r() * verdes.length) | 0]));
};

/** Coches aparcados (instanciados, colores reales del parque móvil: muchos blancos, grises y negros). */
const geoCoche = () => memo('coche', () => {
  const cuerpo = new THREE.BoxGeometry(1.8, 4.5, 0.75).translate(0, 0, 0.55);
  const cabina = new THREE.BoxGeometry(1.6, 2.4, 0.6).translate(0, -0.2, 1.2);
  return conAO(mergeGeometries([cuerpo, cabina])!, true, 0.55, 1.6);
});
const coches = (g: THREE.Object3D, lugares: number[][], semilla = 2) => {
  const r = azar(semilla);
  const paleta = ['#F2F2F0', '#F2F2F0', '#C9CCCE', '#8E9396', '#2A2C2F', '#2A2C2F', '#7B1E1E', '#2C4A73', '#B9B2A2'];
  return repetir(g, geoCoche(), mat('coche', () => new THREE.MeshPhysicalMaterial({color: '#FFFFFF', roughness: 0.35,
    metalness: 0.4, clearcoat: 0.8, vertexColors: true})), lugares,
  () => new THREE.Color(paleta[(r() * paleta.length) | 0]));
};

/** Filas de plazas de aparcamiento ocupadas al azar sobre un rectángulo. */
const aparcamiento = (g: THREE.Object3D, w: number, l: number, x: number, y: number, ocupacion = 0.7, semilla = 3, giro = 0) => {
  const r = azar(semilla);
  const losa = caja(g, parking(w / 40, l / 22), w, l, 0.15, x, y, 0);
  losa.rotation.z = giro;
  const sitios: number[][] = [];
  const filas = Math.floor(l / 11);
  const plazas = Math.floor(w / 2.5);
  for (let j = 0; j < filas; j++) {
    for (let i = 0; i < plazas; i++) {
      if (r() > ocupacion) continue;
      const lx = -w / 2 + 1.25 + i * 2.5;
      const ly = -l / 2 + 3 + j * 11 + (j % 2 ? 0 : 0);
      const c = Math.cos(giro);
      const s = Math.sin(giro);
      sitios.push([x + lx * c - ly * s, y + lx * s + ly * c, 0.15, giro + (r() < 0.5 ? 0 : Math.PI)]);
    }
  }
  if (sitios.length) coches(g, sitios, semilla + 1);
};

// ── CIUDAD ───────────────────────────────────────────────────────────────────────

/**
 * Skyline: manzana de rascacielos sobre una losa urbana de 300 × 220 m. Un superalto de 620 m de tipo Burj
 * (escalonado, con aguja; el Burj Khalifa mide 828 m: aquí más bajo para que el resto se lea) y torres de 90–340 m
 * de muro cortina. Alturas plausibles, no de una ciudad concreta.
 */
const skyline = () => {
  const g = new THREE.Group();
  const suelo = caja(g, mat('calles', () => {
    const t = texCalles().clone();
    t.repeat.set(2, 1.5);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({map: t, roughness: 0.95, vertexColors: true});
  }), 300, 220, 1, 0, 0, 0);
  suelo.castShadow = false;
  const z0 = 1;
  // Superalto escalonado: tres alas que se retranquean en espiral alrededor de un núcleo facetado.
  const sx = 10;
  const sy = 30;
  const tramos: [number, number][] = [[34, 120], [29, 110], [24, 100], [19, 90], [14, 70], [9, 50]];
  let z = z0;
  tramos.forEach(([r, h], i) => {
    torreRedonda(g, 'vidrio', r, r * 0.94, h, sx, sy, z, 6).rotation.z = i * 0.35;
    z += h;
  });
  cilindro(g, std('#C8CDD0', 0.25, 0.85), 5, 0.5, 80, sx, sy, z, 8);
  baliza(g, sx, sy, z + 80, 2.2);
  // Torres de oficinas.
  const torres: [string, number, number, number, number, number][] = [
    ['bronce', -85, 40, 46, 46, 340], ['oscuro', 95, 55, 42, 38, 285], ['oficina', -40, -55, 50, 40, 190],
    ['oscuro', 70, -50, 36, 36, 230], ['bronce', 120, -15, 30, 34, 150], ['oficina', -120, -40, 40, 30, 120],
    ['vidrio', -125, 75, 34, 30, 160], ['oficina', 30, -90, 44, 26, 95], ['vidrio', -10, 85, 30, 30, 130],
  ];
  torres.forEach(([estilo, x, y, w, l, h], i) => {
    bloque(g, estilo, w, l, h, x, y, z0);
    // Coronación: retranqueo con planta técnica y, en las más altas, mástil con baliza.
    const w2 = w * 0.7;
    const l2 = l * 0.7;
    bloque(g, estilo, w2, l2, Math.min(24, h * 0.1), x, y, z0 + h);
    equiposCubierta(g, w2, l2, x, y, z0 + h + Math.min(24, h * 0.1), 40 + i, 3);
    if (h > 150) antena(g, x + w2 * 0.2, y, z0 + h + Math.min(24, h * 0.1), h * 0.12);
    else baliza(g, x + w / 2 - 1.5, y + l / 2 - 1.5, z0 + h, 1.6);
  });
  // Torre redonda de vidrio (tipo "pepino").
  const pz = z0;
  poner(g, memo('pepino', () => torno([[0, 0], [21, 0], [25, 60], [24, 130], [17, 190], [6, 215], [0, 218]], 28)),
    mat('pepinoMat', () => {
      const m = (fachada('vidrio') as THREE.MeshPhysicalMaterial).clone();
      const t = m.map!.clone();
      t.repeat.set(6, 3);
      t.needsUpdate = true;
      m.map = t;
      const e = m.emissiveMap!.clone();
      e.repeat.set(6, 3);
      e.needsUpdate = true;
      m.emissiveMap = e;
      return m;
    }), 25, -30, pz);
  // Bloques bajos que rellenan las manzanas.
  const r = azar(77);
  for (const [x, y] of [[-55, -10], [-95, -5], [132, 62], [-140, 12], [140, -75], [-75, -95], [60, 90]]) {
    bloque(g, r() < 0.5 ? 'oficina' : 'residencial', 18 + r() * 10, 16 + r() * 10, 18 + r() * 30, x + (r() - 0.5) * 8, y, z0);
  }
  arboles(g, Array.from({length: 46}, (_, i) => [-148 + (i % 23) * 13.4, i < 23 ? 104 : -104, z0]), 5, 4);
  return normalizar(g, {tipo: 'ciudad'});
};

/** Bloque residencial de 16 plantas (64 × 18 × 48 m) con balcones corridos y casetón de cubierta. */
const edificioResidencial = () => {
  const g = new THREE.Group();
  caja(g, hormigon(1), 80, 34, 0.6, 0, 0, 0).castShadow = false;
  bloque(g, 'residencial', 64, 18, 48, 0, 0, 0.6);
  // Planta baja comercial (escaparates).
  bloque(g, 'vidrio', 64.4, 18.4, 4.2, 0, 0, 0.6);
  // Balcones: losas corridas en las dos fachadas largas con barandilla de vidrio.
  const losas: number[][] = [];
  for (let p = 2; p < 16; p++) for (const s of [-1, 1]) losas.push([0, s * 9.9, 0.6 + p * 3]);
  repetir(g, memo('balcon', () => {
    const l = new THREE.BoxGeometry(58, 1.8, 0.22).translate(0, 0, 0.11);
    const b = new THREE.BoxGeometry(58, 0.06, 1.05).translate(0, 0.86, 0.75);
    return mergeGeometries([l, b])!;
  }), std('#F1EEE8', 0.6), losas.map(([x, y, z]) => [x, y, z, y < 0 ? Math.PI : 0]));
  caja(g, std('#CFC8BE', 0.8), 14, 8, 4.5, -12, 0, 48.6);
  caja(g, std('#CFC8BE', 0.8), 14, 8, 4.5, 14, 0, 48.6);
  cilindro(g, std('#9CA4A8', 0.5, 0.5), 1.4, 1.4, 3, 22, 4, 48.6, 12);
  cilindro(g, std('#9CA4A8', 0.5, 0.5), 1.4, 1.4, 3, 25.5, 4, 48.6, 12);
  arboles(g, [[-34, -14], [-24, -15], [-12, -15], [0, -15], [12, -15], [24, -15], [34, -14]].map(([x, y]) => [x, y, 0.6]), 9, 3.2);
  return normalizar(g, {tipo: 'ciudad'});
};

/**
 * Hospital general: zócalo de 140 × 90 m (urgencias, quirófanos), dos alas de hospitalización de 10 plantas en cruz,
 * helipuerto elevado sobre una de ellas, marquesina de ambulancias y aparcamiento. Proporciones de un hospital de
 * ~600 camas; medidas orientativas.
 */
const hospital = () => {
  const g = new THREE.Group();
  caja(g, hormigon(3), 230, 170, 0.4, 0, 0, 0).castShadow = false;
  const z0 = 0.4;
  bloque(g, 'hospital', 140, 90, 16, 0, 10, z0);
  bloque(g, 'hospital', 110, 26, 42, 0, 18, z0 + 16);
  bloque(g, 'hospital', 26, 70, 34, -30, 10, z0 + 16);
  equiposCubierta(g, 22, 60, -30, 10, z0 + 50, 3, 3);
  // Helipuerto sobre el ala alta, en voladizo, con la plataforma pintada.
  const zh = z0 + 16 + 42;
  for (const [x, y] of [[30, 10], [44, 10], [30, 26], [44, 26]]) cilindro(g, std('#7E8487', 0.5, 0.6), 0.6, 0.6, 3, x, y, zh, 8);
  const heli = caja(g, [std('#5C6064'), std('#5C6064'), std('#5C6064'), std('#5C6064'),
    mat('heli', () => new THREE.MeshStandardMaterial({map: texHelipuerto(), roughness: 0.8, vertexColors: true})), std('#5C6064')],
  26, 26, 0.8, 37, 18, zh + 3);
  heli.castShadow = true;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    poner(g, memo('luzHeli', () => conAO(new THREE.SphereGeometry(0.5, 8, 6), false)), luz('#9BFF8A', 2.5),
      37 + Math.cos(a) * 12.5, 18 + Math.sin(a) * 12.5, zh + 3.9);
  }
  // Señal de cruz sanitaria en lo alto de la fachada principal (doble cara) y en el zócalo.
  const cruz = mat('cruz', () => new THREE.MeshStandardMaterial({map: texCruz(), roughness: 0.5, emissive: '#FFFFFF',
    emissiveMap: texCruz(), emissiveIntensity: 0.15, vertexColors: true, side: THREE.DoubleSide}));
  cruz.userData.luzDia = 0.15;
  cruz.userData.luzNoche = 1.2;
  const placa = memo('placaCruz', () => conAO(new THREE.PlaneGeometry(12, 12).rotateX(Math.PI / 2), false));
  poner(g, placa, cruz, 20, 4.85, z0 + 16 + 34);
  poner(g, placa, cruz, 20, 31.15, z0 + 16 + 34).rotation.z = Math.PI;
  poner(g, placa, cruz, 55, -35.2, z0 + 4).scale.setScalar(0.6);
  // Urgencias: marquesina sobre pilares y dos ambulancias.
  caja(g, std('#E8E9E6', 0.5), 40, 16, 1, 40, -44, z0 + 5.5);
  for (const x of [22, 40, 58]) cilindro(g, std('#B9BEC0', 0.4, 0.5), 0.4, 0.4, 5.5, x, -51, z0, 10);
  for (const x of [32, 46]) ambulancia(g, x, -44, z0);
  // Bandas de rodadura y aparcamiento.
  caja(g, std('#5D6062', 0.95), 200, 10, 0.12, 0, -60, z0);
  aparcamiento(g, 90, 44, -60, -60, 0.75, 11);
  aparcamiento(g, 60, 44, 85, 55, 0.6, 12, Math.PI / 2);
  arboles(g, Array.from({length: 14}, (_, i) => [-105 + i * 15, 78, z0]), 4, 4);
  return normalizar(g, {tipo: 'salud'});
};

/** Ambulancia tipo furgón (6,5 × 2,4 × 2,8 m): blanca, banda naranja, puente de luces. */
/**
 * Ambulancia (furgón con célula sanitaria, ≈ 6,3 × 2,3 × 2,9 m): perfil con morro y parabrisas inclinados y la célula
 * cuadrada detrás, franja naranja reflectante, barra de luces azules, ventanillas, puertas traseras y ruedas reales.
 */
const ambulancia = (g: THREE.Object3D, x: number, y: number, z: number) => {
  const a = new THREE.Group();
  const blanco = pinturaMaquina('#F5F5F2', false);
  poner(a, perfil('ambulancia', [[-3.15, 0.45], [2.85, 0.45], [3.0, 0.62], [3.0, 1.05], [2.55, 1.32], [1.75, 2.12], [1.35, 2.2], [1.25, 2.95],
    [-3.15, 2.95]], 2.3, 0.08, 0.9), blanco);
  for (const s of [-1, 1]) {
    caja(a, std('#E8642C', 0.5), 0.03, 4.4, 0.32, s * 1.2, -0.9, 1.25);
    caja(a, vidrioCabina(), 0.03, 0.85, 0.55, s * 1.19, 1.55, 1.5);
    caja(a, vidrioCabina(), 0.03, 0.9, 0.45, s * 1.2, -1.3, 2.15);
    caja(a, faro(), 0.3, 0.05, 0.14, s * 0.8, 3.02, 0.92);
  }
  const vid = poner(a, memo('parabrisasAmbulancia', () => conAO(new THREE.BoxGeometry(1.95, 0.04, 1.0), false)), vidrioCabina(), 0, 2.2, 1.77);
  vid.rotation.x = Math.PI / 4;
  caja(a, std('#23292E', 0.5, 0.3), 2.1, 0.04, 2.1, 0, -3.18, 0.7);
  caja(a, std('#CFCFCB', 0.4), 0.03, 0.04, 2.0, 0, -3.21, 0.75);
  caja(a, luz('#3A7BFF', 2.2), 1.5, 0.28, 0.16, 0, 1.45, 2.97);
  for (const s of [-1, 1]) caja(a, luz('#3A7BFF', 2.2), 0.25, 0.08, 0.16, s * 0.9, -3.2, 2.75);
  caja(a, rejilla(), 1.0, 0.04, 0.3, 0, 3.02, 0.7);
  for (const [wx, wy] of [[-1, 2.05], [1, 2.05], [-1, -1.85], [1, -1.85]]) ruedaReal(a, 0.38, 0.24, 0.55, wx, wy, 0.38, '#C9CBCD');
  a.position.set(x, y, z);
  g.add(a);
};

// ── INDUSTRIA TECNOLÓGICA ────────────────────────────────────────────────────────

/** Climatizadora/enfriadora de cubierta (12 × 2,6 × 2,4 m) con 4 ventiladores arriba. */
const texVentiladores = () => lienzo('ventiladores', 128, 512, (c, w, h) => {
  c.fillStyle = '#B7BCBE';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) {
    const cy = h * (i + 0.5) / 4;
    c.fillStyle = '#2B2F33';
    c.beginPath();
    c.arc(w / 2, cy, w * 0.42, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#5A6066';
    c.lineWidth = 3;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + i;
      c.beginPath();
      c.moveTo(w / 2, cy);
      c.lineTo(w / 2 + Math.cos(a) * w * 0.4, cy + Math.sin(a) * w * 0.4);
      c.stroke();
    }
    c.strokeStyle = '#8D9397';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(w / 2, cy, w * 0.42, 0, Math.PI * 2);
    c.stroke();
  }
});
const enfriadoras = (g: THREE.Object3D, lugares: number[][], largo = 12) => {
  const lado = std('#A9AEB0', 0.5, 0.45);
  const arriba = mat('ventiladores', () => new THREE.MeshStandardMaterial({map: texVentiladores(), roughness: 0.55, metalness: 0.4,
    vertexColors: true}));
  return repetir(g, geoCaja(2.6, largo, 2.4), [lado, lado, lado, lado, arriba, lado], lugares);
};

/** Transformador de potencia con radiadores y bornas. */
const transformador = (g: THREE.Object3D, x: number, y: number, z: number) => {
  const t = new THREE.Group();
  const gris = std('#7E8C86', 0.6, 0.3);
  caja(t, gris, 4, 3, 3.6, 0, 0, 0);
  for (const s of [-1, 1]) caja(t, std('#6F7D77', 0.7, 0.3), 0.8, 2.6, 3, s * 2.5, 0, 0.3);
  for (const bx of [-1.1, 0, 1.1]) {
    cilindro(t, std('#9B5B3A', 0.5), 0.2, 0.12, 2.2, bx, 0.6, 3.6, 8);
    cilindro(t, std('#9B5B3A', 0.5), 0.15, 0.1, 1.4, bx, -0.6, 3.6, 8);
  }
  t.position.set(x, y, z);
  g.add(t);
};

/** Pórtico de subestación (celosía simplificada). */
const portico = (g: THREE.Object3D, x: number, y: number, ancho: number, alto: number, giro = 0) => {
  const p = new THREE.Group();
  const acero = std('#A2A7AA', 0.5, 0.7);
  for (const s of [-1, 1]) caja(p, acero, 0.6, 0.6, alto, s * ancho / 2, 0, 0);
  caja(p, acero, ancho + 0.6, 0.6, 0.8, 0, 0, alto - 0.8);
  for (const s of [-1, 0, 1]) cilindro(p, std('#C8C0B0', 0.4), 0.2, 0.2, 1.6, s * ancho / 3, 0, alto - 2.4, 8);
  p.position.set(x, y, 0.3);
  p.rotation.z = giro;
  g.add(p);
};

/** Valla perimetral (una cinta fina gris). */
const valla = (g: THREE.Object3D, w: number, l: number, x: number, y: number, alto = 2.4) => {
  const m = mat('valla', () => new THREE.MeshStandardMaterial({color: '#8A8F92', roughness: 0.6, metalness: 0.5, transparent: true,
    opacity: 0.55, vertexColors: true, side: THREE.DoubleSide, depthWrite: false}));
  for (const [a, b, cx, cy] of [[w, 0.1, 0, l / 2], [w, 0.1, 0, -l / 2], [0.1, l, w / 2, 0], [0.1, l, -w / 2, 0]]) {
    caja(g, m, a, b, alto, x + cx, y + cy, 0.3).castShadow = false;
  }
};

/**
 * Centro de datos de hiperescala (EE. UU.): nave de 280 × 110 × 16 m (~30 000 m², 100–150 MW orientativo) con
 * enfriadoras en cubierta, subestación propia, filas de grupos electrógenos en contenedor y depósitos de gasóleo.
 */
const centroDatos = () => {
  const g = new THREE.Group();
  caja(g, hormigon(4), 400, 250, 0.3, 20, 0, 0).castShadow = false;
  const z0 = 0.3;
  bloque(g, 'industrial', 280, 110, 16, 0, 20, z0);
  // Oficinas acristaladas en la cabecera.
  bloque(g, 'vidrio', 30, 60, 12, -155, 20, z0);
  // Enfriadoras: 7 filas × 18.
  const enf: number[][] = [];
  for (let fx = 0; fx < 18; fx++) for (let fy = 0; fy < 7; fy++) enf.push([-120 + fx * 14, -22 + fy * 12.5, z0 + 16, 0]);
  enfriadoras(g, enf.map(([x, y, z]) => [x, y, z, Math.PI / 2]), 11);
  // Pasarela técnica y conductos sobre la cubierta.
  caja(g, std('#8F969A', 0.5, 0.5), 260, 3, 1.4, 0, 72 - 6, z0 + 16);
  // Grupos electrógenos (contenedor de 12 m) con chimenea.
  const gen: number[][] = [];
  for (let i = 0; i < 16; i++) gen.push([-110 + i * 15, -55, z0]);
  repetir(g, memo('generador', () => {
    const c = new THREE.BoxGeometry(3, 12, 3.2).translate(0, 0, 1.6);
    const ch = new THREE.CylinderGeometry(0.35, 0.35, 2.4, 8).rotateX(Math.PI / 2).translate(0.6, 4, 4.4);
    return mergeGeometries([c, ch])!;
  }), std('#4E5559', 0.6, 0.35), gen);
  // Depósitos de gasóleo tumbados.
  for (let i = 0; i < 6; i++) poner(g, geoCilX(1.6, 14, 18), std('#E3E1DA', 0.45, 0.2), -100 + i * 40, -70, z0 + 1.6);
  // Subestación: grava, transformadores y pórticos.
  caja(g, std('#9C978E', 1), 70, 70, 0.2, 175, 20, z0).castShadow = false;
  valla(g, 70, 70, 175, 20);
  for (let i = 0; i < 4; i++) transformador(g, 160 + (i % 2) * 22, 5 + Math.floor(i / 2) * 22, z0 + 0.2);
  for (let i = 0; i < 3; i++) portico(g, 195, -5 + i * 22, 14, 14, Math.PI / 2);
  // Línea de alta tensión que llega (torre y vanos).
  const acero = std('#8C9295', 0.5, 0.7);
  cilindro(g, acero, 1.4, 0.4, 36, 205, 60, z0, 4);
  caja(g, acero, 14, 0.8, 0.8, 205, 60, z0 + 30);
  // Más detalle (cadenas de valor, 27-10): pretil y juntas de la fachada de la nave, franja de color de las salas de
  // datos, conductos de aire en cubierta y depósitos de agua de refrigeración.
  caja(g, std('#D8DCDF', 0.6, 0.1), 281, 111, 1.6, 0, 20, z0 + 16);
  caja(g, std('#2F6DB5', 0.4, 0.2), 280.6, 110.6, 1.8, 0, 20, z0 + 11.5);
  const juntaCd = std('#A3A9AE', 0.6, 0.2);
  for (let i = 1; i < 20; i++) caja(g, juntaCd, 0.5, 0.4, 11, -140 + i * 14, 20 - 55.3, z0);
  for (let i = 0; i < 3; i++) poner(g, geoCilX(1.4, 250, 12), std('#C9CDCF', 0.35, 0.7), 0, 62 + i * 3.5, z0 + 18);
  for (let i = 0; i < 4; i++) cilindro(g, std('#E7E7E3', 0.4, 0.3), 7, 7, 14, 120 + (i % 2) * 17, -62 + Math.floor(i / 2) * 17, z0, 20);
  aparcamiento(g, 60, 40, -150, -70, 0.7, 21);
  arboles(g, Array.from({length: 16}, (_, i) => [-170 + i * 24, 115, z0]), 6, 5);
  return normalizar(g, {tipo: 'tecnologia'});
};

/**
 * Fábrica de semiconductores (fab de 300 mm, genérica tipo TSMC/Intel): sala blanca de 210 × 170 × 38 m con franja
 * de color, chimeneas de extracción de gases (scrubbers) en cubierta, planta central de servicios (CUB) con torres
 * de refrigeración, depósitos de gases y químicos y racks de tuberías. Medidas orientativas (±20 %).
 */
const fabricaChips = () => {
  const g = new THREE.Group();
  caja(g, hormigon(4), 420, 300, 0.3, 30, 0, 0).castShadow = false;
  const z0 = 0.3;
  bloque(g, 'sala', 210, 170, 38, 0, 20, z0);
  // Franja azul corporativa genérica y zócalo gris del subfab.
  caja(g, std('#2F6DB5', 0.4, 0.2), 210.6, 170.6, 3, 0, 20, z0 + 30);
  caja(g, std('#B9BDBF', 0.6, 0.2), 210.4, 170.4, 8, 0, 20, z0);
  // Edificio de oficinas y entrada, acristalado.
  bloque(g, 'vidrio', 120, 30, 24, -20, -82, z0);
  // Cubierta: chimeneas de extracción en filas y unidades de tratamiento de aire.
  const chim: number[][] = [];
  for (let i = 0; i < 10; i++) for (let j = 0; j < 3; j++) chim.push([-85 + i * 19, 30 + j * 16, z0 + 38]);
  repetir(g, geoCil(1.4, 1.1, 14, 14), std('#D9DCDD', 0.3, 0.7), chim);
  for (let i = 0; i < 6; i++) caja(g, std('#C9CDCF', 0.5, 0.3), 26, 10, 4, -75 + i * 30, -30, z0 + 38);
  enfriadoras(g, Array.from({length: 12}, (_, i) => [-80 + i * 14, 85, z0 + 38, Math.PI / 2]), 9);
  // Planta central de servicios con torres de refrigeración (celdas con ventilador).
  bloque(g, 'industrial', 70, 120, 22, 150, 20, z0);
  const celdas: number[][] = [];
  for (let i = 0; i < 2; i++) for (let j = 0; j < 6; j++) celdas.push([138 + i * 24, -28 + j * 19, z0 + 22]);
  repetir(g, memo('celdaTorre', () => {
    const b = new THREE.BoxGeometry(20, 16, 6).translate(0, 0, 3);
    const v = new THREE.CylinderGeometry(6.2, 6.8, 2.5, 20, 1, true).rotateX(Math.PI / 2).translate(0, 0, 7.2);
    return mergeGeometries([b.toNonIndexed(), v.toNonIndexed()])!;
  }), std('#C2C7C9', 0.6, 0.2), celdas);
  repetir(g, memo('ventTorre', () => new THREE.CircleGeometry(6.2, 20).translate(0, 0, 8.2)), std('#262A2E', 0.6, 0.4), celdas);
  // Depósitos verticales de químicos y nitrógeno (patio de gases).
  for (let i = 0; i < 8; i++) {
    const x = 110 + (i % 4) * 14;
    const y = 110 + Math.floor(i / 4) * 16;
    cilindro(g, std('#F2F2EF', 0.35, 0.3), 4.2, 4.2, 22, x, y, z0, 20);
    poner(g, memo('cupula', () => torno([[4.2, 0], [3.6, 1.4], [2, 2.4], [0, 2.8]], 20)), std('#F2F2EF', 0.35, 0.3), x, y, z0 + 22);
  }
  for (let i = 0; i < 3; i++) poner(g, geoCilY(2.2, 18, 18), std('#E0E3E4', 0.4, 0.5), 195, -55 + i * 8, z0 + 2.6);
  // Rack de tuberías entre la planta de servicios y la sala blanca.
  for (let i = 0; i < 6; i++) caja(g, std('#7E868A', 0.5, 0.6), 0.8, 0.8, 9, 108 + i * 2, 20, z0).scale.x = 1;
  for (const dz of [8.2, 9]) for (const dy of [-1.2, 0, 1.2]) poner(g, geoCilX(0.45, 12, 10), std('#B8BEC1', 0.35, 0.7), 111, 20 + dy, z0 + dz);
  // Más detalle (cadenas de valor, 27-10): tejados técnicos a lo largo de la cubierta (casetas de instalaciones con
  // rejillas de ventilación), remates de las chimeneas (anillo de balizamiento y sombrerete), colectores de extracción
  // que unen cada fila de chimeneas, lucernarios de la sala blanca y paneles de fachada con juntas.
  const caseta = std('#B7BDC1', 0.55, 0.35);
  const rejilla = std('#4F575D', 0.6, 0.45);
  for (const yy of [-6, 70]) {
    caja(g, caseta, 184, 12, 6, 0, yy, z0 + 38);
    caja(g, std('#9AA1A6', 0.5, 0.4), 186, 13, 0.6, 0, yy, z0 + 44);
    for (let i = 0; i < 20; i++) caja(g, rejilla, 6.2, 0.4, 3.6, -88 + i * 9.3, yy - 6.2, z0 + 39.2);
  }
  repetir(g, geoCil(1.65, 1.65, 1.4, 14), std('#B8352B', 0.5, 0.25), chim.map(([x, y, z]) => [x, y, z + 10]));
  repetir(g, geoCil(1.15, 1.6, 0.9, 14), std('#33383D', 0.5, 0.6), chim.map(([x, y, z]) => [x, y, z + 14]));
  for (let j = 0; j < 3; j++) poner(g, geoCilX(0.95, 192, 12), std('#C9CDCF', 0.35, 0.7), 0, 30 + j * 16, z0 + 39.6);
  const lucernario = std('#6F8FA8', 0.15, 0.6);
  for (let i = 0; i < 5; i++) caja(g, lucernario, 30, 4, 1.2, -80 + i * 40, 104, z0 + 38);
  const junta = std('#9EA5AA', 0.6, 0.2);
  for (let i = 1; i < 14; i++) caja(g, junta, 0.5, 0.4, 30, -105 + i * 15, 20 - 85.4, z0 + 8);
  for (let i = 1; i < 11; i++) caja(g, junta, 0.4, 0.5, 30, 105.2, 20 - 85 + i * 15.5, z0 + 8);
  aparcamiento(g, 120, 50, -20, -125, 0.8, 31);
  arboles(g, Array.from({length: 18}, (_, i) => [-130 + i * 18, 145, z0]), 8, 5);
  return normalizar(g, {tipo: 'tecnologia'});
};

/**
 * Gigafábrica de vehículos eléctricos y baterías (genérica): nave de ~1 000 × 300 m y 25–35 m de alto (del orden de
 * las mayores de EE. UU.), cubierta casi entera de placas solares, muelles de carga con camiones y aparcamientos.
 */
const gigafabrica = () => {
  const g = new THREE.Group();
  caja(g, hormigon(10), 1160, 520, 0.4, 0, 0, 0).castShadow = false;
  const z0 = 0.4;
  bloque(g, 'industrial', 1000, 300, 25, 0, 20, z0);
  // Cuerpo central más alto (prensas/pintura) y un remate acristalado en la fachada principal.
  bloque(g, 'industrial', 260, 220, 34, -120, 20, z0);
  bloque(g, 'vidrio', 200, 18, 30, 150, -139, z0);
  // Placas solares: paños inclinados sobre la cubierta en franjas.
  const zs = z0 + 25.2;
  const paneles = solar(10, 1);
  for (let j = 0; j < 10; j++) {
    const y = -112 + j * 28;
    for (const [x0, x1] of [[-490, -260], [20, 480]]) {
      const p = caja(g, paneles, x1 - x0, 20, 0.4, (x0 + x1) / 2, y, zs);
      p.rotation.x = 0.12;
    }
  }
  for (let j = 0; j < 7; j++) {
    const p = caja(g, solar(5, 1), 230, 22, 0.4, -120, -55 + j * 26, z0 + 34.2);
    p.rotation.x = 0.12;
  }
  // Muelles de carga y camiones (tractora + semirremolque).
  const camiones: number[][] = [];
  for (let i = 0; i < 22; i++) camiones.push([-470 + i * 42, 190, z0, Math.PI]);
  repetir(g, memo('camion', () => {
    const rem = new THREE.BoxGeometry(2.55, 13.6, 3.2).translate(0, 0, 2.6);
    const cab = new THREE.BoxGeometry(2.5, 2.4, 2.8).translate(0, 8.4, 2.3);
    return mergeGeometries([rem, cab])!;
  }), std('#E7E7E3', 0.5, 0.2), camiones);
  aparcamiento(g, 420, 90, -270, -205, 0.82, 41);
  aparcamiento(g, 300, 90, 330, -205, 0.7, 42);
  arboles(g, Array.from({length: 30}, (_, i) => [-560 + i * 38.6, 240, z0]), 12, 6);
  return normalizar(g, {tipo: 'tecnologia'});
};

/**
 * Sede tecnológica en anillo (genérica, tipo Apple Park): anillo de 460 m de diámetro exterior y ~23 m de alto (4
 * plantas), fachada de vidrio curvo con voladizos blancos en cada forjado, cubierta solar, parque interior con estanque
 * y arbolado, y aparcamientos fuera.
 */
const campusTecnologico = () => {
  const g = new THREE.Group();
  const R = 230;
  const Ri = 165;
  const cesped = mat('cesped', () => new THREE.MeshStandardMaterial({color: '#7FA05A', roughness: 1, vertexColors: true}));
  poner(g, memo('baseCampus', () => conAO(new THREE.CircleGeometry(330, 72), false)), cesped, 0, 0, 0.2).receiveShadow = true;
  // Vidrio exterior e interior del anillo.
  const vid = fachada('vidrio');
  const exterior = poner(g, geoTorreRedonda(R - 2, R - 2, 20, 120, FACHADAS.vidrio), [vid, techo(), techo()], 0, 0, 0.2);
  exterior.castShadow = true;
  const vidInt = mat('vidInt', () => {
    const m = (fachada('vidrio') as THREE.MeshPhysicalMaterial).clone();
    m.side = THREE.BackSide;
    return m;
  });
  poner(g, memo('anilloInt', () => {
    const geo = new THREE.CylinderGeometry(Ri + 2, Ri + 2, 20, 120, 2, true);
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 43, uv.getY(i) * 20 / 64);
    return conAO(geo.rotateX(Math.PI / 2).translate(0, 0, 10), true, 0.6, 20);
  }), vidInt, 0, 0, 0.2);
  // Forjados en voladizo (bandas blancas) y cubierta con placas solares.
  const blanco = std('#F4F3EF', 0.45, 0.05);
  for (const z of [5, 10, 15]) {
    poner(g, memo(`forjado${z}`, () => torno([[Ri - 1.5, 0], [R + 1.5, 0], [R + 1.5, 0.7], [Ri - 1.5, 0.7], [Ri - 1.5, 0]], 120)), blanco, 0, 0, z);
  }
  poner(g, memo('cubiertaAnillo', () => torno([[Ri - 4, 0], [R + 4, 0], [R + 4, 1.2], [Ri - 4, 1.2], [Ri - 4, 0]], 120)), blanco, 0, 0, 20.2);
  const anilloSolar = memo('anilloSolar', () => conAO(new THREE.RingGeometry(Ri + 1, R - 1, 120, 1), false));
  poner(g, anilloSolar, solar(20, 20), 0, 0, 21.45);
  // Parque interior: césped más claro, estanque, caminos y arbolado frondoso.
  poner(g, memo('parque', () => conAO(new THREE.CircleGeometry(Ri, 72), false)), std('#8DB063', 1), 0, 0, 0.3).receiveShadow = true;
  poner(g, memo('estanque', () => conAO(new THREE.CircleGeometry(26, 40).scale(1.6, 1, 1), false)),
    mat('agua', () => new THREE.MeshPhysicalMaterial({color: '#3F7F96', roughness: 0.08, metalness: 0.1, clearcoat: 1, vertexColors: true})),
    30, -20, 0.45);
  poner(g, memo('camino', () => conAO(new THREE.RingGeometry(95, 101, 72), false)), std('#D8CDB4', 1), 0, 0, 0.4);
  const r = azar(55);
  const dentro: number[][] = [];
  while (dentro.length < 170) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * (Ri - 12);
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    if (Math.abs(d - 98) < 6 || (((x - 30) / 1.6) ** 2 + (y + 20) ** 2) < 32 ** 2) continue;
    dentro.push([x, y, 0.3]);
  }
  arboles(g, dentro, 13, 6);
  const fuera: number[][] = [];
  while (fuera.length < 120) {
    const a = r() * Math.PI * 2;
    const d = R + 14 + r() * 80;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    if (Math.hypot(x - 200, y + 200) < 34 || Math.hypot(x + 300, y - 120) < 95 || Math.hypot(x - 290, y - 140) < 95) continue;
    fuera.push([x, y, 0.2]);
  }
  arboles(g, fuera, 14, 6);
  // Auditorio: disco acristalado con cubierta clara.
  torreRedonda(g, 'vidrio', 21, 21, 6, 200, -200, 0.2, 40);
  poner(g, memo('discoAud', () => torno([[0, 0], [23, 0], [23, 0.8], [0, 1.2]], 40)), blanco, 200, -200, 6.2);
  // Aparcamientos en edificio con cubierta solar.
  for (const [x, y, gi] of [[-300, 120, 0.5], [290, 140, -0.6]]) {
    const p = bloque(g, 'oficina', 160, 50, 16, x, y, 0.2);
    p.rotation.z = gi;
    const s = caja(g, solar(6, 2), 150, 46, 0.4, x, y, 16.4);
    s.rotation.z = gi;
  }
  return normalizar(g, {tipo: 'tecnologia'});
};

// ── ESPACIO ──────────────────────────────────────────────────────────────────────

const panelSolar = (g: THREE.Object3D, w: number, l: number, x: number, y: number, z: number, repU = 1, repV = 1) => {
  const marco = std('#B5BBC0', 0.35, 0.8);
  return caja(g, [marco, marco, marco, marco, solar(repU, repV), std('#E8E4D6', 0.5, 0.3)], w, l, 0.06, x, y, z);
};

/**
 * Satélite de internet de órbita baja (tipo Starlink v1.5): bus plano de ~3,2 × 1,6 × 0,25 m con antenas en fase
 * en la cara inferior y un único panel solar de ~8,1 × 2,8 m en un mástil. Medidas públicas aproximadas (±15 %).
 */
const sateliteStarlink = () => {
  const g = new THREE.Group();
  const bus = std('#8E959B', 0.35, 0.85);
  caja(g, [bus, bus, bus, bus, std('#C9CDD0', 0.3, 0.9), std('#2E3237', 0.6, 0.3)], 1.6, 3.2, 0.25, 0, 0, 0);
  // Antenas en fase (cuadrados oscuros) y radiador blanco arriba.
  for (const y of [-1.1, -0.35, 0.4, 1.1]) caja(g, std('#30353A', 0.4, 0.5), 0.6, 0.55, 0.03, 0.3 * (y > 0 ? 1 : -1), y, 0.25);
  caja(g, std('#F2F2EE', 0.6), 1.3, 1.2, 0.02, 0, 0, 0.255);
  // Mástil y panel, inclinado 10° para lucir al sol.
  poner(g, geoCilY(0.05, 1.6, 8), std('#B5BBC0', 0.35, 0.8), 0, 2.4, 0.15);
  const p = panelSolar(g, 2.8, 8.1, 0, 7.2, 0.15, 3, 8);
  p.rotation.y = 0.12;
  // Propulsor de efecto Hall (kriptón) en la popa.
  poner(g, geoCilY(0.12, 0.2, 10), std('#4C5257', 0.5, 0.8), 0.4, -1.7, 0.12);
  return normalizar(g, {tipo: 'espacio', vuela: true});
};

/**
 * Satélite de navegación/comunicaciones (tipo GPS III / bus geoestacionario): cuerpo de ~2,5 × 2 × 3,4 m forrado de
 * lámina dorada, dos alas solares de 3 paneles (envergadura ~17 m), antenas de navegación en la cara a Tierra y dos
 * reflectores de comunicaciones. Orientativo (±20 %).
 */
const sateliteGps = () => {
  const g = new THREE.Group();
  caja(g, oro(), 2.4, 2.0, 2.6, 0, 0, 0);
  caja(g, std('#ECEDEB', 0.55, 0.1), 2.45, 2.05, 0.08, 0, 0, 2.6);
  caja(g, std('#ECEDEB', 0.55, 0.1), 2.45, 2.05, 0.08, 0, 0, -0.04);
  // Radiadores plateados en dos caras.
  for (const s of [-1, 1]) caja(g, std('#D2D6D8', 0.15, 0.95), 0.04, 1.8, 2.3, s * 1.22, 0, 0.15);
  // Antena de navegación en hélices sobre la cara superior (a Tierra).
  const helices: number[][] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    helices.push([Math.cos(a) * 0.7, Math.sin(a) * 0.6, 2.68]);
  }
  helices.push([0, 0, 2.68]);
  repetir(g, geoCil(0.09, 0.07, 0.6, 8), std('#F0F0EC', 0.5), helices);
  // Reflectores de comunicaciones (paraboloides) a los lados.
  const plato = memo('platoSat', () => torno(Array.from({length: 9}, (_, i) => [i * 0.12, (i * 0.12) ** 2 * 0.6] as [number, number]), 24));
  const blanco = mat('platoBlanco', () => new THREE.MeshStandardMaterial({color: '#F3F2EC', roughness: 0.6, vertexColors: true,
    side: THREE.DoubleSide}));
  for (const s of [-1, 1]) {
    const p = poner(g, plato, blanco, 0, s * 1.35, 1.6);
    p.rotation.x = -s * Math.PI / 2.4;
  }
  // Alas solares: brazo y 3 paneles por lado.
  for (const s of [-1, 1]) {
    poner(g, geoCilX(0.05, 1.6, 8), std('#B5BBC0', 0.35, 0.8), s * 2, 0, 1.3);
    for (let k = 0; k < 3; k++) panelSolar(g, 2.2, 1.9, s * (3.9 + k * 2.3), 0, 1.27, 2, 2);
  }
  return normalizar(g, {tipo: 'espacio', vuela: true});
};

/**
 * Constelación: un "tren" de satélites de internet recién desplegados en dos planos orbitales, con la traza de cada
 * órbita como un hilo luminoso. Separaciones ilustrativas (no a escala: en órbita van a decenas de km).
 */
const constelacion = () => {
  const g = new THREE.Group();
  const linea = mat('orbita', () => {
    const m = new THREE.MeshStandardMaterial({color: '#7FD3FF', emissive: '#4FC3FF', emissiveIntensity: 0.7, transparent: true,
      opacity: 0.55, roughness: 0.5, vertexColors: true, depthWrite: false});
    m.userData.luzDia = 0.7;
    m.userData.luzNoche = 1.6;
    return m;
  });
  const sat = sateliteStarlink();
  for (const [k, inc] of [[0, 0.0], [1, 0.5]] as [number, number][]) {
    const plano = new THREE.Group();
    plano.rotation.z = inc;
    plano.position.y = k * 8;
    const curva = new THREE.EllipseCurve(0, 0, 60, 60, Math.PI * 0.25, Math.PI * 0.75, false, 0);
    const pts = curva.getPoints(64).map((p) => new THREE.Vector3(p.x, p.y - 45, 6 + k * 3));
    const tubo = poner(plano, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, 0.3, 6), linea);
    tubo.castShadow = false;
    for (let i = 0; i < 7; i++) {
      const t = 0.12 + i * 0.12;
      const p = new THREE.CatmullRomCurve3(pts).getPointAt(t);
      const s = sat.clone();
      s.scale.setScalar(13);
      s.position.copy(p);
      s.position.z -= 0.2;
      s.rotation.z = Math.atan2(p.y + 45, p.x) + Math.PI / 2;
      plano.add(s);
    }
    g.add(plano);
  }
  return normalizar(g, {tipo: 'espacio', vuela: true});
};

/**
 * Estación terrena: antena parabólica de 13 m de diámetro en montura acimut-elevación (tipo banda Ka/X de
 * telepuerto), radomo geodésico de 10 m, tres parábolas de 2,4 m, caseta de equipos y valla.
 */
const estacionTerrena = () => {
  const g = new THREE.Group();
  caja(g, hormigon(2), 70, 50, 0.4, 0, 0, 0).castShadow = false;
  valla(g, 68, 48, 0, 0);
  const blanco = mat('platoBlanco', () => new THREE.MeshStandardMaterial({color: '#F3F2EC', roughness: 0.55, vertexColors: true,
    side: THREE.DoubleSide}));
  const acero = std('#D9DAD6', 0.5, 0.4);
  // Pedestal y montura.
  cilindro(g, acero, 2.6, 2.2, 7, -12, 4, 0.4, 20);
  caja(g, acero, 4, 3, 3, -12, 4, 7.4);
  const cabeza = new THREE.Group();
  cabeza.position.set(-12, 4, 11);
  cabeza.rotation.z = 0.6;
  g.add(cabeza);
  for (const s of [-1, 1]) caja(cabeza, acero, 0.8, 2.4, 3.5, s * 2.4, 0, -1.5);
  const disco = new THREE.Group();
  disco.rotation.x = -0.75; // elevación ~43°
  cabeza.add(disco);
  const f = 4.6;
  poner(disco, memo('plato13', () => torno(Array.from({length: 14}, (_, i) => {
    const r = (i / 13) * 6.5;
    return [r, r * r / (4 * f)] as [number, number];
  }), 48)), blanco, 0, 0, 0);
  // Estructura trasera y subreflector con cuatro patas (Cassegrain).
  poner(disco, memo('traseraPlato', () => torno([[0.2, -1.2], [3.2, -0.2], [3.2, 0.2], [0.2, 0.2]], 16)), acero, 0, 0, 0);
  const zf = f;
  poner(disco, memo('subref', () => torno([[0, 0], [0.7, 0.1], [0.75, 0.2]], 20)), blanco, 0, 0, zf - 0.6);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    barra(disco, acero, new THREE.Vector3(Math.cos(a) * 5, Math.sin(a) * 5, 25 / (4 * f)), new THREE.Vector3(Math.cos(a) * 0.5, Math.sin(a) * 0.5, zf - 0.5), 0.08);
  }
  // Radomo geodésico.
  cilindro(g, std('#CFCFC8', 0.8), 5.2, 5.2, 2, 18, 8, 0.4, 24);
  poner(g, memo('radomo', () => conAO(new THREE.IcosahedronGeometry(5.3, 2).translate(0, 0, 4.8), true, 0.7, 6)),
    std('#F4F4EF', 0.55, 0, true), 18, 8, 0.4);
  // Parábolas pequeñas.
  const platoPeq = memo('plato24', () => torno(Array.from({length: 8}, (_, i) => {
    const r = (i / 7) * 1.2;
    return [r, r * r / 3] as [number, number];
  }), 24));
  for (let i = 0; i < 3; i++) {
    const x = 6 + i * 6;
    cilindro(g, acero, 0.15, 0.15, 1.8, x, -14, 0.4, 8);
    const p = poner(g, platoPeq, blanco, x, -14, 2.2);
    p.rotation.x = -0.8;
    p.rotation.z = 0.3;
  }
  bloque(g, 'industrial', 14, 8, 4, 16, -4, 0.4);
  caja(g, std('#8E969A', 0.5, 0.6), 1.2, 6, 0.6, 2, 2, 4.4);
  return normalizar(g, {tipo: 'espacio'});
};

/** Etapa de cohete con perfil de revolución y textura (u alrededor, v de abajo arriba). */
const geoEtapa = (perfil: [number, number][], lados = 32) => {
  const g = new THREE.LatheGeometry(perfil.map(([r, z]) => new THREE.Vector2(Math.max(1e-4, r), z)), lados);
  // LatheGeometry pone v según el índice del perfil: se rehace por altura real.
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  const z0 = perfil[0][1];
  const z1 = perfil[perfil.length - 1][1];
  for (let i = 0; i < p.count; i++) uv.setY(i, (p.getY(i) - z0) / (z1 - z0));
  return conAO(g.rotateX(Math.PI / 2), false);
};

/** Motores (9 toberas: 8 en corona + 1 central, como un Falcon 9). */
const motores = (g: THREE.Object3D, z: number) => {
  const tobera = memo('tobera', () => torno([[0.2, 1.2], [0.35, 0.9], [0.45, 0.4], [0.5, 0]], 16));
  const m = std('#3A3B3D', 0.35, 0.85);
  const lugares: number[][] = [[0, 0, z]];
  for (let i = 0; i < 8; i++) lugares.push([Math.cos(i * Math.PI / 4) * 1.15, Math.sin(i * Math.PI / 4) * 1.15, z]);
  repetir(g, tobera, m, lugares);
  cilindro(g, std('#2E2F31', 0.6, 0.5), 1.83, 1.83, 0.5, 0, 0, z + 1.2, 32);
};

/**
 * Cohete reutilizable de dos etapas (genérico, proporciones de Falcon 9 Block 5): 70 m de alto, 3,66 m de diámetro,
 * cofia de 5,2 × 13 m, interetapa negra, aletas de rejilla plegadas y 4 patas de aterrizaje recogidas. Sobre la
 * mesa de lanzamiento con torre erectora de celosía. Sin logotipos.
 */
const cohete = () => {
  const g = new THREE.Group();
  const blanco = std('#F3F3F1', 0.45, 0.1);
  const negro = std('#232426', 0.5, 0.3);
  caja(g, hormigon(1), 34, 34, 4, 0, -4, 0);
  caja(g, std('#3C3E40', 0.9), 8, 14, 4.05, 0, -12, 0).castShadow = false; // foso de llamas
  caja(g, std('#8B9195', 0.5, 0.6), 9, 9, 2, 0, 0, 4);
  const z0 = 6;
  motores(g, z0);
  const R = 1.83;
  poner(g, geoEtapa([[R, 0], [R, 41.2]], 40), blanco, 0, 0, z0 + 1.7);
  poner(g, geoEtapa([[R, 0], [R, 6.7]], 40), negro, 0, 0, z0 + 1.7 + 41.2);
  // Segunda etapa y cofia ojival.
  const zs = z0 + 1.7 + 47.9;
  poner(g, geoEtapa([[R, 0], [R, 8]], 40), blanco, 0, 0, zs);
  const Rf = 2.6;
  const perfil: [number, number][] = [[R, 0], [Rf, 1.6], [Rf, 7.2]];
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    perfil.push([Rf * Math.sqrt(1 - t * t) * (1 - 0.06 * t), 7.2 + t * 5.9]);
  }
  poner(g, geoEtapa(perfil, 40), blanco, 0, 0, zs + 8);
  // Patas recogidas (fibra de carbono negra) y aletas de rejilla plegadas.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const p = caja(g, negro, 1.1, 0.35, 9.5, Math.cos(a) * (R + 0.12), Math.sin(a) * (R + 0.12), z0 + 1.2);
    p.rotation.z = a + Math.PI / 2;
    const f = caja(g, std('#5B5E61', 0.4, 0.8), 1.2, 0.25, 1.6, Math.cos(a) * (R + 0.15), Math.sin(a) * (R + 0.15), z0 + 1.7 + 40.4);
    f.rotation.z = a + Math.PI / 2;
  }
  // Torre erectora (celosía) a un lado, con brazos al cohete.
  const acero = std('#9CA2A6', 0.5, 0.7);
  const tx = 8;
  const alto = 64;
  for (const [dx, dy] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) caja(g, acero, 0.5, 0.5, alto, tx + dx, dy, 4);
  for (let z = 8; z < alto + 4; z += 4) {
    for (const [a, b] of [[[-1.6, -1.6], [1.6, -1.6]], [[1.6, -1.6], [1.6, 1.6]], [[1.6, 1.6], [-1.6, 1.6]], [[-1.6, 1.6], [-1.6, -1.6]]]) {
      barra(g, acero, new THREE.Vector3(tx + a[0], a[1], z), new THREE.Vector3(tx + b[0], b[1], z), 0.12, 4);
      barra(g, acero, new THREE.Vector3(tx + a[0], a[1], z - 4), new THREE.Vector3(tx + b[0], b[1], z), 0.08, 4);
    }
  }
  for (const z of [30, 50]) caja(g, acero, 5, 1.2, 1.2, tx - 3.3, 0, z);
  baliza(g, tx, 0, alto + 4.5, 0.9);
  return normalizar(g, {tipo: 'espacio'});
};

/**
 * Primera etapa recuperada tras aterrizar (genérica, tipo Falcon 9): 47,7 m con interetapa, patas desplegadas
 * (envergadura ~18 m), aletas de rejilla abiertas y hollín de reentrada. Sobre una plataforma de aterrizaje.
 */
const coheteAterrizado = () => {
  const g = new THREE.Group();
  poner(g, memo('zonaAterrizaje', () => conAO(new THREE.CylinderGeometry(24, 24, 1, 64).rotateX(Math.PI / 2).translate(0, 0, 0.5), false)),
    hormigon(3), 0, 0, 0);
  poner(g, memo('anilloLZ', () => conAO(new THREE.RingGeometry(16, 17.6, 64), false)), std('#E9E6E0', 0.9), 0, 0, 1.03);
  poner(g, memo('anilloLZ2', () => conAO(new THREE.RingGeometry(5, 6.2, 48), false)), std('#E9E6E0', 0.9), 0, 0, 1.03);
  const z0 = 1 + 2.4;
  motores(g, z0 - 1.2);
  const R = 1.83;
  const hollin = mat('hollin', () => new THREE.MeshStandardMaterial({map: texHollin(), roughness: 0.6, metalness: 0.1, vertexColors: true}));
  poner(g, geoEtapa([[R, 0], [R, 41.2]], 40), hollin, 0, 0, z0 + 0.5);
  poner(g, geoEtapa([[R, 0], [R, 6.5], [R * 0.9, 6.7]], 40), std('#202123', 0.55, 0.3), 0, 0, z0 + 41.7);
  const negro = std('#26272A', 0.5, 0.35);
  const acero = std('#6B7074', 0.4, 0.8);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const c = Math.cos(a);
    const s = Math.sin(a);
    // Pata: viga de la bisagra baja al pie, y puntal telescópico desde más arriba.
    barra(g, negro, new THREE.Vector3(c * R, s * R, z0 + 1), new THREE.Vector3(c * 9, s * 9, 1.2), 0.42, 6);
    barra(g, acero, new THREE.Vector3(c * R, s * R, z0 + 9), new THREE.Vector3(c * 6.4, s * 6.4, 2.8), 0.2, 6);
    poner(g, memo('pie', () => conAO(new THREE.CylinderGeometry(0.9, 1.1, 0.4, 12).rotateX(Math.PI / 2).translate(0, 0, 0.2), false)),
      acero, c * 9, s * 9, 1);
    // Aleta de rejilla abierta en horizontal.
    const f = caja(g, acero, 1.6, 1.2, 0.3, c * (R + 0.8), s * (R + 0.8), z0 + 40.6);
    f.rotation.z = a + Math.PI / 2;
  }
  return normalizar(g, {tipo: 'espacio'});
};

// ── AGRICULTURA ──────────────────────────────────────────────────────────────────

/**
 * Complejo de silos de grano: 6 silos de chapa ondulada (14 m de diámetro, 20 m al alero, tejado cónico), torre de
 * elevación de 45 m con galerías de cinta a cada silo, secadero y báscula de camiones. Medidas típicas del Medio
 * Oeste de EE. UU. / Pampa.
 */
const silos = () => {
  const g = new THREE.Group();
  caja(g, hormigon(2), 110, 80, 0.3, 0, 0, 0).castShadow = false;
  const z0 = 0.3;
  const chapa = mat('chapaSilo', () => {
    const t = texOndulada().clone();
    t.repeat.set(10, 3);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({map: t, bumpMap: t, bumpScale: 1.5, roughness: 0.35, metalness: 0.75, vertexColors: true});
  });
  const tejado = std('#D2D5D6', 0.35, 0.75);
  const lugares: [number, number][] = [[-30, 14], [-12, 14], [6, 14], [-30, -6], [-12, -6], [6, -6]];
  for (const [x, y] of lugares) {
    cilindro(g, std('#B6B6B0', 0.9), 7.6, 7.6, 1, x, y, z0, 40);
    poner(g, geoCil(7, 7, 20, 40), [chapa, tejado, tejado], x, y, z0 + 1);
    poner(g, memo('tejadoSilo', () => torno([[7.3, 0], [7.3, 0.3], [1.2, 5.2], [0.8, 5.6], [0, 5.7]], 40)), tejado, x, y, z0 + 21);
    cilindro(g, tejado, 0.9, 0.9, 1.2, x, y, z0 + 26.4, 12);
  }
  // Elevador de cangilones (torre de celosía) con los tubos de distribución a cada silo.
  const acero = std('#9EA4A7', 0.5, 0.7);
  elevadorGrano(g, 25, 4, z0, 45);
  for (const [x, y] of lugares) barra(g, acero, new THREE.Vector3(25, 4, z0 + 46), new THREE.Vector3(x, y, z0 + 27), 0.4, 10);
  // Secadero de columna y báscula de camiones con el camión de grano encima.
  secadero(g, 40, -14, z0);
  caja(g, std('#7A7D80', 0.6, 0.4), 4.5, 22, 0.4, 42, 26, z0);
  camionGrano(g, 42, 26, z0 + 0.4, 0);
  return normalizar(g, {tipo: 'agricultura'});
};

// ── VEHÍCULOS PESADOS: piezas comunes ────────────────────────────────────────────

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
const rejilla = () => mat('rejilla', () => new THREE.MeshStandardMaterial({map: texRejilla(), roughness: 0.6, metalness: 0.5, vertexColors: true}));

/** Desgaste de pintura: motas de barro, arañazos claros y chorretones (se multiplica por el color). */
const texDesgaste = () => lienzo('desgaste', 512, 512, (c, w, h) => {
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
const pinturaMaquina = (color: string, desgaste = true) => mat(`pm${color}|${desgaste}`, () => new THREE.MeshPhysicalMaterial({
  color, map: desgaste ? texDesgaste() : null, roughness: 0.42, metalness: 0.12, clearcoat: 0.55, clearcoatRoughness: 0.3,
  vertexColors: true}));

const vidrioCabina = () => mat('vidrioCabina', () => new THREE.MeshPhysicalMaterial({color: '#25343E', roughness: 0.04, metalness: 0.1,
  transparent: true, opacity: 0.62, clearcoat: 1, envMapIntensity: 1.6, vertexColors: true}));

/**
 * Barro y polvo en el color de vértice: pardo junto al suelo, limpio a partir de `limpio` metros (z local, que en
 * estas piezas es la altura real: las geometrías se hornean en su sitio).
 */
const ensuciar = (geo: THREE.BufferGeometry, limpio: number, semilla = 1) => {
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
const cajaS = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number, limpio = 1.5,
  radio = 0.14) => poner(g, memo(`rs${w}|${l}|${h}|${z}|${limpio}|${radio}`, () => ensuciar(new RoundedBoxGeometry(w, l, h, 3,
  Math.min(w, l, h) * radio).translate(0, 0, z + h / 2), limpio, Math.round(z * 10 + h * 7))), m, x, y, 0);

/**
 * Perfil lateral (y, z) extruido a lo ancho (x), centrado en x, con bisel y normales suavizadas en los cantos.
 * Es la forma de capós, carrocerías, cajas de volteo y plataformas de corte.
 */
const perfil = (clave: string, puntos: [number, number][], ancho: number, bisel = 0.05, limpio = 1.5) => memo(`pf${clave}`, () => {
  const s = new THREE.Shape(puntos.map(([y, z]) => new THREE.Vector2(y, z)));
  const fondo = Math.max(0.01, ancho - 2 * bisel);
  const geo = new THREE.ExtrudeGeometry(s, {depth: fondo, bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel * 0.8,
    bevelSegments: 3, curveSegments: 16});
  // (sx, sy, sz) → (x = sz, y = sx, z = sy): el perfil queda en el plano y-z y se extruye a lo largo de x.
  geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)).translate(-fondo / 2, 0, 0);
  return ensuciar(toCreasedNormals(geo, 0.6), limpio, clave.length);
});

/** Guardabarros: sector de corona (y, z) alrededor del eje (yc, zc), de θ0 a θ1 (0 = hacia delante). */
const guardabarros = (clave: string, yc: number, zc: number, r: number, grosor: number, ancho: number, t0: number, t1: number) => {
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
const ruedaReal = (g: THREE.Object3D, R: number, ancho: number, fraccionLlanta: number, x: number, y: number, z: number, colorLlanta: string) => {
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
const faro = () => luz('#FFF4D6', 1.6);

/** Paneles perforados del secadero de columna (tesela 2 × 2 m): agujeros en rejilla, junta de panel y polvo. */
const texSecadero = () => lienzo('secadero', 128, 128, (c, w, h) => {
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(30,34,38,0.55)';
  for (let y = 4; y < h; y += 6) for (let x = (y / 6) % 2 ? 3 : 0; x < w; x += 6) c.fillRect(x, y, 2, 2);
  c.fillStyle = 'rgba(40,40,40,0.5)';
  c.fillRect(0, 0, w, 2);
  c.fillRect(0, 0, 2, h);
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(200,180,120,0)');
  g.addColorStop(1, 'rgba(200,180,120,0.25)');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
});

/**
 * Camión de grano (rígido de tres ejes con caja tolva): capó largo y cabina por perfil, caja de laterales inclinados
 * con la lona recogida y el grano asomando, ruedas de verdad (gemelas detrás). ≈ 10,5 × 2,55 × 3,3 m. Morro hacia +y.
 */
const camionGrano = (g: THREE.Object3D, x: number, y: number, z: number, giro: number) => {
  const c = new THREE.Group();
  c.position.set(x, y, z);
  c.rotation.z = giro;
  g.add(c);
  const rojo = pinturaMaquina('#9D2F24');
  const negro = std('#1F2123', 0.55, 0.4);
  cajaS(c, negro, 0.95, 9.6, 0.32, 0, -0.4, 0.72, 1.0);
  poner(c, perfil('capoGrano', [[2.5, 0.95], [4.55, 0.95], [4.95, 1.15], [5.0, 1.75], [4.8, 1.98], [2.5, 2.12]], 2.0, 0.08, 1.2), rojo);
  poner(c, perfil('cabinaGrano', [[0.9, 0.95], [2.6, 0.95], [2.6, 2.1], [2.42, 3.05], [2.25, 3.15], [0.9, 3.15]], 2.45, 0.09, 1.2), rojo);
  caja(c, vidrioCabina(), 2.1, 0.06, 0.78, 0, 2.54, 2.2);
  for (const s of [-1, 1]) {
    caja(c, vidrioCabina(), 0.04, 1.1, 0.72, s * 1.24, 1.9, 2.2);
    barra(c, negro, new THREE.Vector3(s * 1.2, 2.45, 2.6), new THREE.Vector3(s * 1.55, 2.6, 2.55), 0.02);
    caja(c, negro, 0.08, 0.14, 0.42, s * 1.57, 2.6, 2.15);
    caja(c, faro(), 0.22, 0.05, 0.12, s * 0.75, 5.0, 1.45);
  }
  caja(c, rejilla(), 1.2, 0.05, 0.75, 0, 5.0, 1.12);
  cajaS(c, negro, 2.4, 0.3, 0.3, 0, 5.1, 0.6, 1.0);
  cilindro(c, std('#2A2B2D', 0.35, 0.8), 0.07, 0.07, 1.8, 1.05, 0.75, 1.5, 12);
  // Caja tolva: sección trapecial (laterales inclinados abajo) extruida a lo largo; grano y lona recogida arriba.
  const tolva = poner(c, perfil('tolvaGrano', [[-0.55, 1.15], [0.55, 1.15], [1.27, 1.75], [1.27, 3.25], [-1.27, 3.25], [-1.27, 1.75]], 6.8, 0.06, 1.6),
    rojo, 0, -3.15, 0);
  tolva.rotation.z = Math.PI / 2;
  cajaS(c, std('#D8B45C', 0.95), 2.35, 6.6, 0.28, 0, -3.15, 3.06, 0, 0.45);
  poner(c, geoCilY(0.13, 6.8, 12), std('#3B4A3C', 0.8), 1.2, -3.15, 3.38);
  for (let k = 0; k < 5; k++) caja(c, std('#7A2219', 0.5, 0.3), 2.6, 0.08, 1.4, 0, -6.2 + k * 1.52, 1.85);
  // Ruedas: delantera simple, tándem trasero con gemelas.
  for (const s of [-1, 1]) {
    ruedaReal(c, 0.52, 0.32, 0.55, s * 1.0, 3.7, 0.52, '#C9CBCD');
    for (const yy of [-4.0, -5.35]) {
      ruedaReal(c, 0.52, 0.3, 0.55, s * 1.05, yy, 0.52, '#C9CBCD');
      ruedaReal(c, 0.52, 0.3, 0.55, s * 0.72, yy, 0.52, '#C9CBCD');
    }
  }
};

/**
 * Elevador de granos: torre de celosía de 45 m con los dos conductos del elevador de cangilones (subida y bajada)
 * dentro, escalera de gato, casa de cabeza con tejado a dos aguas y su barandilla; los tubos de distribución salen de
 * la cabeza a cada silo.
 */
const elevadorGrano = (g: THREE.Object3D, x: number, y: number, z: number, alto: number) => {
  const amarillo = pinturaMaquina('#C9A43A');
  const acero = std('#9EA4A7', 0.5, 0.7);
  const a = 1.6;
  const V = (dx: number, dy: number, dz: number) => new THREE.Vector3(x + dx, y + dy, z + dz);
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) barra(g, amarillo, V(sx * a, sy * a, 0), V(sx * a, sy * a, alto), 0.14, 6);
  for (let zz = 0; zz < alto; zz += 3) {
    for (const [p, q] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) {
      barra(g, amarillo, V(p[0] * a, p[1] * a, zz + 3), V(q[0] * a, q[1] * a, zz + 3), 0.06, 4);
      barra(g, amarillo, V(p[0] * a, p[1] * a, zz), V(q[0] * a, q[1] * a, zz + 3), 0.05, 4);
    }
  }
  for (const dx of [-0.55, 0.55]) cajaS(g, amarillo, 0.75, 1.0, alto - 1, x + dx, y, z, 0.5, 0.2);
  for (const dy of [-0.25, 0.25]) barra(g, acero, V(a + 0.45, dy, 0.3), V(a + 0.45, dy, alto), 0.03, 4);
  // Casa de cabeza: caseta con tejado a dos aguas, barandilla del rellano.
  cajaS(g, amarillo, 6, 5, 3.6, x, y, z + alto, 0, 0.06);
  poner(g, perfil('tejadoElevador', [[-2.75, 0], [2.75, 0], [0, 1.6]], 6.4, 0.04, 0), std('#8E9396', 0.45, 0.6), x, y, z + alto + 3.6);
  caja(g, std('#5A5F64', 0.5, 0.4), 7.4, 6.4, 0.15, x, y, z + alto - 0.15);
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) barra(g, acero, V(sx * 3.7, sy * 3.2, alto), V(sx * 3.7, sy * 3.2, alto + 1.1), 0.03, 4);
  for (const [p, q] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) {
    barra(g, acero, V(p[0] * 3.7, p[1] * 3.2, alto + 1.1), V(q[0] * 3.7, q[1] * 3.2, alto + 1.1), 0.03, 4);
  }
};

/** Secadero de columna (torre de paneles perforados) con su plenum, quemador, ventiladores y escalera de gato. */
const secadero = (g: THREE.Object3D, x: number, y: number, z: number) => {
  const azul = mat('secaderoAzul', () => {
    const t = texSecadero().clone();
    t.repeat.set(3, 12);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({color: '#4A79A6', map: t, bumpMap: t, bumpScale: 1, roughness: 0.5, metalness: 0.5, vertexColors: true});
  });
  cajaS(g, std('#7A7D80', 0.6, 0.4), 7, 11, 1.2, x, y, z, 0.8);
  cajaS(g, azul, 6, 10, 22, x, y, z + 1.2, 0, 0.04);
  cajaS(g, pinturaMaquina('#D8D6CE'), 6.6, 10.6, 1.4, x, y, z + 23.2, 0, 0.1);
  poner(g, perfil('cumbreraSecadero', [[-5.3, 0], [5.3, 0], [0, 1.1]], 6.6, 0.04, 0), std('#8E9396', 0.45, 0.6), x, y, z + 24.6);
  // Plenum del quemador y dos ventiladores de tubo en la cara de tierra.
  cajaS(g, pinturaMaquina('#D8D6CE'), 2.2, 6, 4.5, x + 4.1, y, z, 0.8);
  for (const dy of [-1.6, 1.6]) {
    poner(g, geoCilX(1.05, 2.2, 24), pinturaMaquina('#D8D6CE'), x + 6.3, y + dy, z + 2.2);
    poner(g, geoCilX(0.85, 0.05, 20), rejilla(), x + 7.42, y + dy, z + 2.2);
  }
  const acero = std('#9EA4A7', 0.5, 0.7);
  for (const dy of [-0.25, 0.25]) barra(g, acero, new THREE.Vector3(x - 3.2, y + 4 + dy, z + 1.2), new THREE.Vector3(x - 3.2, y + 4 + dy, z + 24), 0.03, 4);
};

// ── AGRICULTURA: tractor y cosechadora ───────────────────────────────────────────

/**
 * Tractor de gran potencia (proporciones de la clase John Deere 8R, ~300–400 CV): 6 m con contrapesos, 3,0 m de
 * ancho, 3,4 m al techo; ruedas traseras de 2,05 m (710/70R42) y delanteras de 1,6 m. Capó con rejilla, cabina
 * de cristal con montantes, guardabarros, escape vertical y enganche tripuntal. Verde y amarillo genéricos, sin marca.
 */
const tractor = () => {
  const g = new THREE.Group();
  const verde = pinturaMaquina('#3B7D2C');
  const amarillo = pinturaMaquina('#E5B526', false);
  const negro = std('#1F2123', 0.55, 0.4);
  const acero = std('#4B4F52', 0.4, 0.75);
  const yR = -1.25;
  const RR = 1.025;
  const yF = 1.85;
  const RF = 0.8;
  // Bastidor, motor y transmisión.
  cajaS(g, negro, 0.9, 3.5, 0.5, 0, 0.6, 0.55);
  cajaS(g, negro, 1.05, 1.35, 0.95, 0, yR, 0.55);
  poner(g, geoCilX(0.2, 1.75, 14), negro, 0, yR, RR);
  poner(g, geoCilX(0.13, 1.55, 12), negro, 0, yF, RF);
  cajaS(g, acero, 0.55, 2.4, 0.42, 0, 1.0, 0.95);
  // Capó: sube hacia la cabina, morro redondeado; franja amarilla a cada lado.
  poner(g, perfil('capoTractor', [[-0.35, 1.05], [2.6, 1.05], [2.86, 1.25], [2.92, 1.78], [2.76, 2.02], [-0.35, 2.2]], 1.06, 0.08, 1.2), verde);
  for (const s of [-1, 1]) caja(g, amarillo, 0.025, 2.7, 0.07, s * 0.535, 1.2, 1.88);
  caja(g, rejilla(), 0.82, 0.06, 0.66, 0, 2.93, 1.22);
  caja(g, rejilla(), 0.025, 0.9, 0.42, 0.535, 2.2, 1.3);
  caja(g, rejilla(), 0.025, 0.9, 0.42, -0.535, 2.2, 1.3);
  for (const s of [-1, 1]) caja(g, faro(), 0.18, 0.05, 0.09, s * 0.28, 2.95, 1.9);
  // Contrapesos delanteros en su soporte.
  cajaS(g, negro, 1.0, 0.35, 0.3, 0, 3.0, 0.62);
  repetir(g, memo('contrapeso', () => conAO(new RoundedBoxGeometry(0.1, 0.5, 0.55, 2, 0.03).translate(0, 0, 0.275), true, 0.7, 0.55)),
    std('#3E4245', 0.5, 0.5), Array.from({length: 8}, (_, i) => [-0.42 + i * 0.12, 3.25, 0.62]));
  // Cabina: base, cristal, montantes, techo con luces de trabajo, escalones y retrovisores.
  const yc = -1.08;
  cajaS(g, verde, 1.6, 1.95, 0.32, 0, yc, 1.72, 1.2);
  cajaS(g, vidrioCabina(), 1.52, 1.88, 1.22, 0, yc, 2.04, 0, 0.06);
  for (const [px, py] of [[-0.76, yc - 0.92], [0.76, yc - 0.92], [-0.76, yc + 0.92], [0.76, yc + 0.92]]) {
    cajaS(g, negro, 0.08, 0.08, 1.24, px, py, 2.03, 0);
  }
  caja(g, negro, 1.56, 0.06, 0.06, 0, yc + 0.92, 2.6);
  cajaS(g, verde, 1.86, 2.2, 0.2, 0, yc - 0.03, 3.25, 0, 0.3);
  cajaS(g, std('#E9E8E2', 0.5), 1.6, 1.9, 0.08, 0, yc - 0.03, 3.45, 0, 0.3);
  for (const s of [-1, -0.35, 0.35, 1]) caja(g, faro(), 0.16, 0.05, 0.08, s * 0.7, yc + 1.08, 3.3);
  for (let i = 0; i < 3; i++) caja(g, acero, 0.32, 0.26, 0.04, -0.9, yc + 0.2, 0.75 + i * 0.36);
  barra(g, negro, new THREE.Vector3(-0.97, yc + 0.35, 0.7), new THREE.Vector3(-0.92, yc + 0.35, 1.9), 0.02);
  for (const s of [-1, 1]) {
    barra(g, negro, new THREE.Vector3(s * 0.78, yc + 0.85, 2.9), new THREE.Vector3(s * 1.15, yc + 0.95, 2.75), 0.025);
    caja(g, negro, 0.06, 0.12, 0.3, s * 1.17, yc + 0.95, 2.55);
  }
  // Guardabarros traseros y delanteros.
  for (const s of [-1, 1]) {
    poner(g, guardabarros('gbTrasero', yR, RR, RR + 0.07, 0.05, 0.8, 0.2, Math.PI - 0.15), verde, s * 1.16, 0, 0);
    poner(g, guardabarros('gbDelantero', yF, RF, RF + 0.07, 0.04, 0.62, 0.45, Math.PI - 0.6), verde, s * 1.02, 0, 0);
  }
  // Escape vertical con codo, delante de la cabina a la derecha.
  cilindro(g, negro, 0.11, 0.11, 0.55, 0.42, -0.05, 1.95, 14);
  cilindro(g, std('#2A2B2D', 0.35, 0.8), 0.065, 0.065, 1.0, 0.42, -0.05, 2.5, 12);
  barra(g, std('#2A2B2D', 0.35, 0.8), new THREE.Vector3(0.42, -0.05, 3.48), new THREE.Vector3(0.42, -0.25, 3.6), 0.065, 12);
  // Enganche tripuntal y barra de tiro.
  const hierro = std('#2B2D2F', 0.5, 0.6);
  for (const s of [-1, 1]) {
    barra(g, hierro, new THREE.Vector3(s * 0.38, yR - 0.55, 0.72), new THREE.Vector3(s * 0.45, yR - 1.35, 0.55), 0.05);
    barra(g, hierro, new THREE.Vector3(s * 0.3, yR - 0.5, 1.45), new THREE.Vector3(s * 0.35, yR - 1.05, 1.3), 0.05);
    barra(g, hierro, new THREE.Vector3(s * 0.35, yR - 1.0, 1.3), new THREE.Vector3(s * 0.42, yR - 1.0, 0.62), 0.035);
    poner(g, geoCilX(0.06, 0.1, 10), amarillo, s * 0.47, yR - 1.37, 0.55);
  }
  barra(g, hierro, new THREE.Vector3(0, yR - 0.55, 1.35), new THREE.Vector3(0, yR - 1.3, 1.05), 0.055);
  caja(g, hierro, 0.18, 0.9, 0.1, 0, yR - 0.75, 0.5);
  poner(g, geoCilY(0.05, 0.25, 10), acero, 0, yR - 0.75, 0.82);
  // Ruedas: traseras con llanta amarilla, delanteras más pequeñas.
  for (const s of [-1, 1]) {
    ruedaReal(g, RR, 0.71, 0.6, s * 1.16, yR, RR, '#E5B526');
    ruedaReal(g, RF, 0.6, 0.6, s * 1.02, yF, RF, '#E5B526');
  }
  return normalizar(g, {tipo: 'agricultura'});
};

/**
 * Cosechadora de cereal de clase 7 (~8,8 m de largo sin plataforma, 3,9 m al techo de la tolva, plataforma de corte
 * de 10,7 m): canal alimentador, plataforma con molinete y barra de corte, tolva de grano llena, cabina acristalada,
 * carcasa del rotor con criba rotativa, tubo de descarga plegado, esparcidor trasero y ruedas motrices de 2 m.
 */
const cosechadora = () => {
  const g = new THREE.Group();
  const verde = pinturaMaquina('#3B7D2C');
  const amarillo = pinturaMaquina('#E5B526', false);
  const negro = std('#1F2123', 0.55, 0.4);
  const acero = std('#9CA2A6', 0.3, 0.85);
  // Chasis y carrocería principal (perfil lateral: trasera inclinada, techo del rotor, frente bajo la cabina).
  cajaS(g, negro, 2.2, 6.2, 0.5, 0, -1.0, 0.55);
  poner(g, perfil('cuerpoCosechadora', [[-4.1, 0.95], [-4.35, 1.5], [-4.2, 2.45], [-3.6, 3.2], [1.4, 3.25], [2.35, 2.85], [2.55, 0.95]],
    2.7, 0.08, 1.4), verde);
  // Rejillas del compartimento del motor y criba rotativa.
  for (const s of [-1, 1]) caja(g, rejilla(), 0.03, 1.6, 0.9, s * 1.36, -2.6, 1.75);
  poner(g, geoCilX(0.55, 0.12, 28), mat('criba', () => new THREE.MeshStandardMaterial({map: texRejilla(), roughness: 0.5, metalness: 0.6,
    vertexColors: true})), 1.4, -3.0, 2.65);
  // Tolva de grano con borde y el grano asomando.
  poner(g, perfil('tolvaCosechadora', [[-1.6, 3.2], [1.6, 3.2], [1.95, 4.0], [-1.95, 4.0]], 3.1, 0.05, 0), verde);
  caja(g, std('#C9A24A', 1), 2.9, 3.6, 0.04, 0, 0.0, 4.04);
  poner(g, memo('monton', () => conAO(new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1.3, 1.6, 0.35), true, 0.85, 0.3)),
    std('#C9A24A', 1), 0, 0, 4.05);
  for (const [w, l, x, y] of [[3.2, 0.08, 0, 1.92], [3.2, 0.08, 0, -1.92], [0.08, 3.9, 1.6, 0], [0.08, 3.9, -1.6, 0]]) {
    caja(g, verde, w, l, 0.12, x, y, 4.02);
  }
  // Cabina centrada sobre el canal: plataforma, cristal, montantes y techo blanco con luces.
  const yc = 2.7;
  cajaS(g, verde, 1.95, 1.75, 0.3, 0, yc, 2.75, 1.0);
  cajaS(g, vidrioCabina(), 1.72, 1.5, 1.25, 0, yc + 0.05, 3.05, 0, 0.06);
  for (const [px, py] of [[-0.86, yc - 0.7], [0.86, yc - 0.7], [-0.86, yc + 0.8], [0.86, yc + 0.8]]) cajaS(g, negro, 0.08, 0.08, 1.27, px, py, 3.04, 0);
  cajaS(g, std('#ECEBE5', 0.45), 2.0, 1.85, 0.22, 0, yc + 0.05, 4.28, 0, 0.3);
  for (const s of [-0.75, -0.25, 0.25, 0.75]) caja(g, faro(), 0.18, 0.05, 0.08, s, yc + 0.98, 4.33);
  // Escalera de acceso a la izquierda.
  for (let i = 0; i < 5; i++) caja(g, acero, 0.5, 0.25, 0.04, -1.25, 2.1 - i * 0.05, 0.55 + i * 0.45);
  for (const dy of [-0.14, 0.14]) barra(g, negro, new THREE.Vector3(-1.5, 2.1 + dy, 0.5), new THREE.Vector3(-1.5, 1.95 + dy, 2.9), 0.025);
  // Canal alimentador inclinado hacia la plataforma.
  const canal = new THREE.Group();
  canal.position.set(0, 2.45, 1.95);
  canal.rotation.x = -0.46;
  g.add(canal);
  cajaS(canal, verde, 1.35, 2.15, 0.85, 0, 1.05, -0.42, 0, 0.12);
  // Plataforma de corte: bandeja con pared trasera, sinfín, barra de corte, divisores y molinete.
  poner(g, perfil('plataforma', [[4.1, 0.3], [5.95, 0.2], [6.02, 0.3], [4.75, 0.55], [4.45, 1.4], [4.1, 1.4]], 10.6, 0.04, 0.6), verde);
  poner(g, geoCilX(0.3, 10.1, 16), std('#5E8F3D', 0.5, 0.2), 0, 4.8, 0.82);
  poner(g, geoCilX(0.035, 10.6, 8), acero, 0, 6.0, 0.27);
  repetir(g, memo('dedoCorte', () => conAO(new THREE.ConeGeometry(0.03, 0.18, 5).rotateX(-Math.PI / 2).translate(0, 0.09, 0), false)), acero,
    Array.from({length: 70}, (_, i) => [-5.2 + i * 0.15, 6.02, 0.27]));
  for (const s of [-1, 1]) poner(g, perfil('divisor', [[4.1, 0.3], [6.5, 0.2], [4.5, 1.55], [4.1, 1.55]], 0.08, 0.02, 0.4), verde, s * 5.32, 0, 0);
  const molinete = new THREE.Group();
  molinete.position.set(0, 5.25, 1.55);
  g.add(molinete);
  poner(molinete, geoCilX(0.08, 10.3, 10), amarillo);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    poner(molinete, geoCilX(0.035, 10.2, 8), amarillo, 0, Math.cos(a) * 0.58, Math.sin(a) * 0.58);
    for (const xs of [-5.0, -1.7, 1.7, 5.0]) {
      barra(molinete, amarillo, new THREE.Vector3(xs, 0, 0), new THREE.Vector3(xs, Math.cos(a) * 0.58, Math.sin(a) * 0.58), 0.022, 5);
    }
  }
  for (const s of [-1, 1]) barra(g, verde, new THREE.Vector3(s * 5.15, 4.3, 1.4), new THREE.Vector3(s * 5.15, 5.25, 1.55), 0.06);
  // Tubo de descarga plegado a lo largo del costado izquierdo, con su cuna y el codo de salida.
  barra(g, verde, new THREE.Vector3(-1.3, -1.5, 3.85), new THREE.Vector3(-1.8, 3.4, 3.7), 0.2, 14);
  barra(g, verde, new THREE.Vector3(-1.8, 3.4, 3.7), new THREE.Vector3(-1.82, 3.75, 3.3), 0.17, 12);
  barra(g, negro, new THREE.Vector3(-1.45, 1.9, 2.75), new THREE.Vector3(-1.72, 2.4, 3.55), 0.05);
  // Esparcidor de paja trasero (dos discos) y escape.
  cajaS(g, negro, 2.2, 0.6, 0.45, 0, -4.4, 0.95, 0);
  for (const s of [-1, 1]) cilindro(g, acero, 0.4, 0.4, 0.06, s * 0.55, -4.45, 0.9, 16);
  cilindro(g, std('#2A2B2D', 0.35, 0.8), 0.08, 0.08, 0.9, 0.9, -3.3, 3.2, 12);
  // Ruedas: motrices grandes delante, directrices detrás.
  for (const s of [-1, 1]) {
    ruedaReal(g, 1.0, 0.8, 0.58, s * 1.77, 1.2, 1.0, '#E5B526');
    ruedaReal(g, 0.7, 0.55, 0.58, s * 1.42, -3.0, 0.7, '#E5B526');
    poner(g, guardabarros('gbCosechadora', 1.2, 1.0, 1.07, 0.04, 0.85, 0.1, Math.PI - 0.1), verde, s * 1.77, 0, 0);
  }
  return normalizar(g, {tipo: 'agricultura'});
};

// ── MINERÍA ──────────────────────────────────────────────────────────────────────

/**
 * Mina a cielo abierto (cobre/hierro): corta elíptica de ~1 200 × 900 m y 220 m de profundidad en 11 bancos de
 * 20 m, con escombreras alrededor, lago ácido en el fondo y planta de proceso en el borde. Para que nada quede bajo
 * el plano del mapa, la corta se excava en una meseta elevada (el borde está a +220 m y el fondo a +8 m). Las cortas
 * reales llegan a 4 km × 1,2 km de hondo (Bingham Canyon); esta es mediana.
 */
const mina = () => {
  const g = new THREE.Group();
  const A = 600;
  const B = 450;
  const H = 228;
  const bancos = 11;
  const N = 160;
  const ruido = (t: number) => 1 + 0.06 * Math.sin(3 * t + 1) + 0.035 * Math.sin(5 * t + 2.3) + 0.02 * Math.sin(9 * t + 0.7);
  // Perfil radial (s = fracción del radio de la elipse, z, color).
  type P = [number, number, string];
  const tramos: P[][] = [];
  tramos.push([[1.75, 0, '#C4A67F'], [1.38, H * 0.97, '#B08A63']]); // talud exterior de escombrera
  tramos.push([[1.38, H * 0.97, '#B89C78'], [1.0, H, '#C2A27A']]); // meseta
  let s = 1.0;
  let z = H;
  const dh = (H - 8) / bancos;
  const r = azar(91);
  const bermas: [number, number][] = [];
  for (let i = 0; i < bancos; i++) {
    const cara = i < 4 ? (i % 2 ? '#A0623E' : '#8E5637') : i < 8 ? (i % 2 ? '#7E6E5E' : '#6E6052') : (i % 2 ? '#6A6D6A' : '#5C605E');
    const berma = i < 4 ? '#C59A6E' : i < 8 ? '#A89580' : '#8F8D86';
    const s2 = s - 0.022;
    const z2 = z - dh;
    tramos.push([[s, z, cara], [s2, z2, mezcla(cara, '#000000', 0.12)]]);
    const s3 = s2 - (0.045 + r() * 0.02) * (1 - i / (bancos + 4));
    tramos.push([[s2, z2, berma], [s3, z2, berma]]);
    bermas.push([(s2 + s3) / 2, z2]);
    s = s3;
    z = z2;
  }
  tramos.push([[s, z, '#6B6862'], [0, z, '#6B6862']]);
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  for (const [k, tr] of tramos.entries()) {
    const base = pos.length / 3;
    for (let j = 0; j <= N; j++) {
      const t = (j / N) * Math.PI * 2;
      const rr = ruido(t);
      for (const [sp, zp, colr] of tr) {
        // Corta descentrada hacia +x para que el fondo no quede simétrico.
        const ox = (1 - Math.min(1, sp)) * 60;
        pos.push(Math.cos(t) * A * sp * rr + ox, Math.sin(t) * B * sp * rr, zp + (k === 0 && sp > 1.5 ? 0 : 0));
        c.set(colr).multiplyScalar(0.92 + r() * 0.16);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let j = 0; j < N; j++) {
      const a = base + j * 2;
      const b = a + 2;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // Algunos tramos salen con la cara hacia abajo según el sentido del perfil: material a dos caras.
  const roca = mat('roca', () => new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.97, side: THREE.DoubleSide}));
  poner(g, geo, roca).receiveShadow = true;
  // Lago del fondo.
  poner(g, memo('lagoMina', () => conAO(new THREE.CircleGeometry(1, 40).scale(A * s * 0.75, B * s * 0.75, 1), false)),
    mat('aguaMina', () => new THREE.MeshPhysicalMaterial({color: '#4E9C92', roughness: 0.1, clearcoat: 1, vertexColors: true})),
    60 * (1 - s) + 10, 0, z + 0.6);
  // Planta de proceso, cinta y acopio en la meseta.
  const zp = H;
  bloque(g, 'industrial', 120, 60, 40, -A * 1.18, 0, zp);
  bloque(g, 'industrial', 60, 40, 28, -A * 1.18, 75, zp);
  for (let i = 0; i < 3; i++) cilindro(g, std('#B9BCBC', 0.5, 0.6), 14, 14, 24, -A * 1.18 + 60 + i * 34, -70, zp, 24);
  poner(g, memo('acopio', () => conAO(new THREE.ConeGeometry(55, 50, 32).rotateX(Math.PI / 2).translate(0, 0, 25), true, 0.6, 50)),
    std('#5E5650', 1), -A * 1.18 + 10, 130, zp);
  barra(g, std('#9EA4A7', 0.5, 0.6), new THREE.Vector3(-A * 1.18 + 30, 30, zp + 40), new THREE.Vector3(-A * 1.18 + 10, 130, zp + 48), 3, 6);
  // Más detalle (cadenas de valor, 27-10): balsa de relaves junto a la planta (agua turquesa lechosa con su dique),
  // pala eléctrica en el fondo de la corta y cinta transportadora hasta la planta.
  poner(g, memo('diqueRelaves', () => conAO(new THREE.TorusGeometry(1, 0.06, 6, 40).scale(170, 110, 60).translate(0, 0, 3), true, 0.7, 8)),
    std('#B59C7C', 1), -A * 1.18, -260, zp);
  poner(g, memo('relaves', () => conAO(new THREE.CircleGeometry(1, 40).scale(165, 105, 1), false)),
    mat('aguaRelaves', () => new THREE.MeshPhysicalMaterial({color: '#9CC9C0', roughness: 0.25, clearcoat: 0.6, vertexColors: true})), -A * 1.18, -260, zp + 2);
  const pala = std('#D9A21E', 0.55, 0.2);
  const xP = 60 * (1 - s) + 10 + A * s * 0.5;
  caja(g, pala, 26, 18, 14, xP, 0, z + 2);
  caja(g, std('#2E3033', 0.8), 30, 22, 4, xP, 0, z);
  barra(g, pala, new THREE.Vector3(xP + 10, 0, z + 14), new THREE.Vector3(xP + 40, 0, z + 34), 2.2, 6);
  caja(g, std('#3A3C3F', 0.6, 0.5), 8, 8, 7, xP + 42, 0, z + 26);
  barra(g, std('#9EA4A7', 0.5, 0.6), new THREE.Vector3(-A * 1.18 + 60, 0, zp + 20), new THREE.Vector3(-A * 0.98, 0, zp + 4), 2.5, 6);
  // Camiones en las bermas (escala real: casi invisibles, como en una foto aérea).
  // Camión simplificado (a esta escala ocupa pocos píxeles; el modelo completo multiplicaría por 7 sus triángulos).
  const camion = (() => {
    const c = new THREE.Group();
    const am = std('#E3AE1B', 0.5, 0.2);
    caja(c, am, 9, 10, 3.2, 0, -1.5, 4.2);
    caja(c, am, 9.4, 4, 0.3, 0, 5.2, 7.4);
    caja(c, am, 6, 3, 2.5, 0, 5.5, 2.2);
    caja(c, std('#6F5A4B', 1), 8, 9, 0.8, 0, -1.8, 7.2);
    for (const [x, y] of [[-3.6, 4], [3.6, 4], [-3.6, -3.2], [3.6, -3.2]]) poner(c, geoCilX(2, 2.6, 10), std('#222326', 0.9), x, y, 2);
    return normalizar(c);
  })();
  // (×1,6 sobre la escala real para que asomen en los planos cercanos.)
  for (let i = 0; i < 7; i++) {
    const t = 0.5 + i * 0.85;
    const [sp, zb] = bermas[1 + i];
    const cm = camion.clone();
    cm.scale.setScalar(15.1 * 1.6);
    cm.position.set(Math.cos(t) * A * sp * ruido(t) + (1 - sp) * 60, Math.sin(t) * B * sp * ruido(t), zb);
    cm.rotation.z = t;
    g.add(cm);
  }
  return normalizar(g, {tipo: 'mineria'});
};

/**
 * Camión minero de 360–400 t (clase Cat 797F / Komatsu 980E): 15,1 m de largo, ~9,6 m de ancho, 7,7 m a la visera;
 * ruedas de 4 m (59/80R63), gemelas detrás. Caja de volteo con costillas y visera sobre la cabina, plataforma
 * delantera con escalera diagonal y barandillas, rejilla del radiador, cabina a la izquierda, carga de mineral.
 * Amarillo genérico con barro y desgaste. El ancho de vía trasero está algo ajustado (±5 %) para el ancho total.
 */
const camionMinero = () => {
  const g = new THREE.Group();
  const amarillo = pinturaMaquina('#E8B21C');
  const negro = std('#232528', 0.6, 0.4);
  const acero = std('#7C8185', 0.4, 0.75);
  const yF = 4.0;
  const yT = -3.2;
  const R = 2.0;
  // Bastidor, eje trasero y mandos finales.
  for (const s of [-1, 1]) cajaS(g, negro, 0.6, 11, 1.3, s * 1.1, -0.6, 1.6, 2.5);
  poner(g, geoCilX(0.8, 4.6, 20), negro, 0, yT, 2.0);
  cajaS(g, amarillo, 3.0, 4.2, 2.4, 0, 3.6, 2.3, 3.5);
  // Módulo del radiador con rejilla, parachoques y focos.
  cajaS(g, amarillo, 3.6, 1.6, 3.0, 0, 6.0, 1.9, 3.5);
  caja(g, rejilla(), 3.0, 0.06, 2.4, 0, 6.82, 2.2);
  cajaS(g, amarillo, 5.4, 0.8, 0.8, 0, 6.65, 1.1, 2.0);
  for (const s of [-1, 1]) caja(g, faro(), 0.5, 0.06, 0.3, s * 2.2, 7.06, 1.35);
  // Plataforma superior a todo el ancho, con barandillas.
  cajaS(g, amarillo, 9.2, 3.6, 0.28, 0, 5.0, 4.85, 5, 0.3);
  const baranda = std('#E8B21C', 0.5, 0.2);
  for (let i = 0; i <= 8; i++) barra(g, baranda, new THREE.Vector3(-4.4 + i * 1.1, 6.72, 5.1), new THREE.Vector3(-4.4 + i * 1.1, 6.72, 6.15), 0.04);
  barra(g, baranda, new THREE.Vector3(-4.4, 6.72, 6.15), new THREE.Vector3(4.4, 6.72, 6.15), 0.045);
  barra(g, baranda, new THREE.Vector3(-4.4, 6.72, 5.65), new THREE.Vector3(4.4, 6.72, 5.65), 0.035);
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 3; i++) barra(g, baranda, new THREE.Vector3(s * 4.5, 3.4 + i * 1.1, 5.1), new THREE.Vector3(s * 4.5, 3.4 + i * 1.1, 6.15), 0.04);
    barra(g, baranda, new THREE.Vector3(s * 4.5, 3.4, 6.15), new THREE.Vector3(s * 4.5, 6.72, 6.15), 0.045);
  }
  // Escalera diagonal por delante de la rejilla (de abajo a la derecha a la plataforma, a la izquierda).
  const n = 11;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    caja(g, acero, 0.36, 0.9, 0.06, 3.9 - t * 4.6, 7.25, 0.9 + t * 3.9);
  }
  for (const dy of [-0.48, 0.48]) {
    barra(g, negro, new THREE.Vector3(4.1, 7.25 + dy, 0.85), new THREE.Vector3(-0.9, 7.25 + dy, 4.85), 0.05);
  }
  barra(g, baranda, new THREE.Vector3(4.1, 7.73, 1.9), new THREE.Vector3(-0.9, 7.73, 5.9), 0.04);
  for (let i = 0; i < 4; i++) {
    const t = i / 3;
    barra(g, baranda, new THREE.Vector3(4.1 - t * 5, 7.73, 0.85 + t * 4.0), new THREE.Vector3(4.1 - t * 5, 7.73, 1.9 + t * 4.0), 0.035);
  }
  // Cabina a la izquierda, filtros de aire y escapes a la derecha.
  cajaS(g, amarillo, 2.6, 2.4, 0.6, -3.15, 5.15, 5.13, 0, 0.2);
  cajaS(g, vidrioCabina(), 2.48, 2.28, 1.25, -3.15, 5.15, 5.72, 0, 0.06);
  for (const [px, py] of [[-4.42, 4.0], [-1.88, 4.0], [-4.42, 6.3], [-1.88, 6.3]]) cajaS(g, amarillo, 0.12, 0.12, 1.27, px, py, 5.72, 0);
  cajaS(g, amarillo, 2.75, 2.55, 0.25, -3.15, 5.15, 6.97, 0, 0.25);
  for (const x of [1.6, 2.6]) {
    cilindro(g, std('#3A3C3F', 0.5, 0.5), 0.38, 0.38, 1.1, x, 4.2, 5.13, 18);
    cilindro(g, std('#2A2B2D', 0.35, 0.8), 0.12, 0.12, 1.6, x + 0.5, 3.5, 5.13, 10);
  }
  // Caja de volteo (en coordenadas reales): el suelo pasa por encima de las ruedas traseras (4 m) y sube hacia
  // delante; costados con costillas, frontal y visera sobre la cabina.
  const zb = 4.15;
  const z = (pts: [number, number][]) => pts.map(([y, h]) => [y, h + zb] as [number, number]);
  poner(g, perfil('sueloVolquete', z([[-7.7, 1.0], [-7.2, 0.05], [3.0, 0.45], [3.0, 0.85], [-7.0, 0.45], [-7.5, 1.2]]), 8.8, 0.06, 5), amarillo);
  const alto = (y: number) => 2.4 + (y + 6.6) * (0.9 / 9.6);
  for (const s of [-1, 1]) {
    poner(g, perfil('ladoVolquete', z([[-7.45, 0.25], [3.0, 0.6], [3.0, 3.3], [-6.6, 2.4], [-7.6, 1.3]]), 0.3, 0.05, 5), amarillo, s * 4.45, 0, 0);
    for (let i = 0; i < 6; i++) {
      const y = -6.2 + i * 1.75;
      cajaS(g, amarillo, 0.22, 0.3, alto(y) - 0.7, s * 4.68, y, zb + 0.45, 5, 0.3);
    }
    barra(g, std('#D9A214', 0.5, 0.2), new THREE.Vector3(s * 4.62, -6.6, zb + 2.45), new THREE.Vector3(s * 4.62, 3.0, zb + 3.32), 0.16, 8);
  }
  cajaS(g, amarillo, 9.2, 0.35, 3.0, 0, 3.0, zb + 0.4, 5, 0.1);
  cajaS(g, amarillo, 9.5, 4.2, 0.3, 0, 5.15, zb + 3.3, 0, 0.2);
  for (let i = 0; i < 4; i++) caja(g, std('#D9A214', 0.5, 0.2), 9.2, 0.18, 0.3, 0, 3.6 + i * 1.05, zb + 3.0);
  // Cilindros de elevación entre bastidor y caja.
  for (const s of [-1, 1]) barra(g, acero, new THREE.Vector3(s * 1.6, 1.2, 2.6), new THREE.Vector3(s * 1.8, -0.6, zb + 0.2), 0.22, 10);
  // Carga de mineral: montón irregular, sombreado facetado.
  poner(g, memo('cargaMineral', () => {
    // Icosaedro (sin polo que deje una estrella) aplastado: la mitad de abajo se pega al suelo de la caja.
    const geo = new THREE.IcosahedronGeometry(1, 3);
    const p = geo.getAttribute('position');
    const r = azar(17);
    const ruidoV = (x: number, y: number, z: number) => Math.sin(x * 5.1 + y * 3.3) * Math.sin(y * 4.7 - z * 2.9 + 1.3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const k = 1 + 0.1 * ruidoV(x, y, z);
      p.setXYZ(i, x * 4.15 * k, y * 5.0 * k, Math.max(0, z) * 1.7 * k);
    }
    geo.computeVertexNormals();
    const c = new Float32Array(p.count * 3);
    const tonos = ['#7A6252', '#8B735F', '#6B584B', '#94806C', '#5E5047'].map((x) => new THREE.Color(x));
    for (let i = 0; i < p.count; i++) {
      const t = tonos[(r() * tonos.length) | 0];
      c.set([t.r, t.g, t.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return geo.translate(0, -2.0, zb + 1.9);
  }), std('#FFFFFF', 1, 0, true));
  // Ruedas: delanteras simples, traseras gemelas.
  for (const s of [-1, 1]) {
    ruedaReal(g, R, 1.4, 0.55, s * 3.55, yF, R, '#D9A214');
    ruedaReal(g, R, 1.4, 0.55, s * 2.85, yT, R, '#D9A214');
    ruedaReal(g, R, 1.4, 0.55, s * 4.3, yT, R, '#D9A214');
  }
  return normalizar(g, {tipo: 'mineria'});
};

// ── AEROPUERTO ───────────────────────────────────────────────────────────────────

/**
 * Aeropuerto: terminal de 320 × 70 m con cubierta abovedada y fachada de vidrio, 6 pasarelas de embarque, plataforma
 * con marcas y torre de control de 86 m con fanal acristalado. Medidas de un aeropuerto regional grande.
 */
const aeropuerto = () => {
  const g = new THREE.Group();
  // Plataforma con líneas de rodaje.
  const tex = lienzo('plataforma', 512, 256, (c, w, h) => {
    c.fillStyle = '#B9B8B2';
    c.fillRect(0, 0, w, h);
    const r = azar(17);
    for (let i = 0; i < 2000; i++) {
      c.fillStyle = `rgba(0,0,0,${r() * 0.05})`;
      c.fillRect(r() * w, r() * h, 3, 3);
    }
    c.strokeStyle = '#E3B92C';
    c.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.moveTo(50 + i * 80, 0);
      c.lineTo(50 + i * 80, h * 0.7);
      c.quadraticCurveTo(50 + i * 80, h * 0.85, 50 + i * 80 + 40, h * 0.85);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(0, h * 0.85);
    c.lineTo(w, h * 0.85);
    c.stroke();
  });
  caja(g, [std('#A8A7A1'), std('#A8A7A1'), std('#A8A7A1'), std('#A8A7A1'),
    mat('plataforma', () => new THREE.MeshStandardMaterial({map: tex, roughness: 0.95, vertexColors: true})), std('#A8A7A1')],
  420, 220, 0.4, 0, 30, 0).castShadow = false;
  const z0 = 0.4;
  // Terminal: zócalo acristalado y bóveda metálica.
  bloque(g, 'vidrio', 320, 70, 14, 0, -40, z0);
  poner(g, memo('boveda', () => conAO(new THREE.CylinderGeometry(42, 42, 330, 48, 1, false, -0.85, 1.7)
    .rotateZ(Math.PI / 2).scale(1, 1, 0.42).translate(0, 0, -42 * 0.42 * Math.cos(0.85)), true, 0.8, 8)),
  std('#D9DCDC', 0.3, 0.75), 0, -40, z0 + 14);
  // Pasarelas de embarque.
  for (let i = 0; i < 6; i++) {
    const x = -125 + i * 50;
    caja(g, std('#C7CCCF', 0.45, 0.5), 4, 28, 3.6, x, 9, z0 + 4);
    cilindro(g, std('#7E8487', 0.5, 0.6), 0.5, 0.5, 4, x, 20, z0, 8);
  }
  // Vehículos de servicio.
  repetir(g, memo('servicio', () => new THREE.BoxGeometry(2.4, 6, 2.4).translate(0, 0, 1.2)), std('#F2F2EE', 0.5, 0.2),
    Array.from({length: 8}, (_, i) => [-140 + i * 38, 45 + (i % 3) * 9, z0, (i % 2) * 1.2]));
  // Torre de control.
  const tx = 170;
  const ty = 95;
  cilindro(g, std('#C9CACB', 0.65), 6, 4.6, 70, tx, ty, z0, 20);
  caja(g, std('#BFC0C1', 0.7), 10, 10, 8, tx, ty, z0);
  cilindro(g, std('#E6E6E3', 0.5), 7.5, 9.5, 4, tx, ty, z0 + 70, 12);
  const fanal = mat('fanal', () => new THREE.MeshPhysicalMaterial({color: '#3A5466', roughness: 0.05, metalness: 0.4, clearcoat: 1,
    emissive: '#8FD0FF', emissiveIntensity: 0, vertexColors: true}));
  fanal.userData.luzDia = 0;
  fanal.userData.luzNoche = 0.6;
  cilindro(g, fanal, 9.5, 11, 6, tx, ty, z0 + 74, 12);
  cilindro(g, std('#E6E6E3', 0.5), 11.4, 8, 2, tx, ty, z0 + 80, 12);
  antena(g, tx, ty, z0 + 82, 10, 0.4);
  poner(g, memo('radarTorre', () => conAO(new THREE.SphereGeometry(2.4, 16, 12).translate(0, 0, 2.4), false)), std('#F4F4F0', 0.5), tx + 6, ty, z0 + 82);
  aparcamiento(g, 160, 60, -60, -120, 0.75, 61);
  return normalizar(g, {tipo: 'transporte'});
};

// ── Catálogo ─────────────────────────────────────────────────────────────────────

/** Cada pieza estrena sus materiales (así se puede fundir una sin tocar a las demás). */
const nueva = (f: () => THREE.Group) => () => {
  const antes = mats;
  mats = new Map();
  try {
    return f();
  } finally {
    mats = antes;
  }
};

export const CIVILES_CIUDAD: Record<string, () => THREE.Group> = Object.fromEntries(Object.entries({
  skyline, 'edificio-residencial': edificioResidencial, hospital, 'centro-datos': centroDatos, 'fabrica-chips': fabricaChips,
  gigafabrica, 'campus-tecnologico': campusTecnologico, 'satelite-internet': sateliteStarlink, 'satelite-gps': sateliteGps,
  constelacion, 'estacion-terrena': estacionTerrena, cohete, 'cohete-aterrizado': coheteAterrizado, silos, tractor,
  cosechadora, mina, 'camion-minero': camionMinero, aeropuerto,
}).map(([k, f]) => [k, nueva(f)]));

/** Rótulo en español de cada pieza. */
export const NOMBRES_CIVIL_CIUDAD: Record<string, string> = {
  skyline: 'Skyline urbano', 'edificio-residencial': 'Edificio residencial', hospital: 'Hospital',
  'centro-datos': 'Centro de datos', 'fabrica-chips': 'Fábrica de chips', gigafabrica: 'Gigafábrica',
  'campus-tecnologico': 'Campus tecnológico', 'satelite-internet': 'Satélite de internet', 'satelite-gps': 'Satélite GPS',
  constelacion: 'Constelación de satélites', 'estacion-terrena': 'Estación terrena', cohete: 'Cohete reutilizable',
  'cohete-aterrizado': 'Primera etapa aterrizada', silos: 'Silos de grano', tractor: 'Tractor', cosechadora: 'Cosechadora',
  mina: 'Mina a cielo abierto', 'camion-minero': 'Camión minero', aeropuerto: 'Aeropuerto',
};

/**
 * Tamaño relativo en el mapa (mismo sentido que TAMANO_RELATIVO de modelos-reales: 1 ≈ un buque mediano). Las
 * instalaciones grandes y planas, mayores; vehículos y satélites, como un caza.
 */
export const TAMANO_CIVIL_CIUDAD: Record<string, number> = {
  skyline: 1.5, 'edificio-residencial': 0.9, hospital: 1.15, 'centro-datos': 1.3, 'fabrica-chips': 1.3, gigafabrica: 1.6,
  'campus-tecnologico': 1.45, 'satelite-internet': 0.6, 'satelite-gps': 0.6, constelacion: 1.1, 'estacion-terrena': 0.9,
  cohete: 1.2, 'cohete-aterrizado': 1.0, silos: 1.0, tractor: 0.55, cosechadora: 0.65, mina: 1.7, 'camion-minero': 0.6,
  aeropuerto: 1.4,
};

/** Altura de vuelo (en largos de la pieza) de lo que no apoya en el suelo. */
export const ALTURA_CIVIL_CIUDAD: Record<string, number> = {'satelite-internet': 0.6, 'satelite-gps': 0.6, constelacion: 0.4};

/**
 * Variante nocturna: enciende (o apaga) las ventanas, señales y fanales. Las balizas rojas brillan siempre, más de
 * noche. Recorre los materiales de la pieza (cada pieza tiene los suyos).
 */
export const nocheCivil = (pieza: THREE.Object3D, noche: boolean) => {
  pieza.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (!m) return;
    for (const x of Array.isArray(m) ? m : [m]) {
      const s = x as THREE.MeshStandardMaterial;
      if (s.userData.luzNoche === undefined) continue;
      s.emissiveIntensity = noche ? s.userData.luzNoche : (s.userData.luzDia ?? 0);
    }
  });
};

/** Triángulos de una pieza (contando instancias), para el catálogo y los presupuestos de render. */
export const triangulos = (pieza: THREE.Object3D) => {
  let n = 0;
  pieza.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = m.geometry;
    const t = (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3;
    n += t * ((o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1);
  });
  return Math.round(n);
};
