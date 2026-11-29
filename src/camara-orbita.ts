// Cámara de la vista espacial (src/vista-espacial.ts) en metros: sin estado ni más dependencias que three, para probarla
// en node (scripts/prueba-encuadre-orbita.mjs: la nave siempre en cuadro, el objetivo a la vista, sin saltos ni cuadros
// vacíos y la pareja acoplada bajo los rótulos). Marco: +X sentido de la marcha, +Y arriba, objetivo con su puerto en el
// origen y el cuerpo hacia −X; la nave llega desde +X (su centro en d + L/2).
import * as THREE from 'three';
import {distanciaAcople, faseAcople, PRELUDIO_ESPACIO, R_TIERRA_KM, STARSHIP_M} from './orbita-acople.ts';
import {ALTO_REFERENCIA, CAMPO_VERTICAL} from './camara-constantes.ts';

const paso = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/**
 * Lado de la marcha desde el que filma la cámara (signo de Z). El Sol de la vista (src/vista-espacial.ts, SOL) está hacia
 * −Z: con la cámara en +Z todo salía a contraluz (alas de la ISS gris verdoso oscuro, módulos negros; 12-11). Con el Sol
 * a la espalda, como en las fotos de la NASA de las llegadas y salidas de naves (iss056e201248, iss073e0422191), las alas
 * enseñan sus células azul oscuro con brillo y los módulos su manta blanca.
 */
export const LADO = -1;

/** Campo de visión vertical (°) del plano espacial según el formato. */
export const vfovOrbita = (aspecto: number) => (aspecto < 1 ? 62 : 42);

/** Plano de persecución: campo vertical (°), vista bajada (°) y altura del punto de mira (m, solo 9:16). 9:16 (12-11): gran
 * angular de 104° (68° en horizontal), la nave al 15–21 % del ancho sobre la Tierra (≥ 45 % del alto) y la ISS desplazada
 * a la derecha (lado, m en el punto de mira, menos cuanto más cerca) para que no pise el bloque de datos ni el título de
 * paso; el plano de la pareja empieza en latDesde. Medido en scripts/prueba-encuadre-orbita.mjs (6, 7 y 8). */
// 16:9: la cámara va detrás (atras m), encima (alto m) y al lado (costado m) de la nave: alta para que la nave quede en
// la mitad de abajo, contra la Tierra, y no bajo el título de paso (12-11, lámina t45,5: «PASO 5 · ENCUENTRO» la tapaba).
export const PER_HORIZONTAL = {vfov: 72, baja: 12, lado: 40, atras: 45, alto: 60, costado: 25};
/** Plano de inserción (nave sola): detrás, encima y al lado (m) y vista bajada (°). */
export const INSERCION = {vfov: 72, atras: 60, alto: 55, costado: 45, baja: -12, lejosVertical: 1.15, vfovVertical: 104, bajaVertical: -12};
export const PER_VERTICAL = {vfov: 104, baja: 8, mira: 0, atras: 25, alto: 20, costado: 6, latDesde: 0.52, lado: 70, curvaCampo: 2.2};

/**
 * Cámara en la fracción u del tramo espacial: posición, punto al que mira y cuánto baja la vista (°).
 * d: distancia (m) entre puertos (0 en la inserción, cuando la nave va sola), radial: desfase vertical de la nave (m),
 * largoObj: extensión del objetivo detrás del puerto (m), L: largo de la nave (m), radioObj: envolvente del objetivo
 * alrededor del eje (m; paneles incluidos).
 */
