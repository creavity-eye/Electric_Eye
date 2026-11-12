#!/usr/bin/env node
// Lenguaje gráfico único (src/lenguaje-grafico.ts). Sin navegador:
//  1. Ninguna placa oscura de texto sobre la imagen se pinta con un gris propio: en los módulos que pintan textos del
//     vídeo (overlay, reel, misión de Starship, placas del mapa) todo relleno rgba muy oscuro y casi opaco usa la tinta
//     común (tinta()/LG.tinta()). Antes había cinco grises distintos (12,16,22 · 17,19,23 · 19,20,23 · 22,19,16 · 22,20,18).
//  2. La tarjeta de cifra sigue el registro del título: placa de tinta sobre la imagen y papel solo en estilos de papel
//     (antes era siempre una tarjeta blanca, también sobre la foto del Hiperreal).
//  3. Los tokens: letra crema con contraste ≥ 10:1 sobre la tinta (WCAG) y papel con letra ≥ 10:1.
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-lenguaje-grafico.mjs
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import * as LG from '../src/lenguaje-grafico.ts';

const raiz = fileURLToPath(new URL('..', import.meta.url));
let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };

// 1. Grises propios en placas.
for (const f of ['src/overlay.ts', 'src/reel.ts', 'src/mision-starship.ts', 'src/capas.ts']) {
  const s = readFileSync(join(raiz, f), 'utf8');
  const sueltos = [];
  for (const m of s.matchAll(/fillStyle\s*=\s*'rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)'/g)) {
    const [r, g, b, a] = m.slice(1).map(Number);
    if (Math.max(r, g, b) <= 40 && Math.max(r, g, b) > 0 && a >= 0.6) sueltos.push(m[0]);
  }
  ok(sueltos.length === 0, `${f}: placas con la tinta común (${sueltos.length ? sueltos.join(' | ') : 'sin grises propios'})`);
}

// 2. Cifra según el registro.
const ov = readFileSync(join(raiz, 'src/overlay.ts'), 'utf8');
const cifra = ov.slice(ov.indexOf('const pintarCifra = '), ov.indexOf('const pintarLeyendaCoberturas'));
ok(/LG\.placa\(papel/.test(cifra) && !/rgba\(251,247,238/.test(cifra), 'cifra: placa del registro (tinta sobre imagen, papel en estilos de papel)');
ok(/pintarCifra\(.*LG\.esEstiloPapel\(p\.estilo\)\)/.test(ov), 'cifra: el overlay le pasa el registro del estilo');
ok(/LG\.placa\(papel\)\.fondo/.test(ov.slice(ov.indexOf('const pintarTitulo = ('), ov.indexOf('const pintarFuenteReel'))), 'título y título de reel: la misma placa');
ok(LG.esEstiloPapel('documental') && LG.esEstiloPapel('minimal') && !LG.esEstiloPapel('hiperreal') && !LG.esEstiloPapel('atlas'), 'papel solo en documental y minimal');

// 2b. Cifras sin partir y rótulos en placa con la letra de las placas; línea de fuente del reel siempre en placa.
const nb = (t) => LG.unirCifras(t).replace(/\u00A0/g, '_');
ok(nb('NORD STREAM 2: ≈ 1560 KM') === 'NORD STREAM 2: ≈_1560_KM' && nb('Del 40 % al 8 %') === 'Del 40_% al 8_%' && nb('1 450 km') === '1_450_km'
  && nb('Paso 2 de la guerra') === 'Paso 2 de la guerra', `cifras unidas a su signo y unidad (${nb('NORD STREAM 2: ≈ 1560 KM')})`);
ok(/LG\.unirCifras\(/.test(readFileSync(join(raiz, 'src/capas.ts'), 'utf8')), 'rótulos del mapa: cifras sin partir');
const est = readFileSync(join(raiz, 'src/estilos.ts'), 'utf8');
ok(/placa \? FUENTE_PLACA :/.test(est) && /FUENTE_PLACA = \['Inter SemiBold'\]/.test(est), 'rótulos en placa con la Inter de las demás placas (no la Times)');
ok(/pintarFuenteReel\(ctx, w, p\.fuente, true\)/.test(ov), 'línea de fuente del reel en placa en todos los estilos');

ok(/for \(const f of placasMision\.values\(\)\) if \(solape\(/.test(readFileSync(join(raiz, 'src/capas.ts'), 'utf8')), 'nombres de país apagados bajo la placa de telemetría de la misión');

// 3. Contraste de los tokens.
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const T = [LG.TINTA.r, LG.TINTA.g, LG.TINTA.b];
ok(cr(hex(LG.CREMA), T) >= 10, `crema sobre tinta ${cr(hex(LG.CREMA), T).toFixed(1)}:1 ≥ 10`);
ok(cr(hex(LG.TINTA_PAPEL), hex(LG.PAPEL)) >= 10, `letra sobre papel ${cr(hex(LG.TINTA_PAPEL), hex(LG.PAPEL)).toFixed(1)}:1 ≥ 10`);
console.log(fallos ? `${fallos} fallo(s)` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
