// Forma de una zona resaltada de una época para la regla 12 (docs/APRENDIZAJES.md; servidor/planos-cine.mjs,
// regionDePlano): vértices del contorno de la entidad en public/data/historico (hasta ~300). Una entidad de época no tiene
// punto en los rótulos de hoy y antes no contaba: el Imperio aqueménida arriba con medio cuadro vacío pasaba la revisión
// (épocas 9:16, 20-10). Los países de hoy siguen con su punto y ≥ 3 países.
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data', 'historico');
const ANIOS = JSON.parse(readFileSync(join(DIR, 'indice.json'), 'utf8')).anios;
const anioConDatos = (a) => ANIOS.reduce((m, x) => (Math.abs(x - a) < Math.abs(m - a) ? x : m), ANIOS[0]);
const archivos = new Map();
const formas = new Map();

const verticesDe = (geo) => {
  const anillos = !geo ? [] : geo.type === 'Polygon' ? [geo.coordinates[0]] : geo.type === 'MultiPolygon' ? geo.coordinates.map((x) => x[0]) : [];
  const todos = anillos.flat();
  const paso = Math.max(1, Math.floor(todos.length / 300));
  return todos.filter((_, i) => i % paso === 0);
};

/** Vértices de la entidad `id` de la época del elemento (e.epoca), o null. */
export const zonaEpoca = (id, e) => {
  if (e?.epoca == null) return null;
  const anio = anioConDatos(e.epoca);
  const clave = `${id}|${anio}`;
  if (!formas.has(clave)) {
    let v = null;
    try {
      const f = `mundo_${anio}.geojson`;
      if (!archivos.has(f)) archivos.set(f, JSON.parse(readFileSync(join(DIR, f), 'utf8')));
      const x = archivos.get(f).features.find((q) => !q.properties?.tipo && q.properties?.id === id);
      v = x ? verticesDe(x.geometry) : null;
    } catch {
      v = null;
    }
    formas.set(clave, v);
  }
  return formas.get(clave);
};

/** lugarPais con la forma de las zonas de época (regionDePlano la lee en lugarPais.zona). */
export const conZonaEpoca = (lugarPais) => Object.assign((iso) => lugarPais(iso), {zona: zonaEpoca});
