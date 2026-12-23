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
import {anotarPlaca, anotarSujeto, avanzarLeyenda, cerrarOverlay, HUECO_CONTINUO, PASO_CONTINUO, pasosIntermedios, pastillasQueCaben, SALTO_LEYENDA, colocarEnZonaSegura, placasPisanTexto, reservarZona, textosFotograma, textosNoLeyenda, textosNoLeyendaProximos, TEXTOS_REEL_MAX, yRanuraLeyenda, zonasFotograma} from '../src/reel.ts';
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

// 2e) Sujetos con trazo (22-12, misiles del reel de ataque): la traza sale en eeSujetosReel en px de 1080, como la caja.
{
  const W = 1080, H = 1920;
  zonasFotograma.length = 0;
  textosFotograma.length = 0;
  const m = {};
  anotarSujeto(m, 'misil · Fateh', [0.4, 0.4, 0.44, 0.42], 8, [[0.1, 0.9], [0.3, 0.5], [0.42, 0.41]]);
  cerrarOverlay(8, W, H);
  const s = globalThis.eeSujetosReel();
  ok(s.length === 1 && s[0].traza?.length === 3, `la traza del misil no sale en los sujetos (${JSON.stringify(s)})`);
  ok(s[0] && Math.abs(s[0].traza[1][0] - 0.3 * 1080) < 0.2 && Math.abs(s[0].traza[1][1] - 0.5 * 1920) < 0.2, `traza fuera de px de 1080 (${s[0]?.traza})`);
  anotarSujeto(m, '', null, 8);
}

// 2f) Leyenda viva (22-12, juez de entrega del reel de ataque 9:16 t11 → t12): al salir una pastilla, las demás se
//     quedan en su hueco («Israel» bajaba 64 px al irse «Irán»). Malo conocido: la pila recolocada por orden.
{
  const iran = {texto: 'Irán', color: '#E29D64', op: 1, relevante: true, area: 1};
  const israel = {texto: 'Israel', color: '#7FA7C9', op: 1, relevante: true, area: 1};
  const huecos = [];
  for (let t = 5; t <= 14; t += 1 / 30) {
    const cand = t < 11 ? [iran, israel] : [israel];
    const items = avanzarLeyenda(t, cand, []);
    const it = items.find((x) => x.texto === 'Israel');
    if (it && t > 6) huecos.push({t, y: yRanuraLeyenda(it.ranura, 1), pila: items.filter((x) => x.texto !== 'Israel' && x.orden < it.orden && x.tOut == null).length});
  }
  const ys = new Set(huecos.map((h) => h.y));
  ok(huecos.length > 100 && ys.size === 1, `«Israel» cambia de hueco al salir «Irán» (${[...ys]})`);
  // Con la pila recolocada (y por el número de pastillas vivas debajo), «Israel» bajaría un hueco: el malo conocido.
  const pila = new Set(huecos.map((h) => yRanuraLeyenda(h.pila, 1)));
  ok(pila.size === 2 && Math.max(...pila) - Math.min(...pila) === 64, `el malo conocido (pila recolocada) no salta 64 px (${[...pila]})`);
}

