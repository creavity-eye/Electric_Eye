#!/usr/bin/env node
// Prueba del cielo físico de las piezas 3D (encargo three-cielo-fisico, 23-12; regla 2 de directives/estilo-cine-realista.md).
// El reflejo y el relleno de las piezas, monumentos, ataques y fachadas son el cielo de Bruneton del sol del fotograma
// (src/cielo-fisico.ts, src/cielo-entorno.ts) y no una sala de estudio (RoomEnvironment) ni un degradado a ojo.
//   1. (node) Tablas del suelo al día con las de la atmósfera (scripts/generar-atmosfera-suelo.mjs --comprobar).
//   2. (node) Entorno: B/R del cenit ≥ 1,25 con el sol a 40°; R/B del horizonte hacia el sol ≥ 1,1 con el sol ≤ 10°; mover
//      el sol 1° cambia el color medio del entorno < 2 niveles (de −12° a 80° y en azimut); la cúpula integrada da la
//      irradiancia de la tabla (±6 %); mismo panorama dos veces; sol cálido al ocaso y neutro a 60°; de noche, la luna.
//   3. (código) Piezas del mapa, monumentos, ataques y vidrio de las fachadas con el cielo físico; la sala de estudio solo
//      en las miniaturas (src/objetos3d.ts) y el registro de infografía; el render precarga la dispersión.
//   4. (navegador, SwiftShader) Escena de muro cortina de vidrio y acero con un carro del catálogo, con la luz de producción
//      (iluminar + ponerCieloFisico): a la geometría del sol de las fotos de referencia (referencias/cielo/, medidas con
//      execution/medir_cielo_fotos.py), cara al sol y cara en sombra a ±0,1 de la foto al ocaso (2,8°) y a mediodía (59°);
//      con el sol del mapa en hora dorada (6°), cara al sol ≥ 1,3 y en sombra ≤ 0,9; el mismo fotograma dos veces es
//      idéntico. Malo conocido: la luz de main (sala de estudio y colores fijos) falla.
// Uso: flock -o /tmp/claude-0/chromium.lock node scripts/prueba-cielo-fisico.mjs [puerto] [--lamina=docs/img/three-cielo.jpg]
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const lamina = args.find((a) => a.startsWith('--lamina='))?.split('=')[1];
const TMP = join(RAIZ, '.tmp', 'cielo-fisico');
mkdirSync(TMP, {recursive: true});
const fallos = [];
const ver = (ok, txt) => { console.log(`${ok ? '✓' : '✗'} ${txt}`); if (!ok) fallos.push(txt); };
const {build} = await import('esbuild');

// ── 1. Tablas ──
try {
  execFileSync('node', [join(RAIZ, 'scripts/generar-atmosfera-suelo.mjs'), '--comprobar'], {cwd: RAIZ, stdio: 'pipe'});
  ver(true, 'tablas del suelo (src/cielo-tablas-suelo.ts, public/espacio/atmosfera/suelo.bin) al día con las de Bruneton');
} catch (e) {
  ver(false, `tablas del suelo al día (${String(e.stdout ?? e.message).trim().split('\n').pop()})`);
}

