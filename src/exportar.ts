import './filtrado';
import './maplibre-worker';
import * as maplibregl from 'maplibre-gl';
import {
  BufferTarget,
  CanvasSource,
  getFirstEncodableVideoCodec,
  Mp4OutputFormat,
  Output,
  QUALITY_VERY_HIGH,
  WebMOutputFormat,
} from 'mediabunny';
import {desfaseZoom, type Vista, vistaEn} from './camara';
import {precargarModelos} from './modelos3d';
import {aplicarElementos, precargarGeometrias, precargarImagenes, registrarImagenes} from './capas';
import {construirEstilo, fijarDetalleRelieve, paletaDe, tamanoTeselaDetalle} from './estilos';
import {cargarFuentes, componerMapa, pintarOverlay} from './overlay';
import type {Proyecto} from './proyecto';

export type Progreso = (hecho: number, total: number, fase: string) => void;

/**
 * Motor de render determinista: un mapa oculto del mismo tamaño CSS que el encuadre
 * del editor (así etiquetas y zoom coinciden con lo que ves), con pixelRatio
 * escalado hasta la resolución de salida. Para cada fotograma: coloca la cámara,
 * actualiza capas, espera a que no falte ninguna tesela y compone el overlay.
 */
/** ¿Dibuja una tarjeta gráfica de verdad (no SwiftShader ni llvmpipe, que son la CPU)? */
const conGpu = () => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return !/swiftshader|llvmpipe|software|basic render/i.test(r);
  } catch {
    return false;
  }
};

/**
 * Un solo nivel de detalle para todo el vídeo. Relieve, costas y terrazas del mar son teselas: al cruzar la cámara
 * un zoom entero cambian de nivel (otra imagen, otra simplificación de la costa) y esos cambios a mitad de plano
 * se ven como un hervor. Se limita el nivel máximo de esas fuentes al zoom más bajo del vídeo (o, en acercamientos
 * largos, a 2–3 niveles por debajo del más alto): desde ahí solo se escalan y no cambian de dibujo.
 * Medido con la RTX 4050 del usuario: esas tres capas eran el 50 % del hervor.
 */
const fijarNivelDeDetalle = (estilo: maplibregl.StyleSpecification, p: Proyecto, anchoCss: number, ss: number) => {
  const desfase = desfaseZoom((anchoCss * p.alto) / p.ancho);
  const zooms = p.camara.map((k) => k.zoom + desfase);
  if (!zooms.length) return; // cámara quieta: no hay cambios de nivel
  const zMin = Math.min(...zooms);
  const zMax = Math.max(...zooms);
  const limite = (atras: number, tope: number) => Math.max(0, Math.min(tope, Math.max(Math.floor(zMin), Math.floor(zMax) - atras)));
  const fuentes = estilo.sources as Record<string, {type: string; maxzoom?: number}>;
  if (fuentes['relieve-fijo']) fuentes['relieve-fijo'].maxzoom = limite(2, 7);
  // Relieve nítido: teselas más pequeñas según la densidad del vídeo (= más niveles de detalle) y nivel fijo.
  const det = fuentes['dem-detalle'] as {maxzoom?: number; tileSize?: number} | undefined;
  if (det) {
    det.tileSize = tamanoTeselaDetalle((p.ancho / anchoCss) * ss);
    // MapLibre pide teselas de zoom ≈ zoom + log2(512 / tamaño): con 64 px, tres niveles más que el mapa.
    const extra = Math.log2(512 / det.tileSize);
    det.maxzoom = Math.max(0, Math.min(12, Math.max(Math.floor(zMin), Math.floor(zMax) - 2) + extra));
  }
  for (const id of ['ne-paises', 'ne-batimetria', 'ne-fronteras']) {
    if (fuentes[id]) fuentes[id].maxzoom = limite(3, 14);
  }
};

class Renderizador {
  private map!: maplibregl.Map;
  private cont: HTMLDivElement;
  readonly lienzo: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private ss = 1;

