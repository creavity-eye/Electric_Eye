// Modelos 3D con las proporciones y la silueta de las unidades reales.
// Cada uno se construye en metros (medidas públicas de la clase de referencia) y se normaliza a largo 1.
// Ejes: x = estribor (derecha), y = proa (adelante), z = arriba (z = 0 es la flotación). Acabado de maqueta naval de
// atlas: gris naval satinado y algo gastado, cubierta gris oscuro, franja de flotación negra; el color del bando, solo
// en la bandera. Los cascos se generan por secciones (arrufo, proa lanzada, espejo de popa), no con cajas.
// Para que no se vean «apagadas»: cada pieza lleva oclusión ambiental falsa en el color de vértice (más oscura al pie
// y por debajo, bandas de chapa muy suaves), cristales con reflejo, goma mate y pocas luces de navegación. Al final,
// las mallas que comparten material se funden en una (una pieza de 150 mallas = 10–20 llamadas de dibujo).
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries, toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';

type Pinturas = {bando: string};

const cache = new Map<string, THREE.Material>();
/**
 * Pintura de las piezas: satinada y algo metálica (con el mapa de entorno de modelos3d.ts da un brillo suave en los
 * cantos), con el color de vértice como oclusión. Sombreado suave: las cajas siguen con aristas vivas (sus caras no
 * comparten vértices) y lo curvo (tornos, cilindros, cascos, cúpulas) se ve curvo, no facetado. `plano`: facetado.
 */
