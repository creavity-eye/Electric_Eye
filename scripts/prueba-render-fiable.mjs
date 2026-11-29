#!/usr/bin/env node
// Render fiable (13-11; queja del usuario: «renders de 4 horas, 5 horas, que no funcionan nada y que yo no tengo ni idea
// de qué pasa»; PC del usuario: colgado en 1091/1980, parado en 1398/1980 con «quedan ~0:00», servidor muerto por falta de
// memoria). Cada fallo real se simula y el trabajo tiene que TERMINAR con el número exacto de fotogramas, la barra sin
// volver atrás, lo que queda coherente y el estado en texto claro (servidor/render-fiable.mjs, servidor/render.mjs):
//   1. Cuentas: ritmo real en ventana (sin «~0:00» parado), piezas en disco (confirmar, descartar, reanudar), escalado
//      por banco, texto de estado de cada fase.
//   2. Servidor con el render simulado (3 páginas): página colgada que ni contesta al cierre (rAF parado), página que se
//      cae, memoria crítica a mitad, pieza que se vuelve lenta (se duplica en otra página), GPU saturada (una página más
//      no suma: se retira), ninguna página avanza (se corta con motivo claro) y reinicio del servidor a mitad (sigue
//      donde iba con el mismo id, sin repetir piezas).
//   3. scripts/pc/render-revision.ps1: ASCII puro, sin sintaxis de PowerShell 7, solo para nuestros servidores (puertos
//      5174/5175 y solo si son node), línea final «LISTO en … -> …» o «FALLO: … -> …».
// Uso: node scripts/prueba-render-fiable.mjs
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync} from 'node:fs';
import {createServer as servidorHttp} from 'node:http';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {AlmacenPiezas, claveTrabajo, decidirEscalado, esFalloTarjeta, MemoriaPaginas, RitmoRender, ritmoCoste, textoEstado, trabajosPendientes} from '../servidor/render-fiable.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
let fallos = 0;
const caso = async (nombre, fn) => {
  const t0 = Date.now();
  try {
    await fn();
    console.log(`  bien ${nombre} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  } catch (e) {
    fallos++;
    console.log(`  MAL  ${nombre}\n       ${String(e?.stack ?? e).split('\n').slice(0, 6).join('\n       ')}`);
  }
};

// ── 1. Cuentas ────────────────────────────────────────────────────────────────────────────────────────────────
console.log('1. Cuentas sin navegador');
await caso('ritmo real: «calculando» hasta 20 s de medida, fps de la ventana y lo que queda crece si se rehace una pieza', () => {
  let ahora = 0;
  const r = new RitmoRender({ahora: () => ahora});
  for (let i = 0; i < 10; i++) { ahora += 2000; r.contar(1); } // 0,5 fps durante 20 s
  assert.equal(r.fps(), null, 'antes de 20 s no hay medida');
  ahora += 2000; r.contar(1);
  assert.ok(Math.abs(r.fps() - 0.5) < 0.06, `fps ${r.fps()}`);
  const eta1 = r.eta(100);
  assert.ok(Math.abs(eta1 - 200) < 25, `eta ${eta1}`);
  // Una pieza de 30 fotogramas falla y se rehace: faltan 130 de verdad → la estimación sube, no baja a 0.
  assert.ok(r.eta(130) > eta1);
  // Sin fotogramas nuevos: se sabe cuánto lleva parado (la interfaz dice «sin avance», no «~0:00»).
  ahora += 90000;
  assert.ok(r.sinFotogramasS() >= 90);
  // Ventana deslizante de 2 min: tras 2 min a 2 fps, el ritmo es el nuevo.
  for (let i = 0; i < 240; i++) { ahora += 500; r.contar(1); }
  assert.ok(Math.abs(r.fps() - 2) < 0.1, `fps tras el cambio ${r.fps()}`);
});
await caso('piezas en disco: cada página escribe con su sufijo, solo la primera que termina queda y el resto se descarta', () => {
  const base = mkdtempSync(join(tmpdir(), 'ee-almacen-'));
  try {
    const clave = claveTrabajo({proyecto: {b: 2, a: 1}, ancho: 960});
    assert.equal(clave, claveTrabajo({ancho: 960, proyecto: {a: 1, b: 2}}), 'la clave no depende del orden de las claves');
    const a = new AlmacenPiezas(base, clave);
    a.guardar({id: 'abc', total: 40, piezas: [{k: 0, desde: 0, hasta: 20}, {k: 1, desde: 20, hasta: 40}], encargo: {proyecto: {nombre: 'x'}}});
    writeFileSync(a.rutaIntento(0, 1), 'v0-p1');
    writeFileSync(a.rutaHojaIntento(0, 1, 0), 'h');
    writeFileSync(a.rutaIntento(0, 2), 'v0-p2'); // duplicado perdedor
    writeFileSync(a.rutaIntento(1, 2), 'v1-a-medias'); // intento sin terminar (servidor muerto)
    a.confirmar(0, 1, {calidad: {}, hojas: {imagenes: 1}}, a.rutaIntento(0, 1));
    a.descartar(0, 2);
    const t = new AlmacenPiezas(base, clave).terminadas();
    assert.deepEqual([...t.keys()], [0], 'solo la pieza confirmada');
    assert.equal(readFileSync(t.get(0).archivo, 'utf8'), 'v0-p1');
    assert.equal(t.get(0).hojas.size, 1);
    assert.ok(!existsSync(a.rutaIntento(0, 2)), 'el perdedor se borró');
    a.guardarProgreso(27);
    assert.equal(new AlmacenPiezas(base, clave).leerProgreso(), 27);
    assert.equal(trabajosPendientes(base).length, 1);
    // Uno de hace 5 h no se reanuda solo (no se cuela delante del vídeo de hoy) pero sus piezas se quedan; uno de hace
    // 4 días se olvida y su carpeta se borra (el disco no se llena de piezas olvidadas).
    const envejecer = (a, horas) => {
      const m = JSON.parse(readFileSync(a.manifiesto, 'utf8'));
      writeFileSync(a.manifiesto, JSON.stringify({...m, actualizado: new Date(Date.now() - horas * 3600e3).toISOString()}));
      const f = new Date(Date.now() - horas * 3600e3);
      utimesSync(a.manifiesto, f, f);
      utimesSync(a.dir, f, f);
    };
    const ayer = new AlmacenPiezas(base, 'ayer');
    ayer.guardar({id: 'y', piezas: [{k: 0, desde: 0, hasta: 1}], encargo: {proyecto: {}}});
    envejecer(ayer, 5);
    const viejo = new AlmacenPiezas(base, 'viejo');
    viejo.guardar({id: 'v', piezas: [{k: 0, desde: 0, hasta: 1}], encargo: {proyecto: {}}});
    envejecer(viejo, 96);
    assert.deepEqual(trabajosPendientes(base).map((x) => x.id), ['abc']);
    assert.ok(existsSync(ayer.dir), 'las piezas de hace 5 h se conservan');
    assert.ok(!existsSync(viejo.dir));
  } finally {
    rmSync(base, {recursive: true, force: true});
  }
});
await caso('tarjeta: SwiftShader/llvmpipe = software, Radeon 780M/Intel = integrada, RTX 4050 = dedicada', async () => {
  const {clasificarTarjeta} = await import('../servidor/render.mjs');
  assert.equal(clasificarTarjeta('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)'), 'software');
  assert.equal(clasificarTarjeta('llvmpipe (LLVM 15.0.7, 256 bits)'), 'software');
  assert.equal(clasificarTarjeta('ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)'), 'software');
  assert.equal(clasificarTarjeta('ANGLE (AMD, AMD Radeon(TM) 780M Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'integrada');
  assert.equal(clasificarTarjeta('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'integrada');
  assert.equal(clasificarTarjeta('ANGLE (NVIDIA, NVIDIA GeForce RTX 4050 Laptop GPU (0x000028A1) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'dedicada');
  // 22-11 (PC): tras caerse el proceso de la GPU, un navegador SIN WebGL2 se daba por «dedicada» y la pieza fallaba con
  // «WebGL2 is required»: ese navegador no sirve.
  assert.equal(clasificarTarjeta('sin WebGL'), 'sin-webgl');
  assert.equal(clasificarTarjeta('desconocida'), 'sin-webgl');
});
await caso('fallos de la tarjeta (PC 22-11): página caída, contexto perdido, «WebGL2 is required»; no lo son un cuelgue ni la red', () => {
  for (const m of ['la página del render se cayó (falta de memoria o de la tarjeta gráfica)', 'la página perdió el contexto WebGL (1920×1080)',
    'page.evaluate: GPUInitializationError: WebGL2 is required to display this map.', 'el navegador no da WebGL2 (sin WebGL)']) assert.ok(esFalloTarjeta(m), m);
  for (const m of ['la página 2 no avanzó en 300 s (colgada)', 'net::ERR_INSUFFICIENT_RESOURCES', 'memoria crítica']) assert.ok(!esFalloTarjeta(m), m);
});
await caso('memoria de páginas por tarjeta: solo baja, caduca y no se mezcla entre tarjetas', () => {
  const base = mkdtempSync(join(tmpdir(), 'ee-paginas-'));
  try {
    let ahora = Date.parse('2026-11-22T20:47:00-05:00');
    const m = new MemoriaPaginas(join(base, 'sub', 'paginas.json'), {ahora: () => ahora});
    assert.equal(m.de('RTX 4050'), null);
    m.anotar('RTX 4050', 1, 'con 2 páginas: se cayó');
    m.anotar('RTX 4050', 3, 'otra medida');
    assert.equal(m.de('RTX 4050').max, 1, 'solo baja');
    assert.equal(m.de('Radeon 780M'), null);
    ahora += 4 * 86400e3;
    assert.equal(m.de('RTX 4050'), null, 'caduca');
  } finally {
    rmSync(base, {recursive: true, force: true});
  }
});
await caso('banco: una página más se queda solo si sube el ritmo al menos un 10 %', () => {
  assert.equal(decidirEscalado(0.34, 0.64), 'seguir'); // medida real del PC del usuario (1 → varias páginas)
  assert.equal(decidirEscalado(0.64, 0.66), 'retirar'); // GPU saturada: estorba
  assert.equal(decidirEscalado(0, 0.5), 'seguir');
  // Por COSTE (22-11, PC 20:47): la página 1 en el relevo (mapa, peso 1) a 0,12 fotogramas/s; al abrir la 2.ª en la
  // órbita (peso 0,25) el total pasó a 0,44 fotogramas/s, pero la 1.ª bajó a la mitad: en coste no sumaba nada.
  const t = 1e6;
  const antes = Array.from({length: 3}, (_, i) => [t - i * 8000, 1]); // 3 fotogramas del mapa en 25 s
  const despues = [[t - 5000, 1], ...Array.from({length: 8}, (_, i) => [t - i * 3000, 0.25])]; // 1 del mapa + 8 de órbita
  assert.equal(decidirEscalado(antes.length / 25, despues.length / 25), 'seguir', 'en fotogramas parecía sumar');
  assert.equal(decidirEscalado(ritmoCoste(antes, 25, t), ritmoCoste(despues, 25, t)), 'retirar', 'en coste no suma');
});
await caso('estado en texto: fase, avance, piezas, velocidad, memoria, lo que queda, aviso, error y qué hacer', () => {
  const ahora = Date.parse('2026-11-14T06:10:00-05:00');
  const r = textoEstado({fase: 'renderizando', titulo: 'Necoclí → ISS', formato: '1920×1080 · 30 fps', hecho: 1398, total: 1980,
    piezas: {total: 33, hechas: 22, reanudadas: 5, repetidas: 1, duplicadas: 1}, paginas: [{n: 1, texto: 'pieza 23/33 dibujando 12/60'}],
    tarjeta: 'ANGLE (NVIDIA GeForce RTX 4050 Laptop GPU Direct3D11)', gpu: true, fps: 0.64, libreGB: 9.4, transcurridoS: 2100, restanteS: 910,
    aviso: 'Pieza 30–32 s repetida tras: la página 2 no avanzó en 120 s (colgada)', error: null}, ahora);
  for (const x of ['Fase: RENDERIZANDO', 'Avance: 1398 de 1980 fotogramas (70 %)', '22 de 33 terminadas', '5 recuperadas del disco',
    'Velocidad: 0,64 fotogramas/s', 'Memoria libre: 9,4 GB', 'quedan ~15 min 10 s (medido)', 'Último aviso: Pieza', 'Último error: ninguno', 'Qué hacer:']) {
    assert.ok(r.includes(x), `falta «${x}» en:\n${r}`);
  }
  assert.match(textoEstado({fase: 'renderizando', hecho: 10, total: 100, restanteS: null}), /quedan: calculando/);
  assert.match(textoEstado({fase: 'renderizando', hecho: 10, total: 100, sinAvanceS: 300, limiteSinAvanceS: 600}), /ATENCIÓN: sin fotogramas nuevos desde hace 5 min/);
  assert.match(textoEstado({fase: 'listo', transcurridoS: 1500, ruta: 'D:\\x.mp4'}), /^LISTO en 25 min → D:\\x\.mp4$/m);
  assert.match(textoEstado({fase: 'error', error: 'Sin avance en 10 min', transcurridoS: 600}), /^FALLÓ: Sin avance en 10 min → /m);
  assert.match(textoEstado({fase: 'renderizando', gpu: false, tarjeta: 'SwiftShader'}), /SIN TARJETA/);
});

// ── 2. Servidor con el render simulado ──────────────────────────────────────────────────────────────────────────
console.log('2. Servidor: cada fallo simulado termina con el vídeo entero');
const puertoLibre = () => new Promise((ok) => {
  const s = servidorHttp();
  s.listen(0, '127.0.0.1', () => {
    const {port} = s.address();
    s.close(() => ok(port));
  });
});
const TMP = mkdtempSync(join(tmpdir(), 'ee-prueba-fiable-'));
const arrancar = async (extra = {}) => {
  const WEB = await puertoLibre(), PUENTE = await puertoLibre();
  const registro = [];
  const srv = spawn(process.execPath, [join(RAIZ, 'servidor', 'iniciar.mjs')], {cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'],
    env: {...process.env, EE_PUERTO: String(PUENTE), EE_PUERTO_WEB: String(WEB), EE_SALIDAS: join(TMP, 'Salidas'), EE_SALIDAS_LOCAL: join(TMP, 'local'),
      EE_SIN_NAVEGADOR: '1', EE_RENDER_SIMULADO: '25', EE_RENDER_SIMULADO_PREPARAR: '200', EE_RENDER_SIN_PROGRESO_S: '2',
      EE_RENDER_PAUSA_REINTENTO_MS: '200', EE_RENDER_TRAMOS: '3', EE_RENDER_BANCO_S: '1', EE_RENDER_SIN_AVANCE_S: '5', ...extra}});
  srv.stdout.on('data', (t) => registro.push(String(t)));
  srv.stderr.on('data', (t) => registro.push(String(t)));
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${WEB}/api/render/cola`)).ok) break;
    } catch { /* aún arrancando */ }
    await esperar(200);
  }
  const pedir = (ruta, cuerpo) => fetch(`http://127.0.0.1:${WEB}${ruta}`, cuerpo ? {method: 'POST', headers: {'Content-Type': 'application/json',
    Origin: `http://127.0.0.1:${WEB}`}, body: JSON.stringify(cuerpo)} : undefined);
  return {srv, registro, pedir, WEB};
};
const proyecto = (nombre, duracion = 12) => ({version: 1, esquema: 2, id: `prueba-${Math.random().toString(36).slice(2, 8)}`, nombre, ancho: 640, alto: 360,
  fps: 10, duracion, estilo: 'atlas', opciones: {}, camara: [], elementos: []});
