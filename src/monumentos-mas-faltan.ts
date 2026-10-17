// Los cuatro monumentos que faltaban (ciudades de src/hitos-registro.ts sin icono 3D): Manila, Jartum, Dakar y Miami. Mismo kit y
// misma API que src/monumentos-mas-america.ts (x = este, y = norte, z = arriba; metros; normalizado a dimensión mayor = 1 con las
// medidas reales en userData.metros). Cada pieza lleva en su comentario las medidas con su fuente y su incertidumbre; la posición
// de cada una está contrastada con OSM/Wikidata en src/hitos-registro.ts (Nominatim, WGS84).
import * as THREE from 'three';
import {Taller, M, cajaG, cilG, esferaG, tornoG, extruirG, loftG, anillo, anilloRect, radios, superelipse, superficieG, tuboG, entre, std, vidrio,
  acero, oro, grano, teja, luz, normalizar, nueva, vanoG} from './monumentos-asia-africa';
import type {P2, V3} from './monumentos-asia-africa';

/** Elipsoide de semiejes (rx, ry, rz) centrado en (x, y, z), girado rz alrededor de la vertical. */
const elipsoide = (t: Taller, k: string, x: number, y: number, z: number, rx: number, ry: number, rz: number, giro = 0) =>
  t.pieza(k, esferaG(1, 20, 14), {matriz: M(x, y, z, giro, rx, ry, rz), pliegue: 0.9, ao: 1});
/** Miembro cilíndrico recto de a a b con radio r (brazos, piernas). */
const miembro = (t: Taller, k: string, a: V3, b: V3, r: number) => t.pieza(k, tuboG(10), {matriz: entre(a, b, r), pliegue: 0.9, ao: 0.95});

