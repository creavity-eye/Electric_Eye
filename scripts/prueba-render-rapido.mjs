#!/usr/bin/env node
// Render rápido sin perder calidad (12-11, queja: «De Necoclí a la ISS», 60 s a 1920×1080, ~1,5 s por fotograma).
// La composición del mapa (componerMapa: profundidad, bruma, etalonaje hiperreal, etalonaje de foto, película, lente) se
// mide a 1920×1080 sobre 3 fotogramas reales del reel (scripts/fixtures/render-rapido: t = 1, 30 y 50 s) en SwiftShader:
//   · modo de antes: etalonaje de foto por la CPU (getImageData + bucle por píxel + putImageData del cuadro entero);
//   · modo de ahora: el mismo cálculo en la GPU (src/overlay.ts, etalonajeFotoGPU).
// Falla si la imagen cambia (por canal: media ≤ 0,35/255, ≤ 0,5 % de valores con diferencia > 2 y ninguno > 12) o si
// el modo de ahora empeora en SwiftShader (≤ 1,3× el de antes; ahí la «GPU» es la CPU y la ganancia no se ve: en una
// tarjeta real el etalonaje deja de leer y reescribir el cuadro entero en la CPU).
// Además comprueba en el código del bucle de exportación que la codificación va en paralelo y que el control de calidad
// lee el cuadro una sola vez por fotograma.
// Uso: node scripts/prueba-render-rapido.mjs [puerto] [carpeta para guardar las parejas antes/después]
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = Number(process.argv[2] ?? 9093);
const GUARDAR = process.argv[3];
const FOTOGRAMAS = ['f0030', 'f0900', 'f1500'];
const fallos = [];

