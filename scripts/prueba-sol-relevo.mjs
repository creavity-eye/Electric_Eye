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
import {existsSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {adaptacionCamara, correccionFotometro, factorRelevo, GAMMA_SALIDA, objetivoFotometro, secanteFotometro, orientarTierraEn, pesoFotometro, solDeLaVista, solMapaEnTierra} from '../src/camara-orbita.ts';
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
// ── 2. Adaptación de la cámara del relevo (13-11, saltos de luz t40 → t40,5 de 0,117 en 16:9 y 0,077 en 9:16): la cámara
//       pasa de la exposición y el balance del mapa a los de la órbita como el lazo de una cámara real (2.º orden
//       críticamente amortiguado, en pasos de diafragma), no con una rampa lineal que en su centro cambiaba ×1,7 en 0,5 s;
//       y el fotómetro corrige lo que cambia la escena (tierra → mar → nubes → horizonte) en el momento.
{
  const base = vista.match(/const RELEVO_LUZ_BASE = (\{[^}]+\})/)?.[1];
  const RL = base ? Function(`return (${base})`)() : null;
  ok(RL && RL.adaptaTau > 0, `adaptación de la cámara en pasos de diafragma con constante de tiempo (adaptaTau ${RL?.adaptaTau} s > 0)`);
  if (RL && RL.adaptaTau > 0) {
    const tau = RL.adaptaTau, fin = RL.adaptaFin;
    ok(adaptacionCamara(0, tau, fin) === 1 && adaptacionCamara(fin, tau, fin) === 0 && Math.abs(1 - adaptacionCamara(0.05, tau, fin)) < 0.01,
      `la adaptación arranca en el mapa sin tirón (k(0,05 s) = ${adaptacionCamara(0.05, tau, fin).toFixed(4)}) y acaba en la órbita a los ${fin} s`);
    // Paso máximo de la exposición (log) y del balance (R/B) por cada 0,5 s de vídeo, por la adaptación sola.
    let pasoE = 0, pasoRB = 0, pasoViejo = 0, pasoRBViejo = 0, mono = true;
    for (let x = 0; x <= fin + 0.5; x += 0.05) {
      const k0 = adaptacionCamara(x, tau, fin), k1 = adaptacionCamara(x + 0.5, tau, fin);
      if (k1 > k0 + 1e-12) mono = false;
      pasoE = Math.max(pasoE, Math.abs(Math.log(factorRelevo(1 + RL.exposicion, k0, true) / factorRelevo(1 + RL.exposicion, k1, true))));
      const rb = (k) => factorRelevo(1 + RL.rojo, k, true) / factorRelevo(1 - RL.azul, k, true);
      pasoRB = Math.max(pasoRB, Math.abs(Math.log(rb(k0) / rb(k1))));
      const v0 = adaptacionCamara(x, 0, 2.2), v1 = adaptacionCamara(x + 0.5, 0, 2.2);
      pasoViejo = Math.max(pasoViejo, Math.abs(Math.log(factorRelevo(4.6, v0, false) / factorRelevo(4.6, v1, false))));
      const rbV = (k) => factorRelevo(1.22, k, false) / factorRelevo(0.85, k, false);
      pasoRBViejo = Math.max(pasoRBViejo, Math.abs(Math.log(rbV(v0) / rbV(v1))));
    }
    ok(mono, 'la adaptación no vuelve atrás (monótona)');
    ok(pasoE <= 0.36 && pasoE < pasoViejo * 0.7, `exposición: paso máximo ×${Math.exp(pasoE).toFixed(2)} por 0,5 s (≤ ×1,43; la rampa lineal de antes ×${Math.exp(pasoViejo).toFixed(2)})`);
    ok(pasoRB <= 0.1 && pasoRB < pasoRBViejo, `balance: el R/B cambia como mucho un ${(100 * (Math.exp(pasoRB) - 1)).toFixed(1)} % por 0,5 s por la adaptación (≤ 10 %; la rampa de antes ${(100 * (Math.exp(pasoRBViejo) - 1)).toFixed(1)} %)`);
    // Fotómetro: neutro en la luz de referencia, parcial y acotado; solo entre el fundido y la persecución.
    const kF = {luz: RL.fotoLuz, tono: RL.fotoTono, ref: RL.fotoRef, refRB: RL.fotoRefRB};
    const neutro = correccionFotometro(RL.fotoRef, RL.fotoRefRB, 1, kF);
    ok(Math.abs(neutro.exposicion - 1) < 1e-9 && Math.abs(neutro.rb - 1) < 1e-9, 'fotómetro: en la luz y el tono de referencia no corrige');
    if (RL.fotoLuz > 0) {
      const oscuro = correccionFotometro(RL.fotoRef * 0.7, RL.fotoRefRB, 1, kF);
      const sal = RL.fotoRef * 0.7 * oscuro.exposicion ** GAMMA_SALIDA;
      ok(oscuro.exposicion > 1 && sal < RL.fotoRef && sal > RL.fotoRef * 0.7, `fotómetro: una escena un 30 % más oscura se abre (×${oscuro.exposicion.toFixed(2)}) sin igualarla del todo (luz ${sal.toFixed(3)})`);
    }
    // Segundo paso (secante): en el mar oscuro del relevo la luz respondía con γ ≈ 1,9 (×1,6 de exposición → luz 0,19 → 0,45);
    // con la secante llega al objetivo aunque la respuesta no sea la supuesta.
    const resp = (x) => 0.19 * x ** 1.9;
    const obj = objetivoFotometro(0.19, 0.7, 1, kF).lum;
    const x1 = correccionFotometro(0.19, 0.7, 1, kF).exposicion, x2 = secanteFotometro(0.19, x1, resp(x1), obj);
    ok(Math.abs(resp(x2) - obj) < 0.01 && Math.abs(resp(x1) - obj) > 0.05, `fotómetro: la secante corrige la respuesta no lineal (luz ${resp(x1).toFixed(3)} → ${resp(x2).toFixed(3)}, objetivo ${obj.toFixed(3)})`);
    ok(pesoFotometro(RL.fotoDesde, RL.fotoDesde, 4.4) === 0 && pesoFotometro(4.4, RL.fotoDesde, 4.4) === 0 && pesoFotometro(2.4, RL.fotoDesde, 4.4) === 1,
      'fotómetro: sin efecto en el primer cuadro 3D (el del mapa) ni en la persecución (acabado calibrado con la NASA)');
  }
}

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
    // args.txt en la carpeta: opciones de medir_relevo (p. ej. --mar-desde=38.5: el golfo del mapa tiene su propia medida).
    const extra = existsSync(`${cal}/${cual}/args.txt`) ? readFileSync(`${cal}/${cual}/args.txt`, 'utf8').trim().split(/\s+/).filter(Boolean) : [];
    const r = spawnSync('python3', [`${raiz}execution/medir_relevo.py`, `${cal}/${cual}`, ...extra], {encoding: 'utf8'});
    const res = (r.stdout ?? '').trim().split('\n').filter((x) => x.startsWith('FALLO') || x.startsWith('relevo')).slice(0, 3).join(' · ');
    ok((r.status === 0) === debe && r.status !== 2, `calibración ${cual}: ${res || r.stderr} (debe ${debe ? 'pasar' : 'fallar'})`);
  }
}
console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