  constructor(private p: Proyecto, private anchoCss: number, private vistaFija: Vista | null = null) {
    this.cont = document.createElement('div');
    const altoCss = (anchoCss * p.alto) / p.ancho;
    Object.assign(this.cont.style, {
      position: 'fixed', left: '-20000px', top: '0', width: `${anchoCss}px`, height: `${altoCss}px`,
      pointerEvents: 'none',
    });
    document.body.appendChild(this.cont);
    this.lienzo = document.createElement('canvas');
    this.lienzo.width = p.ancho;
    this.lienzo.height = p.alto;
    this.ctx = this.lienzo.getContext('2d')!;
  }

  async iniciar() {
    await Promise.all([precargarImagenes(this.p), precargarGeometrias(), cargarFuentes(), precargarModelos()]);
    const estilo = await construirEstilo(this.p.estilo, this.p.opciones, this.p.preset);
    // Supermuestreo: con tarjeta gráfica el mapa se dibuja al doble de resolución y se reduce al componer.
    // Así el detalle fino (relieve, costas) no centellea al moverse la cámara. Sin GPU costaría 4 veces más.
    const q = new URLSearchParams(location.search);
    const forzado = q.get('antes') === '1' ? 1 : Number(q.get('ss'));
    this.ss = forzado === 1 || forzado === 2 ? forzado : conGpu() ? 2 : 1;
    if (q.get('antes') !== '1') fijarNivelDeDetalle(estilo, this.p, this.anchoCss, this.ss);
    this.map = new maplibregl.Map({
      container: this.cont,
      style: estilo,
      pixelRatio: (this.p.ancho / this.anchoCss) * this.ss,
      interactive: false,
      attributionControl: false,
      fadeDuration: 0, // sin fundidos de etiquetas: cada fotograma es exacto
      // Pide la tarjeta gráfica potente (en portátiles con dos, la dedicada).
      canvasContextAttributes: {preserveDrawingBuffer: true, antialias: true, powerPreference: 'high-performance'},
      maxCanvasSize: [8192, 8192],
    });
    registrarImagenes(this.map);
    // Una tesela que falla (red, CORS) dispara 'error' pero no impide renderizar: solo se registra.
    this.map.on('error', (e) => console.warn('[exportar]', e.error?.message ?? e));
    await new Promise<void>((ok, mal) => {
      const t = setTimeout(() => mal(new Error('El mapa no terminó de cargar en 60 s. Revisa la conexión.')), 60000);
      this.map.once('load', () => {
        clearTimeout(t);
        fijarDetalleRelieve(this.map);
        // Diagnóstico (solo pruebas): ?ocultar=capa1,capa2 apaga esas capas para ver cuál hierve.
        for (const id of (new URLSearchParams(location.search).get('ocultar') ?? '').split(',').filter(Boolean)) {
          if (this.map.getLayer(id)) this.map.setLayoutProperty(id, 'visibility', 'none');
        }
        ok();
      });
    });
  }

  async fotograma(t: number) {
    // Sin keyframes, la cámara se queda en la vista del editor.
    const v = vistaEn(this.p.camara, t, this.anchoCss) ?? this.vistaFija;
    if (v) this.map.jumpTo({center: v.centro, zoom: v.zoom + desfaseZoom((this.anchoCss * this.p.alto) / this.p.ancho), bearing: v.rumbo, pitch: v.inclinacion});
    aplicarElementos(this.map, this.p, t);
    await this.esperarListo();
    const {ctx, lienzo} = this;
    ctx.fillStyle = paletaDe(this.p.estilo, this.p.preset).espacio;
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    componerMapa(ctx, this.map.getCanvas(), lienzo.width, lienzo.height, this.p.opciones);
    pintarOverlay(ctx, lienzo.width, lienzo.height, this.p, t);
  }

  private async esperarListo() {
    const m = this.map;
    const limite = performance.now() + 30000; // red caída o tesela que no llega: no bloquear para siempre
    for (;;) {
      await new Promise<void>((ok) => {
        let hecho = false;
        const fin = () => {
          if (!hecho) {
            hecho = true;
            ok();
          }
        };
        m.once('idle', fin);
        m.triggerRepaint();
        setTimeout(fin, 4000);
      });
      if ((m.loaded() && m.areTilesLoaded()) || performance.now() > limite) break;
    }
    // Repintado síncrono: el lienzo refleja el último estado (iconos recién añadidos, datos nuevos).
    m.redraw();
  }

