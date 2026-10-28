// Catálogo de la galería principal: une escenarios (public/escenarios/indice.json), cadenas de valor (public/cadenas/),
// batallas (public/batallas/batallas.json) y colecciones (public/escenarios/temas.json) en una lista de fichas con tema,
// época, lugar, formatos e idiomas, y las busca y filtra. Sin DOM ni imports: lo usa también la prueba en Node
// (scripts/prueba-galeria-temas.mjs). El tema va en los datos («tema» en cada entrada): una pieza nueva se clasifica sola.

export type Lengua = 'es' | 'en';
export type Clase = 'escenario' | 'cadena' | 'batalla' | 'coleccion';
export interface Tema {id: string; es: string; en: string; desc?: string; desc_en?: string}
export interface Era {desde: number; hasta: number}
export interface Ficha {
  clase: Clase; id: string; tema: string;
  titulo: Record<Lengua, string>; subtitulo: Record<Lengua, string>; resumen: Record<Lengua, string>;
  lugar: Record<Lengua, string>; era: Era; formatos: ('h' | 'v')[]; idiomas: Lengua[];
  /** Pestaña a la que lleva (cadenas, batallas y colecciones). */
  vista?: string;
  numero?: number; duracion?: number;
  /** Texto normalizado en el que se busca. */
  indice: string;
  /** El mismo texto por campos, para ordenar los resultados. */
  campos?: {titulo: string; lugar: string; subtitulo: string; tema: string; resto: string};
}
export interface Filtros {texto: string; tema: string; desde: number; hasta: number; formato: '' | 'h' | 'v'; idioma: '' | Lengua}
export const FILTROS_VACIOS: Filtros = {texto: '', tema: '', desde: -3000, hasta: 2026, formato: '', idioma: ''};

