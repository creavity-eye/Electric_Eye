// Rutas con volumen (src/estilos.ts): sombra proyectada desplazada y difusa, filo de luz hacia el sol y brillo de
// avance en la cabeza (line-gradient con line-progress: la fuente mm-rutas necesita lineMetrics). Orden: sombra bajo
// la ruta, filo y brillo encima. Prueba estática del estilo (sin navegador).
import {readFileSync} from 'node:fs';
const s = readFileSync(new URL('../src/estilos.ts', import.meta.url), 'utf8');
const pos = (id) => s.indexOf(`{id: '${id}'`);
const fallos = [];
for (const id of ['mm-rutas-sombra', 'mm-rutas', 'mm-rutas-filo', 'mm-rutas-avance']) if (pos(id) < 0) fallos.push(`falta la capa ${id}`);
if (!(pos('mm-rutas-sombra') < pos('mm-rutas') && pos('mm-rutas') < pos('mm-rutas-filo') && pos('mm-rutas-filo') < pos('mm-rutas-avance'))) fallos.push('orden de capas: sombra < ruta < filo < avance');
if (!/'mm-rutas': \{.*lineMetrics: true/.test(s)) fallos.push('mm-rutas sin lineMetrics (line-gradient no funcionaría)');
const av = s.slice(pos('mm-rutas-avance'), pos('mm-rutas-avance') + 600);
if (!/line-gradient[\s\S]*line-progress/.test(av)) fallos.push('el brillo de avance no usa line-progress');
const so = s.slice(pos('mm-rutas-sombra'), pos('mm-rutas-sombra') + 600);
if (!/line-translate': \[2\.5, 3\.5\]/.test(so)) fallos.push('la sombra no se proyecta (line-translate)');
if (pos('mm-flechas3d') < 0 || !/'mm-flechas3d', type: 'fill-extrusion'/.test(s)) fallos.push('falta la cabeza de flecha 3D (fill-extrusion)');
if (pos('mm-flechas3d-sombra') < 0 || pos('mm-flechas3d-sombra') > pos('mm-flechas3d')) fallos.push('la sombra de la cabeza 3D debe ir debajo');
const capas = readFileSync(new URL('../src/capas.ts', import.meta.url), 'utf8');
if (!/flechas3d\.push\(cabezaFlecha3d/.test(capas)) fallos.push('capas.ts no genera la cabeza 3D');
for (const f of fallos) console.log(`  ✗ ${f}`);
console.log(fallos.length ? `FALLA: ${fallos.length}` : 'Rutas con volumen: OK');
process.exit(fallos.length ? 1 : 0);
