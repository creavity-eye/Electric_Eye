// Acabado «Hiperreal» registrado en chat, MCP y plantillas (ES/EN), sin navegador ni API:
// «Estilo: hiperreal» / «Style: hyperreal» → atlas + opciones.acabado 'hiperreal'; «Estilo: atlas» lo quita; «realista»
// sigue siendo su estilo; el chat lo explica y lo pone en la nota; el conector lo describe; la plantilla de reel lo pasa.
// Uso: node scripts/prueba-acabado-pedido.mjs
import {readFileSync} from 'node:fs';
import {acabadoPedido, aplicarEstiloPedido, estiloPedido} from '../servidor/estilo-pedido.mjs';
import {textoSistemaChat} from '../servidor/chat.mjs';
import {plantillaReel} from '../servidor/plantilla-reel.mjs';

const fallos = [];
const igual = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) fallos.push(`${m}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); };
for (const t of ['Estilo: hiperreal', 'estilo: Hiperrealista', 'Style: hyperreal', 'Map style: hyperreal atlas', 'Acabado: hiperreal', 'Finish: hyperreal']) {
  igual(acabadoPedido(t), 'hiperreal', t);
  igual(estiloPedido(t), 'hiperreal', `${t} (estilo)`);
}
igual(acabadoPedido('Estilo: realista'), null, 'realista no es hiperreal');
igual(estiloPedido('Estilo: realista'), 'realista', 'realista');
igual(acabadoPedido('Estilo: atlas'), null, 'atlas');
const p = {estilo: 'tierra', opciones: {}};
igual(aplicarEstiloPedido(p, ['Mapa de Ormuz. Estilo: hiperreal']), true, 'aplica');
igual([p.estilo, p.opciones.acabado], ['hiperreal', 'hiperreal'], 'proyecto hiperreal (un solo estilo)');
igual(aplicarEstiloPedido(p, ['Estilo: hiperreal', 'Mejor. Estilo: atlas']), true, 'vuelve al atlas');
igual(p.opciones.acabado, 'atlas', 'acabado atlas');
const sis = textoSistemaChat();
for (const t of ['«hiperreal»', '«hyperreal»', 'configurar_estilo({estilo: "hiperreal"})']) if (!sis.includes(t)) fallos.push(`el chat no nombra ${t}`);
const mcp = readFileSync(new URL('../servidor/mcp.mjs', import.meta.url), 'utf8');
for (const t of ['"hiperreal" (hyperreal', "acabado: z.enum(['atlas', 'hiperreal'])"]) if (!mcp.includes(t)) fallos.push(`el conector no tiene ${t}`);
const r = plantillaReel({acabado: 'hiperreal', pasos: {gancho: {centro: [56, 26], titulo: 'Ormuz'}}});
igual([r.estilo, r.opciones], ['hiperreal', {acabado: 'hiperreal'}], 'plantilla de reel');
igual(plantillaReel({pasos: {gancho: {centro: [56, 26], titulo: 'Ormuz'}}}).opciones, undefined, 'plantilla sin acabado');
const ed = readFileSync(new URL('../src/estilos.ts', import.meta.url), 'utf8');
if (!/hiperreal: \{es: 'Hiperreal', en: 'Hyperreal'\}/.test(ed)) fallos.push('NOMBRES_ACABADO sin ES/EN');
if (fallos.length) { console.error(`✗ ${fallos.join('\n✗ ')}`); process.exit(1); }
console.log('✓ Acabado hiperreal: chat, conector, plantillas y nombres ES/EN');
process.exit(0);
