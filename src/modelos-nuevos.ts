// Piezas 3D nuevas: el lanzamiento de Starship (Super Heavy, Starship, torre de lanzamiento) y la Cúpula de Hierro
// (lanzador de 20 Tamir, radar EL/M-2084 y el propio Tamir).
// Mismo criterio que src/modelos-reales.ts: se construyen en metros, con las medidas públicas de la pieza real, y
// acabado de maqueta de atlas (pintura mate, sombreado plano, sin texturas fotográficas). Ejes: x = derecha,
// y = adelante (morro), z = arriba. Los cohetes se construyen DE PIE (eje z), con la base en z = 0, porque así es como
// se ven en una plataforma; el Tamir, tumbado (morro hacia +y) como el misil del catálogo.
//
// Medidas (fuentes públicas; ver el informe de la rama):
// - Super Heavy: 71 m (Bloque 1/2; 72,3 m el Bloque 3), 9 m de diámetro, 33 Raptor (13 centrales + 20 en el anillo).
// - Starship (segunda etapa): 52,1 m (Bloque 2; 50,3 m el Bloque 1), 9 m de diámetro, 6 motores (3 Raptor + 3 RVac).
// - Torre de lanzamiento («Mechazilla»): ~145 m con el pararrayos; mesa de lanzamiento a ~20 m. Aproximado.
// - Tamir: 3 m de largo, 160 mm de diámetro, 90 kg. Lanzador: hasta 20 Tamir. Las cotas del remolque y del radar
//   EL/M-2084 no se publican: son estimaciones a partir de fotografías.
import * as THREE from 'three';
import * as K from './kit-vehiculos';
import {enConjunto} from './fusion3d';
import {pintarChapaDeposito, pintarHormigonPlataforma} from './hormigon-plataforma';

// ── Materiales y utilidades ───────────────────────────────────────────────────────

const mats = new Map<string, THREE.Material>();
const pintura = (color: string, rugosidad = 0.85, metal = 0.05, plano = true) => {
  const k = `${color}|${rugosidad}|${metal}|${plano}`;
  let m = mats.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({color, roughness: rugosidad, metalness: metal, flatShading: plano});
    mats.set(k, m);
  }
  return m;
};

const texturas = new Map<string, THREE.CanvasTexture>();
/** Azar con semilla: las texturas salen iguales en cada carga (vista previa y render idénticos). */
let semilla = 1;
const azar = () => {
  semilla = (semilla * 16807) % 2147483647;
  return (semilla - 1) / 2147483646;
};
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
    texturas.set(clave, t);
  }
  return t;
};

const poner = (g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(x, y, z);
  g.add(o);
  return o;
};

/** Caja con centro en (x, y) y base en z. */
const caja = (g: THREE.Object3D, mat: THREE.Material, ancho: number, largo: number, alto: number, x: number, y: number, z: number) =>
  poner(g, new THREE.BoxGeometry(ancho, largo, alto).translate(0, 0, alto / 2), mat, x, y, z);

/** Tronco de pirámide con base w × l en z y techo encogido (kw, kl) y corrido dy (cabinas con la frente inclinada). */
const tronco = (g: THREE.Object3D, mat: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number,
  kw = 0.94, kl = 0.8, dy = -0.1) => {
  const b = [[-w / 2, -l / 2, 0], [w / 2, -l / 2, 0], [w / 2, l / 2, 0], [-w / 2, l / 2, 0]];
  const t = b.map(([px, py]) => [px * kw, py * kl + dy * l, h]);
  const caras = [[t[0], t[1], t[2], t[3]], [b[0], b[1], t[1], t[0]], [b[1], b[2], t[2], t[1]], [b[2], b[3], t[3], t[2]], [b[3], b[0], t[0], t[3]]];
  const pos: number[] = [];
  for (const [p, q, r, u] of caras) pos.push(...p, ...q, ...r, ...p, ...r, ...u);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return poner(g, geo, mat, x, y, z);
};

/** Cilindro vertical (eje z) con base en z. */
const cilindro = (g: THREE.Object3D, mat: THREE.Material, r1: number, r2: number, h: number, x: number, y: number, z: number,
  lados = 16, abierto = false) =>
  poner(g, new THREE.CylinderGeometry(r2, r1, h, lados, 1, abierto).rotateX(Math.PI / 2).translate(0, 0, h / 2), mat, x, y, z);

/** Sólido de revolución vertical: perfil [z, radio] de abajo arriba. */
const torno = (g: THREE.Object3D, mat: THREE.Material, perfil: [number, number][], lados = 32, z = 0) =>
  poner(g, new THREE.LatheGeometry(perfil.map(([h, r]) => new THREE.Vector2(Math.max(0.0001, r), h)), lados).rotateX(Math.PI / 2),
    mat, 0, 0, z);

/** Sólido de revolución a lo largo de y (misiles): perfil [y, radio]. */
const tornoY = (g: THREE.Object3D, mat: THREE.Material, perfil: [number, number][], lados = 14) =>
  poner(g, new THREE.LatheGeometry(perfil.map(([y, r]) => new THREE.Vector2(Math.max(0.0001, r), y)), lados), mat);

/** Placa plana: contorno en el plano (a, b) con grosor; se coloca después. */
const placa = (puntos: [number, number][], grosor: number) => {
  const s = new THREE.Shape(puntos.map(([a, b]) => new THREE.Vector2(a, b)));
  return new THREE.ExtrudeGeometry(s, {depth: grosor, bevelEnabled: false}).translate(0, 0, -grosor / 2);
};

/** Barra entre dos puntos (celosías, brazos). */
const barra = (g: THREE.Object3D, mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, grueso: number) => {
  const d = new THREE.Vector3().subVectors(b, a);
  const o = poner(g, new THREE.BoxGeometry(grueso, d.length(), grueso), mat);
  o.position.copy(a).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return o;
};

// Colores de las piezas.
const ACERO = '#C3C7CB'; // acero inoxidable 304L, mate de maqueta (sin mapa de entorno, el metal real saldría negro)
const ACERO_OSCURO = '#8D9297';
const LOSETA = '#26282B'; // losetas térmicas hexagonales
const HOLLIN = '#4A4C4F';
const TORRE = '#5E6266';
const CAQUI = '#7A7556'; // lanzadores israelíes: verde caqui de arena
const CAQUI_OSCURO = '#5C5940';
const NEUMATICO = '#2B2C2E';

// ── Texturas pintadas ───────────────────────────────────────────────────────────

// ── Acero inoxidable ────────────────────────────────────────────────────────────

/**
 * Entorno que reflejan las piezas de acero: cielo claro arriba, la tierra beis del atlas abajo y dos ventanas de luz
 * (como un estudio). Va en el propio material (equirectangular; Three.js lo prefiltra al vuelo), así el acero brilla
 * igual en el banco de pruebas que en la capa del mapa, que no tiene entorno propio. Sin él, el metal saldría negro.
 */
let entorno: THREE.Texture | null = null;
export const entornoAcero = () => {
  if (entorno) return entorno;
  const w = 512;
  const h = 256;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#AFC4D8');
  g.addColorStop(0.4, '#E6EDF2');
  g.addColorStop(0.5, '#D9DAD6');
  g.addColorStop(0.53, '#9C9384');
  g.addColorStop(0.75, '#7E7464');
  g.addColorStop(1, '#5C5446');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  // Ventanas de luz (dan los brillos verticales de un cilindro pulido) y una franja oscura (el contraste de la torre).
  const ventana = (x: number, y: number, ancho: number, alto: number, a: number) => {
    const r = c.createRadialGradient(x, y, 0, x, y, Math.max(ancho, alto));
    r.addColorStop(0, `rgba(255,255,255,${a})`);
    r.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = r;
    c.fillRect(x - ancho, y - alto, ancho * 2, alto * 2);
  };
  ventana(w * 0.18, h * 0.22, 40, 30, 0.95);
  ventana(w * 0.62, h * 0.3, 60, 22, 0.7);
  c.fillStyle = 'rgba(40,44,50,0.22)';
  c.fillRect(w * 0.82, h * 0.18, 10, h * 0.32);
  const t = new THREE.CanvasTexture(cv);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  entorno = t;
  return t;
};

type OpcionesCasco = {
  /** Anillos soldados (uno cada ~1,8 m de altura). */
  anillos: number;
  /** Losetas térmicas en media circunferencia (barlovento). */
  losetas?: boolean;
  /** Hollín desde abajo hasta esta fracción de la altura. */
  hollin?: number;
  /** Banda de escarcha (fracciones de altura [desde, hasta]): los depósitos criogénicos llenos. */
  escarcha?: [number, number][];
  /** Hollín en la punta superior (anillo de separación en caliente). */
  hollinArriba?: number;
};

/**
 * Lienzos del casco: color, rugosidad/metal (verde = rugosidad, azul = metal, como glTF) y relieve. v = 0 abajo, 1 arriba;
 * u da la vuelta (u = 0 hacia −y tras girar el torno). Chapas con una pizca de tono propio, cordones de soldadura que
 * se marcan en el relieve, hollín pardo con chorreones hacia arriba, escarcha blanca mate y losetas casi negras
 * satinadas con sus juntas.
 */
