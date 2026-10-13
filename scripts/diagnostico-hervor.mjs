#!/usr/bin/env node
// Diagnóstico de hervor con la tarjeta gráfica de este PC: renderiza el proyecto completo y luego quitando una
// capa cada vez. La capa cuya ausencia más baja el hervor es la que hierve.
// Uso: node scripts/diagnostico-hervor.mjs "Proyecto (abrir en Electric Eye).mapa.json" [--segundos 9]
// Cierra Electric Eye si está abierto (usa el mismo puerto). Escribe el informe en diagnostico-hervor.txt.
import {spawn} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const archivo = args.find((a) => !a.startsWith('--') && !/^\d+(\.\d+)?$/.test(a));
if (!archivo) {
  console.log('Uso: node scripts/diagnostico-hervor.mjs "Proyecto (abrir en Electric Eye).mapa.json" [--segundos 9]');
  process.exit(1);
}
const i = args.indexOf('--segundos');
const base = JSON.parse(readFileSync(archivo, 'utf8'));
base.duracion = Math.min(base.duracion, i >= 0 ? Number(args[i + 1]) : 9);
const anchoCss = base.alto > base.ancho ? 255 : 960;
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const API = 'http://127.0.0.1:5174/api';
const pedir = async (url, opciones) => {
  for (let n = 0; ; n++) {
    try {
      return await (await fetch(url, opciones)).json();
    } catch (e) {
      if (n >= 5) throw e; // conexión cortada un momento: se reintenta
      await espera(1500);
    }
  }
};

const VARIANTES = [
  {nombre: 'completo', ocultar: ''},
  {nombre: 'sin relieve', ocultar: 'relieve'},
  {nombre: 'sin bordes/costa', ocultar: 'mm-pais-borde,mm-pais-sombra,fronteras,mm-territorio-borde'},
  {nombre: 'sin terrazas del mar', ocultar: 'batimetria'},
  {nombre: 'sin foco (velo)', ocultar: 'mm-foco'},
  {nombre: 'sin relleno de países', ocultar: 'mm-pais-relleno'},
  {nombre: 'sin rutas', ocultar: 'mm-rutas,mm-rutas-halo,mm-rutas-sombra,mm-rutas-disc,mm-flechas'},
  {nombre: 'sin efectos (desenfoque, viñeta, color)', ocultar: '', opciones: {desenfoque: 0, vineta: 0, etalonaje: 0}},
  {nombre: 'sin piezas 3D', ocultar: '', opciones: {modelos3d: false}},
  {nombre: 'sin supermuestreo', ocultar: '', entorno: {EE_RENDER_SS: '1'}},
];

const renderizar = async (v, n) => {
  const srv = spawn(process.execPath, ['servidor/iniciar.mjs'], {cwd: RAIZ, stdio: 'ignore', windowsHide: true,
    env: {...process.env, EE_SIN_NAVEGADOR: '1', EE_RENDER_OCULTAR: v.ocultar, ...(v.entorno ?? {})}});
  try {
    await espera(3000);
    for (let k = 0; k < 120 && !(await fetch('http://127.0.0.1:5174/').then((r) => r.ok, () => false)); k++) await espera(1000);
    const p = {...base, opciones: {...base.opciones, ...(v.opciones ?? {})}, id: `diagnostico-hervor-${n}`, nombre: `${base.nombre} · diagnóstico`};
    const job = await pedir(`${API}/render`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({proyecto: p, anchoCss})});
    for (;;) {
      await espera(2000);
      const t = await pedir(`${API}/render/estado?id=${job.id}`);
      process.stdout.write(`\r  [${n + 1}/${VARIANTES.length}] ${v.nombre}: ${t.hecho}/${t.total}      `);
      if (t.fase === 'listo') return t;
      if (t.fase === 'error' || t.fase === 'cancelado') throw new Error(`${v.nombre}: ${t.error ?? t.fase}`);
    }
  } finally {
    srv.kill();
    await espera(3000);
  }
};

console.log(`\nDiagnóstico de hervor · ${base.nombre} · ${base.ancho}×${base.alto} · ${base.fps} fps · ${base.duracion} s\n`);
const res = [];
for (const [n, v] of VARIANTES.entries()) {
  try {
    const t = await renderizar(v, n);
    res.push({...v, hervor: t.calidad.hervor, gpu: t.gpu, tarjeta: t.tarjeta});
  } catch (e) {
    res.push({...v, error: e.message});
  }
  console.log('');
}
const ref = res[0].hervor?.mediana ?? NaN;
const lineas = [`Diagnóstico de hervor · ${base.nombre} · ${new Date().toLocaleString()}`, `Tarjeta: ${res[0].tarjeta ?? '?'} (${res[0].gpu ? 'GPU' : 'SIN GPU'})`, ''];
for (const r of res) {
  lineas.push(r.error ? `${r.nombre.padEnd(42)} ERROR ${r.error}`
    : `${r.nombre.padEnd(42)} hervor ${String(r.hervor.mediana).padStart(6)}  p90 ${String(r.hervor.p90).padStart(6)}  ` +
      (r === res[0] ? '(referencia)' : `${(((ref - r.hervor.mediana) / ref) * 100).toFixed(0).padStart(4)} % menos`));
}
const culpable = res.slice(1).filter((r) => r.hervor).sort((a, b) => a.hervor.mediana - b.hervor.mediana)[0];
if (culpable) lineas.push('', `Lo que más hierve: ${culpable.nombre.replace('sin ', '')}`);
const informe = lineas.join('\n');
writeFileSync(join(RAIZ, 'diagnostico-hervor.txt'), informe);
console.log(`\n${informe}\n\n(Informe guardado en ${join(RAIZ, 'diagnostico-hervor.txt')})\n`);
