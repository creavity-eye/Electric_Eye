import {idiomaActual} from './i18n';
/** Texto según el idioma de la interfaz (qa-fase1: la pastilla de render y el chat salían en español con la interfaz en inglés). */
const E = (en: string, es: string) => (idiomaActual() === 'en' ? en : es);
// Render en segundo plano desde el editor: encarga el vídeo al servidor local (servidor/render.mjs), que lo
// hace en un navegador oculto. El editor solo muestra el avance en la barra superior; se puede seguir
// trabajando, cambiar de pestaña o cerrarla.
import type {Vista} from './camara';
import type {Proyecto} from './proyecto';

export type Trabajo = {
  id: string; fase: string; hecho: number; total: number; ruta: string | null; error: string | null;
  inicio: number; segundos: number; restante?: number | null; estimado?: Estimacion; mb?: number; codec?: string; formato?: string;
  calidad?: {movimientoMedio: number; saltos: {t: number; intensidad: number}[]; hervor?: {mediana: number; p90: number};
    /** Fotogramas con una copia volteada del mapa abajo (fallo de dibujo, no del proyecto). */
    reflejo?: {t: number; r: number; eje: number}[]};
  /** Tarjeta gráfica con la que se renderizó y si iba por GPU (false = software, lento). */
  tarjeta?: string; gpu?: boolean; codificador?: string;
  /** Lo que pasa ahora en una línea (servidor/render.mjs detalleDe): velocidad medida, «midiendo», «sin avance», avisos. */
  detalle?: string; detalleEn?: string; fps?: number | null; aviso?: string | null;
};

/** La línea de estado del servidor en el idioma de la interfaz (vacía si no la hay). */
export const detalleTrabajo = (t: Trabajo) => (idiomaActual() === 'en' ? t.detalleEn : t.detalle) ?? '';

/** Una línea para el chat: con qué se renderizó. */
export const textoTarjeta = (t: Trabajo) => !t.tarjeta ? ''
  : `${t.gpu === false ? E('🐢 No graphics card (software): ', '🐢 Sin tarjeta gráfica (software): ') : E('⚡ Graphics card: ', '⚡ Tarjeta gráfica: ')}${t.tarjeta.replace(/^ANGLE \((.*)\)$/, '$1')}` +
    (t.codificador === 'hardware' ? E(' · hardware encoder', ' · codificador por hardware') : '');

/** Resumen del control de calidad en una línea (ES/EN según la interfaz; scripts/prueba-idioma.mjs lo comprueba). */
export const textoCalidad = (c?: Trabajo['calidad']) => {
  if (!c) return '';
  const en = idiomaActual() === 'en', s = (n: number) => (n > 1 ? 's' : '');
  const num = (x: number | string) => (en ? String(x) : String(x).replace('.', ','));
  const seg = (t: number) => `${num(t.toFixed(1))} s`;
  return (c.saltos.length === 0 ? E('Quality check: no jumps ✓', 'Control de calidad: sin saltos ✓')
    : en ? `Quality check: ${c.saltos.length} possible jump${s(c.saltos.length)} at ` + c.saltos.map((x) => seg(x.t)).join(', ')
      : `Control de calidad: ${c.saltos.length} posible${s(c.saltos.length)} salto${s(c.saltos.length)} en ` + c.saltos.map((x) => seg(x.t)).join(', ')) +
    (c.hervor ? (en ? ` · shimmer ${num(c.hervor.mediana)} (p90 ${num(c.hervor.p90)})` : ` · hervor ${num(c.hervor.mediana)} (p90 ${num(c.hervor.p90)})`) : '') +
    (c.reflejo?.length ? (en
      ? ` · ⚠️ MIRROR: the map comes out flipped at the bottom at ${c.reflejo.length} point${s(c.reflejo.length)} (from ${seg(c.reflejo[0].t)}). ` +
        'It is a browser drawing glitch: render again and report it if it persists.'
      : ` · ⚠️ REFLEJO: el mapa sale volteado en la parte de abajo en ${c.reflejo.length} punto${s(c.reflejo.length)} ` +
        `(desde ${seg(c.reflejo[0].t)}). Es un fallo de dibujo del navegador: repite el render y avisa si sigue.`) : '');
};

/** Para el chat y el conector: renderizando | listo | error (como la exportación de antes). */
export const faseSimple = (f: string) => (f === 'listo' ? 'listo' : f === 'error' || f === 'cancelado' ? 'error' : 'renderizando');

/** `borrador`: vídeo rápido para revisar (720p, ≤ 30 fps, sin desenfoque de movimiento ni supermuestreo; servidor/render.mjs). */
export const encargarVideo = async (p: Proyecto, anchoCss: number, vista: Vista | null, borrador = false): Promise<Trabajo> => {
  const r = await fetch('/api/render', {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({proyecto: p, anchoCss, vista, ...(borrador ? {borrador: true} : {})})});
  if (!r.ok) throw new Error(`No se pudo encargar el render (${r.status})`);
  return (await r.json()) as Trabajo;
};

