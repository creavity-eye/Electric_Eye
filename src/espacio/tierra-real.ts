// Tierra real para los planos cercanos de órbita (src/vista-espacial.ts): las mismas texturas del viaje al espacio
// (Blue Marble NG 8192×4096, relieve SRTM/GMTED, nubes reales VIIRS, máscara de agua y luces Black Marble; ver
// src/espacio/escena.ts) y la atmósfera física de Bruneton (src/espacio/atmosfera.ts): suelo con la luz del Sol y del
// cielo, sombra de las nubes, brillo del Sol en el mar, terminador con luces de ciudad, perspectiva aérea y el limbo
// azul fino de 60 km. Todo función de la cámara, del Sol y del giro de la Tierra: determinista por fotograma.
//
// La esfera es THREE.SphereGeometry (eje +Y = polo norte; u = (lon + 180) / 360, v = 1 en el polo norte).
import * as THREE from 'three';
import {cargarTablas, GLSL_ATMOSFERA, SUELO_KM, TECHO_KM, type TablasAtmosfera, uniformesAtmosfera} from './atmosfera';

const RUTAS = {color: '/espacio/tierra-color-8192.webp', relieve: '/espacio/tierra-relieve-4096.webp', aux: '/espacio/tierra-aux-4096.webp'};
export type TierraReal = {color: THREE.Texture; relieve: THREE.Texture; aux: THREE.Texture; tablas: TablasAtmosfera | null};
let carga: Promise<TierraReal | null> | null = null;
let lista: TierraReal | null = null;

export const tierraRealLista = () => lista;
export const cargarTierraReal = () => {
  if (carga) return carga;
  const cargador = new THREE.TextureLoader();
  const tex = (url: string, datos: boolean) => cargador.loadAsync(url).then((t) => {
    t.colorSpace = datos ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.wrapS = THREE.RepeatWrapping;
    return t;
  });
  carga = Promise.all([tex(RUTAS.color, false), tex(RUTAS.relieve, true), tex(RUTAS.aux, true), cargarTablas().catch(() => null)])
    .then(([color, relieve, aux, tablas]) => (lista = {color, relieve, aux, tablas}))
    .catch((e) => {
      console.warn('[órbita] sin la Tierra real:', e);
      carga = null;
      return null;
    });
  return carga;
};