// ── 1. Bucle de exportación (src/exportar.ts): codificación solapada con el dibujo y una sola lectura de control ──
{
  const src = readFileSync(join(RAIZ, 'src/exportar.ts'), 'utf8');
  const bucle = src.slice(src.indexOf('for (let i = desdeF; i < hastaF; i++)'), src.indexOf('await hojas.cerrar()'));
  const paralelo = /codificando = fuente\.add\(/.test(bucle) && !/await fuente\.add\(/.test(bucle) && /if \(codificando\) await codificando;\s*await hojas\.cerrar/.test(src);
  const lecturas = (bucle.match(/(medCtx|mctx)\.drawImage\(r\.lienzo/g) ?? []).length;
  console.log(`${paralelo ? 'bien' : 'MAL '} codificación en paralelo con el dibujo del siguiente fotograma`);
  console.log(`${lecturas === 1 ? 'bien' : 'MAL '} control de calidad: ${lecturas} lectura(s) del lienzo por fotograma (debe ser 1)`);
  if (!paralelo) fallos.push('src/exportar.ts: el bucle vuelve a esperar a fuente.add en cada fotograma (codificación en serie)');
  if (lecturas !== 1) fallos.push(`src/exportar.ts: ${lecturas} lecturas del lienzo por fotograma en el control de calidad (debe ser 1)`);
}

// ── 2. Composición a 1920×1080: antes (CPU) y ahora (GPU), misma imagen y más rápida ──
const leido = JSON.parse(readFileSync(join(RAIZ, 'scripts/cine-graficos/proyectos/necocli-iss.16x9.json'), 'utf8'));
const opciones = (leido.proyecto ?? leido).opciones;
const servidor = await createServer({root: RAIZ, configFile: join(RAIZ, 'vite.config.ts'), logLevel: 'error',
  server: {port: PUERTO, strictPort: false, hmr: false, watch: null}});
await servidor.listen();
const base = `http://127.0.0.1:${servidor.config.server.port ?? PUERTO}`;
let nav = null;
try {
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args} : {channel: 'chromium', args});
  const pag = await nav.newPage();
  pag.on('console', (m) => m.text().startsWith('{') && console.log(m.text()));
  pag.on('pageerror', (e) => console.log('[página]', String(e).slice(0, 200)));
  await pag.goto(`${base}/render.html?perfil=1`, {waitUntil: 'load', timeout: 300000});
  const imagenes = FOTOGRAMAS.map((f) => 'data:image/jpeg;base64,' + readFileSync(join(RAIZ, 'scripts/fixtures/render-rapido', f + '.jpg')).toString('base64'));
  const {res: r, etapas} = await pag.evaluate(async ([imagenes, opciones]) => {
    const ov = await import('/src/overlay.ts');
    const W = 1920, H = 1080;
    const g = globalThis;
    const salida = Object.assign(document.createElement('canvas'), {width: W, height: H});
    const ctx = salida.getContext('2d');
    const fuentes = [];
    for (const url of imagenes) {
      const im = new Image();
      im.src = url;
      await im.decode();
      const c = Object.assign(document.createElement('canvas'), {width: W, height: H});
      c.getContext('2d').drawImage(im, 0, 0, W, H);
      fuentes.push(c);
    }
    const vistas = [{zoom: 13.2, inclinacion: 62, lat: 8.42, rumbo: -20}, {zoom: 7.5, inclinacion: 50, lat: 9, rumbo: 10}, {zoom: 4, inclinacion: 20, lat: 10, rumbo: 0}];
    const componer = (i, cpu) => {
      g.eeRenderClasico = cpu;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      const a = performance.now();
      ov.componerMapa(ctx, fuentes[i], W, H, opciones, 'hiperreal', {...vistas[i], fotograma: [30, 900, 1500][i], altoCss: 540});
      ctx.getImageData(0, 0, 1, 1); // espera a que la GPU y el lienzo terminen
      return performance.now() - a;
    };
    const res = [];
    const etapas = {antes: {}, ahora: {}};
    for (let i = 0; i < fuentes.length; i++) {
      componer(i, true); componer(i, false); // calentamiento (sombreadores, lienzos auxiliares)
      const t = {cpu: [], gpu: [], ecpu: [], egpu: []};
      const paso = (modo) => {
        const p = g.eePerfil();
        for (const [k, v] of Object.entries(p)) etapas[modo][k] = (etapas[modo][k] ?? 0) + v.ms;
        return p['cm.etalonajeFoto']?.ms ?? 0;
      };
      g.eePerfil();
      for (let k = 0; k < 3; k++) {
        t.cpu.push(componer(i, true)); t.ecpu.push(paso('antes'));
        t.gpu.push(componer(i, false)); t.egpu.push(paso('ahora'));
      }
      componer(i, true);
      const A = ctx.getImageData(0, 0, W, H).data;
      const urlA = salida.toDataURL('image/png');
      componer(i, false);
      const B = ctx.getImageData(0, 0, W, H).data;
      const urlB = salida.toDataURL('image/png');
      let suma = 0, mas2 = 0, max = 0, n = 0;
      for (let j = 0; j < A.length; j++) {
        if ((j & 3) === 3) continue;
        const d = Math.abs(A[j] - B[j]);
        suma += d; n++;
        if (d > 2) mas2++;
        if (d > max) max = d;
      }
      const med = (v) => [...v].sort((x, y) => x - y)[1];
      res.push({cpu: med(t.cpu), gpu: med(t.gpu), ecpu: med(t.ecpu), egpu: med(t.egpu), media: suma / n, mas2: mas2 / n, max, urlA, urlB});
    }
    g.eeRenderClasico = false;
    return {res, etapas};
  }, [imagenes, opciones]);
  if (GUARDAR) mkdirSync(GUARDAR, {recursive: true});
  let tc = 0, tg = 0;
  r.forEach((x, i) => {
    tc += x.cpu; tg += x.gpu;
    const igual = x.media <= 0.35 && x.mas2 <= 0.005 && x.max <= 12;
    console.log(`${igual ? "bien" : "MAL "} ${FOTOGRAMAS[i]}: composición antes ${x.cpu.toFixed(0)} ms · ahora ${x.gpu.toFixed(0)} ms · etalonaje de foto antes ${x.ecpu} ms · ahora ${x.egpu} ms · diferencia media ` +
      `${x.media.toFixed(3)}/255 · > 2: ${(x.mas2 * 100).toFixed(3)} % · máx ${x.max}`);
    if (!igual) fallos.push(`${FOTOGRAMAS[i]}: la imagen cambia (media ${x.media.toFixed(3)}, > 2 ${(x.mas2 * 100).toFixed(3)} %, máx ${x.max})`);
    if (GUARDAR) {
      writeFileSync(join(GUARDAR, `${FOTOGRAMAS[i]}-antes.png`), Buffer.from(x.urlA.split(',')[1], 'base64'));
      writeFileSync(join(GUARDAR, `${FOTOGRAMAS[i]}-ahora.png`), Buffer.from(x.urlB.split(',')[1], 'base64'));
    }
  });
  const n = r.length * 3;
  for (const e of Object.keys(etapas.antes).sort()) console.log(`     ${e.padEnd(22)} antes ${(etapas.antes[e] / n).toFixed(0).padStart(5)} ms · ahora ${((etapas.ahora[e] ?? 0) / n).toFixed(0).padStart(5)} ms`);
  const k = tg / Math.max(1, tc);
  console.log(`${k <= 1.3 ? 'bien' : 'MAL '} composición 1920×1080: antes ${(tc / r.length).toFixed(0)} ms · ahora ${(tg / r.length).toFixed(0)} ms por fotograma (×${k.toFixed(2)})`);
  if (k > 1.3) fallos.push(`composición: ahora ×${k.toFixed(2)} del tiempo de antes en SwiftShader (tope 1,3: la GPU real no se puede medir aquí)`);
} catch (e) {
  fallos.push(String(e?.stack ?? e));
} finally {
  await nav?.close().catch(() => {});
  await servidor.close();
}
if (fallos.length) {
  console.log('\nFALLOS:\n' + fallos.map((f) => ' · ' + f).join('\n'));
  process.exit(1);
}
console.log('\nRender rápido: TODO BIEN');
