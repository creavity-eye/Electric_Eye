// Medida y curva de luminancia del etalonaje de foto (src/overlay.ts, parametrosFoto), sin DOM: así la prueba de node
// (scripts/prueba-curva-foto.mjs) usa EXACTAMENTE el mismo cálculo sobre la muestra real de un fotograma. También la croma de
// la tierra y el etalonaje por píxel de la ruta de CPU (etalonarFotoRGBA; scripts/prueba-sahara-ocre.mjs).
import {balanceBlanco} from './balance-blanco.ts';
import {arenaDeMuestra, arenaDesnuda, desiertoDe} from './lente-mapa.ts';

/**
 * Agua somera clara (12-11, 2.ª vuelta): la capa de agua viva cubre a escala regional el mar de 6–30 m (src/agua-viva.ts)
 * con un turquesa claro (L 0,3–0,55) que la protección del agua oscura (L < 0,32) no reconocía: la curva lo levantaba como
 * tierra (bisección: commit 80931b27). Cian claro = el rojo es el canal más bajo con 12 niveles de margen frente al verde y
 * al azul: la selva (azul < rojo), la arena y los tejados no entran.
 */
export const aguaSomera = (r0: number, g0: number, b0: number, L0: number) =>
  b0 >= r0 + 12 && g0 >= r0 + 12 && L0 < 0.6 ? Math.min(1, (Math.min(b0, g0) - r0 - 12) / 16) * Math.min(1, (0.6 - L0) / 0.1) : 0;

/**
 * Luminancias que mide la curva (sin el agua que el etalonaje no trata como tierra) y sumas de rojo y azul del balance,
 * sobre los píxeles RGBA `md` (n píxeles; muestra de 192×108 del cuadro).
 */
export const medidaFoto = (md: ArrayLike<number>, n: number) => {
  const todas = new Float32Array(n);
  let sr = 0, sb = 0, nt = 0;
  for (let i = 0; i < n; i++) {
    const r = md[i * 4] / 255, g = md[i * 4 + 1] / 255, b = md[i * 4 + 2] / 255;
    const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    // Balance medido sin el agua (12-11, mar): el golfo verde azulado a L 0,25 (color de la foto por región) bajaba el R/B
    // del cuadro y el balance calentaba al tope (×1,1 / ×0,92) también la tierra: QUEMADO 1,54 en t27 frente a 1,34 con el
    // agua casi negra de antes, que apenas pesaba en la suma. Misma regla de agua que el etalonaje de abajo.
    const aguaB = L < 0.32 && md[i * 4 + 2] >= md[i * 4] && md[i * 4 + 2] >= 0.9 * md[i * 4 + 1];
    // Agua que refleja el cielo (13-11): el mar de agua viva visto en oblicuo (Fresnel, src/agua-viva.ts) sale gris cian
    // claro (L 0,36–0,7, rojo 12–15 niveles bajo verde y azul) y no es ni agua oscura ni somera (la oscura sigue en la
    // curva: sacarla subía el punto negro y Urabá caía a contraste 0,24); medida como tierra, su
    // franja junto al horizonte ponía el p99,5 de la curva y el balance, y la tierra del ascenso de Necoclí quedaba sin
    // abrir (contraste 0,41 → 0,38, luces R/B 1,11 → 1,07; bisección: fusión de mar-claro). Solo sale de la MEDIDA.
    const aguaCielo = md[i * 4 + 2] >= md[i * 4] + 6 && md[i * 4 + 1] >= md[i * 4] + 6 && L >= 0.36 && L < 0.7;
    if (!aguaB && !aguaCielo && aguaSomera(md[i * 4], md[i * 4 + 1], md[i * 4 + 2], L) < 0.5) { sr += r; sb += b; }
    // La curva se mide sin el agua somera clara (aguaSomera, que el etalonaje casi no toca): con el golfo turquesa en el
    // p95 la tierra de Urabá quedaba sin abrir (contraste 0,38 tras protegerla).
    if (!aguaCielo && aguaSomera(md[i * 4], md[i * 4 + 1], md[i * 4 + 2], L) < 0.5) todas[nt++] = L;
  }
  const lums = nt >= n * 0.2 ? todas.subarray(0, nt) : (() => {
    for (let i = 0; i < n; i++) todas[i] = (0.2126 * md[i * 4] + 0.7152 * md[i * 4 + 1] + 0.0722 * md[i * 4 + 2]) / 255;
    return todas;
  })();
  return {lums, sr, sb};
};

