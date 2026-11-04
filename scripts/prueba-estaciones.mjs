#!/usr/bin/env node
// Prueba de las estaciones espaciales (src/estaciones-espaciales.ts, docs/ESTACIONES.md):
//  1. El .glb oficial de la ISS (public/modelos/iss.glb), cargado con three.js en Chromium como en el editor, mide lo que
//     publica NASA ±2 %: armadura de punta a punta de los paneles 109 m (357,5 ft) y un par de alas de punta a punta 73 m
//     (239,4 ft) («International Space Station Facts and Figures», 2020). También la ficha del catálogo (±2 %).
//  2. No está en espejo: Kibo (JEM) a babor y Columbus a estribor, Cupola y Prichal al nadir, Zvezda a popa.
//  3. La ficha del chat/MCP (servidor/catalogo3d.json) trae licencia y fuente en español e inglés, nombres ES/EN completos,
//     puertos de acoplamiento con posición dentro de la caja, y Tiangong NO está (descartada, ver docs/ESTACIONES.md).
// Uso: node scripts/prueba-estaciones.mjs
import {existsSync, readFileSync, statSync} from 'node:fs';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TOL = 0.02;
const fallos = [];
const ok = (c, msg) => {
  console.log(`${c ? '✓' : '✗'} ${msg}`);
  if (!c) fallos.push(msg);
};
const pct = (m, ref) => ((m / ref - 1) * 100).toFixed(2);

// ── 3. Ficha ────────────────────────────────────────────────────────────────────────
const cat = JSON.parse(readFileSync(join(RAIZ, 'servidor/catalogo3d.json'), 'utf8'));
const iss = cat.piezas.find((p) => p.clave === 'iss');
ok(Boolean(iss), 'la ISS está en servidor/catalogo3d.json');
if (iss) {
  ok(iss.nombre === 'Estación Espacial Internacional (ISS)' && iss.nombre_en === 'International Space Station (ISS)', 'nombre completo ES y EN');
  ok(iss.grupo === 'Estaciones espaciales' && iss.grupo_en === 'Space stations', 'grupo ES y EN');
  ok(/NASA/.test(iss.licencia ?? '') && /sin copyright/.test(iss.licencia) && /without copyright/.test(iss.licencia_en ?? ''), 'licencia presente (ES y EN)');
  ok(/Facts and Figures/.test(iss.fuente ?? '') && /109 m/.test(iss.fuente) && /73 m/.test(iss.fuente_en ?? ''), 'fuente con las medidas de NASA (ES y EN)');
  ok(Array.isArray(iss.metros) && iss.metros[0] === 109 && iss.metros[1] === 73, 'ficha 109 × 73 m');
  const P = iss.puertos ?? [];
  ok(P.length >= 6, `${P.length} puertos de acoplamiento`);
  const [L, A, H] = iss.metros;
  for (const p of P) {
    const dentro = Math.abs(p.p[0]) <= 37 && Math.abs(p.p[1]) <= L / 2 && p.p[2] >= 0 && p.p[2] <= H + 0.5;
    const unit = Math.abs(Math.hypot(...p.dir) - 1) < 1e-6;
    ok(dentro && unit && p.nombre && p.nombre_en && p.usan && p.usan_en, `puerto ${p.id}: dentro de la caja, sentido unitario y textos ES/EN`);
  }
  ok(iss.orbita?.inclinacionGrados === 51.64 && Boolean(iss.orbita.fuente_en), 'órbita de referencia (51,64°) con fuente ES/EN');
  // Ningún texto en inglés lleva palabras españolas típicas, ni al revés (prueba de idioma de la ficha).
  const enTxt = [iss.nombre_en, iss.grupo_en, iss.fuente_en, iss.licencia_en, iss.descripcion_en, iss.orbita?.fuente_en, ...P.flatMap((p) => [p.nombre_en, p.usan_en])].join(' ');
  ok(!/\b(de la|del|con|según|medido|alas|armadura|cenital|delantero|popa|reelevaciones)\b/i.test(enTxt), 'textos EN sin español');
  const esTxt = [iss.nombre, iss.grupo, iss.descripcion, ...P.flatMap((p) => [p.nombre])].join(' ');
  ok(!/\b(forward|zenith|aft|station|space)\b/i.test(esTxt.replace(/International Space Station|Facts and Figures/g, '')), 'textos ES sin inglés');
}
// (El sinónimo «tiangong» del Sky Bow III, 天弓, es otro sistema: se mira solo entre las estaciones.)
ok(!cat.piezas.some((p) => p.tipo === 'estacion' && /tiangong|天宫|tianhe|wentian|mengtian/i.test(`${p.clave} ${p.nombre} ${p.sinonimos.join(' ')}`)),
  'la estación Tiangong no está (descartada por no poder comprobarse ±2 %)');

