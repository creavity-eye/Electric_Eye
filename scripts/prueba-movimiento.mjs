// Desenfoque de movimiento real (three-movimiento, 23-12; src/obturador.ts, src/exportar.ts, src/camara-capa3d.ts).
// Comprueba, sin navegador:
//   1. el plan: N impar con ≤ 1,5 px entre muestras (tope 16, mínimo 1), instantes de un obturador de 180° con la muestra
//      central en t, dentro del plano, y subpíxel de Halton solo con N > 1;
//   2. la acumulación en coma flotante: error ≤ 0,5 niveles frente a la media exacta en un degradado (el lienzo de 8 bits de
//      antes, con globalAlpha, como malo conocido: se pasa); con el tope de vistas, el hueco entre copias se rellena en lo
//      que se mueve (sin relleno, rizado: malo conocido) y lo quieto queda idéntico;
//   3. el largo de la estela frente al vídeo real: el MISMO medidor (execution/medir_obturacion.py) da 0,514 (185°) en un
//      barrido de una cámara de la NASA en Kennedy (referencias/movimiento) y, sobre el mismo borde real barrido con
//      nuestro obturador, una fracción a ±20 % de esa;
//   4. los rotores: con obturador giran a su velocidad de punta real (220 m/s; 211–248 en EC135, UH-60 y UH-1H) y el abanico
//      de una pala sale a ±20 % del medido en el rotor del H135 del mismo vídeo; sin obturador, la velocidad de siempre;
//   5. el código: el subpíxel solo en las capas Three.js (nunca en el mapa ni en las cajas de los sujetos), el plan sale del
//      fotograma central del propio instante (nada del fotograma anterior: piezas en paralelo, servidor/tramos.mjs) y la
//      acumulación ya no pasa por globalAlpha.
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-movimiento.mjs
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {acumulacionAntigua, acumulador, exposicion, fuentesMovimiento, halton, instantesObturador, jitterConCentro,
  mayorDesplazamiento, N_MAX, OBTURADOR_ACTIVO, PASO_MAX_PX, planObturador, PUNTA_PALA_MS, registrarMovimiento,
  subfotogramas, velocidadRotor} from '../src/obturador.ts';

const raiz = fileURLToPath(new URL('..', import.meta.url));
let fallos = 0;
const ok = (c, m) => { console.log(`${c ? 'ok   ' : 'FALLA'} ${m}`); if (!c) fallos++; };
const FPS = 30;

// ── 1. Plan ──────────────────────────────────────────────────────────────────────────────────────────────────────────
ok(subfotogramas(0) === 1 && subfotogramas(1.5) === 1 && subfotogramas(NaN) === 1, 'quieto (≤ 1,5 px) = 1 subfotograma');
let bien = true;
for (let px = 1.6; px < 200; px += 0.7) {
  const n = subfotogramas(px);
  if (n % 2 !== 1 || n > N_MAX || (n < N_MAX - 1 && px / n > PASO_MAX_PX + 1e-9)) bien = false;
}
ok(bien, `N impar, ≤ ${N_MAX} y ≤ ${PASO_MAX_PX} px entre muestras hasta el tope`);
ok(subfotogramas(1000) === 15, 'tope: 15 (el impar bajo 16)');
const e = exposicion(FPS);
ok(Math.abs(e - 1 / 60) < 1e-12, '180° a 30 fps: 1/60 s de exposición');
let central = true, dentro = true;
for (const n of [3, 5, 9, 15]) {
  const ts = instantesObturador(10, n, FPS);
  if (ts[(n - 1) / 2] !== 10) central = false;
  if (Math.max(...ts) - Math.min(...ts) > e || ts.some((t, k) => k && t <= ts[k - 1])) dentro = false;
}
ok(central, 'la muestra central de N impar cae justo en t (el fotograma que ya se dibujó para predecir)');
ok(dentro, 'instantes crecientes dentro de la exposición');
ok(instantesObturador(5, 5, FPS, 5, 6).every((t) => t >= 5), 'ninguna muestra sale del plano (corte)');
ok(Math.abs(halton(1, 2) - 0.5) < 1e-12 && Math.abs(halton(2, 3) - 2 / 3) < 1e-12 && Math.abs(halton(5, 2) - 0.625) < 1e-12, 'Halton (2, 3)');
const jc = jitterConCentro(9);
ok(jc[4][0] === 0 && jc[4][1] === 0 && jc.every(([x, y]) => x >= -0.5 && x < 0.5 && y >= -0.5 && y < 0.5)
  && new Set(jc.map((j) => j.join())).size === 9, 'subpíxel: la central sin desplazar, las demás distintas en [−0,5, 0,5)²');
