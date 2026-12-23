import {actualizarPlanoDesierto, actualizarTejadosRegion, CAPA_LUGARES_OSM, tamanoLugar} from './ciudad2d';
import {desiertoRegion} from './desierto-region';
import {FUENTE_CIUDAD} from './ciudad3d';
import * as LG from './lenguaje-grafico';
import {fijarSolPiezas, kDorada} from './luz-piezas3d';
import {peliculaDe} from './lente-mapa';
import {fijarIdiomaMision, placasMision} from './mision-starship';
import {fijarAgua} from './agua-viva';
import {fijarCosta} from './costa-viva';
import {esNoche} from './luces-noche';
import {solMapa} from './sol-mapa';
import {LngLat, MercatorCoordinate, Point, type FilterSpecification, type GeoJSONSource, type LayerSpecification, type Map as MapLibre} from 'maplibre-gl';
import {anotar, medir} from './perfil';
import polygonClipping, {type MultiPolygon, type Polygon as PolyClip} from 'polygon-clipping';
import {circulo, densificar, flechaGruesa, puntoEnLinea, recortar, rumboFinal, visibilidad} from './geo';
import {dibujarBandera, hayBandera} from './banderas';
import {cajaTinta, esSoldado, nombreIcono, silueta, soldadoPara} from './iconos';
import {cargarFuentesLider, crearFichaLider, dibujarFichaEmblema, dibujarFichaLider, FICHA_LIDER, rotuloDe} from './lider';
import {cortesDe, desfaseZoom, planoEn, planosDe, ponerVista, vistaEn} from './camara';
import {pintarEncima, relevoDe, vidaEnPlanos, visibilidadConCortes} from './geo';
import {ANCLAS_PAIS, CORTOS_ES, escalaPuntos, ESPACIADO_PAIS, ESTILOS_FOTO, filtroSinOcultos, tamanoPaisPlanoPx, tamanoPaisPx, ZOOM_URBANO} from './estilos';
import {fijarDecorado} from './decorado';
import {fijarMultitud} from './multitud';
import {fijarModelos, largoUnidadM, liberarCara, modeloPara, type Modelo3d} from './modelos3d';
import {ESCALA_PIEZAS} from './escala-estado';
import {fijarHitos} from './hitos3d';
import {fijarArboles} from './arboles3d';
import {fijarEdificios3d} from './ciudad-edificios3d';
import {fijarVida} from './ciudad-vida3d';
import {type Ataque3d, fijarAtaques} from './capa-ataques';
import {aplicarTematicas, olvidarTematicas} from './tematicas';
import {cajaCifra, MARGEN_VERTICAL, globoArriba} from './overlay';
import {esFormatoMovil, LETRA_MOVIL} from './formatos';
import {anotarTexto, esReel, LETRA_REEL, MAX_TEXTOS_MAPA, obstaculosTexto, REJILLA, rotulosFotograma, ultimoOverlay} from './reel';
import {aplicarCapaHistorica} from './capa-historica';
import {aniosEpoca, aplicarEpocas, conCreditosEpocas, contornoEntidadEpoca, factorModerno, luminanciaHex, ocultarVariantesEpoca, rotulosEpocaVisibles} from './epocas';
import type {ElemCapa, ElemCifra, ElemPin, ElemZona, Elemento, LonLat, Proyecto} from './proyecto';
import {rodadoRuta} from './movimiento-unidades';
import {actualizarPaisesHiperreal, ciudadesDentroDelCuadro} from './rotulos-hiperreal';

// ── Imágenes subidas (retratos de fichas, logo) ────────────────────────────────────
// Se decodifican una vez antes de pintar: MapLibre necesita la imagen ya lista.

const imagenes = new Map<string, HTMLImageElement>();
export const claveImagen = (dataUrl: string) => {
  let h = 0;
  for (let i = 0; i < dataUrl.length; i += 7) h = (h * 31 + dataUrl.charCodeAt(i)) | 0;
  return `${dataUrl.length.toString(36)}${(h >>> 0).toString(36)}`;
};
export const imagenCargada = (dataUrl: string) => imagenes.get(claveImagen(dataUrl));
/** ¿La imagen ya es una cara de ficha (hexágono con las esquinas transparentes) o es la foto sin preparar? */
const esCaraHecha = (img: HTMLImageElement) => {
  const c = document.createElement('canvas');
  c.width = c.height = 8;
  const g = c.getContext('2d', {willReadFrequently: true})!;
  g.drawImage(img, 0, 0, 8, 8);
  return g.getImageData(0, 0, 1, 1).data[3] < 16 && g.getImageData(7, 7, 1, 1).data[3] < 16;
};

export const precargarImagenes = async (p: Proyecto) => {
  // Las fichas de líder y de emblema llevan rótulo en Oswald: la letra tiene que estar antes de pintar la cara.
  if (p.elementos.some((e) => e.tipo === 'pin' && (e.lider || e.rotulo))) await cargarFuentesLider();
  const urls = [
    ...p.elementos.flatMap((e) => (e.tipo === 'pin' && e.imagen ? [e.imagen] : e.tipo === 'recorte' && e.imagen ? [e.imagen]
      : e.tipo === 'personaje' && e.imagen ? [e.imagen] : [])),
    ...(p.marca?.imagen ? [p.marca.imagen] : []),
  ];
  await Promise.all(urls.map(async (u) => {
    const k = claveImagen(u);
    if (imagenes.has(k)) return;
    const img = new Image();
    img.src = u;
    try {
      await img.decode();
      // Ficha de líder con la foto tal cual: se estarce aquí una vez (retrato azul marino, rótulo y estrella).
      const lider = p.elementos.find((e): e is ElemPin => e.tipo === 'pin' && Boolean(e.lider) && e.imagen === u)?.lider;
      if (lider && !esCaraHecha(img)) {
        const cara = new Image();
        cara.src = (await crearFichaLider(u, lider.nombre, {rotulo: lider.rotulo ?? rotuloDe(lider.nombre)})).dataUrl;
        await cara.decode();
        imagenes.set(k, cara);
      } else imagenes.set(k, img);
    } catch {
      /* imagen rota: la ficha sale sin ella */
    }
  }));
};

// ── Geometrías de país para el barrido territorial (1:50m, más ligeras) ──────────────

const geometrias = new Map<string, MultiPolygon>();
/** Punto de rótulo de cada país (data/paises-etiquetas.geojson) y sus propiedades, para medir si cabe en el cuadro. */
const rotulosPais = new Map<string, {en: LonLat; q: Record<string, unknown>}>();
/** Punto del nombre de un país (paises-etiquetas): el reencuadre al cambiar de formato lo mete en cuadro (proyecto.ts). */
export const puntoRotuloPais = (iso: string): LonLat | null => rotulosPais.get(iso)?.en ?? null;
let cargaGeometrias: Promise<void> | null = null;
export const precargarGeometrias = () => {
  const url = (r: string) => new URL(r, document.baseURI).href;
  cargaGeometrias ??= Promise.all([
    fetch(url('data/paises-50m.geojson')).then((r) => r.json()).then((d: GeoJSON.FeatureCollection) => {
      for (const f of d.features) {
        const iso = f.properties?.iso as string | undefined;
        const g = f.geometry;
        if (!iso || !g) continue;
        if (g.type === 'Polygon') geometrias.set(iso, [g.coordinates as PolyClip]);
        if (g.type === 'MultiPolygon') geometrias.set(iso, g.coordinates as MultiPolygon);
      }
    }).catch(() => undefined),
    fetch(url('data/paises-etiquetas.geojson')).then((r) => r.json()).then((d: GeoJSON.FeatureCollection) => {
      for (const f of d.features) {
        const iso = f.properties?.iso as string | undefined;
        if (iso && f.geometry?.type === 'Point') rotulosPais.set(iso, {en: f.geometry.coordinates as LonLat, q: f.properties ?? {}});
      }
    }).catch(() => undefined),
    // Las ciudades del mapa base, antes del primer fotograma: con foco (ciudadesDelPlano) se eligen por plano y, si
    // llegaban tarde, el primer fotograma salía con todas las capitales y luego se apagaban.
    cargarCiudadesBase(),
  ]).then(() => undefined);
  return cargaGeometrias;
};

/** Contornos de los países (1:50m) para el mapa de situación. Vacío hasta que se cargan. */
export const contornosPaises = () => geometrias;

/**
 * Recortes del frente ya hechos, por (país, dirección, fracción a 1/1000). El recorte de polígonos es lo más caro del
 * fotograma: sin caché se repetía en cada fotograma de cada frente (y en pausa, en cada repintado). 1/1000 del ancho
 * del país es menos de un píxel incluso en un plano cerrado.
 */
const barridos = new Map<string, MultiPolygon | null>();
const MAX_BARRIDOS = 400;
const barrido = (iso: string, direccion: number, f: number, limite?: LonLat[]): MultiPolygon | null => {
  const fr = Math.round(Math.min(1, f) * 1000) / 1000 + (f >= 1 ? 1 : 0); // f ≥ 1: el país entero (ver barridoSinCache)
  const clave = `${iso}|${direccion}|${fr}|${limite?.length ? JSON.stringify(limite) : ''}`;
  if (barridos.has(clave)) return barridos.get(clave)!;
  const r = barridoGeo(geometrias.get(iso), direccion, f >= 1 ? f : fr, limite);
  // Solo se guarda cuando la geometría del país ya está cargada (si no, null ahora y otra cosa luego).
  if (geometrias.has(iso)) {
    barridos.set(clave, r);
    if (barridos.size > MAX_BARRIDOS) barridos.delete(barridos.keys().next().value!);
  }
  return r;
};

/**
 * Lado de un borde trazado a mano (territorio.limite): polígono que queda detrás de la polilínea (en sentido contrario a
 * `direccion`, hacia donde avanza el frente). La línea se prolonga 40° por cada extremo y se cierra muy lejos por detrás.
 */
const ladoDeLimite = (limite: LonLat[], direccion: number): PolyClip => {
  const ux = Math.sin((direccion * Math.PI) / 180);
  const uy = Math.cos((direccion * Math.PI) / 180);
  const prolonga = (a: LonLat, b: LonLat): [number, number] => {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const n = Math.hypot(dx, dy) || 1;
    return [b[0] + (dx / n) * 40, b[1] + (dy / n) * 40];
  };
  const ini = prolonga(limite[1], limite[0]);
  const fin = prolonga(limite[limite.length - 2], limite[limite.length - 1]);
  const atras = (q: [number, number]): [number, number] => [q[0] - ux * 60, q[1] - uy * 60];
  const anillo: [number, number][] = [ini, ...limite.map((q) => [q[0], q[1]] as [number, number]), fin, atras(fin), atras(ini), ini];
  return [anillo];
};

/** El mismo barrido sobre cualquier contorno (épocas: la entidad de ese año, src/epocas.ts). Sin caché. Con `limite`
 * (borde trazado a mano, p. ej. el Bug y el San en 1939), el barrido no pasa de esa línea. */
const barridoGeo = (geo: MultiPolygon | undefined, direccion: number, f: number, limite?: LonLat[]): MultiPolygon | null => {
  if (limite && limite.length >= 2 && geo?.length) {
    try {
      const recorte = polygonClipping.intersection(geo, ladoDeLimite(limite, direccion)) as MultiPolygon;
      return barridoGeo(recorte, direccion, f);
    } catch {
      return null;
    }
  }
  if (!geo?.length || f <= 0) return null;
  const pts = geo.flatMap((pol) => pol[0]);
  const lon0 = (Math.min(...pts.map((q) => q[0])) + Math.max(...pts.map((q) => q[0]))) / 2;
  const lat0 = (Math.min(...pts.map((q) => q[1])) + Math.max(...pts.map((q) => q[1]))) / 2;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const ux = Math.sin((direccion * Math.PI) / 180);
  const uy = Math.cos((direccion * Math.PI) / 180);
  const proy = pts.map((q) => (q[0] - lon0) * k * ux + (q[1] - lat0) * uy);
  const min = Math.min(...proy);
  const max = Math.max(...proy);
  const s = min + (max - min) * Math.min(1, f) + (f >= 1 ? 1 : 0);
  const L = (max - min) * 3 + 10;
  const aLonLat = (x: number, y: number): [number, number] => [x / k + lon0, y + lat0];
  // Rectángulo detrás del frente: de s hacia atrás, con anchura de sobra a los lados.
  const vx = uy;
  const vy = -ux;
  const esquinas = [
    aLonLat(s * ux + L * vx, s * uy + L * vy),
    aLonLat(s * ux - L * vx, s * uy - L * vy),
    aLonLat((s - L) * ux - L * vx, (s - L) * uy - L * vy),
    aLonLat((s - L) * ux + L * vx, (s - L) * uy + L * vy),
  ];
  const rect: PolyClip = [[...esquinas, esquinas[0]]];
  try {
    return polygonClipping.intersection(geo, rect);
  } catch {
    return null;
  }
};

const suave = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

// ── Fichas hexagonales de pie ──────────────────────────────────────────────────────

// Cara de la ficha según el color del bando, medida en f_0077 y f_0156: el cartón es algo más claro y cálido que el
// país del mismo bando (L* +6, tono +5°, el croma igual). Los colores de la paleta, con su valor medido exacto.
const CARAS: Record<string, string> = {'#E29D64': '#E9B079', '#679759': '#6CAA6B', '#FFFFFF': '#FAFDF4'};
const aLab = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const lin = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  const xyz = [
    (0.4124 * lin[0] + 0.3576 * lin[1] + 0.1805 * lin[2]) / 0.95047,
    0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2],
    (0.0193 * lin[0] + 0.1192 * lin[1] + 0.9505 * lin[2]) / 1.08883,
  ].map((t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116));
  return [116 * xyz[1] - 16, 500 * (xyz[0] - xyz[1]), 200 * (xyz[1] - xyz[2])];
};
const deLab = ([L, a, b]: number[]) => {
  const fy = (L + 16) / 116;
  const [x, y, z] = [fy + a / 500, fy, fy - b / 200].map((f) => (f ** 3 > 0.008856 ? f ** 3 : (f - 16 / 116) / 7.787));
  const X = x * 0.95047;
  const Z = z * 1.08883;
  const rgb = [3.2406 * X - 1.5372 * y - 0.4986 * Z, -0.9689 * X + 1.8758 * y + 0.0415 * Z, 0.0557 * X - 0.204 * y + 1.057 * Z]
    .map((c) => Math.round(255 * Math.min(1, Math.max(0, c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055))));
  return `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
};
export const caraFicha = (color: string) => {
  const c = color.toUpperCase();
  if (CARAS[c]) return CARAS[c];
  if (!/^#[0-9A-F]{6}$/.test(c)) return color;
  const [L, a, b] = aLab(c);
  const croma = Math.hypot(a, b);
  const tono = Math.atan2(b, a) + (5 * Math.PI) / 180;
  return deLab([Math.min(100, L + 6), croma * Math.cos(tono), croma * Math.sin(tono)]);
};
/** Multiplica los tres canales (filo de la ficha: ×0,55–0,66 de la cara, medido en f_0077). */
const multiplicar = (hex: string, k: number) => oscurecer(hex, 1 - k);

const TINTA_SOLDADO = '#121410'; // tinta plana medida en f_0077 (#13110e, #0e120d)
const LADO_CARA = 512; // de cerca la ficha mide 80–135 px a 960 (f_0077): a 168 px se emborronaba
const RADIO_CARA = 0.41; // radio del hexágono / lado del lienzo: deja sitio a la bandera, que sobresale arriba
// Fichas de líder y de emblema: 12–15 veces el alto de una de soldado en el mismo plano (f_0161: SADDAM ~165 px frente a
// fichas de 10–12 px; f_0049: U.S. ARMY ~110 px).
export const ESCALA_EMBLEMA = 13;

const esGrande = (e: ElemPin) => Boolean(e.lider || (e.fondo === 'blanco' && e.rotulo));

/** Icono de la cara: los soldados de una ficha de color se resuelven ya con su fusil y su pose (cambian la textura). */
const iconoFicha = (e: ElemPin) =>
  e.icono && e.fondo !== 'blanco' && !e.lider && esSoldado(e.icono) ? soldadoPara(e.icono, e.color, e.id) : e.icono ?? '';

const idFicha = (e: ElemPin) =>
  ['ficha', e.color, e.fondo ?? 'color', iconoFicha(e), e.imagen ? claveImagen(e.imagen) : '', e.forma ?? 'hexagono', e.bandera ?? '',
    e.rotulo ?? '', e.lider ? e.lider.rotulo ?? rotuloDe(e.lider.nombre) : '']
    .map(encodeURIComponent).join('|');

/** Hexágono aplastado (visto en perspectiva) para las peanas. */
const hexPlano = (c: CanvasRenderingContext2D, cx: number, cy: number, r: number, k: number) => {
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    c[i ? 'lineTo' : 'moveTo'](cx + r * Math.cos(a), cy + r * Math.sin(a) * k);
  }
  c.closePath();
};

/** Silueta de pie sobre una base hexagonal de color (los frentes de la referencia). */
const dibujarPeana = (color: string, icono: string) => lienzo(168, 200, (c) => {
  const cx = 84;
  const by = 168;
  c.shadowColor = 'rgba(0,0,0,0.35)';
  c.shadowBlur = 10;
  c.shadowOffsetY = 5;
  // Peana en 3D: cara superior y canto (dos hexágonos desplazados y el lateral entre ambos).
  hexPlano(c, cx, by + 6, 62, 0.42);
  c.fillStyle = oscurecer(color, 0.45);
  c.fill();
  c.shadowColor = 'transparent';
  c.fillRect(cx - 62, by, 124, 6);
  hexPlano(c, cx, by, 62, 0.42);
  c.fillStyle = '#FFFFFF';
  c.fill();
  hexPlano(c, cx, by - 2, 55, 0.42);
  const cara = c.createLinearGradient(cx - 55, by - 25, cx + 55, by + 25);
  cara.addColorStop(0, color);
  cara.addColorStop(1, oscurecer(color, 0.18));
  c.fillStyle = cara;
  c.fill();
  const forma = silueta(icono === '🪖' || icono === 'soldado' || !icono ? 'infante' : icono) ?? silueta('infante')!;
  c.save();
  c.translate(cx - 60, by - 128);
  c.scale(1.2, 1.2);
  c.shadowColor = 'rgba(0,0,0,0.3)';
  c.shadowBlur = 4;
  // Figura con luz desde arriba a la izquierda: volumen sin dejar de ser silueta.
  const luz = c.createLinearGradient(20, 0, 80, 100);
  luz.addColorStop(0, '#4A4036');
  luz.addColorStop(0.55, '#1B1712');
  luz.addColorStop(1, '#0C0A08');
  c.fillStyle = luz;
  c.fill(forma);
  c.restore();
});

/** Unidad que viaja por una ruta, vista desde arriba (morro hacia arriba): blanca, con contorno y sombra. */
const dibujarMovil = (icono: string) => lienzo(128, 128, (c) => {
  const forma = silueta(icono) ?? silueta('avion')!;
  c.save();
  c.translate(14, 14);
  c.save();
  c.translate(7, 11);
  c.shadowColor = 'rgba(0,0,0,0.5)';
  c.shadowBlur = 9;
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.fill(forma);
  c.restore();
  const blanco = c.createLinearGradient(0, 0, 100, 100);
  blanco.addColorStop(0, '#FFFFFF');
  blanco.addColorStop(1, '#C3CAD2');
  c.fillStyle = blanco;
  c.strokeStyle = 'rgba(25,20,15,0.85)';
  c.lineWidth = 3;
  c.stroke(forma);
  c.fill(forma);
  c.restore();
});

/** Barco o avión pequeño y blanco, con sombra y banderita del color del bando. */
const dibujarUnidad = (color: string, icono: string) => lienzo(150, 130, (c) => {
  const forma = silueta(icono || 'barco') ?? silueta('barco')!;
  c.save();
  c.translate(25, 22);
  c.save();
  c.translate(6, 10);
  c.shadowColor = 'rgba(0,0,0,0.45)';
  c.shadowBlur = 8;
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.fill(forma);
  c.restore();
  const blanco = c.createLinearGradient(0, 0, 100, 100);
  blanco.addColorStop(0, '#FFFFFF');
  blanco.addColorStop(1, '#C9CFD6');
  c.fillStyle = blanco;
  c.strokeStyle = 'rgba(30,24,18,0.75)';
  c.lineWidth = 2.5;
  c.stroke(forma);
  c.fill(forma);
  c.restore();
  // Banderita: mástil fino y paño del color del bando.
  c.fillStyle = '#2A2219';
  c.fillRect(71, 4, 2.5, 34);
  c.fillStyle = color;
  c.strokeStyle = '#FFFFFF';
  c.lineWidth = 2;
  c.beginPath();
  c.rect(73.5, 5, 26, 16);
  c.fill();
  c.stroke();
});

const hexagono = (c: CanvasRenderingContext2D, cx: number, cy: number, r: number) => {
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2; // vértice arriba
    c[i ? 'lineTo' : 'moveTo'](cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  c.closePath();
};

/** Medio ancho de un hexágono de vértice arriba (radio R) a la altura dy desde su centro. */
const medioAncho = (R: number, dy: number) => (Math.abs(dy) <= R / 2 ? (Math.sqrt(3) / 2) * R : Math.sqrt(3) * (R - Math.abs(dy)));

/**
 * Silueta de soldado colocada con las medidas de 15 fichas de f_0077: alto de tinta 0,82 del alto del hexágono,
 * centrada en vertical, y la boca del cañón a 0,16 del ancho del borde derecho (a la altura del cañón). Si así algo se
 * saliera del hexágono (la bota delantera, la mochila), se corre o se encoge lo justo para que quepa.
 */
const ponerSoldado = (c: CanvasRenderingContext2D, nombre: string, cx: number, cy: number, R: number) => {
  const p = silueta(nombre);
  const caja = cajaTinta(nombre);
  if (!p || !caja) return;
  const W = Math.sqrt(3) * R;
  const margen = 0.03 * W;
  // 0,80 en el lienzo da 0,82–0,84 de alto de tinta medido en el render a 960 (f_0077: 0,81–0,83): el filo y el filtrado
  // de la textura comen un poco del hexágono.
  const k0 = (0.8 * 2 * R) / (caja.y1 - caja.y0);
  // Busca el mayor tamaño (hasta k0) y la altura (centrada o algo más arriba: abajo el hexágono se estrecha y las botas
  // no caben) en que la boca del cañón queda a 0,16 W del borde y nada se sale del hexágono.
  const colocar = (k: number, dy: number) => {
    const ty = cy + dy - ((caja.y0 + caja.y1) / 2) * k;
    let tx = cx + medioAncho(R, ty + caja.bocaY * k - cy) - 0.16 * W - caja.bocaX * k;
    let sobraDer = Infinity;
    let sobraIzq = Infinity;
    for (const f of caja.perfil) {
      const y = ty + f.y * k;
      if (Math.abs(y - cy) > R) return null;
      const borde = medioAncho(R, y - cy) - margen;
      sobraDer = Math.min(sobraDer, cx + borde - (tx + f.der * k));
      sobraIzq = Math.min(sobraIzq, tx + f.izq * k - (cx - borde));
    }
    if (sobraDer + sobraIzq < 0) return null;
    if (sobraDer < 0) tx += sobraDer;
    else if (sobraIzq < 0) tx -= sobraIzq;
    return {tx, ty};
  };
  let pos: {tx: number; ty: number} | null = null;
  let k = k0;
  for (; k > k0 * 0.6 && !pos; k *= 0.98) {
    for (const dy of [0, -0.02, -0.04]) {
      pos = colocar(k, dy * R);
      if (pos) break;
    }
    if (pos) break;
  }
  if (!pos) return;
  c.save();
  c.translate(pos.tx, pos.ty);
  c.scale(k, k);
  c.fillStyle = TINTA_SOLDADO;
  c.fill(p);
  c.restore();
};

/**
 * Cara de una ficha en un lienzo cuadrado de LADO_CARA: hexágono de vértice arriba de cartón plano y mate (sin
 * degradado ni aro), filo fino algo más oscuro, la silueta en tinta plana y la banderita en mini-hexágono montada por
 * fuera del lado superior derecho. Las de fondo blanco son fichas de emblema (pictograma azul marino y rótulo).
 */
const dibujarCara = (id: string) => {
  const [, color, fondo, icono, clave, , bandera, rotulo, rotuloLider] = id.split('|').map(decodeURIComponent);
  const S = LADO_CARA;
  const R = S * RADIO_CARA;
  const cx = S / 2;
  const cy = S / 2;
  const img = clave ? imagenes.get(clave) : undefined;
  let cv: HTMLCanvasElement;
  if (rotuloLider) {
    // Ficha de líder: la imagen ya es la cara entera (hecha con src/lider.ts); sin imagen, el rótulo solo.
    cv = img ? lienzoCv(S, S, (c) => {
      const k = RADIO_CARA / FICHA_LIDER.radioLienzo;
      c.drawImage(img, cx - (S * k) / 2, cy - (S * k) / 2, S * k, S * k);
    }) : dibujarFichaLider(null, rotuloLider, {S, radio: RADIO_CARA});
  } else if (fondo === 'blanco' && !img && icono && silueta(icono)) {
    // En el emblema del ejército el soldado va avanzando (U.S. ARMY, f_0049), no apuntando.
    const pictograma = nombreIcono(icono) === 'soldado' ? 'soldado-avanzando' : icono;
    cv = dibujarFichaEmblema(silueta(pictograma), cajaTinta(pictograma), rotulo, {S, radio: RADIO_CARA});
  } else {
    cv = lienzoCv(S, S, (c) => {
      const cara = fondo === 'blanco' ? FICHA_LIDER.papel : caraFicha(color);
      hexagono(c, cx, cy, R);
      c.fillStyle = cara;
      c.fill();
      if (img) {
        c.save();
        hexagono(c, cx, cy, R * 0.94);
        c.clip();
        const k = Math.max((2 * R) / img.width, (2 * R) / img.height);
        c.drawImage(img, cx - (img.width * k) / 2, cy - (img.height * k) / 2, img.width * k, img.height * k);
        c.restore();
      } else if (icono && esSoldado(icono)) {
        ponerSoldado(c, soldadoPara(icono, color), cx, cy, R); // ya viene resuelto (iconoFicha) salvo en fichas antiguas
      } else if (icono && silueta(icono)) {
        // Otras siluetas propias (src/iconos.ts), centradas y en la misma tinta.
        const caja = cajaTinta(icono)!;
        const k = Math.min((1.3 * R) / (caja.x1 - caja.x0), (1.5 * R) / (caja.y1 - caja.y0));
        c.save();
        c.translate(cx - ((caja.x0 + caja.x1) / 2) * k, cy - ((caja.y0 + caja.y1) / 2) * k);
        c.scale(k, k);
        c.fillStyle = fondo === 'blanco' ? FICHA_LIDER.tinta : TINTA_SOLDADO;
        c.fill(silueta(icono)!);
        c.restore();
      } else if (icono) {
        // Emoji o texto sin silueta propia: se pinta como silueta (tinta oscura).
        const t = lienzoCv(S, S, (g) => {
          const corto = [...icono].length <= 2;
          g.font = corto ? `${R * 0.95}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif` : `bold ${R * 0.58}px Georgia, serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = '#000';
          g.fillText(icono, cx, cy + R * 0.05, R * 1.5);
          g.globalCompositeOperation = 'source-in';
          g.fillStyle = fondo === 'blanco' ? FICHA_LIDER.tinta : TINTA_SOLDADO;
          g.fillRect(0, 0, S, S);
        });
        c.drawImage(t, 0, 0);
      }
      // Filo: ~1,2 % del ancho (1 px a 960 en una ficha de 85 px), ×0,6 de la cara.
      const grosor = 0.012 * Math.sqrt(3) * R;
      hexagono(c, cx, cy, R - grosor / 2);
      c.strokeStyle = multiplicar(cara, 0.6);
      c.lineWidth = grosor;
      c.lineJoin = 'miter';
      c.stroke();
    });
  }
  // Banderita: mini-hexágono de 0,235 del ancho de la ficha, sobre la esquina superior derecha (f_0077, f_0156).
  if (bandera && hayBandera(bandera)) dibujarBandera(cv.getContext('2d')!, bandera, cx + 0.7 * R, cy - 0.95 * R, 0.235 * R);
  return cv;
};