export interface Estimacion {segundos: number; texto: string; base: string; largo: boolean; sugerencias: {texto: string; segundos: number}[];
  /** false = sin tarjeta gráfica (render por software, decenas de veces más lento); null = aún no se sabe. */
  gpu?: boolean | null; tarjeta?: string | null; aviso_gpu?: string; avisos?: string[]}

/** Cuánto tardará el render en este ordenador (medido en renders anteriores). null si el servidor no lo sabe. */
export const estimarVideo = async (p: Proyecto, borrador = false): Promise<Estimacion | null> => {
  const r = await fetch('/api/render/estimar', {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({proyecto: p, idioma: idiomaActual(), ...(borrador ? {borrador: true} : {})})}).catch(() => null);
  return r?.ok ? ((await r.json()) as Estimacion) : null;
};

/**
 * Pregunta antes de lanzar un render largo (más de 15 min) o sin tarjeta gráfica. true = adelante. Sin tarjeta, el aviso
 * va primero y propone el borrador rápido: antes salía «≈ 7 min» y tardaba ~3 h (servidor/render.mjs, sondearGpu).
 */
export const confirmarDuracion = (e: Estimacion | null) =>
  !(e?.largo || e?.gpu === false) || window.confirm(
    (e.aviso_gpu ? `⚠️ ${e.aviso_gpu}\n\n` : '') +
    `${E('This video will take', 'Este vídeo tardará')} ${e.texto} ${E('to render', 'en renderizar')} (${e.base}).\n\n` +
    (e.sugerencias.length ? `${E('To make it faster:', 'Para que tarde menos:')}\n${e.sugerencias.map((x) => `• ${x.texto}`).join('\n')}\n\n` : '') +
    E('Start it anyway?', '¿Lanzarlo igualmente?'));

/** «(sin tarjeta gráfica: irá lento)» para los avisos de encargo; vacío con tarjeta o si no se sabe. */
export const notaSinGpu = (e?: Estimacion | null) => (e?.gpu === false ? E(' · no graphics card: software render, very slow', ' · sin tarjeta gráfica: render por software, muy lento') : '');

export const estadoVideo = async (id?: string): Promise<Trabajo | null> => {
  const r = await fetch(`/api/render/estado${id ? `?id=${id}` : ''}`, {cache: 'no-store'});
  if (!r.ok) return null;
  const t = (await r.json()) as Trabajo & {fase: string};
  return t.fase === 'ninguno' ? null : t;
};

/** Ruta del último vídeo terminado: "Abrir carpeta" abre la carpeta de su trabajo. */
let ultimaRuta: string | null = null;

export const reloj = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** "⏱ 1:05 · quedan ~2:50" (lo que falta solo cuando ya hay ritmo para estimarlo). */
export const textoTiempo = (segundos: number, restante?: number | null, calculando = false) =>
  `⏱ ${reloj(segundos)}${restante != null ? ` · ${idiomaActual() === 'en' ? 'left' : 'quedan'} ~${reloj(restante)}`
    : calculando ? ` · ${idiomaActual() === 'en' ? 'left: measuring' : 'quedan: midiendo'}` : ''}`;

/**
 * Pastilla larga si cabe entera; si no, la compacta (nunca un texto cortado a menos de un dato útil). Se mide con la
 * larga puesta y se vuelve a decidir al cambiar el tamaño de la ventana.
 */
export const ajustarPastilla = (pastilla: HTMLElement) => {
  const largo = pastilla.querySelector<HTMLElement>('.render-texto');
  pastilla.classList.remove('compacta');
  if (largo && largo.scrollWidth > largo.clientWidth + 1) pastilla.classList.add('compacta');
};
window.addEventListener('resize', () => {
  const p = document.getElementById('render-estado');
  if (p && !p.hidden && p.querySelector('.render-corto')) ajustarPastilla(p);
});

