// Teselas del estilo Hiperreal (docs/MAPA-HIPERREAL.md): EOX Sentinel-2 cloudless 2016 (CC BY 4.0, «Sentinel-2 cloudless –
// https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)»; solo la versión 2016 tiene
// licencia libre para uso comercial). Se piden BAJO DEMANDA y se guardan en disco, fuera del repositorio:
// $EE_DATOS_GRANDES/hiperreal/eox/{z}/{x}/{y}.jpg (por defecto /tmp/claude-0/datos-grandes en Linux y la carpeta de datos
// del usuario en los demás). Así el PC del usuario tiene textura sin preparar nada; scripts/hiperreal/preparar-textura.py
// llena la misma caché de antemano (uso sin red). La gradación (techo de luces, contraste, saturación) va en el estilo.
// Sin red o con EE_HIPERREAL_SIN_RED=1 (pruebas): solo la caché; lo que falta, null (el servidor responde transparente).
import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {rutaDatosGrandes} from './datos-grandes.mjs';
import {dirname, join} from 'node:path';

const BASE = rutaDatosGrandes('hiperreal'); // servidor/datos-grandes.mjs: la misma búsqueda que la batimetría
export const CARPETA_HIPERREAL = join(BASE, 'hiperreal', 'eox');
const URL_EOX = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg';
const MAX_ZOOM = 14;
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

/** Teselas que no se pudieron traer (ni caché ni EOX tras los reintentos): las lee /hiperreal/estado. */
const estado = {fallos: 0, ultimo: '', motivo: ''};
let ultimoAviso = 0;
const avisarFallo = (k, motivo) => {
  estado.fallos++;
  estado.ultimo = k;
  estado.motivo = motivo;
  // Aviso en la consola del servidor (como mucho uno cada 30 s): sin él, la foto salía incompleta sin que nadie lo supiera.
  if (Date.now() - ultimoAviso > 30000) {
    ultimoAviso = Date.now();
    console.warn(`  [hiperreal] EOX no dio la tesela ${k} tras 3 intentos (${motivo}): ${estado.fallos} sin foto; se verá la del nivel de arriba. ` +
      `Para trabajar sin red: python scripts/hiperreal/preparar-textura.py · EOX tile ${k} failed after 3 tries (${motivo}).`);
  }
};
/** Estado de la textura (para /hiperreal/estado): teselas que faltan y el último motivo. */
export const estadoHiperreal = () => ({...estado, carpeta: CARPETA_HIPERREAL, sinRed: process.env.EE_HIPERREAL_SIN_RED === '1'});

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
        // Hasta 3 intentos (0, 1 y 3 s) ante fallo de red, 429 o 5xx: un corte breve o el límite de EOX no deben dejar
        // la foto sin tesela. Lo que siga faltando se avisa (avisarFallo), nunca en silencio.
        let motivo = '';
        for (const espera of [0, 1000, 3000]) {
          if (espera) await new Promise((ok) => setTimeout(ok, espera));
          try {
            const r = await fetch(URL_EOX.replace('{z}', z).replace('{x}', x).replace('{y}', y),
              {headers: {'User-Agent': 'ElectricEye (estilo Hiperreal; cache local)'}, signal: AbortSignal.timeout(15000)});
            if (r.status === 404) return null; // EOX no tiene esa tesela: no es un fallo
            if (!r.ok) { motivo = `HTTP ${r.status}`; if (r.status === 429 || r.status >= 500) continue; break; }
            const b = Buffer.from(await r.arrayBuffer());
            if (!tipoImagen(b)) { motivo = 'respuesta que no es imagen'; continue; } // JPEG o PNG (EOX sirve PNG en algunas polares)
            mkdirSync(dirname(f), {recursive: true});
            writeFileSync(`${f}.tmp`, b);
            renameSync(`${f}.tmp`, f);
            return b;
          } catch (e) {
            motivo = String(e?.message ?? e).split('\n')[0];
          }
        }
        avisarFallo(k, motivo);
        return null;
      } finally {
        libre();
        pendientes.delete(k);
      }
    })());
  }
  return pendientes.get(k);
};
