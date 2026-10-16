// Servidor local de Electric Eye (puerto 5175).
// - /ws       : la pestaña del editor se conecta aquí y ejecuta órdenes.
// - /rpc      : el conector MCP envía una orden y espera la respuesta del editor.
// - /guardar  : el editor sube vídeos y PNG; se guardan en salidas/.
// - /salud    : comprobación rápida.
import {createServer} from 'node:http';
import {accessSync, constants, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, statSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {basename, dirname, extname, join, resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {WebSocketServer} from 'ws';
import {rutaRetrato} from './retratos.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const PUERTO = Number(process.env.EE_PUERTO ?? 5175);
const CONFIG = join(RAIZ, 'electric-eye.config.json');

const leerConfig = () => {
  try {
    return JSON.parse(readFileSync(CONFIG, 'utf8'));
  } catch {
    return {};
  }
};

/**
 * Carpeta donde se guardan vídeos, PNG y proyectos. Orden de prioridad:
 * variable EE_SALIDAS → electric-eye.config.json → D:\Electric Eye (Carpeta Madre)\Salidas si existe el disco D (Windows) → ./salidas.
 * D: es un USB que puede fallar: se comprueba en CADA guardado. Si no se puede escribir, se guarda en la carpeta
 * local (C:\electric-eye\salidas, es decir, ./salidas) y se avisa; cuando D: vuelve, se vuelve a usar sola.
 */
const ANTIGUA_D = 'D:\\ElectricEye\\salidas';
const NUEVA_D = 'D:\\Electric Eye (Carpeta Madre)\\Salidas';
const ANTIGUO_D = 'D:\\Electric Eye (Carpeta Madre)\\Antiguo';
/** Carpeta local de respaldo (EE_SALIDAS_LOCAL solo para pruebas). */
export const SALIDAS_LOCAL = process.env.EE_SALIDAS_LOCAL ? resolve(process.env.EE_SALIDAS_LOCAL) : join(RAIZ, 'salidas');
/** Último recurso si ni la carpeta local se deja escribir. */
const SALIDAS_TEMPORAL = join(tmpdir(), 'Electric Eye salidas');
// Si D: estaba al arrancar, se sigue prefiriendo aunque luego falle (así se avisa en vez de cambiar en silencio).
const habiaD = process.platform === 'win32' && existsSync('D:\\');
const salidasPorDefecto = () => {
  if (process.env.EE_SALIDAS) return resolve(process.env.EE_SALIDAS);
  const c = leerConfig();
  // La carpeta antigua por defecto pasa a ser "D:\Electric Eye (Carpeta Madre)\Salidas" (se ordena sola al arrancar).
  if (c.salidas && resolve(c.salidas).toLowerCase() !== ANTIGUA_D.toLowerCase()) return resolve(c.salidas);
  if (process.platform === 'win32' && (habiaD || existsSync('D:\\'))) return NUEVA_D;
  return SALIDAS_LOCAL;
};
let salidas = salidasPorDefecto();

/** null si se puede escribir en la carpeta (la crea si hace falta); si no, el motivo. */
const probarCarpeta = (dir) => {
  try {
    mkdirSync(dir, {recursive: true});
    accessSync(dir, constants.W_OK);
    return null;
  } catch (e) {
    return String(e?.code ?? e?.message ?? e);
  }
};
// Carpetas que fallaron hace poco (ruta → {hasta cuándo no se reintenta, motivo}) y aviso vigente para el editor y el chat.
const malas = new Map();
let aviso = null;
let cache = null; // {valor, hasta}: la comprobación cuesta poco, pero una petición la pide varias veces
const REINTENTO_MS = 15000;

/** Carpeta de salidas que se puede usar AHORA: la preferida si responde; si no, la local (y se avisa). */
/** Carpeta de la revisión automática de un vídeo: "<carpeta del vídeo>/Revisión/<nombre del vídeo>". */
export const carpetaRevision = (video) => join(dirname(video), 'Revisión', basename(video, extname(video)));

export const rutaSalidas = () => {
  if (cache && Date.now() < cache.hasta) return cache.valor;
  const candidatas = [...new Set([salidas, SALIDAS_LOCAL, SALIDAS_TEMPORAL])];
  let elegida = null;
  const fallos = [];
  for (const dir of candidatas) {
    const mala = malas.get(dir);
    if (mala && mala.hasta > Date.now()) {
      fallos.push(`${dir}: ${mala.motivo}`);
      continue;
    }
    const fallo = probarCarpeta(dir);
    if (!fallo) {
      elegida = dir;
      break;
    }
    malas.set(dir, {hasta: Date.now() + REINTENTO_MS, motivo: fallo});
    fallos.push(`${dir}: ${fallo}`);
  }
  elegida ??= SALIDAS_LOCAL; // nada se deja escribir: el error saldrá al guardar (y se responde 500, sin caerse)
  if (elegida !== salidas) {
    const texto = `No puedo escribir en ${salidas} (${fallos[0]?.split(': ').pop() ?? 'sin acceso'}). ` +
      `Guardo en ${elegida} hasta que vuelva; luego se usa sola otra vez.`;
    if (aviso?.texto !== texto) console.log(`  ⚠ ${texto}`);
    aviso = {texto, preferida: salidas, usando: elegida, desde: aviso?.desde ?? new Date().toISOString()};
  } else if (aviso) {
    console.log(`  ${salidas} responde otra vez: vuelvo a guardar ahí.`);
    aviso = null;
  }
  cache = {valor: elegida, hasta: Date.now() + 2000};
  return elegida;
};
/** Aviso vigente (null si todo va a la carpeta elegida). */
export const avisoSalidas = () => {
  rutaSalidas();
  return aviso;
};
/** Marca la carpeta en uso como fallida (un guardado dio error) para que la siguiente llamada caiga a la local. */
const marcarFallo = (dir, e) => {
  malas.set(dir, {hasta: Date.now() + REINTENTO_MS, motivo: String(e?.code ?? e?.message ?? e)});
  cache = null;
  console.log(`  ⚠ Falló la escritura en ${dir} (${e?.code ?? e?.message ?? e}).`);
};
/** Ejecuta una escritura en la carpeta de salidas; si falla por el disco, la repite en la de respaldo. */
const conRespaldo = (escribir) => {
  const dir = rutaSalidas();
  try {
    return escribir();
  } catch (e) {
    marcarFallo(dir, e);
    if (rutaSalidas() === dir) throw e;
    return escribir();
  }
};

/** Cambia la carpeta de salida y la recuerda para las próximas veces. */
export const fijarSalidas = (ruta) => {
  const r = resolve(ruta);
  mkdirSync(r, {recursive: true});
  salidas = r;
  malas.delete(r);
  cache = null;
  writeFileSync(CONFIG, JSON.stringify({...leerConfig(), salidas: r}, null, 2));
  return r;
};
// Compatibilidad: valor inicial (usar rutaSalidas() para el valor vigente).
export const SALIDAS = salidas;

// ── Seguridad: solo el editor local puede hablar con el servidor ───────────────────────────────────────
// Antes cualquier web abierta en el navegador podía lanzar el chat, cambiar la carpeta o escribir archivos (CORS *).
// Ahora solo se aceptan peticiones del editor (127.0.0.1:5174 y localhost:5174) o sin origen (el conector MCP,
// scripts). EE_ORIGENES añade otros (separados por comas), p. ej. http://localhost:5173 para "npm run dev".
export const PUERTO_WEB = Number(process.env.EE_PUERTO_WEB ?? 5174);
const ORIGENES = new Set([`http://127.0.0.1:${PUERTO_WEB}`, `http://localhost:${PUERTO_WEB}`,
  ...String(process.env.EE_ORIGENES ?? '').split(',').map((o) => o.trim()).filter(Boolean)]);
/** ¿Viene la petición del editor (o de un programa local sin origen)? */
export const origenPermitido = (req) => !req.headers.origin || ORIGENES.has(req.headers.origin);
/**
 * ¿Va dirigida a este ordenador por su nombre? Frena el "DNS rebinding" (una web que se hace pasar por 127.0.0.1).
 * Sin cabecera Host (HTTP/1.0) se acepta.
 */
export const hostPermitido = (req, puerto) => {
  const h = String(req.headers.host ?? '').toLowerCase();
  return !h || [`127.0.0.1:${puerto}`, `localhost:${puerto}`, `[::1]:${puerto}`].includes(h);
};
/** Cabeceras CORS para la respuesta: solo se nombra el origen si es el del editor. */
export const cabecerasCors = (req) => {
  const o = req?.headers?.origin;
  return {
    ...(o && ORIGENES.has(o) ? {'Access-Control-Allow-Origin': o, Vary: 'Origin'} : {}),
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
};
/** Decodifica una parte de la URL; null si viene mal codificada (antes tumbaba el servidor con URIError). */
export const decodificar = (s) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return null;
  }
};

/** Texto apto para nombre de archivo o carpeta en Windows (sin < > : " / \\ | ? *, sin punto final, sin CON/NUL…). */
export const nombreValido = (s, porDefecto = 'Mapa sin título', largo = 60) => {
  let n = String(s ?? '').normalize('NFC').replace(/(\d):(\d)/g, '$1×$2').replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ')
    .trim().slice(0, largo).replace(/[. ]+$/, '').trim();
  if (!n || /^\.+$/.test(n)) n = porDefecto;
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(n)) n = `${n}_`;
  return n;
};

