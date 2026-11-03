#!/usr/bin/env node
// Prueba del estilo «videojuego» (fase 1 de H, docs/ROADMAP.md): cámara de estrategia (src/videojuego.ts), el estilo
// registrado en editor, servidor MCP, chat y «Estilo: …» del pedido, y el acabado 3D de juego conectado a las piezas.
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-videojuego.mjs
import {readFileSync} from 'node:fs';
import {camaraEstrategia, INCLINACION_VIDEOJUEGO, RUMBO_VIDEOJUEGO} from '../src/videojuego.ts';
import {estiloPedido} from '../servidor/estilo-pedido.mjs';
import * as srv from '../servidor/videojuego.mjs';
import {montarPlanos} from '../servidor/direccion.mjs';

let fallos = 0;
const ok = (cond, msg) => { if (!cond) { fallos++; console.log('FALLO', msg); } };
const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// 1. Cámara de estrategia: en planta → 52° en diagonal; inclinadas y de seguimiento, intactas; no muta la entrada.
const tomas = [{t: 0, inclinacion: 0, rumbo: 0}, {t: 2, inclinacion: 20, rumbo: 30}, {t: 4, inclinacion: 60, rumbo: 0},
  {t: 6, seguir: 'starship', inclinacion: 0}, {t: 8}];
const r = camaraEstrategia(tomas);
ok(r[0].inclinacion === INCLINACION_VIDEOJUEGO && r[0].rumbo === RUMBO_VIDEOJUEGO, 'toma en planta sin pasar a estrategia');
ok(r[1].inclinacion === INCLINACION_VIDEOJUEGO && r[1].rumbo === 30, 'toma casi en planta: debe inclinarse y conservar su rumbo');
ok(r[2].inclinacion === 60 && r[2].rumbo === 0, 'toma ya inclinada modificada');
ok(r[3].inclinacion === 0, 'toma de seguimiento modificada');
ok(r[4].inclinacion === INCLINACION_VIDEOJUEGO, 'toma sin inclinación sin pasar a estrategia');
ok(tomas[0].inclinacion === 0, 'camaraEstrategia muta las tomas de entrada');

// 2. «Estilo: videojuego» en el pedido (y sinónimos).
for (const t of ['Estilo: videojuego', 'estilo: Videojuego (estrategia)', 'Estilo: estrategia en tiempo real']) {
  ok(estiloPedido(t) === 'videojuego', `«${t}» no da el estilo videojuego`);
}

