// Límite de espera de vista_previa / hoja_de_contactos / exportar_png (servidor/mcp.mjs, ordenVista). QA 11-2026: una
// vista_previa se cortó a los 180 s porque en la misma máquina había otro render llevándose la CPU. El límite crece con
// la carga real: ×4 con un render en marcha o en cola, ×2 sin tarjeta gráfica; tope 25 min (por debajo de
// MCP_TOOL_TIMEOUT del chat, 30 min). Probado en scripts/prueba-render-gpu.mjs.

export const LIMITE_VISTA_MAX_MS = 25 * 60000;

/** carga = {ocupado, gpu} (cargaDelRender). */
export const limiteAdaptativo = (base, carga) =>
  Math.min(LIMITE_VISTA_MAX_MS, Math.round(base * (carga?.ocupado ? 4 : 1) * (carga?.gpu === false ? 2 : 1)));

/** Qué pasa y qué hacer cuando, aun así, la vista no llega: en el idioma del proyecto. */
export const mensajeVistaCortada = (limite, carga = {}, idioma = 'es') => {
  const en = idioma === 'en';
  const min = Math.max(1, Math.round(limite / 60000));
  const cuadros = carga.total ? ` («${carga.render ?? '?'}», ${carga.hecho ?? '?'}/${carga.total})` : carga.render ? ` («${carga.render}»)` : '';
  const porque = carga.ocupado
    ? (en ? `another video is rendering on this computer${cuadros} and takes the CPU` : `en este ordenador se está renderizando otro vídeo${cuadros} y se lleva la CPU`)
    : carga.gpu === false ? (en ? 'this computer has no graphics card (software drawing)' : 'este ordenador no tiene tarjeta gráfica (dibuja por software)')
      : (en ? 'the editor is busy or the map is still loading' : 'el editor está ocupado o el mapa aún está cargando');
  const que = carga.ocupado
    ? (en ? 'Wait for that render (esperar_render) or cancel it, then call vista_previa again.' : 'Espera a ese render (esperar_render) o cancélalo y vuelve a llamar a vista_previa.')
    : (en ? 'Call vista_previa again; with several seconds, pass them together in "tiempos".' : 'Vuelve a llamar a vista_previa; si son varios segundos, pásalos juntos en "tiempos".');
  return en ? `Preview not ready after ${min} min: ${porque}. Nothing is lost. ${que}` : `La vista previa no estuvo lista en ${min} min: ${porque}. No se pierde nada. ${que}`;
};
