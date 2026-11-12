// Hora dorada en las piezas 3D (acero, hormigón, tanques, torre, carros) sin teñirlas de beige (crítico 11-11, Necoclí).
// La película del mapa (src/lente-mapa.ts) vira el cuadro entero hacia R/B ≈ 1,45 con el sol bajo: eso es correcto para el
// suelo fotografiado, pero sobre una pieza 3D que ya recibe su propia luz pinta el acero gris de beige-rosa. Como en una foto
// real a la hora dorada (Starbase al atardecer, NASASpaceflight): las caras AL SOL se calientan, las caras en SOMBRA quedan
// frías, iluminadas por el cielo azul; el metal sigue gris. Por eso:
//  1. La calidez la pone la luz direccional del sol 3D (color del sol según su elevación, src/sol-mapa.ts) y el cielo se
//     enfría a la vez (relleno azulado): `luzPiezas()`.
//  2. Cada capa 3D marca sus píxeles en el ALFA del lienzo del mapa (254 en vez de 255) con un segundo pase solo de alfa
//     (`marcarPiezas3d`), y la película usa ese alfa como máscara: en la pieza, curva fílmica neutra sin viraje.
import * as THREE from 'three';
import type {SolMapa} from './sol-mapa';

/** Estado del sol de las piezas (lo fija src/capas.ts con las opciones del proyecto antes de pintar el fotograma). */
const estado = {calidez: 0, marcar: false};
export const fijarSolPiezas = (sol: SolMapa | null, marcar: boolean) => {
  estado.calidez = sol ? sol.calidez : 0;
  estado.marcar = marcar;
};
export const calidezPiezas = () => estado.calidez;

/** Alfa con que se marcan los píxeles de las piezas 3D en el lienzo del mapa (el resto queda a 1). */
export const ALFA_MARCA = 254 / 255;
/** Alfa de los calcos y delantales recortados (grava, hollín): también fuera del viraje, pero distinguibles en las pruebas. */
export const ALFA_CALCO = 253 / 255;

/** k de hora dorada (0 a 16° de elevación o más, 1 a 10°): el mismo umbral que la película (calidez 0,8 → 1). */
export const kDorada = (calidez: number) => Math.min(1, Math.max(0, (calidez - 0.8) / 0.2));

/** Color e intensidad del sol directo, del cielo y del suelo para las piezas 3D con la calidez dada (exportado para la prueba). */
export const luzPiezas = (calidez: number) => {
  const k = kDorada(calidez);
  return {
    // Sol a 10–16°: luz de ~3 000–3 500 K (R/B ≈ 1,55 en la luz; en el acero, ≈ 1,2); al mediodía el blanco cálido de siempre.
    sol: new THREE.Color('#FFF1DE').lerp(new THREE.Color('#FFE0BA'), k),
    intSol: 2.3 + 0.2 * k,
    // Cielo azul profundo con el sol bajo: las sombras del acero se leen frías (B > R).
    cielo: new THREE.Color('#B9CCE4').lerp(new THREE.Color('#8FA9DA'), k),
    suelo: new THREE.Color('#4E5248').lerp(new THREE.Color('#3E4440'), k),
    intCielo: 1.35 - 0.1 * k,
  };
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
  if (!estado.marcar) return;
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
    const marca = !malla ? null : !x.transparent ? matMarca : marcaRecortada(x);
    if (marca) { cambios.push([o as THREE.Mesh, m]); (o as THREE.Mesh).material = marca; } else if (!x.transparent) ocultos.push(o);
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
