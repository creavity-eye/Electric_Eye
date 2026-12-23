// Misión completa de Starship, animable y con aspecto de retransmisión o de gráfico documental: encendido y despegue
// (nube de lanzamiento volumétrica, columna de escape con núcleo, llama, halo y diamantes de choque, resplandor del
// suelo), ascenso con Max-Q (estela de grosor variable que se abre con la altura y el viento, cono de condensación),
// separación en caliente (chorros por el anillo, destello, anillo de humo; el propulsor gira y enciende de vuelta),
// regreso del propulsor (captura por los palillos de la torre o amerizaje con explosión), nave a órbita (estela que se
// pierde en altura), reingreso (plasma rosa y naranja en la panza, estela ionizada, franja luminosa a escala de mapa) y
// final (giro, encendido de aterrizaje, amerizaje con salpicadura y explosión al volcar).
//
// Escala de mapa: la trayectoria es la real (perfil aproximado de los vuelos 5 y 6, octubre y noviembre de 2024: Max-Q
// a T+1:02, MECO a T+2:36 y ~63 km, separación en caliente a T+2:41, captura a ~T+6:55 (vuelo 5: NASASpaceFlight y
// Everyday Astronaut, 12-11), SECO a T+8:40 a ~26 800 km/h, reingreso a
// T+47 min y amerizaje en el Índico a T+1:05:30). La traza en el suelo sale de la gran circunferencia del rumbo de
// salida más la rotación de la Tierra tras el SECO: desde Starbase hacia el este cruza el golfo, Florida, el Atlántico
// y el sur de África y cae al oeste de Australia, como los vuelos de prueba. Los vehículos, la torre y la nube van
// a escala real por defecto (×35 con mínimos en píxeles solo con «piezas destacadas, no a escala») para leerse en planos de 120 a 700 km; la traza, los hitos
// (Max-Q, MECO, separación, captura, SECO, reingreso, amerizaje) y la telemetría van en píxeles de pantalla.
//
// El reloj de la misión es comprimido: cada fase tiene un segundo de vídeo (planMision) y el tiempo real entre ellas
// se interpola con una curva monótona (más lenta en el despegue, la separación y la captura). Todo es función del
// tiempo del proyecto, con azar de semilla fija: la vista previa y el render dan el mismo fotograma.
import * as THREE from 'three';
import {
  azar, clamp01, destello, type Efecto, FOCO_PARTICULAS, liberar, lienzo, lin, MEZCLA_LUZ, PANTALLA, RESOLUCION,
  suave, texAnillo, texHalo, texMotores, unidadesPorPx,
  DENS_GLSL, RUIDO_GLSL, TIEMPO_PARTICULAS,
} from './efectos-ataque';
import {ESCALA_PIEZAS} from './escala-estado';
import {LLAMA_FRAG, LLAMA_VERT, luzLlama, parpadeoLlama, texBrilloLlama} from './llama-incandescente';
import {COL_LLAMA, iluminarNube, type BocanadaLuz, type FuenteLuz, type LuzBocanada} from './luz-nube';
import {ALTO_MESA, ALTO_STARSHIP, ALTO_SUPER_HEAVY, MOTORES_SUPER_HEAVY, pilaStarship, torreLanzamiento} from './modelos-nuevos';
import {registrarAjusteVista, registrarSeguimiento, type Seguido} from './camara';
import {DISOLVER_ESPACIO, INCLINACION_RELEVO, inicioEspacio, PRELUDIO_ESPACIO, SUBIDA_MAPA, ZOOM_RELEVO} from './orbita-acople';
import {fraccionACentro, sitioPlaca} from './placa-mision';
import {anotarPlaca, anotarSujeto, obstaculosTexto, sujetosCapas} from './reel';
import {CREMA, FILO, tinta} from './lenguaje-grafico';
import type {Elemento, LonLat, ObjetivoSeguido} from './proyecto';
import {OPTIMIZAR_3D, optimizarPieza} from './optimizar3d';
import {CLARO, dirSol, distBorde, enClaro} from './claro-plataforma';
import {precargarAccesos, trazarAcceso, type Via, viasCercanas} from './accesos-osm';
import {fuerzaSombra, mallaAcceso, sombraCilindro, type TerrenoPlataforma, terrenoPlataforma} from './plataforma-terreno';
import {despejar, quitarDespeje} from './zonas-despejadas';
import {declararCajas, declararSuelo, SUAVE_GLSL, suavizarParticulas} from './particulas-suaves';
import {solEnLugar} from './luz-piezas3d';
import {SOL_AZIMUT, SOMBRA_POR_ALTURA} from './estelas';

// ── Fases y reloj ───────────────────────────────────────────────────────────────

export type FaseMision = 'despegue' | 'maxq' | 'separacion' | 'regreso' | 'orbita' | 'reingreso' | 'amerizaje';
/** Placas de telemetría pintadas en el último fotograma, en fracciones 0–1 del cuadro [x0, y0, x1, y1]. */
export const placasMision = new Map<object, [number, number, number, number]>();
(globalThis as {eePlacasMision?: unknown}).eePlacasMision = placasMision;
/** Caja viva en pantalla de cada vehículo con placa (pila, nave o propulsor), mismas unidades: los rótulos no la pisan. */
export const vehiculosMision = new Map<object, [number, number, number, number]>();
(globalThis as {eeVehiculosMision?: unknown}).eeVehiculosMision = vehiculosMision;
/**
 * Estado del último fotograma de la misión (scripts/prueba-critico-starship-reel.mjs): alto en px de la torre y de la pila,
 * y si el propulsor se pinta (crítico del 11-11: torre invisible junto a una pila agrandada; propulsor «a la nada»).
 */
export const estadoMision: {s?: number; torrePx?: number; pilaPx?: number; torre?: boolean; propulsor?: boolean; propulsorAltM?: number; propulsorDistM?: number; altoCuadro?: number; propulsorPx?: number; seguir?: boolean} = {};
(globalThis as {eeEstadoMision?: unknown}).eeEstadoMision = estadoMision;

export const FASES_MISION: FaseMision[] = ['despegue', 'maxq', 'separacion', 'regreso', 'orbita', 'reingreso', 'amerizaje'];
/** Segundo de vídeo (desde el encendido) de cada fase por defecto: despegue, Max-Q, separación, captura del propulsor,
 * SECO, reingreso y giro final. Los mismos valores en servidor/mcp.mjs. */
export const TIEMPOS_MISION: Record<FaseMision, number> = {
  despegue: 2.2, maxq: 9, separacion: 17, regreso: 31, orbita: 36, reingreso: 44, amerizaje: 55,
};
export type FaseOpcion = FaseMision | {fase: FaseMision; en?: number};
/** Segundos entre la captura del propulsor y el SECO: la captura se ve ≥ 4 s, luego la subida del mapa (SUBIDA_MAPA,
 *  2,5 s), la subida 3D con la nave hasta el SECO (PRELUDIO_ESPACIO, 8 s) y 0,5 s (src/orbita-acople.ts; 13-11). */
export const MARGEN_CAPTURA = 15;

/**
 * Lectura de la cámara de seguimiento (regla del 12-11, «el cohete crece de pronto, sin sentido cinematográfico»): a
 * ras de suelo (< 1,5 km) todo va a escala real junto a la torre y el pueblo; arriba, el vehículo seguido no baja del
 * 18 % del alto del cuadro. El peso entre los dos entra en escala LOGARÍTMICA de altura entre 1,5 y 30 km: monótono y
 * suave, sin el salto de ×8 en un segundo de la ventana anterior (1,5–4 km). Lo mide scripts/prueba-escala-cohete.mjs.
 */
export const LECTURA_ALTURA: readonly [number, number] = [1500, 45000];
export const pesoLectura = (altM: number) =>
  suave(Math.log(LECTURA_ALTURA[0]), Math.log(LECTURA_ALTURA[1]), Math.log(Math.max(1, altM)));
/** Regla dura 7 (12-11): en los últimos 3,5 s antes de la captura la torre y la mesa están en cuadro junto al propulsor
 *  (plano de llegada con `conTorre`, servidor/regreso-propulsor.mjs), y a su lado el propulsor va a escala REAL (72 m
 *  frente a 146 m), leído por la llama del encendido de aterrizaje. El agrandamiento de lectura se quita en el corte a
 *  ese plano (captura − 3,5 s), como ya se hacía con la plataforma en el plano de la captura (enCaptura). */
export const LLEGADA_ANTES = 3.5;
/** Fracción mínima del alto del cuadro que ocupa el vehículo seguido lejos del suelo. */
export const FRACCION_LECTURA = 0.18;
/** Factor de escala del vehículo: `alto` en metros, `altoCuadroM` = metros que abarca el alto del cuadro donde está. */
export const factorLectura = (alto: number, altoCuadroM: number, altM: number, k: number, peso = 1) => {
  const w = pesoLectura(altM) * peso;
  return Math.max(k, ((FRACCION_LECTURA * altoCuadroM) / alto) * w + k * (1 - w));
};

/** Hitos reales (s desde el despegue) del perfil de vuelo. */
const T_MAXQ = 62;
const T_MECO = 156;
const T_SEP = 161;
const T_CAPTURA = 415;
const T_SECO = 520;
const T_REINGRESO = 2820;
const T_GIRO = 3870;
const T_AMERIZAJE = 3930;

/**
 * Fases activas y su segundo de vídeo. Una fase dada con `en` fija su segundo y arrastra a las que la siguen (sin
 * `en`) el mismo desfase; el orden se respeta con 1,5 s de margen. `fin`: segundos de vídeo hasta que todo acaba.
 */
export const planMision = (fases?: FaseOpcion[] | null) => {
  const lista = (fases?.length ? fases : FASES_MISION)
    .map((f) => (typeof f === 'string' ? {fase: f} : f))
    .filter((f): f is {fase: FaseMision; en?: number} => Boolean(f) && FASES_MISION.includes(f.fase));
  const activas = new Set<FaseMision>(lista.map((f) => f.fase));
  activas.add('despegue');
  const en = {...TIEMPOS_MISION};
  let desfase = 0;
  let previo = -Infinity;
  for (const f of FASES_MISION) {
    const dado = lista.find((x) => x.fase === f)?.en;
    if (typeof dado === 'number' && Number.isFinite(dado)) desfase = dado - TIEMPOS_MISION[f];
    en[f] = Math.max(f === 'despegue' ? 0.8 : previo + 1.5, TIEMPOS_MISION[f] + desfase);
    // La captura necesita sitio tras la separación (vuelta, caída y encendido de aterrizaje).
    if (f === 'regreso') en[f] = Math.max(en[f], en.separacion + 8);
    // La captura se VE entera antes de que la vista espacial tape el mapa (crítico del 11-11, «Starship desde Necoclí»:
    // la subida al espacio empezaba 1 s después de la captura y el Super Heavy «volvía a la nada»). Mismo margen que
    // servidor/regreso-propulsor.mjs (MARGEN_CAPTURA): 4 s de captura + 2,5 s de subida del mapa + 8 s de subida 3D + 0,5 s.
    if (f === 'orbita' && activas.has('regreso') && activas.has('separacion')) en[f] = Math.max(en[f], en.regreso + MARGEN_CAPTURA);
    previo = en[f];
  }
  const ultima = [...FASES_MISION].reverse().find((f) => activas.has(f))!;
  const cola: Record<FaseMision, number> = {despegue: 12, maxq: 6, separacion: 8, regreso: 4, orbita: 6, reingreso: 9, amerizaje: 9};
  return {activas, en, fin: en[ultima] + cola[ultima]};
};
export type PlanMision = ReturnType<typeof planMision>;

/** Interpolación monótona (Fritsch–Carlson): sin rebotes entre los puntos. */
const curva = (xs: number[], ys: number[]) => {
  const n = xs.length;
  const d: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else {
      const w1 = 2 * (xs[i + 1] - xs[i]) + (xs[i] - xs[i - 1]);
      const w2 = xs[i + 1] - xs[i] + 2 * (xs[i] - xs[i - 1]);
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0] + m[0] * (x - xs[0]);
    if (x >= xs[n - 1]) return ys[n - 1] + m[n - 1] * (x - xs[n - 1]);
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const k = (lo + hi) >> 1;
      if (xs[k] > x) hi = k;
      else lo = k;
    }
    const h = xs[lo + 1] - xs[lo];
    const t = (x - xs[lo]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[lo] + (t3 - 2 * t2 + t) * h * m[lo] + (-2 * t3 + 3 * t2) * ys[lo + 1] + (t3 - t2) * h * m[lo + 1];
  };
};

/** Reloj de la misión: segundo de vídeo desde el encendido → segundo real desde el despegue (y su inversa). */
export const relojMision = (plan: PlanMision) => {
  const e = plan.en;
  const d = e.despegue;
  const crudo: [number, number][] = [
    [0, -d], [d, 0], [d + 3, 9], [e.maxq, T_MAXQ], [e.separacion - 1.2, 148], [e.separacion, T_SEP], [e.separacion + 2.5, 168],
    [e.regreso - 3.5, 390],
    // Aproximación final a la torre más lenta (≈ 10×): el propulsor entra entre los palillos y estos se cierran a la vista
    // (IFT-5: T+6:41 a ~300 m, T+6:50 entre los palillos, contacto ~T+6:55), dentro del plano de la captura (−1,4 s).
    [e.regreso - 1.4, 401], [e.regreso - 0.6, 410], [e.regreso, T_CAPTURA], [e.orbita, T_SECO], [e.reingreso, T_REINGRESO],
    [e.reingreso + 0.55 * (e.amerizaje - e.reingreso), 3300], [e.amerizaje, T_GIRO], [e.amerizaje + 2.2, 3900],
    [e.amerizaje + 4, T_AMERIZAJE], [e.amerizaje + 8, 3970],
  ];
  const v: number[] = [];
  const T: number[] = [];
  for (const [a, b] of crudo) {
    if (v.length && (a <= v[v.length - 1] + 0.05 || b <= T[T.length - 1])) continue;
    v.push(a);
    T.push(b);
  }
  const f = curva(v, T);
  const inversa = (t: number) => {
    let lo = -50;
    let hi = 400;
    for (let i = 0; i < 50; i++) {
      const m = (lo + hi) / 2;
      if (f(m) < t) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  };
  return {T: f, video: inversa};
};

// ── Perfil de vuelo (aproximado, de la telemetría pública de los vuelos 5 y 6) ──────────────────────────────────

/** Ascenso: altitud (km) y distancia recorrida sobre el suelo (km) en función del tiempo real (s). */
const ASC_T = [0, 10, 30, 62, 100, 140, 161, 200, 260, 360, 450, 520];
// Separación a ~69 km (vuelo 5: Wikipedia «Starship flight test 5», «delivered to an altitude of 69 kilometers»).
const ASC_ALT_TABLA = curva(ASC_T, [0, 0.17, 2.6, 12, 31, 54, 69, 86, 113, 145, 160, 165]);
// Despegue con física (auditoría del 13-11: la placa decía «T+00:00 · 60 km/h» y «T+00:03 · 50 km/h»): la curva monótona
// arrancaba con la pendiente de su primer tramo (≈ 60 km/h en T = 0). Los primeros 10 s son un movimiento desde el
// reposo, alt = a·t² + b·t³, que empalma en valor y pendiente con la tabla en T+10 s: aceleración inicial ≈ 4,7 m/s²
// (empuje/peso ≈ 1,5, el de Super Heavy a plena carga: ~7 600 tf frente a ~5 000 t), velocidad 0 en T = 0 y creciente.
const ARRANQUE = (() => {
  const h = ASC_ALT_TABLA(10), m = (ASC_ALT_TABLA(10.001) - ASC_ALT_TABLA(9.999)) / 0.002;
  const b = (m - 0.2 * h) / 100;
  return {a: (h - 1000 * b) / 100, b};
})();
const ASC_ALT = (t: number) => (t <= 0 ? 0 : t < 10 ? ARRANQUE.a * t * t + ARRANQUE.b * t * t * t : ASC_ALT_TABLA(t));
// Distancia sobre el suelo. Hasta la separación, la tabla. Después, la nave ACELERA con sus 6 Raptor (auditoría del
// 13-11: la tabla 161→200 s daba 4250 km/h tras 5140 km/h, una nave que frenaba al encender). Velocidad horizontal
// v(x) = v0 + A·x + B·x^q (x = fracción del tramo 161–520 s): v0 la de la separación (sin salto), A = aceleración inicial
// ≈ 6,5 m/s² (≈ 14 MN de 6 Raptor sobre ~1 300 t, menos la componente de la gravedad), y al SECO la velocidad de crucero
// (VEL_POST, 7,45 km/s ≈ 26 800 km/h, la de una inserción en órbita baja). El SECO queda a ~1 600 km de la plataforma
// (perfil típico de una segunda etapa en ~6 min de encendido; INCERTIDUMBRE ±300 km: SpaceX no publica la traza) y la
// aceleración final, ~2 g. Prueba: scripts/prueba-telemetria-fisica.mjs (monótona del despegue al SECO).
// Antes de la separación, la velocidad horizontal (km/s) es una curva monótona que, integrada, pasa por la tabla de
// distancias del perfil (0,4 km en T+30, 4 en T+62, 19 en T+100, 54 en T+140, 84 en T+161 s; error < 0,5 km): la
// spline de distancias tenía un pico de 6 070 km/h en T+150 y bajaba a 5 530 en la separación.
const ASC_VH = curva([0, 10, 30, 62, 100, 140, 161], [0, 0, 0.04, 0.21, 0.62, 1.18, 1.66]);
const ASC_DR_TABLA = (() => {
  const d = new Float64Array(645);
  for (let i = 1; i < d.length; i++) d[i] = d[i - 1] + ((ASC_VH((i - 1) * 0.25) + ASC_VH(i * 0.25)) / 2) * 0.25;
  return d;
})();
const ASC_DR_PRE = (t: number) => {
  const x = Math.min(Math.max(t, 0), 161) / 0.25;
  const i = Math.min(ASC_DR_TABLA.length - 2, Math.floor(x));
  return ASC_DR_TABLA[i] + (ASC_DR_TABLA[i + 1] - ASC_DR_TABLA[i]) * (x - i);
};
const DR_SEP = ASC_DR_PRE(161);
const DR_SECO = 1600;
const V_SEP = ASC_VH(161);
const V_SECO_KMS = 7.45;
const A_SEP = 0.0065 * (520 - 161);
const B_ASC = V_SECO_KMS - V_SEP - A_SEP;
const Q_ASC = (B_ASC / ((DR_SECO - DR_SEP) / (520 - 161) - V_SEP - A_SEP / 2)) - 1;
const ASC_DR = (t: number) => {
  if (t <= 161) return ASC_DR_PRE(t);
  const x = Math.min(t, 520) - 161;
  const L = 520 - 161;
  const u = x / L;
  const d = DR_SEP + L * (V_SEP * u + (A_SEP * u * u) / 2 + (B_ASC * u ** (Q_ASC + 1)) / (Q_ASC + 1));
  return t <= 520 ? d : d + V_SECO_KMS * (t - 520);
};
/** Tras el SECO: altitud (km) de la costa suborbital, el reingreso y el descenso final. */
const ALT_POST = curva([520, 900, 1800, 2500, 2820, 3000, 3200, 3400, 3600, 3780, 3870, 3905, 3930],
  [165, 185, 192, 172, 118, 86, 70, 55, 31, 9, 2.2, 0.45, 0]);
/** Velocidad sobre el suelo tras el SECO (km/s): crucero y frenado en el reingreso. */
const VEL_POST = curva([520, 2900, 3050, 3250, 3450, 3650, 3800, 3880, 3930], [7.45, 7.45, 7.0, 5.2, 2.6, 0.8, 0.15, 0.07, 0]);
/** Regreso del propulsor: distancia (km) y altitud (km), a la torre o al mar (~32 km de la costa). */
// Caída tras el encendido de vuelta (12-11): modelo físico, no a ojo. Desde el apogeo (92 km a T+3:57) se integra la
// caída con arrastre (densidad exponencial, H = 8,5 km; coeficiente balístico ajustado para que el encendido de aterrizaje
// empiece en T+6:30, como en el vuelo 5 según Wikipedia «Starship flight test 5»: encendido T+06:30, captura T+06:54).
// Sale: pico de ~4400 km/h hacia 35 km, frenado en el aire denso y ~1150 km/h (≈ Mach 1) a 2,2 km al encender, que
// casa con la velocidad del encendido citada de la retransmisión (≈ 1200 km/h; foro de NASASpaceFlight, no oficial).
// El encendido frena fuerte con 13 motores (~300 m en T+6:41) y baja despacio con 3 hasta los palillos.
// Antes la tabla daba 3880 km/h a 9 km rotulado «encendido de aterrizaje» y aceleraba en horizontal tras el apogeo.
const REG_T = [161, 171, 186, 211, 237, 250, 262, 275, 290, 300, 315, 330, 345, 355, 362, 370, 376, 382, 386, 390, 395, 401, 404, 415];
const REG_ALT = curva(REG_T, [69, 74, 81, 89, 92, 91.17, 88.93, 84.92, 78.22, 72.53, 62.17, 49.64, 35.15, 24.91, 18.13, 11.61, 7.88, 5.03, 3.51, 2.2, 0.95, 0.3, 0.21, 0]);
// Últimos ~400 m casi en vertical sobre la mesa (IFT-5: el desvío desde el mar acaba antes; el propulsor baja recto
// entre los palillos), así el plano fijo de la captura enseña la torre y el propulsor bajando hacia los brazos.
// Crítico del 11-11 (PC, captura-despues-2): a 0,1 km de altura el propulsor seguía a ~60 m de la mesa y bajaba en el
// vacío junto a la torre; ahora los últimos ~1,2 km son verticales sobre la mesa (desvío 0 desde T+403 s).
const REG_DR_TORRE = curva(REG_T, [84, 93, 99, 101, 97, 87.56, 78.84, 69.4, 58.51, 51.25, 40.37, 29.53, 18.87, 12.21, 8.14, 4.54, 2.67, 1.38, 0.77, 0.3, 0.05, 0, 0, 0]);
const REG_DR_MAR = curva(REG_T, [84, 93, 99, 101, 98, 91.57, 85.65, 79.22, 71.81, 66.88, 59.48, 52.13, 44.9, 40.38, 37.62, 35.18, 33.91, 33.03, 32.62, 32.2, 32.03, 32, 32, 32]);

const R_T = 6371;
const OMEGA_GRADOS = 0.0041781; // rotación de la Tierra, °/s

/** Punto a `s` km de (lon, lat) por la gran circunferencia de rumbo `rumbo` (°, horario desde el norte). */
const destino = (lon: number, lat: number, rumbo: number, s: number): [number, number] => {
  const f1 = (lat * Math.PI) / 180;
  const a = (rumbo * Math.PI) / 180;
  const d = s / R_T;
  const f2 = Math.asin(Math.sin(f1) * Math.cos(d) + Math.cos(f1) * Math.sin(d) * Math.cos(a));
  const l = Math.atan2(Math.sin(a) * Math.sin(d) * Math.cos(f1), Math.cos(d) - Math.sin(f1) * Math.sin(f2));
  return [lon + (l * 180) / Math.PI, (f2 * 180) / Math.PI];
};

/**
 * Tabla de la trayectoria de la nave (o de la pila antes de separarse): instantes reales (s), [lon, lat] del punto bajo
 * ella (longitud continua, sin saltos de ±180°) y altitud (km). Gran circunferencia del rumbo de salida y, tras el SECO,
 * la Tierra girando debajo.
 */
export const tablaNave = (origen: LonLat, rumbo: number) => {
  const T: number[] = [];
  for (let t = 0; t < 30; t += 0.25) T.push(t);
  for (let t = 30; t < 600; t += 1) T.push(t);
  for (let t = 600; t <= 4000; t += 5) T.push(t);
  const lon: number[] = [];
  const lat: number[] = [];
  const alt: number[] = [];
  let s = 0;
  let tPrev = T_SECO;
  let lonPrev = origen[0];
  for (const t of T) {
    let a: number;
    if (t <= T_SECO) {
      s = ASC_DR(t);
      a = ASC_ALT(t);
    } else {
      s += ((VEL_POST(tPrev) + VEL_POST(t)) / 2) * (t - tPrev);
      a = ALT_POST(t);
    }
    tPrev = Math.max(t, T_SECO);
    const [lon0, la] = destino(origen[0], origen[1], rumbo, s);
    let lo = lon0 - OMEGA_GRADOS * Math.max(0, t - T_SECO);
    while (lo - lonPrev > 180) lo -= 360;
    while (lo - lonPrev < -180) lo += 360;
    lonPrev = lo;
    lon.push(lo);
    lat.push(la);
    alt.push(Math.max(0, a));
  }
  return {T, lon, lat, alt};
};

/** [lon, lat, altitud km] de la nave en el instante real T (s), con la tabla cacheada por origen y rumbo. */
const tablasNave = new Map<string, ReturnType<typeof tablaNave>>();
export const posicionNaveT = (origen: LonLat, rumbo: number, T: number): [number, number, number] => {
  const k = `${origen[0]},${origen[1]},${rumbo}`;
  let tb = tablasNave.get(k);
  if (!tb) {
    tb = tablaNave(origen, rumbo);
    tablasNave.set(k, tb);
  }
  const Tn = Math.min(Math.max(T, 0), T_AMERIZAJE);
  let lo = 0;
  let hi = tb.T.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (tb.T[m] > Tn) hi = m;
    else lo = m;
  }
  const f = clamp01((Tn - tb.T[lo]) / (tb.T[lo + 1] - tb.T[lo]));
  const L = (a: number[]) => a[lo] + (a[lo + 1] - a[lo]) * f;
  return [L(tb.lon), L(tb.lat), L(tb.alt)];
};
/** Altitud (km) de la nave (o de la pila) en el instante real T (s). */
export const altitudNave = (T: number) => Math.max(0, T <= T_SECO ? ASC_ALT(T) : ALT_POST(T));
/**
 * Velocidad de la nave sobre el suelo (km/h) en el instante real T: de la distancia sobre la Tierra real y la altitud
 * (diferencia centrada de ±0,25 s), la de la placa de telemetría del mapa y la de la subida al espacio. 0 en la mesa.
 */
