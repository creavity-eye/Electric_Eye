// Prueba del índice «Arsenal por país» (servidor/datos/arsenales.json + servidor/arsenales.mjs, herramienta arsenal_de_pais).
// Cada pieza existe en el catálogo 3D; cada país tiene fuente y las 5 categorías; «aprox» siempre dice qué falta.
import {ARSENALES, arsenalDePais} from '../servidor/arsenales.mjs';
import {PIEZAS} from '../servidor/catalogo3d.mjs';
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO ' + m); } };
const claves = new Set(PIEZAS.map((p) => p.clave));
const isos = Object.keys(ARSENALES.paises);
ok(isos.length >= 30, `al menos 30 países (hay ${isos.length})`);
for (const iso of ['DEU','JPN','KOR','PRK','PAK','SAU','EGY','POL','TWN','BRA','ITA','ESP','AUS','GRC','CAN','IDN','VNM','DZA','SWE','ARE']) ok(ARSENALES.paises[iso], `falta el país ${iso}`);
for (const iso of isos) {
  const a = ARSENALES.paises[iso];
  ok(/^https:\/\//.test(a.fuente), `${iso}: fuente con URL`);
  ok(/^\d{4}-\d\d-\d\d$/.test(a.consultado ?? ""), `${iso}: fecha de consulta`);
  for (const c of ARSENALES.categorias) {
    const e = a[c];
    ok(e && e.real, `${iso}.${c}: definido`);
    if (!e) continue;
    ok(claves.has(e.pieza), `${iso}.${c}: la pieza «${e.pieza}» existe en el catálogo`);
    if (e.aprox) ok(e.falta, `${iso}.${c}: «aprox» sin decir qué falta`);
    ok(e.verificado === undefined || e.verificado === false, `${iso}.${c}: verificado sólo puede ser false o no estar`);
  }
  const r = arsenalDePais(iso);
  ok(r && r.piezas.length === 5 && r.piezas.every((p) => p.elemento.modelo && p.elemento.pais === iso), `${iso}: arsenalDePais da 5 piezas colocables`);
}
ok(arsenalDePais('Francia')?.pais === 'FRA', 'acepta nombre en español');
ok(arsenalDePais('usa', ['caza'])?.piezas.length === 1, 'filtra por categoría');
ok(arsenalDePais('Japón')?.pais === 'JPN' && arsenalDePais('Corea del Norte')?.pais === 'PRK', 'acepta nombres de los países nuevos');
for (const [n, i] of [['Italia','ITA'],['España','ESP'],['Grecia','GRC'],['Canadá','CAN'],['Argelia','DZA'],['Suecia','SWE'],['Emiratos Árabes Unidos','ARE'],['Vietnam','VNM'],['Indonesia','IDN'],['Australia','AUS']]) ok(arsenalDePais(n)?.pais === i, `acepta «${n}»`);
ok(Object.values(ARSENALES.paises).every((a) => ARSENALES.categorias.every((c) => a[c].verificado !== false)), 'ningún dato queda sin verificar');
ok(arsenalDePais('Narnia') === null, 'país desconocido → null');
console.log(fallos ? `${fallos} fallos` : `arsenales: ${isos.length} países, todo bien`);
process.exit(fallos ? 1 : 0);
