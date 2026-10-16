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

/** Acero de los anillos soldados (cada ~1,8 m) con vetas verticales muy tenues. */
const texAcero = (vueltas: number, anillos: number) => {
  const t = lienzo(`acero|${anillos}`, 256, 512, (c, w, h) => {
    c.fillStyle = ACERO;
    c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) {
      c.fillStyle = `rgba(${azar() < 0.5 ? '255,255,255' : '60,64,68'},${0.015 + azar() * 0.02})`;
      c.fillRect(x, 0, 2, h);
    }
    c.fillStyle = 'rgba(70,74,78,0.16)';
    for (let i = 0; i <= anillos; i++) c.fillRect(0, Math.round((i / anillos) * h) - 1, w, 2);
  });
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(vueltas, 1);
  return t;
};

/**
 * Casco de Starship: media circunferencia de losetas negras (barlovento, hacia −y) y media de acero. La frontera de las
 * losetas es dentada (hexágonos), como en la nave real; los anillos de acero siguen visibles en el lado de sotavento.
 */
const texNave = (anillos: number) => lienzo(`nave|${anillos}`, 512, 512, (c, w, h) => {
  c.fillStyle = ACERO;
  c.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 2) {
    c.fillStyle = `rgba(${azar() < 0.5 ? '255,255,255' : '60,64,68'},${0.015 + azar() * 0.02})`;
    c.fillRect(x, 0, 2, h);
  }
  c.fillStyle = 'rgba(70,74,78,0.16)';
  for (let i = 0; i <= anillos; i++) c.fillRect(0, Math.round((i / anillos) * h) - 1, w, 2);
  // u = 0 en +z del torno (que tras girar es −y): las losetas cubren u ∈ [0, 0,25] ∪ [0,75, 1].
  const hex = 7;
  for (let y = 0; y < h + hex; y += hex * 0.86) {
    const fila = Math.round(y / (hex * 0.86));
    for (let x = 0; x < w + hex; x += hex) {
      const u = (x + (fila % 2) * hex * 0.5) / w;
      const borde = 0.25 + (Math.sin(y * 0.9) * 0.006);
      if (u > borde && u < 1 - borde) continue;
      const v = 0.13 + azar() * 0.05;
      c.fillStyle = `rgb(${Math.round(v * 255)},${Math.round(v * 262)},${Math.round(v * 270)})`;
      c.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + Math.PI / 6;
        c.lineTo(x + (fila % 2) * hex * 0.5 + Math.cos(a) * hex * 0.56, y + Math.sin(a) * hex * 0.56);
      }
      c.fill();
    }
  }
});

/** Aleta de rejilla (grid fin): marco con celdas huecas. */
const texRejilla = () => lienzo('rejilla', 128, 64, (c, w, h) => {
  c.clearRect(0, 0, w, h);
  c.strokeStyle = '#3C3F43';
  c.lineWidth = 3;
  for (let i = -h; i < w + h; i += 12) {
    c.beginPath();
    c.moveTo(i, 0);
    c.lineTo(i + h, h);
    c.moveTo(i + h, 0);
    c.lineTo(i, h);
    c.stroke();
  }
  c.lineWidth = 8;
  c.strokeRect(0, 0, w, h);
});

/** Celosía del anillo de separación en caliente (rejillas de escape verticales). */
const texAnillo = () => {
  const t = lienzo('anillo-caliente', 256, 64, (c, w, h) => {
    c.fillStyle = '#3A3D41';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#16181A';
    for (let x = 2; x < w; x += 8) c.fillRect(x, 10, 4, h - 20);
  });
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  return t;
};

/** Cara frontal del contenedor del lanzador: 20 tapas de celda (5 × 4) con su marca de rotura. */
const texCeldas = () => lienzo('celdas-tamir', 256, 200, (c, w, h) => {
  c.fillStyle = CAQUI_OSCURO;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
    const x = 16 + i * 46 + 21;
    const y = 12 + j * 46 + 21;
    c.fillStyle = '#3E3C2C';
    c.fillRect(x - 21, y - 21, 42, 42);
    c.fillStyle = '#B9B39A';
    c.beginPath();
    c.arc(x, y, 16, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(60,58,40,0.6)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x - 10, y - 10);
    c.lineTo(x + 10, y + 10);
    c.moveTo(x + 10, y - 10);
    c.lineTo(x - 10, y + 10);
    c.stroke();
  }
});

