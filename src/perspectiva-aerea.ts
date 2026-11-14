// Perspectiva aérea en TODOS los estilos (directives/estilo-cine-realista.md, regla 8: «contraste a 5 km ≤ 60 % del de
// primer plano; niebla tintada al cielo»). Con la cámara inclinada, cada fila de la pantalla mira el suelo a una
// distancia distinta: se calcula esa distancia con la geometría de la cámara de MapLibre (campo vertical 36,87°, cámara a
// 1,5 altos de pantalla del centro) y se funde con una bruma 1 − e^(−d/V). Tinte: cálido mirando hacia el sol bajo
// (luz dispersada hacia delante) y frío de espaldas o en sombra (cielo azul), con la calidez del sol de src/sol-mapa.ts.
// La distancia cuenta desde el 30 % superior del cuadro: primer plano y acción limpios; solo el fondo se funde (regla
// del 11-11: el contraste del cuadro nunca baja respecto al de antes). Gráficos y noche: sin bruma (techo 0); su
// profundidad la dan las sombras del relieve y un velo tenue.
// Estilos de foto: V = 4,5 km, techo 0,62 → a 5 km del primer plano el contraste queda al 58 % (regla 8). Gráficos: más limpio (V 12 km, techo 0,22),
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
/** Altura (km) de la cámara de MapLibre sobre el suelo del centro de la vista (la misma geometría que distanciaFila). */
export const alturaCamaraKm = (zoom: number, inclinacion: number, lat: number, altoPx: number) =>
  ((0.5 / Math.tan(FOV / 2)) * altoPx * (M_MUNDO * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom)) * Math.cos((inclinacion * Math.PI) / 180) / 1000;

export type PerfilBruma = {visibilidadKm: number; techo: number; /** Zoom desde el que entra (a escala de continente, menos). */ zoomDesde: number; frio: [number, number, number]; calido: [number, number, number];
  /** Inclinación (°) desde la que entra y grados hasta tenerla entera (por defecto 50 y 12). */ inclinacionDesde?: [number, number];
  /** Parte del tinte cálido que lleva el aire de espaldas al sol con sol bajo (por defecto 0,15). */ calidoBase?: number};
const NOCHE = new Set(['noche', 'luces', 'noche-dramatica']);
const FOTO = new Set(['hiperreal', 'satelite', 'tierra']);
export const perfilBruma = (estilo?: EstiloId | string, o?: Partial<OpcionesEstilo>): PerfilBruma => {
  if (estilo && NOCHE.has(estilo)) return {visibilidadKm: 40, techo: 0, zoomDesde: 6, frio: [16, 22, 38], calido: [30, 28, 40]};
  // 11-11 «más brutal»: la bruma se funde en modo PANTALLA (screen): levanta las sombras lejanas hacia el color del cielo
  // pero no apaga la nieve ni las luces (con mezcla normal la nieve de los Alpes pasaba a gris y el contraste del satélite
  // caía de 0,87 a 0,72). V 4,5 km, techo 0,72 y tinte claro → contraste local a 5 km = 59 % del primer plano (regla 8
  // cumplida de nuevo; antes 0,83). Solo en el 45 % superior y desde la distancia del primer plano.
  if ((estilo && FOTO.has(estilo)) || o?.acabado === 'hiperreal') return {visibilidadKm: 4.5, techo: 0.72, zoomDesde: 5, frio: [200, 214, 228], calido: [244, 228, 200], inclinacionDesde: [30, 15], calidoBase: 0.6};
  // Tinte del aire lejano medido en AI Telly (sexto superior de 17 planos aéreos, 12-11): de espaldas o de lado R/B
  // 0,85–0,96 (blanco azulado) y de cara al sol 1,01–1,05; nunca melocotón. Con [250, 228, 200] y la película de hora dorada
  // encima la bruma alta de Urabá salía naranja; ahora va tras la película (perspectivaTrasPelicula) con estos tintes.
  // Gráficos: velo de atlas muy tenue al fondo (profundidad sin volverse foto).
  return {visibilidadKm: 12, techo: 0.22, zoomDesde: 7, frio: [200, 210, 222], calido: [238, 224, 204]};
};

/** En los estilos de foto la bruma se pinta tras el etalonaje y la película (src/overlay.ts y src/compositor-gl.ts). */
export const perspectivaTrasPelicula = (estilo?: EstiloId | string) => Boolean(estilo && FOTO.has(estilo));

