// Captura del Super Heavy de cerca en TODO proyecto con Starship, también el del editor (queja del 10-11, «Starship desde
// Necoclí»: a 30,8 s se seguía al propulsor a z12,3 y la torre era un puntito). Sin navegador:
//  1) Fixture del editor (scripts/fixtures/starship-necocli-editor.json): tras asegurarCaptura (src/captura-siempre.ts) la
//     cámara encuadra la torre en la ventana de la captura (zoom ≥ ZOOM_CAPTURA, torre ≥ 40 % del alto) y vuelve al plan.
//  2) Aviso ES/EN sin mezclar; idempotente (segunda pasada no cambia nada).
//  3) Si el usuario ya encuadra la captura, no se toca; cámara vacía tampoco.
//  4) La exportación por servidor (encargarRender) y el editor (main.ts: abrir, cambio, exportar) lo aplican.
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-captura-siempre.mjs
import {readFileSync} from 'node:fs';
import {regresosDe, ZOOM_CAPTURA} from '../servidor/regreso-propulsor.mjs';
import {vistaAprox} from '../servidor/direccion.mjs';
import {asegurarCaptura, avisoCaptura} from '../src/captura-siempre.ts';

let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
const fixture = () => JSON.parse(readFileSync(new URL('./fixtures/starship-necocli-editor.json', import.meta.url), 'utf8'));
// Alto de la torre (146 m) en fracción de un cuadro de 540 px CSS (MapLibre: teselas de 512 px).
const fraccionTorre = (zoom, lat) => 146 / ((40075016.7 * Math.cos(lat * Math.PI / 180)) / (512 * 2 ** zoom)) / 540;

