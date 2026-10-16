// Modelos 3D con las proporciones y la silueta de las unidades reales.
// Cada uno se construye en metros (medidas públicas de la clase de referencia) y se normaliza a largo 1.
// Ejes: x = estribor (derecha), y = proa (adelante), z = arriba (z = 0 es la flotación). Acabado de maqueta naval de
// atlas: gris naval satinado y algo gastado, cubierta gris oscuro, franja de flotación negra; el color del bando, solo
// en la bandera. Los cascos se generan por secciones (arrufo, proa lanzada, espejo de popa), no con cajas.
// Para que no se vean «apagadas»: cada pieza lleva oclusión ambiental falsa en el color de vértice (más oscura al pie
// y por debajo, bandas de chapa muy suaves), cristales con reflejo, goma mate y pocas luces de navegación. Al final,
// las mallas que comparten material se funden en una (una pieza de 150 mallas = 10–20 llamadas de dibujo).
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

type Pinturas = {bando: string};

const cache = new Map<string, THREE.Material>();
/**
 * Pintura de las piezas: satinada y algo metálica (con el mapa de entorno de modelos3d.ts da un brillo suave en los
 * cantos), con el color de vértice como oclusión. `plano`: sombreado facetado (aristas de maqueta).
 */
const pintura = (color: string, rugosidad = 0.78, metal = 0.08, plano = true) => {
  const k = `${color}|${rugosidad}|${metal}|${plano}`;
  let m = cache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({color, roughness: rugosidad, metalness: metal, flatShading: plano, vertexColors: true});
    cache.set(k, m);
  }
  return m;
};
/** Pintura de sombreado suave (cascos curvos). */
const lisa = (color: string, rugosidad = 0.66, metal = 0.16) => pintura(color, rugosidad, metal, false);
/** Pintura naval: gris satinado, gastado (algo de brillo en los cantos, nada de espejo). */
const naval = (color: string) => pintura(color, 0.62, 0.2);
/** Cristal de puente o de cabina: casi negro, liso y con reflejo del cielo. */
const cristal = (color = '#18232D') => pintura(color, 0.08, 0.85, false);
/** Goma, orugas y neumáticos: negro mate. */
const goma = () => pintura('#1F201E', 0.95, 0);
/** Luz de navegación o de motor: color propio, sin sombrear (modelos3d.ts la deja fuera del tone mapping). */
const luz = (color: string) => {
  const k = `luz|${color}`;
  let m = cache.get(k);
  if (!m) {
    m = new THREE.MeshBasicMaterial({color});
    cache.set(k, m);
  }
  return m;
};

const GRIS_NAVAL = '#8E959B'; // Haze gray de la US Navy (aprox.)
const GRIS_CLARO = '#A9AFB4'; // superestructuras: un punto más claras que el casco, como en las maquetas
const GRIS_CUBIERTA = '#5C6166'; // antideslizante
const NEGRO_CASCO = '#2A2D31';
const BLANCO = '#DCDFDF';
const OSCURO = '#3A3E42';
const NARANJA_BOTE = '#D2632C'; // bote salvavidas de caída libre: el único naranja de un mercante
const ROJO_NAV = '#FF3B30';
const VERDE_NAV = '#38E07B';
const BLANCO_NAV = '#FFF6E0';

// ── Utilidades ───────────────────────────────────────────────────────────────────

// Geometrías compartidas entre todas las piezas (un convoy de 30 buques = una sola copia de cada pieza).
const geos = new Map<string, THREE.BufferGeometry>();
const memo = (k: string, f: () => THREE.BufferGeometry) => {
  let g = geos.get(k);
  if (!g) {
    g = f();
    geos.set(k, g);
  }
  return g;
};

const poner = (g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(x, y, z);
  g.add(o);
  return o;
};

/** Marca una malla (o varias) como fina: no proyecta sombra (mástiles, antenas, luces, discos de hélice). */
const fina = <T extends THREE.Object3D>(o: T) => {
  o.userData.sinSombra = true;
  return o;
};

/** Caja con centro en (x, y) y base en z. */
const caja = (g: THREE.Object3D, mat: THREE.Material, ancho: number, largo: number, alto: number, x: number, y: number, z: number) =>
  poner(g, memo(`c${ancho}|${largo}|${alto}`, () => new THREE.BoxGeometry(ancho, largo, alto).translate(0, 0, alto / 2)), mat, x, y, z);

/**
 * Tronco de pirámide (bloque con los costados inclinados): base ancho × largo, techo anchoT × largoT, techo
 * desplazado dy hacia proa. Es la forma de las superestructuras modernas (planos inclinados, sigilo).
 */
const geoTronco = (w: number, l: number, h: number, wt: number, lt: number, dy = 0) => memo(`t${w}|${l}|${h}|${wt}|${lt}|${dy}`, () => {
  const b = [[-w / 2, -l / 2, 0], [w / 2, -l / 2, 0], [w / 2, l / 2, 0], [-w / 2, l / 2, 0]];
  const t = [[-wt / 2, -lt / 2 + dy, h], [wt / 2, -lt / 2 + dy, h], [wt / 2, lt / 2 + dy, h], [-wt / 2, lt / 2 + dy, h]];
  const caras = [[t[0], t[1], t[2], t[3]], [b[0], b[1], t[1], t[0]], [b[1], b[2], t[2], t[1]], [b[2], b[3], t[3], t[2]], [b[3], b[0], t[0], t[3]]];
  const pos: number[] = [];
  for (const [p, q, r, s] of caras) pos.push(...p, ...q, ...r, ...p, ...r, ...s);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
});
const tronco = (g: THREE.Object3D, mat: THREE.Material, w: number, l: number, h: number, x: number, y: number, z: number,
  kw = 0.86, kl = 0.88, dy = 0) => poner(g, geoTronco(w, l, h, w * kw, l * kl, dy), mat, x, y, z);

/**
 * Losa facetada: planta (x, y) con los costados inclinados hacia dentro (techo = planta encogida un factor k hacia
 * su centro). Torres de carro, castillos: más volumen y aristas que un prisma recto.
 */
const losa = (g: THREE.Object3D, mat: THREE.Material, puntos: [number, number][], alto: number, z: number, k = 0.85) => {
  const geo = memo(`l${JSON.stringify(puntos)}|${alto}|${k}`, () => {
    const cx = puntos.reduce((a, p) => a + p[0], 0) / puntos.length;
    const cy = puntos.reduce((a, p) => a + p[1], 0) / puntos.length;
    const techo = puntos.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k] as [number, number]);
    const pos: number[] = [];
    // Cada triángulo se orienta hacia fuera (techo hacia arriba, costados hacia fuera del centro), sea cual sea el
    // sentido en que venga la planta.
    const tri = (p: number[], q: number[], r: number[], fuera: [number, number, number]) => {
      const n = new THREE.Vector3().crossVectors(new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]),
        new THREE.Vector3(r[0] - p[0], r[1] - p[1], r[2] - p[2]));
      if (n.dot(new THREE.Vector3(...fuera)) < 0) pos.push(...p, ...r, ...q);
      else pos.push(...p, ...q, ...r);
    };
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(techo.map(([x, y]) => new THREE.Vector2(x, y)), [])) {
      tri([...techo[a], alto], [...techo[b], alto], [...techo[c], alto], [0, 0, 1]);
    }
    for (let i = 0; i < puntos.length; i++) {
      const j = (i + 1) % puntos.length;
      const b0 = [...puntos[i], 0];
      const b1 = [...puntos[j], 0];
      const t1 = [...techo[j], alto];
      const t0 = [...techo[i], alto];
      const fuera: [number, number, number] = [(puntos[i][0] + puntos[j][0]) / 2 - cx, (puntos[i][1] + puntos[j][1]) / 2 - cy, 0];
      tri(b0, b1, t1, fuera);
      tri(b0, t1, t0, fuera);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.computeVertexNormals();
    return out;
  });
  return poner(g, geo, mat, 0, 0, z);
};

/** Cilindro vertical con base en z. */
const cilindro = (g: THREE.Object3D, mat: THREE.Material, r1: number, r2: number, h: number, x: number, y: number, z: number, lados = 12) => {
  const o = poner(g, memo(`z${r1}|${r2}|${h}|${lados}`, () => new THREE.CylinderGeometry(r2, r1, h, lados).rotateX(Math.PI / 2).translate(0, 0, h / 2)),
    mat, x, y, z);
  return o;
};

/** Tubo a lo largo de la proa (cañones, tuberías), con el arranque en y. */
const cana = (g: THREE.Object3D, mat: THREE.Material, r: number, largo: number, x: number, y: number, z: number, lados = 8) =>
  poner(g, memo(`y${r}|${largo}|${lados}`, () => new THREE.CylinderGeometry(r, r, largo, lados).translate(0, largo / 2, 0)), mat, x, y, z);

/** Rueda (cilindro con el eje a lo largo de x), centrada en (x, y, z). */
const rueda = (g: THREE.Object3D, mat: THREE.Material, r: number, ancho: number, x: number, y: number, z: number, lados = 12) =>
  poner(g, memo(`r${r}|${ancho}|${lados}`, () => new THREE.CylinderGeometry(r, r, ancho, lados).rotateZ(Math.PI / 2)), mat, x, y, z);

/** Esfera (o elipsoide) centrada en (x, y, z). */
const esfera = (g: THREE.Object3D, mat: THREE.Material, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, seg = 10) => {
  const o = poner(g, memo(`e${r}|${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.7)))), mat, x, y, z);
  o.scale.set(sx, sy, sz);
  return o;
};

/** Media esfera con la base en z (domos de radar, cúpulas de CIWS). */
const cupula = (g: THREE.Object3D, mat: THREE.Material, r: number, x: number, y: number, z: number, seg = 10) =>
  poner(g, memo(`m${r}|${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(3, Math.round(seg / 2)), 0, Math.PI * 2, 0, Math.PI / 2)
    .rotateX(Math.PI / 2)), mat, x, y, z);

/** Prisma a partir de una planta (x, y) con altura, desde z. */
const planta = (g: THREE.Object3D, mat: THREE.Material | THREE.Material[], puntos: [number, number][], alto: number, z: number, bisel = 0) => {
  const s = new THREE.Shape(puntos.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(s, {depth: alto, bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel,
    bevelSegments: 1, curveSegments: 6});
  return poner(g, geo, mat, 0, 0, z);
};

/** Planta simétrica: medio contorno de estribor de proa a popa (x ≥ 0); se refleja a babor. */
const simetrica = (mitad: [number, number][]): [number, number][] => {
  const ida = mitad;
  const vuelta = mitad.slice().reverse().map(([x, y]) => [-x, y] as [number, number]);
  return [...ida, ...vuelta].filter((p, i, a) => i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
};

/** Sólido de revolución a lo largo de y (fuselajes, misiles, cascos de submarino): perfil [y, radio]. */
const revolucion = (g: THREE.Object3D, mat: THREE.Material, perfil: [number, number][], lados = 14, x = 0, z = 0, aplanar = 1) => {
  const geo = new THREE.LatheGeometry(perfil.map(([y, r]) => new THREE.Vector2(Math.max(0.0001, r), y)), lados);
  // El torno gira alrededor de y: justo el eje de proa.
  const o = poner(g, geo, mat, x, 0, z);
  o.scale.z = aplanar;
  return o;
};

/** Ala o aleta plana (planta) con grosor, en el plano horizontal o vertical. */
const ala = (g: THREE.Object3D, mat: THREE.Material, puntos: [number, number][], grosor: number, z: number) =>
  planta(g, mat, puntos, grosor, z - grosor / 2);

const aletaVertical = (g: THREE.Object3D, mat: THREE.Material, puntos: [number, number][], grosor: number, x: number, z: number,
  inclinacion = 0) => {
  // puntos en (altura, y): se dibuja en el plano y-z.
  const s = new THREE.Shape(puntos.map(([h, y]) => new THREE.Vector2(h, y)));
  const o = new THREE.Mesh(new THREE.ExtrudeGeometry(s, {depth: grosor, bevelEnabled: false}), mat);
  o.rotation.y = -Math.PI / 2 + inclinacion;
  o.position.set(x + grosor / 2, 0, z);
  g.add(o);
  return o;
};

/** Asta con bandera del bando (lo único que lleva su color). No proyecta sombra: sería una raya suelta. */
const bandera = (g: THREE.Object3D, color: string, x: number, y: number, z: number, tam: number) => {
  fina(caja(g, pintura(OSCURO), tam * 0.04, tam * 0.04, tam, x, y, z));
  const tela = fina(caja(g, pintura(color, 0.9, 0), tam * 0.03, tam * 0.7, tam * 0.45, x, y - tam * 0.35, z + tam * 0.55));
  tela.geometry.userData.sinAO = true; // el color del bando, limpio
};

/** Bandera de los buques, ×2,5: a su tamaño real medía pocos píxeles y el bando no se leía. */
const BANDERA_NAVAL = 2.5;

/** Punto de luz (navegación, tope, motor): una bolita sin sombrear. */
const foco = (g: THREE.Object3D, color: string, r: number, x: number, y: number, z: number) =>
  fina(esfera(g, luz(color), r, x, y, z, 1, 1, 1, 6));

/**
 * Disco de hélice o rotor girando: degradado radial translúcido (cubo oscuro, palas borrosas, punta algo más marcada),
 * como se ve en vídeo. eje: 'z' (rotor horizontal), 'y' (hélice propulsora), 'x' (rotor de cola).
 */
const discoGiro = (g: THREE.Object3D, radio: number, x: number, y: number, z: number, eje: 'x' | 'y' | 'z' = 'z', fuerza = 1) => {
  const k = `disco|${fuerza}`;
  let m = cache.get(k);
  if (!m) {
    m = new THREE.MeshBasicMaterial({map: texDisco(), color: '#FFFFFF', transparent: true, opacity: fuerza, depthWrite: false,
      side: THREE.DoubleSide});
    cache.set(k, m);
  }
  const geo = memo(`disco${radio}|${eje}`, () => {
    const c = new THREE.CircleGeometry(radio, 40);
    if (eje === 'y') c.rotateX(Math.PI / 2);
    if (eje === 'x') c.rotateY(Math.PI / 2);
    return c;
  });
  return fina(poner(g, geo, m, x, y, z));
};

/** Llama o resplandor de motor: cono aditivo que se apaga hacia la punta (no tapa el mapa, lo ilumina). */
const llama = (g: THREE.Object3D, perfil: [number, number][], color: string, x = 0, z = 0) => {
  const geo = new THREE.LatheGeometry(perfil.map(([y, r]) => new THREE.Vector2(Math.max(0.0001, r), y)), 14);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const y0 = Math.min(...perfil.map((p) => p[0]));
  const y1 = Math.max(...perfil.map((p) => p[0]));
  const base = new THREE.Color(color);
  const cs = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) - y0) / Math.max(1e-6, y1 - y0); // 0 en la punta (atrás), 1 en la tobera
    base.clone().multiplyScalar(Math.pow(t, 1.6)).toArray(cs, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cs, 3));
  geo.userData.ao = true;
  const m = new THREE.MeshBasicMaterial({vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false});
  m.userData.aditivo = true;
  return fina(poner(g, geo, m, x, 0, z));
};

