// Comprobación automática del modo reel (docs/REELS-ESPECIFICACION.md §8, puntos 1–7): renderiza fotogramas de los
// reels de la galería con el motor real (dist/render.html, window.eeFoto) y lee las cajas de texto que el overlay y el
// motor de rótulos han pintado (window.eeTextosReel, src/reel.ts, en px de un cuadro de 1080×1920). Falla si:
//   - un texto sale de la caja segura (x 120–960, y 290–1248) o invade la banda de botones (x > 780 con y > 840),
//   - dos textos se solapan (texto cortado o tapado),
//   - un rótulo baja de 40 px, la leyenda de 34 o la fuente de 22,
//   - hay más de 4 textos de mapa a la vez,
//   - una pastilla de la leyenda viva sale de su zona (x 120–780, y 1054–1236) o no está pegada a x 120,
//   - hay un cuadro blanco macizo en el fotograma (icono sin dibujar, servidor/cuadros-blancos.mjs; APRENDIZAJES regla 18),
//   - un texto no dura lo que tarda en leerse o sobra (docs/REELS-CINE.md §6, servidor/lectura.mjs): todos los reels
//     de la galería, por su tipo (título, rótulo, cartela, fecha, cierre…), y en los fotogramas de abajo, un texto que
//     está en su tiempo mínimo de lectura (de que termina de entrar a que se ha podido leer) pero no se ha pintado (el
//     motor lo ha quitado por choque o por pasar de 4 textos de mapa): en pantalla dura menos de lo que tarda en leerse.
// La única excepción documentada: la fuente, si necesita una segunda línea, puede bajar hasta y 1290.
// Uso: node scripts/comprobar-reel.mjs [puerto]   (necesita `npm run build` antes: sirve dist/ con vite preview)
import {spawn} from 'node:child_process';
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {cuadrosBlancos} from '../servidor/cuadros-blancos.mjs';
import {FUNDIDO_LECTURA, lecturaDe, revisarLectura, textoDeLectura} from '../servidor/lectura.mjs';