/** Ficha para la ruta 2D (sin piezas 3D): la cara y un canto pintado debajo, del mismo tamaño en pantalla que antes. */
const dibujarFicha = (id: string) => {
  const [, color, fondo, icono, , forma, , , rotuloLider] = id.split('|').map(decodeURIComponent);
  if (forma === 'peana') return dibujarPeana(color, icono);
  if (forma === 'unidad') return dibujarUnidad(color, icono);
  if (forma === 'simbolo') return dibujarSimbolo(color, icono);
  const cara = dibujarCara(id);
  const S = LADO_CARA;
  const R = S * RADIO_CARA;
  return lienzo(S, S, (c) => {
    const canto = rotuloLider || fondo === 'blanco' ? oscurecer(FICHA_LIDER.papel, 0.18) : oscurecer(caraFicha(color), 0.18);
    hexagono(c, S / 2, S / 2 + 0.06 * R, R);
    c.fillStyle = canto;
    c.fill();
    c.drawImage(cara, 0, 0);
  });
};
// ── Pictogramas de atlas (forma 'simbolo': nodos de las cadenas de valor a escala de mundo) ─────────────────────
/** Zoom en que el pictograma 2D empieza a fundirse con la pieza 3D y en que ya solo queda la pieza (escala de ciudad). */
export const SIMBOLO_ZOOM: [number, number] = [6.2, 7.4];
/** Lado del lienzo del pictograma (px) y su pixelRatio: 4 = nítido también en 4K (mide 60 px CSS de ancho). */
const LADO_SIMBOLO = 240;
const RATIO_SIMBOLO = 4;
/** Icono de línea por tipo de pieza (blanco sobre la placa), en una caja de 100 × 100 centrada en (0, 0). */
const PICTOS: Record<string, (c: CanvasRenderingContext2D) => void> = {
  chip: (c) => {
    c.strokeRect(-24, -24, 48, 48);
    c.strokeRect(-11, -11, 22, 22);
    for (let i = -1; i <= 1; i++) for (const s of [-1, 1]) {
      c.beginPath(); c.moveTo(i * 13, s * 24); c.lineTo(i * 13, s * 36); c.stroke();
      c.beginPath(); c.moveTo(s * 24, i * 13); c.lineTo(s * 36, i * 13); c.stroke();
    }
  },
  fabrica: (c) => {
    c.beginPath();
    c.moveTo(-36, 30); c.lineTo(-36, -2); c.lineTo(-18, 10); c.lineTo(-18, -2); c.lineTo(0, 10); c.lineTo(0, -2); c.lineTo(18, 10);
    c.lineTo(18, -30); c.lineTo(30, -30); c.lineTo(30, 30); c.closePath(); c.stroke();
    for (const x of [-26, -9, 8]) c.strokeRect(x, 17, 7, 6);
  },
  diseno: (c) => {
    c.beginPath(); c.moveTo(-30, 30); c.lineTo(-30, 18); c.lineTo(16, -28); c.lineTo(28, -16); c.lineTo(-18, 30); c.closePath(); c.stroke();
    c.beginPath(); c.moveTo(8, -20); c.lineTo(20, -8); c.stroke();
    c.beginPath(); c.moveTo(-6, 34); c.lineTo(34, 34); c.stroke();
  },
  mina: (c) => {
    c.beginPath(); c.moveTo(-36, -18); c.lineTo(-24, -18); c.lineTo(-24, -4); c.lineTo(-12, -4); c.lineTo(-12, 10); c.lineTo(12, 10);
    c.lineTo(12, -4); c.lineTo(24, -4); c.lineTo(24, -18); c.lineTo(36, -18); c.stroke();
    c.beginPath(); c.moveTo(-18, 30); c.lineTo(18, 22); c.stroke();
    c.beginPath(); c.arc(0, 40, 22, -Math.PI * 0.85, -Math.PI * 0.15); c.stroke();
  },
  puerto: (c) => {
    c.beginPath(); c.moveTo(-30, 34); c.lineTo(-30, -30); c.lineTo(36, -30); c.moveTo(-30, -14); c.lineTo(20, -30); c.moveTo(10, -30);
    c.lineTo(10, -12); c.stroke();
    c.strokeRect(0, -12, 20, 12);
    c.strokeRect(-16, 14, 22, 12); c.strokeRect(8, 14, 22, 12); c.strokeRect(-4, 2, 22, 12);
  },
  datos: (c) => {
    for (const y of [-30, -8, 14]) {
      c.strokeRect(-30, y, 60, 18);
      c.beginPath(); c.arc(18, y + 9, 2.5, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.moveTo(-22, y + 9); c.lineTo(4, y + 9); c.stroke();
    }
  },
  cultivo: (c) => {
    c.beginPath(); c.moveTo(0, 34); c.lineTo(0, -10); c.stroke();
    c.beginPath(); c.moveTo(0, 6); c.bezierCurveTo(-30, 4, -34, -22, -30, -30); c.bezierCurveTo(-10, -28, 0, -14, 0, 6); c.stroke();
    c.beginPath(); c.moveTo(0, -6); c.bezierCurveTo(26, -8, 32, -30, 28, -36); c.bezierCurveTo(10, -34, 0, -24, 0, -6); c.stroke();
    c.beginPath(); c.moveTo(-26, 34); c.lineTo(26, 34); c.stroke();
  },
  refino: (c) => {
    c.strokeRect(-32, -6, 26, 40); c.beginPath(); c.ellipse(-19, -6, 13, 5, 0, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(14, 34); c.lineTo(14, -24); c.lineTo(26, -24); c.lineTo(26, 34); c.stroke();
    c.beginPath(); c.moveTo(20, -30); c.bezierCurveTo(12, -38, 22, -44, 20, -50); c.bezierCurveTo(30, -42, 28, -34, 20, -30); c.fill();
  },
  consumo: (c) => {
    c.beginPath(); c.moveTo(-28, -14); c.lineTo(28, -14); c.lineTo(24, 34); c.lineTo(-24, 34); c.closePath(); c.stroke();
    c.beginPath(); c.arc(0, -14, 14, Math.PI, 0); c.stroke();
  },
  atomo: (c) => {
    for (const a of [0, Math.PI / 3, -Math.PI / 3]) { c.beginPath(); c.ellipse(0, 0, 34, 12, a, 0, Math.PI * 2); c.stroke(); }
    c.beginPath(); c.arc(0, 0, 7, 0, Math.PI * 2); c.fill();
  },
  tostado: (c) => {
    c.beginPath(); c.moveTo(-28, -8); c.lineTo(20, -8); c.lineTo(16, 30); c.lineTo(-24, 30); c.closePath(); c.stroke();
    c.beginPath(); c.arc(24, 8, 10, -Math.PI / 2, Math.PI / 2); c.stroke();
    for (const x of [-14, -2, 10]) { c.beginPath(); c.moveTo(x, -18); c.bezierCurveTo(x - 6, -26, x + 6, -32, x, -40); c.stroke(); }
  },
  // Cohete (pieza 'cohete', cadena de Starship): fuselaje con ojiva, aletas y llama.
  cohete: (c) => {
    c.beginPath(); c.moveTo(0, -40); c.quadraticCurveTo(14, -24, 12, 18); c.lineTo(-12, 18); c.quadraticCurveTo(-14, -24, 0, -40); c.closePath(); c.stroke();
    c.beginPath(); c.moveTo(-12, 6); c.lineTo(-24, 24); c.lineTo(-12, 18); c.moveTo(12, 6); c.lineTo(24, 24); c.lineTo(12, 18); c.stroke();
    c.beginPath(); c.moveTo(-6, 22); c.lineTo(0, 38); c.lineTo(6, 22); c.closePath(); c.fill();
  },
};
/** Pieza del catálogo → pictograma. */
const PICTO_DE: Record<string, string> = {
  'fabrica-chips': 'chip', gigafabrica: 'fabrica', 'campus-tecnologico': 'diseno', mina: 'mina', 'terminal-contenedores': 'puerto',
  'centro-datos': 'datos', 'plataforma-petrolera': 'refino', petrolero: 'puerto', silos: 'cultivo', refineria: 'refino', skyline: 'consumo', 'grua-portico': 'puerto',
  'central-nuclear': 'atomo',
};
/** Pictograma de atlas: placa redondeada del color con canto más oscuro, filete claro, icono de línea blanco y pico abajo. */
const dibujarSimbolo = (color: string, icono: string) => lienzo(LADO_SIMBOLO, LADO_SIMBOLO + 40, (c) => {
  const S = LADO_SIMBOLO, m = 22, r = 42;
  const placa = (dy: number) => {
    c.beginPath();
    c.roundRect(m, m + dy, S - 2 * m, S - 2 * m, r);
  };
  // Sombra suave y canto (da volumen sin parecer 3D).
  c.save();
  c.shadowColor = 'rgba(20,12,4,0.38)'; c.shadowBlur = 18; c.shadowOffsetY = 8;
  placa(6); c.fillStyle = oscurecer(color, 0.32); c.fill();
  c.restore();
  // Pico que señala el lugar exacto.
  c.beginPath(); c.moveTo(S / 2 - 24, S - m - 4); c.lineTo(S / 2, S + 34); c.lineTo(S / 2 + 24, S - m - 4); c.closePath();
  c.fillStyle = oscurecer(color, 0.32); c.fill();
  const g = c.createLinearGradient(0, m, 0, S - m);
  g.addColorStop(0, color); g.addColorStop(1, oscurecer(color, 0.12));
  placa(0); c.fillStyle = g; c.fill();
  c.lineWidth = 5; c.strokeStyle = 'rgba(255,255,255,0.55)';
  c.beginPath(); c.roundRect(m + 9, m + 9, S - 2 * m - 18, S - 2 * m - 18, r - 9); c.stroke();
  c.save();
  c.translate(S / 2, S / 2 - 2);
  c.scale(1.45, 1.45);
  c.strokeStyle = '#FFFFFF'; c.fillStyle = '#FFFFFF'; c.lineWidth = 6; c.lineJoin = 'round'; c.lineCap = 'round';
  (PICTOS[PICTO_DE[icono] ?? icono] ?? PICTOS.fabrica)(c);
  c.restore();
});

/** pixelRatio de la ruta 2D: la ficha mide en pantalla lo mismo que con el lienzo antiguo (radio 76 a ×2). */
const RATIO_2D = (2 * LADO_CARA * RADIO_CARA) / 76;

// ── Caras de las piezas 3D (fichas y peanas) ─────────────────────────────────────────

/**
 * Caras ya dibujadas (lienzos de 512 px, 1 MB cada uno), de la menos a la más usada. Con límite: probar colores en el
 * inspector creaba una cara nueva por color y ninguna se soltaba. La que sale libera también su textura en la GPU.
 */
const caras = new Map<string, HTMLCanvasElement>();
const MAX_CARAS = 64;
/** Cara impresa de una ficha 3D (hexágono con icono o retrato) o figura de pie de una peana 3D. */
const caraDe = (e: ElemPin) => {
  const id = idFicha(e);
  let cv = caras.get(id);
  if (cv) {
    caras.delete(id); // al final: la más reciente
    caras.set(id, cv);
  } else {
    cv = e.forma === 'peana' ? lienzoCv(128, 128, (c) => {
      const forma = silueta(!e.icono || e.icono === '🪖' || e.icono === 'soldado' ? 'infante' : e.icono) ?? silueta('infante')!;
      c.translate(14, 14);
      c.fillStyle = TINTA_SOLDADO;
      c.fill(forma);
    }) : dibujarCara(id);
    caras.set(id, cv);
    for (const [vieja, lienzoViejo] of caras) {
      if (caras.size <= MAX_CARAS) break;
      caras.delete(vieja);
      liberarCara(lienzoViejo);
    }
  }
  const blanca = e.fondo === 'blanco' || Boolean(e.lider);
  return {cara: cv, clave: id, fondo: blanca ? 'blanco' : e.fondo, radioCara: e.forma === 'peana' ? undefined : RADIO_CARA,
    canto: blanca ? oscurecer(FICHA_LIDER.papel, 0.18) : oscurecer(caraFicha(e.color), 0.18)};
};

/** Cara de una ficha tal como la lleva la pieza 3D (lienzo de 512 px): para hojas de revisión y pruebas. */
export const lienzoDeCara = (e: ElemPin) => caraDe(e).cara;

// ── Imágenes generadas en tiempo de ejecución ──────────────────────────────────────

const lienzoCv = (w: number, h: number, dibujar: (c: CanvasRenderingContext2D) => void) => {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  // willReadFrequently: casi todos se leen con getImageData para el mapa. Sin él, cada lectura vaciaba la cola de la GPU
  // y cargar la Demo con la CPU cargada se quedaba ~2 s solo en esto (perfil del 21-10); mismos píxeles.
  dibujar(cv.getContext('2d', {willReadFrequently: true})!);
  return cv;
};
const lienzo = (w: number, h: number, dibujar: (c: CanvasRenderingContext2D) => void) =>
  lienzoCv(w, h, dibujar).getContext('2d')!.getImageData(0, 0, w, h);

/** Eslora en km de un modelo 3D en movimiento (mide 70 px × tam × su tamaño relativo, como en modelos3d.ts). */
const esloraKm = (modelo: string, tam: number, lat: number, zoom: number) => largoUnidadM(modelo, tam, lat, zoom) / 1000;

/** Longitud en km de una polilínea. */
const kmLinea = (linea: LonLat[]) => {
  let km = 0;
  for (let i = 1; i < linea.length; i++) {
    km += Math.hypot((linea[i][0] - linea[i - 1][0]) * Math.cos((((linea[i][1] + linea[i - 1][1]) / 2) * Math.PI) / 180), linea[i][1] - linea[i - 1][1]) * 111.2;
  }
  return km;
};

/** Quita los últimos km de una polilínea. */
const acortarKm = (linea: LonLat[], km: number): LonLat[] => {
  const d = (a: LonLat, b: LonLat) => Math.hypot((b[0] - a[0]) * Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180), b[1] - a[1]) * 111.2;
  let resto = km;
  for (let i = linea.length - 1; i > 0; i--) {
    const tramo = d(linea[i - 1], linea[i]);
    if (tramo >= resto) {
      const f = tramo > 0 ? 1 - resto / tramo : 0;
      const a = linea[i - 1];
      const b = linea[i];
      return [...linea.slice(0, i), [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]];
    }
    resto -= tramo;
  }
  return [];
};

/**
 * Fichas 2D (sin piezas 3D) registradas como imagen del mapa, con el fotograma en que se usaron por última vez. Cada
 * color o icono nuevo añade una; al pasar de MAX_FICHAS_2D se quitan las que no salen en el fotograma actual.
 */
const fichas2d = new WeakMap<MapLibre, Map<string, number>>();
const MAX_FICHAS_2D = 64;
const añadirFicha2d = (map: MapLibre, id: string) => {
  if (!map.hasImage(id)) map.addImage(id, dibujarFicha(id), {pixelRatio: id.includes('|simbolo|') ? RATIO_SIMBOLO : id.includes('|peana|') || id.includes('|unidad|') ? 2 : RATIO_2D});
  let uso = fichas2d.get(map);
  if (!uso) fichas2d.set(map, (uso = new Map()));
  uso.delete(id);
  uso.set(id, performance.now());
};
const podarFichas2d = (map: MapLibre, enUso: Set<string>) => {
  const uso = fichas2d.get(map);
  if (!uso || uso.size <= MAX_FICHAS_2D) return;
  for (const id of [...uso.keys()]) {
    if (uso.size <= MAX_FICHAS_2D) break;
    if (enUso.has(id)) continue;
    uso.delete(id);
    if (map.hasImage(id)) map.removeImage(id);
  }
};

export const registrarImagenes = (map: MapLibre) => {
  const añadir = (id: string) => {
    if (map.hasImage(id)) return;
    if (id === 'mm-flecha') {
      // Triángulo SDF: se colorea con icon-color.
      map.addImage(id, lienzo(64, 64, (c) => {
        c.fillStyle = '#fff';
        c.beginPath();
        c.moveTo(32, 4);
        c.lineTo(58, 56);
        c.lineTo(32, 44);
        c.lineTo(6, 56);
        c.closePath();
        c.fill();
      }), {sdf: true, pixelRatio: 2});
    }
    if (id === 'mm-papel') {
      // Etiqueta de papel estirable (9-slice): fondo crema con sombra suave.
      map.addImage(id, lienzo(48, 48, (c) => {
        c.shadowColor = 'rgba(0,0,0,0.35)';
        c.shadowBlur = 6;
        c.shadowOffsetY = 3;
        c.fillStyle = '#FFFDF6';
        c.fillRect(8, 6, 32, 32);
      }), {pixelRatio: 2, stretchX: [[16, 32]], stretchY: [[14, 30]], content: [12, 10, 36, 34]});
    }
    if (id === 'mm-chip') {
      // Ficha oscura estirable (9-slice) de las etiquetas con dato.
      map.addImage(id, lienzo(48, 48, (c) => {
        c.shadowColor = 'rgba(0,0,0,0.35)';
        c.shadowBlur = 6;
        c.shadowOffsetY = 2;
        c.fillStyle = LG.tinta(0.9);
        c.beginPath();
        c.roundRect(8, 6, 32, 32, 5);
        c.fill();
      }), {pixelRatio: 2, stretchX: [[16, 32]], stretchY: [[14, 30]], content: [12, 10, 36, 34]});
    }
    if (id === 'mm-placa') {
      // Placa de los textos de la pieza (9-slice): tinta casi opaca con filo claro fino y sombra suave.
      map.addImage(id, lienzo(48, 48, (c) => {
        c.shadowColor = 'rgba(0,0,0,0.4)';
        c.shadowBlur = 6;
        c.shadowOffsetY = 2;
        c.fillStyle = LG.tinta(0.88);
        c.beginPath();
        c.roundRect(8, 6, 32, 32, 4);
        c.fill();
        c.shadowColor = 'transparent';
        c.strokeStyle = LG.FILO;
        c.lineWidth = 1;
        c.stroke();
      }), {pixelRatio: 2, stretchX: [[16, 32]], stretchY: [[14, 30]], content: [12, 10, 36, 34]});
    }
    // Caja de choque invisible del punto de ciudad del atlas (16 px; casi transparente, no vacía del todo).
    if (id === 'mm-hueco') map.addImage(id, lienzo(16, 16, (c) => {
      c.fillStyle = 'rgba(0,0,0,0.004)';
      c.fillRect(0, 0, 16, 16);
    }));
    if (id.startsWith('ficha|')) añadirFicha2d(map, id);
    // Trama de manzanas de la mancha urbana (estilos.ts, capasMancha): bloques de casas irregulares separados por calles,
    // en un azulejo de 64 px que se repite. Semilla fija: igual en cada fotograma y en cada render. 'mm-manzanas|color'.
    if (id.startsWith('mm-manzanas|') && !map.hasImage(id)) {
      const color = id.split('|')[1];
      let semilla = 7;
      const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
      map.addImage(id, lienzo(128, 128, (c) => {
        c.fillStyle = color;
        // Rejilla de calles algo torcida: manzanas de 10–20 px con su patio (huecos) y algún bloque partido.
        for (let y = 2; y < 128; y += 16) {
          for (let x = 2; x < 128; x += 16) {
            if (azar() < 0.12) continue; // plaza o parque
            const w = 9 + Math.floor(azar() * 4), h = 9 + Math.floor(azar() * 4);
            c.globalAlpha = 0.55 + azar() * 0.45;
            if (azar() < 0.35) {
              c.fillRect(x, y, Math.floor(w / 2) - 1, h);
              c.fillRect(x + Math.floor(w / 2) + 1, y, w - Math.floor(w / 2) - 1, h);
            } else {
              c.fillRect(x, y, w, h);
              c.clearRect(x + 3, y + 3, Math.max(0, w - 6), Math.max(0, h - 6));
            }
          }
        }
      }), {pixelRatio: 2});
    }
    // Punto de ciudad (estilos.ts): disco de 15 px de radio con filo por fuera, dibujado a 4× para que no se vea
    // pixelado cuando crece de cerca. 'mm-punto|relleno|filo|grosor'.
    if (id.startsWith('mm-punto|') && !map.hasImage(id)) {
      const [, relleno, filo, g] = id.split('|');
      const grosor = Number(g) || 2;
      const lado = Math.ceil((15 + grosor) * 2 + 2);
      map.addImage(id, lienzo(lado * 4, lado * 4, (c) => {
        c.scale(4, 4);
        c.beginPath();
        c.arc(lado / 2, lado / 2, 15 + grosor / 2, 0, Math.PI * 2);
        c.fillStyle = relleno;
        c.fill();
        c.lineWidth = grosor;
        c.strokeStyle = filo;
        c.stroke();
      }), {pixelRatio: 4});
    }
  };
  ['mm-flecha', 'mm-papel', 'mm-chip', 'mm-placa', 'mm-hueco'].forEach(añadir);
  // Resolvedor de imágenes que faltan: MapLibre lo llama antes de dar una imagen por perdida y lo conserva al cambiar de
  // estilo. Con solo el evento 'styleimagemissing' la imagen llegaba tarde para esa petición (aviso «mm-flecha could
  // not be loaded» y un fotograma sin flecha).
  map.setMissingStyleImageResolver((id) => añadir(id));
};

// ── Sincronización proyecto → mapa en el segundo t ─────────────────────────────────

type FC = GeoJSON.FeatureCollection;
const fc = (features: GeoJSON.Feature[]): FC => ({type: 'FeatureCollection', features});

const paisesActivos = new WeakMap<MapLibre, Set<string>>();

/** ¿Mismo valor? Comparación profunda de datos GeoJSON (objetos, listas y valores simples), que sale a la primera diferencia. */
const iguales = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!iguales(a[i], b[i])) return false;
    return true;
  }
  if (Array.isArray(b)) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) if (!iguales((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])) return false;
  return true;
};
/** Últimos datos enviados a cada fuente GeoJSON (por mapa y por objeto fuente: al recargar el estilo la fuente es otra). */
const datosFijados = new WeakMap<object, unknown>();
const fijar = (map: MapLibre, fuente: string, datos: FC) => {
  const s = map.getSource(fuente) as GeoJSONSource | undefined;
  if (!s) return;
  // Mismos datos que en el fotograma anterior: no se reenvían. Cada setData hace que el trabajador vuelva a teselar la
  // fuente y que el mapa repinte y recoloque rótulos antes de dar 'idle'; se llamaba para ~15 fuentes en cada fotograma
  // aunque casi nunca cambiaban (un plano quieto, una ruta ya dibujada). La imagen es la misma: el mapa ya tiene esos datos.
  if (iguales(datosFijados.get(s), datos)) return;
  datosFijados.set(s, datos);
  s.setData(datos);
};

/**
 * Atlas: la línea de fuente va abajo a la derecha, encima del mapa. Una fila de cajas de choque invisibles, ancladas en
 * ese rincón de la pantalla (se recalculan con la cámara en cada fotograma), echa de ahí a los rótulos de país: antes el
 * crédito pisaba MOZAMBIQUE.
 */
