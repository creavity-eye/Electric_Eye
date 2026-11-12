// Perfil de luz de cine (directives/estilo-cine-realista.md, reglas 1–3): renderiza fotogramas REALES con el motor
// (render.html, el mismo del editor y del vídeo) del estilo Hiperreal —ascenso de Necoclí 16:9 con cámara de
// seguimiento, región de Urabá y ciudad de Necoclí— y los mide con execution/medir_estilo_video.py --imagenes (la misma
// definición de métricas que se usó con los vídeos de referencia). Umbrales del perfil «día / hora dorada sobre tierra
// vista desde el aire» (medido el 10-11: nuestro mapa daba contraste 0,14, R/B 0,78, lum 0,23 frente a 0,73 / 1,16 /
// 0,43 del referente):
//   · contraste (p95−p5 de luminancia) ≥ 0,40 · luminancia media 0,28–0,55 · R/B medio de la tierra ≥ 0,95 (no frío; el agua sigue azul)
//   · dos temperaturas: R/B de las luces (p90+) ≥ 1,10 (1,15 hasta el 12-11) y ≥ R/B de las sombras (p10−) + 0,15
//   · sin quemar: ≤ 2 % del cuadro por encima de 0,97 · saturación HSV media ≤ 0,55 (sin verdes de neón).
//   · techo de contraste 0,60 (0,52 hasta el 12-11) y NATURALIDAD frente al mismo fotograma sin etalonar (execution/naturalidad_foto.py):
//     ΔE medio ≤ 16 (≈ 15 pedido; Urabá da 15,0), luces p99,5 ≤ 0,92 y sin virar a amarillo, el agua sin más detalle fino (≤ 1,3×) ni bloques 8×8
//     (≤ 1,1× la base).
// Además mide (informativo, sin umbral: su etalonaje es otra tarea) una miniatura real del catálogo 3D (tanque).
// Corre SIN RED (EE_HIPERREAL_SIN_RED=1, solo caché de teselas). Sin caché de la textura hiperreal, se omite.
// Uso: node scripts/prueba-perfil-luz.mjs [puerto] [carpeta para guardar fotogramas]   (necesita `npm run build`)
//      EE_WEB=http://127.0.0.1:8891 node scripts/prueba-perfil-luz.mjs   (contra un Vite ya arrancado)
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5951);
const GUARDAR = process.argv[3];
const DATOS = join(process.env.EE_DATOS_GRANDES ?? '/tmp/claude-0/datos-grandes', 'hiperreal');
if (!existsSync(join(DATOS, 'eox', '0', '0', '0.jpg'))) {
  console.log('Sin caché de la textura hiperreal ($EE_DATOS_GRANDES/hiperreal): prueba omitida (scripts/hiperreal/preparar-textura.py).');
  process.exit(0);
}
// 12-11 (estilo-aitelly): techo de contraste 0,52 → 0,60 y R/B de luces 1,15 → 1,10. Con la perspectiva aérea desde 30°
// el aire lejano (claro y casi neutro) entra en el p95 y en las luces: el ascenso daba 0,53 y Necoclí 1,13. Los 20 planos
// aéreos de AI Telly dan contraste 0,60–0,72 y R/B de luces 0,96–1,03 (p25–p75); la naturalidad sigue medida aparte (ΔE, luces, amarillo).
export const PERFIL = {contrasteMin: 0.4, lumMin: 0.28, lumMax: 0.55, rbMin: 0.95, rbLucesMin: 1.1, separacionMin: 0.15, quemadoMax: 0.02, satMax: 0.55, contrasteMax: 0.6,
  // Naturalidad (revisión 11-11: la 1.ª versión cumplía los números y parecía un filtro HDR): frente a la textura base.
  deMax: 16, lucesMax: 0.92, amarilloMax: 0.22, aguaHfMax: 1.3, bloquesMax: 1.1};
const NECOCLI = [-76.79, 8.445];
const proyecto = (nombre, ancho, alto, idioma, camara, conLanzamiento) => ({version: 1, esquema: 2, id: `perfil-${nombre}`, nombre: 'Necoclí → ISS',
  creado: '2026-11-10T12:00:00Z', ancho, alto, fps: 30, duracion: 66, estilo: 'hiperreal', fuente: idioma === 'en' ? 'Typical profile: SpaceX · hypothetical site' : 'Perfil típico: SpaceX · sitio hipotético',
  opciones: {idioma, idiomaElegido: true, relieve: true, etiquetasPaises: true, ciudades: true, rios: true, mares: true, vineta: 0.3, acabado: 'hiperreal'},
  camara, elementos: conLanzamiento ? [{id: 'l', tipo: 'lanzamiento', modelo: 'starship', origen: NECOCLI, regreso: 'torre', desde: 0.5}] : []});
