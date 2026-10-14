// Modelos 3D con las proporciones y la silueta de las unidades reales.
// Cada uno se construye en metros (medidas públicas de la clase de referencia) y se normaliza a largo 1.
// Ejes: x = estribor (derecha), y = proa (adelante), z = arriba (z = 0 es la flotación). Acabado de maqueta naval de
// atlas: pintura mate, gris naval, cubierta gris oscuro, franja de flotación negra; el color del bando, solo en la
// bandera. Los cascos se generan por secciones (arrufo, proa lanzada, espejo de popa), no con cajas.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

type Pinturas = {bando: string};

const cache = new Map<string, THREE.Material>();
const pintura = (color: string, rugosidad = 0.85, metal = 0.05, plano = true) => {
  const k = `${color}|${rugosidad}|${metal}|${plano}`;
  let m = cache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({color, roughness: rugosidad, metalness: metal, flatShading: plano});
    cache.set(k, m);
  }
  return m;
};
/** Pintura de sombreado suave (cascos curvos). */
const lisa = (color: string, rugosidad = 0.85) => pintura(color, rugosidad, 0.05, false);

const GRIS_NAVAL = '#8E959B'; // Haze gray de la US Navy (aprox.)
const GRIS_CLARO = '#A9AFB4'; // superestructuras: un punto más claras que el casco, como en las maquetas
const GRIS_CUBIERTA = '#5C6166'; // antideslizante
const NEGRO_CASCO = '#2A2D31';
const BLANCO = '#DCDFDF';
const CRISTAL = '#1F2A33';
const OSCURO = '#3A3E42';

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
  caja(g, pintura(OSCURO), tam * 0.04, tam * 0.04, tam, x, y, z).userData.sinSombra = true;
  caja(g, pintura(color, 0.9, 0), tam * 0.03, tam * 0.7, tam * 0.45, x, y - tam * 0.35, z + tam * 0.55).userData.sinSombra = true;
};

/** Bandera de los buques, ×2,5: a su tamaño real medía pocos píxeles y el bando no se leía. */
const BANDERA_NAVAL = 2.5;

/** Disco de hélice girando: apenas una sombra translúcida, como se ve en vídeo. */
const helice = (opacidad = 0.28) => new THREE.MeshStandardMaterial({color: '#2C3035', transparent: true, opacity: opacidad, depthWrite: false});

const normalizar = (g: THREE.Group, largo: number, datos: Record<string, unknown> = {}) => {
  const n = new THREE.Group();
  g.scale.setScalar(1 / largo);
  n.add(g);
  Object.assign(n.userData, datos);
  return n;
};

/** Lienzo pintado una vez y compartido (marcas de cubierta, celdas de misiles, orugas). */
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

