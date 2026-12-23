// Hora dorada en las piezas 3D (acero, hormigón, tanques, torre, carros) sin teñirlas de beige (crítico 11-11, Necoclí).
// La película del mapa (src/lente-mapa.ts) vira el cuadro entero hacia R/B ≈ 1,45 con el sol bajo: eso es correcto para el
// suelo fotografiado, pero sobre una pieza 3D que ya recibe su propia luz pinta el acero gris de beige-rosa. Como en una foto
// real a la hora dorada (Starbase al atardecer, NASASpaceflight): las caras AL SOL se calientan, las caras en SOMBRA quedan
// frías, iluminadas por el cielo azul; el metal sigue gris. Por eso:
//  1. La calidez la pone la luz direccional del sol 3D (color del sol según su elevación, src/sol-mapa.ts) y el cielo se
//     enfría a la vez (relleno azulado): `luzPiezas()`.
//  2. Cada capa 3D marca sus píxeles en el ALFA del lienzo del mapa (254 en vez de 255) con un segundo pase solo de alfa
//     (`marcarPiezas3d`), y la película usa ese alfa como máscara: en la pieza, curva fílmica neutra sin viraje.
//  3. Emisión (13-11, «blancos fílmicos»): las fuentes que EMITEN luz (núcleo de las llamas, src/llama-incandescente.ts)
//     marcan su alfa con ALFA_EMISION en el mismo pase; la película del mapa les da un hombro que llega a 1,0
//     (emisionFilmica en src/lente-mapa.ts) mientras la tierra, el agua y el cielo siguen con el techo calibrado (0,875).
import * as THREE from 'three';
import {type SolMapa, solMapa} from './sol-mapa';
import type {OpcionesEstilo} from './proyecto';
import {lucesCielo} from './cielo-entorno';

type OpcionesSol = Pick<OpcionesEstilo, 'ciudadHora' | 'ciudadHoraDorada' | 'solLat' | 'solFecha'>;
/** Estado del sol de las piezas (lo fija src/capas.ts con las opciones del proyecto antes de pintar el fotograma). */
const estado: {calidez: number; marcar: boolean; opciones: OpcionesSol | null; foto: boolean; emision: boolean; sol: SolMapa | null; noche: boolean} =
  {calidez: 0, marcar: false, opciones: null, foto: false, emision: false, sol: null, noche: false};
/**
 * `opciones` (hora, fecha) y `foto` (estilo de foto de satélite): con ellos las piezas toman el sol REAL del lugar
 * (solEnLugar), el mismo que sombrea el relieve de la foto; sin ellos, el sol fijo de las fichas (src/estelas.ts).
 */
export const fijarSolPiezas = (sol: SolMapa | null, marcar: boolean, opciones: OpcionesSol | null = null, foto = false, emision = false,
  noche = false) => {
  estado.calidez = sol ? sol.calidez : 0;
  estado.sol = sol;
  estado.noche = noche;
  estado.marcar = marcar;
  estado.emision = emision;
  estado.opciones = opciones;
  estado.foto = foto;
};
export const calidezPiezas = () => estado.calidez;
/**
 * Elevación del sol del fotograma para la luz y el cielo de las piezas (src/cielo-fisico.ts): la del sol del mapa; de
 * noche (estilos de luces), el sol bajo el horizonte (luna). Sin sol fijado, la del sol fijo de las fichas (src/estelas.ts).
 */
export const elevacionPiezas = (fija: number) => (estado.noche ? -18 : estado.sol ? estado.sol.elevacion : fija);
/** Elevación que corresponde a una calidez (inversa de solMapa: calidez = (40 − elevación) / 30). */
/** Albedo medio del suelo bajo las piezas (el de la tesela; sin dato, el de src/cielo-fisico.ts): lo que refleja el suelo del cielo. */
let albedoSuelo: [number, number, number] | undefined;
export const fijarAlbedoPiezas = (a: [number, number, number] | undefined) => { albedoSuelo = a; };
export const albedoPiezas = () => albedoSuelo;
export const elevacionDeCalidez = (calidez: number) => 40 - 30 * Math.min(1, Math.max(0, calidez));
/**
 * Sol real (azimut, elevación) en una latitud, con la hora y la fecha del proyecto; null si el estilo no es de foto (allí
 * manda el sol fijo de las fichas). Por la latitud del SITIO, no la del centro de la vista: si no, las sombras de una
 * plataforma cambiarían al mover la cámara.
 */
