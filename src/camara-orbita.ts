// Cámara de la vista espacial (src/vista-espacial.ts) en metros: sin estado ni más dependencias que three, para probarla
// en node (scripts/prueba-encuadre-orbita.mjs: la nave siempre en cuadro, el objetivo a la vista, sin saltos ni cuadros
// vacíos y la pareja acoplada bajo los rótulos). Marco: +X sentido de la marcha, +Y arriba, objetivo con su puerto en el
// origen y el cuerpo hacia −X; la nave llega desde +X (su centro en d + L/2).
import * as THREE from 'three';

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
export const camaraOrbita = (u: number, d: number, radial: number, aspecto: number, largoObj: number, L: number, radioObj = 20) => {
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
  const delante = Math.min(Math.max(d, 0) * 0.5, 150);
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
  const k = kPer < 1 ? kPer : kLat;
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
  return {pos: pivote.add(dir.multiplyScalar(largo)), mira, baja: a.baja + (b.baja - a.baja) * k, vfov: vfovA + (vfovB - vfovA) * kCampo, centroNave};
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
