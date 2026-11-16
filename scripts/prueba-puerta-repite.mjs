// La puerta repite SOLAS las pruebas caídas con los carriles en paralelo (16-11: el coste de las llamas falló con otra
// prueba de Chromium al lado y la carga en 7; sola pasaba). Comprueba, sin navegador:
//  1. una prueba que falla la 1.ª vez y pasa la 2.ª (la carga) → «TODO BIEN», marcada «[repetida sola]»;
//  2. una prueba que falla siempre → «NO subir» (la repetición no tapa un fallo real);
//  3. con EE_PUERTA_SIN_REPETIR=1 no se repite nada;
//  4. una prueba sana que acaba en otro carril mientras otra cae NO se repite (16-11: la cuenta compartida la metía en la
//     lista, se descontaban 4 por 2 caídas y la puerta daba «−2 comprobación(es) fallida(s): NO subir» con todo bien).
import {spawnSync} from 'node:child_process';
import {mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const fallos = [];
const ok = (c, m) => { console.log(`${c ? 'ok   ' : 'FALLO'} ${m}`); if (!c) fallos.push(m); };
const dir = mkdtempSync(join(tmpdir(), 'puerta-repite-'));
// Falla mientras no exista su marca y la crea: la 1.ª vez falla, la 2.ª pasa.
const unaVez = (marca) => ['node', ['-e', `const f=require('fs');if(f.existsSync(${JSON.stringify(marca)}))process.exit(0);f.writeFileSync(${JSON.stringify(marca)},'1');process.exit(1)`]];
const puerta = (pasos, env = {}) => {
  const f = join(dir, `pasos-${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(f, JSON.stringify(pasos));
  const r = spawnSync('node', ['scripts/noche/verificar.mjs'], {encoding: 'utf8', env: {...process.env, EE_PUERTA_PRUEBA: f, EE_PUERTA_HILOS: '2', ...env}});
  return {codigo: r.status, salida: r.stdout + r.stderr};
};
const bien = ['bien', 'node', ['-e', 'process.exit(0)']];

const a = puerta([bien, ['carga', ...unaVez(join(dir, 'a'))]]);
ok(a.codigo === 0 && /TODO BIEN/.test(a.salida), 'caída por carga que pasa sola → TODO BIEN');
ok(/ok +carga .*\[repetida sola\]/.test(a.salida), 'la repetición queda a la vista en el informe');

const b = puerta([bien, ['real', 'node', ['-e', 'process.exit(1)']]]);
ok(b.codigo === 1 && /NO subir/.test(b.salida), 'fallo real que falla también sola → NO subir');

const c = puerta([bien, ['carga', ...unaVez(join(dir, 'c'))]], {EE_PUERTA_SIN_REPETIR: '1'});
ok(c.codigo === 1 && !/repetida sola/.test(c.salida), 'EE_PUERTA_SIN_REPETIR=1 no repite');

const lenta = ['lenta', 'node', ['-e', 'setTimeout(() => process.exit(0), 1500)']];
const d = puerta([lenta, ['carga', ...unaVez(join(dir, 'd'))]]);
ok(d.codigo === 0 && /TODO BIEN/.test(d.salida), 'una caída por carga con otra prueba sana en el otro carril → TODO BIEN');
ok(/Repito solas 1 prueba/.test(d.salida) && !/ok +lenta .*\[repetida sola\]/.test(d.salida), 'solo se repite la que cayó, no la sana del otro carril');
ok(!/-\d+ comprobaci/.test(d.salida), 'la cuenta de fallos nunca baja de cero');

console.log(fallos.length ? `\n${fallos.length} FALLO(S)` : '\nTODO BIEN');
process.exit(fallos.length ? 1 : 0);