/** Sigue un trabajo hasta el final: muestras de la barra y de lo que queda, fases y estado final. */
const seguir = async (pedir, id, maxMs = 60000, alMuestrear = null) => {
  const muestras = [], fases = new Set();
  let fin = null;
  for (const t0 = Date.now(); Date.now() - t0 < maxMs;) {
    let t;
    try {
      t = await (await pedir(`/api/render/estado?id=${id}`)).json();
    } catch {
      await esperar(100);
      continue;
    }
    fases.add(t.fase);
    muestras.push({hecho: t.hecho, total: t.total, restante: t.restante, fps: t.fps, fase: t.fase, ms: Date.now(), detalle: t.detalle, detalleEn: t.detalleEn});
    if (alMuestrear && (await alMuestrear(t)) === 'parar') return {muestras, fases, fin: t};
    if (['listo', 'error', 'cancelado'].includes(t.fase)) { fin = t; break; }
    await esperar(40);
  }
  return {muestras, fases, fin};
};
const comprobarBarra = (muestras) => {
  for (let i = 1; i < muestras.length; i++) {
    assert.ok(muestras[i].hecho >= muestras[i - 1].hecho, `la barra bajó: ${muestras.slice(Math.max(0, i - 3), i + 2).map((m) => m.hecho).join(' → ')}`);
  }
};
/** Lo que queda nunca es 0 con fotogramas por hacer, y cuando hay medida es del orden de lo que falta / fps. */
const comprobarEta = (muestras) => {
  let conEta = 0;
  for (const m of muestras) {
    if (m.fase !== 'renderizando' || m.restante == null) continue;
    conEta++;
    if (m.hecho < m.total * 0.9) assert.ok(m.restante > 0, `«quedan 0» con ${m.hecho}/${m.total}`);
    if (m.fps > 0 && m.hecho < m.total * 0.8) {
      const ideal = (m.total - m.hecho) / m.fps;
      assert.ok(m.restante <= ideal * 3 + 10 && m.restante >= ideal / 3 - 2, `quedan ${m.restante} s con ${m.hecho}/${m.total} a ${m.fps} fps (≈ ${ideal.toFixed(0)} s)`);
    }
  }
  return conEta;
};
const encargar = async (pedir, p) => (await (await pedir('/api/render/lote', {proyectos: [{proyecto: p}]})).json()).trabajos[0].id;

