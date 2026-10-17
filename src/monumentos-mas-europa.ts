// Un icono por ciudad · Europa (ciudades que no tenían monumento 3D): Kiev, Varsovia, Minsk, San Petersburgo, Budapest, Viena,
// Belgrado, Bucarest, Dublín, Ginebra, Lisboa, Estocolmo, Helsinki, Praga. Modelos procedurales con las herramientas de
// src/monumentos-asia-africa.ts y su misma API (x = este, y = norte, z = arriba; metros; normalizado a dimensión mayor = 1
// con las medidas reales en userData.metros). Cada pieza lleva en su comentario las medidas con su fuente (Wikipedia,
// CTBUH, propietario) y su incertidumbre: lo marcado «estimado» sale de planos y fotos publicadas.
import * as THREE from 'three';
import {ConvexGeometry} from 'three/addons/geometries/ConvexGeometry.js';
import {Taller, M, cajaG, cilG, esferaG, tornoG, extruirG, loftG, anillo, anilloRect, radios, poligono, circulo, pilaG, barras, memo, std, vidrio,
  acero, oro, grano, silleria, teja, luz, agua, normalizar, nueva, cupulaG, tejadoG, arcoPts, vanoG} from './monumentos-asia-africa';
import type {P2, V3, Polar, Anillo, Tramo} from './monumentos-asia-africa';
import {lienzo, azar} from './kit-vehiculos';

/** Cúpula bulbosa de radio de base R (z de 0 a ≈ 1,6 R). */
const bulbo = (R: number, punta = 1.6): P2[] => [[R, 0], [1.08 * R, 0.25 * R], [0.95 * R, 0.62 * R], [0.62 * R, 0.98 * R], [0.28 * R, 1.3 * R],
  [0.08 * R, 1.48 * R], [0.015 * R, punta * R]];

/** Hilera de columnas (fustes) entre dos puntos de un mismo plano z. */
const hilera = (t: Taller, k: string, x0: number, y0: number, x1: number, y1: number, n: number, z: number, h: number, r: number) => {
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0.5 : i / (n - 1);
    t.pieza(k, cilG(r, r * 0.92, h, 10), {matriz: M(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, z), pliegue: 0.6, ao: 0.9});
  }
};

// ── Catedral de Santa Sofía (Kiev) ────────────────────────────────────────────────
// 1011-1037 (Yaroslav el Sabio); reformada en estilo barroco ucraniano en los ss. XVII-XVIII (Mazepa) y con el campanario
// de 1744-1752 (Johann Gottfried Schädel). Cruz inscrita de cinco naves, 13 cúpulas (la mayor, sobre el crucero; 13 = Cristo
// y los apóstoles), cinco ábsides al este y muros enlucidos de blanco; cúpulas doradas y verdes. Medidas: ≈ 29,5 × 54,6 m y 29 m
// a la cúpula central (Wikipedia); campanario de tres pisos de ≈ 76 m con cúpula dorada. Incertidumbre: alturas de los
// cuerpos escalonados y de las cúpulas menores, estimadas de alzados; el muro del recinto no se modela.
const santaSofiaKiev = () => {
  const g = new THREE.Group();
  const t = new Taller({
    muro: grano('kiev-muro', '#F2EEE3', 'rgba(110,100,80,A)', [8, 8], 0.8), oro: oro(), verde: grano('kiev-verde', '#4C8B6B', 'rgba(255,255,255,A)', [4, 4], 0.45),
    sombra: std('#6E6354', 0.85), losa: grano('kiev-losa', '#C6BCA6'), piedra: grano('kiev-piedra', '#E4DDCD'), techo: std('#6F8F7A', 0.5),
  });
  t.pieza('losa', cajaG(130, 70, 0.5), {matriz: M(0, 0, -0.5)});
  // Cuerpo escalonado de la iglesia (x = este).
  t.pieza('muro', cajaG(54.6, 29.5, 10.5), {matriz: M(10, 0, 0), ao: 0.8, rampa: 6});
  t.pieza('piedra', cajaG(55.6, 30.5, 0.8), {matriz: M(10, 0, 10.5)});
  t.pieza('muro', cajaG(38, 21, 6), {matriz: M(10, 0, 11.3), ao: 0.9});
  t.pieza('piedra', cajaG(39, 22, 0.7), {matriz: M(10, 0, 17.3)});
  t.pieza('muro', cajaG(22, 22, 4), {matriz: M(10, 0, 18), ao: 0.9});
  for (const s of [-1, 1]) for (let i = 0; i < 11; i++) t.pieza('sombra', vanoG('mas-kiev-v', 0.9, 3.2, 4.4, 0.3, 0), {matriz: M(-12 + i * 4.8, s * 14.78, 4), color: '#3F362B'});
  // Cúpula central y doce más: cuatro sobre el crucero, ocho sobre las naves (sobre tambores), y cinco ábsides.
  const domo = (x: number, y: number, z: number, R: number, tam: number, k: string) => {
    t.pieza('muro', cilG(R * 0.85, R * 0.85, tam, 16), {matriz: M(x, y, z), pliegue: 0.6});
    t.pieza(k, tornoG(`mas-kiev-d${R}`, bulbo(R), 24), {matriz: M(x, y, z + tam), pliegue: 0.8, ao: 0.95});
    t.pieza('oro', cilG(0.14, 0.04, 0.9 * R, 5), {matriz: M(x, y, z + tam + 1.55 * R)});
  };
  domo(10, 0, 22, 4.3, 4.6, 'oro');
  for (const [dx, dy] of [[-8.5, -8.5], [8.5, -8.5], [-8.5, 8.5], [8.5, 8.5]]) domo(10 + dx, dy, 18, 2.6, 3.8, 'verde');
  for (const [dx, dy] of [[-22, -9], [-22, 9], [22, -9], [22, 9], [-13, -13.2], [-13, 13.2], [13, -13.2], [13, 13.2]]) domo(10 + dx, dy, 11.3, 1.9, 2.4, 'oro');
  for (let i = 0; i < 5; i++) {
    const y = (i - 2) * 5.6;
    const r = i === 2 ? 5.4 : 3.3;
    const h = i === 2 ? 13 : 9;
    t.pieza('muro', cilG(r, r, h, 16), {matriz: M(37.3 + r * 0.4, y, 0), pliegue: 0.6, ao: 0.82});
    t.pieza('verde', cupulaG(r * 1.04, false, 16), {matriz: M(37.3 + r * 0.4, y, h), pliegue: 0.8});
  }
  // Campanario (1744-1752): tres cuerpos, el último con cúpula dorada y aguja; 76 m.
  const bx = -36;
  const lado = [7.2, 6.2, 5.2];
  t.pieza('muro', cajaG(2 * lado[0], 2 * lado[0], 22), {matriz: M(bx, 0, 0), ao: 0.8, rampa: 8});
  for (const z of [22, 44]) t.pieza('piedra', cajaG(2 * lado[0] + 1.6, 2 * lado[0] + 1.6, 1.2), {matriz: M(bx, 0, z - 0.4 - (z === 44 ? 0 : 0))});
  t.pieza('muro', cajaG(2 * lado[1], 2 * lado[1], 21), {matriz: M(bx, 0, 22.8), ao: 0.9});
  t.pieza('muro', cajaG(2 * lado[2], 2 * lado[2], 16), {matriz: M(bx, 0, 44.8), ao: 0.95});
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    for (const [z, l, h] of [[3, lado[0], 14], [26, lado[1], 15], [47, lado[2], 11]] as [number, number, number][]) {
      t.pieza('sombra', vanoG('mas-kiev-c', 1.5, h * 0.55, h, 0.4, 0), {matriz: M(bx + Math.sin(a) * (l + 0.05), -Math.cos(a) * (l + 0.05), z, a), color: '#3F362B'});
    }
  }
  t.pieza('verde', tornoG('mas-kiev-tej', [[5.8, 60.8], [5.2, 63], [3.4, 66], [1.8, 68], [1.4, 68.8]], 8), {matriz: M(bx, 0, 0, Math.PI / 8), pliegue: 0.5});
  t.pieza('oro', tornoG('mas-kiev-cup', bulbo(2.2), 16), {matriz: M(bx, 0, 68.8), pliegue: 0.8});
  t.pieza('oro', cilG(0.2, 0.05, 4, 6), {matriz: M(bx, 0, 72)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Monumento a la Madre Patria (Kiev) ────────────────────────────────────────────
// 1981 (Vasyl Borodai, Museo de la Gran Guerra Patria). Estatua de acero inoxidable de 62 m con espada de 16 m en la mano
// derecha y escudo con el tridente en la izquierda, sobre un pedestal-museo de 40 m: 102 m en total (Wikipedia). Incertidumbre:
// proporciones del cuerpo y pliegues del manto, simplificados; el escudo muestra el emblema soviético (hoz y martillo) y aquí
// va liso.
const madrePatria = () => {
  const g = new THREE.Group();
  const t = new Taller({
    acero: acero('#CED3D7', 0.3), granito: grano('madre-gran', '#A9A59B'), losa: grano('madre-losa', '#B7B09E'), sombra: std('#4C4A45', 0.8),
    rojo: std('#A83A2B', 0.5),
  });
  t.pieza('losa', cajaG(110, 90, 0.6), {matriz: M(0, 0, -0.6)});
  // Museo-pedestal: cuerpo escalonado de 40 m con cuerpo bajo y zócalo.
  t.pieza('granito', loftG([anilloRect(-34, 34, -26, 26, 0, 4), anilloRect(-30, 30, -23, 23, 9, 4)]), {uv: 'propia', pliegue: 0.3, ao: 0.8});
  t.pieza('granito', loftG([anilloRect(-20, 20, -16, 16, 9, 4), anilloRect(-16, 16, -13, 13, 28, 4)]), {uv: 'propia', pliegue: 0.3, ao: 0.85});
  t.pieza('sombra', cajaG(20, 0.4, 5), {matriz: M(0, -26.1, 3)});
  t.pieza('granito', cilG(13, 10, 12, 24), {matriz: M(0, 0, 28), pliegue: 0.6});
  // Estatua de 62 m con la espada: manto, torso con hombros anchos, cabeza, brazo derecho alzado con la espada de 16 m y
  // brazo izquierdo con el escudo (visto de frente, el rostro mira al sur).
  const z0 = 40;
  t.pieza('acero', tornoG('mas-madre-manto', [[8.2, 0], [7.6, 3], [6, 10], [4.8, 18], [4.2, 26], [3.8, 33], [3.6, 36]], 24), {matriz: M(0, 0, z0), pliegue: 0.6, ao: 0.9});
  t.pieza('acero', tornoG('mas-madre-torso', [[3.6, 36], [4.4, 38.4], [4.8, 41], [3.9, 43.6], [2.2, 45]], 18), {matriz: M(0, 0, z0), pliegue: 0.6});
  t.pieza('acero', cajaG(10.4, 3.4, 2.4), {matriz: M(0, 0, z0 + 40.2), pliegue: 0});
  t.pieza('acero', esferaG(2.6, 14, 10), {matriz: M(0, 0, z0 + 46.4), pliegue: 0.6});
  barras(t, 'acero', [[[4.6, 0, z0 + 41], [8.2, 0, z0 + 47.5], 1.5], [[-4.6, 0, z0 + 41], [-8, -0.6, z0 + 37], 1.4]], 8);
  t.pieza('acero', cajaG(1.0, 0.4, 16), {matriz: M(8.3, 0, z0 + 46)});
  t.pieza('acero', cajaG(5, 0.9, 0.8), {matriz: M(8.3, 0, z0 + 47.2)});
  t.pieza('acero', cilG(0.8, 0.8, 1.4, 8), {matriz: M(8.3, 0, z0 + 46.2)});
  t.pieza('acero', cilG(5.4, 5.4, 0.9, 28), {matriz: M(-8.6, -1.2, z0 + 33).clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)), pliegue: 0.6});
  t.pieza('rojo', cilG(3.6, 3.6, 0.3, 24), {matriz: M(-8.6, -1.8, z0 + 33).clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Palacio de la Cultura y la Ciencia (Varsovia) ─────────────────────────────────
// 1952-1955 (Lev Rudnev, regalo de la URSS). 237 m con la aguja (Wikipedia; 187 m a la azotea), 42 plantas, 3 288 salas;
// torre central de planta cuadrada con retranqueos y pilastras esquineras en estilo realismo socialista (con cornisas de
// pináculos), alas bajas de ≈ 30 m con pórticos y esculturas, aguja de acero de 49 m. Incertidumbre: planta de cada cuerpo y
// retranqueos (≈ 56 / 46 / 38 / 30 / 22 m de lado), estimados de alzados; las esculturas y los candelabros no se modelan.
const palacioCultura = () => {
  const g = new THREE.Group();
  const t = new Taller({
    piedra: silleria('pcc-pie', '#CDBFA3', 40, 8, '#A6987E', [16, 26], 0.2, 0.9), claro: grano('pcc-claro', '#DCD0B7', 'rgba(90,80,60,A)', [8, 8], 0.7),
    sombra: std('#5B5142', 0.85), acero: acero('#CDD2D6', 0.3), reloj: std('#EDE8D8', 0.5), losa: grano('pcc-losa', '#B4AD9D'), baliza: luz('#FF2A1A', 3),
  });
  t.pieza('losa', cajaG(190, 160, 0.6), {matriz: M(0, 0, -0.6)});
  // Alas bajas (rectángulo en U con el patio abierto al sur) de 30 m con pilastras y pórtico central.
  t.pieza('piedra', cajaG(124, 34, 28), {matriz: M(0, 36, 0), ao: 0.8, rampa: 8});
  for (const s of [-1, 1]) t.pieza('piedra', cajaG(26, 96, 24), {matriz: M(s * 49, -22, 0), ao: 0.8, rampa: 8});
  t.pieza('claro', cajaG(130, 38, 1.6), {matriz: M(0, 36, 28)});
  for (let i = 0; i < 20; i++) {
    const x = -57 + i * 6;
    t.pieza('claro', cajaG(2.2, 2.2, 24), {matriz: M(x, 18.6, 2), ao: 0.9});
    for (const s of [-1, 1]) if (i % 3 === 0) t.pieza('claro', cajaG(2.2, 2.2, 21), {matriz: M(s * 62, -42 + i * 5, 2)});
  }
  // Torre central: cinco cuerpos con retranqueos y pilastras esquineras; el último con relojes.
  const cuerpos: [number, number, number][] = [[0, 56, 46], [46, 46, 40], [86, 38, 34], [120, 30, 30], [150, 22, 34]];
  cuerpos.forEach(([z0, l, h], i) => {
    const m = l / 2;
    t.pieza('piedra', cajaG(l, l, h), {matriz: M(0, 28, z0), ao: i === 0 ? 0.8 : 0.9, rampa: 10});
    t.pieza('claro', cajaG(l + 2.4, l + 2.4, 1.6), {matriz: M(0, 28, z0 + h - 1.6)});
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const px = sx * (m - 2.4);
      const py = 28 + sy * (m - 2.4);
      t.pieza('claro', cajaG(5, 5, h + 6), {matriz: M(px, py, z0), ao: 0.9});
      t.pieza('claro', tornoG(`mas-pcc-pin${i}`, [[2.6, 0], [2.2, 2], [1.0, 5], [0.04, 8]], 4), {matriz: M(px, py, z0 + h + 6, Math.PI / 4), pliegue: 0.2});
    }
    for (const s of [-1, 1]) for (let k = -2; k <= 2; k++) t.pieza('sombra', vanoG(`mas-pcc-v${i}`, 1.0, h * 0.4, h * 0.55, 0.3, 0), {matriz: M(k * (l / 6.5), 28 + s * (m + 0.05), z0 + h * 0.2), color: '#3A3126'});
  });
  // Relojes y aguja de 49 m.
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    t.pieza('reloj', cilG(3.2, 3.2, 0.4, 20), {matriz: M(Math.sin(a) * 11.1, 28 - Math.cos(a) * 11.1, 175).clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2).premultiply(new THREE.Matrix4().makeRotationZ(a))), pliegue: 0.6});
  }
  t.pieza('claro', cajaG(26, 26, 3), {matriz: M(0, 28, 184)});
  t.pieza('acero', tornoG('mas-pcc-aguja', [[6, 187], [5, 192], [3.4, 202], [2, 214], [1, 226], [0.3, 237]], 12), {matriz: M(0, 28, 0), pliegue: 0.6});
  t.pieza('baliza', esferaG(0.6, 8, 6), {matriz: M(0, 28, 237)});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Biblioteca Nacional de Bielorrusia (Minsk) ────────────────────────────────────
