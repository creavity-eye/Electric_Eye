// Render en segundo plano: "encargar y olvidar".
// El servidor abre un navegador oculto (Edge o Chrome del ordenador, sin ventana), carga render.html y
// renderiza ahí el vídeo con el mismo motor que el editor. No hace falta tener la pestaña del editor
// delante ni abierta: el vídeo termina solo en la carpeta de salidas.
import {regresoPropulsorVisible} from './regreso-propulsor.mjs';
import {estadoBatimetria} from './gebco-teselas.mjs';
import {existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {freemem, homedir, hostname, tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash, randomUUID} from 'node:crypto';
import {chromium} from 'playwright-core';
import {spawnSync} from 'node:child_process';
import {subtitularProyecto} from './subtitulos.mjs';
import {codificadorRender, combinarCalidad, pesoPieza, pesosFotogramas, ProgresoTramos, repartirPiezas, repartirTrabajadores, segundosPieza, tasaVideo, tramosAutomaticos, unirPiezas} from './tramos.mjs';
import {AlmacenPiezas, claveTrabajo, decidirEscalado, duracionTexto, escribirAtomico, esFalloTarjeta, MemoriaPaginas, RitmoRender, ritmoCoste, textoEstado,
  trabajosPendientes} from './render-fiable.mjs';
// Solo para pruebas: EE_RENDER_SS=1|2 fuerza el supermuestreo (sin ella: 2 con tarjeta gráfica, 1 sin ella) y
// EE_RENDER_TRILINEAL=0 desactiva el filtrado trilineal del relieve.
const ajustes = new URLSearchParams();
if (process.env.EE_RENDER_SS) ajustes.set('ss', process.env.EE_RENDER_SS);
if (process.env.EE_RENDER_TRILINEAL) ajustes.set('trilineal', process.env.EE_RENDER_TRILINEAL);
if (process.env.EE_RENDER_OCULTAR) ajustes.set('ocultar', process.env.EE_RENDER_OCULTAR); // diagnóstico de hervor
if (process.env.EE_RENDER_ANTES) ajustes.set('antes', process.env.EE_RENDER_ANTES); // todo como antes de los arreglos
const PUERTO_WEB = Number(process.env.EE_PUERTO_WEB ?? 5174);
const PUERTO_PUENTE = Number(process.env.EE_PUERTO ?? 5175);
/** Página del render de un trabajo: el borrador rápido va siempre sin supermuestreo (?ss=1). */
const urlRender = (t, {perfil = false} = {}) => {
  const q = new URLSearchParams(ajustes);
  if (t?.borrador) q.set('ss', '1');
  if (perfil) q.set('perfil', '1'); // coste por paso de cada fotograma (src/perfil.ts), solo en la página 1
  return `http://127.0.0.1:${PUERTO_WEB}/render.html${q.size ? `?${q}` : ''}`;
};
// Solo para pruebas sin navegador (scripts/prueba-servidor.mjs): EE_RENDER_SIMULADO=<ms por fotograma> simula el render.
const SIMULADO = Number(process.env.EE_RENDER_SIMULADO) || 0;
// ── Tiempo de render: medir y estimar ───────────────────────────────────────────────────────────────────
// Tras cada render se guarda cuánto tardó este ordenador por megapíxel y POR VISTA dibujada (con desenfoque de
// movimiento cada fotograma son N vistas —×2,2 de media—: antes eso inflaba las medidas y estropeaba las estimaciones
// siguientes). Antes del siguiente se estima con la mediana de los últimos: así nadie lanza a ciegas un render de
// 7 horas. Sin medidas todavía, se usa una cifra prudente (y se dice que es aproximada).
const RENDIMIENTO = join(dirname(fileURLToPath(import.meta.url)), '..', '.rendimiento.json');
const LIMITE_AVISO = 15 * 60; // segundos: por encima, se avisa y se proponen ajustes más baratos
// Cifras prudentes sin medidas propias (ms por megapíxel y por vista). Con tarjeta gráfica ≈18 (aproximada). Sin
// ella (dibujo por software, SwiftShader): ≈25 000, medida en la auditoría de octubre de 2026 en un servidor Linux
// (960×540, unos 13 s por fotograma). Son órdenes de magnitud, no promesas: la primera medida real las sustituye.
// Sin tarjeta, con el motor de octubre de 2026 (un solo dibujo del mapa por fotograma, MOTOR 2): ≈7 100 ms por Mpx
// (reel de Irán a 640×360 en SwiftShader, 4 CPU: 1,63 s por fotograma; antes 6,9 s). Con tarjeta se deja la cifra
// prudente de antes: aún no hay medidas del motor nuevo en una tarjeta gráfica y es mejor pasarse que quedarse corto.
const MS_MPX_GPU = 18;
const MS_MPX_SOFTWARE = 8000;
/**
 * Versión del motor de render para las medidas guardadas. 2: el mapa se dibuja una sola vez por fotograma (antes 4–5
 * dibujos y una transición de 300 ms en cada fundido; src/exportar.ts). Las medidas del motor 1 son de un render más
 * lento: solo se usan si no hay otras, y se avisa de que la cifra probablemente se pasa.
 */
const MOTOR = 2;
/**
 * Borrador rápido: para revisar la pieza antes del render final. 720 px de lado corto, como mucho 30 fps, sin desenfoque
 * de movimiento (N vistas por fotograma según lo que se mueve, ×2,2 de media), sin supermuestreo (×4 píxeles con tarjeta gráfica) y sin profundidad de campo (el
 * desenfoque por alto del cuadro; 12-11). Misma composición y mismos tiempos que el final: solo pierde nitidez y el foco. En un 16:9 1080p con desenfoque son ~36 veces menos píxeles dibujados.
 */
export const paraBorrador = (p) => {
  if (!p || typeof p !== 'object') return p;
  const k = Math.min(1, 720 / Math.min(Number(p.ancho) || 720, Number(p.alto) || 720));
  return {...p, ancho: Math.round((p.ancho * k) / 2) * 2, alto: Math.round((p.alto * k) / 2) * 2,
    fps: Math.min(30, Number(p.fps) || 30), opciones: {...(p.opciones ?? {}), desenfoqueMovimiento: false, desenfoque: 0}};
};
const leerRendimiento = () => {
  try {
    const r = JSON.parse(readFileSync(RENDIMIENTO, 'utf8'));
    return Array.isArray(r) ? r : [];
  } catch {
    return [];
  }
};
/**
 * Supermuestreo que cabe en memoria (copia de planExportacion en src/formatos.ts; scripts/prueba-formatos.mjs comprueba que
 * coinciden): el mapa pesa ×3 por píxel (color con antialias, profundidad y copia) y a 4K/60 con el archivo entero en
 * memoria el ×2 puede no caber en 3000 MB, y entonces el render baja a ×1.
 */
export const ssMaxMemoria = (p, memoriaMB = 3000) => {
  if (!p?.ancho || !p?.alto) return 2;
  const px = p.ancho * p.alto, mpx = px / 1e6, fps = p.fps ?? 30, dur = p.duracion ?? 0;
  const bitrate = Math.round(Math.min(100e6, Math.max(20e6, px * fps * 0.35))); // = bitrateMaestro de src/formatos.ts
  const archivoMB = Math.round((bitrate * dur) / 8 / 1e6);
  const lienzos = mpx * 4 * 12 + mpx * 4 * (p.opciones?.desenfoqueMovimiento ? 7 : 2);
  return lienzos + archivoMB > memoriaMB ? 1 : 2;
};
// Vídeo final: ×2 también sin tarjeta gráfica (12-11, src/exportar.ts videoFinal); el borrador, ×1.
const ssPrevisto = (gpu, borrador = false, p = null) => (borrador ? 1 : Number(process.env.EE_RENDER_SS) || ssMaxMemoria(p));
/**
 * Vistas que se dibujan por fotograma: 1 sin desenfoque de movimiento; con él, N adaptativo (src/obturador.ts: 1 en lo
 * quieto, hasta 15 en un barrido). Media medida en el reel Necoclí → ISS 16:9 (scripts/costo-obturador.mjs, cada 0,2 s):
 * ×2,2 en fotogramas, ×2,0 en tiempo.
 */
const vistasPorFotograma = (p) => (p?.opciones?.desenfoqueMovimiento ? 2.2 : 1);
const mediana = (xs) => {
  const o = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  return o.length ? o[Math.floor(o.length / 2)] : null;
};
const guardarRendimiento = (t) => {
  if (SIMULADO || !t.inicioFotogramas || !t.hecho || !t.medida) return;
  const {ancho, alto, fps, vistas} = t.medida;
  const ss = ssPrevisto(t.gpu, t.borrador, t.proyecto);
  const msFotograma = (t.fin - t.inicioFotogramas) / Math.max(1, t.hecho - (t.hechoInicio ?? 1)); // el primero termina al marcar el inicio
  const mpx = (ancho * alto * ss * ss) / 1e6;
  const r = {fecha: new Date().toISOString(), tarjeta: t.tarjeta, gpu: !!t.gpu, ancho, alto, fps, ss, vistas, fotogramas: t.hecho,
    msPorMpxVista: +(msFotograma / vistas / mpx).toFixed(2), arranqueS: Math.round((t.inicioFotogramas - t.inicio) / 1000),
    motor: MOTOR, ...(t.tramos ? {paginas: t.tramosActivos ?? t.tramos.n} : {}), ...(t.borrador ? {borrador: true} : {})};
  try {
    writeFileSync(RENDIMIENTO, JSON.stringify([...leerRendimiento(), r].slice(-30), null, 1));
  } catch {
    /* sin permiso de escritura: solo se pierde la medida */
  }
};
/** Páginas «eficaces» de N a la vez (render en paralelo por piezas): la primera entera y cada otra al 70 %. */
const eficaces = (n) => 1 + 0.7 * (Math.max(1, n) - 1);
const fmt = (s) => (s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1).replace('.', ',')} h`);
const fmtEn = (s) => (s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);

// ── Sonda de la tarjeta gráfica (antes de encargar) ─────────────────────────────────────────────────────
// Sin medidas propias, la estimación suponía tarjeta gráfica: decía «≈ 7 min» y sin tarjeta tardaba ~3 h (QA, 11-2026);
// solo al abrir el navegador del render se corregía. Ahora, al arrancar el servidor, se abre UNA vez el mismo navegador
// que usará el render (mismas opciones), se lee su renderizador WebGL (WEBGL_debug_renderer_info: SwiftShader, llvmpipe…
// = software) y se cierra. Se guarda en disco por ordenador (7 días) y cada render real lo actualiza.
// EE_GPU=0|1 lo fija a mano (pruebas); EE_SONDA_GPU=0 no abre navegador.
const SONDA = join(dirname(fileURLToPath(import.meta.url)), '..', '.sonda-gpu.json');
const SONDA_VALIDA_MS = 7 * 24 * 3600 * 1000;
let sonda = null; // {gpu, tarjeta, fecha, maquina}
let sondaEnCurso = null;
const leerSonda = () => {
  try {
    const s = JSON.parse(readFileSync(SONDA, 'utf8'));
    return s.maquina === `${process.platform}:${hostname()}` && Date.now() - Date.parse(s.fecha) < SONDA_VALIDA_MS ? s : null;
  } catch {
    return null;
  }
};
const guardarSonda = (gpu, tarjeta) => {
  sonda = {gpu: Boolean(gpu), tarjeta: String(tarjeta ?? 'desconocida'), fecha: new Date().toISOString(), maquina: `${process.platform}:${hostname()}`};
  try {
    writeFileSync(SONDA, JSON.stringify(sonda));
  } catch {
    /* sin permiso de escritura: vale la de memoria */
  }
};
/** Lo que se sabe ahora de la tarjeta del render: {gpu, tarjeta} o null (aún sin sondear). */
export const tarjetaConocida = () => {
  if (process.env.EE_GPU === '0' || process.env.EE_GPU === '1') return {gpu: process.env.EE_GPU === '1', tarjeta: 'fijada con EE_GPU'};
  return sonda ?? (sonda = leerSonda());
};
/** Sondea la tarjeta (una sola vez a la vez; con la caché válida no abre nada). Nunca falla: null si no hay navegador. */
export const sondearGpu = ({forzar = false} = {}) => {
  if (!forzar && tarjetaConocida()) return Promise.resolve(tarjetaConocida());
  if (process.env.EE_SONDA_GPU === '0' || SIMULADO) return Promise.resolve(null);
  sondaEnCurso ??= (async () => {
    try {
      const a = await abrirNavegador();
      guardarSonda(a.gpu, a.tarjeta);
      console.log(`  Tarjeta del render: ${a.tarjeta}${a.gpu ? '' : ' (SIN tarjeta gráfica: los vídeos irán por software, muy lentos)'}`);
      await cerrarNavegador(a);
      return sonda;
    } catch (e) {
      console.log(`  [render] No pude comprobar la tarjeta gráfica: ${String(e?.message ?? e).split('\n')[0]}`);
      return null;
    } finally {
      sondaEnCurso = null;
    }
  })();
  return sondaEnCurso;
};
/** Espera a la sonda en curso como mucho `ms` (la estimación de la interfaz no se queda colgada). */
export const esperarSonda = (ms = 20000) => Promise.race([sondaEnCurso ?? Promise.resolve(null), esperarMs(ms)]).then(() => tarjetaConocida());

/**
 * Cuánto tardará un proyecto en este ordenador, con qué base y, si es largo, qué abaratarlo.
 * `gpu` (opcional): lo que se sabe de la tarjeta en este momento (al empezar un render se re-estima con ella).
 */
/**
 * EE_RENDER_FPS / EE_RENDER_ANCHO: solo para pruebas en máquinas sin tarjeta gráfica (menos fotogramas por segundo o menos
 * resolución; misma composición). Se aplican igual al render y a la estimación: si no, la estimación hablaba de horas
 * para un render que tarda minutos y el chat se paraba a pedir permiso.
 */
const ajustesDePrueba = (p) => {
  if (!p) return p;
  let q = p;
  if (process.env.EE_RENDER_FPS) q = {...q, fps: Number(process.env.EE_RENDER_FPS)};
  if (process.env.EE_RENDER_ANCHO && q.ancho) {
    // Limita el lado largo: en vertical (1080×1920) limitar solo el ancho daba 640×1138, tres veces más lento que 16:9.
    const k = Number(process.env.EE_RENDER_ANCHO) / Math.max(q.ancho, q.alto ?? 0);
    if (k < 1) q = {...q, ancho: Math.round(q.ancho * k / 2) * 2, alto: Math.round(q.alto * k / 2) * 2};
  }
  return q;
};

export const estimarRender = (p0, {gpu: gpuPasada, borrador = false, idioma} = {}) => {
  const en = (idioma ?? p0?.opciones?.idioma) === 'en';
  const T = (es, ing) => (en ? ing : es);
  // La tarjeta: la que se pasa (render ya abierto), si no la de la sonda; las medidas viejas solo si no hay ninguna.
  const gpuSabida = gpuPasada ?? tarjetaConocida()?.gpu ?? undefined;
  const p = ajustesDePrueba(borrador ? paraBorrador(p0) : p0);
  const medidas = leerRendimiento();
  // Medidas por vista (nuevas). Las antiguas (msPorMpx por fotograma, quizá con desenfoque ×3) solo si no hay otras.
  const nuevas = medidas.filter((m) => Number.isFinite(m.msPorMpxVista));
  let usables = nuevas.length ? nuevas : medidas.filter((m) => Number.isFinite(m.msPorMpx));
  // Del motor actual si las hay (las del motor 1 eran de un render más lento y lo estimaban de más).
  const delMotor = usables.filter((m) => (m.motor ?? 1) >= MOTOR);
  const motorViejo = !delMotor.length && usables.length > 0;
  if (delMotor.length) usables = delMotor;
  // Borrador y render final por separado si hay de los dos: a 720p pesa más lo fijo de cada fotograma (esperar teselas,
  // componer), y los ms por megapíxel de un borrador inflarían la estimación del final (y al revés).
  const mismoTipo = usables.filter((m) => Boolean(m.borrador) === borrador);
  if (mismoTipo.length) usables = mismoTipo;
  const ultima = usables.at(-1);
  const gpu = gpuSabida ?? (ultima ? ultima.gpu : null);
  // Si se sabe que ahora no hay tarjeta pero las medidas son de una con tarjeta (o al revés), no sirven.
  const mismas = usables.filter((m) => m.tarjeta === ultima?.tarjeta && (gpuSabida == null || m.gpu === gpuSabida)).slice(-5);
  // Con piezas en paralelo, la medida guardada es de todas las páginas a la vez: se pasa a «una página» y se divide por
  // las páginas de este render con una eficiencia prudente (comparten tarjeta, CPU y disco): N páginas ≈ 1 + 0,7·(N − 1).
  // (las mismas que usará motor(): 1 con el motor de antes o con el render simulado sin EE_RENDER_TRAMOS)
  const paginas = process.env.EE_RENDER_TRAMOS === '0' || (SIMULADO && !process.env.EE_RENDER_TRAMOS) ? 1
    : tramosAutomaticos({total: Math.round((p?.duracion ?? 0) * (p?.fps ?? 30)), fps: p?.fps ?? 30, gpu: gpuSabida ?? (ultima ? ultima.gpu : true)});
  const medido0 = mediana(mismas.map((m) => (m.msPorMpxVista ?? m.msPorMpx) * eficaces(m.paginas ?? 1)));
  const medido = medido0 == null ? null : medido0 / eficaces(paginas);
  const msPorMpx = medido ?? (gpu === false ? MS_MPX_SOFTWARE : MS_MPX_GPU / eficaces(paginas));
  const arranque = mediana(mismas.map((m) => m.arranqueS)) ?? (gpu === false ? 120 : 40);
  const ancho = p?.ancho ?? 1920, alto = p?.alto ?? 1080, fps = p?.fps ?? 30, dur = p?.duracion ?? 0;
  const vistas = vistasPorFotograma(p);
  const calc = (a, h, f, ss, v = vistas) => arranque + dur * f * v * (msPorMpx * (a * h * ss * ss) / 1e6) / 1000;
  const ss = ssPrevisto(gpu, borrador, p);
  const segundos = Math.round(calc(ancho, alto, fps, ss));
  const sugerencias = [];
  if (segundos > LIMITE_AVISO) {
    if (vistas > 1) sugerencias.push({cambio: T('sin desenfoque de movimiento (×2 más rápido)', 'no motion blur (×2 faster)'), segundos: Math.round(calc(ancho, alto, fps, ss, 1))});
    if (fps > 30) sugerencias.push({cambio: `${fps} → 30 fps`, segundos: Math.round(calc(ancho, alto, 30, ss))});
    if (alto > 1080) {
      const k = 1080 / alto;
      sugerencias.push({cambio: `${ancho}×${alto} → ${Math.round(ancho * k)}×1080`, segundos: Math.round(calc(ancho * k, 1080, fps, ss))});
    }
    if (ss > 1) sugerencias.push({cambio: T('supermuestreo ×2 → ×1 (bordes algo menos finos)', 'supersampling ×2 → ×1 (slightly softer edges)'), segundos: Math.round(calc(ancho, alto, fps, 1))});
    if (!borrador) {
      const b = paraBorrador(p);
      sugerencias.push({cambio: T('antes, un borrador rápido para revisarlo (720p, ≤ 30 fps, sin desenfoques ni supermuestreo)', 'first, a quick draft to review it (720p, ≤ 30 fps, no blur, depth of field or supersampling)'),
        segundos: Math.round(calc(b.ancho, b.alto, b.fps, 1, 1))});
      if (gpu === false) sugerencias.unshift(sugerencias.pop()); // sin tarjeta, lo primero que conviene es el borrador
    }
  }
  const base = mismas.length && medido != null
    ? T(`medido en este ordenador (${mismas.length} render${mismas.length > 1 ? 's' : ''}, ${ultima.tarjeta})`,
      `measured on this computer (${mismas.length} render${mismas.length > 1 ? 's' : ''}, ${ultima.tarjeta})`) +
      (motorViejo ? T('; con el motor anterior, más lento: probablemente tarde bastante menos', '; with the previous, slower engine: it will probably take quite a bit less') : '')
    : gpu === false ? T('aproximado: este ordenador dibuja sin tarjeta gráfica (por software) y aún no hay medidas propias',
      'approximate: this computer draws without a graphics card (software) and has no measurements yet')
      : gpu === true ? T('aproximado: con tarjeta gráfica, aún sin renders medidos en este ordenador', 'approximate: with a graphics card, no renders measured on this computer yet')
        : T('aproximado: aún no hay renders medidos en este ordenador', 'approximate: no renders measured on this computer yet');
  const avisos = [];
  const sinGpu = gpu === false ? T(`Sin tarjeta gráfica: el render va por software y es muy lento (decenas de veces más; este tarda ${`≈ ${fmt(segundos)}`}). ` +
    (borrador ? 'Si el PC tiene tarjeta, revisa los controladores.' : 'Haz antes un borrador rápido para revisarlo, o renderiza en un PC con tarjeta.'),
  `No graphics card: the render runs in software and is very slow (tens of times slower; this one takes ${`≈ ${fmtEn(segundos)}`}). ` +
    (borrador ? 'If the PC has a graphics card, check its drivers.' : 'Make a quick draft first to review it, or render on a PC with a graphics card.')) : null;
  if (sinGpu) avisos.push(sinGpu);
  if (vistas > 1) avisos.push(T('Con desenfoque de movimiento cada fotograma que se mueve se dibuja hasta 15 veces (×2 de media).', 'With motion blur every moving frame is drawn up to 15 times (×2 on average).'));
  if (borrador) avisos.push(T(`Borrador rápido: ${p.ancho}×${p.alto}, ${p.fps} fps, sin desenfoque de movimiento, profundidad de campo ni supermuestreo. Sirve para revisar; el vídeo final se renderiza aparte.`,
    `Quick draft: ${p.ancho}×${p.alto}, ${p.fps} fps, no motion blur, depth of field or supersampling. It is for review; the final video is rendered separately.`));
  const F = en ? fmtEn : fmt;
  return {segundos, texto: `≈ ${F(segundos)}`, base, largo: segundos > LIMITE_AVISO, gpu, vistas, avisos, borrador, paginas,
    tarjeta: tarjetaConocida()?.tarjeta ?? null, ...(sinGpu ? {aviso_gpu: sinGpu} : {}),
    sugerencias: sugerencias.map((x) => ({...x, texto: `${x.cambio}: ≈ ${F(x.segundos)}`}))};
};

// ── Trabajos y cola ─────────────────────────────────────────────────────────────────────────────────────
const trabajos = new Map(); // id → estado del trabajo
const cola = [];
/** El reintento ocupa el sitio del trabajo fallido en la lista (mismo id): la interfaz no muestra un «fallido» de más. */
const reemplazar = (viejo, nuevo) => { nuevo.control = undefined; trabajos.set(viejo.id, nuevo); };
let enMarcha = null;
const MAX_TERMINADOS = 40; // el mapa de trabajos no crece sin límite: se olvidan los terminados más antiguos
const TERMINADAS = new Set(['listo', 'error', 'cancelado']);
const recortarTrabajos = () => {
  const terminados = [...trabajos.values()].filter((t) => TERMINADAS.has(t.fase));
  for (const t of terminados.slice(0, Math.max(0, terminados.length - MAX_TERMINADOS))) trabajos.delete(t.id);
};

// Vigilante: si el render no avanza en este tiempo, se corta y la cola sigue (antes se quedaba bloqueada para
// siempre). Por software (sin tarjeta) un solo fotograma puede tardar minutos: ahí el margen es mayor. Con un
// ritmo ya medido, el margen nunca baja de 4 fotogramas. EE_RENDER_SIN_PROGRESO_S lo fija a mano.
const SIN_PROGRESO_S = Number(process.env.EE_RENDER_SIN_PROGRESO_S) || 0;
const limiteSinProgreso = (t) => {
  if (SIN_PROGRESO_S) return SIN_PROGRESO_S * 1000 * (t.tramos ? 3 : 1);
  const base = t.gpu === false ? 15 * 60 * 1000 : 120 * 1000;
  const m = mediana(t.duraciones ?? []);
  // Por piezas en paralelo cada página tiene su vigilante (y repite solo su pieza): el del trabajo entero, con más margen.
  return Math.max(base, m ? 4 * m : 0) * (t.tramos ? 3 : 1);
};
// La página espera hasta 30 s por fotograma a que lleguen las teselas (src/exportar.ts) y avisa si se agota (red caída):
// con 3 fotogramas seguidos así el vídeo saldría a medias, así que se para.
const AGOTADOS_SEGUIDOS = 3;
/** Reintentos automáticos de un render que falla (red, navegador colgado) antes de darlo por fallido. */
const REINTENTOS = 2;
/** Pausa antes de cada reintento (× número de reintento). EE_RENDER_PAUSA_REINTENTO_MS solo para pruebas. */
const PAUSA_REINTENTO_MS = Number(process.env.EE_RENDER_PAUSA_REINTENTO_MS) || 15000;

/** Directorios con navegadores de Playwright (Linux): la ruta exacta cambia con cada versión. */
const chromiumsDePlaywright = () => {
  const rutas = [];
  try {
    const p = chromium.executablePath();
    if (p) rutas.push(p);
  } catch {
    /* sin navegador descargado */
  }
  const bases = [process.env.PLAYWRIGHT_BROWSERS_PATH, '/opt/pw-browsers', join(homedir(), '.cache', 'ms-playwright')].filter(Boolean);
  for (const base of bases) {
    let dirs = [];
    try {
      dirs = readdirSync(base).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
    } catch {
      continue;
    }
    for (const d of dirs) for (const sub of ['chrome-linux', 'chrome-linux64']) rutas.push(join(base, d, sub, 'chrome'));
    rutas.push(join(base, 'chromium'));
  }
  rutas.push('/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome');
  return [...new Set(rutas)].filter((p) => existsSync(p));
};

/** Navegadores a probar, en orden. En Windows siempre está Edge. EE_NAVEGADOR permite fijar uno. */
const opcionesNavegador = () => {
  const comunes = ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-zero-copy',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    // En portátiles con dos tarjetas, la potente (NVIDIA/AMD) y no la integrada.
    '--force_high_performance_gpu'];
  // En Windows y macOS el navegador se abre con ventana, pero colocada fuera de la pantalla: así usa la tarjeta
  // gráfica con seguridad (un navegador sin ventana puede caer en dibujo por software, diez veces más lento) y el
  // usuario no ve nada. EE_RENDER_OCULTO=1 fuerza el modo sin ventana.
  const conVentana = process.platform !== 'linux' && !process.env.EE_RENDER_OCULTO;
  if (conVentana) comunes.push('--window-position=-32000,-32000', '--window-size=1280,800', '--no-first-run', '--no-default-browser-check');
  const lista = [];
  // Con límite: un navegador que no arranca no debe dejar la cola esperando (Playwright espera 3 min por defecto).
  const poner = (o, extra = []) => lista.push({...o, timeout: 60000, headless: !conVentana, args: [...comunes, ...extra]});
  if (process.env.EE_NAVEGADOR) poner({executablePath: process.env.EE_NAVEGADOR});
  if (process.platform === 'win32') {
    // DirectX 11 por ANGLE primero (la ruta de la tarjeta en Windows); si el navegador cae a software o a la integrada
    // teniendo NVIDIA, se prueba con su configuración de fábrica y luego Chrome (abrirNavegador elige la mejor).
    const d3d = ['--use-gl=angle', '--use-angle=d3d11'];
    poner({channel: 'msedge'}, d3d);
    poner({channel: 'msedge'});
    poner({channel: 'chrome'}, d3d);
    poner({channel: 'chrome'});
  } else if (process.platform === 'darwin') {
    poner({channel: 'chrome'}, ['--use-angle=metal']);
    poner({channel: 'chrome'});
    poner({channel: 'msedge'});
  } else {
    const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
    poner({channel: 'chrome'}, sw);
    poner({channel: 'chromium'}, sw);
    for (const p of chromiumsDePlaywright()) poner({executablePath: p}, sw);
  }
  return lista;
};

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i;
/** Tarjeta integrada en la CPU (Radeon 780M del Ryzen 7840HS, Intel UHD/Iris): dibuja, pero mucho más lenta que la NVIDIA. */
const INTEGRADA = /intel|radeon\(tm\) \d{3}m|radeon \d{3}m|radeon graphics|vega \d+ graphics/i;
/** Sin WebGL2 en la página (o sin poder leerlo): ese navegador no sirve para el render (lo que decía «WebGL2 is required»). */
const SIN_WEBGL = /^(sin WebGL|desconocida)$/;
/**
 * 'sin-webgl' | 'software' | 'integrada' | 'dedicada' (lo que se lee en WEBGL_debug_renderer_info). «sin WebGL» contaba como
 * dedicada (22-11, PC: tras caerse el proceso de la GPU, un navegador sin WebGL2 se aceptaba y la pieza fallaba al abrir el
 * mapa con «WebGL2 is required»): ahora se descarta y se prueba otra configuración.
 */
export const clasificarTarjeta = (tarjeta) => (SIN_WEBGL.test(String(tarjeta ?? 'desconocida')) ? 'sin-webgl'
  : SOFTWARE.test(tarjeta) ? 'software' : INTEGRADA.test(tarjeta) ? 'integrada' : 'dedicada');
/** ¿Tiene el PC una NVIDIA? (Windows: lista de tarjetas del sistema, leída una vez). */
let hayNvidia = null;
const pcConNvidia = () => {
  if (hayNvidia != null) return hayNvidia;
  hayNvidia = false;
  if (process.platform !== 'win32') return hayNvidia;
  try {
    const r = spawnSync('powershell', ['-NoProfile', '-Command', '(Get-CimInstance Win32_VideoController).Name'], {encoding: 'utf8', timeout: 15000});
    hayNvidia = /nvidia/i.test(r.stdout ?? '');
  } catch {
    /* sin PowerShell: se queda en false */
  }
  return hayNvidia;
};

/** Tarjeta gráfica que ve una página (nombre del renderizador WebGL). */
const leerTarjeta = (pag) => pag.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2', {powerPreference: 'high-performance'});
  if (!gl) return 'sin WebGL';
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
}).catch(() => 'desconocida');

const esperarMs = (ms) => new Promise((ok) => setTimeout(ok, ms).unref?.());

/**
 * Cierra un navegador del render: primero con educación y, si en 5 s no se cierra (página colgada dibujando por
 * software), se mata el proceso. Así nunca queda un navegador huérfano ni la cola esperando a que se cierre.
 */
const cerrarNavegador = async ({nav, servidor}) => {
  await Promise.race([nav?.close().catch(() => undefined), esperarMs(3000)]);
  const cerrado = await Promise.race([servidor?.close().then(() => true, () => false), esperarMs(5000).then(() => false)]);
  if (!cerrado) await Promise.race([servidor?.kill().catch(() => undefined), esperarMs(10000)]);
};

/**
 * Lanza un navegador como "servidor" de Playwright (así se puede matar su proceso si se cuelga) y se conecta a él.
 */
const lanzar = async (o) => {
  const servidor = await chromium.launchServer(o);
  try {
    const nav = await chromium.connect(servidor.wsEndpoint(), {timeout: 30000});
    return {nav, servidor};
  } catch (e) {
    await servidor.kill().catch(() => undefined);
    throw e;
  }
};

/**
 * Abre el primer navegador que dibuje con la tarjeta gráfica. Si todos caen a software, usa el primero que abrió.
 * `abortado()` corta la búsqueda (render cancelado o colgado); `abierto(n)` registra cada navegador para cerrarlo.
 */
const abrirNavegador = async (abortado = () => false, abierto = () => undefined) => {
  let ultimo;
  let reserva = null;
  // Con NVIDIA en el PC, la integrada no basta (la 780M va varias veces más lenta): se sigue probando y, si ninguna
  // configuración da la NVIDIA, se usa la mejor que hubo (integrada antes que software) y se avisa.
  const quiereDedicada = pcConNvidia();
  const rango = {software: 0, integrada: 1, dedicada: 2};
  for (const o of opcionesNavegador()) {
    if (abortado()) break;
    let lanzado;
    try {
      lanzado = await lanzar(o);
      abierto(lanzado);
      const pag = await lanzado.nav.newPage({viewport: {width: 1280, height: 800}});
      const tarjeta = await leerTarjeta(pag);
      const clase = clasificarTarjeta(tarjeta);
      if (clase === 'sin-webgl') {
        // Ni WebGL2: no se usa nunca (ni como reserva). Suele ser la tarjeta ocupada por otro navegador o recién caída.
        console.log(`  [render] ${o.channel ?? 'navegador'} no da WebGL2 (${tarjeta}); pruebo otra configuración.`);
        ultimo = new Error(`el navegador no da WebGL2 (${tarjeta})`);
        await cerrarNavegador(lanzado);
        continue;
      }
      if (clase === 'dedicada' || (clase === 'integrada' && !quiereDedicada) || process.platform === 'linux') {
        if (reserva) await cerrarNavegador(reserva);
        return {...lanzado, pag, tarjeta, gpu: clase !== 'software', clase};
      }
      console.log(`  [render] ${o.channel ?? 'navegador'} ${o.args.includes('--use-angle=d3d11') ? '(ANGLE D3D11) ' : ''}dibuja con ${clase === 'software' ? 'SOFTWARE' : 'la integrada'} (${tarjeta}); pruebo otra configuración.`);
      if (!reserva || rango[clase] > rango[reserva.clase]) {
        if (reserva) await cerrarNavegador(reserva);
        reserva = {...lanzado, pag, tarjeta, gpu: clase !== 'software', clase};
      } else await cerrarNavegador(lanzado);
    } catch (e) {
      ultimo = e;
      if (lanzado) await cerrarNavegador(lanzado);
    }
  }
  if (reserva) return reserva;
  if (/WebGL2/.test(String(ultimo?.message))) throw new Error(`Ningún navegador da WebGL2 ahora mismo (${ultimo.message}): la tarjeta gráfica está ocupada o se acaba de caer.`);
  throw new Error(`No encontré Edge ni Chrome para renderizar en segundo plano (${String(ultimo?.message ?? ultimo ?? 'cancelado').split('\n')[0]}).`);
};

const publico = (t) => {
  // Sin el proyecto entero ni el control interno: la respuesta debe ser ligera.
  const {cancelar: _c, proyecto: _p, medida: _m, control: _k, duraciones: _d, ultimoLatido: _u, ultimoFotograma: _f, agotados: _a,
    tramos: _t, progresoTramos: _pt, intentosSimulados: _is, hechoInicio: _hi, interno: _in, encargoBruto: _eb, ...resto} = t;
  const enCola = t.fase === 'en cola';
  const segundos = enCola ? 0 : Math.round(((t.fin ?? Date.now()) - t.inicio) / 1000);
  const v = t.interno;
  if (v && !t.fin && !enCola) {
    // Por piezas: lo que queda con el ritmo REAL de los últimos 2 min (todas las páginas, también lo que se rehace) y los
    // fotogramas que de verdad faltan (no la barra, que nunca baja). Sin medida aún o sin fotogramas en 1 min: null
    // («calculando» / «sin avance»), nunca un «~0:00» que no se mueve (12-11, PC del usuario: 1398/1980 parado).
    const fpsMedido = v.ritmo.fps();
    const quieto = (v.ritmo.sinFotogramasS() ?? 0) > 60;
    const falta = Math.max(0, v.total - v.progreso.real);
    const restante = quieto ? null : falta ? v.ritmo.eta(falta, 5 + v.piezas().total * 0.5) : t.fase === 'cerrando' ? null : 0;
    return {...resto, segundos, restante, fps: fpsMedido == null ? null : +fpsMedido.toFixed(3), piezas: v.piezas(), paginas: v.paginas(),
      sinAvanceS: Math.round(v.sinAvanceS()), libreGB: +v.libreGB().toFixed(1), prevision: t.prevision ?? null, escalado: t.escalado ?? null,
      detalle: detalleDe(t, {fps: fpsMedido, restante, quieto, sinAvanceS: v.sinAvanceS()}),
      detalleEn: detalleDe(t, {fps: fpsMedido, restante, quieto, sinAvanceS: v.sinAvanceS(), en: true})};
  }
  // Lo que falta se estima con el ritmo real de fotogramas (sin contar la carga del mapa).
  // (inicioFotogramas se marca al terminar el primer fotograma: desde ahí van hecho − 1.)
  const desdeInicio = t.inicioFotogramas ? t.hecho - (t.hechoInicio ?? 1) : 0;
  const ritmo = t.inicioFotogramas && desdeInicio >= 2 ? (Date.now() - t.inicioFotogramas) / 1000 / desdeInicio : null;
  // Sin ritmo medido, la estimación previa menos lo transcurrido; si ya se pasó, null («calculando»), nunca 0.
  const previo = t.estimado ? t.estimado.segundos - Math.round((Date.now() - t.inicio) / 1000) : null;
  const restante = t.fin ? null : enCola ? t.estimado?.segundos ?? null
    : ritmo ? Math.round(ritmo * Math.max(0, t.total - t.hecho))
      : previo != null && previo > 0 ? previo : null;
  return {...resto, segundos, restante, detalle: detalleDe(t, {restante}), detalleEn: detalleDe(t, {restante, en: true})};
};

/** Una línea clara de lo que pasa (interfaz y consola), en el idioma del proyecto. */
const detalleDe = (t, {fps = null, restante = null, quieto = false, sinAvanceS = 0, en = false} = {}) => {
  const T = (es, ing) => (en ? ing : es);
  const F = (x) => (en ? String(+x.toFixed(2)) : String(+x.toFixed(2)).replace('.', ','));
  if (t.fase === 'en cola') return T('En cola: empieza cuando acabe el anterior', 'Queued: starts when the previous one ends');
  if (t.fase === 'preparando') return T('Abriendo el navegador y cargando el mapa', 'Opening the browser and loading the map');
  if (t.fase === 'cerrando') return T('Uniendo las piezas y guardando el vídeo', 'Joining the pieces and saving the video');
  if (t.fase === 'reintentando') return T(`Reintentando desde lo guardado: ${t.error ?? ''}`, `Retrying from what is saved: ${t.error ?? ''}`);
  if (t.fase === 'listo') return T(`Listo: ${t.ruta ?? ''}`, `Done: ${t.ruta ?? ''}`);
  if (t.fase === 'error') return T(`Falló: ${t.error ?? ''}`, `Failed: ${t.error ?? ''}`);
  if (t.fase === 'cancelado') return T('Cancelado', 'Cancelled');
  const partes = [];
  if (fps != null) partes.push(`${F(fps)} ${T('fotogramas/s', 'frames/s')}`);
  if (quieto) partes.push(T(`sin fotogramas nuevos desde hace ${duracionTexto(sinAvanceS)}`, `no new frames for ${duracionTexto(sinAvanceS)}`));
  else if (restante == null) partes.push(T('midiendo la velocidad', 'measuring the speed'));
  if (t.gpu === false && !/SIN TARJETA/.test(t.aviso ?? '')) partes.push(T('SIN tarjeta gráfica (muy lento)', 'NO graphics card (very slow)'));
  if (t.aviso && !en) partes.push(t.aviso); // los avisos del servidor van en español: en inglés no se mezclan
  return partes.join(' · ');
};

/** Datos del estado en texto (salidas/estado-render.txt y /api/render/estado-texto) de un trabajo. */
const datosEstado = (t) => {
  const q = publico(t);
  const queHacer = t.fase === 'error'
    ? (/memoria/i.test(t.error ?? '') ? 'cierra programas que gasten memoria (pestañas de Brave, juegos) y vuelve a lanzarlo: sigue desde las piezas guardadas.'
      : /tarjeta|software|swiftshader/i.test(t.error ?? '') ? 'revisa los controladores de la tarjeta gráfica (NVIDIA) y vuelve a lanzarlo.'
        : /internet|teselas|red/i.test(t.error ?? '') ? 'revisa la conexión a internet y vuelve a lanzarlo: sigue desde las piezas guardadas.'
          : 'vuelve a lanzarlo: sigue desde las piezas guardadas, no empieza de cero. Si falla igual, manda salidas/estado-render.txt y el registro del servidor.')
    : t.gpu === false ? 'el PC está dibujando SIN tarjeta gráfica: revisa los controladores de NVIDIA (el render irá muy lento).'
      : q.sinAvanceS >= 120 ? 'espera: si sigue sin avanzar, el vigilante cierra la página colgada y repite su pieza él solo.' : null;
  return {fase: t.fase, titulo: t.titulo, formato: t.formato, hecho: t.hecho, total: t.total, piezas: q.piezas, paginas: q.paginas,
    tarjeta: t.tarjeta, gpu: t.gpu, fps: q.fps ?? null, libreGB: q.libreGB ?? freemem() / 2 ** 30,
    transcurridoS: t.primerInicio ? Math.round(((t.fin ?? Date.now()) - t.primerInicio) / 1000) : q.segundos,
    restanteS: q.restante, sinAvanceS: q.sinAvanceS ?? null, limiteSinAvanceS: t.interno?.limiteSinAvanceS?.() ?? null,
    prevision: [t.prevision, t.escalado].filter(Boolean).join(' · ') || null, aviso: t.aviso, error: t.fase === 'error' ? t.error : t.ultimoError ?? null,
    ruta: t.ruta, queHacer, perfil: t.perfilAcum ? resumenPerfil(t.perfilAcum) : null};
};
let ultimoEstado = null;
/** Escribe salidas/estado-render.txt (texto plano, español claro). Nunca falla: el render sigue aunque no se pueda escribir. */
const escribirEstado = (t) => {
  try {
    ultimoEstado = textoEstado(datosEstado(t));
    mkdirSync(DIR_SALIDAS_LOCAL, {recursive: true});
    escribirAtomico(ARCHIVO_ESTADO, ultimoEstado);
  } catch {
    /* sin permiso de escritura: queda la API */
  }
};
/** El estado en texto del trabajo en marcha (o del último). */
export const estadoTexto = () => {
  const t = enMarcha ?? [...trabajos.values()].at(-1);
  return t ? textoEstado(datosEstado(t)) : ultimoEstado ?? 'ELECTRIC EYE · ESTADO DEL RENDER\nFase: SIN RENDERS\n';
};

/** Aviso del puente si D: falló y se guardó en la carpeta local (para decirlo junto al vídeo). */
const avisoDelPuente = async () => {
  try {
    const r = await fetch(`http://127.0.0.1:${PUERTO_PUENTE}/salud`, {signal: AbortSignal.timeout(3000)});
    return (await r.json()).aviso?.texto ?? null;
  } catch {
    return null;
  }
};