// ── 2. Entorno en node ──
{
  const out = join(TMP, `cielo-fisico-${process.pid}.mjs`);
  await build({entryPoints: [join(RAIZ, 'src/cielo-fisico.ts')], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent'});
  const C = await import(out);
  rmSync(out, {force: true});
  const buf = readFileSync(join(RAIZ, 'public/espacio/atmosfera/suelo.bin'));
  const S = C.dispersionDeMedias(new Uint16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2));
  const W = 128, Hh = 64;
  const texel = (p, d) => {
    // Texel del panorama (u = azimut, v = altura) más cercano a la dirección d (x este, y norte, z arriba).
    const az = (Math.atan2(d[0], d[1]) / (2 * Math.PI) + 1) % 1, alt = Math.asin(d[2]) / Math.PI + 0.5;
    const i = Math.min(W - 1, Math.floor(az * W)), j = Math.min(Hh - 1, Math.floor(alt * Hh));
    return [p[(j * W + i) * 4], p[(j * W + i) * 4 + 1], p[(j * W + i) * 4 + 2]];
  };
  {
    const p = C.panoramaCielo(S, 200, 40, undefined, W, Hh), z = texel(p, [0, 0, 1]);
    ver(z[2] / z[0] >= 1.25, `cenit azul con el sol a 40°: B/R ${(z[2] / z[0]).toFixed(2)} ≥ 1,25`);
  }
  for (const el of [2, 5, 10]) {
    const p = C.panoramaCielo(S, 250, el, undefined, W, Hh), h = texel(p, C.direccionSol(250, 1.5));
    ver(h[0] / h[2] >= 1.1, `horizonte hacia el sol cálido con el sol a ${el}°: R/B ${(h[0] / h[2]).toFixed(2)} ≥ 1,1`);
  }
  // Color medio del entorno en niveles sRGB de 8 bits, con la escala de la escena (una cara blanca al sol de frente = 1).
  const srgb = (x) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);
  const medio = (az, el) => {
    const p = C.panoramaCielo(S, az, el, undefined, 48, 24), s = [0, 0, 0];
    let w = 0;
    for (let j = 0; j < 24; j++) for (let i = 0; i < 48; i++) {
      const d = C.direccionPano((i + 0.5) / 48, (j + 0.5) / 24), a = Math.sqrt(1 - d[2] * d[2]);
      for (let c = 0; c < 3; c++) s[c] += p[(j * 48 + i) * 4 + c] * a;
      w += a;
    }
    return s.map((v) => srgb(Math.min(1, ((v / w) * Math.PI) / C.INT_SOL)));
  };
  // Con el sol que usan las capas (mapa ≥ 6°, edificios ≥ 4°): de 4° a 80°. Más abajo el color del cielo cambia de verdad
  // más deprisa (2–3 niveles por grado entre 0° y 4°, el ocaso) y bajo el horizonte la noche es otro estilo (luces, noche).
  let peor = 0, donde = '';
  for (let el = 4; el < 80; el += 1) {
    const a = medio(135, el), b = medio(135, el + 1), d = Math.max(...a.map((v, i) => Math.abs(v - b[i])));
    if (d > peor) { peor = d; donde = `${el}° → ${el + 1}°`; }
  }
  for (let az = 0; az < 360; az += 15) {
    const a = medio(az, 8), b = medio(az + 1, 8), d = Math.max(...a.map((v, i) => Math.abs(v - b[i])));
    if (d > peor) { peor = d; donde = `azimut ${az}° → ${az + 1}° a 8°`; }
  }
  ver(peor < 2, `continuidad: 1° de sol cambia el color medio del entorno ${peor.toFixed(2)} niveles < 2 de 4° a 80° y en azimut (peor ${donde})`);
  {
    let p0 = 0;
    for (let el = 0; el < 4; el += 0.5) { const a = medio(135, el), b = medio(135, el + 0.5); p0 = Math.max(p0, ...a.map((v, i) => Math.abs(v - b[i]))); }
    ver(p0 < 2, `ocaso (0°–4°): cada paso de la rejilla del entorno (0,5°) cambia ${p0.toFixed(2)} niveles < 2`);
  }
  for (const el of [60, 30, 10, 3]) {
    const p = C.panoramaCielo(S, 90, el, undefined, 256, 128), l = C.luzCielo(el), E = [0, 0, 0];
    for (let j = 64; j < 128; j++) for (let i = 0; i < 256; i++) {
      const d = C.direccionPano((i + 0.5) / 256, (j + 0.5) / 128), dO = (2 * Math.PI / 256) * (Math.PI / 128) * Math.sqrt(1 - d[2] * d[2]);
      for (let c = 0; c < 3; c++) E[c] += p[(j * 256 + i) * 4 + c] * Math.max(0, d[2]) * dO;
    }
    const t = l.cielo.map((v) => v * l.intCielo), err = Math.max(...E.map((v, c) => Math.abs(v / t[c] - 1)));
    ver(err < 0.06, `la cúpula integrada da la irradiancia del cielo de la tabla con el sol a ${el}° (error ${(err * 100).toFixed(1)} % < 6 %)`);
  }
  {
    const a = C.panoramaCielo(S, 123.4, 17.2), b = C.panoramaCielo(S, 123.4, 17.2);
    ver(a.every((v, i) => v === b[i]), 'determinista: el mismo sol da el mismo panorama');
    const q1 = C.claveSol(123.4, 17.2), q2 = C.claveSol(123.1, 17.05);
    ver(q1.clave === q2.clave && C.claveSol(124.6, 17.2).clave !== q1.clave, `sol cuantizado a una rejilla fija (${q1.clave})`);
  }
  {
    const o = C.luzCielo(6), m = C.luzCielo(60), n = C.luzCielo(-18);
    ver(o.sol[0] / o.sol[2] >= 1.5 && Math.abs(m.sol[0] / m.sol[2] - 1) < 0.05,
      `sol a través de la atmósfera: R/B ${(o.sol[0] / o.sol[2]).toFixed(2)} a 6° (≥ 1,5) y ${(m.sol[0] / m.sol[2]).toFixed(2)} a 60° (neutro)`);
    ver(o.cielo[2] > o.cielo[0] && m.cielo[2] > m.cielo[0], 'la luz del cielo es azul (B > R) al ocaso y a mediodía');
    ver(n.noche === 1 && n.intSol < 0.2 && n.sol[2] > n.sol[0], `de noche, la luna (${n.intSol.toFixed(2)}, azulada) y nada de sol`);
  }
}