const normalizar = (g: THREE.Group, largo: number, datos: Record<string, unknown> = {}) => {
  const n = new THREE.Group();
  g.scale.setScalar(1 / largo);
  n.add(g);
  Object.assign(n.userData, datos);
  return n;
};

/** Lienzo pintado una vez y compartido (marcas de cubierta, celdas de misiles, orugas). */
const texturas = new Map<string, THREE.CanvasTexture>();
const lienzo = (clave: string, w: number, h: number, dibujar: (c: CanvasRenderingContext2D, w: number, h: number) => void,
  repetir = false) => {
  let t = texturas.get(clave);
  if (!t) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    dibujar(cv.getContext('2d')!, w, h);
    t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repetir) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    texturas.set(clave, t);
  }
  return t;
};

/** Azar reproducible (las texturas y el desgaste salen iguales en cada render). */
const azar = (semilla: number) => {
  let s = semilla >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
};
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

/** Calco: plano pintado apoyado sobre una cubierta (en z), centrado en (x, y). */
const calco = (g: THREE.Object3D, tex: THREE.Texture, ancho: number, largo: number, x: number, y: number, z: number, giro = 0) => {
  const k = `calco|${tex.uuid}`;
  let m = cache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({map: tex, roughness: 0.85, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2,
      polygonOffsetUnits: -2, vertexColors: true});
    cache.set(k, m);
  }
  const o = poner(g, memo(`p${ancho}|${largo}`, () => new THREE.PlaneGeometry(ancho, largo)), m, x, y, z);
  o.rotation.z = giro;
  return o;
};

/** Panel de antena plano y octogonal (SPY-1) en (x, y, z), mirando hacia la dirección n (se inclina hacia atrás). */
const panelOctogonal = (g: THREE.Object3D, mat: THREE.Material, r: number, x: number, y: number, z: number, n: [number, number, number]) => {
  const o = poner(g, memo(`oct${r}`, () => new THREE.CylinderGeometry(r, r, 0.35, 8).rotateY(Math.PI / 8).rotateX(Math.PI / 2)), mat, x, y, z);
  o.lookAt(x + n[0], y + n[1], z + n[2]);
  return o;
};

/** Montaje CIWS (Phalanx): pedestal, cuerpo y la cúpula blanca del radar, con el cañón asomando. */
const ciws = (g: THREE.Object3D, x: number, y: number, z: number, rumbo = 0) => {
  const c = new THREE.Group();
  cilindro(c, naval(GRIS_CLARO), 1.3, 1.2, 1.2, 0, 0, 0, 10);
  caja(c, naval(GRIS_CLARO), 1.6, 1.8, 1.2, 0, -0.2, 1.2);
  cilindro(c, pintura('#E4E6E4', 0.5, 0.1, false), 0.85, 0.85, 1.1, 0, -0.3, 2.4, 12);
  cupula(c, pintura('#E4E6E4', 0.5, 0.1, false), 0.85, 0, -0.3, 3.5, 12);
  cana(c, pintura('#2E3135', 0.5, 0.5), 0.14, 2.2, 0, 0.6, 1.8, 6);
  c.position.set(x, y, z);
  c.rotation.z = rumbo;
  g.add(c);
};

/** Bote salvavidas (naranja) o lancha (gris): torno aplanado. */
const bote = (g: THREE.Object3D, mat: THREE.Material, largo: number, x: number, y: number, z: number, manga = largo * 0.3) => {
  const r = manga / 2;
  return revolucion(g, mat, [[-largo / 2, r * 0.55], [-largo * 0.3, r], [largo * 0.25, r], [largo * 0.45, r * 0.55], [largo / 2, 0]], 10, x, z, 0.75)
    .translateY(y);
};

/** Franjas de ventanas (cristal) en la cara de proa de un bloque: una por nivel. */
const ventanas = (g: THREE.Object3D, ancho: number, x: number, y: number, z: number, niveles: number, paso: number, alto = 1.1) => {
  for (let k = 0; k < niveles; k++) caja(g, cristal(), ancho, 0.35, alto, x, y, z + k * paso);
};

// ── Marcas pintadas ─────────────────────────────────────────────────────────────

/** Paneles de chapa de un avión: gris claro con líneas finas (multiplica el color de la pintura). */
const texPaneles = () => lienzo('paneles', 256, 256, (c, w, h) => {
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  const r = azar(7);
  c.strokeStyle = 'rgba(40,46,52,0.22)';
  c.lineWidth = 1.2;
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.moveTo(0, (i + 0.5) * (h / 4));
    c.lineTo(w, (i + 0.5) * (h / 4));
    c.stroke();
  }
  for (let i = 0; i < 18; i++) {
    const x = r() * w;
    const y = Math.floor(r() * 4) * (h / 4) + h / 8;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x, y + h / 4);
    c.stroke();
  }
  // Algunas tapas de registro y un desgaste muy leve.
  c.strokeStyle = 'rgba(40,46,52,0.16)';
  for (let i = 0; i < 10; i++) c.strokeRect(r() * w, r() * h, 6 + r() * 14, 4 + r() * 10);
  for (let i = 0; i < 300; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.05)';
    c.fillRect(r() * w, r() * h, 2 + r() * 6, 1 + r() * 3);
  }
}, true);

/** Pintura de avión con paneles: el mapa se repite `rep` veces (los tornos tienen uv 0–1; las alas, metros). */
const fuselaje = (color: string, rep: [number, number], rugosidad = 0.5, metal = 0.25) => {
  const k = `fus|${color}|${rep}|${rugosidad}`;
  let m = cache.get(k);
  if (!m) {
    const t = texPaneles().clone();
    t.repeat.set(rep[0], rep[1]);
    m = new THREE.MeshStandardMaterial({color, map: t, roughness: rugosidad, metalness: metal, flatShading: true, vertexColors: true});
    cache.set(k, m);
  }
  return m;
};

/** Disco de giro: cubo oscuro, palas borrosas y un anillo en la punta. */
const texDisco = () => lienzo('disco-giro', 128, 128, (c, w) => {
  const r = w / 2;
  const g = c.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, 'rgba(28,30,33,0.55)');
  g.addColorStop(0.12, 'rgba(28,30,33,0.2)');
  g.addColorStop(0.55, 'rgba(28,30,33,0.11)');
  g.addColorStop(0.86, 'rgba(28,30,33,0.17)');
  g.addColorStop(0.95, 'rgba(28,30,33,0.26)');
  g.addColorStop(1, 'rgba(28,30,33,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, w, w);
  // Rastro de las palas: dos sectores apenas más densos.
  c.fillStyle = 'rgba(28,30,33,0.05)';
  for (const a of [0.3, 0.3 + Math.PI]) {
    c.beginPath();
    c.moveTo(r, r);
    c.arc(r, r, r * 0.97, a, a + 0.7);
    c.closePath();
    c.fill();
  }
});

/** Celdas de lanzamiento vertical (VLS): rejilla de tapas cuadradas con algún matiz. */
const texVLS = (filas: number, cols: number) => lienzo(`vls${filas}x${cols}`, cols * 32, filas * 32, (c, w, h) => {
  c.fillStyle = '#41464B';
  c.fillRect(0, 0, w, h);
  const r = azar(filas * 31 + cols);
  for (let i = 0; i < filas; i++) for (let j = 0; j < cols; j++) {
    const v = 118 + Math.floor(r() * 16);
    c.fillStyle = `rgb(${v},${v + 5},${v + 10})`;
    c.fillRect(j * 32 + 3, i * 32 + 3, 26, 26);
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.fillRect(j * 32 + 3, i * 32 + 26, 26, 3);
  }
});

/** Cubierta de vuelo de popa (fragatas, destructores): círculo de toma y línea de aproximación. */
const texHelipuerto = () => lienzo('helipuerto', 192, 224, (c, w, h) => {
  c.fillStyle = GRIS_CUBIERTA;
  c.fillRect(0, 0, w, h);
  const r = azar(3);
  for (let i = 0; i < 260; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)';
    c.fillRect(r() * w, r() * h, 2 + r() * 8, 1 + r() * 4);
  }
  c.strokeStyle = 'rgba(236,236,230,0.92)';
  c.lineWidth = 5;
  c.beginPath();
  c.arc(w / 2, h * 0.46, w * 0.3, 0, Math.PI * 2);
  c.stroke();
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(w / 2, 4);
  c.lineTo(w / 2, h - 4);
  c.stroke();
  c.strokeStyle = 'rgba(236,236,230,0.6)';
  c.lineWidth = 3;
  c.strokeRect(6, 6, w - 12, h - 12);
});