/** Minúsculas, sin tildes ni diéresis (Irán → iran, Cannas → cannas), guiones y comillas como espacio. */
export const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[«»"“”'’()·,.;:–—\-/]/g, ' ').replace(/\s+/g, ' ').trim();

/** «1804–1846», «216 a. C.», «2026». */
export const textoEra = (e: Era, l: Lengua) => {
  const a = (n: number) => (n < 0 ? `${-n} ${l === 'en' ? 'BC' : 'a. C.'}` : String(n));
  return e.desde === e.hasta ? a(e.desde) : `${a(e.desde)}–${a(e.hasta)}`;
};

const doble = (es?: string, en?: string) => ({es: es ?? '', en: en || es || ''});
type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const conIndice = (f: Omit<Ficha, 'indice'>, temas: Tema[]): Ficha => {
  const t = temas.find((x) => x.id === f.tema);
  const partes = [f.id, f.titulo.es, f.titulo.en, f.subtitulo.es, f.subtitulo.en, f.resumen.es, f.resumen.en, f.lugar.es, f.lugar.en,
    t?.es, t?.en, textoEra(f.era, 'es'), textoEra(f.era, 'en')];
  const n = (...xs: (string | undefined)[]) => normalizar(xs.filter(Boolean).join(' '));
  return {...f, indice: normalizar(partes.filter(Boolean).join(' ')), campos: {
    titulo: n(f.titulo.es, f.titulo.en), lugar: n(f.lugar.es, f.lugar.en), subtitulo: n(f.subtitulo.es, f.subtitulo.en),
    tema: n(t?.es, t?.en), resto: n(f.id, f.resumen.es, f.resumen.en, textoEra(f.era, 'es'), textoEra(f.era, 'en')),
  }};
};

export const fichasDeEscenarios = (lista: Raw[], temas: Tema[]): Ficha[] => lista.map((e) => conIndice({
  clase: 'escenario', id: e.id, tema: e.tema ?? '', numero: e.numero, duracion: e.duracion,
  titulo: doble(e.titulo, e.titulo_en), subtitulo: doble(e.subtitulo, e.subtitulo_en), resumen: doble(e.tesis, e.tesis_en),
  lugar: doble(e.lugar, e.lugar_en), era: e.era ?? {desde: 2026, hasta: 2026},
  formatos: (['h', 'v'] as const).filter((f) => e.proyectos?.[f]),
  idiomas: e.titulo_en && e.tesis_en ? ['es', 'en'] : ['es'],
}, temas));

export const fichasDeCadenas = (lista: Raw[], temas: Tema[]): Ficha[] => lista.map((c) => {
  const paises = [...new Set((c.nodos ?? []).map((n: Raw) => n.pais?.es).filter(Boolean))] as string[];
  const paisesEn = [...new Set((c.nodos ?? []).map((n: Raw) => n.pais?.en).filter(Boolean))] as string[];
  return conIndice({
    clase: 'cadena', id: c.id, tema: c.tema ?? '', vista: 'cadenas',
    titulo: doble(c.titulo?.es, c.titulo?.en), subtitulo: doble(c.subtitulo?.es, c.subtitulo?.en),
    resumen: doble(`${(c.etapas ?? []).length} etapas · ${(c.nodos ?? []).length} eslabones con fuente`,
      `${(c.etapas ?? []).length} stages · ${(c.nodos ?? []).length} sourced links`),
    lugar: doble(paises.slice(0, 4).join(' · '), paisesEn.slice(0, 4).join(' · ')), era: c.era ?? {desde: 2026, hasta: 2026},
    formatos: ['h', 'v'], idiomas: c.titulo?.en ? ['es', 'en'] : ['es'],
  }, temas);
});

export const fichasDeBatallas = (lista: Raw[], temas: Tema[]): Ficha[] => lista.map((b) => conIndice({
  clase: 'batalla', id: b.id, tema: b.tema ?? '', vista: 'historia',
  titulo: doble(b.ficha?.es?.nombre ?? b.nombre, b.ficha?.en?.nombre), subtitulo: doble(b.ficha?.es?.bandos, b.ficha?.en?.bandos),
  resumen: doble(b.subtitulo, b.ficha?.en?.anio), lugar: doble(b.lugar?.es ?? b.capital?.nombre, b.lugar?.en),
  era: {desde: b.anio, hasta: b.anio}, formatos: ['h', 'v'], idiomas: b.ficha?.en ? ['es', 'en'] : ['es'],
}, temas));

export const fichasDeColecciones = (lista: Raw[], temas: Tema[]): Ficha[] => lista.map((c) => conIndice({
  clase: 'coleccion', id: c.id, tema: c.tema ?? '', vista: c.vista,
  titulo: doble(c.titulo, c.titulo_en), subtitulo: doble(c.subtitulo, c.subtitulo_en), resumen: doble(c.fuentes, c.fuentes_en),
  lugar: doble(c.lugar, c.lugar_en), era: c.era, formatos: ['h', 'v'], idiomas: ['es', 'en'],
}, temas));

// ── Búsqueda ─────────────────────────────────────────────────────────────────────────────────
// Cada palabra debe aparecer (en cualquier idioma), directamente, por sinónimo ES/EN (tren → ferrocarril, chips →
// semiconductores, ww2 → segunda guerra mundial) o con una errata (ferrocaril, semiconductres). Un año vale si cae en la
// época. Los resultados se ordenan por dónde coincide: el título pesa más que el lugar, el tema o el resumen.

/** Grupos de sinónimos (ya normalizados). Una entrada de varias palabras se busca como frase. */
export const SINONIMOS: string[][] = [
  ['ferrocarril', 'ferrocarriles', 'tren', 'trenes', 'railway', 'railways', 'railroad', 'rail', 'train', 'trains', 'locomotora', 'locomotive'],
  ['semiconductores', 'semiconductor', 'semiconductors', 'chips', 'chip', 'microchips'],
  ['segunda guerra mundial', 'ww2', 'wwii', 'second world war', 'world war ii', 'world war 2', 'iigm'],
  ['primera guerra mundial', 'ww1', 'wwi', 'first world war', 'world war i', 'great war', 'gran guerra', 'igm'],
  ['guerra fria', 'cold war'],
  ['petroleo', 'oil', 'crudo', 'crude'],
  ['frente', 'frentes', 'front', 'fronts', 'front lines'],
  ['batalla', 'batallas', 'battle', 'battles'],
  ['comercio', 'trade', 'mercancias', 'goods'],
  ['ruta', 'rutas', 'route', 'routes'],
  ['estrecho', 'strait'],
  ['imperio', 'empire'],
  ['china', 'chinese', 'chino'],
  ['rusia', 'russia', 'urss', 'ussr', 'sovietica', 'soviet'],
  ['estados unidos', 'eeuu', 'usa', 'united states'],
  ['ucrania', 'ukraine'],
  ['taiwan', 'formosa'],
];

const tokens = (s: string) => s.split(' ').filter(Boolean);
/** Distancia de edición con trasposiciones (ferrocaril, railwya: 1 errata). */
const distancia = (a: string, b: string, max: number) => {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = Array.from({length: a.length + 1}, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
};
const erratasPermitidas = (p: string) => (p.length >= 8 ? 2 : p.length >= 5 ? 1 : 0);

/** Alternativas de una palabra: ella misma y sus sinónimos. */
const alternativas = (p: string, erratas: boolean) => {
  const max = erratas ? erratasPermitidas(p) : 0;
  const g = SINONIMOS.find((x) => x.includes(p)) ?? (max ? SINONIMOS.find((x) => x.some((y) => !y.includes(' ') && distancia(p, y, max) <= max)) : undefined);
  return g ? [p, ...g.filter((x) => x !== p)] : [p];
};

/** Une palabras de la búsqueda que forman un sinónimo de varias palabras («cold war», «world war ii»). */
const palabrasDe = (q: string) => {
  const ps = tokens(q);
  const frases = SINONIMOS.flat().filter((x) => x.includes(' ')).sort((a, b) => b.length - a.length);
  const out: string[] = [];
  for (let i = 0; i < ps.length; i++) {
    const f = frases.find((x) => ps.slice(i, i + x.split(' ').length).join(' ') === x);
    if (f) {
      out.push(f);
      i += f.split(' ').length - 1;
    } else out.push(ps[i]);
  }
  return out;
};

/** Palabra entera (o su plural); las de 5+ letras valen también como comienzo de palabra («ferrocarril» → «ferrocarriles»).
 *  Nunca en mitad de otra palabra: «tren» no es «trenches», «rail» no es «trail». Las frases, tal cual. */
const contiene = (campo: string, alt: string) => {
  if (alt.includes(' ')) return ` ${campo} `.includes(` ${alt} `);
  return tokens(campo).some((t) => t === alt || t === `${alt}s` || t === `${alt}es` || (alt.length >= 5 && t.startsWith(alt)));
};

/** Cómo coincide una palabra con un texto: 1 directa, .8 sinónimo, .6 errata, 0 nada; y qué término lo logró. */
const encaje = (campo: string, p: string, erratas: boolean): [number, string] => {
  const alts = alternativas(p, erratas);
  for (const [i, a] of alts.entries()) if (contiene(campo, a)) return [i ? 0.8 : 1, a];
  const max = erratas ? erratasPermitidas(p) : 0;
  if (max) for (const t of tokens(campo)) if (t.length >= 4 && distancia(p, t, max) <= max) return [0.6, t];
  return [0, ''];
};

export interface Resultado {ficha: Ficha; puntos: number; terminos: string[]}

const PESOS: [keyof NonNullable<Ficha['campos']>, number][] = [['titulo', 10], ['lugar', 5], ['subtitulo', 4], ['tema', 3], ['resto', 2]];

/** Puntúa una ficha para la búsqueda; null si alguna palabra no aparece. */
export const puntuar = (f: Ficha, texto: string, erratas = false): Resultado | null => {
  const q = normalizar(texto);
  if (!q) return {ficha: f, puntos: 0, terminos: []};
  const campos = f.campos ?? {titulo: f.indice, lugar: '', subtitulo: '', tema: '', resto: ''};
  let puntos = 0;
  const terminos: string[] = [];
  const bc = /\b(a c|bc)\b/.test(q);
  for (const p of palabrasDe(q)) {
    if (p === 'a' || p === 'c' || p === 'bc') continue;
    if (/^-?\d{3,4}$/.test(p)) {
      const n = Number(p);
      const enEra = (x: number) => x >= f.era.desde && x <= f.era.hasta;
      if (enEra(n) || (bc && n > 0 && enEra(-n))) {
        puntos += 6;
        continue;
      }
    }
    let mejor = 0;
    for (const [campo, peso] of PESOS) {
      const [k, termino] = encaje(campos[campo], p, erratas);
      if (!k) continue;
      const extra = campo === 'titulo' && tokens(campos.titulo).some((t) => t.startsWith(termino)) ? 2 : 0;
      mejor = Math.max(mejor, k * (peso + extra));
      if (!terminos.includes(termino)) terminos.push(termino);
    }
    if (!mejor && /^\d+$/.test(p) && f.indice.includes(p)) mejor = 1;
    if (!mejor) return null;
    puntos += mejor;
  }
  if (campos.titulo.includes(q)) puntos += 8;
  return {ficha: f, puntos, terminos};
};


const pasaFiltros = (f: Ficha, o: Filtros) => (!o.tema || f.tema === o.tema) && f.era.hasta >= o.desde && f.era.desde <= o.hasta &&
  (!o.formato || f.formatos.includes(o.formato)) && (!o.idioma || f.idiomas.includes(o.idioma));

export const filtrar = (fichas: Ficha[], o: Filtros) => {
  const erratas = conErratas(fichas, o.texto);
  return fichas.filter((f) => pasaFiltros(f, o) && !!puntuar(f, o.texto, erratas));
};

/** Búsqueda ordenada: de más a menos pertinente (empate: orden del catálogo). */
// Las erratas solo entran si lo escrito tal cual (con sinónimos) no encuentra nada en todo el catálogo: así «chips» no
// trae «ships» ni «frente» trae «fuente», pero «ferrocaril» o «watrloo» sí encuentran lo suyo.
const conErratas = (fichas: Ficha[], texto: string) => !fichas.some((f) => puntuar(f, texto));
export const coincide = (f: Ficha, texto: string, todas?: Ficha[]) => !!puntuar(f, texto, todas ? conErratas(todas, texto) : true);
export const buscar = (fichas: Ficha[], o: Filtros): Resultado[] => {
  const erratas = conErratas(fichas, o.texto);
  return fichas.filter((f) => pasaFiltros(f, o)).map((f) => puntuar(f, o.texto, erratas)).filter((r): r is Resultado => !!r)
    .map((r, i) => ({r, i})).sort((a, b) => b.r.puntos - a.r.puntos || a.i - b.i).map((x) => x.r);
};

/** Tramos de «texto» (índices del original) que coinciden con los términos normalizados, para resaltarlos. */
export const rangosResaltado = (texto: string, terminos: string[]): [number, number][] => {
  const plano = [...texto].map((c) => normalizar(c) || ' ').map((c) => c[0]).join('');
  const rangos: [number, number][] = [];
  for (const t of terminos) {
    if (!t) continue;
    for (let i = plano.indexOf(t); i >= 0; i = plano.indexOf(t, i + t.length)) rangos.push([i, i + t.length]);
  }
  rangos.sort((a, b) => a[0] - b[0]);
  const unidos: [number, number][] = [];
  for (const r of rangos) {
    const u = unidos[unidos.length - 1];
    if (u && r[0] <= u[1]) u[1] = Math.max(u[1], r[1]);
    else unidos.push([...r]);
  }
  return unidos;
};

/** Épocas de un clic (sustituyen al «Desde / Hasta»). */
export const EPOCAS: {id: string; es: string; en: string; desde: number; hasta: number}[] = [
  {id: 'antiguedad', es: 'Antigüedad', en: 'Antiquity', desde: -3000, hasta: 499},
  {id: 'medieval', es: 'Edad Media', en: 'Middle Ages', desde: 500, hasta: 1499},
  {id: 'moderna', es: '1500–1800', en: '1500–1800', desde: 1500, hasta: 1799},
  {id: 's19', es: '1800–1914', en: '1800–1914', desde: 1800, hasta: 1913},
  {id: 'guerras', es: '1914–1945', en: '1914–1945', desde: 1914, hasta: 1945},
  {id: 'guerra-fria', es: 'Guerra Fría', en: 'Cold War', desde: 1946, hasta: 1991},
  {id: 'hoy', es: 'Hoy', en: 'Today', desde: 1992, hasta: 2026},
];
export const epocaDe = (o: Filtros) => EPOCAS.find((e) => e.desde === o.desde && e.hasta === o.hasta)?.id ?? '';

/** Hitos del filtro de época (Antigüedad → 2026). */
export const HITOS_ERA: {anio: number; es: string; en: string}[] = [
  {anio: -3000, es: 'Antigüedad', en: 'Antiquity'}, {anio: 500, es: 'Edad Media (500)', en: 'Middle Ages (500)'},
  {anio: 1500, es: '1500', en: '1500'}, {anio: 1800, es: '1800', en: '1800'}, {anio: 1900, es: '1900', en: '1900'},
  {anio: 1914, es: '1914', en: '1914'}, {anio: 1945, es: '1945', en: '1945'}, {anio: 1991, es: '1991', en: '1991'},
  {anio: 2000, es: '2000', en: '2000'}, {anio: 2026, es: '2026', en: '2026'},
];
