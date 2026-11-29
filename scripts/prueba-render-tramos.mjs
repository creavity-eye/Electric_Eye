#!/usr/bin/env node
// Render en paralelo por piezas (12-11; servidor/tramos.mjs, servidor/render.mjs motorTramos, src/exportar.ts
// abrirSesionPiezas). Queja del usuario: el reel Necoclí → ISS a 1080p iba a 0,34 fotogramas/s (~1 h 40 min) y la barra
// de progreso volvía atrás (un reintento relanzaba el vídeo entero desde el fotograma 0).
//   1. Reparto: piezas contiguas, sin huecos, con bordes en múltiplos de la hoja de contactos; N automático (8 en el PC
//      del usuario: 16 hilos, 31 GB; 1 sin tarjeta gráfica; EE_RENDER_TRAMOS lo fija); progreso monótono aunque falle
//      una pieza; control de calidad combinado = el de una sola página.
//   2. Servidor con el render simulado y 3 páginas: una pieza que falla a mitad y otra que se cuelga se repiten SOLAS
//      (sin relanzar el trabajo: nunca «reintentando»), la barra nunca baja y el trabajo termina listo.
//   3. Render real corto (reel necocli-iss.16x9, 4 s a 640×360 y 10 fps): el vídeo de una sola página (eeRender) frente
//      al de 2 páginas por piezas unidas sin recodificar (unirPiezas): mismo número de fotogramas y duración, y misma
//      imagen fotograma a fotograma (diferencia media ≤ 0,5/255; ffmpeg solo para decodificar en la prueba).
//   4. Tasa (29-11, juez del PC «6,5 Mbps < 8»): el render codifica siempre con el codificador de la CPU (una sola página
//      iba con el de la tarjeta), el QP leído de las cabeceras (servidor/h264-qp.mjs) es el de ffmpeg y el vídeo unido
//      queda en el techo de calidad (QP ≤ QP_TECHO) como el de un tirón.
// Uso: node scripts/prueba-render-tramos.mjs [puerto vite] [--sin-real]
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {createServer as servidorHttp} from 'node:http';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ProgresoTramos, codificadorRender, combinarCalidad, analizarCambios, medirHervor, fotogramasPorHoja, mapaTapadoEn, pesoPieza, pesosFotogramas, repartirPiezas, repartirTrabajadores,
  segundosPieza, tasaVideo, tramosAutomaticos, unirPiezas} from '../servidor/tramos.mjs';
import {QP_TECHO} from '../servidor/h264-qp.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 9317);
const SIN_REAL = process.argv.includes('--sin-real');
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
let fallos = 0;
const caso = async (nombre, fn) => {
  try {
    await fn();
    console.log(`  bien ${nombre}`);
  } catch (e) {
    fallos++;
    console.log(`  MAL  ${nombre}\n       ${String(e?.stack ?? e).split('\n').slice(0, 5).join('\n       ')}`);
  }
};

