// Un icono por ciudad · Asia (ciudades que no tenían monumento 3D): Osaka, Pionyang, Pekín, Cantón, Wuhan, Yakarta,
// Bangkok, Delhi, Calcuta, Karachi, Islamabad, Hanói, Ciudad Ho Chi Minh y Bombay. Modelos procedurales con las
// herramientas de src/monumentos-asia-africa.ts (Taller, perfiles, lofts, texturas de lienzo con semilla fija, oclusión
// en el color de vértice) y la misma API: cada pieza se construye en metros, con x = este, y = norte, z = arriba, y se
// normaliza a dimensión mayor = 1 con las medidas reales en userData.metros.
// Cada pieza lleva en su comentario las medidas con su fuente (Wikipedia/Wikidata, CTBUH, organismo propietario) y su
// incertidumbre; lo que va marcado «estimado» sale de planos y fotografías publicadas, no de una medición. Este servidor
// no llega a la web: las cifras son de memoria y están contrastadas con lo que dicen las fichas citadas (ver informe).
import * as THREE from 'three';
import {Taller, M, cajaG, cilG, esferaG, tornoG, extruirG, loftG, anillo, anilloRect, radios, poligono, circulo, pilaG, barras,
  memo, std, vidrio, acero, oro, grano, silleria, teja, luz, normalizar, nueva, cupulaG, tejadoG, arcoPts, vanoG, agua} from './monumentos-asia-africa';
import type {P2, V3, Anillo, Tramo} from './monumentos-asia-africa';
import {lienzo, azar} from './kit-vehiculos';

/** Rampa de ángulo: 0..1 dentro de cada uno de n sectores. */
const sector = (a: number, n: number) => {
  const u = ((a / (Math.PI * 2)) * n) % 1;
  return u < 0 ? u + 1 : u;
};

