// Cielo físico de las piezas 3D (encargo three-cielo-fisico, 23-12; regla 2: luz física, nada «de estudio»).
//
// Hasta hoy el reflejo de las piezas del catálogo era una sala de estudio (RoomEnvironment), el de los monumentos una
// cúpula con un degradado a ojo (src/entorno-cielo.ts) y los colores del sol y del cielo, constantes (src/luz-piezas3d.ts).
// La atmósfera de Bruneton ya estaba en el repo con sus tablas precalculadas (src/espacio/atmosfera.ts: @takram/three-atmosphere
// 0.19.1, MIT; E. Bruneton y F. Neyret, «Precomputed Atmospheric Scattering», 2008), pero solo la usaba el globo. Este módulo
// lee esas MISMAS tablas para un observador en el suelo y da, para cualquier sitio, fecha y hora (el sol del fotograma):
//   · la luz directa: el sol fuera de la atmósfera × la transmitancia a su elevación (cálido y débil al ocaso por sí solo);
//   · la luz del cielo: la irradiancia del cielo de la tabla (azul de día, más fuerte en proporción con el sol bajo);
//   · la cúpula de radiancia (cielo con el sesgo de Rayleigh y el halo de Mie hacia el sol, horizonte, y suelo con su albedo)
//     en un panorama equirectangular que se filtra con PMREM: reflejo y luz de relleno de toda pieza MeshStandard/Physical.
// El disco del sol NO va en la cúpula: su energía es la de la luz direccional (si no, se contaría dos veces y el metal
// tendría dos soles).
//
// La cuenta es la del sombreador del globo portada a la CPU (las mismas funciones de @takram/three-atmosphere: uv de la
// transmitancia, de la irradiancia y de la dispersión con su reparto de nu, la dispersión de Mie extrapolada de la tabla
// combinada y las funciones de fase), con interpolación bilineal como la de la GPU. Determinista: tablas fijas
// (scripts/generar-atmosfera-suelo.mjs), sin reloj; el sol se cuantiza a una rejilla fija (no a «el último que se pintó»),
// así una pieza del render por tramos da la misma imagen empiece donde empiece.
//
// Marco de las piezas: x este, y norte, z arriba. Azimut en grados desde el norte, horario; elevación en grados.
import {I_SUELO, T_SUELO} from './cielo-tablas-suelo.ts';

// Parámetros de la Tierra de las tablas (AtmosphereParameters.DEFAULT, src/espacio/atmosfera.ts), en km.
const SUELO = 6360, TECHO = 6420, H = Math.sqrt(TECHO * TECHO - SUELO * SUELO);
const MU_S_MIN = Math.cos((120 * Math.PI) / 180);
const RADIO_SOL = 0.004675;
const SOLAR = [1.474, 1.8504, 1.91198];
const RAYLEIGH = [0.005802, 0.013558, 0.0331], MIE = 0.003996, G_MIE = 0.8;
// Conversión de la radiancia espectral (680, 550, 440 nm) a luminancia RGB, la de la librería (src/espacio/atmosfera.ts).
const LUM = [0.2126, 0.7152, 0.0722];
const SOL_A_LUM = [98242.786222, 69954.398112, 66475.012354];
const CIELO_A_LUM = [114974.916437, 71305.954816, 65310.548555];
const lumSol = LUM[0] * SOL_A_LUM[0] + LUM[1] * SOL_A_LUM[1] + LUM[2] * SOL_A_LUM[2];
const K_SOL = SOL_A_LUM.map((v) => v / lumSol), K_CIELO = CIELO_A_LUM.map((v) => v / lumSol);
const T_ANCHO = 256, I_ANCHO = 64, S_NU = 8, S_MU_S = 32, S_MU = 128, S_X = S_NU * S_MU_S;

export type RGB = [number, number, number];
const lum = (c: ArrayLike<number>) => LUM[0] * c[0] + LUM[1] * c[1] + LUM[2] * c[2];
const coord = (x: number, n: number) => 0.5 / n + x * (1 - 1 / n);
const suave = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const distTecho = (r: number, mu: number) => Math.max(0, -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + TECHO * TECHO)));

