#!/usr/bin/env node
// Prueba de partículas con volumen (despegue, impactos, intercepciones, combate urbano): que cada evento genere sus
// partículas, que sea determinista (mismo t → mismos búferes) y que respete el presupuesto (partículas vivas y área
// estimada de relleno por fotograma ≤ ~3 s de GPU en SwiftShader). Sin navegador: se empaqueta con esbuild y se simula
// el lienzo 2D. Uso: node scripts/prueba-particulas.mjs
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';

import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const dir = (mkdirSync(join(raiz, '.tmp'), {recursive: true}), mkdtempSync(join(raiz, '.tmp', 'prueba-particulas-')));
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO', m); } };
try {
  const entrada = join(dir, 'entrada.ts');
  writeFileSync(entrada, `
    import * as THREE from 'three';
    import {impacto, intercepcion, lanzamientoStarship, N_HUMO_IMPACTO, vueloMisil, trayectoriaBalistica, RUIDO_GLSL} from '${raiz}src/efectos-ataque.ts';
    import {despegueCohete, aterrizajePropulsor, DESPEGUE, alturaDespegue, alturaAterrizaje, ATERRIZAJE, efectosVehiculoMision} from '${raiz}src/efectos-lanzamiento.ts';
    import {impactoUrbano} from '${raiz}src/efectos-combate.ts';
    export {THREE, impacto, intercepcion, lanzamientoStarship, impactoUrbano, N_HUMO_IMPACTO, vueloMisil, trayectoriaBalistica, RUIDO_GLSL,
      despegueCohete, aterrizajePropulsor, DESPEGUE, alturaDespegue, alturaAterrizaje, ATERRIZAJE, efectosVehiculoMision};`);
  const salida = join(dir, 'paquete.mjs');
  await build({entryPoints: [entrada], bundle: true, format: 'esm', platform: 'neutral', outfile: salida, logLevel: 'silent',
    mainFields: ['module', 'main'], loader: {'.glsl': 'text', '.png': 'empty', '.jpg': 'empty', '.svg': 'empty', '.css': 'empty'}});
  // Lienzo 2D simulado: cualquier método es un no-op; ImageData con datos reales.
  const ctx = new Proxy({}, {get: (o, k) => k in o ? o[k] : k === 'createImageData' ? (w, h) => ({data: new Uint8ClampedArray(w * h * 4), width: w, height: h})
    : k === 'getImageData' ? (x, y, w, h) => ({data: new Uint8ClampedArray(w * h * 4), width: w, height: h})
    : k === 'measureText' ? () => ({width: 10}) : k.startsWith?.('create') ? () => ({addColorStop() {}}) : () => {}, set: (o, k, v) => (o[k] = v, true)});
  const lienzo = () => ({width: 0, height: 0, style: {}, getContext: () => ctx, addEventListener() {}});
  globalThis.document = {createElement: lienzo, createElementNS: lienzo};
  globalThis.window ??= globalThis;
  globalThis.OffscreenCanvas ??= class { constructor(w, h) { Object.assign(this, lienzo(), {width: w, height: h}); } };
  const m = await import(salida);
  const {THREE} = m;
  /** Recorre los Points de un grupo: partículas vivas (alfa > 0) y área de relleno estimada (px², foco 800 a 1000 u). */
  const medir = (grupo) => {
    let vivas = 0, area = 0, total = 0;
    grupo.traverse((o) => {
      if (!o.isPoints || !o.visible) return;
      const c = o.geometry.attributes.aColor, t = o.geometry.attributes.aTam;
      total += c.count;
      for (let i = 0; i < c.count; i++) if (c.getW(i) > 0.002) { vivas++; area += Math.min(400, t.getX(i) * 0.8) ** 2; }
    });
    return {vivas, area, total};
  };
  const firma = (grupo) => {
    const xs = [];
    grupo.traverse((o) => { if (o.isPoints) xs.push(...o.geometry.attributes.position.array, ...o.geometry.attributes.aColor.array); });
    return xs.map((x) => x.toFixed(4)).join(',');
  };
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const golpe = {id: 'p', t0: 0, radio: 28, alto: 14, suelo: 0, viento: 1.2, semilla: 0.5};
  const casos = [
    ['impacto', () => m.impacto(V(), 0, 400), [0.3, 2, 8]],
    ['intercepcion', () => m.intercepcion(V(0, 0, 3000), 0, 200), [0.2, 1.5, 5]],
    ['impacto urbano', () => m.impactoUrbano(golpe, V()), [0.3, 6, 25]],
    ['despegue', () => m.lanzamientoStarship({en: V(), escala: 1, inicio: 0}), [3, 8]],
    ['Falcon 9', () => m.despegueCohete({en: V(), escala: 1, inicio: 0, vehiculo: 'falcon-9'}), [2, 6, 12]],
    ['Falcon Heavy', () => m.despegueCohete({en: V(), escala: 1, inicio: 0, vehiculo: 'falcon-heavy'}), [8]],
    ['Vulcan', () => m.despegueCohete({en: V(), escala: 1, inicio: 0, vehiculo: 'vulcan'}), [9]],
    ['aterrizaje en zona', () => m.aterrizajePropulsor({en: V(), escala: 1, inicio: 0, sitio: 'zona'}), [24, 27]],
    ['aterrizaje en barcaza', () => m.aterrizajePropulsor({en: V(), escala: 1, inicio: 0, sitio: 'barcaza'}), [25]],
  ];
  for (const [nombre, crear, ts] of casos) {
    let e1, e2;
    try { e1 = crear(); e2 = crear(); } catch (err) { ok(false, `${nombre}: no se crea (${err.message})`); continue; }
    for (const t of ts) {
      e1.actualizar(t); e2.actualizar(t);
      const {vivas, area, total} = medir(e1.grupo);
      ok(vivas > 10, `${nombre} t=${t}: sólo ${vivas} partículas vivas`);
      ok(total <= 1500, `${nombre}: ${total} partículas (> 1500, presupuesto)`);
      // SwiftShader rellena ~1,5 Gpx/s con mezcla: 3 s ≈ 4,5e9 px² con margen → tope 6e8 px² por efecto.
      ok(area < 6e8, `${nombre} t=${t}: relleno estimado ${area.toExponential(1)} px²`);
      ok(firma(e1.grupo) === firma(e2.grupo), `${nombre} t=${t}: no determinista`);
      console.log(`${nombre} t=${t}: ${vivas}/${total} vivas, relleno ≈ ${(area / 1e6).toFixed(1)} Mpx²`);
    }
    e1.liberar(); e2.liberar();
  }
  ok(m.N_HUMO_IMPACTO <= 120, 'humo del impacto por encima del presupuesto');
  // Humo sin «bolas»: el sombreador de las bocanadas y de las estelas lleva ruido 3D (fBm) y autosombreado.
  const imp = m.impacto(V(), 0, 400);
  const shaders = [];
  imp.grupo.traverse((o) => { if (o.material?.fragmentShader) shaders.push(o.material.fragmentShader); });
  ok(shaders.some((f) => f.includes('eeDens') && f.includes('sombra')), 'humo del impacto sin ruido volumétrico ni autosombreado');
  const mis = m.vueloMisil({trayectoria: m.trayectoriaBalistica(V(), V(9000, 0, 0), 4000), inicio: 0, duracion: 10, papel: 'ataque', escala: 200});
  const fs = [];
  mis.grupo.traverse((o) => { if (o.material?.vertexShader) fs.push(o.material.vertexShader + o.material.fragmentShader); });
  ok(fs.some((f) => f.includes('eeFbm') && f.includes('hincha')), 'estela del misil sin turbulencia (ruido 3D)');
  // Tiempos reales: Falcon 9 a ~4,05 m/s² despega con T−3 s y supera la torre de 80 m hacia T+6–7 s; aterrizaje: 2 km en 26 s.
  ok(Math.abs(m.DESPEGUE['falcon-9'].a0 - 4.05) < 0.05 && m.DESPEGUE['falcon-9'].ignicion === 3, 'Falcon 9: aceleración o encendido no reales');
  const h7 = m.alturaDespegue(m.DESPEGUE['falcon-9'], 7);
  ok(h7 > 80 && h7 < 140, `Falcon 9 a T+7 s a ${h7.toFixed(0)} m (esperado 80–140)`);
  // Misión del mapa con otro cohete: su suelo de despegue y, en Falcon, el aterrizaje (dos en Falcon Heavy), conectados.
  const base = {en: V(), escala: 1, inicio: 0, despegueEn: 2.2, regresoEn: 31, rumbo: 90};
  const f9 = m.efectosVehiculoMision({...base, vehiculo: 'falcon-9'});
  ok(f9.length === 2, `Falcon 9 en la misión: ${f9.length} efectos (esperado despegue + aterrizaje)`);
  ok(m.efectosVehiculoMision({...base, vehiculo: 'falcon-heavy'}).length === 3, 'Falcon Heavy: faltan los dos aterrizajes laterales');
  ok(m.efectosVehiculoMision({...base, vehiculo: 'vulcan'}).length === 1, 'Vulcan no es recuperable: solo el despegue');
  f9[0].actualizar(2.5);
  ok(medir(f9[0].grupo).vivas > 10, 'Falcon 9 en la misión: sin nube de despegue al soltar');
  const capa = readFileSync(join(raiz, 'src/capa-ataques.ts'), 'utf8');
  ok(/efectosVehiculoMision\(/.test(capa) && /sinNubeSuelo: true/.test(capa), 'capa-ataques no conecta el despegue/aterrizaje propio del vehículo');
  ok(m.alturaAterrizaje(0) === m.ATERRIZAJE.altura && m.alturaAterrizaje(m.ATERRIZAJE.duracion) === 0, 'aterrizaje: no llega a 0 en el contacto');
} finally {
  rmSync(dir, {recursive: true, force: true});
}
console.log(fallos ? `${fallos} fallos` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