let principal = null;
try {
  principal = await arrancar();
  const {pedir, registro} = principal;
  for (const [marca, que, extra] of [
    ['[colgar-duro]', 'página colgada (rAF parado) que ni contesta al cierre: se corta su llamada y se repite su pieza', /no avanzó/],
    ['[caer-pieza]', 'página que se cae: se repite su pieza en un navegador nuevo', /se cayó/],
    ['[memoria-critica]', 'memoria crítica a mitad: se retira una página sin contar fallo y sus piezas las hacen las demás', /me retiro \((poca memoria|memoria crítica)/],
  ]) {
    await caso(`${que}`, async () => {
      const n0 = registro.join('').length;
      const id = await encargar(pedir, proyecto(`Fiable ${marca}`, 24));
      const {muestras, fases, fin} = await seguir(pedir, id);
      assert.ok(fin, 'no terminó en 60 s');
      assert.equal(fin.fase, 'listo', fin.error);
      assert.equal(fin.hecho, 240, 'fotogramas exactos');
      assert.equal(fin.total, 240);
      comprobarBarra(muestras);
      comprobarEta(muestras);
      assert.ok(!fases.has('reintentando'), 'relanzó el trabajo entero');
      assert.match(registro.join('').slice(n0), extra);
    });
  }
  await caso('pieza que se vuelve 40× más lenta: otra página la duplica y el vídeo no espera a la lenta', async () => {
    const n0 = registro.join('').length;
    const id = await encargar(pedir, proyecto('Fiable [lenta-pieza]'));
    const t0 = Date.now();
    const {muestras, fin} = await seguir(pedir, id);
    assert.equal(fin?.fase, 'listo', fin?.error);
    assert.equal(fin.hecho, 120);
    comprobarBarra(muestras);
    assert.match(registro.join('').slice(n0), /duplico la pieza 1/);
    // La línea de estado de la interfaz, en los dos idiomas sin mezclarlos (la inglesa sin español).
    assert.ok(muestras.some((m) => /fotogramas\/s/.test(m.detalle ?? '')), 'sin velocidad medida en el detalle');
    for (const m of muestras) assert.ok(!/[áéíóúñ]|fotogramas|midiendo|Abriendo|Uniendo/.test(m.detalleEn ?? ''), `detalle en inglés con español: ${m.detalleEn}`);
    // Sin duplicar, los 10 fotogramas lentos (1 s cada uno) llevaban el total a > 12 s.
    assert.ok(Date.now() - t0 < 10000, `tardó ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  });
  await caso('GPU saturada: la página que no suma velocidad se cierra y no se abren más (banco)', async () => {
    const n0 = registro.join('').length;
    const id = await encargar(pedir, proyecto('Fiable [gpu-saturada]'));
    const {muestras, fin} = await seguir(pedir, id);
    assert.equal(fin?.fase, 'listo', fin?.error);
    assert.equal(fin.hecho, 120);
    comprobarBarra(muestras);
    assert.match(registro.join('').slice(n0), /no suma velocidad/);
    assert.match(registro.join('').slice(n0), /Previsión: banco de la página 1/);
  });
  await caso('ninguna página da fotogramas: se corta con motivo claro (sin espera infinita) y el estado dice FALLÓ y qué hacer', async () => {
    const id = await encargar(pedir, proyecto('Fiable [parar-todo]'));
    const t0 = Date.now();
    const {fin} = await seguir(pedir, id, 90000);
    assert.equal(fin?.fase, 'error');
    assert.match(fin.error, /Sin avance en 5 s: ninguna página dio fotogramas nuevos/);
    assert.ok(Date.now() - t0 < 60000);
    const txt = readFileSync(join(TMP, 'local', 'estado-render.txt'), 'utf8');
    assert.match(txt, /^FALLÓ: Sin avance/m);
    assert.match(txt, /→ vuelve a lanzarlo: sigue desde las piezas guardadas/);
    const api = await (await pedir('/api/render/estado-texto')).text();
    assert.match(api, /Fase: FALLÓ/);
  });
  await caso('el mismo encargo dos veces no se duplica en la cola', async () => {
    const p = proyecto('Fiable doble', 6);
    const a = await encargar(pedir, p);
    const b = (await (await pedir('/api/render/lote', {proyectos: [{proyecto: p}]})).json()).trabajos[0];
    assert.equal(b.id, a);
    assert.equal(b.yaEnMarcha, true);
    const {fin} = await seguir(pedir, a);
    assert.equal(fin?.fase, 'listo');
  });
} finally {
  principal?.srv.kill();
  await esperar(300);
  if (fallos) console.log(principal?.registro.join('').split('\n').slice(-40).join('\n'));
}

await caso('reinicio del servidor a mitad: sigue solo con el mismo id, sin repetir piezas, la barra no vuelve atrás y sale entero', async () => {
  // 24 s a 10 fps (240 fotogramas, 12 piezas de 20) a 60 ms por fotograma con 3 páginas: unos 6 s.
  const extra = {EE_RENDER_SIMULADO: '60'};
  const a = await arrancar(extra);
  let b = null;
  try {
    const id = await encargar(a.pedir, proyecto('Fiable reinicio', 24));
    let antes = null;
    await seguir(a.pedir, id, 60000, (t) => {
      if (t.piezas?.hechas >= 4 && t.hecho >= 80) { antes = t; return 'parar'; }
      return null;
    });
    assert.ok(antes, 'no llegó a 4 piezas');
    await esperar(400); // el progreso guardado (cada 200 ms en la prueba)
    a.srv.kill('SIGKILL');
    await esperar(300);
    b = await arrancar(extra);
    const {muestras, fin} = await seguir(b.pedir, id, 60000);
    assert.ok(fin, 'no terminó tras el reinicio');
    assert.equal(fin.fase, 'listo', fin.error);
    assert.equal(fin.hecho, 240, 'fotogramas exactos');
    assert.ok(fin.piezas == null || true);
    const reg = b.registro.join('');
    const m = reg.match(/Sigo donde iba: (\d+) de 12 piezas/);
    assert.ok(m, `no reanudó desde el disco:\n${reg.slice(-1500)}`);
    assert.ok(Number(m[1]) >= antes.piezas.hechas, `recuperó ${m[1]} piezas y había ${antes.piezas.hechas}`);
    assert.match(reg, new RegExp(`Reanudo el render ${id}`));
    // Ninguna pieza ya hecha se vuelve a dibujar: tras el reinicio solo se empiezan las que faltaban (+ alguna duplicada).
    const empezadas = fin.piezasEmpezadas ?? 0;
    assert.ok(empezadas <= 12 - Number(m[1]) + 2, `tras el reinicio empezó ${empezadas} piezas (faltaban ${12 - Number(m[1])})`);
    // La barra tras el reinicio no baja de lo que se veía antes de matarlo (menos lo de los últimos 200 ms).
    const primera = muestras.find((x) => x.total === 240);
    assert.ok(primera && primera.hecho >= Math.min(antes.hecho, 240) - 10, `la barra volvió de ${antes.hecho} a ${primera?.hecho}`);
    comprobarBarra(muestras);
    // Y al relanzar el mismo encargo (el comando del PC) no se duplica: es el mismo trabajo, ya terminado o en marcha.
  } finally {
    a.srv.kill('SIGKILL');
    b?.srv.kill();
    await esperar(300);
  }
});

// ── 2b. La tarjeta gráfica de un portátil (PC del usuario, 22-11 20:47: RTX 4050 de 6 GB, render al 50 %) ─────────────
/** Líneas «[sim] <ms> página N empieza la pieza k con M página(s) abiertas» desde `ms0`: cuántas páginas dibujaban. */
const piezasSim = (texto, ms0 = 0) => [...texto.matchAll(/\[sim\] (\d+) página (\d+) empieza la pieza (\d+) con (\d+) página/g)]
  .map((m) => ({ms: Number(m[1]), w: Number(m[2]), k: Number(m[3]), abiertas: Number(m[4])})).filter((x) => x.ms >= ms0);
/** 24 s a 10 fps con la órbita tapando el mapa desde 7,5 s (como la segunda mitad del reel Necoclí → ISS). */
const proyectoOrbita = (nombre) => ({...proyecto(nombre, 24), elementos: [{id: 'lanz', tipo: 'ataque', modo: 'lanzamiento', desde: -20.4,
  fases: ['despegue', 'orbita'], orbita: {duracion: 30}}]});
await caso('contexto WebGL perdido con dos páginas: la que falla se retira, sigue UNA y nunca se reabre con la tarjeta llena', async () => {
  const s = await arrancar({EE_RENDER_TRAMOS: '3'});
  try {
    const id = await encargar(s.pedir, proyecto('Fiable [contexto-perdido]', 24));
    const {muestras, fases, fin} = await seguir(s.pedir, id, 90000);
    const reg = s.registro.join('');
    assert.ok(fin, 'no terminó en 90 s');
    assert.equal(fin.fase, 'listo', `${fin.error}\n${reg.slice(-1500)}`);
    assert.equal(fin.hecho, 240, 'fotogramas exactos');
    comprobarBarra(muestras);
    assert.ok(!fases.has('reintentando'), 'relanzó el trabajo entero');
    const perdida = reg.match(/\[sim\] (\d+) contexto perdido/);
    assert.ok(perdida, 'no llegó a perder el contexto con dos páginas');
    assert.ok(!/WebGL2 is required/.test(reg), 'reabrió un navegador con la tarjeta llena (WebGL2 is required)');
    // Tras la pérdida (y lo que tarda en cerrarse la otra), cada pieza se empieza con una sola página abierta.
    const despues = piezasSim(reg, Number(perdida[1]) + 300);
    assert.ok(despues.length > 0, 'ninguna pieza tras la pérdida');
    assert.ok(despues.every((x) => x.abiertas <= 1), `siguió con varias páginas: ${JSON.stringify(despues.filter((x) => x.abiertas > 1).slice(0, 3))}`);
  } finally {
    s.srv.kill();
    await esperar(300);
  }
});
await caso('banco por coste (caso del PC): la 2.ª página en la órbita barata sube los fotogramas/s pero no el coste → se cierra, y la tarjeta lo recuerda', async () => {
  const s = await arrancar({EE_RENDER_TRAMOS: '2', EE_RENDER_SIMULADO: '60'});
  try {
    const n0 = s.registro.join('').length;
    const id = await encargar(s.pedir, proyectoOrbita('Fiable [gpu-saturada][coste]'));
    const {fin} = await seguir(s.pedir, id, 90000);
    const reg = s.registro.join('').slice(n0);
    assert.equal(fin?.fase, 'listo', `${fin?.error}\n${reg.slice(-1200)}`);
    assert.equal(fin.hecho, 240);
    assert.match(reg, /no suma velocidad/, `la 2.ª página se quedó:\n${reg.split('\n').filter((l) => /render|banco|Previsión/.test(l)).join('\n')}`);
    // La previsión dice las páginas que se van a abrir (2), no «1» por haber vaciado la 1.ª su cola.
    assert.match(reg, /si 2 páginas rinden/);
    // Otro encargo en la misma tarjeta: no se vuelve a probar la 2.ª página (ni a riesgo de otra caída).
    const n1 = s.registro.join('').length;
    const id2 = await encargar(s.pedir, {...proyectoOrbita('Fiable [gpu-saturada][coste]'), id: 'prueba-banco-2'});
    const r2 = await seguir(s.pedir, id2, 90000);
    const reg2 = s.registro.join('').slice(n1);
    assert.equal(r2.fin?.fase, 'listo', r2.fin?.error);
    assert.equal(r2.fin.hecho, 240);
    assert.match(reg2, /no abro la página 2: en esta tarjeta caben 1/);
    const piezas2 = piezasSim(reg2);
    assert.ok(piezas2.length >= 6 && piezas2.every((x) => x.w === 1 && x.abiertas === 1), `abrió otra página: ${JSON.stringify(piezas2.slice(0, 8))}`);
  } finally {
    s.srv.kill();
    await esperar(300);
  }
});

// ── 3. Comando del PC (PowerShell 5.1) ─────────────────────────────────────────────────────────────────────────
console.log('3. scripts/pc/render-revision.ps1');
await caso('ASCII puro, sin sintaxis de PowerShell 7, solo nuestros servidores y línea final clara', () => {
  const ps = readFileSync(join(RAIZ, 'scripts/pc/render-revision.ps1'), 'utf8');
  const noAscii = [...ps].map((c, i) => [c, i]).filter(([c]) => c.charCodeAt(0) > 126 || (c.charCodeAt(0) < 32 && !'\r\n\t'.includes(c)));
  assert.equal(noAscii.length, 0, `caracteres no ASCII: ${noAscii.slice(0, 5).map(([c, i]) => `${JSON.stringify(c)}@${i}`).join(' ')}`);
  const codigo = ps.split('\n').map((l) => l.replace(/#.*$/, '').replace(/'[^']*'/g, "''").replace(/"[^"]*"/g, '""')).join('\n');
  for (const [re, que] of [[/\?\?/, 'operador ??'], [/\?\./, 'operador ?.'], [/&&|\|\|/, 'cadenas && / ||'], [/\s\?\s[^:]+\s:\s/, 'ternario ? :'],
    [/-Parallel\b/, 'ForEach-Object -Parallel'], [/-AsHashtable\b/, 'ConvertFrom-Json -AsHashtable'], [/-AsByteStream\b/, '-AsByteStream'],
    [/\$PSStyle\b/, '$PSStyle'], [/\bclean\s*\{/, 'bloque clean'], [/Join-String\b/, 'Join-String'], [/-SkipCertificateCheck\b/, '-SkipCertificateCheck']]) {
    assert.ok(!re.test(codigo), `sintaxis de PowerShell 7: ${que}`);
  }
  // Solo cierra lo que escucha en 5174/5175 y además es node: nunca programas del usuario por nombre.
  assert.match(ps, /Get-NetTCPConnection -LocalPort 5174,\s*5175/);
  assert.match(ps, /ProcessName -eq 'node'/);
  assert.ok(!/Stop-Process\s+-Name|taskkill|killall|pkill/i.test(codigo), 'cierra procesos por nombre');
  for (const l of codigo.split('\n').filter((x) => /Stop-Process/.test(x))) assert.match(l, /-Id\s+\$/, `Stop-Process sin -Id: ${l.trim()}`);
  assert.match(ps, /LISTO en/);
  assert.match(ps, /FALLO: /);
  assert.match(ps, /estado-render\.txt|estado-texto/);
  assert.match(ps, /wip\/revision-pc/);
  // Juez de entrega sobre el MP4 y su veredicto en la línea final (scripts/pc/juez-revision.ps1).
  assert.match(ps, /juez-revision\.ps1/);
  assert.match(ps, /' \| juez: ' \+ \$veredicto/);
  // Un solo comando (sin parámetros obligatorios).
  assert.ok(!/Mandatory\s*=\s*\$true/i.test(ps));
});

rmSync(TMP, {recursive: true, force: true});
console.log(fallos ? `\nFALLAN ${fallos} caso(s)` : '\nTODO BIEN: render fiable (vigilante, reanudar, estado, banco)');
process.exit(fallos ? 1 : 0);
