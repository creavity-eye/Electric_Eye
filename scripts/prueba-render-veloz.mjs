#!/usr/bin/env node
// Render veloz sin perder calidad (13-11): el reel Necoclí → ISS (1980 fotogramas a 1080p) tiene que caber en ≤ 30 min en
// el PC del usuario. Medido con el perfil por paso (src/perfil.ts): la mitad del vídeo es la vista espacial de la órbita,
// que tapa el mapa entero, y cada uno de esos fotogramas seguía colocando la cámara, aplicando capas, esperando teselas y
// dibujando un mapa a 4K que nadie veía. Ahora esos fotogramas no tocan el mapa (src/exportar.ts, mapaInvisible).
// Esta prueba renderiza con el motor real (render.html, exportarVideo, el mismo bucle del vídeo) el mismo tramo dos veces
// en el mismo navegador: con el mapa siempre (?mapaSiempre=1, como antes) y como ahora. Falla si:
//   · la imagen cambia: por canal, media ≤ 0,05/255, ≤ 0,05 % de valores con diferencia > 2 y ninguno > 8 (SwiftShader es
//     determinista: lo que queda es redondeo);
//   · el fotograma tapado no es al menos 1,5× más rápido que antes, o la espera de teselas (esperarListo) no baja;
//   · el código deja de saltar el mapa en los fotogramas tapados.
// Tramo: los 2 fotogramas antes del primero tapado (el fundido sigue dibujando el mapa) y N tapados.
// Uso: node scripts/prueba-render-veloz.mjs [puerto] [--base=http://127.0.0.1:5192] [--n=20] [--ancho=640] [--guardar=carpeta]
//      [--proyecto=ruta.json] [--desde=F] (desde: primer fotograma del tramo; por defecto, 2 antes del primero tapado)
// Sin --base arranca su propio Vite. Con navegador: ejecutar con flock (una sola página de render a la vez en la máquina).
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=') ?? d;
const N = Number(arg('n', 20));
const ANCHO = Number(arg('ancho', 640));
const GUARDAR = arg('guardar', '');
const ARCHIVO = arg('proyecto', join(RAIZ, 'scripts/cine-graficos/proyectos/necocli-iss.16x9.json'));
const PUERTO = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 0);
const fallos = [];

