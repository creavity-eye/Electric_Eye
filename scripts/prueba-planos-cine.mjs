// Pruebas del motor de cámara de cine (servidor/planos-cine.mjs) y de las reglas de cámara del reel
// (docs/REELS-ESPECIFICACION.md §7 y §8 #10–#14). Sin navegador: solo el modelo de cámara.
// Uso: node scripts/prueba-planos-cine.mjs
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {acercarRegiones, adaptarCamaraReel, avisosReel, centroDelSujeto, generarPlanoCine, medirPlano, PLANOS_CINE, REEL, sujetoDePlano, TIPOS_CINE}
  from '../servidor/planos-cine.mjs';
import {desfaseOptico, planosDe} from '../servidor/reencuadre.mjs';
import {montarPlanos} from '../servidor/direccion.mjs';
import {conZonaEpoca} from '../servidor/zona-epoca.mjs';

let fallos = 0;
const caso = (nombre, fn) => {
  try {
    fn();
    console.log(`  ok   ${nombre}`);
  } catch (e) {
    fallos++;
    console.log(`  MAL  ${nombre}\n       ${String(e.message).split('\n').join('\n       ')}`);
  }
};
const W = (540 * 1080) / 1920;
const reel = {vertical: true, atlas: true, ancho: 1080, alto: 1920, anchoRef: W};

console.log('Planos con nombre');
caso('los 8 planos pedidos existen y cada uno hace UN movimiento, con curva ease-in-out', () => {
  assert.deepEqual(TIPOS_CINE, ['plano_general', 'plano_medio', 'detalle', 'cenital', 'orbita', 'zoom_in', 'zoom_out', 'rack_focus']);
  for (const t of TIPOS_CINE) {
    const g = generarPlanoCine({tipo: t, centro: [53, 31], zoom: 5}, reel);
    const m = medirPlano(g.kfs, W);
    assert.equal(m.movimientos.length, 1, `${t}: ${m.movimientos.join('+')}`);
    assert.equal(m.movimientos[0], {zoom: 'zoom', paneo: 'paneo', giro: 'giro', foco: 'foco'}[PLANOS_CINE[t].movimiento], t);
    assert.ok(g.kfs.slice(1).every((k) => k.curva === 'suave'), `${t}: curva`);
    assert.equal(g.kfs[0].plano, t);
  }
});
caso('velocidades dentro de la especificación: zoom ≤ 1,5×/s, paneo ≤ 270 px/s, giro ≤ 8°/s', () => {
  for (const t of TIPOS_CINE) {
    const m = medirPlano(generarPlanoCine({tipo: t, centro: [53, 31], zoom: 5}, reel).kfs, W);
    assert.ok(2 ** m.pico.zoom <= 1.5 + 1e-6, `${t}: zoom ${2 ** m.pico.zoom}`);
    assert.ok(m.pico.paneo <= REEL.paneoMaxSeg + 1e-6, `${t}: paneo ${m.pico.paneo}`);
    assert.ok(m.pico.giro <= REEL.giroMaxSeg + 1e-6, `${t}: giro ${m.pico.giro}`);
  }
  // Un zoom pedido de más se recorta al límite y lo dice.
  const g = generarPlanoCine({tipo: 'zoom_in', centro: [53, 31], zoom: 4, zoom_final: 8, duracion: 3}, reel);
  assert.ok(2 ** medirPlano(g.kfs, W).pico.zoom <= 1.5 + 1e-6);
  assert.ok(g.notas.some((n) => n.includes('1,5×')));
});
caso('el sujeto (el centro de la toma) queda en el centro óptico del reel: y = 760 de 1920', () => {
  assert.equal(Math.round(desfaseOptico(1080, 1920) / (540 / 1920)), 760 - 960);
  assert.equal(desfaseOptico(1920, 1080), 0);
  const g = generarPlanoCine({tipo: 'zoom_in', centro: [53, 31], zoom: 5}, reel);
  assert.ok(g.kfs.every((k) => k.centro[0] === 53 && k.centro[1] === 31), 'un zoom no mueve el centro');
});
caso('cenital en planta y rack_focus quieto con foco del fondo al sujeto (cruce del 40 al 70 %)', () => {
  const c = generarPlanoCine({tipo: 'cenital', centro: [53, 31], zoom: 5}, reel);
  assert.ok(c.kfs.every((k) => k.inclinacion === 0));
  const r = generarPlanoCine({tipo: 'rack_focus', centro: [53, 31], zoom: 5, duracion: 3}, reel);
  assert.equal(r.kfs.length, 4);
  assert.ok(r.kfs[0].foco < 0.3 && Math.abs(r.kfs[3].foco - 760 / 1920) < 0.01);
  assert.deepEqual(r.kfs.map((k) => +(k.t / 3).toFixed(2)), [0, 0.4, 0.7, 1]);
});
caso('inclinación ≤ 55° en el reel; el director usa los planos con nombre (planos_de_camara)', () => {
  const g = generarPlanoCine({tipo: 'plano_general', centro: [53, 31], zoom: 5, inclinacion: 64}, reel);
  assert.ok(g.kfs.every((k) => k.inclinacion === 55));
  const ctx = {resolverLugar: () => ({centro: [53, 31], zoom: 4.6}), ...reel};
  const m = montarPlanos([{tipo: 'plano_general', lugar: 'Irán'}, {tipo: 'detalle', lugar: 'Irán'}, {tipo: 'rack_focus', lugar: 'Irán'}], ctx);
  assert.equal(planosDe(m.kfs).length, 3);
  assert.deepEqual(planosDe(m.kfs).map((pl) => pl[0].plano), ['plano_general', 'detalle', 'rack_focus']);
});