const casco = (clave: string, o: OpcionesCasco) => {
  // Azar por posición (no por orden de llamada): color, rugosidad y relieve dibujan las mismas chapas y la misma escarcha.
  const az = (i: number, k: number) => {
    const v = Math.sin(i * 12.9898 + k * 78.233 + clave.length * 3.1) * 43758.5453;
    return v - Math.floor(v);
  };
  const W = 512;
  const H = 1024;
  const hacer = (tipo: 'color' | 'orm' | 'relieve') => lienzo(`casco|${clave}|${tipo}`, W, H, (c) => {
    const fila = (v: number) => H - v * H; // v (0 abajo) → y del lienzo
    // Base.
    c.fillStyle = tipo === 'color' ? '#B9BEC3' : tipo === 'orm' ? 'rgb(255,78,235)' : '#808080';
    c.fillRect(0, 0, W, H);
    // Chapas: cada anillo, con 6 chapas a lo ancho (juntas verticales desfasadas entre anillos).
    for (let i = 0; i < o.anillos; i++) {
      const y0 = fila((i + 1) / o.anillos);
      const y1 = fila(i / o.anillos);
      const desfase = az(i, 1) * W;
      for (let k = 0; k < 6; k++) {
        const x0 = (desfase + (k * W) / 6) % W;
        const tono = az(i * 7 + k, 2);
        if (tipo === 'color') c.fillStyle = `rgba(${tono < 0.5 ? '255,255,255' : '70,76,84'},${0.06 + az(i * 7 + k, 3) * 0.12})`;
        else if (tipo === 'orm') c.fillStyle = `rgba(255,${50 + Math.round(az(i * 7 + k, 3) * 40)},235,0.6)`;
        else c.fillStyle = 'rgba(128,128,128,0)';
        c.fillRect(x0, y0, W / 6, y1 - y0);
        if (x0 + W / 6 > W) c.fillRect(x0 - W, y0, W / 6, y1 - y0);
        // Junta vertical.
        c.fillStyle = tipo === 'color' ? 'rgba(80,86,92,0.35)' : tipo === 'orm' ? 'rgb(255,120,220)' : '#9A9A9A';
        c.fillRect(x0, y0, 1.5, y1 - y0);
      }
      // Cordón de soldadura circunferencial: línea oscura con brillo al lado (y en relieve).
      // Ancho (~6 px de 1024) para que el anillo siga leyéndose con el mipmap a distancia.
      c.fillStyle = tipo === 'color' ? 'rgba(58,62,68,0.75)' : tipo === 'orm' ? 'rgb(255,150,190)' : '#B4B4B4';
      c.fillRect(0, y0 - 3, W, 6);
      if (tipo === 'color') {
        c.fillStyle = 'rgba(255,255,255,0.35)';
        c.fillRect(0, y0 + 3, W, 2);
      }
    }
    // Vetas verticales del pulido (sólo color y rugosidad).
    if (tipo !== 'relieve') {
      for (let x = 0; x < W; x += 2) {
        c.fillStyle = tipo === 'color' ? `rgba(${az(x, 4) < 0.5 ? '255,255,255' : '60,64,68'},${0.02 + az(x, 5) * 0.03})`
          : `rgba(255,${40 + Math.round(az(x, 5) * 50)},240,0.25)`;
        c.fillRect(x, 0, 2, H);
      }
    }
    // Escarcha: banda blanca mate de borde irregular, con chorreones verticales.
    // Escarcha OPACA: capa blanca mate (sin metal) sobre el acero en cada depósito lleno, con el nivel del líquido
    // marcado arriba por un borde casi recto y algo de chorreón abajo; nunca deja ver el brillo del metal debajo.
    // Escarcha: ruido fractal de baja frecuencia (manchas grandes blancas y gris azuladas, mate y opacas) con parches
    // donde asoma el acero, borde del nivel irregular; los cordones de soldadura se repintan encima (como en las fotos
    // de un Super Heavy cargado: blanco escarchado a parches, con los anillos marcados).
    const ruido = (x: number, y: number, p: number) => {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const fx = x - xi;
      const fy = y - yi;
      const h = (i: number, j: number) => az(((i % p) + p) % p + j * 131, 31);
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      return (h(xi, yi) * (1 - sx) + h(xi + 1, yi) * sx) * (1 - sy) + (h(xi, yi + 1) * (1 - sx) + h(xi + 1, yi + 1) * sx) * sy;
    };
    // Periódico en x (cada octava da la vuelta en un número entero de celdas): sin costura.
    const fbm = (x: number, y: number) => 0.55 * ruido(x / 64, y / 64, W / 64) + 0.3 * ruido(x / 32, y / 32, W / 32) + 0.15 * ruido(x / 16, y / 16, W / 16);
    for (const [a, b] of o.escarcha ?? []) {
      const y0 = Math.floor(fila(b));
      const y1 = Math.ceil(fila(a));
      for (let y = y0 - 24; y < y1 + 24; y += 2) {
        for (let x = 0; x < W; x += 2) {
          const n = fbm(x, y);
          const borde = (y - y0) / 24 + (n - 0.5) * 1.6; // entra a trozos por el nivel de arriba
          const bajo = (y1 - y) / 24 + (n - 0.5) * 1.6;
          if (borde < 0 || bajo < 0 || n < 0.3) continue; // acero a la vista
          const k = Math.min(1, (n - 0.3) / 0.35);
          if (tipo === 'color') {
            const v = Math.round(178 + k * 70);
            c.fillStyle = `rgb(${v - 10},${v - 2},${Math.min(255, v + 10)})`;
          } else if (tipo === 'orm') c.fillStyle = 'rgb(255,255,0)';
          else c.fillStyle = `rgb(${120 + Math.round(k * 40)},${120 + Math.round(k * 40)},${120 + Math.round(k * 40)})`;
          c.fillRect(x, y, 2, 2);
        }
      }
      if (tipo === 'color') for (let i = 0; i < o.anillos; i++) {
        const yw = fila((i + 1) / o.anillos);
        if (yw < y0 - 24 || yw > y1 + 24) continue;
        c.fillStyle = 'rgba(120,128,138,0.7)';
        c.fillRect(0, yw - 2, W, 4);
      }
    }
    // Hollín: pardo oscuro desde abajo, con chorreones que suben.
    const hollin = (desde: number, hacia: 1 | -1) => {
      for (let x = 0; x < W; x += 2) {
        const largo = desde * (0.55 + 0.45 * az(x, 9 + hacia)) * H;
        const y = hacia > 0 ? H : 0;
        const gr = c.createLinearGradient(0, y, 0, y - hacia * largo);
        if (tipo === 'color') {
          gr.addColorStop(0, 'rgba(46,40,34,0.8)');
          gr.addColorStop(1, 'rgba(70,62,52,0)');
        } else if (tipo === 'orm') {
          gr.addColorStop(0, 'rgba(255,190,90,1)');
          gr.addColorStop(1, 'rgba(255,190,90,0)');
        } else {
          gr.addColorStop(0, 'rgba(128,128,128,0)');
          gr.addColorStop(1, 'rgba(128,128,128,0)');
        }
        c.fillStyle = gr;
        c.fillRect(x, hacia > 0 ? y - largo : 0, 2, largo);
      }
    };
    if (o.hollin) hollin(o.hollin, 1);
    if (o.hollinArriba) hollin(o.hollinArriba, -1);
    // Losetas: hexágonos casi negros, satinados (rugosidad 0,45, sin metal), con juntas finas; borde dentado.
    if (o.losetas) {
      const hex = 6;
      for (let y = -hex; y < H + hex; y += hex * 0.86) {
        const f = Math.round(y / (hex * 0.86));
        for (let x = -hex; x < W + hex; x += hex) {
          const px = x + (f % 2) * hex * 0.5;
          const u = ((px / W) % 1 + 1) % 1;
          const borde = 0.25 + Math.sin(y * 0.9) * 0.006 + (az(f * 1000 + x, 11) < 0.15 ? 0.008 : 0);
          if (u > borde && u < 1 - borde) continue;
          const v = 0.07 + az(f * 1000 + x, 12) * 0.035;
          if (tipo === 'color') c.fillStyle = `rgb(${Math.round(v * 255)},${Math.round(v * 262)},${Math.round(v * 272)})`;
          else if (tipo === 'orm') c.fillStyle = `rgb(255,${140 + Math.round(az(f * 1000 + x, 12) * 30)},0)`;
          else c.fillStyle = '#9A9A9A';
          c.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3 + Math.PI / 6;
            c.lineTo(px + Math.cos(a) * hex * 0.53, y + Math.sin(a) * hex * 0.53);
          }
          c.fill();
        }
      }
    }
  });
  const ajustar = (t: THREE.CanvasTexture, color: boolean) => {
    t.wrapS = THREE.RepeatWrapping;
    t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  };
  return {map: ajustar(hacer('color'), true), orm: ajustar(hacer('orm'), false), relieve: ajustar(hacer('relieve'), false)};
};

/** Material de acero inoxidable pulido (o de losetas) a partir de los lienzos del casco. */
const matCasco = (clave: string, o: OpcionesCasco) => {
  const t = casco(clave, o);
  return new THREE.MeshStandardMaterial({map: t.map, roughnessMap: t.orm, metalnessMap: t.orm, roughness: 1, metalness: 1,
    bumpMap: t.relieve, bumpScale: 0.8, envMap: entornoAcero(), envMapIntensity: 0.95});
};

/**
 * Aleta de rejilla (grid fin) de Super Heavy: marco en cajón de ~4 × 2,8 m y 0,6 m de canto con la celosía de
 * chapas cruzadas a ±45° (las celdas, huecas: se ve a través), en una sola geometría. Plano de la aleta: x (hacia
 * fuera) e y; canto en z.
 */
const geoRejilla = (largo: number, ancho: number, canto: number) => {
  const piezas: THREE.BufferGeometry[] = [];
  const e = 0.14; // grosor del marco
  const t = 0.05; // chapa de la celosía
  // Marco.
  for (const s of [-1, 1]) {
    piezas.push(new THREE.BoxGeometry(largo, e, canto).translate(largo / 2, s * (ancho / 2 - e / 2), 0));
    piezas.push(new THREE.BoxGeometry(e, ancho, canto).translate(largo / 2 + s * (largo / 2 - e / 2), 0, 0));
  }
  // Celosía: rectas x ± y = c, recortadas al interior del marco.
  const paso = 0.32;
  const x0 = e;
  const x1 = largo - e;
  const y0 = -ancho / 2 + e;
  const y1 = ancho / 2 - e;
  for (const sg of [1, -1]) {
    for (let c = -largo - ancho; c < largo + ancho; c += paso) {
      // Puntos de la recta y = sg·(x − c) dentro de [x0, x1] × [y0, y1].
      const xa = Math.max(x0, sg > 0 ? c + y0 : c - y1);
      const xb = Math.min(x1, sg > 0 ? c + y1 : c - y0);
      if (xb - xa < 0.05) continue;
      const a = new THREE.Vector3(xa, sg * (xa - c), 0);
      const b = new THREE.Vector3(xb, sg * (xb - c), 0);
      const d = b.clone().sub(a);
      const g = new THREE.BoxGeometry(d.length(), t, canto * 0.92);
      g.rotateZ(Math.atan2(d.y, d.x));
      g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, 0);
      piezas.push(g);
    }
  }
  return K.memo(`rejilla-sh|${largo}|${ancho}|${canto}`, () => fundir(piezas));
};

/** Junta geometrías no indexadas (o indexadas) en una. */
const fundir = (geos: THREE.BufferGeometry[]) => {
  const pos: number[] = [];
  const nor: number[] = [];
  for (const g0 of geos) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    g.computeVertexNormals();
    pos.push(...(g.attributes.position.array as Float32Array));
    nor.push(...(g.attributes.normal.array as Float32Array));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return geo;
};

