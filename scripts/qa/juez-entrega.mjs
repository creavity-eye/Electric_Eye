#!/usr/bin/env node
// Juez de entrega (13-11): UN comando que decide si un vídeo de Electric Eye se puede entregar. Reúne en una ficha con VETO
// el crítico de vídeo entero (scripts/qa/critico-video.mjs → execution/critico_video.py), las métricas contra los referentes
// medidos (AI Telly · us-space-force, fotos NASA), los títulos que saltan, congelados/negros/ritmo y, con --mp4, la
// especificación de la entrega (códec, píxel, resolución, fps, duración, bitrate, audio, faststart, fotogramas repetidos).
// Suma los umbrales que dejen otros agentes en execution/juez_extra/*.py. Toda la lógica está en execution/juez_entrega.py.
// Uso:
//   flock /tmp/claude-0/chromium.lock node scripts/qa/juez-entrega.mjs <proyecto.json> [--mp4=ruta.mp4] [--puerto=9297]
//        [--dist=dist] [--fps=1] [--escala=0.35] [--salida=.tmp/juez/<proyecto>]
//   node scripts/qa/juez-entrega.mjs <proyecto.json> --carpeta=<salida del crítico> [--mp4=ruta.mp4]   (sin renderizar)
//   node scripts/qa/juez-entrega.mjs [<proyecto.json>] --mp4=ruta.mp4      (fotogramas del MP4; el proyecto da tamaño/fps/duración)
// Salida: <salida>/ficha.md (tablas + «APROBADO / RECHAZADO: motivos») y <salida>/hoja.jpg. Sale con 1 si RECHAZADO.
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const op = (k, d) => (args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3)) ?? d;
const proyecto = args.find((a) => !a.startsWith('--'));
const mp4 = op('mp4', '');
if (!proyecto && !mp4) {
  console.error('uso: juez-entrega.mjs <proyecto.json> [--mp4=ruta] [--carpeta=fotogramas del crítico] | --mp4=ruta');
  process.exit(2);
}
const nombre = proyecto ? basename(proyecto, '.json') : basename(mp4, '.mp4');
const SAL = resolve(op('salida', join(RAIZ, '.tmp/juez', nombre)));
mkdirSync(SAL, {recursive: true});
let carpeta = op('carpeta', '');
// Con --mp4 se juzgan los fotogramas del MP4 (lo que ve el espectador); sin él, se renderiza el proyecto con el crítico.
if (proyecto && !carpeta && !mp4) {
  carpeta = join(SAL, 'fotogramas');
  const extra = ['puerto', 'dist', 'fps', 'escala', 'desde', 'hasta'].filter((k) => op(k, null) != null).map((k) => `--${k}=${op(k)}`);
  // Una carta se juzga a la resolución de entrega (22-12): su sujeto es un trazo de 1,8 px que reducido a 0,35 se funde
  // con el fondo (execution/critico_video.py, TRAZO_ANCHO_MIN). Los estilos de foto siguen a 0,35, como siempre.
  const estilo = (() => { try { return JSON.parse(readFileSync(resolve(proyecto), 'utf8')).estilo; } catch { return null; } })();
  const CARTA = !['hiperreal', 'satelite', 'tierra', 'luces', 'noche', 'noche-dramatica', undefined, null].includes(estilo);
  if (CARTA && op('escala', null) == null) extra.push('--escala=1');
  console.log(`Juez: renderizo ${proyecto} con el crítico de vídeo (${extra.join(' ') || 'valores por defecto'})…`);
  // El crítico sale con 1 si tiene hallazgos altos: no es un error aquí, el juez los recoge de su informe.
  spawnSync('node', [join(RAIZ, 'scripts/qa/critico-video.mjs'), proyecto, `--salida=${carpeta}`, ...extra], {stdio: 'inherit', cwd: RAIZ});
  if (!existsSync(join(carpeta, 'fotos.json'))) {
    console.error('Juez: el crítico no dejó fotogramas (¿Chromium/vite preview?). Reintenta con flock y otro --puerto.');
    process.exit(2);
  }
}
const py = [join(RAIZ, 'execution/juez_entrega.py'), ...(carpeta ? [resolve(carpeta)] : []), '--salida', SAL,
  ...(mp4 ? ['--mp4', resolve(mp4)] : []), ...(proyecto ? ['--proyecto', resolve(proyecto)] : [])];
const PY = process.env.PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
const r = spawnSync(PY, py, {stdio: 'inherit', cwd: RAIZ});
process.exit(r.status ?? 2);
