// «¿Qué estilos tienes?» (qa-fase1: el chat listaba 7 de 15). Sin gastar API: el texto de sistema del chat debe nombrar
// cada estilo del catálogo (servidor/catalogo-estilos.mjs) con su id, su nombre en español y en inglés, y pedir que se
// enumeren todos; el catálogo debe coincidir con el enum del conector y con el selector del editor (src/estilos.ts).
// Uso: node scripts/prueba-chat-estilos.mjs
import {readFileSync} from 'node:fs';
import {CATALOGO_ESTILOS, IDS_ESTILO} from '../servidor/catalogo-estilos.mjs';
import {textoSistemaChat} from '../servidor/chat.mjs';

const fallos = [];
const sis = textoSistemaChat();
for (const e of CATALOGO_ESTILOS) {
  for (const t of [`«${e.id}»`, e.es, e.en]) if (!sis.includes(t)) fallos.push(`el texto de sistema no nombra ${t}`);
  if (!e.dEs || !e.dEn) fallos.push(`«${e.id}» sin descripción es/en`);
}
if (!sis.includes(`LOS ${CATALOGO_ESTILOS.length}`)) fallos.push('falta la orden de enumerar todos los estilos');
if (new Set(IDS_ESTILO).size !== IDS_ESTILO.length) fallos.push('ids repetidos en el catálogo');
const tipo = readFileSync(new URL('../src/proyecto.ts', import.meta.url), 'utf8').match(/export type EstiloId =([^;]+);/)[1];
const delTipo = [...tipo.matchAll(/'([^']+)'/g)].map((m) => m[1]);
const faltan = delTipo.filter((id) => !IDS_ESTILO.includes(id)), sobran = IDS_ESTILO.filter((id) => !delTipo.includes(id));
if (faltan.length || sobran.length) fallos.push(`catálogo ≠ EstiloId: faltan ${faltan.join(', ') || '—'}, sobran ${sobran.join(', ') || '—'}`);
if (fallos.length) { console.error(`✗ ${fallos.join('\n✗ ')}`); process.exit(1); }
console.log(`✓ El chat conoce los ${CATALOGO_ESTILOS.length} estilos (es/en) y los enumera todos`);
process.exit(0);