/** Antena AESA del radar: matriz de módulos. */
const texAntena = () => lienzo('aesa', 128, 160, (c, w, h) => {
  c.fillStyle = '#6E6C55';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(40,40,30,0.55)';
  c.lineWidth = 1;
  for (let x = 4; x < w; x += 8) {
    c.beginPath();
    c.moveTo(x, 4);
    c.lineTo(x, h - 4);
    c.stroke();
  }
  for (let y = 4; y < h; y += 8) {
    c.beginPath();
    c.moveTo(4, y);
    c.lineTo(w - 4, y);
    c.stroke();
  }
  c.lineWidth = 4;
  c.strokeStyle = '#4A4835';
  c.strokeRect(2, 2, w - 4, h - 4);
});

// ── Motores ─────────────────────────────────────────────────────────────────────

/** Tobera abierta (campana) con la boca en z = 0 y el cuello arriba. */
const tobera = (g: THREE.Object3D, rBoca: number, alto: number, x: number, y: number, z: number) => {
  const geo = new THREE.LatheGeometry([0, 0.25, 0.55, 1].map((k) =>
    new THREE.Vector2(rBoca * (0.38 + 0.62 * Math.pow(1 - k, 1.6)), k * alto)), 12).rotateX(Math.PI / 2);
  // Doble cara: desde abajo se ve el interior de la campana.
  const m = pintura('#8A8E94', 0.55, 0.2);
  m.side = THREE.DoubleSide;
  return poner(g, geo, m, x, y, z);
};

/** Posiciones de los 33 Raptor de Super Heavy (3 centrales, 10 en el anillo medio, 20 en el exterior), en metros. */
export const MOTORES_SUPER_HEAVY: [number, number][] = [
  ...[0, 1, 2].map((k) => [Math.cos((k * 2 * Math.PI) / 3) * 0.95, Math.sin((k * 2 * Math.PI) / 3) * 0.95] as [number, number]),
  ...Array.from({length: 10}, (_, k) => [Math.cos((k * 2 * Math.PI) / 10) * 2.35, Math.sin((k * 2 * Math.PI) / 10) * 2.35] as [number, number]),
  ...Array.from({length: 20}, (_, k) => [Math.cos(((k + 0.5) * 2 * Math.PI) / 20) * 3.75, Math.sin(((k + 0.5) * 2 * Math.PI) / 20) * 3.75] as [number, number]),
];

// ── Super Heavy ─────────────────────────────────────────────────────────────────

export const ALTO_SUPER_HEAVY = 71;
export const ALTO_STARSHIP = 52.1;
const R = 4.5;

