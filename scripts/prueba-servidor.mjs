// Prueba del servidor a prueba de fallos, sin tarjeta gráfica, sin navegador y sin red:
// - una carpeta de salidas que no se deja escribir (USB D: que falla) no tumba el servidor: cae a la local y avisa;
// - una dirección mal codificada da 400 (antes cerraba Node);
// - CORS y WebSocket rechazan otros orígenes;
// - la cola de render responde, encola lotes y guarda en Escenarios/<NN Nombre>/<Nombre> · Horizontal|Vertical;
// - cancelar mientras se prepara cancela de verdad; el vigilante corta un render colgado y la cola sigue;
// - actualizar.mjs en simulación (y sin red) no toca .git; con remoto local guarda los cambios con stash.
// Arranca servidor/iniciar.mjs en puertos libres con el render simulado (EE_RENDER_SIMULADO).
//   node scripts/prueba-servidor.mjs
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync} from 'node:fs';
import {createServer, request} from 'node:http';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import WebSocket from 'ws';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TMP = mkdtempSync(join(tmpdir(), 'ee-prueba-servidor-'));
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

let fallos = 0;
const caso = async (nombre, fn) => {
  try {
    await fn();
    console.log(`  ok   ${nombre}`);
  } catch (e) {
    fallos++;
    console.log(`  FALLO ${nombre}\n        ${String(e?.stack ?? e).split('\n').slice(0, 4).join('\n        ')}`);
  }
};

/** Un puerto libre de este ordenador (así la prueba no choca con un Electric Eye abierto en 5174/5175). */
const puertoLibre = () => new Promise((ok) => {
  const s = createServer();
  s.listen(0, '127.0.0.1', () => {
    const {port} = s.address();
    s.close(() => ok(port));
  });
});
const WEB = await puertoLibre();
const PUENTE = await puertoLibre();
const ORIGEN = `http://127.0.0.1:${WEB}`;
const MALO = 'http://malo.example';

// Carpeta de salidas imposible: un archivo en medio de la ruta (ENOTDIR en Linux, Windows y macOS, también como root).
writeFileSync(join(TMP, 'soy-un-archivo'), 'x');
const SALIDAS_ROTAS = join(TMP, 'soy-un-archivo', 'Salidas');
const LOCAL = join(TMP, 'salidas-local');

const registro = [];
const servidor = spawn(process.execPath, [join(RAIZ, 'servidor', 'iniciar.mjs')], {
  cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'],
  env: {...process.env, EE_PUERTO: String(PUENTE), EE_PUERTO_WEB: String(WEB), EE_SALIDAS: SALIDAS_ROTAS, EE_SALIDAS_LOCAL: LOCAL,
    EE_SIN_NAVEGADOR: '1', EE_RENDER_SIMULADO: '120', EE_RENDER_SIMULADO_PREPARAR: '700', EE_RENDER_SIN_PROGRESO_S: '3', EE_RENDER_PAUSA_REINTENTO_MS: '400'},
});
servidor.stdout.on('data', (t) => registro.push(String(t)));
servidor.stderr.on('data', (t) => registro.push(String(t)));
const vivo = () => servidor.exitCode === null && servidor.signalCode === null;

const pedir = (puerto, ruta, {metodo = 'GET', origen, cuerpo, cabeceras = {}} = {}) => fetch(`http://127.0.0.1:${puerto}${ruta}`, {
  method: metodo, headers: {...(origen ? {Origin: origen} : {}), ...(cuerpo !== undefined ? {'Content-Type': 'application/json'} : {}), ...cabeceras},
  body: cuerpo === undefined ? undefined : typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
});
/** Petición cruda (fetch no deja tocar Host ni manda rutas sin normalizar). */
const cruda = (puerto, ruta, cabeceras = {}) => new Promise((ok, mal) => {
  const r = request({host: '127.0.0.1', port: puerto, path: ruta, headers: cabeceras}, (res) => {
    res.resume();
    res.on('end', () => ok({status: res.statusCode, headers: res.headers}));
  });
  r.on('error', mal);
  r.end();
});
const proyecto = (nombre, ancho, alto, extra = {}) => ({version: 1, esquema: 2, id: `prueba-${Math.random().toString(36).slice(2, 8)}`,
  nombre, ancho, alto, fps: 10, duracion: 1, estilo: 'atlas', opciones: {}, camara: [], elementos: [], ...extra});
