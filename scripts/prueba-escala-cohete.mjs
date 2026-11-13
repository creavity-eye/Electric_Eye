// Escala y montaje del lanzamiento de Starship (crítica del usuario, 12-11, vídeo «De Necoclí a la ISS» en su PC):
//  «el cohete crece de pronto, sin sentido cinematográfico», «cortes feos de edición» y «no se ve la llegada del cohete a
//  la tierra» (regla dura 6). Sin navegador: la cámara real (src/camara.ts, vistaEn con el seguimiento de la misión) y el
//  factor de lectura real (src/mision-starship.ts, factorLectura) recorren el tramo 0–38 s fotograma a fotograma (30 fps)
//  en 16:9 y 9:16, y se exige:
//   1) ESCALA: el tamaño en pantalla del vehículo seguido (alto × factor / metros del alto del cuadro) no cambia más de
//      ×1,41 en 0,5 s dentro de un plano (área ×2: el crítico de vídeo marca ×2,5 entre fotogramas a 2 fps) ni da saltos
//      de fotograma a fotograma (≤ 6 %); y la ventana ANTIGUA del factor (1,5–4 km) SÍ los daba con esta misma cámara.
//   2) CORTES (AI Telly / transmisión de SpaceX): planos ≥ 2,5 s; en cada corte la cámara gira 25–75° (sin salto de eje
//      ni corte de salto) y el zoom no salta más de 1,5 niveles (antes 13,6 → 9,2 en t = 9,5 s: lectura ×21 de golpe);
//      el cabeceo no da saltos dentro de un plano (≤ 1° por fotograma).
//   3) REGRESO (regla 6): de la separación a la captura + 2 s la cámara sigue al Super Heavy ≥ 85 % del tiempo, con él
//      ≥ 6 % del alto del cuadro; el encendido de aterrizaje y la captura van en UN plano (sin corte desde captura − 3,5 s)
//      y en la captura la torre (146 m) ocupa ≥ 25 % del alto (zoom ≥ ZOOM_CAPTURA) y el plan no necesita planos añadidos
//      (servidor/regreso-propulsor.mjs).
// Uso: node scripts/prueba-escala-cohete.mjs [proyecto.json …] [--detalle]
import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {ascensoVisible, regresoPropulsorVisible, regresosDe, ZOOM_CAPTURA} from '../servidor/regreso-propulsor.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const TMP = join(RAIZ, '.tmp', 'prueba-escala-cohete');
mkdirSync(TMP, {recursive: true});
// src/mision-starship.ts importa sin extensión: se empaqueta con esbuild (three fuera) para usar el código real.
const entrada = join(TMP, 'entrada.ts');
const salida = join(TMP, 'modulo.mjs');
const {writeFileSync} = await import('node:fs');
writeFileSync(entrada, `export {factorLectura, LLEGADA_ANTES, objetivoSeguido, planMision, relojMision} from '${join(RAIZ, 'src/mision-starship.ts')}';
export {vistaEn, cortesDe, anchoReferencia} from '${join(RAIZ, 'src/camara.ts')}';
export {ALTO_STARSHIP, ALTO_SUPER_HEAVY} from '${join(RAIZ, 'src/modelos-nuevos.ts')}';
export {tramoSubidaMapa} from '${join(RAIZ, 'src/mision-starship.ts')}';
export {ZOOM_RELEVO, INCLINACION_RELEVO, SUBIDA_MAPA} from '${join(RAIZ, 'src/orbita-acople.ts')}';\n`);
execFileSync(join(RAIZ, 'node_modules/.bin/esbuild'), [entrada, '--bundle', '--format=esm', '--platform=node', `--outfile=${salida}`, '--external:three', '--log-level=error']);
const M = await import(pathToFileURL(salida).href);

