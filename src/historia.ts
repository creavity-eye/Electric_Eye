// Pestaña «Historia»: todo lo histórico del editor a la vista, sin escribir en el chat.
//
// 1) Épocas: año (deslizador + campo, 3000 a. C.–2026) con la vista previa de las fronteras de ese año (src/epocas.ts,
//    historical-basemaps), con zoom (rueda, +/−, doble clic) y paneo (arrastre, flechas) y encuadre automático a la región
//    con Estados de esa época y «Usar en el proyecto» (la misma época de toda la pieza que el desplegable «Época» de la barra).
// 2) Batallas: las de public/batallas/batallas.json (Cannas, Gaugamela, Hastings, Waterloo, Maratón, Zama, Azincourt,
//    Austerlitz…) con buscador y filtro por época, en 16:9 o 9:16, con portada de un fotograma (docs/img/portadas/,
//    scripts/portadas-batallas.py). «Abrir» carga su proyecto revisado con el cabezal en el despliegue. Otra batalla se pide
//    al chat (herramienta batalla_historica); los ejércitos dentro de un escenario, también por chat (ejercito_de_epoca,
//    en formación): ya no hay botones que suelten piezas de época apiladas en el centro del mapa.
// 3) Personajes: el buscador de líderes del catálogo (src/personajes-catalogo.ts, el mismo que la herramienta «Personaje»).
// 4) Arsenal por país (servidor/arsenales-nucleo.mjs, el mismo botón que el inspector).
// Aquí solo hay interfaz: cada acción llama a la función de main.ts que ya hacía eso en el editor.
// Inglés: los textos fijos y los que llevan cifras pasan por src/i18n.ts (DICCIONARIO y PATRONES, traducción de los
// nodos); los datos (batallas, cargos, países) se pintan en el idioma de la interfaz y se repintan con «ee-idioma».
// Una batalla abierta con la interfaz en inglés entra como proyecto en inglés (src/textos-video.ts, como la galería).
import './historia.css';
import ARSENALES from '../servidor/datos/arsenales.json';
import {datosTarjeta, type FichaPersonaje} from '../servidor/personajes.mjs';
import {ANIOS_EPOCA, anioConDatos, geojsonEpoca, textoAnio} from './epocas';
import {buscarEnCatalogo, cargarPersonajes} from './personajes-catalogo';
import type {Proyecto} from './proyecto';
import {PAISES} from './catalogo3d-en';
import {aniosEn, cargoEn} from './historia-en';
import {idiomaActual} from './i18n';
import {cargarTablaEscenarios, proyectoEnIngles} from './textos-video';

interface Opciones {
  usarEpoca: (anio: number) => void;
  abrirProyecto: (datos: Proyecto, momento?: number) => void;
  anadirPersonaje: (f: FichaPersonaje) => Promise<void>;
  pedirAlChat: (texto: string) => void;
  colocarArsenal: (iso: string) => void;
}

const MIN = ANIOS_EPOCA[0];
const MAX = ANIOS_EPOCA[ANIOS_EPOCA.length - 1];

// Proyectos y miniaturas de la plantilla «Batalla histórica» (los mismos archivos que revisa scripts/noche/verificar.mjs).
const PROYECTOS = import.meta.glob('../scripts/plantillas/proyectos/batalla-historica*.json', {import: 'default'}) as
  Record<string, () => Promise<Proyecto>>;
// Portada: un solo fotograma (la maniobra) recortado de la hoja revisada por scripts/portadas-batallas.py, no la hoja entera.
const PORTADAS = import.meta.glob('../docs/img/portadas/*-{16x9,9x16}{,.en}.jpg', {query: '?url', import: 'default', eager: true}) as
  Record<string, string>;
const en = () => idiomaActual() === 'en';
type Formato = '16x9' | '9x16';
/** Segundo en que se abre una batalla: el despliegue, con los dos ejércitos en el campo (la plantilla entra a 9,1–9,3 s). */
export const MOMENTO_BATALLA = 11.5;
/** Una batalla de public/batallas/batallas.json (lo que usa la pestaña; el resto de campos los usa servidor/batallas.mjs). */
interface Batalla {
  id: string;
  proyecto?: string;
  periodo: 'antiguedad' | 'medieval' | 'moderna';
  ficha: Record<'es' | 'en', {nombre: string; anio: string; bandos: string}>;
  /** Lugar (scripts/batallas-lugar.py): QID de Wikidata y, si el sitio es incierto, aproximada y su nota. */
  lugar?: {qid?: string; aproximada?: boolean; nota?: Record<'es' | 'en', string>};
}
let batallas: Promise<Batalla[]> | null = null;
const cargarBatallas = () => (batallas ??= fetch(new URL('batallas/batallas.json', document.baseURI))
  .then((r) => (r.ok ? (r.json() as Promise<{batallas: Batalla[]}>) : {batallas: []})).then((x) => x.batallas).catch(() => []));