  estado() {
    const m = this.map;
    const capa = (id: string) => (m.getLayer(id) ? m.queryRenderedFeatures({layers: [id]}).length : -1);
    return {
      zoom: m.getZoom(), pitch: m.getPitch(), centro: m.getCenter().toArray(),
      canvas: [m.getCanvas().width, m.getCanvas().height], pixelRatio: m.getPixelRatio(),
      fichas: capa('mm-fichas'), territorio: capa('mm-territorio'), ciudades: capa('ciudades-texto-a'),
      paises: capa('paises-etiquetas'), cargado: m.loaded(),
    };
  }

  /** Tarjeta gráfica con la que dibuja el navegador (para saber si el render va por GPU o por software). */
  tarjeta() {
    const gl = this.map.getCanvas().getContext('webgl2') ?? this.map.getCanvas().getContext('webgl');
    if (!gl) return 'desconocida';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  }

  destruir() {
    this.map?.remove();
    this.cont.remove();
  }
}

/** Saltos: fotogramas cuyo cambio supera 3 veces la mediana y un mínimo absoluto. Se agrupan los seguidos. */
export const analizarCambios = (cambios: number[], fps: number) => {
  const orden = [...cambios].sort((a, b) => a - b);
  const mediana = orden[Math.floor(orden.length / 2)] ?? 0;
  const umbral = Math.max(mediana * 3, 6);
  const saltos: {t: number; intensidad: number}[] = [];
  cambios.forEach((v, i) => {
    if (v <= umbral) return;
    const t = +((i + 1) / fps).toFixed(2);
    const ultimo = saltos.at(-1);
    if (ultimo && t - ultimo.t < 0.5) ultimo.intensidad = Math.max(ultimo.intensidad, +(v / Math.max(mediana, 0.5)).toFixed(1));
    else saltos.push({t, intensidad: +(v / Math.max(mediana, 0.5)).toFixed(1)});
  });
  return {movimientoMedio: +mediana.toFixed(2), saltos};
};

/** Hervor de la pieza: mediana y percentil 90 de la segunda diferencia por fotograma (0 = nada parpadea). */
export const medirHervor = (v: number[]) => {
  const o = [...v].sort((a, b) => a - b);
  const q = (f: number) => +(o[Math.min(o.length - 1, Math.floor(o.length * f))] ?? 0).toFixed(3);
  return {mediana: q(0.5), p90: q(0.9)};
};

export const capturarPNG = async (p: Proyecto, t: number, anchoCss: number, vista: Vista | null = null): Promise<Blob> => {
  const r = new Renderizador(p, anchoCss, vista);
  try {
    await r.iniciar();
    await r.fotograma(t); // calentamiento: filtros de rótulos e imágenes listos
    await r.fotograma(t);
    return await new Promise<Blob>((ok, mal) => r.lienzo.toBlob((b) => (b ? ok(b) : mal(new Error('PNG vacío'))), 'image/png'));
  } finally {
    r.destruir();
  }
};

/**
 * Hoja de contactos: varios fotogramas de la pieza en una sola imagen (con el segundo de cada uno), para que el
 * control de calidad vea la pieza entera de un vistazo. Usa un solo mapa para todos los fotogramas.
 */
