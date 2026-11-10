// Comprobación de la textura del estilo Hiperreal antes de grabar (servidor/hiperreal-teselas.mjs): la base mundial
// (z0–2, 21 teselas EOX) debe llegar. Si no llega (sin red ni caché, EOX caído o con límite), el mapa saldría con el
// color de fondo liso en vez de la foto: se reintenta y, si sigue faltando, se avisa con claridad en la consola (el
// servidor de render la reenvía a la terminal del usuario) y en la línea de avisos de la exportación. Nunca en silencio.
import type {Idioma} from './i18n';

const BASE = (): string[] => {
  const r: string[] = [];
  for (let z = 0; z <= 2; z++) for (let x = 0; x < 2 ** z; x++) for (let y = 0; y < 2 ** z; y++) r.push(`${z}/${x}/${y}`);
  return r;
};
const traer = async (url: string) => {
  for (const espera of [0, 800, 2500]) {
    if (espera) await new Promise((ok) => setTimeout(ok, espera));
    try {
      const r = await fetch(url, {cache: 'no-store'});
      if (r.ok && (r.headers.get('content-type') ?? '').startsWith('image/')) return true;
    } catch { /* reintento */ }
  }
  return false;
};

/** Teselas base que faltan (lista vacía = la foto está). */
export const teselasHiperrealQueFaltan = async () => {
  const faltan: string[] = [];
  await Promise.all(BASE().map(async (k) => {
    if (!(await traer(new URL(`hiperreal/${k}.jpg`, document.baseURI).href))) faltan.push(k);
  }));
  return faltan.sort();
};

/** Texto del aviso, en el idioma del proyecto (null si no falta nada). */
export const avisoTexturaHiperreal = (faltan: string[], idioma: Idioma = 'es') => {
  if (!faltan.length) return null;
  return idioma === 'en'
    ? `Hyperreal: ${faltan.length} of 21 satellite base tiles (EOX Sentinel-2) did not load after 3 tries: the map would show flat colour instead of the photo. Check the internet connection or run scripts/hiperreal/preparar-textura.py, then export again.`
    : `Hiperreal: ${faltan.length} de 21 teselas base de satélite (EOX Sentinel-2) no cargaron tras 3 intentos: el mapa saldría en color liso en vez de la foto. Revisa la conexión o ejecuta scripts/hiperreal/preparar-textura.py y vuelve a exportar.`;
};
