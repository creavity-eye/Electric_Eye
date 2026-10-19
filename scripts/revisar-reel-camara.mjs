// Revisión plano a plano de la cámara de los reels 9:16 (docs/REELS-ESPECIFICACION.md §7): una hoja de contactos por
// escenario con un fotograma a mitad de cada plano, en la VISTA PREVIA DEL EDITOR (index.html, window.eeEditor) o en el
// RENDER (render.html, window.eeFoto). Encima de cada fotograma se dibujan las guías de la rejilla: la franja B (y 470–1050),
// el centro óptico (y = 760, x = 540) con su tolerancia (±80 / ±60 px) y la leyenda fija; así se ve de un vistazo si el
// sujeto está centrado.
//
// Uso (con un servidor del editor en marcha, p. ej. `npx vite --port 5833`):
//   BASE=http://127.0.0.1:5833 node scripts/revisar-reel-camara.mjs [--modo=editor|render|ambos] [--salida=dir] [--faltan] [iran …]
// --faltan: solo las hojas que aún no existen (para seguir tras un corte).
// --tres: tres fotogramas por plano (inicio + 0,15 s, mitad y final − 0,15 s), para el juez de calidad (una fila por plano).
// Sin escenarios, todos los de public/escenarios/indice.json. Las hojas salen en .tmp/reel-camara/ (o --salida).
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {planosDe} from '../servidor/reencuadre.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.env.BASE ?? 'http://127.0.0.1:5174').replace(/\/$/, '');
const args = process.argv.slice(2);
const opcion = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const modo = opcion('modo', 'ambos');
const salida = join(RAIZ, opcion('salida', '.tmp/reel-camara'));
const ids = args.filter((a) => !a.startsWith('--'));
const indice = JSON.parse(readFileSync(join(RAIZ, 'public/escenarios/indice.json'), 'utf8'));
const lista = (Array.isArray(indice) ? indice : indice.escenarios).filter((e) => !ids.length || ids.includes(e.id));
mkdirSync(salida, {recursive: true});

const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});

const tres = args.includes('--tres');
/** Segundos a mitad de cada plano (con --tres, también al poco de empezar y poco antes del corte). */
const momentos = (p) => {
  const pls = planosDe(p.camara);
  return pls.flatMap((pl, i) => {
    const t0 = pl[0].t, t1 = i + 1 < pls.length ? pls[i + 1][0].t : p.duracion;
    const m = +((t0 + t1) / 2).toFixed(2);
    return tres ? [+(t0 + 0.15).toFixed(2), m, +(t1 - 0.15).toFixed(2)] : [m];
  });
};

/** Monta la hoja de contactos en el navegador: fotogramas de 270×480 con las guías de la rejilla. */
const hoja = async (pag, fotos, titulo) => pag.evaluate(async ([fotos, titulo, tres]) => {
  const W = 270, H = 480, col = Math.min(tres ? 6 : 6, fotos.length), filas = Math.ceil(fotos.length / col), cab = 30;
  const c = document.createElement('canvas');
  c.width = col * (W + 6) + 6;
  c.height = filas * (H + 26) + cab + 6;
  const g = c.getContext('2d');
  g.fillStyle = '#111';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#eee';
  g.font = '600 16px sans-serif';
  g.fillText(titulo, 8, 21);
  for (const [i, f] of fotos.entries()) {
    const img = new Image();
    img.src = f.url;
    await img.decode();
    const x = 6 + (i % col) * (W + 6), y = cab + Math.floor(i / col) * (H + 26);
    g.drawImage(img, x, y, W, H);
    const k = W / 1080;
    g.save();
    g.translate(x, y);
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(0,200,255,0.8)';
    g.setLineDash([4, 3]);
    g.strokeRect(120 * k, 470 * k, 840 * k, 580 * k); // franja B
    g.setLineDash([]);
    g.strokeStyle = 'rgba(255,40,200,0.9)';
    g.strokeRect((540 - 60) * k, (760 - 80) * k, 120 * k, 160 * k); // tolerancia del centro
    g.beginPath();
    g.moveTo(0, 760 * k); g.lineTo(W, 760 * k);
    g.moveTo(540 * k, 470 * k); g.lineTo(540 * k, 1050 * k);
    g.stroke();
    g.restore();
    g.fillStyle = '#ddd';
    g.font = '12px sans-serif';
    g.fillText(tres ? `plano ${Math.floor(i / 3) + 1}${'abc'[i % 3]} · t=${f.t}s` : `plano ${i + 1} · t=${f.t}s`, x + 2, y + H + 16);
  }
  return c.toDataURL('image/jpeg', 0.8);
}, [fotos, titulo, tres]);

