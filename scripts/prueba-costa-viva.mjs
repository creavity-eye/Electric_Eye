// Costa viva a escala de ciudad y despegue (src/costa-viva.ts + servidor/costa-teselas.mjs). Sin navegador ni red (< 10 s):
//  1. Distancia a la orilla: una costa sintética en diagonal (no alineada con los píxeles) da una isolínea 0 que sigue la
//     diagonal a < 1 px (nada de bordes rectos ni escalones de GEBCO), signo + en el mar y − en tierra, monótona hacia
//     mar adentro, y dos teselas vecinas coinciden en su borde común (sin costuras). Codificación ida y vuelta.
//  2. Capa: se pone en TODOS los estilos (solo la apaga opciones.costaViva === false), con el tiempo del vídeo y el sol
//     del mapa (src/sol-mapa.ts); multiplica la foto (color real) solo en estilos foto, tinta en los gráficos; sin reloj
//     ni azar (determinista); debajo de los rótulos.
//  3. Servidor: la ruta /costa/ existe en el servidor principal y en Vite; fuera de rango → null (204).
// Láminas: node scripts/mar/laminas-costa.mjs <puerto> <dist> docs/img/brutal (Necoclí, Boca Chica, Ormuz, Taiwán).
import {readFileSync} from 'node:fs';
import {codificarDistancia, codificarTesela, decodificarDistancia, rellenar, teselaCosta} from '../servidor/costa-teselas.mjs';

const fallos = [];
const ok = (c, m) => { if (!c) fallos.push(m); };

// ── 1. Distancia ─────────────────────────────────────────────────────────────────────────────────────────────────
for (const d of [-2500, -40, -3, 0.5, 2, 15, 80, 900, 2999]) {
  const v = decodificarDistancia(codificarDistancia(d));
  ok(Math.abs(v - d) <= Math.max(1.2, Math.abs(d) * 0.06), `codificación: ${d} m vuelve como ${v.toFixed(1)} m`);
}
ok(codificarDistancia(1e6) === 255 && codificarDistancia(-1e6) === 1, 'la codificación no satura en 255/1');
const L = 3 * 64, t = 64;
// Mar al sur-este de la recta y = 0,37·x + 70 (pendiente que no cae en píxeles enteros).
const recta = (x) => 0.37 * x + 70;
const mar = new Uint8Array(L * L);
rellenar(mar, [[[0, recta(0)], [L, recta(L)], [L, L], [0, L]]], 1, L, L);
const rgb = codificarTesela(mar, new Uint8Array(L * L), 14, 7000, L);
const dist = (px, py) => decodificarDistancia(rgb[(py * t + px) * 3]);
let peor = 0, monotona = true, signo = true;
for (let px = 0; px < t; px++) {
  // Cruce por cero en la columna (interpolado) frente a la recta real (coordenadas de la tesela central).
  let cruce = null;
  for (let py = 0; py < t - 1; py++) {
    const a = dist(px, py), b = dist(px, py + 1);
    if (a <= 0 && b > 0) cruce = py + 0.5 + (-a / (b - a));
    if (py > 0 && a > 0 && b < a - 1e-6) monotona = false;
  }
  if (cruce === null) { signo = false; continue; }
  peor = Math.max(peor, Math.abs(cruce - (recta(px + t + 0.5) - t)));
  if (dist(px, 0) > 0 || dist(px, t - 1) < 0) signo = false;
}
ok(signo, 'signo: tierra (−) al norte y mar (+) al sur de la costa sintética');
ok(monotona, 'la distancia no crece monótona mar adentro');
ok(peor < 1.0, `la orilla se aparta ${peor.toFixed(2)} px de la costa real (máx. 1 px: sin escalones)`);
// Sin costuras: la tesela vecina de la derecha y una desplazada media tesela (que contiene el borde común) dan los mismos
// valores a ambos lados del borde: cada tesela mira 3×3 y la distancia no se corta en el filo.
const desplazada = (dx) => {
  const m = new Uint8Array(L * L);
  rellenar(m, [[[-L, recta(-L + dx)], [2 * L, recta(2 * L + dx)], [2 * L, 2 * L], [-L, 2 * L]]], 1, L, L);
  return codificarTesela(m, new Uint8Array(L * L), 14, 7000, L);
};
const [t0, t1, tm] = [desplazada(0), desplazada(t), desplazada(t / 2)];
let costura = 0;
for (let py = 0; py < t; py++) {
  for (const [a, b] of [[t0[(py * t + t - 1) * 3], tm[(py * t + t / 2 - 1) * 3]], [t1[(py * t) * 3], tm[(py * t + t / 2) * 3]]]) {
    if (Math.abs(decodificarDistancia(b)) < 1500) costura = Math.max(costura, Math.abs(a - b));
  }
}
ok(costura <= 1, `costura entre teselas vecinas: salto de ${costura} niveles en el borde`);

