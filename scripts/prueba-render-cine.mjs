// Render cine (Blender): el exportador (execution/blender/exportar_escena.py) convierte un proyecto en un paquete de
// escena válido — cámara finita y sobre su objetivo, sol real (hora dorada en Necoclí), terreno, constructor bpy y .bat —
// sin red (terreno sintético) y sin Blender. Si `bpy` está instalado (EE_PYTHON_BPY o .tmp/venv-bpy), además construye
// la escena entera en Blender sin renderizar. También: la ruta /api/render/cine existe y los textos están en ES y EN.
import {execFileSync} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {slugCine} from '../servidor/render-cine.mjs';

const RAIZ = new URL('..', import.meta.url).pathname;
const py = process.env.EE_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const fallos = [];
const ok = (c, m) => { if (!c) fallos.push(m); };
const dir = mkdtempSync(join(tmpdir(), 'ee-cine-'));
try {
  const out = execFileSync(py, [join(RAIZ, 'execution/blender/exportar_escena.py'), join(RAIZ, 'execution/blender/ejemplos/necocli-iss.json'),
    '--salida', dir, '--tiempos', '1,12,31,40', '--sintetico', '--malla', '64', '--tex-max', '1024', '--fecha', '2026-11-10T16:50-05:00'], {encoding: 'utf8'});
  const r = JSON.parse(out.trim().split('\n').pop());
  ok(r.ok, `exportador: ${r.errores}`);
  const e = JSON.parse(readFileSync(join(dir, 'escena.json'), 'utf8'));
  ok(e.camaras.length === 4, `4 cámaras (hay ${e.camaras.length})`);
  ok(e.sol.elevacion > 5 && e.sol.elevacion < 20 && e.sol.azimut > 230 && e.sol.azimut < 270,
    `sol de las 16:50 en Necoclí bajo y al OSO (${e.sol.elevacion.toFixed(1)}°, ${e.sol.azimut.toFixed(0)}°)`);
  const capt = e.camaras.find((c) => c.fotograma === 31 * 30);
  ok(capt && Math.abs(capt.booster_alt - 14) < 1, 'el Super Heavy está entre los palillos a los 31 s');
  const desp = e.camaras.find((c) => c.fotograma === 12 * 30);
  ok(desp && desp.motor_booster && desp.booster_alt > 50, 'a los 12 s la pila sube con los motores encendidos');
  for (const f of ['escena_blender.py', 'Render cine.bat', 'Medir render.bat', 'LEEME.txt']) ok(existsSync(join(dir, f)), `falta ${f}`);
  const bat = readFileSync(join(dir, 'Render cine.bat'), 'utf8');
  ok(bat.includes('\r\n') && bat.includes('ELECTRIC EYE MEJORA\\OUTPUTS\\render-cine'), '.bat con CRLF y salida en OUTPUTS\\render-cine');
  ok(readFileSync(join(dir, 'LEEME.txt'), 'utf8').includes('CC BY 4.0'), 'atribución EOX CC BY 4.0');
  ok(slugCine('Carga de Necoclí a la ISS') === 'Carga-de-Necocli-a-la-ISS', 'nombre de carpeta seguro');
  ok(readFileSync(join(RAIZ, 'servidor/iniciar.mjs'), 'utf8').includes("'/api/render/cine'"), 'ruta /api/render/cine');
  const i18n = readFileSync(join(RAIZ, 'src/i18n.ts'), 'utf8');
  ok(i18n.includes("'Render cine (Blender)': 'Cinema render (Blender)'"), 'botón traducido al inglés');
  // Con bpy: construir la escena completa (sin render) en el perfil final (EEVEE)
  const venv = join(RAIZ, '.tmp/venv-bpy/bin/python');
  const pyb = process.env.EE_PYTHON_BPY || (existsSync(venv) ? venv : null);
  if (pyb) {
    const s = execFileSync(pyb, [join(dir, 'escena_blender.py'), '--', dir, '--solo-construir', '--cpu'], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 600000});
    const l = s.split('\n').find((x) => x.includes('ESCENA_OK'));
    ok(l, 'Blender construye la escena');
    if (l) {
      const d = JSON.parse(l.slice(l.indexOf('{')));
      ok(d.objetos.MESH > 100 && d.objetos.LIGHT >= 2 && d.objetos.CAMERA === 1 && d.camaras === 4, `escena incompleta: ${l}`);
      ok(/EEVEE/.test(d.motor), `perfil final en EEVEE (${d.motor})`);
    }
  } else console.log('  (sin bpy: solo se valida el paquete)');
} finally {
  rmSync(dir, {recursive: true, force: true});
}
if (fallos.length) { console.error('FALLA render cine:\n- ' + fallos.join('\n- ')); process.exit(1); }
console.log('OK render cine (Blender): paquete válido' );
