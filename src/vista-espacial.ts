// Vista espacial de la misión de Starship cuando llega a órbita (CONCEPTO): la Tierra curva con su atmósfera, el negro
// del espacio con estrellas, el Sol, y el encuentro y acoplamiento con otra nave por fases (src/orbita-acople.ts).
// Se pinta a cuadro completo en el overlay (pintarOverlay: vista previa y vídeo, el mismo fotograma), con los textos
// del proyecto (título, fuente) encima. Todo a escala real: la Tierra en km (radio 6371) y las naves en metros, en dos
// pasadas con la misma orientación de cámara; lo lejano se señala con un marcador de pantalla, nunca se agranda.
// La Tierra lleva las costas reales (public/data/paises-50m.geojson, Natural Earth) bajo la traza real del lanzamiento.
// Punto de enganche para la base espacial (rama espacio-base) y las estaciones reales (rama espacio-estaciones):
// registrarModeloObjetivo(id, constructor) y registrarObjetivoAcople (src/orbita-acople.ts). Coexiste con el viaje al
// espacio de src/espacio (docs/ESPACIO.md): aquel es la escala de planetas (km); este, el primer plano de naves en metros.
import {mayorDesplazamiento} from './obturador.ts';
import {anotarSujeto, anotarTexto, type Caja, reservarZona, sitioEtiquetaMarcador, sujetosCapas} from './reel';
import * as THREE from 'three';
import {
  DISOLVER_ESPACIO, DISTANCIA_HITO, distanciaAcople, DURACION_ESPACIO, FASES_ACOPLE, PRELUDIO_ESPACIO, faseAcople, FUENTE_ACOPLE, inicioEspacio, MARCA_CONCEPTO,
  objetivoAcople, textoOrbitaEnIdioma, periodoOrbital, R_TIERRA_KM, ROTULOS, STARSHIP_M, TEXTOS_FASE, velocidadOrbital,
} from './orbita-acople';
import {HITOS_MISION, planMision, posicionMision, posicionNaveT, relojMision, velocidadNave, type FaseOpcion} from './mision-starship';
import {anchoReferencia, vistaEn} from './camara';
import {CREMA, FILO, tinta} from './lenguaje-grafico';
import {formatoNumero} from './cine-graficos';
import {fraccionCentroOptico} from '../servidor/reencuadre.mjs';
import {starship} from './modelos-nuevos';
import {ESTACIONES} from './estaciones-espaciales';
import {ALABEO_NAVE, bordeHaciaNave, camaraDelMapa, camaraOrbita, type OpcionesOrbita, camaraSubida, GIRO_SUBIDA, sentidoGiroSubida, camaraThree, ENLACE_INSERCION, FRACCION_VUELO, guinadaEn, LADO, orientarTierraEn, gananciaExposicionSol, adaptacionCamara, factorRelevo, correccionFotometro, objetivoFotometro, pesoFotometro, secanteFotometro, muSolMirado, solDeLaVista, solMapaEnTierra} from './camara-orbita';
import {solEnLugar} from './luz-piezas3d';
import {solMapa} from './sol-mapa';
import {esHiperreal, urlLuzRelieve} from './estilos';
import type {EstiloId} from './proyecto';
import {INICIO_FASE} from './orbita-acople';
import {PUERTO_ACOPLE_ISS} from './acople-iss';
import type {ElemAtaque, Proyecto} from './proyecto';
import {ACABADO_ORBITA, cargarDetalleMapa, cargarDetalleTierra, cargarTierraReal, crearTierraReal, type DetalleTierra, tierraRealLista} from './espacio/tierra-real';

export {FUENTE_ACOPLE};

import {orbitales, suave01, tramoEspacial, type ElemOrbital} from './orbita-tramo';

export {tramoEspacial};

/** ¿La toma del mapa vigente en t sigue a la nave (Keyframe.seguir 'starship')? */
const mapaSigueNave = (p: Proyecto, t: number) => {
  const k = [...(p.camara ?? [])].sort((a, b) => a.t - b.t).filter((x) => x.t <= t).at(-1);
  return k?.seguir === 'starship';
};

// ── Textura de la Tierra (costas reales) ────────────────────────────────────────────────────────────────────────

let texTierra: THREE.CanvasTexture | null = null;
let cargaTierra: Promise<void> | null = null;
const OCEANO = '#0B2C55';
/** Color de tierra por latitud (tundra, bosque, desierto subtropical, selva ecuatorial): aproximado, sin nubes. */
const colorTierra = (lat: number) => {
  const a = Math.abs(lat);
  if (a > 66) return '#D9E1E6';
  if (a > 52) return '#556B4A';
  if (a > 16 && a < 34) return '#A68D62';
  if (a <= 12) return '#2F5A2E';
  return '#5F7444';
};
/** Punto bajo la nave en el SECO (donde empieza la vista espacial) y rumbo de la marcha. */
const bajoLaNave = (e: ElemOrbital) => {
  const plan = planMision(e.fases as FaseOpcion[] | undefined);
  const rumbo = (Math.atan2(e.destino[0] - e.origen[0], e.destino[1] - e.origen[1]) * 180) / Math.PI;
  const seco = posicionMision(e.origen, rumbo, plan.en.orbita, e.fases as FaseOpcion[] | undefined, e.regreso ?? 'torre').nave;
  return {seco, rumbo, plan};
};
/** Teselas de detalle (alta resolución) bajo la órbita de cada lanzamiento, ya cargadas. */
const detallesListos = new Map<string, {grueso: DetalleTierra | null; fino: DetalleTierra | null; origen: DetalleTierra | null}>();
const claveDetalle = (e: ElemOrbital) => `${e.origen.join(',')}|${e.destino.join(',')}|${JSON.stringify(e.fases ?? null)}`;
/** Segundos de adaptación de la cámara (exposición y balance) tras el relevo del mapa, y cuánto más se abre al empezar. */
const ADAPTA_RELEVO = 2.2;
// 13-11 (medido con scripts/qa/critico-video.mjs --init y eeRelevoLuz, 16:9 t38–40): con la tesela del relevo hecha de
// la foto del mapa y su luz, niveles con punto negro 0,26 (quitan la neblina: p95−p5 t38,5/39/39,5 0,21/0,15/0,15 →
// 0,41/0,28/0,23) y exposición ×4,6 (iguala la luz del primer cuadro 3D a la del último del mapa: 0,280 → 0,298);
// con 0,18 o sin punto negro quedaba velo; con ×5,6 salto de luz (0,386). Desaturar con los niveles giraba el tono.
/**
 * `aire`: peso de la bruma de Bruneton sobre el suelo en el relevo (el resto entra en el vuelo hacia la nave);
 * `relieve`: opacidad de la luz del relieve del mapa en la tesela del relevo (la del mapa: OPACIDAD_LUZ.hiperreal);
 * `brillo`: destello del Sol en el mar en el relevo (sube a 1 con las nubes; con 1 y la exposición del relevo, QUEMADO).
 * `negro`: punto negro de los niveles de cámara en el relevo (quita la neblina; baja a 0 al llegar a la nave).
 * `saturacion`: factor de la saturación del acabado con los niveles (el punto negro satura el mar oscuro).
 * `nubesDesde`/`nubesEn`: segundos tras el relevo en que empiezan las nubes del día y duración de su entrada.
 *   0,8 → 0,65 (23-11, reel-espacial-cero; juez VELO 16:9 t39, p95−p5 0,24 < 0,25 con los datos del PC): entre el relevo
 *   y la entrada de las nubes la cámara sube la mirada sobre el llano del Sinú (sin relieve ni sombras, con la bruma
 *   creciendo) y el cuadro se apagaba un instante (a 20 fps: 0,31 → 0,24 → 0,29 en t38,85–39,05; luego 0,43–0,64 con las
 *   nubes). Con las nubes 0,15 s antes ese hueco no existe (t39: 0,44) y el resto del relevo queda igual (t38,5–38,75 y
 *   desde t39,5, idénticos); ≥ 0,6 lo sigue exigiendo scripts/prueba-relevo-detalle.mjs.
 * Agua de la Tierra 3D en el relevo (13-11, t39,5–41 del reel Necoclí → ISS; barridos con critico-video --init): el punto
 * negro canal a canal dejaba el Caribe en azul puro (saturación del mar 0,53–0,65; la órbita calibrada con la NASA, 0,39;
 * iss-limbo 0,41) y el mar abierto con nubes finas sin contraste (9:16 t39,5: p95−p5 0,22).
 * `marNiveles`: en el agua los niveles van por luminancia (conservan tono y saturación de la cámara).
 * `marTope`: tope de saturación por píxel del agua en toda la subida (con 0,45 el mar queda en 0,35–0,44; con 0,55 de
 *   factor en vez de tope el mar salía gris pizarra a t39,5 y seguía a 0,46 en t40,5).
 * `marNegro`: punto negro de más en el agua tras el giro al mar (el mar desde la órbita es oscuro: NASA iss-limbo, mediana
 *   L 0,11; el nuestro 0,20, levantado por la bruma del relevo).
 * `expMar`: exposición automática al pasar del suelo al mar oscuro (como una cámara real que mide la escena): con el negro
 *   de más, las nubes suben y el mar no; sin ella, el negro solo hundía la luz (L 0,28 → 0,13, salto) sin dar contraste.
 * `marSaturacion`: factor de saturación del agua (1: lo hace el tope).
 * Cámara del relevo (13-11, saltos de luz t40 → t40,5 de 0,117 en 16:9 y 0,077 en 9:16, de tono t39 → t39,5 de 0,24/0,38):
 * `adaptaTau`/`adaptaFin`: la exposición y el balance del mapa pasan a los de la órbita como el lazo de una cámara
 *   (adaptacionCamara, 2.º orden críticamente amortiguado, en pasos de diafragma) en vez de la rampa lineal de 2,2 s, que en
 *   su centro cambiaba la exposición ×1,7 en 0,5 s con la escena quieta (t40 → t40,5: contenido igual, luz 0,33 → 0,22).
 *   Barrido medido (scripts/qa/critico-video.mjs --init, 16:9 y 9:16): solo con la rampa, lo mejor era 0,068 por 0,5 s.
 * `fotoLuz`/`fotoTono`: fotómetro de la escena (exposición y balance automáticos de la cámara de a bordo: mide el cuadro y
 *   acerca su luz y su R/B a `fotoRef`/`fotoRefRB` en esa fracción, con un segundo paso por secante), activo desde `fotoDesde` s
 *   tras el relevo hasta la persecución. Lo que cambia la escena al girar (tierra → mar → nubes → horizonte) ya no salta.
 */
// exposicion 2,8 → 3,3 (14-11, «relevo cero»): con el aire de la órbita sobre el agua del mapa (src/overlay.ts,
// aireMarOrbita) el último cuadro del mapa sube de luz 0,28 a 0,32 y el primero 3D se quedaba en 0,26 (salto 0,057 en 16:9;
// tierra y mar ×0,87 a la vez: exposición, no contenido). Barrido con critico-video --init: 3,3 da 0,318 → 0,292 (16:9) y
// 0,318 → 0,316 (9:16); el fotómetro hace el resto desde t + 0,5 s.
// marTope 0,45 = MAR_TOPE_ORBITA de src/orbita-acople.ts (el mismo tope en el mapa; aquí literal: las pruebas leen este objeto).
const RELEVO_LUZ_BASE = {exposicion: 3.3, rojo: 0.22, azul: 0.15, aire: 0.4, relieve: 0.5, brillo: 0.35, negro: 0.26, nubesDesde: 0.65, nubesEn: 0.8, marDesde: 0.8, saturacion: 1, marNiveles: 1, marSaturacion: 1, marTope: 0.45, marNegro: 0.14, expMar: 0.45, adaptaTau: 0.8, adaptaFin: 4, fotoLuz: 0.8, fotoTono: 0, fotoRef: 0.3, fotoRefRB: 0.75, fotoDesde: 0.2};
/** Calibración (scripts/qa/critico-video.mjs --init): `eeRelevoLuz` cambia la exposición del relevo para medirla. */
const relevoLuz = () => ({...RELEVO_LUZ_BASE, ...((globalThis as {eeRelevoLuz?: Partial<typeof RELEVO_LUZ_BASE>}).eeRelevoLuz ?? {})});
/**
 * Elevación mínima del Sol de la vista en el relevo (grados). El mapa sombrea el relieve con el sol de la hora dorada (12°)
 * pero su suelo es una foto de satélite tomada con el sol alto (Sentinel-2 pasa a las 10:30, sol ≥ 40°): con 11,4° de
 * verdad la Tierra 3D recibía ~4× menos luz y la exposición que la igualaba levantaba la bruma a un velo lavanda (t38,5–39,
 * medido 13-11) y el destello del mar a una mancha. Se toma el azimut del mapa (sombras y reflejo del mismo lado) y la
 * elevación no baja de 35°.
 */
