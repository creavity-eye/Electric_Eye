// Capa de MapLibre con los ataques en 3D (elementos 'ataque' del proyecto): misiles balísticos y de crucero,
// intercepciones, impactos, el lanzamiento de Starship y la Cúpula de Hierro (src/efectos-ataque.ts).
// Es una capa propia (no la de las unidades, src/modelos3d.ts) para no tocar su luz ni su caché: comparte el contexto
// WebGL del mapa igual que aquella. Cada ataque se construye una vez en su marco local, en metros, anclado en su
// origen; por fotograma solo se recoloca respecto al origen de la capa y se anima con el tiempo del proyecto.
//
// Escala (docs/ESCALA-REAL.md): los vuelos van a escala real (alcance y apogeo en km) y los proyectiles, lanzadores y la
// misión Starship (vehículos y torre) también: miden lo que su ficha. El humo, el rastro y el resplandor de la cabeza
// conservan un tamaño legible (son el «icono» del misil a escala de país). Solo con la opción «piezas destacadas, no a
// escala» vuelven las exageraciones de antes (misil ≈ 6 % del alcance, Starship ×35 con mínimos en píxeles).
import {ALTO_MESA_PLATAFORMA, COHETES_CON_FORMA, construirCohete} from './espacio-infra/cohetes3d';
import type {CustomLayerInterface, Map as MapLibre} from 'maplibre-gl';
import {MercatorCoordinate} from 'maplibre-gl';
import * as THREE from 'three';
import {
  type Amenaza, azar, SOL_PARTICULAS, cupulaDeHierro, type Efecto, FOCO_PARTICULAS, impacto, intercepcion, MISILES_MOVIMIENTO, MISILES_PANTALLA, modeloTamir,
  PANTALLA, RESOLUCION, trayectoriaBalistica, trayectoriaCrucero, trayectoriaInterceptor, vueloMisil,
} from './efectos-ataque';
import {FUENTE_CIUDAD, hayCiudad3d} from './ciudad3d';
import {edificiosAlrededor} from './edificios-blanco';
import {elevacion, hayTerreno, versionTerreno} from './terreno-ciudad';
import {COMBATE, fijarGolpes, type Golpe} from './dano-ciudad';
import {solCiudad} from './sol-ciudad';
import {calidezPiezas, luzPiezas, marcarPiezas3d, solEnLugar} from './luz-piezas3d';
import {dirSol} from './claro-plataforma';
import {entornoCielo} from './entorno-cielo';
import {impactoUrbano, salvaUrbana, trayectoriaTerminal, type AmenazaUrbana} from './efectos-combate';
import {POS_SOL} from './estelas';
import {efectosVehiculoMision} from './efectos-lanzamiento';
import {EXAGERACION_LANZAMIENTO, type FaseOpcion, misionStarship, planMision, rumboLanzamiento} from './mision-starship';
import {inicioEspacio, PRELUDIO_ESPACIO} from './orbita-acople';
import {crearPieza, modeloPara} from './modelos3d';
import {piezaPorClave} from './catalogo3d';
import {ESCALA_PIEZAS} from './escala-estado';
import type {ElemAtaque, LonLat} from './proyecto';
import {anotar, medir} from './perfil';
import {situarCamara} from './camara-capa3d';
import {anotarSujeto} from './reel';
import {mayorDesplazamiento, proyectarMercator, registrarMovimiento} from './obturador';

export type Ataque3d = {e: ElemAtaque; op: number};

type Construido = {clave: string; ancla: MercatorCoordinate; metro: number; efecto: Efecto; usado: number; golpes: Golpe[];
  /** Cota del terreno en el ancla (m): el grupo del combate urbano se sube a ella. 0 sin relieve o fuera de la ciudad. */
  suelo: number;
  /** Versión del relieve con que se leyeron las cotas y los puntos leídos (lon, lat, cota): si al llegar el DEM fino cambian, se rehace. */
  vTerreno: number; muestras: [number, number, number][]; relieve: boolean};

/** Metros (x este, y norte) de un punto respecto al ancla, en su plano Mercator local. */
const local = (ancla: MercatorCoordinate, metro: number, p: LonLat) => {
  const c = MercatorCoordinate.fromLngLat({lng: p[0], lat: p[1]}, 0);
  return new THREE.Vector3((c.x - ancla.x) / metro, -(c.y - ancla.y) / metro, 0);
};

/**
 * Proyectil del catálogo 3D (Fateh-110/Kheibar, Shahed, Tomahawk…) con la pintura de su país, preparado como el cohete
 * genérico de vueloMisil: largo 1 sobre +y, la cola en y = 0 y el eje en z = 0. Null si no hay modelo o no existe.
 */
const proyectil = (e: ElemAtaque): THREE.Object3D | undefined => {
  if (!e.modelo) return undefined;
  const pieza = crearPieza(e.modelo, e.pais, e.color);
  if (!pieza) return undefined;
  const caja = new THREE.Box3().setFromObject(pieza);
  const largo = Math.max(1e-6, caja.max.y - caja.min.y);
  const g = new THREE.Group();
  pieza.position.set(-(caja.min.x + caja.max.x) / 2, -caja.min.y, -(caja.min.z + caja.max.z) / 2);
  g.add(pieza);
  g.scale.setScalar(1 / largo);
  const raiz = new THREE.Group();
  raiz.add(g);
  // Largo de la ficha (m): con él, vueloMisil lo dibuja a escala real (docs/ESCALA-REAL.md).
  const m = piezaPorClave(modeloPara(e.modelo))?.metros;
  if (m) raiz.userData.largoReal = m[0];
  return raiz;
};

// ── Combate urbano ──────────────────────────────────────────────────────────────────

