// Teselas del estilo Hiperreal (docs/MAPA-HIPERREAL.md): EOX Sentinel-2 cloudless 2016 (CC BY 4.0, «Sentinel-2 cloudless –
// https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)»; solo la versión 2016 tiene
// licencia libre para uso comercial). Se piden BAJO DEMANDA y se guardan en disco, fuera del repositorio:
// $EE_DATOS_GRANDES/hiperreal/eox/{z}/{x}/{y}.jpg (por defecto /tmp/claude-0/datos-grandes en Linux y la carpeta de datos
// del usuario en los demás). Así el PC del usuario tiene textura sin preparar nada; scripts/hiperreal/preparar-textura.py
// llena la misma caché de antemano (uso sin red). La gradación (techo de luces, contraste, saturación) va en el estilo.
// Sin red o con EE_HIPERREAL_SIN_RED=1 (pruebas): solo la caché; lo que falta, null (el servidor responde transparente).
import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {dirname, join} from 'node:path';

const BASE = process.env.EE_DATOS_GRANDES
  ?? (process.platform === 'linux' ? '/tmp/claude-0/datos-grandes' : join(homedir(), 'ElectricEye-datos'));
export const CARPETA_HIPERREAL = join(BASE, 'hiperreal', 'eox');
const URL_EOX = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg';
const MAX_ZOOM = 13;
const MAX_A_LA_VEZ = 4; // cortesía con EOX: nunca más de 4 descargas simultáneas
let enCurso = 0;
const cola = [];
const pendientes = new Map();
const turno = () => new Promise((ok) => (enCurso < MAX_A_LA_VEZ ? (enCurso++, ok()) : cola.push(ok)));
const libre = () => {
  const sig = cola.shift();
  if (sig) sig();
  else enCurso--;
};

/** 'image/jpeg' o 'image/png' según los primeros bytes, o null. */
export const tipoImagen = (b) => (b?.[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b?.[0] === 0x89 && b[1] === 0x50 ? 'image/png' : null);

/** Ruta /hiperreal/{z}/{x}/{y}(.jpg|.webp) → [z, x, y] válidos, o null. */
export const coordenadas = (ruta) => {
  const m = /^\/?(\d{1,2})\/(\d{1,5})\/(\d{1,5})(?:\.(?:jpg|webp|png))?$/.exec(ruta);
  if (!m) return null;
  const [z, x, y] = m.slice(1).map(Number);
  const n = 2 ** z;
  return z <= MAX_ZOOM && x < n && y < n ? [z, x, y] : null;
};

/** JPEG de la tesela (caché o EOX), o null si no hay ni caché ni red. */
export const teselaHiperreal = async (z, x, y) => {
  const f = join(CARPETA_HIPERREAL, String(z), String(x), `${y}.jpg`);
  if (existsSync(f)) return readFileSync(f);
  if (process.env.EE_HIPERREAL_SIN_RED === '1') return null;
  const k = `${z}/${x}/${y}`;
  if (!pendientes.has(k)) {
    pendientes.set(k, (async () => {
      await turno();
      try {
        const r = await fetch(URL_EOX.replace('{z}', z).replace('{x}', x).replace('{y}', y),
          {headers: {'User-Agent': 'ElectricEye (estilo Hiperreal; cache local)'}, signal: AbortSignal.timeout(15000)});
        if (!r.ok) return null;
        const b = Buffer.from(await r.arrayBuffer());
        if (!tipoImagen(b)) return null; // JPEG o PNG (EOX sirve PNG en algunas teselas polares)
        mkdirSync(dirname(f), {recursive: true});
        writeFileSync(`${f}.tmp`, b);
        renameSync(`${f}.tmp`, f);
        return b;
      } catch {
        return null;
      } finally {
        libre();
        pendientes.delete(k);
      }
    })());
  }
  return pendientes.get(k);
};
