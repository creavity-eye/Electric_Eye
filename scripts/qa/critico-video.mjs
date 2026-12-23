#!/usr/bin/env node
// Crítico de vídeo (regla dura 11, 12-11: «tu evaluador de outputs debe ser mejor»). El barrido por fotogramas sueltos
// dio por bueno un reel con el cohete que crece de golpe, cortes secos, el regreso del propulsor ilegible y planos negros
// en el espacio. Esto revisa el VÍDEO ENTERO como lo vería el espectador: renderiza el proyecto con el mismo motor
// (render.html → eeFotos) a N fotogramas por segundo y mide, con execution/critico_video.py:
//   CORTE      cambio de plano (diferencia de imagen alta) y planos más cortos de 1,5 s (AI Telly: mediana ~4 s)
//   VACIO      cuadro casi negro y sin detalle (> 55 %): el espectador no ve nada
//   ESCALA     el sujeto brillante (penacho/cuerpo claro) cambia de área > ×2,5 entre dos fotogramas del MISMO plano,
//              o el penacho ocupa > 22 % del cuadro (más grande que la geografía que cuenta)
//   TEXTO      cajas de texto que se pisan, o más de 4 bloques de texto a la vez (saturación; AI Telly ≤ 2–3)
// Falla si hay algún hallazgo alto. Uso:
//   node scripts/qa/critico-video.mjs <proyecto.json> [--fps=1] [--escala=0.35] [--desde=0] [--hasta=fin] [--salida=.tmp/critico]
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const op = (k, d) => (args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1]) ?? d;
const proyectoRuta = args.find((a) => !a.startsWith('--'));
if (!proyectoRuta) { console.error('uso: critico-video.mjs <proyecto.json> [--fps=1] [--escala=0.35]'); process.exit(2); }
const p0 = JSON.parse(readFileSync(proyectoRuta, 'utf8'));
const FPS = +op('fps', 1), ESCALA = +op('escala', 0.35), DESDE = +op('desde', 0), HASTA = +op('hasta', p0.duracion);
const PUERTO = +op('puerto', 9297);
const SAL = resolve(op('salida', join(RAIZ, '.tmp/critico', basename(proyectoRuta, '.json'))));
rmSync(SAL, {recursive: true, force: true});
mkdirSync(SAL, {recursive: true});

const srv = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1', ...(op('dist', '') ? ['--outDir', op('dist', '')] : [])], {cwd: RAIZ, stdio: 'ignore', detached: true});
let nav, codigo = 1;
try {
  let listo = false;
  for (let i = 0; i < 240 && !listo; i++) {
    listo = await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false);
    if (!listo) await new Promise((r) => setTimeout(r, 500));
  }
  if (!listo) throw new Error(`vite preview no respondió en 2 min (puerto ${PUERTO})`);
  nav = await chromium.launch({executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  const p = {...p0, ancho: Math.round(p0.ancho * ESCALA / 2) * 2, alto: Math.round(p0.alto * ESCALA / 2) * 2};
  const pag = await nav.newPage({viewport: {width: Math.max(p.ancho, 800), height: Math.max(p.alto, 600)}});
  // --bloquear=<host>: corta las peticiones a ese servidor (diagnóstico: p. ej. NASA GIBS sin red).
  if (op('bloquear', '')) await pag.route((u) => u.hostname === op('bloquear', ''), (r) => r.abort());
  // --consola: avisos y errores de la página (diagnóstico de recursos que no cargan: texturas, teselas).
  if (args.includes('--consola')) pag.on('console', (m) => { if (m.type() !== 'log' && m.type() !== 'debug') console.log(`[página ${m.type()}] ${m.text().slice(0, 300)}`); });
  // --init=<js>: se ejecuta antes de la página (calibraciones: p. ej. globalThis.eeRelevoLuz = {exposicion: 0.9}).
  if (op('init', '')) await pag.addInitScript(decodeURIComponent(op('init', '')));
  await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load', timeout: 180000});
  await pag.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 180000});
  const ts = [];
  for (let t = DESDE; t <= Math.min(HASTA, p0.duracion - 0.05) + 1e-6; t += 1 / FPS) ts.push(+t.toFixed(3));
  const fotos = [];
  const traza = [];
  await pag.evaluate(() => { window.eeTrazaRelevo = []; });
  // Por tandas de 12: un fallo de WebGL a mitad no pierde todo el barrido.
  for (let i = 0; i < ts.length; i += 12) {
    // eeFotosCritico (src/render.ts): textos y, aparte, las cajas de los sujetos 3D (cohete, torre y mesa, penacho, vapor),
    // que el juez usa para no tomar la mesa con vapor por un pueblo (execution/juez_extra/pueblo.py). Con un dist/ viejo, eeFotos.
    const r = await pag.evaluate(([pp, a, t]) => (window.eeFotosCritico ?? window.eeFotos)(pp, a, t, true), [p, p.ancho, ts.slice(i, i + 12)]);
    for (const f of r) {
      if (!f.url) continue;
      const nombre = `t${f.t.toFixed(2).padStart(6, '0')}.png`;
      writeFileSync(join(SAL, nombre), Buffer.from(f.url.split(',')[1], 'base64'));
      const textos = Array.isArray(f.cajas) ? f.cajas : (f.cajas?.textos ?? []);
      const sujetos = Array.isArray(f.cajas) ? [] : (f.cajas?.sujetos ?? []);
      fotos.push({t: f.t, archivo: nombre, cajas: textos.filter((c) => c?.caja && String(c.texto ?? '').trim()).map((c) => ({caja: c.caja, texto: String(c.texto).slice(0, 40), ...(c.tipo ? {tipo: c.tipo} : {})})),
        sujetos: sujetos.filter((c) => c?.caja).map((c) => ({caja: c.caja, texto: String(c.texto ?? '').slice(0, 40), tipo: 'vehiculo',
          ...(Array.isArray(c.traza) && c.traza.length ? {traza: c.traza} : {})}))});
    }
    traza.push(...await pag.evaluate(() => (window.eeTrazaRelevo ?? []).splice(0)));
    process.stdout.write(`  ${Math.min(i + 12, ts.length)}/${ts.length} fotogramas\r`);
  }
  // Cortes del montaje (tomas con «corte»): el crítico los suma a los que ve por diferencia de imagen.
  const cortesProyecto = (p0.camara ?? []).filter((k) => k.corte && k.t > DESDE && k.t <= HASTA).map((k) => k.t);
  // Estilo de mapa (22-12): el crítico y el juez aplican a cada género su vara (execution/genero_estilo.py).
  writeFileSync(join(SAL, 'fotos.json'), JSON.stringify({proyecto: proyectoRuta, estilo: p0.estilo ?? null, ancho: p.ancho, alto: p.alto, anchoCajas: 1080, fps: FPS, cortesProyecto, fotos, ...(traza.length ? {trazaRelevo: traza} : {})}, null, 1));
  const r = spawnSync('python3', [join(RAIZ, 'execution/critico_video.py'), SAL], {stdio: 'inherit'});
  codigo = r.status ?? 1;
} catch (e) {
  console.error('critico-video:', e?.message ?? e);
} finally {
  await nav?.close();
  try { process.kill(-srv.pid); } catch { /* cerrado */ }
}
process.exit(codigo);
