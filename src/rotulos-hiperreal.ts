// Rótulos de país del estilo Hiperreal en el ÁREA VISIBLE (docs/MAPA-HIPERREAL.md). Los de Natural Earth van en un punto
// fijo por país (su centroide): en un plano cerrado (Ormuz) el de IRÁN, OMÁN o EAU caía fuera del cuadro y no salía
// ninguno. Aquí, para cada país con tierra en el cuadro, se busca el punto de su polígono RECORTADO al cuadro más
// alejado de la costa y de los bordes (polo de inaccesibilidad aproximado en una rejilla), y se pinta ahí. Depende solo
// de los límites de la vista: el mismo fotograma da el mismo punto (determinista).
import type {Map as MapLibre, GeoJSONSource} from 'maplibre-gl';

type Anillo = [number, number][];
type Caja = [number, number, number, number];
// cajas: la de cada polígono (su anillo exterior), para descartar sin recorrerlo los que no pueden contener el punto.
type Pais = {iso: string; props: Record<string, unknown>; caja: Caja; poligonos: Anillo[][]; cajas: Caja[]};

let paises: Pais[] | null = null;
let carga: Promise<void> | null = null;
// Última vista calculada, por fuente: cada mapa (vista previa, render, foto de prueba) tiene la suya.
const ultimaClave = new WeakMap<object, string>();

const MAX_VERTICES = 600;
const reducir = (a: Anillo): Anillo => {
  const paso = Math.max(1, Math.ceil(a.length / MAX_VERTICES));
  return paso === 1 ? a : a.filter((_, i) => i % paso === 0);
};

/** Carga los polígonos de los países (los mismos de la capa ne-paises). La espera el render (exportar.ts). */
export const precargarPaisesHiperreal = () => {
  carga ??= (async () => {
    try {
      const gj = await (await fetch(new URL('data/paises.geojson', document.baseURI).href)).json() as GeoJSON.FeatureCollection;
      paises = [];
      for (const f of gj.features) {
        const g = f.geometry;
        if (!g || (g.type !== 'Polygon' && g.type !== 'MultiPolygon')) continue;
        const polis = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((p) => p.map((r) => reducir(r as Anillo)));
        let [o, s, e, n] = [180, 90, -180, -90];
        const cajas: Caja[] = [];
        for (const p of polis) {
          let [po, ps, pe, pn] = [180, 90, -180, -90];
          for (const [x, y] of p[0]) {
            po = Math.min(po, x); pe = Math.max(pe, x); ps = Math.min(ps, y); pn = Math.max(pn, y);
          }
          cajas.push([po, ps, pe, pn]);
          o = Math.min(o, po); e = Math.max(e, pe); s = Math.min(s, ps); n = Math.max(n, pn);
        }
        const props = f.properties ?? {};
        if (typeof props.iso !== 'string') continue;
        paises.push({iso: props.iso, props, caja: [o, s, e, n], poligonos: polis, cajas});
      }
    } catch {
      paises = [];
    }
  })();
  return carga;
};

const dentro = (x: number, y: number, r: Anillo) => {
  let d = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i];
    const [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
};
const enPoligono = (x: number, y: number, p: Anillo[]) => dentro(x, y, p[0]) && !p.slice(1).some((h) => dentro(x, y, h));
/**
 * El primer polígono del país que contiene el punto (el mismo que `poligonos.find(enPoligono)`): los que no lo tienen en su
 * caja no se recorren. Una caja cerrada (≤ y ≥) no deja fuera ningún punto que `dentro` dé por dentro (30-11, coste: con
 * el Mediterráneo en cuadro la búsqueda recorría cada isla de Grecia e Italia en cada punto de la rejilla y el rótulo
 * costaba 0,3–0,5 s por vista en node y ~1,4 s en el render: en un vídeo con la cámara en marcha, por fotograma).
 */
const poligonoEn = (pa: Pais, x: number, y: number): Anillo[] | undefined => {
  for (let i = 0; i < pa.poligonos.length; i++) {
    const c = pa.cajas[i];
    if (x < c[0] || x > c[2] || y < c[1] || y > c[3]) continue;
    if (enPoligono(x, y, pa.poligonos[i])) return pa.poligonos[i];
  }
  return undefined;
};
/**
 * Distancia (grados «planos», x corregida por la latitud) del punto al borde más cercano. Con `tope`, en cuanto baja de él
 * devuelve ya ese valor (≤ tope): quien la llama solo quiere saber si supera la mejor puntuación (misma elección).
 */
