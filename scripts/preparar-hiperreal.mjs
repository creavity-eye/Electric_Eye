// Prepara los datos del estilo «Hiperreal» en el ordenador del usuario con un solo comando: `npm run preparar-hiperreal`.
// 1) Descarga GEBCO_2025 (7,5 GB, netCDF, URL oficial de BODC/CEDA) a $EE_DATOS_GRANDES/crudos/, con progreso y
//    reanudable (si se corta, vuelve a lanzarlo: sigue donde iba, con Range).
// 2) Comprueba Python con numpy, h5py y Pillow (los instala con pip si faltan).
// 3) Genera las teselas z0–7 en $EE_DATOS_GRANDES/gebco/ (scripts/preparar-gebco.py, también reanudable).
// $EE_DATOS_GRANDES: por defecto <repo>/datos-grandes (en .gitignore). Ocupa ~8,2 GB durante la preparación y ~0,7 GB al
// final (con --borrar-crudo se borra el .nc al terminar). Tarda ~10–40 min de descarga y ~25 min de cálculo.
import {spawnSync, spawn} from 'node:child_process';
import {createWriteStream, existsSync, mkdirSync, rmSync, statSync, statfsSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATOS = resolve(process.env.EE_DATOS_GRANDES || join(RAIZ, 'datos-grandes'));
const URL_GEBCO = 'https://dap.ceda.ac.uk/bodc/gebco/global/gebco_2025/ice_surface_elevation/netcdf/GEBCO_2025.nc';
const TAMANO = 7466018396;
const NC = join(DATOS, 'crudos', 'GEBCO_2025.nc');
const DESTINO = join(DATOS, 'gebco');
const fin = (m, c = 1) => { console.log(m); process.exit(c); };

if (existsSync(join(DESTINO, 'LEEME.txt')) && !process.argv.includes('--rehacer')) {
  fin(`Ya está: las teselas GEBCO están en ${DESTINO} (--rehacer para generarlas de nuevo).`, 0);
}
mkdirSync(dirname(NC), {recursive: true});
try {
  const libre = statfsSync(DATOS).bavail * statfsSync(DATOS).bsize;
  const falta = (existsSync(NC) ? TAMANO - statSync(NC).size : TAMANO) + 3e9;
  if (libre < falta) fin(`Falta espacio en ${DATOS}: hacen falta ${(falta / 1e9).toFixed(1)} GB y hay ${(libre / 1e9).toFixed(1)} GB.`);
} catch { /* statfs no disponible: seguimos */ }

// ── 1. Descarga reanudable ──
const descargar = async () => {
  for (let intento = 1; intento <= 20; intento++) {
    const ya = existsSync(NC) ? statSync(NC).size : 0;
    if (ya >= TAMANO) return;
    try {
      const r = await fetch(URL_GEBCO, {headers: ya ? {Range: `bytes=${ya}-`} : {}});
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const continua = r.status === 206;
      const out = createWriteStream(NC, {flags: continua ? 'a' : 'w'});
      let n = continua ? ya : 0, t0 = Date.now(), ult = 0;
      for await (const trozo of r.body) {
        if (!out.write(trozo)) await new Promise((ok) => out.once('drain', ok));
        n += trozo.length;
        if (Date.now() - ult > 2000) {
          ult = Date.now();
          const vel = (n - (continua ? ya : 0)) / ((Date.now() - t0) / 1000);
          process.stdout.write(`\r  [descarga] ${(n / 1e9).toFixed(2)} / ${(TAMANO / 1e9).toFixed(2)} GB (${(100 * n / TAMANO).toFixed(1)} %) · ` +
            `${(vel / 1e6).toFixed(1)} MB/s · quedan ~${Math.ceil((TAMANO - n) / Math.max(vel, 1) / 60)} min   `);
        }
      }
      await new Promise((ok) => out.end(ok));
      console.log('');
    } catch (e) {
      console.log(`\n  corte en la descarga (${e.message}); reintento ${intento}/20 en 10 s…`);
      await new Promise((ok) => setTimeout(ok, 10000));
    }
  }
  if (statSync(NC).size < TAMANO) fin('La descarga no se completó: vuelve a lanzar el comando y seguirá donde iba.');
};
console.log(`Datos del estilo Hiperreal en ${DATOS}`);
await descargar();
console.log('  [descarga] GEBCO_2025.nc completo.');

// ── 2. Python ──
const py = ['python3', 'python', 'py'].find((p) => spawnSync(p, ['--version']).status === 0);
if (!py) fin('Hace falta Python 3 (https://www.python.org/downloads/).');
if (spawnSync(py, ['-c', 'import numpy, h5py, PIL']).status !== 0) {
  console.log('  instalando numpy, h5py y Pillow…');
  if (spawnSync(py, ['-m', 'pip', 'install', '--user', 'numpy', 'h5py', 'Pillow'], {stdio: 'inherit'}).status !== 0) {
    fin(`No pude instalar las librerías: ${py} -m pip install numpy h5py Pillow`);
  }
}

// ── 3. Teselas ──
const hijo = spawn(py, [join(RAIZ, 'scripts', 'preparar-gebco.py'), NC, DESTINO, '7'], {stdio: 'inherit'});
const codigo = await new Promise((ok) => hijo.on('close', ok));
if (codigo !== 0) fin('Falló la generación de teselas: vuelve a lanzar el comando (sigue donde iba).');
if (process.argv.includes('--borrar-crudo')) rmSync(NC);
fin(`Listo: teselas en ${DESTINO}. El estilo «Hiperreal» ya usa el fondo marino de GEBCO.`, 0);