// ── 1. Reparto, N, progreso y calidad ─────────────────────────────────────────────────────────────────────────
console.log('1. Reparto y cuentas');
await caso('piezas contiguas, sin huecos y con bordes en múltiplos de la hoja (2055 fotogramas a 30 fps, 8 páginas)', () => {
  for (const [total, fps, n] of [[2055, 30, 8], [1980, 30, 4], [40, 10, 2], [7, 30, 3], [3601, 60, 6], [250, 25, 2]]) {
    const pz = repartirPiezas(total, fps, segundosPieza(total, fps, n));
    assert.equal(pz[0].desde, 0);
    assert.equal(pz.at(-1).hasta, total);
    for (let i = 1; i < pz.length; i++) assert.equal(pz[i].desde, pz[i - 1].hasta);
    for (const x of pz) assert.equal(x.desde % fotogramasPorHoja(fps), 0, `${total}@${fps}: pieza en ${x.desde}`);
    const colas = repartirTrabajadores(pz, n);
    assert.ok(colas.length <= n && colas.every((c) => c.length));
    assert.deepEqual(colas.flat().map((x) => x.k), pz.map((x) => x.k), 'cada página, un bloque contiguo y en orden');
  }
});
await caso('codificador del render: el de la CPU en todos los ordenadores, también con una sola página (29-11)', () => {
  // Render del PC del 23-11 16:50: una página → codificador de la tarjeta (Media Foundation) → 6,5 Mbps en rango completo.
  assert.equal(codificadorRender({}), 'software');
  assert.equal(codificadorRender({EE_RENDER_CODIFICADOR: 'auto'}), 'auto');
  const render = readFileSync(new URL('../servidor/render.mjs', import.meta.url), 'utf8');
  assert.ok(/const cod = codificadorRender\(\);/.test(render) && !/\? 'software' : 'auto'/.test(render), 'render.mjs no usa codificadorRender (una página iba con el de la tarjeta)');
  const exp = readFileSync(new URL('../src/exportar.ts', import.meta.url), 'utf8');
  assert.ok(/const elegirCodificador = async \(p: Proyecto, preferencia: 'auto' \| 'software' = 'software'\)/.test(exp), 'exportar.ts: la exportación del editor no va con el codificador de la CPU');
});
await caso('QP de H.264 leído de las cabeceras = el de ffmpeg -debug pict (CAVLC, CABAC, imágenes B y pesos)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ee-qp-'));
  try {
    for (const [nombre, opc] of [['cabac', ['-crf', '23', '-bf', '3']], ['pesos', ['-crf', '30', '-x264-params', 'weightp=2:bframes=2:b-pyramid=normal']], ['cavlc', ['-qp', '20', '-coder', '0', '-bf', '0']]]) {
      const f = join(dir, `${nombre}.mp4`);
      const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=30', '-t', '2', '-c:v', 'libx264', ...opc, f]);
      if (r.status !== 0) { console.log(`       (sin libx264: no se compara ${nombre})`); continue; }
      const ff = spawnSync('ffmpeg', ['-hide_banner', '-threads', '1', '-debug', 'pict', '-i', f, '-f', 'null', '-'], {encoding: 'utf8'}).stderr;
      const deFf = [...ff.matchAll(/slice:1 F mb:0 [IPB].*?qp:(\d+)/g)].map((m) => Number(m[1])).slice(1); // ffmpeg repite el primero
      const leido = spawnSync(process.execPath, ['--input-type=module', '-e', `import {qpVideo, lectorQp} from ${JSON.stringify(new URL('../servidor/h264-qp.mjs', import.meta.url).href)};
        const {Input, FilePathSource, ALL_FORMATS, EncodedPacketSink} = await import('mediabunny');
        const e = new Input({source: new FilePathSource(${JSON.stringify(f)}), formats: ALL_FORMATS}); const v = await e.getPrimaryVideoTrack();
        const c = await v.getDecoderConfig(); const d = c.description; const lq = lectorQp(new Uint8Array(d.buffer ?? d, d.byteOffset ?? 0, d.byteLength));
        const o = []; for await (const p of new EncodedPacketSink(v).packets()) o.push(lq.fotograma(p.data)); console.log(o.join(' '));`], {encoding: 'utf8', cwd: RAIZ}).stdout.trim();
      assert.equal(leido, deFf.join(' '), `${nombre}: QP por fotograma distinto de ffmpeg`);
    }
  } finally { rmSync(dir, {recursive: true, force: true}); }
});
await caso('reparto por coste: con la órbita barata (mapa tapado) cada página recibe un trabajo parecido', () => {
  const leido = JSON.parse(readFileSync(new URL('./cine-graficos/proyectos/necocli-iss.16x9.json', import.meta.url), 'utf8'));
  const p = leido.proyecto ?? leido;
  const [total, fps, n] = [1980, 30, 6];
  const pesos = pesosFotogramas(p, total, fps);
  const tapados = pesos.filter((x) => x < 1).length;
  assert.ok(tapados > 800 && tapados < 1000, `fotogramas tapados por la órbita: ${tapados}`);
  assert.ok(mapaTapadoEn(p, 50) && !mapaTapadoEn(p, 20), 'la órbita tapa el mapa en t = 50 s y no en t = 20 s');
  const pz = repartirPiezas(total, fps, segundosPieza(total, fps, n));
  const desequilibrio = (colas) => {
    const c = colas.map((q) => q.reduce((s, x) => s + pesoPieza(x, pesos), 0));
    return Math.max(...c) / (c.reduce((a, b) => a + b, 0) / c.length);
  };
  const porFotogramas = desequilibrio(repartirTrabajadores(pz, n));
  const porCoste = desequilibrio(repartirTrabajadores(pz, n, pesos));
  assert.deepEqual(repartirTrabajadores(pz, n, pesos).flat().map((x) => x.k), pz.map((x) => x.k), 'bloques contiguos y en orden');
  assert.ok(porCoste <= 1.2 && porCoste < porFotogramas, `la página más cargada: ×${porCoste.toFixed(2)} de la media (por fotogramas ×${porFotogramas.toFixed(2)})`);
  // Sin órbita, el peso es el número de fotogramas (mismo reparto que antes).
  const sin = {...p, elementos: p.elementos.filter((e) => !e.orbita)};
  assert.deepEqual(repartirTrabajadores(pz, n, pesosFotogramas(sin, total, fps)), repartirTrabajadores(pz, n));
});
await caso('N automático: 6 en el PC del usuario (16 hilos, 31 GB, tarjeta), 1 sin tarjeta, EE_RENDER_TRAMOS manda', () => {
  assert.equal(tramosAutomaticos({total: 2055, fps: 30, gpu: true, nucleos: 16, memoriaGB: 31, libreGB: 26, forzado: ''}), 6);
  assert.equal(tramosAutomaticos({total: 2055, fps: 30, gpu: true, nucleos: 8, memoriaGB: 16, libreGB: 20, forzado: ''}), 4);
  // Con la memoria LIBRE (12-11: con Brave abierto, 6 páginas agotaron los 31 GB del PC del usuario): 12 GB libres → 2 páginas.
  assert.equal(tramosAutomaticos({total: 2055, fps: 30, gpu: true, nucleos: 16, memoriaGB: 31, libreGB: 12, forzado: ''}), 2);
  assert.equal(tramosAutomaticos({total: 2055, fps: 30, gpu: true, nucleos: 16, memoriaGB: 31, libreGB: 5, forzado: ''}), 1);
  assert.equal(tramosAutomaticos({total: 2055, fps: 30, gpu: false, nucleos: 16, memoriaGB: 31, forzado: ''}), 1);
  assert.equal(tramosAutomaticos({total: 2055, fps: 30, gpu: true, nucleos: 16, memoriaGB: 31, forzado: '3'}), 3);
  assert.equal(tramosAutomaticos({total: 120, fps: 30, gpu: true, nucleos: 64, memoriaGB: 128, libreGB: 100, forzado: ''}), 2, 'nunca más que piezas de 2 s');
});
await caso('progreso monótono: una pieza que falla a mitad no hace bajar la barra', () => {
  const pr = new ProgresoTramos(100);
  const vistos = [];
  vistos.push(pr.pieza(0, 10), pr.pieza(1, 20), pr.pieza(1, 30), pr.fallar(1), pr.pieza(0, 25), pr.pieza(1, 5), pr.pieza(1, 40),
    pr.terminar(0, 50), pr.terminar(1, 50));
  for (let i = 1; i < vistos.length; i++) assert.ok(vistos[i] >= vistos[i - 1], `baja: ${vistos.join(' → ')}`);
  assert.equal(vistos.at(-1), 100);
  assert.equal(pr.real, 100);
});
await caso('control de calidad combinado de 3 piezas = el de una sola página (saltos, hervor, reflejo, rótulos)', () => {
  const fps = 30, total = 180;
  const cambios = Array.from({length: total - 1}, (_, i) => [i + 1, 2 + ((i * 7) % 5) + (i === 90 ? 40 : 0), i === 120]);
  const hervores = Array.from({length: total - 2}, (_, i) => [i + 2, (i % 9) / 10]);
  const unaSola = {cambios, hervores, reflejos: [{t: 1, r: 0.9, eje: 0.5}], tapadas: [{ciudad: 'Turbo', rotulo: 'NECOCLÍ', desde: 0.5, hasta: 5.5}], bajoPanel: []};
  const partes = [[0, 60], [60, 120], [120, 180]].map(([a, b]) => ({
    cambios: cambios.filter(([i]) => i >= a && i < b), hervores: hervores.filter(([i]) => i >= a && i < b),
    reflejos: a === 0 ? unaSola.reflejos : [], bajoPanel: [],
    tapadas: a === 0 ? [{ciudad: 'Turbo', rotulo: 'NECOCLÍ', desde: 0.5, hasta: 1.97}] : a === 120 ? [{ciudad: 'Turbo', rotulo: 'NECOCLÍ', desde: 4, hasta: 5.5}] : []}));
  assert.deepEqual(combinarCalidad(partes, fps), combinarCalidad([unaSola], fps));
  // Y la combinación es la cuenta de siempre (analizarCambios con el corte fuera, medirHervor).
  const c = combinarCalidad([unaSola], fps);
  assert.deepEqual({movimientoMedio: c.movimientoMedio, saltos: c.saltos}, analizarCambios(cambios.map((x) => x[1]), fps, new Set([119])));
  assert.deepEqual(c.hervor, medirHervor(hervores.map((x) => x[1])));
  assert.equal(c.saltos.length, 1);
});
// El bucle de exportación es el mismo para el vídeo de un tirón y para cada pieza (misma imagen, mismo control).
await caso('exportarVideo y las piezas comparten el bucle de grabación y el control de calidad', () => {
  const src = readFileSync(join(RAIZ, 'src/exportar.ts'), 'utf8');
  const ev = src.slice(src.indexOf('export const exportarVideo'), src.indexOf('export type ResultadoPieza'));
  const sp = src.slice(src.indexOf('export const abrirSesionPiezas'), src.indexOf('/** Diagnóstico'));
  for (const [n, t] of [['exportarVideo', ev], ['abrirSesionPiezas', sp]]) {
    assert.match(t, /grabarFotogramas\(/, `${n} no usa grabarFotogramas`);
    assert.match(t, /controlCalidad\(/, `${n} no usa controlCalidad`);
  }
  assert.match(sp, /desde !== siguiente/, 'la pieza que no sigue a la anterior debe calentar');
});

// ── 2. Servidor con render simulado y 3 páginas ───────────────────────────────────────────────────────────────
console.log('2. Servidor: reintento de una sola pieza y barra que nunca baja');
const puertoLibre = () => new Promise((ok) => {
  const s = servidorHttp();
  s.listen(0, '127.0.0.1', () => {
    const {port} = s.address();
    s.close(() => ok(port));
  });
});
{
  const TMP = mkdtempSync(join(tmpdir(), 'ee-prueba-tramos-'));
  const WEB = await puertoLibre();
  const PUENTE = await puertoLibre();
  const registro = [];
  const srv = spawn(process.execPath, [join(RAIZ, 'servidor', 'iniciar.mjs')], {cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'],
    env: {...process.env, EE_PUERTO: String(PUENTE), EE_PUERTO_WEB: String(WEB), EE_SALIDAS: join(TMP, 'Salidas'), EE_SALIDAS_LOCAL: join(TMP, 'local'),
      EE_SIN_NAVEGADOR: '1', EE_RENDER_SIMULADO: '25', EE_RENDER_SIMULADO_PREPARAR: '200', EE_RENDER_SIN_PROGRESO_S: '2',
      EE_RENDER_PAUSA_REINTENTO_MS: '200', EE_RENDER_TRAMOS: '3', EE_RENDER_BANCO_S: '1'}});
  srv.stdout.on('data', (t) => registro.push(String(t)));
  srv.stderr.on('data', (t) => registro.push(String(t)));
  const pedir = (ruta, cuerpo) => fetch(`http://127.0.0.1:${WEB}${ruta}`, cuerpo ? {method: 'POST', headers: {'Content-Type': 'application/json',
    Origin: `http://127.0.0.1:${WEB}`}, body: JSON.stringify(cuerpo)} : undefined);
  try {
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(`http://127.0.0.1:${PUENTE}/salud`)).ok) break;
      } catch { /* aún arrancando */ }
      await esperar(200);
    }
    const proyecto = (nombre) => ({version: 1, esquema: 2, id: `prueba-${Math.random().toString(36).slice(2, 8)}`, nombre, ancho: 640, alto: 360,
      fps: 10, duracion: 12, estilo: 'atlas', opciones: {}, camara: [], elementos: []});
    for (const [nombre, motivo] of [['Pieza [fallar-pieza]', /fallida/], ['Pieza [colgar-pieza]', /no avanzó/]]) {
      await caso(`${nombre}: se repite solo esa pieza, la barra nunca baja y termina listo`, async () => {
        const r = await (await pedir('/api/render/lote', {proyectos: [{proyecto: proyecto(nombre)}]})).json();
        const id = r.trabajos[0].id;
        const vistos = [];
        const fases = new Set();
        let fin = null;
        for (const t0 = Date.now(); Date.now() - t0 < 30000;) {
          const t = await (await pedir(`/api/render/estado?id=${id}`)).json();
          fases.add(t.fase);
          if (t.total > 1) vistos.push(Math.round((t.hecho / t.total) * 1000));
          if (['listo', 'error', 'cancelado'].includes(t.fase)) { fin = t; break; }
          await esperar(30);
        }
        assert.ok(fin, 'no terminó en 30 s');
        assert.equal(fin.fase, 'listo', fin.error);
        assert.equal(fin.hecho, 120);
        for (let i = 1; i < vistos.length; i++) assert.ok(vistos[i] >= vistos[i - 1], `la barra bajó: ${vistos.slice(Math.max(0, i - 4), i + 2).join(' → ')} ‰`);
        assert.ok(!fases.has('reintentando'), 'relanzó el trabajo entero');
        assert.match(fin.aviso ?? '', /Pieza .* repetida/);
        assert.match(fin.aviso ?? '', motivo);
        assert.ok(vistos.length > 20, `pocas muestras de la barra (${vistos.length})`);
      });
    }
    await caso('Poca memoria libre: no abre más páginas, sus piezas las hace la primera y el vídeo sale entero', async () => {
      const r = await (await pedir('/api/render/lote', {proyectos: [{proyecto: proyecto('Pieza [memoria-baja]')}]})).json();
      const id = r.trabajos[0].id;
      const vistos = [];
      let fin = null;
      for (const t0 = Date.now(); Date.now() - t0 < 60000;) {
        const t = await (await pedir(`/api/render/estado?id=${id}`)).json();
        if (t.total > 1) vistos.push(Math.round((t.hecho / t.total) * 1000));
        if (['listo', 'error', 'cancelado'].includes(t.fase)) { fin = t; break; }
        await esperar(30);
      }
      assert.ok(fin, 'no terminó en 60 s');
      assert.equal(fin.fase, 'listo', fin.error);
      assert.equal(fin.hecho, 120);
      for (let i = 1; i < vistos.length; i++) assert.ok(vistos[i] >= vistos[i - 1], 'la barra bajó');
      assert.match(registro.join(''), /no abro más páginas/);
    });
  } finally {
    srv.kill();
    await esperar(300);
    if (fallos) console.log(registro.join('').split('\n').slice(-25).join('\n'));
    rmSync(TMP, {recursive: true, force: true});
  }
}

