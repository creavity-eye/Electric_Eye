// Pone Electric Eye al día antes de arrancar: baja los cambios del repositorio (git pull) y, si cambiaron
// las dependencias, las instala. Si no hay git o no hay conexión, sigue con la versión que hay.
//
// Reglas (la carpeta del programa puede estar en un USB que falla):
// - Sin conexión no se toca nada: primero un "git ls-remote" con tiempo límite.
// - Solo se rehace .git si hay corrupción REAL (objetos dañados o "git fsck" que falla), nunca por un fallo de red.
// - Nunca se borran cambios locales: si el árbol está sucio, se guardan con "git stash" antes de actualizar.
// - Las copias .git-roto-* antiguas se borran (se queda la última de menos de 30 días).
//
// Simulación (no cambia nada, no usa la red ni npm): node servidor/actualizar.mjs --simular
// EE_RAIZ_ACTUALIZAR: carpeta del repositorio (solo pruebas; por defecto, la de Electric Eye).
import {spawnSync} from 'node:child_process';
import {existsSync, readdirSync, renameSync, rmSync, statSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const REPO = 'https://github.com/TimothyArcher90/Electric_Eye.git';
const RAIZ = process.env.EE_RAIZ_ACTUALIZAR ? resolve(process.env.EE_RAIZ_ACTUALIZAR)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SIMULAR = process.argv.includes('--simular') || process.env.EE_ACTUALIZAR_SIMULAR === '1';
const RAMA = 'main';
// safe.directory: en discos sin dueño de archivos (FAT/exFAT, como suele ser D:) git se niega a trabajar sin él.
const SEGURO = ['-c', `safe.directory=${RAIZ.replace(/\\/g, '/')}`];
const ENTORNO = {...process.env, GIT_TERMINAL_PROMPT: '0', // nunca pedir usuario o contraseña: fallaría en silencio
  // Conexión que se arrastra (menos de 1 KB/s durante 60 s): git la corta en vez de quedarse esperando.
  GIT_HTTP_LOW_SPEED_LIMIT: '1000', GIT_HTTP_LOW_SPEED_TIME: '60',
  // Las consultas (status) no reescriben el índice: comprobar nunca toca .git.
  GIT_OPTIONAL_LOCKS: '0'};

/** Ejecuta git sin consola intermedia (así el tiempo límite cierra git de verdad). */
const git = (args, {timeout = 60000, ver = false} = {}) => {
  const r = spawnSync('git', [...SEGURO, ...args], {cwd: RAIZ, env: ENTORNO, timeout, windowsHide: true,
    stdio: ['ignore', ver ? 'inherit' : 'pipe', 'pipe'], encoding: 'utf8'});
  const salida = `${r.stdout ?? ''}`.trim();
  const error = `${r.stderr ?? ''}${r.error ? ` ${r.error.message}` : ''}`.trim();
  if (ver && error) process.stdout.write(`${error.split('\n').map((l) => `    ${l}`).join('\n')}\n`);
  return {ok: r.status === 0 && !r.error, salida, error, agotado: r.error?.code === 'ETIMEDOUT'};
};
/** En simulación solo se dice lo que se haría. */
const cambiar = (args, opciones) => {
  if (SIMULAR) {
    console.log(`  [simulación] git ${args.join(' ')}`);
    return {ok: true, salida: '', error: ''};
  }
  return git(args, opciones);
};

// Mensajes de git que indican objetos dañados (no un fallo de red ni cambios locales).
const CORRUPCION = /did not send all necessary objects|bad object|corrupt|missing (blob|tree|commit|object)|unable to read|loose object|packfile .* (does not match|cannot be accessed)|index file (smaller|corrupt)|bad signature|invalid sha1 pointer|broken link|fatal: not a git repository/i;
// Repositorio privado sin credencial guardada en este PC (o sin permiso): hay que iniciar sesión en GitHub una vez.
const ACCESO = /authentication failed|repository not found|could not read username|terminal prompts disabled|returned error: 40[13]|permission denied|access denied|invalid credentials/i;
const RED = /could not resolve host|unable to access|failed to connect|connection (timed out|refused|reset)|operation timed out|network is unreachable|ssl|tls|proxy|could not read from remote|early eof|unexpected disconnect|rpc failed/i;

/** Borra las copias .git-roto-* viejas: se queda solo la más reciente si tiene menos de 30 días. */
const limpiarCopiasRotas = () => {
  let copias;
  try {
    copias = readdirSync(RAIZ).filter((f) => f.startsWith('.git-roto-'))
      .map((f) => ({f, m: statSync(join(RAIZ, f)).mtimeMs})).sort((a, b) => b.m - a.m);
  } catch {
    return;
  }
  const mes = 30 * 24 * 3600 * 1000;
  for (const [i, {f, m}] of copias.entries()) {
    if (i === 0 && Date.now() - m < mes) continue;
    if (SIMULAR) {
      console.log(`  [simulación] borraría la copia vieja ${f}`);
      continue;
    }
    try {
      rmSync(join(RAIZ, f), {recursive: true, force: true});
      console.log(`  Borré una copia vieja de git (${f}).`);
    } catch {
      /* en uso o sin permiso: se intentará la próxima vez */
    }
  }
};

/** ¿Está de verdad dañado el repositorio? (fsck de conectividad, rápido). */
const gitDanado = () => {
  const r = git(['fsck', '--connectivity-only', '--no-progress'], {timeout: 5 * 60 * 1000});
  return !r.ok && !r.agotado;
};

/** Cambios locales en archivos del repositorio (los no versionados no cuentan: git no los toca). */
const arbolSucio = () => {
  const r = git(['status', '--porcelain', '--untracked-files=no']);
  return r.ok && r.salida.length > 0;
};

/** Guarda los cambios locales con stash. Devuelve true si guardó algo. */
const guardarCambios = (motivo) => {
  if (!arbolSucio()) return false;
  const nombre = `electric-eye: cambios locales antes de ${motivo} (${new Date().toISOString().slice(0, 16).replace('T', ' ')})`;
  console.log('  Tienes cambios locales en el programa: los guardo aparte (git stash) para no perderlos.');
  const r = cambiar(['stash', 'push', '-m', nombre]);
  if (!r.ok) throw new Error(`no pude guardar tus cambios locales (${r.error.split('\n')[0]}); no actualizo para no perderlos`);
  return !SIMULAR;
};

/** Devuelve los cambios guardados. Si chocan con la actualización, se quedan en el stash (no se pierden). */
const recuperarCambios = () => {
  const r = git(['stash', 'pop']);
  if (r.ok) return console.log('  Tus cambios locales siguen ahí.');
  // Choque: se deja el programa como en GitHub y los cambios, a salvo en el stash.
  git(['reset', '-q']);
  git(['checkout', '-q', '--', '.']);
  console.log('  Tus cambios locales chocan con la actualización. Están guardados en "git stash list" (no se perdieron).');
};

/** Rehace .git desde GitHub cuando está dañado. La copia vieja queda como .git-roto-FECHA. */
const rehacerGit = () => {
  console.log('  La copia local de git está dañada. La rehago desde GitHub (la vieja queda como respaldo)...');
  const respaldo = join(RAIZ, `.git-roto-${new Date().toISOString().slice(0, 10)}-${Date.now() % 100000}`);
  if (SIMULAR) {
    console.log(`  [simulación] movería .git a ${respaldo} y bajaría ${RAMA} de nuevo`);
    return true;
  }
  renameSync(join(RAIZ, '.git'), respaldo);
  const pasos = [['init', '-q'], ['remote', 'add', 'origin', REPO], ['fetch', '--depth', '1', 'origin', RAMA],
    // Índice al día SIN tocar los archivos (reset mixto); lo que difiera se guarda en el stash, no se borra.
    ['reset', '-q', `origin/${RAMA}`], ['branch', '-M', RAMA], ['branch', `--set-upstream-to=origin/${RAMA}`, RAMA]];
  let r = {ok: true};
  for (const paso of pasos) {
    r = git(paso, {timeout: 15 * 60 * 1000, ver: paso[0] === 'fetch'});
    if (!r.ok) break;
  }
  if (!r.ok) {
    rmSync(join(RAIZ, '.git'), {recursive: true, force: true});
    renameSync(respaldo, join(RAIZ, '.git'));
    return false;
  }
  if (arbolSucio()) {
    git(['stash', 'push', '-m', `electric-eye: archivos que no coincidían al rehacer git (${new Date().toISOString().slice(0, 10)})`]);
    console.log('  Los archivos que no coincidían con GitHub quedan guardados en "git stash list".');
  }
  return true;
};

const actualizar = () => {
  if (!existsSync(join(RAIZ, '.git'))) throw new Error('sin repositorio');
  if (SIMULAR) console.log('  [simulación] No cambio nada: solo digo lo que haría.');
  limpiarCopiasRotas();
  // Un git cortado a medias deja este candado y bloquea todos los pull siguientes.
  const candado = join(RAIZ, '.git', 'index.lock');
  if (existsSync(candado) && Date.now() - statSync(candado).mtimeMs > 2 * 60 * 1000) {
    if (SIMULAR) console.log('  [simulación] borraría el candado viejo .git/index.lock');
    else rmSync(candado, {force: true});
  }
  const local = git(['rev-parse', 'HEAD']);
  if (!local.ok && CORRUPCION.test(local.error) && gitDanado()) {
    // Sin HEAD legible: antes de rehacer nada, ¿hay conexión?
    if (SIMULAR) return console.log('  [simulación] git no lee HEAD: comprobaría la conexión y rehacería .git');
    if (!git(['ls-remote', '--heads', REPO, RAMA], {timeout: 20000}).ok) throw new Error('git dañado y sin conexión');
    if (!rehacerGit()) throw new Error('no pude rehacer git');
    return;
  }
  if (!local.ok) throw new Error(local.error.split('\n')[0] || 'git no responde');
  const antes = local.salida;

  // 1) ¿Hay conexión? ls-remote con tiempo límite: sin red no se toca nada.
  console.log('  Buscando actualizaciones...');
  if (SIMULAR) {
    console.log('  [simulación] git ls-remote origin main (sin red en simulación): sigo con la versión instalada.');
    return;
  }
  let remoto = git(['ls-remote', '--heads', 'origin', RAMA], {timeout: 20000});
  if (!remoto.ok && ACCESO.test(remoto.error)) {
    // El repositorio es privado y este PC aún no tiene la credencial: una sola vez, se abre el inicio de sesión de
    // GitHub (Git Credential Manager, que viene con Git para Windows) y queda guardada para siempre.
    console.log('  El repositorio de Electric Eye es privado: inicia sesión en GitHub en la ventana que se abre (solo esta vez).');
    const r = spawnSync('git', [...SEGURO, 'ls-remote', '--heads', 'origin', RAMA], {cwd: RAIZ, timeout: 5 * 60 * 1000,
      windowsHide: false, stdio: ['inherit', 'pipe', 'pipe'], encoding: 'utf8',
      env: {...ENTORNO, GIT_TERMINAL_PROMPT: '1'}});
    remoto = {ok: r.status === 0 && !r.error, salida: `${r.stdout ?? ''}`.trim(), error: `${r.stderr ?? ''}`.trim(), agotado: r.error?.code === 'ETIMEDOUT'};
    if (!remoto.ok && ACCESO.test(remoto.error)) {
      return console.log('  No pude entrar en GitHub (repositorio privado). Sigo con la versión instalada. Para arreglarlo: abre una ' +
        'terminal en la carpeta de Electric Eye, escribe "git pull" e inicia sesión con la cuenta que tiene acceso al repositorio.');
    }
  }
  if (!remoto.ok) {
    const motivo = remoto.agotado ? 'GitHub no respondió en 20 s' : 'sin conexión con GitHub';
    return console.log(`  ${motivo[0].toUpperCase()}${motivo.slice(1)}: sigo con la versión instalada.`);
  }
  const hashRemoto = remoto.salida.split(/\s+/)[0];
  if (hashRemoto && hashRemoto === antes) return console.log('  Electric Eye está al día.');

  // 2) Archivos que se regeneran solos (npm install, compilación local): sus cambios no deben frenar la actualización.
  for (const ruta of ['package-lock.json', 'dist']) git(['checkout', '--', ruta]);

  // 3) Cambios locales: a salvo en el stash antes de bajar nada.
  const guardados = guardarCambios('actualizar');

  // 4) Bajar la versión nueva (sin límite corto: cortar un pull a medias puede dejar el programa roto).
  // Rama y destino explícitos: un «git pull» a secas falla con «Cannot fast-forward to multiple branches» si la
  // configuración de la rama trae varios merge (pasó en el PC del usuario el 11-11) o si no está en la rama principal.
  const actual = git(['rev-parse', '--abbrev-ref', 'HEAD']).salida;
  if (actual !== RAMA) console.log(`  Estabas en la rama «${actual}»: actualizo «${RAMA}» y la dejo activa.`);
  let r = git(['fetch', 'origin', `+refs/heads/${RAMA}:refs/remotes/origin/${RAMA}`], {timeout: 15 * 60 * 1000, ver: true});
  if (r.ok && actual !== RAMA) r = git(['checkout', '-q', RAMA]);
  if (r.ok) r = git(['merge', '--ff-only', `origin/${RAMA}`], {timeout: 5 * 60 * 1000});
  if (!r.ok && CORRUPCION.test(r.error)) {
    // Objetos rotos (p. ej. un pull cortado): GitHub cree que ya los tenemos y no los manda. --refetch baja todo.
    console.log('  Reintento descargando el repositorio completo (puede tardar unos minutos)...');
    r = git(['fetch', '--refetch', 'origin'], {timeout: 15 * 60 * 1000, ver: true});
    if (r.ok) r = git(['merge', '--ff-only', '@{u}'], {timeout: 5 * 60 * 1000});
    // Último recurso, solo si git confirma que está dañado: rehacer .git.
    if (!r.ok && !RED.test(r.error) && gitDanado()) r = {ok: rehacerGit(), error: 'no pude rehacer git'};
  }
  if (guardados && existsSync(join(RAIZ, '.git'))) recuperarCambios();
  if (!r.ok) {
    const e = r.error.split('\n').find((l) => l.trim()) ?? '';
    if (RED.test(r.error)) throw new Error('se cortó la conexión');
    if (/not possible to fast-forward|diverg/i.test(r.error)) throw new Error('tu copia tiene cambios propios guardados en git (commits); no la toco');
    throw new Error(e || 'git pull no terminó bien');
  }

  const despues = git(['rev-parse', 'HEAD']).salida;
  if (antes === despues) return console.log('  Electric Eye está al día.');
  console.log('  Electric Eye actualizado.');
  const diff = git(['diff', '--name-only', antes, despues]);
  // Historial rehecho: no se puede comparar, se instala por si acaso.
  const cambios = diff.ok ? diff.salida.split('\n') : ['package.json'];
  if (cambios.some((f) => f === 'package.json' || f === 'package-lock.json')) {
    console.log('  Instalando dependencias nuevas...');
    spawnSync('npm install', {cwd: RAIZ, stdio: 'inherit', shell: true});
  }
};

try {
  actualizar();
} catch (e) {
  console.log(`  No se pudo buscar actualizaciones (${String(e?.message ?? e).split('\n')[0]}). Sigo con la versión instalada.`);
}
if (!SIMULAR && !existsSync(join(RAIZ, 'node_modules'))) spawnSync('npm install', {cwd: RAIZ, stdio: 'inherit', shell: true});

// Icono del acceso directo del escritorio: el logo de Electric Eye (o marca-propia.ico si el usuario puso el suyo).
if (process.platform === 'win32' && !SIMULAR && !process.env.EE_RAIZ_ACTUALIZAR) {
  const propio = join(RAIZ, 'marca-propia.ico');
  const icono = existsSync(propio) ? propio : join(RAIZ, 'public', 'marca', 'electric-eye.ico');
  const ps = `$l = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Electric Eye.lnk'; if (Test-Path $l) { ` +
    `$s = (New-Object -ComObject WScript.Shell).CreateShortcut($l); if ($s.IconLocation -ne '${icono},0') { ` +
    `$s.IconLocation = '${icono},0'; $s.Save() } }`;
  spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], {stdio: 'ignore', timeout: 15000});
}
