// Estaciones espaciales actuales con su diseño exacto (encargo «espacio-estaciones»). Regla del usuario: «100 % exacto;
// si no se logra, mejor no hacerlo». Por eso aquí solo entra lo que se puede comprobar:
//
//  · ISS — el modelo oficial de NASA (NASA 3D Resources, «International Space Station (ISS) (D) (IGOAL)», hecho por el
//    Integrated Graphics, Operations and Analysis Laboratory del JSC con la configuración actual: Nauka, Prichal, iROSA,
//    Bishop, BEAM). Convertido con scripts/estaciones/convertir-iss.mjs: los datos del CAD vienen en pulgadas y la raíz
//    del .glb publicado los escalaba con −0,00258 en los tres ejes (una inversión: la estación salía en espejo, con Kibo a
//    estribor; la foto iss072e316172 la tiene a babor). Aquí: pulgadas → metros sin espejo, paneles a beta 0 (como en
//    la medida de NASA de punta a punta), tornillería suelta < 0,3 m quitada y malla simplificada (2,55 M → 0,85 M
//    triángulos, texturas WebP 512 px): 13,6 MB. La prueba (scripts/prueba-estaciones.mjs) mide el .glb contra NASA ±2 %.
//  · Tiangong — descartada: ni CMSA ni nadie publica un modelo oficial o con licencia libre y fiel, y CMSA solo publica
//    largo, diámetro y masa de cada módulo (Tianhe 16,6 × 4,2 m; Wentian y Mengtian 17,9 × 4,2 m), no la envergadura ni
//    el ancho de los paneles, los radiadores ni la posición de los puertos. Un modelo hecho a ojo no pasaría ±2 % en lo que
//    se ve (los paneles de 55 m), así que no se incluye (docs/ESTACIONES.md).
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/** Puerto de acoplamiento: posición (m) en el marco de la pieza y sentido hacia fuera. */
export type Puerto = {
  id: string;
  nombre: string;
  nombre_en: string;
  /** Módulo que lo lleva. */
  modulo: string;
  /** Marco de la pieza (m): x = avance (velocidad), y = babor, z = cenit; origen en el centro de la planta, base abajo. */
  p: [number, number, number];
  /** Sentido hacia fuera (unitario, mismo marco). */
  dir: [number, number, number];
  /** Norma del mecanismo. */
  sistema: string;
  /** Quién lo usa (fuente: NASA / Roscosmos). */
  usan: string;
  usan_en: string;
};

export type Estacion = {
  nombre: string;
  nombre_en: string;
  /** [largo, ancho, alto] (m): largo = armadura de punta a punta de los paneles; ancho = un par de alas de punta a punta. */
  metros: [number, number, number];
  fuente: string;
  fuente_en: string;
  licencia: string;
  licencia_en: string;
  /** Órbita de referencia, para colocarla con elementos orbitales (docs/ESPACIO.md). */
  orbita: {inclinacionGrados: number; altitudKm: [number, number]; fuente: string; fuente_en: string};
  puertos: Puerto[];
  sinonimos: string[];
  crear: () => THREE.Group;
};

/** Caja del .glb convertido (m), medida en el propio archivo: x avance, y cenit (glTF), z estribor. */
const CAJA_ISS = {min: [-36.71, -22.116, -54.146], max: [36.707, 8.399, 54.145]};
const ESCALA_ISS = 1 / 108.29; // la dimensión mayor en planta (la armadura con los paneles) vale 1, como el resto del catálogo

const ARCHIVO_ISS = 'modelos/iss.glb';
let plantillaISS: THREE.Group | null = null;
let cargaISS: Promise<void> | null = null;
/** Esperas (ms) entre intentos de descarga del .glb de la ISS. */
const REINTENTOS_ISS = [500, 2000, 5000];

/** Gira el glTF (y arriba) al marco del mapa (z arriba), centra la planta y apoya la base en z = 0. */
const colocar = (escena: THREE.Object3D) => {
  const g = new THREE.Group();
  escena.rotation.x = Math.PI / 2;
  const cx = (CAJA_ISS.min[0] + CAJA_ISS.max[0]) / 2;
  const cz = (CAJA_ISS.min[2] + CAJA_ISS.max[2]) / 2;
  // Tras girar: x → x, y (cenit) → z, z (estribor) → −y.
  escena.position.set(-cx, cz, -CAJA_ISS.min[1]);
  // La escala va en un grupo interior: la capa 3D (y medirCuerpo) tocan la escala de la raíz; puesta en la raíz, la
  // capa la pisaba en las medidas pero no al dibujar y la ISS salía 108 veces más pequeña (solo se veía su sombra).
  const interior = new THREE.Group();
  interior.scale.setScalar(ESCALA_ISS);
  interior.add(escena);
  g.add(interior);
  g.userData.estacion = 'iss';
  return g;
};

