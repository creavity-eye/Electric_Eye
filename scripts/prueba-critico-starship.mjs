// Crítico del 11-11 («Starship desde Necoclí», reel renderizado en el PC del usuario). Sin navegador, en segundos:
//  1) Lanzadera a la escala del vehículo: la torre y la mesa usan el MISMO factor que la pila (src/mision-starship.ts:
//     kfp con legPad) y el propulsor bajando usa el de la torre; si alguien vuelve a dejar la torre a escala real junto a
//     una pila agrandada, falla.
//  2) El Super Heavy no «vuelve a la nada»: entre la captura y la subida al espacio caben ≥ 4 s (MARGEN_CAPTURA en TS y
//     en servidor/regreso-propulsor.mjs) y el plano de la captura que inserta asegurarCaptura dura ≥ 3,5 s.
//  3) Descenso final vertical sobre la mesa: desvío 0 en los últimos instantes (distancia propulsor–torre al tocar < 20 m).
//  4) Lanzamientos sin plano de ciudad automático (suelo beige plano y nombres de calle sobre la plataforma).
//  5) Zonas seguras (src/reel.ts): un titular que pide sitio donde está el HUD de la vista espacial se aparta sin solaparse
//     y dentro del área segura; si no cabe, no se pinta.
//  6) Hitos (MAX-Q…) con vida limitada y apagados con cámara de seguimiento.
//  7) Agua viva con prueba de profundidad (no se pinta encima del relieve) y sin rejilla repetida (ruido no periódico).
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-critico-starship.mjs
import {readFileSync} from 'node:fs';
import {MARGEN_CAPTURA as MARGEN_MJS, planMision as planMjs, regresosDe} from '../servidor/regreso-propulsor.mjs';
import {colocarEnZonaSegura, reservarZona, solapan, areaSegura, zonasFotograma} from '../src/reel.ts';
import {asegurarCaptura} from '../src/captura-siempre.ts';

let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
const fuente = (r) => readFileSync(new URL(`../${r}`, import.meta.url), 'utf8');
const mision = fuente('src/mision-starship.ts');

// 1) Escala de la lanzadera
if (!/const kfp = enCaptura \? 1 : Math\.max\(k \* fpPad, legPad\)/.test(mision)) mal('la torre/mesa no usa el factor legible de la pila (legPad)');
if (!/kBc = enCaptura \|\| T > 300 \? kfp : kB/.test(mision)) mal('el propulsor bajando no usa la escala de la torre');
if (/torre\.scale\.setScalar\((?!kfp)/.test(mision)) mal('la torre se escala con otro factor que kfp');

// 2) Margen captura → espacio
const MARGEN_TS = Number(/export const MARGEN_CAPTURA = ([\d.]+)/.exec(mision)?.[1]);
if (!(MARGEN_TS >= 7.5) || MARGEN_TS !== MARGEN_MJS) mal(`MARGEN_CAPTURA TS ${MARGEN_TS} / mjs ${MARGEN_MJS}`);
for (const fases of [undefined, ['despegue', 'maxq', 'separacion', 'regreso', 'orbita'], ['despegue', 'separacion', {fase: 'regreso', en: 33}, 'orbita']]) {
  const pl = planMjs(fases);
  if (pl.en.orbita - pl.en.regreso < MARGEN_MJS - 1e-9) mal(`fases ${JSON.stringify(fases)}: órbita ${pl.en.orbita} − captura ${pl.en.regreso} < ${MARGEN_MJS}`);
}
const proy = JSON.parse(fuente('scripts/cine-graficos/proyectos/necocli-iss.16x9.json'));
for (const e of proy.elementos) if (e.tipo === 'ataque') e.orbita = e.orbita ?? {objetivo: 'iss'};
const [r] = regresosDe(proy);
if (!r) mal('necocli-iss sin regreso');
else {
  if (r.espacio - r.captura < 4) mal(`la vista espacial entra ${(r.espacio - r.captura).toFixed(2)} s tras la captura (< 4 s)`);
  const p = structuredClone(proy);
  p.camara = p.camara.map((k) => ({...k, zoom: Math.min(k.zoom, 12.3)}));
  asegurarCaptura(p, false);
  const tomas = p.camara.filter((k) => k.t >= r.captura - 1.5 && k.t <= r.captura + 3 && k.zoom >= 16.8);
  const dur = tomas.length ? Math.max(...tomas.map((k) => k.t)) - Math.min(...tomas.map((k) => k.t)) : 0;
  if (dur < 3.5) mal(`plano de la captura de ${dur.toFixed(2)} s (< 3,5 s)`);
}

// 3) Descenso vertical: desvío 0 al final
const drT = /const REG_T = \[([^\]]+)\]/.exec(mision)[1].split(',').map(Number);
const drV = /const REG_DR_TORRE = curva\(REG_T, \[([^\]]+)\]\)/.exec(mision)[1].split(',').map(Number);
const altV = /const REG_ALT = curva\(REG_T, \[([^\]]+)\]\)/.exec(mision)[1].split(',').map(Number);
drT.forEach((t, i) => { if (altV[i] <= 1.2 && drV[i] * 1000 >= 20) mal(`a ${altV[i]} km de altura el propulsor está a ${drV[i] * 1000} m de la torre (≥ 20 m)`); });