// 2006 (Mijaíl Vinográdov y Víktor Kramárenko). Poliedro de 72,6 m de alto y 23 plantas con forma de rombicuboctaedro (26
// caras: 18 cuadradas y 8 triangulares) sobre un zócalo bajo, de vidrio con iluminación LED en las caras; arista de ≈ 30 m
// (la altura entre dos caras cuadradas opuestas es a (1 + √2) = 72,6 m). Incertidumbre: el zócalo (≈ 120 × 90 m, 14 m) y la
// orientación (apoyado en una cara cuadrada) están estimados de fotos; las pantallas LED se reducen a un tinte.
const bibliotecaMinsk = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'minsk', cols: 8, filas: 8, modU: 3.7, modV: 3.7, cielo: '#A9C3D4', suelo: '#4A6678', montante: '#C9D3DA', gm: 0.04, brillo: 0.75}),
    losa: grano('minsk-losa', '#B8B2A3'), podio: vidrio({clave: 'minsk-pod', cols: 12, filas: 3, modU: 3.5, modV: 4.6, cielo: '#9DB3C2', suelo: '#3F5566', montante: '#C5CED5', forjado: 0.2}),
    verde: std('#5E8A5E', 0.9),
  });
  const a = 72.6 / (1 + Math.SQRT2);
  const p = 1 + Math.SQRT2;
  const pts: THREE.Vector3[] = [];
  for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) for (const s3 of [-1, 1]) {
    pts.push(new THREE.Vector3(s1 * 1, s2 * 1, s3 * p), new THREE.Vector3(s1 * 1, s2 * p, s3 * 1), new THREE.Vector3(s1 * p, s2 * 1, s3 * 1));
  }
  const geo = new ConvexGeometry(pts.map((v) => v.multiplyScalar(a / 2)));
  t.pieza('vidrio', geo, {matriz: M(0, 0, 72.6 / 2 + 14.4), uv: 'caja', ao: 0.8, rampa: 14, pliegue: 0.1});
  t.pieza('losa', cajaG(180, 140, 0.6), {matriz: M(0, 0, -0.6)});
  t.pieza('podio', cajaG(120, 90, 14.4), {ao: 0.8, rampa: 6});
  t.pieza('verde', cajaG(122, 92, 0.6), {matriz: M(0, 0, 14.4)});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Lakhta Center (San Petersburgo) ───────────────────────────────────────────────
// 2019 (Gorproject / RMJM, Philip Nikandrov). 462 m, 86 plantas (CTBUH): la torre más alta de Europa. Planta de cinco
// alas triangulares que gira ≈ 82° y se estrecha hasta una aguja de vidrio, con fachada de muro cortina en cinco bandas
// verticales con tonos azul-plata. Incertidumbre: diámetro (≈ 66 m en la base), ley de estrechamiento y altura de la aguja
// (≈ 70 m), estimados de fotos; el edificio bajo de la multifuncional no se modela.
const lakhtaCenter = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'lakhta', cols: 12, filas: 8, modU: 1.5, modV: 3.9, cielo: '#C5D8E6', suelo: '#436A86', montante: '#DDE6EC', gm: 0.05, brillo: 0.85}),
    aguja: acero('#D8DDE0', 0.28), zocalo: grano('lakhta-zoc', '#B7B2A5'), baliza: luz('#FF2A1A', 3),
  });
  const N = 150;
  const hoja: Polar = (th) => 0.5 + 0.5 * Math.pow(Math.abs(Math.cos(2.5 * th)), 0.55);
  const f = radios((th) => 33 * hoja(th), N);
  const an: Anillo[] = [];
  const Z = 22;
  const H = 392;
  for (let i = 0; i <= Z; i++) {
    const u = i / Z;
    an.push(anillo(f, 4 + (H - 4) * u, 1 - 0.76 * Math.pow(u, 1.3), (82 * Math.PI / 180) * u));
  }
  t.pieza('vidrio', loftG(an, true, true), {uv: 'propia', pliegue: 0.3, ao: 0.8, rampa: 16});
  // Aguja de vidrio: cono que sigue el giro final.
  const ag: Anillo[] = [];
  const e0 = 1 - 0.76 * Math.pow(1, 1.3);
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    ag.push(anillo(f, H + 70 * u, e0 * (1 - u * 0.96) * 1, (82 * Math.PI / 180) + u * 0.2));
  }
  t.pieza('vidrio', loftG(ag, false, true), {uv: 'propia', pliegue: 0.4, ao: 1});
  t.pieza('aguja', cilG(1.4, 0.1, 462 - 462 + 3, 8), {matriz: M(0, 0, 459)});
  t.pieza('baliza', esferaG(0.7, 8, 6), {matriz: M(0, 0, 462)});
  t.pieza('zocalo', cilG(52, 52, 5, 48), {matriz: M(0, 0, -0.1), pliegue: 0.6});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Iglesia del Salvador sobre la Sangre Derramada (San Petersburgo) ──────────────
