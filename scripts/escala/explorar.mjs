// Exploración: medidas de cada pieza (cuerpo, en unidades del modelo) frente a su ficha. Salida: .tmp/medidas.json
import {chromium} from 'playwright-core';
import {writeFileSync} from 'node:fs';
const {createServer} = await import('vite');
const srv = await createServer({root: process.cwd(), logLevel: 'error', server: {host: '127.0.0.1', port: 8601, strictPort: true, hmr: false, watch: null}});
await srv.listen();
const nav = await chromium.launch({executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
const pag = await nav.newPage();
pag.on('pageerror', (e) => console.log('[pag]', String(e).slice(0, 200)));
await pag.goto('http://127.0.0.1:8601/render.html', {waitUntil: 'domcontentloaded'});
const r = await pag.evaluate(async () => {
  const m = await import('/src/modelos3d.ts');
  const cat = await import('/src/catalogo3d.ts');
  const er = await import('/src/escala-real.ts');
  const out = [];
  for (const p of cat.catalogo3d()) {
    const g = m.crearPieza(p.clave);
    if (!g) { out.push({c: p.clave, nul: 1}); continue; }
    const md = er.medidasModelo(p.tipo, er.medirCuerpo(g));
    out.push({c: p.clave, t: p.tipo, m: p.metros, md: [md.largo, md.ancho, md.alto], aj: er.ajusteDe(p.clave)});
  }
  return out;
});
writeFileSync('.tmp/medidas.json', JSON.stringify(r));
await nav.close(); await srv.close();
