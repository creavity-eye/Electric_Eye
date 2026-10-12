// Pone Electric Eye al día antes de arrancar: baja los cambios del repositorio (git pull) y, si cambiaron
// las dependencias, las instala. Si no hay git o no hay conexión, sigue con la versión que hay.
import {execSync, spawnSync} from 'node:child_process';
import {existsSync, renameSync, rmSync, statSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const REPO = 'https://github.com/TimothyArcher90/Electric_Eye.git';
const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// safe.directory: en discos sin dueño de archivos (FAT/exFAT, como suele ser D:) git se niega a trabajar sin él.
const SEGURO = `-c safe.directory="${RAIZ.replace(/\\/g, '/')}"`;
const ENTORNO = {...process.env, GIT_TERMINAL_PROMPT: '0'}; // nunca pedir usuario o contraseña: fallaría en silencio
const git = (args) => execSync(`git ${SEGURO} ${args}`, {cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'], env: ENTORNO})
  .toString().trim();

try {
  if (!existsSync(join(RAIZ, '.git'))) throw new Error('sin repositorio');
  // Un git cortado a medias deja este candado y bloquea todos los pull siguientes.
  const candado = join(RAIZ, '.git', 'index.lock');
  if (existsSync(candado) && Date.now() - statSync(candado).mtimeMs > 2 * 60 * 1000) rmSync(candado);
  // Archivos que se regeneran solos (npm install, compilación local): sus cambios locales no deben frenar la actualización.
  for (const ruta of ['package-lock.json', 'dist']) {
    try {
      git(`checkout -- ${ruta}`);
    } catch {
      /* no existe en esta versión o no había cambios */
    }
  }
  const antes = git('rev-parse HEAD');
  console.log('  Buscando actualizaciones...');
  // Sin límite de tiempo corto: cortar un pull a medias puede dejar el programa roto. La salida se ve en pantalla.
  const correr = (args) => spawnSync(`git ${SEGURO} ${args}`, {cwd: RAIZ, stdio: 'inherit', shell: true, env: ENTORNO, timeout: 15 * 60 * 1000});
  let r = correr('pull --ff-only');
  if (r.status !== 0) {
    // Si la copia local tiene objetos rotos (p. ej. un pull cortado), GitHub cree que ya los tenemos y no los manda
    // ("did not send all necessary objects"). --refetch baja todo de nuevo sin dar nada por sabido.
    console.log('  Reintento descargando el repositorio completo (puede tardar unos minutos)...');
    r = correr('fetch --refetch origin');
    if (r.status === 0) r = correr('merge --ff-only @{u}');
  }
  if (r.status !== 0) {
    // Último recurso: el historial local está roto. Se aparta (.git-roto-FECHA) y se rehace con solo la última
    // versión de GitHub. Los archivos del usuario (salidas, marca propia, config) no están en git: no se tocan.
    console.log('  La copia local de git está dañada. La rehago desde GitHub (la vieja queda como respaldo)...');
    const respaldo = join(RAIZ, `.git-roto-${new Date().toISOString().slice(0, 10)}-${Date.now() % 100000}`);
    renameSync(join(RAIZ, '.git'), respaldo);
    const pasos = ['init -q', `remote add origin ${REPO}`, 'fetch --depth 1 origin main', 'reset -q --hard origin/main',
      'branch -M main', 'branch --set-upstream-to=origin/main main'];
    for (const paso of pasos) {
      r = correr(paso);
      if (r.status !== 0) break;
    }
    if (r.status !== 0) {
      rmSync(join(RAIZ, '.git'), {recursive: true, force: true});
      renameSync(respaldo, join(RAIZ, '.git'));
    }
  }
  if (r.status !== 0) throw new Error('git pull no terminó bien');
  const despues = git('rev-parse HEAD');
  if (antes === despues) {
    console.log('  Electric Eye está al día.');
  } else {
    console.log('  Electric Eye actualizado.');
    let cambios;
    try {
      cambios = git(`diff --name-only ${antes} ${despues}`).split('\n');
    } catch {
      cambios = ['package.json']; // historial rehecho: no se puede comparar, se instala por si acaso
    }
    if (cambios.some((f) => f === 'package.json' || f === 'package-lock.json')) {
      console.log('  Instalando dependencias nuevas...');
      spawnSync('npm install', {cwd: RAIZ, stdio: 'inherit', shell: true});
    }
  }
} catch (e) {
  console.log(`  No se pudo buscar actualizaciones (${e.message.split('\n')[0]}). Sigo con la versión instalada.`);
}
if (!existsSync(join(RAIZ, 'node_modules'))) spawnSync('npm install', {cwd: RAIZ, stdio: 'inherit', shell: true});

// Icono del acceso directo del escritorio: el logo de Electric Eye (o marca-propia.ico si el usuario puso el suyo).
if (process.platform === 'win32') {
  const propio = join(RAIZ, 'marca-propia.ico');
  const icono = existsSync(propio) ? propio : join(RAIZ, 'public', 'marca', 'electric-eye.ico');
  const ps = `$l = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Electric Eye.lnk'; if (Test-Path $l) { ` +
    `$s = (New-Object -ComObject WScript.Shell).CreateShortcut($l); if ($s.IconLocation -ne '${icono},0') { ` +
    `$s.IconLocation = '${icono},0'; $s.Save() } }`;
  spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], {stdio: 'ignore', timeout: 15000});
}