// ── 1 y 2. El .glb ─────────────────────────────────────────────────────────────────
const GLB = join(RAIZ, 'public/modelos/iss.glb');
ok(existsSync(GLB) && statSync(GLB).size < 20e6, `public/modelos/iss.glb existe y pesa < 20 MB (${existsSync(GLB) ? (statSync(GLB).size / 1e6).toFixed(1) : 0} MB)`);
const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const nav = await chromium.launch(exe ? {executablePath: exe} : {channel: 'chrome'});
try {
  const pag = await nav.newPage();
  const tipos = {'.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary'};
  await pag.route('http://ee.prueba/**', (r) => {
    const ruta = decodeURIComponent(new URL(r.request().url()).pathname);
    const f = ruta === '/' ? null : ruta.startsWith('/three/') ? join(RAIZ, 'node_modules', ruta) : join(RAIZ, 'public', ruta);
    if (ruta === '/') return r.fulfill({contentType: 'text/html', body: `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>`});
    if (!f || !existsSync(f)) return r.fulfill({status: 404});
    r.fulfill({body: readFileSync(f), contentType: tipos[extname(f)] ?? 'application/octet-stream'});
  });
  await pag.goto('http://ee.prueba/');
  const m = await pag.evaluate(async () => {
    const THREE = await import('three');
    const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js');
    const {MeshoptDecoder} = await import('three/addons/libs/meshopt_decoder.module.js');
    const l = new GLTFLoader();
    l.setMeshoptDecoder(MeshoptDecoder);
    const esc = (await l.loadAsync('/modelos/iss.glb')).scene;
    esc.updateMatrixWorld(true);
    const caja = (o) => new THREE.Box3().setFromObject(o);
    const nodo = (re) => {
      let r = null;
      esc.traverse((x) => { if (!r && re.test(x.name)) r = x; });
      return r;
    };
    const centro = (re) => { const n = nodo(re); return n ? caja(n).getCenter(new THREE.Vector3()).toArray() : null; };
    // Alas: x mínima y máxima de todos los paneles (un par de alas de punta a punta, perpendicular a la armadura).
    const alas = new THREE.Box3();
    esc.traverse((x) => { if (x.isMesh && /Array/.test(x.name + (x.parent?.name ?? ''))) alas.union(caja(x)); });
    const b = caja(esc);
    return {x: b.max.x - b.min.x, y: b.max.y - b.min.y, z: b.max.z - b.min.z, alasX: alas.max.x - alas.min.x,
      kibo: centro(/^JEM_PM/), columbus: centro(/^Columbus$/), cupola: centro(/^Cupola$/), prichal: centro(/^Russian_RSNode_DockingModule/),
      zvezda: centro(/^Zvezda_SM/), harmony: centro(/^Node2$/), lab: centro(/^USLab$/)};
  });
  // Marco del .glb: x avance, y cenit, z estribor.
  const tramo = m.z, alas = m.alasX;
  ok(Math.abs(tramo / 109 - 1) <= TOL, `armadura de punta a punta de los paneles: ${tramo.toFixed(2)} m frente a 109 m de NASA (${pct(tramo, 109)} %)`);
  ok(Math.abs(tramo / 108.5 - 1) <= TOL, `… y frente a 108,5 m (356 ft) de NASA (${pct(tramo, 108.5)} %)`);
  ok(Math.abs(alas / 73 - 1) <= TOL, `par de alas de punta a punta: ${alas.toFixed(2)} m frente a 73 m de NASA (${pct(alas, 73)} %)`);
  if (iss) {
    ok(Math.abs(tramo / iss.metros[0] - 1) <= TOL && Math.abs(m.x / iss.metros[1] - 1) <= TOL && Math.abs(m.y / iss.metros[2] - 1) <= TOL,
      `caja del .glb ${tramo.toFixed(1)} × ${m.x.toFixed(1)} × ${m.y.toFixed(1)} m = ficha ${iss.metros.join(' × ')} m ±2 %`);
  }
  ok(m.kibo && m.columbus && m.kibo[2] < 0 && m.columbus[2] > 0, 'sin espejo: Kibo a babor (z < 0) y Columbus a estribor (z > 0)');
  ok(m.cupola && m.prichal && m.harmony && m.cupola[1] < m.lab[1] && m.prichal[1] < m.zvezda[1], 'Cupola y Prichal hacia el nadir');
  ok(m.zvezda && m.harmony && m.zvezda[0] < m.lab[0] && m.harmony[0] > m.lab[0], 'Harmony delante y Zvezda a popa (avance = +x)');
} finally {
  await nav.close();
}
console.log(fallos.length ? `\n${fallos.length} FALLOS` : '\nEstaciones espaciales: todo bien.');
process.exit(fallos.length ? 1 : 0);
