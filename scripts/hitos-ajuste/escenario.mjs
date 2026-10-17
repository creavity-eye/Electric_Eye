// Escenario sintético del auto-ajuste de hitos (src/hitos-ajuste.ts), común a la prueba en Node (prueba.mjs) y al banco
// en el navegador (index.html + main.ts). Imita el Pudong de Shanghái con el MISMO esquema que OpenMapTiles: capa `poi`
// (name, name_en, name:latin, class, subclass) y capa `building` (render_height). Distancias en metros sobre un marco
// local alrededor del punto de catálogo de la Perla Oriental.
export const ORIGEN = [121.4900, 31.2380];
const KM_LON = 111320 * Math.cos((ORIGEN[1] * Math.PI) / 180);
const KM_LAT = 110540;
/** Punto a (este, norte) metros de un punto. */
export const desplazar = (p, este, norte) => [+(p[0] + este / KM_LON).toFixed(7), +(p[1] + norte / KM_LAT).toFixed(7)];

// Hitos (formato Ajustable de src/hitos-ajuste.ts; los nombres los completa la prueba con los alias del módulo).
export const HITO_PERLA = {id: 'banco:perla-oriente', modelo: 'perla-oriente', nombre: 'Torre Perla Oriental', base: ORIGEN, inc_m: 800,
  altura_m: 468};
// Otro hito con los mismos nombres, a 5 km del único poi homónimo: no debe moverse.
export const HITO_LEJOS = {id: 'banco:perla-lejos', modelo: 'perla-oriente', nombre: 'Torre Perla Oriental (copia)',
  base: desplazar(ORIGEN, 9000, 9000), inc_m: 800};
// Un hito sin poi alrededor (y sin edificio de su altura): no debe moverse.
export const HITO_SIN_POI = {id: 'banco:jin-mao', modelo: 'jin-mao', nombre: 'Torre Jin Mao', base: desplazar(ORIGEN, -3000, -2500),
  inc_m: 800, altura_m: 421};
// Un rascacielos sin poi pero con su huella de 632 m a 300 m: se ajusta por el edificio.
export const HITO_EDIFICIO = {id: 'banco:shanghai-tower', modelo: 'shanghai-tower', nombre: 'Torre de Shanghái',
  base: desplazar(ORIGEN, 3000, -3000), inc_m: 800, altura_m: 632};

export const POI_PERLA = desplazar(ORIGEN, 400, 300); // 500 m
export const POI_HOMONIMO = desplazar(HITO_LEJOS.base, 3000, 4000); // 5 km del hito «lejos»
export const EDIFICIO_ALTO = desplazar(HITO_EDIFICIO.base, -180, 240); // 300 m

const punto = (en, props) => ({type: 'Feature', properties: props, geometry: {type: 'Point', coordinates: en}});
const cuadro = (c, lado, props) => {
  const h = lado / 2;
  const a = desplazar(c, -h, -h);
  const b = desplazar(c, h, h);
  return {type: 'Feature', properties: props, geometry: {type: 'Polygon',
    coordinates: [[[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]], [a[0], a[1]]]]}};
};

export const CAPAS = {
  poi: [
    punto(POI_PERLA, {name: '东方明珠', name_en: 'Oriental Pearl Tower', 'name:latin': 'Dongfang Mingzhu', class: 'attraction',
      subclass: 'attraction', rank: 1}),
    punto(POI_HOMONIMO, {name: '东方明珠', name_en: 'Oriental Pearl', class: 'lodging', subclass: 'hotel', rank: 20}),
    // Ruido: otros poi cerca de los hitos, con nombres que no son los suyos.
    punto(desplazar(ORIGEN, -150, 80), {name: '上海科技馆', name_en: 'Shanghai Science and Technology Museum', class: 'museum', subclass: 'museum', rank: 5}),
    punto(desplazar(HITO_SIN_POI.base, 120, 60), {name: '世纪公园', name_en: 'Century Park', class: 'park', subclass: 'park', rank: 6}),
    punto(desplazar(HITO_SIN_POI.base, -200, -90), {name: '便利店', name_en: 'Convenience store', class: 'shop', subclass: 'convenience', rank: 30}),
  ],
  building: [
    cuadro(desplazar(POI_PERLA, 0, 0), 50, {render_height: 468, render_min_height: 0}),
    cuadro(desplazar(ORIGEN, 120, -100), 40, {render_height: 90, render_min_height: 0}),
    cuadro(desplazar(HITO_SIN_POI.base, 80, 80), 40, {render_height: 120, render_min_height: 0}),
    cuadro(EDIFICIO_ALTO, 60, {render_height: 632, render_min_height: 0}),
    cuadro(desplazar(HITO_EDIFICIO.base, 200, 50), 40, {render_height: 180, render_min_height: 0}),
  ],
};