// ── Castillo de Osaka (Osaka) ─────────────────────────────────────────────────────
// Torre del homenaje (tenshu) reconstruida en 1931 (hormigón), sobre la base de piedra de 1620: 5 pisos vistos y 8
// interiores, 54,8 m desde el suelo contando la base de piedra (Wikipedia; la ficha oficial da 47 m de torre sobre
// los 14 m aprox. de base). Cubiertas de cobre verde, paredes de enlucido blanco y último piso lacado en negro con
// tigres y grullas de pan de oro; gabletes dorados (karahafu) y delfines tigrados (shachihoko) en la cumbrera.
// Incertidumbre: planta de la base (≈41 × 35 m) y plantas de los pisos, estimadas de alzados; el foso y las murallas
// exteriores no se modelan.
const castilloOsaka = () => {
  const g = new THREE.Group();
  const t = new Taller({
    piedra: silleria('osaka-ish', '#A9A598', 12, 5, '#6F6C61', [10, 6], 0.55, 2.2),
    enlucido: grano('osaka-enl', '#F1EFE7', 'rgba(90,85,75,A)', [6, 6], 0.8),
    negro: grano('osaka-neg', '#2A2522', 'rgba(255,255,255,A)', [5, 5], 0.45),
    teja: teja('osaka', '#4F8F78', [3, 5]), oro: oro(), madera: std('#3C2F27', 0.7), losa: grano('osaka-losa', '#B7B0A0'),
  });
  const A0 = 19.2;
  const B0 = 16.2;
  const ZB = 13;
  const base: Anillo[] = [];
  for (let k = 0; k <= 6; k++) {
    const u = k / 6;
    const ins = 4.4 * Math.sin((Math.PI / 2) * u);
    base.push(anilloRect(-(A0 - ins), A0 - ins, -(B0 - ins), B0 - ins, ZB * u, 6));
  }
  t.pieza('piedra', loftG(base), {uv: 'propia', pliegue: 0.4, ao: 0.8, rampa: 6});
  t.pieza('losa', cajaG(44, 38, 0.5), {matriz: M(0, 0, -0.5)});
  const pisos: [number, number, number][] = [[14.6, 11.2, 5.6], [12.7, 9.5, 5.4], [10.9, 8, 5.2], [9.2, 6.6, 5], [7.6, 5.4, 5.4]];
  let z = ZB - 0.3;
  pisos.forEach(([a, b, h], i) => {
    const wa = a - 2.3;
    const wb = b - 2.3;
    const ultimo = i === pisos.length - 1;
    t.pieza(ultimo ? 'negro' : 'enlucido', cajaG(2 * wa, 2 * wb, h), {matriz: M(0, 0, z), ao: 0.85});
    // Ventanas bajo el alero.
    for (const s of [-1, 1]) {
      const nv = Math.max(2, Math.round(wa / 2.6));
      for (let k = 0; k < nv; k++) t.pieza('madera', cajaG(1.5, 0.25, 1.7), {matriz: M(-wa + (wa * 2 * (k + 0.5)) / nv, s * (wb + 0.02), z + 1.9)});
      for (let k = 0; k < 2; k++) t.pieza('madera', cajaG(0.25, 1.5, 1.7), {matriz: M(s * (wa + 0.02), -wb * 0.5 + wb * k, z + 1.9)});
    }
    const e = z + h - 0.3;
    const sig = pisos[i + 1];
    const perfil: [number, number, number][] = ultimo
      ? [[0, 0, e], [1, 0.9, e + 0.8], [a - 3.2, b - 1.4, e + 4.2]]
      : [[0, 0, e], [1, 0.9, e + 0.8], [a - (sig[0] - 2.3), b - (sig[1] - 2.3), e + 3.2]];
    t.pieza('teja', tejadoG(`mas-osaka${i}`, a, b, perfil, 0.9), {matriz: M(0, 0, 0), uv: 'propia', pliegue: 0.5, ao: 1});
    // Gabletes dorados (karahafu) en el centro de cada cara larga y corta.
    const gable = extruirG('mas-osaka-hast', [[-3.2, 0], [3.2, 0], [2.5, 1.4], [1, 2.4], [0, 2.8], [-1, 2.4], [-2.5, 1.4]], 0.5);
    for (const s of [-1, 1]) {
      t.pieza('oro', gable, {matriz: M(0, s * (b - 1.6), e + 0.25)});
      if (!ultimo) t.pieza('oro', gable, {matriz: M(s * (a - 1.6), 0, e + 0.25, Math.PI / 2)});
    }
    if (ultimo) {
      // Tigres de pan de oro bajo el alero y banda dorada.
      for (const s of [-1, 1]) {
        t.pieza('oro', cajaG(3.4, 0.22, 1.7), {matriz: M(-wa * 0.5, s * (wb + 0.05), z + 2.6)});
        t.pieza('oro', cajaG(3.4, 0.22, 1.7), {matriz: M(wa * 0.5, s * (wb + 0.05), z + 2.6)});
        t.pieza('oro', cajaG(0.22, 3.4, 1.7), {matriz: M(s * (wa + 0.05), 0, z + 2.6)});
      }
      t.pieza('oro', cajaG(2 * wa + 0.3, 2 * wb + 0.3, 0.5), {matriz: M(0, 0, z + h - 0.9)});
      // Shachihoko: dos delfines dorados con la cola al cielo en los extremos de la cumbrera.
      for (const s of [-1, 1]) {
        t.pieza('oro', tornoG('mas-shachi', [[0.01, 0], [0.55, 0.3], [0.7, 1.2], [0.45, 2.2], [0.2, 3.0], [0.05, 3.5]], 10), {matriz: M(s * 2.7, 0, e + 4.0)});
        t.pieza('oro', cajaG(0.2, 0.9, 1.1), {matriz: M(s * 2.7, 0, e + 6.0), ao: 1});
      }
    }
    z += h - 0.3 + 2.9;
  });
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Torre Juche (Pionyang) ────────────────────────────────────────────────────────
// 1982. 170 m (Wikipedia): fuste cuadrado de 150 m con 25 550 bloques de granito (uno por día de los 70 años de vida de
// Kim Il-sung), antorcha de 20 m de cristal y aluminio rojo-anaranjado, mirador cerrado a ~150 m y estatuas de bronce
// al pie. Incertidumbre: lado del fuste (~17 m en la base y ~9 m arriba, estimado de fotos), plinto y mirador; las
// estatuas del pie no se modelan.
const torreJuche = () => {
  const g = new THREE.Group();
  const t = new Taller({
    granito: silleria('juche', '#E3DDD1', 60, 6, '#B9B2A4', [34, 40], 0.2, 0.8), losa: grano('juche-losa', '#CFC8BA'),
    rojo: grano('juche-rojo', '#A33A2E', 'rgba(255,255,255,A)', [5, 5], 0.6), vidrio: std('#4B5A64', 0.2, 0.5),
    llama: luz('#FF5A24', 2.4), placa: std('#6B3F2A', 0.5),
  });
  t.pieza('losa', cajaG(52, 52, 1.2));
  t.pieza('losa', cajaG(40, 40, 1.2), {matriz: M(0, 0, 1.2)});
  t.pieza('granito', cajaG(28, 28, 3), {matriz: M(0, 0, 2.4), ao: 0.8});
  const lado = (z: number) => 9.5 - 4.2 * Math.min(1, Math.max(0, (z - 5) / 142));
  const an: Anillo[] = [];
  for (let k = 0; k <= 10; k++) {
    const z = 5.4 + (142 * k) / 10;
    an.push(anilloRect(-lado(z), lado(z), -lado(z), lado(z), z, 4));
  }
  t.pieza('granito', loftG(an), {uv: 'propia', pliegue: 0.4, ao: 0.8, rampa: 20});
  // Placa con la inscripción al pie y bandas a media altura.
  t.pieza('placa', cajaG(9, 0.4, 5), {matriz: M(0, -lado(8) - 0.15, 7)});
  // Remate: capitel saliente con mirador acristalado y antorcha.
  t.pieza('granito', cajaG(2 * 6.4, 2 * 6.4, 1.5), {matriz: M(0, 0, 147.4)});
  t.pieza('vidrio', cajaG(2 * 5.6, 2 * 5.6, 4.2), {matriz: M(0, 0, 148.9), ao: 1});
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) t.pieza('granito', cajaG(0.9, 0.9, 4.2), {matriz: M(sx * 5.6, sy * 5.6, 148.9)});
  t.pieza('granito', cajaG(2 * 6.4, 2 * 6.4, 1), {matriz: M(0, 0, 153.1)});
  t.pieza('llama', tornoG('mas-llama', [[0.01, 154], [2.6, 154.6], [3.6, 158], [3.1, 162], [1.9, 166], [0.8, 169], [0.01, 170.5]], 14), {pliegue: 0.6, ao: 1});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Arco del Triunfo (Pionyang) ───────────────────────────────────────────────────
// 1982. 60 m de alto (10 m más que el de París), 52,5 m de ancho y 34 m de fondo, de granito blanco con un arco central
// de 27 m de luz alta y cubierta escalonada de teja coreana. Incertidumbre: ancho y fondo estimados; el relieve
// «Arirang» de la cara y las cuatro inscripciones no se modelan.
const arcoPionyang = () => {
  const g = new THREE.Group();
  const t = new Taller({
    granito: silleria('pyarco', '#EAE6DC', 40, 7, '#C8C2B4', [14, 28], 0.2, 0.7), cornisa: std('#DCD6C8', 0.6),
    teja: teja('pyarco', '#5E8C6A', [3, 5]), oro: oro(), sombra: std('#6F675A', 0.8),
  });
  const W = 26.25;
  const contorno: P2[] = [[W, 0], [W, 50], [-W, 50], [-W, 0], ...arcoPts(8.5, 20, 27, 0).reverse()];
  t.pieza('granito', extruirG('mas-pyarco', contorno, 34, 0.4), {ao: 0.8, rampa: 8, uv: 'caja'});
  t.pieza('cornisa', cajaG(2 * W + 1.4, 35.4, 1.2), {matriz: M(0, 0, 50)});
  t.pieza('cornisa', cajaG(2 * W - 3, 30, 1.6), {matriz: M(0, 0, 51.2)});
  t.pieza('cornisa', cajaG(2 * W + 0.8, 35, 0.8), {matriz: M(0, 0, 33)});
  // Pabellón de teja coreana en la cumbre.
  t.pieza('teja', tejadoG('mas-pyarco-t', 19, 11, [[0, 0, 52.4], [2.5, 1.8, 54], [7, 4.5, 56.4], [12, 7.5, 58.2], [17, 9.2, 59.2]], 1.2), {uv: 'propia', pliegue: 0.5});
  t.pieza('oro', cilG(0.35, 0.05, 2, 8), {matriz: M(0, 0, 59)});
  // Hornacinas ciegas en las pilas y vanos laterales menores.
  for (const s of [-1, 1]) for (const sy of [-1, 1]) {
    t.pieza('sombra', vanoG('mas-pyarco-n', 2.2, 20, 24, 0.3, 8), {matriz: M(s * 17, sy * 17.05, 0)});
    t.pieza('sombra', vanoG('mas-pyarco-n', 2.2, 20, 24, 0.3, 8), {matriz: M(s * 22, sy * 17.05, 0)});
  }
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Templo del Cielo: Salón de las Oraciones por las Buenas Cosechas (Pekín) ──────
// 1420 (reconstruido en 1890 tras un incendio). 38 m de alto, 32,7 m de diámetro de cubierta; tres tejados circulares
// de teja vidriada azul sobre una terraza de mármol blanco de tres niveles (≈6 m, Ø 90 m en la base), 28 columnas de
// madera (4 «dragón», 12 + 12) y bola dorada en la cima. Incertidumbre: radios de las terrazas y de cada tejado y la
// altura de los muros intermedios, estimados de planos; las balaustradas se reducen a un anillo.
const temploCielo = () => {
  const g = new THREE.Group();
  const t = new Taller({
    marmol: grano('cielo-marmol', '#EFEBE2', 'rgba(90,85,80,A)', [6, 6], 0.5, 18), rojo: grano('cielo-rojo', '#A63A2A', 'rgba(255,255,255,A)', [4, 4], 0.6),
    azul: teja('cielo', '#1F56A8', [4, 5]), oro: oro(), azulejo: std('#2B6CB0', 0.4), dorado: std('#CFA24A', 0.4, 0.5),
  });
  (t.mats.azul as THREE.Material).side = THREE.DoubleSide;
  const terr = [[45, 2.2], [37.5, 2.1], [30.5, 1.9]];
  let zt = 0;
  terr.forEach(([r, h], i) => {
    t.pieza('marmol', cilG(r, r - 0.4, h, 64), {matriz: M(0, 0, zt), pliegue: 0.7, ao: 0.82});
    t.pieza('marmol', cilG(r - 0.5, r - 0.5, 0.9, 64), {matriz: M(0, 0, zt + h), pliegue: 0.7});
    t.pieza('marmol', cilG(r - 0.1, r - 0.1, 0.35, 64), {matriz: M(0, 0, zt + h + 0.9), pliegue: 0.7});
    if (i < 2) {
      // Escalinatas en los cuatro ejes.
      for (let k = 0; k < 4; k++) t.pieza('marmol', cajaG(6, 4.5, h * 0.9), {matriz: M(Math.cos(k * Math.PI / 2) * (r - 1.2), Math.sin(k * Math.PI / 2) * (r - 1.2), zt, k * Math.PI / 2 - Math.PI / 2)});
    }
    zt += h;
  });
  const z0 = zt;
  // Muro y columnas (el cuerpo del salón, de Ø ≈ 24 m, con la columnata exterior de 12 pilares).
  t.pieza('rojo', cilG(10.6, 10.6, 9.4, 40), {matriz: M(0, 0, z0), pliegue: 0.6, ao: 0.8});
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    t.pieza('rojo', cilG(0.6, 0.55, 9.2, 10), {matriz: M(Math.cos(a) * 12.4, Math.sin(a) * 12.4, z0), pliegue: 0.6});
  }
  t.pieza('azulejo', cilG(13.2, 13.2, 1.0, 48), {matriz: M(0, 0, z0 + 8.6), pliegue: 0.6});
  // Tres tejados cónicos de teja azul con el alero levantado; entre ellos, muros rojos y frisos dorados.
  const tejado = (clave: string, R: number, r: number, zE: number, h: number) => {
    const p: P2[] = [];
    for (let i = 0; i <= 14; i++) {
      const u = i / 14; // 0 = alero, 1 = cumbre
      p.push([R - (R - r) * u, zE + 0.7 * (1 - u) ** 3 * 2 + h * Math.pow(u, 1.35)]);
    }
    const bajo: P2[] = [[R - 0.6, zE - 0.6], [r + 0.5, zE - 0.4]];
    return tornoG(clave, [...bajo.slice().reverse(), ...p.slice().reverse()].reverse(), 56);
  };
  const tejados: [number, number, number, number][] = [[16.4, 11.4, z0 + 9.6, 6.6], [14, 9.4, z0 + 17.8, 6.4], [11.8, 0.8, z0 + 25.6, 8.4]];
  tejados.forEach(([R, r, zE, h], i) => {
    t.pieza('azul', tejado(`mas-cielo-t${i}`, R, r, zE, h), {uv: 'unidad', rep: [28, 3], pliegue: 0.8, ao: 1});
    if (i < 2) {
      t.pieza('rojo', cilG(r - 0.3, r - 0.3, i === 0 ? 2.2 : 2.0, 40), {matriz: M(0, 0, zE + h - 0.4), pliegue: 0.6});
      t.pieza('dorado', cilG(r + 0.1, r + 0.1, 0.5, 40), {matriz: M(0, 0, zE + h + 1.2), pliegue: 0.6});
    }
  });
  t.pieza('oro', esferaG(1.3, 16, 12), {matriz: M(0, 0, z0 + 25.6 + 8.4 + 0.6)});
  t.pieza('oro', cilG(0.45, 0.06, 2.4, 8), {matriz: M(0, 0, z0 + 25.6 + 9.6)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Torre de Cantón (Cantón) ──────────────────────────────────────────────────────
// 2010 (Information Based Architecture). 600 m en total: cuerpo de 454 m y antena de 146 m (CTBUH). Hiperboloide
// reticulado: 24 columnas de acero que giran 135° entre el anillo de la base y el de arriba, 46 aros y un núcleo oval de
// hormigón; cintura a ~280 m. Incertidumbre: elipse de la base (80 × 60 m) y de la cintura (≈26 × 20 m) estimadas de
// alzados; las plataformas panorámicas (170, 330 y 433 m) y la cápsula de la noria se reducen a discos.
const torreCanton = () => {
  const g = new THREE.Group();
  const t = new Taller({
    acero: acero('#E6E9EC', 0.3), aro: acero('#CBD0D5', 0.35), nucleo: grano('canton-nuc', '#B6B9BA'), mastil: acero('#D9DDE0', 0.3),
    baliza: luz('#FF2A1A', 3), cristal: vidrio({clave: 'canton-cr', cols: 10, filas: 3, modU: 2, modV: 3.6, cielo: '#BFD1DC', suelo: '#3F5566', montante: '#DDE3E7',
      forjado: 0.18, colorForjado: '#E9EDEF'}), luz: luz('#7FD0FF', 1.4),
  });
  const H = 454;
  const ZW = 280;
  const A0 = 40;
  const B0 = 30;
  const SW = 0.33;
  const ST = 0.58;
  const esc = (z: number) => z < ZW ? Math.sqrt(SW ** 2 + (1 - SW ** 2) * ((ZW - z) / ZW) ** 2) : Math.sqrt(SW ** 2 + (ST ** 2 - SW ** 2) * ((z - ZW) / (H - ZW)) ** 2);
  const giro = (z: number) => -(135 * Math.PI / 180) * (z / H);
  const NC = 24;
  const K = 30;
  const nodo = (i: number, k: number): V3 => {
    const z = (H * k) / K;
    const f = (i / NC) * Math.PI * 2 + giro(z);
    return [Math.cos(f) * A0 * esc(z), Math.sin(f) * B0 * esc(z), z];
  };
  const col: [V3, V3, number][] = [];
  const aros: [V3, V3, number][] = [];
  for (let k = 0; k < K; k++) for (let i = 0; i < NC; i++) col.push([nodo(i, k), nodo(i, k + 1), 0.95]);
  for (let k = 1; k <= K; k++) for (let i = 0; i < NC; i++) aros.push([nodo(i, k), nodo((i + 1) % NC, k), 0.55]);
  // Diagonales entre columnas contiguas cada tres tramos.
  for (let k = 0; k < K; k += 2) for (let i = 0; i < NC; i += 2) aros.push([nodo(i, k), nodo((i + 1) % NC, k + 1), 0.4]);
  barras(t, 'acero', col, 6);
  barras(t, 'aro', aros, 5);
  t.pieza('nucleo', cilG(7.5, 6.5, H, 24), {matriz: M(0, 0, 0), pliegue: 0.6, ao: 0.7, rampa: 40});
  // Plataformas y cuerpos acristalados.
  const disco = (z: number, r: number, h: number, k = 'aro') => t.pieza(k, cilG(r, r, h, 40), {matriz: M(0, 0, z), pliegue: 0.6});
  for (const [z, r] of [[168, 17], [330, 13], [428, 13]] as [number, number][]) {
    disco(z, r + 1, 1);
    t.pieza('cristal', cilG(r, r, 7, 40), {matriz: M(0, 0, z + 1), pliegue: 0.6});
    disco(z + 8, r + 0.8, 1);
  }
  // Mástil de antena con tres anillos de mantenimiento y baliza.
  t.pieza('mastil', cilG(4, 2.4, 80, 16), {matriz: M(0, 0, H), pliegue: 0.6});
  t.pieza('mastil', cilG(2.4, 0.9, 66, 12), {matriz: M(0, 0, H + 80), pliegue: 0.6});
  for (const z of [480, 520, 560]) t.pieza('aro', cilG(4.4 - (z - 480) / 40, 4.4 - (z - 480) / 40, 1.4, 12), {matriz: M(0, 0, z)});
  t.pieza('baliza', esferaG(1.1, 10, 8), {matriz: M(0, 0, 600)});
  // Zócalo bajo de la entrada.
  t.pieza('nucleo', cilG(46, 46, 1.4, 48), {matriz: M(0, 0, -0.2)});
  return normalizar(t.volcar(g), {tipo: 'torre'});
};

// ── Torre de la Grulla Amarilla (Wuhan) ───────────────────────────────────────────
// Reconstruida en 1985 (el original de 223 d. C. ardió varias veces). 51,4 m de alto (Wikipedia), cinco pisos con
// cubiertas de teja vidriada amarilla de aleros muy levantados, columnas rojas y muros claros sobre una plataforma de
// piedra; pináculo dorado. Incertidumbre: plantas de cada piso (de ≈32 m de alero abajo a ≈15 m arriba) y el
// alzado de las cubiertas, estimados de fotografías.
const torreGrulla = () => {
  const g = new THREE.Group();
  const t = new Taller({
    piedra: silleria('grulla', '#BDB6A6', 6, 4, '#8E8878', [12, 5], 0.4, 1.4), rojo: grano('grulla-rojo', '#A8301F', 'rgba(255,255,255,A)', [4, 4], 0.55),
    muro: grano('grulla-muro', '#EDE7D6', 'rgba(90,80,60,A)', [6, 6], 0.8), teja: teja('grulla', '#DDA928', [3, 5]), oro: oro(), verde: std('#2F6B58', 0.5),
  });
  t.pieza('piedra', loftG([anilloRect(-24, 24, -24, 24, 0, 4), anilloRect(-21.5, 21.5, -21.5, 21.5, 3.2, 4)]), {uv: 'propia', pliegue: 0.3, ao: 0.8});
  t.pieza('piedra', loftG([anilloRect(-18, 18, -18, 18, 3.2, 4), anilloRect(-17, 17, -17, 17, 6.4, 4)]), {uv: 'propia', pliegue: 0.3});
  const pisos: [number, number][] = [[16.5, 7.4], [14.2, 6.6], [12, 6], [9.8, 5.4], [7.6, 5]];
  let z = 6.4;
  pisos.forEach(([a, h], i) => {
    const w = a - 2.6;
    t.pieza('muro', cajaG(2 * w, 2 * w, h), {matriz: M(0, 0, z), ao: 0.85});
    const n = Math.max(3, Math.round(w / 1.8));
    for (let k = 0; k <= n; k++) {
      const x = -w + (2 * w * k) / n;
      for (const s of [-1, 1]) {
        t.pieza('rojo', cilG(0.42, 0.4, h - 0.6, 8), {matriz: M(x, s * (w + 0.35), z)});
        t.pieza('rojo', cilG(0.42, 0.4, h - 0.6, 8), {matriz: M(s * (w + 0.35), x, z)});
      }
    }
    t.pieza('verde', cajaG(2 * w + 1.2, 2 * w + 1.2, 0.7), {matriz: M(0, 0, z + h - 0.7)});
    const e = z + h - 0.2;
    const sig = pisos[i + 1];
    const tope = sig ? sig[0] - 2.6 : 1.4;
    t.pieza('teja', tejadoG(`mas-grulla${i}`, a, a, [[0, 0, e], [1.2, 1.2, e + 0.9], [a - tope, a - tope, e + (sig ? 3.2 : 5.2)]], 2.2), {uv: 'propia', pliegue: 0.5, ao: 1});
    z += h - 0.2 + (sig ? 2.9 : 0);
  });
  t.pieza('oro', cilG(0.5, 0.07, 6.5, 8), {matriz: M(0, 0, z + 5)});
  t.pieza('oro', esferaG(0.9, 12, 8), {matriz: M(0, 0, z + 5.2)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Monumento Nacional, Monas (Yakarta) ───────────────────────────────────────────
// 1975. 132 m (Wikipedia); obelisco de mármol sobre un pedestal (cawan) de 45 × 45 m y 17 m con el museo, mirador a
// 115 m (11 × 11 m) y llama de bronce dorada de 14 m con 50 kg de pan de oro. Incertidumbre: sección del fuste
// (≈17 m en la base a ≈11 m arriba), plinto de la plaza y forma exacta de la llama, estimados; la plaza de 80 × 80 m
// se reduce a una losa.
const monas = () => {
  const g = new THREE.Group();
  const t = new Taller({
    marmol: grano('monas-marmol', '#F0EDE6', 'rgba(90,85,75,A)', [7, 7], 0.5, 8), losa: grano('monas-losa', '#BFB8A8'), oro: oro(),
    sombra: std('#6F675A', 0.8), granito: grano('monas-gran', '#C9C2B2'), baliza: luz('#FF2A1A', 3),
  });
  t.pieza('losa', cajaG(80, 80, 0.6), {matriz: M(0, 0, -0.5)});
  t.pieza('granito', loftG([anilloRect(-30, 30, -30, 30, 0, 4), anilloRect(-22.5, 22.5, -22.5, 22.5, 3, 4)]), {uv: 'propia', pliegue: 0.3, ao: 0.8});
  t.pieza('marmol', loftG([anilloRect(-22.5, 22.5, -22.5, 22.5, 3, 4), anilloRect(-22.5, 22.5, -22.5, 22.5, 17, 4)]), {uv: 'propia', pliegue: 0.3, ao: 0.78, rampa: 8});
  t.pieza('granito', cajaG(46.4, 46.4, 0.8), {matriz: M(0, 0, 17)});
  for (const s of [-1, 1]) t.pieza('sombra', vanoG('mas-monas-v', 2.4, 9, 11.5, 0.3, 3.5), {matriz: M(s * 12, -22.55, 0)});
  const ancho = (z: number) => 8.2 - 2.7 * ((z - 17.8) / (108 - 17.8));
  const an: Anillo[] = [];
  for (let k = 0; k <= 8; k++) {
    const z = 17.8 + ((108 - 17.8) * k) / 8;
    an.push(anilloRect(-ancho(z), ancho(z), -ancho(z), ancho(z), z, 4));
  }
  t.pieza('marmol', loftG(an), {uv: 'propia', pliegue: 0.4, ao: 0.8, rampa: 14});
  // Cáliz del mirador: tronco que se ensancha a 115 m y barandilla.
  t.pieza('marmol', loftG([anilloRect(-5.5, 5.5, -5.5, 5.5, 108, 4), anilloRect(-8.6, 8.6, -8.6, 8.6, 114, 4)]), {uv: 'propia', pliegue: 0.3});
  t.pieza('marmol', cajaG(17.6, 17.6, 1.2), {matriz: M(0, 0, 114)});
  t.pieza('marmol', loftG([anilloRect(-8.4, 8.4, -8.4, 8.4, 115.2, 4), anilloRect(-8.4, 8.4, -8.4, 8.4, 116.4, 4)]), {uv: 'propia'});
  t.pieza('marmol', cajaG(6.5, 6.5, 1.6), {matriz: M(0, 0, 116)});
  // Llama dorada de 14 m.
  t.pieza('oro', tornoG('mas-monas-llama', [[0.01, 117.5], [2.4, 118.2], [3.0, 121], [2.4, 124.5], [1.4, 128], [0.5, 130.6], [0.01, 132]], 18), {pliegue: 0.6, ao: 1});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Wat Arun (Bangkok) ────────────────────────────────────────────────────────────
// Prang central de ≈70 m (Wikipedia; se suele citar 70-82 m según desde dónde se mida), siglos XVII-XIX (Rama II y III),
// cubierto de mosaico de porcelana china y conchas. Cuatro prangs menores (≈43 m) en las esquinas de la terraza y cuatro
// mondop con un Buda. Incertidumbre: plantas de las terrazas y reparto de los pisos del prang, estimados de fotografías;
// el mosaico es un patrón floral esquemático.
const wasArun = () => {
  const g = new THREE.Group();
  const mosaico = memo('mas-arun-tex', () => new THREE.BufferGeometry());
  void mosaico;
  const tex = lienzo('mas-arun', 256, 256, (c, W, H) => {
    const r = azar(4242);
    c.fillStyle = '#EDE6D8';
    c.fillRect(0, 0, W, H);
    const col = ['#C8553D', '#3E7CB1', '#E2A832', '#4E9C7A', '#8E4F8A'];
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      const x = i * 32 + 16;
      const y = j * 32 + 16;
      c.fillStyle = col[(i * 3 + j * 5 + Math.floor(r() * 3)) % col.length];
      for (let p = 0; p < 6; p++) {
        c.beginPath();
        c.arc(x + Math.cos((p * Math.PI) / 3) * 7, y + Math.sin((p * Math.PI) / 3) * 7, 4.2, 0, 7);
        c.fill();
      }
      c.fillStyle = '#F7D774';
      c.beginPath();
      c.arc(x, y, 3.6, 0, 7);
      c.fill();
    }
  });
  const t = new Taller({
    mosaico: (() => {
      const m = new THREE.MeshStandardMaterial({color: '#FFFFFF', map: tex, roughness: 0.45, vertexColors: true});
      m.userData.tile = [6, 6];
      return m as THREE.Material & {userData: {tile?: P2}};
    })(),
    blanco: grano('arun-blanco', '#EFEAE0', 'rgba(90,85,75,A)', [5, 5], 0.55), losa: grano('arun-losa', '#B9B2A2'), oro: oro(),
    teja: teja('arun', '#C9962E', [3, 4]), rojo: grano('arun-rojo', '#8C2E22', 'rgba(255,255,255,A)', [4, 4], 0.6),
  });
  t.pieza('losa', cajaG(78, 78, 0.8), {matriz: M(0, 0, -0.8)});
  // Terrazas del prang central (3 niveles) y fuste de tramos.
  const terraza = (a: number, z0: number, z1: number) => t.pieza('blanco', loftG([anilloRect(-a, a, -a, a, z0, 4), anilloRect(-a, a, -a, a, z1, 4)]), {uv: 'propia', pliegue: 0.3, ao: 0.8});
  terraza(17, 0, 4.2);
  terraza(13.5, 4.2, 8.4);
  terraza(10.5, 8.4, 12.6);
  const prang = (x: number, y: number, z0: number, escala: number, claveM: string) => {
    const N = 64;
    const lobulos = (R: number) => radios((a) => R * (1 + 0.06 * Math.cos(a * 8)) * (1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** 0.25), N);
    const tramos: Tramo[] = [];
    // Siete pisos que se estrechan; cada uno arranca algo más ancho que el remate del anterior (escalonado).
    const pisos: [number, number, number][] = [[7.2, 6.2, 8], [6.0, 5.2, 7.5], [5.0, 4.3, 7], [4.2, 3.6, 6.5], [3.5, 2.9, 6], [2.9, 2.3, 5.2], [2.3, 1.7, 4.5]];
    let z = 0;
    for (const [ra, rb, h] of pisos) {
      tramos.push({z0: z, z1: z + h * 0.82, r: lobulos(ra), e0: 1, e1: rb / ra});
      z += h * 0.82;
      tramos.push({z0: z, z1: z + h * 0.18, r: lobulos(rb * 1.12), e0: 1, e1: 1.0});
      z += h * 0.18;
    }
    const geo = pilaG(tramos);
    t.pieza(claveM, geo, {matriz: M(x, y, z0, 0, escala, escala, escala), uv: 'propia', pliegue: 0.5, ao: 0.85, rampa: 12});
    // Corona: cono de remate, anillos de oro y tridente (nang) de 8 m.
    const zt = z0 + z * escala;
    t.pieza('blanco', tornoG(`mas-arun-cono${claveM}`, [[2.0, 0], [1.6, 2.4], [0.9, 4.6], [0.2, 6.4]], 20), {matriz: M(x, y, zt, 0, escala, escala, escala), pliegue: 0.7});
    t.pieza('oro', cilG(0.12 * escala + 0.06, 0.04, 5.5 * escala, 6), {matriz: M(x, y, zt + 6.2 * escala)});
    for (const s of [-1, 1]) t.pieza('oro', cilG(0.05, 0.03, 3.4 * escala, 5), {matriz: M(x + s * 0.7 * escala, y, zt + 6.4 * escala), pliegue: 0.5});
    return zt;
  };
  prang(0, 0, 12.6, 1.0, 'mosaico');
  const sat = 0.5;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    t.pieza('blanco', cajaG(8.5, 8.5, 2.4), {matriz: M(sx * 24, sy * 24, 0), ao: 0.85});
    prang(sx * 24, sy * 24, 2.4, sat, 'mosaico');
    // Mondop con tejado escalonado entre los prangs.
    t.pieza('blanco', cajaG(6, 6, 4.2), {matriz: M(sx * 24, 0 * sy, 0), ao: 0.85});
    t.pieza('teja', tejadoG(`mas-arun-m${sx}${sy}`, 4.5, 4.5, [[0, 0, 4.2], [0.8, 0.8, 5.2], [3.2, 3.2, 7.4]], 0.4), {matriz: M(sx * 24, 0, 0), uv: 'propia', pliegue: 0.5});
    t.pieza('blanco', cajaG(6, 6, 4.2), {matriz: M(0, sx * 24, 0), ao: 0.85});
    t.pieza('teja', tejadoG(`mas-arun-m${sx}${sy}`, 4.5, 4.5, [[0, 0, 4.2], [0.8, 0.8, 5.2], [3.2, 3.2, 7.4]], 0.4), {matriz: M(0, sx * 24, 0), uv: 'propia', pliegue: 0.5});
    void sy;
  }
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Qutb Minar (Delhi) ────────────────────────────────────────────────────────────
// 1193-1220 (Qutb-ud-din Aibak e Iltutmish; los pisos 4 y 5 los rehízo Firuz Shah Tughlaq en 1369). 72,5 m (73 en la
// ficha de la UNESCO), Ø 14,32 m en la base y 2,75 m arriba; cinco pisos con balcones de ménsulas: el 1.º con
// estrías alternas redondas y angulosas, el 2.º redondas, el 3.º angulosas, el 4.º de mármol y el 5.º de arenisca y
// mármol. Arenisca roja. Incertidumbre: la altura de cada piso (28,5 / 21 / 13,5 / 5,5 / 4 m) y el número de estrías
// (24 por piso) se estiman; el chhatri de la cima cayó en 1803 y no se modela.
const qutubMinar = () => {
  const g = new THREE.Group();
  const t = new Taller({
    arenisca: grano('qutb-aren', '#A34D38', 'rgba(60,25,15,A)', [8, 8], 0.85), marmol: grano('qutb-marm', '#E7E0CF', 'rgba(90,80,70,A)', [6, 6], 0.55, 6),
    piedra: grano('qutb-piedra', '#8E5A44', 'rgba(60,30,20,A)', [6, 6]), losa: grano('qutb-losa', '#B9A98C'),
  });
  const H = 72.5;
  const rad = (z: number) => 7.16 - (7.16 - 1.375) * (z / H);
  const cortes = [0, 28.5, 49.5, 63, 68.5, H];
  const forma = [(a: number) => { const u = sector(a, 24); return u < 0.5 ? 1 + 0.055 * Math.sin(u * 2 * Math.PI) ** 1 * 2 : 1 + 0.07 * (1 - Math.abs(4 * (u - 0.5) - 1)) * 1; },
    (a: number) => 1 + 0.05 * Math.abs(Math.sin(sector(a, 20) * Math.PI)),
    (a: number) => 1 + 0.07 * (1 - Math.abs(2 * sector(a, 20) - 1)),
    () => 1, () => 1];
  const N = 120;
  for (let p = 0; p < 5; p++) {
    const an: Anillo[] = [];
    const nz = 6;
    for (let k = 0; k <= nz; k++) {
      const z = cortes[p] + ((cortes[p + 1] - cortes[p]) * k) / nz;
      an.push(anillo(radios((a) => rad(z) * forma[p](a), N), z));
    }
    const k = p === 3 ? 'marmol' : p === 4 ? 'arenisca' : 'arenisca';
    t.pieza(k, loftG(an, p === 0, p === 4), {uv: 'propia', pliegue: 0.4, ao: p === 0 ? 0.78 : 0.92, rampa: 12, color: p === 1 ? '#E9C9B6' : p === 2 ? '#F2DCCB' : '#FFFFFF'});
    if (p === 4) t.pieza('marmol', loftG([anillo(radios(circulo(rad(70.2) * 1.003), N), 69.3), anillo(radios(circulo(rad(70.2) * 1.003), N), 71.0)], false, false), {uv: 'propia'});
    // Balcón al final del piso: voladizo sobre ménsulas y parapeto.
    if (p < 4) {
      const zb = cortes[p + 1];
      const rb = rad(zb) + 1.5;
      t.pieza('piedra', cilG(rad(zb) * 1.05, rb, 1.1, 40), {matriz: M(0, 0, zb - 1.6), pliegue: 0.7});
      t.pieza('piedra', cilG(rb, rb, 0.5, 40), {matriz: M(0, 0, zb - 0.5), pliegue: 0.7});
      t.pieza('piedra', cilG(rb - 0.08, rb - 0.08, 1.3, 40, true), {matriz: M(0, 0, zb), pliegue: 0.7});
      t.pieza('piedra', cilG(rb + 0.05, rb + 0.05, 0.25, 40), {matriz: M(0, 0, zb + 1.3), pliegue: 0.7});
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        t.pieza('arenisca', cajaG(0.55, 0.7, 1.5), {matriz: M(Math.cos(a) * (rad(zb) + 0.2), Math.sin(a) * (rad(zb) + 0.2), zb - 2.7, a + Math.PI / 2), ao: 1});
      }
    }
  }
  t.pieza('piedra', cilG(rad(H) * 1.45, rad(H) * 1.45, 0.9, 24), {matriz: M(0, 0, H - 0.1), pliegue: 0.7});
  t.pieza('losa', cilG(16, 16, 0.8, 40), {matriz: M(0, 0, -0.7)});
  return normalizar(t.volcar(g), {tipo: 'torre'});
};

// ── Victoria Memorial (Calcuta) ───────────────────────────────────────────────────
// 1906-1921 (William Emerson), mármol blanco de Makrana. 103 × 69 m en planta y 56 m con el Ángel de la Victoria
// (4,9 m) sobre una cúpula central de ≈26 m; cuatro cúpulas esquineras en el cuerpo central y cuatro torretas en
// las esquinas del zócalo, pórtico monumental al norte con escalinata. Incertidumbre: alturas de cada cuerpo y
// radio del tambor, estimados de alzados; los jardines y el estanque no se modelan.
const victoriaMemorial = () => {
  const g = new THREE.Group();
  const t = new Taller({
    marmol: grano('victoria-marm', '#F2EFE8', 'rgba(90,85,75,A)', [8, 8], 0.5, 14), sombra: std('#7C7467', 0.8), bronce: std('#3F5B4B', 0.45, 0.6),
    losa: grano('victoria-losa', '#C9C2B2'), cupula: grano('victoria-cup', '#E9E5DB', 'rgba(80,75,65,A)', [6, 6], 0.5, 8), oro: oro(),
  });
  t.pieza('losa', cajaG(120, 86, 1.4), {matriz: M(0, 0, -1.4)});
  t.pieza('marmol', cajaG(106, 72, 2), {matriz: M(0, 0, 0), ao: 0.8});
  const vanos = (x0: number, x1: number, y: number, z: number, n: number, giro: number, k = 'sombra') => {
    for (let i = 0; i < n; i++) t.pieza(k, vanoG('mas-vic-v', 1.7, 6.4, 8.3, 0.35, 0), {matriz: M(x0 + ((x1 - x0) * (i + 0.5)) / n, y, z, giro), color: '#4C463C'});
  };
  // Cuerpo bajo (galerías) y cuerpo central.
  t.pieza('marmol', cajaG(103, 69, 14), {matriz: M(0, 0, 2), ao: 0.78, rampa: 8});
  for (const s of [-1, 1]) {
    vanos(-48, 48, s * 34.6, 3.5, 19, 0);
    vanos(-30, 30, s * 51.6 * 0 + 0, 0, 0, 0);
    for (let i = 0; i < 9; i++) t.pieza('sombra', vanoG('mas-vic-v', 1.7, 6.4, 8.3, 0.35, 0), {matriz: M(s * 51.6, -32 + i * 8, 3.5, Math.PI / 2), color: '#4C463C'});
  }
  t.pieza('marmol', cajaG(106, 72, 1.1), {matriz: M(0, 0, 16)});
  t.pieza('marmol', cajaG(56, 56, 10), {matriz: M(0, 0, 17.1), ao: 0.9});
  t.pieza('marmol', cajaG(58, 58, 1), {matriz: M(0, 0, 27.1)});
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) {
    t.pieza('sombra', vanoG('mas-vic-w', 1.3, 4.8, 6.2, 0.35, 0), {matriz: M(-21 + i * 7, s * 28.05, 19.5), color: '#4C463C'});
    t.pieza('sombra', vanoG('mas-vic-w', 1.3, 4.8, 6.2, 0.35, 0), {matriz: M(s * 28.05, -21 + i * 7, 19.5, Math.PI / 2), color: '#4C463C'});
  }
  // Pórtico norte: dos columnas gigantes, frontón y gran arco con escalinata.
  const portico = M(0, 36 + 5, 0);
  t.pieza('marmol', cajaG(30, 12, 19), {matriz: portico.clone().multiply(M(0, -1, 0)), ao: 0.85});
  t.pieza('marmol', cajaG(32, 13, 1.4), {matriz: portico.clone().multiply(M(0, -1, 19))});
  t.pieza('sombra', vanoG('mas-vic-p', 5.2, 9, 14, 0.4, 0), {matriz: portico.clone().multiply(M(0, 5.5, 2)), color: '#3F392F'});
  for (const x of [-12, -8.8, 8.8, 12]) t.pieza('marmol', cilG(1.05, 0.95, 16, 14), {matriz: portico.clone().multiply(M(x, 6.2, 2)), pliegue: 0.6});
  for (let i = 0; i < 6; i++) t.pieza('marmol', cajaG(34 - i * 0.6, 3 - i * 0.2, 0.4 * (6 - i)), {matriz: M(0, 45.6 + i * 1.3, 0)});
  // Torretas esquineras del zócalo y cúpulas del cuerpo central.
  const cupulin = (x: number, y: number, z: number, R: number, alto: number) => {
    t.pieza('marmol', cilG(R * 0.95, R * 0.95, alto, 16), {matriz: M(x, y, z), pliegue: 0.6, ao: 0.85});
    t.pieza('cupula', cupulaG(R, false, 20), {matriz: M(x, y, z + alto), pliegue: 0.8, ao: 1});
    t.pieza('oro', cilG(0.22, 0.05, R * 0.9, 6), {matriz: M(x, y, z + alto + R)});
  };
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    cupulin(sx * 51, sy * 34, 16, 3.2, 3.5);
    cupulin(sx * 28, sy * 28, 28, 4.6, 5);
  }
  // Tambor, cúpula central y Ángel de la Victoria.
  t.pieza('marmol', cilG(13, 13, 11, 40), {matriz: M(0, 0, 28), pliegue: 0.6, ao: 0.9});
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
    t.pieza('sombra', vanoG('mas-vic-t', 0.9, 3, 4.1, 0.4, 0), {matriz: M(Math.cos(a) * 13.05, Math.sin(a) * 13.05, 31.5, a - Math.PI / 2), color: '#3F392F'});
  }
  t.pieza('marmol', cilG(13.8, 13.8, 0.9, 40), {matriz: M(0, 0, 39), pliegue: 0.6});
  const domo: P2[] = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * (Math.PI / 2);
    domo.push([13 * Math.cos(a), 39.5 + 12 * Math.sin(a) ** 1.1]);
  }
  t.pieza('cupula', tornoG('mas-vic-domo', domo, 48), {pliegue: 0.8, ao: 0.95});
  t.pieza('marmol', cilG(1.4, 0.9, 2.2, 12), {matriz: M(0, 0, 51.4)});
  t.pieza('bronce', cilG(0.9, 0.6, 1.8, 10), {matriz: M(0, 0, 53.6)});
  t.pieza('bronce', tornoG('mas-vic-angel', [[0.01, 55], [0.5, 55.6], [0.7, 56.6], [0.45, 57.8], [0.2, 58.4]], 10), {});
  t.pieza('bronce', cajaG(3.6, 0.15, 1.1), {matriz: M(0, 0, 56.8)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Mazar-e-Quaid (Karachi) ───────────────────────────────────────────────────────
// 1971 (Yahya Raat Bokhari). Mausoleo de Muhammad Ali Jinnah en mármol blanco: unos 43 m de alto sobre una plataforma
// de ≈75 m de lado, cuerpo cúbico de arcos apuntados cóncavos en las cuatro caras y gran cúpula de cristal y
// mármol. Incertidumbre: dimensiones del cuerpo y del arco (≈30 m de lado), del tambor y de la plataforma, estimadas
// de fotos; los jardines y el estanque no se modelan.
const mazarQuaid = () => {
  const g = new THREE.Group();
  const t = new Taller({
    marmol: grano('mazar-marm', '#F4F1EA', 'rgba(90,85,75,A)', [8, 8], 0.45, 10), sombra: std('#6F685C', 0.85), losa: grano('mazar-losa', '#C9C2B2'),
    cristal: std('#7F9BB0', 0.2, 0.4), oro: oro(), verde: grano('mazar-ver', '#6F9C86', 'rgba(255,255,255,A)', [5, 5], 0.5),
  });
  t.pieza('losa', cajaG(96, 96, 0.6), {matriz: M(0, 0, -0.6)});
  const escal = (a: number, z0: number, z1: number) => t.pieza('marmol', loftG([anilloRect(-a, a, -a, a, z0, 4), anilloRect(-a - 0, a, -a, a, z1, 4)]), {uv: 'propia', pliegue: 0.3, ao: 0.82});
  escal(37.5, 0, 3.2);
  t.pieza('marmol', loftG([anilloRect(-32, 32, -32, 32, 3.2, 4), anilloRect(-30, 30, -30, 30, 5.6, 4)]), {uv: 'propia', pliegue: 0.3});
  // Cuerpo: cubo con los cuatro arcos apuntados.
  const S = 15.5;
  const arco = arcoPts(8.4, 8, 20, 5.6);
  const cuerpo = extruirG('mas-mazar-c', [[S, 5.6], [S, 24], [-S, 24], [-S, 5.6], ...arcoPts(8.4, 14, 22.5, 5.6).reverse()], 2 * S, 0.2);
  void arco;
  t.pieza('marmol', cuerpo, {ao: 0.8, rampa: 8, uv: 'caja'});
  t.pieza('marmol', cuerpo, {matriz: M(0, 0, 0, Math.PI / 2), ao: 0.8, rampa: 8, uv: 'caja'});
  t.pieza('marmol', cajaG(2 * S - 7, 2 * S - 7, 18.4), {matriz: M(0, 0, 5.6), ao: 0.8});
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    t.pieza('sombra', vanoG('mas-mazar-p', 4.6, 12, 17, 0.4, 5.7), {matriz: M(Math.cos(a) * (S - 0.4), Math.sin(a) * (S - 0.4), 0, a + Math.PI / 2 - Math.PI / 2 + (k % 2 ? 0 : 0)), color: '#4C463C'});
  }
  t.pieza('marmol', cajaG(2 * S + 1.4, 2 * S + 1.4, 1.2), {matriz: M(0, 0, 24)});
  // Esquineros con pequeños chhatri y cúpula central sobre tambor.
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    t.pieza('marmol', cilG(1.5, 1.4, 4.5, 12), {matriz: M(sx * (S - 1.2), sy * (S - 1.2), 25.2), pliegue: 0.6});
    t.pieza('marmol', cupulaG(1.9, false, 14), {matriz: M(sx * (S - 1.2), sy * (S - 1.2), 29.7), pliegue: 0.8});
    t.pieza('oro', cilG(0.12, 0.04, 1.4, 5), {matriz: M(sx * (S - 1.2), sy * (S - 1.2), 31.5)});
  }
  t.pieza('marmol', cilG(9.8, 9.8, 4.2, 40), {matriz: M(0, 0, 25.2), pliegue: 0.6});
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    t.pieza('cristal', cajaG(1.2, 0.3, 2.4), {matriz: M(Math.cos(a) * 9.82, Math.sin(a) * 9.82, 26.2, a + Math.PI / 2)});
  }
  const domo: P2[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * (Math.PI / 2);
    domo.push([9.9 * Math.cos(a), 29.4 + 8.6 * Math.sin(a) ** 1.2]);
  }
  t.pieza('verde', tornoG('mas-mazar-domo', domo, 40), {pliegue: 0.8, ao: 0.95});
  t.pieza('oro', cilG(0.3, 0.05, 4, 8), {matriz: M(0, 0, 38)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Mezquita Faisal (Islamabad) ───────────────────────────────────────────────────
// 1986 (Vedat Dalokay). Mezquita de «tienda beduina»: sala de planta octogonal de ≈110 m de lado a lado y cubierta
// de planos triangulares que se encuentran en una cima de ≈40 m, con cuatro alminares de 79 m (Wikipedia: «90 m»; se
// toma 79 m, la cifra que publica la Fundación Faisal) de sección octogonal con dos balcones y remate cónico.
// Incertidumbre: alturas de la sala y de los alminares, estimadas; el patio y los jardines no se modelan.
const mezquitaFaisal = () => {
  const g = new THREE.Group();
  const t = new Taller({
    hormigon: grano('faisal-horm', '#F1EEE7', 'rgba(90,85,75,A)', [9, 9], 0.6), alminar: grano('faisal-alm', '#F4F1EA', 'rgba(90,85,75,A)', [5, 5], 0.55),
    losa: grano('faisal-losa', '#C9C0AE'), vidrio: std('#5E7E96', 0.2, 0.5), oro: oro(), sombra: std('#6F685C', 0.85),
  });
  t.pieza('losa', cajaG(210, 210, 1.6), {matriz: M(0, 0, -1.6)});
  t.pieza('losa', cajaG(130, 130, 3.4), {ao: 0.8});
  // Cubierta: ocho planos triangulares desde un octógono en la base hasta la cima, en dos pisos.
  const N = 8;
  const R0 = 55;
  const base = radios(poligono(N, R0, Math.PI / N), 8 * 8);
  const k = (z: number, e: number) => anillo(base, z, e);
  t.pieza('hormigon', loftG([k(3.4, 1), k(14, 0.86), k(26, 0.5), k(38, 0.04)], true, true), {uv: 'propia', pliegue: 0.2, ao: 0.82, rampa: 14});
  // Fachada de cristal en la cara principal (sur): triángulo acristalado.
  t.pieza('vidrio', memo('mas-faisal-vidrio', () => {
    const a = 55 * Math.cos(Math.PI / N);
    const s = new THREE.Shape([new THREE.Vector2(-a * 0.42, 0), new THREE.Vector2(a * 0.42, 0), new THREE.Vector2(0, 22)]);
    return new THREE.ExtrudeGeometry(s, {depth: 0.6, bevelEnabled: false}).rotateX(Math.PI / 2).rotateZ(Math.PI).translate(0, 0.3, 0);
  }), {matriz: M(0, -R0 * Math.cos(Math.PI / N) * 0.99, 3.6, 0, 1, 1, 1), uv: 'caja', ao: 1});
  // Cuatro alminares de 79 m en las esquinas del patio.
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const x = sx * 78;
    const y = sy * 78;
    t.pieza('alminar', cilG(4.6, 3.4, 10, 8), {matriz: M(x, y, 0), pliegue: 0.6, ao: 0.8});
    t.pieza('alminar', cilG(3.2, 2.3, 56, 8), {matriz: M(x, y, 10), pliegue: 0.6, ao: 0.9, rampa: 20});
    for (const z of [36, 58]) t.pieza('alminar', cilG(3.6, 4.4, 1.6, 8), {matriz: M(x, y, z), pliegue: 0.6});
    t.pieza('alminar', cilG(2.5, 2.3, 4, 8), {matriz: M(x, y, 66), pliegue: 0.6});
    t.pieza('alminar', cilG(3.1, 3.1, 1.2, 8), {matriz: M(x, y, 70)});
    t.pieza('alminar', cilG(2.9, 0.18, 8, 8), {matriz: M(x, y, 71.2), pliegue: 0.6});
    t.pieza('oro', cilG(0.2, 0.05, 2.5, 6), {matriz: M(x, y, 79)});
  }
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Mausoleo de Ho Chi Minh (Hanói) ───────────────────────────────────────────────
// 1973-1975. ≈21,6 m de alto (Wikipedia: 21,6 m) y ≈41,2 m de lado; zócalo de granito gris con 34 columnas en el
// pórtico, cuerpo central de mármol gris-rojizo y gran cubierta plana de dos niveles en voladizo, con las gradas de
// la tribuna delante. Incertidumbre: dimensiones del zócalo, número y paso de las columnas y vuelo de la cubierta
// estimados de fotos; la plaza Ba Dinh se reduce a una losa.
const mausoleoHoChiMinh = () => {
  const g = new THREE.Group();
  const t = new Taller({
    granito: silleria('hcm-gran', '#8C8B88', 5, 8, '#6E6D6A', [14, 4], 0.2, 0.8), muro: grano('hcm-muro', '#B67C72', 'rgba(60,30,25,A)', [7, 7], 0.55),
    gris: grano('hcm-gris', '#9A9A97', 'rgba(40,40,40,A)', [7, 7], 0.6), losa: grano('hcm-losa', '#CFC8B8'), techo: std('#6B6A67', 0.6), bandera: std('#B3261E', 0.6),
  });
  t.pieza('losa', cajaG(90, 80, 0.4), {matriz: M(0, 0, -0.4)});
  // Zócalo de tres gradas y bloque central.
  t.pieza('granito', loftG([anilloRect(-24, 24, -24, 24, 0, 4), anilloRect(-21, 21, -21, 21, 4, 4)]), {uv: 'propia', pliegue: 0.3, ao: 0.8});
  t.pieza('muro', cajaG(31, 31, 14.5), {matriz: M(0, 0, 4), ao: 0.8, rampa: 6});
  // Pórtico de 34 columnas (10 por cara larga, 7 por cara corta, en el perímetro).
  const colAlto = 12.6;
  const L = 17.4;
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const x = -L + (2 * L * i) / n;
    for (const s of [-1, 1]) t.pieza('gris', cajaG(1.3, 1.3, colAlto), {matriz: M(x, s * L, 4), ao: 0.85});
  }
  for (let i = 1; i < n - 1; i++) {
    const y = -L + (2 * L * i) / n;
    for (const s of [-1, 1]) t.pieza('gris', cajaG(1.3, 1.3, colAlto), {matriz: M(s * L, y, 4), ao: 0.85});
  }
  // Cubierta de dos niveles en voladizo.
  t.pieza('techo', cajaG(2 * L + 4, 2 * L + 4, 1.6), {matriz: M(0, 0, 4 + colAlto), ao: 0.95});
  t.pieza('techo', cajaG(2 * L + 2, 2 * L + 2, 1.2), {matriz: M(0, 0, 4 + colAlto + 1.6)});
  t.pieza('techo', cajaG(2 * L - 3, 2 * L - 3, 0.7), {matriz: M(0, 0, 4 + colAlto + 2.8)});
  t.pieza('bandera', cajaG(0.2, 3.4, 2.2), {matriz: M(0, 0, 4 + colAlto + 3.5 + 6.5)});
  t.pieza('techo', cilG(0.12, 0.12, 8.6, 6), {matriz: M(0, 0, 4 + colAlto + 3.5)});
  // Gradas de la tribuna frente a la fachada principal (sur).
  for (let i = 0; i < 4; i++) t.pieza('granito', cajaG(36, 2.4, 0.5 * (4 - i)), {matriz: M(0, -(24 + 1.2 + i * 2.2), 0)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Landmark 81 (Ciudad Ho Chi Minh) ──────────────────────────────────────────────
// 2018 (Atkins). 461,2 m, 81 plantas (CTBUH): la torre más alta de Vietnam. Fuste de planta rectangular que se
// estrecha en retranqueos (≈57 m de lado en la base a ≈30 m en lo alto) y remata en una aguja de ≈45 m; piel de muro
// cortina azul-grisácea con aletas verticales. Incertidumbre: reparto y tamaño de los retranqueos, estimados de fotos.
const landmark81 = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'lm81', cols: 14, filas: 8, modU: 1.8, modV: 4, cielo: '#9FB8C9', suelo: '#32485A', montante: '#D5DCE1', aletas: 1,
      colorAletas: '#E3E8EC', gm: 0.05, brillo: 0.7}),
    banda: acero('#C3C9CE', 0.35), podio: vidrio({clave: 'lm81-pod', cols: 12, filas: 3, modU: 3, modV: 6, cielo: '#A9BECB', suelo: '#425668', montante: '#C8D0D6', forjado: 0.2}),
    aguja: acero('#D9DDE0', 0.28), baliza: luz('#FF2A1A', 3),
  });
  const N = 64;
  const planta = (lado: number, esq: number) => radios(poligono(4, lado * Math.SQRT1_2 * 1.0, Math.PI / 4, esq), N);
  const tramos: [number, number, number][] = [[0, 46, 29], [46, 190, 27], [190, 300, 24], [300, 400, 21], [400, 440, 17]];
  const tr: Tramo[] = tramos.map(([z0, z1, lado], i) => ({z0, z1, r: planta(lado, 4), e0: 1, e1: i === tramos.length - 1 ? 0.7 : 0.9}));
  t.pieza('vidrio', pilaG(tr), {uv: 'propia', pliegue: 0.4, ao: 0.8, rampa: 14});
  // Bandas de retranqueo.
  for (const [, z1, lado] of tramos.slice(0, -1)) t.pieza('banda', loftG([anillo(planta(lado * 0.93, 4), z1 - 1.6), anillo(planta(lado * 0.93, 4), z1 + 0.4)], true, true), {uv: 'propia', pliegue: 0.4});
  t.pieza('podio', cajaG(80, 64, 14), {matriz: M(0, 0, -0.1), ao: 0.8});
  // Corona y aguja (hasta 461 m).
  t.pieza('vidrio', pilaG([{z0: 440, z1: 462 - 22, r: planta(12, 3), e0: 1, e1: 0.5}]), {uv: 'propia', pliegue: 0.4});
  t.pieza('aguja', cilG(2.6, 0.2, 42, 12), {matriz: M(0, 0, 440 - 2)});
  t.pieza('baliza', esferaG(1, 8, 6), {matriz: M(0, 0, 461)});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Catedral de Notre-Dame (Ciudad Ho Chi Minh) ───────────────────────────────────
// 1877-1880 (Jules Bourard), ladrillo rojo traído de Marsella sin enlucir. Dos torres cuadradas de 58,6 m (Wikipedia)
// con las agujas de hierro de 1895, fachada con portal central, rosetón y nicho de la Virgen; nave de ≈91 m de largo
// con cubierta a dos aguas de teja y ábside. Incertidumbre: planta de las torres (≈10 m de lado), largo y ancho de
// la nave estimados de plano; la estatua de la Virgen de la plaza (1959) no se modela.
const catedralSaigon = () => {
  const g = new THREE.Group();
  const t = new Taller({
    ladrillo: grano('saigon-lad', '#B65A3C', 'rgba(60,25,15,A)', [8, 6], 0.8), piedra: grano('saigon-pie', '#D6CEBC'), teja: grano('saigon-teja', '#9C3E2B', 'rgba(255,255,255,A)', [4, 4], 0.6),
    hierro: acero('#3A3B3D', 0.5), sombra: std('#43372E', 0.85), losa: grano('saigon-losa', '#C2B9A6'),
  });
  t.pieza('losa', cajaG(60, 110, 0.4), {matriz: M(0, -4, -0.4)});
  // Nave y crucero (eje largo en y; fachada a −y).
  t.pieza('ladrillo', cajaG(20, 70, 18), {matriz: M(0, 36, 0), ao: 0.8, rampa: 8});
  t.pieza('teja', memo('mas-saigon-cub', () => extruirG('mas-saigon-cub-p', [[-11, 0], [11, 0], [0, 8]], 72, 0)), {matriz: M(0, 36, 18), uv: 'caja', pliegue: 0.2});
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) t.pieza('sombra', vanoG('mas-saigon-v', 1.1, 6, 8, 0.3, 4), {matriz: M(s * 10.02, 8 + i * 8, 4, Math.PI / 2), color: '#3A2F26'});
  // Ábside.
  t.pieza('ladrillo', cilG(8, 8, 14, 16), {matriz: M(0, 72, 0), pliegue: 0.5});
  t.pieza('teja', cupulaG(8.3, false, 16), {matriz: M(0, 72, 14), pliegue: 0.8});
  // Fachada: cuerpo central y dos torres de 58,6 m.
  t.pieza('ladrillo', cajaG(27, 8, 24), {matriz: M(0, -2, 0), ao: 0.8, rampa: 8});
  t.pieza('sombra', vanoG('mas-saigon-p', 2.4, 8, 10, 0.5, 0), {matriz: M(0, -6.05, 0), color: '#33271F'});
  t.pieza('piedra', cilG(2.4, 2.4, 0.4, 20), {matriz: M(0, -6.2, 15), pliegue: 0.5});
  t.pieza('piedra', cajaG(2, 0.6, 3.4), {matriz: M(0, -6.1, 18.8), ao: 1});
  for (const s of [-1, 1]) {
    const x = s * 9.5;
    t.pieza('ladrillo', cajaG(9.6, 9.6, 36), {matriz: M(x, -2, 0), ao: 0.78, rampa: 10});
    t.pieza('piedra', cajaG(10.4, 10.4, 0.9), {matriz: M(x, -2, 26)});
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI / 2);
      t.pieza('sombra', vanoG('mas-saigon-c', 1.5, 5, 7.6, 0.4, 0), {matriz: M(x + Math.sin(a) * 4.85, -2 - Math.cos(a) * 4.85, 36.4 - 0.4 + 0.5, a), color: '#2F251E'});
    }
    t.pieza('ladrillo', cajaG(9.2, 9.2, 8), {matriz: M(x, -2, 36), ao: 1});
    t.pieza('piedra', cajaG(10.4, 10.4, 0.9), {matriz: M(x, -2, 44)});
    t.pieza('hierro', tornoG('mas-saigon-aguja', [[0.01, 44.8], [4.6, 44.9], [3.6, 48], [1.6, 52.5], [0.6, 56], [0.01, 59]], 4), {matriz: M(x, -2, 0, Math.PI / 4), pliegue: 0.4});
    t.pieza('hierro', cilG(0.12, 0.04, 3.6, 5), {matriz: M(x, -2, 57)});
  }
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Puerta de la India (Bombay) ───────────────────────────────────────────────────
// 1911-1924 (George Wittet), basalto amarillo de estilo indosarraceno. 26 m de alto (Wikipedia), arco central de 15 m
// de altura y cúpula central de Ø 15 m sobre cuatro torretas; frente al mar (este-sureste). Incertidumbre: ancho
// (≈48 m con los vanos laterales y las escaleras al embarcadero) y fondo (≈20 m), estimados; el rumbo de la fachada
// al mar es aproximado.
const puertaBombay = () => {
  const g = new THREE.Group();
  const t = new Taller({
    basalto: silleria('bombay', '#D8B87A', 18, 6, '#B39556', [10, 8], 0.3, 1.3), sombra: std('#5A4A36', 0.85), cupula: grano('bombay-cup', '#CDAE72', 'rgba(70,50,20,A)', [6, 6], 0.65),
    losa: grano('bombay-losa', '#B7AE9A'),
  });
  t.pieza('losa', cajaG(60, 34, 0.6), {matriz: M(0, 0, -0.6)});
  const W = 12.5;
  const contorno: P2[] = [[W, 0], [W, 18], [-W, 18], [-W, 0], ...arcoPts(5.6, 11, 15.4, 0).reverse()];
  t.pieza('basalto', extruirG('mas-bombay-c', contorno, 20, 0.2), {ao: 0.8, rampa: 6, uv: 'caja'});
  // Zaguanes laterales: dos cuerpos bajos con su arco menor a cada lado.
  for (const s of [-1, 1]) {
    t.pieza('basalto', cajaG(9, 20, 9), {matriz: M(s * 17, 0, 0), ao: 0.8, uv: 'caja'});
    t.pieza('basalto', cajaG(9.6, 20.6, 0.5), {matriz: M(s * 17, 0, 9)});
    t.pieza('sombra', vanoG('mas-bombay-l', 1.8, 4.4, 6, 0.4, 0), {matriz: M(s * 17, -10.1, 0), color: '#4A3C2A'});
    t.pieza('sombra', vanoG('mas-bombay-l', 1.8, 4.4, 6, 0.4, 0), {matriz: M(s * 17, 10.1, 0), color: '#4A3C2A'});
  }
  // Cornisa, ático y cúpula central con cuatro torretas.
  t.pieza('basalto', cajaG(2 * W + 0.8, 20.8, 1), {matriz: M(0, 0, 18)});
  t.pieza('basalto', cajaG(2 * W - 3, 16, 1.6), {matriz: M(0, 0, 19)});
  t.pieza('basalto', cilG(7.6, 7.6, 3.4, 24), {matriz: M(0, 0, 20.6), pliegue: 0.6});
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    t.pieza('sombra', vanoG('mas-bombay-t', 0.7, 1.8, 2.5, 0.3, 0), {matriz: M(Math.cos(a) * 7.62, Math.sin(a) * 7.62, 21.4, a - Math.PI / 2)});
  }
  const domo: P2[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * (Math.PI / 2);
    domo.push([7.7 * Math.cos(a), 24 + 3.6 * Math.sin(a) ** 1.1]);
  }
  t.pieza('cupula', tornoG('mas-bombay-domo', domo, 36), {pliegue: 0.8, ao: 0.95});
  t.pieza('basalto', cilG(0.4, 0.1, 1.8, 8), {matriz: M(0, 0, 27.4)});
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const x = sx * (W - 1.6);
    const y = sy * 7.2;
    t.pieza('basalto', cilG(1.6, 1.5, 4, 12), {matriz: M(x, y, 20), pliegue: 0.6});
    t.pieza('cupula', cupulaG(1.8, false, 14), {matriz: M(x, y, 24), pliegue: 0.8});
    t.pieza('basalto', cilG(0.12, 0.04, 1.6, 5), {matriz: M(x, y, 25.7)});
  }
  // Arcos ciegos y nichos en las caras.
  for (const s of [-1, 1]) for (const x of [-9, 9]) t.pieza('sombra', vanoG('mas-bombay-n', 1.2, 5, 6.4, 0.3, 2), {matriz: M(x, s * 10.02, 0)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Vidhana Soudha (Bangalore) ────────────────────────────────────────────────────
// 1956 (Kengal Hanumanthaiah; arquitecto B. R. Manickam), estilo neo-dravidiano con influencias indosarracenas. Sede de la asamblea y la
// secretaría de Karnataka: ≈ 213 × 105 m y 46 m de altura a la cúpula central (Wikipedia: «46 m»), granito gris claro con un pórtico de 12
// columnas monolíticas, un cuerpo central con cúpula escalonada y cuatro pabellones de esquina. Incertidumbre: huella (≈ 213 × 105 m),
// perfil de la cúpula (escalonada, dravidiana) y altura de los alas (≈ 24 m), estimados de fotos.
const vidhanaSoudha = () => {
  const g = new THREE.Group();
  const t = new Taller({
    granito: silleria('vidh-gran', '#B8B4AA', 22, 9, '#8D8A82', [16, 26], 0.2, 0.9), claro: grano('vidh-claro', '#D2CEC3', 'rgba(70,65,55,A)', [8, 8], 0.7),
    sombra: std('#4C4A43', 0.85), oro: oro(), losa: grano('vidh-losa', '#B7B1A2'), escalera: grano('vidh-esc', '#CFCABD', 'rgba(70,65,55,A)', [8, 8], 0.8),
  });
  t.pieza('losa', cajaG(250, 150, 0.5), {matriz: M(0, 0, -0.5)});
  t.pieza('granito', cajaG(213, 78, 24), {matriz: M(0, 0, 3), ao: 0.78, rampa: 8});
  t.pieza('granito', cajaG(213, 100, 3), {ao: 0.8});
  t.pieza('claro', cajaG(215, 80, 1.6), {matriz: M(0, 0, 27)});
  for (let i = 0; i < 30; i++) for (const s of [-1, 1]) if (Math.abs(-102 + i * 7.1) > 34 || s > 0) t.pieza('sombra', vanoG('mas-vidh-v', 1.1, 4.4, 6, 0.3, 0), {matriz: M(-102 + i * 7.1, s * 39.05, 8), color: '#33312B'});
  // Pórtico central de 12 columnas con escalinata y frontón; cuerpo central con cúpula escalonada.
  hilera(t, 'claro', -26, -53, 26, -53, 12, 3, 22, 1.5);
  t.pieza('claro', cajaG(60, 12, 2.2), {matriz: M(0, -50, 25)});
  t.pieza('granito', cajaG(60, 12, 7), {matriz: M(0, -47, 27.2)});
  for (let i = 0; i < 10; i++) t.pieza('escalera', cajaG(50, 1.6, 0.3 * (10 - i)), {matriz: M(0, -60 - i * 1.2, 0), ao: 0.9});
  t.pieza('granito', cajaG(44, 44, 10), {matriz: M(0, 0, 27), ao: 0.9});
  const cuerpos: [number, number, number][] = [[18, 8, 37], [14, 5, 45], [11, 5, 50], [8, 4, 55]];
  for (const [r, h, z] of cuerpos) t.pieza('granito', cilG(r, r, h, 24), {matriz: M(0, 0, z - 8), pliegue: 0.5});
  t.pieza('granito', tornoG('mas-vidh-cup', [[16, 37], [15, 40], [11, 43.6], [6, 46], [1.4, 48.2]], 24), {matriz: M(0, 0, 0), pliegue: 0.6});
  t.pieza('oro', cilG(0.3, 0.05, 5, 6), {matriz: M(0, 0, 48)});
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    t.pieza('granito', cajaG(16, 16, 14), {matriz: M(sx * 98, sy * 28, 27), ao: 0.9});
    t.pieza('granito', tornoG('mas-vidh-esq', [[9, 41], [7, 43], [4, 46], [1, 49]], 4), {matriz: M(sx * 98, sy * 28, 0, Math.PI / 4), pliegue: 0.3});
  }
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

/** Hilera de columnas (fustes) entre dos puntos de un mismo plano z. */
function hilera(t: Taller, k: string, x0: number, y0: number, x1: number, y1: number, n: number, z: number, h: number, r: number) {
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0.5 : i / (n - 1);
    t.pieza(k, cilG(r, r * 0.92, h, 12), {matriz: M(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, z), pliegue: 0.6, ao: 0.9});
  }
}

// ── Jatiya Sangsad Bhaban, Parlamento de Bangladés (Daca) ─────────────────────────
// 1961-1982 (Louis I. Kahn). Complejo de ≈ 84 ha (el edificio, ≈ 200 m): un volumen central octogonal (la sala de la asamblea, ≈ 33 m de
// alto) rodeado por ocho cuerpos de hormigón y mármol blanco (cilindros, prismas y torres) con enormes aberturas circulares y
// triangulares, sobre un lago. Incertidumbre: altura de cada cuerpo (≈ 20-33 m), tamaño de las aberturas y orden alrededor del octógono,
// estimados de fotos y planos publicados; el lago y los jardines se reducen a una losa.
const jatiyaSangsad = () => {
  const g = new THREE.Group();
  const t = new Taller({
    horm: grano('jat-horm', '#B9B5AA', 'rgba(60,55,45,A)', [8, 8], 0.8), marmol: grano('jat-marm', '#EFEBE0', 'rgba(90,85,75,A)', [6, 6], 0.5), agua: agua(),
    hueco: std('#2C2A27', 0.9), losa: grano('jat-losa', '#BDB6A5'),
  });
  t.pieza('agua', cajaG(300, 260, 0.3), {matriz: M(0, 0, -0.6)});
  t.pieza('losa', cajaG(210, 190, 1.2), {matriz: M(0, 0, -0.3)});
  // Sala central octogonal con bandas de mármol.
  const oct = radios(poligono(8, 24, Math.PI / 8), 64);
  t.pieza('horm', loftG([anillo(oct, 0.9), anillo(oct, 33)]), {uv: 'propia', pliegue: 0.3, ao: 0.8, rampa: 10});
  for (const z of [8, 17, 26]) t.pieza('marmol', loftG([anillo(oct, z, 1.01), anillo(oct, z + 1.2, 1.01)], false, false), {uv: 'propia'});
  t.pieza('horm', loftG([anillo(oct, 33), anillo(oct, 33, 0.82)], false, true), {uv: 'propia'});
  // Ocho cuerpos periféricos alternando cilindros y prismas, con aberturas circulares y triangulares en sus caras.
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const x = Math.cos(a) * 50;
    const y = Math.sin(a) * 50;
    const alto = k % 2 ? 24 : 30;
    if (k % 2) {
      t.pieza('horm', cilG(13, 13, alto, 32), {matriz: M(x, y, 0.9), pliegue: 0.6, ao: 0.8, rampa: 8});
      t.pieza('marmol', cilG(13.3, 13.3, 1.6, 32), {matriz: M(x, y, 0.9 + alto * 0.5), pliegue: 0.6});
      t.pieza('hueco', cilG(8.4, 8.4, 0.4, 32).clone().rotateX(Math.PI / 2), {matriz: M(x - Math.cos(a) * 12.9, y - Math.sin(a) * 12.9, 0.9 + alto * 0.5, a + Math.PI / 2), ao: 1});
    } else {
      t.pieza('horm', cajaG(24, 18, alto), {matriz: M(x, y, 0.9, a + Math.PI / 2), ao: 0.8, rampa: 8});
      t.pieza('marmol', cajaG(24.4, 18.4, 1.6), {matriz: M(x, y, 0.9 + alto * 0.55, a + Math.PI / 2)});
      t.pieza('hueco', cilG(7, 7, 0.4, 28), {matriz: M(x + Math.cos(a) * 9.1, y + Math.sin(a) * 9.1, 0.9 + alto * 0.28, a + Math.PI / 2).clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)), ao: 1});
    }
  }
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