export const velocidadNave = (T: number) => {
  if (T <= 0 || T >= T_AMERIZAJE) return 0;
  const a = Math.max(0, T - 0.25);
  const b = T + 0.25;
  const ds = b <= T_SECO ? ASC_DR(b) - ASC_DR(a) : a >= T_SECO ? ((VEL_POST(a) + VEL_POST(b)) / 2) * (b - a) : ASC_DR(T_SECO) - ASC_DR(a) + VEL_POST(T_SECO) * (b - T_SECO);
  const dz = altitudNave(b) - altitudNave(a);
  return (Math.hypot(ds, dz) / (b - a)) * 3600;
};
/** Hitos reales del perfil (s desde el despegue), para pruebas y para la subida al espacio. */
export const HITOS_MISION = {T_MAXQ, T_MECO, T_SEP, T_CAPTURA, T_SECO, T_REINGRESO, T_GIRO, T_AMERIZAJE} as const;

/**
 * Dónde están la nave y el propulsor en el segundo de vídeo `s` (desde el encendido): [lon, lat, altitud km] y el
 * instante real. Para encuadrar planos (scripts/starship-mision/capturar.mjs, el chat).
 */
export const posicionMision = (origen: LonLat, rumbo: number, s: number, fases?: FaseOpcion[] | null, regreso: 'torre' | 'amerizaje' = 'torre') => {
  const T = relojMision(planMision(fases)).T(s);
  const tb = tablaNave(origen, rumbo);
  const Tn = Math.min(Math.max(T, 0), T_AMERIZAJE);
  let i = 0;
  while (i < tb.T.length - 2 && tb.T[i + 1] < Tn) i++;
  const f = clamp01((Tn - tb.T[i]) / (tb.T[i + 1] - tb.T[i]));
  const L = (a: number[]) => a[i] + (a[i + 1] - a[i]) * f;
  const TB = Math.min(Math.max(T, 0), T_CAPTURA);
  const dr = TB <= T_SEP ? ASC_DR(TB) : (regreso === 'amerizaje' ? REG_DR_MAR : REG_DR_TORRE)(TB);
  const altB = TB <= T_SEP ? ASC_ALT(TB) : Math.max(0, REG_ALT(TB));
  return {T, nave: [L(tb.lon), L(tb.lat), L(tb.alt)], propulsor: [...destino(origen[0], origen[1], rumbo, dr), altB]};
};

// ── Texturas ────────────────────────────────────────────────────────────────────

/** Ruido de valor con semilla (para las texturas de las bocanadas). */
const ruido2 = (x: number, y: number, s: number) => {
  const h = (i: number, j: number) => azar(i * 57 + j * 131 + s * 977, s);
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
};
const fbm = (x: number, y: number, s: number) => {
  let a = 0;
  let k = 0.5;
  let f = 1;
  for (let o = 0; o < 4; o++) {
    a += k * ruido2(x * f, y * f, s + o);
    k *= 0.5;
    f *= 2.03;
  }
  return a;
};

/**
 * Cuatro bocanadas en un atlas 2×2 (semilla fija): densidad en alfa con borde deshilachado por ruido fractal y grano
 * interior en el rojo (el sombreador lo usa como detalle de luz). La luz y la sombra no van cocidas: las pone el
 * sombreador según el sol, para que cada bocanada sea una bola iluminada y la nube tenga volumen.
 */
const texBocanadas = () => lienzo('bocanadas-mision', 512, (c, n) => {
  const m = n / 2;
  const img = c.createImageData(n, n);
  for (let k = 0; k < 4; k++) {
    const ox = (k % 2) * m;
    const oy = Math.floor(k / 2) * m;
    // Varios lóbulos por bocanada (no un círculo): centros y radios con semilla.
    const lobulos = Array.from({length: 5}, (_, j) => ({
      x: (azar(j, k + 20) - 0.5) * 0.34, y: (azar(j, k + 40) - 0.5) * 0.3, r: 0.2 + 0.12 * azar(j, k + 60),
    }));
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
      const px = x / m - 0.5;
      const py = y / m - 0.5;
      let d = 0;
      for (const l of lobulos) d = Math.max(d, 1 - Math.hypot(px - l.x, py - l.y) / l.r);
      const nn = fbm(x / 22, y / 22, k * 7 + 3);
      const borde = clamp01((d + (nn - 0.5) * 0.55) * 2.4);
      // Cae a cero antes del borde del cuadro (sin esquinas rectas ni sangrado entre las bocanadas del atlas).
      const rr = Math.hypot(px, py);
      const a = Math.pow(borde, 1.3) * clamp01((0.47 - rr) / 0.16) * clamp01(1.2 - rr * 1.6);
      const i = ((oy + y) * n + ox + x) * 4;
      const g = Math.round(255 * (0.72 + 0.28 * fbm(x / 9, y / 9, k * 3 + 1)));
      img.data[i] = g;
      img.data[i + 1] = g;
      img.data[i + 2] = g;
      img.data[i + 3] = Math.round(255 * a);
    }
  }
  c.putImageData(img, 0, 0);
});

/** El atlas de bocanadas sin mipmaps: los niveles reducidos mezclaban bocanadas vecinas (rayas en el borde de los cuadros). */
const texAtlas = () => {
  const t = texBocanadas();
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
};

// ── Sombreadores ────────────────────────────────────────────────────────────────

const GLSL_RUIDO = /* glsl */ `
float hash1(float n) { return fract(sin(n) * 43758.5453); }
float ruido1(float x) { float i = floor(x); float f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash1(i), hash1(i + 1.0), f); }
`;

/** Bocanadas en cuadros instanciados que se abren en espacio de recorte (sin el tope de tamaño de gl_PointSize). */
const BB_VERT = /* glsl */ `
attribute vec3 aCentro;
attribute vec4 aColor;
attribute vec3 aTRV; // tamaño (mundo), giro, variante
// Luz de la nube (src/luz-nube.ts): rgb = luz de la llama que recibe la bocanada (lineal), a = sol que le deja la nube.
attribute vec4 aBrillo;
uniform float uFoco;
uniform vec2 uRes;
varying vec2 vUv;
varying vec2 vE;
varying vec4 vC;
varying vec4 vB;
varying float vVar;
varying float vSem;
${SUAVE_GLSL}
#ifdef SUAVE
// Partículas suaves (src/particulas-suaves.ts): el punto del cuadro deshecha la proyección y el radio en el marco.
varying vec4 vSuaveH;
varying float vSuaveR;
#endif
void main() {
  vC = aColor;
  vB = aBrillo;
  vVar = aTRV.z;
  vSem = fract(aTRV.y * 0.15915 + aTRV.z * 0.37);
  vec4 c = projectionMatrix * modelViewMatrix * vec4(aCentro, 1.0);
  float px = aTRV.x * uFoco / max(c.w, 1e-6);
  #ifdef SUAVE
  vSuaveR = length(eeDesproyecta(c + vec4(px / uRes.x * c.w, 0.0, 0.0, 0.0)) - eeDesproyecta(c));
  #endif
  float cs = cos(aTRV.y);
  float sn = sin(aTRV.y);
  vec2 e = vec2(cs * position.x - sn * position.y, sn * position.x + cs * position.y);
  vE = e;
  vUv = position.xy * 0.5 + 0.5;
  c.xy += e * px / uRes * c.w;
  if (aColor.a <= 0.002 || c.w <= 0.0) c = vec4(2.0, 2.0, 2.0, 1.0);
  gl_Position = c;
  #ifdef SUAVE
  // Las cuatro esquinas tienen la misma w: la interpolación es lineal y el fragmento sale exacto en el plano del cuadro.
  vSuaveH = uSuaveInv * c;
  #endif
}`;
const BB_FRAG = /* glsl */ `
uniform sampler2D uMapa;
uniform vec2 uSol;
uniform float uLuzPropia;
uniform float uRelieve;
uniform float uVolumen;
uniform float uT;
varying vec2 vUv;
varying vec2 vE;
varying vec4 vC;
varying vec4 vB;
varying float vVar;
varying float vSem;
${RUIDO_GLSL}
// Densidad de la bocanada (DENS_GLSL de src/efectos-ataque.ts, el mismo volumen que particulas()): blando, erosionado por
// ruido 3D deformado e «hinchado» (lóbulos tipo coliflor), sin el disco de textura que en grupo se leía como mancha plana.
${DENS_GLSL}
${SUAVE_GLSL}
#ifdef SUAVE
varying vec4 vSuaveH;
varying float vSuaveR;
#endif
void main() {
  // Partículas suaves (src/particulas-suaves.ts): se funde con el suelo, el tablero de la mesa y las columnas de la torre en
  // vez de cortarse en recta; antes que el ruido (donde da 0 no se calcula nada).
  float suave = 1.0;
  #ifdef SUAVE
  suave = eeSuave(vSuaveH.xyz / vSuaveH.w, vSuaveR);
  if (suave <= 0.0) discard;
  #endif
  // Erosión junto a la superficie: los grumos de la bocanada se comen antes que su núcleo (borde de nube, no de regla).
  float ero = (1.0 - suave) * EE_EROSION;
  if (uVolumen > 0.5) {
    // Volumen con autosombra hacia el sol (crítica del 12-11: la nube del despegue era una mancha blanca plana; en la
    // retransmisión del IFT-5 el vapor tiene cara al sol clara, sombra azulada y grumos).
    float ang = vSem * 6.2832 + uT * (vSem - 0.5) * 0.2;
    mat2 rot = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
    vec2 q = rot * (clamp(vUv, 0.0, 1.0) * 2.0 - 1.0);
    float z = vSem * 37.0 + uT * 0.09;
    // Umbral de descarte en densidad (av < 0,003): lo que no llega no calcula el resto del ruido (DENS_GLSL).
    float d = eeDensHasta(q, z, ero + 0.003 / max(vC.a * suave, 1e-6));
    float av = vC.a * max(d - ero, 0.0) * suave;
    if (av < 0.003) discard;
    vec3 sl = normalize(vec3(uSol, 0.7));
    vec2 ls = rot * sl.xy;
    float e = 0.12;
    float gx = eeDens(q + vec2(e, 0.0), z) - d;
    float gy = eeDens(q + vec2(0.0, e), z) - d;
    vec3 n = normalize(vec3(q * 0.8 - vec2(gx, gy) * 2.2, sqrt(max(0.0, 1.0 - dot(q, q))) + 0.35));
    n.xy = n.xy * rot;
    float sombra = exp(-3.0 * eeDens(q + ls * 0.4, z));
    float dif = clamp((dot(n, sl) + 0.3) / 1.3, 0.0, 1.0) * mix(1.0, sombra, 0.75);
    vec3 relieve = mix(vec3(0.42, 0.46, 0.55), vec3(1.22, 1.15, 1.02), pow(dif, 1.2));
    // El color de la bocanada ya trae la luz del sol y del cielo que le deja la nube (src/luz-nube.ts): el relieve del sol
    // solo cuenta en la medida en que el sol le llega (vB.a); en la sombra de la nube, el relieve suave de la luz del cielo.
    vec3 luz = mix(mix(vec3(0.8, 0.82, 0.88), vec3(1.06, 1.04, 1.0), dif), relieve, vB.a);
    // Luz de la llama: suma (es una fuente), más en el núcleo denso de la bocanada (dispersa más) que en su borde ralo.
    vec3 col = vC.rgb * luz + vB.rgb * (0.6 + 0.4 * clamp(d * 1.5, 0.0, 1.0));
    // Lo que pasa de 1 por la luz de la llama no se recorta canal a canal (el rojo topado y el verde subiendo daban un
    // amarillo limón): se lleva hacia el blanco conservando el tono, como el núcleo encendido de las fotos del IFT-5.
    float mc = max(col.r, max(col.g, col.b));
    if (mc > 1.0 && vB.r > 0.0) col = mix(col / mc, vec3(1.0), clamp((mc - 1.0) / (mc + 1.5), 0.0, 1.0));
    float a = 1.0 - exp(-av * 2.4);
    vec3 srgb = linearToOutputTexel(vec4(col, 1.0)).rgb;
    gl_FragColor = vec4(srgb, a);
    return;
  }
  vec2 uv = (clamp(vUv, 0.0, 1.0) * 0.92 + 0.04 + vec2(mod(vVar, 2.0), floor(vVar / 2.0))) * 0.5;
  vec4 t = texture2D(uMapa, uv);
  float a = vC.a * max(t.a - ero, 0.0) * suave;
  if (a < 0.003) discard;
  // Pseudo-normal de bola: cara al sol clara, la otra en sombra (el volumen de cada bocanada).
  float r2 = min(dot(vE, vE), 1.0);
  vec3 n = normalize(vec3(vE * 0.9, sqrt(1.0 - r2)));
  float l = dot(n, normalize(vec3(uSol, 0.7)));
  float sombra = mix(1.0, 0.66 + 0.46 * l, uRelieve) * (0.82 + 0.22 * t.r);
  vec3 col = vC.rgb * sombra + vB.rgb;
  vec3 srgb = linearToOutputTexel(vec4(col, 1.0)).rgb;
  gl_FragColor = uLuzPropia > 0.5 ? vec4(srgb * a, a * 0.8) : vec4(srgb, a);
}`;

/** Llama (cono de z = 0 a z = −1), instanciable: src/llama-incandescente.ts (turbulencia, temperatura, borde deshilachado). */
const FLAMA_VERT = LLAMA_VERT;
const FLAMA_FRAG = LLAMA_FRAG;

/** Estela de humo con grosor variable: se abre con la edad y con la altura, deriva con un viento que gira al subir. */
const ESTELA_VERT = /* glsl */ `
attribute vec3 aRadial;
attribute float aT;
attribute float aAlt;
attribute float aLift;
attribute vec3 aEje;
uniform float uT;
uniform float uMesa;
uniform float uExtra;
uniform float uOffNave;
uniform float uFoco;
uniform float uMinPx;
uniform float uR0;
uniform float uCrece;
uniform float uViento;
uniform float uAbre;
varying float vEdad;
varying float vAlt;
varying vec3 vN;
varying vec3 vP;
varying float vRuido;
varying float vCob;
${GLSL_RUIDO}
void main() {
  float edad = uT - aT;
  vEdad = edad;
  vAlt = aAlt;
  float e = clamp(edad, 0.0, 900.0);
  vec3 c = position + vec3(0.0, 0.0, uMesa + aLift * uExtra) + aEje * uOffNave;
  float h = aAlt / 1000.0;
  // Cizalladura: el viento gira y arrecia con la altura (la estela se retuerce, como en las fotos de lanzamiento).
  c += vec3(cos(h * 0.23 + 0.6), sin(h * 0.19 + 0.2), 0.0) * (3.0 + h * 0.7) * uViento * e;
  float n = ruido1(aT * 0.33 + 3.0) * 0.6 + ruido1(aT * 1.1 + 11.0) * 0.4;
  vRuido = n;
  float r0 = (uR0 + uCrece * sqrt(e)) * (1.0 + h * uAbre) * (0.72 + 0.56 * n);
  float r = min(r0, uR0 * 14.0);
  vec4 cc = projectionMatrix * modelViewMatrix * vec4(c, 1.0);
  // Grosor mínimo en píxeles para que no parpadee, pero con la tinta que le toca: una estela real de 20–40 m vista desde
  // cientos de km ocupa menos de un píxel; ensanchada a 10 px con alfa entero era un tubo blanco opaco cruzando el golfo
  // (QA noche-imagen 12-11, t=20–26 s). Se conserva la «cantidad» de humo: alfa × ancho real / ancho pintado.
  float rMin = uMinPx * max(cc.w, 0.0) / uFoco * (0.8 + 0.4 * n);
  vCob = clamp(r / max(rMin, 1e-6), 0.0, 1.0);
  r = max(r, rMin);
  vec3 p = c + aRadial * r;
  vN = aRadial;
  vP = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const ESTELA_FRAG = /* glsl */ `
uniform vec3 uOjo;
uniform vec3 uSol;
uniform vec3 uColor;
uniform vec3 uViejo;
uniform vec3 uSombra;
uniform float uOp;
uniform float uVida;
uniform float uEntrada;
uniform float uBorde;
uniform float uLuzPropia;
uniform float uAltura;
varying float vEdad;
varying float vAlt;
varying vec3 vN;
varying vec3 vP;
varying float vRuido;
varying float vCob;
void main() {
  if (vEdad < 0.0) discard;
  float a = uOp * exp(-vEdad / uVida) * smoothstep(0.0, uEntrada, vEdad + 0.0001) * mix(0.16, 1.0, vCob);
  // Se pierde en altura: densa en la troposfera, tenue por encima de ~40 km, nada por encima de ~170 km.
  a *= mix(1.0, mix(1.0, 0.3, smoothstep(30000.0, 100000.0, vAlt)) * (1.0 - smoothstep(140000.0, 175000.0, vAlt)), uAltura);
  vec3 n = normalize(vN);
  float f = abs(dot(n, normalize(uOjo - vP)));
  a *= pow(f, uBorde);
  vec3 base = mix(uColor, uViejo, 1.0 - exp(-vEdad / (uVida * 0.5)));
  float l = clamp(dot(n, uSol) * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = uLuzPropia > 0.5 ? base : mix(base * uSombra, base, l) * (0.9 + 0.2 * vRuido);
  vec3 srgb = linearToOutputTexel(vec4(col, 1.0)).rgb;
  gl_FragColor = uLuzPropia > 0.5 ? vec4(srgb * a, a * 0.8) : vec4(srgb, a);
}`;

/** Cono de condensación (Max-Q) y halo de plasma: cáscara con borde luminoso y vetas. */
const CASCARA_VERT = /* glsl */ `
uniform vec3 uOjo;
varying vec3 vN;
varying vec3 vV;
varying vec3 vL;
void main() {
  vN = normal;
  vV = uOjo - position;
  vL = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const CASCARA_FRAG = /* glsl */ `
uniform float uT;
uniform float uOp;
uniform float uModo; // 0: condensación (blanca, mezcla normal); 1: plasma (luz propia)
uniform vec3 uA;
uniform vec3 uB;
uniform vec2 uZ; // tramo de la cáscara en z (frente arriba): se desvanece hacia atrás
varying vec3 vN;
varying vec3 vV;
varying vec3 vL;
${GLSL_RUIDO}
void main() {
  vec3 n = normalize(vN);
  float f = abs(dot(n, normalize(vV)));
  float ang = atan(vL.y, vL.x);
  float vetas = 0.55 + 0.45 * ruido1(ang * 9.0 + vL.z * 0.08 - uT * (uModo > 0.5 ? 9.0 : 1.5));
  vec3 col;
  float a;
  if (uModo < 0.5) {
    float borde = pow(1.0 - f, 1.4);
    float k = clamp((vL.z - uZ.x) / (uZ.y - uZ.x), 0.0, 1.0);
    a = uOp * (0.5 + 0.5 * borde) * vetas * smoothstep(0.0, 0.7, k) * (1.0 - smoothstep(0.93, 1.0, k));
    // Sombreado gris azulado en el lado de sombra: blanco puro no despegaba del mar claro del atlas.
    col = mix(uA * vec3(0.7, 0.74, 0.8), uA, clamp(0.35 + 0.65 * vetas * (1.0 - 0.5 * borde), 0.0, 1.0));
    gl_FragColor = vec4(linearToOutputTexel(vec4(col, 1.0)).rgb, a);
  } else {
    float borde = pow(1.0 - f, 1.1);
    // Más fuerte en la panza (−y, el escudo térmico, de cara al flujo).
    float panza = 0.3 + 0.7 * smoothstep(-0.3, 0.9, -n.y);
    // El filo de la cáscara se desvanece: sin él, de cerca se veía una elipse dura alrededor de la nave.
    a = uOp * (0.35 + borde) * panza * vetas * smoothstep(0.05, 0.6, f);
    col = mix(uA, uB, clamp(borde * 1.2 + 0.2 * sin(uT * 13.0 + vL.z), 0.0, 1.0));
    gl_FragColor = vec4(linearToOutputTexel(vec4(col, 1.0)).rgb * a, a * 0.7);
  }
}`;

/** Puntos de tamaño fijo en píxeles (líneas punteadas en pantalla y marcas de hito), con un borde oscuro tenue. */
const PUNTO_VERT = /* glsl */ `
attribute float aTam;
attribute vec4 aColor;
varying vec4 vC;
void main() {
  vC = aColor;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aColor.a <= 0.002 ? 0.0 : aTam;
}`;
const PUNTO_FRAG = /* glsl */ `
uniform float uAnillo;
varying vec4 vC;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float nucleo = smoothstep(0.66, 0.5, d);
  if (uAnillo > 0.5) nucleo *= smoothstep(0.22, 0.36, d);
  float halo = smoothstep(1.0, 0.7, d);
  vec3 col = mix(vec3(0.08, 0.07, 0.06), vC.rgb, nucleo);
  float a = max(nucleo, halo * 0.4) * vC.a;
  if (a < 0.01) discard;
  gl_FragColor = vec4(linearToOutputTexel(vec4(col, 1.0)).rgb, a);
}`;

/** Rótulo: cuadro de texto pegado a un punto 3D, de tamaño fijo en píxeles. */
const ROTULO_VERT = /* glsl */ `
uniform vec3 uAncla;
uniform vec2 uTam;
uniform vec2 uDesp;
uniform vec2 uRes;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 c = projectionMatrix * modelViewMatrix * vec4(uAncla, 1.0);
  if (c.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  c.xy += (uDesp + uv * uTam) * 2.0 / uRes * c.w;
  c.z = -c.w * 0.999; // delante de todo
  gl_Position = c;
}`;
const ROTULO_FRAG = /* glsl */ `
uniform sampler2D uMapa;
uniform float uOp;
varying vec2 vUv;
void main() {
  vec4 t = texture2D(uMapa, vUv);
  if (t.a * uOp < 0.01) discard;
  gl_FragColor = vec4(t.rgb, t.a * uOp);
}`;

// ── Piezas ─────────────────────────────────────────────────────────────────────

const OJO = new THREE.Vector3();
/** Pone en uOjo la posición de la cámara en el marco local del objeto. */
const ojoLocal = (o: THREE.Object3D, u: {value: THREE.Vector3}) => {
  o.updateWorldMatrix(true, false);
  u.value.copy(OJO);
  o.worldToLocal(u.value);
};

/** Sistema de bocanadas instanciadas, ordenadas de lejos a cerca cada fotograma (el humo se superpone bien). */
type Bocanada = {p: THREE.Vector3; tam: number; c: THREE.Color; a: number; rot: number; v: number; g: THREE.Color; vs: number};
const nubeBB = (n: number, luz = false, relieve = 1, volumen = false) => {
  const base = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.getAttribute('position'));
  const aC = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const aCol = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const aTRV = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const aBr = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aBrillo', aBr);
  geo.setAttribute('aCentro', aC);
  geo.setAttribute('aColor', aCol);
  geo.setAttribute('aTRV', aTRV);
  geo.instanceCount = n;
  const uSol = {value: new THREE.Vector2(0.3, 0.9)};
  const mat = new THREE.ShaderMaterial({
    vertexShader: BB_VERT, fragmentShader: BB_FRAG, transparent: true, depthWrite: false,
    ...(luz ? MEZCLA_LUZ : {blending: THREE.NormalBlending}),
    uniforms: {uFoco: FOCO_PARTICULAS, uRes: RESOLUCION, uMapa: {value: texAtlas()}, uSol, uLuzPropia: {value: luz ? 1 : 0},
      uRelieve: {value: relieve}, uVolumen: {value: volumen ? 1 : 0}, uT: TIEMPO_PARTICULAS},
  });
  const malla = new THREE.Mesh(geo, mat);
  malla.frustumCulled = false;
  suavizarParticulas(malla, mat);
  const P: Bocanada[] = Array.from({length: n}, () => ({p: new THREE.Vector3(), tam: 0, c: new THREE.Color(), a: 0, rot: 0, v: 0,
    g: new THREE.Color(0, 0, 0), vs: 1}));
  const orden = Array.from({length: n}, (_, i) => i);
  const prof = new Float32Array(n);
  const M = new THREE.Matrix4();
  const w0 = new THREE.Vector3();
  const w1 = new THREE.Vector3();
  /**
   * Rellena las bocanadas; con PANTALLA, las ordena por profundidad y orienta la luz del sol en pantalla. `luz`, tras
   * rellenarlas todas: la luz de la nube entera (src/luz-nube.ts: sombra propia, cielo y llama), que escribe c, g y vs.
   */
  const fijar = (f: (i: number, q: Bocanada) => void, sol?: THREE.Vector3, luz?: (P: Bocanada[]) => void) => {
    for (let i = 0; i < n; i++) {
      const q = P[i];
      q.a = 0;
      q.tam = 0;
      q.rot = 0;
      q.v = i % 4;
      q.g.setRGB(0, 0, 0);
      q.vs = 1;
      f(i, q);
    }
    luz?.(P);
    if (PANTALLA.activa) {
      malla.updateWorldMatrix(true, false);
      M.multiplyMatrices(PANTALLA.matriz, malla.matrixWorld);
      const e = M.elements;
      for (let i = 0; i < n; i++) {
        const p = P[i].p;
        prof[i] = P[i].a > 0.002 ? e[3] * p.x + e[7] * p.y + e[11] * p.z + e[15] : -1e30;
      }
      orden.sort((a, b) => prof[b] - prof[a]);
      if (sol) {
        // El sol, proyectado: de qué lado de la pantalla se iluminan las bocanadas.
        let c = P[orden[0]].p;
        for (const i of orden) if (P[i].a > 0.002) c = P[i].p;
        w0.copy(c).applyMatrix4(M);
        w1.copy(c).addScaledVector(sol, Math.max(1, P[orden[0]].tam)).applyMatrix4(M);
        const dx = (w1.x - w0.x) * RESOLUCION.value.x;
        const dy = (w1.y - w0.y) * RESOLUCION.value.y;
        const l = Math.hypot(dx, dy);
        if (l > 1e-6) uSol.value.set(dx / l, dy / l);
      }
    }
    for (let k = 0; k < n; k++) {
      const q = P[orden[k]];
      aC.setXYZ(k, q.p.x, q.p.y, q.p.z);
      aCol.setXYZW(k, q.c.r, q.c.g, q.c.b, clamp01(q.a));
      aTRV.setXYZ(k, q.tam, q.rot, q.v);
      aBr.setXYZW(k, q.g.r, q.g.g, q.g.b, q.vs);
    }
    aC.needsUpdate = aCol.needsUpdate = aTRV.needsUpdate = aBr.needsUpdate = true;
  };
  return {malla, fijar, P};
};

/**
 * Caja en pantalla (fracciones del cuadro, y hacia abajo) de unos puntos de un marco cuya matriz a recorte es M; null si
 * ninguno queda delante de la cámara o la caja cae fuera del cuadro. Para los sujetos que lee el crítico (src/reel.ts).
 */
const cajaPantalla = (M: THREE.Matrix4, pts: THREE.Vector3[]): [number, number, number, number] | null => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const q = new THREE.Vector4();
  for (const p of pts) {
    q.set(p.x, p.y, p.z, 1).applyMatrix4(M);
    if (!(q.w > 1e-9)) continue;
    const fx = (q.x / q.w + 1) / 2, fy = (1 - q.y / q.w) / 2;
    x0 = Math.min(x0, fx); x1 = Math.max(x1, fx); y0 = Math.min(y0, fy); y1 = Math.max(y1, fy);
  }
  if (!(x1 > 0 && y1 > 0 && x0 < 1 && y0 < 1)) return null;
  return [Math.max(0, x0), Math.max(0, y0), Math.min(1, x1), Math.min(1, y1)];
};
/**
 * Vértices de muestra (≤ ~3000) de una pieza en su propio marco, partidos en lo alto (> ALTO_MESA + 6 m: la torre) y lo
 * bajo (la mesa, la losa y los depósitos). Con la caja alineada de toda la pieza (8 esquinas de 146 m de alto y la explanada
 * entera) la caja en pantalla de un plano oblicuo cubría medio cuadro, pueblo incluido; con los vértices sale la silueta.
 */