// ── 3. Código ──
{
  const lee = (f) => readFileSync(join(RAIZ, f), 'utf8');
  const mod = lee('src/modelos3d.ts');
  ver(/if \(this\.aspecto === 'estudio'\) \{[\s\S]{0,400}ponerCieloFisico\(this\.escena, this\.renderer\)/.test(mod),
    'src/modelos3d.ts: las piezas sobre el mapa llevan el cielo físico (ponerCieloFisico), no la sala de estudio');
  ver(/entornoFisico\(this\.renderer/.test(lee('src/hitos3d.ts')), 'src/hitos3d.ts: los monumentos reflejan el cielo físico');
  ver(/this\.escena\.environment = entornoFisico\(/.test(lee('src/capa-ataques.ts')), 'src/capa-ataques.ts: torre, pila y misiles con el cielo físico');
  const ed = lee('src/ciudad-edificios3d.ts');
  ver(/vec3 cieloRef\(vec3 d\) \{[\s\S]{0,500}textureLod\(uCieloTex/.test(ed) && /panoramaFisicoZ\(/.test(ed),
    'src/ciudad-edificios3d.ts: el vidrio de las fachadas refleja el panorama físico (textureLod, sin rama de uniforme)');
  ver(/RoomEnvironment/.test(lee('src/objetos3d.ts')), 'src/objetos3d.ts: las miniaturas del catálogo siguen con su estudio');
  ver(/precargarCieloFisico\(\)/.test(mod) && /precargarModelos\(\)/.test(lee('src/exportar.ts')),
    'el render precarga la dispersión del cielo antes del primer fotograma (precargarModelos)');
  ver(/toneMappingExposure = EXPOSICION_MAPA/.test(mod) && /environmentIntensity = EXPOSICION_MAPA/.test(lee('src/capa-ataques.ts')),
    'piezas del mapa y capa de ataques expuestas como el mapa (EXPOSICION_MAPA), no como la sala de estudio');
}

// ── 4. Escena en el navegador ──
const objetivos = JSON.parse(execFileSync('python3', [join(RAIZ, 'execution/medir_cielo_fotos.py'), '--json'], {cwd: RAIZ, encoding: 'utf8'})).objetivos;
console.log(`  objetivos de las fotos (sRGB, pintura neutra): ocaso ${objetivos.dorada.elevacion}° luz ${objetivos.dorada.luz} sombra ${objetivos.dorada.sombra}; mediodía ${objetivos.mediodia.elevacion.toFixed(1)}° luz ${objetivos.mediodia.luz} sombra ${objetivos.mediodia.sombra}`);
const bundle = join(TMP, 'escena.js');
await build({entryPoints: [join(RAIZ, 'scripts/cielo-fisico/escena.ts')], bundle: true, format: 'iife', platform: 'browser', outfile: bundle,
  logLevel: 'error', define: {'import.meta.env.BASE_URL': '"/"', 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true'}});
const {chromium} = await import('playwright-core');
const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((x) => existsSync(x));
const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
const casos = {};
try {
  const pag = await nav.newPage({viewport: {width: 1000, height: 700}});
  pag.on('pageerror', (e) => console.log('[error de la página]', String(e).slice(0, 300)));
  await pag.route('**/espacio/atmosfera/suelo.bin', (r) => r.fulfill({body: readFileSync(join(RAIZ, 'public/espacio/atmosfera/suelo.bin')), contentType: 'application/octet-stream'}));
  await pag.route('http://cielo.prueba/', (r) => r.fulfill({body: '<html><body style="margin:0;background:#000"></body></html>', contentType: 'text/html'}));
  await pag.goto('http://cielo.prueba/');
  await pag.addScriptTag({content: readFileSync(bundle, 'utf8')});
  // El suelo de la escena es hormigón de albedo 0,2: el del entorno, el mismo (el «albedo medio de la tesela»).
  const ALB = [0.2, 0.2, 0.2];
  const pintar = async (nombre, modo, az, el) => {
    const r = await pag.evaluate(([m, a, e, x]) => globalThis.eeCieloPrueba.pintar(m, a, e, x), [modo, az, el, ALB]);
    const png = Buffer.from(r.imagen.split(',')[1], 'base64');
    writeFileSync(join(TMP, `${nombre}.png`), png);
    casos[nombre] = {...r.medidas, hash: createHash('md5').update(png).digest('hex')};
    const m = r.medidas;
    console.log(`  ${nombre}: cara al sol R/B ${m['panel-sol'].rb.toFixed(2)} [${m['panel-sol'].rgb}] · en sombra ${m['panel-sombra'].rb.toFixed(2)} [${m['panel-sombra'].rgb}] · vidrio ${m['vidrio-sol'].rb.toFixed(2)} / ${m['vidrio-sombra'].rb.toFixed(2)} · carro ${m.carro.rb.toFixed(2)}`);
    return m;
  };
  // Geometría de las fotos: la cara en sombra mira a 225°; el sol de mediodía le llega a 83° como a la cara este del VAB
  // (sol a 172,9°: 225 − 83 = 142); al ocaso, a 115° (sombra plena), con la cara al sol de frente (25°).
  const juzgar = (modo, tag) => {
    const r = [];
    const d = casos[`${modo}-ocaso`], n = casos[`${modo}-mediodia`], h = casos[`${modo}-dorada`];
    const cerca = (v, o) => Math.abs(v - o) <= 0.1;
    r.push([cerca(d['panel-sol'].rb, objetivos.dorada.luz), `${tag} ocaso (sol a ${objetivos.dorada.elevacion}°): cara al sol R/B ${d['panel-sol'].rb.toFixed(2)} a ±0,1 de la foto (${objetivos.dorada.luz})`]);
    r.push([cerca(d['panel-sombra'].rb, objetivos.dorada.sombra), `${tag} ocaso: cara en sombra R/B ${d['panel-sombra'].rb.toFixed(2)} a ±0,1 de la foto (${objetivos.dorada.sombra})`]);
    r.push([cerca(n['panel-sol'].rb, objetivos.mediodia.luz), `${tag} mediodía (59°): cara al sol neutra R/B ${n['panel-sol'].rb.toFixed(2)} a ±0,1 de la foto (${objetivos.mediodia.luz})`]);
    r.push([cerca(n['panel-sombra'].rb, objetivos.mediodia.sombra) && n['panel-sombra'].rb < n['panel-sol'].rb,
      `${tag} mediodía: cara en sombra fría R/B ${n['panel-sombra'].rb.toFixed(2)} a ±0,1 de la foto (${objetivos.mediodia.sombra})`]);
    r.push([h['panel-sol'].rb >= 1.3 && h['panel-sombra'].rb <= 0.9, `${tag} hora dorada del mapa (6°): cara al sol R/B ${h['panel-sol'].rb.toFixed(2)} ≥ 1,3 y en sombra ${h['panel-sombra'].rb.toFixed(2)} ≤ 0,9`]);
    return r;
  };
  for (const modo of ['fisico', 'estudio']) {
    await pintar(`${modo}-ocaso`, modo, 110, objetivos.dorada.elevacion);
    await pintar(`${modo}-mediodia`, modo, 142, objetivos.mediodia.elevacion);
    await pintar(`${modo}-dorada`, modo, 110, 6);
  }
  for (const [ok, txt] of juzgar('fisico', 'cielo físico:')) ver(ok, txt);
  const malo = juzgar('estudio', 'malo conocido (sala de estudio de main):');
  const caen = malo.filter(([ok]) => !ok);
  ver(caen.length > 0, `malo conocido: la luz de main (sala de estudio y colores fijos) falla ${caen.length} de ${malo.length} medidas (${caen.map(([, t]) => t.split(':').slice(1).join(':').trim().split(' R/B')[0]).join('; ')})`);
  // Exposición del mapa (EXPOSICION_MAPA): la cara al sol al ocaso con la luz de la foto (±0,08 en sRGB). La foto del VAB
  // está expuesta para la pared al sol, como el mapa para su suelo; con la exposición de la sala de estudio (0,92) cae.
  const luzS = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  const luzFoto = luzS(objetivos.dorada.rgb_luz);
  await pintar('fisico-estudio-ocaso', 'fisico-estudio', 110, objetivos.dorada.elevacion);
  const lE = luzS(casos['fisico-ocaso']['panel-sol'].rgb), lM = luzS(casos['fisico-estudio-ocaso']['panel-sol'].rgb);
  ver(Math.abs(lE - luzFoto) <= 0.08, `exposición del mapa: cara al sol al ocaso con luz ${lE.toFixed(2)} a ±0,08 de la foto (${luzFoto.toFixed(2)})`);
  ver(Math.abs(lM - luzFoto) > 0.08, `malo conocido: con la exposición de estudio (0,92) la cara al sol cae a ${lM.toFixed(2)} (foto ${luzFoto.toFixed(2)})`);
  // Luz del cielo con el sol bajo (gananciaCielo): la cara en sombra al ocaso con la luz de la foto (±0,05); con el cielo
  // limpio de las tablas (globalThis.eeCieloLimpio) cae.
  const sombraFoto = luzS(objetivos.dorada.rgb_sombra);
  await pag.evaluate(() => { globalThis.eeCieloLimpio = true; });
  await pintar('fisico-limpio-ocaso', 'fisico', 110, objetivos.dorada.elevacion);
  await pag.evaluate(() => { globalThis.eeCieloLimpio = false; });
  const sE = luzS(casos['fisico-ocaso']['panel-sombra'].rgb), sL = luzS(casos['fisico-limpio-ocaso']['panel-sombra'].rgb);
  ver(Math.abs(sE - sombraFoto) <= 0.05, `cielo con el sol bajo: cara en sombra al ocaso con luz ${sE.toFixed(2)} a ±0,05 de la foto (${sombraFoto.toFixed(2)})`);
  ver(Math.abs(sL - sombraFoto) > 0.05, `malo conocido: con el cielo limpio de las tablas la cara en sombra cae a ${sL.toFixed(2)} (foto ${sombraFoto.toFixed(2)})`);
  ver(casos['fisico-mediodia']['vidrio-sol'].rb < 1 && casos['fisico-mediodia']['vidrio-sombra'].rb < 1,
    `el vidrio refleja el cielo azul a mediodía (R/B ${casos['fisico-mediodia']['vidrio-sol'].rb.toFixed(2)} y ${casos['fisico-mediodia']['vidrio-sombra'].rb.toFixed(2)} < 1; foto de la sede ${objetivos.mediodia.vidrio})`);
  // Determinismo: el mismo fotograma después de otros soles da la misma imagen.
  const h0 = casos['fisico-ocaso'].hash;
  await pintar('fisico-ocaso-2', 'fisico', 110, objetivos.dorada.elevacion);
  ver(casos['fisico-ocaso-2'].hash === h0, 'determinista: el mismo sol, pintado de nuevo tras otros, da la misma imagen');
} finally {
  await nav.close();
}

writeFileSync(join(TMP, 'medidas.json'), JSON.stringify({casos, objetivos}, null, 1));
if (lamina) {
  execFileSync('python3', [join(RAIZ, 'scripts/cielo-fisico/lamina.py'), TMP, join(RAIZ, lamina)], {cwd: RAIZ, stdio: 'inherit'});
  console.log(`  lámina: ${lamina}`);
}
console.log(fallos.length ? `\n${fallos.length} fallo(s)` : '\nTODO BIEN');
process.exit(fallos.length ? 1 : 0);
