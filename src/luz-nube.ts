// Luz de una nube de bocanadas (encargo three-nube-despegue, 23-12; regla 10: juez absoluto contra el IFT-5).
//
// En las fotos del despegue del IFT-5 (referencias/llamas/encendido-ift5.jpg, despegue-nube-ift5.jpg; Jurvetson, CC BY
// 2.0, y la tabla de execution/medir_nube.py) la nube de vapor y polvo no es un manto crema uniforme: junto a la mesa está
// ENCENDIDA por la llama (amarillo-naranja casi blanco: Y' ≥ 0,93 en su p95), lejos y en sombra se oscurece a gris pardo
// (un 23–26 % de la nube bajo Y' 0,45) y su luz va de la sombra a la luz en un rango p95 − p5 de 0,54–0,70. Eso es luz, no
// color: cada bocanada recibe el sol que le deja pasar la nube que tiene entre ella y el sol, el cielo que le deja la nube
// de encima y la luz de la llama que le llega sin que otras bocanadas la tapen (con la caída de una fuente: 1 / d²).
//
// Se calcula en la CPU por bocanada (cientos a pocos miles): una rejilla de densidad de la nube (coeficiente de extinción
// de cada bocanada, el mismo 1 − e^(−2,4·a) con que el sombreador la pinta) y rayos por la rejilla hacia el sol, hacia el
// cielo y hacia cada fuente. Sin DOM: lo usan la nube del despegue y el vapor de la captura (src/mision-starship.ts), la
// nube de los demás cohetes (src/efectos-lanzamiento.ts) y su prueba (scripts/prueba-nube-despegue.mjs).
import * as THREE from 'three';

/** Bocanada que se ilumina: centro (marco local), radio (marco local), opacidad y albedo (lineal, se sustituye por la luz). */
export type BocanadaLuz = {p: THREE.Vector3; r: number; a: number; c: THREE.Color};
/** Fuente de luz de una llama: segmento a–b (la columna; a = b para un punto), color (lineal), potencia y radio del núcleo. */
export type FuenteLuz = {a: THREE.Vector3; b: THREE.Vector3; color: THREE.Color; potencia: number; d0: number};
export type OpcionesLuzNube = {
  /** Dirección hacia el sol (marco local, unitaria); null: el color de las bocanadas no se toca (solo la luz de las fuentes). */
  sol: THREE.Vector3 | null;
  /**
   * Para sombreadores que ya ponen el relieve del sol en cada bocanada (particulas() de src/efectos-ataque.ts): la luz del
   * sol y del cielo se aplica relativa a la de una bocanada al sol sin nube encima (esa queda igual; la de la sombra de la
   * nube, más oscura y fría).
   */
  relativa?: boolean;
  /** Luz del sol y del cielo (lineal). */
  colSol?: THREE.Color;
  colCielo?: THREE.Color;
  fuentes?: FuenteLuz[];
  /** Multiplica la extinción (1 = la de las bocanadas tal como se pintan). */
  extincion?: number;
  /**
   * Extinción de la luz de las fuentes respecto a la del sol. La llama está DENTRO de la nube y su luz llega a las bocanadas
   * por dispersión múltiple, no en línea recta: en el vapor (gotas, g ≈ 0,85) el camino de transporte es σ(1 − g) ≈ 0,15 σ
   * (aproximación de similitud), y en un medio que casi no absorbe la difusión cae más despacio que esa exponencial, así
   * que va por debajo (0,17 por defecto). Con la extinción entera la luz de la llama no pasaba de la primera capa de
   * bocanadas y la nube junto a la mesa salía gris (incandescente 0,02 del área frente a 0,20–0,51 del IFT-5); con la
   * entera hacia el sol, el 100 % de las bocanadas quedaba en sombra (la caja de la nube, ~6× solapada, da τ ≈ 20).
   */
  transporte?: number;
  /** Lo mismo para el sol (por defecto 0,65: la cara al sol de una nube espesa no es negra por dentro, la dispersión la llena). */
  transporteSol?: number;
};
/** Resultado por bocanada: luz del sol visible (0–1, para el relieve del sombreador) y luz de la llama (lineal). */
export type LuzBocanada = {visSol: number; visCielo: number; brillo: THREE.Color};

const NX = 22;
const NY = 22;
const NZ = 12;
const _q = new THREE.Vector3();
const _d = new THREE.Vector3();