type PlanoOrbita = {pos: THREE.Vector3; mira: THREE.Vector3; baja: number; vfov: number; centroNave: THREE.Vector3};
/** Opciones de camaraOrbita (29-11): cada arreglo se puede apagar para medir el encuadre de antes (malos conocidos de la prueba). */
export type OpcionesOrbita = {delanteContinuo?: boolean; nivelar?: boolean; encajar?: boolean};
const planoOrbita = (u: number, d: number, radial: number, aspecto: number, largoObj: number, L: number, radioObj: number,
  op: OpcionesOrbita, forzarK?: number): PlanoOrbita & {k: number; tramo: 'ins-per' | 'per-lat'} => {
  const centroNave = new THREE.Vector3(d + L / 2, radial, 0);
  const vfov = vfovOrbita(aspecto);
  const vertical = aspecto < 1;
  // Todos los planos se miden desde la nave: en el faseo la nave aparece a 50 km del objetivo y un plano anclado al
  // origen dejaba la cámara a 25 km de las dos naves a mitad del paso (12-11: cuadros negros, t = 44 s del reel).
  // Inserción: plano de tres cuartos de la nave sola, con el Sol en el cuadro y la Tierra debajo.
  // 9:16: el mismo plano más lejos (la nave salía al 39 % del ancho y en la persecución al 5 %: «el cohete debe mantener su tamaño»).
  const fIns = vertical ? INSERCION.lejosVertical : 1;
  const ins = {pos: centroNave.clone().add(new THREE.Vector3((INSERCION.atras + Math.sin(u * 4) * 8) * fIns, INSERCION.alto * fIns, LADO * INSERCION.costado * fIns)), mira: centroNave.clone().add(new THREE.Vector3(-L * 0.05, 4, 0)), baja: vertical ? INSERCION.bajaVertical : INSERCION.baja};
  // Persecución (referentes: cámaras de popa de las retransmisiones de SpaceX; llegadas de Dragon vistas desde la ISS):
  // detrás de la nave, por encima y a un lado, mirando por delante de su proa hacia el objetivo. La nave queda en el tercio
  // de abajo y el objetivo (lejano: marcador) cerca del centro; nunca la nave fuera de cuadro. En 9:16 mira más arriba
  // (56 m sobre la nave): la ISS y su marcador quedaban a un 36 % del alto, detrás del título «STEP 6» (12-11, t ≈ 48 s);
  // ahora bajan por debajo del 45 %, fuera de las zonas de texto (HUD, marca de concepto y título de paso).
  // Lo que mira por delante de la nave hacia el objetivo, con la distancia REAL (29-11): en la inserción la vista pasa d = 0
  // y al entrar el faseo (u = 0,16, a mitad del paso inserción → persecución) d saltaba a 50 km: la mirada giraba 12,7° en
  // un fotograma (16:9) y 10,7° (9:16), un corte. La prueba se lo saltaba como «cambio de fase».
  const dReal = op.delanteContinuo === false ? d : Math.max(d, distanciaAcople(u).d);
  const delante = Math.min(Math.max(dReal, 0) * 0.5, 150);
  //
  // La Tierra en la mitad de abajo (12-11, revisión del reel: de 43 a 50,5 s el cuadro era negro con la nave flotando; en
  // las retransmisiones de SpaceX y en la cámara HDEV de la ISS la Tierra llena la parte de abajo). Desde 400 km el
  // horizonte está 19,8° por debajo de la horizontal y el objetivo lejano, en la horizontal: con 42° de campo no caben los
  // dos. La persecución abre el campo (gran angular, como las cámaras de a bordo) y baja la vista: el horizonte queda
  // por encima del 30 % de abajo y el objetivo sigue bajo los rótulos (scripts/prueba-encuadre-orbita.mjs, 6).
  const per = {pos: centroNave.clone().add(vertical ? new THREE.Vector3(L * 0.5 + PER_VERTICAL.atras, PER_VERTICAL.alto, LADO * PER_VERTICAL.costado) : new THREE.Vector3(L * 0.5 + PER_HORIZONTAL.atras, PER_HORIZONTAL.alto, LADO * PER_HORIZONTAL.costado)),
    mira: centroNave.clone().add(new THREE.Vector3(-delante - 20, vertical ? PER_VERTICAL.mira : 10, -LADO * (vertical ? PER_VERTICAL.lado * Math.min(1, (delante + 20) / 170) : PER_HORIZONTAL.lado))), baja: vertical ? PER_VERTICAL.baja : PER_HORIZONTAL.baja};
  const vfovPer = vertical ? PER_VERTICAL.vfov : PER_HORIZONTAL.vfov;
  // Lateral: los dos cuerpos enteros, del extremo del objetivo a la proa de la nave, desde arriba y con la Tierra de fondo
  // (fotos de la NASA de las llegadas a la ISS, p. ej. iss073e0422191). La distancia se ajusta midiendo en pantalla la
  // caja de la pareja (con el ancho del objetivo: la armadura de la ISS mide 109 m hacia la cámara) y la vista se inclina
  // para dejarla en la parte de abajo, libre de los rótulos (que van sobre el negro del espacio).
  const x0 = -largoObj;
  const x1 = d + L;
  const medio = (x0 + x1) / 2;
  const caja = [x0, x1].flatMap((x) => [-radioObj * 0.6, radioObj * 0.6].flatMap((y) => [-radioObj, radioObj].map((z) => new THREE.Vector3(x, y, z))));
  const pivoteLat = new THREE.Vector3(medio, 0, 0);
  const dirLat = new THREE.Vector3(0.18, 0.42, LADO).normalize();
  // Centro vertical deseado de la pareja en NDC (16:9 y 9:16 algo por debajo del centro; en 9:16 la ISS bajo el título).
  const yMeta = vertical ? -0.24 : -0.22;
  const sonda = new THREE.PerspectiveCamera(vfov, aspecto, 0.5, 200000);
  let dist = Math.max((x1 - x0) / 2, 60) * 2;
  let alza = 0;
  for (let i = 0; i < 24; i++) {
    sonda.position.copy(pivoteLat).addScaledVector(dirLat, dist);
    sonda.lookAt(pivoteLat.clone().add(new THREE.Vector3(0, alza, 0)));
    sonda.updateMatrixWorld(true);
    const q = caja.map((v) => v.clone().project(sonda));
    const xm = Math.max(...q.map((v) => Math.abs(v.x)));
    const ys = q.map((v) => v.y);
    const alto = Math.max(...ys) - Math.min(...ys);
    // Que quepa con aire: ancho ≤ 0,86 y alto ≤ 0,62 del cuadro (NDC 2 = cuadro entero).
    const f = Math.max(xm / 0.86, alto / 1.24);
    dist *= Math.min(1.6, Math.max(0.7, f));
    // Sube el punto de mira lo que haga falta para que el centro de la pareja caiga en yMeta.
    alza += (((Math.max(...ys) + Math.min(...ys)) / 2 - yMeta) * dist * Math.tan((vfov * Math.PI) / 360)) * 0.8;
  }
  const lat = {pos: pivoteLat.clone().addScaledVector(dirLat, dist), mira: pivoteLat.clone().add(new THREE.Vector3(0, alza, 0)), baja: 0};
  const kPer = paso(0.1, 0.165, u);
  const kLat = vertical ? paso(PER_VERTICAL.latDesde, PER_VERTICAL.latDesde + 0.12, u) : paso(0.45, 0.57, u);
  const a = kPer < 1 ? ins : per;
  const b = kPer < 1 ? per : lat;
  const k = forzarK ?? (kPer < 1 ? kPer : kLat);
  // Paso de un plano a otro alrededor de un pivote que va de la nave a la pareja: la dirección gira (slerp) y la distancia
  // cambia en escala logarítmica. Con una recta entre las dos posiciones la cámara cruzaba por delante de la nave y la
  // dejaba fuera de cuadro (12-11, 52–55 s del reel).
  const pa = centroNave;
  const pb = kPer < 1 ? centroNave : pivoteLat;
  // Primero se aleja de la nave (distancia y giro) y luego desplaza el centro hacia la pareja: la nave nunca se sale.
  const kPiv = k * k;
  // Distancia lineal: con la raíz la nave encogía un 32 % a mitad del paso a la pareja («el cohete debe mantener su tamaño»).
  const kDist = k;
  const pivote = pa.clone().lerp(pb, kPiv);
  const oa = a.pos.clone().sub(pa);
  const ob = b.pos.clone().sub(pb);
  const qa = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), oa.clone().normalize());
  const qb = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), ob.clone().normalize());
  const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(qa.slerp(qb, k));
  const largo = Math.exp(Math.log(oa.length()) + (Math.log(ob.length()) - Math.log(oa.length())) * kDist);
  const mira = pivote.clone().add(a.mira.clone().sub(pa).lerp(b.mira.clone().sub(pb), kPiv));
  const vfovIns = vertical ? INSERCION.vfovVertical : INSERCION.vfov;
  // 9:16, persecución → pareja: el campo se cierra (104° → 62°) más tarde que el giro (curva k^curvaCampo); cerrándolo a la
  // par la ISS, aún a la derecha, salía recortada por el borde (12-11, t ≈ 56 s).
  const kCampo = vertical && kPer >= 1 ? k ** PER_VERTICAL.curvaCampo : k;
  const vfovA = kPer < 1 ? vfovIns : vfovPer;
  const vfovB = kPer < 1 ? vfovPer : vfov;
  return {pos: pivote.add(dir.multiplyScalar(largo)), mira, baja: a.baja + (b.baja - a.baja) * k, vfov: vfovA + (vfovB - vfovA) * kCampo, centroNave,
    k, tramo: kPer < 1 ? 'ins-per' : 'per-lat'};
};

/** Altitud de la órbita de la vista (km): la Tierra está bajo la nave a esta altura. */
export const ALTITUD_ORBITA_KM = 400;
/** Altura del horizonte en el centro del cuadro (NDC, +1 arriba) con la cámara `c`: la Tierra bajo la nave, cámara sin alabeo. */
export const horizonteNdc = (c: PlanoOrbita, altKm = ALTITUD_ORBITA_KM) => {
  const delta = Math.acos(R_TIERRA_KM / (R_TIERRA_KM + altKm + (c.pos.y - c.centroNave.y) / 1000));
  const f = c.mira.clone().sub(c.pos).normalize();
  const phi = Math.asin(Math.max(-1, Math.min(1, f.y))) - (c.baja * Math.PI) / 180;
  return Math.tan(-delta - phi) / Math.tan((c.vfov * Math.PI) / 360);
};
/** Inclinación (°) de la mirada que pone el horizonte en `y` (NDC) con el campo de `c`. */
const elevacionPara = (c: PlanoOrbita, y: number, altKm = ALTITUD_ORBITA_KM) =>
  -Math.acos(R_TIERRA_KM / (R_TIERRA_KM + altKm + (c.pos.y - c.centroNave.y) / 1000)) - Math.atan(y * Math.tan((c.vfov * Math.PI) / 360));
/**
 * Zona del cuadro (fracciones, y hacia abajo) de los sujetos en los planos orbitales (29-11, juez del PC y revisión de t58–70):
 * la nave entera con aire (≥ 1,5 % del alto) y por encima de la línea de créditos (16:9 t61: los motores bajaban hasta
 * y 0,94, pegados a los créditos de y 0,96; ahora ≤ 0,92); de cerca (paso a la pareja y pareja), la estación bajo el título de paso (16:9 t63–66: sus paneles pasaban bajo
 * «PASO 7 · ACOPLAMIENTO», caja medida y = 0,27–0,41; 9:16 y = 0,29–0,37).
 */
export const ORBITA_ZONA = {horizontal: {x0: 0.02, x1: 0.98, y0: 0.03, y1: 0.92, bajoTitulo: 0.45, tituloX: [0.39, 0.61]},
  vertical: {x0: 0.03, x1: 0.97, y0: 0.03, y1: 0.92, bajoTitulo: 0.39, tituloX: [0.29, 0.71]}};
/**
 * Cajas en pantalla (fracciones) de la nave y del objetivo. La del objetivo, ajustada a la caja de la ISS proyectada por la
 * vista (anotarSujeto, render local de t62–71 en 16:9 y 9:16, 20 cuadros, error cuadrático medio 0,009 del cuadro):
 * x ∈ [−largoObj, 0,38·largoObj] (el adaptador y la proa del Harmony pasan del puerto), de −0,15·radioObj a +0,35·radioObj de
 * alto (las alas giradas hacia el Sol suben más de lo que bajan) y ±0,8·radioObj de ancho. La caja de antes (±0,6·radioObj de
 * alto, simétrica) era 1,7 veces más alta y no subía lo bastante: el título caía sobre los paneles.
 */
