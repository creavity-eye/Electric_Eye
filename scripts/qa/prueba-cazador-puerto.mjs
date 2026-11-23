// El cazador no fotografía el servidor de otro (23-11, encargo noche-luz-iss): con el puerto ocupado, `vite preview
// --strictPort` se cierra y el cazador usaba lo que sirviera ese otro servidor; un preview de depuración que murió a mitad
// dejó la noche dramática sin su luz urbana (fotograma gris, «0 hallazgos»). Con un servidor ya en el puerto, el cazador
// debe salir con error ANTES de abrir el navegador.
// Uso: node scripts/qa/prueba-cazador-puerto.mjs
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const srv = createServer((_, r) => { r.statusCode = 200; r.end('otro'); });
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const puerto = srv.address().port;
const r = await new Promise((ok) => {
  // Un hijo asíncrono (spawnSync bloquearía el servidor de esta misma prueba).
  {
    const h = spawn('node', [join(RAIZ, 'scripts/qa/cazar.mjs'), '--global', '--sin-hojas', `--puerto=${puerto}`, '--informe=.tmp/prueba-cazador-puerto'],
      {cwd: RAIZ, env: {...process.env, EE_GLOBAL_SITIOS: 'nueva-york', EE_GLOBAL_ESTILOS: 'luces', EE_GLOBAL_T: '1'}});
    let salida = '';
    h.stdout.on('data', (d) => { salida += d; }); h.stderr.on('data', (d) => { salida += d; });
    const t = setTimeout(() => h.kill('SIGKILL'), 120000);
    h.on('exit', (codigo) => { clearTimeout(t); ok({codigo, salida}); });
  }
});
srv.close();
const bien = r.codigo === 2 && /ya tiene un servidor/.test(r.salida);
console.log(bien ? 'TODO BIEN: con el puerto ocupado el cazador sale con error' : `MAL: el cazador siguió con el puerto ocupado (código ${r.codigo}):\n${r.salida.slice(0, 800)}`);
process.exit(bien ? 0 : 1);
