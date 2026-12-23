// Página del render en segundo plano. La abre un navegador oculto (servidor/render.mjs): recibe el proyecto,
// lo renderiza fotograma a fotograma con el mismo motor que el editor y guarda el vídeo en la carpeta de salidas.
import {rotulosHiperreal} from './rotulos-hiperreal';
import {medidasEnMapa} from './modelos3d';
import {ULTIMO_ESPACIO} from './espacio/escena';
import 'maplibre-gl/dist/maplibre-gl.css';
import {ultimaMultitud} from './multitud';
import {etalonajeCPU, etalonajeHiperreal, placaCreditos} from './overlay';
import type {Vista} from './camara';
import {rotulosApagados, registroTapadas} from './capas';
import {abrirSesionPiezas, capturarPNG, capturarVarios, estadoFuentes, exportarVideo, planesObturador} from './exportar';
import type {Proyecto} from './proyecto';
import {subirArchivo, subirRevision} from './puente';
import {instalarFetchCola} from './cola-red';
import {leerPerfil, perfilActivo} from './perfil';
import {anioFerroActual, anioGrupoActual, GRUPO_INTERNET, progresosPintados} from './tematicas';

declare global {
  interface Window {
    eeProgreso?: (hecho: number, total: number, fase: string) => void;
    eeRender?: (p: Proyecto, anchoCss: number, vista: Vista | null, nombre: string) => Promise<{ruta: string; codec: string; mb: number; calidad: unknown; tarjeta: string; codificador: string}>;
    eeCancelar?: boolean;
    eeFoto?: (p: Proyecto, anchoCss: number, t: number) => Promise<string>;
    eeFotos?: (p: Proyecto, anchoCss: number, tiempos: number[], conImagen?: boolean) => Promise<unknown>;
  }
}

// Toda descarga de la página del render por la cola (src/cola-red.ts): límite de peticiones en vuelo, plazo y reintento.
instalarFetchCola();

/**
 * Contexto WebGL perdido sin pedirlo (22-11, PC del usuario: con dos páginas en la RTX 4050 de 6 GB, la del relevo perdió
 * el contexto y siguió dibujando con programas sin validar, «Shader Error 1282», hasta colgarse). Cualquier lienzo WebGL de
 * la página (mapa, Tierra 3D, composición) avisa al servidor del render (eeContextoPerdido), que cierra ESA página y sigue
 * con una sola. Las pérdidas pedidas (MapLibre al quitar un mapa, Three.js con forceContextLoss: WEBGL_lose_context) no
 * cuentan: la extensión marca su lienzo antes de soltarlo.
 */
const pedidos = new WeakSet<object>();
for (const P of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype] as unknown as {getExtension: (n: string) => unknown}[]) {
  const original = P.getExtension;
  P.getExtension = function (this: WebGLRenderingContext, nombre: string) {
    const x = original.call(this, nombre) as {loseContext?: () => void; eeMarcado?: boolean} | null;
    if (x && nombre === 'WEBGL_lose_context' && !x.eeMarcado && x.loseContext) {
      const perder = x.loseContext.bind(x);
      const lienzo = this.canvas;
      x.loseContext = () => { pedidos.add(lienzo); perder(); };
      x.eeMarcado = true;
    }
    return x;
  };
}
const vigilados = new WeakSet<HTMLCanvasElement>();
const getContextOriginal = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, t: string, ...r: unknown[]) => unknown;
HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, tipo: string, ...resto: unknown[]) {
  const c = getContextOriginal.call(this, tipo, ...resto);
  if (c && /webgl/i.test(tipo) && !vigilados.has(this)) {
    vigilados.add(this);
    this.addEventListener('webglcontextlost', () => {
      if (pedidos.has(this)) return;
      console.error(`[render] contexto WebGL perdido (${this.width}×${this.height})`);
      (window as unknown as {eeContextoPerdido?: (q: string) => void}).eeContextoPerdido?.(`${this.width}×${this.height}`);
    });
  }
  return c;
} as typeof HTMLCanvasElement.prototype.getContext;

window.eeRender = async (p, anchoCss, vista, nombre) => {
  const r = await exportarVideo(p, anchoCss, (h, t, f) => window.eeProgreso?.(h, t, f), () => Boolean(window.eeCancelar), vista);
  const ruta = await subirArchivo(r.blob, `${nombre}.${r.extension.replace(/^\./, '')}`, p);
  // Revisión automática: todas las miniaturas y el control de calidad, para que el chat revise el vídeo entero.
  const {imagenes, fotogramas, ...hojas} = r.hojas;
  await subirRevision(ruta, imagenes, {video: ruta, proyecto: p.nombre, formato: `${p.ancho}×${p.alto}`, duracion: p.duracion,
    hojas: {...hojas, archivos: imagenes.length, segundosPorHoja: hojas.porHoja / hojas.fps},
    fotogramas: {carpeta: 'Fotogramas', total: fotogramas.length}, calidad: r.calidad, tarjeta: r.tarjeta, cajas: r.cajas}, fotogramas)
    .catch((e) => console.warn('[render] revisión no guardada:', e));
  return {ruta, codec: r.codec, mb: +(r.blob.size / 1e6).toFixed(1), calidad: r.calidad, tarjeta: r.tarjeta, codificador: r.codificador};
};

