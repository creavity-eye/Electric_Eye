// Catálogo civil: energía e infraestructura. Mismas reglas que src/modelos-reales.ts: cada pieza se construye en
// metros con las proporciones de una instalación real (medidas públicas; donde no hay dato firme se dice en el
// comentario) y se normaliza a largo 1. Ejes: x = derecha, y = adelante (en el mapa, el norte con rumbo 0),
// z = arriba (z = 0 es el suelo o la flotación).
//
// Acabado de maqueta de atlas "hiperrealista": hormigón, acero galvanizado y pintura industrial con rugosidad y
// metalicidad físicas (MeshStandardMaterial / MeshPhysicalMaterial), oclusión ambiental horneada en colores de vértice
// (cada pieza se oscurece hacia su pie, el interior de las torres de refrigeración es más oscuro, las chimeneas llevan
// sus franjas de balizamiento en el propio vértice), y acentos emisivos: llama de antorcha, balizas rojas, agua
// blanca del aliviadero. El vapor y las llamas llevan userData.sinSombra (la capa del mapa proyecta la silueta: un
// penacho de 200 m sería una mancha). Las geometrías se comparten entre piezas (memo).
//
// Animación: animarEnergia(pieza, t) gira rotores (userData.gira), hace temblar llamas (userData.llama), parpadear
// balizas (userData.baliza) y respirar el vapor (userData.vapor).
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries, mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {CIVILES_TRANSPORTE} from './modelos-civiles-transporte';

// ── Materiales ───────────────────────────────────────────────────────────────────

type Acabado = {
  rug?: number;
  metal?: number;
  plano?: boolean;
  emisivo?: string;
  intensidad?: number;
  /** Opacidad (activa la transparencia). */
  opacidad?: number;
  doble?: boolean;
  mapa?: THREE.Texture;
  /** Barniz (MeshPhysicalMaterial): vidrio de paneles, agua. */
  barniz?: number;
  aditivo?: boolean;
};

const cacheMat = new Map<string, THREE.Material>();
/** Material con colores de vértice (la oclusión horneada). Se cachea por pieza: ver `nueva`. */
const mat = (color: string, a: Acabado = {}) => {
  const k = `${color}|${JSON.stringify({...a, mapa: a.mapa?.uuid})}`;
  let m = cacheMat.get(k);
  if (!m) {
    const p: THREE.MeshPhysicalMaterialParameters = {color, roughness: a.rug ?? 0.85, metalness: a.metal ?? 0,
      flatShading: a.plano ?? false, vertexColors: true};
    if (a.emisivo) {
      p.emissive = new THREE.Color(a.emisivo);
      p.emissiveIntensity = a.intensidad ?? 1;
    }
    if (a.opacidad !== undefined) {
      p.transparent = true;
      p.opacity = a.opacidad;
      p.depthWrite = a.opacidad > 0.85;
    }
    if (a.doble) p.side = THREE.DoubleSide;
    if (a.mapa) p.map = a.mapa;
    if (a.aditivo) p.blending = THREE.AdditiveBlending;
    m = a.barniz !== undefined
      ? new THREE.MeshPhysicalMaterial({...p, clearcoat: a.barniz, clearcoatRoughness: 0.12})
      : new THREE.MeshStandardMaterial(p);
    cacheMat.set(k, m);
  }
  return m;
};

// Paleta (colores base; la oclusión de vértice los oscurece hacia el pie).
const HORMIGON = '#CFCAC0';
const HORMIGON_VIEJO = '#B9B2A5';
const HORMIGON_OSCURO = '#8F8A80';
const ACERO = '#9DA4AA';
const GALVANIZADO = '#AEB4B8';
const ALUMINIO = '#C9CED2'; // aislamiento con chapa de aluminio de las columnas
const BLANCO = '#ECECE6';
const BLANCO_FRIO = '#E3E7EA';
const GRIS_NAVE = '#8C969E';
const AZUL_NAVE = '#6F8597';
const VERDE_NAVE = '#7E9184';
const ROJO_AVISO = '#B3362B';
const NARANJA = '#D9772C';
const AMARILLO = '#E0B12E';
const ASFALTO = '#55585C';
const GRAVA = '#B9B09F';
const VIDRIO = '#24333F';
const OSCURO = '#3A3E42';
const CARBON = '#2B2927';
const ROCA = '#A38C74';
const AGUA = '#2F6E86';
const ESPUMA = '#EEF4F5';
const VAPOR = '#F4F4F1';

const acero = () => mat(ACERO, {rug: 0.42, metal: 0.55});
const aluminio = () => mat(ALUMINIO, {rug: 0.32, metal: 0.65});
// Hormigón con regueros y manchas (textura en metros: ver uvMetros) y pintura industrial con mugre suave.
const hormigon = (c = HORMIGON) => mat(c, {rug: 0.93, mapa: texHormigon()});
const pinturaInd = (c: string, rug = 0.55) => mat(c, {rug, metal: 0.1, mapa: texMugre()});
/** Chapa grecada de fachada (nervios cada 0,5 m, juntas de panel cada 8 m). */
const chapa = (c: string) => mat(c, {rug: 0.6, metal: 0.15, mapa: texChapa()});
const vidrio = () => mat('#FFFFFF', {rug: 0.15, metal: 0.35, mapa: texVentanal()});
const agua = () => mat(AGUA, {rug: 0.08, metal: 0.05, barniz: 1});
const baliza = (c = '#FF2A1A') => mat(c, {emisivo: c, intensidad: 3.2, rug: 0.4});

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

const suave = (u: number) => {
  const x = Math.min(1, Math.max(0, u));
  return x * x * (3 - 2 * x);
};
const paso = (a: number, b: number, x: number) => suave((x - a) / (b - a));

/**
 * Oclusión ambiental horneada: cada geometría se oscurece hacia su pie (z mínima) a lo largo de `alto` metros
 * (o del 60 % de su altura si es menor). Solo si aún no tiene color.
 */
const conAO = (geo: THREE.BufferGeometry, alto = 14, base = 0.6) => {
  if (geo.getAttribute('color')) return geo;
  const pos = geo.getAttribute('position');
  let z0 = Infinity;
  let z1 = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    z0 = Math.min(z0, pos.getZ(i));
    z1 = Math.max(z1, pos.getZ(i));
  }
  const h = z1 - z0;
  const k = Math.min(alto, Math.max(h * 0.6, 1e-3));
  const c = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const v = h < 0.4 ? 1 : base + (1 - base) * suave((pos.getZ(i) - z0) / k);
    c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
};

/** Colores de vértice a medida: f(x, y, z) → [r, g, b] (multiplica el color del material). */
const pintarVertices = (geo: THREE.BufferGeometry, f: (x: number, y: number, z: number) => [number, number, number]) => {
  const pos = geo.getAttribute('position');
  const c = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) c.set(f(pos.getX(i), pos.getY(i), pos.getZ(i)), i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
};

/** Funde geometrías en una (posición y normal, y uv si se pide); la oclusión se calcula luego sobre el conjunto. */
const fundir = (lista: THREE.BufferGeometry[], uv = false, color = false) => {
  const limpias = lista.map((g) => {
    const x = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(x.attributes)) {
      if (k !== 'position' && k !== 'normal' && !(uv && k === 'uv') && !(color && k === 'color')) x.deleteAttribute(k);
    }
    return x;
  });
  return mergeGeometries(limpias)!;
};

const gCaja = (w: number, l: number, h: number) => memo(`c${w}|${l}|${h}`, () => new THREE.BoxGeometry(w, l, h).translate(0, 0, h / 2));
/** Caja de aristas redondeadas (góndolas, módulos): más luz en los cantos que una caja seca. */
const gCajaRedonda = (w: number, l: number, h: number, r: number) =>
  memo(`cr${w}|${l}|${h}|${r}`, () => new RoundedBoxGeometry(w, l, h, 2, r).translate(0, 0, h / 2));
const gCil = (r1: number, r2: number, h: number, lados = 16, abierto = false) => memo(`z${r1}|${r2}|${h}|${lados}|${abierto}`,
  () => new THREE.CylinderGeometry(r2, r1, h, lados, 1, abierto).rotateX(Math.PI / 2).translate(0, 0, h / 2));
const gEsfera = (r: number, a = 18, b = 12) => memo(`e${r}|${a}|${b}`, () => new THREE.SphereGeometry(r, a, b).rotateX(Math.PI / 2));
/** Cúpula (casquete de esfera de radio r y flecha f), base en z = 0. */
const gCupula = (r: number, f: number, lados = 28) => memo(`cu${r}|${f}|${lados}`, () => {
  const R = (r * r + f * f) / (2 * f);
  const a = Math.asin(r / R);
  return new THREE.SphereGeometry(R, lados, 8, 0, Math.PI * 2, 0, a).rotateX(Math.PI / 2).translate(0, 0, f - R);
});
/** Sólido de revolución alrededor de z: perfil [radio, z]. */
const gTorno = (clave: string, perfil: [number, number][], lados = 24) => memo(`t${clave}|${lados}`,
  () => new THREE.LatheGeometry(perfil.map(([r, z]) => new THREE.Vector2(Math.max(0.0001, r), z)), lados).rotateX(Math.PI / 2));

/** Barra prismática entre dos puntos (celosías, tirantes, patas): para fundir. */
const barra = (a: THREE.Vector3, b: THREE.Vector3, grosor: number, lados = 0) => {
  const d = new THREE.Vector3().subVectors(b, a);
  const L = d.length();
  const g = lados > 0
    ? new THREE.CylinderGeometry(grosor / 2, grosor / 2, L, lados, 1, true).rotateX(Math.PI / 2)
    : new THREE.BoxGeometry(grosor, grosor, L);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
};
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Copia trasladada (y girada en z) de una geometría, para fundir. */
const en = (geo: THREE.BufferGeometry, x: number, y: number, z: number, rz = 0) => {
  const g = geo.clone();
  if (rz) g.rotateZ(rz);
  return g.translate(x, y, z);
};

/**
 * Coordenadas de textura en metros: caras horizontales (x, y), verticales alineadas con los ejes (x o y, z) y
 * superficies curvas en cilíndricas (ángulo × radio, z). Así una textura de 32 m mide 32 m en cualquier pieza.
 */
const uvMetros = (geo: THREE.BufferGeometry) => {
  if (geo.userData.uvPropio || geo.userData.uvMetros) return geo;
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  const p = geo.getAttribute('position');
  const n = geo.getAttribute('normal');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const [nx, ny, nz] = [n.getX(i), n.getY(i), n.getZ(i)];
    let u: number;
    let v = z;
    if (Math.abs(nz) > 0.75) {
      u = x;
      v = y;
    } else if (Math.abs(nx) > 0.98) u = y;
    else if (Math.abs(ny) > 0.98) u = x;
    else u = Math.atan2(y, x) * Math.max(1, Math.hypot(x, y));
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.userData.uvMetros = true;
  return geo;
};

const poner = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rz = 0) => {
  conAO(geo);
  uvMetros(geo);
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.rotation.z = rz;
  g.add(o);
  return o;
};
const caja = (g: THREE.Object3D, m: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number, rz = 0) =>
  poner(g, gCaja(w, l, h), m, x, y, z, rz);
const cil = (g: THREE.Object3D, m: THREE.Material, r1: number, r2: number, h: number, x: number, y: number, z: number, lados = 16) =>
  poner(g, gCil(r1, r2, h, lados), m, x, y, z);

const sinSombra = <T extends THREE.Object3D>(o: T) => {
  o.userData.sinSombra = true;
  o.traverse((c) => (c.userData.sinSombra = true));
  return o;
};

/** Lienzo pintado una vez y compartido. */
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
    texturas.set(clave, t);
  }
  return t;
};

/** Textura repetible en metros: `metros` es lo que mide un mosaico. */
const repetir = (t: THREE.CanvasTexture, metros: number) => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / metros, 1 / metros);
  return t;
};
/** Generador pseudoaleatorio con semilla: las texturas salen iguales en cada carga (vídeos reproducibles). */
const azar = (semilla: number) => () => {
  semilla = (semilla * 16807) % 2147483647;
  return (semilla - 1) / 2147483646;
};

/** Hormigón visto (mosaico de 32 m): grano, manchas de humedad y regueros verticales bajo juntas y coronaciones. */
const texHormigon = () => repetir(lienzo('hormigon', 512, 512, (c, w, h) => {
  const r = azar(7);
  c.fillStyle = '#EDEDED';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 5000; i++) {
    const v = 200 + r() * 55;
    c.fillStyle = `rgba(${v},${v},${v},0.35)`;
    c.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
  }
  // Manchas grandes y difusas (humedad, reparaciones).
  for (let i = 0; i < 9; i++) {
    const x = r() * w;
    const y = r() * h;
    const rr = 50 + r() * 110;
    const gr = c.createRadialGradient(x, y, 0, x, y, rr);
    gr.addColorStop(0, `rgba(120,115,105,${0.04 + r() * 0.06})`);
    gr.addColorStop(1, 'rgba(120,115,105,0)');
    c.fillStyle = gr;
    c.fillRect(x - rr, y - rr, 2 * rr, 2 * rr);
  }
  // Regueros: líneas finas que se desvanecen hacia abajo (la v crece hacia arriba: el lienzo se lee invertido).
  for (let i = 0; i < 70; i++) {
    const x = r() * w;
    const largo = 40 + r() * 260;
    const y0 = r() * h;
    const gr = c.createLinearGradient(0, y0, 0, y0 + largo);
    const a = 0.1 + r() * 0.22;
    gr.addColorStop(0, `rgba(85,80,72,${a})`);
    gr.addColorStop(1, 'rgba(85,80,72,0)');
    c.fillStyle = gr;
    c.fillRect(x, y0, 1 + r() * 4, largo);
  }
  // Juntas de encofrado (tongadas) cada 64 px = 4 m.
  c.fillStyle = 'rgba(90,88,84,0.25)';
  for (let y = 0; y < h; y += 43) c.fillRect(0, y, w, 1.5);
}), 48);

/** Suelo de parcela (mosaico de 90 m): zahorra y hormigón con manchas de aceite, rodadas y parches más claros. */
const texSuelo = () => repetir(lienzo('suelo', 512, 512, (c, w, h) => {
  const r = azar(23);
  c.fillStyle = '#EAE8E2';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    const v = 190 + r() * 60;
    c.fillStyle = `rgba(${v},${v - 4},${v - 10},0.3)`;
    c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
  for (let i = 0; i < 40; i++) {
    const x = r() * w;
    const y = r() * h;
    const rr = 8 + r() * 60;
    const osc = r() < 0.6;
    const gr = c.createRadialGradient(x, y, 0, x, y, rr);
    gr.addColorStop(0, osc ? `rgba(95,90,80,${0.04 + r() * 0.07})` : `rgba(255,255,250,${0.15 + r() * 0.15})`);
    gr.addColorStop(1, 'rgba(128,128,128,0)');
    c.fillStyle = gr;
    c.fillRect(x - rr, y - rr, 2 * rr, 2 * rr);
  }
  // Losas de hormigón (juntas cada 64 px ≈ 11 m) en la mitad del mosaico.
  c.strokeStyle = 'rgba(120,118,110,0.22)';
  c.lineWidth = 1;
  for (let x = 0; x < w / 2; x += 64) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, h);
    c.stroke();
  }
  for (let y = 0; y < h; y += 64) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w / 2, y);
    c.stroke();
  }
}), 90);

/** Mugre suave para la pintura industrial (mosaico de 40 m): poco contraste, solo rompe el color plano. */
const texMugre = () => repetir(lienzo('mugre', 256, 256, (c, w, h) => {
  const r = azar(11);
  c.fillStyle = '#F4F4F4';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 30; i++) {
    const x = r() * w;
    const y = r() * h;
    const rr = 10 + r() * 40;
    const gr = c.createRadialGradient(x, y, 0, x, y, rr);
    gr.addColorStop(0, `rgba(110,100,90,${0.06 + r() * 0.08})`);
    gr.addColorStop(1, 'rgba(110,100,90,0)');
    c.fillStyle = gr;
    c.fillRect(x - rr, y - rr, 2 * rr, 2 * rr);
  }
  for (let i = 0; i < 40; i++) {
    const x = r() * w;
    const y0 = r() * h;
    const largo = 20 + r() * 90;
    const gr = c.createLinearGradient(0, y0, 0, y0 + largo);
    gr.addColorStop(0, 'rgba(90,80,70,0.14)');
    gr.addColorStop(1, 'rgba(90,80,70,0)');
    c.fillStyle = gr;
    c.fillRect(x, y0, 1 + r() * 2, largo);
  }
}), 40);