// ── 1. Código: el bucle salta el mapa en los fotogramas tapados (antes de colocar la cámara) ──
{
  const src = readFileSync(join(RAIZ, 'src/exportar.ts'), 'utf8');
  const f = src.slice(src.indexOf('  async fotograma(t: number) {'), src.indexOf('  private async esperarListo('));
  const salta = /^\s*if \(this\.mapaInvisible\(t\)\) return this\.fotogramaSinMapa\(t\);/m.test(f) &&
    f.indexOf('mapaInvisible(t)') < f.indexOf('ponerVista(');
  const sinMapa = src.slice(src.indexOf('  private fotogramaSinMapa('), src.indexOf('  async fotograma(t: number) {'));
  const limpio = sinMapa && !/esperarListo|componerMapa\(|ponerVista|aplicarElementos\(/.test(sinMapa);
  console.log(`${salta && limpio ? 'bien' : 'MAL '} el fotograma tapado no coloca, no espera ni dibuja el mapa`);
  if (!salta || !limpio) fallos.push('src/exportar.ts: el fotograma tapado por la vista espacial vuelve a tocar el mapa');
}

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
  // Primer fotograma tapado del proyecto (lo calcula la página con el mismo módulo que usa el motor).
  const pag = await nav.newPage();
  await pag.goto(`${base}/render.html`, {waitUntil: 'load', timeout: 120000});
  const tapados = await pag.evaluate(async (p) => {
    const m = await import('/src/orbita-tramo.ts');
    const total = Math.round(p.duracion * p.fps);
    return Array.from({length: total}, (_, i) => m.orbitaTapaMapa(p, i / p.fps));
  }, p);
  await pag.close();
  const primero = tapados.indexOf(true);
  if (primero < 0) throw new Error('El proyecto no tiene fotogramas tapados por la vista espacial');
  // El servidor reparte las piezas con la misma cuenta en node (servidor/tramos.mjs, mapaTapadoEn): tienen que coincidir.
  {
    const {mapaTapadoEn} = await import('../servidor/tramos.mjs');
    const distintos = tapados.map((x, i) => (x !== mapaTapadoEn(p, i / p.fps) ? i : -1)).filter((i) => i >= 0);
    console.log(`${distintos.length ? 'MAL ' : 'bien'} el reparto del servidor ve los mismos ${tapados.filter(Boolean).length} fotogramas tapados que el motor`);
    if (distintos.length) fallos.push(`servidor/tramos.mjs (mapaTapadoEn) y src/orbita-tramo.ts no coinciden en ${distintos.length} fotogramas (p. ej. ${distintos[0]})`);
  }
  const desde = Number(arg('desde', primero - 2));
  const hasta = desde + N + Math.max(0, primero - desde);
  console.log(`Tramo ${desde}–${hasta} (primer fotograma tapado: ${primero}, t = ${(primero / p.fps).toFixed(2)} s) a ${p.ancho}×${p.alto}`);
  const antes = await renderizar('mapaSiempre=1', desde, hasta, 'antes');
  const ahora = await renderizar('', desde, hasta, 'ahora');
  // ── 2. Misma imagen ──
  let peor = {media: 0, frac: 0, max: 0, i: -1};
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
    const m = {media: suma / cnt, frac: n2 / cnt, max: mx, i};
    if (m.media > peor.media || m.max > peor.max) peor = {...m, media: Math.max(m.media, peor.media), max: Math.max(m.max, peor.max)};
    if (m.media > 0.05 || m.frac > 0.0005 || m.max > 8) fallos.push(`fotograma ${i}: la imagen cambia (media ${m.media.toFixed(3)}, ${(m.frac * 100).toFixed(3)} % > 2, máx ${m.max})`);
  }
  console.log(`${fallos.some((f) => f.includes('imagen')) ? 'MAL ' : 'bien'} misma imagen en ${hasta - desde} fotogramas (peor: media ${peor.media.toFixed(3)}/255, máx ${peor.max})`);
  // ── 3. Tiempo ──
  const ms = (r, k) => r.perfil?.[k]?.ms ?? 0;
  const k = antes.porFotograma / Math.max(1, ahora.porFotograma);
  console.log(`${k >= 1.5 ? 'bien' : 'MAL '} por fotograma: ${(antes.porFotograma / 1000).toFixed(2)} s → ${(ahora.porFotograma / 1000).toFixed(2)} s (×${k.toFixed(2)})`);
  console.log(`${ms(ahora, 'esperarListo') < ms(antes, 'esperarListo') ? 'bien' : 'MAL '} espera de teselas (esperarListo): ${(ms(antes, 'esperarListo') / 1000).toFixed(1)} s → ${(ms(ahora, 'esperarListo') / 1000).toFixed(1)} s; dibujo del mapa (gpu.mapa): ${(ms(antes, 'gpu.mapa') / 1000).toFixed(1)} s → ${(ms(ahora, 'gpu.mapa') / 1000).toFixed(1)} s; fotogramas tapados: ${ahora.perfil?.mapaInvisible?.n ?? 0}`);
  if (k < 1.5) fallos.push(`el fotograma tapado no es más rápido (×${k.toFixed(2)} < 1,5)`);
  if (!(ms(ahora, 'esperarListo') < ms(antes, 'esperarListo'))) fallos.push('la espera de teselas no baja');
  writeFileSync(join(GUARDAR || join(RAIZ, '.tmp'), 'render-veloz.json'), JSON.stringify({desde, hasta, primero, ancho: p.ancho,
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
console.log('\nTODO BIEN: los fotogramas tapados por la vista espacial salen idénticos y sin el coste del mapa.');