const ELEVACION_MIN_RELEVO = 35;
/** Tesela fina bajo la plataforma (relevo del mapa a ~290 km de altura: ~420 × 360 km a la vista, con margen). */
const ZONA_ORIGEN = {semiLon: 5, semiLat: 4, delante: 0};
const precargarDetalles = (p?: Proyecto) => Promise.all((p ? orbitales(p) : []).map(async (e) => {
  const k = claveDetalle(e);
  if (detallesListos.has(k)) return;
  const {seco, rumbo} = bajoLaNave(e);
  // Y la fina bajo la plataforma (13-11): donde la vista espacial releva al mapa en la subida.
  // La del relevo es SIEMPRE la foto del mapa con su luz del relieve (13-11): el primer cuadro 3D es el suelo del último
  // cuadro del mapa. Luz completa ('c': sombreado + sombras del sol del mapa + oclusión), que en el mapa dan juntas el
  // sombreado propio del estilo y la capa de sombras. Sin la foto (servidor sin ella), la de NASA GIBS.
  const luz = p?.estilo === 'hiperreal' || esHiperreal(p?.estilo as EstiloId, p?.opciones ?? {})
    ? {url: urlLuzRelieve(p?.opciones ?? {}, '', 'c', null), opacidad: relevoLuz().relieve} : undefined;
  const [grueso, fino, origen] = await Promise.all([cargarDetalleTierra(seco[0], seco[1], rumbo), cargarDetalleTierra(seco[0], seco[1], rumbo, true),
    cargarDetalleMapa(e.origen[0], e.origen[1], rumbo, ZONA_ORIGEN, luz).then((d) => {
      // Prueba (scripts/prueba-relevo-detalle.mjs): el relevo tiene la foto del mapa también con NASA GIBS respondiendo.
      (globalThis as {eeOrigenDelMapa?: boolean}).eeOrigenDelMapa = Boolean(d);
      return d ?? cargarDetalleTierra(e.origen[0], e.origen[1], rumbo, true, ZONA_ORIGEN);
    })]);
  detallesListos.set(k, {grueso, fino, origen});
}));
/** Tierra o mar en (lon, lat) según las costas de la vista (null hasta cargarlas). */
let mascaraTierra: ((lon: number, lat: number) => boolean) | null = null;
/** Sentido del giro de la subida por lanzamiento y formato (sentidoGiroSubida; determinista: instantes fijos). */
const sentidosGiro = new Map<string, number>();
/**
 * Catálogo de estrellas (BSC5), una sola descarga compartida. La precarga de la órbita la espera (21-12, informe del agente
 * de motas-limbo: en 9:16 t56–67 el cielo salía distinto si el render EMPEZABA en ese tramo, porque el fotograma se dibujaba
 * antes de llegar el catálogo). Si falla, se olvida el fallo para reintentar (registro 12-11: una carga fallida no se guarda).
 */
let catalogoEstrellas: Promise<{datos: number[]} | null> | null = null;
const cargarEstrellas = () => catalogoEstrellas ??= fetch('/espacio/estrellas-bsc5.json').then((r) => r.json() as Promise<{datos: number[]}>)
  .catch((e) => { console.warn('[órbita] sin catálogo de estrellas:', e); catalogoEstrellas = null; return null; });
export const precargarOrbitaAcople = (p?: Proyecto) => {
  if (p && !orbitales(p).length) return Promise.resolve();
  if (cargaTierra) return Promise.all([cargaTierra, precargarDetalles(p)]).then(() => undefined);

  cargaTierra = (async () => {
    await Promise.all([cargarTierraReal(), cargarEstrellas()]);
    const W = 4096;
    const H = 2048;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const c = cv.getContext('2d')!;
    c.fillStyle = OCEANO;
    c.fillRect(0, 0, W, H);
    try {
      const gj = await (await fetch('/data/paises-50m.geojson')).json();
      for (const f of gj.features ?? []) {
        const g = f.geometry;
        if (!g) continue;
        const polis: number[][][][] = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
        for (const poli of polis) {
          let latMedia = 0;
          let n = 0;
          c.beginPath();
          for (const anillo of poli) {
            anillo.forEach(([lon, lat], i) => {
              const x = ((lon + 180) / 360) * W;
              const y = ((90 - lat) / 180) * H;
              if (i) c.lineTo(x, y);
              else c.moveTo(x, y);
              latMedia += lat;
              n++;
            });
            c.closePath();
          }
          c.fillStyle = colorTierra(latMedia / Math.max(1, n));
          c.fill('evenodd');
        }
      }
    } catch (e) {
      console.warn('[espacio] sin costas:', e);
    }
    // Máscara de tierra (1024 × 512) para elegir por dónde gira la cámara de la subida (sentidoGiroSubida).
    {
      const mw = 1024, mh = 512;
      const cm = document.createElement('canvas');
      cm.width = mw;
      cm.height = mh;
      const x = cm.getContext('2d', {willReadFrequently: true})!;
      x.imageSmoothingEnabled = false;
      x.drawImage(cv, 0, 0, mw, mh);
      const d = x.getImageData(0, 0, mw, mh).data;
      const o = new THREE.Color(OCEANO);
      const [r0, g0, b0] = [o.r * 255, o.g * 255, o.b * 255];
      const m = new Uint8Array(mw * mh);
      for (let i = 0; i < m.length; i++) m[i] = Math.abs(d[i * 4] - r0) + Math.abs(d[i * 4 + 1] - g0) + Math.abs(d[i * 4 + 2] - b0) > 12 ? 1 : 0;
      mascaraTierra = (lon, lat) => m[Math.min(mh - 1, Math.max(0, Math.floor(((90 - lat) / 180) * mh))) * mw +
        ((Math.floor(((lon + 180) / 360) * mw) % mw) + mw) % mw] === 1;
    }
    texTierra = new THREE.CanvasTexture(cv);
    texTierra.colorSpace = THREE.SRGBColorSpace;
    texTierra.anisotropy = 4;
  })();
  return Promise.all([cargaTierra, precargarDetalles(p)]).then(() => undefined);
};

// ── Escena ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Dirección del Sol (mundo: +X sentido de la marcha, +Y hacia arriba, +Z a la izquierda de la marcha). */
// Sol alto (~53° sobre el horizonte bajo la nave), como en las fotos de día desde la ISS (iss056e201248): con 30° la
// bruma del horizonte lejano salía malva y oscura (medido 12-11: (100, 84, 94) frente a (170, 213, 247) en la foto de la
// NASA), porque allí el Sol ya estaba casi rasante. Prueba: scripts/prueba-espacio-real.mjs (elevación ≥ 45°).
const SOL = new THREE.Vector3(-0.3, 0.8, -0.52).normalize();
/**
 * Sol de la vista en cada fotograma (13-11): en la subida y la inserción, el sol del mapa del proyecto (hora y fecha, el
 * mismo que sombrea el relieve de la foto) fijo a la Tierra, para que en el relevo el reflejo del mar y la luz casen con el
 * mapa; desde el faseo (horas después en el reloj de la misión), el Sol de composición SOL (camara-orbita.ts solDeLaVista).
 */
const solVista = SOL.clone();
let solSprite: THREE.Sprite | null = null;
let atmUniforms: {sol: {value: THREE.Vector3}} | null = null;

const MODELOS_OBJETIVO: Record<string, () => THREE.Object3D> = {};
/** Punto de enganche: modelo 3D (en metros, puerto en el origen, cuerpo hacia −X) de un objetivo registrado. */
export const registrarModeloObjetivo = (id: string, crear: () => THREE.Object3D) => {
  MODELOS_OBJETIVO[id] = crear;
};

// ISS real (modelo oficial de NASA, src/estaciones-espaciales.ts): en metros, del marco de la pieza (x avance, y babor,
// z cenit) al de la vista (X marcha, Y arriba), con el puerto IDA-2 en el origen y mirando a +X (src/acople-iss.ts).
registrarModeloObjetivo('iss', () => {
  const pieza = ESTACIONES.iss.crear(); // escala 1 = 108,29 m (la planta del catálogo)
  const giro = new THREE.Group();
  // No agranda: deshace la normalización del catálogo (planta = 1) para volver a metros reales (108,29 m de armadura).
  const M = 108.29;
  giro.scale.set(M, M, M);
  giro.rotation.x = -Math.PI / 2; // z (cenit) → +Y; y (babor) → −Z
  giro.add(pieza);
  const [x, y, z] = PUERTO_ACOPLE_ISS.p;
  giro.position.set(-x, -z, y);
  const g = new THREE.Group();
  g.add(giro);
  return g;
});

/**
 * Alas solares de la ISS hacia el Sol (crítico del 12-11: con las juntas a 0° las alas se veían de canto, tiras color
 * crema sin células). En la estación real las juntas rotatorias alfa (SARJ, giran todo el tramo exterior P4–P6 / S4–S6
 * alrededor de la armadura) y beta (BGA, cada ala alrededor de su mástil) siguen al Sol en cada órbita (NASA, «ISS Solar
 * Arrays»; fotos iss056e201248 y s134e011106: las ocho alas de cara, cobrizas por detrás y azul oscuro por delante). El
 * modelo oficial de NASA trae esas juntas como nodos (PORT/STBD_ALPHA_ROT, *_BETA_ROT_*): se busca el ángulo de cada
 * una que pone la normal de su ala más de cara al Sol (pasos de 2°, determinista). Devuelve el coseno medio logrado.
 */
export const orientarAlasAlSol = (raiz: THREE.Object3D, sol: THREE.Vector3) => {
  raiz.updateMatrixWorld(true);
  const alfas: THREE.Object3D[] = [];
  raiz.traverse((o) => { if (/^(PORT|STBD)_ALPHA_ROT$/.test(o.name)) alfas.push(o); });
  const ejes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  let suma = 0;
  let n = 0;
  const mundo = (o: THREE.Object3D) => o.getWorldQuaternion(new THREE.Quaternion());
  for (const A of alfas) {
    // Por ala: su junta beta, su giro respecto a la junta alfa (no cambia al girar alfa) y los ejes de su ala.
    const qA = mundo(A).invert();
    const betas: {B: THREE.Object3D; base: THREE.Quaternion; camino: THREE.Quaternion; mastil: THREE.Vector3; normal: THREE.Vector3}[] = [];
    A.traverse((o) => {
      if (!/_BETA_ROT_/.test(o.name)) return;
      // Ejes del ala en el marco de su junta: el más largo es el mástil (eje beta) y el más corto, la normal.
      const inv = new THREE.Matrix4().copy(o.matrixWorld).invert();
      const caja = new THREE.Box3();
      o.traverse((m) => {
        const malla = m as THREE.Mesh;
        if (!malla.isMesh) return;
        malla.geometry.computeBoundingBox();
        caja.union(malla.geometry.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, malla.matrixWorld)));
      });
      if (caja.isEmpty()) return;
      const t = caja.getSize(new THREE.Vector3()).toArray();
      const orden = [0, 1, 2].sort((a, b) => t[a] - t[b]);
      betas.push({B: o, base: o.quaternion.clone(), camino: qA.clone().multiply(mundo(o.parent!)), mastil: ejes[orden[2]].clone(),
        normal: ejes[orden[0]].clone()});
    });
    if (!betas.length) continue;
    const padreA = mundo(A.parent!);
    const baseA = A.quaternion.clone();
    const giroA = (a: number) => baseA.clone().multiply(new THREE.Quaternion().setFromAxisAngle(ejes[2], a));
    const giroB = (b: (typeof betas)[number], beta: number) => b.base.clone().multiply(new THREE.Quaternion().setFromAxisAngle(b.mastil, beta));
    const cosAla = (qa: THREE.Quaternion, b: (typeof betas)[number], beta: number) =>
      Math.abs(b.normal.clone().applyQuaternion(padreA.clone().multiply(qa).multiply(b.camino).multiply(giroB(b, beta))).dot(sol));
    const PASO = Math.PI / 90;
    const mejorBeta = (qa: THREE.Quaternion, b: (typeof betas)[number]) => {
      let mejor = [0, -1];
      for (let k = 0; k < 180; k++) {
        const c = cosAla(qa, b, k * PASO);
        if (c > mejor[1]) mejor = [k * PASO, c];
      }
      return mejor;
    };
    let mejorA = [0, -1];
    for (let k = 0; k < 180; k++) {
      const qa = giroA(k * PASO);
      const c = betas.reduce((s, b) => s + mejorBeta(qa, b)[1], 0) / betas.length;
      if (c > mejorA[1]) mejorA = [k * PASO, c];
    }
    A.quaternion.copy(giroA(mejorA[0]));
    for (const b of betas) {
      const [beta, c] = mejorBeta(A.quaternion, b);
      b.B.quaternion.copy(giroB(b, beta));
      suma += c;
      n++;
    }
  }
  raiz.updateMatrixWorld(true);
  return n ? suma / n : 0;
};