/** Aún no hay teselas de edificios en el blanco: se espera a que lleguen (unos fotogramas) antes de construir el ataque. */
class Espera extends Error {}

/** Punto de impacto (metros respecto al ancla), altura sobre la calle y cota absoluta del suelo bajo el edificio (m). */
type Ajuste = {x: number; y: number; alto: number; suelo: number};

const hashTexto = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

/** Longitud/latitud de un punto local (metros respecto al ancla). */
const aLonLat = (ancla: MercatorCoordinate, metro: number, p: THREE.Vector3) =>
  new MercatorCoordinate(ancla.x + p.x * metro, ancla.y - p.y * metro, 0).toLngLat();

/**
 * Lleva el blanco al edificio más cercano de las teselas z14 alrededor (capa building de OpenMapTiles, a menos de 120 m): el punto
 * de la fachada más próximo, con la altura del impacto sobre la calle según el alto del edificio (un tejado bajo, a su borde; una
 * torre, a ~60 % de su altura). Sin edificios cerca o sin ciudad 3D, el punto tal cual y una altura de 3–4 plantas. Si la fuente
 * de edificios existe pero aún no tiene datos, lanza Espera.
 */
const ajustarAEdificio = (map: MapLibre, ancla: MercatorCoordinate, metro: number, p: THREE.Vector3, semilla: number,
  cota: (x: number, y: number) => number): Ajuste => {
  // Con relieve 3D, la cota del suelo (`cota`, m sobre el mar): la del punto o, en un edificio, la más baja de su planta (donde
  // lo apoya src/ciudad-edificios3d.ts), para que el hueco del sombreador y la bola de fuego caigan en la misma fachada.
  const defecto = {x: p.x, y: p.y, alto: 11 + 9 * semilla, suelo: cota(p.x, p.y)};
  const fuente = map.getSource(FUENTE_CIUDAD) as {tiles?: string[]} | undefined;
  if (!fuente) return defecto;
  const ll0 = aLonLat(ancla, metro, p);
  // Los edificios de los DATOS (teselas z14 de la fuente alrededor del blanco, src/edificios-blanco.ts), no los de la vista:
  // así el edificio elegido no depende del encuadre ni del zoom del primer fotograma. Solo sin red (o sin plantilla aún),
  // lo cargado en el mapa, como antes.
  const plantilla = fuente.tiles?.[0];
  if (!plantilla) throw new Espera();
  let fs: {properties: unknown; geometry: GeoJSON.Geometry}[];
  const datos = edificiosAlrededor(plantilla, ll0.lng, ll0.lat, 130);
  if (datos === 'esperar') throw new Espera();
  if (datos === 'error') {
    if (map.getZoom() < 12.5) return defecto;
    if (!map.isSourceLoaded(FUENTE_CIUDAD)) throw new Espera();
    fs = map.querySourceFeatures(FUENTE_CIUDAD, {sourceLayer: 'building'});
  } else fs = datos.map((d) => ({properties: d.props, geometry: d.geometry}));
  if (!fs.length) return defecto;
  const kx = 111320 * Math.cos((ll0.lat * Math.PI) / 180), ky = 110540;
  let mejor: {d: number; x: number; y: number; h: number; q: number[][]} | null = null;
  for (const f of fs) {
    const pr = f.properties as Record<string, unknown>;
    if (pr.hide_3d === true || pr.hide_3d === 'true') continue;
    if ((Number(pr.render_min_height ?? pr.min_height ?? 0) || 0) > 2) continue;
    const h = Number(pr.render_height ?? pr.height ?? 0) || 0;
    const g = f.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon;
    const anillos = g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map((c) => c[0]) : [];
    for (const anillo of anillos) {
      if (!anillo || anillo.length < 4) continue;
      const q = anillo.map(([lo, la]) => [(lo - ll0.lng) * kx, (la - ll0.lat) * ky]);
      let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity, cx = 0, cy = 0;
      for (const [x, y] of q) {
        minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y);
        cx += x; cy += y;
      }
      if (minx > 130 || maxx < -130 || miny > 130 || maxy < -130) continue;
      cx /= q.length; cy /= q.length;
      let dMin = Infinity, bx = 0, by = 0, dentro = false;
      for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
        const [x1, y1] = q[j], [x2, y2] = q[i];
        if ((y1 > 0) !== (y2 > 0) && x1 + ((0 - y1) * (x2 - x1)) / (y2 - y1) > 0) dentro = !dentro;
        const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
        const u = l2 > 0 ? Math.max(0, Math.min(1, ((0 - x1) * dx + (0 - y1) * dy) / l2)) : 0;
        const px = x1 + u * dx, py = y1 + u * dy, d = Math.hypot(px, py);
        if (d < dMin) {
          dMin = d; bx = px; by = py;
        }
      }
      // El de menor distancia al blanco (dentro de la huella cuenta como 0); a igualdad, el más alto.
      const d = dentro ? 0 : dMin;
      if (d > 120) continue;
      if (!mejor || d < mejor.d - 4 || (Math.abs(d - mejor.d) <= 4 && h > mejor.h)) {
        // Punto de la fachada, 0,6 m hacia fuera del centro del edificio.
        const ox = bx - cx, oy = by - cy, ol = Math.hypot(ox, oy) || 1;
        mejor = {d, x: bx + (ox / ol) * 0.6, y: by + (oy / ol) * 0.6, h, q};
      }
    }
  }
  if (!mejor) return defecto;
  const h = mejor.h > 0 ? mejor.h : 12;
  const alto = h <= 14 ? Math.max(3.5, h * 0.72) : Math.min(60, Math.max(8, h * 0.6));
  // La cota: la más baja de la planta (hasta 8 vértices y el punto de la fachada).
  let suelo = Infinity;
  if (hayTerreno(map)) {
    const paso = Math.max(1, Math.floor(mejor.q.length / 8));
    for (let i = 0; i < mejor.q.length; i += paso) suelo = Math.min(suelo, cota(p.x + mejor.q[i][0], p.y + mejor.q[i][1]));
  }
  suelo = Math.min(suelo, cota(p.x + mejor.x, p.y + mejor.y));
  // De metros respecto al blanco (ll0) a metros respecto al ancla.
  return {x: p.x + mejor.x, y: p.y + mejor.y, alto, suelo};
};

