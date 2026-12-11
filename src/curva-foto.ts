// Medida y curva de luminancia del etalonaje de foto (src/overlay.ts, parametrosFoto), sin DOM: así la prueba de node
// (scripts/prueba-curva-foto.mjs) usa EXACTAMENTE el mismo cálculo sobre la muestra real de un fotograma.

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
