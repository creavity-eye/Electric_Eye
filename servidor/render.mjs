// Render en segundo plano: "encargar y olvidar".
// El servidor abre un navegador oculto (Edge o Chrome del ordenador, sin ventana), carga render.html y
// renderiza ahí el vídeo con el mismo motor que el editor. No hace falta tener la pestaña del editor
// delante ni abierta: el vídeo termina solo en la carpeta de salidas.
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {chromium} from 'playwright-core';
// Solo para pruebas: EE_RENDER_SS=1|2 fuerza el supermuestreo (sin ella: 2 con tarjeta gráfica, 1 sin ella) y
// EE_RENDER_TRILINEAL=0 desactiva el filtrado trilineal del relieve.
const ajustes = new URLSearchParams();
if (process.env.EE_RENDER_SS) ajustes.set('ss', process.env.EE_RENDER_SS);
if (process.env.EE_RENDER_TRILINEAL) ajustes.set('trilineal', process.env.EE_RENDER_TRILINEAL);
if (process.env.EE_RENDER_OCULTAR) ajustes.set('ocultar', process.env.EE_RENDER_OCULTAR); // diagnóstico de hervor
if (process.env.EE_RENDER_ANTES) ajustes.set('antes', process.env.EE_RENDER_ANTES); // todo como antes de los arreglos
const URL_RENDER = `http://127.0.0.1:5174/render.html${ajustes.size ? `?${ajustes}` : ''}`;
// ── Tiempo de render: medir y estimar ───────────────────────────────────────────────────────────────────
// Tras cada render se guarda cuánto tardó este ordenador por megapíxel dibujado (ancho×alto×supermuestreo²) y
// cuánto tardó en arrancar. Antes del siguiente se estima con la mediana de los últimos: así nadie lanza a
// ciegas un render de 7 horas. Sin medidas todavía, se usa una cifra prudente (se dice que es aproximada).
const RENDIMIENTO = join(dirname(fileURLToPath(import.meta.url)), '..', '.rendimiento.json');
const LIMITE_AVISO = 15 * 60; // segundos: por encima, se avisa y se proponen ajustes más baratos
const leerRendimiento = () => {
  try {
    return JSON.parse(readFileSync(RENDIMIENTO, 'utf8'));
  } catch {
    return [];
  }
};
const ssPrevisto = (gpu) => Number(process.env.EE_RENDER_SS) || (gpu === false ? 1 : 2);
const mediana = (xs) => {
  const o = [...xs].sort((a, b) => a - b);
  return o.length ? o[Math.floor(o.length / 2)] : null;
};
const guardarRendimiento = (t) => {
  if (!t.inicioFotogramas || !t.hecho || !t.medida) return;
  const {ancho, alto, fps} = t.medida;
  const ss = ssPrevisto(t.gpu);
  const msFotograma = (t.fin - t.inicioFotogramas) / t.hecho;
  const r = {fecha: new Date().toISOString(), tarjeta: t.tarjeta, gpu: !!t.gpu, ancho, alto, fps, ss, fotogramas: t.hecho,
    msPorMpx: +(msFotograma / ((ancho * alto * ss * ss) / 1e6)).toFixed(2), arranqueS: Math.round((t.inicioFotogramas - t.inicio) / 1000)};
  try {
    writeFileSync(RENDIMIENTO, JSON.stringify([...leerRendimiento(), r].slice(-30), null, 1));
  } catch {
    /* sin permiso de escritura: solo se pierde la medida */
  }
};
const fmt = (s) => (s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);

/** Cuánto tardará un proyecto en este ordenador, con qué base y, si es largo, qué abaratarlo. */
export const estimarRender = (p) => {
  const medidas = leerRendimiento();
  const ultima = medidas.at(-1);
  const mismas = medidas.filter((m) => m.tarjeta === ultima?.tarjeta).slice(-5);
  const gpu = ultima ? ultima.gpu : null;
  // Sin medidas: ≈18 ms por megapíxel con tarjeta gráfica (cifra prudente, no medida en este ordenador).
  const msPorMpx = mediana(mismas.map((m) => m.msPorMpx)) ?? 18;
  const arranque = mediana(mismas.map((m) => m.arranqueS)) ?? 40;
  const ancho = p?.ancho ?? 1920, alto = p?.alto ?? 1080, fps = p?.fps ?? 30, dur = p?.duracion ?? 0;
  const calc = (a, h, f, ss) => arranque + dur * f * (msPorMpx * (a * h * ss * ss) / 1e6) / 1000;
  const ss = ssPrevisto(gpu);
  const segundos = Math.round(calc(ancho, alto, fps, ss));
  const sugerencias = [];
  if (segundos > LIMITE_AVISO) {
    if (fps > 30) sugerencias.push({cambio: `${fps} → 30 fps`, segundos: Math.round(calc(ancho, alto, 30, ss))});
    if (alto > 1080) {
      const k = 1080 / alto;
      sugerencias.push({cambio: `${ancho}×${alto} → ${Math.round(ancho * k)}×1080`, segundos: Math.round(calc(ancho * k, 1080, fps, ss))});
    }
    if (ss > 1) sugerencias.push({cambio: 'supermuestreo ×2 → ×1 (bordes algo menos finos)', segundos: Math.round(calc(ancho, alto, fps, 1))});
  }
  return {segundos, texto: `≈ ${fmt(segundos)}`, base: mismas.length ? `medido en este ordenador (${mismas.length} render${mismas.length > 1 ? 's' : ''}, ${ultima.tarjeta})` : 'aproximado: aún no hay renders medidos en este ordenador',
    largo: segundos > LIMITE_AVISO, sugerencias: sugerencias.map((x) => ({...x, texto: `${x.cambio}: ≈ ${fmt(x.segundos)}`}))};
};