const PUERTO = Number(process.argv[2] ?? 5790);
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
  // Tiempos de lectura de todos los reels de la galería (no hace falta pintar: es la duración de cada texto).
  for (const f of readdirSync('public/escenarios').filter((x) => x.endsWith('.9x16.json'))) {
    const p = JSON.parse(readFileSync(`public/escenarios/${f}`, 'utf8'));
    for (const x of revisarLectura(p)) fallos.push(`${f.replace('.9x16.json', '')} (lectura): ${x.mensaje}`);
  }
  const norm = (x) => String(x ?? '').toLocaleUpperCase('es').replace(/\s+/g, '');
  /** Textos que en el segundo t están en su tiempo mínimo de lectura y el motor pinta con caja (no la cifra ni la leyenda). */
  const enLectura = (p, t) => (p.elementos ?? []).filter((e) => !e.oculto && ['titulo', 'texto', 'pin', 'fecha'].includes(e.tipo)).flatMap((e) => {
    const q = textoDeLectura(e, p);
    if (!q) return [];
    const entra = (e.desde ?? 0) + Math.max(FUNDIDO_LECTURA, e.fundido ?? 0);
    const fin = Math.min(entra + lecturaDe(q.tipo, q.texto).min, (e.hasta ?? p.duracion) - Math.max(FUNDIDO_LECTURA, e.fundido ?? 0));
    // En el fotograma mismo de un corte el motor vuelve a colocar los rótulos que siguen tras él (src/capas.ts): ese
    // fotograma no cuenta (con la regla de los 3 s, 27-10, más rótulos cruzan un corte; «Guerra de drones» en t = 21).
    const enCorte = (p.camara ?? []).some((k) => k.corte && Math.abs(k.t - t) < 0.06 && k.t > (e.desde ?? 0) + 0.1);
    return !enCorte && t >= entra + 0.05 && t <= fin - 0.05 ? [{e, texto: e.tipo === 'titulo' ? e.texto : q.texto}] : [];
  });
  const choca = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  for (const [esc, ts] of Object.entries(CASOS)) {
    const ruta = `public/escenarios/${esc}.9x16.json`;
    if (!existsSync(ruta)) continue;
    const p = JSON.parse(readFileSync(ruta, 'utf8'));
    for (const t of ts) {
      // Además del texto, iconos sin dibujar (regla 18, servidor/cuadros-blancos.mjs): cuadros blancos macizos en el fotograma.
      const [cajas, cuadros] = await pag.evaluate(async ([p, t, fn]) => {
        const url = await window.eeFoto(p, 304, t);
        const img = await createImageBitmap(await (await fetch(url)).blob());
        const lienzo = new OffscreenCanvas(img.width, img.height), c = lienzo.getContext('2d');
        c.drawImage(img, 0, 0);
        const cuadros = new Function(`return (${fn})`)()(c.getImageData(0, 0, img.width, img.height).data, img.width, img.height);
        return [window.eeTextosReel(), cuadros];
      }, [p, t, cuadrosBlancos.toString()]);
      const donde = `${esc} t=${t}`;
      for (const q of cuadros) fallos.push(`${donde}: cuadro blanco macizo de ${q.ancho}×${q.alto} px en (${q.x}, ${q.y}): icono sin dibujar`);
      for (const c of cajas) {
        const [x0, y0, x1, y1] = c.caja;
        // La fuente va arriba a la izquierda, sobre la cabecera: su límite de arriba es la zona segura oficial (TikTok, 240).
        // Con fecha, la fuente y la fecha van en un solo membrete (src/overlay.ts pintarFuenteReel, 23-12): su caja empieza
        // donde la fuente y su letra más pequeña es la de la fuente.
        const arriba = c.tipo === 'fuente' || c.membrete ? 240 : 290;
        if (x0 < 119.5 || x1 > 960.5 || y0 < arriba - 0.5 || y1 > 1248.5) fallos.push(`${donde}: «${c.texto}» (${c.tipo}) fuera de la caja segura [${c.caja}]`);
        if (x1 > 780.5 && y1 > 840) fallos.push(`${donde}: «${c.texto}» invade la banda de botones`);
        const minimo = {rotulo: 40, cartela: 40, leyenda: 34, fuente: 22, fecha: 40, titulo: 40}[c.tipo] ?? 30;
        if (c.membrete && !(c.pxFuente >= 22 - 0.5)) fallos.push(`${donde}: la fuente del membrete «${c.texto}» a ${c.pxFuente} px (< 22)`);
        if (c.px < minimo - 0.5) fallos.push(`${donde}: «${c.texto}» a ${c.px.toFixed(1)} px (< ${minimo})`);
      }
      for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) {
        if (choca(cajas[i].caja, cajas[j].caja)) fallos.push(`${donde}: «${cajas[i].texto}» y «${cajas[j].texto}» se solapan`);
      }
      for (const {texto} of enLectura(p, t)) {
        const k = norm(texto);
        if (k && !cajas.some((c) => norm(c.texto).includes(k) || (k.includes(norm(c.texto)) && norm(c.texto).length >= 3))) {
          fallos.push(`${donde}: «${texto}» está en su tiempo de lectura pero no se pinta (el motor lo quita: choque o más de 4 textos de mapa)`);
        }
      }
      const mapa = cajas.filter((c) => c.tipo === 'rotulo' || c.tipo === 'cartela').length;
      if (mapa > 4) fallos.push(`${donde}: ${mapa} textos de mapa a la vez (> 4)`);
      // Leyenda viva (src/reel.ts): pastillas al ancho de su texto, apiladas desde abajo a la izquierda en la franja C.
      const pastillas = cajas.filter((c) => c.tipo === 'leyenda');
      for (const c of pastillas) {
        const [x0, y0, x1, y1] = c.caja.map((v) => Math.round(v));
        if (x0 !== 120 || x1 > 780 || y0 < 1054 || y1 > 1236) fallos.push(`${donde}: pastilla «${c.texto}» fuera de su zona [${x0},${y0},${x1},${y1}]`);
        // El texto entero cabe en su pastilla (23-12: «Instalaciones atacadas (jun. 20» de iran salía recortado): el motor
        // anota el ancho de la línea más larga (anchoTexto) y la pastilla lo envuelve con su marca y sus márgenes.
        if (!(c.anchoTexto > 0) || 120 + 56 + c.anchoTexto > x1 + 0.5) fallos.push(`${donde}: pastilla «${c.texto}» con el texto cortado (${c.anchoTexto?.toFixed?.(0)} px en [${x0}–${x1}])`);
      }
      if (pastillas.length > 3) fallos.push(`${donde}: ${pastillas.length} pastillas de leyenda a la vez (> 3)`);
      console.log(`${donde}: ${cajas.length} textos (${mapa} de mapa)`);
    }
  }
  // Un rótulo no desaparece a mitad de su lectura porque la órbita lo acerque a una ficha (docs/APRENDIZAJES.md, regla 3):
  // «Bohdana» de frente-ucrania 9:16 se descartaba a 15,6 s (entra a 14,3 y dura hasta 16,3), por una fracción de píxel.
  {
    const p = JSON.parse(readFileSync('public/escenarios/frente-ucrania.9x16.json', 'utf8'));
    const ts = [14.8, 15.2, 15.6, 15.8, 16, 16.2];
    const r = await pag.evaluate(async ([p, ts]) => (await window.eeFotos(p, 304, ts, false))
      .map((x) => ({t: x.t, hay: (x.cajas ?? []).some((c) => c.tipo === 'rotulo' && /BOHDANA/i.test(c.texto))})), [p, ts]);
    const faltan = r.filter((x) => !x.hay).map((x) => x.t);
    if (faltan.length) fallos.push(`frente-ucrania 9:16: el rótulo «Bohdana» desaparece en ${faltan.join(', ')} s, dentro de su vida`);
    console.log(`Bohdana continuo 14,8–16,2 s: ${faltan.length ? 'NO (' + faltan.join(', ') + ')' : 'sí'}`);
  }
  await nav.close();
  console.log(fallos.length ? `\n${fallos.length} fallos:\n  ${fallos.join('\n  ')}` : '\nreel sin textos cortados, solapados, cortos de lectura ni leyenda fuera de su zona');
  fin(fallos.length ? 1 : 0);
} catch (e) {
  console.log(String(e));
  fin(1);
}