/** Calco: plano pintado apoyado sobre una cubierta (en z), centrado en (x, y). */
const calco = (g: THREE.Object3D, tex: THREE.Texture, ancho: number, largo: number, x: number, y: number, z: number, giro = 0) => {
  const m = new THREE.MeshStandardMaterial({map: tex, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2,
    polygonOffsetUnits: -2});
  const o = poner(g, memo(`p${ancho}|${largo}`, () => new THREE.PlaneGeometry(ancho, largo)), m, x, y, z);
  o.rotation.z = giro;
  return o;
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

// ── Marcas pintadas ─────────────────────────────────────────────────────────────

/** Celdas de lanzamiento vertical (VLS): rejilla de tapas cuadradas. */
const texVLS = (filas: number, cols: number) => lienzo(`vls${filas}x${cols}`, cols * 16, filas * 16, (c, w, h) => {
  c.fillStyle = '#4A4F54';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#7C8288';
  for (let i = 0; i < filas; i++) for (let j = 0; j < cols; j++) c.fillRect(j * 16 + 2, i * 16 + 2, 12, 12);
});

/** Cubierta de vuelo de popa (fragatas, destructores): círculo de toma y línea de aproximación. */
const texHelipuerto = () => lienzo('helipuerto', 192, 224, (c, w, h) => {
  c.fillStyle = GRIS_CUBIERTA;
  c.fillRect(0, 0, w, h);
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

/** Cubierta de vuelo de un portaaviones: gris oscuro, pista en ángulo, ascensores, catapultas y líneas de rodaje. */
const texCubiertaVuelo = () => lienzo('cubierta-vuelo', 320, 1280, (c, W, H) => {
  // 1 px ≈ 0,26 m (x −42…42, y −168…168)
  const aX = (x: number) => W / 2 + (x / 84) * W;
  const aY = (y: number) => H / 2 - (y / 336) * H;
  const m = W / 84;
  c.fillStyle = '#585D62';
  c.fillRect(0, 0, W, H);
  // Desgaste del antideslizante en la zona de toma: un poco más clara, muy suave.
  c.save();
  c.translate(aX(-8), aY(-40));
  c.rotate((-9 * Math.PI) / 180);
  c.fillStyle = 'rgba(255,255,255,0.05)';
  c.fillRect(-11 * m, -120 * m, 22 * m, 225 * m);
  c.strokeStyle = 'rgba(240,240,232,0.9)';
  c.lineWidth = 2.2;
  c.strokeRect(-12 * m, -125 * m, 24 * m, 235 * m);
  c.setLineDash([9, 7]);
  c.beginPath();
  c.moveTo(0, -125 * m);
  c.lineTo(0, 110 * m);
  c.stroke();
  // Cables de frenado: cuatro rayas cortas a popa de la pista.
  c.setLineDash([]);
  c.lineWidth = 1.6;
  for (const y of [70, 78, 86, 94]) {
    c.beginPath();
    c.moveTo(-8 * m, y * m);
    c.lineTo(8 * m, y * m);
    c.stroke();
  }
  c.restore();
  // Catapultas: dos a proa y dos en la cintura (raíles finos oscuros con línea blanca de lanzamiento).
  const rail = (x0: number, y0: number, x1: number, y1: number) => {
    c.strokeStyle = 'rgba(30,32,35,0.85)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(aX(x0), aY(y0));
    c.lineTo(aX(x1), aY(y1));
    c.stroke();
  };
  rail(-6, 160, -3, 70);
  rail(7, 160, 9, 70);
  rail(-26, 60, -15, -20);
  rail(-17, 66, -8, -16);
  // Línea de seguridad amarilla y línea de rodaje.
  c.strokeStyle = 'rgba(214,180,58,0.85)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(aX(15), aY(150));
  c.lineTo(aX(15), aY(-150));
  c.stroke();
  // Ascensores: tres a estribor y uno a babor (contornos finos).
  c.strokeStyle = 'rgba(236,236,230,0.55)';
  c.lineWidth = 1.5;
  for (const [x, y] of [[33, 30], [33, -55], [33, -95], [-35, -110]]) c.strokeRect(aX(x) - 8 * m, aY(y) - 10 * m, 16 * m, 20 * m);
});

/** Contenedor cargado: colores apagados, como la flota mercante vista de lejos. */
const COLORES_CONTENEDOR = ['#8A5546', '#4F6A7C', '#9A8A5E', '#5E7262', '#8D9297', '#B4B4AE', '#6C5260', '#7E6A52', '#46586A'];

/** Oruga vista desde arriba: tejas transversales. */
const texOruga = () => lienzo('oruga', 16, 128, (c, w, h) => {
  c.fillStyle = '#2B2D29';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#45473F';
  for (let y = 0; y < h; y += 6) c.fillRect(1, y, w - 2, 3);
});

// ── Buques ─────────────────────────────────────────────────────────────────────────

/** Mástil con verga y radar: fino, no proyecta sombra (sería una raya suelta en el agua). */
const mastil = (g: THREE.Object3D, x: number, y: number, z: number, alto: number, verga: number) => {
  const m = pintura(GRIS_CLARO);
  const pie = tronco(g, m, alto * 0.14, alto * 0.14, alto * 0.75, x, y, z, 0.35, 0.35);
  const palo = caja(g, m, alto * 0.04, alto * 0.04, alto * 0.3, x, y, z + alto * 0.72);
  const ver = caja(g, m, verga, alto * 0.035, alto * 0.035, x, y, z + alto * 0.8);
  const radar = caja(g, pintura(OSCURO), alto * 0.25, alto * 0.05, alto * 0.06, x, y + alto * 0.04, z + alto * 0.92);
  for (const o of [pie, palo, ver, radar]) o.userData.sinSombra = true;
};

/** Portaaviones clase Nimitz: 333 m de eslora, cubierta de 77 m con pista en ángulo a babor e isla a estribor. */
const portaaviones = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  const gris = lisa(GRIS_NAVAL);
  casco(g, {eslora: 320, manga: 41, francobordo: 15, arrufo: 3, lanzamiento: 10, proa: 0.4, popa: 0.1, espejo: 0.8,
    llenado: 2.1, redondez: 1.3, ensanche: 0.95, franja: 1.6, borde: 0, costado: gris, banda: lisa(NEGRO_CASCO), cubierta: gris});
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
  const tapa = new THREE.MeshStandardMaterial({map: texCubiertaVuelo(), roughness: 0.92, metalness: 0});
  poner(g, geo, [tapa, pintura(GRIS_NAVAL)], 0, 0, 16.5);
  const z = 19;
  // Isla a estribor, a popa del centro: bloques escalonados con los costados inclinados, puente y mástil.
  const claro = pintura(GRIS_CLARO);
  tronco(g, claro, 9, 32, 9, 33, -28, z, 0.9, 0.92);
  tronco(g, claro, 8, 24, 7, 33, -26, z + 9, 0.9, 0.9);
  caja(g, pintura(CRISTAL, 0.4, 0.2), 7.6, 1.2, 1.6, 33, -14.6, z + 13.5);
  tronco(g, claro, 6.6, 16, 4, 33, -24, z + 16, 0.85, 0.85);
  caja(g, pintura(OSCURO), 3.5, 5, 0.8, 33, -31, z + 20);
  mastil(g, 33, -24, z + 20, 16, 7);
  bandera(g, bando, 33, -38, z + 16, 8 * BANDERA_NAVAL);
  // Aviones aparcados: a estribor de proa, junto a la isla y en la popa.
  for (const [x, y, r] of [[26, 112, 0.5], [24, 98, 0.5], [22, 84, 0.5], [20, 70, 0.5], [27, 8, 1.4], [26, -4, 1.4],
    [24, -60, 1.7], [-20, -150, 3.1], [-8, -150, 3.1], [4, -150, 3.1]] as const) {
    const a = cazaPequeno();
    a.position.set(x, y, z);
    a.rotation.z = r;
    g.add(a);
  }
  return normalizar(g, 333, {naval: true, manga: 41 / 2 / 333, proa: 0.48, popa: -0.48});
};

const cazaPequeno = () => {
  const a = new THREE.Group();
  const m = pintura('#9AA0A6');
  poner(a, memo('caza-pequeno', () => {
    const s = new THREE.Shape(simetrica([[0, 9], [1, 4], [5.5, -1.5], [5.5, -3], [1.2, -3], [1.2, -5], [3, -7], [3, -8], [0, -8]])
      .map(([x, y]) => new THREE.Vector2(x, y)));
    return new THREE.ExtrudeGeometry(s, {depth: 0.8, bevelEnabled: false});
  }), m, 0, 0, 0.1);
  return a;
};

/** Destructor clase Arleigh Burke: 155 m × 20 m, proa lanzada, superestructura piramidal con paneles de radar. */
const destructor = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  const gris = lisa(GRIS_NAVAL);
  const c = casco(g, {eslora: 155, manga: 20, francobordo: 7, arrufo: 3.2, lanzamiento: 7, proa: 0.45, popa: 0.12,
    espejo: 0.8, llenado: 1.9, redondez: 1.15, ensanche: 0.9, franja: 1.1, borde: 0.5, costado: gris,
    banda: lisa(NEGRO_CASCO), cubierta: lisa(GRIS_CUBIERTA, 0.95)});
  const claro = pintura(GRIS_CLARO);
  const oscuro = pintura(OSCURO);
  // Cañón de 127 mm a proa: torre facetada de sigilo y caña larga.
  tronco(g, claro, 4.2, 5.6, 2.2, 0, 54, c.altura(54), 0.6, 0.62, 0.5);
  cana(g, oscuro, 0.22, 7, 0, 55.5, c.altura(54) + 1.2);
  // Celdas de misiles (VLS) a proa.
  caja(g, pintura('#596066'), 7, 9.5, 0.6, 0, 40, c.altura(40) - 0.1);
  calco(g, texVLS(6, 4), 6.4, 9, 0, 40, c.altura(40) + 0.52);
  // Superestructura delantera: dos niveles piramidales, puente acristalado y paneles SPY-1 en las caras.
  const z0 = c.altura(10);
  tronco(g, claro, 15, 24, 6.5, 0, 9, z0, 0.8, 0.8);
  tronco(g, claro, 11, 15, 5, 0, 11, z0 + 6.5, 0.78, 0.76);
  caja(g, pintura(CRISTAL, 0.4, 0.2), 8, 0.8, 1.3, 0, 16.2, z0 + 9.4);
  caja(g, oscuro, 6, 0.4, 4.2, 0, 19, z0 + 1).rotation.x = -0.4; // panel SPY de proa
  for (const s of [-1, 1]) {
    const p = caja(g, oscuro, 0.4, 6, 4.2, s * 6.5, 5, z0 + 1);
    p.rotation.y = s * 0.4;
  }
  // Mástil trípode con verga y radar.
  mastil(g, 0, 4, z0 + 11.5, 17, 8);
  // Chimeneas: troncos con la boca oscura.
  for (const y of [-12, -31]) {
    tronco(g, claro, 5, 8, 6.5, 0, y, c.altura(y), 0.78, 0.8);
    caja(g, pintura('#2E3135'), 3.4, 5.2, 0.3, 0, y, c.altura(y) + 6.5);
  }
  // Bloque entre chimeneas, VLS de popa, hangar doble y cubierta de vuelo con su marca.
  tronco(g, claro, 10, 10, 3.5, 0, -21.5, c.altura(-21), 0.9, 0.9);
  caja(g, pintura('#596066'), 7, 7.5, 0.6, 0, -42, c.altura(-42) - 0.1);
  calco(g, texVLS(4, 4), 6.4, 7, 0, -42, c.altura(-42) + 0.52);
  tronco(g, claro, 15, 13, 5, 0, -52, c.altura(-52), 0.95, 0.9);
  calco(g, texHelipuerto(), 15.5, 18, 0, -67, c.altura(-67) + 0.05);
  bandera(g, bando, 0, -76, c.altura(-76), 5 * BANDERA_NAVAL);
  return normalizar(g, 155, {naval: true, manga: 10 / 155, proa: 0.5, popa: -0.5});
};

/** Submarino clase Virginia: 115 m × 10 m, vela a proa y timones en cruz a popa. Navega en superficie, casi a ras. */
const submarino = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  const m = lisa('#26292C', 0.7);
  // Casco: cilindro con proa redondeada y popa cónica (torno), casi todo bajo el agua.
  revolucion(g, m, [[-57.5, 0], [-52, 1.6], [-44, 3.4], [-30, 4.9], [-20, 5.1], [40, 5.1], [48, 4.7], [53, 3.6], [56, 2], [57.5, 0]],
    20, 0, -3.2, 1);
  // Vela (torre) a proa con sus timones de inmersión.
  planta(g, pintura('#2B2E31'), simetrica([[0, 31], [1.4, 29.5], [1.7, 26], [1.7, 21], [0, 18.5]]), 7.5, 1.8, 0.3);
  caja(g, pintura('#2B2E31'), 9.5, 2.2, 0.4, 0, 25.5, 6.4);
  // Timones de cola en cruz (la aleta superior asoma).
  caja(g, m, 0.6, 4, 4.5, 0, -51, -0.5);
  caja(g, m, 12, 3.6, 0.4, 0, -51, -0.2);
  bandera(g, bando, 0, 20.5, 9.3, 3 * BANDERA_NAVAL);
  return normalizar(g, 115, {naval: true, manga: 5 / 115, proa: 0.49, popa: -0.49, sub: true});
};