/** Losetas hexagonales (flaps): lienzo que se repite, ~0,33 m por loseta, con juntas claras y algún tono distinto. */
const texLosetas = () => {
  // 8 columnas y 6 filas de hexágonos de radio 16 px: el lienzo empalma consigo mismo al repetirse.
  const t = lienzo('losetas-hex', Math.round(8 * Math.sqrt(3) * 16), 144, (c, w, h) => {
    c.fillStyle = '#4A4D52';
    c.fillRect(0, 0, w, h);
    const r = 16;
    let n = 0;
    for (let fila = -1; fila < 10; fila++) {
      for (let col = -1; col < 9; col++) {
        const x = col * r * Math.sqrt(3) * 1.0 + (fila % 2 ? (r * Math.sqrt(3)) / 2 : 0);
        const y = fila * r * 1.5;
        const v = 22 + ((n++ * 37) % 11);
        c.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
        c.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + Math.PI / 6;
          c.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9);
        }
        c.fill();
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

// ── Motores ─────────────────────────────────────────────────────────────────────

/**
 * Tobera de Raptor con la boca en z = 0 y el cuello arriba: campana por fuera de acero oscuro con los tubos de
 * refrigeración (facetas), interior pavonado (cara de dentro, más oscura y tostada por el calor), labio de la boca y
 * cuello con su bota térmica (la funda flexible que deja moverse a los motores centrales).
 */
const tobera = (g: THREE.Object3D, rBoca: number, alto: number, x: number, y: number, z: number, bota = true) => {
  const perfil = [0, 0.15, 0.35, 0.6, 0.85, 1].map((k) => new THREE.Vector2(rBoca * (0.38 + 0.62 * Math.pow(1 - k, 1.6)), k * alto));
  const fuera = K.mat('raptor-fuera', () => new THREE.MeshStandardMaterial({color: '#7E838A', roughness: 0.42, metalness: 0.55,
    flatShading: true, envMap: entornoAcero(), envMapIntensity: 0.8, side: THREE.FrontSide}));
  const dentro = K.mat('raptor-dentro', () => new THREE.MeshStandardMaterial({color: '#4B3A33', roughness: 0.6, metalness: 0.3,
    side: THREE.BackSide}));
  const geo = K.memo(`raptor|${rBoca}|${alto}`, () => new THREE.LatheGeometry(perfil, 24).rotateX(Math.PI / 2));
  const o = new THREE.Group();
  o.position.set(x, y, z);
  poner(o, geo, fuera);
  poner(o, geo, dentro);
  // Labio de la boca.
  poner(o, K.memo(`raptor-labio|${rBoca}`, () => new THREE.TorusGeometry(rBoca * 0.99, rBoca * 0.045, 6, 24)), pintura('#5C6066', 0.5, 0.4));
  if (bota) {
    // Bota térmica sobre el cuello (tela de alta temperatura, gris claro mate) y cabezal de turbobombas encima.
    poner(o, K.memo(`raptor-bota|${rBoca}`, () => new THREE.CylinderGeometry(rBoca * 0.5, rBoca * 0.62, alto * 0.28, 14, 1, true)
      .rotateX(Math.PI / 2).translate(0, 0, alto * 1.08)), pintura('#B9B6AE', 0.95));
  }
  g.add(o);
  return o;
};

/** Posiciones de los 33 Raptor de Super Heavy (3 centrales, 10 en el anillo medio, 20 en el exterior), en metros. */
export const MOTORES_SUPER_HEAVY: [number, number][] = [
  ...[0, 1, 2].map((k) => [Math.cos((k * 2 * Math.PI) / 3) * 0.95, Math.sin((k * 2 * Math.PI) / 3) * 0.95] as [number, number]),
  ...Array.from({length: 10}, (_, k) => [Math.cos((k * 2 * Math.PI) / 10) * 2.35, Math.sin((k * 2 * Math.PI) / 10) * 2.35] as [number, number]),
  ...Array.from({length: 20}, (_, k) => [Math.cos(((k + 0.5) * 2 * Math.PI) / 20) * 3.75, Math.sin(((k + 0.5) * 2 * Math.PI) / 20) * 3.75] as [number, number]),
];

// ── Super Heavy ─────────────────────────────────────────────────────────────────

// Medidas de Starship V3 / Bloque 3 (2026): pila de 124,4 m y 9 m de diámetro; Super Heavy de 72,3 m (antes 71 m) y la
// nave, con su anillo, 52,1 m. Fuente: SpaceX Starship (Wikipedia, tabla de bloques) y space.com «How SpaceX's new
// Starship V3 differs». SpaceX no publica aún una ficha oficial con el alto de la nave V3 (algunas notas hablan de
// 54–55 m): se mantiene 52,1 m, que cuadra con 124,4 − 72,3. Ver docs/starship-medidas.md.
export const ALTO_SUPER_HEAVY = 72.3;
export const ALTO_STARSHIP = 52.1;
/** Alto con el que se modeló la geometría del propulsor (Bloque 2); se estira en z hasta ALTO_SUPER_HEAVY. */
const ALTO_SH_MODELO = 71;
const R = 4.5;

/** Primera etapa Super Heavy (V3): 72,3 m × 9 m, 33 Raptor, 4 aletas de rejilla y anillo de separación en caliente. */
export const superHeavy = () => {
  const dentro = superHeavyModelo();
  dentro.scale.z = ALTO_SUPER_HEAVY / ALTO_SH_MODELO;
  const g = new THREE.Group();
  g.add(dentro);
  g.userData = dentro.userData;
  return g;
};
const superHeavyModelo = () => {
  const g = new THREE.Group();
  // 64 m de depósitos: escarcha en el de oxígeno (abajo) y en el de metano (arriba) con los depósitos llenos, hollín sobre el faldón.
  const acero = matCasco('super-heavy', {anillos: 35, hollin: 0.1, escarcha: [[0.05, 0.42], [0.5, 0.74]], hollinArriba: 0.03});
  // Faldón de motores un pelo más oscuro (hollín del encendido), con sus largueros y el labio de abajo; cuerpo y
  // depósito. Abierto por abajo: desde debajo se ven las 33 toberas.
  const hollin = pintura(HOLLIN, 0.8);
  const faldon = cilindro(g, hollin, R, R, 3.2, 0, 0, 0, 40, true);
  (faldon.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  K.repetir(g, new THREE.BoxGeometry(0.16, 0.22, 3.1).translate(0, 0, 1.55), hollin,
    Array.from({length: 40}, (_, k) => {
      const a = ((k + 0.5) / 40) * Math.PI * 2;
      return [Math.cos(a) * (R + 0.06), Math.sin(a) * (R + 0.06), 0.05, a];
    }));
  poner(g, new THREE.TorusGeometry(R + 0.04, 0.12, 6, 48), pintura('#3A3C3F', 0.7, 0.3), 0, 0, 0.08);
  // Rejillas de ventilación del compartimento de motores (cuatro, a barlovento y sotavento).
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + 0.4;
    const v = caja(g, pintura('#2A2C2F', 0.8), 1.4, 0.12, 0.9, Math.cos(a) * (R + 0.02), Math.sin(a) * (R + 0.02), 2.0);
    v.rotation.z = a + Math.PI / 2;
  }
  cilindro(g, acero, R, R, 63.8, 0, 0, 3.2, 40);
  // Anillo de separación en caliente (4 m): bandas de arriba y abajo, 24 montantes con las ventanas de escape entre
  // ellos (huecas: dentro se ve la cúpula del depósito, hollinada) y el escudo de la cúpula arriba. Las ventanas
  // brillan durante la separación en caliente (userData.luzAnillo, src/mision-starship.ts).
  const anilloMat = pintura('#55595E', 0.6, 0.35);
  cilindro(g, anilloMat, R, R, 0.55, 0, 0, 67, 40, true);
  cilindro(g, anilloMat, R, R, 0.6, 0, 0, 70.4, 40, true);
  K.repetir(g, new THREE.BoxGeometry(0.5, 0.42, 2.9).translate(0, 0, 1.45), anilloMat,
    Array.from({length: 24}, (_, k) => {
      const a = (k / 24) * Math.PI * 2;
      return [Math.cos(a) * (R - 0.16), Math.sin(a) * (R - 0.16), 67.53, a];
    }));
  const luzAnillo = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.45, R - 0.45, 2.9, 40, 1, true).rotateX(Math.PI / 2)
    .translate(0, 0, 67.55 + 1.45), new THREE.MeshStandardMaterial({color: '#1A1A1B', roughness: 0.9, emissive: '#FF7A2A',
    emissiveIntensity: 0, side: THREE.DoubleSide}));
  g.add(luzAnillo);
  // Cúpula del depósito de metano asomando por las ventanas, y escudo térmico de la cúpula (placa de arriba).
  const cupula = poner(g, new THREE.SphereGeometry(R - 0.5, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2),
    pintura('#3A3634', 0.9), 0, 0, 67.2);
  cupula.scale.z = 0.5;
  poner(g, new THREE.CircleGeometry(R, 40), pintura('#3A3D41', 0.8), 0, 0, 71);
  // Escudo térmico de los motores (piso, desde abajo) con sus juntas radiales y las 33 toberas: 13 centrales con
  // bota (se mueven) y 20 fijas en el anillo exterior, cada una en su copa protectora (protección del faldón).
  poner(g, new THREE.CircleGeometry(R * 0.98, 40).rotateX(Math.PI), pintura('#1E2023', 0.9), 0, 0, 1.6);
  K.repetir(g, new THREE.BoxGeometry(R * 0.9, 0.05, 0.04).translate(R * 0.45, 0, 0), pintura('#3B3D40', 0.8),
    Array.from({length: 10}, (_, k) => [0, 0, 1.58, (k / 10) * Math.PI * 2 + 0.3]));
  MOTORES_SUPER_HEAVY.forEach(([x, y], i) => tobera(g, 0.62, 1.6, x, y, 0, i < 13));
  const copa = K.memo('copa-raptor', () => new THREE.CylinderGeometry(0.72, 0.66, 1.1, 16, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.55));
  const copaMat = pintura('#33363A', 0.75, 0.3);
  (copaMat as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  K.repetir(g, copa, copaMat, MOTORES_SUPER_HEAVY.slice(13).map(([x, y]) => [x, y, 1.6 - 1.1 + 0.02]));
  // Quillas aerodinámicas (chines) a ambos costados, con las bandejas de cables encima.
  for (const s of [-1, 1]) {
    caja(g, pintura(ACERO_OSCURO, 0.7), 0.5, 0.9, 54, s * (R + 0.2), 0, 6);
    caja(g, pintura('#6E7378', 0.7, 0.3), 0.35, 0.6, 54, s * (R + 0.5), 0, 6);
  }
  // Cuatro aletas de rejilla bajo el anillo (en X): celosía de chapas cruzadas en un marco en cajón, de plano
  // horizontal (de cara al aire), sobre su actuador carenado en el casco.
  const rejillaMat = pintura('#43474C', 0.6, 0.45);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const f = new THREE.Group();
    // Carenado del actuador (sobre el casco) y eje de la aleta.
    K.cajaR(f, pintura('#5E6267', 0.6, 0.35), 0.9, 2.2, 2.2, 0.35, 0, -1.3);
    poner(f, new THREE.CylinderGeometry(0.22, 0.22, 0.9, 10).rotateZ(Math.PI / 2), pintura('#2F3236', 0.6, 0.5), 0.9, 0, 0);
    poner(f, geoRejilla(3.8, 2.8, 0.6), rejillaMat, 1.25, 0, 0).rotation.x = 0.12;
    f.position.set(Math.cos(a) * R, Math.sin(a) * R, 64.8);
    f.rotation.z = a;
    g.add(f);
  }
  // Pernos de captura (los palillos de la torre lo toman por aquí, bajo las aletas).
  for (const s of [-1, 1]) poner(g, new THREE.CylinderGeometry(0.3, 0.38, 1.0, 10), pintura('#2F3236', 0.6, 0.5), 0, s * (R + 0.45), 62.2);
  g.userData = {alto: ALTO_SUPER_HEAVY, radio: R, luzAnillo};
  return g;
};

// ── Starship ────────────────────────────────────────────────────────────────────

/** Segunda etapa Starship (Bloque 2): 52,1 m × 9 m, losetas en barlovento (−y), 2 alerones de proa y 2 de popa. */
export const starship = () => {
  const g = new THREE.Group();
  const casco = matCasco('starship', {anillos: 18, losetas: true, hollin: 0.06});
  const ojivaMat = matCasco('starship-ojiva', {anillos: 10, losetas: true});
  // Cuerpo cilíndrico (0–33 m) y ojiva (33–52,1 m) con el mismo lienzo: las losetas siguen hasta la punta.
  torno(g, casco, [[0, R], [33, R]], 40);
  const ojiva: [number, number][] = [];
  for (let i = 0; i <= 10; i++) {
    const k = i / 10;
    ojiva.push([33 + k * 19.1, R * Math.sqrt(Math.max(0, 1 - Math.pow(k, 1.9))) * (k < 0.98 ? 1 : 0.4)]);
  }
  torno(g, ojivaMat, ojiva, 40);
  poner(g, new THREE.CircleGeometry(R, 40).rotateX(Math.PI), pintura('#2E3034', 0.9), 0, 0, 0.6);
  // Seis motores: tres Raptor de nivel del mar (centro) y tres RVac de campana grande (fuera).
  for (let k = 0; k < 3; k++) {
    const a = (k * 2 * Math.PI) / 3;
    tobera(g, 0.62, 1.6, Math.cos(a) * 1.0, Math.sin(a) * 1.0, -0.6);
    tobera(g, 1.15, 2.6, Math.cos(a + Math.PI / 3) * 3.0, Math.sin(a + Math.PI / 3) * 3.0, -1.6);
  }
  // Alerones (flaps): dos de popa y dos de proa en la frontera barlovento/sotavento, cubiertos de losetas por la cara
  // de barlovento. Cada uno cuelga de su bisagra (eje paralelo al cohete) con su carenado (aerocover), herrajes y el
  // carenado del actuador; el pivote (userData.aletas) gira alrededor del eje para animarlos.
  const hex = texLosetas();
  const losetas = K.mat('flap-losetas', () => {
    const t = hex.clone();
    t.needsUpdate = true;
    t.repeat.set(1 / 2.3, 1 / 1.5);
    return new THREE.MeshStandardMaterial({map: t, roughness: 0.62, metalness: 0.05});
  });
  const canto = pintura('#3A3C40', 0.7, 0.2);
  // Carenados de bisagra y actuador: cubiertos de losetas (negros), como en la nave.
  const carenado = pintura(LOSETA, 0.62, 0.05, false);
  const aletas: THREE.Group[] = [];
  const aleta = (s: number, z0: number, contorno: [number, number][], grosor: number, xEje: number, yEje: number, proa: boolean) => {
    const alto = Math.max(...contorno.map((p) => p[1]));
    const piv = new THREE.Group();
    piv.position.set(s * xEje, yEje, z0);
    // Placa (losetas en las dos caras: en la cara de sotavento, acero; aquí se simplifica a losetas) con su canto.
    const geo = placa(contorno, grosor);
    const p = poner(piv, geo, [losetas, canto] as unknown as THREE.Material);
    p.rotation.set(Math.PI / 2, s < 0 ? Math.PI : 0, 0);
    p.position.x = s * 0.35;
    // Bisagra: carenado redondeado a lo largo del eje (tapa los herrajes), con sus puntas.
    const rB = proa ? 0.42 : 0.55;
    poner(piv, new THREE.CapsuleGeometry(rB, alto - 2 * rB, 4, 16).rotateX(Math.PI / 2).translate(0, 0, alto / 2), carenado);
    // Herrajes de la bisagra (tres) y carenado del actuador hacia la panza.
    for (const k of [0.2, 0.5, 0.8]) caja(piv, pintura('#5A5E63', 0.5, 0.5), rB * 2.6, 0.5, 0.35, s * rB * 0.9, 0, alto * k);
    g.add(piv);
    const act = poner(g, new THREE.CapsuleGeometry(proa ? 0.5 : 0.75, proa ? 2.2 : 3.4, 4, 12).rotateX(Math.PI / 2), carenado,
      s * (xEje - 0.55), yEje - (proa ? 0.9 : 1.2), z0 + alto * 0.45);
    act.scale.x = 0.8;
    piv.userData.lado = s;
    aletas.push(piv);
  };
  for (const s of [-1, 1]) {
    aleta(s, 1.2, [[0, 0], [3.6, 0.6], [3.6, 10.5], [0, 12.5]], 0.45, R + 0.1, -0.6, false);
    aleta(s, 36.4, [[0, 0], [2.2, 0.9], [1.6, 6.2], [0, 7.6]], 0.35, 4.0, -0.9, true);
    // Las de proa siguen la ojiva: el eje se inclina hacia dentro con ella (~6°).
    aletas[aletas.length - 1].rotation.y = -s * 0.11;
  }
  g.userData = {alto: ALTO_STARSHIP, radio: R, aletas};
  return g;
};

/** Cohete completo apilado (Super Heavy + Starship, V3): 124,4 m. */
export const pilaStarship = () => {
  const g = new THREE.Group();
  const b = superHeavy();
  const s = starship();
  s.position.z = ALTO_SUPER_HEAVY;
  g.add(b, s);
  g.userData = {alto: ALTO_SUPER_HEAVY + ALTO_STARSHIP, radio: R, booster: b, nave: s};
  // Objects tab: the two stages as SpaceX names them (Wikipedia «SpaceX Starship»: Super Heavy booster, Starship spacecraft).
  b.userData.etapa = 'Super Heavy booster';
  s.userData.etapa = 'Starship spacecraft';
  return g;
};

// ── Torre de lanzamiento ────────────────────────────────────────────────────────

/** Altura de la mesa de lanzamiento (la base de Super Heavy). Aproximada. */
export const ALTO_MESA = 20;

/**
 * Torre de integración y lanzamiento simplificada: celosía cuadrada de ~12 m y ~145 m (pararrayos incluido), carro con
 * los dos brazos («palillos») y el brazo de la nave; mesa de lanzamiento anular sobre seis patas. El eje del cohete
 * queda en (0, 0) y la torre al este (+x).
 */
export const torreLanzamiento = () => {
  const g = new THREE.Group();
  // Acero pintado gris de la torre (con oclusión en los colores de vértice) y acero claro de los brazos.
  // Acero de la torre: gris con óxido y desgaste (Starbase), poco metálico: con la luz dorada el metal muy reflectante
  // se leía marrón plano (crítico 11-11).
  const m = new THREE.MeshStandardMaterial({color: '#7A7F84', roughness: 0.62, metalness: 0.22, map: K.texDesgaste()});
  const claro = K.std('#8A8F94', 0.5, 0.55);
  const hormigon = K.std('#B9B3A7', 0.95);
  const L = 12;
  const cx = 24;
  const alto = 135;
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const esquinas: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  // Columnas en cajón con cartelas cada tramo.
  for (const [sx, sy] of esquinas) K.cajaR(g, m, 1.4, 1.4, alto, cx + (sx * L) / 2, (sy * L) / 2, 0);
  // Tramos de 9 m: viga perimetral (perfil en H aproximado) y riostras en X de tubo en cada cara.
  const tramo = 9;
  for (let z = 0; z < alto - 1; z += tramo) {
    for (let k = 0; k < 4; k++) {
      const [ax, ay] = esquinas[k];
      const [bx, by] = esquinas[(k + 1) % 4];
      const a = V(cx + (ax * L) / 2, (ay * L) / 2, z);
      const b = V(cx + (bx * L) / 2, (by * L) / 2, z);
      const d = b.clone().sub(a);
      const viga = K.caja(g, m, Math.abs(d.x) + 0.6, Math.abs(d.y) + 0.6, 0.7, (a.x + b.x) / 2, (a.y + b.y) / 2, z);
      viga.scale.set(Math.abs(d.x) > 1 ? 1 : 0.55, Math.abs(d.y) > 1 ? 1 : 0.55, 1);
      K.barra(g, m, a.clone().setZ(z + 0.7), b.clone().setZ(z + tramo), 0.22, 8);
      K.barra(g, m, b.clone().setZ(z + 0.7), a.clone().setZ(z + tramo), 0.22, 8);
      // Celosía fina (Mechazilla de Starbase): montante horizontal a media altura y riostras secundarias en X en cada
      // medio tramo, de tubo más delgado: de lejos se lee como trama densa y no como cuatro cruces de juguete.
      if (z + tramo < alto - 1) {
        const zm = z + tramo / 2;
        K.barra(g, m, a.clone().setZ(zm), b.clone().setZ(zm), 0.14, 6);
        const mid = a.clone().add(b).multiplyScalar(0.5);
        for (const [z0, z1] of [[z + 0.7, zm], [zm, z + tramo]]) {
          K.barra(g, m, a.clone().setZ(z0), mid.clone().setZ(z1), 0.1, 5);
          K.barra(g, m, mid.clone().setZ(z0), b.clone().setZ(z1), 0.1, 5);
        }
      }
    }
    // Pasarela interior cada dos tramos.
    if ((z / tramo) % 2 === 0) K.caja(g, K.rejilla(), L - 1, L - 1, 0.15, cx, 0, z + 0.3);
  }
  K.cajaR(g, m, L + 1.6, L + 1.6, 1.4, cx, 0, alto - 1.4);
  // Pararrayos y balizas.
  K.cilindro(g, claro, 0.4, 0.12, 10, cx, 0, alto, 10);
  for (const [sx, sy] of esquinas) K.caja(g, K.luz('#FF3B2E', 2), 0.5, 0.5, 0.4, cx + (sx * L) / 2, (sy * L) / 2, alto);
  // Raíles del carro: dos carriles verticales en la cara de la torre que mira al cohete, de la base a la corona, con
  // sus placas de anclaje cada tramo (el carro sube y baja por ellos con los cabrestantes de arriba).
  const xCara = cx - L / 2 - 0.9;
  for (const sy of [-1, 1]) {
    K.caja(g, claro, 0.7, 0.9, alto - 4, xCara, sy * (L / 2 - 1.6), 2);
    K.caja(g, m, 0.25, 1.6, alto - 4, xCara + 0.45, sy * (L / 2 - 1.6), 2);
    for (let z = 4; z < alto - 4; z += tramo / 2) K.caja(g, m, 1.1, 1.8, 0.5, xCara + 0.3, sy * (L / 2 - 1.6), z);
  }
  // Cabrestantes y poleas de la corona (los cables bajan al carro).
  for (const sy of [-1, 1]) {
    K.poner(g, K.geoCilY(1.3, 2.2, 18), claro, cx - L / 2 + 1.5, sy * (L / 2 - 1.6), alto - 3);
    K.barra(g, K.std('#2A2C2E', 0.6, 0.4), V(cx - L / 2 + 0.3, sy * (L / 2 - 1.6), alto - 4), V(cx - L / 2 + 0.3, sy * (L / 2 - 1.6), 102.5), 0.12, 6);
  }
  // Carro (a ~96 m, donde recoge la nave) con sus poleas, las zapatas que abrazan los raíles y los dos palillos
  // abiertos 35°: brazos en celosía cerrada (perfil que se estrecha hacia la punta) con los dos raíles de captura
  // encima, los carros amortiguadores amarillos que corren por ellos y los topes de la punta; cilindro hidráulico
  // de apertura entre el carro y cada brazo.
  K.cajaR(g, claro, L + 3.4, L + 3.4, 7.5, cx, 0, 94.5);
  for (const [sx, sy] of esquinas) K.cilindro(g, m, 0.9, 0.9, 1.4, cx + (sx * (L + 3)) / 2, (sy * (L + 3)) / 2, 102, 14);
  for (const sy of [-1, 1]) K.cajaR(g, m, 1.6, 2.4, 6.5, xCara - 0.5, sy * (L / 2 - 1.6), 95);
  const brazos: THREE.Group[] = [];
  const amarillo = K.std('#E2B52A', 0.5, 0.2);
  const hidraulico = K.std('#B8BCC0', 0.25, 0.85);
  for (const s of [-1, 1]) {
    const brazo = new THREE.Group();
    // Perfil (y, z) del brazo extendido hacia −y; luego se gira para que salga hacia −x.
    K.poner(brazo, K.perfil('palillo', [[0, -1.6], [-35, -0.6], [-35, 1.2], [0, 2.4]], 2.6, 0.12, 0), claro);
    // Raíles de captura: dos carriles sobre traviesas a lo largo del brazo y dos carros amortiguadores.
    // El lomo del brazo baja de 2,4 m (raíz) a 1,2 m (punta): los raíles lo siguen.
    const lomo = (y: number) => 2.4 + (1.2 / 35) * y;
    const pend = 1.2 / 35;
    for (let y = -4; y > -33; y -= 2.5) K.caja(brazo, m, 2.2, 0.3, 0.15, 0, y, lomo(y) - 0.02).rotation.x = pend;
    for (const dx of [-0.75, 0.75]) K.caja(brazo, m, 0.28, 30, 0.3, dx, -18.5, lomo(-18.5) + 0.1).rotation.x = pend;
    for (const y of [-14, -25]) K.cajaR(brazo, amarillo, 2.0, 3.2, 0.9, 0, y, lomo(y) + 0.38).rotation.x = pend;
    for (let k = 1; k < 8; k++) K.caja(brazo, m, 2.8, 0.25, 3.6 - k * 0.2, 0, -k * 4.2, -1.4 + k * 0.08);
    K.cajaR(brazo, m, 2.2, 2.4, 2.4, 0, -34.5, -1.0);
    // Cilindro hidráulico de apertura (camisa y vástago) por el costado de fuera del brazo, de la raíz al primer tercio.
    K.barra(brazo, hidraulico, V(s * 1.6, -0.6, 0.2), V(s * 1.6, -6.5, 0.4), 0.38, 10);
    K.barra(brazo, K.std('#E8EAEC', 0.15, 0.9), V(s * 1.6, -6.5, 0.4), V(s * 1.5, -11, 0.5), 0.2, 8);
    K.caja(brazo, m, 0.9, 1.2, 1.2, s * 1.4, -11, -0.1);
    // Abiertos hacia fuera (la punta se separa del eje del cohete): con apertura > 0 no cruzan la pila.
    brazo.rotation.z = -Math.PI / 2 - s * 0.3;
    brazo.position.set(cx - L / 2 - 1.5, s * 4.5, 98);
    brazo.userData.lado = s;
    g.add(brazo);
    brazos.push(brazo);
  }
  // Brazo de la nave (quick disconnect) a ~117 m: viga con mangueras de propelente y la placa de conexión.
  K.cajaR(g, m, 15, 2.8, 2.6, cx - L / 2 - 7.5, 0, 117);
  K.cajaR(g, claro, 1.2, 3.6, 3.4, cx - L / 2 - 15.2, 0, 116.6);
  for (const dy of [-0.7, 0.7]) {
    K.poner(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(cx - L / 2, dy, 118.4), V(cx - L / 2 - 8, dy, 119.4),
      V(cx - L / 2 - 14.5, dy, 118.6)]), 20, 0.35, 8), K.std('#2A2C2E', 0.6, 0.2));
  }
  // Mesa de lanzamiento: anillo con 20 mordazas de sujeción, seis patas en cajón y el deflector de agua debajo.
  const mesa = new THREE.Shape();
  mesa.absarc(0, 0, 9.5, 0, Math.PI * 2, false);
  mesa.holes.push(new THREE.Path().absarc(0, 0, 5.2, 0, Math.PI * 2, true) as unknown as THREE.Path);
  K.poner(g, new THREE.ExtrudeGeometry(mesa, {depth: 4, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.25, bevelSegments: 2,
    curveSegments: 48}), claro, 0, 0, ALTO_MESA - 4.25);
  K.repetir(g, new THREE.BoxGeometry(0.9, 1.6, 1.4).translate(0, 0, 0.7), m,
    Array.from({length: 20}, (_, k) => {
      const a = (k / 20) * Math.PI * 2;
      return [Math.cos(a) * 5.6, Math.sin(a) * 5.6, ALTO_MESA, a + Math.PI / 2];
    }));
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3 + Math.PI / 6;
    const pata = K.cajaR(g, m, 2.6, 2.6, ALTO_MESA - 4, Math.cos(a) * 8.6, Math.sin(a) * 8.6, 0);
    pata.rotation.z = a;
  }
  // Tablero de la mesa (OLM de Starbase, ~20 m de alto): marco en cajón cuadrado de ~30 m con las esquinas achaflanadas
  // que reparte la carga a las seis patas, faldón cónico («chine») sobre las mordazas, y el capó del brazo QD del
  // propulsor (BQD) en el lado de la torre, con las mangueras de metano y oxígeno que bajan por una pata.
  for (const [ax, ay, w, l] of [[0, -13.2, 30, 3.6], [0, 13.2, 30, 3.6], [-13.2, 0, 3.6, 23], [13.2, 0, 3.6, 23]] as const)
    K.cajaR(g, claro, w, l, 4.6, ax, ay, ALTO_MESA - 4.6);
  for (const [sx, sy] of esquinas) {
    const ch = K.cajaR(g, claro, 6.4, 3.6, 4.6, sx * 11.6, sy * 11.6, ALTO_MESA - 4.6);
    ch.rotation.z = sx * sy > 0 ? -Math.PI / 4 : Math.PI / 4;
    // Riostras del tablero a la losa (las patas en V de la mesa real).
    K.barra(g, m, V(sx * 12, sy * 12, ALTO_MESA - 4.6), V(sx * 6, sy * 6, 0.6), 0.55, 8);
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    K.barra(g, claro, V(Math.cos(a) * 9.4, Math.sin(a) * 9.4, ALTO_MESA - 2), V(Math.cos(a) * 13, Math.sin(a) * 13, ALTO_MESA - 2.3), 0.9, 8);
  }
  K.poner(g, new THREE.CylinderGeometry(5.0, 6.6, 1.6, 48, 1, true), claro, 0, 0, ALTO_MESA + 0.6).rotation.x = Math.PI / 2;
  K.cajaR(g, claro, 5, 6.5, 4.2, 7.6, 0, ALTO_MESA);
  for (const dy of [-1.4, 1.4]) K.barra(g, K.std('#2A2C2E', 0.6, 0.2), V(9.5, dy, ALTO_MESA + 1), V(cx - L / 2, dy, 4), 0.45, 8);
  // Losa de hormigón con sus juntas y la placa de acero refrigerada (deflector) bajo la mesa: doble chapa perforada
  // por la que el sistema de agua («deluge») inyecta agua contra la llama; anillo de tubería y bocas alrededor.
  // Explanada de la plataforma (Starbase, plataforma 2 de los V3): losa cuadrada de hormigón de ~150 m con juntas,
  // trinchera de llamas que sale bajo la mesa hacia el lado contrario a la torre (−x) (muros de hormigón y fondo de acero
  // ennegrecido), caminos de servicio de asfalto y vallado perimetral de malla.
  const asfalto = K.std('#4B4C4E', 0.95);
  const fondo = K.std('#2E2C2A', 0.85, 0.3);
  // Hormigón con textura (queja del 10-11: «losa gris flotante»): paños de 5 m con tono propio, manchas de agua y
  // aceite, marcas de rodadas de las grúas y polvo de arena en los bordes; y un delantal de grava y tierra compactada
  // de ~40 m que se funde con el suelo (sin borde recortado), como la explanada de Starbase vista desde el aire.
  const azar = (k: number) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const texHormigon = lienzo('hormigon-plataforma-2', 2048, 2048, (c, w, h) => {
    const img = c.createImageData(w, h);
    img.data.set(pintarHormigonPlataforma(w));
    c.putImageData(img, 0, 0);
  });
  texHormigon.anisotropy = 8;
  // Hormigón envejecido (albedo ≈ 0,35, no 0,7): con el sol real de la foto no se quema a blanco.
  const matHormigon = new THREE.MeshStandardMaterial({map: texHormigon, color: '#A8AEB4', roughness: 0.95, metalness: 0});
  K.caja(g, matHormigon, 150, 150, 0.3, 0, 0, 0.0);
  // Integración con el terreno (crítico 11-11, PC t=0: losa cuadrada pegada al suelo, sin transición). Como en Starbase
  // (fotos de LabPadre/NASASpaceflight): terraplén de grava compactada con talud 1:6 alrededor de la losa, y la carretera
  const texGrava = lienzo('grava-plataforma', 256, 256, (c, w, h) => {
    c.fillStyle = '#7C7568'; c.fillRect(0, 0, w, h);
    for (let k = 0; k < 2600; k++) {
      const v = 90 + Math.floor(azar(k + 900) * 70);
      c.fillStyle = `rgba(${v},${v - 6},${v - 16},0.6)`;
      c.fillRect(azar(k + 1300) * w, azar(k + 1700) * h, 1 + azar(k + 2100) * 2, 1 + azar(k + 2500) * 2);
    }
  });
  texGrava.wrapS = texGrava.wrapT = THREE.RepeatWrapping;
  texGrava.repeat.set(8, 8);
  const talud = new THREE.Mesh(new THREE.CylinderGeometry(150 / Math.SQRT2, 186 / Math.SQRT2, 3, 4, 1, true),
    new THREE.MeshStandardMaterial({map: texGrava, color: '#3E4535', roughness: 1, side: THREE.DoubleSide}));
  talud.rotation.x = Math.PI / 2;
  talud.rotation.y = Math.PI / 4;
  talud.position.z = -1.35;
  talud.receiveShadow = true;
  // Sin el talud a la vista: con la luz dorada y el factor de lectura salía como un marco pardo alrededor de la losa
  // (render 11-11); el delantal de tierra ya funde la losa con el suelo.
  void talud;
  // Sin carretera de acceso inventada: una vía recta de kilómetros por el bosque no es real (crítico 11-11). Si hace
  // falta, se conecta a la vía real de OpenStreetMap más cercana en el proyecto, no en la pieza.

  const texDelantal = lienzo('delantal-plataforma', 512, 512, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const r = c.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.5);
    // Tierra compactada que se funde con el suelo real (crítico 11-11: el delantal claro salía como un halo blanco
    // sobreexpuesto bajo la mesa en la foto de Necoclí). Tonos de tierra húmeda y tropical, más oscuros que el hormigón.
    r.addColorStop(0, 'rgba(96,94,82,0.6)');
    r.addColorStop(0.55, 'rgba(84,86,70,0.3)');
    r.addColorStop(1, 'rgba(80,74,56,0)');
    c.fillStyle = r;
    c.fillRect(0, 0, w, h);
    for (let k = 0; k < 600; k++) {
      c.fillStyle = `rgba(${azar(k) > 0.5 ? '96,88,72' : '180,164,136'},0.25)`;
      const x = azar(k + 101) * w; const y = azar(k + 211) * h;
      c.fillRect(x, y, 2, 2);
    }
  });
  K.poner(g, new THREE.PlaneGeometry(230, 230), new THREE.MeshStandardMaterial({map: texDelantal, color: '#B8B2A4', transparent: true,
    depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2}), 0, 0, 0.02);
  // Juntas pintadas en la textura (finas y serradas): las barras 3D de 8 cm cada 5 m se leían como baldosas (crítico 11-11).
  // Hollín: gris negro difuminado en gradiente radial desde la mesa y una lengua hacia la trinchera, sin bordes.
  const texHollin = lienzo('hollin-plataforma', 512, 512, (c, w, h) => {
    const cx0 = w / 2;
    const cy0 = h / 2;
    const r = c.createRadialGradient(cx0, cy0, 0, cx0, cy0, w * 0.26);
    r.addColorStop(0, 'rgba(20,19,18,1)');
    r.addColorStop(0.35, 'rgba(30,29,28,0.85)');
    r.addColorStop(0.7, 'rgba(45,43,41,0.4)');
    r.addColorStop(1, 'rgba(50,48,46,0)');
    c.fillStyle = r;
    c.fillRect(0, 0, w, h);
    for (let k = 0; k < 40; k++) {
      const x = cx0 - (k / 40) * w * 0.42;
      const rr = w * (0.07 + 0.05 * (k / 40));
      const g2 = c.createRadialGradient(x, cy0, 0, x, cy0, rr);
      g2.addColorStop(0, `rgba(28,27,26,${0.5 * (1 - k / 48)})`);
      g2.addColorStop(1, 'rgba(30,29,28,0)');
      c.fillStyle = g2;
      c.fillRect(x - rr, cy0 - rr, 2 * rr, 2 * rr);
    }
  });
  const hollinMat = new THREE.MeshBasicMaterial({map: texHollin, transparent: true, depthWrite: false, polygonOffset: true,
    polygonOffsetFactor: -2, polygonOffsetUnits: -4});
  K.poner(g, new THREE.PlaneGeometry(150, 150), hollinMat, 0, 0, 0.7);
  // Trinchera: fondo de acero ennegrecido en rampa (de 0,4 m bajo la mesa a 3 m en la boca), costillas
  // transversales que dan escala y muros de 4 m: se ve el interior desde cualquier lado.
  const rampa = K.caja(g, K.std('#2A2826', 0.9, 0.3), 52, 13, 0.5, -37, 0, 0.4);
  rampa.rotation.y = Math.atan2(2.6, 52);
  rampa.position.z = 1.7;
  K.repetir(g, new THREE.BoxGeometry(0.5, 13, 0.35).translate(0, 0, 0.17), K.std('#4A4642', 0.85, 0.4),
    Array.from({length: 10}, (_, i) => [-14 - i * 5, 0, 0.9 + (i * 5 + 3) * (2.6 / 52)]));
  for (const sy of [-1, 1]) K.cajaR(g, K.std('#8F897E', 0.95), 50, 2.2, 4, -37, sy * 7.6, 0);
  // Caminos de servicio dentro de la losa (antes salían 35 m fuera como una tabla suelta sobre el bosque).
  K.caja(g, asfalto, 9, 148, 0.4, -70, 0, 0);
  K.caja(g, asfalto, 140, 9, 0.4, 4, 70, 0);
  const valla = K.std('#9A9EA2', 0.5, 0.6);
  const postes: number[][] = [];
  for (let i = 0; i <= 40; i++) {
    const t = -80 + i * 4;
    postes.push([t, -80, 0], [t, 80, 0], [-80, t, 0], [80, t, 0]);
  }
  K.repetir(g, new THREE.CylinderGeometry(0.08, 0.08, 2.4, 5).rotateX(Math.PI / 2).translate(0, 0, 1.2), valla, postes);
  // Sin pasamanos macizo: con el factor de lectura el larguero de la valla se leía como un muro pardo alrededor de la
  // losa (render 11-11). Quedan los postes finos; la malla real no se ve a esta distancia.
  K.cilindro(g, K.std('#6A6E72', 0.45, 0.6), 10.5, 11, 1.6, 0, 0, 0.6, 48);
  K.repetir(g, new THREE.CylinderGeometry(0.22, 0.22, 0.12, 6).rotateX(Math.PI / 2), K.std('#1E2022', 0.8, 0.2),
    Array.from({length: 120}, (_, k) => {
      const r = 1.5 + 8.5 * Math.sqrt(((k * 0.618) % 1));
      const a = k * 2.39996;
      return [Math.cos(a) * r, Math.sin(a) * r, 2.21, 0];
    }));
  K.poner(g, new THREE.TorusGeometry(11.6, 0.55, 8, 64), K.std('#7E8186', 0.4, 0.7), 0, 0, 1.2);
  // Depósitos verticales del parque de propelente (GSE) al otro lado: chapa blanca con soldaduras, chorretones y polvo.
  const texChapa = lienzo('chapa-deposito', 256, 256, (c, w, h) => { const img = c.createImageData(w, h); img.data.set(pintarChapaDeposito(w)); c.putImageData(img, 0, 0); });
  const chapa = new THREE.MeshStandardMaterial({map: texChapa, color: '#FFFFFF', roughness: 0.42, metalness: 0.25});
  for (let k = 0; k < 4; k++) {
    const t = K.cilindro(g, chapa, 4, 4, 26, 52 + (k % 2) * 10, -30 + Math.floor(k / 2) * 10, 0, 32);
    t.userData.gse = true;
    K.poner(g, new THREE.SphereGeometry(4, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), chapa,
      52 + (k % 2) * 10, -30 + Math.floor(k / 2) * 10, 26).rotation.x = Math.PI / 2;
  }
  // Parque de depósitos al sur: cilindros tumbados con fondos abombados, sobre cunas.
  for (let k = 0; k < 4; k++) {
    const x = -30 + k * 9;
    const t = new THREE.Group();
    K.poner(t, K.geoCilY(3, 22, 32), chapa);
    for (const s of [-1, 1]) {
      const fondo = K.poner(t, new THREE.SphereGeometry(3, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), chapa, 0, s * 11, 0);
      fondo.scale.y = 0.45;
      fondo.rotation.x = s > 0 ? -Math.PI / 2 : Math.PI / 2;
    }
    for (const y of [-7, 0, 7]) K.caja(t, hormigon, 4.6, 1.2, 1.4, 0, y, -3.2);
    t.position.set(x, -48, 3.2);
    g.add(t);
  }
  // Brazo QD de la nave (umbilical de propelente a la base de Starship, ~ALTO_MESA + 71 m): viga en cajón desde la cara de
  // la torre, con mangueras colgantes y la placa de conexión; y mangueras del QD del propulsor en la mesa. Referente:
  // fotos de Starbase (OLM A/B, 2024–2025).
  {
    const zq = ALTO_MESA + 71 + 4;
    const viga = K.std('#6E7378', 0.6, 0.35);
    for (const dz of [0, 2.6]) for (const dy of [-1.1, 1.1]) K.barra(g, viga, V(cx - L / 2, dy, zq + dz), V(6.2, dy, zq + dz), 0.22, 6);
    for (let i = 0; i <= 8; i++) { const x = cx - L / 2 - i * ((cx - L / 2 - 6.2) / 8); K.barra(g, viga, V(x, -1.1, zq), V(x, 1.1, zq + 2.6), 0.12, 4); }
    const manguera = K.std('#2A2B2C', 0.8, 0.1);
    for (const dy of [-0.6, 0.6]) {
      const pts = Array.from({length: 9}, (_, i) => { const u = i / 8; return V(cx - L / 2 - u * (cx - L / 2 - 6.4), dy, zq - 0.4 - 1.6 * Math.sin(u * Math.PI)); });
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.28, 8), manguera));
    }
    K.caja(g, K.std('#B8BCC0', 0.4, 0.6), 0.8, 3.2, 3.2, 5.9, 0, zq + 1.2);
  }
  // Granja de tanques ampliada (Starbase «OLM tank farm» y LC-39A): fila de esferas/cilindros verticales de LOX, LCH4 y
  // LN2, cilindros horizontales en cunas y un rack de tuberías aislado hasta la mesa; Genérico: vale en cualquier sitio.
  for (let k = 0; k < 6; k++) {
    const x = 36 + (k % 3) * 9, y = 18 + Math.floor(k / 3) * 9;
    K.cilindro(g, chapa, 3.6, 3.6, 18 + (k % 2) * 6, x, y, 0, 28);
    K.poner(g, new THREE.SphereGeometry(3.6, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), chapa, x, y, 18 + (k % 2) * 6).rotation.x = Math.PI / 2;
  }
  const tubo = K.std('#C9CCCF', 0.45, 0.4);
  for (const dy of [-1.2, 0, 1.2]) K.barra(g, tubo, V(48, 2 + dy, 3), V(12, 2 + dy, 3), 0.45, 8);
  for (let i = 0; i < 9; i++) K.caja(g, K.std('#6A6E72', 0.6, 0.4), 0.4, 4, 3, 14 + i * 4, 2, 0);
  // Sin mástiles pararrayos: con el factor de lectura salían como postes gruesos de 180 m que dominaban el plano de
  // captura (render local 11-11); la torre ya lleva su pararrayos en la corona.
  // brazos: los dos palillos (rotation.z = −π/2 − lado · apertura; 0,3 abiertos, ~0,02 cerrados sobre el propulsor).
  g.userData = {alto: 145, ancho: L, brazos, alturaBrazos: 98};
  return g;
};