const crear = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const n = document.createElement(tag);
  if (clase) n.className = clase;
  if (texto) n.textContent = texto;
  return n;
};
/** Estado vacío o de carga común a todas las galerías (.gal-vacio de galeria.css): misma caja punteada que Escenarios y Ciudades. */
const vacioGaleria = (texto: string, cargando = false) => {
  const v = crear('div', `gal-vacio${cargando ? ' gal-cargando' : ''}`);
  v.append(crear('strong', '', texto));
  return v;
};
const boton = (texto: string, clase = '', titulo = '') => {
  const b = crear('button', clase, texto);
  b.type = 'button';
  if (titulo) b.title = titulo;
  return b;
};
const confirmarBoton = (b: HTMLButtonElement, texto = '✓ Añadido') => {
  const antes = b.textContent;
  b.textContent = texto;
  b.classList.add('his-hecho');
  setTimeout(() => {
    b.textContent = antes;
    b.classList.remove('his-hecho');
  }, 1600);
};

// ── Vista previa de las fronteras (equirectangular, mundo entero) ───────────────────────────
type Anillo = number[][];
const tono = (id: string) => {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 360;
};
// Vista: centro (lon, lat) y zoom k (1 = mundo entero). La rueda acerca hacia el cursor y el arrastre desplaza.
interface Vista {lon: number; lat: number; k: number}
const MUNDO: Vista = {lon: 0, lat: 0, k: 1};
const KMAX = 16;
const ajustar = (v: Vista): Vista => {
  const k = Math.min(KMAX, Math.max(1, v.k));
  const mx = 180 - 180 / k, my = 90 - 90 / k;
  return {k, lon: Math.min(mx, Math.max(-mx, v.lon)), lat: Math.min(my, Math.max(-my, v.lat))};
};
/** Encuadre automático: antes de 1500 (mundos regionales) la ventana de 70°×40° con más Estados con nombre — el
 *  Mediterráneo y Oriente Próximo en la Antigüedad, Mesopotamia y Egipto en el 3000 a. C., Europa en la Edad Media.
 *  Desde 1500 (imperios globales, mapas con cientos de pueblos menudos) el mundo entero. */
export const encuadreEpoca = (anio: number, fc: GeoJSON.FeatureCollection | null): Vista => {
  if (!fc || anio >= 1500) return MUNDO;
  const pts = fc.features.filter((f) => f.properties?.tipo === 'rotulo' && f.properties?.nombre && !f.properties?.cultura && !f.properties?.dup &&
    f.geometry?.type === 'Point').map((f) => (f.geometry as GeoJSON.Point).coordinates);
  if (pts.length < 3) return MUNDO;
  let mejor = {n: -1, lo: 0, la: 0};
  for (let lo = -180; lo <= 110; lo += 5) for (let la = -60; la <= 45; la += 5) {
    let n = 0;
    for (const [x, y] of pts) if (x >= lo && x <= lo + 70 && y >= la && y <= la + 40) n++;
    if (n > mejor.n) mejor = {n, lo, la};
  }
  return ajustar({lon: mejor.lo + 35, lat: mejor.la + 20, k: 360 / 70});
};

/** Rayado para lo ocupado o disputado (Crimea, Ucrania ocupada, Kosovo…) en la vista previa de Épocas. */
const rayado = (c: CanvasRenderingContext2D, oscuro: boolean) => {
  const t = document.createElement('canvas');
  t.width = t.height = 8;
  const g = t.getContext('2d');
  if (!g) return 'rgba(160,60,60,.5)';
  g.fillStyle = oscuro ? '#4a3434' : '#e9cfc8';
  g.fillRect(0, 0, 8, 8);
  g.strokeStyle = oscuro ? '#c97a6c' : '#a5483a';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(-2, 10);
  g.lineTo(10, -2);
  g.stroke();
  return c.createPattern(t, 'repeat') ?? 'rgba(160,60,60,.5)';
};

