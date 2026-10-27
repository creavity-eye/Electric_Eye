// Ferrocarriles históricos: locomotoras, coches, vía e infraestructura de su época, con medidas y referencia visual citadas.
//
// Reglas (docs/APRENDIZAJES.md, «Ferrocarriles de época»):
//  · Cada pieza lleva su PERIODO [desde, hasta] (años en que existió con ese aspecto). Un proyecto de un año fuera de ese
//    periodo no puede usarla: lo comprueba scripts/prueba-ferrocarriles.mjs sobre los escenarios y el chat lo respeta
//    (campo `periodo` del catálogo).
//  · Cada pieza lleva `fuente` (de qué salen las medidas) y `referencia` (foto o lámina de Wikimedia Commons con su
//    licencia, guardada en docs/img/ref-ferrocarriles/ y puesta al lado en la hoja docs/img/ferrocarriles-piezas.jpg).
//    Sin fuente no hay pieza: la prueba falla.
//  · Medidas: las de la fuente donde la fuente las da (diámetro de ruedas, caldera, vanos); el resto, proporción medida sobre
//    la referencia (lo dice `fuente`).
// Ejes como el resto del catálogo: x = derecha, y = adelante, z = arriba, z = 0 el carril / el suelo; se normaliza a largo 1.
// Rendimiento: toda la geometría de una pieza se funde por material (una malla por material, ~6–10 draw calls por pieza).
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

type V3 = [number, number, number];

export type Referencia = {archivo: string; commons: string; licencia: string; autor: string};
export type PiezaFerro = {
  nombre: string;
  nombre_en: string;
  /** Años en que la pieza existió con este aspecto (incluidos). 9999 = sigue en pie hoy. */
  periodo: [number, number];
  tipo: 'locomotora' | 'coche' | 'vagon' | 'via' | 'puente' | 'tunel' | 'trinchera' | 'estacion';
  pais: string;
  /** [largo, ancho, alto] reales (m) del modelo. */
  metros: [number, number, number];
  /** De dónde salen las medidas (y qué es proporción medida sobre la referencia). */
  fuente: string;
  url_fuente: string;
  referencia: Referencia;
  /** Se repite a lo largo de una línea (vía, terraplén): el escenario la coloca en serie (aLoLargo). */
  serie?: boolean;
  sinonimos?: string[];
  crear: () => THREE.Group;
};

