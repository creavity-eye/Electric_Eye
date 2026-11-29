/**
 * Cola de descargas del render (22-11, render de revisión del PC del usuario: RTX 4050, el reel Necoclí → ISS cayó al 50 %
 * con cientos de net::ERR_INSUFFICIENT_RESOURCES y una página «colgada» 300 s). Chromium da ese error cuando un proceso
 * acumula demasiadas peticiones o memoria para ellas; en la página del render las teselas de MapLibre (las imágenes con su
 * cola de 16, las vectoriales de los trabajadores SIN límite), las de la vista espacial (otra cola de 24) y lo demás iban
 * cada una por su lado y sin tiempo máximo: con el servidor del PC lento (dos páginas pidiendo y la batimetría saliendo de
 * NOAA) se apilaban, y una que no contestaba dejaba el fotograma esperando hasta agotar su espera.
 *
 * Aquí pasan TODAS: como mucho EN_VUELO_MAX a la vez en la página, cada intento con su tiempo máximo (AbortController) y
 * reintento con pausa ante un fallo de red o un 5xx/429. Quien pide puede cancelar (MapLibre cancela las teselas que ya no
 * hacen falta) y la cancelación suelta su turno. Con el servidor sano todas contestan a la primera: los mismos bytes, la
 * misma imagen (scripts/prueba-cola-red.mjs).
 */
import * as maplibregl from 'maplibre-gl';

/** Peticiones en vuelo a la vez en la página (todas las colas juntas). */
export const EN_VUELO_MAX = 24;
/**
 * Tiempo máximo de cada intento. Holgado: el servidor del PC puede tardar en pintar una tesela (cobertura con WorldCover
 * nuevo, batimetría de NOAA: hasta 45 s por intento allí) y al cortar aquí el servidor sigue y el reintento recoge su
 * trabajo (pendientes compartidos). Lo que no se puede es esperar para siempre.
 */
export const PLAZO_MS = 90000;
/** ?plazoRed=ms lo acorta (solo scripts/prueba-cola-red.mjs: comprobar el reintento sin esperar minuto y medio). */
const plazoPedido = typeof location === 'undefined' ? 0 : Number(new URLSearchParams(location.search).get('plazoRed'));
const PLAZO = plazoPedido > 0 ? plazoPedido : PLAZO_MS;
export const REINTENTOS = 2;

/** El fetch del navegador (la cola lo usa por dentro; instalarFetchCola pone el de la cola en su lugar). */
const fetchOriginal: typeof fetch = globalThis.fetch.bind(globalThis);
const g = globalThis as {eeRed?: {max: number; enVuelo: number; esperando: number; reintentos: number; plazos: number; pedidas: number}};
const estado = (g.eeRed ??= {max: 0, enVuelo: 0, esperando: 0, reintentos: 0, plazos: 0, pedidas: 0});
type Turno = {entrar: () => void};
const cola: Turno[] = [];

const abortada = (signal?: AbortSignal) => signal?.reason instanceof Error && signal.reason.name === 'AbortError'
  ? signal.reason : new DOMException('Descarga cancelada', 'AbortError');

const turno = (signal?: AbortSignal) => new Promise<void>((ok, mal) => {
  if (signal?.aborted) return mal(abortada(signal));
  const entrar = () => {
    signal?.removeEventListener('abort', salir);
    estado.enVuelo++;
    estado.max = Math.max(estado.max, estado.enVuelo);
    (globalThis as {eeDescargasMax?: number}).eeDescargasMax = estado.max; // scripts/prueba-relevo-detalle.mjs
    ok();
  };
  const t: Turno = {entrar};
  function salir() {
    const i = cola.indexOf(t);
    if (i >= 0) cola.splice(i, 1);
    estado.esperando = cola.length;
    mal(abortada(signal));
  }
  if (estado.enVuelo < EN_VUELO_MAX) return entrar();
  signal?.addEventListener('abort', salir, {once: true});
  cola.push(t);
  estado.esperando = cola.length;
});
/**
 * Latido de red para el servidor del render (eeLatidoRed): abrir una pieza descarga cientos de teselas (las de la órbita,
 * las del relevo) sin dar ningún fotograma, y con la red lenta del PC pasaba de los 300 s del vigilante, que la daba por
 * colgada (22-11, pieza 40–50 s). Mientras lleguen descargas la página está viva: «lento» no es «colgado».
 */