const reservarCredito = (map: MapLibre, p: Proyecto) => {
  if (p.estilo !== 'atlas' || !map.getLayer('paises-etiquetas')) return;
  if (!map.getSource('mm-reserva')) {
    map.addSource('mm-reserva', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    // Encima de todo: se coloca la primera y no deja sitio a nadie.
    map.addLayer({id: 'mm-reserva', type: 'symbol', source: 'mm-reserva', layout: {'icon-image': 'mm-hueco',
      'icon-size': ['get', 'tam'], 'icon-allow-overlap': true, 'icon-ignore-placement': false, 'icon-pitch-alignment': 'viewport',
      'icon-rotation-alignment': 'viewport'}, paint: {'icon-opacity': 0}});
  }
  const c = map.getContainer();
  const [W, H] = [c.clientWidth, c.clientHeight];
  const puntos: GeoJSON.Feature[] = [];
  if (p.fuente && W > 0 && H > 0) {
    // Medidas del crédito (overlay.ts): cursiva de 32/1080 del lado corto, margen derecho 32 y base a 54 (en vertical,
    // dentro de la zona segura: base a 380 y margen derecho 140).
    const u = Math.min(W, H) / 1080;
    const alto = 40 * u;
    const vertical = H > W;
    const ancho = Math.min(W * 0.9, p.fuente.length * 15 * u + 20 * u);
    const base = H - (vertical ? 380 : 54) * u;
    const der = (vertical ? 134 : 26) * u;
    const y = base - alto / 2 + 6 * u;
    for (let x = W - der - alto / 2; x > W - der - ancho; x -= alto * 0.9) {
      const ll = map.unproject([x, y]);
      puntos.push({type: 'Feature', properties: {tam: alto / 16}, geometry: {type: 'Point', coordinates: [ll.lng, ll.lat]}});
    }
  }
  fijar(map, 'mm-reserva', {type: 'FeatureCollection', features: puntos});
};

// ── Rótulos de país y bordes del cuadro ─────────────────────────────────────────────

/** Países de la historia en el segundo t (los rotula 'paises-etiquetas', a tamaño pleno). */
const isosHistoria = (p: Proyecto, t: number) => new Set(p.elementos
  .filter((e) => !e.oculto && (e.tipo === 'pais' || e.tipo === 'territorio') && t >= e.desde && (e.hasta == null || t < e.hasta))
  .map((e) => (e as {iso: string}).iso));

/** Escala de los rótulos de país del estilo (preset): sale de la primera parada del tamaño (25,5 × escala a z4). */
const escalaRotulos = (map: MapLibre) => {
  const ts = map.getLayoutProperty('paises-etiquetas', 'text-size') as unknown;
  const v = Array.isArray(ts) && Array.isArray(ts[4]) ? Number(ts[4][1]) / 25.5 : 1;
  return Number.isFinite(v) && v > 0 ? v : 1;
};

/** Ancho (px a la escala del mapa) de un rótulo de país: letras × tamaño × (0,72 + espaciado), partido en líneas. */
const anchoRotulo = (texto: string, tam: number, maxEm: number) => Math.min(texto.length * tam * (0.72 + ESPACIADO_PAIS), maxEm * tam);
const textoRotulo = (q: Record<string, unknown>, iso: string, vecino: boolean) =>
  vecino && CORTOS_ES[iso] ? CORTOS_ES[iso] : String(q.nombre ?? q.nombre_en ?? '');

/**
 * Atlas: un rótulo de país que se saldría por un lado del cuadro («KINA FASO», «RRUECOS») no se pinta. MapLibre no lo
 * trae: se proyectan los dos extremos del rótulo (tumbado en el plano del mapa, su ancho en px vale a la escala del
 * zoom actual) y se deja el estado 'borde' (0 o 1) en el país; la opacidad del rótulo lo multiplica. Es pintura, así
 * que no cambia la colocación de los demás.
 */
const bordesPrevios = new WeakMap<MapLibre, Map<string, number>>();
// ── Fundidos ────────────────────────────────────────────────────────────────────────
// Dentro de un plano nada del mapa base se enciende ni se apaga de golpe: nombres de país, vecinos y ciudades entran y
// salen fundiéndose (FUNDIDO_S). En un corte de plano, al saltar atrás en el tiempo o en el primer fotograma, el cambio
// es inmediato (el corte ya es un cambio de imagen). El render va fotograma a fotograma en orden, así que el fundido
// depende solo del tiempo: sale igual a 4 que a 30 fps.
const FUNDIDO_S = 0.45;
const relojes = new WeakMap<MapLibre, {t: number; plano: number; dt: number; salto: boolean; n: number}>();
let pases = 0; // pases de aplicarElementos (memoria por fotograma: epocaCabeEnPlano)
const avanzarReloj = (map: MapLibre, p: Proyecto, t: number) => {
  const plano = p.camara.length ? planoEn(cortesDe(p.camara), t) : 0;
  const r = relojes.get(map);
  const dt = r ? t - r.t : 0;
  // El mismo segundo otra vez (editor en pausa al editar, o el fotograma de calentamiento de capturarPNG y del render)
  // también es un salto: con dt = 0 el fundido no avanzaba nunca y se quedaba lo del pase anterior (la leyenda o el
  // título, que pinta el overlay después del primer pase, no apagaban los nombres que tapan en una vista previa).
  const salto = !r || dt <= 0 || dt > 1 || r.plano !== plano;
  relojes.set(map, {t, plano, dt: salto ? 0 : dt, salto, n: ++pases});
};
/** Valor fundido hacia el objetivo (0–1) para la clave k, con la memoria prev. */
const fundir = (map: MapLibre, prev: Map<string, number>, k: string, objetivo: number) => {
  const r = relojes.get(map);
  const v = prev.get(k);
  if (v == null || !r || r.salto) return objetivo;
  const paso = r.dt / FUNDIDO_S;
  return objetivo > v ? Math.min(objetivo, v + paso) : Math.max(objetivo, v - paso);
};
/** ¿Se sale del cuadro (W×H) el rótulo de este país anclado en 'en'? Extremos proyectados con la función dada. */
const rotuloFuera = (en: LonLat, q: Record<string, unknown>, iso: string, pleno: boolean, z: number, esc: number,
  proyectar: (l: LngLat) => {x: number; y: number}, W: number, H: number, margen: number) => {
  const mundo = 512 * 2 ** z;
  const tam = tamanoPaisPx(q, z, esc, pleno);
  const medio = anchoRotulo(textoRotulo(q, iso, !pleno), tam, pleno ? 30 : 18) / 2 / mundo;
  // Alto: media línea y algo más (las anclas variables lo suben o bajan hasta una línea).
  const alto = (tam * 0.95) / mundo;
  const m = MercatorCoordinate.fromLngLat(en);
  return [[-medio, 0], [medio, 0], [0, -alto], [0, alto], [-medio, -alto * 0.6], [medio, -alto * 0.6]].some(([dx, dy]) => {
    const pt = proyectar(new MercatorCoordinate(m.x + dx, m.y + dy).toLngLat());
    return pt.x < margen || pt.x > W - margen || pt.y < margen || pt.y > H - margen;
  });
};
/** Caja en pantalla (px) del rótulo de un país anclado en 'en': extremos tumbados en el plano del mapa, proyectados. */
const cajaRotuloPais = (en: LonLat, q: Record<string, unknown>, iso: string, pleno: boolean, z: number, esc: number,
  proyectar: (l: LngLat) => {x: number; y: number}): [number, number, number, number] => {
  const mundo = 512 * 2 ** z;
  const tam = tamanoPaisPx(q, z, esc, pleno);
  // Un nombre más ancho que su text-max-width (30 em la historia, 18 los vecinos) va en varias líneas: la caja es más
  // alta y más estrecha («REINO DE LAS DOS SICILIAS» en tres líneas pisaba «CONGRESO DE VIENA» y no se apagaba).
  const texto = textoRotulo(q, iso, !pleno);
  const maxEm = pleno ? 30 : 18;
  const bruto = texto.length * tam * (0.72 + ESPACIADO_PAIS);
  const lineas = Math.max(1, Math.ceil(bruto / (maxEm * tam)));
  const medio = Math.min(anchoRotulo(texto, tam, maxEm), bruto / lineas + tam) / 2 / mundo;
  const alto = (tam * 0.6 * lineas) / mundo;
  const m = MercatorCoordinate.fromLngLat(en);
  const pts = [[-medio, -alto], [medio, -alto], [-medio, alto], [medio, alto]].map(([dx, dy]) =>
    proyectar(new MercatorCoordinate(m.x + dx, m.y + dy).toLngLat()));
  return [Math.min(...pts.map((q) => q.x)), Math.min(...pts.map((q) => q.y)), Math.max(...pts.map((q) => q.x)), Math.max(...pts.map((q) => q.y))];
};
/** Escala y espaciado del rótulo de país de los estilos que no son el atlas, leídos de su capa (estilos.ts). */
const medidaRotuloPlano = (map: MapLibre) => {
  const ts = map.getLayer('paises-etiquetas') ? map.getLayoutProperty('paises-etiquetas', 'text-size') as unknown : null;
  // ['interpolate', ['linear'], ['zoom'], 1, ['*', esc, …], …]
  const e = Array.isArray(ts) && Array.isArray(ts[4]) && ts[4][0] === '*' ? Number(ts[4][1]) : 1;
  const sp = map.getLayer('paises-etiquetas') ? Number(map.getLayoutProperty('paises-etiquetas', 'text-letter-spacing')) : NaN;
  return {esc: Number.isFinite(e) && e > 0 ? e : 1, espaciado: Number.isFinite(sp) ? sp : 0.14};
};
/**
 * Caja en pantalla (px) del rótulo de país de los estilos que no son el atlas: de pie (mira a cámara), centrado en su
 * punto, con su tamaño (tamanoPaisPlanoPx) y partido en líneas por palabras a su text-max-width de 7 em. Con la caja del
 * atlas (tumbada, otro tamaño) la regla 16 no veía «ÁFRICA» bajo «ROMA EN SU APOGEO» en el hipsométrico.
 */
const cajaRotuloPlano = (en: LonLat, q: Record<string, unknown>, z: number, medida: {esc: number; espaciado: number},
  proyectar: (l: LngLat) => {x: number; y: number}): [number, number, number, number] => {
  const tam = tamanoPaisPlanoPx(q, z, medida.esc);
  const em = tam * (0.7 + medida.espaciado);
  // Partido como MapLibre: palabras enteras, cada línea hasta 7 em (una palabra más larga va sola en su línea).
  const lineas: number[] = [];
  for (const pal of String(q.nombre ?? q.nombre_en ?? '').split(/\s+/).filter(Boolean)) {
    const w = pal.length * em;
    const ult = lineas.length - 1;
    if (ult >= 0 && lineas[ult] + em + w <= 7 * tam) lineas[ult] += em + w;
    else lineas.push(w);
  }
  const ancho = Math.max(tam, ...lineas) + 4;
  const alto = Math.max(1, lineas.length) * tam * 1.2 + 4;
  const c = proyectar(new LngLat(en[0], en[1]));
  return [c.x - ancho / 2, c.y - alto / 2, c.x + ancho / 2, c.y + alto / 2];
};
/**
 * Vecinos fijos por plano. MapLibre recolocaba los nombres de los vecinos en cada fotograma (probaba arriba, abajo, a un
 * lado y competía por el sitio): al moverse la cámara EMIRATOS u OMÁN «bailaban», cambiaban de sitio o se apagaban y
 * encendían, y distraían del foco. Ahora se decide UNA vez por plano qué vecinos se ven: los que, al principio, a la
 * mitad y al final del plano, caben enteros en el cuadro y no chocan con los nombres de la historia ni entre sí (por
 * prioridad: los grandes primero). Esos quedan fijos en su punto todo el plano; los demás no salen.
 */
/** Con cámara, la capa de vecinos no recoloca ni compite: cada nombre fijo en su punto (lo decide vecinosDelPlano). */
const fijarCapaVecinos = (map: MapLibre, p: Proyecto) => {
  // Hiperreal no fija nada: sus nombres de país (hiper-paises) y las capitales comparten la colisión y no se montan.
  if (p.estilo === 'hiperreal') return;
  const fijar = p.estilo === 'atlas' && p.camara.length > 0;
  // Ciudades con foco: las elige ciudadesDelPlano (capitales de la historia que caben todo el plano). Sin zoom mínimo
  // ni competencia por el sitio: si no, Belmopán aparecía de golpe al pasar el zoom 5 o al ganar una colisión.
  const foco = fijar && p.opciones.soloHistoria !== false;
  for (const id of ['ciudades-texto-a', 'ciudades-texto-b', 'ciudades-texto-u']) {
    const solapa = foco || id === 'ciudades-texto-a';
    const capa = map.getLayer(id);
    if (!capa) continue;
    if (Boolean(map.getLayoutProperty(id, 'text-allow-overlap')) !== solapa) {
      map.setLayoutProperty(id, 'text-allow-overlap', solapa);
      map.setLayoutProperty(id, 'icon-allow-overlap', solapa);
    }
    // El zoom mínimo se mira aparte: la capa de capitales ('a') ya solapa de serie y, si no, se quedaba con su mínimo 2,5
    // también con foco (la capital elegida para el plano aparecía de golpe al pasar el zoom 2,5). Solo en el atlas: los
    // demás estilos tienen otros mínimos (estilos.ts).
    // La de escala urbana ('u', ciudades medianas del sitio) no baja nunca de su zoom: a escala de país serían ruido.
    const minimo = id === 'ciudades-texto-u' ? ZOOM_URBANO : foco ? 0 : id === 'ciudades-texto-a' ? 2.5 : 5;
    if (p.estilo === 'atlas' && capa.minzoom !== minimo) map.setLayerZoomRange(id, minimo, 24);
  }
  // Se mira la capa y no un recuerdo: al recargar el estilo la capa vuelve a nacer con sus anclas variables. Igual las
  // copias de una época (mm-epoca-N-rotulos-vecinos).
  for (const id of ['paises-etiquetas-vecinos', ...[0, 1, 2, 3].map((n) => `mm-epoca-${n}-rotulos-vecinos`)]) {
    if (!map.getLayer(id) || Boolean(map.getLayoutProperty(id, 'text-allow-overlap')) === fijar) continue;
    map.setLayoutProperty(id, 'text-allow-overlap', fijar);
    map.setLayoutProperty(id, 'text-ignore-placement', fijar);
    map.setLayoutProperty(id, 'text-variable-anchor-offset', fijar ? undefined : ANCLAS_PAIS);
    map.setLayoutProperty(id, 'text-anchor', fijar ? 'center' : undefined);
  }
};
/**
 * Franja nítida del atlas: la lente (overlay.ts) desenfoca arriba y abajo, y abajo la perspectiva agranda la letra. Un
 * nombre fuera de esta franja se lee borroso y enorme (GUATEMALA en primer plano, tapado por el título): no se pinta ahí.
 */
const enFranjaNitida = (c: [number, number, number, number], W: number, H: number) => {
  const z = zonaRotulos(W, H);
  return c[1] >= z.arriba && c[3] <= z.abajo && c[2] <= z.derecha;
};
/**
 * Límites de la franja donde puede ir un rótulo fijo (px CSS). En horizontal, la franja nítida de la lente (15–82 % del
 * alto). En vertical (Reel/TikTok) además la zona segura de overlay.ts (MARGEN_VERTICAL, en px sobre 1080 de ancho):
 * abajo el pie de texto de la aplicación empieza al 80 % del alto (380 de 1920), antes que el desenfoque, y a la derecha
 * la columna de botones de la aplicación tapa el final de los nombres (IRÁN, en el reel vertical de Irán, acababa a
 * 30 px del borde derecho, justo donde van «me gusta» y «comentar»).
 */
/**
 * ¿Es el rótulo del propio país que el encuadre vertical tiene delante (un «TAIWÁN» sobre Taiwán)? En vertical el país
 * llena el cuadro y la placa oscura lo tapaba entero (bloqueo-taiwan 9:16: la caja cubría casi toda la isla, que es lo
 * que se cuenta). Ese rótulo va sin placa, en tinta con halo claro. En horizontal, y con cualquier otro texto, no cambia.
 */
const sinAcentos = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const sinPlacaEnVertical = (texto: string, p: Proyecto) => {
  if (p.alto <= p.ancho) return false;
  const t = sinAcentos(texto);
  return (p.elementos as Elemento[]).some((x) => x.tipo === 'pais' && !x.oculto && sinAcentos(x.nombre ?? '') === t);
};
const zonaRotulos = (W: number, H: number) => {
  if (H <= W) return {arriba: 0.15 * H, abajo: 0.82 * H, derecha: W};
  const u = W / 1080;
  return {arriba: Math.max(0.15 * H, MARGEN_VERTICAL.arriba * u), abajo: Math.min(0.82 * H, H - MARGEN_VERTICAL.abajo * u),
    derecha: W - MARGEN_VERTICAL.derecha * u};
};
/**
 * Tarjetas de cifra que salen en algún momento entre t0 y t1 (px CSS del mapa). Un nombre fijo del plano no puede ir
 * debajo: la tarjeta es opaca y el nombre desaparecía (IRÁN bajo «≈ 20 %» en el plano de Ormuz del reel de Irán).
 */
const cifrasDelPlano = (p: Proyecto, t0: number, t1: number, W: number, H: number) =>
  p.elementos.filter((e): e is ElemCifra => e.tipo === 'cifra' && !e.oculto && e.desde < t1 && (e.hasta == null || e.hasta > t0))
    .map((e) => cajaCifra(W, H, e, globoArriba(p, W, H))).filter((c): c is [number, number, number, number] => Boolean(c));
const solapan = (a: [number, number, number, number], b: [number, number, number, number], m = 0) =>
  a[0] < b[2] + m && a[2] > b[0] - m && a[1] < b[3] + m && a[3] > b[1] - m;
/** Caja (lon/lat) de cada país, para descartar rápido en paisEn. */
const cajasGeo = new Map<string, [number, number, number, number]>();
const enGeometria = (g: MultiPolygon, lon: number, lat: number) =>
  g.some((pol) => enAnilloXY(lon, lat, pol[0]) && !pol.slice(1).some((h) => enAnilloXY(lon, lat, h)));
/** País (iso) bajo un punto lon/lat, o null si es mar (o aún no han llegado las geometrías). */
const paisEn = (lon: number, lat: number): string | null => {
  for (const [iso, g] of geometrias) {
    let c = cajasGeo.get(iso);
    if (!c) {
      c = [Infinity, Infinity, -Infinity, -Infinity];
      for (const pol of g) for (const [x, y] of pol[0]) c = [Math.min(c[0], x), Math.min(c[1], y), Math.max(c[2], x), Math.max(c[3], y)];
      cajasGeo.set(iso, c);
    }
    if (lon < c[0] || lon > c[2] || lat < c[1] || lat > c[3]) continue;
    if (enGeometria(g, lon, lat)) return iso;
  }
  return null;
};
/**
 * Qué pisa a lo ancho el nombre de un país anclado en 'en': 15 muestras a lo largo del texto, de punta a punta, sobre
 * su eje en el plano del mapa (el nombre va tumbado en el mapa y gira con el rumbo: muestrear la
 * línea media de su caja en pantalla se iba por encima del final de GUATEMALA, inclinado, y no veía que caía en
 * Honduras). Devuelve la fracción que cae en el mar, en tierra de otro país y en otro país de la historia. GUATEMALA,
 * en su punto en el último plano de Guatemala y Belice, acababa en Honduras.
 */
const cruceDelNombre = (iso: string, en: LonLat, q: Record<string, unknown>, z: number, esc: number, historia?: Set<string>) => {
  const n = 15;
  const mundo = 512 * 2 ** z;
  const tam = tamanoPaisPx(q, z, esc, true);
  // Un poco más ancho que la medida (×1,03) y sin margen: la medida de anchoRotulo es una media por letra, y BELICE,
  // con la B apenas dentro de Guatemala, se colaba como «entero dentro».
  const medio = (anchoRotulo(textoRotulo(q, iso, false), tam, 30) / 2 / mundo) * 1.03;
  const m = MercatorCoordinate.fromLngLat(en);
  let [agua, ajeno, deHistoria] = [0, 0, 0];
  for (let k = 0; k < n; k++) {
    const l = new MercatorCoordinate(m.x - medio + (2 * medio * k) / (n - 1), m.y).toLngLat();
    const otro = paisEn(l.lng, l.lat);
    if (otro === iso) continue;
    if (!otro) agua++;
    else ajeno++;
    if (otro && historia?.has(otro)) deHistoria++;
  }
  return {agua: agua / n, ajeno: ajeno / n, deHistoria: deHistoria / n};
};
const vecinosCache = new WeakMap<MapLibre, {clave: string; isos: Set<string>; historia: Set<string>}>();
/** Nombres de la historia que caben enteros en su punto todo el plano (los demás van con su rótulo extra del plano). */
const historiaFijaDelPlano = (map: MapLibre, p: Proyecto, t: number): Set<string> | null =>
  vecinosDelPlano(map, p, t) ? vecinosCache.get(map)?.historia ?? null : null;
const vecinosDelPlano = (map: MapLibre, p: Proyecto, t: number): Set<string> | null => {
  if (!p.camara.length || !rotulosPais.size) return null;
  const cont = map.getContainer();
  const [W, H] = [cont.clientWidth, cont.clientHeight];
  if (!W || !H) return null;
  const planos = planosDe(p.camara);
  const cortes = cortesDe(p.camara);
  const i = planoEn(cortes, t);
  const t0 = i === 0 ? 0 : planos[i][0].t;
  const t1 = i + 1 < planos.length ? planos[i + 1][0].t : Math.max(t0 + 0.1, p.duracion);
  const historia = isosHistoria(p, (t0 + t1) / 2);
  // Con geometrias.size (hasta que llegan los contornos no se sabe si un nombre cruza a otro país) y las tarjetas de
  // cifra del plano (si se edita una, se vuelve a decidir).
  const cifras = cifrasDelPlano(p, t0, t1, W, H);
  const clave = JSON.stringify([i, planos[i], t0, t1, W, H, [...historia].sort(), geometrias.size, cifras]);
  const ya = vecinosCache.get(map);
  if (ya?.clave === clave) return ya.isos;
  const esc = escalaRotulos(map);
  const tiempos = [t0 + 0.05, (t0 + t1) / 2, t1 - 0.05];
  const zooms = tiempos.map((tt) => (vistaEn(p.camara, tt, W)?.zoom ?? 4) + desfaseZoom(H));
  const zMin = Math.min(...zooms);
  type Caja = [number, number, number, number];
  const pad = 10 * (H / 540);
  const choca = (a: Caja, b: Caja) => a[0] < b[2] + pad && a[2] + pad > b[0] && a[1] < b[3] + pad && a[3] + pad > b[1];
  // Candidatos: los que la capa de vecinos pintaría en todo el plano (min_label ya alcanzado con el zoom más abierto).
  const cands = [...rotulosPais].filter(([iso, {q}]) => !historia.has(iso) && Number(q.min_label ?? 5) < 6 &&
    Number(q.min_label ?? 5) <= zMin + 0.25 && Number(q.dependencia ?? 0) !== 1 && Number(q.holgura ?? 200) >= 10)
    .sort((a, b) => {
      const pr = (q: Record<string, unknown>) => Number(q.min_label ?? 5) - 0.6 * Math.log(Math.max(5, Number(q.holgura ?? 200)) / 100);
      return pr(a[1].q) - pr(b[1].q);
    });
  // Cajas en pantalla de cada candidato y de los nombres de la historia, en los tres momentos.
  const cajasEn = tiempos.map((tt, k) => conVista(map, p, tt, ({tr}) => {
    const proyectar = (l: LngLat) => tr.locationToScreenPoint(l);
    const hist: Caja[] = [];
    const histDentro = new Set<string>();
    for (const iso of historia) {
      const r = rotulosPais.get(iso);
      if (!r) continue;
      const c = cajaRotuloPais(r.en, r.q, iso, true, zooms[k], esc, proyectar);
      hist.push(c);
      // Y que no cruce a otro país: GUATEMALA en su punto, en el plano cerrado del final, acababa sobre Honduras. Si
      // cruza, pasa a rótulo extra (que busca sitio dentro de su país y prueba tamaños menores). El mar no cuenta: OMÁN
      // o CATAR asomando sobre el agua se leen bien, y así los países que siempre cabían siguen igual.
      if (c[0] >= 0 && c[2] <= W && enFranjaNitida(c, W, H) && !cifras.some((x) => solapan(c, x)) &&
        !cruceDelNombre(iso, r.en, r.q, zooms[k], esc).ajeno) histDentro.add(iso);
    }
    const vec = new Map<string, Caja | null>();
    for (const [iso, {en, q}] of cands) {
      const c = cajaRotuloPais(en, q, iso, false, zooms[k], esc, proyectar);
      const dentro = c[0] >= 4 && c[2] <= W - 4 && enFranjaNitida(c, W, H) && !cifras.some((x) => solapan(c, x));
      vec.set(iso, dentro ? c : null);
    }
    return {hist, vec, histDentro};
  }));
  const isos = new Set<string>();
  if (cajasEn.every(Boolean)) {
    const aceptadas: Caja[][] = tiempos.map(() => []);
    for (const [iso] of cands) {
      const ok = cajasEn.every((m, k) => {
        const c = m!.vec.get(iso);
        return c && !m!.hist.some((h) => choca(c, h)) && !aceptadas[k].some((x) => choca(c, x));
      });
      if (!ok) continue;
      isos.add(iso);
      cajasEn.forEach((m, k) => aceptadas[k].push(m!.vec.get(iso)!));
    }
  }
  // De la historia, los que caben enteros en su punto en los tres momentos; los demás no se pintan en su punto (su
  // rótulo extra, calculado para el plano, ocupa su lugar). Antes se decidía en cada fotograma y al girar la cámara
  // EMIRATOS se apagaba y encendía en el borde.
  const historiaFija = new Set([...historia].filter((iso) => cajasEn.every((m) => m?.histDentro.has(iso))));
  vecinosCache.set(map, {clave, isos, historia: historiaFija});
  return isos;
};

const rotulosAlBorde = (map: MapLibre, p: Proyecto, t: number) => {
  // En todos los estilos (regla 16): fuera del atlas solo se mira si un texto o un panel de la pieza tapa el nombre.
  if (!map.getSource('ne-etiquetas') || !rotulosPais.size) return;
  const atlas = (p.estilo === 'atlas' || p.estilo === 'hiperreal');
  const medida = atlas ? null : medidaRotuloPlano(map);
  const cont = map.getContainer();
  const [W, H] = [cont.clientWidth, cont.clientHeight];
  if (!W || !H) return;
  let prev = bordesPrevios.get(map);
  if (!prev) bordesPrevios.set(map, (prev = new Map()));
  const z = map.getZoom();
  const esc = escalaRotulos(map);
  const historia = isosHistoria(p, t);
  const b = map.getBounds();
  const proyectar = (l: LngLat) => map.project(l);
  // Los rótulos fijos de cada país y los extra de este plano (rotulosExtra): los dos llevan el estado por iso.
  const extras = map.getSource('mm-etiquetas-extra') ? (extrasCache.get(map)?.fc.features ?? []) : [];
  const lista: [string, string, LonLat, Record<string, unknown>][] = [
    ...[...rotulosPais].map(([iso, {en, q}]) => ['ne-etiquetas', iso, en, q] as [string, string, LonLat, Record<string, unknown>]),
    ...extras.map((f) => ['mm-etiquetas-extra', String(f.properties?.iso), (f.geometry as GeoJSON.Point).coordinates as LonLat,
      f.properties ?? {}] as [string, string, LonLat, Record<string, unknown>])];
  // Los de una época (historical-basemaps): mismo trato, con su id de entidad y su propio «de la historia».
  const plenos = new Set<string>();
  for (const r of rotulosEpocaVisibles(map)) {
    lista.push([r.fuente, r.id, r.en, r.q]);
    if (r.pleno) plenos.add(`${r.fuente}|${r.id}`);
  }
  const esHistoria = (fuente: string, iso: string) => (fuente.startsWith('mm-epoca-') ? plenos.has(`${fuente}|${iso}`) : historia.has(iso));
  const fijos = atlas ? vecinosDelPlano(map, p, t) : null;
  // Una vez por fotograma y no por país: cada llamada rehacía la clave del plano (con las tarjetas de cifra medidas).
  const historiaFija = fijos ? historiaFijaDelPlano(map, p, t) : null;
  for (const [fuente, iso, en, q] of lista) {
    let borde = 1;
    const dentro = en[0] >= b.getWest() - 30 && en[0] <= b.getEast() + 30 && en[1] >= b.getSouth() - 30 && en[1] <= b.getNorth() + 30;
    // Vecinos de hoy con cámara: los elegidos para todo el plano (vecinosDelPlano), sin decidir fotograma a fotograma.
    if (fijos && fuente === 'ne-etiquetas' && !esHistoria(fuente, iso)) {
      if (!fijos.has(iso)) borde = 0;
    } else if (fijos && fuente === 'ne-etiquetas') {
      if (!historiaFija?.has(iso)) borde = 0;
    } else if (fijos && fuente === 'mm-etiquetas-extra') {
      // El rótulo extra ya se calcula para que quepa todo el plano: sin decidir fotograma a fotograma.
    } else if (fijos && fuente.startsWith('mm-epoca-')) {
      // Rótulos de una época: también decididos una vez por plano (enteros y en la franja nítida de principio a fin).
      // Se decide antes de mirar las variantes ocultas: en el primer fotograma de un plano, la lista de ocultas aún era
      // la del plano anterior y el punto elegido ahora se saltaba (su nombre entraba tarde y fundiéndose tras el corte).
      const cabe = epocaCabeEnPlano(map, p, t, fuente, iso, en, q, esHistoria(fuente, iso));
      // De un país con dos puntos de rótulo, solo el elegido para el plano (el otro va filtrado en su capa).
      if (epocaPlanoCache.get(map)?.ocultas.has(`${fuente}|${iso}|${q.dup ?? 0}`)) continue;
      if (!dentro) continue;
      if (!cabe) borde = 0;
    } else if (atlas && dentro && rotuloFuera(en, q, iso, esHistoria(fuente, iso), z, esc, proyectar, W, H, 0)) {
      // Con el ancla fuera también cuenta: LIBIA, con el ancla justo encima del cuadro, asomaba cortada por arriba.
      borde = 0;
    }
    // Lo decidido para todo el plano se mira en tres momentos; entre ellos la cámara puede llevar el nombre al borde
    // («ANCIA», «ME» cortados en 9:16, muestra de épocas 20-10). Un nombre que no cabe entero en este fotograma no se pinta.
    if (fijos && dentro && borde && rotuloFuera(en, q, iso, esHistoria(fuente, iso), z, esc, proyectar, W, H, 0)) borde = 0;
    // Bajo un texto o un pin de la pieza («BAB EL-MANDEB» sobre ETIOPÍA): el nombre se apaga mientras dure el texto.
    if (dentro && borde) {
      const c = medida ? cajaRotuloPlano(en, q, z, medida, proyectar) : cajaRotuloPais(en, q, iso, esHistoria(fuente, iso), z, esc, proyectar);
      const area = Math.max(1, (c[2] - c[0]) * (c[3] - c[1]));
      const solape = (x: [number, number, number, number], m: number) =>
        Math.max(0, Math.min(c[2], x[2] + m) - Math.max(c[0], x[0] - m)) * Math.max(0, Math.min(c[3], x[3] + m) - Math.max(c[1], x[1] - m));
      // Con 6 px de aire: rozarse ya se lee como un solo rótulo («BAB EL-MANDEB» apoyado en ETIOPÍA).
      const k = todasCajas.cajas.findIndex((x) => solape(x, 6) > 0.03 * area);
      // El nombre del país se apaga mientras un texto de la pieza lo pisa, también si es de la historia: el texto dice algo
      // más concreto («ESEQUIBO» sobre GUYANA se leía «ESEQUIRO VA» en los tres intentos del director).
      if (k >= 0) {
        borde = 0;
        rotulosApagados.set(`${fuente}|${iso}`, {nombre: String(q.nombre ?? iso), por: todasCajas.nombres[k] ?? ''});
      }
      // Medio tapado por la leyenda o el título («ETI» asomando bajo la leyenda) tampoco se pinta; tampoco los de la
      // historia (GEORGIA y UZBEKISTÁN asomaban bajo el título final de la URSS).
      if (borde) {
        // Cualquier mordisco cuenta (con 6 px de aire, como los textos): la tarjeta de un personaje que tapaba un 15 % de
        // BRASIL dejaba «BRA…» asomando (Perfil de líder, 20-10); el 20 % de antes lo dejaba pasar.
        for (const {caja, t: tp} of panelesOverlay.values()) if (Math.abs(tp - t) < 0.5 && solape(caja, 6) > 0.03 * area) borde = 0;
        // Ni bajo la placa de telemetría de la misión (src/mision-starship.ts): «[A» de COLOMBIA asomaba junto a
        // «STARSHIP · ASCENSO» en el 9:16 de Necoclí (QA 12-11).
        const cw = map.getContainer().clientWidth, ch = map.getContainer().clientHeight;
        for (const f of placasMision.values()) if (solape([f[0] * cw, f[1] * ch, f[2] * cw, f[3] * ch], 6) > 0.03 * area) borde = 0;
      }
    }
    const k = `${fuente}|${iso}`;
    // Un país que entra en la historia: su nombre entra fundiéndose con él, no de golpe (calculado con su 'desde', así
    // sale igual en el vídeo que en un fotograma suelto).
    if (atlas && borde && !fuente.startsWith('mm-epoca-') && historia.has(iso)) borde *= entradaPais(p, iso, t);
    const v = Math.round(fundir(map, prev, k, borde) * 50) / 50;
    if (prev.get(k) !== v || !prev.has(k)) {
      map.setFeatureState({source: fuente, id: iso}, {borde: v});
      prev.set(k, v);
    }
  }
};
const epocaPlanoCache = new WeakMap<MapLibre, {clave: string; v: Map<string, boolean>; ocultas: Set<string>}>();
// El plano del fotograma, calculado una vez por fotograma y no por rótulo (una época trae ~250 puntos de rótulo).
// (por pase de aplicarElementos: en el editor el proyecto cambia en su sitio con el mismo t).
const epocaPlanoFotograma = new WeakMap<MapLibre, {n: number; W: number; H: number; clave: string; t0: number; t1: number}>();
const epocaCabeEnPlano = (map: MapLibre, p: Proyecto, t: number, fuente: string, id: string, en: LonLat,
  q: Record<string, unknown>, pleno: boolean) => {
  const cont = map.getContainer();
  const [W, H] = [cont.clientWidth, cont.clientHeight];
  let f = epocaPlanoFotograma.get(map);
  const n = relojes.get(map)?.n ?? -1;
  if (!f || f.n !== n || n < 0 || f.W !== W || f.H !== H) {
    const planos = planosDe(p.camara);
    const i = planoEn(cortesDe(p.camara), t);
    const t0 = i === 0 ? 0 : planos[i][0].t;
    const t1 = i + 1 < planos.length ? planos[i + 1][0].t : Math.max(t0 + 0.1, p.duracion);
    // Con el año de cada hueco: si la época cambia dentro del mismo plano (o se edita su año en el editor), los mismos
    // ids tienen otro punto de rótulo y la decisión del año anterior ya no vale.
    epocaPlanoFotograma.set(map, (f = {n, W, H, clave: JSON.stringify([i, planos[i], t0, t1, W, H, aniosEpoca(map)]), t0, t1}));
  }
  const {clave, t0, t1} = f;
  let c = epocaPlanoCache.get(map);
  if (c?.clave !== clave) epocaPlanoCache.set(map, (c = {clave, v: new Map(), ocultas: new Set()}));
  const k = `${fuente}|${id}|${q.dup ?? 0}|${pleno ? 1 : 0}`;
  if (!c.v.has(k)) {
    // Se decide todo de nuevo (p. ej. un país que entra en la historia a mitad del plano): sin arrastrar las variantes
    // ocultas de la decisión anterior. Si no, la que antes se ocultaba y ahora es la elegida seguía en «ocultas» junto a
    // la otra, rotulosAlBorde se saltaba las dos y el nombre se quedaba con el estado de antes.
    c.v.clear();
    c.ocultas.clear();
    // Todos los rótulos de la época de una vez: los de la historia primero y después por importancia (rango); cada uno
    // entra si cabe entero y en la franja nítida en los tres momentos y no pisa a uno ya aceptado (UZBEKISTÁN salía
    // encima de TURKMENISTÁN en el plano de la URSS).
    const esc = escalaRotulos(map);
    const todos = rotulosEpocaVisibles(map).map((r) => ({...r, k: `${r.fuente}|${r.id}|${r.q.dup ?? 0}|${r.pleno ? 1 : 0}`}));
    if (!todos.some((r) => r.k === k)) todos.push({fuente, id, en, q, pleno, k});
    todos.sort((a, b) => Number(b.pleno) - Number(a.pleno) || Number(a.q.rank ?? 9) - Number(b.q.rank ?? 9) ||
      Number(b.q.area ?? 0) - Number(a.q.area ?? 0));
    const tiempos = [t0 + 0.05, (t0 + t1) / 2, t1 - 0.05];
    const cajas = tiempos.map((tt) => {
      const z = (vistaEn(p.camara, tt, W)?.zoom ?? 4) + desfaseZoom(H);
      return conVista(map, p, tt, ({tr}) => todos.map((r) => {
        const b = cajaRotuloPais(r.en, r.q, r.id, r.pleno, z, esc, (l) => tr.locationToScreenPoint(l));
        if (!(b[0] >= 4 && b[2] <= W - 4 && enFranjaNitida(b, W, H))) return null;
        // El nombre de un país de la historia no puede salirse de su país en pantalla más de un 12 % de su anchura a cada
        // lado (BIELORRUSIA, en el plano general de 1991, cruzaba sobre Rusia y en carmesí no se leía).
        if (r.pleno) {
          const pts = contornoEntidadEpoca(map, r.fuente, r.id).map(([x, y]) => tr.locationToScreenPoint(new LngLat(x, y)));
          if (pts.length) {
            const yc = (b[1] + b[3]) / 2;
            const fila = pts.filter((q) => Math.abs(q.y - yc) < (b[3] - b[1]) * 1.5);
            const xs = (fila.length >= 2 ? fila : pts).map((q) => q.x);
            const m = 0.12 * (b[2] - b[0]);
            if (b[0] < Math.min(...xs) - m || b[2] > Math.max(...xs) + m) return null;
          }
        }
        return b;
      }));
    });
    const pad = 6 * (H / 540);
    const aceptadas: [number, number, number, number][][] = tiempos.map(() => []);
    const conNombre = new Set<string>();
    todos.forEach((r, i) => {
      // Un solo punto por país: el primero que cabe (si la URSS ya tiene nombre en Europa, no sale otro en Siberia).
      const ok = !conNombre.has(`${r.fuente}|${r.id}`) && cajas.every((m, j) => {
        const b = m?.[i];
        return b && !aceptadas[j].some((x) => b[0] < x[2] + pad && b[2] + pad > x[0] && b[1] < x[3] + pad && b[3] + pad > x[1]);
      });
      if (ok) {
        cajas.forEach((m, j) => aceptadas[j].push(m![i]!));
        conNombre.add(`${r.fuente}|${r.id}`);
      }
      c!.v.set(r.k, ok);
    });
    // Las variantes no elegidas de los países con dos puntos se filtran en su capa (comparten estado con la elegida).
    const variantes = new Map<string, typeof todos>();
    for (const r of todos) variantes.set(`${r.fuente}|${r.id}`, [...(variantes.get(`${r.fuente}|${r.id}`) ?? []), r]);
    const porFuente = new Map<string, string[]>();
    for (const vs of variantes.values()) {
      if (vs.length < 2) continue;
      const elegida = vs.find((r) => c!.v.get(r.k)) ?? vs[0];
      for (const r of vs) {
        if (r === elegida) continue;
        c.ocultas.add(`${r.fuente}|${r.id}|${r.q.dup ?? 0}`);
        porFuente.set(r.fuente, [...(porFuente.get(r.fuente) ?? []), `${r.id}|${r.q.dup ?? 0}`]);
      }
    }
    for (const f of new Set(todos.map((r) => r.fuente))) ocultarVariantesEpoca(map, f, porFuente.get(f) ?? []);
  }
  return c.v.get(k) ?? false;
};
/** 0→1 en FUNDIDO_S desde que el país entra en la historia (su primer 'desde' activo). */
const entradaPais = (p: Proyecto, iso: string, t: number) => {
  const desde = Math.min(...p.elementos.filter((e) => !e.oculto && (e.tipo === 'pais' || e.tipo === 'territorio') &&
    (e as {iso: string}).iso === iso && t >= e.desde && (e.hasta == null || t < e.hasta)).map((e) => e.desde));
  return Number.isFinite(desde) ? Math.min(1, Math.max(0, (t - desde) / FUNDIDO_S)) : 1;
};

type Vista3 = {tr: {locationToScreenPoint: (l: LngLat) => Point; screenPointToLocation: (p: Point) => LngLat}; W: number; H: number};
/**
 * Pone la cámara del segundo t en el mapa, ejecuta fn y la devuelve a donde estaba (todo síncrono: no llega a pintarse).
 * La transformación interna de MapLibre no es accesible en el paquete, así que se usa project/unproject del propio mapa.
 */
const conVista = <T>(map: MapLibre, p: Proyecto, t: number, fn: (v: Vista3) => T): T | null => {
  const cont = map.getContainer();
  const [W, H] = [cont.clientWidth, cont.clientHeight];
  const v = vistaEn(p.camara, t, W, p.elementos);
  if (!v || !W || !H) return null;
  const antes = {center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch(),
    elevation: map.getCenterElevation()};
  const pegado = map.getCenterClampedToGround();
  ponerVista(map, v, desfaseZoom(H));
  try {
    return fn({tr: {locationToScreenPoint: (l) => map.project(l), screenPointToLocation: (q) => map.unproject(q)}, W, H});
  } finally {
    map.jumpTo(antes);
    map.setCenterClampedToGround(pegado);
  }
};
/** Huella de la vista en el suelo (lon/lat), del contorno de la pantalla. */
const huella = ({tr, W, H}: Vista3): PolyClip => {
  const pts: [number, number][] = [];
  const n = 6;
  for (let i = 0; i < n; i++) pts.push([(W * i) / n, 0]);
  for (let i = 0; i < n; i++) pts.push([W, (H * i) / n]);
  for (let i = 0; i < n; i++) pts.push([W - (W * i) / n, H]);
  for (let i = 0; i < n; i++) pts.push([0, H - (H * i) / n]);
  const anillo = pts.map(([x, y]) => {
    const l = tr.screenPointToLocation(new Point(x, y));
    return [l.lng, l.lat] as [number, number];
  });
  anillo.push(anillo[0]);
  return [anillo];
};
const areaAnillo = (a: number[][]) => {
  let s = 0;
  for (let i = 0, j = a.length - 1; i < a.length; j = i++) s += a[j][0] * a[i][1] - a[i][0] * a[j][1];
  return Math.abs(s) / 2;
};
const enAnilloXY = (x: number, y: number, a: number[][]) => {
  let d = false;
  for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
    if (a[i][1] > y !== a[j][1] > y && x < ((a[j][0] - a[i][0]) * (y - a[i][1])) / (a[j][1] - a[i][1]) + a[i][0]) d = !d;
  }
  return d;
};
const distSegmento = (x: number, y: number, a: number[], b: number[]) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l = dx * dx + dy * dy;
  const k = l > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0;
  return Math.hypot(x - a[0] - k * dx, y - a[1] - k * dy);
};