/**
 * Construye un ataque de combate urbano (ciudad = true), en metros reales con el ancla en el blanco; null si no aplica.
 * Con relieve 3D el grupo entero se sube a la cota del ancla (`suelo`, en la capa) y aquí cada punto lleva su desnivel
 * respecto a ella: la fachada de un edificio en cuesta, la batería en otra loma.
 */
const construirCiudad = (e: ElemAtaque, ancla: MercatorCoordinate, metro: number, ajustar: (p: THREE.Vector3, k: number) => Ajuste,
  cota: (x: number, y: number) => number, suelo: number, golpes: Golpe[]): Efecto | null => {
  if (e.modo === 'lanzamiento') return null;
  const O = local(ancla, metro, e.origen);
  const D = new THREE.Vector3();
  /** Desnivel (m) de un ajuste respecto al ancla. */
  const dz = (a: Ajuste) => a.suelo - suelo;
  const tam = Math.max(0.2, e.tamano || 1);
  const radio = Math.max(6, e.radio ?? 28 * tam);
  const viento = (((e.viento ?? 70) % 360) * Math.PI) / 180;
  const largoMisil = 30 * tam; // 10 m reales, exagerados ×3 para que se lea (como las unidades 3D)
  const dur = Math.max(1, e.duracion || 7);
  const inicio = e.desde;
  const alcance = Math.max(1000, O.distanceTo(D));
  const haciaO = O.clone().setZ(0);
  if (haciaO.lengthSq() < 1) haciaO.set(-1, -0.4, 0);
  haciaO.normalize();
  const perp = new THREE.Vector3(-haciaO.y, haciaO.x, 0);
  const efectos: Efecto[] = [];
  let nGolpe = 0;
  const golpe = (a: Ajuste, t0: number): Golpe => {
    const ll = aLonLat(ancla, metro, new THREE.Vector3(a.x, a.y, 0));
    const g: Golpe = {id: `${e.id}#${nGolpe}`, lng: ll.lng, lat: ll.lat, t0, radio, alto: a.alto, suelo: a.suelo, viento,
      semilla: hashTexto(`${e.id}/${nGolpe}`)};
    nGolpe++;
    golpes.push(g);
    return g;
  };
  const defensa = e.defensa ? local(ancla, metro, e.defensa) : D.clone().addScaledVector(perp, 1000).addScaledVector(haciaO, -150);
  defensa.z = cota(defensa.x, defensa.y) - suelo;
  switch (e.modo) {
    case 'impacto': {
      const a = ajustar(D, 0);
      efectos.push(impactoUrbano(golpe(a, inicio), new THREE.Vector3(a.x, a.y, dz(a))));
      break;
    }
    case 'crucero':
    case 'balistico': {
      const crucero = e.modo === 'crucero';
      const a = ajustar(D, 0);
      const fin = new THREE.Vector3(a.x, a.y, dz(a) + a.alto);
      const largo = Math.min(alcance, (crucero ? 240 : 560) * dur);
      const tr = trayectoriaTerminal(fin, haciaO, largo, crucero ? fin.z + 70 : largo * 0.6, crucero);
      efectos.push(vueloMisil({trayectoria: tr, inicio, duracion: dur, papel: 'ataque', escala: largoMisil, bloque: e.color,
        vidaHumo: Math.max(5, dur * 0.9), modelo: proyectil(e), arco: 0}));
      efectos.push(impactoUrbano(golpe(a, inicio + dur), new THREE.Vector3(a.x, a.y, dz(a))));
      break;
    }
    case 'interceptado': {
      const fin = new THREE.Vector3(D.x, D.y, 20);
      const largo = Math.min(alcance, 560 * dur);
      const tr = trayectoriaTerminal(fin, haciaO, largo, largo * 0.6, false);
      const f = 0.62;
      const enc = tr(f);
      const vuelo = Math.max(1.5, dur * 0.3);
      efectos.push(vueloMisil({trayectoria: tr, inicio, duracion: dur, fin: f, papel: 'ataque', escala: largoMisil, bloque: e.color,
        vidaHumo: Math.max(5, dur * 0.9), modelo: proyectil(e)}));
      efectos.push(vueloMisil({trayectoria: trayectoriaInterceptor(defensa, new THREE.Vector3(0, 0, 1), enc),
        inicio: inicio + f * dur - vuelo, duracion: vuelo, papel: 'defensa', escala: largoMisil * 0.8, modelo: modeloTamir(),
        vidaHumo: 5}));
      efectos.push(intercepcion(enc, inicio + f * dur, largoMisil * 1.3));
      break;
    }
    default: {
      // 'cupula': salva de n cohetes en abanico contra una batería; uno de cada cinco se queda sin interceptar y cae en la ciudad.
      const n = Math.min(12, Math.max(1, Math.round(e.cantidad ?? 6)));
      const largo = Math.min(alcance, 560 * dur);
      const amenazas: AmenazaUrbana[] = Array.from({length: n}, (_, i) => {
        const k = n > 1 ? i / (n - 1) - 0.5 : 0;
        const objetivo = D.clone().addScaledVector(perp, k * 520 + 55 * Math.sin(i * 1.7)).addScaledVector(haciaO, Math.cos(i * 1.3) * 110);
        const cae = n >= 4 && i % 5 === 4;
        const a = cae ? ajustar(objetivo, i + 1) : {x: objetivo.x, y: objetivo.y, alto: 0, suelo: cota(objetivo.x, objetivo.y)};
        const fin = new THREE.Vector3(a.x, a.y, dz(a) + a.alto);
        // Abanico: los cohetes entran desde rumbos algo distintos (±12°), así los trazos se cruzan sobre la ciudad.
        const rumbo = haciaO.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), k * 0.42).normalize();
        const salida = inicio + (i / n) * dur * 0.25;
        const d = dur * (0.95 + 0.05 * Math.sin(i * 2.3));
        const encuentro = inicio + dur * 0.74 + i * 0.1;
        const l = largo * (0.9 + 0.2 * azar(i, 9));
        return {trayectoria: trayectoriaTerminal(fin, rumbo, l, l * 0.6, false), inicio: salida, duracion: d,
          intercepta: cae ? null : Math.min(0.9, (encuentro - salida) / d),
          ...(cae ? {golpe: golpe(a, salida + d), en: new THREE.Vector3(a.x, a.y, dz(a))} : {})};
      });
      efectos.push(salvaUrbana({sistema: e.sistema === 'patriot' ? 'patriot' : 'cupula', bateria: defensa, amenazas,
        escalaMisil: largoMisil, bloque: e.color, vueloInterceptor: Math.max(1.5, dur * 0.22)}));
    }
  }
  const grupo = new THREE.Group();
  for (const x of efectos) grupo.add(x.grupo);
  return {grupo, actualizar: (t) => efectos.forEach((x) => x.actualizar(t)), liberar: () => efectos.forEach((x) => x.liberar())};
};