/**
 * Parámetros extra de /guardar para un trabajo con carpeta fija (lotes de escenarios):
 * "<salidas>/Escenarios/01 Título/Título · Horizontal.mp4".
 */
const destinoFijo = (t) => (t.carpeta ? {carpeta: t.carpeta, archivo: t.archivo} : null);

// ── Fotogramas sueltos en el navegador oculto (vista previa sin pestaña visible; servidor/vista-oculta.mjs) ──────────
// La pestaña del editor no dibuja si está oculta, minimizada, tapada o con la pantalla bloqueada (el navegador no le da
// requestAnimationFrame). Este navegador sí: lleva los mismos argumentos que el render (--disable-renderer-backgrounding,
// --disable-backgrounding-occluded-windows). Se reutiliza entre vistas seguidas y se cierra tras 3 min sin uso.
const FOTOS_INACTIVO_MS = 3 * 60000;
let fotosNav = null;
let fotosReloj = null;
let fotosCola = Promise.resolve();
const cerrarFotosNav = async () => {
  const n = fotosNav;
  fotosNav = null;
  if (n) await cerrarNavegador(n);
};
const paginaFotos = async () => {
  if (fotosNav && !fotosNav.pag.isClosed()) return fotosNav;
  await cerrarFotosNav();
  const abierto = await abrirNavegador();
  try {
    abierto.pag.on('console', (m) => {
      if (m.type() === 'error') console.log(`  [vista oculta] ${m.text().slice(0, 200)}`);
    });
    abierto.pag.on('crash', () => {
      if (fotosNav === abierto) fotosNav = null;
      void cerrarNavegador(abierto);
    });
    await abierto.pag.goto(urlRender(null), {waitUntil: 'load', timeout: 90000});
    await abierto.pag.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 60000});
  } catch (e) {
    await cerrarNavegador(abierto);
    throw e;
  }
  fotosNav = abierto;
  return abierto;
};
/**
 * Dibuja los segundos `tiempos` del proyecto con un solo mapa (render.html → window.eeFotos, el mismo motor que el vídeo)
 * y devuelve {fotos: [{t, url}], tarjeta, gpu}. Las peticiones van en fila (una vista a la vez, como en el editor).
 */