/** Sigue un trabajo hasta que termina: pinta la barra superior y avisa al chat (evento ee-exportacion). */
export const seguirVideo = (id: string, avisar: (texto: string) => void) => {
  const pastilla = document.getElementById('render-estado') as HTMLDivElement;
  const evento = (t: Trabajo) => window.dispatchEvent(new CustomEvent('ee-exportacion', {detail: {
    fase: faseSimple(t.fase), inicio: t.inicio, segundos: t.segundos, ruta: t.ruta, mb: t.mb, error: t.error,
    calidad: textoCalidad(t.calidad), tarjeta: textoTarjeta(t)}}));
  let primero = true;
  const tic = async () => {
    const t = await estadoVideo(id).catch(() => null);
    if (!t) return void window.setTimeout(tic, 2000);
    if (primero) {
      primero = false;
      evento(t);
    }
    pastilla.hidden = false;
    const fin = faseSimple(t.fase) !== 'renderizando';
    if (!fin) {
      const pct = t.total ? Math.round((t.hecho / t.total) * 100) : 0;
      pastilla.className = 'render-estado';
      // Lo que más importa va delante (el porcentaje): con la barra apretada (1440 px) la pastilla se recorta a
      // «🎬 R…» y no decía nada (10-11).
      const texto = `🎬 ${t.fase === 'reintentando' ? E('Retrying', 'Reintentando') : t.fase === 'en cola' ? E('Queued', 'En cola') : t.fase === 'preparando' ? E('Preparing', 'Preparando') : `${pct} % · ${E('Rendering', 'Renderizando')} ${t.hecho}/${t.total}`}` +
        ` · ${textoTiempo(t.segundos, t.restante, t.fase === 'renderizando')}`;
      // El texto va en su propio hueco, que se recorta con «…» si falta sitio (el completo queda en el título): la
      // pastilla nunca empuja «Chat» ni «Exportar» fuera de la barra (docs/APRENDIZAJES.md, regla 8). El detalle
      // (velocidad medida, «sin avance desde hace…», avisos) va también en el título.
      pastilla.title = [texto, detalleTrabajo(t)].filter(Boolean).join('\n');
      // Versión compacta (solo el dato útil: «🎬 77 %», «🎬 ⏳» en cola) para cuando la barra no deja sitio: la larga
      // recortada quedaba en «🎬 5…» (editor a 1440 px, 10-11). ajustarPastilla elige cuál se ve.
      const corto = `🎬 ${t.fase === 'renderizando' || t.fase === 'cerrando' ? `${pct} %` : '⏳'}`;
      pastilla.innerHTML = `<span class="render-barra" style="--p:${pct}%"></span><span class="render-texto">${texto}</span><span class="render-corto">${corto}</span>` +
        ` <button data-accion="cancelar" title="${E('Cancel the render', 'Cancelar el render')}">✕</button>`;
      ajustarPastilla(pastilla);
      window.dispatchEvent(new CustomEvent('ee-render-progreso', {detail: {hecho: t.hecho, total: t.total, restante: t.restante}}));
      return void window.setTimeout(tic, 1000);
    }
    evento(t);
    if (t.fase === 'listo') {
      pastilla.className = 'render-estado listo';
      // Texto corto: la frase larga («Vídeo listo en 4:50 · 82.6 MB · Abrir carpeta») empujaba «Exportar» fuera de la barra.
      pastilla.title = `${E('Video ready in', 'Vídeo listo en')} ${reloj(t.segundos)} · ${t.mb ?? '?'} MB\n${textoCalidad(t.calidad)}`;
      // Con su forma corta (14-11, prueba-ux-final ES a 1280 px: «✅ Listo · 0 MB» salía cortado; la del render en marcha
      // ya la tenía): ajustarPastilla elige la que cabe entera.
      const icono = t.calidad?.saltos.length || t.calidad?.reflejo?.length ? '⚠️' : '✅';
      pastilla.innerHTML = `<span class="render-texto">${icono} ${E('Done', 'Listo')} · ${t.mb ?? '?'} MB</span><span class="render-corto">${icono} ${t.mb ?? '?'} MB</span> <button data-accion="carpeta" title="${E('Open the video folder', 'Abrir la carpeta del vídeo')}">📂</button>` +
        ` <button data-accion="cerrar" title="${E('Hide', 'Ocultar')}">✕</button>`;
      ajustarPastilla(pastilla);
      ultimaRuta = t.ruta;
      avisar(`${E('Video saved', 'Vídeo guardado')}: ${t.ruta}`);
    } else {
      pastilla.className = 'render-estado error';
      const texto = `⚠️ ${t.fase === 'cancelado' ? E('Render cancelled', 'Render cancelado') : `${E('The render failed', 'El render falló')}: ${t.error ?? ''}`}`;
      pastilla.title = texto;
      const span = document.createElement('span');
      span.className = 'render-texto';
      span.textContent = texto; // el error viene del servidor: como texto, nunca como HTML
      pastilla.replaceChildren(span, ' ');
      pastilla.insertAdjacentHTML('beforeend', `<button data-accion="cerrar" title="${E('Hide', 'Ocultar')}">✕</button>`);
    }
  };
  pastilla.onclick = (e) => {
    const accion = (e.target as HTMLElement).dataset.accion;
    if (accion === 'cancelar') void fetch('/api/render/cancelar', {method: 'POST', body: JSON.stringify({id})});
    if (accion === 'carpeta') void fetch('/api/abrir-salidas', {method: 'POST', body: JSON.stringify({ruta: ultimaRuta})});
    if (accion === 'cerrar') pastilla.hidden = true;
  };
  void tic();
};
