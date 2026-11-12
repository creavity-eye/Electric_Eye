#!/usr/bin/env node
// Render rápido sin perder calidad (12-11, queja: «De Necoclí a la ISS», 60 s a 1920×1080, ~1,5 s por fotograma).
// Desde la noche del 12-11 toda la composición va en UN contexto WebGL2 (src/compositor-gl.ts): profundidad de campo,
// bruma, perspectiva, niveles, etalonajes, película, halation y lente, con una subida y una bajada del cuadro. Se compara
// con la ruta clásica (?renderClasico=1: blur() del lienzo, getImageData/putImageData) en 8 composiciones: el reel
// hiperreal (3 fotogramas) y atlas, atlas hiperreal, satélite con ciudad 3D, noche con etalonaje de archivo y tierra.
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
// Casos extra (solo imagen, una medida): [nombre, estilo, fotograma de entrada, opciones encima de las del reel, vista].
const EXTRA = [
  ['atlas', 'atlas', 1, {desenfoque: 0.6}, {zoom: 7.5, inclinacion: 55, lat: 9, rumbo: 10}],
  ['atlas-hiperreal', 'atlas', 1, {desenfoque: 0.6, acabado: 'hiperreal'}, {zoom: 7.5, inclinacion: 58, lat: 9, rumbo: 10}],
  ['satelite-ciudad', 'satelite', 0, {desenfoque: 0.35, ciudad3d: true}, {zoom: 13.4, inclinacion: 70, lat: 8.42, rumbo: -20}],
  ['noche-archivo', 'noche', 2, {desenfoque: 0.45, etalonaje: 0.6}, {zoom: 6, inclinacion: 52, lat: 10, rumbo: 0}],
  ['tierra-foco', 'tierra', 1, {desenfoque: 1.2}, {zoom: 8, inclinacion: 40, lat: 9, rumbo: 0, foco: 0.62, apertura: 1.6}],
];
const fallos = [];

