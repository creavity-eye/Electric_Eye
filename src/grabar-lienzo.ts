// Records a deterministic sequence drawn on a canvas, frame by frame, to WebM (VP9, else VP8/AV1) with mediabunny.
// Every frame carries its own timestamp (i / fps), so the file always lasts exactly `duracion` seconds with
// duracion × fps frames, however slow the GPU is (MediaRecorder stamps wall-clock time: a slow machine made 30 s
// videos of a 10 s sequence). Used by the Objects viewer (3D) and the Anatomy exact illustration.

export type Formato = '16x9' | '9x16';
/** Output size of each format: Full HD, landscape or Reel. */
export const TAM_FORMATO: Record<Formato, [number, number]> = {'16x9': [1920, 1080], '9x16': [1080, 1920]};

export type Grabacion = {
  /** Resolves with the WebM, or null when cancelled. */
  hecho: Promise<Blob | null>;
  cancelar: () => void;
};

/**
 * `dibujar(s)` must leave frame `s` (seconds) fully drawn on `lienzo` (it may be async: an SVG image decodes async).
 * `avance(f)` gets 0…1 after each frame.
 */
export const grabarLienzo = (lienzo: HTMLCanvasElement, duracion: number, fps: number, dibujar: (s: number) => void | Promise<void>, avance: (f: number) => void): Grabacion => {
  let cancelado = false;
  const hecho = (async () => {
    const {BufferTarget, CanvasSource, getFirstEncodableVideoCodec, Output, QUALITY_VERY_HIGH, WebMOutputFormat} = await import('mediabunny');
    const codec = await getFirstEncodableVideoCodec(['vp9', 'vp8', 'av1'], {width: lienzo.width, height: lienzo.height});
    if (!codec) throw new Error('no-codec');
    const destino = new BufferTarget();
    const salida = new Output({format: new WebMOutputFormat(), target: destino});
    const fuente = new CanvasSource(lienzo, {codec, bitrate: QUALITY_VERY_HIGH, keyFrameInterval: 1});
    salida.addVideoTrack(fuente, {frameRate: fps});
    await salida.start();
    const total = Math.round(duracion * fps);
    let pausa = performance.now();
    for (let i = 0; i < total; i++) {
      if (cancelado) {
        await salida.cancel();
        return null;
      }
      await dibujar(i / fps);
      await fuente.add(i / fps, 1 / fps);
      avance((i + 1) / total);
      // Give the page a turn now and then (buttons, Cancel, the progress bar) without slowing a fast machine.
      if (performance.now() - pausa > 40) {
        await new Promise((r) => setTimeout(r, 0));
        pausa = performance.now();
      }
    }
    if (cancelado) {
      await salida.cancel();
      return null;
    }
    await salida.finalize();
    return new Blob([destino.buffer!], {type: 'video/webm'});
  })();
  return {hecho, cancelar: () => (cancelado = true)};
};

/** Saves a blob through a temporary link (the browser's Downloads folder). */
export const descargar = (blob: Blob, nombre: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};

/** The Fig card of the Anatomy kit (kit/iso.css), drawn on a frame of size w×h: a thin inset frame and four corners. */
export const dibujarTarjeta = (ctx: CanvasRenderingContext2D, w: number, h: number, t: {fig: string; titulo: string; pista?: string; dato: string}) => {
  const k = Math.min(w, h) / 450;
  const borde = 14 * k;
  const mx = 30 * k;
  const my = 28 * k;
  ctx.save();
  ctx.strokeStyle = '#c9c9c6';
  ctx.lineWidth = Math.max(1, k);
  ctx.strokeRect(borde, borde, w - 2 * borde, h - 2 * borde);
  ctx.font = `${12 * k}px ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace`;
  (ctx as CanvasRenderingContext2D & {letterSpacing?: string}).letterSpacing = `${0.06 * 12 * k}px`;
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#57575a';
  ctx.textAlign = 'left';
  ctx.fillText(t.fig, mx, my);
  const anchoFig = ctx.measureText(t.fig).width;
  // The title takes the rest of the top line, cut with an ellipsis when it would reach the Fig label.
  const libre = w - 2 * mx - anchoFig - 24 * k;
  let tit = t.titulo;
  if (ctx.measureText(tit).width > libre) {
    while (tit.length > 1 && ctx.measureText(`${tit}…`).width > libre) tit = tit.slice(0, -1);
    tit = `${tit.trimEnd()}…`;
  }
  ctx.textAlign = 'right';
  ctx.fillText(tit, w - mx, my);
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#18181a';
  ctx.fillText(t.dato, w - mx, h - my);
  const anchoDato = ctx.measureText(t.dato).width;
  if (t.pista && ctx.measureText(t.pista).width + anchoDato + 24 * k < w - 2 * mx) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#57575a';
    ctx.fillText(t.pista, mx, h - my);
  }
  ctx.restore();
};
