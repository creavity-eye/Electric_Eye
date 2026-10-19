// Un icono por ciudad · América y Oceanía (ciudades que no tenían monumento 3D): Los Ángeles, Houston, Vancouver, La Habana,
// Lima, Caracas, Santiago, São Paulo, Brasilia, Melbourne y Auckland. Modelos procedurales con las herramientas de
// src/monumentos-asia-africa.ts y su misma API (x = este, y = norte, z = arriba; metros; normalizado a dimensión mayor = 1
// con las medidas reales en userData.metros). Cada pieza lleva en su comentario las medidas con su fuente (Wikipedia,
// CTBUH, propietario) y su incertidumbre: lo marcado «estimado» sale de planos y fotos publicadas.
import * as THREE from 'three';
import {Taller, M, cajaG, cilG, esferaG, tornoG, extruirG, loftG, anillo, anilloRect, radios, poligono, circulo, pilaG, barras, std, vidrio,
  acero, oro, grano, silleria, luz, agua, normalizar, nueva, cupulaG, arcoPts, vanoG} from './monumentos-asia-africa';
import type {P2, V3, Anillo, Tramo} from './monumentos-asia-africa';
import {lienzo, azar} from './kit-vehiculos';

// ── Letrero de Hollywood (Los Ángeles) ────────────────────────────────────────────
// 1923 (anuncio «Hollywoodland»; reconstruido en 1978 y 2005). Nueve letras blancas de 13,7 m (45 pies) de alto en la ladera
// sur del monte Lee, a 524 m de altitud, que forman una línea de ≈ 137 m (450 pies) algo curva; cada una, un panel de chapa
// sobre una estructura de postes. Incertidumbre: ancho de cada letra (≈ 9-12 m) y separación, estimados de fotos; la ladera
// se reduce a una pendiente sin relieve.
const letreroHollywood = () => {
  const g = new THREE.Group();
  const letras = 'HOLLYWOOD';
  const anchos: Record<string, number> = {H: 11.4, O: 12.4, L: 9.8, Y: 11.8, W: 15.6, D: 11.6};
  const mats: Record<string, THREE.Material & {userData: {tile?: P2}}> = {};
  const glifos = [...new Set(letras)];
  for (const l of glifos) {
    const tex = lienzo(`mas-hw-${l}`, 256, 320, (c, W, H) => {
      c.clearRect(0, 0, W, H);
      c.fillStyle = '#FFFFFF';
      c.font = `bold ${Math.round(H * 0.98)}px "Arial Black", Arial, Helvetica, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      c.save();
      c.translate(W / 2, H * 0.94);
      c.scale(W / (c.measureText(l).width + 8), 1);
      c.fillText(l, 0, 0);
      c.restore();
    });
    const m = new THREE.MeshStandardMaterial({color: '#FFFFFF', map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, vertexColors: true});
    m.userData.tile = [1, 1];
    mats[`l${l}`] = m as THREE.Material & {userData: {tile?: P2}};
  }
  const t = new Taller({
    ...mats, ladera: grano('hw-lad', '#6E5E3E', 'rgba(255,255,255,A)', [20, 20], 0.95), poste: acero('#7E858A', 0.5), seco: grano('hw-seco', '#B8A878', 'rgba(60,50,30,A)', [14, 14], 0.95),
  });
  // Ladera: plano inclinado con matorral y base de las letras.
  t.pieza('ladera', loftG([anilloRect(-80, 80, -26, 22, -8, 4), anilloRect(-76, 76, -14, 20, 0, 4)]), {uv: 'propia', pliegue: 0.2});
  t.pieza('seco', cajaG(150, 12, 0.6), {matriz: M(0, -1, -0.3)});
  let total = 0;
  for (const l of letras) total += anchos[l];
  const sep = 4.4;
  const largo = total + sep * (letras.length - 1);
  let x = -largo / 2;
  for (let i = 0; i < letras.length; i++) {
    const l = letras[i];
    const w = anchos[l];
    const cx = x + w / 2;
    const giro = -(cx / (largo / 2)) * 0.06;
    const y = 0.0025 * cx * cx / 20 - 1.5;
    const plano = new THREE.PlaneGeometry(w, 13.7);
    plano.rotateX(Math.PI / 2).translate(0, 0, 6.85);
    t.pieza(`l${l}`, plano, {matriz: M(cx, y, 1.2, giro), uv: 'propia', ao: 1});
    // Postes de apoyo por detrás.
    for (const dx of [-w * 0.3, w * 0.3]) t.pieza('poste', cajaG(0.4, 0.4, 7), {matriz: M(cx + dx, y + 0.9, 0.5, giro)});
    x += w + sep;
  }
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── U.S. Bank Tower (Los Ángeles) ─────────────────────────────────────────────────
// 1989 (Henry N. Cobb, I. M. Pei & Partners). 310 m, 73 plantas (CTBUH): la más alta del oeste del Misisipi cuando se acabó.
// Planta cuadrada de 55 m con esquinas recortadas y un cuerpo cilíndrico semitransparente («corona») en lo alto, con terrazas
// retranqueadas y una torre cilíndrica de vidrio a las plantas altas. Incertidumbre: retranqueos y el diámetro del cilindro (≈ 28 m),
// estimados de alzados; la escalinata (Bunker Hill Steps) no se modela.
const usBankTower = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'usbank', cols: 14, filas: 10, modU: 2, modV: 3.9, cielo: '#9DB4C4', suelo: '#2F4455', montante: '#C9D2D8', gm: 0.04, brillo: 0.7}),
    corona: vidrio({clave: 'usbank-c', cols: 10, filas: 6, modU: 3, modV: 3.9, cielo: '#D5E5F0', suelo: '#7B9DB5', montante: '#EEF3F6', gm: 0.05, brillo: 0.9}),
    banda: acero('#A3ABB2', 0.4), podio: grano('usbank-pod', '#B6AFA0'), baliza: luz('#FF2A1A', 3),
  });
  const N = 96;
  const planta = radios(poligono(4, 55 * Math.SQRT1_2, Math.PI / 4, 6), N);
  const tr: Tramo[] = [{z0: 0, z1: 120, r: planta, e0: 1, e1: 1}, {z0: 120, z1: 230, r: planta, e0: 0.96, e1: 0.9}, {z0: 230, z1: 262, r: planta, e0: 0.84, e1: 0.72}];
  t.pieza('vidrio', pilaG(tr), {uv: 'propia', pliegue: 0.4, ao: 0.8, rampa: 14});
  for (const z of [120, 230]) t.pieza('banda', loftG([anillo(planta, z - 1.2, 1.0), anillo(planta, z + 0.4, 1.0)], true, true), {uv: 'propia'});
  // Corona: torre cilíndrica retranqueada con terrazas.
  t.pieza('corona', cilG(15, 15, 40, 40), {matriz: M(0, 0, 262), uv: 'propia', pliegue: 0.6});
  t.pieza('banda', cilG(17, 17, 1.4, 40), {matriz: M(0, 0, 262), pliegue: 0.6});
  t.pieza('corona', cilG(11, 11, 8, 32), {matriz: M(0, 0, 302), pliegue: 0.6});
  t.pieza('banda', cilG(12, 12, 1, 32), {matriz: M(0, 0, 300), pliegue: 0.6});
  t.pieza('banda', cilG(0.5, 0.2, 6, 8), {matriz: M(0, 0, 310)});
  t.pieza('baliza', esferaG(0.6, 8, 6), {matriz: M(0, 0, 316)});
  t.pieza('podio', cajaG(80, 80, 10), {matriz: M(0, 0, -0.1), ao: 0.8});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── JPMorgan Chase Tower (Houston) ────────────────────────────────────────────────
// 1982 (I. M. Pei & Partners). 305 m, 75 plantas (CTBUH): el edificio más alto de Texas. Planta octogonal de lados desiguales (esquinas
// achaflanadas y cortes en las fachadas), de acero y vidrio con muro cortina gris-bronce y un remate plano, sin aguja; a sus pies,
// el Jardín de Esculturas. Incertidumbre: lado (≈ 51 m) y ancho de los chaflanes, estimados de fotos; la plaza no se modela.
const chaseTower = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'chase', cols: 14, filas: 12, modU: 1.7, modV: 3.9, cielo: '#9CA9B2', suelo: '#3A4750', montante: '#B2BBC0', gm: 0.04, brillo: 0.6}),
    banda: acero('#8E979D', 0.4), plaza: grano('chase-plaza', '#BDB6A5'), baliza: luz('#FF2A1A', 3),
  });
  const N = 128;
  const planta = radios(poligono(4, 54 * Math.SQRT1_2, Math.PI / 4, 12), N);
  t.pieza('vidrio', pilaG([{z0: 0, z1: 305, r: planta}]), {uv: 'propia', pliegue: 0.4, ao: 0.8, rampa: 14});
  for (let z = 60; z < 300; z += 60) t.pieza('banda', loftG([anillo(planta, z - 1, 1.002), anillo(planta, z + 0.6, 1.002)], false, false), {uv: 'propia'});
  t.pieza('banda', cajaG(48, 48, 1.2), {matriz: M(0, 0, 305)});
  t.pieza('baliza', esferaG(0.8, 8, 6), {matriz: M(0, 0, 306.2)});
  t.pieza('plaza', cajaG(130, 130, 0.5), {matriz: M(0, 0, -0.5)});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Canada Place (Vancouver) ──────────────────────────────────────────────────────
// 1986 (Eberhard Zeidler y otros; expo '86). Terminal de cruceros y centro de convenciones sobre un muelle de 400 m de largo en
// forma de transatlántico, con una cubierta de cinco velas de fibra de vidrio teflonada de ≈ 27 m (Wikipedia: «5 velas, cada una
// de ≈ 25 m») y el hotel Pan Pacific. Incertidumbre: tamaño de cada vela (≈ 50 × 25 m en planta) y largo del muelle (≈ 340 m
// visibles), estimados de planos y fotos.
const canadaPlace = () => {
  const g = new THREE.Group();
  const vela = std('#F5F7F8', 0.5, 0);
  void vela;
  const t = new Taller({
    pared: grano('cp-par', '#DADFE2', 'rgba(70,80,90,A)', [8, 8], 0.6), vela: grano('cp-vela', '#F6F7F8', 'rgba(90,100,110,A)', [8, 8], 0.4), cristal: std('#6F8FA3', 0.2, 0.4),
    agua: agua(), mastil: acero('#C9CED3', 0.35), losa: grano('cp-losa', '#B7B2A6'), hotel: vidrio({clave: 'cp-hotel', cols: 10, filas: 8, modU: 2, modV: 3.6, cielo: '#B8CBD8', suelo: '#415869', montante: '#D1D9DE'}),
  });
  (t.mats.vela as THREE.Material).side = THREE.DoubleSide;
  t.pieza('agua', cajaG(480, 140, 0.3), {matriz: M(10, 0, -3)});
  // Muelle en forma de casco (proa al norte-este, +x): cuerpo con costados verticales y cubierta.
  const casco: P2[] = [[-170, -30], [150, -30], [200, -8], [214, 0], [200, 8], [150, 30], [-170, 30]];
  t.pieza('pared', new THREE.ExtrudeGeometry(new THREE.Shape(casco.map(([x, y]) => new THREE.Vector2(x, y))), {depth: 10, bevelEnabled: false}), {matriz: M(0, 0, -2.4), uv: 'caja', ao: 0.8, rampa: 6});
  t.pieza('losa', cajaG(350, 54, 0.5), {matriz: M(24, 0, 7.6)});
  // Cinco velas: tiendas de planta rectangular que se elevan a una cumbrera inclinada con mástiles.
  for (let i = 0; i < 5; i++) {
    const cx = -108 + i * 56;
    const a = 26;
    const b = 17;
    t.pieza('vela', loftG([anilloRect(cx - a, cx + a, -b, b, 7.6, 4), anilloRect(cx - a * 0.78, cx + a * 0.78, -b * 0.6, b * 0.6, 17, 4), anilloRect(cx - a * 0.4, cx + a * 0.4, -b * 0.18, b * 0.18, 26.5, 4), anilloRect(cx - 1, cx + 1, -0.6, 0.6, 27.5, 4)], false, true), {uv: 'caja', pliegue: 0.2, ao: 1});
    for (const dx of [-0.5, 0.5]) t.pieza('mastil', cilG(0.4, 0.3, 18, 8), {matriz: M(cx + dx * 14, 0, 27)});
  }
  // Hotel Pan Pacific (torre de vidrio de ≈ 85 m) en el extremo oeste.
  t.pieza('hotel', cajaG(30, 40, 82), {matriz: M(-152, 0, 7.6), uv: 'caja', ao: 0.85, rampa: 12});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Capitolio de La Habana (La Habana) ────────────────────────────────────────────
// 1926-1929 (Raúl Otero, Eugenio Rayneri y otros). 91,7 m a la estatua de la cúpula (Wikipedia: «92 m de altura») de estilo
// neoclásico, con una gran escalinata de 55 peldaños, un pórtico de 12 columnas de 15 m y una cúpula sobre tambor con
// linterna y la Estatua de la República (14,6 m) en el vestíbulo; planta de ≈ 207 × 94 m. Incertidumbre: tamaño de la planta y de
// las alas, perfil de la cúpula y altura de la linterna, estimados de alzados.
const capitolioHabana = () => {
  const g = new THREE.Group();
  const t = new Taller({
    piedra: grano('hab-pie', '#E9E2D2', 'rgba(100,90,70,A)', [8, 8], 0.65), cupula: grano('hab-cup', '#CFCABC', 'rgba(70,65,55,A)', [6, 6], 0.55), oro: oro(),
    sombra: std('#5B5446', 0.85), escalera: grano('hab-esc', '#DAD3C2', 'rgba(80,75,65,A)', [8, 8], 0.8), losa: grano('hab-losa', '#BDB6A3'),
  });
  t.pieza('losa', cajaG(230, 150, 0.5), {matriz: M(0, 0, -0.5)});
  t.pieza('piedra', cajaG(207, 90, 7), {ao: 0.78});
  // Alas con ventanas y pórtico central de 12 columnas al sur (y −), con la escalinata de 55 peldaños.
  t.pieza('piedra', cajaG(207, 74, 15), {matriz: M(0, 4, 7), ao: 0.8, rampa: 8});
  t.pieza('piedra', cajaG(209, 76, 1.6), {matriz: M(0, 4, 22)});
  for (let i = 0; i < 28; i++) for (const s of [-1, 1]) if (Math.abs(-96 + i * 7.1) > 38 || s > 0) t.pieza('sombra', vanoG('mas-hab-v', 1.0, 4.4, 6.2, 0.3, 0), {matriz: M(-96 + i * 7.1, s * 33.05 + 4, 9), color: '#3F382B'});
  hilera(t, 'piedra', -30, -45.5, 30, -45.5, 12, 7, 14, 1.35);
  t.pieza('piedra', cajaG(66, 8, 1.8), {matriz: M(0, -44, 21)});
  t.pieza('piedra', extruirG('mas-hab-fr', [[-33, 0], [33, 0], [0, 6.4]], 7, 0), {matriz: M(0, -44, 22.8), uv: 'caja'});
  for (let i = 0; i < 18; i++) t.pieza('escalera', cajaG(46 - i * 0.1, 1.6, 0.4 * (18 - i)), {matriz: M(0, -50 - i * 1.3, 0), ao: 0.9});
  // Cuerpo central: base cuadrada, tambor con columnata de 16 columnas, cúpula de plomo con nervios, linterna y remate (91,7 m).
  t.pieza('piedra', cajaG(52, 52, 8), {matriz: M(0, 4, 23), ao: 0.9});
  t.pieza('piedra', cilG(22.5, 22.5, 14, 40), {matriz: M(0, 4, 31), pliegue: 0.6, ao: 0.9});
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    t.pieza('piedra', cilG(0.8, 0.75, 11, 10), {matriz: M(Math.cos(a) * 23.6, 4 + Math.sin(a) * 23.6, 32), pliegue: 0.6});
  }
  t.pieza('piedra', cilG(25, 25, 1.4, 40), {matriz: M(0, 4, 43), pliegue: 0.6});
  t.pieza('cupula', tornoG('mas-hab-cup', [[23, 44.4], [22.4, 49], [20, 58], [15.4, 67], [9, 74], [4.4, 77.6]], 48), {matriz: M(0, 4, 0), pliegue: 0.8, ao: 0.95});
  t.pieza('piedra', cilG(4.4, 4.4, 7, 16), {matriz: M(0, 4, 77.4), pliegue: 0.6});
  t.pieza('oro', tornoG('mas-hab-rem', [[4.8, 84.4], [3.6, 85.4], [1.4, 88], [0.3, 91.7]], 12), {matriz: M(0, 4, 0), pliegue: 0.6});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

/** Hilera de columnas (fustes) entre dos puntos de un mismo plano z. */
function hilera(t: Taller, k: string, x0: number, y0: number, x1: number, y1: number, n: number, z: number, h: number, r: number) {
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0.5 : i / (n - 1);
    t.pieza(k, cilG(r, r * 0.92, h, 12), {matriz: M(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, z), pliegue: 0.6, ao: 0.9});
  }
}

// ── Huaca Pucllana (Lima) ─────────────────────────────────────────────────────────
// Cultura Lima, ≈ 200-700 d. C., en el barrio de Miraflores. Gran pirámide escalonada de adobe de siete plataformas, unos
// 25 m de alto (Wikipedia), construida con «libros» de adobe encajados como los de una estantería para resistir los sismos; unos 500 × 100 m el
// conjunto de plazas y templos (la pirámide propia, ≈ 150 × 100 m). Incertidumbre: planta de cada plataforma y su altura (≈ 3,5 m),
// estimadas de planos arqueológicos; los muros bajos y las plazas se reducen a una losa.
const huacaPucllana = () => {
  const g = new THREE.Group();
  const adobe = lienzo('mas-huaca-adobe', 256, 256, (c, W, H) => {
    const r = azar(909);
    c.fillStyle = '#B8935E';
    c.fillRect(0, 0, W, H);
    for (let j = 0; j < 8; j++) {
      for (let i = 0; i < 8; i++) {
        const k = 0.9 + r() * 0.2;
        c.fillStyle = `rgb(${Math.min(255, 184 * k) | 0},${Math.min(255, 147 * k) | 0},${Math.min(255, 94 * k) | 0})`;
        const dx = i % 2 === 0 ? 0 : 6;
        c.fillRect(i * 32 + 1 + (j % 2 ? 4 : 0) - dx * 0, j * 32 + 1, 30, 30);
      }
    }
  });
  const m = new THREE.MeshStandardMaterial({color: '#FFFFFF', map: adobe, roughness: 0.95, vertexColors: true});
  m.userData.tile = [8, 8];
  const t = new Taller({adobe: m as THREE.Material & {userData: {tile?: P2}}, arena: grano('huaca-arena', '#C8B58A', 'rgba(80,60,30,A)', [12, 12], 0.95), muro: grano('huaca-muro', '#A98255', 'rgba(255,255,255,A)', [6, 6], 0.95)});
  t.pieza('arena', cajaG(220, 160, 0.4), {matriz: M(0, 0, -0.4)});
  // Siete plataformas escalonadas, la mayor al fondo; las caras del frente (sur) con rampa.
  const base = {x0: -75, x1: 75, y0: -48, y1: 48};
  for (let k = 0; k < 7; k++) {
    const ins = k * 6.4;
    const z = k * 3.55;
    t.pieza('adobe', loftG([anilloRect(base.x0 + ins, base.x1 - ins * 1.2, base.y0 + ins * 0.6, base.y1 - ins * 0.9, z, 6), anilloRect(base.x0 + ins + 0.8, base.x1 - ins * 1.2 - 0.8, base.y0 + ins * 0.6 + 0.8, base.y1 - ins * 0.9 - 0.8, z + 3.55, 6)]), {uv: 'caja', pliegue: 0.2, ao: 0.82, rampa: 4});
  }
  // Rampa de acceso, plaza y muros de las plazas bajas.
  t.pieza('adobe', loftG([anilloRect(-6, 6, -86, -48, 0, 2), anilloRect(-6, 6, -48, -48 + 0.5, 3.55, 2)]), {uv: 'caja', pliegue: 0.2});
  for (const [x, y, w, d] of [[-60, -70, 40, 3], [60, -70, 40, 3], [-90, -30, 3, 40], [90, -30, 3, 40], [0, 70, 120, 3]]) t.pieza('muro', cajaG(w, d, 4), {matriz: M(x, y, 0), ao: 0.85});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Torres de Parque Central (Caracas) ────────────────────────────────────────────
// 1979-1983 (Siso Shaw, Daniel Fernández-Shaw y otros). Dos torres gemelas de 225 m, 56 plantas (CTBUH): las más altas de Venezuela
// hasta 2010 (Oriente y Occidente); forma de losas alargadas (≈ 75 × 24 m) con núcleos de escalera en los extremos que sobresalen como
// pilares, pegadas a un zócalo comercial («Parque Central»); fachada de muro cortina bronce. Separación entre torres: 290 m entre
// los centros de sus contornos de OSM (ways 601178803 y 601165340). Incertidumbre: planta (≈ 75 × 24 m) estimada de planos; el zócalo
// entre ellas se reduce a una banda continua.
const torresParqueCentral = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'pc', cols: 14, filas: 10, modU: 1.8, modV: 3.9, cielo: '#C9B79A', suelo: '#5A4A38', montante: '#C9C0AF', gm: 0.04, brillo: 0.5}),
    hormigon: grano('pc-horm', '#B8B3A5', 'rgba(60,55,45,A)', [8, 8], 0.8), podio: grano('pc-pod', '#A39E90'), baliza: luz('#FF2A1A', 3), losa: grano('pc-losa', '#B4AE9E'),
  });
  t.pieza('losa', cajaG(380, 120, 0.5), {matriz: M(0, 0, -0.5)});
  t.pieza('podio', cajaG(360, 90, 14), {ao: 0.8, rampa: 6});
  for (const x of [-145, 145]) {
    t.pieza('vidrio', cajaG(74, 24, 211), {matriz: M(x, 0, 14), uv: 'caja', ao: 0.85, rampa: 18});
    for (const s of [-1, 1]) {
      t.pieza('hormigon', cajaG(11, 26, 225 - 14), {matriz: M(x + s * 36.5, 0, 14), ao: 0.85});
      t.pieza('hormigon', cajaG(13, 28, 1.6), {matriz: M(x + s * 36.5, 0, 225)});
    }
    t.pieza('hormigon', cajaG(76, 25.5, 1.6), {matriz: M(x, 0, 225)});
    t.pieza('baliza', esferaG(0.8, 8, 6), {matriz: M(x, 0, 227)});
  }
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Gran Torre Santiago (Santiago de Chile) ───────────────────────────────────────
// 2014 (César Pelli, Pelli Clarke Pelli). 300 m (CTBUH; 62 plantas), la más alta de Latinoamérica: prisma de vidrio de planta cuadrada
// (≈ 52 m) que se afila ligeramente y remata en un prisma truncado; encima del centro comercial Costanera Center. Incertidumbre:
// anchura (≈ 52 m en la base, ≈ 44 m arriba) y altura del remate, estimadas de fotos; los demás edificios del complejo no se
// modelan.
const granTorreSantiago = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'gts', cols: 14, filas: 12, modU: 1.7, modV: 3.8, cielo: '#A7C0D2', suelo: '#32506A', montante: '#C5CFD6', gm: 0.04, brillo: 0.75}),
    banda: acero('#9EA7AE', 0.4), podio: grano('gts-pod', '#B7B1A2'), baliza: luz('#FF2A1A', 3), mall: vidrio({clave: 'gts-mall', cols: 12, filas: 4, modU: 4, modV: 5, cielo: '#9FB5C4', suelo: '#425A6B', montante: '#CCD3D8', forjado: 0.2}),
  });
  const N = 96;
  const planta = radios(poligono(4, 52 * Math.SQRT1_2, Math.PI / 4, 2), N);
  t.pieza('vidrio', pilaG([{z0: 22, z1: 276, r: planta, e0: 1, e1: 0.86}]), {uv: 'propia', pliegue: 0.4, ao: 0.8, rampa: 16});
  t.pieza('vidrio', pilaG([{z0: 276, z1: 300, r: planta, e0: 0.86, e1: 0.6}]), {uv: 'propia', pliegue: 0.4, ao: 1});
  t.pieza('banda', loftG([anillo(planta, 275, 0.862), anillo(planta, 276.8, 0.862)], true, true), {uv: 'propia'});
  t.pieza('baliza', esferaG(0.8, 8, 6), {matriz: M(0, 0, 300.4)});
  t.pieza('mall', cajaG(150, 110, 22), {matriz: M(0, 0, -0.2), uv: 'caja', ao: 0.8, rampa: 6});
  t.pieza('podio', cajaG(160, 120, 0.6), {matriz: M(0, 0, -0.8)});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── MASP, Museu de Arte de São Paulo (São Paulo) ──────────────────────────────────
// 1968 (Lina Bo Bardi). Caja de vidrio de 74 m de largo y 29 m de fondo suspendida de dos grandes pórticos de hormigón pintado
// de rojo, con un vano libre de 74 m bajo ella (el «belvedere» de la avenida Paulista); alto total ≈ 14 m al techo del pórtico. Incertidumbre:
// alturas del pórtico y de la caja (≈ 8 y 6 m) y la sección de las vigas, estimadas de fotos; el Trianon no se modela.
const masp = () => {
  const g = new THREE.Group();
  const t = new Taller({
    rojo: grano('masp-rojo', '#B22A1E', 'rgba(255,255,255,A)', [6, 6], 0.55), vidrio: vidrio({clave: 'masp', cols: 16, filas: 3, modU: 4.6, modV: 3, cielo: '#C7D5DE', suelo: '#546B7A', montante: '#98A4AC', forjado: 0.2, colorForjado: '#8B8F92'}),
    losa: grano('masp-losa', '#C2BCAB'), hormigon: grano('masp-horm', '#A7A39A'), zocalo: grano('masp-zoc', '#9C988C'),
  });
  t.pieza('losa', cajaG(110, 80, 0.5), {matriz: M(0, 0, -0.5)});
  // Plaza elevada con el vano bajo el museo; dos pórticos rojos en los lados largos.
  t.pieza('zocalo', cajaG(78, 40, 1.2), {matriz: M(0, 0, 0)});
  for (const s of [-1, 1]) {
    const y = s * 13.4;
    for (const x of [-35, 35]) t.pieza('rojo', cajaG(2.6, 2.4, 14.2), {matriz: M(x, y, 1.2), ao: 0.85});
    t.pieza('rojo', cajaG(78, 2.4, 2.4), {matriz: M(0, y, 13.2), ao: 0.9});
    t.pieza('rojo', cajaG(78, 2.4, 2.0), {matriz: M(0, y, 1.2 + 6.4), ao: 0.95});
  }
  // Caja del museo (planta alta), suspendida entre las vigas superiores, con vidrio corrido en las fachadas.
  t.pieza('vidrio', cajaG(74, 24, 6.8), {matriz: M(0, 0, 8.4), uv: 'caja', ao: 0.9});
  t.pieza('hormigon', cajaG(74.4, 24.4, 0.5), {matriz: M(0, 0, 15.4)});
  t.pieza('hormigon', cajaG(74.4, 24.4, 0.7), {matriz: M(0, 0, 7.7)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Edificio Copan (São Paulo) ────────────────────────────────────────────────────
// 1966 (Oscar Niemeyer). 115 m, 32 plantas, 1 160 apartamentos (Wikipedia): planta en «S» de ≈ 140 m de largo con una marquesina
// sinuosa y brise-soleil horizontales de hormigón que acusan cada planta. Incertidumbre: amplitud de la S (≈ 24 m) y grosor del
// edificio (≈ 22 m), estimados de planos; el zócalo comercial sigue la misma curva.
const edificioCopan = () => {
  const g = new THREE.Group();
  const fachada = lienzo('mas-copan', 128, 256, (c, W, H) => {
    c.fillStyle = '#E9E4D6';
    c.fillRect(0, 0, W, H);
    for (let j = 0; j < 8; j++) {
      c.fillStyle = '#F7F4EA';
      c.fillRect(0, j * 32 + 20, W, 8);
      c.fillStyle = '#B7B0A0';
      c.fillRect(0, j * 32 + 28, W, 3);
      c.fillStyle = '#6F7B85';
      c.fillRect(0, j * 32 + 2, W, 14);
    }
  });
  const m = new THREE.MeshStandardMaterial({color: '#FFFFFF', map: fachada, roughness: 0.6, vertexColors: true});
  m.userData.tile = [10, 28];
  const t = new Taller({fachada: m as THREE.Material & {userData: {tile?: P2}}, losa: grano('copan-losa', '#B8B2A3'), zocalo: grano('copan-zoc', '#9E9A8C')});
  const n = 28;
  const yc = (x: number) => 22 * Math.sin((x / 70) * Math.PI);
  const arriba: V3[] = [];
  const abajo: V3[] = [];
  const mk = (z: number): Anillo => {
    const pts: V3[] = [];
    for (let i = 0; i <= n; i++) {
      const x = -70 + (140 * i) / n;
      pts.push([x, yc(x) + 11, z]);
    }
    for (let i = n; i >= 0; i--) {
      const x = -70 + (140 * i) / n;
      pts.push([x, yc(x) - 11, z]);
    }
    return {z, pts};
  };
  void arriba;
  void abajo;
  t.pieza('fachada', loftG([mk(0), mk(115)]), {uv: 'propia', pliegue: 0.35, ao: 0.82, rampa: 14});
  // Marquesina sinuosa a la altura de la entrada y zócalo.
  const marq = (z0: number, z1: number, ex: number) => {
    const pts: V3[] = [];
    for (let i = 0; i <= n; i++) {
      const x = -70 + (140 * i) / n;
      pts.push([x, yc(x) + 11 + ex, z0]);
    }
    for (let i = n; i >= 0; i--) {
      const x = -70 + (140 * i) / n;
      pts.push([x, yc(x) - 11 - ex, z0]);
    }
    return loftG([{z: z0, pts}, {z: z1, pts: pts.map(([x, y]) => [x, y, z1] as V3)}]);
  };
  t.pieza('zocalo', marq(0, 5, 14), {uv: 'propia', pliegue: 0.3});
  t.pieza('losa', cajaG(190, 90, 0.5), {matriz: M(0, 0, -0.5)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Catedral Metropolitana de Brasilia (Brasilia) ─────────────────────────────────
// 1958-1970 (Oscar Niemeyer; estructura de Joaquim Cardozo). Hiperboloide de 16 columnas de hormigón (90 t cada una) en forma de
// corona de espinas: 70 m de diámetro exterior (Wikipedia), ≈ 40 m de altura, 60 m de planta; tejado de vidrio entre columnas; se entra por una rampa en
// un túnel hacia el nivel inferior; campanario exento de cuatro campanas y estanque circular. Incertidumbre: diámetro del cuello (≈ 38 m) y
// altura exacta (≈ 40 m), estimados de alzados; las esculturas de los evangelistas no se modelan.
const catedralBrasilia = () => {
  const g = new THREE.Group();
  const t = new Taller({
    hormigon: grano('bra-horm', '#EEEBE2', 'rgba(90,85,75,A)', [8, 8], 0.55), vidrio: std('#7FA3BC', 0.15, 0.3), agua: agua(), losa: grano('bra-losa', '#C8C2B2'), campana: oro(),
  });
  const mat = t.mats.vidrio as THREE.MeshStandardMaterial;
  mat.transparent = true;
  mat.opacity = 0.5;
  mat.side = THREE.DoubleSide;
  t.pieza('losa', cajaG(160, 160, 0.4), {matriz: M(0, 0, -0.4)});
  t.pieza('agua', cilG(48, 48, 0.4, 56), {matriz: M(0, 0, 0)});
  t.pieza('hormigon', cilG(36, 34, 1.2, 56), {matriz: M(0, 0, 0.4), pliegue: 0.6});
  // Dieciséis costillas rectas entre el aro de la base (r = 30) y el de lo alto (r = 21, girado 25°): un hiperboloide reglado.
  const col: [V3, V3, number][] = [];
  const H = 36;
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * Math.PI * 2;
    const a1 = a0 + (26 * Math.PI) / 180;
    const pts: V3[] = [];
    const K = 8;
    for (let k = 0; k <= K; k++) {
      const u = k / K;
      const x = (1 - u) * Math.cos(a0) * 30 + u * Math.cos(a1) * 21.5;
      const y = (1 - u) * Math.sin(a0) * 30 + u * Math.sin(a1) * 21.5;
      pts.push([x, y, 1.6 + u * H]);
    }
    for (let k = 0; k < K; k++) col.push([pts[k], pts[k + 1], 1.5 - 0.3 * (k / K)]);
  }
  barras(t, 'hormigon', col, 8);
  // Aros de coronación y cubierta de vidrio (cono) entre el aro alto y un círculo de 14 m.
  const an: Anillo[] = [];
  for (const [z, r] of [[1.6 + H - 0.2, 21.9], [1.6 + H + 1, 21.9]] as [number, number][]) an.push(anillo(radios(circulo(r), 48), z));
  t.pieza('hormigon', loftG(an, false, false), {uv: 'propia', pliegue: 0.5});
  t.pieza('vidrio', loftG([anillo(radios(circulo(21.5), 48), 1.6 + H), anillo(radios(circulo(3), 48), 1.6 + H + 6)], false, true), {uv: 'propia', pliegue: 0.5, ao: 1});
  // Campanario exento: cuatro pilares con cuatro campanas.
  const cx = 48;
  const cy = -30;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) t.pieza('hormigon', cajaG(1.2, 1.2, 20), {matriz: M(cx + sx * 2.6, cy + sy * 2.6, 0), ao: 0.9});
  t.pieza('hormigon', cajaG(7.6, 7.6, 1), {matriz: M(cx, cy, 20)});
  for (const [dx, dy] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) t.pieza('campana', tornoG('mas-bra-campana', [[0.9, 14], [0.8, 15.4], [0.4, 17], [0.04, 17.6]], 10), {matriz: M(cx + dx, cy + dy, 3)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Congreso Nacional de Brasil (Brasilia) ────────────────────────────────────────
// 1960 (Oscar Niemeyer). Dos torres gemelas de oficinas de 28 plantas y ≈ 100 m (Wikipedia: 28 pisos, 100 m) unidas por una pasarela, sobre una
// losa de ≈ 240 × 80 m con dos cúpulas: la del Senado (cúpula, media esfera boca abajo) y la de la Cámara (cuenco boca arriba), lado a lado. Incertidumbre: ancho de las
// torres (≈ 75 × 12 m, dos hojas pegadas), diámetros de las cúpulas (Senado ≈ 40 m, Cámara ≈ 70 m) y el espejo de agua, estimados de planos.
const congresoBrasil = () => {
  const g = new THREE.Group();
  const t = new Taller({
    hormigon: grano('con-horm', '#E9E6DD', 'rgba(90,85,75,A)', [8, 8], 0.55), vidrio: vidrio({clave: 'congr', cols: 12, filas: 14, modU: 2.2, modV: 3.4, cielo: '#B5C8D4', suelo: '#3C5668', montante: '#D2D8DC', gm: 0.04, brillo: 0.6}),
    cupula: grano('con-cup', '#F1EFE8', 'rgba(90,85,75,A)', [8, 8], 0.5), agua: agua(), losa: grano('con-losa', '#CBC5B5'), banda: std('#A9A59B', 0.6),
  });
  t.pieza('agua', cajaG(300, 160, 0.3), {matriz: M(0, 0, -0.5)});
  t.pieza('losa', cajaG(280, 100, 1.4), {matriz: M(0, 0, 0)});
  t.pieza('hormigon', cajaG(250, 80, 5), {matriz: M(0, 0, 1.4), ao: 0.85});
  t.pieza('hormigon', cajaG(254, 84, 1.2), {matriz: M(0, 0, 6.4)});
  // Cúpula del Senado (casquete boca abajo, a la izquierda) y cuenco de la Cámara (boca arriba, a la derecha).
  t.pieza('cupula', cupulaG(21, false, 40), {matriz: M(-52, 0, 7.6), pliegue: 0.8, ao: 0.95});
  const cuenco: P2[] = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * (Math.PI / 2);
    cuenco.push([34 * Math.sin(a), 7.6 + 10 - 10 * Math.cos(a) * 1.2]);
  }
  t.pieza('cupula', tornoG('mas-con-cuenco', [[0.01, 6.8], ...cuenco.map(([r, z]) => [r, z] as P2)], 48), {matriz: M(52, 0, 0), pliegue: 0.8});
  t.pieza('banda', cilG(34.6, 34.6, 1.6, 48), {matriz: M(52, 0, 6.4), pliegue: 0.6});
  // Torres gemelas en H (dos hojas de 28 plantas unidas por pasarelas) detrás de las cúpulas.
  for (const s of [-1, 1]) {
    t.pieza('vidrio', cajaG(10, 70, 100), {matriz: M(s * 8, 62, 0), uv: 'caja', ao: 0.85, rampa: 14});
    t.pieza('hormigon', cajaG(11, 71, 1.2), {matriz: M(s * 8, 62, 100)});
  }
  for (const z of [40, 72, 96]) t.pieza('hormigon', cajaG(8, 6, 3), {matriz: M(0, 62, z)});
  return normalizar(t.volcar(g), {tipo: 'monumento'});
};

// ── Eureka Tower (Melbourne) ──────────────────────────────────────────────────────
// 2006 (Fender Katsalidis). 297,3 m, 91 plantas (CTBUH). Torre de vidrio azul con una banda de franjas de oro en los 10 pisos de arriba (24 quilates en la
// vidrio) y una franja roja sobre la corona; planta de bordes escalonados en ángulo que se estrecha en lo alto y remata en una corona de cristal con aguja
// (≈ 18 m). Incertidumbre: planta (≈ 42 m en la base y 34 m en lo alto), retranqueos y posición de las franjas, estimados de fotos.
const eurekaTower = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'eureka', cols: 12, filas: 12, modU: 1.7, modV: 3.3, cielo: '#7E9FC6', suelo: '#243C63', montante: '#9FB4CF', gm: 0.04, brillo: 0.7}),
    oro: vidrio({clave: 'eureka-oro', cols: 8, filas: 8, modU: 2.5, modV: 3.3, cielo: '#E3C46C', suelo: '#A3802E', montante: '#F1DDA0', gm: 0.05, brillo: 0.6}),
    rojo: std('#B22A25', 0.5), podio: grano('eur-pod', '#B7B0A0'), baliza: luz('#FF2A1A', 3), aguja: acero('#CCD1D5', 0.3),
  });
  const N = 96;
  const planta = radios(poligono(4, 42 * Math.SQRT1_2, Math.PI / 4, 3), N);
  t.pieza('vidrio', pilaG([{z0: 0, z1: 262, r: planta, e0: 1, e1: 0.9}]), {uv: 'propia', pliegue: 0.4, ao: 0.8, rampa: 14});
  t.pieza('oro', pilaG([{z0: 262, z1: 292, r: planta, e0: 0.9, e1: 0.82}]), {uv: 'propia', pliegue: 0.4, ao: 1});
  t.pieza('rojo', loftG([anillo(planta, 291, 0.82), anillo(planta, 294, 0.82)], true, true), {uv: 'propia'});
  t.pieza('aguja', cilG(1, 0.1, 22, 8), {matriz: M(0, 0, 294)});
  t.pieza('baliza', esferaG(0.6, 8, 6), {matriz: M(0, 0, 316)});
  t.pieza('podio', cajaG(70, 70, 8), {ao: 0.85});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

// ── Sky Tower (Auckland) ──────────────────────────────────────────────────────────
// 1997 (Gregory Perry; Craig Craig Moller). 328 m (Wikipedia: «328 m, la estructura más alta del hemisferio sur»): fuste de hormigón armado de 12 m de
// diámetro con ocho columnas y tres «patas» en la base, cabina de siete niveles (la principal a ≈ 186 m, con suelo de cristal), plataforma panorámica
// con el SkyJump (192 m) y una antena de 100 m. Incertidumbre: diámetros de la cabina (≈ 40 m) y del fuste, cotas de los niveles,
// estimados de fotos; el casino y el hotel de la base se reducen a un zócalo.
const skyTower = () => {
  const g = new THREE.Group();
  const t = new Taller({
    hormigon: grano('sky-horm', '#CFCDC6', 'rgba(80,75,65,A)', [8, 8], 0.55), vidrio: std('#2F4A5F', 0.2, 0.5), blanco: std('#E8E6DF', 0.4), antena: acero('#D5D9DC', 0.3),
    zocalo: grano('sky-zoc', '#B3AD9E'), baliza: luz('#FF2A1A', 3), banda: std('#B5B1A6', 0.5),
  });
  t.pieza('zocalo', cajaG(80, 70, 14), {matriz: M(0, 0, -0.1), ao: 0.85});
  t.pieza('hormigon', tornoG('mas-sky-fuste', [[10, 14], [8.4, 40], [7, 100], [6.4, 186]], 24), {matriz: M(0, 0, 0), pliegue: 0.6, ao: 0.8, rampa: 24});
  // Ocho aristas del fuste.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    t.pieza('hormigon', cajaG(1.2, 1.2, 168), {matriz: M(Math.cos(a) * 6.6, Math.sin(a) * 6.6, 14, a), ao: 0.85});
  }
  // Cabina: casco bajo, nivel principal (con suelo de cristal), banda acristalada y techo; luego mástil.
  t.pieza('blanco', tornoG('mas-sky-bajo', [[6.4, 184], [9, 186], [14, 188], [18, 190], [19, 192]], 40), {pliegue: 0.7});
  t.pieza('vidrio', cilG(19, 19, 6, 40), {matriz: M(0, 0, 192), pliegue: 0.6});
  t.pieza('blanco', cilG(19.6, 19.6, 1.2, 40), {matriz: M(0, 0, 198), pliegue: 0.6});
  t.pieza('vidrio', cilG(13, 13, 5, 32), {matriz: M(0, 0, 199.2), pliegue: 0.6});
  t.pieza('blanco', tornoG('mas-sky-techo', [[13.4, 204.2], [12, 205.4], [6, 207.4], [3, 208.2]], 32), {pliegue: 0.7});
  t.pieza('hormigon', cilG(3, 2.4, 20, 16), {matriz: M(0, 0, 208), pliegue: 0.6});
  t.pieza('antena', cilG(2.4, 0.2, 100, 12), {matriz: M(0, 0, 228), pliegue: 0.6});
  for (const z of [236, 268]) t.pieza('banda', cilG(3.2, 3.2, 1.2, 12), {matriz: M(0, 0, z)});
  t.pieza('baliza', esferaG(0.8, 8, 6), {matriz: M(0, 0, 328)});
  return normalizar(t.volcar(g), {tipo: 'torre'});
};

// ── Torre Colpatria (Bogotá) ──────────────────────────────────────────────────────
// 1979 (Obregón & Valenzuela). 196 m, 48 plantas (CTBUH), la torre más alta de Colombia hasta 2016; prisma esbelto de hormigón y vidrio de planta rectangular
// (≈ 40 × 25 m) con un remate de linterna de cristal y la antena de ≈ 20 m que se ilumina de noche. Incertidumbre: planta, escalones del coronamiento y altura de la
// linterna, estimados de fotos; la posición es la del catálogo de ciudades, ±120 m.
const torreColpatria = () => {
  const g = new THREE.Group();
  const t = new Taller({
    vidrio: vidrio({clave: 'colp', cols: 12, filas: 12, modU: 1.4, modV: 3.4, cielo: '#A8B3B9', suelo: '#3A4852', montante: '#B9BFC3', gm: 0.04, brillo: 0.6}),
    horm: grano('colp-horm', '#C7C2B6', 'rgba(70,65,55,A)', [8, 8], 0.7), podio: grano('colp-pod', '#B2AB9B'), antena: acero('#C9CED3', 0.3), baliza: luz('#FF2A1A', 3), luz: luz('#FFE7A8', 1.2),
  });
  t.pieza('podio', cajaG(80, 60, 10), {ao: 0.85});
  t.pieza('vidrio', cajaG(40, 24, 176), {matriz: M(0, 0, 10), uv: 'caja', ao: 0.85, rampa: 16});
  for (const sx of [-1, 1]) t.pieza('horm', cajaG(4, 25, 176), {matriz: M(sx * 20, 0, 10), ao: 0.85});
  t.pieza('horm', cajaG(42, 26, 2), {matriz: M(0, 0, 186)});
  t.pieza('luz', cajaG(30, 18, 5), {matriz: M(0, 0, 188), uv: 'caja'});
  t.pieza('horm', cajaG(24, 14, 1.6), {matriz: M(0, 0, 193)});
  t.pieza('antena', cilG(1.2, 0.2, 20, 8), {matriz: M(0, 0, 194.6)});
  t.pieza('baliza', esferaG(0.6, 8, 6), {matriz: M(0, 0, 215)});
  return normalizar(t.volcar(g), {tipo: 'rascacielos'});
};

export const MONUMENTOS_MAS_AMERICA: Record<string, {nombre: string; ciudad: string; metros: [number, number, number]; crear: () => THREE.Group}> = {
  'letrero-hollywood': {nombre: 'Letrero de Hollywood', ciudad: 'Los Ángeles', metros: [160, 48, 23], crear: nueva(letreroHollywood)},
  'us-bank-tower': {nombre: 'U.S. Bank Tower', ciudad: 'Los Ángeles', metros: [80, 80, 317], crear: nueva(usBankTower)},
  'jpmorgan-chase-tower': {nombre: 'JPMorgan Chase Tower', ciudad: 'Houston', metros: [130, 130, 308], crear: nueva(chaseTower)},
  'canada-place': {nombre: 'Canada Place', ciudad: 'Vancouver', metros: [480, 140, 93], crear: nueva(canadaPlace)},
  'capitolio-habana': {nombre: 'Capitolio de La Habana', ciudad: 'La Habana', metros: [230, 150, 92], crear: nueva(capitolioHabana)},
  'huaca-pucllana': {nombre: 'Huaca Pucllana', ciudad: 'Lima', metros: [220, 166, 25], crear: nueva(huacaPucllana)},
  'torre-colpatria': {nombre: 'Torre Colpatria', ciudad: 'Bogotá', metros: [80, 60, 215], crear: nueva(torreColpatria)},
  'torres-parque-central': {nombre: 'Torres de Parque Central', ciudad: 'Caracas', metros: [380, 120, 228], crear: nueva(torresParqueCentral)},
  'gran-torre-santiago': {nombre: 'Gran Torre Santiago', ciudad: 'Santiago', metros: [160, 120, 302], crear: nueva(granTorreSantiago)},
  masp: {nombre: 'MASP', ciudad: 'São Paulo', metros: [110, 80, 16], crear: nueva(masp)},
  'edificio-copan': {nombre: 'Edificio Copan', ciudad: 'São Paulo', metros: [190, 94, 116], crear: nueva(edificioCopan)},
  'catedral-brasilia': {nombre: 'Catedral de Brasilia', ciudad: 'Brasilia', metros: [160, 160, 44], crear: nueva(catedralBrasilia)},
  'congreso-nacional-brasil': {nombre: 'Congreso Nacional', ciudad: 'Brasilia', metros: [300, 178, 102], crear: nueva(congresoBrasil)},
  'eureka-tower': {nombre: 'Eureka Tower', ciudad: 'Melbourne', metros: [70, 70, 317], crear: nueva(eurekaTower)},
  'sky-tower': {nombre: 'Sky Tower', ciudad: 'Auckland', metros: [80, 70, 329], crear: nueva(skyTower)},
};
