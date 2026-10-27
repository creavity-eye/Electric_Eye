// Tarjeta de personaje (ElemPersonaje): un líder presentado sobre el mapa como en los documentales, anclado a su
// capital o a una ciudad con una línea fina. Retrato redondo (foto libre de Wikimedia Commons o silueta neutra), nombre
// en Oswald, cargo en Inter, años en el color de acento con la banderita del país.
//
// Entrada por fases desde que aparece (s = segundos): el punto del ancla late (0–0,35 s), la línea se traza (0,1–0,5),
// la tarjeta se despliega de lado (0,3–0,75), el retrato crece (0,4–0,85) y los textos suben uno tras otro (0,55–1,1).
// Salida: se recoge hacia el ancla con el fundido. Lo pinta src/overlay.ts en la vista previa y en cada fotograma.

import {banderaDeEpoca, dibujarBandera, hayBandera} from './banderas';
import {imagenCargada} from './capas';
// La tarjeta es un rótulo: el cargo empieza en mayúscula («primer ministro…» del catálogo → «Primer ministro…»).
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
import {aniosEnIngles, cargoEnEspanol, cargoEnIngles} from '../servidor/personajes.mjs';
import {nombreEnDeQid} from './personajes-catalogo';
import type {ElemPersonaje} from './proyecto';

const SANS = '"Inter", "Helvetica Neue", Arial, sans-serif';
const TITULAR = '"Oswald", "Bebas Neue", Impact, sans-serif';
const PAPEL = 'rgba(16,18,22,0.93)';
const TINTA = '#F4F1EA';
const TINTA_2 = '#C9C5BC';

const tramo = (s: number, a: number, b: number) => {
  const x = Math.min(1, Math.max(0, (s - a) / (b - a)));
  return 1 - Math.pow(1 - x, 3);
};

/** Zona donde puede ir la tarjeta (px del lienzo): en vertical, la zona segura de Reels/TikTok (docs/APRENDIZAJES.md, regla 5). */
const zonaTarjeta = (w: number, h: number, u: number) => (h > w
  ? {x0: 40 * u, x1: w - 40 * u, y0: 230 * u, y1: h - 390 * u, botonesX: 780 * u, botonesY: 840 * u}
  : {x0: 48 * u, x1: w - 48 * u, y0: 70 * u, y1: h - 76 * u, botonesX: Infinity, botonesY: Infinity});

const partir = (ctx: CanvasRenderingContext2D, texto: string, max: number, lineas: number) => {
  const palabras = texto.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let l = '';
  for (const p of palabras) {
    const prueba = l ? `${l} ${p}` : p;
    if (ctx.measureText(prueba).width <= max || !l) l = prueba;
    else {
      out.push(l);
      l = p;
    }
  }
  if (l) out.push(l);
  if (out.length > lineas) {
    const resto = out.slice(lineas - 1).join(' ');
    out.length = lineas - 1;
    let r = resto;
    while (r.length > 3 && ctx.measureText(`${r}…`).width > max) r = r.slice(0, -1);
    out.push(`${r.trimEnd()}…`);
  }
  return out;
};