// Exposición (G): un canal de 3 px (≈ 115 m a z14 en esta rejilla gruesa… se usa z16: ≈ 29 m) frente a mar abierto.
{
  const m = new Uint8Array(L * L);
  rellenar(m, [[[0, 0], [L, 0], [L, 80], [0, 80]]], 1, L, L);              // mar abierto al norte
  rellenar(m, [[[100, 80], [103, 80], [103, L], [100, L]]], 1, L, L);      // canal estrecho hacia el sur
  const g = codificarTesela(m, new Uint8Array(L * L), 16, 28000, L);
  const G = (px, py) => g[(py * t + px) * 3 + 1] / 255;
  ok(G(10, 2) > 0.85, `exposición del mar abierto junto a la orilla: ${G(10, 2).toFixed(2)} (≥ 0,85)`);
  ok(G(101 - t, 50) < 0.3, `exposición dentro del canal estrecho: ${G(101 - t, 50).toFixed(2)} (< 0,3: sin rompientes)`);
}
// Espigón: dique de 3 px de ancho que entra 60 px en el mar abierto; cara al mar expuesta, cara protegida (dársena
// de 37×27 px cerrada detrás, solo abierta al sur del lienzo) baja.
{
  const m = new Uint8Array(L * L);
  rellenar(m, [[[0, 0], [L, 0], [L, 120], [0, 120]]], 1, L, L);
  const tierra = [[[60, 90], [140, 90], [140, 93], [60, 93]], [[60, 93], [63, 93], [63, 120], [60, 120]], [[100, 93], [103, 93], [103, 120], [100, 120]]];
  const mm = m.slice(); rellenar(mm, tierra, 0, L, L);
  const g = codificarTesela(mm, new Uint8Array(L * L), 16, 28000, L);
  const G = (rx, ry) => g[((ry - t) * t + rx - t) * 3 + 1] / 255;
  ok(G(100, 86) > 0.8, `cara del espigón al mar: exposición ${G(100, 86).toFixed(2)} (≥ 0,8)`);
  ok(G(80, 100) < 0.6, `cara protegida del espigón: exposición ${G(80, 100).toFixed(2)} (< 0,6)`);
}

// ── 2. Capa ──────────────────────────────────────────────────────────────────────────────────────────────────────
const capa = readFileSync('src/costa-viva.ts', 'utf8');
const capas = readFileSync('src/capas.ts', 'utf8');
// De noche la costa viva (espuma, tinta somera, brillo) se apaga a propósito: era el filete gris azulado con halo de
// las orillas en noche dramática (23-11, comparado con ISS035); prueba-luz-urbana exige que siga apagada de noche.
ok(/fijarCosta\(map, p\.opciones\.costaViva !== false( && !esNoche\(p\.estilo\))?, t, p\.estilo, solMapa\(/.test(capas),
  'src/capas.ts no llama a fijarCosta en todos los estilos (salvo los de noche) con el tiempo del vídeo y solMapa');
ok(!/Math\.random|Date\.now|performance\.now/.test(capa), 'costa-viva usa reloj o azar (no determinista)');
for (const [re, m] of [[/u_t \/ 8\.0/, 'crestas que avanzan con el tiempo del vídeo'], [/vaiven/, 'resaca que sube y baja'], [/espuma \* expo/, 'sin rompientes en dársenas y canales (exposición)'],
  [/smoothstep\(2\.0, 5\.0, lam \/ pxm\)/, 'paso de crestas a franja media según el tamaño en pantalla (sin parpadeo)'],
  [/gl\.DST_COLOR, gl\.SRC_ALPHA/, 'multiplicar la foto (color real) en estilos foto'], [/mojada/, 'arena mojada'],
  [/u_sol/, 'brillo con el sol del mapa'], [/u_foto < 0\.5/, 'tinta somera en estilos gráficos'],
  [/l\.type === 'symbol'/, 'debajo de los rótulos']]) ok(re.test(capa), `costa-viva: falta ${m}`);
ok(/ESTILOS_FOTO_COSTA = \['hiperreal', 'satelite'\]/.test(capa), 'estilos foto de la costa: hiperreal y satélite');

// ── 3. Servidor ──────────────────────────────────────────────────────────────────────────────────────────────────
ok(/\/costa\//.test(readFileSync('servidor/iniciar.mjs', 'utf8')), 'servidor/iniciar.mjs no sirve /costa/');
ok(/'\/costa', servirCosta/.test(readFileSync('vite.config.ts', 'utf8')), 'vite.config.ts no sirve /costa');
ok(await teselaCosta(9, 0, 0) === null && await teselaCosta(17, 0, 0) === null, '/costa/ fuera de z10–14 debería dar 204');

if (fallos.length) {
  console.log(`FALLOS (${fallos.length}):\n- ${fallos.join('\n- ')}`);
  process.exit(1);
}
console.log(`Costa viva: orilla a ${peor.toFixed(2)} px de la real, costura ${costura} niveles · TODO BIEN`);
