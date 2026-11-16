// Estilos de imagen a escala de región (15-11, «si sube el nivel, debe subir todo»; docs/noche/tareas/estilos-imagen-z10.md).
// El barrido de los 16 estilos dio borrón a z10 en tierra, hipsométrico, coberturas, grabado, realista y documental: su
// suelo era una imagen fija de z5–7 ampliada ×8–×32 (Blue Marble, Natural Earth II, grabado, relieve fijo, altitud de z5).
// Regla de los datos (CLAUDE.md 14-11): toda capa raster se sirve al nivel que la vista pide; si su dato no da para más, se
// ATENÚA y entra otra fuente con más resolución. Dos partes:
//  1) Sin navegador (src/estilos.ts empaquetado con esbuild): a z10, en cada uno de estos estilos, el RELIEVE ampliado
//     (relieve fijo, trazos del grabado, altitud de z5) pinta < 0,15 y hay al menos una capa de detalle servida a su nivel
//     (sombreado o altitud de 30–38 m, o la foto EOX en «tierra»); y lo que entra a z ≥ 6,5 no cambia los planos de z6.
//  2) Con navegador (salvo --sin-navegador): el cazador global de esos 6 estilos en 4 sitios a z10 (selva, costa, ciudad,
//     montaña) con execution/detector_bache.py: ningún BACHE (antes: 11 fotogramas con borrón, mancha o rayas); y a z6
//     coberturas, grabado y satélite en los mismos sitios (16-11: antes, 3 baches).
//  También (16-11): el relieve de «coberturas» entero a z6–z7 y el grabado con teselas hasta z6.
// Uso: node scripts/qa/prueba-estilos-region.mjs [--puerto=N] [--sin-navegador]
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const opcion = (n, d) => args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? d;
const ESTILOS = ['tierra', 'hipsometrico', 'coberturas', 'grabado', 'realista', 'documental'];
let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };

// ── 1) Estructura del estilo ─────────────────────────────────────────────────────────────────────────────────────
const tmp = join(RAIZ, '.tmp', 'prueba-estilos-region');
mkdirSync(tmp, {recursive: true});
const entrada = join(tmp, 'entrada.ts'), salida = join(tmp, 'estilos.mjs');
writeFileSync(entrada, `export {construirEstilo} from '${join(RAIZ, 'src/estilos.ts')}';\n`);
execFileSync(join(RAIZ, 'node_modules/.bin/esbuild'), [entrada, '--bundle', '--format=esm', '--platform=node', `--outfile=${salida}`,
  '--external:three', '--external:maplibre-gl', '--log-level=error', '--define:__COMPILACION__="prueba"']);
