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
  return {...f, indice: normalizar(partes.filter(Boolean).join(' '))};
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

/** Cada palabra de la búsqueda debe aparecer (en cualquier idioma). Un año («1846», «-216») vale si cae en la época. */
export const coincide = (f: Ficha, texto: string) => {
  const q = normalizar(texto);
  if (!q) return true;
  return q.split(' ').every((p) => {
    if (/^-?\d{3,4}$/.test(p)) {
      const n = Number(p);
      if (n >= f.era.desde && n <= f.era.hasta) return true;
      if (n > 0 && -n >= f.era.desde && -n <= f.era.hasta && /a c|bc/.test(q)) return true;
    }
    if (p === 'a' || p === 'c' || p === 'bc') return true;
    return f.indice.includes(p);
  });
};

export const filtrar = (fichas: Ficha[], o: Filtros) => fichas.filter((f) =>
  (!o.tema || f.tema === o.tema) && f.era.hasta >= o.desde && f.era.desde <= o.hasta &&
  (!o.formato || f.formatos.includes(o.formato)) && (!o.idioma || f.idiomas.includes(o.idioma)) && coincide(f, o.texto));

/** Hitos del filtro de época (Antigüedad → 2026). */
export const HITOS_ERA: {anio: number; es: string; en: string}[] = [
  {anio: -3000, es: 'Antigüedad', en: 'Antiquity'}, {anio: 500, es: 'Edad Media (500)', en: 'Middle Ages (500)'},
  {anio: 1500, es: '1500', en: '1500'}, {anio: 1800, es: '1800', en: '1800'}, {anio: 1900, es: '1900', en: '1900'},
  {anio: 1914, es: '1914', en: '1914'}, {anio: 1945, es: '1945', en: '1945'}, {anio: 1991, es: '1991', en: '1991'},
  {anio: 2000, es: '2000', en: '2000'}, {anio: 2026, es: '2026', en: '2026'},
];
