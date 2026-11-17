#!/usr/bin/env node
// Prueba de la cámara real en las capas Three.js personalizadas de MapLibre (src/camara-capa3d.ts).
// Defecto (12-11): con toda la cámara de MapLibre metida en projectionMatrix y la vista en la identidad, el sombreador
// pone el ojo en el origen local de la capa; Fresnel, especular, barniz y contorno salen mal (Empire State: columna negra
// con cono blanco). Ya se arregló en hitos3d y ciudad-edificios3d; esta prueba lo exige también en modelos3d, arboles3d,
// decorado, multitud y (16-11) en la capa de ataques y lanzamientos (src/capa-ataques.ts: torre, pila, misiles con
// MeshStandardMaterial, el borde de las estelas y la cara de la llama leen el ojo) y en la vida de la ciudad
// (src/ciudad-vida3d.ts); en esas dos, PANTALLA y el foco de las partículas siguen leyendo la matriz COMPLETA:
//   1. (node) situarCamara reparte la matriz sin mover la geometría: proyección × vista = matriz de MapLibre, y el ojo
//      recuperado es el de una cámara de verdad;
//   2. (código) las ocho capas sitúan la cámara con situarCamara (ninguna vuelve a la vista identidad); PANTALLA.matriz y
//      el foco de las partículas de los ataques usan la matriz completa (no la proyección sola, que ya no lleva la vista);
//      la tesela ortogonal de la vida de la ciudad vuelve la vista a la identidad (si no, hereda el ojo de otro fotograma);
//   3. (mapa real, render.html) con piezas del catálogo, árboles, la vida de la ciudad y un impacto en Bogotá a z17, 60° de
//      inclinación, las capas de modelos, árboles, ataques y vida dejan su ojo por encima del suelo y lejos del origen
//      local; con --lamina guarda el fotograma.
// Uso: flock /tmp/claude-0/chromium.lock node scripts/prueba-camara-capas3d.mjs [puerto] [--lamina=ruta.jpg] [--sin-mapa]
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const PUERTO = Number(args.find((a) => /^\d+$/.test(a)) ?? 9077);
const ZOOM = Number(args.find((a) => a.startsWith('--zoom='))?.split('=')[1] ?? 19);
const lamina = args.find((a) => a.startsWith('--lamina='))?.split('=')[1];
const fallos = [];
const ver = (ok, txt) => { console.log(`${ok ? '✓' : '✗'} ${txt}`); if (!ok) fallos.push(txt); };

// 1. Aritmética del reparto, con una cámara de MapLibre de verdad (perspectiva × vista inclinada y girada).
{
  const THREE = await import('three');
  let situarCamara = null;
  try {
    const {build} = await import('esbuild');
    const r = await build({entryPoints: [join(RAIZ, 'src/camara-capa3d.ts')], bundle: true, format: 'esm', write: false,
      platform: 'node', external: ['three'], logLevel: 'silent'});
    // En .tmp/ del repo para que «three» se resuelva desde node_modules.
    const {mkdirSync, rmSync} = await import('node:fs');
    mkdirSync(join(RAIZ, '.tmp'), {recursive: true});
    const tmp = join(RAIZ, '.tmp', `camara-capa3d-${process.pid}.mjs`);
    writeFileSync(tmp, r.outputFiles[0].text);
    try { ({situarCamara} = await import(tmp)); } finally { rmSync(tmp, {force: true}); }
  } catch (e) {
    ver(false, `src/camara-capa3d.ts existe y exporta situarCamara (${String(e.message ?? e).split('\n')[0]})`);
  }
  if (situarCamara) {
    const ojoReal = new THREE.Vector3(0.3, -0.2, 0.05);
    const ref = new THREE.PerspectiveCamera(36, 16 / 9, 0.001, 10);
    ref.position.copy(ojoReal);
    ref.up.set(0, 0, 1);
    ref.lookAt(0.31, -0.15, 0);
    ref.updateMatrixWorld(true);
    const total = ref.projectionMatrix.clone().multiply(ref.matrixWorldInverse);
    const cam = new THREE.Camera();
    const ojo = situarCamara(cam, total, 'prueba');
    const prod = cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse);
    const dif = Math.max(...prod.elements.map((v, i) => Math.abs(v - total.elements[i]) / (Math.abs(total.elements[i]) + 1e-9)));
    ver(dif < 1e-6, `proyección × vista = matriz de MapLibre (error relativo ${dif.toExponential(1)})`);
    ver(ojo.distanceTo(ojoReal) < 1e-9, `ojo recuperado = ojo real (${ojo.toArray().map((v) => v.toFixed(4)).join(', ')})`);
    const pos = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
    ver(pos.distanceTo(ojoReal) < 1e-9, 'cameraPosition del sombreador (matrixWorld) en el ojo, no en el origen');
    ver(globalThis.eeOjoCapas3d?.prueba?.length === 3, 'el ojo queda registrado por capa para las pruebas');
  }
}