// 3. Registrado en todas partes: tipo, nombre, paleta, opciones, MCP (3 listas) y chat.
const proyecto = leer('src/proyecto.ts'), estilos = leer('src/estilos.ts'), mcp = leer('servidor/mcp.mjs');
ok(/EstiloId =[^;]*'videojuego'/.test(proyecto), 'EstiloId sin videojuego');
ok(/videojuego: \{globo: false, relieve: true, terreno3d: true/.test(proyecto), 'OPCIONES_DE_ESTILO.videojuego sin relieve 3D');
const catEst = leer('servidor/catalogo-estilos.mjs');
ok(/id: 'videojuego', es: 'Videojuego/.test(catEst) && /\n  videojuego: \{\n    espacio:/.test(estilos), 'catálogo de estilos o estilos.ts sin nombre o paleta de videojuego');
ok(/RAMPA_VIDEOJUEGO/.test(estilos) && /id === 'videojuego' \? RAMPA_VIDEOJUEGO/.test(estilos), 'estilos.ts sin rampa de juego');
ok((mcp.match(/z\.enum\((IDS_ESTILO|ESTILOS)\)/g) ?? []).length === 3 && /import \{IDS_ESTILO\} from '\.\/catalogo-estilos\.mjs'/.test(mcp), 'servidor/mcp.mjs: alguna lista de estilos no sale del catálogo único');
ok(/«videojuego»/.test(leer('servidor/chat.mjs')), 'el chat no ofrece el estilo videojuego');

// 4. Acabado 3D: tabla con los dos acabados distintos y las piezas del mapa reciben el del estilo.
const m3d = leer('src/modelos3d.ts');
const bloque = (k) => (m3d.match(new RegExp(`\\n  ${k}: \\{([^}]*)\\}`)) ?? [])[1] ?? '';
ok(bloque('estudio') && bloque('videojuego') && bloque('estudio') !== bloque('videojuego'), 'ACABADOS_3D sin acabado de juego propio');
ok(/ACESFilmicToneMapping/.test(bloque('videojuego')), 'el acabado de juego no usa tonos ACES');
ok(/fijarModelos\(map, modelos, t, p\.estilo === 'videojuego' \? 'videojuego' : 'estudio'\)/.test(leer('src/capas.ts')),
  'src/capas.ts no pasa el acabado del estilo a las piezas 3D');
ok(/aplicarAspecto3d\(this\.escena, this\.aspecto\)/.test(m3d), 'la capa 3D no aplica su acabado al pintar');

// 5. Fase 2 · cámara de estrategia en el MCP: la copia del servidor da lo mismo que la del editor y montarPlanos (los
// planos montados por planos_de_camara, establecer y la plantilla de reel) pasa por ella con el estilo videojuego.
ok(JSON.stringify(srv.camaraEstrategia(tomas)) === JSON.stringify(r), 'servidor/videojuego.mjs no coincide con src/videojuego.ts');
const kfs = montarPlanos([{tipo: 'establecer', desde: 0, duracion: 3, centro: [10, 50], zoom: 5, inclinacion: 0}],
  {ancho: 1920, alto: 1080}, {inicio: 0}).kfs;
const vj = srv.tomasDeEstilo({estilo: 'videojuego'}, kfs);
ok(kfs.length && vj.every((k) => k.seguir || k.inclinacion >= 35), 'montarPlanos + videojuego deja tomas en planta');
ok(srv.tomasDeEstilo({estilo: 'atlas'}, kfs) === kfs, 'tomasDeEstilo toca tomas de otro estilo');
ok((mcp.match(/tomasDeEstilo\(p, m\.kfs\)/g) ?? []).length === 3, 'servidor/mcp.mjs: algún montarPlanos sin cámara de estrategia');

// 5b. Órbita baja del choque (cámara de juego) en chat y MCP: planos_de_camara tipo orbita_choque. Con las formaciones
// de Azincourt en 9:16, los dos bandos caben a lo ancho en todo el giro (antes: zoom fijo 13,2 y el azul se salía).
{
  const v = await import('../src/videojuego.ts');
  const AZ = [[2.1284, 50.47151], [2.155, 50.47151], [2.1151, 50.46887], [2.1683, 50.46887], [2.1208, 50.45306], [2.1626, 50.45306],
    [2.13505, 50.45182], [2.14835, 50.45182], [2.1227, 50.45709], [2.1607, 50.45709]];
  ok(JSON.stringify(srv.encuadreChoque(AZ, 1080, 1920)) === JSON.stringify(v.encuadreChoque(AZ, 1080, 1920))
    && JSON.stringify(srv.orbitaChoque([2, 50], 12, 1, 6)) === JSON.stringify(v.orbitaChoque([2, 50], 12, 1, 6)), 'órbita del choque: servidor y editor no coinciden');
  const e9 = v.encuadreChoque(AZ, 1080, 1920), e16 = v.encuadreChoque(AZ, 1920, 1080);
  ok(v.encuadreChoque(AZ, 1080, 1920, 0.85, 68, 0.36).zoom < e9.zoom, 'el encuadre 9:16 no reserva la zona del panel de cifras');
  ok(e9.zoom < e16.zoom && e9.zoom < 13.2, 'el encuadre del choque no se abre en 9:16');
  const merc = ([lng, lat]) => [(lng + 180) / 360, (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2];
  const ctx9 = {ancho: 1080, alto: 1920, vertical: true, anchoRef: (540 * 1080) / 1920, atlas: false, resolverLugar: () => ({centro: [2.14, 50.46], zoom: 11})};
  const m = montarPlanos([{tipo: 'orbita_choque', desde: 15, duracion: 5, sujeto: AZ}], ctx9, {inicio: 15});
  const caben = m.kfs.every((k) => {
    const [cx, cy] = merc(e9.centro), a = (k.rumbo * Math.PI) / 180; // pivote de la órbita (el centro de la toma sube para bajar el choque)
    return AZ.every((q) => { const [x, y] = merc(q); return Math.abs(((x - cx) * Math.cos(a) - (y - cy) * Math.sin(a)) * 512 * 2 ** k.zoom) <= ctx9.anchoRef / 2; });
  });
  ok(m.kfs.length >= 3 && caben && m.kfs.every((k) => k.inclinacion === 68 && k.plano === 'orbita_choque') && m.exentos.length === 1,
    'orbita_choque en 9:16 deja algún bando fuera del ancho o no es una órbita baja');
  ok(e9.bajar > 0 && e16.bajar === 0 && m.kfs.every((k) => k.centro[0] !== e9.centro[0] || k.centro[1] !== e9.centro[1]), 'en 9:16 el choque no baja por debajo del panel de cifras');
  ok(m.notas.some((n) => /^orbita_choque en 15 s: zoom/.test(n)), 'orbita_choque no explica el zoom elegido');
  const {traducirMensaje} = await import('../servidor/mensajes-en.mjs');
  ok(/^orbita_choque at 15 s: zoom [\d.]+ so all 10 positions fit in 9:16\.$/.test(traducirMensaje(m.notas.find((n) => /^orbita_choque/.test(n)))), 'nota de orbita_choque sin inglés');
  ok(/'seguir_vehiculo', 'orbita_choque'/.test(mcp) && /clash orbit/.test(mcp) && /orbita_choque/.test(leer('servidor/chat.mjs'))
    && /clash orbit/.test(leer('servidor/chat.mjs')), 'orbita_choque no está en el MCP o en el chat (ES/EN)');
  const {adaptarCamaraReel} = await import('../servidor/planos-cine.mjs');
  const ad = adaptarCamaraReel({duracion: 20, elementos: []}, m.kfs.map((k) => ({...k})), {ancho: 1080, alto: 1920, duracion: 20});
  ok(JSON.stringify(ad.camara.map((k) => [k.zoom, k.inclinacion])) === JSON.stringify(m.kfs.map((k) => [k.zoom, k.inclinacion])), 'el reel reencuadra la órbita del choque');
}

// 6. Fase 2 · anillo de selección de juego bajo las unidades de tierra, solo con el acabado videojuego.
ok(/const crearAnilloJuego/.test(m3d) && /i\.anillo\.visible = this\.aspecto === 'videojuego' && altura <= 0/.test(m3d),
  'sin anillo de selección de juego (o no depende del acabado)');
ok(/halo\.userData\.propio = true/.test(m3d), 'el anillo debe usar materiales propios (regla 22)');

// 7. Fase 2 · el relieve no tapa el arco trasero del anillo: se pinta sin prueba de profundidad y antes que la pieza.
const anilloSrc = (m3d.match(/const crearAnilloJuego[\s\S]*?\n\};/) ?? [''])[0];
ok((anilloSrc.match(/depthTest: false/g) ?? []).length === 4 && /renderOrder = -4/.test(anilloSrc),
  'el anillo de juego debe pintarse sin prueba de profundidad y antes que la pieza');

// 8. Fase 2 · rayos X de juego en piezas estrella, solo con el estilo videojuego y sin materiales compartidos.
const det = leer('src/plano-detalle.ts');
const rx = new RegExp((det.match(/export const RAYOSX_JUEGO = \/(.*)\/;/) ?? [])[1] ?? '^$');
for (const k of ['f-15', 'f-16', 'tanque', 'starship', 'tomahawk', 'kalibr']) ok(rx.test(k), `rayos X de juego sin la pieza estrella ${k}`);
for (const k of ['su-57', 'cohete', 'buque']) ok(!rx.test(k), `rayos X de juego en una pieza que no es estrella: ${k}`);
ok(/const rayosJuego = p\.estilo === 'videojuego' && e\.modo === 'rayosx' && s\.estrella/.test(det),
  'los rayos X de juego no dependen del estilo videojuego');
ok(/u\.uJ\.value = rayosJuego \? /.test(det) && /uJ \* \(fres/.test(det), 'el fantasma no tiene modo de juego');
ok(/e\.modo === 'rayosx' && s\.estrella\)\);\n  if \(juego && op > 0\) bloomJuego/.test(det), 'los rayos X de juego sin bloom');

// 9. Rayos X de juego del misil, más contenidos (el F-15 se quemaba en la hoja): filo y bloom moderados.
ok(/uJ \* \(fres \* 0\.22/.test(det), 'el filo de fresnel de juego vuelve a quemar el fantasma');
ok(/e\.modo === 'rayosx' \? 0\.5/.test(det), 'el bloom de los rayos X de juego debe ser más suave que el del holograma');

// 10. HUD térmico IR de juego: solo filtro 2D y trazo del HUD, por estilo (regla 23), sin materiales.
ok(/const irJuego = p\.estilo === 'videojuego' && e\.modo === 'ir'/.test(det), 'sin HUD IR de juego por estilo');
ok(/irJuego\);/.test(det), 'el HUD IR de juego no llega a hudIR');
ok(/LOCK/.test(det) && /FIJANDO/.test(det), 'el HUD IR de juego sin fijación de blanco');
const hud = (det.match(/const hudIR[\s\S]*?\n\};/) ?? [''])[0];
ok(!/Material/.test(hud), 'el HUD IR toca materiales 3D');

