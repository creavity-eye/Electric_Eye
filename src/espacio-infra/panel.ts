// Pestaña «Cosmódromos» (Infraestructura espacial, docs/INFRAESTRUCTURA-ESPACIAL.md): puertos espaciales y plataformas
// de todas las naciones con su estado en 2026 (Launch Library 2), cohetes por país con medidas y fuente, e
// infraestructura de la Guerra Fría (URSS y EE. UU.). Buscar, filtrar por nación, estado y época, monitorear
// (lanzamientos 2025–2026 y programados), «Ver en el mapa», «Simular lanzamiento desde aquí» (misión de Starship con el
// cohete de la plataforma) y «Ver en Objetos» (pieza 3D separable). Los proyectos los arma servidor/espacio-infra-proyecto.mjs,
// el mismo módulo que usa el MCP. Textos en el idioma de la interfaz (data-no-traducir) y repintado con «ee-idioma».
import './panel.css';
import {coheteParaPlataforma, proyectoLanzamiento, proyectoPuerto, proyectoSitioGuerraFria, rumboDe} from '../../servidor/espacio-infra-proyecto.mjs';
import {idiomaActual} from '../i18n';
import type {Proyecto} from '../proyecto';

type Doble = {es: string; en: string};
type Pad = {id: string; ll2: number; nombre: Doble; en: [number, number]; precision: string; estado: string; confirmado: boolean;
  lanzamientos: Record<string, number>; ultimo: string | null; proximos: number; siguiente: string | null; cohetes: string[]; nota?: Doble; wiki?: string};
type Puerto = {id: string; nombre: Doble; pais: string; operador: Doble; territorio?: Doble; en: [number, number]; estado: string;
  lanzamientos: Record<string, number>; proximos: number; cohetes: string[]; plataformas: Pad[]; fuente: Doble};
type Cohete = {clave: string; nombre: Doble; pais: string; estado: string; epocas: string[]; fabricante: string; primerVuelo: number | null;
  ultimoVuelo?: number; alto: number | null; diametro: number | null; fuentes: Doble[]; modelo: boolean; pieza: string | null; motivo?: Doble; nota?: Doble;
  lanzamientos: Record<string, number>};
type Sitio = {id: string; pais: string; tipo: string; tipoNombre: Doble; nombre: Doble; en: [number, number]; precision: string; anos: [number, number | null];
  cohetes: string[]; hecho: Doble; fuente: Doble; verificacion?: {estado: string; url: string | null; nota: Doble}};
type Datos = {consulta: string; anio: number; fuentes: Record<string, Doble>; naciones: Record<string, Doble & {iso: string}>;
  estados: Record<string, Doble>; tipos: Record<string, Doble>; puertos: Puerto[]; cohetes: Cohete[]; guerraFria: Sitio[]};

interface Opciones {
  abrirProyecto: (datos: Proyecto, momento?: number) => void;
  pedirAlChat: (texto: string) => void;
  verObjeto: (clave: string) => void;
}

const en = () => idiomaActual() === 'en';
const T = (es: string, ing: string) => (en() ? ing : es);
const L = (d?: Doble | null) => (d ? (en() ? d.en : d.es) : '');
const crear = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const n = document.createElement(tag);
  if (clase) n.className = clase;
  if (texto) n.textContent = texto;
  return n;
};
const boton = (texto: string, clase = '', titulo = '') => {
  const b = crear('button', clase, texto);
  b.type = 'button';
  if (titulo) b.title = titulo;
  return b;
};
const num = (x: number | null | undefined, dec = 1) => (x == null ? '—' : x.toLocaleString(en() ? 'en-US' : 'es-ES', {maximumFractionDigits: dec}));
const fecha = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString(en() ? 'en-GB' : 'es-ES', {day: 'numeric', month: 'short', year: 'numeric'}) : '—');
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const coord = ([lon, lat]: [number, number]) => `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(4)}° ${lon >= 0 ? 'E' : (en() ? 'W' : 'O')}`;
const SVGNS = 'http://www.w3.org/2000/svg';

/** Color de cada estado (con texto siempre al lado: el color nunca es la única señal). */
const COLOR_ESTADO: Record<string, string> = {activa: '#2F8A4C', 'activa-2025': '#3A7CA5', preparacion: '#B7791F', construccion: '#7A5AA6', espera: '#8A8580', inactiva: '#5B5650'};
const COLOR_BLOQUE: Record<string, string> = {SUN: '#C0392B', USA: '#2E5C9A'};
const ESTADO_COHETE: Record<string, Doble> = {servicio: {es: 'En servicio', en: 'In service'}, desarrollo: {es: 'En desarrollo', en: 'In development'}, retirado: {es: 'Retirado', en: 'Retired'}};

/** Forma del símbolo por tipo de sitio de la Guerra Fría (el color es el bloque; la forma, el tipo). */
const FORMA_TIPO: Record<string, string> = {plataforma: 'circulo', cosmodromo: 'anillo', poligono: 'rombo', silos: 'cuadrado', museo: 'estrella', radar: 'triangulo', mando: 'hexagono'};
/** Nombres cortos para rotular el mapa (ES/EN). */
const CORTO: Record<string, Doble> = {
  'cabo-canaveral': {es: 'Cabo Cañaveral', en: 'Cape Canaveral'}, kennedy: {es: 'Kennedy', en: 'Kennedy'}, vandenberg: {es: 'Vandenberg', en: 'Vandenberg'},
  jiuquan: {es: 'Jiuquan', en: 'Jiuquan'}, wenchang: {es: 'Wenchang', en: 'Wenchang'}, mahia: {es: 'Mahia (Rocket Lab)', en: 'Mahia (Rocket Lab)'},
  taiyuan: {es: 'Taiyuan', en: 'Taiyuan'}, xichang: {es: 'Xichang', en: 'Xichang'}, plesetsk: {es: 'Plesetsk', en: 'Plesetsk'}, haiyang: {es: 'Haiyang (mar)', en: 'Haiyang (sea)'},
  kourou: {es: 'Kurú', en: 'Kourou'}, baikonur: {es: 'Baikonur', en: 'Baikonur'}, 'corn-ranch': {es: 'Corn Ranch', en: 'Corn Ranch'}, sriharikota: {es: 'Sriharikota', en: 'Sriharikota'},
  starbase: {es: 'Starbase', en: 'Starbase'}, wallops: {es: 'Wallops', en: 'Wallops'}, tanegashima: {es: 'Tanegashima', en: 'Tanegashima'}, vostochny: {es: 'Vostochni', en: 'Vostochny'},
  naro: {es: 'Naro', en: 'Naro'}, andoya: {es: 'Andøya', en: 'Andøya'}, aire: {es: 'Kwajalein', en: 'Kwajalein'}, alcantara: {es: 'Alcántara', en: 'Alcântara'},
  kii: {es: 'Kii', en: 'Kii'}, bowen: {es: 'Bowen', en: 'Bowen'}, palmachim: {es: 'Palmajim', en: 'Palmachim'}, tonghae: {es: 'Tonghae', en: 'Tonghae'},
  shahrud: {es: 'Shahrud', en: 'Shahrud'}, kulasekarapattinam: {es: 'Kulasekarapattinam', en: 'Kulasekarapattinam'}, esrange: {es: 'Esrange', en: 'Esrange'},
  uchinoura: {es: 'Uchinoura', en: 'Uchinoura'}, 'jeju-mar': {es: 'Jeju (mar)', en: 'Jeju (sea)'}, sohae: {es: 'Sohae', en: 'Sohae'}, etlaq: {es: 'Etlaq', en: 'Etlaq'},
  semnan: {es: 'Semnán', en: 'Semnan'}, saxavord: {es: 'SaxaVord', en: 'SaxaVord'},
  'gf-baikonur-1-5': {es: 'Baikonur', en: 'Baikonur'}, 'gf-plesetsk': {es: 'Plesetsk', en: 'Plesetsk'}, 'gf-kapustin-yar': {es: 'Kapustin Yar', en: 'Kapustin Yar'},
  'gf-dombarovski': {es: 'Dombarovski', en: 'Dombarovsky'}, 'gf-uzhur': {es: 'Uzhur', en: 'Uzhur'}, 'gf-kartaly': {es: 'Kartaly', en: 'Kartaly'},
  'gf-tatishchevo': {es: 'Tatíshchevo', en: 'Tatishchevo'}, 'gf-sary-shagan': {es: 'Sary Shagán', en: 'Sary Shagan'}, 'gf-duga': {es: 'Duga (Chernóbil-2)', en: 'Duga (Chernobyl-2)'},
  'gf-lc-39a': {es: 'Cabo Cañaveral', en: 'Cape Canaveral'}, 'gf-slc-6': {es: 'Vandenberg', en: 'Vandenberg'}, 'gf-white-sands': {es: 'White Sands', en: 'White Sands'},
  'gf-wallops': {es: 'Wallops', en: 'Wallops'}, 'gf-malmstrom': {es: 'Malmstrom', en: 'Malmstrom'}, 'gf-minot': {es: 'Minot', en: 'Minot'}, 'gf-warren': {es: 'F. E. Warren', en: 'F. E. Warren'},
  'gf-grand-forks': {es: 'Grand Forks', en: 'Grand Forks'}, 'gf-whiteman': {es: 'Whiteman', en: 'Whiteman'}, 'gf-ellsworth': {es: 'Ellsworth', en: 'Ellsworth'},
  'gf-minuteman-nhs': {es: 'Minuteman (museo)', en: 'Minuteman (museum)'}, 'gf-titan-museum': {es: 'Museo Titan', en: 'Titan Museum'}, 'gf-safeguard': {es: 'Safeguard', en: 'Safeguard'},
  'gf-cheyenne': {es: 'NORAD (Cheyenne)', en: 'NORAD (Cheyenne)'}, 'gf-kwajalein': {es: 'Kwajalein', en: 'Kwajalein'}, 'gf-johnston': {es: 'Atolón Johnston', en: 'Johnston Atoll'},
};
/** Rótulo de un grupo, por su miembro principal (Baikonur 1/5 encabeza los cuatro sitios de Baikonur, etc.). */
const CORTO_GRUPO: Record<string, Doble> = {'gf-lc-39a': {es: 'Cabo Cañaveral y KSC', en: 'Cape Canaveral & KSC'}, 'cabo-canaveral': {es: 'Cabo Cañaveral y KSC', en: 'Cape Canaveral & KSC'},
  'gf-malmstrom': {es: 'Silos Minuteman', en: 'Minuteman silos'}};