// El plan depende solo del instante: lo registrado para otro segundo no cuenta.
registrarMovimiento(globalThis, 'prueba', () => 30, 3);
const c = {t: 10, t0: 10 - e / 2, t1: 10 + e / 2, ancho: 1920, alto: 1080, M0: null, M1: null};
ok(planObturador(c).n === 1 && fuentesMovimiento(3).length === 1, 'una fuente de otro segundo no entra en el plan');
registrarMovimiento(globalThis, 'prueba', () => 30, 10);
ok(planObturador(c).n === subfotogramas(30) && planObturador(c).px === 30, 'la fuente del segundo t fija N');
registrarMovimiento(globalThis, 'prueba', null, 0);
ok(mayorDesplazamiento([[[0, 0], [10, 0]], [[-5000, 0], [-4000, 0]], [null, [1, 1]]], 1920, 1080) === 10,
  'desplazamiento: solo puntos en cuadro y proyectables');

// ── 2. Acumulación ───────────────────────────────────────────────────────────────────────────────────────────────────
// Degradado horizontal de 0 a 255 en 1920 px (RGBA) visto en N subfotogramas desplazados (interpolación lineal a 8 bits,
// como un lienzo): media exacta de las vistas frente a lo que da cada acumulación.
const W = 1920;
const vista = (dx) => {
  const v = new Uint8ClampedArray(W * 4);
  for (let x = 0; x < W; x++) {
    const g = Math.round(Math.min(255, Math.max(0, ((x - dx) / (W - 1)) * 255 + 40 * Math.sin((x - dx) / 37))));
    v.set([g, Math.round(g * 0.7), 255 - g, 255], x * 4);
  }
  return v;
};
let errNuevo = 0, errViejo = 0;
for (const n of [3, 5, 9, 15]) {
  const vs = Array.from({length: n}, (_, k) => vista(((k + 0.5) / n - 0.5) * 23.7));
  const acc = acumulador(W * 4);
  vs.forEach((v) => acc.sumar(v));
  const r = acc.resolver();
  const viejo = acumulacionAntigua(vs);
  for (let i = 0; i < W * 4; i++) {
    const exacto = vs.reduce((s, v) => s + v[i], 0) / n;
    errNuevo = Math.max(errNuevo, Math.abs(r[i] - exacto));
    errViejo = Math.max(errViejo, Math.abs(viejo[i] - exacto));
  }
}
ok(errNuevo <= 0.5, `acumulación en coma flotante: error máx ${errNuevo.toFixed(3)} niveles (≤ 0,5)`);
ok(errViejo > 0.5, `malo conocido: el lienzo de 8 bits con globalAlpha se pasa (${errViejo.toFixed(2)} niveles)`);

