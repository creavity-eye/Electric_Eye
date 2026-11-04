// Revisión estática del idioma (parte de scripts/prueba-idioma-total.mjs): cada texto fijo de interfaz en español que el
// código escribe (avisos con avisar(), confirm/alert, textContent/title/placeholder/aria-label literales, el(…, 'texto'))
// tiene que tener inglés en el diccionario o en un patrón de src/i18n.ts. Así un aviso que la prueba no llega a
// provocar (un error de red, un caso raro) tampoco sale en español con la interfaz en inglés.
// Uso: node --experimental-strip-types --no-warnings scripts/idioma-estatico.mjs   (sale con 1 si falta alguno)
import {readFileSync, readdirSync} from 'node:fs';
import {traducirAlIngles} from '../src/i18n.ts';
import {firmaEspanol} from './firmas-idioma.mjs';

// Archivos que solo pintan datos o el vídeo (tienen su propio texto en inglés por idioma del vídeo) quedan fuera.
const FUERA = /^(i18n|catalogo3d.*|ciudades-en|historia-en|armas-.*|monumentos-.*|modelos-.*|hitos.*|kit-.*|edificios-.*|ciudad-vida.*|anatomy.*|capas-datos|tematicas|objetos3d)\.ts$/;
// Un literal: '…', "…" o `…` (con ${…} dentro). Una cadena: literales y nombres sueltos unidos con «+».
const LIT = String.raw`(?:'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|` + '`(?:\\\\.|\\$\\{[^}]*\\}|[^`\\\\])*`)';
const TERMINO = String.raw`(?:${LIT}|[\w.]+(?:\([^()\n]*\))?)`;
const CADENA = String.raw`${LIT}(?:\s*\+\s*${TERMINO})*`;
const LLAMADA = new RegExp(String.raw`\b(?:avisar|confirm|alert|window\.confirm|window\.alert)\(\s*(${CADENA})\s*[),]`, 'g');
const PROPIEDAD = new RegExp(String.raw`\b(?:textContent|title|placeholder|'aria-label'|ariaLabel)\s*[:=]\s*(${CADENA})\s*[,;})\n]`, 'g');
// crear('p', 'clase', 'texto') / el('p', 'clase', 'texto'): el tercer argumento es el texto.
const CREAR = new RegExp(String.raw`\b(?:crear|el)\(\s*'[\w-]+'\s*,\s*'[^']*'\s*,\s*(${CADENA})\s*[,)]`, 'g');

/**
 * Qué poner en lugar de un hueco `${…}` para probar el texto: el singular de un plural (`plural(n, 'vídeo', 'vídeos')`
 * → «1 vídeo»; `${n === 1 ? '' : 's'}` → nada), la rama vacía de un condicional (`${x ? ', inclinación …' : ''}`) y,
 * si no, «1» (los patrones aceptan cifras y nombres).
 */