export const fotosOcultas = (proyecto, tiempos, anchoCss = 960, limiteMs = 600000, maxAncho = 1280) => {
  const trabajo = fotosCola.then(async () => {
    clearTimeout(fotosReloj);
    try {
      const n = await paginaFotos();
      const plazo = esperarMs(limiteMs).then(() => {
        throw new Error(`El navegador oculto no terminó la vista en ${Math.round(limiteMs / 60000)} min.`);
      });
      try {
        const r = await Promise.race([
          // Reducidos a maxAncho en la propia página: un 4K o un reel 2160×3840 en JPEG pesaría megas por fotograma.
          n.pag.evaluate(async ([p, a, ts, max]) => {
            const reducir = async (url) => {
              const img = new Image();
              img.src = url;
              await img.decode();
              const k = Math.min(1, max / img.width);
              if (k >= 1) return url;
              const c = document.createElement('canvas');
              c.width = Math.round(img.width * k);
              c.height = Math.round(img.height * k);
              c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
              return c.toDataURL('image/jpeg', 0.9);
            };
            const fotos = await window.eeFotos(p, a, ts, true);
            return Promise.all(fotos.map(async (f) => ({t: f.t, url: f.url ? await reducir(f.url) : null})));
          }, [proyecto, anchoCss, tiempos, maxAncho]),
          plazo,
        ]);
        return {fotos: (r ?? []).map(({t, url}) => ({t, url})), tarjeta: n.tarjeta, gpu: n.gpu};
      } catch (e) {
        await cerrarFotosNav(); // página colgada o caída: la siguiente vista abre una nueva
        throw e;
      }
    } finally {
      fotosReloj = setTimeout(() => void cerrarFotosNav(), FOTOS_INACTIVO_MS);
      fotosReloj.unref?.();
    }
  });
  fotosCola = trabajo.catch(() => undefined);
  return trabajo;
};