/** Lectura lineal de una fila RGB (centros de texel en (i + 0,5) / n, borde repetido: como LinearFilter + ClampToEdge). */
const fila = (A: Float32Array, n: number, u: number): RGB => {
  const x = Math.min(n - 1, Math.max(0, u * n - 0.5)), i = Math.floor(x), f = x - i, j = Math.min(n - 1, i + 1);
  return [A[i * 3] * (1 - f) + A[j * 3] * f, A[i * 3 + 1] * (1 - f) + A[j * 3 + 1] * f, A[i * 3 + 2] * (1 - f) + A[j * 3 + 2] * f];
};

/** Transmitancia desde el suelo hasta el techo de la atmósfera en la dirección de coseno cenital `mu` (GetTransmittanceToTopAtmosphereBoundary). */
export const transmitanciaSuelo = (mu: number): RGB => {
  const d = distTecho(SUELO, Math.min(1, Math.max(-1, mu))), dMin = TECHO - SUELO, dMax = H;
  return fila(T_SUELO, T_ANCHO, coord((d - dMin) / (dMax - dMin), T_ANCHO));
};

/** Irradiancia del cielo sobre el suelo horizontal con el sol a coseno cenital `muS` (GetIrradiance, W/m²/nm). */
export const irradianciaCieloSuelo = (muS: number): RGB => fila(I_SUELO, I_ANCHO, coord(muS * 0.5 + 0.5, I_ANCHO));

/** Irradiancia directa del sol en incidencia normal (W/m²/nm) con la elevación dada: el sol × su transmitancia × el disco que se esconde. */
export const solSuelo = (elevacion: number): RGB => {
  const muS = Math.sin((elevacion * Math.PI) / 180);
  const t = transmitanciaSuelo(muS), h = suave(-RADIO_SOL, RADIO_SOL, muS);
  return [SOLAR[0] * t[0] * h, SOLAR[1] * t[1] * h, SOLAR[2] * t[2] * h];
};

/** Capa r = suelo de la dispersión combinada (scripts/generar-atmosfera-suelo.mjs): 256 × 128 texeles RGBA. */
export type DispersionSuelo = Float32Array;
/** De Float16 (public/espacio/atmosfera/suelo.bin) a coma flotante. */
export const dispersionDeMedias = (h: Uint16Array): DispersionSuelo => {
  const out = new Float32Array(h.length);
  for (let i = 0; i < h.length; i++) {
    const v = h[i], s = v & 0x8000 ? -1 : 1, e = (v >> 10) & 0x1f, f = v & 0x3ff;
    out[i] = e === 0 ? s * f * 2 ** -24 : e === 31 ? (f ? NaN : s * Infinity) : s * (1 + f / 1024) * 2 ** (e - 15);
  }
  return out;
};

const texel = (S: DispersionSuelo, x: number, y: number, o: number[]) => {
  // Bilineal en la capa (u en [0, 1] sobre S_X, v sobre S_MU), centros de texel y borde repetido como la GPU.
  const fx = Math.min(S_X - 1, Math.max(0, x * S_X - 0.5)), fy = Math.min(S_MU - 1, Math.max(0, y * S_MU - 0.5));
  const i0 = Math.floor(fx), j0 = Math.floor(fy), i1 = Math.min(S_X - 1, i0 + 1), j1 = Math.min(S_MU - 1, j0 + 1);
  const a = fx - i0, b = fy - j0;
  for (let k = 0; k < 4; k++) {
    const v00 = S[(j0 * S_X + i0) * 4 + k], v10 = S[(j0 * S_X + i1) * 4 + k], v01 = S[(j1 * S_X + i0) * 4 + k], v11 = S[(j1 * S_X + i1) * 4 + k];
    o[k] = (v00 * (1 - a) + v10 * a) * (1 - b) + (v01 * (1 - a) + v11 * a) * b;
  }
};
const c0 = [0, 0, 0, 0], c1 = [0, 0, 0, 0];
/**
 * Radiancia del cielo (W/m²/sr/nm, RGB) vista desde el suelo en la dirección de coseno cenital `mu` ≥ 0, con el sol a coseno
 * cenital `muS` y coseno `nu` entre la mirada y el sol: GetSkyRadiance de la librería (sin suelo bajo el rayo, sin sombras).
 */