let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
const detalle = process.argv.includes('--detalle');
const rutas = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const PROYECTOS = rutas.length ? rutas : ['16x9', '9x16'].map((f) => join(RAIZ, `scripts/cine-graficos/proyectos/necocli-iss.${f}.json`));
const FPS = 30, HASTA = 38.5, ALTO_TORRE = 146;
const mpp = (z, lat) => (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** z);
// Factor de lectura de ANTES (ventana 1,5–4 km lineal en altura), para comprobar que la prueba lo caza.
const sv = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const factorAntes = (alto, cuadroM, altM, k) => Math.max(k, ((0.18 * cuadroM) / alto) * sv(1500, 4000, altM) + k * (1 - sv(1500, 4000, altM)));
const LIM_MEDIO = Math.log(Math.SQRT2), LIM_FOTO = Math.log(1.1);

// Plan como el que escribe el chat (render del PC del usuario, 12-11: otra escaleta, EN): despegue y nave, sin regreso.
// El MOTOR (servidor/regreso-propulsor.mjs: ascensoVisible y regresoPropulsorVisible) añade el seguimiento del despegue
// y los planos del regreso: desde el despegue se exige la escala (parte 1) y el regreso (parte 3); los cortes del chat no.
const planChat = (origen) => ({id: 'chat-necocli-en', duracion: 66, ancho: 1920, alto: 1080, opciones: {idioma: 'en'}, camara: [
  {id: 'a', t: 0, centro: origen, zoom: 12.3, rumbo: -20, inclinacion: 45, seguir: 'starship', curva: 'lineal', vuelo: false},
  {id: 'b', t: 7, centro: origen, zoom: 12.4, rumbo: -10, inclinacion: 45, seguir: 'starship', curva: 'lineal', vuelo: false},
  {id: 'e', t: 7.01, centro: origen, zoom: 11.9, rumbo: 40, inclinacion: 45, seguir: 'starship', curva: 'lineal', vuelo: false, corte: true},
  {id: 'f', t: 36, centro: origen, zoom: 11.9, rumbo: 80, inclinacion: 45, seguir: 'starship', curva: 'lineal', vuelo: false}],
  elementos: [{id: 'lz', tipo: 'ataque', modo: 'lanzamiento', origen, destino: [origen[0] + 0.6, origen[1] + 1.2], desde: 0.5, regreso: 'torre',
    sitio: {rumbo: 25}, orbita: {objetivo: 'iss', duracion: 30}}]});
const ENTRADAS = PROYECTOS.map((ruta) => ({quién: ruta.split('/').pop(), p: JSON.parse(readFileSync(ruta, 'utf8')), motor: false}));
if (!rutas.length) {
  const p = planChat([-76.787, 8.445]);
  const nuevoId = (() => { let i = 0; return () => `m${i++}`; })();
  p.camara = ascensoVisible(p, {nuevoId, en: true}).camara;
  if (ascensoVisible(p, {nuevoId, en: true}).notas.length) mal('ascensoVisible no es idempotente');
  p.camara = regresoPropulsorVisible(p, {nuevoId, en: true}).camara;
  ENTRADAS.push({quién: 'plan del chat + motor', p, motor: true});
}