// 2. Las seis capas sitúan la cámara con el reparto (ninguna con la vista en la identidad).
const CAPAS = {modelos: 'src/modelos3d.ts', arboles: 'src/arboles3d.ts', decorado: 'src/decorado.ts', multitud: 'src/multitud.ts'};
for (const [nombre, f] of Object.entries(CAPAS)) {
  const src = readFileSync(join(RAIZ, f), 'utf8');
  ver(new RegExp(`situarCamara\\(this\\.camara,[^;]*'${nombre}'\\)`).test(src), `${f}: cámara real con situarCamara(…, '${nombre}')`);
  ver(!/this\.camara\.projectionMatrix\s*=/.test(src), `${f}: no mete toda la cámara en projectionMatrix con la vista en la identidad`);
}
{
  const f = 'src/capa-ataques.ts';
  const src = readFileSync(join(RAIZ, f), 'utf8');
  ver(/situarCamara\(this\.camara,[^;]*'ataques'\)/.test(src), `${f}: cámara real con situarCamara(…, 'ataques')`);
  ver(!/this\.camara\.projectionMatrix\s*=/.test(src), `${f}: no mete toda la cámara en projectionMatrix con la vista en la identidad`);
  ver(!/PANTALLA\.matriz\.copy\(this\.camara\.projectionMatrix\)/.test(src) && /PANTALLA\.matriz\.copy\(this\.total\)/.test(src),
    `${f}: PANTALLA.matriz es la matriz completa (proyección × vista), no la proyección sola`);
  ver(!/multiplyMatrices\(this\.camara\.projectionMatrix/.test(src), `${f}: el foco de las partículas mide con la matriz completa`);
}
{
  const f = 'src/ciudad-vida3d.ts';
  const src = readFileSync(join(RAIZ, f), 'utf8');
  ver(/situarCamara\(this\.camara,[^;]*`vida-\$\{this\.nombre\}`\)/.test(src), `${f}: cámara real con situarCamara(…, \`vida-…\`)`);
  ver(!/this\.camara\.projectionMatrix\.fromArray\(/.test(src), `${f}: no mete toda la cámara en projectionMatrix con la vista en la identidad`);
  const tesela = src.slice(src.indexOf('private enTesela('), src.indexOf('r.render(this.escena, this.camara)', src.indexOf('private enTesela(')));
  ver(/matrixWorldInverse\.identity\(\)/.test(tesela) && /matrixWorld\.identity\(\)/.test(tesela),
    `${f}: la tesela ortogonal del terreno devuelve la vista a la identidad (no hereda el ojo de render())`);
}
for (const f of ['src/hitos3d.ts', 'src/ciudad-edificios3d.ts']) {
  const src = readFileSync(join(RAIZ, f), 'utf8');
  ver(/matrixWorld\.makeTranslation|situarCamara\(/.test(src), `${f}: sigue con la cámara real`);
}

// 3. En el mapa real.
if (!args.includes('--sin-mapa')) {
  const {chromium} = await import('playwright-core');
  const {createServer} = await import('vite');
  const vite = await createServer({root: RAIZ, configFile: join(RAIZ, 'vite.config.ts'), logLevel: 'error',
    server: {host: '127.0.0.1', port: PUERTO, strictPort: false, hmr: false, watch: null}});
  await vite.listen();
  const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium'].find((p) => existsSync(p));
  const nav = await chromium.launch({executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  try {
    const pag = await nav.newPage({viewport: {width: 1100, height: 700}});
    pag.setDefaultTimeout(600000);
    pag.on('pageerror', (e) => console.log(`  [página] ${String(e).slice(0, 200)}`));
    await pag.goto(`${base}/render.html`, {waitUntil: 'load', timeout: 300000});
    await pag.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 300000});
    // Parque de la Independencia (Bogotá): carros y lanzadores con barniz sobre el césped, árboles alrededor, sol de tarde.
    const centro = [-74.0712, 4.6098];
    const claves = ['leopard-2a7', 'k2', 'himars', 'merkava-4', 't-90m', 'challenger-3'];
    const elementos = claves.map((c, i) => ({id: `u${i}`, tipo: 'pin', nombre: c,
      en: [centro[0] + ((i % 3) - 1) * 0.00012, centro[1] + (Math.floor(i / 3) - 0.5) * 0.0001], texto: '', color: '#C74227',
      estilo: 'ficha', etiqueta: 'ninguna', forma: 'unidad', icono: c, rumbo: 35 + i * 20, desde: 0, hasta: null, fundido: 0}));
    // Un impacto en el parque: capa de ataques (src/capa-ataques.ts) con estelas, partículas y PANTALLA activa.
    elementos.push({id: 'impacto', tipo: 'ataque', modo: 'impacto', nombre: 'Impacto', origen: [centro[0] - 0.02, centro[1] - 0.015],
      destino: [centro[0] + 0.0002, centro[1] + 0.00015], color: '#C74227', duracion: 1, tamano: 1, desde: 0, hasta: null, fundido: 0});
    const p = {version: 1, id: 'camara-capas', nombre: 'Cámara capas', ancho: 960, alto: 540, fps: 30, duracion: 2, estilo: 'atlas', esquema: 2,
      opciones: {relieve: true, globo: false, modelos3d: true, ciudades: true, mares: true, etiquetasPaises: false, idioma: 'es', idiomaElegido: true,
        ciudad: true, ciudad3d: true, ciudadAspecto: 'foto', ciudadHora: 16.5, piezasNoAEscala: true},
      fuente: '© OpenStreetMap contributors', elementos,
      camara: [{id: 'a', t: 0, centro, zoom: ZOOM, rumbo: 30, inclinacion: 60, curva: 'suave', vuelo: false}]};
    await pag.evaluate(() => { if (globalThis.eeOjoCapas3d) for (const k of Object.keys(globalThis.eeOjoCapas3d)) delete globalThis.eeOjoCapas3d[k]; });
    const url = await pag.evaluate(async (p) => (await window.eeFotos(p, p.ancho, [0.4], true))[0].url, p);
    if (lamina) writeFileSync(lamina, Buffer.from(url.split(',')[1], 'base64'));
    const ojos = await pag.evaluate(() => globalThis.eeOjoCapas3d ?? null);
    console.log(`  ojos: ${JSON.stringify(ojos)}`);
    for (const nombre of ['modelos', 'arboles', 'ataques', 'vida-vida']) {
      const o = ojos?.[nombre];
      ver(Array.isArray(o) && o[2] > 0 && Math.hypot(...o) > 1e-9, `${nombre}: ojo del sombreador sobre el suelo y fuera del origen local`);
    }
  } finally {
    await nav.close().catch(() => {});
    await vite.close();
  }
}

console.log(fallos.length ? `\n${fallos.length} fallos` : '\nTODO BIEN');
process.exit(fallos.length ? 1 : 0);
