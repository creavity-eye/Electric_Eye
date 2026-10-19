// Renderiza proyectos a vídeo con el motor del render (exportarVideo de src/exportar.ts, vía scripts/catalogo-3d/video.html)
// en Chromium sin interfaz (swiftshader), y con --fotos hace fotogramas sueltos (render.html → eeFoto) para revisar.
// Arranca su propio Vite (puerto 5897, o PUERTO_VIDEO).
// Uso: node scripts/reel-maestro/render.mjs video <proyecto.json> <salida.mp4|webm>
//      node scripts/reel-maestro/render.mjs fotos <proyecto.json> <carpeta> t1,t2,...
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const [modo, fichero, salida, tiempos] = process.argv.slice(2);
const p = JSON.parse(readFileSync(fichero, 'utf8'));
const puerto = Number(process.env.PUERTO_VIDEO ?? 5897);
const servidor = await createServer({root: RAIZ, configFile: resolve(RAIZ, 'vite.config.ts'),
  server: {port: puerto, strictPort: true, hmr: false}, logLevel: 'error'});
await servidor.listen();
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
let codigo = 0;
try {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  pag.on('pageerror', (e) => console.log(`[página] ${String(e).slice(0, 300)}`));
  pag.on('console', (m) => { if (m.text().startsWith('[video]') || m.type() === 'error') console.log(m.text().slice(0, 200)); });
  if (modo === 'fotos') {
    mkdirSync(salida, {recursive: true});
    await pag.goto(`http://127.0.0.1:${puerto}/render.html`, {waitUntil: 'load', timeout: 300000});
    await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 300000});
    for (const t of tiempos.split(',').map(Number)) {
      const d = await pag.evaluate(async ([p, t]) => {
        const m = await import('/src/proyecto.ts');
        return window.eeFoto(m.normalizar(p), 540, t);
      }, [p, t]);
      const f = join(salida, `t${String(t.toFixed(1)).padStart(5, '0')}.png`);
      writeFileSync(f, Buffer.from(d.split(',')[1], 'base64'));
      console.log(`  ${f}`);
    }
  } else {
    await pag.goto(`http://127.0.0.1:${puerto}/scripts/catalogo-3d/video.html`, {waitUntil: 'load', timeout: 300000});
    await pag.waitForFunction(() => window.eeListo, null, {timeout: 300000});
    const t0 = Date.now();
    const r = await pag.evaluate(async ([p]) => {
      const m = await import('/src/proyecto.ts');
      return window.eeVideo(m.normalizar(p), 540);
    }, [p]);
    const ext = r.extension.startsWith('.') ? r.extension : `.${r.extension}`;
    const f = salida.replace(/\.(mp4|webm)$/, '') + ext;
    writeFileSync(f, Buffer.from(r.url.split(',')[1], 'base64'));
    console.log(`  ✓ ${r.codec} en ${Math.round((Date.now() - t0) / 1000)} s → ${f}`);
  }
} catch (e) {
  console.log(`FALLO ${e.message}`);
  codigo = 1;
} finally {
  await nav.close();
  await servidor.close();
}
process.exit(codigo);