export const cajasOrbita = (c: PlanoOrbita, aspecto: number, largoObj: number, radioObj: number) => {
  const cam = camaraThree(c as ReturnType<typeof camaraOrbita>, aspecto);
  const caja = (pts: THREE.Vector3[]) => {
    const q = pts.map((v) => v.project(cam));
    const xs = q.map((v) => (v.x + 1) / 2), ys = q.map((v) => (1 - v.y) / 2);
    return {x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), detras: q.some((v) => v.z > 1)};
  };
  const nave = caja(puntosNave(Math.PI).map((v) => v.sub(new THREE.Vector3(STARSHIP_M.largo / 2, 0, 0)).add(c.centroNave)));
  const r = radioObj;
  const obj = caja([-largoObj, 0.38 * largoObj].flatMap((x) => [-0.15 * r, 0.35 * r].flatMap((y) => [-0.8 * r, 0.8 * r].map((z) => new THREE.Vector3(x, y, z)))));
  return {nave, obj};
};
/** Traslación (m, mundo) de la cámara en su plano que encaja la nave (y, de cerca, el objetivo) en ORBITA_ZONA. */
const traslacionEncaje = (c: PlanoOrbita, aspecto: number, largoObj: number, radioObj: number, cerca: number) => {
  // Con holgura (el promedio en ±0,6 s se queda algo corto donde la exigencia cambia deprisa: 16:9 t61,5 y t62,9).
  const z0 = aspecto < 1 ? ORBITA_ZONA.vertical : ORBITA_ZONA.horizontal;
  const z = {...z0, y1: z0.y1 - 0.015, bajoTitulo: z0.bajoTitulo + 0.02};
  const w = 0.03;
  const total = new THREE.Vector3();
  const cc = {...c, pos: c.pos.clone(), mira: c.mira.clone()};
  for (let i = 0; i < 5; i++) {
    const cam = camaraThree(cc as ReturnType<typeof camaraOrbita>, aspecto);
    const {nave, obj} = cajasOrbita(cc, aspecto, largoObj, radioObj);
    let dy = bisagra(z.y0 + w / 2 - nave.y0, w) - bisagra(nave.y1 - (z.y1 - w / 2), w);
    let dx = bisagra(z.x0 + w / 2 - nave.x0, w) - bisagra(nave.x1 - (z.x1 - w / 2), w);
    // De cerca, la estación entera a lo ancho (9:16 t64: sus alas salían por el borde derecho).
    if (cerca > 0 && !obj.detras) dx += cerca * (bisagra(z.x0 + w / 2 - obj.x0, w) - bisagra(obj.x1 - (z.x1 - w / 2), w));
    // La estación, si está bajo la columna del título, baja hasta salir de él; nunca tanto que la nave se salga por abajo
    // (manda la nave: si no cabe, el título la esquiva, src/overlay.ts con sujetosQueNoSeTapan).
    // Cuánto entra en la columna, con 0,05 de rampa (al cruzar el borde de golpe la traslación saltaba: tirón 0,64 %/fotograma²).
    const enColumna = Math.min(1, Math.max(0, (Math.min(obj.x1 - z.tituloX[0], z.tituloX[1] - obj.x0)) / 0.05));
    if (cerca > 0 && !obj.detras && enColumna > 0) {
      const bajar = cerca * enColumna * Math.min(Math.max(0, z.y1 - w / 2 - nave.y1), bisagra(z.bajoTitulo + w / 2 - obj.y0, w));
      if (bajar > 0) dy = Math.max(dy, bajar);
    }
    if (Math.abs(dx) < 1e-5 && Math.abs(dy) < 1e-5) break;
    const d = -cc.centroNave.clone().applyMatrix4(cam.matrixWorldInverse).z;
    const th = Math.tan((cc.vfov * Math.PI) / 360);
    const tr = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion).multiplyScalar(-dx * 2 * d * th * aspecto)
      .addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion), dy * 2 * d * th);
    cc.pos.add(tr);
    cc.mira.add(tr);
    total.add(tr);
  }
  return total;
};
/** Plano nivelado: en cada paso de plano el horizonte va en línea recta (en pantalla) del de un plano al del otro. */
const planoNivelado = (u: number, d: number, radial: number, aspecto: number, largoObj: number, L: number, radioObj: number, op: OpcionesOrbita) => {
  const c = planoOrbita(u, d, radial, aspecto, largoObj, L, radioObj, op);
  if (op.nivelar === false || c.k <= 0 || c.k >= 1) return c;
  // 29-11 (9:16 t63→64): con el giro (slerp), el punto de mira por k² y el campo por k^2,2 a ritmos distintos, el horizonte
  // subía 0,14 del alto y volvía a bajar en 2 s (0,5°/fotograma). Se corrige la inclinación para que siga la recta.
  const ya = horizonteNdc(planoOrbita(u, d, radial, aspecto, largoObj, L, radioObj, op, 0));
  const yb = horizonteNdc(planoOrbita(u, d, radial, aspecto, largoObj, L, radioObj, op, 1));
  const objetivo = ya + (yb - ya) * c.k;
  const f = c.mira.clone().sub(c.pos).normalize();
  const phi = Math.asin(Math.max(-1, Math.min(1, f.y))) - (c.baja * Math.PI) / 180;
  c.baja += ((phi - elevacionPara(c, objetivo)) * 180) / Math.PI;
  return c;
};
/** Ventana (fracción del tramo) y medios pasos del promedio de la traslación de encaje. */
const ORBITA_SUAVE = 0.6 / 30, ORBITA_PASOS = 8;

/**
 * Cámara de la vista espacial en la fracción u del tramo (ver planoOrbita): con la mirada continua al entrar el faseo, el
 * horizonte nivelado en los pasos de plano y la nave (y de cerca la estación) encajada en ORBITA_ZONA trasladando la cámara
 * sin girarla (la Tierra no se mueve), con la traslación promediada en ±0,6 s.
 */
export const camaraOrbita = (u: number, d: number, radial: number, aspecto: number, largoObj: number, L: number, radioObj = 20,
  op: OpcionesOrbita = {}): PlanoOrbita => {
  const c = planoNivelado(u, d, radial, aspecto, largoObj, L, radioObj, op);
  if (op.encajar === false) return c;
  const tr = new THREE.Vector3();
  let peso = 0;
  for (let j = -ORBITA_PASOS; j <= ORBITA_PASOS; j++) {
    const uu = Math.min(1, Math.max(0, u + (j / ORBITA_PASOS) * ORBITA_SUAVE));
    // Lo que la vista pasaría en uu: d = 0 en la inserción (nave en el origen); si no, la distancia de la fase.
    const {fase} = faseAcople(uu);
    const da = distanciaAcople(uu);
    const ins = fase === 'insercion';
    const du = j === 0 ? d : ins ? 0 : Number.isFinite(da.d) ? da.d : 1e6;
    const ru = j === 0 ? radial : ins ? 0 : da.radial;
    const cu = j === 0 ? c : planoNivelado(uu, du, ru, aspecto, largoObj, L, radioObj, op);
    // De cerca: entra con el paso a la pareja (suave en su primera mitad: entrar de golpe daba un tirón de 0,7 %/fotograma²).
    const cerca = cu.tramo === 'per-lat' ? paso(0, 0.5, cu.k) : 0;
    const p = ORBITA_PASOS + 1 - Math.abs(j);
    tr.addScaledVector(traslacionEncaje(cu, aspecto, largoObj, radioObj, cerca), p);
    peso += p;
  }
  tr.multiplyScalar(1 / peso);
  c.pos.add(tr);
  c.mira.add(tr);
  return c;
};

/** Cámara de three con ese plano (la misma orientación que usa la vista: lookAt y luego baja la vista). */
export const camaraThree = (c: ReturnType<typeof camaraOrbita>, aspecto: number, cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.5, 200000)) => {
  cam.aspect = aspecto;
  cam.fov = c.vfov;
  cam.position.copy(c.pos);
  cam.lookAt(c.mira);
  cam.rotateX((-c.baja * Math.PI) / 180);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  return cam;
};