const aBorde = (x: number, y: number, p: Anillo[], k: number, tope = -Infinity) => {
  let m = Infinity;
  for (const r of p) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const ax = r[j][0] * k, ay = r[j][1], bx = r[i][0] * k, by = r[i][1];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x * k - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    m = Math.min(m, Math.hypot(x * k - ax - t * dx, y - ay - t * dy));
    if (m <= tope) return m;
  }
  return m;
};

// Rótulos pintados en el último fotograma (scripts/prueba-hiperreal.mjs): se apuntan al dibujar, porque al terminar la
// foto el mapa ya no existe.
type Rotulo = {capa: string; nombre: string; nombre_en: string; iso: string | null; x: number; y: number};
let ultimos: Rotulo[] = [];
const escuchando = new WeakSet<object>();
const apuntar = (m: MapLibre) => {
  const capas = m.getLayersOrder().filter((id) => /^(hiper-paises|hiper-estrechos|ciudades-texto)/.test(id));
  const c = m.getContainer();
  ultimos = m.queryRenderedFeatures({layers: capas}).map((f) => {
    const g = f.geometry as GeoJSON.Point;
    const p = m.project(g.coordinates as [number, number]);
    return {capa: f.layer.id, nombre: String(f.properties?.nombre ?? ''), nombre_en: String(f.properties?.nombre_en ?? ''),
      iso: (f.properties?.iso as string | undefined) ?? null, x: p.x / c.clientWidth, y: p.y / c.clientHeight};
  });
};
export const rotulosHiperreal = () => ultimos;

/** Pone en la fuente 'hiper-etiquetas' un punto por país visible. Llamar en cada fotograma (solo recalcula si la vista cambia). */
export const actualizarPaisesHiperreal = (map: MapLibre) => {
  const fuente = map.getSource('hiper-etiquetas') as GeoJSONSource | undefined;
  if (!fuente) return;
  if (!escuchando.has(map)) {
    escuchando.add(map);
    map.on('idle', () => apuntar(map));
  }
  if (!paises) {
    void precargarPaisesHiperreal();
    return;
  }
  const b = map.getBounds();
  const [o, s, e, n] = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
  const clave = [o, s, e, n].map((v) => v.toFixed(3)).join(',');
  if (ultimaClave.get(fuente) === clave) return;
  ultimaClave.set(fuente, clave);
  // Margen del 7 % del cuadro: un nombre pegado al borde se cortaría.
  const mx = (e - o) * 0.07;
  const my = (n - s) * 0.07;
  const [vo, vs, ve, vn] = [o + mx, s + my, e - mx, n - my];
  const k = Math.cos((((s + n) / 2) * Math.PI) / 180);
  const N = 14;
  const puntos: GeoJSON.Feature[] = [];
  for (const pa of paises) {
    const [po, ps, pe, pn] = pa.caja;
    const [io, is, ie, in_] = [Math.max(vo, po), Math.max(vs, ps), Math.min(ve, pe), Math.min(vn, pn)];
    if (io >= ie || is >= in_) continue;
    let mejor: [number, number] | null = null;
    // Si la rejilla no cae dentro (país estrecho: Israel, Líbano), se prueba su propio punto de etiqueta.
    let puntuacion = -1;
    let dentroN = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x = io + ((i + 0.5) / N) * (ie - io);
      const y = is + ((j + 0.5) / N) * (in_ - is);
      const p = poligonoEn(pa, x, y);
      if (!p) continue;
      dentroN++;
      // La distancia al borde del cuadro ya acota la puntuación: si no pasa de la mejor, el punto no gana y la distancia a la
      // costa (cada segmento del polígono) no se calcula (misma elección).
      const alCuadro = Math.min((x - vo) * k, (ve - x) * k, y - vs, vn - y);
      if (alCuadro <= puntuacion) continue;
      const borde = Math.min(aBorde(x, y, p, k, puntuacion), alCuadro);
      if (borde > puntuacion) {
        puntuacion = borde;
        mejor = [x, y];
      }
    }
    if (!mejor) {
      // Rejilla fina sobre la caja del propio país (los estrechos no caen en la rejilla del cuadro).
      for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) {
        const x = io + ((i + 0.5) / 24) * (ie - io);
        const y = is + ((j + 0.5) / 24) * (in_ - is);
        const p = poligonoEn(pa, x, y);
        if (!p) continue;
        dentroN = Math.max(dentroN, 1);
        const alCuadro = Math.min((x - vo) * k, (ve - x) * k, y - vs, vn - y);
        if (alCuadro <= puntuacion) continue;
        const borde = Math.min(aBorde(x, y, p, k, puntuacion), alCuadro);
        if (borde > puntuacion) {
          puntuacion = borde;
          mejor = [x, y];
        }
      }
    }
    // Lo que apenas asoma (una esquina de país) no se rotula.
    if (!mejor) continue;
    // Tamaño según el sitio que tiene: un país pequeño (Israel, Líbano, Kuwait, Catar, la punta de Omán) lleva un
    // nombre más pequeño que cabe dentro; los grandes, el tamaño pleno. 'escala' sale de la distancia del punto al
    // borde (en fracción del alto del cuadro): así UNITED ARAB EMIRATES no se sale al mar ni tapa Musandam.
    const holgura = puntuacion / (vn - vs);
    const escala = Math.max(0.5, Math.min(1, holgura / 0.07));
    const frac = (dentroN / (N * N)) * (((ie - io) * (in_ - is)) / ((ve - vo) * (vn - vs)));
    puntos.push({type: 'Feature', geometry: {type: 'Point', coordinates: mejor},
      properties: {...pa.props, visible: Math.round(frac * 1e5) / 1e5, escala: Math.round(escala * 100) / 100}});
  }
  fuente.setData({type: 'FeatureCollection', features: puntos});
};