const muestrasVertices = (pieza: THREE.Object3D) => {
  const todos: THREE.Vector3[] = [];
  const v = new THREE.Vector3();
  const mi = new THREE.Matrix4();
  pieza.traverse((x) => {
    const m = x as THREE.Mesh;
    const pos = m.isMesh ? (m.geometry?.getAttribute('position') as THREE.BufferAttribute | undefined) : undefined;
    if (!pos) return;
    const inst = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh) : null;
    const n = inst ? inst.count : 1;
    const paso = Math.max(1, Math.floor((pos.count * n) / 400));
    for (let k = 0; k < n; k++) {
      if (inst) inst.getMatrixAt(k, mi);
      for (let i = (k * 7) % paso; i < pos.count; i += paso) {
        v.fromBufferAttribute(pos, i);
        if (inst) v.applyMatrix4(mi);
        todos.push(v.clone().applyMatrix4(m.matrixWorld));
      }
    }
  });
  const corte = ALTO_MESA + 6;
  return {alto: todos.filter((p) => p.z > corte), bajo: todos.filter((p) => p.z <= corte)};
};
/**
 * Caja en pantalla de unas bocanadas (fracciones, y hacia abajo): cada una proyectada con su radio visible (0,6 del
 * tamaño: el borde del sprite es ruido que se desvanece) y la caja por percentiles 4–96 % (unas pocas bocanadas lejanas o
 * enormes y casi transparentes estiraban la caja a medio cuadro). Null si no hay bocanadas que se vean.
 */
const cajaBocanadasPantalla = (P: Bocanada[], M: THREE.Matrix4, aMin = 0.06): [number, number, number, number] | null => {
  const xs0: number[] = [], xs1: number[] = [], ys0: number[] = [], ys1: number[] = [];
  const q = new THREE.Vector4(), r = new THREE.Vector4();
  for (const b of P) {
    if (b.a <= aMin || !(b.tam > 0)) continue;
    q.set(b.p.x, b.p.y, b.p.z, 1).applyMatrix4(M);
    if (!(q.w > 1e-9)) continue;
    const cx = (q.x / q.w + 1) / 2, cy = (1 - q.y / q.w) / 2;
    let rad = 0;
    for (const [dx, dy, dz] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
      r.set(b.p.x + dx * b.tam, b.p.y + dy * b.tam, b.p.z + dz * b.tam, 1).applyMatrix4(M);
      if (r.w > 1e-9) rad = Math.max(rad, Math.hypot((r.x / r.w - q.x / q.w) / 2, (r.y / r.w - q.y / q.w) / 2));
    }
    rad *= 0.6;
    xs0.push(cx - rad); xs1.push(cx + rad); ys0.push(cy - rad); ys1.push(cy + rad);
  }
  if (xs0.length < 3) return null;
  const pct = (a: number[], f: number) => a.sort((u, w) => u - w)[Math.min(a.length - 1, Math.max(0, Math.round(f * (a.length - 1))))];
  const x0 = pct(xs0, 0.04), x1 = pct(xs1, 0.96), y0 = pct(ys0, 0.04), y1 = pct(ys1, 0.96);
  if (!(x1 > 0 && y1 > 0 && x0 < 1 && y0 < 1)) return null;
  return [Math.max(0, x0), Math.max(0, y0), Math.min(1, x1), Math.min(1, y1)];
};
/** Puntos de un cilindro de eje `eje` desde `base` (largo y radio en el mismo marco): bases y mitad, con su radio. */
const puntosCilindro = (base: THREE.Vector3, eje: THREE.Vector3, largo: number, radio: number) => {
  const u = new THREE.Vector3(1, 0, 0);
  if (Math.abs(eje.x) > 0.9) u.set(0, 1, 0);
  const v = new THREE.Vector3().crossVectors(eje, u).normalize();
  u.crossVectors(v, eje).normalize();
  const pts: THREE.Vector3[] = [];
  for (const f of [0, 0.5, 1]) {
    const c = base.clone().addScaledVector(eje, largo * f);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) pts.push(c.clone().addScaledVector(u, a * radio).addScaledVector(v, b * radio));
  }
  return pts;
};

/** Llama de tres capas (núcleo blanco con diamantes, llama naranja, halo rojizo ancho), de z = 0 a z = −1. */
const columna = (colores = {nucleo: '#F4F8FF', llama: '#FFE8B0', tibio: '#FF9A3C', halo: '#FF6A1E'}, diamantes = 0.9, entrada = 0.04) => {
  const g = new THREE.Group();
  const capas: {m: THREE.Mesh; mat: THREE.ShaderMaterial; r: number; largo: number; abre: number; op: number; exp: number; base: THREE.Color[]}[] = [];
  const def: [number, number, number, number, number, string, string, string, number, number][] = [
    // rBoca, rFin, largo, abre (cuánto le afecta la apertura), op, caliente, tibio, frío, diamantes, caída
    [1.6, 3.8, 1.25, 1.25, 0.28, colores.halo, colores.halo, '#B8340E', 0, 1.6],
    // Núcleo: en las fotos (IFT-5) el chorro satura a blanco en la primera mitad de la llama, no en un hilo junto a la
    // tobera (telemetría: núcleo casi blanco 0,6–0,99 del primer 30 % con cielo limpio; el de antes, 0,0–0,15).
    [1, 2.3, 1, 1, 0.95, colores.llama, colores.tibio, colores.halo, diamantes * 0.35, 1.5],
    [0.78, 1.25, 0.55, 0.45, 1, colores.nucleo, colores.nucleo, colores.llama, diamantes, 1.3],
  ];
  for (const [rBoca, rFin, largo, abre, op, cal, tib, fri, dia, caida] of def) {
    // 48 tramos a lo largo: la silueta la deforma la turbulencia (con 20 se veían los quiebros de la malla).
    const geo = new THREE.CylinderGeometry(rBoca, rFin, 1, 32, 48, true).rotateX(Math.PI / 2).translate(0, 0, -0.5);
    // El núcleo es un chorro casi recto junto a la tobera (temblor 0,03–0,04 en el despegue del IFT-5); la llama y el
    // halo se deshilachan (0,05–0,09 en el aterrizaje).
    const ruga = rBoca < 0.8 ? 0.55 : rBoca < 1.2 ? 0.85 : 1.1;
    const mat = new THREE.ShaderMaterial({
      vertexShader: FLAMA_VERT, fragmentShader: FLAMA_FRAG, transparent: true, depthWrite: false, ...MEZCLA_LUZ, side: THREE.DoubleSide,
      uniforms: {uT: {value: 0}, uOp: {value: op}, uDiamantes: {value: dia}, uEntrada: {value: entrada}, uCaida: {value: caida}, uRuga: {value: ruga}, uCaliente: {value: lin(cal)},
        uTibio: {value: lin(tib)}, uFrio: {value: lin(fri)}, uOjo: {value: new THREE.Vector3()}},
    });
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    m.renderOrder = 4;
    g.add(m);
    // A poco empuje (encendido) sólo se ve el núcleo en la tobera: halo y llama crecen con el cuadrado del empuje.
    capas.push({m, mat, r: 1, largo, abre, op, exp: rBoca < 0.8 ? 1 : 2, base: [lin(cal), lin(tib), lin(fri)]});
  }
  // En altura (aire enrarecido) el penacho de metano y oxígeno se ve rosado y translúcido, con el núcleo blanco en las
  // toberas (IFT-3 desde Isla Blanca e IFT-5, referencias/llamas/: emisión medida ≈ (150, 90, 80) sobre el cielo).
  const rosa = [lin('#FFF1EC'), lin('#F6A893'), lin('#C9707F')];
  /** r: radio en la boca; largo; ancho: apertura con la altura; op: intensidad. */
  /** tenue: transparencia del cuerpo y del halo con la altura (aire enrarecido); el núcleo en la tobera sigue saturado
   *  (IFT-3 e IFT-5 a gran altura: punto blanco con estrella en las toberas aunque el penacho sea translúcido). */
  const fijar = (t: number, r: number, largo: number, ancho: number, op: number, altura = 0, tenue = 1) => {
    g.visible = op > 0.01;
    if (!g.visible) return;
    for (const [i, c] of capas.entries()) {
      // El núcleo (última capa) sigue blanco; cuerpo y halo viran al rosa con la altura.
      const f = i === capas.length - 1 ? altura * 0.4 : altura;
      c.mat.uniforms.uCaliente.value.copy(c.base[0]).lerp(rosa[0], f);
      c.mat.uniforms.uTibio.value.copy(c.base[1]).lerp(rosa[1], f);
      c.mat.uniforms.uFrio.value.copy(c.base[2]).lerp(rosa[2], f);
      const k = 1 + (ancho - 1) * c.abre;
      c.m.scale.set(r * k, r * k, largo * c.largo);
      c.mat.uniforms.uT.value = t;
      c.mat.uniforms.uOp.value = c.op * Math.pow(op, c.exp) * (i === capas.length - 1 ? 1 : tenue);
      ojoLocal(c.m, c.mat.uniforms.uOjo);
    }
  };
  return {grupo: g, fijar};
};

/** Puntos en píxeles: líneas punteadas que se recorren en pantalla (mismo paso a cualquier zoom) y marcas. */
const puntos = (n: number, anillo = false) => {
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const tam = new THREE.Float32BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
  const col = new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pos);
  geo.setAttribute('aTam', tam);
  geo.setAttribute('aColor', col);
  const mat = new THREE.ShaderMaterial({vertexShader: PUNTO_VERT, fragmentShader: PUNTO_FRAG, transparent: true, depthWrite: false,
    uniforms: {uAnillo: {value: anillo ? 1 : 0}}});
  const obj = new THREE.Points(geo, mat);
  obj.frustumCulled = false;
  obj.renderOrder = 6;
  let k = 0;
  const M = new THREE.Matrix4();
  const a4 = new THREE.Vector4();
  const b4 = new THREE.Vector4();
  const p = new THREE.Vector3();
  const empezar = () => {
    k = 0;
    obj.updateWorldMatrix(true, false);
    M.multiplyMatrices(PANTALLA.matriz, obj.matrixWorld);
  };
  const poner = (q: THREE.Vector3, px: number, c: THREE.Color, a: number) => {
    if (k >= n) return;
    pos.setXYZ(k, q.x, q.y, q.z);
    tam.setX(k, px * RESOLUCION.value.y / 1080);
    col.setXYZW(k, c.r, c.g, c.b, a);
    k++;
  };
  /** Recorre la polilínea en pantalla y pone un punto cada `paso` px (con PANTALLA; sin ella, uno por vértice). */
  const linea = (pts: THREE.Vector3[], paso: number, px: number, c: THREE.Color, a: number) => {
    const esc = RESOLUCION.value.y / 1080;
    if (!PANTALLA.activa) {
      for (const q of pts) poner(q, px, c, a);
      return;
    }
    let resto = 0;
    for (let i = 0; i + 1 < pts.length && k < n; i++) {
      a4.set(pts[i].x, pts[i].y, pts[i].z, 1).applyMatrix4(M);
      b4.set(pts[i + 1].x, pts[i + 1].y, pts[i + 1].z, 1).applyMatrix4(M);
      if (a4.w <= 0 || b4.w <= 0) continue;
      const ax = (a4.x / a4.w) * RESOLUCION.value.x / 2;
      const ay = (a4.y / a4.w) * RESOLUCION.value.y / 2;
      const bx = (b4.x / b4.w) * RESOLUCION.value.x / 2;
      const by = (b4.y / b4.w) * RESOLUCION.value.y / 2;
      // Tramos lejos de la pantalla: se saltan (con su longitud), sin gastar puntos.
      const fuera = (x: number, y: number) => Math.abs(x) > RESOLUCION.value.x || Math.abs(y) > RESOLUCION.value.y;
      const L = Math.hypot(bx - ax, by - ay);
      if (fuera(ax, ay) && fuera(bx, by) && L < RESOLUCION.value.x) {
        resto = (resto + L) % (paso * esc);
        continue;
      }
      let s = paso * esc - resto;
      while (s <= L && k < n) {
        p.lerpVectors(pts[i], pts[i + 1], s / Math.max(L, 1e-6));
        poner(p, px, c, a);
        s += paso * esc;
      }
      resto = L - (s - paso * esc);
    }
  };
  const acabar = () => {
    for (let i = k; i < n; i++) col.setW(i, 0);
    pos.needsUpdate = tam.needsUpdate = col.needsUpdate = true;
    geo.setDrawRange(0, n);
  };
  return {obj, empezar, linea, poner, acabar};
};

/** Metros (de cohete) de la base de la pila sobre la mesa; separados, muy lejos. */
const altPilaM = (z: number, mesa: number, kfp: number, separado: boolean) => (!separado ? Math.max(0, z - mesa) / kfp : 1e6);
/**
 * Factor de lectura de la nube del suelo: el de la pila mientras la pila está en ella (escalas de lectura compartidas,
 * hasta ~300 m), y el de la plataforma después; nunca crece con el agrandamiento de la pila en vuelo.
 */
export const factorNubeSuelo = (fpPad: number, fpPila: number, altPila: number) => {
  const k = Math.min(1, Math.max(0, (altPila - 150) / 300));
  return Math.max(1, fpPila * (1 - k) + Math.min(fpPila, fpPad) * k);
};

/** Rótulo de texto en pantalla (canvas propio; se redibuja solo si cambia el texto o la escala). */
type EstiloRotulo = 'hito' | 'nave' | 'propulsor';
const FUENTE = '"Inter", "Noto Sans", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
const rotulo = () => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 4;
  let tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  const uAncla = {value: new THREE.Vector3()};
  const uTam = {value: new THREE.Vector2(1, 1)};
  const uDesp = {value: new THREE.Vector2()};
  const uMapa = {value: tex};
  const uOp = {value: 0};
  const mat = new THREE.ShaderMaterial({vertexShader: ROTULO_VERT, fragmentShader: ROTULO_FRAG, transparent: true, depthWrite: false,
    depthTest: false, uniforms: {uAncla, uTam, uDesp, uMapa, uOp, uRes: RESOLUCION}});
  const obj = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0), mat);
  obj.frustumCulled = false;
  obj.renderOrder = 8;
  let clave = '';
  let texto = '';
  const fijar = (estilo: EstiloRotulo, lineas: string[], ancla: THREE.Vector3, op: number) => {
    uAncla.value.copy(ancla);
    uOp.value = op;
    obj.visible = op > 0.01;
    texto = lineas.filter(Boolean).join(' · ');
    const esc = Math.max(0.5, RESOLUCION.value.y / 1080);
    const k = `${estilo}|${lineas.join('|')}|${esc.toFixed(2)}`;
    if (!obj.visible || k === clave) return;
    clave = k;
    const c = cv.getContext('2d')!;
    // Tamaños para que se lean en 1080p (letra de ≥ 15 px de alto en la línea del dato), como los textos del atlas.
    const tit = Math.round((estilo === 'hito' ? 21 : 20) * esc);
    const sub = Math.round((estilo === 'hito' ? 22 : 26) * esc);
    const padX = Math.round(13 * esc);
    const padY = Math.round(9 * esc);
    const sombra = Math.round(6 * esc); // margen para la sombra de la placa
    const fTit = `700 ${tit}px ${FUENTE}`;
    const fSub = `600 ${sub}px ${FUENTE}`;
    const ctx2 = c as CanvasRenderingContext2D & {letterSpacing?: string};
    ctx2.letterSpacing = `${(1.2 * esc).toFixed(1)}px`;
    c.font = fTit;
    let w = c.measureText(lineas[0]).width;
    ctx2.letterSpacing = '0px';
    c.font = fSub;
    for (const l of lineas.slice(1)) w = Math.max(w, c.measureText(l).width);
    const barra = Math.round(5 * esc);
    const W = Math.ceil(w + padX * 2 + barra) + sombra * 2;
    const H = Math.ceil(padY * 2 + tit * 1.2 + (lineas.length - 1) * sub * 1.22) + sombra * 2;
    if (cv.width !== W || cv.height !== H) {
      cv.width = W;
      cv.height = H;
      tex.dispose();
      tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.NoColorSpace;
      uMapa.value = tex;
    }
    c.clearRect(0, 0, W, H);
    // Placa del atlas (mm-placa, src/capas.ts): tinta casi opaca, filo claro fino y sombra suave; letra crema.
    const x0 = sombra;
    const y0 = sombra;
    const w0 = W - sombra * 2;
    const h0 = H - sombra * 2;
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.4)';
    c.shadowBlur = 6 * esc;
    c.shadowOffsetY = 2 * esc;
    c.fillStyle = tinta(0.88);
    c.beginPath();
    c.roundRect(x0, y0, w0, h0, 4 * esc);
    c.fill();
    c.restore();
    c.strokeStyle = FILO;
    c.lineWidth = Math.max(1, esc);
    c.beginPath();
    c.roundRect(x0 + 0.5, y0 + 0.5, w0 - 1, h0 - 1, 4 * esc);
    c.stroke();
    // Barra del color de quien habla: nave crema, propulsor ámbar, hito rojo del atlas.
    c.fillStyle = estilo === 'propulsor' ? '#E8A33A' : estilo === 'nave' ? '#F7F1E6' : '#D9502B';
    c.fillRect(x0 + 3 * esc, y0 + 4 * esc, barra - 2 * esc, h0 - 8 * esc);
    c.textBaseline = 'top';
    ctx2.letterSpacing = `${(1.2 * esc).toFixed(1)}px`;
    c.font = fTit;
    c.fillStyle = estilo === 'propulsor' ? '#F2C27A' : '#CFC3AE';
    c.fillText(lineas[0], x0 + barra + padX, y0 + padY);
    ctx2.letterSpacing = '0px';
    c.font = fSub;
    c.fillStyle = CREMA;
    lineas.slice(1).forEach((l, i) => c.fillText(l, x0 + barra + padX, y0 + padY + tit * 1.2 + i * sub * 1.22));
    tex.needsUpdate = true;
    uTam.value.set(W, H);
  };
  return {obj, fijar, uDesp, uTam, texto: () => texto, liberar: () => tex.dispose()};
};

// ── Efecto ─────────────────────────────────────────────────────────────────────

export type OpcionesMision = {
  /** Plataforma (unidades de mundo, z = 0). */
  en: THREE.Vector3;
  /** Exageración de los vehículos, la torre y la nube (metros de mapa por metro de cohete). */
  escala: number;
  /** Segundo del encendido. */
  inicio: number;
  /** Rumbo de salida (°, 0 = norte, horario). Por defecto 97°: el de los vuelos desde Starbase. */
  rumbo?: number;
  /** Fases que se cuentan (todas por defecto) y, si se quiere, el segundo de vídeo de cada una. */
  fases?: FaseOpcion[] | null;
  /** Segundo de vídeo (desde el encendido) en que la vista espacial toma la nave (subida al espacio, src/vista-espacial.ts):
   *  desde ahí la nave del mapa no se pinta, para que nunca se vean dos naves a la vez. */
  naveHasta?: number;
  /** Final del propulsor: capturado por la torre (por defecto) o amerizaje con explosión. */
  regreso?: 'torre' | 'amerizaje';
  /** Telemetría (velocidad, altitud, reloj de misión) junto a los vehículos. */
  telemetria?: boolean;
  /** Traza en el suelo con los hitos (MECO, separación, SECO…). */
  hitos?: boolean;
  /** Torre y mesa de lanzamiento. */
  torre?: boolean;
  /** Cono de condensación en el Max-Q. */
  condensacion?: boolean;
  /** [lon, lat] de la plataforma y conversión a unidades de mundo: con ellos, la traza sigue la Tierra real. */
  origen?: LonLat;
  aMundo?: (p: LonLat) => THREE.Vector3;
  /**
   * Otro cohete en lugar de Starship (src/espacio-infra/cohetes3d.ts, construirCohete): grupo en metros con
   * «etapa-inferior» y «etapa-superior» y userData {corte, radio, alto}. Misma misión y trayectoria; sin captura.
   */
  vehiculo?: THREE.Group;
  /** Alto (m) de la mesa sobre la que despega (por defecto la de Starbase, 20 m). */
  altoMesa?: number;
  /** Sin la nube y el resplandor del suelo de Starship: los pone el despegue propio del vehículo (src/efectos-lanzamiento.ts). */
  sinNubeSuelo?: boolean;
  /** Nombre del vehículo en la telemetría, por idioma del vídeo (por defecto STARSHIP). */
  nombreVehiculo?: {es: string; en: string};
};

const Z = new THREE.Vector3(0, 0, 1);
const H_PILA = ALTO_SUPER_HEAVY + ALTO_STARSHIP;
const R_COHETE = 4.5;
/** Altura de la base del propulsor capturado (los palillos a 98 m lo toman bajo las aletas de rejilla). */
const ALTO_CAPTURA = 37;
/** Bocanadas del vapor de la captura: las primeras ~70 % las levanta el chorro; el resto, el venteo tras la captura. */
const N_VAPOR_TORRE = 220;
/**
 * Palillos de la torre en la captura, con los tiempos del IFT-5 (13-10-2024): abiertos mientras el propulsor baja con el
 * encendido de aterrizaje; empiezan a cerrarse cuando entra entre ellos (T+6:43) y se cierran del todo al contacto
 * (~T+6:55). Tras el contacto, el peso del propulsor asienta los palillos con un pequeño rebote amortiguado (segundos de
 * vídeo `e` desde la captura). Devuelve el ángulo de apertura de cada palillo (rad): 0,3 abierto, 0,03 cerrado.
 */
export const aperturaPalillos = (T: number, e: number) => {
  const cierre = suave(408, T_CAPTURA - 0.3, T);
  const rebote = e > 0 ? 0.012 * Math.exp(-e / 0.35) * Math.sin(e * 16) : 0;
  return THREE.MathUtils.lerp(0.3, 0.03, cierre) + rebote;
};
/** Asiento del propulsor sobre los palillos tras el contacto (m reales): los pasadores bajan hasta los raíles. */
export const asientoCaptura = (e: number) => 1.4 * suave(0, 0.45, e);

