// Textos de pantalla al inglés en el servidor (copia de src/textos-video.ts, proyectoEnIngles): tabla exacta
// public/escenarios/textos-en.json y, si un texto no está entero, por trozos: las partes de una línea de fuentes
// («A · B · C»), lo que va entre paréntesis («(medido sobre el mapa)») y las fechas. Lo usan el conector (proyecto en
// inglés, batalla_historica) y los reels de 90 s en inglés (scripts/reel-maestro/reels.mjs). Lo que no esté en la tabla
// queda como está (nombres propios); scripts/prueba-reel-90.mjs falla si en un proyecto en inglés queda texto en español.
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
/** Campos con texto de pantalla (los mismos que src/textos-video.ts). */
export const CAMPOS_TEXTO_EN = new Set(['texto', 'subtitulo', 'nombre', 'etiqueta', 'titulo', 'pie', 'conclusion', 'fuente', 'rotulo', 'unidad',
  'prefijo', 'sufijo', 'bando']);
const MESES = {ENE: 'JAN', ABR: 'APR', AGO: 'AUG', DIC: 'DEC'};
let tabla = null;
export const tablaTextosEn = () => (tabla ??= JSON.parse(readFileSync(join(RAIZ, 'public', 'escenarios', 'textos-en.json'), 'utf8')));
/** Búsqueda en la tabla sin distinguir mayúsculas (devuelve la traducción con la caja del original si iba en mayúsculas). */
const buscar = (s) => {
  const t = tablaTextosEn();
  if (t[s] !== undefined) return t[s];
  const k = Object.keys(t).find((x) => x.toLowerCase() === s.toLowerCase());
  if (k === undefined) return undefined;
  return s === s.toUpperCase() ? t[k].toUpperCase() : t[k];
};

/** Un texto al inglés: entero, si no por « · », por paréntesis y por «Rótulo: resto»; las fechas en mayúsculas. */
export const textoEnIngles = (es) => {
  if (typeof es !== 'string' || !es.trim()) return es;
  const exacto = buscar(es.trim());
  if (exacto !== undefined) return es.replace(es.trim(), exacto);
  if (es.includes(' · ')) return es.split(' · ').map(textoEnIngles).join(' · ');
  const par = es.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (par) return `${par[1] ? `${textoEnIngles(par[1])} ` : ''}(${textoEnIngles(par[2])})`;
  const dos = es.match(/^([^:]{2,30}):\s+(.+)$/);
  if (dos && buscar(dos[1]) !== undefined) return `${buscar(dos[1])}: ${textoEnIngles(dos[2])}`;
  const coma = es.match(/^(.+?),\s*(\d{4})$/);
  if (coma && buscar(coma[1]) !== undefined) return `${buscar(coma[1])}, ${coma[2]}`;
  return es.replace(/\b(ENE|ABR|AGO|DIC)\b/g, (x) => MESES[x]);
};

/** Pasa al inglés (en el sitio) los textos de pantalla del proyecto y pone opciones.idioma 'en' (nombres del mapa). */
export const proyectoEnIngles = (p) => {
  const recorrer = (o) => {
    if (Array.isArray(o)) return o.forEach(recorrer);
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      if (k === 'narracion' || k === 'id' || k === 'opciones') continue;
      if (typeof v === 'string' && CAMPOS_TEXTO_EN.has(k) && v.trim()) o[k] = textoEnIngles(v);
      else recorrer(v);
    }
  };
  recorrer(p);
  p.opciones = {...p.opciones, idioma: 'en'};
  return p;
};

/** Palabras que delatan español en un texto de pantalla (para las pruebas). */
export const PARECE_ESPANOL = /[áéíóúñ¿¡]|\b(de|del|la|las|el|los|con|para|por|que|sin|una?|y|en|sobre|mapa|fuentes?|medido|días|millones|energía|vecinos)\b/i;
/** Textos de pantalla del proyecto que siguen en español: [{campo, texto}]. */
export const textosEnEspanol = (p) => {
  const out = [];
  const recorrer = (o) => {
    if (Array.isArray(o)) return o.forEach(recorrer);
    if (!o || typeof o !== 'object' || o.oculto) return;
    for (const [k, v] of Object.entries(o)) {
      if (k === 'narracion' || k === 'id' || k === 'opciones') continue;
      if (typeof v === 'string' && CAMPOS_TEXTO_EN.has(k) && PARECE_ESPANOL.test(v)) out.push({campo: k, texto: v});
      else recorrer(v);
    }
  };
  recorrer(p);
  return out;
};
