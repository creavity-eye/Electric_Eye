// Subtítulos (K, Fase 2 de electric_quick_Videos): de la narración del guion (`p.narracion` [{desde, hasta, texto}]) o,
// sin ella, de los textos de pantalla de cada plano (títulos y cartelas con sus tiempos), saca subtítulos .srt y .vtt
// sincronizados con los planos y, si se pide, los deja en el proyecto (`p.subtitulos`) para quemarlos en el render
// (src/overlay.ts, pintarSubtitulos). Módulo puro (sin node:fs): lo usan la herramienta MCP `subtitulos` y el lote.
//
// Reglas (norma habitual de subtitulado, p. ej. la guía de Netflix y la UNE 153010, que se resumen así):
// - cada línea ≤ 42 caracteres y como mucho 2 líneas por subtítulo; corte de línea equilibrado y nunca tras un artículo,
//   preposición o conjunción («de», «la», «y», «the», «of», «and»…);
// - cada subtítulo dura al menos 1 s (MIN_S) y ninguno se solapa con el siguiente;
// - sincronía con los planos: un borde de subtítulo a menos de 0,3 s de un corte de cámara se lleva al corte (no se
//   «salta» de plano por unas décimas), y los tramos largos se reparten en bloques en proporción a su texto.
import {tramosDePlanos} from './lectura.mjs';

export const MAX_LINEA = 42;
export const MAX_LINEAS = 2;
export const MIN_S = 1;
const IMAN_CORTE = 0.3;

// Palabras con las que no debe acabar la primera línea (se quedarían colgando de la segunda).
const DEBILES = new Set(('de del la las el los lo un una unos unas y e o u ni que a al en con por para sin sobre su sus se ' +
  'the a an of and or to in on at for with from by as its his her their is').split(' '));

const limpiar = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/\s*·\s*/g, '. ').replace(/\.\.\s/g, '. ').trim();

/** Parte una palabra más larga que la línea (raro: URLs, cifras pegadas). */
const trocear = (palabras) => palabras.flatMap((w) => {
  const out = [];
  for (let i = 0; i < w.length; i += MAX_LINEA) out.push(w.slice(i, i + MAX_LINEA));
  return out;
});

/**
 * Corta un texto que cabe en 2 líneas en las líneas más equilibradas posibles (≤ 42 cada una), evitando acabar la
 * primera en palabra débil y premiando cortar tras puntuación. null si no cabe en 2 líneas.
 */
export const partirLineas = (texto) => {
  const t = limpiar(texto);
  if (t.length <= MAX_LINEA) return [t];
  const w = t.split(' ');
  let mejor = null;
  for (let i = 1; i < w.length; i++) {
    const a = w.slice(0, i).join(' '), b = w.slice(i).join(' ');
    if (a.length > MAX_LINEA || b.length > MAX_LINEA) continue;
    let coste = Math.abs(a.length - b.length);
    if (DEBILES.has(w[i - 1].toLowerCase())) coste += 30;
    if (/[,.;:!?)]$/.test(w[i - 1])) coste -= 12;
    if (!mejor || coste < mejor.coste) mejor = {coste, lineas: [a, b]};
  }
  return mejor?.lineas ?? null;
};

/** Reparte un texto en bloques de ≤ 2 líneas de ≤ 42 caracteres (por frases primero; dentro, palabras de forma voraz). */
export const bloquesDeTexto = (texto) => {
  const frases = limpiar(texto).split(/(?<=[.!?;:])\s+/).filter(Boolean);
  const bloques = [];
  for (const f of frases) {
    let actual = [];
    for (const pal of trocear(f.split(' '))) {
      const prueba = [...actual, pal];
      if (actual.length && !partirLineas(prueba.join(' '))) {
        bloques.push(partirLineas(actual.join(' ')));
        actual = [pal];
      } else actual = prueba;
    }
    if (actual.length) bloques.push(partirLineas(actual.join(' ')));
  }
  // Una frase muy corta suelta (≤ 12 caracteres) se une a la anterior si caben juntas: menos parpadeo.
  for (let i = bloques.length - 1; i > 0; i--) {
    const j = partirLineas([...bloques[i - 1], ...bloques[i]].join(' '));
    if (Math.min(bloques[i].join(' ').length, bloques[i - 1].join(' ').length) <= 12 && j) bloques.splice(i - 1, 2, j);
  }
  return bloques;
};

