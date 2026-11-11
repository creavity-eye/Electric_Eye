// Mapa de entorno del cielo real de la escena (sin archivos): cúpula con el degradado de cielo, bruma en el horizonte,
// suelo verde-pardo y el disco del sol en su azimut/elevación, filtrada con PMREM. Da reflejos coherentes con la luz a
// TODO metal y pintura de las piezas 3D (acero de Starship, torre, tanques), no solo al casco con su mapa propio.
// Uno por renderer y sol (se rehace si el sol cambia > 2°). General: vale para cualquier sitio y hora.
import * as THREE from 'three';

/** Escena de la cúpula (también para pruebas): sol en grados (azimut desde el norte, horario; elevación). */
export const escenaCielo = (az = 250, el = 20, cielo = '#8FB0CF', horizonte = '#E3E4DE', suelo = '#4E5A3E') => {
  const e = new THREE.Scene();
  const a = (az * Math.PI) / 180, h = (el * Math.PI) / 180;
  // Marco de las piezas: x este, y norte, z arriba.
  const dirSol = new THREE.Vector3(Math.sin(a) * Math.cos(h), Math.cos(a) * Math.cos(h), Math.sin(h));
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {uCielo: {value: new THREE.Color(cielo)}, uHor: {value: new THREE.Color(horizonte)}, uSuelo: {value: new THREE.Color(suelo)},
      uSol: {value: dirSol}, uCalor: {value: Math.max(0, 1 - el / 35)}},
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 uCielo, uHor, uSuelo, uSol; uniform float uCalor; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float z = d.z;
        vec3 c = z > 0. ? mix(uHor, uCielo, pow(clamp(z, 0., 1.), 0.45)) : mix(uHor * 0.8, uSuelo, clamp(-z * 6., 0., 1.));
        float s = max(dot(d, uSol), 0.);
        c += vec3(1., 0.85 - 0.2 * uCalor, 0.6 - 0.3 * uCalor) * (pow(s, 900.) * 60. + pow(s, 12.) * 0.6);
        gl_FragColor = vec4(c, 1.); }`,
  });
  e.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), mat));
  e.userData.dirSol = dirSol;
  return e;
};

const cache = new WeakMap<THREE.WebGLRenderer, {az: number; el: number; t: THREE.Texture}>();
/** Textura PMREM del cielo para `escena.environment`. */
export const entornoCielo = (renderer: THREE.WebGLRenderer, az: number, el: number) => {
  const c = cache.get(renderer);
  if (c && Math.abs(c.az - az) < 2 && Math.abs(c.el - el) < 2) return c.t;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const t = pmrem.fromScene(escenaCielo(az, el), 0, 0.1, 100, {size: 128}).texture;
  pmrem.dispose();
  c?.t.dispose();
  cache.set(renderer, {az, el, t});
  return t;
};