/** Carga el .glb de la ISS (lo esperan el editor y el render antes de dibujar, vía precargarModelos). */
export const precargarEstaciones = () => {
  cargaISS ??= (async () => {
    try {
      const l = new GLTFLoader();
      l.setMeshoptDecoder(MeshoptDecoder);
      // Reintentos (puerta del 12-11: con la máquina cargada la descarga de 13,6 MB falló una vez y la ISS no salió en
      // ningún fotograma, 0 % de píxeles del modelo): un fallo pasajero no puede dejarla fuera de todo el vídeo.
      let gltf: Awaited<ReturnType<GLTFLoader['loadAsync']>> | null = null;
      for (let intento = 0; !gltf; intento++) {
        try {
          gltf = await l.loadAsync(new URL(ARCHIVO_ISS, document.baseURI).href);
        } catch (e) {
          if (intento >= REINTENTOS_ISS.length) throw e;
          console.warn(`[estaciones] reintento ${intento + 1} de ${ARCHIVO_ISS}`, e);
          await new Promise((r) => setTimeout(r, REINTENTOS_ISS[intento]));
        }
      }
      gltf.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = m.receiveShadow = false;
        // El .glb va cuantizado (KHR_mesh_quantization: posiciones en int16 normalizado). La capa 3D funde las mallas por
        // material y les aplica su matriz (src/optimizar3d.ts): sobre int16 normalizado eso recorta a [-1, 1] y la pieza
        // dejaba de verse (solo quedaba su sombra). Se pasa todo a Float32 al cargar.
        for (const [k, a] of Object.entries(m.geometry.attributes)) {
          const b = a as THREE.BufferAttribute;
          if (b.array instanceof Float32Array && !b.normalized && !(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) continue;
          const f = new Float32Array(b.count * b.itemSize);
          for (let i = 0; i < b.count; i++) for (let c = 0; c < b.itemSize; c++) f[i * b.itemSize + c] = b.getComponent(i, c);
          m.geometry.setAttribute(k, new THREE.BufferAttribute(f, b.itemSize));
        }
        m.geometry.computeBoundingBox();
        m.geometry.computeBoundingSphere();
      });
      plantillaISS = colocar(gltf.scene);
      // Lo que se construyó antes de que llegara (visor de Objetos abierto al instante): se cambia la caja por el modelo.
      for (const g of provisionales) {
        g.clear();
        g.add(plantillaISS.children[0].clone(true));
        delete g.userData.provisional;
      }
      provisionales.length = 0;
    } catch (e) {
      console.warn('[estaciones] no pude cargar', ARCHIVO_ISS, e);
      cargaISS = null; // la próxima precarga (otro fotograma, otro render) lo vuelve a intentar
    }
  })();
  return cargaISS;
};

/**
 * Hasta que llega el .glb: una caja de alambre con las medidas exactas del modelo (misma escala, para que la capa saque la
 * misma relación metros/unidad). En el editor y el render no se ve nunca: ambos esperan a precargarEstaciones.
 */
const provisionales: THREE.Group[] = [];
const provisional = () => {
  const s = CAJA_ISS.max.map((v, i) => v - CAJA_ISS.min[i]);
  const caja = new THREE.Mesh(new THREE.BoxGeometry(s[0], s[2], s[1]), new THREE.MeshStandardMaterial({color: '#C9CED4', wireframe: true}));
  caja.position.z = s[1] / 2;
  const interior = new THREE.Group();
  interior.scale.setScalar(ESCALA_ISS);
  interior.add(caja);
  const g = new THREE.Group();
  g.add(interior);
  g.userData.provisional = true;
  provisionales.push(g);
  return g;
};

const crearISS = () => {
  if (!plantillaISS) {
    void precargarEstaciones();
    return provisional();
  }
  return plantillaISS.clone(true);
};

