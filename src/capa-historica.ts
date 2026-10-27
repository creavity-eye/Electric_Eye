// Capa histórica: el mapa de una época como capa de trabajo del editor, en globo y plano, 16:9 y 9:16, editor y render.
// Complementa el desplegable «Época» y Historia → Épocas (src/epocas.ts): usa sus mismas instantáneas (p.epoca y los
// elementos 'epoca' con fundido para cambiar de año a lo largo del vídeo) y añade encima lo que no tenían:
//  - estilo: político (estados en color), solo fronteras o superpuesta (estados en color, translúcidos, sobre el mapa de hoy);
//  - nombres y ocupados opcionales;
//  - cualquier año: se usa la instantánea más cercana y se DICE cuál (nunca una frontera de otro año como si fuera la pedida);
//  - épocas por nombre (Paleolítico, Antigüedad, Edad Media, 1750, 1800, 1945…);
//  - Paleolítico (Último Máximo Glacial): sin estados; costa con el mar a −120 m (NOAA ETOPO 2022) y mantos de hielo
//    (Gowan et al. 2021, CC BY 4.0), de public/data/historico/paleo_lgm.geojson (scripts/epocas/preparar-paleolitico.py).
// docs/epocas/CAPA-HISTORICA.md.
import type {GeoJSONSource, LayerSpecification, Map as MapLibre} from 'maplibre-gl';
import {aniosEpoca, anioConDatos, ANIOS_EPOCA, epocasEn, textoAnio} from './epocas';
import {paletaDe} from './estilos';
import type {ElemEpoca, Proyecto} from './proyecto';

export type CapaHistorica = NonNullable<Proyecto['opciones']['capaHistorica']>;
type Idioma = 'es' | 'en';

export const CAPA_POR_DEFECTO: CapaHistorica = {estilo: 'politico', opacidad: 0.6, nombres: true, ocupados: true};
// Sin « · » dentro: la línea de fuente separa los créditos con « · » y así se puede quitar entero.
export const CREDITO_PALEO = 'Costa a −120 m: NOAA ETOPO 2022; hielo: Gowan et al. 2021, PaleoMIST (CC BY 4.0)';
export const CREDITO_PALEO_EN = 'Coast at −120 m: NOAA ETOPO 2022; ice: Gowan et al. 2021, PaleoMIST (CC BY 4.0)';

/** Épocas por nombre: año pedido (o 'lgm'). La instantánea que se ve es anioConDatos(anio) y el panel lo dice. */
export const PERIODOS: {id: string; es: string; en: string; anio: number | 'lgm'}[] = [
  {id: 'paleolitico', es: 'Paleolítico (Último Máximo Glacial)', en: 'Palaeolithic (Last Glacial Maximum)', anio: 'lgm'},
  {id: 'neolitico', es: 'Neolítico', en: 'Neolithic', anio: -5000},
  {id: 'bronce', es: 'Edad del Bronce', en: 'Bronze Age', anio: -2000},
  {id: 'antiguedad', es: 'Antigüedad clásica (Alejandro)', en: 'Classical Antiquity (Alexander)', anio: -323},
  {id: 'roma', es: 'Imperio romano', en: 'Roman Empire', anio: 100},
  {id: 'edad-media', es: 'Edad Media', en: 'Middle Ages', anio: 1200},
  {id: 'descubrimientos', es: 'Era de los descubrimientos', en: 'Age of Discovery', anio: 1492},
  {id: '1750', es: '1750', en: '1750', anio: 1750},
  {id: '1800', es: '1800', en: '1800', anio: 1800},
  {id: 'viena', es: 'Congreso de Viena', en: 'Congress of Vienna', anio: 1815},
  {id: 'gran-guerra', es: 'Primera Guerra Mundial', en: 'First World War', anio: 1914},
  {id: 'entreguerras', es: 'Entreguerras', en: 'Interwar years', anio: 1930},
  {id: 'segunda-guerra', es: 'Segunda Guerra Mundial (fin)', en: 'End of the Second World War', anio: 1945},
  {id: 'guerra-fria', es: 'Guerra Fría', en: 'Cold War', anio: 1960},
  {id: 'hoy', es: 'Hoy', en: 'Today', anio: 2026},
];

