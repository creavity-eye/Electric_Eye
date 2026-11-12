// Película de cine en el mapa (src/lente-mapa.ts: curva fílmica tipo AgX, hora dorada medida, halation) y pulso de cámara
// (src/camara.ts, pulsoCamara), medidos contra los perfiles del referente (directives/estilo-cine-realista.md; AiTelly
// medido con execution/medir_estilo_video.py: hora dorada R/B 1,25–1,6, contraste 0,45–0,70).
// Renderiza fotogramas REALES con el motor (render.html) del estilo Hiperreal sobre Urabá y los mide con la misma
// definición de métricas que los referentes:
//   · hora dorada (sol a 12°): R/B 1,25–1,60, contraste 0,45–0,70, luces más cálidas que las sombras, ≤ 2 % quemado,
//     y la película acerca el cuadro al perfil (R/B sube frente al mismo fotograma sin película);
//   · tarde por defecto (sol a 20°): la película NO vira el color (|ΔR/B| ≤ 0,06) ni sube el contraste por encima de 0,60;
//   · estilo gráfico (atlas): la película no lo toca (diferencia media < 0,5/255): un dibujo nunca lleva filtro de foto.
// Además, sin navegador: el pulso de cámara es determinista, pequeño (≤ 0,3°) y continuo (sin saltos entre fotogramas).
// Sin caché de la textura hiperreal ($EE_DATOS_GRANDES/hiperreal), la parte del render se omite.
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-cine-pelicula.mjs [puerto] [carpeta para guardar fotogramas]
//      EE_WEB=http://127.0.0.1:9031 … (contra un Vite ya arrancado)
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright-core';
import {pulsoCamara} from '../src/camara.ts';

const PUERTO = Number(process.argv[2] ?? 9032);
const GUARDAR = process.argv[3];
const fallos = [];

// ── 1. Pulso de cámara (sin navegador) ──
for (const tipo of ['mano', 'dron']) {
  let max = 0, salto = 0, prev = pulsoCamara(tipo, 0);
  for (let f = 1; f <= 30 * 20; f++) {
    const d = pulsoCamara(tipo, f / 30);
    max = Math.max(max, Math.abs(d.rumbo), Math.abs(d.inclinacion));
    salto = Math.max(salto, Math.abs(d.rumbo - prev.rumbo), Math.abs(d.inclinacion - prev.inclinacion));
    prev = d;
  }
  const igual = JSON.stringify(pulsoCamara(tipo, 7.3)) === JSON.stringify(pulsoCamara(tipo, 7.3));
  const limSalto = tipo === 'mano' ? 0.06 : 0.01;
  console.log(`${max > 0.3 || salto > limSalto || !igual || max < 0.02 ? 'MAL ' : 'bien'} pulso ${tipo}: máx ${max.toFixed(3)}° · salto por fotograma ${salto.toFixed(4)}° · determinista ${igual}`);
  if (max > 0.3 || max < 0.02) fallos.push(`pulso ${tipo}: amplitud ${max.toFixed(3)}° fuera de 0,02–0,3°`);
  if (salto > limSalto) fallos.push(`pulso ${tipo}: salto ${salto.toFixed(4)}° por fotograma > ${limSalto}`);
  if (!igual) fallos.push(`pulso ${tipo}: no determinista`);
}

// ── 1b. La lente 3D en GPU usa la misma curva que el mapa (reel 3D y mapa casan) ──
{
  const {readFileSync} = await import('node:fs');
  const gl = readFileSync('src/lente-cine.ts', 'utf8'), ts = readFileSync('src/lente-mapa.ts', 'utf8');
  const igual = ['0.018', '0.06', '1.6', '0.7', '0.78', '0.17'].every((c) => gl.includes(c) && ts.includes(c)) && gl.includes('composer.addPass(pelicula)');
  console.log(`${igual ? 'bien' : 'MAL '} lente 3D en GPU con la misma curva fílmica y halation que el mapa`);
  if (!igual) fallos.push('src/lente-cine.ts no lleva la película del mapa (PELICULA_GPU)');
}