// 11. Quinta tanda: térmico ironbow con suelo oscuro (2D), LOCK grande, filo grueso de misil y anillo con pulso y barra.
ok(/const IRONBOW/.test(det) && /if \(irJuego\) ctx\.drawImage\(termicoIronbow\(/.test(det), 'el IR de juego sin paleta ironbow');
ok(!/hue-rotate\(70deg\)/.test(det), 'el IR de juego vuelve a teñirlo todo de verde');
ok(/Math\.pow\(i \/ 255, 2\.2\)/.test(det), 'el ironbow sin suelo oscurecido');
ok(/Math\.round\(92 \* u\)/.test(det) && /strokeText\('◆ LOCK ◆'/.test(det), '«LOCK» sin cuerpo grande ni contorno');
ok(/MISIL_JUEGO\.test\(e\.pieza\.toLowerCase\(\)\) \? 2\.4 : 1/.test(det) && /max\(uJ - 1\.0, 0\.0\) \* filo/.test(det),
  'los misiles sin filo grueso de juego (o el F-15 lo recibe también)');
const termico = (det.match(/const termicoIronbow[\s\S]*?\n\};/) ?? [''])[0];
ok(termico && !/Material/.test(termico), 'el térmico ironbow toca materiales 3D');
const {pulsoAnilloJuego} = await import('../src/modelos3d.ts').catch(() => ({}));
ok(/export const pulsoAnilloJuego/.test(m3d) && /halo\.scale\.setScalar\(1 \+ 0\.14 \* pulso\)/.test(m3d), 'el anillo de juego no late');
if (pulsoAnilloJuego) ok(pulsoAnilloJuego(0) !== pulsoAnilloJuego(0.35), 'pulsoAnilloJuego constante');
ok(/Barra de vida de juego/.test(m3d) && /pivote\.quaternion\.copy\(i\.giro\.quaternion\)\.invert\(\)/.test(m3d),
  'sin barra de vida contragirada sobre las unidades de tierra');
const anillo5 = (m3d.match(/const crearAnilloJuego[\s\S]*?\n\};/) ?? [''])[0];
ok((anillo5.match(/userData\.propio = true/g) ?? []).length === 4, 'el anillo o la barra usan materiales compartidos');

// 12. Sexta tanda: halo cian 2D solo en misiles en rayos X, «LOCK» mayor y vida real por unidad (proyecto, MCP, capa).
const halo = (det.match(/const haloMisilJuego[\s\S]*?\n\};/) ?? [''])[0];
ok(halo && !/Material/.test(halo) && /#3FE6FF/.test(halo), 'sin halo cian 2D de misil (o toca materiales)');
ok(/e\.modo === 'rayosx' && MISIL_JUEGO\.test\(e\.pieza\.toLowerCase\(\)\)\) haloMisilJuego/.test(det), 'el halo de misil no se limita a misiles');
ok(!/Math\.round\(54 \* u\)/.test(det), '«LOCK» sigue al cuerpo de la quinta tanda');
ok((proyecto.match(/\n  vida\?: number;/g) ?? []).length === 2, 'proyecto sin campo vida en ruta y ficha');
ok(/vida: Math\.max\(0, Math\.min\(1, v > 1 \? v \/ 100 : v\)\)/.test(mcp) && (mcp.match(/vidaDe\(e\)/g) ?? []).length === 2,
  'el MCP no recoge la vida de las unidades');
ok((leer('src/capas.ts').match(/e\.vida != null \? \{vida: e\.vida\}/g) ?? []).length === 2, 'la capa no pasa la vida a las piezas');
const {segmentosVida, colorVida} = await import('../src/videojuego.ts').catch(() => ({}));
ok(/import {[^}]*colorVida[^}]*segmentosVida[^}]*} from '\.\/videojuego'/.test(m3d) && /matVida\.color\.set\(colorVida\(d\.vida \?\? 1\)\)/.test(m3d), 'la barra de vida no refleja el valor');
if (segmentosVida) {
  ok(segmentosVida(1).every((x) => x === 1) && segmentosVida(0).every((x) => x === 0), 'segmentosVida en los extremos');
  ok(JSON.stringify(segmentosVida(0.5)) === JSON.stringify([1, 1, 0.5, 0, 0]), 'segmentosVida(0,5) mal repartida');
  ok(colorVida(0.9) !== colorVida(0.5) && colorVida(0.5) !== colorVida(0.1), 'la barra no cambia de color con la vida');
}

