#!/usr/bin/env node
// Comparador A/B del render CON MAPA (13-11): mismo tramo de fotogramas con mapa, dos veces en el mismo navegador, con el
// motor real (render.html, exportarVideo) y dos juegos de parámetros de página. Dice si la imagen es la misma (por canal:
// media ≤ 0,05/255, ≤ 0,05 % de valores con diferencia > 2, ninguno > 8) y el perfil por paso de cada pase (src/perfil.ts):
// ms por fotograma, espera de teselas, dibujo, repintados y CPU de los repintados. Sale con 1 si la imagen cambia.
// Resultado del 13-11 (SwiftShader, 640×360, fotogramas 300–320 del reel Necoclí → ISS): colocar los rótulos solo en el
// repintado que dibuja dio la MISMA imagen y bajó las colocaciones de una por repintado (732) a 23, pero no la CPU del mapa
// (374 → 399 ms/fotograma, ruido): la colocación no era lo caro de los ~15 repintados por fotograma. No se aplicó.
// Uso: node scripts/comparar-render-mapa.mjs [puerto] [--base=http://127.0.0.1:5195] [--antes=] [--despues=trabajadores=4]
//      [--n=20] [--ancho=640] [--desde=300] [--proyecto=ruta.json] [--guardar=carpeta]
// Sin --base arranca su propio Vite. Con navegador: bash scripts/noche/turno-chromium.sh node scripts/comparar-render-mapa.mjs …
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=') ?? d;
const N = Number(arg('n', 20));
const ANCHO = Number(arg('ancho', 640));
const GUARDAR = arg('guardar', '');
const ANTES = arg('antes', '');
const DESPUES = arg('despues', '');
const ARCHIVO = arg('proyecto', join(RAIZ, 'scripts/cine-graficos/proyectos/necocli-iss.16x9.json'));
const PUERTO = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 0);
const fallos = [];

const leido = JSON.parse(readFileSync(ARCHIVO, 'utf8'));
const p = leido.proyecto ?? leido;
{
  const k = ANCHO / Math.max(p.ancho, p.alto);
  p.ancho = Math.round((p.ancho * k) / 2) * 2;
  p.alto = Math.round((p.alto * k) / 2) * 2;
}

let vite = null;
let base = arg('base', '');
if (!base) {
  const {createServer} = await import('vite');
  vite = await createServer({root: RAIZ, logLevel: 'error', server: {port: PUERTO || 9095 + Math.floor(Math.random() * 400), strictPort: false, watch: null}});
  await vite.listen();
  base = vite.resolvedUrls.local[0].replace(/\/$/, '');
}

const linux = process.platform === 'linux';
const nav = await chromium.launch({
  ...(process.env.EE_NAVEGADOR ? {executablePath: process.env.EE_NAVEGADOR} : {channel: linux ? 'chromium' : 'msedge'}),
  // Lienzos 2D siempre en la CPU: Chrome pasa un lienzo de la GPU a la CPU tras varias lecturas (getImageData), y las dos
  // rutas rasterizan degradados y texto con ±4 niveles de diferencia. Sin esto, el cambio caía en un fotograma distinto en
  // cada pasada (las lecturas del perfil no son las mismas) y la prueba medía el cambio de motor de Skia, no el fotograma.
  args: ['--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-accelerated-2d-canvas',
    ...(linux ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])],
});

/** Renderiza [desde, hasta) con el motor del vídeo y devuelve tiempos, perfil y los cuadros (RGBA). */
const renderizar = async (extra, desde, hasta, etiqueta) => {
  const pag = await nav.newPage();
  pag.on('console', (m) => m.type() === 'error' && console.log(`  [${etiqueta}]`, m.text().slice(0, 160)));
  const cuadros = new Map();
  await pag.exposeFunction('eeGuardarCuadro', (i, b64, png) => {
    cuadros.set(i, Buffer.from(b64, 'base64'));
    if (GUARDAR && png) writeFileSync(join(GUARDAR, `${etiqueta}-f${String(i).padStart(4, '0')}.png`), Buffer.from(png.split(',')[1], 'base64'));
  });
  const q = new URLSearchParams(`perfil=1&desdeF=${desde}&hastaF=${hasta}${extra ? `&${extra}` : ''}`);
  await pag.goto(`${base}/render.html?${q}`, {waitUntil: 'load', timeout: 120000});
  await pag.waitForFunction(() => typeof window.eePerfilVideo === 'function', null, {timeout: 120000});
  await pag.evaluate(([guardar, mitad]) => {
    window.eeMsCuadro = 0;
    window.eeCuadro = async (c, i) => {
      const a = performance.now();
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let s = '';
      for (let k = 0; k < d.length; k += 0x8000) s += String.fromCharCode.apply(null, d.subarray(k, k + 0x8000));
      const png = guardar && (i === mitad || i % 10 === 0) ? c.toDataURL('image/png') : null;
      const pendiente = window.eeGuardarCuadro(i, btoa(s), png);
      window.eeMsCuadro += performance.now() - a;
      await pendiente;
    };
  }, [Boolean(GUARDAR), Math.floor((desde + hasta) / 2)]);
  const r = await pag.evaluate(([p]) => window.eePerfilVideo(p, 960), [p]);
  const msCuadro = await pag.evaluate(() => window.eeMsCuadro);
  await pag.close();
  const n = hasta - desde;
  // Desde que sale el primer fotograma hasta el final (n − 1 fotogramas y el cierre), sin lo que cuesta sacar los cuadros.
  const porFotograma = (r.total - r.primero - msCuadro * ((n - 1) / n)) / Math.max(1, n - 1);
  return {porFotograma, perfil: r.perfil, cuadros, total: r.total, primero: r.primero};
};

