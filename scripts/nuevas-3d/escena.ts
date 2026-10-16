// Banco de pruebas de las piezas 3D nuevas y de los efectos de ataque, fuera del editor (sin MapLibre): un suelo de
// atlas pintado (tierra beis, mar azul), la misma luz que la capa 3D del editor y una hoja compuesta por paneles.
// Uso: `npx vite --port 5792` en la raíz y abrir /scripts/nuevas-3d/?hoja=catalogo|starship|cupula|ataques.
// scripts/nuevas-3d/capturar.mjs saca las cuatro hojas a docs/img/.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {POS_SOL} from '../../src/estelas';
import {
  ALTO_MESA, ALTO_STARSHIP, ALTO_SUPER_HEAVY, lanzadorCupula, pilaStarship, radarCupula, starship, superHeavy, tamir,
  torreLanzamiento, triangulos,
} from '../../src/modelos-nuevos';
import {
  cupulaDeHierro, type Efecto, fijarFoco, impacto, intercepcion, lanzamientoStarship, PALETA_ATAQUE, trayectoriaBalistica,
  trayectoriaCrucero, trayectoriaInterceptor, vueloMisil,
} from '../../src/efectos-ataque';

const hoja = new URLSearchParams(location.search).get('hoja') ?? 'catalogo';
const salida = document.getElementById('salida') as HTMLCanvasElement;
const ctx2d = salida.getContext('2d')!;

const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// ── Suelo de atlas ────────────────────────────────────────────────────────────

