// Arranca Electric Eye en local: el puente con Claude (5175) y el editor (5174), y abre el navegador.
import {tleDe} from './espacio.mjs';
import {execSync, spawn} from 'node:child_process';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createReadStream, existsSync, statSync} from 'node:fs';
import {createServer} from 'node:http';
import {teselaGebcoConPlazo} from './gebco-teselas.mjs';
import {teselaCosta} from './costa-teselas.mjs';
import {teselaDem} from './dem-teselas.mjs';
import {teselaLuzUrbana} from './luces-teselas.mjs';
import {servirCobertura} from './cobertura-teselas.mjs';
import {servirImagenAlta} from './imagen-alta.mjs';
import {coordenadas, estadoHiperreal, teselaHiperreal, tipoImagen} from './hiperreal-teselas.mjs';
import {rutaPedida, teselaLuz} from './relieve-luz.mjs';
import {extname, join, normalize, sep} from 'node:path';
import {cancelarChat, manejarChat, reiniciarChat} from './chat.mjs';
import {cancelarRender, colaRender, encargarLote, encargarRender, esperarSonda, estadoRender, estadoTexto, estimarRender, fotosOcultas, reanudarPendientes, sondearGpu, tarjetaConocida} from './render.mjs';
import {decodificar, hostPermitido, iniciarPuente, origenPermitido, puenteActivo, PUERTO, PUERTO_WEB} from './puente.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// EE_PUERTO_WEB solo para pruebas (scripts/prueba-servidor.mjs): el editor y el render usan 5174.
const url = `http://127.0.0.1:${PUERTO_WEB}/`;

/** Windows: termina los procesos que escuchan en un puerto. Devuelve si había alguno. */
const liberarPuerto = (puerto) => {
  try {
    const pids = new Set(execSync('netstat -ano -p tcp').toString().split(/\r?\n/)
      .filter((l) => /LISTENING/i.test(l) && new RegExp(`:${puerto}\\s`).test(l))
      .map((l) => l.trim().split(/\s+/).pop())
      .filter((pid) => pid && pid !== '0' && pid !== String(process.pid)));
    for (const pid of pids) execSync(`taskkill /F /PID ${pid}`, {stdio: 'ignore'});
    return pids.size > 0;
  } catch {
    return false;
  }
};
const abrirNavegador = () => {
  if (process.env.EE_SIN_NAVEGADOR) return;
  const abrir = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(abrir[0], abrir[1], {stdio: 'ignore', detached: true}).on('error', () => undefined).unref();
};

// Última red de seguridad: un fallo suelto se anota en la ventana negra en vez de cerrar Electric Eye entero.
process.on('unhandledRejection', (e) => console.log(`  [aviso] Error sin capturar: ${e?.message ?? e}`));
process.on('uncaughtException', (e) => console.log(`  [aviso] Error sin capturar: ${e?.message ?? e}`));

// Si ya estaba abierto (otra ventana o una versión anterior), se apaga y se arranca de nuevo: así un
// doble clic en el icono siempre deja en marcha la versión recién actualizada.
console.log('\n  Arrancando Electric Eye...');
const yaAbierto = await fetch(url, {signal: AbortSignal.timeout(1500)}).then((r) => r.ok, () => false);
if (yaAbierto) {
  if (process.platform === 'win32' && liberarPuerto(PUERTO_WEB)) {
    console.log('\n  Cerrando la sesión anterior de Electric Eye...');
    await new Promise((r) => setTimeout(r, 1500));
  } else {
    console.log(`\n  Electric Eye ya estaba en marcha: ${url}\n`);
    abrirNavegador();
    process.exit(0);
  }
}