/** Petrolero VLCC: 330 m × 60 m, casco negro y franja roja, cubierta con tuberías y la acomodación blanca a popa. */
const petrolero = () => {
  const g = new THREE.Group();
  const c = casco(g, {eslora: 330, manga: 60, francobordo: 9, arrufo: 3, lanzamiento: 4, proa: 0.17, popa: 0.1, espejo: 0.82,
    llenado: 2.3, redondez: 2, ensanche: 0.99, franja: 2.2, borde: 1.2, costado: lisa('#2A2C30'), banda: lisa('#6E3A31'),
    cubierta: lisa('#5A4B47', 0.95)});
  const tubo = pintura('#B9BCBE');
  // Pasarela y tubería central; colector transversal a media eslora y sus grúas.
  caja(g, tubo, 3, 236, 1.2, 0, 10, c.altura(10));
  caja(g, tubo, 1, 236, 1, -5, 10, c.altura(10));
  caja(g, tubo, 1, 236, 1, 5, 10, c.altura(10));
  for (const y of [14, 8]) caja(g, tubo, 52, 1.6, 1.4, 0, y, c.altura(y));
  for (const s of [-1, 1]) caja(g, pintura('#C9B48A'), 2, 2, 7, s * 14, 2, c.altura(2));
  // Castillo de proa y molinetes.
  tronco(g, pintura('#5A4B47'), 34, 14, 2, 0, 152, c.altura(152), 0.85, 0.8);
  // Acomodación blanca a popa: cuatro niveles escalonados, puente con alerones y chimenea.
  const blanco = pintura(BLANCO);
  tronco(g, blanco, 40, 22, 9, 0, -134, c.altura(-134), 0.97, 0.92);
  tronco(g, blanco, 36, 17, 8, 0, -133, c.altura(-134) + 9, 0.97, 0.9);
  caja(g, blanco, 54, 6, 1.4, 0, -127, c.altura(-134) + 16.5);
  caja(g, pintura(CRISTAL, 0.4, 0.2), 30, 1, 2, 0, -125, c.altura(-134) + 14.5);
  tronco(g, pintura('#2E3135'), 9, 11, 13, 0, -148, c.altura(-148), 0.85, 0.8);
  caja(g, pintura('#7A2E26'), 8.2, 9.8, 1.6, 0, -148, c.altura(-148) + 9.5);
  return normalizar(g, 330, {naval: true, manga: 30 / 330, proa: 0.5, popa: -0.5});
};

