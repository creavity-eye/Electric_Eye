// Brechas medidas con AI Telly en la parte terrestre del reel «De Necoclí a la ISS» (12-11, crítica del usuario: «todavía
// varios grados lejos de AI Telly y Caspian Report»). Renderiza fotogramas REALES del proyecto con el motor del vídeo
// (render.html → eeFotos) y los mide con execution/medir_estilo_video.py (la misma definición que con los referentes).
// Referente: 20 fotogramas aéreos de docs/referencias/ai-telly (f_0013–0015, 0166–0184, 0208–0209, 0469–0481, 0034, 0520):
//   prof_lum (tercio de arriba − tercio de abajo) p25–p75 0,15–0,44 · saturación 0,17–0,33 (p90 ≤ 0,6) · lum 0,39–0,63.
// Antes (main 2a4b3927): prof_lum mediana −0,04 (sin aire a cientos de km de horizonte), saturación 0,44 (golfo a 0,72,
// p90 0,80), lum 0,28. Umbrales (mediana de los planos aéreos): prof_lum ≥ 0,08, saturación ≤ 0,40, ningún plano con
// saturación > 0,55 ni p90 > 0,78; y lo que no se puede romper: el agua sigue azul (en los planos de mar, B ≥ R), contraste ≥ 0,40.
// Aire lejano (sexto superior, 12-11, 2.ª vuelta): R/B ≤ 1,08. AI Telly 0,85–0,96 (de cara al sol 1,01–1,05); la bruma con
// la película dorada encima daba una franja melocotón (1,2–1,4).
// Uso: node scripts/prueba-estilo-aitelly.mjs [puerto]           (necesita `npm run build`; Chromium con flock en la puerta)
//      node scripts/prueba-estilo-aitelly.mjs --carpeta=<dir>    (juzga PNG ya renderizados, p. ej. los de antes)
//      GUARDAR=<dir> node scripts/prueba-estilo-aitelly.mjs     (deja los fotogramas en <dir> para las láminas)
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const args = process.argv.slice(2);
const CARPETA = args.find((a) => a.startsWith('--carpeta='))?.split('=')[1];
const PUERTO = Number(args.find((a) => !a.startsWith('--')) ?? 5963);
const PROYECTO = 'scripts/cine-graficos/proyectos/necocli-iss.16x9.json';
// Planos aéreos de la parte terrestre (ascenso, separación, regreso del propulsor): z8–13 a 50–58° de inclinación.
const TIEMPOS = [8.5, 12.5, 16.5, 20.5, 24.5, 28.5];
export const UMBRAL = {profLumMin: 0.08, satMedianaMax: 0.4, satMax: 0.55, satP90Max: 0.78, contrasteMin: 0.4, aireRBMax: 1.08};

