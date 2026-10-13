#!/usr/bin/env node
// Prueba de hervor con la tarjeta gráfica de este PC: renderiza el mismo proyecto dos veces y compara.
//   A · como antes : sin supermuestreo, sin filtrado trilineal y con los bordes en punta.
//   B · ahora      : lo que hace Electric Eye por defecto (supermuestreo x2 con GPU, trilineal, bordes redondos).
// Uso: node scripts/prueba-hervor.mjs "ruta\Proyecto (abrir en Electric Eye).mapa.json" [--segundos 6]
// Cierra Electric Eye si está abierto (usa el mismo puerto). Los vídeos quedan en la carpeta de salidas.
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const archivo = args.find((a) => !a.startsWith('--'));
if (!archivo) {
  console.log('Uso: node scripts/prueba-hervor.mjs "Proyecto (abrir en Electric Eye).mapa.json" [--segundos 6]');
  process.exit(1);
}
const i = args.indexOf('--segundos');
const proyecto = JSON.parse(readFileSync(archivo, 'utf8'));
if (i >= 0) proyecto.duracion = Math.min(proyecto.duracion, Number(args[i + 1]));
const anchoCss = proyecto.alto > proyecto.ancho ? 255 : 960; // tamaño del encuadre en el editor
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const API = 'http://127.0.0.1:5174/api';

const renderizar = async (nombre, entorno) => {
  const srv = spawn(process.execPath, ['servidor/iniciar.mjs'], {cwd: RAIZ, env: {...process.env, EE_SIN_NAVEGADOR: '1', ...entorno},
    stdio: 'ignore', windowsHide: true});
  try {
    for (let n = 0; n < 120 && !(await fetch('http://127.0.0.1:5174/').then((r) => r.ok, () => false)); n++) await espera(1000);
    const p = {...proyecto, id: `prueba-hervor-${nombre.toLowerCase()}`, nombre: `${proyecto.nombre} · prueba ${nombre}`};
    const job = await (await fetch(`${API}/render`, {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({proyecto: p, anchoCss})})).json();
    for (;;) {
      await espera(2000);
      const t = await (await fetch(`${API}/render/estado?id=${job.id}`)).json();
      process.stdout.write(`\r  ${nombre}: ${t.fase} ${t.hecho}/${t.total} · ${t.segundos} s   `);
      if (t.fase === 'listo' || t.fase === 'error' || t.fase === 'cancelado') {
        console.log('');
        if (t.fase !== 'listo') throw new Error(`${nombre}: ${t.error ?? t.fase}`);
        return t;
      }
    }
  } finally {
    srv.kill();
    await espera(2000);
  }
};

console.log(`\nPrueba de hervor: ${proyecto.nombre} · ${proyecto.ancho}×${proyecto.alto} · ${proyecto.fps} fps · ${proyecto.duracion} s\n`);
const a = await renderizar('A', {EE_RENDER_ANTES: '1'});
const b = await renderizar('B', {});
const fila = (n, t) => `  ${n} · hervor mediana ${t.calidad.hervor.mediana} · p90 ${t.calidad.hervor.p90} · ${t.segundos} s · ${t.gpu ? 'GPU' : 'SIN GPU'} · ${t.tarjeta}`;
console.log('\nResultado (hervor: más bajo es mejor)');
console.log(fila('A como antes', a));
console.log(fila('B ahora     ', b));
const mejora = 1 - b.calidad.hervor.mediana / Math.max(a.calidad.hervor.mediana, 1e-6);
console.log(`\n  Mejora: ${(mejora * 100).toFixed(0)} %${mejora >= 0.3 ? ' · clara' : mejora > 0.05 ? ' · pequeña' : ' · sin mejora'}`);
if (!a.gpu || !b.gpu) console.log('  ⚠ No se usó la tarjeta gráfica: el resultado no representa el uso real.');
console.log(`\n  Vídeos:\n   ${a.ruta}\n   ${b.ruta}\n`);
