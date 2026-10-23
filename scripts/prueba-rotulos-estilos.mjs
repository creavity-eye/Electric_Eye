// Regla 16 en todos los estilos (docs/APRENDIZAJES.md): un nombre automático tapado por un texto de la pieza se apaga.
// Antes solo valía en el atlas: en el hipsométrico «ÁFRICA» quedaba bajo «ROMA EN SU APOGEO» y las ciudades bajo los
// títulos. Con el motor real (dist/render.html) y la muestra de épocas (scripts/epocas/muestra-estilos-16x9.json y -9x16.json, la de
// scripts/epocas/hojas.mjs más un texto sobre Berlín) en los 6 estilos, a 16:9 y 9:16, comprueba que:
//   1. en el plano de Roma (8,5 s) el nombre de África (época de 100 d. C.) se apaga por «ROMA EN SU APOGEO»;
//   2. fuera del atlas (que en un plano con foco solo rotula capitales de la historia), Berlín se apaga bajo su texto (23,5 s).
// Uso: node scripts/prueba-rotulos-estilos.mjs [puerto]   (necesita `npm run build`)
import {spawn} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5943);
const ESTILOS = ['atlas', 'hipsometrico', 'tierra', 'noche-dramatica', 'coberturas', 'grabado'];
const muestra = (f) => JSON.parse(readFileSync(new URL(`./epocas/muestra-estilos-${f}.json`, import.meta.url), 'utf8'));
const srv = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (c) => { try { process.kill(-srv.pid); } catch {} process.exit(c); };
const fallos = [];
try {
  for (let i = 0; i < 60 && !(await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
  for (const fmt of ['16x9', '9x16']) {
    const base = muestra(fmt);
    for (const estilo of ESTILOS) {
      const p = {...base, estilo};
      const [ancho, alto] = [p.ancho, p.alto];
      const mirar = (t) => pag.evaluate(async ([p, t]) => {
        window.eeApagados();
        await window.eeFoto(p, 640, t);
        return window.eeApagados();
      }, [p, t]);
      const roma = await mirar(8.5);
      const africa = roma.paises.find((x) => /fric/i.test(x.nombre));
      const caso = `${estilo} ${ancho}×${alto}`;
      // El atlas en 9:16 no rotula África en ese plano (no cabe entera en la franja nítida): nada que apagar.
      if (!(estilo === 'atlas' && fmt === '9x16') && (!africa || !/apogeo/i.test(africa.por))) fallos.push(`${caso}: el nombre de África no se apaga bajo «ROMA EN SU APOGEO» (apagados: ${JSON.stringify(roma.paises)})`);
      let berlin = null;
      if (estilo !== 'atlas') {
        berlin = (await mirar(23.5)).ciudades.find((c) => /berl[ií]n/i.test(c.ciudad));
        if (!berlin) fallos.push(`${caso}: Berlín no se apaga bajo su texto`);
      }
      console.log(`${caso}: África ${africa ? 'apagada' : 'VISIBLE'} [${roma.paises.map((x) => x.nombre).join(', ')}]${estilo === 'atlas' ? '' : ` · Berlín ${berlin ? 'apagada' : 'VISIBLE'}`}`);
    }
  }
  await nav.close();
} catch (e) {
  fallos.push(String(e?.stack ?? e));
}
if (fallos.length) {
  console.log(`FALLO (${fallos.length}):\n- ${fallos.join('\n- ')}`);
  fin(1);
}
console.log('Regla 16 en los 6 estilos: bien.');
fin(0);