export const radianciaCielo = (S: DispersionSuelo, mu: number, muS: number, nu: number): RGB => {
  mu = Math.min(1, Math.max(0, mu));
  // u_mu (rayo que no toca el suelo, r = suelo: rho = 0).
  const d = -SUELO * mu + Math.sqrt(SUELO * SUELO * mu * mu + H * H);
  const uMu = 0.5 + 0.5 * coord((d - (TECHO - SUELO)) / (H - (TECHO - SUELO)), S_MU / 2);
  // u_mu_s.
  const dS = distTecho(SUELO, muS), a = (dS - (TECHO - SUELO)) / (H - (TECHO - SUELO));
  const A = (distTecho(SUELO, MU_S_MIN) - (TECHO - SUELO)) / (H - (TECHO - SUELO));
  const uMuS = coord(Math.max(1 - a / A, 0) / (1 + a), S_MU_S);
  const uNu = (Math.min(1, Math.max(-1, nu)) + 1) / 2;
  const tx = uNu * (S_NU - 1), x0 = Math.floor(tx), l = tx - x0;
  texel(S, (x0 + uMuS) / S_NU, uMu, c0);
  texel(S, (x0 + 1 + uMuS) / S_NU, uMu, c1);
  const r = c0[0] * (1 - l) + c1[0] * l, g = c0[1] * (1 - l) + c1[1] * l, b = c0[2] * (1 - l) + c1[2] * l, al = c0[3] * (1 - l) + c1[3] * l;
  // GetExtrapolatedSingleMieScattering.
  const k = r < 1e-5 ? 0 : (al / r) * (RAYLEIGH[0] / MIE);
  const mie = [r * k * (MIE / RAYLEIGH[0]), g * k * (MIE / RAYLEIGH[1]), b * k * (MIE / RAYLEIGH[2])];
  const fr = (3 / (16 * Math.PI)) * (1 + nu * nu);
  const fm = ((3 / (8 * Math.PI)) * (1 - G_MIE * G_MIE) / (2 + G_MIE * G_MIE)) * (1 + nu * nu) / Math.pow(1 + G_MIE * G_MIE - 2 * G_MIE * nu, 1.5);
  return [r * fr + mie[0] * fm, g * fr + mie[1] * fm, b * fr + mie[2] * fm];
};

// ── Cámara: respuesta del sensor, balance de blancos y exposición ─────────────────────────────────────────
/**
 * Respuesta del sensor. Las tablas dan la radiancia en tres longitudes de onda (680, 550 y 440 nm); un sensor de cámara
 * integra bandas anchas que se solapan, y con un espectro inclinado (el sol rojo del ocaso, el azul de Rayleigh) su cociente
 * R/B es una potencia menor que la de las tres líneas: con longitudes de onda efectivas de ~460 y ~600 nm, ~0,6–0,67 en
 * teoría. Las fotos de referencia (referencias/cielo/FUENTES.md, NASA, VAB y sede de Kennedy: misma pintura blanca al sol y a
 * la sombra con el sol a 2,8° y a 59°) llevan además el revelado de la cámara y piden menos: el exponente que deja la escena
 * de prueba (scripts/prueba-cielo-fisico.mjs) a ±0,1 de las cuatro medidas (cara al sol 1,77 y en sombra 1,03 al ocaso; 1,00
 * y 0,84 a mediodía) es 0,45 (con 0,5 la sombra de mediodía sale a −0,11; con 0,4 la cara al sol al ocaso, a −0,19). Sin
 * él, la cara al sol a 3° saldría con R/B ~9. Conserva la luminancia: solo comprime el color, en escala logarítmica.
 */
export const SENSOR = 0.45;
const sensor = (c: ArrayLike<number>): RGB => {
  const y = lum(c);
  if (!(y > 0)) return [0, 0, 0];
  const r = [0, 1, 2].map((i) => Math.pow(Math.max(c[i], 1e-30) / y, SENSOR));
  const n = lum(r);
  return [(y * r[0]) / n, (y * r[1]) / n, (y * r[2]) / n];
};
/**
 * Balance de blancos «luz de día» de la cámara: el sol directo a 60° queda neutro (como una cámara en «sol», ~5500 K).
 * A mediodía las caras al sol salen neutras y las de sombra frías (la luz del cielo); con el sol bajo, el sol mismo es cálido.
 */