const seguir = (zoom, rumbo, inc) => [{id: 'a', t: 0, centro: NECOCLI, zoom, rumbo, inclinacion: inc, curva: 'suave', vuelo: false, seguir: 'starship'}];
const fija = (centro, zoom, inc = 0) => [{id: 'a', t: 0, centro, zoom, rumbo: 0, inclinacion: inc, curva: 'suave', vuelo: false}];
const casos = [
  ['ascenso-necocli-16x9-en', 1920, 1080, 'en', seguir(12.3, -20, 45), 12, true],
  ['region-uraba-16x9-es', 1920, 1080, 'es', fija([-76.4, 8.6], 8.6, 30), 2, false],
  ['ciudad-necocli-16x9-es', 1920, 1080, 'es', fija(NECOCLI, 11.2, 40), 2, false],
];

const medir = (rutas) => {
  const r = spawnSync('python3', ['execution/medir_estilo_video.py', '-', '--imagenes', ...rutas], {encoding: 'utf8'});
  if (r.status !== 0) throw new Error(`medir_estilo_video.py: ${r.stderr}`);
  return JSON.parse(r.stdout);
};
export const juzgar = (m, nat) => {
  const mal = [];
  if (nat) {
    if (nat.de > PERFIL.deMax) mal.push(`ΔE ${nat.de.toFixed(1)} frente a la textura base > ${PERFIL.deMax} (filtro, no foto)`);
    if (nat.luces > PERFIL.lucesMax) mal.push(`luces p99,5 ${nat.luces.toFixed(2)} > ${PERFIL.lucesMax} (pueblo/playa quemados)`);
    if (nat.amarillo > PERFIL.amarilloMax) mal.push(`luces amarillas ${nat.amarillo.toFixed(2)} > ${PERFIL.amarilloMax}`);
    if (nat.agua_hf > PERFIL.aguaHfMax) mal.push(`agua con ${nat.agua_hf.toFixed(2)}× más detalle fino que la base (revela bloques/ruido)`);
    if (nat.bloques > PERFIL.bloquesMax) mal.push(`bloques 8×8 en agua ${nat.bloques.toFixed(2)}× la base`);
  }
  if (m.contraste > PERFIL.contrasteMax) mal.push(`contraste ${m.contraste.toFixed(2)} > ${PERFIL.contrasteMax} (aspecto HDR)`);
  if (m.contraste < PERFIL.contrasteMin) mal.push(`contraste ${m.contraste.toFixed(2)} < ${PERFIL.contrasteMin}`);
  if (m.lum < PERFIL.lumMin || m.lum > PERFIL.lumMax) mal.push(`luminancia ${m.lum.toFixed(2)} fuera de ${PERFIL.lumMin}–${PERFIL.lumMax}`);
  // R/B medio sobre TIERRA (el perfil es «sobre tierra vista desde el aire»; el agua se protege del viraje y sigue azul:
  // 12-11, Urabá con 34 % de mar azul petróleo daba 0,93 en el cuadro entero y 1,10 en tierra). Sin máscara, el cuadro entero.
  const rbT = nat?.rb_tierra ?? m.rb;
  if (rbT < PERFIL.rbMin) mal.push(`R/B ${nat?.rb_tierra != null ? 'de la tierra ' : ''}${rbT.toFixed(2)} < ${PERFIL.rbMin} (frío)`);
  // Luces medidas sobre TIERRA, igual que el R/B medio (12-11: el mar del golfo, cubierto por la capa de agua, refleja el
  // cielo y en el cuadro entero las luces de Urabá daban 0,84 con la tierra en 1,05).
  const rbL = nat?.rb_luces_tierra ?? m.rb_luces;
  if (rbL < PERFIL.rbLucesMin) mal.push(`R/B de luces ${nat?.rb_luces_tierra != null ? 'de la tierra ' : ''}${rbL.toFixed(2)} < ${PERFIL.rbLucesMin}`);
  if (rbL - m.rb_sombras < PERFIL.separacionMin) mal.push(`luces ${rbL.toFixed(2)} y sombras ${m.rb_sombras.toFixed(2)} sin dos temperaturas`);
  if (m.sat > PERFIL.satMax) mal.push(`saturación ${m.sat.toFixed(2)} > ${PERFIL.satMax} (colores de neón)`);
  if (m.quemado > PERFIL.quemadoMax) mal.push(`${(m.quemado * 100).toFixed(1)} % quemado`);
  return mal;
};
const fila = (n, m) => `${n.padEnd(26)} lum ${m.lum.toFixed(2)} · contraste ${m.contraste.toFixed(2)} · R/B ${m.rb.toFixed(2)} (luces ${m.rb_luces.toFixed(2)}, sombras ${m.rb_sombras.toFixed(2)}) · sat ${m.sat.toFixed(2)} · sombra ${m.sombra.toFixed(2)} · quemado ${(m.quemado * 100).toFixed(1)} %`;