/** Silueta neutra de busto (sin retrato libre): nunca una cara inventada. */
const silueta = (c: CanvasRenderingContext2D, cx: number, cy: number, r: number) => {
  c.fillStyle = '#3B4048';
  c.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  c.fillStyle = '#868C95';
  c.beginPath();
  c.arc(cx, cy - r * 0.2, r * 0.36, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.ellipse(cx, cy + r * 0.78, r * 0.72, r * 0.6, 0, Math.PI, 0);
  c.fill();
};

/** Aviso en el sitio del retrato: la tarjeta promete una foto (imagen o crédito) y no se ha podido cargar. */
export const TEXTO_FOTO_NO_CARGADA = {es: ['FOTO NO', 'CARGADA'], en: ['PHOTO NOT', 'LOADED']} as const;
const fotoNoCargada = (c: CanvasRenderingContext2D, cx: number, cy: number, r: number, idioma: 'es' | 'en') => {
  c.fillStyle = '#B3261E';
  c.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  c.fillStyle = '#FFFFFF';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `700 ${Math.round(r * 0.62)}px Inter, sans-serif`;
  c.fillText('!', cx, cy - r * 0.42);
  c.font = `700 ${Math.round(r * 0.2)}px Inter, sans-serif`;
  const [l1, l2] = TEXTO_FOTO_NO_CARGADA[idioma];
  c.fillText(l1, cx, cy + r * 0.12);
  c.fillText(l2, cx, cy + r * 0.38);
};

/** Retrato recortado en cuadrado: el tercio de arriba de una foto vertical (donde va la cara en un retrato oficial). */
const retrato = (c: CanvasRenderingContext2D, img: HTMLImageElement, cx: number, cy: number, r: number) => {
  const lado = Math.min(img.width, img.height);
  const sx = (img.width - lado) / 2;
  const sy = img.height > img.width ? (img.height - lado) * 0.15 : 0;
  c.drawImage(img, sx, sy, lado, lado, cx - r, cy - r, 2 * r, 2 * r);
};

export type DibujoPersonaje = {caja: [number, number, number, number]; textos: string[]};

/**
 * Textos de la tarjeta en el idioma del vídeo (opciones.idioma). En inglés: el nombre inglés de Wikidata (guardado en la
 * tarjeta o, en una tarjeta antigua, buscado por su Q-id en el catálogo), el cargo con su forma inglesa estándar y los
 * años con «and» / «since». En español, el cargo que Wikidata solo tenía en inglés pasa a su forma española.
 */
export const textosPersonaje = (e: ElemPersonaje, idioma: 'es' | 'en' = 'es') => idioma === 'en'
  ? {persona: e.personaEn || (e.qid ? nombreEnDeQid(e.qid, e.persona) : null) || e.persona,
    cargo: e.cargo ? cargoEnIngles(e.cargo) ?? e.cargo : '', anios: aniosEnIngles(e.anios)}
  : {persona: e.persona, cargo: e.cargo ? mayuscula(cargoEnEspanol(e.cargo)) : '', anios: e.anios};

/**
 * Pinta la tarjeta. `ancla`: el punto del mapa en px (o null si no tiene o está fuera de cuadro); `s`: segundos desde que
 * aparece; `salida`: 1 entera, 0 recogida (el fundido de salida). Devuelve la caja que ocupa (px) o null si no se ve.
 */
export const pintarPersonaje = (ctx: CanvasRenderingContext2D, w: number, h: number, u: number, e: ElemPersonaje,
  s: number, salida: number, ancla: [number, number] | null, acento: string, idioma: 'es' | 'en' = 'es',
  ocupadas: [number, number, number, number][] = [], fotoEsperada = false): DibujoPersonaje | null => {
  if (s < 0 || salida <= 0) return null;
  const tx0 = textosPersonaje(e, idioma);
  const color = e.color || acento;
  const vertical = h > w;
  const z = zonaTarjeta(w, h, u);
  // Medidas a 1080 de lado corto.
  const R = 74 * u; // radio del retrato
  const alto = 172 * u;
  const pad = 22 * u;
  const xTexto = 2 * R + 2 * pad + 6 * u; // desde el borde izquierdo de la tarjeta
  const anchoMax = Math.min(vertical ? z.x1 - z.x0 : 640 * u, z.x1 - z.x0);
  const anchoTextoMax = anchoMax - xTexto - pad;

  // Textos y su ancho (el nombre se encoge hasta caber en una línea).
  const nombre = tx0.persona.toLocaleUpperCase(idioma);
  let tamNombre = 46 * u;
  ctx.save();
  ctx.font = `700 ${tamNombre}px ${TITULAR}`;
  ctx.letterSpacing = `${1 * u}px`;
  while (ctx.measureText(nombre).width > anchoTextoMax && tamNombre > 26 * u) {
    tamNombre -= 2 * u;
    ctx.font = `700 ${tamNombre}px ${TITULAR}`;
  }
  const anchoNombre = ctx.measureText(nombre).width;
  ctx.letterSpacing = '0px';
  const tamCargo = 22 * u;
  ctx.font = `600 ${tamCargo}px ${SANS}`;
  const lineasCargo = tx0.cargo ? partir(ctx, tx0.cargo, anchoTextoMax, 2) : [];
  const anchoCargo = Math.max(0, ...lineasCargo.map((l) => ctx.measureText(l).width));
  const tamAnios = 28 * u;
  ctx.font = `500 ${tamAnios}px ${TITULAR}`;
  // La bandera de los años de la tarjeta (el último año del mandato: «1941–1946» → 1946).
  const anioTarjeta = Number((String(e.anios ?? '').match(/\d{3,4}/g) ?? []).pop() ?? NaN);
  const isoBandera = banderaDeEpoca(e.pais, Number.isFinite(anioTarjeta) ? anioTarjeta : null);
  const bandera = hayBandera(isoBandera);
  const anchoAnios = ctx.measureText(tx0.anios).width + (bandera ? 34 * u : 0);
  ctx.restore();
  const ancho = Math.min(anchoMax, Math.max(380 * u, xTexto + Math.max(anchoNombre, anchoCargo, anchoAnios) + pad + 8 * u));
  const altoT = alto + (lineasCargo.length > 1 ? tamCargo * 1.25 : 0);

  // Sitio: al lado del ancla, hacia el centro del cuadro, un poco por encima; dentro de la zona segura y sin tapar el ancla.
  let x: number;
  let y: number;
  let derecha = e.lado === 'derecha' || (e.lado !== 'izquierda' && (!ancla || ancla[0] < w * 0.55));
  if (ancla) {
    x = derecha ? ancla[0] + 64 * u : ancla[0] - 64 * u - ancho;
    y = ancla[1] - altoT - 46 * u;
  } else {
    x = z.x0 + 20 * u;
    y = z.y1 - altoT - 60 * u;
  }
  const encajar = () => {
    x = Math.min(z.x1 - ancho, Math.max(z.x0, x));
    y = Math.min(z.y1 - altoT, Math.max(z.y0, y));
    // Columna de botones de Reels/TikTok (x ≥ 780 desde y 840, de 1080): nada de texto ahí.
    if (y + altoT > z.botonesY && x + ancho > z.botonesX) x = Math.max(z.x0, z.botonesX - ancho);
  };
  encajar();
  if (ancla) {
    const tapa = (yy: number) => ancla[0] > x - 14 * u && ancla[0] < x + ancho + 14 * u && ancla[1] > yy - 14 * u && ancla[1] < yy + altoT + 14 * u;
    if (tapa(y)) {
      y = ancla[1] + 46 * u;
      encajar();
    }
    if (tapa(y)) {
      x = derecha ? ancla[0] - 64 * u - ancho : ancla[0] + 64 * u;
      encajar();
    }
  }
  // Varias tarjetas a la vez (Yalta: tres líderes): ninguna tapa a otra ya pintada. Se prueban los cuatro sitios junto al
  // ancla y, si ninguno vale, se baja (o sube) la tarjeta hasta dejar libre la que estorba.
  if (ocupadas.length) {
    const m = 12 * u;
    const choca = (xx: number, yy: number) => ocupadas.find(([a0, b0, a1, b1]) =>
      xx < a1 + m && xx + ancho > a0 - m && yy < b1 + m && yy + altoT > b0 - m);
    const tapaAncla = (xx: number, yy: number) => !!ancla && ancla[0] > xx - 14 * u && ancla[0] < xx + ancho + 14 * u &&
      ancla[1] > yy - 14 * u && ancla[1] < yy + altoT + 14 * u;
    if (choca(x, y)) {
      const cands: [number, number][] = ancla ? [
        [ancla[0] + 64 * u, ancla[1] - altoT - 46 * u], [ancla[0] - 64 * u - ancho, ancla[1] - altoT - 46 * u],
        [ancla[0] + 64 * u, ancla[1] + 46 * u], [ancla[0] - 64 * u - ancho, ancla[1] + 46 * u]] : [];
      let hecho = false;
      for (const [cx, cy] of cands) {
        x = cx; y = cy; encajar();
        if (!choca(x, y) && !tapaAncla(x, y)) { hecho = true; break; }
      }
      if (!hecho) {
        x = cands[0]?.[0] ?? x; y = cands[0]?.[1] ?? y; encajar();
        for (let i = 0; i < 6; i++) {
          const c = choca(x, y);
          if (!c) break;
          const abajo = c[3] + m;
          y = abajo + altoT <= z.y1 ? abajo : c[1] - m - altoT;
          encajar();
        }
      }
    }
  }

  // La línea sale del borde que mira al ancla, también cuando la tarjeta se ha movido al otro lado.
  if (ancla) derecha = x + ancho / 2 > ancla[0];

  // Fases de entrada y salida.
  const kPunto = tramo(s, 0, 0.35);
  const kLinea = tramo(s, 0.1, 0.5);
  const kPanel = tramo(s, 0.3, 0.75) * salida;
  const kFoto = tramo(s, 0.4, 0.85);
  const kNombre = tramo(s, 0.55, 0.9);
  const kCargo = tramo(s, 0.65, 1.0);
  const kAnios = tramo(s, 0.75, 1.1);
  const a = Math.min(1, salida * 1.2);

  ctx.save();
  ctx.globalAlpha = a;
  // Punto del ancla y línea hasta la tarjeta (codo: sale en horizontal del borde de la tarjeta).
  const bordeX = derecha ? x : x + ancho;
  const cyT = y + altoT / 2;
  if (ancla) {
    const [ax, ay] = ancla;
    const codoX = bordeX + (derecha ? -26 * u : 26 * u);
    const tramos: [number, number][] = [[ax, ay], [codoX, cyT], [bordeX, cyT]];
    const largo = Math.hypot(codoX - ax, cyT - ay) + Math.abs(bordeX - codoX);
    let queda = largo * kLinea * salida;
    ctx.strokeStyle = TINTA;
    ctx.lineWidth = 2.4 * u;
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 4 * u;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    for (let i = 1; i < tramos.length && queda > 0; i++) {
      const [x0, y0] = tramos[i - 1];
      const [x1, y1] = tramos[i];
      const l = Math.hypot(x1 - x0, y1 - y0);
      const f = Math.min(1, queda / Math.max(l, 1e-6));
      ctx.lineTo(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f);
      queda -= l;
    }
    ctx.stroke();
    // Onda que sale del punto al entrar.
    if (s < 1.2) {
      const o = tramo(s, 0, 1.2);
      ctx.strokeStyle = color;
      ctx.globalAlpha = a * (1 - o) * 0.9;
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      ctx.arc(ax, ay, (8 + 26 * o) * u, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = a;
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ax, ay, 7.5 * u * kPunto, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.6 * u;
    ctx.strokeStyle = TINTA;
    ctx.stroke();
  }
  ctx.shadowColor = 'transparent';

  if (kPanel <= 0.001) {
    ctx.restore();
    return {caja: [x, y, x + ancho, y + altoT], textos: []};
  }
  // Tarjeta: se despliega desde el lado del ancla.
  const anchoVisible = ancho * kPanel;
  const x0 = derecha ? x : x + ancho - anchoVisible;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x0, y, anchoVisible, altoT, 14 * u);
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 26 * u;
  ctx.shadowOffsetY = 8 * u;
  ctx.fillStyle = PAPEL;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.clip();
  // Filete de color a la izquierda.
  ctx.fillStyle = color;
  ctx.fillRect(x0, y, 6 * u, altoT);

  // Retrato redondo con aro claro.
  const cx = x + pad + 6 * u + R;
  const cy = y + altoT / 2;
  const r = R * (0.6 + 0.4 * kFoto);
  if (kFoto > 0) {
    ctx.save();
    ctx.globalAlpha = a * kFoto;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.save();
    ctx.clip();
    const img = e.imagen ? imagenCargada(e.imagen) : undefined;
    if (img) retrato(ctx, img, cx, cy, r);
    // Con foto guardada o con su crédito en la fuente, la silueta mentiría («Photo of Joseph Stalin» sobre una silueta):
    // si la foto no está cargada, aviso visible en rojo, nunca silueta.
    else if (e.imagen || e.credito || fotoEsperada) fotoNoCargada(ctx, cx, cy, r, idioma);
    else silueta(ctx, cx, cy, r);
    ctx.restore();
    ctx.lineWidth = 4 * u;
    ctx.strokeStyle = TINTA;
    ctx.stroke();
    ctx.restore();
  }

  // Textos.
  const tx = x + xTexto;
  const textos: string[] = [];
  let yy = y + pad + 4 * u;
  const subir = (k: number) => (1 - k) * 14 * u;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  if (kNombre > 0) {
    ctx.globalAlpha = a * kNombre;
    ctx.font = `700 ${tamNombre}px ${TITULAR}`;
    ctx.letterSpacing = `${1 * u}px`;
    ctx.fillStyle = TINTA;
    ctx.fillText(nombre, tx, yy + subir(kNombre) + (46 * u - tamNombre) * 0.5);
    ctx.letterSpacing = '0px';
    textos.push(tx0.persona);
  }
  yy += 46 * u * 1.18;
  if (kCargo > 0 && lineasCargo.length) {
    ctx.globalAlpha = a * kCargo;
    ctx.font = `600 ${tamCargo}px ${SANS}`;
    ctx.fillStyle = TINTA_2;
    lineasCargo.forEach((l, i) => ctx.fillText(l, tx, yy + subir(kCargo) + i * tamCargo * 1.25));
    textos.push(tx0.cargo);
  }
  yy += tamCargo * 1.25 * Math.max(1, lineasCargo.length) + 10 * u;
  if (kAnios > 0 && tx0.anios) {
    ctx.globalAlpha = a * kAnios;
    let ax = tx;
    if (bandera) {
      dibujarBandera(ctx, isoBandera!, tx + 12 * u, yy + subir(kAnios) + tamAnios * 0.62, 13 * u);
      ax += 34 * u;
    }
    ctx.font = `500 ${tamAnios}px ${TITULAR}`;
    ctx.fillStyle = color;
    ctx.fillText(tx0.anios, ax, yy + subir(kAnios));
    textos.push(tx0.anios);
  }
  ctx.restore();
  ctx.restore();
  return {caja: [x, y, x + ancho, y + altoT], textos};
};