/**
 * Atlas: rótulo extra para los países grandes cuyo punto de rótulo cae fuera del cuadro (la INDIA en un plano de
 * Bengala, CHINA en uno de Taiwán). Una vez por plano (entre cortes): se recorta el país a lo que se ve al principio,
 * en medio y al final del plano y, si lo visible pasa del 8 % del cuadro, el rótulo va en su centro visual (el punto
 * más alejado de los bordes, en pantalla). Fijo en el mapa durante todo el plano, como los demás.
 */
const extrasCache = new WeakMap<MapLibre, {clave: string; fc: GeoJSON.FeatureCollection}>();
const duplicados = new WeakMap<MapLibre, Set<string>>();
const rotulosExtra = (map: MapLibre, p: Proyecto, t: number) => {
  if (p.estilo !== 'atlas' || !map.getLayer('paises-etiquetas') || !rotulosPais.size || !geometrias.size || !p.camara.length) return;
  if (!map.getSource('mm-etiquetas-extra')) {
    extrasCache.delete(map);
    duplicados.delete(map);
    map.addSource('mm-etiquetas-extra', {type: 'geojson', data: {type: 'FeatureCollection', features: []}, promoteId: 'iso'});
    bordesPrevios.get(map)?.forEach((_, k, m) => k.startsWith('mm-etiquetas-extra|') && m.delete(k));
    const capas = map.getStyle().layers;
    for (const [id, orig, pleno] of [['mm-etiquetas-extra-v', 'paises-etiquetas-vecinos', 0], ['mm-etiquetas-extra', 'paises-etiquetas', 1]] as const) {
      const l = capas.find((x) => x.id === orig);
      if (!l || l.type !== 'symbol') continue;
      map.addLayer({...l, id, source: 'mm-etiquetas-extra', filter: ['all', ['==', ['get', 'pleno'], pleno], filtroSinOcultos(p.opciones)]} as LayerSpecification,
        'paises-etiquetas');
    }
  }
  const cont = map.getContainer();
  const [W, H] = [cont.clientWidth, cont.clientHeight];
  const historia = isosHistoria(p, t);
  const planos = planosDe(p.camara);
  const cortes = cortesDe(p.camara);
  const i = planoEn(cortes, t);
  const t0 = i === 0 ? 0 : planos[i][0].t;
  const t1 = i + 1 < planos.length ? planos[i + 1][0].t : Math.max(t0 + 0.1, p.duracion);
  const clave = JSON.stringify([i, planos[i], t0, t1, W, H, [...historia].sort(), cifrasDelPlano(p, t0, t1, W, H)]);
  let cache = extrasCache.get(map);
  if (cache?.clave !== clave) {
    cache = {clave, fc: {type: 'FeatureCollection', features: calcularExtras(map, p, [t0, (t0 + t1) / 2, t1 - 0.01], historia)}};
    extrasCache.set(map, cache);
    fijar(map, 'mm-etiquetas-extra', cache.fc);
    // El rótulo de siempre de esos países se apaga mientras dure el extra: si no, salían dos.
    const nuevos = new Set(cache.fc.features.map((f) => String(f.properties?.iso)));
    const previos = duplicados.get(map) ?? new Set<string>();
    for (const iso of previos) if (!nuevos.has(iso)) map.setFeatureState({source: 'ne-etiquetas', id: iso}, {duplicado: false});
    for (const iso of nuevos) map.setFeatureState({source: 'ne-etiquetas', id: iso}, {duplicado: true});
    duplicados.set(map, nuevos);
  }
};

const calcularExtras = (map: MapLibre, p: Proyecto, tiempos: number[], historia: Set<string>): GeoJSON.Feature[] => {
  const huellas = tiempos.map((tt) => conVista(map, p, tt, huella)).filter((h): h is PolyClip => Boolean(h));
  if (!huellas.length) return [];
  let comun: MultiPolygon = [huellas[0]];
  try {
    for (const h of huellas.slice(1)) comun = polygonClipping.intersection(comun, h);
  } catch {
    comun = [huellas[Math.floor(huellas.length / 2)]];
  }
  if (!comun.length) comun = [huellas[Math.floor(huellas.length / 2)]];
  const fija = historiaFijaDelPlano(map, p, tiempos[1]);
  return conVista(map, p, tiempos[Math.floor(tiempos.length / 2)], (medio) => extrasEnVista(map, p, tiempos, historia, comun, medio, fija)) ?? [];
};

const extrasEnVista = (map: MapLibre, p: Proyecto, tiempos: number[], historia: Set<string>, comun: MultiPolygon,
  medio: Vista3, fijaDelPlano: Set<string> | null): GeoJSON.Feature[] => {
  const {tr, W, H} = medio;
  const vmedia = vistaEn(p.camara, tiempos[1], W);
  const z = (vmedia?.zoom ?? 4) + desfaseZoom(H);
  const esc = escalaRotulos(map);
  const caja = (mp: MultiPolygon) => {
    let [o, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const pol of mp) for (const [x, y] of pol[0]) [o, s, e, n] = [Math.min(o, x), Math.min(s, y), Math.max(e, x), Math.max(n, y)];
    return [o, s, e, n];
  };
  const cv = caja(comun);
  const pantalla = (lon: number, lat: number) => tr.locationToScreenPoint(new LngLat(lon, lat));
  const out: GeoJSON.Feature[] = [];
  // Cajas (vista media) de los nombres de la historia ya colocados: los fijos en su punto y los extra aceptados. Un
  // rótulo extra no puede pisarlos (GUATEMALA cruzaba sobre BELICE).
  const ocupadas: [number, number, number, number][] = [];
  for (const iso of fijaDelPlano ?? []) {
    const r = rotulosPais.get(iso);
    if (r) ocupadas.push(cajaRotuloPais(r.en, r.q, iso, true, z, esc, (l) => tr.locationToScreenPoint(l)));
  }
  // Y las tarjetas de cifra del plano (IRÁN acababa debajo de «≈ 20 %»).
  ocupadas.push(...cifrasDelPlano(p, tiempos[0], tiempos[tiempos.length - 1], W, H));
  // Y los vecinos fijos del plano (vecinosDelPlano): se eligieron sin chocar con los nombres de la historia en su punto,
  // pero un extra va a otro sitio y podía caer encima de HONDURAS o EL SALVADOR.
  for (const iso of vecinosCache.get(map)?.isos ?? []) {
    const r = rotulosPais.get(iso);
    if (r) ocupadas.push(cajaRotuloPais(r.en, r.q, iso, false, z, esc, (l) => tr.locationToScreenPoint(l)));
  }
  const pisa = (c: [number, number, number, number]) => {
    const m = 8 * (H / 540);
    return ocupadas.some((b) => c[0] < b[2] + m && c[2] > b[0] - m && c[1] < b[3] + m && c[3] > b[1] - m);
  };
  // Primero los países grandes en pantalla: eligen sitio antes que los pequeños.
  // Los que el autor ocultó (opciones.ocultarRotulos: UKR en el reel de Ucrania, que lleva su propio texto) no se
  // colocan: su capa no los pintaría y su caja reservada quitaba sitio a los demás.
  const ocultos = new Set((p.opciones.ocultarRotulos ?? []).map((x) => String(x).trim()));
  const orden = [...rotulosPais].filter(([iso, {q}]) => historia.has(iso) && !ocultos.has(iso) &&
    !ocultos.has(String(q.nombre ?? '')) && !ocultos.has(String(q.nombre_en ?? ''))).sort(([a], [b]) => {
    const area = (iso: string) => {
      const g = geometrias.get(iso);
      if (!g) return 0;
      const c = caja(g);
      return (c[2] - c[0]) * (c[3] - c[1]);
    };
    return area(b) - area(a);
  });
  for (const [iso, {en, q}] of orden) {
    const geo = geometrias.get(iso);
    if (!geo) continue;
    const pleno = historia.has(iso);
    // Solo los de la historia: los vecinos se eligen fijos para todo el plano (vecinosDelPlano) y un segundo nombre
    // recolocado volvería a «bailar».
    if (!pleno) continue;
    // Como los vecinos: fuera bases, territorios diminutos y los que aún no entran a este zoom.
    if (!pleno && (Number(q.min_label ?? 5) >= 6 || Number(q.dependencia ?? 0) === 1 || Number(q.min_label ?? 5) > z + 0.25 ||
      Number(q.holgura ?? 200) < 10)) continue;
    const cg = caja(geo);
    if (cg[2] < cv[0] || cg[0] > cv[2] || cg[3] < cv[1] || cg[1] > cv[3]) continue;
    // Su nombre cabe en su punto, entero y en la franja nítida, todo el plano: ya lo pinta su capa.
    const tam = tamanoPaisPx(q, z, esc, pleno);
    const ancho = anchoRotulo(textoRotulo(q, iso, !pleno), tam, pleno ? 30 : 18);
    if (fijaDelPlano?.has(iso)) continue;
    let visible: MultiPolygon = [];
    try {
      visible = polygonClipping.intersection(geo, comun);
    } catch {
      continue;
    }
    // En pantalla (plano medio): el trozo mayor y su área frente al cuadro.
    let mayor: number[][] | null = null;
    let area = 0;
    let total = 0;
    for (const pol of visible) {
      const anillo = pol[0].map(([x, y]) => {
        const s = pantalla(x, y);
        return [s.x, s.y];
      });
      const a = areaAnillo(anillo);
      total += a;
      if (a > area) [mayor, area] = [anillo, a];
    }
    // Un país cuyo punto de rótulo está en el cuadro todo el plano (pero cuyo nombre ahí cruzaba a otro país, como
    // GUATEMALA sobre Honduras) busca sitio aunque se vea pequeño: si no, se quedaba sin nombre. Los que solo asoman
    // por un borde siguen necesitando el 8 % del cuadro (JAPÓN, en el reel vertical de Taiwán, solo asoma con
    // Kyushu en una esquina, ~1 % del cuadro: ahí no cabe un nombre legible y va sin él; lo dicen su color y la leyenda).
    const enCuadro = comun.some((pol) => enAnilloXY(en[0], en[1], pol[0]));
    if (!mayor || (!enCuadro && total < 0.08 * W * H)) continue;
    // Centro visual: el punto de una rejilla más alejado del borde del trozo, entre los que dejan el rótulo entero dentro
    // del cuadro (medido proyectando sus extremos: cerca de la cámara, la perspectiva lo agranda).
    const cands: [number, number, number][] = [];
    const [x0, x1] = [Math.max(0, Math.min(...mayor.map((v) => v[0]))), Math.min(W, Math.max(...mayor.map((v) => v[0])))];
    const [y0, y1] = [Math.max(0, Math.min(...mayor.map((v) => v[1]))), Math.min(H, Math.max(...mayor.map((v) => v[1])))];
    for (let gx = 1; gx < 24; gx++) {
      for (let gy = 1; gy < 24; gy++) {
        const x = x0 + ((x1 - x0) * gx) / 24;
        const y = y0 + ((y1 - y0) * gy) / 24;
        if (!enAnilloXY(x, y, mayor)) continue;
        let d = Infinity;
        for (let k = 0, j = mayor.length - 1; k < mayor.length; j = k++) d = Math.min(d, distSegmento(x, y, mayor[j], mayor[k]));
        // Y el nombre entero cabe a lo ancho dentro del país: si no, ETIOPÍA acababa escrita sobre Eritrea y Yibuti.
        // Solo para los vecinos: el nombre de un país de la historia debe salir aunque desborde un poco (en un reel
        // estrecho POLONIA y BIELORRUSIA se quedaban sin nombre todo el vídeo).
        // La holgura vertical (d frente al alto de la letra) se mira en cada tamaño, más abajo: a 50 % basta la mitad.
        if (d >= tam * 0.25 && (pleno || (enAnilloXY(x - ancho * 0.45, y, mayor) && enAnilloXY(x + ancho * 0.45, y, mayor)))) cands.push([x, y, d]);
      }
    }
    cands.sort((a, b) => b[2] - a[2]);
    const proyectar = (l: LngLat) => tr.locationToScreenPoint(l);
    // Entero dentro del cuadro y en la franja nítida en la vista media y también al principio y al final del plano: si
    // no, con la cámara en marcha ARABIA SAUDITA acababa cortada por el borde y GUATEMALA salía enorme y borrosa abajo.
    const margen = 12 * (H / 540);
    const cabe = (l: LngLat, zt: number, pr: (x: LngLat) => {x: number; y: number}, qq: Record<string, unknown>) => {
      const c = cajaRotuloPais([l.lng, l.lat], qq, iso, pleno, zt, esc, pr);
      return c[0] >= margen && c[2] <= W - margen && enFranjaNitida(c, W, H);
    };
    const cabeEn = (l: LngLat, tt: number, qq: Record<string, unknown>) => {
      const v = vistaEn(p.camara, tt, W);
      const zt = (v?.zoom ?? z) + desfaseZoom(H);
      return conVista(map, p, tt, (o) => cabe(l, zt, o.tr.locationToScreenPoint, qq)) ?? true;
    };
    const extremos = [tiempos[0], tiempos[tiempos.length - 1]];
    // El nombre entero dentro de su país (si no, GUATEMALA cruzaba sobre BELICE). Si no cabe a tamaño pleno se prueba
    // más pequeño (80 %, 65 %, 50 %).
    const deVista = (x: number, y: number) => tr.screenPointToLocation(new Point(x, y));
    const prueba = (qb: Record<string, unknown>, escala: number,
      dentro: (k: ReturnType<typeof cruceDelNombre>) => boolean) => {
      const qq = {...qb, escala};
      const tq = tamanoPaisPx(qq, z, esc, pleno);
      const mejor = cands.filter(([, , d]) => d >= tq * 0.6).find(([x, y]) => {
        const l = deVista(x, y);
        const c = cajaRotuloPais([l.lng, l.lat], qq, iso, pleno, z, esc, proyectar);
        return cabe(l, z, proyectar, qq) && !pisa(c) && dentro(cruceDelNombre(iso, [l.lng, l.lat], qq, z, esc, historia)) &&
          extremos.every((tt) => cabeEn(l, tt, qq));
      });
      return mejor ? {l: deVista(mejor[0], mejor[1]), qq} : null;
    };
    // Si ni al 50 % cabe entero dentro (GUATEMALA en el plano 7–15 s de Guatemala y Belice: el país estrecho en
    // diagonal y Belice y México alrededor), se tolera que roce el borde: hasta un 10 % del ancho fuera de su país,
    // pero nunca sobre otro país de la historia ni encima de otro nombre (pisa). En el cuadro y en la franja nítida al
    // principio, a la mitad y al final del plano, como siempre.
    const colocar = (qb: Record<string, unknown>, k0 = 1) => {
      // Entero dentro de su país: ninguna muestra del nombre fuera de él (ni en el mar).
      for (const escala of [1, 0.8, 0.65, 0.5]) {
        const r = prueba(qb, escala * k0, (k) => k.agua + k.ajeno === 0);
        if (r) return r;
      }
      for (const escala of [0.8, 0.65, 0.5]) {
        const r = prueba(qb, escala * k0, (k) => {
          // Tierra ajena: como mucho el 10 % (y de la historia una sola muestra, un roce). El mar se tolera más
          // (BELICE, estrecho, en el plano abierto del final solo cabe asomando al Caribe), pero no medio nombre en el agua.
          return k.ajeno <= 0.1 && k.deHistoria <= 1 / 15 && k.ajeno + k.agua <= 0.4;
        });
        if (r) return r;
      }
      return null;
    };
    // Y si el nombre largo no cabe de ninguna forma, la abreviatura del atlas (CORTOS_ES): EMIRATOS ÁRABES UNIDOS, en
    // su punto, cruzaba sobre Omán y Arabia Saudita en el plano final de Ormuz; «EAU» cabe dentro. Si ni así, ese plano
    // el país va sin nombre (lo dicen su color y la leyenda).
    const corto = p.opciones.idioma !== 'en' ? CORTOS_ES[iso] : undefined;
    // Con menos letras el tamaño por holgura crece (EAU salía más grande que IRÁN): la abreviatura no pasa de la letra
    // que llevaría el nombre largo.
    const qc = corto ? {...q, nombre: corto} : null;
    const elegido = colocar(q) ?? (qc ? colocar(qc, Math.min(1, tam / tamanoPaisPx(qc, z, esc, pleno))) : null);
    if (!elegido) continue;
    const {l, qq} = elegido;
    ocupadas.push(cajaRotuloPais([l.lng, l.lat], qq, iso, pleno, z, esc, proyectar));
    out.push({type: 'Feature', properties: {...qq, pleno: pleno ? 1 : 0}, geometry: {type: 'Point', coordinates: [l.lng, l.lat]}});
  }
  return out;
};