// 4) Sin plano de ciudad automático en lanzamientos
const pr = fuente('src/proyecto.ts');
if (!/ciudad: p\.opciones\.ciudad \?\? \(!epoca && !lanzamiento\)/.test(pr)) mal('los lanzamientos siguen con plano de ciudad automático');

// 5) Zonas seguras (caso de la captura 35 del usuario, 1920×1080 → 1584 de ancho en el vídeo; aquí 1920×1080)
const W = 1920, H = 1080;
zonasFotograma.length = 0;
reservarZona('hud-espacio', [72, 64, 520, 300], 2);
reservarZona('hud-concepto', [1450, 64, 1848, 104], 2);
const titulo = colocarEnZonaSegura('titulo', [270, 86, 1650, 230], W, H);
if (!titulo) mal('el titular no encuentra sitio');
else {
  for (const z of zonasFotograma) if (z.capa !== 'titulo' && solapan(titulo, z.caja)) mal(`el titular pisa ${z.capa}`);
  const A = areaSegura(W, H);
  if (titulo[1] < A[1] || titulo[3] > A[3]) mal('el titular sale del área segura');
}
zonasFotograma.length = 0;
const libre = colocarEnZonaSegura('titulo', [270, 86, 1650, 230], W, H);
if (!libre || libre[1] !== 86) mal('sin reservas el titular no debe moverse');
zonasFotograma.length = 0;
reservarZona('hud', [0, 0, W, H], 2);
if (colocarEnZonaSegura('titulo', [270, 86, 1650, 230], W, H) !== null) mal('sin sitio el titular debe ocultarse');
const ov = fuente('src/overlay.ts');
if ((ov.match(/colocarEnZonaSegura\(/g) ?? []).length < 3) mal('los títulos (normal, paso, reel) no piden zona segura');
if (!/reservarZona\('hud-espacio'/.test(fuente('src/vista-espacial.ts'))) mal('el HUD espacial no reserva su zona');

// 6) Hitos
if (!/\(1 - suave\(6, 7, s - sH\)\) \* \(PANTALLA\.seguir \? 0 : 1\)/.test(mision)) mal('los hitos no caducan o salen con cámara de seguimiento');

// 7) Agua
const agua = fuente('src/agua-viva.ts');
if (!/gl\.enable\(gl\.DEPTH_TEST\)/.test(agua) || /gl\.disable\(gl\.DEPTH_TEST\)/.test(agua)) mal('el agua se pinta sin prueba de profundidad (lámina sobre la costa)');
if (!/float fbm\(/.test(agua) || !/GIRO \* uv/.test(agua)) mal('el agua repite su rejilla (sin ruido no periódico ni giro)');

// 8) Estación con paneles PBR (células) y manta térmica con textura, no azules planos
const ve = fuente('src/vista-espacial.ts');
if (!/const texturasPanel = /.test(ve) || !/map: tp\?\.map/.test(ve) || !/roughnessMap: tp\?\.rough/.test(ve)) mal('paneles solares de la estación sin textura de células');
if (!/map: tm,/.test(ve)) mal('manta térmica de la estación sin textura');

// 9) Captura en primer plano en TODO render (Renderizador de src/exportar.ts) y propulsor ≥ 18 % del alto en el plano
if (!/asegurarCaptura\(q\)/.test(fuente('src/exportar.ts'))) mal('el render (vídeo/fotogramas/PC) no asegura el plano de la captura');
{
  const p2 = structuredClone(proy);
  asegurarCaptura(p2, false);
  const [r2] = regresosDe(p2);
  const k = p2.camara.filter((x) => x.t <= r2.captura + 0.4).at(-1);
  const mpp = (40075016.7 * Math.cos(r2.e.origen[1] * Math.PI / 180)) / (512 * 2 ** k.zoom);
  const frac = 71 / mpp / 540;
  if (frac < 0.18) mal(`en la captura el Super Heavy mide ${Math.round(frac * 100)} % del alto (< 18 %)`);
}
// 10) Lanzamientos con foto real (Hiperreal) y desenfoque sutil; receta con la captura de cerca; sin trama urbana rosa
if (!/ctx\.p\.estilo = 'hiperreal'/.test(fuente('servidor/mcp.mjs'))) mal('un lanzamiento no pasa a Hiperreal por defecto');
if (!/zoom ≥ 17/.test(fuente('public/plantillas-chat.json'))) mal('la receta carga-estacion sigue con la captura a z12,3');
for (const f of ['16x9', '9x16']) {
  const q = JSON.parse(fuente(`scripts/cine-graficos/proyectos/necocli-iss.${f}.json`));
  if (q.estilo !== 'hiperreal' || q.opciones.desenfoque > 0.2) mal(`necocli-iss ${f}: estilo ${q.estilo}, desenfoque ${q.opciones.desenfoque}`);
}
if (/gx % 5 === 0 \|\| gy % 5 === 0/.test(fuente('servidor/cobertura-teselas.mjs'))) mal('cobertura con trama urbana cuadriculada');
if (!/const opTraza = /.test(mision)) mal('la traza de la nave no se apaga en el regreso del propulsor');

// 11) La lanzadera se ve desde t = 0 (antes del encendido)
if (!/e\.modo === 'lanzamiento' && t <= e\.desde\) op = 1/.test(fuente('src/capas.ts'))) mal('la lanzadera no está en escena antes del encendido (t = 0)');

if (fallos) { console.error(`prueba-critico-starship: ${fallos} fallo(s)`); process.exit(1); }
console.log('prueba-critico-starship: BIEN');
