// Contraste de un punto de memoria con su referencia WGS84 (OSM/Wikidata, ver extraer.mjs) y detección de GCJ-02.
//
// Reglas (deterministas; las aplica generar-catalogo.mjs y quedan en docs/diagnosticos/coordenadas-ciudades.md):
//   · Referencia: el centroide del elemento de OSM (edificio antes que parcela o recinto; el más pequeño); si no hay
//     OSM, la P625 de Wikidata. Si OSM y Wikidata existen y se separan más de 150 m, la referencia es dudosa: no se toca
//     el punto (estado «referencia-dudosa»).
//   · `inc` es la incertidumbre ORIGINAL del dato (no el suelo de 800 m que se pone en China a los puntos sin verificar).
//   · China continental (solo país CHN; no Hong Kong, Macao ni Taiwán): si el punto está mucho más cerca de la
//     referencia pasada a GCJ-02 que de la propia referencia (d_gcj < 0,4 · d_wgs y d_gcj < 150 m, con d_wgs > 150 m),
//     es el patrón GCJ-02 → se convierte con la inversa iterativa (gcj02.mjs). La conversión NO se aplica a ciegas:
//     sin referencia o sin ese patrón, el punto se queda como está.
//   · Tras convertir de GCJ-02, la incertidumbre es max(30 m, distancia residual a la referencia + 25 m).
//   · Si el punto cae dentro de su incertidumbre de la referencia, o dentro del recinto de referencia (medio lado del
//     elemento de OSM: un palacio, un parque), es «confirmado» y no se mueve; la incertidumbre baja a max(30 m,
//     distancia + 25 m), sin subir nunca.
//   · Si cae fuera (y no es GCJ-02): el dato de memoria está mal → se sustituye por la referencia («sustituido»), con
//     incertidumbre max(30 m, min(medio lado del elemento, 100 m)).
import {gcjAWgs, metros, wgsAGcj} from '../gcj02.mjs';

export const UMBRAL_OSM_WIKIDATA = 150;

/** Punto de referencia de un elemento de wgs84.json. */
export const puntoReferencia = (el) => {
  const osm = [...(el.osm ?? [])].sort((a, b) => Number(/building/.test(b.tipo)) - Number(/building/.test(a.tipo)) ||
    (a.area_m2 ?? 0) - (b.area_m2 ?? 0));
  const o = osm[0];
  const ref = o ? {en: o.en, fuente: `OSM ${o.id}`, medio_lado_m: o.area_m2 ? Math.round(Math.sqrt(o.area_m2) / 2) : 0}
    : el.wikidata ? {en: el.wikidata, fuente: 'Wikidata P625', medio_lado_m: 0} : null;
  if (!ref) return null;
  ref.osm_wikidata_m = o && el.wikidata ? Math.round(metros(o.en, el.wikidata)) : null;
  return ref;
};

const r6 = (p) => [+p[0].toFixed(6), +p[1].toFixed(6)];

/**
 * Decide qué hacer con un punto. `china`: país CHN (China continental). Devuelve {estado, en, inc_m, d_antes, d_despues,
 * d_gcj?, evidencia}.
 */
export const contrastar = (en, inc, ref, {china = false} = {}) => {
  const dW = metros(en, ref.en);
  const base = {antes: en, inc_antes: inc, d_antes: Math.round(dW), referencia: ref.en, fuente: ref.fuente};
  if (ref.osm_wikidata_m != null && ref.osm_wikidata_m > UMBRAL_OSM_WIKIDATA) {
    return {...base, estado: 'referencia-dudosa', en, inc_m: inc, d_despues: Math.round(dW),
      evidencia: `OSM y Wikidata se separan ${ref.osm_wikidata_m} m: no se toca`};
  }
  const medio = ref.medio_lado_m ?? 0;
  if (china) {
    const dG = metros(en, wgsAGcj(ref.en));
    if (dW > 150 && dG < 150 && dG < 0.4 * dW) {
      const w = r6(gcjAWgs(en));
      const dD = metros(w, ref.en);
      return {...base, estado: 'gcj02', en: w, d_gcj: Math.round(dG), d_despues: Math.round(dD),
        inc_m: Math.max(30, Math.round(dD + 25)),
        evidencia: `a ${Math.round(dW)} m de la referencia y a ${Math.round(dG)} m de la referencia pasada a GCJ-02: patrón GCJ-02`};
    }
  }
  if (dW <= Math.max(inc, medio)) {
    return {...base, estado: 'confirmado', en, d_despues: Math.round(dW), inc_m: Math.min(inc, Math.max(30, Math.round(dW + 25))),
      evidencia: `a ${Math.round(dW)} m de la referencia (incertidumbre ${inc} m` + (medio > inc ? `; recinto de ±${medio} m)` : ')')};
  }
  return {...base, estado: 'sustituido', en: r6(ref.en), d_despues: 0, inc_m: Math.max(30, Math.min(medio, 100)),
    evidencia: `a ${Math.round(dW)} m de la referencia, fuera de su incertidumbre (${inc} m)` +
      (china ? '; no sigue el patrón GCJ-02' : '')};
};
