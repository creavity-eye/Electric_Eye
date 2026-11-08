// Cables submarinos (TeleGeography, CC BY-NC-SA 3.0 — uso NO comercial, aprobado por el usuario el 08-11-2026).
// Lógica pura que comparten la herramienta MCP `cables_submarinos` y su prueba (scripts/prueba-cables-submarinos.mjs):
// buscar cables (nombre, propietario, país, región, año) y ajustar las dos capas del catálogo (cables-tg, cables-tg-amarres)
// con año de servicio, amarre, modo de color y cable resaltado.
import {readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const CAPA_CABLES = 'cables-tg';
export const CAPA_AMARRES = 'cables-tg-amarres';
export const CREDITO_CABLES = '© TeleGeography — submarinecablemap.com (CC BY-NC-SA 3.0)';
export const AVISO_NC = {
  es: 'Datos de TeleGeography con licencia CC BY-NC-SA 3.0: el vídeo solo puede usarse sin fines comerciales y lleva la atribución «© TeleGeography — submarinecablemap.com».',
  en: 'TeleGeography data under CC BY-NC-SA 3.0: the video may only be used non-commercially and carries the credit «© TeleGeography — submarinecablemap.com».',
};
export const REGIONES = {
  europa: ['Europa', 'Europe'], 'america-norte': ['América del Norte', 'North America'], caribe: ['Caribe y Centroamérica', 'Caribbean and Central America'],
  'america-sur': ['América del Sur', 'South America'], africa: ['África', 'Africa'], 'oriente-medio': ['Oriente Medio', 'Middle East'],
  asia: ['Asia', 'Asia'], oceania: ['Oceanía', 'Oceania'],
};
const plano = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
/** «Europe», «África», «esp», «ESP» → etiqueta de los datos («europa», «esp»). Si no es región, se toma como ISO-3. */
export const etiquetaAmarre = (s) => {
  const q = plano(s);
  const r = Object.entries(REGIONES).find(([id, [es, en]]) => id === q || plano(es) === q || plano(en) === q);
  return r ? r[0] : q.replace(/\s+/g, '-');
};

let datos = null;
export const cablesDatos = () => (datos ??= JSON.parse(readFileSync(resolve(RAIZ, 'public/datos/cables-submarinos/cables.geojson'), 'utf8')).features);

/** Cables que encajan (cada sistema una vez): texto en nombre, propietarios o proveedores; amarres; año ≤ hasta. */
export const buscarCables = ({texto, amarres, hasta, max = 30} = {}) => {
  const q = plano(texto);
  const tags = (amarres ?? []).map(etiquetaAmarre);
  const vistos = new Map();
  for (const f of cablesDatos()) {
    const c = f.properties;
    if (vistos.has(c.id)) continue;
    if (q && !plano(`${c.nombre} ${c.propietarios} ${c.proveedores} ${c.id}`).includes(q)) continue;
    if (tags.length && !tags.some((t) => ` ${c.amarre} `.includes(` ${t} `))) continue;
    if (hasta != null && !(c.anio != null && c.anio <= hasta)) continue;
    vistos.set(c.id, {id: c.id, nombre: c.nombre, anio: c.anio, planificado: Boolean(c.planificado), km: c.km, propietarios: c.propietarios,
      paises: c.paises, url: c.url});
  }
  const todos = [...vistos.values()];
  return {total: todos.length, cables: todos.slice(0, max)};
};

/** Ids de los cables pedidos por nombre o id (exacto, sin mayúsculas). Los que no existen, con sugerencias. */
export const resolverCables = (nombres) => {
  const ok = [];
  const faltan = [];
  for (const n of nombres ?? []) {
    const q = plano(n);
    const f = cablesDatos().find((x) => plano(x.properties.id) === q || plano(x.properties.nombre) === q);
    if (f) ok.push(f.properties.nombre);
    else faltan.push({pedido: n, parecidos: buscarCables({texto: n, max: 5}).cables.map((c) => c.nombre)});
  }
  return {ok: [...new Set(ok)], faltan};
};

/**
 * Ajusta en `p` las capas de cables ya puestas (la colección «cables-submarinos» las pone): año de servicio, amarres,
 * modo de color, resaltado y si se ven los puntos de amarre. Pura sobre el proyecto: la prueba la llama sin editor.
 */
export const ajustarCables = (p, {anio, amarres, colorPor, resaltar, puntos} = {}) => {
  const avisos = [];
  const lineas = p.elementos.find((e) => e.tipo === 'capa' && e.capa === CAPA_CABLES);
  const pts = p.elementos.find((e) => e.tipo === 'capa' && e.capa === CAPA_AMARRES);
  const tags = amarres?.length ? amarres.map(etiquetaAmarre) : undefined;
  for (const e of [lineas, pts].filter(Boolean)) {
    e.filtro = {...(e.filtro ?? {})};
    if (anio !== undefined) {
      if (anio == null) delete e.filtro.hasta;
      else e.filtro.hasta = Math.round(anio);
    }
    if (amarres !== undefined) {
      if (tags) e.filtro.amarres = tags;
      else delete e.filtro.amarres;
    }
  }
  if (lineas) {
    lineas.estilo = {...(lineas.estilo ?? {})};
    if (colorPor) {
      lineas.estilo.colorPor = colorPor;
      lineas.color = '';
    }
    if (resaltar !== undefined) {
      const r = resolverCables(resaltar);
      for (const f of r.faltan) avisos.push(`No hay ningún cable «${f.pedido}»${f.parecidos.length ? `; ¿quizá ${f.parecidos.join(', ')}?` : ''}`);
      if (r.ok.length) lineas.estilo.resaltar = r.ok;
      else delete lineas.estilo.resaltar;
    }
  }
  if (puntos === false && pts) p.elementos = p.elementos.filter((e) => e !== pts);
  const vivos = buscarCables({amarres: tags ?? lineas?.filtro?.amarres, hasta: lineas?.filtro?.hasta}).total;
  return {cablesVisibles: vivos, avisos};
};