export const capturarHoja = async (p: Proyecto, tiempos: number[], anchoCss: number, vista: Vista | null = null,
  anchoCelda = 640): Promise<string> => {
  const r = new Renderizador(p, anchoCss, vista);
  try {
    await r.iniciar();
    await r.fotograma(tiempos[0] ?? 0); // calentamiento
    const cols = tiempos.length <= 4 ? 2 : 3;
    const filas = Math.ceil(tiempos.length / cols);
    const altoCelda = Math.round((anchoCelda * p.alto) / p.ancho);
    const hoja = document.createElement('canvas');
    hoja.width = cols * anchoCelda;
    hoja.height = filas * altoCelda;
    const c = hoja.getContext('2d')!;
    c.fillStyle = '#111';
    c.fillRect(0, 0, hoja.width, hoja.height);
    for (const [i, t] of tiempos.entries()) {
      await r.fotograma(t);
      const x = (i % cols) * anchoCelda;
      const y = Math.floor(i / cols) * altoCelda;
      c.drawImage(r.lienzo, x, y, anchoCelda, altoCelda);
      c.fillStyle = 'rgba(0,0,0,0.65)';
      c.fillRect(x, y, 86, 30);
      c.fillStyle = '#fff';
      c.font = 'bold 18px Inter, Arial, sans-serif';
      c.fillText(`${t.toFixed(1)} s`, x + 10, y + 21);
      c.strokeStyle = '#000';
      c.strokeRect(x + 0.5, y + 0.5, anchoCelda - 1, altoCelda - 1);
    }
    return hoja.toDataURL('image/jpeg', 0.82);
  } finally {
    r.destruir();
  }
};