console.log('Reglas del reel');
caso('el adaptador parte los planos largos, deja un movimiento y centra el sujeto', () => {
  const kfs = [
    {t: 0, centro: [50, 30], zoom: 4, rumbo: 0, inclinacion: 62, curva: 'lineal'},
    {t: 6.99, centro: [52, 29], zoom: 4.4, rumbo: -8, inclinacion: 62, curva: 'lineal'},
    {t: 7, centro: [56, 26], zoom: 6, rumbo: 10, inclinacion: 62, curva: 'lineal', corte: true},
    {t: 12, centro: [56, 26], zoom: 6.3, rumbo: 14, inclinacion: 62, curva: 'lineal'},
  ];
  const p = {ancho: 1080, alto: 1920, duracion: 12, estilo: 'atlas', camara: kfs,
    elementos: [{id: 'a', tipo: 'pin', en: [56.6, 26.4], desde: 7.2}, {id: 't', tipo: 'titulo', desde: 0.3}]};
  const a = adaptarCamaraReel(p, kfs, {duracion: 12});
  const q = {...p, camara: a.camara};
  const pls = planosDe(a.camara);
  assert.equal(pls.length, 3, `${pls.length} planos`);
  assert.ok(pls.every((pl, j) => (pls[j + 1]?.[0].t ?? 12) - pl[0].t <= 6.01), 'planos ≤ 4,5 s (6 el último)');
  for (const pl of pls) assert.ok(medirPlano(pl, W).movimientos.length <= 1);
  assert.deepEqual(avisosReel(q), []);
  const i = pls.findIndex((pl) => pl[0].t >= 7 - 1e-6);
  const fin = pls[i + 1]?.[0].t ?? 12;
  const c = centroDelSujeto(q, pls[i], pls[i][0].t, fin, sujetoDePlano(q, pls[i][0].t, fin));
  assert.ok(Math.abs(c.y - 760) <= 80 && Math.abs(c.x - 540) <= 60, `sujeto en ${Math.round(c.x)}, ${Math.round(c.y)}`);
});
caso('el revisor avisa de lo que incumple §7 (duración, dos movimientos, curva, inclinación, sujeto descentrado)', () => {
  const p = {ancho: 1080, alto: 1920, duracion: 8, estilo: 'atlas', elementos: [{id: 'a', tipo: 'pin', en: [54.6, 30.2], desde: 0.2}],
    camara: [{t: 0, centro: [53, 31], zoom: 5, rumbo: 0, inclinacion: 62, curva: 'lineal'},
      {t: 8, centro: [54, 31], zoom: 5.5, rumbo: 10, inclinacion: 62, curva: 'lineal'}]};
  const a = avisosReel(p).join('\n');
  for (const x of ['dura 8 s', 'curva «lineal»', 'inclinación 62°', 'sujeto']) assert.ok(a.includes(x), x);
  const p2 = {...p, camara: [...p.camara, {t: 9, centro: [53, 31], zoom: 4, rumbo: 0, inclinacion: 55, curva: 'suave', corte: true},
    {t: 12, centro: [54, 31], zoom: 4.3, rumbo: 0, inclinacion: 55, curva: 'suave'}], duracion: 12};
  assert.ok(avisosReel(p2).some((x) => x.includes('2 movimientos')));
});
caso('los 20 reels de la galería cumplen §7 (sin avisos de cámara del reel)', () => {
  const dir = new URL('../public/escenarios/', import.meta.url);
  const etiquetas = JSON.parse(readFileSync(new URL('../public/data/paises-etiquetas.geojson', import.meta.url), 'utf8'));
  const punto = new Map(etiquetas.features.map((f) => [f.properties.iso, f.geometry.coordinates]));
  const malos = [];
  const archivos = readdirSync(dir).filter((f) => f.endsWith('.9x16.json'));
  assert.equal(archivos.length, 20);
  for (const f of archivos) {
    const p = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    // Con la forma de las zonas resaltadas (países de hoy y de época), como el revisor y la galería (regla 12).
    const a = avisosReel(p, {lugarPais: conZonaEpoca((iso) => punto.get(iso))});
    if (a.length) malos.push(`${f}: ${a[0]}`);
  }
  assert.deepEqual(malos, []);
});