const trabajos = new Map(); // id → estado del trabajo
const cola = [];
let enMarcha = null;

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
  const poner = (o, extra = []) => lista.push({...o, headless: !conVentana, args: [...comunes, ...extra]});
  if (process.env.EE_NAVEGADOR) poner({executablePath: process.env.EE_NAVEGADOR});
  if (process.platform === 'win32') {
    // DirectX 11 primero; si el navegador cae a software, se prueba con su configuración de fábrica y luego Chrome.
    poner({channel: 'msedge'}, ['--use-angle=d3d11']);
    poner({channel: 'msedge'});
    poner({channel: 'chrome'}, ['--use-angle=d3d11']);
    poner({channel: 'chrome'});
  } else if (process.platform === 'darwin') {
    poner({channel: 'chrome'}, ['--use-angle=metal']);
    poner({channel: 'chrome'});
    poner({channel: 'msedge'});
  } else {
    const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
    poner({channel: 'chrome'}, sw);
    poner({channel: 'chromium'}, sw);
    for (const p of ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome', '/usr/bin/chromium', '/usr/bin/google-chrome']) {
      if (existsSync(p)) poner({executablePath: p}, sw);
    }
  }
  return lista;
};

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i;

/** Tarjeta gráfica que ve una página (nombre del renderizador WebGL). */
const leerTarjeta = (pag) => pag.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2', {powerPreference: 'high-performance'});
  if (!gl) return 'sin WebGL';
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
}).catch(() => 'desconocida');

/** Abre el primer navegador que dibuje con la tarjeta gráfica. Si todos caen a software, usa el primero que abrió. */
const abrirNavegador = async () => {
  let ultimo;
  let reserva = null;
  for (const o of opcionesNavegador()) {
    let nav;
    try {
      nav = await chromium.launch(o);
      const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
      const tarjeta = await leerTarjeta(pag);
      if (!SOFTWARE.test(tarjeta) || process.platform === 'linux') {
        await reserva?.nav.close().catch(() => undefined);
        return {nav, pag, tarjeta, gpu: !SOFTWARE.test(tarjeta)};
      }
      console.log(`  [render] ${o.channel ?? 'navegador'} dibuja por software (${tarjeta}); pruebo otra configuración.`);
      if (!reserva) reserva = {nav, pag, tarjeta, gpu: false};
      else await nav.close();
    } catch (e) {
      ultimo = e;
      await nav?.close().catch(() => undefined);
    }
  }
  if (reserva) return reserva;
  throw new Error(`No encontré Edge ni Chrome para renderizar en segundo plano (${String(ultimo?.message ?? ultimo).split('\n')[0]}).`);
};

const publico = (t) => {
  const {cancelar: _c, proyecto: _p, medida: _m, ...resto} = t; // sin el proyecto entero: la respuesta debe ser ligera
  // Lo que falta se estima con el ritmo real de fotogramas (sin contar la carga del mapa).
  const ritmo = t.inicioFotogramas && t.hecho >= 3 ? (Date.now() - t.inicioFotogramas) / 1000 / t.hecho : null;
  const restante = t.fin ? null : ritmo ? Math.round(ritmo * Math.max(0, t.total - t.hecho))
    : t.estimado ? Math.max(0, t.estimado.segundos - Math.round((Date.now() - t.inicio) / 1000)) : null;
  return {...resto, segundos: Math.round(((t.fin ?? Date.now()) - t.inicio) / 1000), restante};
};