// ── Foco, tramas y tráfico ──────────────────────────────────────────────────────────

/** Máscara del foco: el mundo menos los países de la historia (se calcula una vez por combinación). */
const mascaras = new Map<string, MultiPolygon | null>();
const mascaraFoco = (isos: string[]) => {
  const clave = [...isos].sort().join(',');
  if (mascaras.has(clave)) return mascaras.get(clave)!;
  const geos = isos.map((i) => geometrias.get(i)).filter(Boolean) as MultiPolygon[];
  if (!geos.length) return null; // las geometrías aún no han llegado: se reintenta en el siguiente fotograma
  const mundo: PolyClip = [[[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]]];
  let r: MultiPolygon | null = null;
  try {
    r = polygonClipping.difference(mundo, ...geos);
  } catch {
    r = null;
  }
  mascaras.set(clave, r);
  return r;
};

/** Rayado diagonal a 45° (zonas en disputa, guerrilla): una o dos tintas sobre transparente. */
const idTrama = (c1: string, c2?: string) => `trama|${c1}|${c2 ?? ''}`;
const dibujarTrama = (c1: string, c2?: string) => lienzo(32, 32, (c) => {
  c.lineWidth = 5;
  c.lineCap = 'square';
  const raya = (o: number, color: string) => {
    c.strokeStyle = color;
    for (const d of [-32, 0, 32]) {
      c.beginPath();
      c.moveTo(o + d, 32);
      c.lineTo(o + d + 32, 0);
      c.stroke();
    }
  };
  raya(0, c1);
  if (c2) raya(16, c2);
});

/** Modelos de mercante para el tráfico mixto, repartidos de forma fija (siempre los mismos en cada fotograma). */
const MERCANTES = ['portacontenedores', 'petrolero', 'granelero', 'portacontenedores', 'petrolero'];
const azar = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// ── Solo los rótulos de la historia ────────────────────────────────────────────────
// Un mapa limpio, como en los documentales: el nombre de los países que intervienen y nada más. Las ciudades y
// mares del mapa base se ocultan; los lugares que importan los nombra la pieza (pins, textos, zonas).
const filtroOriginal = new WeakMap<object, {orig: unknown; clave: string}>();
const rotulosDeLaHistoria = (map: MapLibre, p: Proyecto, t: number) => {
  const activo = p.opciones.soloHistoria !== false;
  // Hiperreal (foto real) rotula como el atlas: historia y vecinos, con su misma letra.
  // En el atlas se rotulan también los vecinos (IRAQ, SYRIA, SAUDI ARABIA alrededor de la historia: f_0158, f_0160):
  // el filtro por países de la historia solo vale para los demás estilos.
  const vecinos = (p.estilo === 'atlas' || p.estilo === 'hiperreal');
  // El nombre entra cuando el país entra en la historia (su 'desde'), no desde el primer fotograma.
  const isos = [...new Set(p.elementos
    .filter((e) => !e.oculto && (e.tipo === 'pais' || e.tipo === 'territorio') && t >= e.desde && (e.hasta == null || t < e.hasta))
    .map((e) => (e as {iso: string}).iso))].filter((i) => !p.opciones.ocultarRotulos?.includes(i)).sort();
  const capa = map.getLayer('paises-etiquetas');
  if (capa) {
    let reg = filtroOriginal.get(capa);
    if (!reg) {
      // Clave inicial imposible: así el filtro se aplica también cuando aún no hay ningún país en la historia.
      reg = {orig: map.getFilter('paises-etiquetas'), clave: '\u0000'};
      filtroOriginal.set(capa, reg);
    }
    if (vecinos) {
      // Atlas: la capa principal lleva solo los países de la historia (siempre visibles, tamaño pleno); los demás van en
      // 'paises-etiquetas-vecinos' (entran por zoom y compiten por el sitio). Con una capa temática filtrada por países
      // los vecinos se siguen rotulando: un plano de la India sin PAKISTÁN, CHINA ni NEPAL no sitúa al espectador.
      const clave = isos.join(',');
      if (reg.clave !== clave) {
        reg.clave = clave;
        map.setFilter('paises-etiquetas', ['in', ['get', 'iso'], ['literal', isos]] as FilterSpecification);
        const capaV = map.getLayer('paises-etiquetas-vecinos');
        if (capaV) {
          let regV = filtroOriginal.get(capaV);
          if (!regV) filtroOriginal.set(capaV, (regV = {orig: map.getFilter('paises-etiquetas-vecinos'), clave: ''}));
          map.setFilter('paises-etiquetas-vecinos', ['all', regV.orig ?? true, ['!', ['in', ['get', 'iso'], ['literal', isos]]]] as unknown as FilterSpecification);
        }
      }
    } else {
      const clave = activo ? isos.join(',') : '*';
      if (reg.clave !== clave) {
        reg.clave = clave;
        map.setFilter('paises-etiquetas', (clave !== '*'
          ? ['all', reg.orig ?? true, ['in', ['get', 'iso'], ['literal', isos]]]
          : reg.orig) as FilterSpecification);
      }
    }
  }
  // getLayersOrder y no getStyle(): getStyle serializa el estilo entero (capas, fuentes, expresiones) en cada fotograma.
  for (const id of map.getLayersOrder()) {
    const l = {id};
    // Lugares de OSM (src/ciudad2d.ts capasLugaresOsm): con «solo la historia», fuera, como las ciudades que no son capital.
    if (l.id.startsWith(CAPA_LUGARES_OSM)) {
      const vis = activo ? 'none' : 'visible';
      if (map.getLayoutProperty(l.id, 'visibility') !== vis) map.setLayoutProperty(l.id, 'visibility', vis);
      continue;
    }
    if (l.id === 'mares') {
      // Hiperreal (dar lugar y escala) nombra siempre los mares: golfo Pérsico, golfo de Omán…
      const vis = activo && p.estilo !== 'hiperreal' ? 'none' : 'visible';
      if (map.getLayoutProperty(l.id, 'visibility') !== vis) map.setLayoutProperty(l.id, 'visibility', vis);
      continue;
    }
    if (!l.id.startsWith('ciudades-')) continue;
    // Como en CaspianReport: aunque el mapa se centre en la historia, las capitales siguen ahí (punto amarillo y
    // nombre en cursiva) para situar al espectador. Las demás ciudades solo si el mapa no se limita a la historia.
    const capaCiudad = map.getLayer(l.id)!;
    let reg = filtroOriginal.get(capaCiudad);
    if (!reg) {
      reg = {orig: map.getFilter(l.id), clave: '\u0000'};
      filtroOriginal.set(capaCiudad, reg);
    }
    const clave = activo ? 'capitales' : '*';
    if (reg.clave !== clave) {
      reg.clave = clave;
      // A escala urbana, también la ciudad del sitio aunque no sea capital (Medellín a z12 no salía, 09-11).
      map.setFilter(l.id, (activo ? ['all', reg.orig ?? true, ['any', ['==', ['get', 'capital'], 1], ['>=', ['zoom'], ZOOM_URBANO]]]
        : reg.orig) as FilterSpecification);
    }
  }
};



// ── Lugares de OSM tapados (src/ciudad2d.ts capasLugaresOsm) ───────────────────────────────────────────────────────────
// Los textos, pins y placas de la pieza ignoran la colocación de MapLibre (no apartan nada): como con las ciudades del
// mapa base, aquí se mide en pantalla qué nombre de pueblo cae bajo un texto o un pin de la pieza, un panel del overlay,
// una placa de misión o una reserva de texto del reel (obstaculosTexto), o repite el nombre de una cartela, y se apaga
// con fundido (feature-state 'tapada' de la fuente de la ciudad, capa 'place').
const lugaresPrevios = new WeakMap<MapLibre, Map<string, number>>();
/** Caja en pantalla (px CSS) del nombre de un lugar de OSM: centrado sobre el punto, como en capasLugaresOsm ('bottom'). */
export const cajaLugarOsm = (x: number, y: number, nombre: string, clase: string, z: number, esc: number): [number, number, number, number] => {
  const tam = tamanoLugar((clase === 'city' || clase === 'town' ? clase : 'village'), z) * esc;
  const w = nombre.length * tam * 0.56 + 6;
  return [x - w / 2, y - tam * 1.35 - 4, x + w / 2, y + 3];
};
const lugaresTapados = (map: MapLibre, p: Proyecto, textos: GeoJSON.Feature[], pins: GeoJSON.Feature[], t: number, soloNuevos = false) => {
  const capas = [CAPA_LUGARES_OSM, `${CAPA_LUGARES_OSM}-aldea`].filter((id) => map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none');
  if (!capas.length || !map.getSource(FUENTE_CIUDAD)) return;
  const z = map.getZoom();
  if (z < 6.5) return;
  const cont = map.getContainer();
  const [cw, ch] = [cont.clientWidth, cont.clientHeight];
  const esc = escalaPuntos(p.ancho, p.alto);
  const obst: [number, number, number, number][] = [...todasCajas.cajas.filter((_, i) => (todasCajas.opacidades[i] ?? 1) >= 0.05)];
  for (const {caja, t: tp} of panelesOverlay.values()) if (Math.abs(tp - t) < 0.5) obst.push(caja);
  for (const f of placasMision.values()) obst.push([f[0] * cw, f[1] * ch, f[2] * cw, f[3] * ch]);
  if (Math.abs(ultimoOverlay.t - t) < 0.5) for (const c of obstaculosTexto()) obst.push([c[0] * cw, c[1] * ch, c[2] * cw, c[3] * ch]);
  const nombresPin = new Set([...pins, ...textos].map((f) => normalizarNombre(String((f.properties as {texto?: string}).texto ?? ''))).filter(Boolean));
  const conTexto = pins.filter((f) => (f.properties as {texto?: string; op?: number}).texto && ((f.properties as {op?: number}).op ?? 1) >= 0.05);
  const puntosPin = conTexto.map((f) => map.project((f.geometry as GeoJSON.Point).coordinates as [number, number]));
  // La cartela de un pin (papel o halo) es mayor que la caja que usan las ciudades (15 px de letra): «NUEVA YORK» mide ~160 × 40 px
  // y su borde de arriba queda ~65 px sobre el punto; «Union City» asomaba bajo ella (barrido 16-11, Nueva York z10).
  conTexto.forEach((f, i) => {
    const w = String((f.properties as {texto?: string}).texto).length * 13 + 40, s = puntosPin[i], k = ch / 540;
    obst.push([s.x - w / 2, s.y - 72 * k, s.x + w / 2, s.y + 10 * k]);
  });
  let prev = lugaresPrevios.get(map);
  if (!prev) lugaresPrevios.set(map, (prev = new Map()));
  const W = cw, H = ch;
  const vistos = new Set<string>();
  // De la FUENTE y no de lo colocado (queryRenderedFeatures): aplicarElementos corre con la cámara ya puesta pero antes de
  // que MapLibre recoloque los rótulos y cargue las teselas del zoom nuevo; lo colocado era el del fotograma anterior (a z6 en
  // el barrido: ningún pueblo) y «Union City» seguía bajo la cartela NUEVA YORK a z10. Las teselas que lleguen después se
  // miran al llegar (escuchaLugares): un lugar recién cargado entra ya apagado si cae bajo la pieza.
  for (const f of map.querySourceFeatures(FUENTE_CIUDAD, {sourceLayer: 'place'})) {
    if (f.id == null || f.geometry.type !== 'Point') continue;
    const q = f.properties ?? {};
    if (!['city', 'town', 'village'].includes(String(q.class)) || Number(q.rank ?? 99) <= 10) continue;
    const k = String(f.id);
    if (vistos.has(k)) continue;
    vistos.add(k);
    if (soloNuevos && prev.has(k)) continue;
    const nombre = String(q['name:latin'] || q.name_en || q.name || '');
    const s = map.project(f.geometry.coordinates as [number, number]);
    if (s.x < -100 || s.y < -40 || s.x > W + 100 || s.y > H + 40) continue;
    const c = cajaLugarOsm(s.x, s.y, nombre, String(q.class ?? ''), z, esc);
    const tapa = obst.some((b) => c[0] < b[2] + 6 && c[2] > b[0] - 6 && c[1] < b[3] + 6 && c[3] > b[1] - 6) ||
      nombresPin.has(normalizarNombre(nombre)) || puntosPin.some((m) => Math.hypot(m.x - s.x, m.y - s.y) < 34 * (ch / 540));
    const objetivo = tapa ? 1 : 0;
    if (!prev.has(k) && objetivo === 0) continue;
    // Recién llegado: entra ya en su estado (aparecer y apagarse en el mismo fotograma sería un parpadeo).
    const v = !prev.has(k) ? objetivo : Math.round(fundir(map, prev, k, objetivo) * 50) / 50;
    if (prev.get(k) !== v) {
      map.setFeatureState({source: FUENTE_CIUDAD, sourceLayer: 'place', id: f.id}, {tapada: v});
      prev.set(k, v);
    }
  }
  if (!soloNuevos) escuchaLugares(map, [p, textos, pins, t]);
};
/** Últimos argumentos de lugaresTapados por mapa, para mirar las teselas de lugares que lleguen después (sourcedata). */
const lugaresArgs = new WeakMap<MapLibre, [Proyecto, GeoJSON.Feature[], GeoJSON.Feature[], number]>();
const escuchaLugares = (map: MapLibre, args: [Proyecto, GeoJSON.Feature[], GeoJSON.Feature[], number]) => {
  const nuevo = !lugaresArgs.has(map);
  lugaresArgs.set(map, args);
  if (!nuevo) return;
  map.on('sourcedata', (ev) => {
    if (ev.sourceId !== FUENTE_CIUDAD || !(ev as {tile?: unknown}).tile) return;
    const a = lugaresArgs.get(map);
    if (a) lugaresTapados(map, a[0], a[1], a[2], a[3], true);
  });
};

// ── Ciudades tapadas por rótulos de la pieza ──────────────────────────────────────────
// Una ciudad del mapa base se apaga solo si su punto o su nombre caen de verdad bajo un texto o la etiqueta de un pin
// de la pieza (EL NIÑO… sobre «Ciudad de Panamá»). Se mide aquí, en pantalla: la caja de colisión de MapLibre para
// rótulos tumbados con la cámara inclinada es mucho mayor que las letras y apagaba ciudades que no tocaba (Roma bajo
// «MAR TIRRENO»).
let ciudadesBase: {id: number; en: [number, number]; nombre: string; capital: boolean; rank: number}[] | null = null;
let cargandoCiudades: Promise<void> | null = null;
function cargarCiudadesBase() {
  cargandoCiudades ??= fetch(new URL('data/ciudades.geojson', document.baseURI).href).then((r) => r.json()).then((d: GeoJSON.FeatureCollection) => {
    // generateId en la fuente: el id es la posición en el archivo. Solo las que algún estilo rotula (rango ≤ 5; el atlas,
    // ≤ 3: las demás se saltan en ciudadesTapadas).
    ciudadesBase = d.features.map((f, id) => ({id, en: (f.geometry as GeoJSON.Point).coordinates as [number, number],
      nombre: String(f.properties?.nombre ?? ''), capital: f.properties?.capital === 1, rank: Number(f.properties?.rank ?? 9)}))
      .filter((c) => c.rank <= 8); // 6–8: las medianas que salen a escala urbana (capa 'ciudades-texto-u')
  }).catch(() => undefined);
  return cargandoCiudades;
}
const tapadasPrevias = new WeakMap<MapLibre, Map<string, number>>();
const ciudadesPlanoCache = new WeakMap<MapLibre, {clave: string; ids: Set<number>}>();
/** Registro: nombres de país apagados por un texto de la pieza (regla 16; scripts/prueba-rotulos-estilos.mjs lo lee). */
export const rotulosApagados = new Map<string, {nombre: string; por: string}>();
/** Registro del render: qué ciudad tapó qué rótulo y cuándo (va al informe de calidad: revisar_video lo enseña). */
export const registroTapadas = new Map<string, {ciudad: string; rotulo: string; desde: number; hasta: number}>();
/** Cajas de los rótulos de la pieza en el último cuadro (px CSS del mapa), para saber si un panel del overlay los tapa. */
export const ultimasCajas: {cajas: [number, number, number, number][]; nombres: string[]; ancho: number} = {cajas: [], nombres: [], ancho: 1};
/** Paneles del overlay (leyenda, título, créditos) en px CSS del mapa y el segundo en que se pintaron (overlay.ts). */
export const panelesOverlay = new Map<string, {caja: [number, number, number, number]; t: number; frac?: [number, number, number, number]}>();
/** Todas las cajas del último cuadro, también en su fundido (para apagar a tiempo los rótulos de país que pisan). */
const todasCajas: {cajas: [number, number, number, number][]; nombres: string[]; opacidades: number[]} = {cajas: [], nombres: [], opacidades: []};
/** Registro del render: rótulos de la pieza que quedaron bajo un panel (leyenda, título). */
export const registroBajoPanel = new Map<string, {rotulo: string; panel: string; desde: number; hasta: number}>();
export const anotarBajoPanel = (rotulo: string, panel: string, t: number) => {
  const clave = `${rotulo}|${panel}`;
  const r = registroBajoPanel.get(clave);
  if (r) r.hasta = Math.max(r.hasta, +t.toFixed(2));
  else registroBajoPanel.set(clave, {rotulo, panel, desde: +t.toFixed(2), hasta: +t.toFixed(2)});
};
/** Nombre para comparar: sin tildes, sin mayúsculas y sin signos (MARSELLA = «Marsella», BOGOTÁ = «Bogota»). */
const normalizarNombre = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const ciudadesTapadas = (map: MapLibre, p: Proyecto, textos: GeoJSON.Feature[], pins: GeoJSON.Feature[], t: number) => {
  if (!map.getSource('ne-ciudades')) return;
  const atlas = (p.estilo === 'atlas' || p.estilo === 'hiperreal');
  // Atlas: los textos van tumbados (escorzo de la cámara). Los demás estilos los ponen de pie (viewport): alto entero.
  const inclinacion = atlas ? Math.cos((map.getPitch() * Math.PI) / 180) : 1;
  const cajas: [number, number, number, number][] = [];
  const nombres: string[] = [];
  const opacidades: number[] = [];
  for (const f of textos) {
    const q = f.properties as {texto?: string; tamano?: number; op?: number; chip?: number; espaciado?: number; subir?: [number, number];
      tamPx?: number; maxAncho?: number};
    if (!q.texto || (q.op ?? 1) < 0.05) continue;
    const c = map.project((f.geometry as GeoJSON.Point).coordinates as [number, number]);
    const tam = q.tamPx ?? Math.max(16, q.tamano ?? 16);
    const em = 0.62 + (q.espaciado ?? 0);
    // Fuera del atlas, las líneas como las parte MapLibre (por palabras a text-max-width, 14 em): «PERSIA, LA MAYOR
    // POTENCIA» va en dos líneas y la caja de una sola era el doble de ancha y la mitad de alta.
    const lineas = atlas || q.chip === 1 ? q.texto.split('\n') : q.texto.split('\n').flatMap((l) => {
      const out: string[] = [];
      for (const pal of l.split(/\s+/).filter(Boolean)) {
        const u = out.length - 1;
        if (u >= 0 && (out[u].length + 1 + pal.length) * em <= (q.maxAncho ?? 14)) out[u] += ` ${pal}`;
        else out.push(pal);
      }
      return out.length ? out : [''];
    });
    const w = Math.max(...lineas.map((l) => l.length)) * tam * em + 8;
    if (q.chip === 1) {
      const dy = (q.subir?.[1] ?? 0) * 15;
      cajas.push([c.x - w / 2, c.y + dy - lineas.length * 20 - 12, c.x + w / 2, c.y + dy]);
      nombres.push(q.texto.replace(/\n/g, ' '));
      opacidades.push(q.op ?? 1);
    } else {
      const h = lineas.length * tam * 1.25 * inclinacion + 6;
      cajas.push([c.x - w / 2, c.y - h / 2, c.x + w / 2, c.y + h / 2]);
      nombres.push(q.texto.replace(/\n/g, ' '));
      opacidades.push(q.op ?? 1);
    }
  }
  for (const f of pins) {
    const q = f.properties as {texto?: string; op?: number};
    if (!q.texto || (q.op ?? 1) < 0.05) continue;
    const c = map.project((f.geometry as GeoJSON.Point).coordinates as [number, number]);
    const w = q.texto.length * 15 * 0.6 + 16;
    cajas.push([c.x - w / 2, c.y - 40, c.x + w / 2, c.y + 6]);
    nombres.push(q.texto);
    opacidades.push(q.op ?? 1);
  }
  const nuevas = new Set<number>();
  const {width: W, height: H} = map.getCanvas().getBoundingClientRect();
  const puntosPin = pins.filter((f) => (f.properties as {texto?: string; op?: number}).texto && ((f.properties as {op?: number}).op ?? 1) >= 0.05)
    .map((f) => { const c = map.project((f.geometry as GeoJSON.Point).coordinates as [number, number]); return [c.x, c.y] as const; });
  // Y si una cartela lleva el mismo nombre (MARSELLA y «Marsella» a 1 km, z14), aunque los puntos no coincidan.
  const nombresPin = new Set([...pins, ...textos].map((f) => normalizarNombre(String((f.properties as {texto?: string}).texto ?? ''))).filter(Boolean));
  // Para los paneles del overlay, solo los rótulos ya visibles (no en su fundido).
  const vis = cajas.map((_, i) => i).filter((i) => opacidades[i] >= 0.6);
  Object.assign(ultimasCajas, {cajas: vis.map((i) => cajas[i]), nombres: vis.map((i) => nombres[i]), ancho: W || 1});
  Object.assign(todasCajas, {cajas, nombres, opacidades});
  // Rótulos de la pieza que se salen del cuadro (más de un 10 % fuera): cortados no se leen (MAR MEDITERRÁNEO en un reel).
  cajas.forEach((b, i) => {
    const area = (b[2] - b[0]) * (b[3] - b[1]);
    const dentro = Math.max(0, Math.min(b[2], W) - Math.max(b[0], 0)) * Math.max(0, Math.min(b[3], H) - Math.max(b[1], 0));
    if (area > 0 && dentro > 0 && dentro < 0.9 * area && opacidades[i] >= 0.6) anotarBajoPanel(nombres[i], 'el borde del cuadro', t);
  });
  if (!ciudadesBase) {
    void cargarCiudadesBase();
    return;
  }
  // Foco (atlas con cámara): de las ciudades del mapa base solo las capitales de los países de la historia, y solo en
  // los planos en que caben enteras de principio a fin. Antes salían capitales de todos los vecinos y, al moverse la
  // cámara, aparecían puntos de la nada (al entrar por el borde o al crecer el zoom) que no contaban nada.
  const foco = p.estilo === 'atlas' && p.camara.length > 0 && p.opciones.soloHistoria !== false;
  const delPlano = foco ? ciudadesDelPlano(map, p, t) : null;
  // Misión espacial (src/mision-starship.ts) en un plano amplio: sin las ciudades del mapa base (puntos y nombres
  // ensuciaban la traza de Starbase al Índico); quedan la traza y sus hitos.
  const mision = map.getZoom() < 5 && p.elementos.some((e) => e.tipo === 'ataque' && e.modo === 'lanzamiento' && e.hitos !== false &&
    !e.oculto && t >= e.desde && (e.hasta == null || t <= e.hasta));
  const zMapa = map.getZoom();
  // Proyecto con personajes: las tarjetas cuentan quién y dónde; del mapa base solo quedan las ciudades de sus anclas y de
  // las chinchetas (Londres, Moscú, Washington), no decenas de capitales que nadie ha pedido.
  const anclasHistoria = p.elementos.some((e) => e.tipo === 'personaje' && !e.oculto)
    ? p.elementos.flatMap((e) => ((e.tipo === 'personaje' || e.tipo === 'pin') && !e.oculto && e.en ? [e.en] : []))
    : null;
  // Ciudades que se pintan en este cuadro, con su caja: luego ninguna pisa a otra (punto y nombre).
  const pintadas: {id: number; rank: number; capital: boolean; caja: [number, number, number, number]}[] = [];
  if (ciudadesBase.length) {
    // A escala urbana el atlas también nombra las ciudades medianas (capa 'ciudades-texto-u', rango ≤ 7).
    const rangoMax = atlas ? (zMapa >= ZOOM_URBANO ? 7 : 3) : zMapa >= ZOOM_URBANO ? 8 : 5;
    for (const ci of ciudadesBase) {
      if (ci.rank > rangoMax) continue;
      if (mision || (delPlano && !delPlano.has(ci.id)) ||
        (anclasHistoria && !anclasHistoria.some(([x, y]) => Math.abs(x - ci.en[0]) < 0.6 && Math.abs(y - ci.en[1]) < 0.6))) {
        nuevas.add(ci.id);
        continue;
      }
      const s = map.project(ci.en);
      if (s.x < 0 || s.y < 0 || s.x > W || s.y > H) continue; // fuera de cuadro no se apaga nada que importe
      // Un pin con cartela en el mismo sitio YA nombra la ciudad (barrido global 11-11: «Nuuk» del mapa base pegado a la
      // cartela «NUUK»; «Cuzco» junto a «CUSCO»): la del mapa base se apaga, nunca dos nombres para un punto.
      if (puntosPin.some((q) => Math.hypot(q[0] - s.x, q[1] - s.y) < 34 * (H / 540)) || nombresPin.has(normalizarNombre(ci.nombre))) {
        nuevas.add(ci.id);
        continue;
      }
      // Punto y nombre. Atlas: el nombre cuelga abajo a la izquierda del punto (estilos.ts, anclasCiudad). Los demás
      // estilos: a la derecha, a media altura, desfasado 0,6 em, de 11 px a z3 a 16 px a z8 («Roma» bajo «EL ASCENSO
      // OTOMANO» en el hipsométrico no se apagaba con la caja del atlas).
      const tam = atlas ? 13 : 11 + (5 * (Math.min(8, Math.max(3, zMapa)) - 3)) / 5;
      const caja: [number, number, number, number] = atlas
        ? [s.x - ci.nombre.length * tam * 0.55 - 6, s.y - 6, s.x + 6, s.y + tam * 1.6]
        : [s.x - 6, s.y - tam * 0.75, s.x + tam * 0.6 + ci.nombre.length * tam * 0.58 + 4, s.y + tam * 0.75];
      // Fuera del atlas el nombre tiene anclas variables: si a la derecha no cabe, MapLibre lo pone a la izquierda (Madrid
      // al borde derecho de un 9:16 se apagaba entero, 09-11).
      if (!atlas && caja[2] > W) {
        const ancho = caja[2] - caja[0] - 12;
        caja[0] = s.x - 6 - ancho;
        caja[2] = s.x + 6;
      }
      // Nombre cortado por el borde del cuadro («Jartu…» al filo): no se pinta.
      if (caja[0] < 0 || caja[2] > W || caja[3] > H) {
        nuevas.add(ci.id);
        continue;
      }
      const k = cajas.findIndex((b) => caja[0] < b[2] && caja[2] > b[0] && caja[1] < b[3] && caja[3] > b[1]);
      if (k < 0) {
        // Bajo la leyenda o el título tampoco se pinta: medio nombre asomando («Bangkok» bajo la leyenda) se ve sucio.
        for (const {caja: b, t: tp} of panelesOverlay.values()) {
          if (Math.abs(tp - t) < 0.5 && caja[0] < b[2] && caja[2] > b[0] && caja[1] < b[3] && caja[3] > b[1]) nuevas.add(ci.id);
        }
        if (!nuevas.has(ci.id)) pintadas.push({id: ci.id, rank: ci.rank, capital: ci.capital, caja});
        continue;
      }
      nuevas.add(ci.id);
      // Al informe, solo con el rótulo ya visible (no en su fundido de entrada o salida, p. ej. justo en un corte).
      if (opacidades[k] < 0.6) continue;
      const clave = `${ci.nombre}|${nombres[k]}`;
      const r = registroTapadas.get(clave);
      if (r) r.hasta = Math.max(r.hasta, t);
      else registroTapadas.set(clave, {ciudad: ci.nombre, rotulo: nombres[k], desde: +t.toFixed(2), hasta: +t.toFixed(2)});
    }
  }
  // Ninguna ciudad pisa a otra (Beirut, Damasco y Amán amontonados; Kabul sobre Islamabad): ganan las capitales y, entre
  // ellas, la de más rango; el orden es fijo, así que de un cuadro al siguiente gana siempre la misma.
  pintadas.sort((a, b) => Number(b.capital) - Number(a.capital) || a.rank - b.rank || a.id - b.id);
  const puestas: [number, number, number, number][] = [];
  for (const c of pintadas) {
    const [x0, y0, x1, y1] = c.caja;
    if (puestas.some((b) => x0 < b[2] + 4 && x1 > b[0] - 4 && y0 < b[3] + 4 && y1 > b[1] - 4)) nuevas.add(c.id);
    else puestas.push(c.caja);
  }
  // 'tapada' va de 0 (se ve) a 1 (apagada) con fundido: una ciudad que queda bajo un texto se apaga suave, no de golpe.
  let prev = tapadasPrevias.get(map);
  if (!prev) tapadasPrevias.set(map, (prev = new Map()));
  for (const ci of ciudadesBase) {
    const k = String(ci.id);
    const objetivo = nuevas.has(ci.id) ? 1 : 0;
    if (!prev.has(k)) {
      if (objetivo === 0) continue; // nunca tocada y visible: el estado por defecto ya es 0
      prev.set(k, 0);
    }
    const v = Math.round(fundir(map, prev, k, objetivo) * 50) / 50;
    if (prev.get(k) !== v) {
      map.setFeatureState({source: 'ne-ciudades', id: ci.id}, {tapada: v});
      prev.set(k, v);
    }
  }
};

/** Capitales de la historia que caben enteras (punto y nombre) al principio, a la mitad y al final del plano. */
const ciudadesDelPlano = (map: MapLibre, p: Proyecto, t: number): Set<number> => {
  const cont = map.getContainer();
  const [W, H] = [cont.clientWidth, cont.clientHeight];
  const planos = planosDe(p.camara);
  const i = planoEn(cortesDe(p.camara), t);
  const t0 = i === 0 ? 0 : planos[i][0].t;
  const t1 = i + 1 < planos.length ? planos[i + 1][0].t : Math.max(t0 + 0.1, p.duracion);
  const historia = isosHistoria(p, t);
  // Los pines y los objetivos (doble anillo) de la pieza que salen en el plano: la capital no se pinta si su nombre cae
  // sobre uno («Taipéi» cruzaba el objetivo del estrecho en el último plano del reel de Taiwán).
  const marcas = p.elementos.filter((e): e is ElemPin | ElemZona => !e.oculto && e.desde < t1 && (e.hasta == null || e.hasta > t0) &&
    (e.tipo === 'pin' || (e.tipo === 'zona' && e.estilo === 'objetivo')));
  const clave = JSON.stringify([i, planos[i], t0, t1, W, H, [...historia].sort(), geometrias.size, extrasCache.get(map)?.clave,
    marcas.map((e) => [e.en, e.tipo === 'zona' ? e.radioKm : 0])]);
  const c = ciudadesPlanoCache.get(map);
  if (c?.clave === clave) return c.ids;
  const geos = [...historia].map((iso) => geometrias.get(iso)).filter((g): g is MultiPolygon => Boolean(g));
  const dentroDe = (lon: number, lat: number) => geos.some((g) => g.some((pol) => enAnilloXY(lon, lat, pol[0]) &&
    !pol.slice(1).some((h) => enAnilloXY(lon, lat, h))));
  // Sin ningún país en la historia: todas las capitales del cuadro, igual de fijas por plano. Con países de una época
  // (sin geometría de hoy), ninguna: Viena, Praga o Minsk salían por toda Europa en un mapa de 1991 sin contar nada (los
  // lugares que importan los nombra la pieza con sus pines).
  const hayPaises = p.elementos.some((e) => !e.oculto && (e.tipo === 'pais' || e.tipo === 'territorio'));
  // A escala urbana (plano a z ≥ ZOOM_URBANO) la ciudad que se ve se nombra SIEMPRE, sea o no de un país de la historia y
  // sea o no capital (rango ≤ 7): Bogotá desaparecía en el despegue de Starship desde Bogotá a z12 porque la misión no
  // lleva países y ni la ciudad ni su capital entraban como candidatas (09-11). Sigue teniendo que caber todo el plano.
  const zPlano = vistaEn(p.camara, (t0 + t1) / 2, W)?.zoom ?? 0;
  const urbana = zPlano >= ZOOM_URBANO;
  const cands = (ciudadesBase ?? []).filter((ci) => (urbana && ci.rank <= (p.estilo === 'atlas' ? 7 : 8)) ||
    (ci.capital && (geos.length ? dentroDe(ci.en[0], ci.en[1]) : !hayPaises)));
  const ids = new Set<number>();
  const tiempos = [t0 + 0.05, (t0 + t1) / 2, t1 - 0.05];
  // Los nombres de la historia de este plano (en su punto si es fijo, si no en su rótulo extra): la capital no se pinta
  // si choca con ellos («Ciudad de Guatemala» encima de GUATEMALA, Belmopán sobre BELICE).
  vecinosDelPlano(map, p, t);
  const fija = historiaFijaDelPlano(map, p, t) ?? new Set<string>();
  const extras = extrasCache.get(map)?.fc.features ?? [];
  const nombres: [string, LonLat, Record<string, unknown>][] = [];
  for (const iso of historia) {
    const ex = extras.find((f) => String(f.properties?.iso) === iso);
    const r = rotulosPais.get(iso);
    if (ex) nombres.push([iso, (ex.geometry as GeoJSON.Point).coordinates as LonLat, ex.properties ?? {}]);
    else if (r && fija.has(iso)) nombres.push([iso, r.en, r.q]);
  }
  const esc = escalaRotulos(map);
  const caben = tiempos.map((tt) => conVista(map, p, tt, ({tr}) => {
    const z = (vistaEn(p.camara, tt, W)?.zoom ?? 4) + desfaseZoom(H);
    const proyectar = (l: LngLat) => tr.locationToScreenPoint(l);
    const r = 16 * (H / 540);
    const paises = [...nombres.map(([iso, en, q]) => cajaRotuloPais(en, q, iso, true, z, esc, proyectar)),
      ...marcas.map((e) => {
        const [lon, lat] = e.en;
        const km = e.tipo === 'zona' ? e.radioKm : 0;
        const pts = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => tr.locationToScreenPoint(new LngLat(
          lon + (dx * km) / (111 * Math.cos((lat * Math.PI) / 180)), lat + (dy * km) / 111)));
        return [Math.min(...pts.map((q) => q.x)) - r, Math.min(...pts.map((q) => q.y)) - r,
          Math.max(...pts.map((q) => q.x)) + r, Math.max(...pts.map((q) => q.y)) + r] as [number, number, number, number];
      })];
    // Tamaño del nombre de la ciudad como en estilos.ts (13 px a z4, 40 a z8, exponencial 1,33).
    const tam = Math.min(40, Math.max(13, 13 * 1.33 ** (z - 4)));
    return cands.map((ci) => {
      const q = tr.locationToScreenPoint(new LngLat(ci.en[0], ci.en[1]));
      const c: [number, number, number, number] = [q.x - ci.nombre.length * tam * 0.55 - 6, q.y - 8, q.x + 8, q.y + tam * 1.6];
      return c[0] >= 0 && c[2] <= W && enFranjaNitida(c, W, H) &&
        !paises.some((b) => c[0] < b[2] + 4 && c[2] > b[0] - 4 && c[1] < b[3] + 4 && c[3] > b[1] - 4);
    });
  }));
  cands.forEach((ci, k) => {
    if (caben.every((m) => m?.[k] ?? false)) ids.add(ci.id);
  });
  ciudadesPlanoCache.set(map, {clave, ids});
  return ids;
};