const pintarFronteras = (cv: HTMLCanvasElement, fc: GeoJSON.FeatureCollection | null, v: Vista = MUNDO, anio?: number) => {
  const en = idiomaActual() === 'en';
  const r = window.devicePixelRatio || 1;
  const W = cv.clientWidth || 800;
  const H = Math.round(W / 2);
  cv.width = Math.round(W * r);
  cv.height = Math.round(H * r);
  const c = cv.getContext('2d');
  if (!c) return;
  c.setTransform(r, 0, 0, r, 0, 0);
  const oscuro = document.documentElement.dataset.tema === 'oscuro';
  c.fillStyle = oscuro ? '#1b2530' : '#cfdde3';
  c.fillRect(0, 0, W, H);
  if (!fc) return;
  const e = (W / 360) * v.k;
  const x = (lon: number) => (lon - v.lon) * e + W / 2;
  const y = (lat: number) => (v.lat - lat) * e + H / 2;
  // Lo que cae fuera de la ventana no se dibuja (al acercar, el mapa entero sobra).
  const ven = {o: v.lon - 180 / v.k - 2, e: v.lon + 180 / v.k + 2, s: v.lat - 90 / v.k - 2, n: v.lat + 90 / v.k + 2};
  const anillos = (g: GeoJSON.Geometry): Anillo[][] =>
    g.type === 'Polygon' ? [g.coordinates as Anillo[]] : g.type === 'MultiPolygon' ? (g.coordinates as Anillo[][]) : [];
  const fuera = (an: Anillo) => {
    let o = 180, es = -180, s = 90, n = -90;
    for (const [lo, la] of an) {
      if (lo < o) o = lo;
      if (lo > es) es = lo;
      if (la < s) s = la;
      if (la > n) n = la;
    }
    return es < ven.o || o > ven.e || n < ven.s || s > ven.n;
  };
  for (const f of fc.features) {
    const pr = f.properties ?? {};
    const pols = anillos(f.geometry);
    if (!pols.length) continue;
    const id = String(pr.id ?? '');
    const sinNombre = !pr.es && !pr.en;
    c.beginPath();
    let algo = false;
    for (const pol of pols) {
      if (v.k > 1 && fuera(pol[0])) continue;
      algo = true;
      for (const an of pol) an.forEach(([lo, la], i) => (i ? c.lineTo(x(lo), y(la)) : c.moveTo(x(lo), y(la))));
    }
    if (!algo) continue;
    // Las culturas (sin Estado) más apagadas que los Estados, como en el mapa del editor.
    c.fillStyle = pr.disputa ? rayado(c, oscuro) : sinNombre ? (oscuro ? '#2a2f36' : '#e9e3d6')
      : `hsl(${tono(id)} ${pr.cultura ? (oscuro ? 12 : 18) : (oscuro ? 30 : 42)}% ${oscuro ? 38 : 72}%)`;
    c.fill('evenodd');
    c.strokeStyle = oscuro ? 'rgba(0,0,0,.55)' : 'rgba(70,50,30,.45)';
    c.lineWidth = Math.min(1.4, 0.6 + v.k * 0.05);
    c.stroke();
  }
  // Rótulos de las entidades más grandes a la vista (sin amontonar: se salta el que pisa a otro ya puesto). Al acercar
  // caben más y salen también los pequeños.
  const rot = fc.features.filter((f) => f.properties?.tipo === 'rotulo' && f.geometry.type === 'Point' && f.properties?.nombre && !f.properties?.dup)
    .filter((f) => {
      const [lo, la] = (f.geometry as GeoJSON.Point).coordinates;
      return lo >= ven.o && lo <= ven.e && la >= ven.s && la <= ven.n;
    })
    .sort((a, b) => (Number(b.properties?.area) || 0) - (Number(a.properties?.area) || 0));
  const puestos: [number, number, number, number][] = [];
  c.font = `600 ${Math.max(10, Math.round(W / 95))}px system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const f of rot.slice(0, 90)) {
    const [lo, la] = (f.geometry as GeoJSON.Point).coordinates;
    const t = String((en && f.properties?.nombre_en) || f.properties?.nombre).toUpperCase();
    const w = c.measureText(t).width + 6;
    const h = Math.max(12, W / 80);
    const cx = x(lo), cy = y(la);
    const caja: [number, number, number, number] = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
    if (puestos.some((p) => caja[0] < p[2] && caja[2] > p[0] && caja[1] < p[3] && caja[3] > p[1])) continue;
    puestos.push(caja);
    c.lineWidth = 3;
    c.lineJoin = 'round';
    c.strokeStyle = oscuro ? 'rgba(0,0,0,.75)' : 'rgba(255,255,255,.85)';
    c.strokeText(t, cx, cy);
    c.fillStyle = oscuro ? '#f2ece2' : '#2b2118';
    c.fillText(t, cx, cy);
  }
  // Año grande arriba a la izquierda: se ve de un vistazo de qué año son las fronteras.
  if (anio != null) {
    const txt = textoAnio(anio, en ? 'en' : 'es');
    c.font = `800 ${Math.max(22, Math.round(W / 14))}px system-ui, sans-serif`;
    c.textAlign = 'left';
    c.textBaseline = 'top';
    c.lineWidth = 6;
    c.strokeStyle = oscuro ? 'rgba(0,0,0,.8)' : 'rgba(255,255,255,.9)';
    c.strokeText(txt, 14, 10);
    c.fillStyle = oscuro ? '#f2ece2' : '#1f1812';
    c.fillText(txt, 14, 10);
  }
};

export const iniciarHistoria = (o: Opciones) => {
  const capa = document.getElementById('historia');
  if (!capa) return;
  let montada = false;
  const montar = () => {
    if (montada) return;
    montada = true;
    const cont = crear('div', 'gal-contenedor his-contenedor');
    const cab = crear('div', 'gal-cabecera');
    const textos = crear('div', 'gal-textos');
    textos.append(crear('h1', '', 'Historia'),
      crear('p', 'gal-sub', 'Fronteras de cualquier época, batallas listas para abrir, líderes y arsenales por país. Los ejércitos de época se piden al chat, en formación.'));
    cab.append(textos);
    const indice = crear('nav', 'his-indice');
    indice.setAttribute('aria-label', 'Secciones de Historia');
    cont.append(cab, indice);
    const seccion = (id: string, titulo: string, sub: string) => {
      const s = crear('section', 'his-seccion');
      s.id = `his-${id}`;
      s.append(crear('h2', '', titulo), crear('p', 'gal-tenue his-sub', sub));
      const a = boton(titulo, 'gal-chip');
      a.addEventListener('click', () => s.scrollIntoView({behavior: 'smooth', block: 'start'}));
      indice.append(a);
      cont.append(s);
      return s;
    };

    // ── 1) Épocas ──────────────────────────────────────────────────────────────
    const sEpo = seccion('epocas', 'Épocas', 'Elige un año y mira cómo eran las fronteras del mundo. El botón «Usar estas fronteras…» pone esas fronteras en el mapa de tu proyecto: los países se pintan y se rotulan como en ese año, y se abre el editor.');
    const ayudaEpo = crear('p', 'gal-tenue his-sub his-ayuda-epoca', `De ${textoAnio(MIN)} a ${MAX}. Hasta 1994: historical-basemaps (GPL-3.0); de 2000 a 2026: Natural Earth (dominio público) con los cambios de cada año. Entre dos instantáneas se usa la más cercana. Lo ocupado o disputado (Crimea, territorios ocupados de Ucrania, Kosovo) va rayado, no como parte de otro país.`);
    ayudaEpo.id = 'his-ayuda-epoca';
    sEpo.append(ayudaEpo);
    const filaEpo = crear('div', 'his-fila');
    const desl = crear('input', 'his-deslizador');
    desl.type = 'range';
    desl.min = String(MIN);
    desl.max = String(MAX);
    desl.step = '1';
    desl.id = 'his-anio-deslizador';
    desl.setAttribute('aria-label', 'Año');
    const campo = crear('input', 'his-anio');
    campo.type = 'number';
    campo.min = String(MIN);
    campo.max = String(MAX);
    campo.id = 'his-anio';
    campo.title = 'Año (negativo = antes de Cristo; no hay año 0)';
    campo.setAttribute('aria-label', 'Año (negativo = a. C.)');
    const etiqueta = crear('span', 'his-etiqueta');
    etiqueta.id = 'his-anio-texto';
    const usar = boton('Usar estas fronteras en el mapa del proyecto', 'primario', 'Pone las fronteras de este año en toda la pieza (lo mismo que el desplegable «Época» de la barra) y abre el editor para que veas el resultado');
    usar.id = 'his-usar-epoca';
    filaEpo.append(desl, campo, etiqueta, usar);
    const hitos = crear('div', 'his-hitos');
    for (const a of [-323, -200, 100, 800, 1492, 1815, 1914, 1945, 1991, 2008, 2026]) {
      const b = boton(textoAnio(a), 'gal-chip');
      b.addEventListener('click', () => fijar(a));
      hitos.append(b);
    }
    const lienzo = crear('canvas', 'his-mapa');
    lienzo.id = 'his-mapa';
    lienzo.tabIndex = 0;
    lienzo.setAttribute('aria-label', 'Vista previa de las fronteras: rueda o +/− para acercar, arrastrar para desplazar');
    const marco = crear('div', 'his-marco');
    const mandos = crear('div', 'his-mandos');
    const mas = boton('+', '', 'Acercar');
    mas.id = 'his-zoom-mas';
    const menos = boton('−', '', 'Alejar');
    menos.id = 'his-zoom-menos';
    const enc = boton('⌖', '', 'Encuadrar la región con las entidades de ese año');
    enc.id = 'his-encuadrar';
    const mundo = boton('⤢', '', 'Mundo entero');
    mundo.id = 'his-mundo';
    mandos.append(mas, menos, enc, mundo);
    marco.append(lienzo, mandos);
    const estado = crear('p', 'gal-tenue his-estado');
    // Leyenda de la vista previa: qué es cada cosa y que mirar no cambia el proyecto.
    const leyenda = crear('div', 'his-leyenda-epoca');
    leyenda.id = 'his-leyenda-epoca';
    const muestra = (clase: string, texto: string) => {
      const sp = crear('span', 'his-ley-item');
      sp.append(crear('i', `his-ley-${clase}`), crear('span', '', texto));
      return sp;
    };
    leyenda.append(muestra('estado', 'Estado o territorio de ese año'), muestra('disputa', 'Ocupado o disputado'),
      crear('span', 'his-ley-nota', 'Vista previa: tu proyecto no cambia hasta que pulses el botón.'));
    sEpo.append(filaEpo, hitos, marco, leyenda, estado);
    let anio = 1815;
    let turno = 0;
    let ultimo: GeoJSON.FeatureCollection | null = null;
    let vista: Vista = MUNDO;
    let pendiente = 0;
    const redibujar = () => {
      if (pendiente) return;
      pendiente = requestAnimationFrame(() => {
        pendiente = 0;
        pintarFronteras(lienzo, ultimo, vista, ultimo ? Number(lienzo.dataset.pintado) : undefined);
      });
    };
    const ponerVista = (v: Vista) => {
      vista = ajustar(v);
      lienzo.dataset.zoom = vista.k.toFixed(2);
      lienzo.dataset.centro = `${vista.lon.toFixed(1)},${vista.lat.toFixed(1)}`;
      redibujar();
    };
    // Zoom hacia un punto del lienzo (px CSS): ese punto del mapa se queda bajo el cursor.
    const zoomEn = (factor: number, px?: number, py?: number) => {
      const W = lienzo.clientWidth || 800, H = W / 2;
      const e0 = (W / 360) * vista.k;
      const ax = px ?? W / 2, ay = py ?? H / 2;
      const lon = vista.lon + (ax - W / 2) / e0, lat = vista.lat - (ay - H / 2) / e0;
      const k = Math.min(KMAX, Math.max(1, vista.k * factor));
      const e1 = (W / 360) * k;
      ponerVista({k, lon: lon - (ax - W / 2) / e1, lat: lat + (ay - H / 2) / e1});
    };
    lienzo.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      const r = lienzo.getBoundingClientRect();
      zoomEn(Math.exp(-ev.deltaY * 0.0015), ev.clientX - r.left, ev.clientY - r.top);
    }, {passive: false});
    let arrastre: {x: number; y: number; v: Vista} | null = null;
    lienzo.addEventListener('pointerdown', (ev) => {
      arrastre = {x: ev.clientX, y: ev.clientY, v: vista};
      lienzo.setPointerCapture(ev.pointerId);
      lienzo.classList.add('his-arrastrando');
    });
    lienzo.addEventListener('pointermove', (ev) => {
      if (!arrastre) return;
      const e = ((lienzo.clientWidth || 800) / 360) * arrastre.v.k;
      ponerVista({k: arrastre.v.k, lon: arrastre.v.lon - (ev.clientX - arrastre.x) / e, lat: arrastre.v.lat + (ev.clientY - arrastre.y) / e});
    });
    const soltar = () => {
      arrastre = null;
      lienzo.classList.remove('his-arrastrando');
    };
    lienzo.addEventListener('pointerup', soltar);
    lienzo.addEventListener('pointercancel', soltar);
    lienzo.addEventListener('dblclick', (ev) => {
      const r = lienzo.getBoundingClientRect();
      zoomEn(2, ev.clientX - r.left, ev.clientY - r.top);
    });
    lienzo.addEventListener('keydown', (ev) => {
      const paso = 40 / ((lienzo.clientWidth || 800) / 360) / vista.k;
      const mov: Record<string, [number, number]> = {ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, paso], ArrowDown: [0, -paso]};
      if (ev.key === '+' || ev.key === '=') zoomEn(1.5);
      else if (ev.key === '-') zoomEn(1 / 1.5);
      else if (mov[ev.key]) ponerVista({...vista, lon: vista.lon + mov[ev.key][0], lat: vista.lat + mov[ev.key][1]});
      else return;
      ev.preventDefault();
    });
    mas.addEventListener('click', () => zoomEn(1.5));
    menos.addEventListener('click', () => zoomEn(1 / 1.5));
    enc.addEventListener('click', () => ponerVista(encuadreEpoca(anioConDatos(anio), ultimo)));
    mundo.addEventListener('click', () => ponerVista(MUNDO));
    const fijar = (a: number) => {
      a = Math.round(Math.min(MAX, Math.max(MIN, a || 1)));
      if (a === 0) a = 1;
      anio = a;
      desl.value = campo.value = String(a);
      const d = anioConDatos(a);
      etiqueta.textContent = d === a ? textoAnio(a) : `${textoAnio(a)} → fronteras de ${textoAnio(d)}`;
      usar.textContent = `Usar estas fronteras de ${textoAnio(d)} en el mapa del proyecto`;
      usar.dataset.anio = String(d);
      lienzo.dataset.anio = String(d);
      const mio = ++turno;
      estado.textContent = 'Cargando fronteras…';
      void geojsonEpoca(a).then((fc) => {
        if (mio !== turno) return;
        // Encuadre automático al cambiar de instantánea (no al mover el año dentro de la misma, para no perder el zoom).
        const nueva = lienzo.dataset.pintado !== String(d);
        ultimo = fc;
        lienzo.dataset.pintado = String(d);
        if (nueva) ponerVista(encuadreEpoca(d, fc));
        else redibujar();
        const n = fc ? new Set(fc.features.filter((f) => f.properties?.es).map((f) => f.properties?.id)).size : 0;
        estado.textContent = fc ? `${textoAnio(d)}: ${n} entidades con nombre. Fronteras aproximadas.` : 'No se pudieron cargar las fronteras de ese año.';
        lienzo.dataset.listo = fc ? '1' : '0';
      });
    };
    desl.addEventListener('input', () => fijar(Number(desl.value)));
    campo.addEventListener('change', () => fijar(Number(campo.value)));
    usar.addEventListener('click', () => o.usarEpoca(anio));
    // Ver los nombres en el otro idioma sin tocar el año.
    window.addEventListener('ee-idioma', () => ultimo && redibujar());
    new ResizeObserver(() => ultimo && redibujar()).observe(lienzo);
    fijar(anio);

    // ── 2) Batallas ────────────────────────────────────────────────────────────
    // Datos: public/batallas/batallas.json (la misma lista que monta la herramienta batalla_historica del chat). Cada una
    // tiene su proyecto 16:9 y 9:16 ya revisado (scripts/plantillas/proyectos). «Abrir» lo carga con el cabezal en el
    // despliegue (11,5 s), donde se ven los dos ejércitos en el campo.
    const sBat = seccion('batallas', 'Batallas', 'Plantilla «Batalla histórica»: mapa de época, despliegue con piezas de época, maniobra y desenlace con las cifras de las fuentes. Ábrela y edítala.');
    let formato: Formato = '16x9';
    let periodo = '';
    let lista: Batalla[] = [];
    const fmt = crear('div', 'gal-formatos');
    fmt.setAttribute('role', 'group');
    fmt.setAttribute('aria-label', 'Formato');
    const filtroBat = crear('div', 'his-fila');
    const buscarBat = crear('input', 'gal-buscar gal-buscar-compacto his-buscar');
    buscarBat.type = 'search';
    buscarBat.id = 'his-buscar-batalla';
    buscarBat.placeholder = 'Buscar batalla o bando…';
    buscarBat.setAttribute('aria-label', 'Buscar batalla');
    const periodos = crear('div', 'gal-formatos his-periodos');
    periodos.setAttribute('role', 'group');
    periodos.setAttribute('aria-label', 'Época');
    filtroBat.append(buscarBat, periodos);
    const rejBat = crear('div', 'gal-rejilla his-batallas');
    const otra = crear('p', 'gal-tenue his-otra');
    const pedir = boton('Pedir otra batalla al chat', 'gal-chip', 'Escribe el pedido en el chat de Claude: monta la batalla con batalla_historica');
    pedir.id = 'his-pedir-batalla';
    pedir.addEventListener('click', () => o.pedirAlChat(en() ? 'Create the Battle of Stalingrad (sources for every figure)' : 'Crea la batalla de Stalingrado (con fuente de cada cifra)'));
    otra.append(crear('span', '', '¿Otra batalla? El chat la monta con la misma plantilla y cifras de fuentes. '), pedir);
    const PERIODOS: [string, string][] = [['', 'Todas'], ['antiguedad', 'Antigüedad'], ['medieval', 'Edad Media'], ['moderna', 'Edad Moderna']];
    const norm = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const pintarBatallas = () => {
      fmt.replaceChildren(...(['16x9', '9x16'] as Formato[]).map((f) => {
        const b = boton(f === '16x9' ? '▭ 16:9' : '▯ 9:16', 'gal-chip', f === '16x9' ? 'Horizontal (YouTube)' : 'Vertical (Reels, TikTok, Shorts)');
        b.dataset.formato = f;
        b.setAttribute('aria-pressed', String(f === formato));
        b.addEventListener('click', () => {
          formato = f;
          pintarBatallas();
        });
        return b;
      }));
      periodos.replaceChildren(...PERIODOS.map(([id, nombre]) => {
        const b = boton(nombre, 'gal-chip');
        b.dataset.periodo = id;
        b.setAttribute('aria-pressed', String(id === periodo));
        b.addEventListener('click', () => {
          periodo = id;
          pintarBatallas();
        });
        return b;
      }));
      const q = norm(buscarBat.value.trim());
      const vistas = lista.filter((bt) => (!periodo || bt.periodo === periodo) &&
        (!q || norm([bt.ficha.es.nombre, bt.ficha.en.nombre, bt.ficha.es.bandos, bt.ficha.en.bandos, bt.ficha.es.anio, bt.ficha.en.anio].join(' ')).includes(q)));
      rejBat.dataset.total = String(vistas.length);
      if (!vistas.length) return rejBat.replaceChildren(vacioGaleria(lista.length ? 'Ninguna batalla con ese filtro.' : 'Cargando batallas…', !lista.length));
      rejBat.replaceChildren(...vistas.map((bt) => {
        const d = en() ? bt.ficha.en : bt.ficha.es;
        const t = crear('article', 'gal-tarjeta his-batalla');
        t.dataset.batalla = bt.id;
        t.title = `${d.nombre}, ${d.anio}`;
        const mini = crear('div', `gal-mini his-mini-${formato}`);
        // Con la interfaz en inglés, la portada EN (scripts/miniaturas-en.mjs); si no hay, la española.
        const base = `../docs/img/portadas/${bt.id}-${formato}`;
        const src = (en() ? PORTADAS[`${base}.en.jpg`] : '') || PORTADAS[`${base}.jpg`];
        if (src) {
          const img = crear('img', 'gal-mini-h his-portada');
          img.src = src;
          img.alt = `${d.nombre} (${formato === '16x9' ? '16:9' : '9:16'})`;
          img.loading = 'lazy';
          mini.append(img);
        }
        const cuerpo = crear('div', 'gal-cuerpo');
        const abrir = boton('Abrir', 'primario', `Carga ${d.nombre} en el editor (${formato === '16x9' ? '16:9' : '9:16'})`);
        abrir.dataset.abrir = bt.id;
        const carga = PROYECTOS[`../scripts/plantillas/proyectos/${bt.proyecto ?? `batalla-historica-${bt.id}`}.${formato}.json`];
        if (!carga) {
          abrir.disabled = true;
          abrir.title = 'Sin proyecto revisado todavía: pídesela al chat';
        }
        abrir.addEventListener('click', async () => {
          if (!carga) return;
          abrir.disabled = true;
          try {
            // Con la interfaz en inglés, la batalla entra como proyecto en inglés (títulos, rótulos, leyenda, cifras, mapa).
            const datos = structuredClone(await carga());
            o.abrirProyecto(en() ? proyectoEnIngles(datos, await cargarTablaEscenarios()) : datos, MOMENTO_BATALLA);
          } finally {
            abrir.disabled = false;
          }
        });
        const acc = crear('div', 'gal-acciones');
        acc.append(abrir);
        // Nombre, año y bandos ya en el idioma de la interfaz: el traductor de nodos no los toca.
        const h3 = crear('h3', '', d.nombre);
        // Sitio incierto (Gaugamela, Zama): la ficha lo dice, con la nota de por qué.
        const aprox = bt.lugar?.aproximada ? ` · ${en() ? 'approximate location' : 'ubicación aproximada'}` : '';
        const tesis = crear('p', 'gal-tesis', `${d.anio} · ${d.bandos}${aprox}`);
        if (aprox && bt.lugar?.nota) tesis.title = bt.lugar.nota[en() ? 'en' : 'es'];
        h3.dataset.noTraducir = tesis.dataset.noTraducir = '';
        cuerpo.append(h3, tesis, acc);
        mini.addEventListener('click', () => abrir.click());
        t.append(mini, cuerpo);
        return t;
      }));
    };
    buscarBat.addEventListener('input', pintarBatallas);
    pintarBatallas();
    void cargarBatallas().then((b) => {
      lista = b;
      pintarBatallas();
    });
    window.addEventListener('ee-idioma', pintarBatallas);
    sBat.append(fmt, filtroBat, rejBat, otra);

    // ── 3) Personajes ──────────────────────────────────────────────────────────
    const sPer = seccion('personajes', 'Personajes', 'Jefes de Estado y de Gobierno desde 1900 (Wikidata). Retratos solo con licencia libre de Wikimedia Commons; sin ella, silueta. Añade un año («Churchill 1942») para el cargo de entonces.');
    const buscar = crear('input', 'gal-buscar gal-buscar-compacto his-buscar');
    buscar.type = 'search';
    buscar.id = 'his-buscar-personaje';
    buscar.placeholder = 'Churchill, De Gaulle, Mao, Perón…';
    buscar.setAttribute('aria-label', 'Buscar personaje');
    const cuenta = crear('span', 'gal-tenue');
    const filaPer = crear('div', 'his-fila');
    filaPer.append(buscar, cuenta);
    const rejPer = crear('div', 'his-personajes');
    sPer.append(filaPer, rejPer);
    void cargarPersonajes().then((c) => (cuenta.textContent = c ? `${c.personas.length} líderes en el catálogo` : 'Catálogo no disponible'));
    let turnoP = 0;
    const buscarYa = async () => {
      const m = /\b(1[89]\d\d|20\d\d)\b/.exec(buscar.value);
      const q = buscar.value.replace(/\b(1[89]\d\d|20\d\d)\b/, '').trim();
      const mio = ++turnoP;
      const res = q.length >= 2 ? await buscarEnCatalogo(q, m ? Number(m[1]) : null) : [];
      if (mio !== turnoP) return;
      if (q.length >= 2 && !res.length) return rejPer.replaceChildren(vacioGaleria('Nadie con ese nombre en el catálogo.'));
      rejPer.replaceChildren(...res.map((f) => {
        const d = datosTarjeta(f);
        const t = crear('article', 'his-ficha');
        const foto = crear('div', 'his-foto');
        if (d.retrato) {
          const img = crear('img');
          img.src = d.retrato.url;
          img.alt = f.nombre;
          img.loading = 'lazy';
          img.referrerPolicy = 'no-referrer';
          img.onerror = () => img.remove();
          foto.append(img);
        }
        const txt = crear('div', 'his-ficha-txt');
        const cargo = crear('small', '', en() ? `${cargoEn(d.cargo)} · ${aniosEn(d.anios)}${d.pais ? ` · ${d.pais}` : ''}`
          : `${d.cargo} · ${d.anios}${d.pais ? ` · ${d.pais}` : ''}`);
        cargo.dataset.noTraducir = '';
        const nombre = crear('b', '', f.nombre);
        nombre.dataset.noTraducir = ''; // nombre propio (etiqueta de Wikidata)
        txt.append(nombre, cargo,
          crear('small', 'gal-tenue', d.retrato ? `Retrato: ${d.retrato.licencia}` : 'Sin retrato libre: silueta'));
        const b = boton('Añadir al proyecto', 'his-anadir', 'Añade su tarjeta en el cabezal del editor, anclada a la capital de su país');
        b.dataset.qid = f.qid;
        b.addEventListener('click', async () => {
          b.disabled = true;
          try {
            await o.anadirPersonaje(f);
            confirmarBoton(b);
          } finally {
            b.disabled = false;
          }
        });
        t.append(foto, txt, b);
        return t;
      }));
    };
    buscar.addEventListener('input', () => void buscarYa());
    window.addEventListener('ee-idioma', () => void buscarYa());

    // ── 4) Arsenal por país ────────────────────────────────────────────────────
    const sArs = seccion('arsenal', 'Arsenal por país', 'Una pieza 3D por categoría (caza, carro, buque, misil, defensa y, si los tiene, helicóptero, submarino, dron y bombardero), en fila junto a la capital y con la pintura del país. «≈» = pieza parecida.');
    const sel = crear('select', 'his-select');
    sel.id = 'his-arsenal-pais';
    sel.setAttribute('aria-label', 'País');
    // Países en el idioma de la interfaz (src/catalogo3d-en.ts, PAISES), por orden alfabético de ese idioma.
    const pintarPaises = () => {
      const valor = sel.value;
      const nombre = (iso: string, es: string) => (en() ? PAISES[iso]?.[1].replace(/^the /, '') ?? es : es);
      sel.replaceChildren(...Object.entries(ARSENALES.paises).map(([iso, a]) => [iso, nombre(iso, a.nombre)])
        .sort((x, y) => x[1].localeCompare(y[1], en() ? 'en' : 'es')).map(([iso, n]) => new Option(`${n} (${iso})`, iso)));
      if (valor) sel.value = valor;
    };
    pintarPaises();
    window.addEventListener('ee-idioma', pintarPaises);
    const colocar = boton('Colocar arsenal', 'primario');
    colocar.id = 'his-colocar-arsenal';
    colocar.addEventListener('click', () => {
      o.colocarArsenal(sel.value);
      confirmarBoton(colocar, '✓ Colocado');
    });
    const filaArs = crear('div', 'his-fila');
    filaArs.append(sel, colocar, crear('span', 'gal-tenue', `${Object.keys(ARSENALES.paises).length} países`));
    sArs.append(filaArs);

    cont.append(crear('p', 'ciu-pie gal-tenue', 'Fronteras: historical-basemaps (GPL-3.0) y Natural Earth (dominio público). Personajes: Wikidata y Wikimedia Commons. Arsenales: servidor/datos/arsenales.json. Batallas: public/batallas/batallas.json (fuente de cada cifra en la batalla).'));
    capa.append(cont);
  };
  document.addEventListener('ee-vista', (ev) => {
    if ((ev as CustomEvent).detail === 'historia') montar();
  });
  if (!capa.hidden) montar();
};