/** Construye el efecto de un ataque en metros, con el origen del ataque en (0, 0, 0). */
const construir = (e: ElemAtaque, ancla: MercatorCoordinate, metro: number, cota: (x: number, y: number) => number = () => 0): Efecto => {
  const O = new THREE.Vector3();
  const D = local(ancla, metro, e.destino);
  const alcance = Math.max(1000, O.distanceTo(D));
  const tam = Math.max(0.2, e.tamano || 1);
  // Largo del misil en el mapa: 6 % del alcance. Un ataque se encuadra con el alcance ocupando media pantalla o más,
  // así que el misil mide 40–70 px como las unidades 3D (un balístico sobre 1.300 km: 80 km; un Qassam sobre 20 km: 1,2 km).
  const largo = alcance * 0.06 * tam;
  const apogeo = (e.apogeoKm ?? Math.min(300, alcance / 4000)) * 1000;
  const inicio = e.desde;
  const dur = Math.max(0.5, e.duracion || 8);
  const efectos: Efecto[] = [];
  const perpendicular = new THREE.Vector3(-(D.y - O.y), D.x - O.x, 0).normalize();
  const defensa = e.defensa ? local(ancla, metro, e.defensa)
    : D.clone().addScaledVector(perpendicular, alcance * 0.12).addScaledVector(D.clone().normalize(), -alcance * 0.05);
  // Con relieve 3D, origen, blanco y batería a la cota del terreno (Teherán está a ~1.200 m: el impacto quedaba bajo el suelo).
  // El lanzamiento de Starship lleva su propia geometría sobre la plataforma.
  if (e.modo !== 'lanzamiento') {
    O.z = cota(O.x, O.y);
    D.z = cota(D.x, D.y);
    defensa.z = cota(defensa.x, defensa.y);
  }
  switch (e.modo) {
    case 'impacto':
      efectos.push(impacto(D, inicio, 6000 * tam));
      break;
    case 'crucero': {
      const puntos = [O, ...(e.paso ?? []).map((p) => local(ancla, metro, p)), D];
      const altura = Math.max(largo * 0.35, 300);
      efectos.push(vueloMisil({trayectoria: trayectoriaCrucero(puntos, altura, altura * 4), inicio, duracion: dur, papel: 'ataque',
        escala: largo, bloque: e.color, vidaHumo: Math.max(4, dur * 0.5), modelo: proyectil(e)}));
      efectos.push(impacto(D, inicio + dur, largo * 1.5));
      break;
    }
    case 'interceptado': {
      const tr = trayectoriaBalistica(O, D, apogeo);
      const f = 0.72;
      const enc = tr(f);
      const vuelo = Math.max(1.2, dur * 0.3);
      efectos.push(vueloMisil({trayectoria: tr, inicio, duracion: dur, fin: f, papel: 'ataque', escala: largo, bloque: e.color,
        vidaHumo: Math.max(4, dur * 0.6), modelo: proyectil(e)}));
      efectos.push(vueloMisil({trayectoria: trayectoriaInterceptor(defensa, new THREE.Vector3(0, 0, 1), enc),
        inicio: inicio + f * dur - vuelo, duracion: vuelo, papel: 'defensa', escala: largo * 0.8, modelo: modeloTamir(),
        vidaHumo: Math.max(3, dur * 0.4)}));
      efectos.push(intercepcion(enc, inicio + f * dur, largo * 0.8, D.z));
      break;
    }
    case 'lanzamiento': {
      // Misión completa (src/mision-starship.ts): la traza sigue la Tierra real desde el origen con el rumbo al destino.
      const rumbo = rumboLanzamiento(e.origen, e.destino);
      // Escala real por defecto (1 m de mapa por metro de cohete); ×35 solo con piezas «destacadas, no a escala».
      // Otro cohete (infraestructura espacial, src/espacio-infra/cohetes3d.ts): su modelo a escala real en la misma misión,
      // sin la torre de captura de Starship (la plataforma y la torre de su puerto van como piezas aparte).
      const cohete = e.vehiculo && e.vehiculo !== 'starship' ? COHETES_CON_FORMA.find((c) => c.clave === e.vehiculo) : undefined;
      efectos.push(misionStarship({en: O, escala: ESCALA_PIEZAS.noAEscala ? EXAGERACION_LANZAMIENTO * tam : 1, inicio, rumbo, fases: e.fases, regreso: e.regreso,
        telemetria: e.telemetria, hitos: e.hitos, origen: e.origen, aMundo: (p) => local(ancla, metro, p),
        // Con llegada a órbita, la nave del mapa cede a la de la vista espacial al empezar la subida (una sola nave en cuadro).
        ...((e as {orbita?: unknown}).orbita ? {naveHasta: inicioEspacio(planMision(e.fases as FaseOpcion[] | undefined).en.orbita) - PRELUDIO_ESPACIO} : {}),
        ...(cohete ? {vehiculo: construirCohete(cohete), nombreVehiculo: {es: cohete.es, en: cohete.en}, torre: false, altoMesa: ALTO_MESA_PLATAFORMA,
          sinNubeSuelo: true} : {})}));
      // Su despegue real (nube del sistema de agua por el foso, polvo, tiempos del vehículo) y, en Falcon, el aterrizaje
      // del propulsor (src/efectos-lanzamiento.ts).
      if (cohete) {
        const plan = planMision(e.fases as FaseOpcion[] | undefined);
        efectos.push(...efectosVehiculoMision({vehiculo: cohete.clave, en: O, escala: ESCALA_PIEZAS.noAEscala ? EXAGERACION_LANZAMIENTO * tam : 1,
          inicio, despegueEn: plan.en.despegue, regresoEn: plan.activas.has('regreso') ? plan.en.regreso : undefined, rumbo, regreso: e.regreso}));
      }
      break;
    }
    case 'cupula': {
      const n = Math.min(12, Math.max(1, Math.round(e.cantidad ?? 6)));
      const dir = D.clone().sub(O).normalize();
      const amenazas: Amenaza[] = Array.from({length: n}, (_, i) => {
        const k = n > 1 ? i / (n - 1) - 0.5 : 0;
        const desde = O.clone().addScaledVector(perpendicular, k * alcance * 0.18).addScaledVector(dir, Math.sin(i * 2.1) * alcance * 0.03);
        const hasta = D.clone().addScaledVector(perpendicular, (k * 0.25 + 0.05 * Math.sin(i * 1.7)) * alcance)
          .addScaledVector(dir, Math.cos(i * 1.3) * alcance * 0.05);
        const salida = inicio + (i / n) * dur * 0.2;
        const d = dur * (0.95 + 0.05 * Math.sin(i * 2.3));
        // Una de cada cinco se queda corta y cae en descampado, antes del blanco: no se intercepta.
        const cae = n >= 4 && i % 5 === 4;
        if (cae) hasta.addScaledVector(dir, -alcance * 0.3);
        const encuentro = inicio + dur * 0.78 + i * 0.12;
        return {desde, hasta, apogeo: apogeo * (0.9 + 0.2 * Math.sin(i * 3.1)), inicio: salida, duracion: d,
          intercepta: cae ? null : Math.min(0.9, (encuentro - salida) / d)};
      });
      efectos.push(cupulaDeHierro({en: defensa, escalaPiezas: Math.max(20, alcance * 0.004) * tam, escalaMisil: alcance * 0.045 * tam,
        amenazas, bloque: e.color, vueloInterceptor: Math.max(1.2, dur * 0.18), separacion: alcance * 0.0006}));
      break;
    }
    default: {
      // 'balistico'
      efectos.push(vueloMisil({trayectoria: trayectoriaBalistica(O, D, apogeo), inicio, duracion: dur, papel: 'ataque', escala: largo,
        bloque: e.color, vidaHumo: Math.max(4, dur * 0.6), modelo: proyectil(e)}));
      efectos.push(impacto(D, inicio + dur, largo * 1.5));
    }
  }
  const grupo = new THREE.Group();
  for (const x of efectos) grupo.add(x.grupo);
  return {grupo, actualizar: (t) => efectos.forEach((x) => x.actualizar(t)), liberar: () => efectos.forEach((x) => x.liberar())};
};

