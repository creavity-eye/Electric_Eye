// Pestaña «Cadenas»: galería de cadenas de valor (public/cadenas/indice.json → public/cadenas/<id>.json) con portada,
// formato (16:9 / 9:16) e idioma del vídeo (ES / EN). «Abrir en el editor» monta el proyecto con la plantilla de
// servidor/cadenas.mjs (la misma que usa la herramienta MCP cadena_de_valor) y «Esquema» abre el diagrama sin mapa
// cuando la cadena lo trae. Cada tarjeta lista sus fuentes. Una cadena nueva se añade como JSON, sin tocar código.
// Los textos se pintan ya en el idioma de la interfaz (data-no-traducir) y se repintan con «ee-idioma».
import './cadenas.css';
import {cadenaAProyecto, etapaDe, fuentesDe, idsEtapas, validarCadena} from '../servidor/cadenas.mjs';
import {idiomaActual} from './i18n';
import type {Proyecto} from './proyecto';

interface Opciones {
  abrirProyecto: (datos: Proyecto, momento?: number) => void;
  pedirAlChat: (texto: string) => void;
}
type Doble = {es: string; en: string};
interface Cadena {
  id: string;
  titulo: Doble;
  subtitulo: Doble;
  etapas: (string | {id: string})[];
  nodos: {pais?: Partial<Doble> & {iso?: string}}[];
  esquema?: {titulo: Doble};
}
type Formato = '16x9' | '9x16';
const PORTADAS = import.meta.glob('../public/cadenas/portadas/*.jpg', {query: '?url', import: 'default', eager: true}) as Record<string, string>;
/** Segundo con el que se abre una cadena: la primera etapa ya en pantalla. */
export const MOMENTO_CADENA = 7.5;

const en = () => idiomaActual() === 'en';
const T = (es: string, ing: string) => (en() ? ing : es);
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