/**
 * Rótulos de ciudad y de estrecho hacia dentro del cuadro: cada capa tiene 9 copias por zona de pantalla (estilos.ts,
 * capasEtiquetas); aquí se pone a cada copia el filtro de su zona (y, fuera del cuadro, nada). Junto al borde derecho el
 * nombre va a la izquierda del punto; junto al de abajo, encima; etc. Se suma al filtro que la capa tenga (capitales de
 * la historia, capas.ts) sin pisarlo. Llamar en cada fotograma, después de rotulosDeLaHistoria.
 */
const puestos = new WeakMap<object, Map<string, {base: unknown; puesto: unknown}>>();
const CORTE_H = {izq: [0, 0.3], cen: [0.3, 0.7], der: [0.7, 1]} as const;
const CORTE_V = {arr: [0, 0.14], med: [0.14, 0.84], aba: [0.84, 1]} as const;
export const ciudadesDentroDelCuadro = (map: MapLibre) => {
  const c = map.getContainer();
  const [W, H] = [c.clientWidth, c.clientHeight];
  if (!W || !H) return;
  // Esquinas en lon/lat de un rectángulo de pantalla (sin inclinación: la vista hiperreal es cenital).
  const rect = (x0: number, y0: number, x1: number, y1: number) => {
    const a = map.unproject([x0 * W, y0 * H]);
    const b = map.unproject([x1 * W, y1 * H]);
    return {type: 'Polygon', coordinates: [[[a.lng, b.lat], [b.lng, b.lat], [b.lng, a.lat], [a.lng, a.lat], [a.lng, b.lat]]]};
  };
  let reg = puestos.get(map);
  if (!reg) puestos.set(map, (reg = new Map()));
  for (const capa of map.getLayersOrder()) {
    const m = /^(ciudades-texto-[a-z]|hiper-estrechos)~(izq|cen|der)-(arr|med|aba)$/.exec(capa);
    if (!m) continue;
    const [h, v] = [m[2] as keyof typeof CORTE_H, m[3] as keyof typeof CORTE_V];
    const zona = rect(CORTE_H[h][0], CORTE_V[v][0], CORTE_H[h][1], CORTE_V[v][1]);
    const actual = map.getFilter(capa) ?? null;
    const r = reg.get(capa);
    const base = r && JSON.stringify(actual) === JSON.stringify(r.puesto) ? r.base : actual;
    const puesto = ['all', ...(base ? [base] : []), ['within', zona]];
    if (JSON.stringify(puesto) === JSON.stringify(actual)) continue;
    map.setFilter(capa, puesto as never);
    reg.set(capa, {base, puesto: map.getFilter(capa) ?? puesto});
  }
};