// ── Salidas: una carpeta por pieza, con nombres que se entienden ──────────────────────
// D:\Electric Eye (Carpeta Madre)\Salidas\
//   2026-10-12 · El bloqueo de Taiwán\
//     El bloqueo de Taiwán · versión 1.mp4      (cada render nuevo suma una versión)
//     El bloqueo de Taiwán · captura 1.png
//     Proyecto (abrir en Electric Eye).mapa.json
// .indice.json (oculto) relaciona el id de cada pieza con su carpeta.
export const ARCHIVO_PROYECTO = 'Proyecto (abrir en Electric Eye).mapa.json';
const carpetaTrabajos = () => rutaSalidas();
const rutaIndice = () => join(carpetaTrabajos(), '.indice.json');
const leerIndice = () => {
  try {
    return JSON.parse(readFileSync(rutaIndice(), 'utf8'));
  } catch {
    return {};
  }
};
const escribirIndice = (indice) => {
  mkdirSync(carpetaTrabajos(), {recursive: true});
  const ruta = rutaIndice();
  if (process.platform === 'win32' && existsSync(ruta)) spawnSync('attrib', ['-h', ruta], {stdio: 'ignore'});
  writeFileSync(ruta, JSON.stringify(indice, null, 2));
  if (process.platform === 'win32') spawnSync('attrib', ['+h', ruta], {stdio: 'ignore'});
};
/** Título apto para nombre de archivo en Windows, conservando tildes y mayúsculas. */
const titulo = (s) => nombreValido(s);
const dos = (n) => String(n).padStart(2, '0');
const fecha = (f) => `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`;
/** Carpeta de la pieza (la crea la primera vez: "2026-10-12 · Título"). */
export const carpetaTrabajo = (id, nombre, creado) => {
  if (!/^[a-z0-9-]{4,40}$/.test(String(id ?? ''))) return rutaSalidas();
  const indice = leerIndice();
  if (indice[id]?.carpeta && existsSync(join(carpetaTrabajos(), indice[id].carpeta))) return join(carpetaTrabajos(), indice[id].carpeta);
  let f = creado ? new Date(creado) : new Date();
  if (Number.isNaN(f.getTime())) f = new Date();
  const base = `${fecha(f)} · ${titulo(nombre)}`;
  let carpeta = base;
  for (let n = 2; existsSync(join(carpetaTrabajos(), carpeta)); n++) carpeta = `${base} (${n})`;
  mkdirSync(join(carpetaTrabajos(), carpeta), {recursive: true});
  indice[id] = {...(indice[id] ?? {}), carpeta, nombre, creado: creado ?? f.toISOString()};
  escribirIndice(indice);
  return join(carpetaTrabajos(), carpeta);
};
/**
 * Nombre claro para un vídeo o PNG dentro de la carpeta de su pieza: "Título · versión 3.mp4". Un borrador rápido
 * (servidor/render.mjs) cuenta aparte, "Título · borrador 1.mp4": no es una versión entregable.
 */
