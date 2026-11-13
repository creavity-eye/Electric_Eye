// Crítico del 11-11 («Starship desde Necoclí», reel renderizado en el PC del usuario). Sin navegador, en segundos:
//  1) Lanzadera a la escala del vehículo: la torre y la mesa usan el MISMO factor que la pila (src/mision-starship.ts:
//     kfp con legPad) y el propulsor bajando usa el de la torre; si alguien vuelve a dejar la torre a escala real junto a
//     una pila agrandada, falla.
//  2) El Super Heavy no «vuelve a la nada»: entre la captura y la subida al espacio caben ≥ 4 s (MARGEN_CAPTURA en TS y
//     en servidor/regreso-propulsor.mjs) y el plano de la captura que inserta asegurarCaptura dura ≥ 3,5 s.
//  3) Descenso final vertical sobre la mesa: desvío 0 en los últimos instantes (distancia propulsor–torre al tocar < 20 m).
//  4) Lanzamientos sin plano de ciudad automático (suelo beige plano y nombres de calle sobre la plataforma).
//  5) Zonas seguras (src/reel.ts): un titular que pide sitio donde está el HUD de la vista espacial se aparta sin solaparse
//     y dentro del área segura; si no cabe, no se pinta.
//  6) Hitos (MAX-Q…) con vida limitada y apagados con cámara de seguimiento.
//  7) Agua viva con prueba de profundidad (no se pinta encima del relieve) y sin rejilla repetida (ruido no periódico).
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-critico-starship.mjs
import {readFileSync} from 'node:fs';
import {MARGEN_CAPTURA as MARGEN_MJS, planMision as planMjs, regresosDe} from '../servidor/regreso-propulsor.mjs';
import {colocarEnZonaSegura, reservarZona, solapan, areaSegura, zonasFotograma} from '../src/reel.ts';
import {asegurarCaptura} from '../src/captura-siempre.ts';
import {pintarOrilla} from '../servidor/cobertura-teselas.mjs';
import {configImagenAlta, urlTesela} from '../servidor/imagen-alta.mjs';

let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
const fuente = (r) => readFileSync(new URL(`../${r}`, import.meta.url), 'utf8');
const mision = fuente('src/mision-starship.ts');