// Puente con Claude: si ya hay uno sano (por ejemplo, el del conector de la app de Claude) se usa ese. Si el
// puerto está ocupado por un proceso que no responde, en Windows se libera y se arranca uno nuevo.
if (!(await puenteActivo())) {
  try {
    await iniciarPuente();
  } catch {
    if (process.platform === 'win32' && liberarPuerto(PUERTO)) await new Promise((r) => setTimeout(r, 1000));
    try {
      if (!(await puenteActivo())) await iniciarPuente();
    } catch (e) {
      console.log(`  Aviso: el puente con Claude no arrancó (${e.message}). El editor se abre igual.`);
    }
  }
}
// Dónde van los vídeos: siempre a la vista al arrancar (D en Windows; si D no está, la carpeta local de C).
try {
  const {estado} = await (await fetch(`http://127.0.0.1:${PUERTO}/salud`, {signal: AbortSignal.timeout(3000)})).json();
  if (estado?.texto) console.log(`  ${estado.dNoDisponible ? '⚠ ' : ''}${estado.texto}`);
} catch {
  /* sin puente: ya se avisó arriba */
}
// El editor viaja ya compilado en dist/ (dentro del repositorio): aquí solo se sirven archivos, sin compilar
// nada ni depender de Vite. Así arranca en un segundo y no hay cachés que se queden viejas.
const DIST = join(RAIZ, 'dist');
const RELIEVE = join(RAIZ, 'relieve');
const TEMATICAS = join(RAIZ, 'public', 'data', 'tematicas');
if (!existsSync(join(DIST, 'index.html'))) {
  console.log('  Falta la carpeta dist/ del editor. Compilando (solo esta vez)...');
  const {build} = await import('vite');
  await build({root: RAIZ, logLevel: 'error'});
}
// PNG transparente de 1×1 px.
const PNG_VACIO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==', 'base64');
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.geojson': 'application/geo+json', '.pbf': 'application/x-protobuf',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.wasm': 'application/wasm',
};
/** Envía un archivo; si falla al leerlo (borrado, disco que falla), corta esa respuesta sin tumbar el servidor. */
const enviar = (archivo, res) => createReadStream(archivo).on('error', () => {
  if (!res.headersSent) res.writeHead(500);
  res.end();
}).pipe(res);
// Caché de 10 min de la versión publicada (git fetch es lento y no hace falta más a menudo).
let remota = {compilacion: null, hora: 0};
const versionRemota = () => {
  if (Date.now() - remota.hora > 10 * 60 * 1000) {
    remota.hora = Date.now();
    const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    const entorno = {...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never'};
    const git = (a) => execSync(`git ${a}`, {cwd: raiz, env: entorno, timeout: 30000, windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']});
    try {
      git('fetch -q origin main');
      remota = {compilacion: JSON.parse(git('show origin/main:dist/version.json')).compilacion ?? null, hora: remota.hora};
    } catch {
      /* sin conexión o sin credencial: se queda la última conocida */
    }
  }
  return {compilacion: remota.compilacion};
};
const atender = (req, res) => {
  const ruta = decodificar(new URL(req.url ?? '/', url).pathname);
  // Una dirección mal codificada (%E0%A4%A) tumbaba el servidor con URIError: ahora es un 400.
  if (ruta === null) return res.writeHead(400, {'Content-Type': 'text/plain; charset=utf-8'}).end('Dirección mal codificada');
  // La API solo para el editor: otra web abierta en el navegador no puede lanzar el chat ni renders.
  if (ruta.startsWith('/api/') && (!origenPermitido(req) || !hostPermitido(req, PUERTO_WEB))) {
    return res.writeHead(403, {'Content-Type': 'application/json; charset=utf-8'}).end(JSON.stringify({error: 'Origen no permitido'}));
  }
  // Chat integrado: el editor manda el mensaje y recibe el avance de Claude línea a línea.
  if (ruta === '/api/chat' && req.method === 'POST') {
    let cuerpo = '';
    req.on('data', (t) => (cuerpo += t));
    req.on('end', () => {
      let mensaje = '';
      let idioma = 'es';
      let idiomaVideo = null;
      try {
        const c = JSON.parse(cuerpo);
        mensaje = String(c.mensaje ?? '').trim();
        if (c.idioma === 'en') idioma = 'en';
        // Idioma del vídeo (selector del chat), independiente del de la interfaz; sin él, el de la interfaz.
        if (c.idiomaVideo === 'en' || c.idiomaVideo === 'es') idiomaVideo = c.idiomaVideo;
      } catch {
        /* cuerpo vacío o roto */
      }
      if (!mensaje) return res.writeHead(400).end('Mensaje vacío');
      manejarChat(mensaje, res, idioma, idiomaVideo ?? idioma).catch((e) => {
        console.log(`  [chat] ${e?.message ?? e}`);
        res.end();
      });
    });
    return;
  }
  if (ruta === '/api/chat/detener' && req.method === 'POST') {
    cancelarChat();
    return res.writeHead(204).end();
  }
  if (ruta === '/api/chat/nuevo' && req.method === 'POST') {
    reiniciarChat();
    return res.writeHead(204).end();
  }
  // Render en segundo plano (servidor/render.mjs).
  const json = (codigo, datos) => res.writeHead(codigo, {'Content-Type': 'application/json; charset=utf-8'}).end(JSON.stringify(datos));
  const leer = () => new Promise((ok) => {
    let cuerpo = '';
    req.on('data', (t) => (cuerpo += t));
    req.on('end', () => {
      try {
        ok(JSON.parse(cuerpo || '{}'));
      } catch {
        ok({});
      }
    });
    req.on('error', () => ok({}));
  });
  // Errores de la API: 400 si el encargo no vale, 500 si falló el servidor (nunca se cae el proceso).
  const fallo = (e) => json(e?.codigo ?? 500, {error: String(e?.message ?? e)});
  if (ruta === '/api/render' && req.method === 'POST') {
    void leer().then((d) => (d.proyecto ? json(200, encargarRender(d)) : json(400, {error: 'Falta el proyecto'}))).catch(fallo);
    return;
  }
  // Cola de render: varios vídeos seguidos (p. ej. los escenarios en horizontal y vertical).
  // {proyectos: [{proyecto, anchoCss, carpeta?, nombre?, escenario?: {n, titulo}}]} → lista de trabajos encolados.
  if (ruta === '/api/render/lote' && req.method === 'POST') {
    void leer().then((d) => json(200, {trabajos: encargarLote(d.proyectos), cola: colaRender()})).catch(fallo);
    return;
  }
  // Vista previa en el navegador oculto (servidor/vista-oculta.mjs): la pestaña del editor no dibuja si está oculta.
  // {proyecto, tiempos: [s], anchoCss, limiteMs, maxAncho} → {fotos: [{t, url}], tarjeta, gpu}.
  if (ruta === '/api/fotos' && req.method === 'POST') {
    void leer().then(async (d) => {
      const tiempos = Array.isArray(d.tiempos) ? d.tiempos.map(Number).filter(Number.isFinite).slice(0, 9) : [];
      if (!d.proyecto || !tiempos.length) return json(400, {error: 'Faltan el proyecto o los segundos'});
      const limite = Math.min(25 * 60000, Math.max(30000, Number(d.limiteMs) || 600000));
      json(200, await fotosOcultas(d.proyecto, tiempos, Number(d.anchoCss) || 960, limite,
        Math.min(1920, Math.max(320, Number(d.maxAncho) || 1280))));
    }).catch(fallo);
    return;
  }
  if (ruta === '/api/render/cola' && req.method === 'GET') return json(200, colaRender());
  if (ruta === '/api/render/tarjeta') return void esperarSonda(20000).then((t) => json(200, t ?? tarjetaConocida() ?? {gpu: null, tarjeta: null}));
  if (ruta === '/api/render/estimar' && req.method === 'POST') {
    // Si la sonda de la tarjeta aún está en marcha (recién arrancado), se espera un poco: la cifra sale bien a la primera.
    void leer().then(async (d) => {
      await esperarSonda(20000);
      json(200, estimarRender(d.proyecto ?? d, {borrador: Boolean(d.proyecto && d.borrador), idioma: d.idioma}));
    }).catch(fallo);
    return;
  }
  if (ruta === '/api/render/estado') return json(200, estadoRender(new URL(req.url, url).searchParams.get('id')) ?? {fase: 'ninguno'});
  // Estado del render en texto plano (lo mismo que salidas/estado-render.txt): para el comando del PC y para leerlo a ojo.
  if (ruta === '/api/render/estado-texto') return res.writeHead(200, {'Content-Type': 'text/plain; charset=utf-8'}).end(estadoTexto());
  if (ruta === '/api/render/cancelar' && req.method === 'POST') {
    void leer().then(async (d) => json(200, (await cancelarRender(d.id)) ?? {fase: 'ninguno'})).catch(fallo);
    return;
  }
  // Versión publicada en GitHub. Se lee con git (y la credencial guardada en el PC), no con raw.githubusercontent.com:
  // así funciona también con el repositorio privado. Sin red o sin credencial: {compilacion: null}, sin aviso.
  if (ruta === '/api/espacio/tle' && req.method === 'GET') {
    return void tleDe(new URL(req.url, url).searchParams.get('grupo') ?? '').then((d) => (d ? json(200, d) : json(404, {error: 'Grupo desconocido'})),
      () => json(500, {error: 'Sin TLE'}));
  }
  if (ruta === '/api/version-remota' && req.method === 'GET') return json(200, versionRemota());
  if (ruta === '/api/abrir-salidas' && req.method === 'POST') {
    // Abre la carpeta del último vídeo (la carpeta de su trabajo) o, si no hay, la de salidas.
    void leer().then(({ruta: rutaVideo}) => fetch(`http://127.0.0.1:${PUERTO}/salud`).then((r) => r.json()).then(({salidas: base}) => {
      const salidas = rutaVideo && existsSync(rutaVideo) ? dirname(rutaVideo) : base;
      const [cmd, args] = process.platform === 'win32' ? ['explorer', [salidas]]
        : process.platform === 'darwin' ? ['open', [salidas]] : ['xdg-open', [salidas]];
      spawn(cmd, args, {stdio: 'ignore', detached: true}).on('error', () => undefined).unref();
      json(200, {salidas});
    })).catch(() => json(500, {error: 'No encuentro la carpeta de salidas'}));
    return;
  }
  // Logo propio del usuario (solo en su ordenador): marca-propia.png en la carpeta de Electric Eye.
  if (ruta === '/marca-propia.png') {
    const propio = join(RAIZ, 'marca-propia.png');
    // Sin logo propio, 204 (sin contenido) y no 404: el editor lo pregunta al abrir y un 404 ensuciaba la consola
    // («Failed to load resource») en todas las instalaciones.
    if (!existsSync(propio)) return res.writeHead(204, {'Cache-Control': 'no-cache'}).end();
    res.writeHead(200, {'Content-Type': 'image/png', 'Cache-Control': 'no-cache'});
    return req.method === 'HEAD' ? res.end() : enviar(propio, res);
  }
  // Relieve fijo: vive en relieve/ (fuera de dist/ para no duplicar ~100 MB en el repositorio).
  if (ruta.startsWith('/relieve/')) {
    const tesela = normalize(join(RELIEVE, ruta.slice('/relieve/'.length)));
    if (tesela.startsWith(RELIEVE + sep) && existsSync(tesela) && statSync(tesela).isFile()) {
      res.writeHead(200, {'Content-Type': tesela.endsWith('.png') ? 'image/png' : 'image/webp', 'Cache-Control': 'max-age=86400'});
      return enviar(tesela, res);
    }
  }
  // Luz del relieve de todos los estilos (servidor/relieve-luz.mjs): Copernicus GLO-30 / Terrarium, sol real, caché.
  if (ruta.startsWith('/luz-relieve/')) {
    const c = rutaPedida(req.url);
    void (c ? teselaLuz(...c) : Promise.resolve(null)).then((b) => {
      if (b) res.writeHead(200, {'Content-Type': 'image/png', 'Cache-Control': 'max-age=86400'}).end(b);
      else res.writeHead(404, {'Cache-Control': 'no-cache'}).end();
    }, () => res.writeHead(500).end());
    return;
  }
  // Luz urbana de noche a escala de región (servidor/luces-teselas.mjs). Fuera de su rango o sin datos: 204.
  if (ruta.startsWith('/luz-urbana/')) {
    // /luz-urbana/z/x/y.png: «luces»; /luz-urbana/sodio/z/x/y.png: el sodio de 2013 de «noche dramática».
    const m = /^\/luz-urbana\/(?:(sodio)\/)?(\d{1,2})\/(\d{1,5})\/(\d{1,5})\.png$/.exec(ruta);
    void (m ? teselaLuzUrbana(+m[2], +m[3], +m[4], m[1] ?? 'luces') : Promise.resolve(null)).then((b) => {
      if (b) res.writeHead(200, {'Content-Type': 'image/png', 'Cache-Control': 'max-age=86400'}).end(b);
      else res.writeHead(204, {'Cache-Control': 'no-cache'}).end();
    }, () => res.writeHead(204).end());
    return;
  }
  // Batimetría del estilo hiperreal (servidor/gebco-teselas.mjs).
  if (ruta.startsWith('/gebco/')) {
    // GEBCO local o, si falta, NOAA (ETOPO 2022) y en último caso AWS, bajo demanda (servidor/gebco-teselas.mjs). Sin nada: 204 + aviso.
    const m = /^\/gebco\/(\d{1,2})\/(\d{1,4})\/(\d{1,4})\.png$/.exec(ruta);
    // Con plazo (teselaGebcoConPlazo): si NOAA tarda, la antepasada guardada ampliada y sin caché; nunca una espera sin fin.
    void (m ? teselaGebcoConPlazo(+m[1], +m[2], +m[3]) : Promise.resolve({png: null})).then(({png: b, respaldo}) => {
      if (b) res.writeHead(200, {'Content-Type': 'image/png', 'Cache-Control': respaldo ? 'no-store' : 'max-age=86400'}).end(b);
      else res.writeHead(204, {'Cache-Control': 'no-cache'}).end();
    }, () => res.writeHead(204).end());
    return;
  }
  // Elevación del sombreado de detalle sin tierra falsa en el mar (servidor/dem-teselas.mjs). Sin Terrarium: 204.
  if (ruta.startsWith('/dem-detalle/')) {
    const m = /^\/dem-detalle\/(\d{1,2})\/(\d{1,5})\/(\d{1,5})\.png$/.exec(ruta);
    void (m ? teselaDem(+m[1], +m[2], +m[3]) : Promise.resolve(null)).then((b) => {
      if (b) res.writeHead(200, {'Content-Type': 'image/png', 'Cache-Control': 'max-age=86400'}).end(b);
      else res.writeHead(204, {'Cache-Control': 'no-cache'}).end();
    }, () => res.writeHead(204).end());
    return;
  }
  // Distancia a la orilla real (OSM) de la costa viva (servidor/costa-teselas.mjs). Sin datos: 204.
  if (ruta.startsWith('/costa/')) {
    const m = /^\/costa\/(\d{1,2})\/(\d{1,5})\/(\d{1,5})\.png$/.exec(ruta);
    void (m ? teselaCosta(+m[1], +m[2], +m[3]) : Promise.resolve(null)).then((b) => {
      if (b) res.writeHead(200, {'Content-Type': 'image/png', 'Cache-Control': 'max-age=86400'}).end(b);
      else res.writeHead(204, {'Cache-Control': 'no-cache'}).end();
    }, () => res.writeHead(204).end());
    return;
  }
  // Textura del estilo Hiperreal (servidor/hiperreal-teselas.mjs): caché fuera del repositorio; lo que falta se pide a EOX
  // (2016, CC BY 4.0) y se guarda. Sin red: 404 y el mapa escala la tesela del nivel de arriba.
  // Cobertura del suelo (ESA WorldCover) pintada por estilo (servidor/cobertura-teselas.mjs).
  if (ruta.startsWith('/cobertura/')) return servirCobertura(req, res);
  // Imagen de alta resolución z15–19 (servidor/imagen-alta.mjs): proveedor y clave en .env; sin configurar, 204.
  if (ruta.startsWith('/imagen-alta/')) return void servirImagenAlta(req, res);
  if (ruta === '/hiperreal/estado') {
    return res.writeHead(200, {'Content-Type': 'application/json', 'Cache-Control': 'no-cache'}).end(JSON.stringify(estadoHiperreal()));
  }
  if (ruta.startsWith('/hiperreal/')) {
    const c = coordenadas(ruta.slice('/hiperreal/'.length));
    void (c ? teselaHiperreal(...c) : Promise.resolve(null)).then((b) => {
      if (b) res.writeHead(200, {'Content-Type': tipoImagen(b), 'Cache-Control': 'max-age=86400'}).end(b);
      // 404 (no transparente): así MapLibre sigue enseñando la tesela padre escalada en vez de un hueco.
      else res.writeHead(404, {'Cache-Control': 'no-cache'}).end();
    });
    return;
  }
  // Capas temáticas (~30 MB): se sirven de public/, sin copia en dist/ dentro del repositorio.
  if (ruta.startsWith('/data/tematicas/')) {
    const capa = normalize(join(TEMATICAS, ruta.slice('/data/tematicas/'.length)));
    if (capa.startsWith(TEMATICAS + sep) && existsSync(capa) && statSync(capa).isFile()) {
      res.writeHead(200, {'Content-Type': TIPOS[extname(capa).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-cache'});
      return enviar(capa, res);
    }
  }
  let archivo = normalize(join(DIST, ruta.endsWith('/') ? `${ruta}index.html` : ruta));
  if (!archivo.startsWith(DIST + sep) && archivo !== DIST) archivo = join(DIST, 'index.html');
  if ((!existsSync(archivo) || statSync(archivo).isDirectory()) && ruta.startsWith('/relieve/')) {
    // Teselas de relieve que no existen (mar, llanura): una imagen transparente, sin errores en el mapa.
    res.writeHead(200, {'Content-Type': 'image/png', 'Cache-Control': 'max-age=86400'}).end(PNG_VACIO);
    return;
  }
  if (!existsSync(archivo) || statSync(archivo).isDirectory()) {
    res.writeHead(404).end('No encontrado');
    return;
  }
  res.writeHead(200, {'Content-Type': TIPOS[extname(archivo).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-cache'});
  enviar(archivo, res);
};
// Ningún error de una petición tumba el servidor (y con él el editor, el render y el chat).
const web = createServer((req, res) => {
  try {
    atender(req, res);
  } catch (e) {
    console.log(`  [web] Error en ${req.method} ${String(req.url).split('?')[0]}: ${e?.message ?? e}`);
    try {
      if (!res.headersSent) res.writeHead(500, {'Content-Type': 'text/plain; charset=utf-8'});
      res.end('Error interno');
    } catch {
      /* conexión cerrada */
    }
  }
});
await new Promise((ok, mal) => {
  web.once('error', mal);
  web.listen(PUERTO_WEB, '127.0.0.1', ok);
});
console.log(`\n  Electric Eye listo: ${url}`);
// Tarjeta gráfica del render, comprobada ya (caché de 7 días): la primera estimación dice la verdad (servidor/render.mjs).
void sondearGpu();
// Renders que quedaron a medias (servidor cerrado o PC reiniciado): siguen solos desde las piezas guardadas en disco.
reanudarPendientes();
abrirNavegador();
console.log('  Deja esta ventana abierta. Si el navegador no se abrió, entra en esa dirección a mano.');
const salud = await fetch(`http://127.0.0.1:${PUERTO}/salud`, {signal: AbortSignal.timeout(3000)}).then((r) => r.json(), () => null);
console.log(salud ? `  Puente con Claude: activo  ·  vídeos y PNG en ${salud.salidas}\n` : '  Puente con Claude: no responde (reinicia la app de Claude).\n');