const nombreEnTrabajo = (dir, original, nombre, borrador = false) => {
  const ext = extname(original).toLowerCase() || '.bin';
  const tipo = ext === '.png' || ext === '.jpg' ? 'captura' : borrador ? 'borrador' : 'versión';
  const base = `${titulo(nombre ?? dir.split(/[\\/]/).pop().replace(/^\d{4}-\d\d-\d\d · /, ''))} · ${tipo}`;
  let n = 1;
  while (existsSync(join(dir, `${base} ${n}${ext}`))) n++;
  return `${base} ${n}${ext}`;
};

/**
 * Carpeta dentro de salidas a partir de una ruta relativa ("Escenarios/01 El mundo en 2026"). Cada tramo se limpia
 * para Windows; nunca sale de la carpeta de salidas (sin "..", sin rutas absolutas).
 */
export const carpetaEnSalidas = (relativa) => {
  const tramos = String(relativa ?? '').split(/[\\/]+/).map((t) => t.trim()).filter((t) => t && t !== '.' && t !== '..')
    .map((t) => nombreValido(t, 'Sin nombre', 80)).slice(0, 6);
  const dir = join(rutaSalidas(), ...tramos);
  mkdirSync(dir, {recursive: true});
  return dir;
};

const guardarTrabajo = (p) => {
  const dir = carpetaTrabajo(p.id, p.nombre, p.creado);
  writeFileSync(join(dir, ARCHIVO_PROYECTO), JSON.stringify(p, null, 2));
  const indice = leerIndice();
  indice[p.id] = {...indice[p.id], nombre: p.nombre, ancho: p.ancho, alto: p.alto, duracion: p.duracion,
    elementos: p.elementos?.length ?? 0, creado: p.creado ?? indice[p.id]?.creado, actualizado: new Date().toISOString()};
  escribirIndice(indice);
  return dir;
};

