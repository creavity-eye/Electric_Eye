// Modelos 3D con las proporciones y la silueta de las unidades reales.
// Cada uno se construye en metros (medidas públicas de la clase de referencia) y se normaliza a largo 1.
// Ejes: x = estribor (derecha), y = proa (adelante), z = arriba. Colores de verdad: gris naval, casco negro,
// cubierta de vuelo gris oscuro, carros en verde o arena… El color del bando va solo en un detalle (bandera, banda).
import * as THREE from 'three';

type Pinturas = {bando: string};

const cache = new Map<string, THREE.Material>();
const pintura = (color: string, rugosidad = 0.75, metal = 0.1) => {
  const k = `${color}|${rugosidad}|${metal}`;
  let m = cache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({color, roughness: rugosidad, metalness: metal, flatShading: true});
    cache.set(k, m);
  }
  return m;
};

const GRIS_NAVAL = '#8F969D'; // Haze gray de la US Navy (aprox.)
const GRIS_CUBIERTA = '#5B6066';
const NEGRO_CASCO = '#2A2D31';
const ROJO_FONDO = '#7A2E26';
const BLANCO = '#E9EBEC';
const CRISTAL = '#22303C';

// ── Utilidades ───────────────────────────────────────────────────────────────────

const poner = (g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(x, y, z);
  g.add(o);
  return o;
};

/** Caja con centro en (x, y) y base en z. */
const caja = (g: THREE.Object3D, mat: THREE.Material, ancho: number, largo: number, alto: number, x: number, y: number, z: number) =>
  poner(g, new THREE.BoxGeometry(ancho, largo, alto), mat, x, y, z + alto / 2);

