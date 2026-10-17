// Un icono por ciudad · Oriente Medio y África (ciudades que no tenían monumento 3D): Abu Dabi, Bagdad, Kuwait, Doha,
// Tel Aviv, Beirut, Bakú, Ankara, Taskent, Nairobi, Johannesburgo, Casablanca y Argel. Modelos procedurales con las
// herramientas de src/monumentos-asia-africa.ts y su misma API (x = este, y = norte, z = arriba; metros; normalizado a
// dimensión mayor = 1 con las medidas reales en userData.metros). Cada pieza lleva en su comentario las medidas con su
// fuente (Wikipedia, CTBUH, propietario) y su incertidumbre: lo marcado «estimado» sale de planos y fotos publicadas.
import * as THREE from 'three';
import {Taller, M, cajaG, cilG, esferaG, tornoG, extruirG, loftG, anillo, anilloRect, radios, poligono, circulo, rect, union, superelipse,
  pilaG, memo, std, vidrio, acero, oro, grano, silleria, celosia, luz, agua, normalizar, nueva, cupulaG, arcoPts, vanoG} from './monumentos-asia-africa';
import type {P2, Polar, Anillo, Tramo} from './monumentos-asia-africa';
import {lienzo, azar} from './kit-vehiculos';

/** Hilera de columnas (fustes) entre dos puntos de un mismo plano z. */
function hilera(t: Taller, k: string, x0: number, y0: number, x1: number, y1: number, n: number, z: number, h: number, r: number) {
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0.5 : i / (n - 1);
    t.pieza(k, cilG(r, r * 0.92, h, 12), {matriz: M(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, z), pliegue: 0.6, ao: 0.9});
  }
}

/** Cúpula de cebolla (estilo marroquí / otomano de punta) de radio de base R, de z = 0 a ≈1,75 R. */
const cebolla = (R: number, punta = 1.75): P2[] => [[R, 0], [1.03 * R, 0.2 * R], [0.97 * R, 0.55 * R], [0.74 * R, 0.95 * R], [0.42 * R, 1.3 * R],
  [0.14 * R, 1.55 * R], [0.02 * R, punta * R]];

/** Alminar de sección que pasa de cuadrada a octogonal y a circular, con balcones; devuelve la altura del remate. */
const alminar = (t: Taller, k: string, ko: string, x: number, y: number, z0: number, ancho: number, h: number, claveG: string) => {
  const N = 48;
  const cuadro = radios(poligono(4, ancho * Math.SQRT1_2, Math.PI / 4), N);
  const octo = radios(poligono(8, ancho * 0.5 / Math.cos(Math.PI / 8), Math.PI / 8), N);
  const circ = radios(circulo(ancho * 0.42), N);
  const z1 = z0 + h * 0.4;
  const z2 = z0 + h * 0.72;
  const tramos: Tramo[] = [
    {z0, z1, r: cuadro, e0: 1, e1: 0.86}, {z0: z1, z1: z1 + 1.2, r: cuadro, e0: 1.08, e1: 1.08},
    {z0: z1 + 1.2, z1: z2, r: octo, e0: 0.9, e1: 0.74}, {z0: z2, z1: z2 + 1.2, r: octo, e0: 0.92, e1: 0.92},
    {z0: z2 + 1.2, z1: z0 + h * 0.9, r: circ, e0: 0.86, e1: 0.66},
  ];
  t.pieza(k, pilaG(tramos), {matriz: M(x, y, 0), uv: 'propia', pliegue: 0.5, ao: 0.85, rampa: 16});
  t.pieza(ko, tornoG(`${claveG}-top`, [[ancho * 0.36, 0], [ancho * 0.42, 0.4], [ancho * 0.3, ancho * 0.8], [ancho * 0.1, ancho * 1.6], [0.04, ancho * 2.1]], 16), {matriz: M(x, y, z0 + h * 0.9), pliegue: 0.7});
  t.pieza(ko, cilG(0.18, 0.04, 3, 6), {matriz: M(x, y, z0 + h * 0.9 + ancho * 2.1 - 0.2)});
};

