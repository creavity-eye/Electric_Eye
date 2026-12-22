// Prueba de los gráficos de cine (directives/estilo-cine-realista.md, reglas 9–12; src/cine-graficos.ts,
// servidor/ritmo-planos.mjs):
//  1. Títulos de paso: numeración automática 1..N por etapa (paso/fase), «numero» manda, ES/EN sin mezclar.
//  2. Doble unidad: conversión exacta (NIST), orden por idioma (métrica primero en ES, imperial en EN), formato de número
//     de cada idioma y las mismas unidades en el conector (servidor/mcp.mjs, UNIDADES_DOBLES); precisión de la fuente y, si la fuente da las dos cifras (NASA, ISS), las suyas.
//  3. Línea guía en codo: el punto queda sobre el objeto, el texto dentro de la zona segura, sin tapar la caja del objeto
//     ni los obstáculos, diagonal a 45° y horizontal pegada al texto (casos sintéticos 16:9 y 9:16).
//  4. Ritmo: plano de más de 9 s sin evento → aviso; mediana fuera de 3–5 s → aviso; los proyectos de muestra sin avisos
//     de hueco.
//  5. Con puerto (node scripts/prueba-cine-graficos.mjs <puerto>): render real de los proyectos de muestra
//     (scripts/cine-graficos/proyectos) en ES y EN, 16:9 y 9:16: el título de paso dice PASO/STEP según el idioma y nada
//     del otro idioma, todas las cajas de texto dentro del cuadro y de la zona segura, la guía apunta a su objeto (punto
//     = proyección del ancla) y su texto no pisa otro texto. Arranca su propio Vite en ese puerto y lo cierra.
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-cine-graficos.mjs [puerto]
import {spawn} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {cabezaPaso, colocarGuia, segmentoCruza, dobleUnidad, numeroPaso, PALABRA_ETAPA, UNIDADES} from '../src/cine-graficos.ts';
import {eventosDe, medirRitmo} from '../servidor/ritmo-planos.mjs';
import {planosDe} from '../servidor/reencuadre.mjs';
import {regresosDe, SUBIDA_MAPA} from '../servidor/regreso-propulsor.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0, pruebas = 0;
const ok = (c, m) => { pruebas++; if (!c) { fallos++; console.log(`  ✗ ${m}`); } };

// 1. Títulos de paso.
const els = [
  {id: 'c', tipo: 'titulo', lectura: 'paso', desde: 20},
  {id: 'a', tipo: 'titulo', lectura: 'paso', desde: 2},
  {id: 'x', tipo: 'titulo', lectura: 'titulo', desde: 0},
  {id: 'b', tipo: 'titulo', lectura: 'paso', desde: 9},
  {id: 'f1', tipo: 'titulo', lectura: 'paso', etapa: 'fase', desde: 30},
  {id: 'f2', tipo: 'titulo', lectura: 'paso', etapa: 'fase', desde: 40, numero: 7},
  {id: 'o', tipo: 'titulo', lectura: 'paso', desde: 5, oculto: true},
];
ok(['a', 'b', 'c'].map((id) => numeroPaso(els.find((e) => e.id === id), els)).join() === '1,2,3', 'numeración de pasos 1,2,3 por orden de entrada');
ok(numeroPaso(els.find((e) => e.id === 'f1'), els) === 1 && numeroPaso(els.find((e) => e.id === 'f2'), els) === 7, 'fases aparte y «numero» manda');
for (const e of els.filter((x) => x.lectura === 'paso')) {
  const es = cabezaPaso(e, els, 'es'), en = cabezaPaso(e, els, 'en');
  ok(/^(PASO|FASE) \d+$/.test(es) && !/STEP|PHASE/.test(es), `ES mezclado: «${es}»`);
  ok(/^(STEP|PHASE) \d+$/.test(en) && !/PASO|FASE/.test(en), `EN mezclado: «${en}»`);
}
ok(PALABRA_ETAPA.en.paso === 'STEP' && PALABRA_ETAPA.es.fase === 'FASE', 'palabras del referente');