/** Idioma del proyecto: 'en' si está en inglés (opciones.idioma), si no 'es'. */
export const idiomaDe = (p) => (p?.opciones?.idioma === 'en' || p?.idioma === 'en' ? 'en' : 'es');

/** Tramos de texto de los que salen los subtítulos: la narración del guion o, sin ella, los textos de pantalla. */
export const tramosDeTexto = (p) => {
  const dur = p.duracion ?? 60;
  const narr = (Array.isArray(p.narracion) ? p.narracion : []).filter((x) => x?.texto && String(x.texto).trim());
  const fuente = narr.length ? narr.map((x) => ({desde: x.desde ?? 0, hasta: x.hasta ?? dur, texto: x.texto}))
    : (p.elementos ?? []).filter((e) => !e.oculto && (e.tipo === 'titulo' || e.tipo === 'texto') && (e.texto || '').trim())
      .map((e) => ({desde: e.desde ?? 0, hasta: e.hasta ?? dur,
        texto: [e.texto, e.tipo === 'titulo' ? e.subtitulo : ''].filter(Boolean).join('. ')}));
  return fuente.map((x) => ({...x, desde: Math.max(0, Math.min(dur, +x.desde)), hasta: Math.max(0, Math.min(dur, +x.hasta))}))
    .filter((x) => x.hasta > x.desde).sort((a, b) => a.desde - b.desde);
};

const r3 = (x) => Math.round(x * 1000) / 1000;

/**
 * Subtítulos del proyecto: [{desde, hasta, lineas: [≤ 2 de ≤ 42], arriba?}]. `arriba: true` cuando un título de abajo
 * del proyecto está en pantalla (el subtítulo sube para no taparlo; src/overlay.ts lo coloca).
 */
export const generarSubtitulos = (p) => {
  const dur = p.duracion ?? 60;
  const cortes = tramosDePlanos(p).slice(1).map((x) => x.desde);
  let cues = [];
  for (const tr of tramosDeTexto(p)) {
    const bloques = bloquesDeTexto(tr.texto);
    const total = bloques.reduce((s, b) => s + b.join(' ').length, 0) || 1;
    let t = tr.desde;
    const largo = Math.max(tr.hasta - tr.desde, bloques.length * MIN_S);
    for (const b of bloques) {
      const d = largo * (b.join(' ').length / total);
      cues.push({desde: t, hasta: t + d, lineas: b});
      t += d;
    }
  }
  // Imán de cortes: un borde cerca de un corte de cámara se lleva al corte.
  const iman = (x) => cortes.find((c) => Math.abs(c - x) <= IMAN_CORTE) ?? x;
  for (const c of cues) {
    const a = iman(c.desde), b = iman(c.hasta);
    if (b - a >= MIN_S) { c.desde = a; c.hasta = b; } else if (c.hasta - a >= MIN_S) c.desde = a; else if (b - c.desde >= MIN_S) c.hasta = b;
  }
  cues.sort((a, b) => a.desde - b.desde);
  // Sin solapes y con 1 s mínimo: hacia delante empujando el siguiente; luego hacia atrás si se pasa del final.
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i], sig = cues[i + 1];
    if (c.hasta - c.desde < MIN_S) c.hasta = c.desde + MIN_S;
    if (sig && sig.desde < c.hasta) {
      if (sig.desde - c.desde >= MIN_S) c.hasta = sig.desde;
      else sig.desde = c.hasta;
      if (sig.hasta - sig.desde < MIN_S) sig.hasta = sig.desde + MIN_S;
    }
  }
  for (let i = cues.length - 1; i >= 0; i--) {
    const c = cues[i], lim = i + 1 < cues.length ? cues[i + 1].desde : dur;
    if (c.hasta > lim) c.hasta = lim;
    if (c.hasta - c.desde < MIN_S) c.desde = c.hasta - MIN_S;
  }
  // Lo que no cabe al principio (vídeo con más texto que tiempo) se descarta antes que romper las reglas.
  cues = cues.filter((c) => c.desde >= 0 && c.hasta - c.desde >= MIN_S - 1e-6);
  const titulosAbajo = (p.elementos ?? []).filter((e) => !e.oculto && e.tipo === 'titulo' && e.posicion === 'abajo');
  return cues.map((c) => {
    const tapa = titulosAbajo.some((e) => (e.desde ?? 0) < c.hasta && (e.hasta ?? dur) > c.desde);
    return {desde: r3(c.desde), hasta: r3(c.hasta), lineas: c.lineas, ...(tapa ? {arriba: true} : {})};
  });
};