/** Cubierta de vuelo de un portaaviones: gris oscuro gastado, pista en ángulo, ascensores, catapultas y su número. */
const texCubiertaVuelo = () => lienzo('cubierta-vuelo', 512, 2048, (c, W, H) => {
  // 1 px ≈ 0,16 m (x −42…42, y −168…168)
  const aX = (x: number) => W / 2 + (x / 84) * W;
  const aY = (y: number) => H / 2 - (y / 336) * H;
  const m = W / 84;
  c.fillStyle = '#585D62';
  c.fillRect(0, 0, W, H);
  // Antideslizante gastado: manchas finas claras y oscuras, y parches algo distintos (reparaciones de la capa).
  const r = azar(11);
  for (let i = 0; i < 60; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.035)';
    c.fillRect(r() * W, r() * H, (6 + r() * 14) * m, (6 + r() * 20) * m);
  }
  for (let i = 0; i < 5000; i++) {
    c.fillStyle = r() < 0.55 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.05)';
    c.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 2);
  }
  // Pista en ángulo: zona de toma más clara y huellas de neumáticos oscuras a lo largo del eje.
  c.save();
  c.translate(aX(-8), aY(-40));
  c.rotate((-9 * Math.PI) / 180);
  c.fillStyle = 'rgba(255,255,255,0.05)';
  c.fillRect(-11 * m, -120 * m, 22 * m, 225 * m);
  for (let i = 0; i < 70; i++) {
    c.strokeStyle = `rgba(20,22,24,${0.08 + r() * 0.12})`;
    c.lineWidth = 1 + r() * 2.5;
    const x = (r() - 0.5) * 9 * m;
    const y0 = (30 + r() * 70) * m;
    c.beginPath();
    c.moveTo(x, y0);
    c.lineTo(x + (r() - 0.5) * 3 * m, y0 - (15 + r() * 45) * m);
    c.stroke();
  }
  c.strokeStyle = 'rgba(240,240,232,0.9)';
  c.lineWidth = 3;
  c.strokeRect(-12 * m, -125 * m, 24 * m, 235 * m);
  c.setLineDash([14, 10]);
  c.beginPath();
  c.moveTo(0, -125 * m);
  c.lineTo(0, 110 * m);
  c.stroke();
  // Cables de frenado: cuatro rayas cortas a popa de la pista.
  c.setLineDash([]);
  c.lineWidth = 2.4;
  for (const y of [70, 78, 86, 94]) {
    c.beginPath();
    c.moveTo(-8 * m, y * m);
    c.lineTo(8 * m, y * m);
    c.stroke();
  }
  // Línea de falta roja y blanca (borde de la zona de toma).
  c.lineWidth = 2.4;
  c.setLineDash([10, 10]);
  c.strokeStyle = 'rgba(190,60,48,0.85)';
  c.beginPath();
  c.moveTo(13 * m, -125 * m);
  c.lineTo(13 * m, 110 * m);
  c.stroke();
  c.setLineDash([]);
  c.restore();
  // Catapultas: dos a proa y dos en la cintura (raíles finos oscuros con línea blanca de lanzamiento).
  const rail = (x0: number, y0: number, x1: number, y1: number) => {
    c.strokeStyle = 'rgba(30,32,35,0.85)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(aX(x0), aY(y0));
    c.lineTo(aX(x1), aY(y1));
    c.stroke();
    c.strokeStyle = 'rgba(236,236,230,0.5)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(aX(x0) + 3, aY(y0));
    c.lineTo(aX(x1) + 3, aY(y1));
    c.stroke();
    // Deflector de chorro (rectángulo oscuro a popa de la catapulta).
    c.fillStyle = 'rgba(40,43,47,0.85)';
    c.fillRect(aX(x1) - 4 * m, aY(y1) + 2 * m, 8 * m, 3 * m);
  };
  rail(-6, 160, -3, 70);
  rail(7, 160, 9, 70);
  rail(-26, 60, -15, -20);
  rail(-17, 66, -8, -16);
  // Línea de seguridad amarilla y línea de rodaje.
  c.strokeStyle = 'rgba(214,180,58,0.85)';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(aX(15), aY(150));
  c.lineTo(aX(15), aY(-150));
  c.stroke();
  // Ascensores: tres a estribor y uno a babor (contornos finos y la tapa algo más oscura).
  for (const [x, y] of [[33, 30], [33, -55], [33, -95], [-35, -110]]) {
    c.fillStyle = 'rgba(0,0,0,0.08)';
    c.fillRect(aX(x) - 8 * m, aY(y) - 10 * m, 16 * m, 20 * m);
    c.strokeStyle = 'rgba(236,236,230,0.6)';
    c.lineWidth = 2;
    c.strokeRect(aX(x) - 8 * m, aY(y) - 10 * m, 16 * m, 20 * m);
  }
  // Número del buque a proa, legible desde popa (como en las fotos aéreas).
  c.fillStyle = 'rgba(236,236,230,0.9)';
  c.font = `bold ${Math.round(17 * m)}px sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('68', aX(1), aY(138));
});

/** Contenedor visto de lado: nervios verticales y las juntas entre alturas (multiplica el color de la pila). */
const texContenedor = () => lienzo('contenedor', 64, 64, (c, w, h) => {
  c.fillStyle = '#F2F2F2';
  c.fillRect(0, 0, w, h);
  for (let x = 2; x < w; x += 4) {
    c.fillStyle = 'rgba(0,0,0,0.12)';
    c.fillRect(x, 0, 1, h);
    c.fillStyle = 'rgba(255,255,255,0.5)';
    c.fillRect(x + 1, 0, 1, h);
  }
  c.fillStyle = 'rgba(0,0,0,0.45)';
  c.fillRect(0, 0, w, 3);
  c.fillRect(0, 0, 2, h);
}, true);

/** Contenedor cargado: colores apagados, como la flota mercante vista de lejos. */
const COLORES_CONTENEDOR = ['#8A5546', '#4F6A7C', '#9A8A5E', '#5E7262', '#8D9297', '#B4B4AE', '#6C5260', '#7E6A52', '#46586A', '#3E6F86',
  '#A3483A', '#C2C4BF'];

/** Oruga vista desde arriba: tejas transversales. */
const texOruga = () => lienzo('oruga', 16, 128, (c, w, h) => {
  c.fillStyle = '#2B2D29';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#45473F';
  for (let y = 0; y < h; y += 6) c.fillRect(1, y, w - 2, 3);
});

// ── Oclusión falsa y fusión de mallas ───────────────────────────────────────────────

/**
 * Color de vértice que quita el aspecto plano: cada pieza, más oscura al pie (oclusión de contacto barata), las caras
 * que miran abajo más oscuras aún, y bandas de chapa muy suaves (±2,5 %). Se calcula una vez por geometría compartida.
 * Si la geometría ya trae color (contenedores), lo multiplica.
 */
const sombrearVertices = (geo: THREE.BufferGeometry) => {
  if (geo.userData.ao) return;
  geo.userData.ao = true;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const previo = geo.attributes.color as THREE.BufferAttribute | undefined;
  const cs = new Float32Array(pos.count * 3);
  geo.computeBoundingBox();
  const b = geo.boundingBox!;
  const alto = b.max.z - b.min.z;
  const tam = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, alto, 1e-6);
  const banda = tam / 22;
  const limpio = Boolean(geo.userData.sinAO);
  for (let i = 0; i < pos.count; i++) {
    let k = 1;
    if (!limpio) {
      const t = alto > tam * 0.02 ? (pos.getZ(i) - b.min.z) / alto : 1;
      k = 0.66 + 0.34 * Math.pow(t, 0.55);
      if (nor.getZ(i) < -0.4) k *= 0.8;
      k *= 1 + 0.05 * (hash(Math.floor(pos.getY(i) / banda) * 7.13 + Math.floor(pos.getX(i) / banda) * 131.7) - 0.5);
    }
    for (let c = 0; c < 3; c++) cs[i * 3 + c] = (previo ? previo.getComponent(i, c) : 1) * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cs, 3));
};

const ATRIBUTOS = ['position', 'normal', 'uv', 'color'];

/**
 * Funde las mallas de una pieza que comparten material (y si proyectan sombra o no) en una sola. La geometría fundida
 * se guarda por modelo y lista de mallas: el segundo buque de un convoy la reutiliza tal cual.
 */
const compactar = (n: THREE.Group, nombre: string) => {
  const g = n.children[0];
  if (!g) return;
  n.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert();
  const grupos = new Map<string, {mat: THREE.Material; fina: boolean; orden: number; mallas: THREE.Mesh[]; idx: number[]}>();
  let i = 0;
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    i++;
    sombrearVertices(m.geometry);
    if (Array.isArray(m.material)) return;
    const k = `${m.material.uuid}|${m.userData.sinSombra ? 1 : 0}|${m.renderOrder}`;
    let gr = grupos.get(k);
    if (!gr) grupos.set(k, gr = {mat: m.material, fina: Boolean(m.userData.sinSombra), orden: m.renderOrder, mallas: [], idx: []});
    gr.mallas.push(m);
    gr.idx.push(i);
  });
  for (const gr of grupos.values()) {
    if (gr.mallas.length < 2) continue;
    const geo = memo(`fundida|${nombre}|${gr.idx.join(',')}`, () => mergeGeometries(gr.mallas.map((m) => {
      const x = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      x.clearGroups();
      if (!x.attributes.uv) x.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(x.attributes.position.count * 2), 2));
      for (const a of Object.keys(x.attributes)) if (!ATRIBUTOS.includes(a)) x.deleteAttribute(a);
      x.morphAttributes = {};
      x.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      return x;
    }))!);
    geo.userData.ao = true;
    for (const m of gr.mallas) m.removeFromParent();
    const o = poner(g, geo, gr.mat);
    o.renderOrder = gr.orden;
    if (gr.fina) o.userData.sinSombra = true;
  }
  // Grupos vacíos (aviones de cubierta, montajes) que quedan tras la fusión.
  const vacios: THREE.Object3D[] = [];
  g.traverse((o) => {
    if (o !== g && !(o as THREE.Mesh).isMesh && !o.children.length) vacios.push(o);
  });
  for (const o of vacios) o.removeFromParent();
};

// ── Cascos por secciones ─────────────────────────────────────────────────────────

type FormaCasco = {
  eslora: number;
  manga: number;
  /** Altura de la cubierta sobre la flotación en la maestra (m). */
  francobordo: number;
  /** Subida de la cubierta hacia la proa (m). */
  arrufo?: number;
  /** Retraso de la roda en la flotación respecto a la cubierta (m): proa lanzada. */
  lanzamiento?: number;
  /** Fracción de eslora que ocupa el afinado de proa. */
  proa?: number;
  /** Fracción de eslora del afinado de popa y ancho del espejo (fracción de la manga). */
  popa?: number;
  espejo?: number;
  /** Exponente del afinado de proa (2 = fina; 3–4 = llena) y redondez de la roda en planta (1 = afilada, 2 = redonda). */
  llenado?: number;
  redondez?: number;
  /** Manga en la flotación / manga en cubierta (el abanico de los costados). */
  ensanche?: number;
  /** Alto de la franja de flotación (m). */
  franja?: number;
  /** Ancho del trancanil (borde claro de la cubierta, m). */
  borde?: number;
  costado: THREE.Material;
  banda: THREE.Material;
  cubierta: THREE.Material;
};

type Casco = {altura: (y: number) => number; media: (y: number) => number};

const formaCompleta = (f: FormaCasco) => ({arrufo: 0, lanzamiento: 0, proa: 0.35, popa: 0.12, espejo: 0.75, llenado: 2,
  redondez: 1.2, ensanche: 0.94, franja: 1, borde: 0.6, ...f});

/** Media manga del casco en y: en cubierta, o en la flotación (más corta a proa por el lanzamiento y algo más estrecha). */
const mediaManga = (f: ReturnType<typeof formaCompleta>, y: number, flotacion: boolean) => {
  const L = f.eslora;
  const yRoda = L / 2 - (flotacion ? f.lanzamiento : 0);
  const inicio = L / 2 - f.proa * L;
  if (y >= yRoda) return 0;
  let h = f.manga / 2;
  if (y > inicio) {
    const u = (y - inicio) / (yRoda - inicio);
    h *= Math.pow(Math.max(0, 1 - Math.pow(u, f.llenado)), 1 / f.redondez);
  }
  const finPopa = -L / 2 + f.popa * L;
  if (y < finPopa) h *= 1 - (1 - f.espejo) * Math.pow((finPopa - y) / (f.popa * L), 1.7);
  return flotacion ? h * f.ensanche : h;
};

/**
 * Casco generado por secciones: costados con abanico (más anchos en cubierta que en la flotación), franja de flotación
 * oscura, cubierta con arrufo y trancanil claro, roda lanzada y espejo de popa. Devuelve la altura y la media manga de
 * la cubierta en cada punto, para colocar encima la superestructura.
 */
const casco = (g: THREE.Object3D, forma: FormaCasco): Casco => {
  const f = formaCompleta(forma);
  const L = f.eslora;
  const altura = (y: number) => f.francobordo + f.arrufo * Math.pow(Math.max(0, y / (L / 2)), 2.2);
  const media = (y: number) => mediaManga(f, y, false);
  const clave = JSON.stringify({...f, costado: 0, banda: 0, cubierta: 0});
  const [gCostado, gCubierta] = [memo('casco' + clave, () => {
    const N = 40;
    const ys = Array.from({length: N + 1}, (_, i) => -L / 2 + (L * (1 - Math.cos((Math.PI * i) / N))) / 2);
    const pos: number[] = [];
    const idx: number[] = [];
    const grupos: [number, number, number][] = [];
    // Un costado: tres filas (flotación, techo de la franja, cubierta) por estación.
    const costado = (s: number) => {
      const base = pos.length / 3;
      const yRodaF = L / 2 - f.lanzamiento;
      for (const y of ys) {
        const h = altura(y);
        const zBajo = y > yRodaF ? (h * (y - yRodaF)) / Math.max(1e-6, f.lanzamiento) : 0;
        const xb = s * mediaManga(f, y, true);
        const xa = s * media(y);
        const k = Math.min(1, f.franja / Math.max(1e-6, h - zBajo));
        pos.push(xb, y, zBajo, xb + (xa - xb) * k, y, zBajo + (h - zBajo) * k, xa, y, h);
      }
      const tris = (a: number, b: number, c: number) => (s > 0 ? idx.push(a, b, c) : idx.push(a, c, b));
      for (const fila of [0, 1]) {
        const desde = idx.length;
        for (let i = 0; i < N; i++) {
          const a = base + i * 3 + fila;
          const b = base + (i + 1) * 3 + fila;
          tris(a, b, b + 1);
          tris(a, b + 1, a + 1);
        }
        grupos.push([desde, idx.length - desde, fila === 0 ? 1 : 0]);
      }
    };
    costado(1);
    costado(-1);
    // Espejo de popa.
    const yP = ys[0];
    const hP = altura(yP);
    const xP = media(yP);
    const xF = mediaManga(f, yP, true);
    const b = pos.length / 3;
    pos.push(-xF, yP, 0, xF, yP, 0, xP, yP, hP, -xP, yP, hP);
    const desde = idx.length;
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    grupos.push([desde, 6, 0]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    for (const [s0, n, m] of grupos) geo.addGroup(s0, n, m);
    geo.computeVertexNormals();
    return geo;
  }), memo('cubierta' + clave, () => {
    const N = 40;
    const ys = Array.from({length: N + 1}, (_, i) => -L / 2 + (L * (1 - Math.cos((Math.PI * i) / N))) / 2);
    const pos: number[] = [];
    const idx: number[] = [];
    for (const y of ys) {
      const h = altura(y);
      const x = media(y);
      const xi = Math.max(0, x - f.borde);
      pos.push(-x, y, h, -xi, y, h, xi, y, h, x, y, h);
    }
    const grupos: [number, number, number][] = [];
    // Columnas: 0–1 trancanil de babor, 1–2 cubierta, 2–3 trancanil de estribor.
    for (const col of [0, 1, 2]) {
      const desde = idx.length;
      for (let i = 0; i < N; i++) {
        const a = i * 4 + col;
        const c = (i + 1) * 4 + col;
        idx.push(a, a + 1, c + 1, a, c + 1, c);
      }
      grupos.push([desde, idx.length - desde, col === 1 ? 1 : 0]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    for (const [s0, n, m] of grupos) geo.addGroup(s0, n, m);
    geo.computeVertexNormals();
    return geo;
  })];
  poner(g, gCostado, [f.costado, f.banda]);
  poner(g, gCubierta, [f.costado, f.cubierta]);
  return {altura, media};
};

// ── Buques ─────────────────────────────────────────────────────────────────────────

/**
 * Mástil con vergas, radar y luz de tope: fino, no proyecta sombra (sería una raya suelta en el agua). `radar`: barra
 * del radar de navegación (ancho en m; 0 = el del alto).
 */
const mastil = (g: THREE.Object3D, x: number, y: number, z: number, alto: number, verga: number, color = GRIS_CLARO, radar = 0) => {
  const m = naval(color);
  fina(tronco(g, m, alto * 0.14, alto * 0.14, alto * 0.75, x, y, z, 0.35, 0.35));
  fina(caja(g, m, alto * 0.04, alto * 0.04, alto * 0.3, x, y, z + alto * 0.72));
  fina(caja(g, m, verga, alto * 0.035, alto * 0.035, x, y, z + alto * 0.8));
  fina(caja(g, m, verga * 0.6, alto * 0.03, alto * 0.03, x, y, z + alto * 0.62));
  fina(caja(g, pintura(OSCURO, 0.5, 0.3), radar || alto * 0.25, alto * 0.05, alto * 0.06, x, y + alto * 0.04, z + alto * 0.92));
  fina(cilindro(g, pintura('#E2E4E2', 0.5, 0.1, false), alto * 0.05, alto * 0.05, alto * 0.06, x + verga * 0.4, y, z + alto * 0.835, 8));
  foco(g, BLANCO_NAV, alto * 0.022, x, y, z + alto * 1.03);
};

/** Luces de costado: roja a babor y verde a estribor (en los alerones del puente). */
const lucesCostado = (g: THREE.Object3D, mediaManga: number, y: number, z: number, r: number) => {
  foco(g, ROJO_NAV, r, -mediaManga, y, z);
  foco(g, VERDE_NAV, r, mediaManga, y, z);
};

/** Avión embarcado (tipo F/A-18, alas plegadas), a escala de cubierta: fuselaje, alas, derivas y cabina. */
const avionCubierta = (g: THREE.Object3D, x: number, y: number, z: number, giro: number) => {
  const a = new THREE.Group();
  const m = fuselaje('#9FA6AC', [0.08, 0.08], 0.55, 0.2);
  tronco(a, m, 1.9, 15, 1.5, 0, 0, 0.3, 0.6, 0.9, 0.4);
  tronco(a, m, 1.0, 2.6, 0.9, 0, 8.4, 0.55, 0.3, 0.4, 0.6);
  ala(a, m, simetrica([[0.9, 1.5], [4.2, -1.2], [4.2, -2.6], [0.9, -2.6]]), 0.25, 0.9);
  ala(a, m, simetrica([[0.8, -5.2], [3.0, -6.4], [3.0, -7.4], [0.8, -7.2]]), 0.18, 0.9);
  for (const s of [-1, 1]) caja(a, m, 0.18, 2.2, 2.2, s * 1.0, -5.2, 1.2).rotation.y = s * 0.35;
  caja(a, cristal(), 0.75, 1.8, 0.45, 0, 4.8, 1.8);
  a.position.set(x, y, z);
  a.rotation.z = giro;
  g.add(a);
};

/** Avión de alerta temprana (tipo E-2): ala recta plegada, cuatro derivas y el radomo sobre el fuselaje. */
const hawkeye = (g: THREE.Object3D, x: number, y: number, z: number, giro: number) => {
  const a = new THREE.Group();
  const m = fuselaje('#A7ADB2', [0.08, 0.08], 0.55, 0.2);
  tronco(a, m, 2.2, 17, 2.2, 0, 0, 0.4, 0.7, 0.9);
  for (const s of [-1, 1]) caja(a, m, 1.2, 9, 0.35, s * 1.6, -1.5, 2.0).rotation.z = s * 0.08; // ala plegada a lo largo
  for (const s of [-1, 1]) cana(a, pintura('#7E858C', 0.6, 0.2), 0.55, 4.5, s * 3.0, 0.2, 1.8, 8);
  caja(a, m, 8, 1.6, 0.25, 0, -7.6, 2.3);
  for (const xx of [-3.8, -1.3, 1.3, 3.8]) caja(a, m, 0.2, 1.6, 2.6, xx, -7.6, 2.4);
  cilindro(a, pintura('#E2E4E2', 0.5, 0.1, false), 3.7, 3.7, 0.7, 0, -2, 4.0, 18);
  caja(a, m, 0.4, 1.0, 1.5, 0, -2, 2.6);
  a.position.set(x, y, z);
  a.rotation.z = giro;
  g.add(a);
};

/** Portaaviones clase Nimitz: 333 m de eslora, cubierta de 77 m con pista en ángulo a babor e isla a estribor. */
const portaaviones = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  const gris = lisa(GRIS_NAVAL);
  const c = casco(g, {eslora: 320, manga: 41, francobordo: 15, arrufo: 3, lanzamiento: 10, proa: 0.4, popa: 0.1, espejo: 0.8,
    llenado: 2.1, redondez: 1.3, ensanche: 0.95, franja: 1.6, borde: 0, costado: gris, banda: lisa(NEGRO_CASCO, 0.8, 0.05), cubierta: gris});
  // Cubierta de vuelo: contorno real aproximado (sobresale del casco, con la pista en ángulo y su sponson a babor).
  const cubierta: [number, number][] = [
    [0, 168], [12, 160], [22, 130], [33, 70], [38, 40], [38, -60], [34, -120], [32, -150], [28, -165],
    [-24, -165], [-31, -150], [-36, -110], [-40, -60], [-42, -10], [-40, 40], [-30, 90], [-22, 130], [-12, 160],
  ];
  const geo = memo('cubierta-vuelo', () => {
    const s = new THREE.Shape(cubierta.map(([x, y]) => new THREE.Vector2(x, y)));
    const e = new THREE.ExtrudeGeometry(s, {depth: 2.5, bevelEnabled: false});
    const uv = e.attributes.uv as THREE.BufferAttribute;
    const pos = e.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + 42) / 84, (pos.getY(i) + 168) / 336);
    return e;
  });
  const tapa = new THREE.MeshStandardMaterial({map: texCubiertaVuelo(), roughness: 0.88, metalness: 0.05, vertexColors: true});
  poner(g, geo, [tapa, naval(GRIS_NAVAL)], 0, 0, 16.5);
  // Bocas de los ascensores y del hangar en el costado: huecos oscuros bajo la cubierta.
  const hueco = pintura('#24272A', 0.9, 0);
  for (const [s, y] of [[1, 30], [1, -55], [1, -95], [-1, -110]] as const) caja(g, hueco, 0.6, 17, 6, s * (c.media(y) + 0.1), y, 9.5);
  // Galerías (catwalks) bajo el borde de la cubierta: una franja oscura que perfila el contorno.
  for (const [s, y0, y1] of [[1, -150, 120], [-1, -150, 120]] as const) {
    const largo = y1 - y0;
    caja(g, pintura('#4A4F54', 0.8, 0.1), 2.2, largo, 0.8, s * (c.media((y0 + y1) / 2) + 1.2), (y0 + y1) / 2, 15.6);
  }
  const z = 19;
  // Isla a estribor, a popa del centro: bloques escalonados con los costados inclinados, cristaleras, radares y mástil.
  const claro = naval(GRIS_CLARO);
  const oscuro = pintura(OSCURO, 0.6, 0.25);
  tronco(g, claro, 9, 32, 9, 33, -28, z, 0.9, 0.92);
  tronco(g, claro, 8, 24, 7, 33, -26, z + 9, 0.9, 0.9);
  tronco(g, claro, 6.6, 16, 4, 33, -24, z + 16, 0.85, 0.85);
  // Puente de vuelo (pri-fly) y puente de navegación: cristal de proa y costados.
  ventanas(g, 7.4, 33, -14.4, z + 13.4, 1, 0, 1.6);
  ventanas(g, 5.8, 33, -17.1, z + 17.3, 1, 0, 1.4);
  for (const s of [-1, 1]) {
    caja(g, cristal(), 0.3, 12, 1.4, 33 + s * 3.75, -24, z + 13.5);
    caja(g, cristal(), 0.3, 9, 1.2, 33 + s * 2.95, -24, z + 17.4);
    // Paneles de antena y aletas en las caras de la isla.
    caja(g, oscuro, 0.25, 4, 3, 33 + s * 4.3, -36, z + 3);
  }
  caja(g, oscuro, 3.5, 5, 0.8, 33, -31, z + 20);
  // Radomos blancos y el radar grande de vigilancia aérea en la plataforma del mástil.
  for (const [dx, dy] of [[-2.2, -30], [2.2, -18]]) {
    cilindro(g, claro, 0.6, 0.6, 1.4, 33 + dx, dy, z + 20);
    esfera(g, pintura('#E4E6E4', 0.5, 0.1, false), 1.3, 33 + dx, dy, z + 22.4, 1, 1, 1, 12);
  }
  mastil(g, 33, -24, z + 20, 16, 7);
  const sps = fina(caja(g, oscuro, 7, 0.5, 3, 33, -22.6, z + 28.5));
  sps.rotation.x = -0.25;
  bandera(g, bando, 33, -38, z + 16, 8 * BANDERA_NAVAL);
  // Defensa de punto: CIWS en los sponsons de las cuatro esquinas, algo por debajo de la cubierta de vuelo.
  for (const [x, y, r] of [[20.5, 140, -0.4], [-20.5, 136, 0.4], [34, -154, -2.6], [-33, -150, 2.6]] as const) {
    caja(g, naval(GRIS_NAVAL), 6, 7, 1.2, x, y, 14.6);
    ciws(g, x, y, 15.8, r);
  }
  // Antenas de látigo plegables en el borde de estribor.
  for (const y of [100, 60, -120]) {
    const a = fina(cilindro(g, pintura('#B8BDC2', 0.6, 0.2), 0.15, 0.08, 12, c.media(y) + 4, y, 15, 5));
    a.rotation.y = 0.35;
  }
  // Ala embarcada: cazas aparcados a proa y junto a la isla, dos E-2 y un helicóptero.
  for (const [x, y, r] of [[26, 112, 0.5], [24, 98, 0.5], [22, 84, 0.5], [20, 70, 0.5], [27, 8, 1.4], [26, -4, 1.4],
    [24, -60, 1.7], [-20, -150, 3.1], [-8, -150, 3.1], [4, -150, 3.1], [16, -146, 3.1], [-30, -40, -1.6], [-29, -70, -1.6]] as const) {
    avionCubierta(g, x, y, z, r);
  }
  hawkeye(g, 24, 44, z, 0.9);
  hawkeye(g, 26, -104, z, 1.5);
  // Luces: tope rojo y blanco en el mástil; de costado en la isla.
  foco(g, ROJO_NAV, 0.5, 33, -24, z + 37.5);
  return normalizar(g, 333, {naval: true, manga: 41 / 2 / 333, proa: 0.48, popa: -0.48});
};

/** Destructor clase Arleigh Burke: 155 m × 20 m, proa lanzada, superestructura piramidal con paneles de radar. */
const destructor = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  const gris = lisa(GRIS_NAVAL);
  const c = casco(g, {eslora: 155, manga: 20, francobordo: 7, arrufo: 3.2, lanzamiento: 7, proa: 0.45, popa: 0.12,
    espejo: 0.8, llenado: 1.9, redondez: 1.15, ensanche: 0.9, franja: 1.1, borde: 0.5, costado: gris,
    banda: lisa(NEGRO_CASCO, 0.8, 0.05), cubierta: lisa(GRIS_CUBIERTA, 0.92, 0.04)});
  const claro = naval(GRIS_CLARO);
  const oscuro = pintura(OSCURO, 0.55, 0.3);
  const metal = pintura('#2E3135', 0.45, 0.5);
  // Cañón de 127 mm a proa: torre facetada de sigilo, caña larga y boca.
  tronco(g, claro, 4.2, 5.6, 2.2, 0, 54, c.altura(54), 0.6, 0.62, 0.5);
  cana(g, metal, 0.22, 7, 0, 55.5, c.altura(54) + 1.2);
  cana(g, metal, 0.3, 0.6, 0, 62, c.altura(54) + 1.2);
  // Celdas de misiles (VLS) a proa, con su brazola.
  caja(g, pintura('#596066', 0.7, 0.15), 7, 9.5, 0.6, 0, 40, c.altura(40) - 0.1);
  calco(g, texVLS(6, 4), 6.4, 9, 0, 40, c.altura(40) + 0.52);
  // CIWS de proa sobre su pedestal, delante del puente.
  caja(g, claro, 3.4, 3.4, 2.4, 0, 25, c.altura(25));
  ciws(g, 0, 25, c.altura(25) + 2.4);
  // Superestructura delantera: dos niveles piramidales, puente acristalado, alerones y los cuatro paneles SPY-1.
  const z0 = c.altura(10);
  tronco(g, claro, 15, 24, 6.5, 0, 9, z0, 0.8, 0.8);
  tronco(g, claro, 11, 15, 5, 0, 11, z0 + 6.5, 0.78, 0.76);
  caja(g, cristal(), 8, 0.8, 1.3, 0, 16.2, z0 + 9.4);
  for (const s of [-1, 1]) caja(g, cristal(), 0.3, 4.5, 1.1, s * 4.55, 13.4, z0 + 9.5);
  caja(g, claro, 15.5, 2.2, 0.35, 0, 14.5, z0 + 8.6);
  lucesCostado(g, 7.8, 14.5, z0 + 9.2, 0.35);
  const spy = pintura('#3D4247', 0.45, 0.35);
  for (const s of [-1, 1]) {
    panelOctogonal(g, spy, 2.2, s * 3.5, 19.4, z0 + 3.6, [s * 0.55, 1, 0.42]);
    panelOctogonal(g, spy, 2.2, s * 6.55, 2.6, z0 + 3.6, [s * 1, -0.4, 0.42]);
  }
  // Mástil trípode con vergas, radar y luz de tope.
  mastil(g, 0, 4, z0 + 11.5, 17, 8);
  // Chimeneas: troncos con tapa oscura y las bocas de escape.
  for (const y of [-12, -31]) {
    tronco(g, claro, 5, 8, 6.5, 0, y, c.altura(y), 0.78, 0.8);
    caja(g, pintura('#2E3135', 0.8, 0.1), 3.4, 5.2, 0.3, 0, y, c.altura(y) + 6.5);
    for (const d of [-1.2, 1.2]) cilindro(g, pintura('#1C1E20', 0.9, 0), 0.75, 0.75, 0.5, 0, y + d, c.altura(y) + 6.6, 8);
  }
  // Bloque entre chimeneas con los lanzadores Harpoon cruzados (dos haces de cuatro tubos).
  tronco(g, claro, 10, 10, 3.5, 0, -21.5, c.altura(-21), 0.9, 0.9);
  const zh = c.altura(-21) + 3.5;
  for (const [dy, r] of [[-19.5, 1.2], [-23.5, -1.2]] as const) {
    const haz = new THREE.Group();
    for (let k = 0; k < 4; k++) cana(haz, pintura('#7E858B', 0.6, 0.2), 0.32, 5, (k - 1.5) * 0.7, -2.5, 0.5, 8);
    caja(haz, oscuro, 3.2, 0.4, 1.2, 0, -2.2, 0);
    caja(haz, oscuro, 3.2, 0.4, 1.2, 0, 2.2, 0);
    haz.rotation.set(0.12, 0, r);
    haz.position.set(0, dy, zh);
    g.add(haz);
  }
  // Lanchas neumáticas en sus pescantes, a ambas bandas.
  for (const s of [-1, 1]) {
    bote(g, pintura('#3C4146', 0.8, 0.05), 7, s * 6.2, -37, c.altura(-37) + 1.6, 2.4);
    fina(caja(g, claro, 0.3, 0.3, 3, s * 7.2, -35, c.altura(-35)));
    fina(caja(g, claro, 0.3, 0.3, 3, s * 7.2, -39, c.altura(-39)));
  }
  // VLS de popa, hangar doble con el CIWS de popa encima y cubierta de vuelo con su marca.
  caja(g, pintura('#596066', 0.7, 0.15), 7, 7.5, 0.6, 0, -42, c.altura(-42) - 0.1);
  calco(g, texVLS(4, 4), 6.4, 7, 0, -42, c.altura(-42) + 0.52);
  tronco(g, claro, 15, 13, 5, 0, -52, c.altura(-52), 0.95, 0.9);
  for (const s of [-1, 1]) caja(g, pintura('#7F868C', 0.7, 0.15), 5.4, 0.3, 3.8, s * 3.3, -58.6, c.altura(-52)); // puertas
  ciws(g, 0, -50, c.altura(-52) + 5, Math.PI);
  calco(g, texHelipuerto(), 15.5, 18, 0, -67, c.altura(-67) + 0.05);
  foco(g, BLANCO_NAV, 0.3, 0, -76, c.altura(-76) + 1.5);
  bandera(g, bando, 0, -76, c.altura(-76), 5 * BANDERA_NAVAL);
  return normalizar(g, 155, {naval: true, manga: 10 / 155, proa: 0.5, popa: -0.5});
};

/** Submarino clase Virginia: 115 m × 10 m, vela a proa y timones en cruz a popa. Navega en superficie, casi a ras. */
const submarino = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  // Recubrimiento anecoico: negro satinado; el entorno le da un brillo largo en el lomo, que es lo que lo dibuja.
  const m = lisa('#25282B', 0.42, 0.3);
  // Casco: cilindro con proa redondeada y popa cónica (torno), casi todo bajo el agua.
  revolucion(g, m, [[-57.5, 0], [-52, 1.6], [-44, 3.4], [-30, 4.9], [-20, 5.1], [40, 5.1], [48, 4.7], [53, 3.6], [56, 2], [57.5, 0]],
    28, 0, -3.2, 1);
  // Vela (torre) a proa con sus timones de inmersión y los mástiles (periscopios, antenas) asomando.
  const vela = pintura('#2B2E31', 0.45, 0.3);
  planta(g, vela, simetrica([[0, 31], [1.4, 29.5], [1.7, 26], [1.7, 21], [0, 18.5]]), 7.5, 1.8, 0.3);
  caja(g, vela, 9.5, 2.2, 0.4, 0, 25.5, 6.4);
  const masts = pintura('#3A3E42', 0.4, 0.4);
  for (const [y, h, r] of [[27.5, 2.6, 0.22], [26, 1.8, 0.3], [24, 2.2, 0.18], [22.4, 1.2, 0.35]] as const) {
    fina(cilindro(g, masts, r, r * 0.8, h, 0, y, 9.6, 8));
  }
  // Escotillas y tapas de los tubos verticales en el lomo (proa de la vela).
  for (const y of [34, 37, 40, 43]) for (const s of [-1, 1]) cilindro(g, pintura('#303438', 0.6, 0.2), 0.8, 0.8, 0.08, s * 1.1, y, 1.85, 10);
  caja(g, pintura('#303438', 0.6, 0.2), 1, 2, 0.1, 0, -10, 1.85);
  // Timones de cola en cruz (la aleta superior asoma).
  caja(g, m, 0.6, 4, 4.5, 0, -51, -0.5);
  caja(g, m, 12, 3.6, 0.4, 0, -51, -0.2);
  foco(g, BLANCO_NAV, 0.25, 0, 27.5, 12.3);
  bandera(g, bando, 0, 20.5, 9.3, 3 * BANDERA_NAVAL);
  return normalizar(g, 115, {naval: true, manga: 5 / 115, proa: 0.49, popa: -0.49, sub: true});
};

/**
 * Acomodación de un mercante (bloque blanco a popa): niveles escalonados con ventanas, puente con alerones, mástil de
 * radar, luces y bote salvavidas de caída libre en la popa.
 */
const acomodacion = (g: THREE.Object3D, c: Casco, y: number, ancho: number, largo: number, niveles: number, alerones: number,
  yBote: number) => {
  const blanco = pintura(BLANCO, 0.5, 0.08);
  const z = c.altura(y);
  const paso = 2.9;
  for (let k = 0; k < niveles; k++) {
    const w = ancho * (1 - k * 0.025);
    const l = largo * (1 - k * 0.03);
    tronco(g, blanco, w, l, paso, 0, y, z + k * paso, 0.995, 0.99);
    // Ventanas de la cara de proa y de los costados.
    caja(g, cristal(), w * 0.8, 0.3, 1.0, 0, y + l / 2 + 0.05, z + k * paso + 1.2);
    for (const s of [-1, 1]) caja(g, cristal(), 0.3, l * 0.6, 0.9, s * (w / 2 + 0.02), y, z + k * paso + 1.2);
  }
  const zp = z + niveles * paso;
  // Puente: cristalera corrida y alerones de banda a banda.
  tronco(g, blanco, ancho * 0.8, largo * 0.45, 3.2, 0, y + largo * 0.2, zp, 0.98, 0.95);
  caja(g, cristal(), ancho * 0.76, 0.35, 1.5, 0, y + largo * 0.2 + largo * 0.225 + 0.05, zp + 1.3);
  caja(g, blanco, alerones, 4, 1.2, 0, y + largo * 0.3, zp + 1.8);
  lucesCostado(g, alerones / 2, y + largo * 0.3, zp + 3.3, 0.6);
  mastil(g, 0, y + largo * 0.05, zp + 3.2, 11, 7, BLANCO, 5);
  // Bote de caída libre en su rampa, inclinado hacia popa.
  const b = bote(g, pintura(NARANJA_BOTE, 0.6, 0.05), 9, 0, yBote, z + 4.5, 3.2);
  b.rotation.x = 0.4;
  return zp;
};

/** Chimenea de mercante: tronco oscuro con la franja de la naviera (color sobrio) y la boca negra. */
const chimenea = (g: THREE.Object3D, y: number, z: number, ancho: number, alto: number, franja: string) => {
  tronco(g, pintura('#2E3135', 0.6, 0.15), ancho, ancho * 1.2, alto, 0, y, z, 0.85, 0.8);
  caja(g, pintura(franja, 0.55, 0.1), ancho * 0.9, ancho * 1.07, alto * 0.14, 0, y, z + alto * 0.62);
  caja(g, pintura('#161819', 0.9, 0), ancho * 0.8, ancho * 0.92, 0.6, 0, y, z + alto);
};

/** Petrolero VLCC: 330 m × 60 m, casco negro y franja roja, cubierta con tuberías y la acomodación blanca a popa. */
const petrolero = () => {
  const g = new THREE.Group();
  const c = casco(g, {eslora: 330, manga: 60, francobordo: 9, arrufo: 3, lanzamiento: 4, proa: 0.17, popa: 0.1, espejo: 0.82,
    llenado: 2.3, redondez: 2, ensanche: 0.99, franja: 2.2, borde: 1.2, costado: lisa('#2A2C30', 0.55, 0.2), banda: lisa('#7A3A2E', 0.7, 0.1),
    cubierta: lisa('#6A3D33', 0.9, 0.05)});
  const tubo = pintura('#BFC3C5', 0.5, 0.3);
  // Pasarela elevada, tuberías de carga a lo largo de la cubierta y colector transversal a media eslora con sus grúas.
  caja(g, pintura('#C8CBCC', 0.6, 0.2), 2.6, 236, 0.5, 0, 10, c.altura(10) + 2.4);
  for (const x of [-7, -4.5, 4.5, 7]) cana(g, tubo, 0.55, 236, x, -108, c.altura(10) + 0.9, 8);
  for (const y of [14, 8]) caja(g, tubo, 52, 1.6, 1.4, 0, y, c.altura(y));
  for (const s of [-1, 1]) {
    cilindro(g, pintura('#C9B48A', 0.6, 0.15), 1.1, 1, 7, s * 14, 2, c.altura(2));
    const pluma = caja(g, pintura('#C9B48A', 0.6, 0.15), 0.8, 14, 0.8, s * 14, 7, c.altura(2) + 6.4);
    pluma.rotation.x = 0.35;
  }
  // Monitores de espuma (rojos) y respiraderos repartidos por la cubierta.
  for (const y of [120, 80, 40, -40, -80]) for (const s of [-1, 1]) {
    cilindro(g, pintura('#9C3A2C', 0.6, 0.1), 0.5, 0.4, 2.2, s * 12, y, c.altura(y), 6);
    cilindro(g, tubo, 0.4, 0.4, 3, s * 20, y - 15, c.altura(y - 15), 6);
  }
  // Castillo de proa con molinetes y mástil de proa.
  tronco(g, pintura('#6A3D33', 0.9, 0.05), 34, 14, 2, 0, 152, c.altura(152), 0.85, 0.8);
  for (const s of [-1, 1]) cilindro(g, pintura('#3A3E42', 0.6, 0.2), 1.5, 1.5, 1.6, s * 6, 152, c.altura(152) + 2, 10);
  fina(cilindro(g, pintura(BLANCO, 0.5, 0.1), 0.5, 0.3, 9, 0, 146, c.altura(146) + 2, 6));
  foco(g, BLANCO_NAV, 0.6, 0, 146, c.altura(146) + 11.4);
  // Acomodación blanca a popa (cinco niveles), chimenea con franja azul y bote naranja.
  acomodacion(g, c, -132, 40, 20, 5, 54, -160);
  chimenea(g, -146, c.altura(-146) + 6, 9, 16, '#2F5D86');
  return normalizar(g, 330, {naval: true, manga: 30 / 330, proa: 0.5, popa: -0.5});
};

/** Portacontenedores: 366 m × 51 m, casco oscuro y bahías de contenedores de colores apagados; puente a popa. */
const portacontenedores = () => {
  const g = new THREE.Group();
  const c = casco(g, {eslora: 366, manga: 51, francobordo: 12, arrufo: 4, lanzamiento: 8, proa: 0.3, popa: 0.1, espejo: 0.85,
    llenado: 2, redondez: 1.45, ensanche: 0.96, franja: 2.4, borde: 1, costado: lisa('#2C3644', 0.55, 0.2), banda: lisa('#7A3A2E', 0.7, 0.1),
    cubierta: lisa('#4E5358', 0.9, 0.05)});
  // Pilas de contenedores: una sola geometría con colores por vértice (cientos de cajas en una llamada de dibujo). Cada
  // pila tiene dos tramos de colores distintos; la textura dibuja los nervios y la junta de cada altura (2,6 m).
  const pilas = memo('contenedores', () => {
    const piezas: THREE.BufferGeometry[] = [];
    const col = new THREE.Color();
    let n = 0;
    const caja2 = (ancho: number, largo: number, alto: number, x: number, y: number, z: number, color: string) => {
      const b = new THREE.BoxGeometry(ancho, largo, alto).toNonIndexed();
      b.translate(x, y, z + alto / 2);
      col.set(color);
      const p = b.attributes.position as THREE.BufferAttribute;
      const nr = b.attributes.normal as THREE.BufferAttribute;
      const uv = b.attributes.uv as THREE.BufferAttribute;
      const cs = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        col.toArray(cs, i * 3);
        // uv en metros: nervios a lo ancho de cada cara y juntas cada 2,6 m de alto (techo: rejilla de 2,44 × 6,1 m).
        if (Math.abs(nr.getZ(i)) > 0.5) uv.setXY(i, p.getX(i) / 2.44, p.getY(i) / 6.1);
        else if (Math.abs(nr.getX(i)) > 0.5) uv.setXY(i, p.getY(i) / 3, p.getZ(i) / 2.6);
        else uv.setXY(i, p.getX(i) / 2.44, p.getZ(i) / 2.6);
      }
      b.setAttribute('color', new THREE.BufferAttribute(cs, 3));
      piezas.push(b);
    };
    for (let y = 150; y > -132; y -= 14) {
      if (y < -100 && y > -128) continue; // hueco del puente
      const media = c.media(y) - 2.5;
      const filas = Math.max(2, Math.floor((media * 2) / 5));
      const ancho = (media * 2) / filas;
      for (let k = 0; k < filas; k++) {
        const x = -media + ancho * (k + 0.5);
        const alturas = 3 + ((n * 37 + k * 11) % 6);
        const bajo = Math.max(1, Math.floor(alturas * (0.35 + 0.3 * hash(n * 3.7 + k))));
        const base = c.altura(y);
        caja2(ancho - 0.5, 12.6, bajo * 2.6, x, y, base, COLORES_CONTENEDOR[(n * 7 + k * 3 + (y > 0 ? 1 : 4)) % COLORES_CONTENEDOR.length]);
        caja2(ancho - 0.5, 12.6, (alturas - bajo) * 2.6, x, y, base + bajo * 2.6,
          COLORES_CONTENEDOR[(n * 5 + k * 7 + 2) % COLORES_CONTENEDOR.length]);
        n++;
      }
    }
    const geo = mergeGeometries(piezas)!;
    geo.userData.sinAO = false;
    return geo;
  });
  poner(g, pilas, new THREE.MeshStandardMaterial({vertexColors: true, map: texContenedor(), roughness: 0.7, metalness: 0.1, flatShading: true}));
  // Rompeolas de proa (muro en V) y castillo con molinetes.
  for (const s of [-1, 1]) {
    const m = caja(g, pintura('#4E5358', 0.8, 0.1), 22, 1, 4, s * 9, 154, c.altura(154));
    m.rotation.z = s * 0.35;
  }
  for (const s of [-1, 1]) cilindro(g, pintura('#3A3E42', 0.6, 0.2), 1.4, 1.4, 1.5, s * 6, 166, c.altura(166), 10);
  // Puente (alto y estrecho, con alerones de banda a banda), chimenea a popa y bote naranja.
  acomodacion(g, c, -114, 30, 14, 9, 50, -170);
  chimenea(g, -160, c.altura(-160), 9, 18, '#3E6F86');
  return normalizar(g, 366, {naval: true, manga: 25.5 / 366, proa: 0.5, popa: -0.5});
};

/** Granelero (Panamax): 228 m × 32 m, siete escotillas con tapas y grúas entre ellas; puente blanco a popa. */
const granelero = () => {
  const g = new THREE.Group();
  const c = casco(g, {eslora: 228, manga: 32, francobordo: 8, arrufo: 3, lanzamiento: 4, proa: 0.2, popa: 0.12, espejo: 0.8,
    llenado: 2.2, redondez: 1.8, ensanche: 0.98, franja: 1.8, borde: 0.8, costado: lisa('#2D3A48', 0.55, 0.2), banda: lisa('#7A3A2E', 0.7, 0.1),
    cubierta: lisa('#5A5E62', 0.9, 0.05)});
  const tapa = pintura('#7C5A48', 0.7, 0.15);
  const nervio = pintura('#6C4E3F', 0.7, 0.15);
  const brazola = pintura('#4A4E52', 0.7, 0.15);
  const amarillo = pintura('#C2B58A', 0.55, 0.15);
  for (let i = 0; i < 7; i++) {
    const y = 84 - i * 26;
    caja(g, brazola, 22, 18, 1.4, 0, y, c.altura(y));
    tronco(g, tapa, 21, 17, 1.2, 0, y, c.altura(y) + 1.4, 0.96, 0.96);
    // Nervios transversales de la tapa y la junta central.
    for (const d of [-5.5, 0, 5.5]) caja(g, nervio, 20, 0.6, 0.25, 0, y + d, c.altura(y) + 2.6);
    caja(g, pintura('#3A3E42', 0.7, 0.1), 0.5, 16.5, 0.28, 0, y, c.altura(y) + 2.6);
    if (i < 4) {
      // Grúa entre escotillas: pedestal, cabina y pluma tendida hacia proa (amarillo apagado).
      const yg = y - 13;
      cilindro(g, amarillo, 1.4, 1.3, 6, 0, yg, c.altura(yg));
      caja(g, amarillo, 3, 3.4, 2.6, -0.6, yg, c.altura(yg) + 6);
      caja(g, cristal(), 2.6, 0.3, 1, -0.6, yg + 1.75, c.altura(yg) + 7.2);
      const pluma = caja(g, amarillo, 1, 22, 1, 1.5, yg + 9.5, c.altura(yg) + 6.5);
      pluma.rotation.x = 0.28;
      pluma.rotation.z = -0.2;
      fina(caja(g, pintura('#2B2D2F', 0.8, 0.2), 0.15, 0.15, 6, 3.6, yg + 19, c.altura(yg) + 3.5));
    }
  }
  // Castillo de proa y molinetes.
  tronco(g, pintura('#5A5E62', 0.9, 0.05), 24, 10, 2, 0, 106, c.altura(106), 0.85, 0.8);
  fina(cilindro(g, pintura(BLANCO, 0.5, 0.1), 0.4, 0.25, 7, 0, 104, c.altura(104) + 2, 6));
  foco(g, BLANCO_NAV, 0.5, 0, 104, c.altura(104) + 9.3);
  acomodacion(g, c, -96, 24, 12, 4, 32, -108);
  chimenea(g, -104, c.altura(-104) + 11.6, 6, 9, '#8A3B2E');
  return normalizar(g, 228, {naval: true, manga: 16 / 228, proa: 0.5, popa: -0.5});
};

// ── Tierra ─────────────────────────────────────────────────────────────────────────

/** Oruga de lado: eslabones verticales (para la cara externa del tramo bajo). */
const texOrugaLado = () => lienzo('oruga-lado', 128, 16, (c, w, h) => {
  c.fillStyle = '#2A2B28';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#4A4B45';
  for (let x = 0; x < w; x += 8) c.fillRect(x, 1, 5, h - 2);
});

/**
 * Carro de combate principal (proporciones de un M1A2 con kit urbano): casco 7,9 m, torre plana y ancha, cañón de
 * 5,3 m; ruedas de rodaje y orugas a la vista bajo los faldones con losetas reactivas, cesta trasera con carga,
 * visores, estación de armas, lanzagranadas y antenas.
 */
const tanque = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  const verde = pintura('#69704F', 0.88, 0.04);
  const verdeCasco = pintura('#575C42', 0.9, 0.04);
  const verdeOsc = pintura('#43472F', 0.9, 0.04);
  const oscuro = pintura('#2B2D28', 0.8, 0.15);
  const metal = pintura('#33352F', 0.55, 0.4);
  const caucho = goma();
  // Tren de rodaje: siete ruedas por lado, rueda motriz atrás y tensora delante, tramos bajo y alto de la oruga.
  const orugaTop = new THREE.MeshStandardMaterial({map: texOruga(), roughness: 0.92, metalness: 0.1, vertexColors: true});
  const orugaLado = new THREE.MeshStandardMaterial({map: texOrugaLado(), roughness: 0.92, metalness: 0.1, vertexColors: true});
  const tramo = memo('oruga-tramo', () => {
    const b = new THREE.BoxGeometry(0.66, 7.4, 0.16).translate(0, 0, 0.08);
    const uv = b.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 9);
    return b;
  });
  for (const s of [-1, 1]) {
    const x = s * 1.5;
    poner(g, tramo, orugaLado, x, -0.1, 0);
    caja(g, caucho, 0.66, 7.6, 0.14, x, -0.1, 0.72);
    calco(g, texOruga(), 0.64, 7.6, x, -0.1, 0.865).material = orugaTop;
    for (let k = 0; k < 7; k++) {
      const y = 2.55 - k * 0.86;
      rueda(g, caucho, 0.33, 0.6, x, y, 0.42, 12);
      rueda(g, verdeOsc, 0.2, 0.62, x, y, 0.42, 8);
    }
    rueda(g, metal, 0.36, 0.6, x, -3.6, 0.55, 10); // motriz (dentada)
    rueda(g, caucho, 0.31, 0.6, x, 3.45, 0.5, 12); // tensora
    // Cara interna (no se ve a través del tren de rodaje).
    caja(g, oscuro, 0.1, 7.2, 0.7, s * 1.13, -0.1, 0.15);
  }
  // Faldones con losetas reactivas (dos hileras), algo levantados: dejan ver las ruedas y el tramo bajo.
  for (const s of [-1, 1]) {
    tronco(g, verdeCasco, 0.1, 7.0, 0.5, s * 1.87, 0.1, 0.48, 1, 0.97);
    for (let k = 0; k < 8; k++) for (const z of [0.52, 0.76]) caja(g, verdeCasco, 0.12, 0.66, 0.22, s * 1.95, 2.6 - k * 0.72, z);
  }
  // Casco con glacis inclinado, faros, escotilla del conductor y cubierta de motores con rejillas.
  losa(g, verdeCasco, simetrica([[0, 3.95], [1.0, 3.95], [1.12, 3.4], [1.12, -3.8], [1.0, -4.0], [0, -4.0]]), 0.6, 0.8, 0.95);
  const glacis = caja(g, verdeCasco, 2.2, 1.5, 0.3, 0, 3.4, 0.95);
  glacis.rotation.x = -0.75;
  for (const s of [-1, 1]) caja(g, oscuro, 0.3, 0.2, 0.18, s * 0.85, 3.95, 1.05);
  cilindro(g, verdeOsc, 0.32, 0.3, 0.1, 0, 2.75, 1.38, 10);
  for (let k = 0; k < 6; k++) caja(g, verdeOsc, 1.8, 0.24, 0.05, 0, -1.9 - k * 0.32, 1.4);
  caja(g, oscuro, 1.5, 0.18, 0.4, 0, -4.02, 0.95); // escape trasero
  // Torre: planta facetada, baja y ancha (frente en cuña), un poco retrasada.
  losa(g, verde, simetrica([[0, 2.5], [1.1, 2.15], [1.6, 0.8], [1.6, -2.0], [1.25, -2.7], [0, -2.7]]), 0.72, 1.4, 0.84);
  // Cajones laterales de la torre y lanzagranadas de humo en las mejillas.
  for (const s of [-1, 1]) {
    caja(g, verdeOsc, 0.2, 1.5, 0.42, s * 1.66, -1.0, 1.5);
    for (let k = 0; k < 3; k++) {
      const t = cana(g, metal, 0.075, 0.35, s * (1.25 + k * 0.12), 0.9 + k * 0.05, 1.98, 6);
      t.rotation.x = 0.5;
    }
  }
  // Visores: del tirador (caja con cristal, a la derecha) y del jefe (CITV, cilindro giratorio con su ventana).
  caja(g, verdeOsc, 0.62, 0.75, 0.42, 0.95, 1.35, 2.1);
  caja(g, cristal('#1C2833'), 0.5, 0.06, 0.24, 0.95, 1.73, 2.22);
  cilindro(g, verdeOsc, 0.25, 0.24, 0.48, -0.55, 0.35, 2.1, 10);
  caja(g, cristal('#1C2833'), 0.28, 0.08, 0.18, -0.55, 0.6, 2.32);
  // Escotillas del jefe y del cargador; estación de armas remota y ametralladora del cargador.
  cilindro(g, verdeOsc, 0.38, 0.34, 0.32, 0.7, -0.6, 2.1, 10);
  cilindro(g, verdeOsc, 0.32, 0.3, 0.18, -0.7, -0.2, 2.1, 10);
  caja(g, verdeOsc, 0.5, 0.6, 0.32, 0.7, -0.55, 2.42);
  cana(g, oscuro, 0.05, 0.8, 0.85, -0.3, 2.6, 6);
  cana(g, oscuro, 0.04, 0.6, -0.7, -0.1, 2.38, 6);
  // Cesta trasera: suelo, barandillas, postes y la carga (lonas y cajas).
  caja(g, oscuro, 2.6, 1.0, 0.08, 0, -3.15, 1.45);
  for (const [w, l, x, y] of [[2.6, 0.06, 0, -3.65], [0.06, 1.0, 1.3, -3.15], [0.06, 1.0, -1.3, -3.15]] as const) {
    fina(caja(g, oscuro, w, l, 0.06, x, y, 1.86));
  }
  for (const x of [-1.3, -0.45, 0.45, 1.3]) fina(caja(g, oscuro, 0.05, 0.05, 0.42, x, -3.65, 1.45));
  esfera(g, pintura('#6F6A4F', 0.95, 0), 0.32, -0.7, -3.1, 1.75, 1.5, 1.2, 0.8, 8);
  esfera(g, pintura('#5F6247', 0.95, 0), 0.3, 0.2, -3.2, 1.72, 1.3, 1.1, 0.75, 8);
  caja(g, verdeOsc, 0.7, 0.55, 0.35, 0.9, -3.1, 1.52);
  // Antenas en las esquinas traseras de la torre.
  for (const s of [-1, 1]) fina(cilindro(g, pintura('#2B2D28', 0.6, 0.3), 0.025, 0.012, 2.6, s * 1.15, -2.45, 2.1, 4));
  // Cañón de 120 mm: manto, tubo con funda térmica en tramos, evacuador de humos y boca.
  tronco(g, verdeOsc, 1.0, 0.6, 0.62, 0, 2.6, 1.45, 0.85, 0.7);
  revolucion(g, metal, [[2.6, 0.22], [3.1, 0.2], [3.2, 0.12], [3.25, 0.135], [4.1, 0.135], [4.15, 0.12], [5.2, 0.115], [5.3, 0.16],
    [5.9, 0.16], [6.0, 0.115], [6.85, 0.115], [6.9, 0.105], [7.75, 0.1], [7.8, 0.13], [7.95, 0.13]], 12, 0, 1.75);
  caja(g, oscuro, 0.14, 0.2, 0.1, 0, 7.6, 1.86);
  bandera(g, bando, -1.25, -2.5, 2.1, 1.5);
  return normalizar(g, 10.2, {manga: 0.19});
};

// ── Aire ───────────────────────────────────────────────────────────────────────────

/**
 * Caza moderno (proporciones de un F-35): fuselaje con aristas y paneles, tomas de aire laterales, cabina de cristal
 * dorado con reflejo, alas trapezoidales, derivas dobles inclinadas, tobera con un resplandor tenue y luces de punta.
 */
const caza = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  const cuerpo = fuselaje('#878E95', [6, 5], 0.48, 0.25);
  const gris = fuselaje('#878E95', [0.22, 0.22], 0.48, 0.25);
  revolucion(g, cuerpo, [[-7.6, 0.55], [-6.5, 0.9], [-2, 1.2], [2, 1.15], [5, 0.75], [7, 0.35], [8.1, 0]], 12, 0, 0, 0.7);
  // Lomo (espina dorsal) y tomas de aire en cuña a ambos lados de la cabina, con la boca negra.
  tronco(g, gris, 1.3, 7.5, 0.55, 0, -1.6, 0.6, 0.5, 0.85);
  for (const s of [-1, 1]) {
    tronco(g, gris, 0.9, 3.4, 0.95, s * 1.15, 1.2, -0.42, 0.6, 0.85, -0.2);
    caja(g, pintura('#121416', 0.9, 0), 0.6, 0.12, 0.7, s * 1.2, 2.88, -0.35);
  }
  // Alas trapezoidales (con flaps marcados por los paneles) y estabilizadores horizontales.
  ala(g, gris, simetrica([[0.9, 2.4], [5.4, -2.6], [5.4, -3.6], [0.9, -3.4]]), 0.22, 0.05);
  ala(g, gris, simetrica([[0.8, -5.0], [3.4, -6.8], [3.4, -7.7], [0.8, -7.5]]), 0.15, 0.1);
  // Derivas dobles inclinadas hacia fuera.
  for (const x of [-1.0, 1.0]) {
    aletaVertical(g, gris, [[0, -3.9], [2.3, -5.6], [2.3, -6.6], [0, -7.0]], 0.12, x, 0.3, x > 0 ? -0.35 : 0.35);
  }
  // Cabina: burbuja de cristal dorado (reflejo del cielo) sobre su marco.
  const cab = esfera(g, pintura('#3A3422', 0.05, 0.9, false), 0.55, 0, 3.4, 0.5, 0.8, 2.6, 0.75, 16);
  cab.userData.cabina = true;
  caja(g, pintura('#5B6168', 0.6, 0.2), 0.95, 0.12, 0.35, 0, 2.0, 0.55);
  // Tobera: anillo de metal oscuro con pétalos y, dentro, un resplandor tenue.
  revolucion(g, pintura('#3A3C3F', 0.35, 0.75), [[-8.5, 0.48], [-8.0, 0.56], [-7.5, 0.6]], 14, 0, 0, 0.9);
  poner(g, memo('boca-tobera', () => new THREE.CircleGeometry(0.4, 16).rotateX(Math.PI / 2)), luz('#C96A3C'), 0, -8.3, 0);
  llama(g, [[-10.2, 0], [-9.2, 0.22], [-8.4, 0.36]], '#7A3A16');
  // Luces de navegación en las puntas de las alas.
  foco(g, ROJO_NAV, 0.12, -5.4, -3.0, 0.08);
  foco(g, VERDE_NAV, 0.12, 5.4, -3.0, 0.08);
  caja(g, pintura(bando, 0.9, 0), 0.04, 0.8, 0.5, 1.03, -6.2, 1.2).geometry.userData.sinAO = true;
  return normalizar(g, 15.7);
};

/** Dron MQ-9 Reaper: 11 m de largo, ala recta de 20 m, cola en Y invertida, bola de sensores y hélice propulsora. */
const mq9 = () => {
  const g = new THREE.Group();
  const cuerpo = fuselaje('#A3A9AE', [5, 4], 0.55, 0.2);
  const gris = fuselaje('#A3A9AE', [0.25, 0.25], 0.55, 0.2);
  revolucion(g, cuerpo, [[-5.4, 0.25], [-4.5, 0.45], [-1, 0.55], [2.5, 0.6], [4.2, 0.55], [5.2, 0.35], [5.6, 0]], 14, 0, 0, 1.1);
  // Joroba de la antena de satélite en el morro y la toma de aire del motor en el lomo.
  esfera(g, cuerpo, 0.6, 0, 3.4, 0.25, 0.95, 2.4, 0.85, 12);
  tronco(g, gris, 0.5, 1.4, 0.3, 0, -2.6, 0.5, 0.6, 0.7);
  // Bola de sensores bajo el morro: carcasa clara y ventana oscura con reflejo.
  esfera(g, pintura('#8E959B', 0.5, 0.2, false), 0.38, 0, 4.2, -0.62, 1, 1, 1, 12);
  esfera(g, cristal(), 0.22, 0, 4.42, -0.68, 1, 0.6, 1, 10);
  ala(g, gris, simetrica([[0.5, 1.2], [10, 0.6], [10, 0.0], [0.5, -0.2]]), 0.18, 0.25);
  // Soportes subalares con misiles (dos por ala).
  for (const s of [-1, 1]) for (const x of [3.2, 5.0]) {
    caja(g, gris, 0.12, 0.8, 0.3, s * x, 0.5, -0.05);
    cana(g, pintura('#C9CCCB', 0.6, 0.2), 0.09, 1.6, s * x, -0.3, -0.25, 8);
  }
  // Cola en Y: dos superficies en V hacia arriba y una aleta ventral.
  for (const s of [-1, 1]) {
    const v = aletaVertical(g, gris, [[0, -3.6], [2.4, -4.6], [2.4, -5.2], [0, -5.0]], 0.1, s * 0.15, 0.2, s * 0.8);
    v.rotation.y = -Math.PI / 2 + s * 0.85;
  }
  aletaVertical(g, gris, [[0, -3.8], [-1.2, -4.6], [-1.2, -5.0], [0, -5.0]], 0.1, 0, 0);
  // Buje y disco de la hélice propulsora.
  revolucion(g, pintura('#3A3E42', 0.5, 0.3), [[-5.75, 0], [-5.55, 0.18], [-5.4, 0.22]], 10);
  discoGiro(g, 1.4, 0, -5.55, 0, 'y');
  foco(g, ROJO_NAV, 0.1, -10, 0.3, 0.25);
  foco(g, VERDE_NAV, 0.1, 10, 0.3, 0.25);
  return normalizar(g, 11);
};

/** Shahed-136: 3,5 m de largo, ala en delta de 2,5 m con aletas verticales en las puntas y hélice propulsora. */
const shahed = () => {
  const g = new THREE.Group();
  const m = fuselaje('#B5B0A1', [3, 2], 0.75, 0.05);
  const ala1 = fuselaje('#B5B0A1', [1.4, 1.4], 0.75, 0.05);
  revolucion(g, m, [[-1.55, 0.12], [-1.2, 0.18], [0.8, 0.2], [1.45, 0.15], [1.75, 0]], 12);
  // Cabeza de guerra algo más oscura y antena dorsal.
  revolucion(g, pintura('#8F8A7C', 0.6, 0.1), [[1.2, 0.185], [1.45, 0.155], [1.75, 0]], 12);
  ala(g, ala1, simetrica([[0.1, 1.2], [1.25, -1.2], [1.25, -1.6], [0.1, -1.5]]), 0.08, 0);
  for (const s of [-1, 1]) aletaVertical(g, pintura('#8D887B', 0.7, 0.05), [[-0.25, -1.05], [0.45, -1.35], [0.45, -1.6], [-0.25, -1.6]], 0.04, s * 1.24, 0);
  fina(cilindro(g, pintura('#3A3E42', 0.6, 0.2), 0.015, 0.01, 0.25, 0, 0.3, 0.18, 4));
  // Motor de pistón (oscuro, con aletas de refrigeración) y el disco de la hélice.
  revolucion(g, pintura('#3A3C3E', 0.55, 0.4), [[-1.75, 0.08], [-1.65, 0.16], [-1.5, 0.17], [-1.4, 0.12]], 10);
  for (const s of [-1, 1]) caja(g, pintura('#2E3032', 0.6, 0.3), 0.12, 0.2, 0.16, s * 0.17, -1.58, -0.08);
  discoGiro(g, 0.42, 0, -1.82, 0, 'y');
  return normalizar(g, 3.5);
};

/**
 * Misil de crucero (proporciones de un Tomahawk): cuerpo esbelto, buscador de cristal oscuro en la ojiva, alas medias
 * desplegadas, cuatro aletas de cola, tobera y una llama aditiva en dos capas (núcleo claro y halo naranja).
 */
const misil = () => {
  const g = new THREE.Group();
  const blanco = pintura('#D9DBD6', 0.45, 0.2, false);
  revolucion(g, blanco, [[-3, 0.3], [2, 0.3], [2.8, 0.2], [3.25, 0.06]], 16);
  esfera(g, cristal('#232A30'), 0.09, 0, 3.24, 0, 1, 1.3, 1, 10); // ventana del buscador
  // Franjas: la negra de la sección de guerra y una gris del motor.
  revolucion(g, pintura('#2E3134', 0.6, 0.2), [[1.45, 0.305], [1.8, 0.305]], 16);
  revolucion(g, pintura('#9FA5AB', 0.5, 0.3), [[-2.6, 0.305], [-2.3, 0.305]], 16);
  // Alas medias y aletas de cola.
  ala(g, pintura('#BFC3C5', 0.5, 0.25), simetrica([[0.25, 0.4], [1.5, -0.1], [1.5, -0.4], [0.25, -0.2]]), 0.05, -0.1);
  for (let k = 0; k < 4; k++) {
    const a = aletaVertical(g, pintura('#9FA5AB', 0.5, 0.3), [[0.3, -2.2], [1.0, -2.8], [1.0, -3.0], [0.3, -3.0]], 0.05, 0, 0);
    a.rotation.y = -Math.PI / 2 + (k * Math.PI) / 2 + Math.PI / 4;
  }
  // Tobera y llama.
  revolucion(g, pintura('#3A3C3F', 0.35, 0.7), [[-3.25, 0.2], [-3.0, 0.26]], 12);
  poner(g, memo('boca-misil', () => new THREE.CircleGeometry(0.19, 12).rotateX(Math.PI / 2)), luz('#FFE2A8'), 0, -3.26, 0);
  llama(g, [[-5.6, 0], [-4.4, 0.24], [-3.3, 0.3]], '#FF7A28');
  llama(g, [[-4.4, 0], [-3.8, 0.14], [-3.28, 0.18]], '#FFE6B0');
  return normalizar(g, 6.8);
};

/**
 * Helicóptero de ataque (proporciones de un AH-64 Longbow): cabina en tándem con cristales planos, góndolas de motor,
 * alas cortas con lanzacohetes y misiles, torreta de sensores bajo el morro, cañón, tren fijo, radar sobre el rotor,
 * rotor de cuatro palas con disco borroso y rotor de cola.
 */
const helicoptero = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  const verde = pintura('#4C5241', 0.72, 0.1);
  const verdeOsc = pintura('#3B4033', 0.75, 0.1);
  const metal = pintura('#2E3032', 0.55, 0.35);
  revolucion(g, verde, [[-2.2, 0.62], [-1, 0.82], [0.8, 0.85], [2.6, 0.78], [4.0, 0.55], [4.9, 0.3], [5.2, 0]], 12, 0, 0, 1.35);
  // Cabina en tándem: tirador delante y abajo, piloto detrás y arriba (cristales planos, como el real).
  tronco(g, cristal('#1D2830'), 1.15, 1.6, 0.62, 0, 3.5, 0.62, 0.62, 0.55, -0.15);
  tronco(g, cristal('#1D2830'), 1.2, 1.7, 0.8, 0, 1.95, 0.8, 0.66, 0.6, -0.1);
  tronco(g, verde, 1.3, 2.4, 0.7, 0, 0.1, 0.8, 0.7, 0.75); // carenado tras la cabina
  // Góndolas de los motores a ambos lados del rotor, con las toberas oscuras.
  for (const s of [-1, 1]) {
    cana(g, verde, 0.42, 2.4, s * 0.95, -1.6, 0.95, 10);
    cana(g, metal, 0.32, 0.5, s * 0.95, -2.05, 0.95, 8);
  }
  // Mástil, cabeza del rotor y el radar Longbow encima.
  cilindro(g, metal, 0.22, 0.2, 1.3, 0, -0.2, 1.3, 8);
  esfera(g, verdeOsc, 0.55, 0, -0.2, 2.95, 1, 1, 0.55, 12);
  // Palas (translúcidas, como en vídeo) y disco borroso del giro.
  const rotor = new THREE.MeshStandardMaterial({color: '#202224', transparent: true, opacity: 0.5, roughness: 0.6, vertexColors: true});
  for (let k = 0; k < 2; k++) {
    const pala = fina(caja(g, rotor, 0.45, 14.6, 0.06, 0, -0.2, 2.55));
    pala.rotation.z = (k * Math.PI) / 2 + 0.4;
  }
  discoGiro(g, 7.3, 0, -0.2, 2.5, 'z', 0.8);
  // Alas cortas con soportes: lanzacohetes de 19 tubos dentro y cuatro misiles fuera, en cada ala.
  ala(g, verde, simetrica([[0.7, 0.6], [2.6, 0.4], [2.6, -0.6], [0.7, -0.6]]), 0.15, 0.05);
  for (const s of [-1, 1]) {
    caja(g, verdeOsc, 0.15, 0.7, 0.4, s * 1.45, 0, -0.35);
    cana(g, verdeOsc, 0.32, 1.7, s * 1.45, -0.9, -0.62, 10);
    poner(g, memo('boca-cohetes', () => new THREE.CircleGeometry(0.28, 10).rotateX(-Math.PI / 2)), pintura('#2A2C2E', 0.9, 0), s * 1.45, 0.81, -0.62);
    caja(g, verdeOsc, 0.15, 0.7, 0.4, s * 2.3, 0, -0.35);
    for (const dx of [-0.13, 0.13]) for (const dz of [-0.5, -0.78]) {
      cana(g, pintura('#7A7D6C', 0.6, 0.15), 0.09, 1.5, s * 2.3 + dx, -0.8, dz, 6);
    }
  }
  // Torreta de sensores (TADS/PNVS) bajo el morro con sus ventanas, y el cañón de 30 mm bajo la cabina.
  cilindro(g, verdeOsc, 0.36, 0.36, 0.55, 0, 4.7, -0.55, 10);
  caja(g, cristal(), 0.32, 0.08, 0.26, -0.15, 5.06, -0.45);
  caja(g, cristal(), 0.22, 0.08, 0.22, 0.17, 5.06, -0.42);
  cilindro(g, metal, 0.22, 0.2, 0.3, 0, 2.6, -1.15, 8);
  cana(g, metal, 0.05, 1.3, 0, 2.6, -1.05, 6);
  // Tren fijo: dos ruedas delanteras con sus patas y una rueda de cola.
  for (const s of [-1, 1]) {
    const pata = caja(g, metal, 0.1, 0.12, 1.0, s * 0.9, 2.3, -1.25);
    pata.rotation.y = -s * 0.5;
    rueda(g, goma(), 0.3, 0.2, s * 1.05, 2.3, -1.35, 10);
  }
  rueda(g, goma(), 0.18, 0.12, 0, -7.6, -0.25, 8);
  // Botalón de cola, deriva, estabilizador y rotor de cola (disco) a babor.
  revolucion(g, verde, [[-8.8, 0.2], [-2.0, 0.45]], 10, 0, 0.3);
  aletaVertical(g, verde, [[0, -8.1], [1.9, -8.8], [1.9, -9.4], [0, -9.0]], 0.12, 0, 0.3);
  ala(g, verde, simetrica([[0.1, -8.3], [1.7, -8.5], [1.7, -9.0], [0.1, -9.0]]), 0.08, 0.35);
  discoGiro(g, 1.4, -0.22, -9.0, 1.8, 'x', 0.9);
  foco(g, ROJO_NAV, 0.1, -2.6, -0.1, 0.05);
  foco(g, VERDE_NAV, 0.1, 2.6, -0.1, 0.05);
  foco(g, '#FF5A4A', 0.12, 0, -1.2, 1.6); // baliza anticolisión
  caja(g, pintura(bando, 0.9, 0), 0.04, 0.9, 0.5, 0.15, -8.6, 1.3).geometry.userData.sinAO = true;
  return normalizar(g, 17.7);
};

/** Cuadricóptero (dron comercial o militar pequeño): cuerpo, brazos, motores, hélices en giro, cámara y patas. */
const cuadricoptero = () => {
  const g = new THREE.Group();
  const m = pintura('#3A3D40', 0.5, 0.25);
  const claro = pintura('#5A5E62', 0.45, 0.3);
  tronco(g, m, 0.24, 0.34, 0.1, 0, 0, -0.02, 0.8, 0.85);
  tronco(g, claro, 0.16, 0.2, 0.05, 0, -0.02, 0.08, 0.8, 0.8); // batería
  for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const b = caja(g, m, 0.04, 0.42, 0.03, x * 0.15, y * 0.15, 0.03);
    b.rotation.z = Math.atan2(-x, y);
    cilindro(g, pintura('#2A2C2E', 0.45, 0.5), 0.035, 0.032, 0.06, x * 0.3, y * 0.3, 0.03, 10);
    discoGiro(g, 0.13, x * 0.3, y * 0.3, 0.095, 'z');
    // Luces de posición: rojas delante, verdes detrás (bajo los motores).
    foco(g, y > 0 ? ROJO_NAV : VERDE_NAV, 0.012, x * 0.3, y * 0.3, 0.018);
    fina(caja(g, m, 0.015, 0.015, 0.1, x * 0.11, y * 0.08, -0.12));
  }
  // Cámara estabilizada bajo el morro.
  caja(g, m, 0.05, 0.04, 0.05, 0, 0.13, -0.06);
  esfera(g, pintura('#2A2C2E', 0.4, 0.3, false), 0.04, 0, 0.15, -0.08, 1, 1, 1, 10);
  esfera(g, cristal(), 0.022, 0, 0.185, -0.08, 1, 0.5, 1, 8);
  return normalizar(g, 0.9);
};

// Cada pieza estrena sus pinturas: así se puede fundir una sin que se fundan las demás del mismo tipo. Al final se
// funden sus mallas por material (las geometrías fundidas se comparten entre piezas del mismo modelo).
const nueva = (nombre: string, f: (p: Pinturas) => THREE.Group) => (p: Pinturas) => {
  cache.clear();
  const g = f(p);
  compactar(g, nombre);
  return g;
};

export const REALES: Record<string, (p: Pinturas) => THREE.Group> = Object.fromEntries(Object.entries({
  portaaviones, barco: destructor, destructor, submarino, petrolero, portacontenedores, granelero,
  tanque, avion: caza, helicoptero, 'dron-ala': mq9, shahed, misil, dron: cuadricoptero,
}).map(([k, f]) => [k, nueva(k, f)]));

/** Tamaño relativo con que se ve cada pieza en el mapa (los buques grandes, algo mayores que un caza). */
export const TAMANO_RELATIVO: Record<string, number> = {
  portaaviones: 1.45, petrolero: 1.3, portacontenedores: 1.35, granelero: 1.15, barco: 1.1, destructor: 1.1, submarino: 0.95,
  tanque: 0.8, avion: 0.62, helicoptero: 0.7, 'dron-ala': 0.5, shahed: 0.5, misil: 0.5, dron: 0.45,
};
