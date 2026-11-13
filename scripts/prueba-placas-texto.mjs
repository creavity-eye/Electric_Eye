// Placas de telemetría frente a los textos del overlay (13-11, reel Necoclí → ISS en 9:16, t 14–17 s: «PASO 2 /
// SEPARACIÓN EN CALIENTE» caía encima de «STARSHIP · ASCENSO … km» y el texto se mezclaba ilegible; el crítico dio 0
// hallazgos porque las placas, pintadas en WebGL por src/mision-starship.ts, no salían en las cajas del fotograma).
// Comprueba, sin navegador (~1 s):
//  1) src/placa-mision.ts, sitioPlaca: con la pieza llenando el cuadro (ningún sitio libre), la regla de antes ponía la
//     placa encima del título (FALLABA); con los textos a esquivar, nunca lo pisa (y si no hay sitio, no se pinta).
//  2) src/reel.ts: las placas de las capas salen en eeTextosReel como tipo «placa» SOLO en el segundo en que se colocaron,
//     y placasPisanTexto detecta el choque con un texto del overlay (el exportador vuelve a dibujar el mapa).
//  3) Proyectos de referencia: la cifra orbital está en los DOS formatos y «Carga entregada» entra tras el contacto.
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-placas-texto.mjs
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {fraccionACentro, sitioPlaca} from '../src/placa-mision.ts';
import {anotarPlaca, anotarSujeto, cerrarOverlay, colocarEnZonaSegura, placasPisanTexto, reservarZona, textosFotograma, zonasFotograma} from '../src/reel.ts';
import {planMision} from '../servidor/regreso-propulsor.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0;
let n = 0;
const ok = (c, m) => { n++; if (!c) { fallos++; console.log(`  ✗ ${m}`); } };
const choca = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

// 1) 9:16 (1080 × 1920): título de paso medido en el motor (caja [247, 290, 833, 455] px) y la pila subiendo que
//    llena el cuadro (no cabe la placa libre a ningún lado: la regla vieja elegía la que menos la tapaba).
{
  const W = 1080, H = 1920, rx = W / 2, ry = H / 2, esc = H / 1080;
  const m = Math.max(24 * esc, 0.12 * rx);
  const marco = {rx, ry, m, suelo: -ry + 0.32 * ry, techo: ry - Math.max(m, 0.34 * ry), hueco: 26 * esc};
  const titulo = fraccionACentro([247 / W, 290 / H, 833 / W, 455 / H], rx, ry);
  const fuente = fraccionACentro([120 / W, 250 / H, 528 / W, 278 / H], rx, ry);
  const Wp = 700, Hp = 156;
  const pieza = {x0: -330, x1: 140, y0: -640, y1: 470};
  const caja = (s, w = Wp, h = Hp) => s && [s[0], s[1], s[0] + w, s[1] + h];
  const antes = caja(sitioPlaca(pieza, Wp, Hp, marco));
  ok(antes && choca(antes, titulo), `la regla de antes no reproduce el defecto (placa ${antes}, título ${titulo})`);
  const ahora = caja(sitioPlaca(pieza, Wp, Hp, marco, false, [titulo, fuente]));
  ok(ahora && !choca(ahora, titulo) && !choca(ahora, fuente), `la placa pisa el título o la fuente (${ahora})`);
  ok(ahora && ahora[0] >= -rx + m - 1 && ahora[2] <= rx - m + 1 && ahora[1] >= marco.suelo - 1 && ahora[3] <= marco.techo + 1, `la placa se sale del cuadro (${ahora})`);
  // Con sitio libre junto a la pieza, se queda junto a ella (no se va lejos por esquivar textos que no estorban).
  const pequeña = {x0: -60, x1: 20, y0: -100, y1: 120};
  const junto = sitioPlaca(pequeña, Wp, Hp, marco, false, [titulo]);
  ok(junto && junto[1] + Hp <= pequeña.y0 + 1 && junto[1] > pequeña.y0 - 120 - Hp, `con sitio libre la placa no va junto a la pieza (${junto})`);
  // Todo el alto útil ocupado por textos: no se pinta (null), nunca encima.
  const muro = [[-rx, marco.suelo - 10, rx, marco.techo + 10]];
  ok(sitioPlaca(pieza, Wp, Hp, marco, false, muro) === null, 'sin sitio libre de textos la placa se pinta igual');
  // 16:9 (1920 × 1080): título de paso centrado arriba y una cifra a la derecha.
  const W2 = 1920, H2 = 1080, rx2 = W2 / 2, ry2 = H2 / 2;
  const marco2 = {rx: rx2, ry: ry2, m: 24, suelo: -ry2 + 0.32 * ry2, techo: ry2 - 0.34 * ry2, hueco: 26};
  const tit2 = fraccionACentro([0.3, 0.075, 0.7, 0.2], rx2, ry2);
  const cifra2 = fraccionACentro([0.62, 0.3, 0.94, 0.62], rx2, ry2);
  for (const px of [-500, -100, 300, 700]) {
    const p = {x0: px - 40, x1: px + 40, y0: -200, y1: 260};
    const s = caja(sitioPlaca(p, 420, 90, marco2, false, [tit2, cifra2]), 420, 90);
    ok(!s || (!choca(s, tit2) && !choca(s, cifra2)), `16:9 pieza en x=${px}: la placa pisa el título o la cifra (${s})`);
  }
}