export const ELEV_BLANCO = 60;
const blanco: RGB = (() => {
  const s = sensor(solSuelo(ELEV_BLANCO).map((v, i) => v * K_SOL[i]));
  const y = lum(s);
  return [y / s[0], y / s[1], y / s[2]];
})();
/**
 * Exposición. Con el sol a ELEV_EXPOSICION o más, la luz directa del sol con su luminancia fija (como un fotógrafo que expone
 * para el sujeto al sol: la «regla del 16»): con el sol bajo el cielo pesa más en proporción y las sombras salen más claras y
 * azules, como en las fotos de hora dorada. Por debajo, una cámara automática que mide el cielo: la luz del cielo (la que
 * llena las sombras y el reflejo) baja un 1 % por grado y el sol directo se apaga por sí solo (su transmitancia). Con la
 * exposición del sol hasta 3° y fija debajo, el color medio del entorno saltaba 10–14 niveles por grado entre 0° y 3°
 * (prueba-cielo-fisico: continuidad < 2 niveles por grado con el sol sobre el horizonte).
 */
export const ELEV_EXPOSICION = 10;
/** Caída de la luz del cielo por grado por debajo de ELEV_EXPOSICION (la cámara automática no la iguala del todo). */
export const CAIDA_CREPUSCULO = 0.01;
/** Luminancia de la luz del sol en unidades de las luces de Three.js (irradiancia; la de siempre de las piezas, ~2,4). */
export const INT_SOL = 2.4;
/** Color de cámara (sensor y balance) de una radiancia o irradiancia de las tablas, con su factor de conversión a luminancia. */
const camara = (c: ArrayLike<number>, conv: number[], k = 1): RGB => {
  const s = sensor([c[0] * conv[0], c[1] * conv[1], c[2] * conv[2]]);
  return [s[0] * blanco[0] * k, s[1] * blanco[1] * k, s[2] * blanco[2] * k];
};
/** Luz del cielo sobre el suelo horizontal, en luminancia de cámara sin exponer. */
const luzCieloSuelo = (elevacion: number) => lum(camara(irradianciaCieloSuelo(Math.sin((elevacion * Math.PI) / 180)), K_CIELO));
const K_REF = INT_SOL / lum(camara(solSuelo(ELEV_EXPOSICION), K_SOL)), C_REF = luzCieloSuelo(ELEV_EXPOSICION);
const exposicionDe = (elevacion: number) => (elevacion >= ELEV_EXPOSICION
  ? INT_SOL / lum(camara(solSuelo(elevacion), K_SOL))
  : (K_REF * C_REF * Math.max(0.05, 1 - CAIDA_CREPUSCULO * (ELEV_EXPOSICION - elevacion))) / Math.max(luzCieloSuelo(elevacion), 1e-12));

/**
 * Luz difusa que las tablas no traen con el sol bajo. La atmósfera de Bruneton de las tablas es limpia (poco aerosol, sin
 * nubes) y, con el sol rasante, su cielo alumbra menos que el real: en la foto del VAB al ocaso (sol a 2,8°, humedad de
 * costa y cúmulos, referencias/cielo/) la cara en sombra de la caja blanca sale con luz 0,21 frente a la cara al sol 0,72;
 * con el cielo de las tablas, 0,16 (y el cielo de fondo, 0,19 de la pared al sol frente a 0,45). A mediodía casa (cara en
 * sombra / al sol 0,18 frente a 0,17 de la foto de 59°). La ganancia sube el cielo (radiancia e irradiancia, con su color)
 * de 1 a partir de 30° hasta GANANCIA_CIELO_BAJO por debajo de 3°: con 1,3 la escena de prueba da la cara en sombra con
 * luz 0,20 (foto 0,21) y la cara al sol R/B 1,68; con 1,6, 0,25 y 1,63 (el cielo azul de más enfría la cara al sol).
 * `globalThis.eeCieloLimpio` la quita (malo conocido).
 */
export const GANANCIA_CIELO_BAJO = 1.3;
export const cieloLimpio = () => !!(globalThis as {eeCieloLimpio?: boolean}).eeCieloLimpio;
export const gananciaCielo = (elevacion: number) => (cieloLimpio() ? 1 : 1 + (GANANCIA_CIELO_BAJO - 1) * (1 - suave(3, 30, elevacion)));

