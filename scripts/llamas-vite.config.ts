// Vite para medir las llamas antes/después sin recompilar a medias (scripts/llamas-fotogramas.mjs, prueba-llama-natural):
//  · sin vigilar archivos (watch: null): editar src/ durante un render no recarga la página (12-11: «Execution context
//    was destroyed» a mitad de una tanda);
//  · con LLAMAS_ANTES=<ref de git> sirve los archivos de src/ tal como estaban en esa versión (la «antes» de la lámina)
//    sin otro worktree ni otra copia del repositorio. Con LLAMAS_ANTES_TODO=1 sirve TODO src/ de esa versión, decidido al
//    pedir cada módulo (no al arrancar): se puede editar src/ mientras corre el render de «antes» (13-11, blancos fílmicos).
// Uso: LLAMAS_ANTES=main npx vite --config scripts/llamas-vite.config.ts --port 5182 --strictPort
import {execFileSync} from 'node:child_process';
import {relative, resolve} from 'node:path';
import {mergeConfig, type Plugin} from 'vite';
import base from '../vite.config';

const RAIZ = resolve(__dirname, '..');
const ref = process.env.LLAMAS_ANTES;
const cambiados = ref ? new Set(execFileSync('git', ['diff', '--name-only', ref, '--', 'src'], {cwd: RAIZ, encoding: 'utf8'}).split('\n').filter(Boolean)) : new Set<string>();
const antes: Plugin = {
  name: 'llamas-antes',
  enforce: 'pre',
  load(id) {
    if (!ref) return null;
    const rel = relative(RAIZ, id.split('?')[0]).replace(/\\/g, '/');
    if (process.env.LLAMAS_ANTES_TODO === '1') {
      if (!rel.startsWith('src/')) return null;
      try { return execFileSync('git', ['show', `${ref}:${rel}`], {cwd: RAIZ, encoding: 'utf8', maxBuffer: 64 << 20}); } catch { return null; }
    }
    if (!cambiados.has(rel)) return null;
    try {
      return execFileSync('git', ['show', `${ref}:${rel}`], {cwd: RAIZ, encoding: 'utf8', maxBuffer: 64 << 20});
    } catch {
      return 'export {};'; // archivo nuevo: en la versión de antes no existía
    }
  },
};
export default mergeConfig(base, {server: {watch: null}, plugins: [antes]});