// ── Cúpula de Hierro ────────────────────────────────────────────────────────────
// Con el taller de vehículos (src/kit-vehiculos.ts): ruedas reales, perfiles con bisel, cajas redondeadas con polvo
// en la base, pintura militar mate con desgaste, rejillas, vidrio y faros.

/** Pintura militar: caqui mate con desgaste (motas, arañazos, chorretones) y un barniz muy apagado. */
const pinturaMilitar = (color: string) => K.mat(`militar${color}`, () => new THREE.MeshPhysicalMaterial({color,
  map: K.texDesgaste(), roughness: 0.66, metalness: 0.08, clearcoat: 0.12, clearcoatRoughness: 0.7, vertexColors: true}));
const CROMO = () => K.std('#CDD1D5', 0.18, 0.95);
const HIERRO = () => K.std('#2B2D2A', 0.55, 0.5);
const GOMA = () => K.std('#1C1D1F', 0.8, 0);
const LLANTA = '#56533B';

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Cable que cuelga por unos puntos. */
const cable = (g: THREE.Object3D, puntos: [number, number, number][], r = 0.025) =>
  K.poner(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(puntos.map(([x, y, z]) => v3(x, y, z))), 32, r, 6), GOMA());

/** Gato estabilizador: viga telescópica que sale del chasis, cilindro con vástago cromado y zapata redonda. */
const estabilizador = (g: THREE.Object3D, x0: number, x1: number, y: number, z: number, m: THREE.Material) => {
  K.cajaS(g, m, Math.abs(x1 - x0), 0.24, 0.24, (x0 + x1) / 2, y, z, 0.6, 0.12);
  K.cajaS(g, HIERRO(), 0.06, 0.26, 0.26, x0 + (x1 - x0) * 0.55, y, z - 0.01, 0.6, 0.1);
  K.cilindro(g, m, 0.12, 0.12, 0.75, x1, y, z - 0.5, 16);
  K.cilindro(g, CROMO(), 0.065, 0.065, z - 0.4, x1, y, 0.08, 14);
  K.cilindro(g, HIERRO(), 0.34, 0.3, 0.09, x1, y, 0, 24);
  K.cilindro(g, HIERRO(), 0.1, 0.1, 0.12, x1, y, 0.09, 12);
};

