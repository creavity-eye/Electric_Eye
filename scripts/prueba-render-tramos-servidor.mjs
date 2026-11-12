#!/usr/bin/env node
// Render real de punta a punta por el servidor (servidor/iniciar.mjs → render.mjs motorTramos) con 2 páginas: navegadores,
// piezas enviadas a /__ee-pieza, unión, guardado en Salidas por el puente, hojas de revisión con su número, informe y
// barra monótona. Usa dist/: compílalo antes (npm run build) si src/ cambió. 4 s del reel Necoclí → ISS a 640×360 y 10 fps.
//   node scripts/prueba-render-tramos-servidor.mjs   (sale con 1 si algo falla)
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdtempSync, readdirSync, readFileSync, rmSync} from 'node:fs';
import {createServer} from 'node:http';
import {dirname, join} from 'node:path';
const RAIZ = join(dirname(new URL(import.meta.url).pathname), '..');
const libre = () => new Promise((ok) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const {port} = s.address(); s.close(() => ok(port)); }); });
const WEB = await libre(), PUENTE = await libre();
const TMP = mkdtempSync(join(RAIZ, '.tmp', 'e2e-'));
let fallo = null;
const srv = spawn(process.execPath, [join(RAIZ, 'servidor/iniciar.mjs')], {cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'], env: {...process.env, EE_PUERTO: String(PUENTE),
  EE_PUERTO_WEB: String(WEB), EE_SALIDAS: join(TMP, 'Salidas'), EE_SALIDAS_LOCAL: join(TMP, 'local'), EE_SIN_NAVEGADOR: '1', EE_RENDER_TRAMOS: '2',
  EE_RENDER_SS: '1', EE_SONDA_GPU: '0'}});
const log = [];
srv.stdout.on('data', (t) => { log.push(String(t)); if (/Render|pieza|listo|falló/.test(String(t))) process.stdout.write(String(t)); });
srv.stderr.on('data', (t) => log.push(String(t)));
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
try {
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://127.0.0.1:${WEB}/render.html`)).ok) break; } catch {} await esperar(200); }
  const leido = JSON.parse(readFileSync(join(RAIZ, 'scripts/cine-graficos/proyectos/necocli-iss.16x9.json'), 'utf8'));
  const p = {...(leido.proyecto ?? leido), ancho: 640, alto: 360, fps: 10, duracion: 4};
  const r = await (await fetch(`http://127.0.0.1:${WEB}/api/render/lote`, {method: 'POST', headers: {'Content-Type': 'application/json', Origin: `http://127.0.0.1:${WEB}`},
    body: JSON.stringify({proyectos: [{proyecto: p, anchoCss: 960}]})})).json();
  const id = r.trabajos[0].id;
  let fin, vistos = [];
  for (const t0 = Date.now(); Date.now() - t0 < 1200000;) {
    const t = await (await fetch(`http://127.0.0.1:${WEB}/api/render/estado?id=${id}`)).json();
    vistos.push(`${t.fase}:${t.hecho}/${t.total}`);
    if (['listo', 'error', 'cancelado'].includes(t.fase)) { fin = t; break; }
    await esperar(1000);
  }
  const hechos = vistos.map((v) => Number(v.split(':')[1].split('/')[0]));
  const monotono = hechos.every((h, i) => !i || h >= hechos[i - 1]);
  console.log('fin', fin?.fase, fin?.error ?? '', fin?.ruta, 'monótono', monotono, 'muestras', vistos.length, 'restante final', fin?.restante);
  if (fin?.ruta && existsSync(fin.ruta)) {
    console.log(String(spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'stream=nb_read_frames,codec_name,width,height', '-show_entries', 'format=duration', '-of', 'csv=p=0', fin.ruta]).stdout));
    const rev = spawnSync('find', [join(TMP, 'Salidas'), '-path', '*Revisi*', '-maxdepth', '6']).stdout.toString().split('\n').filter(Boolean);
    console.log('revisión:', rev.filter((x) => /hoja|informe/.test(x)).map((x) => x.split('/').pop()).join(', '), '· fotogramas', rev.filter((x) => /Fotogramas\/f_/.test(x)).length);
    const inf = rev.find((x) => x.endsWith('informe.json'));
    if (inf) { const j = JSON.parse(readFileSync(inf, 'utf8')); console.log('informe:', JSON.stringify({hojas: j.hojas, fotogramas: j.fotogramas, tramos: j.tramos, saltos: j.calidad?.saltos?.length, hervor: j.calidad?.hervor})); }
  }
  console.log(vistos.filter((v, i) => i % 5 === 0).join(' '));
  assert.equal(fin?.fase, 'listo', fin?.error);
  assert.ok(monotono, 'la barra bajó');
  const pr = String(spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', fin.ruta]).stdout).trim();
  assert.equal(Number(pr), 40, `fotogramas del vídeo: ${pr}`);
  const rev = spawnSync('find', [join(TMP, 'Salidas'), '-path', '*Revisi*']).stdout.toString();
  assert.match(rev, /hoja 01\.jpg/);
  assert.match(rev, /hoja 02\.jpg/);
  assert.match(rev, /informe\.json/);
  assert.equal((rev.match(/Fotogramas\/f_/g) ?? []).length, 40);
} catch (e) {
  fallo = e;
} finally {
  srv.kill();
  await esperar(500);
  rmSync(TMP, {recursive: true, force: true});
}
console.log(fallo ? `MAL: ${fallo.message}\n${log.join('').split('\n').slice(-20).join('\n')}` : 'TODO BIEN: render por piezas de punta a punta');
process.exit(fallo ? 1 : 0);