const mediana = (v) => { const s = [...v].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
export const juzgar = (medidas) => {
  const mal = [];
  const fs = Object.values(medidas);
  const pl = mediana(fs.map((m) => m.prof_lum)), sm = mediana(fs.map((m) => m.sat)), cm = mediana(fs.map((m) => m.contraste));
  if (pl < UMBRAL.profLumMin) mal.push(`perspectiva aérea: arriba solo ${pl.toFixed(2)} más claro que abajo (< ${UMBRAL.profLumMin}; AI Telly 0,15–0,44)`);
  if (sm > UMBRAL.satMedianaMax) mal.push(`saturación mediana ${sm.toFixed(2)} > ${UMBRAL.satMedianaMax} (AI Telly 0,17–0,33)`);
  if (cm < UMBRAL.contrasteMin) mal.push(`contraste mediano ${cm.toFixed(2)} < ${UMBRAL.contrasteMin}`);
  for (const [n, m] of Object.entries(medidas)) {
    if (m.sat > UMBRAL.satMax) mal.push(`${n}: saturación ${m.sat.toFixed(2)} > ${UMBRAL.satMax} (mar de tinta / verde neón)`);
    if (m.sat_p90 > UMBRAL.satP90Max) mal.push(`${n}: saturación p90 ${m.sat_p90.toFixed(2)} > ${UMBRAL.satP90Max}`);
    // Solo en planos con aire de verdad (prof_lum ≥ 0,12): en un picado sin horizonte arriba hay tierra al sol, cálida.
    if (m.aire_rb != null && m.prof_lum >= 0.12 && m.aire_rb > UMBRAL.aireRBMax) mal.push(`${n}: aire lejano (sexto de arriba) R/B ${m.aire_rb.toFixed(2)} > ${UMBRAL.aireRBMax}: bruma melocotón (AI Telly 0,85–0,96; de cara al sol 1,01–1,05)`);
    if (m.agua_rb != null && m.agua_rb > 1) mal.push(`${n}: el agua ya no es azul (R/B del agua ${m.agua_rb.toFixed(2)} > 1)`);
  }
  return {mal, resumen: {prof_lum: pl, sat: sm, contraste: cm, lum: mediana(fs.map((m) => m.lum))}};
};
// R/B del agua: píxeles del cuadro con azul dominante y oscuros (el mar de Urabá), si hay al menos un 15 %.
const aguaRB = (rutas) => {
  const r = spawnSync('python3', ['-c', `
import sys, json, numpy as np
from PIL import Image
o = {}
for p in sys.argv[1:]:
    a = np.asarray(Image.open(p).convert('RGB').resize((480, 270)), dtype=np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = (b > r + 6) & (b >= 0.85 * g) & ((0.2126*r + 0.7152*g + 0.0722*b) < 150)
    t = a[: a.shape[0] // 6]  # sexto superior: el aire lejano
    mx, mn = t.max(-1), t.min(-1)
    st = float(np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0).mean())
    # Solo si arriba hay aire (velo poco saturado, < 0,25): en un plano picado sin horizonte el sexto de arriba es tierra.
    o[p] = [float((r[m].mean() + 1) / (b[m].mean() + 1)) if m.mean() > 0.15 else None, float((t[..., 0].mean() + 1) / (t[..., 2].mean() + 1)) if st < 0.25 else None]
print(json.dumps(o))`, ...rutas], {encoding: 'utf8'});
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
};
const medir = (rutas) => {
  const r = spawnSync('python3', ['execution/medir_estilo_video.py', '-', '--imagenes', ...rutas], {encoding: 'utf8'});
  if (r.status !== 0) throw new Error(`medir_estilo_video.py: ${r.stderr}`);
  const m = JSON.parse(r.stdout), agua = aguaRB(rutas);
  return Object.fromEntries(rutas.map((p) => [p.split('/').pop(), {...m[p], agua_rb: agua[p][0], aire_rb: agua[p][1]}]));
};

let rutas, srv = null, nav, tmp = null, codigo = 1;
try {
  if (CARPETA) {
    rutas = readdirSync(CARPETA).filter((f) => TIEMPOS.some((t) => f === `t${t.toFixed(1).padStart(5, '0')}.png`)).map((f) => join(CARPETA, f));
  } else {
    srv = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
    const base = `http://127.0.0.1:${PUERTO}`;
    for (let i = 0; i < 240 && !(await fetch(`${base}/render.html`).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));
    nav = await chromium.launch({executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
    const p0 = JSON.parse(readFileSync(PROYECTO, 'utf8'));
    const p = {...p0, ancho: 960, alto: 540};
    const pag = await nav.newPage({viewport: {width: 960, height: 600}});
    await pag.goto(`${base}/render.html`, {waitUntil: 'load', timeout: 180000});
    await pag.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 180000});
    const r = await pag.evaluate(([pp, ts]) => window.eeFotos(pp, 960, ts, true), [p, TIEMPOS]);
    tmp = process.env.GUARDAR ? null : mkdtempSync(join(tmpdir(), 'estilo-aitelly-'));
    const dir = process.env.GUARDAR ?? tmp;
    rutas = r.filter((f) => f.url).map((f) => {
      const ruta = join(dir, `t${f.t.toFixed(1).padStart(5, '0')}.png`);
      writeFileSync(ruta, Buffer.from(f.url.split(',')[1], 'base64'));
      return ruta;
    });
  }
  if (rutas.length < TIEMPOS.length) throw new Error(`solo ${rutas.length} de ${TIEMPOS.length} fotogramas`);
  const m = medir(rutas);
  for (const [n, x] of Object.entries(m)) console.log(`${n}  lum ${x.lum.toFixed(2)} · contraste ${x.contraste.toFixed(2)} · sat ${x.sat.toFixed(2)} (p90 ${x.sat_p90.toFixed(2)}) · prof_lum ${x.prof_lum.toFixed(2)} · R/B ${x.rb.toFixed(2)} · agua R/B ${x.agua_rb?.toFixed(2) ?? '—'} · aire R/B ${x.aire_rb?.toFixed(2) ?? '—'}`);
  const {mal, resumen} = juzgar(m);
  console.log(`mediana: prof_lum ${resumen.prof_lum.toFixed(2)} · sat ${resumen.sat.toFixed(2)} · contraste ${resumen.contraste.toFixed(2)} · lum ${resumen.lum.toFixed(2)}`);
  if (mal.length) console.log('FALLOS:\n- ' + mal.join('\n- '));
  else { console.log('Estilo AI Telly (perspectiva aérea y croma): todo bien.'); codigo = 0; }
} catch (e) {
  console.log('FALLO:', e?.stack ?? e);
} finally {
  await nav?.close().catch(() => {});
  if (srv) try { process.kill(-srv.pid); } catch { /* cerrado */ }
  if (tmp && existsSync(tmp)) rmSync(tmp, {recursive: true, force: true});
}
process.exit(codigo);