/** Tope de la gamma de exposición (1,15 hasta el 13-11; ver curvaFoto). */
export const GAMMA_TOPE = 1.3;
/**
 * Tope de la gamma según la inclinación de la cámara (14-11): en oblicuo (≥ 45°, el casco de Necoclí en t27,5 a 48°) la
 * tierra llega a su media con tope 1,3; en planta o casi (≤ 35°, la región de Urabá de prueba-perfil-luz a 30°) sigue el
 * 1,15 de antes, porque con 1,3 Urabá se apagaba (luz 0,31 → 0,26, contraste 0,40 → 0,39) y el agua oscura, que entra en
 * la luz del cuadro y no en la media de la tierra, la hundía bajo 0,28.
 */
export const topeGamma = (inclinacion: number) => 1.15 + (GAMMA_TOPE - 1.15) * Math.min(1, Math.max(0, (inclinacion - 35) / 10));
export const CIERRA_TOPE = 1.45;
/**
 * Apertura máxima del contraste en planta o casi (≤ 35°) (11-12): en la región de Urabá (30°, prueba-perfil-luz) la tierra
 * llega con p95−p5 0,21 y pide abrir ×2,4; con el tope de 1,45 el cuadro quedaba en 0,3997 (< 0,40) desde que el dato
 * cambió en otra máquina. Medido: 1,55 → 0,414, 1,70 → 0,436, sin tocar luz (0,31), R/B ni naturalidad (ΔE 11,3–11,5).
 * En oblicuo (≥ 45°) sigue 1,45: allí el casco de Necoclí (t27,5) es la tierra clara que no debe subir a crema.
 */
export const CIERRA_PLANTA = 1.6;
export const topeApertura = (inclinacion: number) =>
  CIERRA_PLANTA + (CIERRA_TOPE - CIERRA_PLANTA) * Math.min(1, Math.max(0, (inclinacion - 35) / 10));
/**
 * Curva de luminancia (tabla de 1024) medida sobre las luminancias de la tierra `lums`; devuelve también `gam` (la gamma
 * aplicada) y `tono` (la curva como función). `tope`: gamma máxima (topeGamma); `apertura`: apertura máxima (topeApertura).
 */