// Puertos: centro de la cara de atraque, medido en el .glb (scripts/estaciones/puertos-iss.mjs; ±0,5 m) y pasado al
// marco de la pieza. Uso actual: NASA, «Visiting Vehicle» y blog de la estación (Harmony delantero y cenital con IDA-2 e
// IDA-3 para Dragon y Starliner); Roscosmos (Poisk, Rassvet, Prichal y popa del Zvezda para Soyuz y Progress).
const PUERTOS_ISS: Puerto[] = [
  {id: 'ida-2', nombre: 'IDA-2 (Harmony, delantero)', nombre_en: 'IDA-2 (Harmony, forward)', modulo: 'Harmony / PMA-2', p: [16.29, 0.17, 16.55], dir: [1, 0, 0],
    sistema: 'IDSS (International Docking System Standard)', usan: 'Crew Dragon, Cargo Dragon, Starliner', usan_en: 'Crew Dragon, Cargo Dragon, Starliner'},
  {id: 'ida-3', nombre: 'IDA-3 (Harmony, cenital)', nombre_en: 'IDA-3 (Harmony, zenith)', modulo: 'Harmony / PMA-3', p: [11.68, 0.17, 22.5], dir: [0, 0, 1],
    sistema: 'IDSS (International Docking System Standard)', usan: 'Crew Dragon, Cargo Dragon, Starliner', usan_en: 'Crew Dragon, Cargo Dragon, Starliner'},
  {id: 'poisk', nombre: 'Poisk (MRM-2, cenital)', nombre_en: 'Poisk (MRM-2, zenith)', modulo: 'Poisk', p: [-29.98, 0.72, 25.99], dir: [0, 0, 1],
    sistema: 'SSVP (sonda y cono ruso)', usan: 'Soyuz, Progress', usan_en: 'Soyuz, Progress'},
  {id: 'rassvet', nombre: 'Rassvet (MRM-1, nadir)', nombre_en: 'Rassvet (MRM-1, nadir)', modulo: 'Rassvet', p: [-11.17, -0.29, 10.88], dir: [0, 0, -1],
    sistema: 'SSVP (sonda y cono ruso)', usan: 'Soyuz, Progress', usan_en: 'Soyuz, Progress'},
  {id: 'zvezda-popa', nombre: 'Zvezda (popa)', nombre_en: 'Zvezda (aft)', modulo: 'Zvezda', p: [-35.68, 0.03, 18.12], dir: [-1, 0, 0],
    sistema: 'SSVP (sonda y cono ruso)', usan: 'Progress (y reelevaciones de órbita)', usan_en: 'Progress (and orbit reboosts)'},
  {id: 'prichal-nadir', nombre: 'Prichal (nadir)', nombre_en: 'Prichal (nadir)', modulo: 'Prichal', p: [-23.73, -0.01, 0.29], dir: [0, 0, -1],
    sistema: 'SSVP (sonda y cono ruso)', usan: 'Soyuz, Progress', usan_en: 'Soyuz, Progress'},
];

export const ESTACIONES: Record<string, Estacion> = {
  iss: {
    nombre: 'Estación Espacial Internacional (ISS)',
    nombre_en: 'International Space Station (ISS)',
    // NASA, «International Space Station Facts and Figures» (hoja de abril de 2020): Truss Length 357,5 ft (109 m) y
    // Solar Array Length 239,4 ft (73 m). Alto: medido en el modelo oficial con los paneles a beta 0 (NASA no lo publica).
    metros: [109, 73, 30.5],
    fuente: 'NASA, «International Space Station Facts and Figures» (2020): armadura de 109 m (357,5 ft) de punta a punta y alas de paneles de 73 m (239,4 ft); '
      + 'modelo oficial NASA 3D Resources «International Space Station (ISS) (D) (IGOAL)» (JSC IGOAL, github.com/nasa/NASA-3D-Resources, commit 11ebb4e), '
      + 'medido en el .glb: 108,3 × 73,4 m (−0,7 % y +0,6 %). Alto 30,5 m: medido en el modelo.',
    fuente_en: 'NASA, "International Space Station Facts and Figures" (2020): 109 m (357.5 ft) truss length tip to tip and 73 m (239.4 ft) solar array wings; '
      + 'official NASA 3D Resources model "International Space Station (ISS) (D) (IGOAL)" (JSC IGOAL, github.com/nasa/NASA-3D-Resources, commit 11ebb4e), '
      + 'measured in the .glb: 108.3 × 73.4 m (−0.7 % and +0.6 %). Height 30.5 m: measured on the model.',
    licencia: 'NASA 3D Resources: «libres y sin copyright» (README del repositorio; ficha: NASA Open Source Agreement 1.3). Uso según las normas de medios de NASA '
      + '(nasa.gov/nasa-brand-center/images-and-media): se cita «NASA» como fuente y no implica respaldo de NASA; no lleva logotipos de NASA.',
    licencia_en: 'NASA 3D Resources: "free and without copyright" (repository README; metadata: NASA Open Source Agreement 1.3). Used under the NASA media guidelines '
      + '(nasa.gov/nasa-brand-center/images-and-media): credited to "NASA", no NASA endorsement implied; no NASA insignia.',
    orbita: {inclinacionGrados: 51.64, altitudKm: [370, 460], fuente: 'NASA: órbita de 51,6° de inclinación a unos 400 km (varía con las reelevaciones)',
      fuente_en: 'NASA: 51.6° inclination orbit at about 400 km (varies with reboosts)'},
    puertos: PUERTOS_ISS,
    sinonimos: ['iss', 'estacion espacial internacional', 'international space station', 'estacion espacial', 'space station', 'eei'],
    crear: crearISS,
  },
};