// ── Monumento a Rizal (Manila) ────────────────────────────────────────────────────
// 1913 (Richard Kissling, escultor suizo; concurso de 1907), en el Parque Rizal (Luneta). Pilón de granito de 12,7 m (Wikipedia:
// «12,7 m») coronado por una estrella de cinco puntas («Motto Stella») sobre una base escalonada; en su frente, la estatua de bronce
// de José Rizal con levita, sobre un pedestal, y a ambos lados dos centinelas de la guardia de honor. Incertidumbre: la altura de
// la estatua (≈ 4,2 m de figura sobre 2,3 m de pedestal), el ancho del pilón y de la base y el número de escalones, estimados de fotos; el friso y el grupo de
// bronce del frente se reducen a la figura de Rizal.
const monumentoRizal = () => {
  const g = new THREE.Group();
  const t = new Taller({
    granito: grano('rizal-gra', '#A9A59B', 'rgba(60,58,52,A)', [4, 4], 0.7), losa: grano('rizal-losa', '#CFC8B6', 'rgba(90,80,60,A)', [6, 6], 0.85),
    bronce: acero('#5A4A32', 0.4), cesped: grano('rizal-cesp', '#6F8F4C', 'rgba(255,255,255,A)', [10, 10], 0.95), oro: oro(),
    marmol: grano('rizal-mar', '#E6E2D8', 'rgba(110,105,95,A)', [3, 3], 0.5),
  });
  t.pieza('cesped', cajaG(26, 24, 0.4), {matriz: M(0, 0, -0.4), ao: 1});
  // Base escalonada de cuatro peldaños (huella en x, y; la fachada mira a −y).
  const peldanos: [number, number][] = [[22, 20], [19.4, 17.6], [16.8, 15.2], [14.2, 12.8]];
  peldanos.forEach(([w, l], i) => t.pieza('losa', cajaG(w, l, 0.4), {matriz: M(0, 0, i * 0.4), ao: 0.9, rampa: 0.6}));
  // Zócalo, pilón troncopiramidal de granito, pirámide superior y estrella.
  t.pieza('granito', cajaG(6.4, 6.4, 1.4), {matriz: M(0, 1.6, 1.6), ao: 0.85});
  t.pieza('granito', cajaG(5.4, 5.4, 0.5), {matriz: M(0, 1.6, 3), ao: 0.9});
  t.pieza('granito', loftG([anilloRect(-2.1, 2.1, -2.1, 2.1, 3.5), anilloRect(-1.15, 1.15, -1.15, 1.15, 10.6)]), {matriz: M(0, 1.6, 0), uv: 'caja', ao: 0.85, rampa: 8});
  t.pieza('granito', loftG([anilloRect(-1.15, 1.15, -1.15, 1.15, 10.6), anilloRect(-0.14, 0.14, -0.14, 0.14, 12.1)]), {matriz: M(0, 1.6, 0), uv: 'caja'});
  const estrella: P2[] = Array.from({length: 10}, (_, i) => {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 0.55 : 0.23;
    return [Math.cos(a) * r, Math.sin(a) * r] as P2;
  });
  t.pieza('oro', extruirG('faltan-rizal-estrella', estrella, 0.14, 0), {matriz: M(0, 1.6, 12.15), ao: 1});
  // Placa de mármol en el fuste (cara frontal).
  t.pieza('marmol', cajaG(1.5, 0.2, 2.6), {matriz: M(0, 1.6 - 1.45, 6.4), ao: 1});
  // Estatua de Rizal (≈ 4,2 m de figura sobre un pedestal de 2,3 m), de frente al sur (−y) y pegada al pilón.
  const yE = -2.6;
  const k = 1.35;
  t.pieza('marmol', cajaG(2.8, 2.8, 0.5), {matriz: M(0, yE, 1.6), ao: 0.9});
  t.pieza('granito', cajaG(2.2, 2.2, 1.6), {matriz: M(0, yE, 2.1), ao: 0.9});
  t.pieza('bronce', tornoG('faltan-rizal-levita', [[0.01, 3.7], [0.48 * k, 3.7], [0.56 * k, 3.7 + 0.2 * k], [0.5 * k, 3.7 + 0.8 * k], [0.52 * k, 3.7 + 1.6 * k], [0.44 * k, 3.7 + 2.0 * k], [0.2 * k, 3.7 + 2.2 * k], [0.01, 3.7 + 2.2 * k]], 16), {matriz: M(0, yE, 0), pliegue: 0.8});
  elipsoide(t, 'bronce', 0, yE, 3.7 + 2.45 * k, 0.27 * k, 0.27 * k, 0.3 * k);
  t.pieza('bronce', cilG(0.3 * k, 0.3 * k, 0.06, 12), {matriz: M(0, yE, 3.7 + 2.72 * k)});
  miembro(t, 'bronce', [-0.5 * k, yE, 3.7 + 1.85 * k], [-0.62 * k, yE - 0.15, 3.7 + 0.6 * k], 0.13 * k);
  miembro(t, 'bronce', [0.5 * k, yE, 3.7 + 1.85 * k], [0.28 * k, yE - 0.5, 3.7 + 0.95 * k], 0.13 * k);
  // Centinelas de la guardia de honor a cada lado del frente.
  for (const s of [-1, 1]) {
    t.pieza('bronce', cilG(0.3, 0.3, 1.1, 10), {matriz: M(s * 3.8, -5.6, 0.8), pliegue: 0.6});
    t.pieza('bronce', cilG(0.26, 0.2, 0.62, 10), {matriz: M(s * 3.8, -5.6, 1.9), pliegue: 0.6});
    elipsoide(t, 'bronce', s * 3.8, -5.6, 2.7, 0.17, 0.17, 0.2);
  }
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Hotel Corinthia (Burj Al-Fateh, «el Huevo», Jartum) ───────────────────────────
// 2008 (encargo del gobierno libio; hotel Corinthia desde 2010). Torre de vidrio de 77 m y 18 plantas (Wikipedia: «77 m, 18 pisos»,
// 230 habitaciones) con forma de ovoide («el Huevo de Gadafi») apoyada en un zócalo comercial sobre la ribera del Nilo Azul, junto
// a la confluencia. Incertidumbre: planta del ovoide (elipse de ≈ 46 × 34 m en su sección mayor), forma del zócalo y del acceso,
// estimadas de fotos; la rampa del aparcamiento y la ribera se reducen a una losa.
const hotelCorinthia = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'faltan-corinthia', cols: 24, filas: 18, modU: 4.8, modV: 4.2, cielo: '#A9C6DA', suelo: '#35566B', montante: '#D5DEE3', gm: 0.035, brillo: 0.8}),
    banda: acero('#C4CCD1', 0.35), zocalo: grano('corinthia-zoc', '#D8CDB4', 'rgba(90,75,55,A)', [8, 8], 0.8), losa: grano('corinthia-losa', '#C2B79C', 'rgba(70,60,40,A)', [12, 12], 0.95),
    cristal: vidrio({clave: 'faltan-corinthia-zoc', cols: 10, filas: 2, modU: 4, modV: 4, cielo: '#C6DAE6', suelo: '#46677B', montante: '#E4EAEE', gm: 0.04, brillo: 0.8}),
    agua: grano('corinthia-agua', '#4F7F94', 'rgba(255,255,255,A)', [20, 20], 0.2), baliza: luz('#FF2A1A', 3),
  });
  t.pieza('agua', cajaG(150, 20, 0.4), {matriz: M(0, 44, -0.4), ao: 1});
  t.pieza('losa', cajaG(150, 108, 0.5), {matriz: M(0, 0, -0.5), ao: 1});
  // Ovoide: sección elíptica (a = 23, b = 17) cuya escala sigue un perfil de huevo: truncado en la base (0,78), máximo a 28 m y cúpula
  // elíptica arriba (el cierre queda en 0,18 para no degenerar el anillo).
  const N = 72;
  const planta = radios(superelipse(23, 17, 2), N);
  const alto = 75.4;
  const t0 = 0.36;
  const perfil = (u: number) => u <= t0 ? 0.78 + 0.22 * Math.sin((u / t0) * Math.PI / 2) : Math.sqrt(Math.max(0.0, 1 - ((u - t0) / (1 - t0)) ** 2));
  const radio = (a: number) => superelipse(23, 17, 2)(a);
  const perim = 2 * Math.PI * Math.sqrt((23 * 23 + 17 * 17) / 2);
  // Superficie paramétrica: u = ángulo, v = altura; las uv son las del muro (u constante a lo largo de cada meridiano, sin deriva en espiral).
  const huevo = superficieG(N, 40, (u, v) => {
    const s = Math.max(0.12, perfil(Math.min(0.99, v)));
    const a = u * Math.PI * 2;
    return [Math.cos(a) * radio(a) * s, Math.sin(a) * radio(a) * s, 7 + (alto - 7) * v] as V3;
  }, (u, v) => [u * perim, v * (alto - 7) * 1.02]);
  t.pieza('vidrio', huevo, {uv: 'propia', pliegue: 0.5, ao: 0.85, rampa: 14});
  t.pieza('banda', cilG(2.8, 2.8, 0.8, 20), {matriz: M(0, 0, alto - 0.9), pliegue: 0.6});
  // Bandas de forjado visibles (cinco, a plantas intermedias) como anillos de acero.
  for (const u of [0.18, 0.36, 0.54, 0.72]) {
    const z = 7 + (alto - 7) * u;
    t.pieza('banda', loftG([anillo(planta, z - 0.5, perfil(u) * 1.006), anillo(planta, z + 0.5, perfil(u) * 1.006)], false, false), {uv: 'propia'});
  }
  // Zócalo comercial de dos plantas (curvo, ceñido a la base del ovoide) con acristalamiento continuo y cubierta plana.
  const zoc = radios(superelipse(41, 30, 2), N);
  t.pieza('zocalo', loftG([anillo(zoc, 0, 1), anillo(zoc, 7.2, 1)]), {uv: 'propia', pliegue: 0.5, ao: 0.8, rampa: 6});
  t.pieza('banda', loftG([anillo(zoc, 7.2, 1.01), anillo(zoc, 8.0, 1.01)]), {uv: 'propia'});
  t.pieza('cristal', loftG([anillo(zoc, 0.6, 1.004), anillo(zoc, 6.2, 1.004)], false, false), {uv: 'propia', pliegue: 0.5});
  // Marquesina circular del acceso, en el lado de la calle (−y).
  t.pieza('banda', cilG(12, 12, 0.6, 32), {matriz: M(0, -40, 5.6), pliegue: 0.6});
  for (const s of [-1, 1]) t.pieza('banda', cilG(0.35, 0.35, 5.6, 8), {matriz: M(s * 9, -40, 0), pliegue: 0.6});
  t.pieza('banda', cilG(0.5, 0.2, 1.6, 8), {matriz: M(0, 0, alto)});
  t.pieza('baliza', esferaG(0.5, 8, 6), {matriz: M(0, 0, alto + 1.8)});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Monumento al Renacimiento Africano (Dakar) ────────────────────────────────────