// 13. Materiales de juego por pieza (séptima tanda): cel suave y contorno de silueta invertida en carros, aviones y
// buques, solo con el estilo videojuego y siempre sobre clones (regla 22: los materiales compartidos no se tocan).
const vjc = await import('../src/videojuego.ts').catch(() => ({}));
if (vjc.escalonCel) {
  ok(vjc.escalonCel(0) === 0 && Math.abs(vjc.escalonCel(1) - 1) < 1e-9, 'escalonCel en los extremos');
  const b = 1 / vjc.CEL_PASOS;
  ok(Math.abs(vjc.escalonCel(b * 0.1) - 0) < 1e-9 && Math.abs(vjc.escalonCel(b * 0.9) - b) < 1e-9, 'escalonCel sin bandas planas');
  let mon = true;
  for (let x = 0, p = -1; x <= 1.5; x += 0.01) { const y = vjc.escalonCel(x); if (y < p - 1e-9) mon = false; p = y; }
  ok(mon, 'escalonCel no es monótona (bandas que se invierten)');
  ok(vjc.CEL_BLANDO > 0 && vjc.CEL_BLANDO < 0.5, 'el cel debe ser suave, no una escalera dura');
  ok(vjc.CONTORNO_GROSOR > 0.005 && vjc.CONTORNO_GROSOR < 0.04, 'grosor de contorno fuera de rango');
  ok(JSON.stringify(vjc.CLASES_JUEGO) === '["carro","ruedas","avion","dron","helicoptero","buque"]',
    'clases de juego: carros, ruedas, aviones, drones, helicópteros y buques');
} else ok(false, 'src/videojuego.ts sin escalonCel');
ok(/const materialCel = \(x: THREE\.Material[^)]*\) => \{\n  const n = x\.clone\(\);/.test(m3d), 'el cel no parte de un clon del material');
ok(/lights_fragment_end/.test(m3d) && /reflectedLight\.directDiffuse \*=/.test(m3d), 'el cel no escalona la luz directa');
ok(/side: THREE\.BackSide/.test(m3d) && /transformed \+= normalize\((objectNormal|normalContorno)\)/.test(m3d), 'sin contorno de silueta invertida');
ok(/this\.ponerJuego\(i, this\.aspecto === 'videojuego' && claseJuego\(d\.modelo\) !== null[,)]/.test(m3d), 'los materiales de juego no dependen del estilo');
ok(/if \(i\.compartidos\) this\.privatizar\(i\);\n      i\.juego = prepararJuego/.test(m3d), 'el juego no privatiza antes de clonar (regla 22)');
ok(/sinSombra: true, propio: true, contornoJuego: true/.test(m3d), 'el contorno entra en la sombra o en las opacidades');

// 14. Octava tanda: decorado de batalla (árboles y casas instanciados) solo con estilo videojuego y zoom alto, sobre la
// cota del terreno, lejos de unidades y rótulos, sin agua, con límite de instancias y materiales propios.
if (vjc.sembrarDecorado) {
  const {sembrarDecorado: sd, ZOOM_DECORADO: zd, MAX_DECORADO: md, HUECO_DECORADO_PX: hp} = vjc;
  const vista = {oeste: 37.6, sur: 47.85, este: 38.0, norte: 48.0, zoom: 10.4};
  const tierra = () => 120;
  const a = sd(vista, [], tierra);
  ok(a.length > 50 && a.length <= md, `decorado sin piezas o sin límite (${a.length})`);
  ok(new Set(a.map((x) => x.tipo)).size === 3, 'el decorado debe mezclar pinos, copas y casas');
  ok(JSON.stringify(sd(vista, [], tierra)) === JSON.stringify(a), 'el decorado no es determinista');
  ok(sd({...vista, zoom: zd - 0.5}, [], tierra).length === 0, 'decorado en planos generales (zoom bajo)');
  ok(sd(vista, [], () => 0).length === 0 && sd(vista, [], () => null).length === 0, 'decorado sobre el agua o sin cota');
  const ancho = sd({oeste: 30, sur: 40, este: 45, norte: 52, zoom: 10}, [], tierra);
  ok(ancho.length <= md, `el decorado se pasa del límite en una vista grande (${ancho.length})`);
  const u = [37.8, 47.94], b = sd(vista, [u], tierra);
  const gpx = 512 * 2 ** vista.zoom / 360, cos = Math.cos(47.94 * Math.PI / 180);
  ok(b.every((x) => Math.hypot((x.lng - u[0]) * gpx, (x.lat - u[1]) * gpx / cos) >= hp * 0.98), 'decorado encima de una unidad');
  // Anclado al mundo: al mover la vista, las piezas comunes no se mueven.
  const c = sd({...vista, oeste: 37.65, este: 38.05}, [], tierra), clave = (x) => `${x.lng.toFixed(6)},${x.lat.toFixed(6)}`;
  const ka = new Set(a.map(clave));
  ok(c.filter((x) => ka.has(clave(x))).length > a.length * 0.6, 'el decorado «nada» al mover la cámara');
} else ok(false, 'src/videojuego.ts sin sembrarDecorado');
const deco = leer('src/decorado.ts');
ok(/new THREE\.InstancedMesh\(geometria\(tipo\), m, MAX_DECORADO\)/.test(deco), 'el decorado no va instanciado con límite');
ok(/m\.userData\.propio = true/.test(deco) && !/from '\.\/modelos3d'/.test(deco), 'el decorado usa materiales compartidos (regla 22)');
ok(/queryTerrainElevation/.test(deco) && /getZoom\(\) < ZOOM_DECORADO/.test(deco), 'el decorado no se apoya en la cota o no depende del zoom');
ok(/l\.type === 'symbol' \|\| l\.id === 'mm-3d'/.test(deco), 'el decorado no va bajo rótulos y piezas');
ok(/fijarDecorado\(map, p\.estilo === 'videojuego', apartar\)/.test(leer('src/capas.ts')), 'el decorado no depende del estilo videojuego');

