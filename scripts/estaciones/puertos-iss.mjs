#!/usr/bin/env node
// Mide los puertos de acoplamiento en public/modelos/iss.glb (centro de la cara de atraque: eje del módulo por la mediana
// de los vértices de su extremo y punto más saliente a < 0,8 m de ese eje) y los da en el marco de la pieza del catálogo
// (x avance, y babor, z cenit; origen en el centro de la planta y la base). Copia el resultado a PUERTOS_ISS en
// src/estaciones-espaciales.ts. Uso: node scripts/estaciones/puertos-iss.mjs
import {existsSync, readFileSync} from 'node:fs';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const nav = await chromium.launch(exe ? {executablePath: exe} : {channel: 'chrome'});
const pag = await nav.newPage();
await pag.route('http://ee.prueba/**', (r) => {
  const ruta = decodeURIComponent(new URL(r.request().url()).pathname);
  if (ruta === '/') return r.fulfill({contentType: 'text/html', body: '<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>'});
  const f = ruta.startsWith('/three/') ? join(RAIZ, 'node_modules', ruta) : join(RAIZ, 'public', ruta);
  if (!existsSync(f)) return r.fulfill({status: 404});
  r.fulfill({body: readFileSync(f), contentType: extname(f) === '.js' ? 'text/javascript' : 'application/octet-stream'});
});
await pag.goto('http://ee.prueba/');
const res = await pag.evaluate(async () => {
  const THREE = await import('three');
  const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js');
  const {MeshoptDecoder} = await import('three/addons/libs/meshopt_decoder.module.js');
  const l = new GLTFLoader();
  l.setMeshoptDecoder(MeshoptDecoder);
  const m = (await l.loadAsync('/modelos/iss.glb')).scene;
  m.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(m);
  const verts = (o) => { const P = []; o.traverse((x) => { if (!x.isMesh) return; const p = x.geometry.attributes.position; for (let i = 0; i < p.count; i++) P.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(x.matrixWorld)); }); return P; };
  const nodo = (n) => { let r = null; m.traverse((x) => { if (!r && x.name === n) r = x; }); return r; };
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  const puerto = (n, dir, band = 1.5, r = 0.8) => {
    const d = new THREE.Vector3(...dir); const P = verts(nodo(n));
    let mx = -1e9; for (const p of P) mx = Math.max(mx, p.dot(d));
    const B = P.filter((p) => p.dot(d) >= mx - band);
    const c = new THREE.Vector3(med(B.map((p) => p.x)), med(B.map((p) => p.y)), med(B.map((p) => p.z)));
    const perp = (p) => { const q = p.clone().sub(c); return q.sub(d.clone().multiplyScalar(q.dot(d))).length(); };
    let m2 = -1e9; for (const p of P) if (perp(p) < r) m2 = Math.max(m2, p.dot(d));
    const g = c.clone().add(d.clone().multiplyScalar(m2 - c.dot(d)));
    // glTF (x avance, y cenit, z estribor) → pieza (x avance, y babor, z cenit desde la base)
    const cx = (caja.min.x + caja.max.x) / 2, cz = (caja.min.z + caja.max.z) / 2;
    return {p: [g.x - cx, -(g.z - cz), g.y - caja.min.y].map((v) => +v.toFixed(2)), dir: [dir[0], -dir[2], dir[1]]};
  };
  return {'ida-2': puerto('IDA2', [1, 0, 0]), 'ida-3': puerto('IDA3', [0, 1, 0]), poisk: puerto('MRM2', [0, 1, 0]), rassvet: puerto('MRM1', [0, -1, 0]),
    'zvezda-popa': puerto('Zvezda_SM', [-1, 0, 0], 3, 0.6), 'prichal-nadir': puerto('Russian_RSNode_DockingModule', [0, -1, 0])};
});
for (const [k, v] of Object.entries(res)) console.log(k.padEnd(14), JSON.stringify(v));
await nav.close();