/** Lo que obliga a reconstruir un ataque: su geometría y su tiempo (el color y la opacidad no). */
const claveDe = (e: ElemAtaque) => JSON.stringify([e.id, e.modo, e.origen, e.destino, e.color, e.duracion, e.apogeoKm, e.paso,
  e.defensa, e.cantidad, e.tamano, e.desde, e.modelo, e.pais, e.fases, e.regreso, e.telemetria, e.hitos, e.ciudad, e.radio, e.viento, e.sistema]);

class CapaAtaques implements CustomLayerInterface {
  id = 'mm-ataques-3d';
  type = 'custom' as const;
  renderingMode = '3d' as const;
  private map!: MapLibre;
  private renderer: THREE.WebGLRenderer | null = null;
  private gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  private camara = new THREE.Camera();
  /** Matriz completa de MapLibre en el marco local (proyección × vista × origen): de mundo local a recorte. */
  private total = new THREE.Matrix4();
  private escena = new THREE.Scene();
  private hechos = new Map<string, Construido>();
  private esperas = new Map<string, number>();
  private fotograma = 0;
  datos: Ataque3d[] = [];
  tiempo = 0;
  /** Claves de los misiles en pantalla anotados como sujetos (src/reel.ts, anotarSujeto), por orden del fotograma. */
  private clavesMisil: object[] = [];