// 15. Novena tanda: materiales de juego también en drones, helicópteros, lanzadores y blindados de ruedas y mercantes
// (misma vía de clones: claseJuego decide); decorado con tejados sobrios y pueblos por ruido fractal con dominio
// desplazado (no manchas redondas a intervalos regulares).
const cj = (m3d.match(/export const claseJuego = [\s\S]*?\n\};/) ?? [''])[0];
ok(/return 'dron'/.test(cj) && /return 'helicoptero'/.test(cj) && /c\.orugas \? 'carro' : 'ruedas'/.test(cj) &&
  /tipo === 'mercante'\) return 'buque'/.test(cj), 'claseJuego sin drones, helicópteros, ruedas o mercantes');
ok(/\[0\.6, 0\.43, 0\.37\]/.test(deco) && !/0\.78, 0\.36, 0\.28/.test(deco), 'tejados del decorado otra vez chillones');
if (vjc.fractal) {
  let mn = 1, mx = 0;
  for (let k = 0; k < 4000; k++) { const v = vjc.fractal(k * 0.37, k * 0.21 + 3, 23); mn = Math.min(mn, v); mx = Math.max(mx, v); }
  ok(mn >= 0 && mx <= 1 && mx - mn > 0.4, 'fractal fuera de 0..1 o sin contraste');
  const casas = vjc.sembrarDecorado({oeste: 37.0, sur: 47.5, este: 38.0, norte: 48.0, zoom: 9.2}, [], () => 100).filter((x) => x.tipo === 'casa');
  ok(casas.length > 40, `pocos pueblos con el ruido fractal (${casas.length})`);
} else ok(false, 'src/videojuego.ts sin fractal');
ok(/const wx = \(manchas\(/.test(leer('src/videojuego.ts')), 'los pueblos no desplazan el dominio del ruido');

// 16. Décima tanda: contorno cerrado en aristas vivas (normales suavizadas solo en la copia de contorno, geometría
// propia que comparte posiciones; regla 22) y decorado según la cobertura real del suelo (Natural Earth urban areas y
// rejilla de bosques, datos locales) en vez de solo ruido.
if (vjc.normalesSuavizadas) {
  // Cubo de 24 vértices (4 por cara, normales duras): en cada esquina, las 3 copias deben salir con la misma normal.
  const pos = [], nor = [];
  for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
    const u = (ax + 1) % 3, w = (ax + 2) % 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = [0, 0, 0], n = [0, 0, 0];
      p[ax] = sg; p[u] = a; p[w] = b; n[ax] = sg;
      pos.push(...p); nor.push(...n);
    }
  }
  const sv = vjc.normalesSuavizadas(pos, nor, 24), por = new Map();
  let ok1 = true;
  for (let v = 0; v < 24; v++) {
    const k = pos.slice(v * 3, v * 3 + 3).join(), n = [sv[v * 3], sv[v * 3 + 1], sv[v * 3 + 2]];
    if (Math.abs(Math.hypot(...n) - 1) > 1e-4) ok1 = false;
    const prev = por.get(k);
    if (prev && prev.some((x, c) => Math.abs(x - n[c]) > 1e-5)) ok1 = false;
    por.set(k, n);
    // Normal media de la esquina: diagonal (±1/√3 en cada eje, con el signo de la posición).
    if (n.some((x, c) => Math.abs(x - Math.sign(pos[v * 3 + c]) / Math.sqrt(3)) > 1e-4)) ok1 = false;
  }
  ok(ok1 && por.size === 8, 'normales del contorno sin suavizar: la silueta se abre en las aristas');
} else ok(false, 'src/videojuego.ts sin normalesSuavizadas');
ok(/new THREE\.Mesh\(geometriaContorno\(m\.geometry\), t\)/.test(m3d) && /normalize\(normalContorno\)/.test(m3d) &&
  /attribute vec3 normalContorno/.test(m3d) && !/geometry\.setAttribute\('normal'|computeVertexNormals\(\)/.test(
    (m3d.match(/const geometriaContorno = [\s\S]*?\n\};/) ?? [''])[0]), 'el contorno no usa su geometría con normales suavizadas propias');
if (vjc.indiceCobertura && vjc.coberturaEn) {
  const urb = JSON.parse(leer('public/data/tematicas/areas-urbanas.geojson'));
  const bos = JSON.parse(leer('public/data/tematicas/bosques.geojson'));
  const idx = vjc.indiceCobertura(urb, bos);
  ok(vjc.coberturaEn(idx, -3.70, 40.42).urbano, 'Madrid no sale como núcleo urbano');
  ok(!vjc.coberturaEn(idx, -20, 40).urbano && vjc.coberturaEn(idx, -20, 40).bosque === 0, 'el Atlántico sale con cobertura');
  // Con cobertura: casas solo en lo urbano, árboles solo en el bosque o algún soto; sin datos, el ruido de siempre.
  const vista = {oeste: 37.0, sur: 47.5, este: 38.0, norte: 48.0, zoom: 9.2};
  const ciudad = vjc.sembrarDecorado(vista, [], () => 100, () => ({urbano: true, bosque: 0}));
  ok(ciudad.length > 200 && ciudad.every((x) => x.tipo === 'casa'), 'núcleo urbano sin casas o con árboles');
  const selva = vjc.sembrarDecorado(vista, [], () => 100, () => ({urbano: false, bosque: 0.7}));
  ok(selva.length > 200 && selva.every((x) => x.tipo !== 'casa'), 'bosque denso sin árboles o con casas');
  const campo = vjc.sembrarDecorado(vista, [], () => 100, () => ({urbano: false, bosque: 0}));
  ok(campo.every((x) => x.tipo !== 'casa') && campo.length < selva.length * 0.35, 'campo abierto con casas sueltas o demasiados árboles');
  // Real: alrededor de Madrid, más casas dentro de la mancha urbana que fuera.
  const mad = vjc.sembrarDecorado({oeste: -3.9, sur: 40.3, este: -3.5, norte: 40.55, zoom: 10}, [], () => 600,
    (lng, lat) => vjc.coberturaEn(idx, lng, lat));
  const casasMad = mad.filter((x) => x.tipo === 'casa');
  ok(casasMad.length > 50 && casasMad.every((x) => vjc.coberturaEn(idx, x.lng, x.lat).urbano), `decorado de Madrid sin casas urbanas (${casasMad.length})`);
  // Densidad por tamaño del núcleo (km2): un pueblo pequeño sale ralo; una gran ciudad, casi llena.
  ok(vjc.densidadUrbana(12) < 0.35 && vjc.densidadUrbana(2000) >= 0.85, 'la densidad urbana no depende del tamaño del núcleo');
  const lleno = (d) => vjc.sembrarDecorado(vista, [], () => 100, () => ({urbano: true, bosque: 0, densidad: d})).length;
  ok(lleno(0.25) < lleno(0.9) * 0.45, 'un pueblo pequeño sale tan lleno de casas como una ciudad');
  // Estepa del Donbás (sur de Kramatorsk): pocas casas comparado con el centro de Madrid a igual vista.
  const donbas = vjc.sembrarDecorado({oeste: 37.4, sur: 48.3, este: 37.8, norte: 48.55, zoom: 10}, [], () => 200,
    (lng, lat) => vjc.coberturaEn(idx, lng, lat)).filter((x) => x.tipo === 'casa').length;
  ok(donbas < casasMad.length * 0.5, `la estepa del Donbás sale llena de casas (${donbas} frente a ${casasMad.length} en Madrid)`);
  console.log(`decorado: ${donbas} casas en el Donbás, ${casasMad.length} en Madrid`);
} else ok(false, 'src/videojuego.ts sin índice de cobertura');
ok(/coberturaEn\(idx, lng, lat\)/.test(deco) && /areas-urbanas\.geojson/.test(deco) && /bosques\.geojson/.test(deco),
  'el decorado no usa la cobertura real del suelo');

