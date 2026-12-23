// Prueba de la leyenda viva por identidad (docs/APRENDIZAJES.md, regla 2): una entrada cuyo elemento está fuera de
// cuadro no se pinta. Uso: node scripts/comprobar-leyenda-viva.mjs [puerto]   (necesita `npm run build` antes)
import {spawn} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5792);
// Uno de los cuatro segundos de cada reel es el que tiene más textos a la vez en su tiempo mínimo de lectura (Natanz,
// Fordo e Isfahán; 133 km, Kinmen y Matsu; Qeshm y CGRI; el título y UCRANIA). Cuatro por reel: cada fotograma cuesta
// ~30–50 s con swiftshader y la puerta corta el paso a los 15 min.
const CASOS = {iran: [6.6, 21.1, 28.6, 39.6], taiwan: [8.7, 16.8, 27.3, 37.8], 'ormuz-flota': [6, 13.3, 26.7, 36.9], 'ucrania-2026': [1.3, 13, 21, 31.5]};
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
// Se mata el grupo entero (npx + vite): matar solo npx dejaba vite vivo en el puerto, sirviendo un dist/ viejo en la
// siguiente pasada (y --strictPort hacía fallar al nuevo), con lo que la comprobación esperaba hasta agotar el tiempo.
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };
try {
  for (let i = 0; i < 60; i++) {
    const ok = await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false);
    if (ok) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function' && typeof window.eeTextosReel === 'function', null, {timeout: 180000});
  const fallos = [];
  // Leyenda viva por identidad (docs/APRENDIZAJES.md, regla 2): Rusia gris y una ruta azul apagada del Ártico a
  // Filipinas. Con Rusia en cuadro (t 8) su pastilla sale; con Japón y Filipinas (t 24) no, aunque la ruta (de color
  // parecido) siga en pantalla. Antes la entrada se medía por parecido de color y «Rusia» duraba todo el vídeo.
  {
    const p = JSON.parse(readFileSync('scripts/pruebas/leyenda-fuera-de-cuadro.json', 'utf8'));
    for (const [t, debe] of [[8, true], [20, false], [24, false], [28, false]]) {
      const cajas = await pag.evaluate(async ([p, t]) => { await window.eeFoto(p, 304, t); return window.eeTextosReel(); }, [p, t]);
      const hay = cajas.some((c) => c.tipo === 'leyenda' && c.texto === 'Rusia');
      if (hay !== debe) fallos.push(`leyenda fuera de cuadro t=${t}: la pastilla «Rusia» ${hay ? 'se pinta con Rusia fuera del encuadre' : 'no sale con Rusia en cuadro'}`);
      console.log(`leyenda fuera de cuadro t=${t}: «Rusia» ${hay ? 'sí' : 'no'} (debe: ${debe ? 'sí' : 'no'})`);
    }
  }
  // Irán, plano de la flota (31–33,8 s): fichas azul oscuro de EE. UU. (#1F4B8E, bando «Israel, EE. UU. y sus bases») en el
  // Golfo; la fila azul de la leyenda hecha a mano (#4F7DBA) debe estar por ellas (identidad, o misma familia de color).
  // Desde el 23-12 el 9:16 no pasa de 4 bloques de texto (src/reel.ts TEXTOS_REEL_MAX: con el membrete y los rótulos
  // V FLOTA y AL UDEID cabe UNA pastilla) y las filas del autor ceden una vez leídas: en el vídeo seguido la fila azul sale
  // con su flecha y su flota (29–31 s) y, tras el corte de 31 s, la única pastilla es la de Irán (lo que más se ve; la
  // flota la nombran sus rótulos). Se exige la fila azul ≥ 1 s con sus fichas en pantalla y nunca más de 0,5 s sin pastilla.
  {
    const p = JSON.parse(readFileSync('public/escenarios/iran.9x16.json', 'utf8'));
    // Seguido desde 24 s (como en el vídeo: lo ya leído en los planos de antes cuenta).
    const ts = Array.from({length: 25}, (_, i) => 24 + i * 0.5);
    const r = await pag.evaluate(async ([p, ts]) => (await window.eeFotos(p, 304, ts, false))
      .map((x) => ({t: x.t, ley: (x.cajas ?? []).filter((c) => c.tipo === 'leyenda').map((c) => c.texto)})), [p, ts]);
    const conIsrael = r.filter((x) => x.t >= 28.5 && x.ley.some((t) => /^Israel, EE\. UU\./.test(t))).length;
    if (conIsrael < 3) fallos.push(`Irán 28,5–36 s: la pastilla «Israel, EE. UU. y sus bases» sale en ${conIsrael} fotogramas con su flota en pantalla (debe ≥ 3, 1 s)`);
    // Un relevo de pastillas deja medio segundo sin una entera (la que entra aún se despliega); más, no.
    const vacios = r.filter((x, i) => x.t >= 32 && !x.ley.length && i > 0 && !r[i - 1].ley.length).map((x) => x.t);
    if (vacios.length) fallos.push(`Irán: más de 0,5 s sin ninguna pastilla en ${vacios.join(', ')} s con la flota y las dianas en pantalla`);
    console.log(`Irán 24–36 s: ${r.map((x) => `${x.t}:${x.ley.map((t) => t.split(' ')[0]).join('+') || '—'}`).join(' ')} (Israel en ${conIsrael} fotogramas desde 28,5 s)`);
  }
  await nav.close();
  console.log(fallos.length ? `\n${fallos.length} fallos:\n  ${fallos.join('\n  ')}` : '\nleyenda viva: nada fuera de cuadro');
  fin(fallos.length ? 1 : 0);
} catch (e) {
  console.log(String(e));
  fin(1);
}
