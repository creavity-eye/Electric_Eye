// Zonas desbrozadas del mundo (claro de una plataforma de lanzamiento, src/plataforma-terreno.ts): ninguna capa de
// vegetación (árboles 3D de src/arboles3d.ts) planta dentro. Cada zona se da en su marco local (m, girado `giro` rad
// alrededor de z desde x = este, y = norte) con una función «dentro».
type Zona = {lon: number; lat: number; kx: number; ky: number; giro: number; radio: number; dentro: (x: number, y: number) => boolean};
const zonas = new Map<string, Zona>();
let version = 0;

/** Registra (o reemplaza) una zona despejada centrada en [lon, lat]; `radio` (m) acota la búsqueda. */
export const despejar = (id: string, lon: number, lat: number, giro: number, radio: number, dentro: (x: number, y: number) => boolean) => {
  const ky = 110540, kx = 111320 * Math.cos((lat * Math.PI) / 180);
  const z = zonas.get(id);
  if (z && z.lon === lon && z.lat === lat && z.giro === giro && z.radio === radio) return;
  zonas.set(id, {lon, lat, kx, ky, giro, radio, dentro});
  version++;
};
export const quitarDespeje = (id: string) => {
  if (zonas.delete(id)) version++;
};
/** Cambia cada vez que se añade o quita una zona (para rehacer lo plantado). */
export const versionDespejes = () => version;

/** ¿Está [lon, lat] dentro de alguna zona despejada? */
export const despejado = (lon: number, lat: number) => {
  for (const z of zonas.values()) {
    const ex = (lon - z.lon) * z.kx, ny = (lat - z.lat) * z.ky;
    if (Math.abs(ex) > z.radio || Math.abs(ny) > z.radio) continue;
    const c = Math.cos(-z.giro), s = Math.sin(-z.giro);
    if (z.dentro(ex * c - ny * s, ex * s + ny * c)) return true;
  }
  return false;
};