let ultimoLatido = 0;
const latir = () => {
  const ahora = Date.now();
  if (ahora - ultimoLatido < 2000) return;
  ultimoLatido = ahora;
  (globalThis as {eeLatidoRed?: () => void}).eeLatidoRed?.();
};
const soltar = () => {
  latir();
  estado.enVuelo--;
  const s = cola.shift();
  estado.esperando = cola.length;
  s?.entrar();
};
const pausa = (ms: number, signal?: AbortSignal) => new Promise<void>((ok, mal) => {
  if (signal?.aborted) return mal(abortada(signal));
  const r = setTimeout(() => { signal?.removeEventListener('abort', fin); ok(); }, ms);
  function fin() { clearTimeout(r); mal(abortada(signal)); }
  signal?.addEventListener('abort', fin, {once: true});
});

export type Respuesta = {status: number; statusText: string; ok: boolean; headers: Headers; datos: ArrayBuffer};

/**
 * Descarga `url` por la cola: cuerpo entero (ArrayBuffer) dentro del turno y del plazo. Reintenta (0,5 s y 2 s de pausa)
 * ante un fallo de red, un plazo agotado o un 5xx/429; un 4xx o un 204 se devuelven tal cual (son respuestas).
 */
export const descargar = async (url: string, {signal, init = {}, plazoMs = PLAZO, reintentos = REINTENTOS}:
  {signal?: AbortSignal; init?: RequestInit; plazoMs?: number; reintentos?: number} = {}): Promise<Respuesta> => {
  estado.pedidas++;
  let ultimo: unknown = null;
  for (let i = 0; i <= reintentos; i++) {
    if (i) {
      estado.reintentos++;
      await pausa(500 * 4 ** (i - 1), signal);
    }
    await turno(signal);
    const ctl = new AbortController();
    const cancelar = () => ctl.abort(abortada(signal));
    signal?.addEventListener('abort', cancelar, {once: true});
    let vencido = false;
    const reloj = setTimeout(() => { vencido = true; ctl.abort(new DOMException('plazo', 'TimeoutError')); }, plazoMs);
    try {
      const r = await fetchOriginal(url, {...init, signal: ctl.signal});
      const datos = await r.arrayBuffer();
      if ((r.status >= 500 || r.status === 429) && i < reintentos) {
        ultimo = new Error(`HTTP ${r.status} en ${url}`);
        continue;
      }
      return {status: r.status, statusText: r.statusText, ok: r.ok, headers: r.headers, datos};
    } catch (e) {
      if (signal?.aborted) throw abortada(signal);
      if (vencido) estado.plazos++;
      ultimo = vencido ? new Error(`Sin respuesta en ${Math.round(plazoMs / 1000)} s: ${url}`) : e;
    } finally {
      clearTimeout(reloj);
      signal?.removeEventListener('abort', cancelar);
      soltar();
    }
  }
  throw ultimo instanceof Error ? ultimo : new Error(String(ultimo));
};

/**
 * Imagen por la cola (vista espacial: teselas de NASA GIBS y de la foto del mapa). Se decodifica con un elemento <img>
 * desde los bytes descargados (blob:), como lo hacía al pedirla directamente: el mismo decodificador, los mismos píxeles,
 * y el lienzo no queda «contaminado» (blob: es del mismo origen). null si no llega tras los reintentos.
 */