/** Albedo medio del suelo por defecto (el de las tablas de Bruneton, 0,1, algo cálido como la tierra con vegetación). */
export const ALBEDO_SUELO: RGB = [0.12, 0.11, 0.08];

export type LuzCielo = {
  /** Color lineal del sol (luminancia 1) e intensidad (irradiancia normal). */
  sol: RGB; intSol: number;
  /** Irradiancia del cielo sobre el suelo horizontal: color lineal (luminancia 1) e intensidad. */
  cielo: RGB; intCielo: number;
  /** Radiancia del suelo (albedo × luz que le llega / π): color lineal (luminancia 1) e intensidad. */
  suelo: RGB; intSuelo: number;
  /** Factor de exposición aplicado (para pasar radiancias de las tablas a unidades de la escena). */
  exposicion: number;
  /** De noche (sol bajo −6°: sin sol ni cielo que alumbren) la luz es la de la luna. */
  noche: number;
};

const norma = (c: number[]): [RGB, number] => {
  const y = Math.max(lum(c), 1e-12);
  return [[c[0] / y, c[1] / y, c[2] / y], lum(c)];
};
/** Luna llena: luz del sol reflejada (algo más roja: albedo lunar creciente con la longitud de onda) y vista en la noche de cámara. */
export const LUNA = {color: [0.86, 0.92, 1.12] as RGB, intensidad: 0.12, cielo: [0.55, 0.65, 1.0] as RGB, intCielo: 0.05};

/** Luz del sol, del cielo y del suelo a una elevación del sol (grados) y con el albedo del suelo dado. Síncrona (tablas en el código). */
export const luzCielo = (elevacion: number, albedo: RGB = ALBEDO_SUELO): LuzCielo => {
  const muS = Math.sin((elevacion * Math.PI) / 180);
  const k = exposicionDe(elevacion);
  const sol = camara(solSuelo(elevacion), K_SOL, k);
  const cielo = camara(irradianciaCieloSuelo(muS), K_CIELO, k * gananciaCielo(elevacion));
  // Lo que le llega al suelo: el sol sobre el plano horizontal + el cielo. Radiancia = albedo · E / π.
  const eSuelo = [0, 1, 2].map((i) => sol[i] * Math.max(0, muS) + cielo[i]);
  const suelo = eSuelo.map((v, i) => (albedo[i] * v) / Math.PI);
  // Noche: entre −2° y −8° (crepúsculo civil y náutico) entra la luna; el cielo y el sol del día se han ido.
  const noche = 1 - suave(-8, -2, elevacion);
  const [cS, iS] = norma(sol), [cC, iC] = norma(cielo), [cG, iG] = norma(suelo);
  const mezcla = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  return {
    sol: iS > 1e-6 ? mezcla(cS, LUNA.color, noche) : LUNA.color, intSol: iS * (1 - noche) + LUNA.intensidad * noche,
    cielo: mezcla(cC, LUNA.cielo, noche), intCielo: iC * (1 - noche) + LUNA.intCielo * noche,
    suelo: cG, intSuelo: iG * (1 - noche) + (LUNA.intCielo * 0.1 + LUNA.intensidad * 0.1) * noche,
    exposicion: k, noche,
  };
};

/**
 * Exposición de las piezas sobre el mapa. El suelo del mapa es una foto de satélite (Sentinel-2, tomada a media mañana con
 * el sol a ~60°) que enseña el albedo tal cual: un suelo blanco y horizontal bajo ese sol sale blanco. Las piezas 3D se
 * exponen igual, para que su luz case con la del mapa (no con la sala de estudio, 0,92): un blanco horizontal con el sol a
 * 60° (sol + cielo) da 1. Con las luces de Three.js (Lambert = albedo · E / π) es π / (E_sol · sen 60° + E_cielo) ≈ 1,4.
 * Medido en el motor real (scripts/cielo-fisico/medir_mapa.py, lámina docs/img/three-cielo-mapa.jpg): con la exposición de
 * estudio la torre, la mesa y la pila de Necoclí y los carros de Florencia salían más oscuros que el suelo del mapa.
 */
export const EXPOSICION_MAPA = (() => {
  const l = luzCielo(60);
  return Math.PI / (l.intSol * Math.sin(Math.PI / 3) + l.intCielo);
})();

