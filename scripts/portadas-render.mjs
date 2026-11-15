// Portadas de la pestaña Historia (docs/img/portadas/<id>-<formato>.jpg) para las batallas que no tienen hoja de
// fotogramas: un fotograma de render (render.html, window.eeFoto) de la maniobra (16,5 s) de su proyecto revisado.
// Uso: npm run build && node scripts/portadas-render.mjs [puerto] [id …]   (sin ids: las que no tienen portada)
import {spawn} from 'node:child_process';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5803);
const pedidas = process.argv.slice(3);
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (c) => { try { process.kill(-servidor.pid); } catch {} process.exit(c); };
const batallas = JSON.parse(readFileSync('public/batallas/batallas.json', 'utf8')).batallas;
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const nav = await chromium.launch({executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  const pag = await nav.newPage();
  pag.setDefaultTimeout(600000);
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`);
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 300000});
  for (const b of batallas) {
    for (const f of ['16x9', '9x16']) {
      const salida = `docs/img/portadas/${b.id}-${f}.jpg`;
      if (pedidas.length ? !pedidas.includes(b.id) : existsSync(salida)) continue;
      const p = JSON.parse(readFileSync(`scripts/plantillas/proyectos/${b.proyecto ?? `batalla-historica-${b.id}`}.${f}.json`, 'utf8'));
      const url = await pag.evaluate(([p, ancho]) => window.eeFoto(p, ancho, 16.5).then(async (u) => {
        // A JPEG (las portadas pesan poco).
        const img = new Image();
        img.src = u;
        await img.decode();
        const c = document.createElement('canvas');
        [c.width, c.height] = [img.width, img.height];
        c.getContext('2d').drawImage(img, 0, 0);
        return c.toDataURL('image/jpeg', 0.82);
      }), [p, f === '16x9' ? 640 : 360]);
      writeFileSync(salida, Buffer.from(url.split(',')[1], 'base64'));
      console.log(salida);
    }
  }
  await nav.close();
  fin(0);
} catch (e) {
  console.error(e);
  fin(1);
}