/** Motor real: navegador oculto con render.html. */
const motorNavegador = async (t, ctl) => {
  const abierto = await abrirNavegador(() => ctl.abortado, (lanzado) => {
    ctl.latido();
    ctl.alCerrar(() => cerrarNavegador(lanzado));
  });
  ctl.comprobar(); // cancelado mientras se abría el navegador
  const pag = abierto.pag;
  t.tarjeta = abierto.tarjeta;
  t.gpu = abierto.gpu;
  guardarSonda(abierto.gpu, abierto.tarjeta); // la siguiente estimación ya sabe qué tarjeta hay
  console.log(`  Render con: ${abierto.tarjeta}${abierto.gpu ? '' : ' (sin tarjeta gráfica: irá lento)'}`);
  // Con la tarjeta ya conocida, la estimación se rehace (sin tarjeta, la cifra de antes no vale).
  if (t.estimado?.gpu !== abierto.gpu) t.estimado = estimarRender(t.proyecto, {gpu: abierto.gpu, borrador: Boolean(t.borrador)});
  pag.on('console', (m) => {
    if (m.type() === 'error') console.log(`  [render] ${m.text().slice(0, 200)}`);
  });
  pag.on('crash', () => ctl.abortar(new Error('La página del render se cerró de golpe (falta de memoria o de la tarjeta gráfica).')));
  await pag.exposeFunction('eeProgreso', (hecho, total, fase) => ctl.progreso(hecho, total, fase));
  await pag.exposeFunction('eeTeselasAgotadas', () => (t.agotadoAhora = true));
  // La página sube el vídeo al puente (/guardar) como siempre. Aquí se le añade, en los lotes, la carpeta y el nombre
  // fijos, y se dirige al puerto del puente en uso (EE_PUERTO; la página lo tiene fijo en 5175).
  const fijo = destinoFijo(t);
  // /revision (hojas de contacto e informe) va al mismo puerto: sin esto, con otro puerto, la carpeta «Revisión» no se creaba.
  await pag.route((u) => u.pathname === '/revision' && u.hostname === '127.0.0.1', (ruta) => {
    const u = new URL(ruta.request().url());
    u.port = String(PUERTO_PUENTE);
    return ruta.continue({url: u.toString()});
  });
  await pag.route((u) => u.pathname === '/guardar' && u.hostname === '127.0.0.1', (ruta) => {
    const u = new URL(ruta.request().url());
    u.port = String(PUERTO_PUENTE);
    if (t.borrador) u.searchParams.set('tipo', 'borrador'); // «Título · borrador N.mp4» (puente.mjs, nombreEnTrabajo)
    if (fijo) {
      u.searchParams.delete('trabajo');
      u.searchParams.set('carpeta', fijo.carpeta);
      u.searchParams.set('archivo', fijo.archivo);
    }
    return ruta.continue({url: u.toString()});
  });
  ctl.latido();
  await pag.goto(urlRender(t), {waitUntil: 'load', timeout: 90000});
  ctl.latido();
  await pag.waitForFunction(() => typeof window.eeRender === 'function', null, {timeout: 60000});
  ctl.comprobar(); // cancelado mientras cargaba la página
  // Desde aquí se cancela con suavidad: la página para en el siguiente fotograma y cierra el archivo.
  t.cancelar = async () => pag.evaluate(() => (window.eeCancelar = true)).catch(() => undefined);
  t.proyecto = ajustesDePrueba(t.proyecto);
  t.medida = {ancho: t.proyecto.ancho, alto: t.proyecto.alto, fps: t.proyecto.fps, vistas: vistasPorFotograma(t.proyecto)};
  ctl.comprobar();
  return await pag.evaluate(([p, ancho, vista, nombre]) => window.eeRender(p, ancho, vista, nombre),
    [t.proyecto, t.anchoCss, t.vista, t.nombre]);
};

/** Motor simulado (solo pruebas, EE_RENDER_SIMULADO): mismos pasos y tiempos cortos, sin navegador. */
const motorSimulado = async (t, ctl) => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const preparar = Number(process.env.EE_RENDER_SIMULADO_PREPARAR ?? 800);
  for (let ms = 0; ms < preparar; ms += 50) {
    await esperar(50);
    ctl.comprobar();
  }
  t.tarjeta = 'simulada';
  t.gpu = true;
  ctl.progreso(0, 1, 'Cargando mapa');
  // "[colgar]" en el nombre simula una página colgada (para probar el vigilante).
  if (String(t.proyecto?.nombre).includes('[colgar]')) await new Promise(() => undefined);
  // "[fallar-teselas]" simula un corte de red al cargar las teselas en el primer intento (para probar el reintento).
  if (String(t.proyecto?.nombre).includes('[fallar-teselas]') && !(t.reintentos > 0)) throw new Error('No se pudieron cargar las teselas (corte de red simulado)');
  t.cancelar = async () => void (t.cancelSuave = true);
  t.medida = {ancho: t.proyecto.ancho, alto: t.proyecto.alto, fps: t.proyecto.fps, vistas: vistasPorFotograma(t.proyecto)};
  const total = Math.max(1, Math.round(t.proyecto.duracion * t.proyecto.fps));
  for (let i = 0; i < total; i++) {
    if (t.cancelSuave) throw new Error('Exportación cancelada');
    await esperar(SIMULADO);
    ctl.comprobar();
    ctl.progreso(i + 1, total, 'Renderizando');
  }
  ctl.progreso(total, total, 'Cerrando archivo');
  // Sube un archivo pequeño al puente igual que la página (así se prueba la carpeta y el respaldo de D:).
  const q = new URLSearchParams({nombre: `${t.nombre}.webm`});
  const fijo = destinoFijo(t);
  if (fijo) {
    q.set('carpeta', fijo.carpeta);
    q.set('archivo', fijo.archivo);
  }
  const r = await fetch(`http://127.0.0.1:${PUERTO_PUENTE}/guardar?${q}`, {method: 'POST', body: Buffer.from('vídeo simulado')});
  if (!r.ok) throw new Error(`El servidor local no pudo guardar (${r.status})`);
  return {ruta: (await r.json()).ruta, codec: 'simulado', mb: 0, calidad: null, codificador: 'simulado'};
};

// ── Render en paralelo por piezas (servidor/tramos.mjs, servidor/render-fiable.mjs) ─────────────────────────────────
// N páginas, cada una en su navegador (su propio proceso de GPU: una página que se cuelga o se queda sin memoria no tumba
// a las demás), dibujan a la vez piezas contiguas del vídeo. Cada página sigue de una pieza a la siguiente sin
// recalentar; la que acaba antes roba piezas del final de la que más tiene y, si ya no queda nada que robar, DUPLICA la
// pieza de una página mucho más lenta (gana la primera que termina). Si una página falla, se cae o se cuelga, se cierra
// SU navegador (su proceso) y se repite SOLO su pieza; la llamada en curso se corta en el acto (nunca una espera
// infinita, aunque el navegador no conteste al cierre). Las piezas terminadas se guardan en disco (AlmacenPiezas): si
// se reinicia el trabajo o el servidor, sigue donde iba. Sin fotogramas nuevos en ninguna página en SIN_AVANCE, el
// trabajo se corta con el motivo (y se reintenta desde lo guardado). El progreso es la suma de todas y nunca baja; lo que
// queda se mide con el ritmo real de los últimos 2 min y los fotogramas que de verdad faltan.
/** Veces que se repite una misma pieza antes de dar el render por fallido. */
const REINTENTOS_PIEZA = 3;
const coma2 = (x) => x.toFixed(2).replace('.', ',');
/**
 * Resumen del perfil: los pasos principales en ms por fotograma grabado y su parte del total (fotogramaTotal). Los pasos
 * son los de src/perfil.ts: esperarListo (teselas y datos), gpu.mapa (dibujo del mapa), componerMapa / cm.* (lente,
 * película, profundidad), pintarOverlay, analisisCalidad (lectura de píxeles), hojas, codificar, ae.* (elementos).
 */
export const resumenPerfil = (acum) => {
  // Por llamada (los fotogramas de calentamiento de cada pieza también dibujan el mapa: dividir por los grabados inflaba).
  const media = (k) => (acum.pasos[k]?.n ? acum.pasos[k].ms / acum.pasos[k].n : null);
  const total = media('fotogramaTotal');
  const claves = ['esperarListo', 'gpu.mapa', 'aplicarElementos', 'componerMapa', 'gpu.componerMapa', 'pintarOverlay', 'gpu.overlay',
    'analisisCalidad', 'hojas', 'codificar'];
  const partes = claves.filter((k) => media(k) != null).map((k) => `${k} ${Math.round(media(k))} ms${total ? ` (${Math.round((100 * media(k)) / total)} %)` : ''}`);
  return `${total == null ? '?' : Math.round(total)} ms por fotograma (${acum.fotogramas} grabados) · ${partes.join(' · ')}`;
};
/** Sin ningún fotograma nuevo en todo el trabajo en este tiempo, se corta (EE_RENDER_SIN_AVANCE_S lo fija). */
const sinAvanceMs = (t) => (Number(process.env.EE_RENDER_SIN_AVANCE_S) || (t.gpu === false ? 30 * 60 : 10 * 60)) * 1000;
/** Segundos de cada medida del banco (ritmo antes y después de abrir una página más). */
const BANCO_S = Number(process.env.EE_RENDER_BANCO_S) || 25;
/** Presupuesto de tiempo: por encima se avisa ANTES (en cuanto el banco lo mide). */
const PRESUPUESTO_S = Number(process.env.EE_RENDER_PRESUPUESTO_MIN || 30) * 60;
/** Carpeta de las piezas guardadas y del estado en texto (EE_SALIDAS_LOCAL en las pruebas). */
const RAIZ_REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR_SALIDAS_LOCAL = process.env.EE_SALIDAS_LOCAL ? resolve(process.env.EE_SALIDAS_LOCAL) : join(RAIZ_REPO, 'salidas');
const BASE_PIEZAS = process.env.EE_RENDER_PIEZAS_DIR ? resolve(process.env.EE_RENDER_PIEZAS_DIR) : join(DIR_SALIDAS_LOCAL, 'piezas-render');
export const ARCHIVO_ESTADO = join(DIR_SALIDAS_LOCAL, 'estado-render.txt');
/** Con el render simulado (pruebas) solo se escribe en disco si la prueba da su carpeta. */
const PERSISTIR = !SIMULADO || Boolean(process.env.EE_SALIDAS_LOCAL || process.env.EE_RENDER_PIEZAS_DIR);
/** Versión de la página del render: piezas de otra versión no se mezclan (dist/version.json o el HTML compilado). */
let versionCache = null;
const versionPagina = () => versionCache ??= (() => {
  for (const f of ['version.json', 'render.html']) {
    try {
      return createHash('sha1').update(readFileSync(join(RAIZ_REPO, 'dist', f))).digest('hex').slice(0, 12);
    } catch {
      /* siguiente */
    }
  }
  return 'dev';
})();
/** Clave del trabajo: lo que cambia la imagen o el destino (mismo encargo = mismas piezas en disco). */
const claveDe = (t) => claveTrabajo({proyecto: t.proyecto, anchoCss: t.anchoCss, vista: t.vista ?? null, borrador: Boolean(t.borrador),
  carpeta: t.carpeta ?? null, archivo: t.archivo ?? null, ajustes: ajustes.toString(), fps: process.env.EE_RENDER_FPS ?? null,
  ancho: process.env.EE_RENDER_ANCHO ?? null, version: versionPagina(), simulado: SIMULADO || null});

/** Una página de render que dibuja piezas (navegador real). `recibir(k, tipo, nombre, buffer)` guarda lo que envía. */
const abrirTrabajadorNavegador = async (t, ctl, w, {recibir, alProgreso, alLatido, alFallo}) => {
  let lanzado = null;
  const abierto = await abrirNavegador(() => ctl.abortado, (l) => {
    lanzado = l;
    alLatido();
    ctl.alCerrar(() => cerrarNavegador(l));
  });
  const pid = (lanzado ?? abierto).servidor?.process?.()?.pid ?? null;
  const pag = abierto.pag;
  pag.on('console', (m) => {
    if (m.type() === 'error') console.log(`  [render ${w + 1}] ${m.text().slice(0, 200)}`);
  });
  pag.on('crash', () => alFallo(new Error('la página del render se cayó (falta de memoria o de la tarjeta gráfica)')));
  (lanzado ?? abierto).nav?.on?.('disconnected', () => alFallo(new Error('el navegador de la página se cerró')));
  await pag.exposeFunction('eeProgresoPieza', (k, h) => alProgreso(k, h));
  // Descargas que llegan (src/cola-red.ts, como mucho cada 2 s): la página que abre una pieza bajando cientos de teselas
  // sin dar fotogramas está viva; el vigilante solo corta la que no avanza NI descarga.
  await pag.exposeFunction('eeLatidoRed', () => alLatido());
  // Contexto WebGL perdido (src/render.ts lo avisa desde cualquier lienzo: mapa, Tierra 3D, composición): esa página ya no
  // dibuja bien (programas sin validar, «Shader Error 1282»), así que se cierra YA y su pieza se repite en otro navegador.
  await pag.exposeFunction('eeContextoPerdido', (quien) => alFallo(new Error(`la página perdió el contexto WebGL (${String(quien ?? 'lienzo').slice(0, 40)}): memoria de la tarjeta gráfica`)));
  await pag.exposeFunction('eeTeselasAgotadas', () => (t.agotadoAhora = true));
  // Lo que envía la página (vídeo de la pieza, hojas y fotogramas de revisión) se queda aquí: nunca sale a la red.
  await pag.route((u) => u.pathname === '/__ee-pieza', async (ruta) => {
    const u = new URL(ruta.request().url());
    try {
      recibir(Number(u.searchParams.get('k')), u.searchParams.get('tipo'), u.searchParams.get('nombre') ?? '', ruta.request().postDataBuffer() ?? Buffer.alloc(0));
      await ruta.fulfill({status: 200, contentType: 'application/json', body: '{"ok":true}'});
    } catch (e) {
      await ruta.fulfill({status: 500, body: String(e?.message ?? e)});
    }
  });
  alLatido();
  // Perfil (encargo con perfil: true o EE_RENDER_PERFIL=1): solo la página 1 mide el coste de cada paso (sus puntos de
  // sincronía con la GPU la frenan algo; las demás van como siempre). Sale en el registro y en informe.json.
  const perfil = w === 0 && (Boolean(t.perfil) || process.env.EE_RENDER_PERFIL === '1');
  await pag.goto(urlRender(t, {perfil}), {waitUntil: 'load', timeout: 90000});
  alLatido();
  await pag.waitForFunction(() => typeof window.eeRender === 'function', null, {timeout: 60000});
  // Un dist/ compilado antes del render por piezas no las sabe hacer: se avisa para usar el motor de una página.
  if (!(await pag.evaluate(() => typeof window.eeAbrirPiezas === 'function'))) {
    await cerrarNavegador(lanzado ?? abierto);
    throw Object.assign(new Error('La página del render no sabe hacer piezas (dist/ sin recompilar)'), {sinPiezas: true});
  }
  // Siempre el codificador de la CPU (codificadorRender): mismo códec y configuración en todas las piezas y en todos los
  // ordenadores. EE_RENDER_CODIFICADOR=auto|software lo fija.
  const cod = codificadorRender();
  const info = await pag.evaluate(([p, ancho, vista, c]) => window.eeAbrirPiezas(p, ancho, vista, c), [t.proyecto, t.anchoCss, t.vista, cod]);
  alLatido();
  return {tarjeta: abierto.tarjeta, gpu: abierto.gpu, clase: abierto.clase, codificador: info.codificador, pid,
    // eeCancelar se limpia en cada pieza: cancelar el duplicado perdedor no debe cancelar las piezas siguientes.
    pieza: async (k, desde, hasta) => {
      const r = await pag.evaluate(([k1, d, h]) => { window.eeCancelar = false; return window.eePieza(k1, d, h); }, [k, desde, hasta]);
      if (perfil) r.perfil = await pag.evaluate(() => window.eePerfil?.() ?? null).catch(() => null);
      return r;
    },
    cancelar: () => pag.evaluate(() => (window.eeCancelar = true)).catch(() => undefined),
    cerrar: () => cerrarNavegador(lanzado ?? abierto)};
};

/**
 * Página simulada (EE_RENDER_SIMULADO con EE_RENDER_TRAMOS ≥ 1; scripts/prueba-render-tramos.mjs y
 * scripts/prueba-render-fiable.mjs): mismos pasos y reintentos sin navegador. Marcas en el nombre del proyecto (todas en
 * el primer intento de la pieza 1, a mitad): «[fallar-pieza]» falla; «[colgar-pieza]» se cuelga hasta que se cierra;
 * «[colgar-duro]» se cuelga y NO contesta al cierre (navegador que no muere); «[caer-pieza]» la página se cae (crash) y la
 * llamada nunca vuelve; «[lenta-pieza]» va 40 veces más lenta (con latido); «[parar-todo]» ninguna página vuelve a dar
 * fotogramas (pero siguen vivas); «[gpu-saturada]» cada fotograma tarda tanto más cuantas más páginas hay abiertas;
 * «[coste]» cada fotograma tarda lo que pesa (pesosFotogramas: la órbita, 1/4); «[contexto-perdido]» la página pierde el
 * contexto WebGL y, desde entonces, un navegador que se abra con otra página viva no da WebGL2 (la tarjeta, llena).
 * La tarjeta simulada lleva el nombre del proyecto: lo que aprende una prueba (MemoriaPaginas) no cambia las demás.
 */
