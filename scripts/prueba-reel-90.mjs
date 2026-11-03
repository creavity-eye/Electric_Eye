// Prueba de la plantilla de reel de 90 s (9:16) con guiones reales: monta el plan como scripts/reel-maestro/reels.mjs
// (plantilla → cámara de cine → vida por guion → lectura) y comprueba con el revisor del conector (revisarProyecto) que
// no queda ningún fallo de estos tipos (docs/APRENDIZAJES.md, reglas 25 y 26):
//   - rótulo con el punto fuera del cuadro o en la franja desenfocada (lo que pasaba al alargarlo para que se leyera y
//     cruzar al plano siguiente: «Kinmen» y «Matsu» en el reel de Taiwán, QA 03-11);
//   - plano que no estrena nada (sin protagonista).
// Guiones: Taiwán, Irán y Ucrania (scripts/reel-maestro/guiones.mjs), Taiwán en inglés y un Taiwán «compacto» con menos
// pasos que planos (cada paso cubre varios planos: la plantilla tiene que repartir los estrenos o montar menos planos).
// Sin navegador ni render. Uso: node scripts/prueba-reel-90.mjs
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {GUIONES} from './reel-maestro/guiones.mjs';
import {montarReel} from './reel-maestro/reels.mjs';
import {plantillaReel} from '../servidor/plantilla-reel.mjs';
import {traducirMensaje} from '../servidor/mensajes-en.mjs';
import {textosEnEspanol} from '../servidor/textos-en.mjs';

// Taiwán en inglés: los mismos pasos con los textos traducidos (nombres del mapa en inglés).
const EN = {
  '¿Puede China cercar Taiwán?': 'Can China encircle Taiwan?', '≈ 23 millones de habitantes': '≈ 23 million people',
  '≈ 133 km de estrecho': '≈ 133 km of strait', '≈ 92 % de chips punteros': '≈ 92 % of cutting-edge chips',
  'Maniobras (esquema)': 'Drills (sketch)', 'Cierre del norte': 'Northern closure', 'Cierre del estrecho': 'Strait closure',
  'Canal de Bashi': 'Bashi Channel', 'Portaaviones chino': 'Chinese carrier', '≈ 110 km de Taiwán': '≈ 110 km from Taiwan',
  'Islas Ryukyu': 'Ryukyu Islands', 'Pero hay un punto débil': 'But there is a weak spot', 'GNL de Taichung': 'Taichung LNG',
  '≈ 95 % de energía importada': '≈ 95 % of energy imported', 'GNL de Yong-An': 'Yong-An LNG', '≈ 11 días de gas': '≈ 11 days of gas',
  'Taipéi': 'Taipei', 'Cerco (esquema)': 'Encirclement (sketch)', 'Pacífico': 'Pacific', 'El estrecho más vigilado': 'The most watched strait',
  'Síguenos para el próximo mapa': 'Follow for the next map', 'Abril de 2025': 'April 2025',
};
const traducir = (x) => (typeof x === 'string' ? EN[x] ?? x : Array.isArray(x) ? x.map(traducir)
  : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, ['texto', 'titulo', 'cartela', 'cierre', 'cta',
    'fecha', 'rotulos', 'aviso'].includes(k) || typeof v === 'object' ? traducir(v) : v])) : x);
const taiwanEn = {...traducir(GUIONES.taiwan), nombre: 'Reel 90 s · Taiwan (EN)', idioma: 'en'};

// Taiwán compacto: el desarrollo en 4 pasos con 2–3 rótulos cada uno (12 planos para 4 pasos).
const t = GUIONES.taiwan.pasos;
const juntar = (xs) => ({...xs[0], rotulos: xs.flatMap((x) => x.rotulos ?? []).slice(0, 3), piezas: xs.flatMap((x) => x.piezas ?? []),
  ...(xs.find((x) => x.cartela) ? {cartela: xs.find((x) => x.cartela).cartela} : {})});
const compacto = {...GUIONES.taiwan, nombre: 'Reel 90 s · Taiwán compacto', pasos: {...t,
  desarrollo: [juntar(t.desarrollo.slice(0, 3)), juntar(t.desarrollo.slice(3, 6)), juntar(t.desarrollo.slice(6, 9)), juntar(t.desarrollo.slice(9))]}};

const CASOS = [['Taiwán', GUIONES.taiwan], ['Irán', GUIONES.iran], ['Ucrania', GUIONES.ucrania], ['Taiwán (EN)', taiwanEn],
  ['Taiwán compacto', compacto]];
const TIPOS = [
  ['punto fuera del cuadro', /tiene su punto fuera del cuadro|no se ve en ningún momento/, /has its point out of frame|not visible at any moment/i],
  ['franja desenfocada', /cae en la franja desenfocada/, /falls in the blurred band/i],
  ['plano sin estreno', /no estrena nada en su primer segundo/, /introduces nothing in its first second/i],
];

// 1. La plantilla sola: ningún plano sin algo que estrenar (texto con el corte o piezas del paso).
for (const [nombre, g] of CASOS) {
  const r = plantillaReel(g);
  for (const pl of r.planos) {
    const tr = r.tramos.find((x) => pl.desde >= x.desde - 1e-6 && pl.desde < x.hasta - 1e-6);
    const conPiezas = tr?.piezas?.length && Math.abs(tr.desde - pl.desde) < 1e-6;
    const conTexto = r.elementos.some((e) => e.desde >= pl.desde - 0.3 && e.desde <= pl.desde + 1.2);
    assert.ok(pl.desde === 0 || conPiezas || conTexto, `${nombre}: el plano ${pl.n} (${pl.desde} s) de la plantilla no estrena nada`);
  }
}
console.log('Plantilla: todos los planos estrenan algo.');

// 2. El plan montado entero, con el revisor.
let malos = 0;
for (const [nombre, g] of CASOS) {
  const {p, revision} = await montarReel(g);
  // GUARDAR=<carpeta>: deja cada proyecto para la hoja de fotogramas (scripts/reel-maestro/render.mjs fotos).
  if (process.env.GUARDAR) writeFileSync(`${process.env.GUARDAR}/${nombre.replace(/\W+/g, '-')}.json`, JSON.stringify(p));
  const en = revision.map(traducirMensaje);
  // Reel en inglés: ningún texto de pantalla en español (leyenda, fuente, notas de las cifras, también los del escenario).
  if (g.idioma === 'en') {
    const es = textosEnEspanol({...p, nombre: undefined});
    for (const x of es) console.log(`    ✗ en español (${x.campo}): «${x.texto}»`);
    malos += es.length;
    assert.equal(p.opciones?.idioma, 'en', `${nombre}: el mapa no está en inglés`);
  }
  const fila = TIPOS.map(([tipo, es, ing]) => {
    const n = revision.filter((f) => es.test(f)).length;
    const nEn = en.filter((f) => ing.test(f) || es.test(f)).length;
    malos += n + (nEn > n ? nEn - n : 0);
    for (const f of revision.filter((x) => es.test(x))) console.log(`    ✗ ${f}`);
    return `${tipo}: ${n}`;
  });
  console.log(`${nombre}: ${fila.join(' · ')} (otros avisos del revisor: ${revision.filter((f) => !TIPOS.some(([, es]) => es.test(f))).length})`);
}
assert.equal(malos, 0, `${malos} fallos de cruce, de estreno o de idioma en los reels de 90 s`);
console.log('OK: 0 rótulos fuera de cuadro o desenfocados y 0 planos sin estreno.');
// El conector (servidor/mcp.mjs) deja abiertos sus manejadores: se sale a mano, como reels.mjs.
process.exit(0);