/** Portacontenedores: 366 m × 51 m, casco oscuro y bahías de contenedores de colores apagados; puente a popa. */
const portacontenedores = () => {
  const g = new THREE.Group();
  const c = casco(g, {eslora: 366, manga: 51, francobordo: 12, arrufo: 4, lanzamiento: 8, proa: 0.3, popa: 0.1, espejo: 0.85,
    llenado: 2, redondez: 1.45, ensanche: 0.96, franja: 2.4, borde: 1, costado: lisa('#2C3644'), banda: lisa('#6E3A31'),
    cubierta: lisa('#4E5358', 0.95)});
  // Pilas de contenedores: una sola geometría con colores por vértice (cientos de cajas en una llamada de dibujo).
  const pilas = memo('contenedores', () => {
    const piezas: THREE.BufferGeometry[] = [];
    const col = new THREE.Color();
    let n = 0;
    for (let y = 150; y > -132; y -= 14) {
      if (y < -100 && y > -128) continue; // hueco del puente
      const media = c.media(y) - 2.5;
      const filas = Math.max(2, Math.floor((media * 2) / 5));
      const ancho = (media * 2) / filas;
      for (let k = 0; k < filas; k++) {
        const x = -media + ancho * (k + 0.5);
        const alto = 7 + ((n * 37 + k * 11) % 6) * 2.1;
        const b = new THREE.BoxGeometry(ancho - 0.5, 12.6, alto).toNonIndexed();
        b.translate(x, y, c.altura(y) + alto / 2);
        col.set(COLORES_CONTENEDOR[(n * 7 + k * 3 + (y > 0 ? 1 : 4)) % COLORES_CONTENEDOR.length]);
        // Cara superior un poco más clara (sol cenital) y franjas de pila a pila: la vista de satélite de un buque cargado.
        const cs = new Float32Array(b.attributes.position.count * 3);
        for (let i = 0; i < b.attributes.position.count; i++) col.toArray(cs, i * 3);
        b.setAttribute('color', new THREE.BufferAttribute(cs, 3));
        b.deleteAttribute('uv');
        piezas.push(b);
        n++;
      }
    }
    return mergeGeometries(piezas)!;
  });
  poner(g, pilas, new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.9, metalness: 0, flatShading: true}));
  // Puente (alto y estrecho, con alerones de banda a banda) y chimenea a popa.
  const blanco = pintura(BLANCO);
  tronco(g, blanco, 30, 14, 30, 0, -114, c.altura(-114), 0.95, 0.85);
  caja(g, blanco, 50, 6, 1.6, 0, -110, c.altura(-114) + 28);
  caja(g, pintura(CRISTAL, 0.4, 0.2), 28, 1, 2.2, 0, -107.5, c.altura(-114) + 25.5);
  tronco(g, pintura('#2E3135'), 9, 9, 16, 0, -160, c.altura(-160), 0.85, 0.8);
  return normalizar(g, 366, {naval: true, manga: 25.5 / 366, proa: 0.5, popa: -0.5});
};

