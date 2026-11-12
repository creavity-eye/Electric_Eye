// Encuadre de la vista espacial (reel «Necoclí → ISS», revisión fotograma a fotograma del 12-11): en el faseo la nave
// desaparecía del cuadro (t = 44 s, cuadro negro con estrellas), en la aproximación salía cortada por el borde (52–55 s)
// y, acoplada, la ISS quedaba debajo de los rótulos. Aquí se recorre el tramo espacial entero (u de 0 a 1, cada 0,002 =
// 0,06 s de vídeo) con la cámara real (src/camara-orbita.ts) en 16:9 y 9:16 y se exige:
//  1) la nave en cuadro (centro dentro y ≥ 70 % de su caja) y de un tamaño legible (≥ 4 % del ancho);
//  2) el objetivo (o su marcador) dentro del cuadro desde el faseo;
//  3) sin saltos: la dirección de la vista gira < 2,5° y la distancia a la nave cambia < 12 % entre muestras;
//  4) acoplados (u ≥ 0,86) las dos naves enteras en cuadro y por debajo del bloque de rótulos (16:9: 25 % de arriba).
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-encuadre-orbita.mjs [--detalle]
import * as THREE from 'three';
import {camaraOrbita, camaraThree} from '../src/camara-orbita.ts';
import {distanciaAcople, faseAcople, STARSHIP_M} from '../src/orbita-acople.ts';

let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
const detalle = process.argv.includes('--detalle');
const L = STARSHIP_M.largo;
// ISS (src/acople-iss.ts): 53 m detrás del puerto IDA-2 y la armadura de 109 m a lo ancho (eje Z de la vista).
const ISS = {largo: 53, alto: 30, ancho: 109};
const esquinas = (x0, x1, y0, y1, z0, z1) => [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) => new THREE.Vector3(x, y, z))));

for (const [nombre, aspecto] of [['16:9', 16 / 9], ['9:16', 9 / 16]]) {
  let previa = null;
  const peor = {nave: 1, tam: 1, giro: 0, salto: 0, techo: 1};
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
    if (largoPx < 0.04) mal(`${nombre} u=${u.toFixed(3)} (${fase}): la nave mide ${(largoPx * 100).toFixed(1)} % del ancho (< 4 %)`);
    // 2) Objetivo (o su marcador, que se pinta en su centro aparente) a la vista desde el faseo.
    if (fase !== 'insercion') {
      const o = ndc(new THREE.Vector3(-ISS.largo / 3, 0, 0));
      if (!dentro(o, 0.95)) mal(`${nombre} u=${u.toFixed(3)} (${fase}): el objetivo fuera de cuadro (${o.x.toFixed(2)}, ${o.y.toFixed(2)})`);
      // Y por debajo del bloque de rótulos de la fase (arriba a la izquierda: 16:9 hasta el 30 % del alto y el 55 % del
      // ancho; 9:16 hasta el 33 %): en el reel la ISS quedaba detrás de «Llegada por debajo (R-bar)…» (12-11, t = 53 s).
      if (fase !== 'acoplado') {
        const yArriba = (1 - o.y) / 2;
        const xIzq = (o.x + 1) / 2;
        if (aspecto > 1 ? yArriba < 0.3 && xIzq < 0.55 : yArriba < 0.33) mal(`${nombre} u=${u.toFixed(3)} (${fase}): el objetivo bajo los rótulos (x ${(xIzq * 100).toFixed(0)} %, y ${(yArriba * 100).toFixed(0)} %)`);
      }
    }
    // 3) Continuidad.
    const dir = c.mira.clone().sub(c.pos).normalize();
    const dist = c.pos.distanceTo(c.centroNave);
    if (previa && !(fase === 'faseo' && previa.fase === 'insercion')) {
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
  if (detalle) console.log(nombre, JSON.stringify(peor));
}
if (fallos) {
  console.error(`prueba-encuadre-orbita: ${fallos} fallo(s)`);
  process.exit(1);
}
console.log('Encuadre de la vista espacial: nave y objetivo siempre en cuadro, sin saltos, acoplados bajo los rótulos (16:9 y 9:16)');