const estado = async (id) => (await pedir(WEB, `/api/render/estado?id=${id}`)).json();
const hasta = async (fn, ms = 20000, paso = 100) => {
  const fin = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > fin) throw new Error(`no ocurrió en ${ms} ms`);
    await esperar(paso);
  }
};
const terminado = (id, ms) => hasta(async () => {
  const t = await estado(id);
  return ['listo', 'error', 'cancelado'].includes(t.fase) ? t : null;
}, ms);

try {
  await hasta(async () => (await pedir(PUENTE, '/salud').catch(() => null))?.ok && (await pedir(WEB, '/').catch(() => null))?.ok, 30000, 250);
  console.log(`Servidor de prueba en ${ORIGEN} (puente ${PUENTE}) · salidas rotas: ${SALIDAS_ROTAS}`);

  await caso('carpeta de salidas no escribible: el guardado va a la local, avisa y el servidor sigue vivo', async () => {
    const p = proyecto('Prueba de guardado', 1920, 1080);
    const r = await pedir(PUENTE, '/trabajos', {metodo: 'POST', origen: ORIGEN, cuerpo: p});
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.ok(j.carpeta.startsWith(LOCAL), `carpeta ${j.carpeta}`);
    assert.ok(existsSync(join(j.carpeta, 'Proyecto (abrir en Electric Eye).mapa.json')));
    assert.match(j.aviso?.texto ?? '', /No puedo escribir/);
    const salud = await (await pedir(PUENTE, '/salud')).json();
    assert.equal(salud.salidas, LOCAL);
    assert.ok(salud.aviso);
    // Se puede volver a abrir y el editor lo encuentra.
    const abierto = await pedir(PUENTE, `/trabajos/${p.id}`, {origen: ORIGEN});
    assert.equal(abierto.status, 200);
    // Un PNG suelto también cae a la local.
    const g = await (await pedir(PUENTE, '/guardar?nombre=foto.png', {metodo: 'POST', origen: ORIGEN, cuerpo: 'png'})).json();
    assert.ok(g.ruta.startsWith(LOCAL));
    assert.ok(vivo(), 'el servidor se cayó');
  });

  await caso('JSON roto en /trabajos da 400 y no tumba el servidor', async () => {
    const r = await pedir(PUENTE, '/trabajos', {metodo: 'POST', origen: ORIGEN, cuerpo: '{roto'});
    assert.equal(r.status, 400);
    assert.ok(vivo());
  });

  await caso('URI mal codificada da 400 (puente y editor)', async () => {
    assert.equal((await cruda(PUENTE, '/trabajos/%E0%A4%A')).status, 400);
    assert.equal((await cruda(WEB, '/%E0%A4%A')).status, 400);
    assert.equal((await cruda(WEB, '/api/render/%E0%A4%A')).status, 400);
    await esperar(200);
    assert.ok(vivo(), 'el servidor se cayó');
  });

  await caso('CORS: otro origen se rechaza (403) y no recibe Access-Control-Allow-Origin', async () => {
    const config = join(RAIZ, 'electric-eye.config.json');
    const antes = existsSync(config) ? readFileSync(config, 'utf8') : null;
    const r = await pedir(PUENTE, '/config', {metodo: 'POST', origen: MALO, cuerpo: {salidas: join(TMP, 'intruso')}});
    assert.equal(r.status, 403);
    assert.equal(r.headers.get('access-control-allow-origin'), null);
    assert.equal(existsSync(config) ? readFileSync(config, 'utf8') : null, antes, 'cambió la configuración');
    assert.equal((await pedir(PUENTE, '/guardar?nombre=x.png', {metodo: 'POST', origen: MALO, cuerpo: 'x'})).status, 403);
    const pre = await pedir(PUENTE, '/trabajos', {metodo: 'OPTIONS', origen: MALO});
    assert.equal(pre.status, 403);
    assert.equal((await pedir(WEB, '/api/chat', {metodo: 'POST', origen: MALO, cuerpo: {mensaje: 'hola'}})).status, 403);
    assert.equal((await pedir(WEB, '/api/render', {metodo: 'POST', origen: MALO, cuerpo: {proyecto: proyecto('x', 10, 10)}})).status, 403);
    // DNS rebinding: una web que se hace pasar por 127.0.0.1 llega con otro Host.
    assert.equal((await cruda(PUENTE, '/salud', {Host: `malo.example:${PUENTE}`})).status, 403);
  });

  await caso('CORS: el editor (127.0.0.1 y localhost) sí entra', async () => {
    const pre = await pedir(PUENTE, '/trabajos', {metodo: 'OPTIONS', origen: ORIGEN});
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get('access-control-allow-origin'), ORIGEN);
    const l = await pedir(PUENTE, '/salud', {origen: `http://localhost:${WEB}`});
    assert.equal(l.headers.get('access-control-allow-origin'), `http://localhost:${WEB}`);
    assert.equal((await pedir(WEB, '/api/render/cola', {origen: ORIGEN})).status, 200);
  });

  await caso('WebSocket: solo se conecta el editor', async () => {
    const conectar = (origin) => new Promise((ok) => {
      const ws = new WebSocket(`ws://127.0.0.1:${PUENTE}/ws`, {origin});
      ws.on('open', () => {
        ws.close();
        ok(true);
      });
      ws.on('error', () => ok(false));
    });
    assert.equal(await conectar(MALO), false);
    assert.equal(await conectar(ORIGEN), true);
  });

  await caso('estimación: desenfoque de movimiento ×2,2 vistas de media (N adaptativo); sin tarjeta, cifra prudente y aviso', async () => {
    const sin = await (await pedir(WEB, '/api/render/estimar', {metodo: 'POST', origen: ORIGEN, cuerpo: {proyecto: proyecto('e', 1920, 1080, {duracion: 30})}})).json();
    const con = await (await pedir(WEB, '/api/render/estimar', {metodo: 'POST', origen: ORIGEN,
      cuerpo: {proyecto: proyecto('e', 1920, 1080, {duracion: 30, opciones: {desenfoqueMovimiento: true}})}})).json();
    assert.equal(sin.vistas, 1);
    assert.equal(con.vistas, 2.2);
    assert.ok(con.segundos > sin.segundos * 1.5, `${con.segundos} frente a ${sin.segundos}`);
    const {estimarRender} = await import('../servidor/render.mjs');
    const sw = estimarRender(proyecto('e', 1920, 1080, {duracion: 30}), {gpu: false});
    const hw = estimarRender(proyecto('e', 1920, 1080, {duracion: 30}), {gpu: true});
    assert.equal(sw.gpu, false);
    assert.ok(sw.avisos.some((a) => /Sin tarjeta/.test(a)));
    assert.ok(!hw.avisos.some((a) => /Sin tarjeta/.test(a)));
    assert.ok(sw.segundos > hw.segundos, `sin tarjeta debería tardar más (${sw.segundos} frente a ${hw.segundos})`);
  });

  await caso('compatibilidad: /api/render y /api/render/estado como antes', async () => {
    const t = await (await pedir(WEB, '/api/render', {metodo: 'POST', origen: ORIGEN, cuerpo: {proyecto: proyecto('Suelto', 640, 360), anchoCss: 960}})).json();
    assert.ok(t.id);
    assert.ok(t.estimado?.texto);
    const fin = await terminado(t.id);
    assert.equal(fin.fase, 'listo', fin.error);
    assert.ok(existsSync(fin.ruta), fin.ruta);
    assert.ok(fin.ruta.startsWith(LOCAL));
    assert.match(fin.aviso ?? '', /No puedo escribir/);
    assert.equal((await pedir(WEB, '/api/render', {metodo: 'POST', origen: ORIGEN, cuerpo: {}})).status, 400);
  });

  await caso('lote: encola varios, la cola responde y guarda en Escenarios/<NN Nombre>/<Nombre> · Horizontal|Vertical', async () => {
    const r = await pedir(WEB, '/api/render/lote', {metodo: 'POST', origen: ORIGEN, cuerpo: {proyectos: [
      {proyecto: proyecto('El mundo: 2026 (16:9)', 1920, 1080), anchoCss: 960, carpeta: 'Escenarios/01 El mundo: 2026'},
      {proyecto: proyecto('El mundo: 2026 (9:16)', 1080, 1920), anchoCss: 303.75, escenario: {n: 1, titulo: 'El mundo: 2026'}},
      {proyecto: proyecto('Sin duración', 1920, 1080, {duracion: 0})},
      {proyecto: proyecto('Intruso', 640, 360), carpeta: '../../fuera'},
    ]}});
    assert.equal(r.status, 200);
    const {trabajos, cola} = await r.json();
    assert.equal(trabajos.length, 4);
    assert.equal(trabajos[2].fase, 'rechazado');
    const ids = [trabajos[0].id, trabajos[1].id, trabajos[3].id];
    const lista = cola.trabajos.map((t) => t.id);
    for (const id of ids) assert.ok(lista.includes(id), `falta ${id} en la cola`);
    const enCola = cola.cola.find((t) => t.id === trabajos[1].id);
    assert.ok(enCola && enCola.estimado && enCola.restante != null && enCola.empiezaEn != null, JSON.stringify(enCola));
    const fines = [];
    for (const id of ids) fines.push(await terminado(id));
    for (const f of fines) assert.equal(f.fase, 'listo', f.error);
    // ":" no vale en Windows: se cambia por un espacio.
    const dir = join(LOCAL, 'Escenarios', '01 El mundo 2026');
    assert.equal(fines[0].ruta, join(dir, 'El mundo 2026 · Horizontal.webm'));
    assert.equal(fines[1].ruta, join(dir, 'El mundo 2026 · Vertical.webm'));
    assert.ok(existsSync(fines[0].ruta) && existsSync(fines[1].ruta));
    // ".." no saca el archivo de la carpeta de salidas.
    assert.ok(fines[2].ruta.startsWith(LOCAL), fines[2].ruta);
    const c = await (await pedir(WEB, '/api/render/cola')).json();
    assert.equal(c.enMarcha, null);
    assert.ok(c.terminados.length >= 3);
  });

  await caso('cancelar mientras se prepara: queda cancelado y la cola sigue', async () => {
    const [a, b] = (await (await pedir(WEB, '/api/render/lote', {metodo: 'POST', origen: ORIGEN, cuerpo: {proyectos: [
      {proyecto: proyecto('Cancelar al preparar', 640, 360)}, {proyecto: proyecto('Siguiente', 640, 360)}]}})).json()).trabajos;
    assert.equal((await estado(a.id)).fase, 'preparando');
    await pedir(WEB, '/api/render/cancelar', {metodo: 'POST', origen: ORIGEN, cuerpo: {id: a.id}});
    const fa = await terminado(a.id, 3000);
    assert.equal(fa.fase, 'cancelado');
    assert.equal(fa.hecho, 0);
    const fb = await terminado(b.id);
    assert.equal(fb.fase, 'listo', fb.error);
  });

  await caso('cancelar uno que espera en la cola', async () => {
    const [a, b] = (await (await pedir(WEB, '/api/render/lote', {metodo: 'POST', origen: ORIGEN, cuerpo: {proyectos: [
      {proyecto: proyecto('Primero', 640, 360)}, {proyecto: proyecto('En cola', 640, 360)}]}})).json()).trabajos;
    const r = await (await pedir(WEB, '/api/render/cancelar', {metodo: 'POST', origen: ORIGEN, cuerpo: {id: b.id}})).json();
    assert.equal(r.fase, 'cancelado');
    assert.equal((await terminado(a.id)).fase, 'listo');
  });

  await caso('vigilante: un render colgado se corta y la cola se libera', async () => {
    const [a, b] = (await (await pedir(WEB, '/api/render/lote', {metodo: 'POST', origen: ORIGEN, cuerpo: {proyectos: [
      {proyecto: proyecto('Colgado [colgar]', 640, 360)}, {proyecto: proyecto('Después del colgado', 640, 360)}]}})).json()).trabajos;
    // Se reintenta dos veces (mismo id) y, si sigue colgado, queda en error.
    const fa = await terminado(a.id, 40000);
    assert.equal(fa.fase, 'error');
    assert.match(fa.error, /no avanzó/);
    assert.equal((await terminado(b.id)).fase, 'listo');
    assert.ok(vivo());
  });

  await caso('reintento: un corte de red en las teselas se reintenta solo (fase «reintentando», mismo id) y termina listo', async () => {
    const [a] = (await (await pedir(WEB, '/api/render/lote', {metodo: 'POST', origen: ORIGEN, cuerpo: {proyectos: [
      {proyecto: proyecto('Teselas [fallar-teselas]', 640, 360)}]}})).json()).trabajos;
    const fases = new Set();
    const fin = await hasta(async () => {
      const t = await estado(a.id);
      fases.add(t.fase);
      return ['listo', 'error', 'cancelado'].includes(t.fase) ? t : null;
    }, 30000, 100);
    assert.ok(fases.has('reintentando'), `fases vistas: ${[...fases].join(', ')}`);
    assert.equal(fin.fase, 'listo');
    assert.match(fin.aviso ?? '', /reintento 1 de 2/);
  });

  await caso('el servidor sigue vivo al final', async () => {
    assert.ok(vivo());
    assert.equal((await pedir(PUENTE, '/salud')).status, 200);
  });
} finally {
  servidor.kill();
}