/** Granelero (Panamax): 228 m × 32 m, siete escotillas con tapas y grúas entre ellas; puente blanco a popa. */
const granelero = () => {
  const g = new THREE.Group();
  const c = casco(g, {eslora: 228, manga: 32, francobordo: 8, arrufo: 3, lanzamiento: 4, proa: 0.2, popa: 0.12, espejo: 0.8,
    llenado: 2.2, redondez: 1.8, ensanche: 0.98, franja: 1.8, borde: 0.8, costado: lisa('#2D3A48'), banda: lisa('#6E3A31'),
    cubierta: lisa('#5A5E62', 0.95)});
  const tapa = pintura('#7C5A48');
  const brazola = pintura('#4A4E52');
  for (let i = 0; i < 7; i++) {
    const y = 84 - i * 26;
    caja(g, brazola, 22, 18, 1.4, 0, y, c.altura(y));
    tronco(g, tapa, 21, 17, 1.2, 0, y, c.altura(y) + 1.4, 0.96, 0.96);
    if (i < 4) {
      // Grúa entre escotillas: pedestal y pluma tendida hacia proa (amarillo apagado).
      const yg = y - 13;
      cilindro(g, pintura('#C2B58A'), 1.4, 1.4, 6, 0, yg, c.altura(yg));
      const pluma = caja(g, pintura('#C2B58A'), 1, 22, 1, 3, yg + 9, c.altura(yg) + 6);
      pluma.rotation.z = -0.25;
    }
  }
  const blanco = pintura(BLANCO);
  tronco(g, blanco, 26, 14, 8, 0, -96, c.altura(-96), 0.96, 0.9);
  tronco(g, blanco, 22, 11, 7, 0, -96, c.altura(-96) + 8, 0.96, 0.9);
  caja(g, blanco, 32, 4, 1.2, 0, -92, c.altura(-96) + 14);
  caja(g, pintura(CRISTAL, 0.4, 0.2), 18, 0.8, 1.6, 0, -91.2, c.altura(-96) + 12);
  tronco(g, pintura('#2E3135'), 6, 6, 9, 0, -104, c.altura(-104) + 14, 0.85, 0.85);
  return normalizar(g, 228, {naval: true, manga: 16 / 228, proa: 0.5, popa: -0.5});
};