/** Elevación del contenedor del lanzador (grados) en posición de tiro. */
export const ELEVACION_LANZADOR = 55;

/**
 * Lanzador remolcado de la Cúpula de Hierro: remolque de dos ejes (largueros, travesaños, plataforma con canto,
 * guardabarros, lanza en A con anilla y rueda jockey), cuatro estabilizadores telescópicos con zapata, armario de
 * electrónica con rejillas, asas y mástil de radio, cables, y el contenedor de 20 Tamir (5 × 4 celdas con sus tapas y
 * su marco) alzado sobre un muñón trasero con dos cilindros hidráulicos de vástago cromado. Morro hacia +y; el
 * contenedor apunta hacia +y. Medidas estimadas sobre fotografías (no publicadas). `userData.boca` y `userData.dir`:
 * boca de las celdas y dirección de salida de los Tamir, en metros del modelo.
 */
export const lanzadorCupula = (elevacion = ELEVACION_LANZADOR) => {
  const g = new THREE.Group();
  const m = pinturaMilitar('#7A7556');
  const osc = pinturaMilitar('#5E5A40');
  enConjunto(g, 'Trailer chassis, axles and wheels', () => {
    // Chasis: largueros, travesaños y plataforma con canto.
    for (const x of [-0.55, 0.55]) K.cajaS(g, osc, 0.22, 7.2, 0.4, x, -0.2, 0.62, 1.2, 0.08);
    for (const y of [-3.4, -2.0, -0.6, 0.8, 2.2, 3.2]) K.caja(g, HIERRO(), 1.3, 0.14, 0.22, 0, y, 0.72);
    K.cajaS(g, m, 2.45, 6.6, 0.16, 0, -0.4, 1.02, 1.3, 0.2);
    // Ruedas (dos ejes juntos atrás) y guardabarros.
    const R = 0.55;
    for (const s of [-1, 1]) {
      for (const y of [-2.55, -1.4]) {
        K.ruedaReal(g, R, 0.42, 0.56, s * 1.06, y, R, LLANTA);
        K.poner(g, K.guardabarros('gbCupula', y, R, R + 0.07, 0.035, 0.5, 0.15, Math.PI - 0.15), osc, s * 1.06, 0, 0);
      }
      K.caja(g, HIERRO(), 0.1, 1.6, 0.12, s * 0.7, -1.98, 0.5);
    }
    for (const y of [-2.55, -1.4]) K.poner(g, K.geoCilX(0.06, 2.0, 10), HIERRO(), 0, y, R);
  });
  enConjunto(g, 'Towbar, hitch ring and jockey wheel', () => {
    // Lanza en A, anilla de enganche y rueda jockey.
    K.barra(g, osc, v3(-0.55, 3.4, 0.82), v3(0, 5.2, 0.72), 0.07, 10);
    K.barra(g, osc, v3(0.55, 3.4, 0.82), v3(0, 5.2, 0.72), 0.07, 10);
    K.poner(g, new THREE.TorusGeometry(0.12, 0.035, 8, 18), HIERRO(), 0, 5.32, 0.72);
    K.cilindro(g, osc, 0.05, 0.05, 0.5, 0.25, 4.6, 0.28, 12);
    K.ruedaReal(g, 0.14, 0.1, 0.5, 0.25, 4.6, 0.14, LLANTA);
  });
  enConjunto(g, 'Outrigger stabilisers', () => {
    // Estabilizadores.
    for (const y of [-3.35, 2.75]) for (const s of [-1, 1]) estabilizador(g, s * 0.62, s * 1.8, y, 0.95, osc);
  });
  enConjunto(g, 'Electronics cabinet and generator', () => {
    // Armario de electrónica y generador: rejillas, asas, luz de posición, mástil.
    K.cajaS(g, m, 2.2, 1.3, 1.35, 0, 2.55, 1.18, 1.5, 0.08);
    K.caja(g, K.rejilla(), 0.03, 0.9, 0.85, 1.105, 2.55, 1.4);
    K.caja(g, K.rejilla(), 0.03, 0.9, 0.85, -1.105, 2.55, 1.4);
    K.cajaR(g, osc, 2.26, 1.36, 0.08, 0, 2.55, 2.53);
    for (const x of [-0.6, 0.6]) K.barra(g, CROMO(), v3(x - 0.15, 3.23, 1.95), v3(x + 0.15, 3.23, 1.95), 0.02, 6);
    K.caja(g, K.faro(), 0.12, 0.04, 0.06, 0.95, 3.22, 2.4);
    K.cilindro(g, osc, 0.03, 0.015, 2.2, -0.9, 2.95, 2.6, 8);
    K.cilindro(g, HIERRO(), 0.06, 0.06, 0.1, -0.9, 2.95, 2.6, 10);
  });
  // Contenedor: 3,6 m de largo, cara de 2,1 × 1,7 m, girando sobre un muñón trasero.
  const cont = enConjunto(g, 'Interceptor container (20 Tamir cells)', () => {
    const cont = new THREE.Group();
    K.cajaR(cont, m, 2.1, 3.6, 1.7, 0, 1.8, 0);
    for (const y of [0.4, 1.4, 2.4, 3.3]) K.cajaR(cont, osc, 2.18, 0.12, 1.78, 0, y, -0.04);
    for (const x of [-1, 1]) for (const y of [0.3, 3.3]) K.cajaR(cont, HIERRO(), 0.1, 0.18, 0.12, x * 0.98, y, 1.72);
    // Boca: cara oscura, marco, rejilla entre celdas y 20 tapas con su nervio.
    K.caja(cont, K.std('#33322A', 0.85), 2.02, 0.04, 1.62, 0, 3.6, 0.04);
    for (const [w, h, x, z] of [[2.16, 0.1, 0, 1.66], [2.16, 0.1, 0, -0.04], [0.1, 1.8, 1.03, -0.04], [0.1, 1.8, -1.03, -0.04]] as const) {
      K.cajaR(cont, osc, w, 0.14, h, x, 3.62, z);
    }
    for (let i = 1; i < 5; i++) K.caja(cont, osc, 0.035, 0.06, 1.6, -1.0 + i * 0.4, 3.63, 0.05);
    for (let j = 1; j < 4; j++) K.caja(cont, osc, 2.0, 0.06, 0.035, 0, 3.63, 0.05 + j * 0.4);
    const celdas: number[][] = [];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) celdas.push([-0.8 + i * 0.4, 3.63, 0.25 + j * 0.4]);
    K.repetir(cont, K.geoCilY(0.15, 0.05, 20), K.std('#C2BCA3', 0.75), celdas);
    K.repetir(cont, new THREE.BoxGeometry(0.2, 0.02, 0.02), K.std('#8E8A74', 0.8), celdas.map(([x, y, z]) => [x, y + 0.03, z]));
    // Muñón trasero.
    K.poner(cont, K.geoCilX(0.16, 2.3, 16), HIERRO(), 0, 0.15, 0.1);
    cont.rotation.x = (elevacion * Math.PI) / 180;
    cont.position.set(0, -2.6, 1.3);
    g.add(cont);
    return cont;
  });
  const e = cont.rotation.x;
  const enCont = (yl: number, zl: number) => v3(0, -2.6 + Math.cos(e) * yl - Math.sin(e) * zl, 1.3 + Math.sin(e) * yl + Math.cos(e) * zl);
  enConjunto(g, 'Elevation trunnion and hydraulic cylinders', () => {
    for (const x of [-1.12, 1.12]) K.cajaS(g, osc, 0.18, 0.55, 0.42, x, -2.45, 1.0, 0, 0.2);
    // Cilindros hidráulicos de elevación.
    for (const x of [-0.75, 0.75]) {
      const base = v3(x, -0.4, 1.2);
      const fin = enCont(1.9, -0.05).setX(x);
      const medio = base.clone().lerp(fin, 0.55);
      K.barra(g, osc, base, medio, 0.1, 16);
      K.barra(g, CROMO(), medio, fin, 0.055, 14);
      K.cajaS(g, HIERRO(), 0.22, 0.26, 0.16, x, -0.4, 1.1, 0, 0.2);
    }
  });
  enConjunto(g, 'Cables', () => {
    // Cables: del armario al contenedor y al suelo, hacia el puesto de mando.
    cable(g, [[0.8, 1.9, 1.4], [0.9, 0.6, 1.2], [0.85, -1.6, 1.22], [0.7, -2.4, 1.4]]);
    cable(g, [[-1.0, 2.6, 1.2], [-1.3, 2.4, 0.6], [-1.6, 2.2, 0.03], [-3.5, 2.6, 0.03], [-6, 3.2, 0.03]]);
  });
  g.userData = {largo: 8, boca: enCont(3.6, 0.85), dir: v3(0, Math.cos(e), Math.sin(e))};
  return g;
};