// ── 2b. Relleno con el tope de vistas ────────────────────────────────────────────────────────────────────────────────
// Lo que vio la lámina (t37 del reel, la subida del mapa: 101 px de estela con el tope de 15 vistas): 15 copias de un
// borde fino a 6,7 px hacen una trama sobre la estela. Imagen de 200 × 60: arriba, una franja de textura que se mueve 100 px
// (líneas finas cada 23 px, como la orilla); abajo, un «texto» quieto (tablero de 2 px). Estela exacta = 201 vistas a
// 0,5 px; con el tope, 15 vistas, sin y con relleno.
{
  const AW = 200, AH = 60, D = 100;
  const textura = (x) => ((((x % 23) + 23) % 23) < 2 ? 230 : 60 + 30 * Math.sin(x / 9));
  const vistaA = (dx) => {
    const v = new Uint8ClampedArray(AW * AH * 4);
    for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
      const g = y < 30 ? Math.round(textura(x - dx)) : (((x >> 1) + (y >> 1)) % 2 ? 250 : 10);
      v.set([g, g, g, 255], (y * AW + x) * 4);
    }
    return v;
  };
  const media = (vs) => { const a = acumulador(AW * AH * 4); vs.forEach((v) => a.sumar(v)); return a; };
  const exacta = media(Array.from({length: 201}, (_, k) => vistaA(((k + 0.5) / 201 - 0.5) * D))).resolver();
  const n = subfotogramas(D);
  const a15 = media(Array.from({length: n}, (_, k) => vistaA(((k + 0.5) / n - 0.5) * D)));
  const sin = a15.resolver(), con = a15.resolver(undefined, AW, D / n);
  // Rizado de la estela: lo que se aparta de la exacta en la franja que se mueve, lejos de los bordes de la imagen.
  const rizo = (img) => { let m = 0; for (let y = 8; y < 22; y++) for (let x = 20; x < 180; x++) m = Math.max(m, Math.abs(img[(y * AW + x) * 4] - exacta[(y * AW + x) * 4])); return m; };
  const texto = (img) => { let m = 0; for (let y = 38; y < AH; y++) for (let x = 0; x < AW; x++) m = Math.max(m, Math.abs(img[(y * AW + x) * 4] - exacta[(y * AW + x) * 4])); return m; };
  ok(n === N_MAX - 1 && rizo(sin) > 6, `malo conocido: con el tope (${n} vistas a ${(D / n).toFixed(1)} px) la estela se riza ${rizo(sin)} niveles frente a la exacta`);
  ok(rizo(con) <= rizo(sin) / 2 && rizo(con) <= 5, `con relleno el rizado baja a ${rizo(con)} niveles (≤ 5 y ≤ la mitad)`);
  ok(texto(con) === 0, `lo quieto (un texto de 2 px) queda idéntico con relleno (difiere ${texto(con)})`);
  ok(a15.resolver(undefined, AW, PASO_MAX_PX).every((v, i) => v === sin[i]), 'sin tope (paso ≤ 1,5 px) el relleno no toca nada');
  // Un texto translúcido sobre lo que se mueve (la línea de fuentes del pie sobre el mapa): su caja no se rellena.
  const translucido = media(Array.from({length: n}, (_, k) => {
    const v = vistaA(((k + 0.5) / n - 0.5) * D);
    for (let y = 12; y < 18; y++) for (let x = 30; x < 170; x++) if ((x >> 1) % 2) { const i = (y * AW + x) * 4; v.set([0.6 * 250 + 0.4 * v[i], 0.6 * 250 + 0.4 * v[i], 0.6 * 250 + 0.4 * v[i]], i); }
    return v;
  }));
  const igual = (a, b) => { for (let y = 12; y < 18; y++) for (let x = 30; x < 170; x++) if (a[(y * AW + x) * 4] !== b[(y * AW + x) * 4]) return false; return true; };
  ok(igual(translucido.resolver(undefined, AW, D / n, [[30, 12, 170, 18]]), translucido.resolver()) && igual(translucido.resolver(undefined, AW, D / n), translucido.resolver()),
    'un texto translúcido sobre lo que se mueve queda nítido, con su caja y sin ella (la línea de fuentes del pie no la anota)');
}

