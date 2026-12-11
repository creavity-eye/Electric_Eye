// Vista previa sin pestaña visible (11-12-2026).
//
// vista_previa, hoja_de_contactos y exportar_png dibujaban el fotograma DENTRO de la pestaña del editor
// (src/main.ts → capturarPNG / capturarHoja). Los navegadores no dan requestAnimationFrame a una pestaña oculta,
// minimizada, tapada por otra ventana o con la pantalla bloqueada: MapLibre nunca llega a 'load' y la vista se cuelga
// hasta el límite. Caso real (sesión «Andréi Tarkovski», 10 y 11-12-2026, PC desatendido y dirigido desde el móvil):
// ver_estado respondía al instante (el WebSocket sí funciona en segundo plano), pero vista_previa falló con «El editor
// no respondió en 120 s», «no estuvo lista en 10 min» y «El mapa no terminó de cargar en 180 s». El vídeo no tenía el
// problema: exportar_video ya dibuja en el navegador oculto del render, que lleva --disable-renderer-backgrounding y
// --disable-backgrounding-occluded-windows.
//
// Ahora el editor responde al momento con la marca PESTANA_OCULTA si su pestaña está oculta, y el conector pide los
// mismos fotogramas al navegador oculto (servidor/render.mjs → fotosOcultas, ruta /api/fotos de servidor/iniciar.mjs).
import {request as httpRequest} from 'node:http';

/** ¿El editor contestó que su pestaña está oculta (src/main.ts, MENSAJE_PESTANA_OCULTA)? */
export const esPestanaOculta = (e) => /PESTANA_OCULTA/.test(String(e?.message ?? e ?? ''));

/** Segundos de una hoja de contactos de n fotogramas repartidos por la pieza (lo mismo que src/main.ts, 'hoja'). */
export const tiemposDeHoja = (duracion, n = 6) => {
  const k = Math.max(2, Math.min(9, Number(n) || 6));
  return Array.from({length: k}, (_, i) => +((Number(duracion) * (i + 0.5)) / k).toFixed(2));
};

/** Segundos a dibujar para una orden 'capturar' u 'hoja' del editor, con el proyecto y el segundo actual de 'estado'. */
export const tiemposDeOrden = (accion, datos = {}, estado = {}) => {
  if (accion === 'hoja') {
    return Array.isArray(datos.tiempos) && datos.tiempos.length ? datos.tiempos.map(Number)
      : tiemposDeHoja(estado.proyecto?.duracion ?? 0, datos.n);
  }
  return [datos.t == null ? Number(estado.t ?? 0) : Number(datos.t)];
};

/**
 * POST largo al servidor web de Electric Eye. node:http y no fetch: fetch (undici) corta a los 300 s sin cabeceras y
 * un fotograma sin tarjeta gráfica puede tardar más (mismo motivo que `orden` en servidor/mcp.mjs).
 */
export const postLargo = (puerto, ruta, datos, limiteMs) => new Promise((ok, mal) => {
  const cuerpo = JSON.stringify(datos);
  const q = httpRequest({host: '127.0.0.1', port: puerto, path: ruta, method: 'POST',
    headers: {'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(cuerpo)}}, (res) => {
    const trozos = [];
    res.on('data', (c) => trozos.push(c));
    res.on('end', () => {
      let j;
      try {
        j = JSON.parse(Buffer.concat(trozos).toString('utf8'));
      } catch (e) {
        return mal(e);
      }
      if (res.statusCode >= 400) return mal(new Error(j?.error ?? `HTTP ${res.statusCode}`));
      ok(j);
    });
    res.on('error', mal);
  });
  q.setTimeout(limiteMs + 60000, () => q.destroy(new Error(`El navegador oculto no respondió en ${Math.round(limiteMs / 1000) + 60} s`)));
  q.on('error', mal);
  q.end(cuerpo);
});

/**
 * Dibuja en el navegador oculto los fotogramas de una orden 'capturar' / 'hoja' que la pestaña del editor no puede
 * dibujar. `estado` es la respuesta de la orden 'estado' del editor ({proyecto, t, anchoMarco}). Devuelve
 * {imagenes: [dataURL JPEG], tiempos, oculto: true}.
 */
export const vistaEnNavegadorOculto = async ({puertoWeb, accion, datos, estado, limiteMs}) => {
  if (!estado?.proyecto) throw new Error('No pude leer el proyecto del editor para dibujarlo en el navegador oculto.');
  const tiempos = tiemposDeOrden(accion, datos, estado);
  const maxAncho = Number(accion === 'hoja' ? datos.anchoCelda : datos.maxAncho) || 960;
  const r = await postLargo(puertoWeb, '/api/fotos', {proyecto: estado.proyecto, tiempos, anchoCss: estado.anchoMarco ?? 960, limiteMs,
    maxAncho}, limiteMs);
  const fotos = (r?.fotos ?? []).filter((f) => typeof f?.url === 'string' && f.url.startsWith('data:image/'));
  if (!fotos.length) throw new Error('El navegador oculto no devolvió ningún fotograma.');
  return {imagenes: fotos.map((f) => f.url), tiempos: fotos.map((f) => Number(f.t)), oculto: true, tarjeta: r.tarjeta ?? null};
};