type Suelo = {noche?: boolean; costa?: (y: number) => number; ciudades?: [number, number][]; marAlEste?: boolean};
const azar = (i: number) => {
  const s = Math.sin(i * 91.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Lienzo del mapa: tierra a la izquierda de la costa (x < costa(y)), mar a la derecha. Coordenadas 0..1. */
const pintarMapa = (o: Suelo) => {
  const n = 2048;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const c = cv.getContext('2d')!;
  const mar = o.noche ? '#14243A' : '#9DBBCB';
  const tierra = o.noche ? '#383B3D' : '#EADCBE';
  c.fillStyle = mar;
  c.fillRect(0, 0, n, n);
  const costa = o.costa ?? ((y: number) => 0.62 + 0.05 * Math.sin(y * 7) + 0.02 * Math.sin(y * 23 + 1));
  c.beginPath();
  c.moveTo(0, 0);
  for (let i = 0; i <= 200; i++) {
    const y = i / 200;
    c.lineTo(costa(y) * n, y * n);
  }
  c.lineTo(0, n);
  c.closePath();
  c.fillStyle = tierra;
  c.fill();
  // Relieve suave: manchas claras y oscuras muy tenues (como el sombreado del atlas).
  for (let i = 0; i < 260; i++) {
    const x = azar(i) * n;
    const y = azar(i + 5000) * n;
    if (x / n > costa(y / n)) continue;
    const r = 80 + azar(i + 9000) * 220;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    const claro = azar(i + 13000) > 0.5;
    g.addColorStop(0, o.noche ? (claro ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)') : (claro ? 'rgba(255,250,240,0.14)' : 'rgba(150,120,80,0.06)'));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  // Línea de costa y plataforma.
  c.lineWidth = 10;
  c.strokeStyle = o.noche ? 'rgba(80,110,140,0.25)' : 'rgba(255,255,255,0.35)';
  c.beginPath();
  for (let i = 0; i <= 200; i++) c.lineTo(costa(i / 200) * n + 6, (i / 200) * n);
  c.stroke();
  c.lineWidth = 2.5;
  c.strokeStyle = o.noche ? 'rgba(150,170,190,0.45)' : 'rgba(90,80,62,0.55)';
  c.beginPath();
  for (let i = 0; i <= 200; i++) c.lineTo(costa(i / 200) * n, (i / 200) * n);
  c.stroke();
  // Ciudades: de día, manchas grises; de noche, luces cálidas.
  for (const [cx, cy] of o.ciudades ?? []) {
    for (let k = 0; k < (o.noche ? 420 : 30); k++) {
      const a = azar(k + cx * 1000) * Math.PI * 2;
      const r = Math.pow(azar(k + cy * 1000 + 7), 1.6) * n * 0.03;
      const x = cx * n + Math.cos(a) * r;
      const y = cy * n + Math.sin(a) * r;
      if (o.noche) {
        const g = c.createRadialGradient(x, y, 0, x, y, 2.5);
        g.addColorStop(0, 'rgba(255,214,150,0.95)');
        g.addColorStop(1, 'rgba(255,170,80,0)');
        c.fillStyle = g;
        c.fillRect(x - 3, y - 3, 6, 6);
      } else {
        c.fillStyle = 'rgba(140,120,100,0.22)';
        c.beginPath();
        c.arc(x, y, 4, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

const crearSuelo = (lado: number, o: Suelo, centro = new THREE.Vector2()) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(lado, lado), new THREE.MeshLambertMaterial({map: pintarMapa(o)}));
  m.position.set(centro.x, centro.y, 0);
  m.receiveShadow = true;
  return m;
};

// ── Escena, luces y cámara ────────────────────────────────────────────────────

// Entorno de estudio (PMREM de RoomEnvironment) para los materiales sin entorno propio: reflejos suaves en la chapa y
// las ruedas. El acero y el vidrio llevan el suyo (entornoAcero, en src/modelos-nuevos.ts), igual que en el mapa.
let estudio: THREE.Texture | null = null;
let intensidadEstudio = 0.45;
const escenaBase = (noche = false) => {
  const e = new THREE.Scene();
  estudio ??= new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  intensidadEstudio = noche ? 0.15 : 0.45;
  e.background = new THREE.Color(noche ? '#0A1220' : '#DCE3E6');
  // La luz de la capa 3D del editor (src/modelos3d.ts): cielo 1,7 y sol 2,1 desde el sureste. De noche, luna fría.
  e.add(new THREE.HemisphereLight(noche ? '#9FB4D8' : '#FFFFFF', noche ? '#1A1C22' : '#A39C93', noche ? 1.0 : 1.7));
  const sol = new THREE.DirectionalLight(noche ? '#AFC2E8' : '#FFF8EE', noche ? 0.5 : 2.1);
  sol.position.copy(POS_SOL).normalize();
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  sol.shadow.bias = -0.0004;
  e.add(sol, sol.target);
  return {escena: e, sol};
};

/** Ajusta la caja de sombras del sol a una esfera (centro, radio). */
const sombraEn = (sol: THREE.DirectionalLight, centro: THREE.Vector3, radio: number) => {
  sol.target.position.copy(centro);
  sol.position.copy(centro).addScaledVector(POS_SOL.clone().normalize(), radio * 2);
  const c = sol.shadow.camera;
  c.left = c.bottom = -radio;
  c.right = c.top = radio;
  c.near = 0.01;
  c.far = radio * 4;
  c.updateProjectionMatrix();
  sol.shadow.needsUpdate = true;
};

const sombrear = (o: THREE.Object3D) => o.traverse((x) => {
  const m = x as THREE.Mesh;
  if (!m.isMesh) return;
  const mt = m.material as THREE.Material;
  const transparente = (mt as THREE.Material).transparent || mt instanceof THREE.ShaderMaterial;
  m.castShadow = !transparente;
  m.receiveShadow = !transparente;
  // Entorno de estudio en las piezas (no en la escena: scene.environment aclaraba también el suelo del atlas).
  for (const x of Array.isArray(m.material) ? m.material : [m.material]) {
    if (x instanceof THREE.MeshStandardMaterial && !x.envMap && estudio) {
      x.envMap = estudio;
      x.envMapIntensity = intensidadEstudio;
    }
  }
});

/** Cámara mirando a `objetivo` desde un azimut (grados, 0 = desde el sur, horario hacia el oeste) y una elevación. */
const camara = (aspecto: number, objetivo: THREE.Vector3, distancia: number, azimut: number, elevacion: number, fov = 30) => {
  const c = new THREE.PerspectiveCamera(fov, aspecto, distancia / 200, distancia * 50);
  c.up.set(0, 0, 1);
  const a = (azimut * Math.PI) / 180;
  const e = (elevacion * Math.PI) / 180;
  c.position.set(objetivo.x - Math.sin(a) * Math.cos(e) * distancia, objetivo.y - Math.cos(a) * Math.cos(e) * distancia,
    objetivo.z + Math.sin(e) * distancia);
  c.lookAt(objetivo);
  c.updateProjectionMatrix();
  return c;
};

// ── Composición ───────────────────────────────────────────────────────────────

const FUENTE = '"Helvetica Neue", Arial, sans-serif';
const panel = (escena: THREE.Scene, cam: THREE.PerspectiveCamera, x: number, y: number, w: number, h: number,
  titulo: string, sub: string, oscuro = false) => {
  renderer.setSize(w, h, false);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
  fijarFoco(cam, h);
  renderer.render(escena, cam);
  ctx2d.drawImage(renderer.domElement, x, y, w, h);
  // Rótulo de atlas: caja de papel abajo a la izquierda.
  ctx2d.font = `600 ${Math.round(h * 0.034)}px ${FUENTE}`;
  const ancho = Math.max(ctx2d.measureText(titulo).width, (ctx2d.font = `${Math.round(h * 0.026)}px ${FUENTE}`, ctx2d.measureText(sub).width));
  const pad = h * 0.018;
  const altoCaja = h * 0.034 + h * 0.026 + pad * 3;
  ctx2d.fillStyle = oscuro ? 'rgba(10,16,26,0.78)' : 'rgba(250,246,238,0.9)';
  ctx2d.fillRect(x + pad, y + h - altoCaja - pad, ancho + pad * 2, altoCaja);
  ctx2d.fillStyle = oscuro ? '#F2F4F7' : '#1E1A16';
  ctx2d.font = `600 ${Math.round(h * 0.034)}px ${FUENTE}`;
  ctx2d.fillText(titulo, x + pad * 2, y + h - altoCaja - pad + pad + h * 0.03);
  ctx2d.fillStyle = oscuro ? '#AEB8C6' : '#5A5248';
  ctx2d.font = `${Math.round(h * 0.026)}px ${FUENTE}`;
  ctx2d.fillText(sub, x + pad * 2, y + h - pad * 2 - h * 0.004);
  ctx2d.strokeStyle = oscuro ? '#000' : '#FFF';
  ctx2d.lineWidth = 2;
  ctx2d.strokeRect(x + 1, y + 1, w - 2, h - 2);
};

const cabecera = (texto: string, w: number, h: number, oscuro = false) => {
  ctx2d.fillStyle = oscuro ? '#0B0F16' : '#F4EFE6';
  ctx2d.fillRect(0, 0, w, h);
  ctx2d.fillStyle = oscuro ? '#E8ECF2' : '#1E1A16';
  ctx2d.font = `600 ${Math.round(h * 0.42)}px ${FUENTE}`;
  ctx2d.fillText(texto, h * 0.4, h * 0.64);
};

const lienzoSalida = (w: number, h: number) => {
  salida.width = w;
  salida.height = h;
};

const actualizarTodo = (efectos: Efecto[], t: number) => efectos.forEach((e) => e.actualizar(t));

// ── (a) Catálogo ──────────────────────────────────────────────────────────────

const catalogo = () => {
  const W = 600;
  const H = 600;
  const cab = 64;
  lienzoSalida(W * 4, H * 2 + cab);
  cabecera('Piezas 3D nuevas · Starship y Cúpula de Hierro (medidas reales, en metros)', W * 4, cab);
  const fichas: {o: THREE.Object3D; titulo: string; sub: string; dist: number; obj: THREE.Vector3; az: number; el: number; mar?: boolean}[] = [];
  // 1. Plataforma completa.
  const plataforma = new THREE.Group();
  const torre = torreLanzamiento();
  torre.rotation.z = Math.PI;
  const pila = pilaStarship();
  pila.position.z = ALTO_MESA;
  pila.rotation.z = -0.8;
  plataforma.add(torre, pila);
  fichas.push({o: plataforma, titulo: 'Starship en la torre de lanzamiento', sub: `pila 123 m · torre ≈145 m · ${triangulos(plataforma).toLocaleString('es')} triángulos`,
    dist: 330, obj: new THREE.Vector3(-8, 0, 72), az: -35, el: 16, mar: true});
  const sh = superHeavy();
  fichas.push({o: sh, titulo: 'Super Heavy', sub: `${ALTO_SUPER_HEAVY} m × 9 m · 33 Raptor · ${triangulos(sh).toLocaleString('es')} tri.`,
    dist: 175, obj: new THREE.Vector3(0, 0, 36), az: -30, el: 14});
  const ss = starship();
  ss.rotation.z = -0.8;
  fichas.push({o: ss, titulo: 'Starship (2.ª etapa)', sub: `${ALTO_STARSHIP} m × 9 m · losetas · ${triangulos(ss).toLocaleString('es')} tri.`,
    dist: 130, obj: new THREE.Vector3(0, 0, 26), az: -20, el: 14});
  // Vista de la base: el propulsor tumbado con la base hacia la cámara (sur) y un poco levantada.
  const sh2 = superHeavy();
  sh2.rotation.x = -Math.PI / 2 + 0.5;
  sh2.position.set(0, 0, 9);
  fichas.push({o: sh2, titulo: 'Super Heavy: 33 Raptor', sub: '3 centrales + 10 + 20 en el anillo exterior',
    dist: 30, obj: new THREE.Vector3(0, 0, 9), az: 0, el: 8});
  const la = lanzadorCupula();
  la.rotation.z = -0.7;
  fichas.push({o: la, titulo: 'Cúpula de Hierro: lanzador', sub: `20 Tamir (5 × 4) · ${triangulos(la).toLocaleString('es')} tri.`,
    dist: 17, obj: new THREE.Vector3(0, -0.5, 2.2), az: -40, el: 22});
  const ra = radarCupula();
  ra.rotation.z = Math.PI - 0.75;
  fichas.push({o: ra, titulo: 'Radar EL/M-2084', sub: `antena AESA · ${triangulos(ra).toLocaleString('es')} tri.`,
    dist: 21, obj: new THREE.Vector3(0, 0, 2.8), az: -30, el: 16});
  const ta = tamir();
  ta.rotation.z = -1.2;
  ta.position.set(-1.4, -0.4, 0.5);
  fichas.push({o: ta, titulo: 'Interceptor Tamir', sub: `3 m × 160 mm · canards · ${triangulos(ta).toLocaleString('es')} tri.`,
    dist: 5.4, obj: new THREE.Vector3(0, 0, 0.45), az: -20, el: 26});
  const bateria = new THREE.Group();
  for (const [x, y, r] of [[-12, 6, 0.4], [6, 12, -0.3], [16, -4, 0.1]]) {
    const l = lanzadorCupula();
    l.position.set(x, y, 0);
    l.rotation.z = r;
    bateria.add(l);
  }
  const r2 = radarCupula();
  r2.position.set(-2, -14, 0);
  r2.rotation.z = 2.6;
  bateria.add(r2);
  fichas.push({o: bateria, titulo: 'Batería desplegada', sub: '3 lanzadores + radar (en el mapa, a la escala del editor)',
    dist: 70, obj: new THREE.Vector3(1, -1, 0), az: -25, el: 40});
  fichas.forEach((f, i) => {
    const {escena, sol} = escenaBase();
    const lado = f.dist * 6;
    escena.add(crearSuelo(lado, {costa: f.mar ? (y) => 0.75 + 0.03 * Math.sin(y * 9) : () => 2}, new THREE.Vector2(f.obj.x, f.obj.y)));
    sombrear(f.o);
    escena.add(f.o);
    // Luz de relleno desde la cámara (la base del propulsor queda a contraluz del sol del atlas).
    if (i === 3) escena.add(new THREE.PointLight('#FFFFFF', 2.5, 0, 0).translateX(0).translateY(-40).translateZ(14));
    sombraEn(sol, f.obj, f.dist * 0.9);
    const cam = camara(1, f.obj, f.dist, f.az, f.el);
    panel(escena, cam, (i % 4) * W, cab + Math.floor(i / 4) * H, W, H, f.titulo, f.sub);
    console.log(`[catalogo] ${f.titulo}: ${triangulos(f.o)} triángulos`);
  });
};

// ── (b) Lanzamiento de Starship ───────────────────────────────────────────────

const starshipHoja = () => {
  const W = 600;
  const H = 820;
  const cab = 64;
  lienzoSalida(W * 4, H + cab);
  cabecera('Lanzamiento de Starship · encendido, despegue, ascenso y separación en caliente', W * 4, cab);
  const {escena, sol} = escenaBase();
  escena.add(crearSuelo(40000, {costa: (y) => 0.505 + 0.004 * Math.sin(y * 40) + 0.003 * Math.sin(y * 130), ciudades: [[0.42, 0.62]]}));
  const efecto = lanzamientoStarship({en: new THREE.Vector3(0, 0, 0), escala: 1, inicio: 0, torre: true});
  sombrear(efecto.grupo);
  escena.add(efecto.grupo);
  sombraEn(sol, new THREE.Vector3(0, 0, 60), 260);
  const marcos: {t: number; obj: THREE.Vector3; dist: number; az: number; el: number; titulo: string; sub: string}[] = [
    {t: 1.3, obj: new THREE.Vector3(8, 0, 66), dist: 400, az: -30, el: 10, titulo: '1 · Encendido', sub: 'T+0 s · 33 Raptor; la nube sale bajo la mesa'},
    {t: 6.6, obj: new THREE.Vector3(20, 0, 140), dist: 820, az: -30, el: 10, titulo: '2 · Despegue', sub: 'T+4 s · penacho con diamantes de choque'},
    {t: 16, obj: new THREE.Vector3(250, 0, 680), dist: 1900, az: -25, el: 10, titulo: '3 · Ascenso', sub: 'cabeceo hacia el mar · estela que se abre'},
    {t: 26.6, obj: new THREE.Vector3(2830, 0, 3030), dist: 820, az: -20, el: 4, titulo: '4 · Separación en caliente', sub: 'la nave enciende; el propulsor gira para volver'},
  ];
  marcos.forEach((m, i) => {
    efecto.actualizar(m.t);
    const cam = camara(W / H, m.obj, m.dist, m.az, m.el, 32);
    panel(escena, cam, i * W, cab, W, H, m.titulo, m.sub);
  });
};

// ── (c) Cúpula de Hierro ──────────────────────────────────────────────────────

const cupulaHoja = () => {
  const W = 700;
  const H = 520;
  const cab = 64;
  lienzoSalida(W * 2, H * 2 + cab);
  cabecera('Cúpula de Hierro · cohetes entrantes, Tamir lanzados, intercepciones', W * 2, cab, true);
  const {escena, sol} = escenaBase(true);
  escena.fog = new THREE.Fog('#0A1220', 60000, 140000);
  // Costa al oeste (mar a la izquierda): los cohetes vienen del suroeste; ciudades al norte y al este de la batería.
  escena.add(crearSuelo(160000, {noche: true, costa: (y) => 0.68 + 0.03 * Math.sin(y * 6) + 0.01 * Math.sin(y * 21),
    ciudades: [[0.444, 0.53], [0.42, 0.565], [0.47, 0.5], [0.39, 0.6]]}));
  // El mapa se pinta con la tierra a la izquierda: se gira para dejar el mar al oeste.
  (escena.children[escena.children.length - 1] as THREE.Mesh).rotation.z = Math.PI;
  // Siete cohetes desde la costa del suroeste; seis caen sobre las ciudades y se interceptan casi a la vez (un poco
  // escalonados para que en el fotograma 3 se vean estallidos en distintas fases). El sexto cae en descampado.
  const amenazas = Array.from({length: 7}, (_, i) => {
    const desde = new THREE.Vector3(-27000 - 2500 * Math.sin(i * 2.1), -20000 + 2400 * i, 0);
    const hasta = new THREE.Vector3(9000 + 2600 * Math.sin(i * 1.7), 2500 + 2000 * Math.cos(i * 1.3) + 600 * i, 0);
    const inicio = 0.45 * i + 0.4 * Math.sin(i);
    const duracion = 15 + Math.sin(i * 2.3);
    const encuentro = 11.9 + 0.13 * i;
    return {desde, hasta, apogeo: 7000 + 1500 * Math.sin(i * 3.1), inicio, duracion,
      intercepta: i === 5 ? null : (encuentro - inicio) / duracion};
  });
  amenazas[5].hasta.set(4000, -9000, 0);
  const cupula = cupulaDeHierro({en: new THREE.Vector3(2500, -1500, 0), escalaPiezas: 150, escalaMisil: 420, amenazas,
    bloque: PALETA_ATAQUE.bloques.adversario});
  sombrear(cupula.grupo);
  escena.add(cupula.grupo);
  sombraEn(sol, new THREE.Vector3(2500, -1500, 0), 9000);
  const obj = new THREE.Vector3(-4500, -2000, 3600);
  const marcos = [
    {t: 6.5, titulo: '1 · Salva entrante', sub: 'cohetes en arco balístico · trazo naranja, traza en el suelo'},
    {t: 11.0, titulo: '2 · Lanzamiento de los Tamir', sub: 'interceptores en curva · trazo blanco frío'},
    {t: 12.55, titulo: '3 · Intercepciones', sub: 'estallido blanco con filo cian y restos naranjas'},
    {t: 17.2, titulo: '4 · Después', sub: 'humo a la deriva; la que cae en descampado no se intercepta'},
  ];
  marcos.forEach((m, i) => {
    cupula.actualizar(m.t);
    const cam = camara(W / H, obj, 34000, -38, 18, 38);
    panel(escena, cam, (i % 2) * W, cab + Math.floor(i / 2) * H, W, H, m.titulo, m.sub, true);
  });
};

// ── (d) Efectos de ataque ─────────────────────────────────────────────────────

const ataquesHoja = () => {
  const W = 800;
  const H = 520;
  const cab = 64;
  lienzoSalida(W * 2, H * 2 + cab);
  cabecera('Efectos de ataque · balístico, crucero, impacto e intercepción', W * 2, cab);
  const nueva = (centro: THREE.Vector3, lado: number, costa?: (y: number) => number) => {
    const {escena, sol} = escenaBase();
    escena.add(crearSuelo(lado, {costa, ciudades: [[0.35, 0.4]]}, new THREE.Vector2(centro.x, centro.y)));
    sombraEn(sol, centro, lado / 6);
    return escena;
  };
  // 1. Balístico: 160 km de alcance, apogeo exagerado para que se lea la parábola.
  {
    const e = nueva(new THREE.Vector3(0, 0, 0), 600000, (y) => 0.5 + 0.04 * Math.sin(y * 8));
    const v = vueloMisil({trayectoria: trayectoriaBalistica(new THREE.Vector3(-80000, -20000, 0), new THREE.Vector3(80000, 25000, 0), 52000),
      inicio: 0, duracion: 20, papel: 'ataque', escala: 6000, bloque: PALETA_ATAQUE.bloques.comunista, vidaHumo: 9});
    e.add(v.grupo);
    v.actualizar(14);
    panel(e, camara(W / H, new THREE.Vector3(0, 0, 22000), 230000, -18, 18), 0, cab, W, H,
      'Misil balístico', 'arco parabólico con altura real · traza del bloque en el suelo');
  }
  // 2. Crucero: a ras de suelo por puntos de paso, «pop-up» y picado final.
  {
    const e = nueva(new THREE.Vector3(0, 0, 0), 300000, (y) => 0.86 + 0.03 * Math.sin(y * 10));
    const puntos = [[-60000, -30000], [-25000, -12000], [0, -18000], [25000, 5000], [52000, 12000]].map(([x, y]) => new THREE.Vector3(x, y, 0));
    const tr = trayectoriaCrucero(puntos, 900, 3800);
    const v = vueloMisil({trayectoria: tr, inicio: 0, duracion: 24, papel: 'ataque', escala: 3200, bloque: PALETA_ATAQUE.bloques.occidente, vidaHumo: 8});
    const imp = impacto(puntos[4], 24, 5200);
    e.add(v.grupo, imp.grupo);
    actualizarTodo([v, imp], 24.35);
    panel(e, camara(W / H, new THREE.Vector3(16000, -2000, 2000), 105000, -12, 24), W, cab, W, H,
      'Misil de crucero', 'vuelo bajo por puntos de paso · subida y picado sobre el blanco');
  }
  // 3. Impacto.
  {
    const e = nueva(new THREE.Vector3(0, 0, 0), 60000);
    const en = new THREE.Vector3(0, 0, 0);
    const v = vueloMisil({trayectoria: trayectoriaBalistica(new THREE.Vector3(-40000, 22000, 0), en, 14000), inicio: 0, duracion: 6,
      papel: 'ataque', escala: 900, bloque: PALETA_ATAQUE.bloques.adversario, vidaHumo: 6});
    const imp = impacto(en, 6, 2600);
    e.add(v.grupo, imp.grupo);
    actualizarTodo([v, imp], 6.3);
    panel(e, camara(W / H, new THREE.Vector3(-600, 0, 900), 15000, -15, 22), 0, cab + H, W, H,
      'Impacto', 'destello · bola de fuego · onda de choque · huella');
  }
  // 4. Intercepción.
  {
    const e = nueva(new THREE.Vector3(0, 0, 0), 120000, (y) => 0.75 + 0.03 * Math.sin(y * 9));
    const amenaza = trayectoriaBalistica(new THREE.Vector3(-45000, -10000, 0), new THREE.Vector3(15000, 6000, 0), 14000);
    const enc = amenaza(0.72);
    const boca = new THREE.Vector3(6000, -6000, 0);
    const a = vueloMisil({trayectoria: amenaza, inicio: 0, duracion: 10, fin: 0.72, papel: 'ataque', escala: 1300,
      bloque: PALETA_ATAQUE.bloques.adversario, vidaHumo: 6});
    const d = vueloMisil({trayectoria: trayectoriaInterceptor(boca, new THREE.Vector3(-0.3, 0.2, 1), enc), inicio: 7.2 - 2.6,
      duracion: 2.6, papel: 'defensa', escala: 1000, bloque: PALETA_ATAQUE.bloques.occidente, vidaHumo: 5});
    const x = intercepcion(enc, 7.2, 1200);
    e.add(a.grupo, d.grupo, x.grupo);
    actualizarTodo([a, d, x], 7.5);
    panel(e, camara(W / H, enc.clone().setZ(enc.z * 0.6).add(new THREE.Vector3(2000, -1000, 0)), 34000, -20, 14), W, cab + H, W, H,
      'Intercepción', 'interceptor (blanco frío) contra cohete (naranja) · estallido');
  }
};

const hojas: Record<string, () => void> = {catalogo, starship: starshipHoja, cupula: cupulaHoja, ataques: ataquesHoja};
try {
  hojas[hoja]();
  (window as unknown as {listo: boolean}).listo = true;
} catch (e) {
  console.error(e);
  (window as unknown as {error: string}).error = String((e as Error).stack ?? e);
}
