// Texturas del terreno según la cobertura real del suelo (ESA WorldCover 10 m, CC BY 4.0) en todos los estilos
// (docs/noche/tareas/mapas-nivel.md, agente A). El servidor pinta la tesela (servidor/cobertura-teselas.mjs); aquí solo se
// decide, por estilo, cuánto se nota y se inserta la capa justo encima del suelo del estilo (debajo del relieve, el mar,
// las fronteras y los rótulos). Gancho para los agentes de relieve/luz y mar: la capa se llama `cobertura-suelo` y se
// inserta tras la última capa de suelo (ANCLAS); lo que vaya encima (sombreado, agua, bruma) no necesita saber de ella.
import type {ExpressionSpecification, LayerSpecification, SourceSpecification} from 'maplibre-gl';
import type {EstiloId, OpcionesEstilo} from './proyecto';
import {solMapa} from './sol-mapa';

export const FUENTE_COBERTURA = 'cobertura-suelo';
export const ATRIBUCION_COBERTURA = '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium (CC BY 4.0)';
export const ATRIBUCION_TEXTURAS = 'Texturas aéreas CC0: Poly Haven';

/**
 * Por estilo: modo `g` (gráfico: paleta por clase mezclada con la tierra del estilo, fuerza k, patrón p) o `f` (foto:
 * solo grano de texturas aéreas CC0 donde la foto se queda blanda, z ≥ 13). `op`: opacidad de la capa; `desde`: zoom en
 * que entra (en los planos de continente manda el estilo; la cobertura aparece al bajar a región).
 */
type Ajuste = {modo: 'g'; k: number; p: number; op: number; desde: number; pal?: 'atlas' | 'calles' | 'positron'; opRegion?: number; tras?: string[];
  grano?: number; granoGris?: number} | {modo: 'f'; g: number; op: number; desde: number};
/**
 * Opacidad del GRANO de las texturas aéreas a escala de calle (z ≥ 14) en los estilos gráficos: entero (0,9) en los de tinta
 * media (atlas, documental…). Los claros lo llevan más suave, en su registro (16-11, barrido de los 16 estilos, selva del
 * Congo): a 0,9 «minimal» pasaba de un papel casi blanco a z10 (luz 0,86, saturación 0,07) a un grano de selva oscuro a z14
 * (0,63 · 0,13), otro estilo; Positron real del mismo sitio va de 0,94 a 0,87 de luz con saturación ≤ 0,02 a todos los zooms.
 */
