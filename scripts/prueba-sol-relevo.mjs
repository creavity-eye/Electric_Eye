#!/usr/bin/env node
// Relevo mapa → vista espacial sin saltos de luz (13-11, «cero errores en la transición espacial»).
//  1. Sol: en el relevo la vista espacial usa el sol del mapa del proyecto (hora dorada en Necoclí: azimut y elevación de
//     src/sol-mapa.ts), fijo a la Tierra, y pasa sin tirones al Sol de composición de la órbita (≥ 45°) en el faseo.
//     Antes el Sol de la vista era siempre el de composición (53° de elevación, detrás a la derecha) y el reflejo del mar
//     no casaba con el sol dorado del mapa (12° al oeste-suroeste).
//  2. Con una carpeta de fotogramas (--carpeta=…, los PNG del crítico a 2 fps o más): sin fotograma gris liso (velo) y sin
//     saltos de luminancia ni de R/B entre fotogramas seguidos del relevo (umbral por segundo de vídeo).
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-sol-relevo.mjs [--carpeta=.tmp/…] [--desde=36 --hasta=42]
import * as THREE from 'three';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {orientarTierraEn, solDeLaVista, solMapaEnTierra} from '../src/camara-orbita.ts';
import {DURACION_ESPACIO, INICIO_FASE, PRELUDIO_ESPACIO} from '../src/orbita-acople.ts';
import {solMapa} from '../src/sol-mapa.ts';

const raiz = fileURLToPath(new URL('..', import.meta.url));
let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };
const op = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const grados = (r) => (r * 180) / Math.PI;