// ── 1. Bucle de exportación (src/exportar.ts): codificación solapada con el dibujo y una sola lectura de control ──
{
  const src = readFileSync(join(RAIZ, 'src/exportar.ts'), 'utf8');
  const bucle = src.slice(src.indexOf('for (let i = desdeF; i < hastaF; i++)'), src.indexOf('await hojas.cerrar()'));
  const paralelo = /codificando = fuente\.add\(/.test(bucle) && !/await fuente\.add\(/.test(bucle) && /if \(codificando\) await codificando;\s*await hojas\.cerrar/.test(src);
  // El control de calidad vive en controlCalidad (lo comparten el vídeo de un tirón y las piezas del render en paralelo):
  // el bucle lo llama una vez por fotograma y él lee el lienzo una sola vez.
  const control = src.slice(src.indexOf('const controlCalidad = '), src.indexOf('const grabarFotogramas = '));
  const lecturas = (bucle.match(/cc\.medir\(r\.lienzo/g) ?? []).length === 1 ? (control.match(/(medCtx|mctx)\.drawImage\(lienzo/g) ?? []).length : 0;
  console.log(`${paralelo ? 'bien' : 'MAL '} codificación en paralelo con el dibujo del siguiente fotograma`);
  console.log(`${lecturas === 1 ? 'bien' : 'MAL '} control de calidad: ${lecturas} lectura(s) del lienzo por fotograma (debe ser 1)`);
  if (!paralelo) fallos.push('src/exportar.ts: el bucle vuelve a esperar a fuente.add en cada fotograma (codificación en serie)');
  if (lecturas !== 1) fallos.push(`src/exportar.ts: ${lecturas} lecturas del lienzo por fotograma en el control de calidad (debe ser 1)`);
}

// ── 1a. Borrador rápido (servidor/render.mjs, paraBorrador): 720p, ≤ 30 fps, sin desenfoques; el final no se toca ──
{
  const {paraBorrador} = await import('../servidor/render.mjs');
  const leido0 = JSON.parse(readFileSync(join(RAIZ, 'scripts/cine-graficos/proyectos/necocli-iss.16x9.json'), 'utf8'));
  const p0 = {...(leido0.proyecto ?? leido0), ancho: 1920, alto: 1080, fps: 60, opciones: {...(leido0.proyecto ?? leido0).opciones, desenfoque: 0.6, desenfoqueMovimiento: true}};
  const copia = JSON.stringify(p0);
  const b = paraBorrador(p0);
  const v = paraBorrador({...p0, ancho: 1080, alto: 1920});
  const ok = b.ancho === 1280 && b.alto === 720 && b.fps === 30 && b.opciones.desenfoque === 0 && b.opciones.desenfoqueMovimiento === false &&
    v.ancho === 720 && v.alto === 1280 && JSON.stringify(p0) === copia && p0.opciones.desenfoque === 0.6;
  console.log(`${ok ? 'bien' : 'MAL '} borrador: ${b.ancho}×${b.alto} a ${b.fps} fps, profundidad de campo ${b.opciones.desenfoque}, desenfoque de movimiento ${b.opciones.desenfoqueMovimiento}; el proyecto final intacto`);
  if (!ok) fallos.push('paraBorrador: el borrador debe ser 720p, ≤ 30 fps, sin profundidad de campo ni desenfoque de movimiento, sin tocar el proyecto final');
}

// ── 1c. Vídeo final con supermuestreo ×2 también sin tarjeta gráfica (el borrador, ×1 con ?ss=1) ──
{
  const ex = readFileSync(join(RAIZ, 'src/exportar.ts'), 'utf8');
  const sv = readFileSync(join(RAIZ, 'servidor/render.mjs'), 'utf8');
  const ok = /this\.ss = forzado === 1 \|\| forzado === 2 \? forzado : this\.videoFinal \|\| conGpu\(\) \? tope : 1;/.test(ex) &&
    /r\.videoFinal = true;/.test(ex) && /if \(t\?\.borrador\) q\.set\('ss', '1'\)/.test(sv);
  console.log(`${ok ? 'bien' : 'MAL '} vídeo final con supermuestreo ×2 aunque no haya tarjeta; borrador ×1`);
  if (!ok) fallos.push('src/exportar.ts: el vídeo final debe ir a ×2 siempre (videoFinal) y el borrador a ×1');
}

// ── 1b. El compositor de la GPU no lee ni filtra el cuadro entero en el lienzo 2D ──
{
  const src = readFileSync(join(RAIZ, 'src/compositor-gl.ts'), 'utf8');
  const malos = ['getImageData', 'putImageData', '.filter = `blur', "filter = 'blur"].filter((x) => src.includes(x));
  console.log(`${malos.length ? 'MAL ' : 'bien'} compositor-gl.ts sin getImageData/putImageData ni blur() del lienzo${malos.length ? ': ' + malos.join(', ') : ''}`);
  if (malos.length) fallos.push('src/compositor-gl.ts usa ' + malos.join(', '));
  const ov = readFileSync(join(RAIZ, 'src/overlay.ts'), 'utf8');
  const usa = /if \(!renderClasico\(\) && compositorGLPedido\(\) && componerGL\(ctx, w, h, planComposicion\(/.test(ov);
  console.log(`${usa ? 'bien' : 'MAL '} componerMapa ofrece el compositor de la GPU (experimental, ?compositorGL=1)`);
  if (!usa) fallos.push('src/overlay.ts: componerMapa ya no usa componerGL');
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
  pag.on('console', (m) => (m.text().startsWith('{') || m.text().includes('[compositor-gl]')) && console.log(m.text().slice(0, 600)));
  pag.on('pageerror', (e) => console.log('[página]', String(e).slice(0, 200)));
  await pag.goto(`${base}/render.html?perfil=1`, {waitUntil: 'load', timeout: 300000});
  const imagenes = FOTOGRAMAS.map((f) => 'data:image/jpeg;base64,' + readFileSync(join(RAIZ, 'scripts/fixtures/render-rapido', f + '.jpg')).toString('base64'));
  const {res: r, etapas, extra, borrador, calidad, activo} = await pag.evaluate(async ([imagenes, opciones, EXTRA]) => {
    const ov = await import('/src/overlay.ts');
    const cg = await import('/src/compositor-gl.ts');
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
    const componer = (i, cpu, estilo = 'hiperreal', opc = opciones, vista = vistas[i], exacto = true) => {
      g.eeRenderClasico = cpu;
      g.eeCompositorExacto = exacto; // la comparación de imagen idéntica, en el modo exacto (8 bits entre etapas)
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      const a = performance.now();
      ov.componerMapa(ctx, fuentes[i], W, H, opc, estilo, {...vista, fotograma: [30, 900, 1500][i], altoCss: 540});
      ctx.getImageData(0, 0, 1, 1); // espera a que la GPU y el lienzo terminen
      return performance.now() - a;
    };
    const comparar = (A, B) => {
      let suma = 0, mas2 = 0, max = 0, n = 0;
      for (let j = 0; j < A.length; j++) {
        if ((j & 3) === 3) continue;
        const d = Math.abs(A[j] - B[j]);
        suma += d; n++;
        if (d > 2) mas2++;
        if (d > max) max = d;
      }
      return {media: suma / n, mas2: mas2 / n, max};
    };
    const res = [];
    const etapas = {antes: {}, ahora: {}};
    for (let i = 0; i < fuentes.length; i++) {
      componer(i, true); componer(i, false); // calentamiento (sombreadores, lienzos auxiliares)
      const t = {cpu: [], gpu: [], ecpu: [], egpu: []};
      const paso = (modo) => {
        const p = g.eePerfil();
        for (const [k, v] of Object.entries(p)) etapas[modo][k] = (etapas[modo][k] ?? 0) + v.ms;
        return Object.entries(p).filter(([k2]) => k2 === 'cm.etalonajeFoto' || k2 === 'cm.gl.etalonaje').reduce((x, [, v]) => x + v.ms, 0);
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
      const med = (v) => [...v].sort((x, y) => x - y)[1];
      res.push({cpu: med(t.cpu), gpu: med(t.gpu), ecpu: med(t.ecpu), egpu: med(t.egpu), ...comparar(A, B), urlA, urlB});
    }
    const extra = [];
    for (const [nombre, estilo, i, mas, vista] of EXTRA) {
      const opc = {...opciones, ...mas};
      componer(i, true, estilo, opc, vista); componer(i, false, estilo, opc, vista);
      const cpu = componer(i, true, estilo, opc, vista);
      const A = ctx.getImageData(0, 0, W, H).data;
      const urlA = salida.toDataURL('image/png');
      const gpu = componer(i, false, estilo, opc, vista);
      const B = ctx.getImageData(0, 0, W, H).data;
      const urlB = salida.toDataURL('image/png');
      extra.push({nombre, cpu, gpu, ...comparar(A, B), urlA, urlB});
    }
    // Calidad al techo (vídeo final): coma flotante, tablas interpoladas y tramado. Frente al modo exacto, la misma imagen
    // salvo el ruido de ±1 nivel (sin sesgo), y sin bandas: rampa lisa tipo cielo/mar por todo el proceso del hiperreal.
    const calidad = {};
    {
      g.eeCompositorGL = true;
      componer(1, false, 'hiperreal', opciones, vistas[1], true);
      const A = ctx.getImageData(0, 0, W, H).data;
      componer(1, false, 'hiperreal', opciones, vistas[1], false);
      const B = ctx.getImageData(0, 0, W, H).data;
      let suma = 0, sesgo = 0, n = 0, max = 0;
      for (let j = 0; j < A.length; j++) {
        if ((j & 3) === 3) continue;
        const d = B[j] - A[j];
        suma += Math.abs(d); sesgo += d; n++;
        if (Math.abs(d) > max) max = Math.abs(d);
      }
      calidad.media = suma / n; calidad.sesgo = sesgo / n; calidad.max = max;
      const rampa = Object.assign(document.createElement('canvas'), {width: W, height: H});
      const rc = rampa.getContext('2d');
      const gr = rc.createLinearGradient(0, 0, W, 0);
      gr.addColorStop(0, 'rgb(28,52,78)'); gr.addColorStop(1, 'rgb(46,74,104)');
      rc.fillStyle = gr; rc.fillRect(0, 0, W, H);
      const tramo = (exacto) => {
        g.eeRenderClasico = false; g.eeCompositorExacto = exacto;
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
        ov.componerMapa(ctx, rampa, W, H, {...opciones, desenfoque: 0}, 'hiperreal', {zoom: 4, inclinacion: 0, lat: 10, fotograma: 7, altoCss: 540});
        // Fila media, canal verde, promediada en 9 filas (el ojo integra el tramado): el escalón más largo en px.
        const d = ctx.getImageData(0, H / 2 - 4, W, 9).data;
        const fila = new Float32Array(W);
        for (let x = 0; x < W; x++) { let t = 0; for (let k = 0; k < 9; k++) t += d[(k * W + x) * 4 + 1]; fila[x] = t / 9; }
        let largo = 0, run = 1;
        for (let x = 1; x < W; x++) { if (Math.abs(fila[x] - fila[x - 1]) < 1e-3) run++; else { largo = Math.max(largo, run); run = 1; } }
        return Math.max(largo, run);
      };
      calidad.bandaExacto = tramo(true); calidad.bandaCalidad = tramo(false);
      // Una composición 1920×1080 por el compositor (modo exacto) frente a la clásica: tiempo y diferencia (informativo).
      componer(1, true); const C = ctx.getImageData(0, 0, W, H).data;
      const t0 = performance.now(); componer(1, false); calidad.msGL = performance.now() - t0;
      calidad.difGL = comparar(C, ctx.getImageData(0, 0, W, H).data);
      g.eeCompositorGL = false;
    }
    // Anisotropía al máximo en las texturas con mipmaps (src/filtrado.ts).
    {
      const c = document.createElement('canvas').getContext('webgl2');
      const ext = c?.getExtension('EXT_texture_filter_anisotropic');
      if (ext) {
        const t = c.createTexture(); c.bindTexture(c.TEXTURE_2D, t);
        c.texParameteri(c.TEXTURE_2D, c.TEXTURE_MIN_FILTER, c.LINEAR_MIPMAP_NEAREST);
        calidad.aniso = c.getTexParameter(c.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT);
        calidad.anisoMax = c.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
        calidad.trilineal = c.getTexParameter(c.TEXTURE_2D, c.TEXTURE_MIN_FILTER) === c.LINEAR_MIPMAP_LINEAR;
      }
    }
    g.eeCompositorExacto = false;
    // Composición del borrador (1280×720, sin profundidad de campo) frente a la final (1920×1080), por la ruta nueva.
    const sb = Object.assign(document.createElement('canvas'), {width: 1280, height: 720});
    const cb = sb.getContext('2d');
    const tb = [], tf = [];
    for (let k = 0; k < 4; k++) {
      g.eeRenderClasico = false;
      let a = performance.now();
      cb.fillRect(0, 0, 1280, 720);
      ov.componerMapa(cb, fuentes[1], 1280, 720, {...opciones, desenfoque: 0}, 'hiperreal', {...vistas[1], fotograma: 900, altoCss: 540});
      cb.getImageData(0, 0, 1, 1);
      if (k) tb.push(performance.now() - a);
      a = performance.now();
      ctx.fillRect(0, 0, W, H);
      ov.componerMapa(ctx, fuentes[1], W, H, {...opciones, desenfoque: 0.6}, 'hiperreal', {...vistas[1], fotograma: 900, altoCss: 540});
      ctx.getImageData(0, 0, 1, 1);
      if (k) tf.push(performance.now() - a);
    }
    const borrador = {b: [...tb].sort((x, y) => x - y)[1], f: [...tf].sort((x, y) => x - y)[1]};
    g.eeRenderClasico = false;
    return {res, etapas, extra, borrador, calidad, activo: cg.compositorGLActivo()};
  }, [imagenes, opciones, EXTRA]);
  console.log(`     (experimental) compositor WebGL2 ${activo ? 'activo' : 'desactivado tras un error de WebGL'}`);
  {
    const k = borrador.b / borrador.f;
    console.log(`${k <= 0.6 ? 'bien' : 'MAL '} composición del borrador 1280×720 sin profundidad de campo ${borrador.b.toFixed(0)} ms · final 1920×1080 ${borrador.f.toFixed(0)} ms (×${k.toFixed(2)}; el mapa, ×${((1280 * 720) / (1920 * 1080 * 4)).toFixed(2)} de píxeles con supermuestreo)`);
    if (k > 0.6) fallos.push(`borrador: su composición tarda ×${k.toFixed(2)} de la final (debe ser ≤ 0,6)`);
  }
  {
    const c = calidad;
    const okI = c.media <= 1 && Math.abs(c.sesgo) <= 0.25 && c.max <= 12;
    console.log(`     (experimental, ${okI ? 'bien' : 'mal'}) vídeo final (coma flotante y tramado) frente al exacto: diferencia media ${c.media.toFixed(3)}/255, sesgo ${c.sesgo.toFixed(3)}, máx ${c.max}`);

    const okB = c.bandaCalidad * 4 <= c.bandaExacto;
    console.log(`     (experimental, ${okB ? 'bien' : 'mal'}) bandas en una rampa lisa (cielo/mar): escalón más largo ${c.bandaExacto} px en 8 bits por etapa → ${c.bandaCalidad} px con tramado`);

    if (c.anisoMax != null) {
      const okA = c.aniso === c.anisoMax && c.anisoMax > 1 && c.trilineal;
      console.log(`${okA ? 'bien' : 'MAL '} texturas con mipmaps: trilineal ${c.trilineal}, anisotropía ${c.aniso} de ${c.anisoMax}`);
      if (!okA) fallos.push(`anisotropía ${c.aniso} de ${c.anisoMax} (trilineal ${c.trilineal})`);
    } else console.log('     (este navegador no tiene EXT_texture_filter_anisotropic: anisotropía sin comprobar)');
  }
  console.log(`     (experimental) compositor GL 1920×1080 f0900: ${calidad.msGL?.toFixed(0)} ms · diferencia media ${calidad.difGL?.media.toFixed(3)} · máx ${calidad.difGL?.max}`);
  for (const x of extra) {
    const igual = x.media <= 0.35 && x.mas2 <= 0.005 && x.max <= 12;
    console.log(`${igual ? 'bien' : 'MAL '} ${x.nombre}: antes ${x.cpu.toFixed(0)} ms · ahora ${x.gpu.toFixed(0)} ms · diferencia media ` +
      `${x.media.toFixed(3)}/255 · > 2: ${(x.mas2 * 100).toFixed(3)} % · máx ${x.max}`);
    if (!igual) fallos.push(`${x.nombre}: la imagen cambia (media ${x.media.toFixed(3)}, > 2 ${(x.mas2 * 100).toFixed(3)} %, máx ${x.max})`);
    if (GUARDAR) {
      mkdirSync(GUARDAR, {recursive: true});
      writeFileSync(join(GUARDAR, `${x.nombre}-antes.png`), Buffer.from(x.urlA.split(',')[1], 'base64'));
      writeFileSync(join(GUARDAR, `${x.nombre}-ahora.png`), Buffer.from(x.urlB.split(',')[1], 'base64'));
    }
  }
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