// 2) Registro de placas y choque con el overlay.
{
  const W = 1080, H = 1920;
  zonasFotograma.length = 0;
  textosFotograma.length = 0;
  reservarZona('titulo-paso', [247, 290, 833, 455]);
  textosFotograma.push({tipo: 'titulo', texto: 'PASO 2 · SEPARACIÓN EN CALIENTE', caja: [247, 290, 833, 455], px: 96});
  const clave = {};
  anotarPlaca(clave, 'STARSHIP · ASCENSO · T+02:13 · 4380 km/h · 49 km', [331 / W, 337 / H, 1006 / W, 469 / H], 15);
  cerrarOverlay(15, W, H);
  ok(placasPisanTexto(15), 'placasPisanTexto no ve la placa encima del título');
  const cajas = globalThis.eeTextosReel();
  const placa = cajas.find((c) => c.tipo === 'placa');
  ok(placa && /STARSHIP/.test(placa.texto), 'eeTextosReel no devuelve la placa de telemetría');
  ok(placa && choca(placa.caja, [247, 290, 833, 455]), `la caja exportada de la placa no está en px de 1080 (${placa?.caja})`);
  // Otra placa de un instante anterior (capa que ya no se dibuja): no cuenta.
  anotarPlaca({}, 'SUPER HEAVY · CAPTURADO', [0.1, 0.5, 0.4, 0.55], 9);
  ok(globalThis.eeTextosReel().filter((c) => c.tipo === 'placa').length === 1, 'una placa vieja sigue saliendo en las cajas');
  // Recolocada fuera del título: ya no pisa.
  anotarPlaca(clave, 'STARSHIP · ASCENSO', [65 / W, 1459 / H, 776 / W, 1613 / H], 15);
  ok(!placasPisanTexto(15), 'la placa recolocada se sigue viendo encima del título');
  // Borrada (fuera de cuadro o sin sitio): desaparece.
  anotarPlaca(clave, '', null, 15);
  ok(!globalThis.eeTextosReel().some((c) => c.tipo === 'placa'), 'una placa borrada sigue en las cajas');
}