const reloj2 = (T: number) => {
  const t = Math.round(Math.abs(T));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${T < 0 ? 'T−' : 'T+'}${h ? `${h}:${p(m)}` : p(m)}:${p(t % 60)}`;
};

// ── Idioma del vídeo ────────────────────────────────────────────────────────────
// Todo texto visible (telemetría y hitos) va en el idioma del vídeo (opciones.idioma); src/capas.ts lo fija en cada
// fotograma. En el vídeo EN salían «STARSHIP · ENCENDIDO» (Starship desde Necoclí, 03-11).
let idioma: 'es' | 'en' = 'es';
export const fijarIdiomaMision = (x: 'es' | 'en' | undefined) => {
  idioma = x === 'en' ? 'en' : 'es';
};
/** Rótulos de la misión en inglés (los que usa SpaceX en sus retransmisiones). */
export const TEXTOS_MISION_EN: Record<string, string> = {
  'ENCENDIDO': 'IGNITION', 'DESPEGUE': 'LIFTOFF', 'MAX-Q': 'MAX-Q', 'ASCENSO': 'ASCENT', 'SEPARACIÓN EN CALIENTE': 'HOT STAGING',
  'ASCENSO DE LA NAVE': 'SHIP ASCENT', 'COSTA SUBORBITAL': 'SUBORBITAL COAST', 'REINGRESO': 'REENTRY', 'CAÍDA DE PANZA': 'BELLY FLOP',
  'GIRO Y ENCENDIDO': 'FLIP AND BURN', 'AMERIZAJE': 'SPLASHDOWN', 'GIRO': 'FLIP', 'ENCENDIDO DE VUELTA': 'BOOSTBACK BURN',
  'CAÍDA': 'DESCENT', 'ENCENDIDO DE ATERRIZAJE': 'LANDING BURN', 'CAPTURADO': 'CAUGHT', 'MECO': 'MECO', 'SECO': 'SECO',
  'SEPARACIÓN': 'STAGE SEPARATION', 'CAPTURA EN LA TORRE': 'TOWER CATCH', 'AMERIZAJE DEL PROPULSOR': 'BOOSTER SPLASHDOWN',
  'STARSHIP': 'STARSHIP', 'SUPER HEAVY': 'SUPER HEAVY',
  'SEPARACIÓN DE ETAPAS': 'STAGE SEPARATION', 'ASCENSO DE LA ETAPA SUPERIOR': 'UPPER STAGE ASCENT', 'PRIMERA ETAPA': 'FIRST STAGE',
};
const rotuloMision = (es: string) => (idioma === 'en' ? TEXTOS_MISION_EN[es] ?? es : es);
const miles = (x: number) => (idioma === 'en' ? Math.round(x).toLocaleString('en-US')
  : Math.round(x).toLocaleString('es-ES').replace(/\./g, ' '));
/** Decimal con la coma (ES) o el punto (EN). */
const dec1 = (x: number) => (idioma === 'en' ? x.toFixed(1) : x.toFixed(1).replace('.', ','));

/**
 * Misión de Starship completa. Ver la cabecera del archivo; las fases inactivas no se pintan (sin 'separacion' la pila
 * sigue entera y se pierde; sin 'regreso' el propulsor se va tras el encendido de vuelta; sin 'orbita', 'reingreso' o
 * 'amerizaje', la nave se pierde en altura tras la última fase activa).
 */
/** Para identificar el claro de cada plataforma en src/zonas-despejadas.ts. */
let numPlataforma = 0;
export const misionStarship = (o: OpcionesMision): Efecto => {
  const grupo = new THREE.Group();
  grupo.position.copy(o.en);
  // El suelo de la plataforma (z = 0 del grupo, la losa): la nube, el vapor y las salpicaduras se funden con él.
  declararSuelo(grupo, 0);
  const k = o.escala;
  const plan = planMision(o.fases);
  const reloj = relojMision(plan);
  const act = plan.activas;
  const sep = act.has('separacion');
  const torreSi = o.torre !== false;
  const captura = act.has('regreso') && sep && (o.regreso ?? 'torre') === 'torre' && torreSi;
  const regresoMar = act.has('regreso') && sep && !captura;
  const tel = o.telemetria !== false;
  const hitosSi = o.hitos !== false;
  const rumbo = o.rumbo ?? 97;
  // Último instante real que se cuenta de la nave.
  const finNave = act.has('amerizaje') ? 4100 : act.has('reingreso') ? 3700 : act.has('orbita') ? 2700 : sep ? 600 : 260;

  // Conversión de [lon, lat] a mundo: la del mapa si la hay; si no (banco de pruebas), plana alrededor del origen.
  const origen: LonLat = o.origen ?? [-97.157, 25.997];
  const aMundo = o.aMundo ?? ((p: LonLat) => new THREE.Vector3((p[0] - origen[0]) * 111320 * Math.cos((origen[1] * Math.PI) / 180),
    (p[1] - origen[1]) * 110540, 0));
  const O = aMundo(origen);
  const sueloEn = (lonlat: [number, number]) => aMundo(lonlat).sub(O);

  // Tabla de la nave: suelo (mundo, relativo a la plataforma), altitud real (m) y velocidad (km/h).
  const tabla = tablaNave(origen, rumbo);
  const tabT = tabla.T;
  const nT = tabT.length;
  const tx = new Float32Array(nT);
  const ty = new Float32Array(nT);
  const talt = new Float32Array(nT);
  const tvel = new Float32Array(nT);
  {
    for (let i = 0; i < nT; i++) {
      const p = sueloEn([tabla.lon[i], tabla.lat[i]]);
      tx[i] = p.x;
      ty[i] = p.y;
      talt[i] = tabla.alt[i] * 1000;
    }
    for (let i = 0; i < nT; i++) tvel[i] = velocidadNave(tabT[i]);
  }
  const indice = (T: number) => {
    if (T <= tabT[0]) return [0, 0] as const;
    if (T >= tabT[nT - 1]) return [nT - 2, 1] as const;
    let lo = 0;
    let hi = nT - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (tabT[m] > T) hi = m;
      else lo = m;
    }
    return [lo, (T - tabT[lo]) / (tabT[lo + 1] - tabT[lo])] as const;
  };
  const leer = (arr: Float32Array, T: number) => {
    const [i, f] = indice(T);
    return arr[i] + (arr[i + 1] - arr[i]) * f;
  };
  /** Suelo bajo la nave (o la pila) y su altitud real (m). */
  const naveSuelo = (T: number, v = new THREE.Vector3()) => v.set(leer(tx, Math.min(T, T_AMERIZAJE)), leer(ty, Math.min(T, T_AMERIZAJE)), 0);
  const naveAlt = (T: number) => (T <= 0 ? 0 : leer(talt, T));
  const naveVel = (T: number) => (T <= 0 || T >= T_AMERIZAJE ? 0 : leer(tvel, T));
  /** Propulsor tras la separación: por la misma gran circunferencia, a la torre o al mar. */
  const boosterDR = (T: number) => (T <= T_SEP ? ASC_DR(T) : (regresoMar ? REG_DR_MAR : REG_DR_TORRE)(Math.min(T, T_CAPTURA)));
  const boosterAltR = (T: number) => (T <= T_SEP ? ASC_ALT(T) : Math.max(0, REG_ALT(Math.min(T, T_CAPTURA)))) * 1000;
  const boosterSuelo = (T: number, v = new THREE.Vector3()) => v.copy(sueloEn(destino(origen[0], origen[1], rumbo, boosterDR(T))));
  /** Despegue legible a escala de mapa: la pila sube enseguida una vez y media su altura (exagerada) sobre la torre. */
  const gLift = (T: number) => suave(0, 16, T);

  // ── Torre ──
  let torre: THREE.Object3D | null = null;
  let terreno: TerrenoPlataforma | null = null;
  const idDespeje = `plataforma-${++numPlataforma}`;
  let liberada = false;
  let brazos: THREE.Object3D[] = [];
  /** Vértices de muestra de la torre (estructura, > ALTO_MESA + 6 m) y de la mesa con la losa, en el marco del modelo. */
  let puntosTorre: {alto: THREE.Vector3[]; bajo: THREE.Vector3[]} | null = null;
  if (torreSi) {
    torre = torreLanzamiento();
    // Asentada en el terreno (auditor 13-11): claro desbrozado, sombras con el sol real y árboles apartados. Lee la
    // geometría por cuerpos, así que va ANTES de fusionar mallas.
    terreno = terrenoPlataforma(torre);
    // Una llamada de dibujo por material (src/optimizar3d.ts); los palillos (userData.lado) siguen siendo pivotes.
    if (OPTIMIZAR_3D) optimizarPieza(torre, {lod: false});
    // Caja de la torre, la mesa, la losa y sus depósitos en el marco del modelo (sujeto del crítico); sin el claro del
    // terreno, que es suelo y no pieza.
    torre.updateMatrixWorld(true);
    puntosTorre = muestrasVertices(torre);
    torre.add(terreno.grupo);
    // La torre, del lado opuesto al rumbo de ascenso (en Starbase, rumbo 97°: al oeste de la pila): el cohete se aleja
    // de ella al inclinarse, desde cualquier sitio. El modelo la tiene en +x.
    torre.rotation.z = Math.atan2(-Math.cos((rumbo * Math.PI) / 180), -Math.sin((rumbo * Math.PI) / 180));
    brazos = (torre.userData.brazos as THREE.Object3D[]) ?? [];
    grupo.add(torre);
    // Partículas suaves (src/particulas-suaves.ts): el vapor y el polvo se funden con el tablero de la mesa (marco en cajón
    // de 30 m, de ALTO_MESA − 4,6 a ALTO_MESA, con el faldón encima), la pieza opaca grande del modelo
    // (src/modelos-nuevos.ts, torreLanzamiento); la celosía, las patas y las columnas de la torre dejan ver la nube de
    // detrás (en las fotos del IFT-5 la nube pasa entre las patas) y su corte es de menos de 2 m: no cuentan.
    declararCajas(grupo, [
      {obj: torre, caja: new THREE.Box3(new THREE.Vector3(-15, -15, ALTO_MESA - 4.6), new THREE.Vector3(15, 15, ALTO_MESA + 1.4))},
    ]);
    despejar(idDespeje, origen[0], origen[1], torre.rotation.z, Math.hypot(CLARO.a, CLARO.b) + 40, (x, y) => enClaro(x, y, 6));
    // Carretera de acceso hasta la vía REAL de OSM más cercana (src/accesos-osm.ts); solo a escala real y con sitio real.
    if (o.origen && k === 1) {
      const giro = torre.rotation.z;
      const ponerAcceso = (vias: Via[]) => {
        if (liberada || !vias.length) return;
        const puerta = (dx: number, dy: number): [number, number] => {
          const c = Math.cos(-giro), sn = Math.sin(-giro), lx = dx * c - dy * sn, ly = dx * sn + dy * c;
          let r = 0;
          while (r < 700 && distBorde(lx * r, ly * r) > 0) r += 2;
          return [dx * (r - 6), dy * (r - 6)];
        };
        const t = trazarAcceso(vias, (p) => { const v = sueloEn(p); return [v.x, v.y]; }, puerta);
        if (t && !t.existente) grupo.add(mallaAcceso(t.puntos));
      };
      const vias = viasCercanas(origen[0], origen[1]);
      if (vias) ponerAcceso(vias);
      else void precargarAccesos(origen[0], origen[1]).then(ponerAcceso);
    }
  }
  // Sombras de la pila en la mesa y del propulsor al volver (se mueven con ellos).
  const sombraPila = sombraCilindro();
  const sombraProp = sombraCilindro();
  grupo.add(sombraPila.malla, sombraProp.malla);

  // ── Vehículos ──
  const pila = pilaStarship();
  const booster = pila.userData.booster as THREE.Group;
  const nave = pila.userData.nave as THREE.Group;
  // Rol de cada vehículo (los bancos de prueba los buscan sin depender de su alto: scripts/llamas-banco).
  booster.userData.rol = 'propulsor';
  nave.userData.rol = 'nave';
  pila.remove(booster, nave);
  if (OPTIMIZAR_3D) for (const v of [booster, nave]) optimizarPieza(v, {lod: false});
  // Otro cohete (infraestructura espacial): se apagan las mallas de Starship y se cuelgan sus dos etapas en los mismos
  // pivotes; la etapa superior arranca en el corte (HI) en lugar de a los 71 m del Super Heavy.
  const veh = o.vehiculo;
  const HI = veh ? Number(veh.userData.corte) : ALTO_SUPER_HEAVY;
  const kR = veh ? Number(veh.userData.radio) / R_COHETE : 1;
  if (veh) {
    for (const v of [booster, nave]) v.traverse((x) => { if ((x as THREE.Mesh).isMesh) x.visible = false; });
    const inf = veh.getObjectByName('etapa-inferior');
    const sup = veh.getObjectByName('etapa-superior');
    if (inf) booster.add(inf);
    if (sup) {
      sup.position.z = -HI;
      nave.add(sup);
    }
  }
  nave.position.set(0, 0, 0);
  grupo.add(booster, nave);
  // Al nivel del mar la columna de 33 Raptor sale casi blanca en las fotos (sobreexpuesta), con sólo un filo amarillo-
  // naranja (IFT-5, «Liftoff» de Jurvetson); con la paleta naranja de antes, a escala de vídeo el blanco del núcleo se
  // mezclaba con el halo y quedaba un palito naranja (núcleo 0,00 en todos los fotogramas del reel).
  const pBooster = columna({nucleo: '#FFFFFF', llama: '#FFF2D8', tibio: '#FFC274', halo: '#FF8A3A'});
  booster.add(pBooster.grupo);
  const pNave = columna({nucleo: '#F6F9FF', llama: '#FFF0C8', tibio: '#FFB25C', halo: '#FF7A2A'}, 0.7);
  pNave.grupo.position.z = -1.2;
  nave.add(pNave.grupo);
  // 33 llamas individuales que se funden en la columna (sólo se distinguen en primer plano).
  const geoLlama = new THREE.CylinderGeometry(0.5, 0.95, 1, 12, 24, true).rotateX(Math.PI / 2).translate(0, 0, -0.5);
  const matLlama = new THREE.ShaderMaterial({vertexShader: FLAMA_VERT, fragmentShader: FLAMA_FRAG, transparent: true, depthWrite: false,
    ...MEZCLA_LUZ, side: THREE.DoubleSide, uniforms: {uT: {value: 0}, uOp: {value: 1}, uDiamantes: {value: 1.1}, uEntrada: {value: 0.04}, uCaida: {value: 2.6}, uRuga: {value: 0.5},
      uCaliente: {value: lin('#EEF5FF')}, uTibio: {value: lin('#FFE3A6')}, uFrio: {value: lin('#FF9A3C')}, uOjo: {value: new THREE.Vector3()}}});
  const llamas = new THREE.InstancedMesh(geoLlama, matLlama, 33);
  {
    const m = new THREE.Matrix4();
    MOTORES_SUPER_HEAVY.forEach(([x, y], i) => llamas.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, 0),
      new THREE.Quaternion(), new THREE.Vector3(1, 1, 30))));
  }
  llamas.frustumCulled = false;
  llamas.renderOrder = 4;
  llamas.scale.set(kR, kR, 1);
  booster.add(llamas);
  // Llama desviada en la plataforma: con la pila sobre la mesa, el chorro de los 33 Raptor choca con la placa de acero
  // refrigerada (agua del «deluge») y sale a ras de suelo en abanico, una bola anaranjada más ancha que la mesa (como
  // en los IFT). Doce conos horizontales radiales; se apaga cuando el propulsor sube ~60 m.
  const desvio = new THREE.InstancedMesh(new THREE.CylinderGeometry(2.2, 7.5, 1, 16, 24, true).rotateX(Math.PI / 2).translate(0, 0, -0.5),
    new THREE.ShaderMaterial({vertexShader: FLAMA_VERT, fragmentShader: FLAMA_FRAG, transparent: true, depthWrite: false, ...MEZCLA_LUZ,
      side: THREE.DoubleSide, uniforms: {uT: {value: 0}, uOp: {value: 0}, uDiamantes: {value: 0}, uEntrada: {value: 0.02}, uCaida: {value: 1.4}, uRuga: {value: 1.2},
        uCaliente: {value: lin('#FFF1C8')}, uTibio: {value: lin('#FF9A3C')}, uFrio: {value: lin('#D9541C')}, uOjo: {value: new THREE.Vector3()}}}), 12);
  {
    const m = new THREE.Matrix4();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.26;
      const d = new THREE.Vector3(Math.cos(a), Math.sin(a), 0.08).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), d);
      desvio.setMatrixAt(i, m.compose(new THREE.Vector3(0, 0, 3.5), q, new THREE.Vector3(1, 1, 38 + 10 * Math.sin(i * 2.1))));
    }
  }
  desvio.frustumCulled = false;
  desvio.renderOrder = 4;
  desvio.visible = false;
  grupo.add(desvio);
  // Disco de los 33 motores y halo bajo la base; halo de la nave.
  const disco = new THREE.Mesh(new THREE.CircleGeometry(4.6, 40).rotateX(Math.PI), new THREE.MeshBasicMaterial({map: texMotores(),
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide}));
  disco.position.z = -0.05;
  disco.scale.set(kR, kR, 1);
  booster.add(disco);
  // Luces de las llamas del propulsor y de la nave (src/llama-incandescente.ts).
  const luzB = luzLlama('#FFB070');
  const luzN = luzLlama('#FFC48A');
  grupo.add(luzB.luz, luzN.luz);
  const _escala = new THREE.Vector3();
  const escalaMundo = () => (grupo.updateWorldMatrix(true, false), _escala.setFromMatrixScale(grupo.matrixWorld).x);
  const haloBase = destello('#FFC37A', texBrilloLlama());
  booster.add(haloBase.obj);
  const haloNave = destello('#FFD9A0', texBrilloLlama());
  nave.add(haloNave.obj);
  // Chorros por las rejillas del anillo de separación en caliente (12, radiales, hacia fuera y atrás).
  const chorros = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.7, 2.2, 1, 10, 6, true).rotateX(Math.PI / 2).translate(0, 0, -0.5),
    new THREE.ShaderMaterial({vertexShader: FLAMA_VERT, fragmentShader: FLAMA_FRAG, transparent: true, depthWrite: false, ...MEZCLA_LUZ,
      side: THREE.DoubleSide, uniforms: {uT: {value: 0}, uOp: {value: 0}, uDiamantes: {value: 0}, uEntrada: {value: 0.04}, uCaida: {value: 2}, uRuga: {value: 1.0},
        uCaliente: {value: lin('#FFF4DA')}, uTibio: {value: lin('#FF9A3C')}, uFrio: {value: lin('#E2541A')}, uOjo: {value: new THREE.Vector3()}}}), 12);
  {
    const m = new THREE.Matrix4();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.13;
      const d = new THREE.Vector3(Math.cos(a), Math.sin(a), -0.55).normalize();
      // El cono mira a −z: se gira −z hacia d.
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), d);
      chorros.setMatrixAt(i, m.compose(new THREE.Vector3(Math.cos(a) * 4.5, Math.sin(a) * 4.5, 70.3), q, new THREE.Vector3(1, 1, 22)));
    }
  }
  chorros.frustumCulled = false;
  chorros.renderOrder = 4;
  // La separación en caliente (chorros por las rejillas del anillo) es de Starship; los demás separan en frío.
  if (veh) chorros.scale.setScalar(0);
  booster.add(chorros);
  // Ventanas del anillo de separación en caliente (brillan con los chorros) y alerones de la nave (se mueven en el
  // reingreso y se pliegan en el giro final): src/modelos-nuevos.ts.
  const luzAnillo = booster.userData.luzAnillo as THREE.Mesh | undefined;
  const aletas = (nave.userData.aletas as THREE.Object3D[] | undefined) ?? [];

  // Cono de condensación (Max-Q): alrededor del anillo de unión, abierto hacia atrás.
  const conoMat = new THREE.ShaderMaterial({vertexShader: CASCARA_VERT, fragmentShader: CASCARA_FRAG, transparent: true, depthWrite: false,
    side: THREE.DoubleSide, uniforms: {uT: {value: 0}, uOp: {value: 0}, uModo: {value: 0}, uA: {value: lin('#FFFFFF')}, uB: {value: lin('#FFFFFF')},
      uOjo: {value: new THREE.Vector3()}, uZ: {value: new THREE.Vector2(45, 75)}}});
  const cono = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 14, 30, 40, 6, true).rotateX(Math.PI / 2).translate(0, 0, 60), conoMat);
  cono.frustumCulled = false;
  cono.renderOrder = 2;
  if (veh) cono.scale.set(kR, kR, HI / ALTO_SUPER_HEAVY);
  booster.add(cono);
  const conoMat2 = conoMat.clone();
  conoMat2.uniforms.uZ.value = new THREE.Vector2(16, 34);
  const cono2 = new THREE.Mesh(new THREE.CylinderGeometry(4.7, 10, 18, 40, 6, true).rotateX(Math.PI / 2).translate(0, 0, 25), conoMat2);
  cono2.frustumCulled = false;
  cono2.renderOrder = 2;
  if (veh) cono2.scale.set(kR, kR, 1);
  nave.add(cono2);

  // Plasma del reingreso: cáscara alrededor de la panza y halo; estela ionizada detrás.
  const plasmaMat = new THREE.ShaderMaterial({vertexShader: CASCARA_VERT, fragmentShader: CASCARA_FRAG, transparent: true, depthWrite: false,
    ...MEZCLA_LUZ, side: THREE.DoubleSide, uniforms: {uT: {value: 0}, uOp: {value: 0}, uModo: {value: 1}, uA: {value: lin('#FF4FA3')},
      uB: {value: lin('#FF9A3C')}, uOjo: {value: new THREE.Vector3()}, uZ: {value: new THREE.Vector2(0, 1)}}});
  const plasma = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), plasmaMat);
  // Envolvente holgada (no ciñe el casco: de cerca, una cáscara justa dejaba un aro naranja pegado a la silueta).
  plasma.scale.set(R_COHETE * 2.6, R_COHETE * 2.2, ALTO_STARSHIP * 0.66);
  plasma.position.set(0, -R_COHETE * 1.0, ALTO_STARSHIP * 0.47);
  plasma.frustumCulled = false;
  plasma.renderOrder = 5;
  nave.add(plasma);
  const haloPlasma = destello('#FF6FB4');
  grupo.add(haloPlasma.obj);
  const estelaIon = columna({nucleo: '#FFE3F2', llama: '#FF7DC0', tibio: '#FF8A3D', halo: '#C43A7A'}, 0, 0.3);
  grupo.add(estelaIon.grupo);

  // Marcador de la nave a escala de continente (un punto de luz donde la nave ya no se ve).
  const marcaNave = destello('#FFFFFF', texHalo(), true);
  grupo.add(marcaNave.obj);
  const marcaBooster = destello('#FFD49A', texHalo(), true);
  grupo.add(marcaBooster.obj);

  // ── Suelo: resplandor y nube de lanzamiento (marco local en metros de cohete, ×k) ──
  const local = new THREE.Group();
  local.scale.setScalar(k);
  grupo.add(local);
  const suelo = new THREE.Mesh(new THREE.CircleGeometry(110, 48), new THREE.MeshBasicMaterial({map: texHalo(), color: lin('#FF9A4A'),
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false}));
  suelo.position.z = 0.8;
  if (!o.sinNubeSuelo) local.add(suelo);
  const NN = 1400;
  const nube = nubeBB(NN, false, 1, true); // volumen con ruido 3D (crítica del 12-11: mancha blanca plana)
  nube.malla.renderOrder = 1;
  if (!o.sinNubeSuelo) local.add(nube.malla);
  const solLocal = new THREE.Vector3(-0.5, 0.45, 1).normalize();
  // Luz de la nube (src/luz-nube.ts): vistas de las bocanadas, fuentes (columna de la llama y chorro en la mesa) y salida.
  const vistaLuz: BocanadaLuz[] = Array.from({length: NN}, () => ({p: new THREE.Vector3(), r: 0, a: 0, c: new THREE.Color()}));
  const fuentesNube: FuenteLuz[] = [0, 1, 2, 3, 4, 5].map(() => ({a: new THREE.Vector3(), b: new THREE.Vector3(), color: COL_LLAMA, potencia: 0, d0: 30}));
  const luzNube: LuzBocanada[] = [];
  const vistaCaptura: BocanadaLuz[] = Array.from({length: N_VAPOR_TORRE}, () => ({p: new THREE.Vector3(), r: 0, a: 0, c: new THREE.Color()}));
  const fuenteCaptura: FuenteLuz[] = [{a: new THREE.Vector3(), b: new THREE.Vector3(), color: COL_LLAMA, potencia: 0, d0: 20}];
  const luzCaptura: LuzBocanada[] = [];

  // ── Estelas: tubos por la trayectoria real (se mueven con la exageración por uniformes) ──
  const lados = 12;
  /** Tubo por la trayectoria de la nave en los instantes `muestras` (s reales), con su edad y su altitud por vértice. */
  const geoTubo = (muestras: number[]) => {
    const geo = new THREE.BufferGeometry();
    const pos: number[] = [];
    const rad: number[] = [];
    const aT: number[] = [];
    const aAlt: number[] = [];
    const aLift: number[] = [];
    const aEje: number[] = [];
    const idx: number[] = [];
    let normal: THREE.Vector3 | null = null;
    const c = new THREE.Vector3();
    const c1 = new THREE.Vector3();
    const c0 = new THREE.Vector3();
    const tray = (T: number, v: THREE.Vector3) => naveSuelo(T, v).setZ(naveAlt(T));
    muestras.forEach((T, i) => {
      tray(T, c);
      tray(T + 0.3, c1);
      tray(Math.max(0, T - 0.3), c0);
      const tg = c1.sub(c0);
      if (tg.lengthSq() < 1e-9) tg.copy(Z);
      tg.normalize();
      // Antes de la separación el humo sale del propulsor; después, de la nave (eje × altura del propulsor exagerado).
      const eje = T > T_SEP ? tg : new THREE.Vector3();
      if (!normal) normal = new THREE.Vector3().crossVectors(tg, Math.abs(tg.z) < 0.9 ? Z : new THREE.Vector3(1, 0, 0)).normalize();
      else normal.addScaledVector(tg, -normal.dot(tg)).normalize();
      const bin = new THREE.Vector3().crossVectors(tg, normal).normalize();
      for (let j = 0; j < lados; j++) {
        const a = (j / lados) * Math.PI * 2;
        const r = normal.clone().multiplyScalar(Math.cos(a)).addScaledVector(bin, Math.sin(a));
        pos.push(c.x, c.y, c.z);
        rad.push(r.x, r.y, r.z);
        aT.push(T);
        aAlt.push(c.z);
        aLift.push(gLift(T));
        aEje.push(eje.x, eje.y, eje.z);
      }
      if (i > 0) {
        for (let j = 0; j < lados; j++) {
          const a = (i - 1) * lados + j;
          const b = (i - 1) * lados + ((j + 1) % lados);
          idx.push(a, b, b + lados, a, b + lados, a + lados);
        }
      }
    });
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aRadial', new THREE.Float32BufferAttribute(rad, 3));
    geo.setAttribute('aT', new THREE.Float32BufferAttribute(aT, 1));
    geo.setAttribute('aAlt', new THREE.Float32BufferAttribute(aAlt, 1));
    geo.setAttribute('aLift', new THREE.Float32BufferAttribute(aLift, 1));
    geo.setAttribute('aEje', new THREE.Float32BufferAttribute(aEje, 3));
    geo.setIndex(idx);
    return geo;
  };
  const muestrasE: number[] = [];
  for (let t = 0; t < 30; t += 0.25) muestrasE.push(t);
  for (let t = 30; t < 200; t += 0.5) muestrasE.push(t);
  for (let t = 200; t <= 600; t += 2) muestrasE.push(t);
  const geoE = geoTubo(muestrasE);
  const uniE = () => ({uT: {value: 0}, uMesa: {value: 0}, uExtra: {value: 0}, uOffNave: {value: 0}, uFoco: FOCO_PARTICULAS,
    uOjo: {value: new THREE.Vector3(0, 0, 1e7)}, uSol: {value: solLocal}, uAltura: {value: 1}, uAbre: {value: 1 / 30}});
  const estelaHumo = new THREE.Mesh(geoE, new THREE.ShaderMaterial({vertexShader: ESTELA_VERT, fragmentShader: ESTELA_FRAG, transparent: true,
    depthWrite: false, uniforms: {...uniE(), uMinPx: {value: 5}, uR0: {value: 7 * k}, uCrece: {value: 2.6 * k}, uViento: {value: 1},
      uColor: {value: lin('#FAF7F1')}, uViejo: {value: lin('#CFC8BD')}, uSombra: {value: lin('#9AA3B3')}, uOp: {value: 0.86},
      uVida: {value: 260}, uEntrada: {value: 2}, uBorde: {value: 0.9}, uLuzPropia: {value: 0}}}));
  const estelaFuego = new THREE.Mesh(geoE, new THREE.ShaderMaterial({vertexShader: ESTELA_VERT, fragmentShader: ESTELA_FRAG, transparent: true,
    depthWrite: false, ...MEZCLA_LUZ, uniforms: {...uniE(), uMinPx: {value: 1.6}, uR0: {value: 3 * k}, uCrece: {value: 0.6 * k},
      uViento: {value: 0}, uColor: {value: lin('#FFE2A8')}, uViejo: {value: lin('#FF8A3D')}, uSombra: {value: lin('#FFFFFF')},
      uOp: {value: 0.85}, uVida: {value: 7}, uEntrada: {value: 0.01}, uBorde: {value: 0.7}, uLuzPropia: {value: 1}}}));
  for (const m of [estelaHumo, estelaFuego]) {
    m.frustumCulled = false;
    grupo.add(m);
  }
  estelaHumo.renderOrder = 1;
  estelaFuego.renderOrder = 3;
  // Reingreso: franja de gas ionizado por la trayectoria (resplandor ancho y núcleo), rosa que pasa a naranja.
  const muestrasP: number[] = [];
  for (let t = 2850; t <= 3700; t += 4) muestrasP.push(t);
  const geoP = geoTubo(muestrasP);
  const plasmaTubo = (minPx: number, r0: number, op: number, color: string, viejo: string) => {
    const m = new THREE.Mesh(geoP, new THREE.ShaderMaterial({vertexShader: ESTELA_VERT, fragmentShader: ESTELA_FRAG, transparent: true,
      depthWrite: false, ...MEZCLA_LUZ, uniforms: {...uniE(), uAltura: {value: 0}, uAbre: {value: 0}, uMinPx: {value: minPx},
        uR0: {value: r0 * k}, uCrece: {value: 0.4 * k}, uViento: {value: 0}, uColor: {value: lin(color)}, uViejo: {value: lin(viejo)},
        uSombra: {value: lin('#FFFFFF')}, uOp: {value: op}, uVida: {value: 110}, uEntrada: {value: 0.01}, uBorde: {value: 0.6},
        uLuzPropia: {value: 1}}}));
    m.frustumCulled = false;
    m.renderOrder = 3;
    grupo.add(m);
    return m;
  };
  const franjas = [plasmaTubo(18, 18, 0.3, '#FF4F9E', '#FF7A3A'), plasmaTubo(4, 4, 0.65, '#FFB3D6', '#FF9A5A')];

  // ── Separación: destello, anillo de choque y anillo de humo ──
  const haloSep = destello('#FFC277');
  grupo.add(haloSep.obj);
  const anilloSep = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({map: texAnillo(), color: lin('#FFD2A0'),
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide}));
  anilloSep.frustumCulled = false;
  anilloSep.renderOrder = 4;
  grupo.add(anilloSep);
  const humoSep = nubeBB(110);
  humoSep.malla.renderOrder = 2;
  grupo.add(humoSep.malla);

  // ── Amerizajes: salpicadura (y explosión) del propulsor en el golfo y de la nave en el Índico ──
  const salpB = nubeBB(240);
  const salpN = nubeBB(240);
  const bolaB = destello('#FF8A2A');
  const bolaN = destello('#FF8A2A');
  // ── Captura en la torre: vapor y polvo del encendido de aterrizaje sobre la plataforma y el vapor que queda tras la
  // captura (IFT-5, 13-10-2024: el chorro de los 13 motores barre la mesa y, ya en los palillos, el propulsor ventea).
  const vaporTorre = nubeBB(N_VAPOR_TORRE);
  for (const s of [salpB, salpN, vaporTorre]) {
    s.malla.renderOrder = 2;
    grupo.add(s.malla);
  }
  grupo.add(bolaB.obj, bolaN.obj);
  // Anillo de espuma que se abre sobre el agua en cada amerizaje.
  const espuma = () => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({map: texAnillo(), color: lin('#FFFFFF'),
      transparent: true, depthWrite: false, opacity: 0}));
    m.frustumCulled = false;
    m.renderOrder = 1;
    grupo.add(m);
    return m;
  };
  const espumaB = espuma();
  const espumaN = espuma();

  // ── Capa de información: traza en el suelo, recorrido del propulsor, hitos y telemetría ──
  const lineas = puntos(6000);
  const marcas = puntos(24, true);
  grupo.add(lineas.obj, marcas.obj);
  const tagNave = rotulo();
  const tagBooster = rotulo();
  grupo.add(tagNave.obj, tagBooster.obj);
  type Hito = {T: number; nombre: string; fase: FaseMision; propulsor?: boolean; r: ReturnType<typeof rotulo>};
  const hitos: Hito[] = ([
    {T: T_MAXQ, nombre: 'MAX-Q', fase: 'maxq'},
    {T: T_MECO, nombre: 'MECO', fase: 'separacion'},
    {T: T_SEP, nombre: 'SEPARACIÓN', fase: 'separacion'},
    {T: T_CAPTURA, nombre: captura ? 'CAPTURA EN LA TORRE' : 'AMERIZAJE DEL PROPULSOR', fase: 'regreso', propulsor: true},
    {T: T_SECO, nombre: 'SECO', fase: 'orbita'},
    {T: T_REINGRESO, nombre: 'REINGRESO', fase: 'reingreso'},
    {T: T_AMERIZAJE, nombre: 'AMERIZAJE', fase: 'amerizaje'},
  ] as Omit<Hito, 'r'>[]).filter((h) => act.has(h.fase) && (h.fase !== 'regreso' || sep)).map((h) => ({...h, r: rotulo()}));
  for (const h of hitos) grupo.add(h.r.obj);
  // Polilíneas de la traza (cada 2 s en el ascenso, cada 10 s después) y del propulsor en el aire.
  const trazaT: number[] = [];
  for (let t = 0; t < 600; t += 2) trazaT.push(t);
  for (let t = 600; t <= 3930; t += 10) trazaT.push(t);
  trazaT.push(T_AMERIZAJE);
  const trazaP = trazaT.map((T) => naveSuelo(T).setZ(0));
  const regT: number[] = [];
  for (let t = T_SEP; t <= T_CAPTURA; t += 2) regT.push(t);
  const finTraza = act.has('amerizaje') ? T_AMERIZAJE : act.has('reingreso') ? 3880 : act.has('orbita') ? T_REINGRESO : sep ? 600 : 200;
  const BLANCO = lin('#FFFFFF');
  const ROJO = lin('#C74227');
  const AMBAR = lin('#F2A93B');
  const CREMA = lin('#FFF4E2');

  // ── Utilidades del fotograma ──
  const q = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const alabeo = new THREE.Quaternion().setFromAxisAngle(Z, -0.8);
  // La nave, con su escudo de losetas (−y del modelo) de espaldas a la torre (que queda al oeste, −x): en la plataforma
  // el brazo de la nave se conecta por el lado de acero (sotavento), como en Starbase (fotos de SpaceX). Desde la cámara
  // se ve el contraste de media nave negra y media de acero.
  // Losetas (−y del modelo) hacia el rumbo, de espaldas a la torre: giro β = π − rumbo (Starbase: ≈ π/2).
  const alabeoNave = new THREE.Quaternion().setFromAxisAngle(Z, Math.PI - (rumbo * Math.PI) / 180);
  const v3 = new THREE.Vector3();
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const mInv = new THREE.Matrix4();
  const tA = new THREE.Vector3();
  const tB = new THREE.Vector3();
  const e4 = new THREE.Vector4();
  /** Quaternion del cuerpo con el morro hacia `morro` y la panza (−y) hacia `panza` (perpendiculares). */
  const cuerpo = (morro: THREE.Vector3, panza: THREE.Vector3, out: THREE.Quaternion) => {
    const zb = morro.clone().normalize();
    const yb = panza.clone().multiplyScalar(-1).addScaledVector(zb, panza.dot(zb)).normalize();
    const xb = new THREE.Vector3().crossVectors(yb, zb).normalize();
    return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xb, yb, zb));
  };
  const pxEn = (p: THREE.Vector3) => unidadesPorPx(grupo, p);
  /** Factor de lectura de un vehículo: ≥ 80 px la pila entera, hasta ×8. */
  // Con la cámara de seguimiento (primer plano a la altura del vehículo) no hay mínimos: el vehículo queda donde la
  // cámara lo busca (objetivoSeguido, al final del archivo, hace las mismas cuentas con factor 1).
  // Mínimo legible en pantalla: solo con piezas «destacadas, no a escala» (docs/ESCALA-REAL.md); a escala real, 1.
  const factor = (mpp: number) => (mpp > 0 && !PANTALLA.seguir && ESCALA_PIEZAS.noAEscala ? THREE.MathUtils.clamp((80 * mpp) / (H_PILA * k), 1, 8) : 1);
  /** Posición de la nave (base) en mundo para T, con la exageración del despegue. */
  const posNave = (T: number, mesa: number, extra: number, offNave: number, out: THREE.Vector3) => {
    naveSuelo(T, out).setZ(naveAlt(T) + (mesa + extra * gLift(T)) * (1 - suave(3700, 3905, T)));
    if (T > T_SEP) {
      // La nave va un cuerpo de propulsor por delante de la trayectoria de la base (sigue el humo).
      if (offNave) {
        naveSuelo(T + 0.3, tA).setZ(naveAlt(T + 0.3));
        naveSuelo(Math.max(0, T - 0.3), tB).setZ(naveAlt(Math.max(0, T - 0.3)));
        out.addScaledVector(tA.sub(tB).normalize(), offNave * (1 - suave(600, 900, T)));
      }
    }
    return out;
  };

  /** Claves de los sujetos en pantalla de esta misión (src/reel.ts, anotarSujeto). */
  const SUJ = {pila: {}, nave: {}, propulsor: {}, penachoB: {}, penachoN: {}, torre: {}, mesa: {}, vapor: {}, nube: {}};
  let tVideo = 0;
  const actualizar = (t: number) => {
    tVideo = t;
    TIEMPO_PARTICULAS.value = t;
    const s = t - o.inicio; // vídeo desde el encendido
    const T = reloj.T(s);
    grupo.visible = true;
    grupo.updateWorldMatrix(true, true);
    // Cámara en el marco del grupo (para el sombreado por vista) con PANTALLA; sin ella, desde arriba.
    if (PANTALLA.activa) {
      mInv.multiplyMatrices(PANTALLA.matriz, grupo.matrixWorld).invert();
      e4.set(0, 0, 1, 0).applyMatrix4(mInv);
      if (Math.abs(e4.w) > 1e-12) OJO.set(e4.x / e4.w, e4.y / e4.w, e4.z / e4.w);
      else OJO.set(0, 0, 1e9);
      OJO.applyMatrix4(grupo.matrixWorld);
    } else OJO.set(0, 0, 1e9).applyMatrix4(grupo.matrixWorld);

    // Escalas: la plataforma, la nave y el propulsor, cada uno según los metros por píxel donde está.
    const mppPad = pxEn(v3.set(0, 0, 0));
    // Plano de la captura (cámara de seguimiento desde el corte de captura − 1,4 s, servidor/regreso-propulsor.mjs): la
    // plataforma, la torre (~146 m) y el Super Heavy a escala REAL (factor 1) y la cámara cerca (zoom ~17,4), como el
    // plano de la torre de la retransmisión del IFT-5 (13-10-2024). Exagerados (×35) la explanada medía km y pisaba el mar.
    const enCaptura = captura && PANTALLA.seguir && s >= plan.en.regreso - 1.45;
    const enLlegada = captura && PANTALLA.seguir && s >= plan.en.regreso - LLEGADA_ANTES;
    const fpPad = factor(mppPad);
    // La plataforma (torre Mechazilla + mesa) SIEMPRE a escala real (regla madre: la losa nunca más grande que el pueblo;
    // crítico 11-11, PC t=0). Para que se lea, la cámara del despegue se acerca (z15–16), no se agranda la infraestructura.
    const kfp = enCaptura ? 1 : k * fpPad;
    const mesa = (o.altoMesa ?? ALTO_MESA) * kfp;
    const extra = H_PILA * kfp * 1.7 * (1 - 1 / kfp);
    if (torre) torre.scale.setScalar(kfp);

    // ── Posiciones ──
    const separado = sep && T >= T_SEP;
    const pN = posNave(T, mesa, extra, 0, new THREE.Vector3());
    const mppN = pxEn(pN);
    // Tras la separación la nave va sola: mínimo propio (≥ 72 px de alto), que entra poco a poco hasta el SECO para no
    // dar un salto de tamaño; en órbita, reingreso y amerizaje la nave se ve como nave, no como un punto.
    const fpSola = mppN > 0 && !PANTALLA.seguir && ESCALA_PIEZAS.noAEscala ? THREE.MathUtils.clamp((72 * mppN) / (ALTO_STARSHIP * k), 1, 40) : 1;
    const fpN = T < T_SEP ? fpPad : Math.max(factor(mppN), THREE.MathUtils.lerp(factor(mppN), fpSola, suave(T_SEP + 20, T_SECO, T)));
    // Cámara de seguimiento: la pieza seguida nunca baja de un tamaño legible (≥ 18 % del alto del cuadro). A 87 km de
    // altura el propulsor se perdía en el 9:16 (Starship desde Necoclí, 22 s).
    // Solo cuando no hay referencias de escala del terreno: el factor entra entre 1,5 y 4 km de altura (en la plataforma y
    // bajando a la torre, todo a escala real junto a la torre y el pueblo; crítico 11-11).
    // 12-11 («el cohete crece de pronto»): la ventana era 1,5–4 km de altura, que el reloj del vídeo recorre en ~1 s, y
    // la pila pasaba de ×1 a ×8 en ese segundo sin motivo de cámara. Ahora entra en escala logarítmica de 1,5 a 30 km
    // (~5 s de vídeo en el ascenso y ~3 s en la bajada del propulsor), monótona con la altura (factorLectura).
    const legible = (alto: number, mpp: number, altM = 1e9, peso = 1) =>
      (PANTALLA.seguir && mpp > 0 ? factorLectura(alto, RESOLUCION.value.y * mpp, altM, k, peso) : 0);
    const kN = Math.max(k * fpN, legible(T < T_SEP ? ALTO_SUPER_HEAVY + ALTO_STARSHIP : ALTO_STARSHIP, mppN, naveAlt(T)));
    const offNave = HI * kN;
    // Dirección de vuelo (de la base) y rumbo horizontal.
    const dT = T < 30 ? 0.4 : T < 600 ? 1 : 5;
    const pa = posNave(T + dT, mesa, extra, 0, new THREE.Vector3());
    const pb = posNave(Math.max(0, T - dT), mesa, extra, 0, new THREE.Vector3());
    const dir = pa.clone().sub(pb);
    if (T <= 0.2 || dir.lengthSq() < 1e-6) dir.copy(Z);
    dir.normalize();
    const rumboH = naveSuelo(T + 10, new THREE.Vector3()).sub(naveSuelo(Math.max(0, T - 10))).setZ(0);
    if (rumboH.lengthSq() < 1e-6) rumboH.set(Math.sin((rumbo * Math.PI) / 180), Math.cos((rumbo * Math.PI) / 180), 0);
    rumboH.normalize();

    // ── Pila / nave ──
    const naveViva = T < finNave && !(act.has('amerizaje') && s > reloj.video(T_AMERIZAJE) + 1.35) && !(o.naveHasta != null && s >= o.naveHasta);
    nave.visible = naveViva;
    nave.scale.setScalar(kN);
    const enMision = (T > 0 ? 1 : 0);
    if (!separado) {
      // Pila: el propulsor en la trayectoria, la nave encima.
      booster.position.copy(pN);
      booster.quaternion.copy(q.setFromUnitVectors(Z, dir)).multiply(alabeo);
      booster.scale.setScalar(kN);
      nave.position.copy(pN).addScaledVector(dir, HI * kN);
      nave.quaternion.copy(q.setFromUnitVectors(Z, dir)).multiply(alabeoNave);
      if (!sep && T > 230) booster.visible = nave.visible = false;
      else booster.visible = true;
    } else {
      nave.position.copy(posNave(T, mesa, extra, offNave, v3));
      // Actitud de la nave: prógrada; en el reingreso, de panza (ángulo de ataque ~70°); giro final y vuelco.
      if (T < T_REINGRESO - 40) nave.quaternion.copy(q.setFromUnitVectors(Z, dir)).multiply(alabeoNave);
      else {
        const gamma = Math.asin(THREE.MathUtils.clamp(-dir.z, -1, 1)); // bajo la horizontal
        const aoa = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(52, 90, suave(3450, 3800, T)));
        let cab = Math.max(0, aoa - gamma);
        // Giro (flip): de panza a vertical para el encendido de aterrizaje.
        cab = THREE.MathUtils.lerp(cab, Math.PI / 2, suave(T_GIRO + 4, T_GIRO + 22, T));
        const morro = rumboH.clone().multiplyScalar(Math.cos(cab)).addScaledVector(Z, Math.sin(cab));
        const panza = rumboH.clone().multiplyScalar(Math.sin(cab)).addScaledVector(Z, -Math.cos(cab));
        cuerpo(morro, panza, q2);
        const ent = suave(T_REINGRESO - 40, T_REINGRESO + 20, T);
        q.setFromUnitVectors(Z, dir).multiply(alabeoNave);
        nave.quaternion.copy(q).slerp(q2, ent);
        // Vuelco tras amerizar: se tumba sobre el agua.
        if (T > T_AMERIZAJE) {
          const vuelco = suave(0, 1.6, s - reloj.video(T_AMERIZAJE));
          q.setFromAxisAngle(new THREE.Vector3(-rumboH.y, rumboH.x, 0), -vuelco * Math.PI * 0.5);
          nave.quaternion.premultiply(q);
          nave.position.z = Math.max(0, nave.position.z) - vuelco * R_COHETE * kN * 0.6;
        }
      }
      // Propulsor: inercia, giro de vuelta (morro hacia la plataforma), caída de cola y captura o amerizaje.
      const TB = Math.min(T, T_CAPTURA);
      // m/px medidos donde ESTÁ el propulsor en este fotograma (12-11: se medía en booster.position, que aún era la del
      // fotograma anterior; a 2 fps, o tras un corte, el propulsor caía a 2–4 px en 24–25 s aunque debía leerse al 18 %).
      const mppBahora = pxEn(boosterSuelo(TB, vA).setZ(boosterAltR(TB)));
      const kB = Math.max(k * (T > 300 ? fpPad : factor(mppBahora)), legible(ALTO_SUPER_HEAVY, mppBahora, boosterAltR(Math.min(T, T_CAPTURA)), enLlegada ? 0 : 1));
      // Bajando hacia la torre, el propulsor a la escala de la torre (proporción real 71 m / 146 m, palillos a su altura).
      const kBc = enCaptura ? kfp : kB; // bajando, kB ya vuelve a escala real por debajo de 1,5 km
      booster.scale.setScalar(Math.max(kBc, 1e-6));
      const retraso = HI * kB * 0.7 * suave(T_SEP, T_SEP + 6, T) * (1 - suave(185, 215, T));
      const catchZ = (captura ? ALTO_CAPTURA : 0) * kfp;
      const liftB = THREE.MathUtils.lerp(mesa + extra, catchZ, suave(290, T_CAPTURA - 6, TB));
      boosterSuelo(TB, booster.position).setZ(boosterAltR(TB) + liftB - (captura ? asientoCaptura(s - reloj.video(T_CAPTURA)) * kfp : 0));
      const dSep = posNave(T_SEP + 0.5, mesa, extra, 0, vA).sub(posNave(T_SEP - 0.5, mesa, extra, 0, vB)).normalize();
      booster.position.addScaledVector(dSep, -retraso);
      const haciaPad = rumboH.clone().multiplyScalar(-1);
      const bb = haciaPad.clone().multiplyScalar(Math.cos(0.25)).addScaledVector(Z, Math.sin(0.25)).normalize();
      const qSep = q.setFromUnitVectors(Z, dSep).multiply(alabeo).clone();
      const qBB = new THREE.Quaternion().setFromUnitVectors(Z, bb).multiply(alabeo);
      const qCae = new THREE.Quaternion().setFromUnitVectors(Z, Z.clone().addScaledVector(haciaPad, -0.12).normalize()).multiply(alabeo);
      booster.quaternion.copy(qSep).slerp(qBB, suave(T_SEP + 1.5, T_SEP + 10, T));
      booster.quaternion.slerp(qCae, suave(221, 255, T));
      const qVertical = new THREE.Quaternion().copy(alabeo);
      booster.quaternion.slerp(qVertical, suave(380, 400, T));
      if (regresoMar && T > T_CAPTURA) {
        const vuelco = suave(0, 1.4, s - reloj.video(T_CAPTURA));
        q.setFromAxisAngle(new THREE.Vector3(-rumboH.y, rumboH.x, 0), vuelco * Math.PI * 0.5);
        booster.quaternion.premultiply(q);
      }
      const boosterVivo = act.has('regreso') ? !(regresoMar && s > reloj.video(T_CAPTURA) + 1.7) : T < 240;
      booster.visible = boosterVivo;
    }
    Object.assign(estadoMision, {s, torre: Boolean(torre?.visible && grupo.visible), torrePx: torre && mppPad > 0 ? (146 * kfp) / mppPad : 0,
      pilaPx: mppN > 0 ? (H_PILA * kN) / mppN : 0, propulsor: booster.visible, propulsorAltM: Math.max(0, boosterAltR(Math.min(T, T_CAPTURA))), propulsorDistM: separado ? boosterDR(T) * 1000 : 0,
      altoCuadro: RESOLUCION.value.y,
      // Alto en píxeles del propulsor (escala × 72 m / m por px donde está) y el seguimiento activo: lo mide la sonda de
      // escala (12-11: en el vídeo el propulsor salía diminuto en 24–25 s y la prueba node decía 18 %).
      propulsorPx: pxEn(booster.position) > 0 ? (ALTO_SUPER_HEAVY * booster.scale.x) / pxEn(booster.position) : 0, seguir: PANTALLA.seguir});

    // ── Sombras en el suelo con el sol real del sitio (src/plataforma-terreno.ts) ──
    {
      // En un estilo de foto, el sol de la hora y fecha del proyecto en el SITIO; si no, el fijo de las fichas.
      const solL = solEnLugar(origen[1]) ?? {azimut: SOL_AZIMUT, elevacion: (Math.atan2(1, SOMBRA_POR_ALTURA) * 180) / Math.PI};
      if (terreno && torre) terreno.fijarSol(solL.azimut, solL.elevacion, torre.rotation.z);
      const sv = dirSol(solL.azimut, solL.elevacion);
      const f = fuerzaSombra(solL.elevacion);
      // Pila sobre la mesa y subiendo: su sombra se aleja y se estira; arriba de ~600 m cae a kilómetros y se apaga.
      const ejeN = v3.set(0, 0, 1).applyQuaternion(nave.quaternion);
      const cimaN = new THREE.Vector3().copy(nave.position).addScaledVector(ejeN, ALTO_STARSHIP * nave.scale.z);
      const basePila = separado ? nave.position : booster.position;
      sombraPila.poner(basePila, cimaN, 9 * nave.scale.x, nave.visible ? sv : null, f * (1 - suave(250, 700, basePila.z)));
      // Propulsor al volver (o aún en la pila no se pinta aparte).
      const ejeB = new THREE.Vector3(0, 0, 1).applyQuaternion(booster.quaternion);
      const cimaB = new THREE.Vector3().copy(booster.position).addScaledVector(ejeB, ALTO_SUPER_HEAVY * booster.scale.z);
      sombraProp.poner(booster.position, cimaB, 9 * booster.scale.x, separado && booster.visible ? sv : null, f * (1 - suave(250, 700, booster.position.z)));
    }

    // ── Penachos ──
    const altB = Math.max(0, boosterAltR(Math.min(T, T_CAPTURA)));
    // Parpadeo de banda ancha (src/llama-incandescente.ts): antes dos senos (47 y 29 rad/s), un temblor regular.
    const parpLuz = parpadeoLlama(t);
    const parp = 1 + 0.3 * (parpLuz - 1);
    // Arranque escalonado de los 33 Raptor (~2 s hasta empuje pleno, antes del despegue en +2,2 s): el fogonazo de la
    // mesa crecía ×2,8 en 0,5 s (crítico de vídeo 9:16, t1,5, 12-11).
    const empuje = suave(0, 2.0, s);
    // Orden real del encendido: primero se ve el fuego (los 33 Raptor arrancan y llegan a empuje pleno en ~1 s) y
    // DESPUÉS brota la nube de vapor del sistema de agua y el polvo; antes el humo nacía a 0,3 s y tapaba la llama.
    const T_HUMO = 1.1;
    const mppB = Math.max(pxEn(booster.position), 0);
    const fpB = booster.scale.x / k;
    let opB = 0;
    let rB = 4.6;
    let largoB = 0;
    let anchoB = 1;
    if (!separado && T < (sep ? T_SEP : T_MECO + 0.5)) {
      // MECO de la separación en caliente: el Super Heavy apaga todos sus Raptor salvo los 3 centrales, que siguen
      // encendidos hasta soltar la nave (descripciones de los vuelos 2–5 de SpaceX; Wikipedia «Super Heavy»). Antes el
      // penacho se apagaba entero en el MECO y de T+2:36 a T+2:41 el propulsor subía sin llama (9:16/16:9 t17, 11-12).
      const tres = sep ? suave(T_MECO - 1, T_MECO, T) : 0;
      opB = sep ? empuje * (1 - 0.3 * tres) * (1 - suave(T_SEP - 0.4, T_SEP, T)) : empuje * (1 - suave(T_MECO - 1, T_MECO, T));
      const alto = suave(0.5, 3.5, s);
      // Columna de 33 Raptor (vídeos de los IFT): en la plataforma ~1,1 veces el alto del propulsor, más ancha que el
      // casco (≈ 1,25 · 9 m) con el penacho anaranjado abriéndose; crece al subir y se ensancha con la altitud. Con los
      // 3 centrales, un penacho más corto y estrecho.
      largoB = (80 + 140 * alto + Math.min(200, altB * 0.004)) * parp * (1 - 0.4 * tres);
      anchoB = (1.35 + Math.min(2.6, altB / 14000)) * (1 - 0.45 * tres);
      // Mínimos de lectura: ≥ 3,5 px de radio y ≥ 80 px de largo.
      rB = Math.max(4.6 * (1 - 0.4 * tres), (3.5 * mppB) / (k * fpB));
      largoB = Math.max(largoB, ((14 + 66 * alto) * mppB) / (k * fpB));
      // Cerca del suelo el chorro choca con la mesa: la columna llega justo al deflector (si siguiera bajo tierra, el
      // naranja y los diamantes quedarían enterrados y sólo se vería el núcleo blanco); el resto sale en abanico.
      const sobreSuelo = booster.position.z / Math.max(booster.scale.x, 1e-9);
      if (sobreSuelo < largoB) largoB = Math.max(28, sobreSuelo * 1.08);
    } else if (separado && act.has('regreso')) {
      const bb = suave(165, 167, T) * (1 - suave(219, 221, T));
      const at = suave(390, 393, T) * (1 - suave(T_CAPTURA - 3, T_CAPTURA - 0.5, T));
      opB = Math.max(bb, at);
      // Encendido de aterrizaje: 13 Raptor hasta ~T+6:41 y luego 3 (IFT-5). En las fotos de Jurvetson la llama de los 13
      // es un bulbo blanco más ancho que el propulsor (≈ 1,3 diámetros) y ~4 diámetros de largo; con 3, más estrecha.
      const trece = 1 - suave(399, 403, T);
      rB = Math.max(at > bb ? 2.8 + 1.8 * trece : 3.2, (3 * mppB) / (k * fpB));
      largoB = Math.max((at > bb ? 42 + 10 * trece : 60) * parp, (50 * mppB) / (k * fpB));
      anchoB = at > bb ? 1.25 + 0.3 * trece : 1.6; // encendido de vuelta: 3 Raptor centrales, llama corta (antes un abanico ×2,4)
    } else if (separado) {
      const bb = suave(165, 167, T) * (1 - suave(219, 221, T));
      opB = bb;
      rB = Math.max(3.2, (3 * mppB) / (k * fpB));
      largoB = Math.max(80, (50 * mppB) / (k * fpB));
      anchoB = 2.4;
    }
    // Penacho en altura: se abre y se vuelve translúcido (aire enrarecido; retransmisiones de los IFT, T+1:30–2:40). Con la
    // opacidad de la plataforma era una cuña naranja maciza de decenas de km sobre el golfo (QA 12-11, t=13–20 s).
    const tenue = separado ? 1 : 1 - 0.4 * suave(12000, 45000, altB);
    pBooster.fijar(t, rB, largoB, anchoB, opB * (booster.visible ? 1 : 0), separado ? 0 : suave(2500, 20000, altB), tenue);
    {
      const sobre = booster.position.z - mesa;
      const opD = separado ? 0 : opB * (1 - suave(20 * kfp, 140 * kfp, sobre));
      desvio.visible = opD > 0.02;
      desvio.scale.setScalar(kfp);
      const md = desvio.material as THREE.ShaderMaterial;
      md.uniforms.uOp.value = opD * opD * parp;
      md.uniforms.uT.value = t;
      if (desvio.visible) ojoLocal(desvio, md.uniforms.uOjo);
    }
    // Las 33 llamas sólo cerca del suelo (despegue) y en primer plano.
    llamas.visible = !separado && opB > 0.02 && mppB * 30 < R_COHETE * k * fpB;
    matLlama.uniforms.uT.value = t;
    matLlama.uniforms.uOp.value = opB * opB * 0.9;
    if (llamas.visible) ojoLocal(llamas, matLlama.uniforms.uOjo);
    (disco.material as THREE.MeshBasicMaterial).opacity = opB;
    haloBase.fijar(new THREE.Vector3(0, 0, -6), Math.max(40, (34 * mppB) / (k * fpB)) * parp, 0.7 * opB);
    // La llama alumbra: luz cálida a un cuarto del chorro, con alcance de ~2,5 largos de llama (humo, nube, torre, mesa y
    // el propio propulsor se tiñen y parpadean con ella; IFT-5: la nube de vapor naranja junto a la columna).
    {
      const largoMundo = largoB * booster.scale.x * escalaMundo();
      if (opB > 0.02 && booster.visible && largoMundo > 0) {
        const pos = booster.position.clone().addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(booster.quaternion), largoB * booster.scale.x * 0.25);
        luzB.fijar(pos, largoMundo * 2.5, 3.2 * opB * parpLuz);
      } else luzB.fijar(null, 0, 0);
    }

    // Nave: separación en caliente (enciende 1,5 s antes de soltar), hasta el SECO; luego el encendido de aterrizaje.
    const altN = naveAlt(T);
    const mppNv = Math.max(pxEn(nave.position), 0);
    let opN = 0;
    let largoN = 0;
    let anchoN = 1;
    let rN = 3.6;
    if (sep && T > T_SEP - 1.5 && T < T_SECO + 2) {
      opN = suave(T_SEP - 1.5, T_SEP - 0.5, T) * (1 - suave(T_SECO - 2, T_SECO + 1, T));
      // Crítica del 12-11 (PC del usuario, t ≈ 22–26 s): con el agrandamiento de lectura el penacho de la nave era un cono
      // naranja de varios km sobre el golfo. En la retransmisión, tras el destello del anillo, los Raptor de la nave dan
      // una llama corta y estrecha a esa altura: ≈ 1,5 veces la nave, poco abierta.
      largoN = (40 + 35 * suave(T_SEP, T_SEP + 6, T)) * parp * (1 + altN / 300000);
      anchoN = 1.3 + Math.min(1.2, altN / 80000);
    } else if (act.has('amerizaje') && T > T_GIRO) {
      opN = suave(T_GIRO + 6, T_GIRO + 12, T) * (1 - suave(T_AMERIZAJE - 1, T_AMERIZAJE + 0.5, T));
      largoN = 36 * parp;
      rN = 2.4;
      anchoN = 1.1;
    }
    rN = Math.max(rN, (3 * mppNv) / kN);
    largoN = Math.max(largoN, (46 * mppNv) / kN);
    pNave.fijar(t, rN, largoN, anchoN, opN * (nave.visible ? 1 : 0), suave(20000, 60000, altN));
    haloNave.fijar(new THREE.Vector3(0, 0, -5), Math.max(30, (26 * mppNv) / kN), 0.75 * opN);
    {
      const largoMundo = largoN * nave.scale.x * escalaMundo();
      if (opN > 0.02 && nave.visible && largoMundo > 0) {
        const pos = nave.position.clone().addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(nave.quaternion), largoN * nave.scale.x * 0.25);
        luzN.fijar(pos, largoMundo * 2.5, 2.4 * opN * parpadeoLlama(t, 7));
      } else luzN.fijar(null, 0, 0);
    }
    // Chorros del anillo (sólo con la nave aún encima).
    const opCh = sep ? suave(T_SEP - 1.5, T_SEP - 0.9, T) * (1 - suave(T_SEP - 0.1, T_SEP + 0.6, T)) : 0;
    chorros.visible = opCh > 0.01;
    const mCh = chorros.material as THREE.ShaderMaterial;
    mCh.uniforms.uT.value = t;
    mCh.uniforms.uOp.value = opCh;
    if (chorros.visible) ojoLocal(chorros, mCh.uniforms.uOjo);
    // Las ventanas del anillo: brillan con los chorros y se apagan despacio (acero al rojo) tras soltar la nave.
    if (luzAnillo) {
      const brasa = sep ? suave(T_SEP - 1.5, T_SEP - 0.9, T) * Math.exp(-Math.max(0, T - T_SEP) / 12) : 0;
      (luzAnillo.material as THREE.MeshStandardMaterial).emissiveIntensity = 3.2 * Math.max(opCh, 0.6 * brasa);
    }
    // Alerones: quietos en el ascenso; en el reingreso, pequeñas correcciones (de 8° a 20°, con su vaivén); en el giro
    // final, los de popa se pliegan hacia sotavento y los de proa se abren.
    {
      const enRe = act.has('reingreso') ? suave(T_REINGRESO - 40, T_REINGRESO + 30, T) : 0;
      const giro = act.has('amerizaje') ? suave(T_GIRO, T_GIRO + 18, T) : 0;
      aletas.forEach((a, i) => {
        const proa = i % 2 === 1;
        const lado = a.userData.lado as number;
        const vaiven = 0.06 * Math.sin(t * 1.7 + i * 1.3) + 0.03 * Math.sin(t * 4.1 + i);
        let th = enRe * ((proa ? 0.14 : 0.25) + vaiven);
        th = THREE.MathUtils.lerp(th, proa ? -0.1 : 0.85, giro);
        a.rotation.z = lado * th;
      });
    }

    // ── Max-Q: cono de condensación (en segundos de vídeo, para que dure lo bastante) ──
    const sq = s - plan.en.maxq;
    const opCono = o.condensacion === false || !act.has('maxq') || separado ? 0 : suave(-1.3, -0.5, sq) * (1 - suave(0.6, 1.6, sq));
    cono.visible = cono2.visible = opCono > 0.01;
    for (const [m, c] of [[conoMat, cono], [conoMat2, cono2]] as const) {
      m.uniforms.uOp.value = 0.92 * opCono;
      m.uniforms.uT.value = t;
      if (cono.visible) ojoLocal(c, m.uniforms.uOjo);
    }

    // ── Separación: destello y anillo de choque en el anillo; anillo de humo que se queda en el aire ──
    const sSep = s - plan.en.separacion;
    const pAnillo = posNave(T_SEP, mesa, extra, 0, new THREE.Vector3()).addScaledVector(dSepGlobal(), HI * kfp);
    if (sep && sSep > -0.5) {
      const a = sSep < 0 ? (sSep + 0.5) / 0.5 : Math.exp(-sSep / 0.9);
      haloSep.fijar(pAnillo, Math.max(55 * kfp * (1 + sSep * 0.3), 50 * Math.max(mppN, 0)), 0.9 * a);
      const r = (12 + 75 * (1 - Math.exp(-Math.max(0, sSep) / 0.7))) * kfp;
      anilloSep.visible = sSep > 0 && sSep < 3;
      anilloSep.position.copy(pAnillo);
      anilloSep.quaternion.setFromUnitVectors(Z, dSepGlobal());
      anilloSep.scale.setScalar(Math.max(r, 30 * Math.max(mppN, 0)));
      (anilloSep.material as THREE.MeshBasicMaterial).opacity = 0.55 * Math.exp(-Math.max(0, sSep) / 0.6);
    } else {
      haloSep.fijar(null, 0, 0);
      anilloSep.visible = false;
    }
    const dS = dSepGlobal();
    const ladoA = new THREE.Vector3().crossVectors(dS, Math.abs(dS.z) < 0.95 ? Z : new THREE.Vector3(1, 0, 0)).normalize();
    const ladoB = new THREE.Vector3().crossVectors(dS, ladoA).normalize();
    // Mínimo en píxeles medido donde está el anillo (no en la nave): con la cámara siguiendo a un vehículo a km de allí, el
    // mínimo de 9–13 px de la nave volvía las 110 bocanadas un disco blanco plano (crítica del 12-11, t = 19,5–20 s).
    const mppAnillo = Math.max(pxEn(pAnillo), 0);
    humoSep.fijar((i, b) => {
      if (!sep) return;
      const e = sSep - 0.05 * azar(i, 71);
      if (e <= 0) return;
      const a = (i / 110) * Math.PI * 2 + azar(i, 72) * 0.2;
      const r = (8 + (55 + 25 * azar(i, 73)) * (1 - Math.exp(-e / 1.1))) * kfp;
      b.p.copy(pAnillo).addScaledVector(ladoA, Math.cos(a) * r).addScaledVector(ladoB, Math.sin(a) * r)
        .addScaledVector(dS, (-6 - 10 * azar(i, 74)) * kfp * e);
      const tamSep = (14 + 10 * e + 8 * azar(i, 75)) * kfp;
      const pxSep = mppAnillo > 0 ? tamSep / mppAnillo : 1e9;
      // Lejos (< 3 px) va a su tamaño real y se apaga; de cerca, mínimo de lectura.
      b.tam = pxSep > 3 ? Math.max(tamSep, (9 + 4 * azar(i, 75)) * mppAnillo) : tamSep;
      const g = 0.78 + 0.16 * azar(i, 76);
      b.c.setRGB(g, g * 0.97, g * 0.94).lerp(lin('#FFB070'), 0.6 * Math.exp(-e / 0.5));
      b.a = 0.7 * suave(0, 0.25, e) * Math.exp(-e / 2.5) * Math.min(1, pxSep / 3);
      b.rot = azar(i, 77) * 6.28;
    }, solLocal);

    // ── Suelo y nube de lanzamiento ──
    // Mismo factor de lectura que pila, torre y mesa (escalas de lectura compartidas): con uno propio la nube crecía
    // más que la torre y la tapaba (crítico 11-11, PC t=4: «bola blanca»).
    // La nube es del SUELO: lleva el factor de la plataforma (torre y mesa), no el de la pila en vuelo. Con la cámara de
    // seguimiento la pila se agranda para leerse a 15–40 km de altura (legible()) y la nube crecía con ella hasta una
    // tortita de ~40 km sobre el golfo (QA noche-imagen 12-11, t=10–13 s): una nube real de despegue mide ~1 km y se disipa.
    const fNube = factorNubeSuelo(fpPad, fpB, altPilaM(pN.z, mesa, kfp, separado));
    const altPila = altPilaM(pN.z, mesa, kfp, separado); // metros de cohete sobre la mesa
    suelo.scale.setScalar(Math.max(1, (60 * mppPad) / (110 * k)));
    (suelo.material as THREE.MeshBasicMaterial).opacity = 0.6 * empuje * Math.exp(-altPila / 260) * (s > 0 ? 1 : 0);
    suelo.visible = s > 0 && !separado;
    // Albedo de la nube (lineal; la luz la pone src/luz-nube.ts): el vapor del sistema de agua es BLANCO (IFT-5: la columna
    // de vapor junto a la mesa y el que deja la pila al subir); el anillo lejano lleva el polvo del terraplén y el polvo,
    // pardo. Lo crema de antes salía de pintar el color del sol en el albedo: con la luz aparte, el vapor al sol sale blanco
    // y el de la sombra de la nube gris azulado (cielo), no crema uniforme.
    const vaporAlb = new THREE.Color(0.9, 0.9, 0.89);
    const anilloAlb = new THREE.Color(0.66, 0.61, 0.54);
    const polvoAlb = new THREE.Color(0.56, 0.47, 0.37);
    const engOn = !separado ? opB : 0;
    // La columna de escape en el marco de la nube (metros de cohete): base de la tobera, largo del chorro y radio del
    // hueco que abre en la nube. El chorro empuja el vapor: dentro de su largo la nube se aparta (hueco que se abre
    // hacia abajo); así la llama se ve salir de la nube en vez de perderse en ella.
    const bL = booster.position.clone().divideScalar(k);
    const largoL = largoB * fpB;
    const mesaL = ALTO_MESA * fpPad;
    nube.fijar((i, b) => {
      const tipo = i < NN * 0.58 ? 0 : i < NN * 0.84 ? 1 : 2; // 0: anillo que rueda; 1: columna de vapor; 2: polvo
      const nace = tipo === 1 ? plan.en.despegue + 1.6 + 6 * Math.pow(azar(i, 1), 1.2)
        : T_HUMO + Math.pow(azar(i, 1), 1.4) * (plan.en.despegue + 7);
      const e = s - nace;
      if (e <= 0) return;
      // Lóbulos: unas direcciones echan más nube que otras; y más hacia donde sopla el viento (noroeste).
      // Sistema de agua: ~45 % del anillo sale en chorro lateral por el foso (+y local, perpendicular a torre y rumbo).
      const foso = tipo === 0 && azar(i, 20) < 0.45;
      const az = foso ? Math.PI / 2 + (azar(i, 2) - 0.5) * (0.35 + 0.4 * clamp01(e / 8)) : azar(i, 2) * Math.PI * 2;
      const lobulo = 0.75 + 0.35 * Math.sin(az * 3 + 1.3) + 0.2 * Math.sin(az * 5 + 0.4) + 0.25 * Math.cos(az - 2.3);
      let x: number;
      let y: number;
      let z: number;
      let tam: number;
      let alb = vaporAlb;
      if (tipo === 0) {
        // Baja y ancha: rueda a ras de suelo; el frente se levanta poco en los primeros segundos (referente: SpaceX,
        // vuelos de Starbase, T+0–10 s): la pila de 121 m y la torre de 146 m se leen por encima.
        const rMax = foso ? 160 + 260 * Math.pow(azar(i, 3), 0.6) : (110 + 210 * Math.pow(azar(i, 3), 0.6)) * lobulo;
        const r = 10 + rMax * (1 - Math.exp(-e / (1.6 + 2.2 * azar(i, 4))));
        let sube = (0.8 + 2.2 * azar(i, 5)) * e * (0.3 + 0.8 * r / rMax) + 10 * Math.pow(azar(i, 6), 2) * (1 - Math.exp(-e / 3));
        tam = (15 + 4 * e + 16 * azar(i, 8) + r * 0.1) * (0.5 + 0.5 * suave(0, 3, e));
        // Volutas: el vapor caliente del frente sube en cúmulos grandes a los lados de la mesa (IFT-5, «Ignition»: a los
        // 2–3 s las volutas de los flancos ya llegan a la base del propulsor y siguen creciendo); el resto rueda a ras de
        // suelo. Una de cada tres bocanadas del frente, con flotación de 4–9 m/s que se frena al enfriarse.
        if (!foso && azar(i, 30) < 0.34) {
          const vz = 4 + 5 * azar(i, 31);
          sube += vz * 5 * (1 - Math.exp(-e / 5)) * suave(0.35, 0.8, r / rMax);
          tam *= 1.15 + 0.35 * suave(0, 8, e);
        }
        x = Math.cos(az) * r;
        y = Math.sin(az) * r;
        z = 6 + sube * Math.pow(fNube, 0.3);
        alb = foso ? vaporAlb : anilloAlb;
      } else if (tipo === 1) {
        // Vapor que deja la columna al subir: en la vertical de la mesa hasta donde estaba la base al nacer.
        const hMax = Math.min(140, 20 + 40 * (nace - plan.en.despegue));
        const h = hMax * Math.pow(azar(i, 3), 2.2);
        const r = 8 + 26 * azar(i, 4) + 8 * e * (0.5 + azar(i, 5)) + h * 0.15;
        x = Math.cos(az) * r;
        y = Math.sin(az) * r;
        z = 18 + h + 2.5 * e;
        tam = 14 + 4 * e + 12 * azar(i, 8) + h * 0.08;
      } else {
        const r = (200 + 160 * azar(i, 3)) * lobulo * (1 - Math.exp(-e / 3));
        x = Math.cos(az) * r;
        y = Math.sin(az) * r;
        z = 4 + 6 * azar(i, 5) + 2 * e;
        tam = 30 + 8 * e + 20 * azar(i, 8);
        alb = polvoAlb;
      }
      // Viento: rasga la nube a sotavento (cizalla con la altura y por bocanada), sin lóbulos redondos.
      const drift = e * (0.6 + z / 60) * (0.6 + 1.2 * azar(i, 21));
      x = x * fNube - 1.4 * drift;
      y = y * fNube + 1.1 * drift;
      b.p.set(x, y, z);
      // Mínimo de 13–19 px por bocanada solo mientras la nube se resuelve en pantalla: de lejos (z ≤ 11) la nube real
      // mide unos píxeles y se apaga en vez de quedarse como una mancha crema de decenas de km.
      const tamReal = Math.min(60, tam) * fNube * k;
      const pxReal = mppPad > 0 ? tamReal / mppPad : 1e9;
      b.tam = pxReal > 3 ? Math.max(tamReal, (13 + 6 * azar(i, 9)) * mppPad) : tamReal;
      const lejos = Math.min(1, pxReal / 3);
      b.rot = azar(i, 10) * 6.28 + e * 0.05 * (azar(i, 11) - 0.5);
      // Albedo con algo de variación por bocanada (vapor más o menos cargado de polvo).
      b.c.copy(alb).multiplyScalar(0.92 + 0.1 * azar(i, 12));
      let hueco = 1;
      if (engOn > 0.02 && z < bL.z + 10 * fpB && z > bL.z - largoL) {
        const bajoBase = Math.max(0, bL.z - z);
        const rH = (18 + 0.3 * bajoBase) * fpB;
        const borde = Math.hypot(x - bL.x, y - bL.y) - 0.42 * (b.tam / k);
        // Fuera del hueco del todo a 1,4 radios; arriba de la tobera se cierra en 10 m y al final del chorro, también.
        const dentro = (1 - suave(rH * 0.4, rH * 1.4, borde)) * (1 - suave(0.75, 1, bajoBase / largoL));
        hueco = 1 - engOn * dentro;
      }
      // Densidad: el vapor del despegue es ópticamente espeso (IFT-5: la nube tapa la mesa y la base de la pila, sin cielo
      // detrás); a 0,85 la nube salía translúcida, con el cielo y el suelo dentro y sin una sombra que llegase a gris.
      b.a = lejos * hueco * (tipo === 2 ? 0.8 : 1.35) * (0.5 + 0.5 * azar(i, 22)) * suave(0, 0.35, e) * Math.exp(-e / (tipo === 1 ? 26 : 50)) * (1 - suave(90, 330, T));
    }, solLocal, (P) => {
      // Luz de la nube entera (src/luz-nube.ts): sol y cielo con la sombra de la propia nube y la llama como fuente.
      // La columna de 33 Raptor alumbra a lo largo (de la tobera al final del chorro, sin bajar de la mesa) y, mientras la
      // pila está sobre la mesa, el chorro que choca con el deflector y sale en abanico alumbra desde la mesa (IFT-5,
      // «Ignition»: la nube encendida de amarillo casi blanco junto a la mesa y gris en sombra lejos de ella).
      const sobre = Math.max(0, bL.z - mesaL);
      const pot = 250 * engOn * parpLuz;
      fuentesNube[0].a.copy(bL);
      fuentesNube[0].b.set(bL.x, bL.y, Math.max(mesaL * 0.5, bL.z - largoL));
      fuentesNube[0].potencia = pot * 0.6;
      fuentesNube[0].d0 = 22 * fNube;
      // El chorro desviado sale en abanico por debajo de la mesa y por el foso (los conos de `desvio`): una fuente en el centro
      // y cuatro a ~35 m, a ras de suelo, que encienden la nube que rueda junto a la base (IFT-5: el núcleo casi blanco).
      const enMesa = pot * (1 - suave(20 * fpPad, 140 * fpPad, sobre));
      for (let f = 1; f < fuentesNube.length; f++) {
        const ang = ((f - 2) / 4) * Math.PI * 2 + 0.6;
        const r = f === 1 ? 0 : 35 * fpPad;
        fuentesNube[f].a.set(Math.cos(ang) * r, Math.sin(ang) * r, f === 1 ? mesaL * 0.6 : 5 * fpPad);
        fuentesNube[f].b.copy(fuentesNube[f].a);
        fuentesNube[f].potencia = enMesa * (f === 1 ? 0.5 : 0.3);
        fuentesNube[f].d0 = 22 * fNube;
      }
      for (let j = 0; j < P.length; j++) {
        const q = P[j];
        const v = vistaLuz[j];
        v.p = q.p;
        v.c = q.c;
        v.a = q.a;
        v.r = (q.tam / k) * 0.8;
      }
      const sal = iluminarNube(vistaLuz, {sol: solLocal, fuentes: fuentesNube}, luzNube);
      for (let j = 0; j < P.length; j++) {
        P[j].g.copy(sal[j].brillo);
        P[j].vs = sal[j].visSol;
      }
    });

    // ── Estela ──
    for (const m of [estelaHumo, estelaFuego]) {
      const u = (m.material as THREE.ShaderMaterial).uniforms;
      u.uT.value = Math.min(T, 600 + 2000);
      u.uMesa.value = mesa;
      u.uExtra.value = extra;
      u.uOffNave.value = sep ? offNave : 0;
      u.uOjo.value.copy(OJO);
      grupo.worldToLocal(u.uOjo.value);
      m.visible = T > 0.5;
    }
    (estelaFuego.material as THREE.ShaderMaterial).uniforms.uOp.value = T < T_SECO ? 0.85 * (T > T_MECO && T < T_SEP ? 0.3 : 1) : 0;
    // La estela del ascenso se ha ensanchado ~1 km con el viento a T+6 min; vista desde la llegada (plano con la torre,
    // t ≈ 28 s) era una cuña clara enorme que bajaba del cielo a la plataforma (crítica del 12-11). En la retransmisión
    // del IFT-5 apenas queda un velo: se apaga mientras el propulsor vuelve.
    (estelaHumo.material as THREE.ShaderMaterial).uniforms.uOp.value = 0.86 * (1 - 0.9 * suave(320, 385, T));

    // ── Reingreso: plasma en la panza, halo, estela ionizada y franja luminosa ──
    const calor = act.has('reingreso') ? suave(2840, 2990, T) * (1 - suave(3380, 3640, T)) : 0;
    plasma.visible = calor > 0.01 && nave.visible;
    plasmaMat.uniforms.uT.value = t;
    plasmaMat.uniforms.uOp.value = 1.1 * calor;
    if (plasma.visible) ojoLocal(plasma, plasmaMat.uniforms.uOjo);
    const centroNave = nave.position.clone().addScaledVector(Z.clone().applyQuaternion(nave.quaternion), ALTO_STARSHIP * 0.5 * kN);
    haloPlasma.fijar(centroNave.clone().addScaledVector(dir, R_COHETE * 2 * kN),
      Math.max(ALTO_STARSHIP * 2.6 * kN, 150 * mppNv) * (0.9 + 0.1 * Math.sin(t * 31)), 0.9 * calor);
    estelaIon.grupo.position.copy(centroNave);
    // La llama va de z = 0 a z = −1: con +z hacia delante, la estela queda detrás de la nave.
    estelaIon.grupo.quaternion.setFromUnitVectors(Z, dir);
    estelaIon.fijar(t, Math.max(R_COHETE * 1.3 * kN, 9 * mppNv), Math.max(ALTO_STARSHIP * 6 * kN, 220 * mppNv), 1.2, 0.7 * calor);
    for (const m of franjas) {
      const u = (m.material as THREE.ShaderMaterial).uniforms;
      u.uT.value = T;
      u.uMesa.value = mesa;
      u.uExtra.value = extra;
      u.uOffNave.value = offNave * 0.5;
      u.uOjo.value.copy(OJO);
      grupo.worldToLocal(u.uOjo.value);
      // La franja es de escala de mapa; de cerca (cámara de seguimiento) basta la estela ionizada de la nave.
      m.visible = act.has('reingreso') && T > 2850 && T < 3900 && !PANTALLA.seguir;
    }

    // ── Amerizajes ──
    const salpicar = (sist: ReturnType<typeof nubeBB>, bola: ReturnType<typeof destello>, c: THREE.Vector3 | null, e0: number,
      L0: number, explota: boolean, mpp: number, anillo: THREE.Mesh) => {
      // Escala mínima en píxeles: a 150–700 km de plano la salpicadura se quedaba en una mota. En la vista del mundo
      // entero (más de ~2,5 km por píxel) no se pinta: ahí basta la marca del hito.
      if (mpp > 2500) c = null;
      const L = Math.max(L0, 26 * mpp);
      bola.fijar(c, 0, 0);
      anillo.visible = Boolean(c) && e0 > 0;
      if (c && e0 > 0) {
        anillo.position.set(c.x, c.y, L * 0.03);
        anillo.scale.setScalar(L * (1.2 + 4.2 * (1 - Math.exp(-e0 / 1.4))));
        (anillo.material as THREE.MeshBasicMaterial).opacity = 0.95 * Math.exp(-e0 / 7) * suave(0, 0.2, e0);
      }
      sist.fijar((i, b) => {
        if (!c) return;
        const e = e0 - 0.15 * azar(i, 81);
        if (e <= 0) return;
        const az = azar(i, 82) * 6.28;
        const tipo = i < 100 ? 0 : i < 150 ? 1 : 2;
        if (tipo === 0) {
          // Agua pulverizada: sale en abanico y cae.
          const el = 0.9 + 0.55 * azar(i, 83);
          const v = L * (1.3 + 1.2 * azar(i, 84));
          const h = v * Math.sin(el) * e - 2.6 * L * e * e;
          if (h < -0.2 * L) return;
          b.p.set(c.x + Math.cos(az) * v * Math.cos(el) * e, c.y + Math.sin(az) * v * Math.cos(el) * e, Math.max(0, h));
          b.tam = Math.max(L * (0.22 + 0.18 * azar(i, 85)) * (1 + e), 6 * mpp);
          b.c.setRGB(0.93, 0.96, 1.0);
          b.a = 0.85 * (1 - suave(1.2, 2.6, e));
        } else if (tipo === 1) {
          const r = L * (0.4 + 1.9 * (1 - Math.exp(-e / 0.9)));
          b.p.set(c.x + Math.cos(az) * r, c.y + Math.sin(az) * r, L * 0.15);
          b.tam = Math.max(L * (0.5 + 0.3 * azar(i, 86)) * (1 + 0.4 * e), 10 * mpp);
          b.c.setRGB(0.96, 0.98, 1.0);
          b.a = 0.75 * Math.exp(-e / 2.5);
        } else {
          // Vapor o humo de la explosión: sube y se abre.
          const ex = explota ? Math.max(0, e - 1.2) : e;
          if (ex <= 0) return;
          const r = L * (0.2 + 0.9 * azar(i, 87)) * (1 + 0.5 * ex);
          b.p.set(c.x + Math.cos(az) * r - 0.4 * L * ex, c.y + Math.sin(az) * r + 0.3 * L * ex, L * (0.4 + 1.2 * azar(i, 88)) * Math.sqrt(ex));
          b.tam = Math.max(L * (0.8 + 0.5 * azar(i, 89)) * (1 + 0.5 * ex), 14 * mpp);
          const g = explota ? 0.32 + 0.2 * azar(i, 90) : 0.86;
          b.c.setRGB(g, g * 0.96, g * 0.92);
          if (explota) b.c.lerp(lin('#FF7A2A'), 0.6 * Math.exp(-ex / 0.5));
          b.a = 0.8 * suave(0, 0.3, ex) * Math.exp(-ex / 9);
        }
        b.rot = azar(i, 91) * 6.28;
      }, solLocal);
      if (c && explota && e0 > 1.15) {
        const ex = e0 - 1.15;
        bola.fijar(c.clone().setZ(L * (0.5 + ex)), Math.max(L * (1.6 + 2 * ex), 60 * mpp), Math.exp(-ex / 0.7));
      }
    };
    if (regresoMar) {
      const e0 = s - reloj.video(T_CAPTURA);
      const c = e0 > 0 ? boosterSuelo(T_CAPTURA, new THREE.Vector3()) : null;
      salpicar(salpB, bolaB, c, e0, 30 * kfp, true, Math.max(mppPad, 0), espumaB);
    } else salpicar(salpB, bolaB, null, 0, 1, false, 0, espumaB);
    if (act.has('amerizaje')) {
      const e0 = s - reloj.video(T_AMERIZAJE);
      const c = e0 > 0 ? naveSuelo(T_AMERIZAJE, new THREE.Vector3()) : null;
      salpicar(salpN, bolaN, c, e0, 30 * kN, true, Math.max(mppNv, 0), espumaN);
    } else salpicar(salpN, bolaN, null, 0, 1, false, 0, espumaN);

    // ── Vapor de la captura ──
    // El chorro del encendido de aterrizaje golpea la mesa cuando el propulsor baja de ~300 m: el vapor y el polvo
    // brotan bajo él y ruedan hacia fuera; tras la captura quedan en el aire, suben y derivan con el viento, y el
    // propulsor ventea por la sección de motores. Cada bocanada la ilumina el sol (sombreado del sistema) y, mientras
    // arde el encendido, se tiñe del fuego según su distancia a las toberas.
    {
      const vC = reloj.video(T_CAPTURA);
      const hayVapor = captura && T > 409 && mppPad <= 60;
      const cV = hayVapor ? boosterSuelo(T_CAPTURA, new THREE.Vector3()) : null;
      const fuego = suave(390, 393, T) * (1 - suave(T_CAPTURA - 3, T_CAPTURA - 0.5, T));
      const toberas = booster.position;
      const viento = new THREE.Vector3(-0.8, 0.6, 0).normalize();
      const nChorro = Math.floor(N_VAPOR_TORRE * 0.7);
      vaporTorre.fijar((i, b) => {
        if (!cV) return;
        const chorro = i < nChorro;
        // Nacimiento escalonado: el chorro desde que el propulsor baja de ~150 m (~T+6:49) hasta que apaga los motores; el
        // venteo, en los segundos de vídeo tras el contacto.
        const Tn = 409 + 5.2 * (i / nChorro);
        const nace = chorro ? reloj.video(Tn) : vC + 0.15 + 2.6 * azar(i, 141);
        const e = s - nace;
        if (e <= 0) return;
        const az = azar(i, 142) * 6.28;
        const m = kfp; // metros reales → grupo
        if (chorro) {
          // Bajo el propulsor en el instante en que nace (entra de lado entre los palillos).
          const cB = boosterSuelo(Tn, vB).lerp(cV, 0.85);
          // Render del PC del usuario (12-11): la nube tapaba la mesa 5 s. En la captura del IFT-5 apenas hay nube: los
          // motores se apagan al quedar en los palillos; queda un velo bajo que se disipa en ~2 s.
          const r = (6 + (26 + 20 * azar(i, 143)) * (1 - Math.exp(-e / 0.8))) * m;
          b.p.set(cB.x + Math.cos(az) * r, cB.y + Math.sin(az) * r, (2 + 6 * azar(i, 144) + 9 * Math.sqrt(e)) * m)
            .addScaledVector(viento, 2 * e * m);
          b.tam = Math.max((9 + 7 * azar(i, 145) + 8 * e) * m, 5 * mppPad);
          const g = 0.7 + 0.12 * azar(i, 146); // gris crema con polvo (crítico 11-11: blanco plano)
          b.c.setRGB(g, g * 0.96, g * 0.88);
          // Polvo de la explanada en las bocanadas más bajas y lejanas.
          if (azar(i, 147) < 0.5) { b.c.lerp(lin('#B9A58A'), 0.5); b.p.z += 5 * e * m * azar(i, 152); } // polvo que se levanta en rachas
          b.a = 0.36 * suave(0, 0.18, e) * Math.exp(-e / 3.5); // tenue y sin caer de golpe (crítico 9:16, t33,5: ×4,7 en 0,5 s)
        } else {
          // Venteo de la sección de motores (a la altura de los palillos) que sube y deriva.
          b.p.set(cV.x + Math.cos(az) * 3 * m, cV.y + Math.sin(az) * 3 * m, (ALTO_CAPTURA - 4 + 10 * e) * m)
            .addScaledVector(viento, (3 + 6 * azar(i, 148)) * e * m);
          // Más denso y duradero (en 16:9 la cámara está más lejos y el venteo se quedaba en un velo): bocanadas más
          // grandes y opacas, con un mínimo de tamaño en píxeles que mantiene la nube legible.
          b.tam = Math.max((6 + 5 * e + 4 * azar(i, 149)) * m, 4 * mppPad);
          const g = 0.76 + 0.1 * azar(i, 150);
          b.c.setRGB(g, g * 0.97, g * 0.91);
          b.a = (0.18 + 0.1 * azar(i, 151)) * suave(0, 0.25, e) * Math.exp(-e / 3.5);
        }
        b.rot = azar(i, 151) * 6.28;
      }, solLocal, (P) => {
        // Luz del fuego del encendido de aterrizaje sobre el vapor (src/luz-nube.ts): suma, con el vapor de por medio y la
        // caída de una fuente, en vez de teñir el color hacia naranja (que lo oscurecía donde el vapor era claro).
        const m = Math.max(kfp, 1e-9);
        fuenteCaptura[0].a.copy(toberas).divideScalar(m);
        fuenteCaptura[0].b.copy(fuenteCaptura[0].a);
        fuenteCaptura[0].b.z = Math.max(0, fuenteCaptura[0].a.z - 30);
        fuenteCaptura[0].potencia = 3 * fuego;
        for (let j = 0; j < P.length; j++) {
          vistaCaptura[j].p.copy(P[j].p).divideScalar(m);
          vistaCaptura[j].r = (P[j].tam / m) * 0.4;
          vistaCaptura[j].a = P[j].a;
          vistaCaptura[j].c = P[j].c;
        }
        const sal = iluminarNube(vistaCaptura, {sol: null, fuentes: fuego > 0 ? fuenteCaptura : []}, luzCaptura);
        for (let j = 0; j < P.length; j++) P[j].g.copy(sal[j].brillo);
      });
    }

    // ── Palillos: abiertos; se cierran sobre el propulsor al capturarlo (tiempos del IFT-5) ──
    const eCaptura = s - reloj.video(T_CAPTURA);
    const abre = captura ? aperturaPalillos(T, eCaptura) : 0.3;
    for (const b of brazos) b.rotation.z = -Math.PI / 2 - (b.userData.lado as number) * abre;

    // ── Marcadores de punto (a escala de continente) ──
    const pxNave = (H_PILA * kN) / Math.max(mppNv, 1e-9);
    marcaNave.fijar(nave.position.clone().addScaledVector(dir, ALTO_STARSHIP * 0.5 * kN),
      12 * Math.max(mppNv, 0), mppNv > 0 && T > 30 && nave.visible ? 0.9 * (1 - suave(40, 90, pxNave)) : 0);
    marcaBooster.fijar(booster.position, 10 * mppB, mppB > 0 && separado && booster.visible ? 0.8 * (1 - suave(40, 90, (H_PILA * kfp) / mppB)) : 0);

    // ── Telemetría ──
    const esc = RESOLUCION.value.y / 1080;
    const Mp = new THREE.Matrix4().multiplyMatrices(PANTALLA.matriz, grupo.matrixWorld);
    const aPantalla = (p: THREE.Vector3) => {
      e4.set(p.x, p.y, p.z, 1).applyMatrix4(Mp);
      return e4.w > 0 ? [(e4.x / e4.w) * RESOLUCION.value.x / 2, (e4.y / e4.w) * RESOLUCION.value.y / 2] : null;
    };
    /**
     * Coloca la placa de un vehículo: con la cámara de seguimiento el vehículo ocupa media pantalla y la placa va junto
     * a su silueta (caja en pantalla de la base y la punta, más el radio), no encima de él; y siempre dentro del cuadro,
     * sin bajar a la franja de abajo (16 %), que es la de los textos y rótulos del proyecto.
     */
    const colocar = (tg: ReturnType<typeof rotulo>, base: THREE.Vector3, eje: THREE.Vector3, largo: number, radio: number, izquierda: boolean,
      extra: {p: THREE.Vector3; r: number}[] = [], ancla: THREE.Vector3 = base) => {
      if (!PANTALLA.activa || !tg.obj.visible) {
        placasMision.delete(tg);
        vehiculosMision.delete(tg);
        anotarPlaca(tg, '', null, tVideo);
        return;
      }
      // El desplazamiento de la placa es desde SU ancla (la de fijar), no desde la base de la caja: con la pila entera la
      // caja empieza en el propulsor y la placa se ancla en la nave (a 6 s la placa salía 70 m de pila más arriba).
      const a = aPantalla(ancla);
      if (!a) return;
      const W = tg.uTam.value.x;
      const Hh = tg.uTam.value.y;
      const rx = RESOLUCION.value.x / 2;
      const ry = RESOLUCION.value.y / 2;
      // Margen: en vertical, 6 % del ancho a cada lado (en las hojas 9:16 la placa se salía por la derecha con 24 px).
      const m = ry > rx ? Math.max(24 * esc, 0.12 * rx) : 24 * esc;
      const suelo = -ry + 0.32 * ry; // franja de abajo: textos del proyecto
      // Techo: el 17 % de arriba queda libre (en vertical ahí va la línea de fuentes, a ≈ 13 % del alto).
      const techo = ry - Math.max(m, 0.34 * ry);
      // Vehículo fuera del cuadro: sin placa (una placa arrimada al borde de algo que no se ve confunde).
      if (Math.abs(a[0]) > rx || Math.abs(a[1]) > ry) {
        tg.obj.visible = false;
        placasMision.delete(tg);
        vehiculosMision.delete(tg);
        anotarPlaca(tg, '', null, tVideo);
        return;
      }
      // Caja en pantalla de la pieza seguida (base, mitad y punta, más el radio; la torre si se da): la placa nunca la
      // tapa, en ningún formato ni plano. Se prueba a un lado, al otro, debajo y encima; la primera que cabe en el cuadro
      // sin cruzar la caja. Antes solo se hacía con la cámara de seguimiento y a los lados: en 9:16 no cabía y la placa
      // se arrimaba encima del cohete (Starship desde Necoclí, 1,2–6 s).
      const pts: {q: number[]; r: number}[] = [];
      const mpp = Math.max(pxEn(base), 1e-9);
      for (const f of [0, 0.5, 1]) {
        const q = aPantalla(base.clone().addScaledVector(eje, largo * f));
        if (q) pts.push({q, r: radio / mpp});
      }
      for (const x of extra) {
        const q = aPantalla(x.p);
        if (q) pts.push({q, r: x.r / mpp});
      }
      const x0 = Math.min(...pts.map((p) => p.q[0] - p.r));
      const x1 = Math.max(...pts.map((p) => p.q[0] + p.r));
      const y0 = Math.min(...pts.map((p) => p.q[1] - p.r));
      const y1 = Math.max(...pts.map((p) => p.q[1] + p.r));
      // Textos del overlay (títulos de paso, cifras, paneles, fuente): la placa nunca los pisa (src/reel.ts, placasCapas).
      const evitar = obstaculosTexto().map((c) => fraccionACentro(c, rx, ry));
      const sitio = sitioPlaca({x0, x1, y0, y1}, W, Hh, {rx, ry, m, suelo, techo, hueco: 26 * esc}, izquierda, evitar);
      if (!sitio) {
        tg.obj.visible = false;
        placasMision.delete(tg);
        vehiculosMision.delete(tg);
        anotarPlaca(tg, '', null, tVideo);
        return;
      }
      const [px, py] = sitio;
      tg.uDesp.value.set(px - a[0], py - a[1]);
      anotarPlaca(tg, tg.texto(), [(px + rx) / (2 * rx), (ry - py - Hh) / (2 * ry), (px + W + rx) / (2 * rx), (ry - py) / (2 * ry)], tVideo);
      // Caja de la placa en fracciones del cuadro (y hacia abajo): los rótulos con guía del overlay la esquivan
      // (src/overlay.ts, pintarGuias; captura Necoclí 9:16 del 10-11, «PLATAFORMA» encima de la telemetría).
      vehiculosMision.set(tg, [(x0 + rx) / (2 * rx), (ry - y1) / (2 * ry), (x1 + rx) / (2 * rx), (ry - y0) / (2 * ry)]);
      placasMision.set(tg, [(px + rx) / (2 * rx), (ry - py - Hh) / (2 * ry), (px + W + rx) / (2 * rx), (ry - py) / (2 * ry)]);
    };
    // Las placas del mapa (hitos, propulsor) se van ANTES de que la vista espacial funda el mapa: en el fundido
    // «SUPER HEAVY · CAPTURADO» y «CAPTURA EN LA TORRE» se transparentaban sobre la Tierra vista desde la órbita (12-11).
    // 13-11: se van al empezar la subida del mapa (SUBIDA_MAPA s antes del relevo), no sobre la Tierra que se aleja.
    const antesDelEspacio = o.naveHasta != null ? 1 - suave(o.naveHasta - SUBIDA_MAPA, o.naveHasta - SUBIDA_MAPA + 0.6, s) : 1;
    if (tel && s > 0 && nave.visible) {
      const nombre = o.nombreVehiculo ? o.nombreVehiculo[idioma].toUpperCase() : 'STARSHIP';
      const vN = Math.round(naveVel(T) / 10) * 10;
      const fase = T < 0 ? 'ENCENDIDO' : T < T_MAXQ - 8 ? 'DESPEGUE' : T < T_MAXQ + 12 && act.has('maxq') ? 'MAX-Q' : T < T_MECO ? 'ASCENSO'
        : T < T_SEP + 8 && sep ? (veh ? 'SEPARACIÓN DE ETAPAS' : 'SEPARACIÓN EN CALIENTE') : T < T_SECO ? (veh ? 'ASCENSO DE LA ETAPA SUPERIOR' : 'ASCENSO DE LA NAVE') : T < T_REINGRESO ? 'COSTA SUBORBITAL'
          : T < 3700 ? 'REINGRESO' : T < T_GIRO + 5 ? 'CAÍDA DE PANZA' : T < T_AMERIZAJE ? 'GIRO Y ENCENDIDO' : 'AMERIZAJE';
      const altTxt = altN < 10000 ? dec1(altN / 1000) : miles(altN / 1000);
      tagNave.fijar('nave', [`${nombre} · ${rotuloMision(fase)}`, `${reloj2(T)} · ${miles(vN)} km/h · ${altTxt} km`],
        nave.position, enMision ? 1 : suave(0, 0.5, s));
      tagNave.uDesp.value.set(26 * esc, 10 * esc);
      // Con la pila entera (antes de separar), la caja es la pila, y en la plataforma también la torre.
      const ejeN = Z.clone().applyQuaternion(nave.quaternion);
      // La torre solo mientras está junto al cohete (despegue): después sigue «visible» en la escena, lejos y fuera del
      // cuadro, y su caja estiraba la del vehículo hasta no dejar sitio libre: la placa caía ENCIMA del cohete (14-11,
      // 9:16 t10–14,5, crítico TEXTO «tapa Starship + Super Heavy 100 %»).
      const torreCaja = torre && torre.visible && T < 30 ? [0, 0.5, 1].map((f) => ({p: torre!.position.clone().add(new THREE.Vector3(24 * kfp * Math.cos(torre!.rotation.z), 24 * kfp * Math.sin(torre!.rotation.z), 145 * kfp * f)), r: 8 * kfp})) : [];
      // La nube del despegue y la columna de escape hasta la base del cohete tampoco se tapan (Ariane 6 en Kurú, 3 s:
      // la placa caía encima del humo). Solo el primer minuto, mientras la nube se ve junto a la plataforma.
      const humoCaja = T < 60 ? [0, 0.35, 0.7, 1].map((f) => ({p: new THREE.Vector3(0, 0, 40 * k).lerp(booster.position, f), r: (130 - 60 * f) * k})) : [];
      if (!separado) colocar(tagNave, booster.position, ejeN, (ALTO_SUPER_HEAVY + ALTO_STARSHIP) * kN, R_COHETE * kN, false, [...torreCaja, ...humoCaja], nave.position);
      else {
        // Recién separados (la nave y el propulsor juntos en el cuadro), la placa de la nave tampoco tapa el propulsor
        // (14-11, 16:9 t18,5–19: «STARSHIP · SEPARACIÓN EN CALIENTE» sobre el 16–17 % del Super Heavy).
        const ejeB = Z.clone().applyQuaternion(booster.quaternion);
        const propulsorCaja = booster.visible && T < T_SEP + 40 ? [0, 0.5, 1].map((f) => ({p: booster.position.clone().addScaledVector(ejeB, ALTO_SUPER_HEAVY * booster.scale.x * f),
          r: R_COHETE * booster.scale.x})) : [];
        colocar(tagNave, nave.position, ejeN, ALTO_STARSHIP * kN, R_COHETE * kN, false, propulsorCaja);
      }
    } else tagNave.fijar('nave', [''], nave.position, 0);
    if (tel && separado && booster.visible && act.has('regreso')) {
      const TB = Math.min(T, T_CAPTURA);
      const altBk = boosterAltR(TB) / 1000;
      const dB = (boosterDR(TB + 0.5) - boosterDR(TB - 0.5));
      const dz = (boosterAltR(TB + 0.5) - boosterAltR(TB - 0.5)) / 1000;
      const vB = T >= T_CAPTURA ? 0 : Math.round((Math.hypot(dB, dz) * 3600) / 10) * 10;
      const faseB = T < 165 ? 'GIRO' : T < 221 ? 'ENCENDIDO DE VUELTA' : T < 390 ? 'CAÍDA' : T < T_CAPTURA ? 'ENCENDIDO DE ATERRIZAJE'
        : captura ? 'CAPTURADO' : 'AMERIZAJE';
      tagBooster.fijar('propulsor', [`${veh ? rotuloMision('PRIMERA ETAPA') : 'SUPER HEAVY'} · ${rotuloMision(faseB)}`, `${miles(vB)} km/h · ${altBk < 10 ? dec1(altBk) : miles(altBk)} km`],
        booster.position, suave(0, 0.6, sSep) * (1 - suave(3, 5, s - reloj.video(T_CAPTURA))) * antesDelEspacio);
      tagBooster.uDesp.value.set(-tagBooster.uTam.value.x - 26 * esc, 10 * esc);
      // En la captura, la placa del propulsor tampoco tapa la torre que lo sujeta (14-11, t36: «SUPER HEAVY · CAPTURADO»
      // sobre el 15 % de la torre).
      const torreCaptura = torre && torre.visible && T > T_CAPTURA - 40 ? [0, 0.5, 1].map((f) => ({p: torre!.position.clone().add(new THREE.Vector3(24 * kfp * Math.cos(torre!.rotation.z), 24 * kfp * Math.sin(torre!.rotation.z), 145 * kfp * f)), r: 8 * kfp})) : [];
      colocar(tagBooster, booster.position, Z.clone().applyQuaternion(booster.quaternion), ALTO_SUPER_HEAVY * booster.scale.x,
        R_COHETE * booster.scale.x, true, torreCaptura);
      // Una placa por vehículo y sin solaparse: si la del propulsor pisa la de la nave, baja.
      if (PANTALLA.activa && tagNave.obj.visible) {
        const M = new THREE.Matrix4().multiplyMatrices(PANTALLA.matriz, grupo.matrixWorld);
        const px = (p: THREE.Vector3) => {
          e4.set(p.x, p.y, p.z, 1).applyMatrix4(M);
          return [(e4.x / e4.w) * RESOLUCION.value.x / 2, (e4.y / e4.w) * RESOLUCION.value.y / 2];
        };
        const [nx, ny] = px(nave.position);
        const [bx, by] = px(booster.position);
        const N = [nx + tagNave.uDesp.value.x, ny + tagNave.uDesp.value.y, tagNave.uTam.value.x, tagNave.uTam.value.y];
        const B = [bx + tagBooster.uDesp.value.x, by + tagBooster.uDesp.value.y, tagBooster.uTam.value.x, tagBooster.uTam.value.y];
        if (B[0] < N[0] + N[2] && B[0] + B[2] > N[0] && B[1] < N[1] + N[3] && B[1] + B[3] > N[1]) {
          // Con aire (≥ 18 px): con 6 las dos placas se leían como un solo bloque (14-11, 16:9 t18–19,5, crítico «pegado»).
          tagBooster.uDesp.value.y -= B[1] + B[3] - N[1] + 18 * esc;
          const rx = RESOLUCION.value.x / 2;
          const ry = RESOLUCION.value.y / 2;
          const yb = by + tagBooster.uDesp.value.y;
          const xb = bx + tagBooster.uDesp.value.x;
          const f: [number, number, number, number] = [(xb + rx) / (2 * rx), (ry - yb - B[3]) / (2 * ry), (xb + B[2] + rx) / (2 * rx), (ry - yb) / (2 * ry)];
          placasMision.set(tagBooster, f);
          anotarPlaca(tagBooster, tagBooster.texto(), f, tVideo);
        }
      }
    } else tagBooster.fijar('propulsor', [''], booster.position, 0);

    // ── Sujetos en pantalla (src/reel.ts, anotarSujeto): caja de cada vehículo, su penacho, la torre con la mesa y las
    // nubes de vapor; el crítico y el juez de entrega saben así qué parte del cuadro es el cohete y no el paisaje (13-11:
    // la mesa con el vapor del aterrizaje se juzgaba como «meseta crema» del pueblo).
    {
      const nombreVeh = o.nombreVehiculo?.es ?? 'cohete';
      const sujeto = (clave: object, nombre: string, caja: [number, number, number, number] | null) => anotarSujeto(clave, nombre, PANTALLA.activa ? caja : null, tVideo);
      const ejeB = Z.clone().applyQuaternion(booster.quaternion);
      const ejeN2 = Z.clone().applyQuaternion(nave.quaternion);
      const vivoB = booster.visible && grupo.visible;
      const vivoN = nave.visible && grupo.visible;
      if (!separado) {
        sujeto(SUJ.pila, veh ? nombreVeh : 'Starship + Super Heavy', vivoB ? cajaPantalla(Mp, puntosCilindro(booster.position, ejeB, (ALTO_SUPER_HEAVY + ALTO_STARSHIP) * booster.scale.x, R_COHETE * booster.scale.x)) : null);
        sujeto(SUJ.nave, '', null);
        sujeto(SUJ.propulsor, '', null);
      } else {
        sujeto(SUJ.pila, '', null);
        sujeto(SUJ.nave, veh ? `${nombreVeh} · etapa superior` : 'Starship', vivoN ? cajaPantalla(Mp, puntosCilindro(nave.position, ejeN2, ALTO_STARSHIP * nave.scale.x, R_COHETE * nave.scale.x)) : null);
        sujeto(SUJ.propulsor, veh ? `${nombreVeh} · primera etapa` : 'Super Heavy', vivoB ? cajaPantalla(Mp, puntosCilindro(booster.position, ejeB, ALTO_SUPER_HEAVY * booster.scale.x, R_COHETE * booster.scale.x)) : null);
      }
      // Penachos: de las toberas hacia atrás, con el ancho del bulbo.
      const penB = opB * (booster.visible ? 1 : 0) > 0.05 && largoB > 0;
      // «· arranque»: los 33 Raptor arrancando (empuje < 0,5, el primer segundo): la llama aún es el núcleo tenue que crece
      // con el cuadrado del empuje; el juez de la llama no la juzga (11-12, 16:9 t1 medía el hormigón de la mesa).
      sujeto(SUJ.penachoB, !separado && empuje < 0.5 ? 'penacho Super Heavy · arranque' : 'penacho Super Heavy', penB ? cajaPantalla(Mp, puntosCilindro(booster.position, ejeB.clone().negate(),
        largoB * booster.scale.x, rB * anchoB * 1.3 * booster.scale.x)) : null);
      const penN = opN * (nave.visible ? 1 : 0) > 0.05 && largoN > 0;
      sujeto(SUJ.penachoN, 'penacho Starship', penN ? cajaPantalla(Mp, puntosCilindro(nave.position, ejeN2.clone().negate(),
        largoN * nave.scale.x, rN * anchoN * 1.3 * nave.scale.x)) : null);
      if (torre && puntosTorre && torre.visible) {
        torre.updateWorldMatrix(false, false);
        const Mt = new THREE.Matrix4().multiplyMatrices(PANTALLA.matriz, torre.matrixWorld);
        sujeto(SUJ.torre, 'torre', cajaPantalla(Mt, puntosTorre.alto));
        sujeto(SUJ.mesa, 'torre · mesa y losa', cajaPantalla(Mt, puntosTorre.bajo));
      } else {
        sujeto(SUJ.torre, '', null);
        sujeto(SUJ.mesa, '', null);
      }
      for (const [clave, nombre, nb] of [[SUJ.vapor, 'vapor de la captura', vaporTorre], [SUJ.nube, 'nube del despegue', nube]] as const) {
        if (!nb.malla.parent || !nb.malla.visible) { sujeto(clave, '', null); continue; }
        nb.malla.updateWorldMatrix(true, false);
        sujeto(clave, nombre, cajaBocanadasPantalla(nb.P, new THREE.Matrix4().multiplyMatrices(PANTALLA.matriz, nb.malla.matrixWorld)));
      }
    }

    // ── Traza, recorrido del propulsor y hitos (en pantalla) ──
    lineas.empezar();
    marcas.empezar();
    const vivo = s > 0;
    if (hitosSi && PANTALLA.activa && vivo) {
      // Recorrido: puntos rojos densos; lo que falta, puntos crema espaciados.
      const hecho: THREE.Vector3[] = [];
      const falta: THREE.Vector3[] = [];
      for (let i = 0; i < trazaT.length; i++) {
        const Ti = trazaT[i];
        if (Ti > finTraza) break;
        if (Ti <= T) hecho.push(trazaP[i]);
        else {
          if (!falta.length) {
            const p = naveSuelo(T, new THREE.Vector3());
            hecho.push(p);
            falta.push(p);
          }
          falta.push(trazaP[i]);
        }
      }
      // La traza de la nave se apaga mientras el propulsor vuelve y es captado (crítico 11-11: cruzaba todo el plano de la captura).
      const opTraza = 0.95 * (1 - 0.85 * suave(T_SEP + 60, T_SEP + 110, T) * (1 - suave(T_CAPTURA + 20, T_CAPTURA + 60, T)));
      lineas.linea(hecho, 7, 3.2, ROJO, opTraza);
      // El propulsor de vuelta, en el aire: puntos ámbar.
      if (separado && act.has('regreso')) {
        const ruta: THREE.Vector3[] = [];
        const catchZ = (captura ? ALTO_CAPTURA : 0) * kfp;
        for (const Ti of regT) {
          if (Ti > T) break;
          ruta.push(boosterSuelo(Ti, new THREE.Vector3()).setZ(boosterAltR(Ti) + THREE.MathUtils.lerp(mesa + extra, catchZ, suave(290, T_CAPTURA - 6, Ti))));
        }
        lineas.linea(ruta, 8, 3.4, AMBAR, 0.9);
      }
      // Plomada de la nave al suelo: la altura se lee.
      // Hasta ~15 km: más arriba (separación, 70 km) era una raya blanca que cruzaba el cuadro y acababa en un punto blanco
      // suelto en el suelo (crítica del 12-11, t = 20 s), sin nada que leer.
      if (nave.visible && T > 3 && altN > 800 && altN < 15000) lineas.linea([nave.position.clone(), naveSuelo(T, new THREE.Vector3())], 9, 2.6, BLANCO, 0.75 * (1 - suave(9000, 15000, altN)));
      // Lo que falta del vuelo, al final (si se acaban los puntos, que sea lo menos importante).
      lineas.linea(falta, 13, 3.2, CREMA, 0.8);
      // Hitos: anillo en el suelo y rótulo, de los más recientes a los más viejos, sin solaparse.
      const usados: [number, number, number, number][] = [];
      const M = new THREE.Matrix4().multiplyMatrices(PANTALLA.matriz, grupo.matrixWorld);
      const aPx = (p: THREE.Vector3) => {
        e4.set(p.x, p.y, p.z, 1).applyMatrix4(M);
        return e4.w > 0 ? [(e4.x / e4.w) * RESOLUCION.value.x / 2, (e4.y / e4.w) * RESOLUCION.value.y / 2] : null;
      };
      for (const tg of [tagNave, tagBooster]) {
        if (!tg.obj.visible) continue;
        const p = aPx(tg.obj === tagNave.obj ? nave.position : booster.position);
        if (p) usados.push([p[0] + tg.uDesp.value.x, p[1] + tg.uDesp.value.y, tg.uTam.value.x, tg.uTam.value.y]);
      }
      const esc = RESOLUCION.value.y / 1080;
      // Ni sobre los textos del overlay (títulos de paso, cifras, paneles): src/reel.ts, placasCapas.
      for (const e of obstaculosTexto()) {
        const c = fraccionACentro(e, RESOLUCION.value.x / 2, RESOLUCION.value.y / 2);
        usados.push([c[0], c[1], c[2] - c[0], c[3] - c[1]]);
      }
      for (const h of hitos) anotarPlaca(h.r, '', null, tVideo);
      for (const h of [...hitos].sort((a, b) => b.T - a.T)) {
        const sH = reloj.video(h.T);
        // Un hito se lee en su momento (~6 s) y se va: «MAX-Q T+01:02» seguía pegado al Super Heavy en el aterrizaje
        // (crítico del 11-11). Con la cámara siguiendo un vehículo, ningún hito: tapaban el cohete.
        const op = suave(0, 0.4, s - sH) * (1 - suave(6, 7, s - sH)) * (PANTALLA.seguir ? 0 : 1) * antesDelEspacio;
        if (op <= 0) {
          h.r.fijar('hito', [''], new THREE.Vector3(), 0);
          continue;
        }
        const g = h.propulsor ? boosterSuelo(h.T, new THREE.Vector3()) : naveSuelo(h.T, new THREE.Vector3());
        marcas.poner(g, 15, h.propulsor ? AMBAR : ROJO, op);
        const alt = h.propulsor ? 0 : naveAlt(h.T) / 1000;
        const v = h.propulsor ? 0 : naveVel(h.T);
        const sub = h.fase === 'amerizaje' || h.propulsor ? reloj2(h.T) : `${reloj2(h.T)} · ${miles(alt)} km`;
        h.r.fijar('hito', [rotuloMision(h.nombre), sub], g, op);
        const p = aPx(g);
        if (!p) {
          h.r.fijar('hito', [''], g, 0);
          continue;
        }
        // Debajo a la derecha del anillo; si choca, encima; si no, a la izquierda; si tampoco, no se pone.
        const W = h.r.uTam.value.x;
        const H = h.r.uTam.value.y;
        const opciones: [number, number][] = [[10 * esc, -H - 8 * esc], [10 * esc, 8 * esc], [-W - 10 * esc, -H - 8 * esc], [-W - 10 * esc, 8 * esc]];
        // Dentro del cuadro con margen (un hito cortado por el borde no se lee), fuera de la franja de abajo (la de los
        // textos del proyecto) y sin pisar otras placas.
        const rx = RESOLUCION.value.x / 2 - 16 * esc;
        const ry = RESOLUCION.value.y / 2;
        const libre = opciones.find(([dx, dy]) => p[0] + dx > -rx && p[0] + dx + W < rx && p[1] + dy > -0.68 * ry && p[1] + dy + H < ry - 16 * esc &&
          !usados.some(([x, y, w, hh]) =>
          p[0] + dx < x + w + 4 && p[0] + dx + W + 4 > x && p[1] + dy < y + hh + 4 && p[1] + dy + H + 4 > y));
        if (!libre) {
          h.r.fijar('hito', [''], g, 0);
          continue;
        }
        h.r.uDesp.value.set(libre[0], libre[1]);
        usados.push([p[0] + libre[0], p[1] + libre[1], W, H]);
        {
          const [qx, qy] = [p[0] + libre[0], p[1] + libre[1]];
          const RX = RESOLUCION.value.x / 2;
          const RY = RESOLUCION.value.y / 2;
          anotarPlaca(h.r, h.r.texto(), [(qx + RX) / (2 * RX), (RY - qy - H) / (2 * RY), (qx + W + RX) / (2 * RX), (RY - qy) / (2 * RY)], tVideo);
        }
      }
    } else for (const h of hitos) h.r.fijar('hito', [''], new THREE.Vector3(), 0);
    lineas.acabar();
    marcas.acabar();

  };

  /** Eje de la pila en la separación (constante). */
  let _dSep: THREE.Vector3 | null = null;
  function dSepGlobal() {
    if (!_dSep) {
      const a = naveSuelo(T_SEP + 0.5, new THREE.Vector3()).setZ(naveAlt(T_SEP + 0.5));
      const b = naveSuelo(T_SEP - 0.5, new THREE.Vector3()).setZ(naveAlt(T_SEP - 0.5));
      _dSep = a.sub(b).normalize();
    }
    return _dSep;
  }

  return {grupo, actualizar, liberar: () => {
    quitarDespeje(idDespeje);
    for (const c of Object.values(SUJ)) sujetosCapas.delete(c);
    liberada = true;
    liberar(grupo);
    for (const r of [tagNave, tagBooster, ...hitos.map((h) => h.r)]) r.liberar();
  }};
};

// ── Cámara de seguimiento ──────────────────────────────────────────────────────

/** Exageración del lanzamiento (metros de mapa por metro de cohete) del modo «destacado, NO a escala» (opción
 * piezasNoAEscala); por defecto la misión va a escala real, ×1 (docs/ESCALA-REAL.md). src/capa-ataques.ts la multiplica
 * por el tamaño. */
export const EXAGERACION_LANZAMIENTO = 35;

/** Mercator de MapLibre (0–1) y vuelta. */
const mercX = (lon: number) => (lon + 180) / 360;
const mercY = (lat: number) => (180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) / 360;
const lonDe = (x: number) => x * 360 - 180;
const latDe = (y: number) => (360 / Math.PI) * Math.atan(Math.exp(((180 - y * 360) * Math.PI) / 180)) - 90;

/** Rumbo de salida (°) de un lanzamiento de `origen` hacia `destino`, en el plano Mercator local (como lo dibuja la capa). */
export const rumboLanzamiento = (origen: LonLat, destino: LonLat) =>
  (Math.atan2(mercX(destino[0]) - mercX(origen[0]), -(mercY(destino[1]) - mercY(origen[1]))) * 180) / Math.PI;

const tablas = new Map<string, ReturnType<typeof tablaNave>>();
const tablaDe = (origen: LonLat, rumbo: number) => {
  const clave = `${origen[0]},${origen[1]},${rumbo}`;
  let tb = tablas.get(clave);
  if (!tb) {
    if (tablas.size > 8) tablas.clear();
    tb = tablaNave(origen, rumbo);
    tablas.set(clave, tb);
  }
  return tb;
};

/**
 * Dónde dibuja la capa a la nave o al propulsor (su centro) en el segundo `t` del proyecto, con la cámara de
 * seguimiento: las mismas cuentas que misionStarship con factor de lectura 1 (PANTALLA.seguir), en el plano Mercator
 * local de la plataforma. Devuelve [lon, lat] y la elevación en metros de MapLibre (la del centro de la vista), o null.
 */
export const objetivoSeguido = (e: {origen: LonLat; destino: LonLat; desde: number; tamano?: number; fases?: FaseOpcion[] | null;
  regreso?: 'torre' | 'amerizaje'}, t: number, objetivo: ObjetivoSeguido): Seguido => {
  const k = ESCALA_PIEZAS.noAEscala ? EXAGERACION_LANZAMIENTO * Math.max(0.2, e.tamano || 1) : 1;
  const plan = planMision(e.fases);
  const s = t - e.desde;
  const T = relojMision(plan).T(s);
  const act = plan.activas;
  const sep = act.has('separacion');
  const captura = act.has('regreso') && sep && (e.regreso ?? 'torre') === 'torre';
  const regresoMar = act.has('regreso') && sep && !captura;
  const origen = e.origen;
  const rumbo = rumboLanzamiento(origen, e.destino);
  const tb = tablaDe(origen, rumbo);
  const x0 = mercX(origen[0]);
  const y0 = mercY(origen[1]);
  const cos0 = Math.cos((origen[1] * Math.PI) / 180);
  // Metros locales (x este, y norte) por unidad Mercator en la plataforma: los de la capa (src/capa-ataques.ts).
  const M = 2 * Math.PI * 6371008.8 * cos0; // earthCircumference de MapLibre
  const local = (lon: number, lat: number, z: number, out = new THREE.Vector3()) => out.set((mercX(lon) - x0) * M, -(mercY(lat) - y0) * M, z);
  const leer = (T: number) => {
    const Tn = Math.min(Math.max(T, 0), T_AMERIZAJE);
    let lo = 0;
    let hi = tb.T.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (tb.T[m] > Tn) hi = m;
      else lo = m;
    }
    const f = clamp01((Tn - tb.T[lo]) / (tb.T[hi] - tb.T[lo]));
    const L = (a: number[]) => a[lo] + (a[hi] - a[lo]) * f;
    return [L(tb.lon), L(tb.lat), T <= 0 ? 0 : L(tb.alt) * 1000] as const;
  };
  const suelo = (T: number) => {
    const [lo, la] = leer(T);
    return local(lo, la, 0);
  };
  const mesa = ALTO_MESA * k;
  const extra = H_PILA * k * 1.7 * (1 - 1 / k);
  const lift = (T: number) => suave(0, 16, T);
  const pos = (T: number, off: number) => {
    const [lo, la, alt] = leer(T);
    const p = local(lo, la, alt + (mesa + extra * lift(T)) * (1 - suave(3700, 3905, T)));
    if (T > T_SEP && off) {
      const [a1, b1, c1] = leer(T + 0.3);
      const [a0, b0, c0] = leer(Math.max(0, T - 0.3));
      p.addScaledVector(local(a1, b1, c1).sub(local(a0, b0, c0)).normalize(), off * (1 - suave(600, 900, T)));
    }
    return p;
  };
  const dT = T < 30 ? 0.4 : T < 600 ? 1 : 5;
  const dir = pos(T + dT, 0).sub(pos(Math.max(0, T - dT), 0));
  if (T <= 0.2 || dir.lengthSq() < 1e-6) dir.copy(Z);
  dir.normalize();
  const rumboH = suelo(T + 10).sub(suelo(Math.max(0, T - 10))).setZ(0);
  if (rumboH.lengthSq() < 1e-6) rumboH.set(Math.sin((rumbo * Math.PI) / 180), Math.cos((rumbo * Math.PI) / 180), 0);
  rumboH.normalize();
  const separado = sep && T >= T_SEP;
  let c: THREE.Vector3;
  if (!separado) {
    const base = pos(T, 0);
    c = base.addScaledVector(dir, (objetivo === 'propulsor' ? ALTO_SUPER_HEAVY / 2 : ALTO_SUPER_HEAVY + ALTO_STARSHIP / 2) * k);
  } else if (objetivo === 'starship') {
    let eje = dir.clone();
    if (T >= T_REINGRESO - 40) {
      const gamma = Math.asin(THREE.MathUtils.clamp(-dir.z, -1, 1));
      const aoa = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(52, 90, suave(3450, 3800, T)));
      const cab = THREE.MathUtils.lerp(Math.max(0, aoa - gamma), Math.PI / 2, suave(T_GIRO + 4, T_GIRO + 22, T));
      const morro = rumboH.clone().multiplyScalar(Math.cos(cab)).addScaledVector(Z, Math.sin(cab));
      eje = eje.lerp(morro, suave(T_REINGRESO - 40, T_REINGRESO + 20, T)).normalize();
    }
    c = pos(T, ALTO_SUPER_HEAVY * k).addScaledVector(eje, (ALTO_STARSHIP / 2) * k);
  } else {
    const TB = Math.min(T, T_CAPTURA);
    const dr = TB <= T_SEP ? ASC_DR(TB) : (regresoMar ? REG_DR_MAR : REG_DR_TORRE)(TB);
    const altB = (TB <= T_SEP ? ASC_ALT(TB) : Math.max(0, REG_ALT(TB))) * 1000;
    const liftB = THREE.MathUtils.lerp(mesa + extra, (captura ? ALTO_CAPTURA : 0) * k, suave(290, T_CAPTURA - 6, TB));
    const [lo, la] = destino(origen[0], origen[1], rumbo, dr);
    const base = local(lo, la, altB + liftB);
    const dSep = pos(T_SEP + 0.5, 0).sub(pos(T_SEP - 0.5, 0)).normalize();
    base.addScaledVector(dSep, -ALTO_SUPER_HEAVY * k * 0.7 * suave(T_SEP, T_SEP + 6, T) * (1 - suave(185, 215, T)));
    const haciaPad = rumboH.clone().multiplyScalar(-1);
    const bb = haciaPad.clone().multiplyScalar(Math.cos(0.25)).addScaledVector(Z, Math.sin(0.25)).normalize();
    const cae = Z.clone().addScaledVector(haciaPad, -0.12).normalize();
    const eje = dSep.clone().lerp(bb, suave(T_SEP + 1.5, T_SEP + 10, T)).normalize()
      .lerp(cae, suave(221, 255, T)).normalize().lerp(Z, suave(380, 400, T)).normalize();
    c = base.addScaledVector(eje, (ALTO_SUPER_HEAVY / 2) * k);
  }
  const lat = latDe(y0 - c.y / M);
  return {centro: [lonDe(x0 + c.x / M), lat], elevacion: Math.max(0, c.z) * Math.cos((lat * Math.PI) / 180) / cos0};
};

/**
 * Subida del mapa antes de la vista espacial (13-11, «corte seco Tierra → órbita»): en los SUBIDA_MAPA s antes de que la
 * vista espacial releve al mapa, la cámara que esté en cuadro (la captura en la torre, en el reel) se aleja del suelo
 * hasta ZOOM_RELEVO con la inclinación de relevo, con aceleración y frenada suaves (C²): llega quieta al relevo, donde la
 * vista espacial arranca con la MISMA cámara (src/vista-espacial.ts, camaraRelevo). Mismo centro y rumbo: sin giros.
 */
export const tramoSubidaMapa = (elementos: readonly Elemento[], t: number) => {
  for (const e of elementos) {
    if (e.tipo !== 'ataque' || e.modo !== 'lanzamiento' || e.oculto || !(e as {orbita?: unknown}).orbita) continue;
    const relevo = e.desde + inicioEspacio(planMision(e.fases as FaseOpcion[] | undefined).en.orbita) - PRELUDIO_ESPACIO;
    const a = relevo - SUBIDA_MAPA;
    if (t >= a && t <= relevo + DISOLVER_ESPACIO + 0.05) return {e, relevo, k: Math.min(1, (t - a) / SUBIDA_MAPA)};
  }
  return null;
};
const suave5 = (k: number) => k * k * k * (k * (k * 6 - 15) + 10);
registrarAjusteVista((v, elementos, t) => {
  const tr = tramoSubidaMapa(elementos, t);
  if (!tr) return v;
  const f = suave5(tr.k);
  return {...v, zoom: v.zoom + (ZOOM_RELEVO - v.zoom) * f, inclinacion: v.inclinacion + (INCLINACION_RELEVO - v.inclinacion) * f,
    elevacion: (v.elevacion ?? 0) * (1 - f)};
});

registrarSeguimiento((objetivo, id, elementos: readonly Elemento[], t) => {
  const e = elementos.find((x) => x.tipo === 'ataque' && x.modo === 'lanzamiento' && (!id || x.id === id));
  return e && e.tipo === 'ataque' ? objetivoSeguido(e, t, objetivo) : null;
});
