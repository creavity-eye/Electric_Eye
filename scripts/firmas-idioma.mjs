import {readFileSync} from 'node:fs';

// Palabras-firma del español y del inglés para la red de seguridad del idioma (scripts/prueba-idioma-total.mjs).
// Un texto visible con la interfaz (o el vídeo) en inglés no puede llevar ninguna firma del español, y al revés.
// Las firmas son palabras que NO existen en el otro idioma (o casi nunca: «de», «con», «the», «with»), más las letras
// propias del español (ñ, tildes, ¿¡). Los nombres propios que se escriben igual en los dos idiomas (lugares con tilde
// que el inglés conserva, marcas, fuentes de datos, piezas del catálogo) van en las listas blancas y se quitan antes.

/** Firmas del español: letras propias y palabras de uso común que no existen en inglés. */
// Límites de palabra con letras Unicode: con \b, «NAPOLÉON» (francés, en una bandera) daba la palabra inglesa «ON».
const ANTES = '(?<![\\p{L}\\p{N}])', DESPUES = '(?![\\p{L}\\p{N}])';
export const FIRMA_ES = new RegExp('[¿¡]|' + ANTES + '(' + [
  // Palabras gramaticales.
  'de', 'del', 'la', 'las', 'el', 'los', 'con', 'para', 'por', 'que', 'sin', 'una', 'uno', 'unos', 'unas', 'y', 'en', 'al', 'se', 'su', 'sus',
  'es', 'son', 'muy', 'esta', 'este', 'estos', 'estas', 'cuando', 'donde', 'pero', 'hasta', 'desde', 'sobre', 'entre', 'cada', 'todo',
  'todos', 'todas', 'nada', 'puede', 'hay', 'lo', 'le', 'les', 'ya', 'otro', 'otra', 'otros', 'mismo', 'misma', 'aquí', 'ahora',
  // Interfaz y vídeo.
  'mapa', 'mapas', 'ciudad', 'ciudades', 'frente', 'frentes', 'ruta', 'rutas', 'texto', 'textos', 'zona', 'zonas', 'capa', 'capas',
  'fuente', 'fuentes', 'tema', 'claro', 'oscuro', 'guardar', 'abrir', 'nuevo', 'nueva', 'quitar', 'borrar', 'elegir', 'cargando',
  'ficha', 'fichas', 'pieza', 'piezas', 'columna', 'columnas', 'cifra', 'cifras', 'leyenda', 'pista', 'pistas', 'escenarios',
  'cadenas', 'objetos', 'trabajos', 'borrador', 'exportar', 'capturar', 'plantilla', 'plantillas', 'avance', 'cita', 'autor',
  'ferrocarriles', 'ferrocarril', 'estados', 'unidos', 'reino', 'imperio', 'guerra', 'horas', 'semanas', 'meses', 'hoy', 'ayer',
  'rojo', 'azul', 'verde', 'negro', 'blanco', 'gris', 'amarillo', 'naranja', 'morado', 'arriba', 'abajo', 'izquierda', 'derecha',
  'centro', 'cerca', 'lejos', 'grande', 'grandes', 'pequeño', 'tamaño', 'duración', 'velocidad', 'opacidad', 'grosor', 'discontinua',
  'flecha', 'forma', 'estilo', 'vista', 'previa', 'cámara', 'inclinación', 'rumbo', 'segura', 'formato', 'cuadrado',
  'época', 'épocas', 'vídeo', 'vídeos', 'cola', 'listo', 'lista', 'listos', 'hecho', 'aviso', 'avisos', 'sí',
  'buscar', 'busca', 'añade', 'añadir', 'pulsa', 'haz', 'clic', 'elige', 'pon', 'quita', 'cambia', 'cambiar', 'usar', 'ver',
  'mostrar', 'ocultar', 'cerrar', 'cancelar', 'aceptar', 'volver', 'siguiente', 'anterior', 'empezar', 'proyecto', 'proyectos',
  'título', 'subtítulo', 'nombre', 'personaje', 'líder', 'líderes', 'retrato', 'bandera', 'país', 'países', 'fronteras',
].join('|') + ')' + DESPUES, 'iu');