export const curvaFoto = (lums: Float32Array, tope = GAMMA_TOPE, apertura = CIERRA_TOPE) => {
  let n = lums.length;
  const orden = lums.slice().sort();
  // Punto negro como mucho a 0,1: en un cuadro muy claro (desierto) el 2 % más oscuro estaba a ~0,3 y todo lo que bajaba
  // de ahí se aplastaba a NEGRO: el pin rojo, las calles y los rótulos (ronda 2 del barrido global, Tamanrasset).
  const lo = Math.min(0.1, orden[Math.floor(n * 0.02)]), hi = orden[Math.floor(n * 0.995)];
  const gan = Math.min(2.6, 0.82 / Math.max(0.05, hi - lo));
  const nivel = (x: number) => Math.max(0, (x - lo) * gan + 0.04 + (x < lo ? 0 : 0));
  let m = 0;
  for (let i = 0; i < n; i += 3) m += nivel(lums[i]);
  m /= Math.ceil(n / 3);
  // Gamma hacia la media 0,33 de la tierra, con tope 1,3 (1,15 hasta el 13-11, de la primera versión, sin medida). Con la
  // orilla cargada el golfo entero es agua y sale de la medida: la tierra de Urabá, estrecha (p5–p95 0,19–0,37) y estirada
  // ×2,3, quedaba en media 0,415 y pedía gamma 1,26; el tope la dejaba en 1,15 y los medios subían de más: el casco de
  // Necoclí (0,34 en la foto) salía a 0,59, más claro que en una foto real del sitio (ortofoto: 0,45–0,47; EOX 0,51), y el
  // juez lo daba como meseta crema (t27,5: 1,67 % → 0,45 %; la ortofoto real de Necoclí con su mediana llevada a 0,60 también
  // tiene < 6 % de oscuros en el 67 % de los bloques: lo que sobraba era exposición, no faltaban oscuros al tejido).
  const gam = Math.min(tope, Math.max(0.6, Math.log(0.33) / Math.log(Math.min(0.9, Math.max(0.08, m)))));
  const S = (y: number) => y + 0.35 * y * (1 - y) * (y - 0.4); // S suave alrededor del gris medio
  // Hombro largo (12-11): desde 0,72 con techo 0,90 los tejados, la arena y los campos claros se apilaban en 0,84–0,86 sin
  // textura (y en 9:16 los campos crema cruzaban el umbral de «sujeto claro» del crítico, ESCALA t33–34). Desde 0,62 y más
  // lento (techo 0,88): 0,9 → 0,79 y 1,1 → 0,84 (antes 0,83 y 0,86), como el rolloff de una película.
  const hombro = (y: number) => (y < 0.62 ? y : 0.62 + 0.26 * (1 - Math.exp(-(y - 0.62) / 0.26)));
  // Sin techo en 1 antes del hombro (12-11): todo lo que pasaba del p99,5 (los tejados y la arena de un pueblo que ocupa
  // más del 0,5 % del cuadro) se aplastaba en el mismo valor y el pueblo salía en una meseta crema sin textura. Hasta 1,4
  // (la S sigue creciente) y el hombro largo lo redondea.
  const base = (x: number) => S(Math.min(1.4, nivel(x)) ** gam);
  // Techo de contraste: si p95−p5 pasara de 0,58, se cierra alrededor de 0,36; por debajo de 0,46 se abre (×1,45 como mucho).
  const c0 = base(orden[Math.floor(n * 0.95)]) - base(orden[Math.floor(n * 0.05)]);
  // Abre hasta 0,5 (0,46 hasta el 13-11): con la tierra sin croma de más ni luces crema del sombreado, Urabá bajaba de 0,43 a
  // 0,40 de contraste (prueba-perfil-luz); el contraste vuelve por la curva global, no por el relieve.
  const cierra = c0 > 0.58 ? 0.58 / c0 : Math.min(apertura, Math.max(1, 0.5 / Math.max(0.05, c0)));
  const tono = (x: number) => hombro(Math.max(0.02, 0.36 + (base(x) - 0.36) * cierra));
  const TT = 1024;
  const curva = new Float32Array(TT);
  for (let i = 0; i < TT; i++) curva[i] = tono(i / (TT - 1));
  return {curva, gam, tono};
};

/**
 * Niveles de cámara de Satélite y Tierra (src/overlay.ts, lutNiveles), sin DOM: la recta salida = entrada·gan + off (0–1)
 * medida sobre las luminancias ORDENADAS de la muestra del cuadro; null si no hace falta.
 *
 * 11-11: lleva p2 y p95 a 0,025 y 0,98 con ganancia ≤ 1,25 (la nieve al sol llega al blanco, como en la foto).
 * 17-11 («la selva sale ×0,5 más oscura que la foto real»): ese p2 → 0,025 es quitar el negro de una escena que no lo tiene.
 * En una escena oscura y plana (selva del Congo: p2 0,15, mediana 0,19 en EOX y Esri) o clara y plana (Sahara de
 * Tamanrasset: p2 ~0,5, mediana 0,6–0,7) movía TODO el cuadro hacia el negro: selva 0,19 → 0,09, Sahara 0,72 → 0,24
 * (barrido global, execution/medir_contraste.py contra execution/referentes_contraste.py). Una cámara expone con una
 * ganancia, no restando la luz de la escena: la recta puede abrir el contraste pero nunca bajar la mediana (el tono medio
 * de la escena real). Con un negro de verdad en cuadro (agua, sombra, Alpes: p2 ≈ 0) hace lo de siempre.
 */