// 1) Escala de la lanzadera
// Regla madre: la plataforma SIEMPRE a escala real (nunca más grande que el pueblo); el cohete solo se agranda lejos del
// suelo (> 1,5 km), donde no hay referencias de escala del terreno; el despegue se lee acercando la cámara (z ≥ 15).
if (!/const kfp = enCaptura \? 1 : k \* fpPad;/.test(mision) || /legPad/.test(mision)) mal('la plataforma no está a escala real');
// 12-11: la ventana pasa a escala logarítmica 1,5–30 km (antes 1,5–4 km: ×8 en un segundo); junto al suelo sigue sin actuar.
if (!/LECTURA_ALTURA: readonly \[number, number\] = \[1500, 45000\]/.test(mision) || !/factorLectura\(alto, RESOLUCION\.value\.y \* mpp, altM, k, peso\)/.test(mision)) mal('el factor de lectura del cohete actúa junto al suelo');
{
  const losa = /K\.caja\(g, matHormigon, (\d+), (\d+),/.exec(fuente('src/modelos-nuevos.ts'));
  if (!losa || Math.max(+losa[1], +losa[2]) > 600) mal(`losa de ${losa?.[1]} m (> 600 m)`);
  const c0 = JSON.parse(fuente('scripts/cine-graficos/proyectos/necocli-iss.16x9.json')).camara.find((k) => k.id === 'c0');
  if (!(c0?.zoom >= 15)) mal(`despegue a z${c0?.zoom}: la torre a escala real no se lee (≥ 15)`);
  if (!/zoom 15–16, 45°/.test(fuente('public/plantillas-chat.json'))) mal('la receta sigue con el despegue a z12');
}
if (/torre\.scale\.setScalar\((?!kfp)/.test(mision)) mal('la torre se escala con otro factor que kfp');

// 2) Margen captura → espacio
const MARGEN_TS = Number(/export const MARGEN_CAPTURA = ([\d.]+)/.exec(mision)?.[1]);
if (!(MARGEN_TS >= 7.5) || MARGEN_TS !== MARGEN_MJS) mal(`MARGEN_CAPTURA TS ${MARGEN_TS} / mjs ${MARGEN_MJS}`);
for (const fases of [undefined, ['despegue', 'maxq', 'separacion', 'regreso', 'orbita'], ['despegue', 'separacion', {fase: 'regreso', en: 33}, 'orbita']]) {
  const pl = planMjs(fases);
  if (pl.en.orbita - pl.en.regreso < MARGEN_MJS - 1e-9) mal(`fases ${JSON.stringify(fases)}: órbita ${pl.en.orbita} − captura ${pl.en.regreso} < ${MARGEN_MJS}`);
}
const proy = JSON.parse(fuente('scripts/cine-graficos/proyectos/necocli-iss.16x9.json'));
for (const e of proy.elementos) if (e.tipo === 'ataque') e.orbita = e.orbita ?? {objetivo: 'iss'};
const [r] = regresosDe(proy);
if (!r) mal('necocli-iss sin regreso');
else {
  if (r.espacio - r.captura < 4) mal(`la vista espacial entra ${(r.espacio - r.captura).toFixed(2)} s tras la captura (< 4 s)`);
  const p = structuredClone(proy);
  p.camara = p.camara.map((k) => ({...k, zoom: Math.min(k.zoom, 12.3)}));
  asegurarCaptura(p, false);
  const tomas = p.camara.filter((k) => k.t >= r.captura - 1.5 && k.t <= Math.max(r.captura + 3, r.espacio + 3) && k.zoom >= 16.8);
  const dur = tomas.length ? Math.max(...tomas.map((k) => k.t)) - Math.min(...tomas.map((k) => k.t)) : 0;
  if (dur < 3.5) mal(`plano de la captura de ${dur.toFixed(2)} s (< 3,5 s)`);
}

// 3) Descenso vertical: desvío 0 al final
const drT = /const REG_T = \[([^\]]+)\]/.exec(mision)[1].split(',').map(Number);
const drV = /const REG_DR_TORRE = curva\(REG_T, \[([^\]]+)\]\)/.exec(mision)[1].split(',').map(Number);
const altV = /const REG_ALT = curva\(REG_T, \[([^\]]+)\]\)/.exec(mision)[1].split(',').map(Number);
// Con el modelo físico de arrastre (12-11) el desvío final acaba a ~0,95 km a 50 m de la torre (maniobra de desvío real):
// los últimos 500 m, verticales sobre la mesa (< 20 m); por debajo de 1,2 km, a menos de 100 m.
drT.forEach((t, i) => {
  if (altV[i] <= 0.5 && drV[i] * 1000 >= 20) mal(`a ${altV[i]} km de altura el propulsor está a ${drV[i] * 1000} m de la torre (≥ 20 m)`);
  if (altV[i] <= 1.2 && drV[i] * 1000 >= 100) mal(`a ${altV[i]} km de altura el propulsor está a ${drV[i] * 1000} m de la torre (≥ 100 m)`);
});

// 4) Sin plano de ciudad automático en lanzamientos
const pr = fuente('src/proyecto.ts');
if (!/lanzamiento \? \{planoLanzamiento: true\}/.test(pr)) mal('los lanzamientos no piden el plano de ciudad sin suelo ni rótulos');
{
  const c2 = fuente('src/ciudad2d.ts');
  if (!/return p\.lanzamiento \? capas : integrarRotulos\(capas, p\)/.test(c2) || !/p\.lanzamiento && String\(l\.id\)\.startsWith\(PREFIJO_PLANO\)/.test(c2))
    mal('el plano de ciudad del lanzamiento sigue con suelo opaco o rótulos de calle');
}