/** Fichas de columna que se pisan en pantalla: la de más al norte (más lejos con la cámara habitual) sube hasta quedar
 *  libre. Orden fijo por latitud para que no salten de un fotograma a otro. */
const apartarFichas = (fichas: {f: GeoJSON.Feature; x: number; y: number; ancho: number; alto: number; lat: number}[]) => {
  if (fichas.length < 2) return;
  const puestas: {x: number; y: number; ancho: number; alto: number}[] = [];
  for (const c of [...fichas].sort((a, b) => a.lat - b.lat)) {
    let y = c.y; // borde inferior de la ficha
    for (let vuelta = 0; vuelta < fichas.length; vuelta++) {
      const choca = puestas.find((o) => Math.abs(o.x - c.x) < (o.ancho + c.ancho) / 2 + 6 && y > o.y - o.alto - 6 && y - c.alto < o.y + 6);
      if (!choca) break;
      y = choca.y - choca.alto - 8;
    }
    if (y !== c.y) {
      const props = c.f.properties as {subir: [number, number]};
      props.subir = [0, props.subir[1] - (c.y - y) / 15];
    }
    puestas.push({x: c.x, y, ancho: c.ancho, alto: c.alto});
  }
};

// ── Rótulos de la pieza dentro del cuadro y de la zona segura ───────────────────────────────────────────────────
// Encargo del 18-10 (reel de Irán 9:16, t 33 s): «AL UDEID» y «V FLOTA (BARÉIN)» salían cortados por el borde izquierdo
// y uno encima del otro. El motor colocaba cada texto centrado en su punto sin mirar el cuadro. Ahora, en cada
// fotograma y para cualquier formato: (1) se parte en líneas y, si aún no cabe, se reduce hasta el mínimo legible
// (LETRA_MOVIL.rotulo en móvil); (2) la caja se mete dentro de la zona útil (en vertical, la zona segura de la app);
// (3) si pisa otro rótulo, un panel del overlay (fecha, leyenda, título) o una ficha, se aparta al lado libre más
// cercano; (4) si se ha separado de su punto, una línea guía fina los une. Un rótulo cuyo punto sale del cuadro se
// funde (no se queda pegado al borde ni sale cortado). Todo es continuo con la cámara: no salta de un cuadro a otro.
type Caja = [number, number, number, number];
let medidor: CanvasRenderingContext2D | null = null;
/** Ancho de una línea en px a cuerpo 'tam' (Tinos negrita, la letra de los rótulos; si no ha cargado, media por letra). */
const anchoLinea = (texto: string, tam: number, espaciado: number) => {
  medidor ??= document.createElement('canvas').getContext('2d');
  let w = 0;
  if (medidor && document.fonts?.check?.('700 20px Tinos')) {
    medidor.font = '700 100px Tinos';
    w = (medidor.measureText(texto).width / 100) * tam;
  } else {
    for (const c of texto) w += tam * (c === ' ' ? 0.28 : c === c.toUpperCase() && c !== c.toLowerCase() ? 0.74 : 0.52);
  }
  return w + texto.length * espaciado * tam;
};
/** Parte un texto en líneas de como mucho 'max' px (por palabras; una palabra más larga va sola). */
const partirLineas = (texto: string, tam: number, espaciado: number, max: number) => {
  const lineas: string[] = [];
  for (const parrafo of texto.split('\n')) {
    let actual = '';
    for (const palabra of parrafo.split(' ')) {
      const prueba = actual ? `${actual} ${palabra}` : palabra;
      if (actual && anchoLinea(prueba, tam, espaciado) > max) {
        lineas.push(actual);
        actual = palabra;
      } else actual = prueba;
    }
    lineas.push(actual);
  }
  return lineas;
};
/** Zona útil para rótulos (px CSS del mapa): el cuadro con un margen y, en vertical, la zona segura de la app. */
export const zonaUtilRotulos = (W: number, H: number): Caja => {
  if (esReel(W, H)) {
    // Reel: franja B dentro de la caja segura (docs/REELS-ESPECIFICACION.md §2 y §5).
    const u = W / 1080;
    return [REJILLA.caja.x0 * u, REJILLA.mapa.y0 * u, REJILLA.caja.x1 * u, REJILLA.mapa.y1 * u];
  }
  if (H > W) {
    const u = W / 1080;
    return [Math.max(MARGEN_VERTICAL.izquierda, 24) * u, MARGEN_VERTICAL.arriba * u, W - MARGEN_VERTICAL.derecha * u, H - MARGEN_VERTICAL.abajo * u];
  }
  return [0.025 * W, 0.04 * H, 0.975 * W, 0.94 * H];
};
/** Cuerpo mínimo (px CSS del mapa) de un rótulo: en móvil, LETRA_MOVIL.rotulo sobre 1080 de ancho; en horizontal, 12. */
export const cuerpoMinimoRotulo = (W: number, H: number) => (esFormatoMovil(W, H) ? (LETRA_MOVIL.rotulo / 1080) * W : 12);

/**
 * Nombres de país del mapa base que pisan una cartela o un texto de la pieza (barrido global 11-11: «RD DEL CONGO» bajo
 * «SELVA DEL CONGO» a z10): se apagan (feature-state 'tapado', BORDE_PAIS en estilos.ts) mientras pisen. Un rótulo a
 * opacidad 0 sigue colocado (MapLibre no lo quita de la colisión), así que la consulta es estable y no parpadea.
 */
const tapados = new WeakMap<MapLibre, Set<string>>();
const CAPAS_PAIS = ['paises-etiquetas', 'paises-etiquetas-vecinos', 'mm-etiquetas-extra', 'mm-etiquetas-extra-v'];
const apagarPaisesTapados = (map: MapLibre, cajas: [number, number, number, number][]) => {
  const capas = CAPAS_PAIS.filter((c) => map.getLayer(c));
  const nuevos = new Set<string>();
  if (capas.length) for (const c of cajas) {
    for (const f of map.queryRenderedFeatures([[c[0] - 4, c[1] - 4], [c[2] + 4, c[3] + 4]], {layers: capas})) {
      if (f.source === 'ne-etiquetas' && f.id != null) nuevos.add(String(f.id));
    }
  }
  const previos = tapados.get(map) ?? new Set<string>();
  if (nuevos.size === previos.size && [...nuevos].every((x) => previos.has(x))) return;
  for (const iso of previos) if (!nuevos.has(iso)) map.setFeatureState({source: 'ne-etiquetas', id: iso}, {tapado: false});
  for (const iso of nuevos) map.setFeatureState({source: 'ne-etiquetas', id: iso}, {tapado: true});
  tapados.set(map, nuevos);
};

/** Rótulos del reel descartados en el último fotograma (px CSS del mapa), con lo que estorbaba: window.eeDescartesReel. */
export const descartesReel: {texto: string; ancla: [number, number]; w: number; h: number; zona: Caja; uR: number; obstaculos: Caja[]}[] = [];
(globalThis as unknown as {eeDescartesReel?: () => unknown}).eeDescartesReel = () => structuredClone(descartesReel);