// 2h) Densidad de texto del reel (23-12, juez de entrega del reel «ataque» 9:16 t10–11: «PASO 2», el rótulo «Cúpula de Hierro»,
//     la fuente y las pastillas «Israel» e «Irán», 5 bloques > 4). Con el proyecto real (sus elementos y sus cortes), la
//     leyenda viva solo enseña las pastillas que caben y la entrada nueva («Israel», el defensor que entra en el plano)
//     desplaza a la que lleva más tiempo leída («Irán», en pantalla desde 0,4 s). Malo conocido: sin tope, 5 bloques.
{
  const p = JSON.parse(readFileSync(join(RAIZ, 'scripts/cine-graficos/proyectos/ataque.9x16.json'), 'utf8'));
  const cortes = p.camara.filter((k) => k.corte).map((k) => k.t);
  const iran = {texto: 'Irán', color: '#E29D64', op: 1, relevante: true, area: 1};
  const israel = {texto: 'Israel', color: '#7FA7C9', op: 1, relevante: true, area: 1};
  // Lo que ve el encuadre del reel: Irán (país y misiles) desde 0,4 s; Israel desde el plano de la defensa (9 s).
  const cand = (t) => (t < 9 ? [iran] : [iran, israel]);
  const pasada = (conTope) => {
    avanzarLeyenda(-5, [], [], 'densidad'); // otro vídeo: leyenda vacía
    const exceso = [], conIsrael = [];
    for (let t = 0.4; t <= 15; t += 1 / 30) {
      const otros = textosNoLeyenda(p, t, cortes);
      const items = avanzarLeyenda(t, cand(t), cortes, 'densidad', conTope ? pastillasQueCaben(textosNoLeyendaProximos(p, t, cortes)) : undefined);
      const vistas = items.filter((x) => x.tOut == null && t - x.tIn > 0.34);
      if (otros + vistas.length > TEXTOS_REEL_MAX) exceso.push(+t.toFixed(2));
      if (t > 10 && vistas.some((x) => x.texto === 'Israel')) conIsrael.push(t);
    }
    return {exceso, conIsrael};
  };
  const con = pasada(true), sin = pasada(false);
  ok(textosNoLeyenda(p, 10, cortes) === 3, `en t10 hay ${textosNoLeyenda(p, 10, cortes)} textos además de la leyenda (esperado 3: paso, rótulo, fuente)`);
  ok(!con.exceso.length, `con el tope de densidad aún hay más de ${TEXTOS_REEL_MAX} bloques en ${con.exceso.slice(0, 6)}…`);
  ok(sin.exceso.some((t) => t >= 10 && t <= 11.4), 'el malo conocido (sin tope) no pasa de 4 bloques en t10–11');
  ok(con.conIsrael.length > 100, '«Israel» (lo nuevo del plano de la defensa) no entra en la leyenda');
  // A los pasos del crítico (salto a t8 y pasos de 0,5 s): «Irán» cede su hueco en t9 y «Israel» entra en el siguiente paso,
  // no espera a que el corte de t11,5 ya no le deje leerse (en el render real del 9:16 t10–11 se quedaba sin leyenda).
  {
    const ley = (t) => avanzarLeyenda(t, t < 8.5 ? [iran, {...israel, relevante: false}] : [iran, israel], cortes, 'pasos', pastillasQueCaben(textosNoLeyendaProximos(p, t, cortes)));
    ley(8);
    let antes = 8, vistoT10 = false;
    for (const t of [9, 10, 11]) {
      for (const ti of pasosIntermedios(antes, t)) ley(ti);
      const items = ley(t);
      if (t === 10) vistoT10 = items.some((x) => x.texto === 'Israel' && x.tOut == null);
      antes = t;
    }
    ok(vistoT10, 'a los pasos del crítico «Israel» no entra en t10 tras ceder «Irán» su hueco');
  }
  // Las filas de una leyenda que puso el autor (`fija`) cumplen el tope una vez leídas (23-12: exentas, el escenario «iran»
  // 9:16 llegaba a 7 bloques en t21–24 y t35–36) y lo nuevo del plano (`reciente`) pasa primero: en t35, con sitio para
  // una pastilla, «Israel, EE. UU. y sus bases» (la flota entra a los 32 s) y no «Irán y su red de aliados» (desde 0,8 s).
  // Malo conocido: sin `reciente`, el orden de la leyenda deja a Irán.
  {
    const filaIran = {...iran, texto: 'Irán y su red de aliados', fija: true, reciente: 0.8};
    const filaIsrael = {...israel, texto: 'Israel, EE. UU. y sus bases', fija: true, reciente: 32};
    avanzarLeyenda(-5, [], [], 'fija');
    const salto = avanzarLeyenda(35, [filaIran, filaIsrael], [], 'fija-2', 1).filter((x) => x.tOut == null).map((x) => x.texto);
    ok(salto.length === 1 && salto[0] === filaIsrael.texto, `con sitio para una, la fila nueva del plano no pasa primero (${salto})`);
    avanzarLeyenda(-5, [], [], 'fija');
    const sinReciente = avanzarLeyenda(35, [{...filaIran, reciente: undefined}, {...filaIsrael, reciente: undefined}], [], 'fija-3', 1).filter((x) => x.tOut == null).map((x) => x.texto);
    ok(sinReciente[0] === filaIran.texto, `el malo conocido (sin «reciente») ya no deja a Irán (${sinReciente})`);
    // Seguido: Irán en pantalla desde t2 con sitio para 3; en t10 el tope baja a 1 y entra Israel: Irán (leída) cede.
    avanzarLeyenda(-5, [], [], 'fija');
    let fin = [];
    for (let t = 2; t <= 13; t += 1 / 30) {
      const c = t < 10 ? [filaIran] : [filaIran, {...filaIsrael, reciente: 10}];
      fin = avanzarLeyenda(t, c, [], 'fija-4', t < 10 ? 3 : 1);
    }
    const vivas = fin.filter((x) => x.tOut == null).map((x) => x.texto);
    ok(vivas.length === 1 && vivas[0] === filaIsrael.texto, `la fila del autor ya leída no cede a la nueva con el tope (${vivas})`);
    // La que ya se dio vuelve si el plano trae algo suyo nuevo (iran 9:16: Israel sale en el corte de 31 s con su flecha,
    // la flota entra a los 32 s y el tope deja una): desplaza a Irán. Malo conocido (las dadas siempre esperan): Irán.
    avanzarLeyenda(-5, [], [], 'fija');
    for (let t = 26; t <= 34.5; t += 1 / 30) {
      const israelVe = t < 30.9 || t >= 32;
      const c = [{...filaIran, reciente: t >= 31 ? 31 : 0.8}, {...filaIsrael, relevante: israelVe, reciente: t >= 32 ? 32 : 27}];
      fin = avanzarLeyenda(t, c, [31], 'fija-5', t < 31 ? 3 : 1);
    }
    const vuelve = fin.filter((x) => x.tOut == null).map((x) => x.texto);
    ok(vuelve.length === 1 && vuelve[0] === filaIsrael.texto, `la fila ya dada no vuelve cuando el plano trae algo suyo nuevo (${vuelve})`);
  }
  ok(pastillasQueCaben(4) === 0 && pastillasQueCaben(1) === 3 && pastillasQueCaben(2) === 2, 'pastillasQueCaben no sigue el tope de 4');
  ok(/pastillasQueCaben\(textosNoLeyendaProximos\(p, t, cortesDe\(p\.camara\)\)\)/.test(readFileSync(join(RAIZ, 'src/overlay.ts'), 'utf8')),
    'el overlay no limita la leyenda viva con la densidad de texto del fotograma');
  avanzarLeyenda(-5, [], [], '');
}