// import.meta.glob es de Vite (monumentos): en node, vacío.
writeFileSync(salida, readFileSync(salida, 'utf8').replace(/import\.meta\.glob\(/g, '((..._a) => ({}))('));
globalThis.location = new URL('http://127.0.0.1/render.html');
globalThis.document = {baseURI: 'http://127.0.0.1/render.html'};
globalThis.fetch = async () => ({ok: false, json: async () => ({})});
const {construirEstilo} = await import(salida);

/** Valor de una propiedad de pintura a un zoom (número o interpolate/step sobre ['zoom']). */
const aZoom = (v, z, def) => {
  if (v == null) return def;
  if (typeof v === 'number') return v;
  if (!Array.isArray(v)) return def;
  if (v[0] === 'interpolate' && Array.isArray(v[2]) && v[2][0] === 'zoom') {
    const p = v.slice(3);
    if (z <= p[0]) return aZoom(p[1], z, def);
    for (let i = 0; i + 2 < p.length; i += 2) {
      if (z <= p[i + 2]) {
        const a = aZoom(p[i + 1], z, def), b = aZoom(p[i + 3], z, def);
        return a + ((b - a) * (z - p[i])) / (p[i + 2] - p[i]);
      }
    }
    return aZoom(p[p.length - 1], z, def);
  }
  return def;
};
/** Niveles que se amplía la fuente de una capa a un zoom de vista (MapLibre pide z + log2(512/tamaño de tesela)). */
const ampliada = (fuente, z) => Math.max(0, Math.floor(z + Math.log2(512 / (fuente.tileSize ?? 512))) - (fuente.maxzoom ?? 22));
const fuerza = (capa, z) => {
  const p = capa.paint ?? {};
  if (capa.type === 'raster') return aZoom(p['raster-opacity'], z, 1);
  if (capa.type === 'color-relief') return aZoom(p['color-relief-opacity'], z, 1);
  if (capa.type === 'hillshade') return aZoom(p['hillshade-exaggeration'], z, 0.5);
  return 0;
};
// Capas que llevan RELIEVE dibujado en la imagen (no el color de base): ampliadas, son un borrón de crestas.
const RELIEVE_AMPLIADO = /^(relieve|relieve-aguada|altitud)$/;
// z10 del barrido = zoom 11 de MapLibre a 1080 de alto (desfaseZoom): se miran los dos.
const estilos = {};
for (const Z of [10, 11]) for (const id of ESTILOS) {
  const e = await construirEstilo(id, {idioma: 'es', relieve: true, rios: true, globo: false, luzRelieve: true});
  estilos[id] = e;
  const visibles = e.layers.filter((l) => l.layout?.visibility !== 'none' && (l.minzoom ?? 0) <= Z && Z < (l.maxzoom ?? 24)
    && ['raster', 'color-relief', 'hillshade'].includes(l.type) && e.sources[l.source]);
  for (const l of visibles) {
    const f = fuerza(l, Z), n = ampliada(e.sources[l.source], Z);
    // La altitud de z5 puede quedar si la de 30–38 m pinta la tierra encima (lo que asoma es el fondo marino, suave de verdad).
    const tapada = l.id === 'altitud' && e.layers.some((x) => x.id === 'altitud-detalle' && fuerza(x, Z) >= 0.99);
    if (RELIEVE_AMPLIADO.test(l.id) && !tapada && n >= 3 && f >= 0.15) mal(`${id}: «${l.id}» (fuente ${l.source}, ×${2 ** n}) pinta ${f.toFixed(2)} a z${Z}: relieve ampliado sin atenuar`);
  }
  const detalle = visibles.filter((l) => ampliada(e.sources[l.source], Z) <= 1 && l.id !== 'luz-relieve' && l.id !== 'cobertura-suelo'
    && (l.type === 'hillshade' ? fuerza(l, Z) >= 0.5 : fuerza(l, Z) >= 0.5));
  if (!detalle.length) mal(`${id}: a z${Z} ninguna capa de suelo con datos a su nivel (sombreado o imagen de ≤ ×2)`);
  else console.log(`${id}: detalle a z${Z} → ${detalle.map((l) => `${l.id} (${l.source}, ${fuerza(l, Z).toFixed(2)})`).join(', ')}`);
  // Los planos de continente no cambian: lo nuevo entra desde z6,5. Salvo el relieve de «coberturas» (16-11): sus clases
  // son tinta plana y a escala de continente la selva del Congo era una lámina verde sin relieve (liso 0,56).
  for (const l of e.layers) {
    if (!['relieve-nitido', 'altitud-detalle', 'imagen-detalle', 'mar-gebco-tierra'].includes(l.id)) continue;
    if (id === 'coberturas' && l.id === 'relieve-nitido') continue;
    const f6 = (l.minzoom ?? 0) > 6 ? 0 : fuerza(l, 6);
    if (f6 > 0.01) mal(`${id}: «${l.id}» ya pinta a z6 (${f6.toFixed(2)}): cambiaría los planos de continente`);
  }
}
// Coberturas a escala de continente (16-11, encargo estilos-z6): el relieve de 30–38 m entero ya a z6–z7 (el «z6» del barrido a
// 1080 es z7). Antes entraba de z6,5 a z8: a z7 pintaba 0,62 y el relieve fijo de z7 se apagaba (selva del Congo lisa).
for (const Z of [6, 7]) {
  const n = estilos.coberturas.layers.find((l) => l.id === 'relieve-nitido');
  const f = n ? Math.min(1, fuerza(n, Z)) : 0;
  if (f < 0.95) mal(`coberturas: el relieve nítido pinta ${f.toFixed(2)} a z${Z} (≥ 0,95: sus clases son planas, el relieve da la forma)`);
  else console.log(`coberturas: relieve nítido ${f.toFixed(2)} a z${Z}`);
}
// Grabado: los trazos llegan a z6 (a z7 la tesela va ×2 y no ×4; scripts/prueba-grabado-trazos.py mide su trama).
if ((estilos.grabado.sources['img-grabado']?.maxzoom ?? 0) < 6) mal('grabado: img-grabado sin el nivel z6 (a z7 los trazos salen ×4)');

// La orilla de someras de la cobertura recibe el agua (a=) y el mar del estilo junto a la costa (m=) en todos los estilos
// gráficos; en los de luces, ninguna (16-11: la fusión con la noche perdió el argumento del agua y «documental» volvió a
// tener aros oscuros y borrosos en la bahía de Nueva York, nitidez 6,49 < 6,5; tsc no lo ve: los dos son cadenas opcionales).
for (const id of ['atlas', 'documental', 'geopolitico', 'realista', 'videojuego', 'minimal', 'noche', 'hipsometrico', 'grabado',
  'coberturas', 'luces', 'noche-dramatica']) {
  const e = await construirEstilo(id, {idioma: 'es', relieve: true, rios: true, globo: false, luzRelieve: true});
  const url = e.sources['cobertura-suelo']?.tiles?.[0] ?? '';
  const luces = id === 'luces' || id === 'noche-dramatica';
  if (!url) mal(`${id}: sin fuente de cobertura del suelo`);
  else if (luces ? /[?&](a|m)=/.test(url) : !/[?&]a=/.test(url) || !/[?&]m=/.test(url))
    mal(`${id}: la orilla de la cobertura ${luces ? 'no debe llevar someras' : 'necesita agua (a=) y mar junto a la costa (m=)'}: ${url}`);
}
console.log('Orilla de la cobertura: agua y mar del estilo en los gráficos, sin someras en los de luces');

// «Tierra» a escala de calle (17-11): su suelo es la foto real con la cobertura de foto; el plano de ciudad no pone su tierra
// opaca encima (la selva del Congo a z14–17 era una lámina gris verdosa, luz 0,57 frente a 0,18 de la foto real del sitio, y
// el Sahara de Tamanrasset un plano gris sin arena). Las ciudades siguen siendo plano; el atlas conserva su suelo de carta.
{
  const conCiudad = async (id) => construirEstilo(id, {idioma: 'es', relieve: true, rios: true, globo: false, luzRelieve: true, ciudad: true});
  const t = await conCiudad('tierra'), a = await conCiudad('atlas');
  const capa = (e, x) => e.layers.find((l) => l.id === x);
  if (capa(t, 'plano-suelo') || capa(t, 'plano-mar')) mal('tierra: el plano de ciudad pone su tierra opaca sobre la foto');
  if (!capa(t, 'plano-usos')) mal('tierra: sin usos urbanos del plano (las ciudades siguen siendo plano)');
  const opCob = aZoom(capa(t, 'plano-cobertura')?.paint?.['fill-opacity'], 16, 1);
  if (!(opCob <= 0.3)) mal(`tierra: bosques y prados de OSM a ${opCob} sobre la foto (≤ 0,3)`);
  if (!capa(a, 'plano-suelo')) mal('atlas: el plano perdió su suelo de carta');
  console.log(`Tierra a escala de calle: sin suelo opaco del plano, bosques de OSM a ${opCob}`);
}

// ── 2) Barrido a z10 con el detector ─────────────────────────────────────────────────────────────────────────────
if (!args.includes('--sin-navegador')) {
  const r = spawnSync('node', [join(RAIZ, 'scripts/qa/cazar.mjs'), '--global', `--puerto=${opcion('puerto', 6000 + (process.pid % 1000) * 7 + 3)}`,
    '--sin-hojas', `--informe=${join(tmp, 'informe')}`], {cwd: RAIZ, encoding: 'utf8', timeout: 30 * 60000,
    env: {...process.env, EE_GLOBAL_T: '4', EE_GLOBAL_ESTILOS: ESTILOS.join(','), EE_GLOBAL_SITIOS: 'selva-congo,marsella,nueva-york,cusco'}});
  const salidaCazar = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  const baches = salidaCazar.split('\n').filter((l) => /MAL .*BACHE|\[alta\] BACHE/.test(l));
  if (r.status === null) mal('el cazador no terminó en 30 min');
  if (baches.length) mal(`borrón/bache a z10:\n  ${baches.join('\n  ')}`);
  else if (!/24 fotogramas/.test(salidaCazar)) mal(`el cazador no midió los 24 fotogramas:\n${salidaCazar.slice(-1500)}`);
  else console.log('Barrido a z10 (6 estilos × 4 sitios): sin baches');
  // Escala de continente (16-11, encargo estilos-z6): coberturas (lámina verde lisa en la selva), grabado (trama de sello en
  // Cusco) y satélite (el borde de la plataforma continental de EOX en Nueva York) a z6 en los mismos 4 sitios.
  const r6 = spawnSync('node', [join(RAIZ, 'scripts/qa/cazar.mjs'), '--global', `--puerto=${opcion('puerto', 6000 + (process.pid % 1000) * 7 + 3)}`,
    '--sin-hojas', `--informe=${join(tmp, 'informe-z6')}`], {cwd: RAIZ, encoding: 'utf8', timeout: 30 * 60000,
    env: {...process.env, EE_GLOBAL_T: '1', EE_GLOBAL_ESTILOS: 'coberturas,grabado,satelite', EE_GLOBAL_SITIOS: 'selva-congo,marsella,nueva-york,cusco'}});
  const salida6 = `${r6.stdout ?? ''}${r6.stderr ?? ''}`;
  const baches6 = salida6.split('\n').filter((l) => /MAL .*BACHE|\[alta\] BACHE/.test(l));
  if (r6.status === null) mal('el cazador a z6 no terminó en 30 min');
  if (baches6.length) mal(`bache a z6:\n  ${baches6.join('\n  ')}`);
  else if (!/12 fotogramas/.test(salida6)) mal(`el cazador a z6 no midió los 12 fotogramas:\n${salida6.slice(-1500)}`);
  else console.log('Barrido a z6 (coberturas, grabado y satélite × 4 sitios): sin baches');
}
console.log(fallos ? `${fallos} fallos` : 'TODO BIEN: estilos de imagen nítidos a escala de región');
process.exit(fallos ? 1 : 0);
