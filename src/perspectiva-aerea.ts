// Perspectiva aérea en TODOS los estilos (directives/estilo-cine-realista.md, regla 8: «contraste a 5 km ≤ 60 % del de
// primer plano; niebla tintada al cielo»). Con la cámara inclinada, cada fila de la pantalla mira el suelo a una
// distancia distinta: se calcula esa distancia con la geometría de la cámara de MapLibre (campo vertical 36,87°, cámara a
// 1,5 altos de pantalla del centro) y se funde con una bruma 1 − e^(−d/V). Tinte: cálido mirando hacia el sol bajo
// (luz dispersada hacia delante) y frío de espaldas o en sombra (cielo azul), con la calidez del sol de src/sol-mapa.ts.
// La distancia cuenta desde el 30 % superior del cuadro: primer plano y acción limpios; solo el fondo se funde (regla
// del 11-11: el contraste del cuadro nunca baja respecto al de antes). Gráficos y noche: sin bruma (techo 0); su
// profundidad la dan las sombras del relieve.
// Estilos de foto: V = 6 km, techo 0,72 → a 5 km del primer plano el contraste queda al 59 % (regla 8). Gráficos: más limpio (V 20 km, techo 0,45),
// para ganar profundidad sin volverse foto. Noche: bruma azul oscura y tenue. Con poca inclinación (< 50°), nada (la bruma bajaba el contraste del cuadro: prueba-perfil-luz, 11-11).
import type {EstiloId, OpcionesEstilo} from './proyecto';
import type {SolMapa} from './sol-mapa';

const FOV = (36.87 * Math.PI) / 180;
const M_MUNDO = 40075016.686;

/** Distancia horizontal (km) desde la cámara al suelo visto en la fracción `yFrac` del alto (0 arriba, 1 abajo); Infinity = cielo. */
export const distanciaFila = (yFrac: number, zoom: number, inclinacion: number, lat: number, altoPx: number) => {
  const mpp = (M_MUNDO * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);
  const camCentro = (0.5 / Math.tan(FOV / 2)) * altoPx * mpp; // metros de la cámara al centro
  const p = (inclinacion * Math.PI) / 180;
  const H = camCentro * Math.cos(p);
  const ang = p + Math.atan((0.5 - yFrac) * 2 * Math.tan(FOV / 2));
  if (ang >= Math.PI / 2 - 0.002) return Infinity;
  return (H * Math.tan(ang)) / 1000;
};

export type PerfilBruma = {visibilidadKm: number; techo: number; /** Zoom desde el que entra (a escala de continente, menos). */ zoomDesde: number; frio: [number, number, number]; calido: [number, number, number]};
const NOCHE = new Set(['noche', 'luces', 'noche-dramatica']);
const FOTO = new Set(['hiperreal', 'satelite', 'tierra']);
export const perfilBruma = (estilo?: EstiloId | string, o?: Partial<OpcionesEstilo>): PerfilBruma => {
  if (estilo && NOCHE.has(estilo)) return {visibilidadKm: 40, techo: 0, zoomDesde: 6, frio: [16, 22, 38], calido: [30, 28, 40]};
  if ((estilo && FOTO.has(estilo)) || o?.acabado === 'hiperreal') return {visibilidadKm: 6, techo: 0.3, zoomDesde: 5, frio: [168, 188, 212], calido: [236, 212, 182]};
  return {visibilidadKm: 20, techo: 0, zoomDesde: 7, frio: [196, 206, 218], calido: [238, 222, 200]};
};

/** Fuerza de la bruma (0–1) a d km. */
export const brumaA = (dKm: number, perfil: PerfilBruma) =>
  !Number.isFinite(dKm) ? perfil.techo : perfil.techo * (1 - Math.exp(-Math.max(0, dKm) / perfil.visibilidadKm));

/** Tinte: de cara al sol bajo, cálido; de espaldas, frío. rumbo = rumbo de la cámara (°). */
export const tinteBruma = (perfil: PerfilBruma, sol: SolMapa | null, rumbo = 0): [number, number, number] => {
  if (!sol) return perfil.frio;
  const frente = Math.max(0, Math.cos(((rumbo - sol.azimut) * Math.PI) / 180));
  const k = Math.min(1, sol.calidez * (0.15 + 0.85 * frente));
  return perfil.frio.map((v, i) => Math.round(v + (perfil.calido[i] - v) * k)) as [number, number, number];
};

export type VistaBruma = {zoom: number; inclinacion: number; lat?: number; rumbo?: number; /** Alto del mapa en px CSS (la escala de MapLibre). */ altoCss?: number};
/** Pinta la perspectiva aérea sobre ctx (después del mapa, antes del etalonaje). Devuelve true si pintó. */
export const pintarPerspectivaAerea = (ctx: CanvasRenderingContext2D, w: number, h: number, v: VistaBruma | undefined,
  estilo: EstiloId | undefined, o: Partial<OpcionesEstilo>, sol: SolMapa | null) => {
  if (!v || v.inclinacion < 50 || o.perspectivaAerea === false) return false;
  const perfil = perfilBruma(estilo, o);
  const entra = Math.min(1, (v.inclinacion - 50) / 12) * Math.min(1, Math.max(0, (v.zoom - perfil.zoomDesde) / 2));
  if (entra <= 0) return false;
  const [r, g, b] = tinteBruma(perfil, sol, v.rumbo ?? 0);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  let alguna = false;
  const d0 = distanciaFila(0.6, v.zoom, v.inclinacion, v.lat ?? 0, v.altoCss ?? h);
  for (let i = 0; i <= 16; i++) {
    const y = i / 16;
    // Entrada suave (smoothstep) desde el 45 % del alto hacia arriba: sin escalón de bruma (lámina de Taiwán, 11-11).
    const t = Math.min(1, Math.max(0, (0.45 - y) / 0.45));
    const a = entra * t * t * (3 - 2 * t) * brumaA(distanciaFila(y, v.zoom, v.inclinacion, v.lat ?? 0, v.altoCss ?? h) - d0, perfil);
    if (a > 0.004) alguna = true;
    grad.addColorStop(y, `rgba(${r},${g},${b},${a.toFixed(4)})`);
  }
  if (!alguna) return false;
  ctx.save();
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  return true;
};