/** Cara de la antena AESA: 24 × 30 módulos con su tono propio, rejilla de juntas y el marco. */
const texAntena = () => lienzo('aesa-detalle', 384, 480, (c, w, h) => {
  semilla = 77;
  c.fillStyle = '#5E5D4C';
  c.fillRect(0, 0, w, h);
  const nx = 24;
  const ny = 30;
  const px = (w - 16) / nx;
  const py = (h - 16) / ny;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const v = 0.36 + azar() * 0.06;
    c.fillStyle = `rgb(${Math.round(v * 250)},${Math.round(v * 248)},${Math.round(v * 205)})`;
    c.fillRect(8 + i * px + 1, 8 + j * py + 1, px - 2, py - 2);
    c.fillStyle = 'rgba(255,255,240,0.08)';
    c.fillRect(8 + i * px + 1, 8 + j * py + 1, px - 2, 2);
  }
  // Subconjuntos de 4 × 5 módulos con juntas más marcadas.
  c.fillStyle = 'rgba(25,25,18,0.55)';
  for (let i = 0; i <= nx; i += 4) c.fillRect(8 + i * px - 1, 8, 2.5, h - 16);
  for (let j = 0; j <= ny; j += 5) c.fillRect(8, 8 + j * py - 1, w - 16, 2.5);
  c.strokeStyle = '#3E3D30';
  c.lineWidth = 8;
  c.strokeRect(4, 4, w - 8, h - 8);
});