// ── Subida al espacio (13-11): del relevo del mapa a la nave, y de la nave a la inserción ─────────────────────────

/** Segundos tras el SECO en que la nave gira hacia el puerto y la cámara pasa de la persecución a la inserción. */
export const ENLACE_INSERCION = 4;
/** Cuánto baja la mirada (m en el punto de mira) a mitad del enlace persecución → inserción. */
export const ENLACE_BAJA = 55;
/** Fracciones de la subida 3D: vuelo del relevo a la nave (0 → VUELO) y persecución con motores (VUELO → 1). */
export const FRACCION_VUELO = 0.55;
const suave5 = (x: number) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * k * (k * (k * 6 - 15) + 10);
};
/**
 * Rampa C² de velocidad trapezoidal (23-11, reel-espacial-cero; juez CORTE 16:9 t40): el giro del relevo con suave5 en el 80 %
 * del vuelo llegaba a 2,95° por fotograma (88°/s, pico ×1,875 la media) y a 1 fps se veía tierra → horizonte → espacio en 2 s.
 * Velocidad que sube con smoothstep en la fracción `r`, constante en medio y baja igual: posición C², pico ×1/(1−r) la media.
 */
export const rampaSuave = (x: number, r = RAMPA_GIRO) => {
  const u = Math.min(1, Math.max(0, x));
  const V = 1 / (1 - r);
  const S = (y: number) => y * y * y - (y * y * y * y) / 2; // ∫ smoothstep
  if (u < r) return V * r * S(u / r);
  if (u > 1 - r) return 1 - V * r * S((1 - u) / r);
  return V * (r / 2 + u - r);
};
/**
 * Punto del borde del cuadro hacia la nave cuando está fuera (23-11, reel-espacial-cero: t41 del 16:9 era la Tierra sin la
 * nave; con el giro ≤ 2°/fotograma la nave entra en cuadro en sp + 3,2 s). `q`: la nave proyectada (NDC de three; z > 1 =
 * detrás de la cámara). Devuelve el punto (NDC) en el rectángulo interior [−0,88, 0,88] × [−0,8, 0,55] en la dirección de la
 * nave desde el centro (arriba se deja libre la franja de los títulos de paso), o null si la nave ya está en cuadro.
 */
export const bordeHaciaNave = (q: {x: number; y: number; z: number}) => {
  const dentro = q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1;
  if (dentro) return null;
  let x = q.z > 1 ? -q.x : q.x, y = q.z > 1 ? -q.y : q.y;
  if (Math.hypot(x, y) < 1e-6) y = -1;
  const k = Math.min(0.88 / Math.max(Math.abs(x), 1e-6), (y > 0 ? 0.55 : 0.8) / Math.max(Math.abs(y), 1e-6));
  return {x: x * k, y: y * k, ang: Math.atan2(y, x)};
};
/** Fracción de subida y bajada de la velocidad del giro del relevo (rampaSuave). */
export const RAMPA_GIRO = 0.25;
/** Giro máximo de la mirada en la subida (grados por fotograma a 30 fps): por encima, a 1 fps se lee como un corte. */
export const GIRO_MAX_FOTOGRAMA = 2;
/** Cámara de persecución de la subida (m, en el marco de la nave con la proa hacia +X): detrás, encima y algo al lado. */
export const PERSECUCION = {horizontal: {atras: 150, alto: 38, costado: 22, delante: 70, bajo: 14, vfov: 50},
  vertical: {atras: 175, alto: 46, costado: 16, delante: 60, bajo: 8, vfov: 74}};
/**
 * Cámara del mapa en el relevo, en km y en el marco de la Tierra (sin girar): MapLibre con el campo vertical del editor
 * (CAMPO_VERTICAL) y el zoom de referencia (540 px de alto): distancia al centro = 270 px / tan(campo/2) · metros por
 * píxel; la cámara está a esa distancia del centro, contra el rumbo y con la inclinación de la vista.
 */
export const camaraDelMapa = (v: {centro: [number, number]; zoom: number; rumbo: number; inclinacion: number; elevacion?: number}) => {
  const l = (v.centro[0] * Math.PI) / 180;
  const f = (v.centro[1] * Math.PI) / 180;
  const arriba = new THREE.Vector3(Math.cos(f) * Math.cos(l), Math.sin(f), -Math.cos(f) * Math.sin(l));
  const este = new THREE.Vector3(-Math.sin(l), 0, -Math.cos(l));
  const norte = new THREE.Vector3(-Math.sin(f) * Math.cos(l), Math.cos(f), Math.sin(f) * Math.sin(l));
  const b = (v.rumbo * Math.PI) / 180;
  const hacia = norte.clone().multiplyScalar(Math.cos(b)).add(este.clone().multiplyScalar(Math.sin(b)));
  const mpp = (40075016.686 * Math.cos(f)) / (512 * 2 ** v.zoom);
  const D = ((ALTO_REFERENCIA / 2 / Math.tan((CAMPO_VERTICAL * Math.PI) / 360)) * mpp) / 1000;
  const fi = (v.inclinacion * Math.PI) / 180;
  const centro = arriba.clone().multiplyScalar(R_TIERRA_KM + (v.elevacion ?? 0) / 1000);
  const pos = centro.clone().addScaledVector(arriba, D * Math.cos(fi)).addScaledVector(hacia, -D * Math.sin(fi));
  return {pos, centro, distancia: D, altitud: pos.length() - R_TIERRA_KM};
};

/** Guiñada de la nave (fracción de 180°) tras el SECO: de la proa a la marcha a la proa al puerto. */
export const guinadaEn = (t: number, s0: number) => suave5((t - s0) / ENLACE_INSERCION);

/** Ritmo del giro de la subida (fracciones del vuelo): `retrasoRumbo` retrasa el giro en rumbo; `elevacion` (≤ 1) acorta
 * el alzado de la mirada respecto al giro (1: rumbo y elevación a la vez). */
export const GIRO_SUBIDA = {retrasoRumbo: 0, elevacion: 1, miraLado: 0, sesgoRumbo: 0, ritmoAntiguo: false, zonaEnlace: true};
/**
 * Zona del cuadro (fracciones, y hacia abajo) donde va la nave entera en el enlace persecución → inserción (29-11, juez del
 * PC, render del 23-11 16:50): con la guiñada de 180° la proa venía hacia la cámara y la nave subía hasta tocar el borde de
 * arriba (16:9 t48) y pasaba bajo la cifra de la velocidad orbital (16:9 t49; 9:16 t47–49, tapada entera). Cajas medidas
 * en ese render (informe.json → cajas) y en el local: 16:9 bloque de datos y = 0,06–0,23 a la izquierda y cifra «derecha»
 * x = 0,63–0,94, y = 0,46–0,70; 9:16 bloque de datos y = 0,17–0,26 y cifra centrada y = 0,30–0,44. La zona deja aire
 * (≥ 1,5 % del alto) bajo los rótulos de arriba y a la izquierda de la columna de cifras de la derecha.
 */
export const ENLACE_ZONA = {horizontal: {x0: 0.05, x1: 0.6, y0: 0.27, y1: 0.93}, vertical: {x0: 0.06, x1: 0.94, y0: 0.47, y1: 0.93}};
/** Ventana (s) y medios pasos del promedio de la corrección de la zona en el enlace. */
const ENLACE_SUAVE = 0.3, ENLACE_PASOS = 4;
/** Alabeo de la nave sobre su eje en la vista espacial (rad; src/vista-espacial.ts lo aplica con la guiñada). */
export const ALABEO_NAVE = (70 * Math.PI) / 180;
/**
 * Puntos de la envolvente de la nave (eje de largo L y su diámetro) con su centro en L/2, como la orienta la vista:
 * rotation.set(−LADO·ALABEO_NAVE, guiñada, 0). Con el alabeo de 70°, a mitad de la guiñada el eje queda casi VERTICAL en
 * pantalla (sin él la caja salía ×3 más baja que en el render: la nave real de t48 ocupaba y 0,07–0,48).
 */