// ── Cúpula (panorama equirectangular) ─────────────────────────────────────────────────────────────
/** Tamaño del panorama: 2,8° por texel en azimut (el halo de Mie y la franja del horizonte caben). */
export const PANO_ANCHO = 128, PANO_ALTO = 64;
/** Dirección (x este, y norte, z arriba) del texel (i, j) del panorama: u = azimut desde el norte / 360°, v = (altura + 90°) / 180°. */
export const direccionPano = (u: number, v: number): RGB => {
  const az = u * 2 * Math.PI, alt = (v - 0.5) * Math.PI;
  return [Math.sin(az) * Math.cos(alt), Math.cos(az) * Math.cos(alt), Math.sin(alt)];
};
export const direccionSol = (azimut: number, elevacion: number): RGB => {
  const a = (azimut * Math.PI) / 180, h = (elevacion * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(h), Math.cos(a) * Math.cos(h), Math.sin(h)];
};

/**
 * Panorama RGBA (coma flotante, radiancia en unidades de la escena) del cielo con el sol en (azimut, elevación). Bajo el
 * horizonte, el suelo con su albedo; en los 4° de debajo del horizonte el suelo lejano se funde con la bruma del horizonte
 * (perspectiva aérea: sin línea dura). Sin el disco del sol (lo lleva la luz direccional).
 */
export const panoramaCielo = (S: DispersionSuelo | null, azimut: number, elevacion: number, albedo: RGB = ALBEDO_SUELO,
  ancho = PANO_ANCHO, alto = PANO_ALTO, direccion: (u: number, v: number) => RGB = direccionPano) => {
  const luz = luzCielo(elevacion, albedo);
  const k = luz.exposicion;
  const sd = direccionSol(azimut, elevacion), muS = sd[2];
  const suelo = luz.suelo.map((c) => c * luz.intSuelo);
  const noche = luz.noche;
  const out = new Float32Array(ancho * alto * 4);
  // Sin la capa de dispersión (aún cargando): cielo uniforme con la irradiancia de la tabla (E / π), del mismo color y luz.
  const uniforme = luz.cielo.map((c) => (c * luz.intCielo) / Math.PI);
  const kc = k * gananciaCielo(elevacion);
  const cieloEn = (mu: number, nu: number): number[] => (S ? camara(radianciaCielo(S, mu, muS, nu), K_CIELO, kc) : uniforme);
  const horizonteEn = (d: RGB) => {
    // El horizonte en el azimut de la dirección (la bruma junto al suelo lejano).
    const h = Math.hypot(d[0], d[1]) || 1;
    return cieloEn(0, (d[0] * sd[0] + d[1] * sd[1]) / h);
  };
  // Cielo de luna (noche): tenue y azulado, más claro en el horizonte por el resplandor del aire.
  const lunaCielo = LUNA.cielo.map((c) => (c * LUNA.intCielo) / Math.PI);
  for (let j = 0; j < alto; j++) {
    for (let i = 0; i < ancho; i++) {
      const d = direccion((i + 0.5) / ancho, (j + 0.5) / alto);
      const nu = d[0] * sd[0] + d[1] * sd[1] + d[2] * sd[2];
      let c: number[];
      if (d[2] >= 0) {
        c = cieloEn(d[2], nu);
      } else {
        const t = suave(0, Math.sin((4 * Math.PI) / 180), -d[2]), hz = horizonteEn(d);
        c = suelo.map((g, ch) => hz[ch] * (1 - t) + g * t);
      }
      if (noche > 0) for (let ch = 0; ch < 3; ch++) c[ch] = c[ch] * (1 - noche) + (d[2] >= 0 ? lunaCielo[ch] * (1.6 - 0.6 * d[2]) : lunaCielo[ch] * 0.15) * noche;
      const o = (j * ancho + i) * 4;
      out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 1;
    }
  }
  return out;
};

/** Sol cuantizado a la rejilla fija del entorno (1° en azimut, 0,5° en elevación): la misma clave venga de donde venga. */
export const claveSol = (azimut: number, elevacion: number) => {
  const az = ((Math.round(azimut) % 360) + 360) % 360, el = Math.round(elevacion * 2) / 2;
  return {az, el, clave: `${az}|${el}`};
};