let simuladasAbiertas = 0, tarjetaLlenaSimulada = false;
const abrirTrabajadorSimulado = async (t, ctl, w, {alProgreso, alLatido, alFallo, recibir}) => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  await esperar(Number(process.env.EE_RENDER_SIMULADO_PREPARAR ?? 300));
  alLatido();
  const nombre = String(t.proyecto?.nombre);
  if (nombre.includes('[contexto-perdido]') && tarjetaLlenaSimulada && simuladasAbiertas > 0) {
    throw new Error('page.evaluate: GPUInitializationError: WebGL2 is required to display this map (simulado: la tarjeta sigue llena)');
  }
  let cerrado = false, cancelado = false;
  simuladasAbiertas++;
  const intentos = (t.intentosSimulados ??= new Map());
  const fpsSim = t.proyecto?.fps ?? 30;
  const pesosSim = nombre.includes('[coste]') ? pesosFotogramas(t.proyecto, Math.round(t.proyecto.duracion * fpsSim), fpsSim) : null;
  return {tarjeta: `simulada ${nombre}`, gpu: true, codificador: 'simulado', pid: null,
    pieza: async (k, desde, hasta) => {
      cancelado = false;
      const n = (intentos.get(k) ?? 0) + 1;
      intentos.set(k, n);
      t.piezasEmpezadas = (t.piezasEmpezadas ?? 0) + 1;
      // Para las pruebas: cuántas páginas dibujan a la vez al empezar cada pieza (prueba-render-fiable.mjs lo lee).
      console.log(`  [sim] ${Date.now()} página ${w + 1} empieza la pieza ${k} con ${simuladasAbiertas} página(s) abiertas`);
      for (let i = desde; i < hasta; i++) {
        if (cerrado) throw new Error('Navegador cerrado');
        if (cancelado) throw new Error('Exportación cancelada');
        if (nombre.includes('[parar-todo]') && i >= desde + 2) {
          for (;;) { await esperar(100); alProgreso(k, i - desde); if (cerrado) throw new Error('Navegador cerrado'); if (cancelado) throw new Error('Exportación cancelada'); }
        }
        if (k === 1 && n === 1 && i === Math.floor((desde + hasta) / 2)) {
          if (nombre.includes('[fallar-pieza]')) throw new Error('Pieza fallida (simulado)');
          if (nombre.includes('[colgar-pieza]')) await new Promise((ok) => { const r = setInterval(() => cerrado && (clearInterval(r), ok()), 50); });
          if (nombre.includes('[colgar-duro]')) await new Promise(() => undefined);
          if (nombre.includes('[caer-pieza]')) {
            alFallo(new Error('la página del render se cayó (simulado)'));
            await new Promise(() => undefined);
          }
          if (cerrado) throw new Error('Navegador cerrado');
        }
        // Con dos páginas dibujando, la primera que pasa por la mitad de una pieza pierde el contexto (una vez por trabajo).
        if (nombre.includes('[contexto-perdido]') && !t.perdidaSimulada && simuladasAbiertas >= 2 && i === Math.floor((desde + hasta) / 2)) {
          t.perdidaSimulada = tarjetaLlenaSimulada = true;
          console.log(`  [sim] ${Date.now()} contexto perdido en la página ${w + 1}`);
          alFallo(new Error('la página perdió el contexto WebGL (simulado): memoria de la tarjeta gráfica'));
          await new Promise(() => undefined);
        }
        const lenta = nombre.includes('[lenta-pieza]') && k === 1 && n === 1 ? 40 : 1;
        const saturada = nombre.includes('[gpu-saturada]') ? Math.max(1, simuladasAbiertas) : 1;
        await esperar(SIMULADO * lenta * saturada * (pesosSim?.[i] ?? 1));
        if (cerrado) throw new Error('Navegador cerrado');
        alProgreso(k, i - desde + 1);
      }
      recibir(k, 'video', 'pieza.mp4', Buffer.from(`vídeo simulado ${k}`));
      return {codec: 'simulado', codificador: 'simulado', tarjeta: 'simulada', extension: 'mp4', calentados: 0,
        calidad: {cambios: [], hervores: [], reflejos: [], tapadas: [], bajoPanel: []}, hojas: {porHoja: 60, columnas: 10, fps: 30, imagenes: 0, fotogramas: 0}};
    },
    cancelar: async () => void (cancelado = true),
    cerrar: async () => { if (!cerrado) simuladasAbiertas--; cerrado = true; }};
};

/** Sube un archivo al puente como lo haría la página (subirArchivo / subirRevision de src/puente.ts). */
const subirAlPuente = async (ruta, q, cuerpo) => {
  const r = await fetch(`http://127.0.0.1:${PUERTO_PUENTE}${ruta}?${new URLSearchParams(q)}`, {method: 'POST', body: cuerpo});
  if (!r.ok) throw new Error(`El servidor local no pudo guardar (${r.status})`);
  return r.json();
};