/** Prisma a partir de una planta (x, y) con altura, desde z. */
const planta = (g: THREE.Object3D, mat: THREE.Material, puntos: [number, number][], alto: number, z: number, bisel = 0) => {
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

const bandera = (g: THREE.Object3D, color: string, x: number, y: number, z: number, tam: number) => {
  caja(g, pintura('#3A3D40'), tam * 0.04, tam * 0.04, tam, x, y, z);
  caja(g, pintura(color, 0.9, 0), tam * 0.02, tam * 0.7, tam * 0.45, x, y - tam * 0.35, z + tam * 0.55);
};

/** Disco de hélice girando: apenas una sombra translúcida, como se ve en vídeo. */
const helice = () => new THREE.MeshStandardMaterial({color: '#2C3035', transparent: true, opacity: 0.28, depthWrite: false});

const normalizar = (g: THREE.Group, largo: number) => {
  const n = new THREE.Group();
  g.scale.setScalar(1 / largo);
  n.add(g);
  return n;
};

/** Textura de la cubierta de vuelo de un portaaviones: gris oscuro con las líneas pintadas. */
let texCubierta: THREE.Texture | null = null;
const cubiertaDeVuelo = () => {
  if (texCubierta) return texCubierta;
  const W = 256;
  const H = 1024; // 1 px ≈ 0,33 m (333 m de eslora)
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  c.fillStyle = GRIS_CUBIERTA;
  c.fillRect(0, 0, W, H);
  // Pista en ángulo (9° a babor) con sus bordes y línea central, como en los Nimitz.
  const aMx = (x: number) => W / 2 + (x / 80) * W; // x en metros (−40…40)
  const aPy = (y: number) => H / 2 - (y / 333) * H; // y en metros (−166…166)
  c.save();
  c.translate(aMx(-6), aPy(-40));
  c.rotate((-9 * Math.PI) / 180);
  c.strokeStyle = 'rgba(245,245,240,0.9)';
  c.lineWidth = 2;
  c.strokeRect(-11 * W / 80, -130 * H / 333, 22 * W / 80, 230 * H / 333);
  c.setLineDash([10, 8]);
  c.beginPath();
  c.moveTo(0, -130 * H / 333);
  c.lineTo(0, 100 * H / 333);
  c.stroke();
  c.restore();
  // Línea de proa (catapultas) y línea de seguridad amarilla.
  c.setLineDash([]);
  c.strokeStyle = 'rgba(245,245,240,0.85)';
  c.lineWidth = 2;
  for (const x of [-6, 6]) {
    c.beginPath();
    c.moveTo(aMx(x), aPy(160));
    c.lineTo(aMx(x), aPy(70));
    c.stroke();
  }
  c.strokeStyle = 'rgba(230,190,40,0.85)';
  c.beginPath();
  c.moveTo(aMx(14), aPy(150));
  c.lineTo(aMx(14), aPy(-150));
  c.stroke();
  texCubierta = new THREE.CanvasTexture(cv);
  texCubierta.colorSpace = THREE.SRGBColorSpace;
  return texCubierta;
};

// ── Buques ─────────────────────────────────────────────────────────────────────────

/** Portaaviones clase Nimitz: 333 m de eslora, cubierta de 77 m con pista en ángulo a babor e isla a estribor. */
const portaaviones = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  // Casco en la flotación (41 m de manga), con obra viva roja apenas visible.
  const casco = simetrica([[0, 166], [9, 150], [17, 120], [20.5, 60], [20.5, -110], [18, -150], [15, -163]]);
  planta(g, pintura(ROJO_FONDO), casco, 2, 0);
  planta(g, pintura(GRIS_NAVAL, 0.8), casco, 14, 2);
  // Cubierta de vuelo: contorno real aproximado (sobresale del casco, con el sponson de la pista en ángulo a babor).
  const cubierta: [number, number][] = [
    [0, 168], [12, 160], [22, 130], [33, 70], [38, 40], [38, -60], [34, -120], [32, -150], [28, -165],
    [-24, -165], [-31, -150], [-36, -110], [-40, -60], [-42, -10], [-40, 40], [-30, 90], [-22, 130], [-12, 160],
  ];
  const s = new THREE.Shape(cubierta.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(s, {depth: 3, bevelEnabled: false});
  // UV de la textura: x −40…40, y −166…166.
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + 40) / 80, (pos.getY(i) + 166) / 333);
  const tapa = new THREE.MeshStandardMaterial({map: cubiertaDeVuelo(), roughness: 0.9, metalness: 0});
  poner(g, geo, [tapa, pintura(GRIS_NAVAL, 0.8)] as unknown as THREE.Material, 0, 0, 16);
  // Isla a estribor, a popa del centro: bloque escalonado, puente acristalado, mástil con radares.
  caja(g, pintura(GRIS_NAVAL), 9, 30, 12, 33, -28, 19);
  caja(g, pintura(GRIS_NAVAL), 8, 22, 8, 33, -26, 31);
  caja(g, pintura(CRISTAL, 0.3, 0.4), 8.4, 14, 2.2, 33, -22, 36);
  caja(g, pintura(GRIS_NAVAL), 2, 2, 18, 33, -30, 39);
  caja(g, pintura('#B9BEC3'), 6, 0.8, 3, 33, -30, 50);
  caja(g, pintura('#B9BEC3'), 0.8, 5, 2.4, 33, -33, 45);
  bandera(g, bando, 33, -36, 39, 10);
  // Aviones aparcados a estribor de proa y junto a la isla (siluetas pequeñas).
  for (const [x, y, r] of [[26, 110, 0.6], [24, 95, 0.6], [22, 80, 0.6], [30, 10, 1.4], [28, -2, 1.4], [27, -60, 1.6]] as const) {
    const a = cazaPequeno();
    a.position.set(x, y, 19);
    a.rotation.z = r;
    g.add(a);
  }
  return normalizar(g, 333);
};

const cazaPequeno = () => {
  const a = new THREE.Group();
  const m = pintura('#9AA1A8');
  ala(a, m, simetrica([[0, 9], [1, 4], [5.5, -1.5], [5.5, -3], [1.2, -3], [1.2, -5], [3, -7], [3, -8], [0, -8]]), 0.6, 0.6);
  return a;
};

