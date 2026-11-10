// Carpeta de los datos grandes (fuera de git y de dist/): GEBCO, textura EOX, batimetría de AWS…
// $EE_DATOS_GRANDES si está; si no, la primera que ya tenga la subcarpeta pedida entre <repo>/datos-grandes, la de
// Linux (/tmp/claude-0/datos-grandes) y la del usuario (~/ElectricEye-datos). Antes cada servidor miraba una sola (Vite y
// servidor/iniciar.mjs en <repo>, la textura en /tmp…) y la batimetría bajada por un camino no la veía el otro: el mar del
// Hiperreal salía liso (10-11). Sin ninguna, la de la textura (por defecto de la plataforma).
import {existsSync} from 'node:fs';
import {homedir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const PLATAFORMA = process.platform === 'linux' ? '/tmp/claude-0/datos-grandes' : join(homedir(), 'ElectricEye-datos');
/** Carpeta base de datos grandes que contiene `sub` (o la de la plataforma si ninguna la tiene). */
export const rutaDatosGrandes = (sub = '') => {
  if (process.env.EE_DATOS_GRANDES) return process.env.EE_DATOS_GRANDES;
  return [join(RAIZ, 'datos-grandes'), PLATAFORMA].find((c) => existsSync(join(c, sub))) ?? PLATAFORMA;
};