// ── Tierra ─────────────────────────────────────────────────────────────────────────

/** Carro de combate principal (proporciones de un M1 Abrams): casco 7,9 m, torre plana y ancha, cañón de 5,3 m. */
const tanque = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  const verde = pintura('#666C50', 0.95, 0);
  const verdeCasco = pintura('#545940', 0.95, 0);
  const verdeOsc = pintura('#42462F', 0.95, 0);
  const oscuro = pintura('#2B2D28', 0.95, 0);
  // Orugas (tejas transversales) y faldones laterales.
  const oruga = new THREE.MeshStandardMaterial({map: texOruga(), roughness: 0.95, metalness: 0});
  for (const x of [-1.5, 1.5]) {
    caja(g, oscuro, 0.72, 7.8, 0.85, x, -0.1, 0.0);
    calco(g, texOruga(), 0.7, 7.8, x, -0.1, 0.86).material = oruga;
  }
  // Faldones bajos: dejan ver las orugas desde arriba (lo que hace que se lea como carro).
  for (const x of [-1.87, 1.87]) tronco(g, verdeCasco, 0.1, 6.6, 0.55, x, 0.1, 0.12, 1, 0.97);
  // Casco con glacis inclinado y cubierta de motores con rejillas.
  losa(g, verdeCasco, simetrica([[0, 3.95], [1.0, 3.95], [1.12, 3.4], [1.12, -3.8], [1.0, -4.0], [0, -4.0]]), 0.6, 0.8, 0.95);
  const glacis = caja(g, verdeCasco, 2.2, 1.5, 0.3, 0, 3.4, 0.95);
  glacis.rotation.x = -0.75;
  for (const y of [-2.2, -3.2]) caja(g, verdeOsc, 1.8, 0.7, 0.06, 0, y, 1.4);
  // Torre: planta facetada, baja y ancha (frente en cuña), un poco retrasada.
  losa(g, verde, simetrica([[0, 2.5], [1.1, 2.15], [1.6, 0.8], [1.6, -2.0], [1.25, -2.7], [0, -2.7]]), 0.72, 1.4, 0.84);
  // Escotillas del jefe y del cargador, ametralladora y cesta trasera.
  cilindro(g, verdeOsc, 0.38, 0.34, 0.32, 0.7, -0.6, 2.1, 10);
  cilindro(g, verdeOsc, 0.32, 0.3, 0.18, -0.7, -0.2, 2.1, 10);
  cana(g, oscuro, 0.05, 1.1, 0.75, -0.3, 2.55, 6);
  caja(g, verdeOsc, 2.4, 0.8, 0.4, 0, -3.05, 1.5);
  // Cañón de 120 mm: manto, tubo con evacuador de humos y boca.
  caja(g, verdeOsc, 0.9, 0.5, 0.5, 0, 2.6, 1.5);
  revolucion(g, oscuro, [[2.6, 0.22], [3.1, 0.2], [3.2, 0.12], [5.2, 0.11], [5.3, 0.16], [5.9, 0.16], [6.0, 0.11], [7.75, 0.1],
    [7.8, 0.13], [7.95, 0.13]], 10, 0, 1.75);
  bandera(g, bando, -1.25, -2.5, 2.1, 1.5);
  return normalizar(g, 10.2);
};