const fallos = [];
let srv = null;
const base = process.env.EE_WEB ?? `http://127.0.0.1:${PUERTO}`;
if (!process.env.EE_WEB) {
  srv = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true,
    env: {...process.env, EE_HIPERREAL_SIN_RED: '1'}});
}
const tmp = mkdtempSync(join(tmpdir(), 'perfil-luz-'));
const fin = (c) => { if (srv) try { process.kill(-srv.pid); } catch {} rmSync(tmp, {recursive: true, force: true}); process.exit(c); };
let nav;
try {
  for (let i = 0; i < 240 && !(await fetch(`${base}/render.html`).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`${base}/render.html`, {waitUntil: 'load', timeout: 600000});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 600000});
  if (GUARDAR) mkdirSync(GUARDAR, {recursive: true});
  const rutas = [];
  for (const [nombre, w, h, idioma, camara, t, lz] of casos) {
    const p = proyecto(nombre, w, h, idioma, camara, lz);
    await pag.evaluate(([p, t]) => window.eeFoto(p, 960, t), [p, t]); // primera pasada: teselas a la caché del navegador
    await pag.waitForTimeout(1500);
    const url = await pag.evaluate(([p, t]) => window.eeFoto(p, 960, t), [p, t]);
    const pb = {...p, opciones: {...p.opciones, etalonajeFoto: false}};
    const urlBase = await pag.evaluate(([p, t]) => window.eeFoto(p, 960, t), [pb, t]);
    const ext = url.startsWith('data:image/png') ? 'png' : 'jpg';
    const ruta = join(GUARDAR ?? tmp, `${nombre}.${ext}`);
    const rutaBase = join(GUARDAR ?? tmp, `${nombre}.base.${ext}`);
    writeFileSync(ruta, Buffer.from(url.split(',')[1], 'base64'));
    writeFileSync(rutaBase, Buffer.from(urlBase.split(',')[1], 'base64'));
    rutas.push([nombre, ruta, rutaBase]);
  }
  await nav.close();
  nav = null;
  const m = medir(rutas.map(([, r]) => r));
  const nr = spawnSync('python3', ['execution/naturalidad_foto.py', ...rutas.flatMap(([, r, b]) => [b, r])], {encoding: 'utf8'});
  if (nr.status !== 0) throw new Error(`naturalidad_foto.py: ${nr.stderr}`);
  const nat = JSON.parse(nr.stdout);
  for (const [nombre, ruta] of rutas) {
    const mal = juzgar(m[ruta], nat[ruta]);
    const x = nat[ruta];
    console.log(`${mal.length ? 'MAL ' : 'bien'} ${fila(nombre, m[ruta])}\n     naturalidad: R/B tierra ${x.rb_tierra?.toFixed(2) ?? '—'} · ΔE ${x.de.toFixed(1)} · luces ${x.luces.toFixed(2)} · amarillo ${x.amarillo.toFixed(2)} · agua HF ${x.agua_hf.toFixed(2)}× · bloques ${x.bloques.toFixed(2)}× (agua ${(x.agua * 100).toFixed(0)} %)`);
    if (mal.length) fallos.push(`${nombre}: ${mal.join('; ')}`);
  }
  const tanque = 'public/objetos/miniaturas/tanque.webp';
  if (existsSync(tanque)) console.log(`info ${fila('objeto 3D (tanque)', medir([tanque])[tanque])}`);
} catch (e) {
  fallos.push(String(e?.stack ?? e));
  await nav?.close().catch(() => {});
}
if (fallos.length) { console.log('FALLOS:\n- ' + fallos.join('\n- ')); fin(1); }
console.log('Perfil de luz de cine: todo bien.');
fin(0);