/**
 * Ordena lo que quedó con el esquema antiguo (salidas\trabajos\2026-10-12_17-41_slug con slug-1746.mp4):
 * cada pieza pasa a "Salidas\2026-10-12 · Título" con "Título · versión N.mp4". Lo demás (vídeos sueltos,
 * proyectos/) se mueve a "Antiguo". Solo mueve y renombra dentro del mismo disco: no borra nada.
 */
const ordenarAntiguo = () => {
  const destino = carpetaTrabajos();
  // Nombre anterior de la carpeta madre (sin "(Carpeta Madre)"): se renombra.
  const madre = dirname(NUEVA_D);
  if (destino === NUEVA_D && existsSync('D:\\Electric Eye') && !existsSync(madre)) {
    try {
      renameSync('D:\\Electric Eye', madre);
    } catch (e) {
      console.log(`  No pude renombrar D:\\Electric Eye: ${e.message}`);
    }
  }
  const candidatas = [join(destino, 'trabajos')];
  if (destino === NUEVA_D) candidatas.push(join(ANTIGUA_D, 'trabajos'));
  for (const viejo of candidatas) {
    const rutaViejo = join(viejo, 'indice.json');
    if (!existsSync(rutaViejo)) continue;
    let viejoIndice;
    try {
      viejoIndice = JSON.parse(readFileSync(rutaViejo, 'utf8'));
    } catch {
      continue;
    }
    mkdirSync(destino, {recursive: true});
    for (const [id, t] of Object.entries(viejoIndice)) {
      const origen = t?.carpeta && join(viejo, t.carpeta);
      if (!origen || !existsSync(origen)) continue;
      try {
        const dir = carpetaTrabajo(id, t.nombre, t.creado);
        const archivos = readdirSync(origen).map((f) => ({f, m: statSync(join(origen, f)).mtimeMs})).sort((a, b) => a.m - b.m);
        for (const {f} of archivos) {
          const nuevo = f === 'proyecto.mapa.json' ? ARCHIVO_PROYECTO
            : /\.(mp4|webm|png|jpg)$/i.test(f) ? nombreEnTrabajo(dir, f, t.nombre) : f;
          renameSync(join(origen, f), join(dir, nuevo));
        }
        const actual = leerIndice();
        actual[id] = {...t, ...actual[id], carpeta: actual[id].carpeta};
        escribirIndice(actual);
        if (readdirSync(origen).length === 0) rmdirSync(origen);
      } catch (e) {
        console.log(`  No pude ordenar ${t.carpeta}: ${e.message}`);
      }
    }
    renameSync(rutaViejo, `${rutaViejo}.ordenado`);
    console.log(`  Ordené tus trabajos anteriores en ${destino}`);
  }
  // Restos del esquema antiguo dentro de la misma carpeta (trabajos/, proyectos/, vídeos sueltos) → "Antiguo".
  if (existsSync(join(destino, 'trabajos'))) {
    const antiguo = destino === NUEVA_D ? ANTIGUO_D : join(destino, 'Antiguo');
    for (const f of readdirSync(destino)) {
      if (f === 'trabajos' || f === 'proyectos' || /\.(mp4|webm|png|jpg|json)$/i.test(f) && !f.startsWith('.')) {
        try {
          mkdirSync(antiguo, {recursive: true});
          renameSync(join(destino, f), join(antiguo, f));
        } catch (e) {
          console.log(`  No pude mover ${f}: ${e.message}`);
        }
      }
    }
  }
  // Lo que quede en la carpeta antigua por defecto (D:\ElectricEye) va a "D:\Electric Eye (Carpeta Madre)\Antiguo": un solo sitio.
  if (destino === NUEVA_D && existsSync(ANTIGUA_D)) {
    try {
      mkdirSync(ANTIGUO_D, {recursive: true});
      renameSync(ANTIGUA_D, join(ANTIGUO_D, 'salidas de antes'));
      const raizVieja = dirname(ANTIGUA_D);
      if (readdirSync(raizVieja).length === 0) rmdirSync(raizVieja);
      else renameSync(raizVieja, join(ANTIGUO_D, 'ElectricEye'));
    } catch (e) {
      console.log(`  No pude mover ${ANTIGUA_D}: ${e.message}`);
    }
  }
  if (destino === NUEVA_D) {
    const leeme = join(dirname(NUEVA_D), 'LÉEME.txt');
    if (!existsSync(leeme)) {
      writeFileSync(leeme, [
        'ELECTRIC EYE · Carpeta de salidas',
        '',
        'Salidas\\   Un mapa = una carpeta: "2026-10-12 · El bloqueo de Taiwán".',
        '            Dentro: "Título · versión 1.mp4", "versión 2"... (cada render suma una versión),',
        '            "Título · captura 1.png" y "Proyecto (abrir en Electric Eye).mapa.json".',
        '            La versión con el número más alto es la última.',
        'Antiguo\\   Lo que había antes de ordenar. Se puede borrar cuando quieras.',
        '',
        'El programa no vive aquí: se abre con el icono "Electric Eye" del escritorio.',
        '',
      ].join('\r\n'));
    }
  }
};