export const imagenCola = async (url: string, opciones: {plazoMs?: number; reintentos?: number} = {}): Promise<HTMLImageElement | null> => {
  let r: Respuesta;
  try {
    r = await descargar(url, opciones);
  } catch {
    return null;
  }
  if (!r.ok || !r.datos.byteLength) return null;
  const enlace = URL.createObjectURL(new Blob([r.datos], {type: r.headers.get('Content-Type') ?? ''}));
  try {
    return await new Promise<HTMLImageElement | null>((ok) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = () => ok(null);
      im.src = enlace;
    });
  } finally {
    URL.revokeObjectURL(enlace);
  }
};

/** Esquema propio con el que la página del render manda las teselas de MapLibre por la cola (transformRequest). */
export const ESQUEMA = 'eecola';
let registrado = false;
/**
 * Registra el esquema en MapLibre (una vez). Las teselas que transformRequest reescribe a `eecola://<url>` las pide la cola:
 * las de los trabajadores (vectoriales) llegan aquí por su mensajero, igual que las imágenes. Responde como la descarga
 * propia de MapLibre (makeFetchRequest): ArrayBuffer con sus cabeceras de caché, error AJAXError con el estado HTTP.
 */
export const registrarColaMapLibre = () => {
  if (registrado) return;
  registrado = true;
  maplibregl.addProtocol(ESQUEMA, async (p, abortController) => {
    const url = p.url.slice(ESQUEMA.length + 3);
    const r = await descargar(url, {signal: abortController.signal, init: {method: p.method ?? 'GET', headers: p.headers as HeadersInit,
      body: p.body, credentials: p.credentials, cache: p.cache, referrerPolicy: p.referrerPolicy}});
    if (!r.ok) throw new maplibregl.AJAXError(r.status, r.statusText, url, new Blob([r.datos]));
    const texto = () => new TextDecoder().decode(r.datos);
    const data = p.type === 'json' ? JSON.parse(texto()) : p.type === 'string' ? texto() : r.datos;
    return {data, cacheControl: r.headers.get('Cache-Control'), expires: r.headers.get('Expires'), etag: r.headers.get('ETag')} as never;
  });
};
/** URL de una tesela por la cola. */
export const porCola = (url: string) => (/^https?:\/\//.test(url) ? `${ESQUEMA}://${url}` : url);
/**
 * fetch por la cola (GET http/https): el resto de descargas de la página del render (datos JSON, vías de OSM, estrellas,
 * fuentes y estilos de MapLibre…) también cuenta en el límite y tiene plazo. Respeta la señal de quien pide (al cancelar,
 * suelta su turno). POST (las piezas que se envían al servidor), blob: y data: van directos.
 */
export const fetchPorCola = async (entrada: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
  const req = typeof Request !== 'undefined' && entrada instanceof Request ? entrada : null;
  const metodo = (init.method ?? req?.method ?? 'GET').toUpperCase();
  const url = new URL(req ? req.url : entrada instanceof URL ? entrada.href : String(entrada), location.href);
  if (metodo !== 'GET' || !/^https?:$/.test(url.protocol)) return fetchOriginal(entrada, init);
  const r = await descargar(url.href, {signal: init.signal ?? req?.signal ?? undefined, init: {headers: init.headers ?? req?.headers,
    credentials: init.credentials ?? req?.credentials, cache: init.cache ?? req?.cache, mode: init.mode ?? req?.mode,
    referrerPolicy: init.referrerPolicy ?? req?.referrerPolicy}});
  const sinCuerpo = [101, 204, 205, 304].includes(r.status);
  return new Response(sinCuerpo ? null : r.datos, {status: r.status, statusText: r.statusText, headers: r.headers});
};
/** Pone fetchPorCola como fetch de la página (solo la página del render: src/render.ts). */
export const instalarFetchCola = () => {
  globalThis.fetch = fetchPorCola as typeof fetch;
};
/** Estado de la cola (pruebas y perfil): pico en vuelo, esperando, reintentos, plazos agotados. */
export const estadoCola = () => ({...estado});