/** Chapa grecada (mosaico de 8 m): nervios verticales cada 0,5 m con luz y sombra, junta horizontal de panel. */
const texChapa = () => repetir(lienzo('chapa', 256, 256, (c, w, h) => {
  const r = azar(3);
  c.fillStyle = '#ECECEC';
  c.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) {
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.fillRect(x, 0, 3, h);
    c.fillStyle = 'rgba(70,72,76,0.28)';
    c.fillRect(x + 3, 0, 2, h);
  }
  c.fillStyle = 'rgba(60,62,66,0.45)';
  c.fillRect(0, 0, w, 2);
  for (let i = 0; i < 12; i++) {
    const x = r() * w;
    const gr = c.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(80,75,70,0.18)');
    gr.addColorStop(1, 'rgba(80,75,70,0)');
    c.fillStyle = gr;
    c.fillRect(x, 0, 2 + r() * 6, h * (0.3 + r() * 0.6));
  }
}), 8);

/** Rejilla de ventilación (lamas) para bandas de fachada. */
const texRejilla = () => repetir(lienzo('rejilla', 64, 64, (c, w, h) => {
  c.fillStyle = '#9A9EA2';
  c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 8) {
    c.fillStyle = '#3B3F44';
    c.fillRect(0, y + 4, w, 3);
    c.fillStyle = '#C9CDD0';
    c.fillRect(0, y, w, 1);
  }
}), 2);

/** Fachada acristalada (mosaico de 4 m): montantes cada metro, travesaño, reflejo del cielo en degradado. */
const texVentanal = () => repetir(lienzo('ventanal', 128, 128, (c, w, h) => {
  const gr = c.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#6E8597');
  gr.addColorStop(1, '#25313B');
  c.fillStyle = gr;
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#C4C8CB';
  for (let x = 0; x < w; x += 32) c.fillRect(x, 0, 3, h);
  c.fillRect(0, h / 2, w, 3);
}), 4);

/** Halo de luz (llamas, balizas): sprite aditivo con degradado radial. */
const halo = (g: THREE.Object3D, color: string, tam: number, x: number, y: number, z: number, opacidad = 0.85) => {
  const tex = lienzo('halo', 128, 128, (c, w) => {
    const r = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = r;
    c.fillRect(0, 0, w, w);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map: tex, color, transparent: true, opacity: opacidad,
    blending: THREE.AdditiveBlending, depthWrite: false}));
  s.scale.set(tam, tam, 1);
  s.position.set(x, y, z);
  g.add(sinSombra(s));
  return s;
};

/** Llama de antorcha: dos conos emisivos (naranja fuera, amarillo dentro) y un halo. Tiembla con animarEnergia. */
const llama = (g: THREE.Object3D, x: number, y: number, z: number, alto: number) => {
  const f = new THREE.Group();
  f.position.set(x, y, z);
  const ext = gTorno(`llama-e${alto}`, [[0, 0], [alto * 0.2, alto * 0.12], [alto * 0.22, alto * 0.3], [alto * 0.13, alto * 0.65], [0, alto]], 10);
  const int = gTorno(`llama-i${alto}`, [[0, 0], [alto * 0.11, alto * 0.1], [alto * 0.1, alto * 0.35], [0, alto * 0.62]], 8);
  poner(f, ext, mat('#FF7A1A', {emisivo: '#FF6A10', intensidad: 2.6, opacidad: 0.85, rug: 1}));
  poner(f, int, mat('#FFE07A', {emisivo: '#FFD25A', intensidad: 3.5, rug: 1}));
  halo(f, '#FF9A40', alto * 2.6, 0, 0, alto * 0.45, 0.75);
  f.userData.llama = Math.random() * 10;
  g.add(sinSombra(f));
  return f;
};

/** Baliza roja de obstáculo (parpadea). */
const luzAviso = (g: THREE.Object3D, x: number, y: number, z: number, tam: number, fase = 0) => {
  const b = new THREE.Group();
  b.position.set(x, y, z);
  poner(b, gEsfera(tam, 8, 6), baliza());
  halo(b, '#FF3020', tam * 9, 0, 0, 0, 0.7);
  b.userData.baliza = fase;
  g.add(sinSombra(b));
  return b;
};

/**
 * Material de vapor: el borde de cada bola se desvanece (alfa por el ángulo entre la normal y la vista), así los
 * grumos se funden en un penacho blando en vez de verse como bolas de algodón.
 */