/** Sitio de cada rótulo del reel en el último fotograma (desvío desde su punto, px CSS), para no saltar ni perderlo. */
const sitioPrevio = new Map<string, {dx: number; dy: number; t: number}>();
const encajarRotulos = (map: MapLibre, p: Proyecto, t: number, textos: GeoJSON.Feature[], pins: GeoJSON.Feature[], guias: GeoJSON.Feature[]) => {
  const cont = map.getContainer();
  const [W, H] = [cont.clientWidth, cont.clientHeight];
  if (!W || !H) return;
  const zona = zonaUtilRotulos(W, H);
  const [zx0, zy0, zx1, zy1] = zona;
  // Reel: cuerpo 44 px (mínimo 40), separación 24 px entre cajas, desplazamiento máximo 120 px desde el punto, banda de
  // botones (x > 780 a partir de y 840) prohibida y como mucho MAX_TEXTOS_MAPA textos; lo que no cabe se descarta.
  const reel = esReel(W, H);
  const uR = W / 1080;
  rotulosFotograma.length = 0;
  descartesReel.length = 0;
  let nTextos = 0;
  const minimo = cuerpoMinimoRotulo(W, H);
  const ts = map.getLayoutProperty('mm-textos', 'text-size') as unknown;
  // Escala de la tipografía elegida (estilos.ts, capasTextoProyecto): ['*', esc, …] o, sin escala, ['max', …].
  const esc = Array.isArray(ts) && ts[0] === '*' && typeof ts[1] === 'number' ? ts[1] : 1;
  const placa = map.getLayoutProperty('mm-textos', 'icon-image') != null;
  // Obstáculos: paneles del overlay pintados en este segundo (fecha, leyenda, título, cifra) y las fichas de los pins.
  const obstaculos: Caja[] = [...panelesOverlay.values()].filter((x) => Math.abs(x.t - t) < 0.5)
    .map((x) => (x.frac ? [x.frac[0] * W, x.frac[1] * H, x.frac[2] * W, x.frac[3] * H] : x.caja));
  // Tarjetas de cifra visibles en este segundo, medidas aquí y no solo las que el overlay registró: el overlay se pinta
  // después del mapa y la anota con opacidad ≥ 0,6, así que un rótulo que entraba durante su fundido («700–2 200
  // PRISIONEROS» bajo la cartela de bajas de Azincourt, QA fase 1) se colocaba como si no estuviera. Regla: ninguna nota
  // del mapa bajo una cartela del overlay, en ningún momento de su vida en pantalla.
  for (const e of p.elementos) {
    if (e.tipo !== 'cifra' || e.oculto || t < e.desde - 0.1 || (e.hasta != null && t > e.hasta)) continue;
    const c = cajaCifra(W, H, e, globoArriba(p, W, H));
    if (c) obstaculos.push(c);
  }
  const obstaculosPin: Caja[] = []; // puntos de los pins (no fichas): un texto que los rotula no choca con el suyo
  for (const f of pins) {
    const q = f.properties as {estilo?: string; op?: number; tam?: number};
    if ((q.op ?? 1) < 0.3) continue;
    const s = map.project((f.geometry as GeoJSON.Point).coordinates as [number, number]);
    if (!Number.isFinite(s.x) || s.x < 0 || s.x > W || s.y < 0 || s.y > H) continue;
    // Ficha de pie (base en el punto) o punto con pulso: caja aproximada de la pieza en pantalla.
    const k = Math.min(1.6, Math.max(0.6, q.tam ?? 1)) * (H / 540);
    if (q.estilo === 'ficha' || q.estilo === 'modelo') obstaculos.push([s.x - 9 * k, s.y - 22 * k, s.x + 9 * k, s.y + 2 * k]);
    else {
      const punto: Caja = [s.x - 5 * k, s.y - 5 * k, s.x + 5 * k, s.y + 5 * k];
      obstaculos.push(punto);
      obstaculosPin.push(punto);
    }
  }
  // Y las dianas (zonas «objetivo»): un rótulo encima tapaba justo lo que nombra (Natanz, Fordo e Isfahán en el reel de Irán).
  for (const e of p.elementos) {
    if (e.tipo !== 'zona' || e.oculto || e.estilo !== 'objetivo' || t < e.desde || (e.hasta != null && t >= e.hasta)) continue;
    const c = map.project(e.en as [number, number]);
    if (!Number.isFinite(c.x) || c.x < -40 || c.x > W + 40 || c.y < -40 || c.y > H + 40) continue;
    const b = map.project([e.en[0], e.en[1] + e.radioKm / 111.32]);
    const r = Math.max(6, Math.hypot(b.x - c.x, b.y - c.y));
    obstaculos.push([c.x - r, c.y - r, c.x + r, c.y + r]);
  }
  type R = {f: GeoJSON.Feature; ancla: {x: number; y: number}; w: number; h: number; x: number; y: number};
  const puestos: R[] = [];
  const choca = (a: Caja, b: Caja, m = reel ? 24 * uR : 3) => a[0] < b[2] + m && a[2] + m > b[0] && a[1] < b[3] + m && a[3] + m > b[1];
  const cajaDe = (x: number, y: number, w: number, h: number): Caja => [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
  const meter = (x: number, y: number, w: number, h: number) => [
    w >= zx1 - zx0 ? (zx0 + zx1) / 2 : Math.min(zx1 - w / 2, Math.max(zx0 + w / 2, x)),
    h >= zy1 - zy0 ? (zy0 + zy1) / 2 : Math.min(zy1 - h / 2, Math.max(zy0 + h / 2, y)),
  ] as const;
  // Etiquetas de los pins (cartela de papel o halo, encima de la pieza): el pin no se mueve, la etiqueta se corre a lo
  // ancho (y a lo alto si hace falta) para caber en la zona útil; va primero porque los textos libres se apartan de ella.
  const escPins = (() => {
    const v = map.getLayoutProperty('mm-pins-papel', 'text-size') as unknown;
    return typeof v === 'number' ? v : 15;
  })();
  for (const f of pins) {
    const q = f.properties as {texto?: string; op?: number; etiqueta?: string; estilo?: string; offset?: [number, number]};
    if (!q.texto || (q.op ?? 0) <= 0.01 || (q.etiqueta !== 'papel' && q.etiqueta !== 'halo')) continue;
    const s = map.project((f.geometry as GeoJSON.Point).coordinates as [number, number]);
    if (!Number.isFinite(s.x) || s.x < 0 || s.x > W || s.y < 0 || s.y > H) continue;
    const tam = q.etiqueta === 'papel' ? escPins : 20;
    const papel = q.etiqueta === 'papel';
    // Desplazamiento de la capa (estilos.ts, mm-pins-papel / mm-pins-halo), en em.
    const base: [number, number] = q.estilo === 'ficha' ? [0, papel ? -5.4 : -5] : q.estilo === 'modelo' ? [0, papel ? 1.5 : 1.3] : [0, papel ? -1.6 : -1.1];
    const lineas = q.texto.split('\n');
    const w = Math.max(...lineas.map((l) => anchoLinea(l, tam, papel ? 0.02 : 0.06))) + (papel ? 28 : 6);
    const h = lineas.length * tam * 1.2 + (papel ? 14 : 4);
    const arriba = q.estilo !== 'modelo'; // ancla 'bottom': la caja queda encima del punto desplazado
    const cy = s.y + base[1] * tam + (arriba ? -h / 2 : h / 2);
    const [x, y] = meter(s.x, cy, w, h);
    if (reel && (nTextos >= MAX_TEXTOS_MAPA || puestos.some((o) => choca(cajaDe(x, y, w, h), cajaDe(o.x, o.y, o.w, o.h))))) {
      q.op = 0;
      continue;
    }
    if (Math.abs(x - s.x) > 0.5 || Math.abs(y - cy) > 0.5) q.offset = [+(base[0] + (x - s.x) / tam).toFixed(3), +(base[1] + (y - cy) / tam).toFixed(3)];
    puestos.push({f, ancla: s, w, h, x, y});
    nTextos++;
    if (reel) anotarTexto({tipo: 'cartela', texto: q.texto, caja: cajaDe(x, y, w, h), px: tam / uR}, W, rotulosFotograma);
  }
  for (const f of textos) {
    const q = f.properties as {texto?: string; tamano?: number; op?: number; chip?: number; espaciado?: number; sinPlaca?: number;
      tamPx?: number; maxAncho?: number};
    if (q.chip === 1 || !q.texto || (q.op ?? 0) <= 0.01) continue;
    const ancla = map.project((f.geometry as GeoJSON.Point).coordinates as [number, number]);
    if (!Number.isFinite(ancla.x) || !Number.isFinite(ancla.y)) continue;
    const conPlaca = placa && q.sinPlaca !== 1;
    const [padX, padY] = conPlaca ? [11, 9] : [4, 4];
    const esp = q.espaciado ?? 0;
    // Cuerpo pedido (el de la capa: esc × máx(tamaño, 16)) y, en móvil, nunca por debajo del mínimo legible.
    // En móvil (9:16, 4:5, 1:1) el cuerpo es el 75 % del pedido (pensado para el cuadro ancho de 16:9: a 18 px salía
    // de 64 px en 1080×1920 y tapaba medio plano), sin el suelo de 16 px de la capa y nunca bajo el mínimo legible.
    const movil = esFormatoMovil(W, H);
    const pedido = reel ? LETRA_REEL.rotulo * uR
      : movil ? Math.max(esc * (q.tamano ?? 16) * 0.75, minimo) : Math.max(esc * Math.max(q.tamano ?? 16, 16), minimo);
    // Ancho útil de una línea: la zona útil (o las 14 em de la capa, como hasta ahora en horizontal).
    const util = zx1 - zx0 - 2 * padX;
    let tam = pedido;
    let lineas = partirLineas(q.texto, tam, esp, Math.min(util, 14 * tam));
    const ancho = (ls: string[], c: number) => Math.max(...ls.map((l) => anchoLinea(l, c, esp)));
    // Más de dos líneas o una palabra que no cabe: se reduce el cuerpo (de medio en medio píxel) hasta el mínimo.
    while ((lineas.length > 2 || ancho(lineas, tam) > util) && tam > minimo) {
      tam = Math.max(minimo, tam - 0.5);
      lineas = partirLineas(q.texto, tam, esp, Math.min(util, 14 * tam));
    }
    // Reel: si ni al mínimo cabe en 2 líneas dentro de la zona, se descarta (nunca se corta ni se encoge más).
    if (reel && (nTextos >= MAX_TEXTOS_MAPA || lineas.length > 2 || ancho(lineas, tam) > util)) {
      q.op = 0;
      continue;
    }
    q.texto = lineas.join('\n');
    q.maxAncho = 200; // ya partido aquí: que MapLibre no vuelva a partirlo a su manera
    if (tam !== esc * Math.max(q.tamano ?? 16, 16)) q.tamPx = +tam.toFixed(2);
    const w = ancho(lineas, tam) + 2 * padX;
    const h = lineas.length * tam * 1.2 + padY;
    // Punto fuera del cuadro: el rótulo se funde según sale (con media caja fuera ya no se ve).
    const fuera = Math.max(0, -ancla.x, ancla.x - W) + Math.max(0, -ancla.y, ancla.y - H);
    if (fuera > 0) q.op = (q.op ?? 1) * Math.max(0, 1 - fuera / Math.max(12, Math.min(w, h * 2) / 2));
    if ((q.op ?? 0) <= 0.01) continue;
    let [x, y] = meter(ancla.x, ancla.y, w, h);
    const [x0r, y0r] = [x, y];
    // Si pisa un rótulo ya puesto o un obstáculo, se prueba al lado libre más cercano (arriba, abajo, izquierda,
    // derecha de lo que pisa), dentro de la zona útil; gana el que menos se aleja de su punto.
    const enBotones = (c: Caja) => reel && c[2] > REJILLA.botones.x0 * uR && c[3] > REJILLA.botones.y0 * uR;
    // El punto de un pin al que este texto rotula (el generador parte un pin con nombre en punto + texto debajo, a ~14 px)
    // no le estorba: con el margen del reel, «Kinmen» chocaba con su propio punto y se descartaba.
    const propios = new Set(obstaculosPin.filter((o) => Math.hypot((o[0] + o[2]) / 2 - ancla.x, (o[1] + o[3]) / 2 - ancla.y) < 20 * (H / 540)));
    const ocupado = (c: Caja, m?: number) => enBotones(c) || puestos.some((o) => choca(c, cajaDe(o.x, o.y, o.w, o.h), m)) ||
      obstaculos.some((o) => !propios.has(o) && choca(c, o, m));
    const previo = reel ? sitioPrevio.get(String(q.texto)) : undefined;
    if (ocupado(cajaDe(x, y, w, h))) {
      const cands: [number, number][] = [];
      const sepR = reel ? 25 * uR : 4;
      for (const o of [...puestos.map((r) => cajaDe(r.x, r.y, r.w, r.h)), ...obstaculos]) {
        if (!choca(cajaDe(x, y, w, h), o, 40)) continue;
        cands.push([x, o[1] - h / 2 - sepR], [x, o[3] + h / 2 + sepR], [o[0] - w / 2 - sepR, y], [o[2] + w / 2 + sepR, y]);
      }
      // Reel: además, el orden de la especificación (derecha, izquierda, arriba, abajo) a pasos de 40 px.
      if (reel) for (let k = 1; k <= 3; k++) {
        const p = 40 * uR * k;
        cands.push([x + p, y], [x - p, y], [x, y - p], [x, y + p]);
      }
      // Reel: y, si nada de eso queda libre, cualquier sitio a menos de 120 px (rejilla de 20 px, también en diagonal): un
      // rótulo encajado entre una diana, una ficha y la leyenda solo cabía moviéndose a la vez en x y en y (Guam, Isfahán).
      if (reel) for (let dx = -120; dx <= 120; dx += 20) for (let dy = -120; dy <= 120; dy += 20) {
        if (dx * dx + dy * dy <= 120 * 120 && (dx || dy)) cands.push([x + dx * uR, y + dy * uR]);
      }
      // Reel: primero, el sitio que tenía en el fotograma anterior (mismo desvío desde su punto). Sin esta memoria, un
      // rótulo que la órbita acerca a una ficha se descartaba a mitad de su lectura («Bohdana» de frente-ucrania 9:16 se
      // iba a 1,1 s de sus 2 s, 20-10): mientras su sitio anterior siga libre, se queda ahí (docs/APRENDIZAJES.md, regla 3).
      if (previo && Math.abs(t - previo.t) <= 0.6) {
        const [mx, my] = meter(ancla.x + previo.dx, ancla.y + previo.dy, w, h);
        // Con medio margen: un rótulo ya leído no se quita porque la órbita lo acerque una fracción de píxel a una ficha.
        if (!ocupado(cajaDe(mx, my, w, h), 12 * uR)) [x, y] = [mx, my];
      }
      let mejor: [number, number] | null = null;
      let dMejor = Infinity;
      if (ocupado(cajaDe(x, y, w, h))) for (const [cx, cy] of cands) {
        const [mx, my] = meter(cx, cy, w, h);
        if (ocupado(cajaDe(mx, my, w, h))) continue;
        const d = Math.hypot(mx - ancla.x, my - ancla.y);
        // Reel: como mucho 120 px desde donde iba (el punto, o el borde de la zona si el punto queda fuera: §5.7).
        if (reel && Math.hypot(mx - x0r, my - y0r) > 120 * uR) continue;
        if (d < dMejor) [mejor, dMejor] = [[mx, my], d];
      }
      if (mejor) [x, y] = mejor;
    }
    // Reel: si sigue pisando algo (o la banda de botones), fuera: nunca dos textos solapados.
    const enSuSitio = previo && Math.abs(t - previo.t) <= 0.6 && Math.hypot(x - ancla.x - previo.dx, y - ancla.y - previo.dy) < 1;
    if (reel && ocupado(cajaDe(x, y, w, h), enSuSitio ? 12 * uR : undefined)) {
      // Para las herramientas de revisión (scripts/revisar-reel-camara.mjs): qué rótulo se ha descartado y qué lo impedía.
      descartesReel.push({texto: String(q.texto), ancla: [ancla.x, ancla.y], w, h, zona, uR,
        obstaculos: [...puestos.map((r) => cajaDe(r.x, r.y, r.w, r.h)), ...obstaculos.filter((o) => !propios.has(o))]});
      q.op = 0;
      continue;
    }
    puestos.push({f, ancla, w, h, x, y});
    nTextos++;
    if (reel) sitioPrevio.set(String(q.texto), {dx: x - ancla.x, dy: y - ancla.y, t});
    if (reel) anotarTexto({tipo: 'rotulo', texto: q.texto, caja: cajaDe(x, y, w, h), px: tam / uR,
      desvio: +(Math.hypot(x - ancla.x, y - ancla.y) / uR).toFixed(1)}, W, rotulosFotograma);
    // Movido: el punto pasa a donde va el rótulo y, si se ha separado de su sitio, una línea guía hasta el borde de la caja.
    if (Math.hypot(x - ancla.x, y - ancla.y) > 0.5) {
      const l = map.unproject([x, y]);
      (f.geometry as GeoJSON.Point).coordinates = [l.lng, l.lat];
      const dentro = ancla.x >= x - w / 2 && ancla.x <= x + w / 2 && ancla.y >= y - h / 2 && ancla.y <= y + h / 2;
      if (!dentro && fuera === 0) {
        // Punto del borde de la caja en la dirección del punto de origen.
        const dx = ancla.x - x, dy = ancla.y - y;
        const s = Math.min(Math.abs(dx) > 1e-6 ? (w / 2) / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-6 ? (h / 2) / Math.abs(dy) : Infinity);
        const borde = map.unproject([x + dx * s, y + dy * s]);
        const a = map.unproject([ancla.x, ancla.y]);
        if (Math.hypot(dx * (1 - s), dy * (1 - s)) > 6) {
          guias.push({type: 'Feature', properties: {op: q.op ?? 1}, geometry: {type: 'LineString',
            coordinates: [[a.lng, a.lat], [borde.lng, borde.lat]]}});
          guias.push({type: 'Feature', properties: {op: q.op ?? 1}, geometry: {type: 'Point', coordinates: [a.lng, a.lat]}});
        }
      }
    }
  }
  apagarPaisesTapados(map, puestos.map((r) => cajaDe(r.x, r.y, r.w, r.h)));
};

export const aplicarElementos = (map: MapLibre, p: Proyecto, t: number, opts: {seleccion?: string | null} = {}) => {
  // Escala real de las piezas 3D por defecto; «destacadas» (NO a escala) solo si el proyecto lo pide (docs/ESCALA-REAL.md).
  ESCALA_PIEZAS.noAEscala = p.opciones?.piezasNoAEscala === true;
  fijarIdiomaMision(p.opciones?.idioma);
  if (!map.isStyleLoaded() && !map.getSource('mm-rutas')) return;
  const zonas: GeoJSON.Feature[] = [];
  const rutas: GeoJSON.Feature[] = [];
  const flechas: GeoJSON.Feature[] = [];
  const flechas3d: GeoJSON.Feature[] = [];
  const pins: GeoJSON.Feature[] = [];
  const textos: GeoJSON.Feature[] = [];
  // Fichas de columnas, para apartarlas en pantalla si se pisan (dos columnas cercanas: Guavio y Chivor, a 40 km).
  const fichasColumna: {f: GeoJSON.Feature; x: number; y: number; ancho: number; alto: number; lat: number}[] = [];
  const territorios: GeoJSON.Feature[] = [];
  const columnas: GeoJSON.Feature[] = [];
  const ataques: GeoJSON.Feature[] = [];
  const moviles: GeoJSON.Feature[] = [];
  const modelos: Modelo3d[] = [];
  const ataques3d: Ataque3d[] = [];
  const focos: GeoJSON.Feature[] = [];
  const apagones: GeoJSON.Feature[] = [];
  const tramas: GeoJSON.Feature[] = [];
  const carriles: GeoJSON.Feature[] = [];
  // Piezas en 3D de verdad (Three.js): unidades, fichas y peanas. Se puede apagar en Opciones.
  const usa3d = p.opciones.modelos3d !== false;
  const estadoPaises = new Map<string, {color: string; op: number; opBorde: number; desde?: number}>();
  const fichasEnUso = new Set<string>();

  const cortesVida = cortesDe(p.camara);
  for (const e of p.elementos as Elemento[]) {
    if (e.oculto || e.tipo === 'titulo') continue;
    const esRelleno = e.tipo === 'pais' || e.tipo === 'territorio';
    // Un país que entra o sale justo en un corte lo hace con el corte, sin fundido (geo.ts, visibilidadConCortes).
    const vida: [number, number | null] = esRelleno ? [e.desde, e.hasta] : vidaEnPlanos(e, cortesVida);
    // El mismo país que sale en un corte y vuelve en el primer medio segundo del plano nuevo entra con el corte (23-12,
    // ucrania-1945 9:16 t6: la URSS salía en el corte de 6 s y la del plano nuevo entraba a 6,4: el plano empezaba sin ella
    // y la recibía 0,4 s después, otro cambio de un tercio del cuadro que a 1 fps se leía como un corte).
    if (e.tipo === 'pais') {
      const c = cortesVida.find((x) => e.desde - x > 0.15 && e.desde - x <= 0.5);
      if (c != null && (p.elementos as Elemento[]).some((y) => y !== e && !y.oculto && y.tipo === 'pais' &&
        (y as {iso?: string}).iso === (e as {iso?: string}).iso && y.hasta != null && Math.abs(y.hasta - c) < 0.15)) vida[0] = c;
    }
    // Un país que cambia de color: el viejo sigue entero hasta que el nuevo ha entrado del todo (geo.ts, relevoDe).
    const relevo = e.tipo === 'pais' && vida[1] != null ? relevoDe(e, p.elementos as Elemento[]) : undefined;
    if (relevo && vida[1] != null && !cortesVida.some((c) => Math.abs(c - (vida[1] as number)) < 0.15)) vida[1] += Math.max(0.0001, relevo.fundido);
    // Lanzamiento: la lanzadera (torre y mesa con la pila) está en escena desde el primer fotograma, antes del encendido
    // (crítico del 11-11: a t=0 el reel del PC no tenía torre; regla 7 de CLAUDE.md, sin lanzadera no hay Starship).
    if (e.tipo === 'ataque' && e.modo === 'lanzamiento') vida[0] = Math.min(vida[0], 0);
    let op = esRelleno ? visibilidadConCortes(t, vida[0], vida[1], e.fundido, cortesVida) : visibilidad(t, vida[0], vida[1], e.fundido);
    if (e.tipo === 'ataque' && e.modo === 'lanzamiento' && t <= e.desde) op = 1;
    if (opts.seleccion === e.id && op === 0) op = 0.25; // fantasma del elemento seleccionado fuera de su tiempo
    if (op <= 0) continue;

    switch (e.tipo) {
      case 'ataque': {
        // Misiles, intercepciones, Starship y Cúpula de Hierro (src/capa-ataques.ts). Sin 3D no se pintan.
        if (usa3d) ataques3d.push({e, op});
        break;
      }
      case 'pais': {
        // Épocas: la parte que pintan las fronteras de otro año (o Ucrania con Crimea) no se pinta aquí.
        const k = factorModerno(e, p, t);
        if (k <= 0) break;
        let o = e.opacidad * op * k;
        if (e.pulso) o *= 0.75 + 0.25 * Math.sin((t - e.desde) * Math.PI * 1.5);
        estadoPaises.set(e.iso, pintarEncima(estadoPaises.get(e.iso), {color: e.color, op: o, opBorde: e.borde ? op * k : 0, desde: e.desde}));
        break;
      }
      case 'ruta': {
        if (e.puntos.length < 2) break;
        const densa = densificar(e.puntos, e.forma);
        const prog = e.trazo > 0 ? Math.min(1, Math.max(0, (t - e.desde) / e.trazo)) : 1;
        // Curva de dibujo: arranca rápido y frena al llegar, como un trazo a mano.
        const linea = recortar(densa, 1 - Math.pow(1 - prog, 2.2));
        if (linea.length < 2) break;
        if (e.estilo === 'ataque' || e.estilo === 'antigua') {
          const antigua = e.estilo === 'antigua';
          const anillo = flechaGruesa(linea, e.anchoKm ?? 60, antigua);
          // Algo más oscura que el color del bando: la flecha debe leerse encima de su propio país.
          // Grosor de la placa: ~7 % del ancho: una placa con canto, no un muro (crece al aparecer y baja al desvanecerse).
          if (anillo.length > 3) ataques.push({type: 'Feature', properties: {color: oscurecer(e.color, 0.22), op,
            // La antigua es casi plana (tinta sobre el papel): el canto apenas se ve.
            altura: (e.anchoKm ?? 60) * (antigua ? 6 : 70) * Math.min(1, op), antigua: antigua ? 1 : 0},
            geometry: {type: 'Polygon', coordinates: [anillo]}});
          // Con unidad móvil (p. ej. la carga de caballeros de una batalla), la flecha también lleva su pieza en la punta:
          // sin esto la masa que carga no existía y no había marcha, carga ni polvo (modo videojuego).
          if (!(e.movil && usa3d)) break;
        }
        const modeloMovil = e.movil && usa3d ? modeloPara(e.movil) : null;
        if (modeloMovil) {
          // Marcha: a toda máquina mientras recorre la ruta; al llegar va frenando (la estela se apaga en ~2 s).
          const llegada = t - e.desde - e.trazo;
          const velocidad = e.trazo > 0 ? (llegada < 0 ? 1 : Math.max(0.2, 1 - llegada / 2)) : 0.2;
          // Lo rodado (integral de la marcha): ruedas y orugas giran sin saltos al frenar (src/ruedas3d.ts).
          const rodado = rodadoRuta(t, e.desde, e.trazo);
          // Columna de n unidades espaciadas a lo largo de la ruta: la cabeza va en el extremo del trazo y las demás,
          // atrás por la misma ruta; cada una aparece (fundido) al salir del origen.
          const n = Math.max(1, Math.min(12, Math.round(e.columna ?? 1)));
          const sepKm = (e.separacion ?? 1.9) * esloraKm(modeloMovil, e.tamanoMovil ?? 1, linea[linea.length - 1][1], map.getZoom());
          const largoKm = n > 1 ? kmLinea(linea) : 0;
          for (let k = 0; k < n; k++) {
            const l = k === 0 ? linea : acortarKm(linea, k * sepKm);
            if (l.length < 2) continue;
            const sale = k === 0 ? 1 : Math.min(1, (largoKm - k * sepKm) / Math.max(1e-6, sepKm));
            if (sale <= 0) continue;
            modelos.push({modelo: modeloMovil, en: l[l.length - 1] as [number, number], rumbo: rumboFinal(l),
              color: e.color, op: op * sale, tam: e.tamanoMovil ?? 1, velocidad, semilla: k, rodado,
              ...(e.postquemador ? {postquemador: true} : {}), ...(e.vida != null ? {vida: e.vida} : {}), ...(e.paisMovil ? {pais: e.paisMovil} : {})});
          }
        } else if (e.movil) {
          // La unidad va en la cabeza de la ruta, orientada hacia donde avanza (los barcos no giran: se ven de lado).
          const id = `movil|${encodeURIComponent(e.movil)}`;
          if (!map.hasImage(id)) map.addImage(id, dibujarMovil(e.movil), {pixelRatio: 2});
          const lateral = /barco|submarino|🚢|⛴|🛳/.test(e.movil);
          moviles.push({type: 'Feature', properties: {img: id, rumbo: lateral ? 0 : rumboFinal(linea), op, tam: e.tamanoMovil ?? 1},
            geometry: {type: 'Point', coordinates: linea[linea.length - 1]}});
        }
        const props = {color: e.color, grosor: e.grosor, op, disc: e.discontinua ? 1 : 0};
        // Con un buque 3D en la cabeza, la ruta acaba dos esloras por detrás: bajo el agua removida, el guion se veía
        // como una cadena de cuentas.
        const trazo = modeloMovil
          ? acortarKm(linea, 2 * esloraKm(modeloMovil, e.tamanoMovil ?? 1, linea[linea.length - 1][1], map.getZoom())) : linea;
        if (trazo.length >= 2) rutas.push({type: 'Feature', properties: props, geometry: {type: 'LineString', coordinates: trazo}});
        if (e.flecha) {
          const rumbo = rumboFinal(linea);
          // La punta plana (icono) queda de respaldo invisible; la que se ve es la cabeza 3D (cabezaFlecha3d).
          flechas.push({type: 'Feature', properties: {...props, op: RUTAS_PLANAS() ? op : 0, rumbo},
            geometry: {type: 'Point', coordinates: linea[linea.length - 1]}});
          flechas3d.push(cabezaFlecha3d(linea[linea.length - 1] as [number, number], rumbo, e.grosor, map.getZoom(), e.color, op));
        }
        break;
      }
      case 'pin': {
        // La imagen de la ficha se crea aquí y no al pedirla el mapa: el render de exportación
        // pinta un solo fotograma y no espera a 'styleimagemissing', así que la ficha no salía.
        const edad = t - e.desde;
        // Las fichas entran solo con fundido (la referencia no rebota: f_0071, f_0133); el resto de pines, con rebote.
        const escala = e.estilo === 'ficha' || edad < 0 ? 1 : Math.min(1.15, 1 - Math.exp(-edad * 9) * Math.cos(edad * 16));
        const tamFicha = (e.tamano ?? 1) * (esGrande(e) ? ESCALA_EMBLEMA : 1);
        // Pictograma de atlas a escala de mundo/región que se funde con la pieza 3D al acercarse (nivel de detalle por zoom).
        if (e.estilo === 'ficha' && e.forma === 'simbolo') {
          const z = map.getZoom();
          const k = usa3d && modeloPara(e.icono) ? Math.min(1, Math.max(0, (z - SIMBOLO_ZOOM[0]) / (SIMBOLO_ZOOM[1] - SIMBOLO_ZOOM[0]))) : 0;
          const k3 = k * k * (3 - 2 * k);
          if (k3 > 0) modelos.push({en: e.en as [number, number], color: e.color, op: op * k3, tam: e.tamano ?? 1, modelo: modeloPara(e.icono)!,
            rumbo: e.rumbo ?? 0, velocidad: 0});
          if (k3 < 1) {
            añadirFicha2d(map, idFicha(e));
            fichasEnUso.add(idFicha(e));
            pins.push({type: 'Feature', geometry: {type: 'Point', coordinates: e.en}, properties: {
              texto: '', color: e.color, estilo: 'ficha', etiqueta: 'ninguna', op: op * (1 - k3), escala: 1, radioPulso: 0, opPulso: 0,
              ficha: idFicha(e), tam: 0.72}});
          }
          break;
        }
        if (e.estilo === 'ficha' && usa3d) {
          // Pieza 3D: unidad (modelo del icono), peana o ficha hexagonal. Las fichas quedan fijas en el mundo, con el
          // rumbo que tenía la cámara al entrar (de lado o de canto si la cámara gira, como en f_0067, f_0080, f_0207).
          const forma = e.forma ?? 'hexagono';
          const modeloUnidad = forma === 'unidad' ? modeloPara(e.icono || 'barco') : null;
          if (forma !== 'unidad' || modeloUnidad) {
            const base = {en: e.en as [number, number], color: e.color, op, tam: tamFicha};
            // Unidad quieta: parada, sin estela (con una estela leve parecía que navegaba). El rumbo solo la orienta.
            if (modeloUnidad) {
              modelos.push({...base, modelo: modeloUnidad, rumbo: e.rumbo ?? 0, tam: e.tamano ?? 1, velocidad: 0, ...(e.pais ? {pais: e.pais} : {}),
                ...(e.vida != null ? {vida: e.vida} : {})});
            }
            else {
              const rumbo = e.rumbo ?? vistaEn(p.camara, e.desde, 960)?.rumbo ?? map.getBearing();
              modelos.push({...base, modelo: forma === 'peana' ? 'peana' : 'ficha', rumbo, ...caraDe(e)});
            }
            pins.push({type: 'Feature', geometry: {type: 'Point', coordinates: e.en}, properties: {
              texto: (e.texto ?? '').trim(), color: e.color, estilo: 'modelo', etiqueta: e.etiqueta, op, escala: 1, radioPulso: 0, opPulso: 0,
              ficha: '', tam: tamFicha}});
            break;
          }
        }
        if (e.estilo === 'ficha') {
          añadirFicha2d(map, idFicha(e));
          fichasEnUso.add(idFicha(e));
        }
        const ciclo = ((edad % 1.6) + 1.6) % 1.6 / 1.6;
        pins.push({type: 'Feature', geometry: {type: 'Point', coordinates: e.en}, properties: {
          texto: (e.texto ?? '').trim(), color: e.color, estilo: e.estilo, etiqueta: e.etiqueta, op,
          escala: Math.max(0, escala), radioPulso: 8 + ciclo * 28, opPulso: op * 0.55 * (1 - ciclo),
          // Sin piezas 3D las fichas tienen tamaño fijo en pantalla: las de líder y emblema, unas 2,4 veces mayores.
          ficha: e.estilo === 'ficha' ? idFicha(e) : '', tam: (e.tamano ?? 1) * (e.estilo === 'ficha' && esGrande(e) ? 2.4 : 1),
        }});
        break;
      }
      case 'texto': {
        // Rótulo con línea guía en codo: lo pinta el overlay (src/overlay.ts, pintarGuias), no el motor de rótulos.
        if (e.guia === 'codo') break;
        // Sobre un relleno oscuro o saturado (el naranja de Irán, el carmesí soviético, el azul de la OTAN) la tinta
        // parda no se leía (16-10): el texto pasa a blanco con halo de tinta. Sobre tierra o mar claros, como siempre.
        const claro = op > 0 && luminanciaHex(e.color) < 0.4 && fondoOscuro(map, e.en);
        textos.push({type: 'Feature', geometry: {type: 'Point', coordinates: e.en}, properties: {
          // Espacio duro antes del «·»: al partir la línea, el punto se queda con la palabra de antes y no abre la
          // segunda («· 1979–1989» en un reel).
          texto: LG.unirCifras((e.mayusculas ? e.texto.toUpperCase() : e.texto).replace(/ ·/g, '\u00A0·')), tamano: e.tamano,
          color: claro ? '#FFFFFF' : e.color, op,
          ...(sinPlacaEnVertical(e.texto, p) || e.lugar ? {sinPlaca: 1} : {}),
          ...(e.lugar ? {lugar: e.lugar} : {}),
          cursiva: e.cursiva ? 1 : 0, espaciado: e.espaciado, halo: claro ? 'rgba(24,17,12,0.9)' : haloPara(e.color), ...(claro ? {invertido: 1} : {}),
        }});
        break;
      }
      case 'zona': {
        const crece = Math.min(1, Math.max(0, (t - e.desde) / Math.max(0.3, e.fundido * 2)));
        const r = e.radioKm * (0.6 + 0.4 * (1 - Math.pow(1 - crece, 3)));
        const disc = e.discontinua ? 1 : 0;
        const estilo = e.estilo ?? 'area';
        const anillo = (radio: number, props: Record<string, number | string>) =>
          zonas.push({type: 'Feature', properties: {eid: e.id, color: e.color, op, disc, relleno: 0.18, ...props},
            geometry: {type: 'Polygon', coordinates: [circulo(e.en, radio)]}});
        const atlas = p.estilo === 'atlas';
        // disc 2: sin trazo de borde (ninguna de las dos capas de borde lo dibuja); el relleno da el canto nítido.
        const corona = (r0: number, r1: number, props: Record<string, number | string>) =>
          zonas.push({type: 'Feature', properties: {eid: e.id, color: e.color, op, disc: 2, relleno: 1, ...props},
            geometry: {type: 'Polygon', coordinates: [circulo(e.en, r0), circulo(e.en, r1).reverse()]}});
        if (estilo === 'objetivo' && atlas) {
          // Diana de CaspianReport (f_0077, f_0087, f_0133, f_0208): anillo exterior fino (6 % del radio) y, en el
          // centro, una rosquilla maciza de 0,40 del radio con un agujero de 0,38 de la rosquilla. Quieta, sin latido.
          // Contorno crema debajo (16-10): sobre el relieve naranja de Irán el rojo solo no se despegaba del fondo.
          corona(r * 1.045, r * 0.895, {color: '#F7F0E4', op: op * 0.92});
          corona(r * 0.45, r * 0.4 * 0.3, {color: '#F7F0E4', op: op * 0.92});
          corona(r, r * 0.94, {});
          corona(r * 0.4, r * 0.4 * 0.38, {});
        } else if (estilo === 'objetivo') {
          // Doble anillo que late, sin relleno.
          const lat = 1 + 0.08 * Math.sin((t - e.desde) * Math.PI * 2.2);
          anillo(r * lat, {relleno: 0, disc: 0});
          anillo(r * 0.55 * lat, {relleno: 0, disc: 0});
        } else if (estilo === 'radar' && atlas) {
          // Radar de f_0004: disco translúcido sin borde y un sector de 50° de bordes nítidos que gira (90°/s).
          zonas.push({type: 'Feature', properties: {eid: e.id, color: e.color, op, disc: 2, relleno: 0.38},
            geometry: {type: 'Polygon', coordinates: [circulo(e.en, r)]}});
          const borde = circulo(e.en, r, 360);
          const a0 = Math.floor((((t - e.desde) * 90) % 360 + 360) % 360);
          const arco = Array.from({length: 51}, (_, i) => borde[(a0 + i) % 360]);
          zonas.push({type: 'Feature', properties: {eid: e.id, color: e.color, op, disc: 2, relleno: 0.42},
            geometry: {type: 'Polygon', coordinates: [[e.en, ...arco, e.en]]}});
        } else if (estilo === 'radar') {
          // Alcance translúcido y una onda que sale del centro cada 1,8 s.
          anillo(r, {relleno: 0.32, disc: 0});
          const ciclo = (((t - e.desde) % 1.8) + 1.8) % 1.8 / 1.8;
          anillo(r * ciclo, {relleno: 0.12 * (1 - ciclo), disc: 0, op: op * (1 - ciclo)});
        } else if (e.trama) {
          // Zona en disputa o con presencia de guerrilla: rayado y borde discontinuo, relleno muy suave.
          anillo(r, {relleno: 0.08, disc: 1});
          const img = idTrama(e.color, e.color2);
          if (!map.hasImage(img)) map.addImage(img, dibujarTrama(e.color, e.color2), {pixelRatio: 2});
          tramas.push({type: 'Feature', properties: {img, op: op * 0.85}, geometry: {type: 'Polygon', coordinates: [circulo(e.en, r)]}});
        } else {
          anillo(r, {});
        }
        break;
      }
      case 'apagon': {
        const geo = geometrias.get(e.iso);
        if (geo) apagones.push({type: 'Feature', properties: {op: op * e.intensidad}, geometry: {type: 'MultiPolygon', coordinates: geo}});
        break;
      }
      case 'foco': {
        const m = mascaraFoco(e.paises);
        if (m) focos.push({type: 'Feature', properties: {op: op * e.opacidad}, geometry: {type: 'MultiPolygon', coordinates: m}});
        break;
      }
      case 'trafico': {
        if (e.puntos.length < 2) break;
        const linea = densificar(e.puntos, 'recta');
        if (e.carril) {
          carriles.push({type: 'Feature', properties: {color: e.color, op, estela: 0}, geometry: {type: 'LineString', coordinates: linea}});
        }
        const n = Math.max(1, Math.min(80, Math.round(e.barcos)));
        // Cupo en pantalla: cada buque mide ~70 px; en un corredor corto (o visto de lejos) muchos se montaban unos sobre
        // otros como copias apiladas. Caben los que dejan ~2 cascos de hueco por carril; los que sobran se funden (sin
        // saltos al cambiar el zoom: el cupo es continuo).
        let largoPx = 0;
        for (let k = 1; k < e.puntos.length; k++) {
          const a = map.project(e.puntos[k - 1] as [number, number]);
          const b = map.project(e.puntos[k] as [number, number]);
          largoPx += Math.hypot(b.x - a.x, b.y - a.y);
        }
        const cascoPx = 70 * (e.tamano ?? 1) * 1.2;
        const cupo = (largoPx / (cascoPx * 2.2)) * (e.sentido === 'ambos' ? 2 : 1);
        const edad = t - e.desde;
        for (let k = 0; k < n; k++) {
          const vuelta = e.sentido === 'ambos' && k % 2 === 1;
          // Cada unidad con su propio ritmo (±15 %) y su sitio a lo ancho del corredor; se reparten a lo largo.
          const ritmo = 1 + (azar(k) - 0.5) * 0.3;
          const fBase = (k / n + azar(k + 50) * 0.5 / n + (edad / Math.max(1, e.vuelta)) * ritmo) % 1;
          const f = vuelta ? 1 - fBase : fBase;
          // Los de vuelta van por su lado del corredor (separación de tráfico, como en un estrecho real).
          const lado = e.sentido === 'ambos' ? (vuelta ? -1 : 1) * (0.25 + azar(k + 9) * 0.25) : (azar(k + 9) - 0.5);
          // lado > 0: a la derecha de la línea; los de vuelta (lado < 0) quedan a la derecha de su propio rumbo.
          const pos = puntoEnLinea(linea, f, lado * e.anchoKm);
          // Entran y salen del corredor con fundido.
          const borde = Math.min(1, Math.min(fBase, 1 - fBase) / 0.06);
          const modelo = e.modelo === 'mixto' ? MERCANTES[k % MERCANTES.length] : (modeloPara(e.modelo) ?? 'barco');
          const enCupo = Math.max(0, Math.min(1, cupo - k));
          if (enCupo <= 0) continue;
          modelos.push({modelo, en: pos.en, rumbo: (pos.rumbo + (vuelta ? 180 : 0)) % 360, color: e.color,
            op: op * borde * enCupo, tam: e.tamano * (0.85 + azar(k + 3) * 0.3), velocidad: 0.75 + azar(k + 21) * 0.25,
            ...(e.pais ? {pais: e.pais} : {})});
          // La estela la pinta cada buque 3D (src/estelas.ts): espuma en V animada con t.
        }
        break;
      }
      case 'columna': {
        const k = e.crece > 0 ? suave(Math.min(1, Math.max(0, (t - e.desde) / e.crece))) : 1;
        const lados = e.forma === 'cilindro' ? 48 : e.forma === 'hexagono' ? 6 : 4;
        const altura = e.alturaKm * 1000 * k;
        columnas.push({type: 'Feature', properties: {color: e.color, op, altura, base: 0},
          geometry: {type: 'Polygon', coordinates: [circulo(e.en, e.radioKm, lados)]}});
        // Etiqueta de la columna: ficha oscura de cara a la cámara al pie de la columna (la columna crece hacia arriba y no
        // la tapa), con el nombre y el dato que mide; el dato cuenta mientras la columna crece.
        if ((e.texto || e.valor != null) && k > 0.05) {
          const fmt = new Intl.NumberFormat('es-ES', {maximumFractionDigits: 1, useGrouping: 'always'} as Intl.NumberFormatOptions);
          // Encima de la columna: alto en pantalla ≈ altura × píxeles por metro × seno de la inclinación (+ un margen).
          const a = map.project(e.en as [number, number]);
          const b = map.project([e.en[0] + 0.01, e.en[1]]);
          const ppm = Math.hypot(b.x - a.x, b.y - a.y) / (0.01 * 111320 * Math.cos((e.en[1] * Math.PI) / 180));
          const altoPx = altura * ppm * Math.sin((map.getPitch() * Math.PI) / 180);
          const v = e.valor != null ? `${fmt.format(Number.isInteger(e.valor) ? Math.round(e.valor * k) : Math.round(e.valor * k * 10) / 10)}${e.unidad ? ` ${e.unidad}` : ''}` : '';
          const lineas = [e.texto?.toUpperCase(), v].filter(Boolean) as string[];
          const f: GeoJSON.Feature = {type: 'Feature', geometry: {type: 'Point', coordinates: e.en}, properties: {
            texto: lineas.join('\n'), tamano: 15, color: '#F3ECE0', op: op * Math.min(1, k * 1.5),
            cursiva: 0, espaciado: 0.08, halo: 'rgba(0,0,0,0)', chip: 1, subir: [0, -(altoPx / 15 + 0.9)],
          }};
          textos.push(f);
          // Caja aproximada de la ficha en pantalla (px): ~0,68 em por letra con el espaciado, más el relleno del chip.
          const letras = Math.max(...lineas.map((l) => l.length));
          fichasColumna.push({f, x: a.x, y: a.y - (altoPx + 0.9 * 15), ancho: letras * 15 * 0.68 + 28, alto: lineas.length * 15 * 1.2 + 16,
            lat: e.en[1]});
        }
        break;
      }
      case 'territorio': {
        // Épocas: el barrido sobre la entidad de ese año lo hace src/epocas.ts.
        const k = factorModerno(e, p, t);
        if (k <= 0) break;
        op *= k;
        const f = e.avance > 0 ? suave(Math.min(1, Math.max(0, (t - e.desde) / e.avance))) : 1;
        const mp = barrido(e.iso, e.direccion, f * e.hasta_fraccion, e.limite);
        if (mp && mp.length) {
          territorios.push({type: 'Feature', properties: {eid: e.id, color: e.color, op: op * e.opacidad * (e.trama ? 0.25 : 1),
            borde: oscurecer(e.color, 0.8)}, geometry: {type: 'MultiPolygon', coordinates: mp}});
          if (e.trama) {
            const img = idTrama(e.color, e.color2);
            if (!map.hasImage(img)) map.addImage(img, dibujarTrama(e.color, e.color2), {pixelRatio: 2});
            tramas.push({type: 'Feature', properties: {img, op}, geometry: {type: 'MultiPolygon', coordinates: mp}});
          }
        }
        break;
      }
    }
  }

  medir('ae.fijar:mm-zonas', () => fijar(map, 'mm-zonas', fc(zonas)));
  medir('ae.fijar:mm-rutas', () => fijar(map, 'mm-rutas', fc(rutas)));
  medir('ae.fijar:mm-flechas', () => fijar(map, 'mm-flechas', fc(flechas)));
  medir('ae.fijar:mm-flechas3d', () => fijar(map, 'mm-flechas3d', fc(RUTAS_PLANAS() ? [] : flechas3d)));
  // Láminas antes/después (scripts/lamina-rutas.mjs): window.__rutasPlanas apaga el volumen nuevo.
  for (const id of ['mm-rutas-filo', 'mm-rutas-avance']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', RUTAS_PLANAS() ? 'none' : 'visible');
  medir('ae.apartarFichas', () => apartarFichas(fichasColumna));
  const guias: GeoJSON.Feature[] = [];
  medir('ae.encajarRotulos', () => encajarRotulos(map, p, t, textos, pins, guias));
  if (map.getSource('mm-guias')) medir('ae.fijar:mm-guias', () => fijar(map, 'mm-guias', fc(guias)));
  medir('ae.fijar:mm-pins', () => fijar(map, 'mm-pins', fc(pins)));
  medir('ae.fijar:mm-textos', () => fijar(map, 'mm-textos', fc(textos)));
  medir('ae.avanzarReloj', () => avanzarReloj(map, p, t));
  // Antes que las ciudades: ellas miran dónde van este plano los nombres de la historia.
  medir('ae.fijarCapaVecinos', () => fijarCapaVecinos(map, p));
  if (p.estilo === 'hiperreal') medir('ae.paisesHiperreal', () => actualizarPaisesHiperreal(map));
  medir('ae.rotulosExtra', () => rotulosExtra(map, p, t));
  medir('ae.ciudadesTapadas', () => ciudadesTapadas(map, p, textos, pins, t));
  medir('ae.lugaresTapados', () => lugaresTapados(map, p, textos, pins, t));
  if (map.getSource('mm-ataques')) medir('ae.fijar:mm-ataques', () => fijar(map, 'mm-ataques', fc(ataques)));
  if (map.getSource('mm-moviles')) medir('ae.fijar:mm-moviles', () => fijar(map, 'mm-moviles', fc(moviles)));
  // Decorado de batalla (H fase 2, octava tanda): árboles y casas sobre el relieve, solo con el estilo videojuego y
  // apartado de unidades y rótulos (sus posiciones).
  if (p.estilo === 'videojuego' || map.getLayer('mm-decorado')) {
    const apartar: Array<[number, number]> = modelos.map((d) => [d.en[0], d.en[1]]);
    for (const f of [...pins, ...textos]) if (f.geometry?.type === 'Point') apartar.push(f.geometry.coordinates.slice(0, 2) as [number, number]);
    medir('ae.fijarDecorado', () => fijarDecorado(map, p.estilo === 'videojuego', apartar));
  }
  if (p.estilo === 'videojuego' || map.getLayer('mm-multitud')) medir('ae.fijarMultitud', () => fijarMultitud(map, p.estilo === 'videojuego', modelos, t));
  // Tejados de la región del encuadre en los edificios de la foto y de los planos (src/ciudad2d.ts).
  {
    const c = map.getCenter();
    actualizarTejadosRegion(map, c.lng, c.lat);
    // Y en Tierra, el velo de los usos del plano en un desierto, con el color de su casco (src/ciudad2d.ts, src/desierto-region.ts).
    if (p.estilo === 'tierra') actualizarPlanoDesierto(map, c.lng, c.lat, desiertoRegion(c.lng, c.lat));
  }
  {
    // Hora dorada de las piezas 3D (src/luz-piezas3d.ts): sol cálido, cielo frío y máscara para la película del mapa.
    const sol = solMapa(p.opciones, map.getCenter().lat);
    const peli = p.opciones.pelicula !== false && !!peliculaDe(p.estilo, sol.calidez);
    // Con película, las llamas marcan su emisión (blancos fílmicos, src/luz-piezas3d.ts) aunque no sea hora dorada.
    fijarSolPiezas(sol, peli && kDorada(sol.calidez) > 0, p.opciones, ESTILOS_FOTO.includes(p.estilo), peli, esNoche(p.estilo));
  }
  if (map.getSource('mm-pins')) medir('ae.fijarModelos', () => fijarModelos(map, modelos, t, p.estilo === 'videojuego' ? 'videojuego' : 'estudio'));
  if (map.getSource('mm-pins')) medir('ae.fijarAtaques', () => fijarAtaques(map, ataques3d, t));
  // Monumentos 3D de la ciudad real (solo si el estilo lleva ciudad 3D; src/hitos3d.ts).
  medir('ae.fijarEdificios3d', () => fijarEdificios3d(map)); // edificios a escala de calle, antes que árboles y monumentos
  medir('ae.fijarArboles', () => fijarArboles(map)); // antes que los monumentos: ellos van encima
  medir('ae.fijarVida', () => fijarVida(map, t));
  // Agua viva del estilo hiperreal (src/agua-viva.ts): el oleaje avanza solo con el tiempo del vídeo.
  // Hiperreal: agua fotorrealista; estilos gráficos: mar de cartografía (isobatas y tono de imprenta). Sin trama repetida.
  medir('ae.fijarAgua', () => fijarAgua(map, !['noche', 'luces', 'noche-dramatica'].includes(p.estilo), t, solMapa(p.opciones, map.getCenter().lat),
    // Tierra (23-11): a escala de calle es foto, con el agua fiel del satélite (Nuuk z17 era el azul de atlas del plano, luz 0,26).
    !['hiperreal', 'satelite', 'tierra'].includes(p.estilo), p.estilo === 'satelite' || p.estilo === 'tierra', p.estilo === 'tierra')); // tráfico, calzada, agua… (src/ciudad-vida3d.ts), con el tiempo del vídeo
  // Costa viva a escala de ciudad (src/costa-viva.ts): espuma, someras→profundas, brillo y arena mojada en todos los estilos.
  // De noche no (23-11, encargo noche-luz-iss): la espuma, la tinta somera y el brillo son luz del día; con la luna y la cámara
  // expuesta para las luces el agua junto a la orilla es oscura (ISS035-E-8056), y en noche dramática a z12 la costa salía
  // como un filete gris azulado con halo a lo largo de los ríos.
  medir('ae.fijarCosta', () => fijarCosta(map, p.opciones.costaViva !== false && !esNoche(p.estilo), t, p.estilo, solMapa(p.opciones, map.getCenter().lat)));
  medir('ae.fijarHitos', () => fijarHitos(map));
  medir('ae.podarFichas2d', () => podarFichas2d(map, fichasEnUso));
  if (map.getSource('mm-foco')) medir('ae.fijar:mm-foco', () => fijar(map, 'mm-foco', fc(focos)));
  if (map.getSource('mm-apagones')) medir('ae.fijar:mm-apagones', () => fijar(map, 'mm-apagones', fc(apagones)));
  if (map.getSource('mm-tramas')) medir('ae.fijar:mm-tramas', () => fijar(map, 'mm-tramas', fc(tramas)));
  if (map.getSource('mm-carriles')) medir('ae.fijar:mm-carriles', () => fijar(map, 'mm-carriles', fc(carriles)));
  medir('ae.rotulosDeLaHistoria', () => rotulosDeLaHistoria(map, p, t));
  if (p.estilo === 'hiperreal') medir('ae.ciudadesDentro', () => ciudadesDentroDelCuadro(map));
  medir('ae.reservarCredito', () => reservarCredito(map, conCreditosEpocas(p)));
  // Capas temáticas del catálogo (ríos, población, comercio…): cada una con sus capas propias (src/tematicas.ts).
  medir('ae.aplicarTematicas', () => aplicarTematicas(map, p, t, geometrias));
  medir('ae.fijar:mm-territorios', () => fijar(map, 'mm-territorios', fc(territorios)));
  // Épocas y frentes con datos (src/epocas.ts): fronteras de otro año, territorios, frentes por fechas, Ucrania con Crimea.
  medir('ae.aplicarEpocas', () => aplicarEpocas(map, p, t, {barrido: barridoGeo, geometrias, oscurecer,
    // Y los lugares de la pieza (chinchetas con su nombre, anclas de tarjetas con su ciudad): «RSS DE UCRANIA» quedaba
    // cortado bajo la chincheta de Yalta.
    paneles: () => [...[...panelesOverlay.values()].filter((x) => Math.abs(x.t - t) < 0.5).map((x) => x.caja),
      ...p.elementos.flatMap((x) => {
        if (x.oculto || !(x.tipo === 'pin' || x.tipo === 'texto' || x.tipo === 'personaje') || !x.en) return [];
        const q = map.project(x.en as [number, number]);
        const [rx, ry] = x.tipo === 'personaje' ? [16, 12] : [55, 45];
        return [[q.x - rx, q.y - ry, q.x + rx, q.y + ry] as [number, number, number, number]];
      })]}));
  // Capa histórica (src/capa-historica.ts): estilo superpuesto, nombres/ocupados y el Paleolítico, sobre lo de las épocas.
  medir('ae.aplicarCapaHistorica', () => aplicarCapaHistorica(map, p, t));
  // Después de las épocas: con las capas de rótulos del año de este fotograma ya visibles. Antes miraba las del fotograma
  // anterior y, en una hoja (un pase por fotograma, saltando de época), «ÁFRICA» seguía bajo «ROMA EN SU APOGEO».
  medir('ae.rotulosAlBorde', () => rotulosAlBorde(map, p, t));
  medir('ae.fijar:mm-columnas', () => fijar(map, 'mm-columnas', fc(columnas)));

  // Países: feature-state, sin reescribir la geometría (que pesa varios MB).
  const aPaises = performance.now();
  const previos = paisesActivos.get(map) ?? new Set<string>();
  // Los lagos del país (promoteId iso) reciben el mismo color: en el atlas se tiñen con él (estilos.ts).
  const lagos = Boolean(map.getSource('ne-lagos'));
  for (const iso of previos) {
    if (!estadoPaises.has(iso)) {
      map.setFeatureState({source: 'ne-paises', id: iso}, {op: 0, opBorde: 0});
      for (const f of ['ne-etiquetas', 'mm-etiquetas-extra']) if (map.getSource(f)) map.setFeatureState({source: f, id: iso}, {oscuro: false});
      if (lagos) map.setFeatureState({source: 'ne-lagos', id: iso}, {op: 0});
    }
  }
  for (const [iso, s] of estadoPaises) {
    map.setFeatureState({source: 'ne-paises', id: iso}, {color: s.color, op: s.op, borde: oscurecer(s.color, 0.8), opBorde: s.opBorde});
    // Relleno oscuro (gris neutro, verde): el nombre del país va en crema; en negro al 56 % no se leía (ITALIA en Córcega).
    const oscuro = s.op > 0.5 && luminancia(s.color) < 0.6;
    for (const f of ['ne-etiquetas', 'mm-etiquetas-extra']) if (map.getSource(f)) map.setFeatureState({source: f, id: iso}, {oscuro});
    if (lagos) map.setFeatureState({source: 'ne-lagos', id: iso}, {color: s.color, op: s.op});
  }
  paisesActivos.set(map, new Set(estadoPaises.keys()));
  anotar('ae.featureStatePaises', performance.now() - aPaises);
};

/** Luminancia percibida (0–1) de un color #RRGGBB. */
const luminancia = (hex: string) => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  if (Number.isNaN(n)) return 1;
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};

export const olvidarEstado = (map: MapLibre) => {
  paisesActivos.delete(map);
  bordesPrevios.delete(map);
  relojes.delete(map);
  tapadasPrevias.delete(map);
  extrasCache.delete(map);
  // Las decisiones por plano también: con el estilo nuevo (otra escala de rótulos, otro proyecto con el mismo plano) se
  // reutilizaban, y las capas de época renacen sin el filtro de variantes («URSS» dos veces hasta el siguiente plano).
  vecinosCache.delete(map);
  epocaPlanoCache.delete(map);
  ciudadesPlanoCache.delete(map);
  olvidarTematicas(map);
};

/** Mezcla el color con negro: borde del país resaltado, como la tinta del canto. */
/** Mezcla un color con blanco (k = 0 igual, 1 blanco). */
export const aclarar = (hex: string, k: number) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * k));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

