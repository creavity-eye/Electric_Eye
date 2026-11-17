#!/usr/bin/env node
// El agua y la costa salen igual en cualquier GPU (16-11, render del PC del usuario: RTX 4050, ANGLE Direct3D 11). El golfo
// de Urabá del reel Necoclí → ISS salía en el PC con una cuadrícula de recuadros claros de esquinas redondeadas sobre el mar
// (t16,7–17,5 y t37,0–37,4) que SwiftShader no pinta, ni suelto ni en secuencia. Lo que el agua viva (src/agua-viva.ts) y
// la costa viva (src/costa-viva.ts) hacían distinto según la GPU, y que esta prueba cierra:
//  1. Leían sus texturas de DATOS (profundidad GEBCO, distancia a la orilla, color por región) con texture() y les ponían
//     el filtro con texParameteri sobre texturas que son de MapLibre: su caché seguía diciendo «mipmap», la piscina las
//     reciclaba como foto y src/filtrado.ts les pone anisotropía 16 (solo si la tarjeta la tiene); en Direct3D 11 ANGLE usa
//     el filtro anisótropo (con mipmaps) en cuanto la anisotropía pasa de 1, diga lo que diga el filtro de reducción.
//     Ahora: objetos muestreador propios (sin tocar la textura) y textureLod(…, 0).
//  2. Derivadas (fwidth) después de un discard: indefinidas en GLSL ES; cada GPU las resuelve a su manera.
//  3. pow con base que puede ser negativa (1 − x mar adentro, 1 − N·V por redondeo): NaN en Direct3D, no en SwiftShader.
// Comprueba (a) sin navegador, en el código de los dos sombreadores, que nada de eso vuelve; y (b) en SwiftShader, con la
// GPU de Direct3D EMULADA (mipmaps en toda textura con mipmaps a la que se pide LINEAR —lo que hace el filtro anisótropo—; pow de un negativo =
// NaN; min/max/clamp que devuelven el operando que no es NaN), que t17 y t37 del reel salen iguales que sin emular y que
// ninguna capa cambia el filtro de una textura con mipmaps. Con el código del 16-11 (b) da diferencias (media 0,46, p99 4
// en t17) y 237 cambios de filtro.
// (c) 17-11, render del PC 1129 con b6f7f485d: la cuadrícula SEGUÍA y no era la GPU sino el DATO. El PC no tiene GEBCO_2025
// local y el servidor caía a la batimetría de AWS, cuyos mares someros junto a la costa son el agua de SRTM (−1…−6 m con un
// patrón de ~3 píxeles; el golfo a 2,4 m de fondo medio frente a 22,8 de GEBCO). Con un servidor sin GEBCO local, SwiftShader
// pinta la MISMA cuadrícula que la RTX 4050 (EE_BATIMETRIA_RESPALDO=aws: diferencia en el agua 12–19 niveles, textura ×2 la
// de GEBCO; el PC 12–21 y ×2,1–2,4). Con el respaldo de NOAA (ETOPO 2022, servidor/gebco-teselas.mjs) el golfo sale como
// con GEBCO: < 5 niveles y textura ≤ ×1,3. En main el respaldo por defecto era AWS y esta parte falla.
// Uso: node scripts/prueba-agua-gpu.mjs [puerto] [--estatica]
import {spawn} from 'node:child_process';
import {readFileSync, mkdirSync, mkdtempSync, readdirSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = process.env.EE_RAIZ_PRUEBA ?? join(dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };

// ── (a) Código de los sombreadores ──
const frag = (archivo) => {
  const s = readFileSync(join(RAIZ, archivo), 'utf8');
  const i = s.indexOf('const FRAG = `');
  const glsl = s.slice(i, s.indexOf('\n}`;', i) + 3);
  // Sin comentarios (hablan de discard, fwidth y pow) para leer solo el código.
  return {todo: s, glsl, codigo: glsl.replace(/\/\/[^\n]*/g, '')};
};
/** Primer argumento de cada llamada a `fn(` (hasta la coma de primer nivel). */
const primerosArgumentos = (src, fn) => {
  const out = [];
  const re = new RegExp(`(?<![A-Za-z_0-9])${fn}\\(`, 'g');
  for (let m; (m = re.exec(src));) {
    let n = 0, j = m.index + m[0].length, a = '';
    for (; j < src.length; j++) {
      const ch = src[j];
      if (ch === '(') n++;
      else if (ch === ')') { if (!n) break; n--; } else if (ch === ',' && !n) break;
      a += ch;
    }
    out.push(a.trim());
  }
  return out;
};
const DATOS = {'src/agua-viva.ts': ['u_image', 'u_costa', 'u_colorAgua'], 'src/costa-viva.ts': ['u_costa']};
for (const [archivo, muestras] of Object.entries(DATOS)) {
  const {todo, glsl, codigo} = frag(archivo);
  for (const u of muestras) {
    const n = (codigo.match(new RegExp(`(?<![A-Za-z])texture\\(\\s*${u}\\b`, 'g')) ?? []).length;
    ok(n === 0 && new RegExp(`textureLod\\(\\s*${u}\\b`).test(codigo), `${archivo}: ${u} se lee con textureLod(…, 0), nunca con texture() (${n} lecturas implícitas)`);
  }
  const main = codigo.slice(codigo.lastIndexOf('void main()'));
  const iDiscard = main.indexOf('discard');
  const tras = iDiscard < 0 ? '' : main.slice(iDiscard);
  const derivadas = (tras.match(/\b(fwidth|dFdx|dFdy)\s*\(/g) ?? []).length;
  ok(iDiscard > 0 && derivadas === 0, `${archivo}: ninguna derivada después del primer discard (${derivadas})`);
  const bases = primerosArgumentos(codigo, 'pow');
  const malas = bases.filter((b) => !/^(max|abs|clamp)\(/.test(b) && !/^nh$/.test(b));
  ok(bases.length > 0 && malas.length === 0, `${archivo}: toda base de pow es ≥ 0 por construcción (${bases.length} pow; sin garantía: ${malas.join(' · ') || 'ninguna'})`);
  // Fuera del sombreador: sin texParameteri sobre texturas de MapLibre (solo la del color del agua, que es nuestra).
  const js = todo.replace(glsl, '');
  const tp = (js.match(/texParameteri\(/g) ?? []).length;
  const propios = archivo.endsWith('agua-viva.ts') ? 4 : 0;
  ok(tp === propios && /bindSampler\(/.test(js) && /soltarMuestreadores\(/.test(js),
    `${archivo}: muestreadores propios y sin texParameteri sobre texturas ajenas (${tp - propios} de más)`);
}

// ── (b) SwiftShader con Direct3D 11 emulado ──
const EMULA = `(() => {
  const P = WebGL2RenderingContext.prototype;
  // Filtro anisótropo de Direct3D 11: usa los mipmaps aunque el filtro de reducción diga LINEAR.
  const conMip = new WeakSet();
  const gen = P.generateMipmap;
  P.generateMipmap = function (t) { const tx = this.getParameter(this.TEXTURE_BINDING_2D); if (tx) conMip.add(tx); return gen.call(this, t); };
  const tp = P.texParameteri;
  P.texParameteri = function (t, p, v) {
    if (p === 0x2801 && v === 0x2601) { const tx = this.getParameter(this.TEXTURE_BINDING_2D); if (tx && conMip.has(tx)) { globalThis.eeFiltroTocado = (globalThis.eeFiltroTocado ?? 0) + 1; v = 0x2703; } }
    return tp.call(this, t, p, v);
  };
  // Aritmética de HLSL: pow(x < 0, y) = NaN; min/max/clamp devuelven el operando que no es NaN.
  const NAN = 'uintBitsToFloat(0x7fc00000u)';
  let ayuda = '';
  for (const T of ['float', 'vec2', 'vec3', 'vec4']) {
    ayuda += '\\n' + T + ' maxD(' + T + ' a, ' + T + ' b) { return mix(mix(max(a, b), a, isnan(b)), b, isnan(a)); }'
      + '\\n' + T + ' minD(' + T + ' a, ' + T + ' b) { return mix(mix(min(a, b), a, isnan(b)), b, isnan(a)); }'
      + '\\n' + T + ' clampD(' + T + ' x, ' + T + ' a, ' + T + ' b) { return minD(maxD(x, a), b); }'
      + '\\n' + T + ' powD(' + T + ' x, ' + T + ' y) { return mix(pow(abs(x), y), ' + T + '(' + NAN + '), ' + (T === 'float' ? 'x < 0.0' : 'lessThan(x, ' + T + '(0.0))') + '); }';
    if (T !== 'float') ayuda += '\\n' + T + ' maxD(' + T + ' a, float b) { return maxD(a, ' + T + '(b)); }'
      + '\\n' + T + ' minD(' + T + ' a, float b) { return minD(a, ' + T + '(b)); }'
      + '\\n' + T + ' clampD(' + T + ' x, float a, float b) { return clampD(x, ' + T + '(a), ' + T + '(b)); }';
  }
  const ss = P.shaderSource;
  P.shaderSource = function (sh, src) {
    if (/#version 300 es/.test(src) && /out vec4 fragColor;/.test(src) && /u_modoCosta|u_paso/.test(src)) {
      src = src.replace(/(?<![A-Za-z_0-9])max\\(/g, 'maxD(').replace(/(?<![A-Za-z_0-9])min\\(/g, 'minD(')
        .replace(/(?<![A-Za-z_0-9])clamp\\(/g, 'clampD(').replace(/(?<![A-Za-z_0-9])pow\\(/g, 'powD(')
        .replace('out vec4 fragColor;', 'out vec4 fragColor;' + ayuda + '\\n');
      globalThis.eeSombreadoresEmulados = (globalThis.eeSombreadoresEmulados ?? 0) + 1;
    }
    return ss.call(this, sh, src);
  };
})();`;

if (!process.argv.includes('--estatica')) {
  const {chromium} = await import('playwright-core');
  const PUERTO = Number(process.argv.find((a) => /^\d+$/.test(a))) || 9351;
  const SAL = join(RAIZ, '.tmp/prueba-agua-gpu');
  mkdirSync(SAL, {recursive: true});
  const servir = (puerto, env = {}) => spawn('npx', ['vite', 'preview', '--port', String(puerto), '--strictPort', '--host', '127.0.0.1'],
    {cwd: RAIZ, stdio: 'ignore', detached: true, env: {...process.env, ...env}});
  // (c) Datos grandes sin GEBCO local: los de siempre por enlace, menos la batimetría (gebco, gebco-noaa, gebco-aws), que el
  // servidor tiene que buscar como en un PC recién instalado.
  const {rutaDatosGrandes} = await import(join(RAIZ, 'servidor/datos-grandes.mjs'));
  const base = rutaDatosGrandes('hiperreal');
  const sinGebco = mkdtempSync(join(tmpdir(), 'sin-gebco-'));
  for (const n of readdirSync(base)) if (!/^gebco/.test(n)) symlinkSync(join(base, n), join(sinGebco, n));
  const srvs = [servir(PUERTO), servir(PUERTO + 1, {EE_DATOS_GRANDES: sinGebco}),
    servir(PUERTO + 2, {EE_DATOS_GRANDES: sinGebco, EE_BATIMETRIA_RESPALDO: 'aws'})];
  let nav;
  try {
    for (const pu of [PUERTO, PUERTO + 1, PUERTO + 2]) {
      let listo = false;
      for (let i = 0; i < 240 && !listo; i++) {
        listo = await fetch(`http://127.0.0.1:${pu}/render.html`).then((r) => r.ok).catch(() => false);
        if (!listo) await new Promise((r) => setTimeout(r, 500));
      }
      if (!listo) throw new Error(`vite preview no respondió en ${pu} (¿falta npm run build?)`);
    }
    nav = await chromium.launch({executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
    const p0 = JSON.parse(readFileSync(join(RAIZ, 'scripts/cine-graficos/proyectos/necocli-iss.16x9.json'), 'utf8'));
    const p = {...p0, ancho: 640, alto: 360};
    const TS = [17, 37];
    const pasada = async (emular, puerto = PUERTO, ts = TS) => {
      const pag = await nav.newPage({viewport: {width: 800, height: 600}});
      if (emular) await pag.addInitScript(EMULA);
      const errores = [];
      pag.on('console', (m) => { if (m.type() === 'error' && /agua-viva|costa-viva|ERROR: 0:/.test(m.text())) errores.push(m.text().slice(0, 200)); });
      await pag.goto(`http://127.0.0.1:${puerto}/render.html`, {waitUntil: 'load', timeout: 180000});
      await pag.waitForFunction(() => typeof window.eeFotosCritico === 'function', null, {timeout: 180000});
      const fotos = await pag.evaluate(([pp, a, t]) => window.eeFotosCritico(pp, a, t, true), [p, p.ancho, ts]);
      const est = await pag.evaluate(() => ({tocado: globalThis.eeFiltroTocado ?? 0, emulados: globalThis.eeSombreadoresEmulados ?? 0}));
      await pag.close();
      return {fotos: fotos.map((f) => Buffer.from(f.url.split(',')[1], 'base64')), ...est, errores};
    };
    const normal = await pasada(false);
    const d3d = await pasada(true);
    ok(d3d.emulados >= 2 && !d3d.errores.length, `Direct3D emulado en los sombreadores del agua y la costa (${d3d.emulados}; errores: ${d3d.errores.join(' | ') || 'ninguno'})`);
    ok(d3d.tocado === 0, `ninguna capa cambia el filtro de una textura con mipmaps (${d3d.tocado} cambios; el 16-11: 237)`);
    // Diferencia por píxel con python (PNG): media y p99 del máximo de canal.
    const {execFileSync} = await import('node:child_process');
    TS.forEach((t, i) => {
      const a = join(SAL, `normal-t${t}.png`), b = join(SAL, `d3d-t${t}.png`);
      writeFileSync(a, normal.fotos[i]);
      writeFileSync(b, d3d.fotos[i]);
      const [media, p99] = execFileSync('python3', ['-c', `import sys, numpy as np; from PIL import Image
a = np.asarray(Image.open(sys.argv[1]).convert('RGB'), float); b = np.asarray(Image.open(sys.argv[2]).convert('RGB'), float)
d = np.abs(a - b).max(2); print(d.mean(), np.percentile(d, 99))`, a, b], {encoding: 'utf8'}).trim().split(/\s+/).map(Number);
      ok(media < 0.05 && p99 <= 1, `t${t}: con Direct3D emulado el fotograma es el mismo (diferencia media ${media.toFixed(3)} < 0,05, p99 ${p99} ≤ 1)`);
    });
    // (c) Sin GEBCO local. ¿Hay red para el respaldo? (NOAA y AWS se bajan a la carpeta temporal.)
    const red = await fetch('https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer?f=json',
      {signal: AbortSignal.timeout(20000)}).then((r) => r.ok).catch(() => false);
    if (!red) {
      console.log('AVISO sin red para NOAA: la parte (c), sin GEBCO local, no se ha podido comprobar');
    } else {
      const respaldo = await pasada(false, PUERTO + 1);
      const aws = await pasada(false, PUERTO + 2);
      // Golfo (t17 y t37): agua = azul > rojo en el fotograma con GEBCO, erosionada 3 px. Diferencia media con GEBCO en el
      // agua y textura (diferencia de gaussianas 1,2–5 px) relativa a la de GEBCO.
      const CAJAS = {17: [60, 30, 300, 140], 37: [150, 10, 450, 120]};
      const medir = (a, b, caja) => execFileSync('python3', ['-c', `import sys, json, numpy as np; from PIL import Image; from scipy import ndimage as nd
x0, y0, x1, y1 = json.loads(sys.argv[3])
g = np.asarray(Image.open(sys.argv[1]).convert('RGB'), float)[y0:y1, x0:x1]; a = np.asarray(Image.open(sys.argv[2]).convert('RGB'), float)[y0:y1, x0:x1]
agua = nd.binary_erosion(g[..., 2] > g[..., 0] + 3, iterations=3)
dog = lambda z: nd.gaussian_filter(z, 1.2) - nd.gaussian_filter(z, 5)
print(np.abs(a - g).max(2)[agua].mean(), dog(a.mean(2))[agua].std() / max(dog(g.mean(2))[agua].std(), 1e-6), agua.sum())`, a, b, JSON.stringify(caja)],
        {encoding: 'utf8'}).trim().split(/\s+/).map(Number);
      TS.forEach((t, i) => {
        const g = join(SAL, `normal-t${t}.png`), r = join(SAL, `respaldo-t${t}.png`), w = join(SAL, `aws-t${t}.png`);
        writeFileSync(r, respaldo.fotos[i]);
        writeFileSync(w, aws.fotos[i]);
        const [dr, tr, n] = medir(g, r, CAJAS[t]), [dw, tw] = medir(g, w, CAJAS[t]);
        ok(n > 5000 && dw > 8 && tw > 1.6, `t${t}: el respaldo de AWS reproduce la cuadrícula del PC (agua ${dw.toFixed(1)} niveles > 8, textura ×${tw.toFixed(2)} > 1,6)`);
        ok(dr < 5 && tr < 1.3, `t${t}: sin GEBCO local el golfo sale como con GEBCO (agua ${dr.toFixed(1)} niveles < 5, textura ×${tr.toFixed(2)} < 1,3)`);
      });
    }
  } catch (e) {
    console.error('prueba-agua-gpu:', e?.message ?? e); fallos++;
  } finally {
    await nav?.close().catch(() => {});
    for (const srv of srvs) try { process.kill(-srv.pid); } catch { /* ya cerrado */ }
  }
}
console.log(fallos ? `FALLO (${fallos})` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
