// Prueba bloqueante de los datos con fuente automática (servidor/datos/conectores.mjs, regla 19 de docs/APRENDIZAJES.md).
// Red simulada (no depende de internet): cada conector devuelve valor + fuente + URL + fecha de consulta, la caché en
// disco evita la segunda llamada y sirve el dato si la fuente cae; el revisor bloquea cifras sin fuente en 3 plantillas.
// Con --red, además consulta las APIs de verdad (informativo).
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {configurarDatos, datoConFuente, cifrasSinFuente} from '../servidor/datos/conectores.mjs';

let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO ' + m); } else console.log('ok    ' + m); };
const cache = mkdtempSync(join(tmpdir(), 'ee-datos-'));
const respuestas = {
  'api.worldbank.org': [{page: 1}, [{indicator: {id: 'SP.POP.TOTL', value: 'Population, total'}, date: '2025', value: 19859921}]],
  'www.wikidata.org': {entities: {Q298: {labels: {es: {value: 'Chile'}}, claims: {P1082: [
    {rank: 'normal', mainsnak: {datavalue: {value: {amount: '+17574003', unit: '1'}}}, qualifiers: {P585: [{datavalue: {value: {time: '+2017-04-19T00:00:00Z'}}}]}},
    {rank: 'normal', mainsnak: {datavalue: {value: {amount: '+18480432', unit: '1'}}}, qualifiers: {P585: [{datavalue: {value: {time: '+2024-06-30T00:00:00Z'}}}]}},
    {rank: 'deprecated', mainsnak: {datavalue: {value: {amount: '+1', unit: '1'}}}}]}}}},
  'api.eia.gov': {response: {data: [{period: '2024', value: '9010', 'unit-name': 'thousand barrels per day'}]}},
  'data.unhcr.org': {data: [{geomaster_name: 'Colombia', individuals: '2810000', date: '2025-06-30'}, {geomaster_name: 'Perú', individuals: '1660000', date: '2025-05-31'}]},
  'api.unhcr.org': {'short-url': 'x1', items: [{year: 2024, refugees: 380000}]},
};
let llamadas = 0;
let caida = false;
configurarDatos({cache, fetch: async (url) => {
  llamadas++;
  if (caida) throw new Error('sin red');
  const r = respuestas[new URL(url).host];
  return {ok: !!r, status: r ? 200 : 404, json: async () => r};
}});

const completo = (d) => d.valor != null && d.fuente && /^https:\/\//.test(d.url) && /^\d{4}-\d\d-\d\d$/.test(d.consultado);
const bm = await datoConFuente({fuente: 'banco-mundial', indicador: 'SP.POP.TOTL', pais: 'CL'});
ok(completo(bm) && bm.valor === 19859921 && /WDI SP.POP.TOTL, 2025/.test(bm.fuente), 'Banco Mundial: valor, fuente, URL y fecha');
const wd = await datoConFuente({fuente: 'wikidata', qid: 'Q298', propiedad: 'P1082'});
ok(completo(wd) && wd.valor === 18480432 && wd.fecha_dato === '2024-06-30', 'Wikidata: el valor más reciente, sin los obsoletos');
const eia = await datoConFuente({fuente: 'eia', ruta: 'international/data', facetas: {countryRegionId: 'SAU'}});
ok(completo(eia) && eia.valor === 9010 && !/api_key/.test(eia.url), 'EIA: dato y URL sin la clave');
const r4v = await datoConFuente({fuente: 'r4v', pais: 'Colombia'});
ok(completo(r4v) && r4v.valor === 2810000, 'R4V: refugiados y migrantes de Venezuela en Colombia');
const ac = await datoConFuente({fuente: 'acnur', origen: 'VEN', anio: 2024});
ok(completo(ac) && ac.valor === 380000, 'ACNUR: refugiados por origen');
const antes = llamadas;
const otra = await datoConFuente({fuente: 'banco-mundial', indicador: 'SP.POP.TOTL', pais: 'CL'});
ok(llamadas === antes && otra.cache === true, 'Caché en disco: la segunda consulta no sale a la red');
caida = true;
let error = '';
try { await datoConFuente({fuente: 'banco-mundial', indicador: 'NY.GDP.MKTP.CD', pais: 'CL'}); } catch (e) { error = e.message; }
ok(/sin red/.test(error), 'Sin red y sin caché: error con el motivo, nunca un número inventado');
try { await datoConFuente({fuente: 'inventada'}); } catch (e) { error = e.message; }
ok(/Fuente desconocida/.test(error), 'Fuente desconocida rechazada');
rmSync(cache, {recursive: true, force: true});

// Revisor con 3 plantillas de pedido (16:9 y 9:16): limpias pasan; una cifra cambiada se bloquea; el sello del conector la salva.
for (const id of ['perfil-pais', 'ranking', 'elecciones']) {
  for (const f of ['16x9', '9x16']) {
    const p = JSON.parse(readFileSync(new URL(`./plantillas/proyectos/${id}.${f}.json`, import.meta.url), 'utf8'));
    ok(cifrasSinFuente(p).length === 0, `${id} ${f}: todas las cifras con fuente`);
    const e = p.elementos.find((x) => (x.tipo === 'cifra' || x.tipo === 'columna') && typeof x.valor === 'number') ??
      p.elementos.find((x) => x.tipo === 'grafico');
    const tocar = (v) => { if (e.tipo === 'grafico') e.barras[0].valor = v; else e.valor = v; };
    tocar(123457.7);
    const r = cifrasSinFuente(p);
    ok(r.length === 1 && /Cifra sin fuente/.test(r[0]), `${id} ${f}: cifra de memoria → aviso bloqueante`);
    e.fuenteDato = {fuente: 'Banco Mundial, WDI SP.POP.TOTL, 2025', url: 'https://api.worldbank.org/v2/', consultado: '2026-10-24', valores: [123457700]};
    ok(cifrasSinFuente(p).length === 0, `${id} ${f}: con el sello de dato_con_fuente (escala ×1000) pasa`);
  }
}

if (process.argv.includes('--red')) {
  configurarDatos({fetch: (...a) => globalThis.fetch(...a), cache: mkdtempSync(join(tmpdir(), 'ee-datos-red-'))});
  for (const q of [{fuente: 'banco-mundial', indicador: 'SP.POP.TOTL', pais: 'CL'}, {fuente: 'wikidata', qid: 'Q298', propiedad: 'P1082'},
    {fuente: 'eia', ruta: 'international/data', facetas: {activityId: 1, productId: 57, countryRegionId: 'SAU', unit: 'TBPD'}},
    {fuente: 'r4v'}, {fuente: 'acnur', origen: 'VEN', anio: 2024}]) {
    try { const d = await datoConFuente(q); console.log(`red   ${q.fuente}: ${d.valor} ${d.unidad} · ${d.fuente} · ${d.url}`); } catch (e) { console.log(`red   ${q.fuente}: ${e.message}`); }
  }
}
console.log(fallos ? `${fallos} fallos` : 'datos con fuente: bien');
process.exit(fallos ? 1 : 0);
