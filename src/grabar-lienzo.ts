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

/**
 * Honest time left of a recording, from its real pace so far: `f` (0…1) done after `ms` milliseconds. Nothing is
 * promised before 3 % (or 2 s) of work: the first frames include loading the encoder and are not representative.
 */
export const tiempoRestante = (f: number, ms: number, es: boolean): string => {
  if (f < 0.03 || ms < 2000) return es ? 'calculando el tiempo…' : 'estimating time…';
  const s = Math.max(1, Math.round((ms / f) * (1 - f) / 1000));
  const t = s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
  return es ? `quedan ≈ ${t}` : `≈ ${t} left`;
};

/**
 * Progress of a recording, shared by the 3D viewer and the illustration: a bar (role progressbar, with its value as
 * text for screen readers) and, under it, a visible line «45 % · frame 135 of 300 · ≈ 1 min 20 s left».
 */
export const crearAvance = () => {
  const progreso = document.createElement('div');
  progreso.className = 'obj-progreso';
  progreso.hidden = true;
  progreso.setAttribute('role', 'progressbar');
  progreso.setAttribute('aria-valuemin', '0');
  progreso.setAttribute('aria-valuemax', '100');
  const pista = document.createElement('div');
  pista.className = 'obj-barra';
  const barra = document.createElement('span');
  pista.append(barra);
  const eta = document.createElement('div');
  eta.className = 'obj-eta';
  progreso.append(pista, eta);
  let t0 = 0;
  const pintar = (f: number, total: number, es: boolean) => {
    const pct = Math.floor(f * 100);
    const resto = tiempoRestante(f, performance.now() - t0, es);
    barra.style.width = `${f * 100}%`;
    const txt = `${pct} % · ${es ? 'fotograma' : 'frame'} ${Math.round(f * total)} ${es ? 'de' : 'of'} ${total} · ${resto}`;
    eta.textContent = txt;
    progreso.setAttribute('aria-valuenow', String(pct));
    progreso.setAttribute('aria-valuetext', txt);
    progreso.setAttribute('aria-label', es ? 'Avance de la grabación' : 'Recording progress');
  };
  const empezar = (total: number, es: boolean) => {
    t0 = performance.now();
    progreso.hidden = false;
    pintar(0, total, es);
  };
  return {progreso, pintar, empezar, ocultar: () => (progreso.hidden = true)};
};