// ── 2. Película medida en fotogramas reales ──
const DATOS = join(process.env.EE_DATOS_GRANDES ?? '/tmp/claude-0/datos-grandes', 'hiperreal');
const URABA = [-76.62, 8.5];
const proyecto = (estilo, horaDorada, pelicula) => ({version: 1, esquema: 2, id: 'pelicula', nombre: 'Urabá', creado: '2026-11-11T12:00:00Z',
  ancho: 1920, alto: 1080, fps: 30, duracion: 10, estilo, fuente: 'Copernicus Sentinel-2 · EOX',
  opciones: {idioma: 'es', idiomaElegido: true, relieve: true, etiquetasPaises: false, ciudades: false, rios: true, mares: false, vineta: 0.3,
    ...(estilo === 'hiperreal' ? {acabado: 'hiperreal'} : {}), ...(horaDorada ? {ciudadHoraDorada: true} : {}), pelicula},
  camara: [{id: 'a', t: 0, centro: URABA, zoom: 9.6, rumbo: -15, inclinacion: 45, curva: 'suave', vuelo: false}], elementos: []});
export const PERFIL_DORADA = {rbMin: 1.25, rbMax: 1.6, contrasteMin: 0.45, contrasteMax: 0.7, quemadoMax: 0.02};

if (!existsSync(join(DATOS, 'eox', '0', '0', '0.jpg'))) {
  console.log('Sin caché de la textura hiperreal: render omitido (scripts/hiperreal/preparar-textura.py).');
} else {
  let srv = null, nav = null;
  const base = process.env.EE_WEB ?? `http://127.0.0.1:${PUERTO}`;
  if (!process.env.EE_WEB) srv = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'],
    {stdio: 'ignore', detached: true, env: {...process.env, EE_HIPERREAL_SIN_RED: '1'}});
  const tmp = mkdtempSync(join(tmpdir(), 'pelicula-'));
  try {
    for (let i = 0; i < 240 && !(await fetch(`${base}/render.html`).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));
    const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
    const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
    nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
    const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
    await pag.routeWebSocket(/.*/, () => {});
    await pag.goto(`${base}/render.html`, {waitUntil: 'load', timeout: 600000});
    await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 600000});
    if (GUARDAR) mkdirSync(GUARDAR, {recursive: true});
    const foto = async (nombre, p) => {
      const url = await pag.evaluate(([p]) => window.eeFoto(p, 960, 2), [p]);
      const ruta = join(GUARDAR ?? tmp, `${nombre}.${url.startsWith('data:image/png') ? 'png' : 'jpg'}`);
      writeFileSync(ruta, Buffer.from(url.split(',')[1], 'base64'));
      return ruta;
    };
    await foto('calentar', proyecto('hiperreal', true, true));
    await pag.waitForTimeout(1500);
    const r = {
      dorada: await foto('cine-dorada-despues', proyecto('hiperreal', true, true)),
      doradaSin: await foto('cine-dorada-antes', proyecto('hiperreal', true, false)),
      tarde: await foto('cine-tarde-despues', proyecto('hiperreal', false, true)),
      tardeSin: await foto('cine-tarde-antes', proyecto('hiperreal', false, false)),
    };
    await foto('calentar-atlas', proyecto('atlas', true, true));
    r.atlas = await foto('cine-atlas-despues', proyecto('atlas', true, true));
    r.atlasSin = await foto('cine-atlas-antes', proyecto('atlas', true, false));
    await nav.close(); nav = null;
    const med = spawnSync('python3', ['execution/medir_estilo_video.py', '-', '--imagenes', ...Object.values(r)], {encoding: 'utf8'});
    if (med.status !== 0) throw new Error(`medir_estilo_video.py: ${med.stderr}`);
    const m = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, JSON.parse(med.stdout)[v]]));
    const fila = (n, x) => `${n.padEnd(22)} lum ${x.lum.toFixed(2)} · contraste ${x.contraste.toFixed(2)} · R/B ${x.rb.toFixed(2)} (luces ${x.rb_luces.toFixed(2)}, sombras ${x.rb_sombras.toFixed(2)}) · sat ${x.sat.toFixed(2)} · quemado ${(x.quemado * 100).toFixed(1)} %`;
    for (const k of Object.keys(m)) console.log(`     ${fila(k, m[k])}`);
    const d = m.dorada, P = PERFIL_DORADA;
    // Mínimo sobre TIERRA (el agua se protege del viraje y sigue azul: con el mar de agua viva, azul petróleo, el cuadro
    // entero bajaba a 1,23 con la tierra en hora dorada; 12-11). Máximo sobre el cuadro entero: que el mar no se embarre.
    // Y por DEBAJO de la perspectiva aérea (45 % superior): el aire lejano no es tierra. En los planos de hora dorada de AI
    // Telly (us-space-force) el sexto de arriba da R/B 1,02–1,31 aunque el cuadro esté a 1,4–1,5, y prueba-relieve-luz
    // limita el tinte del aire a ≤ 1,27; medida con la bruma, la tierra bajaba a 1,18 con el suelo de abajo a 1,27–1,32 (12-11).
    const bajo = (f) => f.replace(/(\.\w+)$/, '-bajo$1');
    spawnSync('python3', ['-c', 'import sys\nfrom PIL import Image\nfor a,b in zip(sys.argv[1::2],sys.argv[2::2]):\n im=Image.open(a); w,h=im.size; im.crop((0,int(h*0.45),w,h)).save(b)',
      r.doradaSin, bajo(r.doradaSin), r.dorada, bajo(r.dorada)]);
    const nt = spawnSync('python3', ['execution/naturalidad_foto.py', bajo(r.doradaSin), bajo(r.dorada)], {encoding: 'utf8'});
    const rbT = nt.status === 0 ? JSON.parse(nt.stdout)[bajo(r.dorada)].rb_tierra ?? d.rb : d.rb;
    console.log(`     dorada: R/B de la tierra ${rbT.toFixed(2)}`);
    if (rbT < P.rbMin) fallos.push(`hora dorada: R/B de la tierra ${rbT.toFixed(2)} < ${P.rbMin}`);
    if (d.rb > P.rbMax) fallos.push(`hora dorada: R/B ${d.rb.toFixed(2)} > ${P.rbMax} (el mar se embarra)`);
    if (d.contraste < P.contrasteMin || d.contraste > P.contrasteMax) fallos.push(`hora dorada: contraste ${d.contraste.toFixed(2)} fuera de ${P.contrasteMin}–${P.contrasteMax}`);
    if (d.quemado > P.quemadoMax) fallos.push(`hora dorada: ${(d.quemado * 100).toFixed(1)} % quemado`);
    if (d.rb_luces <= d.rb_sombras) fallos.push('hora dorada: luces no más cálidas que las sombras');
    if (d.rb <= m.doradaSin.rb) fallos.push('hora dorada: la película no acerca el R/B al perfil');
    if (Math.abs(m.tarde.rb - m.tardeSin.rb) > 0.06) fallos.push(`tarde: la película vira el color (ΔR/B ${(m.tarde.rb - m.tardeSin.rb).toFixed(2)})`);
    if (m.tarde.contraste > 0.6) fallos.push(`tarde: contraste ${m.tarde.contraste.toFixed(2)} > 0,60`);
    const dif = spawnSync('python3', ['-c', `import sys,numpy as n;from PIL import Image as I;a,b=[n.asarray(I.open(p).convert('RGB'),dtype=float) for p in sys.argv[1:]];print(abs(a-b).mean())`, r.atlas, r.atlasSin], {encoding: 'utf8'});
    const da = Number(dif.stdout);
    console.log(`     atlas con/sin película: diferencia media ${da.toFixed(2)}/255`);
    if (!(da < 0.5)) fallos.push(`atlas: la película toca un estilo gráfico (diferencia ${da.toFixed(2)})`);
  } catch (e) {
    fallos.push(String(e?.stack ?? e));
    await nav?.close().catch(() => {});
  } finally {
    if (srv) try { process.kill(-srv.pid); } catch {}
    rmSync(tmp, {recursive: true, force: true});
  }
}
if (fallos.length) { console.log('FALLOS:\n- ' + fallos.join('\n- ')); process.exit(1); }
console.log('Película de cine y pulso de cámara: todo bien.');