export const puntosNave = (g: number) => {
  const L = STARSHIP_M.largo, r = STARSHIP_M.diametro / 2;
  const giro = new THREE.Euler(-LADO * ALABEO_NAVE, g, 0);
  const M = new THREE.Vector3(L / 2, 0, 0);
  const out: THREE.Vector3[] = [];
  for (const s of [-0.5, 0, 0.5]) for (const a of [-r, r]) for (const b of [-r, r]) out.push(new THREE.Vector3(s * L, a, b).applyEuler(giro).add(M));
  return out;
};
type PlanoCam = {pos: THREE.Vector3; mira: THREE.Vector3; baja: number; vfov: number};
/** Caja de la nave en pantalla (fracciones del cuadro, y hacia abajo) con la cámara `c` y la guiñada `g`. */
export const cajaNaveEnPantalla = (c: PlanoCam, aspecto: number, g: number) => {
  const cam = camaraThree(c as ReturnType<typeof camaraOrbita>, aspecto);
  const q = puntosNave(g).map((v) => v.project(cam));
  const xs = q.map((v) => (v.x + 1) / 2), ys = q.map((v) => (1 - v.y) / 2);
  return {x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), detras: q.some((v) => v.z > 1)};
};
/** Bisagra suave (C¹): 0 hasta 0 y x − w/2 desde w; la corrección entra sin tirón de cámara. */
const bisagra = (x: number, w: number) => (x <= 0 ? 0 : x < w ? (x * x) / (2 * w) : x - w / 2);
/**
 * Encaja la nave entera en ENLACE_ZONA trasladando la cámara (y su punto de mira) en su propio plano, SIN girarla: la
 * Tierra, a cientos de km, no se mueve en el cuadro (bajar la mirada para bajar la nave dejaba la Tierra en el 37 % del
 * cuadro, < 42 %) y solo la nave, a decenas de metros, se desplaza. El margen de la bisagra va dentro de la zona. Modifica `c`.
 */
export const encajarNaveEnZona = (c: PlanoCam, aspecto: number, g: number) => {
  const z = aspecto < 1 ? ENLACE_ZONA.vertical : ENLACE_ZONA.horizontal;
  const w = 0.03;
  const centro = new THREE.Vector3(STARSHIP_M.largo / 2, 0, 0);
  for (let i = 0; i < 5; i++) {
    const cam = camaraThree(c as ReturnType<typeof camaraOrbita>, aspecto);
    const b = cajaNaveEnPantalla(c, aspecto, g);
    // Cuánto hay que mover la nave en pantalla (fracciones; + abajo, + derecha).
    const dy = bisagra(z.y0 + w / 2 - b.y0, w) - bisagra(b.y1 - (z.y1 - w / 2), w);
    const dx = bisagra(z.x0 + w / 2 - b.x0, w) - bisagra(b.x1 - (z.x1 - w / 2), w);
    if (Math.abs(dx) < 1e-5 && Math.abs(dy) < 1e-5) break;
    // A la profundidad d de la nave el cuadro mide 2·d·tan(campo/2) de alto: la cámara se traslada lo contrario.
    const d = -centro.clone().applyMatrix4(cam.matrixWorldInverse).z;
    const th = Math.tan((c.vfov * Math.PI) / 360);
    const derecha = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    const arriba = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    const tr = derecha.multiplyScalar(-dx * 2 * d * th * aspecto).addScaledVector(arriba, dy * 2 * d * th);
    c.pos.add(tr);
    c.mira.add(tr);
  }
  return c;
};
type CamSubida = {pos: THREE.Vector3; mira: THREE.Vector3; baja: number; vfov: number; arriba: THREE.Vector3; optico: number; lejosKm: number};
/**
 * Cámara de la subida (m, mundo de la vista: la nave en el origen, +X la marcha, +Y arriba). `cIns`: la de la inserción.
 * Tres tramos sin cortes: (1) relevo → nave: arranca con la cámara del mapa (misma posición, rumbo, inclinación y campo),
 * gira hacia la nave por el horizonte (rumbo y elevación respecto a la vertical local: el limbo y el negro entran en
 * cuadro) y vuela hasta ella con pivote en la nave y distancia logarítmica; (2) persecución con los motores encendidos;
 * (3) tras el SECO, la cámara gira con la nave (guiñada) y se funde en la de la inserción.
 */