// ── Aire ───────────────────────────────────────────────────────────────────────────

/** Caza moderno (proporciones de un F-35): fuselaje con aristas, alas trapezoidales y derivas dobles inclinadas. */
const caza = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  const gris = pintura('#8C939A', 0.6, 0.2);
  revolucion(g, gris, [[-7.6, 0.55], [-6.5, 0.9], [-2, 1.2], [2, 1.15], [5, 0.75], [7, 0.35], [8.1, 0]], 8, 0, 0, 0.7);
  // Alas trapezoidales.
  ala(g, gris, simetrica([[0.9, 2.4], [5.4, -2.6], [5.4, -3.6], [0.9, -3.4]]), 0.22, 0.05);
  // Estabilizadores horizontales.
  ala(g, gris, simetrica([[0.8, -5.0], [3.4, -6.8], [3.4, -7.7], [0.8, -7.5]]), 0.15, 0.1);
  // Derivas dobles inclinadas hacia fuera.
  for (const x of [-1.0, 1.0]) {
    aletaVertical(g, gris, [[0, -3.9], [2.3, -5.6], [2.3, -6.6], [0, -7.0]], 0.12, x, 0.3, x > 0 ? -0.35 : 0.35);
  }
  // Cabina.
  const cab = poner(g, new THREE.SphereGeometry(0.55, 10, 8), pintura('#B7A86A', 0.2, 0.6), 0, 3.4, 0.55);
  cab.scale.set(0.8, 2.6, 0.7);
  caja(g, pintura(bando, 0.9, 0), 0.04, 0.8, 0.5, 1.03, -6.2, 1.2);
  return normalizar(g, 15.7);
};

/** Dron MQ-9 Reaper: 11 m de largo, ala recta de 20 m, cola en Y invertida y hélice propulsora. */
const mq9 = () => {
  const g = new THREE.Group();
  const gris = pintura('#9FA5AB', 0.7, 0.1);
  revolucion(g, gris, [[-5.4, 0.25], [-4.5, 0.45], [-1, 0.55], [2.5, 0.6], [4.2, 0.55], [5.2, 0.35], [5.6, 0]], 10, 0, 0, 1.1);
  ala(g, gris, simetrica([[0.5, 1.2], [10, 0.6], [10, 0.0], [0.5, -0.2]]), 0.18, 0.25);
  // Cola en Y: dos superficies en V hacia arriba y una aleta ventral.
  for (const s of [-1, 1]) {
    const v = aletaVertical(g, gris, [[0, -3.6], [2.4, -4.6], [2.4, -5.2], [0, -5.0]], 0.1, s * 0.15, 0.2, s * 0.8);
    v.rotation.y = -Math.PI / 2 + s * 0.85;
  }
  aletaVertical(g, gris, [[0, -3.8], [-1.2, -4.6], [-1.2, -5.0], [0, -5.0]], 0.1, 0, 0);
  poner(g, new THREE.CylinderGeometry(1.4, 1.4, 0.05, 20), helice(), 0, -5.5, 0);
  return normalizar(g, 11);
};

/** Shahed-136: 3,5 m de largo, ala en delta de 2,5 m con aletas verticales en las puntas y hélice propulsora. */
const shahed = () => {
  const g = new THREE.Group();
  const m = pintura('#B8B3A5', 0.8, 0.05);
  revolucion(g, m, [[-1.75, 0.12], [-1.2, 0.18], [0.8, 0.2], [1.5, 0.14], [1.75, 0]], 10);
  ala(g, m, simetrica([[0.1, 1.2], [1.25, -1.2], [1.25, -1.6], [0.1, -1.5]]), 0.08, 0);
  for (const s of [-1, 1]) aletaVertical(g, pintura('#8D887B'), [[-0.25, -1.05], [0.45, -1.35], [0.45, -1.6], [-0.25, -1.6]], 0.04, s * 1.24, 0);
  poner(g, new THREE.CylinderGeometry(0.42, 0.42, 0.02, 16), helice(), 0, -1.8, 0);
  return normalizar(g, 3.5);
};