/** Firmas del inglés de interfaz: palabras que no existen en español. */
export const FIRMA_EN = new RegExp(ANTES + '(' + [
  'the', 'and', 'of', 'with', 'for', 'from', 'to', 'your', 'you', 'this', 'that', 'these', 'those', 'is', 'are', 'was', 'be', 'it',
  'its', 'in', 'on', 'at', 'by', 'or', 'not', 'here', 'now', 'there', 'when', 'where', 'which', 'what', 'how',
  'add', 'remove', 'delete', 'save', 'open', 'new', 'untitled', 'map', 'maps', 'country', 'countries', 'city', 'cities', 'layer',
  'layers', 'source', 'sources', 'settings', 'search', 'loading', 'light', 'dark', 'theme', 'click', 'select', 'show', 'hide', 'none',
  'all', 'more', 'less', 'frame', 'title', 'text', 'zone', 'route', 'routes', 'front', 'leader', 'export', 'import', 'history', 'chains',
  'objects', 'scenarios', 'cities', 'jobs', 'draft', 'capture', 'template', 'templates', 'advance', 'quote', 'author', 'railways',
  'railroads', 'united', 'states', 'kingdom', 'empire', 'war', 'hours', 'weeks', 'months', 'today', 'blue', 'green', 'black',
  'white', 'grey', 'gray', 'yellow', 'orange', 'purple', 'top', 'bottom', 'left', 'right', 'size', 'speed', 'opacity', 'width',
  'dashed', 'arrow', 'shape', 'style', 'colour', 'view', 'camera', 'tilt', 'bearing', 'safe', 'square', 'era', 'videos', 'queue',
  'ready', 'done', 'warning', 'warnings', 'yes', 'find', 'press', 'choose', 'put', 'change', 'use', 'close', 'cancel', 'back', 'next',
  'previous', 'start', 'project', 'projects', 'subtitle', 'name', 'character', 'leaders', 'portrait', 'flag', 'borders', 'piece',
  'pieces', 'column', 'figure', 'legend', 'track', 'tracks', 'by', 'year', 'years', 'off',
].join('|') + ')' + DESPUES, 'iu');

/**
 * Nombres propios y términos que se escriben igual en español y en inglés (o que el inglés conserva con tilde).
 * Se borran del texto antes de buscar firmas. Cada entrada, con el motivo si no es obvio.
 */