// ── 3. Largo de la estela frente al vídeo real ───────────────────────────────────────────────────────────────────────
// Perfil real quieto (fotograma 5 del barrido de la NASA) barrido a d px por fotograma con NUESTRO obturador: N y los
// instantes de src/obturador.ts, cada vista interpolada y redondeada a 8 bits, acumulada en coma flotante.
const ref = JSON.parse(readFileSync(`${raiz}referencias/movimiento/medidas.json`, 'utf8'));
const perf = JSON.parse(execFileSync('python3', ['-c', `
import json, sys
import numpy as np
from PIL import Image
P = np.asarray(Image.open(sys.argv[1]), dtype=np.float64) / 256
print(json.dumps(P[5].tolist()))`, `${raiz}referencias/movimiento/perfiles-barrido-ksc.png`], {encoding: 'utf8', maxBuffer: 1 << 26}));
const muestrear = (p, x) => {
  const x0 = Math.max(0, Math.min(p.length - 2, Math.floor(x)));
  const f = Math.max(0, Math.min(1, x - x0));
  return p[x0] * (1 - f) + p[x0 + 1] * f;
};
const desplazamientos = [], perfiles = [], quietos = [];
for (let k = 0; k < 8; k++) { perfiles.push(perf.map((v) => Math.round(v))); desplazamientos.push(0); quietos.push(k); }
let fase = 0;
for (const d of [15, 17, 19, 21, 23, 25, 25, 23, 21, 19, 17, 15]) {
  const n = subfotogramas(d * 0.5);
  const ts = instantesObturador(0, n, FPS);
  const acc = acumulador(perf.length);
  for (const t of ts) acc.sumar(perf.map((_, x) => Math.round(muestrear(perf, x - 300 + fase + d * t * FPS))));
  perfiles.push(Array.from(acc.resolver()));
  desplazamientos.push(-d);
  fase += d;
}
const medido = JSON.parse(execFileSync('python3', ['-c', `
import json, sys
sys.path.insert(0, sys.argv[1])
import numpy as np
from medir_obturacion import medir
from PIL import Image
datos = json.load(sys.stdin)
P = np.asarray(Image.open(sys.argv[2]), dtype=np.float64) / 256
real = medir(list(P), list(range(0, 18)) + list(range(100, 120)))
nuestro = medir([np.array(p, dtype=np.float64) for p in datos['perfiles']], datos['quietos'], desplaz=datos['d'])
print(json.dumps({'real': real['s'], 'nuestro': nuestro['s'], 'n': nuestro.get('n', 0)}))`,
`${raiz}execution`, `${raiz}referencias/movimiento/perfiles-barrido-ksc.png`],
{encoding: 'utf8', input: JSON.stringify({perfiles, quietos, d: desplazamientos}), maxBuffer: 1 << 26}));
ok(Math.abs(medido.real - ref.obturacion_ksc.s) < 0.01, `vídeo real de la NASA: fracción ${medido.real} (${Math.round(medido.real * 360)}°; referencia ${ref.obturacion_ksc.s})`);
ok(medido.nuestro && Math.abs(medido.nuestro / medido.real - 1) <= 0.2,
  `nuestro obturador sobre el mismo borde: fracción ${medido.nuestro} (${Math.round(medido.nuestro * 360)}°), ×${(medido.nuestro / medido.real).toFixed(2)} la real (±20 %), ${medido.n} fotogramas`);

// ── 4. Rotores ───────────────────────────────────────────────────────────────────────────────────────────────────────
const lento = {vel: 7, R: 5.1};
OBTURADOR_ACTIVO.si = false;
ok(velocidadRotor(lento) === 7, 'sin obturador, el rotor gira a la velocidad de siempre');
OBTURADOR_ACTIVO.si = true;
const w = velocidadRotor(lento);
ok(Math.abs(w * 5.1 - PUNTA_PALA_MS) < 1e-9 && velocidadRotor({vel: -14, R: 1}) < 0, 'con obturador, la velocidad de punta real (y su sentido)');
const puntas = ref.punta_pala_ms;
ok(['uh60', 'ec135', 'uh1h', 'uh1h_cola'].every((k) => Math.abs(PUNTA_PALA_MS / puntas[k] - 1) <= 0.2),
  `punta de pala ${PUNTA_PALA_MS} m/s a ±20 % de UH-60, EC135, UH-1H y su cola (${['uh60', 'ec135', 'uh1h', 'uh1h_cola'].map((k) => puntas[k]).join(', ')})`);