/** Destructor clase Arleigh Burke: 155 m × 20 m, proa lanzada, superestructura piramidal con paneles de radar. */
const destructor = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  const casco = simetrica([[0, 78], [3, 70], [7.5, 50], [10, 20], [10, -60], [9, -75], [7, -77]]);
  planta(g, pintura(NEGRO_CASCO), casco, 1.5, 0);
  planta(g, pintura(GRIS_NAVAL), casco, 6.5, 1.5);
  const gris = pintura(GRIS_NAVAL);
  // Superestructura delantera (piramidal: dos niveles que se estrechan) con el puente y los paneles SPY-1.
  planta(g, gris, simetrica([[0, 18], [6, 16], [8, 8], [8, -6], [0, -6]]), 5, 8);
  planta(g, gris, simetrica([[0, 15], [4.5, 13], [6, 7], [6, -3], [0, -3]]), 4, 13);
  caja(g, pintura(CRISTAL, 0.3, 0.4), 9, 1.2, 1.4, 0, 14.4, 15.5);
  caja(g, pintura('#7E858C'), 7, 0.5, 4, 0, 15.8, 9); // panel de radar de proa
  // Mástil trípode y chimeneas.
  caja(g, gris, 1.6, 1.6, 14, 0, 4, 17);
  caja(g, pintura('#B9BEC3'), 7, 0.6, 0.8, 0, 4, 26);
  caja(g, gris, 5, 7, 6, 0, -12, 8);
  caja(g, pintura('#3A3D40'), 4, 5.5, 1, 0, -12, 14);
  caja(g, gris, 5, 6, 5, 0, -32, 8);
  caja(g, pintura('#3A3D40'), 4, 4.5, 1, 0, -32, 13);
  // Hangar y cubierta de vuelo de popa.
  caja(g, gris, 14, 14, 5, 0, -50, 8);
  caja(g, pintura('#6E747A'), 15, 20, 0.2, 0, -66, 8);
  // Celdas de misiles (VLS) a proa y popa, y cañón de proa.
  caja(g, pintura('#7A8087'), 7, 9, 0.4, 0, 34, 8);
  caja(g, pintura('#7A8087'), 7, 9, 0.4, 0, -42, 8);
  const torre = poner(g, new THREE.CylinderGeometry(2.4, 2.8, 2.6, 10), gris, 0, 52, 9.3);
  torre.rotation.x = Math.PI / 2;
  poner(g, new THREE.CylinderGeometry(0.25, 0.3, 7, 6), pintura('#3A3D40'), 0, 57, 9.6);
  bandera(g, bando, 0, -74, 8, 5);
  return normalizar(g, 155);
};

/** Submarino clase Virginia: 115 m × 10 m, vela a proa y timones en cruz a popa. Navega en superficie. */
const submarino = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  const m = pintura('#25282B', 0.6, 0.2);
  // Casco: cilindro con proa redondeada y popa cónica (torno), medio hundido.
  revolucion(g, m, [[-57.5, 0], [-50, 2.6], [-38, 4.6], [-20, 5.1], [40, 5.1], [50, 4.6], [55, 3.2], [57.5, 0]], 18, 0, 1.2, 0.85);
  // Vela (torre) a proa con sus timones de inmersión.
  planta(g, m, simetrica([[0, 31], [1.6, 29], [1.8, 20], [0, 18.5]]), 7, 4.5);
  caja(g, m, 9, 2.2, 0.4, 0, 26, 9);
  // Timones de cola en cruz.
  caja(g, m, 13, 4, 0.5, 0, -52, 1.2);
  caja(g, m, 0.5, 4, 6, 0, -52, 2);
  caja(g, pintura(bando, 0.9, 0), 2, 3, 0.2, 0, 25, 11.6);
  return normalizar(g, 115);
};

/** Petrolero VLCC: 330 m × 60 m, casco negro y rojo, cubierta roja con tuberías y la acomodación blanca a popa. */
const petrolero = () => {
  const g = new THREE.Group();
  const casco = simetrica([[0, 165], [14, 158], [26, 140], [30, 110], [30, -150], [27, -162], [20, -165]]);
  planta(g, pintura(ROJO_FONDO), casco, 4, 0);
  planta(g, pintura('#1F2226'), casco, 18, 4);
  planta(g, pintura('#8C3B2C', 0.85), simetrica([[0, 163], [13, 156], [25, 139], [29, 110], [29, -148], [26, -160], [19, -163]]), 0.5, 22);
  // Tubería central y colectores a mitad de eslora.
  caja(g, pintura('#C9CCCF'), 2, 230, 1.5, 0, 0, 22.5);
  for (const y of [10, 5, 0]) caja(g, pintura('#C9CCCF'), 50, 1.2, 1.2, 0, y, 22.5);
  // Acomodación (puente) blanca a popa y chimenea.
  caja(g, pintura(BLANCO), 40, 18, 16, 0, -138, 22.5);
  caja(g, pintura(BLANCO), 30, 14, 8, 0, -138, 38.5);
  caja(g, pintura(CRISTAL, 0.3, 0.4), 44, 3, 2, 0, -130, 44);
  caja(g, pintura('#2B2E33'), 9, 10, 14, 0, -152, 22.5);
  return normalizar(g, 330);
};