  private cielo = new THREE.HemisphereLight('#B9CCE4', '#4E5248', 1.35);
  private sol = new THREE.DirectionalLight('#FFF1DE', 2.3);
  constructor() {
    // Misma luz que la capa de las unidades: cielo suave y sol fijo del sureste.
    // Relleno de cielo frío (azulado) y suelo oscuro; el calor solo en el sol directo: con la hora dorada del etalonaje el
    // acero, los tanques y la losa salían beige-rosados enteros (crítico 11-11); así el acero se lee gris en sombra.
    // Con el sol bajo (src/luz-piezas3d.ts) el sol se calienta y el cielo se enfría en render().
    this.escena.add(this.cielo);
    this.sol.position.copy(POS_SOL);
    this.escena.add(this.sol, this.sol.target);
  }

  onAdd(map: MapLibre, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    if (!this.renderer || this.gl !== gl) {
      this.renderer?.dispose();
      this.renderer = new THREE.WebGLRenderer({canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true});
      this.renderer.autoClear = false;
      this.gl = gl;
    }
  }

  onRemove() {
    for (const k of [...this.hechos.keys()]) this.soltar(k);
    this.renderer?.renderLists.dispose();
  }

  private soltar(clave: string) {
    const h = this.hechos.get(clave);
    if (!h) return;
    this.escena.remove(h.efecto.grupo);
    h.efecto.liberar();
    this.hechos.delete(clave);
  }


  /**
   * El ataque ya construido (o lo construye). Null mientras esperan las teselas de edificios de un combate urbano. Se llama
   * también desde fijarAtaques, antes del fotograma: los impactos que leen los edificios (src/dano-ciudad.ts) tienen que estar
   * al día cuando éstos se pintan, y su capa va antes que la de los ataques.
   */
  obtener(d: Ataque3d): Construido | null {
    const clave = medir('ataques.clave', () => claveDe(d.e));
    let h = this.hechos.get(clave);
    // Con relieve: si desde que se construyó llegó un DEM más fino y alguna cota leída cambió (> 0,5 m), se rehace.
    if (h && h.efecto && d.e.modo !== 'lanzamiento' && h.relieve !== hayTerreno(this.map)) {
      this.soltar(clave);
      h = undefined;
    } else if (h && h.muestras.length) {
      const v = versionTerreno(this.map);
      if (v !== h.vTerreno) {
        h.vTerreno = v;
        if (h.muestras.some(([lo, la, z]) => Math.abs(elevacion(this.map, lo, la) - z) > 0.5)) {
          this.soltar(clave);
          h = undefined;
        }
      }
    }
    if (h) return h;
    anotar('ataques.construir', 0);
    const a0 = performance.now();
    try {
      return this.construirNuevo(d, clave);
    } finally {
      anotar('ataques.construirMs', performance.now() - a0);
    }
  }

  private construirNuevo(d: Ataque3d, clave: string): Construido | null {
    let h: Construido | undefined;
    const ref = (e: ElemAtaque) => (e.ciudad && e.modo !== 'lanzamiento' ? e.destino : e.origen);
    const r = ref(d.e);
    const ancla = MercatorCoordinate.fromLngLat({lng: r[0], lat: r[1]}, 0);
    const metro = ancla.meterInMercatorCoordinateUnits();
    const golpes: Golpe[] = [];
    let efecto: Efecto | null = null;
    const muestras: [number, number, number][] = [];
    const relieve = hayTerreno(this.map);
    /** Cota del terreno (m) en un punto local; con relieve, apuntada para volver a leerla si llega un DEM más fino. */
    const cota = (x: number, y: number) => {
      if (!relieve) return 0;
      const ll = aLonLat(ancla, metro, new THREE.Vector3(x, y, 0));
      const z = elevacion(this.map, ll.lng, ll.lat);
      muestras.push([ll.lng, ll.lat, z]);
      return z;
    };
    let suelo = 0;
    if (d.e.ciudad && d.e.modo !== 'lanzamiento') {
      suelo = cota(0, 0);
      try {
        efecto = construirCiudad(d.e, ancla, metro, (p, k) => ajustarAEdificio(this.map, ancla, metro, p, hashTexto(`${d.e.id}/${k}`), cota),
          cota, suelo, golpes);
        this.esperas.delete(clave);
      } catch (x) {
        if (!(x instanceof Espera)) throw x;
        // Sin edificios cargados todavía: hasta ~600 fotogramas de espera (el mapa se mantiene «sucio» para que el render de
        // vídeo no dé el fotograma por bueno); pasado el plazo, se construye con las alturas por defecto.
        const n = (this.esperas.get(clave) ?? 0) + 1;
        this.esperas.set(clave, n);
        if (n < 600) {
          (this.map as unknown as {_sourcesDirty: boolean})._sourcesDirty = true;
          this.map.triggerRepaint();
          return null;
        }
        golpes.length = 0;
        efecto = construirCiudad(d.e, ancla, metro, (p, k) => ({x: p.x, y: p.y, alto: 11 + 9 * hashTexto(`${d.e.id}/${k}`),
          suelo: cota(p.x, p.y)}), cota, suelo, golpes);
      }
    }
    h = {clave, ancla, metro, efecto: efecto ?? construir(d.e, ancla, metro, cota), usado: 0, golpes, suelo, vTerreno: versionTerreno(this.map),
      muestras, relieve};
    this.hechos.set(clave, h);
    this.escena.add(h.efecto.grupo);
    return h;
  }