// 2. Doble unidad.
const du = (v, u, i, d, o) => dobleUnidad(v, u, i, d, o)?.texto.replace(/ /g, ' ');
// Misma precisión que la fuente: 27 000 (2 cifras) → 17 000 mph; 10 km/s → 22,000 MPH y 6,0 m → 20 ft (el referente).
ok(du(27000, 'km/h', 'es') === '27 000 km/h · 17 000 mph', `ES km/h: «${du(27000, 'km/h', 'es')}»`);
ok(du(27000, 'km/h', 'en') === '17,000 mph · 27,000 km/h', `EN km/h: «${du(27000, 'km/h', 'en')}»`);
ok(du(10, 'km/s', 'en') === '22,000 mph · 10 km/s', `EN km/s (referente 10 KM/S · 22,000 MPH): «${du(10, 'km/s', 'en')}»`);
ok(du(6, 'm', 'es', 1) === '6,0 m · 20 ft', `ES m (referente 20 FEET / 6.0 METERS): «${du(6, 'm', 'es', 1)}»`);
ok(du(1450, 'km', 'es') === '1 450 km · 901 mi', `ES km: «${du(1450, 'km', 'es')}»`);
ok(du(100, 't', 'en') === '220,000 lb · 100 t', `EN t: «${du(100, 't', 'en')}»`);
ok(du(121, 'm', 'en') === '397 ft · 121 m', `EN m: «${du(121, 'm', 'en')}»`);
// Caso ISS: la fuente (NASA) da las dos cifras; se usan las suyas, no la conversión.
ok(du(28000, 'km/h', 'es', 0, 17500) === '28 000 km/h · 17 500 mph', `ISS ES: «${du(28000, 'km/h', 'es', 0, 17500)}»`);
ok(du(28000, 'km/h', 'en', 0, 17500) === '17,500 mph · 28,000 km/h', `ISS EN: «${du(28000, 'km/h', 'en', 0, 17500)}»`);
ok(dobleUnidad(5, 'parsec', 'es') === null, 'unidad desconocida → null');
for (const [u, {factor}] of Object.entries(UNIDADES)) {
  const d = dobleUnidad(1000, u, 'es');
  ok(Math.abs(d.secundaria.valor / (1000 * factor) - 1) < 0.051, `${u}: conversión fuera de la precisión de la fuente`);
}
const mcp = readFileSync(join(RAIZ, 'servidor', 'mcp.mjs'), 'utf8');
const enMcp = JSON.parse((mcp.match(/UNIDADES_DOBLES = (\[[^\]]*\])/)?.[1] ?? '[]').replace(/'/g, '"'));
ok(enMcp.sort().join() === Object.keys(UNIDADES).sort().join(), `unidades del conector ≠ src/cine-graficos.ts (${enMcp})`);

// 3. Línea guía en codo (sintético).
const casosGuia = [
  {W: 1920, H: 1080, zona: [96, 108, 1824, 929], punto: [960, 600], obst: [[700, 80, 1220, 260]]},
  {W: 1920, H: 1080, zona: [96, 108, 1824, 929], punto: [1700, 300], obst: []},
  {W: 1080, H: 1920, zona: [120, 470, 960, 1050], punto: [540, 760], obst: [[780, 840, 1080, 1248]]},
  {W: 1080, H: 1920, zona: [120, 470, 960, 1050], punto: [300, 1000], obst: []},
];
for (const [i, c] of casosGuia.entries()) {
  const u = Math.min(c.W, c.H) / 1080, r = 70 * u;
  const objeto = [c.punto[0] - r, c.punto[1] - 1.8 * r, c.punto[0] + r, c.punto[1] + 0.35 * r];
  const g = colocarGuia(c.punto, objeto, 300 * u, 44 * u, c.zona, c.obst, u);
  ok(g, `guía ${i}: no encuentra sitio`);
  if (!g) continue;
  const [x0, y0, x1, y1] = g.caja;
  ok(x0 >= c.zona[0] && y0 >= c.zona[1] && x1 <= c.zona[2] && y1 <= c.zona[3], `guía ${i}: texto fuera de la zona segura`);
  ok(!(x0 < objeto[2] && x1 > objeto[0] && y0 < objeto[3] && y1 > objeto[1]), `guía ${i}: el texto tapa el objeto`);
  ok(c.obst.every((o) => !(x0 < o[2] && x1 > o[0] && y0 < o[3] && y1 > o[1])), `guía ${i}: el texto pisa un obstáculo`);
  ok(g.punto[0] === c.punto[0] && g.punto[1] === c.punto[1], `guía ${i}: el punto no está sobre el objeto`);
  const bx = g.lado[0] > 0 ? objeto[2] : objeto[0], by = g.lado[1] < 0 ? objeto[1] : objeto[3];
  ok(Math.abs(Math.abs(g.codo[0] - bx) - Math.abs(g.codo[1] - by)) < 0.01, `guía ${i}: la diagonal no va a 45°`);
  ok(Math.abs(g.fin[1] - g.codo[1]) < 1e-6 && Math.abs(Math.abs(g.fin[0] - g.codo[0]) - (x1 - x0)) < 0.01, `guía ${i}: la horizontal no recorre el texto`);
  ok(Math.abs(y1 - g.codo[1]) < 6 * u, `guía ${i}: el texto no va sobre la horizontal`);
}
ok(colocarGuia([50, 50], [0, 0, 1000, 1000], 300, 40, [0, 0, 1000, 1000], [], 1) === null, 'guía sin sitio → null (no tapa el objeto)');

// 3b. Un rótulo con guía no salta de cuadrante mientras quepa en el suyo (22-12, reel de ataque 9:16 t13 → t14: «Arrow 3»
//     pasó de arriba a la derecha a abajo a la izquierda, 573 px, porque con su cuadrante ocupado a 70 px se probaban los
//     otros cuadrantes antes que el suyo a 110). Malo conocido: la búsqueda de antes (preferido solo dentro de cada largo).
{
  const zona = [120, 470, 960, 1050], p = [540, 760], u = 1;
  const objeto = [p[0] - 70, p[1] - 126, p[0] + 70, p[1] + 25];
  const g0 = colocarGuia(p, objeto, 180, 50, zona, [], u);
  ok(g0, 'guía 3b: sin sitio la primera vez');
  if (g0) {
    // Algo ocupa justo donde estaba (un rótulo del mapa, otra guía): a 70 px ya no cabe, a 110 sí.
    const obst = [[g0.caja[0] + 40, g0.caja[3] - 6, g0.caja[2], g0.caja[3] + 4]];
    const ant = {preferido: g0.lado, largo: g0.largo, desdeBase: g0.desdeBase, hx: g0.hx};
    const g1 = colocarGuia(p, objeto, 180, 50, zona, obst, u, {...ant, solo: true});
    ok(g1 && g1.lado[0] === g0.lado[0] && g1.lado[1] === g0.lado[1] && g1.hx === g0.hx, `guía 3b: cambia de cuadrante o de lado teniendo sitio en el suyo (${g0.lado}/${g0.hx} → ${g1?.lado}/${g1?.hx})`);
    const malo = colocarGuia(p, objeto, 180, 50, zona, obst, u, {preferido: g0.lado});
    const c = (g) => [(g.caja[0] + g.caja[2]) / 2, (g.caja[1] + g.caja[3]) / 2];
    const salto = (g) => Math.hypot(...c(g).map((v, i) => v - c(g0)[i]));
    ok(malo && salto(malo) > 50, `guía 3b: el malo conocido (búsqueda de antes) ya no salta > 50 px (${malo && salto(malo).toFixed(0)}): la prueba no mide nada`);
    if (g1) ok(salto(g1) <= 50, `guía 3b: el rótulo salta ${salto(g1).toFixed(0)} px (> 50, TEXTO-SALTO del juez)`);
    // Y sin el obstáculo vuelve a su sitio exacto (el largo anterior va primero).
    const g2 = colocarGuia(p, objeto, 180, 50, zona, [], u, {...ant, solo: true});
    ok(g2 && salto(g2) < 1e-6, 'guía 3b: sin obstáculo no vuelve a su sitio');
  }
}

// 4. Ritmo.
const r1 = medirRitmo([{t0: 0, dur: 4}, {t0: 4, dur: 12}, {t0: 16, dur: 3}], [1, 5]);
ok(r1.avisos.some((a) => /16 s|sin evento/.test(a.es) && /no event/.test(a.en)), 'plano de 12 s con hueco de 11 s sin aviso');
const r2 = medirRitmo([{t0: 0, dur: 4}, {t0: 4, dur: 12}, {t0: 16, dur: 3}], [1, 9.5]);
ok(!r2.avisos.some((a) => a.t != null), 'plano con evento a mitad: no debería avisar');
ok(r2.mediana === 4, `mediana ${r2.mediana}`);
ok(medirRitmo([{t0: 0, dur: 8}, {t0: 8, dur: 8}], [], {maxSinEvento: 7}).avisos.length === 3, 'umbral configurable y mediana fuera de objetivo');
ok(medirRitmo([{t0: 0, dur: 12}], [], {maxSinEvento: 15, mediana: [3, 15]}).avisos.length === 0, 'umbral configurable (15 s)');
for (const n of ['ataque.16x9', 'ataque.9x16', 'necocli-iss.16x9', 'necocli-iss.9x16']) {
  const p = JSON.parse(readFileSync(join(RAIZ, 'scripts', 'cine-graficos', 'proyectos', `${n}.json`), 'utf8'));
  const pls = planosDe(p.camara);
  // El tramo espacial (Necoclí) empieza con la subida del mapa (SUBIDA_MAPA s antes del relevo, 13-11) y es un plano
  // continuo con su propia rotulación de fases: el plano del mapa se mide hasta ahí.
  const espacio = Math.min(Infinity, ...regresosDe(p).map((r) => r.espacio - SUBIDA_MAPA));
  const planos = pls.map((pl, i) => ({t0: pl[0].t, dur: Math.min(i + 1 < pls.length ? pls[i + 1][0].t : p.duracion, espacio) - pl[0].t}));
  const r = medirRitmo(planos.filter((x) => x.t0 < Math.min(33, espacio)), eventosDe(p).filter((t) => t < espacio));
  ok(!r.avisos.some((a) => a.t != null), `${n}: ${r.avisos.map((a) => a.es).join(' ')}`);
  ok(r.mediana >= 2.5 && r.mediana <= 5, `${n}: mediana de plano ${r.mediana} s`);
}

// 4b. Los pasos coinciden entre formatos (12-11: en el mismo t = 48 s el 9:16 decía «STEP 6» y el 16:9 «STEP 5», porque
// el 9:16 cambiaba la tarjeta de cifra orbital por un paso «Encuentro» que solo él tenía): mismo número, mismo texto y
// mismo tramo para cada paso en 16:9 y 9:16, y numeración igual en cualquier instante.
for (const base of ['ataque', 'necocli-iss']) {
  const [h, v] = ['16x9', '9x16'].map((f) => JSON.parse(readFileSync(join(RAIZ, 'scripts', 'cine-graficos', 'proyectos', `${base}.${f}.json`), 'utf8')));
  const pasos = (p) => p.elementos.filter((e) => e.tipo === 'titulo' && e.lectura === 'paso' && !e.oculto)
    .map((e) => `${numeroPaso(e, p.elementos)}·${e.texto}·${e.desde}–${e.hasta}`).sort();
  ok(pasos(h).join() === pasos(v).join(), `${base}: los pasos no coinciden entre 16:9 [${pasos(h).join(' | ')}] y 9:16 [${pasos(v).join(' | ')}]`);
}

// 5. Render real.
const puerto = Number(process.argv[2]);
if (puerto) {
  const {chromium} = await import('playwright-core');
  const vite = spawn('npx', ['vite', '--port', String(puerto), '--strictPort', '--host', '127.0.0.1'], {cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'], detached: true});
  const cerrar = () => { try { process.kill(-vite.pid, 'SIGTERM'); } catch { /* cerrado */ } };
  process.on('exit', cerrar);
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('Vite no arranca')), 90000);
    vite.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(t); res(); } });
  });
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  try {
    const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
    await pag.routeWebSocket(/.*/, () => {});
    await pag.goto(`http://127.0.0.1:${puerto}/render.html`, {waitUntil: 'load'});
    await pag.waitForFunction(() => typeof window.eeFotosCine === 'function', null, {timeout: 180000});
    const localizar = (p, idioma) => {
      const q = structuredClone(p);
      q.opciones = {...q.opciones, idioma};
      for (const e of q.elementos) for (const [k, v] of Object.entries(e.traducciones?.[idioma] ?? {})) e[k] = v;
      return q;
    };
    const TIEMPOS = {ataque: [4.9, 8.2, 10.1, 11.2, 13.4], 'necocli-iss': [6.6, 7.4, 12, 15.3, 32]};
    for (const [id, ts] of Object.entries(TIEMPOS)) for (const f of ['16x9', '9x16']) for (const idioma of ['es', 'en']) {
      const p0 = localizar(JSON.parse(readFileSync(join(RAIZ, 'scripts', 'cine-graficos', 'proyectos', `${id}.${f}.json`), 'utf8')), idioma);
      const vertical = f === '9x16';
      const p = {...p0, ancho: vertical ? 540 : 960, alto: vertical ? 960 : 540};
      const res = await pag.evaluate(async ([p, ts]) => window.eeFotosCine(p, p.ancho / 1.7778, ts, false), [p, ts]);
      const n = `${id} ${f} ${idioma}`;
      let pasos = 0, guias = 0;
      for (const {t, cajas} of res) {
        const textos = cajas?.textos ?? [];
        // Cajas en px de 1080 de ancho: cuadro 1080 × (1080·alto/ancho).
        const AW = 1080, AH = 1080 * p.alto / p.ancho;
        for (const c of textos) {
          const [x0, y0, x1, y1] = c.caja;
          ok(x0 >= -1 && y0 >= -1 && x1 <= AW + 1 && y1 <= AH + 1, `${n} t=${t}: «${c.texto}» se sale del cuadro`);
          if (/^(PASO|FASE|STEP|PHASE) \d/.test(c.texto)) {
            pasos++;
            ok(idioma === 'es' ? /^(PASO|FASE) \d/.test(c.texto) : /^(STEP|PHASE) \d/.test(c.texto), `${n} t=${t}: título de paso en otro idioma «${c.texto}»`);
            // Zona segura: 9:16 dentro de la caja de la rejilla (x 120–960, y ≥ 290); 16:9, en el 90 % del título.
            if (vertical) ok(x0 >= 119 && x1 <= 961 && y0 >= 289, `${n} t=${t}: título de paso fuera de la zona segura (${c.caja})`);
            else ok(x0 >= AW * 0.05 && x1 <= AW * 0.95 && y0 >= AH * 0.05, `${n} t=${t}: título de paso fuera del 90 % (${c.caja})`);
          }
        }
        const espanol = /\b(PASO|FASE|ALTURA|ALCANCE|PLATAFORMA|TORRE|CÚPULA|FUENTE|VELOCIDAD|DESPEGUE|SEPARACIÓN|ÓRBITA|INTERCEPTACIÓN|MISILES)\b/i;
        const ingles = /\b(STEP|PHASE|HEIGHT|RANGE|LAUNCH PAD|TOWER|IRON DOME|SOURCE|SPEED|LIFTOFF|STAGING|ORBIT|INTERCEPTION|MISSILES)\b/i;
        for (const c of textos.filter((x) => x.tipo === 'titulo' || x.tipo === 'rotulo')) {
          ok(!(idioma === 'es' ? ingles : espanol).test(c.texto), `${n} t=${t}: «${c.texto}» mezcla idiomas`);
        }
        for (const g of cajas?.guias ?? []) {
          guias++;
          const [ox0, oy0, ox1, oy1] = g.objeto;
          ok(g.punto[0] >= ox0 && g.punto[0] <= ox1 && g.punto[1] >= oy0 && g.punto[1] <= oy1, `${n} t=${t}: la guía «${g.texto}» no apunta a su objeto`);
          const [x0, y0, x1, y1] = g.caja;
          ok(!(x0 < ox1 && x1 > ox0 && y0 < oy1 && y1 > oy0), `${n} t=${t}: «${g.texto}» tapa su objeto`);
          // Caja viva de los vehículos en vuelo (cohete que sube sobre el rótulo de la plataforma).
          // Telemetría, leyenda viva, banda de botones y otros rótulos de este fotograma.
          for (const v of g.evitar ?? []) ok(!segmentoCruza(g.codo, g.fin, v) && !segmentoCruza(g.punto, g.codo, v) || (g.punto[0] > v[0] && g.punto[0] < v[2] && g.punto[1] > v[1] && g.punto[1] < v[3]), `${n} t=${t}: la línea de «${g.texto}» cruza la telemetría, la leyenda u otro rótulo`);
          for (const v of g.evitar ?? []) ok(!(x0 < v[2] - 0.5 && x1 > v[0] + 0.5 && y0 < v[3] - 0.5 && y1 > v[1] + 0.5), `${n} t=${t}: «${g.texto}» pisa la telemetría, la leyenda u otro rótulo`);
          for (const v of g.vehiculos ?? []) ok(!(x0 < v[2] && x1 > v[0] && y0 < v[3] && y1 > v[1]), `${n} t=${t}: «${g.texto}» pisa un vehículo en vuelo`);
          const k = 1080 / p.ancho;
          const cg = g.caja.map((v) => v * k);
          for (const c of textos.filter((x) => x.texto !== g.texto)) {
            ok(!(cg[0] < c.caja[2] && cg[2] > c.caja[0] && cg[1] < c.caja[3] && cg[3] > c.caja[1]), `${n} t=${t}: «${g.texto}» pisa «${c.texto}»`);
          }
          if (vertical) ok(cg[0] >= 119 && cg[2] <= 961 && cg[1] >= 469 && cg[3] <= 1249, `${n} t=${t}: guía fuera de la caja segura (${cg.map(Math.round)})`);
        }
      }
      ok(pasos >= 2, `${n}: solo ${pasos} títulos de paso en cuadro`);
      // Todos, también Necoclí 9:16: allí los rótulos de la plataforma y la torre bajan hasta el final de la caja segura
      // (y 1248) esquivando la leyenda, bajo el cohete y la telemetría.
      // Necoclí: las guías flotantes de la plataforma y de la torre se quitaron a petición del usuario (11-11: apuntaban
      // al lado del objeto); la plataforma y la captura las nombran las placas pegadas al vehículo (prueba-critico-starship).
      if (id !== 'necocli-iss') ok(guias >= 1, `${n}: ninguna guía en cuadro`);
    }
  } finally {
    await nav.close();
    cerrar();
  }
}

console.log(fallos ? `GRÁFICOS DE CINE: ${fallos} de ${pruebas} comprobaciones fallan` : `GRÁFICOS DE CINE: ${pruebas} comprobaciones bien`);
process.exit(fallos ? 1 : 0);