const motorTramos = async (t, ctl, nPedido) => {
  t.proyecto = ajustesDePrueba(t.proyecto);
  const p = t.proyecto;
  const fps = p.fps ?? 30;
  const total = Math.max(1, Math.round(p.duracion * fps));
  t.medida = {ancho: p.ancho, alto: p.alto, fps, vistas: vistasPorFotograma(p)};
  t.total = total;
  const almacen = new AlmacenPiezas(BASE_PIEZAS, t.clave ??= claveDe(t));
  // Lo hecho en un intento anterior se conserva: en memoria (t.tramos viaja en el reintento) y en disco (reinicio del
  // servidor o encargo repetido): solo faltan las demás piezas, con el MISMO reparto que entonces.
  if (!t.tramos) {
    const guardado = almacen.leer();
    const n0 = nPedido ?? tramosAutomaticos({total, fps, gpu: tarjetaConocida()?.gpu});
    const casa = guardado?.piezas?.length && guardado.total === total && guardado.piezas.at(-1).hasta === total;
    const reparto = casa ? guardado.piezas : repartirPiezas(total, fps, segundosPieza(total, fps, n0));
    const piezas = reparto.map(({k, desde, hasta}) => ({k, desde, hasta, intentos: 0, archivo: null, resultado: null, hojas: new Map()}));
    t.tramos = {n: n0, piezas, hojas: new Map(), fotogramas: new Map(), reanudadas: 0, duplicadas: 0,
      // Páginas que caben (una caída de la tarjeta o un banco sin ganancia lo bajan): viaja en el reintento y en el disco.
      maxPaginas: casa && guardado.maxPaginas >= 1 ? guardado.maxPaginas : null};
  }
  const tr = t.tramos;
  // Lo aprendido en renders anteriores en ESTA tarjeta (salidas/paginas-tarjeta.json): con 2 páginas se cayó o no sumaba.
  const memoriaPaginas = PERSISTIR ? new MemoriaPaginas(join(DIR_SALIDAS_LOCAL, 'paginas-tarjeta.json')) : null;
  const maxPaginas = () => Math.min(tr.maxPaginas ?? Infinity, (t.gpu !== false && memoriaPaginas?.de(t.tarjeta)?.max) || Infinity);
  if (PERSISTIR) try {
    almacen.guardar({id: t.id, total, fps, piezas: tr.piezas.map(({k, desde, hasta}) => ({k, desde, hasta})), estado: 'en marcha',
      creado: t.encargado ? new Date(t.encargado).toISOString() : new Date().toISOString(), encargo: encargoDe(t)});
  } catch (e) {
    console.log(`  [render] No puedo guardar las piezas en disco (${e?.message ?? e}): si se corta, empezará de cero.`);
  }
  const progreso = t.progresoTramos ??= new ProgresoTramos(total);
  // La barra sigue donde estaba antes del reinicio (nunca vuelve atrás); lo que queda se mide con lo hecho de verdad.
  if (PERSISTIR) progreso.mostrado = Math.max(progreso.mostrado, Math.min(total, almacen.leerProgreso()));
  for (const [k, d] of almacen.terminadas()) {
    const pz = tr.piezas[k];
    if (!pz || pz.resultado) continue;
    Object.assign(pz, {resultado: d.resultado, archivo: d.archivo, hojas: d.hojas, reanudada: true});
    tr.reanudadas++;
  }
  for (const pz of tr.piezas) if (pz.resultado) progreso.terminar(pz.k, pz.hasta - pz.desde);
  t.hecho = Math.max(t.hecho ?? 0, progreso.mostrado);
  if (tr.reanudadas) console.log(`  [render] Sigo donde iba: ${tr.reanudadas} de ${tr.piezas.length} piezas ya estaban hechas en disco (${progreso.real}/${total} fotogramas).`);
  const pendientes = tr.piezas.filter((pz) => !pz.resultado);
  // Reparto por coste estimado (los fotogramas con el mapa tapado por la vista espacial cuestan ~1/3): cada página acaba
  // a la vez y casi no hace falta robar piezas (cada robo recalienta 1 s).
  const pesos = pesosFotogramas(p, total, fps);
  const colas = repartirTrabajadores(pendientes.length ? pendientes : [], tr.n, pesos);
  t.tramosActivos = colas.length;
  const ritmo = new RitmoRender({minS: Math.min(20, BANCO_S)});
  // [instante, coste] de cada fotograma dibujado (banco: COSTE por segundo antes y después de abrir una página; los
  // fotogramas de la órbita pesan ~1/4 de los del mapa y contarlos como iguales daba por buena una página que estorbaba).
  const marcas = [];
  const ritmoUltimos = (s) => ritmoCoste(marcas, s);
  let ultimoAvance = Date.now(), maxReal = progreso.real;
  const avisar = () => {
    if (progreso.real > maxReal) { maxReal = progreso.real; ultimoAvance = Date.now(); }
    ctl.progreso(progreso.mostrado, total, 'Renderizando');
  };
  console.log(`  Render en paralelo: ${colas.length} página(s) · ${tr.piezas.length} piezas (${pendientes.length} por hacer) de ${total} fotogramas`);
  const trabajadores = [];
  // Memoria (12-11, PC del usuario: 6 páginas con el mapa a 4K + Brave agotaron los 31 GB y el sistema mató el render):
  // cada página nueva se abre solo con memoria libre de sobra y de una en una; si la memoria baja durante el render, la
  // última página se retira y sus piezas pasan a las demás (nunca se tumba el PC). EE_LIBRE_GB fija la lectura (pruebas).
  const nombreP = String(p.nombre ?? '');
  const memoriaBaja = SIMULADO && nombreP.includes('[memoria-baja]'); // prueba: 3 GB libres simulados
  // Prueba: 1 GB libre durante 2,5 s poco después de que haya dos páginas dibujando.
  const memoriaCritica = SIMULADO && nombreP.includes('[memoria-critica]');
  let criticaDesde = null;
  const libreGB = () => {
    if (memoriaBaja) return 3;
    if (memoriaCritica) {
      if (criticaDesde == null && trabajadores.filter((x) => x.hechos > 0 && x.pieza).length >= 2) criticaDesde = Date.now() + 200;
      if (criticaDesde != null && Date.now() >= criticaDesde && Date.now() < criticaDesde + 2500) return 1;
    }
    return process.env.EE_LIBRE_GB ? Number(process.env.EE_LIBRE_GB) : freemem() / 2 ** 30;
  };
  const MEM_ABRIR = Number(process.env.EE_RENDER_MEM_ABRIR_GB ?? 5), MEM_RETIRAR = Number(process.env.EE_RENDER_MEM_RETIRAR_GB ?? 2.5);
  const MEM_CRITICA = Number(process.env.EE_RENDER_MEM_CRITICA_GB ?? 1.2);
  const vivos = new Set();
  let parado = false; // el banco o la memoria dicen que no se abran más páginas
  /**
   * La tarjeta gráfica no da para varias páginas (una se cayó o perdió el contexto WebGL con otra abierta; 22-11, RTX 4050
   * de 6 GB con el relevo mapa → órbita en una y la órbita en otra): desde ya, una sola página (no se abren más; la que
   * falló se retira si queda otra viva y, si era la única, se repite en un navegador NUEVO). Se guarda en el trabajo (el
   * reintento y el relanzado del PC siguen con una) y, si había más de una abierta, en la memoria de la tarjeta.
   */
  const limitarAUnaPagina = (motivo, w) => {
    const otras = [...vivos].filter((v) => v !== w);
    const conOtras = otras.length > 0;
    parado = true;
    // Si quedan dos o más vivas, solo sigue la primera: las demás se retiran ya (su pieza vuelve a la cola sin contar fallo).
    for (const o of trabajadores) {
      if (o.w === w || o.w === otras[0] || !vivos.has(o.w) || o.estado === 'cerrada') continue;
      const m = 'la tarjeta gráfica no da para varias páginas';
      if (o.pieza) { o.retirarse = m; o.romper(new Error(m)); } else o.retirar = m;
    }
    if ((tr.maxPaginas ?? Infinity) > 1) {
      tr.maxPaginas = 1;
      console.log(`  [render] la tarjeta gráfica no aguanta varias páginas (${motivo}): sigo con UNA`);
      t.escalado = `1 página: con más, la tarjeta gráfica falló (${motivo})`;
      if (PERSISTIR) try { almacen.guardar({maxPaginas: 1}); } catch { /* sin disco: vale en memoria */ }
    }
    if (conOtras) memoriaPaginas?.anotar(t.tarjeta, 1, `con 2 páginas: ${motivo}`);
  };
  const retirar = (w, motivo) => {
    vivos.delete(w);
    const otras = [...vivos].filter((v) => v !== w);
    if (!otras.length) { vivos.add(w); return false; }
    const destino = otras.reduce((a, b) => (colas[a].length <= colas[b].length ? a : b));
    colas[destino].push(...colas[w].splice(0));
    t.tramosActivos = vivos.size;
    console.log(`  [render ${w + 1}] me retiro (${motivo}; ${libreGB().toFixed(1)} GB libres): mis piezas pasan a la página ${destino + 1}`);
    return true;
  };
  /** Lo que envía la página w: cada intento escribe con su sufijo (dos páginas con la misma pieza no se pisan). */
  const recibir = (w, k, tipo, nombre, buf) => {
    const pz = tr.piezas[k];
    if (!pz) throw new Error(`Pieza ${k} desconocida`);
    const tw = trabajadores.find((x) => x.w === w);
    tw?.latir();
    if (tipo === 'video') {
      if (PERSISTIR) {
        mkdirSync(almacen.dir, {recursive: true});
        const f = almacen.rutaIntento(k, w, /\.webm$/.test(nombre) ? 'webm' : 'mp4');
        writeFileSync(f, buf);
        if (tw) tw.archivoIntento = f;
      }
    } else if (tipo === 'hoja' && PERSISTIR) {
      mkdirSync(almacen.dir, {recursive: true});
      writeFileSync(almacen.rutaHojaIntento(k, w, nombre), buf);
    } else if (tipo === 'fotograma' && PERSISTIR) {
      const limpio = nombre.replace(/[^\w.\- ]+/g, '_');
      writeFileSync(almacen.rutaFotograma(limpio), buf);
    }
  };
  const abrir = SIMULADO ? abrirTrabajadorSimulado : abrirTrabajadorNavegador;
  const msFotograma = (tw) => mediana(tw.duraciones) ?? mediana(trabajadores.flatMap((x) => x.duraciones));
  /** Roba la última pieza sin empezar de la cola que más fotogramas tiene por hacer. */
  const robar = () => {
    let mejor = null, max = 0;
    for (const [i, c] of colas.entries()) {
      const resto = c.reduce((s, x) => s + pesoPieza(x, pesos), 0);
      // Una cola sin página viva (no se abrió por memoria o se retiró) se roba entera; la de una página viva, menos la última.
      if ((c.length > 1 || (c.length && !vivos.has(i))) && resto > max) { max = resto; mejor = c; }
    }
    return mejor?.pop() ?? null;
  };
  /**
   * Sin nada que robar: duplica la pieza en curso de otra página si a esa le falta mucho más de lo que tardaría esta en
   * hacerla entera (con su calentamiento). Arregla la cola larga del final (12-11: 1398/1980 parado con «~0:00»).
   */
  const duplicar = (tw) => {
    const mio = msFotograma(tw);
    if (!mio) return null;
    let mejor = null, ventaja = 0;
    for (const otro of trabajadores) {
      const pz = otro.pieza;
      if (otro === tw || !pz || pz.resultado || pz.duplicada) continue;
      const falta = pz.hasta - pz.desde - (otro.hechos ?? 0);
      // Su ritmo en ESTA pieza (los últimos fotogramas): la mediana de toda la página escondía una pieza que se volvió lenta.
      const suyo = otro.hechos >= 2 ? mediana(otro.duraciones.slice(-Math.min(5, otro.hechos - 1))) : null;
      const sinAvanzarS = (Date.now() - (otro.ultimo || otro.inicioPieza || Date.now())) / 1000;
      const suEta = suyo ? falta * suyo + Math.max(0, sinAvanzarS * 1000 - 4 * suyo) : sinAvanzarS > 30 ? Infinity : 0;
      const miEta = (pz.hasta - pz.desde + fps) * mio + 10000;
      if (suEta > 1.5 * miEta && suEta - miEta > ventaja) { ventaja = suEta - miEta; mejor = pz; }
    }
    if (mejor) {
      mejor.duplicada = true;
      tr.duplicadas++;
      console.log(`  [render ${tw.w + 1}] duplico la pieza ${mejor.k} (${(mejor.desde / fps).toFixed(0)}–${(mejor.hasta / fps).toFixed(0)} s): la página que la tiene va mucho más lenta`);
    }
    return mejor;
  };
  const limitePagina = (tw) => {
    if (SIN_PROGRESO_S) return SIN_PROGRESO_S * 1000;
    // Abriendo (navegador, página y mapa a 4K con sus teselas) hay pocos latidos: más margen que dibujando.
    const base = t.gpu === false ? 15 * 60 * 1000 : tw.estado === 'abriendo' ? 300 * 1000 : 120 * 1000;
    const m = mediana(tw.duraciones);
    return Math.max(base, m ? 4 * m : 0);
  };
  let fatal = null;
  const trabajador = async (w, cola) => {
    const tw = {w, latido: Date.now(), duraciones: [], ultimo: 0, sesion: null, pieza: null, fallo: null, hechos: 0, pid: null, estado: 'abriendo'};
    trabajadores.push(tw);
    tw.latir = () => { tw.latido = Date.now(); ctl.latido(); };
    const cerrarSesion = async () => {
      const s = tw.sesion;
      tw.sesion = null;
      if (s) await Promise.race([s.cerrar().catch(() => undefined), esperarMs(20000)]);
    };
    tw.romper = (e) => {
      // Página colgada, caída o retirada: se cierra SU navegador (su proceso) y la llamada en curso se corta YA (aunque
      // el navegador no conteste al cierre); la pieza se repite (o la hace otra página).
      if (tw.fallo) return;
      tw.fallo = e;
      if (tw.sesion?.pid) console.log(`  [render ${w + 1}] cierro su navegador (PID ${tw.sesion.pid}): ${e?.message ?? e}`);
      tw.alRomper?.(e);
      void cerrarSesion();
    };
    vivos.add(w);
    try {
      for (;;) {
        ctl.comprobar();
        if (fatal || tr.piezas.every((x) => x.resultado)) break;
        if (vivos.size > 1 && libreGB() < MEM_RETIRAR && retirar(w, 'poca memoria')) break;
        if (tw.retirar && retirar(w, tw.retirar)) break;
        const pz = cola.shift() ?? robar() ?? duplicar(tw);
        if (!pz) {
          // Nada que robar ni que duplicar aún: si otras páginas siguen con piezas, esta espera (lista para duplicar una
          // que se vuelva lenta o rehacer la de una página que se caiga); si no, termina.
          if (trabajadores.some((x) => x !== tw && x.pieza && !x.pieza.resultado)) {
            tw.estado = 'esperando';
            await esperarMs(SIMULADO ? 100 : 2000);
            continue;
          }
          break;
        }
        if (pz.resultado) continue;
        tw.pieza = pz;
        tw.inicioPieza = Date.now();
        tw.archivoIntento = null;
        try {
          tw.fallo = null;
          const rotura = new Promise((_, mal) => (tw.alRomper = mal));
          rotura.catch(() => undefined);
          if (!tw.sesion) {
            tw.latir();
            tw.estado = 'abriendo';
            const abriendo = abrir(t, ctl, w, {recibir: (k, tipo, nombre, buf) => recibir(w, k, tipo, nombre, buf),
              alLatido: tw.latir, alFallo: (e) => tw.romper(e),
              alProgreso: (k, h) => {
                tw.latir();
                if (k !== tw.pieza?.k) return;
                if (h > tw.hechos) {
                  const ahora = Date.now();
                  if (tw.ultimo) tw.duraciones.push((ahora - tw.ultimo) / (h - tw.hechos));
                  if (tw.duraciones.length > 30) tw.duraciones.shift();
                  ritmo.contar(h - tw.hechos);
                  for (let j = tw.hechos; j < h; j++) marcas.push([ahora, pesos[tw.pieza.desde + j] ?? 1]);
                  tw.ultimo = ahora;
                  tw.hechos = h;
                  tw.estado = 'dibujando';
                } else if (h === 0) tw.estado = 'calentando';
                progreso.pieza(k, h);
                avisar();
              }});
            abriendo.catch(() => undefined);
            // Si la página se da por rota mientras abre, lo que llegue a abrir se cierra (no queda un navegador suelto).
            const sesion = await Promise.race([abriendo, rotura]).catch((e) => {
              abriendo.then((x) => x?.cerrar?.()).catch(() => undefined);
              throw e;
            });
            if (tw.fallo) { await Promise.resolve(sesion?.cerrar?.()).catch(() => undefined); throw tw.fallo; }
            tw.sesion = sesion;
            tw.pid = sesion.pid;
            if (!t.tarjeta || sesion.gpu) {
              t.tarjeta = sesion.tarjeta;
              t.gpu = sesion.gpu;
            }
            if (sesion.gpu === false || (sesion.clase === 'integrada' && pcConNvidia())) {
              t.aviso = sesion.gpu === false
                ? `SIN TARJETA GRÁFICA: el navegador dibuja por software (${sesion.tarjeta}); irá decenas de veces más lento. Revisa los controladores de la tarjeta${pcConNvidia() ? ' (NVIDIA)' : ''}.`
                : `Dibuja con la tarjeta integrada (${sesion.tarjeta}) aunque el PC tiene NVIDIA: en Configuración > Pantalla > Gráficos pon Edge en «Alto rendimiento».`;
              console.log(`  ⚠ ${t.aviso}`);
            }
            ctl.comprobar();
          }
          tw.hechos = 0;
          tw.ultimo = 0;
          tw.estado = 'calentando';
          const llamada = tw.sesion.pieza(pz.k, pz.desde, pz.hasta);
          llamada.catch(() => undefined);
          const r = await Promise.race([llamada, rotura]);
          if (tw.fallo) throw tw.fallo;
          if (pz.resultado) {
            // La hizo antes su duplicado: lo de esta página se descarta.
            almacen.descartar(pz.k, w);
            continue;
          }
          let confirmado = {archivo: tw.archivoIntento, hojas: new Map()};
          try {
            if (tw.archivoIntento || !SIMULADO) confirmado = almacen.confirmar(pz.k, w, r, tw.archivoIntento);
          } catch (e) {
            console.log(`  [render ${w + 1}] no pude guardar la pieza ${pz.k} en disco (${e?.message ?? e}); sigue en memoria`);
          }
          if (r.perfil) {
            // Coste por paso (página 1 con perfil): se acumula y se resume en el registro por pieza.
            const acum = (t.perfilAcum ??= {fotogramas: 0, pasos: {}});
            acum.fotogramas += pz.hasta - pz.desde;
            for (const [clave, v] of Object.entries(r.perfil)) {
              if (!v?.ms) continue;
              const a = (acum.pasos[clave] ??= {ms: 0, n: 0});
              a.ms += v.ms;
              a.n += v.n;
            }
            console.log(`  [render ${w + 1}] perfil: ${resumenPerfil(acum)}`);
          }
          pz.resultado = r;
          pz.archivo = confirmado.archivo;
          pz.hojas = confirmado.hojas;
          t.codificador = r.codificador;
          progreso.terminar(pz.k, pz.hasta - pz.desde);
          ultimoAvance = Date.now();
          avisar();
          // Si otra página la estaba haciendo (duplicada), se le pide parar: pasa a su pieza siguiente.
          for (const otro of trabajadores) if (otro !== tw && otro.pieza === pz) void otro.sesion?.cancelar();
        } catch (e) {
          if (ctl.abortado || t.cancelado || e?.sinPiezas) throw e;
          if (pz.resultado) {
            // Perdió frente a su duplicado (cancelada) o se cayó cuando ya estaba hecha: no cuenta como fallo.
            almacen.descartar(pz.k, w);
            if (tw.fallo) await cerrarSesion();
            continue;
          }
          if (tw.retirarse) {
            // Retirada por memoria crítica o por el banco: la pieza vuelve a la cola sin contar como fallo y la hacen las demás.
            progreso.fallar(pz.k);
            almacen.descartar(pz.k, w);
            cola.unshift(pz);
            pz.duplicada = false;
            await cerrarSesion();
            if (retirar(w, tw.retirarse)) break;
            tw.retirarse = false;
            continue;
          }
          const motivo = String((tw.fallo ?? e)?.message ?? e).split('\n')[0];
          // Fallo de la tarjeta (página caída, contexto WebGL perdido, sin WebGL2) con la GPU: una sola página desde ya.
          const deTarjeta = t.gpu !== false && esFalloTarjeta(motivo);
          const conOtras = [...vivos].some((v) => v !== w);
          if (deTarjeta) limitarAUnaPagina(motivo, w);
          pz.intentos++;
          pz.duplicada = false;
          // Si su duplicado sigue en marcha, la pieza no vuelve a la cola: la termina la otra página.
          const otroLaHace = trabajadores.some((x) => x !== tw && x.pieza === pz);
          if (!otroLaHace) progreso.fallar(pz.k);
          almacen.descartar(pz.k, w);
          await cerrarSesion();
          if (pz.intentos > REINTENTOS_PIEZA) {
            fatal = new Error(`La pieza ${(pz.desde / fps).toFixed(1)}–${(pz.hasta / fps).toFixed(1)} s falló ${pz.intentos} veces: ${motivo}`);
            throw fatal;
          }
          console.log(`  [render ${w + 1}] pieza ${pz.k} (${(pz.desde / fps).toFixed(1)}–${(pz.hasta / fps).toFixed(1)} s) falló (${motivo}); la repito (${pz.intentos}/${REINTENTOS_PIEZA})`);
          t.aviso = t.avisoPiezas = `Pieza ${(pz.desde / fps).toFixed(0)}–${(pz.hasta / fps).toFixed(0)} s repetida tras: ${motivo}`;
          t.ultimoError = `${new Date().toTimeString().slice(0, 8)} · página ${w + 1}: ${motivo}`;
          if (!otroLaHace) cola.unshift(pz);
          // Con otra página viva, la que falló por la tarjeta se retira (sus piezas pasan a la viva) y no se abre otra;
          // si era la única, se repite en un navegador nuevo (perfil limpio, con WebGL2 comprobado al abrirlo).
          if (deTarjeta && conOtras && retirar(w, 'la tarjeta gráfica no da para dos páginas')) break;
          await esperarMs(Math.min(PAUSA_REINTENTO_MS, 5000));
        } finally {
          tw.pieza = null;
          tw.alRomper = null;
        }
      }
    } finally {
      vivos.delete(w);
      tw.estado = 'cerrada';
      await cerrarSesion();
    }
  };
  // Vigilante: memoria crítica, páginas sin latido (se cierra la suya y se repite su pieza) y el trabajo sin avance.
  let progresoGuardado = 0, ultimoGuardado = 0;
  const vigilante = setInterval(() => {
    if (PERSISTIR && progreso.mostrado > progresoGuardado && Date.now() - ultimoGuardado > (SIMULADO ? 200 : 5000)) {
      try {
        almacen.guardarProgreso(progreso.mostrado);
        progresoGuardado = progreso.mostrado;
        ultimoGuardado = Date.now();
      } catch {
        /* sin disco */
      }
    }
    // Memoria crítica: se retira la página viva más reciente (la pieza en curso pasa a otra, sin contar como fallo).
    if (vivos.size > 1 && libreGB() < MEM_CRITICA) {
      const tw = [...trabajadores].reverse().find((x) => vivos.has(x.w) && x.pieza && !x.retirarse);
      if (tw) { tw.retirarse = 'memoria crítica'; parado = true; tw.romper(new Error('memoria crítica')); }
    }
    for (const tw of trabajadores) {
      if (tw.pieza && Date.now() - tw.latido > limitePagina(tw)) {
        tw.latido = Date.now();
        tw.romper(new Error(`la página ${tw.w + 1} no avanzó en ${Math.round(limitePagina(tw) / 1000)} s (colgada)`));
      }
    }
    if (Date.now() - ultimoAvance > sinAvanceMs(t)) {
      const min = Math.round(sinAvanceMs(t) / 60000);
      ctl.abortar(new Error(`Sin avance en ${min >= 1 ? `${min} min` : `${Math.round(sinAvanceMs(t) / 1000)} s`}: ninguna página dio fotogramas nuevos ` +
        `(${progreso.real}/${total}; piezas guardadas en disco: ${tr.piezas.filter((x) => x.resultado).length}/${tr.piezas.length})`));
    }
  }, 1000);
  vigilante.unref?.();
  t.cancelar = async () => {
    for (const tw of trabajadores) await tw.sesion?.cancelar();
  };
  // Estado para la interfaz y para salidas/estado-render.txt (publico, escribirEstado).
  t.interno = {
    ritmo, progreso, total,
    piezas: () => ({total: tr.piezas.length, hechas: tr.piezas.filter((x) => x.resultado).length, reanudadas: tr.reanudadas,
      repetidas: tr.piezas.filter((x) => x.intentos > 0).length, duplicadas: tr.duplicadas}),
    paginas: () => trabajadores.filter((x) => x.estado !== 'cerrada').map((x) => ({n: x.w + 1,
      texto: x.pieza ? `pieza ${x.pieza.k + 1}/${tr.piezas.length} ${x.estado}${x.estado === 'dibujando' ? ` ${x.hechos}/${x.pieza.hasta - x.pieza.desde}` : ''}` : x.estado})),
    sinAvanceS: () => (Date.now() - ultimoAvance) / 1000, limiteSinAvanceS: () => sinAvanceMs(t) / 1000,
    libreGB,
  };
  try {
    if (!pendientes.length) console.log('  [render] Todas las piezas estaban hechas: solo falta unirlas.');
    // La primera página se abre sola: con ella se sabe si hay tarjeta gráfica (sin ella, menos páginas a la vez).
    const promesas = colas.map((c, w) => (w === 0 ? trabajador(0, c) : null));
    const anotarFin = (pr) => pr?.catch((e) => { fatal ??= e; });
    anotarFin(promesas[0]);
    const todasHechas = () => tr.piezas.every((x) => x.resultado);
    const esperarHasta = async (cond, maxMs) => {
      for (const t1 = Date.now(); !cond() && Date.now() - t1 < maxMs && !ctl.abortado && !fatal && !todasHechas();) await esperarMs(SIMULADO ? 20 : 250);
    };
    if (colas.length) {
      // Banco (≈20 s de fotogramas de la primera página): con él se calcula el total ANTES de seguir y se dice si pasa del
      // presupuesto; luego cada página nueva se queda solo si sube el ritmo (si la GPU ya va al máximo, solo estorba).
      await esperarHasta(() => t.tarjeta, 180000);
      ctl.comprobar();
      if (t.gpu === false && nPedido == null && !process.env.EE_RENDER_TRAMOS) {
        // Sin tarjeta, SwiftShader ya usa todos los núcleos: una sola página (las colas de las demás pasan a la primera).
        for (const c of colas.slice(1)) colas[0].push(...c.splice(0));
      }
      await esperarHasta(() => ritmo.fps() != null, Math.max(240000, BANCO_S * 4000));
      const f1 = ritmo.fps();
      if (f1) {
        // Lo que queda y el ritmo, por COSTE (los fotogramas de la órbita valen ~1/4): con fotogramas, la página 1 en el
        // relevo (caro) daba «~4 h» para un vídeo cuya segunda mitad es órbita barata.
        const medidoS = Math.max(1, Math.min(120, (Date.now() - (marcas[0]?.[0] ?? Date.now())) / 1000));
        const c1 = ritmoCoste(marcas, medidoS);
        let queda = 0;
        for (const pz of tr.piezas) if (!pz.resultado) queda += pesoPieza(pz, pesos);
        // Las páginas del plan son las que se van a abrir (no las colas con piezas: la 1.ª ya tomó la suya y su cola
        // quedaba vacía; el aviso decía «1 página» y se abría la 2.ª igual).
        const planN = Math.max(1, Math.min(colas.length, maxPaginas()));
        const una = c1 > 0 ? queda / c1 : (total - progreso.real) / f1, conN = una / eficaces(planN);
        t.prevision = `banco de la página 1: ${f1.toFixed(2).replace('.', ',')} fotogramas/s → ~${duracionTexto(una)} con 1 página` +
          (planN > 1 ? `, ~${duracionTexto(conN)} si ${planN} páginas rinden como se espera (se mide al abrirlas)` : '');
        console.log(`  Previsión: ${t.prevision}`);
        if (conN > PRESUPUESTO_S) {
          t.aviso = `Pasará de ${Math.round(PRESUPUESTO_S / 60)} min: ~${duracionTexto(conN)} con la configuración más rápida que cabe ` +
            `(${planN} página(s)${t.gpu === false ? ', SIN tarjeta gráfica' : ''}). Para bajarlo sin perder calidad: cerrar programas que usen la GPU ` +
            '(juegos, vídeos); si no basta, un borrador rápido o menos duración.';
          console.log(`  ⚠ ${t.aviso}`);
        }
      }
      // De una en una, solo con memoria libre de sobra, mientras quepan en la tarjeta y cada página nueva sume ritmo.
      for (let w = 1; w < colas.length && !parado; w++) {
        if (!colas[w].length) continue;
        if (todasHechas() || fatal || ctl.abortado) break;
        if (w >= maxPaginas()) {
          // Sus piezas las roba la página viva (robar): el vídeo sale entero con las páginas que caben.
          const m = memoriaPaginas?.de(t.tarjeta);
          console.log(`  [render ${w + 1}] no abro la página ${w + 1}: en esta tarjeta caben ${maxPaginas()} ` +
            `(${tr.maxPaginas === maxPaginas() ? 'este render' : `medido el ${String(m?.fecha ?? '').slice(0, 10)}`}: ${m?.motivo ?? t.escalado ?? 'la tarjeta falló'})`);
          t.escalado ??= `${w} página(s): en esta tarjeta no caben más (${m?.motivo ?? 'medido antes'})`;
          parado = true;
          break;
        }
        if (libreGB() < MEM_ABRIR) {
          // Sus piezas quedan sin dueño: las roban las páginas vivas (robar), nunca se pierden.
          console.log(`  [render ${w + 1}] no abro más páginas: ${libreGB().toFixed(1)} GB libres < ${MEM_ABRIR} GB; sus piezas las hacen las demás`);
          parado = true;
          break;
        }
        const antes = ritmoUltimos(BANCO_S);
        promesas[w] = trabajador(w, colas[w]);
        anotarFin(promesas[w]);
        const tw = trabajadores.at(-1);
        await esperarHasta(() => tw.hechos > 0 || tw.estado === 'cerrada', 240000);
        await esperarHasta(() => false, BANCO_S * 1000);
        if (todasHechas() || fatal || ctl.abortado) break;
        const despues = ritmoUltimos(BANCO_S);
        if (decidirEscalado(antes, despues) === 'retirar' && vivos.size > 1) {
          console.log(`  [render ${w + 1}] la página ${w + 1} no suma velocidad (${coma2(antes)} → ${coma2(despues)} de coste/s, en fotogramas del mapa): la cierro y no abro más`);
          t.escalado = `${w} página(s): una más no sumaba velocidad (${coma2(antes)} → ${coma2(despues)} de coste/s)`;
          parado = true;
          tr.maxPaginas = Math.min(tr.maxPaginas ?? Infinity, w);
          if (PERSISTIR) try { almacen.guardar({maxPaginas: tr.maxPaginas}); } catch { /* sin disco: vale en memoria */ }
          memoriaPaginas?.anotar(t.tarjeta, w, `una página más no sumaba velocidad (${coma2(antes)} → ${coma2(despues)} de coste/s)`);
          if (tw.pieza) { tw.retirarse = 'no suma velocidad'; tw.romper(new Error('no suma velocidad')); } else tw.retirar = 'no suma velocidad';
        } else {
          t.escalado = `${w + 1} páginas (${coma2(antes)} → ${coma2(despues)} de coste/s al abrir la última)`;
        }
      }
    }
    // Espera a que estén todas las piezas (no a que acaben todas las páginas: una colgada no retiene el vídeo).
    for (;;) {
      ctl.comprobar();
      if (todasHechas()) break;
      if (fatal) throw fatal;
      const vivas = trabajadores.filter((x) => x.estado !== 'cerrada').length;
      if (!vivas) {
        // Piezas sin hacer (todas las páginas se retiraron a la vez): una página más las termina, nunca un vídeo a medias.
        const sueltas = colas.flat().filter((x) => !x.resultado);
        const sinDueño = tr.piezas.filter((x) => !x.resultado && !sueltas.includes(x));
        vivos.clear();
        const ultima = colas.length;
        colas.push([...sueltas, ...sinDueño]);
        for (const c of colas.slice(0, -1)) c.splice(0);
        const extra = trabajador(ultima, colas[ultima]);
        anotarFin(extra);
        promesas.push(extra);
      }
      await esperarMs(SIMULADO ? 20 : 250);
    }
  } finally {
    clearInterval(vigilante);
    // Las páginas que sigan abiertas (un duplicado perdedor, una colgada) se cierran ya.
    for (const tw of trabajadores) if (tw.estado !== 'cerrada') { tw.retirarse = 'fin'; tw.romper(new Error('fin del trabajo')); }
  }
  ctl.progreso(total, total, 'Cerrando archivo');
  // Control de calidad y revisión del vídeo entero, como si lo hubiera hecho una sola página.
  const calidad = combinarCalidad(tr.piezas.map((pz) => pz.resultado.calidad), fps);
  const hojas0 = tr.piezas[0].resultado.hojas;
  if (SIMULADO) {
    const r = await subirAlPuente('/guardar', {nombre: `${t.nombre}.webm`, ...(destinoFijo(t) ?? {})}, Buffer.from('vídeo simulado'));
    return {ruta: r.ruta, codec: 'simulado', mb: 0, calidad, codificador: 'simulado'};
  }
  const unido = await unirPiezas(await Promise.all(tr.piezas.map(async (pz) => ({desde: pz.desde, hasta: pz.hasta,
    buffer: readFileSync(pz.archivo)}))), fps);
  if (unido.fotogramas !== total) throw new Error(`El vídeo unido tiene ${unido.fotogramas} fotogramas en vez de ${total}`);
  ctl.latido();
  // Tasa y QP del vídeo unido (29-11): lo mismo que mide el juez de entrega en el PC y aquí.
  const entrega = await tasaVideo(unido.buffer, unido.duracion, p.ancho, p.alto, fps).catch(() => null);
  if (entrega) {
    entrega.codificador = t.codificador;
    console.log(`  Vídeo: ${entrega.mbps} Mbps (${entrega.bpp} bits/píxel; máster ${entrega.maestroMbps}) · QP mediano ${entrega.qp?.mediana ?? '?'} · codificador ${t.codificador ?? '?'}`);
  }
  const q = {nombre: `${t.nombre}.${unido.extension}`};
  if (p.id) Object.assign(q, {trabajo: p.id, titulo: p.nombre ?? '', ...(p.creado ? {creado: p.creado} : {})});
  if (t.borrador) q.tipo = 'borrador';
  const fijo = destinoFijo(t);
  if (fijo) {
    delete q.trabajo;
    Object.assign(q, fijo);
  }
  const {ruta} = await subirAlPuente('/guardar', q, unido.buffer);
  t.ruta = ruta;
  try {
    // Hojas con el número que tendrían con una sola página (las piezas empiezan en múltiplos de una hoja).
    let archivosHojas = 0;
    for (const pz of tr.piezas) {
      for (let j = 0; j < pz.resultado.hojas.imagenes; j++) {
        const f = pz.hojas?.get(j);
        if (!f || !existsSync(f)) continue;
        const n = pz.desde / pz.resultado.hojas.porHoja + j;
        await subirAlPuente('/revision', {video: ruta, archivo: `hoja ${String(n + 1).padStart(2, '0')}.jpg`}, readFileSync(f));
        archivosHojas++;
        ctl.latido();
      }
    }
    const fotos = almacen.fotogramas();
    const nombres = [...fotos.keys()].sort();
    for (let i = 0; i < nombres.length; i += 8) {
      await Promise.all(nombres.slice(i, i + 8).map((nm) => subirAlPuente('/revision', {video: ruta, archivo: nm, sub: 'Fotogramas'}, readFileSync(fotos.get(nm)))));
      ctl.latido();
    }
    const informe = {video: ruta, proyecto: p.nombre, formato: `${p.ancho}×${p.alto}`, duracion: p.duracion,
      hojas: {porHoja: hojas0.porHoja, columnas: hojas0.columnas, fps: hojas0.fps, total, archivos: archivosHojas, segundosPorHoja: hojas0.porHoja / hojas0.fps},
      fotogramas: {carpeta: 'Fotogramas', total: nombres.length}, calidad, tarjeta: t.tarjeta,
      // Fuente de la batimetría servida (17-11, render 1129: sin GEBCO local el golfo salía con recuadros del respaldo de
      // AWS y se culpó a la GPU): gebco / noaa / aws / madre por teselas, para saber con qué DATOS se pintó el mar.
      batimetria: estadoBatimetria(),
      // Tasa, bits por píxel y QP del vídeo unido con su codificador (29-11, juez del PC: «6,5 Mbps < 8»).
      entrega,
      // Cajas del motor (textos y sujetos 3D) del fotograma de cada segundo entero (src/exportar.ts, cajasDelFotograma): el
      // juez del PC las lee para juzgar el MP4 como el crítico local (execution/juez_entrega.py --cajas informe.json).
      cajas: cajasDeLasPiezas(tr.piezas),
      tramos: {paginas: tr.n, piezas: tr.piezas.length, repetidas: tr.piezas.filter((x) => x.intentos > 0).length,
        reanudadas: tr.reanudadas, duplicadas: tr.duplicadas, escalado: t.escalado ?? null},
      ...(t.perfilAcum ? {perfil: {resumen: resumenPerfil(t.perfilAcum), ...t.perfilAcum}} : {})};
    await subirAlPuente('/revision', {video: ruta, archivo: 'informe.json'}, Buffer.from(JSON.stringify(informe, null, 1)));
  } catch (e) {
    console.warn(`  [render] revisión no guardada: ${e?.message ?? e}`);
  }
  return {ruta, codec: unido.codec, mb: +(unido.buffer.length / 1e6).toFixed(1), calidad, tarjeta: t.tarjeta, codificador: t.codificador};
};