const cache = new Map<string, Promise<Cadena | null>>();
const cargar = (id: string) => {
  if (!cache.has(id)) cache.set(id, fetch(new URL(`cadenas/${id}.json`, document.baseURI)).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return cache.get(id) as Promise<Cadena | null>;
};

export const iniciarCadenas = (o: Opciones) => {
  const capa = document.getElementById('cadenas');
  if (!capa) return;
  capa.dataset.noTraducir = '';
  let formato: Formato = '16x9';
  let idiomaVideo: 'es' | 'en' | null = null; // null = el de la interfaz
  let ids: string[] = [];
  const cont = crear('div', 'gal-contenedor cad-contenedor');
  capa.append(cont);

  const abrir = async (id: string, modo: 'mapa' | 'esquema') => {
    const c = await cargar(id);
    if (!c) return;
    const idioma = idiomaVideo ?? (en() ? 'en' : 'es');
    const {proyecto} = cadenaAProyecto(c, {formato: formato === '16x9' ? '16:9' : '9:16', idioma, modo});
    // Idioma del vídeo elegido en la galería: el editor no lo cambia al de la interfaz.
    if (proyecto && idiomaVideo) ((proyecto as {opciones?: {idiomaElegido?: boolean}}).opciones ??= {}).idiomaElegido = true;
    if (proyecto) o.abrirProyecto(proyecto as unknown as Proyecto, modo === 'esquema' ? 6 : MOMENTO_CADENA);
  };

  let pintadoEn = '';
  let consulta = '';
  const sinAcentos = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  /** Estado vacío o de carga común a todas las galerías (.gal-vacio de galeria.css). */
  const vacio = (es: string, ing: string, cargando = false) => {
    const v = crear('div', `gal-vacio${cargando ? ' gal-cargando' : ''}`);
    v.append(crear('strong', '', T(es, ing)));
    return v;
  };
  const pintar = async () => {
    pintadoEn = idiomaActual();
    const cab = crear('div', 'gal-cabecera');
    const textos = crear('div', 'gal-textos');
    textos.append(crear('h1', '', T('Cadenas de valor', 'Supply chains')),
      crear('p', 'gal-sub', T('De las materias primas al cliente: cada eslabón en su lugar, con su pieza 3D, flechas de lo que viaja y la fuente de cada dato. Sin fuente no hay nodo.',
        'From raw materials to customers: every link in its place, with its 3D piece, arrows for what travels and the source of every figure. No source, no node.')));
    cab.append(textos);
    const controles = crear('div', 'cad-controles');
    const grupo = (etiqueta: string, opciones: [string, string][], actual: string, cambiar: (v: string) => void, nombre: string) => {
      const g = crear('div', 'gal-formatos');
      g.setAttribute('role', 'group');
      g.setAttribute('aria-label', etiqueta);
      g.append(crear('span', 'cad-etiqueta', etiqueta));
      for (const [v, txt] of opciones) {
        const b = boton(txt, 'gal-chip');
        b.dataset[nombre] = v;
        b.setAttribute('aria-pressed', String(v === actual));
        b.addEventListener('click', () => { cambiar(v); void pintar(); });
        g.append(b);
      }
      return g;
    };
    controles.append(
      grupo(T('Formato', 'Format'), [['16x9', '▭ 16:9'], ['9x16', '▯ 9:16']], formato, (v) => (formato = v as Formato), 'formato'),
      grupo(T('Idioma del vídeo', 'Video language'), [['es', 'ES'], ['en', 'EN']], idiomaVideo ?? (en() ? 'en' : 'es'), (v) => (idiomaVideo = v as 'es' | 'en'), 'idioma'));
    // Buscador común de las galerías (.gal-buscar compacto): filtra por título, subtítulo, etapas y países en ambos idiomas.
    const buscar = crear('input', 'gal-buscar gal-buscar-compacto cad-buscar');
    buscar.type = 'search';
    buscar.autocomplete = 'off';
    buscar.spellcheck = false;
    buscar.value = consulta;
    buscar.placeholder = T('Buscar cadena, etapa o país…', 'Search a chain, stage or country…');
    buscar.setAttribute('aria-label', T('Buscar cadenas', 'Search chains'));
    const cuenta = crear('span', 'gal-tenue cad-cuenta');
    controles.prepend(buscar, cuenta);
    const rej = crear('div', 'gal-rejilla cad-rejilla');
    rej.id = 'cad-rejilla';
    const sinNada = vacio('Ninguna cadena con esa búsqueda.', 'No chain matches that search.');
    sinNada.hidden = true;
    const cadenas = (await Promise.all(ids.map(cargar))).filter((c): c is Cadena => Boolean(c));
    for (const c of cadenas) {
      const L = (d?: Partial<Doble>) => (d ? (en() ? d.en : d.es) ?? '' : '');
      const v = validarCadena(c);
      const t = crear('article', 'gal-tarjeta cad-tarjeta');
      t.dataset.cadena = c.id;
      const mini = crear('div', `gal-mini cad-mini-${formato}`);
      // Con la interfaz en inglés, la portada EN (scripts/miniaturas-en.mjs); si no hay, la española.
      const base = `../public/cadenas/portadas/${c.id}-${formato}`;
      const src = (en() ? PORTADAS[`${base}.en.jpg`] : '') || PORTADAS[`${base}.jpg`];
      if (src) {
        const img = crear('img', 'gal-mini-h');
        img.src = src;
        img.alt = L(c.titulo);
        img.loading = 'lazy';
        mini.append(img);
      } else mini.classList.add('sin-foto');
      const cuerpo = crear('div', 'gal-cuerpo');
      const paises = new Set(v.nodos.map((n) => (n as {pais?: {iso?: string; es?: string}}).pais?.iso ?? (n as {pais?: {es?: string}}).pais?.es));
      const etapas = crear('div', 'cad-etapas');
      for (const e of idsEtapas(c)) {
        const et = etapaDe(c, e);
        const chip = crear('span', 'cad-etapa', en() ? et.en : et.es);
        chip.style.setProperty('--c', et.color);
        etapas.append(chip);
      }
      const n = (k: number, es1: string, esN: string, en1: string, enN: string) => `${k} ${en() ? (k === 1 ? en1 : enN) : (k === 1 ? es1 : esN)}`;
      const datos = crear('p', 'gal-tenue cad-datos', [n(v.nodos.length, 'eslabón', 'eslabones', 'link', 'links'),
        n(paises.size, 'país', 'países', 'country', 'countries'), n(v.flujos.length, 'flujo', 'flujos', 'flow', 'flows'),
        n(fuentesDe(c).length, 'fuente', 'fuentes', 'source', 'sources')].join(' · '));
      const acc = crear('div', 'gal-acciones');
      const bAbrir = boton(T('Abrir en el editor', 'Open in editor'), 'primario', T('Monta la cadena en el editor', 'Builds the chain in the editor'));
      bAbrir.dataset.abrir = c.id;
      bAbrir.addEventListener('click', () => void abrir(c.id, 'mapa'));
      acc.append(bAbrir);
      if (c.esquema) {
        const bEsq = boton(T('Esquema', 'Diagram'), '', `${L(c.esquema.titulo)} (${T('sin mapa', 'no map')})`);
        bEsq.dataset.esquema = c.id;
        bEsq.addEventListener('click', () => void abrir(c.id, 'esquema'));
        acc.append(bEsq);
      }
      const fuentes = crear('details', 'cad-fuentes');
      fuentes.append(crear('summary', '', T(`Fuentes (${fuentesDe(c).length})`, `Sources (${fuentesDe(c).length})`)));
      const ul = crear('ul');
      for (const f of fuentesDe(c) as {url: string; titulo: string; fecha: string}[]) {
        const li = crear('li');
        const a = crear('a', '', f.titulo);
        a.href = f.url;
        a.target = '_blank';
        a.rel = 'noopener';
        li.append(a, document.createTextNode(` · ${f.fecha}`));
        ul.append(li);
      }
      fuentes.append(ul);
      if (v.problemas.length) cuerpo.append(crear('p', 'cad-aviso', v.problemas.map((p) => (en() ? p.en : p.es)).join(' · ')));
      cuerpo.prepend(crear('h3', '', L(c.titulo)), crear('p', 'gal-tesis', L(c.subtitulo)), etapas, datos, acc, fuentes);
      mini.addEventListener('click', () => bAbrir.click());
      t.dataset.pajar = sinAcentos([c.titulo.es, c.titulo.en, c.subtitulo.es, c.subtitulo.en,
        ...idsEtapas(c).flatMap((e) => [etapaDe(c, e).es, etapaDe(c, e).en]),
        ...c.nodos.flatMap((nd) => [nd.pais?.es ?? '', nd.pais?.en ?? '', nd.pais?.iso ?? ''])].join(' '));
      t.append(mini, cuerpo);
      rej.append(t);
    }
    const otra = crear('p', 'gal-tenue cad-otra');
    const pedir = boton(T('Pedir otra cadena al chat', 'Ask the chat for another chain'), 'gal-chip');
    pedir.id = 'cad-pedir';
    pedir.addEventListener('click', () => o.pedirAlChat(T('Crea la cadena de valor del uranio con cadena_de_valor (fuente de cada nodo y cifra)',
      'Create the uranium supply chain with cadena_de_valor (a source for every node and figure)')));
    otra.append(crear('span', '', T('¿Otra cadena? Es un JSON en public/cadenas/ o un pedido al chat. ', 'Another chain? It is a JSON in public/cadenas/ or a chat request. ')), pedir);
    rej.append(sinNada);
    const filtrar = () => {
      consulta = buscar.value;
      const q = sinAcentos(consulta.trim());
      let n = 0;
      for (const t of rej.querySelectorAll<HTMLElement>('.cad-tarjeta')) {
        const ve = !q || (t.dataset.pajar ?? '').includes(q);
        t.hidden = !ve;
        if (ve) n++;
      }
      sinNada.hidden = n > 0;
      cuenta.textContent = `${n} ${T('de', 'of')} ${cadenas.length}`;
    };
    buscar.addEventListener('input', filtrar);
    filtrar();
    cont.replaceChildren(cab, controles, rej, otra);
    capa.dataset.listo = '1';
  };
  let montada = false;
  const montar = () => {
    if (montada) return;
    montada = true;
    cont.replaceChildren(vacio('Cargando cadenas…', 'Loading supply chains…', true));
    void fetch(new URL('cadenas/indice.json', document.baseURI)).then((r) => r.json()).then((d: {cadenas: string[]}) => {
      ids = d.cadenas;
      return pintar();
    }).catch(() => cont.replaceChildren(vacio('No pude cargar el catálogo de cadenas (public/cadenas/indice.json).',
      'Could not load the supply-chain catalogue (public/cadenas/indice.json).')));
  };
  document.addEventListener('ee-vista', (e) => { if ((e as CustomEvent).detail === 'cadenas') montar(); });
  if (!capa.hidden) montar();
  // Solo si el idioma cambió de verdad: repintar sin motivo cambiaba los botones bajo el ratón (un clic los perdía).
  window.addEventListener('ee-idioma', () => { if (montada && idiomaActual() !== pintadoEn) void pintar(); });
};