export const MONUMENTOS_MAS_ASIA: Record<string, {nombre: string; ciudad: string; metros: [number, number, number]; crear: () => THREE.Group}> = {
  'castillo-osaka': {nombre: 'Castillo de Osaka', ciudad: 'Osaka', metros: [44, 38, 57], crear: nueva(castilloOsaka)},
  'torre-juche': {nombre: 'Torre Juche', ciudad: 'Pionyang', metros: [52, 52, 170], crear: nueva(torreJuche)},
  'arco-triunfo-pionyang': {nombre: 'Arco del Triunfo de Pionyang', ciudad: 'Pionyang', metros: [54, 35, 61], crear: nueva(arcoPionyang)},
  'templo-cielo': {nombre: 'Templo del Cielo (Salón de las Oraciones)', ciudad: 'Pekín', metros: [92, 92, 44], crear: nueva(temploCielo)},
  'torre-canton': {nombre: 'Torre de Cantón', ciudad: 'Cantón', metros: [92, 92, 601], crear: nueva(torreCanton)},
  'torre-grulla-amarilla': {nombre: 'Torre de la Grulla Amarilla', ciudad: 'Wuhan', metros: [48, 48, 59], crear: nueva(torreGrulla)},
  monas: {nombre: 'Monumento Nacional (Monas)', ciudad: 'Yakarta', metros: [80, 80, 132], crear: nueva(monas)},
  'wat-arun': {nombre: 'Wat Arun', ciudad: 'Bangkok', metros: [78, 78, 70], crear: nueva(wasArun)},
  'qutub-minar': {nombre: 'Qutb Minar', ciudad: 'Delhi', metros: [32, 32, 74], crear: nueva(qutubMinar)},
  'victoria-memorial': {nombre: 'Victoria Memorial', ciudad: 'Calcuta', metros: [120, 96, 60], crear: nueva(victoriaMemorial)},
  'mazar-e-quaid': {nombre: 'Mazar-e-Quaid', ciudad: 'Karachi', metros: [96, 96, 43], crear: nueva(mazarQuaid)},
  'mezquita-faisal': {nombre: 'Mezquita Faisal', ciudad: 'Islamabad', metros: [210, 210, 83], crear: nueva(mezquitaFaisal)},
  'mausoleo-ho-chi-minh': {nombre: 'Mausoleo de Ho Chi Minh', ciudad: 'Hanói', metros: [90, 80, 29], crear: nueva(mausoleoHoChiMinh)},
  'landmark-81': {nombre: 'Landmark 81', ciudad: 'Ciudad Ho Chi Minh', metros: [80, 64, 480], crear: nueva(landmark81)},
  'catedral-notre-dame-saigon': {nombre: 'Catedral de Notre-Dame de Saigón', ciudad: 'Ciudad Ho Chi Minh', metros: [60, 139, 61], crear: nueva(catedralSaigon)},
  'vidhana-soudha': {nombre: 'Vidhana Soudha', ciudad: 'Bangalore', metros: [250, 150, 50], crear: nueva(vidhanaSoudha)},
  'jatiya-sangsad-bhaban': {nombre: 'Jatiya Sangsad Bhaban (Parlamento)', ciudad: 'Daca', metros: [300, 260, 33], crear: nueva(jatiyaSangsad)},
  'puerta-india-bombay': {nombre: 'Puerta de la India (Bombay)', ciudad: 'Bombay', metros: [60, 34, 30], crear: nueva(puertaBombay)},
};