export const solEnLugar = (lat: number): SolMapa | null => (estado.foto && estado.opciones ? solMapa(estado.opciones, lat) : null);

/** Alfa con que se marcan los píxeles de las piezas 3D en el lienzo del mapa (el resto queda a 1). */
export const ALFA_MARCA = 254 / 255;
/** Alfa de los calcos y delantales recortados (grava, hollín): también fuera del viraje, pero distinguibles en las pruebas. */
export const ALFA_CALCO = 253 / 255;
/**
 * Alfa de lo que EMITE luz (núcleo de una llama): la película del mapa lo lleva hasta el blanco con un hombro fílmico que
 * llega a 1,0 (src/lente-mapa.ts, emisionFilmica). Lo escribe el pase de marca con el propio sombreador del material
 * (define EMISION_MARCA, mezcla MIN en el alfa: solapar llamas no lo baja más). Peso en la película: (252,5 − A) / 2.
 */
export const ALFA_EMISION = 250 / 255;
export {pesoEmision} from './lente-mapa';
const emisoras = new WeakMap<THREE.ShaderMaterial, THREE.ShaderMaterial>();
/** Material de marca de emisión de un sombreador que la admite (su fragmento trae `#ifdef EMISION_MARCA`), o null. */
const marcaEmision = (x: THREE.Material) => {
  const s = x as THREE.ShaderMaterial;
  if (!s.isShaderMaterial || !s.fragmentShader?.includes('EMISION_MARCA')) return null;
  // Partículas y estelas: solo las de luz propia (fuego, explosión) emiten; el humo tapa con su propio material.
  if (s.uniforms?.uLuzPropia && !(s.uniforms.uLuzPropia.value > 0.5)) return null;
  let m = emisoras.get(s);
  if (!m) {
    m = new THREE.ShaderMaterial({vertexShader: s.vertexShader, fragmentShader: s.fragmentShader, uniforms: s.uniforms,
      defines: {...s.defines, EMISION_MARCA: ''}, transparent: true, depthWrite: false, depthTest: s.depthTest, side: s.side,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor,
      blendEquationAlpha: THREE.MinEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor});
    emisoras.set(s, m);
  }
  m.uniforms = s.uniforms; // los mismos uniformes (tiempo, opacidad) que el pase de color
  return m;
};

/** k de hora dorada (0 a 16° de elevación o más, 1 a 10°): el mismo umbral que la película (calidez 0,8 → 1). */
export const kDorada = (calidez: number) => Math.min(1, Math.max(0, (calidez - 0.8) / 0.2));

/**
 * Color e intensidad del sol directo, del cielo y del suelo para las piezas 3D (exportado para la prueba). Desde el 23-12 salen
 * de la misma atmósfera que el cielo que reflejan (src/cielo-fisico.ts, tablas de Bruneton): el color del sol es su
 * transmitancia a esa elevación (cálido y rasante al ocaso por sí solo) y el del cielo, su irradiancia (azul; más fuerte en
 * proporción con el sol bajo). De noche, la luna. Con `elevacion` manda ella; si no, la que corresponde a la calidez.
 */
export const luzPiezas = (calidez: number, elevacion = elevacionDeCalidez(calidez)) => {
  const l = lucesCielo(elevacion);
  return {sol: l.sol, intSol: l.intSol, cielo: l.cielo, suelo: l.suelo, intCielo: l.intCielo, intSuelo: l.intSuelo, noche: l.noche};
};