/**
 * Radar EL/M-2084 (MMR) sobre camión 6 × 6 de cabina avanzada (perfil con frente inclinada, parabrisas y ventanillas,
 * rejilla, faros, paragolpes, escalones, retrovisores), tres ejes con ruedas todoterreno, caseta de equipo con
 * rejillas, plato giratorio y la antena plana de barrido electrónico (24 × 30 módulos) con marco, bastidor trasero en
 * celosía y equipo de refrigeración, inclinada 15° hacia atrás. La cara mira hacia +y. Dimensiones estimadas sobre
 * fotografías (no publicadas).
 */
export const radarCupula = () => {
  const g = new THREE.Group();
  const m = pinturaMilitar('#7A7556');
  const osc = pinturaMilitar('#5E5A40');
  const R = 0.6;
  enConjunto(g, '6 × 6 truck chassis and wheels', () => {
    // Bastidor y ejes.
    for (const x of [-0.5, 0.5]) K.cajaS(g, osc, 0.2, 8.6, 0.35, x, 0, 0.6, 1.2, 0.08);
    for (const y of [2.9, -1.4, -2.75]) {
      for (const s of [-1, 1]) {
        K.ruedaReal(g, R, 0.46, 0.55, s * 1.05, y, R, LLANTA);
        K.poner(g, K.guardabarros('gbRadar', y, R, R + 0.07, 0.035, 0.55, 0.15, Math.PI - 0.15), osc, s * 1.05, 0, 0);
      }
      K.poner(g, K.geoCilX(0.07, 2.0, 10), HIERRO(), 0, y, R);
    }
    // Depósito y cajas de herramientas entre ejes.
    for (const s of [-1, 1]) K.cajaS(g, osc, 0.45, 1.2, 0.55, s * 0.95, 0.7, 0.45, 1.2, 0.2);
    K.poner(g, K.geoCilY(0.28, 1.1, 18), K.std('#4E4C3A', 0.5, 0.4), 0.95, -0.2, 0.75);
  });
  enConjunto(g, 'Cab', () => {
    // Cabina avanzada: perfil lateral extruido (frente inclinada) y vidrios a ras.
    const yc = 3.25;
    K.poner(g, K.perfil('cabinaRadar', [[-0.95, 0.9], [0.98, 0.9], [1.02, 1.9], [0.7, 2.95], [-0.95, 3.0]], 2.45, 0.09, 1.2), m, 0, yc, 0);
    K.poner(g, K.perfil('parabrisasRadar', [[1.0, 1.98], [1.04, 2.0], [0.74, 2.86], [0.7, 2.84]], 2.15, 0.01, 0), K.vidrioCabina(), 0, yc, 0);
    for (const s of [-1, 1]) K.caja(g, K.vidrioCabina(), 0.02, 0.95, 0.65, s * 1.23, yc + 0.05, 2.05);
    K.caja(g, K.rejilla(), 1.3, 0.04, 0.55, 0, yc + 1.0, 1.15);
    for (const s of [-1, 1]) {
      K.caja(g, K.faro(), 0.22, 0.04, 0.14, s * 0.92, yc + 1.0, 1.3);
      K.barra(g, HIERRO(), v3(s * 1.22, yc + 0.95, 2.6), v3(s * 1.45, yc + 1.05, 2.5), 0.02, 6);
      K.cajaS(g, HIERRO(), 0.07, 0.14, 0.34, s * 1.47, yc + 1.05, 2.2, 0, 0.2);
      for (let k = 0; k < 2; k++) K.caja(g, HIERRO(), 0.35, 0.25, 0.04, s * 1.0, yc + 0.9, 0.55 + k * 0.32);
    }
    K.cajaS(g, osc, 2.55, 0.28, 0.3, 0, yc + 1.08, 0.55, 1.0, 0.2);
  });
  enConjunto(g, 'Equipment shelter', () => {
    // Caseta de equipo con rejillas de refrigeración y techo con climatizador.
    K.cajaS(g, m, 2.4, 2.2, 1.9, 0, 1.0, 0.78, 1.3, 0.05);
    K.caja(g, K.rejilla(), 0.03, 1.5, 1.0, -1.205, 1.0, 1.2);
    K.caja(g, K.rejilla(), 0.03, 1.5, 1.0, 1.205, 1.0, 1.2);
    K.cajaR(g, osc, 0.9, 0.7, 0.38, 0.5, 1.2, 2.68);
  });
  enConjunto(g, 'Turntable', () => {
    // Plataforma trasera y plato giratorio.
    K.cajaS(g, osc, 2.45, 4.0, 0.2, 0, -2.0, 0.8, 1.0, 0.2);
    K.cilindro(g, osc, 0.9, 0.85, 0.35, 0, -2.1, 1.0, 32);
    K.cilindro(g, HIERRO(), 0.7, 0.7, 0.25, 0, -2.1, 1.35, 32);
  });
  enConjunto(g, 'EL/M-2084 AESA antenna', () => {
    // Antena: panel de 3,0 × 4,2 m, marco grueso, bastidor en celosía, equipo de refrigeración.
    const ant = new THREE.Group();
    const cara = new THREE.MeshStandardMaterial({map: texAntena(), roughness: 0.7, metalness: 0.1});
    K.poner(ant, new THREE.BoxGeometry(3.0, 0.3, 4.2).translate(0, 0, 2.1), [m, m, cara, m, m, m]);
    for (const [w, h, x, z] of [[3.16, 0.14, 0, 4.2], [3.16, 0.14, 0, -0.07], [0.12, 4.41, 1.56, -0.07], [0.12, 4.41, -1.56, -0.07]] as const) {
      K.cajaR(ant, osc, w, 0.4, h, x, 0, z);
    }
    for (const x of [-1, 0, 1]) K.caja(ant, osc, 0.12, 0.2, 3.9, x, -0.25, 0.15);
    for (const z of [0.6, 2.1, 3.6]) K.caja(ant, osc, 2.9, 0.2, 0.12, 0, -0.25, z);
    K.barra(ant, osc, v3(-1.2, -0.3, 0.2), v3(1.2, -0.3, 3.9), 0.05, 8);
    K.barra(ant, osc, v3(1.2, -0.3, 0.2), v3(-1.2, -0.3, 3.9), 0.05, 8);
    K.cajaR(ant, m, 1.4, 0.5, 0.9, 0, -0.6, 0.45);
    K.caja(ant, K.rejilla(), 1.0, 0.03, 0.6, 0, -0.86, 0.6);
    ant.rotation.x = (-15 * Math.PI) / 180;
    ant.position.set(0, -2.0, 1.6);
    g.add(ant);
  });
  enConjunto(g, 'Cables', () => {
    cable(g, [[1.2, 0.0, 0.9], [1.4, -0.2, 0.4], [1.6, -0.5, 0.03], [3.5, -1.5, 0.03], [6, -1.8, 0.03]]);
  });
  g.userData = {largo: 9};
  return g;
};