/** Luminancia (0–1) de un color RGB 0–255 (Rec. 709). */
const lumRGB = (c: readonly number[]) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
/** Contraste local que queda a d km (1 = intacto): en modo pantalla, d(salida)/d(entrada) = 1 − α·color. */
export const contrasteRestante = (dKm: number, perfil: PerfilBruma, tinte: readonly number[] = perfil.frio) => 1 - brumaA(dKm, perfil) * lumRGB(tinte);
/** Fuerza de la bruma (0–1) a d km. */
export const brumaA = (dKm: number, perfil: PerfilBruma) =>
  !Number.isFinite(dKm) ? perfil.techo : perfil.techo * (1 - Math.exp(-Math.max(0, dKm) / perfil.visibilidadKm));

/** Tinte: de cara al sol bajo, cálido; de espaldas, frío. rumbo = rumbo de la cámara (°). */
export const tinteBruma = (perfil: PerfilBruma, sol: SolMapa | null, rumbo = 0): [number, number, number] => {
  if (!sol) return perfil.frio;
  const frente = Math.max(0, Math.cos(((rumbo - sol.azimut) * Math.PI) / 180));
  // En los de foto el aire se calienta con la hora aunque se mire de espaldas al sol: en el vídeo de hora dorada de AI Telly
  // (us-space-force, 19 planos con R/B 1,25–1,6) el sexto de arriba da R/B 1,06–1,27 (mediana 1,23) y nunca el 1,3–1,4 de
  // la bruma melocotón; de día (vídeo del F-15) 0,85–0,96 y 1,01–1,05 de cara al sol.
  const k = Math.min(1, sol.calidez * (perfil.calidoBase ?? 0.15) + sol.calidez * (1 - (perfil.calidoBase ?? 0.15)) * frente);
  return perfil.frio.map((v, i) => Math.round(v + (perfil.calido[i] - v) * k)) as [number, number, number];
};

export type VistaBruma = {zoom: number; inclinacion: number; lat?: number; rumbo?: number; /** Alto del mapa en px CSS (la escala de MapLibre). */ altoCss?: number};
/** Degradado de la perspectiva aérea (color y 17 paradas de alfa en 0–1 del alto), o null si no hay bruma. */
export const degradadoPerspectiva = (h: number, v: VistaBruma | undefined, estilo: EstiloId | undefined, o: Partial<OpcionesEstilo>,
  sol: SolMapa | null): {color: [number, number, number]; paradas: [number, number][]} | null => {
  if (!v || o.perspectivaAerea === false) return null;
  const perfil = perfilBruma(estilo, o);
  // Desde qué inclinación entra: en los gráficos, 50° (la bruma bajaba su contraste); en los de foto, desde 30° y entera
  // a 45° (12-11, brecha medida con AI Telly: en sus planos aéreos el tercio de arriba sale 0,15–0,44 más claro que el de
  // abajo y el reel de Necoclí, a 50–58° y z8–13 con cientos de km de horizonte, daba −0,04: sin aire ninguno).
  const [inc0, incR] = perfil.inclinacionDesde ?? [50, 12];
  if (v.inclinacion < inc0) return null;
  const entra = Math.min(1, (v.inclinacion - inc0) / incR) * Math.min(1, Math.max(0, (v.zoom - perfil.zoomDesde) / 2));
  if (entra <= 0) return null;
  const color = tinteBruma(perfil, sol, v.rumbo ?? 0);
  const paradas: [number, number][] = [];
  let alguna = false;
  const d0 = distanciaFila(0.6, v.zoom, v.inclinacion, v.lat ?? 0, v.altoCss ?? h);
  for (let i = 0; i <= 16; i++) {
    const y = i / 16;
    // Entrada suave (smoothstep) desde el 45 % del alto hacia arriba: sin escalón de bruma (lámina de Taiwán, 11-11).
    const t = Math.min(1, Math.max(0, (0.45 - y) / 0.45));
    const a = entra * t * t * (3 - 2 * t) * brumaA(distanciaFila(y, v.zoom, v.inclinacion, v.lat ?? 0, v.altoCss ?? h) - d0, perfil);
    if (a > 0.004) alguna = true;
    paradas.push([y, +a.toFixed(4)]);
  }
  return alguna ? {color, paradas} : null;
};

/** Pinta la perspectiva aérea sobre ctx (después del mapa, antes del etalonaje). Devuelve true si pintó. */
export const pintarPerspectivaAerea = (ctx: CanvasRenderingContext2D, w: number, h: number, v: VistaBruma | undefined,
  estilo: EstiloId | undefined, o: Partial<OpcionesEstilo>, sol: SolMapa | null) => {
  const d = degradadoPerspectiva(h, v, estilo, o, sol);
  if (!d) return false;
  const [r, g, b] = d.color;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  for (const [y, a] of d.paradas) grad.addColorStop(y, `rgba(${r},${g},${b},${a.toFixed(4)})`);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  return true;
};