export const NIVELES_GANANCIA = 1.25;
export const rectaNiveles = (lums: ArrayLike<number>): {gan: number; off: number} | null => {
  const n = lums.length;
  if (!n) return null;
  const lo = lums[Math.floor(n * 0.02)], hi = lums[Math.floor(n * 0.95)], med = lums[Math.floor(n * 0.5)];
  const p99 = lums[Math.floor(n * 0.99)];
  let gan = Math.min(NIVELES_GANANCIA, (0.98 - 0.025) / Math.max(0.05, hi - lo));
  if (gan <= 1.01) return null;
  if (0.025 - lo * gan >= med * (1 - gan)) return {gan, off: 0.025 - lo * gan};
  // Pivote en la mediana (la escena no tiene negro que quitar): abre el contraste alrededor de su tono medio sin quemar lo
  // claro (el p99 no pasa de 0,98, o de donde ya estaba: la arena del Sahara a z6 ya llega a 0,99).
  gan = Math.min(gan, (Math.max(p99, 0.98) - med) / Math.max(1e-3, p99 - med));
  if (gan <= 1.01) return null;
  return {gan, off: med * (1 - gan)};
};
/**
 * Cuánta de la compresión de croma de cromaFoto recibe el agua azul (13-11, «mar claro»): esa compresión imita decenas de
 * km de aire entre la cámara y un paisaje lejano (planos oblicuos de AI Telly), pero con la cámara en planta no hay ese
 * aire y el Mediterráneo salía azul pizarra (saturación 0,83 del Sentinel-2 → 0,45; ortofoto IGN de Marsella: 0,69).
 * En planta el agua recibe el 30 % de la compresión y desde 60° de inclinación (la misma rampa que la perspectiva aérea
 * del etalonaje hiperreal) toda. La tierra y la vegetación no cambian.
 */
export const aguaAire = (inclinacion: number) => 0.3 + 0.7 * Math.min(1, Math.max(0, (inclinacion - 15) / 45));
/**
 * Croma alta del agua y los verdes (12-11, brecha medida con AI Telly): sus planos aéreos dan saturación HSV 0,17–0,33 y el
 * reel de Necoclí 0,37–0,61 (el golfo de Urabá a 0,72, azul de tinta, y la selva verde neón vista desde 100 km). Un
 * paisaje visto a través de decenas de km de aire nunca llega a esa pureza. Por encima de saturación 0,3 se comprime
 * hacia el gris de su misma luminancia (×0,5 como mucho desde 0,75; a 0,45 ×0,87, a 0,6 ×0,63). El orden de los canales no cambia
 * (el agua sigue con azul ≥ rojo) y lo que domina el rojo (llamas, pins, arena, tejados) no se toca.
 */
export const cromaFoto = (R: number, G: number, B: number, agua = 1, arena = 0): [number, number, number] => {
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
  if (mx <= 0) return [R, G, B];
  const q = Math.min(1, Math.max(0, ((mx - mn) / mx - 0.3) / 0.45));
  // Agua azul (azul por encima del rojo y de 0,9·verde): solo la parte de la compresión que da el aire (aguaAire).
  const aW = Math.min(1, Math.max(0, (B - Math.max(R, 0.9 * G)) / 8));
  // Entra en rampa según cuánto le saca el verde o el azul al rojo (0–8 niveles): con un corte seco en R = máx(G, B) la
  // CPU y la GPU caían a lados distintos por redondeo (hasta 29 niveles en ocres, prueba-render-rapido f0030).
  const l = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const k = (1 - 0.5 * q * q * (3 - 2 * q) * Math.min(1, Math.max(0, (Math.max(G, B) - R) / 8)) * (1 - (1 - agua) * aW)) * cromaTierra(R, G, B, l, arena);
  const r = l + (R - l) * k, g = l + (G - l) * k;
  const t = OCRE_TIERRA * pesoTierra(R, G, B, l) * Math.max(0, g - r);
  return [r + t, g - 0.297 * t, l + (B - l) * k];
};
/**
 * Tono ocre de la tierra (12-11, 2.ª vuelta): calentar con la película subía la saturación (índice QUEMADO 1,42) y sin ella
 * la tierra quedaba fría (R/B 1,14 < 1,25). AI Telly es más ocre que verde (G/R de la tierra 0,91; el reel 1,0–1,05):
 * en la familia verde-amarilla el rojo sube hacia el verde (el 40 % de la diferencia; con el 80 % Urabá se volvía sabana seca) y el verde baja lo que mantiene la
 * luminancia (−0,297·t). La saturación (máx − mín)/máx casi no cambia y el R/B sube: calor sin croma.
 */