/**
 * Cajas por segundo de todas las piezas, en orden y sin repetir segundos (una pieza calentada o duplicada no añade
 * segundos fuera de su [desde, hasta)). Una pieza guardada en disco por una versión anterior, sin cajas, no aporta nada.
 */
export const cajasDeLasPiezas = (piezas) => {
  const porT = new Map();
  for (const pz of [...piezas].sort((a, b) => a.desde - b.desde)) {
    for (const c of pz.resultado?.cajas ?? []) if (c && Number.isFinite(c.t) && !porT.has(c.t)) porT.set(c.t, c);
  }
  return [...porT.values()].sort((a, b) => a.t - b.t);
};

/** Lo que hace falta para volver a encargar el trabajo tras reiniciar el servidor (trabajo.json). */
const encargoDe = (t) => t.encargoBruto ?? {proyecto: t.proyecto, anchoCss: t.anchoCss, vista: t.vista ?? null};

/** Piezas en disco de un trabajo: se borran al terminar bien o al cancelarlo; si falla, se quedan para seguir después. */
const limpiarTramos = (t, motivo = 'listo') => {
  if (!t.clave || !PERSISTIR) return;
  const almacen = new AlmacenPiezas(BASE_PIEZAS, t.clave);
  try {
    if (motivo === 'fallido') almacen.guardar({estado: 'fallido', error: t.error ?? null});
    else almacen.borrar();
  } catch {
    /* sin permiso: nada */
  }
};
/**
 * Motor de cada trabajo. EE_RENDER_TRAMOS=0: como antes (una página, el vídeo de un tirón). Si no, por piezas en
 * paralelo (con 1 página también: así un fallo solo repite una pieza). Con el render simulado (pruebas), por piezas
 * solo si se pide EE_RENDER_TRAMOS ≥ 1.
 */
const motor = (t, ctl) => {
  const forzado = process.env.EE_RENDER_TRAMOS;
  if (forzado === '0') return SIMULADO ? motorSimulado(t, ctl) : motorNavegador(t, ctl);
  if (SIMULADO) return forzado ? motorTramos(t, ctl, Number(forzado)) : motorSimulado(t, ctl);
  return motorTramos(t, ctl, forzado ? Number(forzado) : null).catch(async (e) => {
    if (!e?.sinPiezas || ctl.abortado) throw e;
    // dist/ antiguo: el vídeo de un tirón en una página, como antes (sin perder el render).
    console.log('  [render] La página no sabe hacer piezas (dist/ antiguo): renderizo de un tirón en una página.');
    limpiarTramos(t);
    delete t.tramos;
    return motorNavegador(t, ctl);
  });
};