/** Problemas de un juego de subtítulos frente a las reglas (vacío = cumple). Lo usa la prueba de la puerta. */
export const revisarSubtitulos = (cues, dur = Infinity) => {
  const mal = [];
  cues.forEach((c, i) => {
    const n = `#${i + 1} «${c.lineas.join(' / ')}»`;
    if (c.lineas.length > MAX_LINEAS) mal.push(`${n}: ${c.lineas.length} líneas`);
    for (const l of c.lineas) if (l.length > MAX_LINEA) mal.push(`${n}: línea de ${l.length} caracteres`);
    if (c.hasta - c.desde < MIN_S - 1e-6) mal.push(`${n}: dura ${(c.hasta - c.desde).toFixed(2)} s`);
    if (c.desde < 0 || c.hasta > dur + 1e-6) mal.push(`${n}: fuera del vídeo`);
    if (i && c.desde < cues[i - 1].hasta - 1e-6) mal.push(`${n}: se solapa con el anterior`);
  });
  return mal;
};

const reloj = (s, sep) => {
  const ms = Math.round(s * 1000);
  const p2 = (x, n = 2) => String(x).padStart(n, '0');
  return `${p2(Math.floor(ms / 3600000))}:${p2(Math.floor(ms / 60000) % 60)}:${p2(Math.floor(ms / 1000) % 60)}${sep}${p2(ms % 1000, 3)}`;
};

export const aSRT = (cues) => cues.map((c, i) => `${i + 1}\n${reloj(c.desde, ',')} --> ${reloj(c.hasta, ',')}\n${c.lineas.join('\n')}\n`)
  .join('\n');

export const aVTT = (cues, idioma = 'es') => `WEBVTT\nLanguage: ${idioma}\n\n` + cues.map((c, i) =>
  `${i + 1}\n${reloj(c.desde, '.')} --> ${reloj(c.hasta, '.')}${c.arriba ? ' line:8%' : ''}\n${c.lineas.join('\n')}\n`).join('\n');

/**
 * Paso del lote (y de la herramienta MCP): devuelve {srt, vtt, cues, idioma, proyecto} y, con `quemar`, el proyecto
 * con `subtitulos` puesto para que el render los pinte (sin quemar, se quita lo que hubiera).
 */
export const subtitularProyecto = (p, {quemar = false} = {}) => {
  const cues = generarSubtitulos(p);
  const idioma = idiomaDe(p);
  const proyecto = {...p};
  if (quemar && cues.length) proyecto.subtitulos = {quemar: true, idioma, cues};
  else delete proyecto.subtitulos;
  return {cues, idioma, srt: aSRT(cues), vtt: aVTT(cues, idioma), proyecto, avisos: revisarSubtitulos(cues, p.duracion ?? 60)};
};