/** Primera etapa Super Heavy (Bloque 2): 71 m × 9 m, 33 Raptor, 4 aletas de rejilla y anillo de separación en caliente. */
export const superHeavy = () => {
  const g = new THREE.Group();
  const acero = new THREE.MeshStandardMaterial({map: texAcero(2, 38), roughness: 0.55, metalness: 0.15});
  // Faldón de motores un pelo más oscuro (hollín del encendido), cuerpo y depósito.
  // Abierto por abajo: desde debajo se ven las 33 toberas.
  const faldon = cilindro(g, pintura(HOLLIN, 0.8), R, R, 3.2, 0, 0, 0, 40, true);
  (faldon.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  cilindro(g, acero, R, R, 63.8, 0, 0, 3.2, 40);
  // Anillo de separación en caliente: rejillas de escape oscuras, 4 m, y la cúpula de unión.
  const anillo = new THREE.MeshStandardMaterial({map: texAnillo(), roughness: 0.7});
  cilindro(g, anillo, R, R, 4, 0, 0, 67, 40, true);
  poner(g, new THREE.CircleGeometry(R, 40), pintura('#3A3D41', 0.8), 0, 0, 71);
  // Bandas: piso de motores (sólo se ve desde abajo) con las 33 toberas.
  poner(g, new THREE.CircleGeometry(R * 0.98, 40).rotateX(Math.PI), pintura('#1E2023', 0.9), 0, 0, 1.6);
  for (const [x, y] of MOTORES_SUPER_HEAVY) tobera(g, 0.62, 1.6, x, y, 0);
  // Quillas aerodinámicas (chines) a ambos costados.
  for (const s of [-1, 1]) caja(g, pintura(ACERO_OSCURO, 0.7), 0.5, 0.9, 54, s * (R + 0.2), 0, 6);
  // Cuatro aletas de rejilla bajo el anillo (en X), sobre un muñón.
  const rejilla = new THREE.MeshStandardMaterial({map: texRejilla(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide,
    roughness: 0.7, color: '#FFFFFF'});
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const f = new THREE.Group();
    caja(f, pintura('#3C3F43', 0.7), 0.5, 0.5, 1.2, 0.35, 0, -0.6).rotation.y = Math.PI / 2;
    const p = poner(f, new THREE.PlaneGeometry(4.2, 2.6), rejilla, 2.6, 0, 0);
    p.rotation.x = Math.PI / 2 + 0.25;
    p.rotation.order = 'ZXY';
    // Marco (las aletas reales tienen un borde grueso).
    poner(f, new THREE.BoxGeometry(4.3, 0.3, 0.18), pintura('#3C3F43', 0.7), 2.6, 0, 1.3);
    poner(f, new THREE.BoxGeometry(4.3, 0.3, 0.18), pintura('#3C3F43', 0.7), 2.6, 0, -1.3);
    f.position.set(Math.cos(a) * R, Math.sin(a) * R, 64.5);
    f.rotation.z = a;
    g.add(f);
  }
  g.userData = {alto: ALTO_SUPER_HEAVY, radio: R};
  return g;
};

// ── Starship ────────────────────────────────────────────────────────────────────

/** Segunda etapa Starship (Bloque 2): 52,1 m × 9 m, losetas en barlovento (−y), 2 alerones de proa y 2 de popa. */
export const starship = () => {
  const g = new THREE.Group();
  const casco = new THREE.MeshStandardMaterial({map: texNave(20), roughness: 0.55, metalness: 0.15});
  // Cuerpo cilíndrico (0–33 m) y ojiva (33–52,1 m) con el mismo lienzo: las losetas siguen hasta la punta.
  torno(g, casco, [[0, R], [33, R]], 40);
  const ojiva: [number, number][] = [];
  for (let i = 0; i <= 10; i++) {
    const k = i / 10;
    ojiva.push([33 + k * 19.1, R * Math.sqrt(Math.max(0, 1 - Math.pow(k, 1.9))) * (k < 0.98 ? 1 : 0.4)]);
  }
  torno(g, casco, ojiva, 40);
  poner(g, new THREE.CircleGeometry(R, 40).rotateX(Math.PI), pintura('#2E3034', 0.9), 0, 0, 0.6);
  // Seis motores: tres Raptor de nivel del mar (centro) y tres RVac de campana grande (fuera).
  for (let k = 0; k < 3; k++) {
    const a = (k * 2 * Math.PI) / 3;
    tobera(g, 0.62, 1.6, Math.cos(a) * 1.0, Math.sin(a) * 1.0, -0.6);
    tobera(g, 1.15, 2.6, Math.cos(a + Math.PI / 3) * 3.0, Math.sin(a + Math.PI / 3) * 3.0, -1.6);
  }
  // Alerones: placas negras (losetas) en los costados, un poco hacia barlovento, como en la nave.
  const negro = pintura(LOSETA, 0.9);
  for (const s of [-1, 1]) {
    const popa = poner(g, placa([[0, 0], [3.6, 0.6], [3.6, 10.5], [0, 12.5]], 0.45), negro);
    popa.rotation.set(Math.PI / 2, s < 0 ? Math.PI : 0, 0);
    popa.position.set(s * (R - 0.2), -0.8, 1.2);
    const proa = poner(g, placa([[0, 0], [2.2, 0.9], [1.6, 6.2], [0, 7.6]], 0.35), negro);
    proa.rotation.set(Math.PI / 2, s < 0 ? Math.PI : 0, 0);
    proa.position.set(s * (R * 0.78 - 0.1), -1.2, 37);
  }
  g.userData = {alto: ALTO_STARSHIP, radio: R};
  return g;
};

/** Cohete completo apilado (Super Heavy + Starship): 123 m. */
export const pilaStarship = () => {
  const g = new THREE.Group();
  const b = superHeavy();
  const s = starship();
  s.position.z = ALTO_SUPER_HEAVY;
  g.add(b, s);
  g.userData = {alto: ALTO_SUPER_HEAVY + ALTO_STARSHIP, radio: R, booster: b, nave: s};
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
  const m = pintura(TORRE, 0.85);
  const claro = pintura('#7A7E82', 0.85);
  const L = 12;
  const cx = 24;
  const alto = 135;
  const esquinas: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sy] of esquinas) caja(g, m, 1.3, 1.3, alto, cx + (sx * L) / 2, (sy * L) / 2, 0);
  // Tramos de 9 m con riostras en X en cada cara.
  const tramo = 9;
  for (let z = 0; z < alto - 1; z += tramo) {
    for (let k = 0; k < 4; k++) {
      const [ax, ay] = esquinas[k];
      const [bx, by] = esquinas[(k + 1) % 4];
      const a = new THREE.Vector3(cx + (ax * L) / 2, (ay * L) / 2, z);
      const b = new THREE.Vector3(cx + (bx * L) / 2, (by * L) / 2, z);
      barra(g, m, a, b, 0.6);
      barra(g, m, a, b.clone().setZ(z + tramo), 0.35);
      barra(g, m, b, a.clone().setZ(z + tramo), 0.35);
    }
  }
  caja(g, m, L + 1.4, L + 1.4, 1.2, cx, 0, alto - 1.2);
  // Pararrayos.
  cilindro(g, claro, 0.35, 0.12, 10, cx, 0, alto, 6);
  // Carro y palillos (a la altura de recoger la nave: ~ 100 m), abiertos 35°.
  caja(g, claro, L + 3, L + 3, 7, cx, 0, 96);
  for (const s of [-1, 1]) {
    const brazo = new THREE.Group();
    caja(brazo, claro, 34, 2.4, 3.6, -17, 0, 0);
    caja(brazo, m, 3, 1.6, 0.8, -32, s * -1.5, 1.2); // carriles de apoyo
    brazo.position.set(cx - L / 2 - 0.5, s * 4.5, 97.5);
    brazo.rotation.z = s * 0.6;
    g.add(brazo);
  }
  // Brazo de la nave (quick disconnect) a ~ 120 m, hacia el cohete.
  caja(g, m, 15, 2.6, 2.6, cx - L / 2 - 7.5, 0, 117);
  // Mesa de lanzamiento: anillo sobre seis patas, con el escudo de llamas (hormigón) debajo.
  const mesa = new THREE.Shape();
  mesa.absarc(0, 0, 9.5, 0, Math.PI * 2, false);
  mesa.holes.push(new THREE.Path().absarc(0, 0, 5.2, 0, Math.PI * 2, true) as unknown as THREE.Path);
  poner(g, new THREE.ExtrudeGeometry(mesa, {depth: 4, bevelEnabled: false, curveSegments: 24}), claro, 0, 0, ALTO_MESA - 4);
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3 + Math.PI / 6;
    const pata = caja(g, m, 2.4, 2.4, ALTO_MESA - 4, Math.cos(a) * 8.6, Math.sin(a) * 8.6, 0);
    pata.rotation.z = a;
  }
  // Losa de hormigón y la placa de acero refrigerada (deflector) bajo la mesa.
  cilindro(g, pintura('#B8B2A6', 0.95), 26, 26, 0.6, 0, 0, 0, 36);
  cilindro(g, pintura('#5A5E62', 0.6, 0.2), 9, 9, 0.8, 0, 0, 0.6, 24);
  // Depósitos del parque de combustible, en segundo plano al sur (esferas y cilindros tumbados de ~ 4 m).
  for (let k = 0; k < 4; k++) {
    const t = poner(g, new THREE.CylinderGeometry(3, 3, 24, 16), pintura('#E2E0DA', 0.6), -26 + k * 8, -48, 3);
    t.rotation.z = 0;
  }
  g.userData = {alto: 145, ancho: L};
  return g;
};

