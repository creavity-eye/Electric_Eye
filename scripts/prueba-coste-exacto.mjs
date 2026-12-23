#!/usr/bin/env node
// Coste del render con la MISMA imagen (16-11, pulido final; regla «lo que no se ve no se calcula»). Sin navegador.
// La llama del despegue (1419 ms sola, 1805 con carga; límite 1500 en scripts/prueba-llama-natural.mjs) y el agua hiperreal
// (×2,05 la tierra con carga; límite ×2 en scripts/prueba-agua-viva.mjs) estaban al límite. Se bajan saltando trabajo
// cuyo resultado ya se sabe, nunca aproximándolo. Esta prueba exige que esos saltos estén y que sean EXACTOS:
//  1. Bocanadas (DENS_GLSL, src/efectos-ataque.ts): eeDensHasta devuelve 0 sin calcular el resto solo donde la densidad
//     real no llega al umbral de descarte del que llama; en cualquier otro punto devuelve la densidad de siempre. Se
//     comprueba con el ruido portado a float32 en 400 000 muestras (cota nunca violada, valor idéntico) y que las
//     bocanadas (src/mision-starship.ts) y particulas() usen el umbral de su propio descarte.
//  2. Llama (src/llama-incandescente.ts): el descarte temprano usa la cota del borde con los ruidos en [0, 1) y solo
//     descarta donde el cuerpo da 0 (sin alfa ni color: nada que mezclar); comprobado con el mismo port.
//  3. Agua (src/agua-viva.ts): las 8 lecturas del relieve, las vetas, la pluma, el fondo y los «slicks» solo se saltan
//     donde su peso es 0 (o su mezcla no cambia un bit en float32), y el descarte sin cobertura repite la expresión de
//     «abierto».
// Con el código anterior falla (no había cotas ni saltos).
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (f) => readFileSync(join(RAIZ, f), 'utf8');
let fallos = 0;
const ok = (c, m) => { console.log(`${c ? '✓' : '✗'} ${m}`); if (!c) fallos++; };
const f32 = Math.fround;
const fract = (x) => f32(x - Math.floor(x));
const mix = (a, b, t) => f32(a * (1 - t) + b * t);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ── Port del ruido de las bocanadas (RUIDO_GLSL) en float32 ──
const eeH3 = (x, y, z) => {
  let a = fract(f32(x * 0.3183099 + 0.1)) * 17, b = fract(f32(y * 0.3183099 + 0.1)) * 17, c = fract(f32(z * 0.3183099 + 0.1)) * 17;
  a = f32(a); b = f32(b); c = f32(c);
  return fract(f32(f32(a * b * c) * f32(a + b + c)));
};
const eeVn = (x, y, z) => {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const h = (dx, dy, dz) => eeH3(ix + dx, iy + dy, iz + dz);
  return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), fx), mix(h(0, 1, 0), h(1, 1, 0), fx), fy),
    mix(mix(h(0, 0, 1), h(1, 0, 1), fx), mix(h(0, 1, 1), h(1, 1, 1), fx), fy), fz);
};
const eeFbm = (x, y, z) => {
  let s = 0, a = 0.5;
  for (let k = 0; k < 4; k++) { s += a * eeVn(x, y, z); x = x * 2.03 + 1.7; y = y * 2.03 + 9.2; z = z * 2.03 + 3.1; a *= 0.5; }
  return f32(s / 0.9375);
};
/** La densidad de siempre (src/efectos-ataque.ts y src/mision-starship.ts hasta el 16-11). */
const eeDens = (qx, qy, z) => {
  const wx = (eeVn(qx * 1.2, qy * 1.2, z) - 0.5) * 0.45, wy = (eeVn(qx * 1.2 + 5.2, qy * 1.2 + 5.2, z + 1.3) - 0.5) * 0.45;
  let n = eeFbm((qx + wx) * 1.35, (qy + wy) * 1.35, z);
  const b = 1 - Math.abs(2 * eeFbm((qx - wx) * 2.6, (qy - wy) * 2.6, z + 4) - 1);
  n = mix(n, b, 0.35);
  return clamp((1 - (qx * qx + qy * qy)) * 1.5 + (n - 0.5) * 1.6 - 0.3, 0, 1);
};
/** Lo que hace eeDensHasta (la misma lógica que DENS_GLSL). */
const eeDensHasta = (qx, qy, z, umbral) => {
  const base = (1 - (qx * qx + qy * qy)) * 1.5 - 0.3;
  if (base + 0.8 < umbral - 1e-4) return [0, 'radio'];
  const wx = (eeVn(qx * 1.2, qy * 1.2, z) - 0.5) * 0.45, wy = (eeVn(qx * 1.2 + 5.2, qy * 1.2 + 5.2, z + 1.3) - 0.5) * 0.45;
  let n = eeFbm((qx + wx) * 1.35, (qy + wy) * 1.35, z);
  if (base + (0.65 * n - 0.15) * 1.6 < umbral - 1e-4) return [0, 'fbm'];
  const b = 1 - Math.abs(2 * eeFbm((qx - wx) * 2.6, (qy - wy) * 2.6, z + 4) - 1);
  n = mix(n, b, 0.35);
  return [clamp((1 - (qx * qx + qy * qy)) * 1.5 + (n - 0.5) * 1.6 - 0.3, 0, 1), 'entera'];
};