/** Nombre de época («Edad Media», «1945»…) o año → año pedido ('lgm' para el Paleolítico). null si no se entiende. */
export const anioDePeriodo = (x: string | number): number | 'lgm' | null => {
  if (typeof x === 'number') return x;
  const n = x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  if (/paleolit|palaeolit|paleolith|glacial|lgm|edad de hielo|ice age/.test(n)) return 'lgm';
  const m = n.match(/^(-?\d{1,5})\s*(a\.?\s*c\.?|bc|bce)?$/);
  if (m) return m[2] ? -Math.abs(Number(m[1])) : Number(m[1]);
  const p = PERIODOS.find((q) => [q.id, q.es, q.en].some((s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().startsWith(n)));
  return p ? p.anio : null;
};

/** Instantánea que se usa para un año pedido y si es exacta. */
export const instantanea = (anio: number) => {
  const datos = anioConDatos(anio);
  return {pedido: anio, datos, exacta: datos === anio};
};

/** Aviso honesto del panel (y del chat): «Se muestra 1783, la instantánea más cercana a 1750». '' si es exacta. */
export const avisoInstantanea = (anio: number | 'lgm', idioma: Idioma = 'es') => {
  if (anio === 'lgm') {
    return idioma === 'en'
      ? 'Last Glacial Maximum (~20,000 years ago): no states. Coastline with the sea 120 m lower (NOAA ETOPO 2022) and ice sheets (Gowan et al. 2021).'
      : 'Último Máximo Glacial (hace ~20 000 años): sin estados. Costa con el mar 120 m más bajo (NOAA ETOPO 2022) y mantos de hielo (Gowan et al. 2021).';
  }
  const i = instantanea(anio);
  if (i.exacta) return '';
  return idioma === 'en'
    ? `Showing ${textoAnio(i.datos, 'en')}, the closest snapshot to ${textoAnio(anio, 'en')} (the source has no ${textoAnio(anio, 'en')} borders).`
    : `Se muestra ${textoAnio(i.datos)}, la instantánea más cercana a ${textoAnio(anio)} (la fuente no tiene fronteras de ${textoAnio(anio)}).`;
};

const capaDe = (p: Proyecto): CapaHistorica | null => p.opciones?.capaHistorica ?? null;

/** Elemento 'epoca' que manda en el segundo t (el último que ha empezado y no ha acabado). */
export const epocaEnCabezal = (p: Proyecto, t: number) => p.elementos
  .filter((e): e is ElemEpoca => e.tipo === 'epoca' && !e.oculto && e.desde <= t + 1e-6 && (e.hasta == null || e.hasta > t))
  .sort((a, b) => b.desde - a.desde)[0];

const conCredito = (p: Proyecto, credito: string) => {
  if (!(p.fuente ?? '').includes(credito)) p.fuente = [p.fuente, credito].filter(Boolean).join(' · ');
};
const sinCredito = (p: Proyecto, credito: string) => {
  p.fuente = (p.fuente ?? '').split(credito).join('').split(' · ').map((x) => x.trim()).filter(Boolean).join(' · ');
};

/** Activa la capa (si no lo estaba) y fija el estilo: el político y el superpuesto son el mapa político de la época. */
export const fijarEstilo = (p: Proyecto, cambios: Partial<CapaHistorica> = {}) => {
  const c = {...CAPA_POR_DEFECTO, ...(p.opciones.capaHistorica ?? {}), ...cambios};
  p.opciones.capaHistorica = c;
  p.opciones.politicaEpoca = c.estilo !== 'fronteras' && c.periodo !== 'lgm' ? true : undefined;
  return c;
};

/**
 * Pone el año de la capa: en el plano del cabezal si hay un cambio de año activo en t, si no en toda la pieza. Guarda la
 * instantánea con datos (1750 → 1783) para que el vídeo nunca diga un año cuyas fronteras no son las que se ven.
 * Devuelve el año que se ve.
 */
export const usarAnioCapa = (p: Proyecto, anio: number | 'lgm', t = 0): number | 'lgm' => {
  const credito = p.opciones.idioma === 'en' ? CREDITO_PALEO_EN : CREDITO_PALEO;
  if (anio === 'lgm') {
    fijarEstilo(p, {periodo: 'lgm'});
    p.epoca = null;
    p.elementos = p.elementos.filter((e) => e.tipo !== 'epoca');
    conCredito(p, credito);
    return 'lgm';
  }
  const datos = anioConDatos(anio);
  const c = fijarEstilo(p, {});
  if (c.periodo) {
    delete c.periodo;
    fijarEstilo(p, {});
    sinCredito(p, CREDITO_PALEO);
    sinCredito(p, CREDITO_PALEO_EN);
  }
  const activo = epocaEnCabezal(p, t);
  if (activo) {
    activo.anio = datos;
    activo.nombre = textoAnio(datos, p.opciones.idioma);
  } else p.epoca = datos;
  return datos;
};

/**
 * Cambio de año en el segundo t (vídeos de evolución: 1914 → 1920 → 1945): el tramo que manda acaba en t y empieza uno
 * nuevo con fundido cruzado. Sin año de base, el de antes pasa a ser el de la pieza.
 */
export const cambioDeAnio = (p: Proyecto, anio: number, t: number, fundido = 1, id = Math.random().toString(36).slice(2, 10)) => {
  const datos = anioConDatos(anio);
  fijarEstilo(p, {});
  if (t <= 0.05) {
    p.epoca = datos;
    return null;
  }
  if (p.epoca == null && !epocaEnCabezal(p, t)) p.epoca = datos;
  const previo = epocaEnCabezal(p, t);
  if (previo) previo.hasta = Math.max(previo.desde + 0.1, t);
  // Lo que venía después de t sigue igual; el nuevo tramo dura hasta el siguiente cambio.
  const siguiente = p.elementos.filter((e): e is ElemEpoca => e.tipo === 'epoca' && e.desde > t).sort((a, b) => a.desde - b.desde)[0];
  const e: ElemEpoca = {id, tipo: 'epoca', nombre: textoAnio(datos, p.opciones.idioma), anio: datos, desde: t,
    hasta: siguiente ? siguiente.desde : null, fundido: Math.max(0.2, fundido)} as ElemEpoca;
  p.elementos.push(e);
  return e;
};

/** Años con instantánea (para el panel): los de la fuente, de más antiguo a más reciente. */
export const aniosConDatos = () => [...ANIOS_EPOCA];

// ── Mapa ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

const ROTULOS_MODERNOS = ['paises-etiquetas', 'paises-etiquetas-vecinos', 'mm-etiquetas-extra', 'mm-etiquetas-extra-v'];
type EstadoMapa = {paleoCargado: boolean; ocultado: Map<string, {prop: 'layout' | 'paint'; clave: string; valor: unknown}>;
  superpuesta: boolean};
const estados = new WeakMap<MapLibre, EstadoMapa>();
let paleo: GeoJSON.FeatureCollection | null = null;
let cargaPaleo: Promise<void> | null = null;
let avisarPaleo: (() => void) | null = null;
/** El editor repinta cuando llegan los datos del Paleolítico (como alLlegarEpocas). */
export const alLlegarPaleo = (fn: () => void) => (avisarPaleo = fn);
const cargarPaleo = () => {
  cargaPaleo ??= fetch(new URL('data/historico/paleo_lgm.geojson', document.baseURI).href).then((r) => r.json()).then((d) => {
    paleo = d;
    avisarPaleo?.();
  }).catch(() => { cargaPaleo = null; });
  return cargaPaleo;
};
/** El render espera a esto (exportar.ts, como precargarEpocas). */
export const precargarCapaHistorica = async (p: Proyecto) => {
  if (capaDe(p)?.periodo === 'lgm') await cargarPaleo();
};
export const capaHistoricaLista = (p: Proyecto) => capaDe(p)?.periodo !== 'lgm' || paleo != null;

/** Pruebas (scripts/prueba-capa-historica.mjs): estado de la capa en el último pintado. */
const prueba: {paleo: boolean; anios: (number | null)[]; estilo: string | null; t: number; anio: number | null} = {paleo: false, anios: [], estilo: null, t: 0, anio: null};
(globalThis as unknown as {eeCapaHistorica?: unknown}).eeCapaHistorica = () => ({...prueba});

/** Propiedades por nombre (las de las capas del estilo y de las épocas). */
type Suelto = {getLayer(id: string): unknown; getLayoutProperty(id: string, k: string): unknown; getPaintProperty(id: string, k: string): unknown;
  setLayoutProperty(id: string, k: string, v: unknown): void; setPaintProperty(id: string, k: string, v: unknown): void};
const ocultar = (mapa: MapLibre, est: EstadoMapa, id: string, prop: 'layout' | 'paint', clave: string, valor: unknown) => {
  const map = mapa as unknown as Suelto;
  if (!map.getLayer(id)) return;
  const k = `${id}|${clave}`;
  const actual = prop === 'layout' ? map.getLayoutProperty(id, clave) : map.getPaintProperty(id, clave);
  if (!est.ocultado.has(k)) est.ocultado.set(k, {prop, clave, valor: actual});
  if (JSON.stringify(actual) === JSON.stringify(valor)) return;
  if (prop === 'layout') map.setLayoutProperty(id, clave, valor);
  else map.setPaintProperty(id, clave, valor);
};
const restaurar = (mapa: MapLibre, est: EstadoMapa, filtro: (id: string) => boolean = () => true) => {
  const map = mapa as unknown as Suelto;
  for (const [k, v] of est.ocultado) {
    const id = k.slice(0, k.lastIndexOf('|'));
    if (!filtro(id)) continue;
    if (map.getLayer(id)) {
      if (v.prop === 'layout') map.setLayoutProperty(id, v.clave, v.valor ?? (v.clave === 'visibility' ? 'visible' : undefined));
      else map.setPaintProperty(id, v.clave, v.valor ?? undefined);
    }
    est.ocultado.delete(k);
  }
};

const crearPaleo = (map: MapLibre, p: Proyecto) => {
  const pal = paletaDe(p.estilo, p.preset);
  const capas = map.getStyle().layers;
  const etiquetas = capas.find((l) => l.id === 'paises-etiquetas') as (LayerSpecification & {layout?: Record<string, unknown>}) | undefined;
  const antes = ['mm-epoca-0-relleno', 'fronteras', 'paises-etiquetas-vecinos', 'paises-etiquetas'].find((id) => map.getLayer(id));
  map.addSource('mm-paleo', {type: 'geojson', data: {type: 'FeatureCollection', features: []}, tolerance: 0.2});
  // Tierra emergida: del color de la tierra del estilo, un punto más ocre, con su costa de entonces.
  map.addLayer({id: 'mm-paleo-emergida', type: 'fill', source: 'mm-paleo', filter: ['==', ['get', 'tipo'], 'emergida'],
    layout: {visibility: 'none'}, paint: {'fill-color': pal.tierra, 'fill-opacity': 1, 'fill-antialias': false}}, antes);
  map.addLayer({id: 'mm-paleo-emergida-tono', type: 'fill', source: 'mm-paleo', filter: ['==', ['get', 'tipo'], 'emergida'],
    layout: {visibility: 'none'}, paint: {'fill-color': '#C9A46A', 'fill-opacity': 0.42, 'fill-antialias': false}}, antes);
  map.addLayer({id: 'mm-paleo-costa', type: 'line', source: 'mm-paleo', filter: ['==', ['get', 'tipo'], 'emergida-borde'],
    layout: {visibility: 'none', 'line-join': 'round'}, paint: {'line-color': 'rgba(92,70,40,0.55)',
      'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.6, 5, 1.2, 9, 2]}}, antes);
  map.addLayer({id: 'mm-paleo-hielo', type: 'fill', source: 'mm-paleo', filter: ['==', ['get', 'tipo'], 'hielo'],
    layout: {visibility: 'none'}, paint: {'fill-color': '#F3F7FA', 'fill-opacity': 0.93, 'fill-antialias': false}}, antes);
  map.addLayer({id: 'mm-paleo-hielo-borde', type: 'line', source: 'mm-paleo', filter: ['==', ['get', 'tipo'], 'hielo-borde'],
    layout: {visibility: 'none', 'line-join': 'round'}, paint: {'line-color': '#7FA3BD',
      'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.8, 5, 1.6, 9, 2.4]}}, antes);
  map.addLayer({id: 'mm-paleo-rotulos', type: 'symbol', source: 'mm-paleo', filter: ['==', ['get', 'tipo'], 'rotulo'],
    layout: {visibility: 'none', 'text-field': ['upcase', ['get', 'nombre']],
      'text-font': (etiquetas?.layout?.['text-font'] as string[] | undefined) ?? ['Tinos Bold'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 1, 11, 4, 16, 7, 22], 'text-letter-spacing': 0.14,
      'text-max-width': 8, 'text-rotation-alignment': 'viewport', 'text-pitch-alignment': 'viewport', 'text-padding': 6},
    paint: {'text-color': ['match', ['get', 'capa'], 'hielo', '#2F5873', '#5A4022'],
      'text-halo-color': 'rgba(255,252,244,0.85)', 'text-halo-width': 1.4}} as LayerSpecification);
};

const CAPAS_PALEO = ['mm-paleo-emergida', 'mm-paleo-emergida-tono', 'mm-paleo-costa', 'mm-paleo-hielo', 'mm-paleo-hielo-borde', 'mm-paleo-rotulos'];

/**
 * Gancho de capas.ts, justo después de aplicarEpocas: estilo superpuesto, nombres y ocupados, y el Paleolítico.
 * Todo lo que toca lo deja como estaba al quitar la capa.
 */
export const aplicarCapaHistorica = (map: MapLibre, p: Proyecto, t: number) => {
  const c = capaDe(p);
  let est = estados.get(map);
  if (est && est.paleoCargado && !map.getSource('mm-paleo')) est = undefined; // estilo nuevo
  if (!c && !est) return;
  if (!map.getLayer('fronteras') && !map.getLayer('mm-territorio')) return; // estilo aún sin cargar
  if (!est) {
    est = {paleoCargado: false, ocultado: new Map(), superpuesta: false};
    estados.set(map, est);
  }
  const lgm = c?.periodo === 'lgm';
  prueba.paleo = false;
  prueba.estilo = c ? (lgm ? 'lgm' : c.estilo) : null;
  prueba.anios = aniosEpoca(map);
  prueba.t = t;
  prueba.anio = epocasEn(p, t)[0]?.anio ?? null;

  // ── Paleolítico ──
  if (lgm) {
    if (!paleo) void cargarPaleo();
    if (!map.getSource('mm-paleo')) crearPaleo(map, p);
    if (paleo && !est.paleoCargado) {
      (map.getSource('mm-paleo') as GeoJSONSource).setData(paleo);
      est.paleoCargado = true;
    }
    for (const id of CAPAS_PALEO) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', paleo ? 'visible' : 'none');
    for (const id of CAPAS_PALEO) {
      if (id === 'mm-paleo-rotulos' && map.getLayer(id)) {
        const campo = p.opciones.idioma === 'en' ? ['upcase', ['coalesce', ['get', 'nombre_en'], ['get', 'nombre']]] : ['upcase', ['get', 'nombre']];
        if (JSON.stringify(map.getLayoutProperty(id, 'text-field')) !== JSON.stringify(campo)) map.setLayoutProperty(id, 'text-field', campo as never);
        map.setLayoutProperty(id, 'visibility', paleo && c.nombres !== false ? 'visible' : 'none');
      }
    }
    // Sin fronteras, nombres ni ciudades de hoy: hace 20 000 años no había ninguna.
    ocultar(map, est, 'fronteras', 'paint', 'line-opacity', 0);
    for (const id of ROTULOS_MODERNOS) ocultar(map, est, id, 'layout', 'visibility', 'none');
    for (const id of map.getLayersOrder().filter((x) => x.startsWith('ciudades-') || x === 'provincias')) ocultar(map, est, id, 'layout', 'visibility', 'none');
    prueba.paleo = Boolean(paleo);
    return;
  }
  if (map.getSource('mm-paleo')) for (const id of CAPAS_PALEO) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none');
  restaurar(map, est, (id) => id === 'fronteras' || ROTULOS_MODERNOS.includes(id) || id.startsWith('ciudades-') || id === 'provincias');
  if (!c) return;

  // ── Épocas con estados ──
  const capas = epocasEn(p, t);
  const slots = aniosEpoca(map);
  for (let s = 0; s < slots.length; s++) {
    const src = `mm-epoca-${s}`;
    if (!map.getLayer(`${src}-relleno`)) continue;
    const capa = capas.find((x) => x.anio === slots[s]);
    const peso = capa?.peso ?? 0;
    if (c.estilo === 'superpuesta' && capa) {
      const op = Math.max(0.1, Math.min(1, c.opacidad ?? 0.6));
      map.setPaintProperty(`${src}-relleno`, 'fill-opacity', ['*', peso * op, ['coalesce', ['feature-state', 'op'], 0]]);
    }
    if (c.ocupados === false && map.getLayer(`${src}-rayado`)) map.setPaintProperty(`${src}-rayado`, 'fill-opacity', 0);
    if (c.nombres === false) {
      for (const n of ['vecinos', 'pleno']) if (map.getLayer(`${src}-rotulos-${n}`)) map.setLayoutProperty(`${src}-rotulos-${n}`, 'visibility', 'none');
    }
  }
  if (c.nombres === false && map.getLayer('mm-epoca-nombres')) map.setLayoutProperty('mm-epoca-nombres', 'visibility', 'none');
  // Superpuesta: las fronteras de hoy se quedan, tenues, debajo de las del año (se comparan las dos).
  const superpuesta = c.estilo === 'superpuesta' && capas.length > 0;
  if (superpuesta && map.getLayer('fronteras')) map.setPaintProperty('fronteras', 'line-opacity', 0.45);
  est.superpuesta = superpuesta;
};

// ── Overlay: leyenda del Paleolítico ─────────────────────────────────────────────────────────────────────────────────

const SERIFA = '"Tinos", "Times New Roman", "Liberation Serif", serif';

/**
 * Leyenda del Paleolítico (abajo a la izquierda; en reel, a la leyenda única). Las épocas con estados ya tienen la suya
 * (pintarEpocas, «Fronteras de <año>»).
 */
export const pintarCapaHistorica = (ctx: CanvasRenderingContext2D, w: number, h: number, p: Proyecto,
  apoyo: {vertical?: boolean; margenAbajo?: number; leyendaReel?: (x: {texto: string; color: string; op: number; tipo?: 'caja'; cubre?: boolean}[]) => void} = {}) => {
  const c = capaDe(p);
  if (c?.periodo !== 'lgm') return;
  const en = p.opciones.idioma === 'en';
  const filas: [string, string, string][] = [
    [en ? 'Last Glacial Maximum · ~20,000 years ago' : 'Último Máximo Glacial · hace ~20 000 años', '', ''],
    [en ? 'Land exposed (sea −120 m)' : 'Tierra emergida (mar −120 m)', '#D9BE8E', 'rgba(92,70,40,0.8)'],
    [en ? 'Ice sheets' : 'Mantos de hielo', '#F3F7FA', '#7FA3BD'],
  ];
  if (apoyo.leyendaReel) {
    apoyo.leyendaReel(filas.slice(1).map(([texto, color]) => ({texto, color, op: 1, tipo: 'caja' as const, cubre: true})));
    return;
  }
  const u = Math.min(w, h) / 1080;
  ctx.save();
  const tam = Math.round(22 * u);
  ctx.font = `700 ${tam}px ${SERIFA}`;
  ctx.letterSpacing = `${1.5 * u}px`;
  const pad = 16 * u, sw = 34 * u, fila = tam * 1.7;
  const textos = filas.map(([x]) => x.toUpperCase());
  const ancho = Math.max(...textos.map((x, i) => ctx.measureText(x).width + (i ? sw + pad : 0))) + pad * 2;
  const alto = fila * textos.length + pad * 1.2;
  const x0 = 44 * u;
  const y0 = h - (apoyo.vertical ? ((apoyo.margenAbajo ?? 0) + 96) * u : 44 * u) - alto;
  ctx.fillStyle = 'rgba(19,20,23,0.8)';
  ctx.beginPath();
  ctx.roundRect(x0, y0, ancho, alto, 6 * u);
  ctx.fill();
  textos.forEach((tx, i) => {
    const cy = y0 + pad * 0.6 + fila * (i + 0.5);
    let tx0 = x0 + pad;
    if (i) {
      const sy = cy - tam * 0.45, sh = tam * 0.9;
      ctx.fillStyle = filas[i][1];
      ctx.fillRect(tx0, sy, sw, sh);
      ctx.strokeStyle = filas[i][2];
      ctx.lineWidth = 1.5 * u;
      ctx.strokeRect(tx0, sy, sw, sh);
      tx0 += sw + pad;
    }
    ctx.fillStyle = 'rgba(243,236,224,0.94)';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(tx, tx0, cy + 1 * u);
  });
  ctx.restore();
};

// ── Panel del editor ─────────────────────────────────────────────────────────────────────────────────────────────────

type Apoyo = {proyecto: () => Proyecto; tiempo: () => number; cambio: (fn: () => void, recargar?: boolean) => void;
  avisar: (m: string) => void; precargar: () => void};

const T = (es: string, en: string, idioma: Idioma) => (idioma === 'en' ? en : es);

/**
 * Panel «Capa histórica» (sección del editor): año o época por nombre, estilo, opacidad, nombres, ocupados y «Cambiar de
 * año aquí» (cambio por plano con fundido). Se pinta en el idioma de la interfaz (no pasa por el diccionario).
 */
export const pintarPanelCapa = (raiz: HTMLElement, a: Apoyo, idioma: Idioma) => {
  const p = a.proyecto();
  const c = capaDe(p);
  raiz.innerHTML = '';
  raiz.dataset.noTraducir = '';
  function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...hijos: (Node | string)[]): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);
    Object.assign(e, props);
    e.append(...hijos);
    return e;
  }
  const activa = el('input', {type: 'checkbox', checked: Boolean(c), id: 'capa-activa'});
  raiz.append(el('label', {className: 'campo'}, activa, T(' Mostrar la capa histórica', ' Show the historical layer', idioma)));
  activa.addEventListener('change', () => {
    a.cambio(() => {
      if (activa.checked) {
        fijarEstilo(p, {});
        if (p.epoca == null && !p.elementos.some((e) => e.tipo === 'epoca')) p.epoca = 1815;
      } else {
        delete p.opciones.capaHistorica;
        p.opciones.politicaEpoca = undefined;
        p.epoca = null;
        p.elementos = p.elementos.filter((e) => e.tipo !== 'epoca');
        sinCredito(p, CREDITO_PALEO);
        sinCredito(p, CREDITO_PALEO_EN);
      }
    }, true);
    a.precargar();
    pintarPanelCapa(raiz, a, idioma);
  });
  if (!c) return;
  const t = a.tiempo();
  const lgm = c.periodo === 'lgm';
  const enCabezal = epocaEnCabezal(p, t);
  const anioVisto = lgm ? null : enCabezal?.anio ?? p.epoca ?? null;

  // Época por nombre.
  const periodo = el('select', {id: 'capa-periodo'});
  periodo.append(el('option', {value: '', textContent: T('Época por nombre…', 'Era by name…', idioma)}));
  for (const q of PERIODOS) {
    const datos = q.anio === 'lgm' ? null : anioConDatos(q.anio);
    const extra = q.anio === 'lgm' ? '' : q.es === String(q.anio) ? (datos !== q.anio ? ` → ${textoAnio(datos!, idioma)}` : '')
      : ` (${textoAnio(datos!, idioma)})`;
    periodo.append(el('option', {value: String(q.anio), textContent: `${T(q.es, q.en, idioma)}${extra}`}));
  }
  periodo.addEventListener('change', () => {
    if (!periodo.value) return;
    const v = periodo.value === 'lgm' ? 'lgm' : Number(periodo.value);
    poner(v);
  });
  // Año libre.
  const anio = el('input', {type: 'number', id: 'capa-anio', min: '-5000', max: '2026', step: '1', value: anioVisto == null ? '' : String(anioVisto),
    placeholder: T('año (−500 = 500 a. C.)', 'year (−500 = 500 BC)', idioma)});
  anio.addEventListener('change', () => {
    if (anio.value !== '') poner(Number(anio.value));
  });
  const aviso = el('p', {className: 'ayuda', id: 'capa-aviso'});
  const poner = (v: number | 'lgm') => {
    a.cambio(() => usarAnioCapa(p, v, a.tiempo()), true);
    a.precargar();
    const msg = avisoInstantanea(v, idioma);
    a.avisar(msg || (v === 'lgm' ? '' : T(`Capa histórica: fronteras de ${textoAnio(v as number)}`, `Historical layer: ${textoAnio(v as number, 'en')} borders`, idioma)));
    pintarPanelCapa(raiz, a, idioma);
    const nuevo = raiz.querySelector<HTMLElement>('#capa-aviso');
    if (nuevo && msg) nuevo.textContent = msg;
  };
  raiz.append(el('label', {className: 'campo'}, T('Época', 'Era', idioma), periodo),
    el('label', {className: 'campo'}, T('Año', 'Year', idioma), anio));
  // Qué se ve, siempre dicho: el año de la instantánea (o el Paleolítico).
  const visto = el('p', {className: 'ayuda', id: 'capa-visto'});
  visto.textContent = lgm ? avisoInstantanea('lgm', idioma)
    : anioVisto == null ? '' : T(`Se ve: fronteras de ${textoAnio(anioVisto)}${enCabezal ? ' (en este plano)' : ''}.`,
      `Showing: ${textoAnio(anioVisto, 'en')} borders${enCabezal ? ' (in this shot)' : ''}.`, idioma);
  raiz.append(visto);
  if (!lgm) raiz.append(aviso);
  if (!lgm) {
    // Estilo y opciones.
    const estilo = el('select', {id: 'capa-estilo'});
    for (const [v, es, en] of [['politico', 'Político en color', 'Political, in colour'], ['fronteras', 'Solo fronteras', 'Borders only'],
      ['superpuesta', 'Superpuesta sobre el mapa actual', 'Overlaid on the current map']] as const) {
      estilo.append(el('option', {value: v, textContent: T(es, en, idioma), selected: c.estilo === v}));
    }
    estilo.addEventListener('change', () => {
      a.cambio(() => fijarEstilo(p, {estilo: estilo.value as CapaHistorica['estilo']}));
      pintarPanelCapa(raiz, a, idioma);
    });
    raiz.append(el('label', {className: 'campo'}, T('Estilo', 'Style', idioma), estilo));
    if (c.estilo === 'superpuesta') {
      const op = el('input', {type: 'range', min: '0.15', max: '1', step: '0.05', value: String(c.opacidad ?? 0.6), id: 'capa-opacidad'});
      op.addEventListener('input', () => a.cambio(() => fijarEstilo(p, {opacidad: Number(op.value)})));
      raiz.append(el('label', {className: 'campo'}, T('Opacidad', 'Opacity', idioma), op));
    }
  }
  const casilla = (k: 'nombres' | 'ocupados', es: string, en: string) => {
    const i = el('input', {type: 'checkbox', checked: c[k] !== false, id: `capa-${k}`});
    i.addEventListener('change', () => a.cambio(() => fijarEstilo(p, {[k]: i.checked})));
    return el('label', {className: 'campo'}, i, ` ${T(es, en, idioma)}`);
  };
  raiz.append(casilla('nombres', 'Mostrar nombres', 'Show names'));
  if (!lgm) raiz.append(casilla('ocupados', 'Mostrar ocupados (rayado)', 'Show occupied areas (hatched)'));
  if (!lgm) {
    // Cambio de año por plano: en el segundo del cabezal, con fundido.
    const nuevoAnio = el('input', {type: 'number', id: 'capa-cambio-anio', min: '-5000', max: '2026', step: '1',
      placeholder: T('p. ej. 1945', 'e.g. 1945', idioma)});
    const boton = el('button', {type: 'button', id: 'capa-cambio', textContent: T('Cambiar de año aquí', 'Change year here', idioma)});
    boton.addEventListener('click', () => {
      if (nuevoAnio.value === '') return;
      const v = Number(nuevoAnio.value);
      const tt = a.tiempo();
      a.cambio(() => cambioDeAnio(p, v, tt), true);
      a.precargar();
      const msg = avisoInstantanea(v, idioma);
      a.avisar(T(`Cambio a ${textoAnio(anioConDatos(v))} en ${tt.toFixed(1)} s (fundido de 1 s)`, `Change to ${textoAnio(anioConDatos(v), 'en')} at ${tt.toFixed(1)} s (1 s fade)`, idioma) + (msg ? ` · ${msg}` : ''));
      pintarPanelCapa(raiz, a, idioma);
    });
    raiz.append(el('div', {className: 'fila-capa'}, nuevoAnio, boton));
    // Cambios de año de la pieza.
    const tramos = p.elementos.filter((e): e is ElemEpoca => e.tipo === 'epoca').sort((x, y) => x.desde - y.desde);
    if (tramos.length) {
      const lista = el('p', {className: 'ayuda', id: 'capa-tramos'});
      lista.textContent = [p.epoca != null ? `0 s: ${textoAnio(p.epoca, idioma)}` : '', ...tramos.map((e) => `${e.desde.toFixed(1)} s: ${textoAnio(e.anio, idioma)}`)]
        .filter(Boolean).join(' → ');
      raiz.append(lista);
    }
  }
};
