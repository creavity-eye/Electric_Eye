// Ritmo de montaje (directives/estilo-cine-realista.md, regla 11; referente us-space-force: mediana de plano 4 s,
// p25–p75 3–9 s). Mide la duración de cada plano de la cámara del proyecto y el hueco más largo sin evento dentro de
// cada uno (un evento = un elemento que entra: rótulo, título, cifra, pieza, ataque…). Lo usan el juez de reels
// (scripts/juez-reel.mjs) y la prueba scripts/prueba-cine-graficos.mjs. Configurable: maxSinEvento y mediana.

/** Umbrales por defecto: un plano no pasa de 9 s sin que entre nada; la mediana de plano cae en 3–5 s. */
export const RITMO = {maxSinEvento: 9, mediana: [3, 5]};

const r2 = (v) => Math.round(v * 100) / 100;

/** Instantes de evento de un proyecto: la entrada de cada elemento visible (después del arranque). */
export const eventosDe = (p) => [...new Set((p.elementos ?? []).filter((e) => !e.oculto && Number.isFinite(e.desde))
  .map((e) => r2(e.desde)))].sort((a, b) => a - b);

/** Mediana de una lista de números. */
export const mediana = (xs) => {
  const v = [...xs].sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

/**
 * planos: [{t0, dur}] (en orden); eventos: segundos. Devuelve la mediana, cada plano con su hueco más largo sin evento
 * (contando el inicio y el final del plano como bordes; un corte ya es un cambio visual) y los avisos en ES y EN.
 */
export const medirRitmo = (planos, eventos, opc = {}) => {
  const max = opc.maxSinEvento ?? RITMO.maxSinEvento;
  const [mMin, mMax] = opc.mediana ?? RITMO.mediana;
  const filas = planos.map((pl) => {
    const t1 = pl.t0 + pl.dur;
    const dentro = eventos.filter((t) => t > pl.t0 + 0.05 && t < t1 - 0.05);
    const marcas = [pl.t0, ...dentro, t1];
    let hueco = 0, desde = pl.t0;
    for (let i = 1; i < marcas.length; i++) if (marcas[i] - marcas[i - 1] > hueco) [hueco, desde] = [marcas[i] - marcas[i - 1], marcas[i - 1]];
    return {t0: r2(pl.t0), dur: r2(pl.dur), eventos: dentro.length, hueco: r2(hueco), hueco_desde: r2(desde)};
  });
  const med = mediana(filas.map((f) => f.dur));
  const avisos = [];
  for (const f of filas) {
    if (f.hueco > max) avisos.push({t: f.hueco_desde, es: `Plano en ${f.t0} s (${f.dur} s): ${f.hueco} s sin evento desde ${f.hueco_desde} s (máx. ${max} s): corta o mete un rótulo, una cifra o una pieza.`,
      en: `Shot at ${f.t0} s (${f.dur} s): ${f.hueco} s with no event from ${f.hueco_desde} s (max ${max} s): cut, or bring in a label, a figure or a piece.`});
  }
  if (med != null && (med < mMin || med > mMax)) {
    avisos.push({t: null, es: `Mediana de plano ${r2(med)} s, fuera del objetivo ${mMin}–${mMax} s.`,
      en: `Median shot length ${r2(med)} s, outside the ${mMin}–${mMax} s target.`});
  }
  return {mediana: med == null ? null : r2(med), maxSinEvento: max, objetivo: [mMin, mMax], planos: filas, avisos};
};