// 17. Texturas de juego por pieza (tanda PBR): mapas procedurales (rugosidad, suciedad, desgaste) tileables y
// deterministas, una textura por clase compartida entre piezas, solo en los clones cel (regla 22) y bordes gastados por
// separación de normales.
if (vjc.texturaJuego && vjc.bordesJuego) {
  const N = vjc.TEXTURA_JUEGO_N;
  ok(N >= 64 && N <= 256, `textura de juego de tamaño desmedido (${N})`);
  const tx = {};
  for (const c of vjc.CLASES_JUEGO) {
    const t = vjc.texturaJuego(c);
    tx[c] = t;
    ok(t.length === N * N * 4, `textura de ${c} con tamaño mal`);
    ok(JSON.stringify(Array.from(vjc.texturaJuego(c).slice(0, 4096))) === JSON.stringify(Array.from(t.slice(0, 4096))), `textura de ${c} no determinista`);
    for (const ch of [0, 1, 2, 3]) {
      let mn = 255, mx = 0, s = 0;
      for (let k = ch; k < t.length; k += 4) { mn = Math.min(mn, t[k]); mx = Math.max(mx, t[k]); s += t[k]; }
      ok(mx - mn > 40, `canal ${ch} de la textura de ${c} sin variación`);
      if (ch === 0 || ch === 3) ok(Math.abs(s / (N * N) - 128) < 40, `canal ${ch} (rugosidad/relieve) de ${c} descentrado (${(s / (N * N)).toFixed(0)})`);
    }
    // Tileable: el salto entre el borde y el principio (fila y columna) es del orden del salto entre texeles vecinos.
    let salto = 0, vecino = 0;
    for (let k = 0; k < N; k++) for (const ch of [0, 1, 2, 3]) {
      salto += Math.abs(t[(k * N + N - 1) * 4 + ch] - t[(k * N) * 4 + ch]) + Math.abs(t[((N - 1) * N + k) * 4 + ch] - t[k * 4 + ch]);
      vecino += Math.abs(t[(k * N + N - 2) * 4 + ch] - t[(k * N + N - 1) * 4 + ch]) + Math.abs(t[((N - 2) * N + k) * 4 + ch] - t[((N - 1) * N + k) * 4 + ch]);
    }
    ok(salto < vecino * 2 + N, `textura de ${c} con costura al repetirse (${salto} frente a ${vecino})`);
  }
  // Tanda PBR 2: nitidez por tamaño en pantalla (0 en piezas diminutas, 1 de cerca, monótona) y relieve con remaches.
  if (vjc.nitidezJuego && vjc.NITIDEZ_JUEGO) {
    const {desde, hasta} = vjc.NITIDEZ_JUEGO;
    ok(desde >= 4 && hasta > desde * 2 && hasta <= 128, `umbrales de nitidez raros (${desde}..${hasta})`);
    ok(vjc.nitidezJuego(desde * 0.5) === 0 && vjc.nitidezJuego(hasta * 2) === 1, 'la nitidez no se apaga lejos o no es entera de cerca');
    let prev = -1, mono = true;
    for (let px = 0; px < 200; px += 1) { const v = vjc.nitidezJuego(px); if (v < prev) mono = false; prev = v; }
    ok(mono, 'la nitidez del detalle no crece con el tamaño en pantalla');
  } else ok(false, 'src/videojuego.ts sin nitidezJuego');
  {
    // Remaches: picos de altura cortos (fila de cada cuatro): en la fila 0 de la textura de carro hay altura > media + 30.
    const t = tx.carro; let pico = 0, med = 0;
    for (let x = 0; x < N; x++) { pico = Math.max(pico, t[(Math.floor(N / 32) * N + x) * 4 + 3]); med += t[(N / 2 * N + x) * 4 + 3] / N; }
    ok(pico > med + 30, `sin remaches en el relieve de carro (${pico} frente a ${med.toFixed(0)})`);
  }
  const media = (t, ch) => { let s = 0; for (let k = ch; k < t.length; k += 4) s += t[k]; return s / (N * N); };
  ok(media(tx.carro, 1) > media(tx.avion, 1) + 15, 'los carros deben ir más sucios que los aviones');
  ok(tx.carro.some((v, k) => v !== tx.buque[k]), 'carros y buques con la misma textura');
  // Bordes: cubo de caras duras → 0,85 en cada esquina; esfera suave (normal = media) → 0.
  const pos = [], nor = [];
  for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
    const u = (ax + 1) % 3, w = (ax + 2) % 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = [0, 0, 0], n = [0, 0, 0];
      p[ax] = sg; p[u] = a; p[w] = b; n[ax] = sg;
      pos.push(...p); nor.push(...n);
    }
  }
  const bc = vjc.bordesJuego(pos, nor, 24);
  ok(Array.from(bc).every((x) => Math.abs(x - 2 * (1 - 1 / Math.sqrt(3))) < 1e-4), 'bordes gastados mal en las aristas del cubo');
  const ps = [0, 0, 1, 0, 1, 0, 1, 0, 0], bs = vjc.bordesJuego(ps, ps, 3);
  ok(Array.from(bs).every((x) => x < 1e-6), 'bordes gastados en una superficie lisa');
} else ok(false, 'src/videojuego.ts sin texturaJuego o bordesJuego');
const tc = (m3d.match(/const texturaClase = [\s\S]*?\n\};/) ?? [''])[0];
ok(/texturasJuego\.get\(clase\)/.test(tc) && /texturasJuego\.set\(clase, t\)/.test(tc) && /propio: true/.test(tc),
  'las texturas de juego no se generan una vez por clase o no van marcadas como propias');