export const camaraSubida = (t: number, s0: number, relevo: ReturnType<typeof camaraDelMapa> | null, tierraM: THREE.Matrix4,
  aspecto: number, fOptico: number, cIns: {pos: THREE.Vector3; mira: THREE.Vector3; baja: number; vfov: number}, proa: boolean, sentido = 0,
  perfil: Partial<typeof GIRO_SUBIDA> = GIRO_SUBIDA): CamSubida => {
  const L = STARSHIP_M.largo;
  const M = new THREE.Vector3(L / 2, 0, 0);
  const P = aspecto < 1 ? PERSECUCION.vertical : PERSECUCION.horizontal;
  const pre = (t - (s0 - PRELUDIO_ESPACIO)) / PRELUDIO_ESPACIO;
  const deriva = 1 + 0.05 * Math.max(0, Math.min(1, (pre - FRACCION_VUELO) / (1 - FRACCION_VUELO)));
  // La cámara no gira con la guiñada de la nave (60°/s de barrido daba mareo, 6,5° por fotograma): va por su cuenta,
  // alrededor de la nave, de la persecución a la inserción, mientras la nave gira sobre su centro.
  const giro = new THREE.Quaternion();
  void proa;
  const gp = {...GIRO_SUBIDA, ...perfil};
  const per = {pos: M.clone().add(new THREE.Vector3(-P.atras * deriva, P.alto, LADO * P.costado).applyQuaternion(giro)),
    mira: M.clone().add(new THREE.Vector3(P.delante, -P.bajo, gp.miraLado * (aspecto < 1 ? 0.6 : 1)).applyQuaternion(giro)), baja: 0, vfov: P.vfov};
  const arriba0 = new THREE.Vector3(0, 1, 0);
  if (t >= s0) {
    // (3) Enlace con la inserción: pivote en la nave, dirección esférica y distancia logarítmica.
    // Rampa C² (23-11): con suave5 la cámara giraba hasta 2,3–2,4°/fotograma en el enlace (t46–50); ≤ GIRO_MAX_FOTOGRAMA.
    const oa = per.pos.clone().sub(M);
    const ob = cIns.pos.clone().sub(M);
    const qa = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), oa.clone().normalize());
    const qb = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), ob.clone().normalize());
    const base = (tt: number) => {
      const x = Math.min(1, Math.max(0, (tt - s0) / ENLACE_INSERCION));
      const k = gp.ritmoAntiguo ? suave5(x) : rampaSuave(x);
      const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(qa.clone().slerp(qb, k));
      const largo = Math.exp(Math.log(oa.length()) + (Math.log(ob.length()) - Math.log(oa.length())) * k);
      // La mirada baja a mitad del enlace y la vista de la inserción (que mira 12° hacia arriba) entra al final: con la
      // mezcla lineal la cámara pasaba por encima de la nave mirando al cielo (crítico 13-11, t = 48 s: 59 % negro, VACIO).
      const mira = per.mira.clone().lerp(cIns.mira, k);
      mira.y -= ENLACE_BAJA * Math.sin(Math.PI * k);
      return {pos: M.clone().addScaledVector(dir, largo), mira, baja: cIns.baja * k ** 3,
        vfov: per.vfov + (cIns.vfov - per.vfov) * k, arriba: arriba0, optico: 0, lejosKm: 0};
    };
    const c = base(t);
    // La nave entera bajo los rótulos y fuera de la columna de cifras (29-11): la cámara se traslada sin girar. La
    // corrección se promedia en ±ENLACE_SUAVE s (pesos en triángulo): la caja de la nave cambia de esquina al girar y,
    // sola, la cámara daba tirones de hasta 3 m/fotograma² en la velocidad.
    if (gp.zonaEnlace) {
      const tr = new THREE.Vector3();
      let peso = 0;
      for (let j = -ENLACE_PASOS; j <= ENLACE_PASOS; j++) {
        const tt = t + (j / ENLACE_PASOS) * ENLACE_SUAVE, p = ENLACE_PASOS + 1 - Math.abs(j);
        const b = base(tt), antes = b.pos.clone();
        encajarNaveEnZona(b, aspecto, proa ? Math.PI * guinadaEn(Math.min(s0 + ENLACE_INSERCION, Math.max(s0, tt)), s0) : 0);
        tr.addScaledVector(b.pos.sub(antes), p);
        peso += p;
      }
      tr.multiplyScalar(1 / peso);
      c.pos.add(tr);
      c.mira.add(tr);
    }
    return c;
  }
  if (pre >= FRACCION_VUELO || !relevo) return {...per, arriba: arriba0, optico: 0, lejosKm: 0};
  // (1) Vuelo del relevo a la nave.
  const kv = pre / FRACCION_VUELO;
  const g = gp;
  const kRot = suave5(kv / 0.8);
  // Rumbo y elevación con su propio ritmo (GIRO_SUBIDA): la cámara puede alzar la mirada antes de girar. El giro ocupa el
  // vuelo ENTERO con velocidad casi constante (rampaSuave; antes suave5 en el 80 %: 2,95°/fotograma de pico, ahora ≤ 2).
  // Malo conocido de la prueba (perfil.ritmoAntiguo): el ritmo de antes del 23-11, suave5 en el 80 % del vuelo.
  const kAz = g.ritmoAntiguo ? suave5((kv - g.retrasoRumbo) / (0.8 - g.retrasoRumbo)) : rampaSuave((kv - g.retrasoRumbo) / (1 - g.retrasoRumbo));
  // La elevación algo antes que el rumbo (90 % del vuelo): con los dos a la vez la mirada pasaba más rato sobre el mar abierto
  // del giro (tierra firme 20 % en t39,2, prueba-encuadre-orbita ≥ 25 %).
  const kEl = g.ritmoAntiguo ? suave5(kv / (0.8 * g.elevacion)) : rampaSuave(kv / (0.9 * g.elevacion));
  const kPos = suave5((kv - 0.12) / 0.88);
  const aMundo = (v: THREE.Vector3) => v.clone().applyMatrix4(tierraM).multiplyScalar(1000);
  const C0 = aMundo(relevo.pos);
  const G0 = aMundo(relevo.centro);
  const centroTierra = new THREE.Vector3().setFromMatrixPosition(tierraM).multiplyScalar(1000);
  const oa = C0.clone().sub(M);
  const ob = per.pos.clone().sub(M);
  const qa = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), oa.clone().normalize());
  const qb = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), ob.clone().normalize());
  const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(qa.slerp(qb, kPos));
  const largo = Math.exp(Math.log(oa.length()) + (Math.log(ob.length()) - Math.log(oa.length())) * kPos);
  const pos = M.clone().addScaledVector(dir, largo);
  // Mirada: de la del mapa (al centro del relevo) a la nave, interpolando rumbo y elevación respecto a la vertical local
  // (el giro pasa por el horizonte, nunca por el nadir ni con alabeo).
  const arriba = pos.clone().sub(centroTierra).normalize();
  const e1 = new THREE.Vector3(1, 0, 0).addScaledVector(arriba, -arriba.x).normalize();
  const e2 = new THREE.Vector3().crossVectors(arriba, e1);
  const angulos = (d: THREE.Vector3) => {
    const n = d.clone().normalize();
    return {az: Math.atan2(n.dot(e2), n.dot(e1)), el: Math.asin(Math.max(-1, Math.min(1, n.dot(arriba))))};
  };
  const a0 = angulos(G0.clone().sub(C0));
  const objetivo = M.clone().lerp(per.mira, kPos);
  const a1 = angulos(objetivo.clone().sub(pos));
  let dAz = a1.az - a0.az;
  dAz = Math.atan2(Math.sin(dAz), Math.cos(dAz));
  // Sentido del giro (13-11): por el lado corto salvo que `sentido` lo fije (sentidoGiroSubida: el que pasa por tierra).
  if (sentido && Math.sign(dAz) !== sentido) dAz += sentido * 2 * Math.PI;
  // Sesgo del rumbo durante el giro (grados; se apaga al llegar a la nave): mira hacia el horizonte con nubes del día.
  const az = a0.az + (dAz + (g.sesgoRumbo * Math.PI) / 180 * (1 - kPos * kPos)) * kAz;
  const el = a0.el + (a1.el - a0.el) * kEl;
  const mirada = e1.clone().multiplyScalar(Math.cos(el) * Math.cos(az)).addScaledVector(e2, Math.cos(el) * Math.sin(az)).addScaledVector(arriba, Math.sin(el));
  const dist = pos.distanceTo(M);
  return {pos, mira: pos.clone().addScaledVector(mirada, 1000), baja: 0, vfov: CAMPO_VERTICAL + (per.vfov - CAMPO_VERTICAL) * kPos,
    arriba: arriba.clone().lerp(arriba0, kPos).normalize(), optico: (1 - 2 * fOptico) * (1 - kRot), lejosKm: dist > 2500 ? dist / 1000 : 0};
};


/** Orienta la Tierra para que el punto bajo la nave quede debajo (+Y) y el rumbo de la marcha hacia +X. */
export const orientarTierraEn = (malla: THREE.Object3D, lon: number, lat: number, rumbo: number) => {
  const l = (lon * Math.PI) / 180;
  const f = (lat * Math.PI) / 180;
  const p = new THREE.Vector3(Math.cos(f) * Math.cos(l), Math.sin(f), -Math.cos(f) * Math.sin(l));
  const este = new THREE.Vector3(-Math.sin(l), 0, -Math.cos(l));
  const norte = new THREE.Vector3(-Math.sin(f) * Math.cos(l), Math.cos(f), Math.sin(f) * Math.sin(l));
  const a = (rumbo * Math.PI) / 180;
  const fw = norte.multiplyScalar(Math.cos(a)).add(este.multiplyScalar(Math.sin(a))).normalize();
  // +Z del mundo queda a la izquierda de la marcha (X × Y): el tercer eje local es fw × p.
  const m = new THREE.Matrix4().makeBasis(fw, p, new THREE.Vector3().crossVectors(fw, p)).transpose();
  malla.quaternion.setFromRotationMatrix(m);
};


/**
 * Sol del mapa en la Tierra de la vista espacial (13-11): el sol que sombrea el relieve de la foto en el sitio (azimut desde
 * el norte y elevación, src/luz-piezas3d.ts solEnLugar) llevado a las coordenadas de la malla de la Tierra (las de
 * orientarTierraEn). Fijo a la Tierra, como el Sol real en minutos: al girar la Tierra bajo la nave, su elevación local
 * cambia como en el vuelo. En el relevo coincide con el del mapa: el reflejo y las sombras no saltan.
 */
export const solMapaEnTierra = (lon: number, lat: number, azimut: number, elevacion: number) => {
  const l = (lon * Math.PI) / 180, f = (lat * Math.PI) / 180;
  const arriba = new THREE.Vector3(Math.cos(f) * Math.cos(l), Math.sin(f), -Math.cos(f) * Math.sin(l));
  const este = new THREE.Vector3(-Math.sin(l), 0, -Math.cos(l));
  const norte = new THREE.Vector3(-Math.sin(f) * Math.cos(l), Math.cos(f), Math.sin(f) * Math.sin(l));
  const a = (azimut * Math.PI) / 180, e = (elevacion * Math.PI) / 180;
  return arriba.multiplyScalar(Math.sin(e)).add(norte.multiplyScalar(Math.cos(e) * Math.cos(a))).add(este.multiplyScalar(Math.cos(e) * Math.sin(a))).normalize();
};

/**
 * Dirección del Sol de la vista espacial en t (mundo de la vista): el del mapa (fijo a la Tierra) en la subida y la
 * inserción, y el Sol de composición de la órbita (alto, como en las fotos de día de la ISS) desde el faseo, cuando el
 * reloj de la misión salta horas. El paso es una rotación suave (slerp) entre el SECO (s0) y el faseo (s0 + faseo).
 */
