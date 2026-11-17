// Red troncal a escala de región (15-11, barrido de los 16 estilos): a z10 ningún estilo gráfico dibujaba una carretera
// (el plano de OSM entraba entero a z10,4) y «minimal» enseñaba Nueva York como tierra pálida vacía; un mapa claro
// profesional de la misma escala (USGS Topo z10, dominio público) da nitidez 19–30 con sus autopistas y troncales.
// Comprobación estática de src/ciudad2d.ts (node no carga el módulo: importa ./ciudad3d sin extensión):
//  1. autopistas/troncales desde z9 y principales desde z10 en la jerarquía;
//  2. sus capas de relleno entran desde ese zoom (no desde Z0 = 10,4), con fundido;
//  3. el resto de la jerarquía sigue entrando con el plano (Math.max(c.min, Z0));
//  4. (16-11) el borde de las mayores entra con su relleno, con el mismo fundido (antes, desde z12).
import {readFileSync} from 'node:fs';

const fallos = [];
const ok = (c, m) => { console.log(`${c ? 'ok   ' : 'FALLO'} ${m}`); if (!c) fallos.push(m); };
const s = readFileSync('src/ciudad2d.ts', 'utf8');
const minDe = (id) => Number((new RegExp(`id: '${id}', clases: \\[[^\\]]*\\], min: ([\\d.]+)`).exec(s) ?? [])[1]);
ok(minDe('troncal') === 9, `autopistas y troncales desde z9 (${minDe('troncal')})`);
ok(minDe('principal') === 10, `principales desde z10 (${minDe('principal')})`);
const capa = /id: `plano-calle-\$\{c\.id\}`[^\n]*minzoom: ([^,]+(?:,[^,]+)?),/.exec(s)?.[1] ?? '';
ok(/mayor\(c\) \? c\.min : Math\.max\(c\.min, Z0\)/.test(capa), 'el relleno de las mayores entra desde su zoom; el resto, con el plano');
ok(/const mayor = \(c: \{id: string\}\) => c\.id === 'troncal' \|\| c\.id === 'principal'/.test(s), 'solo troncal y principal adelantan su entrada');
const op = /const opMayor = [\s\S]{0,400}?\n  for/.exec(s)?.[0] ?? '';
ok(/: e\(\['interpolate', \['linear'\], \['zoom'\], c\.min, 0, c\.min \+ 0\.8, 1\]\)\)/.test(op), 'entran con fundido de 0,8 niveles');
// Noche con luces (16-11): de lejos la luz de las calles la ponen src/luces-noche.ts; la red del plano va como asfalto apagado.
ok(/p\.luces\s*\? e\(\['interpolate', \['linear'\], \['zoom'\], c\.min, 0, c\.min \+ 0\.8, 0\.2, 12\.3, 0\.2, 13\.5, 1\]\)/.test(op),
  'con luces de noche, la red del plano apagada a escala de región');
ok(/'line-opacity': mayor\(c\) \? opMayor\(c\) : entrada\(\)/.test(s), 'el relleno de las mayores usa ese fundido');
// Y su BORDE desde el mismo zoom (16-11, cartografía clara de Nueva York a z10: la autopista crema sobre papel crema no se
// leía; National Geographic y Positron reales perfilan la red troncal a esa escala). Con el código anterior (borde desde z12)
// esto fallaba.
const borde = /id: `plano-borde-\$\{c\.id\}`[^\n]*minzoom: ([^\n]+)/.exec(s)?.[1] ?? '';
ok(/^mayor\(c\) \? c\.min : Math\.max\(c\.min, 12\)/.test(borde), `el borde de las mayores entra con su relleno (${borde.slice(0, 50)})`);
ok(/\.\.\.\(mayor\(c\) \? \{'line-opacity': opMayor\(c\)\} : \{\}\)/.test(s), 'el borde de las mayores lleva el mismo fundido');
console.log(fallos.length ? `\n${fallos.length} FALLO(S)` : '\nTODO BIEN');
process.exit(fallos.length ? 1 : 0);