ok(/RepeatWrapping/.test(tc) && /NoColorSpace/.test(tc), 'textura de juego sin repetir o con espacio de color');
const mc = (m3d.match(/const materialCel = [\s\S]*?\n\};/) ?? [''])[0];
ok(/const n = x\.clone\(\)/.test(mc) && /sh\.uniforms\.mapaJuego/.test(mc) && /roughnessFactor = /.test(mc) && /bordeJuego/.test(mc),
  'las texturas de juego no van en el clon cel (rugosidad, suciedad y bordes)');
ok(/fwidth\(pJ\)/.test(mc) && /NITIDEZ_JUEGO\.desde/.test(mc) && /tJ = mix\(mediaJuego, tJ, nitJ\)/.test(mc),
  'el detalle de juego no se suaviza según el tamaño en pantalla');
ok(/dFdx\(tJ\.a\)/.test(mc) && /normal = normalize\(/.test(mc) && /faceDirection/.test(mc), 'sin relieve procedural (normales) en el clon de juego');
ok(!/normalMap|bumpMap/.test(mc), 'el relieve de juego no debe tocar normalMap/bumpMap del material (regla 22)');
ok(/media: new THREE\.Vector4/.test(tc), 'la textura de juego no guarda la media por canal');
ok(/CONTORNO_PARTE/.test(m3d) && /boundingBox!\.getSize/.test(m3d), 'el contorno no se limita al tamaño de cada parte (manchas en cubiertas)');
ok(/mvPosition\.xyz \+= normalize\(mvPosition\.xyz\)/.test(m3d), 'la tinta del contorno no se aleja de la cámara (tapa cubiertas)');
ok(/'cel-juego-tex'/.test(mc), 'el clon texturado comparte programa con el cel liso');
ok(/materialCel\(x, clase, /.test(m3d) && /prepararJuego\(i\.modelo, clase\)/.test(m3d), 'la clase de juego no llega a los clones');
const pb = (m3d.match(/const ponerBordes = [\s\S]*?\n\};/) ?? [''])[0];
ok(/if \(g\.attributes\.bordeJuego/.test(pb) && !/setAttribute\('(position|normal)'/.test(pb), 'ponerBordes repite trabajo o toca posiciones/normales');

// 18. Tanda final: suciedad por altura real de la pieza (z arriba) y escala del triplanar por pieza, no por la primera
// malla que estrena el material (atributos posJuego/norJuego en coordenadas de la pieza; regla 22).
if (vjc.posicionesPieza && vjc.suciedadAltura) {
  ok(Math.abs(vjc.suciedadAltura(0) - 1) < 1e-9, 'la suciedad no es entera abajo');
  ok(Math.abs(vjc.suciedadAltura(1) - vjc.SUCIEDAD_ALTURA.arriba) < 1e-9, 'la suciedad arriba no baja a SUCIEDAD_ALTURA.arriba');
  let prev = 2, mono = true;
  for (let h = 0; h <= 1; h += 0.02) { const v = vjc.suciedadAltura(h); if (v > prev + 1e-12) mono = false; prev = v; }
  ok(mono, 'la suciedad no decrece con la altura');
  // Malla escalada ×2 y subida 0,5 en z: la pieza ve el doble de tamaño (misma rejilla de mosaicos para todas las mallas).
  const mtx = [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0.5, 1];
  const pp = vjc.posicionesPieza([1, 1, 1, 0, 0, 0], 2, mtx);
  ok(pp[0] === 2 && pp[1] === 2 && pp[2] === 2.5 && pp[5] === 0.5, 'posicionesPieza no lleva la malla a coordenadas de la pieza');
} else ok(false, 'src/videojuego.ts sin posicionesPieza o suciedadAltura');
{
  const mc2 = (m3d.match(/const materialCel = [\s\S]*?\n\};/) ?? [''])[0];
  ok(/vPosJ = posJuego/.test(mc2) && /vNorJ = norJuego/.test(mc2), 'el triplanar no usa coordenadas de la pieza');
  ok(/vPosJ\.z - alturaJuego\.x/.test(mc2) && /smoothstep\(0\.3, -0\.7, nJ\.z\)/.test(mc2), 'la suciedad no lee la altura real (z arriba)');
  ok(!/escalaMalla/.test(m3d), 'la escala del triplanar aún la fija la primera malla de cada material');
  const pj = (m3d.match(/const ponerPieza = [\s\S]*?\n\};/) ?? [''])[0];
  ok(/claveJuego/.test(pj) && /new THREE\.BufferGeometry\(\)/.test(pj) && !/setAttribute\('(position|normal)'/.test(pj),
    'ponerPieza no separa geometrías compartidas o toca posiciones/normales');
  ok(/const medio = \[tam\.x, tam\.y, tam\.z\]\.sort\(/.test(m3d) && /medio \* CONTORNO_PARTE/.test(m3d),
    'el tope del contorno no sale de la medida intermedia de la malla (tinta en el costado del portaaviones)');
  ok(!/__DBG/.test(m3d), 'quedan conmutadores de depuración en src/modelos3d.ts');
}

// 19. Multitudes de época (modo videojuego, puntos 3–5): cientos de figuras instanciadas por formación con su paso real,
// estados quieta/marcha/carga, voleas en arco, polvo solo en movimiento, órbita baja del choque y capa conectada.
{
  const v = await import('../src/videojuego.ts');
  ok(v.kitMultitud('falange-hoplita', 'infanteria') === 'lanza' && v.kitMultitud('arqueros-largos', 'infanteria') === 'arco'
    && v.kitMultitud('infanteria-de-linea', 'infanteria') === 'fusil' && v.kitMultitud('caballeros', 'caballeria') === 'jinete'
    && v.kitMultitud('elefante-de-guerra', 'caballeria') === null && v.kitMultitud('trirreme', 'buque') === null, 'kitMultitud no reparte bien el equipo');
  const plan = v.planMultitud('lanza', 8.4, 9.6, 200, 3);
  ok(plan.length > 80 && plan.length <= 200 && plan.every((h) => h.y < -0.5), 'la multitud no va entera detrás de su pieza');
  ok(JSON.stringify(plan) === JSON.stringify(v.planMultitud('lanza', 8.4, 9.6, 200, 3)), 'planMultitud no es determinista');
  const xs = [...new Set(plan.slice(0, 40).map((h) => Math.round(h.x * 8.4 / 0.9)))];
  ok(xs.length >= 10 && Math.min(...plan.map((h) => h.y)) * 8.4 > -(4.2 + 0.6 + 8), 'la primera fila no guarda el paso real (0,9 m) entre hombres');
  ok(v.cupoMultitud(9) * 9 <= v.MAX_MULTITUD && v.cupoMultitud(1) === v.MAX_POR_FORMACION && v.cupoMultitud(0) === 0, 'cupoMultitud se sale del presupuesto');
  ok(v.estadoMultitud(0, 1) === 'quieta' && v.estadoMultitud(1, 10) === 'marcha' && v.estadoMultitud(1, 2) === 'carga', 'estadoMultitud');
  const a0 = v.arcoFlecha(0, 10, 3), a5 = v.arcoFlecha(0.5, 10, 3), a1 = v.arcoFlecha(1, 10, 3);
  ok(a0.alto === 0 && Math.abs(a5.alto - 3) < 1e-9 && Math.abs(a1.alto) < 1e-9 && a0.angulo > 0 && a1.angulo < 0 && Math.abs(a5.angulo) < 1e-9, 'el arco de la flecha no es una parábola');
  ok(v.POLVO_POR_FORMACION.quieta === 0 && v.POLVO_POR_FORMACION.carga > v.POLVO_POR_FORMACION.marcha, 'polvo: nada quieta, más en carga');
  ok(v.radioPolvo(0.5) > v.radioPolvo(0) && v.radioPolvo(0.5) <= 0.3 && v.radioPolvo(1) < 0.01 && v.radioPolvo(0.5, true) > v.radioPolvo(0.5), 'polvo: radio a escala de pieza, sutil y que se deshace');
  ok(v.edadHumo(0.1, 0) != null && v.edadHumo(v.VIDA_HUMO + 0.3, 0) === null && v.edadHumo(v.PERIODO_FUEGO + 0.1, 0) != null
    && v.radioHumo(1) > v.radioHumo(0), 'humo de pólvora: descargas periódicas que crecen y se apagan');
  ok(/if \(!\(e\.movil && usa3d\)\) break;/.test(leer('src/capas.ts')), 'la flecha de ataque no lleva su unidad móvil (sin carga ni polvo)');
  ok(v.esArtilleria('canon-de-campana') && !v.esArtilleria('mosqueteros') && v.edadHumoCanon(0.2, 0) != null
    && v.edadHumoCanon(v.VIDA_HUMO + 0.5, 0) === null && /esArtilleria\(d\.modelo\)/.test(leer('src/multitud.ts')), 'la artillería de época no echa humo por la boca');
  ok(/pivote\.visible = \(d\.vida \?\? 1\) < 0\.999/.test(m3d), 'la barra de vida sale también con la vida llena (ruido en el choque)');
  ok(v.escalaUnidadesJuego(1080, 1920) < 0.8 && v.escalaUnidadesJuego(1920, 1080) === 1 && v.escalaUnidadesJuego(1080, 1080) === 1
    && /escalaUnidadesJuego\(caja\.clientWidth, caja\.clientHeight\)/.test(m3d) && /\* formato\) \/ mundo/.test(leer('src/multitud.ts')),
    'en 9:16 las unidades y multitudes del estilo videojuego no se reducen (la batalla toca los bordes)');
  ok(/f\.kit === 'fusil' && f\.objetivo/.test(leer('src/multitud.ts')), 'la fusilería no echa humo de pólvora');
  const pq = v.poseMultitud(1.1, 'quieta', 0), pc = v.poseMultitud(1.1, 'carga', 0);
  ok(pc.inclina > pq.inclina && v.RITMO_MULTITUD.carga.hz > v.RITMO_MULTITUD.marcha.hz, 'la carga no corre ni se inclina más que la marcha');
  const orb = v.orbitaChoque([2, 50], 13, 15, 20);
  ok(orb.length === 5 && orb.every((k) => k.inclinacion === 68) && orb[4].rumbo - orb[0].rumbo === 60 && orb[4].t === 20, 'órbita baja del choque');
  const mt = leer('src/multitud.ts'), cp = leer('src/capas.ts');
  ok(/InstancedMesh/.test(mt) && /userData\.propio = true/.test(mt), 'la multitud no es instanciada o comparte materiales (regla 22)');
  ok(/fijarMultitud\(map, p\.estilo === 'videojuego', modelos, t\)/.test(cp), 'capas.ts no conecta la multitud al estilo videojuego');
}

console.log(fallos ? `${fallos} fallo(s) en el estilo videojuego` : 'estilo videojuego: cámara, registro y acabado 3D correctos');
process.exit(fallos ? 1 : 0);
