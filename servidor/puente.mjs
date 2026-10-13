// Servidor local de Electric Eye (puerto 5175).
// - /ws       : la pestaña del editor se conecta aquí y ejecuta órdenes.
// - /rpc      : el conector MCP envía una orden y espera la respuesta del editor.
// - /guardar  : el editor sube vídeos y PNG; se guardan en salidas/.
// - /salud    : comprobación rápida.
import {createServer} from 'node:http';
import {existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, statSync, writeFileSync} from 'node:fs';
import {dirname, extname, join, resolve} from 'node:path';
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
 */
const ANTIGUA_D = 'D:\\ElectricEye\\salidas';
const NUEVA_D = 'D:\\Electric Eye (Carpeta Madre)\\Salidas';
const ANTIGUO_D = 'D:\\Electric Eye (Carpeta Madre)\\Antiguo';
const salidasPorDefecto = () => {
  if (process.env.EE_SALIDAS) return resolve(process.env.EE_SALIDAS);
  const c = leerConfig();
  // La carpeta antigua por defecto pasa a ser "D:\Electric Eye (Carpeta Madre)\Salidas" (se ordena sola al arrancar).
  if (c.salidas && resolve(c.salidas).toLowerCase() !== ANTIGUA_D.toLowerCase()) return resolve(c.salidas);
  if (process.platform === 'win32' && existsSync('D:\\')) return NUEVA_D;
  return join(RAIZ, 'salidas');
};
let salidas = salidasPorDefecto();
export const rutaSalidas = () => salidas;

/** Cambia la carpeta de salida y la recuerda para las próximas veces. */
export const fijarSalidas = (ruta) => {
  const r = resolve(ruta);
  mkdirSync(r, {recursive: true});
  salidas = r;
  writeFileSync(CONFIG, JSON.stringify({...leerConfig(), salidas: r}, null, 2));
  return r;
};
// Compatibilidad: valor inicial (usar rutaSalidas() para el valor vigente).
export const SALIDAS = salidas;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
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
const titulo = (s) => String(s || 'Mapa sin título').replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ')
  .trim().replace(/[. ]+$/, '').slice(0, 60) || 'Mapa sin título';
