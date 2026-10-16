#!/usr/bin/env node
// Genera servidor/catalogo3d.json (el catálogo de piezas 3D para el chat y el MCP) a partir de src/catalogo3d.ts, la
// misma fuente que usan el editor y el render: así el servidor nunca promete una pieza que el mapa no sabe construir.
// Empaqueta el TS con esbuild (viene con Vite), lo importa en Node (sin construir ningún modelo: solo los datos) y
// escribe la lista plana más el índice de nombres. Lo llaman `npm run build` y el MCP al arrancar si la copia es más
// vieja que las fuentes. Uso: node scripts/generar-catalogo3d.mjs [--comprobar]
//   --comprobar: no escribe; sale con código 1 si la copia no coincide con las fuentes.
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = join(RAIZ, 'servidor', 'catalogo3d.json');

export const generarCatalogo = async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ee-catalogo-'));
  const archivo = join(dir, 'catalogo.mjs');
  try {
    // three se resuelve desde node_modules del proyecto (external + nodePaths no basta en ESM: se empaqueta entero).
    await build({entryPoints: [join(RAIZ, 'src', 'catalogo3d.ts')], bundle: true, format: 'esm', platform: 'neutral',
      outfile: archivo, logLevel: 'error', mainFields: ['module', 'main'], absWorkingDir: RAIZ});
    const m = await import(pathToFileURL(archivo).href);
    const piezas = m.catalogo3d();
    if (m.claveRepetidas.length) throw new Error(`Claves repetidas en el catálogo 3D: ${m.claveRepetidas.join(', ')}`);
    return {
      aviso: 'Generado por scripts/generar-catalogo3d.mjs desde src/catalogo3d.ts: no editar a mano.',
      piezas: piezas.map(m.fichaPlana),
      indice: m.indiceNombres(),
      paises: m.NOMBRES_PAIS,
      legado: m.SINONIMOS_LEGADO,
    };
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const datos = await generarCatalogo();
  const json = `${JSON.stringify(datos, null, 1)}\n`;
  if (process.argv.includes('--comprobar')) {
    let antes = '';
    try {
      antes = readFileSync(SALIDA, 'utf8');
    } catch { /* sin copia */ }
    if (antes !== json) {
      console.error('servidor/catalogo3d.json no coincide con src/catalogo3d.ts: ejecuta node scripts/generar-catalogo3d.mjs');
      process.exit(1);
    }
    console.log(`Catálogo 3D al día: ${datos.piezas.length} piezas.`);
  } else {
    writeFileSync(SALIDA, json);
    console.log(`servidor/catalogo3d.json: ${datos.piezas.length} piezas, ${Object.keys(datos.indice).length} nombres.`);
  }
}
