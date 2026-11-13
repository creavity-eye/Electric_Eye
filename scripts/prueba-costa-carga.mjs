#!/usr/bin/env node
// La orilla carga y el mapa llega a «listo» con la cámara de seguimiento (13-11, render del PC del usuario, RTX 4050,
// reel Necoclí → ISS por piezas de 300 fotogramas: «3 fotogramas seguidos esperaron en vano a que cargara el mapa» en
// t≈7,6 y t≈26,6 y el render paró). Medido en SwiftShader con t27 suelto: la cobertura pedía 843 teselas z16 que el
// servidor pinta una a una (la cámara mira al propulsor a 8 km y MapLibre elegía el nivel del suelo como si estuviera
// cerca) y las 67 de la orilla (/costa), añadidas en el primer fotograma, se quedaban detrás en la cola única de imágenes
// de MapLibre sin pedirse nunca: golfo con la foto cruda (bloques del mosaico Sentinel-2) y franja somera medida como
// tierra por el etalonaje (PUEBLO-CREMA). Arreglo: src/costa-viva.ts costaEnEstilo (la orilla, primera en el estilo) y
// src/exportar.ts (nivel de la cobertura según el suelo, espera de «listo» que cuenta desde la última tesela que llegó).
// Comprueba, con t7,6 y t27 sueltos y como inicio de pieza (1 s de calentamiento) y la pieza t20 → t30 seguida a 2 fps:
// espera de «listo» < 20 s y sin agotarse, > 0 peticiones /costa con todas sus teselas cargadas, la cobertura con
// ≤ 200 teselas, y en t27 sin meseta crema (execution/juez_extra/pueblo.py < 1,2 %).
// Uso: node scripts/prueba-costa-carga.mjs [--rapida]   (rápida: sin la pieza t20 → t30)
import {spawn, execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const SAL = join(RAIZ, '.tmp/prueba-costa-carga');
mkdirSync(SAL, {recursive: true});
const rapida = process.argv.includes('--rapida');
let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };
const PUERTO = Number(process.argv.find((a) => /^\d+$/.test(a))) || 9331;
const srv = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {cwd: RAIZ, stdio: 'ignore', detached: true});
let nav;
try {
  let listo = false;
  for (let i = 0; i < 240 && !listo; i++) {
    listo = await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false);
    if (!listo) await new Promise((r) => setTimeout(r, 500));
  }
  if (!listo) throw new Error('vite preview no respondió (¿falta npm run build?)');
  nav = await chromium.launch({executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  const p0 = JSON.parse(readFileSync(join(RAIZ, 'scripts/cine-graficos/proyectos/necocli-iss.16x9.json'), 'utf8'));
  const p = {...p0, ancho: 672, alto: 378};
  // Cada caso en una página nueva (sin teselas de otro caso en la caché del mapa ni del navegador).
  const caso = async (nombre, tiempos) => {
    const pag = await nav.newPage({viewport: {width: 960, height: 600}});
    let costa = 0;
    pag.on('request', (r) => { if (/\/costa\/\d+\/\d+\/\d+\.png/.test(r.url())) costa++; });
    await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load', timeout: 180000});
    await pag.waitForFunction(() => typeof window.eeFotosCritico === 'function', null, {timeout: 180000});
    const fotos = await pag.evaluate(([pp, a, t]) => window.eeFotosCritico(pp, a, t, true), [p, p.ancho, tiempos]);
    const e = await pag.evaluate(() => window.eeEstadoFuentes());
    await pag.close();
    const ult = fotos[fotos.length - 1];
    const f = `${SAL}/${nombre}.png`;
    if (ult?.url) writeFileSync(f, Buffer.from(ult.url.split(',')[1], 'base64'));
    // Todas las esperas, también la del fotograma de calentamiento (el primero de la lista se pinta dos veces).
    const esperas = e.esperas ?? [];
    // El primero es el frío (estilo, fuentes y teselas desde cero; en SwiftShader 10–21 s): < 30 s, el plazo sin progreso.
    // Los siguientes, < 20 s.
    const fria = esperas[0]?.[1] ?? 0;
    const peor = Math.max(0, ...esperas.slice(1).map((x) => x[1]));
    const agotadas = esperas.filter((x) => x[2]).length;
    const c = e.costa ?? {}, cob = e['cobertura-suelo'] ?? {};
    const cargadas = c.estados?.loaded ?? 0, pend = Object.entries(c.estados ?? {}).filter(([k]) => k !== 'loaded' && k !== 'errored').reduce((a, [, n]) => a + n, 0);
    ok(fria < 30000 && peor < 20000 && !agotadas, `${nombre}: espera de «listo» ${(fria / 1000).toFixed(1)} s el fotograma frío (< 30 s) y ${(peor / 1000).toFixed(1)} s los demás (< 20 s), ${agotadas} agotadas`);
    ok(costa > 0 && cargadas > 0 && !pend, `${nombre}: orilla pedida (${costa} peticiones /costa) y cargada (${cargadas} teselas, ${pend} pendientes)`);
    ok((cob.visibles ?? 1e9) <= 200, `${nombre}: cobertura con ${cob.visibles} teselas (≤ 200; la cámara de seguimiento pedía 843)`);
    return {f, e};
  };
  for (const t of [7.6, 27]) {
    const s = await caso(`suelto-t${t}`, [t]);
    await caso(`pieza-t${t}`, [t - 1, t - 0.5, t]);
    if (t === 27) {
      const crema = +execFileSync('python3', ['-c', 'import sys; sys.path.insert(0, "execution/juez_extra"); import pueblo; from PIL import Image; print(pueblo.mancha_crema(Image.open(sys.argv[1]))[0])', s.f], {cwd: RAIZ, encoding: 'utf8'}).trim();
      ok(crema < 0.012, `t27 suelto: sin meseta crema ni golfo crudo (${(100 * crema).toFixed(2)} % < 1,2 %)`);
    }
  }
  if (!rapida) {
    const ts = []; for (let t = 20; t <= 30 + 1e-6; t += 0.5) ts.push(+t.toFixed(2));
    await caso('pieza-t20-t30', ts);
  }
} catch (e) {
  console.error('prueba-costa-carga:', e?.message ?? e); fallos++;
} finally {
  await nav?.close();
  try { process.kill(-srv.pid); } catch { /* cerrado */ }
}
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTODO BIEN: la orilla carga y el mapa llega a «listo» con la cámara de seguimiento');
process.exit(fallos ? 1 : 0);