try {
  if (GUARDAR) mkdirSync(GUARDAR, {recursive: true});
  const desde = Number(arg('desde', 300));
  const hasta = desde + N;
  // El tramo tiene que ser de fotogramas CON mapa (los tapados por la órbita ya no lo dibujan: prueba-render-veloz).
  {
    const pag = await nav.newPage();
    await pag.goto(`${base}/render.html`, {waitUntil: 'load', timeout: 120000});
    const tapados = await pag.evaluate(async ([p, a, b]) => {
      const m = await import('/src/orbita-tramo.ts');
      let n = 0;
      for (let i = a; i < b; i++) if (m.orbitaTapaMapa(p, i / p.fps)) n++;
      return n;
    }, [p, desde, hasta]);
    await pag.close();
    if (tapados) fallos.push(`el tramo ${desde}–${hasta} tiene ${tapados} fotogramas sin mapa: elige otro con --desde`);
  }
  console.log(`Tramo ${desde}–${hasta} (t = ${(desde / p.fps).toFixed(1)}–${(hasta / p.fps).toFixed(1)} s) a ${p.ancho}×${p.alto}`);
  const antes = await renderizar(ANTES, desde, hasta, 'antes');
  const ahora = await renderizar(DESPUES, desde, hasta, 'ahora');
  // ── 2. Misma imagen ──
  let peor = {media: 0, max: 0};
  for (let i = desde; i < hasta; i++) {
    const a = antes.cuadros.get(i), b = ahora.cuadros.get(i);
    if (!a || !b || a.length !== b.length) { fallos.push(`fotograma ${i}: falta o cambia de tamaño`); continue; }
    let suma = 0, n2 = 0, mx = 0, cnt = 0;
    for (let k = 0; k < a.length; k++) {
      if ((k & 3) === 3) continue;
      const d = Math.abs(a[k] - b[k]);
      suma += d;
      cnt++;
      if (d > 2) n2++;
      if (d > mx) mx = d;
    }
    const m = {media: suma / cnt, frac: n2 / cnt, max: mx};
    peor = {media: Math.max(m.media, peor.media), max: Math.max(m.max, peor.max)};
    if (m.media > 0.05 || m.frac > 0.0005 || m.max > 8) fallos.push(`fotograma ${i}: la imagen cambia (media ${m.media.toFixed(3)}, ${(m.frac * 100).toFixed(3)} % > 2, máx ${m.max})`);
  }
  console.log(`${fallos.some((f) => f.includes('imagen')) ? 'MAL ' : 'bien'} misma imagen en ${hasta - desde} fotogramas (peor: media ${peor.media.toFixed(3)}/255, máx ${peor.max})`);
  // ── 3. Trabajo ──
  const ms = (r, k) => r.perfil?.[k]?.ms ?? 0;
  const n = (r, k) => r.perfil?.[k]?.n ?? 0;
  const fot = (r) => Math.max(1, n(r, 'esperarListo'));
  const cpuA = ms(antes, 'mapa._render') / fot(antes), cpuB = ms(ahora, 'mapa._render') / fot(ahora);
  console.log(`  [${ANTES || 'sin parámetros'}] → [${DESPUES || 'sin parámetros'}]`);
  console.log(`  repintados por fotograma: ${(n(antes, 'renders') / fot(antes)).toFixed(1)} → ${(n(ahora, 'renders') / fot(ahora)).toFixed(1)} · ` +
    `CPU de los repintados (mapa._render): ${cpuA.toFixed(0)} → ${cpuB.toFixed(0)} ms por fotograma`);
  console.log(`  por fotograma: ${(antes.porFotograma / 1000).toFixed(2)} s → ${(ahora.porFotograma / 1000).toFixed(2)} s · ` +
    `esperarListo ${(ms(antes, 'esperarListo') / fot(antes)).toFixed(0)} → ${(ms(ahora, 'esperarListo') / fot(ahora)).toFixed(0)} ms · ` +
    `gpu.mapa ${(ms(antes, 'gpu.mapa') / fot(antes)).toFixed(0)} → ${(ms(ahora, 'gpu.mapa') / fot(ahora)).toFixed(0)} ms (con la máquina cargada es ruido; el 2.º pase encuentra la caché caliente)`);
  writeFileSync(join(GUARDAR || join(RAIZ, '.tmp'), 'render-mapa.json'), JSON.stringify({desde, hasta, ancho: p.ancho, antesQ: ANTES, despuesQ: DESPUES,
    antes: {porFotograma: antes.porFotograma, total: antes.total, perfil: antes.perfil},
    ahora: {porFotograma: ahora.porFotograma, total: ahora.total, perfil: ahora.perfil}}, null, 1));
} finally {
  await nav.close();
  await vite?.close();
}
if (fallos.length) {
  console.log(`\nFALLA (${fallos.length}):\n  · ${fallos.join('\n  · ')}`);
  process.exit(1);
}
console.log('\nMISMA IMAGEN en los dos pases.');