// 2g) El crítico (src/exportar.ts capturarVarios) dibuja a 1 fps: con los pasos intermedios la leyenda corre como en el
//     vídeo; sin ellos (malo conocido, lo que veía el juez el 22-12) la pila se rehace cada segundo y «Israel» salta.
{
  ok(PASO_CONTINUO < SALTO_LEYENDA, `PASO_CONTINUO ${PASO_CONTINUO} no es menor que el salto de la leyenda ${SALTO_LEYENDA}`);
  const pi = pasosIntermedios(3, 4);
  ok(pi.length >= 1 && [3, ...pi, 4].every((v, i, a) => i === 0 || v - a[i - 1] <= PASO_CONTINUO + 1e-9), `pasos intermedios de 3 a 4: ${pi}`);
  ok(!pasosIntermedios(3, 3.4).length && !pasosIntermedios(4, 3).length, 'pasos intermedios donde no hacen falta');
  ok(!pasosIntermedios(4, 32).length && HUECO_CONTINUO < 2, 'fotogramas sueltos de una prueba (t 4 → 32) se rellenan con intermedios');
  // Otro vídeo empieza con la leyenda vacía aunque su primer instante caiga a < 0,6 s del último dibujado; el mismo vídeo
  // (las tandas del crítico, cada una con su Renderizador) la conserva.
  avanzarLeyenda(8.2, [{texto: 'Irán', color: '#E29D64', op: 1, relevante: true, area: 1}], [], 'plantilla-ataque|1080x1920|es');
  ok(avanzarLeyenda(8.5, [], [], 'plantilla-ataque|1080x1920|es').length === 1, 'el mismo vídeo pierde su leyenda viva');
  ok(!avanzarLeyenda(8.6, [], [], 'sitio-cairo|1080x1920|en').length, 'la leyenda viva de un vídeo pasa al siguiente');
  ok(/avanzarLeyenda\(t, cand, cortesDe\(p\.camara\), `\$\{p\.id\}/.test(readFileSync(join(RAIZ, 'src/overlay.ts'), 'utf8')), 'el overlay no da la clave del vídeo a la leyenda');
  const pv = pasosIntermedios(3, 4, PASO_CONTINUO, 1 / 30);
  ok(Math.abs(pv.at(-1) - (4 - 1 / 30)) < 1e-5 && [3, ...pv].every((v, i, a) => i === 0 || v - a[i - 1] <= PASO_CONTINUO + 1e-9),
    `con el fotograma previo, el último intermedio es t − 1/fps (${pv})`);
  const iran = {texto: 'Irán', color: '#E29D64', op: 1, relevante: true, area: 1};
  const israel = {texto: 'Israel', color: '#7FA7C9', op: 1, relevante: true, area: 1};
  const muestrear = (intermedios) => {
    avanzarLeyenda(-5, [], []); // salto: leyenda vacía
    const ys = [];
    let antes = 0;
    for (let t = 0; t <= 14; t++) {
      if (intermedios) for (const ti of pasosIntermedios(antes, t)) avanzarLeyenda(ti, ti < 11 ? (ti >= 5 ? [iran, israel] : [iran]) : [israel], []);
      antes = t;
      const it = avanzarLeyenda(t, t < 11 ? (t >= 5 ? [iran, israel] : [iran]) : [israel], []).find((x) => x.texto === 'Israel');
      if (it && t >= 7) ys.push(yRanuraLeyenda(it.ranura, 1));
    }
    return new Set(ys);
  };
  ok(muestrear(true).size === 1, `a 1 fps con pasos intermedios «Israel» cambia de hueco (${[...muestrear(true)]})`);
  ok(muestrear(false).size === 2, 'a 1 fps sin pasos intermedios la leyenda ya no se rehace: el malo conocido no mide nada');
  // El crítico pide los fotogramas en tandas de 12, cada una con su capturarVarios: calienta el segundo de antes y dibuja
  // los intermedios (si calentase en el mismo instante, cada tanda empezaría con un salto de 1 s).
  const exp = readFileSync(join(RAIZ, 'src/exportar.ts'), 'utf8');
  const cv = exp.slice(exp.indexOf('export const capturarVarios'), exp.indexOf('export const capturarHoja'));
  ok(/let antes = Math\.max\(0, \(tiempos\[0\] \?\? 0\) - 1\);\s*await r\.fotograma\(antes\);/.test(cv) && /pasosIntermedios\(antes, t, undefined, 1 \/ Math\.max\(1, p\.fps\)\)/.test(cv),
    'capturarVarios no calienta el segundo de antes con pasos intermedios');
}

console.log(fallos ? `prueba-placas-texto: ${fallos} fallo(s) de ${n}` : `Placas de telemetría sin pisar textos: ${n} comprobaciones, todo bien`);
process.exit(fallos ? 1 : 0);
