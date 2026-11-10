// Render cine (Blender): genera el paquete de escena de Blender de un proyecto (execution/blender/exportar_escena.py) en
// <OUTPUTS>\render-cine\<proyecto>\, con «Render cine.bat» y «Medir render.bat» dentro. No toca el render del navegador.
// En Windows la carpeta es E:\ELECTRIC EYE MEJORA\OUTPUTS\render-cine si existe; si no, <salidas>/render-cine.
// directives/render-cine-blender.md.
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {rutaSalidas} from './puente.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EXPORTADOR = join(RAIZ, 'execution', 'blender', 'exportar_escena.py');
const OUTPUTS_USUARIO = 'E:\\ELECTRIC EYE MEJORA\\OUTPUTS';

/** Nombre de carpeta seguro a partir del nombre del proyecto. */
export const slugCine = (nombre) => String(nombre || 'proyecto').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^A-Za-z0-9 _.-]+/g, ' ').trim().replace(/\s+/g, '-').slice(0, 80) || 'proyecto';

export const carpetaCine = () => (process.platform === 'win32' && existsSync(OUTPUTS_USUARIO)
  ? join(OUTPUTS_USUARIO, 'render-cine') : join(rutaSalidas(), 'render-cine'));

const python = () => process.env.EE_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

/**
 * {proyecto, tramos?: '0-5,27-32', tiempos?: '12', fps?: 24} → {carpeta, salida} (promesa). Rechaza con el error del
 * exportador si falla (sin red y sin caché de teselas, proyecto sin lugar…).
 */
export const encargarCine = ({proyecto, tramos, tiempos, fps} = {}) => new Promise((ok, mal) => {
  if (!proyecto || typeof proyecto !== 'object') return mal(Object.assign(new Error('Falta el proyecto'), {codigo: 400}));
  const carpeta = join(carpetaCine(), slugCine(proyecto.nombre));
  mkdirSync(carpeta, {recursive: true});
  const json = join(tmpdir(), `ee-cine-${process.pid}-${Date.now()}.json`);
  writeFileSync(json, JSON.stringify(proyecto));
  const args = [EXPORTADOR, json, '--salida', carpeta];
  if (tramos) args.push('--tramos', String(tramos));
  if (tiempos) args.push('--tiempos', String(tiempos));
  if (fps) args.push('--fps', String(fps));
  const p = spawn(python(), args, {windowsHide: true});
  let salida = '';
  p.stdout.on('data', (d) => { salida += d; });
  p.stderr.on('data', (d) => { salida += d; });
  p.on('error', (e) => mal(new Error(`No pude ejecutar Python (${e.message}). Instala Python 3 con numpy y Pillow.`)));
  p.on('close', (c) => (c === 0 ? ok({carpeta, salida: salida.trim().split('\n').pop()})
    : mal(new Error(`El exportador de Blender falló (${c}): ${salida.trim().slice(-600)}`))));
});