/**
 * Interceptor Tamir: 3 m × 160 mm, ojiva con ventana del buscador, cuatro aletas canard de mando cerca del morro y cuatro
 * aletas de cola. Tumbado, con el morro hacia +y y la tobera en y = 0.
 */
export const tamir = () => {
  const g = new THREE.Group();
  const r = 0.08;
  tornoY(g, pintura('#D7D8D2', 0.6, 0.1), [[0, r * 0.75], [0.05, r], [2.45, r], [2.7, r * 0.82], [2.88, r * 0.45], [3.0, 0.005]], 14);
  // Ventana del buscador (punta oscura) y anillo del motor.
  tornoY(g, pintura('#2A2F36', 0.3, 0.3), [[2.86, r * 0.48], [2.94, r * 0.32], [3.0, 0.005]], 14);
  tornoY(g, pintura('#3A3C3E', 0.7), [[-0.06, r * 0.55], [0, r * 0.75], [0.06, r * 0.78]], 12);
  // Aletas: placas en el plano x-y (x = radial, y = largo), giradas alrededor del eje del misil.
  const aleta = (pts: [number, number][], grosor: number, k: number) => {
    const o = poner(g, placa(pts, grosor), pintura('#8E9296', 0.7));
    o.rotation.y = (k * Math.PI) / 2 + Math.PI / 4;
  };
  for (let k = 0; k < 4; k++) {
    aleta([[r, 0.05], [r + 0.16, 0.12], [r + 0.16, 0.42], [r, 0.6]], 0.012, k);
    aleta([[r, 2.25], [r + 0.07, 2.28], [r + 0.07, 2.38], [r, 2.45]], 0.01, k);
  }
  g.userData = {largo: 3};
  return g;
};

// ── Registro ────────────────────────────────────────────────────────────────────

/** Normaliza a tamaño 1 (largo, o altura en las piezas de pie), como las de modelos-reales. */
const normalizar = (g: THREE.Group, tam: number) => {
  const n = new THREE.Group();
  g.scale.setScalar(1 / tam);
  n.add(g);
  Object.assign(n.userData, g.userData);
  return n;
};

/** Constructores normalizados (tamaño 1), con el mismo formato de nombre que REALES. */
export const NUEVOS: Record<string, () => THREE.Group> = {
  'super-heavy': () => normalizar(superHeavy(), ALTO_SUPER_HEAVY),
  starship: () => normalizar(starship(), ALTO_STARSHIP),
  'starship-completo': () => normalizar(pilaStarship(), ALTO_SUPER_HEAVY + ALTO_STARSHIP),
  'torre-lanzamiento': () => normalizar(torreLanzamiento(), 145),
  'cupula-lanzador': () => normalizar(lanzadorCupula(), 8),
  'cupula-radar': () => normalizar(radarCupula(), 9),
  tamir: () => normalizar(tamir(), 3),
};

/** Tamaño relativo en el mapa (como TAMANO_RELATIVO): los cohetes, altos; la batería, de unidad de tierra. */
export const TAMANO_NUEVOS: Record<string, number> = {
  'super-heavy': 1.2, starship: 1.0, 'starship-completo': 1.6, 'torre-lanzamiento': 1.8,
  'cupula-lanzador': 0.75, 'cupula-radar': 0.7, tamir: 0.45,
};

/** Triángulos de un objeto (para el catálogo y las pruebas de rendimiento). */
export const triangulos = (o: THREE.Object3D) => {
  let n = 0;
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = m.geometry;
    n += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
  });
  return Math.round(n);
};