/**
 * Render en paralelo por piezas (servidor/render.mjs): el servidor abre varias páginas y le pide a cada una piezas
 * [desde, hasta) del vídeo. Los archivos (vídeo de la pieza, hojas de contactos y fotogramas de revisión) se envían a
 * /__ee-pieza, que intercepta el servidor (nunca llega a la red); él une los vídeos y guarda la revisión del vídeo entero.
 */
let sesionPiezas: Awaited<ReturnType<typeof abrirSesionPiezas>> | null = null;
const enviarPieza = async (q: Record<string, string>, cuerpo: Blob) => {
  const r = await fetch(`/__ee-pieza?${new URLSearchParams(q)}`, {method: 'POST', body: cuerpo});
  if (!r.ok) throw new Error(`El servidor no recibió ${q.tipo} de la pieza ${q.k}`);
};
(window as unknown as {eeAbrirPiezas?: unknown}).eeAbrirPiezas = async (p: Proyecto, anchoCss: number, vista: Vista | null,
  codificador: 'auto' | 'software' = 'auto') => {
  sesionPiezas = await abrirSesionPiezas(p, anchoCss, vista, codificador);
  return {tarjeta: sesionPiezas.tarjeta, codificador: sesionPiezas.codificador};
};
(window as unknown as {eePieza?: unknown}).eePieza = async (k: number, desde: number, hasta: number) => {
  if (!sesionPiezas) throw new Error('Sesión de piezas sin abrir');
  const g = window as unknown as {eeProgresoPieza?: (k: number, h: number) => void};
  const r = await sesionPiezas.pieza(desde, hasta, (h) => g.eeProgresoPieza?.(k, h), () => Boolean(window.eeCancelar));
  const K = String(k);
  await enviarPieza({k: K, tipo: 'video', nombre: `pieza.${r.extension}`}, r.blob);
  for (const [j, b] of r.hojas.imagenes.entries()) await enviarPieza({k: K, tipo: 'hoja', nombre: String(j)}, b);
  for (let i = 0; i < r.hojas.fotogramas.length; i += 8) {
    await Promise.all(r.hojas.fotogramas.slice(i, i + 8).map((f) => enviarPieza({k: K, tipo: 'fotograma', nombre: f.nombre}, f.blob)));
  }
  return {codec: r.codec, codificador: r.codificador, tarjeta: r.tarjeta, extension: r.extension, calidad: r.calidad,
    calentados: r.calentados, cajas: r.cajas, hojas: {porHoja: r.hojas.porHoja, columnas: r.hojas.columnas, fps: r.hojas.fps, imagenes: r.hojas.imagenes.length,
      fotogramas: r.hojas.fotogramas.length}};
};
(window as unknown as {eeCerrarPiezas?: unknown}).eeCerrarPiezas = () => {
  sesionPiezas?.cerrar();
  sesionPiezas = null;
};

/** Fotograma suelto (pruebas y revisión): devuelve la imagen como data URL. */
window.eeFoto = async (p, anchoCss, t) => {
  const b = await capturarPNG(p, t, anchoCss);
  return await new Promise<string>((ok) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.readAsDataURL(b);
  });
};

/** Placa de créditos del último fotograma hiperreal (scripts/prueba-hiperreal.mjs). */
(window as unknown as {eePlacaCreditos?: unknown}).eePlacaCreditos = () => placaCreditos;

/** ms por fotograma del etalonaje hiperreal en un lienzo w×h (scripts/prueba-hiperreal.mjs mide 1080×1920). */
(window as unknown as {eeMedirEtalonaje?: unknown}).eeMedirEtalonaje = (w: number, h: number, n = 10, cpu = false) => {
  const f = cpu ? etalonajeCPU : etalonajeHiperreal;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', {willReadFrequently: false})!;
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#E29D64');
  g.addColorStop(1, '#4E8E9C');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  f(ctx, w, h, 58, 0); // calienta (máscara de viñeta, programa de la GPU)
  ctx.getImageData(0, 0, 1, 1);
  const ms: number[] = [];
  for (let i = 1; i <= n; i++) {
    const t0 = performance.now();
    f(ctx, w, h, 58, i);
    ctx.getImageData(0, 0, 1, 1); // espera a que acabe de verdad (la GPU va diferida)
    ms.push(performance.now() - t0);
  }
  ms.sort((a, b) => a - b);
  return {mediana: +ms[Math.floor(n / 2)].toFixed(1), min: +ms[0].toFixed(1), max: +ms[n - 1].toFixed(1)};
};