// Límite del cuerpo: un vídeo 4K largo cabe de sobra; algo mayor es un error o un abuso.
const MAX_CUERPO = 4 * 1024 * 1024 * 1024;
const leerCuerpo = (req) => new Promise((ok, mal) => {
  const partes = [];
  let total = 0;
  req.on('data', (c) => {
    total += c.length;
    if (total > MAX_CUERPO) {
      mal(new Error('Archivo demasiado grande'));
      req.destroy();
      return;
    }
    partes.push(c);
  });
  req.on('end', () => ok(Buffer.concat(partes)));
  req.on('error', mal);
});
const leerJson = async (req) => JSON.parse((await leerCuerpo(req)).toString('utf8'));

const responder = (res, codigo, datos) => {
  if (res.headersSent) return void res.end();
  res.writeHead(codigo, {'Content-Type': 'application/json; charset=utf-8', ...cabecerasCors(res.req)});
  res.end(JSON.stringify(datos));
};

/** Busca el proyecto guardado de un trabajo en la carpeta en uso y, si no, en las otras (D: y la local). */
const buscarProyecto = (id) => {
  for (const raiz of [...new Set([rutaSalidas(), salidas, SALIDAS_LOCAL])]) {
    let t;
    try {
      t = JSON.parse(readFileSync(join(raiz, '.indice.json'), 'utf8'))[id];
    } catch {
      continue;
    }
    const carpeta = t?.carpeta && join(raiz, t.carpeta);
    const archivo = carpeta && [ARCHIVO_PROYECTO, 'proyecto.mapa.json'].map((f) => join(carpeta, f)).find((f) => existsSync(f));
    if (archivo) return archivo;
  }
  return null;
};