/** Prioridad de rótulo en la Guerra Fría (los sitios que hay que reconocer de un vistazo, primero). */
const PRIO_GF: Record<string, number> = {'gf-baikonur-1-5': 100, 'gf-lc-39a': 99, 'gf-plesetsk': 90, 'gf-slc-6': 88, 'gf-kapustin-yar': 86, 'gf-white-sands': 84,
  'gf-sary-shagan': 70, 'gf-cheyenne': 68, 'gf-kwajalein': 66, 'gf-johnston': 64, 'gf-duga': 62, 'gf-wallops': 60, 'gf-malmstrom': 58, 'gf-warren': 56,
  'gf-dombarovski': 54, 'gf-uzhur': 52, 'gf-tatishchevo': 50, 'gf-kartaly': 48, 'gf-minot': 46, 'gf-titan-museum': 44, 'gf-minuteman-nhs': 42, 'gf-safeguard': 40,
  'gf-grand-forks': 38, 'gf-whiteman': 36, 'gf-ellsworth': 34};

export const iniciarInfraEspacial = (o: Opciones) => {
  const capa = document.getElementById('cosmodromos');
  if (!capa) return;
  capa.dataset.noTraducir = '';
  // Lo que se teclea aquí (búsqueda) no llega a los atajos del editor.
  capa.addEventListener('keydown', (e) => e.stopPropagation());
  let datos: Datos | null = null;
  let mundo: {d: string; viewBox: string} | null = null;
  let epoca: 'actual' | 'guerra-fria' = 'actual';
  let pais = '';
  let estado = '';
  let texto = '';
  let sel = '';
  let formato: '16:9' | '9:16' = '16:9';
  let idiomaVideo: 'es' | 'en' | null = null;
  let estadoCohete = '';
  const cont = crear('div', 'gal-contenedor ei');
  capa.append(cont);
  const idiomaDelVideo = () => idiomaVideo ?? (en() ? 'en' : 'es');

  const puertosFiltrados = () => {
    if (!datos) return [];
    const q = norm(texto.trim());
    return datos.puertos.filter((p) => (!pais || p.pais === pais) && (!estado || p.plataformas.some((x) => x.estado === estado))
      && (!q || norm([p.nombre.es, p.nombre.en, p.id, ...p.plataformas.flatMap((x) => [x.nombre.es, x.nombre.en]), ...p.cohetes,
        ...p.cohetes.map((k) => datos!.cohetes.find((c) => c.clave === k)).flatMap((c) => (c ? [c.nombre.es, c.nombre.en] : []))].join(' ')).includes(q)));
  };
  const sitiosFiltrados = () => {
    if (!datos) return [];
    const q = norm(texto.trim());
    return datos.guerraFria.filter((s) => (!pais || s.pais === pais) && (!estado || s.tipo === estado)
      && (!q || norm([s.nombre.es, s.nombre.en, s.tipoNombre.es, s.tipoNombre.en, s.hecho.es, s.hecho.en].join(' ')).includes(q)));
  };
  const cohetesFiltrados = () => (datos?.cohetes ?? []).filter((c) => c.epocas.includes(epoca) && (!pais || c.pais === pais)
    && (!estadoCohete || c.estado === estadoCohete) && (!texto.trim() || norm(`${c.nombre.es} ${c.nombre.en} ${c.clave} ${c.fabricante}`).includes(norm(texto.trim()))));

  const abrir = (p: Record<string, unknown>, momento = 1) => o.abrirProyecto(p as unknown as Proyecto, momento);

  // ── Piezas de la interfaz ──
  const chip = (etiqueta: string, activo: boolean, al: () => void, extra: Partial<HTMLButtonElement> = {}) => {
    const b = boton(etiqueta, 'gal-chip');
    b.setAttribute('aria-pressed', String(activo));
    Object.assign(b, extra);
    b.addEventListener('click', al);
    return b;
  };
  const grupo = (etiqueta: string, hijos: HTMLElement[], id = '') => {
    const g = crear('div', 'ei-grupo');
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', etiqueta);
    if (id) g.id = id;
    g.append(crear('span', 'ei-etq', etiqueta), ...hijos);
    return g;
  };
  const insignia = (est: string, textoEst: string) => {
    const s = crear('span', 'ei-estado', textoEst);
    s.style.setProperty('--c', COLOR_ESTADO[est] ?? COLOR_BLOQUE[est] ?? '#8A8580');
    return s;
  };
  const kpi = (valor: string, etiqueta: string, nota = '') => {
    const k = crear('div', 'ei-kpi');
    k.append(crear('strong', 'ei-kpi-v', valor), crear('span', 'ei-kpi-e', etiqueta));
    if (nota) k.append(crear('span', 'ei-kpi-n', nota));
    return k;
  };

  // ── Mapa de atlas: costas con relieve suave, encuadre automático, rótulos sin solaparse, grupos con número ──────────
  // Equirrectangular (x = lon + 180, y = 90 − lat). El encuadre se ajusta a lo filtrado (la Guerra Fría llena el cuadro
  // con EE. UU. y la URSS) y un clic en un grupo acerca a él. Los rótulos y grupos se recalculan con el ancho real en
  // píxeles (ResizeObserver): mismo tamaño de letra en 16:9 y en 9:16.
  let zoomCaja: [number, number, number, number] | null = null;
  let hover = '';
  const ASPECTO = 360 / 150;
  const marcarHover = (id: string) => {
    hover = id;
    for (const g of capa.querySelectorAll<SVGGElement>('.ei-punto, .ei-grupo-mapa')) g.classList.toggle('hover', !!id && (g.dataset.id === id || (g.dataset.ids ?? '').split(' ').includes(id)));
    for (const b of capa.querySelectorAll<HTMLElement>('.ei-fila')) b.classList.toggle('hover', b.dataset.id === id);
    for (const t of capa.querySelectorAll<SVGTextElement>('.ei-rotulo')) t.classList.toggle('hover', !!id && (t.dataset.ids ?? '').split(' ').includes(id));
  };
  const pintarMapa = (marco: HTMLElement) => {
    marco.replaceChildren();
    type It = {id: string; en: [number, number]; color: string; r: number; forma: string; nombre: string; corto: string; prio: number; titulo: string};
    const its: It[] = epoca === 'actual'
      ? puertosFiltrados().map((p) => {
        const n = (p.lanzamientos[datos!.anio] ?? 0) + (p.lanzamientos[datos!.anio - 1] ?? 0);
        return {id: p.id, en: p.en, color: COLOR_ESTADO[p.estado], r: Math.max(4, Math.min(11, 3.6 + Math.sqrt(n) * 0.7)), forma: 'circulo', nombre: L(p.nombre),
          corto: L(CORTO[p.id]) || L(p.nombre).replace(/\s*\(.*?\)/g, ''), prio: n + (CORTO[p.id] ? 0.5 : 0), titulo: `${L(p.nombre)} · ${L(datos!.estados[p.estado])} · ${datos!.anio}: ${p.lanzamientos[datos!.anio] ?? 0}`};
      })
      : sitiosFiltrados().map((s) => ({id: s.id, en: s.en, color: COLOR_BLOQUE[s.pais] ?? '#8A8580', r: 5.5, forma: FORMA_TIPO[s.tipo] ?? 'circulo', nombre: L(s.nombre),
        corto: L(CORTO[s.id]) || L(s.nombre).replace(/\s*\(.*?\)/g, ''), prio: PRIO_GF[s.id] ?? 0, titulo: `${L(s.nombre)} · ${L(s.tipoNombre)} · ${s.anos[0]}–${s.anos[1] ?? T('hoy', 'today')}`}));
    const xy = ([lon, lat]: [number, number]) => [lon + 180, 90 - lat] as [number, number];
    // Encuadre: lo filtrado con margen, al aspecto del cuadro; mínimo 40° de ancho.
    const caja = (): [number, number, number, number] => {
      if (zoomCaja) return zoomCaja;
      if (!its.length) return [0, 0, 360, 150];
      const xs = its.map((i) => xy(i.en)[0]);
      const ys = its.map((i) => xy(i.en)[1]);
      let [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const mx = Math.max(8, (x1 - x0) * 0.08);
      const my = Math.max(6, (y1 - y0) * 0.12);
      [x0, x1, y0, y1] = [x0 - mx, x1 + mx, y0 - my, y1 + my];
      let w = Math.max(40, x1 - x0);
      let h = Math.max(w / ASPECTO, y1 - y0);
      w = h * ASPECTO;
      if (w > 360) { w = 360; h = 150; }
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const bx = Math.min(Math.max(cx - w / 2, 0), 360 - w);
      const by = Math.min(Math.max(cy - h / 2, 0), 150 - h);
      return [bx, by, w, h];
    };
    const [vx, vy, vw, vh] = caja();
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vh}`);
    svg.setAttribute('class', 'ei-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', epoca === 'actual' ? T('Mapa de puertos espaciales por estado', 'Map of spaceports by status')
      : T('Mapa de sitios de la Guerra Fría por tipo', 'Map of Cold War sites by type'));
    const nodo = (tag: string, at: Record<string, string | number>, padre: Element = svg) => {
      const e = document.createElementNS(SVGNS, tag);
      for (const [k, v] of Object.entries(at)) e.setAttribute(k, String(v));
      padre.append(e);
      return e;
    };
    // Defs: degradado del mar, sombra de costa y relieve suave (ruido iluminado, recortado a la tierra).
    const defs = nodo('defs', {});
    const uid = `ei${epoca}`;
    const mar = nodo('radialGradient', {id: `${uid}-mar`, cx: '50%', cy: '40%', r: '75%'}, defs);
    nodo('stop', {offset: '0%', style: 'stop-color: var(--ei-mar-1)'}, mar);
    nodo('stop', {offset: '100%', style: 'stop-color: var(--ei-mar-2)'}, mar);
    const fr = nodo('filter', {id: `${uid}-relieve`, x: 0, y: 0, width: 1, height: 1}, defs);
    // Textura de papel de atlas muy suave (≈ 12 %): da grano sin parecer arrugado.
    nodo('feTurbulence', {type: 'fractalNoise', baseFrequency: 1.4, numOctaves: 2, seed: 7, result: 'ruido'}, fr);
    const luz = nodo('feDiffuseLighting', {in: 'ruido', 'surface-scale': 0.35, 'lighting-color': '#fff', result: 'luz'}, fr);
    nodo('feDistantLight', {azimuth: 315, elevation: 60}, luz);
    nodo('feComposite', {in: 'luz', in2: 'SourceGraphic', operator: 'in', result: 'rel'}, fr);
    nodo('feComposite', {in: 'SourceGraphic', in2: 'rel', operator: 'arithmetic', k1: 0.12, k2: 0.88, k3: 0, k4: 0}, fr);
    const so = nodo('filter', {id: `${uid}-costa`, x: -0.05, y: -0.05, width: 1.1, height: 1.1}, defs);
    nodo('feDropShadow', {dx: 0, dy: 0.25, stdDeviation: 0.5, style: 'flood-color: var(--ei-sombra)', 'flood-opacity': 0.55}, so);
    nodo('rect', {x: 0, y: 0, width: 360, height: 150, fill: `url(#${uid}-mar)`});
    for (let lon = -180; lon <= 180; lon += 15) nodo('line', {x1: lon + 180, x2: lon + 180, y1: 0, y2: 150, class: 'ei-reticula'});
    for (let lat = -60; lat <= 90; lat += 15) nodo('line', {x1: 0, x2: 360, y1: 90 - lat, y2: 90 - lat, class: lat === 0 ? 'ei-reticula ecuador' : 'ei-reticula'});
    if (mundo) {
      nodo('path', {d: mundo.d, class: 'ei-costa-halo', filter: `url(#${uid}-costa)`});
      nodo('path', {d: mundo.d, class: 'ei-tierra', filter: `url(#${uid}-relieve)`});
      nodo('path', {d: mundo.d, class: 'ei-costa'});
    }
    const capaPuntos = nodo('g', {class: 'ei-capa-puntos'});
    const capaRot = nodo('g', {class: 'ei-capa-rotulos', 'aria-hidden': 'true'});
    const simbolo = (padre: Element, forma: string, r: number, color: string) => {
      const a = {fill: color, class: 'ei-simbolo'};
      if (forma === 'cuadrado') return nodo('rect', {...a, x: -r * 0.85, y: -r * 0.85, width: r * 1.7, height: r * 1.7, rx: r * 0.2}, padre);
      if (forma === 'rombo') return nodo('path', {...a, d: `M0 ${-r * 1.15}L${r * 1.15} 0L0 ${r * 1.15}L${-r * 1.15} 0Z`}, padre);
      if (forma === 'triangulo') return nodo('path', {...a, d: `M0 ${-r * 1.15}L${r * 1.05} ${r * 0.75}L${-r * 1.05} ${r * 0.75}Z`}, padre);
      if (forma === 'anillo') {
        const g = nodo('g', {}, padre);
        nodo('circle', {...a, r}, g);
        nodo('circle', {r: r * 0.45, fill: '#fff', class: 'ei-hueco'}, g);
        return g;
      }
      if (forma === 'estrella') {
        const d = Array.from({length: 10}, (_, i) => { const rr = i % 2 ? r * 0.5 : r * 1.2; const a2 = -Math.PI / 2 + (i * Math.PI) / 5; return `${i ? 'L' : 'M'}${(rr * Math.cos(a2)).toFixed(2)} ${(rr * Math.sin(a2)).toFixed(2)}`; }).join('') + 'Z';
        return nodo('path', {...a, d}, padre);
      }
      if (forma === 'hexagono') return nodo('path', {...a, d: Array.from({length: 6}, (_, i) => `${i ? 'L' : 'M'}${(r * 1.05 * Math.cos((i * Math.PI) / 3)).toFixed(2)} ${(r * 1.05 * Math.sin((i * Math.PI) / 3)).toFixed(2)}`).join('') + 'Z'}, padre);
      return nodo('circle', {...a, r}, padre);
    };
    // Disposición en píxeles reales: grupos (≤ 14 px) y rótulos sin solaparse (4 posiciones por rótulo, por prioridad).
    const disponer = (pxAncho: number) => {
      capaPuntos.replaceChildren();
      capaRot.replaceChildren();
      const u = vw / Math.max(200, pxAncho); // unidades del viewBox por píxel
      const P = its.map((i) => ({i, p: xy(i.en)})).sort((a, b) => b.i.prio - a.i.prio);
      const grupos: {miembros: typeof P; x: number; y: number}[] = [];
      for (const e of P) {
        const g = grupos.find((gg) => Math.hypot(gg.x - e.p[0], gg.y - e.p[1]) < 14 * u);
        if (g) g.miembros.push(e);
        else grupos.push({miembros: [e], x: e.p[0], y: e.p[1]});
      }
      const ocupado: [number, number, number, number][] = [];
      const choca = (b: [number, number, number, number]) => b[0] < vx || b[1] < vy || b[0] + b[2] > vx + vw || b[1] + b[3] > vy + vh
        || ocupado.some((o) => b[0] < o[0] + o[2] && b[0] + b[2] > o[0] && b[1] < o[1] + o[3] && b[1] + b[3] > o[1]);
      for (const g of grupos) {
        const top = g.miembros[0].i;
        const r = top.r * u;
        ocupado.push([g.x - r - 2 * u, g.y - r - 2 * u, 2 * r + 4 * u, 2 * r + 4 * u]);
      }
      // Puntos sueltos (uno por elemento, para la prueba y el enlace con la lista); los agrupados quedan bajo el grupo.
      for (const g of grupos) {
        for (const m of [...g.miembros].reverse()) {
          const gp = nodo('g', {class: `ei-punto${m.i.id === sel ? ' sel' : ''}${g.miembros.length > 1 ? ' agrupado' : ''}`,
            transform: `translate(${m.p[0].toFixed(3)} ${m.p[1].toFixed(3)})`, tabindex: g.miembros.length > 1 ? -1 : 0, role: 'button', 'aria-label': m.i.titulo}, capaPuntos) as SVGGElement;
          gp.dataset.id = m.i.id;
          nodo('title', {}, gp).textContent = m.i.titulo;
          simbolo(gp, m.i.forma, m.i.r * u, m.i.color).setAttribute('stroke-width', String(1.4 * u));
          gp.addEventListener('click', () => elegir(m.i.id));
          gp.addEventListener('keydown', (ev) => { if ((ev as KeyboardEvent).key === 'Enter') elegir(m.i.id); });
          gp.addEventListener('pointerenter', () => marcarHover(m.i.id));
          gp.addEventListener('pointerleave', () => marcarHover(''));
        }
        if (g.miembros.length > 1) {
          const ids = g.miembros.map((m) => m.i.id);
          const gg = nodo('g', {class: `ei-grupo-mapa${ids.includes(sel) ? ' sel' : ''}`, transform: `translate(${g.x.toFixed(3)} ${g.y.toFixed(3)})`, tabindex: 0, role: 'button',
            'aria-label': T(`${ids.length} sitios: acercar`, `${ids.length} sites: zoom in`)}, capaPuntos) as SVGGElement;
          gg.dataset.ids = ids.join(' ');
          const colores = [...new Set(g.miembros.map((m) => m.i.color))];
          const rr = Math.max(...g.miembros.map((m) => m.i.r)) * 1.25 * u + 2 * u;
          nodo('circle', {r: rr, fill: colores.length === 1 ? colores[0] : 'var(--ei-mixto)', 'stroke-width': 1.6 * u, class: 'ei-grupo-c'}, gg);
          const t = nodo('text', {class: 'ei-grupo-n', 'font-size': 11 * u, dy: 3.8 * u}, gg);
          t.textContent = String(ids.length);
          nodo('title', {}, gg).textContent = g.miembros.map((m) => m.i.nombre).join('\n');
          const acercar = () => {
            const xs = g.miembros.map((m) => m.p[0]);
            const ys = g.miembros.map((m) => m.p[1]);
            const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
            const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
            const w = Math.max(6, (Math.max(...xs) - Math.min(...xs)) * 3, ((Math.max(...ys) - Math.min(...ys)) * 3) * ASPECTO);
            zoomCaja = [cx - w / 2, cy - w / ASPECTO / 2, w, w / ASPECTO];
            pintarMapa(marco);
          };
          gg.addEventListener('click', acercar);
          gg.addEventListener('keydown', (ev) => { if ((ev as KeyboardEvent).key === 'Enter') acercar(); });
          gg.addEventListener('pointerenter', () => marcarHover(ids[0]));
          gg.addEventListener('pointerleave', () => marcarHover(''));
        }
      }
      // Rótulos: un nombre por grupo (el del miembro principal), por prioridad, sin pisar puntos ni otros rótulos.
      const fs = 12 * u;
      const orden = [...grupos].sort((a, b) => b.miembros[0].i.prio - a.miembros[0].i.prio);
      let puestos = 0;
      const maxRot = epoca === 'actual' ? 16 : 18;
      for (const g of orden) {
        if (puestos >= maxRot) break;
        const top = g.miembros[0].i;
        if (top.prio <= 0 && g.miembros.length < 2 && epoca !== 'actual') continue;
        const txt = g.miembros.length > 1 ? (L(CORTO_GRUPO[top.id]) || top.corto) : top.corto;
        const w = txt.length * fs * 0.56;
        const h = fs * 1.15;
        const r = (g.miembros.length > 1 ? Math.max(...g.miembros.map((m) => m.i.r)) * 1.25 + 2 : top.r) * u + 3 * u;
        // 8 posiciones alrededor (derecha, izquierda, arriba, abajo y diagonales) y, si no cabe, un poco más lejos.
        const cands: [number, number][] = [];
        for (const d of [0, 6 * u]) {
          const rr = r + d;
          cands.push([g.x + rr, g.y - h / 2], [g.x - rr - w, g.y - h / 2], [g.x - w / 2, g.y - rr - h], [g.x - w / 2, g.y + rr],
            [g.x + rr * 0.7, g.y - rr * 0.7 - h], [g.x - rr * 0.7 - w, g.y - rr * 0.7 - h], [g.x + rr * 0.7, g.y + rr * 0.7], [g.x - rr * 0.7 - w, g.y + rr * 0.7]);
        }
        const b = cands.map(([x, y]) => [x, y, w, h] as [number, number, number, number]).find((bb) => !choca(bb));
        if (!b) continue;
        ocupado.push(b);
        puestos++;
        const t = nodo('text', {x: b[0], y: b[1] + h * 0.8, 'font-size': fs, class: `ei-rotulo${g.miembros.some((m) => m.i.id === sel) ? ' sel' : ''}`, 'stroke-width': 3.2 * u}, capaRot);
        (t as SVGTextElement).dataset.ids = g.miembros.map((m) => m.i.id).join(' ');
        t.textContent = txt;
      }
      if (hover) marcarHover(hover);
    };
    disponer(820);
    const pie = crear('div', 'ei-mapa-pie');
    const leyenda = crear('div', 'ei-leyenda');
    if (epoca === 'actual') {
      for (const k of Object.keys(COLOR_ESTADO)) if (its.some((i) => datos!.puertos.find((p) => p.id === i.id)?.estado === k)) leyenda.append(insignia(k, L(datos!.estados[k])));
      leyenda.append(crear('span', 'ei-tenue', T(`· tamaño = lanzamientos ${datos!.anio - 1}–${datos!.anio} · número = puertos juntos (clic para acercar)`, `· size = ${datos!.anio - 1}–${datos!.anio} launches · number = ports close together (click to zoom)`)));
    } else {
      leyenda.append(insignia('SUN', L(datos!.naciones.SUN)), insignia('USA', L(datos!.naciones.USA)));
      const tipos = crear('span', 'ei-tipos');
      for (const k of Object.keys(datos!.tipos)) {
        if (!its.some((i) => datos!.guerraFria.find((s) => s.id === i.id)?.tipo === k)) continue;
        const s = crear('span', 'ei-tipo');
        const mini = document.createElementNS(SVGNS, 'svg');
        mini.setAttribute('viewBox', '-8 -8 16 16');
        mini.setAttribute('class', 'ei-tipo-svg');
        mini.setAttribute('aria-hidden', 'true');
        simbolo(mini, FORMA_TIPO[k] ?? 'circulo', 5.5, '#6F7780').setAttribute('stroke-width', '1.2');
        s.append(mini, document.createTextNode(L(datos!.tipos[k])));
        tipos.append(s);
      }
      leyenda.append(tipos);
    }
    pie.append(leyenda);
    if (zoomCaja) {
      const b = boton(T('Ver todo', 'Show all'), '', T('Vuelve al encuadre completo', 'Back to the full view'));
      b.classList.add('ei-ver-todo');
      b.addEventListener('click', () => { zoomCaja = null; pintarMapa(marco); });
      pie.append(b);
    }
    marco.append(svg, pie);
    // Con el ancho real, otra vez (y al cambiar de tamaño).
    requestAnimationFrame(() => { if (svg.isConnected && svg.clientWidth) disponer(svg.clientWidth); });
    if ('ResizeObserver' in window) {
      let ultimo = 0;
      const ro = new ResizeObserver(() => {
        if (!svg.isConnected) { ro.disconnect(); return; }
        const w = Math.round(svg.clientWidth);
        if (w && Math.abs(w - ultimo) > 8) { ultimo = w; disponer(w); }
      });
      ro.observe(svg);
    }
  };

  const tarjetaPuerto = (p: Puerto) => {
    const b = crear('button', 'ei-fila');
    b.type = 'button';
    b.dataset.id = p.id;
    b.setAttribute('aria-pressed', String(p.id === sel));
    const cab = crear('span', 'ei-fila-cab');
    cab.append(crear('span', 'ei-pais', p.pais), crear('strong', 'ei-fila-n', L(p.nombre)));
    const n25 = p.lanzamientos[datos!.anio - 1];
    const n26 = p.lanzamientos[datos!.anio];
    const pie = crear('span', 'ei-fila-pie');
    pie.append(insignia(p.estado, L(datos!.estados[p.estado])),
      crear('span', 'ei-tenue', `${p.plataformas.length} ${p.plataformas.length === 1 ? T('plataforma', 'pad') : T('plataformas', 'pads')} · ${datos!.anio}: ${n26} · ${datos!.anio - 1}: ${n25}${p.proximos ? ` · ${T('programados', 'scheduled')}: ${p.proximos}` : ''}`));
    b.append(cab, pie);
    b.addEventListener('click', () => elegir(p.id));
    b.addEventListener('pointerenter', () => marcarHover(p.id));
    b.addEventListener('pointerleave', () => marcarHover(''));
    return b;
  };
  const tarjetaSitio = (s: Sitio) => {
    const b = crear('button', 'ei-fila');
    b.type = 'button';
    b.dataset.id = s.id;
    b.setAttribute('aria-pressed', String(s.id === sel));
    const cab = crear('span', 'ei-fila-cab');
    cab.append(crear('span', 'ei-pais', s.pais === 'SUN' ? T('URSS', 'USSR') : s.pais), crear('strong', 'ei-fila-n', L(s.nombre)));
    const pie = crear('span', 'ei-fila-pie');
    pie.append(insignia(s.pais, L(s.tipoNombre)), crear('span', 'ei-tenue', `${s.anos[0]}–${s.anos[1] ?? T('hoy', 'today')}`));
    b.append(cab, pie);
    b.addEventListener('click', () => elegir(s.id));
    b.addEventListener('pointerenter', () => marcarHover(s.id));
    b.addEventListener('pointerleave', () => marcarHover(''));
    return b;
  };

  const detallePuerto = (p: Puerto) => {
    const d = crear('section', 'ei-detalle');
    d.setAttribute('aria-labelledby', 'ei-det-t');
    const cab = crear('div', 'ei-det-cab');
    const tx = crear('div');
    const h = crear('h2', '', L(p.nombre));
    h.id = 'ei-det-t';
    tx.append(h, crear('p', 'ei-tenue', [L(datos!.naciones[p.pais]), L(p.operador), p.territorio ? `${T('Territorio', 'Territory')}: ${L(p.territorio)}` : ''].filter(Boolean).join(' · ')));
    const acc = crear('div', 'ei-acciones');
    const bVer = boton(T('Ver en el mapa', 'View on the map'), 'primario', T('Abre el puerto en el editor con sus plataformas y cohetes a escala real', 'Opens the spaceport in the editor with its pads and rockets at real scale'));
    bVer.dataset.accion = 'ver';
    bVer.addEventListener('click', () => abrir(proyectoPuerto(datos, p, {idioma: idiomaDelVideo(), formato}).proyecto, 2));
    const bChat = boton(T('Pedir al chat', 'Ask the chat'), '', T('Escribe el pedido en el chat de Claude, sin enviarlo', 'Writes the request in the Claude chat, without sending it'));
    bChat.addEventListener('click', () => o.pedirAlChat(T(`Cuenta en un vídeo de 30 s qué se lanza desde ${p.nombre.es} en ${datos!.anio} (infraestructura_espacial y simular_lanzamiento_desde)`,
      `Tell in a 30 s video what launches from ${p.nombre.en} in ${datos!.anio} (infraestructura_espacial and simular_lanzamiento_desde)`)));
    acc.append(bVer, bChat);
    cab.append(tx, acc);
    const tabla = crear('table', 'ei-tabla');
    const thead = crear('thead');
    const trh = crear('tr');
    for (const c of [T('Plataforma', 'Pad'), T('Coordenadas', 'Coordinates'), T('Estado', 'Status'), String(datos!.anio - 1), String(datos!.anio),
      T('Último · próximo', 'Last · next'), T('Cohetes', 'Rockets'), T('Simular', 'Simulate')]) {
      const th = crear('th', '', c);
      th.scope = 'col';
      trh.append(th);
    }
    thead.append(trh);
    const tbody = crear('tbody');
    const porClave = new Map(datos!.cohetes.map((c) => [c.clave, c]));
    for (const x of p.plataformas) {
      const tr = crear('tr');
      tr.dataset.pad = x.id;
      const tdN = crear('td');
      tdN.append(crear('strong', '', L(x.nombre)));
      if (x.nota) tdN.append(crear('span', 'ei-nota', L(x.nota)));
      const tdC = crear('td', 'ei-mono', coord(x.en));
      if (x.precision === 'complejo') tdC.append(crear('span', 'ei-nota', T('precisión de complejo', 'complex-level precision')));
      const tdE = crear('td');
      tdE.append(insignia(x.estado, L(datos!.estados[x.estado])));
      if (!x.confirmado) tdE.append(crear('span', 'ei-nota ei-sin', T('sin confirmar', 'unconfirmed')));
      const tdR = crear('td');
      for (const k of x.cohetes) {
        const c = porClave.get(k);
        if (!c) continue;
        const s = crear('span', `ei-cohete${c.modelo ? ' con-modelo' : ''}`, L(c.nombre));
        s.title = c.modelo ? T('Pieza 3D a escala real', 'Real-scale 3D piece') : `${T('Sin modelo', 'No model')}: ${L(c.motivo)}`;
        tdR.append(s);
      }
      // Simular: cohete de la plataforma (o el que se elija), rumbo típico del puerto.
      const tdS = crear('td', 'ei-sim');
      const {cohete, sustituto} = coheteParaPlataforma(datos, p, x);
      const selC = crear('select');
      selC.setAttribute('aria-label', `${T('Cohete para simular desde', 'Rocket to simulate from')} ${L(x.nombre)}`);
      const conModelo = datos!.cohetes.filter((c) => c.modelo && c.pieza && c.epocas.includes('actual'));
      for (const c of [...conModelo].sort((a, b) => Number(b.pais === p.pais) - Number(a.pais === p.pais))) {
        const op = crear('option', '', `${L(c.nombre)}${c.pais === p.pais ? '' : ` (${c.pais})`}`);
        op.value = c.clave;
        op.selected = c.clave === cohete.clave;
        selC.append(op);
      }
      const bSim = boton(T('Simular lanzamiento', 'Simulate launch'), 'primario ei-bsim',
        `${T('Rumbo', 'Heading')} ${rumboDe(p.id).rumbo}° · ${L(rumboDe(p.id).fuente)}`);
      bSim.dataset.accion = 'simular';
      bSim.addEventListener('click', () => {
        const r = proyectoLanzamiento(datos, p, x, {cohete: selC.value, idioma: idiomaDelVideo(), formato});
        abrir(r.proyecto, 3);
      });
      tdS.append(selC, bSim);
      if (sustituto) tdS.append(crear('span', 'ei-nota', `${L(sustituto.nombre)}: ${T('sin modelo verificado', 'no verified model')}`));
      tr.append(tdN, tdC, tdE, crear('td', 'ei-num', String(x.lanzamientos[datos!.anio - 1] ?? 0)), crear('td', 'ei-num', String(x.lanzamientos[datos!.anio] ?? 0)),
        crear('td', 'ei-tenue', `${fecha(x.ultimo)} · ${fecha(x.siguiente)}`), tdR, tdS);
      tbody.append(tr);
    }
    tabla.append(thead, tbody);
    const envoltura = crear('div', 'ei-tabla-env');
    envoltura.tabIndex = 0;
    envoltura.setAttribute('role', 'region');
    envoltura.setAttribute('aria-label', T('Plataformas del puerto', 'Spaceport pads'));
    envoltura.append(tabla);
    d.append(cab, envoltura, crear('p', 'ei-fuente', `${T('Fuente', 'Source')}: ${L(p.fuente)}. ${T('Rumbo de la simulación', 'Simulation heading')}: ${rumboDe(p.id).rumbo}° (${L(rumboDe(p.id).fuente)}).`));
    return d;
  };

  const detalleSitio = (s: Sitio) => {
    const d = crear('section', 'ei-detalle');
    d.setAttribute('aria-labelledby', 'ei-det-t');
    const cab = crear('div', 'ei-det-cab');
    const tx = crear('div');
    const h = crear('h2', '', L(s.nombre));
    h.id = 'ei-det-t';
    const precision: Record<string, Doble> = {plataforma: {es: 'coordenada de la plataforma', en: 'pad coordinate'}, instalacion: {es: 'coordenada de la instalación', en: 'facility coordinate'},
      zona: {es: 'coordenada de la base o ciudad (el campo ocupa decenas de km)', en: 'base or town coordinate (the field spans tens of km)'}};
    tx.append(h, crear('p', 'ei-tenue', `${L(datos!.naciones[s.pais])} · ${L(s.tipoNombre)} · ${s.anos[0]}–${s.anos[1] ?? T('hoy', 'today')}`),
      crear('p', '', L(s.hecho)), crear('p', 'ei-mono ei-tenue', `${coord(s.en)} · ${L(precision[s.precision])}`));
    const acc = crear('div', 'ei-acciones');
    const bVer = boton(T('Ver en el mapa', 'View on the map'), 'primario', T('Abre el sitio en el editor', 'Opens the site in the editor'));
    bVer.dataset.accion = 'ver';
    bVer.addEventListener('click', () => abrir(proyectoSitioGuerraFria(datos, s, {idioma: idiomaDelVideo(), formato}).proyecto, 2));
    acc.append(bVer);
    cab.append(tx, acc);
    const cohetes = s.cohetes.map((k) => datos!.cohetes.find((c) => c.clave === k)).filter((c): c is Cohete => Boolean(c));
    const lista = crear('div', 'ei-chips');
    for (const c of cohetes) {
      const b = boton(L(c.nombre), `gal-chip${c.modelo ? ' con-modelo' : ''}`, c.modelo ? T('Ver la pieza 3D en Objetos', 'View the 3D piece in Objects') : `${T('Sin modelo', 'No model')}: ${L(c.motivo)}`);
      if (c.modelo && c.pieza) b.addEventListener('click', () => o.verObjeto(c.pieza!));
      else b.disabled = true;
      lista.append(b);
    }
    const v = s.verificacion;
    const ESTV: Record<string, Doble> = {confirmado: {es: 'Años confirmados', en: 'Years confirmed'}, corregido: {es: 'Años corregidos con la fuente', en: 'Years corrected from the source'},
      parcial: {es: 'Inicio confirmado; final sin verificar', en: 'Start confirmed; end unverified'}, 'sin-verificar': {es: 'Años sin verificar', en: 'Years unverified'}};
    const pv = crear('p', 'ei-fuente');
    if (v) {
      pv.append(crear('strong', v.estado === 'sin-verificar' || v.estado === 'parcial' ? 'ei-sin' : '', L(ESTV[v.estado])), document.createTextNode(` · ${L(v.nota)}`));
      if (v.url) {
        const a = crear('a', '', T(' · ver fuente', ' · view source'));
        a.href = v.url;
        a.target = '_blank';
        a.rel = 'noopener';
        pv.append(a);
      }
    }
    d.append(cab, ...(cohetes.length ? [grupo(T('Cohetes y misiles', 'Rockets and missiles'), [lista])] : []), pv, crear('p', 'ei-fuente', `${T('Fuente', 'Source')}: ${L(s.fuente)}`));
    return d;
  };

  const tablaCohetes = () => {
    const sec = crear('section', 'ei-cohetes');
    sec.setAttribute('aria-labelledby', 'ei-coh-t');
    const h = crear('h2', '', epoca === 'actual' ? T(`Cohetes en ${datos!.anio}`, `Rockets in ${datos!.anio}`) : T('Cohetes y misiles de la Guerra Fría', 'Cold War rockets and missiles'));
    h.id = 'ei-coh-t';
    const filtros = grupo(T('Estado', 'Status'), [['', T('Todos', 'All')], ...Object.entries(ESTADO_COHETE).map(([k, v]) => [k, L(v)])].map(([k, t]) =>
      chip(t, estadoCohete === k, () => { estadoCohete = k; pintar(); })));
    const lista = cohetesFiltrados();
    const con = lista.filter((c) => c.modelo).length;
    const resumen = crear('p', 'ei-tenue', T(`${lista.length} cohetes · ${con} con pieza 3D a escala real (alto y diámetro con fuente, ±2 %) · ${lista.length - con} como ficha (motivo en cada fila)`,
      `${lista.length} rockets · ${con} with a real-scale 3D piece (sourced height and diameter, ±2 %) · ${lista.length - con} as fact sheets (reason on each row)`));
    resumen.setAttribute('role', 'status');
    const tabla = crear('table', 'ei-tabla');
    const trh = crear('tr');
    for (const c of [T('Cohete', 'Rocket'), T('Nación', 'Nation'), T('Estado', 'Status'), T('Alto × diámetro', 'Height × diameter'),
      `${T('Lanz.', 'Launches')} ${datos!.anio - 1} / ${datos!.anio}`, T('Fuente', 'Source'), T('Pieza 3D', '3D piece')]) {
      const th = crear('th', '', c);
      th.scope = 'col';
      trh.append(th);
    }
    const thead = crear('thead');
    thead.append(trh);
    const tbody = crear('tbody');
    for (const c of lista) {
      const tr = crear('tr');
      tr.dataset.cohete = c.clave;
      const tdN = crear('td');
      tdN.append(crear('strong', '', L(c.nombre)), crear('span', 'ei-nota', [c.fabricante, c.primerVuelo ? `${T('primer vuelo', 'first flight')} ${c.primerVuelo}` : '',
        c.ultimoVuelo ? `${T('último', 'last')} ${c.ultimoVuelo}` : ''].filter(Boolean).join(' · ')));
      if (c.nota) tdN.append(crear('span', 'ei-nota', L(c.nota)));
      const tdE = crear('td');
      tdE.append(insignia(c.estado === 'servicio' ? 'activa' : c.estado === 'desarrollo' ? 'preparacion' : 'inactiva', L(ESTADO_COHETE[c.estado])));
      const tdM = crear('td', 'ei-mono', c.alto ? `${num(c.alto, 2)} × ${num(c.diametro, 2)} m` : c.diametro ? `— × ${num(c.diametro, 2)} m` : T('sin confirmar', 'unconfirmed'));
      const tdF = crear('td', 'ei-fuentes', c.fuentes.map(L).join(' · '));
      const td3 = crear('td');
      if (c.modelo && c.pieza) {
        const b = boton(T('Ver en Objetos', 'View in Objects'), 'gal-chip con-modelo', T('Pieza separable: cohete, plataforma y torre', 'Separable piece: rocket, pad and tower'));
        b.dataset.pieza = c.pieza;
        b.addEventListener('click', () => o.verObjeto(c.pieza!));
        td3.append(b);
      } else td3.append(crear('span', 'ei-nota', `${T('Ficha', 'Fact sheet')}: ${L(c.motivo)}`));
      tr.append(tdN, crear('td', '', L(datos!.naciones[c.pais]) || c.pais), tdE, tdM, crear('td', 'ei-num', `${c.lanzamientos[datos!.anio - 1] ?? 0} / ${c.lanzamientos[datos!.anio] ?? 0}`), tdF, td3);
      tbody.append(tr);
    }
    tabla.append(thead, tbody);
    const env = crear('div', 'ei-tabla-env');
    env.tabIndex = 0;
    env.setAttribute('role', 'region');
    env.setAttribute('aria-label', h.textContent ?? '');
    env.append(tabla);
    sec.append(h, filtros, resumen, env);
    return sec;
  };

  const elegir = (id: string) => {
    sel = id;
    pintar();
    document.getElementById('ei-det-t')?.closest('section')?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  };

  let pintadoEn = '';
  const pintar = () => {
    if (!datos) return;
    pintadoEn = idiomaActual();
    const foco = (document.activeElement as HTMLElement | null)?.id;
    const cab = crear('div', 'gal-cabecera');
    const textos = crear('div', 'gal-textos');
    textos.append(crear('h1', '', T('Infraestructura espacial', 'Space infrastructure')),
      crear('p', 'gal-sub', T(`Puertos espaciales, plataformas y cohetes de todas las naciones, y la infraestructura de la Guerra Fría. Datos a ${fecha(datos.consulta)}, con fuente en cada fila.`,
        `Spaceports, launch pads and rockets of every nation, plus Cold War infrastructure. Data as of ${fecha(datos.consulta)}, with a source on every row.`)));
    const lado = crear('div', 'ei-controles');
    lado.append(
      grupo(T('Época', 'Era'), [chip(T(`Actual (${datos.anio})`, `Current (${datos.anio})`), epoca === 'actual', () => { epoca = 'actual'; pais = ''; estado = ''; sel = ''; zoomCaja = null; pintar(); }, {id: 'ei-epoca-actual'}),
        chip(T('Guerra Fría (1947–1991)', 'Cold War (1947–1991)'), epoca === 'guerra-fria', () => { epoca = 'guerra-fria'; pais = ''; estado = ''; sel = ''; zoomCaja = null; pintar(); }, {id: 'ei-epoca-gf'})]),
      grupo(T('Formato', 'Format'), [chip('▭ 16:9', formato === '16:9', () => { formato = '16:9'; pintar(); }), chip('▯ 9:16', formato === '9:16', () => { formato = '9:16'; pintar(); })]),
      grupo(T('Idioma del vídeo', 'Video language'), [chip('ES', idiomaDelVideo() === 'es', () => { idiomaVideo = 'es'; pintar(); }), chip('EN', idiomaDelVideo() === 'en', () => { idiomaVideo = 'en'; pintar(); })]));
    cab.append(textos, lado);

    // Indicadores (monitor)
    const kpis = crear('div', 'ei-kpis');
    if (epoca === 'actual') {
      const pads = datos.puertos.flatMap((p) => p.plataformas);
      const sum = (a: number) => datos!.puertos.reduce((s, p) => s + (p.lanzamientos[a] ?? 0), 0);
      kpis.append(kpi(String(datos.puertos.filter((p) => ['activa', 'activa-2025'].includes(p.estado)).length), T('puertos activos', 'active spaceports'), T(`de ${datos.puertos.length} vigilados`, `of ${datos.puertos.length} monitored`)),
        kpi(String(pads.filter((x) => x.estado === 'activa').length), T(`plataformas con lanzamientos en ${datos.anio}`, `pads with launches in ${datos.anio}`), T(`de ${pads.length}`, `of ${pads.length}`)),
        kpi(num(sum(datos.anio), 0), T(`lanzamientos en ${datos.anio}`, `launches in ${datos.anio}`), T(`${num(sum(datos.anio - 1), 0)} en ${datos.anio - 1}`, `${num(sum(datos.anio - 1), 0)} in ${datos.anio - 1}`)),
        kpi(String(pads.reduce((s, x) => s + x.proximos, 0)), T('lanzamientos programados', 'scheduled launches'), T('según Launch Library 2', 'per Launch Library 2')));
    } else {
      kpis.append(kpi(String(datos.guerraFria.filter((s) => s.pais === 'SUN').length), T('sitios de la URSS', 'Soviet sites')),
        kpi(String(datos.guerraFria.filter((s) => s.pais === 'USA').length), T('sitios de EE. UU.', 'US sites')),
        kpi(String(datos.guerraFria.filter((s) => s.tipo === 'silos' || s.tipo === 'museo').length), T('campos de silos y silos museo', 'silo fields and silo museums')),
        kpi(String(datos.cohetes.filter((c) => c.epocas.includes('guerra-fria')).length), T('cohetes y misiles de época', 'period rockets and missiles')));
    }

    // Filtros
    const filtros = crear('div', 'ei-filtros');
    const lab = crear('label', 'ei-buscar');
    const q = crear('input', 'gal-buscar gal-buscar-compacto');
    q.type = 'search';
    q.id = 'ei-buscar';
    q.autocomplete = 'off';
    q.value = texto;
    q.placeholder = epoca === 'actual' ? T('Baikonur, SLC-40, Falcon 9, Larga Marcha…', 'Baikonur, SLC-40, Falcon 9, Long March…') : T('Baikonur, Minuteman, Apolo…', 'Baikonur, Minuteman, Apollo…');
    lab.append(crear('span', 'ei-etq', T('Buscar', 'Search')), q);
    let espera = 0;
    q.addEventListener('input', () => {
      clearTimeout(espera);
      espera = window.setTimeout(() => { texto = q.value; zoomCaja = null; pintar(); }, 160);
    });
    const naciones = [...new Set((epoca === 'actual' ? datos.puertos.map((p) => p.pais) : datos.guerraFria.map((s) => s.pais)))];
    const selP = crear('select');
    selP.id = 'ei-pais';
    selP.append(new Option(T('Todas las naciones', 'All nations'), ''));
    for (const k of naciones.sort((a, b) => L(datos!.naciones[a]).localeCompare(L(datos!.naciones[b])))) {
      const n = epoca === 'actual' ? datos.puertos.filter((p) => p.pais === k).length : datos.guerraFria.filter((s) => s.pais === k).length;
      selP.append(new Option(`${L(datos.naciones[k])} (${n})`, k, false, k === pais));
    }
    selP.addEventListener('change', () => { pais = selP.value; sel = ''; zoomCaja = null; pintar(); });
    const labP = crear('label', 'ei-sel');
    labP.append(crear('span', 'ei-etq', T('Nación', 'Nation')), selP);
    const selE = crear('select');
    selE.id = 'ei-estado';
    selE.append(new Option(epoca === 'actual' ? T('Todos los estados', 'All statuses') : T('Todos los tipos', 'All types'), ''));
    for (const [k, v] of Object.entries(epoca === 'actual' ? datos.estados : datos.tipos)) selE.append(new Option(L(v), k, false, k === estado));
    selE.addEventListener('change', () => { estado = selE.value; zoomCaja = null; pintar(); });
    const labE = crear('label', 'ei-sel');
    labE.append(crear('span', 'ei-etq', epoca === 'actual' ? T('Estado', 'Status') : T('Tipo', 'Type')), selE);
    filtros.append(lab, labP, labE);

    // Mapa + lista
    const cuerpo = crear('div', 'ei-cuerpo');
    const marco = crear('figure', 'ei-mapa');
    pintarMapa(marco);
    const lista = crear('div', 'ei-lista');
    lista.setAttribute('role', 'list');
    lista.setAttribute('aria-label', epoca === 'actual' ? T('Puertos espaciales', 'Spaceports') : T('Sitios de la Guerra Fría', 'Cold War sites'));
    const filas = epoca === 'actual' ? puertosFiltrados().map(tarjetaPuerto) : sitiosFiltrados().map(tarjetaSitio);
    for (const f of filas) {
      const li = crear('div');
      li.setAttribute('role', 'listitem');
      li.append(f);
      lista.append(li);
    }
    const cuenta = crear('p', 'ei-cuenta', T(`${filas.length} resultados`, `${filas.length} results`));
    cuenta.setAttribute('role', 'status');
    if (!filas.length) lista.append(crear('p', 'gal-vacio ei-vacio', T('Nada con estos filtros. Borra la búsqueda o elige «Todas las naciones».', 'Nothing matches these filters. Clear the search or pick «All nations».')));
    const columna = crear('div', 'ei-columna');
    columna.append(filtros, cuenta, lista);
    cuerpo.append(marco, columna);

    // Detalle: el elegido o, si no hay, el primero de la lista
    const elegido = epoca === 'actual' ? (puertosFiltrados().find((p) => p.id === sel) ?? puertosFiltrados()[0]) : (sitiosFiltrados().find((s) => s.id === sel) ?? sitiosFiltrados()[0]);
    if (elegido && !sel) sel = elegido.id;
    const detalle = elegido ? (epoca === 'actual' ? detallePuerto(elegido as Puerto) : detalleSitio(elegido as Sitio)) : crear('div');
    for (const b of lista.querySelectorAll<HTMLElement>('.ei-fila')) b.setAttribute('aria-pressed', String(b.dataset.id === sel));
    for (const g of marco.querySelectorAll<SVGGElement>('.ei-punto')) g.classList.toggle('sel', g.dataset.id === sel);
    for (const g of marco.querySelectorAll<SVGGElement>('.ei-grupo-mapa')) g.classList.toggle('sel', (g.dataset.ids ?? '').split(' ').includes(sel));
    for (const t of marco.querySelectorAll<SVGTextElement>('.ei-rotulo')) t.classList.toggle('sel', (t.dataset.ids ?? '').split(' ').includes(sel));

    const pie = crear('p', 'ei-fuente', `${T('Fuentes', 'Sources')}: ${L(datos.fuentes.ll2)} ${L(datos.fuentes.wikidata)} ${T('Mapa: Natural Earth.', 'Map: Natural Earth.')} ${T('Actualizar: node scripts/espacio/generar-infra.mjs --actualizar.', 'Update: node scripts/espacio/generar-infra.mjs --actualizar.')}`);
    cont.replaceChildren(cab, kpis, cuerpo, detalle, tablaCohetes(), pie);
    if (foco) document.getElementById(foco)?.focus();
    if (foco === 'ei-buscar') {
      const i = document.getElementById('ei-buscar') as HTMLInputElement | null;
      i?.setSelectionRange(i.value.length, i.value.length);
    }
    capa.dataset.listo = '1';
  };

  let montada = false;
  const montar = () => {
    if (montada) return;
    montada = true;
    cont.replaceChildren(crear('p', 'gal-tenue', T('Cargando la infraestructura espacial…', 'Loading space infrastructure…')));
    const traer = (r: string) => fetch(new URL(r, document.baseURI)).then((x) => (x.ok ? x.json() : Promise.reject(new Error(`${r}: ${x.status}`))));
    void Promise.all([traer('datos/espacio/infraestructura.json'), traer('datos/espacio/mundo.json').catch(() => null)]).then(([d, m]) => {
      datos = d as Datos;
      mundo = m as typeof mundo;
      pintar();
    }).catch((e) => cont.replaceChildren(crear('p', 'gal-aviso', `public/datos/espacio/infraestructura.json: ${String(e)}`)));
  };
  document.addEventListener('ee-vista', (e) => { if ((e as CustomEvent).detail === 'cosmodromos') montar(); });
  if (!capa.hidden) montar();
  window.addEventListener('ee-idioma', () => { if (datos && idiomaActual() !== pintadoEn) pintar(); });
};