// ── 3. Render real corto: 1 página frente a 2 páginas por piezas ─────────────────────────────────────────────
if (!SIN_REAL) {
  console.log('3. Render real: una página frente a dos por piezas unidas');
  const {chromium} = await import('playwright-core');
  const {createServer} = await import('vite');
  const TMP = mkdtempSync(join(RAIZ, '.tmp', 'tramos-'));
  const leido = JSON.parse(readFileSync(join(RAIZ, 'scripts/cine-graficos/proyectos/necocli-iss.16x9.json'), 'utf8'));
  // 4 s del lanzamiento a 640×360 y 10 fps: 40 fotogramas, piezas de 2 s (20) → la segunda calienta 1 s antes de grabar.
  const p = {...(leido.proyecto ?? leido), ancho: 640, alto: 360, fps: 10, duracion: 4};
  const vite = await createServer({root: RAIZ, logLevel: 'error', server: {port: PUERTO, strictPort: true, host: '127.0.0.1', watch: null, hmr: false}});
  await vite.listen();
  const linux = process.platform === 'linux';
  const nav = await chromium.launch({...(process.env.EE_NAVEGADOR ? {executablePath: process.env.EE_NAVEGADOR} : {channel: linux ? 'chromium' : 'msedge'}),
    args: ['--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
      ...(linux ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])]});
  const URL_RENDER = `http://127.0.0.1:${PUERTO}/render.html?ss=1`;
  // Cuadros tal cual salen del motor (antes del codificador): la prueba de determinismo va sobre ellos; el vídeo
  // codificado añade el ruido propio de cada codificador (una pieza empieza con su propio control de tasa).
  const cuadros = {una: new Map(), piezas: new Map()};
  const pagina = async (recibir, tag) => {
    const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
    if (tag) {
      await pag.exposeFunction('eeGuardarCuadro', (i, b64) => cuadros[tag].set(i, Buffer.from(b64, 'base64')));
      await pag.addInitScript(() => {
        window.eeCuadro = async (c, i) => {
          const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          let s = '';
          for (let k = 0; k < d.length; k += 0x8000) s += String.fromCharCode(...d.subarray(k, k + 0x8000));
          await window.eeGuardarCuadro(i, btoa(s));
        };
      });
    }
    pag.on('console', (m) => m.type() === 'error' && console.log('    [página]', m.text().slice(0, 160)));
    await pag.route((u) => ['/guardar', '/revision', '/__ee-pieza'].includes(u.pathname), async (ruta) => {
      const u = new URL(ruta.request().url());
      recibir?.(u, ruta.request().postDataBuffer() ?? Buffer.alloc(0));
      await ruta.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({ok: true, ruta: '/tmp/x.mp4'})});
    });
    await pag.goto(URL_RENDER, {waitUntil: 'load'});
    await pag.waitForFunction(() => typeof window.eeRender === 'function' && typeof window.eeAbrirPiezas === 'function', null, {timeout: 120000});
    return pag;
  };
  const decodificar = (archivo) => {
    const r = spawnSync('ffmpeg', ['-v', 'error', '-i', archivo, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], {maxBuffer: 1 << 30});
    if (r.status !== 0) throw new Error(`ffmpeg: ${String(r.stderr).slice(0, 300)}`);
    const tam = p.ancho * p.alto * 3;
    return Array.from({length: Math.floor(r.stdout.length / tam)}, (_, i) => r.stdout.subarray(i * tam, (i + 1) * tam));
  };
  const duracionDe = (archivo) => Number(String(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', archivo]).stdout).trim());
  try {
    let unaSola = null, calidadUna = null;
    await caso('una sola página (eeRender, el vídeo de un tirón)', async () => {
      const pag = await pagina((u, b) => { if (u.pathname === '/guardar') unaSola = b; }, 'una');
      const t0 = Date.now();
      const r = await pag.evaluate(([q]) => window.eeRender(q, 960, null, 'una'), [p]);
      calidadUna = r.calidad;
      console.log(`       ${((Date.now() - t0) / 1000).toFixed(0)} s · ${r.codec} · ${(unaSola?.length / 1e6).toFixed(2)} MB`);
      await pag.close();
      assert.ok(unaSola?.length > 1000);
    });
    let unido = null, calidadPiezas = null;
    await caso('dos páginas por piezas (la segunda calienta 1 s) y unión sin recodificar', async () => {
      const total = Math.round(p.duracion * p.fps);
      const piezas = repartirPiezas(total, p.fps, 2);
      assert.equal(piezas.length, 2);
      const recibido = new Map();
      const pags = await Promise.all([0, 1].map(() => pagina((u, b) => {
        if (u.pathname === '/__ee-pieza' && u.searchParams.get('tipo') === 'video') recibido.set(Number(u.searchParams.get('k')), b);
      }, 'piezas')));
      const t0 = Date.now();
      const res = await Promise.all(piezas.map(async (pz, w) => {
        await pags[w].evaluate(([q]) => window.eeAbrirPiezas(q, 960, null, 'software'), [p]);
        return pags[w].evaluate(([k, d, h]) => window.eePieza(k, d, h), [pz.k, pz.desde, pz.hasta]);
      }));
      console.log(`       ${((Date.now() - t0) / 1000).toFixed(0)} s · calentados ${res.map((r) => r.calentados).join(' + ')}`);
      assert.equal(res[0].calentados, 0);
      assert.equal(res[1].calentados, p.fps);
      unido = await unirPiezas(piezas.map((pz) => ({...pz, buffer: recibido.get(pz.k)})), p.fps);
      calidadPiezas = combinarCalidad(res.map((r) => r.calidad), p.fps);
      for (const x of pags) await x.close();
      assert.equal(unido.fotogramas, total);
    });
    const difMedia = (a, b) => {
      let s = 0, n = 0;
      for (let k = 0; k < a.length; k++) {
        if ((k & 3) === 3) continue; // alfa
        s += Math.abs(a[k] - b[k]);
        n++;
      }
      return s / n;
    };
    await caso('misma imagen del motor fotograma a fotograma (media ≤ 0,5/255), también en el borde de pieza tras calentar', async () => {
      const total = Math.round(p.duracion * p.fps);
      assert.equal(cuadros.una.size, total, `cuadros de una página: ${cuadros.una.size}`);
      assert.equal(cuadros.piezas.size, total, `cuadros por piezas: ${cuadros.piezas.size}`);
      const m = Array.from({length: total}, (_, i) => difMedia(cuadros.una.get(i), cuadros.piezas.get(i)));
      const peor = Math.max(...m);
      console.log(`       motor: máx ${peor.toFixed(3)}/255 (fotograma ${m.indexOf(peor)}); borde de pieza (20): ${m[20].toFixed(3)}; ${m.map((x) => x.toFixed(2)).join(' ')}`);
      assert.ok(peor <= 0.5, `fotograma ${m.indexOf(peor)} difiere ${peor.toFixed(2)}/255 antes de codificar`);
    });
    await caso('vídeo unido: mismo número de fotogramas y duración, ruido de codificación como el de una página y mismo control de calidad', async () => {
      assert.ok(unaSola && unido, 'falta un vídeo');
      const a = join(TMP, 'una.mp4'), b = join(TMP, `piezas.${unido.extension}`);
      writeFileSync(a, unaSola);
      writeFileSync(b, unido.buffer);
      const fa = decodificar(a), fb = decodificar(b);
      const total = Math.round(p.duracion * p.fps);
      assert.equal(fa.length, total, 'una sola página');
      assert.equal(fb.length, total, 'piezas unidas');
      const da = duracionDe(a), db = duracionDe(b);
      assert.ok(Math.abs(da - db) < 0.5 / p.fps && Math.abs(db - p.duracion) < 1 / p.fps, `duración ${da} s frente a ${db} s`);
      // Error de codificación de cada vídeo frente a los cuadros del motor (RGB del decodificador frente a RGBA del lienzo).
      const errorCodec = (dec, src) => {
        let s = 0;
        for (let k = 0, j = 0; k < dec.length; k += 3, j += 4) s += Math.abs(dec[k] - src[j]) + Math.abs(dec[k + 1] - src[j + 1]) + Math.abs(dec[k + 2] - src[j + 2]);
        return s / dec.length;
      };
      const ea = fa.map((f, i) => errorCodec(f, cuadros.una.get(i))), eb = fb.map((f, i) => errorCodec(f, cuadros.piezas.get(i)));
      const media = (xs) => xs.reduce((x, y) => x + y, 0) / xs.length;
      console.log(`       error de codificación frente al motor: una página ${media(ea).toFixed(2)}/255 (máx ${Math.max(...ea).toFixed(2)}), piezas ${media(eb).toFixed(2)}/255 (máx ${Math.max(...eb).toFixed(2)}; borde ${eb[20].toFixed(2)})`);
      // Las piezas no pueden codificar peor que el vídeo de un tirón (cada una abre con fotograma clave): ≤ 1,15× su error.
      assert.ok(media(eb) <= media(ea) * 1.15 + 0.05, `las piezas codifican peor: ${media(eb).toFixed(2)} frente a ${media(ea).toFixed(2)}`);
      assert.ok(Math.max(...eb) <= Math.max(...ea) * 1.25 + 0.2, `algún fotograma de las piezas codifica mucho peor (máx ${Math.max(...eb).toFixed(2)} frente a ${Math.max(...ea).toFixed(2)})`);
      assert.deepEqual(calidadPiezas.saltos, calidadUna.saltos);
      assert.ok(Math.abs(calidadPiezas.hervor.mediana - calidadUna.hervor.mediana) <= 0.05, `hervor ${JSON.stringify(calidadPiezas.hervor)} frente a ${JSON.stringify(calidadUna.hervor)}`);
    });
    // 29-11 (juez del PC: «6,5 Mbps < 8»): la tasa y el QP del vídeo unido, como los mide el informe del render y el juez.
    // Con el codificador del render (OpenH264) y el máster pedido, el QP queda en su techo de calidad (≤ QP_TECHO): si la
    // tasa sale por debajo es que la imagen no pide más; las piezas unidas y el vídeo de un tirón dan el mismo QP.
    await caso('vídeo unido: tasa, bits por píxel y QP en el techo de calidad (como en el vídeo de un tirón)', async () => {
      assert.ok(unaSola && unido, 'falta un vídeo');
      const tu = await tasaVideo(unido.buffer, unido.duracion, p.ancho, p.alto, p.fps);
      const ta = await tasaVideo(unaSola, p.duracion, p.ancho, p.alto, p.fps);
      console.log(`       piezas: ${tu.mbps} Mbps · ${tu.bpp} bpp · máster ${tu.maestroMbps} · QP ${JSON.stringify(tu.qp)}; un tirón: ${ta.mbps} Mbps · QP ${ta.qp?.mediana}`);
      assert.ok(tu.qp && tu.qp.leidos === unido.fotogramas, `QP leído en ${tu.qp?.leidos} de ${unido.fotogramas} fotogramas`);
      assert.ok(tu.qp.mediana <= QP_TECHO && ta.qp.mediana <= QP_TECHO, `QP mediano ${tu.qp.mediana} / ${ta.qp.mediana} > ${QP_TECHO}: faltan bits`);
      assert.ok(Math.abs(tu.qp.mediana - ta.qp.mediana) <= 1, 'las piezas y el vídeo de un tirón codifican con el mismo QP');
    });
  } finally {
    await nav.close();
    await vite.close();
    rmSync(TMP, {recursive: true, force: true});
  }
}

console.log(fallos ? `\nFALLAN ${fallos} caso(s)` : '\nTODO BIEN: render en paralelo por piezas');
process.exit(fallos ? 1 : 0);
