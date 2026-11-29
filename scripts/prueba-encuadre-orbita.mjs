// Encuadre de la vista espacial (reel «Necoclí → ISS», revisión fotograma a fotograma del 12-11): en el faseo la nave
// desaparecía del cuadro (t = 44 s, cuadro negro con estrellas), en la aproximación salía cortada por el borde (52–55 s)
// y, acoplada, la ISS quedaba debajo de los rótulos. Aquí se recorre el tramo espacial entero (u de 0 a 1, cada 0,002 =
// 0,06 s de vídeo) con la cámara real (src/camara-orbita.ts) en 16:9 y 9:16 y se exige:
//  1) la nave en cuadro (centro dentro y ≥ 70 % de su caja) y de un tamaño legible (≥ 4 % del ancho);
//  2) el objetivo (o su marcador) dentro del cuadro desde el faseo;
//  3) sin saltos: la dirección de la vista gira < 2,5° y la distancia a la nave cambia < 12 % entre muestras;
//  4) acoplados (u ≥ 0,86) las dos naves enteras en cuadro y por debajo del bloque de rótulos (16:9: 25 % de arriba);
//  5) la etiqueta del objetivo («ISS · 50 km») no pisa el título de paso ni el bloque de datos (12-11: «STEP 5/6» tapaba
//     la etiqueta hacia t = 48 s en 16:9 y 9:16 EN): se simula el fotograma con las zonas seguras reales (src/reel.ts),
//     HUD primero, título después y la etiqueta al final (sitioEtiquetaMarcador), y se exige que la regla antigua
//     («encima, o debajo si pisa los datos») SÍ pisaba el título en algún punto: la prueba cubre el caso del vídeo.
//  8) la nave mantiene su tamaño: ±25 % de la mediana del tramo y ≤ 6 % de cambio entre muestras; ≥ 8 % del ancho en
//     16:9 y ≥ 14 % en 9:16 (antes 39 % → 5 % → 17 %). La nave y el marcador del objetivo, fuera de los rótulos.
//  6) la Tierra ocupa ≥ 45 % del alto en 16:9 y ≥ 40 % en 9:16 en todo el tramo (antes 8 % en la persecución: cuadro negro de 43 a 50,5 s).
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-encuadre-orbita.mjs [--detalle]
import * as THREE from 'three';
import {bordeHaciaNave, cajaNaveEnPantalla, camaraDelMapa, camaraOrbita, camaraSubida, camaraThree, ENLACE_INSERCION, ENLACE_ZONA, FRACCION_VUELO, fraccionNubeVista, fraccionTierraVista, GIRO_MAX_FOTOGRAMA, giroMaximoSubida, guinadaEn, orientarTierraEn, sentidoGiroSubida, sesgoNubesSubida} from '../src/camara-orbita.ts';
import {DISOLVER_ESPACIO, DURACION_ESPACIO, INICIO_FASE, distanciaAcople, faseAcople, INCLINACION_RELEVO, PRELUDIO_ESPACIO, R_TIERRA_KM, STARSHIP_M, ZOOM_RELEVO} from '../src/orbita-acople.ts';
import {colocarEnZonaSegura, esReel, REJILLA, reservarZona, sitioEtiquetaMarcador, solapan, zonasFotograma} from '../src/reel.ts';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
const detalle = process.argv.includes('--detalle');
const L = STARSHIP_M.largo;
// Costas (public/data/paises-50m.geojson, las mismas de la vista espacial) para la tierra firme en cuadro.
const anillosTierra = [];
for (const f of JSON.parse(readFileSync(new URL('../public/data/paises-50m.geojson', import.meta.url), 'utf8')).features) {
  const g = f.geometry;
  if (!g) continue;
  for (const poli of g.type === 'Polygon' ? [g.coordinates] : g.coordinates) {
    const r = poli[0];
    const xs = r.map((q) => q[0]), ys = r.map((q) => q[1]);
    anillosTierra.push({r, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys)});
  }
}
// Nubes del día (canal R de public/espacio/tierra-aux-4096.webp, la capa VIIRS de la Tierra real) a 1024 × 512, como la vista.
const nubeDia = (() => {
  const r = spawnSync('python3', ['-c', "from PIL import Image;import sys;sys.stdout.buffer.write(Image.open(sys.argv[1]).convert('RGB').resize((1024,512),Image.BOX).tobytes())",
    new URL('../public/espacio/tierra-aux-4096.webp', import.meta.url).pathname], {maxBuffer: 1 << 24});
  if (r.status !== 0 || !r.stdout || r.stdout.length !== 1024 * 512 * 3) return null;
  const d = r.stdout;
  return (lon, lat) => {
    const x = ((Math.floor(((lon + 180) / 360) * 1024) % 1024) + 1024) % 1024, y = Math.min(511, Math.max(0, Math.floor(((90 - lat) / 180) * 512)));
    const k = Math.min(1, Math.max(0, (d[(y * 1024 + x) * 3] / 255 - 0.02) / 0.73));
    return k * k * (3 - 2 * k);
  };
})();
const esTierra = (lon, lat) => anillosTierra.some((a) => {
  if (lon < a.x0 || lon > a.x1 || lat < a.y0 || lat > a.y1) return false;
  let d = false;
  for (let i = 0, j = a.r.length - 1; i < a.r.length; j = i++) {
    const [xi, yi] = a.r[i], [xj, yj] = a.r[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
});
// ISS (src/acople-iss.ts): 53 m detrás del puerto IDA-2 y la armadura de 109 m a lo ancho (eje Z de la vista).
const ISS = {largo: 53, alto: 30, ancho: 109};
let antiguaPisaTotal = 0;
const esquinas = (x0, x1, y0, y1, z0, z1) => [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) => new THREE.Vector3(x, y, z))));