const ejecutar = async (t) => {
  enMarcha = t;
  t.fase = 'preparando';
  t.inicio = Date.now();
  let nav;
  try {
    const abierto = await abrirNavegador();
    nav = abierto.nav;
    const pag = abierto.pag;
    t.tarjeta = abierto.tarjeta;
    t.gpu = abierto.gpu;
    console.log(`  Render con: ${abierto.tarjeta}${abierto.gpu ? '' : ' (sin tarjeta gráfica: irá lento)'}`);
    pag.on('console', (m) => {
      if (m.type() === 'error') console.log(`  [render] ${m.text().slice(0, 200)}`);
    });
    await pag.exposeFunction('eeProgreso', (hecho, total, fase) => {
      if (fase === 'Renderizando' && !t.inicioFotogramas) t.inicioFotogramas = Date.now();
      t.hecho = hecho;
      t.total = total;
      // En la ventana negra: avance cada 10 %.
      const decena = total ? Math.floor((hecho / total) * 10) : 0;
      if (fase === 'Renderizando' && decena > (t.ultimaDecena ?? 0)) {
        t.ultimaDecena = decena;
        const p = publico(t);
        console.log(`  Render ${decena * 10} % · ${p.segundos} s${p.restante != null ? ` · quedan ~${p.restante} s` : ''}`);
      }
      t.fase = fase === 'Renderizando' ? 'renderizando' : t.fase === 'renderizando' ? 'cerrando' : 'preparando';
    });
    await pag.goto(URL_RENDER, {waitUntil: 'load'});
    await pag.waitForFunction(() => typeof window.eeRender === 'function', null, {timeout: 60000});
    t.cancelar = async () => pag.evaluate(() => (window.eeCancelar = true)).catch(() => undefined);
    // EE_RENDER_FPS: solo para pruebas en máquinas sin tarjeta gráfica (renderiza a menos fotogramas por segundo).
    if (process.env.EE_RENDER_FPS) t.proyecto = {...t.proyecto, fps: Number(process.env.EE_RENDER_FPS)};
    // EE_RENDER_ANCHO: igual, a menos resolución (misma composición; solo cambia la nitidez).
    if (process.env.EE_RENDER_ANCHO) {
      const k = Number(process.env.EE_RENDER_ANCHO) / t.proyecto.ancho;
      if (k < 1) t.proyecto = {...t.proyecto, ancho: Math.round(t.proyecto.ancho * k / 2) * 2, alto: Math.round(t.proyecto.alto * k / 2) * 2};
    }
    t.medida = {ancho: t.proyecto.ancho, alto: t.proyecto.alto, fps: t.proyecto.fps};
    const r = await pag.evaluate(([p, ancho, vista, nombre]) => window.eeRender(p, ancho, vista, nombre),
      [t.proyecto, t.anchoCss, t.vista, t.nombre]);
    Object.assign(t, {fase: 'listo', ruta: r.ruta, codec: r.codec, mb: r.mb, calidad: r.calidad, codificador: r.codificador,
      // Si este ordenador renderiza a menos fps o resolución (EE_RENDER_FPS / EE_RENDER_ANCHO), se dice: así nadie se
      // extraña de que el vídeo tenga menos fotogramas de los que pide el proyecto.
      ...(process.env.EE_RENDER_FPS || process.env.EE_RENDER_ANCHO
        ? {nota: `Render de prueba en este ordenador: ${t.proyecto.ancho}×${t.proyecto.alto} a ${t.proyecto.fps} fps (el proyecto pide más).`} : {})});
    t.fin = Date.now();
    guardarRendimiento(t);
    console.log(`  Vídeo listo en ${Math.round((Date.now() - t.inicio) / 1000)} s (estimado: ${t.estimado?.texto ?? '?'}): ${r.ruta}`);
  } catch (e) {
    t.fase = t.cancelado ? 'cancelado' : 'error';
    t.error = String(e?.message ?? e).split('\n')[0];
    console.log(`  El render falló: ${t.error}`);
  } finally {
    t.fin = Date.now();
    delete t.proyecto; // no guardar el proyecto entero en memoria
    await nav?.close().catch(() => undefined);
    enMarcha = null;
    const siguiente = cola.shift();
    if (siguiente) void ejecutar(siguiente);
  }
};

const slug = (s) => String(s || 'mapa').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'mapa';

/** Encarga un render. Devuelve el trabajo al momento; el vídeo se hace en segundo plano. */
export const encargarRender = ({proyecto, anchoCss, vista}) => {
  const hora = new Date().toTimeString().slice(0, 5).replace(':', '');
  const t = {id: randomUUID().slice(0, 8), nombre: `${slug(proyecto?.nombre)}-${hora}`, fase: 'en cola', hecho: 0,
    total: Math.round((proyecto?.duracion ?? 0) * (proyecto?.fps ?? 30)), ruta: null, error: null,
    inicio: Date.now(), proyecto, anchoCss: anchoCss || 960, vista: vista ?? null,
    formato: `${proyecto?.ancho}×${proyecto?.alto} · ${proyecto?.fps} fps`, estimado: estimarRender(proyecto)};
  console.log(`  Render encargado: ${t.formato} · ${t.estimado.texto} (${t.estimado.base})`);
  trabajos.set(t.id, t);
  if (enMarcha) cola.push(t);
  else void ejecutar(t);
  return publico(t);
};

export const estadoRender = (id) => {
  const t = id ? trabajos.get(id) : [...trabajos.values()].at(-1);
  return t ? publico(t) : null;
};

export const cancelarRender = async (id) => {
  const t = id ? trabajos.get(id) : enMarcha;
  if (!t) return null;
  t.cancelado = true;
  const i = cola.indexOf(t);
  if (i >= 0) {
    cola.splice(i, 1);
    t.fase = 'cancelado';
  } else await t.cancelar?.();
  return publico(t);
};