export const PROPIOS = [
  // Marca, producto y herramientas.
  /Electric Eye/g, /MacroWise/gi, /\bClaude\b/g, /\bMCP\b/g, /\bAPI\b/g, /\bPNG\b/g, /\bJSON\b/g, /\bGPU\b/g, /\bfps\b/g, /\bWebGL\b/g,
  /YouTube/g, /TikTok/g, /Instagram/g, /\bShorts\b/g, /\bReels?\b/g, /\bRenders?\b/g, /\bEditor\b/g, /\bInspector\b/g, /\bPreset\b/g,
  /\bKeyframe\b/gi, /\bzoom\b/gi, /\bAuto\b/g, /\bDemo\b/g, /\bPin\b/g, /\bMP4\b/g, /\bH\.264\b/g, /\bSRT\b/g, /\bVTT\b/g, /\bHUD\b/g,
  // Fuentes de datos (se citan con su nombre original).
  /Natural Earth/g, /historical-basemaps/g, /OpenStreetMap/g, /OpenFreeMap/g, /\bOSM\b/g, /Wikidata/g, /Wikimedia Commons/g, /Wikipedia/g,
  /DeepStateMap/g, /ESA WorldCover/g, /Our World in Data/g, /World Bank/g, /UN Comtrade/g, /\bSIPRI\b/g, /\bIISS\b/g, /\bCSIS\b/g,
  /Global Fishing Watch/g, /Marine ?Traffic/g, /Lloyd's List/g, /Reuters/g, /The Economist/g, /Britannica/g, /\bODbL\b/g, /CC BY(-SA)?( \d\.\d)?/g,
  /\bGPL-3\.0\b/g, /\bOCHA\b/g, /Paul Benden/g, /\bUKDS\b/g, /Vanderbilt/g, /Statistical Review of World Energy/g, /Energy Institute/g,
  // Topónimos que el inglés escribe igual (con tilde o con artículo español).
  /São Paulo/g, /Bogotá/g, /Brasília/g, /Cúcuta/g, /Medellín/g, /Necoclí/gi, /Asunción/g, /Mazatlán/g, /Querétaro/g, /Mérida/g, /Córdoba/g, /Málaga/g,
  /Cádiz/g, /León/g, /Perú/g, /Bab el-Mandeb/g, /El Salvador/g, /Los Angeles/g, /Las Vegas/g, /San Francisco/g, /San Diego/g, /Santa Cruz/g,
  /Rio de Janeiro/g, /Ciudad Juárez/g, /La Paz/g, /La Habana/g, /Lwów/g, /Kraków/g, /Gdańsk/g, /Łódź/g, /Poznań/g, /Wrocław/g, /Zürich/g,
  /Genève/g, /Montréal/g, /Québec/g, /Réunion/g, /Curaçao/g, /Tōkaidō/g, /Côte d'Ivoire/g, /Al-Ándalus|Al-Andalus/g, /Notre-Dame/g,
  /Arc de Triomphe/g, /Charles de Gaulle/g, /Jet d'Eau/g, /Cristo Rei/g, /Juan Carlos/g, /Álvaro de Bazán/g, /Torre (Latinoamericana|Colpatria)/g,
  // Designaciones y nombres del catálogo 3D (Su-35, Al-Khalid, EL/M-2084, «Le Continent»).
  /\bSu-\d+\w*/g, /\bAl[- ](?=[A-Z])/g, /\bEL\/M\b/g, /\bLe (?=[A-Z])/g, /\bLa (?=[A-Z][a-z]+ [A-Z])/g,
  // Claves y valores de los datos citados como código en las notas de las capas («Properties: nombre, km», «importancia:»,
  // «ruta = …», «categoria: principal | red (…)»): son nombres de campo, iguales en los dos idiomas.
  /\b(importancia|nombre|tipo|categoria|minimo|nivel|anio|fin|pais|ruta|km2|dens|pob|osm|proyecto|desde|operador|operadores|operador_nombre|extranjera|enlaces|nota|fuente_cifra)\b(?=\s*(?:[:=,|(]|\)|\s1–5))/g,
  /(?<=Properties: )\w+/g, /\((principal|secundaria)\)/g, /(?<=\| )red(?= \()/g, /«principal»/g,
  // Nombres propios en las notas de las capas temáticas (gasoductos, cables, ARPANET, disputas).
  /«[a-z0-9]+(?:-[a-z0-9]+)+»/g, /\b[\w.]+ Is\./g, /Historical Canadian Railroads/g,
  // Título de página citado como fuente y direcciones web («deepstatemap.live/license-en.html»).
  /nato\.int · Member countries/g, /\b[\w-]+(?:\.[\w-]+)+\/\S*/g,
  // Citas de fuentes: título de página suelto y rutas de repositorio («cyterat/deepstate-map-data»).
  /\bMember countries\b/g, /\b[\w.]+\/[\w.]*-[\w.-]+\b/g,
  // Cables submarinos (TeleGeography): nombre de la fuente y de su mapa.
  /TeleGeography/g, /Submarine Cable Map/g, /submarinecablemap\.com/g,
  /Blue Stream/g, /Southern Cross/g, /\bFLAG\b/g, /Completion Report/g, /David Rumsey Map Collection/g, /NASA POWER Project/g,
  /Jammu and Kashmir/g, /West of Essequibo/g,
  /Gran Torre Santiago/g, /Parque Central/g, /Al-Kadhimiya/g, /\bde Gaulle\b/g, /\bThe General\b/g, /Blue Marble/g,
  // Etiquetas de idioma («ES · EN») y rutas de archivos del repo.
  /\b(ES|EN)\b/g, /(?<![\p{L}])[XYZ](?![\p{L}])/gu, /\b(public|docs|scripts|src|servidor)\/\S*/g,
  // Medidas imperiales en una fuente («4 ft 8½ in»).
  /\d[\d½¼¾.,]* ?(ft|in)\b/g,
];

/**
 * Palabras españolas con tilde o eñe que usa la interfaz: las de los textos en español del diccionario y de la página
 * (src/i18n.ts, src/main.ts, index.html). Una palabra con tilde en minúscula es español siempre («jerarquía»); con
 * mayúscula puede ser un nombre propio que el inglés conserva («Mataró», «Saint-Étienne»), salvo si la interfaz la usa
 * («Título», «Ríos», «México»: en inglés, «Title», «Rivers», «Mexico»).
 */
const LEXICO_ES = new Set();
for (const f of ['src/i18n.ts', 'src/main.ts', 'index.html']) {
  try { for (const [w] of readFileSync(f, 'utf8').matchAll(/[\p{L}]*[áéíóúñ][\p{L}]*/gu)) LEXICO_ES.add(w.toLowerCase()); } catch { /* fuera del repo */ }
}
// Y los nombres de países y ciudades en español que en inglés se escriben distinto («México» → «Mexico», «Japón» → «Japan»).
for (const f of ['public/data/paises-etiquetas.geojson', 'public/data/ciudades.geojson']) {
  try {
    for (const {properties: p} of JSON.parse(readFileSync(f, 'utf8')).features) {
      if (!p.nombre || !p.nombre_en || p.nombre === p.nombre_en) continue;
      const en = new Set(p.nombre_en.toLowerCase().split(/[^\p{L}]+/u));
      for (const [w] of p.nombre.matchAll(/[\p{L}]*[áéíóúñ][\p{L}]*/gu)) if (!en.has(w.toLowerCase())) LEXICO_ES.add(w.toLowerCase());
    }
  } catch { /* fuera del repo */ }
}
const TILDE = /[\p{L}]*[áéíóúñÁÉÍÓÚÑ][\p{L}]*/gu;
/** Primera palabra con tilde que delata español: minúscula, o con mayúscula si la interfaz la usa. */
const tildeEspanola = (t) => {
  for (const [w] of t.matchAll(TILDE)) {
    if (w[0] === w[0].toLowerCase() || LEXICO_ES.has(w.toLowerCase())) return w;
  }
  return null;
};

/**
 * Quita los nombres propios de un texto, también en mayúsculas: los rótulos del mapa y los títulos van en versalitas
 * («LA PAZ» en un vídeo en inglés daba la firma «LA», cazador 09-11).
 */
const PROPIOS_MAY = PROPIOS.map((re) => new RegExp(re.source, re.flags.includes('i') ? re.flags : `${re.flags}i`));
export const limpiarPropios = (t) => PROPIOS_MAY.reduce((s, re) => s.replace(re, ' '), String(t));

/** ¿Lleva español un texto que debería estar en inglés? Devuelve la firma encontrada o null. */
export const firmaEspanol = (t) => {
  const x = limpiarPropios(t);
  return x.match(FIRMA_ES)?.[0] ?? tildeEspanola(x);
};
// Códigos ISO-3 de país («ARE», «USA»): no son palabras.
const ISO = new Set();
try { for (const {properties: p} of JSON.parse(readFileSync('public/data/paises-etiquetas.geojson', 'utf8')).features) if (p.iso) ISO.add(p.iso); } catch { /* */ }
const sinIso = (t) => t.replace(/\b[A-Z]{3}\b/g, (x) => (ISO.has(x) ? ' ' : x));
// Fuentes de las capas temáticas (public/data/tematicas/catalogo.json): títulos de conjuntos de datos, nombres propios
// en su idioma original («Historical GIS of U.S. Railroads»). En español se citan así; se quitan antes de mirar.
const FUENTES_ES = [];
try {
  for (const c of JSON.parse(readFileSync('public/data/tematicas/catalogo.json', 'utf8'))) for (const k of ['fuente', 'licencia']) if (c[k]) FUENTES_ES.push(c[k]);
} catch { /* */ }
FUENTES_ES.sort((a, b) => b.length - a.length);
// Un crédito citado literalmente entre comillas con © («© ESA WorldCover project 2021 / …») va tal cual lo pide la fuente.
const CITA = /«©[^»]*»|(?<=Crédito: )«[^»]*»/g;

/** ¿Lleva inglés un texto que debería estar en español? */
export const firmaIngles = (t) => sinIso(limpiarPropios(FUENTES_ES.reduce((s, f) => s.split(f).join(' '), String(t)).replace(CITA, ' '))).match(FIRMA_EN)?.[0] ?? null;