// Zonas de texto del fotograma (las mismas que en 5): bloque de datos del HUD y título de paso, 16:9 y 9:16.
const zonasTexto = (W, H, datos = 3) => {
  const vertical = H > W, s = Math.min(W, H) / 1080, k = W / 1080;
  zonasFotograma.length = 0;
  const mx = (vertical ? 56 : 72) * s, top = vertical ? H * (330 / 1920) : 64 * s;
  // 9:16 compacto (src/vista-espacial.ts, pintarHud con pasos): con el título de fase (13-11: sin él el panel no decía en
  // qué fase estaba) y la marca de concepto como cuarta línea; el panel reserva su ENVOLTURA en todo el tramo
  // (envolturaHud: 3 filas de datos; la marca va en la línea del encabezado), así los títulos no saltan al cambiar de fase.
  void datos;
  const hud = vertical ? [mx, top, mx + 760 * s, top + (128 + 2 * 38 + 10) * s] : [mx, top, mx + 760 * s, top + (138 + 2 * 38 + 10) * s];
  reservarZona('hud-espacio', hud, 2);
  const reel = esReel(W, H);
  const tamC = reel ? 96 * k : 0.075 * H, tamS = reel ? 48 * k : 0.04 * H, y0 = reel ? REJILLA.cabecera.y0 * k : 0.075 * H;
  const ancho = Math.max(4 * tamC, 5 * tamS), alto = tamC * 1.02 + tamS * 1.4;
  const titulo = colocarEnZonaSegura('titulo-paso', [W / 2 - ancho / 2, y0, W / 2 + ancho / 2, y0 + alto], W, H);
  zonasFotograma.length = 0;
  return {hud, titulo};
};
const textos = {'16:9': zonasTexto(1920, 1080), '9:16': zonasTexto(1080, 1920)};
// 9:16: el bloque compacto crece con las líneas de datos de cada fase (src/vista-espacial.ts, pintarHud): alineación
// «Distancia» y «Puerto» (2), atraque 3, aproximación cerca 3 (distancia, esfera, eje).
const DATOS_FASE = {faseo: 2, aproximacion: 3, alineacion: 2, atraque: 3, acoplado: 2};
const textos916 = Object.fromEntries(Object.entries(DATOS_FASE).map(([f, n]) => [f, zonasTexto(1080, 1920, n)]));
// 9:16: el marcador del objetivo (r = 22 px) no pisa el bloque de datos ni el título de paso (zonas reales, no una franja).
const marcadorBajoTexto = (o) => {
  const x = ((o.x + 1) / 2) * 1080, y = ((1 - o.y) / 2) * 1920, m = [x - 22, y - 22, x + 22, y + 22];
  return solapan(m, textos['9:16'].hud) || (textos['9:16'].titulo && solapan(m, textos['9:16'].titulo));
};
console.log('zonas de texto', JSON.stringify(textos));
for (const [nombre, aspecto] of [['16:9', 16 / 9], ['9:16', 9 / 16]]) {
  let previa = null;
  const anchos = [];
  const peor = {nave: 1, tam: 1, giro: 0, salto: 0, techo: 1};
  const etq = {muestras: 0, antiguaPisa: 0, sinSitio: 0, pisa: 0};
  for (let i = 0; i <= 500; i++) {
    const u = i / 500;
    const {fase} = faseAcople(u);
    const {d, radial} = distanciaAcople(u);
    const dv = fase === 'insercion' ? 0 : d;
    const ry = fase === 'insercion' ? 0 : radial;
    const c = camaraOrbita(u, dv, ry, aspecto, ISS.largo, L, ISS.ancho / 2);
    const cam = camaraThree(c, aspecto);
    const ndc = (v) => v.clone().project(cam);
    const dentro = (q, m = 1) => q.z < 1 && Math.abs(q.x) <= m && Math.abs(q.y) <= m;
    // 1) Nave.
    const nave = esquinas(dv, dv + L, ry - 4.5, ry + 4.5, -4.5, 4.5).map(ndc);
    const frac = nave.filter((q) => dentro(q)).length / nave.length;
    const centro = ndc(c.centroNave);
    const largoPx = Math.hypot(...[0, 1].map((k) => (ndc(new THREE.Vector3(dv + L, ry, 0)).toArray()[k] - ndc(new THREE.Vector3(dv, ry, 0)).toArray()[k]) * (k ? 1 : aspecto))) / 2 / Math.max(1, aspecto);
    peor.nave = Math.min(peor.nave, dentro(centro) ? frac : 0);
    peor.tam = Math.min(peor.tam, largoPx);
    if (!dentro(centro) || frac < 0.7) mal(`${nombre} u=${u.toFixed(3)} (${fase}): la nave fuera de cuadro (centro ${centro.x.toFixed(2)}, ${centro.y.toFixed(2)}; ${(frac * 100).toFixed(0)} % de su caja dentro)`);
    anchos.push([u, fase, largoPx]);
    const minNave = aspecto > 1 ? 0.08 : 0.14;
    if (largoPx < minNave) mal(`${nombre} u=${u.toFixed(3)} (${fase}): la nave mide ${(largoPx * 100).toFixed(1)} % del ancho (< ${minNave * 100} %)`);
    // 7) La caja proyectada de la nave no se cruza con el título de paso ni con el bloque de datos (12-11, lámina t45,5:
    //    con el gran angular la nave quedaba pequeña y justo bajo «PASO 5 · ENCUENTRO»). 16:9 y 9:16.
    {
      const W = aspecto > 1 ? 1920 : 1080, H = aspecto > 1 ? 1080 : 1920;
      const px = nave.map((q) => [((q.x + 1) / 2) * W, ((1 - q.y) / 2) * H]);
      const caja = [Math.min(...px.map((v) => v[0])), Math.min(...px.map((v) => v[1])), Math.max(...px.map((v) => v[0])), Math.max(...px.map((v) => v[1]))];
      for (const [zona, que] of [[textos[nombre].titulo, 'el título de paso'], [textos[nombre].hud, 'el bloque de datos']]) {
        if (zona && solapan(caja, zona)) { peor.pisaTexto = (peor.pisaTexto ?? 0) + 1; mal(`${nombre} u=${u.toFixed(3)} (${fase}): la nave queda bajo ${que}`); }
      }
    }
    // 2) Objetivo (o su marcador, que se pinta en su centro aparente) a la vista desde el faseo.
    if (fase !== 'insercion') {
      const o = ndc(new THREE.Vector3(-ISS.largo / 3, 0, 0));
      if (!dentro(o, 0.95)) mal(`${nombre} u=${u.toFixed(3)} (${fase}): el objetivo fuera de cuadro (${o.x.toFixed(2)}, ${o.y.toFixed(2)})`);
      // Cerca (< 3 km), el cuerpo del objetivo entero a la vista (≥ 95 % de su caja; un recorte por el borde es un defecto visible): en
      // 9:16 la ISS salía cortada por el borde derecho al pasar de la persecución a la pareja (t ≈ 56 s).
      if (d < 3000 && fase !== 'acoplado') {
        // Caja de la ISS medida en el render (29-11, anotarSujeto de la vista en t62–71: x ∈ [−53, 20], ±13,6 m de alto y
        // ±40,9 m de ancho; la envolvente de antes, ±54,5 m de ancho, salía por el borde donde la ISS real no).
        const r = ISS.ancho / 2;
        const caja = esquinas(-ISS.largo, 0.38 * ISS.largo, -0.25 * r, 0.25 * r, -0.75 * r, 0.75 * r).map(ndc);
        const fr = caja.filter((q) => dentro(q)).length / caja.length;
        if (fr < 0.95) mal(`${nombre} u=${u.toFixed(3)} (${fase}): el objetivo sale cortado por el borde (${(fr * 100).toFixed(0)} % de su caja)`);
        // Y en 9:16 su CUERPO (caja proyectada) fuera de las cajas de texto, con 20 px de aire (12-11, t = 55,5 s: la ISS
        // cruzaba «PASO 7 · ACOPLAMIENTO»). En 16:9 la caja simulada del título cae más abajo que la real (allí el bloque
        // de datos es más estrecho que 760 px y no lo empuja): se revisa en la lámina.
        if (aspecto < 1) {
        const W = aspecto > 1 ? 1920 : 1080, H = aspecto > 1 ? 1080 : 1920;
        const pi = caja.filter((q) => q.z < 1).map((q) => [((q.x + 1) / 2) * W, ((1 - q.y) / 2) * H]);
        const cj = [Math.min(...pi.map((v) => v[0])), Math.min(...pi.map((v) => v[1])), Math.max(...pi.map((v) => v[0])), Math.max(...pi.map((v) => v[1]))];
        const holgada = (z) => z && [z[0] - 20, z[1] - 20, z[2] + 20, z[3] + 20];
        const tz = textos916[fase] ?? textos[nombre];
        for (const [zona, que] of [[holgada(tz.titulo), 'el título de paso'], [holgada(tz.hud), 'el bloque de datos']]) {
          if (zona && solapan(cj, zona)) { peor.issTexto = (peor.issTexto ?? 0) + 1; if (peor.issTexto <= 5) mal(`${nombre} u=${u.toFixed(3)} (${fase}): el cuerpo del objetivo cruza ${que} ([${cj.map(Math.round)}])`); }
        }
        }
      }
      // Y por debajo del bloque de rótulos de la fase (arriba a la izquierda: 16:9 hasta el 30 % del alto y el 55 % del
      // ancho; 9:16 hasta el 45 %): en el reel la ISS quedaba detrás de «Llegada por debajo (R-bar)…» (12-11, t = 53 s) y,
      // en 9:16, la ISS y su marcador detrás de «STEP 6» a un 36 % del alto (t ≈ 48 s; el título llega al ~42 %).
      if (fase !== 'acoplado') {
        const yArriba = (1 - o.y) / 2;
        const xIzq = (o.x + 1) / 2;
        if (aspecto > 1 ? yArriba < 0.3 && xIzq < 0.55 : marcadorBajoTexto(o)) mal(`${nombre} u=${u.toFixed(3)} (${fase}): el objetivo bajo los rótulos (x ${(xIzq * 100).toFixed(0)} %, y ${(yArriba * 100).toFixed(0)} %)`);
      }
    }
    // 5) Etiqueta del objetivo frente al título de paso (cuadro real: 1920×1080 o 1080×1920).
    if (fase !== 'insercion' && d > 260) {
      const W = aspecto > 1 ? 1920 : 1080, H = aspecto > 1 ? 1080 : 1920, s = Math.min(W, H) / 1080, k = W / 1080;
      const o = ndc(new THREE.Vector3(-ISS.largo / 3, 0, 0));
      const x = ((o.x + 1) / 2) * W, y = ((1 - o.y) / 2) * H;
      zonasFotograma.length = 0;
      // HUD (src/vista-espacial.ts, pintarHud): bloque de fase con 3 líneas de datos (la del corredor de la ISS, larga).
      const vertical = H > W, mx = (vertical ? 56 : 72) * s, top = vertical ? H * (330 / 1920) : 64 * s;
      const hud = [mx, top, mx + 760 * s, top + (138 + 2 * 38 + 10) * s];
      reservarZona('hud-espacio', hud, 2);
      // Título de paso (src/overlay.ts, pintarTituloPaso): «STEP 5/6» / «APPROACH», centrado arriba; se aparta del HUD.
      const reel = esReel(W, H);
      const tamC = reel ? 96 * k : 0.075 * H, tamS = reel ? 48 * k : 0.04 * H, y0 = reel ? REJILLA.cabecera.y0 * k : 0.075 * H;
      const ancho = Math.max(4 * tamC, 5 * tamS), alto = tamC * 1.02 + tamS * 1.4;
      const titulo = colocarEnZonaSegura('titulo-paso', [W / 2 - ancho / 2, y0, W / 2 + ancho / 2, y0 + alto], W, H);
      // Etiqueta: 22 px de 1080, «ISS · 50.0 km».
      const r = 22 * s, tw = 0.56 * 22 * s * 'ISS · 50.0 km'.length, ah = 26 * s;
      const finDatos = top + (138 + 2 * 38 + 16) * s;
      const ye = y - r - 12 * s - 22 * s < finDatos ? y + r + 30 * s : y - r - 12 * s;
      const xa = Math.min(Math.max(x - tw / 2, mx), W - mx - tw);
      const antigua = [xa, ye - 20 * s, xa + tw, ye + 6 * s];
      etq.muestras++;
      if (titulo && solapan(antigua, titulo)) etq.antiguaPisa++;
      const sitio = sitioEtiquetaMarcador('hud-objetivo', x, y, r, tw, ah, W, H);
      // 9:16: ni el marcador (r = 22 px) ni el objeto bajo el título de paso.
      if (vertical && titulo && solapan([x - r, y - r, x + r, y + r], titulo)) mal(`${nombre} u=${u.toFixed(3)} (${fase}): el marcador del objetivo bajo el título de paso`);
      if (!sitio) { etq.sinSitio++; if (detalle && etq.sinSitio < 4) console.log("sin sitio", nombre, u.toFixed(3), fase, x.toFixed(0), y.toFixed(0), JSON.stringify(zonasFotograma.map((z) => [z.capa, z.caja.map(Math.round)]))); }
      else if ((titulo && solapan(sitio, titulo)) || solapan(sitio, hud)) {
        etq.pisa++;
        mal(`${nombre} u=${u.toFixed(3)} (${fase}): la etiqueta del objetivo pisa el título o los datos`);
      }
    }
    // 6) La Tierra en la parte de abajo (12-11: de 43 a 50,5 s del reel la persecución miraba al negro y la Tierra era una
    //    franja del 8 %; en las retransmisiones de SpaceX y en la cámara HDEV de la ISS llena la parte de abajo). Se mide
    //    dónde cae el horizonte (19,8° bajo la horizontal desde 400 km) en la columna central: 16:9 ≥ 45 % del alto; 9:16 ≥ 40 % (antes 11 %: gran angular de 104° y la ISS a la derecha, fuera de los rótulos).
    {
      const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      fw.y = 0;
      fw.normalize();
      const dip = Math.acos(6371 / 6771);
      const hz = cam.position.clone().addScaledVector(fw.multiplyScalar(Math.cos(dip)).add(new THREE.Vector3(0, -Math.sin(dip), 0)), 1e6).project(cam);
      const fracTierra = (hz.y + 1) / 2;
      peor.tierra = Math.min(peor.tierra ?? 1, fracTierra);
      const minimo = aspecto > 1 ? 0.45 : 0.4;
      if (fracTierra < minimo) mal(`${nombre} u=${u.toFixed(3)} (${fase}): la Tierra ocupa ${(fracTierra * 100).toFixed(0)} % del alto (≥ ${minimo * 100} %): cuadro negro`);
    }
    // 3) Continuidad.
    const dir = c.mira.clone().sub(c.pos).normalize();
    const dist = c.pos.distanceTo(c.centroNave);
    // 29-11: también al entrar el faseo (antes exento: la mirada giraba 12,7° en un fotograma; ver 11).
    if (previa) {
      const giro = (dir.angleTo(previa.dir) * 180) / Math.PI;
      const salto = Math.abs(dist / previa.dist - 1);
      peor.giro = Math.max(peor.giro, giro);
      peor.salto = Math.max(peor.salto, salto);
      if (giro > 2.5) mal(`${nombre} u=${u.toFixed(3)}: la vista gira ${giro.toFixed(1)}° de golpe`);
      if (salto > 0.12) mal(`${nombre} u=${u.toFixed(3)}: la distancia a la nave cambia ${(salto * 100).toFixed(0)} % de golpe`);
    }
    previa = {dir, dist, fase};
    // 4) Acoplados: la pareja entera y bajo los rótulos.
    if (fase === 'acoplado') {
      const todo = [...esquinas(-ISS.largo, 0, -ISS.alto / 2, ISS.alto / 2, -ISS.ancho / 2, ISS.ancho / 2), ...esquinas(dv, dv + L, -4.5, 4.5, -4.5, 4.5)].map(ndc);
      if (!todo.every((q) => dentro(q, 1.02))) mal(`${nombre} u=${u.toFixed(3)}: acoplados, la pareja no cabe entera`);
      const techo = (1 - Math.max(...todo.map((q) => q.y))) / 2; // fracción desde arriba del punto más alto
      peor.techo = Math.min(peor.techo, techo);
      // 9:16: bajo el bloque de fase y el título del paso (hasta ~45 % del alto; t = 62 s el título pisaba las alas).
      if (aspecto < 1 && techo < 0.45) mal(`${nombre} u=${u.toFixed(3)}: acoplados, la pareja sube al ${(techo * 100).toFixed(0)} % de arriba (9:16, ≥ 45 %)`);
      if (aspecto > 1 && techo < 0.25) mal(`${nombre} u=${u.toFixed(3)}: acoplados, la pareja sube al ${(techo * 100).toFixed(0)} % de arriba (bajo los rótulos, ≥ 25 %)`);
    }
  }
  // 8) «El cohete debe mantener su tamaño» (usuario, 12-11): la nave salía al 18 % en la inserción, al 6 % en la
  //    persecución gran angular y al 16 % acoplada (9:16: 39 % → 5 % → 17 %). Su ancho en pantalla no se aparta más de
  //    ±25 % de la mediana del tramo y entre dos muestras (0,06 s) cambia ≤ 6 % (acercamiento suave, nunca a saltos).
  {
    const ws = anchos.map((a) => a[2]).sort((a, b) => a - b);
    const med = ws[Math.floor(ws.length / 2)];
    const aviso = mal;
    let fuera = 0, salto = 0;
    for (let i = 0; i < anchos.length; i++) {
      const [u, fase, w] = anchos[i];
      if (w < med * 0.75 || w > med * 1.25) { fuera++; if (fuera <= 3) aviso(`${nombre} u=${u.toFixed(3)} (${fase}): la nave mide ${(w * 100).toFixed(1)} % del ancho, fuera de ±25 % de su tamaño (${(med * 100).toFixed(1)} %)`); }
      if (i && Math.abs(w / anchos[i - 1][2] - 1) > 0.06 && !(fase === 'faseo' && anchos[i - 1][1] === 'insercion')) { salto++; if (salto <= 3) aviso(`${nombre} u=${u.toFixed(3)} (${fase}): la nave cambia ${((w / anchos[i - 1][2] - 1) * 100).toFixed(0)} % de tamaño en 0,06 s`); }
    }
    if (fuera > 3) aviso(`${nombre}: la nave cambia de tamaño en ${fuera} muestras más`);
    if (salto > 3) aviso(`${nombre}: la nave salta de tamaño en ${salto} muestras más`);
    console.log(`${nombre}: la nave mide ${(ws[0] * 100).toFixed(1)}–${(ws[ws.length - 1] * 100).toFixed(1)} % del ancho (mediana ${(med * 100).toFixed(1)} %)`);
  }
  if ((peor.issTexto ?? 0) > 5) mal(`${nombre}: el cuerpo del objetivo cruza los textos en ${peor.issTexto} muestras`);
  if (detalle) console.log(nombre, JSON.stringify(peor), JSON.stringify(etq));
  console.log(`${nombre}: la Tierra ocupa como mínimo el ${(peor.tierra * 100).toFixed(0)} % del alto`);
  antiguaPisaTotal += etq.antiguaPisa;
  if (etq.sinSitio > etq.muestras * 0.1) mal(`${nombre}: la etiqueta del objetivo se queda sin sitio en ${etq.sinSitio} de ${etq.muestras} muestras`);
  console.log(`${nombre}: etiqueta del objetivo en ${etq.muestras} muestras; la regla antigua pisaba el título en ${etq.antiguaPisa}, ahora en ${etq.pisa} (sin sitio: ${etq.sinSitio})`);
}
if (!antiguaPisaTotal) mal('la simulación ya no reproduce el caso del vídeo (la regla antigua nunca pisaba el título)');
// Enganches: la etiqueta se coloca con sitioEtiquetaMarcador y DESPUÉS de los títulos (overlay.ts la pinta tras la base).
const ve = readFileSync(new URL('../src/vista-espacial.ts', import.meta.url), 'utf8');
const ov = readFileSync(new URL('../src/overlay.ts', import.meta.url), 'utf8');
if (!/const b = bordeHaciaNave\(qn\)/.test(ve) || !/ancla = \[bx, by\]/.test(ve)) mal('la vista espacial no señala la nave fuera de cuadro en el vuelo del relevo (bordeHaciaNave)');
{ const b1 = bordeHaciaNave({x: 0.2, y: 6.8, z: 0.5}), b2 = bordeHaciaNave({x: 3, y: -0.5, z: 1.2}), b3 = bordeHaciaNave({x: 0.3, y: 0.2, z: 0.5});
  if (!b1 || Math.abs(b1.y - 0.55) > 1e-9 || !b2 || !(b2.x < 0) || b3 !== null) mal('bordeHaciaNave: arriba no respeta la franja de títulos, detrás no se invierte o dentro no da null'); }