const dos = (n) => String(n).padStart(2, '0');
const fecha = (f) => `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`;
/** Carpeta de la pieza (la crea la primera vez: "2026-10-12 · Título"). */
export const carpetaTrabajo = (id, nombre, creado) => {
  if (!/^[a-z0-9-]{4,40}$/.test(String(id ?? ''))) return rutaSalidas();
  const indice = leerIndice();
  if (indice[id]?.carpeta && existsSync(join(carpetaTrabajos(), indice[id].carpeta))) return join(carpetaTrabajos(), indice[id].carpeta);
  const f = creado ? new Date(creado) : new Date();
  const base = `${fecha(f)} · ${titulo(nombre)}`;
  let carpeta = base;
  for (let n = 2; existsSync(join(carpetaTrabajos(), carpeta)); n++) carpeta = `${base} (${n})`;
  mkdirSync(join(carpetaTrabajos(), carpeta), {recursive: true});
  indice[id] = {...(indice[id] ?? {}), carpeta, nombre, creado: creado ?? f.toISOString()};
  escribirIndice(indice);
  return join(carpetaTrabajos(), carpeta);
};
/** Nombre claro para un vídeo o PNG dentro de la carpeta de su pieza: "Título · versión 3.mp4". */
const nombreEnTrabajo = (dir, original, nombre) => {
  const ext = extname(original).toLowerCase() || '.bin';
  const tipo = ext === '.png' || ext === '.jpg' ? 'captura' : 'versión';
  const base = `${titulo(nombre ?? dir.split(/[\\/]/).pop().replace(/^\d{4}-\d\d-\d\d · /, ''))} · ${tipo}`;
  let n = 1;
  while (existsSync(join(dir, `${base} ${n}${ext}`))) n++;
  return `${base} ${n}${ext}`;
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

const leerCuerpo = (req) => new Promise((ok, mal) => {
  const partes = [];
  req.on('data', (c) => partes.push(c));
  req.on('end', () => ok(Buffer.concat(partes)));
  req.on('error', mal);
});

const responder = (res, codigo, datos) => {
  res.writeHead(codigo, {'Content-Type': 'application/json; charset=utf-8', ...cors});
  res.end(JSON.stringify(datos));
};

export const iniciarPuente = () => new Promise((ok, mal) => {
  try {
    ordenarAntiguo();
  } catch (e) {
    console.log(`  No pude ordenar las salidas antiguas: ${e.message}`);
  }
  let editor = null; // última pestaña conectada
  const pendientes = new Map();

  const servidor = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${PUERTO}`);
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors);
      res.end();
      return;
    }
    if (url.pathname === '/salud') return responder(res, 200, {ok: true, editor: Boolean(editor), salidas: rutaSalidas()});
    // Retrato de un líder (Wikidata + Commons, con licencia y autor): ?nombre=… | ?pais=USA&cargo=jefe-estado | ?qid=…
    if (url.pathname === '/retrato' && req.method === 'GET') return rutaRetrato(url, res, cors);

    if (url.pathname === '/config' && req.method === 'POST') {
      try {
        const {salidas: nueva} = JSON.parse((await leerCuerpo(req)).toString('utf8'));
        return responder(res, 200, {ok: true, salidas: fijarSalidas(nueva)});
      } catch (e) {
        return responder(res, 400, {ok: false, error: `No se pudo usar esa carpeta: ${e.message}`});
      }
    }

    if (url.pathname === '/trabajos' && req.method === 'GET') {
      const lista = Object.entries(leerIndice()).filter(([, t]) => t.actualizado)
        .map(([id, t]) => ({id, ...t, carpeta: join(carpetaTrabajos(), t.carpeta)}))
        .sort((a, b) => String(b.actualizado).localeCompare(String(a.actualizado)));
      return responder(res, 200, lista);
    }
    if (url.pathname === '/trabajos' && req.method === 'POST') {
      const p = JSON.parse((await leerCuerpo(req)).toString('utf8'));
      if (!/^[a-z0-9-]{4,40}$/.test(String(p?.id ?? ''))) return responder(res, 400, {error: 'Proyecto sin id'});
      return responder(res, 200, {carpeta: guardarTrabajo(p)});
    }
    if (url.pathname.startsWith('/trabajos/') && req.method === 'GET') {
      const id = decodeURIComponent(url.pathname.slice('/trabajos/'.length));
      const t = leerIndice()[id];
      const carpeta = t?.carpeta && join(carpetaTrabajos(), t.carpeta);
      const archivo = carpeta && [ARCHIVO_PROYECTO, 'proyecto.mapa.json'].map((f) => join(carpeta, f)).find((f) => existsSync(f));
      if (!archivo || !existsSync(archivo)) return responder(res, 404, {error: 'No existe ese trabajo'});
      res.writeHead(200, {'Content-Type': 'application/json; charset=utf-8', ...cors});
      return res.end(readFileSync(archivo));
    }

    if (url.pathname === '/guardar' && req.method === 'POST') {
      let nombre = (url.searchParams.get('nombre') ?? 'archivo').replace(/[^\w.\- ]+/g, '_');
      // Con trabajo, el archivo va a la carpeta de esa pieza con un nombre claro; sin él, a la carpeta de salidas.
      const trabajo = url.searchParams.get('trabajo');
      const dir = trabajo ? carpetaTrabajo(trabajo, url.searchParams.get('titulo'), url.searchParams.get('creado')) : rutaSalidas();
      mkdirSync(dir, {recursive: true});
      if (trabajo && dir !== rutaSalidas()) nombre = nombreEnTrabajo(dir, nombre, url.searchParams.get('titulo'));
      const ruta = join(dir, nombre);
      writeFileSync(ruta, await leerCuerpo(req));
      return responder(res, 200, {ruta});
    }

    if (url.pathname === '/rpc' && req.method === 'POST') {
      let orden;
      try {
        orden = JSON.parse((await leerCuerpo(req)).toString('utf8'));
      } catch {
        return responder(res, 400, {ok: false, error: 'JSON no válido'});
      }
      if (!editor || editor.readyState !== 1) {
        return responder(res, 409, {ok: false, error: 'El editor de Electric Eye no está abierto. Arráncalo con "npm run iniciar" (o Iniciar Electric Eye.bat) y deja la pestaña abierta.'});
      }
      const id = randomUUID();
      const limite = Number(orden.limiteMs ?? 120000);
      const respuesta = await new Promise((fin) => {
        const reloj = setTimeout(() => {
          pendientes.delete(id);
          fin({ok: false, error: `El editor no respondió en ${Math.round(limite / 1000)} s`});
        }, limite);
        pendientes.set(id, (r) => {
          clearTimeout(reloj);
          fin(r);
        });
        editor.send(JSON.stringify({id, accion: orden.accion, datos: orden.datos ?? {}}));
      });
      return responder(res, respuesta.ok ? 200 : 500, respuesta);
    }
    responder(res, 404, {ok: false, error: 'Ruta desconocida'});
  });

  const wss = new WebSocketServer({server: servidor, path: '/ws'});
  wss.on('connection', (ws) => {
    editor = ws;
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