const GRANO_GRAFICO = 0.9;
// granoGris: desaturación del grano (raster-saturation) en los estilos grises: en «minimal» las copas al sol (verde amarillento)
// volvían verde la selva a z14–17 (saturación 0,023 a z10 → 0,064) en un estilo gris de z6 a z10.
export const AJUSTES_COBERTURA: Partial<Record<EstiloId, Ajuste>> = {
  atlas: {modo: 'g', k: 0.55, p: 0.6, op: 0.8, desde: 8, pal: 'atlas'},
  // k 0,75 (16-11; 0,45 → 0,65 el 15-11): con 0,65 el casco de Nueva York a z10 quedaba en el umbral (detalle 6,49–6,56 según la
  // pasada; la puerta falló con 6,49); con 0,75, 6,76, y la selva, Marsella y Cusco siguen igual (11,1 · 9,9 · 26,7).
  documental: {modo: 'g', k: 0.75, p: 0.8, op: 0.85, desde: 7, pal: 'atlas'},
  geopolitico: {modo: 'g', k: 0.55, p: 0.6, op: 0.85, desde: 7, pal: 'atlas'},
  realista: {modo: 'g', k: 0.5, p: 0.5, op: 0.6, desde: 7},
  videojuego: {modo: 'g', k: 0.75, p: 0.9, op: 0.75, desde: 7},
  // Minimal en los grises de positron (16-11): con la paleta del atlas a k 0,35 su selva salía verde a z10–17 (saturación 0,07–0,10)
  // y a z6 es gris; Positron real del mismo sitio, ≤ 0,02 a todos los zooms.
  minimal: {modo: 'g', k: 1, p: 0.3, op: 1, desde: 8, pal: 'positron', grano: 0.25, granoGris: -0.85},
  // Calles (liberty, 16-11): sin cobertura, la selva del Congo a z10–17 eran los polígonos de bosque de OSM (con huecos de
  // borde recto) y el relieve ampliado; con la clase de 10 m de WorldCover en los colores del propio liberty (pal calles, k 1)
  // el registro del estilo no cambia y la selva tiene sus claros, ríos y pueblos a su escala.
  calles: {modo: 'g', k: 1, p: 0.3, op: 1, desde: 8, pal: 'calles', grano: 0.45},
  noche: {modo: 'g', k: 0.16, p: 0.6, op: 0.8, desde: 7},
  // Luces y noche dramática (15-11): de cerca, el mismo suelo de clases y grano que la noche; de lejos manda la luna
  // (src/luces-noche.ts: foto real del suelo en gris), así que entra a escala de barrio.
  luces: {modo: 'g', k: 0.16, p: 0.6, op: 0.8, desde: 12.5},
  'noche-dramatica': {modo: 'g', k: 0.16, p: 0.6, op: 0.8, desde: 12.5},
  // A escala de región (z8,5 → 10) sube a 1 (15-11): la imagen Natural Earth II llega a z6 y a z10 sus aguas eran
  // manchas celestes blandas ×16 (bahía de Nueva York, Marsella); la cobertura trae el agua y el suelo de 10 m.
  // Encima de su mar de tintas (tras: si no, la costa de Natural Earth tapaba la orilla de 10 m también sin plano de ciudad).
  hipsometrico: {modo: 'g', k: 0.5, p: 0.6, op: 0.3, desde: 7, pal: 'atlas', opRegion: 1, tras: ['mar-terrazas']},
  grabado: {modo: 'g', k: 0.12, p: 1, op: 0.9, desde: 7},
  coberturas: {modo: 'g', k: 1, p: 0.5, op: 1, desde: 6},
  // Opacidad 0,45 (crítico 11-11, captura a z17): a 1 el mosaico de clases de 10 m se veía en manchas «tipo Minecraft».
  hiperreal: {modo: 'f', g: 1, op: 0.45, desde: 13}, // g 0,8: a z17 la arena y el prado salían borrosos (borrón del detector)
  // Satélite y Tierra con el grano entero (17-11): con 0,45 la foto EOX de 10 m ampliada ×2–×16 seguía siendo un borrón a
  // z14–17 (Járkov, emulado e inclinado 45°: nitidez 0,9–4,5; con 1 y el suelo de foto aérea en el cultivo, 12,3 y 9,7
  // frente a 13,4 y 8,7 de la foto real de Esri). Con imagen de alta resolución configurada, esta la tapa desde z15,6.
  satelite: {modo: 'f', g: 1, op: 1, desde: 13},
  tierra: {modo: 'f', g: 1, op: 1, desde: 13},
};

/** Nivel más fino de las teselas de la cobertura de foto (y del grano de los gráficos): el que pide una vista a z17. */
export const MAXZOOM_FOTO = 18;

/** Capas de suelo tras las que se inserta la cobertura (la última que exista). */
// «calles-suelo-margen»: el suelo de «calles» (sueloRecortado de su fondo, src/estilos.ts); encima, sus usos y cubiertas de OSM.
const ANCLAS = ['tierra', 'tierra-politica', 'altitud', 'altitud-detalle', 'suelo-real', 'imagen', 'imagen-detalle', 'satelite',
  'calles-suelo-margen'];

const hex6 = (c: string) => {
  const m = /^#([0-9a-f]{6})$/i.exec(c.trim());
  if (m) return m[1].toLowerCase();
  const r = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/i.exec(c.trim());
  return r ? r.slice(1, 4).map((v) => Number(v).toString(16).padStart(2, '0')).join('') : 'eee4cd';
};

/** Color de someras: el mar del estilo aclarado hacia el turquesa de un bajo arenoso (≈ 35 %). */
export const someras = (mar: string) => {
  const m = hex6(mar), t = [0x8e, 0xd3, 0xc7];
  return [0, 2, 4].map((i, q) => Math.round(parseInt(m.slice(i, i + 2), 16) * 0.65 + t[q] * 0.35).toString(16).padStart(2, '0')).join('');
};