/** Punto del segmento a–b más cercano a p. */
const masCercano = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, sal: THREE.Vector3) => {
  _d.subVectors(b, a);
  const l2 = _d.lengthSq();
  const t = l2 > 1e-9 ? Math.min(1, Math.max(0, _q.subVectors(p, a).dot(_d) / l2)) : 0;
  return sal.copy(a).addScaledVector(_d, t);
};

/**
 * Ilumina las bocanadas activas (a > 0,003): escribe en `c` el color con la luz del sol y del cielo (albedo × luz) y
 * devuelve por bocanada la visibilidad del sol y la luz de la llama que recibe. `salida` se reutiliza entre fotogramas.
 */
export const iluminarNube = (P: BocanadaLuz[], op: OpcionesLuzNube, salida: LuzBocanada[] = []): LuzBocanada[] => {
  const n = P.length;
  while (salida.length < n) salida.push({visSol: 1, visCielo: 1, brillo: new THREE.Color(0, 0, 0)});
  const colSol = op.colSol ?? COL_SOL;
  const colCielo = op.colCielo ?? COL_CIELO;
  const ext = op.extincion ?? 1;
  const trans = op.transporte ?? 0.17;
  const transSol = op.transporteSol ?? 0.65;
  // Caja de las bocanadas vivas.
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  let vivas = 0;
  for (const b of P) {
    if (b.a <= 0.003 || !(b.r > 0)) continue;
    vivas++;
    x0 = Math.min(x0, b.p.x - b.r); x1 = Math.max(x1, b.p.x + b.r);
    y0 = Math.min(y0, b.p.y - b.r); y1 = Math.max(y1, b.p.y + b.r);
    z0 = Math.min(z0, b.p.z - b.r); z1 = Math.max(z1, b.p.z + b.r);
  }
  for (let i = 0; i < n; i++) { salida[i].visSol = 1; salida[i].visCielo = 1; salida[i].brillo.setRGB(0, 0, 0); }
  if (!vivas) return salida;
  const dx = Math.max((x1 - x0) / NX, 1e-6);
  const dy = Math.max((y1 - y0) / NY, 1e-6);
  const dz = Math.max((z1 - z0) / NZ, 1e-6);
  const vol = dx * dy * dz;
  // Rejilla de extinción (1/m): cada bocanada reparte la suya (σ = 2,4·a / diámetro, en su volumen) en las celdas que cubre.
  const sig = new Float32Array(NX * NY * NZ);
  const celda = (v: number, o: number, d: number, N: number) => Math.min(N - 1, Math.max(0, Math.floor((v - o) / d)));
  for (const b of P) {
    if (b.a <= 0.003 || !(b.r > 0)) continue;
    const s = (2.4 * Math.min(1, b.a) / (2 * b.r)) * ext;
    const ix0 = celda(b.p.x - b.r, x0, dx, NX), ix1 = celda(b.p.x + b.r, x0, dx, NX);
    const iy0 = celda(b.p.y - b.r, y0, dy, NY), iy1 = celda(b.p.y + b.r, y0, dy, NY);
    const iz0 = celda(b.p.z - b.r, z0, dz, NZ), iz1 = celda(b.p.z + b.r, z0, dz, NZ);
    // Volumen de la esfera repartido entre las celdas de su caja (fracción = volumen de esfera / volumen de su caja).
    const nc = (ix1 - ix0 + 1) * (iy1 - iy0 + 1) * (iz1 - iz0 + 1);
    const aporte = (s * (4.18879 * b.r * b.r * b.r)) / Math.max(nc * vol, (4.18879 * b.r * b.r * b.r));
    for (let z = iz0; z <= iz1; z++) for (let y = iy0; y <= iy1; y++) for (let x = ix0; x <= ix1; x++) sig[(z * NY + y) * NX + x] += aporte;
  }
  const paso = Math.min(dx, dy, dz);
  /** Profundidad óptica de p hacia d (unitaria) hasta `dist` (o hasta salir de la caja), empezando a `desde` del centro. */
  const tau = (p: THREE.Vector3, d: THREE.Vector3, desde: number, dist: number) => {
    let t = 0;
    let l = desde;
    const fin = Math.min(dist, 4 * Math.hypot(x1 - x0, y1 - y0, z1 - z0));
    while (l < fin) {
      const x = p.x + d.x * l, y = p.y + d.y * l, z = p.z + d.z * l;
      if (x < x0 || x > x1 || y < y0 || y > y1 || z < z0 || z > z1) break;
      t += sig[(celda(z, z0, dz, NZ) * NY + celda(y, y0, dy, NY)) * NX + celda(x, x0, dx, NX)] * paso;
      l += paso;
    }
    return t;
  };
  const arriba = new THREE.Vector3(0, 0, 1);
  const q = new THREE.Vector3();
  const dir = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const b = P[i];
    if (b.a <= 0.003 || !(b.r > 0)) continue;
    const o = salida[i];
    const ar = b.c.r, ag = b.c.g, ab = b.c.b;
    if (op.sol) {
      // El rayo sale del medio radio de la bocanada (la luz que la ilumina es la de su cara exterior).
      o.visSol = Math.exp(-transSol * tau(b.p, op.sol, b.r * 0.5, 1e9));
      // Cielo: luz difusa de toda la bóveda con la nube de encima, más la que la propia nube y el suelo devuelven a su
      // sombra (dispersión múltiple: la sombra del vapor es gris, no negra; IFT-5 p5 0,27–0,39). Con un suelo de 0,25 el
      // vapor bajo la nube salía casi negro en el plano alto del reel (t4: una mancha azul marino delante de la mesa).
      o.visCielo = 0.6 + 0.4 * Math.exp(-transSol * tau(b.p, arriba, b.r * 0.5, 1e9));
      const rr = colSol.r * o.visSol + colCielo.r * o.visCielo;
      const gg = colSol.g * o.visSol + colCielo.g * o.visCielo;
      const bb = colSol.b * o.visSol + colCielo.b * o.visCielo;
      if (op.relativa) {
        // Respecto a la misma bocanada sola al sol (su propia densidad también la sombrea en la rejilla: τ ≈ 0,6·a).
        const v0 = Math.exp(-transSol * 0.6 * Math.min(1, b.a) * ext);
        const c0 = 0.6 + 0.4 * v0;
        // Ese sombreador ya pone su cara en sombra (luz del cielo incluida): la sombra de la nube no baja de 0,6 (si no,
        // la nube de un Falcon 9 salía pizarra azul oscura frente al gris medio de las fotos de sus despegues).
        const rel = (x: number, y: number) => 0.6 + 0.4 * Math.min(1, x / y);
        b.c.setRGB(ar * rel(rr, colSol.r * v0 + colCielo.r * c0), ag * rel(gg, colSol.g * v0 + colCielo.g * c0),
          ab * rel(bb, colSol.b * v0 + colCielo.b * c0));
      }
      else b.c.setRGB(ar * rr, ag * gg, ab * bb);
    }
    for (const f of op.fuentes ?? []) {
      if (!(f.potencia > 0)) continue;
      masCercano(b.p, f.a, f.b, q);
      dir.subVectors(q, b.p);
      const d = dir.length();
      if (d > 1e-6) dir.divideScalar(d);
      const t = d > b.r * 0.5 ? trans * tau(b.p, dir, b.r * 0.5, d) : 0;
      const k = (f.potencia * Math.exp(-t)) / (1 + (d / f.d0) * (d / f.d0));
      o.brillo.r += ar * f.color.r * k;
      o.brillo.g += ag * f.color.g * k;
      o.brillo.b += ab * f.color.b * k;
    }
  }
  return salida;
};

/**
 * Luz del sol y del cielo por defecto (lineal; sol algo cálido, cielo azulado: la sombra de la nube, fría). Escala de la
 * exposición de las fotos del despegue: la cámara se expone para la nube encendida por la llama, más clara que el vapor al
 * sol, así que el vapor al sol queda en ~0,9 y su sombra (solo cielo, con la bóveda tapada por la propia nube) en gris
 * 0,3–0,45 (IFT-5: p5 0,27–0,39, mediana 0,52–0,66).
 */
export const COL_SOL = new THREE.Color(0.8, 0.76, 0.69);
export const COL_CIELO = new THREE.Color(0.12, 0.14, 0.19);
/** Luz de la llama de queroseno/metano al nivel del mar sobre el vapor: amarillo-naranja (IFT-5: R/B 1,9 cerca de la mesa). */
export const COL_LLAMA = new THREE.Color(1.0, 0.5, 0.16);