/** Portacontenedores: 366 m × 51 m, casco oscuro y bloques de contenedores de colores; puente a popa. */
const portacontenedores = () => {
  const g = new THREE.Group();
  const casco = simetrica([[0, 183], [12, 172], [22, 150], [25.5, 110], [25.5, -165], [22, -180], [16, -183]]);
  planta(g, pintura(ROJO_FONDO), casco, 4, 0);
  planta(g, pintura('#1E2A3A'), casco, 20, 4);
  const colores = ['#B5543C', '#3E6E8E', '#C9A447', '#5D7F52', '#8A8F96', '#A2442F', '#2F4E6E', '#D1D3D4'];
  let n = 0;
  // Bahías de 40 pies (≈ 12,2 m) con pilas de altura variable, como un barco en servicio.
  for (let y = 150; y > -135; y -= 13.5) {
    if (y < -110 && y > -140) continue; // hueco del puente
    for (const x of [-17, -6, 6, 17]) {
      const alto = 8 + ((n * 37) % 5) * 2.6;
      caja(g, pintura(colores[(n * 7 + Math.floor(y)) % colores.length], 0.85), 10.5, 12.4, alto, x, y, 24);
      n++;
    }
  }
  caja(g, pintura(BLANCO), 32, 12, 30, 0, -125, 24);
  caja(g, pintura(CRISTAL, 0.3, 0.4), 50, 3, 2.5, 0, -120, 51);
  caja(g, pintura('#2B2E33'), 8, 8, 14, 0, -160, 24);
  return normalizar(g, 366);
};

/** Buque mercante genérico (granelero): para el tráfico mixto. */
const granelero = () => {
  const g = new THREE.Group();
  const casco = simetrica([[0, 112], [10, 104], [16, 85], [16, -100], [13, -112], [9, -114]]);
  planta(g, pintura(ROJO_FONDO), casco, 3, 0);
  planta(g, pintura('#2C3E50'), casco, 12, 3);
  for (let y = 80; y > -70; y -= 25) caja(g, pintura('#7A2E26', 0.85), 22, 18, 1.5, 0, y, 15);
  for (const y of [67, 42, 17, -8, -33]) caja(g, pintura('#C8C9C4'), 1, 1, 10, 0, y, 15);
  caja(g, pintura(BLANCO), 22, 12, 12, 0, -95, 15);
  caja(g, pintura(CRISTAL, 0.3, 0.4), 26, 2, 2, 0, -90, 25);
  return normalizar(g, 228);
};

// ── Tierra ─────────────────────────────────────────────────────────────────────────

/** Carro de combate principal (proporciones de un M1 Abrams): casco 7,9 m, torre plana y ancha, cañón de 5,3 m. */
const tanque = ({bando}: Pinturas) => {
  const g = new THREE.Group();
  const verde = pintura('#5B6146', 0.85);
  const oscuro = pintura('#2D2F2A', 0.9);
  // Orugas con faldones laterales.
  for (const x of [-1.5, 1.5]) caja(g, oscuro, 0.75, 7.6, 0.9, x, -0.1, 0.05);
  for (const x of [-1.85, 1.85]) caja(g, verde, 0.08, 7.2, 0.75, x, 0, 0.35);
  // Casco con el glacis inclinado a proa.
  planta(g, verde, [[-1.8, 3.95], [1.8, 3.95], [1.8, -3.95], [-1.8, -3.95]], 0.5, 0.8);
  const glacis = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.4, 0.35), verde);
  glacis.position.set(0, 3.5, 1.1);
  glacis.rotation.x = -0.9;
  g.add(glacis);
  // Torre: planta facetada, baja y ancha, un poco retrasada.
  planta(g, verde, simetrica([[0, 2.4], [1.1, 2.3], [1.85, 1.0], [1.85, -2.2], [1.4, -2.9], [0, -2.9]]), 0.75, 1.3);
  caja(g, oscuro, 0.5, 0.6, 0.35, 0.8, -0.4, 2.05);
  caja(g, oscuro, 0.4, 0.5, 0.3, -0.7, 0.2, 2.05);
  // Cañón de 120 mm con su manguito.
  revolucion(g, oscuro, [[2.3, 0.2], [2.9, 0.22], [3.0, 0.12], [7.6, 0.1], [7.7, 0.13]], 10, 0, 1.68);
  bandera(g, bando, -1.2, -2.5, 2.05, 1.6);
  return normalizar(g, 9.8);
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
  for (let k = 0; k < 4; k++) {
    const pala = caja(g, rotor, 0.5, 14.6, 0.06, 0, 0, 1.75);
    pala.rotation.z = (k * Math.PI) / 4 + 0.3;
  }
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
  tanque: 0.8, avion: 0.85, helicoptero: 0.8, 'dron-ala': 0.55, shahed: 0.6, misil: 0.6, dron: 0.5,
};