const sustituto = (h) => {
  if (/^\s*fmtS\(/.test(h)) return '1,0 s'; // segundos de lectura («2,4 s»)
  let m = h.match(/^\s*plural\([^,]+,\s*'([^']*)'/);
  if (m) return `1 ${m[1]}`;
  m = h.match(/\?\s*(['"`])([^]*?)\1\s*:\s*(['"`])([^]*?)\3\s*$/);
  if (m) return m[2] === '' || m[4] === '' ? '' : m[2].replace(/\$\{[^}]*\}/g, '1');
  return '${1}';
};

/**
 * Código sin comentarios y con cada hueco de plantilla `${…}` (aunque lleve otras plantillas dentro) cambiado por
 * `${1}`, conservando los saltos de línea (para dar la línea buena).
 */
function simplificar(src) {
  let out = '';
  let i = 0;
  const saltos = (t) => t.replace(/[^\n]/g, '');
  // Salta un hueco ${…} equilibrado desde src[i] === '{' y devuelve el índice tras su '}'.
  const hueco = (k) => {
    let prof = 0;
    for (; k < src.length; k++) {
      const c = src[k];
      if (c === '`') { k = plantilla(k + 1, null) - 1; continue; }
      if (c === "'" || c === '"') { const f = src.indexOf(c, k + 1); k = f < 0 ? src.length : f; continue; }
      if (c === '{') prof++;
      else if (c === '}' && --prof === 0) return k + 1;
    }
    return k;
  };
  // Recorre una plantilla desde tras su '`'; si `acc` no es null, va escribiendo en él. Devuelve el índice tras el '`'.
  const plantilla = (k, acc) => {
    for (; k < src.length; k++) {
      const c = src[k];
      if (c === '\\') { if (acc) acc.s += c + src[k + 1]; k++; continue; }
      if (c === '`') { if (acc) acc.s += '`'; return k + 1; }
      if (c === '$' && src[k + 1] === '{') { const f = hueco(k + 1); if (acc) acc.s += sustituto(src.slice(k + 2, f - 1)) + saltos(src.slice(k, f)); k = f - 1; continue; }
      if (acc) acc.s += c;
    }
    return k;
  };
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { const f = src.indexOf('\n', i); i = f < 0 ? src.length : f; continue; }
    if (c === '/' && src[i + 1] === '*') { const f = src.indexOf('*/', i + 2); const fin = f < 0 ? src.length : f + 2; out += saltos(src.slice(i, fin)); i = fin; continue; }
    if (c === "'" || c === '"') {
      let k = i + 1;
      while (k < src.length && src[k] !== c && src[k] !== '\n') k += src[k] === '\\' ? 2 : 1;
      out += src.slice(i, k + 1); i = k + 1; continue;
    }
    if (c === '`') { const acc = {s: '`'}; i = plantilla(i + 1, acc); out += acc.s; continue; }
    out += c; i++;
  }
  return out;
}

// Rótulos de los controles del inspector y de los paneles: primer argumento de cNum('Bajada (s)', …), chk('Ríos', …)…
const CONTROL = new RegExp(String.raw`\b(?:cNum|cTexto|cSelect|cCheck|cColor|cRango|cPais|chk|rango|boton|botonDe|campo)\(\s*(${CADENA})\s*[,)]`, 'g');
// Opciones de un desplegable: ['valor', 'Rótulo'].
const OPCION = new RegExp(String.raw`\[\s*'[\w-]*'\s*,\s*((?=['"\x60][A-ZÁÉÍÓÚÑ¿])${CADENA})\s*\]`, 'g');

// Tablas de rótulos: const NOMBRE_TIPO = {pais: 'País', …} (sus valores se pintan en la interfaz).
const TABLA = /\bconst (?:NOMBRE|NOMBRES|ETIQUETA|ETIQUETAS|TITULO|TITULOS|ROTULO|ROTULOS)\w*\b[^=\n]*=\s*\{([^}]*)\}/g;
const VALOR_TABLA = /\w+\s*:\s*('(?:\\.|[^'\\\n])*')/g;

/** Valor de una cadena del código: los literales tal cual, cada hueco (${x} o un nombre) como «1». */
const valor = (cadena) => [...cadena.matchAll(new RegExp(TERMINO, 'g'))].map(([t]) => {
  if (!/^['"`]/.test(t)) return '1';
  return t.slice(1, -1).replace(/\$\{[^}]*\}/g, '1').replace(/\\n/g, '\n').replace(/\\(['"`\\])/g, '$1');
}).join('');

export function revisarEstatico() {
  const faltan = [];
  for (const f of readdirSync('src').filter((x) => x.endsWith('.ts') && !FUERA.test(x))) {
    const fuente = readFileSync(`src/${f}`, 'utf8');
    // Comentarios fuera (sin tocar los saltos de línea, para dar la línea buena).
    const codigo = simplificar(fuente);
    for (const re of [LLAMADA, PROPIEDAD, CREAR, CONTROL, OPCION]) {
      for (const m of codigo.matchAll(re)) {
        const texto = valor(m[1]).trim();
        if (!texto || !firmaEspanol(texto)) continue;
        // Entero (los patrones de varias líneas) o, si no, línea a línea (confirm con varias frases).
        const entero = traducirAlIngles(texto);
        const en = entero !== texto ? entero : texto.split('\n').map((x) => (x.trim() ? traducirAlIngles(x.trim()) : x)).join('\n');
        // En el inglés pueden quedar claves entre comillas («"nombre"») o en «…»: son literales del formato, no español.
        if (en === texto || firmaEspanol(en.replace(/"[^"]*"|«[^»]*»/g, ' '))) faltan.push({texto, sitio: `src/${f}:${codigo.slice(0, m.index).split('\n').length}`});
      }
    }
    for (const t of codigo.matchAll(TABLA)) {
      for (const v of t[1].matchAll(VALOR_TABLA)) {
        const texto = valor(v[1]).trim();
        if (texto && firmaEspanol(texto) && (traducirAlIngles(texto) === texto || firmaEspanol(traducirAlIngles(texto)))) {
          faltan.push({texto, sitio: `src/${f}:${codigo.slice(0, t.index + v.index).split('\n').length}`});
        }
      }
    }
  }
  return faltan;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const faltan = revisarEstatico();
  for (const {texto, sitio} of faltan) console.log(`${sitio}  «${texto.slice(0, 140)}»`);
  console.log(`${faltan.length} textos de interfaz en español sin inglés`);
  process.exit(faltan.length ? 1 : 0);
}
