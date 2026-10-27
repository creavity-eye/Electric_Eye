// Aplica el lugar de cada batalla (b.lugar, scripts/batallas-lugar.py) a sus proyectos revisados
// (scripts/plantillas/proyectos/<id>.16x9.json y .9x16.json, los que abre «Abrir» en Historia): suelo real, rótulos de
// lugar, plano de situación que acerca la cámara al campo, globo de situación y créditos. Añade el inglés de los
// rótulos y de la nueva línea de fuente a public/escenarios/textos-en.json. Idempotente (servidor/batallas.mjs, aplicarLugar).
// Uso: node scripts/aplicar-lugar-batallas.mjs
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
const {revisarProyecto} = await import('../servidor/mcp.mjs');
import {aplicarLugar, idProyecto, leerBatallas, rotulosDeLugar, TEXTO_APROXIMADA} from '../servidor/batallas.mjs';

const TABLA = 'public/escenarios/textos-en.json';
const tabla = JSON.parse(readFileSync(TABLA, 'utf8'));
const EXTRA_EN = {'suelo ESA WorldCover 2021': 'ESA WorldCover 2021 land cover', 'lugares OpenStreetMap': 'OpenStreetMap places',
  'ubicación aproximada': 'approximate location'};
tabla[TEXTO_APROXIMADA] = 'Approximate location';
for (const b of leerBatallas()) {
  // Sin pisar lo que ya está («Azincourt» → «Agincourt», el nombre de la batalla, vale también para el pueblo).
  for (const r of rotulosDeLugar(b)) if (r.es !== r.en && tabla[r.es] === undefined) tabla[r.es] = r.en;
  for (const f of ['16x9', '9x16']) {
    const ruta = `scripts/plantillas/proyectos/${idProyecto(b)}.${f}.json`;
    if (!existsSync(ruta)) { console.log('falta', ruta); continue; }
    const p = JSON.parse(readFileSync(ruta, 'utf8'));
    const antes = p.fuente;
    aplicarLugar(p, b, revisarProyecto);
    // Inglés de la línea de fuente: la de antes (ya en la tabla) más lo añadido.
    const partes = p.fuente.split(' · ');
    const nuevas = partes.filter((x) => EXTRA_EN[x]);
    const base = partes.filter((x) => !EXTRA_EN[x]).join(' · ');
    const baseEn = tabla[base] ?? tabla[antes] ?? base;
    tabla[p.fuente] = [baseEn, ...nuevas.map((x) => EXTRA_EN[x])].join(' · ');
    writeFileSync(ruta, JSON.stringify(p, null, 1) + '\n');
    console.log(`${b.id} ${f}: ${rotulosDeLugar(b).length} rótulos, suelo ${p.opciones.suelo?.img}, fuente «${p.fuente}»`);
  }
}
writeFileSync(TABLA, JSON.stringify(tabla, null, 1) + '\n');
process.exit(0); // mcp.mjs deja el servidor escuchando
