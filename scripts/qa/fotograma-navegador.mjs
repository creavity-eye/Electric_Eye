// Fotograma REAL del navegador para medirlo contra su referente (17-11): lo que pinta render.html con el compositor entero
// (película, lente, profundidad de campo), no una composición de node. Para las pruebas que calibran una capa en node
// (scripts/prueba-luz-urbana.mjs 10): la luz urbana daba en node R/B 1,74 y ámbar 67 % y en el fotograma 1,28 y 21 %.
//
// fotogramaNavegador(casos, {dist, dir, sinPin}) → [{ruta, zoom, teselas}] con cada caso {sitio, estilo, t, opciones?} del
// barrido global (scripts/qa/global.mjs, proyectoGlobal) a 960×540 como el cazador; `teselas`: rutas de /luz-urbana/ pedidas.
//  · PNG (eeFoto), nunca el JPEG del cazador: el de Chromium es 4:2:0 y diluye el color de las luces de 1 px (R/B 1,68 → 1,56).
//  · sinPin: sin el pin del sitio; su cartela blanca entra en «lo encendido» (R/B 1,0) y la referencia real no la tiene.
// Sirve dist/ (o `dist`) con vite preview y Chromium por software, como scripts/qa/cazar.mjs; nunca los deja vivos.
import {spawn} from 'node:child_process';
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';
import {existsSync} from 'node:fs';
import {coordenadas, teselaHiperreal, tipoImagen} from '../../servidor/hiperreal-teselas.mjs';
import {teselaGebco} from '../../servidor/gebco-teselas.mjs';
import {proyectoGlobal} from './global.mjs';
import {RAIZ} from './casos.mjs';

export const fotogramaNavegador = async (casos, {dist = null, dir = join(RAIZ, '.tmp', 'fotograma-navegador'), sinPin = true} = {}) => {
  mkdirSync(dir, {recursive: true});
  const puerto = 6000 + ((process.pid + 500) % 1000) * 7;
  const srv = spawn('npx', ['vite', 'preview', '--port', String(puerto), '--strictPort', '--host', '127.0.0.1', ...(dist ? ['--outDir', dist] : [])],
    {cwd: RAIZ, stdio: 'ignore', detached: true});
  const matar = () => { try { process.kill(-srv.pid); } catch { /* ya cerrado */ } };
  process.once('exit', matar);
  let nav = null;
  try {
    for (let i = 0; i < 120 && !(await fetch(`http://127.0.0.1:${puerto}/render.html`).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));
    const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
    const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
    nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
    const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
    await pag.routeWebSocket(/.*/, () => {});
    // Lo que sirve servidor/iniciar.mjs y no vite preview (como el cazador): la foto del Hiperreal (la luna de los estilos de
    // noche) y la batimetría.
    await pag.route(/\/(hiperreal|gebco)\//, async (ruta) => {
      const p = new URL(ruta.request().url()).pathname;
      if (p.startsWith('/hiperreal/')) {
        const c = coordenadas(p.slice('/hiperreal/'.length));
        const b = c ? await teselaHiperreal(...c).catch(() => null) : null;
        return b ? ruta.fulfill({status: 200, contentType: tipoImagen(b), body: b}) : ruta.fulfill({status: 404, body: ''});
      }
      const m = p.match(/^\/gebco\/(\d+)\/(\d+)\/(\d+)\.png$/);
      const b = m ? await teselaGebco(+m[1], +m[2], +m[3]).catch(() => null) : null;
      return b ? ruta.fulfill({status: 200, contentType: 'image/png', body: b}) : ruta.fulfill({status: 204, body: ''});
    });
    let teselas = [];
    pag.on('request', (r) => { if (/\/luz-urbana\//.test(r.url())) teselas.push(new URL(r.url()).pathname); });
    await pag.goto(`http://127.0.0.1:${puerto}/render.html`, {waitUntil: 'load', timeout: 180000});
    await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
    await pag.evaluate(() => { window.eeDiagnostico = (m) => { window.__zoom = m.getZoom(); }; });
    const res = [];
    for (const c of casos) {
      const p0 = proyectoGlobal(c.sitio, c.estilo);
      const p = {...p0, ancho: 960, alto: 540, opciones: {...p0.opciones, ...(c.opciones ?? {})}, ...(sinPin ? {elementos: []} : {})};
      teselas = [];
      const url = await pag.evaluate(([pp, t]) => window.eeFoto(pp, 960, t), [p, c.t]);
      const ruta = join(dir, `navegador-${c.sitio[0]}-${c.estilo}-t${c.t}.png`);
      writeFileSync(ruta, Buffer.from(url.split(',')[1], 'base64'));
      res.push({ruta, zoom: await pag.evaluate(() => window.__zoom), teselas: [...new Set(teselas)]});
    }
    return res;
  } finally {
    await nav?.close().catch(() => {});
    matar();
  }
};
