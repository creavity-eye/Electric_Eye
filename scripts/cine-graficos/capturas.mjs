// Capturas antes/después de los gráficos de cine junto al referente (us-space-force): por proyecto y formato, una fila
// por gráfico con [referente | antes (ES) | después (ES) | después (EN)]. Escribe docs/img/cine-graficos/<id>-<formato>.jpg.
// Uso: node scripts/cine-graficos/capturas.mjs [--puerto=8900]   (arranca su propio Vite en ese puerto y lo cierra)
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = Number(process.argv.find((a) => a.startsWith('--puerto='))?.slice(9) ?? 8900);
const SAL = join(RAIZ, 'docs', 'img', 'cine-graficos');
mkdirSync(SAL, {recursive: true});
const leer = (n) => JSON.parse(readFileSync(join(RAIZ, 'scripts', 'cine-graficos', 'proyectos', `${n}.json`), 'utf8'));
/** Pasa un proyecto al idioma pedido con las traducciones de cada elemento (como localizarProyecto de src/proyecto.ts). */
export const localizar = (p, idioma) => {
  const q = structuredClone(p);
  q.opciones = {...q.opciones, idioma};
  for (const e of q.elementos) for (const [k, v] of Object.entries(e.traducciones?.[idioma] ?? {})) e[k] = v;
  return q;
};
const HOJAS = join(RAIZ, 'referencias', 'videos', 'us-space-force', 'hojas');
const REF = {paso: ['hoja-005.jpg', 640, 540], guia: ['hoja-005.jpg', 1600, 540], cifra: ['hoja-017.jpg', 640, 0]};
const CASOS = {
  ataque: [['paso', 4.9, 'PASO 1 · misiles'], ['cifra', 8.2, 'Cifra 1 450 km'], ['paso', 10.1, 'PASO 2 · interceptación'], ['guia', 11.2, 'Guía → Cúpula de Hierro'], ['guia', 13.4, 'Guía → Arrow 3']],
  'necocli-iss': [['paso', 6.6, 'PASO 1 · despegue'], ['guia', 7.4, 'Guía → plataforma'], ['cifra', 12, 'Cifra 121 m'], ['paso', 15.3, 'PASO 2 · separación'], ['guia', 32, 'Guía → torre'], ['cifra', 41, 'Cifra 28 000 km/h'], ['paso', 57, 'PASO 6 · acoplamiento']],
};

const vite = spawn('npx', ['vite', '--port', String(puerto), '--strictPort', '--host', '127.0.0.1'], {cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'], detached: true});
const cerrar = () => { try { process.kill(-vite.pid, 'SIGTERM'); } catch { /* ya cerrado */ } };
process.on('exit', cerrar);
await new Promise((ok, mal) => {
  const t = setTimeout(() => mal(new Error('Vite no arranca')), 90000);
  vite.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(t); ok(); } });
});
const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
try {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`http://127.0.0.1:${puerto}/render.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeFotosCine === 'function', null, {timeout: 180000});
  const fotos = async (p, ts) => {
    const q = {...p, ancho: p.ancho > p.alto ? 960 : 540, alto: p.ancho > p.alto ? 540 : 960};
    return pag.evaluate(async ([q, ts]) => window.eeFotosCine(q, q.ancho / 1.7778, ts, true), [q, ts]);
  };
  for (const [id, casos] of Object.entries(CASOS)) for (const f of ['16x9', '9x16']) {
    const ts = casos.map((c) => c[1]);
    const antes = await fotos(leer(`${id}.${f}.antes`), ts);
    const es = await fotos(localizar(leer(`${id}.${f}`), 'es'), ts);
    const en = await fotos(localizar(leer(`${id}.${f}`), 'en'), ts);
    const refs = Object.fromEntries(Object.entries(REF).map(([k, [h]]) => [k, `data:image/jpeg;base64,${readFileSync(join(HOJAS, h)).toString('base64')}`]));
    const url = await pag.evaluate(async ([casos, antes, es, en, refs, REF, f, id]) => {
      const vertical = f === '9x16';
      const W = vertical ? 270 : 480, H = vertical ? 480 : 270, RW = 480, RH = 270, cab = 34, pie = 22, g = 8;
      const c = document.createElement('canvas');
      c.width = RW + 3 * W + 5 * g;
      c.height = cab + casos.length * (Math.max(H, RH) + pie + g) + g;
      const x = c.getContext('2d');
      x.fillStyle = '#111';
      x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = '#eee';
      x.font = '600 16px sans-serif';
      x.fillText(`${id} ${f} · referente (us-space-force) | antes (ES) | después (ES) | después (EN)`, g, 22);
      const img = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
      for (const [n, [tipo, t, rotulo]] of casos.entries()) {
        const y = cab + n * (Math.max(H, RH) + pie + g);
        const [, sx, sy] = REF[tipo];
        x.drawImage(await img(refs[tipo]), sx, sy, 320, 180, g, y, RW, RH);
        for (const [k, lista] of [antes, es, en].entries()) {
          const fr = lista.find((q) => q.t === t);
          if (fr?.url) x.drawImage(await img(fr.url), RW + 2 * g + k * (W + g), y, W, H);
        }
        x.fillStyle = '#ccc';
        x.font = '13px sans-serif';
        x.fillText(`${rotulo} · t=${t}s`, g, y + Math.max(H, RH) + 16);
      }
      return c.toDataURL('image/jpeg', 0.86);
    }, [casos, antes, es, en, refs, REF, f, id]);
    const out = join(SAL, `${id}-${f}.jpg`);
    writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
    console.log(out);
    // Detalle a tamaño real del «después» (ES) del primer gráfico de cada tipo, para juzgar la letra.
    for (const tipo of ['paso', 'guia', 'cifra']) {
      const caso = casos.find((c) => c[0] === tipo);
      const fr = caso && es.find((q) => q.t === caso[1]);
      if (fr?.url) writeFileSync(join(SAL, `${id}-${f}-${tipo}.jpg`), Buffer.from(fr.url.split(',')[1], 'base64'));
    }
  }
} finally {
  await nav.close();
  cerrar();
}
process.exit(0);