  /** Construye lo que falte y publica los impactos del fotograma (lo llama fijarAtaques antes de pintar). */
  sincronizar() {
    if (!this.map) return;
    const hs: Golpe[] = [];
    for (const d of this.datos) {
      if (d.op <= 0.3) continue;
      const h = this.obtener(d);
      if (h) hs.push(...h.golpes);
    }
    fijarGolpes(hs, this.tiempo);
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, opciones: {defaultProjectionData: {mainMatrix: ArrayLike<number>}}) {
    if (!this.renderer) return;
    const visibles = this.datos.filter((d) => d.op > 0.01);
    for (const h of this.hechos.values()) h.efecto.grupo.visible = false;
    if (!visibles.length) {
      fijarGolpes([], this.tiempo);
      this.anotarMisiles([]);
      return;
    }
    this.fotograma++;
    // Reflejos del cielo de la escena (src/entorno-cielo.ts): sol en la dirección de la luz de la capa, PMREM una vez.
    if (!this.escena.environment) {
      const d = POS_SOL.clone().normalize();
      const az = (Math.atan2(d.x, d.y) * 180) / Math.PI, el = (Math.asin(d.z) * 180) / Math.PI;
      this.escena.environment = entornoCielo(this.renderer, az, el);
      this.escena.environmentIntensity = 0.55;
    }
    // Marco común: el origen del primer ataque o, en un combate urbano, su blanco (medidas reales cerca de él).
    const ref = (e: ElemAtaque) => (e.ciudad && e.modo !== 'lanzamiento' ? e.destino : e.origen);
    const o = MercatorCoordinate.fromLngLat({lng: ref(visibles[0].e)[0], lat: ref(visibles[0].e)[1]}, 0);
    // Cámara real (src/camara-capa3d.ts): el ojo del sombreador en su sitio, no en el origen local del marco. Con la vista en
    // la identidad, el especular y el Fresnel de la torre, la pila y los misiles (MeshStandardMaterial), el borde blando de
    // las estelas (vV = −mv) y la cara de la llama (src/llama-incandescente.ts) miraban hacia el pie del primer ataque.
    // `this.total` (proyección × vista × marco) es lo que leen PANTALLA y el foco de las partículas.
    PANTALLA.marco.makeTranslation(o.x, o.y, 0).scale(new THREE.Vector3(1, -1, 1));
    this.total.fromArray(Array.from(opciones.defaultProjectionData.mainMatrix)).multiply(PANTALLA.marco);
    situarCamara(this.camara, this.total, 'ataques');
    let primero: Construido | null = null;
    const activos: [Construido, Ataque3d][] = [];
    for (const d of visibles) {
      const clave = claveDe(d.e);
      const h = this.obtener(d);
      if (!h) continue;
      h.usado = this.fotograma;
      const g = h.efecto.grupo;
      g.position.set(h.ancla.x - o.x, -(h.ancla.y - o.y), h.suelo * h.metro);
      g.scale.setScalar(h.metro);
      g.updateMatrixWorld(true);
      activos.push([h, d]);
      primero ??= h;
    }
    // Ataques que ya no están en el proyecto (editados o borrados): fuera de la GPU.
    for (const [k, h] of this.hechos) if (h.usado !== this.fotograma) this.soltar(k);
    // Primero la medida de la pantalla (foco de las partículas y proyección): los efectos la usan al animarse para
    // dar a la cabeza, la estela y los estallidos un tamaño mínimo en píxeles.
    if (primero) this.fijarFoco(primero);
    RESOLUCION.value.set(this.gl!.drawingBufferWidth, this.gl!.drawingBufferHeight);
    PANTALLA.matriz.copy(this.total);
    PANTALLA.activa = true;
    // Sol real del sitio en los estilos de foto (src/luz-piezas3d.ts, solEnLugar): el mismo que sombrea el relieve de la foto
    // y proyecta las sombras de la plataforma (src/plataforma-terreno.ts); la cara iluminada de la torre y su sombra en el
    // suelo cuadran (auditor 13-11). En los demás estilos, el sol fijo de las fichas.
    const sr = solEnLugar(ref(visibles[0].e)[1]);
    const solReal = sr ? new THREE.Vector3(...dirSol(sr.azimut, sr.elevacion)) : null;
    this.sol.position.copy(solReal ?? POS_SOL);
    // Sol del sombreado de las bocanadas: el de la ciudad 3D (según la hora) a escala de calle; si no, el fijo de las fichas.
    // De noche apenas hay sombreado de sol (el humo lo tiñe el fuego).
    if (hayCiudad3d(this.map) && this.map.getZoom() >= 13) {
      const az = (solCiudad.azimut * Math.PI) / 180, el = (Math.max(4, solCiudad.elevacion) * Math.PI) / 180;
      SOL_PARTICULAS.value.set(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el), COMBATE.noche ? 0.3 : 1);
    } else {
      const s = solReal ?? POS_SOL.clone().normalize();
      SOL_PARTICULAS.value.set(s.x, s.y, s.z, 1);
    }
    // Cámara de seguimiento (src/camara.ts): mira a un punto en el aire, no al suelo.
    PANTALLA.seguir = this.map.getCenterElevation() > 50;
    fijarGolpes(activos.flatMap(([h, d]) => (d.op > 0.3 ? h.golpes : [])), this.tiempo);
    MISILES_PANTALLA.length = 0;
    MISILES_MOVIMIENTO.length = 0;
    const misiles: {nombre: string; caja: [number, number, number, number]; traza: [number, number][]}[] = [];
    for (const [h, d] of activos) {
      const n0 = MISILES_PANTALLA.length;
      h.efecto.actualizar(this.tiempo);
      // El fundido del elemento: casi fuera, se quita (los efectos ya se encienden y apagan solos en su tiempo).
      h.efecto.grupo.visible = d.op > 0.3;
      if (h.efecto.grupo.visible) for (const m of MISILES_PANTALLA.slice(n0)) misiles.push({...m, nombre: `${m.nombre} · ${d.e.nombre}`});
    }
    this.anotarMisiles(misiles);
    // Obturador (src/obturador.ts): la cabeza de cada misil en vuelo, proyectada con la cámara de los dos extremos de la
    // exposición (marco de la capa → mercator con PANTALLA.marco, como la misión).
    const vuelos = MISILES_MOVIMIENTO.map((m) => ({pos: m.pos, M: new THREE.Matrix4().multiplyMatrices(PANTALLA.marco, m.mundo)}));
    registrarMovimiento(this, 'misiles', vuelos.length ? (c) => {
      if (!c.M0 || !c.M1) return 0;
      const pares: [[number, number] | null, [number, number] | null][] = [];
      for (const v of vuelos) {
        const a = v.pos(c.t0), b = v.pos(c.t1);
        if (!a || !b) continue;
        a.applyMatrix4(v.M); b.applyMatrix4(v.M);
        pares.push([proyectarMercator(c.M0, a.x, a.y, a.z, c.ancho, c.alto), proyectarMercator(c.M1, b.x, b.y, b.z, c.ancho, c.alto)]);
      }
      return mayorDesplazamiento(pares, c.ancho, c.alto);
    } : null, this.tiempo);
    PANTALLA.activa = false;
    PANTALLA.seguir = false;
    const luz = luzPiezas(calidezPiezas());
    this.sol.color.copy(luz.sol); this.sol.intensity = luz.intSol;
    this.cielo.color.copy(luz.cielo); this.cielo.groundColor.copy(luz.suelo); this.cielo.intensity = luz.intCielo;
    this.renderer.resetState();
    this.renderer.render(this.escena, this.camara);
    marcarPiezas3d(this.renderer, this.escena, this.camara);
    this.renderer.resetState();
  }

  /**
   * Misiles en vuelo como sujetos del fotograma (src/reel.ts, anotarSujeto): la caja de la cabeza y el arco dibujado hasta
   * ella. El crítico mide en ese trazo si se separa del fondo (execution/critico_video.py, contraste_trazas) y ningún título
   * tapa la cabeza. Los de este fotograma reemplazan a los del anterior (claves por orden; las que sobran se borran).
   */
  private anotarMisiles(misiles: {nombre: string; caja: [number, number, number, number]; traza: [number, number][]}[]) {
    misiles.forEach((m, i) => anotarSujeto(this.clavesMisil[i] ??= {}, m.nombre, m.caja, this.tiempo, m.traza));
    for (const k of this.clavesMisil.slice(misiles.length)) anotarSujeto(k, '', null, this.tiempo);
    this.clavesMisil.length = misiles.length;
  }

  /**
   * Píxeles por metro a distancia 1 para las partículas (gl_PointSize = tamaño · foco / w): se mide proyectando un
   * segmento de 1 km paralelo a la pantalla (perpendicular al rumbo de la cámara) en el ancla del primer ataque.
   */
  private fijarFoco(h: Construido) {
    const m = new THREE.Matrix4().multiplyMatrices(this.total, h.efecto.grupo.matrixWorld);
    const b = (this.map.getBearing() * Math.PI) / 180;
    const L = 1000;
    // Se mide en el centro de la vista (con su elevación), no en el ancla: con la cámara de seguimiento sobre el Índico
    // el ancla (Starbase) queda a miles de km, casi en el horizonte, y la medida salía absurda (llamas y halos
    // gigantes); y si quedaba detrás de la cámara, se quedaba la del fotograma anterior.
    const cen = this.map.getCenter();
    const mc = MercatorCoordinate.fromLngLat(cen, this.map.getCenterElevation());
    const p0 = new THREE.Vector3((mc.x - h.ancla.x) / h.metro, -(mc.y - h.ancla.y) / h.metro, mc.z / h.metro);
    const a = new THREE.Vector4(p0.x, p0.y, p0.z, 1).applyMatrix4(m);
    const c = new THREE.Vector4(p0.x + Math.cos(b) * L, p0.y - Math.sin(b) * L, p0.z, 1).applyMatrix4(m);
    const gl = this.gl!;
    const dx = (c.x / c.w - a.x / a.w) * gl.drawingBufferWidth / 2;
    const dy = (c.y / c.w - a.y / a.w) * gl.drawingBufferHeight / 2;
    const px = Math.hypot(dx, dy);
    if (Number.isFinite(px) && px > 0 && a.w > 0) FOCO_PARTICULAS.value = (px * a.w) / L;
  }
}

const capas = new WeakMap<MapLibre, CapaAtaques>();

/** Pone los ataques del fotograma (crea la capa la primera vez, o tras un cambio de estilo). */
export const fijarAtaques = (map: MapLibre, datos: Ataque3d[], t: number) => {
  if (!datos.length) fijarGolpes([], t); // sin ataques en pantalla, sin daño en los edificios
  let capa = capas.get(map);
  if (!capa) {
    if (!datos.length) return;
    capa = new CapaAtaques();
    capas.set(map, capa);
  }
  if (!map.getLayer(capa.id)) {
    if (!datos.length) return;
    // Con las unidades 3D: encima de los rótulos del mapa y debajo de las etiquetas y los textos de la historia.
    const antes = ['mm-columnas', 'mm-fichas-sombra', 'mm-fichas', 'mm-pins-papel', 'mm-textos'].find((id) => map.getLayer(id));
    map.addLayer(capa, antes);
  }
  capa.datos = datos;
  capa.tiempo = t;
  capa.sincronizar();
  map.triggerRepaint();
};