// 2010 (Pierre Goudiaby Atepa; fundido por Mansudae Art Studio, Corea del Norte). Grupo de bronce de 49 m (Wikipedia: «49 m», la estatua
// más alta de África) sobre la colina de Collines des Mamelles, a ≈ 100 m de altitud: un hombre que sostiene en alto a un niño y, a
// su lado, una mujer que extiende el brazo hacia el océano, con el vestido arrastrado por el viento; bajo ellos, un zócalo escalonado
// con museo y escalinata de 198 peldaños. Incertidumbre: reparto de alturas entre zócalo (≈ 12 m) y figuras, postura de los brazos
// y volumen de la ropa, estimados de fotos; la colina entera se reduce a un montículo (el monumento usa el terreno 3D).
const renacimientoAfricano = () => {
  const g = new THREE.Group();
  const t = new Taller({
    bronce: acero('#8A6A3C', 0.42), verdin: acero('#6C7F68', 0.5), piedra: grano('rena-pie', '#C9BFA9', 'rgba(80,70,50,A)', [6, 6], 0.8),
    escalera: grano('rena-esc', '#D6CCB5', 'rgba(80,70,50,A)', [6, 6], 0.85), colina: grano('rena-col', '#8B8660', 'rgba(255,255,255,A)', [14, 14], 0.95),
    oscuro: std('#3A332A', 0.9),
  });
  // Montículo de la colina y escalinata de acceso por el sur (−y).
  t.pieza('colina', loftG([anilloRect(-48, 48, -34, 34, -3), anilloRect(-30, 30, -22, 22, 0)], true, true), {uv: 'caja', ao: 1});
  for (let i = 0; i < 12; i++) t.pieza('escalera', cajaG(20 - i * 0.4, 1.8, 0.5 + i * 0.5), {matriz: M(0, -33 + i * 1.7, -0.5), ao: 0.9, rampa: 2});
  // Zócalo: cuerpo escalonado con tres terrazas y hornacinas oscuras en el frente (9,6 m).
  t.pieza('piedra', cajaG(34, 26, 3.4), {matriz: M(0, -2, 0), ao: 0.8, rampa: 3});
  t.pieza('piedra', cajaG(28, 20, 3.4), {matriz: M(0, -2, 3.4), ao: 0.85, rampa: 3});
  t.pieza('piedra', cajaG(22, 15, 2.8), {matriz: M(0, -2, 6.8), ao: 0.9, rampa: 3});
  for (const x of [-9, -3, 3, 9]) t.pieza('oscuro', vanoG('faltan-rena-v', 1.3, 3, 4, 0.3, 0), {matriz: M(x, -13.1, 0.1), color: '#4A4034'});
  const z0 = 9.6;
  // Hombre (a la izquierda, de pie y adelantado): dos piernas, cadera, torso en V muy ancho, cabeza y brazos; mira al mar (−y).
  for (const s of [-1, 1]) {
    t.pieza('bronce', cajaG(3.2, 5.6, 1.2), {matriz: M(-3.6 + s * 2.0, -3.4, z0), ao: 0.95});
    miembro(t, 'bronce', [-3.6 + s * 2.0, -2.2, z0 + 1.2], [-3.6 + s * 1.8, -1.0, z0 + 10.4], 1.9);
    miembro(t, 'bronce', [-3.6 + s * 1.8, -1.0, z0 + 10.4], [-3.6 + s * 1.6, 0.2, z0 + 18.6], 2.3);
  }
  elipsoide(t, 'bronce', -3.6, 0.4, z0 + 19.6, 4.6, 3.3, 2.4);
  elipsoide(t, 'bronce', -3.6, 0.2, z0 + 24.6, 5.2, 3.6, 5.2);
  elipsoide(t, 'bronce', -3.6, -0.2, z0 + 29.6, 6.6, 3.2, 2.2);
  elipsoide(t, 'bronce', -3.6, -1.0, z0 + 32.4, 1.9, 1.9, 2.2);
  // Brazo izquierdo (el de la derecha del espectador) levantado con el niño en la mano; el otro cae junto al cuerpo.
  miembro(t, 'bronce', [-9.6, 0.0, z0 + 29.2], [-10.4, -0.8, z0 + 20.6], 1.5);
  miembro(t, 'bronce', [2.2, -0.4, z0 + 29.6], [5.0, -4.4, z0 + 34.2], 1.55);
  miembro(t, 'bronce', [5.0, -4.4, z0 + 34.2], [6.6, -8.6, z0 + 35.6], 1.3);
  elipsoide(t, 'bronce', 7.0, -9.4, z0 + 36.8, 1.9, 2.4, 1.2);
  elipsoide(t, 'bronce', 7.0, -10.6, z0 + 38.2, 1.15, 1.15, 1.2);
  // Mujer (a la derecha, medio paso detrás): falda barrida por el viento (anillos desplazados hacia atrás), torso, cabeza y
  // brazo extendido hacia el océano.
  const falda = radios(superelipse(4.4, 4.4, 2), 40);
  t.pieza('verdin', loftG([
    anillo(falda, 0, 1.0, 0, 8.4, 3.6, 1.7), anillo(falda, 3, 0.9, 0, 8.4, 4.0, 1.5), anillo(falda, 8, 0.68, 0, 8.4, 3.0, 1.0), anillo(falda, 14, 0.52, 0, 8.4, 2.3, 0.6),
    anillo(falda, 20, 0.42, 0, 8.4, 1.8),
  ], true, true), {matriz: M(0, 0, z0), uv: 'caja', pliegue: 0.8, ao: 1});
  // Mantón que ondea tras la espalda (placa curva).
  t.pieza('verdin', extruirG('faltan-rena-manto', [[0, 0], [5, 1.4], [10, 5], [9, 11], [4, 15], [0, 18], [-1, 8]], 1.6, 0), {matriz: M(10.6, 8.4, z0 + 12, Math.PI / 2), pliegue: 0.9});
  elipsoide(t, 'bronce', 8.4, 1.8, z0 + 21.8, 2.7, 2.1, 3.1);
  elipsoide(t, 'bronce', 8.4, 1.2, z0 + 26.8, 1.4, 1.3, 1.9);
  elipsoide(t, 'bronce', 8.4, 2.2, z0 + 27.4, 1.6, 1.7, 2.1);
  miembro(t, 'bronce', [9.8, 1.0, z0 + 24.2], [11.0, -4.4, z0 + 29.6], 0.95);
  miembro(t, 'bronce', [11.0, -4.4, z0 + 29.6], [12.0, -11.6, z0 + 34.2], 0.8);
  t.pieza('bronce', cajaG(1.2, 2.4, 0.8), {matriz: M(12.2, -12.6, z0 + 34.2), ao: 1});
  // Pedestal bajo los pies de la mujer.
  t.pieza('piedra', cajaG(11, 9, 1.4), {matriz: M(8.4, 3.0, z0 - 1.4), ao: 0.9});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Freedom Tower (Miami) ─────────────────────────────────────────────────────────
// 1925 (Schultze & Weaver, para el diario Miami News; inspirada en la Giralda de Sevilla). 79 m (Wikipedia: ≈ 255 pies), 17 plantas,
// de estilo neomediterráneo: cuerpo bajo de dos plantas con galería de arcos, bloque medio retranqueado, fuste de la torre con
// belvedere de arcos abiertos bajo un tejado piramidal de teja con linterna y remate. Muros de estuco crema y teja de barro.
// Incertidumbre: planta del cuerpo bajo (≈ 54 × 30 m), alturas de cada retranqueo y número de huecos, estimados de fotos; el
// acceso principal mira al este, a Biscayne Boulevard.
const freedomTower = () => {
  const g = new THREE.Group();
  const t = new Taller({
    estuco: grano('freedom-est', '#E4D2AE', 'rgba(120,95,60,A)', [6, 6], 0.85), cornisa: grano('freedom-corn', '#EFE3C6', 'rgba(110,90,60,A)', [4, 4], 0.7),
    teja: teja('freedom', '#B5532E', [4, 5]), hueco: std('#3B342C', 0.9), ventana: std('#56626B', 0.4, 0.2), oro: oro(),
    losa: grano('freedom-losa', '#C5BEAC', 'rgba(70,65,55,A)', [10, 10], 0.9), cesped: grano('freedom-cesp', '#6E8F4A', 'rgba(255,255,255,A)', [10, 10], 0.95),
    baliza: luz('#FF2A1A', 3),
  });
  t.pieza('losa', cajaG(86, 62, 0.5), {matriz: M(0, 0, -0.5), ao: 1});
  t.pieza('cesped', cajaG(34, 10, 0.1), {matriz: M(0, -25, -0.1), ao: 1});
  // Cuerpo bajo (dos plantas y media) con friso de remate; el acceso, un cuerpo central adelantado.
  t.pieza('estuco', cajaG(54, 30, 17), {ao: 0.8, rampa: 8});
  t.pieza('cornisa', cajaG(55.6, 31.6, 1.2), {matriz: M(0, 0, 17), ao: 1});
  t.pieza('estuco', cajaG(24, 7, 17), {matriz: M(0, -18.5, 0), ao: 0.85});
  t.pieza('cornisa', cajaG(25.6, 8.4, 1.2), {matriz: M(0, -18.5, 17), ao: 1});
  // Arcos ciegos del cuerpo bajo: galería de siete en la fachada este (−y), y arcos laterales y traseros; acceso central mayor.
  for (let i = 0; i < 7; i++) {
    const x = -24 + i * 8;
    if (Math.abs(x) < 4.4) continue;
    t.pieza('hueco', vanoG('faltan-free-a', 2.0, 5.2, 7.6, 0.3, 0.8), {matriz: M(x, -15.05, 0), color: '#4F463A'});
  }
  t.pieza('hueco', vanoG('faltan-free-acc', 3.4, 7.6, 11.4, 0.3, 0.4), {matriz: M(0, -22.05, 0), color: '#4F463A'});
  for (const x of [-9, 9]) t.pieza('hueco', vanoG('faltan-free-b', 2.0, 5.2, 7.6, 0.3, 0.8), {matriz: M(x, -22.05, 0), color: '#4F463A'});
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    t.pieza('hueco', vanoG('faltan-free-l', 1.8, 5, 7.2, 0.3, 0.8), {matriz: M(s * 27.05, -8 + i * 8, 0, Math.PI / 2), color: '#4F463A'});
    t.pieza('hueco', vanoG('faltan-free-t', 2.0, 5.2, 7.6, 0.3, 0.8), {matriz: M(-16 + i * 16, 15.05, 0), color: '#4F463A'});
  }
  // Bloque medio (plantas 3.ª a 8.ª) retranqueado, con hileras de ventanas en las cuatro caras.
  t.pieza('estuco', cajaG(28, 24, 26), {matriz: M(0, 2, 18.2), ao: 0.9, rampa: 6});
  t.pieza('cornisa', cajaG(29.6, 25.6, 1.2), {matriz: M(0, 2, 44.2), ao: 1});
  for (let f = 0; f < 6; f++) {
    const z = 20.6 + f * 3.7;
    for (let i = 0; i < 6; i++) {
      const x = -11.2 + i * 4.48;
      t.pieza('ventana', cajaG(1.5, 0.3, 2.2), {matriz: M(x, 14.15, z), ao: 1});
      t.pieza('ventana', cajaG(1.5, 0.3, 2.2), {matriz: M(x, -10.15, z), ao: 1});
    }
    for (let i = 0; i < 5; i++) {
      const y = -7 + i * 4.8;
      t.pieza('ventana', cajaG(0.3, 1.5, 2.2), {matriz: M(14.15, y + 2, z), ao: 1});
      t.pieza('ventana', cajaG(0.3, 1.5, 2.2), {matriz: M(-14.15, y + 2, z), ao: 1});
    }
  }
  // Fuste de la torre (plantas 9.ª a 13.ª), friso, belvedere de arcos abiertos y cornisa de coronación.
  t.pieza('estuco', cajaG(18, 18, 17), {matriz: M(0, 2, 45.4), ao: 0.95, rampa: 4});
  for (let f = 0; f < 4; f++) for (const s of [-1, 1]) for (const x of [-4, 4]) {
    t.pieza('ventana', cajaG(1.4, 0.3, 2.2), {matriz: M(x, 2 + s * 9.15, 47.8 + f * 3.9), ao: 1});
    t.pieza('ventana', cajaG(0.3, 1.4, 2.2), {matriz: M(s * 9.15, 2 + x, 47.8 + f * 3.9), ao: 1});
  }
  t.pieza('cornisa', cajaG(19.8, 19.8, 1.2), {matriz: M(0, 2, 62.4), ao: 1});
  t.pieza('estuco', cajaG(16.4, 16.4, 8), {matriz: M(0, 2, 63.6), ao: 0.95, rampa: 3});
  for (const s of [-1, 1]) for (const dx of [-4.2, 0, 4.2]) {
    t.pieza('hueco', vanoG('faltan-free-bel', 1.35, 3.5, 5.4, 0.3, 0.6), {matriz: M(dx, 2 + s * 8.35, 63.6), color: '#2E2822'});
    t.pieza('hueco', vanoG('faltan-free-bel', 1.35, 3.5, 5.4, 0.3, 0.6), {matriz: M(s * 8.35, 2 + dx, 63.6, Math.PI / 2), color: '#2E2822'});
  }
  t.pieza('cornisa', cajaG(18, 18, 1.2), {matriz: M(0, 2, 71.6), ao: 1});
  // Tejado piramidal de teja con linterna, bola y cruz dorada (79 m en total).
  t.pieza('teja', loftG([anilloRect(-9.6, 9.6, -9.6, 9.6, 72.8), anilloRect(-1.5, 1.5, -1.5, 1.5, 75.8)], true, true), {matriz: M(0, 2, -0.1), uv: 'caja', ao: 1});
  t.pieza('cornisa', cilG(1.1, 1.1, 1.0, 10), {matriz: M(0, 2, 75.7)});
  t.pieza('oro', esferaG(0.75, 12, 8), {matriz: M(0, 2, 77.1)});
  t.pieza('oro', cilG(0.12, 0.12, 1.9, 6), {matriz: M(0, 2, 77.1)});
  return normalizar(t.volcar(g), {tipo: 'torre'});
};

export const MONUMENTOS_MAS_FALTAN: Record<string, {nombre: string; ciudad: string; metros: [number, number, number]; crear: () => THREE.Group}> = {
  'monumento-rizal': {nombre: 'Monumento a Rizal', ciudad: 'Manila', metros: [26, 24, 13], crear: nueva(monumentoRizal)},
  'hotel-corinthia-jartum': {nombre: 'Hotel Corinthia (el Huevo)', ciudad: 'Jartum', metros: [150, 108, 78], crear: nueva(hotelCorinthia)},
  'renacimiento-africano': {nombre: 'Monumento al Renacimiento Africano', ciudad: 'Dakar', metros: [96, 68, 52], crear: nueva(renacimientoAfricano)},
  'freedom-tower': {nombre: 'Freedom Tower', ciudad: 'Miami', metros: [86, 62, 80], crear: nueva(freedomTower)},
};