// ── Gran Mezquita Sheikh Zayed (Abu Dabi) ─────────────────────────────────────────
// 2007 (Yusef Abdelki / Gran Mezquita; marmol blanco de Macedonia). 82 cúpulas en siete tamaños; la mayor, de Ø 32,8 m
// y unos 70 m de altura (la mayor del mundo en su clase), cuatro alminares de 107 m en las esquinas del patio y un
// patio de 17 000 m² con claustro de arcos. Incertidumbre: planta del patio (≈180 × 110 m), reparto y número de las
// cúpulas menores y altura del claustro (≈10 m), estimados de planos publicados; no se modelan los jardines ni el
// espejo de agua exterior más que como una losa.
const mezquitaZayed = () => {
  const g = new THREE.Group();
  const t = new Taller({
    marmol: grano('zayed-marm', '#F5F3EC', 'rgba(90,85,75,A)', [8, 8], 0.45, 12), cupula: grano('zayed-cup', '#F7F5EF', 'rgba(80,75,65,A)', [6, 6], 0.4, 6),
    oro: oro(), sombra: std('#6C675C', 0.85), agua: agua(), losa: grano('zayed-losa', '#D9D4C6'), suelo: grano('zayed-suelo', '#C7C0AE'),
  });
  t.pieza('suelo', cajaG(260, 230, 0.6), {matriz: M(0, 0, -0.6)});
  t.pieza('losa', cajaG(212, 170, 2.4), {matriz: M(0, -2, 0), ao: 0.8});
  // Sala de oraciones al norte (y +) y claustro de arcos en los otros tres lados del patio.
  const hall = (cx: number, cy: number, w: number, d: number, alto: number) => {
    t.pieza('marmol', cajaG(w, d, alto), {matriz: M(cx, cy, 2.4), ao: 0.82, rampa: 8});
    t.pieza('marmol', cajaG(w + 1.6, d + 1.6, 1.2), {matriz: M(cx, cy, 2.4 + alto)});
  };
  hall(0, 48, 120, 66, 22);
  hall(-84, -4, 24, 150, 11);
  hall(84, -4, 24, 150, 11);
  hall(0, -72, 144, 24, 11);
  // Arcos del claustro (placas oscuras apuntadas) hacia el patio.
  const arcos = (n: number, x0: number, y0: number, dx: number, dy: number, giro: number, alto = 8.6) => {
    for (let i = 0; i < n; i++) t.pieza('sombra', vanoG('mas-zayed-a', 2.4, alto - 3.4, alto, 0.4, 0), {matriz: M(x0 + dx * i, y0 + dy * i, 3, giro), color: '#4A453B'});
  };
  arcos(16, -62, -59.9, 8.2, 0, 0);
  arcos(15, -72, -51.9 + 4, 0, 0, 0, 0);
  for (const s of [-1, 1]) {
    arcos(15, s * 71.9, -63, 0, 9.6, s > 0 ? Math.PI / 2 : -Math.PI / 2);
  }
  arcos(14, -52, 14.8, 8, 0, Math.PI);
  // Cúpulas.
  const domo = (x: number, y: number, z: number, R: number, tambor = 0) => {
    if (tambor) t.pieza('marmol', cilG(R * 1.02, R * 1.02, tambor, 28), {matriz: M(x, y, z), pliegue: 0.6});
    t.pieza('cupula', tornoG(`mas-zayed-d${R}`, cebolla(R), 36), {matriz: M(x, y, z + tambor), pliegue: 0.8, ao: 0.95});
    t.pieza('oro', cilG(0.16 * Math.sqrt(R), 0.04, 0.7 * R, 6), {matriz: M(x, y, z + tambor + 1.74 * R - 0.2)});
  };
  domo(0, 48, 26.8, 16.4, 12);
  for (const [x, y] of [[-40, 62], [40, 62], [-40, 34], [40, 34], [-18, 78], [18, 78], [-62, 48], [62, 48]]) domo(x, y, 25.6, 7.4, 2);
  for (let i = 0; i < 9; i++) {
    domo(-60 + i * 15, -72, 13.6, 4.3);
    if (i < 9) domo(-60 + i * 15 + 0, 0, 0, 0.001);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) domo(s * 84, -62 + i * 17, 13.6, 4.3);
  // Cuatro alminares de 107 m en las esquinas del patio.
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const x = sx * 84;
    const y = sy > 0 ? 22 : -72;
    alminar(t, 'marmol', 'oro', x, y, 2.4, 9, 104, 'mas-zayed-m');
    t.pieza('oro', cilG(4.6, 4.6, 0.6, 8), {matriz: M(x, y, 66), pliegue: 0.6});
    t.pieza('oro', cilG(4.1, 4.1, 0.6, 8), {matriz: M(x, y, 44), pliegue: 0.6});
  }
  // Espejos de agua delante de la sala y del claustro.
  t.pieza('agua', cajaG(116, 30, 0.1), {matriz: M(0, 5, 2.4)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Mezquita de Al-Kadhimiya (Bagdad) ─────────────────────────────────────────────
// Santuario chií del s. IX (los dos imanes Musa al-Kadhim y Muhammad al-Yawad); cúpulas y alminares recubiertos de oro
// en 1796-1803 (Agha Mohammad Khan) y renovados desde 1938. Dos cúpulas doradas sobre tambores de azulejo, cuatro
// alminares dorados de ≈40 m y fachadas con iwanes de mosaico azul. Incertidumbre: planta del santuario (≈70 × 55 m),
// alturas de cúpulas (≈ 31 m) y de alminares (≈ 40 m) estimadas de fotos; el patio y el recinto no se modelan.
const mezquitaKadhimiya = () => {
  const g = new THREE.Group();
  const t = new Taller({
    muro: grano('kadh-muro', '#D9D2BE', 'rgba(90,80,60,A)', [7, 7], 0.7), azulejo: std('#2A6EA8', 0.4), oro: oro(), sombra: std('#4A3F31', 0.85),
    losa: grano('kadh-losa', '#C9BFA6'), marmol: grano('kadh-marm', '#EDE7D8'),
  });
  t.pieza('losa', cajaG(120, 100, 0.5), {matriz: M(0, 0, -0.5)});
  t.pieza('muro', cajaG(66, 44, 15), {ao: 0.8, rampa: 6});
  t.pieza('muro', cajaG(68, 46, 1), {matriz: M(0, 0, 15)});
  // Iwán de la fachada sur con mosaico azul.
  t.pieza('azulejo', cajaG(18, 2, 16), {matriz: M(0, -22.9, 0), ao: 0.85});
  t.pieza('sombra', vanoG('mas-kadh-iwan', 4.6, 9, 13.6, 0.5, 0), {matriz: M(0, -24.0, 0), color: '#2A2216'});
  for (const x of [-26, -16, 16, 26]) t.pieza('sombra', vanoG('mas-kadh-v', 2.3, 5.5, 7.6, 0.4, 0), {matriz: M(x, -22.05, 2), color: '#2A2216'});
  // Dos cúpulas doradas sobre tambores azules (una por tumba) y cuatro minaretes dorados en las esquinas.
  for (const x of [-17, 17]) {
    t.pieza('azulejo', cilG(10.6, 10.6, 8, 28), {matriz: M(x, 0, 16), pliegue: 0.6});
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      t.pieza('sombra', cajaG(1.3, 0.4, 3), {matriz: M(x + Math.cos(a) * 10.6, Math.sin(a) * 10.6, 19, a + Math.PI / 2)});
    }
    t.pieza('oro', tornoG('mas-kadh-domo', cebolla(11.8, 1.45), 40), {matriz: M(x, 0, 24), pliegue: 0.8, ao: 1});
    t.pieza('oro', cilG(0.35, 0.05, 4, 8), {matriz: M(x, 0, 24 + 16.8)});
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const x = sx * 29;
    const y = sy * 22;
    t.pieza('azulejo', cilG(2.3, 2.3, 4, 16), {matriz: M(x, y, 0), pliegue: 0.6});
    t.pieza('oro', cilG(1.9, 1.5, 24, 16), {matriz: M(x, y, 4), pliegue: 0.6});
    t.pieza('oro', cilG(2.7, 2.7, 1, 16), {matriz: M(x, y, 20), pliegue: 0.6});
    t.pieza('azulejo', cilG(1.3, 1.3, 5, 14), {matriz: M(x, y, 21)});
    t.pieza('oro', tornoG('mas-kadh-min', [[1.7, 0], [1.9, 0.4], [1.3, 2.4], [0.5, 4.4], [0.04, 5.8]], 14), {matriz: M(x, y, 26), pliegue: 0.7});
  }
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Monumento al Mártir, Al-Shaheed (Bagdad) ──────────────────────────────────────
// 1983-1986 (Ismat Kamel y Saman Kamal, Iraq). Cúpula de azulejo turquesa de ≈40 m de diámetro partida en dos mitades
// que se separan sobre un zócalo circular y un estanque, con una pértiga de bandera en el hueco; la altura total es de ≈
// 40 m. Incertidumbre: separación de las mitades (≈10 m), altura del zócalo y radio del estanque, estimados de fotos y
// planos publicados.
const monumentoMartir = () => {
  const g = new THREE.Group();
  const t = new Taller({
    turquesa: std('#2FA9B5', 0.35, 0.1), granito: grano('martir-gran', '#B8B2A4'), agua: agua(), oscuro: std('#2A3A44', 0.5), losa: grano('martir-losa', '#CFC8B8'),
    bandera: std('#B3261E', 0.6),
  });
  (t.mats.turquesa as THREE.Material).side = THREE.DoubleSide;
  t.pieza('losa', cajaG(120, 120, 0.5), {matriz: M(0, 0, -0.5)});
  t.pieza('agua', cilG(46, 46, 0.5, 56), {matriz: M(0, 0, 0)});
  t.pieza('granito', cilG(30, 28, 5, 48), {matriz: M(0, 0, 0.5), pliegue: 0.7, ao: 0.8});
  t.pieza('granito', cilG(27.5, 27.5, 0.8, 48), {matriz: M(0, 0, 5.5)});
  // Las dos mitades de la cúpula (semicúpulas de R 20 con la cara abierta mirando al hueco), separadas 5 m cada una.
  for (const s of [-1, 1]) {
    t.pieza('turquesa', cupulaG(20, true, 40), {matriz: M(s * 5, 0, 6.3, s > 0 ? Math.PI : 0, 1, 1, 1.05), pliegue: 0.8, ao: 0.95});
    t.pieza('oscuro', memo('mas-martir-fondo', () => new THREE.CircleGeometry(20, 40, 0, Math.PI).rotateX(Math.PI / 2)), {matriz: M(s * 5, 0, 6.3, s > 0 ? Math.PI / 2 : -Math.PI / 2), uv: 'caja'});
  }
  t.pieza('granito', cilG(0.6, 0.4, 36, 8), {matriz: M(0, 0, 6)});
  t.pieza('bandera', cajaG(0.1, 6, 3.6), {matriz: M(0, 3.2, 38)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Torres de Kuwait (Kuwait) ─────────────────────────────────────────────────────
// 1979 (VBB / Sune Lindström y Malene Björn). Tres torres: la mayor, de 187 m, con dos esferas (la baja, depósito de
// agua; la alta, mirador giratorio a ≈123 m); la segunda, de 147 m, con una esfera-depósito; y la tercera, de 113 m,
// solo de aguja (central de iluminación). Esferas de azulejo en franjas azul, verde y blanca. Incertidumbre:
// diámetro de las esferas (≈30 m la mayor), cota de cada esfera y separación entre torres (≈90 m), estimados.
const torresKuwait = () => {
  const g = new THREE.Group();
  const bandas = lienzo('mas-kuwait-bandas', 64, 256, (c, W, H) => {
    const col = ['#EEF2F3', '#2B8CAE', '#EEF2F3', '#2F9B7C', '#EEF2F3', '#2B8CAE'];
    for (let i = 0; i < 12; i++) {
      c.fillStyle = col[i % col.length];
      c.fillRect(0, (i * H) / 12, W, H / 12 + 1);
    }
    const r = azar(77);
    for (let i = 0; i < 800; i++) {
      c.fillStyle = `rgba(255,255,255,${r() * 0.1})`;
      c.fillRect(r() * W, r() * H, 2, 2);
    }
  });
  const t = new Taller({
    hormigon: grano('kuwait-horm', '#E3E1DA', 'rgba(80,75,65,A)', [6, 6], 0.6),
    esfera: (() => {
      const m = new THREE.MeshStandardMaterial({color: '#FFFFFF', map: bandas, roughness: 0.3, metalness: 0.1, vertexColors: true});
      m.userData.tile = [10, 10];
      return m as THREE.Material & {userData: {tile?: P2}};
    })(),
    aguja: acero('#DCE0E3', 0.3), losa: grano('kuwait-losa', '#CBC3B0'), baliza: luz('#FF2A1A', 3), vidrio: std('#35566B', 0.2, 0.5),
  });
  t.pieza('losa', cajaG(210, 90, 0.6), {matriz: M(0, 0, -0.6)});
  const esfera = (x: number, y: number, zc: number, R: number) => {
    const perfil: P2[] = [];
    for (let i = 0; i <= 18; i++) {
      const a = -Math.PI / 2 + (i / 18) * Math.PI;
      perfil.push([Math.max(0.01, Math.cos(a) * R), zc + Math.sin(a) * R]);
    }
    t.pieza('esfera', tornoG(`mas-kuwait-e${R}`, perfil, 32), {matriz: M(x, y, 0), uv: 'unidad', rep: [1, 1], pliegue: 0.8, ao: 1});
  };
  const fuste = (x: number, y: number, h: number, r0: number, r1: number) => t.pieza('hormigon', cilG(r0, r1, h, 20), {matriz: M(x, y, 0), pliegue: 0.6, ao: 0.8, rampa: 20});
  // Torre mayor: fuste cónico, esfera baja, esfera alta (mirador) y aguja hasta 187 m.
  fuste(-70, 0, 123, 6.4, 2.6);
  esfera(-70, 0, 78, 15);
  esfera(-70, 0, 123, 10);
  t.pieza('vidrio', cilG(10.2, 10.2, 2.4, 28), {matriz: M(-70, 0, 123 - 1.2), pliegue: 0.6});
  t.pieza('aguja', cilG(2.2, 0.15, 187 - 130, 12), {matriz: M(-70, 0, 130), pliegue: 0.6});
  t.pieza('baliza', esferaG(0.9, 8, 6), {matriz: M(-70, 0, 187)});
  // Segunda torre (147 m): fuste, esfera-depósito a ≈100 m y aguja.
  fuste(0, 12, 95, 5.4, 2.3);
  esfera(0, 12, 100, 11);
  t.pieza('aguja', cilG(1.8, 0.14, 147 - 108, 12), {matriz: M(0, 12, 108), pliegue: 0.6});
  t.pieza('baliza', esferaG(0.8, 8, 6), {matriz: M(0, 12, 147)});
  // Tercera torre (113 m): aguja de iluminación.
  t.pieza('hormigon', cilG(3.2, 0.5, 113, 14), {matriz: M(70, 20, 0), pliegue: 0.6, ao: 0.8, rampa: 20});
  t.pieza('baliza', esferaG(0.7, 8, 6), {matriz: M(70, 20, 113)});
  return normalizar(t.volcar(g), {tipo: 'torre'});
};

// ── Torre Doha, Burj Doha (Doha) ──────────────────────────────────────────────────
// 2012 (Jean Nouvel). 238 m, 46 plantas, planta circular de 45 m de diámetro revestida de una celosía de aluminio de
// motivos islámicos («mashrabiya») con cinco tramas superpuestas; remate en cúpula plana con un anillo acristalado.
// Incertidumbre: diámetro (≈45 m) y la geometría exacta de la celosía (aquí, rombos diagonales con tres escalas),
// estimados de fotos.
const torreDoha = () => {
  const g = new THREE.Group();
  const t = new Taller({
    nucleo: vidrio({clave: 'doha', cols: 16, filas: 8, modU: 2.2, modV: 3.6, cielo: '#7F95A3', suelo: '#2D3C47', montante: '#6D7E8A', brillo: 0.5}),
    celosia: celosia('doha', '#C7CDD1', [14, 14], 6, 0.08, false), celosia2: celosia('doha2', '#9AA3AA', [10, 10], 4, 0.07, false),
    anillo: acero('#B9C0C5', 0.35), podio: grano('doha-pod', '#B7AE9B'), baliza: luz('#FF2A1A', 3),
  });
  (t.mats.celosia as THREE.Material).side = THREE.DoubleSide;
  (t.mats.celosia2 as THREE.Material).side = THREE.DoubleSide;
  t.pieza('nucleo', cilG(21, 21, 232, 56), {matriz: M(0, 0, 3), uv: 'propia', pliegue: 0.6, ao: 0.8, rampa: 16});
  t.pieza('celosia', cilG(22.6, 22.6, 224, 64, true), {matriz: M(0, 0, 6), uv: 'unidad', rep: [22, 9], pliegue: 0.6});
  t.pieza('celosia2', cilG(23.4, 23.4, 224, 64, true), {matriz: M(0, 0, 6), uv: 'unidad', rep: [12, 5], pliegue: 0.6});
  for (const z of [4, 80, 160, 232]) t.pieza('anillo', cilG(23.9, 23.9, 1.4, 64), {matriz: M(0, 0, z), pliegue: 0.6});
  // Remate: cúpula plana con anillo acristalado.
  t.pieza('anillo', tornoG('mas-doha-top', [[24, 232], [24.2, 235], [22, 237.5], [14, 239], [6, 238.6], [0.01, 238]], 48), {pliegue: 0.7});
  t.pieza('podio', cilG(34, 34, 3.2, 48), {pliegue: 0.6});
  t.pieza('baliza', esferaG(0.8, 8, 6), {matriz: M(0, 0, 238.6)});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Torres Azrieli (Tel Aviv) ─────────────────────────────────────────────────────
// 1999-2007 (Eli Attia). Tres torres sobre un centro comercial: la circular (187 m, 49 plantas), la triangular (169 m, 46) y
// la cuadrada (154 m, 42), de muro cortina de vidrio azul-gris. Incertidumbre: diámetro/lado (≈ 48 m la circular, 48 m de
// lado la triangular y 46 m la cuadrada) y el orden este-oeste exacto de las tres, estimados de planos.
const torresAzrieli = () => {
  const g = new THREE.Group();
  const muro = (clave: string, tono: string) => vidrio({clave, cols: 14, filas: 8, modU: 1.8, modV: 3.8, cielo: '#B4C6D3', suelo: tono, montante: '#C8D1D8', gm: 0.04, brillo: 0.7});
  const t = new Taller({
    circ: muro('azr-c', '#39505F'), tri: muro('azr-t', '#3A5260'), cuad: muro('azr-q', '#3B5463'), podio: grano('azr-pod', '#B6B0A2'),
    banda: acero('#9DA6AD', 0.4), baliza: luz('#FF2A1A', 3), vidrio: std('#4C6475', 0.2, 0.4),
  });
  t.pieza('podio', cajaG(190, 90, 14), {ao: 0.8});
  t.pieza('vidrio', cajaG(150, 60, 1.2), {matriz: M(0, 0, 14)});
  t.pieza('circ', loftG([anillo(radios(circulo(24), 64), 14), anillo(radios(circulo(24), 64), 187)]), {matriz: M(-56, 0, 0), uv: 'propia', pliegue: 0.5, ao: 0.85, rampa: 20});
  t.pieza('banda', loftG([anillo(radios(circulo(24.4), 64), 184), anillo(radios(circulo(24.4), 64), 187)]), {matriz: M(-56, 0, 0), uv: 'propia'});
  t.pieza('tri', loftG([anillo(radios(poligono(3, 27.7, Math.PI / 2, 3), 63), 14), anillo(radios(poligono(3, 27.7, Math.PI / 2, 3), 63), 169)]), {matriz: M(0, 0, 0), uv: 'propia', pliegue: 0.5, ao: 0.85, rampa: 20});
  t.pieza('cuad', loftG([anillo(radios(poligono(4, 32.5, Math.PI / 4, 2), 64), 14), anillo(radios(poligono(4, 32.5, Math.PI / 4, 2), 64), 154)]), {matriz: M(56, 0, 0), uv: 'propia', pliegue: 0.5, ao: 0.85, rampa: 20});
  t.pieza('banda', cajaG(46.8, 46.8, 1.2), {matriz: M(56, 0, 153)});
  t.pieza('baliza', esferaG(1, 8, 6), {matriz: M(-56, 0, 189)});
  t.pieza('baliza', esferaG(1, 8, 6), {matriz: M(0, 0, 171)});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Mezquita Mohammad al-Amin (Beirut) ────────────────────────────────────────────
// 2002-2007 (Azmi Fakhuri; encargo de Rafik Hariri), estilo otomano: sala cuadrada de ≈ 50 m de lado con una gran cúpula
// azul con nervios (Ø ≈ 25 m, ≈ 48 m de altura), cuatro semicúpulas laterales y cuatro alminares de 72 m con remate
// cónico azul. Incertidumbre: planta y alturas estimadas de fotos; el patio y la plaza no se modelan.
const mezquitaAlAmin = () => {
  const g = new THREE.Group();
  const t = new Taller({
    piedra: grano('amin-pie', '#E5D8BC', 'rgba(110,90,60,A)', [8, 8], 0.7), azul: std('#4A7FB5', 0.4, 0.1), oro: oro(),
    sombra: std('#4E4637', 0.85), losa: grano('amin-losa', '#CFC6B0'), blanco: grano('amin-bla', '#F2EEE2'),
  });
  t.pieza('losa', cajaG(130, 130, 0.5), {matriz: M(0, 0, -0.5)});
  t.pieza('piedra', cajaG(54, 54, 16), {ao: 0.8, rampa: 6});
  t.pieza('blanco', cajaG(56, 56, 1.2), {matriz: M(0, 0, 16)});
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    t.pieza('piedra', cilG(13, 13, 10, 24), {matriz: M(c * 20, s * 20, 6), pliegue: 0.6});
    t.pieza('azul', cupulaG(13.2, true, 24), {matriz: M(c * 20, s * 20, 16, a), pliegue: 0.8});
    for (const d of [-9, 0, 9]) t.pieza('sombra', vanoG('mas-amin-v', 1.4, 7, 9.2, 0.4, 2), {matriz: M(c * 27.02 - s * d, s * 27.02 + c * d, 0, a + Math.PI / 2), color: '#2F281C'});
  }
  t.pieza('piedra', cilG(15.6, 15.6, 12, 32), {matriz: M(0, 0, 17.2), pliegue: 0.6, ao: 0.9});
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    t.pieza('sombra', vanoG('mas-amin-t', 0.8, 3.4, 4.6, 0.4, 0), {matriz: M(Math.cos(a) * 15.65, Math.sin(a) * 15.65, 21, a - Math.PI / 2), color: '#2F281C'});
  }
  t.pieza('azul', tornoG('mas-amin-domo', [[15.8, 0], [15.4, 3.2], [13.2, 8], [9.2, 12.4], [4.8, 15.6], [1.2, 17.4], [0.02, 17.8]], 48), {matriz: M(0, 0, 29.2), pliegue: 0.8, ao: 0.95});
  t.pieza('oro', cilG(0.3, 0.05, 5, 8), {matriz: M(0, 0, 46.5)});
  t.pieza('oro', esferaG(0.7, 10, 8), {matriz: M(0, 0, 47.4)});
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    alminar(t, 'piedra', 'azul', sx * 30, sy * 30, 0, 6, 70, 'mas-amin-m');
  }
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Torres de las Llamas, Flame Towers (Bakú) ─────────────────────────────────────
// 2012 (HOK). Tres torres en forma de llama (182, 165 y 161 m según CTBUH/Emporis; la más alta, la de uso mixto con el
// hotel Fairmont) cuya planta se estrecha en una cúspide curvada; fachada de vidrio con 10 000 LED que dibujan una
// llama de noche. Incertidumbre: planta en la base (≈ 38 × 28 m), alturas de las dos menores y la ley de cúspide,
// estimadas de fotos.
const torresLlamas = () => {
  const g = new THREE.Group();
  const muro = (clave: string) => vidrio({clave, cols: 12, filas: 8, modU: 1.6, modV: 3.7, cielo: '#B7C9D6', suelo: '#40596C', montante: '#CDD6DC', gm: 0.04, brillo: 0.75});
  const t = new Taller({
    a: muro('flame-a'), b: muro('flame-b'), c: muro('flame-c'), podio: grano('flame-pod', '#B7B0A0'), baliza: luz('#FF2A1A', 3),
  });
  const N = 96;
  const torre = (k: string, x: number, y: number, rot: number, H: number, A: number, B: number) => {
    const an: Anillo[] = [];
    const Z = 20;
    for (let i = 0; i <= Z; i++) {
      const u = i / Z;
      const z = 4 + (H - 4) * u;
      // Perfil de llama visto de frente: el ancho se cierra en una cúspide que se inclina hacia un lado.
      const a = A * Math.pow(Math.max(0.0004, 1 - Math.pow(u, 2.1)), 0.55);
      const b = B * Math.pow(Math.max(0.0004, 1 - Math.pow(u, 1.7)), 0.6);
      const f: Polar = (th) => (a * b) / Math.hypot(b * Math.cos(th), a * Math.sin(th));
      an.push(anillo(radios(f, N), z, 1, 0, 0.95 * A * Math.pow(u, 2.2), 0));
    }
    t.pieza(k, loftG(an), {matriz: M(x, y, 0, rot), uv: 'propia', pliegue: 0.5, ao: 0.82, rampa: 14});
  };
  torre('a', -62, -14, 0.5, 182, 21, 14);
  torre('b', 0, 24, 0.5, 165, 19, 14);
  torre('c', 62, -12, 0.5, 161, 19, 13);
  t.pieza('podio', cajaG(190, 90, 4), {matriz: M(0, 4, -0.1), ao: 0.8});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Atakule (Ankara) ──────────────────────────────────────────────────────────────
// 1989 (Raşit Özden). Torre de hormigón de 125 m (Wikipedia) con una cabina-mirador de dos niveles (restaurante giratorio
// bajo el mirador) que forma una esfera aplastada a ≈ 90-107 m, y una antena. Incertidumbre: radio del fuste
// (≈ 4,5 m) y cotas del mirador, estimados de fotos; el centro comercial de la base se reduce a un zócalo.
const atakule = () => {
  const g = new THREE.Group();
  const t = new Taller({
    hormigon: grano('atak-horm', '#DAD6CC', 'rgba(80,75,65,A)', [6, 6], 0.6), vidrio: std('#476177', 0.2, 0.5), blanco: std('#EFECE4', 0.5), acero: acero('#C9CED3', 0.3),
    zocalo: grano('atak-zoc', '#B9B1A0'), baliza: luz('#FF2A1A', 3),
  });
  t.pieza('zocalo', cilG(30, 30, 3, 40), {matriz: M(0, 0, -0.1), pliegue: 0.6});
  t.pieza('hormigon', tornoG('mas-atak-fuste', [[8.4, 0], [6.2, 12], [4.6, 40], [4.2, 70], [4.4, 88]], 24), {pliegue: 0.6, ao: 0.8, rampa: 20});
  // Cuerpo del mirador: lente doble (plato inferior invertido y casquete) con franja acristalada.
  t.pieza('blanco', tornoG('mas-atak-bajo', [[4.4, 88], [10, 91], [15.5, 94.5], [17, 97.5], [17.2, 100]], 40), {pliegue: 0.7});
  t.pieza('vidrio', cilG(17.2, 17.2, 5.6, 40), {matriz: M(0, 0, 100), pliegue: 0.6});
  t.pieza('blanco', tornoG('mas-atak-alto', [[17.2, 105.6], [16.4, 106.6], [11, 108.4], [4.4, 109.8], [3, 110]], 40), {pliegue: 0.7});
  t.pieza('hormigon', cilG(2.4, 1.2, 8, 16), {matriz: M(0, 0, 110), pliegue: 0.6});
  t.pieza('acero', cilG(0.7, 0.08, 7, 8), {matriz: M(0, 0, 118)});
  t.pieza('baliza', esferaG(0.45, 8, 6), {matriz: M(0, 0, 125)});
  return normalizar(t.volcar(g), {tipo: 'torre'});
};

// ── Torre de televisión de Taskent (Taskent) ──────────────────────────────────────
// 1985 (Valentín Parfinovich y otros). 375 m (Wikipedia): fuste de hormigón armado de dos cuerpos, un gran cuerpo
// acristalado a ≈ 97 m y un mirador doble a ≈ 100-110 m, y una antena de acero de ≈ 90 m. Incertidumbre: el perfil del
// fuste (≈ 12 m de diámetro en la base y ≈ 6 m arriba), las cotas del cuerpo mayor y el mirador, estimadas de fotos.
const torreTvTaskent = () => {
  const g = new THREE.Group();
  const t = new Taller({
    hormigon: grano('tash-horm', '#DAD8D0', 'rgba(80,75,65,A)', [7, 7], 0.6), vidrio: std('#3F5A6F', 0.2, 0.5), blanco: std('#EFECE4', 0.5), acero: acero('#C9CED3', 0.3),
    zocalo: grano('tash-zoc', '#B6AE9C'), baliza: luz('#FF2A1A', 3),
  });
  t.pieza('zocalo', cilG(34, 34, 2.4, 40), {matriz: M(0, 0, -0.1), pliegue: 0.6});
  // Fuste: patas de trípode en la base que se funden en el cuerpo, luego fuste.
  t.pieza('hormigon', tornoG('mas-tash-fuste', [[16, 0], [10, 14], [7.6, 60], [6.4, 140], [5.8, 255]], 28), {pliegue: 0.6, ao: 0.8, rampa: 24});
  // Cuerpos: cuerpo bajo (restaurante) a ≈ 97 m y mirador alto.
  t.pieza('blanco', tornoG('mas-tash-p1', [[7, 252], [16, 258], [22, 264], [22, 270]], 32), {pliegue: 0.7});
  t.pieza('vidrio', cilG(22, 22, 8, 40), {matriz: M(0, 0, 270), pliegue: 0.6});
  t.pieza('blanco', tornoG('mas-tash-p2', [[22, 278], [20, 279.6], [12, 283], [6, 285]], 32), {pliegue: 0.7});
  t.pieza('hormigon', cilG(4.6, 3, 22, 20), {matriz: M(0, 0, 285), pliegue: 0.6});
  t.pieza('blanco', cilG(7.4, 7.4, 1.6, 24), {matriz: M(0, 0, 300), pliegue: 0.6});
  t.pieza('acero', cilG(2.8, 0.25, 75, 12), {matriz: M(0, 0, 301.6), pliegue: 0.6});
  t.pieza('baliza', esferaG(0.8, 8, 6), {matriz: M(0, 0, 375)});
  return normalizar(t.volcar(g), {tipo: 'torre'});
};

// ── Centro Internacional de Conferencias Kenyatta, KICC (Nairobi) ─────────────────
// 1973 (Karl Henrik Nøstvik). Torre cilíndrica de 105 m (Wikipedia: 28 plantas) con helipuerto en lo alto, y el
// edificio de conferencias de planta circular con cubierta cónica (anfiteatro de 5 000 plazas) a su lado. Incertidumbre:
// diámetro de la torre (≈ 20 m), diámetro de la sala (≈ 60 m) y altura de su cubierta, estimados de fotos.
const kicc = () => {
  const g = new THREE.Group();
  const t = new Taller({
    muro: grano('kicc-muro', '#C9C3B4', 'rgba(70,65,55,A)', [7, 7], 0.7), vidrio: std('#4C6475', 0.25, 0.4), blanco: grano('kicc-bla', '#EDEAE0'),
    cobre: std('#7C8A7E', 0.5, 0.3), losa: grano('kicc-losa', '#B5AD9B'), baliza: luz('#FF2A1A', 3), banda: std('#8E8978', 0.7),
  });
  t.pieza('losa', cajaG(130, 100, 0.6), {matriz: M(0, 0, -0.6)});
  // Torre: cilindro con bandas de ventanas, remate con anillo y helipuerto.
  const tx = -26;
  t.pieza('muro', cilG(10, 10, 99, 40), {matriz: M(tx, 0, 0), pliegue: 0.6, ao: 0.82, rampa: 12});
  for (let k = 0; k < 24; k++) t.pieza('vidrio', cilG(10.06, 10.06, 1.8, 40), {matriz: M(tx, 0, 3 + k * 3.9), pliegue: 0.6, ao: 1});
  t.pieza('blanco', cilG(10.4, 12.4, 3, 40), {matriz: M(tx, 0, 99), pliegue: 0.6});
  t.pieza('blanco', cilG(12.4, 12.4, 1.4, 40), {matriz: M(tx, 0, 102), pliegue: 0.6});
  t.pieza('banda', cilG(10.6, 10.6, 1.2, 40), {matriz: M(tx, 0, 103.4), pliegue: 0.6});
  t.pieza('baliza', esferaG(0.8, 8, 6), {matriz: M(tx, 0, 105.5)});
  // Sala de conferencias: tambor y gran cubierta cónica a ≈ 30°.
  t.pieza('blanco', cilG(30, 30, 9, 56), {matriz: M(24, 0, 0), pliegue: 0.6, ao: 0.82});
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    t.pieza('vidrio', cajaG(1.8, 0.4, 6), {matriz: M(24 + Math.cos(a) * 30.05, Math.sin(a) * 30.05, 1.4, a + Math.PI / 2)});
  }
  t.pieza('cobre', tornoG('mas-kicc-cono', [[33, 8.6], [31, 10], [17, 18.4], [6, 24], [1.6, 26.4], [0.04, 27]], 56), {matriz: M(24, 0, 0), pliegue: 0.6, ao: 0.95});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Torre Hillbrow (Johannesburgo) ────────────────────────────────────────────────
// 1971 (JMB Tower / Telkom Tower), 269 m (Wikipedia): fuste de hormigón armado con una gran cabina de antenas y
// restaurante (hoy sin uso) a ≈ 160-190 m y una antena a ≈ 269 m. Incertidumbre: perfil del fuste (≈ 16 m en la base,
// ≈ 7 m arriba), tamaño y cota de la cabina, estimados de fotos.
const torreHillbrow = () => {
  const g = new THREE.Group();
  const t = new Taller({
    hormigon: grano('hill-horm', '#D6D2C8', 'rgba(80,75,65,A)', [7, 7], 0.65), vidrio: std('#4D6377', 0.25, 0.4), blanco: std('#EDEAE0', 0.5),
    rojo: grano('hill-rojo', '#C23A2B', 'rgba(255,255,255,A)', [4, 4], 0.5), acero: acero('#C9CED3', 0.3), zocalo: grano('hill-zoc', '#B1A995'), baliza: luz('#FF2A1A', 3),
  });
  t.pieza('zocalo', cilG(30, 30, 2, 40), {matriz: M(0, 0, -0.1), pliegue: 0.6});
  t.pieza('hormigon', tornoG('mas-hill-fuste', [[9, 0], [6.8, 20], [5.6, 100], [4.8, 180]], 24), {pliegue: 0.6, ao: 0.8, rampa: 24});
  // Cabina principal: tronco invertido, banda acristalada y cubierta, con anillo de antenas.
  t.pieza('blanco', tornoG('mas-hill-c1', [[4.8, 176], [10, 180], [18, 184], [19, 188]], 36), {pliegue: 0.7});
  t.pieza('vidrio', cilG(19, 19, 7, 40), {matriz: M(0, 0, 188), pliegue: 0.6});
  t.pieza('blanco', tornoG('mas-hill-c2', [[19, 195], [18.4, 196.4], [11, 199], [4.4, 200.4]], 36), {pliegue: 0.7});
  t.pieza('hormigon', cilG(4.4, 2.8, 24, 18), {matriz: M(0, 0, 200.4), pliegue: 0.6});
  for (const z of [212, 232]) t.pieza('rojo', cilG(3.6, 3.6, 4, 18), {matriz: M(0, 0, z), pliegue: 0.6});
  t.pieza('acero', cilG(1.8, 0.2, 44, 12), {matriz: M(0, 0, 225), pliegue: 0.6});
  t.pieza('baliza', esferaG(0.7, 8, 6), {matriz: M(0, 0, 269)});
  return normalizar(t.volcar(g), {tipo: 'torre'});
};

// ── Mezquita Hassan II (Casablanca) ───────────────────────────────────────────────
// 1993 (Michel Pinseau). Alminar de 210 m (Wikipedia; el más alto del mundo hasta 2019), de sección cuadrada de ≈ 25 m de
// lado, con azulejo verde y piedra, un haz láser hacia La Meca desde la cima y, junto a él, la sala de oraciones de
// 200 × 100 m con cubierta de tejas verdes que se abre y se cierra, sobre una terraza a pie de océano. Incertidumbre:
// ancho de la sala (≈ 90 m), altura de la nave (≈ 55 m) y reparto de los arcos del alminar, estimados de planos.
const mezquitaHassanII = () => {
  const g = new THREE.Group();
  const t = new Taller({
    piedra: grano('h2-pie', '#E6DBC5', 'rgba(110,95,70,A)', [8, 8], 0.65), verde: grano('h2-verde', '#2F7F62', 'rgba(255,255,255,A)', [4, 4], 0.45),
    sombra: std('#4C4435', 0.85), losa: grano('h2-losa', '#CFC7B3'), oro: oro(), azulejo: std('#2A8C72', 0.4), baliza: luz('#7CFFB2', 3), agua: agua(),
  });
  t.pieza('losa', cajaG(260, 190, 2), {matriz: M(0, 0, -2)});
  t.pieza('losa', cajaG(230, 150, 4), {matriz: M(0, 0, 0), ao: 0.8});
  // Sala de oraciones (eje largo en x, alminar en el extremo noroeste).
  t.pieza('piedra', cajaG(150, 90, 38), {matriz: M(10, 0, 4), ao: 0.78, rampa: 10});
  for (let i = 0; i < 18; i++) for (const s of [-1, 1]) t.pieza('sombra', vanoG('mas-h2-v', 1.8, 12, 15, 0.4, 0), {matriz: M(-60 + i * 7.6, s * 45.05, 6), color: '#3F382B'});
  t.pieza('verde', extruirG('mas-h2-cub', [[-45, 0], [45, 0], [38, 4], [-38, 4]], 150, 0), {matriz: M(10, 0, 42, Math.PI / 2), uv: 'caja'});
  t.pieza('piedra', cajaG(156, 96, 1.6), {matriz: M(10, 0, 42)});
  t.pieza('verde', loftG([anilloRect(-60, 80, -34, 34, 43.6, 4), anilloRect(-48, 68, -22, 22, 49, 4)]), {uv: 'propia', pliegue: 0.3});
  // Alminar de 210 m: fuste cuadrado, lintel, linterna y remate.
  const ax = -88;
  const ay = 52;
  const lado = (z: number) => 12.6 - 1.4 * (z / 180);
  const an: Anillo[] = [];
  for (let k = 0; k <= 6; k++) {
    const z = 4 + (176 * k) / 6;
    an.push(anilloRect(-lado(z), lado(z), -lado(z), lado(z), z, 4));
  }
  t.pieza('piedra', loftG(an), {matriz: M(ax, ay, 0), uv: 'propia', pliegue: 0.4, ao: 0.82, rampa: 20});
  for (const z of [30, 70, 110, 150]) {
    t.pieza('verde', cajaG(2 * lado(z) + 0.8, 2 * lado(z) + 0.8, 2.2), {matriz: M(ax, ay, z)});
    for (let k = 0; k < 4; k++) t.pieza('sombra', vanoG('mas-h2-m', 2.2, 5, 7, 0.4, 0), {matriz: M(ax + Math.sin(k * Math.PI / 2) * (lado(z) + 0.05), ay - Math.cos(k * Math.PI / 2) * (lado(z) + 0.05), z + 4, k * Math.PI / 2), color: '#3F382B'});
  }
  t.pieza('verde', cajaG(2 * lado(180) + 1.6, 2 * lado(180) + 1.6, 6), {matriz: M(ax, ay, 176)});
  t.pieza('piedra', cajaG(2 * 8.2, 2 * 8.2, 14), {matriz: M(ax, ay, 182)});
  t.pieza('verde', cajaG(2 * 8.8, 2 * 8.8, 1.4), {matriz: M(ax, ay, 196)});
  t.pieza('oro', tornoG('mas-h2-top', [[5, 197.4], [3.4, 199], [1.5, 203], [0.4, 207], [0.04, 209]], 12), {matriz: M(ax, ay, 0), pliegue: 0.7});
  t.pieza('baliza', cilG(0.12, 0.05, 6, 6), {matriz: M(ax, ay, 204)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Monumento a los Mártires, Maqam Echahid (Argel) ───────────────────────────────
// 1982 (Marian Konieczny, Polonia). 92 m (Wikipedia: 92 m; «la altura de 92 m»): tres hojas de palma de hormigón armado
// que se curvan hacia el eje y se cierran en la cima, con la llama eterna al centro y el museo bajo la plataforma.
// Incertidumbre: curva de cada hoja (aquí un lente de ≈ 18 m de ancho en la base que se afila) y radio de la corona,
// estimados de fotos.
const maqamEchahid = () => {
  const g = new THREE.Group();
  const t = new Taller({
    hormigon: grano('maqam-horm', '#DDD7C9', 'rgba(80,75,65,A)', [8, 8], 0.65), losa: grano('maqam-losa', '#C2BAA6'), oro: oro(), museo: grano('maqam-mus', '#B8B1A0'),
    llama: luz('#FF8A2A', 2),
  });
  t.pieza('losa', cajaG(110, 110, 0.6), {matriz: M(0, 0, -0.6)});
  t.pieza('museo', cilG(36, 34, 6, 48), {pliegue: 0.6, ao: 0.8});
  t.pieza('losa', cilG(30, 30, 1, 48), {matriz: M(0, 0, 6)});
  const N = 48;
  const H = 92;
  for (let k = 0; k < 3; k++) {
    const fi = (k * 2 * Math.PI) / 3 + Math.PI / 2;
    const an: Anillo[] = [];
    for (let i = 0; i <= 18; i++) {
      const u = i / 18;
      const z = 6.4 + (H - 6.4) * u;
      const rho = 17 * Math.pow(1 - u, 1.05) + 1.0;
      const a = 13 * Math.pow(1 - u, 0.5) + 0.25;
      const b = 2.4 + 0.6 * (1 - u);
      an.push(anillo(radios(superelipse(a, b, 2), N), z, 1, fi + Math.PI / 2, Math.cos(fi) * rho, Math.sin(fi) * rho));
    }
    t.pieza('hormigon', loftG(an), {uv: 'propia', pliegue: 0.5, ao: 0.85, rampa: 20});
  }
  t.pieza('llama', tornoG('mas-maqam-llama', [[0.01, 7], [1.6, 7.6], [2, 10.4], [1.2, 13.4], [0.01, 15.6]], 12), {pliegue: 0.7});
  t.pieza('oro', cilG(3, 3, 0.5, 20), {matriz: M(0, 0, 7)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Gran Mezquita de Argel, Djamaa el Djazaïr (Argel) ─────────────────────────────
// 2019 (CSCEC / KSP Jürgen Engel). Alminar de 265 m (el más alto del mundo; 43 plantas), de sección cuadrada que se afila,
// con una linterna de cristal y un cono dorado en lo alto; la sala de oraciones de ≈ 20 000 m² con una cúpula principal de
// Ø 50 m (≈ 70 m de altura interior) y un patio. Incertidumbre: lados y retranqueos del alminar (≈ 22 m en la base,
// ≈ 14 m arriba), planta de la sala y diámetro de la cúpula, estimados de fotos y planos publicados.
const granMezquitaArgel = () => {
  const g = new THREE.Group();
  const t = new Taller({
    piedra: grano('arg-pie', '#EFE9DC', 'rgba(100,90,70,A)', [8, 8], 0.6), vidrio: vidrio({clave: 'arg-m', cols: 6, filas: 10, modU: 3.5, modV: 6, cielo: '#C9D3DA', suelo: '#586A77', montante: '#E3E6E8', forjado: 0.15, colorForjado: '#EFEFEF'}),
    cupula: grano('arg-cup', '#F2EEE3', 'rgba(90,80,70,A)', [6, 6], 0.45, 5), losa: grano('arg-losa', '#D6CFBE'), oro: oro(), baliza: luz('#FF2A1A', 3),
    sombra: std('#6C655A', 0.85), agua: agua(),
  });
  t.pieza('losa', cajaG(360, 260, 1.2), {matriz: M(0, 0, -1.2)});
  t.pieza('losa', cajaG(310, 200, 3), {ao: 0.8});
  // Sala de oraciones, con la gran cúpula, y galerías laterales.
  t.pieza('piedra', cajaG(160, 100, 26), {matriz: M(0, 40, 3), ao: 0.8, rampa: 8});
  t.pieza('piedra', cajaG(164, 104, 1.4), {matriz: M(0, 40, 29)});
  t.pieza('piedra', cilG(26, 26, 14, 40), {matriz: M(0, 40, 30.4), pliegue: 0.6});
  t.pieza('cupula', tornoG('mas-arg-domo', [[26, 0], [25, 6], [21, 14], [14, 21], [6, 26], [0.5, 28]], 56), {matriz: M(0, 40, 44.4), pliegue: 0.8, ao: 0.95});
  t.pieza('oro', cilG(0.4, 0.05, 7, 8), {matriz: M(0, 40, 72)});
  for (const [x, y] of [[-50, 40], [50, 40], [-50, 62], [50, 62], [-50, 18], [50, 18]]) {
    t.pieza('piedra', cilG(10, 10, 6, 24), {matriz: M(x, y, 30.4), pliegue: 0.6});
    t.pieza('cupula', tornoG('mas-arg-d2', [[10, 0], [9.4, 3], [7, 7], [3.4, 10.4], [0.4, 12]], 32), {matriz: M(x, y, 36.4), pliegue: 0.8});
  }
  for (let i = 0; i < 20; i++) for (const s of [-1, 1]) t.pieza('sombra', vanoG('mas-arg-v', 2, 9, 12, 0.4, 0), {matriz: M(-76 + i * 8, 40 + s * 50.05, 6), color: '#4C463C'});
  // Galerías del patio y espejo de agua.
  for (const s of [-1, 1]) t.pieza('piedra', cajaG(14, 150, 12), {matriz: M(s * 90, -45, 3), ao: 0.82});
  t.pieza('piedra', cajaG(160, 14, 12), {matriz: M(0, -112, 3), ao: 0.82});
  t.pieza('agua', cajaG(120, 40, 0.1), {matriz: M(0, -20, 3)});
  // Alminar de 265 m al sureste del patio: fuste cuadrado que se afila, bandas de vidrio y cono dorado.
  const lado = (z: number) => 11 - 3.4 * (z / 230);
  const an: Anillo[] = [];
  for (let k = 0; k <= 10; k++) {
    const z = 4 + (226 * k) / 10;
    an.push(anilloRect(-lado(z), lado(z), -lado(z), lado(z), z, 4));
  }
  const ax = -90;
  const ay = -84;
  t.pieza('piedra', loftG(an), {matriz: M(ax, ay, 0), uv: 'propia', pliegue: 0.4, ao: 0.82, rampa: 20});
  for (const z of [60, 120, 180]) t.pieza('vidrio', cajaG(2 * lado(z) + 0.6, 2 * lado(z) + 0.6, 8), {matriz: M(ax, ay, z), ao: 1});
  t.pieza('piedra', cajaG(2 * lado(230) + 1.4, 2 * lado(230) + 1.4, 4), {matriz: M(ax, ay, 230)});
  t.pieza('vidrio', cilG(6.6, 6.6, 14, 20), {matriz: M(ax, ay, 234), pliegue: 0.6});
  t.pieza('oro', tornoG('mas-arg-min', [[6.8, 248], [5.2, 252], [3, 257], [1.2, 262], [0.1, 265]], 16), {matriz: M(ax, ay, 0), pliegue: 0.7});
  t.pieza('baliza', esferaG(0.8, 8, 6), {matriz: M(ax, ay, 265)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Palacio Darul Aman (Kabul) ────────────────────────────────────────────────────
// 1923-1925 (rey Amanulá Jan; arquitectos alemanes y franceses, Walter Harten). Palacio neoclásico de tres plantas con una torre central, en
// la colina de Darul Aman, de ≈ 30 m de alto (el bloque) y cubiertas de mansarda; hoy en rehabilitación tras los daños de 1969-1992.
// Incertidumbre: huella (≈ 110 × 50 m), altura de la torre (≈ 38 m) y reparto de ventanas, estimados de fotos; la posición ±30 m es la
// de OSM/Wikidata contrastada en el catálogo de ciudades.
const palacioDarulAman = () => {
  const g = new THREE.Group();
  const t = new Taller({
    muro: grano('dar-muro', '#D8CDB4', 'rgba(100,85,60,A)', [8, 8], 0.8), techo: std('#6C5F55', 0.55), sombra: std('#4D4338', 0.85), blanco: grano('dar-bla', '#EDE6D4'),
    losa: grano('dar-losa', '#BDB19A'), cobre: std('#7E8A72', 0.5, 0.3), oro: oro(),
  });
  t.pieza('losa', cajaG(160, 100, 0.5), {matriz: M(0, 0, -0.5)});
  t.pieza('muro', cajaG(110, 36, 22), {ao: 0.78, rampa: 8});
  for (const s of [-1, 1]) t.pieza('muro', cajaG(26, 50, 22), {matriz: M(s * 42, -4, 0), ao: 0.8});
  t.pieza('blanco', cajaG(112, 38, 1.2), {matriz: M(0, 0, 22)});
  for (const s of [-1, 1]) for (let i = 0; i < 14; i++) {
    t.pieza('sombra', vanoG('mas-dar-v', 1.0, 3.4, 4.8, 0.3, 0), {matriz: M(-48 + i * 7.4, s * 18.05, 3), color: '#34291F'});
    t.pieza('sombra', vanoG('mas-dar-w', 1.0, 3.4, 4.8, 0.3, 0), {matriz: M(-48 + i * 7.4, s * 18.05, 12), color: '#34291F'});
  }
  t.pieza('techo', loftG([anilloRect(-56, 56, -19, 19, 23.2, 4), anilloRect(-50, 50, -13, 13, 29, 4), anilloRect(-44, 44, -7, 7, 30, 4)], true, true), {uv: 'propia', pliegue: 0.2});
  for (const s of [-1, 1]) t.pieza('techo', loftG([anilloRect(s * 42 - 14, s * 42 + 14, -29, 21, 23.2, 4), anilloRect(s * 42 - 9, s * 42 + 9, -23, 15, 29, 4), anilloRect(s * 42 - 4, s * 42 + 4, -14, 6, 30, 4)], true, true), {uv: 'propia', pliegue: 0.2});
  // Pórtico central y torre con reloj y cúpula de cobre.
  hilera(t, 'blanco', -12, -21.6, 12, -21.6, 6, 0, 18, 1.0);
  t.pieza('blanco', cajaG(30, 6, 1.4), {matriz: M(0, -19.4, 18)});
  t.pieza('muro', cajaG(20, 20, 18), {matriz: M(0, 0, 23.2), ao: 0.9});
  t.pieza('blanco', cajaG(22, 22, 1.2), {matriz: M(0, 0, 41)});
  t.pieza('cobre', tornoG('mas-dar-cup', [[8, 42.2], [7.6, 46], [5, 50], [2, 53], [0.3, 54.5]], 16), {pliegue: 0.6});
  t.pieza('oro', cilG(0.2, 0.05, 3, 5), {matriz: M(0, 0, 54.4)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Gran Mezquita de los Omeyas (Damasco) ─────────────────────────────────────────
// 705-715 (califa al-Walid I), sobre un templo romano y una basílica de San Juan Bautista. Patio de ≈ 157 × 100 m rodeado de pórticos
// y sala de oraciones al sur de ≈ 136 × 37 m con tejado a dos aguas y un crucero central con la Cúpula del Águila (≈ 36 m); tres alminares:
// el de Jesús (sureste, ≈ 77 m), el de la Novia (norte) y el de Qaitbay (oeste, ≈ 61 m); la Cúpula del Tesoro sobre columnas en el patio.
// Incertidumbre: planta (≈ 157 × 97 m), altura del pórtico y alminares, estimados de planos y fotos.
const mezquitaOmeya = () => {
  const g = new THREE.Group();
  const t = new Taller({
    piedra: grano('omeya-pie', '#DCD2B8', 'rgba(100,85,60,A)', [8, 8], 0.8), plomo: std('#8A8F91', 0.5, 0.3), sombra: std('#4A4034', 0.85), losa: grano('omeya-losa', '#CFC6AE'),
    oro: oro(), marmol: grano('omeya-marm', '#EFEBE0'),
  });
  t.pieza('losa', cajaG(200, 150, 0.5), {matriz: M(0, 0, -0.5)});
  t.pieza('losa', cajaG(160, 100, 0.8), {ao: 1});
  // Sala de oraciones al sur (y −) con su gran techo a dos aguas y crucero con cúpula; pórticos en los otros tres lados.
  t.pieza('piedra', cajaG(136, 37, 18), {matriz: M(0, -32, 0.8), ao: 0.78, rampa: 6});
  t.pieza('plomo', extruirG('mas-omeya-cub', [[-18, 0], [18, 0], [0, 10]], 136, 0), {matriz: M(0, -32, 18.8, Math.PI / 2), uv: 'caja'});
  t.pieza('piedra', cilG(10, 10, 10, 20), {matriz: M(0, -32, 28.8), pliegue: 0.6});
  t.pieza('plomo', tornoG('mas-omeya-aguila', [[10.4, 38.8], [10, 41], [7.4, 45], [3.4, 48], [0.6, 49.6]], 28), {pliegue: 0.7});
  for (let i = 0; i < 22; i++) t.pieza('sombra', vanoG('mas-omeya-a', 1.6, 5, 7, 0.4, 0), {matriz: M(-65 + i * 6, -14.05, 3), color: '#33291D'});
  for (const [cx, cy, w, d] of [[-72, 15, 6, 52], [72, 15, 6, 52], [0, 44, 156, 6]]) {
    t.pieza('piedra', cajaG(w, d, 9), {matriz: M(cx, cy, 0.8), ao: 0.82});
    t.pieza('plomo', cajaG(w + 0.6, d + 0.6, 0.6), {matriz: M(cx, cy, 9.8)});
  }
  for (let i = 0; i < 24; i++) t.pieza('sombra', vanoG('mas-omeya-p', 1.4, 3.6, 5.2, 0.4, 0), {matriz: M(-68 + i * 6, 41.05, 2.5), color: '#33291D'});
  // Cúpula del Tesoro (sobre ocho columnas) en el patio, y tres alminares.
  for (let k = 0; k < 8; k++) t.pieza('marmol', cilG(0.45, 0.4, 5, 8), {matriz: M(-40 + Math.cos(k * Math.PI / 4) * 3, 18 + Math.sin(k * Math.PI / 4) * 3, 0.8), pliegue: 0.6});
  t.pieza('plomo', cupulaG(3.6, false, 16), {matriz: M(-40, 18, 5.8), pliegue: 0.8});
  const minarete = (x: number, y: number, h: number, ancho: number) => {
    t.pieza('piedra', cajaG(ancho, ancho, h * 0.5), {matriz: M(x, y, 0.8), ao: 0.82});
    t.pieza('marmol', cilG(ancho * 0.36, ancho * 0.3, h * 0.28, 16), {matriz: M(x, y, 0.8 + h * 0.5), pliegue: 0.6});
    t.pieza('piedra', cilG(ancho * 0.55, ancho * 0.55, 0.8, 16), {matriz: M(x, y, 0.8 + h * 0.78)});
    t.pieza('marmol', cilG(ancho * 0.28, ancho * 0.24, h * 0.14, 16), {matriz: M(x, y, 0.8 + h * 0.78 + 0.8), pliegue: 0.6});
    t.pieza('plomo', tornoG(`mas-omeya-m${ancho}`, [[ancho * 0.32, 0], [ancho * 0.3, 0.8], [ancho * 0.12, ancho * 0.6], [0.02, ancho * 0.95]], 12), {matriz: M(x, y, 0.8 + h * 0.92), pliegue: 0.7});
    t.pieza('oro', cilG(0.12, 0.04, 2, 5), {matriz: M(x, y, 0.8 + h * 0.92 + ancho * 0.9)});
  };
  minarete(60, -14, 77, 7);
  minarete(-12, 44, 70, 6.4);
  minarete(-72, -12, 61, 6.4);
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Teatro romano de Ammán (Ammán) ────────────────────────────────────────────────
// Hacia 169-177 d. C. (Antonino Pío), tallado en la ladera norte del Yebel Yauhar: graderío (cavea) en semicírculo de ≈ 100 m de ancho y 33 filas
// repartidas en tres sectores, para unos 6 000 espectadores (Wikipedia), y escena (frons scaenae) de ≈ 40 m, hoy en ruinas parciales,
// con el Odeón al lado. Incertidumbre: radio (≈ 50 m), número de filas y la columnata de la escena (columnas esquemáticas de ≈ 12 m), estimados
// de planos; el graderío mira al norte y se apoya en la ladera (usa el terreno 3D).
const teatroAmman = () => {
  const g = new THREE.Group();
  const t = new Taller({
    piedra: grano('amm-pie', '#D3C4A0', 'rgba(100,80,50,A)', [8, 8], 0.9), claro: grano('amm-claro', '#E1D4B0', 'rgba(100,80,50,A)', [8, 8], 0.85), sombra: std('#5A4B38', 0.85),
    losa: grano('amm-losa', '#BFAF8C'),
  });
  t.pieza('losa', cajaG(140, 110, 0.4), {matriz: M(0, 8, -0.4)});
  // Graderío: 33 filas como semicoronas que suben hacia el sur (y −): la orquesta de Ø 24 m al centro, la escena al norte.
  const semicorona = (r0: number, r1: number, h: number) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, r1, Math.PI, 2 * Math.PI, false);
    s.absarc(0, 0, r0, 2 * Math.PI, Math.PI, true);
    return new THREE.ExtrudeGeometry(s, {depth: h, bevelEnabled: false, curveSegments: 40});
  };
  const filas = 33;
  for (let i = 0; i < filas; i++) {
    const r0 = 14 + i * 1.1;
    const alto = 0.52 * (i + 1);
    t.pieza(i % 11 === 10 ? 'claro' : 'piedra', semicorona(r0, r0 + 1.1, alto), {matriz: M(0, 0, 0), uv: 'caja', ao: 0.9, rampa: 3});
  }
  t.pieza('claro', semicorona(14, 15, 0.3), {matriz: M(0, 0, 0)});
  // Dos escaleras radiales entre sectores y los dos vomitoria laterales.
  for (const a of [-0.5, 0.5]) t.pieza('claro', cajaG(1.4, 22, 14).clone().translate(0, -9, 0), {matriz: M(Math.sin(a) * 8, 0, 0, a), ao: 1});
  // Escena: fachada de dos pisos con nichos y columnas, sobre un pódium bajo.
  t.pieza('piedra', cajaG(48, 6, 3), {matriz: M(0, 21, 0), ao: 0.85});
  t.pieza('piedra', cajaG(46, 4, 11), {matriz: M(0, 23, 3), ao: 0.85});
  for (let i = 0; i < 9; i++) t.pieza('sombra', vanoG('mas-amm-n', 1.2, 4.5, 6.2, 0.4, 0), {matriz: M(-20 + i * 5, 20.9, 3.4), color: '#40362A'});
  hilera(t, 'claro', -22, 19, 22, 19, 10, 3, 11, 0.55);
  t.pieza('claro', cajaG(48, 3, 1), {matriz: M(0, 19, 14)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Teatro Nacional de Nigeria (Lagos) ────────────────────────────────────────────
// 1973-1976 (Bulgarian Technoexportstroy, Bulgaria). Gran edificio de forma de gorra militar: sala principal de 5 000 plazas bajo una cúpula
// elíptica rodeada por un anillo ancho (la visera) sobre un cuerpo bajo; ≈ 31 m de alto y ≈ 150 m de diámetro de visera (Wikipedia). Incertidumbre:
// diámetros del anillo y de la cúpula, y altura (≈ 31 m a la cima de la cúpula), estimados de fotos; los cuerpos anexos no se modelan.
const teatroNacionalLagos = () => {
  const g = new THREE.Group();
  const t = new Taller({
    horm: grano('lag-horm', '#D9D3C4', 'rgba(80,75,65,A)', [8, 8], 0.7), cupula: grano('lag-cup', '#C7CCD0', 'rgba(60,65,70,A)', [6, 6], 0.5, 3), vidrio: std('#445E70', 0.2, 0.5),
    losa: grano('lag-losa', '#BDB6A5'), sombra: std('#3F3A33', 0.9),
  });
  t.pieza('losa', cajaG(200, 170, 0.5), {matriz: M(0, 0, -0.5)});
  t.pieza('horm', cilG(48, 52, 9, 56), {pliegue: 0.6, ao: 0.78, rampa: 6});
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    t.pieza('vidrio', cajaG(2.4, 0.4, 5), {matriz: M(Math.cos(a) * 52.05, Math.sin(a) * 52.05, 2, a + Math.PI / 2)});
  }
  t.pieza('horm', tornoG('mas-lag-visera', [[30, 9], [44, 9.4], [58, 10.4], [74, 11.4], [76, 12.2], [60, 14], [44, 15.4], [34, 16.4]], 56), {pliegue: 0.6});
  t.pieza('horm', cilG(32, 32, 6, 56), {matriz: M(0, 0, 10), pliegue: 0.6});
  t.pieza('cupula', tornoG('mas-lag-cup', [[32, 16], [31, 19], [26, 24], [18, 28], [9, 30.2], [0.5, 31]], 48), {pliegue: 0.8, ao: 0.95});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Torre de Limete (Kinsasa) ─────────────────────────────────────────────────────
// Años 1970 (régimen de Mobutu, «Tour de l'Échangeur de Limete»). Torre de hormigón de unos 210 m (el edificio más alto de la RDC), un fuste de sección
// circular con un mirador troncocónico en lo alto y una antena. Incertidumbre: altura (≈ 210 m según la ficha del catálogo, ±15 %), perfil del fuste y
// cota del mirador, estimados de fotos; la posición es la del catálogo de ciudades, ±600 m: sin contrastar con OSM.
const torreLimete = () => {
  const g = new THREE.Group();
  const t = new Taller({
    horm: grano('lim-horm', '#CFCBC0', 'rgba(70,65,55,A)', [8, 8], 0.7), blanco: std('#E8E5DC', 0.5), vidrio: std('#3F5568', 0.2, 0.5), antena: acero('#C9CED3', 0.3),
    zocalo: grano('lim-zoc', '#B1AA98'), rojo: std('#B93A2B', 0.5), baliza: luz('#FF2A1A', 3),
  });
  t.pieza('zocalo', cilG(26, 26, 2, 36), {matriz: M(0, 0, -0.1)});
  t.pieza('horm', tornoG('mas-lim-fuste', [[8.4, 2], [6.2, 30], [5.2, 120], [4.8, 168]], 24), {pliegue: 0.6, ao: 0.8, rampa: 24});
  t.pieza('blanco', tornoG('mas-lim-p1', [[4.8, 166], [10, 170], [16, 174], [17, 176]], 32), {pliegue: 0.7});
  t.pieza('vidrio', cilG(17, 17, 6, 36), {matriz: M(0, 0, 176), pliegue: 0.6});
  t.pieza('blanco', tornoG('mas-lim-p2', [[17, 182], [14, 184], [7, 186], [3, 187]], 32), {pliegue: 0.7});
  t.pieza('horm', cilG(3, 2, 18, 14), {matriz: M(0, 0, 187), pliegue: 0.6});
  t.pieza('antena', cilG(1.4, 0.15, 8, 8), {matriz: M(0, 0, 205)});
  for (const z of [192, 200]) t.pieza('rojo', cilG(3.3, 3.3, 3, 14), {matriz: M(0, 0, z), pliegue: 0.6});
  t.pieza('baliza', esferaG(0.6, 8, 6), {matriz: M(0, 0, 213)});
  return normalizar(t.volcar(g), {tipo: 'torre'});
};

// ── Castillo de Buena Esperanza (Ciudad del Cabo) ─────────────────────────────────
// 1666-1679 (Compañía Neerlandesa de las Indias Orientales). El edificio colonial más antiguo de Sudáfrica: fortaleza pentagonal de estrella con cinco
// baluartes (Leerdam, Buren, Katzenellenbogen, Nassau y Oranje), ≈ 175 m entre baluartes, muros de ≈ 10 m (Wikipedia: «muros de 10 m»), un patio con edificios
// blancos al estilo del Cabo y la torre de la campana sobre la puerta (≈ 20 m); foso exterior. Incertidumbre: radio de los baluartes y distribución de los
// edificios del patio, estimados de planos; el foso y el contrafoso se reducen a una losa.
const castilloBuenaEsperanza = () => {
  const g = new THREE.Group();
  const t = new Taller({
    muro: grano('cabo-muro', '#A89B84', 'rgba(60,50,35,A)', [10, 10], 0.9), blanco: grano('cabo-bla', '#F1ECDF', 'rgba(90,85,70,A)', [6, 6], 0.8), techo: std('#6E5A4C', 0.6), losa: grano('cabo-losa', '#BDB293'),
    foso: agua(), sombra: std('#3F362B', 0.85), arco: std('#4A3F31', 0.85),
  });
  t.pieza('losa', cajaG(230, 230, 0.5), {matriz: M(0, 0, -0.5)});
  // Perímetro: pentágono con cinco baluartes en punta de flecha.
  const P: P2[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
    const cx = Math.cos(a) * 62;
    const cy = Math.sin(a) * 62;
    const b = a;
    // Baluarte: rombo hacia afuera (cuatro puntos).
    P.push([cx + Math.cos(b - 1.55) * 16, cy + Math.sin(b - 1.55) * 16], [cx + Math.cos(b) * 34, cy + Math.sin(b) * 34], [cx + Math.cos(b + 1.55) * 16, cy + Math.sin(b + 1.55) * 16]);
    const c = a + Math.PI / 5;
    P.push([Math.cos(c) * 52, Math.sin(c) * 52]);
  }
  const forma = new THREE.Shape(P.map(([x, y]) => new THREE.Vector2(x, y)));
  const hueco = new THREE.Path(P.map(([x, y]) => new THREE.Vector2(x * 0.9, y * 0.9)).reverse());
  forma.holes.push(hueco);
  t.pieza('muro', new THREE.ExtrudeGeometry(forma, {depth: 10, bevelEnabled: false}), {uv: 'caja', ao: 0.8, rampa: 6});
  t.pieza('muro', new THREE.ExtrudeGeometry(new THREE.Shape(P.map(([x, y]) => new THREE.Vector2(x * 0.9, y * 0.9))), {depth: 1, bevelEnabled: false}), {uv: 'caja', ao: 0.85});
  // Edificios blancos con tejado del patio y torre de la campana sobre la puerta de entrada (norte).
  for (const [x, y, w, d] of [[-14, -2, 30, 12], [18, 6, 22, 12], [0, 20, 36, 10], [-22, -24, 14, 22]]) {
    t.pieza('blanco', cajaG(w, d, 6), {matriz: M(x, y, 1), ao: 0.85});
    t.pieza('techo', extruirG(`mas-cabo-t${w}`, [[-w / 2 - 0.5, 0], [w / 2 + 0.5, 0], [0, 4]], d + 1, 0), {matriz: M(x, y, 7), uv: 'caja'});
  }
  t.pieza('blanco', cajaG(8, 8, 14), {matriz: M(0, 58, 0), ao: 0.85});
  t.pieza('sombra', vanoG('mas-cabo-p', 1.6, 4, 6, 0.5, 0), {matriz: M(0, 62.05, 0), color: '#2A2218'});
  t.pieza('techo', tornoG('mas-cabo-camp', [[5.6, 14], [4.6, 16], [2.2, 19], [0.3, 21.5]], 8), {matriz: M(0, 58, 0, Math.PI / 8), pliegue: 0.3});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Centro de Conferencias de la Unión Africana (Adís Abeba) ──────────────────────
// 2012 (China Construction Engineering Corporation; regalo de China). Torre de oficinas de 99,9 m y 20 plantas (Wikipedia: «99,9 m»), de planta
// rectangular y fachada de muro cortina azul, junto a una sala de conferencias de ≈ 2 500 plazas con una cubierta curva de ≈ 100 m de luz.
// Incertidumbre: planta de la torre (≈ 36 × 24 m), tamaño y forma de la sala, estimados de fotos; los edificios del recinto no se modelan.
const sedeUnionAfricana = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'au', cols: 10, filas: 8, modU: 2.4, modV: 3.6, cielo: '#9FC0D8', suelo: '#2F5A7D', montante: '#C8D3DA', gm: 0.04, brillo: 0.7}),
    muro: grano('au-muro', '#D8D4C8', 'rgba(70,65,55,A)', [8, 8], 0.7), losa: grano('au-losa', '#BDB6A3'), cubierta: std('#C4CBD0', 0.45, 0.4), banda: acero('#8E979D', 0.4), baliza: luz('#FF2A1A', 3),
  });
  t.pieza('losa', cajaG(210, 150, 0.5), {matriz: M(0, 0, -0.5)});
  t.pieza('vidrio', cajaG(36, 24, 99.9), {matriz: M(-50, 0, 0.8), uv: 'caja', ao: 0.85, rampa: 12});
  t.pieza('banda', cajaG(37, 25, 1.2), {matriz: M(-50, 0, 99.9)});
  t.pieza('baliza', esferaG(0.7, 8, 6), {matriz: M(-50, 0, 101.4)});
  // Sala de conferencias: cuerpo bajo y cubierta de bóveda rebajada.
  t.pieza('muro', cajaG(80, 60, 14), {matriz: M(36, 0, 0.8), ao: 0.8, rampa: 6});
  t.pieza('cubierta', extruirG('mas-au-boveda', [[-45, 0], [-38, 8], [-20, 13], [0, 14.5], [20, 13], [38, 8], [45, 0]], 64, 0), {matriz: M(36, 0, 14.8), uv: 'caja', pliegue: 0.3});
  for (let i = 0; i < 12; i++) t.pieza('vidrio', cajaG(4.6, 0.4, 7), {matriz: M(36 - 33 + i * 6, -30.05, 3)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

export const MONUMENTOS_MAS_ORIENTE_AFRICA: Record<string, {nombre: string; ciudad: string; metros: [number, number, number]; crear: () => THREE.Group}> = {
  'palacio-darul-aman': {nombre: 'Palacio Darul Aman', ciudad: 'Kabul', metros: [160, 100, 55], crear: nueva(palacioDarulAman)},
  'mezquita-omeya': {nombre: 'Gran Mezquita de los Omeyas', ciudad: 'Damasco', metros: [200, 150, 80], crear: nueva(mezquitaOmeya)},
  'teatro-romano-amman': {nombre: 'Teatro romano de Ammán', ciudad: 'Ammán', metros: [140, 110, 17], crear: nueva(teatroAmman)},
  'teatro-nacional-lagos': {nombre: 'Teatro Nacional de Nigeria', ciudad: 'Lagos', metros: [200, 170, 31], crear: nueva(teatroNacionalLagos)},
  'torre-limete': {nombre: 'Torre de Limete', ciudad: 'Kinsasa', metros: [52, 52, 213], crear: nueva(torreLimete)},
  'castillo-buena-esperanza': {nombre: 'Castillo de Buena Esperanza', ciudad: 'Ciudad del Cabo', metros: [230, 230, 22], crear: nueva(castilloBuenaEsperanza)},
  'sede-union-africana': {nombre: 'Centro de Conferencias de la Unión Africana', ciudad: 'Adís Abeba', metros: [210, 150, 102], crear: nueva(sedeUnionAfricana)},
  'mezquita-sheikh-zayed': {nombre: 'Gran Mezquita Sheikh Zayed', ciudad: 'Abu Dabi', metros: [260, 230, 118], crear: nueva(mezquitaZayed)},
  'mezquita-kadhimiya': {nombre: 'Mezquita de Al-Kadhimiya', ciudad: 'Bagdad', metros: [120, 100, 45], crear: nueva(mezquitaKadhimiya)},
  'monumento-martir-bagdad': {nombre: 'Monumento al Mártir (Al-Shaheed)', ciudad: 'Bagdad', metros: [120, 120, 42], crear: nueva(monumentoMartir)},
  'torres-kuwait': {nombre: 'Torres de Kuwait', ciudad: 'Kuwait', metros: [210, 90, 188], crear: nueva(torresKuwait)},
  'torre-doha': {nombre: 'Torre Doha', ciudad: 'Doha', metros: [68, 68, 239], crear: nueva(torreDoha)},
  'torres-azrieli': {nombre: 'Torres Azrieli', ciudad: 'Tel Aviv', metros: [190, 90, 190], crear: nueva(torresAzrieli)},
  'mezquita-mohammad-al-amin': {nombre: 'Mezquita Mohammad al-Amin', ciudad: 'Beirut', metros: [130, 130, 79], crear: nueva(mezquitaAlAmin)},
  'flame-towers': {nombre: 'Flame Towers', ciudad: 'Bakú', metros: [190, 90, 182], crear: nueva(torresLlamas)},
  atakule: {nombre: 'Atakule', ciudad: 'Ankara', metros: [60, 60, 126], crear: nueva(atakule)},
  'torre-tv-tashkent': {nombre: 'Torre de televisión de Taskent', ciudad: 'Taskent', metros: [68, 68, 377], crear: nueva(torreTvTaskent)},
  kicc: {nombre: 'Centro Internacional de Conferencias Kenyatta', ciudad: 'Nairobi', metros: [130, 100, 107], crear: nueva(kicc)},
  'torre-hillbrow': {nombre: 'Torre Hillbrow', ciudad: 'Johannesburgo', metros: [60, 60, 270], crear: nueva(torreHillbrow)},
  'mezquita-hassan-ii': {nombre: 'Mezquita Hassan II', ciudad: 'Casablanca', metros: [260, 190, 212], crear: nueva(mezquitaHassanII)},
  'maqam-echahid': {nombre: 'Monumento a los Mártires (Maqam Echahid)', ciudad: 'Argel', metros: [110, 110, 93], crear: nueva(maqamEchahid)},
  'gran-mezquita-argel': {nombre: 'Gran Mezquita de Argel', ciudad: 'Argel', metros: [360, 260, 267], crear: nueva(granMezquitaArgel)},
};