// ── Texturas pintadas una vez ─────────────────────────────────────────────────────────────
const texturas = new Map<string, THREE.CanvasTexture>();
const azar = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const lienzo = (clave: string, w: number, h: number, rep: [number, number], pintar: (c: CanvasRenderingContext2D, w: number, h: number) => void) => {
  const k = `${clave}|${rep}`;
  let t = texturas.get(k);
  if (!t) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    pintar(cv.getContext('2d')!, w, h);
    t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep[0], rep[1]);
    t.anisotropy = 8;
    texturas.set(k, t);
  }
  return t;
};
const ruido = (c: CanvasRenderingContext2D, w: number, h: number, n: number, a: number, semilla: number) => {
  const r = azar(semilla);
  for (let i = 0; i < n; i++) {
    const v = r() < 0.5 ? 0 : 255;
    c.fillStyle = `rgba(${v},${v},${v},${r() * a})`;
    c.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 4);
  }
};
/** Hierro (fundición o forjado): gris negro con cascarilla y óxido leve. */
const texHierro = () => lienzo('hierro', 256, 256, [2, 2], (c, w, h) => {
  c.fillStyle = '#7E7E7E';
  c.fillRect(0, 0, w, h);
  ruido(c, w, h, 5000, 0.18, 3);
  const r = azar(9);
  for (let i = 0; i < 40; i++) {
    c.fillStyle = `rgba(120,60,30,${0.05 + r() * 0.08})`;
    c.beginPath();
    c.arc(r() * w, r() * h, 3 + r() * 12, 0, 7);
    c.fill();
  }
});
/** Duelas de madera de la caldera (forro de listones con barniz): vetas a lo largo. */
const texDuelas = () => lienzo('duelas', 256, 256, [1, 1], (c, w, h) => {
  const r = azar(5);
  const n = 16;
  for (let i = 0; i < n; i++) {
    const t = 150 + r() * 50;
    c.fillStyle = `rgb(${t},${t * 0.62},${t * 0.33})`;
    c.fillRect(0, (i * h) / n, w, h / n);
    c.strokeStyle = 'rgba(40,20,5,0.45)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(0, (i * h) / n);
    c.lineTo(w, (i * h) / n);
    c.stroke();
    for (let k = 0; k < 6; k++) {
      c.strokeStyle = `rgba(70,35,10,${0.12 + r() * 0.15})`;
      c.beginPath();
      const y = ((i + r()) * h) / n;
      c.moveTo(0, y);
      c.bezierCurveTo(w * 0.3, y + r() * 3, w * 0.6, y - r() * 3, w, y);
      c.stroke();
    }
  }
});
/** Tablas de madera (bastidores, ténder, coches): tablas a lo ancho con juntas. */
const texTablas = () => lienzo('tablas', 256, 256, [1, 1], (c, w, h) => {
  const r = azar(21);
  for (let i = 0; i < 8; i++) {
    const t = 200 + r() * 40;
    c.fillStyle = `rgb(${t},${t},${t})`;
    c.fillRect((i * w) / 8, 0, w / 8, h);
    c.fillStyle = 'rgba(0,0,0,0.4)';
    c.fillRect((i * w) / 8, 0, 2, h);
    for (let k = 0; k < 5; k++) {
      c.fillStyle = `rgba(60,40,20,${0.08 + r() * 0.1})`;
      c.fillRect((i * w) / 8 + r() * (w / 8), 0, 1, h);
    }
  }
});
/** Sillería (piedra labrada): hiladas regulares con juntas de mortero, sillares de tono variado. */
const texSilleria = (base: [number, number, number], semilla = 31) => lienzo(`silleria${base}${semilla}`, 512, 512, [1, 1], (c, w, h) => {
  const r = azar(semilla);
  c.fillStyle = '#B9B2A3';
  c.fillRect(0, 0, w, h);
  const filas = 8;
  for (let f = 0; f < filas; f++) {
    let x = f % 2 ? -w / 8 : 0;
    while (x < w) {
      const lw = w / 5 + r() * (w / 6);
      const k = 0.85 + r() * 0.25;
      c.fillStyle = `rgb(${base[0] * k},${base[1] * k},${base[2] * k})`;
      c.fillRect(x + 3, (f * h) / filas + 3, lw - 6, h / filas - 6);
      x += lw;
    }
  }
  ruido(c, w, h, 14000, 0.12, semilla + 1);
});
/** Ladrillo inglés (hiladas alternas de soga y tizón), rojo de la época. */
const texLadrillo = () => lienzo('ladrillo', 512, 512, [1, 1], (c, w, h) => {
  const r = azar(41);
  c.fillStyle = '#9C8F80';
  c.fillRect(0, 0, w, h);
  const filas = 24;
  for (let f = 0; f < filas; f++) {
    const lw = f % 2 ? w / 16 : w / 8;
    for (let x = f % 2 ? -lw / 2 : 0; x < w; x += lw) {
      const k = 0.8 + r() * 0.35;
      c.fillStyle = `rgb(${150 * k},${68 * k},${48 * k})`;
      c.fillRect(x + 1.5, (f * h) / filas + 1.5, lw - 3, h / filas - 3);
    }
  }
  ruido(c, w, h, 9000, 0.1, 43);
});
/** Roca arenisca roja tallada (Olive Mount, Liverpool): estratos horizontales y marcas de barreno. */
const texArenisca = () => lienzo('arenisca', 512, 512, [1, 1], (c, w, h) => {
  const r = azar(51);
  // Estratos de grosor irregular, manchas de musgo y hollín (la trinchera de la foto es arenisca oscurecida).
  for (let y = 0; y < h; ) {
    const e = 6 + r() * 26;
    const k = 0.7 + r() * 0.35;
    c.fillStyle = `rgb(${140 * k},${92 * k},${70 * k})`;
    c.fillRect(0, y, w, e);
    y += e;
  }
  for (let i = 0; i < 90; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(70,80,40,${0.1 + r() * 0.2})` : `rgba(30,25,20,${0.1 + r() * 0.2})`;
    c.beginPath();
    c.ellipse(r() * w, r() * h, 10 + r() * 50, 4 + r() * 18, 0, 0, 7);
    c.fill();
  }
  for (let i = 0; i < 60; i++) {
    c.strokeStyle = 'rgba(60,25,15,0.35)';
    c.lineWidth = 2;
    const x = r() * w;
    c.beginPath();
    c.moveTo(x, r() * h);
    c.lineTo(x + (r() - 0.5) * 6, r() * h);
    c.stroke();
  }
  ruido(c, w, h, 12000, 0.12, 53);
});
/** Balasto de piedra machacada / tierra apisonada. */
const texBalasto = () => lienzo('balasto', 256, 256, [4, 4], (c, w, h) => {
  c.fillStyle = '#8A8274';
  c.fillRect(0, 0, w, h);
  const r = azar(61);
  for (let i = 0; i < 2600; i++) {
    const k = 0.6 + r() * 0.6;
    c.fillStyle = `rgb(${130 * k},${124 * k},${112 * k})`;
    c.beginPath();
    c.arc(r() * w, r() * h, 1 + r() * 2.6, 0, 7);
    c.fill();
  }
});
const texHierba = () => lienzo('hierba', 256, 256, [6, 6], (c, w, h) => {
  c.fillStyle = '#6F7D4A';
  c.fillRect(0, 0, w, h);
  ruido(c, w, h, 9000, 0.2, 71);
});

// ── Materiales (PBR) ──────────────────────────────────────────────────────────────────────
const mats = new Map<string, THREE.Material>();
const mat = (k: string, f: () => THREE.Material) => {
  let m = mats.get(k);
  if (!m) mats.set(k, (m = f()));
  return m;
};
const M = {
  hierro: () => mat('hierro', () => new THREE.MeshStandardMaterial({color: '#2B2B2C', map: texHierro(), bumpMap: texHierro(), bumpScale: 0.6, roughness: 0.62, metalness: 0.7})),
  hierroClaro: () => mat('hierroClaro', () => new THREE.MeshStandardMaterial({color: '#4A4A4C', map: texHierro(), roughness: 0.5, metalness: 0.55})),
  laton: () => mat('laton', () => new THREE.MeshStandardMaterial({color: '#C9A247', roughness: 0.28, metalness: 1})),
  cobre: () => mat('cobre', () => new THREE.MeshStandardMaterial({color: '#B8653A', roughness: 0.32, metalness: 1})),
  duelas: () => mat('duelas', () => new THREE.MeshPhysicalMaterial({map: texDuelas(), roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.2})),
  pintura: (color: string, rug = 0.42) => mat(`p${color}${rug}`, () => new THREE.MeshPhysicalMaterial({color, roughness: rug, metalness: 0.1,
    clearcoat: 0.5, clearcoatRoughness: 0.25})),
  madera: (color: string) => mat(`m${color}`, () => new THREE.MeshStandardMaterial({color, map: texTablas(), bumpMap: texTablas(), bumpScale: 1, roughness: 0.78})),
  silleria: (base: [number, number, number], semilla = 31) => mat(`s${base}${semilla}`, () => new THREE.MeshStandardMaterial({map: texSilleria(base, semilla),
    bumpMap: texSilleria(base, semilla), bumpScale: 2.5, roughness: 0.92})),
  ladrillo: () => mat('ladrillo', () => new THREE.MeshStandardMaterial({map: texLadrillo(), bumpMap: texLadrillo(), bumpScale: 2.5, roughness: 0.9})),
  arenisca: () => mat('arenisca', () => new THREE.MeshStandardMaterial({map: texArenisca(), bumpMap: texArenisca(), bumpScale: 4, roughness: 0.95})),
  balasto: () => mat('balasto', () => new THREE.MeshStandardMaterial({map: texBalasto(), roughness: 1})),
  hierba: () => mat('hierba', () => new THREE.MeshStandardMaterial({map: texHierba(), roughness: 1})),
  carbon: () => mat('carbon', () => new THREE.MeshStandardMaterial({color: '#141414', roughness: 0.55, metalness: 0.2})),
  cristal: () => mat('cristal', () => new THREE.MeshPhysicalMaterial({color: '#25323A', roughness: 0.05, metalness: 0.2, clearcoat: 1})),
  tejado: () => mat('tejado', () => new THREE.MeshStandardMaterial({color: '#4D5359', roughness: 0.7, metalness: 0.1})),
};

// ── Constructor: geometrías acumuladas por material y fundidas al final ───────────────────
class Pieza {
  porMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(m: THREE.Material, g: THREE.BufferGeometry, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) {
    g = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'ZYX')),
      new THREE.Vector3(1, 1, 1)));
    const l = this.porMat.get(m) ?? [];
    l.push(g);
    this.porMat.set(m, l);
    return this;
  }
  /** Caja [ancho x, largo y, alto z] con su centro. Las UV escalan con el tamaño (textura a escala real, 1 rep ≈ `uvM` m). */
  caja(m: THREE.Material, w: number, l: number, h: number, c: V3, rot: V3 = [0, 0, 0], uvM = 0) {
    const g = new THREE.BoxGeometry(w, l, h);
    if (uvM) escalarUV(g, w, l, h, uvM);
    return this.add(m, g, c, rot);
  }
  /** Cilindro de eje y (caldera, ejes de rueda giran a x con rot). */
  cil(m: THREE.Material, r: number, largo: number, c: V3, eje: 'x' | 'y' | 'z' = 'y', seg = 28, r2 = r) {
    const g = new THREE.CylinderGeometry(r2, r, largo, seg, 1);
    const rot: V3 = eje === 'y' ? [0, 0, 0] : eje === 'x' ? [0, 0, -Math.PI / 2] : [Math.PI / 2, 0, 0];
    return this.add(m, g, c, rot);
  }
  /** Barra recta entre dos puntos (bielas, varillas, barandillas). */
  barra(m: THREE.Material, a: V3, b: V3, r: number, seg = 8) {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const d = vb.clone().sub(va);
    const g = new THREE.CylinderGeometry(r, r, d.length(), seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    return this.add(m, g, va.add(vb).multiplyScalar(0.5).toArray() as V3);
  }
  /** Torno: perfil [radio, altura] alrededor de z (chimeneas, cúpulas, campanas). */
  torno(m: THREE.Material, perfil: [number, number][], c: V3, seg = 28) {
    const g = new THREE.LatheGeometry(perfil.map(([r, h]) => new THREE.Vector2(r, h)), seg);
    g.rotateX(Math.PI / 2);
    return this.add(m, g, c);
  }
  /** Remaches en fila (semiesferas pequeñas): dan escala y textura de chapa remachada. */
  remaches(m: THREE.Material, a: V3, b: V3, n: number, r = 0.018) {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      this.add(m, new THREE.SphereGeometry(r, 6, 4), [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
    return this;
  }
  /** Rueda de radios con llanta, pestaña, cubo y contrapeso opcional; plano yz, en x = lado. */
  rueda(cuerpo: THREE.Material, llanta: THREE.Material, r: number, c: V3, radios = 12, ancho = 0.12, pestana = true) {
    const [x, y, z] = c;
    const s = Math.sign(x) || 1;
    // Llanta (aro de rodadura) y pestaña hacia dentro.
    this.add(llanta, anillo(r, r * 0.88, ancho), [x, y, z]);
    if (pestana) this.add(llanta, anillo(r * 1.07, r * 0.95, 0.025), [x - s * ancho * 0.45, y, z]);
    this.add(cuerpo, anillo(r * 0.88, r * 0.8, ancho * 0.7), [x, y, z]);
    this.cil(cuerpo, r * 0.16, ancho * 1.3, [x, y, z], 'x', 16);
    for (let i = 0; i < radios; i++) {
      const a = (i / radios) * Math.PI * 2;
      this.barra(cuerpo, [x, y + Math.cos(a) * r * 0.14, z + Math.sin(a) * r * 0.14], [x, y + Math.cos(a) * r * 0.82, z + Math.sin(a) * r * 0.82],
        Math.max(0.012, r * 0.032), 6);
    }
    return this;
  }
  /** `curva`: radio (m) de la planta curva; dobla la pieza a lo largo de y (viaducto Thomas). */
  grupo(largo: number, datos: Record<string, unknown> = {}, curva = 0) {
    const g = new THREE.Group();
    for (const [m, gs] of this.porMat) {
      const geo = mergeGeometries(gs)!;
      if (curva) {
        const pos = geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const y = pos.getY(i);
          const t = y / curva;
          pos.setXY(i, (curva + x) * Math.cos(t) - curva, (curva + x) * Math.sin(t));
        }
        geo.computeVertexNormals();
      }
      // Oclusión por vértice: la parte baja de la pieza y las caras que miran al suelo, más oscuras (recovecos, bajos).
      geo.computeBoundingBox();
      const bb = geo.boundingBox!;
      const pos = geo.attributes.position;
      const nor = geo.attributes.normal;
      const col = new Float32Array(pos.count * 3);
      const alto = Math.max(1e-6, bb.max.z - bb.min.z);
      for (let i = 0; i < pos.count; i++) {
        let f = 0.55 + 0.45 * Math.sqrt((pos.getZ(i) - bb.min.z) / alto);
        if (nor && nor.getZ(i) < -0.5) f *= 0.7;
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = f;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      (m as THREE.MeshStandardMaterial).vertexColors = true;
      const malla = new THREE.Mesh(geo, m);
      malla.castShadow = malla.receiveShadow = true;
      g.add(malla);
    }
    const n = new THREE.Group();
    g.scale.setScalar(1 / largo);
    n.add(g);
    Object.assign(n.userData, {civil: true, largoReal: largo}, datos);
    return n;
  }
}
const anillo = (rExt: number, rInt: number, ancho: number) => {
  const forma = new THREE.Shape();
  forma.absarc(0, 0, rExt, 0, Math.PI * 2, false);
  const hueco = new THREE.Path();
  hueco.absarc(0, 0, rInt, 0, Math.PI * 2, true);
  forma.holes.push(hueco);
  const g = new THREE.ExtrudeGeometry(forma, {depth: ancho, bevelEnabled: false, curveSegments: 32});
  g.translate(0, 0, -ancho / 2);
  g.rotateX(Math.PI / 2);
  g.rotateZ(Math.PI / 2);
  return g;
};
/** UV de una caja a escala real (1 repetición cada `m` metros) para que ladrillo y sillería tengan su tamaño. */
const escalarUV = (g: THREE.BoxGeometry, w: number, l: number, h: number, m: number) => {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const caras: [number, number][] = [[l, h], [l, h], [w, h], [w, h], [w, l], [w, l]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    uv.setXY(i, (uv.getX(i) * caras[f][0]) / m, (uv.getY(i) * caras[f][1]) / m);
  }
};
/** Arco de medio punto (o rebajado) extruido: intradós de un puente o viaducto, con su dovelaje. */
const bovedaAbierta = (luz: number, flecha: number, grosor: number, ancho: number) => {
  const forma = new THREE.Shape();
  const n = 24;
  forma.moveTo(-luz / 2 - grosor, 0);
  for (let i = 0; i <= n; i++) {
    const a = Math.PI - (i / n) * Math.PI;
    forma.lineTo(Math.cos(a) * (luz / 2 + grosor), Math.sin(a) * (flecha + grosor));
  }
  forma.lineTo(luz / 2, 0);
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI;
    forma.lineTo(Math.cos(a) * (luz / 2), Math.sin(a) * flecha);
  }
  forma.lineTo(-luz / 2 - grosor, 0);
  const g = new THREE.ExtrudeGeometry(forma, {depth: ancho, bevelEnabled: false, curveSegments: 4});
  g.translate(0, 0, -ancho / 2);
  // Forma en el plano (y, z): x de la forma → y, y de la forma → z, profundidad → x.
  g.rotateX(Math.PI / 2);
  g.rotateZ(Math.PI / 2);
  return g;
};
/** Tímpano (muro sobre un arco): rectángulo con el hueco del arco, plano (y, z). */
const timpano = (luz: number, flecha: number, alto: number, grosor: number, ancho = luz) => {
  // Muro de `ancho` (vano + pila) con el hueco del arco de `luz` centrado: llena las enjutas sobre las pilas.
  const forma = new THREE.Shape();
  forma.moveTo(-ancho / 2, 0);
  if (ancho > luz) forma.lineTo(-luz / 2, 0);
  for (let i = 1; i < 24; i++) {
    const a = Math.PI - (i / 24) * Math.PI;
    forma.lineTo(Math.cos(a) * (luz / 2), Math.sin(a) * flecha);
  }
  forma.lineTo(luz / 2, 0);
  if (ancho > luz) forma.lineTo(ancho / 2, 0);
  forma.lineTo(ancho / 2, alto);
  forma.lineTo(-ancho / 2, alto);
  const g = new THREE.ExtrudeGeometry(forma, {depth: grosor, bevelEnabled: false});
  g.translate(0, 0, -grosor / 2);
  g.rotateX(Math.PI / 2);
  g.rotateZ(Math.PI / 2);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 6, uv.getY(i) / 6);
  return g;
};

// ── Piezas comunes de locomotora ───────────────────────────────────────────────────────────
/** Chimenea de época: fuste con corona (torno). */
const chimenea = (p: Pieza, m: THREE.Material, c: V3, r: number, alto: number, corona: THREE.Material = m, campana = false) => {
  p.cil(m, r, alto, [c[0], c[1], c[2] + alto / 2], 'z', 24);
  p.torno(corona, campana ? [[r, 0], [r * 1.6, r * 1.6], [r * 1.7, r * 2.2], [r * 1.5, r * 2.3]] : [[r, 0], [r * 1.35, r * 0.4], [r * 1.35, r * 0.9], [r * 1.1, r * 1.0]],
    [c[0], c[1], c[2] + alto]);
};
/** Ténder de época de madera con depósito de agua (tonel o caja) y carbón. */
const tender = (p: Pieza, y0: number, largo: number, ancho: number, rueda: number, madera: THREE.Material, tonel: boolean, ruedaMat = M.hierro()) => {
  const zb = rueda + 0.05;
  p.caja(madera, ancho, largo, 0.18, [0, y0, zb + 0.09]);
  for (const s of [-1, 1]) {
    p.caja(madera, 0.06, largo, 0.5, [s * (ancho / 2 - 0.03), y0, zb + 0.43]);
    for (const e of [-1, 1]) p.rueda(ruedaMat, M.hierroClaro(), rueda, [s * 0.78, y0 + e * largo * 0.3, rueda], 10);
    p.caja(M.hierro(), 0.05, largo * 0.95, 0.12, [s * (ancho / 2 + 0.02), y0, rueda]);
  }
  for (const e of [-1, 1]) p.caja(madera, ancho, 0.06, 0.5, [0, y0 + e * (largo / 2 - 0.03), zb + 0.43]);
  p.caja(M.carbon(), ancho - 0.2, largo * 0.45, 0.3, [0, y0 + largo * 0.22, zb + 0.4]);
  if (tonel) {
    p.cil(M.madera('#8A6236'), 0.42, largo * 0.42, [0, y0 - largo * 0.22, zb + 0.62], 'y', 24, 0.42);
    for (const t of [-0.4, -0.13, 0.13, 0.4]) p.cil(M.hierro(), 0.435, 0.03, [0, y0 - largo * 0.22 + t * largo * 0.42, zb + 0.62], 'y', 24);
  } else p.caja(madera, ancho - 0.2, largo * 0.42, 0.55, [0, y0 - largo * 0.22, zb + 0.5]);
};
/** Placa/rótulo de latón en la caldera (solo forma: sin texto, el nombre va en la cartela). */
const placa = (p: Pieza, c: V3, l: number) => p.caja(M.laton(), 0.02, l, 0.1, c);

// ══ LOCOMOTORAS ═══════════════════════════════════════════════════════════════════════════

/**
 * Locomotora de Trevithick para Penydarren (1804). Una sola rueda motriz de engranajes, cilindro horizontal metido en la
 * caldera, gran volante a un lado y la biela larga por delante. Rodaba sobre placas de fundición en «L» (tranvía de
 * placas), sin pestaña. Proporciones medidas sobre la réplica del NRM (foto de referencia), ±10 %.
 */
const penydarren = () => {
  const p = new Pieza();
  const h = M.hierro();
  const rr = 0.53;
  // Bastidor y ruedas lisas (sin pestaña: la guía la da la placa).
  p.caja(h, 1.5, 3.2, 0.14, [0, 0, rr + 0.12]);
  for (const s of [-1, 1]) for (const e of [-1, 1]) p.rueda(h, M.hierroClaro(), rr, [s * 0.72, e * 0.85, rr], 8, 0.12, false);
  // Caldera de fundición con el retorno de humos (chimenea en el mismo extremo que la puerta del hogar).
  p.cil(h, 0.68, 2.0, [0, 0, 1.38], 'y', 28);
  p.cil(h, 0.7, 0.06, [0, -1.0, 1.38], 'y', 28).cil(h, 0.7, 0.06, [0, 1.0, 1.38], 'y', 28);
  p.remaches(M.hierroClaro(), [-0.69, -0.95, 1.38], [-0.69, 0.95, 1.38], 14, 0.02);
  p.remaches(M.hierroClaro(), [0.69, -0.95, 1.38], [0.69, 0.95, 1.38], 14, 0.02);
  chimenea(p, h, [0.25, -1.05, 1.5], 0.15, 2.3);
  // Cilindro horizontal (sale por delante de la caldera) con cruceta y guías largas.
  p.cil(h, 0.16, 0.6, [-0.2, 1.15, 1.75], 'y');
  for (const s of [-1, 1]) p.barra(h, [-0.2 + s * 0.12, 1.4, 1.9], [-0.2 + s * 0.12, 3.0, 1.9], 0.025);
  p.caja(h, 0.34, 0.12, 0.12, [-0.2, 2.7, 1.9]);
  // Volante (gran rueda de radios) a la derecha y engranajes que llevan la fuerza a las ruedas.
  p.rueda(h, h, 1.15, [0.95, -0.15, 1.55], 8, 0.08, false);
  p.barra(h, [-0.2, 2.7, 1.9], [0.88, -0.15 + 0.6, 1.55 + 0.3], 0.04);
  for (const e of [-1, 1]) p.rueda(h, M.hierroClaro(), 0.55, [-0.85, e * 0.85, rr + 0.05], 6, 0.07, false);
  p.rueda(h, M.hierroClaro(), 0.42, [-0.85, 0, 1.0], 6, 0.07, false);
  // Puerta del hogar y plataforma del fogonero.
  p.caja(h, 0.32, 0.04, 0.32, [-0.2, -1.04, 1.25]);
  return p.grupo(4.8, {tipo: 'locomotora'});
};

/**
 * Puffing Billy (Wylam, William Hedley, 1813–14). Dos cilindros verticales a los lados de la caldera, balancines
 * («saltamontes») por encima y engranajes a las ruedas. Ruedas de 39 in (0,99 m) según el Science Museum; resto,
 * proporción sobre la fotografía de referencia (dominio público).
 */
const puffingBilly = () => {
  const p = new Pieza();
  const h = M.hierro();
  const rr = 0.495;
  p.caja(M.madera('#5B4632'), 1.7, 3.6, 0.25, [0, 0, rr + 0.25]);
  for (const s of [-1, 1]) for (const e of [-1, 1]) p.rueda(h, M.hierroClaro(), rr, [s * 0.74, e * 1.05, rr], 10);
  p.cil(h, 0.6, 2.9, [0, 0, 1.42], 'y', 28);
  for (const t of [-1.4, -0.7, 0, 0.7, 1.4]) p.cil(M.hierroClaro(), 0.615, 0.04, [0, t, 1.42], 'y', 28);
  p.cil(h, 0.62, 0.08, [0, 1.45, 1.42], 'y', 28);
  chimenea(p, h, [0, 1.3, 1.9], 0.17, 2.65);
  // Cilindros verticales y balancines con su pivote central sobre la caldera.
  for (const s of [-1, 1]) {
    p.cil(h, 0.17, 0.9, [s * 0.5, -0.7, 2.25], 'z');
    p.cil(M.laton(), 0.19, 0.05, [s * 0.5, -0.7, 2.72], 'z');
    p.barra(h, [s * 0.5, -0.7, 2.7], [s * 0.5, -0.7, 3.25], 0.03);
    p.caja(h, 0.08, 2.0, 0.1, [s * 0.5, 0.2, 3.3]);
    p.barra(h, [s * 0.5, 1.1, 3.3], [s * 0.62, 1.05, rr + 0.1], 0.035);
    p.barra(h, [s * 0.5, 0.2, 3.3], [s * 0.5, 0.2, 1.95], 0.05);
    p.rueda(h, M.hierroClaro(), 0.4, [s * 0.86, 0, rr + 0.05], 6, 0.06, false);
  }
  p.caja(h, 1.3, 0.12, 0.12, [0, 0.2, 3.3]);
  p.caja(h, 0.3, 0.05, 0.3, [0, -1.46, 1.3]);
  return p.grupo(4.9, {tipo: 'locomotora'});
};

/**
 * Locomotion No. 1 (Robert Stephenson & Co., 1825), Stockton–Darlington. 0-4-0 con ruedas de 4 ft (1,22 m), dos
 * cilindros verticales hundidos en la caldera (crucetas altas y bielas a las ruedas), caldera forrada de duelas de madera
 * con aros de latón. Proporciones sobre la foto de referencia (Head of Steam, Darlington).
 */
const locomotion = () => {
  const p = new Pieza();
  const h = M.hierro();
  const rr = 0.61;
  p.caja(h, 1.55, 3.4, 0.12, [0, 0, rr + 0.2]);
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) p.rueda(h, M.hierroClaro(), rr, [s * 0.74, e * 0.78, rr], 14, 0.13);
    p.barra(h, [s * 0.86, -0.78, rr - 0.3], [s * 0.86, 0.78, rr - 0.3], 0.03);
  }
  // Caldera de duelas y aros de latón; frontal de hierro remachado.
  p.cil(M.duelas(), 0.65, 3.0, [0, 0, 1.55], 'y', 32);
  for (const t of [-1.2, -0.6, 0, 0.6, 1.2]) p.cil(M.laton(), 0.665, 0.05, [0, t, 1.55], 'y', 32);
  p.cil(h, 0.67, 0.1, [0, 1.52, 1.55], 'y', 32).cil(h, 0.67, 0.1, [0, -1.52, 1.55], 'y', 32);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    p.add(M.hierroClaro(), new THREE.SphereGeometry(0.02, 6, 4), [Math.cos(a) * 0.62, 1.58, 1.55 + Math.sin(a) * 0.62]);
  }
  chimenea(p, h, [0, 1.25, 2.1], 0.2, 2.0);
  // Cilindros en la caldera, crucetas y bielas largas a las ruedas; barandilla.
  for (const e of [-1, 1]) {
    p.cil(h, 0.18, 0.55, [0, e * 0.62, 2.35], 'z');
    p.barra(h, [0, e * 0.62, 2.6], [0, e * 0.62, 3.2], 0.035);
    p.caja(h, 1.6, 0.1, 0.1, [0, e * 0.62, 3.2]);
    for (const s of [-1, 1]) p.barra(h, [s * 0.8, e * 0.62, 3.2], [s * 0.86, e * 0.78, rr + 0.15], 0.035);
  }
  for (const s of [-1, 1]) p.barra(M.hierroClaro(), [s * 0.55, -1.2, 2.7], [s * 0.55, 1.0, 2.7], 0.02);
  p.cil(M.laton(), 0.08, 0.35, [0.3, -0.3, 2.35], 'z');
  placa(p, [-0.66, 0, 1.55], 0.9);
  return p.grupo(4.0, {tipo: 'locomotora'});
};

/**
 * Rocket (Robert Stephenson & Co., 1829), ganadora de Rainhill. 0-2-2: motrices de 4 ft 8½ in (1,435 m), traseras de
 * 2 ft 6 in (0,76 m); caldera multitubular de 6 ft × 3 ft 4 in (1,83 × 1,02 m) y hogar de cobre aparte; cilindros a ~35°.
 * Colores de la réplica de 1931 del Museum of Science and Industry de Chicago (amarillo, chimenea amarilla, ténder con
 * tonel), que reproduce el aspecto de 1829.
 */
const rocket = () => {
  const p = new Pieza();
  const amarillo = M.pintura('#D9A821', 0.38);
  const h = M.hierro();
  const rM = 0.7175;
  const rT = 0.38;
  // Bastidor bajo; ruedas motrices delanteras de radios de madera (pintadas) y traseras pequeñas.
  for (const s of [-1, 1]) {
    p.caja(h, 0.08, 3.3, 0.16, [s * 0.62, 0.1, rM]);
    p.rueda(amarillo, M.hierroClaro(), rM, [s * 0.76, 1.0, rM], 12, 0.12);
    p.rueda(amarillo, M.hierroClaro(), rT, [s * 0.72, -1.25, rT], 10, 0.1);
  }
  // Caldera amarilla (1,83 × 1,02 m) con aros, hogar trasero de cobre y caja de humos al frente.
  p.cil(amarillo, 0.51, 1.83, [0, 0.35, 1.45], 'y', 32);
  for (const t of [-0.6, 0, 0.6]) p.cil(M.hierro(), 0.52, 0.04, [0, 0.35 + t, 1.45], 'y', 32);
  p.caja(M.cobre(), 0.95, 0.75, 1.0, [0, -0.95, 1.25]);
  p.torno(M.cobre(), [[0.48, 0], [0.48, 0.05], [0.3, 0.3], [0, 0.34]], [0, -0.95, 1.75]);
  p.caja(amarillo, 1.0, 0.25, 0.9, [0, 1.38, 1.5]);
  chimenea(p, amarillo, [0, 1.38, 1.9], 0.19, 2.65, amarillo);
  // Corona de pétalos en lo alto de la chimenea, como en la réplica de referencia.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    p.caja(amarillo, 0.06, 0.03, 0.28, [Math.cos(a) * 0.25, 1.38 + Math.sin(a) * 0.25, 1.9 + 2.65 + 0.32], [0, 0, a]);
  }
  // Cilindros inclinados a ambos lados detrás, con bielas a la muñequilla de la rueda motriz.
  for (const s of [-1, 1]) {
    const a: V3 = [s * 0.68, -0.6, 1.75];
    const b: V3 = [s * 0.68, 0.1, 1.2];
    p.barra(h, a, b, 0.11, 16);
    p.barra(M.hierroClaro(), b, [s * 0.86, 1.0 - 0.3, rM + 0.15], 0.035);
    p.barra(M.cobre(), [s * 0.3, -0.7, 1.9], [s * 0.3, 1.2, 1.95], 0.025);
  }
  p.cil(M.laton(), 0.07, 0.35, [0, -0.6, 2.0], 'z');
  tender(p, -2.7, 2.2, 1.6, 0.45, M.pintura('#D9A821', 0.55), true);
  return p.grupo(6.6, {tipo: 'locomotora'});
};

/**
 * Planet (Robert Stephenson & Co., 1830), Liverpool–Manchester: primera de cilindros interiores y caja de humos
 * delantera, 2-2-0 con motrices de 5 ft (1,52 m) traseras y portadoras de 3 ft (0,91 m) delanteras. Verde con bastidor
 * exterior de madera y placas de hierro. Caldera verde oscuro y caja de humos negra como la réplica (foto de 2012). Proporciones sobre la réplica del Science and Industry Museum (Mánchester).
 */
const planet = () => {
  const p = new Pieza();
  const verde = M.pintura('#24352A', 0.35);
  const h = M.hierro();
  const rM = 0.76;
  const rP = 0.457;
  for (const s of [-1, 1]) {
    p.caja(M.madera('#6B4A2C'), 0.1, 3.7, 0.3, [s * 0.78, 0.1, rM + 0.1]);
    p.rueda(h, M.hierroClaro(), rM, [s * 0.68, -0.6, rM], 14, 0.13);
    p.rueda(h, M.hierroClaro(), rP, [s * 0.68, 1.3, rP], 10, 0.11);
    p.barra(h, [s * 0.85, -1.3, rM + 0.3], [s * 0.85, 1.8, rM + 0.3], 0.025);
  }
  p.cil(verde, 0.5, 2.1, [0, 0.4, 1.55], 'y', 32);
  for (const t of [-0.8, -0.27, 0.27, 0.8]) p.cil(M.laton(), 0.515, 0.04, [0, 0.4 + t, 1.55], 'y', 32);
  p.caja(h, 1.15, 0.5, 1.15, [0, 1.65, 1.45]);
  chimenea(p, h, [0, 1.65, 2.0], 0.19, 1.7, M.cobre());
  p.caja(verde, 1.05, 0.9, 1.15, [0, -1.05, 1.35]);
  p.torno(M.laton(), [[0.33, 0], [0.33, 0.15], [0.18, 0.42], [0, 0.46]], [0, -1.05, 1.93]);
  p.cil(M.laton(), 0.06, 0.3, [0.25, 0.4, 2.15], 'z');
  // Cilindros interiores bajo la caja de humos: se ven las tapas por delante.
  for (const s of [-1, 1]) p.cil(h, 0.15, 0.6, [s * 0.28, 1.5, 0.75], 'y');
  p.caja(M.madera('#6B4A2C'), 1.7, 0.18, 0.3, [0, 1.95, 0.9]);
  p.caja(h, 1.6, 0.6, 0.05, [0, -1.55, 1.0]);
  return p.grupo(4.4, {tipo: 'locomotora'});
};

/**
 * John Bull (Robert Stephenson & Co., 1831; Camden & Amboy), en el Smithsonian (NMAH). Ruedas motrices de 4 ft 6 in
 * (1,37 m). Tal como se expone: con el avantrén y quitapiedras («pilot») de 1833, cabina de madera, faro, campana,
 * caldera forrada de madera, cúpula y silbato de latón. Proporciones sobre la foto del NMAH (enero de 2009).
 */
const johnBull = () => {
  const p = new Pieza();
  const h = M.hierro();
  const rM = 0.685;
  for (const s of [-1, 1]) {
    p.caja(h, 0.08, 4.4, 0.2, [s * 0.68, 0.3, rM + 0.15]);
    for (const e of [-0.9, 0.35]) p.rueda(h, M.hierroClaro(), rM, [s * 0.74, e, rM], 14, 0.13);
    p.barra(M.hierroClaro(), [s * 0.88, -0.9, rM - 0.2], [s * 0.88, 0.35, rM - 0.2], 0.03);
  }
  // Avantrén de dos ejes y quitapiedras de barras de madera.
  for (const s of [-1, 1]) for (const e of [1.6, 2.2]) p.rueda(h, M.hierroClaro(), 0.38, [s * 0.7, e, 0.38], 10, 0.1);
  for (let i = 0; i < 9; i++) {
    const x = -0.8 + (i / 8) * 1.6;
    p.barra(M.madera('#7B5A36'), [x, 2.9, 0.75], [x * 0.2, 3.7, 0.1], 0.025);
  }
  p.caja(h, 1.7, 0.12, 0.12, [0, 2.9, 0.78]);
  // Caldera forrada de madera, caja de humos negra, chimenea alta, cúpula y silbato.
  p.cil(M.duelas(), 0.52, 2.4, [0, 0.6, 1.6], 'y', 32);
  for (const t of [-0.9, -0.3, 0.3, 0.9]) p.cil(M.laton(), 0.535, 0.04, [0, 0.6 + t, 1.6], 'y', 32);
  p.cil(h, 0.56, 0.6, [0, 2.05, 1.6], 'y', 32);
  chimenea(p, h, [0, 2.05, 2.1], 0.2, 1.9, h, true);
  p.torno(M.cobre(), [[0.3, 0], [0.3, 0.25], [0.22, 0.48], [0, 0.55]], [0, 0.1, 2.08]);
  p.cil(M.laton(), 0.05, 0.3, [0, -0.3, 2.25], 'z');
  p.torno(M.laton(), [[0, 0], [0.16, 0.02], [0.13, 0.2], [0, 0.22]], [0, 1.3, 2.15]);
  p.caja(M.madera('#8A5A30'), 0.5, 0.45, 0.45, [0, 2.3, 2.45]);
  p.caja(M.laton(), 0.32, 0.04, 0.32, [0, 2.53, 2.45]);
  // Cabina de madera abierta con techo.
  p.caja(h, 1.6, 1.1, 1.0, [0, -0.95, 1.4]);
  for (const s of [-1, 1]) for (const e of [-1, 1]) p.barra(M.madera('#7B5A36'), [s * 0.75, -0.95 + e * 0.5, 1.9], [s * 0.75, -0.95 + e * 0.5, 3.05], 0.04);
  p.caja(M.madera('#3E3A35'), 1.8, 1.3, 0.06, [0, -0.95, 3.08]);
  for (const s of [-1, 1]) p.barra(h, [s * 0.75, 1.5, 0.8], [s * 0.75, 0.4, 1.35], 0.1, 14);
  return p.grupo(5.9, {tipo: 'locomotora'});
};

/**
 * DeWitt Clinton (West Point Foundry, 1831), Mohawk & Hudson. 0-4-0 de caldera horizontal y chimenea muy alta, sin
 * cabina. Ruedas de 4 ft 6 in (1,37 m). Proporciones y colores (hierro negro remachado, chimenea ancha, cúpula alta) sobre la
 * réplica del Henry Ford Museum (referencia citada).
 */
const dewittClinton = () => {
  const p = new Pieza();
  const h = M.hierro();
  const rr = 0.685;
  for (const s of [-1, 1]) {
    p.caja(M.madera('#6E4B2D'), 0.1, 3.3, 0.22, [s * 0.66, 0.05, rr + 0.12]);
    for (const e of [-0.75, 0.75]) p.rueda(h, M.hierroClaro(), rr, [s * 0.76, e, rr], 12, 0.12);
    p.barra(M.hierroClaro(), [s * 0.9, -0.75, rr + 0.2], [s * 0.9, 0.75, rr + 0.2], 0.03);
  }
  p.cil(h, 0.5, 2.3, [0, 0.25, 1.55], 'y', 32);
  for (const t of [-0.8, 0, 0.8]) p.cil(M.laton(), 0.51, 0.04, [0, 0.25 + t, 1.55], 'y', 32);
  p.caja(h, 1.05, 0.7, 1.15, [0, -1.15, 1.35]);
  chimenea(p, h, [0, 1.25, 1.85], 0.28, 2.4);
  // Cúpula alta de hierro remachado (como la réplica) y válvula de latón encima.
  p.torno(h, [[0.3, 0], [0.3, 0.55], [0.22, 0.75], [0, 0.82]], [0, -0.1, 1.95]);
  for (const z of [2.15, 2.4]) p.cil(M.hierroClaro(), 0.305, 0.03, [0, -0.1, z], 'z', 24);
  p.cil(M.laton(), 0.05, 0.25, [0, -0.1, 2.85], 'z');
  for (const s of [-1, 1]) {
    p.barra(h, [s * 0.66, 1.3, 1.25], [s * 0.66, 0.45, 0.95], 0.11, 14);
    p.barra(M.hierroClaro(), [s * 0.66, 0.45, 0.95], [s * 0.9, 0.75 - 0.25, rr], 0.03);
  }
  p.caja(M.madera('#6E4B2D'), 1.4, 0.8, 0.06, [0, -1.25, 0.95]);
  return p.grupo(3.6, {tipo: 'locomotora'});
};

/**
 * Best Friend of Charleston (West Point Foundry, 1830), South Carolina Canal and Rail Road: caldera VERTICAL en forma de
 * botella detrás y cilindros inclinados delante, 0-4-0. Proporciones medidas sobre el alzado de A. Sinclair (1907, dominio
 * público). Color sin fuente fiable: hierro sin pintar.
 */
const bestFriend = () => {
  const p = new Pieza();
  const h = M.hierro();
  const rr = 0.685;
  p.caja(M.madera('#6E4B2D'), 1.5, 3.6, 0.2, [0, 0.1, rr + 0.35]);
  for (const s of [-1, 1]) for (const e of [-0.85, 0.85]) p.rueda(h, M.hierroClaro(), rr, [s * 0.76, e, rr], 12, 0.12);
  p.torno(h, [[0.55, 0], [0.55, 1.3], [0.42, 1.55], [0.25, 1.7], [0.25, 2.8], [0.3, 2.95], [0.27, 3.0]], [0, -1.1, rr + 0.45]);
  for (const t of [0.3, 0.7, 1.1]) p.cil(M.hierroClaro(), 0.565, 0.04, [0, -1.1, rr + 0.45 + t], 'z', 28);
  for (const s of [-1, 1]) {
    p.barra(h, [s * 0.45, 1.6, 1.25], [s * 0.45, 0.9, 1.0], 0.1, 14);
    p.barra(M.hierroClaro(), [s * 0.45, 0.9, 1.0], [s * 0.9, 0.85, rr + 0.25], 0.03);
    p.barra(M.hierroClaro(), [s * 0.9, -0.85, rr], [s * 0.9, 0.85, rr], 0.03);
  }
  p.caja(M.madera('#6E4B2D'), 1.2, 0.8, 0.45, [0, 0.3, 1.25]);
  return p.grupo(4.5, {tipo: 'locomotora'});
};

/**
 * Adler (Robert Stephenson & Co., 1835), Ludwigsbahn Núremberg–Fürth. 2-2-2: motrices de 1 371 mm y portadoras de
 * 914 mm (DB Museum). Colores de la réplica funcional del DB Museum (1935/2007): caja de humos negra, chimenea negra con
 * corona de latón, bastidor y ruedas rojos, costados verdes, cúpula de cobre. Con su ténder de madera.
 */
const adler = () => {
  const p = new Pieza();
  const h = M.hierro();
  const rojo = M.pintura('#B4271E', 0.45);
  const verde = M.pintura('#2E6B3A', 0.4);
  const rM = 0.6855;
  const rP = 0.457;
  for (const s of [-1, 1]) {
    p.caja(rojo, 0.1, 4.0, 0.32, [s * 0.75, 0.6, rM + 0.05]);
    p.rueda(rojo, M.hierroClaro(), rM, [s * 0.66, 0.55, rM], 16, 0.13);
    for (const e of [-0.75, 1.9]) p.rueda(rojo, M.hierroClaro(), rP, [s * 0.66, e, rP], 10, 0.11);
    p.caja(M.laton(), 0.02, 3.6, 0.03, [s * 0.81, 0.6, rM + 0.2]);
  }
  p.cil(verde, 0.52, 2.0, [0, 0.75, 1.5], 'y', 32);
  for (const t of [-0.8, 0, 0.8]) p.cil(M.laton(), 0.535, 0.04, [0, 0.75 + t, 1.5], 'y', 32);
  p.caja(h, 1.2, 0.55, 1.2, [0, 2.0, 1.45]);
  p.cil(h, 0.45, 0.06, [0, 2.29, 1.5], 'y', 32);
  chimenea(p, h, [0, 2.0, 2.05], 0.18, 1.85, M.laton(), true);
  p.caja(verde, 1.1, 0.8, 1.2, [0, -0.6, 1.4]);
  p.torno(M.cobre(), [[0.33, 0], [0.33, 0.25], [0.2, 0.5], [0, 0.55]], [0, -0.6, 2.0]);
  p.torno(M.laton(), [[0.2, 0], [0.2, 0.25], [0.1, 0.4], [0, 0.42]], [0, 1.2, 2.02]);
  p.caja(rojo, 1.8, 0.2, 0.25, [0, 2.62, 0.75]);
  for (const s of [-1, 1]) p.cil(M.laton(), 0.13, 0.12, [s * 0.6, 2.78, 0.75], 'y', 16);
  p.caja(h, 1.6, 0.6, 0.05, [0, -1.25, 1.0]);
  tender(p, -2.65, 2.2, 1.6, 0.457, M.madera('#7B5A36'), false, rojo);
  return p.grupo(7.62, {tipo: 'locomotora'});
};

// ══ COCHES Y VAGONES ═════════════════════════════════════════════════════════════════════

/**
 * Vagón de carbón («chaldron») del Stockton–Darlington: caja de madera troncopiramidal, 4 ruedas, unos 2,7 m de largo.
 * Medidas sobre el chaldron conservado en Beamish (foto de referencia citada).
 */
const chaldron = () => {
  const p = new Pieza();
  const mad = M.madera('#2A2826'); // madera pintada de negro (foto de referencia)
  const rr = 0.45;
  for (const s of [-1, 1]) for (const e of [-0.55, 0.55]) p.rueda(M.hierro(), M.hierroClaro(), rr, [s * 0.66, e, rr], 8, 0.1);
  p.caja(mad, 1.3, 2.0, 0.15, [0, 0, rr + 0.25]);
  // Palanca de freno larga (para bajar por gravedad a los muelles), como el chaldron de Beamish.
  p.barra(M.hierro(), [0.78, -1.1, rr + 0.2], [0.78, 0.9, rr + 1.5], 0.03);
  const g = new THREE.CylinderGeometry(1.0, 0.7, 1.1, 4, 1);
  g.rotateY(Math.PI / 4);
  g.rotateX(Math.PI / 2);
  g.scale(1, 1.35, 1);
  p.add(mad, g, [0, 0, rr + 0.9]);
  p.caja(M.carbon(), 1.25, 1.75, 0.12, [0, 0, rr + 1.42]);
  for (const t of [-0.6, 0, 0.6]) p.caja(M.hierro(), 1.42, 0.05, 0.05, [0, t, rr + 1.4]);
  return p.grupo(2.7, {tipo: 'vagon'});
};

/** Coche del DeWitt Clinton (1831): cajas de diligencia sobre bastidor, como en la réplica del Henry Ford. */
const cocheDiligencia = () => {
  const p = new Pieza();
  const rojo = M.pintura('#C9A55A', 0.45); // caja amarilla como en la réplica del Henry Ford
  const rr = 0.48;
  for (const s of [-1, 1]) for (const e of [-0.7, 0.7]) p.rueda(M.hierro(), M.hierroClaro(), rr, [s * 0.68, e, rr], 12, 0.08);
  p.caja(M.madera('#3A2A1C'), 1.5, 2.6, 0.15, [0, 0, rr + 0.25]);
  const caja = new THREE.CylinderGeometry(1, 0.8, 1, 4, 1);
  caja.rotateY(Math.PI / 4);
  caja.rotateX(Math.PI / 2);
  caja.scale(0.95, 1.55, 1.1);
  p.add(rojo, caja, [0, 0, 1.45]);
  p.caja(M.pintura('#1C1B1A'), 1.5, 2.2, 0.08, [0, 0, 2.03]);
  for (const s of [-1, 1]) p.caja(M.cristal(), 0.02, 0.9, 0.4, [s * 0.72, 0, 1.6]);
  return p.grupo(3.0, {tipo: 'coche'});
};

// ══ VÍA ═══════════════════════════════════════════════════════════════════════════════════

/** Tramo de vía de 6 m sobre balasto, con su carril y su apoyo. */
const via = (tipo: 'placas' | 'vientre-pez' | 'doble-cabeza') => () => {
  const p = new Pieza();
  const L = 6;
  const ancho = tipo === 'placas' ? 1.32 : 1.435; // Penydarren: 4 ft 4 in entre placas
  p.caja(M.balasto(), 3.2, L, 0.25, [0, 0, -0.125]);
  p.caja(M.hierba(), 6, L, 0.02, [0, 0, -0.26]);
  if (tipo === 'placas') {
    // Placas de fundición en L de 3 ft (0,91 m) sobre dados de piedra.
    for (let y = -L / 2 + 0.455; y < L / 2; y += 0.91) for (const s of [-1, 1]) {
      p.caja(M.hierro(), 0.12, 0.89, 0.025, [s * ancho / 2, y, 0.012]);
      p.caja(M.hierro(), 0.025, 0.89, 0.08, [s * (ancho / 2 + 0.06), y, 0.04]);
      p.caja(M.silleria([150, 145, 132]), 0.45, 0.45, 0.25, [s * ancho / 2, y - 0.455, -0.12]);
    }
    return p.grupo(L, {tipo: 'via'});
  }
  const paso = tipo === 'vientre-pez' ? 0.91 : 0.9;
  for (let y = -L / 2 + paso / 2; y < L / 2; y += paso) {
    if (tipo === 'vientre-pez') {
      // Bloques de piedra de ~0,6 m por lado a cada lado (sin traviesa: el caballo pasaba entre carriles en el S&DR).
      for (const s of [-1, 1]) p.caja(M.silleria([160, 152, 135]), 0.6, 0.6, 0.3, [s * ancho / 2, y, -0.12], [0, 0, 0.1 * s], 0.6);
    } else p.caja(M.madera('#4E3C2A'), 2.7, 0.25, 0.13, [0, y, -0.02]);
    for (const s of [-1, 1]) p.caja(M.hierro(), 0.16, 0.2, 0.09, [s * ancho / 2, y, 0.07]); // cojinete de fundición
  }
  for (const s of [-1, 1]) {
    const x = s * (ancho / 2);
    if (tipo === 'vientre-pez') {
      // Carril de hierro forjado de vientre de pez (patente Birkinshaw, 1820): cabeza recta y alma más alta entre apoyos.
      for (let y = -L / 2; y < L / 2 - 0.01; y += paso) {
        const forma = new THREE.Shape();
        forma.moveTo(0, 0.1);
        forma.quadraticCurveTo(paso / 2, -0.04, paso, 0.1);
        forma.lineTo(paso, 0.16);
        forma.lineTo(0, 0.16);
        const g = new THREE.ExtrudeGeometry(forma, {depth: 0.02, bevelEnabled: false, curveSegments: 6});
        g.rotateX(Math.PI / 2);
        g.rotateZ(Math.PI / 2);
        p.add(M.hierroClaro(), g, [x + 0.01, y, 0]);
      }
      p.caja(M.hierroClaro(), 0.055, L, 0.03, [x, 0, 0.175]);
    } else {
      // Carril de doble cabeza (sección en «I» simétrica) sujeto con cuñas de madera al cojinete.
      p.caja(M.hierroClaro(), 0.06, L, 0.035, [x, 0, 0.255]);
      p.caja(M.hierroClaro(), 0.018, L, 0.07, [x, 0, 0.2]);
      p.caja(M.hierroClaro(), 0.06, L, 0.035, [x, 0, 0.15]);
      for (let y = -L / 2 + paso / 2; y < L / 2; y += paso) p.caja(M.madera('#6B5236'), 0.03, 0.15, 0.06, [x + 0.05, y, 0.2]);
    }
  }
  return p.grupo(L, {tipo: 'via'});
};

// ══ PUENTES, VIADUCTOS, TRINCHERAS, TÚNELES, ESTACIONES ══════════════════════════════════

/** Viaducto de arcos de fábrica: n vanos de `luz` m, rasante a `alto`, tablero de `ancho`; pilas con imposta. */
const viaducto = (p: Pieza, m: THREE.Material, n: number, luz: number, pila: number, alto: number, ancho: number, flecha = luz / 2, piedra = m) => {
  const paso = luz + pila;
  const L = n * paso + pila;
  const zArr = alto - flecha - 1.2;
  for (let i = 0; i <= n; i++) {
    const y = -L / 2 + pila / 2 + i * paso;
    p.caja(m, ancho + 0.6, pila, zArr, [0, y, zArr / 2], [0, 0, 0], 3);
    p.caja(piedra, ancho + 0.8, pila + 0.3, 0.35, [0, y, zArr], [0, 0, 0], 2); // imposta de piedra
  }
  for (let i = 0; i < n; i++) {
    const y = -L / 2 + pila + luz / 2 + i * paso;
    p.add(piedra, bovedaAbierta(luz, flecha, 0.75, ancho), [0, y, zArr]);
    for (const s of [-1, 1]) p.add(m, timpano(luz, flecha, alto - zArr, 0.5, luz + pila), [s * (ancho / 2 - 0.25), y, zArr]);
  }
  // Tablero, cornisa y pretiles.
  // Tablero, cornisa y pretiles por tramos (uno por vano): así se doblan con la planta curva (Thomas).
  const n2 = n * 2 + 1;
  for (let i = 0; i < n2; i++) {
    const y = -L / 2 + (L / n2) * (i + 0.5);
    p.caja(M.balasto(), ancho, L / n2 + 0.02, 0.3, [0, y, alto - 0.15]);
    p.caja(piedra, ancho + 0.4, L / n2 + 0.02, 0.3, [0, y, alto], [0, 0, 0], 2);
    for (const s of [-1, 1]) p.caja(piedra, 0.45, L / n2 + 0.02, 1.1, [s * (ancho / 2 + 0.05), y, alto + 0.6], [0, 0, 0], 2);
  }
  return L;
};

/**
 * Sankey Viaduct (George Stephenson, 1830), Liverpool–Manchester sobre el Sankey Brook: 9 arcos de 50 ft (15,2 m) de luz,
 * unos 70 ft (21 m) de alto, ladrillo con impostas y paramentos de piedra arenisca. Datos: Historic England y la foto de referencia.
 */
const sankey = () => {
  const p = new Pieza();
  const L = viaducto(p, M.ladrillo(), 9, 15.2, 4.4, 21.3, 7.6, 7.6, M.silleria([176, 140, 110]));
  return p.grupo(L, {tipo: 'puente'});
};

/**
 * Skerne Bridge (Ignatius Bonomi, 1825), Stockton–Darlington en Darlington: puente de piedra con un arco principal de
 * ~ 13 m sobre el río Skerne y dos arcos de alivio en las enjutas; sigue en uso (el más antiguo del mundo). Datos:
 * Historic England y la foto de referencia.
 */
const skerne = () => {
  const p = new Pieza();
  const piedra = M.silleria([170, 160, 138]);
  const ancho = 6.5;
  const alto = 8;
  p.add(piedra, bovedaAbierta(13, 5.5, 0.7, ancho), [0, 0, 0]);
  for (const s of [-1, 1]) p.add(piedra, timpano(13, 5.5, alto, 0.6), [s * (ancho / 2 - 0.3), 0, 0]);
  for (const e of [-1, 1]) {
    p.caja(piedra, ancho + 1, 5.5, alto, [0, e * 9.25, alto / 2], [0, 0, 0], 2);
    p.cil(M.carbon(), 0.9, ancho + 1.2, [0, e * 8.6, 1.1], 'x', 20); // arcos de alivio (huecos) a ras del suelo de la orilla
    // Pilastras en los machones, a cada lado.
    for (const s of [-1, 1]) p.caja(piedra, 0.4, 1.2, alto + 0.4, [s * (ancho / 2 + 0.6), e * 7.0, (alto + 0.4) / 2], [0, 0, 0], 2);
  }
  p.caja(piedra, ancho + 0.6, 24, 0.4, [0, 0, alto], [0, 0, 0], 2);
  for (const s of [-1, 1]) p.caja(piedra, 0.45, 24, 1.0, [s * (ancho / 2 + 0.1), 0, alto + 0.7], [0, 0, 0], 2);
  p.caja(M.balasto(), ancho, 24, 0.2, [0, 0, alto + 0.1]);
  p.caja(M.pintura('#4A6670', 0.15), 3, 30, 0.05, [0, 0, 0.3]); // el río
  return p.grupo(24, {tipo: 'puente'});
};

/**
 * Thomas Viaduct (Benjamin Latrobe II, 1835), B&O sobre el Patapsco en Relay (Maryland): 8 arcos elípticos de granito,
 * 612 ft (186,5 m) de largo y ~ 60 ft (18 m) sobre el río, en curva. ASME / ASCE National Historic Civil Engineering
 * Landmark; HAER MD-13 (Library of Congress). Aquí recto (la curva la da la línea donde se coloca).
 */
const thomas = () => {
  const p = new Pieza();
  const granito = M.silleria([168, 165, 158], 37);
  const L = viaducto(p, granito, 8, 17.4, 5.2, 18.3, 8.0, 7.0);
  // Planta curva (el viaducto gira siguiendo el valle del Patapsco): radio esquemático, no medido.
  return p.grupo(L, {tipo: 'puente'}, 260);
};

/**
 * Göltzschtalbrücke (1846–1851), Sajonia, línea Leipzig–Hof: el mayor puente de ladrillo del mundo, 574 m de largo y
 * 78 m de alto, cuatro pisos de arcos y el gran arco central doble. Datos: Bundesingenieurkammer «Historisches
 * Wahrzeichen der Ingenieurbaukunst» y la foto de referencia. Esquema: pisos de arcos regulares (81 arcos en el original).
 */
const goltzsch = () => {
  const p = new Pieza();
  const lad = M.ladrillo();
  const piedra = M.silleria([190, 182, 165], 33);
  const L = 574;
  const pisos = [[0, 22, 26], [22, 20, 26], [40, 19, 29], [59, 19, 29]] as const; // [base, alto, n arcos]
  pisos.forEach(([base, alto, n], k) => {
    const largo = L * (0.6 + 0.4 * (k / 3));
    const paso = largo / n;
    const luz = paso * 0.6;
    // Pisos 1 y 2: hueco central sobre el río, cubierto por el gran arco (abajo).
    const hueco = (y: number) => k < 2 && Math.abs(y) < 17;
    for (let i = 0; i <= n; i++) {
      const y = -largo / 2 + i * paso;
      if (!hueco(y)) p.caja(lad, 9 - k * 0.6, paso - luz, alto, [0, y, base + alto / 2], [0, 0, 0], 3);
    }
    for (let i = 0; i < n; i++) {
      const y = -largo / 2 + paso / 2 + i * paso;
      if (!hueco(y)) p.add(lad, timpano(luz, luz / 2, luz / 2 + 2, 9 - k * 0.6, paso), [0, y, base + alto - luz / 2 - 2]);
    }
    p.caja(piedra, 9.6 - k * 0.6, largo, 0.5, [0, 0, base + alto], [0, 0, 0], 2);
  });
  // Gran arco central de dos pisos sobre el Göltzsch (esquema: luz y flecha medidas sobre la foto, aprox.).
  for (const s of [-1, 1]) p.caja(lad, 9, 6, 26, [0, s * 20, 13], [0, 0, 0], 3);
  p.add(piedra, bovedaAbierta(34, 17, 1.4, 9), [0, 0, 24]);
  p.add(lad, timpano(34, 17, 18, 9, 40), [0, 0, 24]);
  p.caja(M.balasto(), 9, L, 0.5, [0, 0, 78]);
  for (const s of [-1, 1]) p.caja(piedra, 0.5, L, 1.1, [s * 4.6, 0, 78.8], [0, 0, 0], 2);
  return p.grupo(L, {tipo: 'puente'});
};

/**
 * Trinchera de Olive Mount (1830), Liverpool–Manchester: tallada en arenisca roja, unos 2 millas (3,2 km) de largo y hasta
 * 70 ft (21 m) de hondo, paredes casi verticales. Tramo de 60 m con vía doble de 1830. Datos: Liverpool and Manchester
 * Railway (Science and Industry Museum) y la foto de referencia.
 */
const oliveMount = () => {
  const p = new Pieza();
  const L = 60;
  for (const s of [-1, 1]) {
    p.caja(M.arenisca(), 6, L, 21, [s * 9, 0, 10.5], [0, 0, 0], 8);
    p.caja(M.hierba(), 14, L, 0.3, [s * 13, 0, 21.15]);
    // Pared de roca viva: bancos de arenisca que sobresalen de forma irregular (estratos horizontales).
    const r = azar(s > 0 ? 7 : 13);
    for (let z = 0.8; z < 20.5; z += 1.1 + r() * 1.4) for (let y = -L / 2; y < L / 2; y += 3 + r() * 6) {
      const l = 2 + r() * 7;
      p.caja(M.arenisca(), 0.3 + r() * 0.6, l, 0.6 + r() * 1.2, [s * (6 - r() * 0.3), y + l / 2, z], [0, 0, (r() - 0.5) * 0.04], 3);
    }
  }
  p.caja(M.balasto(), 12, L, 0.25, [0, 0, -0.12]);
  for (const x of [-2.4, 2.4]) for (const s of [-1, 1]) p.caja(M.hierroClaro(), 0.055, L, 0.15, [x + s * 0.7175, 0, 0.08]);
  for (let y = -L / 2 + 0.45; y < L / 2; y += 0.91) for (const x of [-2.4, 2.4]) for (const s of [-1, 1])
    p.caja(M.silleria([160, 152, 135]), 0.55, 0.55, 0.12, [x + s * 0.7175, y, 0.0]);
  return p.grupo(L, {tipo: 'trinchera', serie: true});
};

/**
 * Estación de Liverpool Road (Mánchester, 1830): término del Liverpool–Manchester, la estación de pasajeros más antigua
 * conservada. Casa de dos plantas de ladrillo de estilo georgiano con planta baja de piedra, sobre la vía elevada, y el
 * almacén de 1830 al lado. Medidas aproximadas sobre la foto de referencia; protegida por Historic England.
 */
const liverpoolRoad = () => {
  const p = new Pieza();
  const lad = M.ladrillo();
  const piedra = M.silleria([196, 182, 156], 19);
  const L = 36;
  p.caja(piedra, 12, 22, 4.2, [0, 0, 2.1], [0, 0, 0], 2);
  p.caja(lad, 12, 22, 6.4, [0, 0, 7.4], [0, 0, 0], 3);
  p.caja(piedra, 12.4, 22.4, 0.4, [0, 0, 4.3], [0, 0, 0], 2);
  p.caja(piedra, 12.5, 22.5, 0.5, [0, 0, 10.85], [0, 0, 0], 2);
  const tejado = new THREE.CylinderGeometry(0.01, 8.6, 3, 4, 1);
  tejado.rotateY(Math.PI / 4);
  tejado.rotateX(Math.PI / 2);
  tejado.scale(0.72, 1.32, 1);
  p.add(M.tejado(), tejado, [0, 0, 12.6]);
  // Ventanas de guillotina (marco blanco y cristal) en las dos plantas, fachada a la calle (x = +6).
  for (let i = 0; i < 7; i++) {
    const y = -9 + i * 3;
    for (const [z, h] of [[2.3, 2.2], [7.4, 2.6]] as const) {
      p.caja(M.pintura('#E9E4D6', 0.6), 0.1, 1.3, h + 0.2, [6.02, y, z]);
      p.caja(M.cristal(), 0.12, 1.1, h, [6.04, y, z]);
      p.caja(M.pintura('#E9E4D6', 0.6), 0.14, 1.1, 0.05, [6.06, y, z]);
    }
  }
  p.caja(M.pintura('#2A2522', 0.6), 0.15, 1.6, 3, [6.05, 10.5, 1.5]);
  // Viaducto y vía elevada detrás (1830) y almacén bajo.
  p.caja(lad, 9, L, 4.5, [-10.5, 0, 2.25], [0, 0, 0], 3);
  for (const s of [-1, 1]) p.caja(M.hierroClaro(), 0.055, L, 0.15, [-10.5 + s * 0.7175, 0, 4.6]);
  p.caja(lad, 12, 14, 8, [-10.5, 25, 4], [0, 0, 0], 3);
  return p.grupo(L + 14, {tipo: 'estacion'});
};

// ══ Registro ══════════════════════════════════════════════════════════════════════════════

const nueva = (f: () => THREE.Group) => () => {
  mats.clear();
  return f();
};
const C = 'https://commons.wikimedia.org/wiki/';
const ref = (archivo: string, commons: string, licencia: string, autor: string): Referencia => ({archivo: `docs/img/ref-ferrocarriles/${archivo}`,
  commons: C + commons.replace(/ /g, '_'), licencia, autor});

/** Grupo del catálogo por etapa. */
export const GRUPO_FERRO_1 = 'Ferrocarriles históricos 1804–1846';
export const GRUPO_FERRO_2 = 'Ferrocarriles históricos 1846–1900';

export const FERROCARRILES_HISTORICOS: Record<string, PiezaFerro & {grupo: string}> = Object.fromEntries(Object.entries({
  'loco-penydarren-1804': {nombre: 'Locomotora de Penydarren (Trevithick, 1804)', nombre_en: 'Penydarren locomotive (Trevithick, 1804)', periodo: [1804, 1804],
    tipo: 'locomotora', pais: 'GBR', metros: [4.8, 2.3, 3.9], crear: penydarren,
    fuente: 'National Railway Museum (réplica de 1981 de la locomotora de 1804); proporciones medidas sobre la foto, ±10 %',
    url_fuente: 'https://www.railwaymuseum.org.uk/', referencia: ref('penydarren.jpg', 'File:Penydarren replica at NRM 01.jpg', 'CC BY-SA 4.0', 'Thryduulf'),
    sinonimos: ['penydarren', 'trevithick']},
  'loco-puffing-billy-1813': {nombre: 'Puffing Billy (Hedley, 1813)', nombre_en: 'Puffing Billy (Hedley, 1813)', periodo: [1813, 1862],
    tipo: 'locomotora', pais: 'GBR', metros: [4.9, 1.9, 4.3], crear: puffingBilly,
    fuente: 'Science Museum Group (ruedas de 39 in); resto medido sobre la foto de referencia',
    url_fuente: 'https://collection.sciencemuseumgroup.org.uk/search?q=puffing%20billy', referencia: ref('puffing-billy.jpg', 'File:Puffing Billy 1813.jpg', 'Dominio público', 'Fotógrafo desconocido (s. XIX)'),
    sinonimos: ['puffing billy', 'wylam']},
  'loco-locomotion-1825': {nombre: 'Locomotion No. 1 (1825)', nombre_en: 'Locomotion No. 1 (1825)', periodo: [1825, 1841],
    tipo: 'locomotora', pais: 'GBR', metros: [4.0, 1.85, 4.0], crear: locomotion,
    fuente: 'Head of Steam – Darlington Railway Museum / NRM (0-4-0, ruedas de 4 ft); proporciones sobre la foto de referencia',
    url_fuente: 'https://www.head-of-steam.co.uk/', referencia: ref('locomotion.jpg', 'File:Locomotion No. 1..jpg', 'CC BY-SA 3.0', 'Chris55'),
    sinonimos: ['locomotion', 'locomotion no 1']},
  'loco-rocket-1829': {nombre: 'Rocket (Stephenson, 1829)', nombre_en: "Stephenson's Rocket (1829)", periodo: [1829, 1840],
    tipo: 'locomotora', pais: 'GBR', metros: [6.6, 1.9, 4.6], crear: rocket,
    fuente: 'Science Museum Group (ruedas de 4 ft 8½ in y 2 ft 6 in, caldera de 6 ft × 3 ft 4 in); colores de la réplica de 1931 (MSI Chicago)',
    url_fuente: 'https://collection.sciencemuseumgroup.org.uk/search?q=rocket%20locomotive',
    referencia: ref('rocket.jpg', 'File:Robert Stephenson locomotive, 1931 replica of 1829 original, view 1 - Museum of Science and Industry (Chicago) - DSC06584.JPG', 'CC0', 'Daderot'),
    sinonimos: ['rocket', 'stephensons rocket', 'cohete']},
  'loco-planet-1830': {nombre: 'Planet (Stephenson, 1830)', nombre_en: 'Planet (Stephenson, 1830)', periodo: [1830, 1841],
    tipo: 'locomotora', pais: 'GBR', metros: [4.4, 1.9, 3.7], crear: planet,
    fuente: 'Science and Industry Museum, Mánchester (réplica de 1992; 2-2-0, motrices de 5 ft); proporciones sobre la foto de referencia',
    url_fuente: 'https://www.scienceandindustrymuseum.org.uk/', referencia: ref('planet.jpg', 'File:Planet Locomotive Replica - September 2012.jpg', 'CC BY 2.0', 'Brian Adamson'),
    sinonimos: ['planet']},
  'loco-john-bull-1831': {nombre: 'John Bull (1831)', nombre_en: 'John Bull (1831)', periodo: [1833, 1866],
    tipo: 'locomotora', pais: 'USA', metros: [5.9, 2.0, 3.8], crear: johnBull,
    fuente: 'Smithsonian NMAH (motrices de 4 ft 6 in; avantrén y pilot de 1833); proporciones sobre la foto de referencia',
    url_fuente: 'https://americanhistory.si.edu/collections/search?edan_q=john%20bull%20locomotive',
    referencia: ref('john-bull.jpg', 'File:John Bull locomotive at the National Museum of American History in Washington, DC. - January 2009.jpg', 'CC BY 2.0', 'Kurt Raschke'),
    sinonimos: ['john bull']},
  'loco-dewitt-clinton-1831': {nombre: 'DeWitt Clinton (1831)', nombre_en: 'DeWitt Clinton (1831)', periodo: [1831, 1835],
    tipo: 'locomotora', pais: 'USA', metros: [3.6, 1.9, 4.5], crear: dewittClinton,
    fuente: 'The Henry Ford (réplica; 0-4-0, ruedas de 4 ft 6 in); proporciones sobre la foto de referencia',
    url_fuente: 'https://www.thehenryford.org/', referencia: ref('dewitt-clinton.jpg', 'File:1831 DeWitt Clinton locomotive at the Henry Ford Museum - October 2015.jpg', 'CC BY-SA 2.0', 'Terry Robinson'),
    sinonimos: ['dewitt clinton', 'de witt clinton']},
  'loco-best-friend-1830': {nombre: 'Best Friend of Charleston (1830)', nombre_en: 'Best Friend of Charleston (1830)', periodo: [1830, 1831],
    tipo: 'locomotora', pais: 'USA', metros: [4.5, 1.8, 4.1], crear: bestFriend,
    fuente: 'Alzado de A. Sinclair, «Development of the Locomotive Engine» (1907, dominio público); medido sobre la lámina',
    url_fuente: 'https://www.loc.gov/item/96514138/', referencia: ref('best-friend.png', 'File:Best Friend of Charleston - left side elevation.png', 'Dominio público', 'Angus Sinclair (1907)'),
    sinonimos: ['best friend of charleston', 'best friend']},
  'loco-adler-1835': {nombre: 'Adler (Núremberg–Fürth, 1835)', nombre_en: 'Adler (Nuremberg–Fürth, 1835)', periodo: [1835, 1857],
    tipo: 'locomotora', pais: 'DEU', metros: [7.62, 1.9, 3.9], crear: adler,
    fuente: 'DB Museum Núremberg (2-2-2; motrices 1 371 mm, portadoras 914 mm; 7,62 m con ténder); colores de la réplica del museo',
    url_fuente: 'https://dbmuseum.de/', referencia: ref('adler.jpg', 'File:DB Museum Nuernberg, Adler 01 11.jpg', 'CC BY-SA 3.0', 'Chriusha'),
    sinonimos: ['adler', 'aguila']},
  'vagon-chaldron-1825': {nombre: 'Vagón de carbón «chaldron» (S&DR, 1825)', nombre_en: 'Chaldron coal wagon (S&DR, 1825)', periodo: [1825, 1870],
    tipo: 'vagon', pais: 'GBR', metros: [2.7, 1.45, 2.2], crear: chaldron,
    fuente: 'Beamish Museum (chaldron conservado; foto de referencia); medido sobre la foto', url_fuente: 'https://www.beamish.org.uk/',
    referencia: ref('chaldron.jpg', 'File:Chaldron wagon, Beamish Museum, 17 May 2011.jpg', 'CC BY-SA 2.0', 'Pauline E'), sinonimos: ['chaldron']},
  'coche-diligencia-mohawk-1831': {nombre: 'Coche diligencia del Mohawk & Hudson (1831)', nombre_en: 'Mohawk & Hudson stagecoach car (1831)',
    periodo: [1831, 1840], tipo: 'coche', pais: 'USA', metros: [3.0, 1.6, 2.2], crear: cocheDiligencia,
    fuente: 'The Henry Ford (réplica del tren DeWitt Clinton); proporciones sobre la foto de referencia', url_fuente: 'https://www.thehenryford.org/',
    referencia: ref('mohawk.jpg', "File:First Train In State Of New York, Run On The Mohawk & Hudson R. R., 1831 — Official Views Of The World's Columbian Exposition — 37.jpg", 'Dominio público', 'C. D. Arnold / H. D. Higinbotham (1893)'), sinonimos: []},
  'via-placas-1804': {nombre: 'Vía de placas de fundición (tranvía, 1804)', nombre_en: 'Cast-iron plateway (1804)', periodo: [1800, 1830],
    tipo: 'via', pais: 'GBR', metros: [6, 3.2, 0.5], crear: via('placas'), serie: true,
    fuente: 'Penydarren / Merthyr Tramroad: placas en «L» de 3 ft sobre dados de piedra, 4 ft 4 in entre placas (NRM; réplica)',
    url_fuente: 'https://www.railwaymuseum.org.uk/', referencia: ref('placas.jpg', 'File:Little Eaton Tramway Replica Wagon small.jpg', 'CC BY-SA 3.0', 'Tina Cordon'), sinonimos: ['plateway']},
  'via-vientre-pez-1825': {nombre: 'Vía de 1825–1835: carril de vientre de pez sobre bloques de piedra', nombre_en: 'Fish-bellied wrought-iron rail on stone blocks (1825–1835)',
    periodo: [1825, 1840], tipo: 'via', pais: 'GBR', metros: [6, 3.2, 0.5], crear: via('vientre-pez'), serie: true,
    fuente: 'Carril de hierro forjado de vientre de pez (patente de J. Birkinshaw, 1820) en tramos de 3 ft entre bloques, ancho 4 ft 8½ in (S&DR, L&MR); Science Museum Group',
    url_fuente: 'https://collection.sciencemuseumgroup.org.uk/', referencia: ref('vientre-pez.jpg', "File:Tracts vol 25 p79 B John Birkinshaw's patent for Malleable Iron Rails 1821 plate 2 of 2.jpg", 'Dominio público', 'John Birkinshaw (patente, 1821)'), sinonimos: ['via 1825']},
  'via-doble-cabeza-1840': {nombre: 'Vía de 1838–1860: carril de doble cabeza en cojinetes sobre traviesas de madera', nombre_en: 'Double-headed rail in chairs on timber sleepers (1838–1860)',
    periodo: [1837, 1865], tipo: 'via', pais: 'GBR', metros: [6, 3.2, 0.5], crear: via('doble-cabeza'), serie: true,
    fuente: 'Carril de doble cabeza de J. Locke (Grand Junction, 1837) en cojinetes de fundición con cuñas de madera; ancho normal de la Gauge Act de 1846',
    url_fuente: 'https://www.legislation.gov.uk/ukpga/Vict/9-10/57/enacted', referencia: ref('doble-cabeza.jpg', 'File:DB Museum double-headed rail 1.jpg', 'CC BY-SA 3.0', 'Arnoldius'), sinonimos: ['via 1840']},
  'puente-skerne-1825': {nombre: 'Puente del Skerne (1825)', nombre_en: 'Skerne Bridge (1825)', periodo: [1825, 9999], tipo: 'puente', pais: 'GBR',
    metros: [24, 7.5, 9.2], crear: skerne, fuente: 'Historic England (edificio protegido); arco principal ~ 13 m', url_fuente: 'https://historicengland.org.uk/listing/the-list/results/?search=Skerne+Bridge',
    referencia: ref('skerne.jpg', 'File:Skerne Bridge, Darlington, October 2014 01.JPG', 'CC BY-SA 4.0', 'Edgepedia'), sinonimos: ['skerne bridge']},
  'viaducto-sankey-1830': {nombre: 'Viaducto de Sankey (1830)', nombre_en: 'Sankey Viaduct (1830)', periodo: [1830, 9999], tipo: 'puente', pais: 'GBR',
    metros: [181, 8.5, 22.5], crear: sankey, fuente: 'Historic England (edificio protegido): 9 arcos de 50 ft, ~ 70 ft de alto', url_fuente: 'https://historicengland.org.uk/listing/the-list/results/?search=Sankey+Viaduct',
    referencia: ref('sankey.jpg', 'File:Sankey Viaduct 3.jpg', 'CC BY-SA 4.0', 'Rodhullandemu'), sinonimos: ['sankey viaduct']},
  'trinchera-olive-mount-1830': {nombre: 'Trinchera de Olive Mount (1830)', nombre_en: 'Olive Mount cutting (1830)', periodo: [1830, 1870], tipo: 'trinchera', pais: 'GBR',
    metros: [60, 24, 21], crear: oliveMount, serie: true, fuente: 'Liverpool and Manchester Railway: ~ 2 millas, hasta 70 ft de hondo en arenisca (Science and Industry Museum); ensanchada en la década de 1870',
    url_fuente: 'https://www.scienceandindustrymuseum.org.uk/', referencia: ref('olive-mount.jpg', 'File:Olive Mount cutting - 2014-02-09.JPG', 'CC BY-SA 3.0', 'Rept0n1x'), sinonimos: ['olive mount']},
  'estacion-liverpool-road-1830': {nombre: 'Estación de Liverpool Road (Mánchester, 1830)', nombre_en: 'Liverpool Road station (Manchester, 1830)', periodo: [1830, 1844],
    tipo: 'estacion', pais: 'GBR', metros: [50, 22, 14], crear: liverpoolRoad, fuente: 'Historic England (edificio protegido); medidas aproximadas sobre la foto', url_fuente: 'https://historicengland.org.uk/listing/the-list/results/?search=Liverpool+Road+Station',
    referencia: ref('liverpool-road.jpg', 'File:MOSI Liverpool Road Station 2346.JPG', 'CC BY-SA 3.0', 'autor en la ficha de Commons'), sinonimos: ['liverpool road']},
  'viaducto-thomas-1835': {nombre: 'Viaducto Thomas (B&O, 1835)', nombre_en: 'Thomas Viaduct (B&O, 1835)', periodo: [1835, 9999], tipo: 'puente', pais: 'USA',
    metros: [186.5, 9, 19.5], crear: thomas, fuente: 'HAER MD-13 (Library of Congress) y ASCE: 612 ft, 8 arcos elípticos de granito, ~ 60 ft de alto',
    url_fuente: 'https://www.loc.gov/pictures/search/?q=Thomas%20Viaduct%20HAER', referencia: ref('thomas.jpg', 'File:Thomas-viaduct-1.jpg', 'Dominio público', 'Edmund Barrett (HABS/HAER)'), sinonimos: ['thomas viaduct']},
  'viaducto-goltzschtal-1851': {nombre: 'Viaducto del Göltzschtal (1851)', nombre_en: 'Göltzsch Viaduct (1851)', periodo: [1851, 9999], tipo: 'puente', pais: 'DEU',
    metros: [574, 10, 80], crear: goltzsch, fuente: 'Bundesingenieurkammer, Historisches Wahrzeichen der Ingenieurbaukunst: 574 m, 78 m, 4 pisos de arcos de ladrillo',
    url_fuente: 'https://wahrzeichen.ingenieurbaukunst.de/', referencia: ref('goltzschtal.jpg', 'File:Göltzschtalbrücke 2012.jpg', 'CC BY 3.0', 'UlrichAAB'), sinonimos: ['goltzschtalbrucke', 'göltzschtalbrücke']},
} as Record<string, PiezaFerro>).map(([k, v]) => [k, {...v, grupo: v.periodo[0] >= 1847 ? GRUPO_FERRO_2 : GRUPO_FERRO_1, crear: nueva(v.crear)}]));

/** ¿Puede salir esta pieza en un proyecto del año `anio`? */
export const piezaDeSuEpoca = (clave: string, anio: number) => {
  const p = FERROCARRILES_HISTORICOS[clave];
  return !p || (anio >= p.periodo[0] && anio <= p.periodo[1]);
};