// ── Cúpula de Hierro ────────────────────────────────────────────────────────────

/** Rueda (eje x) apoyada en el suelo. */
const rueda = (g: THREE.Object3D, r: number, ancho: number, x: number, y: number) => {
  const o = poner(g, new THREE.CylinderGeometry(r, r, ancho, 14).rotateZ(Math.PI / 2), pintura(NEUMATICO, 0.95), x, y, r);
  poner(g, new THREE.CylinderGeometry(r * 0.5, r * 0.5, ancho + 0.04, 10).rotateZ(Math.PI / 2), pintura(CAQUI_OSCURO), x, y, r);
  return o;
};

/** Elevación del contenedor del lanzador (grados) en posición de tiro. */
export const ELEVACION_LANZADOR = 55;

/**
 * Lanzador remolcado de la Cúpula de Hierro: remolque de dos ejes con cuatro gatos estabilizadores y el contenedor de
 * 20 Tamir (5 × 4 celdas) alzado en posición de tiro. Morro del remolque hacia +y; el contenedor apunta hacia +y.
 * Medidas del remolque y del contenedor: estimadas (no publicadas). `userData.boca` da la posición de la boca de las
 * celdas y `userData.dir`, la dirección de salida de los Tamir, en metros del modelo.
 */
export const lanzadorCupula = (elevacion = ELEVACION_LANZADOR) => {
  const g = new THREE.Group();
  const m = pintura(CAQUI, 0.85);
  const osc = pintura(CAQUI_OSCURO, 0.85);
  // Remolque: chasis, plataforma y lanza de enganche.
  caja(g, osc, 2.0, 7.6, 0.35, 0, 0, 0.9);
  caja(g, m, 2.45, 6.4, 0.25, 0, -0.4, 1.25);
  caja(g, osc, 0.25, 2.2, 0.2, 0, 4.8, 0.95);
  for (const x of [-1.08, 1.08]) for (const y of [-2.5, -1.4]) rueda(g, 0.55, 0.42, x, y);
  // Gatos estabilizadores en las cuatro esquinas, con su zapata.
  for (const x of [-1.5, 1.5]) for (const y of [-3.4, 2.8]) {
    caja(g, osc, 0.18, 0.18, 1.2, x, y, 0.1);
    caja(g, osc, 0.5, 0.5, 0.1, x, y, 0);
    caja(g, osc, 0.5, 0.2, 0.2, x * 0.85, y, 1.0);
  }
  // Armario de electrónica y generador, delante.
  caja(g, m, 2.2, 1.2, 1.3, 0, 2.5, 1.5);
  // Contenedor: 3,6 m de largo, cara de 2,1 × 1,7 m, girando sobre un pivote trasero.
  const cont = new THREE.Group();
  const lado = pintura(CAQUI, 0.8);
  const frente = new THREE.MeshStandardMaterial({map: texCeldas(), roughness: 0.85, flatShading: true});
  const geo = new THREE.BoxGeometry(2.1, 3.6, 1.7).translate(0, 1.8, 0.85);
  // Caras de la caja: +x, −x, +y (boca), −y, +z, −z.
  cont.add(new THREE.Mesh(geo, [lado, lado, frente, lado, lado, lado]));
  // Nervios de refuerzo.
  for (const y of [0.5, 1.8, 3.1]) caja(cont, osc, 2.18, 0.15, 1.78, 0, y, -0.04);
  cont.rotation.x = (elevacion * Math.PI) / 180;
  cont.position.set(0, -2.6, 1.45);
  g.add(cont);
  // Gato hidráulico de elevación.
  barra(g, osc, new THREE.Vector3(0, -0.2, 1.4), new THREE.Vector3(0, -2.6 + Math.cos(cont.rotation.x) * 1.7,
    1.45 + Math.sin(cont.rotation.x) * 1.7), 0.22);
  const e = cont.rotation.x;
  g.userData = {
    largo: 8,
    boca: new THREE.Vector3(0, -2.6 + Math.cos(e) * 3.6 - Math.sin(e) * 0.85, 1.45 + Math.sin(e) * 3.6 + Math.cos(e) * 0.85),
    dir: new THREE.Vector3(0, Math.cos(e), Math.sin(e)),
  };
  return g;
};

