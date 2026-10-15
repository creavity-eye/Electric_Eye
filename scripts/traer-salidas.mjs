// Trae a tu carpeta de salidas los vídeos de prueba que Claude genera en la nube (rama «salidas» de GitHub): cada uno
// con su carpeta Revisión/<vídeo>/Fotogramas e informe, igual que los que hace Electric Eye en tu PC.
// Uso: npm run traer-salidas   (otra carpeta: npm run traer-salidas -- "E:\Mis vídeos")
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';

const RAIZ = resolve(import.meta.dirname, '..');
const carpeta = () => {
  if (process.argv[2]) return resolve(process.argv[2]);
  if (process.env.EE_SALIDAS) return resolve(process.env.EE_SALIDAS);
  try {
    const c = JSON.parse(readFileSync(join(RAIZ, 'electric-eye.config.json'), 'utf8'));
    if (c.salidas) return resolve(c.salidas);
  } catch {}
  if (process.platform === 'win32' && existsSync('D:\\')) return 'D:\\Electric Eye (Carpeta Madre)\\Salidas';
  return join(RAIZ, 'salidas');
};
const destino = carpeta();
mkdirSync(destino, {recursive: true});

console.log('Descargando la rama «salidas» de GitHub…');
const f = spawnSync('git', ['fetch', 'origin', 'salidas'], {cwd: RAIZ, stdio: 'inherit'});
if (f.status !== 0) process.exit(f.status ?? 1);

// git archive | tar -x: copia los archivos sin tocar tu rama ni tu índice (tar viene con Windows 10 y 11).
console.log(`Copiando a ${destino}…`);
const archivo = spawn('git', ['archive', '--format=tar', 'FETCH_HEAD'], {cwd: RAIZ});
const tar = spawn('tar', ['-x', '-f', '-', '-C', destino], {stdio: ['pipe', 'inherit', 'inherit']});
archivo.stdout.pipe(tar.stdin);
archivo.stderr.pipe(process.stderr);
tar.on('close', (c) => {
  if (c === 0) console.log(`Listo: los vídeos de prueba están en ${destino}`);
  process.exit(c ?? 1);
});
