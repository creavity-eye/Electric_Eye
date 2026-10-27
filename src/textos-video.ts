// Textos de vídeo en inglés (encargo F, parte 2). Un escenario de la galería abierto o renderizado con la interfaz en
// inglés pasa a proyecto en inglés: opciones.idioma 'en' (nombres de países y ciudades del mapa con name_en / nombre_en,
// años «BC/AD», fechas «JAN…DEC», créditos y unidades del overlay) y sus textos de pantalla (títulos, subtítulos,
// rótulos, leyendas, etiquetas de cifra y fuente) por la tabla public/escenarios/textos-en.json (español → inglés).
// Lo que no esté en la tabla queda como está (nombres propios: «Natural Earth», «HIMARS»…). La narración (guion de
// locución) no se toca. El código interno y los ids no cambian.
import type {Proyecto} from './proyecto';

/** Campos con texto de pantalla en elementos, entradas de leyenda, barras y en el propio proyecto («prefijo» y «sufijo»
 *  de las cifras: « horas», «7.000–»). */
const CAMPOS = new Set(['texto', 'subtitulo', 'nombre', 'etiqueta', 'titulo', 'pie', 'conclusion', 'fuente', 'rotulo', 'unidad', 'prefijo', 'sufijo',
  // Bando: la leyenda de bandos lo pinta (src/epocas.ts); se traduce en todos los elementos a la vez, así siguen casando.
  'bando']);

const MESES: Record<string, string> = {ENE: 'JAN', ABR: 'APR', AGO: 'AUG', DIC: 'DEC'};
const MESES_ABREV: Record<string, string> = {'ene.': 'Jan.', 'feb.': 'Feb.', 'mar.': 'Mar.', 'abr.': 'Apr.', 'may.': 'May',
  'jun.': 'Jun.', 'jul.': 'Jul.', 'ago.': 'Aug.', 'sept.': 'Sept.', 'sep.': 'Sep.', 'oct.': 'Oct.', 'nov.': 'Nov.', 'dic.': 'Dec.'};

/** Un texto al inglés: tabla exacta y, si no está, patrones de fechas y nombres internos con número. */
export function textoEnIngles(es: string, tabla: Record<string, string>): string {
  if (tabla[es] !== undefined) return tabla[es];
  let m = es.match(/^(Fecha|Época|Hilera) (.+)$/);
  if (m) return `${{Fecha: 'Date', Época: 'Era', Hilera: 'Row'}[m[1] as 'Fecha' | 'Época' | 'Hilera']} ${textoEnIngles(m[2], tabla)}`;
  m = es.match(/^(.+) · (Horizontal|Vertical)$/);
  if (m) return `${textoEnIngles(m[1], tabla)} · ${m[2] === 'Horizontal' ? 'Landscape' : 'Vertical'}`;
  // Fechas de rótulo: «1 DIC 1991», «AGO–SEP 1914», «Torgau · 25 abr. 1945» (si el resto ya está en inglés).
  const fechas = es.replace(/\b(ENE|ABR|AGO|DIC)\b/g, (x) => MESES[x])
    .replace(/\b(ene|feb|mar|abr|may|jun|jul|ago|sept|sep|oct|nov|dic)\./g, (x) => MESES_ABREV[x] ?? x);
  return fechas;
}

/** Copia del proyecto con los textos de pantalla en inglés y el mapa en inglés (opciones.idioma 'en'). */
export function proyectoEnIngles(p: Proyecto, tabla: Record<string, string>): Proyecto {
  const copia = structuredClone(p);
  const recorrer = (o: unknown, clave: string) => {
    if (Array.isArray(o)) { o.forEach((x) => recorrer(x, clave)); return; }
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
      if (k === 'narracion' || k === 'id' || k === 'opciones') continue;
      if (typeof v === 'string' && CAMPOS.has(k) && v.trim()) (o as Record<string, unknown>)[k] = textoEnIngles(v, tabla);
      else recorrer(v, k);
    }
  };
  recorrer(copia, '');
  copia.opciones = {...copia.opciones, idioma: 'en'};
  return copia;
}

let tablaEscenarios: Promise<Record<string, string>> | null = null;
/** Tabla español → inglés de los textos de los escenarios (una vez por pestaña; vacía si falla). */
export const cargarTablaEscenarios = () => (tablaEscenarios ??= fetch(new URL('escenarios/textos-en.json', document.baseURI))
  .then((r) => (r.ok ? (r.json() as Promise<Record<string, string>>) : {}))
  .catch(() => ({})));