// 13-11, 3.ª vuelta: 0 (era 0,4–0,8). Girar hacia ocre volvía Urabá una sabana parda (G/R de la tierra 1,0–1,05 frente a
// 1,54 del Sentinel-2 real del sitio, scripts/critico/calibracion/tierra-uraba-s2.jpg): el tono se calibra con el satélite del
// mismo lugar, no con los paisajes áridos de AI Telly. El calor de la hora dorada lo pone la película quitando azul.
export const OCRE_TIERRA = 0;
/** Peso de la familia verde-amarilla de la tierra (rojo ≥ azul, verde ≥ 0,78·rojo, luz < 0,85), en rampas. */
// Desde G/R 0,5 (los ocres y pardos de la tierra también: con el corte en 0,78 la tierra ocre seguía a saturación 0,30–0,34)
// y sin las llamas: lo rojo-naranja muy claro y saturado (R > 170 y saturación > 0,4: el penacho, capa 3D en el mismo lienzo).
export const pesoTierra = (R: number, G: number, B: number, l: number) => {
  const mx = Math.max(R, G, B), s = mx > 0 ? (mx - Math.min(R, G, B)) / mx : 0;
  return Math.min(1, Math.max(0, (R - B) / 8)) * Math.min(1, Math.max(0, (G / Math.max(1, R) - 0.5) / 0.15))
    * Math.min(1, Math.max(0, (0.85 - l / 255) / 0.12))
    * (1 - Math.min(1, Math.max(0, (R - 170) / 30)) * Math.min(1, Math.max(0, (s - 0.4) / 0.15)));
};
/**
 * Croma de la tierra (12-11, queja del usuario «está quemado… que siempre se vea cálido, armónico»): la tierra verde y
 * amarilla del reel salía ácida (saturación mediana 0,34–0,40 y croma de los amarillo-verdes 0,13–0,19) frente a los planos
 * aéreos de AI Telly (0,22–0,33 y 0,06–0,10; execution/critico_video.py, QUEMADO). Por encima de saturación 0,16 se
 * comprime ×0,45 (0,38 → 0,26; 0,5 → 0,31): el verde sigue verde, no gris. Solo en la tierra (pesoTierra: rojo ≥ azul,
 * verde ≥ 0,5·rojo, sin las llamas ni las luces ≥ 0,85). Todo en rampas: la CPU y la GPU (FRAG_FOTO y src/compositor-gl.ts)
 * caen al mismo lado aunque redondeen distinto. Devuelve el factor sobre la croma (C − l).
 *
 * `arena` (0–1, 22-12, encargo sahara-croma): la parte del píxel que es arena desnuda de una escena de desierto (desiertoFoto ×
 * arenaDesnuda del color de entrada); esa parte sale de la compresión. Calibrada con los amarillo-verdes de Urabá frente a AI
 * Telly, caía también sobre el ocre del Sahara: en el hiperreal de Tamanrasset la saturación de la arena bajaba de 0,30 a 0,24
 * a z14 (Esri 0,34) y de 0,36 a 0,26 a z17 (Bing 0,47–0,50; emulación de etalonarFotoRGBA sobre el fotograma real sin etalonaje).
 */
export const cromaTierra = (R: number, G: number, B: number, l: number, arena = 0) => {
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
  const s = mx > 0 ? (mx - mn) / mx : 0;
  if (s <= 0.16) return 1;
  return 1 - pesoTierra(R, G, B, l) * (1 - arena) * (1 - (0.16 + (s - 0.16) * 0.45) / s);
};

/**
 * Escena de desierto del etalonaje de foto (22-12, encargo sahara-croma): la parte de la tierra de la muestra (192×108 del
 * cuadro ANTES del etalonaje, la del 55 % de abajo sin el agua oscura, como la de la película) que es arena desnuda, por
 * desiertoDe (src/lente-mapa.ts). Se mide antes de la curva: en el hiperreal de Tamanrasset a z14 la curva hunde el casco
 * (luz 0,46 → 0,29) y, ya etalonado, solo el 53 % de la muestra pasa por arena; la foto que entra es arena en el 93 %.
 * Con menos de un 15 % de tierra en la muestra, 0.
 */
