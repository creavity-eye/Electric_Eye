// Kit urbano: las piezas 3D con las que se compone una ciudad. Viviendas por región (Europa, EE. UU., Asia, Oriente
// Medio), casa en corte con interiores, puerta y ventana de detalle, calles y cruces con su mobiliario (semáforos,
// farolas, señales, pasos de cebra), río con malecón, puentes y muelle, equipamientos y tráfico (coches, taxis,
// autobús, tranvía, metro elevado, bicicletas, peatones). Registro: KIT_URBANO (nombre, categoría, metros, crear).
// Todo procedural (sin modelos externos), al nivel de la maquinaria de src/modelos-civiles-ciudad.ts: siluetas por
// perfil extruido con bisel, muros con huecos reales (las ventanas tienen derrame, marco, vidrio y alféizar), texturas
// de lienzo con semilla fija y teseladas en metros (un ladrillo mide lo mismo en todas las piezas), oclusión en el color
// de vértice y luces que se encienden de noche (nocheUrbano).
// Ejes: x derecha, y adelante, z arriba; en los edificios la fachada principal mira a −y. Se construye en metros y se
// normaliza a dimensión mayor = 1 con la base en z = 0; las medidas reales quedan en userData.metros (y en la ficha de
// KIT_URBANO). Las medidas llevan su fuente en el comentario de cada pieza; donde es una clase o un tipo (no un
// edificio concreto), son las habituales de esa clase y se dice. Sin logotipos ni marcas.
import * as THREE from 'three';
import {mergeGeometries, mergeVertices, toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

// ── Utilidades (copiadas de src/modelos-civiles-ciudad.ts y src/kit-vehiculos.ts, para no tocar esos archivos) ──────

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
/** Semilla a partir de un texto (colores, claves). */
const hs = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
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

/** Color de vértice fijo (multiplicado por la oclusión): árboles y piezas de un solo material con varios colores. */
const teñir = (geo: THREE.BufferGeometry, color: string, minimo = 0.55, rampa = 0) => {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('color');
  conAO(g, true, minimo, rampa);
  const k = new THREE.Color(color);
  const c = g.getAttribute('color') as THREE.BufferAttribute;
  for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * k.r, c.getY(i) * k.g, c.getZ(i) * k.b);
  return g;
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
/** Material que brilla (farolas, semáforos, ventanas): emisivo, más de noche. */
const luz = (color: string, intensidad = 2.5, dia = 0.45) => mat(`l${color}|${intensidad}|${dia}`, () => {
  const m = new THREE.MeshStandardMaterial({color, emissive: color, emissiveIntensity: intensidad * dia, roughness: 0.4,
    vertexColors: true});
  m.userData.luzDia = intensidad * dia;
  m.userData.luzNoche = intensidad;
  return m;
});
/** Pintura de carrocería: barniz y algo de metal. */
const pintura = (color: string, metal = 0.35) => mat(`pi${color}|${metal}`, () => new THREE.MeshPhysicalMaterial({color, roughness: 0.32,
  metalness: metal, clearcoat: 0.9, clearcoatRoughness: 0.12, vertexColors: true}));
const vidrioCoche = () => mat('vidrioCoche', () => new THREE.MeshPhysicalMaterial({color: '#1E2A33', roughness: 0.05, metalness: 0.3,
  clearcoat: 1, envMapIntensity: 1.5, vertexColors: true}));
const cromo = () => std('#C9CDD1', 0.22, 0.95);
const goma = () => std('#1E1F21', 0.85, 0);

const poner = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, giro = 0) => {
  const o = new THREE.Mesh(conAO(geo), m);
  o.position.set(x, y, z);
  o.rotation.z = giro;
  o.castShadow = true;
  o.receiveShadow = true;
  g.add(o);
  return o;
};

/** Caja con centro en (x, y) y base en z. */
const geoCaja = (w: number, l: number, h: number) => memo(`c${w}|${l}|${h}`, () => conAO(new THREE.BoxGeometry(w, l, h).translate(0, 0, h / 2)));
const caja = (g: THREE.Object3D, m: THREE.Material | THREE.Material[], w: number, l: number, h: number, x: number, y: number, z: number,
  giro = 0) => poner(g, geoCaja(w, l, h), m, x, y, z, giro);

/** Caja de aristas redondeadas: el brillo en los cantos da volumen aun a pocos píxeles. */
const geoCajaR = (w: number, l: number, h: number, radio = 0.14) => memo(`r${w}|${l}|${h}|${radio}`, () =>
  conAO(new RoundedBoxGeometry(w, l, h, 2, Math.min(w, l, h) * radio).translate(0, 0, h / 2), true, 0.7, h));
const cajaR = (g: THREE.Object3D, m: THREE.Material | THREE.Material[], w: number, l: number, h: number, x: number, y: number, z: number,
  giro = 0, radio = 0.14) => poner(g, geoCajaR(w, l, h, radio), m, x, y, z, giro);

/** Cilindro vertical con base en z. */
const geoCil = (r1: number, r2: number, h: number, lados = 16, abierto = false) =>
  memo(`z${r1}|${r2}|${h}|${lados}|${abierto}`, () => conAO(new THREE.CylinderGeometry(r2, r1, h, lados, 1, abierto)
    .rotateX(Math.PI / 2).translate(0, 0, h / 2)));
const cilindro = (g: THREE.Object3D, m: THREE.Material | THREE.Material[], r1: number, r2: number, h: number, x: number, y: number,
  z: number, lados = 16) => poner(g, geoCil(r1, r2, h, lados), m, x, y, z);

/** Cilindro tumbado a lo largo de x, centrado en (x, y, z). */
const geoCilX = (r: number, largo: number, lados = 16) =>
  memo(`x${r}|${largo}|${lados}`, () => conAO(new THREE.CylinderGeometry(r, r, largo, lados).rotateZ(Math.PI / 2), false));
/** Igual, a lo largo de y. */
const geoCilY = (r: number, largo: number, lados = 16) =>
  memo(`y${r}|${largo}|${lados}`, () => conAO(new THREE.CylinderGeometry(r, r, largo, lados), false));

/** Tubo recto entre dos puntos (barandillas, cables, celosías). */
const barra = (g: THREE.Object3D, m: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r: number, lados = 6) => {
  const d = new THREE.Vector3().subVectors(b, a);
  const o = poner(g, memo(`b${r}|${lados}`, () => conAO(new THREE.CylinderGeometry(r, r, 1, lados), false)), m);
  o.position.copy(a).addScaledVector(d, 0.5);
  o.scale.y = d.length();
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return o;
};
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Sólido de revolución vertical: perfil [radio, z]. */
const torno = (clave: string, perfil: [number, number][], lados = 32) => memo(`to${clave}|${lados}`, () =>
  conAO(new THREE.LatheGeometry(perfil.map(([r, z]) => new THREE.Vector2(Math.max(1e-4, r), z)), lados).rotateX(Math.PI / 2)));

/** Instancias de una geometría: [x, y, z, giro?, escala?]. */
const repetir = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[],
  lugares: number[][], colores?: (i: number) => THREE.Color, escalaXYZ?: (i: number) => [number, number, number]) => {
  if (!lugares.length) return null;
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

// ── Texturas de lienzo (compartidas, con semilla) ──────────────────────────────────────────────────────────────────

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
/** Grano: motas claras y oscuras. */
const grano = (c: CanvasRenderingContext2D, w: number, h: number, r: () => number, n: number, alfa = 0.06, tam = 2) => {
  for (let i = 0; i < n; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${r() * alfa})`;
    c.fillRect(r() * w, r() * h, tam * (0.5 + r()), tam * (0.5 + r()));
  }
};
/** Manchas grandes y suaves (humedad, sol, suciedad). */
const manchas = (c: CanvasRenderingContext2D, w: number, h: number, r: () => number, n: number, alfa = 0.08) => {
  for (let i = 0; i < n; i++) {
    const x = r() * w;
    const y = r() * h;
    const rad = 20 + r() * w * 0.25;
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(${r() < 0.5 ? '255,255,255' : '40,32,24'},${r() * alfa})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) c.fillRect(x - rad + dx, y - rad + dy, rad * 2, rad * 2);
  }
};

/** Ladrillo a soga (215 × 65 mm + junta de 10 mm): 24 hiladas y 8 ladrillos en 1,8 m. */
const texLadrillo = (color: string, junta: string) => lienzo(`lad${color}${junta}`, 512, 512, (c, w, h) => {
  const r = azar(hs(color + junta));
  c.fillStyle = junta;
  c.fillRect(0, 0, w, h);
  const filas = 24;
  const cols = 8;
  const fh = h / filas;
  const cw = w / cols;
  for (let j = 0; j < filas; j++) {
    for (let i = -1; i < cols; i++) {
      const x = i * cw + (j % 2 ? cw / 2 : 0);
      c.fillStyle = variar(color, r, 0.13);
      c.fillRect(x + 1.6, j * fh + 1.6, cw - 3.2, fh - 3.2);
      c.fillStyle = 'rgba(255,255,255,0.09)';
      c.fillRect(x + 1.6, j * fh + 1.6, cw - 3.2, 1);
      c.fillStyle = 'rgba(0,0,0,0.14)';
      c.fillRect(x + 1.6, j * fh + fh - 2.6, cw - 3.2, 1);
    }
  }
  grano(c, w, h, r, 5000, 0.07, 1.5);
  manchas(c, w, h, r, 10, 0.07);
});
/** Revoco o estuco pintado: grano fino, manchas y algún chorretón. 4 m por tesela. */
const texEstuco = (color: string) => lienzo(`est${color}`, 512, 512, (c, w, h) => {
  const r = azar(hs(color));
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  manchas(c, w, h, r, 26, 0.09);
  grano(c, w, h, r, 9000, 0.05, 1.4);
  c.strokeStyle = 'rgba(60,50,40,0.05)';
  for (let i = 0; i < 18; i++) {
    const x = r() * w;
    c.lineWidth = 1 + r() * 4;
    c.beginPath();
    c.moveTo(x, r() * h);
    c.lineTo(x + (r() - 0.5) * 4, h * (0.3 + r() * 0.7));
    c.stroke();
  }
});
/** Sillería (piedra de Lutecia en París, arenisca en Nueva York): hiladas de 0,5 m, juntas finas. 4 m. */
const texSilleria = (color: string, hiladas = 8, piezas = 4) => lienzo(`sil${color}|${hiladas}|${piezas}`, 512, 512, (c, w, h) => {
  const r = azar(hs(color) + 3);
  c.fillStyle = mezcla(color, '#000000', 0.18);
  c.fillRect(0, 0, w, h);
  const fh = h / hiladas;
  const cw = w / piezas;
  for (let j = 0; j < hiladas; j++) {
    for (let i = -1; i < piezas; i++) {
      const x = i * cw + (j % 2 ? cw / 2 : 0);
      c.fillStyle = variar(color, r, 0.05);
      c.fillRect(x + 1.2, j * fh + 1.2, cw - 2.4, fh - 2.4);
      c.fillStyle = 'rgba(255,255,255,0.12)';
      c.fillRect(x + 1.2, j * fh + 1.2, cw - 2.4, 1.5);
    }
  }
  manchas(c, w, h, r, 24, 0.08);
  grano(c, w, h, r, 9000, 0.06, 1.5);
});
/** Panel prefabricado de hormigón (un panel por tesela) con juntas selladas en negro y chorreones de óxido. */
const texPanel = (color: string) => lienzo(`pan${color}`, 256, 256, (c, w, h) => {
  const r = azar(hs(color) + 5);
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  manchas(c, w, h, r, 10, 0.1);
  grano(c, w, h, r, 4000, 0.07, 1.5);
  // Chorreones bajo el panel superior.
  for (let i = 0; i < 6; i++) {
    const x = r() * w;
    const g = c.createLinearGradient(0, 0, 0, h * 0.6);
    g.addColorStop(0, 'rgba(70,58,48,0.22)');
    g.addColorStop(1, 'rgba(70,58,48,0)');
    c.fillStyle = g;
    c.fillRect(x, 0, 2 + r() * 5, h * (0.3 + r() * 0.4));
  }
  c.fillStyle = '#2A2827';
  c.fillRect(0, 0, w, 3);
  c.fillRect(0, 0, 3, h);
  c.fillStyle = 'rgba(255,255,255,0.12)';
  c.fillRect(0, 3, w, 1);
  c.fillRect(3, 0, 1, h);
});
/** Tablas: tablilla solapada horizontal (siding de América del Norte) o tabla vertical (Japón). 2 m por tesela. */
const texTablas = (color: string, vertical = false, n = 10) => lienzo(`tab${color}|${vertical}|${n}`, 512, 512, (c, w, h) => {
  const r = azar(hs(color) + 9);
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  const paso = h / n;
  for (let j = 0; j < n; j++) {
    const y = j * paso;
    const g = vertical ? c.createLinearGradient(y, 0, y + paso, 0) : c.createLinearGradient(0, y, 0, y + paso);
    g.addColorStop(0, 'rgba(255,255,255,0.10)');
    g.addColorStop(0.85, 'rgba(0,0,0,0.04)');
    g.addColorStop(1, 'rgba(0,0,0,0.38)');
    c.fillStyle = g;
    if (vertical) c.fillRect(y, 0, paso, h);
    else c.fillRect(0, y, w, paso);
  }
  c.fillStyle = 'rgba(0,0,0,0.05)';
  for (let i = 0; i < 400; i++) {
    if (vertical) c.fillRect(r() * w, r() * h, 1, 10 + r() * 40);
    else c.fillRect(r() * w, r() * h, 10 + r() * 40, 1);
  }
  grano(c, w, h, r, 3000, 0.05, 1.2);
});
/** Teja curva (árabe) o plana: canales en relieve con hiladas solapadas. 2 m por tesela, 6 hiladas, 10 canales. */
const texTejas = (color: string, filas = 6, canales = 10, curva = true) => lienzo(`tej${color}|${filas}|${canales}|${curva}`, 512, 512, (c, w, h) => {
  const r = azar(hs(color) + 11);
  c.fillStyle = mezcla(color, '#000000', 0.35);
  c.fillRect(0, 0, w, h);
  const fh = h / filas;
  const cw = w / canales;
  for (let j = 0; j < filas; j++) {
    for (let i = 0; i < canales; i++) {
      const x = i * cw;
      const y = j * fh;
      const base = variar(color, r, 0.12);
      if (curva) {
        const g = c.createLinearGradient(x, 0, x + cw, 0);
        g.addColorStop(0, mezcla(color, '#000000', 0.35));
        g.addColorStop(0.35, base);
        g.addColorStop(0.55, mezcla(color, '#FFFFFF', 0.18));
        g.addColorStop(1, mezcla(color, '#000000', 0.4));
        c.fillStyle = g;
        c.fillRect(x + 1, y, cw - 2, fh);
      } else {
        c.fillStyle = base;
        c.fillRect(x + 1, y, cw - 2, fh);
      }
      // Sombra de la hilada superior sobre esta (el lienzo crece hacia abajo; la teja de arriba solapa).
      const s = c.createLinearGradient(0, y, 0, y + fh * 0.25);
      s.addColorStop(0, 'rgba(0,0,0,0.4)');
      s.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = s;
      c.fillRect(x, y, cw, fh * 0.25);
    }
  }
  manchas(c, w, h, r, 14, 0.12);
  grano(c, w, h, r, 4000, 0.07, 1.5);
});
/** Tejas asfálticas (shingles) de tres lengüetas: 14 hiladas y 6 lengüetas en 2 m. */
const texShingle = (color: string) => lienzo(`shi${color}`, 512, 512, (c, w, h) => {
  const r = azar(hs(color) + 13);
  c.fillStyle = mezcla(color, '#000000', 0.4);
  c.fillRect(0, 0, w, h);
  const filas = 14;
  const n = 6;
  const fh = h / filas;
  const cw = w / n;
  for (let j = 0; j < filas; j++) {
    for (let i = -1; i < n; i++) {
      const x = i * cw + (j % 2 ? cw / 2 : 0);
      c.fillStyle = variar(color, r, 0.22);
      c.fillRect(x + 1, j * fh, cw - 2, fh - 2);
    }
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.fillRect(0, j * fh, w, 2);
  }
  grano(c, w, h, r, 9000, 0.12, 1.4);
});
/** Zinc con junta alzada (cubiertas de París) o chapa: bandas verticales cada 0,5 m. */
const texZinc = (color: string) => lienzo(`zin${color}`, 256, 256, (c, w, h) => {
  const r = azar(hs(color) + 17);
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  manchas(c, w, h, r, 12, 0.1);
  for (let i = 0; i < 4; i++) {
    const x = (i * w) / 4;
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.fillRect(x, 0, 2, h);
    c.fillStyle = 'rgba(0,0,0,0.3)';
    c.fillRect(x + 2, 0, 2, h);
  }
  grano(c, w, h, r, 2000, 0.05, 1.2);
});
/** Chapa ondulada (onda de 76 mm) con óxido opcional. 1 m por tesela. */
const texChapa = (color: string, oxido = 0) => lienzo(`cha${color}|${oxido}`, 256, 256, (c, w, h) => {
  const r = azar(hs(color) + 19);
  const base = new THREE.Color(color);
  for (let x = 0; x < w; x++) {
    const k = 0.72 + 0.28 * Math.sin((x / w) * Math.PI * 2 * 13);
    c.fillStyle = `rgb(${base.r * 255 * k | 0},${base.g * 255 * k | 0},${base.b * 255 * k | 0})`;
    c.fillRect(x, 0, 1, h);
  }
  for (let i = 0; i < oxido * 60; i++) {
    const x = r() * w;
    const y = r() * h;
    const g = c.createRadialGradient(x, y, 0, x, y, 6 + r() * 30);
    g.addColorStop(0, 'rgba(128,62,28,0.5)');
    g.addColorStop(1, 'rgba(128,62,28,0)');
    c.fillStyle = g;
    c.fillRect(x - 40, y - 40, 80, 80);
  }
  grano(c, w, h, r, 1500, 0.06, 1.2);
});
/** Asfalto: árido claro y oscuro, parches y grietas. 8 m por tesela. */
const texAsfalto = (color = '#4B4D50') => lienzo(`asf${color}`, 512, 512, (c, w, h) => {
  const r = azar(hs(color) + 23);
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  manchas(c, w, h, r, 20, 0.08);
  for (let i = 0; i < 4; i++) {
    c.fillStyle = `rgba(20,20,22,${0.1 + r() * 0.1})`;
    c.fillRect(r() * w, r() * h, 30 + r() * 90, 20 + r() * 60);
  }
  grano(c, w, h, r, 26000, 0.13, 1.3);
  c.strokeStyle = 'rgba(15,15,15,0.35)';
  c.lineWidth = 1;
  for (let i = 0; i < 7; i++) {
    let x = r() * w;
    let y = r() * h;
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 8; k++) {
      x += (r() - 0.5) * 30;
      y += (r() - 0.5) * 30;
      c.lineTo(x, y);
    }
    c.stroke();
  }
});
/** Baldosa de acera de 40 cm (5 × 5 en 2 m) o adoquín. */
const texAcera = (color = '#B8B2A7', n = 5, adoquin = false) => lienzo(`ace${color}|${n}|${adoquin}`, 512, 512, (c, w, h) => {
  const r = azar(hs(color) + 29 + n);
  c.fillStyle = mezcla(color, '#000000', 0.32);
  c.fillRect(0, 0, w, h);
  const s = w / n;
  for (let j = 0; j < n * (adoquin ? 2 : 1); j++) {
    const fh = adoquin ? s / 2 : s;
    for (let i = -1; i < n; i++) {
      const x = i * s + (adoquin && j % 2 ? s / 2 : 0);
      c.fillStyle = variar(color, r, adoquin ? 0.16 : 0.06);
      const m = adoquin ? 3 : 2;
      c.beginPath();
      c.roundRect(x + m, j * fh + m, s - 2 * m, fh - 2 * m, adoquin ? 5 : 1);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.08)';
      c.fillRect(x + m, j * fh + m, s - 2 * m, 2);
    }
  }
  manchas(c, w, h, r, 14, 0.07);
  grano(c, w, h, r, 9000, 0.07, 1.3);
});
/** Césped con franjas de siega. 8 m. */
const texCesped = (color = '#6E8F4A') => lienzo(`ces${color}`, 512, 512, (c, w, h) => {
  const r = azar(hs(color) + 31);
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 8; i++) {
    c.fillStyle = i % 2 ? 'rgba(255,255,230,0.05)' : 'rgba(0,30,0,0.05)';
    c.fillRect((i * w) / 8, 0, w / 8, h);
  }
  manchas(c, w, h, r, 30, 0.1);
  for (let i = 0; i < 16000; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(160,190,90,${r() * 0.25})` : `rgba(30,60,20,${r() * 0.25})`;
    c.fillRect(r() * w, r() * h, 1, 2 + r() * 3);
  }
});
/** Agua: verde azulada con rizos claros. 8 m. */
const texAgua = (color = '#4D7C86') => lienzo(`agu${color}`, 512, 512, (c, w, h) => {
  const r = azar(hs(color) + 37);
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  manchas(c, w, h, r, 30, 0.1);
  for (let i = 0; i < 900; i++) {
    const x = r() * w;
    const y = r() * h;
    c.strokeStyle = r() < 0.6 ? `rgba(230,245,250,${0.06 + r() * 0.16})` : `rgba(10,30,40,${0.06 + r() * 0.12})`;
    c.lineWidth = 1 + r();
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + 6 + r() * 8, y - 2, x + 14 + r() * 16, y);
    c.stroke();
  }
});
/** Tarima o parqué de madera (lamas de 0,2 m, 2 m por tesela). */
const texMadera = (color: string) => lienzo(`mad${color}`, 512, 512, (c, w, h) => {
  const r = azar(hs(color) + 41);
  const n = 10;
  const s = h / n;
  for (let j = 0; j < n; j++) {
    let x = -r() * w * 0.5;
    while (x < w) {
      const l = w * (0.3 + r() * 0.5);
      c.fillStyle = variar(color, r, 0.12);
      c.fillRect(x, j * s, l, s);
      c.strokeStyle = 'rgba(0,0,0,0.06)';
      for (let k = 0; k < 5; k++) {
        c.beginPath();
        const y = j * s + r() * s;
        c.moveTo(x, y);
        c.bezierCurveTo(x + l * 0.3, y + (r() - 0.5) * 6, x + l * 0.6, y + (r() - 0.5) * 6, x + l, y);
        c.stroke();
      }
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.fillRect(x, j * s, 1.5, s);
      x += l;
    }
    c.fillStyle = 'rgba(0,0,0,0.28)';
    c.fillRect(0, j * s, w, 1.5);
  }
});
/** Azulejo o gres (cocina y baño): 0,2 m o 0,3 m. */
const texAzulejo = (color: string, n = 10, junta = '#DCDCD6') => lienzo(`azu${color}|${n}|${junta}`, 256, 256, (c, w, h) => {
  const r = azar(hs(color) + 43);
  c.fillStyle = junta;
  c.fillRect(0, 0, w, h);
  const s = w / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    c.fillStyle = variar(color, r, 0.04);
    c.fillRect(i * s + 1, j * s + 1, s - 2, s - 2);
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.fillRect(i * s + 1, j * s + 1, s - 2, 1);
  }
});
/** Lamas (persianas, contraventanas): una tesela por hoja (UV 0..1). */
const texLamas = (color: string, n = 24) => lienzo(`lam${color}|${n}`, 64, 256, (c, w, h) => {
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  const s = h / n;
  for (let j = 0; j < n; j++) {
    const g = c.createLinearGradient(0, j * s, 0, j * s + s);
    g.addColorStop(0, 'rgba(255,255,255,0.22)');
    g.addColorStop(0.7, 'rgba(0,0,0,0.04)');
    g.addColorStop(1, 'rgba(0,0,0,0.42)');
    c.fillStyle = g;
    c.fillRect(0, j * s, w, s);
  }
  c.strokeStyle = 'rgba(0,0,0,0.35)';
  c.lineWidth = 3;
  c.strokeRect(1.5, 1.5, w - 3, h - 3);
});
/** Vidrio de ventana (UV 0..1 por hueco): cielo arriba, interior oscuro abajo y un reflejo en diagonal. */
const texVidrio = () => lienzo('vidrio', 64, 128, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#B8CCD6');
  g.addColorStop(0.35, '#6F8A99');
  g.addColorStop(0.6, '#2F3F49');
  g.addColorStop(1, '#1A242B');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(255,255,255,0.16)';
  c.beginPath();
  c.moveTo(w * 0.15, 0);
  c.lineTo(w * 0.45, 0);
  c.lineTo(w * 0.05, h);
  c.lineTo(0, h);
  c.lineTo(0, h * 0.6);
  c.fill();
});

/** Material de tesela en metros: la geometría lleva UV en metros (uvMetros) y la textura repite cada `tu` × `tv` m. */
const matT = (clave: string, tex: () => THREE.Texture, tu: number, tv = tu, o: {rug?: number; metal?: number; relieve?: number;
  color?: string; doble?: boolean} = {}) => mat(`t${clave}|${tu}|${tv}|${JSON.stringify(o)}`, () => {
  const t = tex().clone();
  t.repeat.set(1 / tu, 1 / tv);
  t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({map: t, bumpMap: o.relieve ? t : null, bumpScale: o.relieve ?? 0, roughness: o.rug ?? 0.85,
    metalness: o.metal ?? 0, color: o.color ?? '#FFFFFF', vertexColors: true, side: o.doble ? THREE.DoubleSide : THREE.FrontSide});
});
const ladrillo = (color = '#9C5A3F', junta = '#CFC4B2') => matT(`lad${color}${junta}`, () => texLadrillo(color, junta), 1.8, 1.8, {relieve: 1.2});
const estuco = (color: string) => matT(`est${color}`, () => texEstuco(color), 4, 4, {rug: 0.9});
const silleria = (color: string, alto = 4) => matT(`sil${color}${alto}`, () => texSilleria(color), alto, alto, {relieve: 0.8});
const panelH = (color: string, w = 3.2, h = 2.8) => matT(`pan${color}`, () => texPanel(color), w, h, {relieve: 0.6});
const tablas = (color: string, vertical = false) => matT(`tab${color}${vertical}`, () => texTablas(color, vertical), 2, 2, {relieve: 1});
const tejas = (color = '#B25A35', curva = true) => matT(`tej${color}${curva}`, () => texTejas(color, 6, 10, curva), 2, 2, {relieve: 2, rug: 0.75});
const shingle = (color = '#5A5552') => matT(`shi${color}`, () => texShingle(color), 2, 2, {relieve: 1.5, rug: 0.9});
const zinc = (color = '#7E8A90') => matT(`zin${color}`, () => texZinc(color), 2, 2, {rug: 0.45, metal: 0.55});
const chapa = (color = '#9EA4A6', oxido = 0, doble = false) => matT(`cha${color}${oxido}${doble}`, () => texChapa(color, oxido), 1, 1,
  {relieve: 1.5, rug: 0.55, metal: 0.4, doble});
const asfalto = (color = '#4B4D50') => matT(`asf${color}`, () => texAsfalto(color), 8, 8, {rug: 0.92});
const acera = (color = '#B8B2A7') => matT(`ace${color}`, () => texAcera(color), 2, 2, {relieve: 0.8, rug: 0.9});
const adoquin = (color = '#8C8780') => matT(`ado${color}`, () => texAcera(color, 8, true), 2, 2, {relieve: 1.5, rug: 0.9});
const cesped = (color = '#6E8F4A') => matT(`ces${color}`, () => texCesped(color), 8, 8, {rug: 1});
const madera = (color = '#9A6B43', tile = 2) => matT(`mad${color}`, () => texMadera(color), tile, tile, {rug: 0.55});
const azulejo = (color: string, tile = 2, n = 10) => matT(`azu${color}${n}`, () => texAzulejo(color, n), tile, tile, {rug: 0.25});
const hormigonM = (color = '#A39F97') => matT(`hor${color}`, () => texEstuco(color), 6, 6, {rug: 0.95});
const agua = (color = '#4D7C86') => mat(`agua${color}`, () => {
  const t = texAgua(color).clone();
  t.repeat.set(1 / 8, 1 / 8);
  t.needsUpdate = true;
  return new THREE.MeshPhysicalMaterial({map: t, bumpMap: t, bumpScale: 1.2, roughness: 0.12, metalness: 0.15, clearcoat: 1,
    clearcoatRoughness: 0.08, vertexColors: true});
});
const lamas = (color: string) => mat(`lamas${color}`, () => new THREE.MeshStandardMaterial({map: texLamas(color), roughness: 0.7,
  vertexColors: true}));
/** Vidrio de fachada; las ventanas encendidas brillan de noche (luzNoche) y de día son como las demás. */
const vidrio = (encendido = false) => mat(`vid${encendido}`, () => {
  const m = new THREE.MeshPhysicalMaterial({map: texVidrio(), roughness: 0.05, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05,
    vertexColors: true, emissive: encendido ? '#FFC98A' : '#000000', emissiveIntensity: 0});
  if (encendido) {
    m.userData.luzDia = 0;
    m.userData.luzNoche = 1.15;
  }
  return m;
});

/** Texto o pictograma en un lienzo (rótulos, señales, matrículas). */
const rotulo = (texto: string, fondo: string, tinta: string, w = 512, h = 128, fuente = 'bold 78px Arial, Helvetica, sans-serif') =>
  lienzo(`rot${texto}|${fondo}|${tinta}|${w}|${h}|${fuente}`, w, h, (c) => {
    c.fillStyle = fondo;
    c.fillRect(0, 0, w, h);
    c.fillStyle = tinta;
    c.font = fuente;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(texto, w / 2, h / 2 + 4);
  });
const matRotulo = (texto: string, fondo: string, tinta: string, w = 512, h = 128, luzNoche = 0) => mat(`mr${texto}|${fondo}|${tinta}|${w}|${luzNoche}`, () => {
  const t = rotulo(texto, fondo, tinta, w, h);
  const m = new THREE.MeshStandardMaterial({map: t, roughness: 0.5, vertexColors: true, emissiveMap: luzNoche ? t : null,
    emissive: luzNoche ? '#FFFFFF' : '#000000', emissiveIntensity: 0});
  if (luzNoche) {
    m.userData.luzDia = 0.15;
    m.userData.luzNoche = luzNoche;
  }
  return m;
});
/** Placa plana (rótulo) en el plano x-z mirando a −y, con la textura entera (UV 0..1). */
const geoPlaca = (w: number, h: number) => memo(`pl${w}|${h}`, () => conAO(new THREE.PlaneGeometry(w, h).rotateX(Math.PI / 2)
  .translate(0, 0, h / 2), false));
const placa = (g: THREE.Object3D, m: THREE.Material, w: number, h: number, x: number, y: number, z: number, giro = 0) =>
  poner(g, geoPlaca(w, h), m, x, y, z, giro);

// ── Geometría en metros ────────────────────────────────────────────────────────────────────────────────────────────

/**
 * UV en metros por proyección cara a cara: en muros, u a lo largo de la cara y v = altura; en faldones, u paralela al
 * alero y v a lo largo de la pendiente (en metros reales de faldón). Conserva las normales que ya traiga la geometría.
 */
const uvMetros = (geo0: THREE.BufferGeometry) => {
  const geo = geo0.index ? geo0.toNonIndexed() : geo0;
  const p = geo.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  const e = new THREE.Vector3();
  for (let i = 0; i + 2 < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    n.subVectors(b, a).cross(e.subVectors(c, a));
    if (n.lengthSq() < 1e-12) continue;
    n.normalize();
    const hl = Math.hypot(n.x, n.y);
    for (let k = 0; k < 3; k++) {
      const v = k === 0 ? a : k === 1 ? b : c;
      let u: number;
      let w: number;
      if (hl < 0.05) {
        u = v.x;
        w = v.y;
      } else {
        const hx = -n.y / hl;
        const hy = n.x / hl;
        u = v.x * hx + v.y * hy;
        w = hl > 0.7 ? v.z / hl : -(v.x * n.x + v.y * n.y) / hl / Math.max(0.05, Math.abs(n.z));
      }
      uv[(i + k) * 2] = u;
      uv[(i + k) * 2 + 1] = w;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  return geo;
};

/** Caja con UV en metros (centro en x, y; base en z). */
const geoCajaM = (w: number, l: number, h: number) => memo(`cm${w}|${l}|${h}`, () => conAO(uvMetros(new THREE.BoxGeometry(w, l, h)
  .translate(0, 0, h / 2)), true, 0.68, Math.min(h, 8)));
const cajaM = (g: THREE.Object3D, m: THREE.Material | THREE.Material[], w: number, l: number, h: number, x: number, y: number, z: number,
  giro = 0) => poner(g, geoCajaM(w, l, h), m, x, y, z, giro);

/** Forma (x, z) extruida hacia +y: cara exterior en y = 0 mirando a −y, interior en y = fondo. */
const extruirXZ = (s: THREE.Shape, fondo: number, bisel = 0, curvas = 12) => {
  const geo = new THREE.ExtrudeGeometry(s, {depth: fondo, bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel,
    bevelSegments: 2, curveSegments: curvas});
  return geo.rotateX(Math.PI / 2).translate(0, fondo, 0);
};
/** Forma (y, z) extruida a lo ancho (x), centrada en x: perfiles de tejado, de carrocería, de escalón. */
const extruirYZ = (s: THREE.Shape, ancho: number, bisel = 0, curvas = 12) => {
  const fondo = Math.max(0.005, ancho - 2 * bisel);
  const geo = new THREE.ExtrudeGeometry(s, {depth: fondo, bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel * 0.8,
    bevelSegments: 3, curveSegments: curvas});
  geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)).translate(-fondo / 2, 0, 0);
  return geo;
};
/** Planta (x, y) extruida en altura desde z = 0 (aceras, isletas, losas con forma). Grupos: 0 tapas, 1 cantos. */
const extruirPlanta = (s: THREE.Shape, alto: number, bisel = 0, curvas = 24) => new THREE.ExtrudeGeometry(s, {depth: alto,
  bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel, bevelSegments: 2, curveSegments: curvas})
  .translate(0, 0, bisel > 0 ? bisel : 0);
const forma = (pts: [number, number][]) => new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));

/**
 * Perfil lateral (y, z) extruido a lo ancho (x), con bisel y normales suavizadas en los cantos: carrocerías,
 * capós, bancos, escalones. Polvo en la base (color de vértice) hasta `limpio` m.
 */
const perfil = (clave: string, puntos: [number, number][], ancho: number, bisel = 0.05, limpio = 0.6) => memo(`pf${clave}`, () => {
  const geo = toCreasedNormals(extruirYZ(forma(puntos), ancho, bisel, 16), 0.6);
  return conAO(geo, true, 0.7, limpio);
});

/** Contorno de un hueco (rectángulo o arco de medio punto) en el plano (x, z) del muro, con base en z. */
const contorno = (x: number, z: number, w: number, h: number, arco = false, path: THREE.Path = new THREE.Path()) => {
  const r = w / 2;
  path.moveTo(x - r, z);
  path.lineTo(x + r, z);
  if (arco && h > r) {
    path.lineTo(x + r, z + h - r);
    path.absarc(x, z + h - r, r, 0, Math.PI, false);
  } else {
    path.lineTo(x + r, z + h);
    path.lineTo(x - r, z + h);
  }
  path.lineTo(x - r, z);
  return path;
};

type Hueco = {x: number; z: number; w: number; h: number; arco?: boolean};

/** Paño de muro con huecos reales (derrame visible) y, si `pico` > 0, hastial triangular encima. */
const geoMuro = (ancho: number, alto: number, grosor: number, huecos: Hueco[], pico = 0) =>
  memo(`mu${ancho}|${alto}|${grosor}|${pico}|${huecos.map((h) => `${h.x.toFixed(2)},${h.z.toFixed(2)},${h.w},${h.h},${h.arco ? 1 : 0}`).join(';')}`, () => {
    const pts: [number, number][] = [[-ancho / 2, 0], [ancho / 2, 0], [ancho / 2, alto]];
    if (pico > 0) pts.push([0, alto + pico]);
    pts.push([-ancho / 2, alto]);
    const s = forma(pts);
    for (const h of huecos) s.holes.push(contorno(h.x, h.z, h.w, h.h, h.arco));
    return conAO(uvMetros(extruirXZ(s, grosor)), true, 0.7, Math.min(alto, 6));
  });
/** Muro con huecos: (x, y) es el centro de la base de la cara exterior; giro 0 = la cara exterior mira a −y. */
const pared = (g: THREE.Object3D, m: THREE.Material | THREE.Material[], ancho: number, alto: number, grosor: number, x: number, y: number,
  z: number, giro = 0, huecos: Hueco[] = [], pico = 0) => poner(g, geoMuro(ancho, alto, grosor, huecos, pico), m, x, y, z, giro);
/** Punto local de un muro (xl a lo ancho, yl hacia dentro) en coordenadas de la pieza. */
const enMuro = (x: number, y: number, giro: number, xl: number, yl: number): [number, number] =>
  [x + Math.cos(giro) * xl - Math.sin(giro) * yl, y + Math.sin(giro) * xl + Math.cos(giro) * yl];

/** Rejilla regular de huecos: `cols` por planta, centrados, con alféizar a `alf` m del suelo de cada planta. */
const rejillaHuecos = (ancho: number, plantas: number, hp: number, cols: number, w: number, h: number, alf = 0.9, z0 = 0,
  arco = false, saltar?: (i: number, j: number) => boolean) => {
  const out: Hueco[] = [];
  const paso = ancho / cols;
  for (let j = 0; j < plantas; j++) for (let i = 0; i < cols; i++) {
    if (saltar?.(i, j)) continue;
    out.push({x: -ancho / 2 + paso * (i + 0.5), z: z0 + j * hp + alf, w, h, arco});
  }
  return out;
};

// ── Ventanas (instanciadas por tamaño) ─────────────────────────────────────────────────────────────────────────────

type EstiloVentana = {
  /** Color del marco (carpintería). */
  marco?: string;
  /** Contraventanas abiertas a los lados, persiana enrollable a medio bajar o estor claro tras el vidrio. */
  hojas?: 'contraventanas' | 'enrollable' | 'estor' | null;
  colorHojas?: string;
  /** Alféizar (null: sin alféizar). */
  alfeizar?: string | null;
  /** Montante y travesaño (ventana de dos hojas con montante). */
  cruz?: boolean;
  /** Profundidad del marco dentro del derrame. */
  fondo?: number;
  /** Fracción de ventanas encendidas de noche. */
  luces?: number;
  /** Barandilla de forja delante (balcón francés). */
  forja?: boolean;
};

/**
 * Recolector de ventanas de una pieza: se añaden en coordenadas de la pieza (base del hueco en la cara exterior del
 * muro) y `fin()` crea una malla instanciada por tamaño y parte (marco, vidrio, alféizar, hojas).
 */
const ventanas = (g: THREE.Object3D, e: EstiloVentana = {}, semilla = 1) => {
  const grupos = new Map<string, {w: number; h: number; arco: boolean; lugares: number[][]}>();
  const V = {
    add(x: number, y: number, z: number, giro: number, w: number, h: number, arco = false) {
      const k = `${w}|${h}|${arco}`;
      let gr = grupos.get(k);
      if (!gr) grupos.set(k, gr = {w, h, arco, lugares: []});
      gr.lugares.push([x, y, z, giro]);
    },
    /** Pone una ventana en cada hueco de un muro colocado en (x, y, z, giro). */
    muro(x: number, y: number, z: number, giro: number, huecos: Hueco[]) {
      for (const h of huecos) {
        const [px, py] = enMuro(x, y, giro, h.x, 0);
        V.add(px, py, z + h.z, giro, h.w, h.h, h.arco);
      }
    },
    fin() {
      const r = azar(semilla);
      const fondo = e.fondo ?? 0.1;
      const f = 0.06;
      const mMarco = std(e.marco ?? '#EEEAE2', 0.5, 0.05);
      for (const {w, h, arco, lugares} of grupos.values()) {
        const marco = memo(`vm${w}|${h}|${arco}|${fondo}|${e.cruz}`, () => {
          const s = new THREE.Shape(contorno(0, 0, w, h, arco).getPoints(12));
          s.holes.push(contorno(0, f, w - 2 * f, h - 2 * f, arco));
          const partes: THREE.BufferGeometry[] = [extruirXZ(s, 0.07).translate(0, fondo, 0)];
          if (e.cruz) {
            const zt = arco ? h - w / 2 : h * 0.7;
            if (w > 0.75) partes.push(new THREE.BoxGeometry(0.05, 0.06, zt - f).translate(0, fondo + 0.035, f + (zt - f) / 2).toNonIndexed());
            partes.push(new THREE.BoxGeometry(w - 2 * f, 0.06, 0.05).translate(0, fondo + 0.035, zt).toNonIndexed());
          }
          for (const p of partes) p.deleteAttribute('uv');
          return conAO(mergeGeometries(partes)!, false);
        });
        const geoV = memo(`vv${w}|${h}|${arco}|${fondo}`, () => {
          const s = new THREE.Shape(contorno(0, f, w - 2 * f, h - 2 * f, arco).getPoints(12));
          const gv = new THREE.ShapeGeometry(s, 12);
          const uv = gv.getAttribute('uv');
          const p = gv.getAttribute('position');
          for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + w / 2) / w, p.getY(i) / h);
          return conAO(gv.rotateX(Math.PI / 2).translate(0, fondo + 0.04, 0), false);
        });
        const enc: number[][] = [];
        const apa: number[][] = [];
        for (const l of lugares) (r() < (e.luces ?? 0.35) ? enc : apa).push(l);
        repetir(g, marco, mMarco, lugares);
        repetir(g, geoV, vidrio(false), apa);
        repetir(g, geoV, vidrio(true), enc);
        if (e.alfeizar !== null) {
          repetir(g, memo(`va${w}`, () => conAO(new THREE.BoxGeometry(w + 0.14, 0.24, 0.06).translate(0, -0.02, -0.03), true, 0.8, 0.06)),
            std(e.alfeizar ?? '#D9D3C6', 0.7), lugares);
        }
        if (e.hojas === 'contraventanas') {
          const hoja = memo(`vc${w}|${h}`, () => {
            const a = new THREE.BoxGeometry(w / 2 + 0.02, 0.04, h - 0.02).translate(-(w * 0.75 + 0.04), -0.04, h / 2).toNonIndexed();
            const b = new THREE.BoxGeometry(w / 2 + 0.02, 0.04, h - 0.02).translate(w * 0.75 + 0.04, -0.04, h / 2).toNonIndexed();
            return conAO(mergeGeometries([a, b])!, false);
          });
          repetir(g, hoja, lamas(e.colorHojas ?? '#3F6B4A'), lugares);
        } else if (e.hojas === 'enrollable' || e.hojas === 'estor') {
          // Bajada de 1 m de alto anclada arriba: cada ventana la escala a su fracción.
          const persiana = memo(`vp${w}|${h}|${arco}|${e.hojas}`, () => conAO(new THREE.PlaneGeometry(w - 2 * f - 0.01, 1)
            .rotateX(Math.PI / 2).translate(0, fondo + (e.hojas === 'estor' ? 0.035 : -0.02), -0.5), false));
          const zs = lugares.map(() => (r() < 0.25 ? 0.05 : 0.15 + r() * 0.65) * (h - 2 * f - (arco ? w / 2 : 0)));
          repetir(g, persiana, e.hojas === 'estor' ? std(e.colorHojas ?? '#EDE6D8', 0.9) : lamas(e.colorHojas ?? '#D9CDB5'),
            lugares.map(([x, y, z, gi]) => [x, y, z + h - f - (arco ? w / 2 : 0), gi]), undefined, (i) => [1, 1, zs[i]]);
        }
        if (e.forja) {
          const reja = memo(`vf${w}`, () => {
            const partes: THREE.BufferGeometry[] = [new THREE.BoxGeometry(w + 0.1, 0.04, 0.04).translate(0, -0.12, 1.0).toNonIndexed(),
              new THREE.BoxGeometry(w + 0.1, 0.03, 0.03).translate(0, -0.12, 0.08).toNonIndexed()];
            for (let k = 0; k <= Math.round(w / 0.11); k++) {
              partes.push(new THREE.CylinderGeometry(0.008, 0.008, 0.92, 4).rotateX(Math.PI / 2).translate(-w / 2 + k * 0.11, -0.12, 0.54)
                .toNonIndexed());
            }
            for (const p of partes) p.deleteAttribute('uv');
            return conAO(mergeGeometries(partes)!, false);
          });
          repetir(g, reja, std('#1D1F21', 0.45, 0.6), lugares);
        }
      }
    },
  };
  return V;
};

// ── Puertas ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Marco en U invertida (sin travesaño abajo) de un hueco de ancho w, alto h y listón f. */
const formaU = (w: number, h: number, f: number, arco = false) => {
  const limpia = (pts: THREE.Vector2[]) => pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > 1e-4);
  const ext = limpia(contorno(0, 0, w, h, arco).getPoints(12)).slice(1);
  const int = limpia(contorno(0, 0, w - 2 * f, h - f, arco).getPoints(12)).slice(1).reverse();
  return new THREE.Shape([...ext, ...int]);
};

type EstiloPuerta = 'paneles' | 'vidriera' | 'garaje' | 'tienda' | 'corredera' | 'arco' | 'doble';

/**
 * Puerta en un hueco (x, y = base en la cara exterior del muro; giro como el muro): marco, hoja con cuarterones en
 * relieve, manilla de palanca con roseta, escalón de umbral. Garaje: puerta seccional con paneles; tienda: vidrio.
 */
const puerta = (g: THREE.Object3D, x: number, y: number, z: number, giro: number, w: number, h: number, color = '#5B2E22',
  estilo: EstiloPuerta = 'paneles', fondo = 0.12, umbral = true) => {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  p.rotation.z = giro;
  g.add(p);
  const marco = std(estilo === 'tienda' ? '#3A3D40' : '#EAE6DE', 0.5, estilo === 'tienda' ? 0.6 : 0);
  const hoja = estilo === 'garaje' ? mat(`garaje${color}`, () => new THREE.MeshStandardMaterial({map: texLamas(color, 4),
    roughness: 0.5, metalness: 0.2, vertexColors: true})) : pintura(color, 0.05);
  const arco = estilo === 'arco';
  const f = 0.07;
  poner(p, memo(`pm${w}|${h}|${arco}`, () => conAO(extruirXZ(formaU(w, h, f, arco), 0.08), false)), marco, 0, fondo - 0.02, 0);
  const wi = w - 2 * f;
  const hi = h - f;
  if (estilo === 'tienda' || estilo === 'corredera') {
    caja(p, marco, wi, 0.06, 0.12, 0, fondo + 0.03, 0);
    caja(p, marco, wi, 0.06, 0.1, 0, fondo + 0.03, hi - 0.1);
    caja(p, marco, 0.06, 0.06, hi, 0, fondo + 0.03, 0);
    poner(p, memo(`pv${wi}|${hi}`, () => conAO(new THREE.PlaneGeometry(wi, hi).rotateX(Math.PI / 2).translate(0, 0, hi / 2), false)),
      vidrio(true), 0, fondo + 0.05, 0);
    for (const s2 of [-1, 1]) caja(p, cromo(), 0.03, 0.05, 0.7, s2 * 0.08, fondo - 0.01, 0.75);
  } else if (estilo === 'garaje') {
    poner(p, memo(`pg${wi}|${hi}`, () => conAO(new THREE.BoxGeometry(wi, 0.05, hi).translate(0, 0, hi / 2), false)), hoja, 0, fondo + 0.04, 0);
  } else {
    const hojas = estilo === 'doble' || w > 1.5 ? 2 : 1;
    const wh = wi / hojas;
    for (let k = 0; k < hojas; k++) {
      const cx = -wi / 2 + wh * (k + 0.5);
      const top = arco ? hi - wi / 2 : hi;
      cajaR(p, hoja, wh - 0.01, 0.05, top, cx, fondo + 0.02, 0, 0, 0.3);
      if (arco) {
        // Medio punto de la hoja (abanico de vidrio).
        poner(p, memo(`pa${wi}`, () => conAO(new THREE.CircleGeometry(wi / 2, 20, 0, Math.PI).rotateX(Math.PI / 2), false)),
          vidrio(true), 0, fondo + 0.04, top);
      }
      // Cuarterones: dos altos arriba y dos bajos, en relieve (o vidriera arriba).
      const cw = (wh - 0.24) / 2;
      for (const [zz, hh, vid] of [[0.15, top * 0.36, false], [top * 0.56, top * 0.36, estilo === 'vidriera']] as [number, number, boolean][]) {
        for (const sx of [-1, 1]) {
          const px = cx + sx * (cw / 2 + 0.04);
          if (vid) caja(p, vidrio(true), cw, 0.02, hh, px, fondo - 0.01, zz);
          else cajaR(p, hoja, cw, 0.03, hh, px, fondo - 0.01, zz, 0, 0.25);
        }
      }
      // Manilla de palanca con roseta y bocallave, en el lado de apertura.
      const mx = cx + (hojas === 2 ? (k === 0 ? 1 : -1) : 1) * (wh / 2 - 0.09);
      poner(p, geoCilY(0.03, 0.02, 14), std('#B79A5B', 0.25, 0.9), mx, fondo - 0.01, 1.02);
      barra(p, std('#B79A5B', 0.25, 0.9), v3(mx, fondo - 0.06, 1.02), v3(mx - Math.sign(mx - cx) * 0.12, fondo - 0.06, 1.02), 0.009, 8);
      poner(p, geoCilY(0.014, 0.05, 8), std('#B79A5B', 0.25, 0.9), mx, fondo - 0.035, 1.02);
      caja(p, std('#2A2420', 0.6), 0.014, 0.01, 0.03, mx, fondo - 0.02, 0.92);
    }
  }
  if (umbral) caja(p, std('#A9A39A', 0.8), w + 0.2, 0.4, 0.12, 0, -0.1, -0.12);
  return p;
};

// ── Cubiertas ────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Tronco de pirámide de base w1 × l1 (z = 0) y techo w2 × l2 (z = h), centrado. Con l2 = 0 y w2 = w1 − l1 es una
 * cubierta a cuatro aguas; con w2 = l2 = 0, un pabellón; con w2, l2 > 0, una mansarda o un pretil inclinado.
 */
const geoTronco = (w1: number, l1: number, w2: number, l2: number, h: number) => memo(`tc${w1}|${l1}|${w2}|${l2}|${h}`, () => {
  const b = [[-w1 / 2, -l1 / 2, 0], [w1 / 2, -l1 / 2, 0], [w1 / 2, l1 / 2, 0], [-w1 / 2, l1 / 2, 0]];
  const t = [[-w2 / 2, -l2 / 2, h], [w2 / 2, -l2 / 2, h], [w2 / 2, l2 / 2, h], [-w2 / 2, l2 / 2, h]];
  const tri: number[] = [];
  const area = (a: number[], b2: number[], c: number[]) => new THREE.Vector3(b2[0] - a[0], b2[1] - a[1], b2[2] - a[2])
    .cross(new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).lengthSq();
  const t3 = (a: number[], b2: number[], c: number[]) => {
    if (area(a, b2, c) > 1e-10) tri.push(...a, ...b2, ...c);
  };
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    t3(b[i], b[j], t[j]);
    t3(b[i], t[j], t[i]);
  }
  t3(t[0], t[1], t[2]);
  t3(t[0], t[2], t[3]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
  geo.computeVertexNormals();
  return conAO(uvMetros(geo), true, 0.75, h);
});

/**
 * Cubierta a dos aguas con canto (vertiente de `grueso` m): perfil en V invertida extruido a lo largo de la cumbrera
 * (eje x). Deja ver el hastial del muro bajo el vuelo, como una cubierta real.
 */
const geoDosAguas = (largo: number, ancho: number, h: number, grueso = 0.22) => memo(`da${largo}|${ancho}|${h}|${grueso}`, () => {
  const a = ancho / 2;
  const d = grueso * Math.hypot(a, h) / a;
  const s = forma([[-a, 0], [0, h], [a, 0], [a, -grueso * 0.6], [0, h - d], [-a, -grueso * 0.6]]);
  const geo = extruirYZ(s, largo);
  return conAO(uvMetros(geo), true, 0.75, h);
});

type TipoTejado = 'dos' | 'cuatro' | 'pabellon' | 'plano' | 'mansarda';

/**
 * Tejado sobre una planta w × l (cumbrera a lo largo de x) apoyado en z: vuelo `alero` por todos los lados. 'dos'
 * deja hastiales en x = ±w/2 (pónganse con pared(…, pico)); 'cuatro' y 'pabellon' cierran solos; 'mansarda' es el
 * faldón casi vertical de París (Lutecia y zinc) con terraza superior.
 */
const tejado = (g: THREE.Object3D, m: THREE.Material, tipo: TipoTejado, w: number, l: number, h: number, alero: number, x: number,
  y: number, z: number, giro = 0, mAlero?: THREE.Material) => {
  const w1 = w + 2 * alero;
  const l1 = l + 2 * alero;
  // Alero más bajo que la coronación del muro, en la prolongación del faldón.
  const sv = alero / (Math.min(w1, l1) / 2);
  const zb = tipo === 'plano' || tipo === 'mansarda' ? z : z - (h * sv) / (1 - sv);
  if (tipo === 'dos') {
    poner(g, geoDosAguas(w1, l1, h + (z - zb)), m, x, y, zb, giro);
  } else if (tipo === 'cuatro') {
    const ws = Math.max(0, w1 - l1);
    const ls = Math.max(0, l1 - w1);
    poner(g, geoTronco(w1, l1, ws, ls, h + (z - zb)), m, x, y, zb, giro);
  } else if (tipo === 'pabellon') {
    poner(g, geoTronco(w1, l1, 0, 0, h + (z - zb)), m, x, y, zb, giro);
  } else if (tipo === 'mansarda') {
    poner(g, geoTronco(w1, l1, w1 - h * 0.7, l1 - h * 0.7, h), m, x, y, z, giro);
  } else {
    caja(g, m, w1, l1, h, x, y, z, giro);
  }
  if (mAlero && tipo !== 'plano') caja(g, mAlero, w1, l1, 0.16, x, y, zb - 0.16, giro);
};

/**
 * Tejado oriental (China, Japón, Corea): faldones cóncavos —empinados junto a la cumbrera y casi planos en el alero—
 * con las esquinas levantadas. Rejilla paramétrica de anillos rectangulares entre la cumbrera (wr × lr) y el alero.
 */
const geoTejadoOriental = (w1: number, l1: number, wr: number, lr: number, h: number, levante = 0.6) =>
  memo(`to${w1}|${l1}|${wr}|${lr}|${h}|${levante}`, () => {
    const anillos = 10;
    const n = 12;
    const pos: number[] = [];
    const idx: number[] = [];
    const por = 4 * n;
    for (let k = 0; k <= anillos; k++) {
      const t = k / anillos;
      const w = wr + (w1 - wr) * t;
      const l = lr + (l1 - lr) * t;
      const z = h * Math.pow(1 - t, 1.7);
      for (let lado = 0; lado < 4; lado++) for (let i = 0; i < n; i++) {
        const s = i / n;
        // Recorrido del rectángulo: de esquina a esquina en sentido antihorario.
        const [ax, ay, bx, by] = lado === 0 ? [-w / 2, -l / 2, w / 2, -l / 2] : lado === 1 ? [w / 2, -l / 2, w / 2, l / 2]
          : lado === 2 ? [w / 2, l / 2, -w / 2, l / 2] : [-w / 2, l / 2, -w / 2, -l / 2];
        const px = ax + (bx - ax) * s;
        const py = ay + (by - ay) * s;
        // Levante de esquina: crece hacia el alero y hacia la esquina.
        const esquina = Math.pow((Math.abs(px) / (w / 2 || 1)) * (Math.abs(py) / (l / 2 || 1)), 3);
        pos.push(px, py, z + levante * Math.pow(t, 2.5) * esquina);
      }
    }
    for (let k = 0; k < anillos; k++) for (let i = 0; i < por; i++) {
      const a = k * por + i;
      const b = k * por + ((i + 1) % por);
      const c = (k + 1) * por + i;
      const d = (k + 1) * por + ((i + 1) % por);
      idx.push(a, c, b, b, c, d);
    }
    // Cierre de la cumbrera.
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return conAO(uvMetros(geo), true, 0.7, h);
  });

/** Chimenea de ladrillo con remate y dos conductos. */
const chimenea = (g: THREE.Object3D, m: THREE.Material, x: number, y: number, z: number, alto = 1.6, w = 0.7, l = 0.5) => {
  cajaM(g, m, w, l, alto, x, y, z);
  caja(g, std('#8F8A82', 0.8), w + 0.1, l + 0.1, 0.1, x, y, z + alto);
  for (const s of [-1, 1]) cilindro(g, std('#9A5E46', 0.8), 0.08, 0.07, 0.3, x + s * w * 0.22, y, z + alto + 0.1, 10);
};

/** Barandilla de barrotes entre dos puntos (balcones, puentes, escaleras). */
const barandilla = (g: THREE.Object3D, m: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, alto = 1.0, paso = 0.12, r = 0.012) => {
  const d = new THREE.Vector3().subVectors(b, a);
  const n = Math.max(1, Math.round(d.length() / paso));
  barra(g, m, a.clone().setZ(a.z + alto), b.clone().setZ(b.z + alto), r * 2.2, 8);
  barra(g, m, a.clone().setZ(a.z + 0.1), b.clone().setZ(b.z + 0.1), r * 1.5, 6);
  const lug: number[][] = [];
  for (let i = 0; i <= n; i++) {
    const p = a.clone().addScaledVector(d, i / n);
    lug.push([p.x, p.y, p.z]);
  }
  repetir(g, memo(`bar${alto}|${r}`, () => conAO(new THREE.CylinderGeometry(r, r, alto, 5).rotateX(Math.PI / 2).translate(0, 0, alto / 2), false)),
    m, lug);
};

/** Balcón: losa con canto, ménsulas y barandilla (forja, vidrio u obra). Base en la cara del muro (x, y), vuela hacia −y local. */
const balcon = (g: THREE.Object3D, x: number, y: number, z: number, giro: number, w: number, vuelo: number,
  tipo: 'forja' | 'vidrio' | 'obra' | 'barrotes', mLosa: THREE.Material, mBar?: THREE.Material) => {
  const b = new THREE.Group();
  b.position.set(x, y, z);
  b.rotation.z = giro;
  g.add(b);
  cajaM(b, mLosa, w, vuelo, 0.16, 0, -vuelo / 2, -0.16);
  if (tipo === 'obra') {
    cajaM(b, mLosa, w, 0.12, 1.0, 0, -vuelo + 0.06, 0);
    for (const s of [-1, 1]) cajaM(b, mLosa, 0.12, vuelo - 0.12, 1.0, s * (w / 2 - 0.06), -vuelo / 2 + 0.06, 0);
  } else if (tipo === 'vidrio') {
    caja(b, mat('vidrioBalcon', () => new THREE.MeshPhysicalMaterial({color: '#9FB7C1', roughness: 0.05, metalness: 0.1,
      transparent: true, opacity: 0.45, vertexColors: true})), w - 0.04, 0.02, 1.0, 0, -vuelo + 0.03, 0);
    caja(b, cromo(), w, 0.05, 0.05, 0, -vuelo + 0.03, 1.0);
  } else {
    const m = mBar ?? std('#1D1F21', 0.45, 0.6);
    const ax = -w / 2 + 0.03;
    const bx = w / 2 - 0.03;
    const yv = -vuelo + 0.03;
    barandilla(b, m, v3(ax, yv, 0), v3(bx, yv, 0), 1.0, tipo === 'forja' ? 0.1 : 0.12);
    barandilla(b, m, v3(ax, -0.02, 0), v3(ax, yv, 0), 1.0);
    barandilla(b, m, v3(bx, -0.02, 0), v3(bx, yv, 0), 1.0);
    if (tipo === 'forja') {
      // Volutas de forja: anillos entre barrotes (balcones de París).
      const lug: number[][] = [];
      for (let xx = ax + 0.15; xx < bx - 0.1; xx += 0.3) lug.push([xx, yv, 0.55]);
      repetir(b, memo('voluta', () => conAO(new THREE.TorusGeometry(0.1, 0.01, 4, 16).rotateX(Math.PI / 2), false)), m, lug);
    }
  }
  return b;
};

// ── Piezas comunes: losas, cintas, alcorques ─────────────────────────────────────────────────────────────────────

/** Losa con planta poligonal (x, y), de `alto` m desde z, con UV en metros (aceras, isletas, céspedes, láminas de agua). */
const losa = (g: THREE.Object3D, clave: string, m: THREE.Material | THREE.Material[], pts: [number, number][] | THREE.Shape, alto: number,
  z = 0, x = 0, y = 0, giro = 0) => poner(g, memo(`lo${clave}|${alto}`, () => conAO(uvMetros(extruirPlanta(Array.isArray(pts) ? forma(pts) : pts,
  alto)), true, 0.8, Math.max(alto, 0.3))), m, x, y, z, giro);

/** Rectángulo de esquinas redondeadas (planta) centrado en (cx, cy). */
const rectR = (w: number, l: number, r: number, cx = 0, cy = 0) => {
  const s = new THREE.Shape();
  const x0 = cx - w / 2;
  const y0 = cy - l / 2;
  s.moveTo(x0 + r, y0);
  s.lineTo(x0 + w - r, y0);
  s.absarc(x0 + w - r, y0 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x0 + w, y0 + l - r);
  s.absarc(x0 + w - r, y0 + l - r, r, 0, Math.PI / 2, false);
  s.lineTo(x0 + r, y0 + l);
  s.absarc(x0 + r, y0 + l - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, y0 + r);
  s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
};

/** Círculo (planta) como forma, con agujero opcional (anillos: isletas, gradas, fuentes). */
const anillo = (r1: number, r0 = 0, lados = 64) => {
  const s = new THREE.Shape();
  s.absarc(0, 0, r1, 0, Math.PI * 2, false);
  if (r0 > 0) {
    const h = new THREE.Path();
    h.absarc(0, 0, r0, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  s.autoClose = true;
  void lados;
  return s;
};

/**
 * Cinta a lo largo de una polilínea 3D (rampas, tableros curvos, caminos): tablero con canto de `grueso`. Devuelve
 * la cara superior (UV en metros: u a lo largo, v a lo ancho) y el canto; si `hastaSuelo`, el canto baja hasta z = 0
 * (rampa sobre muro de contención).
 */
const geoCinta = (clave: string, pts: [number, number, number][], ancho: number, grueso = 0.4, hastaSuelo = false, pasos = 6) =>
  [memo(`ciT${clave}`, () => cinta(pts, ancho, grueso, hastaSuelo, pasos, true)), memo(`ciC${clave}`, () => cinta(pts, ancho, grueso, hastaSuelo, pasos, false))];
const cinta = (pts0: [number, number, number][], ancho: number, grueso: number, hastaSuelo: boolean, pasos: number, arriba: boolean) => {
  // Suaviza la polilínea con una curva Catmull-Rom.
  const curva = new THREE.CatmullRomCurve3(pts0.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal');
  const n = Math.max(2, Math.round(curva.getLength() / pasos * 3));
  const ps = curva.getSpacedPoints(n);
  const pos: number[] = [];
  const uv: number[] = [];
  let s = 0;
  const L: THREE.Vector3[] = [];
  const R: THREE.Vector3[] = [];
  const S: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = ps[Math.max(0, i - 1)];
    const b = ps[Math.min(n, i + 1)];
    const t = new THREE.Vector2(b.x - a.x, b.y - a.y).normalize();
    const nx = -t.y;
    const ny = t.x;
    if (i > 0) s += ps[i].distanceTo(ps[i - 1]);
    S.push(s);
    L.push(new THREE.Vector3(ps[i].x + nx * ancho / 2, ps[i].y + ny * ancho / 2, ps[i].z));
    R.push(new THREE.Vector3(ps[i].x - nx * ancho / 2, ps[i].y - ny * ancho / 2, ps[i].z));
  }
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, ua: number[], ub: number[], uc: number[], ud: number[]) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
    uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud);
  };
  const baja = (v: THREE.Vector3) => new THREE.Vector3(v.x, v.y, hastaSuelo ? 0 : v.z - grueso);
  for (let i = 0; i < n; i++) {
    if (arriba) {
      quad(R[i], R[i + 1], L[i + 1], L[i], [S[i], 0], [S[i + 1], 0], [S[i + 1], ancho], [S[i], ancho]);
    } else {
      // Cantos izquierdo y derecho, y la cara inferior (si no baja al suelo).
      const zl = L[i].z - baja(L[i]).z;
      const zl1 = L[i + 1].z - baja(L[i + 1]).z;
      quad(baja(L[i]), L[i], L[i + 1], baja(L[i + 1]), [S[i], 0], [S[i], zl], [S[i + 1], zl1], [S[i + 1], 0]);
      quad(baja(R[i + 1]), R[i + 1], R[i], baja(R[i]), [S[i + 1], 0], [S[i + 1], zl1], [S[i], zl], [S[i], 0]);
      quad(baja(L[i]), baja(L[i + 1]), baja(R[i + 1]), baja(R[i]), [S[i], 0], [S[i + 1], 0], [S[i + 1], ancho], [S[i], ancho]);
    }
  }
  if (!arriba) {
    for (const [i, sg] of [[0, 1], [n, -1]] as [number, number][]) {
      const [a, b] = sg > 0 ? [L[i], R[i]] : [R[i], L[i]];
      quad(baja(a), baja(b), b, a, [0, 0], [ancho, 0], [ancho, 1], [0, 1]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return conAO(geo, !arriba, 0.75, 4);
};
/** Puntos a lo largo de una polilínea suavizada cada `paso` m, con su rumbo: [x, y, z, giro]. */
const aLoLargo = (pts0: [number, number, number][], paso: number, desfase = 0) => {
  const curva = new THREE.CatmullRomCurve3(pts0.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal');
  const L = curva.getLength();
  const out: [number, number, number, number][] = [];
  for (let s = desfase; s <= L; s += paso) {
    const u = s / L;
    const p = curva.getPointAt(u);
    const t = curva.getTangentAt(u);
    out.push([p.x, p.y, p.z, Math.atan2(t.y, t.x) - Math.PI / 2]);
  }
  return out;
};

// ── Vegetación ────────────────────────────────────────────────────────────────────────────────────────────────────

type Especie = 'platano' | 'tilo' | 'pino' | 'cipres' | 'palmera' | 'cerezo' | 'arbusto' | 'olivo';

/** Bola de copa: icosaedro deformado con ruido de baja frecuencia y color con motas (luz arriba, sombra abajo). */
const bolaCopa = (r: number, sx: number, sy: number, sz: number, cx: number, cy: number, cz: number, color: string, semilla: number) => {
  const geo = new THREE.IcosahedronGeometry(r, 3);
  const p = geo.getAttribute('position');
  const al = azar(semilla);
  const f1 = al() * 6;
  const f2 = al() * 6;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 1 + 0.16 * Math.sin(x / r * 3.1 + f1) * Math.cos(y / r * 2.7 + f2) + 0.08 * Math.sin(z / r * 5 + f1);
    p.setXYZ(i, cx + x * k * sx, cy + y * k * sy, cz + z * k * sz);
  }
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  const lisa = mergeVertices(geo, 1e-4);
  lisa.computeVertexNormals();
  return colorCopa(lisa.toNonIndexed(), r, sz, cz, color, f1, f2);
};
const colorCopa = (geo: THREE.BufferGeometry, r: number, sz: number, cz: number, color: string, f1: number, f2: number) => {
  const p = geo.getAttribute('position');
  const base = new THREE.Color(color);
  const c = new Float32Array(p.count * 3);
  const sombra = new THREE.Color(color).multiplyScalar(0.5);
  const claro = new THREE.Color(color).lerp(new THREE.Color('#F4F0C8'), 0.18);
  const k = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    // Oscurece hacia abajo y hacia dentro; motas de hojas por ruido en el espacio (suave, sin facetas).
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const t = THREE.MathUtils.clamp((z - (cz - r * sz)) / (2 * r * sz), 0, 1);
    const ruido = Math.sin(x * 2.3 + f1) * Math.sin(y * 2.9 + f2) * Math.sin(z * 2.6 + f1 * 0.5);
    k.copy(sombra).lerp(base, 0.3 + 0.7 * t);
    if (ruido > 0.25) k.lerp(claro, (ruido - 0.25) * 0.8);
    k.multiplyScalar(0.92 + 0.12 * Math.sin(x * 7.1 + y * 5.3 + z * 6.7));
    c.set([k.r, k.g, k.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  geo.deleteAttribute('uv');
  return geo;
};
/** Tronco (cono truncado) teñido, con color de vértice. */
const tronco = (r0: number, r1: number, h: number, color: string, x = 0, y = 0, z = 0, inclX = 0, inclY = 0) => {
  const geo = new THREE.CylinderGeometry(r1, r0, h, 8).rotateX(Math.PI / 2).translate(0, 0, h / 2);
  if (inclX || inclY) geo.rotateX(inclX).rotateY(inclY);
  const t = teñir(geo.translate(x, y, z), color, 0.7, h);
  t.deleteAttribute('uv');
  return t;
};

/**
 * Copa de racimos: N bolas de follaje repartidas por un elipsoide (sesgadas hacia la piel, para que la silueta sea
 * irregular) más un núcleo que tapa los huecos. Las normales se doblan hacia fuera del centro de la copa: el sol la
 * modela como un volumen y no como bolas sueltas, y cada racimo conserva su bulto. Color por racimo (claros arriba y
 * fuera, oscuros abajo y dentro) con motas de hoja.
 */
const copaRacimos = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, n: number, rc: number, color: string,
  semilla: number, claro = '#F4F0C8', aplastar = 1) => {
  const al = azar(semilla);
  const partes: THREE.BufferGeometry[] = [];
  const base = new THREE.Color(color);
  const sombra = base.clone().multiplyScalar(0.42);
  const luzC = base.clone().lerp(new THREE.Color(claro), 0.22);
  const k = new THREE.Color();
  const racimo = (x: number, y: number, z: number, r: number, sz: number, tono: number, detalle: number) => {
    const geo = new THREE.IcosahedronGeometry(r, detalle);
    geo.deleteAttribute('uv');
    geo.deleteAttribute('normal');
    const m = mergeVertices(geo, 1e-4);
    const p = m.getAttribute('position');
    const f1 = al() * 6;
    const f2 = al() * 6;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const q = 1 + 0.14 * Math.sin(vx / r * 4.1 + f1) * Math.cos(vy / r * 3.7 + f2) + 0.1 * Math.sin(vz / r * 5.3 + f2);
      p.setXYZ(i, x + vx * q, y + vy * q, z + vz * q * sz);
    }
    m.computeVertexNormals();
    const nr = m.getAttribute('normal');
    const c = new Float32Array(p.count * 3);
    const v = new THREE.Vector3();
    const d = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      d.set((p.getX(i) - cx) / rx, (p.getY(i) - cy) / ry, (p.getZ(i) - cz) / rz);
      const radial = Math.min(1, d.length());
      d.normalize();
      v.fromBufferAttribute(nr, i).multiplyScalar(0.45).addScaledVector(d, 0.55).normalize();
      nr.setXYZ(i, v.x, v.y, v.z);
      // Sombra por altura en la copa y hacia dentro; motas de hojas claras en la cara exterior.
      const alto = THREE.MathUtils.clamp((p.getZ(i) - (cz - rz)) / (2 * rz), 0, 1);
      k.copy(sombra).lerp(base, THREE.MathUtils.clamp(0.25 + 0.55 * alto + 0.35 * radial, 0, 1) * tono);
      const mota = Math.sin(p.getX(i) * 3.3 + f1) * Math.sin(p.getY(i) * 3.1 + f2) * Math.sin(p.getZ(i) * 2.9);
      if (mota > 0.2 && radial > 0.6) k.lerp(luzC, (mota - 0.2) * 0.9);
      c.set([k.r, k.g, k.b], i * 3);
    }
    m.setAttribute('color', new THREE.BufferAttribute(c, 3));
    partes.push(m.toNonIndexed());
  };
  racimo(cx, cy, cz, Math.min(rx, ry) * 0.78, (rz / Math.min(rx, ry)), 0.8, 2);
  for (let i = 0; i < n; i++) {
    // Punto del elipsoide sesgado a la piel y algo menos por abajo (la copa se levanta sobre el tronco).
    const u = al() * Math.PI * 2;
    const w = Math.acos(THREE.MathUtils.clamp(1 - 2 * al() * 0.92, -1, 1));
    const rr = 0.72 + 0.28 * al();
    const x = cx + Math.sin(w) * Math.cos(u) * rx * rr;
    const y = cy + Math.sin(w) * Math.sin(u) * ry * rr;
    const z = cz + Math.cos(w) * rz * rr;
    racimo(x, y, z, rc * (0.75 + 0.5 * al()), (0.85 + 0.2 * al()) * aplastar, 0.85 + 0.3 * al(), 1);
  }
  return mergeGeometries(partes)!;
};
/** Rama: tronco cónico entre dos puntos, teñido (con 4 tramos para que la corteza lleve manchas). */
const rama = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, color: string, manchas?: string[], lados = 7) => {
  const d = new THREE.Vector3().subVectors(b, a);
  const geo = new THREE.CylinderGeometry(r1, r0, d.length(), lados, manchas ? 10 : 4).translate(0, d.length() / 2, 0);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate(a.x, a.y, a.z);
  const t = teñir(geo, color, 0.75, 3);
  t.deleteAttribute('uv');
  if (manchas) {
    // Corteza a placas (plátano de sombra): manchas claras y verdosas por ruido.
    const p = t.getAttribute('position');
    const c = t.getAttribute('color') as THREE.BufferAttribute;
    const k = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const ang = Math.atan2(p.getY(i), p.getX(i));
      const ruido = Math.sin(p.getZ(i) * 2.7 + ang * 2) * Math.sin(p.getZ(i) * 1.3 - ang * 3 + 1.1);
      if (ruido < 0.1) continue;
      k.set(manchas[(Math.floor((p.getZ(i) + p.getX(i)) * 3) & 0xff) % manchas.length]);
      c.setXYZ(i, c.getX(i) * 0.4 + k.r * 0.6, c.getY(i) * 0.4 + k.g * 0.6, c.getZ(i) * 0.4 + k.b * 0.6);
    }
  }
  return t;
};

/**
 * Árbol de alineación o de parque por especie, una sola geometría con color de vértice (se instancia por cientos):
 * tronco con ramas maestras que entran en la copa, copa de racimos y corteza de su color. Alturas habituales de cada
 * especie en ciudad: plátano de sombra 14 m (copa de 10 m), tilo 12 m, pino piñonero 12 m (copa en sombrilla de
 * 10 m), ciprés 14 m (columna de 2,4 m), palmera datilera 10 m, cerezo 6 m, olivo 5 m, arbusto 1,2 m.
 */
const geoArbol = (especie: Especie) => memo(`arbol${especie}`, () => {
  const p: THREE.BufferGeometry[] = [];
  const al = azar(hs(especie));
  if (especie === 'platano' || especie === 'tilo') {
    const pl = especie === 'platano';
    const h = pl ? 14 : 12;
    const verde = pl ? '#6C8A3E' : '#5A7E38';
    const corteza = pl ? '#A39C80' : '#5E5246';
    const manchas = pl ? ['#D8D2B6', '#8E9270', '#C2B898'] : undefined;
    const zr = h * 0.36;
    p.push(rama(v3(0, 0, 0), v3(0.1, 0, zr), pl ? 0.4 : 0.32, 0.27, corteza, manchas, 9));
    // Ramas maestras: abren desde la cruz hacia la copa.
    const n = 4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.4;
      const fin = v3(Math.cos(a) * h * 0.2, Math.sin(a) * h * 0.2, h * (0.62 + 0.06 * (i % 2)));
      p.push(rama(v3(0.1, 0, zr - 0.2), fin, 0.2, 0.08, corteza, manchas, 6));
      p.push(rama(fin, v3(fin.x * 1.3, fin.y * 1.3, fin.z + h * 0.1), 0.07, 0.03, corteza, undefined, 5));
    }
    p.push(copaRacimos(0, 0, h * 0.68, h * 0.36, h * 0.34, pl ? h * 0.26 : h * 0.3, 34, h * 0.085, verde, hs(especie)));
  } else if (especie === 'pino') {
    const h = 12;
    const c = '#6B4E3A';
    const cruz = v3(0.5, 0.2, h * 0.62);
    p.push(rama(v3(0, 0, 0), cruz, 0.32, 0.22, c, ['#8A6A50', '#5A3E2C']));
    for (const [x, y] of [[3.2, 1.0], [-2.6, 1.6], [0.6, -3.0], [-1.6, -1.8]]) p.push(rama(cruz, v3(x, y, h * 0.8), 0.16, 0.07, c, undefined, 6));
    // Copa en sombrilla: racimos en un elipsoide muy aplastado.
    p.push(copaRacimos(0.3, 0, h * 0.86, 4.8, 4.4, 1.0, 30, 1.15, '#4D6B35', 77, '#E8E4B0', 0.5));
  } else if (especie === 'cipres') {
    p.push(rama(v3(0, 0, 0), v3(0, 0, 2), 0.2, 0.14, '#5A4636'));
    p.push(copaRacimos(0, 0, 7.8, 0.95, 0.95, 6.2, 40, 0.42, '#3C5530', 91, '#C8D49A', 1.4));
  } else if (especie === 'palmera') {
    // Estípite curvado con anillos (segmentos) y corona de hojas pinnadas arqueadas.
    const h = 10;
    for (let i = 0; i < 10; i++) {
      const t = i / 10;
      p.push(tronco(0.3 - t * 0.08, 0.28 - t * 0.08, h / 10 + 0.02, i % 2 ? '#8C7A62' : '#7E6C55', Math.sin(t * 1.4) * 0.8, 0, t * h));
    }
    const cx = Math.sin(1.4) * 0.8;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 + al() * 0.3;
      const caida = 0.5 + (k % 3) * 0.35 + al() * 0.3;
      p.push(teñir(fronda(4.2 + al() * 0.8, caida, a, cx, h + 0.3), k % 2 ? '#5E7A35' : '#6E8B3E', 0.7, 1.5));
    }
    const cogollo = teñir(new THREE.SphereGeometry(0.42, 10, 8).translate(cx, 0, h + 0.15), '#7A6A4A', 0.8, 1);
    cogollo.deleteAttribute('uv');
    p.push(cogollo);
  } else if (especie === 'cerezo') {
    const h = 6;
    const c = '#4A3A33';
    const cruz = v3(0.15, 0, h * 0.38);
    p.push(rama(v3(0, 0, 0), cruz, 0.2, 0.14, c));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.3;
      p.push(rama(cruz, v3(Math.cos(a) * 1.9, Math.sin(a) * 1.9, h * 0.7), 0.09, 0.04, c, undefined, 5));
    }
    p.push(copaRacimos(0, 0, h * 0.7, 3.0, 2.8, 1.4, 30, 0.6, '#E6B4C2', 101, '#FFF4F6', 0.8));
  } else if (especie === 'olivo') {
    const c = '#6E6352';
    const cruz = v3(0.3, 0.1, 1.6);
    p.push(rama(v3(0, 0, 0), cruz, 0.36, 0.24, c, ['#8C8270', '#55493C']));
    for (const [x, y] of [[1.5, 0.6], [-1.3, 0.5], [0.2, -1.4]]) p.push(rama(cruz, v3(x, y, 3.0), 0.13, 0.06, c, undefined, 5));
    p.push(copaRacimos(0, 0, 3.6, 2.5, 2.4, 1.3, 26, 0.6, '#7D8A63', 111, '#E4E8D0', 0.8));
  } else {
    p.push(copaRacimos(0, 0, 0.72, 0.85, 0.8, 0.55, 8, 0.32, '#55753A', 121));
  }
  return mergeGeometries(p)!;
});
/**
 * Hoja de palmera: cinta arqueada que sale del cogollo, con los foliolos en V (bordes caídos) y punta estrecha. Las
 * dos caras (se ve desde abajo).
 */
function fronda(largo: number, caida: number, rumbo: number, cx: number, cz: number) {
  const n = 12;
  const pos: number[] = [];
  const P: THREE.Vector3[][] = [];
  const dir = new THREE.Vector3(Math.cos(rumbo), Math.sin(rumbo), 0);
  const lat = new THREE.Vector3(-Math.sin(rumbo), Math.cos(rumbo), 0);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const c = new THREE.Vector3(cx, 0, cz).addScaledVector(dir, t * largo).add(new THREE.Vector3(0, 0, Math.sin(t * Math.PI * 0.75) * 0.9 - t * t * caida * 2.6));
    const w = 0.75 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.05)), 0.7) * (1 - t * 0.35);
    P.push([c.clone().addScaledVector(lat, -w).add(new THREE.Vector3(0, 0, -w * 0.45)), c, c.clone().addScaledVector(lat, w).add(new THREE.Vector3(0, 0, -w * 0.45))]);
  }
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
    tri(P[i][j], P[i + 1][j], P[i + 1][j + 1]);
    tri(P[i][j], P[i + 1][j + 1], P[i][j + 1]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}
/** Material único de la vegetación (todo va en el color de vértice). */
const vegetal = () => std('#FFFFFF', 0.92);
const arbol = (g: THREE.Object3D, especie: Especie, x: number, y: number, z = 0, esc = 1, giro = 0) => {
  const o = poner(g, geoArbol(especie), vegetal(), x, y, z, giro);
  o.scale.setScalar(esc);
  return o;
};
/** Muchos árboles de una especie: [x, y, z?, giro?, escala?] (instanciados). */
const arboles = (g: THREE.Object3D, especie: Especie, lugares: number[][], semilla = 7) => {
  const r = azar(semilla);
  repetir(g, geoArbol(especie), vegetal(), lugares.map(([x, y, z = 0, gi, e]) => [x, y, z, gi ?? r() * 6.28, e ?? 0.85 + r() * 0.3]));
};
/** Alcorque: rejilla de fundición cuadrada de 1,2 m alrededor del tronco. */
const alcorque = (g: THREE.Object3D, x: number, y: number, z: number) => {
  caja(g, std('#3A3836', 0.6, 0.5), 1.2, 1.2, 0.02, x, y, z);
  caja(g, std('#5B4A3A', 1), 0.5, 0.5, 0.025, x, y, z);
};

// ── Personas (estilizadas y sobrias, sin rasgos) ───────────────────────────────────────────────────────────────────

/** Paletas sobrias de ropa: [parte de arriba, pantalón o falda, calzado]. */
const ROPA: [string, string, string][] = [['#2F3B4C', '#3A3D42', '#1E1E20'], ['#8C8579', '#2E3540', '#3B2E26'], ['#6B4E3A', '#4A4E55', '#1E1E20'],
  ['#4C5A44', '#C2B8A3', '#5A4636'], ['#B5ADA0', '#33363B', '#1E1E20'], ['#7A2E2E', '#2F3540', '#2A2422'], ['#3E5866', '#8E8A82', '#2A2422'],
  ['#D8D2C4', '#56514A', '#3B2E26'], ['#262729', '#262729', '#121212'], ['#5F6B78', '#2B2C2E', '#1E1E20']];
const PIEL = ['#E2B99A', '#C99A78', '#A9775A', '#8A5A3E', '#5E3D2B', '#F0CDB2'];
const PELO = ['#2A211C', '#4A3628', '#1A1716', '#7A6A55', '#B8B0A4', '#3A2A20'];

/**
 * Peatón de 1,6 a 1,85 m caminando hacia +y: piernas y brazos en zancada, torso, cuello y cabeza lisa con pelo.
 * `abrigo` alarga el torso en un faldón; `mochila` añade una mochila; `quieto` lo deja de pie.
 */
const geoPersona = (semilla: number, quieto = false) => memo(`per${semilla}|${quieto}`, () => {
  const r = azar(semilla * 7919 + 13);
  const alto = 1.6 + r() * 0.25;
  const k = alto / 1.75;
  const [arriba, abajo, pies] = ROPA[(r() * ROPA.length) | 0];
  const piel = PIEL[(r() * PIEL.length) | 0];
  const pelo = PELO[(r() * PELO.length) | 0];
  const abrigo = r() < 0.3;
  const mochila = r() < 0.25;
  const zancada = quieto ? 0.04 : 0.32;
  const partes: THREE.BufferGeometry[] = [];
  const add = (geo: THREE.BufferGeometry, color: string) => {
    const t = teñir(geo.index ? geo.toNonIndexed() : geo.clone(), color, 0.85, 1.8);
    t.deleteAttribute('uv');
    partes.push(t);
  };
  const cadera = 0.9 * k;
  for (const s of [-1, 1]) {
    // Pierna: muslo y pantorrilla en una pieza, girada desde la cadera.
    const pierna = new THREE.CapsuleGeometry(0.068 * k, cadera - 0.12 * k, 3, 8).rotateX(Math.PI / 2)
      .translate(s * 0.09 * k, 0, cadera / 2 + 0.02).translate(0, 0, -cadera).rotateX(s * zancada).translate(0, 0, cadera);
    add(pierna, abajo);
    const pie = new THREE.BoxGeometry(0.1 * k, 0.26 * k, 0.08 * k).translate(s * 0.09 * k, 0.05 * k, 0.04)
      .translate(0, 0, -cadera).rotateX(s * zancada).translate(0, 0, cadera);
    add(pie, pies);
    // Brazo opuesto a la pierna.
    const hombro = 1.43 * k;
    const brazo = new THREE.CapsuleGeometry(0.045 * k, 0.56 * k, 3, 8).rotateX(Math.PI / 2).translate(s * 0.225 * k, 0, hombro - 0.31 * k)
      .translate(0, 0, -hombro).rotateX(-s * zancada * 0.8).translate(0, 0, hombro);
    add(brazo, arriba);
    const mano = new THREE.SphereGeometry(0.048 * k, 8, 6).translate(s * 0.225 * k, 0, hombro - 0.64 * k)
      .translate(0, 0, -hombro).rotateX(-s * zancada * 0.8).translate(0, 0, hombro);
    add(mano, piel);
  }
  // Torso (y faldón de abrigo), cuello, cabeza y pelo.
  add(new THREE.CapsuleGeometry(0.17 * k, 0.36 * k, 4, 12).rotateX(Math.PI / 2).scale(1.1, 0.68, 1).translate(0, 0, 1.2 * k), arriba);
  if (abrigo) add(new THREE.CylinderGeometry(0.19 * k, 0.23 * k, 0.42 * k, 12).rotateX(Math.PI / 2).scale(1, 0.7, 1).translate(0, 0, 0.86 * k), arriba);
  add(new THREE.CylinderGeometry(0.045 * k, 0.05 * k, 0.1 * k, 8).rotateX(Math.PI / 2).translate(0, 0, 1.53 * k), piel);
  add(new THREE.SphereGeometry(0.105 * k, 14, 10).scale(0.92, 1, 1.12).translate(0, 0, 1.66 * k), piel);
  add(new THREE.SphereGeometry(0.112 * k, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55).rotateX(Math.PI / 2 - 0.35).scale(0.94, 1, 1.1)
    .translate(0, -0.005, 1.675 * k), pelo);
  if (mochila) add(new RoundedBoxGeometry(0.3 * k, 0.15 * k, 0.4 * k, 2, 0.04).translate(0, -0.17 * k, 1.2 * k), '#3D4A3A');
  return mergeGeometries(partes)!;
});
/** Grupo de peatones (instanciados por figura): [x, y, giro, semilla, quieto?]. */
const peatones = (g: THREE.Object3D, lugares: number[][], z = 0) => {
  const m = std('#FFFFFF', 0.85);
  for (const [x, y, giro, semilla, quieto] of lugares) poner(g, geoPersona(semilla | 0, !!quieto), m, x, y, z, giro);
};

// ── Mobiliario urbano ───────────────────────────────────────────────────────────────────────────────────────────

const galvanizado = () => std('#9DA3A6', 0.45, 0.7);
const fundicion = () => std('#22292A', 0.55, 0.55);
/** Luz de farola: cálida, tenue de día. */
const luzFarola = () => luz('#FFE2B0', 3.2, 0.1);

type TipoFarola = 'moderna' | 'clasica' | 'doble' | 'autopista';
/**
 * Farola. Moderna: báculo cónico de acero galvanizado de 8 m con brazo de 1,5 m y luminaria LED plana. Clásica:
 * columna de fundición de 4 m con basa acanalada y farol de cuatro caras. Doble: 10 m con dos brazos (medianas).
 * Autopista: 12 m con brazo largo.
 */
const farola = (g: THREE.Object3D, x: number, y: number, z: number, tipo: TipoFarola = 'moderna', giro = 0) => {
  const f = new THREE.Group();
  f.position.set(x, y, z);
  f.rotation.z = giro;
  g.add(f);
  if (tipo === 'clasica') {
    const m = fundicion();
    poner(f, torno('basaFarola', [[0.001, 0], [0.24, 0], [0.24, 0.12], [0.2, 0.18], [0.17, 0.5], [0.12, 0.62], [0.09, 0.66], [0.07, 0.9],
      [0.06, 3.5], [0.09, 3.56], [0.09, 3.62], [0.05, 3.7], [0.001, 3.7]], 20), m);
    // Farol: base, cuatro cristales encendidos, montantes y sombrerete con remate.
    cilindro(f, m, 0.12, 0.2, 0.12, 0, 0, 3.7, 4);
    caja(f, luzFarola(), 0.3, 0.3, 0.46, 0, 0, 3.82);
    for (const [px, py] of [[-0.16, -0.16], [0.16, -0.16], [0.16, 0.16], [-0.16, 0.16]]) caja(f, m, 0.025, 0.025, 0.5, px, py, 3.8);
    poner(f, memo('sombreroFarol', () => conAO(new THREE.ConeGeometry(0.3, 0.26, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4)
      .translate(0, 0, 0.13), false)), m, 0, 0, 4.3);
    poner(f, geoCil(0.03, 0.01, 0.16, 8), m, 0, 0, 4.56);
    return f;
  }
  const alto = tipo === 'doble' ? 10 : tipo === 'autopista' ? 12 : 8;
  const brazo = tipo === 'autopista' ? 2.5 : 1.5;
  const m = galvanizado();
  cilindro(f, std('#8A8C88', 0.9), 0.25, 0.25, 0.15, 0, 0, 0, 12);
  cilindro(f, m, 0.1, 0.055, alto, 0, 0, 0.15, 14);
  caja(f, m, 0.16, 0.06, 0.4, 0, -0.09, 0.6);
  for (const s of tipo === 'doble' ? [-1, 1] : [1]) {
    const a = v3(0, 0, alto + 0.1);
    const b = v3(s * brazo, 0, alto + 0.35);
    barra(f, m, a, b, 0.045, 10);
    cajaR(f, std('#5F6366', 0.4, 0.6), 0.72, 0.3, 0.1, s * (brazo + 0.25), 0, alto + 0.28, 0, 0.4);
    caja(f, luzFarola(), 0.56, 0.2, 0.012, s * (brazo + 0.25), 0, alto + 0.272);
  }
  return f;
};

type EstadoSemaforo = 'rojo' | 'ambar' | 'verde';
/** Cabeza de semáforo vehicular: caja de 0,32 × 0,25 × 0,95 m con tres focos de 200 mm, viseras y placa de contraste. */
const cabezaSemaforo = (g: THREE.Object3D, x: number, y: number, z: number, giro: number, estado: EstadoSemaforo) => {
  const c = new THREE.Group();
  c.position.set(x, y, z);
  c.rotation.z = giro;
  g.add(c);
  const cuerpo = std('#24282A', 0.5, 0.3);
  caja(c, std('#111213', 0.7), 0.5, 0.02, 1.15, 0, 0.08, -0.1);
  for (const [px, pz] of [[-0.25, -0.1], [0.25, -0.1]]) caja(c, std('#F2F0EA', 0.6), 0.025, 0.025, 1.15, px, 0.075, pz);
  cajaR(c, cuerpo, 0.32, 0.25, 0.95, 0, 0.2, 0, 0, 0.12);
  const colores: [EstadoSemaforo, string][] = [['rojo', '#FF2A1F'], ['ambar', '#FFB21A'], ['verde', '#2AF08A']];
  colores.forEach(([e, col], i) => {
    const zz = 0.78 - i * 0.3;
    const lente = e === estado ? luz(col, 4, 0.9) : std(mezcla(col, '#111111', 0.82), 0.25);
    poner(c, geoCilY(0.1, 0.02, 20), lente, 0, 0.065, zz);
    poner(c, memo('visera', () => conAO(new THREE.CylinderGeometry(0.125, 0.125, 0.2, 16, 1, true, -Math.PI / 2, Math.PI)
      .translate(0, -0.1, 0), false)), mat('viseraM', () => new THREE.MeshStandardMaterial({color: '#1C1F20', roughness: 0.5,
      vertexColors: true, side: THREE.DoubleSide})), 0, 0.075, zz);
  });
  return c;
};
/** Semáforo peatonal: caja de dos focos (figura roja parada y verde andando). */
const semaforoPeatones = (g: THREE.Object3D, x: number, y: number, z: number, giro: number, verde: boolean) => {
  const c = new THREE.Group();
  c.position.set(x, y, z);
  c.rotation.z = giro;
  g.add(c);
  cajaR(c, std('#24282A', 0.5, 0.3), 0.3, 0.22, 0.62, 0, 0.11, 0, 0, 0.1);
  const fig = (rojo: boolean) => mat(`peat${rojo}|${verde}`, () => {
    const t = lienzo(`peaton${rojo}`, 64, 64, (cx) => {
      cx.fillStyle = '#0D0D0D';
      cx.fillRect(0, 0, 64, 64);
      cx.fillStyle = rojo ? '#FF3B2F' : '#3BF59A';
      cx.beginPath();
      cx.arc(32, 13, 6, 0, Math.PI * 2);
      cx.fill();
      cx.lineWidth = 7;
      cx.lineCap = 'round';
      cx.strokeStyle = cx.fillStyle;
      cx.beginPath();
      if (rojo) {
        cx.moveTo(32, 22); cx.lineTo(32, 40); cx.moveTo(26, 56); cx.lineTo(28, 40); cx.lineTo(36, 40); cx.lineTo(38, 56);
        cx.moveTo(22, 36); cx.lineTo(24, 24); cx.lineTo(40, 24); cx.lineTo(42, 36);
      } else {
        cx.moveTo(33, 22); cx.lineTo(30, 39); cx.lineTo(22, 56); cx.moveTo(30, 39); cx.lineTo(40, 48); cx.lineTo(42, 57);
        cx.moveTo(22, 34); cx.lineTo(32, 25); cx.lineTo(42, 32);
      }
      cx.stroke();
    });
    const on = rojo !== verde;
    const m = new THREE.MeshStandardMaterial({map: t, emissiveMap: t, emissive: '#FFFFFF', emissiveIntensity: on ? 1.6 : 0.05,
      roughness: 0.3, vertexColors: true});
    if (on) {
      m.userData.luzDia = 1.6;
      m.userData.luzNoche = 2.6;
    }
    return m;
  });
  placa(c, fig(true), 0.24, 0.24, 0, -0.005, 0.33);
  placa(c, fig(false), 0.24, 0.24, 0, -0.005, 0.05);
};
/**
 * Semáforo en columna (3,6 m) o en báculo con brazo sobre la calzada (6 m de alto, brazo de `brazo` m). El brazo sale hacia −x y
 * las cabezas miran a −y (de frente a los coches que llegan desde −y por el carril de la derecha, en +x). Con `peatonal`, otra cabeza peatonal.
 */
const semaforo = (g: THREE.Object3D, x: number, y: number, z: number, giro: number, estado: EstadoSemaforo, brazo = 0,
  peatonal?: {giro: number; verde: boolean}) => {
  const s = new THREE.Group();
  s.position.set(x, y, z);
  s.rotation.z = giro;
  g.add(s);
  const m = std('#2D3133', 0.5, 0.5);
  cilindro(s, std('#8A8C88', 0.9), 0.22, 0.22, 0.12, 0, 0, 0, 10);
  if (brazo > 0) {
    cilindro(s, m, 0.13, 0.1, 6.4, 0, 0, 0.1, 14);
    barra(s, m, v3(0, 0, 6.1), v3(-brazo, 0, 6.25), 0.07, 10);
    barra(s, m, v3(0, 0, 5.2), v3(-brazo * 0.45, 0, 6.14), 0.035, 8);
    cabezaSemaforo(s, -(brazo - 0.4), 0, 5.1, 0, estado);
    cabezaSemaforo(s, -brazo * 0.55, 0, 5.1, 0, estado);
    // Placa con el nombre de la calle en el brazo.
    placa(s, matRotulo('Av. Central', '#F2F0EA', '#1E2A44', 512, 128), 1.6, 0.4, -brazo * 0.3, -0.08, 5.95);
  } else {
    cilindro(s, m, 0.065, 0.065, 3.3, 0, 0, 0.1, 12);
  }
  cabezaSemaforo(s, 0, -0.05, 2.3, 0, estado);
  if (peatonal) semaforoPeatones(s, 0, 0, 2.35, peatonal.giro, peatonal.verde);
  // Pulsador para peatones.
  caja(s, std('#E8C21A', 0.5), 0.12, 0.08, 0.18, 0, -0.1, 1.05);
  return s;
};

type TipoSenal = 'stop' | 'ceda' | 'prohibido' | 'velocidad' | 'peatones' | 'calle' | 'metro' | 'aparcamiento' | 'bus';
/** Lienzo de señal (convención de Viena: formas y colores, sin textos salvo STOP y la cifra de velocidad). */
const texSenal = (tipo: TipoSenal) => lienzo(`senal${tipo}`, 256, 256, (c, w, h) => {
  c.clearRect(0, 0, w, h);
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  const centro = (txt: string, color: string, fuente: string, y = h / 2 + 6) => {
    c.fillStyle = color;
    c.font = fuente;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(txt, w / 2, y);
  };
  if (tipo === 'stop') {
    c.fillStyle = '#C8102E';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 10;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i / 8) * Math.PI * 2;
      c.lineTo(w / 2 + Math.cos(a) * 112, h / 2 + Math.sin(a) * 112);
    }
    c.closePath();
    c.stroke();
    centro('STOP', '#FFFFFF', 'bold 78px Arial, Helvetica, sans-serif');
  } else if (tipo === 'ceda') {
    c.fillStyle = '#C8102E';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.moveTo(w * 0.17, h * 0.22);
    c.lineTo(w * 0.83, h * 0.22);
    c.lineTo(w / 2, h * 0.8);
    c.fill();
  } else if (tipo === 'prohibido' || tipo === 'velocidad') {
    c.fillStyle = '#C8102E';
    c.beginPath();
    c.arc(w / 2, h / 2, 128, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = tipo === 'prohibido' ? '#C8102E' : '#FFFFFF';
    c.beginPath();
    c.arc(w / 2, h / 2, tipo === 'prohibido' ? 0 : 100, 0, Math.PI * 2);
    c.fill();
    if (tipo === 'prohibido') {
      c.fillStyle = '#FFFFFF';
      c.fillRect(w * 0.18, h * 0.42, w * 0.64, h * 0.16);
    } else centro('50', '#111111', 'bold 120px Arial, Helvetica, sans-serif');
  } else if (tipo === 'peatones' || tipo === 'metro' || tipo === 'aparcamiento' || tipo === 'bus') {
    c.fillStyle = '#1E5AA8';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 6;
    c.strokeRect(10, 10, w - 20, h - 20);
    if (tipo === 'peatones') {
      c.fillStyle = '#FFFFFF';
      c.beginPath();
      c.moveTo(w / 2, 34);
      c.lineTo(w - 34, h - 40);
      c.lineTo(34, h - 40);
      c.fill();
      c.fillStyle = '#111111';
      c.beginPath();
      c.arc(w / 2 + 4, 96, 11, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 9;
      c.lineCap = 'round';
      c.strokeStyle = '#111111';
      c.beginPath();
      c.moveTo(w / 2 + 2, 112); c.lineTo(w / 2 - 4, 150); c.lineTo(w / 2 - 20, 182);
      c.moveTo(w / 2 - 4, 150); c.lineTo(w / 2 + 14, 166); c.lineTo(w / 2 + 18, 186);
      c.moveTo(w / 2 - 20, 136); c.lineTo(w / 2 + 2, 118); c.lineTo(w / 2 + 22, 134);
      c.stroke();
      c.fillStyle = '#111111';
      for (let i = 0; i < 5; i++) c.fillRect(64 + i * 28, h - 58, 16, 10);
    } else centro(tipo === 'metro' ? 'M' : tipo === 'bus' ? 'BUS' : 'P', '#FFFFFF', `bold ${tipo === 'bus' ? 90 : 170}px Arial, Helvetica, sans-serif`, h / 2 + 10);
  } else {
    c.fillStyle = '#1E3A6B';
    c.fillRect(0, 0, w, h);
  }
});
const matSenal = (tipo: TipoSenal) => mat(`senal${tipo}`, () => new THREE.MeshStandardMaterial({map: texSenal(tipo), roughness: 0.45,
  metalness: 0.1, vertexColors: true}));
/** Placa de señal con su forma (octógono, triángulo, círculo o cuadrado) y la textura encajada en su caja. */
const geoSenal = (tipo: TipoSenal, d: number) => memo(`gs${tipo}|${d}`, () => {
  const r = d / 2;
  let s: THREE.Shape;
  if (tipo === 'stop') {
    s = new THREE.Shape();
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i / 8) * Math.PI * 2;
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
  } else if (tipo === 'ceda') s = forma([[-r, r * 0.68], [r, r * 0.68], [0, -r * 0.9]]);
  else if (tipo === 'prohibido' || tipo === 'velocidad') {
    s = new THREE.Shape();
    s.absarc(0, 0, r, 0, Math.PI * 2, false);
  } else s = rectR(d, d, d * 0.06);
  const geo = new THREE.ShapeGeometry(s, 24);
  const p = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + r) / d, (p.getY(i) + r) / d);
  return conAO(geo.rotateX(Math.PI / 2), false);
});
/** Señal vertical en poste galvanizado de 2,6 m (placa de 0,6–0,9 m) mirando a −y local. */
const senal = (g: THREE.Object3D, x: number, y: number, z: number, tipo: TipoSenal, giro = 0, alto = 2.6) => {
  const s = new THREE.Group();
  s.position.set(x, y, z);
  s.rotation.z = giro;
  g.add(s);
  const d = tipo === 'stop' ? 0.75 : tipo === 'ceda' ? 0.9 : 0.6;
  cilindro(s, galvanizado(), 0.038, 0.038, alto + d / 2, 0, 0.03, 0, 10);
  poner(s, geoSenal(tipo, d), matSenal(tipo), 0, -0.012, alto);
  poner(s, geoSenal(tipo, d), std('#A7ACAE', 0.5, 0.6), 0, 0.0, alto).scale.y = -1;
  for (const dz of [-0.2, 0.2]) caja(s, galvanizado(), 0.08, 0.04, 0.05, 0, 0.0, alto + dz * d);
  return s;
};

/** Banco de listones de madera sobre pies de fundición (1,8 m), mirando a −y. */
const banco = (g: THREE.Object3D, x: number, y: number, z: number, giro = 0) => {
  const b = new THREE.Group();
  b.position.set(x, y, z);
  b.rotation.z = giro;
  g.add(b);
  const pie = fundicion();
  for (const s of [-0.75, 0.75]) {
    poner(b, perfil('pieBanco', [[-0.28, 0], [-0.22, 0], [-0.18, 0.42], [0.14, 0.42], [0.2, 0], [0.26, 0], [0.22, 0.46], [0.3, 0.85],
      [0.25, 0.86], [0.15, 0.48], [-0.24, 0.48]], 0.05, 0.008, 0.3), pie, s, 0, 0);
  }
  const listón = std('#9A6B43', 0.6);
  for (let i = 0; i < 4; i++) cajaR(b, listón, 1.8, 0.09, 0.035, 0, -0.2 + i * 0.105, 0.43, 0, 0.3);
  for (let i = 0; i < 3; i++) {
    const o = cajaR(b, listón, 1.8, 0.09, 0.03, 0, 0.18 + i * 0.03, 0.55 + i * 0.1, 0, 0.3);
    o.rotation.x = -1.15;
  }
  return b;
};
/** Papelera cilíndrica de chapa perforada en poste. */
const papelera = (g: THREE.Object3D, x: number, y: number, z: number) => {
  cilindro(g, std('#2E4A3A', 0.5, 0.5), 0.04, 0.04, 0.9, x, y + 0.24, z, 8);
  cilindro(g, std('#2E4A3A', 0.45, 0.5), 0.22, 0.22, 0.7, x, y, z + 0.25, 16);
  cilindro(g, std('#1E2A22', 0.45, 0.5), 0.23, 0.23, 0.05, x, y, z + 0.95, 16);
};
/** Bolardo de fundición (0,9 m). */
const bolardo = (g: THREE.Object3D, x: number, y: number, z: number) => poner(g, torno('bolardo', [[0.001, 0], [0.1, 0], [0.09, 0.08],
  [0.07, 0.15], [0.065, 0.75], [0.08, 0.8], [0.06, 0.88], [0.001, 0.92]], 14), fundicion(), x, y, z);

type TipoHidrante = 'eeuu' | 'europa';
/** Hidrante: de columna (EE. UU., 0,8 m, con tres bocas y tapas encadenadas) o de columna europea (1 m, rojo). */
const hidrante = (g: THREE.Object3D, x: number, y: number, z: number, tipo: TipoHidrante = 'eeuu', giro = 0) => {
  const h = new THREE.Group();
  h.position.set(x, y, z);
  h.rotation.z = giro;
  g.add(h);
  const rojo = pintura(tipo === 'eeuu' ? '#B3261E' : '#C62A22', 0.1);
  const tapa = tipo === 'eeuu' ? pintura('#D9D4C8', 0.2) : pintura('#C62A22', 0.1);
  if (tipo === 'eeuu') {
    poner(h, torno('hidEEUU', [[0.001, 0], [0.17, 0], [0.17, 0.06], [0.13, 0.08], [0.12, 0.55], [0.15, 0.58], [0.15, 0.62], [0.11, 0.64],
      [0.1, 0.7], [0.06, 0.76], [0.04, 0.8], [0.001, 0.82]], 18), rojo);
    for (const [a, r] of [[0, 0.055], [Math.PI / 2, 0.045], [-Math.PI / 2, 0.045]] as [number, number][]) {
      const bx = Math.sin(a) * 0.13;
      const by = -Math.cos(a) * 0.13;
      const b = poner(h, geoCilY(r, 0.12, 14), rojo, bx, by, 0.42);
      b.rotation.z = a;
      const t = poner(h, geoCilY(r + 0.012, 0.04, 6), tapa, bx * 1.45, by * 1.45, 0.42);
      t.rotation.z = a;
    }
    poner(h, geoCil(0.02, 0.02, 0.05, 5), tapa, 0, 0, 0.8);
  } else {
    poner(h, torno('hidEU', [[0.001, 0], [0.16, 0], [0.16, 0.05], [0.1, 0.07], [0.1, 0.85], [0.12, 0.88], [0.12, 0.92], [0.06, 0.98],
      [0.001, 1.0]], 18), rojo);
    for (const s of [-1, 1]) {
      const b = poner(h, geoCilX(0.045, 0.14, 14), rojo, s * 0.15, 0, 0.72);
      void b;
      poner(h, geoCilX(0.058, 0.03, 6), std('#D4CFC3', 0.4, 0.6), s * 0.23, 0, 0.72);
    }
  }
  return h;
};

type TipoBuzon = 'eeuu' | 'reino-unido' | 'europa';
/**
 * Buzón de correos sin emblemas: caja de recogida de EE. UU. (azul, techo curvo, sobre patas; 1,3 m), columna del
 * Reino Unido (roja, cilíndrica con sombrerete; 1,5 m) o buzón de pie europeo (amarillo, 1,2 m).
 */
const buzon = (g: THREE.Object3D, x: number, y: number, z: number, tipo: TipoBuzon = 'eeuu', giro = 0) => {
  const b = new THREE.Group();
  b.position.set(x, y, z);
  b.rotation.z = giro;
  g.add(b);
  if (tipo === 'eeuu') {
    const azul = pintura('#1F3E7A', 0.2);
    for (const [px, py] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) caja(b, azul, 0.05, 0.05, 0.25, px, py, 0);
    poner(b, perfil('buzonEEUU', [[-0.26, 0], [0.26, 0], [0.26, 0.82], [0.2, 0.96], [0.08, 1.02], [-0.08, 1.02], [-0.2, 0.96], [-0.26, 0.82]],
      0.5, 0.02, 0.3), azul, 0, 0, 0.25);
    caja(b, std('#15274D', 0.5), 0.3, 0.06, 0.1, 0, -0.27, 1.05);
    caja(b, std('#0E1426', 0.6), 0.28, 0.02, 0.025, 0, -0.29, 1.0);
    placa(b, matRotulo('MAIL', '#1F3E7A', '#F2F0EA', 256, 96), 0.3, 0.11, 0, -0.262, 0.8);
  } else if (tipo === 'reino-unido') {
    const rojo = pintura('#B5221B', 0.15);
    poner(b, torno('buzonUK', [[0.001, 0], [0.27, 0], [0.27, 0.12], [0.24, 0.16], [0.24, 1.2], [0.28, 1.24], [0.29, 1.3], [0.24, 1.38],
      [0.14, 1.46], [0.001, 1.5]], 28), rojo);
    caja(b, std('#1A1A1A', 0.5), 0.26, 0.03, 0.035, 0, -0.235, 1.1);
    caja(b, std('#F2F0EA', 0.6), 0.16, 0.02, 0.12, 0, -0.24, 0.85);
  } else {
    const amarillo = pintura('#F1C21B', 0.15);
    cilindro(b, std('#3A3D40', 0.5, 0.6), 0.04, 0.04, 0.8, 0, 0.06, 0, 10);
    cajaR(b, amarillo, 0.42, 0.3, 0.55, 0, 0, 0.75, 0, 0.12);
    poner(b, perfil('tejadilloBuzon', [[-0.17, 0], [0.17, 0], [0.12, 0.1], [-0.12, 0.1]], 0.44, 0.01, 0.1), amarillo, 0, 0, 1.3);
    caja(b, std('#1A1A1A', 0.5), 0.26, 0.03, 0.03, 0, -0.16, 1.18);
    placa(b, mat('cornetaBuzon', () => {
      const t = lienzo('corneta', 128, 128, (c) => {
        c.fillStyle = '#F1C21B';
        c.fillRect(0, 0, 128, 128);
        c.strokeStyle = '#1F3E7A';
        c.lineWidth = 9;
        c.beginPath();
        c.arc(64, 64, 34, 0.2, Math.PI * 2 - 0.2);
        c.stroke();
      });
      return new THREE.MeshStandardMaterial({map: t, roughness: 0.4, vertexColors: true});
    }), 0.18, 0.18, 0, -0.152, 0.88);
  }
  return b;
};

/** Marcas viales (pintura blanca o amarilla con microesferas). */
const pinturaVial = (amarilla = false) => std(amarilla ? '#E7B92C' : '#ECEBE5', 0.55);
/** Imbornal: rejilla de fundición en la rigola. */
const texRejillaImbornal = () => lienzo('imbornal', 128, 64, (c, w, h) => {
  c.fillStyle = '#2A2A2B';
  c.fillRect(0, 0, w, h);
  for (let x = 8; x < w - 4; x += 10) {
    c.fillStyle = '#0B0B0C';
    c.fillRect(x, 6, 5, h - 12);
  }
  c.strokeStyle = '#3E3E3F';
  c.lineWidth = 4;
  c.strokeRect(2, 2, w - 4, h - 4);
});
const imbornal = (g: THREE.Object3D, x: number, y: number, z: number, giro = 0) => {
  const o = poner(g, memo('imbornal', () => conAO(new THREE.BoxGeometry(0.4, 0.9, 0.02).translate(0, 0, 0.01), false)),
    mat('imbornal', () => new THREE.MeshStandardMaterial({map: texRejillaImbornal(), roughness: 0.6, metalness: 0.5, vertexColors: true})), x, y, z, giro);
  o.castShadow = false;
  return o;
};
/** Tapa de registro (alcantarilla) de 0,6 m. */
const texTapa = () => lienzo('tapa', 128, 128, (c, w, h) => {
  c.fillStyle = '#3B3B3C';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#2A2A2A';
  c.lineWidth = 3;
  for (let i = -8; i < 16; i++) {
    c.beginPath();
    c.moveTo(i * 12, 0);
    c.lineTo(i * 12 + h, h);
    c.stroke();
    c.beginPath();
    c.moveTo(i * 12 + h, 0);
    c.lineTo(i * 12, h);
    c.stroke();
  }
  c.lineWidth = 8;
  c.strokeStyle = '#4C4C4D';
  c.beginPath();
  c.arc(w / 2, h / 2, w / 2 - 6, 0, Math.PI * 2);
  c.stroke();
});
const tapaRegistro = (g: THREE.Object3D, x: number, y: number, z: number) => {
  const o = poner(g, memo('tapaReg', () => {
    const geo = new THREE.CylinderGeometry(0.32, 0.32, 0.015, 24).rotateX(Math.PI / 2).translate(0, 0, 0.0075);
    return conAO(geo, false);
  }), mat('tapaReg', () => new THREE.MeshStandardMaterial({map: texTapa(), roughness: 0.55, metalness: 0.5, vertexColors: true})), x, y, z);
  o.castShadow = false;
};
/** Rayas de paso de cebra a lo ancho (x) de una calzada de ancho `w`, centradas en y, de `largo` m (a lo largo de y). */
const pasoCebra = (g: THREE.Object3D, w: number, x: number, y: number, z: number, largo = 4, giro = 0) => {
  const n = Math.floor(w / 1.0);
  const lug: number[][] = [];
  for (let i = 0; i < n; i++) {
    const [px, py] = enMuro(x, y, giro, -w / 2 + 0.5 + i * (w - 0.5) / Math.max(1, n - 1), 0);
    lug.push([px, py, z, giro]);
  }
  const o = repetir(g, memo(`cebra${largo}`, () => new THREE.BoxGeometry(0.5, largo, 0.012).translate(0, 0, 0.006)), pinturaVial(), lug);
  if (o) o.castShadow = false;
};
/** Línea pintada (continua) de a a b, de `ancho` m. */
const linea = (g: THREE.Object3D, a: [number, number], b: [number, number], z: number, ancho = 0.15, amarilla = false) => {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const o = poner(g, geoCaja(ancho, d, 0.01), pinturaVial(amarilla), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z,
    Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2);
  o.castShadow = false;
};
/** Línea discontinua: trazos de `trazo` m cada `paso` m. */
const discontinua = (g: THREE.Object3D, a: [number, number], b: [number, number], z: number, trazo = 3, paso = 9, ancho = 0.12) => {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const giro = Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2;
  const lug: number[][] = [];
  for (let s = trazo / 2; s < d - trazo / 2; s += paso) lug.push([a[0] + (b[0] - a[0]) * s / d, a[1] + (b[1] - a[1]) * s / d, z, giro]);
  const o = repetir(g, memo(`trazo${trazo}|${ancho}`, () => new THREE.BoxGeometry(ancho, trazo, 0.01).translate(0, 0, 0.005)), pinturaVial(), lug);
  if (o) o.castShadow = false;
};
/** Flecha de carril pintada (recto, o recto e izquierda). */
const flecha = (g: THREE.Object3D, x: number, y: number, z: number, giro: number, izquierda = false) => {
  const s = forma([[-0.15, -2.5], [0.15, -2.5], [0.15, 0.6], [0.45, 0.6], [0, 1.6], [-0.45, 0.6], [-0.15, 0.6]]);
  const o = poner(g, memo(`flecha`, () => conAO(new THREE.ShapeGeometry(s).translate(0, 0, 0.012), false)), pinturaVial(), x, y, z, giro);
  o.castShadow = false;
  if (izquierda) {
    const s2 = forma([[-0.15, -0.6], [0.15, -0.6], [0.15, 0.1], [-0.6, 0.1], [-0.6, 0.4], [-1.3, -0.1], [-0.6, -0.6], [-0.6, -0.2], [-0.15, -0.2]]);
    poner(g, memo('flechaIzq', () => conAO(new THREE.ShapeGeometry(s2).translate(0, 0, 0.012), false)), pinturaVial(), x, y, z, giro).castShadow = false;
  }
};

// ── Vehículos ligeros (coches, taxis) ─────────────────────────────────────────────────────────────────────────────

/** Neumático de turismo (eje x): flancos redondeados, banda con dibujo y letras lisas. */
const texNeumaticoCoche = () => lienzo('neumaticoCoche', 512, 128, (c, w, h) => {
  c.fillStyle = '#1F2022';
  c.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 8) {
    c.fillStyle = '#121314';
    c.fillRect(x, h * 0.36, 3, h * 0.28);
  }
  c.fillStyle = '#151617';
  c.fillRect(0, h * 0.42, w, 3);
  c.fillRect(0, h * 0.56, w, 3);
});
const geoNeumaticoCoche = (R: number, ancho: number, ri: number) => memo(`nc${R}|${ancho}|${ri}`, () => {
  const w = ancho / 2;
  const k = Math.min(0.25 * (R - ri), ancho * 0.25);
  const pts: [number, number, number][] = [[ri, -w * 0.8, 0], [R - k * 1.2, -w, 0.18], [R - k * 0.3, -w * 0.92, 0.3], [R, -w * 0.6, 0.38],
    [R, w * 0.6, 0.62], [R - k * 0.3, w * 0.92, 0.7], [R - k * 1.2, w, 0.82], [ri, w * 0.8, 1]];
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 40);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, pts[i % pts.length][2]);
  return conAO(g.rotateZ(Math.PI / 2), false);
});
/** Llanta de aleación de cinco radios (cara exterior hacia +x), extruida con los huecos entre radios. */
const geoLlanta = (ri: number, radios = 5) => memo(`llc${ri}|${radios}`, () => {
  const s = new THREE.Shape();
  s.absarc(0, 0, ri, 0, Math.PI * 2, false);
  for (let i = 0; i < radios; i++) {
    const a0 = (i / radios) * Math.PI * 2 + 0.24;
    const a1 = ((i + 1) / radios) * Math.PI * 2 - 0.24;
    const h = new THREE.Path();
    h.moveTo(Math.cos(a0) * ri * 0.33, Math.sin(a0) * ri * 0.33);
    h.absarc(0, 0, ri * 0.84, a0 + 0.06, a1 - 0.06, false);
    h.lineTo(Math.cos(a1) * ri * 0.33, Math.sin(a1) * ri * 0.33);
    h.absarc(0, 0, ri * 0.33, a1, a0, true);
    s.holes.push(h);
  }
  const geo = new THREE.ExtrudeGeometry(s, {depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 2,
    curveSegments: 10});
  return conAO(toCreasedNormals(geo.rotateY(Math.PI / 2), 0.5), false);
});
const ruedaCoche = (g: THREE.Object3D, R: number, ancho: number, x: number, y: number, llanta = '#B8BCC0') => {
  const ri = R * 0.62;
  const lado = Math.sign(x) || 1;
  const r = new THREE.Group();
  r.position.set(x, y, R);
  g.add(r);
  poner(r, geoNeumaticoCoche(R, ancho, ri), mat('gomaCoche', () => new THREE.MeshStandardMaterial({map: texNeumaticoCoche(),
    bumpMap: texNeumaticoCoche(), bumpScale: 2, roughness: 0.88, vertexColors: true})));
  // Fondo oscuro (disco de freno y buje) tras los radios.
  poner(r, geoCilX(ri * 0.95, ancho * 0.6, 24), std('#2A2C2E', 0.6, 0.5), -lado * ancho * 0.1, 0, 0);
  poner(r, geoCilX(ri * 0.75, 0.03, 24), std('#7D8184', 0.35, 0.8), lado * ancho * 0.2, 0, 0);
  const ll = poner(r, geoLlanta(ri), mat(`llc${llanta}`, () => new THREE.MeshPhysicalMaterial({color: llanta, roughness: 0.28, metalness: 0.85,
    clearcoat: 0.6, vertexColors: true})), lado * ancho * 0.36, 0, 0);
  ll.scale.x = lado;
  poner(r, geoCilX(ri * 0.16, 0.04, 12), std('#3A3C3F', 0.4, 0.7), lado * ancho * 0.4, 0, 0);
  return r;
};

/** Arco de rueda en el canto inferior de un perfil: puntos desde delante hacia atrás. */
const arcoRueda = (yc: number, R: number, zSuelo: number, holgura = 0.05) => {
  const r = R + holgura;
  const t0 = Math.asin(THREE.MathUtils.clamp((zSuelo - R) / r, -1, 1));
  const pts: [number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const t = t0 + (Math.PI - 2 * t0) * (i / 12);
    pts.push([yc + Math.cos(t) * r, R + Math.sin(t) * r]);
  }
  return pts;
};

/** Polígono convexo (sentido antihorario) encogido `d` hacia dentro (lunas dentro del habitáculo). */
const encoger = (pts: [number, number][], d: number) => {
  const n = pts.length;
  const lineas = pts.map((a, i) => {
    const b = pts[(i + 1) % n];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const nn = [-t[1], t[0]];
    return {p: [a[0] + nn[0] * d, a[1] + nn[1] * d], t};
  });
  return lineas.map((l1, i) => {
    const l0 = lineas[(i + n - 1) % n];
    const den = l0.t[0] * l1.t[1] - l0.t[1] * l1.t[0];
    const dx = l1.p[0] - l0.p[0];
    const dy = l1.p[1] - l0.p[1];
    const s = (dx * l1.t[1] - dy * l1.t[0]) / (Math.abs(den) < 1e-9 ? 1e-9 : den);
    return [l0.p[0] + l0.t[0] * s, l0.p[1] + l0.t[1] * s] as [number, number];
  });
};
/** Recorta un polígono por la recta y = yc, quedándose con el lado `lado` (+1: y > yc). */
const recortar = (pts: [number, number][], yc: number, lado: number) => {
  const out: [number, number][] = [];
  const dentro = (p: [number, number]) => lado * (p[0] - yc) >= 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    if (dentro(a)) out.push(a);
    if (dentro(a) !== dentro(b)) {
      const t = (yc - a[0]) / (b[0] - a[0]);
      out.push([yc, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
};

type TipoCoche = 'berlina' | 'compacto' | 'suv' | 'taxi-nueva-york' | 'taxi-londres' | 'policia';

/**
 * Turismo a escala real, al nivel del tractor: carrocería por perfil lateral con los arcos de rueda recortados,
 * habitáculo acristalado (perfil más estrecho) con pilares y techo del color de la carrocería, ruedas de turismo con
 * llanta de aleación, faros y pilotos que se encienden de noche, parachoques, rejilla, retrovisores, manillas, juntas
 * de puerta y matrículas lisas. Medidas de su clase: berlina 4,7 × 1,82 × 1,45 m (batalla 2,8); compacto 4,05 ×
 * 1,76 × 1,48 (2,55); SUV 4,6 × 1,86 × 1,7 (2,7); taxi de Londres 4,57 × 1,73 × 1,83 (2,89, el del modelo TX4).
 */
const cocheReal = (tipo: TipoCoche, color: string) => {
  const g = new THREE.Group();
  const londres = tipo === 'taxi-londres';
  const base: 'berlina' | 'compacto' | 'suv' | 'londres' = londres ? 'londres' : tipo === 'compacto' || tipo === 'suv' ? tipo : 'berlina';
  const D = {
    berlina: {L: 4.7, W: 1.82, R: 0.33, yF: 1.42, yT: -1.38, cin: 0.98, techo: 1.45},
    compacto: {L: 4.05, W: 1.76, R: 0.31, yF: 1.3, yT: -1.25, cin: 1.0, techo: 1.48},
    suv: {L: 4.6, W: 1.86, R: 0.37, yF: 1.4, yT: -1.3, cin: 1.12, techo: 1.7},
    londres: {L: 4.57, W: 1.73, R: 0.33, yF: 1.36, yT: -1.53, cin: 1.02, techo: 1.83},
  }[base];
  const {L, W, R, yF, yT, cin} = D;
  const y0 = -L / 2;
  const y1 = L / 2;
  const zs = base === 'suv' ? 0.36 : 0.26;
  const carro = pintura(color, color === '#111214' ? 0.5 : 0.35);
  const plastico = std('#1C1D1F', 0.6, 0.1);
  // Perfil lateral de la carrocería (hasta la línea de cintura y capó/maletero), con los arcos de rueda.
  const arriba: Record<string, [number, number][]> = {
    berlina: [[y1 - 0.06, zs + 0.12], [y1, 0.5], [y1 - 0.03, 0.7], [y1 - 0.15, 0.8], [y1 - 0.75, 0.88], [1.15, cin], [-1.35, cin + 0.02],
      [y0 + 0.4, cin], [y0 + 0.08, 0.93], [y0, 0.75], [y0 + 0.02, 0.45], [y0 + 0.1, zs + 0.06]],
    compacto: [[y1 - 0.06, zs + 0.12], [y1, 0.5], [y1 - 0.04, 0.72], [y1 - 0.2, 0.83], [y1 - 0.7, 0.92], [0.95, cin], [-1.55, cin + 0.02],
      [y0 + 0.08, cin + 0.02], [y0 + 0.02, 0.8], [y0, 0.5], [y0 + 0.1, zs + 0.06]],
    suv: [[y1 - 0.06, zs + 0.12], [y1, 0.62], [y1 - 0.04, 0.88], [y1 - 0.25, 0.98], [y1 - 0.8, 1.05], [1.05, cin], [-1.9, cin + 0.02],
      [y0 + 0.1, cin], [y0 + 0.02, 0.9], [y0, 0.6], [y0 + 0.12, zs + 0.06]],
    londres: [[y1 - 0.08, zs + 0.12], [y1, 0.48], [y1 - 0.04, 0.7], [y1 - 0.25, 0.85], [y1 - 0.85, 0.96], [1.15, cin], [-2.0, cin + 0.02],
      [y0 + 0.08, cin], [y0, 0.85], [y0, 0.5], [y0 + 0.1, zs + 0.06]],
  };
  const pts: [number, number][] = [[y0 + 0.1, zs], ...arcoRueda(yT, R, zs).reverse(), ...arcoRueda(yF, R, zs).reverse(), [y1 - 0.06, zs]];
  // arcoRueda va de delante (cos 0 = +y) a detrás; invertido, recorre el canto inferior de atrás hacia delante.
  pts.push(...arriba[base]);
  // Modelado: las piezas extruidas se estrechan hacia las puntas (planta redondeada) y hacia el techo (caída de los
  // costados, «tumblehome»), como una carrocería de chapa embutida y no una caja.
  const techo = D.techo;
  const anchoRel = (y: number, z: number) => {
    const u = Math.min(1, Math.abs(y) / (L / 2));
    let f = 1 - 0.1 * u ** 4;
    if (z > cin) f *= 1 - 0.14 * Math.min(1, (z - cin) / (techo - cin));
    else if (z > 0.5) f *= 1 - 0.035 * ((z - 0.5) / (cin - 0.5)) ** 2;
    return f;
  };
  const moldear = (clave: string, geo: THREE.BufferGeometry) => memo(`mold${clave}`, () => {
    const m = geo.clone();
    const p = m.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * anchoRel(p.getY(i), p.getZ(i)));
    m.deleteAttribute('normal');
    return toCreasedNormals(m.index ? m.toNonIndexed() : m, 0.6);
  });
  const perfilC = (clave: string, puntos: [number, number][], ancho: number, bisel: number) =>
    moldear(clave, perfil(clave, puntos, ancho, bisel, 0.4));
  poner(g, perfilC(`carro${base}`, pts, W, 0.07), carro);
  // Habitáculo: vidrio (perfil algo más estrecho), techo y pilares del color de la carrocería.
  const hab: Record<string, [number, number][]> = {
    berlina: [[-1.4, cin - 0.02], [1.18, cin - 0.02], [0.32, 1.38], [-0.72, 1.4], [-1.05, 1.28]],
    compacto: [[-1.6, cin - 0.02], [0.98, cin - 0.02], [0.18, 1.42], [-1.45, 1.42], [-1.72, 1.2]],
    suv: [[-2.12, cin - 0.02], [1.08, cin - 0.02], [0.3, 1.62], [-2.05, 1.63], [-2.2, 1.45]],
    londres: [[-2.15, cin - 0.02], [1.18, cin - 0.02], [0.55, 1.74], [-1.95, 1.76], [-2.18, 1.6]],
  };
  // El techo sube hasta la altura total; el habitáculo es del color de la carrocería y las lunas van encima.
  const h = hab[base].map(([y, z], i) => [y, i === 2 || i === 3 ? D.techo - 0.05 : z] as [number, number]);
  const Wh = W - 0.2;
  poner(g, perfilC(`hab${base}`, h, Wh, 0.07), carro);
  const yB = base === 'compacto' ? -0.3 : base === 'londres' ? -0.45 : -0.15;
  // Lunas laterales: el habitáculo encogido (pilares de 8 cm) y partido por el pilar B.
  const lat = encoger(h, 0.08);
  for (const [k, pol] of [['d', recortar(lat, yB + 0.05, 1)], ['t', recortar(lat, yB - 0.05, -1)]] as [string, [number, number][]][]) {
    poner(g, perfilC(`luna${base}${k}`, pol, Wh + 0.016, 0.004), vidrioCoche());
  }
  // Parabrisas y luneta: láminas sobre las caras inclinadas.
  const lamina = (a: [number, number], b: [number, number], k: string) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ty = (b[0] - a[0]) / d;
    const tz = (b[1] - a[1]) / d;
    const [ny, nz] = [tz, -ty];
    const a1: [number, number] = [a[0] + ty * 0.05, a[1] + tz * 0.05];
    const b1: [number, number] = [b[0] - ty * 0.07, b[1] - tz * 0.07];
    poner(g, perfilC(`lam${base}${k}`, [[a1[0] + ny * 0.014, a1[1] + nz * 0.014], [b1[0] + ny * 0.014, b1[1] + nz * 0.014],
      [b1[0] - ny * 0.01, b1[1] - nz * 0.01], [a1[0] - ny * 0.01, a1[1] - nz * 0.01]], Wh - 0.16, 0.004), vidrioCoche());
  };
  lamina(h[1], h[2], 'A');
  lamina(h[3], h[4], 'C');
  if (Math.hypot(h[0][0] - h[4][0], h[0][1] - h[4][1]) > 0.25) lamina(h[4], h[0], 'C2');
  // Juntas de puertas, manillas y retrovisores.
  const juntas = base === 'compacto' ? [0.9, -0.3, -1.4] : base === 'londres' ? [1.1, -0.45, -1.95] : [1.08, yB, -1.25];
  for (const s of [-1, 1]) {
    for (const yj of juntas) caja(g, std('#0F1011', 0.6), 0.006, 0.012, cin - 0.38, s * (W / 2 + 0.002), yj, 0.38);
    for (const yj of [juntas[0] - 0.35, juntas[1] - 0.35]) caja(g, cromo(), 0.02, 0.16, 0.035, s * (W / 2 + 0.01), yj, cin - 0.13);
    const esp = new THREE.Group();
    esp.position.set(s * (W / 2 + 0.05), h[1][0] - 0.22, cin + 0.02);
    g.add(esp);
    cajaR(esp, carro, 0.18, 0.08, 0.12, s * 0.04, 0, 0, 0, 0.3);
    caja(esp, vidrioCoche(), 0.14, 0.01, 0.09, s * 0.04, 0.045, 0.015);
  }
  // Frontal: faros, rejilla, parachoques y matrícula; trasera: pilotos, parachoques y matrícula.
  const faroM = luz('#FFF6E0', 2.2, 0.15);
  const piloto = luz('#D3161E', 1.6, 0.35);
  const zf = base === 'suv' ? 0.85 : base === 'londres' ? 0.72 : 0.7;
  if (londres) {
    // Faros redondos con aro cromado y rejilla cromada ovalada: la cara del taxi de Londres.
    for (const s of [-1, 1]) {
      poner(g, geoCilY(0.11, 0.06, 20), cromo(), s * 0.6, y1 - 0.06, zf);
      poner(g, geoCilY(0.09, 0.03, 20), faroM, s * 0.6, y1 - 0.02, zf);
      poner(g, geoCilY(0.045, 0.03, 12), luz('#FFB43A', 1.5, 0.2), s * 0.6, y1 - 0.1, zf - 0.2);
    }
    cajaR(g, cromo(), 0.62, 0.05, 0.28, 0, y1 - 0.02, zf - 0.17, 0, 0.4);
    caja(g, std('#101112', 0.5), 0.54, 0.04, 0.2, 0, y1 + 0.005, zf - 0.13);
  } else {
    for (const s of [-1, 1]) {
      cajaR(g, std('#2A2D30', 0.2, 0.6), 0.42, 0.06, 0.13, s * (W / 2 - 0.3), y1 - 0.07, zf - 0.02, 0, 0.3);
      caja(g, faroM, 0.36, 0.02, 0.07, s * (W / 2 - 0.3), y1 - 0.035, zf + 0.0);
      cajaR(g, piloto, 0.42, 0.05, 0.12, s * (W / 2 - 0.28), y0 + 0.02, base === 'compacto' ? 0.85 : base === 'suv' ? 0.92 : 0.8, 0, 0.3);
    }
    caja(g, rejillaCoche(), 0.62, 0.04, base === 'suv' ? 0.26 : 0.16, 0, y1 + 0.005, zf - (base === 'suv' ? 0.24 : 0.12));
  }
  if (londres) for (const s of [-1, 1]) cajaR(g, piloto, 0.12, 0.05, 0.28, s * (W / 2 - 0.15), y0 + 0.02, 0.6, 0, 0.3);
  for (const [yy, sg] of [[y1, 1], [y0, -1]] as [number, number][]) {
    cajaR(g, plastico, W - 0.08, 0.16, 0.2, 0, yy - sg * 0.04, zs + 0.02, 0, 0.3);
    caja(g, std('#F4F2EC', 0.4), 0.52, 0.015, 0.11, 0, yy + sg * 0.045, zs + 0.1);
  }
  // Bajos y paso de rueda oscuros (se ven por los arcos).
  caja(g, std('#141516', 0.9), W - 0.3, L - 0.6, 0.25, 0, 0, zs - 0.12);
  for (const yy of [yF, yT]) poner(g, geoCilX(R + 0.03, W - 0.12, 20), std('#0D0E0F', 0.95), 0, yy, R);
  for (const s of [-1, 1]) for (const yy of [yF, yT]) ruedaCoche(g, R, base === 'suv' ? 0.24 : 0.21, s * (W / 2 - 0.13), yy, londres ? '#C4C8CC' : '#B8BCC0');
  // Taxis y policía: rótulo luminoso en el techo, numeración y franjas.
  if (tipo === 'taxi-nueva-york') {
    const s = new THREE.Group();
    s.position.set(0, -0.2, D.techo);
    g.add(s);
    cajaR(s, std('#F4F2EC', 0.4), 0.95, 0.24, 0.3, 0, 0, 0, 0, 0.25);
    for (const sg of [-1, 1]) placa(s, matRotulo('TAXI', '#FFF7D6', '#1A1A1A', 512, 160, 1.4), 0.8, 0.22, 0, sg * 0.125, 0.04, sg > 0 ? Math.PI : 0);
    for (const sg of [-1, 1]) placa(g, matRotulo('4H27', color, '#1A1A1A', 256, 96), 0.32, 0.12, sg * (W / 2 + 0.004), -1.55, 0.7, sg * Math.PI / 2);
  } else if (londres) {
    const s = new THREE.Group();
    s.position.set(0, h[2][0] - 0.1, D.techo);
    g.add(s);
    cajaR(s, std('#2A2A2A', 0.4), 0.42, 0.14, 0.13, 0, 0, 0, 0, 0.3);
    placa(s, matRotulo('TAXI', '#FFB21A', '#1A1A1A', 512, 160, 2.0), 0.38, 0.1, 0, 0.072, 0.015, Math.PI);
  } else if (tipo === 'policia') {
    for (const sg of [-1, 1]) caja(g, std('#1E4FA3', 0.4), 0.01, L - 1.2, 0.16, sg * (W / 2 + 0.003), 0, 0.55);
    for (const sg of [-1, 1]) placa(g, matRotulo('POLICÍA', '#FFFFFF', '#1E4FA3', 512, 128), 1.2, 0.2, sg * (W / 2 + 0.006), -0.2, 0.74, sg * Math.PI / 2);
    const b = new THREE.Group();
    b.position.set(0, -0.15, D.techo);
    g.add(b);
    cajaR(b, std('#2A2A2A', 0.4), 1.2, 0.26, 0.06, 0, 0, 0, 0, 0.3);
    for (const sg of [-1, 1]) cajaR(b, luz(sg < 0 ? '#2A6BFF' : '#FF2A2A', 2.2, 0.35), 0.5, 0.22, 0.1, sg * 0.3, 0, 0.06, 0, 0.4);
  }
  return g;
};
/** Rejilla de calandra: lamas horizontales. */
const rejillaCoche = () => mat('rejillaCoche', () => new THREE.MeshStandardMaterial({map: lienzo('rejillaCoche', 128, 64, (c, w, h) => {
  c.fillStyle = '#17181A';
  c.fillRect(0, 0, w, h);
  for (let y = 4; y < h; y += 9) {
    c.fillStyle = '#3A3D40';
    c.fillRect(4, y, w - 8, 3);
  }
}), roughness: 0.5, metalness: 0.5, vertexColors: true}));

/** Colores de coche habituales (gris, blanco, negro, plata, azul, rojo… sobrios). */
const COLORES_COCHE = ['#D9DADB', '#2B2E33', '#9AA0A6', '#F1F1EE', '#4A5866', '#7A2A2A', '#2F4A6B', '#5E6A60', '#B5B0A5', '#1D1F22'];

/**
 * Coche de fondo para aparcamientos y calles llenas: una sola geometría (carrocería en blanco, cristales y ruedas
 * oscuros en el color de vértice) que se instancia y se tiñe por instancia.
 */
const geoCocheSimple = () => memo('cocheSimple', () => {
  const partes: THREE.BufferGeometry[] = [];
  const add = (geo: THREE.BufferGeometry, color: string) => {
    const t = teñir(geo, color, 0.8, 1.2);
    t.deleteAttribute('uv');
    partes.push(t);
  };
  const s = forma([[-2.3, 0.3], [2.3, 0.3], [2.35, 0.55], [2.25, 0.8], [1.2, 0.95], [-1.4, 0.98], [-2.3, 0.92], [-2.36, 0.55]]);
  add(toCreasedNormals(extruirYZ(s, 1.8, 0.06), 0.6), '#FFFFFF');
  add(toCreasedNormals(extruirYZ(forma([[-1.4, 0.95], [1.15, 0.95], [0.35, 1.42], [-0.75, 1.43], [-1.15, 1.25]]), 1.62, 0.05), 0.6), '#25313A');
  add(toCreasedNormals(extruirYZ(forma([[-0.72, 1.38], [0.3, 1.38], [0.28, 1.45], [-0.7, 1.46]]), 1.64, 0.02), 0.6), '#FFFFFF');
  for (const sx of [-1, 1]) for (const yy of [1.4, -1.38]) {
    add(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 16).rotateZ(Math.PI / 2).translate(sx * 0.8, yy, 0.33).toNonIndexed(), '#1A1B1C');
  }
  for (const sx of [-1, 1]) {
    add(new THREE.BoxGeometry(0.34, 0.04, 0.08).translate(sx * 0.6, 2.33, 0.68).toNonIndexed(), '#E8E6DC');
    add(new THREE.BoxGeometry(0.36, 0.04, 0.1).translate(sx * 0.6, -2.35, 0.78).toNonIndexed(), '#5A1214');
  }
  return mergeGeometries(partes)!;
});
const cochesSimples = (g: THREE.Object3D, lugares: number[][], semilla = 3) => {
  const r = azar(semilla);
  const cols = lugares.map(() => new THREE.Color(COLORES_COCHE[(r() * COLORES_COCHE.length) | 0]));
  repetir(g, geoCocheSimple(), mat('cocheSimple', () => new THREE.MeshPhysicalMaterial({color: '#FFFFFF', roughness: 0.35, metalness: 0.3,
    clearcoat: 0.8, clearcoatRoughness: 0.15, vertexColors: true})), lugares, (i) => cols[i]);
};

// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════
// PIEZAS
// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════

/** Normaliza dejando z = 0 en la rasante (para lo que baja bajo el suelo: ríos, metro, esclusas). */
const normalizarRasante = (g: THREE.Group, datos: Record<string, unknown> = {}) => {
  g.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(g);
  const n = normalizar(g, {...datos, bajoSuelo: +(-bb.min.z).toFixed(1)});
  // normalizar apoya la base en z = 0; se baja lo que quedó bajo la rasante.
  const t = bb.getSize(new THREE.Vector3());
  n.children[0].position.z = bb.min.z / Math.max(t.x, t.y, t.z);
  return n;
};

/** Suelo de acera para exponer una pieza de mobiliario suelta (losa de 15 cm con su bordillo). */
const sueloAcera = (g: THREE.Object3D, w: number, l: number) => {
  cajaM(g, [acera(), acera(), acera(), acera(), acera(), acera()], w, l, 0.15, 0, 0, -0.15);
};

// ── Mobiliario (piezas sueltas) ───────────────────────────────────────────────────────────────────────────────────

const pFarola = (v = 'moderna') => {
  const g = new THREE.Group();
  farola(g, 0, 0, 0, (['moderna', 'clasica', 'doble', 'autopista'].includes(v) ? v : 'moderna') as TipoFarola);
  return normalizar(g, {tipo: 'mobiliario'});
};
const pSemaforo = (v = 'brazo') => {
  const g = new THREE.Group();
  if (v === 'columna') semaforo(g, 0, 0, 0, 0, 'rojo', 0, {giro: Math.PI / 2, verde: true});
  else semaforo(g, 0, 0, 0, 0, v === 'rojo' ? 'rojo' : 'verde', 6.5, {giro: Math.PI / 2, verde: false});
  return normalizar(g, {tipo: 'mobiliario'});
};
const pSenal = (v = 'stop') => {
  const g = new THREE.Group();
  const t = (['stop', 'ceda', 'prohibido', 'velocidad', 'peatones', 'metro', 'aparcamiento', 'bus'].includes(v) ? v : 'stop') as TipoSenal;
  senal(g, 0, 0, 0, t);
  return normalizar(g, {tipo: 'mobiliario'});
};
const pBanco = () => {
  const g = new THREE.Group();
  banco(g, 0, 0, 0);
  return normalizar(g, {tipo: 'mobiliario'});
};
const pArbol = (v = 'platano') => {
  const g = new THREE.Group();
  const e = (['platano', 'tilo', 'pino', 'cipres', 'palmera', 'cerezo', 'arbusto', 'olivo'].includes(v) ? v : 'platano') as Especie;
  arbol(g, e, 0, 0, 0);
  return normalizar(g, {tipo: 'vegetacion'});
};
const pHidrante = (v = 'eeuu') => {
  const g = new THREE.Group();
  hidrante(g, 0, 0, 0, v === 'europa' ? 'europa' : 'eeuu');
  return normalizar(g, {tipo: 'mobiliario'});
};
const pBuzon = (v = 'eeuu') => {
  const g = new THREE.Group();
  buzon(g, 0, 0, 0, (['eeuu', 'reino-unido', 'europa'].includes(v) ? v : 'eeuu') as TipoBuzon);
  return normalizar(g, {tipo: 'mobiliario'});
};

/**
 * Marquesina de autobús de 4,5 × 1,6 m y 2,6 m de alto: estructura de acero, cubierta de vidrio con canalón, trasera
 * y lateral de vidrio templado con banda serigrafiada, banco, panel publicitario luminoso (sin marcas) y poste de
 * parada con su placa y el cuadro de horarios.
 */
const pParadaAutobus = () => {
  const g = new THREE.Group();
  sueloAcera(g, 7, 3.4);
  const acero = std('#4A5055', 0.4, 0.7);
  const vidrioT = mat('vidrioMarquesina', () => new THREE.MeshPhysicalMaterial({color: '#B9CCD3', roughness: 0.04, metalness: 0.05,
    transparent: true, opacity: 0.32, vertexColors: true, side: THREE.DoubleSide, depthWrite: false}));
  const y0 = 0.4;
  for (const x of [-2.2, 0, 2.2]) {
    caja(g, acero, 0.08, 0.08, 2.5, x, y0 + 0.6, 0);
    caja(g, acero, 0.08, 1.7, 0.12, x, y0 - 0.1, 2.5);
  }
  caja(g, acero, 4.6, 0.12, 0.14, 0, y0 + 0.66, 2.48);
  caja(g, acero, 4.6, 0.1, 0.18, 0, y0 - 0.92, 2.46);
  caja(g, vidrioT, 4.5, 1.8, 0.02, 0, y0 - 0.12, 2.62).castShadow = false;
  // Trasera y lateral de vidrio con banda punteada (para que se vea).
  const banda = mat('bandaVidrio', () => new THREE.MeshStandardMaterial({map: lienzo('banda', 256, 32, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,0.0)';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#E8ECEE';
    for (let x = 4; x < w; x += 10) c.fillRect(x, 10, 6, 12);
  }), transparent: true, roughness: 0.4, vertexColors: true}));
  for (const [x, w] of [[-1.1, 2.1], [1.1, 2.1]]) {
    caja(g, vidrioT, w, 0.02, 2.0, x, y0 + 0.6, 0.35).castShadow = false;
    caja(g, banda, w, 0.025, 0.1, x, y0 + 0.6, 1.4).castShadow = false;
  }
  caja(g, vidrioT, 0.02, 1.2, 2.0, -2.2, y0 + 0.0, 0.35).castShadow = false;
  // Panel publicitario luminoso en el lateral derecho: degradado y formas abstractas.
  const anuncio = mat('anuncio', () => {
    const t = lienzo('anuncio', 128, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#D9A84C');
      gr.addColorStop(1, '#9D4F2E');
      c.fillStyle = gr;
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.beginPath();
      c.arc(64, 100, 38, 0, Math.PI * 2);
      c.fill();
      c.fillRect(20, 170, 88, 10);
      c.fillRect(30, 188, 68, 8);
    });
    const m = new THREE.MeshStandardMaterial({map: t, emissiveMap: t, emissive: '#FFFFFF', emissiveIntensity: 0.35, roughness: 0.3, vertexColors: true});
    m.userData.luzDia = 0.35;
    m.userData.luzNoche = 1.1;
    return m;
  });
  caja(g, acero, 0.14, 1.3, 2.05, 2.25, y0 - 0.05, 0.25);
  for (const s of [-1, 1]) placa(g, anuncio, 1.15, 1.85, 2.25 + s * 0.072, y0 - 0.05, 0.35, s * Math.PI / 2);
  // Banco y poste de parada.
  caja(g, acero, 2.4, 0.38, 0.05, -0.6, y0 + 0.38, 0.45);
  for (const x of [-1.6, 0.4]) caja(g, acero, 0.05, 0.3, 0.45, x, y0 + 0.38, 0);
  const poste = new THREE.Group();
  poste.position.set(-3.0, -1.1, 0);
  g.add(poste);
  cilindro(poste, galvanizado(), 0.045, 0.045, 3.0, 0, 0, 0, 10);
  poner(poste, geoSenal('bus', 0.5), matSenal('bus'), 0, -0.05, 2.45);
  caja(poste, std('#F2F0EA', 0.5), 0.36, 0.04, 0.5, 0, -0.05, 1.3);
  placa(poste, matRotulo('L1  L4  L27', '#F2F0EA', '#1E2A44', 512, 96), 0.34, 0.08, 0, -0.072, 1.68);
  papelera(g, 2.9, -0.9, 0);
  return normalizar(g, {tipo: 'mobiliario'});
};

/**
 * Quiosco de prensa de 3 × 2 m y 2,9 m: caseta de chapa verde con cornisa, toldo, mostrador abierto con revistas y
 * periódicos (portadas abstractas, sin cabeceras reales), persianas laterales y farolillo.
 */
const pQuiosco = () => {
  const g = new THREE.Group();
  sueloAcera(g, 5, 4);
  const verde = std('#2F5A45', 0.5, 0.35);
  const oscuro = std('#1E3A2C', 0.5, 0.35);
  cajaR(g, verde, 3.0, 2.0, 0.9, 0, 0, 0, 0, 0.05);
  cajaR(g, verde, 3.0, 2.0, 0.55, 0, 0, 2.15, 0, 0.05);
  for (const [x, y] of [[-1.45, -0.95], [1.45, -0.95], [-1.45, 0.95], [1.45, 0.95]]) caja(g, oscuro, 0.1, 0.1, 1.25, x, y, 0.9);
  caja(g, oscuro, 3.0, 2.0, 0.02, 0, 0.0, 0.9);
  caja(g, std('#3A2C22', 0.8), 2.8, 1.8, 1.2, 0, 0.1, 0.92);
  // Expositor inclinado de revistas (rejilla de portadas de colores lisos).
  const revistas = mat('revistas', () => new THREE.MeshStandardMaterial({map: lienzo('revistas', 512, 256, (c, w, h) => {
    const r = azar(5);
    c.fillStyle = '#2B2622';
    c.fillRect(0, 0, w, h);
    const tonos = ['#C9452E', '#E2C14A', '#2E5E8A', '#E9E4D8', '#3E7A5A', '#8A3E6A', '#D98A3A', '#1E1E1E'];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 10; i++) {
      c.fillStyle = tonos[(r() * tonos.length) | 0];
      c.fillRect(i * 51 + 3, j * 64 + 3, 45, 58);
      c.fillStyle = 'rgba(255,255,255,0.6)';
      c.fillRect(i * 51 + 7, j * 64 + 8, 37, 6);
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(i * 51 + 7, j * 64 + 36, 25 + r() * 10, 4);
    }
  }), roughness: 0.6, vertexColors: true}));
  const exp = placa(g, revistas, 2.7, 1.1, 0, -1.02, 0.95);
  exp.rotation.x = -0.25;
  // Periódicos apilados en el mostrador.
  repetir(g, memo('periodicos', () => new THREE.BoxGeometry(0.4, 0.3, 0.12).translate(0, 0, 0.06)), std('#E5E1D6', 0.9),
    [[-1.0, -0.75, 0.9], [-0.5, -0.75, 0.9], [0.0, -0.75, 0.9], [0.5, -0.75, 0.9], [1.0, -0.75, 0.9]]);
  // Cornisa, cubierta a cuatro aguas con remate, toldo a rayas.
  caja(g, oscuro, 3.3, 2.3, 0.12, 0, 0, 2.7);
  poner(g, geoTronco(3.3, 2.3, 1.0, 0.1, 0.55), zinc('#3B5A4A'), 0, 0, 2.82);
  poner(g, geoCil(0.06, 0.02, 0.3, 8), oscuro, 0, 0, 3.35);
  const toldo = mat('toldoQuiosco', () => new THREE.MeshStandardMaterial({map: lienzo('toldoQ', 256, 32, (c, w, h) => {
    for (let i = 0; i < 16; i++) {
      c.fillStyle = i % 2 ? '#F0EBDD' : '#2F5A45';
      c.fillRect(i * 16, 0, 16, h);
    }
  }), roughness: 0.85, vertexColors: true, side: THREE.DoubleSide}));
  const t = poner(g, memo('toldoQ', () => conAO(new THREE.PlaneGeometry(3.1, 0.9).translate(0, -0.45, 0), false)), toldo, 0, -1.0, 2.15);
  t.rotation.x = -0.35;
  placa(g, matRotulo('PRENSA', '#2F5A45', '#F0EBDD', 512, 128), 1.4, 0.32, 0, -1.012, 2.28);
  return normalizar(g, {tipo: 'mobiliario'});
};

/**
 * Boca de metro: escalera de 2,4 m de ancho que baja 4 m entre muretes de piedra, barandillas de acero, marquesina
 * de vidrio sobre el arranque y tótem iluminado con la «M» (pictograma genérico, sin el de ninguna red concreta).
 * La rasante es z = 0.
 */
const pBocaMetro = () => {
  const g = new THREE.Group();
  const W = 2.4;
  const L = 8;
  const prof = 4;
  // Acera con el hueco de la escalera.
  const s = rectR(9, 13, 0.01);
  const h = new THREE.Path();
  h.moveTo(-W / 2 - 0.3, -L / 2);
  h.lineTo(-W / 2 - 0.3, L / 2);
  h.lineTo(W / 2 + 0.3, L / 2);
  h.lineTo(W / 2 + 0.3, -L / 2);
  s.holes.push(h);
  losa(g, 'aceraMetro', acera(), s, 0.3, -0.3);
  // Peldaños (huella 0,3, tabica 0,17) y rellano abajo.
  const n = Math.round(prof / 0.17);
  const piedra = std('#9E988D', 0.85);
  const lug: number[][] = [];
  for (let i = 0; i < n; i++) lug.push([0, -L / 2 + 0.15 + i * 0.3 * (L - 1.5) / (n * 0.3), -0.17 * (i + 1)]);
  repetir(g, memo('peldMetro', () => new THREE.BoxGeometry(W, 0.32, 0.17).translate(0, 0, 0.085)), piedra, lug);
  caja(g, piedra, W, 1.6, 0.2, 0, L / 2 - 0.7, -prof - 0.2);
  // Muretes laterales y fondo (paredes del pozo), de piedra; bóveda de entrada al pasillo.
  for (const sx of [-1, 1]) cajaM(g, silleria('#B8B0A0', 2), 0.3, L, prof + 1.0, sx * (W / 2 + 0.15), 0, -prof - 0.2);
  pared(g, silleria('#B8B0A0', 2), W + 0.6, prof + 0.2, 0.3, 0, L / 2, -prof - 0.2, Math.PI, [{x: 0, z: 0.2, w: W - 0.2, h: 2.6, arco: true}]);
  caja(g, luz('#FFF1D6', 1.8, 0.6), W - 0.2, 0.05, 2.6, 0, L / 2 + 0.25, -prof);
  // Barandillas alrededor del hueco.
  const ac = std('#2F3437', 0.45, 0.6);
  for (const sx of [-1, 1]) barandilla(g, ac, v3(sx * (W / 2 + 0.2), -L / 2, 0), v3(sx * (W / 2 + 0.2), L / 2, 0), 1.0, 0.12);
  barandilla(g, ac, v3(-W / 2 - 0.2, L / 2, 0), v3(W / 2 + 0.2, L / 2, 0), 1.0, 0.12);
  // Pasamanos bajando por la escalera.
  for (const sx of [-1, 1]) barra(g, std('#B9BEC2', 0.3, 0.9), v3(sx * (W / 2 - 0.05), -L / 2, 0.9), v3(sx * (W / 2 - 0.05), L / 2 - 1.5, 0.9 - prof), 0.025, 8);
  // Marquesina de vidrio sobre el arranque.
  const vid = mat('vidrioMetro', () => new THREE.MeshPhysicalMaterial({color: '#AFC6CF', roughness: 0.05, transparent: true, opacity: 0.38,
    vertexColors: true, depthWrite: false, side: THREE.DoubleSide}));
  for (const sx of [-1, 1]) for (const yy of [-L / 2 + 0.2, -L / 2 + 3.0]) caja(g, ac, 0.08, 0.08, 2.7, sx * (W / 2 + 0.2), yy, 0);
  const c = caja(g, vid, W + 0.7, 3.2, 0.03, 0, -L / 2 + 1.6, 2.7);
  c.rotation.x = 0.06;
  c.castShadow = false;
  caja(g, ac, W + 0.7, 0.08, 0.1, 0, -L / 2 + 0.05, 2.62);
  // Tótem con la M luminosa.
  const t = new THREE.Group();
  t.position.set(W / 2 + 1.4, -L / 2 - 1.0, 0);
  g.add(t);
  cilindro(t, ac, 0.07, 0.07, 3.6, 0, 0, 0, 12);
  cajaR(t, ac, 0.75, 0.2, 0.75, 0, 0, 3.4, 0, 0.12);
  const mM = mat('totemM', () => {
    const m = new THREE.MeshStandardMaterial({map: texSenal('metro'), emissiveMap: texSenal('metro'), emissive: '#FFFFFF',
      emissiveIntensity: 0.3, roughness: 0.3, vertexColors: true});
    m.userData.luzDia = 0.3;
    m.userData.luzNoche = 1.3;
    return m;
  });
  for (const sg of [-1, 1]) placa(t, mM, 0.62, 0.62, 0, sg * 0.105, 3.46, sg > 0 ? Math.PI : 0);
  return normalizarRasante(g, {tipo: 'mobiliario'});
};

// ── Tráfico ligero ───────────────────────────────────────────────────────────────────────────────────────────────

const pCoche = (v = 'berlina') => {
  const [tipo, color] = v.split(':');
  const t = (['berlina', 'compacto', 'suv', 'policia'].includes(tipo) ? tipo : 'berlina') as TipoCoche;
  const g = cocheReal(t, color ?? (t === 'policia' ? '#F4F4F2' : t === 'suv' ? '#2F4A6B' : t === 'compacto' ? '#7A2A2A' : '#9AA0A6'));
  return normalizar(g, {tipo: 'trafico'});
};
const pTaxiNY = () => normalizar(cocheReal('taxi-nueva-york', '#F2BE1A'), {tipo: 'trafico'});
const pTaxiLondres = () => normalizar(cocheReal('taxi-londres', '#111214'), {tipo: 'trafico'});

/**
 * Tranvía moderno de piso bajo, 3 módulos (como los Citadis o Combino urbanos: 32 × 2,4 m, 3,4 m de caja y 3,7 m con
 * el pantógrafo recogido): testeros redondeados con parabrisas envolvente, banda de ventanas continua, puertas dobles
 * con vidrio, fuelles entre módulos, faldones sobre los bogies, equipos en el techo y pantógrafo de medio brazo.
 */
const pTranvia = (v = '#2E7D5B') => {
  const g = new THREE.Group();
  const color = v.startsWith('#') ? v : '#2E7D5B';
  const blanco = pintura('#F2F2EE', 0.2);
  const franja = pintura(color, 0.3);
  const L = 32;
  const W = 2.4;
  const mods = [[-L / 2, -L / 2 + 11.5], [-L / 2 + 12.2, L / 2 - 12.2], [L / 2 - 11.5, L / 2]];
  const z0 = 0.35;
  mods.forEach(([a, b], i) => {
    const largo = b - a;
    const yc = (a + b) / 2;
    const m = new THREE.Group();
    m.position.y = yc;
    g.add(m);
    const morro = i === 0 ? -1 : i === 2 ? 1 : 0;
    // Perfil lateral (y, z) con el testero redondeado y el parabrisas inclinado en los extremos.
    const h = largo / 2;
    const pts: [number, number][] = morro === 1 ? [[-h, z0], [h - 0.6, z0], [h - 0.1, z0 + 0.4], [h, z0 + 1.2], [h - 0.15, z0 + 2.4],
      [h - 0.7, z0 + 3.05], [-h, z0 + 3.05]] : morro === -1 ? [[-h + 0.6, z0], [h, z0], [h, z0 + 3.05], [-h + 0.7, z0 + 3.05],
      [-h + 0.15, z0 + 2.4], [-h, z0 + 1.2], [-h + 0.1, z0 + 0.4]] : [[-h, z0], [h, z0], [h, z0 + 3.05], [-h, z0 + 3.05]];
    poner(m, perfil(`tranvia${i}`, pts, W, 0.12, 0.3), blanco);
    // Banda de ventanas (vidrio enrasado) y franja de color bajo ella.
    const vy = morro === 0 ? largo - 0.3 : largo - 1.2;
    const vyc = morro * 0.45;
    for (const s of [-1, 1]) {
      caja(m, vidrioCoche(), 0.02, vy, 1.25, s * (W / 2 + 0.003), vyc, z0 + 1.35);
      caja(m, franja, 0.02, largo - (morro ? 0.8 : 0), 0.32, s * (W / 2 + 0.004), morro * 0.3, z0 + 0.62);
      // Puertas dobles: hoja con vidrio y junta central, en el lado derecho (+x) y en el izquierdo.
      const puertas = morro === 0 ? [0] : [morro * -2.6];
      for (const py of puertas) {
        caja(m, std('#3A3E42', 0.4, 0.4), 0.025, 1.35, 2.1, s * (W / 2 + 0.006), py, z0 + 0.05);
        for (const d of [-0.33, 0.33]) caja(m, vidrioCoche(), 0.03, 0.5, 1.5, s * (W / 2 + 0.01), py + d, z0 + 0.5);
        caja(m, luz('#7CFF9A', 1.2, 0.3), 0.03, 0.12, 0.05, s * (W / 2 + 0.012), py, z0 + 2.2);
      }
    }
    if (morro) {
      // Parabrisas envolvente, faros, piloto y rótulo de línea.
      const yp = morro * (h - 0.35);
      const pb = caja(m, vidrioCoche(), W - 0.25, 0.05, 1.45, 0, yp, z0 + 1.45);
      pb.rotation.x = -morro * 0.22;
      for (const s of [-1, 1]) {
        cajaR(m, luz('#FFF6E0', 2.2, 0.2), 0.3, 0.06, 0.12, s * 0.75, morro * (h - 0.06), z0 + 0.9, 0, 0.4);
        caja(m, luz('#D3161E', 1.2, 0.3), 0.12, 0.05, 0.08, s * 0.98, morro * (h - 0.08), z0 + 0.72);
      }
      placa(m, matRotulo('4  Centro', '#111111', '#FFB21A', 512, 96, 1.6), 1.3, 0.22, 0, morro * (h - 0.62), z0 + 2.82, morro > 0 ? Math.PI : 0);
      caja(m, franja, W - 0.2, 0.06, 0.3, 0, morro * (h - 0.02), z0 + 0.35);
    }
    // Faldones (bogies tapados) y equipos de techo.
    if (morro !== 0) for (const yb of [morro * (h - 3.2)]) caja(m, std('#2A2C2F', 0.7), W - 0.1, 2.6, 0.32, 0, yb, 0.05);
    else caja(m, std('#2A2C2F', 0.7), W - 0.1, 2.6, 0.32, 0, 0, 0.05);
    cajaR(m, std('#C9CCCE', 0.5, 0.3), 1.6, largo * 0.5, 0.35, 0, 0, z0 + 3.05, 0, 0.3);
  });
  // Fuelles entre módulos.
  for (const yf of [mods[0][1] + 0.35, mods[1][1] + 0.35]) {
    for (let k = 0; k < 5; k++) caja(g, std('#1E1F21', 0.8), W - 0.3, 0.1, 2.9, 0, yf - 0.28 + k * 0.14, z0 + 0.1);
  }
  // Ruedas visibles bajo el faldón.
  for (const yb of [-L / 2 + 4.2, 0, L / 2 - 4.2]) for (const d of [-0.9, 0.9]) for (const s of [-1, 1]) {
    poner(g, geoCilX(0.3, 0.12, 18), std('#3B3D40', 0.4, 0.8), s * 0.72, yb + d, 0.3);
  }
  // Pantógrafo de medio brazo sobre el módulo central.
  const ac = std('#4A4E52', 0.4, 0.7);
  const zt = z0 + 3.4;
  for (const s of [-1, 1]) caja(g, std('#D9D9D2', 0.4), 0.12, 0.12, 0.15, s * 0.4, -0.5, zt);
  caja(g, ac, 1.0, 0.8, 0.08, 0, -0.5, zt + 0.15);
  barra(g, ac, v3(0, -0.8, zt + 0.25), v3(0, 0.6, zt + 0.95), 0.04, 8);
  barra(g, ac, v3(0, 0.6, zt + 0.95), v3(0, -0.4, zt + 1.6), 0.03, 8);
  caja(g, std('#2A2B2D', 0.5, 0.6), 1.5, 0.1, 0.06, 0, -0.4, zt + 1.6);
  return normalizar(g, {tipo: 'trafico'});
};

/**
 * Autobús urbano. «urbano»: rígido de piso bajo de 12 m, la clase más común en Europa (p. ej. 12,1 × 2,55 × 3,1 m con
 * el equipo de clima, batalla 5,85 m, voladizos 2,7 / 3,4 m, neumáticos 275/70 R22.5 de 0,95 m): tres puertas dobles
 * a la derecha, lunas enrasadas negras, parabrisas casi vertical con el indicador de línea encima, clima en el techo y
 * motor detrás. «dos-pisos»: el de dos plantas de Londres (clase de 10,6 × 2,55 × 4,4 m, batalla 5,3 m), rojo, con
 * dos bandas de ventanas, escalera tras el conductor y el indicador entre plantas. Medidas de clase, no de un modelo.
 */
const pAutobus = (v = 'urbano') => {
  const g = new THREE.Group();
  const dos = v === 'dos-pisos';
  const L = dos ? 10.6 : 12.0;
  const W = 2.55;
  const H = dos ? 4.38 : 2.9;
  const R = 0.48;
  const yF = L / 2 - (dos ? 2.4 : 2.7);
  const yT = yF - (dos ? 5.3 : 5.85);
  const y0 = -L / 2;
  const y1 = L / 2;
  const zs = 0.3;
  const carro = pintura(dos ? '#C8102E' : '#F2F2EE', 0.25);
  const acento = pintura(dos ? '#8E0C20' : '#1F5FA8', 0.25);
  const negro = std('#18191B', 0.5, 0.1);
  // Perfil lateral: canto inferior con los arcos de rueda, testero casi vertical con la esquina del techo redondeada.
  const pts: [number, number][] = [[y0 + 0.15, zs], ...arcoRueda(yT, R, zs, 0.07).reverse(), ...arcoRueda(yF, R, zs, 0.07).reverse(),
    [y1 - 0.15, zs], [y1 - 0.03, zs + 0.2], [y1, 0.9], [y1 - 0.03, H - 0.4], [y1 - 0.14, H - 0.12], [y1 - 0.4, H], [y0 + 0.35, H],
    [y0 + 0.1, H - 0.1], [y0, H - 0.4], [y0, 0.7], [y0 + 0.04, zs + 0.15]];
  // El bisel crece hacia fuera (0,8 × 5 cm): el perfil se mete esos 4 cm para que las medidas queden exactas.
  const dentro = pts.map(([y, z]) => [THREE.MathUtils.clamp(y, y0 + 0.04, y1 - 0.04), THREE.MathUtils.clamp(z, zs + 0.04, H - 0.04)] as [number, number]);
  poner(g, perfil(`bus${v}`, dentro, W, 0.05, 0.5), carro);
  // Bajos y pasos de rueda oscuros.
  caja(g, std('#141516', 0.9), W - 0.3, L - 0.8, 0.2, 0, 0, zs - 0.1);
  for (const yy of [yF, yT]) poner(g, geoCilX(R + 0.05, W - 0.9, 20), std('#0D0E0F', 0.95), 0, yy, R);
  // Faldón de color y franja.
  for (const s of [-1, 1]) {
    caja(g, acento, 0.015, L - 0.5, 0.28, s * (W / 2 + 0.002), 0, zs + 0.05);
    if (!dos) caja(g, acento, 0.015, L - 0.4, 0.1, s * (W / 2 + 0.002), 0, 2.67);
  }
  // Ventanas laterales: banda de vidrio negro enrasado con montantes finos; en el de dos pisos, dos bandas.
  const bandas: [number, number][] = dos ? [[1.15, 1.05], [2.7, 1.25]] : [[1.15, 1.42]];
  const montantes = (y: number, z: number, h: number, sx: number) => caja(g, negro, 0.02, 0.06, h, sx * (W / 2 + 0.012), y, z);
  for (const s of [-1, 1]) for (const [zb, hb] of bandas) {
    const ya = y0 + 0.5;
    const yb = y1 - (dos && zb > 2 ? 0.35 : 0.5);
    caja(g, vidrioCoche(), 0.02, yb - ya, hb, s * (W / 2 + 0.006), (ya + yb) / 2, zb);
    for (let y = ya + 1.35; y < yb - 0.3; y += 1.35) montantes(y, zb, hb, s);
  }
  // Puertas dobles a la derecha (+x, circulación por la derecha): hojas acristaladas con junta, marco y pulsador.
  const puertas = dos ? [[y1 - 1.25, 1.15], [0.3, 1.15]] : [[y1 - 1.3, 1.2], [0.55, 1.2], [yT - 1.55, 1.0]];
  for (const [py, pw] of puertas) {
    caja(g, std('#3A3E42', 0.4, 0.5), 0.03, pw + 0.12, 2.42, W / 2 + 0.01, py, zs + 0.05);
    for (const d of [-1, 1]) {
      caja(g, vidrioCoche(), 0.035, pw / 2 - 0.08, 1.95, W / 2 + 0.02, py + d * pw / 4, zs + 0.35);
      caja(g, std('#9A9EA2', 0.3, 0.8), 0.04, 0.02, 1.2, W / 2 + 0.03, py + d * 0.06, zs + 0.7);
    }
    caja(g, luz('#7CFF9A', 1.0, 0.3), 0.03, 0.1, 0.05, W / 2 + 0.03, py, zs + 2.4);
  }
  // Frontal: parabrisas (en el de dos pisos, también el de la planta alta), indicador de línea, faros y parachoques.
  const yp = y1 + 0.004;
  caja(g, vidrioCoche(), W - 0.22, 0.03, dos ? 1.25 : 1.75, 0, yp, dos ? 0.95 : 1.0);
  caja(g, negro, W - 0.2, 0.03, 0.34, 0, yp + 0.002, dos ? 2.24 : H - 0.5);
  placa(g, matRotulo(dos ? '38  Victoria' : '27  Centro', '#111111', '#FFB21A', 512, 64, 1.6), W - 0.5, 0.26, 0,
    yp + 0.02, dos ? 2.28 : H - 0.46, Math.PI);
  if (dos) caja(g, vidrioCoche(), W - 0.22, 0.03, 1.25, 0, yp, 2.72);
  caja(g, negro, 0.06, 0.03, dos ? 1.25 : 1.75, 0, yp + 0.003, dos ? 0.95 : 1.0);
  for (const sx of [-1, 1]) {
    cajaR(g, std('#2A2D30', 0.2, 0.6), 0.42, 0.06, 0.16, sx * (W / 2 - 0.32), y1 - 0.02, 0.58, 0, 0.3);
    caja(g, luz('#FFF6E0', 2.2, 0.15), 0.34, 0.02, 0.09, sx * (W / 2 - 0.32), y1 + 0.012, 0.62);
    caja(g, luz('#FFB43A', 1.4, 0.2), 0.08, 0.02, 0.06, sx * (W / 2 - 0.08), y1 + 0.012, 0.62);
    // Retrovisores de brazo largo («cuerno»), colgados del techo delante del parabrisas.
    const sp = std('#1E1F21', 0.5, 0.2);
    const zm = dos ? 2.6 : H;
    barra(g, sp, v3(sx * (W / 2 - 0.1), y1 - 0.05, zm - 0.25), v3(sx * (W / 2 + 0.25), y1 + 0.35, zm - 0.45), 0.025, 6);
    barra(g, sp, v3(sx * (W / 2 + 0.25), y1 + 0.35, zm - 0.45), v3(sx * (W / 2 + 0.25), y1 + 0.35, zm - 0.75), 0.025, 6);
    cajaR(g, sp, 0.1, 0.22, 0.4, sx * (W / 2 + 0.25), y1 + 0.35, zm - 1.15, 0, 0.3);
  }
  cajaR(g, negro, W - 0.06, 0.18, 0.32, 0, y1 - 0.04, zs, 0, 0.3);
  caja(g, std('#F4F2EC', 0.4), 0.52, 0.015, 0.11, 0, y1 + 0.055, zs + 0.12);
  // Trasera: rejilla del motor, pilotos verticales, luneta alta y matrícula.
  caja(g, rejillaCoche(), W - 0.6, 0.03, 0.8, 0, y0 - 0.004, 0.55);
  for (const sx of [-1, 1]) cajaR(g, luz('#D3161E', 1.6, 0.35), 0.14, 0.05, 0.75, sx * (W / 2 - 0.12), y0 + 0.02, 0.6, 0, 0.3);
  caja(g, vidrioCoche(), W - 0.5, 0.03, dos ? 1.0 : 0.7, 0, y0 - 0.004, dos ? 2.9 : 1.75);
  cajaR(g, negro, W - 0.06, 0.18, 0.32, 0, y0 + 0.04, zs, 0, 0.3);
  caja(g, std('#F4F2EC', 0.4), 0.52, 0.015, 0.11, 0, y0 - 0.055, zs + 0.45);
  // Techo: equipo de clima y, en el rígido, tapa del motor; en el de dos pisos, solo la rejilla del clima.
  if (dos) caja(g, std('#3A3D40', 0.6, 0.3), 1.4, 1.0, 0.06, 0, y0 + 1.5, H);
  else {
    cajaR(g, std('#D9DBDC', 0.5, 0.2), 1.9, 3.2, 0.22, 0, 1.6, H - 0.02, 0, 0.1);
    for (let k = 0; k < 3; k++) caja(g, std('#3A3D40', 0.6, 0.3), 0.5, 0.5, 0.02, -0.5 + k * 0.5, 1.6, H + 0.19);
    cajaR(g, std('#D9DBDC', 0.5, 0.2), 1.6, 1.4, 0.2, 0, y0 + 1.1, H - 0.02, 0, 0.08);
  }
  // Ruedas: delanteras simples y traseras gemelas (dos llantas por lado).
  for (const sx of [-1, 1]) {
    ruedaCoche(g, R, 0.3, sx * (W / 2 - 0.2), yF, '#C9CDD1');
    ruedaCoche(g, R, 0.3, sx * (W / 2 - 0.2), yT, '#C9CDD1');
    ruedaCoche(g, R, 0.28, sx * (W / 2 - 0.52), yT, '#9EA2A6');
  }
  return normalizar(g, {tipo: 'trafico'});
};

/**
 * Metro elevado: tramo de 60 m de viaducto de acero (como los de Nueva York o Chicago: pórticos de dos pilares
 * remachados cada 15 m, vigas de alma llena, traviesas y dos vías a 9 m) con un tren de dos coches de 18 × 3 m de
 * acero inoxidable con ventanas, puertas y faros.
 */
const pMetroElevado = () => {
  const g = new THREE.Group();
  const acero = std('#4B5A55', 0.6, 0.55);
  const zv = 9;
  const L = 60;
  for (let i = 0; i <= 4; i++) {
    const y = -L / 2 + i * 15;
    for (const s of [-1, 1]) {
      cilindro(g, std('#8A8C88', 0.9), 0.7, 0.7, 0.4, s * 4.2, y, 0, 12);
      caja(g, acero, 0.6, 0.6, zv - 1.2, s * 4.2, y, 0.4);
      for (let k = 0; k < 6; k++) caja(g, acero, 0.66, 0.66, 0.04, s * 4.2, y, 1 + k * 1.2);
      barra(g, acero, v3(s * 4.2, y, zv - 3.5), v3(s * 2.6, y, zv - 1.2), 0.12, 6);
    }
    caja(g, acero, 9.2, 0.8, 1.2, 0, y, zv - 1.2);
  }
  // Vigas longitudinales, traviesas y carriles.
  for (const x of [-3.4, -1.0, 1.0, 3.4]) caja(g, acero, 0.4, L + 1, 1.0, x, 0, zv - 1.0);
  for (const x of [-3.4, 3.4]) for (let k = 0; k < 30; k++) caja(g, acero, 0.42, 0.06, 0.9, x, -L / 2 + k * 2, zv - 0.95);
  const lug: number[][] = [];
  for (let y = -L / 2; y <= L / 2; y += 0.6) lug.push([0, y, zv]);
  repetir(g, memo('traviesaMetro', () => new THREE.BoxGeometry(8.2, 0.22, 0.18).translate(0, 0, 0.09)), std('#4A3B2E', 0.9), lug);
  for (const x of [-2.2 - 0.72, -2.2 + 0.72, 2.2 - 0.72, 2.2 + 0.72]) caja(g, std('#8C8F92', 0.35, 0.85), 0.07, L, 0.15, x, 0, zv + 0.18);
  caja(g, std('#5A5C5E', 0.5, 0.6), 0.12, L, 0.2, -2.2 + 1.1, 0, zv + 0.18);
  barandilla(g, acero, v3(-4.15, -L / 2, zv), v3(-4.15, L / 2, zv), 1.0, 1.2, 0.025);
  barandilla(g, acero, v3(4.15, -L / 2, zv), v3(4.15, L / 2, zv), 1.0, 1.2, 0.025);
  // Tren de dos coches sobre la vía de la derecha.
  const inox = mat('inox', () => new THREE.MeshStandardMaterial({map: lienzo('inox', 64, 256, (c, w, h) => {
    c.fillStyle = '#B9BDC0';
    c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 4) {
      c.fillStyle = x % 8 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.12)';
      c.fillRect(x, 0, 2, h);
    }
  }), roughness: 0.3, metalness: 0.85, vertexColors: true}));
  const zt = zv + 0.35;
  for (const [yc, morro] of [[-9.3, -1], [9.3, 1]] as [number, number][]) {
    const c = new THREE.Group();
    c.position.set(2.2, yc, zt);
    g.add(c);
    poner(c, perfil('cocheMetro', [[-9, 0.6], [9, 0.6], [9.05, 3.2], [8.9, 3.55], [-8.9, 3.55], [-9.05, 3.2]], 3.0, 0.08, 0.6), inox);
    for (const s of [-1, 1]) {
      for (const yy of [-6, -2, 2, 6]) caja(c, vidrioCoche(), 0.02, 1.1, 0.9, s * 1.505, yy, 2.0);
      for (const yy of [-4, 0, 4]) {
        caja(c, std('#8E9295', 0.35, 0.8), 0.02, 1.4, 2.0, s * 1.508, yy, 0.95);
        caja(c, vidrioCoche(), 0.025, 0.9, 0.7, s * 1.51, yy, 1.9);
      }
      caja(c, pintura('#C2412E', 0.2), 0.02, 17.6, 0.12, s * 1.507, 0, 2.95);
    }
    caja(c, vidrioCoche(), 1.0, 0.03, 0.9, 0.6, morro * 9.04, 2.0);
    for (const s of [-1, 1]) caja(c, luz('#FFF6E0', 2, 0.2), 0.2, 0.03, 0.12, s * 1.1, morro * 9.05, 1.0);
    placa(c, matRotulo('7', '#C2412E', '#FFFFFF', 128, 128, 1.2), 0.4, 0.4, -0.6, morro * 9.06, 2.4, morro > 0 ? Math.PI : 0);
    for (const yb of [-6.5, 6.5]) {
      caja(c, std('#2A2B2D', 0.6, 0.5), 2.4, 2.8, 0.45, 0, yb, 0.0);
      for (const d of [-0.95, 0.95]) for (const s of [-1, 1]) poner(c, geoCilX(0.42, 0.14, 16), std('#3B3D40', 0.4, 0.8), s * 0.72, yb + d, 0.12);
    }
    caja(c, std('#9EA2A4', 0.5, 0.6), 2.2, 16, 0.2, 0, 0, 3.55);
  }
  return normalizar(g, {tipo: 'trafico'});
};

/**
 * Bicicleta urbana de 1,75 m (rueda de 28" = 0,7 m): cuadro de tubos, horquilla, ruedas con radios, sillín, manillar,
 * guardabarros, portabultos y cesta. Variante 'ciclista' con una persona pedaleando.
 */
const bici = (g: THREE.Object3D, color = '#2F4A6B') => {
  const cuadro = pintura(color, 0.3);
  const negro = std('#1B1C1E', 0.6);
  const ac = std('#B9BEC2', 0.3, 0.9);
  const R = 0.35;
  const yF = 0.55;
  const yT = -0.53;
  for (const y of [yF, yT]) {
    poner(g, memo('ruedaBici', () => conAO(new THREE.TorusGeometry(R - 0.017, 0.017, 8, 40).rotateY(Math.PI / 2), false)), negro, 0, y, R);
    poner(g, memo('aroBici', () => conAO(new THREE.TorusGeometry(R - 0.04, 0.008, 6, 40).rotateY(Math.PI / 2), false)), ac, 0, y, R);
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      barra(g, ac, v3(0, y, R), v3(0, y + Math.cos(a) * (R - 0.04), R + Math.sin(a) * (R - 0.04)), 0.0025, 3);
    }
    poner(g, geoCilX(0.025, 0.1, 10), ac, 0, y, R);
    // Guardabarros.
    const gb = poner(g, memo('gbBici', () => conAO(new THREE.TorusGeometry(R + 0.03, 0.025, 4, 20, Math.PI * 0.7).rotateY(Math.PI / 2)
      .scale(1.6, 1, 1), false)), cuadro, 0, y, R);
    gb.rotation.x = y > 0 ? 0.25 : Math.PI * 0.05;
  }
  const pedalier = v3(0, 0, 0.3);
  const sillin = v3(0, -0.2, 0.92);
  const direccion = v3(0, 0.42, 0.95);
  const tubo = 0.018;
  barra(g, cuadro, pedalier, v3(0, -0.15, 0.82), tubo, 8);
  barra(g, cuadro, pedalier, v3(0, 0.4, 0.82), tubo, 8);
  barra(g, cuadro, v3(0, -0.12, 0.62), v3(0, 0.4, 0.72), tubo * 0.9, 8);
  barra(g, cuadro, v3(0, 0.4, 0.72), direccion, tubo * 1.2, 8);
  for (const s of [-1, 1]) {
    barra(g, cuadro, v3(s * 0.04, 0, 0.3), v3(s * 0.05, yT, R), 0.01, 6);
    barra(g, cuadro, v3(s * 0.03, -0.15, 0.8), v3(s * 0.05, yT, R), 0.01, 6);
    barra(g, cuadro, v3(s * 0.04, 0.42, 0.8), v3(s * 0.05, yF, R), 0.012, 6);
  }
  barra(g, ac, v3(0, -0.15, 0.8), sillin, 0.012, 6);
  poner(g, perfil('sillin', [[-0.12, 0], [0.12, 0.01], [0.14, 0.04], [-0.1, 0.06], [-0.14, 0.04]], 0.15, 0.02, 0.1), negro, 0, sillin.y, sillin.z);
  barra(g, ac, direccion, v3(0, 0.36, 1.05), 0.012, 6);
  barra(g, ac, v3(-0.3, 0.32, 1.06), v3(0.3, 0.32, 1.06), 0.011, 6);
  for (const s of [-1, 1]) barra(g, negro, v3(s * 0.3, 0.32, 1.06), v3(s * 0.2, 0.32, 1.06), 0.016, 6);
  // Bielas y pedales, plato, cadena, portabultos y cesta.
  poner(g, geoCilX(0.09, 0.01, 18), ac, 0.04, 0, 0.3);
  barra(g, ac, v3(0.06, 0, 0.3), v3(0.06, 0.12, 0.17), 0.01, 6);
  barra(g, ac, v3(-0.06, 0, 0.3), v3(-0.06, -0.12, 0.43), 0.01, 6);
  caja(g, negro, 0.09, 0.05, 0.02, 0.1, 0.12, 0.16);
  caja(g, negro, 0.09, 0.05, 0.02, -0.1, -0.12, 0.42);
  barra(g, negro, v3(0.045, 0.08, 0.34), v3(0.045, yT, R + 0.03), 0.006, 4);
  barra(g, negro, v3(0.045, 0.06, 0.24), v3(0.045, yT, R - 0.03), 0.006, 4);
  caja(g, ac, 0.16, 0.36, 0.015, 0, yT + 0.05, 0.72);
  for (const s of [-1, 1]) barra(g, ac, v3(s * 0.07, yT + 0.2, 0.72), v3(s * 0.05, yT, R + 0.05), 0.006, 4);
  const cesta = std('#6B5B45', 0.9);
  caja(g, cesta, 0.34, 0.26, 0.2, 0, 0.62, 0.86);
};
const pBicicleta = (v = 'urbana') => {
  const g = new THREE.Group();
  bici(g);
  if (v === 'ciclista') {
    // Ciclista: figura sentada y algo inclinada (piernas a los pedales, brazos al manillar).
    const m = std('#FFFFFF', 0.85);
    const partes: THREE.BufferGeometry[] = [];
    const add = (geo: THREE.BufferGeometry, color: string) => {
      const t = teñir(geo.index ? geo.toNonIndexed() : geo.clone(), color, 0.85, 1.8);
      t.deleteAttribute('uv');
      partes.push(t);
    };
    const [arriba, abajo, pies] = ROPA[6];
    add(new THREE.CapsuleGeometry(0.16, 0.34, 4, 12).rotateX(Math.PI / 2).scale(1.1, 0.7, 1).rotateX(0.45).translate(0, -0.05, 1.22), arriba);
    for (const s of [-1, 1]) {
      const cad = v3(s * 0.1, -0.18, 0.98);
      const rod = v3(s * 0.12, s > 0 ? 0.18 : 0.08, s > 0 ? 0.62 : 0.78);
      const pie = v3(s * 0.12, s > 0 ? 0.12 : -0.12, s > 0 ? 0.18 : 0.44);
      for (const [a, b] of [[cad, rod], [rod, pie]]) {
        const d = new THREE.Vector3().subVectors(b, a);
        const geo = new THREE.CapsuleGeometry(0.065, d.length(), 3, 8);
        geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
        geo.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
        add(geo, abajo);
      }
      add(new THREE.BoxGeometry(0.1, 0.24, 0.08).translate(pie.x, pie.y + 0.04, pie.z), pies);
      const hom = v3(s * 0.2, 0.08, 1.4);
      const man = v3(s * 0.26, 0.32, 1.08);
      const d = new THREE.Vector3().subVectors(man, hom);
      const brazo = new THREE.CapsuleGeometry(0.045, d.length(), 3, 8);
      brazo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
      add(brazo.translate((hom.x + man.x) / 2, (hom.y + man.y) / 2, (hom.z + man.z) / 2), arriba);
    }
    add(new THREE.SphereGeometry(0.105, 14, 10).scale(0.92, 1, 1.12).translate(0, 0.15, 1.62), PIEL[1]);
    add(new THREE.SphereGeometry(0.13, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(Math.PI / 2).scale(1, 1.25, 0.9).translate(0, 0.13, 1.66), '#D9D4C8');
    poner(g, mergeGeometries(partes)!, m);
  }
  return normalizar(g, {tipo: 'trafico'});
};

/** Grupo de peatones sobre un trozo de acera de 8 × 5 m: unos caminan, otros esperan. Figuras sobrias, sin rasgos. */
const pPeatones = (v = 'grupo') => {
  const g = new THREE.Group();
  if (v === 'uno') {
    peatones(g, [[0, 0, 0, 3]]);
    return normalizar(g, {tipo: 'trafico'});
  }
  peatones(g, [[-2.6, -1.2, 0.1, 1], [-1.9, 0.9, Math.PI, 2], [-0.6, -0.3, 0.05, 3], [0.3, 1.6, Math.PI + 0.1, 4], [1.2, -1.5, 0, 5],
    [2.4, 0.4, Math.PI / 2, 6, 1], [2.9, 0.9, -Math.PI / 2 - 0.3, 7, 1], [-3.2, 1.8, Math.PI - 0.2, 8], [0.9, 0.2, 0.1, 9]]);
  return normalizar(g, {tipo: 'trafico'});
};

// ── Viviendas por región ──────────────────────────────────────────────────────────────────────────────────────────

type HuecosCasa = {f?: Hueco[]; b?: Hueco[]; i?: Hueco[]; d?: Hueco[]};
/**
 * Cuatro muros de una planta rectangular w × l centrada en (x0, y0), desde z0 y de `alto` m, con sus huecos (f: frente
 * a −y, b: trasera, i: izquierda −x, d: derecha +x; x de cada hueco medido en el muro visto desde fuera) y hastiales
 * opcionales en los muros laterales (`pico`) o en frente y trasera (`picoFB`). Si se pasa V, pone las ventanas.
 */
const cuatroMuros = (g: THREE.Object3D, m: THREE.Material | THREE.Material[], w: number, l: number, alto: number, grosor: number,
  h: HuecosCasa = {}, V?: ReturnType<typeof ventanas>, pico = 0, picoFB = 0, x0 = 0, y0 = 0, z0 = 0) => {
  const lados: [number, number, number, number, Hueco[], number][] = [
    [w, x0, y0 - l / 2, 0, h.f ?? [], picoFB],
    [w, x0, y0 + l / 2, Math.PI, h.b ?? [], picoFB],
    [l - 2 * grosor, x0 - w / 2, y0, -Math.PI / 2, h.i ?? [], pico * (l - 2 * grosor) / l],
    [l - 2 * grosor, x0 + w / 2, y0, Math.PI / 2, h.d ?? [], pico * (l - 2 * grosor) / l],
  ];
  for (const [ancho, x, y, giro, hs2, pc] of lados) {
    pared(g, m, ancho, alto, grosor, x, y, z0, giro, hs2, pc);
    V?.muro(x, y, z0, giro, hs2);
  }
};
/** Huecos de ventana de una fila a las x dadas. */
const fila = (xs: number[], z: number, w: number, h: number, arco = false): Hueco[] => xs.map((x) => ({x, z, w, h, arco}));
/** Interior oscuro de un volumen (que no se vea el cielo por los huecos sin vidrio). */
const interior = (g: THREE.Object3D, w: number, l: number, h: number, x: number, y: number, z: number) =>
  caja(g, std('#2A2622', 1), w, l, h, x, y, z);

/** Buzón de parcela (EE. UU.): caja de bóveda de cañón sobre poste de madera, con banderita. */
const buzonParcela = (g: THREE.Object3D, x: number, y: number, giro = 0) => {
  const b = new THREE.Group();
  b.position.set(x, y, 0);
  b.rotation.z = giro;
  g.add(b);
  caja(b, std('#6B5A45', 0.8), 0.1, 0.1, 1.05, 0, 0, 0);
  poner(b, perfil('buzonRural', [[-0.25, 0], [0.25, 0], [0.25, 0.14], [0.18, 0.2], [0.07, 0.23], [-0.07, 0.23], [-0.18, 0.2], [-0.25, 0.14]]
    .map(([a, c]) => [c - 0.115, a] as [number, number]), 0.48, 0.01, 0.1), pintura('#2B2E33', 0.4), 0, 0, 1.05).rotation.z = Math.PI / 2;
  caja(b, std('#B5221B', 0.5), 0.02, 0.05, 0.2, 0.13, 0.05, 1.12);
};

/**
 * Casa unifamiliar de los suburbios de EE. UU. (estilo colonial, la más común en las urbanizaciones desde 1950):
 * bloque de dos plantas de 12 × 9 m con revestimiento de tablillas de vinilo, cubierta a dos aguas de tejas asfálticas,
 * contraventanas fijas, porche de entrada con columnas, garaje adosado para dos coches con puerta seccional,
 * chimenea de ladrillo en el hastial, parcela de césped con camino de entrada, arbustos, árbol y buzón.
 */
const pCasaSuburbana = (v = 'colonial') => {
  const g = new THREE.Group();
  const azul = v === 'azul';
  const tab = tablas(azul ? '#9FB3C2' : '#E6E3DA');
  const zp = 0.45;
  // Parcela: césped, camino de coches y camino de entrada.
  cajaM(g, cesped(), 30, 32, 0.1, 2, 2, -0.1);
  cajaM(g, hormigonM('#C9C5BC'), 5.6, 18, 0.03, 9.5, -8, 0);
  cajaM(g, hormigonM('#C9C5BC'), 1.2, 9, 0.03, 0, -9.5, 0);
  // Zócalo de hormigón.
  cajaM(g, hormigonM('#B9B4AA'), 12.2, 9.2, zp, 0, 0, 0);
  const hp = 2.9;
  const V = ventanas(g, {marco: '#F4F2EC', hojas: 'contraventanas', colorHojas: azul ? '#F4F2EC' : '#2B2E33', alfeizar: '#F4F2EC', cruz: true, luces: 0.4}, 3);
  const xsF = [-4.6, -2.6, 2.6, 4.6];
  const h: HuecosCasa = {
    f: [...fila(xsF, 0.9, 0.9, 1.5), ...fila([-4.6, -2.6, 0, 2.6, 4.6], hp + 0.9, 0.9, 1.4)],
    b: [...fila([-3.5, 3.5], 0.9, 0.9, 1.5), ...fila([-3.5, 0, 3.5], hp + 0.9, 0.9, 1.4)],
    i: fila([-2, 2], hp + 0.9, 0.9, 1.4),
    d: [],
  };
  const muros = 2 * hp;
  // Hueco de la puerta (sin ventana).
  pared(g, tab, 12, muros, 0.25, 0, -4.5, zp, 0, [...h.f!, {x: 0, z: 0, w: 1.1, h: 2.2}]);
  V.muro(0, -4.5, zp, 0, h.f!);
  pared(g, tab, 12, muros, 0.25, 0, 4.5, zp, Math.PI, h.b!);
  V.muro(0, 4.5, zp, Math.PI, h.b!);
  for (const [s, hs2] of [[-1, h.i!], [1, h.d!]] as [number, Hueco[]][]) {
    pared(g, tab, 8.5, muros, 0.25, s * 6, 0, zp, s * Math.PI / 2, hs2, 3.0 * 8.5 / 9);
    V.muro(s * 6, 0, zp, s * Math.PI / 2, hs2);
  }
  V.fin();
  interior(g, 11.4, 8.4, muros, 0, 0, zp);
  tejado(g, shingle('#55504C'), 'dos', 12, 9, 3.0, 0.5, 0, 0, zp + muros, 0, std('#F4F2EC', 0.6));
  // Esquineras y tabica bajo el alero.
  for (const [x, y] of [[-6, -4.5], [6, -4.5], [-6, 4.5], [6, 4.5]]) caja(g, std('#F4F2EC', 0.6), 0.16, 0.16, muros, x + Math.sign(x) * 0.02, y + Math.sign(y) * 0.02, zp);
  puerta(g, 0, -4.5, zp, 0, 1.1, 2.2, azul ? '#7A2A2A' : '#2B3A55', 'paneles', 0.1, false);
  // Porche: losa, dos escalones, dos columnas y tejadillo.
  cajaM(g, hormigonM('#C9C5BC'), 3.8, 2.0, zp, 0, -5.5, 0);
  for (let i = 0; i < 2; i++) cajaM(g, hormigonM('#C9C5BC'), 2.2, 0.32, zp - i * 0.22 - 0.22, 0, -6.65 - i * 0.3, 0);
  for (const s of [-1, 1]) poner(g, torno('columnaPorche', [[0.001, 0], [0.16, 0], [0.16, 0.12], [0.11, 0.2], [0.1, 2.5], [0.14, 2.56],
    [0.14, 2.64], [0.001, 2.64]], 16), std('#F4F2EC', 0.6), s * 1.7, -6.3, zp);
  caja(g, std('#F4F2EC', 0.6), 3.8, 0.25, 0.3, 0, -6.3, zp + 2.64);
  tejado(g, shingle('#55504C'), 'cuatro', 3.6, 1.9, 0.6, 0.15, 0, -5.55, zp + 2.94);
  // Garaje adosado a la derecha: muros, puerta seccional, cubierta a dos aguas perpendicular.
  const gx = 9.6;
  pared(g, tab, 7.2, 3.0, 0.22, gx, -3.5, 0.1, 0, [{x: 0, z: 0, w: 5.0, h: 2.2}]);
  pared(g, tab, 7.2, 3.0, 0.22, gx, 4.0, 0.1, Math.PI, []);
  pared(g, tab, 7.06, 3.0, 0.22, gx + 3.6, 0.25, 0.1, Math.PI / 2, [{x: 0, z: 0.9, w: 0.9, h: 1.2}], 2.2 * 7.06 / 7.5);
  interior(g, 6.8, 7.2, 3.0, gx, 0.25, 0.1);
  puerta(g, gx, -3.5, 0.1, 0, 5.0, 2.2, '#F4F2EC', 'garaje', 0.1, false);
  tejado(g, shingle('#55504C'), 'dos', 7.5, 7.2, 2.2, 0.35, gx + 0.1, 0.25, 3.1, Math.PI / 2, std('#F4F2EC', 0.6));
  // Chimenea exterior en el hastial izquierdo.
  chimenea(g, ladrillo('#8E4A35'), -6.45, 1.5, 0, muros + zp + 3.6, 1.2, 0.9);
  // Arbustos ante la fachada, árbol en el jardín, buzón y farolillo.
  arboles(g, 'arbusto', [[-4.5, -5.6], [-3.0, -5.7], [3.0, -5.7], [4.5, -5.6], [-6.8, -3.5], [7, 4.8, 0, 0, 1.2]], 11);
  arbol(g, 'tilo', -9.5, -9.5, 0, 0.75, 0.6);
  buzonParcela(g, 7.2, -14.6);
  caja(g, std('#9AA0A4', 0.5, 0.4), 0.9, 0.5, 0.9, -7.0, 2.8, 0);
  return normalizar(g, {tipo: 'vivienda'});
};

/** Mirador (bay window) de planta trapecial: tres paños acristalados con antepecho y cubierta propia. */
const mirador = (g: THREE.Object3D, x: number, y: number, z: number, ancho: number, vuelo: number, alto: number, mMuro: THREE.Material,
  mTecho: THREE.Material, marco = '#F4F2EC') => {
  const b = new THREE.Group();
  b.position.set(x, y, z);
  g.add(b);
  const lado = Math.hypot(vuelo, vuelo);
  const frente = ancho - 2 * vuelo;
  const blanco = std(marco, 0.55);
  // Antepecho de obra, banda de vidrio con montantes y dintel de piedra.
  const paños: [number, number, number, number][] = [[0, -vuelo, frente, 0], [-(frente / 2 + vuelo / 2), -vuelo / 2, lado, -Math.PI / 4],
    [frente / 2 + vuelo / 2, -vuelo / 2, lado, Math.PI / 4]];
  for (const [px, py, w, gi] of paños) {
    caja(b, mMuro, w, 0.25, 0.8, px, py + 0.12, 0, gi);
    caja(b, blanco, w, 0.12, 0.08, px, py + 0.1, 0.8, gi);
    caja(b, vidrio(true), w - 0.1, 0.03, alto - 1.2, px, py + 0.12, 0.88, gi);
    caja(b, blanco, w, 0.18, 0.25, px, py + 0.12, alto - 0.32, gi);
    for (const t of [-0.5, 0.5]) {
      const [mx, my] = enMuro(px, py, gi, t * (w - 0.06), 0.1);
      caja(b, blanco, 0.07, 0.1, alto - 1.2, mx, my, 0.88, gi);
    }
  }
  poner(b, memo(`techoMir${ancho}|${vuelo}`, () => {
    const s = forma([[-ancho / 2 - 0.1, 0], [ancho / 2 + 0.1, 0], [frente / 2 + 0.05, -vuelo - 0.15], [-frente / 2 - 0.05, -vuelo - 0.15]]);
    const geo = new THREE.ExtrudeGeometry(s, {depth: 0.12, bevelEnabled: false});
    return conAO(uvMetros(geo), false);
  }), mTecho, 0, 0, alto - 0.07);
  return b;
};

/**
 * Casas adosadas en hilera, cuatro viviendas. Reino Unido (por defecto): las victorianas de ladrillo de 5 × 9 m,
 * dos plantas, mirador en planta baja, puerta con montante, cubierta continua de pizarra con chimeneas en las
 * medianeras y jardincillo delantero con murete y seto. Países Bajos: de tres plantas con hastial a la calle,
 * ventanales blancos y viga de izado.
 */
const pCasaAdosada = (v = 'reino-unido') => {
  const g = new THREE.Group();
  const n = 4;
  const ancho = 5;
  const W = n * ancho;
  const L = 9;
  const holanda = v === 'paises-bajos';
  const lad = ladrillo(holanda ? '#7A3E2C' : '#9A5A40', holanda ? '#D8D2C4' : '#C9BFAE');
  const piedra = std('#E8E2D4', 0.7);
  // Acera delantera y jardines.
  cajaM(g, acera(), W + 2, 3, 0.15, 0, -L / 2 - 4.5, 0);
  cajaM(g, cesped('#6A8A48'), W, 3, 0.1, 0, -L / 2 - 1.5, 0);
  const hp = holanda ? 3.0 : 2.8;
  const plantas = holanda ? 3 : 2;
  const alto = hp * plantas;
  const V = ventanas(g, {marco: '#F4F2EC', hojas: holanda ? null : 'estor', alfeizar: '#E8E2D4', cruz: true, luces: 0.45, fondo: 0.12}, 5);
  for (let k = 0; k < n; k++) {
    const x = -W / 2 + ancho * (k + 0.5);
    const espejo = k % 2 ? -1 : 1;
    // Fachada: puerta a un lado; el resto, mirador (Reino Unido) o ventanal (Países Bajos).
    const xp = espejo * 1.55;
    const huecos: Hueco[] = [{x: xp, z: 0.3, w: 1.0, h: 2.5}];
    if (holanda) {
      huecos.push({x: -espejo * 0.8, z: 0.9, w: 2.2, h: 1.9});
      for (let j = 1; j < plantas; j++) huecos.push(...fila([-1.3, 0, 1.3], j * hp + 0.6, 0.95, 2.0));
    } else {
      huecos.push({x: -espejo * 0.7, z: 0.3, w: 2.4, h: 2.4});
      huecos.push(...fila([-espejo * 0.7, espejo * 1.55], hp + 0.8, 1.0, 1.6));
    }
    const pico = holanda ? 3.6 : 0;
    pared(g, lad, ancho, alto, 0.3, x, -L / 2, 0.3, 0, huecos, pico);
    V.muro(x, -L / 2, 0.3, 0, huecos.slice(holanda ? 1 : 2));
    pared(g, lad, ancho, alto, 0.3, x, L / 2, 0.3, Math.PI, fila([-1.2, 1.2], 0.9, 1.0, 1.4).concat(fila([-1.2, 1.2], hp + 0.9, 1.0, 1.4)), pico);
    V.muro(x, L / 2, 0.3, Math.PI, fila([-1.2, 1.2], 0.9, 1.0, 1.4).concat(fila([-1.2, 1.2], hp + 0.9, 1.0, 1.4)));
    // Dinteles de piedra sobre los huecos de fachada y escalón de entrada.
    for (const hh of huecos.slice(1)) caja(g, piedra, hh.w + 0.2, 0.12, 0.2, x + hh.x, -L / 2 - 0.04, 0.3 + hh.z + hh.h);
    caja(g, piedra, 1.3, 0.14, 0.25, x + xp, -L / 2 - 0.05, 0.3 + 2.8);
    puerta(g, x + xp, -L / 2, 0.3, 0, 1.0, 2.5, ['#2B3A55', '#6B2A2A', '#2E4A3A', '#1E1F21'][k], holanda ? 'vidriera' : 'paneles', 0.15, false);
    cajaM(g, std('#BDB6A8', 0.8), 1.4, 0.8, 0.3, x + xp, -L / 2 - 0.4, 0);
    if (!holanda) {
      mirador(g, x - espejo * 0.7, -L / 2, 0.3, 2.6, 0.65, 2.9, lad, mat('pizarraM', () => new THREE.MeshStandardMaterial({color: '#4A4E54',
        roughness: 0.6, vertexColors: true})));
      // Murete de ladrillo con albardilla, cancela y seto.
      cajaM(g, lad, ancho - 1.2, 0.25, 0.7, x - espejo * 0.55, -L / 2 - 3.0, 0);
      caja(g, piedra, ancho - 1.1, 0.32, 0.06, x - espejo * 0.55, -L / 2 - 3.0, 0.7);
      arboles(g, 'arbusto', [[x - espejo * 1.6, -L / 2 - 2.4, 0, 0, 0.8], [x - espejo * 0.1, -L / 2 - 2.4, 0, 0, 0.75]], 20 + k);
      cajaM(g, std('#2A2A2A', 0.5, 0.5), 0.9, 0.04, 0.95, x + xp, -L / 2 - 3.0, 0);
    } else {
      // Remate del hastial, viga de izado y cornisa blanca.
      caja(g, std('#F4F2EC', 0.6), ancho - 0.2, 0.2, 0.2, x, -L / 2 - 0.05, 0.3 + alto);
      caja(g, std('#3A2C22', 0.7), 0.15, 0.9, 0.15, x, -L / 2 - 0.3, 0.3 + alto + 2.8);
      tejado(g, tejas('#3A3A3E', false), 'dos', L, ancho, pico, 0.25, x, 0, 0.3 + alto, Math.PI / 2);
      arboles(g, 'arbusto', [[x - espejo * 1.4, -L / 2 - 2.0, 0, 0, 0.7]], 30 + k);
    }
  }
  // Medianeras laterales (ciegas) e interiores.
  for (const s of [-1, 1]) pared(g, lad, L - 0.6, alto, 0.3, s * W / 2, 0, 0.3, s * Math.PI / 2, [], holanda ? 0 : 3.4 * (L - 0.6) / L);
  interior(g, W - 0.6, L - 0.6, alto, 0, 0, 0.3);
  cajaM(g, std('#8C857A', 0.9), W + 0.1, L + 0.1, 0.3, 0, 0, 0);
  V.fin();
  if (!holanda) {
    tejado(g, mat('pizarra', () => {
      const t = texTejas('#4C5056', 10, 12, false).clone();
      t.repeat.set(1 / 2, 1 / 2);
      t.needsUpdate = true;
      return new THREE.MeshStandardMaterial({map: t, bumpMap: t, bumpScale: 1.5, roughness: 0.55, vertexColors: true});
    }), 'dos', W, L, 3.4, 0.25, 0, 0, 0.3 + alto);
    // Chimeneas en las medianeras, sobre la cumbrera, con sus macetas.
    for (let k = 0; k <= n; k++) {
      const x = -W / 2 + k * ancho;
      chimenea(g, lad, x, 0, 0.3 + alto + 2.6, 1.6, 0.9, 1.6);
    }
  }
  return normalizar(g, {tipo: 'vivienda'});
};

/**
 * Casa mediterránea de dos plantas (10 × 9 m): muros encalados, cubierta a cuatro aguas de teja árabe con alero,
 * contraventanas de librillo, puerta en arco, balcón de forja, pérgola con parra, tapia con albardilla de teja,
 * olivo y macetas. Variante 'griega': volumen cúbico encalado con cubierta plana, puertas y ventanas azules.
 */
const pCasaMediterranea = (v = 'espanola') => {
  const g = new THREE.Group();
  const griega = v === 'griega';
  const cal = estuco(griega ? '#F5F3EE' : '#F1ECE2');
  const verde = griega ? '#2C5C9A' : '#3F6B4A';
  // Parcela empedrada y tapia.
  cajaM(g, adoquin('#B8AE9C'), 18, 16, 0.08, 0, -1, -0.08);
  const W = 10;
  const L = 9;
  const hp = 3.0;
  const V = ventanas(g, {marco: griega ? verde : '#E9E4D8', hojas: 'contraventanas', colorHojas: verde, alfeizar: '#E9E4D8', luces: 0.35, fondo: 0.2}, 7);
  const h: HuecosCasa = {
    f: [...fila([-3.2, 3.2], 1.0, 1.0, 1.4), ...fila([-3.2, 3.2], hp + 1.0, 1.0, 1.3)],
    b: [...fila([-2.5, 2.5], 1.0, 1.0, 1.4), ...fila([-2.5, 0, 2.5], hp + 1.0, 1.0, 1.3)],
    i: fila([-1.5, 1.5], hp + 1.0, 0.9, 1.3),
    d: fila([0], 1.0, 1.0, 1.4),
  };
  const frente: Hueco[] = [...h.f!, {x: 0, z: 0, w: 1.3, h: 2.6, arco: true}, {x: 0, z: hp, w: 1.1, h: 2.3}];
  pared(g, cal, W, 2 * hp, 0.4, 0, -L / 2, 0, 0, frente);
  V.muro(0, -L / 2, 0, 0, h.f!);
  pared(g, cal, W, 2 * hp, 0.4, 0, L / 2, 0, Math.PI, h.b!);
  V.muro(0, L / 2, 0, Math.PI, h.b!);
  for (const [s, hs2] of [[-1, h.i!], [1, h.d!]] as [number, Hueco[]][]) {
    pared(g, cal, L - 0.8, 2 * hp, 0.4, s * W / 2, 0, 0, s * Math.PI / 2, hs2);
    V.muro(s * W / 2, 0, 0, s * Math.PI / 2, hs2);
  }
  V.fin();
  interior(g, W - 0.8, L - 0.8, 2 * hp, 0, 0, 0);
  puerta(g, 0, -L / 2, 0, 0, 1.3, 2.6, griega ? verde : '#6B4426', 'arco', 0.2, true);
  // Balcón con puerta vidriera encima de la entrada.
  puerta(g, 0, -L / 2, hp, 0, 1.1, 2.3, griega ? verde : '#6B4426', 'vidriera', 0.2, false);
  balcon(g, 0, -L / 2, hp, 0, 2.2, 0.7, 'forja', estuco('#E9E4D8'));
  // Zócalo pintado y cornisa.
  caja(g, std(griega ? '#D9D6CE' : '#C9B79A', 0.9), W + 0.04, L + 0.04, 0.5, 0, 0, 0);
  if (griega) {
    caja(g, std('#F5F3EE', 0.8), W + 0.1, L + 0.1, 0.5, 0, 0, 2 * hp);
    caja(g, std('#F5F3EE', 0.8), 4.2, 4.2, 2.7, 1.8, 1.4, 2 * hp + 0.5);
    caja(g, std('#F5F3EE', 0.8), 4.4, 4.4, 0.2, 1.8, 1.4, 2 * hp + 3.2);
    barandilla(g, std('#F5F3EE', 0.8), v3(-W / 2 + 0.2, -L / 2 + 0.2, 2 * hp + 0.5), v3(-0.5, -L / 2 + 0.2, 2 * hp + 0.5), 0.6, 0.2, 0.03);
    // Cúpula azul de una capilla doméstica (rasgo de las islas): pequeña, sobre el volumen alto.
    poner(g, memo('cupulaGriega', () => conAO(new THREE.SphereGeometry(1.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), false)),
      std('#2C5C9A', 0.4), 1.8, 1.4, 2 * hp + 3.4);
  } else {
    caja(g, std('#E9E4D8', 0.7), W + 0.3, L + 0.3, 0.15, 0, 0, 2 * hp);
    tejado(g, tejas('#B5623A'), 'cuatro', W, L, 2.6, 0.55, 0, 0, 2 * hp + 0.15, 0, std('#E9E4D8', 0.7));
    chimenea(g, estuco('#F1ECE2'), 2.6, 1.6, 2 * hp + 1.0, 2.2, 0.8, 0.8);
  }
  // Pérgola con parra a la derecha.
  const madera2 = std('#7A5A3A', 0.75);
  for (const [x, y] of [[W / 2 + 0.4, -3.5], [W / 2 + 3.4, -3.5], [W / 2 + 0.4, 1], [W / 2 + 3.4, 1]]) caja(g, madera2, 0.18, 0.18, 2.6, x, y, 0);
  for (const y of [-3.5, 1]) caja(g, madera2, 3.6, 0.15, 0.22, W / 2 + 1.9, y, 2.6);
  for (let i = 0; i < 6; i++) caja(g, madera2, 0.1, 5.2, 0.12, W / 2 + 0.4 + i * 0.6, -1.25, 2.82);
  arboles(g, 'arbusto', [[W / 2 + 1.9, -1.2, 2.65, 0, 1.6], [W / 2 + 0.7, -2.5, 2.7, 0, 1.2], [W / 2 + 2.9, 0.2, 2.7, 0, 1.3]], 41);
  // Tapia delantera con puerta, olivo, macetas y buganvilla.
  const tapia = estuco(griega ? '#F5F3EE' : '#EFE8DA');
  for (const s of [-1, 1]) {
    cajaM(g, tapia, 7.6, 0.35, 1.8, s * 5.2, -8.6, 0);
    caja(g, griega ? std('#F5F3EE', 0.8) : tejas('#B5623A'), 7.8, 0.5, 0.1, s * 5.2, -8.6, 1.8);
  }
  for (const s of [-1, 1]) cajaM(g, tapia, 0.35, 15.6, 1.8, s * 8.85, -0.8, 0);
  cajaM(g, tapia, 18, 0.35, 1.8, 0, 7.0, 0);
  arbol(g, 'olivo', -5.5, -5.5, 0, 1, 1.2);
  for (const [x, y] of [[-1.2, -5.0], [1.2, -5.0], [-3.8, -4.9], [3.8, -4.9]]) {
    poner(g, torno('maceta', [[0.001, 0], [0.2, 0], [0.28, 0.45], [0.3, 0.48], [0.001, 0.48]], 14), std('#B5623A', 0.8), x, y, 0);
    arbol(g, 'arbusto', x, y, 0.4, 0.4);
  }
  poner(g, memo('buganvilla', () => teñir(new THREE.IcosahedronGeometry(1, 3).scale(1.4, 0.5, 1.2).translate(0, 0, 0), '#B83A78', 0.6, 2)),
    std('#FFFFFF', 0.9), -6.5, -8.3, 1.9);
  return normalizar(g, {tipo: 'vivienda'});
};

/**
 * Casa japonesa de dos plantas (10 × 8 m), de las de barrio: planta baja de tablas quemadas (yakisugi) y alta de
 * revoco claro, cubierta a cuatro aguas de teja cerámica gris (kawara) con un leve levante de esquinas, alero
 * intermedio (hisashi) sobre la galería de madera (engawa) con puertas correderas de papel (shoji), jardín de grava
 * con farol de piedra, pino y cerezo, seto y puerta de entrada.
 */
const pCasaJaponesa = () => {
  const g = new THREE.Group();
  const W = 10;
  const L = 8;
  const hp = 2.9;
  cajaM(g, mat('grava', () => {
    const t = texAcera('#B9B4A8', 16, true).clone();
    t.repeat.set(1 / 2, 1 / 2);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({map: t, bumpMap: t, bumpScale: 1, roughness: 1, vertexColors: true});
  }), 22, 20, 0.1, 1, -2, -0.1);
  const madera3 = tablas('#3B332C', true);
  const revoco = estuco('#E8E3D6');
  const zp = 0.5;
  cajaM(g, hormigonM('#A8A49C'), W + 0.2, L + 0.2, zp, 0, 0, 0);
  const V = ventanas(g, {marco: '#5A5A58', hojas: null, alfeizar: null, cruz: true, luces: 0.4, fondo: 0.08}, 9);
  // Planta baja: correderas de shoji a lo largo del frente (galería) y ventanas en los demás lados.
  const hb: HuecosCasa = {
    f: [{x: -1.0, z: 0, w: 5.4, h: 2.1}, {x: 3.5, z: 0, w: 1.2, h: 2.1}],
    b: fila([-2.5, 2.5], 0.9, 1.6, 1.1),
    i: fila([0], 0.9, 1.6, 1.1),
    d: fila([-1.5, 1.5], 0.9, 1.2, 1.1),
  };
  cuatroMuros(g, madera3, W, L, hp, 0.2, {...hb, f: []}, undefined, 0, 0, 0, 0, zp);
  // (Frente: muro aparte para poder abrir la galería sin ventanas.)
  g.children.splice(g.children.length - 4, 1);
  pared(g, madera3, W, hp, 0.2, 0, -L / 2, zp, 0, hb.f!);
  for (const k of ['b', 'i', 'd'] as const) {
    const [x, y, gi] = k === 'b' ? [0, L / 2, Math.PI] : k === 'i' ? [-W / 2, 0, -Math.PI / 2] : [W / 2, 0, Math.PI / 2];
    V.muro(x, y, zp, gi, hb[k]!);
  }
  // Shoji: bastidor de madera clara con cuadrícula sobre papel que brilla de noche.
  const papel = mat('shoji', () => {
    const t = lienzo('shoji', 128, 256, (c, w, h) => {
      c.fillStyle = '#EFE9D8';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#A88A62';
      c.lineWidth = 3;
      for (let x = 0; x <= w; x += w / 4) {
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, h);
        c.stroke();
      }
      for (let y = 0; y <= h; y += h / 8) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(w, y);
        c.stroke();
      }
      c.lineWidth = 8;
      c.strokeRect(0, 0, w, h);
    });
    const m = new THREE.MeshStandardMaterial({map: t, emissiveMap: t, emissive: '#FFD9A0', emissiveIntensity: 0, roughness: 0.9, vertexColors: true});
    m.userData.luzDia = 0;
    m.userData.luzNoche = 0.9;
    return m;
  });
  for (let i = 0; i < 6; i++) placa(g, papel, 0.9, 2.05, -3.7 + 0.9 * (i + 0.5), -L / 2 + 0.12 - (i % 2) * 0.04, zp);
  puerta(g, 3.5, -L / 2, zp, 0, 1.2, 2.1, '#6B5A45', 'corredera', 0.1, false);
  // Galería (engawa) y alero intermedio.
  const tarima = madera('#A88A62', 1.2);
  cajaM(g, tarima, 6.6, 1.2, 0.08, -1.0, -L / 2 - 0.6, zp - 0.05);
  for (const x of [-4.2, -1.0, 2.2]) caja(g, std('#5A4A3A', 0.8), 0.12, 0.12, zp, x, -L / 2 - 1.1, 0);
  for (const x of [-4.2, 2.2]) caja(g, std('#6B5A45', 0.8), 0.12, 0.12, 2.3, x, -L / 2 - 1.1, zp);
  poner(g, geoTejadoOriental(W + 0.6, 3.0, W + 0.6, 0.01, 0.6, 0.05), tejas('#5B5F63', false), 0, -L / 2 + 0.1, zp + 2.35);
  // Planta alta: revoco y ventanas correderas con barandilla en el frente.
  const ha: HuecosCasa = {f: fila([-3, 0, 3], 0.6, 1.6, 1.5), b: fila([-2.5, 2.5], 0.9, 1.6, 1.1), i: fila([0], 0.9, 1.2, 1.1), d: fila([0], 0.9, 1.2, 1.1)};
  cuatroMuros(g, revoco, W, L, hp, 0.2, ha, V, 0, 0, 0, 0, zp + hp);
  caja(g, std('#3B332C', 0.8), W + 0.06, L + 0.06, 0.15, 0, 0, zp + hp);
  V.fin();
  for (const x of [-3, 0, 3]) barandilla(g, std('#4A4E52', 0.4, 0.6), v3(x - 0.85, -L / 2 - 0.12, zp + hp + 0.5), v3(x + 0.85, -L / 2 - 0.12, zp + hp + 0.5), 0.5, 0.1, 0.012);
  interior(g, W - 0.4, L - 0.4, 2 * hp, 0, 0, zp);
  poner(g, geoTejadoOriental(W + 1.6, L + 1.6, 3.0, 0.01, 2.6, 0.35), tejas('#4E5357', false), 0, 0, zp + 2 * hp);
  caja(g, std('#3A3D40', 0.6), 3.4, 0.35, 0.3, 0, 0, zp + 2 * hp + 2.55);
  // Jardín: farol de piedra (tōrō), losas de paso, pino, cerezo, seto, cancela.
  const piedra = std('#9C988E', 0.9);
  const t = new THREE.Group();
  t.position.set(-6.0, -6.5, 0);
  g.add(t);
  cilindro(t, piedra, 0.35, 0.3, 0.2, 0, 0, 0, 6);
  cilindro(t, piedra, 0.1, 0.1, 0.7, 0, 0, 0.2, 8);
  cilindro(t, piedra, 0.3, 0.3, 0.12, 0, 0, 0.9, 6);
  caja(t, luz('#FFD9A0', 1.5, 0.05), 0.32, 0.32, 0.32, 0, 0, 1.02);
  poner(t, memo('sombreroToro', () => conAO(new THREE.ConeGeometry(0.55, 0.32, 6).rotateX(Math.PI / 2).translate(0, 0, 0.16), false)), piedra, 0, 0, 1.34);
  poner(t, geoCil(0.06, 0.03, 0.15, 8), piedra, 0, 0, 1.66);
  repetir(g, memo('losaPaso', () => new THREE.CylinderGeometry(0.35, 0.38, 0.06, 9).rotateX(Math.PI / 2).translate(0, 0, 0.03)), piedra,
    [[3.5, -5.2], [3.7, -6.3], [3.4, -7.4], [3.8, -8.5], [3.5, -9.6], [3.6, -10.7]].map(([x, y]) => [x, y, 0]));
  arbol(g, 'pino', -7.5, 2.5, 0, 0.45, 0.4);
  arbol(g, 'cerezo', 7.5, -7.5, 0, 0.9);
  for (const s of [-1, 1]) arboles(g, 'arbusto', Array.from({length: 7}, (_, i) => [s * (3.4 + i * 1.15) - (s < 0 ? 0 : 0) + (s > 0 ? 1.5 : -0.6), -12.2, 0, 0, 0.9]), 51 + s);
  for (const s of [-1, 1]) caja(g, std('#3B332C', 0.8), 0.18, 0.18, 1.9, 3.6 + s * 0.8, -12.2, 0);
  caja(g, std('#3B332C', 0.8), 2.0, 0.25, 0.15, 3.6, -12.2, 1.9);
  caja(g, std('#9AA0A4', 0.5, 0.4), 0.8, 0.3, 0.6, W / 2 + 0.3, 1.5, 0);
  return normalizar(g, {tipo: 'vivienda'});
};

/**
 * Bloque soviético de paneles prefabricados (serie de 9 plantas de los años 70, como la II-49 o la 1-464 alargada):
 * 60 × 12 m y 26 m, cuatro portales, paneles de 3 × 2,8 m con juntas selladas, una ventana por panel, columna de
 * escalera con ventanas a media planta, balcones de antepecho de hormigón en la trasera con cerramientos de vidrio
 * dispares (como en la realidad), marquesinas en los portales, casetones de ascensor y antenas en la cubierta, y patio
 * con árboles, bancos y coches.
 */
const pBloquePaneles = () => {
  const g = new THREE.Group();
  const W = 60;
  const L = 12;
  const hp = 2.8;
  const n = 9;
  const z0 = 0.6;
  const alto = n * hp;
  const panel = panelH('#CBC6BA', 3.0, 2.8);
  cajaM(g, asfalto('#55575A'), W + 10, 9, 0.05, 0, -L / 2 - 4.5, -0.05);
  cajaM(g, cesped('#6E8A4A'), W + 10, 12, 0.05, 0, L / 2 + 6, -0.05);
  cajaM(g, hormigonM('#8E8A82'), W + 0.2, L + 0.2, z0, 0, 0, 0);
  const V = ventanas(g, {marco: '#E8E6E0', hojas: null, alfeizar: '#9C988F', cruz: true, luces: 0.45, fondo: 0.14}, 13);
  const escaleras = [2, 7, 12, 17];
  const frente: Hueco[] = [];
  const trasera: Hueco[] = [];
  const r = azar(19);
  const balcones: [number, number][] = [];
  for (let i = 0; i < 20; i++) {
    const x = -W / 2 + 1.5 + i * 3;
    const esc = escaleras.includes(i);
    for (let j = 0; j < n; j++) {
      if (esc) {
        if (j > 0) frente.push({x, z: j * hp - 0.4, w: 1.0, h: 1.1});
      } else frente.push({x, z: j * hp + 0.85, w: 1.5, h: 1.45});
      if (!esc && i % 2 === 0 && j > 0) {
        trasera.push({x: -x - 0.3, z: j * hp + 0.05, w: 2.1, h: 2.25});
        balcones.push([x, j]);
      } else if (!esc) trasera.push({x: -x, z: j * hp + 0.85, w: 1.5, h: 1.45});
    }
  }
  pared(g, panel, W, alto, 0.35, 0, -L / 2, z0, 0, [...frente, ...escaleras.map((i) => ({x: -W / 2 + 1.5 + i * 3, z: 0, w: 1.6, h: 2.3}))]);
  V.muro(0, -L / 2, z0, 0, frente);
  pared(g, panel, W, alto, 0.35, 0, L / 2, z0, Math.PI, trasera);
  V.muro(0, L / 2, z0, Math.PI, trasera);
  const lat = fila([-3, 3], 0.85, 0.9, 1.4);
  const latTodas: Hueco[] = [];
  for (let j = 0; j < n; j++) latTodas.push(...lat.map((h) => ({...h, z: j * hp + 0.85})));
  for (const s of [-1, 1]) {
    pared(g, panel, L - 0.7, alto, 0.35, s * W / 2, 0, z0, s * Math.PI / 2, latTodas);
    V.muro(s * W / 2, 0, z0, s * Math.PI / 2, latTodas);
  }
  V.fin();
  interior(g, W - 0.7, L - 0.7, alto, 0, 0, z0);
  // Balcones traseros: losa, antepecho de hormigón y, en unos cuantos, cerramiento de vidrio con marco de color.
  const hormigonB = hormigonM('#BDB8AC');
  const cierres = ['#E8E6E0', '#7A5A3A', '#B8BCC0', '#E8E6E0', '#5A6A7A'];
  for (const [x, j] of balcones) {
    const yb = L / 2;
    const zb = z0 + j * hp;
    cajaM(g, hormigonB, 3.2, 1.2, 0.16, x, yb + 0.6, zb - 0.16);
    cajaM(g, hormigonB, 3.2, 0.1, 1.05, x, yb + 1.15, zb);
    for (const s of [-1, 1]) cajaM(g, hormigonB, 0.1, 1.1, 1.05, x + s * 1.55, yb + 0.6, zb);
    if (r() < 0.45) {
      const col = cierres[(r() * cierres.length) | 0];
      caja(g, vidrio(r() < 0.4), 3.1, 0.04, 1.5, x, yb + 1.15, zb + 1.05);
      caja(g, std(col, 0.6), 3.2, 0.12, 0.1, x, yb + 1.15, zb + 2.55);
      for (const t of [-1.55, -0.52, 0.52, 1.55]) caja(g, std(col, 0.6), 0.06, 0.08, 1.5, x + t, yb + 1.15, zb + 1.05);
    }
  }
  // Portales: escalones, puerta metálica y marquesina de hormigón.
  for (const i of escaleras) {
    const x = -W / 2 + 1.5 + i * 3;
    puerta(g, x, -L / 2, z0, 0, 1.6, 2.3, '#6B4A35', 'doble', 0.15, false);
    cajaM(g, hormigonM('#A8A49C'), 2.6, 1.8, z0, x, -L / 2 - 0.9, 0);
    cajaM(g, hormigonM('#A8A49C'), 2.8, 1.6, 0.18, x, -L / 2 - 0.8, z0 + 2.6);
    placa(g, matRotulo(`${escaleras.indexOf(i) + 1}`, '#1E4A7A', '#FFFFFF', 128, 128), 0.3, 0.3, x + 1.1, -L / 2 - 0.01, z0 + 2.2);
    banco(g, x + 2.6, -L / 2 - 2.2, 0, 0);
  }
  // Cubierta: peto, casetones de ascensor y antenas de televisión.
  const zt = z0 + alto;
  caja(g, std('#5B5A57', 0.9), W - 0.4, L - 0.4, 0.05, 0, 0, zt);
  for (const s of [-1, 1]) {
    cajaM(g, panel, W, 0.3, 0.8, 0, s * (L / 2 - 0.15), zt);
    cajaM(g, panel, 0.3, L, 0.8, s * (W / 2 - 0.15), 0, zt);
  }
  for (const i of escaleras) {
    const x = -W / 2 + 1.5 + i * 3;
    cajaM(g, hormigonM('#B5B0A4'), 3.2, 4.0, 2.6, x, -1, zt);
    for (let k = 0; k < 2; k++) {
      const a = cilindro(g, galvanizado(), 0.025, 0.025, 3.2, x + 2.5 + k * 1.2, 2.5, zt, 6);
      void a;
      for (let q = 0; q < 4; q++) barra(g, galvanizado(), v3(x + 2.5 + k * 1.2 - 0.5, 2.5, zt + 2.4 + q * 0.2), v3(x + 2.5 + k * 1.2 + 0.5, 2.5, zt + 2.4 + q * 0.2), 0.008, 4);
    }
  }
  // Patio: árboles detrás, coches aparcados delante.
  arboles(g, 'tilo', Array.from({length: 7}, (_, i) => [-27 + i * 9, L / 2 + 6 + (i % 2) * 2.5]), 23);
  cochesSimples(g, Array.from({length: 11}, (_, i) => [-26 + i * 5.2 + (i > 5 ? 2 : 0), -L / 2 - 6.5, 0, Math.PI / 2 + (r() - 0.5) * 0.05]).filter((_, i) => i % 3 !== 1), 29);
  return normalizar(g, {tipo: 'vivienda'});
};

/**
 * Edificio haussmanniano (París, 1853-1870): 20 m de fachada a la calle y 14 de fondo, planta baja con comercios y
 * entresuelo almohadillados, portal de carruajes en arco, planta noble (2.ª) y 5.ª con balcón corrido de forja, el
 * resto con barandillas de balcón francés, cornisa y mansarda de zinc a unos 45-70° con buhardillas y largas
 * chimeneas sobre las medianeras. Alturas según el reglamento de 1859 (cornisa a 17,5–20 m según el ancho de la calle).
 */
const pHaussmann = () => {
  const g = new THREE.Group();
  const W = 20;
  const L = 14;
  const piedra = silleria('#E4D9C3', 4);
  const almohadillado = matT('almoh', () => texSilleria('#DCCFB6', 8, 3), 4, 4, {relieve: 2.5});
  const estucoM = estuco('#DCD2C0');
  cajaM(g, acera('#BDB6A8'), W + 2, 4, 0.15, 0, -L / 2 - 2, 0);
  const bahias = Array.from({length: 7}, (_, i) => -W / 2 + W / 14 + i * W / 7);
  const niveles = [0, 3.8, 6.4, 9.6, 12.6, 15.5, 18.2];
  // Planta baja y entresuelo (almohadillados): escaparates y portal.
  const pb: Hueco[] = bahias.map((x, i) => (i === 3 ? {x, z: 0, w: 2.6, h: 3.6, arco: true} : {x, z: 0.1, w: 2.0, h: 3.3}));
  const ent: Hueco[] = bahias.filter((_, i) => i !== 3).map((x) => ({x, z: 0.55, w: 1.1, h: 1.6}));
  pared(g, almohadillado, W, 6.4, 0.5, 0, -L / 2, 0, 0, [...pb, ...ent]);
  // Pisos: balcones franceses (vanos hasta el suelo).
  const pisos: Hueco[] = [];
  for (let j = 2; j <= 5; j++) for (const x of bahias) pisos.push({x, z: niveles[j] - 6.4 + 0.12, w: 1.2, h: j === 5 ? 2.0 : 2.3});
  pared(g, piedra, W, 18.2 - 6.4, 0.5, 0, -L / 2, 6.4, 0, pisos);
  const V = ventanas(g, {marco: '#EDE8DD', hojas: 'enrollable', colorHojas: '#D8D0C0', alfeizar: null, cruz: true, luces: 0.45, fondo: 0.25,
    forja: true}, 31);
  V.muro(0, -L / 2, 6.4, 0, pisos.filter((h) => h.z > 2));
  const Ve = ventanas(g, {marco: '#EDE8DD', hojas: null, alfeizar: '#E4D9C3', cruz: true, luces: 0.5, fondo: 0.25}, 33);
  Ve.muro(0, -L / 2, 0, 0, ent);
  // Patio de manzana: fachada trasera de revoco con ventanas sencillas; medianeras ciegas.
  const tras: Hueco[] = [];
  for (let j = 1; j <= 5; j++) for (const x of [-7, -3.5, 0, 3.5, 7]) tras.push({x, z: niveles[j] + 0.9, w: 1.1, h: 1.7});
  pared(g, estucoM, W, 18.2, 0.4, 0, L / 2, 0, Math.PI, tras);
  Ve.muro(0, L / 2, 0, Math.PI, tras);
  for (const s of [-1, 1]) pared(g, estucoM, L - 0.9, 18.2, 0.4, s * W / 2, 0, 0, s * Math.PI / 2, []);
  V.fin();
  Ve.fin();
  interior(g, W - 0.8, L - 0.8, 18.2, 0, 0, 0);
  // Escaparates (vidrio con carpintería oscura), toldos y rótulos genéricos; portal de madera.
  const toldos = ['#7A2A2A', '#2F4A3A', '#2F3E5A', '#7A2A2A', '#5A4A3A', '#2F4A3A'];
  const nombres = ['CAFÉ', 'BOULANGERIE', 'LIBRAIRIE', 'FLEURS', 'PHARMACIE', 'BRASSERIE'];
  bahias.forEach((x, i) => {
    if (i === 3) {
      puerta(g, x, -L / 2, 0, 0, 2.6, 3.6, '#1E3A2E', 'arco', 0.35, false);
      return;
    }
    const k = i > 3 ? i - 1 : i;
    puerta(g, x, -L / 2, 0.1, 0, 2.0, 3.3, '#2A2C2E', 'tienda', 0.3, false);
    const t = poner(g, memo('toldoH', () => conAO(new THREE.PlaneGeometry(2.3, 1.3).translate(0, -0.65, 0), false)), mat(`toldo${toldos[k]}`, () =>
      new THREE.MeshStandardMaterial({color: toldos[k], roughness: 0.85, side: THREE.DoubleSide, vertexColors: true})), x, -L / 2 - 0.05, 3.55);
    t.rotation.x = -0.5;
    placa(g, matRotulo(nombres[k], toldos[k], '#F2EDE2', 512, 96, 0.8), 1.9, 0.32, x, -L / 2 - 0.27, 3.47);
  });
  // Impostas, balcones corridos de la 2.ª y la 5.ª, cornisa de remate.
  for (const z of [3.8, 6.4, 9.6, 12.6, 15.5]) caja(g, std('#E9DFCB', 0.75), W + 0.06, 0.2, 0.18, 0, -L / 2 - 0.08, z - 0.18);
  for (const z of [6.4, 15.5]) balcon(g, 0, -L / 2, z, 0, W - 0.4, 0.85, 'forja', piedra);
  // Ménsulas bajo los balcones.
  repetir(g, memo('mensula', () => conAO(uvMetros(extruirYZ(forma([[0, 0], [0, -0.55], [-0.5, -0.12], [-0.85, -0.05], [-0.85, 0]]), 0.22)), false)),
    std('#E4D9C3', 0.8), [6.4, 15.5].flatMap((z) => [-9.6, -6.4, -3.2, 0, 3.2, 6.4, 9.6].map((x) => [x, -L / 2, z - 0.16])));
  caja(g, std('#E9DFCB', 0.7), W + 0.5, 0.9, 0.55, 0, -L / 2 + 0.15, 18.2);
  caja(g, std('#E9DFCB', 0.7), W + 0.3, 0.6, 0.18, 0, -L / 2 + 0.15, 18.75);
  // Mansarda de zinc con buhardillas y cubierta superior.
  const zincM = zinc('#7D8A92');
  tejado(g, zincM, 'mansarda', W - 0.2, L - 0.2, 4.4, 0, 0, 0, 18.4);
  bahias.forEach((x) => {
    const b = new THREE.Group();
    b.position.set(x, -L / 2 + 0.55, 18.95);
    g.add(b);
    pared(b, piedra, 1.4, 2.0, 0.2, 0, 0, 0, 0, [{x: 0, z: 0.25, w: 0.85, h: 1.45, arco: true}]);
    caja(b, zincM, 1.4, 1.8, 2.0, 0, 1.1, 0);
    tejado(b, zincM, 'dos', 1.9, 1.6, 0.7, 0.08, 0, 0.95, 2.0, Math.PI / 2);
    const vb = ventanas(b, {marco: '#EDE8DD', hojas: null, alfeizar: '#E4D9C3', cruz: true, luces: 0.5, fondo: 0.1}, 35 + x);
    vb.muro(0, 0, 0, 0, [{x: 0, z: 0.25, w: 0.85, h: 1.45, arco: true}]);
    vb.fin();
  });
  // Medianeras con sus chimeneas corridas y conductos de barro.
  for (const s of [-1, 1]) {
    cajaM(g, estucoM, 0.9, L - 3, 3.0, s * (W / 2 - 0.45), 0.5, 18.4 + 2.2);
    const lug: number[][] = [];
    for (let k = 0; k < 9; k++) lug.push([s * (W / 2 - 0.45), -4.6 + k * 1.25 + 0.5, 18.4 + 5.2]);
    repetir(g, geoCil(0.12, 0.1, 0.55, 10), std('#A35A3E', 0.8), lug);
  }
  // Árboles de alineación y farolas en la acera.
  arboles(g, 'platano', [[-7, -L / 2 - 2.8, 0.15], [7, -L / 2 - 2.8, 0.15]], 37);
  farola(g, 0, -L / 2 - 3.6, 0.15, 'clasica');
  return normalizar(g, {tipo: 'vivienda'});
};

/**
 * Casas de piedra rojiza de Nueva York (brownstones de Brooklyn, 1860-1890): hilera de tres de 6,1 m (20 pies) de
 * fachada y 15 m de fondo, cuatro plantas sobre semisótano, escalinata de entrada (stoop) con barandillas de
 * fundición, dinteles con guardapolvo, cornisa de ménsulas, verja del patio inglés, acera con alcorques y árboles.
 */
const pBrownstone = () => {
  const g = new THREE.Group();
  const Wb = 6.1;
  const n = 3;
  const W = Wb * n;
  const L = 15;
  const piedra = silleria('#86604C', 4);
  const piedraOsc = matT('brownBase', () => texSilleria('#6E4E3E', 6, 3), 4, 4, {relieve: 2});
  const lad = ladrillo('#8A4A36');
  const ferro = std('#1C1D1E', 0.45, 0.6);
  cajaM(g, acera('#B5AEA2'), W + 1, 5, 0.15, 0, -L / 2 - 2.5, 0);
  caja(g, std('#9C978E', 0.8), W + 1, 0.3, 0.15, 0, -L / 2 - 5, 0);
  const niveles = [0, 1.7, 5.2, 8.4, 11.4, 14.1];
  const V = ventanas(g, {marco: '#2B2420', hojas: 'estor', colorHojas: '#E9E1CF', alfeizar: '#7B5A48', cruz: true, luces: 0.5, fondo: 0.2}, 41);
  for (let k = 0; k < n; k++) {
    const x = -W / 2 + Wb * (k + 0.5);
    const sx = k % 2 ? -1 : 1;
    const xs = [-1.9 * sx, 0.15 * sx, 2.1 * sx];
    const sotano: Hueco[] = [{x: xs[1], z: 0.45, w: 1.0, h: 1.0}, {x: xs[2], z: 0.45, w: 1.0, h: 1.0}];
    pared(g, piedraOsc, Wb, 1.7, 0.45, x, -L / 2, 0, 0, sotano);
    V.muro(x, -L / 2, 0, 0, sotano);
    const arriba: Hueco[] = [{x: xs[0], z: 0, w: 1.3, h: 3.0, arco: true}, ...fila(xs.slice(1), 0.45, 1.0, 2.6)];
    for (const z of [4.2, 7.4]) arriba.push(...fila(xs, z, 1.0, 1.95));
    arriba.push(...fila(xs, 10.35, 1.0, 1.6));
    const arr = arriba;
    pared(g, piedra, Wb, 14.1 - 1.7, 0.45, x, -L / 2, 1.7, 0, arr);
    V.muro(x, -L / 2, 1.7, 0, arr.slice(1));
    // Dinteles con guardapolvo sobre cada vano.
    for (const h of arr.slice(1)) caja(g, std('#7B5A48', 0.8), h.w + 0.36, 0.22, 0.3, x + h.x, -L / 2 - 0.1, 1.7 + h.z + h.h);
    // Puerta de entrada doble con montante, bajo un frontón sobre ménsulas.
    puerta(g, x + xs[0], -L / 2, 1.7, 0, 1.3, 3.0, '#3A2418', 'arco', 0.3, false);
    caja(g, std('#7B5A48', 0.8), 1.9, 0.4, 0.3, x + xs[0], -L / 2 - 0.2, 1.7 + 3.1);
    for (const s of [-1, 1]) caja(g, std('#7B5A48', 0.8), 0.18, 0.35, 0.7, x + xs[0] + s * 0.85, -L / 2 - 0.17, 1.7 + 2.4);
    // Escalinata: 9 peldaños de 19 × 28 cm hasta el rellano, muretes de piedra con barandilla de fundición.
    const ys = -L / 2;
    const yx = x + xs[0];
    cajaM(g, piedra, 1.8, 1.2, 1.7, yx, ys - 0.6, 0);
    for (let i = 0; i < 9; i++) cajaM(g, piedra, 1.6, 0.3, 1.7 - 0.19 * (i + 1) + 0.01, yx, ys - 1.35 - i * 0.28, 0);
    for (const s of [-1, 1]) {
      const xb = yx + s * 0.88;
      poner(g, memo('murStoop', () => conAO(uvMetros(extruirYZ(forma([[0, 0], [0, 2.0], [-1.2, 2.0], [-3.8, 0.35], [-3.8, 0]]), 0.22)), true, 0.8, 2)),
        piedra, xb, ys, 0);
      barandilla(g, ferro, v3(xb, ys - 3.7, 0.4), v3(xb, ys - 1.2, 2.05), 0.95, 0.13, 0.014);
      poner(g, torno('pomoStoop', [[0.001, 0], [0.12, 0], [0.1, 0.9], [0.16, 1.0], [0.06, 1.15], [0.001, 1.18]], 12), ferro, xb, ys - 3.8, 0.15);
    }
    // Verja del patio inglés (areaway) y cubos de basura.
    const xa0 = yx + sx * 1.0;
    const xa1 = x + sx * Wb / 2 - sx * 0.1;
    barandilla(g, ferro, v3(xa0, ys - 1.6, 0.15), v3(xa1, ys - 1.6, 0.15), 1.0, 0.13, 0.013);
    for (const t of [0.3, 0.9]) cilindro(g, std('#4A4E4A', 0.6), 0.28, 0.3, 0.85, x + sx * (Wb / 2 - t), ys - 0.6, 0.15, 14);
    // Cornisa de ménsulas (chapa o madera pintada).
    caja(g, std('#3B2C24', 0.7), Wb, 0.75, 0.55, x, -L / 2 - 0.3, 14.1 + 0.15);
    caja(g, std('#3B2C24', 0.7), Wb, 0.85, 0.12, x, -L / 2 - 0.35, 14.8);
    for (let q = 0; q < 6; q++) caja(g, std('#33261F', 0.7), 0.16, 0.6, 0.45, x - Wb / 2 + 0.4 + q * (Wb - 0.8) / 5, -L / 2 - 0.38, 14.1 + 0.2);
    caja(g, std('#3B2C24', 0.7), Wb, 0.5, 0.15, x, -L / 2 - 0.2, 14.1);
  }
  V.fin();
  // Fachada trasera de ladrillo, medianeras y cubierta plana con chimeneas.
  const tras: Hueco[] = [];
  for (let j = 0; j < 5; j++) for (let k = 0; k < n; k++) tras.push(...fila([-W / 2 + Wb * (k + 0.5) - 1.3, -W / 2 + Wb * (k + 0.5) + 1.3], niveles[j] + 0.8, 1.0, 1.7));
  const Vt = ventanas(g, {marco: '#F0EDE6', hojas: null, alfeizar: '#9C8E80', cruz: true, luces: 0.4}, 43);
  pared(g, lad, W, 14.9, 0.4, 0, L / 2, 0, Math.PI, tras.map((h) => ({...h, x: -h.x})));
  Vt.muro(0, L / 2, 0, Math.PI, tras.map((h) => ({...h, x: -h.x})));
  Vt.fin();
  for (const s of [-1, 1]) pared(g, lad, L - 0.85, 14.9, 0.4, s * W / 2, 0, 0, s * Math.PI / 2, []);
  interior(g, W - 0.8, L - 0.8, 14.8, 0, 0, 0);
  caja(g, std('#3A3836', 0.95), W - 0.4, L - 0.4, 0.05, 0, 0, 14.75);
  for (let k = 0; k <= n; k++) chimenea(g, lad, -W / 2 + k * Wb, 2, 14.9, 1.2, 0.6, 1.4);
  // Árboles en alcorque y farola.
  for (const x of [-6, 4]) {
    alcorque(g, x, -L / 2 - 4.2, 0.15);
    arbol(g, 'tilo', x, -L / 2 - 4.2, 0.15, 0.8);
  }
  hidrante(g, -1.2, -L / 2 - 4.6, 0.15, 'eeuu');
  return normalizar(g, {tipo: 'vivienda'});
};

/**
 * Fachada de torre en textura (para lo alto, donde los huecos uno a uno no compensan): 8 módulos de 3,3 m por 6
 * plantas de 2,75 m por tesela, con canto de forjado, antepecho, ventanas con cortinas variadas y montante; la
 * emisión enciende de noche un reparto aleatorio de ventanas.
 */
const texTorre = (color: string, vidrioC = '#3A4A55', noche = false) => lienzo(`torre${color}${vidrioC}${noche}`, 1024, 768, (c, w, h) => {
  const r = azar(hs(color) + 77);
  const mw = w / 8;
  const mh = h / 6;
  c.fillStyle = noche ? '#000000' : color;
  c.fillRect(0, 0, w, h);
  if (!noche) manchas(c, w, h, r, 30, 0.08);
  for (let j = 0; j < 6; j++) for (let i = 0; i < 8; i++) {
    const x = i * mw;
    const y = j * mh;
    if (!noche) {
      c.fillStyle = mezcla(color, '#000000', 0.12);
      c.fillRect(x, y + mh - 14, mw, 14);
      c.fillStyle = 'rgba(255,255,255,0.15)';
      c.fillRect(x, y + mh - 14, mw, 2);
    }
    const vx = x + mw * 0.1;
    const vy = y + mh * 0.18;
    const vw = mw * 0.8;
    const vh = mh * 0.52;
    if (noche) {
      if (r() < 0.38) {
        c.fillStyle = r() < 0.7 ? '#FFD9A0' : '#DDEBFF';
        c.fillRect(vx + 3, vy + 3, vw - 6, vh - 6);
      }
      continue;
    }
    c.fillStyle = '#D9D6CF';
    c.fillRect(vx - 3, vy - 3, vw + 6, vh + 6);
    const gr = c.createLinearGradient(0, vy, 0, vy + vh);
    gr.addColorStop(0, '#9FB4C0');
    gr.addColorStop(0.4, vidrioC);
    gr.addColorStop(1, mezcla(vidrioC, '#000000', 0.4));
    c.fillStyle = gr;
    c.fillRect(vx, vy, vw, vh);
    // Cortinas a un lado o a los dos, de colores apagados.
    const cort = ['#E6DFD0', '#CFC6B5', '#B9C3C8', '#D8C9B0'][(r() * 4) | 0];
    c.fillStyle = cort;
    if (r() < 0.6) c.fillRect(vx, vy, vw * (0.15 + r() * 0.3), vh);
    if (r() < 0.4) c.fillRect(vx + vw * (0.7 - r() * 0.2), vy, vw * 0.3, vh);
    c.fillStyle = '#D9D6CF';
    c.fillRect(vx + vw / 2 - 2, vy, 4, vh);
    c.fillRect(vx, vy + vh * 0.25, vw, 3);
  }
  if (!noche) grano(c, w, h, r, 20000, 0.05, 1.5);
});
const matTorre = (color: string, vidrioC = '#3A4A55') => mat(`torre${color}${vidrioC}`, () => {
  const t = texTorre(color, vidrioC).clone();
  t.repeat.set(1 / 26.4, 1 / 16.5);
  t.needsUpdate = true;
  const e = texTorre(color, vidrioC, true).clone();
  e.repeat.set(1 / 26.4, 1 / 16.5);
  e.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({map: t, emissiveMap: e, emissive: '#FFFFFF', emissiveIntensity: 0, roughness: 0.75, vertexColors: true});
  m.userData.luzDia = 0;
  m.userData.luzNoche = 1.2;
  return m;
});

/**
 * Torre residencial asiática (vivienda pública en cruz como las de Hong Kong o Singapur): 36 plantas de 2,75 m
 * (≈100 m) sobre un podio comercial de 3 plantas, planta en cruz de 36 × 13 m por brazo, aparatos de aire
 * acondicionado bajo las ventanas, miradores, jardín sobre el podio, depósitos de agua y corona en la cubierta.
 */
const pTorreAsiatica = () => {
  const g = new THREE.Group();
  const zp = 12;
  const n = 36;
  const alto = n * 2.75;
  const brazo = 36;
  const ancho = 13;
  // Podio: escaparates, banda de rótulos abstractos y cubierta ajardinada.
  const tiendas = mat('tiendasPodio', () => {
    const t = lienzo('tiendas', 1024, 256, (c, w, h) => {
      const r = azar(83);
      c.fillStyle = '#3A3D40';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) {
        const x = i * 128;
        c.fillStyle = ['#C9452E', '#E2C14A', '#2E5E8A', '#3E7A5A', '#8A3E6A', '#D98A3A'][(r() * 6) | 0];
        c.fillRect(x + 6, 10, 116, 44);
        c.fillStyle = 'rgba(255,255,255,0.85)';
        c.fillRect(x + 20, 26, 40 + r() * 50, 12);
        const gr = c.createLinearGradient(0, 70, 0, h);
        gr.addColorStop(0, '#E8DCC0');
        gr.addColorStop(1, '#9A8E78');
        c.fillStyle = gr;
        c.fillRect(x + 8, 70, 112, h - 76);
        c.fillStyle = 'rgba(0,0,0,0.25)';
        c.fillRect(x + 62, 70, 4, h - 76);
      }
    });
    t.repeat.set(1 / 32, 1 / 4);
    const m = new THREE.MeshStandardMaterial({map: t, emissiveMap: t, emissive: '#FFFFFF', emissiveIntensity: 0.15, roughness: 0.5, vertexColors: true});
    m.userData.luzDia = 0.15;
    m.userData.luzNoche = 0.9;
    return m;
  });
  cajaM(g, [tiendas, tiendas, tiendas, tiendas, std('#8E8A82'), std('#8E8A82')], 52, 48, 4.2, 0, 0, 0);
  cajaM(g, matTorre('#D8D2C4', '#4A5A62'), 52, 48, zp - 4.2, 0, 0, 4.2);
  caja(g, std('#ECE8DE', 0.6), 52.6, 48.6, 0.4, 0, 0, 4.2);
  caja(g, std('#ECE8DE', 0.6), 52.4, 48.4, 0.5, 0, 0, zp - 0.3);
  cajaM(g, cesped('#6F8F4A'), 50, 46, 0.25, 0, 0, zp + 0.2);
  arboles(g, 'tilo', [[-20, -18], [-12, -20], [14, -19], [20, -14], [-20, 16], [19, 18], [-8, 20]].map(([x, y]) => [x, y, zp + 0.45, 0, 0.55]), 85);
  // Torre en cruz: dos prismas con la fachada en textura.
  const fach = matTorre('#E3DED2');
  const techoT = std('#9C9890', 0.9);
  const z1 = zp + 0.45;
  for (const [w, l] of [[brazo, ancho], [ancho, brazo]]) cajaM(g, [fach, fach, fach, fach, techoT, techoT], w, l, alto, 0, 0, z1);
  // Aparatos de aire acondicionado y miradores en las fachadas (instanciados).
  const r = azar(87);
  const ac: number[][] = [];
  const mir: number[][] = [];
  const caras: [number, number, number, number, number][] = [];
  // Caras exteriores: [x0, y0, dirección x, dirección y, largo] recorridas con la normal hacia fuera.
  for (const s of [-1, 1]) {
    caras.push([-brazo / 2, s * ancho / 2, 1, 0, brazo], [s * ancho / 2, -brazo / 2, 0, 1, brazo]);
    caras.push([s * brazo / 2, -ancho / 2, 0, 1, ancho], [-ancho / 2, s * brazo / 2, 1, 0, ancho]);
  }
  for (const [x0, y0, dx, dy, largo] of caras) {
    const nx = dy === 0 ? 0 : Math.sign(x0);
    const ny = dx === 0 ? 0 : Math.sign(y0);
    const giro = Math.atan2(ny, nx) + Math.PI / 2;
    for (let m = 0; m < Math.floor(largo / 3.3); m++) {
      const t = 1.65 + m * 3.3;
      const px = x0 + dx * t;
      const py = y0 + dy * t;
      // Lo que cae dentro del otro brazo (rincones) no es fachada exterior.
      if (Math.abs(px) < ancho / 2 - 0.1 && Math.abs(py) < ancho / 2 - 0.1) continue;
      for (let j = 0; j < n; j++) {
        if (r() < 0.32) ac.push([px + nx * 0.28 + (r() - 0.5) * 1.2 * dx, py + ny * 0.28 + (r() - 0.5) * 1.2 * dy, z1 + j * 2.75 + 0.15, giro]);
        if (m % 4 === 1 && j % 1 === 0) mir.push([px + nx * 0.25, py + ny * 0.25, z1 + j * 2.75 + 0.45, giro]);
      }
    }
  }
  repetir(g, memo('aireAcond', () => new RoundedBoxGeometry(0.8, 0.5, 0.55, 1, 0.04).translate(0, 0, 0.275)), std('#D9D6CF', 0.6, 0.1), ac);
  repetir(g, memo('mirador', () => {
    const p: THREE.BufferGeometry[] = [new THREE.BoxGeometry(2.6, 0.5, 0.12).translate(0, 0, 0).toNonIndexed(),
      new THREE.BoxGeometry(2.6, 0.5, 0.12).translate(0, 0, 1.6).toNonIndexed()];
    for (const pp of p) pp.deleteAttribute('uv');
    return mergeGeometries(p)!;
  }), std('#ECE8DE', 0.6), mir);
  // Cubierta: peto, casetones, depósitos de agua y corona de lamas.
  const zt = z1 + alto;
  for (const [w, l] of [[brazo, ancho], [ancho, brazo]]) caja(g, std('#ECE8DE', 0.6), w + 0.3, l + 0.3, 1.2, 0, 0, zt);
  cajaM(g, hormigonM('#CFCAC0'), 10, 10, 5.5, 0, 0, zt);
  for (const [x, y] of [[-12, 0], [12, 0], [0, -12], [0, 12]]) {
    cajaM(g, std('#7A8A92', 0.5, 0.4), 4.5, 3.5, 3.0, x, y, zt + 1.2);
    caja(g, std('#5A6A72', 0.5, 0.4), 4.7, 3.7, 0.15, x, y, zt + 4.2);
  }
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    caja(g, std('#ECE8DE', 0.6), 0.3, 0.8, 4.5, Math.cos(a) * 5.6, Math.sin(a) * 5.6, zt + 5.5, a);
  }
  cilindro(g, galvanizado(), 0.15, 0.06, 12, 0, 0, zt + 5.5, 8);
  cajaM(g, asfalto(), 70, 64, 0.05, 0, 0, -0.05);
  return normalizar(g, {tipo: 'vivienda'});
};

/**
 * Asentamiento informal (tratado con respeto y sin dramatismo): manzana de 30 × 26 m con viviendas autoconstruidas
 * de una a tres plantas, estructura de hormigón con relleno de ladrillo hueco visto o revocado y pintado, cubiertas
 * de losa con esperas de armadura y depósitos de agua, o de chapa ondulada; escaleras exteriores, callejones de
 * hormigón y postes con el tendido eléctrico.
 */
const pAsentamiento = () => {
  const g = new THREE.Group();
  const r = azar(97);
  cajaM(g, hormigonM('#A39D90'), 32, 28, 0.08, 0, 0, -0.08);
  const ladH = ladrillo('#B5643C', '#A8A196');
  const pinturas = ['#D9C9A3', '#9EC1C9', '#E3B3A0', '#C9D3B0', '#E8E2D2', '#B9B4D0'];
  const horm = std('#A8A49C', 0.9);
  const tanque = std('#2E5E9A', 0.6);
  const parcelas: [number, number, number, number][] = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const w = 5.4 + r() * 1.4;
    const l = 5.6 + r() * 1.6;
    parcelas.push([-11.4 + i * 7.6 + (r() - 0.5) * 0.6, -8.4 + j * 8.4 + (r() - 0.5) * 0.6, w, l]);
  }
  parcelas.forEach(([x, y, w, l], k) => {
    const pisos = 1 + Math.floor(r() * 3);
    const revocada = r() < 0.45;
    const m = revocada ? estuco(pinturas[(r() * pinturas.length) | 0]) : ladH;
    const hp = 2.6;
    const V = ventanas(g, {marco: '#4A4E52', hojas: null, alfeizar: revocada ? '#C9C4B8' : null, cruz: true, luces: 0.4, fondo: 0.08,
      forja: r() < 0.4}, 100 + k);
    for (let p = 0; p < pisos; p++) {
      // Las plantas altas a veces retranqueadas (crecen por fases).
      const ww = p > 0 && r() < 0.4 ? w - 1.2 : w;
      const dx = (w - ww) / 2;
      const z = p * hp;
      const huecos: HuecosCasa = {f: fila([-ww / 4, ww / 4], 1.0, 0.9, 1.0), b: fila([0], 1.0, 0.9, 1.0), i: fila([0], 1.1, 0.7, 0.8),
        d: r() < 0.5 ? fila([0], 1.1, 0.7, 0.8) : []};
      if (p === 0) huecos.f = [{x: -ww / 4, z: 0, w: 0.9, h: 2.1}, ...fila([ww / 4], 1.0, 1.0, 1.0)];
      cuatroMuros(g, m, ww, l, hp, 0.15, {...huecos, f: p === 0 ? fila([ww / 4], 1.0, 1.0, 1.0) : huecos.f}, V, 0, 0, x - dx, y, z);
      if (p === 0) {
        g.children.splice(g.children.length - 4, 1);
        pared(g, m, ww, hp, 0.15, x - dx, y - l / 2, z, 0, huecos.f);
        puerta(g, x - dx - ww / 4, y - l / 2, 0, 0, 0.9, 2.1, ['#4A5A6A', '#6A4A3A', '#3A4A3A', '#7A7A72'][k % 4], 'paneles', 0.08, false);
      }
      interior(g, ww - 0.3, l - 0.3, hp, x - dx, y, z);
      if (!revocada) {
        // Pórtico de hormigón visto: pilares en las esquinas y zuncho en cada forjado.
        for (const [px, py] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) caja(g, horm, 0.22, 0.22, hp, x - dx + px * (ww / 2 - 0.06), y + py * (l / 2 - 0.06), z);
      }
      caja(g, horm, ww + 0.06, l + 0.06, 0.22, x - dx, y, z + hp - 0.11);
    }
    V.fin();
    const zt = pisos * hp + 0.11;
    if (r() < 0.6) {
      // Losa con esperas de armadura y depósito de agua.
      const lug: number[][] = [];
      for (const [px, py] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let q = 0; q < 4; q++) lug.push([x + px * (w / 2 - 0.15) + (q % 2) * 0.08, y + py * (l / 2 - 0.15) + (q >> 1) * 0.08, zt]);
      repetir(g, memo('espera', () => new THREE.CylinderGeometry(0.008, 0.008, 0.9, 4).rotateX(Math.PI / 2).translate(0, 0, 0.45)), std('#6A4A3A', 0.7, 0.4), lug);
      cilindro(g, tanque, 0.55, 0.5, 1.1, x + w / 4, y + l / 4, zt, 16);
      cilindro(g, tanque, 0.3, 0.3, 0.1, x + w / 4, y + l / 4, zt + 1.1, 16);
      if (r() < 0.5) barandilla(g, std('#4A4E52', 0.5, 0.5), v3(x - w / 2 + 0.1, y - l / 2 + 0.1, zt), v3(x + w / 2 - 0.1, y - l / 2 + 0.1, zt), 0.9, 0.15, 0.012);
    } else {
      // Cubierta de chapa ondulada a un agua sobre correas.
      const t = poner(g, geoCajaM(w + 0.4, l + 0.5, 0.04), chapa('#9EA4A6', 0.6 + r() * 0.6), x, y, zt + 0.3);
      t.rotation.x = 0.08;
      for (const q of [-1, 0, 1]) caja(g, std('#5A4A3A', 0.8), w, 0.08, 0.1, x, y + q * l * 0.4, zt + 0.15 + q * 0.2);
    }
    // Escalera exterior en algunas, pegada a un costado.
    if (pisos > 1 && r() < 0.6) {
      const sx = r() < 0.5 ? -1 : 1;
      for (let q = 0; q < 14; q++) caja(g, horm, 0.9, 0.3, 0.19 * (q + 1), x + sx * (w / 2 + 0.45), y - l / 2 + 0.4 + q * 0.28, 0);
      barandilla(g, std('#4A4E52', 0.5, 0.5), v3(x + sx * (w / 2 + 0.88), y - l / 2 + 0.3, 0.2), v3(x + sx * (w / 2 + 0.88), y - l / 2 + 4.2, 2.66), 0.9, 0.2, 0.012);
    }
  });
  // Postes de madera y tendido eléctrico entre ellos y las casas.
  const postes = [[-15, -12.5], [-15, 12.5], [15, -12.5], [15, 12.5], [0, -12.8]];
  for (const [x, y] of postes) {
    cilindro(g, std('#6B5A45', 0.85), 0.13, 0.1, 8, x, y, 0, 8);
    caja(g, std('#6B5A45', 0.85), 1.4, 0.12, 0.12, x, y, 7.4);
  }
  const cable = std('#151515', 0.6);
  for (const [a, b] of [[0, 1], [2, 3], [0, 4], [4, 2]]) for (const d of [-0.6, 0, 0.6]) {
    barra(g, cable, v3(postes[a][0] + d, postes[a][1], 7.5), v3(postes[b][0] + d, postes[b][1], 7.5), 0.012, 3);
  }
  for (const [px, py] of [[-11.4, -11.5], [-3.8, -11.5], [3.8, -11.5], [11.4, -11.5]]) barra(g, cable, v3(0, -12.8, 7.3), v3(px, py, 2.6), 0.01, 3);
  arboles(g, 'arbusto', [[-7.6, -12.6], [7.8, 12.6], [13.2, -3.8]], 99);
  arbol(g, 'olivo', 15.2, 3.5, 0, 0.9);
  return normalizar(g, {tipo: 'vivienda'});
};

/**
 * Villa del Golfo (Emiratos, Catar, Arabia Saudí): parcela tapiada de 32 × 28 m con portón, casa de dos plantas
 * (18 × 12 m) de revoco color arena, porche de entrada de doble altura con arcos, ventanas en arco con celosías de
 * madera (mashrabiya), torre de viento (barjeel), peto almenado escalonado, palmeras, alberca y un todoterreno.
 */
const pVilla = () => {
  const g = new THREE.Group();
  const arena = estuco('#E3D3B5');
  const claro = std('#EFE4CE', 0.75);
  cajaM(g, adoquin('#D6CAB2'), 32, 28, 0.08, 0, 0, -0.08);
  const W = 18;
  const L = 12;
  const hp = 3.8;
  const y0 = 2;
  const V = ventanas(g, {marco: '#6B4A2E', hojas: null, alfeizar: '#EFE4CE', cruz: true, luces: 0.45, fondo: 0.25}, 111);
  const f: Hueco[] = [...fila([-7, -4.2, 4.2, 7], 0.8, 1.3, 2.3, true), ...fila([-7, -4.2, 0, 4.2, 7], hp + 0.8, 1.3, 2.3, true)];
  const h: HuecosCasa = {f: f, b: [...fila([-6, -2, 2, 6], 0.8, 1.3, 2.0, true), ...fila([-6, -2, 2, 6], hp + 0.8, 1.3, 2.0, true)],
    i: [...fila([-3, 3], 0.8, 1.3, 2.0, true), ...fila([-3, 3], hp + 0.8, 1.3, 2.0, true)], d: fila([-3, 3], hp + 0.8, 1.3, 2.0, true)};
  pared(g, arena, W, 2 * hp, 0.4, 0, y0 - L / 2, 0, 0, [...f, {x: 0, z: 0, w: 2.0, h: 3.0, arco: true}]);
  V.muro(0, y0 - L / 2, 0, 0, f);
  pared(g, arena, W, 2 * hp, 0.4, 0, y0 + L / 2, 0, Math.PI, h.b!);
  V.muro(0, y0 + L / 2, 0, Math.PI, h.b!);
  for (const [s, hs2] of [[-1, h.i!], [1, h.d!]] as [number, Hueco[]][]) {
    pared(g, arena, L - 0.8, 2 * hp, 0.4, s * W / 2, y0, 0, s * Math.PI / 2, hs2);
    V.muro(s * W / 2, y0, 0, s * Math.PI / 2, hs2);
  }
  V.fin();
  interior(g, W - 0.8, L - 0.8, 2 * hp, 0, y0, 0);
  puerta(g, 0, y0 - L / 2, 0, 0, 2.0, 3.0, '#5A3A22', 'arco', 0.25, true);
  // Celosías de madera delante de las ventanas altas.
  const celosia = mat('mashrabiya', () => new THREE.MeshStandardMaterial({map: lienzo('mashrabiya', 128, 256, (c, w, hh) => {
    c.fillStyle = '#5A3A22';
    c.fillRect(0, 0, w, hh);
    c.fillStyle = '#2A1A10';
    for (let y = 6; y < hh; y += 16) for (let x = 6; x < w; x += 16) {
      c.beginPath();
      c.arc(x + ((y / 16) % 2 ? 8 : 0), y, 5, 0, Math.PI * 2);
      c.fill();
    }
    c.strokeStyle = '#7A5A3A';
    c.lineWidth = 6;
    c.strokeRect(0, 0, w, hh);
  }), roughness: 0.8, vertexColors: true}));
  for (const x of [-7, -4.2, 4.2, 7]) {
    caja(g, celosia, 1.6, 0.35, 2.3, x, y0 - L / 2 - 0.2, hp + 0.6);
    caja(g, std('#5A3A22', 0.8), 1.8, 0.5, 0.15, x, y0 - L / 2 - 0.25, hp + 2.9);
  }
  // Porche de doble altura: pantalla de tres arcos, columnas y losa.
  const yp = y0 - L / 2 - 3.2;
  pared(g, arena, 9, 2 * hp, 0.5, 0, yp, 0, 0, fila([-2.8, 0, 2.8], 0, 2.2, 5.6, true));
  for (const s of [-1, 1]) cajaM(g, arena, 0.5, 2.8, 2 * hp, s * 4.25, yp + 1.7, 0);
  caja(g, claro, 9.4, 3.6, 0.35, 0, yp + 1.6, 2 * hp);
  for (const x of [-4.1, -1.4, 1.4, 4.1]) poner(g, torno('columnaVilla', [[0.001, 0], [0.3, 0], [0.3, 0.3], [0.22, 0.4], [0.2, 5.3], [0.28, 5.45],
    [0.3, 5.6], [0.001, 5.6]], 16), claro, x, yp - 0.05, 0);
  // Cornisa, peto con almenas escalonadas y torre de viento.
  caja(g, claro, W + 0.3, L + 0.3, 0.3, 0, y0, 2 * hp);
  const almena = memo('almena', () => conAO(uvMetros(extruirXZ(forma([[-0.35, 0], [0.35, 0], [0.35, 0.35], [0.2, 0.35], [0.2, 0.65], [0.08, 0.65],
    [0.08, 0.9], [-0.08, 0.9], [-0.08, 0.65], [-0.2, 0.65], [-0.2, 0.35], [-0.35, 0.35]]), 0.3)), true, 0.8, 0.9));
  const lugA: number[][] = [];
  for (let x = -W / 2 + 0.5; x <= W / 2 - 0.4; x += 1.0) for (const s of [-1, 1]) lugA.push([x, y0 + s * (L / 2 - 0.15) - 0.15, 2 * hp + 0.3, 0]);
  for (let y = -L / 2 + 1.5; y <= L / 2 - 1.4; y += 1.0) for (const s of [-1, 1]) lugA.push([s * (W / 2 - 0.15) + 0.15 * s, y0 + y, 2 * hp + 0.3, Math.PI / 2]);
  repetir(g, almena, std('#E3D3B5', 0.85), lugA);
  const bx = W / 2 - 2.2;
  const by = y0 + L / 2 - 2.2;
  const ranuras: Hueco[] = fila([-0.9, -0.3, 0.3, 0.9], 1.2, 0.3, 3.0);
  for (const [gi, dx, dy] of [[0, 0, -1.5], [Math.PI, 0, 1.5], [-Math.PI / 2, -1.5, 0], [Math.PI / 2, 1.5, 0]] as [number, number, number][]) {
    pared(g, arena, 3.0, 5.0, 0.25, bx + dx, by + dy, 2 * hp + 0.3, gi, ranuras);
  }
  caja(g, std('#2A2622', 1), 2.6, 2.6, 4.8, bx, by, 2 * hp + 0.3);
  caja(g, claro, 3.4, 3.4, 0.3, bx, by, 2 * hp + 5.3);
  // Tapia perimetral con portón, palmeras, alberca y todoterreno.
  for (const s of [-1, 1]) {
    cajaM(g, arena, 13, 0.4, 2.8, s * 9.5, -13.8, 0);
    cajaM(g, arena, 0.4, 28, 2.8, s * 15.8, 0, 0);
    caja(g, claro, 13.2, 0.55, 0.15, s * 9.5, -13.8, 2.8);
    cajaM(g, arena, 0.9, 0.9, 3.4, s * 3.1, -13.8, 0);
  }
  cajaM(g, arena, 32, 0.4, 2.8, 0, 13.8, 0);
  caja(g, std('#5A3A22', 0.6, 0.3), 5.3, 0.12, 2.6, 0, -13.85, 0);
  for (const [x, y] of [[-12, -10], [-12.5, 8], [12, 9], [-7.5, -9.8]]) arbol(g, 'palmera', x, y, 0, 0.85, x);
  cajaM(g, std('#EFE4CE', 0.7), 9, 4.6, 0.3, 10, -9.5, 0);
  caja(g, agua('#3E8FA3'), 8.4, 4.0, 0.05, 10, -9.5, 0.25);
  const coche = cocheReal('suv', '#F1F1EE');
  coche.position.set(-4, -9.5, 0);
  coche.rotation.z = 0.15;
  g.add(coche);
  return normalizar(g, {tipo: 'vivienda'});
};

// ── Interiores, puertas y ventanas ────────────────────────────────────────────────────────────────────────────────

/** Muebles a medida real (todas las cotas en metros, base en z; giro 0 = el frente del mueble mira a −y). */
const muebles = {
  sofa(g: THREE.Object3D, x: number, y: number, z: number, giro = 0, color = '#5E6B78', largo = 2.1) {
    const s = new THREE.Group();
    s.position.set(x, y, z);
    s.rotation.z = giro;
    g.add(s);
    const tela = std(color, 0.95);
    cajaR(s, tela, largo, 0.9, 0.42, 0, 0, 0.06, 0, 0.12);
    cajaR(s, tela, largo, 0.24, 0.48, 0, 0.33, 0.42, 0, 0.3);
    for (const sx of [-1, 1]) cajaR(s, tela, 0.22, 0.9, 0.62, sx * (largo / 2 - 0.11), 0, 0.06, 0, 0.3);
    const n = largo > 1.5 ? 3 : 1;
    const w = (largo - 0.44) / n;
    for (let i = 0; i < n; i++) cajaR(s, std(mezcla(color, '#FFFFFF', 0.08), 0.95), w - 0.02, 0.62, 0.14, -largo / 2 + 0.22 + w * (i + 0.5), -0.08, 0.48, 0, 0.35);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) caja(s, std('#3A2C22', 0.6), 0.05, 0.05, 0.06, sx * (largo / 2 - 0.08), sy * 0.38, 0);
    cajaR(s, std('#C9A86A', 0.9), 0.42, 0.14, 0.38, -largo / 2 + 0.5, 0.18, 0.52, 0, 0.4).rotation.x = -0.25;
  },
  mesa(g: THREE.Object3D, x: number, y: number, z: number, w: number, l: number, h: number, color = '#8A5F3C') {
    const m = std(color, 0.55);
    cajaR(g, m, w, l, 0.04, x, y, z + h - 0.04, 0, 0.3);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) caja(g, m, 0.05, 0.05, h - 0.04, x + sx * (w / 2 - 0.06), y + sy * (l / 2 - 0.06), z);
  },
  silla(g: THREE.Object3D, x: number, y: number, z: number, giro = 0, color = '#8A5F3C') {
    const s = new THREE.Group();
    s.position.set(x, y, z);
    s.rotation.z = giro;
    g.add(s);
    const m = std(color, 0.55);
    cajaR(s, m, 0.44, 0.44, 0.04, 0, 0, 0.44, 0, 0.3);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) caja(s, m, 0.035, 0.035, sy > 0 ? 0.9 : 0.44, sx * 0.19, sy * 0.19, 0);
    caja(s, m, 0.4, 0.03, 0.28, 0, 0.2, 0.6);
  },
  cama(g: THREE.Object3D, x: number, y: number, z: number, giro = 0, ancho = 1.6, colcha = '#7A8FA0') {
    const s = new THREE.Group();
    s.position.set(x, y, z);
    s.rotation.z = giro;
    g.add(s);
    const madera2 = std('#9A7350', 0.6);
    cajaR(s, madera2, ancho + 0.08, 2.1, 0.3, 0, 0, 0.05, 0, 0.1);
    cajaR(s, madera2, ancho + 0.12, 0.08, 1.0, 0, 1.06, 0.05, 0, 0.2);
    cajaR(s, std('#F0EDE6', 0.9), ancho, 2.0, 0.22, 0, 0, 0.35, 0, 0.2);
    cajaR(s, std(colcha, 0.95), ancho + 0.06, 1.45, 0.08, 0, -0.3, 0.52, 0, 0.3);
    const n = ancho > 1.2 ? 2 : 1;
    for (let i = 0; i < n; i++) cajaR(s, std('#F6F3EC', 0.95), ancho / n - 0.12, 0.4, 0.14, -ancho / 2 + (ancho / n) * (i + 0.5), 0.75, 0.56, 0, 0.45);
  },
  mesilla(g: THREE.Object3D, x: number, y: number, z: number, lampara = true) {
    cajaR(g, std('#9A7350', 0.6), 0.45, 0.4, 0.5, x, y, z, 0, 0.1);
    caja(g, std('#C9B48A', 0.4, 0.6), 0.12, 0.02, 0.02, x, y - 0.205, z + 0.38);
    if (lampara) {
      cilindro(g, std('#D9D4C8', 0.5), 0.07, 0.05, 0.25, x, y, z + 0.5, 12);
      cilindro(g, luz('#FFE7C4', 1.2, 0.4), 0.15, 0.1, 0.2, x, y, z + 0.75, 16);
    }
  },
  armario(g: THREE.Object3D, x: number, y: number, z: number, giro = 0, w = 1.8, h = 2.2, color = '#E8E2D6') {
    const s = new THREE.Group();
    s.position.set(x, y, z);
    s.rotation.z = giro;
    g.add(s);
    cajaR(s, std(color, 0.6), w, 0.6, h, 0, 0, 0, 0, 0.03);
    const puertas = Math.round(w / 0.6);
    for (let i = 1; i < puertas; i++) caja(s, std('#8C877C', 0.6), 0.01, 0.01, h - 0.1, -w / 2 + (w / puertas) * i, -0.301, 0.05);
    for (let i = 0; i < puertas; i++) caja(s, std('#9A9A96', 0.3, 0.8), 0.02, 0.03, 0.3, -w / 2 + (w / puertas) * (i + 0.5) + (i % 2 ? -0.22 : 0.22) * (w / puertas) / 0.6, -0.31, h * 0.45);
  },
  estanteria(g: THREE.Object3D, x: number, y: number, z: number, giro = 0, w = 1.2, h = 2.0) {
    const s = new THREE.Group();
    s.position.set(x, y, z);
    s.rotation.z = giro;
    g.add(s);
    const m = std('#E9E4D8', 0.6);
    for (const sx of [-1, 1]) caja(s, m, 0.03, 0.32, h, sx * (w / 2 - 0.015), 0, 0);
    caja(s, m, w, 0.02, h, 0, 0.15, 0);
    const baldas = Math.floor(h / 0.38);
    const r = azar(hs(`${x}${y}`));
    const libros: number[][] = [];
    const cols: THREE.Color[] = [];
    const tonos = ['#7A2A2A', '#2F4A6B', '#C9A86A', '#3E5A3A', '#D9D4C8', '#5A4A6A', '#1E1F21', '#B5622E'];
    for (let j = 0; j <= baldas; j++) {
      caja(s, m, w, 0.32, 0.025, 0, 0, j * (h - 0.03) / baldas);
      if (j === baldas) continue;
      let bx = -w / 2 + 0.05;
      while (bx < w / 2 - 0.08) {
        const ancho = 0.025 + r() * 0.035;
        const alto = 0.2 + r() * 0.1;
        if (r() < 0.85) {
          libros.push([bx + ancho / 2, 0.02, j * (h - 0.03) / baldas + 0.025, 0, 1]);
          cols.push(new THREE.Color(tonos[(r() * tonos.length) | 0]));
        }
        bx += ancho + 0.004;
        void alto;
      }
    }
    repetir(s, memo('libro', () => new THREE.BoxGeometry(0.035, 0.24, 0.26).translate(0, 0, 0.13)), std('#FFFFFF', 0.8), libros, (i) => cols[i]);
  },
  alfombra(g: THREE.Object3D, x: number, y: number, z: number, w: number, l: number, color: string) {
    const m = mat(`alfombra${color}`, () => new THREE.MeshStandardMaterial({map: lienzo(`alf${color}`, 256, 256, (c, ww, hh) => {
      c.fillStyle = color;
      c.fillRect(0, 0, ww, hh);
      c.strokeStyle = mezcla(color, '#FFFFFF', 0.35);
      c.lineWidth = 10;
      c.strokeRect(14, 14, ww - 28, hh - 28);
      c.lineWidth = 3;
      c.strokeRect(34, 34, ww - 68, hh - 68);
      grano(c, ww, hh, azar(3), 4000, 0.08, 1.5);
    }), roughness: 1, vertexColors: true}));
    const o = poner(g, memo(`alf${w}|${l}`, () => conAO(new THREE.BoxGeometry(w, l, 0.015).translate(0, 0, 0.0075), false)), m, x, y, z);
    o.castShadow = false;
  },
  tele(g: THREE.Object3D, x: number, y: number, z: number, giro = 0) {
    const s = new THREE.Group();
    s.position.set(x, y, z);
    s.rotation.z = giro;
    g.add(s);
    cajaR(s, std('#3A3430', 0.6), 1.8, 0.42, 0.5, 0, 0, 0, 0, 0.05);
    caja(s, std('#151515', 0.3, 0.2), 1.25, 0.05, 0.74, 0, 0.05, 0.62);
    caja(s, luz('#5A7A9A', 0.6, 0.6), 1.2, 0.01, 0.69, 0, 0.02, 0.645);
    caja(s, std('#151515', 0.3, 0.2), 0.3, 0.18, 0.12, 0, 0.05, 0.5);
  },
  planta(g: THREE.Object3D, x: number, y: number, z: number, esc = 1) {
    poner(g, torno('macetaInt', [[0.001, 0], [0.15, 0], [0.2, 0.38], [0.21, 0.4], [0.001, 0.4]], 14), std('#D9D4C8', 0.6), x, y, z).scale.setScalar(esc);
    arbol(g, 'arbusto', x, y, z + 0.32 * esc, 0.75 * esc);
  },
  lamparaTecho(g: THREE.Object3D, x: number, y: number, zTecho: number) {
    barra(g, std('#1E1F21', 0.5), v3(x, y, zTecho), v3(x, y, zTecho - 0.6), 0.006, 4);
    poner(g, torno('pantalla', [[0.02, 0], [0.18, -0.2], [0.2, -0.24], [0.001, -0.24]], 18), std('#2F4A3A', 0.5, 0.2), x, y, zTecho - 0.55);
    poner(g, memo('bombilla', () => conAO(new THREE.SphereGeometry(0.06, 10, 8), false)), luz('#FFE7C4', 2.5, 0.5), x, y, zTecho - 0.75);
  },
  lamparaPie(g: THREE.Object3D, x: number, y: number, z: number) {
    cilindro(g, std('#2A2B2D', 0.4, 0.6), 0.16, 0.16, 0.03, x, y, z, 16);
    cilindro(g, std('#2A2B2D', 0.4, 0.6), 0.015, 0.015, 1.5, x, y, z, 6);
    cilindro(g, luz('#FFE7C4', 1.2, 0.45), 0.22, 0.17, 0.3, x, y, z + 1.45, 16);
  },
};

/**
 * Casa en corte (casa de muñecas): vivienda de dos plantas de 10 × 8 m con la fachada delantera quitada y las
 * secciones marcadas. Planta baja: salón (sofá, sillón, mesa baja, alfombra, mueble de televisión, estantería,
 * lámpara de pie, planta) y cocina-comedor (cocina contra el muro derecho con fregadero, placa y horno, campana,
 * armarios altos y frigorífico; mesa con cuatro sillas y lámpara colgante); escalera recta de 14 peldaños. Planta alta: dormitorio (cama doble,
 * mesillas, armario, alfombra), estudio y baño alicatado (bañera, inodoro, lavabo con espejo). Cubierta a dos aguas.
 */
const pCasaCorte = () => {
  const g = new THREE.Group();
  const W = 10;
  const L = 8;
  const hp = 2.9;
  const e = 0.22;
  const zp = 0.3;
  const corte = std('#7A2E24', 0.8);
  const lad = ladrillo('#A86048');
  cajaM(g, cesped(), 16, 13, 0.1, 0, 1, -0.1);
  cajaM(g, hormigonM('#A8A49C'), W, L, zp, 0, 0, 0);
  // Suelos (planta baja y alta) y techos.
  const parquet = madera('#B88A5A', 1.6);
  const baldosa = azulejo('#D9D4C8', 3, 8);
  cajaM(g, parquet, 5.2 - e, L - 2 * e, 0.03, -2.4, 0, zp);
  cajaM(g, baldosa, 4.8 - e, L - 2 * e, 0.03, 2.6, 0, zp);
  const z1 = zp + hp;
  // Forjado con hueco de escalera (x 0,5–1,5; y −1,5–2,3).
  const s = rectR(W - 2 * e, L - e, 0.01, 0, e / 2);
  const hueco = new THREE.Path();
  hueco.moveTo(0.5, -1.4);
  hueco.lineTo(1.5, -1.4);
  hueco.lineTo(1.5, 2.4);
  hueco.lineTo(0.5, 2.4);
  s.holes.push(hueco);
  losa(g, 'forjadoCorte', [std('#F2EFE8', 0.9), std('#F2EFE8', 0.9)], s, 0.25, z1 - 0.25);
  cajaM(g, parquet, 4.6, L - 2 * e, 0.03, -2.6, 0, z1);
  cajaM(g, baldosa, 2.4, 3.4, 0.03, 3.6, 2.0, z1);
  cajaM(g, parquet, 3.3, 3.6, 0.03, 3.1, -1.95, z1).visible = true;
  // Muros exteriores (sin el delantero) con ventanas; revestimiento interior pintado por estancia.
  const V = ventanas(g, {marco: '#F4F2EC', hojas: null, alfeizar: '#E8E2D4', cruz: true, luces: 0.0, fondo: 0.08}, 121);
  const tras = [...fila([-3.2, 3.2], 1.0, 1.2, 1.4), ...fila([-3.2, 2.0, 4.0], hp + 1.0, 1.0, 1.3)];
  pared(g, lad, W, 2 * hp, e, 0, L / 2, zp, Math.PI, tras.map((h) => ({...h, x: -h.x})));
  V.muro(0, L / 2, zp, Math.PI, tras.map((h) => ({...h, x: -h.x})));
  const lat = [...fila([0.5], 1.0, 1.2, 1.4), ...fila([0.5], hp + 1.0, 1.0, 1.3)];
  for (const sx of [-1, 1]) {
    pared(g, lad, L - e, 2 * hp, e, sx * W / 2, e / 2, zp, sx * Math.PI / 2, lat.map((h) => ({...h, x: sx * h.x})), 2.6 * (L - e) / L);
    V.muro(sx * W / 2, e / 2, zp, sx * Math.PI / 2, lat.map((h) => ({...h, x: sx * h.x})));
  }
  V.fin();
  const pintar = (x: number, y: number, z: number, w: number, h: number, giro: number, color: string) =>
    placa(g, std(color, 0.95), w, h, x, y, z, giro);
  // Salón (azul grisáceo), cocina (blanco roto), dormitorio (verde salvia), estudio (arena), baño (alicatado).
  pintar(-2.4, L / 2 - e - 0.005, zp, 5.2 - e, hp - 0.25, Math.PI, '#B9C4CC');
  pintar(-W / 2 + e + 0.005, 0.1, zp, L - 2 * e, hp - 0.25, -Math.PI / 2, '#C4CED5');
  pintar(2.6, L / 2 - e - 0.005, zp, 4.8 - e, hp - 0.25, Math.PI, '#EDE8DC');
  pintar(W / 2 - e - 0.005, 0.1, zp, L - 2 * e, hp - 0.25, Math.PI / 2, '#F0EBE0');
  pintar(-2.4, L / 2 - e - 0.005, z1, 5.2 - e, hp - 0.25, Math.PI, '#B8C4AE');
  pintar(-W / 2 + e + 0.005, 0.1, z1, L - 2 * e, hp - 0.25, -Math.PI / 2, '#C2CCB8');
  poner(g, geoCajaM(2.4, 0.02, 2.2), azulejo('#9FC0C8', 2, 10), 3.6, L / 2 - e - 0.01, z1);
  poner(g, geoCajaM(0.02, 3.4, 2.2), azulejo('#9FC0C8', 2, 10), W / 2 - e - 0.01, 2.0, z1);
  // Tabiques: entre salón y cocina (con paso) y, arriba, dormitorio | estudio | baño.
  const tabique = estuco('#EDE8DC');
  pared(g, tabique, L - 2 * e, hp - 0.25, 0.1, 0.2, 0.1, zp, Math.PI / 2, [{x: 1.6, z: 0, w: 1.4, h: 2.2}]);
  pared(g, tabique, L - 2 * e, hp - 0.25, 0.1, 0.2, 0.1, z1, Math.PI / 2, [{x: -2.6, z: 0, w: 0.9, h: 2.1}]);
  pared(g, tabique, 2.6, hp - 0.25, 0.1, 3.7, 0.2, z1, 0, [{x: 0.5, z: 0, w: 0.8, h: 2.1}]);
  // Cortes: canto de forjados y de muros pintados en rojo de sección.
  caja(g, corte, W, 0.04, 0.26, 0, -L / 2 + e / 2 - 0.02 + 0.0, z1 - 0.255);
  caja(g, corte, W, 0.04, zp, 0, -L / 2 - 0.02, 0);
  for (const sx of [-1, 1]) caja(g, corte, e + 0.01, 0.03, 2 * hp, sx * (W / 2 - e / 2), -L / 2 + e / 2 - 0.015 + 0.0, zp);
  // Escalera recta de 14 peldaños con barandilla.
  const mPeld = madera('#9A6B43', 1);
  for (let i = 0; i < 14; i++) {
    const zz = zp + (i + 1) * (hp / 14);
    cajaM(g, mPeld, 0.95, 0.3, 0.05, 1.0, -1.25 + i * 0.27, zz - 0.05);
    caja(g, std('#F2EFE8', 0.8), 0.95, 0.02, hp / 14, 1.0, -1.25 + i * 0.27 - 0.14, zz - hp / 14);
  }
  poner(g, memo('zancaCorte', () => conAO(uvMetros(extruirYZ(forma([[-1.4, 0], [2.5, hp - 0.2], [2.5, hp + 0.1], [-1.4, 0.3]]), 0.06)), false)),
    std('#E9E4D8', 0.7), 1.5, 0, zp);
  barandilla(g, std('#2A2B2D', 0.4, 0.6), v3(0.55, -1.25, zp + 0.25), v3(0.55, 2.3, zp + hp + 0.1), 0.9, 0.12, 0.012);
  barandilla(g, std('#2A2B2D', 0.4, 0.6), v3(0.5, 2.45, z1), v3(1.5, 2.45, z1), 0.95, 0.12, 0.012);
  barandilla(g, std('#2A2B2D', 0.4, 0.6), v3(0.45, -1.4, z1), v3(0.45, 2.4, z1), 0.95, 0.12, 0.012);
  // Planta baja: salón.
  muebles.alfombra(g, -2.6, 0.4, zp + 0.03, 3.0, 2.2, '#A8574A');
  muebles.sofa(g, -2.6, 2.6, zp + 0.03, Math.PI, '#5E6B78', 2.2);
  muebles.sofa(g, -4.3, 0.2, zp + 0.03, -Math.PI / 2, '#8C7A62', 0.95);
  muebles.mesa(g, -2.6, 0.6, zp + 0.03, 1.1, 0.6, 0.42, '#6B4A2E');
  muebles.tele(g, -2.6, -1.6, zp + 0.03, Math.PI);
  muebles.estanteria(g, -0.6, 3.5, zp + 0.03, Math.PI, 1.0, 2.1);
  muebles.lamparaPie(g, -4.4, 2.8, zp + 0.03);
  muebles.planta(g, -4.4, -2.9, zp + 0.03, 1.2);
  muebles.lamparaTecho(g, -2.6, 0.5, z1 - 0.25);
  // Cocina en L contra el muro derecho (se ve de frente al quitar la fachada): muebles bajos de 60 cm con encimera,
  // fregadero bajo la ventana, placa con campana, armarios altos y frigorífico en el rincón; comedor en el centro.
  const frente = std('#E8E2D6', 0.55);
  const encimera = std('#3A3D40', 0.35, 0.1);
  const xk = W / 2 - e - 0.3;
  const y0k = -2.0;
  const y1k = 2.95;
  const lk = y1k - y0k;
  const yk = (y0k + y1k) / 2;
  cajaR(g, frente, 0.6, lk, 0.86, xk, yk, zp + 0.03, 0, 0.03);
  caja(g, std('#1E1F21', 0.8), 0.04, lk - 0.04, 0.1, xk - 0.29, yk, zp + 0.03);
  caja(g, encimera, 0.64, lk + 0.04, 0.04, xk - 0.02, yk, zp + 0.89);
  for (let y = y0k + 0.6; y < y1k - 0.1; y += 0.6) caja(g, std('#8C877C', 0.6), 0.01, 0.01, 0.72, xk - 0.301, y, zp + 0.14);
  for (let y = y0k + 0.3; y < y1k; y += 0.6) caja(g, std('#9A9A96', 0.3, 0.8), 0.02, 0.18, 0.02, xk - 0.31, y, zp + 0.84);
  // Fregadero (bajo la ventana) con grifo de caño alto.
  caja(g, std('#B9BEC2', 0.25, 0.9), 0.44, 0.7, 0.02, xk, 0.5, zp + 0.92);
  caja(g, std('#8E9397', 0.3, 0.9), 0.36, 0.3, 0.01, xk, 0.36, zp + 0.931);
  cilindro(g, std('#B9BEC2', 0.25, 0.9), 0.015, 0.015, 0.3, xk + 0.22, 0.5, zp + 0.93, 8);
  caja(g, std('#B9BEC2', 0.25, 0.9), 0.2, 0.02, 0.02, xk + 0.13, 0.5, zp + 1.22);
  // Placa de inducción con cuatro fuegos y horno debajo; campana encima.
  caja(g, std('#121314', 0.2, 0.3), 0.52, 0.6, 0.015, xk, -1.1, zp + 0.93);
  for (const [dx, dy] of [[-0.12, -0.14], [0.12, -0.14], [-0.12, 0.14], [0.12, 0.14]]) poner(g, geoCil(0.08, 0.08, 0.003, 16), std('#3A3D40', 0.4), xk + dx, -1.1 + dy, zp + 0.947);
  caja(g, std('#1A1B1D', 0.2, 0.4), 0.01, 0.56, 0.5, xk - 0.302, -1.1, zp + 0.25);
  caja(g, std('#B9BEC2', 0.25, 0.9), 0.03, 0.4, 0.02, xk - 0.32, -1.1, zp + 0.8);
  cajaR(g, std('#9AA0A4', 0.3, 0.7), 0.5, 0.8, 0.12, xk + 0.05, -1.1, zp + 1.62, 0, 0.1);
  caja(g, std('#9AA0A4', 0.3, 0.7), 0.26, 0.3, 0.75, xk + 0.17, -1.1, zp + 1.74);
  // Armarios altos y frigorífico combi en el rincón del fondo.
  cajaR(g, frente, 0.35, 2.2, 0.72, xk + 0.12, 1.0, zp + 1.5, 0, 0.03);
  for (const y of [0.45, 1.0, 1.55]) caja(g, std('#8C877C', 0.6), 0.01, 0.01, 0.66, xk - 0.056, y, zp + 1.53);
  cajaR(g, std('#D9DCDE', 0.25, 0.6), 0.68, 0.7, 1.85, xk - 0.04, L / 2 - e - 0.38, zp + 0.03, 0, 0.04);
  caja(g, std('#8C9094', 0.3, 0.8), 0.01, 0.66, 0.01, xk - 0.385, L / 2 - e - 0.38, zp + 1.15);
  for (const z of [0.75, 1.4]) caja(g, std('#8C9094', 0.3, 0.8), 0.03, 0.02, 0.4, xk - 0.39, L / 2 - e - 0.65, zp + z);
  // Utensilios: frutero, tabla y cafetera sobre la encimera.
  cilindro(g, std('#E8E2D6', 0.4), 0.14, 0.1, 0.07, xk - 0.05, 2.2, zp + 0.93, 14);
  for (const [dx, dy, c] of [[-0.05, 0.04, '#C9302C'], [0.04, -0.03, '#E0A82E'], [0.02, 0.06, '#6A9A3A']] as [number, number, string][]) {
    poner(g, memo('fruta', () => conAO(new THREE.SphereGeometry(0.045, 10, 8), false)), std(c, 0.5), xk - 0.05 + dx, 2.2 + dy, zp + 1.02);
  }
  cajaM(g, madera('#B08A5E', 0.4), 0.3, 0.4, 0.02, xk, -0.3, zp + 0.93);
  cajaR(g, std('#2A2B2D', 0.3, 0.6), 0.2, 0.22, 0.32, xk + 0.1, 2.65, zp + 0.93, 0, 0.2);
  // Comedor: mesa de seis con lámpara colgante.
  muebles.mesa(g, 2.45, 1.3, zp + 0.03, 1.6, 0.9, 0.76, '#B08A5E');
  for (const [dx, dy, gi] of [[-0.4, -0.65, 0], [0.4, -0.65, 0], [-0.4, 0.65, Math.PI], [0.4, 0.65, Math.PI]] as [number, number, number][]) {
    muebles.silla(g, 2.45 + dx, 1.3 + dy, zp + 0.03, gi + Math.PI, '#5A4A3A');
  }
  muebles.lamparaTecho(g, 2.45, 1.3, z1 - 0.25);
  cilindro(g, std('#E8E2D6', 0.4), 0.12, 0.09, 0.18, 2.45, 1.3, zp + 0.79, 14);
  muebles.planta(g, 2.0, -3.2, zp + 0.03, 1.0);
  // Planta alta: dormitorio.
  muebles.alfombra(g, -2.6, 0.6, z1 + 0.03, 2.6, 2.6, '#C9B48A');
  muebles.cama(g, -2.6, 2.6, z1 + 0.03, 0, 1.6, '#7A8FA0');
  for (const sx of [-1, 1]) muebles.mesilla(g, -2.6 + sx * 1.15, 3.4, z1 + 0.03);
  muebles.armario(g, -4.45, -1.2, z1 + 0.03, -Math.PI / 2, 1.8, 2.2);
  muebles.lamparaTecho(g, -2.6, 0.6, z1 + hp - 0.25);
  muebles.planta(g, -0.6, -2.9, z1 + 0.03, 0.9);
  // Estudio.
  muebles.mesa(g, 3.2, -3.0, z1 + 0.03, 1.4, 0.7, 0.74, '#E9E4D8');
  muebles.silla(g, 3.2, -2.4, z1 + 0.03, Math.PI, '#2A2B2D');
  caja(g, std('#151515', 0.3), 0.6, 0.04, 0.38, 3.2, -3.2, z1 + 0.81);
  caja(g, luz('#9AB8D0', 0.5, 0.5), 0.56, 0.01, 0.33, 3.2, -3.18, z1 + 0.83);
  muebles.estanteria(g, 4.55, -1.4, z1 + 0.03, Math.PI / 2, 1.2, 1.8);
  muebles.cama(g, 2.2, -1.0, z1 + 0.03, Math.PI / 2, 0.9, '#B5622E');
  // Baño: bañera, inodoro, lavabo con espejo.
  const loza = std('#F6F4EE', 0.2, 0.05);
  cajaR(g, loza, 0.75, 1.7, 0.55, 4.35, 2.6, z1 + 0.03, 0, 0.1);
  caja(g, agua('#9FC7D0'), 0.6, 1.5, 0.02, 4.35, 2.6, z1 + 0.5);
  cajaR(g, loza, 0.38, 0.55, 0.42, 2.8, 3.4, z1 + 0.03, 0, 0.3);
  cajaR(g, loza, 0.4, 0.2, 0.4, 2.8, 3.62, z1 + 0.45, 0, 0.2);
  cajaR(g, loza, 0.55, 0.42, 0.18, 3.55, 3.55, z1 + 0.7, 0, 0.25);
  cilindro(g, loza, 0.08, 0.08, 0.7, 3.55, 3.62, z1 + 0.03, 12);
  caja(g, std('#C9D6DC', 0.05, 0.9), 0.6, 0.02, 0.8, 3.55, L / 2 - e - 0.02, z1 + 1.1);
  // Cubierta a dos aguas (por detrás se cierra; por delante, sección).
  tejado(g, tejas('#9A4A32', false), 'dos', W, L, 2.6, 0.4, 0, 0, zp + 2 * hp, 0, std('#F2EFE8', 0.7));
  caja(g, std('#F2EFE8', 0.9), W - 2 * e, L - e, 0.15, 0, e / 2, zp + 2 * hp - 0.15);
  arbol(g, 'tilo', -7, 5, 0, 0.6);
  arboles(g, 'arbusto', [[-4, -5.0], [4.2, -5.0], [-6.2, -2], [6.2, -3]], 123);
  return normalizar(g, {tipo: 'interior'});
};

/**
 * Puerta de detalle en su paño de muro (3,6 × 3,8 m): clásica de cuarterones con montante, aplacado de piedra,
 * escalones, farol, número y felpudo; vidriera; en arco de piedra (portal doble); de garaje seccional; de tienda.
 */
const pPuerta = (v = 'clasica') => {
  const g = new THREE.Group();
  cajaM(g, acera('#BDB6A8'), 4.6, 2.6, 0.15, 0, -0.9, -0.15);
  const tipos: Record<string, {w: number; h: number; muro: THREE.Material; color: string; estilo: EstiloPuerta; arco?: boolean}> = {
    clasica: {w: 1.1, h: 2.6, muro: ladrillo('#9A5A40'), color: '#2B3A55', estilo: 'paneles'},
    vidriera: {w: 1.0, h: 2.4, muro: estuco('#E8DCC6'), color: '#2E4A3A', estilo: 'vidriera'},
    arco: {w: 1.8, h: 3.2, muro: silleria('#D9CCB2', 4), color: '#4A2E1E', estilo: 'arco', arco: true},
    garaje: {w: 2.6, h: 2.2, muro: tablas('#E6E3DA'), color: '#F4F2EC', estilo: 'garaje'},
    tienda: {w: 2.4, h: 2.7, muro: estuco('#D8CFC0'), color: '#2A2C2E', estilo: 'tienda'},
  };
  const t = tipos[v] ?? tipos.clasica;
  const zb = v === 'clasica' || v === 'arco' ? 0.34 : 0;
  pared(g, t.muro, 3.6, 3.8, 0.4, 0, 0, 0, 0, [{x: 0, z: zb, w: t.w, h: t.h, arco: t.arco}]);
  caja(g, std('#2A2622', 1), 3.4, 0.4, 3.8, 0, 0.6, 0);
  puerta(g, 0, 0, zb, 0, t.w, t.h, t.color, t.estilo, 0.2, false);
  if (zb > 0) {
    cajaM(g, std('#A9A39A', 0.8), t.w + 0.8, 0.35, zb / 2, 0, -0.55, 0);
    cajaM(g, std('#A9A39A', 0.8), t.w + 0.6, 0.35, zb, 0, -0.2, 0);
    caja(g, std('#3A3430', 1), 0.8, 0.5, 0.02, 0, -0.25, zb);
  }
  if (v === 'clasica') {
    // Recercado de piedra, montante, farol, número.
    for (const sx of [-1, 1]) caja(g, std('#E3DCCB', 0.7), 0.2, 0.08, t.h + 0.2, sx * (t.w / 2 + 0.1), -0.04, zb);
    caja(g, std('#E3DCCB', 0.7), t.w + 0.6, 0.12, 0.25, 0, -0.06, zb + t.h + 0.05);
    const f = new THREE.Group();
    f.position.set(1.15, -0.1, 2.0);
    g.add(f);
    caja(f, fundicion(), 0.04, 0.12, 0.04, 0, 0.04, 0.3);
    caja(f, luzFarola(), 0.18, 0.18, 0.28, 0, -0.08, 0.05);
    poner(f, memo('sombreroAplique', () => conAO(new THREE.ConeGeometry(0.17, 0.12, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4).translate(0, 0, 0.06), false)), fundicion(), 0, -0.08, 0.33);
    placa(g, matRotulo('27', '#1E2A44', '#F2EDE2', 128, 128), 0.18, 0.18, -0.95, -0.005, 2.1);
    for (const sx of [-1, 1]) muebles.planta(g, sx * 1.1, -0.45, 0, 1.1);
  } else if (v === 'tienda') {
    placa(g, matRotulo('PANADERÍA', '#2E4A3A', '#F2EDE2', 512, 96, 0.8), 2.8, 0.45, 0, -0.03, 3.05);
    const tl = poner(g, memo('toldoP', () => conAO(new THREE.PlaneGeometry(3.0, 1.0).translate(0, -0.5, 0), false)), mat('toldoP', () =>
      new THREE.MeshStandardMaterial({color: '#2E4A3A', roughness: 0.85, side: THREE.DoubleSide, vertexColors: true})), 0, -0.05, 3.0);
    tl.rotation.x = -0.5;
  } else if (v === 'arco') {
    caja(g, std('#CFC0A2', 0.7), 3.6, 0.15, 0.3, 0, -0.07, 3.6);
    farola(g, -1.45, -0.6, 0, 'clasica');
  } else if (v === 'garaje') {
    caja(g, std('#F4F2EC', 0.6), 3.6, 0.15, 0.2, 0, -0.07, 2.4);
    caja(g, luzFarola(), 0.25, 0.12, 0.3, 1.6, -0.06, 2.55);
  } else {
    for (const sx of [-1, 1]) muebles.planta(g, sx * 0.95, -0.4, 0, 1.0);
    caja(g, std('#B79A5B', 0.3, 0.9), 0.25, 0.03, 0.08, 0.9, -0.02, 1.5);
  }
  return normalizar(g, {tipo: 'detalle'});
};

/**
 * Ventana de detalle en su paño (2,8 × 3,0 m): con contraventanas de librillo y jardinera (Mediterráneo), persiana
 * enrollable (España), balcón francés de forja (París) o de guillotina con alféizar de piedra (Reino Unido).
 */
const pVentana = (v = 'contraventanas') => {
  const g = new THREE.Group();
  const tipos: Record<string, {muro: THREE.Material; e: EstiloVentana; w: number; h: number; z: number}> = {
    contraventanas: {muro: estuco('#EADFC8'), e: {marco: '#E9E4D8', hojas: 'contraventanas', colorHojas: '#3F6B4A', alfeizar: '#E9E4D8', fondo: 0.18}, w: 1.1, h: 1.5, z: 0.9},
    enrollable: {muro: ladrillo('#B26A4A'), e: {marco: '#F4F2EC', hojas: 'enrollable', colorHojas: '#D9CDB5', alfeizar: '#D9D3C6', cruz: true, fondo: 0.18}, w: 1.2, h: 1.4, z: 0.9},
    forja: {muro: silleria('#E4D9C3', 4), e: {marco: '#EDE8DD', hojas: null, alfeizar: null, cruz: true, forja: true, fondo: 0.25}, w: 1.2, h: 2.3, z: 0.15},
    guillotina: {muro: ladrillo('#8A4A36'), e: {marco: '#F4F2EC', hojas: 'estor', colorHojas: '#EDE6D8', alfeizar: '#E3DCCB', cruz: true, fondo: 0.15}, w: 1.0, h: 1.8, z: 0.8},
  };
  const t = tipos[v] ?? tipos.contraventanas;
  pared(g, t.muro, 2.8, 3.0, 0.4, 0, 0, 0, 0, [{x: 0, z: t.z, w: t.w, h: t.h}]);
  caja(g, std('#2A2622', 1), 2.6, 0.4, 3.0, 0, 0.6, 0);
  const V = ventanas(g, {...t.e, luces: 1}, 131);
  V.add(0, 0, t.z, 0, t.w, t.h);
  V.fin();
  if (v === 'contraventanas') {
    // Jardinera con geranios.
    caja(g, std('#B5623A', 0.8), t.w + 0.1, 0.25, 0.22, 0, -0.26, t.z + 0.02);
    const flores: number[][] = [];
    const r = azar(7);
    for (let i = 0; i < 14; i++) flores.push([-0.5 + i * 0.077, -0.26 + (r() - 0.5) * 0.12, t.z + 0.26 + r() * 0.06]);
    repetir(g, memo('flor', () => teñir(new THREE.IcosahedronGeometry(0.06, 1), '#C8324A', 0.8, 0.1)), std('#FFFFFF', 0.8), flores);
    repetir(g, memo('hojaFlor', () => teñir(new THREE.IcosahedronGeometry(0.07, 1).scale(1, 1, 0.6), '#4E7A3A', 0.7, 0.1)), std('#FFFFFF', 0.9),
      flores.map(([x, y, z]) => [x + 0.03, y + 0.02, z - 0.05]));
  } else if (v === 'guillotina' || v === 'enrollable') {
    caja(g, std('#E3DCCB', 0.7), t.w + 0.3, 0.12, 0.22, 0, -0.06, t.z + t.h);
  } else if (v === 'forja') {
    caja(g, std('#E9DFCB', 0.75), 2.8, 0.2, 0.18, 0, -0.08, 2.75);
    for (const sx of [-1, 1]) caja(g, std('#E9DFCB', 0.75), 0.18, 0.12, 2.5, sx * (t.w / 2 + 0.15), -0.06, 0.1);
  }
  return normalizar(g, {tipo: 'detalle'});
};

// ── Calles, cruces, rotonda y enlace ──────────────────────────────────────────────────────────────────────────────

const granito = () => std('#A7A39B', 0.75);
/** Losas de acera con canto de granito (el bordillo): tapa con baldosa, cantos de piedra. */
const mAcera = () => [acera(), granito()];
/** Baldosa podotáctil (botones) en los vados peatonales. */
const podotactil = () => mat('podotactil', () => new THREE.MeshStandardMaterial({map: lienzo('podo', 128, 128, (c, w, h) => {
  c.fillStyle = '#C9B58A';
  c.fillRect(0, 0, w, h);
  for (let y = 8; y < h; y += 16) for (let x = 8; x < w; x += 16) {
    c.fillStyle = '#B09C70';
    c.beginPath();
    c.arc(x, y, 5, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.3)';
    c.beginPath();
    c.arc(x - 1.5, y - 1.5, 2, 0, Math.PI * 2);
    c.fill();
  }
}), roughness: 0.9, vertexColors: true}));

/**
 * Tramo de calle de 30 m. Residencial (por defecto): calzada de dos carriles de 3,25 m con bandas de aparcamiento de
 * 2,2 m, rigolas, bordillos de granito de 15 cm, aceras de 3 m, paso de cebra con vados podotáctiles, línea de
 * detención, imbornales, tapas de registro, farolas, árboles en alcorque, banco, papelera e hidrante. Avenida: 2 + 2
 * carriles de 3,5 m con mediana ajardinada y aceras de 4,5 m.
 */
const pCalle = (v = 'residencial') => {
  const g = new THREE.Group();
  const av = v === 'avenida';
  const L = 30;
  const cw = av ? 16 : 10.9;
  const sw = av ? 4.5 : 3.0;
  cajaM(g, asfalto(), cw, L, 0.25, 0, 0, -0.25);
  for (const s of [-1, 1]) {
    cajaM(g, hormigonM('#B9B5AC'), 0.3, L, 0.008, s * (cw / 2 - 0.15), 0, 0);
    caja(g, granito(), 0.15, L, 0.4, s * (cw / 2 + 0.075), 0, -0.25);
    cajaM(g, acera(), sw - 0.15, L, 0.4, s * (cw / 2 + 0.15 + (sw - 0.15) / 2), 0, -0.25);
  }
  const z = 0.002;
  if (av) {
    // Mediana elevada con césped y árboles; carriles con trazos.
    losa(g, 'mediana', [cesped(), granito()], rectR(2, L, 0.9), 0.15, 0);
    for (const s of [-1, 1]) {
      discontinua(g, [s * 4.5, -L / 2], [s * 4.5, L / 2], z, 3, 9, 0.12);
      linea(g, [s * (cw / 2 - 0.5), -L / 2], [s * (cw / 2 - 0.5), L / 2], z, 0.12);
      linea(g, [s * 1.3, -L / 2], [s * 1.3, L / 2], z, 0.12);
    }
    arboles(g, 'tilo', [[0, -10, 0.15], [0, 0, 0.15], [0, 10, 0.15]], 140);
  } else {
    discontinua(g, [0, -L / 2], [0, 11 - 2.5], z, 3, 6, 0.12);
    linea(g, [0, 8.5], [0, L / 2], z, 0.12);
    // Bandas de aparcamiento: marcas de plaza cada 5 m.
    for (const s of [-1, 1]) {
      discontinua(g, [s * (cw / 2 - 2.2), -L / 2], [s * (cw / 2 - 2.2), 7.5], z, 1, 2, 0.1);
      for (let y = -L / 2 + 2.5; y < 7; y += 5) linea(g, [s * (cw / 2 - 2.2), y], [s * (cw / 2 - 0.3), y], z, 0.1);
    }
  }
  // Paso de cebra con línea de detención y vados.
  const yc = 11;
  pasoCebra(g, cw - (av ? 2.4 : 0.6), 0, yc, z, 4);
  if (av) linea(g, [1.2, yc - 2.6], [cw / 2 - 0.3, yc - 2.6], z, 0.4);
  else linea(g, [0.1, yc - 2.6], [cw / 2 - 0.3, yc - 2.6], z, 0.4);
  for (const s of [-1, 1]) {
    const o = caja(g, podotactil(), 1.2, 4.0, 0.01, s * (cw / 2 + 0.75), yc, 0.15);
    o.castShadow = false;
    senal(g, s * (cw / 2 + 0.45), yc - 2.6 * s, 0.15, 'peatones', s > 0 ? 0 : Math.PI);
  }
  // Imbornales, registros, farolas, árboles, banco, papelera, hidrante y bolardos.
  for (const s of [-1, 1]) for (const y of [-9, 5]) imbornal(g, s * (cw / 2 - 0.2), y + (s > 0 ? 1 : 0), 0.01);
  tapaRegistro(g, 1.6, -4, 0.003);
  tapaRegistro(g, -1.6, 3, 0.003);
  const xa = cw / 2 + 0.55;
  farola(g, -xa, -7.5, 0.15, 'moderna', 0);
  farola(g, xa, 7.5, 0.15, 'moderna', Math.PI);
  farola(g, xa, -14, 0.15, 'moderna', Math.PI);
  for (const s of [-1, 1]) for (const y of [-11, -1, 6.5]) {
    if (s < 0 && y === -1) continue;
    alcorque(g, s * (cw / 2 + 1.2), y, 0.15);
    arbol(g, 'platano', s * (cw / 2 + 1.2), y, 0.15, 0.62, y);
  }
  banco(g, -(cw / 2 + sw - 0.6), -1, 0.15, Math.PI / 2);
  papelera(g, -(cw / 2 + 0.6), 1.5, 0.15);
  hidrante(g, cw / 2 + 0.5, -4, 0.15, 'europa');
  for (const s of [-1, 1]) for (const dy of [-1.6, 1.6]) bolardo(g, s * (cw / 2 + 0.35), yc + dy * 1.5, 0.15);
  buzon(g, cw / 2 + sw - 0.5, -9, 0.15, 'europa', Math.PI / 2);
  return normalizar(g, {tipo: 'calle'});
};

/** Esquina de acera: cuadrante desde (a, a) hasta (b, b) con la esquina interior redondeada de radio R. */
const esquinaAcera = (a: number, b: number, R: number) => {
  const s = new THREE.Shape();
  s.moveTo(a, a + R);
  s.lineTo(a, b);
  s.lineTo(b, b);
  s.lineTo(b, a);
  s.lineTo(a + R, a);
  s.absarc(a + R, a + R, R, -Math.PI / 2, -Math.PI, true);
  return s;
};

/**
 * Cruce semaforizado de dos calles de 2 + 2 carriles (calzadas de 14 m) en una plaza de 44 × 44 m: esquinas de
 * acera de radio 5 m, pasos de cebra en los cuatro brazos con vados, líneas de detención, flechas, doble línea
 * continua, semáforos de báculo con brazo y cabezas peatonales (verde norte-sur, rojo este-oeste), farolas, señales,
 * placas de calle e imbornales.
 */
const pCruce = () => {
  const g = new THREE.Group();
  const B = 22;
  const cw = 14;
  const a = cw / 2;
  cajaM(g, asfalto(), 2 * B, 2 * B, 0.25, 0, 0, -0.25);
  for (let q = 0; q < 4; q++) {
    const giro = (q * Math.PI) / 2;
    losa(g, 'esquinaCruce', mAcera(), esquinaAcera(a, B, 5), 0.15, 0, 0, 0, giro);
  }
  const z = 0.002;
  // Brazos: cebra, detención, líneas, flechas, vados (una pasada por brazo, rotando).
  for (let q = 0; q < 4; q++) {
    const gq = (q * Math.PI) / 2;
    const rot = (x: number, y: number): [number, number] => [x * Math.cos(gq) - y * Math.sin(gq), x * Math.sin(gq) + y * Math.cos(gq)];
    const brazo = new THREE.Group();
    brazo.rotation.z = gq;
    g.add(brazo);
    pasoCebra(brazo, cw - 0.6, 0, a + 3.0, z, 4);
    // Tráfico por la derecha: el carril que entra al cruce por este brazo (norte) va hacia −y por x < 0.
    linea(brazo, [-a + 0.3, a + 5.6], [-0.1, a + 5.6], z, 0.4);
    linea(brazo, [-0.12, a + 5.6], [-0.12, B], z, 0.12);
    linea(brazo, [0.12, a + 1], [0.12, B], z, 0.12);
    discontinua(brazo, [-3.5, a + 6], [-3.5, B], z, 3, 6, 0.12);
    discontinua(brazo, [3.5, a + 1], [3.5, B], z, 3, 6, 0.12);
    flecha(brazo, -1.75, a + 10, z, Math.PI, true);
    flecha(brazo, -5.25, a + 10, z, Math.PI);
    for (const s of [-1, 1]) {
      const o = caja(brazo, podotactil(), 1.0, 4.0, 0.01, s * (a + 0.7), a + 3.0, 0.15);
      o.castShadow = false;
      imbornal(brazo, s * (a - 0.25), a + 8, 0.01);
    }
    tapaRegistro(brazo, 1.8, a + 14, 0.003);
    // Semáforo de la entrada sur rotado: báculo en la esquina derecha cercana, brazo sobre los carriles.
    const [px, py] = rot(a + 1.2, -(a + 1.2));
    const verdeNS = q % 2 === 0;
    semaforo(g, px, py, 0.15, gq, verdeNS ? 'verde' : 'rojo', 6.2, {giro: -Math.PI / 2, verde: !verdeNS});
    const [lx, ly] = rot(B - 3, -(a + 1.0));
    farola(g, lx, ly, 0.15, 'moderna', gq + Math.PI / 2);
    const [sx2, sy2] = rot(a + 0.5, -(a + 9));
    senal(g, sx2, sy2, 0.15, q % 2 ? 'ceda' : 'velocidad', gq);
    const [ax, ay] = rot(a + 4, a + 4);
    arbol(g, 'tilo', ax + Math.sign(ax) * 6, ay + Math.sign(ay) * 6, 0.15, 0.7, q);
    alcorque(g, ax + Math.sign(ax) * 6, ay + Math.sign(ay) * 6, 0.15);
  }
  // Papeleras y bolardos en las esquinas.
  for (let q = 0; q < 4; q++) {
    const gq = (q * Math.PI) / 2;
    const x = (a + 3.2) * Math.cos(gq) - (a + 3.2) * Math.sin(gq);
    const y = (a + 3.2) * Math.sin(gq) + (a + 3.2) * Math.cos(gq);
    papelera(g, x, y, 0.15);
  }
  return normalizar(g, {tipo: 'calle'});
};

/**
 * Glorieta de dos carriles: isleta central de 9 m de radio con bordillo, gola de adoquín franqueable (1,5 m), anillo
 * de 7,5 m de calzada, cuatro accesos de 3,5 + 3,5 m con isletas separadoras, marcas de ceda el paso (dientes de
 * tiburón), pasos de cebra retranqueados, aceras y alcorques en las esquinas, árboles en la isleta.
 */
const pRotonda = () => {
  const g = new THREE.Group();
  const B = 36;
  const Ri = 9;
  const Ro = 18;
  const a = 5.5;
  cajaM(g, asfalto(), 2 * B, 2 * B, 0.25, 0, 0, -0.25);
  // Esquinas: acera de 4 m a lo largo del bordillo y césped detrás.
  const esquina = (aa: number, R: number) => {
    const s = new THREE.Shape();
    const c = Math.sqrt(R * R - aa * aa);
    s.moveTo(aa, c);
    s.lineTo(aa, B);
    s.lineTo(B, B);
    s.lineTo(B, aa);
    s.lineTo(c, aa);
    s.absarc(0, 0, R, Math.atan2(aa, c), Math.atan2(c, aa), false);
    return s;
  };
  for (let q = 0; q < 4; q++) {
    losa(g, 'esqRot', mAcera(), esquina(a, Ro), 0.15, 0, 0, 0, (q * Math.PI) / 2);
    losa(g, 'esqRotCesped', [cesped(), cesped()], esquina(a + 4, Ro + 4), 0.17, 0, 0, 0, (q * Math.PI) / 2);
  }
  // Isleta central y gola.
  losa(g, 'golaRot', [adoquin('#8E8880'), granito()], anillo(Ri + 1.5, Ri), 0.06, 0);
  losa(g, 'isletaRot', [cesped(), granito()], anillo(Ri), 0.25, 0);
  arboles(g, 'platano', [[0, 0, 0.25, 0, 0.7], [3.5, 2.5, 0.25, 0, 0.5], [-3.2, -3, 0.25, 0, 0.55]], 150);
  arboles(g, 'arbusto', Array.from({length: 14}, (_, i) => [Math.cos(i / 14 * 6.28) * 7.4, Math.sin(i / 14 * 6.28) * 7.4, 0.25, 0, 0.9]), 151);
  const z = 0.002;
  // Línea de carril del anillo (trazos sobre un círculo).
  const r1 = (Ri + 1.5 + Ro) / 2;
  const trazos: number[][] = [];
  for (let i = 0; i < 40; i++) {
    const t = (i / 40) * Math.PI * 2;
    trazos.push([Math.cos(t) * r1, Math.sin(t) * r1, z, t]);
  }
  repetir(g, memo('trazoRot', () => new THREE.BoxGeometry(0.12, 1.4, 0.01).translate(0, 0, 0.005)), pinturaVial(), trazos);
  for (let q = 0; q < 4; q++) {
    const gq = (q * Math.PI) / 2;
    const brazo = new THREE.Group();
    brazo.rotation.z = gq;
    g.add(brazo);
    // Isleta separadora (acceso norte: entra por x < 0, sale por x > 0).
    losa(brazo, 'separadora', [adoquin('#9C968C'), granito()], forma([[-1.0, Ro + 0.5], [1.0, Ro + 0.5], [0.6, Ro + 14], [-0.6, Ro + 14]]), 0.15, 0);
    // Ceda el paso: dientes de tiburón en el carril de entrada.
    const dientes: number[][] = [];
    for (let x = -a + 0.5; x < -1.2; x += 0.9) dientes.push([x, Ro + 0.6, z, Math.PI]);
    repetir(brazo, memo('diente', () => conAO(new THREE.ShapeGeometry(forma([[-0.3, 0], [0.3, 0], [0, 0.6]])).translate(0, 0, 0.01), false)), pinturaVial(), dientes);
    pasoCebra(brazo, a - 1.2, -(a + 1.2) / 2, Ro + 7, z, 3);
    pasoCebra(brazo, a - 1.2, (a + 1.2) / 2, Ro + 7, z, 3);
    linea(brazo, [-0.12, Ro + 14], [-0.12, B], z, 0.12);
    linea(brazo, [0.12, Ro + 14], [0.12, B], z, 0.12);
    flecha(brazo, -2.75, Ro + 17, z, Math.PI);
    senal(g, ...((): [number, number] => {
      const x = -a - 0.9;
      const y = Ro + 2.5;
      return [x * Math.cos(gq) - y * Math.sin(gq), x * Math.sin(gq) + y * Math.cos(gq)];
    })(), 0.15, 'ceda', gq + Math.PI);
    for (const s of [-1, 1]) imbornal(brazo, s * (a - 0.25), Ro + 10, 0.01);
    const xl = (a + 1.5) * Math.cos(gq + Math.PI / 4) * Math.SQRT2;
    const yl = (a + 1.5) * Math.sin(gq + Math.PI / 4) * Math.SQRT2;
    farola(g, xl * 1.9, yl * 1.9, 0.15, 'moderna', gq + Math.PI * 1.25);
    arboles(g, 'tilo', [[Math.cos(gq + Math.PI / 4) * 32, Math.sin(gq + Math.PI / 4) * 32, 0.17]], 152 + q);
  }
  return normalizar(g, {tipo: 'calle'});
};

/** Barrera de hormigón tipo New Jersey (perfil de 0,81 m) a lo largo de y. */
const barreraNJ = (g: THREE.Object3D, x: number, y: number, z: number, largo: number, giro = 0) => {
  const geo = memo(`nj${largo}`, () => {
    const s = forma([[-0.3, 0], [0.3, 0], [0.28, 0.08], [0.18, 0.33], [0.08, 0.81], [-0.08, 0.81], [-0.18, 0.33], [-0.28, 0.08]]);
    const e = new THREE.ExtrudeGeometry(s, {depth: largo, bevelEnabled: false});
    // (x, y) del perfil → (x, z); extrusión → y.
    e.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1)).translate(0, -largo / 2, 0);
    return conAO(uvMetros(e), true, 0.8, 0.8);
  });
  return poner(g, geo, hormigonM('#BDB8AE'), x, y, z, giro);
};
/** Bionda (guardarraíl de doble onda) sobre postes cada 4 m a lo largo de una polilínea. */
const bionda = (g: THREE.Object3D, pts: [number, number, number, number][]) => {
  const m = galvanizado();
  repetir(g, memo('posteBionda', () => new THREE.BoxGeometry(0.1, 0.15, 0.75).translate(0, 0, 0.375)), m, pts.map(([x, y, z, gi]) => [x, y, z, gi]));
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, y0, z0] = pts[i];
    const [x1, y1, z1] = pts[i + 1];
    const d = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    const o = poner(g, memo('ondaBionda', () => conAO(new THREE.BoxGeometry(0.06, 1, 0.3).translate(0, 0.5, 0), false)), m, x0, y0, z0 + 0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0).normalize());
    o.scale.y = d;
  }
};

/**
 * Enlace de autopista en diamante (tramo de 160 × 140 m): autopista de 2 × 3 carriles de 3,5 m con arcén y barrera
 * New Jersey en la mediana, paso superior de dos vanos (gálibo 5,5 m) con pila central y estribos, terraplenes de la
 * carretera transversal, cuatro ramales con muros de contención y biondas, pórtico de señalización y farolas.
 */
const pEnlace = (v = 'con-trafico') => {
  const g = new THREE.Group();
  const Ly = 160;
  const half = 15.5;
  cajaM(g, cesped('#7E9A5A'), 140, Ly, 0.2, 0, 0, -0.22);
  cajaM(g, asfalto('#46484B'), 2 * half, Ly, 0.3, 0, 0, -0.3);
  const z = 0.002;
  for (const s of [-1, 1]) {
    linea(g, [s * 2.5, -Ly / 2], [s * 2.5, Ly / 2], z, 0.15);
    linea(g, [s * 13, -Ly / 2], [s * 13, Ly / 2], z, 0.2);
    for (const x of [6, 9.5]) discontinua(g, [s * x, -Ly / 2], [s * x, Ly / 2], z, 4.5, 12, 0.15);
  }
  barreraNJ(g, 0, 0, 0, Ly);
  // Paso superior: tablero de 48 × 12 m, pila en la mediana y estribos.
  const zt = 7.0;
  const horm = hormigonM('#C2BDB3');
  cajaM(g, [horm, horm, horm, horm, asfalto(), horm], 48, 12, 1.4, 0, 0, zt - 1.4);
  for (const s of [-1, 1]) {
    barreraNJ(g, 0, s * 5.7, zt, 48, Math.PI / 2);
    barandilla(g, galvanizado(), v3(-24, s * 5.95, zt + 0.81), v3(24, s * 5.95, zt + 0.81), 0.4, 2, 0.03);
  }
  for (const x of [-12, 12]) for (const yy of [-2.5, 2.5]) caja(g, horm, 0.6, 1.2, 0.3, x, yy, zt - 1.7);
  cajaM(g, horm, 1.2, 8, zt - 1.6, 0, 0, 0.81);
  caja(g, horm, 1.6, 9, 0.4, 0, 0, zt - 1.8);
  discontinua(g, [-24, 0], [24, 0], zt + z, 3, 9, 0.12);
  // Terraplenes y carretera transversal sobre ellos; estribos con aletas.
  const talud = 10.5;
  for (const s of [-1, 1]) {
    poner(g, memo('terraplen', () => conAO(uvMetros(extruirYZ(forma([[-6 - talud, 0], [6 + talud, 0], [6, zt], [-6, zt]]), 46)), true, 0.8, zt)),
      cesped('#7E9A5A'), s * 47, 0, 0);
    cajaM(g, asfalto(), 46, 12, 0.3, s * 47, 0, zt - 0.3);
    discontinua(g, [s * 24, 0], [s * 70, 0], zt + z, 3, 9, 0.12);
    cajaM(g, horm, 2, 14, zt, s * 25, 0, 0);
    for (const t of [-1, 1]) cajaM(g, horm, 6, 0.6, zt, s * 28, t * 7.3, 0);
  }
  // Ramales: una polilínea reflejada en los cuatro cuadrantes; de la autopista al nudo con la transversal.
  const ramal: [number, number, number][] = [[18.5, -78, 0], [20, -60, 0.2], [23.5, -42, 2.0], [28.5, -26, 5.0], [33, -14, 6.85], [36, -7.5, zt]];
  for (const [mx, my] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const pts = ramal.map(([x, y, zz]) => [x * mx, y * my, zz] as [number, number, number]);
    const ord = mx * my > 0 ? pts : pts;
    const [top, lado] = geoCinta(`ramal${mx}${my}`, ord, 6.5, 0.5, true, 4);
    poner(g, top, asfalto());
    poner(g, lado, horm);
    // Biondas a ambos lados del ramal.
    const borde = (d: number) => aLoLargo(ord, 4).map(([x, y, zz, gi]) => [x + Math.cos(gi) * d, y + Math.sin(gi) * d, zz, gi] as [number, number, number, number]);
    bionda(g, borde(3.1));
    bionda(g, borde(-3.1));
  }
  // Pórtico de señalización sobre la calzada norte y farolas dobles en la mediana.
  for (const x of [1.6, 16]) cilindro(g, galvanizado(), 0.25, 0.22, 7.5, x, -40, 0, 12);
  caja(g, galvanizado(), 15, 0.6, 0.6, 8.8, -40, 7.0);
  placa(g, matRotulo('SALIDA 12 · Centro ↗', '#1F6B3A', '#FFFFFF', 1024, 256, 0.5), 6.4, 1.8, 12, -40.35, 5.0);
  placa(g, matRotulo('Aeropuerto ↑', '#1F6B3A', '#FFFFFF', 1024, 256, 0.5), 6.0, 1.8, 5.2, -40.35, 5.0);
  for (const y of [-70, -35, 35, 70]) farola(g, 0, y, 0.81, 'doble', 0);
  if (v !== 'vacia') {
    const r = azar(161);
    const lug: number[][] = [];
    for (const [x, sentido] of [[4.25, 1], [7.75, 1], [11.25, 1], [-4.25, -1], [-7.75, -1], [-11.25, -1]] as [number, number][]) {
      for (let y = -75 + r() * 20; y < 75; y += 18 + r() * 30) lug.push([x, y, 0, sentido > 0 ? 0 : Math.PI]);
    }
    for (let x = -60; x < 60; x += 15 + r() * 20) lug.push([x, x > 0 ? -1.75 : 1.75, x < -24 || x > 24 ? zt : zt, x > 0 ? -Math.PI / 2 : Math.PI / 2]);
    cochesSimples(g, lug, 163);
  }
  return normalizar(g, {tipo: 'calle'});
};

// ── Río, puentes y canales (la rasante de las orillas es z = 0) ────────────────────────────────────────────────────

/**
 * Tramo de río a lo largo de x: lámina de agua entre muros de muelle de sillería (de zAgua − 1,5 a 0) con albardilla
 * de granito, lecho oscuro, muelles con acera de `paseo` m a cada lado y pretil de piedra salvo en el hueco
 * del puente (|x| < hueco/2).
 */
const rioTramo = (g: THREE.Object3D, ancho: number, largo: number, zAgua: number, paseo: number, hueco = 0, pretil = true, sur = true) => {
  const fondo = zAgua - 2;
  cajaM(g, std('#3A4446', 1), largo, ancho, 0.3, 0, 0, fondo - 0.3);
  caja(g, agua(), largo, ancho, 0.05, 0, 0, zAgua - 0.05).castShadow = false;
  const muro = silleria('#B9B1A0', 4);
  for (const s of sur ? [-1, 1] : [1]) {
    cajaM(g, muro, largo, 1.2, -fondo, 0, s * (ancho / 2 + 0.6), fondo);
    caja(g, granito(), largo, 1.3, 0.25, 0, s * (ancho / 2 + 0.6), -0.25);
    cajaM(g, [acera('#B8B2A7'), acera('#B8B2A7'), acera('#B8B2A7'), acera('#B8B2A7'), acera('#B8B2A7'), muro], largo, paseo, 1.5, 0, s * (ancho / 2 + 1.2 + paseo / 2), -1.5);
    if (pretil) {
      for (const [x0, x1] of hueco > 0 ? [[-largo / 2, -hueco / 2], [hueco / 2, largo / 2]] : [[-largo / 2, largo / 2]]) {
        const l = x1 - x0;
        cajaM(g, muro, l, 0.5, 0.95, (x0 + x1) / 2, s * (ancho / 2 + 0.95), 0);
        caja(g, granito(), l, 0.6, 0.12, (x0 + x1) / 2, s * (ancho / 2 + 0.95), 0.95);
      }
    }
    // Argollas de amarre y escalas en el muro.
    for (let x = -largo / 2 + 8; x < largo / 2; x += 16) {
      if (Math.abs(x) < hueco / 2 + 4) continue;
      poner(g, memo('argolla', () => conAO(new THREE.TorusGeometry(0.15, 0.03, 6, 14), false)), std('#3A3A3A', 0.5, 0.6), x, s * (ancho / 2 - 0.02), zAgua + 1.2)
        .rotation.x = Math.PI / 2;
    }
  }
};

/**
 * Río con malecón (80 m de cauce urbano, 40 m de ancho, como el Sena o el Tíber): muros de sillería de 5 m,
 * pretil, paseo alto con árboles y farolas a ambos lados, y en una orilla el muelle bajo (a 3 m) con su muro de
 * contención, rampa, escalera y bancos.
 */
const pRioMalecon = () => {
  const g = new THREE.Group();
  const L = 80;
  const A = 40;
  const zA = -4.5;
  rioTramo(g, A, L, zA, 14, 0, false, false);
  const muro = silleria('#B9B1A0', 4);
  // Orilla norte: pretil continuo arriba.
  cajaM(g, muro, L, 0.5, 0.95, 0, A / 2 + 0.95, 0);
  caja(g, granito(), L, 0.6, 0.12, 0, A / 2 + 0.95, 0.95);
  // Orilla sur: muro del río hasta el muelle bajo (z = −3), muelle de 7 m, muro de contención con pretil y paseo alto.
  const yr = -A / 2 - 0.6;
  cajaM(g, muro, L, 1.2, -3 - (zA - 2), 0, yr, zA - 2);
  caja(g, granito(), L, 1.3, 0.2, 0, yr, -3.2);
  cajaM(g, [adoquin('#9A938A'), adoquin('#9A938A'), adoquin('#9A938A'), adoquin('#9A938A'), adoquin('#9A938A'), muro], L, 7, 1.0, 0, yr - 4.1, -4.0);
  const yc = yr - 8.2;
  cajaM(g, muro, L, 1.2, 3.0, 0, yc, -3.0);
  cajaM(g, acera('#B8B2A7'), L, 14, 1.5, 0, yc - 7.6, -1.5);
  const x0 = -L / 2 + 14;
  for (const [a0, a1] of [[-L / 2, x0 - 2.4], [x0, L / 2]]) {
    cajaM(g, muro, a1 - a0, 0.5, 0.95, (a0 + a1) / 2, yc, 0);
    caja(g, granito(), a1 - a0, 0.6, 0.12, (a0 + a1) / 2, yc, 0.95);
  }
  // Escalera del paseo alto al muelle bajo, adosada al muro de contención.
  for (let i = 0; i < 15; i++) cajaM(g, muro, 0.32, 2.2, 3 - 0.2 * (i + 1), x0 - 2.2 + i * 0.3, yc + 1.7, -3.0);
  arboles(g, 'platano', Array.from({length: 8}, (_, i) => [-35 + i * 10, A / 2 + 7, 0, 0, 0.75]), 170);
  arboles(g, 'platano', Array.from({length: 8}, (_, i) => [-35 + i * 10, yc - 7, 0, 0, 0.75]), 171);
  for (let i = 0; i < 4; i++) {
    farola(g, -30 + i * 20, A / 2 + 2.2, 0, 'clasica');
    farola(g, -30 + i * 20, yc - 1.6, 0, 'clasica');
    banco(g, -25 + i * 20, yc + 1.2, -3.0, Math.PI);
  }
  peatones(g, [[-12, yr - 3, Math.PI / 2, 11], [8, yr - 4.5, -Math.PI / 2, 12]], -3.0);
  peatones(g, [[16, A / 2 + 4, Math.PI / 2, 13], [-20, yc - 4, -Math.PI / 2, 14]], 0);
  return normalizarRasante(g, {tipo: 'agua'});
};

/** Tablero de puente con calzada, aceras, barandillas, marcas y farolas, a lo largo de y, de y0 a y1 con su cota z. */
const tablero = (g: THREE.Object3D, y0: number, y1: number, z: number, ancho: number, acerasM = 2.5, tipoFarola: TipoFarola = 'moderna',
  barMat?: THREE.Material) => {
  const L = y1 - y0;
  const yc = (y0 + y1) / 2;
  const cw = ancho - 2 * acerasM;
  cajaM(g, asfalto(), cw, L, 0.15, 0, yc, z - 0.15);
  for (const s of [-1, 1]) {
    cajaM(g, mAcera(), acerasM, L, 0.3, s * (cw / 2 + acerasM / 2), yc, z - 0.15);
    barandilla(g, barMat ?? std('#3A4448', 0.45, 0.6), v3(s * (ancho / 2 - 0.08), y0, z + 0.15), v3(s * (ancho / 2 - 0.08), y1, z + 0.15), 1.1, 0.14, 0.014);
    for (let y = y0 + 8; y < y1 - 4; y += 24) farola(g, s * (ancho / 2 - 0.4), y + (s > 0 ? 12 : 0), z + 0.15, tipoFarola, s > 0 ? Math.PI : 0);
  }
  discontinua(g, [0, y0], [0, y1], z + 0.002, 3, 9, 0.12);
};

/**
 * Puente de vigas de hormigón: tres vanos continuos (25 + 40 + 25 m) de tablero en cajón de 2 m de canto y 16 m de
 * ancho, pilas tabique con tajamares redondeados en el cauce y estribos en los muelles. Variante 'solo' sin el río.
 */
const pPuenteViga = (v = 'con-rio') => {
  const g = new THREE.Group();
  const zA = -7;
  const ancho = 16;
  if (v !== 'solo') rioTramo(g, 60, 100, zA, 14, ancho + 1);
  const horm = hormigonM('#C9C4BA');
  cajaM(g, horm, ancho - 2, 92, 1.85, 0, 0, -2.15);
  caja(g, horm, ancho, 92, 0.3, 0, 0, -0.45);
  for (const y of [-20, 20]) {
    poner(g, memo('pilaViga', () => {
      const s = rectR(9, 2.2, 1.1);
      return conAO(uvMetros(extruirPlanta(s, -zA - 2.15 + 2)), true, 0.7, 6);
    }), horm, 0, y, zA - 2);
    caja(g, horm, 10, 2.6, 0.5, 0, y, -2.65);
  }
  for (const s of [-1, 1]) cajaM(g, horm, ancho + 2, 3, 3, 0, s * 46, -3);
  tablero(g, -46, 46, 0, ancho, 3);
  return normalizarRasante(g, {tipo: 'agua'});
};

/**
 * Puente de piedra de tres arcos rebajados (luz 20 m, flecha 6 m, pilas de 4 m con tajamares de punta y sombrerete,
 * como los puentes de sillería del siglo XVIII-XIX): bóvedas y tímpanos de sillería, cornisa, pretil de balaustres,
 * calzada adoquinada y farolas de fundición.
 */
const pPuenteArco = (v = 'con-rio') => {
  const g = new THREE.Group();
  const zA = -9;
  const ancho = 14;
  if (v !== 'solo') rioTramo(g, 68, 110, zA, 14, ancho + 1);
  const luz = 20;
  const flecha = 6;
  const pila = 4;
  const total = 3 * luz + 2 * pila;
  const R = (luz * luz / 4 + flecha * flecha) / (2 * flecha);
  const s = forma([[-total / 2 - 2, -10.5], [total / 2 + 2, -10.5], [total / 2 + 2, -0.2], [-total / 2 - 2, -0.2]]);
  for (let k = 0; k < 3; k++) {
    const yc = -total / 2 + luz / 2 + k * (luz + pila);
    const h = new THREE.Path();
    h.moveTo(yc - luz / 2, -10.1);
    h.lineTo(yc + luz / 2, -10.1);
    h.lineTo(yc + luz / 2, -8);
    const zc = -8 + flecha - R;
    const a0 = Math.asin((luz / 2) / R);
    h.absarc(yc, zc, R, Math.PI / 2 - a0, Math.PI / 2 + a0, false);
    h.lineTo(yc - luz / 2, -10.1);
    s.holes.push(h);
  }
  const piedra = silleria('#C9BBA0', 3);
  poner(g, memo('puenteArco', () => conAO(uvMetros(extruirYZ(s, ancho)), true, 0.75, 8)), piedra);
  // Dovelas marcadas en los frentes de los arcos (anillos ligeramente salientes).
  for (let k = 0; k < 3; k++) {
    const yc = -total / 2 + luz / 2 + k * (luz + pila);
    const zc = -8 + flecha - R;
    for (const sx of [-1, 1]) {
      const anilloG = memo(`dovelas${R}`, () => {
        const a0 = Math.asin((luz / 2) / R);
        const sh = new THREE.Shape();
        sh.absarc(0, 0, R + 0.9, Math.PI / 2 - a0, Math.PI / 2 + a0, false);
        sh.absarc(0, 0, R, Math.PI / 2 + a0, Math.PI / 2 - a0, true);
        return conAO(uvMetros(extruirYZ(sh, 0.3)), false);
      });
      poner(g, anilloG, silleria('#D6C9AE', 2), sx * (ancho / 2 + 0.1), yc, zc);
    }
  }
  // Tajamares (aguas arriba y abajo) con sombrerete cónico.
  for (const y of [-luz / 2 - pila / 2, luz / 2 + pila / 2]) for (const sx of [-1, 1]) {
    const t = poner(g, memo('tajamar', () => {
      const sh = forma([[-pila / 2, 0], [pila / 2, 0], [0, 3.2]]);
      const geo = new THREE.ExtrudeGeometry(sh, {depth: 6.5, bevelEnabled: false});
      return conAO(uvMetros(geo), true, 0.7, 4);
    }), piedra, sx * ancho / 2, y, -10.5);
    t.rotation.z = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
    poner(g, memo('sombreroTaj', () => conAO(new THREE.ConeGeometry(2.0, 1.6, 3).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0, 0.8), false)),
      piedra, sx * (ancho / 2 + 1.0), y, -4.0);
  }
  // Cornisa, pretil de balaustres, calzada adoquinada con aceras y farolas.
  for (const sx of [-1, 1]) {
    caja(g, std('#D6C9AE', 0.8), 0.5, total + 4, 0.35, sx * (ancho / 2 + 0.05), 0, -0.5);
    caja(g, std('#D6C9AE', 0.8), 0.45, total + 4, 0.2, sx * (ancho / 2 - 0.25), 0, 0.15);
    caja(g, std('#D6C9AE', 0.8), 0.45, total + 4, 0.15, sx * (ancho / 2 - 0.25), 0, 1.05);
    const lug: number[][] = [];
    for (let y = -total / 2 - 1.6; y < total / 2 + 1.8; y += 0.35) lug.push([sx * (ancho / 2 - 0.25), y, 0.35]);
    repetir(g, torno('balaustre', [[0.001, 0], [0.11, 0], [0.11, 0.06], [0.07, 0.12], [0.12, 0.34], [0.06, 0.58], [0.08, 0.64], [0.11, 0.7], [0.001, 0.7]], 10),
      std('#D6C9AE', 0.8), lug);
    for (let y = -total / 2; y <= total / 2; y += total / 3) caja(g, std('#D6C9AE', 0.8), 0.6, 0.6, 0.85, sx * (ancho / 2 - 0.25), y, 0.35);
  }
  cajaM(g, adoquin('#8E8880'), ancho - 5, total + 4, 0.2, 0, 0, -0.2);
  for (const sx of [-1, 1]) cajaM(g, mAcera(), 2.0, total + 4, 0.35, sx * (ancho / 2 - 1.5), 0, -0.2);
  for (const y of [-luz / 2 - pila / 2, luz / 2 + pila / 2]) for (const sx of [-1, 1]) farola(g, sx * (ancho / 2 - 0.25), y, 1.2, 'clasica');
  return normalizarRasante(g, {tipo: 'agua'});
};

/** Celosía Warren para los costados de tableros y hojas (lienzo opaco: cordones, montantes y diagonales). */
const texCelosia = () => lienzo('celosia', 512, 128, (c, w, h) => {
  c.fillStyle = '#20282A';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#8A2E24';
  c.lineWidth = 10;
  c.strokeRect(5, 5, w - 10, h - 10);
  c.lineWidth = 8;
  for (let i = 0; i < 4; i++) {
    const x = i * 128;
    c.beginPath();
    c.moveTo(x, h - 6);
    c.lineTo(x + 64, 6);
    c.lineTo(x + 128, h - 6);
    c.stroke();
  }
});

/**
 * Puente colgante urbano: vano central de 300 m y laterales de 80 m, torres de hormigón de 95 m sobre el agua con
 * tres riostras, dos cables principales parabólicos, péndolas cada 12 m, tablero con viga de rigidez en celosía
 * (rasante en curva vertical, 22 m sobre el agua en el centro), macizos de anclaje en las orillas.
 */
const pPuenteColgante = () => {
  const g = new THREE.Group();
  const zA = -6;
  const ancho = 26;
  const Lc = 300;
  const Ll = 80;
  const yT = Lc / 2;
  const yA = yT + Ll;
  // Orillas anchas: los macizos de anclaje (a ±240 m) quedan en tierra firme.
  rioTramo(g, 2 * yT + 40, 220, zA, 95, ancho + 2);
  const zMax = 22;
  const zDeck = (y: number) => 3 + (zMax - 3) * Math.max(0, 1 - (y / (yA + 10)) ** 2);
  const pts: [number, number, number][] = [];
  for (let y = -yA - 20; y <= yA + 20; y += 20) pts.push([0, y, zDeck(y)]);
  const [top, lado] = geoCinta('colgante', pts, ancho, 0.5, false, 8);
  poner(g, top, asfalto());
  poner(g, lado, std('#5A6266', 0.6, 0.4));
  // Vigas de rigidez en celosía bajo los bordes.
  const celo = mat('celosiaM', () => {
    const t = texCelosia().clone();
    t.repeat.set(1 / 24, 1 / 6);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({map: t, roughness: 0.6, metalness: 0.4, vertexColors: true, side: THREE.DoubleSide});
  });
  for (const s of [-1, 1]) {
    const ptsV = pts.map(([, y, zz]) => [s * (ancho / 2 - 0.5), y, zz - 0.5] as [number, number, number]);
    const [, ladoV] = geoCinta(`vigaRig${s}`, ptsV, 0.6, 6, false, 8);
    poner(g, ladoV, celo);
    const borde = aLoLargo(pts.map(([, y, zz]) => [s * (ancho / 2 - 0.2), y, zz] as [number, number, number]), 6);
    for (let i = 0; i + 1 < borde.length; i++) barra(g, std('#4A5458', 0.5, 0.5), v3(borde[i][0], borde[i][1], borde[i][2] + 1.1), v3(borde[i + 1][0], borde[i + 1][1], borde[i + 1][2] + 1.1), 0.04, 6);
  }
  // Torres: dos fustes por torre con riostras.
  const horm = hormigonM('#C9C4BA');
  const zTop = 95 + zA;
  for (const sy of [-1, 1]) {
    const y = sy * yT;
    caja(g, horm, ancho + 16, 14, 4, 0, y, zA - 2);
    for (const sx of [-1, 1]) poner(g, memo('fusteTorre', () => conAO(uvMetros(new THREE.CylinderGeometry(1, 1, 1, 4, 1).rotateY(Math.PI / 4)
      .rotateX(Math.PI / 2).scale(4.2, 6.5, zTop - zA).translate(0, 0, (zTop - zA) / 2)), true, 0.75, 20)), horm, sx * (ancho / 2 + 2.5), y, zA).scale.set(1, 1, 1);
    for (const z of [zDeck(y) - 4, 52, zTop - 6]) cajaM(g, horm, ancho + 5, 4.5, 4.5, 0, y, z);
    for (const sx of [-1, 1]) cajaM(g, std('#5A6266', 0.5, 0.5), 3.5, 7, 2.5, sx * (ancho / 2 + 2.5), y, zTop);
  }
  // Cables principales (parábola entre torres; rectas hacia los anclajes) y péndolas.
  const cableM = std('#7A8286', 0.4, 0.6);
  const zc = (y: number) => {
    const ay = Math.abs(y);
    if (ay <= yT) return zDeck(y) + 3 + (zTop + 1.5 - zDeck(0) - 3) * (y / yT) ** 2;
    const t = (ay - yT) / (yA - yT);
    return zTop + 1.5 + (zDeck(yA) + 2 - zTop - 1.5) * t;
  };
  const pend: number[][] = [];
  for (const sx of [-1, 1]) {
    const x = sx * (ancho / 2 + 2.5);
    const ruta: THREE.Vector3[] = [];
    for (let y = -yA; y <= yA; y += 6) ruta.push(new THREE.Vector3(x, y, zc(y)));
    poner(g, memo(`cable${sx}`, () => conAO(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ruta), 220, 0.6, 8, false), false)), cableM);
    for (let y = -yT + 12; y < yT - 6; y += 12) pend.push([x, y, zDeck(y) + 0.2, 0, 1, zc(y) - zDeck(y) - 0.2]);
    for (const sy of [-1, 1]) for (let y = yT + 12; y < yA - 6; y += 12) {
      const yy = sy * y;
      if (zc(yy) - zDeck(yy) > 1.5) pend.push([x, yy, zDeck(yy) + 0.2, 0, 1, zc(yy) - zDeck(yy) - 0.2]);
    }
  }
  repetir(g, memo('pendola', () => new THREE.CylinderGeometry(0.08, 0.08, 1, 5).rotateX(Math.PI / 2).translate(0, 0, 0.5)), cableM,
    pend.map(([x, y, z]) => [x, y, z]), undefined, (i) => [1, 1, pend[i][5]]);
  // Macizos de anclaje y estribos en las orillas.
  for (const sy of [-1, 1]) {
    cajaM(g, horm, ancho + 16, 28, 14, 0, sy * (yA + 12), -4);
    caja(g, horm, ancho + 18, 30, 1.0, 0, sy * (yA + 12), 10);
  }
  for (let i = -2; i <= 2; i++) farola(g, (i % 2 ? 1 : -1) * (ancho / 2 - 1), i * 60, zDeck(i * 60), 'moderna', i % 2 ? Math.PI : 0);
  return normalizarRasante(g, {tipo: 'agua'});
};

/**
 * Puente basculante de dos hojas (tipo Chicago): luz libre de 60 m entre pilas-pivote, hojas de acero con vigas en
 * celosía levantadas 65° (variante 'cerrado': bajadas), contrapesos en los fosos de las pilas, casetas de maniobra de
 * piedra con cubierta de cobre en las cuatro esquinas, vanos de acceso fijos y barreras.
 */
const pPuenteBasculante = (v = 'abierto') => {
  const g = new THREE.Group();
  const zA = -6;
  const ancho = 16;
  rioTramo(g, 76, 100, zA, 14, ancho + 1);
  const luzL = 30;
  const angulo = v === 'cerrado' ? 0 : THREE.MathUtils.degToRad(65);
  const horm = hormigonM('#BDB8AE');
  const acero = std('#4E5A5E', 0.55, 0.55);
  for (const sy of [-1, 1]) {
    // Pila-pivote (en el cauce, junto a la orilla) y vano fijo hasta el muelle.
    cajaM(g, silleria('#B9B1A0', 4), ancho + 6, 12, -zA + 1.6, 0, sy * (luzL + 6), zA - 2);
    tablero(g, sy > 0 ? luzL + 0.5 : -(luzL + 20), sy > 0 ? luzL + 20 : -(luzL + 0.5), 0, ancho, 2.5);
    // Hoja: tablero, vigas laterales en celosía y cola de contrapeso; gira en el pivote (y = ±luzL, z = 0).
    const h = new THREE.Group();
    h.position.set(0, sy * luzL, 0);
    h.rotation.x = sy * angulo * -1;
    g.add(h);
    const yy = -sy * luzL / 2;
    cajaM(h, asfalto(), ancho - 5, luzL, 0.2, 0, yy, -0.2);
    for (const sx of [-1, 1]) {
      cajaM(h, std('#A7A39B', 0.8), 2.5, luzL, 0.35, sx * (ancho / 2 - 1.25), yy, -0.2);
      caja(h, acero, 0.5, luzL, 1.6, sx * (ancho / 2 - 0.3), yy, -1.6);
      // Celosía del pretil: cordón superior y diagonales.
      const p0 = v3(sx * (ancho / 2 - 0.3), 0, 0.15);
      barra(h, acero, v3(p0.x, 0, 2.2), v3(p0.x, -sy * luzL, 1.2), 0.12, 6);
      for (let k = 0; k < 6; k++) {
        const ya = -sy * k * luzL / 6;
        const yb = -sy * (k + 1) * luzL / 6;
        const za = 2.2 - k / 6;
        const zb = 2.2 - (k + 1) / 6;
        barra(h, acero, v3(p0.x, ya, 0.15), v3(p0.x, (ya + yb) / 2, (za + zb) / 2), 0.08, 6);
        barra(h, acero, v3(p0.x, (ya + yb) / 2, (za + zb) / 2), v3(p0.x, yb, 0.15), 0.08, 6);
      }
      barandilla(h, std('#3A4448', 0.45, 0.6), v3(sx * (ancho / 2 - 0.1), 0, 0.15), v3(sx * (ancho / 2 - 0.1), -sy * luzL, 0.15), 1.1, 0.14, 0.012);
    }
    caja(h, acero, ancho - 1, 8, 4, 0, sy * 4.5, -4.5);
    // Casetas de maniobra en las esquinas de la pila.
    for (const sx of [-1, 1]) {
      const c = new THREE.Group();
      c.position.set(sx * (ancho / 2 + 2.2), sy * (luzL + 3.5), 0);
      g.add(c);
      cuatroMuros(c, silleria('#C9BBA0', 3), 4, 4, 4.5, 0.35, {f: fila([0], 1.2, 1.0, 2.0, true), b: fila([0], 1.2, 1.0, 2.0, true),
        i: fila([0], 1.2, 1.0, 2.0, true), d: fila([0], 1.2, 1.0, 2.0, true)});
      interior(c, 3.3, 3.3, 4.5, 0, 0, 0);
      const vc = ventanas(c, {marco: '#2E4A3A', hojas: null, alfeizar: '#D6C9AE', luces: 0.6}, 181 + sx + sy * 3);
      vc.muro(0, -2, 0, 0, fila([0], 1.2, 1.0, 2.0, true));
      vc.muro(0, 2, 0, Math.PI, fila([0], 1.2, 1.0, 2.0, true));
      vc.muro(-2, 0, 0, -Math.PI / 2, fila([0], 1.2, 1.0, 2.0, true));
      vc.muro(2, 0, 0, Math.PI / 2, fila([0], 1.2, 1.0, 2.0, true));
      vc.fin();
      tejado(c, std('#5E9A86', 0.55, 0.4), 'pabellon', 4, 4, 2.4, 0.3, 0, 0, 4.5);
    }
    // Barreras de paso a nivel.
    for (const sx of [-1, 1]) {
      caja(g, std('#E8E6E0', 0.6), 0.3, 0.3, 1.1, sx * (ancho / 2 - 3), sy * (luzL + 9), 0.15);
      const b = caja(g, std('#C8102E', 0.5), sx * 0 + 5.0, 0.12, 0.12, sx * (ancho / 2 - 5.5), sy * (luzL + 9), 1.0);
      void b;
    }
  }
  return normalizarRasante(g, {tipo: 'agua'});
};

/**
 * Boca de túnel de carretera de dos tubos (2 carriles por tubo, sección de herradura de 10 × 7,2 m): frente de
 * hormigón con aletas, ladera encespada, tubos iluminados hacia dentro, calzada de acceso con barreras, pórtico de
 * señales y farolas.
 */
const pBocaTunel = () => {
  const g = new THREE.Group();
  const horm = hormigonM('#BDB8AE');
  // Ladera: perfil (y, z) extruido a lo ancho.
  poner(g, memo('ladera', () => conAO(uvMetros(extruirYZ(forma([[0, 0], [0, 14], [8, 18], [25, 24], [60, 26], [60, 0]]), 90)), true, 0.75, 20)), cesped('#6E8A4A'));
  arboles(g, 'pino', [[-30, 30, 24.5], [-12, 40, 25.5], [8, 26, 24], [26, 44, 25.5], [38, 18, 22], [-40, 14, 21]], 190);
  // Frente con los dos huecos y aletas.
  const huecos: Hueco[] = [{x: -6.5, z: 0, w: 10, h: 7.2, arco: true}, {x: 6.5, z: 0, w: 10, h: 7.2, arco: true}];
  pared(g, horm, 30, 12, 1.5, 0, -0.5, 0, 0, huecos);
  caja(g, std('#D3CEC4', 0.8), 30.5, 2, 0.6, 0, 0.0, 12);
  for (const s of [-1, 1]) poner(g, memo('aleta', () => conAO(uvMetros(extruirXZ(forma([[0, 0], [12, 0], [12, 2], [0, 12.6]]), 1.0)), true, 0.8, 6)),
    horm, s * 15, -0.5, 0, s > 0 ? Math.PI : 0).scale.x = 1;
  // Tubos: bóveda interior, calzada y luminarias continuas.
  for (const x of [-6.5, 6.5]) {
    poner(g, memo('tubo', () => conAO(new THREE.CylinderGeometry(5, 5, 30, 24, 1, true, -Math.PI / 2, Math.PI).translate(0, 15, 0), false)),
      mat('bovedaTunel', () => new THREE.MeshStandardMaterial({color: '#C9C6BE', roughness: 0.8, vertexColors: true, side: THREE.DoubleSide})),
      x, 0, 2.2);
    for (const s of [-1, 1]) cajaM(g, horm, 0.4, 30, 2.2, x + s * 4.8, 15, 0);
    cajaM(g, asfalto(), 9.2, 30, 0.1, x, 15, -0.1);
    caja(g, luz('#FFE7B8', 2.4, 0.6), 0.3, 28, 0.08, x - 2, 15, 6.9);
    caja(g, luz('#FFE7B8', 2.4, 0.6), 0.3, 28, 0.08, x + 2, 15, 6.9);
    caja(g, std('#101214', 1), 9.6, 0.2, 7.4, x, 29.9, 0);
  }
  // Acceso: calzadas, mediana con barrera, arcenes con biondas, marcas, farolas y pórtico.
  cajaM(g, asfalto(), 28, 50, 0.25, 0, -25, -0.25);
  barreraNJ(g, 0, -25, 0, 50);
  for (const x of [-6.5, 6.5]) {
    discontinua(g, [x, -50], [x, -1], 0.002, 3, 9, 0.12);
    for (const s of [-1, 1]) linea(g, [x + s * 4.6, -50], [x + s * 4.6, -1], 0.002, 0.15);
  }
  for (const s of [-1, 1]) bionda(g, Array.from({length: 13}, (_, i) => [s * 13.6, -49 + i * 4, 0, 0] as [number, number, number, number]));
  for (const x of [-13.5, 13.5]) cilindro(g, galvanizado(), 0.22, 0.2, 7, x, -32, 0, 12);
  caja(g, galvanizado(), 27.4, 0.5, 0.5, 0, -32, 6.6);
  placa(g, matRotulo('TÚNEL  ·  1 240 m', '#1E4F9A', '#FFFFFF', 1024, 192, 0.6), 7.2, 1.35, -6.5, -32.3, 5.0);
  placa(g, matRotulo('↓  ↓   80', '#1E1F21', '#3BF59A', 512, 192, 1.6), 4.0, 1.35, 6.5, -32.3, 5.0);
  for (const y of [-45, -15]) for (const s of [-1, 1]) farola(g, s * 14.3, y, 0, 'autopista', s > 0 ? Math.PI : 0);
  cajaM(g, cesped('#7E9A5A'), 90, 50, 0.2, 0, -25, -0.22);
  return normalizar(g, {tipo: 'agua'});
};

/** Puerta de esclusa (hoja de busco): tablero con largueros, pasarela con barandilla y balancín. */
const hojaEsclusa = (g: THREE.Object3D, x: number, y: number, z: number, giro: number, largo: number, alto: number, lado: number) => {
  const h = new THREE.Group();
  h.position.set(x, y, z);
  h.rotation.z = giro;
  g.add(h);
  const madera2 = std('#5A4636', 0.85);
  cajaM(h, madera2, largo, 0.6, alto, lado * largo / 2, 0, 0);
  for (let k = 1; k < 5; k++) caja(h, std('#3A3D40', 0.5, 0.6), largo, 0.66, 0.2, lado * largo / 2, 0, (alto * k) / 5);
  caja(h, std('#7A6A55', 0.8), largo, 1.0, 0.08, lado * largo / 2, 0, alto);
  barandilla(h, std('#E8E6E0', 0.5), v3(0, -0.45, alto + 0.08), v3(lado * largo, -0.45, alto + 0.08), 1.0, 0.5, 0.02);
  // Balancín (viga de maniobra) que vuela sobre el cajero.
  caja(h, std('#6B5A45', 0.85), 7, 0.4, 0.4, -lado * 3.0, 0, alto + 0.6);
};

/**
 * Esclusa de canal (cámara de 85 × 12 m, salto de 5 m): cajeros de hormigón con albardilla y bolardos, puertas de
 * busco de dos hojas aguas arriba y aguas abajo con pasarelas y balancines, cámara vacía (nivel bajo), escalas,
 * caseta del esclusero de ladrillo y farolas.
 */
const pEsclusa = () => {
  const g = new THREE.Group();
  const W = 12;
  const Lc = 85;
  const zAlta = -1.5;
  const zBaja = -6.5;
  const fondo = -9;
  const horm = hormigonM('#B9B4AA');
  // Cajeros a ambos lados de todo el canal.
  for (const s of [-1, 1]) {
    cajaM(g, horm, 2.5, 160, -fondo, s * (W / 2 + 1.25), 0, fondo);
    caja(g, granito(), 2.7, 160, 0.25, s * (W / 2 + 1.25), 0, -0.25);
    cajaM(g, [cesped(), cesped(), cesped(), cesped(), cesped(), horm], 14, 160, 1, s * (W / 2 + 9.5), 0, -1);
    cajaM(g, hormigonM('#A8A49C'), 4, 160, 0.05, s * (W / 2 + 4.5), 0, -0.04);
  }
  // Lecho y láminas de agua: alta aguas arriba (y > Lc/2), baja en la cámara y aguas abajo.
  cajaM(g, std('#3A4446', 1), W, 160, 0.3, 0, 0, fondo - 0.3);
  caja(g, agua('#4D7C86'), W, 80 - Lc / 2 + 0.0, 0.05, 0, (80 + Lc / 2) / 2, zAlta - 0.05).castShadow = false;
  caja(g, agua('#4D7C86'), W, 80 + Lc / 2, 0.05, 0, -(80 - Lc / 2) / 2, zBaja - 0.05).castShadow = false;
  // Umbral de aguas arriba (escalón del salto) y puertas.
  cajaM(g, horm, W, 3, zAlta - 1 - fondo, 0, Lc / 2 + 1.5, fondo);
  for (const s of [-1, 1]) {
    hojaEsclusa(g, s * W / 2, Lc / 2, zAlta - 1, s > 0 ? Math.PI + 0.32 : -0.32, W / 2 / Math.cos(0.32), 1 - zAlta + 0.6, 1);
    hojaEsclusa(g, s * W / 2, -Lc / 2, fondo, s > 0 ? Math.PI - 0.32 : 0.32, W / 2 / Math.cos(0.32), -fondo + 0.6, 1);
  }
  // Bolardos, escalas, caseta del esclusero, farolas.
  for (const s of [-1, 1]) {
    for (let y = -Lc / 2 + 6; y < Lc / 2 - 4; y += 12) {
      poner(g, torno('bolardoEsc', [[0.001, 0], [0.22, 0], [0.18, 0.1], [0.16, 0.45], [0.24, 0.55], [0.22, 0.62], [0.001, 0.64]], 14), fundicion(), s * (W / 2 + 0.6), y, 0);
      for (let k = 0; k < 14; k++) caja(g, std('#3A3D40', 0.5, 0.6), 0.5, 0.05, 0.05, s * (W / 2 - 0.05), y + 3, -0.4 - k * 0.6);
    }
  }
  const casa = new THREE.Group();
  casa.position.set(W / 2 + 9, Lc / 2 + 6, 0);
  g.add(casa);
  cuatroMuros(casa, ladrillo('#9A5A40'), 7, 6, 3.0, 0.3, {f: fila([-1.8, 1.8], 0.9, 1.0, 1.3), d: fila([0], 0.9, 1.0, 1.3), b: fila([0], 0.9, 1.0, 1.3), i: [{x: 0, z: 0, w: 1.0, h: 2.2}]});
  const vc = ventanas(casa, {marco: '#F4F2EC', hojas: 'contraventanas', colorHojas: '#2E4A6A', alfeizar: '#E3DCCB', luces: 0.6}, 191);
  vc.muro(0, -3, 0, 0, fila([-1.8, 1.8], 0.9, 1.0, 1.3));
  vc.muro(3.5, 0, 0, Math.PI / 2, fila([0], 0.9, 1.0, 1.3));
  vc.muro(0, 3, 0, Math.PI, fila([0], 0.9, 1.0, 1.3));
  vc.fin();
  puerta(casa, -3.5, 0, 0, -Math.PI / 2, 1.0, 2.2, '#2E4A6A', 'paneles', 0.12, false);
  interior(casa, 6.4, 5.4, 3, 0, 0, 0);
  tejado(casa, tejas('#9A4A32', false), 'dos', 7, 6, 2.2, 0.4, 0, 0, 3.0, 0, std('#F4F2EC', 0.6));
  for (const y of [-Lc / 2, 0, Lc / 2]) for (const s of [-1, 1]) farola(g, s * (W / 2 + 3), y + s * 6, 0, 'clasica');
  arboles(g, 'tilo', [[-W / 2 - 10, -50], [-W / 2 - 11, -20], [-W / 2 - 10, 15], [W / 2 + 11, -35], [W / 2 + 10, 0], [-W / 2 - 10, 55]], 193);
  return normalizarRasante(g, {tipo: 'agua'});
};

/**
 * Muelle fluvial con una gabarra amarrada (péniche Freycinet de 38,5 × 5,05 m, la medida de las esclusas francesas):
 * muro de muelle de sillería, explanada adoquinada con bolardos y cabos, escalera al agua, grúa de muelle, bancos,
 * farolas y árboles. La gabarra lleva casco con regala, escotillas corredizas de bodega, timonera y vivienda.
 */
const pMuelle = () => {
  const g = new THREE.Group();
  const L = 70;
  const zA = -3.5;
  // Agua a +y del muro (en y = 0); muelle a −y.
  cajaM(g, std('#3A4446', 1), L, 30, 0.3, 0, 15, -6.3);
  caja(g, agua(), L, 30, 0.05, 0, 15, zA - 0.05).castShadow = false;
  cajaM(g, silleria('#B9B1A0', 4), L, 1.4, 6, 0, -0.7, -6);
  caja(g, granito(), L, 1.5, 0.25, 0, -0.7, -0.25);
  cajaM(g, adoquin('#8E8880'), L, 20, 0.4, 0, -11.4, -0.4);
  // Escalera al agua junto al muro.
  for (let i = 0; i < 12; i++) cajaM(g, silleria('#B9B1A0', 4), 2.0, 1.4, -(zA - 0.3) - i * 0.28, -L / 2 + 6 + i * 0.3, 0.7, zA - 0.3);
  // Bolardos y cabos hasta la gabarra.
  const bol = torno('bolardoMuelle', [[0.001, 0], [0.25, 0], [0.2, 0.12], [0.18, 0.5], [0.3, 0.6], [0.28, 0.68], [0.001, 0.7]], 14);
  for (const x of [-22, -8, 8, 22]) poner(g, bol, fundicion(), x, -1.0, 0);
  // Gabarra: se construye a lo largo de y y se gira para quedar paralela al muro.
  const b = new THREE.Group();
  b.position.set(0, 3.6, zA - 1.8);
  b.rotation.z = Math.PI / 2;
  g.add(b);
  const casco = pintura('#1E2A3A', 0.25);
  const L2 = 38.5;
  poner(b, perfil('cascoPeniche', [[-L2 / 2, 0.4], [-L2 / 2 + 1.5, 0], [L2 / 2 - 2.5, 0], [L2 / 2, 1.2], [L2 / 2 + 0.2, 3.0], [-L2 / 2 - 0.2, 3.0]], 5.05, 0.15, 2.5), casco);
  caja(b, pintura('#9A2E24', 0.2), 5.12, L2 - 1, 0.25, 0, 0, 2.3);
  caja(b, std('#3A3D40', 0.6, 0.3), 5.1, L2 + 0.2, 0.15, 0, 0, 3.0);
  // Escotillas de bodega (techos corredizos ligeramente abombados).
  for (let i = 0; i < 9; i++) cajaR(b, std('#5A6A5A', 0.6, 0.2), 4.0, 2.5, 0.55, 0, -L2 / 2 + 8 + i * 2.6, 3.15, 0, 0.3);
  // Vivienda y timonera a popa (−y), con ventanas y barandilla.
  cajaR(b, std('#E8E6E0', 0.6), 4.6, 5.5, 2.0, 0, -L2 / 2 + 3.2, 3.15, 0, 0.05);
  for (const s of [-1, 1]) for (const y of [-L2 / 2 + 1.5, -L2 / 2 + 3.2, -L2 / 2 + 4.9]) caja(b, vidrio(true), 0.03, 0.9, 0.7, s * 2.31, y, 4.0);
  cajaR(b, std('#E8E6E0', 0.6), 2.4, 2.4, 2.0, 0, -L2 / 2 + 2.0, 5.15, 0, 0.05);
  caja(b, vidrioCoche(), 2.45, 2.0, 0.9, 0, -L2 / 2 + 2.0, 6.0);
  caja(b, std('#7A2A2A', 0.6), 2.7, 2.7, 0.12, 0, -L2 / 2 + 2.0, 7.15);
  barandilla(b, std('#E8E6E0', 0.5), v3(-2.4, -L2 / 2 + 0.3, 5.15), v3(2.4, -L2 / 2 + 0.3, 5.15), 0.8, 0.3, 0.02);
  caja(b, std('#3A3D40', 0.5, 0.5), 0.3, 0.3, 3, 1.5, -L2 / 2 + 0.5, 5.15);
  for (let i = 0; i < 3; i++) arbol(b, 'arbusto', -1.4 + i * 1.4, -L2 / 2 + 6.4, 5.15, 0.35);
  // Cabos de amarre.
  for (const [xb, yb] of [[-16, 2.0], [16, 2.0]]) barra(g, std('#D9CFB0', 0.9), v3(xb > 0 ? 22 : -22, -1.0, 0.6), v3(xb, yb + 0.6, zA + 1.2), 0.03, 4);
  // Grúa de muelle de pórtico pequeño, bancos, farolas y árboles.
  const acero = std('#2E4A6A', 0.5, 0.5);
  for (const x of [12, 18]) for (const y of [-1.5, -7.5]) caja(g, acero, 0.5, 0.5, 8, x, y, 0);
  caja(g, acero, 7, 7, 0.8, 15, -4.5, 8);
  caja(g, acero, 1.0, 16, 1.0, 15, -2, 8.8);
  caja(g, std('#E8C21A', 0.5, 0.2), 1.6, 2, 1.4, 15, 2, 7.6);
  barra(g, std('#1A1A1A', 0.5, 0.6), v3(15, 4.5, 8.6), v3(15, 4.5, 3), 0.03, 4);
  for (let i = 0; i < 4; i++) {
    farola(g, -27 + i * 18, -2.2, 0, 'clasica');
    banco(g, -18 + i * 18, -6, 0, Math.PI);
  }
  arboles(g, 'platano', Array.from({length: 6}, (_, i) => [-30 + i * 12, -14, 0, 0, 0.7]), 197);
  peatones(g, [[-10, -4, 0.3, 21], [4, -9, Math.PI + 0.4, 22], [-2, -3.2, Math.PI / 2, 23, 1]], 0);
  return normalizarRasante(g, {tipo: 'agua'});
};

// ── Equipamientos ────────────────────────────────────────────────────────────────────────────────────────────────

/** Cubierta plana con peto perimetral (y grava). */
const cubiertaPlana = (g: THREE.Object3D, w: number, l: number, x: number, y: number, z: number, mPeto: THREE.Material, peto = 0.9) => {
  caja(g, std('#8E8A82', 0.95), w - 0.2, l - 0.2, 0.06, x, y, z);
  for (const s of [-1, 1]) {
    cajaM(g, mPeto, w, 0.25, peto, x, y + s * (l / 2 - 0.125), z);
    cajaM(g, mPeto, 0.25, l - 0.5, peto, x + s * (w / 2 - 0.125), y, z);
  }
  caja(g, std('#D9D5CC', 0.7), w + 0.1, l + 0.1, 0.08, x, y, z + peto);
};
/** Equipos de climatización en cubierta (cajas con rejilla y ventiladores). */
const equiposClima = (g: THREE.Object3D, lugares: number[][]) => {
  repetir(g, memo('clima', () => new RoundedBoxGeometry(3.0, 1.8, 1.4, 1, 0.08).translate(0, 0, 0.7)), std('#B9BCBE', 0.5, 0.4), lugares);
  repetir(g, memo('ventClima', () => new THREE.CylinderGeometry(0.55, 0.55, 0.06, 16).rotateX(Math.PI / 2).translate(0, 0, 1.43)), std('#3A3D40', 0.5, 0.5),
    lugares.flatMap(([x, y, z, gi = 0]) => [-0.7, 0.7].map((d) => [x + Math.cos(gi) * d, y + Math.sin(gi) * d, z])));
};
/** Plazas de aparcamiento pintadas (líneas de 5 m cada 2,5 m) en filas: [x0, y, n, sentido]. */
const plazas = (g: THREE.Object3D, x0: number, y: number, n: number, z: number, sentido = 1) => {
  for (let i = 0; i <= n; i++) linea(g, [x0 + i * 2.5, y], [x0 + i * 2.5, y + sentido * 5], z, 0.12);
};
/** Rótulo luminoso sobre fachada (letras claras sobre banda de color). */
const rotuloFachada = (g: THREE.Object3D, texto: string, fondo: string, tinta: string, w: number, h: number, x: number, y: number, z: number, giro = 0) =>
  placa(g, matRotulo(texto, fondo, tinta, 1024, Math.round(1024 * h / w), 1.4), w, h, x, y, z, giro);

/**
 * Escuela de dos plantas en L (aulario de 50 × 12 m y ala de 12 × 30 m): ladrillo con grandes ventanales de aula,
 * marquesina de entrada, cubiertas planas con peto, patio de juegos con pista polideportiva pintada, canastas,
 * valla, árboles y bancos.
 */
const pEscuela = () => {
  const g = new THREE.Group();
  cajaM(g, cesped('#7A9A52'), 76, 60, 0.1, 0, 0, -0.1);
  const lad = ladrillo('#B5704E', '#D8CFC0');
  const hp = 3.6;
  const V = ventanas(g, {marco: '#2F5A8A', hojas: 'estor', colorHojas: '#E9E1CF', alfeizar: '#D9D3C6', cruz: true, luces: 0.5}, 201);
  const fil = (n: number, w0: number) => Array.from({length: n}, (_, i) => -w0 / 2 + w0 / n * (i + 0.5));
  // Aulario a lo largo de x.
  const xa = -6;
  const ya = -8;
  const hf: Hueco[] = [...fila(fil(14, 50).filter((x) => Math.abs(x) > 2.5), 1.0, 2.4, 1.7), ...fila(fil(14, 50), hp + 1.0, 2.4, 1.7)];
  cuatroMuros(g, lad, 50, 12, 2 * hp, 0.3, {f: [...hf, {x: 0, z: 0, w: 3.2, h: 2.6}], b: [...fila(fil(14, 50), 1.0, 2.4, 1.7), ...fila(fil(14, 50), hp + 1.0, 2.4, 1.7)],
    i: fila([-3, 3], hp + 1.0, 1.4, 1.7)}, undefined, 0, 0, xa, ya, 0);
  V.muro(xa, ya - 6, 0, 0, hf);
  V.muro(xa, ya + 6, 0, Math.PI, [...fila(fil(14, 50), 1.0, 2.4, 1.7), ...fila(fil(14, 50), hp + 1.0, 2.4, 1.7)]);
  V.muro(xa - 25, ya, 0, -Math.PI / 2, fila([-3, 3], hp + 1.0, 1.4, 1.7));
  interior(g, 49.4, 11.4, 2 * hp, xa, ya, 0);
  puerta(g, xa, ya - 6, 0, 0, 3.2, 2.6, '#2F5A8A', 'tienda', 0.15, false);
  cubiertaPlana(g, 50, 12, xa, ya, 2 * hp, lad);
  // Ala a lo largo de y en el extremo este.
  const xb = xa + 25 - 6;
  const yb = ya + 6 + 15;
  const hb = [...fila(fil(8, 30), 1.0, 2.4, 1.7), ...fila(fil(8, 30), hp + 1.0, 2.4, 1.7)];
  cuatroMuros(g, lad, 12, 30, 2 * hp, 0.3, {i: hb, d: hb, b: fila([-3, 3], hp + 1.0, 1.4, 1.7)}, V, 0, 0, xb, yb, 0);
  interior(g, 11.4, 29.4, 2 * hp, xb, yb, 0);
  cubiertaPlana(g, 12, 30, xb, yb, 2 * hp, lad);
  V.fin();
  // Marquesina, rótulo, reloj.
  caja(g, std('#D9D5CC', 0.6), 9, 3.5, 0.35, xa, ya - 7.6, 3.2);
  for (const s of [-1, 1]) cilindro(g, std('#2F5A8A', 0.4, 0.5), 0.12, 0.12, 3.2, xa + s * 4.2, ya - 9.0, 0, 12);
  rotuloFachada(g, 'COLEGIO PÚBLICO', '#2F5A8A', '#FFFFFF', 7, 0.8, xa, ya - 6.05, 6.0);
  equiposClima(g, [[xa - 15, ya, 2 * hp], [xa + 10, ya, 2 * hp], [xb, yb + 8, 2 * hp]]);
  // Patio: pista de 28 × 15 con líneas, canastas, valla, árboles, bancos.
  const px = -12;
  const py = 14;
  cajaM(g, std('#7A4E3E', 0.9), 32, 19, 0.05, px, py, 0);
  cajaM(g, std('#3E7A5A', 0.9), 28, 15, 0.02, px, py, 0.05);
  const zp = 0.072;
  for (const [a, b] of [[[-14, -7.5], [14, -7.5]], [[14, -7.5], [14, 7.5]], [[14, 7.5], [-14, 7.5]], [[-14, 7.5], [-14, -7.5]], [[0, -7.5], [0, 7.5]]] as [number, number][][]) {
    linea(g, [px + a[0], py + a[1]], [px + b[0], py + b[1]], zp, 0.08);
  }
  poner(g, memo('circuloCentral', () => conAO(new THREE.RingGeometry(1.75, 1.83, 40), false)), pinturaVial(), px, py, zp);
  for (const s of [-1, 1]) {
    poner(g, memo('areaZona', () => conAO(new THREE.RingGeometry(6.67, 6.75, 40, 1, -Math.PI / 2, Math.PI), false)), pinturaVial(), px + s * 14, py, zp).rotation.z = s > 0 ? Math.PI : 0;
    const c = new THREE.Group();
    c.position.set(px + s * 15.2, py, 0);
    c.rotation.z = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(c);
    cilindro(c, std('#2F5A8A', 0.4, 0.5), 0.1, 0.1, 3.4, 0, 0, 0, 10);
    barra(c, std('#2F5A8A', 0.4, 0.5), v3(0, 0, 3.3), v3(0, -1.0, 3.3), 0.06, 8);
    caja(c, std('#F2F2EE', 0.4), 1.8, 0.05, 1.05, 0, -1.05, 2.9);
    poner(c, memo('aro', () => conAO(new THREE.TorusGeometry(0.23, 0.012, 6, 20), false)), std('#D9531E', 0.4, 0.5), 0, -1.35, 3.05);
  }
  for (const [a, b] of [[[-16, -9.5], [16, -9.5]], [[16, -9.5], [16, 9.5]], [[16, 9.5], [-16, 9.5]], [[-16, 9.5], [-16, -9.5]]] as [number, number][][]) {
    barandilla(g, std('#3E6A4A', 0.5, 0.4), v3(px + a[0], py + a[1], 0), v3(px + b[0], py + b[1], 0), 2.0, 0.15, 0.01);
  }
  arboles(g, 'tilo', [[20, 14], [26, -2], [-34, -20], [-34, 0], [-34, 22], [8, 26]], 203);
  for (const x of [8, 12]) banco(g, x, 2, 0, Math.PI);
  return normalizar(g, {tipo: 'equipamiento'});
};

/**
 * Comisaría de tres plantas (28 × 16 m): fachada de hormigón claro con banda azul, entrada acristalada con
 * marquesina, rótulo y farol azul, antena en la cubierta, aparcamiento con dos coches patrulla y bolardos.
 */
const pComisaria = () => {
  const g = new THREE.Group();
  cajaM(g, asfalto('#55575A'), 50, 40, 0.05, 0, 0, -0.05);
  cajaM(g, acera(), 50, 6, 0.15, 0, -17, 0);
  const hp = 3.5;
  const muro = hormigonM('#D6D2C8');
  const V = ventanas(g, {marco: '#3A3D40', hojas: 'estor', colorHojas: '#D9D4C8', alfeizar: null, cruz: true, luces: 0.6, fondo: 0.15}, 211);
  const fx = [-11, -7, -3, 3, 7, 11];
  const f: Hueco[] = [...fila(fx, 1.0, 2.2, 1.6), ...fila([-11, -7, -3, 0, 3, 7, 11], hp + 0.9, 2.2, 1.8), ...fila([-11, -7, -3, 0, 3, 7, 11], 2 * hp + 0.9, 2.2, 1.8)];
  const lado = [-5, 0, 5].flatMap((x) => [0, 1, 2].map((j) => ({x, z: j * hp + 0.9, w: 1.6, h: 1.8})));
  cuatroMuros(g, muro, 28, 16, 3 * hp, 0.3, {f: [...f, {x: 0, z: 0, w: 3.0, h: 2.8}], b: fila(fx, hp + 0.9, 2.2, 1.8), i: lado, d: lado}, undefined, 0, 0, -6, 2, 0.15);
  V.muro(-6, -6, 0.15, 0, f);
  V.muro(-6, 10, 0.15, Math.PI, fila(fx, hp + 0.9, 2.2, 1.8));
  V.muro(-20, 2, 0.15, -Math.PI / 2, lado);
  V.muro(8, 2, 0.15, Math.PI / 2, lado);
  V.fin();
  interior(g, 27.4, 15.4, 3 * hp, -6, 2, 0.15);
  puerta(g, -6, -6, 0.15, 0, 3.0, 2.8, '#3A3D40', 'tienda', 0.15, false);
  caja(g, std('#1E4FA3', 0.5), 28.1, 16.1, 0.6, -6, 2, 0.15 + hp - 0.3);
  cubiertaPlana(g, 28, 16, -6, 2, 0.15 + 3 * hp, muro);
  caja(g, std('#D9D5CC', 0.6), 7, 3, 0.3, -6, -7.5, 3.1);
  for (const s of [-1, 1]) caja(g, std('#3A3D40', 0.5, 0.5), 0.2, 0.2, 2.95, -6 + s * 3.2, -8.8, 0.15);
  rotuloFachada(g, 'POLICÍA', '#1E4FA3', '#FFFFFF', 5.5, 1.1, -6, -6.06, 6.5);
  // Farol azul, antena, bolardos.
  cilindro(g, std('#2A2B2D', 0.5, 0.5), 0.05, 0.05, 2.5, -10, -8.5, 0.15, 8);
  cajaR(g, luz('#3A7BFF', 2.4, 0.4), 0.4, 0.4, 0.5, -10, -8.5, 2.65, 0, 0.2);
  const zt = 0.15 + 3 * hp;
  cilindro(g, galvanizado(), 0.12, 0.05, 14, -14, 6, zt, 8);
  for (let k = 0; k < 4; k++) barra(g, galvanizado(), v3(-14, 6, zt + 5 + k * 2.5), v3(-12.6, 6, zt + 5 + k * 2.5), 0.02, 4);
  poner(g, memo('parabolaCom', () => conAO(new THREE.SphereGeometry(0.9, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3).rotateX(Math.PI / 2 + 0.4), false)), std('#ECEBE6', 0.4), -14, 6.8, zt + 9);
  equiposClima(g, [[-2, 6, zt], [2, 1, zt]]);
  for (let x = -18; x <= 6; x += 2) if (Math.abs(x + 6) > 2) bolardo(g, x, -14.5, 0.15);
  // Aparcamiento: dos patrullas y coches de servicio.
  plazas(g, 12, -6, 4, 0.002, 1);
  plazas(g, 12, 10, 4, 0.002, -1);
  for (const [x, y, gi] of [[13.25, -3.5, 0], [15.75, -3.5, 0]] as [number, number, number][]) {
    const c = cocheReal('policia', '#F4F4F2');
    c.position.set(x, y, 0);
    c.rotation.z = gi;
    g.add(c);
  }
  cochesSimples(g, [[18.25, -3.5, 0, 0], [13.25, 7.5, 0, Math.PI], [18.25, 7.5, 0, Math.PI]], 213);
  arboles(g, 'tilo', [[-22, -17], [10, -17], [22, -17]], 215);
  return normalizar(g, {tipo: 'equipamiento'});
};

/**
 * Autobomba urbana (9,5 × 2,5 × 3,3 m, dos ejes): cabina abatible con parabrisas y puente de luces, carrozado con
 * persianas de aluminio en los cofres, escalera de ganchos y escala en el techo, defensas, ruedas de 1 m y bandas
 * reflectantes.
 */
const autobomba = (g: THREE.Object3D, x: number, y: number, giro = 0) => {
  const c = new THREE.Group();
  c.position.set(x, y, 0);
  c.rotation.z = giro;
  g.add(c);
  const rojo = pintura('#B5221B', 0.25);
  const R = 0.5;
  poner(c, perfil('cabinaBomba', [[2.2, 0.75], [4.6, 0.75], [4.75, 1.4], [4.7, 2.4], [4.45, 3.15], [2.2, 3.15]], 2.5, 0.12, 0.8), rojo);
  caja(c, vidrioCoche(), 2.3, 0.05, 1.0, 0, 4.66, 2.05).rotation.x = -0.17;
  for (const s of [-1, 1]) caja(c, vidrioCoche(), 0.05, 1.4, 0.9, s * 1.26, 3.6, 2.1);
  caja(c, rejillaCoche(), 1.4, 0.05, 0.5, 0, 4.76, 0.95);
  for (const s of [-1, 1]) caja(c, luz('#FFF6E0', 2, 0.2), 0.3, 0.04, 0.15, s * 0.9, 4.77, 1.0);
  cajaR(c, luz('#FF2A2A', 2.4, 0.4), 2.2, 0.35, 0.18, 0, 3.6, 3.15, 0, 0.3);
  poner(c, perfil('cuerpoBomba', [[-4.6, 0.8], [2.1, 0.8], [2.1, 3.0], [-4.6, 3.0]], 2.5, 0.06, 0.8), rojo);
  const persiana = mat('persianaBomba', () => new THREE.MeshStandardMaterial({map: texLamas('#C9CDD1', 30), roughness: 0.35, metalness: 0.8, vertexColors: true}));
  for (const s of [-1, 1]) {
    for (const [yy, w] of [[1.2, 1.3], [-0.4, 1.4], [-2.1, 1.3], [-3.7, 1.2]]) caja(c, persiana, 0.04, w, 1.7, s * 1.255, yy, 1.05);
    caja(c, std('#F2F2EE', 0.4), 0.03, 9.2, 0.12, s * 1.26, -0.2, 0.85);
  }
  // Escalera en el techo y defensa delantera.
  const ac = std('#B9BEC2', 0.3, 0.9);
  for (const s of [-1, 1]) barra(c, ac, v3(s * 0.35, -4.6, 3.15), v3(s * 0.35, 2.5, 3.15), 0.04, 6);
  for (let k = 0; k < 18; k++) barra(c, ac, v3(-0.35, -4.4 + k * 0.4, 3.15), v3(0.35, -4.4 + k * 0.4, 3.15), 0.02, 4);
  caja(c, std('#9AA0A4', 0.3, 0.8), 2.5, 0.25, 0.3, 0, 4.85, 0.55);
  caja(c, std('#2A2B2D', 0.8), 2.2, 8.6, 0.4, 0, -0.1, 0.55);
  for (const s of [-1, 1]) for (const yy of [3.4, -2.6]) ruedaCoche(c, R, 0.32, s * 1.0, yy, '#C9CDD1');
};

/**
 * Parque de bomberos: nave de tres cocheras (puertas seccionales rojas de 4 × 4,5 m con ventanillas), bloque de dos
 * plantas para la dotación, torre de secado de mangueras de 18 m, rótulo, explanada de hormigón y una autobomba.
 */
const pBomberos = () => {
  const g = new THREE.Group();
  cajaM(g, hormigonM('#BDB8AE'), 50, 40, 0.05, 0, 0, -0.05);
  const lad = ladrillo('#A65A40', '#D2C8B8');
  // Cocheras.
  const xs = [-12, -6.5, -1];
  cuatroMuros(g, lad, 18, 18, 7, 0.35, {f: xs.map((x) => ({x: x + 6.5, z: 0, w: 4.2, h: 4.6})), d: fila([-4, 4], 3.0, 1.2, 1.5)}, undefined, 0, 0, -6.5, 4, 0);
  for (const x of xs) puerta(g, x, -5, 0, 0, 4.2, 4.6, '#B5221B', 'garaje', 0.2, false);
  for (const x of xs) for (let k = 0; k < 4; k++) caja(g, vidrio(true), 0.7, 0.02, 0.35, x - 1.5 + k * 1.0, -5.03 + 0.18, 3.2);
  interior(g, 17.3, 17.3, 7, -6.5, 4, 0);
  cubiertaPlana(g, 18, 18, -6.5, 4, 7, lad, 0.7);
  rotuloFachada(g, 'BOMBEROS', '#B5221B', '#FFFFFF', 9, 1.3, -6.5, -5.06, 5.2);
  // Bloque de la dotación.
  const V = ventanas(g, {marco: '#3A3D40', hojas: 'enrollable', colorHojas: '#D9CDB5', alfeizar: '#D9D3C6', cruz: true, luces: 0.55}, 221);
  const h1: HuecosCasa = {f: [...fila([-3, 3], 1.0, 1.4, 1.5), ...fila([-3, 0, 3], 4.4, 1.4, 1.5)], d: [...fila([-4, 0, 4], 1.0, 1.4, 1.5), ...fila([-4, 0, 4], 4.4, 1.4, 1.5)],
    b: fila([-3, 3], 4.4, 1.4, 1.5)};
  cuatroMuros(g, lad, 12, 18, 6.8, 0.3, {...h1, f: [...h1.f!, {x: 0, z: 0, w: 1.2, h: 2.3}]}, undefined, 0, 0, 8.5, 4, 0);
  V.muro(8.5, -5, 0, 0, h1.f!);
  V.muro(14.5, 4, 0, Math.PI / 2, h1.d!);
  V.muro(8.5, 13, 0, Math.PI, h1.b!);
  V.fin();
  puerta(g, 8.5, -5, 0, 0, 1.2, 2.3, '#3A3D40', 'vidriera', 0.15, false);
  interior(g, 11.4, 17.4, 6.8, 8.5, 4, 0);
  cubiertaPlana(g, 12, 18, 8.5, 4, 6.8, lad, 0.7);
  // Torre de mangueras.
  const t = new THREE.Group();
  t.position.set(-17.5, 12, 0);
  g.add(t);
  const ht: Hueco[] = [3, 7, 11, 15].map((z) => ({x: 0, z, w: 0.8, h: 1.4, arco: true}));
  cuatroMuros(t, lad, 4, 4, 18, 0.3, {f: ht, i: ht});
  interior(t, 3.4, 3.4, 18, 0, 0, 0);
  const vt = ventanas(t, {marco: '#3A3D40', alfeizar: '#D9D3C6', luces: 0.3}, 223);
  vt.muro(0, -2, 0, 0, ht);
  vt.muro(-2, 0, 0, -Math.PI / 2, ht);
  vt.fin();
  tejado(t, std('#4A4E54', 0.6), 'pabellon', 4, 4, 1.8, 0.3, 0, 0, 18);
  // Autobomba en la explanada y bolardos amarillos.
  autobomba(g, -12, -11.5, 0);
  for (const x of [-15.5, -9.5, -4, 1.5]) caja(g, pintura('#E8C21A', 0.2), 0.25, 0.25, 1.0, x, -6.0, 0);
  return normalizar(g, {tipo: 'equipamiento'});
};

/**
 * Supermercado de barrio grande (nave de 50 × 35 × 7,5 m): frente acristalado con marquesina corrida y rótulo
 * luminoso, carros en su refugio, muelle de carga trasero con dos rampas, equipos de frío en la cubierta y
 * aparcamiento de 60 plazas con farolas y árboles.
 */
const pSupermercado = () => {
  const g = new THREE.Group();
  cajaM(g, asfalto('#4E5053'), 80, 80, 0.05, 0, 0, -0.05);
  const panel = hormigonM('#E3DFD6');
  const y0 = 18;
  cuatroMuros(g, panel, 50, 35, 7.5, 0.3, {f: [{x: -6, z: 0, w: 30, h: 4.2}], b: [{x: -10, z: 0, w: 3.5, h: 4}, {x: -4, z: 0, w: 3.5, h: 4}]}, undefined, 0, 0, 0, y0, 0);
  interior(g, 49.4, 34.4, 7.5, 0, y0, 0);
  // Frente de vidrio con montantes y puertas automáticas.
  const yf = y0 - 17.5;
  caja(g, vidrio(true), 30, 0.05, 4.2, -6, yf + 0.15, 0);
  for (let x = -21; x <= 9; x += 2.5) caja(g, std('#3A3D40', 0.4, 0.6), 0.08, 0.12, 4.2, x, yf + 0.12, 0);
  for (const x of [-15, 3]) caja(g, std('#3A3D40', 0.4, 0.6), 2.4, 0.15, 0.15, x, yf + 0.1, 2.4);
  caja(g, std('#E3DFD6', 0.6), 34, 5, 0.4, -6, yf - 2.5, 4.3);
  for (let x = -22; x <= 10; x += 8) cilindro(g, std('#3A3D40', 0.4, 0.6), 0.15, 0.15, 4.3, x, yf - 4.7, 0, 12);
  caja(g, std('#2E7D5B', 0.5), 50.2, 0.2, 1.5, 0, yf - 0.1, 6.0);
  rotuloFachada(g, 'SUPERMERCADO', '#2E7D5B', '#FFFFFF', 18, 1.3, -6, yf - 0.22, 6.1);
  cubiertaPlana(g, 50, 35, 0, y0, 7.5, panel, 0.6);
  equiposClima(g, [[-15, y0 + 5, 7.5], [-5, y0 + 5, 7.5], [5, y0 + 5, 7.5], [15, y0 + 10, 7.5, Math.PI / 2], [15, y0, 7.5, Math.PI / 2]]);
  // Muelle de carga.
  for (const x of [-10, -4]) {
    puerta(g, x, y0 + 17.5, 0, Math.PI, 3.5, 4.0, '#9AA0A4', 'garaje', 0.15, false);
    caja(g, std('#1E1F21', 0.8), 3.6, 0.5, 4.2, x, y0 + 17.8, 0);
  }
  cajaM(g, hormigonM('#B9B4AA'), 14, 3, 1.2, -7, y0 + 19, 0);
  // Carros en su refugio.
  const carro = memo('carroCompra', () => {
    const p: THREE.BufferGeometry[] = [new THREE.BoxGeometry(0.55, 0.9, 0.45).translate(0, 0, 0.75).toNonIndexed(),
      new THREE.BoxGeometry(0.5, 0.05, 0.05).translate(0, -0.55, 1.05).toNonIndexed(), new THREE.BoxGeometry(0.45, 0.8, 0.04).translate(0, 0, 0.12).toNonIndexed()];
    for (const pp of p) pp.deleteAttribute('uv');
    return mergeGeometries(p)!;
  });
  repetir(g, carro, std('#B9BEC2', 0.35, 0.8), Array.from({length: 10}, (_, i) => [14 + i * 0.32, yf - 4, 0, 0]));
  caja(g, std('#2E7D5B', 0.5), 4.2, 1.6, 0.08, 15.5, yf - 4, 2.1);
  for (const [x, y] of [[13.5, -4.8], [17.5, -4.8], [13.5, -3.2], [17.5, -3.2]]) caja(g, std('#3A3D40', 0.5, 0.5), 0.06, 0.06, 2.1, x, yf + y + 4 - 4, 0);
  // Aparcamiento.
  const z = 0.002;
  const r = azar(231);
  const coches: number[][] = [];
  for (const [y, sentido] of [[-36, 1], [-26, -1], [-21, 1], [-11, -1]] as [number, number][]) {
    plazas(g, -35, y, 28, z, sentido);
    for (let i = 0; i < 28; i++) if (r() < 0.55) coches.push([-35 + 1.25 + i * 2.5, y + sentido * 2.5, 0, sentido > 0 ? 0 : Math.PI]);
  }
  cochesSimples(g, coches, 233);
  for (const x of [-30, -10, 10, 30]) farola(g, x, -23.5, 0, 'doble', Math.PI / 2);
  arboles(g, 'tilo', [[-38, -38], [38, -38], [-38, -6], [38, -6]], 235);
  return normalizar(g, {tipo: 'equipamiento'});
};

/**
 * Estación de servicio: marquesina de 30 × 16 m a 5,5 m sobre cuatro pilares con luminarias en su cara inferior,
 * tres islas con dos surtidores cada una, tienda de 14 × 9 m acristalada, monolito de precios luminoso de 7 m (sin
 * marcas), poste de aire y agua, y dos coches repostando.
 */
const pGasolinera = () => {
  const g = new THREE.Group();
  cajaM(g, hormigonM('#C9C5BC'), 60, 46, 0.05, 0, 0, -0.05);
  cajaM(g, asfalto(), 60, 10, 0.06, 0, -26, -0.06);
  const verde = std('#2E7D5B', 0.5);
  // Marquesina.
  const zm = 5.5;
  for (const [x, y] of [[-10, -4], [10, -4], [-10, 4], [10, 4]]) caja(g, std('#E8E6E0', 0.5, 0.2), 0.6, 0.6, zm, x, y, 0);
  cajaM(g, [verde, verde, verde, verde, std('#E8E6E0', 0.6), std('#E8E6E0', 0.6)], 30, 16, 1.1, 0, 0, zm);
  caja(g, std('#F2F2EE', 0.5), 30.1, 16.1, 0.25, 0, 0, zm + 0.45);
  const lug: number[][] = [];
  for (let x = -12; x <= 12; x += 4) for (const y of [-5, 0, 5]) lug.push([x, y, zm - 0.04]);
  repetir(g, memo('luzMarq', () => new THREE.BoxGeometry(1.2, 0.6, 0.04)), luz('#FFFFFF', 2.6, 0.6), lug);
  // Islas y surtidores.
  for (const x of [-8, 0, 8]) {
    cajaR(g, std('#D9D5CC', 0.7), 1.4, 7, 0.2, x, 0, 0, 0, 0.2);
    for (const y of [-1.8, 1.8]) {
      cajaR(g, std('#F2F2EE', 0.4), 0.9, 0.6, 2.2, x, y, 0.2, 0, 0.1);
      caja(g, verde, 0.92, 0.62, 0.35, x, y, 2.1);
      for (const s of [-1, 1]) {
        caja(g, luz('#9FE0B8', 0.8, 0.5), 0.5, 0.02, 0.28, x, y + s * 0.31, 1.45);
        barra(g, std('#1E1F21', 0.6), v3(x + 0.3 * s, y + s * 0.31, 1.2), v3(x + 0.45 * s, y + s * 0.35, 0.6), 0.02, 4);
      }
    }
    for (const y of [-3.3, 3.3]) cilindro(g, pintura('#E8C21A', 0.2), 0.12, 0.12, 0.9, x, y, 0.2, 10);
  }
  // Tienda.
  const ty = 15;
  cuatroMuros(g, hormigonM('#E3DFD6'), 14, 9, 4.2, 0.3, {f: [{x: 0, z: 0, w: 10, h: 3.0}], d: fila([0], 1.0, 1.4, 1.2)}, undefined, 0, 0, 0, ty, 0);
  interior(g, 13.4, 8.4, 4.2, 0, ty, 0);
  caja(g, vidrio(true), 10, 0.05, 3.0, 0, ty - 4.35, 0);
  for (let x = -5; x <= 5; x += 2) caja(g, std('#3A3D40', 0.4, 0.6), 0.08, 0.1, 3.0, x, ty - 4.38, 0);
  caja(g, verde, 14.2, 0.2, 1.0, 0, ty - 4.55, 3.2);
  rotuloFachada(g, 'TIENDA 24 H', '#2E7D5B', '#FFFFFF', 5, 0.8, 0, ty - 4.67, 3.3);
  cubiertaPlana(g, 14, 9, 0, ty, 4.2, hormigonM('#E3DFD6'), 0.5);
  // Monolito de precios.
  const m = new THREE.Group();
  m.position.set(-24, -18, 0);
  g.add(m);
  cajaR(m, std('#E8E6E0', 0.5), 2.2, 0.5, 7, 0, 0, 0, 0, 0.05);
  caja(m, verde, 2.25, 0.55, 1.4, 0, 0, 5.6);
  ['1,72', '1,65', '1,89'].forEach((p, i) => {
    for (const s of [-1, 1]) placa(m, matRotulo(p, '#141414', '#FFB21A', 256, 128, 1.8), 1.6, 0.8, 0, s * 0.255, 1.2 + i * 1.3, s > 0 ? Math.PI : 0);
  });
  for (const s of [-1, 1]) placa(m, matRotulo('GASÓLEO · SP95 · SP98', '#2E7D5B', '#FFFFFF', 512, 128, 1.0), 2.0, 0.5, 0, s * 0.28, 6.1, s > 0 ? Math.PI : 0);
  // Aire y agua, papeleras, coches.
  cajaR(g, std('#2F5A8A', 0.5), 0.6, 0.4, 1.4, 20, 10, 0, 0, 0.1);
  for (const [x, y, gi, t] of [[-4, -1.2, 0, 'berlina'], [4, 1.2, Math.PI, 'compacto']] as [number, number, number, TipoCoche][]) {
    const c = cocheReal(t, t === 'berlina' ? '#9AA0A6' : '#2F4A6B');
    c.position.set(x, y, 0);
    c.rotation.z = gi;
    g.add(c);
  }
  arboles(g, 'tilo', [[26, -18], [26, 18], [-26, 18]], 241);
  return normalizar(g, {tipo: 'equipamiento'});
};

/**
 * Centro comercial (120 × 80 m, dos plantas de 7 m): fachadas de paneles con bandas de las tiendas ancla, atrio
 * acristalado de entrada con marquesina y rótulo, lucernarios corridos en la cubierta, equipos de clima y un gran
 * aparcamiento con árboles y farolas.
 */
const pCentroComercial = () => {
  const g = new THREE.Group();
  cajaM(g, asfalto('#4E5053'), 180, 150, 0.05, 0, -20, -0.05);
  const panel = hormigonM('#E6E1D6');
  const metal = std('#8E969C', 0.4, 0.6);
  const W = 120;
  const L = 80;
  const H = 14;
  const y0 = 15;
  cajaM(g, [panel, panel, panel, panel, std('#9C9890'), std('#9C9890')], W, L, H, 0, y0, 0);
  // Bandas de chapa y tiendas ancla en los extremos con su rótulo.
  for (const s of [-1, 1]) {
    cajaM(g, metal, 30, 0.4, 4, s * 45, y0 - L / 2 - 0.2, H - 5);
    rotuloFachada(g, s < 0 ? 'HOGAR' : 'MODA', s < 0 ? '#2F4A6B' : '#7A2A2A', '#FFFFFF', 12, 2.2, s * 45, y0 - L / 2 - 0.42, H - 4.1);
    caja(g, vidrio(true), 20, 0.1, 4.5, s * 45, y0 - L / 2 - 0.05, 0);
  }
  // Atrio central acristalado.
  const ax = 0;
  const ay = y0 - L / 2 - 6;
  cajaM(g, vidrio(true), 28, 12, H + 4, ax, ay + 6, 0);
  for (let x = -14; x <= 14; x += 3.5) caja(g, std('#3A3D40', 0.4, 0.6), 0.2, 0.25, H + 4, ax + x, ay, 0);
  for (let z = 4.5; z < H + 4; z += 4.5) caja(g, std('#3A3D40', 0.4, 0.6), 28, 0.25, 0.2, ax, ay, z);
  caja(g, std('#ECE8DE', 0.6), 34, 16, 0.6, ax, ay + 6, H + 4);
  caja(g, std('#ECE8DE', 0.6), 20, 6, 0.4, ax, ay - 3, 4.5);
  rotuloFachada(g, 'CENTRO COMERCIAL', '#1E1F21', '#FFFFFF', 20, 1.6, ax, ay - 0.3, H + 1.6);
  // Lucernarios corridos y climatización.
  for (const y of [y0 - 15, y0, y0 + 15]) poner(g, memo('lucernario', () => conAO(uvMetros(extruirYZ(forma([[-2.5, 0], [2.5, 0], [0, 2.2]]), 80)), false)),
    vidrio(true), 0, y, H).rotation.z = Math.PI / 2;
  equiposClima(g, [[-48, y0 - 25, H], [-40, y0 - 25, H], [40, y0 + 25, H], [48, y0 + 25, H], [-48, y0 + 25, H], [45, y0 - 25, H]]);
  // Aparcamiento.
  const r = azar(251);
  const coches: number[][] = [];
  for (let k = 0; k < 4; k++) {
    const y = -48 - k * 12;
    for (const [yy, sentido] of [[y, 1], [y - 0, -1]] as [number, number][]) {
      plazas(g, -75, yy, 60, 0.002, sentido);
      for (let i = 0; i < 60; i++) if (r() < 0.5 && Math.abs(-75 + 1.25 + i * 2.5) > 6) coches.push([-75 + 1.25 + i * 2.5, yy + sentido * 2.5, 0, sentido > 0 ? 0 : Math.PI]);
    }
  }
  cochesSimples(g, coches, 253);
  for (let k = 0; k < 4; k++) for (const x of [-60, -30, 30, 60]) farola(g, x, -42 - k * 12, 0, 'doble', Math.PI / 2);
  arboles(g, 'tilo', Array.from({length: 14}, (_, i) => [-78 + i * 12, -38, 0]), 255);
  return normalizar(g, {tipo: 'equipamiento'});
};

// ── Catálogo ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** Cada pieza estrena sus materiales (así se puede fundir o teñir una sin tocar a las demás). */
const nueva = (f: (v?: string) => THREE.Group) => (v?: string) => {
  const antes = mats;
  mats = new Map();
  try {
    return f(v);
  } finally {
    mats = antes;
  }
};

export type CategoriaUrbana = 'viviendas' | 'interiores' | 'calles' | 'mobiliario' | 'agua' | 'equipamientos' | 'trafico';

export type FichaUrbana = {
  /** Rótulo en español. */
  nombre: string;
  categoria: CategoriaUrbana;
  /** Medidas reales [ancho x, fondo y, alto z] en metros de la variante por defecto (también en userData.metros). */
  metros: [number, number, number];
  /** Variantes que acepta crear() (la primera es la de por defecto). */
  variantes?: string[];
  /** Crea la pieza: grupo normalizado a dimensión mayor = 1, base (o rasante) en z = 0, fachada principal a −y. */
  crear: (variante?: string) => THREE.Group;
};

const ficha = (nombre: string, categoria: CategoriaUrbana, metros: [number, number, number], f: (v?: string) => THREE.Group,
  variantes?: string[]): FichaUrbana => ({nombre, categoria, metros, variantes, crear: nueva(f)});

/** El kit urbano completo, por clave. */
export const KIT_URBANO: Record<string, FichaUrbana> = {
  // Viviendas por región
  'casa-suburbana-eeuu': ficha('Casa suburbana (EE. UU.)', 'viviendas', [31.2, 35, 10.4], pCasaSuburbana, ['colonial', 'azul']),
  'casa-adosada-europea': ficha('Casas adosadas europeas', 'viviendas', [22, 15.3, 10.5], pCasaAdosada, ['reino-unido', 'paises-bajos']),
  'casa-mediterranea': ficha('Casa mediterránea', 'viviendas', [18.2, 16.2, 9.7], pCasaMediterranea, ['espanola', 'griega']),
  'casa-japonesa': ficha('Casa japonesa', 'viviendas', [24.2, 20.9, 9.3], pCasaJaponesa),
  'bloque-paneles': ficha('Bloque soviético de paneles', 'viviendas', [70, 35.9, 29.1], pBloquePaneles),
  'edificio-haussmann': ficha('Edificio haussmanniano (París)', 'viviendas', [26.7, 23.8, 24.2], pHaussmann),
  'brownstone-nueva-york': ficha('Brownstones de Nueva York', 'viviendas', [19.5, 23.2, 16.5], pBrownstone),
  'torre-residencial-asia': ficha('Torre residencial asiática', 'viviendas', [70, 64, 129], pTorreAsiatica),
  'asentamiento-informal': ficha('Asentamiento informal', 'viviendas', [33.7, 28, 9.2], pAsentamiento),
  'villa-oriente-medio': ficha('Villa de Oriente Medio', 'viviendas', [34.6, 29.5, 13.3], pVilla),
  // Interiores y detalle
  'casa-corte': ficha('Casa en corte con interiores', 'interiores', [17.9, 13.4, 8.8], pCasaCorte),
  'puerta-detalle': ficha('Puerta (detalle)', 'interiores', [4.6, 3, 3.9], pPuerta, ['clasica', 'vidriera', 'arco', 'garaje', 'tienda']),
  'ventana-detalle': ficha('Ventana (detalle)', 'interiores', [2.8, 1.2, 3], pVentana, ['contraventanas', 'enrollable', 'forja', 'guillotina']),
  // Calles
  calle: ficha('Calle con aceras', 'calles', [21.5, 30, 9], pCalle, ['residencial', 'avenida']),
  cruce: ficha('Cruce con semáforos', 'calles', [44, 44, 9], pCruce),
  rotonda: ficha('Glorieta', 'calles', [75, 75, 14.3], pRotonda),
  'enlace-autopista': ficha('Enlace de autopista', 'calles', [140, 160, 11.5], pEnlace, ['con-trafico', 'vacia']),
  // Río, puentes y canales
  'rio-malecon': ficha('Río con malecón', 'agua', [80, 78.6, 17.2], pRioMalecon),
  'puente-viga': ficha('Puente de vigas', 'agua', [100, 95, 17.9], pPuenteViga, ['con-rio', 'solo']),
  'puente-arco': ficha('Puente de arcos de piedra', 'agua', [110, 98.4, 17.2], pPuenteArco, ['con-rio', 'solo']),
  'puente-colgante': ficha('Puente colgante', 'agua', [220, 532.4, 99.8], pPuenteColgante),
  'puente-basculante': ficha('Puente basculante', 'agua', [100, 106.4, 37.4], pPuenteBasculante, ['abierto', 'cerrado']),
  'boca-tunel': ficha('Boca de túnel', 'agua', [92.1, 110, 38.7], pBocaTunel),
  esclusa: ficha('Esclusa de canal', 'agua', [48.5, 160, 23.4], pEsclusa),
  'muelle-fluvial': ficha('Muelle fluvial con gabarra', 'agua', [71.9, 51.4, 16.1], pMuelle),
  // Mobiliario
  farola: ficha('Farola', 'mobiliario', [2.4, 0.5, 8.4], pFarola, ['moderna', 'clasica', 'doble', 'autopista']),
  semaforo: ficha('Semáforo', 'mobiliario', [6.8, 0.5, 6.5], pSemaforo, ['brazo', 'columna', 'rojo']),
  senal: ficha('Señal de tráfico', 'mobiliario', [0.7, 0.1, 3], pSenal, ['stop', 'ceda', 'prohibido', 'velocidad', 'peatones', 'metro', 'aparcamiento', 'bus']),
  'parada-autobus': ficha('Parada de autobús', 'mobiliario', [7, 3.4, 3.2], pParadaAutobus),
  banco: ficha('Banco', 'mobiliario', [1.8, 0.6, 0.9], pBanco),
  arbol: ficha('Árbol', 'mobiliario', [9.9, 10.7, 13.9], pArbol, ['platano', 'tilo', 'pino', 'cipres', 'palmera', 'cerezo', 'olivo', 'arbusto']),
  'boca-metro': ficha('Boca de metro', 'mobiliario', [9, 13, 8.4], pBocaMetro),
  quiosco: ficha('Quiosco de prensa', 'mobiliario', [5, 4, 3.8], pQuiosco),
  buzon: ficha('Buzón de correos', 'mobiliario', [0.5, 0.6, 1.3], pBuzon, ['eeuu', 'reino-unido', 'europa']),
  hidrante: ficha('Hidrante', 'mobiliario', [0.4, 0.4, 0.9], pHidrante, ['eeuu', 'europa']),
  // Tráfico
  coche: ficha('Coche', 'trafico', [2.2, 4.8, 1.5], pCoche, ['berlina', 'compacto', 'suv', 'policia']),
  'taxi-nueva-york': ficha('Taxi amarillo de Nueva York', 'trafico', [2.2, 4.8, 1.8], pTaxiNY),
  'taxi-londres': ficha('Taxi negro de Londres', 'trafico', [2.1, 4.7, 2], pTaxiLondres),
  'autobus-urbano': ficha('Autobús urbano', 'trafico', [3.2, 12.5, 3.2], pAutobus, ['urbano', 'dos-pisos']),
  tranvia: ficha('Tranvía', 'trafico', [2.5, 32.2, 5.4], pTranvia),
  'metro-elevado': ficha('Metro elevado', 'trafico', [9.8, 61.4, 13.1], pMetroElevado),
  bicicleta: ficha('Bicicleta', 'trafico', [0.6, 1.9, 1.1], pBicicleta, ['urbana', 'ciclista']),
  peatones: ficha('Peatones', 'trafico', [6.7, 4, 1.9], pPeatones, ['grupo', 'uno']),
  // Equipamientos
  escuela: ficha('Escuela', 'equipamientos', [79.4, 61.6, 14.1], pEscuela),
  comisaria: ficha('Comisaría', 'equipamientos', [56.9, 44.6, 24.7], pComisaria),
  bomberos: ficha('Parque de bomberos', 'equipamientos', [50, 40, 19.8], pBomberos),
  supermercado: ficha('Supermercado', 'equipamientos', [88.6, 84.8, 12.6], pSupermercado),
  gasolinera: ficha('Gasolinera', 'equipamientos', [64.3, 55.1, 12.1], pGasolinera),
  'centro-comercial': ficha('Centro comercial', 'equipamientos', [180, 165, 18.7], pCentroComercial),
};

/** Categorías en orden de presentación, con su rótulo. */
export const CATEGORIAS_URBANO: Record<CategoriaUrbana, string> = {
  viviendas: 'Viviendas por región', interiores: 'Interiores y detalle', calles: 'Calles y cruces', mobiliario: 'Mobiliario urbano',
  agua: 'Río, puentes y canales', equipamientos: 'Equipamientos', trafico: 'Tráfico ligero',
};

/**
 * Día o noche: enciende (o apaga) ventanas, farolas, semáforos, rótulos y faros. Recorre los materiales de la pieza
 * (cada pieza tiene los suyos); los que no tienen luzNoche no cambian.
 */
export const nocheUrbano = (pieza: THREE.Object3D, noche: boolean) => {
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

/** Triángulos de una pieza (contando instancias), para los presupuestos de render. */
export const triangulosUrbano = (pieza: THREE.Object3D) => {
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

/**
 * Coche de fondo en una sola geometría (carrocería blanca para teñir por instancia; cristales, ruedas y luces en el
 * color de vértice), en metros, frente a +y: el tráfico instanciado de la ciudad 3D (src/ciudad-vida3d.ts).
 */
export const geometriaCocheSimple = () => geoCocheSimple();