/** Alabeo de la nave sobre su eje en la vista espacial (rad): src/camara-orbita.ts (la cámara lo usa para encuadrarla). */
export {ALABEO_NAVE};

/** Starship en metros con la proa hacia +X y la popa (motores) en x = 0. */
const naveX = () => {
  const s = starship();
  const caja = new THREE.Box3().setFromObject(s);
  const n = new THREE.Group();
  // La pieza crece a lo largo de +Z (de los motores a la punta): se tumba hacia +X.
  s.rotation.y = Math.PI / 2;
  s.position.x = -caja.min.z;
  n.add(s);
  n.userData.largo = caja.max.z - caja.min.z;
  // Penacho de vacío de los 3 Raptor Vacuum (encendidos hasta el SECO): en el vacío el chorro se abre mucho y es tenue,
  // casi invisible: un núcleo blanco azulado a la salida de cada tobera y un velo violáceo tenue que se desvanece (retransmisiones
  // de SpaceX del IFT-5/6, cámara de popa de la nave). Popa en x = 0; el chorro va hacia −X. Intensidad: userData.fijar.
  // Alfa = intensidad: en la pasada transparente de la subida el chorro no tapa (con alfa 1 salía un cono negro).
  const mat = new THREE.ShaderMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: {k: {value: 0}, nucleo: {value: new THREE.Color('#EEF4FF')}, borde: {value: new THREE.Color('#B9A6E8')}},
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float k; uniform vec3 nucleo; uniform vec3 borde; varying vec2 vUv;
      void main(){ float a = pow(vUv.y, 5.0); vec3 c = mix(borde, nucleo, pow(vUv.y, 6.0));
        gl_FragColor = vec4(c, a * k); }`});
  const pen = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const ancho = new THREE.Mesh(new THREE.ConeGeometry(20, 90, 32, 1, true), mat);
    ancho.rotation.z = -Math.PI / 2;
    ancho.position.set(-45, Math.cos(ang) * 2.6, Math.sin(ang) * 2.6);
    pen.add(ancho);
    const fino = new THREE.Mesh(new THREE.ConeGeometry(3.2, 22, 20, 1, true), mat);
    fino.rotation.z = -Math.PI / 2;
    fino.position.set(-11, Math.cos(ang) * 2.6, Math.sin(ang) * 2.6);
    pen.add(fino);
  }
  pen.visible = false;
  n.add(pen);
  n.userData.fijarPenacho = (k: number) => {
    mat.uniforms.k.value = k * 0.16;
    pen.visible = k > 0.01;
  };
  return n;
};

/**
 * Textura PBR procedural de ala solar (crítico del 11-11: paneles azules planos sin textura). Referencia: alas de la ISS
 * (NASA, iss056e…): 82 módulos de células de silicio en mosaico, bandas de 2 × n células separadas por marcos claros,
 * conductores plateados finos y reflejo con variación por célula. Devuelve color y rugosidad (metales: marcos y conductores).
 */
const texturasPanel = (() => {
  let hecho: {map: THREE.CanvasTexture; rough: THREE.CanvasTexture} | null = null;
  return () => {
    if (hecho || typeof document === 'undefined') return hecho;
    const N = 512, col = document.createElement('canvas'), rug = document.createElement('canvas');
    col.width = col.height = rug.width = rug.height = N;
    const c = col.getContext('2d')!, r = rug.getContext('2d')!;
    c.fillStyle = '#C9B37A'; c.fillRect(0, 0, N, N); // marco (manta dorada de Kapton)
    r.fillStyle = '#5A5A5A'; r.fillRect(0, 0, N, N);
    const cx = 16, cy = 32, m = 3; // células por lado y separación en px
    const w = (N - m * (cx + 1)) / cx, h = (N - m * (cy + 1)) / cy;
    let sem = 7;
    const azar = () => ((sem = (sem * 16807) % 2147483647) / 2147483647);
    for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
      const x = m + i * (w + m), y = m + j * (h + m) + (j % 8 === 7 ? 1 : 0);
      const v = 0.85 + 0.3 * azar();
      c.fillStyle = `rgb(${Math.round(20 * v)},${Math.round(34 * v)},${Math.round(78 * v)})`;
      c.fillRect(x, y, w, h);
      c.fillStyle = 'rgba(200,205,215,0.55)'; // conductores (busbars)
      c.fillRect(x + w * 0.32, y, 1, h);
      c.fillRect(x + w * 0.68, y, 1, h);
      const gr = Math.round(40 + 40 * azar());
      r.fillStyle = `rgb(${gr},${gr},${gr})`;
      r.fillRect(x, y, w, h);
    }
    const map = new THREE.CanvasTexture(col);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const rough = new THREE.CanvasTexture(rug);
    hecho = {map, rough};
    return hecho;
  };
})();
/** Manta térmica (MLI) acolchada: cuadrícula de costuras y arrugas suaves. */
const texturaManta = () => {
  if (typeof document === 'undefined') return null;
  const N = 256, cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#D8CBA4'; c.fillRect(0, 0, N, N);
  let sem = 11;
  const azar = () => ((sem = (sem * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 220; k++) {
    c.fillStyle = `rgba(${azar() > 0.5 ? '255,250,235' : '120,105,70'},${0.05 + 0.08 * azar()})`;
    c.beginPath(); c.ellipse(azar() * N, azar() * N, 6 + 30 * azar(), 2 + 6 * azar(), azar() * Math.PI, 0, Math.PI * 2); c.fill();
  }
  c.strokeStyle = 'rgba(90,80,55,0.35)'; c.lineWidth = 1.5;
  for (let i = 0; i <= N; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, N); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(N, i); c.stroke(); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 2);
  return t;
};

/** Estación genérica (concepto): nodo con puerto, tres módulos presurizados, viga y cuatro alas solares; puerto en x = 0. */
const estacionGenerica = () => {
  const g = new THREE.Group();
  const blanco = new THREE.MeshStandardMaterial({color: '#E6E4DE', roughness: 0.55, metalness: 0.15});
  const tm = texturaManta();
  const manta = new THREE.MeshStandardMaterial({color: tm ? '#FFFFFF' : '#CDBB8E', map: tm, roughness: 0.8, metalness: 0.1});
  const viga = new THREE.MeshStandardMaterial({color: '#9EA2A6', roughness: 0.5, metalness: 0.6});
  const tp = texturasPanel();
  const panel = new THREE.MeshStandardMaterial({color: tp ? '#FFFFFF' : '#1C2D52', map: tp?.map ?? null, roughnessMap: tp?.rough ?? null,
    roughness: 0.55, metalness: 0.35, emissive: '#02040A'});
  const radiador = new THREE.MeshStandardMaterial({color: '#F2F2F0', roughness: 0.4, metalness: 0.05});
  const cil = (r: number, l: number, x0: number, m: THREE.Material) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 32), m);
    c.rotation.z = Math.PI / 2;
    c.position.x = x0 - l / 2;
    g.add(c);
  };
  cil(0.9, 1.2, 0, viga); // adaptador de acoplamiento
  cil(2.2, 6, -1.2, blanco); // nodo
  cil(2.1, 11, -7.2, manta);
  cil(2.1, 11, -18.2, blanco);
  cil(2.1, 11, -29.2, manta);
  cil(2.2, 5.8, -40.2, blanco);
  const tr = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 72), viga);
  tr.position.set(-24, 2.8, 0);
  g.add(tr);
  for (const z of [-27, 27]) {
    for (const y of [1, -1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(11, 17, 0.08), panel);
      p.position.set(-24 + y * 6, 2.8, z);
      g.add(p);
    }
  }
  const rad = new THREE.Mesh(new THREE.BoxGeometry(3, 0.06, 13), radiador);
  rad.position.set(-18, -3.5, 0);
  rad.rotation.z = 0.2;
  g.add(rad);
  return g;
};

let R: THREE.WebGLRenderer | null = null;
/** Píxeles leídos por el fotómetro del relevo (correccionFotometro). */
let pxFotometro = new Uint8Array(0);
/** Luminancia media (sRGB, Rec. 709) y R/B de la Tierra que ve camK (sin el negro del espacio), del cuadro entero. */
const medirEscena = (): {lum: number; rb: number} | null => {
  if (!R) return null;
  // El cuadro entero, como se va a ver (un pase pequeño perdía los cúmulos: la nube de la tesela promediada en el mipmap
  // no pasa el umbral del sombreado, y el fotómetro leía hasta ×1,5 distinto del cuadro). Se pinta, se mide y se repinta
  // con la exposición corregida. Una muestra de cada 4 × 4 píxeles.
  const W = lienzoGL.width, H = lienzoGL.height;
  if (pxFotometro.length !== W * H * 4) pxFotometro = new Uint8Array(W * H * 4);
  R.setClearColor('#000000', 1);
  R.clear();
  R.render(escenaK, camK);
  const gl = R.getContext();
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, pxFotometro);
  const w = W, h = H;
  // Medición ponderada al centro: sin las franjas de los rótulos (arriba el título del paso, abajo la fuente: 18 % y 8 %
  // del alto; las filas de readPixels van de abajo arriba).
  let n = 0, sl = 0, sr = 0, sb = 0;
  for (let fila = Math.ceil(h * 0.08); fila < h * 0.82; fila += 4) for (let col = Math.ceil(w * 0.04); col < w * 0.96; col += 4) {
    const i = (fila * w + col) * 4;
    const r = pxFotometro[i] / 255, g = pxFotometro[i + 1] / 255, b = pxFotometro[i + 2] / 255;
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (l < 0.04) continue;
    n++; sl += l; sr += r; sb += b;
  }
  return n > (w * h) / 320 ? {lum: sl / n, rb: sr / Math.max(1e-3, sb)} : null;
};
const sombras = (o: THREE.Object3D) => o.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = true; m.receiveShadow = true; } });
let escenaK: THREE.Scene;
let escenaM: THREE.Scene;
let camK: THREE.PerspectiveCamera;
let camM: THREE.PerspectiveCamera;
let tierra: THREE.Mesh;
let matTierra: THREE.ShaderMaterial;
let tierraReal: ReturnType<typeof crearTierraReal> | null = null;
let estrellasMat: THREE.PointsMaterial;
let cielo: THREE.Group;
let luzSol: THREE.DirectionalLight;
let nave: THREE.Group;
let objetivo: THREE.Object3D | null = null;
let objetivoId = '';
let lienzoGL: HTMLCanvasElement;

const montar = () => {
  lienzoGL = document.createElement('canvas');
  R = new THREE.WebGLRenderer({powerPreference: 'high-performance', canvas: lienzoGL, antialias: true, preserveDrawingBuffer: true, alpha: true});
  R.setPixelRatio(1);
  R.autoClear = false;
  R.outputColorSpace = THREE.SRGBColorSpace;
  R.toneMapping = THREE.ACESFilmicToneMapping;
  escenaK = new THREE.Scene();
  escenaM = new THREE.Scene();
  camK = new THREE.PerspectiveCamera(45, 16 / 9, 5, 60000);
  camM = new THREE.PerspectiveCamera(45, 16 / 9, 0.5, 200000);
  // Estrellas reales: catálogo Yale BSC5 (9096 estrellas hasta magnitud ~6,5; public/espacio/estrellas-bsc5.json, el mismo
  // del viaje al espacio), en su ascensión recta y declinación, giradas con la Tierra (marco ecuatorial: las constelaciones
  // salen con su forma real sobre el limbo). Brillo por magnitud y color por índice B−V. Antes: 2600 puntos al azar.
  estrellasMat = new THREE.PointsMaterial({size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false, transparent: true});
  cielo = new THREE.Group();
  escenaK.add(cielo);
  void cargarEstrellas().then((d) => {
    if (!d) return;
    const {datos} = d;
    const n = Math.floor(datos.length / 4);
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const ra = (datos[i * 4] / 100) * (Math.PI / 180);
      const de = (datos[i * 4 + 1] / 100) * (Math.PI / 180);
      const mag = datos[i * 4 + 2] / 100;
      const bv = datos[i * 4 + 3] / 100;
      pos.set([Math.cos(de) * Math.cos(ra) * 50000, Math.sin(de) * 50000, -Math.cos(de) * Math.sin(ra) * 50000], i * 3);
      const b = Math.min(1, 0.18 + 0.82 * Math.pow(10, -0.4 * (mag - 1)));
      // B−V → tinte aproximado (azuladas < 0, blancas ~0,3–0,6, anaranjadas > 1).
      const t = Math.min(1, Math.max(0, (bv + 0.3) / 1.9));
      col.set([b * (0.75 + 0.25 * t), b * (0.82 + 0.1 * (1 - Math.abs(t - 0.4))), b * (1 - 0.45 * t)], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    cielo.add(new THREE.Points(g, estrellasMat));
  });
  // Sol: disco y halo (aditivos) a 40 000 km en la dirección del Sol.
  const cvSol = document.createElement('canvas');
  cvSol.width = cvSol.height = 256;
  const cs = cvSol.getContext('2d')!;
  const gr = cs.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.07, 'rgba(255,252,240,1)');
  gr.addColorStop(0.14, 'rgba(255,236,200,0.55)');
  gr.addColorStop(0.4, 'rgba(255,214,160,0.12)');
  gr.addColorStop(1, 'rgba(255,200,150,0)');
  cs.fillStyle = gr;
  cs.fillRect(0, 0, 256, 256);
  const sol = new THREE.Sprite(new THREE.SpriteMaterial({map: new THREE.CanvasTexture(cvSol), blending: THREE.AdditiveBlending,
    depthWrite: false, depthTest: false}));
  sol.position.copy(SOL).multiplyScalar(40000);
  solSprite = sol;
  sol.scale.setScalar(9000);
  sol.renderOrder = -1;
  escenaK.add(sol);
  // Tierra: costas reales, día y noche con el Sol, brillo del mar y bruma azul hacia el limbo.
  matTierra = new THREE.ShaderMaterial({
    uniforms: {mapa: {value: null}, sol: {value: SOL.clone()}},
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position,1.0); vP = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D mapa; uniform vec3 sol; varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main(){ vec3 c = texture2D(mapa, vUv).rgb; vec3 n = normalize(vN); vec3 v = normalize(cameraPosition - vP);
        float d = dot(n, sol); float dia = smoothstep(-0.12, 0.25, d);
        float mar = step(c.b, 0.42) * step(c.r, 0.12);
        vec3 h = normalize(sol + v); float brillo = pow(max(dot(n, h), 0.0), 60.0) * 0.25 * mar * dia;
        vec3 luz = c * (0.04 + 1.05 * max(d, 0.0)) * dia + c * 0.015;
        float fr = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        vec3 bruma = vec3(0.30, 0.50, 0.90) * fr * 0.55 * (0.15 + 0.85 * dia);
        gl_FragColor = vec4(luz + brillo * vec3(1.0, 0.95, 0.85) + bruma, 1.0); }`,
  });
  tierra = new THREE.Mesh(new THREE.SphereGeometry(R_TIERRA_KM, 192, 96), matTierra);
  escenaK.add(tierra);
  // Atmósfera: capa de ~100 km vista por detrás (aditiva), más intensa en el limbo iluminado.
  atmUniforms = {sol: {value: SOL.clone()}};
  const atm = new THREE.Mesh(new THREE.SphereGeometry(R_TIERRA_KM + 100, 128, 64), new THREE.ShaderMaterial({
    uniforms: atmUniforms,
    vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(mat3(modelMatrix) * normal);
      vec4 w = modelMatrix * vec4(position,1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 sol; varying vec3 vN; varying vec3 vP;
      void main(){ vec3 v = normalize(cameraPosition - vP); float k = 1.0 - abs(dot(normalize(vN), v));
        float i = pow(k, 7.0) * 1.3; float dia = smoothstep(-0.25, 0.3, dot(normalize(vN), sol));
        gl_FragColor = vec4(vec3(0.30, 0.58, 1.0) * i * (0.08 + dia), 1.0); }`,
    side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }));
  tierra.add(atm);
  // Naves (metros).
  // Luz del Sol real (sin aire en medio: blanca, dura) con sombras propias entre las naves; apenas luz ambiente (en
  // órbita no hay cielo que rellene) y el albedo de la Tierra desde abajo. Reflejos: un entorno de espacio negro con
  // la Tierra azul abajo y el Sol (acero de Starship, paneles y mantas de la ISS).
  R!.shadowMap.enabled = true;
  R!.shadowMap.type = THREE.PCFShadowMap;
  escenaM.add(new THREE.AmbientLight('#1A2233', 0.12));
  const luz = new THREE.DirectionalLight('#FFF8EE', 4.2);
  luz.position.copy(SOL).multiplyScalar(500);
  luz.castShadow = true;
  luz.shadow.mapSize.set(4096, 4096);
  luz.shadow.bias = -0.0004;
  luz.shadow.normalBias = 0.05;
  luzSol = luz;
  escenaM.add(luz, luz.target);
  {
    const env = new THREE.Scene();
    const cielo = new THREE.Mesh(new THREE.SphereGeometry(100, 64, 32), new THREE.ShaderMaterial({side: THREE.BackSide,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 sol; varying vec3 vD; void main(){ float t = smoothstep(0.05, -0.35, vD.y); vec3 tierra = vec3(0.10, 0.20, 0.36) * t; float s = pow(max(dot(vD, sol), 0.0), 900.0) * 60.0; gl_FragColor = vec4(tierra + vec3(1.0, 0.97, 0.9) * s, 1.0); }',
      uniforms: {sol: {value: SOL.clone()}}}));
    env.add(cielo);
    const pm = new THREE.PMREMGenerator(R!);
    escenaM.environment = pm.fromScene(env, 0).texture;
    escenaM.environmentIntensity = 0.9;
    pm.dispose();
  }
  const tierraLuz = new THREE.DirectionalLight('#4A78B8', 0.45); // luz reflejada por la Tierra, desde abajo
  tierraLuz.position.set(0, -500, 0);
  escenaM.add(tierraLuz);
  nave = naveX();
  sombras(nave);
  escenaM.add(nave);
};

const ponerObjetivo = (id: string) => {
  if (objetivoId === id && objetivo) return;
  if (objetivo) escenaM.remove(objetivo);
  objetivoId = id;
  const o = objetivoAcople(id);
  if (MODELOS_OBJETIVO[id]) objetivo = MODELOS_OBJETIVO[id]();
  else if (o.encara === 'popa') {
    // Otra Starship popa con popa: su popa en el puerto (x = 0) y la proa hacia −X.
    const s = naveX();
    s.rotation.y = Math.PI;
    objetivo = s;
  } else objetivo = estacionGenerica();
  sombras(objetivo!);
  escenaM.add(objetivo!);
};

/** Cámara (metros) de la vista de naves: src/camara-orbita.ts (pura, probada en node). globalThis.eeOrbitaOp apaga sus
 * arreglos para medir el encuadre de antes (calibración de las cajas de la prueba). */
const camaraEn = (u: number, d: number, radial: number, aspecto: number, largoObj: number) =>
  camaraOrbita(u, d, radial, aspecto, largoObj, STARSHIP_M.largo, objetivoAcople(objetivoId).radio,
    (globalThis as {eeOrbitaOp?: OpcionesOrbita}).eeOrbitaOp ?? {});

/** Claves de los sujetos de la vista espacial (src/reel.ts, anotarSujeto). */
const SUJETO_NAVE = {}, SUJETO_OBJETIVO = {};
const vSujeto = new THREE.Vector3();
/**
 * Caja en pantalla (fracciones del cuadro) de una pieza 3D, de sus vértices (hasta ~600 por malla) proyectados con la cámara:
 * con sus paneles y aletas, no la caja alineada del mundo (que en oblicuo cubre medio cuadro). null si no se ve.
 */
const cajaEnPantalla = (raiz: THREE.Object3D, cam: THREE.Camera): Caja | null => {
  raiz.updateMatrixWorld(true);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  // Solo lo visible (traverseVisible: el penacho apagado es un grupo oculto con mallas «visibles» de 90 m).
  raiz.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry?.attributes?.position) return;
    const pos = m.geometry.attributes.position;
    const paso = Math.max(1, Math.floor(pos.count / 600));
    for (let i = 0; i < pos.count; i += paso) {
      vSujeto.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).project(cam);
      if (vSujeto.z > 1) continue;
      const x = (vSujeto.x + 1) / 2, y = (1 - vSujeto.y) / 2;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  });
  if (!(x1 > x0) || x1 < 0 || x0 > 1 || y1 < 0 || y0 > 1) return null;
  return [x0, y0, x1, y1];
};


/** Reloj de misión «T+mm:ss». */
const relojT = (T: number) => {
  const s = Math.max(0, Math.round(T));
  return `T+${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Placa de telemetría de la nave en la subida (el mismo lenguaje que las del mapa, src/mision-starship.ts: tinta casi
 * opaca, filo claro, barra crema de la nave, título gris cálido y dato crema). Junto a la nave (o a su marcador) sin
 * pisar las zonas reservadas.
 */
const pintarPlacaSubida = (ctx: CanvasRenderingContext2D, w: number, h: number, lineas: [string, string], ancla: [number, number], op: number) => {
  const esc = Math.min(w, h) / 1080;
  const tit = Math.round(20 * esc), sub = Math.round(26 * esc), padX = 13 * esc, padY = 9 * esc, barra = 5 * esc;
  ctx.save();
  ctx.globalAlpha = op;
  ctx.font = `700 ${tit}px ${FUENTE_LETRA}`;
  const w1 = ctx.measureText(lineas[0]).width + lineas[0].length * 1.2 * esc;
  ctx.font = `600 ${sub}px ${FUENTE_LETRA}`;
  const w2 = ctx.measureText(lineas[1]).width;
  const W = Math.max(w1, w2) + padX * 2 + barra;
  const H = padY * 2 + tit * 1.2 + sub * 1.22;
  const caja = sitioEtiquetaMarcador('hud-subida', ancla[0], ancla[1], 60 * esc, W, H, w, h);
  if (!caja) {
    ctx.restore();
    return;
  }
  const [x0, y0] = caja;
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 6 * esc;
  ctx.shadowOffsetY = 2 * esc;
  ctx.fillStyle = tinta(0.88);
  ctx.beginPath();
  ctx.roundRect(x0, y0, W, H, 4 * esc);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = FILO;
  ctx.lineWidth = Math.max(1, esc);
  ctx.beginPath();
  ctx.roundRect(x0 + 0.5, y0 + 0.5, W - 1, H - 1, 4 * esc);
  ctx.stroke();
  ctx.fillStyle = '#F7F1E6';
  ctx.fillRect(x0 + 3 * esc, y0 + 4 * esc, barra - 2 * esc, H - 8 * esc);
  ctx.textBaseline = 'top';
  ctx.font = `700 ${tit}px ${FUENTE_LETRA}`;
  (ctx as CanvasRenderingContext2D & {letterSpacing?: string}).letterSpacing = `${(1.2 * esc).toFixed(1)}px`;
  ctx.fillStyle = '#CFC3AE';
  ctx.fillText(lineas[0], x0 + barra + padX, y0 + padY);
  (ctx as CanvasRenderingContext2D & {letterSpacing?: string}).letterSpacing = '0px';
  ctx.font = `600 ${sub}px ${FUENTE_LETRA}`;
  ctx.fillStyle = CREMA;
  ctx.fillText(lineas[1], x0 + barra + padX, y0 + padY + tit * 1.2);
  ctx.restore();
  const cajaR: Caja = [x0, y0, x0 + W, y0 + H];
  reservarZona('hud-subida', cajaR, 2);
  anotarTexto({tipo: 'cartela', texto: lineas.join(' · '), caja: cajaR, px: 26}, w);
};

/** Pinta la vista espacial a cuadro completo si toca en t. Devuelve si se pintó. */
/** Lo que ve la sonda del obturador (sondaOrbita) en un instante: las cámaras y los cuerpos ya colocados. */
type VistaSonda = {camM: THREE.PerspectiveCamera; camK: THREE.PerspectiveCamera; suelo: THREE.Object3D; nave: THREE.Object3D; objetivo: THREE.Object3D | null};
export const pintarOrbitaAcople = (ctx: CanvasRenderingContext2D, w: number, h: number, p: Proyecto, t: number,
  sonda?: (v: VistaSonda) => void): boolean => {
  etiquetaPendiente = null;
  const tr = tramoEspacial(p, t);
  if (!tr) return false;
  if (!cargaTierra) void precargarOrbitaAcople();
  if (!R) montar();
  const {e, u, alfa, pre} = tr;
  const en = p.opciones?.idioma === 'en';
  const alt = e.orbita.altitudKm ?? 400;
  const obj = objetivoAcople(e.orbita.objetivo);
  ponerObjetivo(obj.id);
  // Alas solares de cara al Sol (estaciones reales con juntas en el modelo). Mientras el .glb no ha llegado el objetivo es
  // una caja provisional sin juntas: se reintenta en cada cuadro hasta orientarlas una vez.
  if (objetivo && !objetivo.userData.alasAlSol && orientarAlasAlSol(objetivo, SOL) > 0) objetivo.userData.alasAlSol = true;
  if (texTierra && matTierra.uniforms.mapa.value !== texTierra) matTierra.uniforms.mapa.value = texTierra;
  // Tierra real (Blue Marble, nubes con sombra, luces, Bruneton) en cuanto cargan sus texturas; la de costas, mientras.
  if (!tierraReal && tierraRealLista()) {
    tierraReal = crearTierraReal(R_TIERRA_KM);
    tierra.visible = false;
    escenaK.add(tierraReal.tierra);
  }
  const suelo = tierraReal ? tierraReal.tierra : tierra;
  const ancho = Math.round(w);
  const alto = Math.round(h);
  if (lienzoGL.width !== ancho || lienzoGL.height !== alto) R!.setSize(ancho, alto, false);
  // Bajo la nave: la traza real del lanzamiento en el SECO, y la Tierra que gira ~4° por minuto de órbita (comprimido).
  const {seco, rumbo} = bajoLaNave(e);
  if (!detallesListos.has(claveDetalle(e))) void precargarDetalles(p);
  const det = detallesListos.get(claveDetalle(e));
  tierraReal?.fijarDetalle(det?.grueso ?? null, det?.fino ?? null, det?.origen ?? null);
  // La Tierra pasa bajo la órbita a la velocidad real (7,67 km/s a 400 km): ángulo = v·t / (R + h), con t el tiempo del
  // vídeo desde la inserción (determinista por fotograma; el reloj de la misión no se comprime en este plano).
  const avance = (Math.max(0, t - tr.s0) * velocidadOrbital(alt)) / (R_TIERRA_KM + alt) * (180 / Math.PI);
  // Subida (13-11): antes de la inserción la nave va por su traza real a su velocidad real (el suelo corre bajo ella como
  // en la cámara de la nave, sin la compresión del reloj de la misión, igual que después del SECO: sin cambio de ritmo) y
  // a su altitud real; tras el SECO sube sin saltos hasta la órbita de la estación en 5 s.
  const sp = tr.s0 - PRELUDIO_ESPACIO;
  const Tseco = HITOS_MISION.T_SECO;
  const enSubida = t < tr.s0;
  const bajo = enSubida ? posicionNaveT(e.origen, rumbo, Tseco - (tr.s0 - t)) : seco;
  const altIni = seco[2];
  const altVista = enSubida ? bajo[2] : altIni + (alt - altIni) * suave01((t - tr.s0) / 5);
  for (const m of [tierra, suelo]) {
    orientarTierraEn(m, bajo[0] + avance, bajo[1], rumbo);
    m.position.set(0, -(R_TIERRA_KM + altVista), 0);
    m.updateMatrixWorld(true);
  }
  // El cielo gira con la Tierra (sin la hora sidérea: la vista no lleva fecha).
  cielo.quaternion.copy(suelo.quaternion);
  // Sol del mapa en el relevo (hora y fecha del proyecto, en el sitio del lanzamiento) → Sol de composición en el faseo.
  {
    const sm = solEnLugar(e.origen[1]) ?? solMapa(p.opciones ?? {}, e.origen[1]);
    solVista.copy(solDeLaVista(t, tr.s0, INICIO_FASE.faseo * tr.D, solMapaEnTierra(e.origen[0], e.origen[1], sm.azimut, Math.max(sm.elevacion, ELEVACION_MIN_RELEVO)),
      suelo.quaternion, SOL));
    solSprite?.position.copy(solVista).multiplyScalar(40000);
    matTierra.uniforms.sol.value.copy(solVista);
    atmUniforms?.sol.value.copy(solVista);
  }
  // Naves.
  const {fase, k, indice} = faseAcople(u);
  const {d, radial} = distanciaAcople(u);
  const dVis = Number.isFinite(d) ? d : 1e6;
  const proa = obj.encara === 'proa';
  // La nave: con 'proa' su punta toca el puerto (proa hacia −X, cuerpo en [d, d + L]); con 'popa', su popa.
  // Alabeo de 70° sobre su eje: el escudo de losetas negras (panza, −Y del modelo) mira hacia el lado de la cámara (LADO) y se
  // ve la frontera acero/losetas que identifica a Starship (retransmisiones de SpaceX, IFT-5/6). Con la panza hacia la
  // Tierra, desde arriba solo se veía el acero (12-11). No cambia el acople: el giro es sobre el eje de atraque.
  // Subida (13-11): la nave empuja con la proa hacia la marcha (+X); tras el SECO gira 180° sobre su centro (maniobra de
  // actitud con los propulsores de control) para llegar con la proa al puerto. El cuerpo ocupa el mismo tramo [0, L].
  const guinada = proa ? Math.PI * guinadaEn(t, tr.s0) : 0;
  nave.rotation.set(-LADO * ALABEO_NAVE, guinada, 0);
  nave.position.set(proa ? dVis + STARSHIP_M.largo : dVis, radial, 0);
  // En la inserción (y en la subida) la nave va sola en el centro del plano, con su centro en L/2 durante la guiñada.
  if (fase === 'insercion') {
    const L = STARSHIP_M.largo;
    const v = new THREE.Vector3(L / 2, 0, 0).applyEuler(nave.rotation);
    nave.position.set(L / 2 - v.x, -v.y, -v.z);
  }
  objetivo!.visible = fase !== 'insercion';
  // Motores encendidos durante la subida; se apagan en el SECO (fin de la subida).
  (nave.userData.fijarPenacho as ((k: number) => void) | undefined)?.(pre < 1 ? 1 - suave01((pre - 0.94) / 0.06) : 0);
  const aspecto = w / h;
  const c = camaraEn(u, fase === 'insercion' ? 0 : dVis, radial, aspecto, obj.largo);
  let desplazamientoOptico = 0;
  let marcaNave: {x: number; y: number; km: number} | null = null;
  camM.up.set(0, 1, 0);
  if (t < tr.s0 + ENLACE_INSERCION) {
    // Cámara del mapa en el relevo (la misma vista que pinta MapLibre en ese segundo, con la subida del mapa ya hecha).
    const vm = vistaEn(p.camara, sp, anchoReferencia(p.ancho, p.alto), p.elementos);
    const relevoCam = vm ? camaraDelMapa(vm) : null;
    // Por dónde gira la cámara hacia la nave: por el lado que sigue viendo tierra (se decide una vez, en instantes fijos).
    const claveGiro = `${claveDetalle(e)}|${aspecto >= 1 ? 'h' : 'v'}`;
    if (!sentidosGiro.has(claveGiro) && relevoCam && mascaraTierra) {
      const muestras = [0.9, 1.1, 1.3].map((dt) => {
        const ts = sp + dt;
        const b = posicionNaveT(e.origen, rumbo, Tseco - (tr.s0 - ts));
        const o = new THREE.Object3D();
        orientarTierraEn(o, b[0], b[1], rumbo);
        o.position.set(0, -(R_TIERRA_KM + b[2]), 0);
        o.updateMatrixWorld(true);
        return {t: ts, tierra: o};
      });
      sentidosGiro.set(claveGiro, sentidoGiroSubida(muestras, tr.s0, relevoCam, aspecto, fraccionCentroOptico(w, h), c, proa, mascaraTierra));
    }
    // Sesgo del giro hacia las nubes del día (sesgoNubesSubida): medido y probado en node, pero no se aplica aún: con +40°
    // la nave entra por arriba en t40,5 y su placa de telemetría desplaza el título «PASO 4» (salto de texto 16:9).
    // Ritmo del giro (GIRO_SUBIDA; las calibraciones lo cambian con globalThis.eeGiroSubida).
    const sub = camaraSubida(t, tr.s0, relevoCam, suelo.matrixWorld, aspecto, fraccionCentroOptico(w, h), c, proa, sentidosGiro.get(claveGiro) ?? 0,
      {...GIRO_SUBIDA, ...((globalThis as {eeGiroSubida?: Partial<typeof GIRO_SUBIDA>}).eeGiroSubida ?? {})});
    c.pos.copy(sub.pos);
    c.mira.copy(sub.mira);
    c.baja = sub.baja;
    c.vfov = sub.vfov;
    camM.up.copy(sub.arriba);
    desplazamientoOptico = sub.optico;
    marcaNave = sub.lejosKm ? {x: 0, y: 0, km: sub.lejosKm} : null;
  }
  for (const cam of [camM, camK]) {
    cam.aspect = aspecto;
    cam.fov = c.vfov;
  }
  camaraThree(c, aspecto, camM);
  camM.up.set(0, 1, 0);
  camK.quaternion.copy(camM.quaternion);
  // La Tierra se ve desde la nave: al pasar de la inserción (nave en el origen) al faseo (nave a 50 km del objetivo) la
  // cámara salta 50 km con ella y el suelo, a 400 km, daba un tirón de ~7°. Lo que se mueve la cámara alrededor de las
  // naves (cientos de metros) no cambia la Tierra a la vista. En la subida la cámara está de verdad a cientos de km.
  const centroVista = new THREE.Vector3((fase === 'insercion' ? 0 : dVis) + STARSHIP_M.largo / 2, fase === 'insercion' ? 0 : radial, 0);
  camK.position.copy(c.pos).sub(centroVista).multiplyScalar(0.001);
  // En la subida la cámara está de verdad lejos de la nave (cientos de km en el relevo): la Tierra se ve desde ahí.
  if (t < tr.s0 + ENLACE_INSERCION) camK.position.copy(c.pos).sub(new THREE.Vector3(STARSHIP_M.largo / 2, 0, 0)).multiplyScalar(0.001);
  camK.updateProjectionMatrix();
  // Centro óptico del reel (9:16, src/camara.ts paddingOptico): en el relevo el punto mirado cae donde lo pone el mapa.
  for (const cam of [camK, camM]) {
    if (!desplazamientoOptico) continue;
    cam.projectionMatrix.elements[9] -= desplazamientoOptico;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  if (marcaNave) {
    const q = new THREE.Vector3(STARSHIP_M.largo / 2000, 0, 0).project(camK);
    marcaNave = q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1 ? {x: ((q.x + 1) / 2) * w, y: ((1 - q.y) / 2) * h, km: marcaNave.km} : null;
  }
  // Sonda del desenfoque de movimiento (sondaOrbita): cámaras y cuerpos colocados en t, sin dibujar nada.
  if (sonda) {
    for (const m of [nave, objetivo, suelo]) m?.updateMatrixWorld(true);
    sonda({camM, camK, suelo, nave, objetivo: objetivo?.visible ? objetivo : null});
    return true;
  }
  tierraReal?.actualizar(solVista);
  // Relevo del mapa: el mapa no lleva nubes; las del día entran tras el giro (RELEVO_LUZ_BASE.nubesDesde) (sin corte a blanco).
  // En la subida, sin la nube global ampliada más de ~6× (velo gris liso en t39 sin la tesela fina); en la órbita, como siempre.
  // La bruma sobre el suelo entra con la del mapa (RELEVO_LUZ_BASE.aire) y llega a la física al acabar el vuelo hacia la nave.
  // Nubes del día (13-11, velo de t38,5–39): a ~290 km mirando el suelo, la foto VIIRS de un día nuboso a media opacidad
  // era un velo beige. No se pueden atar a la altura: la cámara de la subida BAJA de ~290 km (la del mapa) a la altura de la nave (~165 km): la altura no sirve de reloj.
  // Las nubes entran cuando la cámara ya ha girado por tierra y empieza a mirar al mar de la traza (RELEVO_LUZ_BASE.nubesDesde).
  const altCamara = camK.position.distanceTo(new THREE.Vector3().setFromMatrixPosition(suelo.matrixWorld)) - R_TIERRA_KM;
  (globalThis as {eeAlturaCamara?: number}).eeAlturaCamara = altCamara;
  const nubesSubida = t < tr.s0 ? suave01((t - sp - relevoLuz().nubesDesde) / relevoLuz().nubesEn) : 1;
  // El agua cambia con el giro al MAR (marDesde, 0,8 s): niveles, negro y exposición del mar, su aire y el destello. Atados a
  // las nubes (0,65 s, 23-11) el mar se hundía a luz 0,18 con la tierra aún a 0,37 en t39 (juez MAR) y el salto t38 → t39
  // contaba como corte (CORTE t40, plano de 1 s): las nubes se ven cuando entran en cuadro; la cámara se expone al mar al girar a él.
  const marSubida = t < tr.s0 ? suave01((t - sp - relevoLuz().marDesde) / relevoLuz().nubesEn) : 1;
  const aireRel = relevoLuz().aire;
  tierraReal?.fijarNubes(nubesSubida, 1 - suave01((t - tr.s0) / ENLACE_INSERCION),
    aireRel + (1 - aireRel) * suave01((t - sp - DISOLVER_ESPACIO) / (PRELUDIO_ESPACIO * FRACCION_VUELO)),
    t < tr.s0 ? relevoLuz().brillo + (1 - relevoLuz().brillo) * marSubida : 1);
  (globalThis as {eeDetalleTierra?: object}).eeDetalleTierra = {grueso: Boolean(det?.grueso), fino: Boolean(det?.fino), origen: Boolean(det?.origen)};
  // Acabado de cámara calibrado (src/espacio/tierra-real.ts, ACABADO_ORBITA); las pruebas de calibración lo cambian.
  // Relevo del mapa (13-11): la cámara entra con la exposición y el balance del mapa (medido en el relevo de Necoclí:
  // luminancia 0,30 y R/B 1,04 frente a 0,17 y 0,71 de la Tierra con el acabado de órbita) y se adapta en ADAPTA_RELEVO s,
  // como la exposición automática de una cámara real: sin salto de brillo ni de tono en el fundido.
  {
    const fw0 = new THREE.Vector3(0, 0, -1).applyQuaternion(camK.quaternion);
    const ajuste = (globalThis as {eeAjusteTierra?: Parameters<NonNullable<typeof tierraReal>['ajustar']>[0]}).eeAjusteTierra ?? {};
    const RL = relevoLuz();
    // Adaptación de la cámara del mapa a la de la órbita (adaptacionCamara: lazo de 2.º orden con constante adaptaTau, en
    // pasos de diafragma; con adaptaTau = 0, la rampa lineal de antes en ADAPTA_RELEVO s).
    const a = t < tr.s0 ? adaptacionCamara(t - sp - DISOLVER_ESPACIO, RL.adaptaTau, RL.adaptaTau > 0 ? RL.adaptaFin : ADAPTA_RELEVO) : 0;
    const logRel = RL.adaptaTau > 0;
    const b = ajuste.balance ?? ACABADO_ORBITA.balance;
    // Exposición automática por el Sol del suelo mirado (el del mapa en el relevo, bajo y dorado; camara-orbita.ts).
    const centroT = new THREE.Vector3().setFromMatrixPosition(suelo.matrixWorld);
    // Relativa a la del Sol de composición en el mismo punto: en la órbita (solVista = SOL) es 1 y el acabado calibrado
    // contra las fotos de la NASA no cambia.
    const gSol = gananciaExposicionSol(muSolMirado(camK.position, fw0, centroT, R_TIERRA_KM, solVista),
      muSolMirado(camK.position, fw0, centroT, R_TIERRA_KM, SOL));
    (globalThis as {eeExposicionSol?: number}).eeExposicionSol = gSol;
    const RELEVO_LUZ = relevoLuz();
    // Niveles (punto negro) mientras la bruma del relevo no ha llegado a la física: lo mismo que la rampa del aire.
    const negroRel = RELEVO_LUZ.negro * (t < tr.s0 ? 1 - suave01((t - sp - DISOLVER_ESPACIO) / (PRELUDIO_ESPACIO * FRACCION_VUELO)) : 0);
    const pesoNiveles = RELEVO_LUZ.negro > 0 ? negroRel / RELEVO_LUZ.negro : 0;
    // El agua del relevo cambia con el giro al mar (nubesSubida): en el primer cuadro 3D el golfo es el del mapa (t38 → t38,5
    // en 9:16 subía R/B 0,93 → 1,05 si cambiaba desde el relevo).
    const ajusteRelevo = {...ajuste, negro: negroRel, marNiveles: RELEVO_LUZ.marNiveles * marSubida * pesoNiveles,
      marSaturacion: 1 + (RELEVO_LUZ.marSaturacion - 1) * pesoNiveles, marNegro: RELEVO_LUZ.marNegro * marSubida * pesoNiveles,
      // El tope de saturación del agua dura toda la subida (el mar se satura al bajar la bruma del relevo, no por los
      // niveles: t40,5 en 9:16) y se va en el enlace con la inserción, donde manda el acabado calibrado con la NASA.
      // Desde el primer cuadro 3D (14-11, «relevo cero»): el mapa que sube ya lo lleva (src/overlay.ts, aireMarOrbita), así
      // que el relevo lo hereda sin escalón; antes entraba con el giro y t38,5–39 quedaba en 0,46–0,51.
      marTope: 1 + (RELEVO_LUZ.marTope - 1) * (t < tr.s0 ? 1 : 1 - suave01((t - tr.s0) / ENLACE_INSERCION)),
      // El aire de la órbita sobre el agua que ya lleva el mapa en el relevo (aireMarOrbita en src/overlay.ts) hasta el giro.
      marAire: t < tr.s0 ? 1 - marSubida : 0,
      saturacion: (ajuste.saturacion ?? ACABADO_ORBITA.saturacion) * (1 + (RELEVO_LUZ.saturacion - 1) * pesoNiveles), exposicion: (ajuste.exposicion ?? ACABADO_ORBITA.exposicion) * gSol * factorRelevo(1 + RELEVO_LUZ.exposicion, a, logRel) * (1 + RELEVO_LUZ.expMar * marSubida * pesoNiveles),
      balance: [b[0] * factorRelevo(1 + RELEVO_LUZ.rojo, a, logRel), b[1], b[2] * factorRelevo(1 - RELEVO_LUZ.azul, a, logRel)] as [number, number, number]};
    tierraReal?.ajustar(ajusteRelevo);
    // Fotómetro (correccionFotometro): mide la Tierra en cuadro con esta exposición en un pase pequeño y la corrige, como la
    // exposición y el balance automáticos de una cámara (solo en el relevo; el resto lo da el acabado calibrado).
    const pesoF = t < tr.s0 ? pesoFotometro(t - sp, RL.fotoDesde, PRELUDIO_ESPACIO * FRACCION_VUELO) : 0;
    let medida: {lum: number; rb: number} | null = null;
    let corr = {exposicion: 1, rb: 1};
    if (pesoF > 0 && (RL.fotoLuz > 0 || RL.fotoTono > 0) && tierraReal) {
      medida = medirEscena();
      if (medida) {
        const kF = {luz: RL.fotoLuz, tono: RL.fotoTono, ref: RL.fotoRef, refRB: RL.fotoRefRB};
        const bb = ajusteRelevo.balance;
        const aplicar = (cc: {exposicion: number; rb: number}) => tierraReal!.ajustar({...ajusteRelevo, exposicion: ajusteRelevo.exposicion * cc.exposicion,
          balance: [bb[0] * Math.sqrt(cc.rb), bb[1], bb[2] / Math.sqrt(cc.rb)]});
        corr = correccionFotometro(medida.lum, medida.rb, pesoF, kF);
        aplicar(corr);
        // Segundo paso (secante): la respuesta de la luz a la exposición cambia con la escena (niveles del relevo).
        const m1 = medirEscena();
        if (m1) {
          const obj = objetivoFotometro(medida.lum, medida.rb, pesoF, kF);
          corr = {exposicion: secanteFotometro(medida.lum, corr.exposicion, m1.lum, obj.lum), rb: secanteFotometro(medida.rb, corr.rb, m1.rb, obj.rb)};
          aplicar(corr);
        }
      }
    }
    // Traza del relevo (critico-video.mjs la guarda en fotos.json si la página define eeTrazaRelevo).
    (globalThis as {eeTrazaRelevo?: object[]}).eeTrazaRelevo?.push({t, gSol, a, nubes: nubesSubida, mar: marSubida, peso: pesoNiveles,
      exp: gSol * factorRelevo(1 + RELEVO_LUZ.exposicion, a, logRel) * (1 + RELEVO_LUZ.expMar * marSubida * pesoNiveles), pesoF, medida, corr, real: Boolean(tierraReal), det: {grueso: Boolean(det?.grueso), fino: Boolean(det?.fino), origen: Boolean(det?.origen)}});
  }
  // Estrellas solo si la exposición lo permite: con el Sol o la Tierra de día en cuadro, una cámara real no las capta.
  const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(camK.quaternion);
  const solEnCuadro = fw.dot(solVista) > Math.cos(((c.vfov * Math.max(1, aspecto)) * Math.PI) / 360);
  const abajo = Math.max(0, -fw.y);
  estrellasMat.opacity = solEnCuadro ? 0 : Math.max(0, 0.55 - abajo * 1.6);
  estrellasMat.visible = estrellasMat.opacity > 0.01;
  // Sombras: la cámara de la luz abarca las dos naves.
  const cajaN = new THREE.Box3().setFromObject(nave);
  if (objetivo?.visible) cajaN.union(new THREE.Box3().setFromObject(objetivo));
  const centroN = cajaN.getCenter(new THREE.Vector3());
  const radioN = cajaN.getSize(new THREE.Vector3()).length() / 2 + 5;
  luzSol.target.position.copy(centroN);
  luzSol.position.copy(centroN).addScaledVector(solVista, radioN * 3);
  const sc = luzSol.shadow.camera;
  sc.left = sc.bottom = -radioN;
  sc.right = sc.top = radioN;
  sc.near = radioN;
  sc.far = radioN * 5;
  sc.updateProjectionMatrix();
  R!.setClearColor('#000000', 1);
  R!.clear();
  R!.render(escenaK, camK);
  ctx.save();
  if (alfa < 1) {
    // Fundido de la subida: la Tierra se funde con el mapa; la nave del mapa ya no se pinta (OpcionesMision.naveHasta):
    // nunca dos naves a la vez.
    ctx.globalAlpha = alfa;
    ctx.drawImage(lienzoGL, 0, 0, w, h);
    R!.setClearColor('#000000', 0);
    R!.clear();
    R!.render(escenaM, camM);
    // Con el mapa siguiendo a la nave, la 3D la releva entera. Si el mapa enseña otra cosa (la captura del Super Heavy en la
    // torre se mantiene hasta el fundido), la nave entra fundida con la Tierra: entera salía posada sobre la torre (12-11).
    ctx.globalAlpha = mapaSigueNave(p, tr.s0 - PRELUDIO_ESPACIO) ? 1 : alfa;
    ctx.drawImage(lienzoGL, 0, 0, w, h);
  } else {
    R!.clearDepth();
    R!.render(escenaM, camM);
    ctx.globalAlpha = alfa;
    ctx.drawImage(lienzoGL, 0, 0, w, h);
  }
  destello(ctx, w, h);
  // Sujetos (29-11): la nave y el objetivo con sus paneles, para que títulos y cifras no los tapen (src/reel.ts,
  // sujetosQueNoSeTapan) y para que el crítico y el juez midan el texto sobre ellos (16:9 t63–66: «PASO 7» sobre la ISS).
  const enOrbita = t >= tr.s0 && alfa >= 1;
  // Con la vista opaca (alfa 1) el mapa no se ve: sus sujetos (el cohete y la torre de src/mision-starship.ts) no cuentan.
  // Si no, el título de paso los esquivaba en el render normal y no en el veloz, que no dibuja el mapa tapado (29-11, puerta
  // de fusion-29: «PASO 4» de t38,9 en otro sitio, fotogramas 1168–1171 hasta 67/255; scripts/prueba-render-veloz.mjs).
  if (alfa >= 1) for (const [k, s] of sujetosCapas) if (k !== SUJETO_NAVE && k !== SUJETO_OBJETIVO && Math.abs(s.t - t) < 1e-3) sujetosCapas.delete(k);
  anotarSujeto(SUJETO_NAVE, 'starship', enOrbita ? cajaEnPantalla(nave, camM) : null, t);
  anotarSujeto(SUJETO_OBJETIVO, objetivoId || 'objetivo', enOrbita && objetivo?.visible ? cajaEnPantalla(objetivo, camM) : null, t);
  // Con pasos propios del proyecto («PASO 5 · Aproximación», lectura 'paso') el HUD no numera sus fases (decía «3/6» a la
  // vez que el título «PASO 5»: dos cuentas distintas en el mismo cuadro, 12-11).
  const conPasos = p.elementos.some((x) => x.tipo === 'titulo' && !x.oculto && (x as {lectura?: string}).lectura === 'paso');
  // Subida (13-11): telemetría de la nave como en el mapa (reloj de la misión, velocidad y altitud con la física de
  // src/mision-starship.ts) junto a la nave; mientras está lejos, un marcador de esquinas la señala (nunca se agranda).
  if (t < tr.s0) {
    const T = relojMision(planMision(e.fases as FaseOpcion[] | undefined)).T(t - e.desde);
    const vKmh = Math.round(velocidadNave(T) / 10) * 10;
    const altKm = posicionNaveT(e.origen, rumbo, T)[2];
    const s1 = Math.min(w, h) / 1080;
    let ancla: [number, number] | null = marcaNave ? [marcaNave.x, marcaNave.y] : null;
    if (!ancla) {
      const q = new THREE.Vector3(STARSHIP_M.largo / 2, 0, 0).project(camM);
      if (q.z < 1 && Math.abs(q.x) < 1.1 && Math.abs(q.y) < 1.1) ancla = [((q.x + 1) / 2) * w, ((1 - q.y) / 2) * h];
    }
    if (marcaNave) {
      const r = 22 * s1;
      ctx.save();
      ctx.globalAlpha = suave01((t - sp - DISOLVER_ESPACIO) / 0.5);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2 * s1;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(marcaNave.x + sx * r, marcaNave.y + sy * (r - 9 * s1));
        ctx.lineTo(marcaNave.x + sx * r, marcaNave.y + sy * r);
        ctx.lineTo(marcaNave.x + sx * (r - 9 * s1), marcaNave.y + sy * r);
        ctx.stroke();
      }
      ctx.restore();
    }
    // Nave fuera de cuadro en el vuelo del relevo (23-11): una flecha en el borde, hacia ella, con su placa y la distancia (el
    // encuadre la anticipa; sin esto t40–41 del 16:9 era la Tierra sin sujeto ~1,5 s). Nunca dentro de la franja de títulos.
    let fuera: {km: number} | null = null;
    if (!ancla && t > sp + DISOLVER_ESPACIO) {
      const qn = new THREE.Vector3(STARSHIP_M.largo / 2, 0, 0).project(camM);
      const b = bordeHaciaNave(qn);
      if (b) {
        const bx = ((b.x + 1) / 2) * w, by = ((1 - b.y) / 2) * h, r = 16 * s1;
        const a = -b.ang; // en pantalla y crece hacia abajo
        ctx.save();
        ctx.globalAlpha = suave01((t - sp - DISOLVER_ESPACIO) / 0.5);
        ctx.fillStyle = '#FFFFFF';
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = 4 * s1;
        ctx.beginPath();
        ctx.moveTo(bx + Math.cos(a) * r, by + Math.sin(a) * r);
        ctx.lineTo(bx + Math.cos(a + 2.5) * r, by + Math.sin(a + 2.5) * r);
        ctx.lineTo(bx + Math.cos(a - 2.5) * r, by + Math.sin(a - 2.5) * r);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ancla = [bx, by];
        fuera = {km: camM.position.distanceTo(new THREE.Vector3(STARSHIP_M.largo / 2, 0, 0)) / 1000};
      }
    }
    if (ancla) {
      const km = marcaNave?.km ?? fuera?.km;
      const lejos = km ? ` · ${en ? 'at' : 'a'} ${cifra(Math.round(km), en)} km` : '';
      pintarPlacaSubida(ctx, w, h, [`STARSHIP · ${en ? 'SHIP ASCENT' : 'ASCENSO DE LA NAVE'}${lejos}`,
        `${relojT(T)} · ${cifra(vKmh, en)} km/h · ${cifra(altKm, en)} km`], ancla, suave01((t - sp - DISOLVER_ESPACIO) / 0.5));
    }
  }
  if (pre >= 1) pintarHud(ctx, w, h, {en, fase, k, indice, d, alt, conPasos, envoltura: envolturaHud(ctx, w, h, p, e), obj: en ? obj.nombre_en : obj.nombre, trasvase: en ? obj.trasvase.en : obj.trasvase.es,
    carga: e.orbita.carga ? textoOrbitaEnIdioma(e.orbita.carga, en) : undefined, concepto: obj.concepto, puerto: obj.puerto ? (en ? obj.puerto.en : obj.puerto.es) : undefined,
    eje: obj.aproximacion ? (en ? obj.aproximacion.eje.en : obj.aproximacion.eje.es) : undefined, cierre: obj.aproximacion?.cierre,
    objetivoPantalla: fase !== 'insercion' && d > 260 ? proyectar(new THREE.Vector3(-obj.largo / 3, 0, 0), w, h) : null});
  ctx.restore();
  return true;
};

/** Destello leve del Sol (objetivo de cámara real): estrella de 6 puntas tenue y tres fantasmas sobre la recta Sol–centro. */
const destello = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  const q = solVista.clone().multiplyScalar(40000).add(camK.position).project(camK);
  if (q.z > 1 || Math.abs(q.x) > 1.05 || Math.abs(q.y) > 1.05) return;
  const sx = ((q.x + 1) / 2) * w, sy = ((1 - q.y) / 2) * h;
  const s = Math.min(w, h) / 1080;
  const cx = w / 2, cy = h / 2;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.26;
    const g = ctx.createLinearGradient(sx, sy, sx + Math.cos(a) * 260 * s, sy + Math.sin(a) * 260 * s);
    g.addColorStop(0, 'rgba(255,244,225,0.22)');
    g.addColorStop(1, 'rgba(255,244,225,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(a) * 260 * s, sy + Math.sin(a) * 260 * s);
    ctx.stroke();
  }
  for (const [f, r, col] of [[0.55, 26, '120,170,255'], [1.25, 54, '255,190,120'], [1.7, 16, '170,255,210']] as [number, number, string][]) {
    const x = sx + (cx - sx) * f, y = sy + (cy - sy) * f;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * s);
    g.addColorStop(0, `rgba(${col},0.10)`);
    g.addColorStop(0.7, `rgba(${col},0.05)`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
};

const proyectar = (v: THREE.Vector3, w: number, h: number): [number, number] | null => {
  const q = v.clone().project(camM);
  if (q.z > 1 || Math.abs(q.x) > 1.2 || Math.abs(q.y) > 1.2) return null;
  return [((q.x + 1) / 2) * w, ((1 - q.y) / 2) * h];
};

const FUENTE_LETRA = '"Inter", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
// Mismo formato que las cifras del vídeo (src/cine-graficos.ts): «27 600» en español (espacio de miles, RAE), «27,600» en
// inglés. Con toLocaleString('es-ES') el panel decía «27.600 km/h» junto a la tarjeta «27 600 km/h» (13-11).
const cifra = (x: number, en: boolean, dec = 0) => formatoNumero(x, en ? 'en' : 'es', dec);
const distanciaTexto = (d: number, en: boolean) => (d >= 1000 ? `${cifra(d / 1000, en, d >= 10000 ? 0 : 1)} km` : `${cifra(d, en, d < 10 ? 1 : 0)} m`);

type DatosHud = {en: boolean; fase: (typeof FASES_ACOPLE)[number]; k: number; indice: number; d: number; alt: number; obj: string;
  /** El proyecto lleva sus propios títulos de paso: el HUD no antepone «n/6». */
  conPasos?: boolean;
  trasvase: string; carga?: string; concepto: boolean; objetivoPantalla: [number, number] | null;
  /** Estaciones reales: puerto y corredor de llegada (src/acople-iss.ts). */
  puerto?: string; eje?: string; cierre?: number;
  /** Caja que el panel reserva en todo el tramo (envolturaHud). */
  envoltura?: Caja};

/** Línea base (px de 1080) de la primera fila de datos del panel: 9:16 con pasos, 10 px más arriba. */
const FILA0 = (compacto: boolean) => (compacto ? 128 : 138);

/** Marca de concepto del panel compacto (9:16 con pasos): x en la línea del encabezado si cabe a lo ancho. */
const sitioMarcaCompacta = (ctx: CanvasRenderingContext2D, w: number, s: number, mx: number, en: boolean, conPasos: boolean, marca: string) => {
  ctx.save();
  ctx.font = `700 ${34 * s}px ${FUENTE_LETRA}`;
  const anchoTit = Math.max(...FASES_ACOPLE.map((f) => ctx.measureText(`${conPasos ? '' : '6/6 · '}${(en ? TEXTOS_FASE[f].en : TEXTOS_FASE[f].es).toUpperCase()}`).width));
  ctx.font = `700 ${22 * s}px ${FUENTE_LETRA}`;
  const anchoM = ctx.measureText(marca).width;
  ctx.restore();
  const x = mx + anchoTit + 18 * s;
  return {x, enCabecera: x + anchoM <= w - mx};
};

/**
 * Envoltura del panel de datos de la vista espacial: la caja que ocupa en su fase más ancha y más alta (todas las líneas
 * posibles de las seis fases, con la cifra más larga). Es la que se reserva en todo el tramo, y la que los títulos y las
 * cifras que viven durante el tramo esquivan desde que entran (hudEnVida): así ningún texto salta cuando el panel cambia
 * de fase o aparece con el título ya en pantalla (9:16 «PASO 4» de y 290 a 537 en t 38→39). Misma geometría que pintarHud.
 */
export const envolturaHud = (ctx: CanvasRenderingContext2D, w: number, h: number, p: Proyecto, e: ElemOrbital): Caja => {
  const vertical = h > w;
  const s = Math.min(w, h) / 1080;
  const mx = (vertical ? 56 : 72) * s;
  const top = vertical ? h * (330 / 1920) : 64 * s;
  const en = p.opciones?.idioma === 'en';
  const L = en ? 'en' : 'es';
  const conPasos = p.elementos.some((x) => x.tipo === 'titulo' && !x.oculto && (x as {lectura?: string}).lectura === 'paso');
  const compacto = vertical && conPasos;
  const obj = objetivoAcople(e.orbita.objetivo);
  const alt = e.orbita.altitudKm ?? 400;
  const titulos = FASES_ACOPLE.map((f) => `${conPasos ? '' : '6/6 · '}${(en ? TEXTOS_FASE[f].en : TEXTOS_FASE[f].es).toUpperCase()}`);
  const notas = FASES_ACOPLE.map((f) => (en ? TEXTOS_FASE[f].notaEn : TEXTOS_FASE[f].notaEs));
  const lineas = [`${ROTULOS.altitud[L]} ${cifra(alt, en)} km · ${cifra(velocidadOrbital(alt), en, 2)} km/s`,
    `${ROTULOS.vuelta[L]}: ${cifra(periodoOrbital(alt), en)} min`, en ? obj.trasvase.en : obj.trasvase.es,
    ...(e.orbita.carga ? [textoOrbitaEnIdioma(e.orbita.carga, en)] : []),
    `${ROTULOS.distancia[L]}: ${distanciaTexto(48800, en)}`, `${ROTULOS.cierre[L]}: ≈ ${cifra(obj.aproximacion?.cierre ?? 0.1, en, 1)} m/s`,
    ROTULOS.esfera[L], ...(obj.aproximacion ? [en ? obj.aproximacion.eje.en : obj.aproximacion.eje.es] : []),
    ...(obj.puerto ? [`${ROTULOS.puerto[L]}: ${en ? obj.puerto.en : obj.puerto.es}`] : [])];
  const marca = obj.concepto ? (en ? MARCA_CONCEPTO.en : MARCA_CONCEPTO.es) : '';
  const mc = compacto && marca ? sitioMarcaCompacta(ctx, w, s, mx, en, conPasos, marca) : null;
  ctx.save();
  const ancho = (f: string, xs: string[]) => { ctx.font = f; return Math.max(0, ...xs.map((x) => ctx.measureText(x).width)); };
  const a = Math.max(ancho(`700 ${34 * s}px ${FUENTE_LETRA}`, titulos), ancho(`500 ${24 * s}px ${FUENTE_LETRA}`, notas),
    ancho(`600 ${28 * s}px ${FUENTE_LETRA}`, lineas), mc ? ancho(`700 ${22 * s}px ${FUENTE_LETRA}`, [marca]) + (mc.enCabecera ? mc.x - mx : 0) : 0,
    Math.min(w - 2 * mx, 420 * s));
  ctx.restore();
  // Filas de datos: como mucho 3 (aproximación cerca y atraque) y la marca de concepto si no cabe en el encabezado.
  const filas = 3 + (mc && !mc.enCabecera ? 1 : 0);
  return [mx, top, mx + a, top + (FILA0(Boolean(compacto)) + (filas - 1) * 38 + 10) * s];
};

/**
 * Envoltura del panel si el tramo con panel (desde el SECO, pre ≥ 1) toca el intervalo de vídeo [t0, t1]; si no, null.
 * src/overlay.ts la reserva para los títulos y cifras que viven a la vez que el panel.
 */
export const hudEnVida = (ctx: CanvasRenderingContext2D, w: number, h: number, p: Proyecto, t0: number, t1: number): Caja | null => {
  for (const e of orbitales(p)) {
    const s0 = e.desde + inicioEspacio(planMision(e.fases as FaseOpcion[] | undefined).en.orbita);
    const D = e.orbita.duracion || DURACION_ESPACIO;
    if (t1 >= s0 && t0 <= s0 + D + 0.5) return envolturaHud(ctx, w, h, p, e);
  }
  return null;
};

/** Etiqueta del marcador del objetivo, pendiente de pintar después de los títulos (overlay.ts, pintarOverlay). */
let etiquetaPendiente: ((ctx: CanvasRenderingContext2D) => void) | null = null;
export const pintarEtiquetaObjetivo = (ctx: CanvasRenderingContext2D) => {
  const f = etiquetaPendiente;
  etiquetaPendiente = null;
  f?.(ctx);
};

/** Rótulos de la vista espacial: fase (n/6) y su nota, datos de la fase, marca de concepto y marcador del objetivo. */
const pintarHud = (ctx: CanvasRenderingContext2D, w: number, h: number, q: DatosHud) => {
  const vertical = h > w;
  const s = Math.min(w, h) / 1080;
  // Zonas seguras: en 9:16 la interfaz de la app tapa arriba y abajo (src/overlay.ts, MARGEN_VERTICAL).
  const mx = (vertical ? 56 : 72) * s;
  const top = vertical ? h * (330 / 1920) : 64 * s; // en 9:16, bajo la línea de fuente
  const tf = TEXTOS_FASE[q.fase];
  ctx.textBaseline = 'alphabetic';
  // Fase: «3/6 · APROXIMACIÓN» y la nota; barra de pasos.
  ctx.font = `700 ${34 * s}px ${FUENTE_LETRA}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 8 * s;
  const titulo = `${q.conPasos ? '' : `${q.indice + 1}/6 · `}${(q.en ? tf.en : tf.es).toUpperCase()}`;
  // 9:16 compacto (12-11, t ≈ 55 s: el título «PASO 7 · ACOPLAMIENTO» quedaba tan bajo que la ISS lo cruzaba): con pasos
  // del proyecto el título de fase no se repite (ya lo dice «PASO n») y la marca de concepto va como una línea más del
  // panel, no como recuadro debajo. El bloque se acorta ~120 px y el título de paso sube con él (zonas seguras).
  // 13-11 (auditoría, 9:16 t 39–65): sin el encabezado el panel empezaba en la nota («Motores apagados…») y no decía en qué
  // fase estaba; el encabezado de la fase va siempre (sin «n/6» si el proyecto numera sus pasos).
  const compacto = vertical && q.conPasos;
  // Compacto: las filas de datos 10 px más arriba (el encabezado vuelve; el panel no crece más de lo necesario).
  const dy = FILA0(Boolean(compacto)) - 138;
  ctx.fillText(titulo, mx, top + 34 * s);
  ctx.font = `500 ${24 * s}px ${FUENTE_LETRA}`;
  ctx.fillStyle = '#D6E2F0';
  ctx.fillText(q.en ? tf.notaEn : tf.notaEs, mx, top + 70 * s);
  ctx.shadowBlur = 0;
  const anchoBarra = Math.min(w - 2 * mx, 420 * s);
  for (let i = 0; i < 6; i++) {
    const x = mx + (i * anchoBarra) / 6;
    ctx.fillStyle = i < q.indice ? '#7FB2FF' : i === q.indice ? '#FFFFFF' : 'rgba(255,255,255,0.25)';
    ctx.fillRect(x, top + 88 * s, anchoBarra / 6 - 6 * s, 5 * s);
  }
  // Datos de la fase.
  const lineas: string[] = [];
  const L = q.en ? 'en' : 'es';
  if (q.fase === 'insercion') {
    // Una sola cifra de velocidad en todo el vídeo (auditoría del 13-11: «28 000 km/h ≈ 17 500 MPH» junto a «7,67 km/s»):
    // la circular a esta altitud, √(GM/r), en km/s y en km/h redondeada a centenas (7,67 km/s ≈ 27 600 km/h).
    lineas.push(`${ROTULOS.altitud[L]} ${cifra(q.alt, q.en)} km · ${cifra(velocidadOrbital(q.alt), q.en, 2)} km/s ≈ ${cifra(Math.round(velocidadOrbital(q.alt) * 36) * 100, q.en)} km/h`,
      `${ROTULOS.vuelta[L]}: ${cifra(periodoOrbital(q.alt), q.en)} min`);
  } else if (q.fase === 'acoplado') {
    lineas.push(q.trasvase, ...(q.carga ? [q.carga] : []));
  } else {
    lineas.push(`${ROTULOS.distancia[L]}: ${distanciaTexto(q.d, q.en)}`);
    if (q.fase === 'atraque') lineas.push(`${ROTULOS.cierre[L]}: ≈ ${cifra(q.cierre ?? 0.1, q.en, 1)} m/s`);
    else if (q.fase === 'aproximacion' && q.d < DISTANCIA_HITO.aproximacion) lineas.push(ROTULOS.esfera[L]);
    if (q.eje && (q.fase === 'faseo' || q.fase === 'aproximacion')) lineas.push(q.eje);
    if (q.puerto && (q.fase === 'alineacion' || q.fase === 'atraque')) lineas.push(`${ROTULOS.puerto[L]}: ${q.puerto}`);
  }
  ctx.font = `600 ${28 * s}px ${FUENTE_LETRA}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 8 * s;
  lineas.forEach((l, i) => ctx.fillText(l, mx, top + (138 + dy + i * 38) * s));
  const marca = q.concepto ? (q.en ? MARCA_CONCEPTO.en : MARCA_CONCEPTO.es) : '';
  // Compacto: la marca de concepto, en ámbar, en la línea del encabezado (a la derecha del encabezado más ancho de las seis
  // fases: no se mueve al cambiar de fase); si no cabe a lo ancho, como última línea del panel.
  const mc = compacto && marca ? sitioMarcaCompacta(ctx, w, s, mx, q.en, Boolean(q.conPasos), marca) : null;
  const filas = lineas.length + (mc && !mc.enCabecera ? 1 : 0);
  if (mc) {
    ctx.font = `700 ${22 * s}px ${FUENTE_LETRA}`;
    ctx.fillStyle = '#FFB547';
    ctx.fillText(marca, mc.enCabecera ? mc.x : mx, mc.enCabecera ? top + 34 * s : top + (138 + dy + lineas.length * 38 - 4) * s);
  }
  // Zonas seguras (src/reel.ts): el bloque de fase y sus datos se reservan; los títulos del proyecto se apartan.
  {
    ctx.font = `600 ${28 * s}px ${FUENTE_LETRA}`;
    const anchoL = Math.max(0, ...lineas.map((l) => ctx.measureText(l).width));
    ctx.font = `700 ${22 * s}px ${FUENTE_LETRA}`;
    const anchoM = mc ? ctx.measureText(marca).width + (mc.enCabecera ? mc.x - mx : 0) : 0;
    ctx.font = `700 ${34 * s}px ${FUENTE_LETRA}`;
    const anchoT = ctx.measureText(titulo).width;
    ctx.font = `500 ${24 * s}px ${FUENTE_LETRA}`;
    const anchoN = ctx.measureText(q.en ? tf.notaEn : tf.notaEs).width;
    ctx.font = `600 ${28 * s}px ${FUENTE_LETRA}`;
    const caja: Caja = [mx, top, mx + Math.max(anchoT, anchoN, anchoBarra, anchoL, anchoM),
      top + (138 + dy + Math.max(0, filas - 1) * 38 + 10) * s];
    // Se reserva la ENVOLTURA del panel en todo el tramo (la caja de su fase más ancha y más alta), no la de esta fase: al
    // cambiar de fase el panel crecía y empujaba el título de paso que ya estaba en pantalla («PASO 5» de y 46 a 154 en
    // 16:9 t 43→44, «Carga entregada» t 64→65; auditoría del 13-11). Los títulos se colocan una vez y no saltan.
    reservarZona('hud-espacio', q.envoltura ?? caja, 2);
    anotarTexto({tipo: 'cartela', texto: [titulo, ...lineas, ...(compacto && marca ? [marca] : [])].join(' · '), caja, px: 28}, w);
  }
  ctx.shadowBlur = 0;
  // Marca de concepto (siempre): recuadro bajo el panel (9:16 sin pasos) o arriba a la derecha (16:9).
  if (q.concepto && !compacto) {
    ctx.font = `700 ${21 * s}px ${FUENTE_LETRA}`;
    const tw = ctx.measureText(marca).width;
    const bx = vertical ? mx : w - mx - tw - 28 * s;
    const by = vertical ? top + (138 + lineas.length * 38 + 12) * s : top;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeStyle = '#FFB547';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw + 28 * s, 40 * s, 8 * s);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFB547';
    ctx.fillText(marca, bx + 14 * s, by + 27 * s);
    const cajaM: Caja = [bx, by, bx + tw + 28 * s, by + 40 * s];
    reservarZona('hud-concepto', cajaM, 2);
    anotarTexto({tipo: 'cartela', texto: marca, caja: cajaM, px: 21}, w);
  }
  // Marcador del objetivo lejano (no se agranda: se señala).
  if (q.objetivoPantalla) {
    const [x, y] = q.objetivoPantalla;
    const r = 22 * s;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2 * s;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(x + sx * r, y + sy * (r - 9 * s));
      ctx.lineTo(x + sx * r, y + sy * r);
      ctx.lineTo(x + sx * (r - 9 * s), y + sy * r);
      ctx.stroke();
    }
    // La etiqueta («ISS · 50 km») se coloca DESPUÉS de los títulos del proyecto (overlay.ts llama a pintarEtiquetaObjetivo
    // tras pintarOverlayBase): con su sitio en zona segura no pisa «PASO 5» ni el bloque de datos, y el título no salta
    // siguiendo al marcador (12-11, t ≈ 48 s en 16:9 y 9:16 EN).
    const etq = `${q.obj} · ${distanciaTexto(q.d, q.en)}`;
    etiquetaPendiente = (c) => {
      c.save();
      c.font = `600 ${22 * s}px ${FUENTE_LETRA}`;
      const tw = c.measureText(etq).width;
      const sitio = sitioEtiquetaMarcador('hud-objetivo', x, y, r, tw, 26 * s, w, h);
      if (sitio) {
        c.textBaseline = 'alphabetic';
        c.fillStyle = '#FFFFFF';
        c.shadowColor = 'rgba(0,0,0,0.7)';
        c.shadowBlur = 6 * s;
        c.fillText(etq, sitio[0], sitio[3] - 5 * s);
      }
      c.restore();
    };
    ctx.shadowBlur = 0;
  }
};

/**
 * Desenfoque de movimiento (src/obturador.ts): mayor desplazamiento en pantalla (px de un cuadro de w × h) de la Tierra, la
 * nave y el objetivo entre t0 y t1, colocando las cámaras de la vista en cada extremo del obturador sin dibujar (la misma
 * cuenta de pintarOrbitaAcople). La Tierra: puntos de su superficie vistos en t (rejilla de 7 × 7 rayos), fijos a ella; la
 * nave y el objetivo: las esquinas de su caja, fijas a cada cuerpo. 0 fuera del tramo espacial.
 */
export const sondaOrbita = (p: Proyecto, t: number, t0: number, t1: number, w: number, h: number) => {
  if (!R) return 0;
  const lienzo = document.createElement('canvas').getContext('2d')!;
  let tierraL: THREE.Vector3[] = [];
  const cuerpos: {o: THREE.Object3D; l: THREE.Vector3[]}[] = [];
  const ok = pintarOrbitaAcople(lienzo, w, h, p, t, (v) => {
    const centro = new THREE.Vector3().setFromMatrixPosition(v.suelo.matrixWorld);
    const inv = v.suelo.matrixWorld.clone().invert();
    const ojo = v.camK.position.clone();
    for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
      const d = new THREE.Vector3(-0.9 + (1.8 * i) / 6, -0.9 + (1.8 * j) / 6, 0.5).unproject(v.camK).sub(ojo).normalize();
      // Rayo contra la esfera de la Tierra (km).
      const oc = ojo.clone().sub(centro);
      const b = oc.dot(d), c = oc.lengthSq() - R_TIERRA_KM * R_TIERRA_KM, disc = b * b - c;
      if (disc < 0) continue;
      const s = -b - Math.sqrt(disc);
      if (s > 0) tierraL.push(ojo.clone().addScaledVector(d, s).applyMatrix4(inv));
    }
    for (const o of [v.nave, v.objetivo]) {
      if (!o || !o.visible) continue;
      // Caja de lo VISIBLE en el marco del cuerpo (traverseVisible, como cajaEnPantalla: el penacho apagado es un grupo
      // oculto con mallas de 90 m que inflaban la caja y, con ella, el desplazamiento de sus esquinas al girar).
      o.updateMatrixWorld(true);
      const invO = o.matrixWorld.clone().invert();
      const caja = new THREE.Box3();
      o.traverseVisible((m) => {
        const g = (m as THREE.Mesh).isMesh ? (m as THREE.Mesh).geometry : null;
        if (!g?.attributes?.position) return;
        if (!g.boundingBox) g.computeBoundingBox();
        caja.union(g.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(invO, m.matrixWorld)));
      });
      if (caja.isEmpty()) continue;
      const l: THREE.Vector3[] = [];
      for (const x of [caja.min.x, caja.max.x]) for (const y of [caja.min.y, caja.max.y]) for (const z of [caja.min.z, caja.max.z])
        l.push(new THREE.Vector3(x, y, z));
      cuerpos.push({o, l});
    }
  });
  if (!ok) return 0;
  const enPantalla = (q: THREE.Vector3, cam: THREE.Camera): [number, number] | null => {
    const n = q.clone().project(cam);
    return n.z < 1 && n.z > -1 ? [((n.x + 1) / 2) * w, ((1 - n.y) / 2) * h] : null;
  };
  const tomar = (tt: number) => {
    const out: ([number, number] | null)[] = [];
    pintarOrbitaAcople(lienzo, w, h, p, tt, (v) => {
      for (const q of tierraL) out.push(enPantalla(q.clone().applyMatrix4(v.suelo.matrixWorld), v.camK));
      for (const c of cuerpos) for (const q of c.l) out.push(c.o.visible ? enPantalla(q.clone().applyMatrix4(c.o.matrixWorld), v.camM) : null);
    });
    return out;
  };
  const a = tomar(t0), b = tomar(t1);
  if (a.length !== b.length) return 0;
  return mayorDesplazamiento(a.map((x, i) => [x, b[i]] as [[number, number] | null, [number, number] | null]), w, h);
};