// ── actualizar.mjs ─────────────────────────────────────────────────────────────────────────────────────
const g = (cwd, ...args) => {
  const r = spawnSync('git', ['-c', 'user.name=Prueba', '-c', 'user.email=prueba@example.invalid', '-c', 'init.defaultBranch=main', ...args],
    {cwd, encoding: 'utf8'});
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};
/** Huella de todo .git (nombres y contenido): si cambia un byte, cambia. */
const huella = (dir) => {
  const h = createHash('sha256');
  const recorrer = (d) => {
    for (const f of readdirSync(d).sort()) {
      const p = join(d, f);
      const s = statSync(p);
      h.update(p.slice(dir.length));
      if (s.isDirectory()) recorrer(p);
      else h.update(readFileSync(p));
    }
  };
  recorrer(dir);
  return h.digest('hex');
};
const actualizar = (repo, ...args) => spawnSync(process.execPath, [join(RAIZ, 'servidor', 'actualizar.mjs'), ...args],
  {cwd: repo, encoding: 'utf8', env: {...process.env, EE_RAIZ_ACTUALIZAR: repo}, timeout: 120000});

const remoto = join(TMP, 'remoto.git');
const repo = join(TMP, 'repo');
mkdirSync(repo);
g(repo, 'init', '-q');
writeFileSync(join(repo, 'a.txt'), 'uno\n');
writeFileSync(join(repo, 'package.json'), '{}\n');
g(repo, 'add', '.');
g(repo, 'commit', '-qm', 'primero');
g(TMP, 'clone', '-q', '--bare', repo, remoto);
mkdirSync(join(repo, 'node_modules')); // así no lanza npm install
writeFileSync(join(repo, 'a.txt'), 'uno\ncambio local del usuario\n'); // árbol sucio
const viejo = join(repo, '.git-roto-2020-01-01-1');
const reciente = join(repo, '.git-roto-2026-10-01-2');
mkdirSync(viejo);
mkdirSync(reciente);
const hace40dias = (Date.now() - 40 * 24 * 3600 * 1000) / 1000;
utimesSync(viejo, hace40dias, hace40dias);