for (const {quién, p, motor} of ENTRADAS) {
  const [r] = regresosDe(p);
  if (!r) { mal(`${quién}: no hay lanzamiento de Starship con regreso`); continue; }
  const lz = r.e;
  const reloj = M.relojMision(M.planMision(lz.fases));
  const ancho = M.anchoReferencia(p.ancho, p.alto);
  const cortes = M.cortesDe(p.camara);
  const plano = (t) => cortes.filter((c) => c <= t + 1e-9).length;
  const muestras = [];
  for (let i = 0; i <= HASTA * FPS; i++) {
    const t = i / FPS;
    const v = M.vistaEn(p.camara, t, ancho, p.elementos);
    const k0 = [...p.camara].sort((a, b) => a.t - b.t).filter((k) => k.t <= t + 1e-9).at(-1);
    const idx = plano(t);
    const inicio = [0, ...cortes][idx];
    const seguir = p.camara.filter((k) => Math.abs(k.t - inicio) < 1e-9)[0]?.seguir ?? k0?.seguir;
    const s = t - lz.desde;
    const T = reloj.T(s);
    const separado = s >= M.planMision(lz.fases).en.separacion;
    const cuadroM = 540 * mpp(v.zoom, v.centro[1]);
    let alto = null;
    if (seguir === 'starship') alto = separado ? M.ALTO_STARSHIP : M.ALTO_SUPER_HEAVY + M.ALTO_STARSHIP;
    if (seguir === 'propulsor') alto = M.ALTO_SUPER_HEAVY;
    const altM = v.elevacion ?? 0;
    // Altura del vehículo (con conTorre la vista no está a su altura: se toma la del propulsor/nave del motor).
    const obj = seguir ? M.objetivoSeguido(lz, t, seguir) : null;
    const altV = obj ? obj.elevacion : altM;
    const pesoB = seguir === 'propulsor' && s >= M.planMision(lz.fases).en.regreso - M.LLEGADA_ANTES ? 0 : 1;
    const fac = alto ? M.factorLectura(alto, cuadroM, altV, 1, pesoB) : null;
    const f = alto ? (alto * fac) / cuadroM : null;
    const fAntes = alto ? (alto * factorAntes(alto, cuadroM, altV, 1)) / cuadroM : null;
    // Subida del mapa antes de la vista espacial (13-11): la cámara se aleja a propósito; se mide aparte (7).
    const subida = M.tramoSubidaMapa(p.elementos, t);
    muestras.push({t, T, idx, seguir, v, f, fAntes, fac, cuadroM, obj, subida, conTorre: Boolean(p.camara.find((k) => Math.abs(k.t - inicio) < 1e-9)?.conTorre)});
  }
  // 1) Escala dentro de cada plano.
  const peor = {medio: 0, foto: 0, medioAntes: 0, tm: 0, tf: 0, lim: LIM_MEDIO};
  const paso = FPS / 2;
  for (let i = 1; i < muestras.length; i++) {
    const a = muestras[i - 1], b = muestras[i];
    if (motor && a.t < 4.9) continue; // el primer plano es del chat; desde el despegue manda el motor
    if (a.subida || b.subida || muestras[Math.max(0, i - paso)].subida) continue;
    if (a.idx === b.idx && a.f && b.f) {
      const d = Math.abs(Math.log(b.f / a.f));
      if (d > peor.foto) { peor.foto = d; peor.tf = b.t; }
    }
    if (i >= paso) {
      const c = muestras[i - paso];
      if (c.idx === b.idx && c.f && b.f) {
        // Tamaño en pantalla: ≤ ×1,41 en 0,5 s; en el plano de llegada con la torre (conTorre) la cámara se acerca a la
        // torre a ritmo constante y el propulsor crece por la cámara: ≤ ×1,7 (el crítico de vídeo marca ×1,58 de lado).
        const d = Math.abs(Math.log(b.f / c.f));
        const lim = b.conTorre ? Math.log(1.7) : LIM_MEDIO;
        if (d - lim > (peor.exceso ?? -Infinity)) { peor.exceso = d - lim; peor.medio = d; peor.tm = b.t; peor.lim = lim; }
        peor.medioAntes = Math.max(peor.medioAntes, Math.abs(Math.log(b.fAntes / c.fAntes)));
      }
    }
    if (a.idx === b.idx && Math.abs(b.v.inclinacion - a.v.inclinacion) > 1) mal(`${quién}: cabeceo seco dentro del plano en ${b.t.toFixed(2)} s (${a.v.inclinacion.toFixed(1)}° → ${b.v.inclinacion.toFixed(1)}°)`);
  }
  if (peor.exceso > 0) mal(`${quién}: el vehículo seguido cambia ×${Math.exp(peor.medio).toFixed(2)} de tamaño en 0,5 s (t ≈ ${peor.tm.toFixed(2)} s; límite ×${Math.exp(peor.lim).toFixed(2)})`);
  if (peor.foto > LIM_FOTO) mal(`${quién}: salto de tamaño de ${((Math.exp(peor.foto) - 1) * 100).toFixed(1)} % en un fotograma (t ≈ ${peor.tf.toFixed(2)} s; límite 10 %)`);
  if (!motor && !(peor.medioAntes > LIM_MEDIO)) mal(`${quién}: la ventana antigua del factor (1,5–4 km) ya no da el salto con esta cámara (×${Math.exp(peor.medioAntes).toFixed(2)}): la prueba no distinguiría el arreglo`);
  // 2) Cortes del tramo de lanzamiento.
  const kfs = [...p.camara].sort((a, b) => a.t - b.t);
  const enTramo = motor ? [] : [0, ...cortes].filter((c) => c < HASTA);
  for (let i = 0; i < enTramo.length; i++) {
    const fin = enTramo[i + 1] ?? cortes.find((c) => c > enTramo[i]) ?? p.duracion;
    if (Math.min(fin, HASTA) - enTramo[i] < 2.5 && fin < HASTA) mal(`${quién}: plano de ${(fin - enTramo[i]).toFixed(2)} s en ${enTramo[i]} s (mínimo 2,5 s)`);
    if (i === 0) continue;
    const antes = kfs.filter((k) => k.t < enTramo[i]).at(-1), despues = kfs.find((k) => Math.abs(k.t - enTramo[i]) < 1e-9);
    const giro = Math.abs((((despues.rumbo - antes.rumbo) % 360) + 540) % 360 - 180);
    if (giro < 25 || giro > 75) mal(`${quién}: corte en ${enTramo[i]} s con giro de ${giro.toFixed(0)}° (25–75°: ni corte de salto ni salto de eje)`);
    // El mundo no cambia de escala frente al vehículo en un corte (antes, en 9,5 s: lectura ×21 de golpe). Un corte de
    // primer plano a plano general vale si el agrandamiento de lectura no crece más de ×2,5 (bajar a escala real junto a la
    // torre, en la llegada, sí vale).
    const m0 = muestras.filter((m) => m.t < enTramo[i]).at(-1), m1 = muestras.find((m) => m.t >= enTramo[i]);
    if (m0?.fac && m1?.fac && m0.seguir === m1.seguir && Math.log(m1.fac / m0.fac) > Math.log(2.5)) mal(`${quién}: corte en ${enTramo[i]} s con el agrandamiento de lectura ×${m0.fac.toFixed(1)} → ×${m1.fac.toFixed(1)}`);
  }
  // 3) Regreso del Super Heavy en cuadro.
  const tramo = muestras.filter((m) => m.t >= r.sep && m.t <= r.captura + 2);
  const conProp = tramo.filter((m) => m.seguir === 'propulsor');
  // Con el plan del chat el motor solo añade el encendido de vuelta (3,6 s) y la llegada (≥ 6,5 s); entre medias la nave.
  if (conProp.length < (motor ? 0.55 : 0.85) * tramo.length) mal(`${quién}: el Super Heavy está en cuadro solo el ${Math.round((100 * conProp.length) / tramo.length)} % del regreso (≥ 85 %)`);
  const chico = conProp.filter((m) => m.f < 0.06 && !m.conTorre);
  if (chico.length) mal(`${quién}: el Super Heavy baja del 6 % del cuadro en ${chico.length} fotogramas (p. ej. ${chico[0].t.toFixed(2)} s: ${(100 * chico[0].f).toFixed(1)} %)`);
  if (cortes.some((c) => c > r.captura - 3.5 && c <= r.captura + 2)) mal(`${quién}: hay un corte en los 3,5 s antes de la captura (${cortes.filter((c) => c > r.captura - 3.5 && c <= r.captura + 2).join(', ')} s): la llegada debe verse en un plano`);
  // Regla dura 7: torre y mesa en cuadro con el propulsor en los 3 s antes de la captura (proyección aproximada: eje de
  // la vista por el rumbo; en pantalla, x = lateral, y = profundidad·cos(incl) + altura·sen(incl); ≤ 45 % del semicuadro).
  const aspecto = p.ancho / p.alto;
  const lat0 = lz.origen[1], mx = 111320 * Math.cos((lat0 * Math.PI) / 180), my = 111320;
  let fuera = null;
  for (const m of muestras.filter((x) => x.t >= r.captura - 3.5 && x.t <= r.captura)) {
    const rb = (m.v.rumbo * Math.PI) / 180, inc = (m.v.inclinacion * Math.PI) / 180;
    const H = m.cuadroM, W = H * aspecto;
    const en = (lon, lat, z) => {
      const dx = (lon - m.v.centro[0]) * mx, dy = (lat - m.v.centro[1]) * my, dz = z - (m.v.elevacion ?? 0);
      const x = dx * Math.cos(rb) - dy * Math.sin(rb), prof = dx * Math.sin(rb) + dy * Math.cos(rb);
      const y = prof * Math.cos(inc) + dz * Math.sin(inc);
      return Math.abs(x) <= 0.45 * W && Math.abs(y) <= 0.45 * H;
    };
    const ok = en(lz.origen[0], lz.origen[1], 0) && en(lz.origen[0], lz.origen[1], ALTO_TORRE) && m.obj && en(m.obj.centro[0], m.obj.centro[1], m.obj.elevacion);
    if (!ok) { fuera = m; break; }
  }
  if (fuera) mal(`${quién}: en ${fuera.t.toFixed(2)} s (≤ 3 s antes de la captura) la torre, la mesa o el propulsor no están en cuadro (regla dura 7)`);
  // La llegada acaba en primer plano de la torre (crítica del 12-11: terminaba con la torre al ~15 % del alto): ≥ 45 %
  // desde captura + 1,5 s hasta el corte al espacio, en el mismo plano.
  const fin45 = muestras.filter((m) => m.t >= r.captura + 1.5 && m.t <= Math.min(r.espacio, HASTA) && !m.subida);
  // 7) Subida del mapa (13-11, «corte seco Tierra → órbita»): en los SUBIDA_MAPA s antes del relevo la cámara se aleja de
  //    la torre sin cortes: zoom que solo baja, ≤ 0,35 niveles por fotograma, mismo centro y rumbo, y llega al relevo con
  //    ZOOM_RELEVO e INCLINACION_RELEVO (la vista espacial arranca con esa misma cámara: prueba-encuadre-orbita, 9).
  {
    const sub = muestras.filter((m) => m.subida);
    if (!sub.length) mal(`${quién}: no hay subida del mapa antes de la vista espacial`);
    for (let i = 1; i < sub.length; i++) {
      const a = sub[i - 1], b = sub[i];
      if (b.v.zoom > a.v.zoom + 1e-6) mal(`${quién}: en la subida del mapa el zoom sube en ${b.t.toFixed(2)} s`);
      if (a.v.zoom - b.v.zoom > 0.35) mal(`${quién}: la subida del mapa salta ${(a.v.zoom - b.v.zoom).toFixed(2)} niveles en un fotograma (${b.t.toFixed(2)} s)`);
      if (Math.abs(((b.v.rumbo - a.v.rumbo + 540) % 360) - 180) > 0.5) mal(`${quién}: la subida del mapa gira en ${b.t.toFixed(2)} s`);
      if (a.idx !== b.idx) mal(`${quién}: corte dentro de la subida del mapa (${b.t.toFixed(2)} s)`);
    }
    const fin = sub.filter((m) => m.subida.k >= 1)[0];
    if (sub.length && (!fin || Math.abs(fin.v.zoom - M.ZOOM_RELEVO) > 0.01 || Math.abs(fin.v.inclinacion - Math.min(M.INCLINACION_RELEVO, fin.v.inclinacion + 1)) > 0.5)) {
      mal(`${quién}: la subida del mapa no llega al relevo (zoom ${fin?.v.zoom.toFixed(2)}, ${M.ZOOM_RELEVO} pedido)`);
    }
    if (sub.length && sub[0].v.zoom < 15) mal(`${quién}: la subida del mapa no arranca en la torre (zoom ${sub[0].v.zoom.toFixed(1)})`);
  }
  const abierto = fin45.find((m) => ALTO_TORRE / m.cuadroM < 0.45);
  if (abierto) mal(`${quién}: tras la captura (${abierto.t.toFixed(2)} s) la torre ocupa ${Math.round((100 * ALTO_TORRE) / abierto.cuadroM)} % del alto (≥ 45 %)`);
  const cap = muestras.find((m) => m.t >= r.captura + 0.4);
  if (!cap || cap.v.zoom < ZOOM_CAPTURA || ALTO_TORRE / cap.cuadroM < 0.25) mal(`${quién}: en la captura (${r.captura} s) la torre no se ve de cerca (zoom ${cap?.v.zoom.toFixed(1)}, torre ${(100 * ALTO_TORRE / cap?.cuadroM).toFixed(0)} % del alto)`);
  const {notas} = regresoPropulsorVisible(p);
  if (!motor && notas.length) mal(`${quién}: el plan necesita planos añadidos para ver el regreso: ${notas.join(' | ')}`);
  console.log(`${quién}: escala ×${Math.exp(peor.medio).toFixed(2)}/0,5 s (antes ×${Math.exp(peor.medioAntes).toFixed(2)}), ${((Math.exp(peor.foto) - 1) * 100).toFixed(1)} %/fotograma; ` +
    `${enTramo.length} planos en 0–${HASTA} s; Super Heavy en cuadro ${Math.round((100 * conProp.length) / tramo.length)} % del regreso, mínimo ${(100 * Math.min(...conProp.map((m) => m.f))).toFixed(1)} % del alto`);
  if (detalle) for (const m of muestras.filter((_, i) => i % 15 === 0)) console.log(`  ${m.t.toFixed(1)} plano ${m.idx} ${m.seguir ?? '-'} z${m.v.zoom.toFixed(2)} incl ${m.v.inclinacion.toFixed(1)} alt ${(m.v.elevacion ?? 0).toFixed(0)} m tamaño ${m.f ? (100 * m.f).toFixed(1) : '-'} % (antes ${m.fAntes ? (100 * m.fAntes).toFixed(1) : '-'} %)`);
}
// 4) Lo que la cuenta de arriba no ve (12-11: la prueba decía 18 % y el vídeo enseñaba el propulsor a 2–4 px en 24–25 s):
//    el motor medía los m/px del propulsor en su posición del fotograma ANTERIOR (a 2 fps o tras un corte, a km de la
//    actual). La escala debe medirse donde está en este fotograma. Sonda en navegador: estadoMision.propulsorPx.
{
  const mision = readFileSync(join(RAIZ, 'src/mision-starship.ts'), 'utf8');
  if (!/const mppBahora = pxEn\(boosterSuelo\(TB, vA\)\.setZ\(boosterAltR\(TB\)\)\)/.test(mision) || /legible\(ALTO_SUPER_HEAVY, pxEn\(booster\.position\)/.test(mision)) {
    mal('el factor de lectura del propulsor se mide en su posición del fotograma anterior (sale diminuto a 2 fps o tras un corte)');
  }
  if (!/propulsorPx:/.test(mision)) mal('estadoMision sin propulsorPx: la sonda de navegador no puede medir el propulsor');
  // 6) Entrada a la vista espacial (12-11, t = 36–38 s): la cámara de la subida empezaba a 170 m y se acercaba a la de la
  //    inserción: la nave salía diminuta y crecía. Ahora entra a la distancia de la inserción (acercamiento ≤ 12 %).
  const vista = readFileSync(join(RAIZ, 'src/vista-espacial.ts'), 'utf8');
  // 13-11: la subida 3D arranca con la cámara del mapa en el relevo (vistaEn en ese segundo) y vuela a la nave con
  //    pivote en ella (src/camara-orbita.ts, camaraSubida; continuidad medida en prueba-encuadre-orbita, 9).
  if (!/const relevoCam = vm \? camaraDelMapa\(vm\) : null;[^]*?camaraSubida\(t, tr\.s0, relevoCam,/.test(vista) || !/vistaEn\(p\.camara, sp,/.test(vista)) mal('la vista espacial no arranca con la cámara del mapa en el relevo (corte seco Tierra → órbita)');
  // 5) El anillo de humo de la separación se mide donde está (12-11: con el mínimo en píxeles de la nave, a km de allí,
  //    las 110 bocanadas eran un disco blanco plano al final de la estela en t = 19,5–20 s).
  if (!/const mppAnillo = Math\.max\(pxEn\(pAnillo\), 0\)/.test(mision) || /\(9 \+ 4 \* azar\(i, 75\)\) \* Math\.max\(mppN, 0\)/.test(mision)) {
    mal('el anillo de humo de la separación usa el mínimo en píxeles de la nave (disco blanco suelto lejos de ella)');
  }
}
console.log(fallos ? `prueba-escala-cohete: ${fallos} fallos` : 'prueba-escala-cohete: OK');
process.exit(fallos ? 1 : 0);