// 5) Zonas seguras (caso de la captura 35 del usuario, 1920×1080 → 1584 de ancho en el vídeo; aquí 1920×1080)
const W = 1920, H = 1080;
zonasFotograma.length = 0;
reservarZona('hud-espacio', [72, 64, 520, 300], 2);
reservarZona('hud-concepto', [1450, 64, 1848, 104], 2);
const titulo = colocarEnZonaSegura('titulo', [270, 86, 1650, 230], W, H);
if (!titulo) mal('el titular no encuentra sitio');
else {
  for (const z of zonasFotograma) if (z.capa !== 'titulo' && solapan(titulo, z.caja)) mal(`el titular pisa ${z.capa}`);
  const A = areaSegura(W, H);
  if (titulo[1] < A[1] || titulo[3] > A[3]) mal('el titular sale del área segura');
}
zonasFotograma.length = 0;
const libre = colocarEnZonaSegura('titulo', [270, 86, 1650, 230], W, H);
if (!libre || libre[1] !== 86) mal('sin reservas el titular no debe moverse');
zonasFotograma.length = 0;
reservarZona('hud', [0, 0, W, H], 2);
if (colocarEnZonaSegura('titulo', [270, 86, 1650, 230], W, H) !== null) mal('sin sitio el titular debe ocultarse');
const ov = fuente('src/overlay.ts');
if ((ov.match(/colocarEnZonaSegura\(/g) ?? []).length < 3) mal('los títulos (normal, paso, reel) no piden zona segura');
if (!/reservarZona\('hud-espacio'/.test(fuente('src/vista-espacial.ts'))) mal('el HUD espacial no reserva su zona');

// 6) Hitos
if (!/\(1 - suave\(6, 7, s - sH\)\) \* \(PANTALLA\.seguir \? 0 : 1\)/.test(mision)) mal('los hitos no caducan o salen con cámara de seguimiento');

// 7) Agua
const agua = fuente('src/agua-viva.ts');
if (!/gl\.enable\(gl\.DEPTH_TEST\)/.test(agua) || /gl\.disable\(gl\.DEPTH_TEST\)/.test(agua)) mal('el agua se pinta sin prueba de profundidad (lámina sobre la costa)');
if (!/float fbm\(/.test(agua) || !/GIRO \* \w+/.test(agua) || !/GIROS_OLA\[/.test(agua)) mal('el agua repite su rejilla (sin ruido no periódico ni giro)');

// 8) Estación con paneles PBR (células) y manta térmica con textura, no azules planos
const ve = fuente('src/vista-espacial.ts');
if (!/const texturasPanel = /.test(ve) || !/map: tp\?\.map/.test(ve) || !/roughnessMap: tp\?\.rough/.test(ve)) mal('paneles solares de la estación sin textura de células');
if (!/map: tm,/.test(ve)) mal('manta térmica de la estación sin textura');

// 9) Captura en primer plano en TODO render (Renderizador de src/exportar.ts) y propulsor ≥ 18 % del alto en el plano
if (!/asegurarCaptura\(q\)/.test(fuente('src/exportar.ts'))) mal('el render (vídeo/fotogramas/PC) no asegura el plano de la captura');
{
  const p2 = structuredClone(proy);
  asegurarCaptura(p2, false);
  const [r2] = regresosDe(p2);
  const k = p2.camara.filter((x) => x.t <= r2.captura + 0.4).at(-1);
  const mpp = (40075016.7 * Math.cos(r2.e.origen[1] * Math.PI / 180)) / (512 * 2 ** k.zoom);
  const frac = 71 / mpp / 540;
  if (frac < 0.18) mal(`en la captura el Super Heavy mide ${Math.round(frac * 100)} % del alto (< 18 %)`);
}
// 10) Lanzamientos con foto real (Hiperreal) y desenfoque sutil; receta con la captura de cerca; sin trama urbana rosa
if (!/ctx\.p\.estilo = 'hiperreal'/.test(fuente('servidor/mcp.mjs'))) mal('un lanzamiento no pasa a Hiperreal por defecto');
if (!/zoom ≥ 17/.test(fuente('public/plantillas-chat.json'))) mal('la receta carga-estacion sigue con la captura a z12,3');
for (const f of ['16x9', '9x16']) {
  const q = JSON.parse(fuente(`scripts/cine-graficos/proyectos/necocli-iss.${f}.json`));
  if (q.estilo !== 'hiperreal' || q.opciones.desenfoque > 0.2) mal(`necocli-iss ${f}: estilo ${q.estilo}, desenfoque ${q.opciones.desenfoque}`);
}
if (/gx % 5 === 0 \|\| gy % 5 === 0/.test(fuente('servidor/cobertura-teselas.mjs'))) mal('cobertura con trama urbana cuadriculada');
if (!/const opTraza = /.test(mision)) mal('la traza de la nave no se apaga en el regreso del propulsor');

// 11) La lanzadera se ve desde t = 0 (antes del encendido)
if (!/e\.modo === 'lanzamiento' && t <= e\.desde\) op = 1/.test(fuente('src/capas.ts'))) mal('la lanzadera no está en escena antes del encendido (t = 0)');

// 12) Franja beige (causa raíz): el agua de WorldCover junto a la costa se pinta opaca (tapa el error de la costa de
//     Natural Earth) y se funde mar adentro; sin costuras entre teselas (distancia con las vecinas).
{
  const SS = 512, z = 13, y = 3971; // ~Necoclí
  const tes = (fn) => { const t = new Uint8Array(SS * SS); for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) t[j * SS + i] = fn(i, j); return t; };
  const agua = tes(() => 0), tierraIzq = tes((i) => (i < 256 ? 1 : 0)), tierraTodo = tes(() => 1);
  // Centro: agua; vecina oeste: tierra. A la izquierda del centro (junto a la costa) debe ser opaca; a la derecha, más clara.
  const v = [tierraTodo, agua, agua, tierraTodo, agua, agua, tierraTodo, agua, agua];
  const o = pintarOrilla(v, z, y, [142, 211, 199]);
  const a = (i, j) => o[(j * 256 + i) * 4 + 3];
  if (a(0, 128) < 240) mal(`orilla junto a la costa no opaca (alfa ${a(0, 128)})`);
  if (!(a(255, 128) < a(0, 128))) mal('la orilla no se funde mar adentro');
  // Costura: la columna 0 de este centro y la última de una tesela cuyo vecino este es este centro, misma distancia → mismo alfa.
  const o2 = pintarOrilla([tierraIzq, agua, agua, tierraIzq, agua, agua, tierraIzq, agua, agua].map((t, k) => (k === 4 ? tierraIzq : t)), z, y, [142, 211, 199]);
  if (o2[(128 * 256 + 130) * 4 + 3] < 240) mal('agua pegada a tierra en la misma tesela no opaca');
}

// 13) Mar sin manchas de sombra del relieve; sin rótulo flotante «Captura en la torre»
if (!/e\[\(y \+ MARGEN\) \* G \+ x \+ MARGEN\] <= 0\) \{ sombra/.test(fuente('servidor/relieve-luz.mjs'))) mal('la luz del relieve sigue sombreando el mar');
for (const f of ['16x9', '9x16']) if (fuente(`scripts/cine-graficos/proyectos/necocli-iss.${f}.json`).includes('cg-guia-torre')) mal(`necocli-iss ${f}: guía flotante de la torre`);

// 14) Plataforma integrada (sin halo blanco) y foto sin mosaico a z17
const mn = fuente('src/modelos-nuevos.ts');
// Pulido 11-11: delantal de tierra gris verdosa (no parda) y hormigón neutro con textura de src/hormigon-plataforma.ts.
if (!/rgba\(96,94,82,0\.6\)/.test(mn) || !/color: '#9AA6B4'/.test(mn)) mal('delantal/hormigón de la plataforma claros (halo blanco)');
// La opacidad es lo que da mosaico; el grano (g) puede subir por nitidez (barrido global 11-11).
{ const m = fuente('src/cobertura-suelo.ts').match(/hiperreal: \{modo: 'f', g: [\d.]+, op: ([\d.]+)/);
  if (!m || Number(m[1]) > 0.45) mal('cobertura de foto opaca a z17 (mosaico)'); }

// 15) Plataforma integrada (talud de grava y carretera de acceso), cobertura con mezcla suave de clases, someras con oleaje,
//     terrazas del atlas difuminadas, guías rectas
if (!/const talud = /.test(mn)) mal('la losa de la plataforma sin talud');
if (/asfaltoAcceso/.test(mn)) mal('carretera de acceso inventada en la pieza (no sigue ninguna vía real)');
if (!/sats\.set\(k, S\)/.test(fuente('servidor/cobertura-teselas.mjs'))) mal('cobertura de foto con clases en escalera (sin mezcla suave)');
if (!/0\.35 \* smoothstep\(2\.0, 15\.0, prof\)/.test(agua)) mal('someras sin capa de oleaje (bloques de la foto)');
if (!/id: 'mar-atlas-continuo'/.test(fuente('src/estilos.ts')) || /mar-terrazas-suave/.test(fuente('src/estilos.ts'))) mal('terrazas del atlas con bordes rectos (o línea con costuras de tesela)');
if (!/e\.cursiva === true \? 'italic ' : ''/.test(ov)) mal('guías siempre en cursiva');

// 16) Despegue sin humo encima (62°), seguimiento cerca hasta ~2 km, oleaje desde z6,5
{
  const cam = JSON.parse(fuente('scripts/cine-graficos/proyectos/necocli-iss.16x9.json')).camara;
  const k = (id) => cam.find((x) => x.id === id);
  if (!(k('c0').inclinacion >= 60)) mal(`despegue a ${k('c0').inclinacion}° (el humo tapa la pila)`);
  // 12-11: el ascenso es un solo plano que se abre poco a poco (c5 → c7_6 → c13_49); cerca hasta ~3 km de altura.
  if (!(k('c5').zoom >= 14.5 && k('c7_6').zoom >= 14)) mal(`ascenso bajo a z${k('c5').zoom}/${k('c7_6')?.zoom}: el cohete es un punto`);
  if (!/INCLINACION_SEGUIR_SUELO = 64/.test(fuente('src/camara.ts'))) mal('el seguimiento junto al suelo sigue topado a 48° (humo encima de la pila)');
  // El oleaje del mar abierto entra por zoom; desde c93ef04a empieza a z3,5–5 (antes 6,5–8): vale cualquier entrada
  // que empiece a z ≤ 6,5 y esté entera a z ≤ 8.
  const oleaje = agua.match(/float abierto = [^;]*smoothstep\(([\d.]+), ([\d.]+), u_zoom\)/);
  if (!oleaje || !(Number(oleaje[1]) <= 6.5 && Number(oleaje[2]) <= 8)) mal('el oleaje no llega a escala de región (golfo liso)');
}
// 17) Imagen de alta resolución configurable por .env: sin configurar o sin clave, inactiva; la clave nunca en git
if (configImagenAlta({}) !== null) mal('sin ESRI_API_KEY la imagen de Esri no debe activarse (teselas públicas no valen para uso comercial)');
{
  const c = configImagenAlta({ESRI_API_KEY: 'k1'});
  if (c?.proveedor !== 'esri' || !/^https:\/\/ibasemaps-api\.arcgis\.com\//.test(c.url) || !urlTesela(c, 17, 1, 2).includes('token=k1')) mal('Esri debe ir por el endpoint autenticado con la clave');
}
if (/server\.arcgisonline\.com/.test(fuente('servidor/imagen-alta.mjs'))) mal('endpoint público sin autenticar de Esri');
if (!/Falta la clave de Esri/.test(fuente('src/main.ts'))) mal('el editor no avisa si falta la clave de Esri');
if (configImagenAlta({EE_IMAGEN_ALTA: 'ninguno'}) !== null) mal('EE_IMAGEN_ALTA=ninguno no la apaga');
if (!/Earthstar Geographics y comunidad GIS/.test(ov) || !/Earthstar Geographics and the GIS User Community/.test(ov)) mal('falta la atribución de Esri ES/EN en el vídeo');
if (configImagenAlta({EE_IMAGEN_ALTA: 'mapbox'}) !== null) mal('mapbox sin clave no debe activarse');
{
  const c = configImagenAlta({EE_IMAGEN_ALTA: 'url', EE_IMAGEN_ALTA_URL: 'https://x/{z}/{x}/{y}.jpg?k={clave}', EE_IMAGEN_ALTA_CLAVE: 'a b'});
  if (!c || urlTesela(c, 17, 1, 2) !== 'https://x/17/1/2.jpg?k=a%20b') mal('plantilla de URL de imagen alta mal resuelta');
}
if (!/^\.env$/m.test(fuente('.gitignore'))) mal('.env no está en .gitignore');
if (!/source: 'img-alta', minzoom: 14\.8/.test(fuente('src/estilos.ts'))) mal('Hiperreal sin capa de imagen alta');

if (fallos) { console.error(`prueba-critico-starship: ${fallos} fallo(s)`); process.exit(1); }
console.log('prueba-critico-starship: BIEN');