await caso('actualizar.mjs --simular: no toca .git ni los archivos', async () => {
  g(repo, 'remote', 'add', 'origin', 'http://127.0.0.1:9/nada.git');
  const antes = huella(join(repo, '.git'));
  const r = actualizar(repo, '--simular');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /simulación/);
  assert.equal(huella(join(repo, '.git')), antes, '.git cambió');
  assert.equal(readFileSync(join(repo, 'a.txt'), 'utf8'), 'uno\ncambio local del usuario\n');
  assert.ok(existsSync(viejo), 'en simulación no se borra nada');
});

await caso('actualizar.mjs sin red: no toca .git (ni renombra, ni reset)', async () => {
  const antes = huella(join(repo, '.git'));
  const r = actualizar(repo);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /sin conexión|no respondió/i);
  assert.equal(huella(join(repo, '.git')), antes, '.git cambió');
  assert.ok(!readdirSync(repo).some((f) => f.startsWith('.git-roto-') && f !== '.git-roto-2026-10-01-2'), 'quedó una copia vieja o se creó otra');
  assert.equal(readFileSync(join(repo, 'a.txt'), 'utf8'), 'uno\ncambio local del usuario\n');
});

await caso('actualizar.mjs con versión nueva y árbol sucio: actualiza sin perder los cambios (stash)', async () => {
  // Versión nueva en el remoto (otro archivo).
  const otro = join(TMP, 'otro');
  g(TMP, 'clone', '-q', remoto, otro);
  writeFileSync(join(otro, 'b.txt'), 'nuevo\n');
  g(otro, 'add', '.');
  g(otro, 'commit', '-qm', 'segundo');
  g(otro, 'push', '-q', 'origin', 'main');
  g(repo, 'remote', 'set-url', 'origin', remoto);
  g(repo, 'fetch', '-q', 'origin');
  g(repo, 'branch', '-q', '--set-upstream-to=origin/main', 'main');
  const r = actualizar(repo);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /actualizado/);
  assert.equal(g(repo, 'rev-parse', 'HEAD'), g(otro, 'rev-parse', 'HEAD'));
  assert.equal(readFileSync(join(repo, 'a.txt'), 'utf8'), 'uno\ncambio local del usuario\n', 'se perdió el cambio local');
  assert.ok(existsSync(join(repo, 'b.txt')));
  assert.equal(g(repo, 'stash', 'list'), '', 'el stash debería haberse devuelto');
  assert.ok(!existsSync(viejo), 'la copia .git-roto vieja debería borrarse');
  assert.ok(existsSync(reciente), 'la copia reciente se conserva');
});

rmSync(TMP, {recursive: true, force: true});
if (fallos) {
  console.log(`\n${fallos} prueba(s) fallaron. Registro del servidor:\n${registro.join('').split('\n').slice(-40).join('\n')}`);
  process.exit(1);
}
console.log('\nServidor a prueba de fallos: todo bien.');