export const solDeLaVista = (t: number, s0: number, faseo: number, solTierra: THREE.Vector3 | null, tierra: THREE.Quaternion,
  composicion: THREE.Vector3) => {
  if (!solTierra) return composicion.clone();
  const mapa = solTierra.clone().applyQuaternion(tierra);
  const k = Math.min(1, Math.max(0, (t - s0) / Math.max(1e-3, faseo)));
  const kk = k * k * (3 - 2 * k);
  if (kk <= 0) return mapa;
  if (kk >= 1) return composicion.clone();
  const q = new THREE.Quaternion().setFromUnitVectors(mapa, composicion);
  return mapa.applyQuaternion(new THREE.Quaternion().slerp(q, kk)).normalize();
};

/**
 * Exposición automática de la cámara según el Sol en el suelo que mira (13-11): con el Sol del mapa en el relevo (hora
 * dorada, ~11° en Necoclí) la Tierra recibe ~4× menos luz que con el Sol de composición (53°) y una cámara real abre el
 * diafragma; sin esto la Tierra del relevo salía casi negra junto al mapa. Irradiancia del suelo ≈ μ·e^(−τ/μ) + cielo
 * (τ = 0,21: espesor óptico de la atmósfera limpia a 550 nm; cielo ≈ 0,06 del Sol cenital). Compensa en potencia 0,75
 * (la luz baja se sigue leyendo más tenue y dorada, como en las fotos de la ISS al atardecer) y nunca más de ×4.
 * `mu` es el coseno del ángulo cenital del Sol en el punto mirado; `muRef` el del Sol de composición bajo la nave.
 */
export const gananciaExposicionSol = (mu: number, muRef: number) => {
  const irr = (m: number) => Math.max(m, 0.02) * Math.exp(-0.21 / Math.max(m, 0.05)) + 0.06;
  return Math.min(4, Math.max(1, (irr(muRef) / irr(mu)) ** 0.75));
};

/**
 * Adaptación de la cámara en el relevo mapa → órbita (13-11): fracción (1 → 0) que queda de la exposición y el balance del
 * mapa `x` s después del fundido. Como el lazo de exposición automática de una cámara (respuesta de segundo orden
 * críticamente amortiguada, constante `tau`): arranca sin tirón (pendiente 0 en el relevo), cambia más deprisa en x = τ y
 * se asienta despacio; normalizada para llegar a 0 en `fin` s (la persecución ya va con el acabado calibrado de la órbita).
 * Con `tau` = 0, la rampa de antes (suave01 en `fin` s, lineal en exposición: ×1,7 en 0,5 s en el centro, salto t40 → t40,5).
 */
export const adaptacionCamara = (x: number, tau: number, fin: number) => {
  if (x <= 0) return 1;
  if (x >= fin) return 0;
  if (tau <= 0) {
    const k = x / fin;
    return 1 - k * k * (3 - 2 * k);
  }
  const r = (u: number) => (1 + u / tau) * Math.exp(-u / tau);
  return (r(x) - r(fin)) / (1 - r(fin));
};
/** Factor de cámara del relevo con la adaptación `k` (1 → 0): en escala logarítmica (pasos de diafragma), o lineal (antes). */
export const factorRelevo = (inicio: number, k: number, log: boolean) => (log ? inicio ** k : 1 + (inicio - 1) * k);

/**
 * Fotómetro de la cámara en el relevo (13-11): corrección de exposición y de balance para lo que se ve, como la exposición
 * y el balance automáticos de una cámara de a bordo. `lum` y `rb`: luminancia media (sRGB, Rec. 709) y R/B medio de la
 * Tierra en cuadro (sin el negro del espacio) con la exposición del relevo; `peso` (0–1) cuánto actúa. Compensa una
 * fracción `k.luz` del cambio de luz (la luz de salida sigue a la exposición con γ ≈ 0,8, GAMMA_SALIDA) hacia `k.ref`, y una fracción
 * `k.tono` del R/B hacia `k.refRB`; nunca más de ×2 ni menos de ×0,5.
 */
// Medido en el relevo de Necoclí (13-11, misma escena t40 → t40,5): exposición ×0,59 → luz ×0,65, γ ≈ 0,8.
export const GAMMA_SALIDA = 0.8;
export const correccionFotometro = (lum: number, rb: number, peso: number, k: {luz: number; tono: number; ref: number; refRB: number}) => {
  const lim = (x: number) => Math.min(2, Math.max(0.5, x));
  return {
    exposicion: peso > 0 && lum > 0.01 && k.luz > 0 ? lim((k.ref / lum) ** ((k.luz * peso) / GAMMA_SALIDA)) : 1,
    rb: peso > 0 && rb > 0.05 && k.tono > 0 ? lim((k.refRB / rb) ** (k.tono * peso)) : 1,
  };
};
/**
 * Luz y tono que busca el fotómetro (los de la escena acercados a los de referencia en la fracción `k.luz`/`k.tono` × `peso`).
 */
export const objetivoFotometro = (lum: number, rb: number, peso: number, k: {luz: number; tono: number; ref: number; refRB: number}) => ({
  lum: lum ** (1 - k.luz * peso) * k.ref ** (k.luz * peso), rb: rb ** (1 - k.tono * peso) * k.refRB ** (k.tono * peso)});
/**
 * Segundo paso del fotómetro (secante en escala logarítmica): con la medida sin corregir (`y0`) y la medida con la corrección
 * `x1` (`y1`), la corrección que da `objetivo`. La respuesta de la luz a la exposición no es una potencia fija: con el punto
 * negro del relevo y los niveles del mar, en el agua oscura (t39,5) ×1,6 de exposición daba ×2,4 de luz (γ ≈ 1,9 frente a
 * 0,8 en tierra) y una sola corrección se pasaba (luz 0,19 → 0,45). Acotada a ×0,5–×2.
 */
export const secanteFotometro = (y0: number, x1: number, y1: number, objetivo: number) => {
  const lim = (x: number) => Math.min(2, Math.max(0.5, x));
  const lx = Math.log(x1), ly = Math.log(Math.max(1e-4, y1) / Math.max(1e-4, y0));
  if (Math.abs(lx) < 0.01 || Math.abs(ly) < 0.005) return lim(x1);
  const g = Math.min(3, Math.max(0.3, ly / lx));
  return lim(x1 * (objetivo / Math.max(1e-4, y1)) ** (1 / g));
};
/** Peso del fotómetro en el relevo, `x` s después del relevo: entra tras el fundido y sale antes de la persecución. */
export const pesoFotometro = (x: number, desde: number, hasta: number) => {
  const s = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };
  return s((x - desde) / 0.8) * (1 - s((x - (hasta - 1)) / 1));
};

/** Coseno del ángulo cenital del Sol en el punto de la Tierra que mira la cámara (o bajo ella si mira al cielo). */
export const muSolMirado = (pos: THREE.Vector3, dir: THREE.Vector3, centro: THREE.Vector3, radio: number, sol: THREE.Vector3) => {
  const oc = pos.clone().sub(centro);
  const b = oc.dot(dir), c = oc.lengthSq() - radio * radio, disc = b * b - c;
  const punto = disc > 0 && -b - Math.sqrt(disc) > 0 ? pos.clone().addScaledVector(dir, -b - Math.sqrt(disc)) : pos.clone();
  return punto.sub(centro).normalize().dot(sol);
};

/**
 * Fracción de tierra (0–1) que ve una cámara de la subida: rejilla de rayos contra la esfera de la Tierra (`tierra`:
 * su posición en km y su giro), con `esTierra(lon, lat)` (máscara de costas).
 */
