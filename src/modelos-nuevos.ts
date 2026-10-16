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
  g.addColorStop(0.5, '#FBFAF6');
  g.addColorStop(0.53, '#DDD4C2');
  g.addColorStop(0.75, '#BDB19C');
  g.addColorStop(1, '#8E8472');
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
  escarcha?: [number, number];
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
    c.fillStyle = tipo === 'color' ? '#D3D7DB' : tipo === 'orm' ? 'rgb(255,78,235)' : '#808080';
    c.fillRect(0, 0, W, H);
    // Chapas: cada anillo, con 6 chapas a lo ancho (juntas verticales desfasadas entre anillos).
    for (let i = 0; i < o.anillos; i++) {
      const y0 = fila((i + 1) / o.anillos);
      const y1 = fila(i / o.anillos);
      const desfase = az(i, 1) * W;
      for (let k = 0; k < 6; k++) {
        const x0 = (desfase + (k * W) / 6) % W;
        const tono = az(i * 7 + k, 2);
        if (tipo === 'color') c.fillStyle = `rgba(${tono < 0.5 ? '255,255,255' : '70,76,84'},${0.04 + az(i * 7 + k, 3) * 0.06})`;
        else if (tipo === 'orm') c.fillStyle = `rgba(255,${50 + Math.round(az(i * 7 + k, 3) * 40)},235,0.6)`;
        else c.fillStyle = 'rgba(128,128,128,0)';
        c.fillRect(x0, y0, W / 6, y1 - y0);
        if (x0 + W / 6 > W) c.fillRect(x0 - W, y0, W / 6, y1 - y0);
        // Junta vertical.
        c.fillStyle = tipo === 'color' ? 'rgba(80,86,92,0.35)' : tipo === 'orm' ? 'rgb(255,120,220)' : '#9A9A9A';
        c.fillRect(x0, y0, 1.5, y1 - y0);
      }
      // Cordón de soldadura circunferencial: línea oscura con brillo al lado (y en relieve).
      c.fillStyle = tipo === 'color' ? 'rgba(70,74,80,0.55)' : tipo === 'orm' ? 'rgb(255,130,210)' : '#B4B4B4';
      c.fillRect(0, y0 - 1, W, 2.5);
      if (tipo === 'color') {
        c.fillStyle = 'rgba(255,255,255,0.35)';
        c.fillRect(0, y0 + 1.5, W, 1);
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
    if (o.escarcha) {
      const [a, b] = o.escarcha;
      for (let x = 0; x < W; x += 3) {
        const arriba = fila(b) + Math.sin(x * 0.07) * 10 + az(x, 6) * 14;
        const abajo = fila(a) - Math.sin(x * 0.05 + 2) * 8 - az(x, 7) * 30;
        if (tipo === 'color') c.fillStyle = `rgba(240,244,248,${0.45 + az(x, 8) * 0.35})`;
        else if (tipo === 'orm') c.fillStyle = `rgba(255,225,15,${0.45 + az(x, 8) * 0.35})`;
        else c.fillStyle = `rgb(${140 + Math.round(az(x, 8) * 40)},${140 + Math.round(az(x, 8) * 40)},${140 + Math.round(az(x, 8) * 40)})`;
        c.fillRect(x, arriba, 3, abajo - arriba);
      }
      // Estrías horizontales: la escarcha se acumula en bandas sobre los refuerzos interiores del depósito.
      if (tipo === 'color') {
        for (let y = fila(b); y < fila(a); y += 3) {
          c.fillStyle = `rgba(${az(y, 13) < 0.5 ? '255,255,255' : '170,178,186'},${0.08 + az(y, 14) * 0.14})`;
          c.fillRect(0, y, W, 1.5);
        }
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
    bumpMap: t.relieve, bumpScale: 0.8, envMap: entornoAcero(), envMapIntensity: 1.25});
};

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
  // 64 m de depósitos: escarcha en el de oxígeno (abajo) con los depósitos llenos, hollín sobre el faldón.
  const acero = matCasco('super-heavy', {anillos: 35, hollin: 0.1, escarcha: [0.05, 0.42], hollinArriba: 0.03});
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

/**
 * Chapa militar: gris neutro que el color del material tiñe (caqui), con manchas de tono suaves (pintura retocada y
 * polvo), juntas de panel, remaches en las juntas y polvo en la parte baja. Una sola textura para todo el equipo.
 */
const texChapa = () => {
  const t = lienzo('chapa-militar', 256, 256, (c, w, h) => {
    semilla = 41;
    c.fillStyle = '#D2D2CE';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const x = azar() * w;
      const y = azar() * h;
      const r = 20 + azar() * 50;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      const claro = azar() < 0.5;
      g.addColorStop(0, claro ? 'rgba(255,255,240,0.16)' : 'rgba(70,64,40,0.14)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    // Juntas de panel y remaches.
    for (const x of [0, 128]) {
      c.fillStyle = 'rgba(40,38,28,0.45)';
      c.fillRect(x, 0, 2, h);
      c.fillStyle = 'rgba(255,255,240,0.25)';
      c.fillRect(x + 2, 0, 1, h);
      for (let y = 6; y < h; y += 14) {
        c.fillStyle = 'rgba(40,38,28,0.5)';
        c.beginPath();
        c.arc(x + 6, y, 1.6, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.fillStyle = 'rgba(40,38,28,0.4)';
    c.fillRect(0, 0, w, 2);
    // Polvo abajo.
    const g = c.createLinearGradient(0, h, 0, h * 0.6);
    g.addColorStop(0, 'rgba(160,140,100,0.35)');
    g.addColorStop(1, 'rgba(160,140,100,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  return t;
};
const chapas = new Map<string, THREE.MeshStandardMaterial>();
/** Material de chapa militar teñido (caché por color). */
const chapa = (color: string, rugosidad = 0.78) => {
  let m = chapas.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({color, map: texChapa(), roughness: rugosidad, metalness: 0.12, envMap: entornoAcero(),
      envMapIntensity: 0.35});
    chapas.set(color, m);
  }
  return m;
};
const cromo = () => pintura('#C9CDD2', 0.2, 0.95, false);
const matCromo = () => {
  const m = cromo() as THREE.MeshStandardMaterial;
  m.envMap = entornoAcero();
  return m;
};

/** Cilindro entre dos puntos (vástagos, tubos de gato). */
const cilindroEntre = (g: THREE.Object3D, mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r: number, lados = 10) => {
  const d = new THREE.Vector3().subVectors(b, a);
  const o = poner(g, new THREE.CylinderGeometry(r, r, d.length(), lados), mat);
  o.position.copy(a).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return o;
};

/** Cable negro colgando por unos puntos (TubeGeometry). */
const cable = (g: THREE.Object3D, puntos: [number, number, number][], r = 0.025) =>
  poner(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(puntos.map(([x, y, z]) => new THREE.Vector3(x, y, z))), 24, r, 5),
    pintura('#1C1D1F', 0.7));

/**
 * Rueda (eje x) apoyada en el suelo: neumático todoterreno de perfil redondeado (torno), llanta con aro, buje y 8
 * tuercas. `lado` = −1 a babor, 1 a estribor (la llanta mira hacia fuera).
 */
const rueda = (g: THREE.Object3D, r: number, ancho: number, x: number, y: number, lado = Math.sign(x) || 1) => {
  const w = ancho / 2;
  const perfil: [number, number][] = [[-w, r * 0.62], [-w, r * 0.86], [-w * 0.85, r * 0.97], [-w * 0.5, r], [w * 0.5, r],
    [w * 0.85, r * 0.97], [w, r * 0.86], [w, r * 0.62]];
  const n = poner(g, new THREE.LatheGeometry(perfil.map(([a, b]) => new THREE.Vector2(b, a)), 20).rotateZ(Math.PI / 2),
    pintura(NEUMATICO, 0.92), x, y, r);
  // Tacos: anillos de banda de rodadura (relieve barato).
  for (const k of [-0.5, 0, 0.5]) {
    poner(g, new THREE.TorusGeometry(r * 0.995, 0.02, 4, 20).rotateY(Math.PI / 2), pintura('#232426', 0.95), x + k * w, y, r);
  }
  const llanta = chapa(CAQUI_OSCURO);
  poner(g, new THREE.CylinderGeometry(r * 0.6, r * 0.6, ancho * 0.9, 18).rotateZ(Math.PI / 2), llanta, x, y, r);
  poner(g, new THREE.CylinderGeometry(r * 0.24, r * 0.3, 0.08, 12).rotateZ(-lado * Math.PI / 2), pintura('#4A4835', 0.6, 0.3),
    x + lado * (w * 0.9 + 0.03), y, r);
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    poner(g, new THREE.CylinderGeometry(0.022, 0.022, 0.05, 6).rotateZ(Math.PI / 2), pintura('#2E2D24', 0.5, 0.4),
      x + lado * (w * 0.9 + 0.05), y + Math.cos(a) * r * 0.36, r + Math.sin(a) * r * 0.36);
  }
  return n;
};

/** Gato estabilizador: viga que sale del chasis, cilindro con su vástago y zapata redonda en el suelo. */
const estabilizador = (g: THREE.Object3D, x0: number, x1: number, y: number, zViga: number) => {
  const osc = chapa(CAQUI_OSCURO);
  caja(g, osc, Math.abs(x1 - x0), 0.22, 0.22, (x0 + x1) / 2, y, zViga);
  cilindro(g, osc, 0.11, 0.11, 0.7, x1, y, zViga - 0.45, 10);
  cilindro(g, matCromo(), 0.06, 0.06, zViga - 0.25, x1, y, 0.1, 8);
  cilindro(g, osc, 0.32, 0.28, 0.08, x1, y, 0, 16);
};

/** Elevación del contenedor del lanzador (grados) en posición de tiro. */
export const ELEVACION_LANZADOR = 55;

/**
 * Lanzador remolcado de la Cúpula de Hierro: remolque de dos ejes (vigas, travesaños, guardabarros, lanza en A con su
 * anilla y rueda jockey), cuatro estabilizadores con zapata, armario de electrónica con rejillas y mástil de radio,
 * cables, y el contenedor de 20 Tamir (5 × 4 celdas con sus tapas) alzado en posición de tiro sobre un muñón trasero y
 * dos cilindros hidráulicos de vástago cromado. Morro del remolque hacia +y; el contenedor apunta hacia +y.
 * Medidas del remolque y del contenedor: estimadas sobre fotografías (no publicadas). `userData.boca` da la posición
 * de la boca de las celdas y `userData.dir`, la dirección de salida de los Tamir, en metros del modelo.
 */
export const lanzadorCupula = (elevacion = ELEVACION_LANZADOR) => {
  const g = new THREE.Group();
  const m = chapa(CAQUI);
  const osc = chapa(CAQUI_OSCURO);
  // Chasis: dos largueros, travesaños, plataforma con canto y guardabarros.
  for (const x of [-0.55, 0.55]) caja(g, osc, 0.22, 7.2, 0.4, x, -0.2, 0.8);
  for (const y of [-3.4, -2.0, -0.6, 0.8, 2.2, 3.2]) caja(g, osc, 1.3, 0.14, 0.25, 0, y, 0.88);
  caja(g, m, 2.45, 6.6, 0.12, 0, -0.4, 1.2);
  caja(g, osc, 2.5, 6.65, 0.08, 0, -0.4, 1.14);
  for (const x of [-1.08, 1.08]) {
    const guard = poner(g, new THREE.CylinderGeometry(0.66, 0.66, 0.48, 16, 1, true, -Math.PI / 2 - 0.9, 1.8)
      .rotateZ(Math.PI / 2).rotateX(0), osc, x, -1.95, 0.55);
    guard.rotation.x = 0;
    for (const y of [-2.5, -1.4]) rueda(g, 0.55, 0.42, x, y);
  }
  // Lanza en A, anilla y rueda jockey.
  barra(g, osc, new THREE.Vector3(-0.55, 3.4, 0.85), new THREE.Vector3(0, 5.2, 0.75), 0.14);
  barra(g, osc, new THREE.Vector3(0.55, 3.4, 0.85), new THREE.Vector3(0, 5.2, 0.75), 0.14);
  poner(g, new THREE.TorusGeometry(0.12, 0.035, 6, 14), pintura('#3A3A30', 0.5, 0.4), 0, 5.32, 0.75);
  cilindro(g, osc, 0.05, 0.05, 0.55, 0.25, 4.5, 0.25, 8);
  poner(g, new THREE.CylinderGeometry(0.14, 0.14, 0.1, 12).rotateZ(Math.PI / 2), pintura(NEUMATICO, 0.9), 0.25, 4.5, 0.14);
  // Estabilizadores.
  for (const y of [-3.3, 2.7]) for (const s of [-1, 1]) estabilizador(g, s * 0.6, s * 1.75, y, 1.0);
  // Armario de electrónica y generador, con rejillas, asas, luz y mástil.
  caja(g, m, 2.2, 1.3, 1.35, 0, 2.55, 1.26);
  for (let k = 0; k < 6; k++) caja(g, pintura('#3A392C', 0.9), 0.04, 0.9, 0.05, 1.12, 2.55, 1.5 + k * 0.15);
  caja(g, osc, 2.24, 1.34, 0.08, 0, 2.55, 2.6);
  for (const x of [-0.6, 0.6]) caja(g, pintura('#2E2D24', 0.6, 0.3), 0.3, 0.04, 0.04, x, 3.22, 2.0);
  cilindro(g, osc, 0.03, 0.02, 2.2, -0.9, 2.9, 2.68, 6);
  // Contenedor: 3,6 m de largo, cara de 2,1 × 1,7 m, girando sobre un muñón trasero.
  const cont = new THREE.Group();
  const geo = new THREE.BoxGeometry(2.1, 3.6, 1.7).translate(0, 1.8, 0.85);
  const cara = pintura('#3D3B2D', 0.85);
  // Caras de la caja: +x, −x, +y (boca), −y, +z, −z.
  cont.add(new THREE.Mesh(geo, [m, m, cara, m, m, m]));
  // Nervios de refuerzo y cáncamos de izado.
  for (const y of [0.4, 1.4, 2.4, 3.3]) caja(cont, osc, 2.18, 0.12, 1.78, 0, y, -0.04);
  for (const x of [-1, 1]) for (const y of [0.3, 3.3]) caja(cont, pintura('#2E2D24', 0.6, 0.3), 0.1, 0.18, 0.12, x * 0.98, y, 1.72);
  // Marco de la boca y 20 tapas de celda (5 × 4) con su rejilla.
  const boca = new THREE.Group();
  for (const [w, h, x, z] of [[2.16, 0.1, 0, 1.66], [2.16, 0.1, 0, -0.04], [0.1, 1.7, 1.03, 0.83], [0.1, 1.7, -1.03, 0.83]] as const) {
    caja(boca, osc, w, 0.12, h, x, 3.62, z - h / 2 + (h > 1 ? 0 : 0.05));
  }
  for (let i = 0; i < 4; i++) caja(boca, osc, 0.04, 0.06, 1.6, -0.8 + (i + 0.5) * 0.4 - 0.2 + 0.2, 3.62, 0.05);
  for (let j = 0; j < 3; j++) caja(boca, osc, 2.0, 0.06, 0.04, 0, 3.62, 0.43 + j * 0.4);
  const tapa = pintura('#BDB7A0', 0.8);
  const tapaGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.05, 14);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
    const o = poner(boca, tapaGeo, tapa, -0.8 + i * 0.4, 3.61, 0.25 + j * 0.4);
    o.rotation.x = 0;
  }
  cont.add(boca);
  // Muñón trasero.
  poner(cont, new THREE.CylinderGeometry(0.16, 0.16, 2.3, 12).rotateZ(Math.PI / 2), osc, 0, 0.15, 0.1);
  cont.rotation.x = (elevacion * Math.PI) / 180;
  cont.position.set(0, -2.6, 1.45);
  g.add(cont);
  // Soportes del muñón.
  for (const x of [-1.1, 1.1]) caja(g, osc, 0.18, 0.5, 0.4, x, -2.45, 1.25);
  // Cilindros hidráulicos de elevación: camisa caqui y vástago cromado hasta el vientre del contenedor.
  const e = cont.rotation.x;
  const enCont = (yl: number, zl: number) => new THREE.Vector3(0, -2.6 + Math.cos(e) * yl - Math.sin(e) * zl, 1.45 + Math.sin(e) * yl + Math.cos(e) * zl);
  for (const x of [-0.75, 0.75]) {
    const base = new THREE.Vector3(x, -0.4, 1.3);
    const fin = enCont(1.9, -0.05).setX(x);
    const medio = base.clone().lerp(fin, 0.55);
    cilindroEntre(g, osc, base, medio, 0.1, 12);
    cilindroEntre(g, matCromo(), medio, fin, 0.055, 10);
    caja(g, osc, 0.2, 0.25, 0.15, x, -0.4, 1.24);
  }
  // Cables: del armario al contenedor y al suelo (al puesto de mando).
  cable(g, [[0.8, 1.9, 1.5], [0.9, 0.6, 1.3], [0.85, -1.6, 1.35], [0.7, -2.4, 1.55]]);
  cable(g, [[-1.0, 2.6, 1.3], [-1.3, 2.4, 0.6], [-1.6, 2.2, 0.03], [-3.5, 2.6, 0.03], [-6, 3.2, 0.03]]);
  g.userData = {
    largo: 8,
    boca: enCont(3.6, 0.85),
    dir: new THREE.Vector3(0, Math.cos(e), Math.sin(e)),
  };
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
 * Radar EL/M-2084 (MMR) sobre camión 6 × 6 de cabina avanzada: cabina con parabrisas, rejilla, faros, retrovisores y
 * paragolpes; tres ejes; caseta de equipo con rejillas de refrigeración; y la antena plana de barrido electrónico
 * (24 × 30 módulos) con su marco, bastidor trasero en celosía y plato giratorio, inclinada 15° hacia atrás. La cara
 * mira hacia +y (adelante). Dimensiones estimadas sobre fotografías (no publicadas).
 */
export const radarCupula = () => {
  const g = new THREE.Group();
  const m = chapa(CAQUI);
  const osc = chapa(CAQUI_OSCURO);
  const vidrio = new THREE.MeshStandardMaterial({color: '#1E262C', roughness: 0.08, metalness: 0.6, envMap: entornoAcero(),
    side: THREE.DoubleSide});
  // Bastidor y ejes (uno delantero, dos traseros).
  for (const x of [-0.5, 0.5]) caja(g, osc, 0.2, 8.6, 0.35, x, 0, 0.75);
  for (const [y, dobles] of [[2.9, false], [-1.4, true], [-2.75, true]] as const) {
    for (const x of [-1.05, 1.05]) rueda(g, 0.6, dobles ? 0.5 : 0.42, x, y);
    caja(g, osc, 1.8, 0.16, 0.16, 0, y, 0.52);
  }
  // Guardabarros traseros y depósito/cajas laterales.
  for (const x of [-1.1, 1.1]) {
    caja(g, osc, 0.55, 2.6, 0.06, x, -2.05, 1.32);
    caja(g, m, 0.4, 1.0, 0.5, x * 0.95, 0.9, 0.55);
  }
  // Cabina avanzada: caja con la frente inclinada, parabrisas, rejilla, faros, paragolpes, escalones y retrovisores.
  const cab = new THREE.Group();
  caja(cab, m, 2.45, 1.9, 1.1, 0, 0, 0);
  tronco(cab, m, 2.45, 1.9, 1.0, 0, -0.08, 1.1);
  // Parabrisas sobre la frente inclinada (de y = 0,95 abajo a 0,57 arriba: 0,36 rad).
  const parabrisas = poner(cab, new THREE.PlaneGeometry(2.1, 0.8), vidrio, 0, 0.79, 1.58);
  parabrisas.rotation.x = -(Math.PI / 2 - 0.36);
  for (const x of [-1.23, 1.23]) {
    const v = poner(cab, new THREE.PlaneGeometry(0.9, 0.55), vidrio, x * 0.985, 0.25, 1.55);
    v.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2;
    caja(cab, pintura('#2E2D24', 0.6, 0.3), 0.05, 0.05, 0.5, x * 1.12, 0.95, 1.3);
    caja(cab, pintura('#1E1F20', 0.4, 0.4), 0.08, 0.2, 0.32, x * 1.18, 1.0, 1.55);
  }
  for (let k = 0; k < 5; k++) caja(cab, pintura('#2A2A22', 0.8), 1.2, 0.04, 0.05, 0, 0.96, 0.25 + k * 0.12);
  for (const x of [-0.95, 0.95]) {
    const faro = poner(cab, new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12).rotateX(Math.PI / 2), pintura('#E8E4D0', 0.2, 0.3), x, 0.97, 0.45);
    faro.rotation.x = Math.PI / 2;
  }
  caja(cab, osc, 2.5, 0.2, 0.3, 0, 1.0, -0.2);
  for (const x of [-1.05, 1.05]) caja(cab, osc, 0.35, 0.25, 0.04, x, 0.85, -0.05);
  cab.position.set(0, 3.25, 1.0);
  g.add(cab);
  // Caseta de equipo con rejillas.
  caja(g, m, 2.4, 2.2, 1.9, 0, 1.0, 0.95);
  caja(g, osc, 2.44, 2.24, 0.08, 0, 1.0, 2.85);
  for (let k = 0; k < 8; k++) caja(g, pintura('#3A392C', 0.9), 0.04, 1.6, 0.05, -1.21, 1.0, 1.3 + k * 0.14);
  caja(g, pintura('#3A392C', 0.9), 0.8, 0.6, 0.35, 0.5, 1.2, 2.93);
  // Plataforma trasera, plato giratorio.
  caja(g, osc, 2.45, 4.0, 0.2, 0, -2.0, 1.0);
  cilindro(g, osc, 0.9, 0.85, 0.35, 0, -2.1, 1.2, 20);
  cilindro(g, chapa('#4A4836'), 0.7, 0.7, 0.25, 0, -2.1, 1.55, 20);
  // Antena: panel de 3,0 × 4,2 m, marco grueso, bastidor en celosía detrás, cajas de refrigeración.
  const ant = new THREE.Group();
  const cara = new THREE.MeshStandardMaterial({map: texAntena(), roughness: 0.7, metalness: 0.1});
  ant.add(new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.3, 4.2).translate(0, 0, 2.1), [m, m, cara, m, m, m]));
  for (const [w, h, x, z] of [[3.16, 0.14, 0, 4.2], [3.16, 0.14, 0, -0.07], [0.12, 4.3, 1.56, 0.0], [0.12, 4.3, -1.56, 0.0]] as const) {
    caja(ant, osc, w, 0.4, h, x, 0, z);
  }
  for (const x of [-1, 0, 1]) caja(ant, osc, 0.12, 0.2, 3.9, x, -0.25, 0.15);
  for (const z of [0.6, 2.1, 3.6]) caja(ant, osc, 2.9, 0.2, 0.12, 0, -0.25, z);
  barra(ant, osc, new THREE.Vector3(-1.2, -0.3, 0.2), new THREE.Vector3(1.2, -0.3, 3.9), 0.08);
  barra(ant, osc, new THREE.Vector3(1.2, -0.3, 0.2), new THREE.Vector3(-1.2, -0.3, 3.9), 0.08);
  caja(ant, m, 1.4, 0.5, 0.9, 0, -0.6, 0.6);
  ant.rotation.x = (-15 * Math.PI) / 180;
  ant.position.set(0, -2.0, 1.8);
  g.add(ant);
  // Cable de alimentación al suelo.
  cable(g, [[1.2, 0.0, 1.0], [1.4, -0.2, 0.4], [1.6, -0.5, 0.03], [3.5, -1.5, 0.03], [6, -1.8, 0.03]]);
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
