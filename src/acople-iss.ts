// La ISS real como objetivo del acoplamiento de Starship (src/orbita-acople.ts, src/vista-espacial.ts): modelo oficial de
// NASA (src/estaciones-espaciales.ts) y uno de sus 6 puertos medidos.
//
// Puerto: IDA-2, el adaptador IDSS del extremo delantero de Harmony (PMA-2), el que usan las naves de carga y
// tripulación de EE. UU. (Cargo Dragon, Crew Dragon, Starliner). Mira hacia delante (+V-bar), así que la nave llega por
// el eje de la velocidad.
// Aproximación real de un vehículo visitante a IDA-2 (NASA, blogs de misión CRS/Crew «Rendezvous and Proximity
// Operations»; IDSS IDD rev. E): faseo por debajo y detrás de la estación, entrada al elipsoide de aproximación
// (4 × 2 × 2 km), paso por debajo (R-bar) al eje +V-bar, punto de espera a 220 m (fuera de la esfera de exclusión de
// 200 m), otro a 20 m en el eje de atraque y avance final a ~0,1 m/s hasta el contacto (captura blanda a 0,03–0,1 m/s).
// Starship nunca se ha acoplado a la ISS: el acoplamiento sigue siendo un CONCEPTO (marca visible); la estación, el
// puerto y el perfil son reales.
import {registrarObjetivoAcople} from './orbita-acople';
import {ESTACIONES} from './estaciones-espaciales';

const ISS = ESTACIONES.iss;
export const PUERTO_ACOPLE_ISS = ISS.puertos.find((x) => x.id === 'ida-2')!;

// Extensión del cuerpo detrás del puerto a lo largo del eje de atraque (x): del puerto (x = 16,29 m) a la popa del
// Zvezda (−35,68 m) y la caja del modelo (−36,71 m).
const LARGO = PUERTO_ACOPLE_ISS.p[0] + 36.71;

registrarObjetivoAcople({
  id: 'iss',
  nombre: 'ISS',
  nombre_en: 'ISS',
  largo: Math.round(LARGO * 10) / 10,
  radio: ISS.metros[0] / 2,
  encara: 'proa',
  trasvase: {es: 'Carga presurizada por IDA-2 (Harmony)', en: 'Pressurized cargo through IDA-2 (Harmony)'},
  concepto: true,
  fuente: {es: 'NASA: modelo oficial de la ISS, puertos medidos y perfil de encuentro de los vehículos visitantes; IDSS',
    en: 'NASA: official ISS model, measured ports and visiting vehicle rendezvous profile; IDSS'},
  puerto: {id: PUERTO_ACOPLE_ISS.id, es: PUERTO_ACOPLE_ISS.nombre, en: PUERTO_ACOPLE_ISS.nombre_en},
  aproximacion: {eje: {es: 'Llegada por debajo (R-bar) y final por el eje de la velocidad (+V-bar)',
    en: 'Arrival from below (R-bar), final along the velocity vector (+V-bar)'}, cierre: 0.1},
});
export {objetivoAcople, solapeAcople} from './orbita-acople';