// ── 1. Sol del relevo ───────────────────────────────────────────────────────────────────────────────────────────
const vista = readFileSync(`${raiz}src/vista-espacial.ts`, 'utf8');
const m = vista.match(/const SOL = new THREE\.Vector3\(([-\d.]+), ([-\d.]+), ([-\d.]+)\)\.normalize\(\);/);
const COMPOSICION = new THREE.Vector3(+m[1], +m[2], +m[3]).normalize();
ok(/tierraReal\?\.actualizar\(solVista\)/.test(vista) && /luzSol\.position\.copy\(centroN\)\.addScaledVector\(solVista/.test(vista),
  'la Tierra y la luz de las naves usan el Sol de cada fotograma (solVista), no el fijo');
for (const nombre of ['necocli-iss.16x9', 'necocli-iss.9x16']) {
  const p = JSON.parse(readFileSync(`${raiz}scripts/cine-graficos/proyectos/${nombre}.json`, 'utf8'));
  const e = p.elementos.find((x) => x.orbita);
  const [lon, lat] = e.origen;
  const sm0 = solMapa(p.opciones ?? {}, lat);
  const minimo = Number(vista.match(/const ELEVACION_MIN_RELEVO = ([\d.]+)/)?.[1]);
  ok(minimo >= 30 && minimo <= 45, `elevación mínima del Sol del relevo ${minimo}° (la foto del mapa es de sol alto; con 11° la bruma era un velo)`);
  const sm = {...sm0, elevacion: Math.max(sm0.elevacion, minimo)};
  const solT = solMapaEnTierra(lon, lat, sm.azimut, sm.elevacion);
  // La Tierra orientada bajo un punto cualquiera de la subida (la nave ya va lejos): el sol visto EN EL SITIO no cambia.
  const malla = new THREE.Object3D();
  const rumbo = 39;
  for (const [blon, blat] of [[lon, lat], [lon + 9, lat + 7], [lon + 20, lat + 15]]) {
    orientarTierraEn(malla, blon, blat, rumbo);
    malla.updateMatrixWorld(true);
    const s = solDeLaVista(0, 10, INICIO_FASE.faseo * DURACION_ESPACIO, solT, malla.quaternion, COMPOSICION);
    const l = (lon * Math.PI) / 180, f = (lat * Math.PI) / 180;
    const arriba = new THREE.Vector3(Math.cos(f) * Math.cos(l), Math.sin(f), -Math.cos(f) * Math.sin(l)).applyQuaternion(malla.quaternion);
    const elev = 90 - grados(arriba.angleTo(s));
    ok(Math.abs(elev - sm.elevacion) < 0.2, `${nombre}: en el relevo el Sol sobre el sitio está a ${elev.toFixed(1)}° como en el mapa (${sm0.elevacion.toFixed(1)}°, mínimo ${minimo}°; nave bajo ${blon.toFixed(0)}, ${blat.toFixed(0)})`);
  }
  // Azimut en el sitio, con su este y su norte llevados al mundo de la vista (la Tierra orientada bajo la nave).
  orientarTierraEn(malla, lon + 9, lat + 7, rumbo);
  const s0 = solDeLaVista(0, 10, 4.8, solT, malla.quaternion, COMPOSICION);
  const l0 = (lon * Math.PI) / 180, f0 = (lat * Math.PI) / 180;
  const esteW = new THREE.Vector3(-Math.sin(l0), 0, -Math.cos(l0)).applyQuaternion(malla.quaternion);
  const norteW = new THREE.Vector3(-Math.sin(f0) * Math.cos(l0), Math.cos(f0), Math.sin(f0) * Math.sin(l0)).applyQuaternion(malla.quaternion);
  const az = ((grados(Math.atan2(s0.dot(esteW), s0.dot(norteW))) % 360) + 360) % 360;
  ok(Math.abs(((az - sm.azimut + 540) % 360) - 180) < 0.5, `${nombre}: azimut del Sol en el relevo ${az.toFixed(1)}° = el del mapa (${sm.azimut.toFixed(1)}°)`);
  // Paso suave al Sol de composición: a 30 fps nunca más de 1° por fotograma; desde el faseo, el de composición.
  const S0 = 40, F = INICIO_FASE.faseo * DURACION_ESPACIO;
  let paso = 0, prev = null;
  for (let t = S0 - PRELUDIO_ESPACIO; t <= S0 + F + 2; t += 1 / 30) {
    const s = solDeLaVista(t, S0, F, solT, malla.quaternion, COMPOSICION);
    if (prev) paso = Math.max(paso, grados(prev.angleTo(s)));
    prev = s;
  }
  ok(paso < 1, `${nombre}: el Sol pasa del mapa a la órbita sin tirones (máx. ${paso.toFixed(2)}° por fotograma < 1°)`);
  const fin = solDeLaVista(S0 + F, S0, F, solT, malla.quaternion, COMPOSICION);
  ok(fin.angleTo(COMPOSICION) < 1e-3 && grados(Math.asin(fin.y)) >= 45, `${nombre}: desde el faseo el Sol de composición (${grados(Math.asin(fin.y)).toFixed(0)}° ≥ 45°)`);
}

// ── 2. Fotogramas del relevo ────────────────────────────────────────────────────────────────────────────────────
const carpeta = op('carpeta', '');
if (carpeta) {
  const r = spawnSync('python3', [`${raiz}execution/medir_relevo.py`, carpeta, `--desde=${op('desde', 0)}`, `--hasta=${op('hasta', 1e9)}`], {encoding: 'utf8'});
  process.stdout.write(r.stdout ?? '');
  process.stderr.write(r.stderr ?? '');
  ok(r.status === 0, `fotogramas del relevo (${carpeta}): sin velo gris ni saltos de luz`);
}
// ── 3. Calibración del medidor (--calibracion): el relevo de antes (velo gris en t39, salto de luz y tono) FALLA y el de
//       después pasa. Fotogramas reales del crítico (16:9 y 9:16, escala 0,35) en scripts/critico/calibracion/relevo/.
if (process.argv.includes('--calibracion')) {
  const cal = `${raiz}scripts/critico/calibracion/relevo`;
  const {readdirSync} = await import('node:fs');
  const casos = readdirSync(cal).filter((x) => /^(antes|despues)-/.test(x)).map((x) => [x, x.startsWith('despues')]);
  ok(casos.some(([, d]) => !d), 'calibración: hay al menos un relevo malo conocido (antes-*)');
  for (const [cual, debe] of casos) {
    const r = spawnSync('python3', [`${raiz}execution/medir_relevo.py`, `${cal}/${cual}`], {encoding: 'utf8'});
    const res = (r.stdout ?? '').trim().split('\n').filter((x) => x.startsWith('FALLO') || x.startsWith('relevo')).slice(0, 3).join(' · ');
    ok((r.status === 0) === debe && r.status !== 2, `calibración ${cual}: ${res || r.stderr} (debe ${debe ? 'pasar' : 'fallar'})`);
  }
}
console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