export const iniciarPuente = () => new Promise((ok, mal) => {
  try {
    ordenarAntiguo();
  } catch (e) {
    console.log(`  No pude ordenar las salidas antiguas: ${e.message}`);
  }
  let editor = null; // última pestaña conectada
  const pendientes = new Map();

  const atender = async (req, res) => {
    // Solo el editor local: otra web abierta en el navegador no puede usar el servidor.
    if (!hostPermitido(req, PUERTO) || !origenPermitido(req)) return responder(res, 403, {ok: false, error: 'Origen no permitido'});
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${PUERTO}`);
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cabecerasCors(req));
      res.end();
      return;
    }
    if (url.pathname === '/salud') {
      return responder(res, 200, {ok: true, editor: Boolean(editor), salidas: rutaSalidas(), preferida: salidas, aviso: avisoSalidas()});
    }
    // Retrato de un líder (Wikidata + Commons, con licencia y autor): ?nombre=… | ?pais=USA&cargo=jefe-estado | ?qid=…
    if (url.pathname === '/retrato' && req.method === 'GET') return rutaRetrato(url, res, cabecerasCors(req));

    if (url.pathname === '/config' && req.method === 'POST') {
      try {
        const {salidas: nueva} = await leerJson(req);
        if (!nueva || typeof nueva !== 'string') throw new Error('falta la ruta');
        return responder(res, 200, {ok: true, salidas: fijarSalidas(nueva)});
      } catch (e) {
        return responder(res, 400, {ok: false, error: `No se pudo usar esa carpeta: ${e.message}`});
      }
    }

    if (url.pathname === '/trabajos' && req.method === 'GET') {
      const lista = Object.entries(leerIndice()).filter(([, t]) => t?.actualizado && t.carpeta)
        .map(([id, t]) => ({id, ...t, carpeta: join(carpetaTrabajos(), t.carpeta)}))
        .sort((a, b) => String(b.actualizado).localeCompare(String(a.actualizado)));
      return responder(res, 200, lista);
    }
    if (url.pathname === '/trabajos' && req.method === 'POST') {
      let p;
      try {
        p = await leerJson(req);
      } catch {
        return responder(res, 400, {error: 'JSON no válido'});
      }
      if (!/^[a-z0-9-]{4,40}$/.test(String(p?.id ?? ''))) return responder(res, 400, {error: 'Proyecto sin id'});
      // Guardado automático: D: se comprueba cada vez; si falla, va a la carpeta local y se avisa.
      const carpeta = conRespaldo(() => guardarTrabajo(p));
      return responder(res, 200, {carpeta, aviso: avisoSalidas()});
    }
    if (url.pathname.startsWith('/trabajos/') && req.method === 'GET') {
      const id = decodificar(url.pathname.slice('/trabajos/'.length));
      if (id === null) return responder(res, 400, {error: 'Dirección mal codificada'});
      const archivo = buscarProyecto(id);
      if (!archivo) return responder(res, 404, {error: 'No existe ese trabajo'});
      const datos = readFileSync(archivo);
      res.writeHead(200, {'Content-Type': 'application/json; charset=utf-8', ...cabecerasCors(req)});
      return res.end(datos);
    }

    if (url.pathname === '/guardar' && req.method === 'POST') {
      // Primero el archivo entero en memoria: si D: falla al escribir, se puede repetir en la carpeta local.
      const cuerpo = await leerCuerpo(req);
      const q = url.searchParams;
      const original = (q.get('nombre') ?? 'archivo').replace(/[^\w.\- ]+/g, '_');
      const ruta = conRespaldo(() => {
        let dir;
        let nombre = original;
        if (q.has('carpeta')) {
          // Render por lotes (escenarios): carpeta y nombre fijos, "Escenarios/01 Título/Título · Horizontal.mp4".
          dir = carpetaEnSalidas(q.get('carpeta'));
          nombre = `${nombreValido(q.get('archivo') ?? original.replace(/\.[^.]+$/, ''), 'Vídeo', 120)}${extname(original).toLowerCase() || '.bin'}`;
        } else {
          // Con trabajo, el archivo va a la carpeta de esa pieza con un nombre claro; sin él, a la carpeta de salidas.
          const trabajo = q.get('trabajo');
          dir = trabajo ? carpetaTrabajo(trabajo, q.get('titulo'), q.get('creado')) : rutaSalidas();
          mkdirSync(dir, {recursive: true});
          if (trabajo && dir !== rutaSalidas()) nombre = nombreEnTrabajo(dir, nombre, q.get('titulo'), q.get('tipo') === 'borrador');
        }
        const destino = join(dir, nombre);
        // Se escribe aparte y se renombra: un fallo a medias no deja un vídeo cortado con el nombre bueno.
        const parcial = `${destino}.parcial`;
        writeFileSync(parcial, cuerpo);
        renameSync(parcial, destino);
        return destino;
      });
      return responder(res, 200, {ruta, aviso: avisoSalidas()});
    }

    // Revisión automática: hojas de contacto e informe del render, en "Revisión/<nombre del vídeo>/" junto al vídeo.
    if (url.pathname === '/revision' && req.method === 'POST') {
      const cuerpo = await leerCuerpo(req);
      const video = resolve(url.searchParams.get('video') ?? '');
      const archivo = (url.searchParams.get('archivo') ?? '').replace(/[^\w.\- ]+/g, '_');
      if (!existsSync(video) || !archivo || !/\.(jpg|json)$/.test(archivo)) return responder(res, 400, {error: 'Vídeo o archivo no válido'});
      // sub: solo «Fotogramas» (cada fotograma suelto); nada de rutas arbitrarias.
      const dir = url.searchParams.get('sub') === 'Fotogramas' ? join(carpetaRevision(video), 'Fotogramas') : carpetaRevision(video);
      mkdirSync(dir, {recursive: true});
      writeFileSync(join(dir, archivo), cuerpo);
      return responder(res, 200, {ruta: join(dir, archivo)});
    }

    if (url.pathname === '/rpc' && req.method === 'POST') {
      let orden;
      try {
        orden = await leerJson(req);
      } catch {
        return responder(res, 400, {ok: false, error: 'JSON no válido'});
      }
      if (!editor || editor.readyState !== 1) {
        return responder(res, 409, {ok: false, error: 'El editor de Electric Eye no está abierto. Arráncalo con "npm run iniciar" (o Iniciar Electric Eye.bat) y deja la pestaña abierta.'});
      }
      const id = randomUUID();
      const limite = Number(orden.limiteMs ?? 120000) || 120000;
      const respuesta = await new Promise((fin) => {
        const reloj = setTimeout(() => {
          pendientes.delete(id);
          fin({ok: false, error: `El editor no respondió en ${Math.round(limite / 1000)} s`});
        }, limite);
        pendientes.set(id, (r) => {
          clearTimeout(reloj);
          fin(r);
        });
        try {
          editor.send(JSON.stringify({id, accion: orden.accion, datos: orden.datos ?? {}}));
        } catch (e) {
          pendientes.delete(id);
          clearTimeout(reloj);
          fin({ok: false, error: `No pude hablar con el editor: ${e.message}`});
        }
      });
      return responder(res, respuesta.ok ? 200 : 500, respuesta);
    }
    responder(res, 404, {ok: false, error: 'Ruta desconocida'});
  };

  // Ningún error de una petición (disco que falla, JSON roto, dirección mal codificada) puede tumbar el servidor:
  // antes una promesa rechazada sin capturar cerraba Node y, con él, el editor, el render y el chat.
  const servidor = createServer((req, res) => {
    atender(req, res).catch((e) => {
      console.log(`  [puente] Error en ${req.method} ${String(req.url).split('?')[0]}: ${e?.message ?? e}`);
      try {
        responder(res, 500, {ok: false, error: `El servidor local no pudo hacerlo: ${e?.message ?? e}`});
      } catch {
        /* conexión ya cerrada */
      }
    });
  });

  // La pestaña del editor se conecta desde 127.0.0.1:5174; otra web no puede colarse por el WebSocket.
  const wss = new WebSocketServer({server: servidor, path: '/ws',
    verifyClient: ({req}) => origenPermitido(req) && hostPermitido(req, PUERTO)});
  wss.on('connection', (ws) => {
    editor = ws;
    ws.on('error', () => undefined);
    ws.on('message', (m) => {
      let msg;
      try {
        msg = JSON.parse(String(m));
      } catch {
        return;
      }
      const fin = msg.id && pendientes.get(msg.id);
      if (fin) {
        pendientes.delete(msg.id);
        fin(msg);
      }
    });
    ws.on('close', () => {
      if (editor === ws) editor = null;
    });
  });

  // El WebSocketServer repite los errores del servidor HTTP; sin este oyente, un puerto ocupado tumbaba el proceso
  // en vez de rechazar la promesa (y el editor no llegaba a abrirse).
  wss.on('error', () => undefined);
  servidor.once('error', mal);
  servidor.listen(PUERTO, '127.0.0.1', () => ok(servidor));
});

/** ¿Hay ya un puente escuchando (por ejemplo, lanzado por "npm run iniciar")? */
export const puenteActivo = async () => {
  try {
    // Con límite: un proceso colgado en el puerto no debe dejar el arranque esperando para siempre.
    const r = await fetch(`http://127.0.0.1:${PUERTO}/salud`, {signal: AbortSignal.timeout(2000)});
    return r.ok;
  } catch {
    return false;
  }
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  iniciarPuente().then(() => console.log(`Electric Eye · puente en http://127.0.0.1:${PUERTO} · salidas en ${rutaSalidas()}`));
}