/** Rótulos, leyenda y tamaños del último cuadro del viaje al espacio (scripts/prueba-espacio-base.mjs). */
// Estado de las fuentes por teselas del último mapa (scripts/prueba-costa-carga.mjs).
(window as unknown as {eeEstadoFuentes?: () => unknown}).eeEstadoFuentes = estadoFuentes;
(window as unknown as {eeEspacio?: () => unknown}).eeEspacio = () => JSON.parse(JSON.stringify(ULTIMO_ESPACIO));

/** Rótulos del estilo Hiperreal en el último fotograma (scripts/prueba-hiperreal.mjs). */
(window as unknown as {eeRotulosHiperreal?: unknown}).eeRotulosHiperreal = rotulosHiperreal;

/** Nombres apagados por un texto de la pieza desde la última llamada (regla 16; scripts/prueba-rotulos-estilos.mjs). */
(window as unknown as {eeApagados?: unknown}).eeApagados = () => {
  const r = {paises: [...rotulosApagados.values()], ciudades: [...registroTapadas.values()].map((x) => ({ciudad: x.ciudad, rotulo: x.rotulo}))};
  rotulosApagados.clear();
  registroTapadas.clear();
  return r;
};

/** Año de los ferrocarriles 1800–2000 del último fotograma (scripts/prueba-ferro-1800-2000.mjs). */
(window as unknown as {eeAnioFerro?: () => number}).eeAnioFerro = anioFerroActual;
(window as unknown as {eeAnioInternet?: () => number}).eeAnioInternet = () => anioGrupoActual(GRUPO_INTERNET);
/** Progreso de las capas animadas del último fotograma, por id de elemento (scripts/prueba-capas-animadas.mjs). */
(window as unknown as {eeAnimCapas?: () => Record<string, number>}).eeAnimCapas = progresosPintados;

/** Figuras, flechas y polvo de las multitudes del último fotograma, y ms de CPU en colocarlas (prueba-videojuego). */
(window as unknown as {eeMultitud?: () => unknown}).eeMultitud = ultimaMultitud;

/** Medidas en el mapa de las piezas 3D a escala real del último fotograma (scripts/prueba-escala-real.mjs). */
(window as unknown as {eeEscalaPiezas?: () => unknown}).eeEscalaPiezas = medidasEnMapa;

/** Como eeFotos, con las cajas de texto y los rótulos con guía en codo de cada fotograma (scripts/prueba-cine-graficos.mjs). */
(window as unknown as {eeFotosCine?: unknown}).eeFotosCine = (p: Proyecto, anchoCss: number, tiempos: number[], conImagen = true) =>
  capturarVarios(p, tiempos, anchoCss, conImagen, () => {
    const g = globalThis as unknown as {eeTextosReel?: () => unknown; eeGuias?: () => unknown; eeEstadoMision?: object};
    return {textos: g.eeTextosReel?.() ?? [], guias: g.eeGuias?.() ?? [], mision: g.eeEstadoMision ? {...g.eeEstadoMision} : null};
  });

/** Plan del obturador en varios instantes (scripts/costo-obturador.mjs: coste del desenfoque de movimiento). */
(window as unknown as {eePlanesObturador?: unknown}).eePlanesObturador = planesObturador;

/** Varios fotogramas con un solo mapa, con las cajas de texto de cada uno (juez de reels). */
window.eeFotos = (p, anchoCss, tiempos, conImagen = true) =>
  capturarVarios(p, tiempos, anchoCss, conImagen, () => (window as unknown as {eeTextosReel?: () => unknown}).eeTextosReel?.() ?? null);

/**
 * Como eeFotos, con las cajas de texto y, aparte, las de los sujetos 3D en pantalla (cohete, torre y mesa, penacho, vapor;
 * src/reel.ts, eeSujetosReel) de cada fotograma: scripts/qa/critico-video.mjs → fotos.json (`cajas` y `sujetos`).
 */
(window as unknown as {eeFotosCritico?: unknown}).eeFotosCritico = (p: Proyecto, anchoCss: number, tiempos: number[], conImagen = true) =>
  capturarVarios(p, tiempos, anchoCss, conImagen, () => {
    const g = globalThis as unknown as {eeTextosReel?: () => unknown; eeSujetosReel?: () => unknown};
    return {textos: g.eeTextosReel?.() ?? [], sujetos: g.eeSujetosReel?.() ?? []};
  });

/**
 * Perfil (solo con ?perfil=1; scripts/perfil-render.mjs): exporta con el motor real sin guardar el vídeo y devuelve el
 * tiempo total, hasta el primer fotograma y por paso (src/perfil.ts). Funciona también con la página compilada (dist/).
 */
if (perfilActivo) {
  (window as unknown as {eePerfilVideo?: unknown}).eePerfilVideo = async (p: Proyecto, anchoCss: number) => {
    const t0 = performance.now();
    let primero = 0;
    const r = await exportarVideo(p, anchoCss, (_h, _t, f) => {
      if (f === 'Renderizando' && !primero) primero = performance.now();
    }, () => false, null);
    return {total: performance.now() - t0, primero: primero - t0, perfil: leerPerfil(), mb: r.blob.size / 1e6, tarjeta: r.tarjeta,
      hervor: r.calidad.hervor};
  };
}