export const desiertoFoto = (md: ArrayLike<number>, MW: number, MH: number) => {
  const {fArena, n} = arenaDeMuestra(md, MW, MH);
  return n >= 0.15 * 0.55 * MW * MH ? desiertoDe(fArena) : 0;
};
/** Parámetros del etalonaje de foto sobre la muestra RGBA `md` (MW×MH) con la calidez del sol y la inclinación de la cámara. */
export const parametrosMuestraFoto = (md: ArrayLike<number>, MW: number, MH: number, calidez: number, inclinacion = 60) => {
  const {lums, sr, sb} = medidaFoto(md, MW * MH);
  const k = calidez;
  const [gR, gB] = balanceBlanco(sr, sb, k); // src/balance-blanco.ts: nunca enfría una escena cálida
  const {curva} = curvaFoto(lums, topeGamma(inclinacion), topeApertura(inclinacion));
  // Luces de la tarde: más quitando azul que sumando rojo (13-11, 3.ª vuelta: con +10 % de rojo la selva de Urabá perdía
  // su verde frente al Sentinel-2 del sitio, G/R 1,0 frente a 1,54).
  const luz = [0.025 + 0.025 * k, 0.008 * k, -(0.045 + 0.055 * k)];
  return {curva, fR: gR / 255, fB: gB / 255, luz, aguaAire: aguaAire(inclinacion), desierto: desiertoFoto(md, MW, MH)};
};
export type ParametrosFoto = ReturnType<typeof parametrosMuestraFoto>;
/**
 * Etalonaje de foto por píxel (la ruta de CPU de etalonajeFoto de src/overlay.ts; misma cuenta que FRAG_FOTO y que la etapa
 * «foto» de src/compositor-gl.ts) sobre el RGBA `d` (w×h), en su sitio. Sin DOM: la prueba de node lo aplica a un fotograma real.
 */