export const fraccionTierraVista = (c: Pick<CamSubida, 'pos' | 'mira' | 'baja' | 'vfov' | 'arriba'>, aspecto: number,
  tierra: THREE.Object3D, esTierra: (lon: number, lat: number) => boolean, soloAbajo = false) => {
  const cam = new THREE.PerspectiveCamera(c.vfov, aspecto, 0.5, 1e10);
  cam.up.copy(c.arriba);
  camaraThree({...c, centroNave: new THREE.Vector3()} as ReturnType<typeof camaraOrbita>, aspecto, cam);
  const C = new THREE.Vector3().setFromMatrixPosition(tierra.matrixWorld);
  const qi = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(tierra.matrixWorld)).invert();
  const o = cam.position.clone().multiplyScalar(0.001);
  let n = 0, si = 0;
  for (let gx = 0; gx < 16; gx++) for (let gy = 0; gy < (soloAbajo ? 3 : 9); gy++) {
    const v = new THREE.Vector3((gx + 0.5) / 8 - 1, (gy + 0.5) / 4.5 - 1, 0.5).unproject(cam).sub(cam.position).normalize();
    const oc = o.clone().sub(C), b = oc.dot(v), cc = oc.lengthSq() - R_TIERRA_KM ** 2;
    n++;
    if (b * b - cc <= 0 || -b <= 0) continue;
    const P = o.clone().addScaledVector(v, -b - Math.sqrt(b * b - cc)).sub(C).applyQuaternion(qi).normalize();
    if (esTierra((Math.atan2(-P.z, P.x) * 180) / Math.PI, (Math.asin(P.y) * 180) / Math.PI)) si++;
  }
  return n ? si / n : 0;
};
/**
 * Fracción de nube del día (0–1) que ve una cámara de la subida: la misma rejilla de rayos, con `nube(lon, lat)` (0–1, de la
 * capa de nubes VIIRS de la Tierra, src/espacio/tierra-real.ts) y sin las franjas de los rótulos (18 % de arriba, 8 % de abajo).
 */
export const fraccionNubeVista = (c: Pick<CamSubida, 'pos' | 'mira' | 'baja' | 'vfov' | 'arriba'>, aspecto: number,
  tierra: THREE.Object3D, nube: (lon: number, lat: number) => number) => {
  const cam = new THREE.PerspectiveCamera(c.vfov, aspecto, 0.5, 1e10);
  cam.up.copy(c.arriba);
  camaraThree({...c, centroNave: new THREE.Vector3()} as ReturnType<typeof camaraOrbita>, aspecto, cam);
  const C = new THREE.Vector3().setFromMatrixPosition(tierra.matrixWorld);
  const qi = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(tierra.matrixWorld)).invert();
  const o = cam.position.clone().multiplyScalar(0.001);
  let n = 0, suma = 0;
  for (let gx = 0; gx < 24; gx++) for (let gy = 0; gy < 14; gy++) {
    const y = (gy + 0.5) / 7 - 1;
    if (y > 0.64 || y < -0.84) continue;
    const v = new THREE.Vector3((gx + 0.5) / 12 - 1, y, 0.5).unproject(cam).sub(cam.position).normalize();
    const oc = o.clone().sub(C), b = oc.dot(v), cc = oc.lengthSq() - R_TIERRA_KM ** 2;
    n++;
    if (b * b - cc <= 0 || -b <= 0) continue;
    const P = o.clone().addScaledVector(v, -b - Math.sqrt(b * b - cc)).sub(C).applyQuaternion(qi).normalize();
    suma += nube((Math.atan2(-P.z, P.x) * 180) / Math.PI, (Math.asin(P.y) * 180) / Math.PI);
  }
  return n ? suma / n : 0;
};
/** Giro máximo de la mirada (grados por fotograma a 30 fps) en la subida con un ritmo de giro dado. */
export const giroMaximoSubida = (tierraEn: (t: number) => THREE.Object3D, s0: number, relevo: ReturnType<typeof camaraDelMapa>,
  aspecto: number, fOptico: number, cIns: {pos: THREE.Vector3; mira: THREE.Vector3; baja: number; vfov: number}, proa: boolean,
  sentido: number, perfil: Partial<typeof GIRO_SUBIDA>, tramo: 'vuelo' | 'enlace' = 'vuelo') => {
  let prev: THREE.Vector3 | null = null, peor = 0;
  const [t0, t1] = tramo === 'vuelo' ? [s0 - PRELUDIO_ESPACIO, s0 - PRELUDIO_ESPACIO * (1 - FRACCION_VUELO)] : [s0, s0 + ENLACE_INSERCION];
  for (let t = t0; t <= t1 + 1e-9; t += 1 / 30) {
    const c = camaraSubida(t, s0, relevo, tierraEn(t).matrixWorld, aspecto, fOptico, cIns, proa, sentido, perfil);
    const d = c.mira.clone().sub(c.pos).normalize();
    if (prev) peor = Math.max(peor, (d.angleTo(prev) * 180) / Math.PI);
    prev = d;
  }
  return peor;
};
/** Sesgos del giro que se comparan (grados) y fracción mínima de nube que justifica sesgar el giro. */
export const SESGOS_NUBES = [0, 40, -40];
/**
 * Hacia dónde mira la cámara tras el giro de la subida (13-11, «manto de nubes» de t40): girando por tierra, en Necoclí la
 * cámara acababa el giro sobre el Caribe despejado (nube visible 16:9 t40 8 % frente al 10–19 % de las fotos de la NASA
 * desde la órbita). Como haría un operador, el giro se alarga hacia el horizonte con más nubes del día (VIIRS, la misma
 * capa que pinta la Tierra): el sesgo de SESGOS_NUBES con más nube media en `muestras` (los instantes tras dejar la costa),
 * sin pasar de 4° de giro por fotograma. `nube(lon, lat)` 0–1. Devuelve los grados.
 */
export const sesgoNubesSubida = (muestras: {t: number; tierra: THREE.Object3D}[], s0: number, relevo: ReturnType<typeof camaraDelMapa>,
  aspecto: number, fOptico: number, cIns: {pos: THREE.Vector3; mira: THREE.Vector3; baja: number; vfov: number}, proa: boolean,
  sentido: number, nube: (lon: number, lat: number) => number, tierraEn?: (t: number) => THREE.Object3D) => {
  let mejor = 0, nMejor = -1;
  for (const sesgo of SESGOS_NUBES) {
    const perfil = {...GIRO_SUBIDA, sesgoRumbo: sesgo};
    if (sesgo && tierraEn && giroMaximoSubida(tierraEn, s0, relevo, aspecto, fOptico, cIns, proa, sentido, perfil) > 3.8) continue;
    const n = muestras.reduce((a, m) => a + fraccionNubeVista(camaraSubida(m.t, s0, relevo, m.tierra.matrixWorld, aspecto, fOptico, cIns, proa, sentido, perfil),
      aspecto, m.tierra, nube), 0) / Math.max(1, muestras.length);
    // Solo se sesga si gana de verdad (un 30 % más de nube y al menos 3 puntos): si no, el giro de siempre.
    if (sesgo === 0 ? n > nMejor : n > nMejor * 1.3 && n > nMejor + 0.03) { mejor = sesgo; nMejor = n; }
  }
  return mejor;
};
/**
 * Sentido del giro de la subida (13-11, velo de t39–39,5): del mapa (que mira al sitio) a la nave hay ~180° de giro, y por
 * el lado corto en Necoclí la cámara barría mar abierto vacío (tierra 0–13 % del cuadro) antes de que entraran las nubes:
 * un plano gris y plano. Como en una transmisión real, la cámara gira por donde sigue viendo tierra (costa, relieve).
 * `muestras`: la Tierra (Object3D colocado) en los instantes que se comparan. Devuelve +1 o −1.
 */
export const sentidoGiroSubida = (muestras: {t: number; tierra: THREE.Object3D}[], s0: number, relevo: ReturnType<typeof camaraDelMapa>,
  aspecto: number, fOptico: number, cIns: {pos: THREE.Vector3; mira: THREE.Vector3; baja: number; vfov: number}, proa: boolean,
  esTierra: (lon: number, lat: number) => boolean) => {
  const suma = (sentido: number) => muestras.reduce((a, m) => a + fraccionTierraVista(
    camaraSubida(m.t, s0, relevo, m.tierra.matrixWorld, aspecto, fOptico, cIns, proa, sentido), aspecto, m.tierra, esTierra), 0);
  return suma(-1) > suma(1) + 1e-6 ? -1 : 1;
};
