// Conexión con el chat de Claude.
// El servidor local (servidor/puente.mjs) reenvía aquí las órdenes que llegan del
// conector MCP de Electric Eye. Esta pestaña las ejecuta y devuelve el resultado.

export type Orden = {id: string; accion: string; datos?: Record<string, unknown>};
export type Manejador = (accion: string, datos: Record<string, unknown>) => Promise<unknown>;

/**
 * Puerto del servidor local (servidor/puente.mjs): 5175, o el de `?puente=NNNN` en la dirección de la página. Así una
 * segunda copia (pruebas, otra carpeta) puede hablar con su propio puente en vez de con el de la copia principal.
 */
const PUERTO_PUENTE = (() => {
  try {
    const v = Number(new URLSearchParams(location.search).get('puente'));
    return Number.isInteger(v) && v > 0 && v < 65536 ? v : 5175;
  } catch {
    return 5175;
  }
})();
/** Dirección HTTP del servidor local (trabajos, retratos, subida de archivos). */
export const URL_SERVIDOR = `http://127.0.0.1:${PUERTO_PUENTE}`;
const URL_PUENTE = `ws://127.0.0.1:${PUERTO_PUENTE}/ws`;

export const iniciarPuente = (manejar: Manejador, alCambiar: (conectado: boolean) => void) => {
  let ws: WebSocket | null = null;
  let espera = 1000;

  const conectar = () => {
    try {
      ws = new WebSocket(URL_PUENTE);
    } catch {
      setTimeout(conectar, espera);
      return;
    }
    ws.onopen = () => {
      espera = 1000;
      alCambiar(true);
      ws?.send(JSON.stringify({tipo: 'hola', cliente: 'electric-eye'}));
    };
    ws.onclose = () => {
      alCambiar(false);
      // Reintento suave: el servidor puede arrancar después que la página.
      setTimeout(conectar, espera);
      espera = Math.min(10000, espera * 1.5);
    };
    ws.onerror = () => ws?.close();
    ws.onmessage = async (ev) => {
      let orden: Orden;
      try {
        orden = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      if (!orden.id || !orden.accion) return;
      try {
        const resultado = await manejar(orden.accion, orden.datos ?? {});
        ws?.send(JSON.stringify({id: orden.id, ok: true, resultado}));
      } catch (e) {
        ws?.send(JSON.stringify({id: orden.id, ok: false, error: (e as Error).message ?? String(e)}));
      }
    };
  };
  conectar();
};

/** Sube un archivo grande (vídeo, PNG) al servidor local, que lo guarda en disco. */
export const subirArchivo = async (blob: Blob, nombre: string, trabajo?: {id?: string; nombre?: string; creado?: string}): Promise<string> => {
  const q = new URLSearchParams({nombre});
  // Cada pieza guarda sus archivos en su propia carpeta (D:\Electric Eye (Carpeta Madre)\Salidas\<fecha · título>/).
  if (trabajo?.id) {
    q.set('trabajo', trabajo.id);
    q.set('titulo', trabajo.nombre ?? '');
    if (trabajo.creado) q.set('creado', trabajo.creado);
  }
  const r = await fetch(`${URL_SERVIDOR}/guardar?${q}`, {method: 'POST', body: blob});
  if (!r.ok) throw new Error(`El servidor local no pudo guardar ${nombre}`);
  const j = (await r.json()) as {ruta: string};
  return j.ruta;
};

/** Guarda la revisión automática de un vídeo (hojas de contacto e informe) junto a él, en "Revisión/<vídeo>/". */
export const subirRevision = async (video: string, hojas: Blob[], informe: unknown, fotogramas: {nombre: string; blob: Blob}[] = []) => {
  const subir = async (archivo: string, cuerpo: Blob, sub = '') => {
    const q = new URLSearchParams({video, archivo, ...(sub ? {sub} : {})});
    const r = await fetch(`${URL_SERVIDOR}/revision?${q}`, {method: 'POST', body: cuerpo});
    if (!r.ok) throw new Error(`No se pudo guardar ${archivo}`);
  };
  for (let i = 0; i < hojas.length; i++) await subir(`hoja ${String(i + 1).padStart(2, '0')}.jpg`, hojas[i]);
  // Cada fotograma, en «Fotogramas/», de 8 en 8.
  for (let i = 0; i < fotogramas.length; i += 8) {
    await Promise.all(fotogramas.slice(i, i + 8).map((f) => subir(f.nombre, f.blob, 'Fotogramas')));
  }
  await subir('informe.json', new Blob([JSON.stringify(informe, null, 1)], {type: 'application/json'}));
};
