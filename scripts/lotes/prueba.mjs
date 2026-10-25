// Prueba rápida de los lotes (encargo K) con red simulada: ejemplo.csv → 10 proyectos + informe; la cifra de Wikidata
// llega con su sello fuenteDato; una fila con plantilla inexistente, una con un rótulo kilométrico y una en inglés
// quedan marcadas con su aviso (no se descartan en silencio); la herramienta MCP generar_lote hace lo mismo.
import {existsSync, mkdtempSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {configurarDatos} from '../../servidor/datos/conectores.mjs';
import {generarLote, leerLote} from '../../servidor/lotes.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '..', '..');
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO ' + m); } else console.log('ok    ' + m); };
const tmp = mkdtempSync(join(tmpdir(), 'ee-lotes-'));
configurarDatos({cache: join(tmp, 'cache'), fetch: async () => ({ok: true, status: 200, json: async () => ({entities: {Q298: {
  labels: {es: {value: 'Chile'}}, claims: {P1082: [{rank: 'normal', mainsnak: {datavalue: {value: {amount: '+18480432', unit: '1'}}},
    qualifiers: {P585: [{datavalue: {value: {time: '+2024-06-30T00:00:00Z'}}}]}}]}}}})})});
const {revisarProyecto, evaluarDireccion} = await import('../../servidor/mcp.mjs');
const revisar = (p) => revisarProyecto(p);

const filas = leerLote(join(AQUI, 'ejemplo.csv'));
ok(filas.length === 10 && filas[0].datos.includes('"aplicar_a"'), 'ejemplo.csv: 10 filas, JSON entre comillas bien leído');
const a = await generarLote(filas, {salida: join(tmp, 'a'), revisar, evaluar: evaluarDireccion});
const json = readdirSync(join(tmp, 'a')).filter((f) => /^\d+-.+\.(16x9|9x16)\.json$/.test(f));
ok(json.length === 10 && existsSync(join(tmp, 'a', 'informe.csv')) && existsSync(join(tmp, 'a', 'informe.md')), '10 proyectos + informe.csv y .md');
const p1 = JSON.parse(readFileSync(join(tmp, 'a', a.resultados[0].archivo), 'utf8'));
const c = p1.elementos.find((e) => e.id === '40454a46');
ok(c.valor === 18480432 && /^https:\/\//.test(c.fuenteDato?.url), 'cifra de dato_con_fuente con su sello fuenteDato');
ok(JSON.parse(readFileSync(join(tmp, 'a', a.resultados[1].archivo), 'utf8')).alto > 1900, 'fila 9:16 → proyecto vertical');
ok(a.resultados[8].estado === 'con avisos' && /idioma/.test(a.resultados[8].avisos[0]), 'idioma «en» marcado con aviso');
ok(a.resultados.filter((r) => r.estado === 'listo').length === 9 && a.resultados.every((r) => typeof r.nota === 'number'), '9 listas, nota en todas');

const b = await generarLote([
  {tema: 'No existe', plantilla: 'no-existe', formato: '16:9'},
  {tema: 'Rótulo largo', plantilla: 'ataque', formato: '16:9', datos: {aplicar_a: '2b827fef', texto: 'UN TÍTULO '.repeat(20)}},
], {salida: join(tmp, 'b'), revisar, evaluar: evaluarDireccion});
ok(b.resultados[0].estado === 'error' && /no-existe/.test(b.resultados[0].avisos[0]), 'plantilla inexistente: error con motivo en el informe');
ok(b.resultados[1].estado === 'con avisos' && b.resultados[1].archivo && b.resultados[1].avisos.length > 0,
  'proyecto que no pasa revisarProyecto: se escribe y queda marcado con sus avisos');
ok(/no-existe/.test(readFileSync(join(tmp, 'b', 'informe.csv'), 'utf8')), 'informe.csv con avisos por fila');

rmSync(tmp, {recursive: true, force: true});
console.log(fallos ? `${fallos} fallos` : 'lotes OK');
process.exit(fallos ? 1 : 0);