caso('regla 12 con países de hoy: China sola arriba con medio cuadro vacío avisa y acercarRegiones la centra', () => {
  const etiquetas = JSON.parse(readFileSync(new URL('../public/data/paises-etiquetas.geojson', import.meta.url), 'utf8'));
  const punto = new Map(etiquetas.features.map((f) => [f.properties.iso, f.geometry.coordinates]));
  const lugar = conZonaEpoca((iso) => punto.get(iso));
  // Plano 1 de china-vs-eeuu 9:16 antes del encargo D (24-10): China arriba, mar y Borneo en la mitad de abajo.
  const p = {ancho: 1080, alto: 1920, duracion: 3, estilo: 'atlas', elementos: [{id: 'c', tipo: 'pais', iso: 'CHN', desde: 0.9}],
    camara: [{t: 0, centro: [120, 24], zoom: 2.8, rumbo: -12.25, inclinacion: 55, curva: 'suave', plano: 'plano_general'},
      {t: 2.99, centro: [120, 24], zoom: 2.979, rumbo: -12.25, inclinacion: 55, curva: 'suave'}]};
  assert.ok(avisosReel(p, {lugarPais: lugar}).some((x) => x.includes('zona de interés')), 'sin aviso de la zona');
  assert.ok(!avisosReel(p, {lugarPais: (iso) => punto.get(iso)}).some((x) => x.includes('zona de interés')), 'con solo el punto ya avisaba');
  assert.equal(acercarRegiones(p, lugar), 1);
  assert.deepEqual(avisosReel(p, {lugarPais: lugar}).filter((x) => x.includes('zona de interés')), []);
});

caso('regla 12 por centroide de área: China arriba con Hainán abajo (mar-china-meridional, plano 1) avisa y se centra', () => {
  const etiquetas = JSON.parse(readFileSync(new URL('../public/data/paises-etiquetas.geojson', import.meta.url), 'utf8'));
  const punto = new Map(etiquetas.features.map((f) => [f.properties.iso, f.geometry.coordinates]));
  const lugar = conZonaEpoca((iso) => punto.get(iso));
  // Encuadre de la galería antes del pulido 9:16: los extremos (China arriba, Hainán abajo) llenaban el cuadro y pasaba.
  const p = {ancho: 1080, alto: 1920, duracion: 3, estilo: 'atlas', elementos: [{id: 'c', tipo: 'pais', iso: 'CHN', desde: 0.8}],
    camara: [{t: 0, centro: [112.56129, 22.19633], zoom: 4.3, rumbo: -12.25, inclinacion: 55, curva: 'suave', plano: 'plano_general'},
      {t: 2.99, centro: [112.56129, 22.19633], zoom: 4.479, rumbo: -12.25, inclinacion: 55, curva: 'suave'}]};
  assert.ok(avisosReel(p, {lugarPais: lugar}).some((x) => x.includes('centroide de área')), 'sin aviso del centroide');
  assert.equal(acercarRegiones(p, lugar), 1);
  assert.deepEqual(avisosReel(p, {lugarPais: lugar}).filter((x) => x.includes('zona de interés')), []);
});

console.log(fallos ? `\n${fallos} prueba(s) fallaron` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
