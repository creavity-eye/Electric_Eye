// Imagen de satélite de alta resolución (z15–19) para los planos cercanos (despegue y captura de Starship, ciudad), con
// proveedor y clave configurables en .env (NUNCA en git). La fuente la decide el usuario según su licencia:
//   EE_IMAGEN_ALTA=esri      (Esri World Imagery; uso sujeto a los términos de Esri/ArcGIS; EE_IMAGEN_ALTA_CLAVE opcional)
//   EE_IMAGEN_ALTA=mapbox    (Mapbox Satellite; EE_IMAGEN_ALTA_CLAVE = token de Mapbox)
//   EE_IMAGEN_ALTA=url       (EE_IMAGEN_ALTA_URL = plantilla con {z}/{x}/{y} y opcional {clave})
// Por defecto Esri World Imagery por el endpoint autenticado (ESRI_API_KEY en .env); sin clave, inactiva. Si falla la red o el proveedor: 204 y el
// mapa se queda con la foto EOX (z ≤ 14) + el detalle procedimental de WorldCover. Uso comercial: directives/imagen-alta.md.
// Caché en disco en $EE_DATOS_GRANDES/imagen-alta/<proveedor>/z/x/y (fuera del repositorio). Crédito: atribucionImagenAlta().
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';

const PROVEEDORES = {
  // Solo el endpoint AUTENTICADO de ArcGIS Location Platform (clave ESRI_API_KEY): las teselas públicas sin autenticar no
  // valen para reels comerciales (decisión verificada del 11-11, directives/imagen-alta.md).
  esri: {url: 'https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token={clave}',
    credito: 'Imagen: Esri, Maxar, Earthstar Geographics y comunidad GIS'},
  mapbox: {url: 'https://api.mapbox.com/v4/mapbox.satellite/{z}/{x}/{y}.jpg90?access_token={clave}', credito: 'Imagen: © Mapbox, © Maxar'},
};
/** Configuración leída del entorno (o de .env en la raíz, sin dependencias). */
export const configImagenAlta = (env = process.env) => {
  const leerEnv = () => {
    try {
      const f = join(dirname(new URL(import.meta.url).pathname), '..', '.env');
      if (!existsSync(f)) return {};
      return Object.fromEntries(readFileSync(f, 'utf8').split('\n').map((l) => /^\s*(EE_IMAGEN_ALTA\w*|ESRI_API_KEY)\s*=\s*(.*?)\s*$/.exec(l))
        .filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, '')]));
    } catch { return {}; }
  };
  const e = {...leerEnv(), ...env};
  // Por defecto, Esri World Imagery (elegido por el usuario el 11-11) con la clave ESRI_API_KEY; sin clave, inactiva
  // (respaldo procedimental). 'ninguno' la apaga.
  const prov = String(e.EE_IMAGEN_ALTA ?? 'esri').toLowerCase();
  if (!prov || prov === 'ninguno' || prov === 'no') return null;
  if (prov === 'esri') e.EE_IMAGEN_ALTA_CLAVE = e.ESRI_API_KEY ?? e.EE_IMAGEN_ALTA_CLAVE;
  const base = prov === 'url' ? {url: e.EE_IMAGEN_ALTA_URL, credito: e.EE_IMAGEN_ALTA_CREDITO ?? 'Imagen de satélite'} : PROVEEDORES[prov];
  if (!base?.url) return null;
  if (base.url.includes('{clave}') && !e.EE_IMAGEN_ALTA_CLAVE) return null;
  return {proveedor: prov, url: base.url, clave: e.EE_IMAGEN_ALTA_CLAVE ?? '', credito: base.credito};
};
export const atribucionImagenAlta = () => configImagenAlta()?.credito ?? null;

export const urlTesela = (c, z, x, y) => c.url.replace('{z}', z).replace('{x}', x).replace('{y}', y).replace('{clave}', encodeURIComponent(c.clave));

const CARPETA = join(process.env.EE_DATOS_GRANDES ?? join(dirname(new URL(import.meta.url).pathname), '..', '.tmp'), 'imagen-alta');

/** Middleware: /imagen-alta/{z}/{x}/{y}.jpg y /imagen-alta/estado. */
export const servirImagenAlta = async (req, res) => {
  const ruta = new URL(req.url, 'http://x').pathname.replace(/^\/imagen-alta/, '');
  const c = configImagenAlta();
  if (ruta === '/estado') {
    res.writeHead(200, {'Content-Type': 'application/json', 'Cache-Control': 'no-cache'})
      .end(JSON.stringify({activa: Boolean(c), proveedor: c?.proveedor ?? null, credito: c?.credito ?? null,
        // Falta la clave de Esri (el editor avisa): se usa el respaldo procedimental sobre ESA WorldCover.
        faltaClave: !c && String(process.env.EE_IMAGEN_ALTA ?? 'esri').toLowerCase() === 'esri'}));
    return;
  }
  const m = /^\/(\d{1,2})\/(\d+)\/(\d+)\.(?:jpg|png)$/.exec(ruta);
  if (!m || !c) { res.writeHead(204, {'Cache-Control': 'no-cache'}).end(); return; }
  const [z, x, y] = [+m[1], +m[2], +m[3]];
  if (z < 13 || z > 19) { res.writeHead(204).end(); return; }
  const f = join(CARPETA, c.proveedor, String(z), String(x), `${y}.jpg`);
  try {
    if (!existsSync(f)) {
      const r = await fetch(urlTesela(c, z, x, y), {headers: {'User-Agent': 'electric-eye-render'}});
      if (!r.ok) { res.writeHead(204).end(); return; }
      mkdirSync(dirname(f), {recursive: true});
      writeFileSync(f, Buffer.from(await r.arrayBuffer()));
    }
    res.writeHead(200, {'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=604800'}).end(readFileSync(f));
  } catch {
    res.writeHead(204).end();
  }
};
