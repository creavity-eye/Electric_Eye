// Revisión de todas las piezas que usan extruirG (src/monumentos-asia-africa.ts): construye todos los monumentos del catálogo 3D
// y comprueba cada extrusión: volumen con signo positivo (caras hacia fuera), normales guardadas de acuerdo con el orden de los
// vértices; e informa de las claves pedidas con varios perfiles (antes compartían la geometría del primero: arcos de
// Kiev y de la mezquita de Zayed con la altura equivocada).
// Uso: npx vite --port <p> y luego PUERTO=<p> node scripts/monumentos-mas/extrusiones.mjs   (sale con 1 si algo falla)
import {chromium} from 'playwright-core';

const puerto = process.env.PUERTO ?? '5893';
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
let mal = 0;
try {
  const pag = await nav.newPage();
  pag.on('pageerror', (e) => console.log('error:', e.message));
  await pag.goto(`http://localhost:${puerto}/scripts/ruedas-3d/index.html`, {timeout: 600000});
  await pag.waitForFunction(() => window.listo === true, null, {timeout: 600000});
  const r = await pag.evaluate(async () => {
    const {catalogo3d} = await import('/src/catalogo3d.ts');
    const {revisarExtrusiones} = await import('/src/monumentos-asia-africa.ts');
    let n = 0;
    for (const p of catalogo3d()) if (p.familia === 'monumento') { p.crear(); n++; }
    return {n, ...revisarExtrusiones()};
  });
  console.log(`${r.n} monumentos construidos; ${r.piezas.length} extrusiones`);
  for (const p of r.piezas) {
    const ok = p.volumen > 0 && p.normalesContrarias === 0;
    if (!ok) mal++;
    console.log(`  ${ok ? 'ok   ' : 'FALLO'} ${p.clave.padEnd(40)} volumen ${p.volumen} m³, ${p.triangulos} tri, normales contrarias ${p.normalesContrarias}`);
  }
  // Una clave con varios perfiles ya no comparte geometría (la memoria lleva la firma del perfil): se informa, no falla.
  for (const x of r.repetidas) console.log(`  aviso: clave «${x.clave}» pedida con ${x.perfiles} perfiles (cada uno con su geometría)`);
} finally {
  await nav.close();
}
console.log(mal ? `${mal} extrusiones con problemas` : 'extrusiones bien');
process.exit(mal ? 1 : 0);