const matMarca = new THREE.MeshBasicMaterial({color: 0x000000, transparent: true, opacity: ALFA_MARCA, blending: THREE.NoBlending,
  depthWrite: false, depthFunc: THREE.LessEqualDepth});

const recortadas = new WeakMap<THREE.Texture, THREE.MeshBasicMaterial>();
const marcaRecortada = (x: THREE.Material) => {
  const mapa = (x as THREE.MeshStandardMaterial).map;
  if (!mapa || x.opacity < 0.95 || x.blending !== THREE.NormalBlending) return null;
  let r = recortadas.get(mapa);
  if (!r) recortadas.set(mapa, r = new THREE.MeshBasicMaterial({map: mapa, alphaTest: 0.5, transparent: true, opacity: ALFA_CALCO,
    blending: THREE.NoBlending, depthWrite: false, depthFunc: THREE.LessEqualDepth}));
  return r;
};

/**
 * Segundo pase solo de alfa: escribe ALFA_MARCA donde la pieza quedó visible (prueba de profundidad ≤ con el búfer del primer
 * pase). Llamar justo después de renderer.render y antes de resetState. Sin hora dorada no hace nada (coste cero).
 */
export const marcarPiezas3d = (renderer: THREE.WebGLRenderer, escena: THREE.Scene, camara: THREE.Camera) => {
  if (!estado.marcar && !estado.emision) return;
  const gl = renderer.getContext();
  const cb = renderer.state.buffers.color as unknown as {setMask: (m: boolean) => void};
  const orig = cb.setMask;
  const fondo = escena.background;
  cb.setMask = () => gl.colorMask(false, false, false, true);
  escena.background = null;
  const auto = renderer.autoClear;
  renderer.autoClear = false;
  // Piezas sólidas: marca opaca. Losas, delantales y calcos transparentes con textura (opacidad plena): marca recortada por
  // el alfa de su textura (alphaTest 0,5), sin cuadrados duros sobre el bosque. Humo, fuego, estelas y halos transparentes
  // se pintan con su propio material (solo alfa): su mezcla devuelve el alfa a 1 donde tapan la pieza, así el humo delante
  // del acero sigue la película del cuadro. Lo demás (sombreadores opacos propios, puntos) se oculta en este pase.
  const cambios: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
  const ocultos: THREE.Object3D[] = [];
  escena.traverseVisible((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!m) return;
    const x = Array.isArray(m) ? m[0] : m;
    const propio = !!(x as THREE.ShaderMaterial).isShaderMaterial;
    const malla = (o as THREE.Mesh).isMesh && !propio && x.visible && x.colorWrite !== false;
    // Suelo pintado como la foto (claro desbrozado de la plataforma, src/plataforma-terreno.ts): sin marca, la película
    // lo trata como al suelo de satélite que lo rodea (si no, el claro salía frío junto a la selva dorada).
    const suelo = o.userData.suelo === true;
    // Emisión (núcleo de llama): su marca va siempre que haya película; las piezas, solo con hora dorada (estado.marcar).
    const emite = estado.emision && propio ? marcaEmision(x) : null;
    const marca = emite ?? (!estado.marcar || !malla || suelo ? null : !x.transparent ? matMarca : marcaRecortada(x));
    // Lo aditivo (halos, destellos) no tapa nada: fuera del pase, o borraría la marca del núcleo que tiene debajo.
    if (marca) { cambios.push([o as THREE.Mesh, m]); (o as THREE.Mesh).material = marca; }
    else if (!x.transparent || x.blending === THREE.AdditiveBlending) ocultos.push(o);
  });
  for (const o of ocultos) o.visible = false;
  const sombras = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false; // las sombras ya están del primer pase
  try {
    gl.colorMask(false, false, false, true);
    renderer.render(escena, camara);
  } finally {
    for (const o of ocultos) o.visible = true;
    for (const [o, m] of cambios) o.material = m;
    renderer.shadowMap.autoUpdate = sombras;
    renderer.autoClear = auto;
    escena.background = fondo;
    cb.setMask = orig;
    gl.colorMask(true, true, true, true);
  }
};