const ejecutar = async (t) => {
  enMarcha = t;
  t.fase = 'preparando';
  t.inicio = Date.now();
  t.primerInicio ??= t.inicio; // tiempo total contando los reintentos (estado en texto)
  t.duraciones = [];
  t.agotados = 0;
  // Control del trabajo: latido del vigilante, aborto (cancelar o colgado) y lo que hay que cerrar al terminar.
  const cierres = [];
  let cerrado = false;
  let abortar;
  const corte = new Promise((_, mal) => (abortar = mal));
  corte.catch(() => undefined);
  const ctl = t.control = {
    abortado: false,
    abortar: (e) => {
      if (ctl.abortado) return;
      ctl.abortado = true;
      abortar(e);
    },
    comprobar: () => {
      if (t.cancelado) ctl.abortar(new Error('Render cancelado'));
      if (ctl.abortado) throw new Error('Render detenido');
    },
    // Lo que se abra después de terminar (un navegador que tardó en arrancar) se cierra al momento.
    alCerrar: (f) => (cerrado ? void Promise.resolve().then(f).catch(() => undefined) : cierres.push(f)),
    latido: () => (t.ultimoLatido = Date.now()),
    progreso: (hecho, total, fase) => {
      if (ctl.abortado) return; // avisos tardíos de una página que se está cerrando
      const ahora = Date.now();
      t.ultimoLatido = ahora;
      if (fase === 'Renderizando') {
        if (!t.inicioFotogramas) {
          t.inicioFotogramas = ahora;
          t.hechoInicio = Math.max(t.hecho ?? 0, hecho); // el ritmo se mide desde aquí (reintentos que ya traen hecho)
        }
        else if (hecho > (t.hecho ?? 0) && t.ultimoFotograma) {
          // ¿Este fotograma agotó la espera de teselas? Lo avisa la página (eeTeselasAgotadas) cuando su espera de 30 s se
          // acaba sin teselas. Antes se deducía del tiempo (≥ 30 s más que la mediana) y, sin tarjeta gráfica, un plano
          // final más abierto (más teselas, más lento) abortaba un render que iba bien (reel de Suez).
          const dur = (ahora - t.ultimoFotograma) / Math.max(1, hecho - t.hecho);
          t.agotados = t.agotadoAhora ? t.agotados + 1 : 0;
          t.agotadoAhora = false;
          t.duraciones.push(dur);
          if (t.duraciones.length > 60) t.duraciones.shift();
          if (t.agotados >= AGOTADOS_SEGUIDOS) {
            ctl.abortar(new Error(`${AGOTADOS_SEGUIDOS} fotogramas seguidos esperaron en vano a que cargara el mapa (¿sin internet?). ` +
              'Paro el render para no hacer un vídeo a medias; revisa la conexión y vuelve a lanzarlo.'));
          }
        }
        t.ultimoFotograma = ahora;
      }
      // La barra NUNCA retrocede: solo los fotogramas cuentan (no «Cargando mapa» ni «Precargando teselas», que traían
      // su propio hecho/total) y nunca bajan (un reintento del trabajo entero o de una pieza sigue desde lo mostrado).
      if (fase === 'Renderizando' || fase === 'Cerrando archivo') {
        t.total = total;
        t.hecho = Math.min(total, Math.max(t.hecho ?? 0, hecho));
      }
      // En la ventana negra: avance cada 10 %.
      const decena = t.total ? Math.floor((t.hecho / t.total) * 10) : 0;
      if (fase === 'Renderizando' && decena > (t.ultimaDecena ?? 0)) {
        t.ultimaDecena = decena;
        const p = publico(t);
        console.log(`  Render ${decena * 10} % · ${p.segundos} s${p.restante != null ? ` · quedan ~${p.restante} s` : ''}`);
      }
      t.fase = fase === 'Renderizando' ? 'renderizando' : t.fase === 'renderizando' ? 'cerrando' : 'preparando';
    },
  };
  ctl.latido();
  escribirEstado(t);
  const reloj = setInterval(() => escribirEstado(t), SIMULADO ? 500 : 5000);
  reloj.unref?.();
  const vigilante = setInterval(() => {
    const limite = limiteSinProgreso(t);
    if (Date.now() - t.ultimoLatido > limite) {
      ctl.abortar(new Error(`El render no avanzó en ${Math.round(limite / 1000)} s (navegador colgado). Lo he parado y sigo con la cola; vuelve a lanzarlo.`));
    }
  }, 1000);
  vigilante.unref?.();
  try {
    const trabajo = motor(t, ctl);
    trabajo.catch(() => undefined); // si gana el corte, el motor puede fallar después: sin promesas sueltas
    const r = await Promise.race([trabajo, corte]);
    Object.assign(t, {fase: 'listo', ruta: r.ruta, codec: r.codec, mb: r.mb, calidad: r.calidad, codificador: r.codificador,
      // Si este ordenador renderiza a menos fps o resolución (EE_RENDER_FPS / EE_RENDER_ANCHO), se dice: así nadie se
      // extraña de que el vídeo tenga menos fotogramas de los que pide el proyecto.
      ...(process.env.EE_RENDER_FPS || process.env.EE_RENDER_ANCHO
        ? {nota: `Render de prueba en este ordenador: ${t.proyecto.ancho}×${t.proyecto.alto} a ${t.proyecto.fps} fps (el proyecto pide más).`} : {})});
    t.fin = Date.now();
    // Si salió en un reintento, se dice (la galería y la pastilla lo enseñan) junto al aviso del puente, si lo hay.
    t.aviso = [t.reintentos ? `Hecho en el reintento ${t.reintentos} de ${REINTENTOS} (falló antes por un corte)` : null,
      t.avisoPiezas ?? null, await avisoDelPuente()].filter(Boolean).join(' · ') || null;
    guardarRendimiento(t);
    limpiarTramos(t, 'listo');
    console.log(`  Vídeo listo en ${Math.round((Date.now() - t.inicio) / 1000)} s (estimado: ${t.estimado?.texto ?? '?'}): ${r.ruta}`);
    if (t.aviso) console.log(`  ⚠ ${t.aviso}`);
  } catch (e) {
    t.fase = t.cancelado ? 'cancelado' : 'error';
    t.error = t.cancelado ? 'Cancelado' : String(e?.message ?? e).split('\n')[0];
    if (!t.cancelado) t.ultimoError = `${new Date().toTimeString().slice(0, 8)} · ${t.error}`;
    console.log(`  El render ${t.cancelado ? 'se canceló' : `falló: ${t.error}`}`);
    // Un corte de red al cargar teselas (o un navegador colgado) no debe dejar el vídeo en «fallido»: se reintenta solo,
    // hasta REINTENTOS veces, tras una pausa creciente. Lo cancelado por el usuario no se reintenta.
    if (!t.cancelado && (t.reintentos ?? 0) < REINTENTOS && t.proyecto) {
      t.reintentos = (t.reintentos ?? 0) + 1;
      // Sin volver a 0: la barra no retrocede, y con piezas (t.tramos) solo se rehacen las que faltan.
      const otro = {...t, fase: 'en cola', error: null, aviso: `Reintento ${t.reintentos} de ${REINTENTOS} tras: ${t.error}`,
        proyecto: t.proyecto, inicio: undefined, fin: undefined, ultimoFotograma: undefined, inicioFotogramas: undefined,
        agotadoAhora: false, cancelar: undefined, hechoInicio: undefined, duraciones: [], interno: undefined, prevision: undefined};
      t.fase = 'reintentando';
      const pausa = PAUSA_REINTENTO_MS * t.reintentos;
      console.log(`  Reintento ${t.reintentos}/${REINTENTOS} en ${Math.round(pausa / 1000)} s`);
      setTimeout(() => { reemplazar(t, otro); cola.unshift(otro); siguiente(); }, pausa);
    } else limpiarTramos(t, t.cancelado ? 'cancelado' : 'fallido');
  } finally {
    // Pase lo que pase, la cola se libera y sigue con el siguiente.
    clearInterval(vigilante);
    clearInterval(reloj);
    escribirEstado(t);
    ctl.abortado = true;
    t.fin = Date.now();
    delete t.proyecto; // no guardar el proyecto entero en memoria
    delete t.cancelar;
    delete t.control;
    cerrado = true;
    // Navegadores cerrados (o matados) con tiempo máximo: la cola nunca espera a un navegador colgado.
    await Promise.race([Promise.all(cierres.map((cerrar) => Promise.resolve().then(cerrar).catch(() => undefined))), esperarMs(20000)]);
    enMarcha = null;
    recortarTrabajos();
    siguiente();
  }
};

/** Arranca el siguiente de la cola (si no hay otro en marcha). */
const siguiente = () => {
  if (enMarcha) return;
  const t = cola.shift();
  if (t) void ejecutar(t).catch((e) => console.log(`  [render] Error inesperado: ${e?.message ?? e}`));
};

const slug = (s) => String(s || 'mapa').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'mapa';

/** Nombre de la pieza sin la coletilla de formato ("El mundo en 2026 (9:16)" → "El mundo en 2026"). */
const nombreSinFormato = (n) => String(n ?? '').replace(/\s*[([]\s*(\d+\s*[:x×]\s*\d+|horizontal|vertical)\s*[)\]]\s*$/i, '').trim();
/** Horizontal | Vertical según el formato del proyecto. */
const orientacion = (p) => (Number(p?.alto) > Number(p?.ancho) ? 'Vertical' : 'Horizontal');

/** ¿Se puede renderizar? Devuelve el motivo si no. */
const problemaProyecto = (p) => {
  if (!p || typeof p !== 'object') return 'Falta el proyecto';
  if (!(Number(p.ancho) > 0 && Number(p.alto) > 0)) return 'El proyecto no tiene ancho y alto';
  if (!(Number(p.duracion) > 0)) return 'El proyecto no tiene duración';
  return null;
};

/**
 * Encarga un render. Devuelve el trabajo al momento; el vídeo se hace en segundo plano.
 * Con `carpeta` (ruta relativa dentro de salidas, p. ej. "Escenarios/01 El mundo en 2026") el vídeo se guarda ahí
 * como "<Nombre> · <Horizontal|Vertical>.mp4" en vez de en la carpeta de la pieza. `escenario: {n, titulo}` la arma sola.
 */
export const encargarRender = (encargo) => {
  const {anchoCss, vista, nombre, escenario, borrador: pedido, id: idReanudado} = encargo;
  let {proyecto: original, carpeta} = encargo;
  const problema = problemaProyecto(original);
  if (problema) throw Object.assign(new Error(problema), {codigo: 400});
  // Borrador rápido (paraBorrador): mismo vídeo a 720p, ≤ 30 fps, sin desenfoque de movimiento ni supermuestreo.
  const borrador = Boolean(pedido);
  // Captura del Super Heavy de cerca en todo vídeo de Starship (también lo que no pasa por el editor ni por `cargar`).
  if (original?.camara?.length) {
    const c = regresoPropulsorVisible(original, {en: original.opciones?.idioma === 'en', solo: ['captura']});
    if (c.notas.length) original = {...original, camara: c.camara};
  }
  const proyecto = borrador ? paraBorrador(original) : original;
  const hora = new Date().toTimeString().slice(0, 5).replace(':', '');
  if (!carpeta && escenario?.titulo) carpeta = `Escenarios/${String(escenario.n ?? '').padStart(2, '0')} ${escenario.titulo}`.replace('/ ', '/');
  const base = nombre || nombreSinFormato(proyecto.nombre) || 'Mapa sin título';
  const t = {id: randomUUID().slice(0, 8), nombre: `${slug(proyecto?.nombre)}-${hora}${borrador ? '-borrador' : ''}`, fase: 'en cola', hecho: 0,
    total: Math.round((proyecto?.duracion ?? 0) * (proyecto?.fps ?? 30)), ruta: null, error: null,
    encargado: Date.now(), inicio: Date.now(), proyecto, anchoCss: Number(anchoCss) || 960, vista: vista ?? null,
    titulo: proyecto?.nombre ?? null, ...(borrador ? {borrador: true} : {}),
    ...(carpeta ? {carpeta: String(carpeta), archivo: `${base} · ${orientacion(proyecto)}${borrador ? ' · borrador' : ''}`} : {}),
    formato: `${proyecto?.ancho}×${proyecto?.alto} · ${proyecto?.fps} fps${borrador ? ' · borrador' : ''}`,
    estimado: estimarRender(proyecto, {borrador}), idioma: proyecto?.opciones?.idioma === 'en' ? 'en' : 'es',
    ...(encargo.perfil ? {perfil: true} : {}),
    // Para volver a encargarlo tal cual tras un reinicio del servidor (trabajo.json): lo mismo da la misma clave.
    encargoBruto: {proyecto: encargo.proyecto, anchoCss: encargo.anchoCss ?? null, vista: encargo.vista ?? null,
      ...(encargo.carpeta ? {carpeta: encargo.carpeta} : {}), ...(nombre ? {nombre} : {}), ...(escenario ? {escenario} : {}), ...(borrador ? {borrador: true} : {}),
      ...(encargo.perfil ? {perfil: true} : {})}};
  t.clave = claveDe(t);
  // El mismo encargo ya en cola o en marcha (p. ej. el comando del PC relanzado tras reiniciar el servidor, que ya lo
  // reanudó solo): se devuelve ese trabajo, no se duplica.
  const igual = [...trabajos.values()].find((x) => x.clave === t.clave && !TERMINADAS.has(x.fase));
  if (igual) {
    console.log(`  Render ya en marcha con el mismo proyecto (${igual.id}): no lo duplico.`);
    return {...publico(igual), yaEnMarcha: true};
  }
  if (idReanudado && !trabajos.has(idReanudado)) {
    t.id = idReanudado;
    t.reanudado = true;
  }
  if (PERSISTIR) {
    try {
      const almacen = new AlmacenPiezas(BASE_PIEZAS, t.clave);
      const previo = almacen.leer();
      const hechas = almacen.terminadas().size;
      if (previo && hechas) t.aviso = `Sigue donde iba: ${hechas} de ${previo.piezas.length} piezas ya hechas en disco`;
      almacen.guardar({id: t.id, estado: 'en cola', creado: previo?.creado ?? new Date().toISOString(), encargo: t.encargoBruto});
    } catch {
      /* sin disco: sin reanudación */
    }
  }
  console.log(`  Render encargado: ${t.formato} · ${t.estimado.texto} (${t.estimado.base})${t.carpeta ? ` → ${t.carpeta}` : ''}`);
  trabajos.set(t.id, t);
  cola.push(t);
  siguiente();
  return publico(t);
};

/**
 * Encarga varios renders seguidos (lote). Los que no valen se devuelven con su error; los demás van a la cola.
 * Paso opcional de subtítulos (K): `subtitulos: true` en un encargo los genera de su narración y los quema en el vídeo
 * (servidor/subtitulos.mjs). Cuando exista servidor/lotes.mjs (Fase 2), allí irá además guardar el .srt/.vtt junto al .mp4.
 */
export const encargarLote = (lista) => {
  if (!Array.isArray(lista) || !lista.length) throw Object.assign(new Error('Falta la lista de proyectos'), {codigo: 400});
  if (lista.length > 100) throw Object.assign(new Error('Como mucho 100 proyectos por lote'), {codigo: 400});
  return lista.map((d, i) => {
    try {
      return encargarRender(d?.subtitulos && d.proyecto ? {...d, proyecto: subtitularProyecto(d.proyecto, {quemar: true}).proyecto} : d ?? {});
    } catch (e) {
      return {indice: i, fase: 'rechazado', error: e.message};
    }
  });
};

/**
 * Al arrancar el servidor: los renders que quedaron a medias (servidor cerrado, PC reiniciado) vuelven a la cola con su
 * mismo id y siguen desde las piezas guardadas. EE_RENDER_REANUDAR=0 lo desactiva. Devuelve los trabajos reanudados.
 */
export const reanudarPendientes = () => {
  if (!PERSISTIR || process.env.EE_RENDER_REANUDAR === '0') return [];
  const r = [];
  for (const m of trabajosPendientes(BASE_PIEZAS, Number(process.env.EE_RENDER_REANUDAR_H) || 2)) {
    if (m.estado === 'fallido') continue;
    try {
      const t = encargarRender({...m.encargo, id: m.id});
      if (!t.yaEnMarcha) console.log(`  Reanudo el render ${t.id} que quedó a medias (${m.encargo.proyecto?.nombre ?? 'sin nombre'}).`);
      r.push(t);
    } catch (e) {
      console.log(`  [render] No pude reanudar ${m.clave}: ${e?.message ?? e}`);
    }
  }
  return r;
};

export const estadoRender = (id) => {
  const t = id ? trabajos.get(id) : [...trabajos.values()].at(-1);
  return t ? publico(t) : null;
};

/** La cola entera: en marcha, en cola (con cuándo empieza) y los últimos terminados. */
export const colaRender = () => {
  const activo = enMarcha ? publico(enMarcha) : null;
  let espera = activo?.restante ?? 0;
  const enCola = cola.map((t, i) => {
    const p = {...publico(t), posicion: i + 1, empiezaEn: espera};
    espera += p.restante ?? 0;
    return p;
  });
  const terminados = [...trabajos.values()].filter((t) => TERMINADAS.has(t.fase)).slice(-MAX_TERMINADOS).reverse().map(publico);
  return {enMarcha: activo, cola: enCola, terminados, restanteTotal: espera,
    trabajos: [...(activo ? [activo] : []), ...enCola, ...terminados]};
};

export const cancelarRender = async (id) => {
  const t = id ? trabajos.get(id) : enMarcha;
  if (!t) return null;
  if (TERMINADAS.has(t.fase)) return publico(t);
  t.cancelado = true;
  const i = cola.indexOf(t);
  if (i >= 0) {
    cola.splice(i, 1);
    t.fase = 'cancelado';
    t.error = 'Cancelado';
    t.fin = Date.now();
    delete t.proyecto;
  } else if (t === enMarcha) {
    if (t.cancelar && t.fase === 'renderizando') {
      // Renderizando: se le pide a la página parar con suavidad (cierra el archivo); si en 20 s no para, se corta.
      // Sin esperar la respuesta: una página que dibuja por software puede tardar en atender.
      const ctl = t.control;
      setTimeout(() => ctl?.abortar(new Error('Render cancelado')), 20000).unref?.();
      void t.cancelar();
    } else {
      // Aún preparando (abriendo el navegador, cargando la página o el mapa) o cerrando: se corta ya.
      t.control?.abortar(new Error('Render cancelado'));
    }
  }
  return publico(t);
};