// 1883-1907 (Alfred Parland e Ígor Malyshev), estilo ruso-bizantino de Yaroslavl y Moscú; mosaicos de 7 000 m². Cinco
// cúpulas de cebolla de esmalte multicolor (la central, de 81 m a la cruz, sobre un tambor con tienda; cuatro menores en
// las esquinas) y un campanario de tienda al oeste de 63 m (Wikipedia: 81 m). Incertidumbre: planta (≈ 60 × 40 m) y alturas
// de tiendas y tambores, estimadas de alzados; los mosaicos de las fachadas se reducen a bandas de color.
const salvadorSangre = () => {
  const g = new THREE.Group();
  const patron = (clave: string, c1: string, c2: string, c3: string) => lienzo(clave, 128, 128, (c, W, H) => {
    c.fillStyle = c1;
    c.fillRect(0, 0, W, H);
    c.strokeStyle = c2;
    c.lineWidth = 9;
    for (let i = -4; i < 8; i++) {
      c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32 + H, H); c.stroke();
      c.beginPath(); c.moveTo(i * 32, H); c.lineTo(i * 32 + H, 0); c.stroke();
    }
    c.fillStyle = c3;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) c.fillRect(i * 32 + 12, j * 32 + 12, 8, 8);
  });
  const cebolla = (clave: string, a: string, b: string, c: string) => {
    const m = new THREE.MeshStandardMaterial({color: '#FFFFFF', map: patron(clave, a, b, c), roughness: 0.3, metalness: 0.25, vertexColors: true});
    m.userData.tile = [4, 4];
    return m as THREE.Material & {userData: {tile?: P2}};
  };
  const t = new Taller({
    ladrillo: grano('spb-lad', '#B8624A', 'rgba(60,25,15,A)', [8, 6], 0.8), piedra: grano('spb-pie', '#D9CFB8'), oro: oro(), losa: grano('spb-losa', '#B9B3A3'),
    c1: cebolla('spb-c1', '#2F6DB0', '#F2C84B', '#FFFFFF'), c2: cebolla('spb-c2', '#2E8B5C', '#F2C84B', '#FFFFFF'), c3: cebolla('spb-c3', '#B8302A', '#F2E8D0', '#2E8B5C'),
    tienda: std('#3F8F9C', 0.4, 0.2), sombra: std('#4C3E32', 0.85), azulejo: std('#D9A441', 0.4),
  });
  t.pieza('losa', cajaG(100, 70, 0.5), {matriz: M(0, 0, -0.5)});
  // Cuerpo de ladrillo con frontones decorativos (kokoshniks) y ábsides al este.
  t.pieza('ladrillo', cajaG(44, 34, 18), {matriz: M(0, 0, 0), ao: 0.78, rampa: 8});
  t.pieza('piedra', cajaG(46, 36, 1.2), {matriz: M(0, 0, 18)});
  for (let i = 0; i < 9; i++) {
    t.pieza('piedra', extruirG('mas-spb-kok', arcoPts(2.4, 2.8, 4.4, 0), 0.6), {matriz: M(-18 + i * 4.5, -17.9, 19.2)});
    t.pieza('piedra', extruirG('mas-spb-kok', arcoPts(2.4, 2.8, 4.4, 0), 0.6), {matriz: M(-18 + i * 4.5, 17.9, 19.2)});
  }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) t.pieza('sombra', vanoG('mas-spb-v', 1.0, 4, 5.6, 0.3, 3), {matriz: M(-15 + i * 6, s * 17.04, 0), color: '#33271D'});
  for (const y of [-9, 0, 9]) {
    const r = y === 0 ? 7 : 5;
    t.pieza('ladrillo', cilG(r, r, 14, 18), {matriz: M(22 + r * 0.55, y, 0), pliegue: 0.5});
    t.pieza('azulejo', cupulaG(r * 1.05, false, 18), {matriz: M(22 + r * 0.55, y, 14), pliegue: 0.8});
  }
  // Tambores y tiendas: central (con cúpula azul-oro), cuatro menores y campanario.
  const tienda = (x: number, y: number, z: number, r: number, h: number, k: string, dr: number, dh: number) => {
    t.pieza('ladrillo', cilG(r, r, 5, 8), {matriz: M(x, y, z), pliegue: 0.3});
    t.pieza('tienda', tornoG(`mas-spb-t${r}`, [[r * 1.05, 0], [r * 0.85, h * 0.45], [r * 0.5, h * 0.8], [dr, h]], 8), {matriz: M(x, y, z + 5, Math.PI / 8), pliegue: 0.2});
    t.pieza('ladrillo', cilG(dr * 0.8, dr * 0.8, 1.2, 12), {matriz: M(x, y, z + 5 + h)});
    t.pieza(k, tornoG(`mas-spb-b${dr}`, bulbo(dr), 20), {matriz: M(x, y, z + 6.2 + h), pliegue: 0.8});
    t.pieza('oro', cilG(0.16, 0.05, dh, 5), {matriz: M(x, y, z + 6.2 + h + 1.55 * dr)});
  };
  tienda(0, 0, 19.2, 8.4, 18, 'c1', 3.8, 3);
  tienda(-13, -11, 19.2, 4.6, 8, 'c2', 2.4, 2.4);
  tienda(13, -11, 19.2, 4.6, 8, 'c3', 2.4, 2.4);
  tienda(13, 11, 19.2, 4.6, 8, 'c2', 2.4, 2.4);
  tienda(-13, 11, 19.2, 4.6, 8, 'c3', 2.4, 2.4);
  // Campanario al oeste.
  t.pieza('ladrillo', cajaG(10, 10, 26), {matriz: M(-27, 0, 0), ao: 0.8});
  tienda(-27, 0, 26, 5.4, 12, 'c1', 2.2, 3);
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Palacio de Invierno / Hermitage (San Petersburgo) ─────────────────────────────
// 1754-1762 (Bartolomeo Rastrelli), barroco elizabetino. Cuadrilátero de ≈ 200 × 160 m con patio interior y fachada a la plaza
// del Palacio con un arco central (la fachada sur), 3 plantas (≈ 22 m a la cornisa) pintadas en verde-turquesa con columnas
// y pilastras blancas y esculturas sobre la balaustrada; frente a él, la Columna de Alejandro (47,5 m, granito rojo). Incertidumbre:
// planta exacta y color (la fachada se repinta; hoy turquesa-verdoso pálido), simplificados; no se modelan las esculturas.
const palacioInvierno = () => {
  const g = new THREE.Group();
  const t = new Taller({
    muro: grano('inv-muro', '#8FC0AA', 'rgba(40,80,65,A)', [8, 8], 0.75), blanco: grano('inv-bla', '#F2EFE6', 'rgba(90,85,75,A)', [6, 6], 0.7), granito: grano('inv-gran', '#A5563F', 'rgba(255,255,255,A)', [5, 5], 0.45),
    sombra: std('#43524A', 0.85), techo: std('#6B7C70', 0.6), losa: grano('inv-losa', '#BDB6A4'), oro: oro(), bronce: std('#3F5B4B', 0.45, 0.6),
  });
  t.pieza('losa', cajaG(280, 240, 0.5), {matriz: M(0, 0, -0.5)});
  const L = 200;
  const D = 160;
  const e = 24;
  // Cuatro alas alrededor del patio.
  const ala = (cx: number, cy: number, w: number, d: number) => t.pieza('muro', cajaG(w, d, 21), {matriz: M(cx, cy, 0), ao: 0.78, rampa: 8});
  ala(0, -D / 2 + e / 2, L, e);
  ala(0, D / 2 - e / 2, L, e);
  ala(-L / 2 + e / 2, 0, e, D - 2 * e);
  ala(L / 2 - e / 2, 0, e, D - 2 * e);
  t.pieza('blanco', loftG([anilloRect(-L / 2 - 0.4, L / 2 + 0.4, -D / 2 - 0.4, D / 2 + 0.4, 21, 8), anilloRect(-L / 2 - 0.4, L / 2 + 0.4, -D / 2 - 0.4, D / 2 + 0.4, 22.4, 8)], false, false), {uv: 'propia'});
  // Pilastras blancas en la fachada a la plaza (y−) y en la del río (y+); columnas por pares.
  for (const s of [-1, 1]) {
    const y = s * (D / 2 + 0.6);
    for (let i = 0; i < 40; i++) {
      const x = -L / 2 + 4 + (i * (L - 8)) / 39;
      t.pieza('blanco', cajaG(1.6, 1.2, 19), {matriz: M(x, y, 1), ao: 0.95});
    }
    for (let i = 0; i < 20; i++) t.pieza('sombra', vanoG('mas-inv-v', 0.9, 4, 5.6, 0.3, 0), {matriz: M(-L / 2 + 9 + i * 10, s * (D / 2 + 0.05), 2.5), color: '#2C3A33'});
    for (let i = 0; i < 20; i++) t.pieza('sombra', vanoG('mas-inv-v', 0.9, 4, 5.6, 0.3, 0), {matriz: M(-L / 2 + 9 + i * 10, s * (D / 2 + 0.05), 12), color: '#2C3A33'});
  }
  for (const s of [-1, 1]) for (let i = 0; i < 15; i++) t.pieza('sombra', vanoG('mas-inv-v', 0.9, 4, 5.6, 0.3, 0), {matriz: M(s * (L / 2 + 0.05), -64 + i * 9, 2.5, Math.PI / 2), color: '#2C3A33'});
  // Arco de entrada central en la fachada sur (a la plaza).
  t.pieza('blanco', cajaG(36, 6, 24), {matriz: M(0, -D / 2 - 2.4, 0), ao: 0.85});
  t.pieza('sombra', vanoG('mas-inv-puerta', 5.4, 8, 12, 0.6, 0), {matriz: M(0, -D / 2 - 5.5, 0), color: '#243029'});
  // Cubierta de zinc a dos aguas (suave) sobre las alas y balaustrada con jarrones.
  for (const s of [-1, 1]) {
    t.pieza('techo', cajaG(L, e - 2, 2.2), {matriz: M(0, s * (D / 2 - e / 2), 22.4)});
    for (let i = 0; i <= 50; i++) t.pieza('blanco', cajaG(1, 1, 2.4), {matriz: M(-L / 2 + (i * L) / 50, s * (D / 2 + 0.3), 22.4)});
  }
  t.pieza('techo', cajaG(e - 2, D - 2 * e, 2.2), {matriz: M(-L / 2 + e / 2, 0, 22.4)});
  t.pieza('techo', cajaG(e - 2, D - 2 * e, 2.2), {matriz: M(L / 2 - e / 2, 0, 22.4)});
  // Columna de Alejandro (47,5 m, granito rojo) en la plaza, 100 m al sur del palacio.
  const cy = -D / 2 - 60;
  t.pieza('granito', cajaG(8, 8, 3.2), {matriz: M(0, cy, 0), ao: 0.8});
  t.pieza('granito', cilG(1.9, 1.6, 25.6, 18), {matriz: M(0, cy, 3.2), pliegue: 0.6, ao: 0.9});
  t.pieza('granito', cilG(2.9, 2.2, 3.6, 18), {matriz: M(0, cy, 28.8), pliegue: 0.6});
  t.pieza('bronce', cilG(0.9, 0.5, 4, 8), {matriz: M(0, cy, 32.4)});
  t.pieza('granito', cilG(2.2, 2.2, 8, 16), {matriz: M(0, cy, 32.4), pliegue: 0.6});
  t.pieza('bronce', cajaG(1, 1, 5), {matriz: M(0, cy, 40.4)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Parlamento de Hungría (Budapest) ──────────────────────────────────────────────
// 1885-1904 (Imre Steindl), neogótico con influencia barroca. 268 m de largo, 123 m de ancho y 96 m de alto (cúpula central de
// 16 lados, símbolo de la conquista del 896 y de los mil años); fachada del Danubio con 88 estatuas, pináculos y torres
// laterales; piedra caliza blanca, tejados grises. Incertidumbre: anchos de cuerpos, nº de pináculos y forma de la cúpula
// (planta de 16 lados con aguja de crucería), estimados de planos publicados.
const parlamentoBudapest = () => {
  const g = new THREE.Group();
  const t = new Taller({
    piedra: silleria('hun-pie', '#EDE8DA', 30, 10, '#D2CBB8', [16, 22], 0.2, 0.8), techo: std('#7E8890', 0.55), sombra: std('#4F4A40', 0.85),
    oro: oro(), losa: grano('hun-losa', '#C1BAA6'), cupula: std('#E8E3D6', 0.5), rojo: std('#B13A2B', 0.6),
  });
  t.pieza('losa', cajaG(320, 190, 0.6), {matriz: M(0, 0, -0.6)});
  // Cuerpo largo paralelo al río (x), cuerpo central transversal y alas laterales; todo de ≈ 27 m a la cornisa.
  t.pieza('piedra', cajaG(268, 50, 27), {matriz: M(0, -28, 0), ao: 0.78, rampa: 8});
  t.pieza('piedra', cajaG(46, 110, 27), {matriz: M(0, 22, 0), ao: 0.8});
  for (const s of [-1, 1]) t.pieza('piedra', cajaG(50, 78, 25), {matriz: M(s * 88, 22, 0), ao: 0.8});
  t.pieza('techo', loftG([anilloRect(-135, 135, -54, -2, 27, 4), anilloRect(-123, 123, -46, -10, 41, 4), anilloRect(-123, 123, -30, -26, 41.5, 4)], true, true), {uv: 'propia', pliegue: 0.2});
  t.pieza('techo', loftG([anilloRect(-24, 24, -34, 78, 27, 4), anilloRect(-20, 20, -28, 70, 40, 4), anilloRect(-4, 4, 5, 39, 40.5, 4)], true, true), {uv: 'propia', pliegue: 0.2});
  for (const s of [-1, 1]) t.pieza('techo', loftG([anilloRect(s * 88 - 26, s * 88 + 26, -18, 62, 25, 4), anilloRect(s * 88 - 20, s * 88 + 20, -10, 54, 35, 4), anilloRect(s * 88 - 4, s * 88 + 4, 12, 32, 35.4, 4)], true, true), {uv: 'propia', pliegue: 0.2});
  // Arquerías apuntadas de la fachada del Danubio (norte/y−) y pináculos a lo largo de la cornisa.
  for (let i = 0; i < 44; i++) {
    const x = -127 + i * 6;
    t.pieza('sombra', vanoG('mas-hun-a', 1.5, 7, 12, 0.5, 0), {matriz: M(x, -53.3, 1.6), color: '#3B352B'});
    t.pieza('sombra', vanoG('mas-hun-b', 1.3, 6, 10, 0.5, 0), {matriz: M(x, -53.3, 15), color: '#3B352B'});
    if (i % 2 === 0) {
      t.pieza('piedra', cilG(0.55, 0.45, 3.6, 6), {matriz: M(x, -53.4, 27), pliegue: 0.4});
      t.pieza('piedra', tornoG('mas-hun-pin', [[0.6, 0], [0.4, 3], [0.04, 6.5]], 6), {matriz: M(x, -53.4, 30.6), pliegue: 0.3});
    }
  }
  for (let i = 0; i < 23; i++) t.pieza('piedra', tornoG('mas-hun-pin', [[0.6, 0], [0.4, 3], [0.04, 6.5]], 6), {matriz: M(-132 + i * 12, 3.6, 39), pliegue: 0.3});
  // Contrafuertes verticales.
  for (let i = 0; i < 23; i++) t.pieza('piedra', cajaG(1.6, 1.6, 28), {matriz: M(-132 + i * 12, -53.8, 0), ao: 0.9});
  // Torres de esquina y cúpula central de 16 lados con aguja (96 m).
  for (const s of [-1, 1]) {
    t.pieza('piedra', cajaG(11, 11, 40), {matriz: M(s * 122, -50, 0), ao: 0.8});
    t.pieza('techo', tornoG('mas-hun-torre', [[7, 40], [5, 44], [3, 50], [0.3, 62]], 8), {matriz: M(s * 122, -50, 0, Math.PI / 8), pliegue: 0.3});
    t.pieza('piedra', cajaG(11, 11, 40), {matriz: M(s * 122, 20, 0), ao: 0.8});
    t.pieza('techo', tornoG('mas-hun-torre', [[7, 40], [5, 44], [3, 50], [0.3, 62]], 8), {matriz: M(s * 122, 20, 0, Math.PI / 8), pliegue: 0.3});
  }
  // Tambor de 16 lados con contrafuertes y pináculos, y cúpula de crucería con aguja (≈ 96 m).
  const f16 = radios(poligono(16, 14.5, 0), 64);
  const dom: Anillo[] = [];
  const zs = [27, 52, 54.4, 58, 66, 74, 81, 87, 91.5, 96];
  const es = [1.12, 1.12, 1.18, 1, 0.9, 0.74, 0.5, 0.28, 0.12, 0.02];
  zs.forEach((z, i) => dom.push(anillo(f16, z, es[i])));
  t.pieza('cupula', loftG(dom, true, true), {matriz: M(0, 22, 0), uv: 'propia', pliegue: 0.3, ao: 0.9, rampa: 12});
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
    t.pieza('piedra', cajaG(1.3, 1.3, 30), {matriz: M(Math.cos(a) * 17.2, 22 + Math.sin(a) * 17.2, 27), ao: 0.9});
    t.pieza('piedra', tornoG('mas-hun-pin', [[0.6, 0], [0.4, 3], [0.04, 6.5]], 6), {matriz: M(Math.cos(a) * 17.2, 22 + Math.sin(a) * 17.2, 57), pliegue: 0.3});
    t.pieza('sombra', vanoG('mas-hun-d', 1.0, 6, 9, 0.3, 0), {matriz: M(Math.cos(a + Math.PI / 16) * 14.2, 22 + Math.sin(a + Math.PI / 16) * 14.2, 36, a + Math.PI / 16 + Math.PI / 2), color: '#3B352B'});
  }
  t.pieza('oro', cilG(0.25, 0.04, 6, 6), {matriz: M(0, 22, 96)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Noria gigante del Prater, Wiener Riesenrad (Viena) ────────────────────────────
// 1897 (Walter Basset). 64,75 m de altura, 61 m de diámetro de rueda (Wikipedia), cabinas originales 30 (hoy 15, rojas)
// colgadas del aro, un eje de ≈ 8 m sobre el suelo apoyado en dos pórticos en A; acero, pintado de rojo y blanco crema.
// Incertidumbre: separación entre las dos ruedas (≈ 3 m) y forma de los pórticos, estimadas de fotos; los puestos de la
// feria no se modelan.
const riesenrad = () => {
  const g = new THREE.Group();
  const t = new Taller({
    acero: std('#D8D3C4', 0.5, 0.4), rojo: std('#A82E25', 0.5), losa: grano('rr-losa', '#B8B1A0'), cabina: std('#B63A2A', 0.5, 0.2), pilar: acero('#CFCBC0', 0.45),
  });
  t.pieza('losa', cajaG(100, 70, 0.4), {matriz: M(0, 0, -0.4)});
  const R = 30.5;
  const zc = 33.75; // eje de la rueda
  const aro = (y: number) => {
    const pts: [V3, V3, number][] = [];
    const n = 60;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      pts.push([[Math.cos(a0) * R, y, zc + Math.sin(a0) * R], [Math.cos(a1) * R, y, zc + Math.sin(a1) * R], 0.38]);
    }
    return pts;
  };
  const rueda = (y: number) => {
    barras(t, 'acero', aro(y), 6);
    barras(t, 'acero', aro(y).map(([a, b, r]) => [[a[0] * 0.93, a[1], zc + (a[2] - zc) * 0.93], [b[0] * 0.93, b[1], zc + (b[2] - zc) * 0.93], r * 0.8] as [V3, V3, number]), 5);
    // Radios (cada 24°) y rayos de refuerzo.
    const rad: [V3, V3, number][] = [];
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      rad.push([[0, y, zc], [Math.cos(a) * R, y, zc + Math.sin(a) * R], 0.1]);
      const a2 = a + 0.2;
      rad.push([[Math.cos(a) * R * 0.45, y, zc + Math.sin(a) * R * 0.45], [Math.cos(a2) * R, y, zc + Math.sin(a2) * R], 0.07]);
    }
    barras(t, 'pilar', rad, 4);
  };
  rueda(-1.5);
  rueda(1.5);
  // Travesaños entre las dos ruedas y cabinas rojas.
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    barras(t, 'acero', [[[Math.cos(a) * R, -1.5, zc + Math.sin(a) * R], [Math.cos(a) * R, 1.5, zc + Math.sin(a) * R], 0.28]], 5);
  }
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2;
    t.pieza('cabina', cajaG(5.4, 2.8, 3.4), {matriz: M(Math.cos(a) * (R + 0.2), 0, zc + Math.sin(a) * (R + 0.2) - 3.4)});
    t.pieza('rojo', cajaG(5.7, 3.0, 0.4), {matriz: M(Math.cos(a) * (R + 0.2), 0, zc + Math.sin(a) * (R + 0.2))});
  }
  // Buje y pórticos en A.
  t.pieza('pilar', cilG(1.6, 1.6, 6, 16), {matriz: M(0, -3, zc).clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)), pliegue: 0.6});
  for (const y of [-2.4, 2.4]) {
    const patas: [V3, V3, number][] = [[[-9, y * 2.2, 0], [0, y, zc], 0.7], [[9, y * 2.2, 0], [0, y, zc], 0.7], [[-5, y * 2.1, 0.01], [-0.6, y, zc * 0.55], 0.25],
      [[5, y * 2.1, 0.01], [0.6, y, zc * 0.55], 0.25]];
    barras(t, 'pilar', patas, 6);
  }
  barras(t, 'pilar', [[[-9, -5.3, 0.4], [-9, 5.3, 0.4], 0.5], [[9, -5.3, 0.4], [9, 5.3, 0.4], 0.5]], 6);
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Catedral de San Esteban (Viena) ───────────────────────────────────────────────
// Gótica (s. XII-XVI; la torre sur se acabó en 1433). Torre sur de 136,4 m (Wikipedia; 136 m), torre norte inacabada de 68 m
// con cúpula renacentista, dos torres romanas de los «Paganos» en el oeste (65 m) y la cubierta de tejas vidriadas de 111 m de
// largo con el zigzag de colores (amarillo, verde, negro, blanco); nave de ≈ 107 m de largo y 34 m de ancho. Incertidumbre:
// ancho de la torre sur (≈ 20 m en la base), nº de pisos de la aguja y diseño del zigzag, estimados de fotos.
const catedralVienaSanEsteban = () => {
  const g = new THREE.Group();
  const zigzag = lienzo('mas-viena-teja', 256, 256, (c, W, H) => {
    c.fillStyle = '#3A3836';
    c.fillRect(0, 0, W, H);
    const col = ['#E1B72A', '#3E8E5A', '#F0EFE9', '#C23A2B'];
    for (let j = 0; j < 8; j++) {
      c.fillStyle = col[j % 4];
      c.beginPath();
      c.moveTo(0, j * 32 + 16);
      for (let i = 0; i <= 8; i++) c.lineTo(i * 32, j * 32 + (i % 2 ? 4 : 28));
      c.lineTo(W, j * 32 + 32);
      c.lineTo(0, j * 32 + 32);
      c.fill();
    }
  });
  const t = new Taller({
    piedra: grano('stef-pie', '#C9C0AC', 'rgba(60,55,45,A)', [8, 8], 0.9), oscura: grano('stef-osc', '#9B9382', 'rgba(40,35,30,A)', [8, 8], 0.9),
    teja: (() => {
      const m = new THREE.MeshStandardMaterial({color: '#FFFFFF', map: zigzag, roughness: 0.45, vertexColors: true});
      m.userData.tile = [12, 12];
      return m as THREE.Material & {userData: {tile?: P2}};
    })(), cobre: std('#5F8C79', 0.5, 0.3), sombra: std('#3F392F', 0.85), losa: grano('stef-losa', '#B7AF9C'), oro: oro(),
  });
  t.pieza('losa', cajaG(150, 90, 0.5), {matriz: M(0, 0, -0.5)});
  // Nave (eje este-oeste en x): cuerpo de 107 × 34 m, cubierta a dos aguas de 38 m al caballete, ábside al este.
  t.pieza('piedra', cajaG(88, 34, 24), {matriz: M(10, 0, 0), ao: 0.78, rampa: 10});
  t.pieza('teja', extruirG('mas-stef-cub', [[-17, 0], [17, 0], [0, 26]], 100, 0), {matriz: M(10, 0, 24, Math.PI / 2), uv: 'caja'});
  for (const s of [-1, 1]) for (let i = 0; i < 18; i++) {
    t.pieza('piedra', cajaG(1.4, 3.4, 22), {matriz: M(-30 + i * 4.8, s * 18.6, 0)});
    t.pieza('sombra', vanoG('mas-stef-v', 1.0, 6, 11, 0.4, 3), {matriz: M(-27.6 + i * 4.8, s * 17.05, 0), color: '#2F2A22'});
  }
  t.pieza('piedra', cilG(15, 15, 22, 12), {matriz: M(62, 0, 0), pliegue: 0.3});
  t.pieza('teja', cupulaG(15.4, false, 12), {matriz: M(62, 0, 22), pliegue: 0.3});
  // Fachada oeste: dos torres romanas de 65 m y portal gótico.
  const wx = -42;
  for (const s of [-1, 1]) {
    t.pieza('oscura', cajaG(9, 9, 36), {matriz: M(wx, s * 10, 0), ao: 0.8});
    t.pieza('oscura', tornoG('mas-stef-pag', [[5, 36], [4.2, 44], [3, 54], [0.3, 65]], 8), {matriz: M(wx, s * 10, 0, Math.PI / 8), pliegue: 0.3});
  }
  t.pieza('piedra', cajaG(14, 11, 28), {matriz: M(wx - 3, 0, 0), ao: 0.85});
  t.pieza('sombra', vanoG('mas-stef-p', 3.4, 9, 17, 0.5, 0), {matriz: M(wx - 8.6, 0, 0, Math.PI / 2), color: '#2F2A22'});
  // Torre sur: sección cuadrada hasta ≈ 72 m, octógono hasta ≈ 105 m y aguja calada hasta 136,4 m.
  const sx = -20;
  const sy = -23;
  const lado = (z: number) => 10 - 3.6 * (z / 72);
  const an: Anillo[] = [];
  for (let k = 0; k <= 8; k++) {
    const z = 72 * (k / 8);
    an.push(anilloRect(-lado(z), lado(z), -lado(z), lado(z), z, 4));
  }
  t.pieza('oscura', loftG(an), {matriz: M(sx, sy, 0), uv: 'propia', pliegue: 0.3, ao: 0.78, rampa: 20});
  for (const z of [22, 44]) {
    t.pieza('piedra', cajaG(2 * lado(z) + 1.2, 2 * lado(z) + 1.2, 1.0), {matriz: M(sx, sy, z)});
    for (let k = 0; k < 4; k++) t.pieza('sombra', vanoG('mas-stef-s', 1.3, 4, 7, 0.4, 0), {matriz: M(sx + Math.sin(k * Math.PI / 2) * (lado(z) + 0.05), sy - Math.cos(k * Math.PI / 2) * (lado(z) + 0.05), z + 3, k * Math.PI / 2), color: '#2F2A22'});
  }
  const N = 48;
  const oct = radios(poligono(8, 5.3 / Math.cos(Math.PI / 8), Math.PI / 8), N);
  t.pieza('oscura', loftG([anillo(oct, 72), anillo(oct, 84, 0.86)], false, false), {matriz: M(sx, sy, 0), uv: 'propia', pliegue: 0.3});
  t.pieza('oscura', loftG([anillo(oct, 84, 0.86), anillo(oct, 106, 0.62)], false, true), {matriz: M(sx, sy, 0), uv: 'propia', pliegue: 0.3});
  t.pieza('oscura', tornoG('mas-stef-aguja', [[3.3, 106], [2.6, 112], [1.9, 120], [1.2, 128], [0.6, 134], [0.05, 136.4]], 8), {matriz: M(sx, sy, 0, Math.PI / 8), pliegue: 0.3});
  for (const z of [112, 120, 128]) t.pieza('piedra', cilG(2.9 - (z - 106) / 12, 2.9 - (z - 106) / 12, 0.5, 8), {matriz: M(sx, sy, z - 0.2), pliegue: 0.3});
  t.pieza('oro', cilG(0.12, 0.04, 3, 5), {matriz: M(sx, sy, 135.2)});
  // Torre norte inacabada (68 m) con cúpula renacentista.
  const nx = -20;
  const ny = 23;
  t.pieza('oscura', cajaG(2 * 9.2, 2 * 9.2, 52), {matriz: M(nx, ny, 0), ao: 0.78, rampa: 16});
  t.pieza('piedra', cajaG(2 * 10, 2 * 10, 1), {matriz: M(nx, ny, 52)});
  t.pieza('cobre', tornoG('mas-stef-nort', [[8, 53], [8.4, 58], [6.4, 63], [3.4, 66], [1.6, 68], [1.2, 71]], 12), {matriz: M(nx, ny, 0), pliegue: 0.6});
  t.pieza('oro', cilG(0.16, 0.05, 3, 5), {matriz: M(nx, ny, 71)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Templo de San Sava (Belgrado) ─────────────────────────────────────────────────
// Desde 1935 (Bogdan Nestorović, Aleksandar Deroko), sin terminar el interior; neobizantino de cruz griega, mármol blanco y
// granito. Una de las mayores iglesias ortodoxas: ≈ 82 m a la cruz (Wikipedia: cúpula de Ø 32 m, 70 m al arranque de la
// cruz y cruz dorada de 12 m), cuatro cúpulas menores y dos campanarios occidentales. Incertidumbre: planta (≈ 91 × 81 m
// medida en brazos), tamaño de las cúpulas menores y campanarios, estimados de alzados.
const temploSanSava = () => {
  const g = new THREE.Group();
  const t = new Taller({
    marmol: silleria('sava-mar', '#F1EEE6', 24, 7, '#DCD6C8', [14, 18], 0.15, 0.6), cupula: grano('sava-cup', '#EDEAE0', 'rgba(90,85,75,A)', [8, 8], 0.4, 4), oro: oro(),
    plomo: std('#8E9397', 0.5, 0.3), sombra: std('#5A5346', 0.85), losa: grano('sava-losa', '#C5BFAE'), banda: std('#B8B2A2', 0.7),
  });
  t.pieza('losa', cajaG(150, 150, 0.5), {matriz: M(0, 0, -0.5)});
  // Planta en cruz griega: núcleo cuadrado y cuatro brazos con frontón y ábsides.
  t.pieza('marmol', cajaG(46, 46, 30), {ao: 0.78, rampa: 10});
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const m = M(0, 0, 0, a);
    const brazo = m.clone().multiply(M(0, 38, 0));
    t.pieza('marmol', cajaG(32, 30, 22), {matriz: brazo, ao: 0.8, rampa: 8});
    t.pieza('marmol', extruirG('mas-sava-fr', [[-16, 0], [16, 0], [0, 7]], 30.6, 0), {matriz: brazo.clone().multiply(M(0, 0, 22)), uv: 'caja'});
    t.pieza('sombra', vanoG('mas-sava-r', 2.4, 6, 9, 0.5, 2), {matriz: brazo.clone().multiply(M(0, -15.3, 3)), color: '#3A342A'});
    if (k !== 3) t.pieza('marmol', cilG(10, 10, 16, 20), {matriz: m.clone().multiply(M(0, 52, 0)), pliegue: 0.5});
  }
  t.pieza('marmol', cajaG(48, 48, 1.4), {matriz: M(0, 0, 30)});
  // Cúpula mayor (Ø 32 m, de 33 a 70 m) sobre tambor con ventanas y pechinas; cruz dorada de 12 m.
  t.pieza('marmol', cilG(16.4, 16.4, 16, 40), {matriz: M(0, 0, 31.4), pliegue: 0.6});
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    t.pieza('sombra', vanoG('mas-sava-d', 0.9, 3.4, 5, 0.4, 0), {matriz: M(Math.cos(a) * 16.45, Math.sin(a) * 16.45, 35, a - Math.PI / 2), color: '#3A342A'});
  }
  t.pieza('plomo', tornoG('mas-sava-domo', [[16.4, 0], [16, 3], [13.8, 9], [9.8, 15.2], [5, 19.4], [1.4, 21.2], [0.4, 21.6]], 56), {matriz: M(0, 0, 47.4), pliegue: 0.8, ao: 0.95});
  t.pieza('oro', cilG(0.45, 0.35, 5, 8), {matriz: M(0, 0, 68.8)});
  t.pieza('oro', cajaG(0.7, 0.7, 12), {matriz: M(0, 0, 70)});
  t.pieza('oro', cajaG(5, 0.6, 0.7), {matriz: M(0, 0, 77.2)});
  // Cuatro cúpulas menores en las esquinas y dos campanarios al oeste (y −).
  for (const [x, y] of [[-15, -15], [15, -15], [-15, 15], [15, 15]]) {
    t.pieza('marmol', cilG(5.6, 5.6, 6, 20), {matriz: M(x, y, 31.4), pliegue: 0.6});
    t.pieza('plomo', tornoG('mas-sava-d2', [[5.6, 0], [5.2, 2], [3.6, 5], [1.4, 7], [0.2, 7.6]], 24), {matriz: M(x, y, 37.4), pliegue: 0.8});
    t.pieza('oro', cajaG(0.3, 0.3, 3), {matriz: M(x, y, 44.8)});
  }
  for (const s of [-1, 1]) {
    t.pieza('marmol', cajaG(9, 9, 34), {matriz: M(s * 12, -58, 0), ao: 0.85});
    t.pieza('plomo', tornoG('mas-sava-camp', [[5.6, 34], [4.6, 36], [2.2, 40], [0.3, 42.4]], 12), {matriz: M(s * 12, -58, 0), pliegue: 0.6});
    t.pieza('oro', cajaG(0.3, 0.3, 3), {matriz: M(s * 12, -58, 42)});
  }
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Palacio del Parlamento (Bucarest) ─────────────────────────────────────────────
// 1984-1997 (Anca Petrescu, Nicolae Ceaușescu). 84 m de alto sobre el suelo (Wikipedia; más 92 m bajo tierra), unos 270 × 245
// m en planta y ≈ 365 000 m²: el edificio administrativo civil más pesado y el segundo mayor del mundo (tras el Pentágono).
// Cuerpo escalonado de mármol y otros revestimientos con pórtico central de columnas y una cúpula de remate. Incertidumbre:
// huella (≈ 270 × 245 m), retranqueos y proporciones del pórtico y la cúpula, estimados de planos y fotos.
const palacioParlamentoBucarest = () => {
  const g = new THREE.Group();
  const t = new Taller({
    marmol: silleria('buc-mar', '#E6DFD0', 20, 10, '#C9C1AE', [18, 20], 0.15, 0.7), claro: grano('buc-claro', '#EEE8DA', 'rgba(90,85,75,A)', [8, 8], 0.55),
    sombra: std('#575043', 0.85), cobre: std('#7E8B83', 0.5, 0.3), losa: grano('buc-losa', '#B9B3A2'), oro: oro(),
  });
  t.pieza('losa', cajaG(330, 310, 0.5), {matriz: M(0, 0, -0.5)});
  // Base escalonada: cuerpo de 270 × 240 (≈ 26 m), terrazas de 220 × 190 (≈ 20 m) y bloque central de 130 × 120.
  t.pieza('marmol', cajaG(270, 240, 26), {ao: 0.78, rampa: 10});
  t.pieza('claro', cajaG(274, 244, 2), {matriz: M(0, 0, 26)});
  t.pieza('marmol', cajaG(214, 190, 22), {matriz: M(0, 4, 28), ao: 0.85});
  t.pieza('claro', cajaG(218, 194, 1.8), {matriz: M(0, 4, 50)});
  t.pieza('marmol', cajaG(150, 130, 16), {matriz: M(0, 6, 51.8), ao: 0.9});
  t.pieza('claro', cajaG(154, 134, 1.6), {matriz: M(0, 6, 67.8)});
  // Fachada frontal (y−): pórtico de columnas gigantes y balcón central.
  hilera(t, 'claro', -80, -121.6, 80, -121.6, 21, 0, 25, 2.1);
  hilera(t, 'claro', -50, -108.5, 50, -108.5, 15, 28, 21, 1.5);
  for (let i = 0; i < 28; i++) for (const s of [-1, 1]) t.pieza('sombra', vanoG('mas-buc-v', 1.3, 6, 8.6, 0.4, 0), {matriz: M(-124 + i * 9.2, s * 120.1, 5), color: '#34302A'});
  for (let i = 0; i < 26; i++) t.pieza('sombra', vanoG('mas-buc-v', 1.3, 6, 8.6, 0.4, 0), {matriz: M(-125 + i * 10, -98.7, 32), color: '#34302A'});
  // Rotonda central y cúpula plana con linterna (84 m).
  t.pieza('marmol', cilG(26, 26, 8, 40), {matriz: M(0, 8, 69.4), pliegue: 0.6, ao: 0.9});
  t.pieza('cobre', tornoG('mas-buc-cup', [[27, 77.4], [26, 79], [20, 82], [12, 83.8], [6, 84.4], [0.1, 84.4]], 40), {matriz: M(0, 8, 0), pliegue: 0.8});
  // Esquineras: cuatro torres bajas en las esquinas del cuerpo bajo.
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    t.pieza('marmol', cajaG(34, 34, 40), {matriz: M(sx * 118, sy * 103, 0), ao: 0.8});
    t.pieza('claro', cajaG(36, 36, 1.8), {matriz: M(sx * 118, sy * 103, 40)});
  }
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── The Spire / Monumento de la Luz (Dublín) ──────────────────────────────────────
// 2003 (Ian Ritchie Architects). Aguja de acero inoxidable de 120 m (Wikipedia; 121,2 m medidos), de 3 m de diámetro en la
// base y 15 cm en la punta, con acabado granallado y una zona de la punta perforada que se ilumina de noche. Incertidumbre:
// la plaza se reduce a una losa y a un círculo de granito en la base.
const spireDublin = () => {
  const g = new THREE.Group();
  const t = new Taller({
    acero: acero('#C9CED3', 0.38), losa: grano('spire-losa', '#B7B2A5'), granito: grano('spire-gran', '#8F8D88'), luz: luz('#FFD79A', 1.2),
  });
  t.pieza('losa', cajaG(40, 40, 0.4), {matriz: M(0, 0, -0.4)});
  t.pieza('granito', cilG(6, 6, 0.3, 40), {matriz: M(0, 0, 0)});
  t.pieza('acero', cilG(1.5, 0.075, 120, 16), {matriz: M(0, 0, 0.3), pliegue: 0.6, ao: 0.95, rampa: 30});
  t.pieza('luz', cilG(0.2, 0.075, 12, 10), {matriz: M(0, 0, 108.3)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Jet d'Eau (Ginebra) ───────────────────────────────────────────────────────────
// 1891 (rediseñado en 1951). Chorro de 140 m (Wikipedia) a 200 km/h con 500 l/s, lanzado desde la punta de la Jetée des
// Eaux-Vives (≈ 150 m de escollera, con una baliza de luz roja) por dos bombas de 1 MW; ≈ 7 t de agua en el aire. Incertidumbre:
// la forma del penacho (aquí, un tronco que se ensancha y una nube de gotas en lo alto) y la longitud de la escollera, estimadas
// de fotos; el agua del lago se reduce a una losa.
const jetEau = () => {
  const g = new THREE.Group();
  const t = new Taller({
    lago: agua(), piedra: grano('jet-pie', '#BDB6A6'), blanco: std('#F4F6F8', 0.3), chorro: std('#F2F6FA', 0.4), roja: luz('#FF2A1A', 2.4), faro: std('#EDEAE0', 0.5),
  });
  t.pieza('lago', cajaG(200, 90, 0.4), {matriz: M(-40, 0, -0.5)});
  const mat = t.mats.chorro as THREE.MeshStandardMaterial;
  mat.transparent = true;
  mat.opacity = 0.62;
  mat.depthWrite = false;
  mat.side = THREE.DoubleSide;
  t.pieza('piedra', cajaG(150, 7, 2), {matriz: M(-75, 0, -0.2), ao: 0.8});
  t.pieza('piedra', cajaG(12, 12, 2), {matriz: M(0, 0, -0.2), ao: 0.8});
  t.pieza('faro', cilG(1.4, 1, 8, 12), {matriz: M(-62, 0, 1.8), pliegue: 0.6});
  t.pieza('roja', cilG(1.1, 1.1, 1.2, 12), {matriz: M(-62, 0, 9.8)});
  // Chorro: fuste que se ensancha hacia arriba y penacho de gotas (flecha de 140 m, ancho ≈ 3 m medio).
  t.pieza('chorro', tornoG('mas-jet-fuste', [[1.1, 0.5], [1.0, 20], [1.2, 60], [1.8, 100], [3.2, 124], [5.6, 134], [3.2, 140]], 12), {matriz: M(0, 0, 0), pliegue: 0.6, ao: 1});
  t.pieza('chorro', tornoG('mas-jet-nube', [[0.4, 112], [6, 122], [11, 131], [8.8, 138], [1.6, 141]], 14), {matriz: M(0, 0, 0), pliegue: 0.6, ao: 1});
  t.pieza('blanco', tornoG('mas-jet-espuma', [[0.2, 0.2], [5, 0.6], [4.4, 2.2], [1.4, 4.4], [0.9, 5]], 14), {matriz: M(0, 0, 0)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Torre de Belém (Lisboa) ───────────────────────────────────────────────────────
// 1514-1520 (Francisco de Arruda), manuelino, de piedra caliza de Lioz. Torre de 30 m de alto sobre un baluarte poligonal en el
// Tajo (35 m en total según Wikipedia), cuatro plantas, balcones de logia y garitas cilíndricas con cúpula en las esquinas y
// escudos de la Cruz de la Orden de Cristo; terraza del baluarte con 16 troneras. Incertidumbre: planta de la torre (≈ 12 × 11 m) y del
// baluarte (≈ 30 × 25 m), alturas de pisos y forma de las garitas, estimadas de planos y fotos.
const torreBelem = () => {
  const g = new THREE.Group();
  const t = new Taller({
    piedra: silleria('bel-pie', '#E3D8BF', 14, 5, '#C7BA9A', [10, 5], 0.35, 1.4), claro: grano('bel-clr', '#EDE3CA', 'rgba(100,85,60,A)', [6, 6], 0.7), agua: agua(),
    sombra: std('#4C4233', 0.85), oro: oro(), cruz: std('#B53A30', 0.5), losa: grano('bel-losa', '#C7BCA2'),
  });
  t.pieza('agua', cajaG(70, 60, 0.3), {matriz: M(0, 0, -1)});
  // Baluarte poligonal: planta pentagonal en proa, terraza con almenas y troneras.
  const P: P2[] = [[-14, -8], [14, -8], [14, 6], [6, 14], [-6, 14], [-14, 6]];
  const forma = new THREE.Shape(P.map(([x, y]) => new THREE.Vector2(x, y)));
  t.pieza('piedra', new THREE.ExtrudeGeometry(forma, {depth: 7, bevelEnabled: false}), {matriz: M(0, 0, -0.5), uv: 'caja', ao: 0.8, rampa: 5});
  t.pieza('claro', cajaG(29, 23.5, 0.6), {matriz: M(0, 2.8, 6.5)});
  for (let i = 0; i < 28; i++) {
    const u = i / 28;
    const x = -14 + 28 * u;
    t.pieza('claro', cajaG(1, 0.8, 1.1), {matriz: M(x, -7.7, 7.1)});
    if (i % 2 === 0) t.pieza('sombra', cajaG(0.8, 0.4, 0.9), {matriz: M(x, 13.7 - Math.abs(Math.abs(x) - 6) * 0.2, 6.6), ao: 1});
  }
  // Torre: cuatro cuerpos con retranqueos y balcones de logia (arcos), 30 m de alto.
  const cuerpos: [number, number, number, number][] = [[0, 12, 11, 9], [9, 11, 10, 7], [16, 10, 9.4, 7], [23, 9, 8.6, 6]];
  const z0 = 7.1;
  cuerpos.forEach(([dz, w, d, h], i) => {
    t.pieza('piedra', cajaG(w, d, h), {matriz: M(0, 2, z0 + dz), ao: 0.85});
    t.pieza('claro', cajaG(w + 0.8, d + 0.8, 0.5), {matriz: M(0, 2, z0 + dz + h - 0.4)});
    for (const s of [-1, 1]) {
      for (const x of [-w / 4, w / 4]) t.pieza('sombra', vanoG('mas-bel-a', 1.1, 2.2, 3.4, 0.4, 0), {matriz: M(x, 2 + s * (d / 2 + 0.05), z0 + dz + 1.6), color: '#35291D'});
    }
    t.pieza('cruz', cajaG(1.4, 0.2, 1.4), {matriz: M(0, 2 - d / 2 - 0.15, z0 + dz + h * 0.62)});
  });
  // Garitas cilíndricas con cúpula en las esquinas del baluarte y de la terraza.
  const garita = (x: number, y: number, z: number, r: number) => {
    t.pieza('claro', cilG(r, r * 1.1, 3.6, 12), {matriz: M(x, y, z), pliegue: 0.6, ao: 0.9});
    t.pieza('claro', tornoG('mas-bel-g', [[r * 1.15, 0], [r * 1.1, 0.5], [r * 0.7, 1.6], [r * 0.18, 2.4], [0.04, 2.8]], 12), {matriz: M(x, y, z + 3.6), pliegue: 0.6});
    t.pieza('oro', cilG(0.08, 0.03, 1, 4), {matriz: M(x, y, z + 6.2)});
  };
  for (const [x, y] of [[-13, -7], [13, -7], [13, 5.5], [-13, 5.5], [0, 13.4]]) garita(x, y, 6.6, 1.3);
  for (const [x, y] of [[-5.2, -2.8], [5.2, -2.8], [5.2, 6.8], [-5.2, 6.8]]) garita(x, y, z0 + 8.4, 1.0);
  t.pieza('claro', tornoG('mas-bel-top', [[4.6, 29.4], [4.4, 30.6], [3, 32.2], [1.2, 33.6], [0.04, 34.6]], 8), {matriz: M(0, 2, z0), pliegue: 0.6});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Cristo Rei (Almada, Lisboa) ───────────────────────────────────────────────────
// 1959 (Francisco Franco de Sousa; ingeniero António Lino), inspirado en el Cristo Redentor de Río. 110 m en total (Wikipedia):
// estatua de 28 m con los brazos abiertos sobre un pedestal-torre de ≈ 82 m con un cuerpo de arcos y una cruz-portada en la
// parte baja; en la orilla sur del Tajo, frente a Lisboa. Incertidumbre: proporciones del pedestal (≈ 20 × 20 m) y de la
// figura, simplificadas; no se modela el santuario ni la plaza.
const cristoRei = () => {
  const g = new THREE.Group();
  const t = new Taller({
    hormigon: grano('rei-horm', '#DDD7C8', 'rgba(80,75,65,A)', [8, 8], 0.75), estatua: grano('rei-est', '#E2DCCD', 'rgba(80,75,65,A)', [6, 6], 0.6), sombra: std('#4B4439', 0.85),
    losa: grano('rei-losa', '#C2BAA5'), ladera: grano('rei-lad', '#A39A83'),
  });
  t.pieza('ladera', loftG([anilloRect(-40, 40, -40, 40, -8, 4), anilloRect(-30, 30, -30, 30, 0, 4)]), {uv: 'propia', pliegue: 0.3});
  t.pieza('losa', cajaG(60, 60, 0.6), {matriz: M(0, 0, 0)});
  // Pedestal: zócalo con portal de arco, cuerpo prismático y cornisa; el arco da a la fachada principal (sur).
  t.pieza('hormigon', loftG([anilloRect(-12, 12, -12, 12, 0.6, 4), anilloRect(-10, 10, -10, 10, 20, 4)]), {uv: 'propia', pliegue: 0.3, ao: 0.78, rampa: 6});
  t.pieza('sombra', vanoG('mas-rei-p', 3.6, 8, 11, 0.6, 0), {matriz: M(0, -11, 0.8), color: '#2E271D'});
  t.pieza('hormigon', loftG([anilloRect(-10, 10, -10, 10, 20, 4), anilloRect(-8.4, 8.4, -8.4, 8.4, 56, 4)]), {uv: 'propia', pliegue: 0.3, ao: 0.85, rampa: 14});
  t.pieza('hormigon', loftG([anilloRect(-8.4, 8.4, -8.4, 8.4, 56, 4), anilloRect(-7.4, 7.4, -7.4, 7.4, 82, 4)]), {uv: 'propia', pliegue: 0.3, ao: 0.9});
  for (const z of [20, 38, 56]) t.pieza('hormigon', cajaG(2 * (10 - (z - 20) * 0.04) + 1.4, 2 * (10 - (z - 20) * 0.04) + 1.4, 1.2), {matriz: M(0, 0, z)});
  t.pieza('hormigon', cajaG(18, 18, 1.6), {matriz: M(0, 0, 82)});
  // Estatua de 28 m: manto, torso con los brazos alzados y cabeza.
  const z0 = 83.6;
  t.pieza('estatua', tornoG('mas-rei-manto', [[4.2, 0], [4.0, 4], [3.2, 10], [2.8, 16], [2.9, 20]], 20), {matriz: M(0, 0, z0), pliegue: 0.6});
  t.pieza('estatua', tornoG('mas-rei-torso', [[2.9, 20], [3.2, 21.4], [2.6, 23.6], [1.6, 24.6]], 16), {matriz: M(0, 0, z0), pliegue: 0.6});
  t.pieza('estatua', esferaG(1.5, 14, 10), {matriz: M(0, 0, z0 + 25.7), pliegue: 0.6});
  t.pieza('estatua', cajaG(26, 1.6, 1.8), {matriz: M(0, 0, z0 + 21.4)});
  t.pieza('estatua', cajaG(26.4, 1.2, 1.2), {matriz: M(0, 0, z0 + 22.4)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Ayuntamiento de Estocolmo (Estocolmo) ─────────────────────────────────────────
// 1911-1923 (Ragnar Östberg), romanticismo nacional; ladrillo rojo (8 millones de piezas) en el borde del lago Mälaren. Torre de
// 106 m (Wikipedia) con linterna de cobre y las «Tres Coronas» doradas en lo alto, un patio abierto al agua, la Sala Azul
// y la Sala Dorada. Incertidumbre: planta del cuerpo principal (≈ 120 × 70 m), altura de las alas (≈ 24 m) y de la linterna, estimadas
// de alzados; la fuente y el parque de la ribera no se modelan.
const ayuntamientoEstocolmo = () => {
  const g = new THREE.Group();
  const t = new Taller({
    ladrillo: grano('sto-lad', '#8E3F2E', 'rgba(40,15,10,A)', [8, 6], 0.85), cobre: std('#5E8E7D', 0.5, 0.3), oro: oro(), sombra: std('#2F2823', 0.85),
    piedra: grano('sto-pie', '#B6A68C'), agua: agua(), losa: grano('sto-losa', '#B8AF9B'), claro: std('#D9C7A6', 0.7),
  });
  t.pieza('agua', cajaG(170, 100, 0.2), {matriz: M(0, 0, -1)});
  t.pieza('losa', cajaG(150, 80, 1), {matriz: M(0, 4, -1)});
  // Cuerpo en U abierto al agua (y −), alas de ≈ 24 m con cubierta de teja roja y lucernas.
  t.pieza('ladrillo', cajaG(110, 22, 24), {matriz: M(0, 28, 0), ao: 0.8, rampa: 6});
  for (const s of [-1, 1]) t.pieza('ladrillo', cajaG(22, 58, 22), {matriz: M(s * 44, 0, 0), ao: 0.8, rampa: 6});
  t.pieza('claro', cajaG(66, 42, 18), {matriz: M(0, 4, 0), ao: 0.85});
  for (let i = 0; i < 18; i++) {
    t.pieza('sombra', vanoG('mas-sto-v', 1.1, 5, 7, 0.3, 3), {matriz: M(-48 + i * 5.6, 17.04, 0), color: '#1F1A16'});
    t.pieza('sombra', vanoG('mas-sto-v', 1.1, 5, 7, 0.3, 3), {matriz: M(-48 + i * 5.6, 39.04, 0), color: '#1F1A16'});
  }
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) t.pieza('sombra', vanoG('mas-sto-v', 1.1, 5, 7, 0.3, 3), {matriz: M(s * 55.04, -20 + i * 6, 0, Math.PI / 2), color: '#1F1A16'});
  t.pieza('cobre', extruirG('mas-sto-cub', [[-55, 0], [55, 0], [48, 9], [-48, 9]], 24, 0), {matriz: M(0, 28, 24, Math.PI / 2), uv: 'caja'});
  for (const s of [-1, 1]) t.pieza('cobre', extruirG('mas-sto-cub2', [[-29, 0], [29, 0], [24, 8], [-24, 8]], 24, 0), {matriz: M(s * 44, 0, 22), uv: 'caja'});
  // Torre de 106 m al este (x +): fuste de ladrillo, loggia, linterna de cobre y Tres Coronas.
  const tx = 46;
  const ty = 30;
  const lado = 8;
  t.pieza('ladrillo', cajaG(2 * lado, 2 * lado, 70), {matriz: M(tx, ty, 0), ao: 0.78, rampa: 16});
  for (let k = 0; k < 4; k++) {
    const a = k * (Math.PI / 2);
    t.pieza('sombra', vanoG('mas-sto-t', 1.2, 4, 6.6, 0.4, 0), {matriz: M(tx + Math.sin(a) * (lado + 0.05), ty - Math.cos(a) * (lado + 0.05), 54, a), color: '#1F1A16'});
  }
  t.pieza('piedra', cajaG(2 * lado + 1.6, 2 * lado + 1.6, 1.2), {matriz: M(tx, ty, 70)});
  t.pieza('ladrillo', cajaG(2 * 6.4, 2 * 6.4, 10), {matriz: M(tx, ty, 71.2), ao: 0.9});
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) t.pieza('piedra', cilG(0.6, 0.6, 10, 8), {matriz: M(tx + sx * 6, ty + sy * 6, 71.2)});
  t.pieza('cobre', tornoG('mas-sto-lint', [[7, 81.2], [7.2, 83], [5.4, 87], [3.2, 92], [1.6, 96], [0.8, 100]], 8), {matriz: M(tx, ty, 0, Math.PI / 8), pliegue: 0.4});
  t.pieza('oro', cilG(0.2, 0.2, 2.5, 6), {matriz: M(tx, ty, 100)});
  for (let k = 0; k < 3; k++) {
    const a = (k * 2 * Math.PI) / 3;
    t.pieza('oro', tornoG('mas-sto-corona', [[0.9, 0], [1.1, 0.8], [1.2, 1.6], [0.7, 2.4]], 8), {matriz: M(tx + Math.cos(a) * 1.4, ty + Math.sin(a) * 1.4, 102.4)});
  }
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Catedral de Helsinki (Helsinki) ───────────────────────────────────────────────
// 1830-1852 (Carl Ludvig Engel), neoclásica, de cruz griega con cuatro pórticos de columnas corintias y una cúpula central
// verde con cuatro cúpulas menores en las esquinas; 80 m de alto (Wikipedia: 62 m a la cúpula, 80 m a la cruz) sobre una gran escalinata
// de ≈ 50 escalones frente a la plaza del Senado. Incertidumbre: ancho de los pórticos (≈ 25 m) y alturas de tambor y cúpula,
// estimadas de alzados; las doce estatuas de los apóstoles de la cornisa no se modelan.
const catedralHelsinki = () => {
  const g = new THREE.Group();
  const t = new Taller({
    muro: grano('hel-muro', '#F4F1E8', 'rgba(90,85,75,A)', [8, 8], 0.7), cupula: grano('hel-cup', '#5E9C8C', 'rgba(255,255,255,A)', [5, 5], 0.45), oro: oro(),
    sombra: std('#6E675A', 0.85), escalera: grano('hel-esc', '#DDD8CB', 'rgba(80,75,65,A)', [8, 8], 0.8), losa: grano('hel-losa', '#C8C1AE'),
  });
  t.pieza('losa', cajaG(130, 130, 0.5), {matriz: M(0, 0, -0.5)});
  // Zócalo alto con la escalinata al sur y cuerpo en cruz.
  t.pieza('muro', cajaG(52, 52, 9), {ao: 0.8});
  for (let i = 0; i < 12; i++) t.pieza('escalera', cajaG(30 + i * 0.4, 3, 0.75 * (12 - i)), {matriz: M(0, -26 - 1.5 - i * 2.2, 0), ao: 0.9});
  t.pieza('muro', cajaG(34, 34, 20), {matriz: M(0, 0, 9), ao: 0.85, rampa: 8});
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const m = M(0, 0, 0, a);
    const pr = m.clone().multiply(M(0, 24, 9));
    t.pieza('muro', cajaG(26, 12, 17), {matriz: m.clone().multiply(M(0, 20, 9)), ao: 0.85});
    // Pórtico de seis columnas corintias y frontón.
    for (let i = 0; i < 6; i++) t.pieza('muro', cilG(1.05, 0.95, 15.5, 14), {matriz: pr.clone().multiply(M(-10 + i * 4, 0.2, 0)), pliegue: 0.6});
    t.pieza('muro', cajaG(26.6, 7, 1.4), {matriz: pr.clone().multiply(M(0, -1.5, 15.5))});
    t.pieza('muro', extruirG('mas-hel-fr', [[-13.3, 0], [13.3, 0], [0, 4.4]], 6.4, 0), {matriz: pr.clone().multiply(M(0, -1.5, 16.9)), uv: 'caja'});
    t.pieza('sombra', vanoG('mas-hel-p', 1.6, 6, 8.6, 0.4, 0), {matriz: m.clone().multiply(M(0, 26.2, 9.6)), color: '#3A342A'});
  }
  t.pieza('muro', cajaG(36, 36, 1.4), {matriz: M(0, 0, 29)});
  // Tambor con ventanas y cúpula verde; cuatro cúpulas menores en las esquinas.
  t.pieza('muro', cilG(10.6, 10.6, 12, 32), {matriz: M(0, 0, 30.4), pliegue: 0.6});
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    t.pieza('sombra', vanoG('mas-hel-d', 0.7, 3, 4.2, 0.4, 0), {matriz: M(Math.cos(a) * 10.64, Math.sin(a) * 10.64, 34.5, a - Math.PI / 2), color: '#3A342A'});
    t.pieza('muro', cilG(0.5, 0.5, 5, 8), {matriz: M(Math.cos(a) * 11.2, Math.sin(a) * 11.2, 30.4)});
  }
  t.pieza('cupula', tornoG('mas-hel-dom', [[10.8, 0], [10.4, 2], [9, 5], [6.4, 8.6], [3.4, 11], [1.2, 12.4], [0.3, 12.8]], 40), {matriz: M(0, 0, 42.4), pliegue: 0.8, ao: 0.95});
  t.pieza('oro', cajaG(0.5, 0.5, 5), {matriz: M(0, 0, 55)});
  t.pieza('oro', cajaG(2.8, 0.4, 0.5), {matriz: M(0, 0, 57.4)});
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    t.pieza('muro', cilG(3.2, 3.2, 5, 16), {matriz: M(sx * 14, sy * 14, 30.4), pliegue: 0.6});
    t.pieza('cupula', tornoG('mas-hel-d2', [[3.3, 0], [3, 1.4], [2, 3.2], [0.8, 4.4], [0.2, 4.7]], 20), {matriz: M(sx * 14, sy * 14, 35.4), pliegue: 0.8});
    t.pieza('oro', cajaG(0.2, 0.2, 2), {matriz: M(sx * 14, sy * 14, 40)});
  }
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Puente de Carlos (Praga) ──────────────────────────────────────────────────────
// 1357-1402 (Peter Parler), gótico de piedra arenisca sobre el Moldava. 516 m de largo, 9,4-10 m de ancho y 16 arcos (Wikipedia);
// torre gótica de la Ciudad Vieja (≈ 47 m) en el extremo este y torres de Malá Strana (Judith, ≈ 26 m y la mayor, ≈ 43 m) al
// oeste; 30 estatuas barrocas (1683-1714) sobre los pretiles. Incertidumbre: luces y alturas de cada arco (hay arcos de 16 a
// 23 m, aquí se promedia en 16 de 20 m sobre pilas de 8,5 m), estatuas esquemáticas (cada una un grupo en un pedestal); el
// puente va de este a oeste, con la torre de la Ciudad Vieja a la derecha (+x).
const puenteCarlos = () => {
  const g = new THREE.Group();
  const t = new Taller({
    piedra: grano('car-pie', '#B8AD94', 'rgba(60,50,40,A)', [8, 8], 0.9), oscura: grano('car-osc', '#8D8372', 'rgba(40,35,30,A)', [8, 8], 0.9), agua: agua(),
    estatua: std('#2E2A26', 0.7), techo: std('#4A5B6A', 0.6), sombra: std('#2F2A22', 0.85), losa: grano('car-losa', '#A9A08A'),
  });
  const L = 516;
  const NA = 16;
  const paso = L / NA;
  t.pieza('agua', cajaG(580, 90, 0.3), {matriz: M(0, 0, -2.3)});
  // Alzado (x, z) con los 16 ojos de la bóveda como agujeros: extruido a lo ancho (10 m).
  const holes: P2[][] = [];
  for (let i = 0; i < NA; i++) {
    const cx = -L / 2 + paso * (i + 0.5);
    const s = paso / 2 - 4.25;
    holes.push(arcoPts(s, 3, 3 + s * 0.8, 0).map(([x, z]) => [x + cx, z] as P2));
  }
  const contorno: P2[] = [[-L / 2, -2], [L / 2, -2], [L / 2, 12.6], [-L / 2, 12.6]];
  t.pieza('piedra', extruirG('mas-car-arcos', contorno, 9.8, 0.1, holes.map((h) => h.slice().reverse())), {ao: 0.8, rampa: 10, uv: 'caja'});
  t.pieza('piedra', cajaG(L, 10, 0.5), {matriz: M(0, 0, 12.6)});
  for (const s of [-1, 1]) t.pieza('piedra', cajaG(L, 0.8, 1.3), {matriz: M(0, s * 4.8, 12.6)});
  // Estatuas sobre los pretiles: 15 por lado, cada una con pedestal y figura.
  for (let i = 0; i < 15; i++) for (const s of [-1, 1]) {
    const x = -L / 2 + 40 + i * ((L - 80) / 14);
    t.pieza('oscura', cajaG(1.8, 1.8, 2.4), {matriz: M(x, s * 4.8, 13.9), ao: 0.9});
    t.pieza('estatua', tornoG('mas-car-est', [[0.9, 0], [0.8, 1.4], [0.5, 2.4], [0.5, 3.2], [0.3, 3.8]], 8), {matriz: M(x, s * 4.8, 16.3)});
  }
  // Torre gótica de la Ciudad Vieja (este): fachada de 16 × 14 m con cornisas y tejado alto.
  const tx = L / 2 + 9;
  t.pieza('oscura', cajaG(14, 16, 34), {matriz: M(tx, 0, 0), ao: 0.78, rampa: 12});
  t.pieza('sombra', vanoG('mas-car-p', 2.6, 5, 8, 0.5, 0), {matriz: M(tx - 7.1, 0, 0, Math.PI / 2), color: '#241E17'});
  for (const s of [-1, 1]) t.pieza('oscura', tornoG('mas-car-tt', [[2.8, 30], [2.4, 33], [1.6, 38], [0.04, 46]], 8), {matriz: M(tx + 4, s * 6.6, 0, Math.PI / 8), pliegue: 0.3});
  t.pieza('techo', extruirG('mas-car-hast', [[-8, 0], [8, 0], [0, 14]], 16, 0), {matriz: M(tx, 0, 34, Math.PI / 2), uv: 'caja'});
  t.pieza('oscura', tornoG('mas-car-tt2', [[2.6, 34], [2.2, 38], [1.2, 44], [0.04, 49]], 8), {matriz: M(tx - 4, 0, 0, Math.PI / 8), pliegue: 0.3});
  // Torres de Malá Strana (oeste): la menor (Judith, románica) y la mayor (gótica), unidas por un arco.
  const wx = -L / 2 - 12;
  t.pieza('oscura', cajaG(9, 12, 26), {matriz: M(wx - 7, 0, 0), ao: 0.82});
  t.pieza('techo', tornoG('mas-car-jud', [[7, 26], [6, 29], [0.2, 36]], 4), {matriz: M(wx - 7, 0, 0, Math.PI / 4), pliegue: 0.3});
  t.pieza('oscura', cajaG(9.6, 12, 43), {matriz: M(wx + 7, 0, 0), ao: 0.82, rampa: 10});
  t.pieza('techo', extruirG('mas-car-hast2', [[-5, 0], [5, 0], [0, 7]], 12.4, 0), {matriz: M(wx + 7, 0, 43), uv: 'caja'});
  t.pieza('oscura', cajaG(8, 12, 12), {matriz: M(wx, 0, 0), ao: 0.85});
  t.pieza('sombra', vanoG('mas-car-pm', 2.4, 5, 7.6, 0.5, 0), {matriz: M(wx, -6.1, 0), color: '#241E17'});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Rijksmuseum (Ámsterdam) ───────────────────────────────────────────────────────
// 1876-1885 (Pierre Cuypers), neogótico y neorrenacentista holandés de ladrillo con piedra clara; reabierto en 2013 tras diez años de reforma.
// Cuerpo de ≈ 135 × 70 m y 28 m de alto con dos grandes patios, dos torres de esquina con cubierta cónica, un paso central de 11 m de ancho
// (el túnel de la bicicleta y los peatones) y tejados de pizarra de fuerte pendiente. Incertidumbre: planta, altura de las torres (≈ 38 m) y número de
// vanos, estimados de planos y fotos.
const rijksmuseum = () => {
  const g = new THREE.Group();
  const t = new Taller({
    ladrillo: grano('rijks-lad', '#9B5A41', 'rgba(50,25,15,A)', [8, 6], 0.8), piedra: grano('rijks-pie', '#D8CDB3', 'rgba(90,75,55,A)', [8, 8], 0.8), pizarra: std('#4D5560', 0.55),
    sombra: std('#3A2E26', 0.85), losa: grano('rijks-losa', '#B8B0A0'), oro: oro(), jardin: std('#6F8E58', 0.95),
  });
  t.pieza('losa', cajaG(200, 140, 0.5), {matriz: M(0, 0, -0.5)});
  t.pieza('jardin', cajaG(160, 22, 0.3), {matriz: M(0, -48, -0.1)});
  t.pieza('ladrillo', cajaG(60, 70, 24), {matriz: M(-37, 0, 0), ao: 0.78, rampa: 8});
  t.pieza('ladrillo', cajaG(60, 70, 24), {matriz: M(37, 0, 0), ao: 0.78, rampa: 8});
  t.pieza('ladrillo', cajaG(16, 70, 14), {matriz: M(0, 0, 0), ao: 0.8});
  t.pieza('sombra', vanoG('mas-rijks-paso', 4.4, 8, 11, 0.6, 0), {matriz: M(0, -35.05, 0), color: '#1E1713'});
  t.pieza('sombra', vanoG('mas-rijks-paso', 4.4, 8, 11, 0.6, 0), {matriz: M(0, 35.05, 0), color: '#1E1713'});
  t.pieza('piedra', cajaG(137, 1.2, 1.2), {matriz: M(0, -35.6, 24)});
  for (let i = 0; i < 20; i++) for (const s of [-1, 1]) if (Math.abs(-62 + i * 6.5) > 12) {
    t.pieza('sombra', vanoG('mas-rijks-v', 1.0, 3.6, 5, 0.3, 0), {matriz: M(-62 + i * 6.5, s * 35.05, 3), color: '#2A211A'});
    t.pieza('sombra', vanoG('mas-rijks-w', 1.0, 3.6, 5, 0.3, 0), {matriz: M(-62 + i * 6.5, s * 35.05, 14), color: '#2A211A'});
  }
  // Tejados de pizarra a dos aguas con buhardillas y las torres de esquina.
  t.pieza('pizarra', extruirG('mas-rijks-c1', [[-35, 0], [35, 0], [0, 14]], 62, 0), {matriz: M(-37, 0, 24, Math.PI / 2), uv: 'caja'});
  t.pieza('pizarra', extruirG('mas-rijks-c1', [[-35, 0], [35, 0], [0, 14]], 62, 0), {matriz: M(37, 0, 24, Math.PI / 2), uv: 'caja'});
  t.pieza('pizarra', extruirG('mas-rijks-c2', [[-35, 0], [35, 0], [0, 8]], 18, 0), {matriz: M(0, 0, 14, Math.PI / 2), uv: 'caja'});
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    t.pieza('ladrillo', cajaG(10, 10, 32), {matriz: M(sx * 62, sy * 33, 0), ao: 0.8});
    t.pieza('pizarra', tornoG('mas-rijks-torre', [[7, 32], [6, 36], [3, 41], [0.3, 46]], 8), {matriz: M(sx * 62, sy * 33, 0, Math.PI / 8), pliegue: 0.3});
    t.pieza('oro', cilG(0.12, 0.04, 2, 5), {matriz: M(sx * 62, sy * 33, 46)});
  }
  for (const x of [-18, 18]) t.pieza('ladrillo', cajaG(8, 12, 36), {matriz: M(x, -36, 0), ao: 0.8});
  for (const x of [-18, 18]) t.pieza('pizarra', tornoG('mas-rijks-torre2', [[5.6, 36], [4.6, 40], [2, 45], [0.3, 49]], 8), {matriz: M(x, -36, 0, Math.PI / 8), pliegue: 0.3});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Palacio de Christiansborg (Copenhague) ────────────────────────────────────────
// 1907-1928 (Thorvald Jørgensen), neobarroco danés de granito, sede del Parlamento, el Gobierno y el Tribunal Supremo (el tercer palacio en el sitio). Torre
// de 106 m (Wikipedia: «106 m», la más alta de Copenhague) con una linterna de cobre verde y una corona dorada, y un cuerpo de ≈ 100 × 70 m
// con un cuerpo central de pórtico y los salones. Incertidumbre: huella, alto del cuerpo (≈ 28 m), alturas de la linterna y de la corona, estimados de planos y fotos.
const christiansborg = () => {
  const g = new THREE.Group();
  const t = new Taller({
    granito: silleria('cbg-gran', '#B7B0A2', 22, 8, '#8F897C', [16, 24], 0.2, 0.9), cobre: std('#5E8E7D', 0.5, 0.3), oro: oro(), sombra: std('#3E382F', 0.85), claro: grano('cbg-claro', '#D8D2C3'),
    losa: grano('cbg-losa', '#B9B3A2'), agua: agua(),
  });
  t.pieza('agua', cajaG(200, 150, 0.2), {matriz: M(0, 0, -1)});
  t.pieza('losa', cajaG(150, 110, 0.8), {matriz: M(0, 0, -0.8)});
  t.pieza('granito', cajaG(110, 36, 24), {matriz: M(0, 0, 0), ao: 0.78, rampa: 8});
  t.pieza('granito', cajaG(36, 70, 24), {matriz: M(-36, 6, 0), ao: 0.8});
  t.pieza('granito', cajaG(36, 70, 24), {matriz: M(36, 6, 0), ao: 0.8});
  t.pieza('claro', cajaG(112, 38, 1.4), {matriz: M(0, 0, 24)});
  t.pieza('cobre', loftG([anilloRect(-55, 55, -18, 18, 25.4, 4), anilloRect(-50, 50, -12, 12, 33, 4), anilloRect(-46, 46, -8, 8, 33.6, 4)], true, true), {uv: 'propia', pliegue: 0.2});
  for (const s of [-1, 1]) t.pieza('cobre', loftG([anilloRect(s * 36 - 18, s * 36 + 18, -29, 41, 25.4, 4), anilloRect(s * 36 - 13, s * 36 + 13, -23, 35, 33, 4), anilloRect(s * 36 - 9, s * 36 + 9, -14, 26, 33.6, 4)], true, true), {uv: 'propia', pliegue: 0.2});
  for (let i = 0; i < 14; i++) for (const s of [-1, 1]) t.pieza('sombra', vanoG('mas-cbg-v', 1.2, 4.4, 6, 0.3, 0), {matriz: M(-48 + i * 7.4, s * 18.05, 3), color: '#2A261F'});
  // Torre central de 106 m: fuste, loggia, linterna con la corona de oro.
  t.pieza('granito', cajaG(18, 18, 58), {matriz: M(0, 0, 24), ao: 0.85, rampa: 16});
  for (let k = 0; k < 4; k++) t.pieza('sombra', vanoG('mas-cbg-t', 1.6, 6, 9, 0.4, 0), {matriz: M(Math.sin(k * Math.PI / 2) * 9.05, -Math.cos(k * Math.PI / 2) * 9.05, 66, k * Math.PI / 2), color: '#2A261F'});
  t.pieza('claro', cajaG(20, 20, 1.4), {matriz: M(0, 0, 82)});
  t.pieza('granito', cajaG(14, 14, 8), {matriz: M(0, 0, 83.4), ao: 0.9});
  t.pieza('cobre', tornoG('mas-cbg-lint', [[8, 91.4], [8.6, 93], [6.4, 97], [3.4, 101], [1.6, 104], [0.6, 106]], 8), {matriz: M(0, 0, 0, Math.PI / 8), pliegue: 0.4});
  t.pieza('oro', tornoG('mas-cbg-corona', [[1.2, 103], [1.6, 104.4], [1.4, 105.4], [0.7, 106.6]], 8), {pliegue: 0.4});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

export const MONUMENTOS_MAS_EUROPA: Record<string, {nombre: string; ciudad: string; metros: [number, number, number]; crear: () => THREE.Group}> = {
  'santa-sofia-kiev': {nombre: 'Catedral de Santa Sofía', ciudad: 'Kiev', metros: [130, 70, 76], crear: nueva(santaSofiaKiev)},
  'madre-patria': {nombre: 'Monumento Madre Patria', ciudad: 'Kiev', metros: [110, 90, 103], crear: nueva(madrePatria)},
  'palacio-cultura': {nombre: 'Palacio de la Cultura y la Ciencia', ciudad: 'Varsovia', metros: [190, 160, 238], crear: nueva(palacioCultura)},
  'biblioteca-nacional-bielorrusia': {nombre: 'Biblioteca Nacional de Bielorrusia', ciudad: 'Minsk', metros: [180, 140, 88], crear: nueva(bibliotecaMinsk)},
  'lakhta-center': {nombre: 'Lakhta Center', ciudad: 'San Petersburgo', metros: [104, 104, 463], crear: nueva(lakhtaCenter)},
  'salvador-sangre-derramada': {nombre: 'Iglesia del Salvador sobre la Sangre Derramada', ciudad: 'San Petersburgo', metros: [100, 70, 53], crear: nueva(salvadorSangre)},
  hermitage: {nombre: 'Palacio de Invierno (Hermitage)', ciudad: 'San Petersburgo', metros: [280, 264, 46], crear: nueva(palacioInvierno)},
  'parlamento-budapest': {nombre: 'Parlamento de Hungría', ciudad: 'Budapest', metros: [320, 190, 103], crear: nueva(parlamentoBudapest)},
  'noria-prater': {nombre: 'Noria del Prater (Riesenrad)', ciudad: 'Viena', metros: [100, 70, 65], crear: nueva(riesenrad)},
  'catedral-san-esteban': {nombre: 'Catedral de San Esteban', ciudad: 'Viena', metros: [152, 90, 139], crear: nueva(catedralVienaSanEsteban)},
  'templo-san-sava': {nombre: 'Templo de San Sava', ciudad: 'Belgrado', metros: [150, 150, 82], crear: nueva(temploSanSava)},
  'palacio-parlamento-bucarest': {nombre: 'Palacio del Parlamento', ciudad: 'Bucarest', metros: [330, 310, 85], crear: nueva(palacioParlamentoBucarest)},
  'spire-dublin': {nombre: 'The Spire', ciudad: 'Dublín', metros: [40, 40, 121], crear: nueva(spireDublin)},
  'jet-eau': {nombre: "Jet d'Eau", ciudad: 'Ginebra', metros: [210, 90, 142], crear: nueva(jetEau)},
  'torre-belem': {nombre: 'Torre de Belém', ciudad: 'Lisboa', metros: [70, 60, 43], crear: nueva(torreBelem)},
  'cristo-rei': {nombre: 'Cristo Rei', ciudad: 'Lisboa', metros: [80, 80, 119], crear: nueva(cristoRei)},
  'ayuntamiento-estocolmo': {nombre: 'Ayuntamiento de Estocolmo', ciudad: 'Estocolmo', metros: [170, 133, 106], crear: nueva(ayuntamientoEstocolmo)},
  rijksmuseum: {nombre: 'Rijksmuseum', ciudad: 'Ámsterdam', metros: [170, 140, 50], crear: nueva(rijksmuseum)},
  christiansborg: {nombre: 'Palacio de Christiansborg', ciudad: 'Copenhague', metros: [200, 150, 107], crear: nueva(christiansborg)},
  'catedral-helsinki': {nombre: 'Catedral de Helsinki', ciudad: 'Helsinki', metros: [130, 130, 60], crear: nueva(catedralHelsinki)},
  'puente-carlos': {nombre: 'Puente de Carlos', ciudad: 'Praga', metros: [580, 90, 52], crear: nueva(puenteCarlos)},
};
