// Forma de una zona resaltada de una época para la regla 12 (docs/APRENDIZAJES.md; servidor/planos-cine.mjs,
// regionDePlano): vértices del contorno de la entidad en public/data/historico (hasta ~300). Una entidad de época no tiene
// punto en los rótulos de hoy y antes no contaba (más una rejilla de puntos interiores): el Imperio aqueménida arriba con medio cuadro vacío pasaba la revisión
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

const dentro = (pt, anillo) => {
  let c = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i], [xj, yj] = anillo[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
// Puntos de una rejilla de 60 × 60 sobre la caja de la entidad que caen dentro: de cerca (Galípoli a zoom 7 dentro del
// Imperio otomano) el contorno no tiene ningún vértice en cuadro y la zona parecía vacía o recortada.
const rejillaDentro = (geo) => {
  const polis = !geo ? [] : geo.type === 'Polygon' ? [geo.coordinates] : geo.type === 'MultiPolygon' ? geo.coordinates : [];
  const ext = polis.map((q) => q[0]);
  const xs = ext.flat().map((q) => q[0]), ys = ext.flat().map((q) => q[1]);
  if (!xs.length) return [];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const out = [];
  // Cada punto lleva el área que representa (grados² × cos lat): la regla 12 mide dónde se concentra la zona (su centroide
  // de área), no solo sus extremos (pulido 9:16: en mar-china-meridional plano 1 Hainán abajo hacía pasar a China arriba).
  const celda = ((x1 - x0) / 60) * ((y1 - y0) / 60);
  for (let i = 0; i <= 60; i++) {
    for (let j = 0; j <= 60; j++) {
      const pt = [x0 + ((x1 - x0) * i) / 60, y0 + ((y1 - y0) * j) / 60];
      if (polis.some((q) => dentro(pt, q[0]) && !q.slice(1).some((h) => dentro(pt, h)))) {
        pt.peso = celda * Math.cos((pt[1] * Math.PI) / 180);
        out.push(pt);
      }
    }
  }
  return out;
};

/** ¿Nombra `clave` a la entidad de propiedades q? (id, español, inglés o grupo, como src/epocas.ts, resolverEntidad). */
export const esDe = (q, clave) => [q?.id, q?.es, q?.en, q?.grupo].includes(clave);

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
      // El elemento nombra la entidad por su id, su nombre en español o en inglés, o su grupo (Vietnam: los dos).
      const xs = archivos.get(f).features.filter((q) => !q.properties?.tipo && esDe(q.properties, id));
      v = xs.length ? xs.flatMap((x) => [...verticesDe(x.geometry), ...rejillaDentro(x.geometry)]) : null;
    } catch {
      v = null;
    }
    formas.set(clave, v);
  }
  return formas.get(clave);
};

// Países de hoy (encargo D, 24-10): también se mide su forma (public/data/paises.geojson), no solo el punto del nombre.
// Antes un país solo (o dos) arriba con medio cuadro vacío pasaba, porque la regla pedía ≥ 3 nombres en cuadro.
const DATOS = join(DIR, '..');
let paisesHoy = null;
const formasHoy = new Map();
/** Vértices (contorno + rejilla interior) del país de hoy `iso`, o null. */
export const zonaPaisHoy = (iso) => {
  if (!iso) return null;
  if (!formasHoy.has(iso)) {
    let v = null;
    try {
      paisesHoy ??= JSON.parse(readFileSync(join(DATOS, 'paises.geojson'), 'utf8')).features;
      const xs = paisesHoy.filter((q) => q.properties?.iso === iso && q.geometry);
      v = xs.length ? xs.flatMap((x) => [...verticesDe(x.geometry), ...rejillaDentro(x.geometry)]) : null;
    } catch {
      v = null;
    }
    formasHoy.set(iso, v);
  }
  return formasHoy.get(iso);
};

/** Forma de cualquier zona resaltada: la entidad de su época (e.epoca) o el país de hoy. */
export const zonaResaltada = (id, e) => (e?.epoca != null ? zonaEpoca(id, e) : zonaPaisHoy(id));

/** lugarPais con la forma de las zonas resaltadas, de época y de hoy (regionDePlano la lee en lugarPais.zona). */
export const conZonaEpoca = (lugarPais) => Object.assign((iso) => lugarPais(iso), {zona: zonaResaltada});