/** Activa la cobertura del suelo en el estilo (salvo `texturasSuelo: false`). Modifica `capas` y `fuentes`. */
export const integrarCobertura = (capas: LayerSpecification[], fuentes: Record<string, SourceSpecification>, id: EstiloId,
  o: Partial<OpcionesEstilo>, tierra: string, abs: (ruta: string) => string, agua?: string, marCerca?: string) => {
  const a = AJUSTES_COBERTURA[id];
  if (!a || (o as {texturasSuelo?: boolean}).texturasSuelo === false) return;
  let i = -1;
  capas.forEach((c, j) => { if (ANCLAS.includes(c.id) || (a.modo === 'g' && a.tras?.includes(c.id))) i = j; });
  if (i < 0) return;
  // a=: color de someras del estilo: la orilla de WorldCover (10 m) tapa el error de la costa de Natural Earth (franja beige
  // de bordes rectos, crítico 11-11) y da aguas someras con espuma (servidor/cobertura-teselas.mjs, pintarOrilla).
  const q = a.modo === 'g' ? `b=${hex6(tierra)}&k=${a.k}&p=${a.p}${a.pal ? `&pal=${a.pal}` : ''}${agua ? `&a=${someras(agua)}` : ''}${agua && marCerca ? `&m=${hex6(marCerca)}` : ''}` : `g=${a.g}&s=${(() => { const s = solMapa(o as OpcionesEstilo); return `${Math.round(s.azimut)},${Math.round(s.elevacion)}`; })()}`;
  fuentes[FUENTE_COBERTURA] = {type: 'raster', tiles: [abs(`cobertura/${a.modo}/`) + `{z}/{x}/{y}.png?${q}`], tileSize: 256,
    // Gráficos hasta z17 como la foto: sobreescalada desde z15, la trama de cada clase se estiraba 4× y a z17 el suelo
    // salía de un solo color (barrido global 11-11, Komodo y Járkov en atlas).
    // Foto: teselas desde z12 aunque la capa entre a z13 (su opacidad va con el zoom de la CÁMARA): en un plano oblicuo
    // (reel Necoclí → ISS, t0–4, zoom 16,5 e inclinación 78°) lo lejano se pide a z12 y sin tesela el casco del fondo
    // quedaba en la foto de 10 m, una franja crema (13-11). El tejido urbano empieza en z12 (servidor/pueblo-teselas.mjs).
    // Foto hasta z18 (17-11, barrido Járkov z17 en satélite y Tierra: borrón 5,85 / 5,89): MapLibre pide teselas de 256 px
    // un nivel por encima del zoom de la vista y, con tope 17, el grano de foto de un plano a z17 salía ampliado ×2 (lo mismo
    // que ya se arregló el 14-11 para el grano de los estilos gráficos, cobertura-grano). La emulación que decía 15,0 medía
    // el doble de suelo por píxel que el navegador (scripts/prueba-suelo-foto-nitido.mjs, ahora en su geometría).
    minzoom: a.modo === 'f' ? Math.min(12, Math.floor(a.desde)) : Math.floor(a.desde), maxzoom: a.modo === 'f' ? MAXZOOM_FOTO : 17,
    attribution: a.modo === 'g' ? ATRIBUCION_COBERTURA : `${ATRIBUCION_COBERTURA} · ${ATRIBUCION_TEXTURAS}`};
  const opMax = (o as {coberturaOpacidad?: number}).coberturaOpacidad ?? a.op;
  capas.splice(i + 1, 0, {id: 'cobertura-suelo', type: 'raster', source: FUENTE_COBERTURA, minzoom: a.desde - 0.2, paint: {
    // Gráficos a escala de calle (z ≥ 16): la clase de 10 m cede ante la tierra del estilo (×0,7 a z19), como un plano
    // impreso; las teselas ya llegan fundidas y sin rejilla (servidor/cobertura-teselas.mjs, crítico 12-11 Boca Chica).
    'raster-opacity': (a.modo === 'g'
      ? (a.opRegion && (o as {coberturaOpacidad?: number}).coberturaOpacidad == null
        ? ['interpolate', ['linear'], ['zoom'], a.desde - 0.2, 0, a.desde + 1.3, opMax, 8.5, opMax, 10, a.opRegion, 16, a.opRegion, 19, a.opRegion * 0.7]
        : ['interpolate', ['linear'], ['zoom'], a.desde - 0.2, 0, a.desde + 1.3, opMax, 16, opMax, 19, opMax * 0.7])
      : ['interpolate', ['linear'], ['zoom'], a.desde - 0.2, 0, a.desde + 0.5, opMax]) as unknown as ExpressionSpecification,
    'raster-fade-duration': 0, 'raster-resampling': 'linear'}});
  // Estilos gráficos a escala de calle: encima de la paleta, el GRANO de las texturas aéreas reales (el mismo de los
  // estilos foto, isótropo): sin él una isla de bosque o un campo a z15–17 era una lámina lisa aunque llevase trama
  // (barrido global 11-11, Komodo y Marsella en atlas, nitidez < 3).
  if (a.modo === 'g') {
    // Hasta z18 (14-11, barrido global completo): MapLibre pide teselas de 256 px un nivel por encima del zoom de la vista
    // y con tope 17 el grano de un plano a z17 salía ampliado ×2, una mancha blanda entre manzanas y calles nítidas
    // (filo de los bordes 0,61 frente a 0,75–0,88 de un plano impreso real; el servidor pinta el grano en metros).
    fuentes[`${FUENTE_COBERTURA}-grano`] = {type: 'raster', tiles: [abs('cobertura/f/') + '{z}/{x}/{y}.png?g=2.2&gr=1'], tileSize: 256,
      minzoom: 13, maxzoom: MAXZOOM_FOTO, attribution: `${ATRIBUCION_COBERTURA} · ${ATRIBUCION_TEXTURAS}`};
    capas.splice(i + 2, 0, {id: 'cobertura-grano', type: 'raster', source: `${FUENTE_COBERTURA}-grano`, minzoom: 13, paint: {
      // Entero ya a z14 (14-11, barrido global completo, Járkov atlas z14: a 0,3 de opacidad el campo era una lámina blanda
      // con la nitidez del detalle en 2–3,5; las teselas del grano a esa escala son de 3 m por píxel, su resolución).
      'raster-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, a.grano ?? GRANO_GRAFICO] as unknown as ExpressionSpecification,
      ...(a.granoGris != null ? {'raster-saturation': a.granoGris} : {}),
      'raster-fade-duration': 0, 'raster-resampling': 'linear'}});
  }
};