// 2c) Sujetos 3D (13-11, PUEBLO-CREMA falso en la mesa con vapor): salen en eeSujetosReel como «vehiculo», en px de 1080,
//     solo en su segundo, y NUNCA entre los textos (el crítico cuenta y cruza los textos: un cohete no es un bloque de texto).
{
  const W = 1920, H = 1080;
  zonasFotograma.length = 0;
  textosFotograma.length = 0;
  const torre = {};
  anotarSujeto(torre, 'torre y mesa', [0.43, 0.55, 0.6, 0.82], 35.5);
  anotarSujeto({}, 'Super Heavy', [0.1, 0.1, 0.2, 0.3], 20); // de otro instante: no cuenta
  cerrarOverlay(35.5, W, H);
  const s = globalThis.eeSujetosReel();
  ok(s.length === 1 && s[0].tipo === 'vehiculo' && s[0].texto === 'torre y mesa', `eeSujetosReel no da solo la torre viva (${JSON.stringify(s)})`);
  ok(s[0] && Math.abs(s[0].caja[0] - 0.43 * 1080) < 0.2 && Math.abs(s[0].caja[3] - 0.82 * 1080 * H / W) < 0.2, `caja del sujeto fuera de px de 1080 (${s[0]?.caja})`);
  ok(!globalThis.eeTextosReel().some((c) => c.tipo === 'vehiculo'), 'los sujetos se cuelan entre los textos');
  anotarSujeto(torre, '', null, 35.5);
  ok(!globalThis.eeSujetosReel().length, 'un sujeto borrado sigue saliendo');
}

// 2b) Un texto fijo se queda donde entró (9:16 t 41→42: la cifra «28 000 km/h» subía 188 px al irse «PASO 4»).
{
  const W = 1080, H = 1920;
  const pedido = [193, 384, 887, 662];
  const fotograma = (t, conTitulo) => {
    zonasFotograma.length = 0;
    reservarZona('hud-espacio', [56, 330, 848, 506], 2);
    if (conTitulo) reservarZona('titulo-paso', [391, 567, 689, 732]);
    return colocarEnZonaSegura('cifra', pedido, W, H, {margen: 12, clave: 'cg-cifra-orbital', t});
  };
  const a = fotograma(41, true);
  const b = fotograma(42, false);
  ok(a && b && Math.abs(a[1] - b[1]) < 1, `la cifra salta al irse el título (${a?.[1]} → ${b?.[1]})`);
  // Tras un salto de tiempo (otro tramo del vídeo) se coloca de nuevo, sin arrastrar el sitio viejo.
  const c = fotograma(60, false);
  ok(c && c[1] !== a[1], `tras un salto de tiempo la cifra conserva un sitio viejo (${c?.[1]})`);
  zonasFotograma.length = 0;
}

// 3) Proyectos de referencia (scripts/cine-graficos/proyectos): mismo relato en 16:9 y 9:16 y cierre tras el contacto.
for (const f of ['16x9', '9x16']) {
  const p = JSON.parse(readFileSync(join(RAIZ, 'scripts/cine-graficos/proyectos', `necocli-iss.${f}.json`), 'utf8'));
  ok(p.elementos.some((e) => e.id === 'cg-cifra-orbital' && !e.oculto), `${f}: falta la cifra «28 000 km/h»`);
  const m = p.elementos.find((e) => e.tipo === 'ataque' && e.orbita);
  const s0 = m.desde + planMision(m.fases).en.orbita - 0.5;
  const contacto = s0 + 0.86 * (m.orbita.duracion ?? 30); // src/orbita-acople.ts, INICIO_FASE.acoplado
  const cierre = p.elementos.find((e) => e.id === 'cg-cierre');
  ok(cierre.desde >= contacto, `${f}: «${cierre.texto}» entra a ${cierre.desde} s, antes del contacto (${contacto.toFixed(1)} s)`);
  ok(p.duracion - contacto >= 3, `${f}: el vídeo acaba ${(p.duracion - contacto).toFixed(1)} s después del contacto (< 3 s de cierre)`);
}

console.log(fallos ? `prueba-placas-texto: ${fallos} fallo(s) de ${n}` : `Placas de telemetría sin pisar textos: ${n} comprobaciones, todo bien`);
process.exit(fallos ? 1 : 0);