const guardar = (url, nombre) => writeFileSync(join(salida, nombre), Buffer.from(url.split(',')[1], 'base64'));

if (modo === 'render' || modo === 'ambos') {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`${BASE}/render.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
  for (const e of lista) {
    if (args.includes('--faltan') && existsSync(join(salida, `${e.id}-render.jpg`))) continue;
    const p0 = JSON.parse(readFileSync(join(RAIZ, 'public', e.proyectos.v), 'utf8'));
    const p = {...p0, ancho: 540, alto: 960};
    const fotos = [];
    const perdidos = [];
    for (const t of momentos(p0)) {
      const [url, cajas] = await pag.evaluate(async ([p, t]) => [await window.eeFoto(p, 303.75, t), window.eeTextosReel()], [p, t]);
      fotos.push({t, url});
      // Rótulos que deberían verse enteros en ese segundo y que el motor de rótulos ha descartado (no caben sin pisar).
      const norm = (x) => String(x ?? '').toLocaleUpperCase('es').replace(/\s+/g, ' ').trim();
      const puestos = new Set(cajas.filter((c) => c.tipo === 'rotulo').map((c) => norm(c.texto)));
      for (const e of p0.elementos) {
        if (e.tipo !== 'texto' || e.oculto || !String(e.texto ?? '').trim()) continue;
        const f = e.fundido ?? 0.4;
        if (t < (e.desde ?? 0) + f || (e.hasta != null && t > e.hasta - f)) continue;
        if (!puestos.has(norm(e.texto))) perdidos.push(`t=${t}: «${e.texto}» no se pinta (${puestos.size} rótulos en pantalla)`);
      }
    }
    writeFileSync(join(salida, `${e.id}-rotulos.txt`), perdidos.join('\n') + (perdidos.length ? '\n' : ''));
    if (perdidos.length) console.log(`  ${e.id}: ${perdidos.length} rótulo(s) sin pintar\n    ${perdidos.join('\n    ')}`);
    guardar(await hoja(pag, fotos, `${e.id} 9:16 · render`), `${e.id}-render.jpg`);
    console.log(`render ${e.id}: ${fotos.length} planos`);
  }
  await pag.close();
}

if (modo === 'editor' || modo === 'ambos') {
  const pag = await nav.newPage({viewport: {width: 1600, height: 1000}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`${BASE}/index.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeEditor === 'object', null, {timeout: 180000});
  await pag.click('[data-vista="editor"]');
  for (const e of lista) {
    if (args.includes('--faltan') && existsSync(join(salida, `${e.id}-editor.jpg`))) continue;
    const p = JSON.parse(readFileSync(join(RAIZ, 'public', e.proyectos.v), 'utf8'));
    await pag.evaluate((p) => window.eeEditor.abrir(p), p);
    await pag.waitForTimeout(3000);
    await pag.evaluate(() => Promise.race([window.eeEditor.quieto(), new Promise((r) => setTimeout(r, 30000))]));
    const fotos = [];
    for (const t of momentos(p)) {
      await pag.evaluate(async (t) => {
        window.eeEditor.irA(t);
        await Promise.race([window.eeEditor.quieto(), new Promise((r) => setTimeout(r, 20000))]);
      }, t);
      await pag.waitForTimeout(300);
      // Recorte de la página por la caja del marco (sin esperar a que esté «estable»: el mapa repinta siempre).
      const caja = await pag.locator('#marco').boundingBox();
      const png = await pag.screenshot({clip: caja, timeout: 180000});
      fotos.push({t, url: `data:image/png;base64,${png.toString('base64')}`});
    }
    guardar(await hoja(pag, fotos, `${e.id} 9:16 · vista previa del editor`), `${e.id}-editor.jpg`);
    console.log(`editor ${e.id}: ${fotos.length} planos`);
  }
  await pag.close();
}
await nav.close();