export const etalonarFotoRGBA = (d: Uint8ClampedArray, w: number, h: number, p: ParametrosFoto) => {
  const {curva, fR, fB, luz, aguaAire: aA, desierto} = p;
  const TT = curva.length;
  const sombra = [-0.03, -0.005, 0.04];
  // Suavizado 3×3 de la textura solo donde es agua (copia del original para leer vecinos).
  const src = new Uint8ClampedArray(d);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let r0 = src[i], g0 = src[i + 1], b0 = src[i + 2];
      const L0 = (0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0) / 255;
      // Rojo de señal (pins, flechas, marcas: R > 2,2·G y > 2,2·B) no es terreno: sin curva ni viraje (el pin salía negro
      // sobre el desierto, cuyo punto negro estaba alto).
      if (r0 > 140 && r0 > 2.2 * g0 && r0 > 2.2 * b0) continue;
      // Agua: oscura (< 0,36; 0,32 hasta el 13-11: con la foto menos recortada el agua de Urabá pasaba del umbral, recibía
      // la curva entera y salía con 1,37× el detalle fino de la base), azul ≥ rojo y azul ≥ 0,9·verde (la selva < 0,8·verde).
      const agua = Math.max(L0 < 0.36 && b0 >= r0 && b0 >= 0.9 * g0 ? Math.min(1, (0.36 - L0) / 0.08) * Math.min(1, (b0 - 0.9 * g0 + 2) / 6) : 0, aguaSomera(r0, g0, b0, L0));
      if (agua > 0 && x > 0 && y > 0 && x < w - 1 && y < h - 1) {
        let sr2 = 0, sg2 = 0, sb2 = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const j = i + (dy * w + dx) * 4;
          sr2 += src[j]; sg2 += src[j + 1]; sb2 += src[j + 2];
        }
        r0 += (sr2 / 9 - r0) * agua; g0 += (sg2 / 9 - g0) * agua; b0 += (sb2 / 9 - b0) * agua;
      }
      // Arena: EOX 2016 da el Sahara crema-amarillo (G/R 0,96 medido en Tamanrasset z6; un desierto real visto desde el
      // aire va de 0,80 a 0,88: ocre). En píxeles claros y cálidos de la familia amarilla (R ≥ G, R > 1,25·B) el verde baja
      // hacia 0,87·R; la vegetación (G > R), el agua y los grises no se tocan (barrido global 11-11).
      // Pesos suaves (con umbrales duros salían motas verdes donde G apenas pasaba de R): familia amarilla hasta G/R 1,02 (1,12 hasta el 13-11: también
      // ocreaba los potreros verde-amarillos de Urabá al sol de la tarde; la arena del Sahara está en 0,96),
      // cálido desde R/B 1,15, claro desde L 0,3.
      const gr = g0 / Math.max(1, r0), rb = r0 / Math.max(1, b0);
      const wa = Math.min(1, Math.max(0, (1.02 - gr) / 0.1)) * Math.min(1, Math.max(0, (rb - 1.15) / 0.2)) * Math.min(1, Math.max(0, (L0 - 0.3) / 0.15));
      if (wa > 0 && g0 > 0.87 * r0) g0 -= (g0 - 0.87 * r0) * wa * 0.75;
      // El viraje de la hora dorada no tiñe el agua (13-11, relevo de la órbita): con las ganancias enteras el Caribe hondo
      // (Sentinel-2 R/B 0,29–0,40, execution/preparar_agua_color.py) salía a 0,61, «agua turbia casi negra» del crítico a
      // z7,6. Como la película (lN), el agua conserva su color medido; su calor lo pone el reflejo del sol en agua-viva.
      const r = r0 * (fR + (1 / 255 - fR) * agua), g = g0 / 255, b = b0 * (fB + (1 / 255 - fB) * agua);
      const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      let L2 = curva[Math.min(TT - 1, Math.round(L * (TT - 1)))];
      // En el agua, casi sin cambio (7 % de la curva; 15 % hasta el 13-11: con la foto menos recortada, raster-contrast 0,18, la
      // curva abría más y el agua de Urabá salía con 1,37× el detalle fino de la base, prueba-perfil-luz ≤ 1,3).
      L2 = L2 + (L - L2) * 0.93 * agua;
      const kk = L > 1e-4 ? L2 / L : 0;
      // Calor de las luces hasta 0,82 (antes se apagaba en 0,74): con el mar de agua viva (azul petróleo y cabrilleo, 12-11)
      // las luces de Urabá quedaban en R/B 1,13 (perfil ≥ 1,15; referente de hora dorada 1,25–1,6). Por encima de 0,82
      // (el 1 % más claro: arena, tejados) sigue sin viraje, así no vira a amarillo.
      const wl = L2 > 0.35 ? Math.min(1, (L2 - 0.35) / 0.15) * Math.max(0, Math.min(1, (0.82 - L2) / 0.2)) : 0;
      // Luces altas (arena, tejados): un 35 % hacia el neutro, que no viren a amarillo.
      // Protección de tonos cálidos: la arena y la roca rojiza (R > 1,25·B) solo un 8 %: al 35 % el Sahara salía oliva.
      const calido = r0 > 1.25 * b0 + 4;
      const neu = L2 > 0.55 ? Math.min(1, (L2 - 0.55) / 0.15) * (calido ? 0.08 : 0.35) : 0;
      const ws = L2 < 0.3 ? (0.3 - L2) / 0.3 : 0;
      const t = 255 * L2;
      const R0 = r * kk * 255, G0 = g * kk * 255, B0 = b * kk * 255;
      const R = R0 + (t - R0) * neu + t * (luz[0] * wl + sombra[0] * ws);
      const G = G0 + (t - G0) * neu + t * (luz[1] * wl + sombra[1] * ws);
      const B = B0 + (t - B0) * neu + t * (luz[2] * wl + sombra[2] * ws);
      // Arena desnuda de un desierto (22-12): fuera de la compresión de la tierra, por su color de ENTRADA (ver desiertoFoto).
      const [Rc, Gc, Bc] = cromaFoto(R, G, B, aA, desierto > 0 ? desierto * arenaDesnuda(src[i], src[i + 1], src[i + 2]) : 0);
      d[i] = Rc > 232 ? 232 : Rc; d[i + 1] = Gc > 232 ? 232 : Gc; d[i + 2] = Bc > 232 ? 232 : Bc;
    }
  }
};