const VERT = /* glsl */ `
  varying vec2 vUv; varying vec3 vLocal; varying vec3 vMundo; varying vec3 vN;
  void main() {
    vUv = uv; vLocal = normalize(position);
    vec4 w = modelMatrix * vec4(position, 1.0); vMundo = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const FRAG = /* glsl */ `
  uniform sampler2D mapa; uniform sampler2D relieve; uniform sampler2D aux; uniform vec3 sol; uniform vec3 centro;
  uniform float radio; uniform float hNubes; uniform float hayTex; uniform mat3 giro;
  varying vec2 vUv; varying vec3 vLocal; varying vec3 vMundo; varying vec3 vN;
  #include <common>
  ${GLSL_ATMOSFERA}
  void main() {
    vec3 n = normalize(vN);
    vec3 arriba = vLocal;
    // Marco local (polo en +Y): este y norte de la esfera de three.
    vec3 este = normalize(vec3(-arriba.z, 0.0, arriba.x) * -1.0 + vec3(0.0, 0.0, 1e-6));
    vec3 norte = normalize(cross(arriba, este));
    mat3 m = giro;
    vec3 base = hayTex > 0.5 ? texture2D(mapa, vUv).rgb : vec3(0.03, 0.08, 0.16);
    vec4 ax = hayTex > 0.5 ? texture2D(aux, vUv) : vec4(0.0, 1.0, 0.0, 0.0);
    vec3 nm = hayTex > 0.5 ? texture2D(relieve, vUv).xyz * 2.0 - 1.0 : vec3(0.0, 0.0, 1.0);
    vec3 nr = normalize(m * normalize(este * nm.x + norte * nm.y + arriba * nm.z));
    vec3 P = n * (ATMOSPHERE.bottom_radius + 0.02);
    vec3 cam = (cameraPosition - centro) * kAtm;
    vec3 V = normalize(cameraPosition - vMundo);
    // Sombra de las nubes: la nube entre el punto y el Sol, a hNubes de altura, desplazada en el plano tangente.
    vec3 solLocal = transpose(m) * sol;
    vec3 tang = solLocal - arriba * dot(arriba, solLocal);
    float cz = max(dot(arriba, solLocal), 0.12);
    float coslat = max(sqrt(1.0 - arriba.y * arriba.y), 0.05);
    vec2 desp = vec2(dot(tang, este) / coslat / (2.0 * PI), dot(tang, norte) / PI) * (hNubes / cz);
    float nubeSol = hayTex > 0.5 ? texture2D(aux, vUv + desp).r : 0.0;
    float nubes = ax.r;
    float agua = ax.g;
    vec3 cieloIrr;
    vec3 solIrr = GetSunAndSkyIrradiance(P, nr, sol, cieloIrr);
    vec3 cieloN;
    vec3 solIrrN = GetSunAndSkyIrradiance(P, n, sol, cieloN);
    vec3 suelo = base * (solIrr * (1.0 - 0.5 * nubeSol) + cieloIrr) * RECIPROCAL_PI;
    // Mar: reflejo del Sol (Blinn-Phong ancho + núcleo) con la luz que atraviesa el aire.
    vec3 H = normalize(sol + V);
    float nh = max(dot(n, H), 0.0);
    suelo += solIrrN * (pow(nh, 2500.0) * 1.2 + pow(nh, 220.0) * 0.03) * agua * (1.0 - nubes);
    vec3 nube = vec3(0.92) * (solIrrN + cieloN) * RECIPROCAL_PI;
    vec3 sup = mix(suelo, nube, nubes * 0.9);
    // Noche: luces de ciudad (Black Marble), cálidas, bajo las nubes; se apagan con el crepúsculo.
    float dia = smoothstep(-0.12, 0.08, dot(n, sol));
    sup += vec3(1.0, 0.70, 0.35) * ax.b * ax.b * (1.0 - dia) * (1.0 - 0.7 * nubes) * 0.02;
    vec3 trans;
    vec3 aire = GetSkyRadianceToPoint(cam, P, 0.0, sol, trans);
    gl_FragColor = vec4(tonoAtm(sup * trans + aire), 1.0);
  }`;

const FRAG_LIMBO = /* glsl */ `
  uniform vec3 sol; uniform vec3 centro; uniform float radio;
  varying vec3 vMundo;
  #include <common>
  ${GLSL_ATMOSFERA}
  void main() {
    vec3 o = cameraPosition - centro;
    vec3 v = normalize(vMundo - cameraPosition);
    float t = -dot(o, v); vec3 c = o + v * t;
    if (dot(c, c) < radio * radio && t > 0.0) discard;
    vec3 trans;
    vec3 L = GetSkyRadiance(o * kAtm, v, 0.0, sol, trans);
    gl_FragColor = vec4(tonoAtm(L), 1.0);
  }`;

/** Tierra (esfera de radio km) y su atmósfera; `actualizar` pone el Sol y el centro de cada fotograma. */
export const crearTierraReal = (radioKm: number) => {
  const t = lista;
  const comunes = () => ({sol: {value: new THREE.Vector3(1, 0, 0)}, centro: {value: new THREE.Vector3()}, radio: {value: radioKm},
    ...uniformesAtmosfera(t?.tablas ?? null)});
  const mat = new THREE.ShaderMaterial({vertexShader: VERT, fragmentShader: FRAG,
    uniforms: {...comunes(), mapa: {value: t?.color ?? null}, relieve: {value: t?.relieve ?? null}, aux: {value: t?.aux ?? null},
      hayTex: {value: t ? 1 : 0}, hNubes: {value: 6 / radioKm}, giro: {value: new THREE.Matrix3()}}});
  mat.uniforms.kAtm.value = SUELO_KM / radioKm;
  // Exposición de cámara en órbita (suelo de día sin quemar: azul del mar y nubes blancas, como las fotos de la ISS).
  mat.uniforms.exposicion.value = 3.2;
  const tierra = new THREE.Mesh(new THREE.SphereGeometry(radioKm, 256, 128), mat);
  const matL = new THREE.ShaderMaterial({
    vertexShader: 'varying vec3 vMundo; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vMundo = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: FRAG_LIMBO, uniforms: comunes(), side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false});
  matL.uniforms.kAtm.value = SUELO_KM / radioKm;
  matL.uniforms.exposicion.value = 3.2;
  const limbo = new THREE.Mesh(new THREE.SphereGeometry((radioKm * TECHO_KM) / SUELO_KM, 192, 96), matL);
  tierra.add(limbo);
  const actualizar = (sol: THREE.Vector3) => {
    tierra.updateMatrixWorld();
    for (const m of [mat, matL]) {
      m.uniforms.sol.value.copy(sol);
      m.uniforms.centro.value.setFromMatrixPosition(tierra.matrixWorld);
    }
    mat.uniforms.giro.value.setFromMatrix4(new THREE.Matrix4().extractRotation(tierra.matrixWorld));
  };
  return {tierra, actualizar, conTexturas: Boolean(t)};
};
