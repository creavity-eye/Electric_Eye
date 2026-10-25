// Prueba del índice «Arsenal por país» (servidor/datos/arsenales.json + servidor/arsenales.mjs, herramienta arsenal_de_pais).
// Cada pieza existe en el catálogo 3D; cada país tiene fuente y las 5 categorías; «aprox» siempre dice qué falta.
import {ARSENALES, arsenalDePais} from '../servidor/arsenales.mjs';
import {filaArsenal} from '../servidor/arsenales-nucleo.mjs';
import {PIEZAS} from '../servidor/catalogo3d.mjs';
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO ' + m); } };
const claves = new Set(PIEZAS.map((p) => p.clave));
const OPC = new Set(ARSENALES.opcionales ?? []);
ok(['helicoptero','submarino','dron','bombardero'].every((c) => OPC.has(c) && ARSENALES.categorias.includes(c)), 'categorías de la fase 4');
const isos = Object.keys(ARSENALES.paises);
ok(isos.length >= 30, `al menos 30 países (hay ${isos.length})`);
for (const iso of ['DEU','JPN','KOR','PRK','PAK','SAU','EGY','POL','TWN','BRA','ITA','ESP','AUS','GRC','CAN','IDN','VNM','DZA','SWE','ARE']) ok(ARSENALES.paises[iso], `falta el país ${iso}`);
for (const iso of isos) {
  const a = ARSENALES.paises[iso];
  ok(/^https:\/\//.test(a.fuente), `${iso}: fuente con URL`);
  ok(/^\d{4}-\d\d-\d\d$/.test(a.consultado ?? ""), `${iso}: fecha de consulta`);
  ok(Array.isArray(a.capital) && a.capital.length === 2, `${iso}: capital [lon, lat] para el botón del editor`);
  for (const c of ARSENALES.categorias) {
    const e = a[c];
    if (OPC.has(c)) { ok(c in a, `${iso}.${c}: opcional, pero explícito (null si no lo tiene)`); if (e === null) continue; }
    ok(e && e.real, `${iso}.${c}: definido`);
    if (!e) continue;
    ok(claves.has(e.pieza), `${iso}.${c}: la pieza «${e.pieza}» existe en el catálogo`);
    if (e.aprox) ok(e.falta, `${iso}.${c}: «aprox» sin decir qué falta`);
    ok(e.verificado === undefined || e.verificado === false, `${iso}.${c}: verificado sólo puede ser false o no estar`);
  }
  const r = arsenalDePais(iso);
  ok(r && r.piezas.length === ARSENALES.categorias.filter((c) => a[c]).length && r.piezas.length >= 5 && r.piezas.every((p) => p.elemento.modelo && p.elemento.pais === iso), `${iso}: arsenalDePais da todas sus piezas colocables`);
}
ok(arsenalDePais('Francia')?.pais === 'FRA', 'acepta nombre en español');
ok(arsenalDePais('usa', ['caza'])?.piezas.length === 1, 'filtra por categoría');
ok(arsenalDePais('Japón')?.pais === 'JPN' && arsenalDePais('Corea del Norte')?.pais === 'PRK', 'acepta nombres de los países nuevos');
for (const [n, i] of [['Italia','ITA'],['España','ESP'],['Grecia','GRC'],['Canadá','CAN'],['Argelia','DZA'],['Suecia','SWE'],['Emiratos Árabes Unidos','ARE'],['Vietnam','VNM'],['Indonesia','IDN'],['Australia','AUS']]) ok(arsenalDePais(n)?.pais === i, `acepta «${n}»`);
ok(Object.values(ARSENALES.paises).every((a) => ARSENALES.categorias.filter((c) => !OPC.has(c)).every((c) => a[c].verificado !== false)), 'ningún dato principal queda sin verificar');
ok(arsenalDePais('USA').piezas.some((p) => p.categoria === 'bombardero') && !arsenalDePais('ESP').piezas.some((p) => p.categoria === 'bombardero'), 'bombardero sólo donde lo hay');
ok(filaArsenal([0, 40], 3).length === 3, 'fila de colocación');
ok(arsenalDePais('Narnia') === null, 'país desconocido → null');
console.log(fallos ? `${fallos} fallos` : `arsenales: ${isos.length} países, todo bien`);
process.exit(fallos ? 1 : 0);