const pintura = (color: string, rugosidad = 0.78, metal = 0.08, plano = false) => {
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
 * Bloque con los cantos redondeados (radio r, en m): superestructuras, cascos de carro, cajones. El canto atrapa el
 * reflejo del entorno y dibuja la arista con un filo de luz, como en una foto; la caja de aristas vivas no lo hace.
 */
const bloque = (g: THREE.Object3D, mat: THREE.Material, ancho: number, largo: number, alto: number, x: number, y: number, z: number,
  r = Math.min(ancho, largo, alto) * 0.12) =>
  poner(g, memo(`rb${ancho}|${largo}|${alto}|${r}`, () => new RoundedBoxGeometry(ancho, largo, alto, 1, r).translate(0, 0, alto / 2)),
    mat, x, y, z);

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

/**
 * Perfil de ala: losa fina con los bordes redondeados (bisel de dos pasos que ocupa el 80 % del grosor) y normales
 * suavizadas en el bisel, de modo que el borde de ataque brilla como en un ala de verdad y no corta como una tabla.
 */
const geoPerfil = (puntos: [number, number][], grosor: number) => {
  const s = new THREE.Shape(puntos.map(([a, b]) => new THREE.Vector2(a, b)));
  const e = new THREE.ExtrudeGeometry(s, {depth: grosor * 0.2, bevelEnabled: true, bevelThickness: grosor * 0.4,
    bevelSize: grosor * 0.45, bevelOffset: -grosor * 0.45, bevelSegments: 2, curveSegments: 4});
  return toCreasedNormals(e, 0.9);
};

/** Ala o aleta plana (planta) con grosor, en el plano horizontal. */
const ala = (g: THREE.Object3D, mat: THREE.Material, puntos: [number, number][], grosor: number, z: number) =>
  poner(g, geoPerfil(puntos, grosor), mat, 0, 0, z - grosor * 0.1);

const aletaVertical = (g: THREE.Object3D, mat: THREE.Material, puntos: [number, number][], grosor: number, x: number, z: number,
  inclinacion = 0) => {
  // puntos en (altura, y): se dibuja en el plano y-z.
  const o = new THREE.Mesh(geoPerfil(puntos, grosor), mat);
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

/**
 * Bandera de los buques, ×1,4: a su tamaño real medía pocos píxeles y el bando no se leía; a ×2,5 dominaba la pieza
 * (el bando ya lo dice la marca del agua).
 */
const BANDERA_NAVAL = 1.4;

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

/**
 * Letrero pintado en un costado vertical (número del buque): plano con el texto, mirando a estribor (lado 1) o babor
 * (−1), de `alto` m. El texto se lee bien desde fuera en ambos costados.
 */
const letrero = (g: THREE.Object3D, texto: string, alto: number, x: number, y: number, z: number, lado: 1 | -1 | number) => {
  const tex = lienzo(`letrero|${texto}`, 128, 96, (c, w, h) => {
    c.fillStyle = 'rgba(0,0,0,0)';
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(240,240,236,0.95)';
    c.font = `bold ${Math.round(h * 0.82)}px sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(texto, w / 2, h / 2 + 2);
    c.strokeStyle = 'rgba(30,32,34,0.5)';
    c.lineWidth = 1.5;
    c.strokeText(texto, w / 2, h / 2 + 2);
  });
  const k = `letrero|${texto}`;
  let m = cache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({map: tex, transparent: true, alphaTest: 0.3, roughness: 0.7, metalness: 0.05,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2});
    cache.set(k, m);
  }
  const o = fina(poner(g, memo(`letrero${alto}`, () => new THREE.PlaneGeometry(alto * 4 / 3, alto)), m, x, y, z));
  o.rotation.set(Math.PI / 2, (lado > 0 ? 1 : -1) * Math.PI / 2, 0);
  return o;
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
  // Remaches: hileras de puntos a lo largo de las juntas horizontales.
  c.fillStyle = 'rgba(40,46,52,0.2)';
  for (let i = 0; i < 4; i++) for (let x = 2; x < w; x += 5) c.fillRect(x, (i + 0.5) * (h / 4) + 3, 1, 1);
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
    m = new THREE.MeshStandardMaterial({color, map: t, roughness: rugosidad, metalness: metal, vertexColors: true});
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
  c.fillStyle = '#3A3F44';
  c.fillRect(0, 0, w, h);
  const r = azar(filas * 31 + cols);
  for (let i = 0; i < filas; i++) for (let j = 0; j < cols; j++) {
    // Tapa de la celda: algo más clara, con su junta perimetral, la bisagra y un matiz propio (repintados).
    const v = 120 + Math.floor(r() * 18);
    c.fillStyle = `rgb(${v},${v + 5},${v + 10})`;
    c.fillRect(j * 32 + 3, i * 32 + 3, 26, 26);
    c.strokeStyle = 'rgba(0,0,0,0.45)';
    c.lineWidth = 1;
    c.strokeRect(j * 32 + 3.5, i * 32 + 3.5, 25, 25);
    c.fillStyle = 'rgba(0,0,0,0.3)';
    c.fillRect(j * 32 + 6, i * 32 + 25, 20, 2);
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.fillRect(j * 32 + 4, i * 32 + 4, 24, 1);
    // Bloques de ocho celdas: junta más marcada.
    if (j % 2 === 1) c.fillRect(j * 32 + 31, i * 32, 1, 32);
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
 * Coordenadas de textura por proyección en caja (la cara toma los dos ejes que no son su normal), en el marco de la
 * pieza y en metros / paso: el camuflaje y el polvo siguen sin costuras de una pieza a otra y con el mismo tamaño en
 * la torre que en un cajón (con las uv propias de cada caja, cada cara estiraría el dibujo entero).
 */
const proyectar = (geo: THREE.BufferGeometry, paso?: number) => {
  if (!paso) return geo;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const z0 = (geo.userData.uvZ0 as number | undefined) ?? 0;
  const techoLiso = Boolean(geo.userData.techoLiso);
  for (let i = 0; i < pos.count; i++) {
    const [ax, ay, az] = [Math.abs(nor.getX(i)), Math.abs(nor.getY(i)), Math.abs(nor.getZ(i))];
    const [x, y, z] = [pos.getX(i) / paso, pos.getY(i) / paso, (pos.getZ(i) - z0) / paso];
    if (az >= ax && az >= ay) uv.setXY(i, techoLiso ? 0.04 : x, techoLiso ? 0.04 : y);
    else if (ax >= ay) uv.setXY(i, y + 0.37, z);
    else uv.setXY(i, x + 0.61, z);
  }
  uv.needsUpdate = true;
  return geo;
};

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
    const paso = gr.mat.userData.uvMundo as number | undefined;
    if (gr.mallas.length < 2 && !paso) continue;
    const geo = memo(`fundida|${nombre}|${gr.idx.join(',')}`, () => proyectar(Object.assign(mergeGeometries(gr.mallas.map((m) => {
      const x = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      x.clearGroups();
      if (!x.attributes.uv) x.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(x.attributes.position.count * 2), 2));
      for (const a of Object.keys(x.attributes)) if (!ATRIBUTOS.includes(a)) x.deleteAttribute(a);
      x.morphAttributes = {};
      x.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      return x;
    }))!, {userData: {uvZ0: gr.mat.userData.uvZ0, techoLiso: gr.mat.userData.techoLiso}}), paso));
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

/**
 * Desgaste del costado (multiplica la pintura; u a lo largo de la eslora, v de la flotación a la cubierta): juntas de
 * las planchas, regueros de óxido bajo los imbornales y los escobenes, la mugre de la flotación y retoques de pintura
 * algo más claros. Muy suave: de cerca se lee como chapa de verdad; de lejos, el gris sigue siendo el gris naval.
 */
const texCostado = () => lienzo('costado', 1024, 128, (c, w, h) => {
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  const r = azar(23);
  // Retoques y parches de pintura.
  for (let i = 0; i < 40; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.045)';
    c.fillRect(r() * w, r() * h * 0.8, 8 + r() * 40, 6 + r() * 20);
  }
  // Juntas de planchas: horizontales (tracas) y verticales (cuadernas), finas.
  c.fillStyle = 'rgba(0,0,0,0.08)';
  for (const v of [0.3, 0.55, 0.8]) c.fillRect(0, h * (1 - v), w, 1);
  for (let x = 0; x < w; x += w / 48) c.fillRect(Math.round(x), 0, 1, h);
  // Regueros de óxido: arrancan bajo la cubierta (imbornales) y bajan adelgazando; alguno más largo y marcado.
  for (let i = 0; i < 70; i++) {
    const x = r() * w;
    const largo = h * (0.15 + r() * (r() < 0.2 ? 0.7 : 0.35));
    const y0 = r() < 0.75 ? 2 : h * (0.2 + r() * 0.4);
    const gr = c.createLinearGradient(0, y0, 0, y0 + largo);
    const a = 0.12 + r() * 0.22;
    gr.addColorStop(0, `rgba(122,74,42,${a})`);
    gr.addColorStop(1, 'rgba(122,74,42,0)');
    c.fillStyle = gr;
    c.fillRect(x, y0, 1 + r() * 2.5, largo);
  }
  // Escobenes a proa (u ≈ 0,93): mancha de óxido más ancha a ambos lados del ancla.
  const gr = c.createLinearGradient(0, h * 0.15, 0, h * 0.9);
  gr.addColorStop(0, 'rgba(110,66,38,0.32)');
  gr.addColorStop(1, 'rgba(110,66,38,0)');
  c.fillStyle = gr;
  c.fillRect(w * 0.925, h * 0.15, 7, h * 0.75);
  c.fillStyle = 'rgba(30,32,34,0.6)';
  c.beginPath();
  c.ellipse(w * 0.928, h * 0.17, 5, 4, 0, 0, Math.PI * 2);
  c.fill();
  // Mugre de la flotación: el tercio bajo, algo más oscuro y verdoso hacia el agua.
  const m = c.createLinearGradient(0, h * 0.6, 0, h);
  m.addColorStop(0, 'rgba(48,56,50,0)');
  m.addColorStop(1, 'rgba(48,56,50,0.28)');
  c.fillStyle = m;
  c.fillRect(0, h * 0.6, w, h * 0.4);
});

/** La pintura de un costado con su desgaste (misma pintura, con el mapa de chapa y óxido). */
const desgastado = (base: THREE.Material) => {
  const k = `desg|${base.uuid}`;
  let m = cache.get(k);
  if (!m) {
    const b = base as THREE.MeshStandardMaterial;
    m = new THREE.MeshStandardMaterial({color: b.color, roughness: b.roughness, metalness: b.metalness, map: texCostado(),
      vertexColors: true});
    cache.set(k, m);
  }
  return m;
};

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
    const uv: number[] = [];
    const idx: number[] = [];
    const grupos: [number, number, number][] = [];
    // Un costado: cinco filas por estación (flotación, techo de la franja, dos intermedias y cubierta). El abanico es
    // curvo (t^1,5: casi vertical en la flotación y abriéndose hacia la cubierta, como las cuadernas de un buque de
    // guerra) y con sombreado suave: el reflejo corre a lo largo del costado en vez de partirse en facetas.
    const F = 5;
    const hMax = f.francobordo + f.arrufo;
    const costado = (s: number) => {
      const base = pos.length / 3;
      const yRodaF = L / 2 - f.lanzamiento;
      for (const y of ys) {
        const h = altura(y);
        const zBajo = y > yRodaF ? (h * (y - yRodaF)) / Math.max(1e-6, f.lanzamiento) : 0;
        const xb = s * mediaManga(f, y, true);
        const xa = s * media(y);
        const k = Math.min(1, f.franja / Math.max(1e-6, h - zBajo));
        for (const t of [0, k, k + (1 - k) * 0.4, k + (1 - k) * 0.75, 1]) {
          const z = zBajo + (h - zBajo) * t;
          pos.push(xb + (xa - xb) * Math.pow(t, 1.5), y, z);
          uv.push((y + L / 2) / L, z / hMax);
        }
      }
      const tris = (a: number, b: number, c: number) => (s > 0 ? idx.push(a, b, c) : idx.push(a, c, b));
      for (let fila = 0; fila < F - 1; fila++) {
        const desde = idx.length;
        for (let i = 0; i < N; i++) {
          const a = base + i * F + fila;
          const b = base + (i + 1) * F + fila;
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
    uv.push(0, 0, 0, 0, 0, hP / hMax, 0, hP / hMax);
    const desde = idx.length;
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    grupos.push([desde, 6, 0]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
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
  poner(g, gCostado, [desgastado(f.costado), f.banda]);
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

/**
 * Mástil de celosía inclinado hacia popa (destructores modernos): cuatro patas que convergen, riostras en cada tramo,
 * plataformas, dos vergas con antenas, el radar de superficie, la cúpula de comunicaciones y la luz de tope.
 */
const mastilCelosia = (g: THREE.Object3D, x: number, y: number, z: number, alto: number, verga: number) => {
  const m = naval(GRIS_CLARO);
  const base = alto * 0.16;
  const inclin = 0.12; // caída a popa
  const pt = (sx: number, sy: number, t: number): [number, number, number] =>
    [x + sx * base * (1 - t * 0.7), y + sy * base * (1 - t * 0.7) - t * alto * inclin, z + t * alto * 0.78];
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const [x0, y0, z0] = pt(sx, sy, 0);
    const [x1, y1, z1] = pt(sx, sy, 1);
    const largo = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    const p = fina(poner(g, memo(`pata${alto}`, () => new THREE.CylinderGeometry(alto * 0.012, alto * 0.016, largo, 6).rotateX(Math.PI / 2)
      .translate(0, 0, largo / 2)), m, x0, y0, z0));
    p.lookAt(x1, y1, z1); // el +z de la pata apunta al tope
  }
  for (const t of [0.25, 0.5, 0.75]) {
    const [, , zz] = pt(1, 1, t);
    const w = base * 2 * (1 - t * 0.7);
    const yc = y - t * alto * inclin;
    for (const s of [-1, 1]) {
      fina(caja(g, m, w, alto * 0.012, alto * 0.012, x, yc + s * w / 2, zz));
      fina(caja(g, m, alto * 0.012, w, alto * 0.012, x + s * w / 2, yc, zz));
    }
  }
  const yTop = y - alto * inclin;
  const zTop = z + alto * 0.78;
  fina(bloque(g, m, base * 1.4, base * 1.4, alto * 0.02, x, y - 0.5 * alto * inclin, z + alto * 0.39, alto * 0.005));
  fina(caja(g, m, verga, alto * 0.02, alto * 0.02, x, yTop + alto * 0.02, zTop - alto * 0.05));
  fina(caja(g, m, verga * 0.65, alto * 0.018, alto * 0.018, x, y - 0.75 * alto * inclin, z + alto * 0.6));
  for (const s of [-1, 1]) fina(cilindro(g, pintura('#2E3135', 0.5, 0.4), alto * 0.008, alto * 0.008, alto * 0.08, x + s * verga * 0.45,
    yTop + alto * 0.02, zTop - alto * 0.05, 5));
  // Radar de superficie (barra giratoria) y cúpula blanca en el tope; mastelero con la luz.
  fina(caja(g, pintura(OSCURO, 0.5, 0.3), alto * 0.28, alto * 0.04, alto * 0.05, x, yTop + alto * 0.05, z + alto * 0.68));
  fina(esfera(g, pintura('#E6E8E6', 0.45, 0.05), alto * 0.045, x, yTop, zTop + alto * 0.03, 1, 1, 1, 12));
  fina(cilindro(g, m, alto * 0.008, alto * 0.005, alto * 0.2, x, yTop, zTop + alto * 0.06, 5));
  foco(g, BLANCO_NAV, alto * 0.018, x, yTop, zTop + alto * 0.27);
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
  // Isla a estribor, a popa del centro (≈ 50 × 9 m, siete niveles): bloque bajo con puertas y pasarelas, puente de
  // navegación y, encima, el puesto de control de vuelo (pri-fly) con su cristalera inclinada hacia la pista; mástil
  // de celosía con vergas y radomos, el radar 3D cuadrado (SPS-48) y la antena curva de vigilancia (SPS-49) a popa.
  const claro = naval(GRIS_CLARO);
  const grisIsla = naval(GRIS_NAVAL);
  const oscuro = pintura(OSCURO, 0.6, 0.25);
  const xi = 33;
  bloque(g, claro, 9, 30, 9, xi, -28, z, 0.5);
  bloque(g, claro, 8.8, 28, 3, xi, -27.5, z + 9, 0.4);
  bloque(g, claro, 8.6, 24, 3, xi, -26, z + 12, 0.4);
  bloque(g, claro, 8, 17, 3.2, xi, -24.5, z + 15, 0.4);
  // Pasarelas (voladizos finos) que marcan los niveles y puertas estancas.
  for (const zz of [4.5, 9]) caja(g, grisIsla, 9.6, 29 - zz * 0.3, 0.2, xi, -28, z + zz - 0.1);
  for (const [dy, dz] of [[-38, 0], [-20, 0], [-32, 3], [-24, 6]]) caja(g, oscuro, 0.2, 1.4, 2.1, xi - 4.55, dy, z + dz + 0.3);
  // Puente de navegación (nivel 6): cristal corrido a proa y en los costados, con montantes.
  const vidrio = cristal('#1A2530');
  const montante = pintura('#C9CDD0', 0.5, 0.2);
  caja(g, vidrio, 7.6, 0.3, 1.6, xi, -14.4, z + 13);
  for (let k = 0; k <= 7; k++) caja(g, montante, 0.12, 0.34, 1.6, xi - 3.8 + k * 1.085, -14.38, z + 13);
  for (const s of [-1, 1]) {
    caja(g, vidrio, 0.3, 12, 1.4, xi + s * 4.02, -22, z + 13.1);
    for (let k = 0; k <= 8; k++) caja(g, montante, 0.32, 0.1, 1.4, xi + s * 4.02, -28 + k * 1.5, z + 13.1);
  }
  // Pri-fly (nivel 7): cristalera inclinada hacia babor (la pista) y a proa.
  const prifly = caja(g, vidrio, 0.3, 13, 2, xi - 3.85, -24, z + 15.6);
  prifly.rotation.y = -0.35;
  caja(g, vidrio, 7, 0.3, 1.8, xi, -16.4, z + 15.7);
  for (let k = 0; k <= 6; k++) caja(g, montante, 0.12, 0.34, 1.8, xi - 3.5 + k * 1.17, -16.38, z + 15.7);
  // Techo: plataforma con barandilla y el número del buque en los costados de la isla.
  bloque(g, grisIsla, 8.2, 16, 0.5, xi, -24, z + 18.2, 0.2);
  for (const s of [-1, 1]) letrero(g, '68', 6.5, xi + s * 4.56, -33, z + 4.2, s);
  // Mástil de celosía: cuatro patas que convergen, riostras en cruz, plataformas, vergas y luz de tope.
  const celosia = naval(GRIS_CLARO);
  const zm = z + 18.7;
  const am = 15;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const pata = fina(cilindro(g, celosia, 0.22, 0.14, am, xi + sx * 1.5, -22 + sy * 1.5, zm, 6));
    pata.rotation.set(sy * 0.09, -sx * 0.09, 0);
  }
  for (const zz of [3, 6.5, 10]) {
    const w = 3 - zz * 0.16;
    for (const s of [-1, 1]) {
      fina(caja(g, celosia, w, 0.12, 0.12, xi, -22 + s * w / 2, zm + zz));
      fina(caja(g, celosia, 0.12, w, 0.12, xi + s * w / 2, -22, zm + zz));
    }
  }
  bloque(g, grisIsla, 3.4, 3.4, 0.35, xi, -22, zm + 7, 0.1);
  fina(caja(g, celosia, 10, 0.25, 0.25, xi, -22, zm + 11.5));
  fina(caja(g, celosia, 6, 0.2, 0.2, xi, -22, zm + 8.6));
  fina(cilindro(g, celosia, 0.18, 0.1, 6, xi, -22, zm + am - 0.5, 6));
  for (const [dx, dz] of [[-4.3, 11.6], [4.3, 11.6], [-2.6, 8.7], [2.6, 8.7]]) {
    fina(cilindro(g, pintura('#2E3135', 0.5, 0.4), 0.18, 0.18, 1, xi + dx, -22, zm + dz, 6));
  }
  // Radomos blancos de comunicaciones por satélite en las alas de la plataforma.
  const blancoRad = pintura('#E6E8E6', 0.45, 0.05);
  for (const [dx, dy, r] of [[-2.6, -29, 1.4], [2.6, -29, 1.4], [0, -17.5, 1.1], [0, 4 - 34, 0.9]]) {
    cilindro(g, grisIsla, r * 0.45, r * 0.45, 1.2, xi + dx, dy, z + 18.7, 10);
    esfera(g, blancoRad, r, xi + dx, dy, z + 19.9 + r * 0.8, 1, 1, 1, 14);
  }
  // SPS-48: antena plana cuadrada, inclinada, sobre un pedestal a popa del mástil.
  cilindro(g, grisIsla, 0.8, 0.8, 2.5, xi, -27, z + 18.7, 10);
  const sps48 = bloque(g, pintura('#5E646A', 0.55, 0.3), 4.6, 0.5, 4.6, xi, -27, z + 20.8, 0.15);
  sps48.rotation.x = -0.35;
  // SPS-49: antena curva de malla en un brazo a popa de la isla.
  fina(cilindro(g, celosia, 0.25, 0.25, 5, xi, -36, z + 18.7, 6));
  const sps49 = fina(poner(g, memo('sps49', () => new THREE.CylinderGeometry(4.5, 4.5, 2.6, 16, 1, true, -0.6, 1.2)
    .rotateX(Math.PI / 2)), pintura('#5A5F64', 0.55, 0.3), xi, -32, z + 24.5));
  (sps49.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  foco(g, ROJO_NAV, 0.45, xi, -22, zm + am + 5.6);
  bandera(g, bando, xi, -36, z + 18.7, 5 * BANDERA_NAVAL);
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
  // Cañón Mk 45 Mod 4 a proa: escudo de sigilo facetado (cuña a proa), anillo de la base, caña larga y boca.
  const zc = c.altura(54);
  cilindro(g, oscuro, 2.1, 2.1, 0.25, 0, 53.6, zc, 20);
  losa(g, claro, simetrica([[0, 57.0], [0.9, 56.1], [1.55, 54.4], [1.55, 51.8], [1.2, 51.3], [0, 51.3]]), 1.9, zc + 0.25, 0.7);
  revolucion(g, metal, [[56.4, 0.26], [57.2, 0.2], [57.4, 0.16], [62.4, 0.15], [62.5, 0.19], [62.9, 0.19]], 14, 0, zc + 1.0);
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
  for (let k = 0; k <= 8; k++) caja(g, claro, 0.14, 0.84, 1.3, -4 + k, 16.2, z0 + 9.4);
  for (const s of [-1, 1]) caja(g, cristal(), 0.3, 4.5, 1.1, s * 4.55, 13.4, z0 + 9.5);
  caja(g, claro, 15.5, 2.2, 0.35, 0, 14.5, z0 + 8.6);
  lucesCostado(g, 7.8, 14.5, z0 + 9.2, 0.35);
  const spy = pintura('#3D4247', 0.45, 0.35);
  for (const s of [-1, 1]) {
    const caras: [number, number, [number, number, number]][] = [[s * 3.5, 19.4, [s * 0.55, 1, 0.42]], [s * 6.55, 2.6, [s, -0.4, 0.42]]];
    for (const [x, y, n] of caras) {
      const k = 0.12 / Math.hypot(n[0], n[1], n[2]);
      panelOctogonal(g, claro, 2.5, x - n[0] * k, y - n[1] * k, z0 + 3.6 - n[2] * k, n); // marco empotrado
      panelOctogonal(g, spy, 2.2, x, y, z0 + 3.6, n);
    }
  }
  // Mástil de celosía inclinado a popa, sobre el techo del puente.
  mastilCelosia(g, 0, 7, z0 + 11.5, 19, 9);
  // Número de costado a proa, en las dos amuras.
  for (const s of [-1, 1]) letrero(g, '51', 3.6, s * (c.media(56) + 0.25), 56, c.altura(56) * 0.42, s);
  // Chimeneas: troncos con tapa oscura y las bocas de escape.
  for (const y of [-12, -31]) {
    tronco(g, claro, 5, 8, 6.5, 0, y, c.altura(y), 0.78, 0.8);
    caja(g, pintura('#2E3135', 0.8, 0.1), 3.4, 5.2, 0.3, 0, y, c.altura(y) + 6.5);
    for (const d of [-1.2, 1.2]) cilindro(g, pintura('#1C1E20', 0.9, 0), 0.75, 0.75, 0.5, 0, y + d, c.altura(y) + 6.6, 12);
    // Rejillas de ventilación en los costados (lamas oscuras, siguiendo la inclinación de la chimenea).
    for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) {
      const l = caja(g, pintura('#2A2D30', 0.8, 0.1), 0.1, 4.2, 0.16, sd * (2.42 - k * 0.11), y, c.altura(y) + 1.2 + k * 0.55);
      l.rotation.y = sd * 0.2;
    }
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
  // Losetas anecoicas del casco: rejilla fina con alguna loseta más clara o desprendida (multiplica el negro).
  const losetas = lienzo('losetas', 128, 128, (c, w, h) => {
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, w, h);
    const r = azar(5);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      const v = r();
      if (v < 0.12) {
        c.fillStyle = v < 0.03 ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.6)';
        c.fillRect(j * 16, i * 16, 16, 16);
      }
    }
    c.fillStyle = 'rgba(0,0,0,0.3)';
    for (let k = 0; k < 8; k++) {
      c.fillRect(0, k * 16, w, 1);
      c.fillRect(k * 16 + (k % 2) * 8, 0, 1, h);
    }
  }, true).clone();
  losetas.repeat.set(10, 14);
  const casco = new THREE.MeshStandardMaterial({color: '#2A2D30', map: losetas, roughness: 0.48, metalness: 0.28, vertexColors: true});
  // Casco: cilindro con proa redondeada y popa cónica (torno), casi todo bajo el agua.
  revolucion(g, casco, [[-57.5, 0], [-52, 1.6], [-44, 3.4], [-30, 4.9], [-20, 5.1], [40, 5.1], [48, 4.7], [53, 3.6], [55.5, 2.4],
    [56.8, 1.2], [57.5, 0]], 32, 0, -3.2, 1);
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
  // Fachada: una ventana por camarote (cada 2,9 m) en cada nivel, proyectada en caja desde la cubierta de la
  // acomodación; los techos, lisos.
  const fachada = new THREE.MeshStandardMaterial({color: BLANCO, map: texFachada(), roughness: 0.5, metalness: 0.08, vertexColors: true});
  fachada.userData = {uvMundo: paso, uvZ0: z, techoLiso: true};
  cache.set(`fachada|${z}`, fachada);
  for (let k = 0; k < niveles; k++) {
    const w = ancho * (1 - k * 0.025);
    const l = largo * (1 - k * 0.03);
    tronco(g, fachada, w, l, paso, 0, y, z + k * paso, 0.995, 0.99);
    // Cubierta de cada nivel: un voladizo fino que marca la línea, como en los buques reales.
    caja(g, blanco, w + 0.6, l + 0.6, 0.18, 0, y, z + (k + 1) * paso - 0.1);
  }
  const zp = z + niveles * paso;
  // Puente: cristalera corrida y alerones de banda a banda.
  tronco(g, blanco, ancho * 0.8, largo * 0.45, 3.2, 0, y + largo * 0.2, zp, 0.98, 0.95);
  const yv = y + largo * 0.2 + largo * 0.225 + 0.05;
  caja(g, cristal(), ancho * 0.76, 0.35, 1.5, 0, yv, zp + 1.3);
  for (let k = 0; k <= 12; k++) caja(g, blanco, 0.18, 0.4, 1.5, -ancho * 0.38 + (k * ancho * 0.76) / 12, yv, zp + 1.3);
  for (const s of [-1, 1]) caja(g, cristal(), 0.35, largo * 0.3, 1.3, s * ancho * 0.39, y + largo * 0.2, zp + 1.4);
  caja(g, blanco, alerones, 4, 1.2, 0, y + largo * 0.3, zp + 1.8);
  lucesCostado(g, alerones / 2, y + largo * 0.3, zp + 3.3, 0.6);
  mastil(g, 0, y + largo * 0.05, zp + 3.2, 11, 7, BLANCO, 5);
  // Bote de caída libre en su rampa, inclinado hacia popa.
  const b = bote(g, pintura(NARANJA_BOTE, 0.6, 0.05), 9, 0, yBote, z + 4.5, 3.2);
  b.rotation.x = 0.4;
  return zp;
};

/**
 * Chimenea de mercante moderna: cuerpo de cantos redondeados y caída a popa, franja de la naviera, rejillas de
 * ventilación, tapa oscura y los tubos de escape del motor principal y de los auxiliares asomando.
 */
const chimenea = (g: THREE.Object3D, y: number, z: number, ancho: number, alto: number, franja: string) => {
  const casco = pintura('#2E3135', 0.6, 0.15);
  tronco(g, casco, ancho, ancho * 1.3, alto, 0, y, z, 0.9, 0.82, -ancho * 0.18);
  bloque(g, pintura(franja, 0.55, 0.1), ancho * 0.93, ancho * 1.12, alto * 0.14, 0, y - ancho * 0.1, z + alto * 0.6, 0.3);
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
    caja(g, pintura('#1B1D1F', 0.8, 0.1), 0.12, ancho * 0.5, 0.22, s * ancho * 0.44, y - ancho * 0.05, z + alto * 0.18 + k * 0.5);
  }
  caja(g, pintura('#161819', 0.9, 0), ancho * 0.84, ancho * 0.95, 0.5, 0, y - ancho * 0.2, z + alto);
  const tubo = pintura('#3D4144', 0.5, 0.5);
  cilindro(g, tubo, ancho * 0.16, ancho * 0.16, 2.2, -ancho * 0.12, y - ancho * 0.1, z + alto, 12);
  for (const dx of [0.18, 0.32]) cilindro(g, tubo, ancho * 0.07, ancho * 0.07, 1.6, ancho * dx, y - ancho * 0.25, z + alto, 10);
};

/** Fachada de acomodación (se repite cada 2,9 m): pared blanca, ventana de camarote con su marco y la junta del nivel. */
const texFachada = () => lienzo('fachada', 64, 64, (c, w, h) => {
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(0,0,0,0.12)';
  c.fillRect(0, h - 2, w, 2);
  const gr = c.createLinearGradient(0, 18, 0, 40);
  gr.addColorStop(0, '#2C3A46');
  gr.addColorStop(1, '#1B242C');
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.fillRect(17, 17, 30, 23);
  c.fillStyle = gr;
  c.fillRect(18, 18, 28, 21);
  c.fillStyle = 'rgba(255,255,255,0.18)';
  c.fillRect(19, 19, 12, 2);
  c.fillStyle = 'rgba(0,0,0,0.06)';
  c.fillRect(30, 40, 4, 22); // reguero bajo la ventana
}, true);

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
 * Pintura verde OTAN con desgaste (se repite; multiplica el color): manchas grandes más oscuras y difusas, polvo claro
 * en motas y salpicaduras, arañazos finos y algún churrete. Es lo que separa un carro de maqueta de uno de juguete.
 */
const texCamuflaje = () => lienzo('camuflaje', 256, 256, (c, w, h) => {
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  const r = azar(41);
  // Manchas difusas (se pintan también desplazadas un lado para que el patrón se repita sin costura).
  const mancha = (x: number, y: number, rad: number, color: string) => {
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
      const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    }
  };
  for (let i = 0; i < 14; i++) mancha(r() * w, r() * h, 30 + r() * 50, 'rgba(40,46,24,0.22)');
  for (let i = 0; i < 10; i++) mancha(r() * w, r() * h, 20 + r() * 40, 'rgba(200,186,150,0.22)');
  // Polvo en motas y arañazos claros finos.
  for (let i = 0; i < 1600; i++) {
    c.fillStyle = r() < 0.6 ? `rgba(214,200,164,${0.08 + r() * 0.12})` : `rgba(0,0,0,${0.04 + r() * 0.06})`;
    c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
  c.strokeStyle = 'rgba(230,222,200,0.25)';
  c.lineWidth = 0.8;
  for (let i = 0; i < 26; i++) {
    const x = r() * w;
    const y = r() * h;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + (r() - 0.5) * 30, y + (r() - 0.5) * 12);
    c.stroke();
  }
}, true);

/** Pintura de carro con camuflaje y polvo, proyectada en caja (ver proyectar). `paso`: metros por repetición. */
const camuflaje = (color: string, rugosidad = 0.84, paso = 3.2) => {
  const k = `camo|${color}|${rugosidad}|${paso}`;
  let m = cache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({color, map: texCamuflaje(), roughness: rugosidad, metalness: 0.06, vertexColors: true});
    m.userData.uvMundo = paso;
    cache.set(k, m);
  }
  return m;
};

/**
 * Carro de combate principal (proporciones de un M1A2 con kit urbano): casco 7,9 m, torre plana y ancha, cañón de
 * 5,3 m; ruedas de rodaje y orugas a la vista bajo los faldones con losetas reactivas, cesta trasera con carga,
 * visores, estación de armas, lanzagranadas y antenas.
 */
const tanque = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  // Verde OTAN con camuflaje difuso y polvo; lo bajo (faldones, casco inferior), más polvoriento.
  const verde = camuflaje('#6B7350', 0.8);
  const verdeCasco = camuflaje('#646A4B', 0.86);
  const polvo = camuflaje('#6E6C52', 0.92, 2.4);
  const verdeOsc = camuflaje('#4A4F36', 0.84, 2);
  const oscuro = pintura('#2B2D28', 0.8, 0.15);
  const metal = pintura('#3A3C36', 0.5, 0.45);
  const caucho = goma();
  // Tren de rodaje: siete ruedas por lado (llanta de goma, disco y tapacubos), rueda motriz atrás y tensora
  // delante, tramos bajo y alto de la oruga con sus tejas.
  const orugaTop = new THREE.MeshStandardMaterial({map: texOruga(), roughness: 0.9, metalness: 0.2, vertexColors: true});
  const orugaLado = new THREE.MeshStandardMaterial({map: texOrugaLado(), roughness: 0.9, metalness: 0.2, vertexColors: true});
  const tramo = memo('oruga-tramo', () => {
    const b = new THREE.BoxGeometry(0.66, 7.4, 0.16).translate(0, 0, 0.08);
    const uv = b.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 9);
    return b;
  });
  const disco = pintura('#4E5238', 0.8, 0.1);
  for (const s of [-1, 1]) {
    const x = s * 1.5;
    poner(g, tramo, orugaLado, x, -0.1, 0);
    caja(g, caucho, 0.66, 7.6, 0.14, x, -0.1, 0.72);
    calco(g, texOruga(), 0.64, 7.6, x, -0.1, 0.865).material = orugaTop;
    for (let k = 0; k < 7; k++) {
      const y = 2.55 - k * 0.86;
      rueda(g, caucho, 0.34, 0.6, x, y, 0.42, 14);
      rueda(g, disco, 0.27, 0.64, x, y, 0.42, 12);
      rueda(g, metal, 0.09, 0.7, x, y, 0.42, 8);
    }
    rueda(g, metal, 0.38, 0.6, x, -3.6, 0.55, 12); // motriz
    rueda(g, caucho, 0.31, 0.6, x, 3.45, 0.5, 14); // tensora
    rueda(g, metal, 0.1, 0.66, x, 3.45, 0.5, 8);
    // Cara interna (no se ve a través del tren de rodaje).
    caja(g, oscuro, 0.1, 7.2, 0.7, s * 1.13, -0.1, 0.15);
  }
  // Faldones blindados con cantos redondeados y, en el tercio delantero, losetas reactivas en dos hileras; tornillería.
  for (const s of [-1, 1]) {
    bloque(g, polvo, 0.12, 7.4, 0.62, s * 1.86, -0.1, 0.42, 0.04);
    for (let k = 0; k < 7; k++) for (const z of [0.5, 0.78]) {
      caja(g, polvo, 0.14, 0.64, 0.24, s * 1.95, 2.95 - k * 0.7, z);
    }
    for (let k = 0; k < 12; k++) cilindro(g, metal, 0.03, 0.03, 0.02, s * 1.93, 2.9 - k * 0.55, 0.95, 6).rotation.y = Math.PI / 2;
  }
  // Casco: inferior en cuña, cubierta con glacis inclinado, faros con rejilla, escotilla del conductor con sus
  // episcopios y cubierta de motores con rejillas y tapas.
  losa(g, polvo, simetrica([[0, 3.95], [1.0, 3.95], [1.12, 3.4], [1.12, -3.8], [1.0, -4.0], [0, -4.0]]), 0.6, 0.8, 0.95);
  losa(g, verdeCasco, simetrica([[0, 3.2], [1.78, 3.2], [1.8, -3.95], [0, -3.95]]), 0.12, 1.36, 0.985);
  const glacis = bloque(g, verdeCasco, 2.25, 1.5, 0.3, 0, 3.4, 0.95, 0.06);
  glacis.rotation.x = -0.75;
  for (const s of [-1, 1]) {
    bloque(g, metal, 0.32, 0.22, 0.2, s * 0.85, 3.95, 1.05, 0.04);
    caja(g, cristal('#C9C6B4'), 0.22, 0.04, 0.12, s * 0.85, 4.07, 1.09);
    caja(g, oscuro, 0.06, 0.2, 0.12, s * 1.1, 3.9, 1.05);
  }
  cilindro(g, verdeOsc, 0.34, 0.32, 0.08, 0, 2.75, 1.47, 16);
  for (const d of [-0.22, 0, 0.22]) caja(g, cristal(), 0.14, 0.05, 0.06, d, 3.06, 1.47);
  for (let k = 0; k < 7; k++) caja(g, oscuro, 1.7, 0.16, 0.04, 0, -1.9 - k * 0.27, 1.49);
  for (const s of [-1, 1]) bloque(g, verdeCasco, 0.9, 1.6, 0.06, s * 0.92, -3.0, 1.49, 0.02);
  bloque(g, oscuro, 1.6, 0.2, 0.42, 0, -4.02, 0.92, 0.05); // escape trasero
  caja(g, pintura('#1A1B19', 0.95, 0), 1.3, 0.05, 0.25, 0, -4.13, 1.0);
  // Torre del M1: frente en cuña con el manto hundido entre las dos mejillas, costados casi verticales y el ajetreo
  // (bustle) largo detrás. Techo plano con la placa de las escotillas.
  losa(g, verde, simetrica([[0, 2.0], [0.5, 2.0], [0.78, 2.6], [1.62, 1.15], [1.7, -1.7], [1.52, -3.0], [0, -3.05]]), 0.82, 1.42, 0.93);
  bloque(g, verde, 2.2, 2.6, 0.06, 0, -0.5, 2.24, 0.02);
  // Lanzagranadas de humo en las mejillas y cajones a los costados de la torre.
  for (const s of [-1, 1]) {
    bloque(g, verdeOsc, 0.26, 1.8, 0.46, s * 1.8, -1.1, 1.55, 0.05);
    for (let k = 0; k < 6; k++) {
      const t = cana(g, metal, 0.07, 0.32, s * (1.0 + (k % 3) * 0.13), 1.55 + Math.floor(k / 3) * 0.12, 2.18 - Math.floor(k / 3) * 0.05, 8);
      t.rotation.x = 0.45;
      t.rotation.z = -s * 0.5;
    }
  }
  // Visor del tirador («caseta» con dos cristales, a la derecha) y CITV del jefe (tambor giratorio con su ventana).
  bloque(g, verdeOsc, 0.7, 0.85, 0.42, 0.95, 1.35, 2.22, 0.06);
  caja(g, cristal('#1C2833'), 0.25, 0.06, 0.2, 0.83, 1.78, 2.34);
  caja(g, cristal('#1C2833'), 0.2, 0.06, 0.2, 1.12, 1.78, 2.34);
  cilindro(g, verdeOsc, 0.26, 0.25, 0.5, -0.55, 0.35, 2.22, 16);
  bloque(g, verdeOsc, 0.4, 0.35, 0.28, -0.55, 0.42, 2.72, 0.05);
  caja(g, cristal('#1C2833'), 0.28, 0.06, 0.16, -0.55, 0.6, 2.78);
  // Escotillas del jefe y del cargador; estación de armas remota (con su cámara) y ametralladora del cargador con
  // su escudo.
  cilindro(g, verdeOsc, 0.4, 0.36, 0.22, 0.75, -0.6, 2.24, 16);
  cilindro(g, verdeOsc, 0.34, 0.32, 0.12, -0.7, -0.25, 2.24, 16);
  bloque(g, verdeOsc, 0.55, 0.62, 0.34, 0.75, -0.55, 2.46, 0.05);
  bloque(g, oscuro, 0.18, 0.25, 0.2, 1.02, -0.4, 2.62, 0.03);
  cana(g, oscuro, 0.045, 0.75, 0.62, -0.25, 2.66, 8);
  bloque(g, verdeOsc, 0.55, 0.06, 0.32, -0.7, 0.05, 2.36, 0.02);
  cana(g, oscuro, 0.035, 0.55, -0.7, -0.05, 2.5, 8);
  // Cesta trasera: suelo, barandillas, postes y la carga (lonas, mochilas y cajas de munición).
  caja(g, oscuro, 2.8, 1.0, 0.06, 0, -3.5, 1.5);
  for (const [w, l, x, y] of [[2.8, 0.05, 0, -4.0], [0.05, 1.0, 1.4, -3.5], [0.05, 1.0, -1.4, -3.5]] as const) {
    fina(caja(g, oscuro, w, l, 0.05, x, y, 1.88));
  }
  for (const x of [-1.4, -0.47, 0.47, 1.4]) fina(caja(g, oscuro, 0.045, 0.045, 0.38, x, -4.0, 1.5));
  esfera(g, pintura('#6F6A4F', 0.95, 0), 0.32, -0.75, -3.45, 1.76, 1.5, 1.2, 0.75, 12);
  esfera(g, pintura('#5F6247', 0.95, 0), 0.28, 0.1, -3.55, 1.72, 1.3, 1.1, 0.75, 12);
  bloque(g, pintura('#4F5338', 0.8, 0.1), 0.6, 0.45, 0.32, 0.85, -3.45, 1.56, 0.04);
  bloque(g, pintura('#4F5338', 0.8, 0.1), 0.45, 0.4, 0.26, 0.85, -3.45, 1.88, 0.04);
  // Antenas en las esquinas traseras de la torre (con su base).
  for (const s of [-1, 1]) {
    cilindro(g, metal, 0.08, 0.08, 0.15, s * 1.2, -2.55, 2.24, 8);
    fina(cilindro(g, pintura('#2B2D28', 0.6, 0.3), 0.022, 0.01, 2.4, s * 1.2, -2.55, 2.38, 4));
  }
  // Cañón de 120 mm: manto blindado en el hueco de la cuña, tubo con funda térmica en tramos, evacuador de humos
  // (el abultamiento a media caña), sensor de referencia sobre la boca y la boca.
  bloque(g, verdeOsc, 0.95, 0.75, 0.62, 0, 2.15, 1.5, 0.08);
  revolucion(g, metal, [[2.5, 0.2], [3.1, 0.18], [3.15, 0.13], [3.2, 0.135], [4.0, 0.135], [4.05, 0.125], [4.6, 0.125],
    [4.75, 0.19], [5.4, 0.19], [5.55, 0.12], [6.35, 0.118], [6.4, 0.108], [7.3, 0.104], [7.35, 0.098], [7.95, 0.098],
    [8.0, 0.13], [8.12, 0.13], [8.14, 0.07]], 16, 0, 1.82);
  bloque(g, oscuro, 0.14, 0.22, 0.12, 0, 7.75, 1.93, 0.03);
  // Bandera pequeña en la antena de babor: el bando se lee sin que el trapo domine la pieza.
  bandera(g, bando, -1.2, -2.55, 2.4, 0.85);
  return normalizar(g, 10.2, {manga: 0.19});
};

// ── Aire ───────────────────────────────────────────────────────────────────────────

/**
 * Fuselaje por secciones (loft): en cada estación y, una sección con aristas de sigilo (chine): costado superior
 * redondeado hasta el lomo, vientre casi plano y, entre ambos, la arista viva a la altura zc donde se juntan. Las
 * normales se suavizan salvo en esa arista (toCreasedNormals), que corre del morro a las alas como en el F-35.
 * Estaciones: [y, media anchura en la arista, zc, z del lomo, z del vientre]. uv en metros (para los paneles).
 * `hombro` y `lomo`: forma del costado superior (exponentes; menores = hombros más llenos y lomo más plano).
 */
const geoLoft = (estaciones: [number, number, number, number, number][], pasos = 9, hombro = 0.75, lomo = 0.9) => {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  // Perfil de media sección (estribor) de abajo (centro del vientre) arriba (centro del lomo); se refleja a babor.
  const media = (w: number, zc: number, zt: number, zb: number): [number, number][] => {
    const p: [number, number][] = [];
    for (let i = 0; i <= pasos; i++) { // vientre: casi plano, sube a la arista
      const t = (i / pasos) * (Math.PI / 2);
      p.push([w * Math.pow(Math.sin(t), 0.45), zb + (zc - zb) * (1 - Math.cos(t)) ** 1.6]);
    }
    for (let i = 1; i <= pasos; i++) { // costado y lomo: redondeado
      const t = (i / pasos) * (Math.PI / 2);
      p.push([w * Math.pow(Math.cos(t), hombro), zc + (zt - zc) * Math.pow(Math.sin(t), lomo)]);
    }
    return p;
  };
  const filas = estaciones.map(([y, w, zc, zt, zb]) => {
    const m = media(w, zc, zt, zb);
    const anillo = [...m.map(([x, z]) => [x, z]), ...m.slice(1, -1).reverse().map(([x, z]) => [-x, z])];
    return {y, anillo};
  });
  const n = filas[0].anillo.length;
  filas.forEach(({y, anillo}) => {
    let arco = 0;
    anillo.forEach(([x, z], i) => {
      if (i) arco += Math.hypot(x - anillo[i - 1][0], z - anillo[i - 1][1]);
      pos.push(x, y, z);
      uv.push(arco, y);
    });
  });
  for (let f = 0; f < filas.length - 1; f++) {
    for (let i = 0; i < n; i++) {
      const a = f * n + i;
      const b = f * n + ((i + 1) % n);
      const c = (f + 1) * n + i;
      const d = (f + 1) * n + ((i + 1) % n);
      idx.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return toCreasedNormals(geo, 0.6);
};

/**
 * Pintura de baja observabilidad (FS 36170 aprox.): paneles un punto más claros u oscuros, juntas finas, bordes de
 * puertas en diente de sierra, remaches y algún retoque del recubrimiento (multiplica el gris). uv en metros.
 */
const texSigilo = () => lienzo('sigilo', 512, 512, (c, w, h) => {
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, w, h);
  const r = azar(35);
  // Paneles de recubrimiento de distinto tono (los retoques del RAM se ven a simple vista en las fotos).
  for (let i = 0; i < 22; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.06)';
    c.fillRect(r() * w, r() * h, 30 + r() * 110, 20 + r() * 90);
  }
  // Juntas rectas.
  c.strokeStyle = 'rgba(30,34,38,0.28)';
  c.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    const x = r() * w;
    const y = r() * h;
    c.beginPath();
    c.moveTo(x, y);
    if (r() < 0.5) c.lineTo(x + 40 + r() * 140, y);
    else c.lineTo(x, y + 40 + r() * 140);
    c.stroke();
  }
  // Puertas y tapas con bordes en diente de sierra.
  for (let i = 0; i < 7; i++) {
    const x = r() * (w - 90);
    const y = r() * (h - 70);
    const a = 40 + r() * 50;
    const b = 26 + r() * 40;
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k <= 6; k++) c.lineTo(x + (a * k) / 6, y + (k % 2 ? 6 : 0));
    c.lineTo(x + a, y + b);
    for (let k = 6; k >= 0; k--) c.lineTo(x + (a * k) / 6, y + b + (k % 2 ? 6 : 0));
    c.closePath();
    c.fillStyle = 'rgba(0,0,0,0.05)';
    c.fill();
    c.stroke();
  }
  // Remaches en hileras.
  c.fillStyle = 'rgba(30,34,38,0.22)';
  for (let i = 0; i < 18; i++) {
    const x = r() * w;
    const y = r() * h;
    const hor = r() < 0.5;
    for (let k = 0; k < 14; k++) c.fillRect(hor ? x + k * 5 : x, hor ? y : y + k * 5, 1.2, 1.2);
  }
  // Grano fino.
  for (let i = 0; i < 2500; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.025)' : 'rgba(255,255,255,0.03)';
    c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}, true);

/** Pintura gris de baja observabilidad con su textura (uv en metros; `escala` = metros por repetición). */
const sigilo = (color: string, escala = 4, rugosidad = 0.52) => {
  const k = `sig|${color}|${escala}|${rugosidad}`;
  let m = cache.get(k);
  if (!m) {
    const t = texSigilo().clone();
    t.repeat.set(1 / escala, 1 / escala);
    m = new THREE.MeshStandardMaterial({color, map: t, roughness: rugosidad, metalness: 0.14, vertexColors: true});
    cache.set(k, m);
  }
  return m;
};

/** Raya fina (junta, costura de un mando) de (x0, y0) a (x1, y1) a la altura z. */
const raya = (g: THREE.Object3D, mat: THREE.Material, x0: number, y0: number, x1: number, y1: number, z: number, ancho = 0.035) => {
  const l = Math.hypot(x1 - x0, y1 - y0);
  const o = fina(caja(g, mat, ancho, l, 0.012, (x0 + x1) / 2, (y0 + y1) / 2, z));
  o.rotation.z = Math.atan2(-(x1 - x0), y1 - y0);
  return o;
};

/** Distintivo de baja visibilidad: escarapela gris oscuro con estrella, plano sobre una superficie. */
const distintivo = (g: THREE.Object3D, r: number, x: number, y: number, z: number, giro: [number, number, number] = [0, 0, 0]) => {
  const tex = lienzo('escarapela-lv', 128, 128, (c, w) => {
    c.clearRect(0, 0, w, w);
    c.strokeStyle = 'rgba(52,56,60,0.75)';
    c.lineWidth = 6;
    c.beginPath();
    c.arc(w / 2, w / 2, w * 0.3, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = 'rgba(52,56,60,0.75)';
    c.fillRect(w * 0.06, w * 0.44, w * 0.88, w * 0.12);
    c.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const rr = k % 2 ? w * 0.11 : w * 0.27;
      c.lineTo(w / 2 + Math.cos(a) * rr, w / 2 + Math.sin(a) * rr);
    }
    c.closePath();
    c.fill();
  });
  let m = cache.get('escarapela-lv');
  if (!m) {
    m = new THREE.MeshStandardMaterial({map: tex, transparent: true, alphaTest: 0.2, roughness: 0.55, metalness: 0.3,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2});
    cache.set('escarapela-lv', m);
  }
  const o = fina(poner(g, memo(`escarapela${r}`, () => new THREE.PlaneGeometry(r * 2, r * 2)), m, x, y, z));
  o.rotation.set(...giro);
  return o;
};

/**
 * Caza furtivo (proporciones de un F-35A): 15,7 m de largo, 10,7 m de envergadura. Fuselaje ancho de sigilo con la
 * arista (chine) del morro a las alas, tomas DSI con su joroba y labio en cuña, ala trapezoidal (flecha de 35° en el
 * borde de ataque, de salida algo invertida) con las costuras de flaperones y alerones, estabilizadores trapezoidales
 * enteros móviles, dos derivas inclinadas 20° hacia fuera, cabina de burbuja sin marco delantero con tinte ámbar, el
 * arco tras el piloto y el asiento a la vista, tobera con bordes en diente de sierra, sensor EOTS bajo el morro,
 * sondas, luces y distintivos de baja visibilidad.
 */
const caza = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  const gris = sigilo('#6E7378', 4);
  const grisAla = sigilo('#767B80', 3);
  const borde = pintura('#4E5358', 0.6, 0.3); // tratamiento RAM de los bordes, más oscuro
  const junta = pintura('#3E4246', 0.7, 0.2);
  // Fuselaje: [y, media anchura en la arista, z arista, z lomo, z vientre].
  poner(g, memo('f35-fuselaje', () => geoLoft([
    [7.85, 0.02, -0.08, -0.06, -0.1],
    [7.45, 0.2, -0.12, 0.02, -0.26],
    [6.8, 0.4, -0.14, 0.2, -0.46],
    [5.9, 0.58, -0.14, 0.38, -0.62],
    [4.9, 0.74, -0.12, 0.52, -0.72],
    [3.9, 0.86, -0.1, 0.62, -0.8],
    [3.0, 0.98, -0.06, 0.74, -0.86],
    [2.75, 1.5, -0.03, 0.82, -0.88],
    [2.0, 1.72, 0.0, 0.92, -0.9],
    [0.5, 1.95, 0.04, 0.96, -0.88],
    [-1.5, 2.05, 0.05, 0.9, -0.84],
    [-3.5, 1.95, 0.05, 0.78, -0.76],
    [-5.2, 1.55, 0.04, 0.66, -0.66],
    [-6.4, 1.05, 0.02, 0.58, -0.58],
    [-7.25, 0.74, 0.0, 0.5, -0.5],
  ], 10, 0.4, 1.5)), gris);
  // Tomas DSI: la boca en cuña (labio claro, interior negro) en el escalón del costado y la joroba de desvío del
  // flujo justo delante, pegada al fuselaje.
  for (const s of [-1, 1]) {
    // Boca en cuña ajustada a la sección del escalón (y ≈ 2,9): de la pared del fuselaje a la arista.
    const CUNA: [number, number][] = [[0, -0.5], [0.25, -0.46], [0.46, 0.0], [0.22, 0.46], [0, 0.46]];
    const boca = poner(g, memo('f35-boca', () => {
      const geo = new THREE.ShapeGeometry(new THREE.Shape(CUNA.map(([a, b]) => new THREE.Vector2(a, b)))).rotateX(Math.PI / 2);
      geo.scale(1, 1, 1);
      return geo;
    }), pintura('#0E1012', 0.95, 0), s * 1.0, 2.9, 0.0);
    boca.scale.x = s;
    (boca.material as THREE.Material).side = THREE.DoubleSide;
    const labio = poner(g, memo('f35-labio', () => {
      const pts = CUNA.slice(1).map(([a, b]) => new THREE.Vector3(a, 0, b));
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 24, 0.03, 5, false);
    }), borde, s * 1.0, 2.91, 0.0);
    labio.scale.x = s;
    esfera(g, gris, 0.42, s * 0.98, 3.12, 0.02, 0.28, 0.85, 0.75, 14); // joroba DSI, embutida en la pared
  }
  // Ala trapezoidal con borde de ataque más oscuro, costuras de flaperón (interior) y alerón (exterior).
  ala(g, grisAla, simetrica([[1.6, 1.6], [5.35, -1.15], [5.35, -2.55], [1.6, -3.9]]), 0.17, 0.04);
  for (const s of [-1, 1]) {
    raya(g, borde, s * 1.7, 1.5, s * 5.3, -1.13, 0.13, 0.09);
    raya(g, junta, s * 1.9, -3.1, s * 3.6, -2.55, 0.125);
    raya(g, junta, s * 3.7, -2.5, s * 5.2, -2.05, 0.125);
    raya(g, junta, s * 3.65, -2.55, s * 3.62, -3.25, 0.125);
    raya(g, junta, s * 2.2, 0.6, s * 4.4, -0.8, 0.125, 0.025);
  }
  // Estabilizadores horizontales enteros móviles (flecha de 33°), a la altura de la arista.
  ala(g, grisAla, simetrica([[1.0, -5.55], [3.4, -7.1], [3.4, -7.95], [1.0, -7.9]]), 0.1, 0.04);
  for (const s of [-1, 1]) raya(g, borde, s * 1.05, -5.6, s * 3.38, -7.08, 0.1, 0.07);
  // Derivas: trapecios inclinados 20° hacia fuera sobre el lomo trasero.
  const deriva = memo('f35-deriva', () => geoPerfil([[0, -4.25], [2.05, -5.85], [2.05, -6.85], [0, -6.95]], 0.12).rotateY(-Math.PI / 2));
  for (const s of [-1, 1]) {
    const d = poner(g, deriva, sigilo('#83888D', 3), s * 0.95, 0, 0.5);
    d.rotation.y = s * 0.35;
    // Destello de cola del bando: pequeño, en la cara exterior (el bando se lee sin manchar la pieza).
    const flash = caja(g, pintura(bando, 0.85, 0), 0.02, 0.45, 0.22, s * (0.95 + 1.35 * Math.sin(0.35) + 0.07), -6.35, 0.5 + 1.35 * Math.cos(0.35));
    flash.rotation.y = s * 0.35;
    flash.geometry.userData.sinAO = true;
  }
  // Cabina: burbuja de una pieza con tinte ámbar (translúcida: se ve el asiento), arco tras el piloto y el asiento.
  const vidrio = new THREE.MeshStandardMaterial({color: '#6B5524', roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.62,
    vertexColors: true, envMapIntensity: 1.6});
  cache.set('f35-vidrio', vidrio);
  poner(g, memo('f35-burbuja', () => new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2)
    .scale(0.5, 1.55, 0.55)), vidrio, 0, 4.25, 0.6);
  caja(g, pintura('#2A2D30', 0.8, 0.1), 0.42, 0.5, 0.18, 0, 3.75, 0.6); // asiento
  bloque(g, pintura('#2A2D30', 0.8, 0.1), 0.34, 0.2, 0.62, 0, 3.55, 0.6, 0.05); // respaldo y reposacabezas
  poner(g, memo('f35-arco', () => new THREE.TorusGeometry(0.47, 0.04, 6, 20, Math.PI).rotateX(Math.PI / 2).scale(1, 1, 1.05)),
    borde, 0, 3.4, 0.62);
  // Morro: sensor EOTS (ventana facetada bajo el morro), sondas de ángulo de ataque y luz de aterrizaje.
  tronco(g, cristal('#202A33'), 0.34, 0.5, 0.16, 0, 5.85, -0.72, 0.6, 0.55, 0.06).rotation.x = Math.PI;
  for (const s of [-1, 1]) fina(cana(g, junta, 0.015, 0.22, s * 0.42, 6.55, -0.08, 5)).rotation.z = -s * 0.5;
  // Compuertas de la bodega de armas en el vientre (costuras) y luces de formación en los costados.
  for (const s of [-1, 1]) {
    raya(g, junta, s * 0.55, 1.6, s * 0.55, -2.6, -0.83, 0.03);
    raya(g, junta, s * 1.35, 1.6, s * 1.35, -2.6, -0.8, 0.03);
    raya(g, luz('#9CF2B4'), s * 1.97, -0.6, s * 1.9, -2.0, 0.07, 0.04);
  }
  // Tobera: anillo de pétalos con el borde en diente de sierra, interior cerámico oscuro y un resplandor tenue.
  const petalos = pintura('#45484B', 0.38, 0.75, true) as THREE.MeshStandardMaterial;
  petalos.side = THREE.DoubleSide;
  poner(g, memo('f35-tobera', () => {
    const N = 24;
    const pos: number[] = [];
    for (let i = 0; i < N; i++) {
      for (const k of [i, i + 1]) {
        const a = (k / N) * Math.PI * 2;
        const yb = k % 2 ? -7.98 : -7.78;
        pos.push(Math.cos(a) * 0.72, -7.2, Math.sin(a) * 0.72, Math.cos(a) * 0.58, yb, Math.sin(a) * 0.58);
      }
    }
    const idx: number[] = [];
    for (let i = 0; i < N; i++) {
      const b = i * 4;
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }), petalos);
  revolucion(g, pintura('#1C1D1E', 0.9, 0.1), [[-7.95, 0.57], [-7.4, 0.6]], 18);
  poner(g, memo('boca-tobera', () => new THREE.CircleGeometry(0.5, 18).rotateX(Math.PI / 2)), luz('#8E4A28'), 0, -7.55, 0);
  llama(g, [[-8.9, 0], [-8.4, 0.2], [-7.9, 0.4]], '#5A2810');
  // Luces de punta de ala y distintivos de baja visibilidad (ala de estribor arriba, costado del morro).
  foco(g, ROJO_NAV, 0.08, -5.3, -1.9, 0.08);
  foco(g, VERDE_NAV, 0.08, 5.3, -1.9, 0.08);
  distintivo(g, 0.45, 4.2, -1.6, 0.135);
  return normalizar(g, 15.7);
};

/**
 * Dron MQ-9 Reaper: 11 m de largo y 20 m de envergadura. Fuselaje por secciones con el morro abultado de la antena
 * de satélite, bola de sensores MTS-B bajo el morro, ala recta de gran alargamiento con su perfil, cola en V invertida
 * hacia arriba y aleta ventral, toma de aire NACA y escape del turbohélice, hélice de tres palas, antenas en el lomo
 * y cuatro Hellfire bajo las alas.
 */
const mq9 = () => {
  const g = new THREE.Group();
  const cuerpo = fuselaje('#A7ADB2', [0.55, 0.55], 0.55, 0.18);
  const gris = fuselaje('#A7ADB2', [0.3, 0.3], 0.55, 0.18);
  const oscuro = pintura('#3A3E42', 0.5, 0.3);
  poner(g, memo('mq9-fuselaje', () => geoLoft([
    [5.6, 0.04, 0.1, 0.12, 0.08],
    [5.3, 0.38, 0.1, 0.55, -0.3],
    [4.6, 0.55, 0.1, 0.85, -0.45],
    [3.6, 0.6, 0.05, 0.92, -0.5],
    [2.4, 0.55, 0.0, 0.7, -0.52],
    [0.5, 0.56, 0.0, 0.62, -0.55],
    [-1.5, 0.52, 0.0, 0.58, -0.5],
    [-3.3, 0.4, 0.0, 0.48, -0.38],
    [-4.7, 0.28, 0.0, 0.34, -0.26],
    [-5.3, 0.2, 0.0, 0.24, -0.2],
  ], 9, 0.6, 1.1)), cuerpo);
  // Bola de sensores bajo el morro: horquilla, carcasa clara y las ventanas de las cámaras.
  cilindro(g, oscuro, 0.14, 0.14, 0.22, 0, 4.35, -0.66, 10);
  esfera(g, pintura('#8E959B', 0.45, 0.25), 0.36, 0, 4.35, -0.88, 1, 1, 1, 18);
  esfera(g, cristal(), 0.13, 0.08, 4.62, -0.9, 1, 0.55, 1, 12);
  esfera(g, cristal(), 0.08, -0.12, 4.64, -0.84, 1, 0.55, 1, 10);
  // Ala recta (perfil biselado), con el alerón y el flap marcados y la luz de punta.
  ala(g, gris, simetrica([[0.5, 1.25], [10, 0.75], [10, 0.05], [0.5, -0.3]]), 0.2, 0.3);
  const junta = pintura('#6B7076', 0.6, 0.2);
  for (const s of [-1, 1]) {
    raya(g, junta, s * 1.2, -0.1, s * 5.6, 0.12, 0.41, 0.025);
    raya(g, junta, s * 5.7, 0.13, s * 9.8, 0.15, 0.41, 0.025);
  }
  // Soportes subalares con dos Hellfire por ala.
  for (const s of [-1, 1]) for (const x of [3.0, 4.8]) {
    bloque(g, gris, 0.12, 0.8, 0.28, s * x, 0.55, 0.0, 0.03);
    hellfire(g, s * x, 0.4, -0.12, 1.63);
  }
  // Toma NACA y escape del motor en el lomo trasero; antenas de pala.
  caja(g, pintura('#1A1C1E', 0.9, 0), 0.32, 0.6, 0.04, 0, -1.6, 0.6).rotation.x = 0.08;
  for (const s of [-1, 1]) cilindro(g, oscuro, 0.1, 0.12, 0.25, s * 0.3, -3.9, 0.3, 10).rotation.x = -1.2;
  for (const [y, h] of [[1.4, 0.35], [-0.6, 0.28], [-2.6, 0.25]]) {
    aletaVertical(g, pintura('#2F3336', 0.6, 0.2), [[0, y], [h, y - 0.18], [h, y - 0.3], [0, y - 0.32]], 0.03, 0, 0.6);
  }
  // Cola en V invertida (hacia arriba) y aleta ventral con su patín.
  for (const s of [-1, 1]) {
    const v = aletaVertical(g, gris, [[0, -3.7], [2.6, -4.6], [2.6, -5.15], [0, -5.05]], 0.12, s * 0.12, 0.2, s * 0.8);
    v.rotation.y = -Math.PI / 2 + s * 0.8;
  }
  aletaVertical(g, gris, [[0, -3.8], [-1.25, -4.55], [-1.25, -5.0], [0, -5.05]], 0.12, 0, -0.15);
  // Buje, tres palas y el disco tenue de la hélice propulsora.
  revolucion(g, oscuro, [[-5.75, 0], [-5.6, 0.16], [-5.3, 0.22]], 14);
  const pala = memo('mq9-pala', () => geoPerfil([[0.15, 0.1], [1.35, 0.07], [1.4, 0], [1.35, -0.12], [0.15, -0.12]], 0.05).rotateX(Math.PI / 2));
  for (let k = 0; k < 3; k++) {
    const p = fina(poner(g, pala, pintura('#2A2C2E', 0.5, 0.3), 0, -5.58, 0));
    p.rotation.y = (k * Math.PI * 2) / 3 + 0.3;
  }
  discoGiro(g, 1.4, 0, -5.6, 0, 'y', 0.45);
  foco(g, ROJO_NAV, 0.1, -10, 0.4, 0.3);
  foco(g, VERDE_NAV, 0.1, 10, 0.4, 0.3);
  foco(g, '#FF5A4A', 0.08, 0, -2.2, 0.6);
  return normalizar(g, 11);
};

/** Shahed-136: 3,5 m de largo, ala en delta de 2,5 m con aletas verticales en las puntas y hélice propulsora. */
const shahed = () => {
  const g = new THREE.Group();
  // Gris pardo mate de fibra de vidrio (el crema de antes, con el tone mapping, salía casi blanco).
  const m = fuselaje('#9A968A', [3, 2], 0.78, 0.04);
  const ala1 = fuselaje('#9A968A', [0.45, 0.45], 0.78, 0.04);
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
  const blanco = fuselaje('#D2D4CF', [0.8, 1.2], 0.42, 0.2);
  revolucion(g, blanco, [[-3, 0.3], [2, 0.3], [2.5, 0.27], [2.85, 0.19], [3.15, 0.09], [3.25, 0.03]], 28);
  // Toma de aire ventral del turborreactor (retráctil, desplegada) y la ranura de las alas.
  bloque(g, pintura('#A9ADB0', 0.5, 0.25), 0.24, 0.7, 0.16, 0, -1.6, -0.42, 0.04);
  caja(g, pintura('#121314', 0.9, 0), 0.18, 0.04, 0.1, 0, -1.25, -0.4);
  caja(g, pintura('#8F9497', 0.6, 0.2), 0.62, 0.9, 0.02, 0, 0.6, -0.31);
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
 * Misil Hellfire (o similar) a lo largo de la proa: cuerpo con la ojiva del buscador, alas en cruz a media caña,
 * aletas de cola y la franja de la cabeza de guerra. `l` = largo (1,63 m el real).
 */
const hellfire = (g: THREE.Object3D, x: number, y: number, z: number, l = 1.63) => {
  const r = l * 0.055;
  const cuerpo = pintura('#5C6150', 0.6, 0.15);
  revolucion(g, cuerpo, [[-l / 2, r * 0.9], [-l / 2 + 0.02, r], [l / 2 - l * 0.12, r], [l / 2 - 0.02, r * 0.55], [l / 2, 0]], 10, x, z)
    .translateY(y);
  revolucion(g, pintura('#B9A35A', 0.6, 0.1), [[l * 0.1, r * 1.02], [l * 0.16, r * 1.02]], 10, x, z).translateY(y);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + Math.PI / 4;
    for (const [y0, cuerda, alto] of [[l * 0.08, l * 0.12, r * 1.4], [-l / 2 + 0.04, l * 0.1, r * 1.5]]) {
      const f = caja(g, cuerpo, 0.008, cuerda, alto, x + Math.cos(a) * r * 0.8, y + y0, z + Math.sin(a) * r * 0.8 - alto / 2);
      f.rotation.y = -a + Math.PI / 2;
    }
  }
};

/**
 * Helicóptero de ataque (proporciones de un AH-64E): fuselaje estrecho de costados planos (por secciones), cabina en
 * tándem escalonada (tirador delante y abajo, piloto detrás y arriba) con cristales planos y montantes, torreta de
 * sensores TADS/PNVS en el morro, cañón de 30 mm bajo la barbilla, góndolas de motor con escapes de supresión IR,
 * alas cortas con lanzacohetes y cuatro Hellfire por ala, rotor de cuatro palas con el radar Longbow encima, botalón,
 * deriva con el rotor de cola en tijera y estabilizador, tren fijo con rueda de cola.
 */
const helicoptero = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  const verde = fuselaje('#4D5442', [0.45, 0.45], 0.7, 0.12);
  const verdeOsc = pintura('#3C4234', 0.75, 0.1);
  const metal = pintura('#2E3032', 0.55, 0.35);
  const marco = pintura('#353A2E', 0.7, 0.1);
  // Fuselaje: [y, media anchura, z de la arista, z del lomo, z del vientre]; costados casi planos y lomo llano.
  poner(g, memo('apache-fuselaje', () => geoLoft([
    [5.0, 0.1, -0.15, 0.0, -0.3],
    [4.5, 0.42, -0.1, 0.42, -0.58],
    [3.4, 0.52, 0.0, 0.62, -0.78],
    [2.5, 0.56, 0.05, 0.95, -0.85],
    [1.2, 0.6, 0.1, 1.15, -0.9],
    [-0.3, 0.68, 0.1, 1.2, -0.92],
    [-1.8, 0.66, 0.15, 1.1, -0.8],
    [-2.9, 0.42, 0.25, 0.85, -0.42],
    [-4.4, 0.24, 0.3, 0.62, -0.08],
    [-8.4, 0.17, 0.35, 0.56, 0.12],
  ], 8, 0.22, 2.2)), verde);
  // Cabinas escalonadas: cristales planos (cara frontal inclinada, costados) y montantes oscuros.
  const vidrio = cristal('#33434F');
  tronco(g, vidrio, 0.98, 1.4, 0.42, 0, 3.45, 0.58, 0.66, 0.6, -0.12);
  tronco(g, vidrio, 1.04, 1.5, 0.48, 0, 1.95, 1.08, 0.68, 0.62, -0.1);
  for (const [y, z, h] of [[3.45, 0.58, 0.42], [1.95, 1.08, 0.48]]) {
    caja(g, marco, 1.06, 0.06, 0.06, 0, y - 0.62, z + h - 0.02);
    for (const s of [-1, 1]) caja(g, marco, 0.05, 0.05, h, s * 0.36, y + 0.1, z);
  }
  bloque(g, verde, 1.2, 1.3, 0.35, 0, 0.6, 1.15, 0.12); // carenado tras la cabina del piloto
  // Torreta TADS/PNVS: tambor con sus dos «orejas» de ventanas y el sensor de pilotaje encima.
  cilindro(g, verdeOsc, 0.38, 0.38, 0.62, 0, 5.05, -0.55, 16);
  for (const s of [-1, 1]) {
    bloque(g, verdeOsc, 0.2, 0.5, 0.42, s * 0.46, 5.05, -0.5, 0.05);
    caja(g, cristal('#202A33'), 0.04, 0.3, 0.24, s * 0.57, 5.12, -0.42);
  }
  caja(g, cristal('#202A33'), 0.32, 0.06, 0.22, 0, 5.43, -0.45);
  esfera(g, verdeOsc, 0.17, 0, 4.85, 0.16, 1, 1, 0.9, 12);
  caja(g, cristal('#202A33'), 0.14, 0.05, 0.1, 0, 5.0, 0.13);
  // Cañón M230 bajo la barbilla, en su torreta.
  cilindro(g, metal, 0.24, 0.22, 0.3, 0, 2.7, -1.22, 12);
  revolucion(g, metal, [[2.6, 0.08], [3.9, 0.06], [4.0, 0.075], [4.1, 0.075]], 10, 0, -1.08);
  // Góndolas de los motores con la toma delante y los escapes de supresión IR hacia fuera.
  for (const s of [-1, 1]) {
    revolucion(g, verde, [[-2.6, 0.18], [-2.2, 0.36], [-0.6, 0.4], [0.2, 0.36], [0.35, 0.3]], 16, s * 0.98, 1.05);
    revolucion(g, pintura('#121314', 0.9, 0), [[0.34, 0.24], [0.36, 0.0]], 12, s * 0.98, 1.05);
    const esc = bloque(g, verdeOsc, 0.42, 0.7, 0.32, s * 1.2, -2.35, 0.95, 0.08);
    esc.rotation.z = s * 0.35;
    caja(g, pintura('#151617', 0.9, 0), 0.04, 0.5, 0.2, s * 1.42, -2.4, 1.0).rotation.z = s * 0.35;
  }
  // Mástil, cabeza del rotor y el radar Longbow (cúpula aplanada) encima.
  cilindro(g, metal, 0.2, 0.18, 1.3, 0, -0.3, 1.2, 12);
  cilindro(g, verdeOsc, 0.36, 0.3, 0.3, 0, -0.3, 2.4, 12);
  esfera(g, verdeOsc, 0.55, 0, -0.3, 3.3, 1, 1, 0.5, 18);
  cilindro(g, verdeOsc, 0.14, 0.14, 0.5, 0, -0.3, 2.7, 8);
  // Rotor principal: cuatro palas de verdad (cuerda 0,53 m y punta en flecha) y un disco tenue del giro.
  const pala = memo('apache-pala', () => geoPerfil([[0.45, 0.27], [7.0, 0.27], [7.3, 0.08], [7.3, -0.26], [0.45, -0.26]], 0.08));
  const palas = pintura('#232527', 0.6, 0.2);
  for (let k = 0; k < 4; k++) {
    const p = fina(poner(g, pala, palas, 0, -0.3, 2.62));
    p.rotation.set(0, 0.04, (k * Math.PI) / 2 + 0.35);
    caja(g, metal, 0.6, 0.2, 0.12, 0, -0.3, 2.55).rotation.z = (k * Math.PI) / 2 + 0.35;
  }
  discoGiro(g, 7.3, 0, -0.3, 2.6, 'z', 0.45);
  // Alas cortas con dos soportes: lanzacohetes de 19 tubos dentro y cuatro Hellfire fuera.
  ala(g, verde, simetrica([[0.62, 0.45], [2.45, 0.3], [2.45, -0.4], [0.62, -0.62]]), 0.14, 0.32);
  for (const s of [-1, 1]) {
    bloque(g, verdeOsc, 0.14, 0.7, 0.36, s * 1.45, 0, -0.08, 0.04);
    revolucion(g, verdeOsc, [[-0.85, 0.3], [-0.75, 0.33], [0.6, 0.33], [0.82, 0.24], [0.9, 0.2]], 14, s * 1.45, -0.35);
    poner(g, memo('boca-cohetes', () => new THREE.CircleGeometry(0.2, 12).rotateX(-Math.PI / 2)), pintura('#151617', 0.9, 0),
      s * 1.45, 0.905, -0.35);
    bloque(g, verdeOsc, 0.14, 0.7, 0.3, s * 2.3, 0, -0.02, 0.04);
    caja(g, verdeOsc, 0.5, 0.9, 0.06, s * 2.3, -0.05, -0.08);
    for (const dx of [-0.14, 0.14]) for (const dz of [-0.24, -0.5]) hellfire(g, s * 2.3 + dx, 0.0, dz);
  }
  // Tren fijo: patas con brazo, ruedas delanteras y rueda de cola.
  for (const s of [-1, 1]) {
    const pata = bloque(g, metal, 0.1, 0.12, 0.85, s * 0.78, 2.25, -1.25, 0.03);
    pata.rotation.y = -s * 0.55;
    rueda(g, goma(), 0.3, 0.18, s * 1.02, 2.2, -1.38, 16);
    rueda(g, metal, 0.14, 0.2, s * 1.02, 2.2, -1.38, 10);
  }
  caja(g, metal, 0.06, 0.4, 0.06, 0, -7.4, -0.05).rotation.x = 0.6;
  rueda(g, goma(), 0.16, 0.1, 0, -7.6, -0.2, 12);
  // Deriva con el rotor de cola (cuatro palas en tijera) a babor, estabilizador abajo y la luz de cola.
  aletaVertical(g, verde, [[0, -7.6], [1.9, -8.55], [1.9, -9.05], [0, -8.75]], 0.16, 0, 0.45);
  ala(g, verde, simetrica([[0.1, -8.1], [1.6, -8.25], [1.6, -8.75], [0.1, -8.75]]), 0.08, 0.5);
  cilindro(g, metal, 0.1, 0.1, 0.3, -0.28, -8.85, 1.95, 8).rotation.y = Math.PI / 2;
  const palaCola = memo('apache-pala-cola', () => geoPerfil([[0.1, 0.12], [1.4, 0.12], [1.4, -0.12], [0.1, -0.12]], 0.05).rotateY(Math.PI / 2));
  for (const a of [0.5, 0.5 + Math.PI, 1.5, 1.5 + Math.PI]) {
    const p = fina(poner(g, palaCola, palas, -0.36, -8.85, 2.0));
    p.rotation.x = a;
  }
  discoGiro(g, 1.4, -0.36, -8.85, 2.0, 'x', 0.5);
  foco(g, ROJO_NAV, 0.08, -2.45, -0.1, 0.32);
  foco(g, VERDE_NAV, 0.08, 2.45, -0.1, 0.32);
  foco(g, '#FF5A4A', 0.1, 0, -1.6, 1.3); // baliza anticolisión
  foco(g, BLANCO_NAV, 0.07, 0, -9.0, 0.6);
  // Destello del bando pequeño en la deriva.
  caja(g, pintura(bando, 0.85, 0), 0.02, 0.4, 0.22, 0.1, -8.3, 1.15).geometry.userData.sinAO = true;
  return normalizar(g, 17.7);
};

/**
 * Cuadricóptero (dron militar pequeño, 0,9 m entre ejes): cuerpo de cantos redondeados con la tapa de la batería,
 * brazos tubulares de fibra de carbono, motores con su campana, hélices bipala con el disco del giro, cámara en
 * cardán bajo el morro (horquilla y bola con la lente), patas con patín, luces de posición y antenas.
 */
const cuadricoptero = () => {
  const g = new THREE.Group();
  const carbono = lienzo('carbono', 32, 32, (c, w, h) => {
    c.fillStyle = '#2A2C2E';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      c.fillStyle = (i + j) % 2 ? '#3A3D40' : '#222426';
      c.fillRect(j * 8, i * 8, 8, 8);
      c.fillStyle = 'rgba(255,255,255,0.08)';
      c.fillRect(j * 8 + ((i + j) % 2 ? 1 : 0), i * 8 + ((i + j) % 2 ? 0 : 1), (i + j) % 2 ? 6 : 8, (i + j) % 2 ? 8 : 6);
    }
  }, true).clone();
  carbono.repeat.set(4, 8);
  const fibra = new THREE.MeshStandardMaterial({color: '#FFFFFF', map: carbono, roughness: 0.35, metalness: 0.3, vertexColors: true});
  cache.set('fibra', fibra);
  const m = pintura('#3C4044', 0.5, 0.25);
  const claro = pintura('#5E6267', 0.42, 0.3);
  const metal = pintura('#26282A', 0.35, 0.7);
  bloque(g, m, 0.22, 0.34, 0.09, 0, 0, -0.03, 0.03);
  esfera(g, claro, 0.13, 0, 0.0, 0.06, 0.8, 1.15, 0.35, 18); // tapa de la batería
  caja(g, pintura('#1E2022', 0.6, 0.2), 0.08, 0.02, 0.03, 0, 0.17, 0.03); // sensor frontal
  for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const brazo = cana(g, fibra, 0.012, 0.33, x * 0.07, y * 0.07, 0.02, 10);
    brazo.rotation.z = Math.atan2(-x, y);
    // Motor: cuerpo, campana y eje; hélice bipala y disco del giro.
    cilindro(g, metal, 0.03, 0.03, 0.04, x * 0.3, y * 0.3, 0.005, 16);
    cilindro(g, pintura('#9EA3A8', 0.3, 0.8), 0.028, 0.024, 0.02, x * 0.3, y * 0.3, 0.045, 16);
    const helice = memo('cuad-helice', () => geoPerfil([[0.012, 0.012], [0.12, 0.008], [0.13, 0], [0.12, -0.014], [0.012, -0.014]], 0.004));
    for (const a of [0, Math.PI]) {
      const p = fina(poner(g, helice, pintura('#1C1D1F', 0.4, 0.2), x * 0.3, y * 0.3, 0.07));
      p.rotation.z = a + x * y * 0.6;
    }
    discoGiro(g, 0.13, x * 0.3, y * 0.3, 0.072, 'z', 0.6);
    // Luces de posición: rojas delante, verdes detrás (bajo los motores).
    foco(g, y > 0 ? ROJO_NAV : VERDE_NAV, 0.01, x * 0.3, y * 0.3, -0.005);
  }
  // Patas: dos tubos por lado y el patín.
  for (const s of [-1, 1]) {
    for (const y of [0.1, -0.1]) fina(cilindro(g, fibra, 0.006, 0.006, 0.12, s * 0.09, y, -0.15, 8));
    fina(cana(g, fibra, 0.008, 0.3, s * 0.09, -0.15, -0.155, 8));
  }
  // Cámara en cardán: horquilla, bola y lente.
  for (const s of [-1, 1]) caja(g, m, 0.008, 0.03, 0.06, s * 0.035, 0.14, -0.1);
  caja(g, m, 0.08, 0.03, 0.01, 0, 0.14, -0.045);
  esfera(g, pintura('#2A2C2E', 0.35, 0.4), 0.03, 0, 0.14, -0.085, 1, 1, 1, 16);
  esfera(g, cristal('#0E1A26'), 0.016, 0, 0.165, -0.085, 1, 0.5, 1, 12);
  // Antenas en la cola.
  for (const s of [-1, 1]) fina(cilindro(g, m, 0.004, 0.003, 0.07, s * 0.06, -0.16, 0.0, 6)).rotation.x = -0.5;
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