if (!/sitioEtiquetaMarcador\('hud-objetivo'/.test(ve)) mal('la vista espacial no coloca la etiqueta del objetivo en zona segura');
if (!/const compacto = vertical && q\.conPasos/.test(ve) || !/if \(q\.concepto && !compacto\)/.test(ve)) mal('9:16: el bloque de datos espacial no es compacto (título de fase repetido o marca de concepto en recuadro aparte): el título de paso baja y la ISS lo cruza');
if (!/pintarOverlayBase\(ctx, w, h, p, t, opts\);[^]*?if \(conOrbita\(p\)\) pintorEtiqueta\?\.\(ctx\)/.test(ov)) mal('overlay.ts no pinta la etiqueta del objetivo después de los títulos');
// 11) Planos orbitales a 30 fps (29-11, revisión de t58–70 y juez del PC): (a) sin giro de golpe al entrar el faseo (la
//     mirada saltaba 12,7° en 16:9 y 10,7° en 9:16 en un fotograma: `delante` con d = 0 en la inserción); (b) el horizonte se
//     mueve ≤ 0,3°/fotograma (9:16 t63→64: subía 0,14 del alto y volvía a bajar, 0,5°/fotograma); (c) la nave entera con aire
//     y por encima de los créditos (16:9 t61: hasta y 0,94); (d) de cerca, la estación bajo el título de paso (16:9 t63–66:
//     sus paneles bajo «PASO 7», caja medida y ≥ 0,36 → ≥ 0,43); (e) la nave se mueve en pantalla sin tirones. Cada arreglo
//     con su malo conocido (OpcionesOrbita a false).
{
  const ORB = (await import('../src/camara-orbita.ts'));
  const recorrer = (aspecto, op) => {
    const z = aspecto < 1 ? ORB.ORBITA_ZONA.vertical : ORB.ORBITA_ZONA.horizontal;
    const r = {giro: 0, tGiro: 0, horiz: 0, tHoriz: 0, naveFuera: 0, tNave: 0, issTitulo: 0, tIss: 0, vel: 0, tirón: 0};
    let prev = null, pv = null;
    for (let i = 120; i <= 900; i++) {
      const u = i / 900, t = 46 + i / 30;
      const {fase} = faseAcople(u);
      const {d, radial} = distanciaAcople(u);
      const c = ORB.camaraOrbita(u, fase === 'insercion' ? 0 : d, fase === 'insercion' ? 0 : radial, aspecto, ISS.largo, L, ISS.ancho / 2, op);
      const dir = c.mira.clone().sub(c.pos).normalize();
      const y = ORB.horizonteNdc(c), ang = (Math.atan(y * Math.tan((c.vfov * Math.PI) / 360)) * 180) / Math.PI;
      const {nave, obj} = ORB.cajasOrbita(c, aspecto, ISS.largo, ISS.ancho / 2);
      const fuera = Math.max(0, z.y0 - nave.y0, nave.y1 - (z.y1 + 0.005), z.x0 - nave.x0, nave.x1 - z.x1);
      if (fuera > r.naveFuera) { r.naveFuera = fuera; r.tNave = t; }
      // La estación bajo el título: con la pareja ya encuadrada (paso a la pareja ≥ 90 %) y bajo su columna; en el paso, si no
      // cabe con la nave, el título la esquiva (sujetos, src/overlay.ts).
      const kLat = aspecto < 1 ? paso01((u - PER_LAT_VERTICAL) / 0.12) : paso01((u - 0.45) / 0.12);
      if (kLat >= 0.9 && !obj.detras && obj.x1 > z.tituloX[0] && obj.x0 < z.tituloX[1]) {
        const p = Math.max(0, z.bajoTitulo - 0.005 - obj.y0);
        if (p > r.issTitulo) { r.issTitulo = p; r.tIss = t; }
      }
      const pc = [(nave.x0 + nave.x1) / 2, (nave.y0 + nave.y1) / 2];
      if (prev) {
        const g = (dir.angleTo(prev.dir) * 180) / Math.PI;
        if (g > r.giro) { r.giro = g; r.tGiro = t; }
        if (Math.abs(ang - prev.ang) > r.horiz) { r.horiz = Math.abs(ang - prev.ang); r.tHoriz = t; }
        const v = [pc[0] - prev.pc[0], pc[1] - prev.pc[1]];
        r.vel = Math.max(r.vel, Math.hypot(...v));
        if (pv) r.tirón = Math.max(r.tirón, Math.hypot(v[0] - pv[0], v[1] - pv[1]));
        pv = v;
      }
      prev = {dir, ang, pc};
    }
    return r;
  };
  const paso01 = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
  const PER_LAT_VERTICAL = 0.52;
  for (const [nombre, aspecto] of [['16:9', 16 / 9], ['9:16', 9 / 16]]) {
    const n = recorrer(aspecto, {});
    const f = (x, k = 2) => x.toFixed(k);
    if (n.giro > 2.5) mal(`${nombre}: la mirada gira ${f(n.giro)}° en un fotograma en t = ${f(n.tGiro)} (≤ 2,5°)`);
    if (n.horiz > 0.3) mal(`${nombre}: el horizonte se mueve ${f(n.horiz)}°/fotograma en t = ${f(n.tHoriz)} (≤ 0,3°)`);
    if (n.naveFuera > 0) mal(`${nombre}: la nave sale de su zona (con aire y sobre los créditos) ${f(n.naveFuera, 3)} en t = ${f(n.tNave)}`);
    if (n.issTitulo > 0) mal(`${nombre}: de cerca, la estación sube ${f(n.issTitulo, 3)} sobre el borde del título en t = ${f(n.tIss)}`);
    if (n.vel > 0.012 || n.tirón > 0.003) mal(`${nombre}: la nave corre ${f(n.vel * 100)} %/fotograma o da tirones de ${f(n.tirón * 100, 3)} %/fotograma² (≤ 1,2 y 0,3)`);
    const sinDelante = recorrer(aspecto, {delanteContinuo: false});
    const sinNivel = recorrer(aspecto, {nivelar: false});
    const sinEncaje = recorrer(aspecto, {encajar: false});
    if (!(sinDelante.giro > 5)) mal(`${nombre}: sin la mirada continua ya no hay giro de golpe al entrar el faseo (${f(sinDelante.giro)}°): la prueba no distingue`);
    if (nombre === '9:16' && !(sinNivel.horiz > 0.4)) mal(`${nombre}: sin nivelar el horizonte ya no se mueve de más (${f(sinNivel.horiz)}°/fotograma)`);
    if (nombre === '16:9' && !(sinEncaje.naveFuera > 0.01 && sinEncaje.issTitulo > 0.03)) mal(`${nombre}: sin encajar ni la nave baja a los créditos (${f(sinEncaje.naveFuera, 3)}) ni la estación sube al título (${f(sinEncaje.issTitulo, 3)}): la prueba no distingue`);
    // Y el encuadre de antes del 29-11 entero (todo apagado): el del render del PC.
    const antes = recorrer(aspecto, {delanteContinuo: false, nivelar: false, encajar: false});
    if (!(antes.giro > 5 && (nombre === '9:16' ? antes.horiz > 5 : antes.naveFuera > 0.005 && antes.issTitulo > 0.05))) mal(`${nombre}: el encuadre de antes ya no falla (${JSON.stringify(antes)})`);
    console.log(`${nombre} antes del 29-11: giro ${f(antes.giro)}° en t ${f(antes.tGiro)}, nave bajo los créditos ${f(antes.naveFuera, 3)} en t ${f(antes.tNave)}, estación sobre el título ${f(antes.issTitulo, 3)} en t ${f(antes.tIss)}`);
    console.log(`${nombre} orbital a 30 fps: giro ≤ ${f(n.giro)}°/fotograma (sin mirada continua ${f(sinDelante.giro)}° en t ${f(sinDelante.tGiro)}), horizonte ≤ ${f(n.horiz)}°/fotograma (sin nivelar ${f(sinNivel.horiz)}), nave fuera ${f(n.naveFuera, 3)} (sin encajar ${f(sinEncaje.naveFuera, 3)}), estación sobre el título ${f(n.issTitulo, 3)} (sin encajar ${f(sinEncaje.issTitulo, 3)}), nave ≤ ${f(n.vel * 100)} %/fotograma, tirón ≤ ${f(n.tirón * 100, 3)}`);
  }
}
// 9) Subida al espacio (13-11, «corte seco Tierra → órbita»): la vista 3D arranca con la cámara del mapa en el relevo
//    (misma posición y mirada), sube y gira hacia la nave por el horizonte, vuela a ella sin saltos (pivote en la nave,
//    distancia logarítmica) sin bajar de 100 km de altura, la persigue con la nave en cuadro hasta el SECO y enlaza con
//    la inserción en ENLACE_INSERCION s, con la guiñada de la nave. 30 fps, 16:9 y 9:16, Necoclí → rumbo 25°.
{
  const destino = (lon, lat, rumbo, s) => {
    const f1 = (lat * Math.PI) / 180, a = (rumbo * Math.PI) / 180, d = s / 6371;
    const f2 = Math.asin(Math.sin(f1) * Math.cos(d) + Math.cos(f1) * Math.sin(d) * Math.cos(a));
    const l = Math.atan2(Math.sin(a) * Math.sin(d) * Math.cos(f1), Math.cos(d) - Math.sin(f1) * Math.sin(f2));
    return [lon + (l * 180) / Math.PI, (f2 * 180) / Math.PI];
  };
  const origen = [-76.787, 8.445], rumbo = 25, s0 = 46, sp = s0 - PRELUDIO_ESPACIO;
  if (ENLACE_INSERCION > INICIO_FASE.faseo * DURACION_ESPACIO - 0.3) mal(`el enlace con la inserción (${ENLACE_INSERCION} s) no cabe en la fase de inserción`);
  const vMapa = {centro: origen, zoom: ZOOM_RELEVO, rumbo: 214, inclinacion: INCLINACION_RELEVO};
  for (const [W, H] of [[1920, 1080], [1080, 1920]]) {
    const asp = W / H, fmt = asp < 1 ? '9:16' : '16:9';
    const cIns = camaraOrbita(0, 0, 0, asp, ISS.largo, L, ISS.ancho / 2);
    const relevo = camaraDelMapa(vMapa);
    const M = new THREE.Vector3(L / 2, 0, 0);
    let prev = null, peorGiro = 0, peorPaso = 0, altMin = Infinity, fueraNave = 0, n = 0, tierraMin = 1, tTierraMin = 0;
    // Sentido del giro hacia la nave (13-11, velo t39–39,5): el que sigue viendo tierra, como lo elige la vista.
    const tierraEn = (t) => {
      const [lo, la] = destino(origen[0], origen[1], rumbo, 1600 - 7 * Math.max(0, s0 - t));
      const o = new THREE.Object3D();
      orientarTierraEn(o, lo, la, rumbo);
      o.position.set(0, -(R_TIERRA_KM + 164), 0);
      o.updateMatrixWorld(true);
      return o;
    };
    const sentido = sentidoGiroSubida([0.9, 1.1, 1.3].map((dt) => ({t: sp + dt, tierra: tierraEn(sp + dt)})), s0, relevo, asp, 0.5, cIns, true, esTierra);
    // 9b) Velocidad del giro del relevo (23-11, juez CORTE 16:9 t40): con suave5 en el 80 % del vuelo la mirada giraba
    //     2,95°/fotograma (88°/s) y a 1 fps se leía tierra → horizonte → espacio como cortes. Con la rampa C² en el vuelo
    //     entero (rampaSuave) ≤ GIRO_MAX_FOTOGRAMA; el ritmo de antes (malo conocido) tiene que seguir pasándose.
    {
      const nuevo = giroMaximoSubida(tierraEn, s0, relevo, asp, 0.5, cIns, true, sentido, {});
      const viejo = giroMaximoSubida(tierraEn, s0, relevo, asp, 0.5, cIns, true, sentido, {ritmoAntiguo: true});
      if (nuevo > GIRO_MAX_FOTOGRAMA) mal(`subida ${fmt}: el giro del relevo llega a ${nuevo.toFixed(2)}°/fotograma (≤ ${GIRO_MAX_FOTOGRAMA}: a 1 fps se lee como corte)`);
      if (!(viejo > GIRO_MAX_FOTOGRAMA)) mal(`subida ${fmt}: el ritmo antiguo del giro (${viejo.toFixed(2)}°/fotograma) ya no se pasa del límite: la prueba no distingue`);
      console.log(`subida ${fmt}: giro del relevo ≤ ${nuevo.toFixed(2)}°/fotograma (antes ${viejo.toFixed(2)}; límite ${GIRO_MAX_FOTOGRAMA})`);
      // Y el enlace con la inserción (t46–50 del reel; suave5 daba 2,3–2,4°/fotograma).
      const nuevoE = giroMaximoSubida(tierraEn, s0, relevo, asp, 0.5, cIns, true, sentido, {}, 'enlace');
      const viejoE = giroMaximoSubida(tierraEn, s0, relevo, asp, 0.5, cIns, true, sentido, {ritmoAntiguo: true}, 'enlace');
      if (nuevoE > GIRO_MAX_FOTOGRAMA) mal(`subida ${fmt}: el enlace con la inserción gira ${nuevoE.toFixed(2)}°/fotograma (≤ ${GIRO_MAX_FOTOGRAMA})`);
      if (!(viejoE > GIRO_MAX_FOTOGRAMA)) mal(`subida ${fmt}: el ritmo antiguo del enlace (${viejoE.toFixed(2)}°/fotograma) ya no se pasa del límite`);
      console.log(`subida ${fmt}: enlace con la inserción ≤ ${nuevoE.toFixed(2)}°/fotograma (antes ${viejoE.toFixed(2)})`);
    }
    // 9c) Nave fuera de cuadro en el vuelo (23-11, t41 del 16:9: la Tierra sin la nave): el encuadre la anticipa con una
    //     flecha en el borde (bordeHaciaNave) desde el relevo; el tramo sin nave ni flecha no pasa de 1 s.
    {
      let sinSujeto = 0, peorRacha = 0, conFlecha = 0;
      for (let i = 0; ; i++) {
        const t = sp + DISOLVER_ESPACIO + i / 30;
        if (t >= s0) break;
        const c = camaraSubida(t, s0, relevo, tierraEn(t).matrixWorld, asp, 0.5, cIns, true, sentido);
        const cam = new THREE.PerspectiveCamera(c.vfov, asp, 0.5, 1e10);
        cam.up.copy(c.arriba);
        camaraThree(c, asp, cam);
        const q = new THREE.Vector3(L / 2, 0, 0).project(cam);
        const b = bordeHaciaNave(q);
        const enCuadro = q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1;
        const flecha = b && Math.abs(b.x) <= 0.88 + 1e-9 && b.y <= 0.55 + 1e-9 && b.y >= -0.8 - 1e-9;
        if (flecha) conFlecha++;
        sinSujeto = enCuadro || flecha ? 0 : sinSujeto + 1;
        peorRacha = Math.max(peorRacha, sinSujeto);
      }
      if (peorRacha > 30) mal(`subida ${fmt}: ${(peorRacha / 30).toFixed(1)} s sin la nave ni su flecha en cuadro (≤ 1 s)`);
      console.log(`subida ${fmt}: nave en cuadro o señalada en el borde en todo el vuelo (flecha ${(conFlecha / 30).toFixed(1)} s, racha sin sujeto ${(peorRacha / 30).toFixed(1)} s)`);
    }
    // 9d) Enlace con la inserción (29-11, juez del PC, render del 23-11 16:50): con la guiñada la nave tocaba el borde de
    //     arriba (16:9 t48) y pasaba bajo la cifra de la velocidad orbital (16:9 t49; 9:16 t47–49, tapada). La nave ENTERA
    //     (largo y diámetro, con su guiñada) dentro de ENLACE_ZONA en todo el enlace, sin girar la cámara (la Tierra ≥ 42 %
    //     se mide abajo con el mismo recorrido); la zona deja ≥ 1,5 % del alto de aire con las cajas medidas de los rótulos;
    //     y el encuadre de antes (zonaEnlace: false, malo conocido) tiene que salirse.
    {
      const z = asp < 1 ? ENLACE_ZONA.vertical : ENLACE_ZONA.horizontal;
      // Cajas medidas (fracciones del cuadro): 16:9 informe.json del PC (t47), 9:16 fotos.json del crítico local.
      const rotulos = asp < 1 ? [[0.052, 0.172, 0.784, 0.264], [0.184, 0.298, 0.816, 0.443]] : [[0.037, 0.059, 0.313, 0.231], [0.628, 0.46, 0.941, 0.702]];
      const aire = 0.015;
      for (const r of rotulos) {
        const solapa = z.x0 < r[2] + aire * (H / W) && z.x1 > r[0] - aire * (H / W) && z.y0 < r[3] + aire && z.y1 > r[1] - aire;
        if (solapa) mal(`subida ${fmt}: ENLACE_ZONA ${JSON.stringify(z)} pisa o va pegada (< 1,5 % del alto) al rótulo ${JSON.stringify(r)}`);
      }
      const recorrer = (perfil) => {
        let peor = 0, tPeor = 0, cajaPeor = null;
        for (let i = 0; i <= ENLACE_INSERCION * 30; i++) {
          const t = s0 + i / 30;
          const c = camaraSubida(t, s0, relevo, tierraEn(t).matrixWorld, asp, 0.5, cIns, true, sentido, perfil);
          const b = cajaNaveEnPantalla(c, asp, Math.PI * guinadaEn(t, s0));
          const fuera = Math.max(0, z.x0 - b.x0, b.x1 - z.x1, z.y0 - b.y0, b.y1 - z.y1) + (b.detras ? 1 : 0);
          if (fuera > peor) { peor = fuera; tPeor = t; cajaPeor = b; }
        }
        return {peor, tPeor, cajaPeor};
      };
      const nuevo = recorrer({}), viejo = recorrer({zonaEnlace: false});
      const f2 = (b) => b ? `x ${b.x0.toFixed(2)}–${b.x1.toFixed(2)}, y ${b.y0.toFixed(2)}–${b.y1.toFixed(2)}` : '—';
      if (nuevo.peor > 1e-3) mal(`subida ${fmt}: en el enlace la nave sale de su zona libre de rótulos en t = ${nuevo.tPeor.toFixed(2)} (${f2(nuevo.cajaPeor)}; zona ${JSON.stringify(z)})`);
      if (!(viejo.peor > 0.02)) mal(`subida ${fmt}: el encuadre antiguo del enlace (sin zona) ya no se sale (${viejo.peor.toFixed(3)}): la prueba no distingue`);
      console.log(`subida ${fmt}: enlace con la nave entera bajo los rótulos y fuera de la cifra (antes se salía ${viejo.peor.toFixed(2)} en t = ${viejo.tPeor.toFixed(2)}: ${f2(viejo.cajaPeor)})`);
    }
    // 10) Nubes tras el giro (13-11, «manto de nubes» de t40): girando por tierra la cámara acababa sobre el Caribe
    //     despejado (nube visible 16:9 t40 8 %; fotos de la NASA desde la órbita 10–19 %). La vista alarga el giro hacia el
    //     horizonte con más nubes del día (sesgoNubesSubida, capa VIIRS de la Tierra real) sin pasar de 4°/fotograma.
    let sesgo = 0;
    if (nubeDia) {
      const muestrasN = [1.75, 2, 2.25, 2.5, 2.75, 3].map((dt) => ({t: sp + dt, tierra: tierraEn(sp + dt)}));
      sesgo = sesgoNubesSubida(muestrasN, s0, relevo, asp, 0.5, cIns, true, sentido, nubeDia, tierraEn);
      const media = (sg) => muestrasN.reduce((a, m) => a + fraccionNubeVista(camaraSubida(m.t, s0, relevo, m.tierra.matrixWorld, asp, 0.5, cIns, true, sentido, {sesgoRumbo: sg}), asp, m.tierra, nubeDia), 0) / muestrasN.length;
      const n0 = media(0), n1 = media(sesgo);
      const giro = giroMaximoSubida(tierraEn, s0, relevo, asp, 0.5, cIns, true, sentido, {sesgoRumbo: sesgo});
      // Informativo (13-11): la vista aún no aplica el sesgo (con +40° la placa de la nave desplazaba el título en t40,5).
      if (sesgo && !(n1 >= n0 * 1.3)) mal(`subida ${fmt}: el sesgo ${sesgo}° no da más nube (${(100 * n1).toFixed(1)} % frente a ${(100 * n0).toFixed(1)} %)`);
      if (giro > 4) mal(`subida ${fmt}: con el sesgo hacia las nubes la mirada gira ${giro.toFixed(1)}° en un fotograma (≤ 4°)`);
      console.log(`subida ${fmt}: info, sesgo hacia las nubes del día que elegiría sesgoNubesSubida ${sesgo}° (no aplicado): nube VIIRS ${(100 * n0).toFixed(1)} % → ${(100 * n1).toFixed(1)} % del cuadro, giro ≤ ${giro.toFixed(1)}°/fotograma`);
    } else console.log('subida: sin la capa de nubes (python3 + PIL): no se mide la nube tras el giro');
    let sueloMin = 1, tSueloMin = 0, sueloCorto = 1;
    for (let i = 0; ; i++) {
      const t = sp + i / 30;
      if (t > s0 + ENLACE_INSERCION + 1e-9) break;
      // La Tierra bajo la nave: a ~1 550 km de Necoclí por la traza, a 7 km/s (como en la vista: tiempo real).
      const [lo, la] = destino(origen[0], origen[1], rumbo, 1600 - 7 * Math.max(0, s0 - t));
      const tierra = new THREE.Object3D();
      orientarTierraEn(tierra, lo, la, rumbo);
      tierra.position.set(0, -(R_TIERRA_KM + 164), 0);
      tierra.updateMatrixWorld(true);
      const c = camaraSubida(t, s0, relevo, tierra.matrixWorld, asp, 0.5, cIns, true, sentido);
      // Tierra firme en cuadro mientras gira hacia la nave y aún no han entrado las nubes (relevo + 0,4 … + 1,25 s).
      if (t >= sp + 0.4 && t <= sp + 1.25) {
        const f = fraccionTierraVista(c, asp, tierra, esTierra);
        if (f < sueloMin) { sueloMin = f; tSueloMin = t; }
        sueloCorto = Math.min(sueloCorto, fraccionTierraVista(camaraSubida(t, s0, relevo, tierra.matrixWorld, asp, 0.5, cIns, true, 0), asp, tierra, esTierra));
      }
      const cam = new THREE.PerspectiveCamera(c.vfov, asp, 0.5, 1e10);
      cam.up.copy(c.arriba);
      camaraThree(c, asp, cam);
      const mira = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      if (i === 0) {
        const C0 = relevo.pos.clone().applyMatrix4(tierra.matrixWorld).multiplyScalar(1000);
        const G0 = relevo.centro.clone().applyMatrix4(tierra.matrixWorld).multiplyScalar(1000);
        if (cam.position.distanceTo(C0) > 1) mal(`subida ${fmt}: no arranca en la cámara del mapa (a ${(cam.position.distanceTo(C0) / 1000).toFixed(1)} km)`);
        const ang = (mira.angleTo(G0.clone().sub(C0)) * 180) / Math.PI;
        if (ang > 0.2) mal(`subida ${fmt}: no arranca mirando donde el mapa (${ang.toFixed(2)}°)`);
        if (Math.abs(c.vfov - 32.4) > 0.01) mal(`subida ${fmt}: el campo del relevo (${c.vfov}°) no es el del mapa`);
      }
      const centroT = new THREE.Vector3().setFromMatrixPosition(tierra.matrixWorld).multiplyScalar(1000);
      altMin = Math.min(altMin, cam.position.distanceTo(centroT) / 1000 - R_TIERRA_KM);
      if (prev) {
        const g = (mira.angleTo(prev.mira) * 180) / Math.PI;
        if (g > peorGiro && detalle) console.log(`  giro ${g.toFixed(2)}° en t=${t.toFixed(2)}`);
        peorGiro = Math.max(peorGiro, g);
        peorPaso = Math.max(peorPaso, Math.abs(Math.log(cam.position.distanceTo(M) / prev.pos.distanceTo(M))));
      }
      const pre = (t - sp) / PRELUDIO_ESPACIO;
      // Tierra en cuadro en la persecución y el enlace (crítico 13-11, t = 48 s: la cámara subía y el cuadro era 59 %
      // negro, VACIO): fracción de rayos de una rejilla 32 × 18 que dan en la esfera (a la altitud de la vista).
      if (pre >= FRACCION_VUELO) {
        const altV = t < s0 ? 164 : 164 + (400 - 164) * Math.min(1, Math.max(0, (t - s0) / 5)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, (t - s0) / 5)));
        const C = new THREE.Vector3(0, -(R_TIERRA_KM + altV), 0);
        const o = cam.position.clone().multiplyScalar(0.001);
        let dentro = 0, total = 0;
        for (let gx = 0; gx < 32; gx++) for (let gy = 0; gy < 18; gy++) {
          const v = new THREE.Vector3((gx + 0.5) / 16 - 1, (gy + 0.5) / 9 - 1, 0.5).unproject(cam).sub(cam.position).normalize();
          const oc = o.clone().sub(C), b = oc.dot(v), cc = oc.lengthSq() - R_TIERRA_KM ** 2;
          total++;
          if (b * b - cc > 0 && -b > 0) dentro++;
        }
        tierraMin = Math.min(tierraMin, dentro / total);
        if (dentro / total === tierraMin) tTierraMin = t;
      }
      if (pre >= FRACCION_VUELO) {
        n++;
        const q = M.clone().project(cam);
        if (!(q.z < 1 && Math.abs(q.x) < 0.8 && Math.abs(q.y) < 0.8)) fueraNave++;
      }
      prev = {mira, pos: cam.position.clone()};
    }
    const fin = camaraSubida(s0 + ENLACE_INSERCION, s0, relevo, new THREE.Matrix4(), asp, 0.5, cIns, true);
    if (fin.pos.distanceTo(cIns.pos) > 0.5 || Math.abs(fin.vfov - cIns.vfov) > 0.01) mal(`subida ${fmt}: no acaba en la cámara de la inserción`);
    if (Math.abs(guinadaEn(s0 + ENLACE_INSERCION, s0) - 1) > 1e-9 || guinadaEn(s0, s0) !== 0) mal('la guiñada tras el SECO no va de la marcha al puerto');
    if (peorGiro > 4) mal(`subida ${fmt}: la mirada gira ${peorGiro.toFixed(1)}° en un fotograma (≤ 4°)`);
    if (peorPaso > 0.2) mal(`subida ${fmt}: la distancia a la nave salta ×${Math.exp(peorPaso).toFixed(2)} en un fotograma (≤ ×1,22)`);
    if (altMin < 100) mal(`subida ${fmt}: la cámara baja a ${altMin.toFixed(0)} km de altura (≥ 100: por encima del aire)`);
    if (fueraNave) mal(`subida ${fmt}: la nave sale del cuadro en ${fueraNave} de ${n} fotogramas de la persecución`);
    if (sueloMin < 0.25) mal(`subida ${fmt}: en el giro hacia la nave la tierra firme ocupa solo el ${(100 * sueloMin).toFixed(0)} % del cuadro en t = ${tSueloMin.toFixed(2)} s (≥ 25 %: mar abierto vacío, velo)`);
    console.log(`subida ${fmt}: giro por ${sentido > 0 ? '+' : '−'}; tierra firme ≥ ${(100 * sueloMin).toFixed(0)} % del cuadro en el giro (por el lado corto: ${(100 * sueloCorto).toFixed(0)} %)`);
    if (tierraMin < 0.42) mal(`subida ${fmt}: la Tierra ocupa solo el ${(100 * tierraMin).toFixed(0)} % del cuadro en t = ${tTierraMin.toFixed(2)} s (≥ 42 %: cuadro negro, VACIO)`);
    console.log(`subida ${fmt}: relevo = cámara del mapa; giro ≤ ${peorGiro.toFixed(1)}°/fotograma, distancia ≤ ×${Math.exp(peorPaso).toFixed(2)}/fotograma, altura mínima ${altMin.toFixed(0)} km, nave en cuadro ${n - fueraNave}/${n}, Tierra ≥ ${(100 * tierraMin).toFixed(0)} % del cuadro`);
  }
}
if (fallos) {
  console.error(`prueba-encuadre-orbita: ${fallos} fallo(s)`);
  process.exit(1);
}
console.log('Encuadre de la vista espacial: nave y objetivo siempre en cuadro, sin saltos, acoplados bajo los rótulos (16:9 y 9:16)');