export const oscurecer = (hex: string, k: number) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * (1 - k)));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

/**
 * ¿Hay un relleno oscuro o saturado (luminancia < 0,7, opaco) bajo este punto? País o territorio de la historia, o
 * entidad de una época. Se lee del mapa ya pintado (feature-state del relleno), no del píxel.
 */
const fondoOscuro = (map: MapLibre, en: [number, number]) => {
  const capas = ['mm-territorio', 'mm-pais-relleno', ...(map.getStyle()?.layers ?? []).map((l) => l.id).filter((id) => /^mm-epoca-.*-relleno$/.test(id))]
    .filter((id) => map.getLayer(id));
  if (!capas.length) return false;
  let fs: ReturnType<MapLibre['queryRenderedFeatures']>;
  try {
    fs = map.queryRenderedFeatures(map.project(en), {layers: capas});
  } catch {
    return false;
  }
  for (const f of fs) {
    const st = (f.state ?? {}) as {color?: string; op?: number};
    const color = st.color ?? (f.properties?.color as string | undefined);
    const o = st.op ?? Number(f.properties?.op ?? 0);
    if (color && o > 0.5) return luminanciaHex(color) < 0.7;
  }
  return false;
};

const haloPara = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 'rgba(0,0,0,0.6)';
  const n = parseInt(m[1], 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.85)';
};

export const borrador = (map: MapLibre, puntos: [number, number][]) => {
  const feats: GeoJSON.Feature[] = puntos.map((pt) => ({type: 'Feature', properties: {}, geometry: {type: 'Point', coordinates: pt}}));
  if (puntos.length > 1) feats.push({type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: puntos}});
  fijar(map, 'mm-borrador', fc(feats));
};

/**
 * Cabeza de flecha 3D de una ruta: punta en cuña con muesca trasera (no un triángulo plano), medida en píxeles del
 * grosor de la ruta y pasada a metros al zoom actual, extruida con canto (fill-extrusion de mm-flechas3d): se ve en
 * perspectiva al inclinar la cámara, recibe la luz del mapa y su sombra (mm-flechas3d-sombra) cae sobre el relieve.
 */
const RUTAS_PLANAS = () => Boolean((globalThis as {__rutasPlanas?: boolean}).__rutasPlanas);

export const cabezaFlecha3d = (en: [number, number], rumbo: number, grosor: number, zoom: number, color: string, op: number): GeoJSON.Feature => {
  const mpp = (40075016.686 * Math.cos((en[1] * Math.PI) / 180)) / (512 * 2 ** zoom); // metros por píxel
  const L = grosor * 3.4 * mpp, W = grosor * 2.8 * mpp;
  const r = (rumbo * Math.PI) / 180;
  const fx = Math.sin(r), fy = Math.cos(r); // adelante (este, norte)
  const px = fy, py = -fx; // derecha
  const m2g = (dx: number, dy: number): [number, number] =>
    [en[0] + dx / (111320 * Math.cos((en[1] * Math.PI) / 180)), en[1] + dy / 110540];
  const pt = (a: number, b: number) => m2g(fx * a + px * b, fy * a + py * b);
  const anillo = [pt(L * 0.55, 0), pt(-L * 0.45, W / 2), pt(-L * 0.22, 0), pt(-L * 0.45, -W / 2), pt(L * 0.55, 0)];
  return {type: 'Feature', properties: {color: oscurecer(color, 0.05), op, altura: grosor * 0.9 * mpp},
    geometry: {type: 'Polygon', coordinates: [anillo]}};
};