// 1. Bocanadas.
{
  const ea = leer('src/efectos-ataque.ts'), ms = leer('src/mision-starship.ts');
  const dens = ea.slice(ea.indexOf('export const DENS_GLSL'), ea.indexOf('`;', ea.indexOf('export const DENS_GLSL')));
  ok(/if \(base \+ 0\.8 < umbral - 1e-4\) return 0\.0;/.test(dens) && /if \(base \+ \(0\.65 \* n - 0\.15\) \* 1\.6 < umbral - 1e-4\) return 0\.0;/.test(dens),
    'DENS_GLSL: cota por el radio y cota tras la primera fBm (las que comprueba el port)');
  ok(/float eeDens\(vec2 q, float z\) \{ return eeDensHasta\(q, z, 0\.0\); \}/.test(dens), 'eeDens = eeDensHasta con umbral 0 (solo salta lo que da 0)');
  ok(!/float eeDens\(vec2 q, float z\) \{\n/.test(ea) && !/float eeDens\(vec2 q, float z\) \{\n/.test(ms), 'ninguna copia vieja de eeDens sin cotas');
  // Con las partículas suaves (src/particulas-suaves.ts, 23-12) la densidad se erosiona `ero` junto a la superficie y la
  // opacidad lleva el fundido `suave`: el umbral sigue siendo exactamente el del descarte (d − ero < 0,003 / (a·suave)).
  ok(/eeDensHasta\(q, z, ero \+ 0\.003 \/ max\(vC\.a \* suave, 1e-6\)\);\s*float av = vC\.a \* max\(d - ero, 0\.0\) \* suave;\s*if \(av < 0\.003\) discard;/.test(ms),
    'bocanadas: el umbral de eeDensHasta es el de su descarte (av = a·(d − ero)·suave < 0,003)');
  ok(/eeDensHasta\(q, z, 0\.002 \+ ero\);\s*float de = d - ero;\s*if \(de <= 0\.002\) discard;/.test(ea),
    'particulas(): el umbral de eeDensHasta es el de su descarte (d − ero ≤ 0,002)');
  let viola = 0, distinto = 0, saltos = {radio: 0, fbm: 0, entera: 0}, n = 0;
  let semilla = 12345;
  const azar = () => ((semilla = (semilla * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < 400000; i++) {
    const qx = azar() * 2.8 - 1.4, qy = azar() * 2.8 - 1.4, z = azar() * 60;
    const umbral = i % 3 === 0 ? 0 : i % 3 === 1 ? 0.002 : 0.003 / (0.003 + azar());
    const real = eeDens(qx, qy, z);
    const [v, como] = eeDensHasta(qx, qy, z, umbral);
    saltos[como]++; n++;
    if (como !== 'entera' && real > 0 && real >= umbral) viola++; // el que llama habría descartado o recibido 0
    if (como === 'entera' && v !== real) distinto++;
  }
  ok(viola === 0, `cota exacta: ningún salto donde la densidad real llega al umbral (${viola} de ${n})`);
  ok(distinto === 0, `donde no salta, el mismo valor bit a bit (${distinto} distintos)`);
  ok(saltos.radio + saltos.fbm > 0.2 * n, `se salta trabajo: ${(100 * saltos.radio / n).toFixed(1)} % sin ruido y ${(100 * saltos.fbm / n).toFixed(1)} % con 6 de 10 ruidos`);
}

// 2. Llama.
{
  const ll = leer('src/llama-incandescente.ts');
  ok(/if \(uOp == 0\.0 \|\| vF \+ 0\.685 \* rug < 0\.18 - 1e-4\) discard;/.test(ll), 'llama: descarte sin ruido con la cota del borde (vF + 0,685·rug)');
  ok(/if \(vF \+ \(n - 0\.5\) \* 1\.15 \* rug \+ 0\.11 \* rug < 0\.18 - 1e-4\) discard;/.test(ll), 'llama: descarte tras la turbulencia con el grano fino acotado');
  ok(/float borde = vF \+ \(n - 0\.5\) \* 1\.15 \* rug \+ \(nf - 0\.5\) \* 0\.22 \* rug;\s*float cuerpo = smoothstep\(0\.18, 0\.5, borde\);/.test(ll),
    'llama: el cuerpo sigue siendo smoothstep(0,18, 0,5, borde) (la cota vale para esa fórmula)');
  ok(/MEZCLA_LUZ = \{blending: THREE\.CustomBlending, blendSrc: THREE\.OneFactor, blendDst: THREE\.OneMinusSrcAlphaFactor/.test(leer('src/efectos-ataque.ts')),
    'llama: mezcla premultiplicada (color 0 y alfa 0 no cambian el destino: descartar es lo mismo)');
  // La cota: con n, nf ∈ [0, 1), borde ≤ la cota; si la cota < 0,18 el cuerpo es 0.
  let viola = 0;
  for (let i = 0; i < 200000; i++) {
    const vF = Math.random(), rug = Math.random() * 1.2, n = Math.random(), nf = Math.random();
    const borde = vF + (n - 0.5) * 1.15 * rug + (nf - 0.5) * 0.22 * rug;
    const cuerpo = clamp((borde - 0.18) / 0.32, 0, 1);
    if ((vF + 0.685 * rug < 0.18 - 1e-4 || vF + (n - 0.5) * 1.15 * rug + 0.11 * rug < 0.18 - 1e-4) && cuerpo > 0) viola++;
  }
  ok(viola === 0, `llama: nunca se descarta un píxel con cuerpo (${viola})`);
}

// 3. Agua.
{
  const av = leer('src/agua-viva.ts');
  ok(/if \(prof < 18\.0 && u_modoCosta < 0\.5\) \{/.test(av), 'agua: las 8 lecturas del relieve solo con < 18 m de fondo y fuera del pase de costa');
  ok(/lejosOrilla = max\(lejosOrilla, lejosTierra \* smoothstep\(1\.0, 3\.0, prof\)\);/.test(av) && /float lejosOrilla = smoothstep\(8\.0, 18\.0, prof\);/.test(av),
    'agua: con ≥ 18 m, lejosOrilla ya es 1 (smoothstep(8, 18)) y lejosTierra no cambia nada');
  ok(/float veta = pVeta > 0\.0 && u_hayColor < 0\.5 \? fbm/.test(av), 'agua: vetas solo con peso y sin color por región');
  ok(/float pluma = prof < 45\.0 \?/.test(av), 'agua: pluma solo con < 45 m (1 − smoothstep(15, 45) = 0 más hondo)');
  ok(/float slick = verSlick > 0\.0 \?/.test(av), 'agua: «slicks» solo donde se ven (z ≥ 9,5)');
  // (17-11) Satélite e hiperreal al norte de 60° (u_fiel): sin fondo inventado; esa guarda se suma a la de la luz.
ok(/if \((?:u_fiel < 0\.999 && )?max\(max\(T\.r, T\.g\), T\.b\) > 1e-12\) \{/.test(av), 'agua: el fondo solo si llega su luz (T > 1e-12)');
  // T < 1e-12 no cambia un bit del cuerpo en float32 (mix = x·(1 − t) + y·t, cuerpo ≥ 1e-3, fondo ≤ 1).
  let cambia = 0;
  for (let i = 0; i < 100000; i++) {
    const x = f32(1e-3 + Math.random()), y = f32(Math.random()), t = f32(Math.random() * 1e-12);
    if (f32(f32(x * f32(1 - t)) + f32(y * t)) !== x || f32(x + f32(t * f32(y - x))) !== x) cambia++;
  }
  ok(cambia === 0, `agua: con T < 1e-12 la mezcla del fondo deja el cuerpo igual en float32 (${cambia} cambios)`);
  const abiertoP = av.match(/float abiertoP = ([\s\S]*?);\n/)?.[1].replace(/\s+/g, ' ');
  const abierto = av.match(/float abierto = ([\s\S]*?);/)?.[1].replace(/\s*\/\/[^\n]*/g, '').replace(/\s+/g, ' ').replace(' * regional', '');
  ok(abiertoP && abierto && abiertoP.replace(' * cerca', '') === abierto, 'agua: el descarte sin cobertura repite la expresión de «abierto» (× cerca, y cob en el pase de costa)');
}

// 5. Agua: variantes del sombreador por pase (30-11, puerta de la fusión 29). En SwiftShader una rama de uniforme se ejecuta
//    enmascarada aunque ningún píxel la tome (un descarte al principio costaba lo mismo que el agua entera), así que las ramas
//    que un pase no usa se quitan al compilar (#if EE_*). Cada #if debe envolver la MISMA condición de uniforme que sustituye,
//    y su #define salir de la misma cuenta que ese uniforme en render() (si no, una variante quitaría algo que se ve).
{
  const av = leer('src/agua-viva.ts');
  const envuelve = (def, cond) => new RegExp(`#if ${def}\\n\\s*${cond}`).test(av);
  ok(envuelve('EE_CARTA', String.raw`if \(u_carta > 0\.5\) \{`), 'agua: EE_CARTA envuelve la rama de carta (u_carta > 0,5)');
  ok(envuelve('EE_COSTA', String.raw`if \(u_modoCosta > 0\.5\) \{`), 'agua: EE_COSTA envuelve el pase de costa (u_modoCosta > 0,5)');
  ok(envuelve('EE_ORILLA', String.raw`if \(wFoto > 0\.0\) \{`) && /float wFoto = u_orillaPlano \* smoothstep/.test(av), 'agua: EE_ORILLA envuelve el agua fiel hasta la orilla (wFoto = u_orillaPlano · …)');
  ok(/#if EE_COLOR\n\s*float veta = 0\.0;[^\n]*\n#else\n\s*float veta = pVeta > 0\.0 && u_hayColor < 0\.5 \?/.test(av), 'agua: EE_COLOR solo quita las vetas que u_hayColor = 1 ya apagaba');
  ok(/#if EE_SLICK\n\s*float slick = verSlick > 0\.0 \?[^\n]*\n#else\n\s*float slick = 0\.0;/.test(av) && /float verSlick = smoothstep\(9\.5, 12\.0, u_zoom\);/.test(av),
    'agua: EE_SLICK solo quita los «slicks» con verSlick = 0 (zoom ≤ 9,5)');
  // Los #define, con las mismas cuentas que los uniformes.
  ok(/#define EE_CARTA \$\{this\.carta \? 1 : 0\}/.test(av) && /gl\.uniform1f\(u\.u_carta, this\.carta \? 1 : 0\)/.test(av), 'agua: EE_CARTA = u_carta (this.carta)');
  ok(/#define EE_COLOR \$\{colorAgua\.listo \? 1 : 0\}/.test(av) && /gl\.uniform1f\(u\.u_hayColor, colorAgua\.listo \? 1 : 0\)/.test(av), 'agua: EE_COLOR = u_hayColor (colorAgua.listo)');
  ok(/#define EE_SLICK \$\{Math\.fround\(zoomV\) > 9\.5 \? 1 : 0\}/.test(av) && /const zoomV = map\.getZoom\(\);/.test(av) && /gl\.uniform1f\(u\.u_zoom, zoom\);/.test(av) && /const zoom = map\.getZoom\(\);/.test(av),
    'agua: EE_SLICK con el mismo zoom en float32 que u_zoom');
  const wC = av.match(/const wCosta = (.*);/)?.[1], wCV = av.match(/const wCostaV = (.*);/)?.[1];
  ok(wC && wCV && wCV.replace(/gestorCostaV/g, 'gestorCosta').replace(/zoomV/g, 'zoom') === wC && /#define EE_COSTA \$\{wCostaV > 0 && gestorCostaV \? 1 : 0\}/.test(av)
    && /if \(wCosta > 0 && gestorCosta\) \{\n\s*gl\.uniform1f\(u\.u_modoCosta, 1\);/.test(av), 'agua: EE_COSTA = el pase de costa de este render (misma cuenta de wCosta)');
  ok(/const orillaV = this\.sobrePlano \? pesoAguaCalle\(mPx\) : 0;/.test(av) && /gl\.uniform1f\(u\.u_orillaPlano, this\.sobrePlano \? pesoAguaCalle\(mPx\) : 0\);/.test(av)
    && /#define EE_ORILLA \$\{Math\.fround\(orillaV\) > 0 \? 1 : 0\}/.test(av), 'agua: EE_ORILLA = u_orillaPlano > 0 (float32)');
  ok(/const clave = `\$\{sd\.variantName\}\|\$\{variantes\}`;/.test(av), 'agua: un programa por variante de proyección y de ramas');
}

// 4. Rótulos de país del hiperreal (src/rotulos-hiperreal.ts, 30-11): ~1,4 s por vista en el render de prueba-agua-viva (en un
//    vídeo con la cámara en marcha, por fotograma). La búsqueda por cajas de polígono y las cotas de la puntuación deben dar
//    EXACTAMENTE los mismos puntos que la búsqueda de antes (aquí copiada) en vistas de varios mares.
{
  const {spawnSync} = await import('node:child_process');
  const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', `
    import {readFileSync} from 'node:fs';
    globalThis.document = {baseURI: 'file://${RAIZ}/public/'};
    globalThis.fetch = async (u) => ({json: async () => JSON.parse(readFileSync(new URL(u), 'utf8'))});
    const m = await import('file://${RAIZ}/src/rotulos-hiperreal.ts');
    await m.precargarPaisesHiperreal();
    // Referencia: el algoritmo de antes, sin cajas ni cotas.
    const gj = JSON.parse(readFileSync('${RAIZ}/public/data/paises.geojson', 'utf8'));
    const red = (a) => { const p = Math.max(1, Math.ceil(a.length / 600)); return p === 1 ? a : a.filter((_, i) => i % p === 0); };
    const paises = [];
    for (const f of gj.features) {
      const g = f.geometry; if (!g || (g.type !== 'Polygon' && g.type !== 'MultiPolygon')) continue;
      const polis = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((p) => p.map(red));
      let [o, s, e, n] = [180, 90, -180, -90];
      for (const p of polis) for (const [x, y] of p[0]) { o = Math.min(o, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
      const props = f.properties ?? {}; if (typeof props.iso !== 'string') continue;
      paises.push({props, caja: [o, s, e, n], poligonos: polis});
    }
    const dentro = (x, y, r) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d; } return d; };
    const enP = (x, y, p) => dentro(x, y, p[0]) && !p.slice(1).some((h) => dentro(x, y, h));
    const aB = (x, y, p, k) => { let m = Infinity; for (const r of p) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const ax = r[j][0] * k, ay = r[j][1], bx = r[i][0] * k, by = r[i][1], dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x * k - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      m = Math.min(m, Math.hypot(x * k - ax - t * dx, y - ay - t * dy)); } return m; };
    const ref = ([o, s, e, n]) => {
      const mx = (e - o) * 0.07, my = (n - s) * 0.07, [vo, vs, ve, vn] = [o + mx, s + my, e - mx, n - my];
      const k = Math.cos((((s + n) / 2) * Math.PI) / 180), N = 14, out = [];
      for (const pa of paises) {
        const [po, ps, pe, pn] = pa.caja, [io, is, ie, in_] = [Math.max(vo, po), Math.max(vs, ps), Math.min(ve, pe), Math.min(vn, pn)];
        if (io >= ie || is >= in_) continue;
        let mejor = null, punt = -1, dN = 0;
        const prueba = (M, cuenta) => { for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) {
          const x = io + ((i + 0.5) / M) * (ie - io), y = is + ((j + 0.5) / M) * (in_ - is);
          const p = pa.poligonos.find((pp) => enP(x, y, pp)); if (!p) continue; cuenta();
          const b = Math.min(aB(x, y, p, k), (x - vo) * k, (ve - x) * k, y - vs, vn - y); if (b > punt) { punt = b; mejor = [x, y]; } } };
        prueba(N, () => dN++); if (!mejor) prueba(24, () => { dN = Math.max(dN, 1); });
        if (!mejor) continue;
        const esc = Math.max(0.5, Math.min(1, punt / (vn - vs) / 0.07)), frac = (dN / (N * N)) * (((ie - io) * (in_ - is)) / ((ve - vo) * (vn - vs)));
        out.push({type: 'Feature', geometry: {type: 'Point', coordinates: mejor}, properties: {...pa.props, visible: Math.round(frac * 1e5) / 1e5, escala: Math.round(esc * 100) / 100}});
      }
      return JSON.stringify({type: 'FeatureCollection', features: out});
    };
    const vistas = [[2, 28, 30, 50], [5, 33, 26, 45], [10, 35, 20, 41], [40, 20, 65, 32], [-20, 30, 40, 60], [110, -12, 130, 8], [-80, 5, -60, 20], [24, 34.5, 36, 42]];
    let iguales = 0, t = 0;
    for (const v of vistas) {
      let dato = null; const fuente = {setData: (d) => { dato = JSON.stringify(d); }};
      const map = {getSource: () => fuente, on() {}, getBounds: () => ({getWest: () => v[0], getSouth: () => v[1], getEast: () => v[2], getNorth: () => v[3]})};
      const t0 = performance.now(); m.actualizarPaisesHiperreal(map); t += performance.now() - t0;
      if (dato === ref(v)) iguales++;
    }
    console.log(JSON.stringify({iguales, n: vistas.length, ms: Math.round(t)}));
  `], {encoding: 'utf8'});
  const res = JSON.parse((r.stdout.trim().split('\n').pop()) || '{}');
  ok(res.n > 0 && res.iguales === res.n, `rótulos hiperreal: los mismos puntos que la búsqueda de antes en ${res.iguales ?? 0}/${res.n ?? '?'} vistas${r.status ? ` (${r.stderr.slice(0, 300)})` : ''}`);
  ok(res.ms < 1500, `rótulos hiperreal: ${res.ms} ms las ${res.n} vistas en node (con la búsqueda de antes, 2,8 s: ×10)`);
}

console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTODO BIEN: los saltos de coste son exactos');
process.exit(fallos ? 1 : 0);