export const exportarVideo = async (
  p: Proyecto, anchoCss: number, progreso: Progreso, cancelado: () => boolean, vista: Vista | null = null,
): Promise<{blob: Blob; extension: string; codec: string; calidad: ReturnType<typeof analizarCambios> & {hervor: ReturnType<typeof medirHervor>}; tarjeta: string; codificador: string}> => {
  const r = new Renderizador(p, anchoCss, vista);
  try {
    progreso(0, 1, 'Cargando mapa');
    await r.iniciar();

    let formato: Mp4OutputFormat | WebMOutputFormat = new Mp4OutputFormat({fastStart: 'in-memory'});
    let codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], {width: p.ancho, height: p.alto});
    if (!codec) {
      formato = new WebMOutputFormat();
      codec = await getFirstEncodableVideoCodec(['vp9', 'vp8', 'av1'], {width: p.ancho, height: p.alto});
    }
    if (!codec) throw new Error('Este navegador no puede codificar vídeo. Usa Chrome o Edge actualizados.');

    const output = new Output({format: formato, target: new BufferTarget()});
    // Codificador de vídeo de la tarjeta gráfica (NVENC, Quick Sync, AMF…) si el navegador lo ofrece.
    let aceleracion: 'prefer-hardware' | 'no-preference' = 'no-preference';
    if (codec === 'avc' && typeof VideoEncoder !== 'undefined') {
      const prueba = await VideoEncoder.isConfigSupported({codec: 'avc1.640033', width: p.ancho, height: p.alto,
        hardwareAcceleration: 'prefer-hardware'}).catch(() => null);
      if (prueba?.supported) aceleracion = 'prefer-hardware';
    }
    const fuente = new CanvasSource(r.lienzo, {codec, bitrate: QUALITY_VERY_HIGH, keyFrameInterval: 2, hardwareAcceleration: aceleracion});
    const tarjeta = r.tarjeta();
    console.log(`[exportar] tarjeta: ${tarjeta} · codificador: ${aceleracion === 'prefer-hardware' ? 'hardware' : 'automático'}`);
    output.addVideoTrack(fuente, {frameRate: p.fps});
    await output.start();

    const total = Math.max(1, Math.round(p.duracion * p.fps));
    // Fotograma de calentamiento (se descarta): los filtros de rótulos y las imágenes se aplican en el primer
    // pase, y sin él el primer fotograma del vídeo salía con rótulos que no tocaban.
    await r.fotograma(0);
    // Control de calidad: cada fotograma se reduce a 64 px de ancho y se compara con el anterior. Un cambio
    // mucho mayor que lo normal (salto de cámara, parpadeo, tesela que aparece de golpe) queda anotado.
    const mini = document.createElement('canvas');
    mini.width = 64;
    mini.height = Math.max(1, Math.round((64 * p.alto) / p.ancho));
    const mctx = mini.getContext('2d', {willReadFrequently: true})!;
    let previo: Uint8ClampedArray | null = null;
    const sub = p.opciones.desenfoqueMovimiento ? 3 : 1;
    const acum = sub > 1 ? Object.assign(document.createElement('canvas'), {width: p.ancho, height: p.alto}) : null;
    const actx = acum?.getContext('2d');
    const cambios: number[] = [];
    // Hervor: lo que parpadea de un fotograma a otro sin ser movimiento de cámara. Un movimiento suave cambia
    // cada píxel de forma casi lineal en el tiempo (segunda diferencia ≈ 0); el grano que centellea no.
    // Se mide a 540 px de ancho, en gris: |f(t+1) − 2·f(t) + f(t−1)| de media.
    const med = document.createElement('canvas');
    med.width = 540;
    med.height = Math.max(1, Math.round((540 * p.alto) / p.ancho));
    const medCtx = med.getContext('2d', {willReadFrequently: true})!;
    let g1: Float32Array | null = null;
    let g2: Float32Array | null = null;
    const hervores: number[] = [];
    for (let i = 0; i < total; i++) {
      if (cancelado()) {
        await output.cancel();
        throw new Error('Exportación cancelada');
      }
      const t = i / p.fps;
      const a = performance.now();
      if (sub > 1) {
        // Desenfoque de movimiento: varias vistas dentro del tiempo de obturación (medio fotograma) promediadas,
        // como la cámara de cine a 180°.
        for (let k = 0; k < sub; k++) {
          await r.fotograma(Math.max(0, t + ((k + 0.5) / sub - 0.5) * (0.5 / p.fps)));
          actx!.globalAlpha = 1 / (k + 1);
          actx!.drawImage(r.lienzo, 0, 0);
        }
        const lctx = r.lienzo.getContext('2d')!;
        lctx.globalAlpha = 1;
        lctx.drawImage(acum!, 0, 0);
      } else {
        await r.fotograma(t);
      }
      mctx.drawImage(r.lienzo, 0, 0, mini.width, mini.height);
      const px = mctx.getImageData(0, 0, mini.width, mini.height).data;
      if (previo) {
        let suma = 0;
        for (let k = 0; k < px.length; k += 4) suma += Math.abs(px[k] - previo[k]) + Math.abs(px[k + 1] - previo[k + 1]) + Math.abs(px[k + 2] - previo[k + 2]);
        cambios.push(suma / (px.length / 4) / 3);
      }
      previo = px.slice();
      medCtx.drawImage(r.lienzo, 0, 0, med.width, med.height);
      const dm = medCtx.getImageData(0, 0, med.width, med.height).data;
      const g = new Float32Array(med.width * med.height);
      for (let k = 0, j = 0; k < dm.length; k += 4, j++) g[j] = 0.299 * dm[k] + 0.587 * dm[k + 1] + 0.114 * dm[k + 2];
      if (g1 && g2) {
        let suma = 0;
        for (let j = 0; j < g.length; j++) suma += Math.abs(g[j] - 2 * g1[j] + g2[j]);
        hervores.push(suma / g.length);
      }
      g2 = g1;
      g1 = g;
      const b = performance.now();
      await fuente.add(t, 1 / p.fps);
      console.debug(`[exportar] f${i} render ${(b - a).toFixed(0)} ms · codificar ${(performance.now() - b).toFixed(0)} ms`);
      progreso(i + 1, total, 'Renderizando');
    }
    progreso(total, total, 'Cerrando archivo');
    await output.finalize();
    const buf = (output.target as BufferTarget).buffer!;
    return {blob: new Blob([buf], {type: formato.mimeType}), extension: formato.fileExtension, codec,
      calidad: {...analizarCambios(cambios, p.fps), hervor: medirHervor(hervores)}, tarjeta, codificador: aceleracion === 'prefer-hardware' ? 'hardware' : 'automático'};
  } finally {
    r.destruir();
  }
};

/** Diagnóstico: estado del mapa de exportación tras pintar el fotograma t. */
export const diagnosticar = async (p: Proyecto, t: number, anchoCss: number) => {
  const r = new Renderizador(p, anchoCss);
  try {
    await r.iniciar();
    await r.fotograma(t);
    return r.estado();
  } finally {
    r.destruir();
  }
};