const matVapor = (color: string, opacidad: number) => {
  const k = `vapor|${color}|${opacidad}`;
  let m = cacheMat.get(k);
  if (!m) {
    const v = new THREE.MeshStandardMaterial({color, roughness: 1, metalness: 0, transparent: true, opacity: opacidad, depthWrite: false,
      emissive: new THREE.Color('#FFFFFF'), emissiveIntensity: 0.16, vertexColors: true});
    v.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float bordeVapor = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        gl_FragColor.a *= smoothstep(0.05, 0.75, bordeVapor);`);
    };
    v.customProgramCacheKey = () => 'vapor-borde';
    m = v;
    cacheMat.set(k, m);
  }
  return m;
};

/** Penacho de vapor: muchos grumos blandos que suben, se abren y se van a sotavento (+x), cada vez más tenues. */
const penacho = (g: THREE.Object3D, x: number, y: number, z: number, r: number, n = 7, deriva = 1, color = VAPOR, opacidad = 0.93) => {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  // Bola grumosa: icosaedro con relieve de ruido, vértices soldados (si no, el relieve abre las caras).
  const geo = memo('bola-vapor', () => {
    const b = mergeVertices(new THREE.IcosahedronGeometry(1, 3).deleteAttribute('normal').deleteAttribute('uv'));
    const p0 = b.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < p0.count; i++) {
      v.fromBufferAttribute(p0, i);
      const k = 1 + 0.09 * Math.sin(v.x * 7.1 + v.y * 3.3) + 0.07 * Math.sin(v.y * 9.7 - v.z * 5.1) + 0.06 * Math.sin(v.z * 11.3 + v.x * 4.2);
      v.multiplyScalar(k);
      p0.setXYZ(i, v.x, v.y, v.z);
    }
    b.computeVertexNormals();
    b.userData.uvPropio = true;
    return b;
  });
  const r_ = azar(Math.round(x * 13 + y * 7 + z) + 101);
  // Tres capas de opacidad: el núcleo denso abajo y jirones cada vez más transparentes arriba y a sotavento.
  const total = n * 3;
  for (let k = 0; k < total; k++) {
    const u = k / (total - 1);
    const capa = Math.min(2, Math.floor(u * 3));
    const m = matVapor(color, Math.min(1, opacidad * [1.1, 0.8, 0.5][capa]));
    const rk = r * (0.75 + 1.1 * u) * (0.8 + 0.45 * r_());
    const o = poner(p, geo, m, deriva * r * 3.2 * u * u + (r_() - 0.5) * r * 0.7 * (0.4 + u),
      (r_() - 0.5) * r * 0.6 * (0.4 + u), r * 0.3 + u * n * r * 0.68);
    o.scale.set(rk * (1 + 0.3 * u), rk * (0.9 + 0.2 * r_()), rk * (0.75 - 0.15 * u));
    o.userData.vapor = {s: o.scale.clone(), f: k * 1.3};
    o.renderOrder = 10 + k;
  }
  g.add(sinSombra(p));
  return p;
};

const normalizar = (g: THREE.Group, largo: number, datos: Record<string, unknown> = {}) => {
  const n = new THREE.Group();
  g.scale.setScalar(1 / largo);
  n.add(g);
  Object.assign(n.userData, datos);
  return n;
};

/** Losa de parcela (solar de la instalación): hormigón o grava con borde biselado, apenas 0,6 m de alto. */
const parcela = (g: THREE.Object3D, w: number, l: number, color = '#C9C2B2', x = 0, y = 0) => {
  const geo = memo(`parcela${w}|${l}`, () => {
    const s = new THREE.Shape([new THREE.Vector2(-w / 2, -l / 2), new THREE.Vector2(w / 2, -l / 2), new THREE.Vector2(w / 2, l / 2),
      new THREE.Vector2(-w / 2, l / 2)]);
    return new THREE.ExtrudeGeometry(s, {depth: 0.3, bevelEnabled: true, bevelThickness: 0.3, bevelSize: 2.5, bevelSegments: 1});
  });
  return poner(g, geo, mat(color, {rug: 0.97, mapa: texSuelo()}), x, y, 0);
};

/** Calle o vial: cinta fina de asfalto. */
const vial = (g: THREE.Object3D, w: number, l: number, x: number, y: number, rz = 0, color = ASFALTO) =>
  poner(g, memo(`vial${w}|${l}`, () => new THREE.BoxGeometry(w, l, 0.25).translate(0, 0, 0.125)), mat(color, {rug: 0.9}), x, y, 0.6, rz);

/**
 * Nave industrial: chapa grecada con zócalo de hormigón, banda de ventanales, rejillas de ventilación, pretil de
 * cubierta, lucernarios y equipos (climatizadores, extractores, conductos) en el techo.
 */
const nave = (g: THREE.Object3D, w: number, l: number, h: number, x: number, y: number, color = GRIS_NAVE, techo = '#9EA4A6', z = 0) => {
  caja(g, chapa(color), w, l, h, x, y, z);
  caja(g, hormigon(HORMIGON_VIEJO), w + 0.4, l + 0.4, Math.min(3, h * 0.12), x, y, z);
  caja(g, mat(techo, {rug: 0.85, mapa: texMugre()}), w - 1.2, l - 1.2, 0.6, x, y, z + h);
  // Pretil: cuatro bordes que atrapan la luz en el canto de la cubierta.
  const pr = pinturaInd('#C9CCCC', 0.6);
  caja(g, pr, w, 0.6, 1.4, x, y - l / 2 + 0.3, z + h);
  caja(g, pr, w, 0.6, 1.4, x, y + l / 2 - 0.3, z + h);
  caja(g, pr, 0.6, l, 1.4, x - w / 2 + 0.3, y, z + h);
  caja(g, pr, 0.6, l, 1.4, x + w / 2 - 0.3, y, z + h);
  // Ventanales (fachadas largas y testeros) y rejillas de ventilación más abajo.
  const banda = Math.min(5, h * 0.16);
  caja(g, vidrio(), w + 0.3, l * 0.9, banda, x, y, z + h * 0.66);
  caja(g, vidrio(), w * 0.86, l + 0.3, banda, x, y, z + h * 0.66);
  const rej = mat('#FFFFFF', {rug: 0.6, metal: 0.3, mapa: texRejilla()});
  if (h > 12) {
    for (const s of [-1, 1]) {
      for (let i = 0; i < Math.max(1, Math.floor(l / 40)); i++) {
        caja(g, rej, 0.4, 6, 3, x + s * (w / 2 + 0.1), y - l / 2 + 12 + i * 40, z + h * 0.32);
      }
    }
    // Portón de camiones en el testero sur.
    caja(g, pinturaInd('#7E858A', 0.6), Math.min(8, w * 0.3), 0.4, Math.min(8, h * 0.3), x - w * 0.2, y - l / 2 - 0.1, z);
  }
  // Lucernarios (bandas claras) y equipos de cubierta.
  for (let i = 0; i < Math.max(1, Math.floor(l / 25)); i++) {
    caja(g, mat('#D8E0E4', {rug: 0.25, metal: 0.2}), w * 0.18, 8, 0.8, x - w * 0.2, y - l / 2 + 12 + i * 25, z + h + 0.6);
  }
  const n = Math.max(1, Math.round(l / 22));
  for (let i = 0; i < n; i++) {
    const yy = y - l / 2 + (l / n) * (i + 0.5);
    caja(g, pinturaInd('#B4B8BA'), Math.min(5, w * 0.25), 3.6, 2.2, x + w * 0.22, yy, z + h + 0.6);
    cil(g, acero(), 0.9, 0.9, 1.6, x + w * 0.05, yy + 4, z + h + 0.6, 10);
  }
  caja(g, acero(), 1.4, l * 0.7, 1.4, x + w * 0.36, y, z + h + 0.8); // conducto
};

/**
 * Vehículos (turismos de colores habituales y camiones) fundidos en una sola malla con su color en el vértice:
 * a escala de mapa son motas, en primer plano dan la escala humana. `sitios`: [x, y, giro, tipo 0 coche / 1 camión].
 */
const COLORES_COCHE: [number, number, number][] = [[0.93, 0.93, 0.92], [0.72, 0.74, 0.76], [0.25, 0.26, 0.28], [0.12, 0.12, 0.13],
  [0.62, 0.12, 0.1], [0.18, 0.28, 0.48], [0.85, 0.85, 0.82]];
const vehiculos = (g: THREE.Object3D, sitios: [number, number, number, number][], z = 0.6) => {
  const partes: THREE.BufferGeometry[] = [];
  const r = azar(sitios.length * 31 + Math.round(sitios[0][0]));
  const pinta = (geo: THREE.BufferGeometry, c: [number, number, number]) => pintarVertices(geo, () => c);
  for (const [x, y, a, tipo] of sitios) {
    if (tipo === 0) {
      const c = COLORES_COCHE[Math.floor(r() * COLORES_COCHE.length)];
      partes.push(pinta(new THREE.BoxGeometry(1.9, 4.6, 0.9).translate(0, 0, 0.75), c));
      partes.push(pinta(new THREE.BoxGeometry(1.7, 2.5, 0.6).translate(0, -0.2, 1.5), [c[0] * 0.35, c[1] * 0.38, c[2] * 0.42]));
    } else {
      partes.push(pinta(new THREE.BoxGeometry(2.5, 2.4, 2.9).translate(0, 6.6, 1.75), r() < 0.5 ? [0.85, 0.85, 0.83] : [0.6, 0.14, 0.12]));
      partes.push(pinta(new THREE.BoxGeometry(2.5, 12.5, 3.4).translate(0, -1.2, 2.1), [0.9, 0.9, 0.88]));
    }
    for (const q of partes.splice(-2)) {
      q.rotateZ(a).translate(x, y, z);
      partes.push(q);
    }
  }
  const geo = fundir(partes, false, true);
  geo.userData.uvPropio = true;
  return poner(g, geo, mat('#FFFFFF', {rug: 0.35, metal: 0.4}));
};

/** Aparcamiento: losa de asfalto con plazas y coches en batería (ocupación ~70 %). */
const aparcamiento = (g: THREE.Object3D, x: number, y: number, filas: number, plazas: number) => {
  const w = plazas * 2.7;
  const l = filas * 13;
  caja(g, mat('#62656A', {rug: 0.9}), w + 4, l + 4, 0.15, x, y, 0.6);
  const r = azar(filas * 97 + plazas);
  const s: [number, number, number, number][] = [];
  for (let f = 0; f < filas; f++) {
    for (let p = 0; p < plazas; p++) if (r() < 0.7) s.push([x - w / 2 + 1.35 + p * 2.7, y - l / 2 + 3 + f * 13 + (f % 2) * 6, 0, 0]);
  }
  if (s.length) vehiculos(g, s, 0.75);
};

/** Tráfico a lo largo de un vial recto (de (x0, y0) a (x1, y1)): coches y algún camión por los dos carriles. */
const trafico = (g: THREE.Object3D, x0: number, y0: number, x1: number, y1: number, n: number) => {
  const r = azar(Math.round(x0 * 3 + y1 * 5 + n) + 17);
  const a = Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2;
  const s: [number, number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5 + (r() - 0.5) * 0.6) / n;
    const lado = r() < 0.5 ? -1 : 1;
    const ox = Math.cos(a) * lado * 1.8;
    const oy = Math.sin(a) * lado * 1.8;
    s.push([x0 + (x1 - x0) * u + ox, y0 + (y1 - y0) * u + oy, a + (lado < 0 ? Math.PI : 0), r() < 0.3 ? 1 : 0]);
  }
  vehiculos(g, s, 0.85);
};

/** Tubería apoyada en durmientes a ras de suelo (de (x0, y0) a (x1, y1)), haz de n tubos. */
const tuberiaSuelo = (g: THREE.Object3D, x0: number, y0: number, x1: number, y1: number, n = 3, color = '#9C9F98') => {
  const L = Math.hypot(x1 - x0, y1 - y0);
  const a = Math.atan2(y1 - y0, x1 - x0);
  const p: THREE.BufferGeometry[] = [];
  for (let k = 0; k < n; k++) p.push(barra(v3(0, (k - (n - 1) / 2) * 1.4, 1.2), v3(L, (k - (n - 1) / 2) * 1.4, 1.2), 0.9 - (k % 2) * 0.3, 8));
  for (let s = 0; s <= L; s += 6) p.push(new THREE.BoxGeometry(0.6, n * 1.4 + 1, 0.7).translate(s, 0, 0.35));
  const geo = conAO(fundir(p), 1.5, 0.6);
  const o = poner(g, geo, mat(color, {rug: 0.45, metal: 0.5}), x0, y0, 0.6);
  o.rotation.z = a;
};

// ── Aerogenerador ────────────────────────────────────────────────────────────────

/**
 * Pala de aerogenerador: secciones de perfil aerodinámico (cuerda en x, espesor en y) a lo largo de +z, con torsión y
 * cuerda máxima hacia el 20 % del largo. Las bandas rojas de la punta (balizamiento diurno, como en Alemania) van en
 * los colores de vértice.
 */
const gPala = (L: number) => memo(`pala${L}`, () => {
  const S = [0, 0.04, 0.1, 0.2, 0.3, 0.45, 0.6, 0.72, 0.8, 0.835, 0.84, 0.88, 0.885, 0.915, 0.92, 0.96, 1];
  const cuerda = (s: number) => s < 0.04 ? 0.05 : s < 0.2 ? 0.05 + (s - 0.04) / 0.16 * 0.008 : 0.058 - (s - 0.2) / 0.8 * 0.05;
  const espesor = (s: number) => s < 0.04 ? 1 : s < 0.2 ? 1 - (s - 0.04) / 0.16 * 0.65 : 0.35 - (s - 0.2) * 0.22;
  const torsion = (s: number) => (s < 0.1 ? 14 : 14 * (1 - (s - 0.1) / 0.9)) * Math.PI / 180;
  const roja = (s: number) => (s >= 0.84 && s < 0.88) || s >= 0.92;
  const M = 10;
  const pos: number[] = [];
  const col: number[] = [];
  for (const s of S) {
    const c = cuerda(s) * L;
    const t = espesor(s);
    const desp = Math.min(1, s / 0.15) * 0.2 * c;
    const a = torsion(s);
    const [r, gg, b] = roja(s) ? [0.78, 0.16, 0.13] : [1, 1, 1];
    for (let j = 0; j < M; j++) {
      const f = (j / M) * Math.PI * 2;
      const px = 0.5 * c * Math.cos(f) + desp;
      const py = 0.5 * c * t * Math.sin(f) * (Math.sin(f) > 0 ? 1 : 0.55);
      pos.push(px * Math.cos(a) - py * Math.sin(a), px * Math.sin(a) + py * Math.cos(a), s * L);
      col.push(r, gg, b);
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < S.length - 1; i++) {
    for (let j = 0; j < M; j++) {
      const a = i * M + j;
      const b = i * M + ((j + 1) % M);
      idx.push(a, b, a + M, b, b + M, a + M);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
});

/**
 * Aerogenerador de eje horizontal tripala. Torre troncocónica de acero, góndola, buje y rotor (grupo `rotor`, gira
 * alrededor de su eje y; inclinado 5° hacia arriba como los reales).
 */
const turbina = (g: THREE.Object3D, H: number, D: number, x = 0, y = 0, z = 0, fase = 0) => {
  const t = new THREE.Group();
  t.position.set(x, y, z);
  const blanco = mat(BLANCO, {rug: 0.45, metal: 0.05});
  const rb = D * 0.03; // radio de la base de la torre (V150: ~4,5 m de diámetro)
  const rt = D * 0.017;
  cil(t, blanco, rb, rt, H - D * 0.016, 0, 0, 0, 28);
  caja(t, mat(OSCURO), 1.2, 0.3, 2.4, 0, -rb + 0.05, 0.5); // puerta
  // Góndola (V150: unos 12 m de largo; se escala con el rotor).
  const gl = D * 0.095;
  const gw = D * 0.029;
  poner(t, gCajaRedonda(gw, gl, gw * 1.05, gw * 0.2), blanco, 0, -gl * 0.12, H - gw * 0.5);
  caja(t, mat('#D8DADA', {rug: 0.5}), gw * 0.6, gl * 0.25, gw * 0.25, 0, -gl * 0.45, H + gw * 0.52); // refrigerador
  luzAviso(t, 0, -gl * 0.5, H + gw * 0.85, D * 0.0045, fase);
  // Rotor: buje (cono) y tres palas.
  const rotor = new THREE.Group();
  rotor.position.set(0, gl * 0.38 + D * 0.012, H);
  rotor.rotation.x = (5 * Math.PI) / 180;
  const rh = D * 0.022;
  const buje = gTorno(`buje${D}`, [[0, -rh * 0.8], [rh, -rh * 0.75], [rh * 1.02, 0], [rh * 0.75, rh * 1.2], [rh * 0.3, rh * 1.9], [0, rh * 2.1]], 20);
  // El torno va en z: se tumba hacia +y (el eje del rotor).
  const b = poner(rotor, buje, blanco);
  b.rotation.x = -Math.PI / 2;
  const L = D / 2 - rh * 0.5;
  for (let k = 0; k < 3; k++) {
    const p = poner(rotor, gPala(L), mat(BLANCO, {rug: 0.38, metal: 0.02}));
    p.rotation.y = (k * Math.PI * 2) / 3;
    p.position.set(0, rh * 0.3, 0);
    p.translateZ(rh * 0.5);
  }
  rotor.userData.gira = {fase: fase * 2.1, vel: 1.15}; // ~11 rpm
  t.add(rotor);
  g.add(t);
  return t;
};

/** Aerogenerador terrestre tipo Vestas V150-4.2 MW: rotor de 150 m, buje a 120 m (Vestas ofrece 105–166 m). */
const aerogenerador = () => {
  const g = new THREE.Group();
  const zapata = gTorno('zapata', [[0, 0], [11, 0], [11, 0.5], [4.5, 1.6], [0, 1.6]], 32);
  poner(g, zapata, hormigon(HORMIGON_VIEJO));
  caja(g, mat(GRAVA, {rug: 1}), 22, 40, 0.3, -18, -6, 0); // plataforma de grúa
  turbina(g, 120, 150);
  return normalizar(g, 150);
};

/** Pilote, pieza de transición amarilla con plataforma y embarcadero (monopilote de 8 m: rango habitual 7–10 m). */
const monopilote = (g: THREE.Object3D, x: number, y: number, r: number) => {
  cil(g, mat('#3C4248', {rug: 0.6, metal: 0.3}), r, r, 4, x, y, -2, 24);
  cil(g, pinturaInd(AMARILLO, 0.5), r * 1.02, r * 0.96, 18, x, y, 2, 24);
  poner(g, gCil(r * 1.9, r * 1.9, 0.7, 24), mat('#5C6166', {rug: 0.7, metal: 0.4}), x, y, 19.5);
  caja(g, pinturaInd(AMARILLO, 0.5), 2.2, 1.2, 14, x, y - r * 1.05, 3); // embarcadero de los barcos de servicio
  // Espuma del oleaje alrededor del pilote.
  poner(g, memo(`espuma${r}`, () => new THREE.RingGeometry(r * 1.02, r * 2.6, 28)), mat(ESPUMA, {opacidad: 0.55, rug: 1}), x, y, 0.15);
};

/** Aerogenerador marino tipo Haliade-X / SG 14-222: rotor de ~220 m y buje a ~140 m (orden de magnitud público). */
const aerogeneradorMarino = () => {
  const g = new THREE.Group();
  monopilote(g, 0, 0, 4);
  turbina(g, 140, 220, 0, 0, 20);
  return normalizar(g, 220);
};

/**
 * Parque eólico marino: 3 × 2 aerogeneradores y la subestación (plataforma sobre jacket). La separación real es de
 * 5–10 diámetros (≈1–2 km); aquí se comprime a ~1,6 diámetros para que quepa en una pieza legible.
 */
const parqueEolico = () => {
  const g = new THREE.Group();
  const D = 160;
  const sep = 260;
  let k = 0;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 2; j++) {
      const x = (i - 1) * sep + (j ? sep * 0.5 : 0) - sep * 0.25;
      const y = (j - 0.5) * sep;
      monopilote(g, x, y, 3.2);
      turbina(g, 105, D, x, y, 20, k++);
    }
  }
  // Subestación: topside de dos pisos sobre cuatro patas.
  const sx = sep * 1.25;
  const sy = -sep * 0.05;
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) cil(g, pinturaInd(AMARILLO), 1.4, 1.4, 22, sx + a * 12, sy + b * 10, -2, 10);
  caja(g, pinturaInd('#D9DCDD', 0.6), 34, 28, 16, sx, sy, 20);
  caja(g, pinturaInd(AMARILLO), 10, 8, 4, sx + 6, sy + 4, 36);
  caja(g, mat('#5C6166', {rug: 0.7, metal: 0.4}), 36, 30, 0.6, sx, sy, 20);
  return normalizar(g, 3 * sep + 40);
};

// ── Planta solar ─────────────────────────────────────────────────────────────────

/** Módulo fotovoltaico (60 células monocristalinas, marco de aluminio): textura que se repite a lo largo de la mesa. */
const texModulo = () => {
  const t = lienzo('modulo-fv', 128, 256, (c, w, h) => {
    c.fillStyle = '#C7CCD0';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#18243A';
    c.fillRect(4, 4, w - 8, h - 8);
    const cw = (w - 8) / 6;
    const ch = (h - 8) / 10;
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 10; j++) {
        const gr = c.createLinearGradient(0, 4 + j * ch, 0, 4 + (j + 1) * ch);
        gr.addColorStop(0, '#22345A');
        gr.addColorStop(1, '#1A2846');
        c.fillStyle = gr;
        c.fillRect(4 + i * cw + 1.5, 4 + j * ch + 1.5, cw - 3, ch - 3);
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

/**
 * Planta fotovoltaica de ~25 MW: 26 filas de mesas fijas (dos módulos en vertical, 4,6 m de fondo, 25° de
 * inclinación mirando a −y: al sur con rumbo 0), paso entre filas de 10 m, viales, inversores y subestación.
 */
const plantaSolar = () => {
  const g = new THREE.Group();
  const W = 380;
  const L = 280;
  parcela(g, W + 20, L + 20, '#BDB596');
  const tramo = 56;
  const fondo = 4.6;
  const incl = (25 * Math.PI) / 180;
  const filas = 24;
  const tramos = 6;
  // Una mesa: tablero inclinado (con uv: la textura del módulo) y su viga y postes, fundidos en dos geometrías.
  const mesas: THREE.BufferGeometry[] = [];
  const estructura: THREE.BufferGeometry[] = [];
  const tablero = new THREE.BoxGeometry(tramo, fondo, 0.06);
  tablero.rotateX(incl);
  const postes = [-1, -0.5, 0, 0.5, 1].map((u) => barra(v3(u * tramo * 0.47, 0.9, 0), v3(u * tramo * 0.47, 0.9, 2.6), 0.18));
  const postesB = [-1, -0.5, 0, 0.5, 1].map((u) => barra(v3(u * tramo * 0.47, -0.9, 0), v3(u * tramo * 0.47, -0.9, 1.0), 0.18));
  const viga = barra(v3(-tramo / 2, 0, 1.75), v3(tramo / 2, 0, 1.75), 0.25);
  for (let f = 0; f < filas; f++) {
    for (let t = 0; t < tramos; t++) {
      const x = -W / 2 + 12 + t * (tramo + 6) + tramo / 2 + (t >= 3 ? 8 : 0);
      const y = -L / 2 + 14 + f * 10 + (f >= 12 ? 10 : 0);
      if (t >= 4 && f < 4) continue; // esquina de la subestación
      mesas.push(en(tablero, x, y, 1.75));
      for (const p of [...postes, ...postesB, viga]) estructura.push(en(p, x, y, 0));
    }
  }
  const tex = texModulo();
  tex.repeat.set(tramo / 1.13, 2);
  const geoM = fundir(mesas, true);
  geoM.userData.uvPropio = true;
  pintarVertices(geoM, () => [1, 1, 1]);
  poner(g, geoM, mat('#FFFFFF', {mapa: tex, rug: 0.22, metal: 0.25, barniz: 0.8}));
  poner(g, conAO(fundir(estructura), 2.5, 0.55), mat(GALVANIZADO, {rug: 0.5, metal: 0.5}));
  // Viales de servicio (cruz central) e inversores en casetas blancas.
  vial(g, 8, L, -W / 2 + 12 + 3 * (tramo + 6) + 1, 0, 0, GRAVA);
  vial(g, W, 8, 0, -L / 2 + 14 + 12 * 10 - 1, 0, GRAVA);
  for (const [x, y] of [[-110, -70], [-110, 70], [70, 70], [70, -40]]) {
    caja(g, pinturaInd(BLANCO_FRIO, 0.6), 12, 2.6, 3, x, y + 2, 0.6);
    caja(g, pinturaInd('#7E878D'), 3, 2.4, 2.4, x + 8, y + 2, 0.6);
  }
  // Subestación: transformadores, pórticos y edificio de control.
  const sx = W / 2 - 55;
  const sy = -L / 2 + 26;
  caja(g, mat(GRAVA, {rug: 1}), 80, 40, 0.3, sx, sy, 0.6);
  for (const i of [-1, 1]) {
    caja(g, pinturaInd('#6F7A73', 0.6), 8, 6, 5, sx + i * 14, sy + 4, 0.9);
    for (const j of [-1, 0, 1]) cil(g, mat('#B5B7AE', {rug: 0.5}), 0.35, 0.35, 3, sx + i * 14 + j * 2.2, sy + 4, 5.9, 8);
  }
  const portico: THREE.BufferGeometry[] = [];
  for (const i of [-30, -18, 0, 18]) {
    portico.push(barra(v3(i, -8, 0), v3(i, -8, 12), 0.6), barra(v3(i, 8, 0), v3(i, 8, 12), 0.6), barra(v3(i, -8, 12), v3(i, 8, 12), 0.5));
  }
  poner(g, conAO(fundir(portico), 4, 0.6), mat(GALVANIZADO, {rug: 0.5, metal: 0.5}), sx, sy, 0.9);
  caja(g, pinturaInd(BLANCO_FRIO, 0.6), 18, 9, 4.5, sx + 28, sy + 10, 0.9);
  vehiculos(g, [[sx + 28, sy - 4, Math.PI / 2, 0], [sx + 33, sy - 4, Math.PI / 2, 0], [-W / 2 + 12 + 3 * (tramo + 6) + 1, 40, 0, 0]]);
  return normalizar(g, W + 20);
};

// ── Torre de refrigeración y penacho ─────────────────────────────────────────────

/**
 * Torre de refrigeración de tiro natural: hiperboloide de hormigón (pared ~1 m, aquí 1,2), garganta al 78 % de la
 * altura, apoyada sobre una corona de pilares en V que deja ver el interior oscuro. Proporciones de las de 150–165 m
 * (Cattenom, Temelín: ~130 m de diámetro en la base; aprox.).
 */
const torreRefrigeracion = (g: THREE.Object3D, H: number, rBase: number, x: number, y: number, vapor = true) => {
  const zp = H * 0.065; // altura de los pilares
  const rg = rBase * 0.6;
  const zg = H * 0.78;
  const b = zg / Math.sqrt((rBase / rg) ** 2 - 1);
  const r = (z: number) => rg * Math.sqrt(1 + ((z - zg) / b) ** 2);
  const ext: [number, number][] = [];
  const N = 16;
  for (let i = 0; i <= N; i++) ext.push([r(zp + ((H - zp) * i) / N), zp + ((H - zp) * i) / N]);
  const e = 1.2;
  const perfil: [number, number][] = [...ext, [r(H) - e * 0.5, H + 0.6], ...ext.slice().reverse().map(([rr, z]) => [rr - e, z] as [number, number])];
  const geo = gTorno(`torre${H}|${rBase}`, perfil, 48);
  // Hormigón: más oscuro dentro, regueros de humedad bajo la coronación y un pie algo más sucio.
  pintarVertices(geo, (px, py, pz) => {
    const dentro = Math.hypot(px, py) < r(pz) - e * 0.5;
    const pie = 0.72 + 0.28 * suave((pz - zp) / (H * 0.25));
    const corona = 1 - 0.12 * suave((pz - H * 0.82) / (H * 0.18));
    const v = (dentro ? 0.5 : 1) * pie * corona;
    return [v, v, v * 0.99];
  });
  poner(g, geo, hormigon('#D3CFC6'), x, y, 0);
  // Pilares en V (36 pares) y el estanque oscuro del fondo.
  const pil: THREE.BufferGeometry[] = [];
  const n = 36;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 0.5) / n) * Math.PI * 2;
    const r0 = rBase + 0.6;
    const r1 = r(zp) - 0.6;
    pil.push(barra(v3(Math.cos(a0) * r0, Math.sin(a0) * r0, 0), v3(Math.cos(a1) * r1, Math.sin(a1) * r1, zp + 0.5), 1.1));
    pil.push(barra(v3(Math.cos(a1 + Math.PI / n) * r0, Math.sin(a1 + Math.PI / n) * r0, 0), v3(Math.cos(a1) * r1, Math.sin(a1) * r1, zp + 0.5), 1.1));
  }
  poner(g, memo(`pilares${H}|${rBase}`, () => conAO(fundir(pil), zp, 0.55)), hormigon(HORMIGON_VIEJO), x, y, 0);
  poner(g, memo(`estanque${rBase}`, () => new THREE.CircleGeometry(rBase + 0.5, 48)), mat('#1F2B30', {rug: 0.2, barniz: 0.6}), x, y, 0.3);
  poner(g, memo(`bordillo${rBase}`, () => new THREE.RingGeometry(rBase + 0.5, rBase + 3, 48)), hormigon(HORMIGON_OSCURO), x, y, 0.35);
  if (vapor) penacho(g, x, y, H - 2, r(H) * 0.75, 6, 1.6, VAPOR, 0.9);
};

// ── Central nuclear ──────────────────────────────────────────────────────────────

/**
 * Edificio de contención de un PWR: cilindro de hormigón de ~44 m de diámetro y ~48 m de muro con cúpula (≈ 65–70 m
 * en total; valores típicos de los 900–1300 MWe, aprox.), anillo de edificios auxiliares al pie.
 */
const contencion = (g: THREE.Object3D, x: number, y: number) => {
  const r = 22;
  cil(g, hormigon('#D8D4CB'), r, r, 48, x, y, 0, 40);
  poner(g, gCupula(r, 17, 40), hormigon('#CCC7BC'), x, y, 48);
  poner(g, memo('anillo-cont', () => new THREE.TorusGeometry(r + 0.2, 0.5, 6, 40)), hormigon(HORMIGON_OSCURO), x, y, 46);
  // Edificio de combustible y auxiliares (bloques bajos).
  caja(g, hormigon(HORMIGON_VIEJO), 34, 30, 26, x - 30, y + 6, 0);
  caja(g, hormigon('#C4BEB3'), 26, 36, 20, x + 30, y + 4, 0);
  caja(g, hormigon('#C4BEB3'), 40, 18, 16, x, y + 30, 0);
};

/**
 * Central nuclear de dos reactores PWR (tipo Cattenom / Grafenrheinfeld): dos contenciones, sala de turbinas de
 * ~110 × 45 × 38 m por grupo, chimenea de ventilación de ~100 m y dos torres de refrigeración de 165 m con penacho.
 */
const centralNuclear = () => {
  const g = new THREE.Group();
  parcela(g, 420, 360, '#C8C3B6', 0, 10);
  vial(g, 400, 10, 0, -150);
  vial(g, 10, 300, 175, 10);
  for (const [i, x] of [[0, -95], [1, -5]] as const) {
    const y = -55;
    contencion(g, x, y);
    // Sala de turbinas (al sur) con revestimiento azul grisáceo y nave de transformadores.
    nave(g, 46, 112, 38, x + 8, y - 72 + 30, i ? AZUL_NAVE : '#7B8E9C', '#A9AFB2');
    caja(g, pinturaInd('#6F7A73', 0.6), 9, 7, 7, x + 40, y - 70, 0);
    caja(g, pinturaInd('#6F7A73', 0.6), 9, 7, 7, x + 40, y - 56, 0);
  }
  // Chimenea de ventilación (celosía + tubo) entre los dos grupos.
  cil(g, pinturaInd(BLANCO_FRIO, 0.6), 2.4, 2.2, 100, -50, -20, 0, 16);
  const fr: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + Math.PI / 4;
    fr.push(barra(v3(Math.cos(a) * 7, Math.sin(a) * 7, 0), v3(Math.cos(a) * 3, Math.sin(a) * 3, 96), 0.7));
  }
  for (let z = 12; z < 96; z += 12) {
    const s = 7 - (4 * z) / 96;
    fr.push(barra(v3(-s, -s, z), v3(s, -s, z), 0.4), barra(v3(s, -s, z), v3(s, s, z), 0.4),
      barra(v3(s, s, z), v3(-s, s, z), 0.4), barra(v3(-s, s, z), v3(-s, -s, z), 0.4));
  }
  poner(g, memo('celosia-ventilacion', () => conAO(fundir(fr), 10)), mat(ROJO_AVISO, {rug: 0.6, metal: 0.2}), -50, -20, 0);
  luzAviso(g, -50, -20, 101, 1.4);
  // Torres de refrigeración (165 m, 120 m de diámetro en la base).
  torreRefrigeracion(g, 165, 60, -105, 95);
  torreRefrigeracion(g, 165, 60, 45, 105);
  // Acceso: tráfico en el vial, aparcamiento del personal y edificio de oficinas.
  trafico(g, -200, -150, 200, -150, 9);
  trafico(g, 175, -140, 175, 160, 5);
  aparcamiento(g, 110, -118, 3, 22);
  nave(g, 50, 18, 12, 95, -90, '#C9CDCB', '#AEB3B5');
  // Parque de transformadores y salida de línea (pórticos) al este de las salas de turbinas.
  const port: THREE.BufferGeometry[] = [];
  for (const yy of [-30, -10, 10]) {
    port.push(barra(v3(-10, yy, 0), v3(-10, yy, 22), 0.9), barra(v3(10, yy, 0), v3(10, yy, 22), 0.9), barra(v3(-10, yy, 22), v3(10, yy, 22), 0.8));
  }
  poner(g, memo('porticos-nuclear', () => conAO(fundir(port), 6)), mat(GALVANIZADO, {rug: 0.5, metal: 0.55}), 80, -10, 0.6);
  for (const yy of [-30, -10, 10]) caja(g, pinturaInd('#6F7A73', 0.6), 8, 6, 6, 62, -10 + yy, 0.6);
  // Estación de bombeo y canal de toma.
  caja(g, hormigon(HORMIGON_VIEJO), 30, 16, 10, 150, -60, 0);
  poner(g, memo('canal', () => new THREE.PlaneGeometry(14, 120)), agua(), 150, -10, 0.7);
  return normalizar(g, 420);
};

// ── Central térmica de carbón ────────────────────────────────────────────────────

/**
 * Chimenea de hormigón con el balizamiento diurno de la OACI (franjas rojas y blancas en el tercio superior, la última
 * roja) en los colores de vértice: el perfil duplica cada cota de cambio para que el borde sea nítido.
 */
const chimenea = (g: THREE.Object3D, H: number, rb: number, rt: number, x: number, y: number) => {
  const geo = memo(`chimenea${H}|${rb}|${rt}`, () => {
    const franjas = 7;
    const z0 = H * (1 - 0.3);
    const p: [number, number][] = [[0, 0], [rb, 0]];
    const rr = (z: number) => rb + (rt - rb) * (z / H);
    for (let i = 0; i <= franjas; i++) {
      const z = z0 + ((H - z0) * i) / franjas;
      p.push([rr(z), z - 0.01], [rr(z), z + 0.01]);
    }
    p.push([rt, H], [rt * 0.82, H], [rt * 0.82, H - 6]);
    const geo = new THREE.LatheGeometry(p.map(([r, z]) => new THREE.Vector2(Math.max(1e-4, r), z)), 24).rotateX(Math.PI / 2);
    return pintarVertices(geo, (px, py, pz) => {
      if (Math.hypot(px, py) < rr(pz) * 0.9 && pz > H - 7) return [0.12, 0.12, 0.12]; // boca ennegrecida
      if (pz >= z0 - 0.005) {
        const i = Math.min(franjas - 1, Math.floor(((pz - z0) / (H - z0)) * franjas + 1e-4));
        if ((franjas - 1 - i) % 2 === 0) return [0.78, 0.2, 0.16];
      }
      const v = 0.68 + 0.32 * suave(pz / (H * 0.2));
      return [v, v, v];
    });
  });
  poner(g, geo, hormigon('#E2DED6'), x, y, 0);
  luzAviso(g, x, y + rt, H + 1, 1.3, 0);
  luzAviso(g, x, y + rt * 1.05, H * 0.66, 1.1, 0.4);
};

/**
 * Central de carbón de ~1 GW (dos grupos): calderas de ~95 m (orden de magnitud de las supercríticas; aprox.), sala
 * de turbinas, desulfuración, chimenea de 220 m, parque de carbón con dos pilas y cintas, y una torre de refrigeración.
 */
const centralTermica = () => {
  const g = new THREE.Group();
  parcela(g, 440, 360, '#C4BDAE', 0, 0);
  vial(g, 420, 9, 0, -165);
  // Sala de turbinas y calderas (bloques altos con revestimiento claro).
  nave(g, 40, 150, 34, -40, -60, '#9AA6AD', '#B2B7B9');
  for (const y of [-100, -20]) {
    caja(g, pinturaInd('#B7BEC1', 0.7), 52, 56, 92, 5, y, 0);
    caja(g, pinturaInd('#9AA3A8', 0.7), 52, 56, 1, 5, y, 92);
    caja(g, vidrio(), 52.4, 40, 3, 5, y, 70);
    caja(g, vidrio(), 52.4, 40, 3, 5, y, 40);
    // Precipitador electrostático y conductos de humos hacia la chimenea.
    caja(g, pinturaInd('#8E979C', 0.6), 30, 46, 28, 60, y, 0);
    for (const k of [-1, 1]) cil(g, pinturaInd('#7F888C'), 3, 3, 2, 60 + k * 8, y, 28, 10);
    caja(g, pinturaInd('#8E979C', 0.6), 26, 6, 6, 88, y + (y < -50 ? 22 : -22), 22);
    // Absorbedor de desulfuración (cilindro).
    cil(g, pinturaInd('#D6D8D4', 0.6), 9, 9, 40, 90, y, 0, 24);
  }
  chimenea(g, 220, 12, 7.5, 112, -60);
  penacho(g, 112, -60, 224, 7, 6, 2.2, '#E4E2DD', 0.75);
  // Parque de carbón: dos pilas prismáticas (perfil de acopio) y apiladora-recogedora sobre carriles.
  const pila = memo('pila-carbon', () => {
    const s = new THREE.Shape([new THREE.Vector2(-22, 0), new THREE.Vector2(22, 0), new THREE.Vector2(6, 15), new THREE.Vector2(-6, 15)]);
    return new THREE.ExtrudeGeometry(s, {depth: 170, bevelEnabled: true, bevelThickness: 14, bevelSize: 1, bevelSegments: 2})
      .rotateX(Math.PI / 2).rotateZ(0).translate(0, 85, 0);
  });
  for (const x of [-170, -100]) poner(g, pila, mat(CARBON, {rug: 0.95, plano: true}), x, 40, 0);
  caja(g, mat('#4E5156', {rug: 0.7}), 1.2, 200, 0.6, -135, 40, 0.6);
  const ar = new THREE.Group();
  caja(ar, pinturaInd(AMARILLO, 0.5), 10, 14, 12, 0, 0, 0);
  const pluma = caja(ar, pinturaInd(AMARILLO, 0.5), 3, 50, 3, 0, 22, 12);
  pluma.rotation.x = 0.18;
  ar.position.set(-135, 20, 0.6);
  ar.rotation.z = Math.PI / 2;
  g.add(ar);
  // Cinta transportadora cubierta hasta las calderas.
  const cinta = caja(g, pinturaInd('#A9AFB1', 0.7), 5, 130, 5, -60, 80, 0);
  cinta.rotation.x = -0.32;
  cinta.position.z = 6;
  caja(g, pinturaInd('#A9AFB1', 0.7), 12, 12, 46, -40, 18, 0);
  trafico(g, -210, -165, 210, -165, 10);
  aparcamiento(g, 150, -130, 2, 18);
  vehiculos(g, [[-165, -40, 0.3, 1], [-150, -45, 0.2, 1], [-120, -50, 1.6, 1]]);
  tuberiaSuelo(g, -10, -140, 100, -140, 3, '#8E9794');
  // Torre de refrigeración más pequeña (125 m).
  torreRefrigeracion(g, 125, 46, 120, 105);
  return normalizar(g, 440);
};

// ── Refinería / petroquímica ─────────────────────────────────────────────────────

/** Tanque de techo flotante (crudo): virola abierta con el techo hundido unos metros y anillo rigidizador. */
const tanqueFlotante = (g: THREE.Object3D, r: number, h: number, x: number, y: number) => {
  const geo = gTorno(`tflot${r}|${h}`, [[r, 0], [r, h], [r - 0.6, h], [r - 0.6, h - 4], [0, h - 4]], 48);
  pintarVertices(geo, (px, py, pz) => {
    const dentro = Math.hypot(px, py) < r - 0.3;
    const v = dentro ? (pz < h - 3.9 ? 0.62 : 0.55) : 0.7 + 0.3 * suave(pz / (h * 0.5));
    return [v, v, v];
  });
  poner(g, geo, pinturaInd('#E9E8E2', 0.5), x, y, 0);
  poner(g, memo(`techo${r}`, () => new THREE.CircleGeometry(r - 0.7, 40).translate(0, 0, 0.02)), mat('#8D9196', {rug: 0.55, metal: 0.4}), x, y, h - 3.85);
  poner(g, memo(`viga${r}`, () => new THREE.TorusGeometry(r + 0.6, 0.45, 4, 48)), pinturaInd('#D5D5CF'), x, y, h - 2);
  // Cubeto: muro bajo de contención alrededor.
  const c = r + 9;
  for (const [w, l, dx, dy] of [[2 * c, 1, 0, c], [2 * c, 1, 0, -c], [1, 2 * c, c, 0], [1, 2 * c, -c, 0]]) caja(g, hormigon(HORMIGON_VIEJO), w, l, 2.2, x + dx, y + dy, 0);
};

/** Tanque de techo cónico fijo (productos). */
const tanqueFijo = (g: THREE.Object3D, r: number, h: number, x: number, y: number, color = '#E4E4DE') => {
  cil(g, pinturaInd(color, 0.5), r, r, h, x, y, 0, 32);
  poner(g, gTorno(`cono${r}`, [[r + 0.2, 0], [r * 0.15, r * 0.2], [0, r * 0.21]], 32), pinturaInd('#C9CBC7', 0.5), x, y, h);
};

/** Esfera de GLP sobre patas (≈ 16–20 m de diámetro), con anillo de pasarela. */
const esferaGas = (g: THREE.Object3D, r: number, x: number, y: number, color = '#EDEDE6') => {
  const zc = r * 1.3;
  poner(g, gEsfera(r, 28, 18), pinturaInd(color, 0.35), x, y, zc);
  const p: THREE.BufferGeometry[] = [];
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    p.push(barra(v3(Math.cos(a) * r, Math.sin(a) * r, 0), v3(Math.cos(a) * r, Math.sin(a) * r, zc), 0.9, 8));
    p.push(barra(v3(Math.cos(a) * r, Math.sin(a) * r, 1), v3(Math.cos(a + (2 * Math.PI) / n) * r, Math.sin(a + (2 * Math.PI) / n) * r, zc * 0.7), 0.3));
  }
  poner(g, memo(`patas${r}`, () => conAO(fundir(p), zc * 0.6, 0.6)), pinturaInd('#C9CBC7'), x, y, 0);
  poner(g, memo(`pasarela${r}`, () => new THREE.TorusGeometry(r * 1.01, 0.35, 4, 40)), acero(), x, y, zc);
};

/** Columna de destilación aislada (chapa de aluminio) con plataformas cada ~10 m y faldón. */
const columna = (g: THREE.Object3D, r: number, h: number, x: number, y: number, rInf = r) => {
  if (rInf !== r) {
    cil(g, aluminio(), rInf, rInf, h * 0.35, x, y, 0, 24);
    cil(g, aluminio(), rInf, r, h * 0.08, x, y, h * 0.35, 24);
    cil(g, aluminio(), r, r, h * 0.57, x, y, h * 0.43, 24);
  } else cil(g, aluminio(), r, r, h, x, y, 0, 24);
  poner(g, gCupula(r, r * 0.5, 20), aluminio(), x, y, h);
  for (let z = 9; z < h - 2; z += 10) {
    const rr = z < h * 0.35 ? rInf : r;
    poner(g, memo(`plat${rr}`, () => new THREE.RingGeometry(rr, rr + 1.4, 24, 1, 0, Math.PI * 1.3).translate(0, 0, 0)),
      mat('#6B7176', {rug: 0.6, metal: 0.4, doble: true}), x, y, z);
  }
};

/**
 * Unidad de proceso genérica en un rectángulo: recipientes verticales y horizontales, intercambiadores, bombas,
 * pequeñas estructuras de celosía y una sala de control. Da la densidad de "selva de tubos" de una refinería real.
 */
const unidadProceso = (g: THREE.Object3D, x: number, y: number, w: number, l: number, semilla: number) => {
  const r = azar(semilla);
  const plata = aluminio();
  const pint = pinturaInd('#C9C6BC');
  const verde = pinturaInd('#7F8F7E');
  const n = Math.round((w * l) / 260);
  for (let i = 0; i < n; i++) {
    const px = x - w / 2 + 4 + r() * (w - 8);
    const py = y - l / 2 + 4 + r() * (l - 8);
    const t = r();
    if (t < 0.3) {
      // Recipiente vertical con cúpula.
      const rr = 1.2 + r() * 2;
      const hh = 6 + r() * 18;
      cil(g, plata, rr, rr, hh, px, py, 0.6, 14);
      poner(g, gCupula(rr, rr * 0.5, 14), plata, px, py, 0.6 + hh);
    } else if (t < 0.55) {
      // Recipiente horizontal (tambor) sobre dos silletas.
      const rr = 1 + r() * 1.4;
      const L = 6 + r() * 8;
      const d = poner(g, memo(`tambor${rr.toFixed(1)}|${L.toFixed(0)}`, () => new THREE.CapsuleGeometry(rr, L, 4, 12).rotateZ(Math.PI / 2)), r() < 0.5 ? plata : pint,
        px, py, 0.6 + rr + 1.2);
      d.rotation.z = r() < 0.5 ? 0 : Math.PI / 2;
    } else if (t < 0.72) {
      // Intercambiador de carcasa y tubos (pareja de cilindros tumbados).
      for (const k of [-1, 1]) {
        poner(g, memo('intercambiador', () => new THREE.CylinderGeometry(0.8, 0.8, 7, 10).rotateZ(Math.PI / 2)), verde, px, py + k * 1, 1.6);
      }
    } else if (t < 0.85) {
      // Bombas en hilera.
      for (let k = 0; k < 4; k++) caja(g, pinturaInd(k % 2 ? '#5F7D9A' : '#4E6A86'), 1.2, 2.4, 1.2, px + k * 2, py, 0.6);
    } else if (t < 0.95) {
      // Estructura de celosía de dos o tres pisos.
      const e = memo('estructura-proceso', () => conAO(celosia(10, 10, 18, 3, 0.45), 6));
      poner(g, e, mat('#8E8B7E', {rug: 0.6, metal: 0.4}), px, py, 0.6);
      caja(g, mat('#6B7176', {rug: 0.6, metal: 0.4}), 10, 10, 0.3, px, py, 6.6);
      caja(g, mat('#6B7176', {rug: 0.6, metal: 0.4}), 10, 10, 0.3, px, py, 12.6);
    } else {
      nave(g, 14, 10, 5, px, py, '#D2D0C8', '#A9ADAF', 0.6);
    }
  }
};

/** Bastidor de tuberías (rack): pórticos cada 8 m y un haz de tubos a dos alturas. */
const rack = (g: THREE.Object3D, largo: number, x: number, y: number, rz = 0) => {
  const geo = memo(`rack${largo}`, () => {
    const p: THREE.BufferGeometry[] = [];
    for (let s = -largo / 2; s <= largo / 2; s += 8) {
      p.push(barra(v3(s, -3, 0), v3(s, -3, 9), 0.6), barra(v3(s, 3, 0), v3(s, 3, 9), 0.6), barra(v3(s, -3, 9), v3(s, 3, 9), 0.5),
        barra(v3(s, -3, 5.5), v3(s, 3, 5.5), 0.5));
    }
    for (let k = 0; k < 5; k++) {
      p.push(barra(v3(-largo / 2, -2.4 + k * 1.2, 9.6), v3(largo / 2, -2.4 + k * 1.2, 9.6), 0.8 - (k % 2) * 0.3, 6));
      if (k < 3) p.push(barra(v3(-largo / 2, -2 + k * 1.6, 6.1), v3(largo / 2, -2 + k * 1.6, 6.1), 0.6, 6));
    }
    return conAO(fundir(p), 6, 0.6);
  });
  poner(g, geo, mat('#8C8F88', {rug: 0.55, metal: 0.45}), x, y, 0.6, rz);
};

/** Antorcha: fuste de 100 m (con tirantes) y la llama en la punta. */
const antorcha = (g: THREE.Object3D, h: number, x: number, y: number) => {
  cil(g, pinturaInd('#9A9E9F', 0.55), 1.4, 1.0, h, x, y, 0, 12);
  for (let k = 0; k < 6; k++) cil(g, pinturaInd(k % 2 ? BLANCO : ROJO_AVISO, 0.55), 1.06, 1.02, 3, x, y, h - 18 + k * 3, 12);
  const t: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI * 2) / 3;
    t.push(barra(v3(Math.cos(a) * h * 0.4, Math.sin(a) * h * 0.4, 0), v3(0, 0, h * 0.7), 0.25, 4));
  }
  poner(g, memo(`tirantes${h}`, () => conAO(fundir(t), 2)), mat('#4A4D50', {rug: 0.5, metal: 0.6}), x, y, 0);
  llama(g, x, y, h, h * 0.16);
  luzAviso(g, x + 1.3, y, h * 0.55, 0.8, 0.7);
};

/**
 * Refinería de ~200 000 b/d compactada: unidad de crudo (columna atmosférica Ø 8 m × 60 m y de vacío Ø 12 m en la
 * base), cuatro columnas menores, hornos con chimeneas, racks, aerorrefrigerantes, cracker catalítico, tanques de
 * techo flotante (Ø 76 m: orden de los de 100 000 m³), tanques de productos, esferas de GLP y la antorcha con llama.
 * La distancia entre áreas se acorta (en una real habría el doble de separación).
 */
const refineria = () => {
  const g = new THREE.Group();
  parcela(g, 470, 380, '#C8C1B1');
  vial(g, 450, 9, 0, -10);
  vial(g, 9, 360, 40, 0);
  // Área de proceso (sur-oeste).
  columna(g, 4, 60, -120, -80);
  columna(g, 4.5, 52, -95, -80, 6.5);
  columna(g, 2.6, 44, -140, -55);
  columna(g, 2.2, 38, -120, -50);
  columna(g, 3, 46, -70, -55);
  columna(g, 1.8, 34, -60, -105);
  // Hornos con chimeneas.
  for (const x of [-170, -150]) {
    caja(g, pinturaInd('#9C8C7C', 0.7), 16, 24, 22, x, -100, 0);
    cil(g, pinturaInd('#8F9295', 0.6), 1.8, 1.6, 55, x, -114, 0, 12);
  }
  // Cracker catalítico: estructura con reactor y regenerador.
  const fcc: THREE.BufferGeometry[] = [];
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) fcc.push(barra(v3(a * 9, b * 9, 0), v3(a * 9, b * 9, 58), 0.9));
  for (let z = 10; z <= 58; z += 12) {
    fcc.push(barra(v3(-9, -9, z), v3(9, -9, z), 0.6), barra(v3(9, -9, z), v3(9, 9, z), 0.6), barra(v3(9, 9, z), v3(-9, 9, z), 0.6),
      barra(v3(-9, 9, z), v3(-9, -9, z), 0.6));
  }
  poner(g, memo('fcc', () => conAO(fundir(fcc), 10)), mat('#7D7A70', {rug: 0.6, metal: 0.4}), -20, -95, 0);
  cil(g, aluminio(), 6, 6, 40, -24, -95, 18, 20);
  poner(g, gCupula(6, 3, 20), aluminio(), -24, -95, 58);
  cil(g, aluminio(), 4, 4, 26, -14, -92, 32, 20);
  poner(g, gCupula(4, 2, 20), aluminio(), -14, -92, 58);
  // Unidades de proceso alrededor de las columnas (densidad de selva de tubos).
  unidadProceso(g, -150, -75, 70, 60, 5);
  unidadProceso(g, -40, -60, 50, 50, 9);
  unidadProceso(g, -100, -150, 90, 30, 13);
  unidadProceso(g, 130, -110, 90, 60, 21);
  unidadProceso(g, 100, 10, 50, 26, 27);
  // Racks y aerorrefrigerantes.
  rack(g, 200, -95, -30);
  rack(g, 120, -10, -50, Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    caja(g, pinturaInd('#9AA0A3', 0.6), 12, 12, 10, -170 + i * 13, -145, 0);
    poner(g, memo('ventilador', () => new THREE.CircleGeometry(5, 18)), mat('#2E3236', {rug: 0.6}), -170 + i * 13, -145, 10.05);
  }
  // Parque de tanques (norte).
  for (const [x, y] of [[-160, 120], [-60, 120], [-160, 30 + 10], [-60, 40]]) tanqueFlotante(g, 30, 20, x, y);
  for (const [x, y] of [[80, 140], [120, 140], [160, 140], [80, 100], [120, 100], [160, 100]]) tanqueFijo(g, 14, 16, x, y);
  for (const [x, y] of [[90, 40], [125, 40], [160, 40]]) esferaGas(g, 9, x, y);
  // Petroquímica (sureste): dos columnas altas y naves.
  columna(g, 3.2, 70, 110, -90);
  columna(g, 2.4, 56, 128, -80);
  nave(g, 40, 30, 16, 165, -75, '#A8B0B4');
  rack(g, 120, 120, -40);
  rack(g, 160, -100, -128);
  rack(g, 100, 0, 30, Math.PI / 2);
  antorcha(g, 100, 200, -150);
  trafico(g, -225, -10, 225, -10, 12);
  trafico(g, 40, -180, 40, 180, 8);
  aparcamiento(g, 150, -155, 2, 16);
  // Cargadero de cisternas junto a los tanques de productos.
  caja(g, pinturaInd('#B7BBBD'), 40, 14, 0.4, 120, 70, 9);
  for (const xx of [-18, 18]) cil(g, acero(), 0.5, 0.5, 9, 120 + xx, 70, 0.6, 8);
  vehiculos(g, [[106, 70, Math.PI / 2, 1], [126, 70, Math.PI / 2, 1], [146, 64, Math.PI / 2, 1]]);
  tuberiaSuelo(g, -100, 80, 30, 80, 4, '#8E8F86');
  tuberiaSuelo(g, 45, 120, 45, 30, 3, '#8E8F86');
  tuberiaSuelo(g, -180, -60, -130, -60, 3, '#8E8F86');
  return normalizar(g, 470);
};

// ── Plataforma petrolera semisumergible ─────────────────────────────────────────

/** Celosía de torre de perforación: base b0, cima b1, alto h, paneles con cruces de San Andrés. */
const celosia = (b0: number, b1: number, h: number, paneles: number, grosor: number) => {
  const p: THREE.BufferGeometry[] = [];
  const s = (z: number) => (b0 + (b1 - b0) * (z / h)) / 2;
  const esquinas = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [a, b] of esquinas) p.push(barra(v3(a * s(0), b * s(0), 0), v3(a * s(h), b * s(h), h), grosor));
  for (let i = 0; i < paneles; i++) {
    const z0 = (h * i) / paneles;
    const z1 = (h * (i + 1)) / paneles;
    for (let k = 0; k < 4; k++) {
      const [a0, b0_] = esquinas[k];
      const [a1, b1_] = esquinas[(k + 1) % 4];
      p.push(barra(v3(a0 * s(z1), b0_ * s(z1), z1), v3(a1 * s(z1), b1_ * s(z1), z1), grosor * 0.7));
      p.push(barra(v3(a0 * s(z0), b0_ * s(z0), z0), v3(a1 * s(z1), b1_ * s(z1), z1), grosor * 0.5));
      p.push(barra(v3(a1 * s(z0), b1_ * s(z0), z0), v3(a0 * s(z1), b0_ * s(z1), z1), grosor * 0.5));
    }
  }
  return fundir(p);
};

/** Helipuerto: octógono con la H, el círculo amarillo y el perímetro (textura). */
const texHelipuerto = () => lienzo('helipuerto', 256, 256, (c, w) => {
  c.fillStyle = '#3F4A45';
  c.fillRect(0, 0, w, w);
  c.strokeStyle = '#E8E8E0';
  c.lineWidth = 6;
  c.beginPath();
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    c.lineTo(w / 2 + Math.cos(a) * w * 0.47, w / 2 + Math.sin(a) * w * 0.47);
  }
  c.stroke();
  c.strokeStyle = '#E6C229';
  c.lineWidth = 12;
  c.beginPath();
  c.arc(w / 2, w / 2, w * 0.3, 0, Math.PI * 2);
  c.stroke();
  c.fillStyle = '#F2F2EC';
  c.font = `bold ${w * 0.38}px Arial`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('H', w / 2, w / 2 + 4);
});

/**
 * Semisumergible de perforación de 6.ª generación (tipo GVA 7500 / West Hercules; medidas aproximadas): cuatro
 * columnas de ~17 m, cubierta-cajón de ~78 × 74 m a ~16 m sobre el agua (los pontones quedan sumergidos), torre de
 * perforación de ~64 m, helipuerto octogonal de ~22 m volado sobre la habilitación, dos grúas, botes salvavidas y
 * pluma de quemado de pruebas con llama.
 */
/** Ventanas de habilitación (mosaico de 3 m × una cubierta de 3 m): ventana con marco y cielo, junta de cubierta. */
const texVentanasHab = () => repetir(lienzo('ventanas-hab', 128, 128, (c, w, h) => {
  c.fillStyle = '#F6F6F3';
  c.fillRect(0, 0, w, h);
  const [x0, x1, y0, y1] = [w * 0.3, w * 0.7, h * 0.3, h * 0.62];
  c.fillStyle = '#B7BCC0';
  c.fillRect(x0 - 3, y0 - 3, x1 - x0 + 6, y1 - y0 + 6);
  const gv = c.createLinearGradient(0, y0, 0, y1);
  gv.addColorStop(0, '#7E95A6');
  gv.addColorStop(0.5, '#33475A');
  gv.addColorStop(1, '#1C2731');
  c.fillStyle = gv;
  c.fillRect(x0, y0, x1 - x0, y1 - y0);
  c.fillStyle = 'rgba(60,60,60,0.4)';
  c.fillRect(0, h - 3, w, 3);
  const gr = c.createLinearGradient(0, y1, 0, h);
  gr.addColorStop(0, 'rgba(140,90,50,0.15)');
  gr.addColorStop(1, 'rgba(140,90,50,0)');
  c.fillStyle = gr;
  c.fillRect(x0 + 6, y1, 3, h - y1);
}), 3);

/** Bote salvavidas cerrado (cápsula con la cubierta abombada), a lo largo de y; base en z = 0. */
const gBoteSalvavidas = (l: number, b: number) => memo(`bote${l}|${b}`, () =>
  new THREE.CapsuleGeometry(b / 2, l - b, 4, 12).scale(1, 1, 0.85).translate(0, 0, b * 0.42));

/** Grúa de pedestal: fuste, corona de giro, caseta con ventanas, castillete en A, pluma de celosía y gancho. */
const gruaPedestal = (g: THREE.Object3D, x: number, y: number, z: number, giro: number, alzada = 1.1) => {
  const amarillo = pinturaInd(AMARILLO);
  cil(g, amarillo, 2.2, 1.8, 10, x, y, z, 18);
  cil(g, pinturaInd(OSCURO, 0.5), 2.6, 2.6, 0.8, x, y, z + 10, 20);
  const gr = new THREE.Group();
  gr.position.set(x, y, z + 10.8);
  gr.rotation.z = giro;
  g.add(gr);
  poner(gr, gCajaRedonda(5, 6, 3.6, 0.5), amarillo, 0, -0.6, 0);
  caja(gr, vidrio(), 5.1, 2.0, 1.2, 0, 1.5, 1.8);
  caja(gr, vidrio(), 2.2, 6.1, 1.0, 1.0, -0.6, 2.0);
  for (const s of [-1, 1]) poner(gr, barra(v3(s * 1.6, -3, 3.6), v3(s * 0.4, -1.0, 9.5), 0.4), amarillo);
  poner(gr, barra(v3(-0.5, -1.0, 9.5), v3(0.5, -1.0, 9.5), 0.5), amarillo);
  const pl = poner(gr, memo('pluma-grua', () => conAO(celosia(2.4, 1.2, 40, 6, 0.35), 4)), amarillo);
  pl.rotation.x = -alzada;
  pl.position.set(0, 2.4, 1.6);
  // Cable del castillete a la punta y gancho colgando.
  const punta = v3(0, 2.4 + Math.sin(alzada) * 40, 1.6 + Math.cos(alzada) * 40);
  poner(gr, barra(v3(0, -1.0, 9.5), punta, 0.12), acero());
  poner(gr, barra(punta, v3(punta.x, punta.y, punta.z - 22), 0.08), acero());
  poner(gr, gCajaRedonda(0.9, 0.9, 1.3, 0.2), pinturaInd(NARANJA), punta.x, punta.y, punta.z - 23.3);
};

const plataformaPetrolera = () => {
  const g = new THREE.Group();
  const casco = pinturaInd('#C2462F', 0.55);
  const zc = 16;
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    poner(g, gCajaRedonda(17, 17, zc + 3, 3), casco, a * 28, b * 26, -3);
    poner(g, memo('espuma-col', () => new THREE.RingGeometry(9, 15, 24)), mat(ESPUMA, {opacidad: 0.5, rug: 1}), a * 28, b * 26, 0.2);
  }
  // Riostras horizontales entre columnas (sobre el agua, como en las de última generación).
  const ri: THREE.BufferGeometry[] = [barra(v3(-28, -26, 6), v3(28, -26, 6), 3, 12), barra(v3(-28, 26, 6), v3(28, 26, 6), 3, 12)];
  poner(g, memo('riostras', () => conAO(fundir(ri), 4)), casco, 0, 0, 0);
  // Cubierta-cajón (chapa con refuerzos y mugre), su cubierta y la barandilla perimetral.
  poner(g, gCajaRedonda(78, 74, 9, 0.8), chapa('#D9DAD5'), 0, 0, zc);
  caja(g, mat('#6E7468', {rug: 0.75, mapa: texMugre()}), 77, 73, 0.4, 0, 0, zc + 9);
  const baranda = pinturaInd(AMARILLO, 0.5);
  const bar: THREE.BufferGeometry[] = [];
  for (const [a, b, c, d] of [[-38.5, -36.5, 38.5, -36.5], [38.5, -36.5, 38.5, 36.5], [38.5, 36.5, -38.5, 36.5], [-38.5, 36.5, -38.5, -36.5]]) {
    bar.push(barra(v3(a, b, 10.5), v3(c, d, 10.5), 0.12, 4));
    const n = Math.round(Math.hypot(c - a, d - b) / 3);
    for (let i = 0; i <= n; i++) bar.push(barra(v3(a + ((c - a) * i) / n, b + ((d - b) * i) / n, 9.4), v3(a + ((c - a) * i) / n, b + ((d - b) * i) / n, 10.5), 0.08, 4));
  }
  poner(g, memo('baranda-plataforma', () => conAO(fundir(bar), 2)), baranda, 0, 0, zc);
  // Subestructura de perforación: cuatro pilares cajón con cruces, piso de perforación, caseta del perforador y la
  // torre de celosía encima.
  const gris = pinturaInd('#B9BDB8', 0.6);
  const sub: THREE.BufferGeometry[] = [];
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) sub.push(en(new THREE.BoxGeometry(2.2, 2.2, 8).translate(0, 0, 4), a * 8.5, 4 + b * 8.5, 0));
  for (const s of [-1, 1]) {
    sub.push(barra(v3(-8.5, 4 + s * 8.5, 0.5), v3(8.5, 4 + s * 8.5, 7.5), 0.6), barra(v3(8.5, 4 + s * 8.5, 0.5), v3(-8.5, 4 + s * 8.5, 7.5), 0.6));
    sub.push(barra(v3(s * 8.5, -4.5, 0.5), v3(s * 8.5, 12.5, 7.5), 0.6), barra(v3(s * 8.5, 12.5, 0.5), v3(s * 8.5, -4.5, 7.5), 0.6));
  }
  poner(g, memo('subestructura', () => conAO(fundir(sub), 8)), gris, 0, 0, zc + 9.4);
  caja(g, gris, 21, 21, 1.0, 0, 4, zc + 17.4);
  poner(g, gCajaRedonda(5, 4, 3.2, 0.3), pinturaInd('#E8E6DF'), -7, -5, zc + 18.4);
  caja(g, vidrio(), 5.1, 3.0, 1.1, -7, -5, zc + 20.0);
  const torre = memo('torre-perf', () => conAO(celosia(14, 4, 62, 8, 0.8), 20, 0.7));
  poner(g, torre, pinturaInd('#E2E0D8', 0.5), 0, 4, zc + 18.4);
  caja(g, pinturaInd(ROJO_AVISO, 0.5), 4.5, 4.5, 3, 0, 4, zc + 80.4);
  luzAviso(g, 0, 4, zc + 85.4, 0.7);
  // Parque de tubos: tubos de perforación apilados sobre durmientes (una geometría) y la pasarela de tubos.
  const tubos: THREE.BufferGeometry[] = [];
  for (let fila = 0; fila < 3; fila++) for (let i = 0; i < 9 - fila; i++) {
    tubos.push(new THREE.CylinderGeometry(0.28, 0.28, 22, 10).rotateZ(Math.PI / 2).translate(-24, -16 + i * 0.6 + fila * 0.3, zc + 10.3 + fila * 0.52));
  }
  poner(g, memo('parque-tubos', () => conAO(fundir(tubos), 2, 0.75)), mat('#6A5B4C', {rug: 0.6, metal: 0.4}));
  for (const dx of [-32, -24, -16]) caja(g, mat('#5A4A3C', {rug: 0.85}), 0.6, 7, 0.6, dx, -14, zc + 9.4);
  caja(g, pinturaInd(AMARILLO), 18, 1.6, 1.2, -8, -10, zc + 9.4); // rampa de tubos al piso de perforación
  // Módulo de lodos y bombas: nave de chapa con puertas, rejillas, tanques y venteos en el techo.
  poner(g, gCajaRedonda(16, 12, 6, 0.3), chapa('#E8E6DF'), 24, -10, zc + 9.4);
  caja(g, mat('#FFFFFF', {rug: 0.6, metal: 0.3, mapa: texRejilla()}), 0.3, 5, 2.2, 32.1, -10, zc + 11.4);
  caja(g, pinturaInd('#7E858A', 0.6), 3, 0.3, 3.4, 20, -16.1, zc + 9.4);
  for (const [dx, dy] of [[-4, -2], [0, -2], [4, -2]]) cil(g, pinturaInd('#9AA3A8'), 1.6, 1.6, 2.8, 24 + dx, -10 + dy, zc + 15.4, 14);
  for (const dx of [-5, 5]) cil(g, acero(), 0.3, 0.3, 3.2, 24 + dx, -6, zc + 15.4, 8);
  // Habilitación de cuatro cubiertas (ventanas, aleros por cubierta) con escaleras exteriores en los testeros, botes
  // salvavidas cerrados en sus pescantes y el helipuerto volado encima.
  const hab = mat('#FFFFFF', {rug: 0.5, mapa: texVentanasHab()});
  const blanco = pinturaInd('#F0EFE8', 0.55);
  poner(g, gCajaRedonda(58, 15, 12, 0.6), hab, 0, 29, zc + 9.4);
  for (let p = 1; p <= 4; p++) caja(g, blanco, 59, 16, 0.3, 0, 29, zc + 9.4 + p * 3 - 0.3);
  poner(g, gCajaRedonda(30, 10, 3, 0.5), hab, 8, 30, zc + 21.4);
  caja(g, blanco, 31, 11, 0.3, 8, 30, zc + 24.4);
  for (const s of [-1, 1]) {
    const esc: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 4; k++) {
      const z0 = k * 3;
      esc.push(barra(v3(s * 30, 22 + (k % 2) * 4, z0), v3(s * 30, 26 - (k % 2) * 4, z0 + 3), 0.3), en(new THREE.BoxGeometry(1.2, 1.2, 0.15), s * 30,
        k % 2 ? 21.5 : 26.5, z0 + 3));
    }
    poner(g, memo(`escalera-hab${s}`, () => conAO(fundir(esc), 3)), baranda, 0, 0, zc + 9.4);
    for (const y of [24, 33]) {
      poner(g, gBoteSalvavidas(8.5, 3), pinturaInd(NARANJA, 0.45), s * 33.5, y, zc + 10.6);
      for (const dy of [-3, 3]) poner(g, barra(v3(s * 31.5, y + dy, zc + 9.4), v3(s * 33.8, y + dy, zc + 15.2), 0.35), blanco);
    }
  }
  const hel = new THREE.Group();
  hel.position.set(-18, 36, zc + 26);
  const oct = memo('octogono', () => {
    const s = new THREE.Shape();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const v = new THREE.Vector2(Math.cos(a) * 13, Math.sin(a) * 13);
      if (i) s.lineTo(v.x, v.y); else s.moveTo(v.x, v.y);
    }
    const geo = new THREE.ExtrudeGeometry(s, {depth: 0.8, bevelEnabled: false});
    // uv del plano: de las coordenadas (−13…13) a 0…1.
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + 13.5) / 27, (uv.getY(i) + 13.5) / 27);
    geo.userData.uvPropio = true;
    return geo;
  });
  poner(hel, oct, mat('#FFFFFF', {mapa: texHelipuerto(), rug: 0.8}));
  const pat: THREE.BufferGeometry[] = [];
  for (const [a, b] of [[-8, -8], [8, -8], [-8, 6], [8, 6]]) pat.push(barra(v3(a, b, -2), v3(a * 0.4, b - 4, -9), 0.6));
  poner(hel, memo('patas-hel', () => conAO(fundir(pat), 3)), acero());
  g.add(hel);
  // Grúas de pedestal (caseta con ventanas, castillete en A, pluma de celosía amarilla y gancho).
  gruaPedestal(g, 34, -30, zc + 9.4, 2.2);
  gruaPedestal(g, -34, -30, zc + 9.4, 0.9, 1.0);
  // Pluma de quemado (pruebas de pozo) con llama.
  const pq = memo('pluma-quemado', () => conAO(celosia(2.2, 1.4, 30, 5, 0.35), 3));
  const dir = v3(0.78, -0.12, 0.6).normalize();
  const b = poner(g, pq, pinturaInd('#D9DAD5'), 38, -20, zc + 8);
  b.quaternion.setFromUnitVectors(v3(0, 0, 1), dir);
  llama(g, 38 + dir.x * 31, -20 + dir.y * 31, zc + 8 + dir.z * 31, 7);
  return normalizar(g, 92);
};

// ── Terminal de GNL, metanero, esferas ───────────────────────────────────────────

/**
 * Metanero tipo Moss: el de src/modelos-civiles-transporte.ts (288 × 49 m, casco por secciones, cinco esferas con sus
 * domos, tuberías sobre caballetes y la habilitación a popa con puente, alerones, mástil y bote de caída libre), de
 * vuelta a metros y colocado en (x, y) con rumbo rz. Una sola pieza para los dos catálogos: la de aquí era una caja.
 */
const metaneroEn = (g: THREE.Object3D, x: number, y: number, rz: number) => {
  const b = new THREE.Group();
  b.position.set(x, y, 0);
  b.rotation.z = rz;
  const buque = CIVILES_TRANSPORTE['metanero-moss']();
  buque.scale.setScalar(buque.userData.largoReal as number);
  b.add(buque);
  g.add(b);
  return b;
};

const metanero = () => {
  const g = new THREE.Group();
  metaneroEn(g, 0, 0, 0);
  return normalizar(g, 288);
};

/**
 * Terminal de regasificación de GNL: tres tanques de contención total (Ø ~85 m, muro de hormigón de ~45 m y cúpula;
 * los de 160 000–180 000 m³ rondan esas medidas), vaporizadores, compresores, antorcha baja, pantalán y un metanero
 * Moss atracado.
 */
const terminalGnl = () => {
  const g = new THREE.Group();
  // Tierra (norte) y la línea de costa (escollera); el mar lo pone el mapa.
  parcela(g, 460, 230, '#C9C2B2', 0, 95);
  caja(g, mat('#8C857A', {rug: 1, plano: true}), 470, 8, 3, 0, -20, 0);
  for (const x of [-140, -40, 60]) {
    const y = 110;
    cil(g, hormigon('#DCD8CF'), 42.5, 42.5, 45, x, y, 0, 48);
    poner(g, gCupula(42.5, 9, 48), hormigon('#CFCAC0'), x, y, 45);
    caja(g, pinturaInd('#9EA3A6'), 10, 8, 4, x, y, 52.5);
    poner(g, memo('anillo-gnl', () => new THREE.TorusGeometry(42.7, 0.5, 4, 48)), hormigon(HORMIGON_OSCURO), x, y, 44.5);
  }
  // Vaporizadores de agua de mar (bancos bajos) y compresores de boil-off.
  for (let i = 0; i < 6; i++) caja(g, pinturaInd('#A3ABAE', 0.6), 8, 22, 9, 120 + (i % 3) * 14, 40 + Math.floor(i / 3) * 30, 0.6);
  nave(g, 30, 22, 14, 170, 140, '#9DA9A3');
  rack(g, 250, -20, 45);
  esferaGas(g, 7, 130, 160);
  // Antorcha baja (sin llama: solo piloto).
  cil(g, pinturaInd('#9A9E9F'), 1, 0.8, 55, 200, 70, 0.6, 10);
  halo(g, '#FF9A40', 6, 200, 70, 57, 0.7);
  // Pantalán: caballete hacia el mar, plataforma de atraque con brazos de carga, duques de alba.
  caja(g, hormigon(HORMIGON_VIEJO), 10, 130, 2, -20, -80, 10);
  const pil: THREE.BufferGeometry[] = [];
  for (let y = -140; y <= -20; y += 20) pil.push(barra(v3(-4, y, -2), v3(-4, y, 10), 1.2, 8), barra(v3(4, y, -2), v3(4, y, 10), 1.2, 8));
  poner(g, memo('pilotes-pantalan', () => conAO(fundir(pil), 4)), hormigon(HORMIGON_OSCURO), -20, 0, 0);
  caja(g, hormigon(HORMIGON_VIEJO), 50, 26, 3, -20, -155, 9);
  for (let i = 0; i < 4; i++) {
    const br = new THREE.Group();
    br.position.set(-35 + i * 10, -162, 12);
    cil(br, pinturaInd(AMARILLO), 0.8, 0.8, 14, 0, 0, 0, 8);
    const brazo = caja(br, pinturaInd(AMARILLO), 1, 1, 14, 0, 0, 14);
    brazo.rotation.x = 0.9;
    g.add(br);
  }
  for (const x of [-140, -90, 50, 100]) cil(g, hormigon(HORMIGON_VIEJO), 5, 5, 12, x, -168, -2, 16);
  metaneroEn(g, -20, -195, Math.PI / 2);
  trafico(g, -225, 10, 225, 10, 8);
  aparcamiento(g, 170, 185, 2, 12);
  vehiculos(g, [[150, 100, 0, 1], [158, 100, 0, 1], [166, 100, 0, 1]]);
  return normalizar(g, 470);
};

/** Parque de esferas de gas (GLP/etileno): seis esferas de Ø 18 m en su cubeto, con tuberías y pasarelas. */
const tanquesEsfericos = () => {
  const g = new THREE.Group();
  parcela(g, 140, 100, '#C8C1B1');
  for (let i = 0; i < 6; i++) esferaGas(g, 9, -42 + (i % 3) * 42, -18 + Math.floor(i / 3) * 40, i === 4 ? '#E9E3D2' : '#EDEDE6');
  for (const [w, l, dx, dy] of [[130, 1, 0, 45], [130, 1, 0, -45], [1, 90, 65, 0], [1, 90, -65, 0]]) caja(g, hormigon(HORMIGON_VIEJO), w, l, 1.6, dx, dy, 0.6);
  rack(g, 120, 0, 2);
  return normalizar(g, 145);
};

// ── Oleoducto y gasoducto ────────────────────────────────────────────────────────

/**
 * Tramo de oleoducto elevado tipo Trans-Alaska: tubo de 1,22 m (48") sobre soportes verticales (VSM) cada ~18 m con
 * los disipadores térmicos de aletas, trazado en zigzag para absorber la dilatación. El tubo se dibuja a escala; en
 * el mapa conviene trazar el recorrido como línea y usar esta pieza de símbolo.
 */
const oleoducto = () => {
  const g = new THREE.Group();
  const n = 8;
  const paso = 18;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) pts.push(v3((i % 2 ? 1 : -1) * 3.5 * (i % 4 === 0 || i % 4 === 2 ? 0.3 : 1), -((n * paso) / 2) + i * paso, 3.2));
  const curva = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.2);
  const tubo = memo('tubo-oleo', () => new THREE.TubeGeometry(curva, 64, 0.61, 14, false));
  poner(g, tubo, mat('#B9BCBA', {rug: 0.35, metal: 0.6}));
  const sop: THREE.BufferGeometry[] = [];
  for (const p of pts) {
    sop.push(barra(v3(p.x - 2.2, p.y, 0), v3(p.x - 2.2, p.y, 3.4), 0.45, 8), barra(v3(p.x + 2.2, p.y, 0), v3(p.x + 2.2, p.y, 3.4), 0.45, 8),
      barra(v3(p.x - 2.6, p.y, 2.55), v3(p.x + 2.6, p.y, 2.55), 0.5));
    // Disipadores (heat pipes) con aletas en la cabeza de cada pata.
    for (const s of [-1, 1]) sop.push(barra(v3(p.x + s * 2.2, p.y, 3.4), v3(p.x + s * 2.2, p.y, 5.6), 0.65));
  }
  poner(g, memo('soportes-oleo', () => conAO(fundir(sop), 2)), mat('#6E7175', {rug: 0.55, metal: 0.5}));
  poner(g, memo('pista-oleo', () => new THREE.BoxGeometry(14, n * paso + 16, 0.3).translate(0, 0, 0.15)), mat(GRAVA, {rug: 1}), 0, 0, 0);
  // Válvula de bloqueo (amarilla) a mitad del tramo.
  poner(g, gCajaRedonda(2.4, 3, 2.4, 0.4), pinturaInd(AMARILLO), pts[4].x, pts[4].y + 5, 2);
  return normalizar(g, n * paso + 16);
};

/**
 * Estación de compresión de gasoducto: el tubo enterrado (Ø 1,42 m, 56") aflora en un colector con válvulas
 * amarillas, nave de turbocompresores, aerorrefrigerantes de gas y la chimenea de venteo.
 */
const gasoducto = () => {
  const g = new THREE.Group();
  parcela(g, 150, 110, '#C6C0B0');
  const verde = '#6F8E78'; // pintura de tubería de gas habitual en Europa del Este; varía por operador
  // Llegada y salida enterradas: el tubo emerge con una curva y entra en el colector.
  const linea = (y0: number, y1: number, x: number) => {
    const c = new THREE.CatmullRomCurve3([v3(x, y0, -2), v3(x, y0 + Math.sign(y1 - y0) * 12, -0.5), v3(x, y0 + Math.sign(y1 - y0) * 20, 1.6),
      v3(x, y1, 1.6)]);
    return poner(g, memo(`linea${y0}|${y1}|${x}`, () => new THREE.TubeGeometry(c, 24, 0.71, 14, false)), pinturaInd(verde, 0.45));
  };
  linea(-80, -30, -20);
  linea(80, 30, -20);
  linea(-80, -30, -10);
  linea(80, 30, -10);
  // Colector paralelo y válvulas.
  for (const y of [-30, 30]) {
    poner(g, memo('colector', () => new THREE.CylinderGeometry(0.71, 0.71, 50, 14).rotateZ(Math.PI / 2).translate(0, 0, 1.6)),
      pinturaInd(verde, 0.45), 5, y, 0);
    for (const x of [-20, -10, 10, 25]) {
      poner(g, gCajaRedonda(2.6, 2.2, 2.6, 0.4), pinturaInd(AMARILLO, 0.5), x, y, 0.4);
      cil(g, pinturaInd(AMARILLO, 0.5), 0.3, 0.3, 2, x, y, 3, 8);
      poner(g, memo('volante', () => new THREE.TorusGeometry(0.9, 0.12, 4, 14)), pinturaInd(ROJO_AVISO), x, y, 5);
    }
  }
  // Nave de compresores y aerorrefrigerantes.
  nave(g, 50, 24, 14, 20, 0, '#C9CDCB', '#A9AFB2');
  for (let i = 0; i < 4; i++) {
    caja(g, pinturaInd('#9AA0A3', 0.6), 9, 9, 7, 55, -27 + i * 11, 0.6);
    poner(g, memo('ventilador-g', () => new THREE.CircleGeometry(3.6, 16)), mat('#2E3236', {rug: 0.6}), 55, -27 + i * 11, 7.65);
  }
  for (const x of [5, 15, 25, 35]) cil(g, pinturaInd('#A9AEB0'), 1.1, 1.1, 22, x, 12, 14.8, 10);
  cil(g, pinturaInd('#9A9E9F'), 0.6, 0.5, 30, -45, 35, 0.6, 8);
  caja(g, pinturaInd(BLANCO_FRIO), 16, 10, 5, -45, -38, 0.6);
  vehiculos(g, [[-30, -40, Math.PI / 2, 0], [-30, -44, Math.PI / 2, 0], [-25, -48, 0, 1]]);
  return normalizar(g, 150);
};

// ── Torre de alta tensión ────────────────────────────────────────────────────────

/**
 * Apoyo de 400 kV tipo "Donau" (dos crucetas, tres fases por circuito): ~52 m de alto, base de ~10 m, crucetas de
 * ~26 y ~20 m, cable de tierra en la punta. Celosía de angulares galvanizados fundida en una sola geometría.
 */
const geoTorreAT = () => memo('torre-at', () => {
  const p: THREE.BufferGeometry[] = [];
  const perfil: [number, number][] = [[0, 5], [8, 3.6], [16, 2.6], [24, 2], [31, 1.7], [37, 1.6], [43, 1.5], [49, 1.2], [53, 0.4]];
  const esq = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i < perfil.length - 1; i++) {
    const [z0, s0] = perfil[i];
    const [z1, s1] = perfil[i + 1];
    for (let k = 0; k < 4; k++) {
      const [a, b] = esq[k];
      const [c, d] = esq[(k + 1) % 4];
      p.push(barra(v3(a * s0, b * s0, z0), v3(a * s1, b * s1, z1), 0.42));
      p.push(barra(v3(a * s1, b * s1, z1), v3(c * s1, d * s1, z1), 0.22));
      if (i < perfil.length - 2) {
        p.push(barra(v3(a * s0, b * s0, z0), v3(c * s1, d * s1, z1), 0.18));
        p.push(barra(v3(c * s0, d * s0, z0), v3(a * s1, b * s1, z1), 0.18));
      }
    }
  }
  // Crucetas (vigas triangulares en celosía hacia ±x).
  const cruceta = (z: number, L: number, s: number) => {
    for (const lado of [-1, 1]) {
      const n = 4;
      for (let i = 0; i < n; i++) {
        const x0 = lado * (s + ((L - s) * i) / n);
        const x1 = lado * (s + ((L - s) * (i + 1)) / n);
        const w0 = s * (1 - (0.8 * i) / n);
        const w1 = s * (1 - (0.8 * (i + 1)) / n);
        const h0 = 3 * (1 - (0.85 * i) / n);
        const h1 = 3 * (1 - (0.85 * (i + 1)) / n);
        for (const b of [-1, 1]) {
          p.push(barra(v3(x0, b * w0, z), v3(x1, b * w1, z), 0.24));
          p.push(barra(v3(x0, b * w0, z), v3(x1, -b * w1, z), 0.12));
          p.push(barra(v3(x0, b * w0 * 0.3, z + h0), v3(x1, b * w1 * 0.3, z + h1), 0.2));
          p.push(barra(v3(x1, b * w1, z), v3(x1, b * w1 * 0.3, z + h1), 0.14));
        }
      }
    }
  };
  cruceta(31, 13, 1.7);
  cruceta(43, 10, 1.5);
  return conAO(fundir(p), 10, 0.6);
});

/** Puntos de amarre de los conductores (x, z) en la torre: punta de las cadenas de aisladores. */
const FASES: [number, number][] = [[-11.5, 26.5], [11.5, 26.5], [-6, 26.5], [6, 26.5], [-8.5, 38.5], [8.5, 38.5]];

const torreAT = (g: THREE.Object3D, y: number) => {
  poner(g, geoTorreAT(), mat(GALVANIZADO, {rug: 0.5, metal: 0.55, plano: true}), 0, y, 0);
  for (const s of [-1, 1]) for (const [x] of [[5, 5], [-5, -5]]) caja(g, hormigon(HORMIGON_VIEJO), 2, 2, 0.8, x, y + s * 5, 0);
  // Cadenas de aisladores de vidrio (verdosas) colgando de las crucetas.
  const ais = memo('aislador', () => {
    const p: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 9; k++) p.push(new THREE.CylinderGeometry(0.45, 0.45, 0.14, 10).rotateX(Math.PI / 2).translate(0, 0, -k * 0.5));
    p.push(new THREE.CylinderGeometry(0.06, 0.06, 4.5, 4).rotateX(Math.PI / 2).translate(0, 0, -2.2));
    return conAO(fundir(p), 1, 0.8);
  });
  for (const [x, z] of FASES) poner(g, ais, mat('#7FA39A', {rug: 0.15, metal: 0.1, barniz: 1, opacidad: 0.9}), x, y, z + 4.5);
};

/**
 * Línea de 400 kV: dos apoyos y los vanos con su catenaria (flecha de ~6 m). Vano comprimido a 150 m (en la
 * realidad 300–450 m). Los conductores (haz de 2–4 cables, ~0,5 m) se engordan a 0,35 m de radio para que se lean.
 */
const torreAltaTension = () => {
  const g = new THREE.Group();
  const vano = 150;
  torreAT(g, -vano / 2);
  torreAT(g, vano / 2);
  const cable = mat('#3C3F42', {rug: 0.4, metal: 0.7});
  const tramos: THREE.BufferGeometry[] = [];
  const catenaria = (x: number, z: number, y0: number, y1: number, flecha: number) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) {
      const u = i / 20;
      pts.push(v3(x, y0 + (y1 - y0) * u, z - flecha * 4 * u * (1 - u)));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.35, 5, false);
  };
  const tramosT = [[-vano / 2 - 55, -vano / 2], [-vano / 2, vano / 2], [vano / 2, vano / 2 + 55]];
  for (const [y0, y1] of tramosT) {
    const f = Math.abs(y1 - y0) > 100 ? 7 : 2.4;
    for (const [x, z] of FASES) tramos.push(catenaria(x, z, y0, y1, f));
    tramos.push(catenaria(0, 53, y0, y1, f * 0.8)); // cable de tierra
  }
  poner(g, memo('cables-at', () => pintarVertices(fundir(tramos), () => [1, 1, 1])), cable);
  // Franja de servidumbre: hierba segada bajo la línea.
  poner(g, memo('servidumbre', () => new THREE.BoxGeometry(34, vano + 110, 0.2).translate(0, 0, 0.1)), mat('#BCB79A', {rug: 1}));
  return normalizar(g, vano + 110);
};

// ── Puente atirantado ────────────────────────────────────────────────────────────

/**
 * Puente atirantado de vano principal de 420 m (escala de Rion–Antirion / Normandía: 560 y 856 m; genérico):
 * pilonos en Y invertida de 190 m sobre el agua, tablero cajón de 30 m a 50 m de gálibo, dos planos de tirantes en
 * abanico (14 por semivano y plano), vanos de compensación de 180 m con pilas intermedias y estribos en tierra.
 */
const puenteAtirantado = () => {
  const g = new THREE.Group();
  const span = 420;
  const lateral = 180;
  const zt = 50;
  const H = 190;
  const ancho = 30;
  const total = span + 2 * lateral + 120;
  const hg = hormigon('#D4D0C6');
  // Tablero: cajón metálico gris claro, calzada de asfalto con marcas, barreras.
  caja(g, pinturaInd('#BFC4C6', 0.55), ancho, total, 3.5, 0, 0, zt - 3.5);
  caja(g, mat(ASFALTO, {rug: 0.85}), ancho - 6, total, 0.2, 0, 0, zt);
  for (const x of [-ancho / 2 + 1, ancho / 2 - 1, -0.4, 0.4]) caja(g, pinturaInd('#E6E6E0'), 0.6, total, 1.1, x, 0, zt);
  for (const x of [-7.5, 7.5]) {
    const marcas: THREE.BufferGeometry[] = [];
    for (let y = -total / 2 + 4; y < total / 2; y += 16) marcas.push(new THREE.BoxGeometry(0.3, 7, 0.05).translate(0, y, 0));
    poner(g, memo(`marcas${x}`, () => pintarVertices(fundir(marcas), () => [1, 1, 1])), mat('#F2F2EA', {rug: 0.7}), x, 0, zt + 0.22);
  }
  // Pilonos en Y invertida: dos patas que se juntan sobre el tablero y un fuste común hasta la cima.
  for (const s of [-1, 1]) {
    const y = (s * span) / 2;
    const p: THREE.BufferGeometry[] = [];
    const zj = zt + 70;
    p.push(barra(v3(-ancho / 2 - 6, 0, 0), v3(-2.5, 0, zj), 6.5), barra(v3(ancho / 2 + 6, 0, 0), v3(2.5, 0, zj), 6.5));
    p.push(barra(v3(0, 0, zj - 4), v3(0, 0, H), 7));
    p.push(barra(v3(-ancho / 2 - 3, 0, zt - 6), v3(ancho / 2 + 3, 0, zt - 6), 4.5));
    poner(g, memo('pilono', () => conAO(fundir(p), 20, 0.62)), hg, 0, y, 0);
    poner(g, gCajaRedonda(ancho + 26, 22, 8, 2), hormigon(HORMIGON_VIEJO), 0, y, -4); // encepado
    poner(g, memo('espuma-pila', () => new THREE.RingGeometry(14, 22, 28)), mat(ESPUMA, {opacidad: 0.45, rug: 1}), 0, y, 0.15)
      .scale.set(1.6, 0.9, 1);
    luzAviso(g, 0, y, H + 1.5, 1.4, s > 0 ? 0 : 0.5);
  }
  // Pilas intermedias de los vanos de compensación y estribos.
  for (const y of [-span / 2 - lateral / 2, span / 2 + lateral / 2, -span / 2 - lateral, span / 2 + lateral, -span / 2 - lateral - 30,
    span / 2 + lateral + 30]) {
    const pil = [barra(v3(-8, 0, 0), v3(-8, 0, zt - 3.5), 4.5), barra(v3(8, 0, 0), v3(8, 0, zt - 3.5), 4.5)];
    poner(g, memo('pila-int', () => conAO(fundir(pil), 10)), hg, 0, y, 0);
  }
  for (const s of [-1, 1]) {
    const geo = memo('rampa', () => {
      const sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(60, 0), new THREE.Vector2(60, zt * 0.3), new THREE.Vector2(0, zt - 3.5)]);
      return new THREE.ExtrudeGeometry(sh, {depth: ancho + 16, bevelEnabled: false}).rotateX(Math.PI / 2).rotateZ(Math.PI / 2)
        .translate(-(ancho + 16) / 2, 0, 0);
    });
    poner(g, geo, mat('#BDAE8E', {rug: 1, plano: true}), 0, s * (total / 2), 0, s > 0 ? 0 : Math.PI);
  }
  // Tirantes: 14 por semivano, dos planos, anclados en el fuste entre zt+80 y H−4.
  const t: THREE.BufferGeometry[] = [];
  const n = 14;
  for (const s of [-1, 1]) {
    const yp = (s * span) / 2;
    for (const lado of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const za = zt + 80 + ((H - 4 - zt - 80) * i) / (n - 1);
        const d = 18 + ((span / 2 - 14) * (i + 1)) / n;
        const dl = 18 + ((lateral - 20) * (i + 1)) / n;
        const xa = lado * 1.8;
        const xt = lado * (ancho / 2 - 0.5);
        t.push(barra(v3(xa, yp, za), v3(xt, yp - s * d, zt + 0.5), 0.55, 4));
        t.push(barra(v3(xa, yp, za), v3(xt, yp + s * dl, zt + 0.5), 0.55, 4));
      }
    }
  }
  poner(g, memo('tirantes-puente', () => pintarVertices(fundir(t), () => [1, 1, 1])), mat('#E8E9E4', {rug: 0.35, metal: 0.4}));
  return normalizar(g, total + 120);
};

// ── Presa ────────────────────────────────────────────────────────────────────────

/**
 * Presa bóveda-gravedad tipo Hoover: 221 m de altura, 379 m de coronación, 14 m de ancho en coronación y ~200 m en la
 * base (datos del Bureau of Reclamation). El radio de la bóveda (~200 m) y el trazado del cañón son aproximados.
 * Embalse a cota de explotación (~16 m bajo la coronación), cuatro torres de toma, central al pie (dos alas, como
 * Hoover), aliviadero central con lámina de agua blanca y el río aguas abajo. El terreno (meseta de 232 m) cae a
 * cero en el borde de la pieza para fundirse con el mapa.
 */
const H_PRESA = 221;
const R_PRESA = 200;
const P_MESETA = 232;
const LAGO = 205;
const X0 = -300;
const X1 = 300;
const Y0 = -340;
const Y1 = 460;
const ruido = (x: number, y: number) => Math.sin(x * 0.031 + y * 0.017) * 4 + Math.sin(x * 0.07 - y * 0.05) * 2.5 + Math.cos(y * 0.043 + x * 0.011) * 3;
const ejeRio = (y: number) => (y < 0 ? 22 * Math.sin(y / 70) : 0);
const terreno = (x: number, y: number) => {
  const dx = Math.abs(x - ejeRio(y));
  let h = P_MESETA * Math.pow(paso(24, 175, dx), 0.75);
  if (y > -40) {
    const e = Math.sqrt((x / 185) ** 2 + ((y - 215) / 140) ** 2) - 1;
    const hl = 120 + (P_MESETA - 120) * paso(-0.25, 0.1, e);
    h = Math.min(h, hl);
  }
  h += ruido(x, y) * paso(0, 40, h);
  const borde = Math.min(x - X0, X1 - x, y - Y0, Y1 - y);
  return h * paso(0, 70, borde) - 2;
};

/** Cuerpo de la presa por secciones: cara de aguas arriba casi vertical, paramento de aguas abajo que ensancha. */
const geoPresa = () => memo('presa', () => {
  const N = 40;
  const M = 14;
  const tMax = 62 * Math.PI / 180;
  const yc = -R_PRESA;
  const grosor = (d: number) => (d < 15 ? 14 : 14 + 186 * Math.pow((d - 15) / (H_PRESA - 15), 1.6));
  const pos: number[] = [];
  const col: number[] = [];
  const tri = (a: number[], b: number[], c: number[], ca = 1, cb = 1, cc = 1) => {
    pos.push(...a, ...b, ...c);
    col.push(ca, ca, ca, cb, cb, cb, cc, cc, cc);
  };
  // Para cada ángulo, la cota del cimiento (algo bajo el terreno) y los puntos de las dos caras.
  const arriba: number[][][] = [];
  const abajo: number[][][] = [];
  for (let i = 0; i <= N; i++) {
    const th = -tMax + (2 * tMax * i) / N;
    const ux = Math.sin(th);
    const uy = Math.cos(th);
    const px = R_PRESA * ux;
    const py = yc + R_PRESA * uy;
    const zf = Math.min(H_PRESA - 2, terreno(px, py - 30)) - 8;
    // Dirección aguas abajo: mezcla del radio hacia dentro y −y (evita que las secciones se crucen en el fondo).
    let dx = -ux * 0.4;
    let dy = -uy * 0.4 - 0.6;
    const l = Math.hypot(dx, dy);
    dx /= l;
    dy /= l;
    const fa: number[][] = [];
    const fb: number[][] = [];
    for (let j = 0; j <= M; j++) {
      const z = H_PRESA - ((H_PRESA - zf) * j) / M;
      const t = grosor(H_PRESA - z);
      fa.push([px, py, z]);
      fb.push([px + dx * t, py + dy * t, z]);
    }
    arriba.push(fa);
    abajo.push(fb);
  }
  const ao = (z: number) => 0.62 + 0.38 * suave((z - 0) / 120);
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < M; j++) {
      // Paramento de aguas abajo (normal hacia −y).
      const a = abajo[i][j];
      const b = abajo[i + 1][j];
      const c = abajo[i + 1][j + 1];
      const d = abajo[i][j + 1];
      tri(a, c, b, ao(a[2]), ao(c[2]), ao(b[2]));
      tri(a, d, c, ao(a[2]), ao(d[2]), ao(c[2]));
      // Cara de aguas arriba (normal hacia +y).
      const e = arriba[i][j];
      const f = arriba[i + 1][j];
      const gg = arriba[i + 1][j + 1];
      const h = arriba[i][j + 1];
      tri(e, f, gg, 0.8, 0.8, 0.8);
      tri(e, gg, h, 0.8, 0.8, 0.8);
    }
    // Coronación.
    tri(arriba[i][0], abajo[i][0], abajo[i + 1][0], 0.95, 0.95, 0.95);
    tri(arriba[i][0], abajo[i + 1][0], arriba[i + 1][0], 0.95, 0.95, 0.95);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
});

/** Malla del terreno con estratos de roca en las paredes del cañón y meseta del color del atlas. */
const geoTerreno = () => memo('terreno-presa', () => {
  const nx = 72;
  const ny = 90;
  const geo = new THREE.PlaneGeometry(X1 - X0, Y1 - Y0, nx, ny).translate((X0 + X1) / 2, (Y0 + Y1) / 2, 0);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, terreno(p.getX(i), p.getY(i)));
  geo.computeVertexNormals();
  const n = geo.getAttribute('normal');
  const roca = new THREE.Color(ROCA);
  const meseta = new THREE.Color('#DCCFAE');
  const oscura = new THREE.Color('#7D6957');
  const c = new Float32Array(p.count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    const pend = 1 - n.getZ(i); // 0 = llano
    const estrato = 0.5 + 0.5 * Math.sin(z * 0.22 + Math.sin(p.getX(i) * 0.02) * 1.5);
    tmp.copy(roca).lerp(oscura, estrato * 0.45);
    tmp.lerp(meseta, suave((0.22 - pend) / 0.18) * suave((z - 20) / 40));
    // Al pie de las paredes, más oscuro (oclusión del cañón).
    const v = 0.72 + 0.28 * suave(z / 90);
    c.set([tmp.r * v, tmp.g * v, tmp.b * v], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
});

/** Lámina de agua del embalse: polígono del vaso, cerrado por la cara de aguas arriba de la presa. */
const geoEmbalse = () => memo('embalse', () => {
  const s = new THREE.Shape();
  const yc = -R_PRESA;
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 24; i++) {
    const th = (62 - (124 * i) / 24) * Math.PI / 180;
    pts.push(new THREE.Vector2(R_PRESA * Math.sin(th), yc + (R_PRESA - 1) * Math.cos(th)));
  }
  pts.reverse();
  for (let i = 0; i <= 28; i++) {
    const a = ((-40 + (260 * i) / 28) * Math.PI) / 180;
    pts.push(new THREE.Vector2(Math.cos(a) * 200, 215 + Math.sin(a) * 158));
  }
  // De derecha a izquierda por arriba y vuelta: se ordena para que el polígono no se cruce.
  s.setFromPoints(pts);
  return new THREE.ShapeGeometry(s, 1).translate(0, 0, LAGO);
});

const represa = () => {
  const g = new THREE.Group();
  poner(g, geoTerreno(), mat('#FFFFFF', {rug: 0.95}));
  poner(g, geoEmbalse(), agua());
  poner(g, geoPresa(), hormigon('#DAD4C8'));
  // Calzada sobre la coronación y pretiles.
  const yc = -R_PRESA;
  const arco = (r: number, z: number, w: number) => {
    const p: THREE.BufferGeometry[] = [];
    const n = 32;
    for (let i = 0; i < n; i++) {
      const a0 = (-56 + (112 * i) / n) * Math.PI / 180;
      const a1 = (-56 + (112 * (i + 1)) / n) * Math.PI / 180;
      p.push(barra(v3(r * Math.sin(a0), yc + r * Math.cos(a0), z), v3(r * Math.sin(a1), yc + r * Math.cos(a1), z), w));
    }
    return fundir(p);
  };
  poner(g, memo('calzada-presa', () => pintarVertices(arco(R_PRESA - 7, H_PRESA + 0.15, 9), () => [1, 1, 1])), mat(ASFALTO, {rug: 0.85}));
  poner(g, memo('pretil-a', () => conAO(arco(R_PRESA - 0.6, H_PRESA + 0.9, 1.2), 1, 0.85)), hormigon('#E2DDD2'));
  poner(g, memo('pretil-b', () => conAO(arco(R_PRESA - 13.4, H_PRESA + 0.9, 1.2), 1, 0.85)), hormigon('#E2DDD2'));
  // Coches por la coronación (es carretera, como la US-93 antigua sobre Hoover).
  const coches: [number, number, number, number][] = [];
  for (const [deg, lado] of [[-40, 1], [-22, -1], [-5, 1], [12, -1], [27, 1], [44, -1], [33, -1]] as const) {
    const a = (deg * Math.PI) / 180;
    const rr = R_PRESA - 7 + lado * 2;
    coches.push([rr * Math.sin(a), yc + rr * Math.cos(a), -a + Math.PI / 2 + (lado > 0 ? 0 : Math.PI), deg === 33 ? 1 : 0]);
  }
  vehiculos(g, coches, H_PRESA + 0.3);
  // Torres de toma en el embalse (Hoover: cuatro, ~120 m, dos por orilla).
  for (const th of [-44, -36, 36, 44]) {
    const a = (th * Math.PI) / 180;
    const x = (R_PRESA + 38) * Math.sin(a);
    const y = yc + (R_PRESA + 38) * Math.cos(a);
    cil(g, hormigon('#DCD6CA'), 9, 8, 132, x, y, 100, 20);
    poner(g, gCupula(8.5, 4, 20), hormigon('#BFB5A3'), x, y, 232);
    for (let k = 0; k < 4; k++) caja(g, hormigon('#E6E1D7'), 3, 3, 14, x + Math.cos(k * Math.PI / 2) * 8, y + Math.sin(k * Math.PI / 2) * 8, 218);
    poner(g, memo('espuma-toma', () => new THREE.RingGeometry(8.5, 11, 20)), mat(ESPUMA, {opacidad: 0.4, rug: 1}), x, y, LAGO + 0.1);
  }
  // Aliviadero central: pilas con compuertas en la coronación y lámina blanca por el paramento.
  for (let k = -3; k <= 3; k++) {
    const a = (k * 2.6 * Math.PI) / 180;
    caja(g, hormigon('#E3DED3'), 3, 16, 9, R_PRESA * Math.sin(a), yc + (R_PRESA - 7) * Math.cos(a), H_PRESA, -a);
  }
  const lamina = memo('lamina', () => {
    const pos = geoPresa().getAttribute('position');
    const nor = geoPresa().getAttribute('normal');
    // Se reconstruye la franja central del paramento de aguas abajo (|x| < 22 m, normal hacia −y) desplazada 1 m.
    const out: number[] = [];
    const col: number[] = [];
    for (let i = 0; i < pos.count; i += 3) {
      let dentro = true;
      for (let k = 0; k < 3; k++) if (Math.abs(pos.getX(i + k)) > 22 || nor.getY(i + k) > -0.2) dentro = false;
      if (!dentro) continue;
      for (let k = 0; k < 3; k++) {
        out.push(pos.getX(i + k), pos.getY(i + k) - 1.2, pos.getZ(i + k) + 0.3);
        const v = 0.8 + 0.2 * Math.sin(pos.getX(i + k) * 1.7 + pos.getZ(i + k) * 0.3);
        col.push(v, v, v);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
  });
  poner(g, lamina, mat(ESPUMA, {rug: 0.55, emisivo: '#B7CBD3', intensidad: 0.25}));
  // Río aguas abajo (cinta que sigue el eje del cañón) y espuma al pie del aliviadero.
  const rio = memo('rio', () => {
    const pts: THREE.Vector2[] = [];
    const izq: THREE.Vector2[] = [];
    for (let y = Y0; y <= -150; y += 10) {
      pts.push(new THREE.Vector2(ejeRio(y) + 34, y));
      izq.push(new THREE.Vector2(ejeRio(y) - 34, y));
    }
    return new THREE.ShapeGeometry(new THREE.Shape([...pts, ...izq.reverse()]), 1).translate(0, 0, 2.5);
  });
  poner(g, rio, agua());
  penacho(g, 0, -205, 0, 9, 4, 0.6, ESPUMA, 0.85);
  // Central al pie: dos alas a lo largo de las orillas (Hoover: 17 grupos) y la nave de transformadores.
  for (const s of [-1, 1]) {
    const x = s * 52 + ejeRio(-235);
    nave(g, 24, 150, 44, x, -238, '#D6CFC1', '#B9B2A4');
  }
  return normalizar(g, Y1 - Y0);
};

// ── Registro ─────────────────────────────────────────────────────────────────────

// Cada pieza estrena sus materiales (la capa del mapa funde cada pieza cambiando la opacidad de los suyos).
const nueva = (f: () => THREE.Group) => () => {
  cacheMat.clear();
  return f();
};

export const ENERGIA: Record<string, () => THREE.Group> = Object.fromEntries(Object.entries({
  represa, 'central-nuclear': centralNuclear, 'central-termica': centralTermica, aerogenerador,
  'aerogenerador-marino': aerogeneradorMarino, 'parque-eolico-marino': parqueEolico, 'planta-solar': plantaSolar,
  refineria, 'plataforma-petrolera': plataformaPetrolera, 'terminal-gnl': terminalGnl, metanero,
  'tanques-esfericos': tanquesEsfericos, oleoducto, gasoducto, 'torre-alta-tension': torreAltaTension,
  'puente-atirantado': puenteAtirantado,
}).map(([k, f]) => [k, nueva(f)]));

/** Nombre en español para el catálogo y el inspector. */
export const NOMBRES_ENERGIA: Record<string, string> = {
  represa: 'Presa hidroeléctrica', 'central-nuclear': 'Central nuclear', 'central-termica': 'Central térmica de carbón',
  aerogenerador: 'Aerogenerador', 'aerogenerador-marino': 'Aerogenerador marino', 'parque-eolico-marino': 'Parque eólico marino',
  'planta-solar': 'Planta solar fotovoltaica', refineria: 'Refinería', 'plataforma-petrolera': 'Plataforma petrolera',
  'terminal-gnl': 'Terminal de GNL', metanero: 'Metanero (GNL)', 'tanques-esfericos': 'Esferas de gas',
  oleoducto: 'Oleoducto', gasoducto: 'Gasoducto (compresión)', 'torre-alta-tension': 'Línea de alta tensión',
  'puente-atirantado': 'Puente atirantado',
};

/** Piezas que van en el mar (z = 0 es la flotación; el mapa pone el agua). */
export const MARINAS_ENERGIA = new Set(['aerogenerador-marino', 'parque-eolico-marino', 'plataforma-petrolera', 'metanero']);

/**
 * Tamaño relativo en el mapa (1 = unos 70 px de largo, como las unidades militares). Las instalaciones grandes, algo
 * mayores que un buque; las piezas finas (torre, oleoducto), menores.
 */
export const TAMANO_RELATIVO_ENERGIA: Record<string, number> = {
  represa: 1.7, 'central-nuclear': 1.6, 'central-termica': 1.55, aerogenerador: 0.75, 'aerogenerador-marino': 0.8,
  'parque-eolico-marino': 1.6, 'planta-solar': 1.5, refineria: 1.7, 'plataforma-petrolera': 0.9, 'terminal-gnl': 1.6,
  metanero: 1.3, 'tanques-esfericos': 0.9, oleoducto: 0.8, gasoducto: 0.9, 'torre-alta-tension': 0.9, 'puente-atirantado': 1.9,
};

/** Anima una pieza (o un grupo de piezas) en el instante t (s): rotores, llamas, balizas y vapor. */
export const animarEnergia = (raiz: THREE.Object3D, t: number) => {
  raiz.traverse((o) => {
    const u = o.userData;
    if (u.gira) o.rotation.y = u.gira.fase + t * u.gira.vel;
    if (u.llama !== undefined) {
      const f = 1 + 0.12 * Math.sin(t * 11 + u.llama) + 0.07 * Math.sin(t * 23.7 + u.llama * 2.1);
      o.scale.set(1 / Math.sqrt(f), 1 / Math.sqrt(f), f);
    }
    if (u.baliza !== undefined) o.visible = (t + u.baliza) % 1.5 < 0.6;
    if (u.vapor) {
      const s = 1 + 0.05 * Math.sin(t * 0.7 + u.vapor.f);
      o.scale.copy(u.vapor.s).multiplyScalar(s);
    }
  });
};
