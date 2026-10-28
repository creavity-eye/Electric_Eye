// Textos legibles (27-10): ningún texto pisa a otro y ninguno está menos de 3 s en pantalla, en una muestra de cada
// plantilla (cadenas, historia/batallas, escenarios, ferrocarriles, plantillas de pedido y del chat, reels de 90 s), en
// español e inglés y en 16:9 y 9:16. Más el caso real que el revisor no veía: el título de la cadena del iPhone en inglés
// 16:9 encima de «TSMC · Taiwan». Uso: node scripts/prueba-textos-legibles.mjs
import {readdirSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {cadenaAProyecto} from '../servidor/cadenas.mjs';
import {ajustarLectura, revisarSolapesTitulo} from '../servidor/legibilidad.mjs';
import {PANTALLA_MIN, revisarLectura, textoDeLectura} from '../servidor/lectura.mjs';

const raiz = resolve(import.meta.dirname, '..');
const {revisarProyecto} = await import('../servidor/mcp.mjs');
let fallos = 0;
const mal = (m) => { fallos++; console.log(`FALLO ${m}`); };
const leer = (f) => JSON.parse(readFileSync(resolve(raiz, f), 'utf8'));
const tabla = leer('public/escenarios/textos-en.json');
/** Versión inglesa aproximada (tabla de textos del vídeo): textos más largos, otra caja. */
const enIngles = (p) => ({...p, opciones: {...p.opciones, idioma: 'en'}, elementos: (p.elementos ?? []).map((e) => {
  const x = {...e};
  for (const k of ['texto', 'subtitulo', 'etiqueta']) if (typeof x[k] === 'string' && tabla[x[k]]) x[k] = tabla[x[k]];
  return x;
})});
/** Las dos reglas: nada se pisa (título sobre rótulo) y nada dura < 3 s en pantalla (salvo la fecha de la esquina). */
const comprobar = (nombre, p) => {
  for (const s of revisarSolapesTitulo(p)) mal(`${nombre}: ${s.mensaje}`);
  for (const x of revisarLectura(p)) if (x.problema === 'corto' && x.tipo !== 'fecha') mal(`${nombre}: ${x.mensaje}`);
  for (const e of p.elementos ?? []) {
    const q = !e.oculto && textoDeLectura(e, p);
    if (!q || q.tipo === 'fecha') continue;
    const d = Math.min(p.duracion ?? 60, e.hasta ?? p.duracion ?? 60) - (e.desde ?? 0);
    if (d < PANTALLA_MIN - 0.05) mal(`${nombre}: «${q.texto}» está ${d.toFixed(2)} s en pantalla (< ${PANTALLA_MIN} s)`);
  }
};

// 1. El caso real: el revisor tiene que verlo (fallo duro «Solape:») y ajustar_lectura, arreglarlo.
const iphone = cadenaAProyecto(leer('public/cadenas/iphone.json'), {formato: '16:9', idioma: 'en'}).proyecto;
const tsmc = iphone.elementos.find((e) => e.tipo === 'pin' && /^TSMC/.test(e.texto ?? ''));
const roto = {...iphone, elementos: iphone.elementos.map((e) => (e === tsmc ? {...e, desde: 0.05, hasta: 3.65} : e))};
if (!revisarProyecto(roto).some((f) => /^Solape: .*THE IPHONE|^Solape: .*iPhone supply chain.*TSMC/i.test(f))) mal('iPhone EN 16:9: el revisor no ve el título encima de «TSMC · Taiwan»');
const arreglado = {...roto, elementos: ajustarLectura(roto).elementos};
if (revisarSolapesTitulo(arreglado).length) mal('iPhone EN 16:9: ajustar_lectura no separa el título del rótulo');
// 2. Cadenas: las tres, en los dos idiomas y formatos, sin ningún aviso del revisor.
for (const f of readdirSync(resolve(raiz, 'public/cadenas')).filter((x) => x.endsWith('.json') && x !== 'indice.json')) {
  for (const formato of ['16:9', '9:16']) for (const idioma of ['es', 'en']) {
    const p = cadenaAProyecto(leer(`public/cadenas/${f}`), {formato, idioma}).proyecto;
    if (!p) continue;
    const n = `cadena ${f} ${formato} ${idioma}`;
    comprobar(n, p);
    for (const x of revisarProyecto(p)) mal(`${n}: ${x}`);
  }
}
// 3. Galería (escenarios, historia, ferrocarriles), plantillas de pedido (batallas incluidas) y reels de 90 s: en
// español tal cual y en inglés con la tabla de textos del vídeo.
for (const d of ['public/escenarios', 'scripts/plantillas/proyectos', 'scripts/reel-maestro/proyectos']) {
  for (const f of readdirSync(resolve(raiz, d)).filter((x) => /\.(16x9|9x16)\.json$/.test(x))) {
    const p = leer(`${d}/${f}`);
    comprobar(`${d}/${f} es`, p);
    for (const s of revisarSolapesTitulo(enIngles(p))) mal(`${d}/${f} en: ${s.mensaje}`);
  }
}
console.log(fallos ? `${fallos} fallos` : 'textos legibles: sin solapes y todos ≥ 3 s en pantalla');
process.exit(fallos ? 1 : 0);