/**
 * Con plano de ciudad (src/ciudad2d.ts), su suelo opaco entra a z ~10,4 y tapaba la cobertura (atlas a z11–15 igual que
 * sin ella): la cobertura se mueve justo encima de ese suelo y debajo de los usos de OSM (que la afinan en la ciudad).
 */
export const reubicarCobertura = (capas: LayerSpecification[], granoBajoUsos = false) => {
  const i = capas.findIndex((c) => c.id === 'cobertura-suelo');
  const j = capas.findIndex((c) => c.id === 'plano-usos');
  if (i < 0 || j < 0 || i > j) return;
  const [c] = capas.splice(i, 1);
  capas.splice(j - 1, 0, c);
  // El grano va ENCIMA de los usos y parques del plano (si no, el suelo opaco del plano lo tapaba en la ciudad).
  const g = capas.findIndex((x) => x.id === 'cobertura-grano');
  if (g >= 0) {
    const [cg] = capas.splice(g, 1);
    // De noche, debajo de los usos urbanos (opacos: ciudad.noche en src/ciudad2d.ts).
    const ult = granoBajoUsos ? capas.findIndex((x) => x.id === 'plano-usos') - 1
      : Math.max(...['plano-usos', 'plano-cobertura', 'plano-parques', 'plano-aeropuertos'].map((id) => capas.findIndex((x) => x.id === id)));
    capas.splice(ult + 1, 0, cg);
  }
};