const abanico = (w * exposicion(FPS) * 180) / Math.PI;
const real = ref.rotor_h135.lobulo_mediana_grados;
ok(Math.abs(abanico / real - 1) <= 0.2, `abanico de una pala del H135 (R 5,1 m): ${abanico.toFixed(1)}° frente a ${real}° medidos en el vídeo (×${(abanico / real).toFixed(2)}, ±20 %)`);
OBTURADOR_ACTIVO.si = false;

// ── 5. Código ────────────────────────────────────────────────────────────────────────────────────────────────────────
const leer = (f) => readFileSync(`${raiz}${f}`, 'utf8');
const exportar = leer('src/exportar.ts'), camara = leer('src/camara-capa3d.ts');
const usos = execFileSync('grep', ['-rl', 'JITTER_3D', `${raiz}src`], {encoding: 'utf8'}).trim().split('\n').map((f) => f.replace(raiz, '')).sort();
ok(usos.join() === 'src/camara-capa3d.ts,src/exportar.ts,src/obturador.ts', `subpíxel solo en las capas Three.js (${usos.join(', ')})`);
ok(/situarCamara[\s\S]*projectionMatrix\.copy\(total\)[\s\S]*JITTER_3D[\s\S]*premultiply/.test(camara)
  && !/total\.premultiply|PANTALLA[^\n]*JITTER/.test(camara), 'el subpíxel va en la proyección de la cámara, no en la matriz de las cajas (PANTALLA)');
const cuerpo = exportar.slice(exportar.indexOf('conObturador'));
ok(/await r\.fotograma\(t\)[\s\S]{0,400}planMovimiento\(t\)/.test(cuerpo), 'el plan se mide tras dibujar el fotograma central del propio instante');
ok(!/globalAlpha\s*=\s*1\s*\/\s*\(/.test(exportar) && /acumulador\(/.test(exportar), 'la acumulación ya no pasa por globalAlpha del lienzo');
ok(!/plan(Anterior|Previo)|ultimoPlan/.test(exportar), 'nada del fotograma anterior en el plan (piezas en paralelo)');
const plan = exportar.slice(exportar.indexOf('  planMovimiento(t: number) {'), exportar.indexOf('  async fotograma(t: number) {'));
ok(/this\.limitesPlano\(t\)/.test(plan) && /Math\.max\(desde,/.test(plan), 'la exposición del plan no cruza un corte (el salto de plano no cuenta como movimiento)');
ok(/eeTextosReel[\s\S]{0,200}p\.ancho \/ 1080|p\.ancho \/ 1080[\s\S]{0,300}eeTextosReel/.test(exportar), 'las cajas de texto del relleno pasan de px de 1080 de ancho (eeTextosReel) a px del lienzo');
ok(/cámara del mapa/.test(plan) && /sondaOrbita/.test(plan), 'el plan mide la cámara del mapa y la vista espacial');
for (const [f, nombre] of [['src/mision-starship.ts', 'starship'], ['src/capa-ataques.ts', 'misiles'], ['src/modelos3d.ts', 'rotores']]) {
  ok(new RegExp(`registrarMovimiento\\([^,]+, '${nombre}'`).test(leer(f)), `${f} registra el movimiento de «${nombre}» para el plan`);
}

console.log(fallos ? `\nprueba-movimiento: ${fallos} FALLOS` : '\nprueba-movimiento: TODO BIEN');
process.exit(fallos ? 1 : 0);