for (const idioma of ['es', 'en']) {
  const p = fixture();
  const antes = JSON.stringify(p.camara);
  const [r] = regresosDe(p);
  if (!r) { mal('el fixture no tiene regreso a la torre'); continue; }
  const aviso = asegurarCaptura(p, idioma === 'en');
  if (aviso !== avisoCaptura(idioma === 'en')) mal(`${idioma}: aviso ${aviso}`);
  if (idioma === 'en' && /[áéíóúñ]|Plano|captura/i.test(aviso ?? '')) mal('aviso EN con español');
  if (idioma === 'es' && /shot|catch/i.test(aviso ?? '')) mal('aviso ES con inglés');
  for (const t of [r.captura - 1, r.captura + 0.4, r.captura + 2]) {
    const v = vistaAprox(p.camara, t);
    const k = p.camara.filter((x) => x.t <= t).at(-1);
    // 12-11 (render del PC: encendido de aterrizaje lejos y corte a la torre vacía): la llegada es UN plano que sigue al
    // propulsor y se acerca; antes de la captura basta z ≥ 14,5 (el propulsor aún baja, con la torre en cuadro), desde ella la torre de cerca.
    const sigue = k.seguir === 'propulsor';
    if (!(v.zoom >= (sigue && t < r.captura ? 14.5 : ZOOM_CAPTURA))) mal(`${idioma} t=${t}: zoom ${v.zoom} < ${ZOOM_CAPTURA}`);
    if (k.seguir !== 'propulsor' && Math.hypot(v.centro[0] - r.e.origen[0], v.centro[1] - r.e.origen[1]) > 0.02) mal(`${idioma} t=${t}: no encuadra la torre`);
    const f = fraccionTorre(v.zoom, r.e.origen[1]);
    if (t >= r.captura && f < 0.4) mal(`${idioma} t=${t}: torre ${Math.round(f * 100)} % del alto (< 40 %)`);
    // Torre y propulsor JUNTOS (fotograma del PC, captura-despues-2: siguiendo al propulsor de muy cerca la torre quedaba
    // cortada). Siguiendo al propulsor (centro a ~73 m de altura, en los palillos) la torre de 146 m cabe entera si no
    // pasa del 80 % del alto (con conTorre el centro va a media torre); con cámara fija, la base de la torre bajo el centro (centro adelantado 80–500 m).
    if (sigue && t >= r.captura && f > 0.8) mal(`${idioma} t=${t}: siguiendo al propulsor la torre ocupa ${Math.round(f * 100)} % del alto (se corta)`);
    const dm = Math.hypot((v.centro[0] - r.e.origen[0]) * 111320 * Math.cos(r.e.origen[1] * Math.PI / 180), (v.centro[1] - r.e.origen[1]) * 111320);
    if (!sigue && !(dm > 80 && dm < 500)) mal(`${idioma} t=${t}: centro a ${Math.round(dm)} m de la torre (esperado 80–500 m)`);
  }
  // Vuelve al plan del usuario: la toma de 36 s sigue ahí.
  if (!p.camara.some((k) => k.id === 'k8')) mal('se perdió la toma del usuario de 36 s');
  for (let i = 1; i < p.camara.length; i++) if (!(p.camara[i].t > p.camara[i - 1].t)) mal('cámara desordenada');
  if (JSON.stringify(p.camara) === antes) mal('no cambió');
  const dos = JSON.stringify(p.camara);
  if (asegurarCaptura(p) !== null || JSON.stringify(p.camara) !== dos) mal('no es idempotente');
}
// El propulsor baja casi en vertical sobre la mesa al final (tabla REG_DR_TORRE de src/mision-starship.ts): a 350 m de
// altura, a menos de ~150 m en horizontal, para que el plano fijo lo vea entrar entre los palillos.
{
  const m = readFileSync(new URL('../src/mision-starship.ts', import.meta.url), 'utf8');
  const dr = m.match(/REG_DR_TORRE = curva\(REG_T, \[([^\]]+)\]/)?.[1].split(',').map(Number);
  const alt = m.match(/REG_ALT = curva\(REG_T, \[([^\]]+)\]/)?.[1].split(',').map(Number);
  if (!dr || !alt) mal('no encuentro las tablas del regreso');
  else if (!(dr.at(-2) <= 0.15 && alt.at(-2) >= 0.2)) mal(`el propulsor llega en diagonal (${dr.at(-2)} km a ${alt.at(-2)} km de altura)`);
}
// 3) El usuario ya encuadra la captura: no se toca.
{
  const p = fixture();
  const [r] = regresosDe(p);
  p.camara = p.camara.filter((k) => k.id !== "k7");
  p.camara.push({id: 'u1', t: r.captura - 1.6, centro: r.e.origen, zoom: 17.5, rumbo: 120, inclinacion: 62, curva: 'lineal', vuelo: false, corte: true},
    {id: 'u2', t: r.captura + 1, centro: r.e.origen, zoom: 17.6, rumbo: 125, inclinacion: 62, curva: 'lineal', vuelo: false});
  p.camara.sort((a, b) => a.t - b.t);
  const antes = JSON.stringify(p.camara);
  if (asegurarCaptura(p) !== null || JSON.stringify(p.camara) !== antes) mal('tocó la captura que ya encuadraba el usuario');
  const v = fixture(); v.camara = [];
  if (asegurarCaptura(v) !== null) mal('tocó una cámara vacía');
}
// 4) Enganches.
const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
if (!/asegurarCaptura\(np/.test(main) || !/revisarCaptura\(\)/.test(main) || !/revisarCaptura\(true\)/.test(main)) mal('main.ts no revisa la captura al abrir, editar y exportar');
if (!/regresoPropulsorVisible\(original/.test(readFileSync(new URL('../servidor/render.mjs', import.meta.url), 'utf8'))) mal('encargarRender no revisa la captura');
if (fallos) { console.error(`${fallos} fallos`); process.exit(1); }
console.log('Captura del Super Heavy: plano cercano en todo proyecto (editor y servidor), ES/EN, idempotente, respeta al usuario');