/** Misil de crucero/balístico corto: cuerpo esbelto, ojiva, aletas y llama. */
const misil = () => {
  const g = new THREE.Group();
  revolucion(g, pintura('#D9DBD6', 0.6, 0.2), [[-3, 0.3], [2, 0.3], [2.8, 0.2], [3.4, 0]], 12);
  caja(g, pintura('#3A3D40'), 0.62, 0.3, 0.62, 0, 1.6, -0.31);
  for (let k = 0; k < 4; k++) {
    const a = aletaVertical(g, pintura('#9FA5AB'), [[0.3, -2.2], [1.0, -2.8], [1.0, -3.0], [0.3, -3.0]], 0.05, 0, 0);
    a.rotation.y = -Math.PI / 2 + (k * Math.PI) / 2;
  }
  revolucion(g, new THREE.MeshBasicMaterial({color: '#FFB347', transparent: true, opacity: 0.9}), [[-4.6, 0], [-3.6, 0.22], [-3.05, 0.28]], 10);
  return normalizar(g, 6.8);
};

/** Helicóptero de ataque (proporciones de un AH-64): cabina en tándem, alas cortas, botalón y rotor de 4 palas. */
const helicoptero = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  const verde = pintura('#4E5442', 0.8);
  revolucion(g, verde, [[-1.5, 0.9], [0, 1.05], [2.5, 0.9], [4.3, 0.45], [5, 0]], 10, 0, 0, 1.2);
  revolucion(g, verde, [[-8.8, 0.18], [-1.5, 0.45]], 8, 0, 0.3);
  ala(g, verde, simetrica([[0.9, 0.6], [2.6, 0.4], [2.6, -0.6], [0.9, -0.6]]), 0.15, -0.1);
  aletaVertical(g, verde, [[0, -8.1], [1.9, -8.8], [1.9, -9.4], [0, -9.0]], 0.12, 0, 0.3);
  const rotor = new THREE.MeshStandardMaterial({color: '#202224', transparent: true, opacity: 0.55, roughness: 0.6});
  // Rotor de cuatro palas (dos palas pasantes en cruz) y el disco translúcido del giro.
  for (let k = 0; k < 2; k++) {
    const pala = caja(g, rotor, 0.45, 14.6, 0.06, 0, 0, 1.75);
    pala.rotation.z = (k * Math.PI) / 2 + 0.4;
    pala.userData.sinSombra = true;
  }
  poner(g, memo('disco-rotor', () => new THREE.CircleGeometry(7.3, 40)), helice(0.1), 0, 0, 1.7);
  caja(g, pintura(bando, 0.9, 0), 0.04, 0.9, 0.5, 0.15, -8.6, 1.3);
  return normalizar(g, 17.7);
};

/** Cuadricóptero (dron comercial o militar pequeño). */
const cuadricoptero = () => {
  const g = new THREE.Group();
  const m = pintura('#3A3D40', 0.6, 0.2);
  caja(g, m, 0.22, 0.32, 0.1, 0, 0, 0);
  for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const b = caja(g, m, 0.04, 0.42, 0.03, x * 0.15, y * 0.15, 0.04);
    b.rotation.z = Math.atan2(-x, y);
    poner(g, new THREE.CylinderGeometry(0.13, 0.13, 0.005, 18),
      new THREE.MeshStandardMaterial({color: '#202224', transparent: true, opacity: 0.45}), x * 0.3, y * 0.3, 0.09).rotation.x = Math.PI / 2;
  }
  return normalizar(g, 0.9);
};

// Cada pieza estrena sus pinturas: así se puede fundir una sin que se fundan las demás del mismo tipo.
const nueva = (f: (p: Pinturas) => THREE.Group) => (p: Pinturas) => {
  cache.clear();
  return f(p);
};

export const REALES: Record<string, (p: Pinturas) => THREE.Group> = Object.fromEntries(Object.entries({
  portaaviones, barco: destructor, destructor, submarino, petrolero, portacontenedores, granelero,
  tanque, avion: caza, helicoptero, 'dron-ala': mq9, shahed, misil, dron: cuadricoptero,
}).map(([k, f]) => [k, nueva(f)]));

/** Tamaño relativo con que se ve cada pieza en el mapa (los buques grandes, algo mayores que un caza). */
export const TAMANO_RELATIVO: Record<string, number> = {
  portaaviones: 1.45, petrolero: 1.3, portacontenedores: 1.35, granelero: 1.15, barco: 1.1, destructor: 1.1, submarino: 0.95,
  tanque: 0.8, avion: 0.62, helicoptero: 0.7, 'dron-ala': 0.5, shahed: 0.5, misil: 0.5, dron: 0.45,
};