/**
 * Radar EL/M-2084 (MMR): antena plana de barrido electrónico sobre un plato giratorio, inclinada 15° hacia atrás, en
 * un remolque con su caseta. La cara mira hacia +y. Dimensiones estimadas (no publicadas).
 */
export const radarCupula = () => {
  const g = new THREE.Group();
  const m = pintura(CAQUI, 0.85);
  const osc = pintura(CAQUI_OSCURO, 0.85);
  caja(g, osc, 2.2, 7.0, 0.35, 0, 0, 0.9);
  caja(g, m, 2.45, 6.6, 0.3, 0, 0, 1.25);
  for (const x of [-1.08, 1.08]) for (const y of [-2.4, -1.3]) rueda(g, 0.55, 0.42, x, y);
  for (const x of [-1.5, 1.5]) for (const y of [-3.1, 3.0]) {
    caja(g, osc, 0.18, 0.18, 1.2, x, y, 0.1);
    caja(g, osc, 0.5, 0.5, 0.1, x, y, 0);
  }
  // Caseta del equipo (refrigeración y fuentes) y el pedestal giratorio.
  caja(g, m, 2.3, 2.4, 1.9, 0, 2.0, 1.55);
  cilindro(g, osc, 0.75, 0.6, 0.7, 0, -1.2, 1.55, 14);
  // Antena: panel de 3,0 × 4,2 m con su marco y el bastidor trasero.
  const ant = new THREE.Group();
  const cara = new THREE.MeshStandardMaterial({map: texAntena(), roughness: 0.8, flatShading: true});
  const geo = new THREE.BoxGeometry(3.0, 0.35, 4.2).translate(0, 0, 2.1);
  ant.add(new THREE.Mesh(geo, [m, m, cara, m, m, m]));
  caja(ant, osc, 2.2, 0.6, 3.0, 0, -0.45, 0.6);
  ant.rotation.x = (-15 * Math.PI) / 180;
  ant.position.set(0, -1.2, 2.25);
  g.add(ant);
  g.userData = {largo: 7.4};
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
  'cupula-radar': () => normalizar(radarCupula(), 7.4),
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
