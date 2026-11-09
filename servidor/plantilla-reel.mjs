// Plantilla de reel narrativo de 90 s (docs/REELS-CINE.md §4): gancho – contexto – desarrollo – giro – consecuencia –
// cierre. A partir de un guion de «pasos» (qué lugar enseña cada uno y qué texto lleva) devuelve el guion de planos con
// sus segundos y tipos de plano de cine (servidor/planos-cine.mjs: plano_general, plano_medio, detalle, cenital, orbita,
// zoom_in, zoom_out, rack_focus) y los textos con la duración que tardan en leerse (servidor/lectura.mjs), ya revisados
// con las reglas de §6.4 (lectura mínima y máxima, textos que cruzan de plano, palabras por plano, nada nuevo en los
// últimos 0,8 s) y el tope de 4 textos de mapa a la vez (docs/REELS-ESPECIFICACION.md).
//
// La usan la herramienta plantilla_reel del conector MCP (y del chat), el editor (src/main.ts, «Plantilla de reel 90 s»)
// y los reels de muestra (scripts/reel-maestro/). Sin dependencias fuera de lectura.mjs, legibilidad.mjs y reencuadre.mjs:
// el editor la importa tal cual.
//
// Cifras y frases: las pone quien escribe el guion, con su fuente. La plantilla no inventa datos: una cartela o un aviso
// sin «fuente» sale en los avisos.
import {duracionPropuesta, FUNDIDO_LECTURA, lecturaDe, revisarLectura, revisarPlanosTexto} from './lectura.mjs';
import {ajustarLectura, revisarSolapesPantalla} from './legibilidad.mjs';

const r2 = (v) => Math.round(v * 100) / 100;

/** Tipos de plano de cine que entiende planos_de_camara (servidor/planos-cine.mjs, TIPOS_CINE). */
export const PLANOS_PLANTILLA = ['plano_general', 'plano_medio', 'detalle', 'cenital', 'orbita', 'zoom_in', 'zoom_out', 'rack_focus'];

/**
 * Bloques de 90 s de REELS-CINE §4 [C]: segundos, número de planos y la secuencia de planos recomendada. El desarrollo
 * alterna cenital / plano medio / detalle con una sola órbita (máximo 1 por reel, §3); el «travelling» y el «picado» de
 * la guía no son planos del motor: el travelling se hace con plano_medio (panorámica) y el picado con detalle.
 * El giro empieza con el plano más calmado (un plano general sin texto nuevo: la pausa antes del giro) y sigue con
 * zoom_out (revelar escala) y rack_focus (cambio de sujeto). El cierre repite el encuadre del gancho (cierra el bucle).
 */
export const BLOQUES_90 = [
  {id: 'gancho', nombre: 'Gancho', desde: 0, hasta: 3, planos: ['zoom_in'],
    que: 'Promesa o pregunta con la imagen más espectacular. Título de ≤ 8 palabras en t = 0,2 s.'},
  {id: 'contexto', nombre: 'Contexto', desde: 3, hasta: 18, planos: ['plano_general', 'plano_medio', 'cenital', 'plano_medio', 'detalle'],
    que: 'Dónde y por qué importa: un rótulo por plano y una cartela; dos datos como mucho.'},
  {id: 'desarrollo', nombre: 'Desarrollo', desde: 18, hasta: 58, planos: ['cenital', 'plano_medio', 'detalle', 'plano_medio', 'cenital',
    'detalle', 'orbita', 'plano_medio', 'cenital', 'detalle', 'plano_medio', 'plano_general'],
    que: 'La mecánica: frentes, rutas, cifras, actores. Una novedad por plano; cartela cada 2–3 planos. Acaba calmado.'},
  {id: 'giro', nombre: 'Giro', desde: 58, hasta: 72, planos: ['plano_general', 'zoom_out', 'rack_focus', 'detalle'],
    que: 'Lo que cambia la lectura: un solo hecho, el aviso o la cartela de más impacto. El primer plano es la pausa.'},
  {id: 'consecuencia', nombre: 'Consecuencia', desde: 72, hasta: 82, planos: ['plano_medio', 'cenital', 'zoom_out'],
    que: 'Qué implica: un rótulo y una cartela; un dato.'},
  {id: 'cierre', nombre: 'Cierre', desde: 82, hasta: 90, planos: ['plano_general', 'plano_general'],
    que: 'Frase de cierre (≤ 8 palabras) y llamada (≤ 6 palabras), sin datos nuevos, con el encuadre del gancho.'},
];
export const IDS_BLOQUES = BLOQUES_90.map((b) => b.id);

/**
 * Bloques reescalados a otra duración (30–120 s): gancho (3 s) y cierre (8 s; 6 s por debajo de 75 s, también en el
 * explicador de 30 s: la frase de cierre y la llamada necesitan ≥ 2,8 + 2,5 s) fijos y el resto en proporción (REELS-CINE §4, variante de 60 s: contexto y desarrollo ×
 * 0,55). El número de planos de cada bloque se ajusta para que duren 2,5–4 s (en piezas cortas, nunca más de los 4,5 s tolerados).
 */
export const bloquesPara = (duracion = 90) => {
  if (Math.abs(duracion - 90) < 1e-6) return BLOQUES_90.map((b) => ({...b, planos: [...b.planos]}));
  const cierre = duracion < 75 ? 6 : 8;
  const medio = BLOQUES_90.slice(1, -1);
  const k = (duracion - 3 - cierre) / (82 - 3);
  let t = 3;
  const out = [{...BLOQUES_90[0], planos: [...BLOQUES_90[0].planos]}];
  for (const b of medio) {
    const d = (b.hasta - b.desde) * k;
    const n = Math.max(1, Math.min(b.planos.length, Math.max(Math.round(d / ((b.hasta - b.desde) / b.planos.length)), Math.ceil(d / 4.5 - 1e-6))));
    // Si se quitan planos, se conservan el primero y el último de la secuencia (la pausa del giro, el plano calmado final).
    const planos = n >= b.planos.length ? [...b.planos] : [...b.planos.slice(0, n - 1), b.planos.at(-1)].slice(-n);
    out.push({...b, desde: r2(t), hasta: r2(t + d), planos});
    t += d;
  }
  out.push({...BLOQUES_90.at(-1), desde: r2(duracion - cierre), hasta: duracion, planos: [...BLOQUES_90.at(-1).planos]});
  return out;
};

/** Topes de palabras de los textos de la plantilla (REELS-CINE §4 y §7) [C]. */
export const TOPES = {titulo: 8, cierre: 8, cta: 6, rotulosPorPaso: 3, textosMapa: 4};

/** Campos del paso que valen para todos sus planos (el resto, solo para el primero: factor, foco, dirección…). */
const COMUNES = new Set(['zoom', 'rumbo', 'inclinacion']);
const palabras = (t) => lecturaDe('rotulo', t).palabras;
const lugarDe = (paso) => paso?.sujeto ?? paso?.lugar ?? paso?.centro ?? null;

/**
 * Reparte los planos de un bloque entre sus pasos. n planos y k pasos: con k ≤ n, cada paso se queda con ⌊n/k⌋ o
 * ⌈n/k⌉ planos seguidos (los primeros pasos, los más largos); con k > n, un plano por paso (el bloque se parte en k).
 */
const repartir = (n, k) => {
  if (k >= n) return Array.from({length: k}, () => 1);
  const base = Math.floor(n / k), extra = n % k;
  return Array.from({length: k}, (_, i) => base + (i < extra ? 1 : 0));
};

/**
 * Lo que un paso puede estrenar, uno por plano (regla 26 de docs/APRENDIZAJES.md: cada plano estrena al menos un
 * protagonista): el título, cada rótulo, la cartela, el aviso, la frase de cierre, la llamada y sus piezas (entran juntas
 * con el primer plano). Un paso vacío cuenta 1 (su plano lo abre el corte).
 */
export const estrenosDePaso = (paso) => Math.max(1, (paso.titulo ? 1 : 0) + Math.min((paso.rotulos ?? []).length, TOPES.rotulosPorPaso) +
  (paso.cartela ? 1 : 0) + (paso.aviso ? 1 : 0) + (paso.cierre ? 1 : 0) + (paso.cta ? 1 : 0) + ((paso.piezas ?? []).length ? 1 : 0));

/**
 * Reparto de los planos de un bloque entre sus pasos sin dejar planos sin estreno: ningún paso recibe más planos que
 * cosas que estrenar; lo que sobra va a los pasos que aún tienen estrenos y, si no queda ninguno, el bloque monta menos
 * planos (más largos: planos-cine los parte con cortes de ritmo, que siguen al mismo sujeto).
 */
const repartirConEstreno = (n, lista, dur) => {
  const r = repartir(n, lista.length);
  // Nunca menos planos de los que caben en 4,5 s cada uno (§7.6): esos se quedan aunque repitan sujeto.
  const minimo = Math.ceil(dur / 4.5 - 1e-6);
  const tope = lista.map(estrenosDePaso);
  let sobra = 0;
  r.forEach((x, i) => { if (x > tope[i]) { sobra += x - tope[i]; r[i] = tope[i]; } });
  for (let i = 0; sobra > 0 && i < 4 * lista.length; i++) {
    const j = i % lista.length;
    if (r[j] < tope[j]) { r[j]++; sobra--; }
  }
  for (let j = 0; r.reduce((a, x) => a + x, 0) < minimo; j = (j + 1) % r.length) r[j]++;
  return r;
};

/**
 * Monta el reel. guion: {duracion (90), titulo?, pasos: {gancho, contexto, desarrollo, giro, consecuencia, cierre}}.
 * Cada bloque es un paso o una lista de pasos; un paso: {lugar | sujeto | centro, plano? (tipo de cine), titulo?,
 * subtitulo?, rotulos?: [{texto, lugar | en}], cartela?: {texto, fuente, lugar?}, aviso?: {texto, fuente}, cierre?, cta?,
 * fecha?, locucion? (lo que dice la voz en ese paso), trata? (nombres de lo que enseña sin rótulo: «Rusia», «Ruta del
 * Norte»), foco_inicio?, foco_final?, ...campos extra del plano (zoom, rumbo, factor, direccion, velocidad)}.
 * Devuelve {duracion, planos: [{n, bloque, tipo, desde, duracion, lugar|sujeto|centro, ...}], elementos: [...textos en el
 * formato de anadir_elementos], narracion: [{desde, hasta, texto}] (va al proyecto: la vida por guion de cada país, ruta o
 * pieza sale de ahí), guion: [líneas legibles], avisos: [...], revision: [...]}.
 */
export const plantillaReel = (guion = {}) => {
  const duracion = guion.duracion ?? 90;
  const bloques = bloquesPara(duracion);
  const pasos = guion.pasos ?? {};
  const avisos = [];
  const planos = [];
  const elementos = [];
  const lineas = [];
  const fuentes = new Set();
  const tramos = [];
  const narracion = [];
  let ultimoLugar = null;
  const lugarGancho = lugarDe([pasos.gancho].flat()[0]);
  for (const b of bloques) {
    let lista = [pasos[b.id] ?? []].flat().filter(Boolean);
    if (!lista.length) {
      if (b.id === 'cierre' && lugarGancho) lista = [{lugar: lugarGancho}];
      else {
        avisos.push(`El bloque «${b.nombre}» (${b.desde}–${b.hasta} s) no tiene pasos: ${b.que}`);
        lista = [{}];
      }
    }
    const reparto = repartirConEstreno(b.planos.length, lista, b.hasta - b.desde);
    const nPlanos = reparto.reduce((a, x) => a + x, 0);
    const dPlano = (b.hasta - b.desde) / nPlanos;
    if (dPlano < 2.5 - 1e-6) {
      avisos.push(`«${b.nombre}» tiene ${lista.length} pasos en ${r2(b.hasta - b.desde)} s: planos de ${r2(dPlano)} s, por debajo de ` +
        '2,5 s (§7.6). Junta pasos o quita alguno.');
    }
    let t = b.desde, iPlano = 0;
    lista.forEach((paso, iPaso) => {
      const lugar = lugarDe(paso) ?? (b.id === 'cierre' ? lugarGancho : null) ?? ultimoLugar;
      if (!lugar) avisos.push(`Paso ${iPaso + 1} de «${b.nombre}» sin lugar ni sujeto: dale "lugar".`);
      ultimoLugar = lugar ?? ultimoLugar;
      const desdePaso = t;
      const planosPaso = [];
      for (let j = 0; j < reparto[iPaso]; j++) {
        const tipo = j === 0 && PLANOS_PLANTILLA.includes(paso.plano) ? paso.plano : b.planos[Math.min(iPlano, b.planos.length - 1)];
        if (paso.plano && !PLANOS_PLANTILLA.includes(paso.plano)) avisos.push(`Plano «${paso.plano}» desconocido: uso ${tipo}.`);
        const {lugar: _l, sujeto: _s, centro: _c, plano: _p, titulo: _t, subtitulo: _st, rotulos: _r, cartela: _ca, aviso: _a,
          cierre: _ci, cta: _cta, fecha: _f, piezas: _pz, locucion: _lo, narracion: _na, trata: _tr, ...extra} = paso;
        const campo = Array.isArray(lugar) && Array.isArray(lugar[0]) ? 'sujeto' : Array.isArray(lugar) && typeof lugar[0] === 'string' ? 'sujeto'
          : Array.isArray(lugar) ? 'centro' : 'lugar';
        const pl = {n: planos.length + 1, bloque: b.id, tipo, desde: r2(t), duracion: r2(r2(t + dPlano) - r2(t)), ...(lugar ? {[campo]: lugar} : {}),
          ...(j === 0 ? extra : Object.fromEntries(Object.entries(extra).filter(([k]) => COMUNES.has(k))))};
        planos.push(pl);
        planosPaso.push(pl);
        t += dPlano;
        iPlano++;
      }
      const finPaso = t;
      // Textos del paso. Los de pantalla (título, cartela, aviso, cierre) viven en un plano y no cruzan el corte; los
      // rótulos del mapa nombran un lugar y siguen todo el paso.
      const p0 = planosPaso[0], p1 = planosPaso[1] ?? planosPaso[0];
      // El primer plano ya lo estrena el título, la frase de cierre o las piezas del paso (entran con el paso): la cartela y
      // el aviso van a los planos siguientes (regla 26: cada plano estrena algo).
      const abreP0 = !!(paso.titulo || paso.cierre || (paso.piezas ?? []).length);
      const enPlano = (pl, retraso, e, tipoLectura) => {
        const desde = r2(pl.desde + retraso);
        const fin = pl.desde + pl.duracion;
        const quiere = duracionPropuesta(tipoLectura, e.texto + (e.subtitulo ? ` · ${e.subtitulo}` : ''));
        // Si no cabe en su plano y el paso sigue en otro (o es el título del gancho), sigue en el siguiente con la misma
        // función (§6.4.3: «cruza»); si no, se corta en el plano y la revisión pide recortarlo.
        const sigue = desde + quiere > fin + 1e-6 && (pl !== planosPaso.at(-1) || b.id === 'gancho');
        // Sin plano siguiente en el paso, puede seguir hasta 0,5 s tras el corte (§6.4.3, tolerancia de cruce).
        const hasta = r2(sigue ? desde + quiere : Math.min(fin + (b.id === 'cierre' && pl === planosPaso.at(-1) ? 0 : 0.5), desde + quiere));
        return {...e, desde, hasta, ...(sigue ? {cruza: true} : {})};
      };
      // REELS-CINE §7: el título grande (72 px) es del gancho y del giro; en el resto (desarrollo, contexto, consecuencia)
      // un título o un aviso va como subtítulo de pantalla (44 px, src/overlay.ts). Juez de reels (19-10): 4–5 títulos de
      // 72 px por reel en mitad del desarrollo.
      const deTitulo = b.id === 'gancho' || b.id === 'giro';
      if (paso.titulo) {
        const pal = palabras(paso.titulo);
        if (pal > TOPES.titulo) avisos.push(`Título «${paso.titulo}» con ${pal} palabras: ≤ ${TOPES.titulo} (§4).`);
        elementos.push(enPlano(p0, 0.2, {tipo: 'titulo', texto: paso.titulo, ...(paso.subtitulo ? {subtitulo: paso.subtitulo} : {}),
          lectura: deTitulo ? 'titulo' : 'subtitulo'}, deTitulo ? 'titulo' : 'subtitulo'));
      }
      if (paso.fecha) elementos.push({tipo: 'fecha', texto: String(paso.fecha), desde: r2(desdePaso), hasta: r2(finPaso)});
      const rotulos = (paso.rotulos ?? []).slice(0, TOPES.rotulosPorPaso);
      if ((paso.rotulos ?? []).length > TOPES.rotulosPorPaso) {
        avisos.push(`Paso ${iPaso + 1} de «${b.nombre}» con ${paso.rotulos.length} rótulos: ${TOPES.rotulosPorPaso} como mucho (§4).`);
      }
      // Cada rótulo estrena un plano del paso que aún no estrena nada (regla 26); los que sobran, escalonados en el primero.
      const ocupados = new Set([...(abreP0 ? [0] : []),
        ...(paso.cartela ? [abreP0 && planosPaso.length > 1 ? 1 : 0] : []),
        ...(paso.aviso ? [(paso.cartela || abreP0) && planosPaso.length > 1 ? planosPaso.length - 1 : 0] : []),
        ...(paso.cta ? [planosPaso.length - 1] : [])]);
      const libres = planosPaso.map((_, k) => k).filter((k) => !ocupados.has(k));
      const enCuantos = new Map();
      rotulos.forEach((r) => {
        const k = libres.length ? libres.shift() : 0;
        const pr = planosPaso[k];
        const j = enCuantos.get(k) ?? 0;
        enCuantos.set(k, j + 1);
        const desde = r2(pr.desde + 0.3 + 0.3 * j);
        const quiere = duracionPropuesta('rotulo', r.texto);
        // Un rótulo dura lo que se lee y, si el paso sigue, hasta el final del paso sin pasar del máximo del rótulo.
        const hasta = r2(Math.min(finPaso, Math.max(desde + quiere, Math.min(finPaso, desde + 4 + 2 * FUNDIDO_LECTURA))));
        elementos.push({tipo: 'texto', texto: r.texto, lectura: 'rotulo', ...(r.en ? {en: r.en} : {lugar: r.lugar ?? (typeof lugar === 'string' ? lugar : undefined)}),
          desde, hasta});
      });
      const conFuente = (x, que) => {
        if (!x.fuente) avisos.push(`${que} «${x.texto}» sin fuente: pon "fuente" (la plantilla no inventa datos).`);
        else fuentes.add(x.fuente.replace(/,.*$/, '').trim());
        return x.texto;
      };
      if (paso.cartela) {
        // Con título en el primer plano y más de un plano, la cartela va al segundo (una idea por plano). Una cartela con
        // cifra («≈ 20 % del petróleo mundial») es una cifra de pantalla (caja de cartela, §4 de ESPEC) con la fuente corta
        // entre paréntesis; sin cifra, un rótulo del mapa.
        const pl = abreP0 && planosPaso.length > 1 ? p1 : p0;
        const texto = conFuente(paso.cartela, 'Cartela');
        const m = texto.match(/^(≈\s*|~\s*|\+\s*)?(\d[\d\s.]*(?:,\d+)?)\s*(%|km²|km|millones|millions?|mil|thousand)?(?=\s|$)\s*(.*)$/);
        const corta = paso.cartela.fuente ? ` (${paso.cartela.fuente.replace(/,.*$/, '').trim()})` : '';
        if (m) {
          const valor = Number(m[2].replace(/[\s.]/g, '').replace(',', '.'));
          const dec = (m[2].split(',')[1] ?? '').length;
          elementos.push(enPlano(pl, pl === p0 && paso.titulo ? 0.6 : 0.2, {tipo: 'cifra', valor, decimales: dec,
            prefijo: m[1] ? '≈ ' : '', sufijo: m[3] ? (m[3] === '%' ? ' %' : ` ${m[3]}`) : '', etiqueta: `${m[4]}${corta}`,
            texto: `${texto}${corta}`}, 'cartela'));
        } else {
          elementos.push(enPlano(pl, pl === p0 && paso.titulo ? 0.6 : 0.2, {tipo: 'texto', texto, lectura: 'cartela',
            ...(paso.cartela.en ? {en: paso.cartela.en} : {lugar: paso.cartela.lugar ?? (typeof lugar === 'string' ? lugar : undefined)})}, 'cartela'));
        }
      }
      if (paso.aviso) {
        const pl = (paso.cartela || abreP0) && planosPaso.length > 1 ? planosPaso.at(-1) : p0;
        elementos.push(enPlano(pl, 0.2, {tipo: 'titulo', texto: conFuente(paso.aviso, 'Aviso'), lectura: deTitulo ? 'aviso' : 'subtitulo'},
          deTitulo ? 'aviso' : 'subtitulo'));
      }
      if (paso.cierre) {
        const pal = palabras(paso.cierre);
        if (pal > TOPES.cierre) avisos.push(`Frase de cierre «${paso.cierre}» con ${pal} palabras: ≤ ${TOPES.cierre} (§4).`);
        elementos.push(enPlano(p0, 0.3, {tipo: 'titulo', texto: paso.cierre, lectura: 'cta'}, 'cta'));
      }
      if (paso.cta) {
        const pal = palabras(paso.cta);
        if (pal > TOPES.cta) avisos.push(`Llamada «${paso.cta}» con ${pal} palabras: ≤ ${TOPES.cta} (§4).`);
        const pl = planosPaso.at(-1);
        // La llamada se queda hasta el final del vídeo.
        elementos.push({tipo: 'titulo', texto: paso.cta, lectura: 'cta', desde: r2(pl.desde + 0.3), hasta: r2(pl.desde + pl.duracion)});
      }
      tramos.push({bloque: b.id, paso: iPaso, desde: r2(desdePaso), hasta: r2(finPaso), ...(paso.piezas ? {piezas: paso.piezas} : {})});
      // Narración del paso (vida por guion, servidor/vida-guion.mjs): lo que dice en pantalla, su locución y lo que trata
      // (`trata`: nombres de países, rutas o zonas que el paso enseña sin nombrarlos en un texto). Un país o una ruta vive
      // solo en los pasos que lo nombran.
      const dice = [paso.titulo, paso.subtitulo, ...(paso.rotulos ?? []).map((r) => r.texto), paso.cartela?.texto, paso.aviso?.texto,
        paso.cierre, paso.locucion, paso.narracion, ...[paso.trata ?? []].flat()].filter((x) => typeof x === 'string' && x.trim());
      if (dice.length) narracion.push({desde: r2(desdePaso), hasta: r2(finPaso), texto: dice.join(' · ')});
      lineas.push(`${b.nombre} ${r2(desdePaso)}–${r2(finPaso)} s · ${planosPaso.map((x) => `${x.tipo} ${x.duracion} s`).join(' → ')}` +
        `${typeof lugar === 'string' ? ` · ${lugar}` : ''}`);
    });
  }
  for (const e of elementos) if (e.lugar === undefined) delete e.lugar;
  // Revisión con las mismas reglas que el revisor (los planos, como cortes de cámara).
  const p = {duracion, camara: planos.map((x, i) => ({t: x.desde, centro: [0, 0], zoom: 4, ...(i ? {corte: true} : {})})), elementos};
  // Lectura real con los cortes de estos planos (servidor/legibilidad.mjs): el motor apaga antes del corte un texto que
  // acaba justo después y retrasa al corte el que entra justo antes; un texto que se quedaba corto se alarga, se adelanta
  // o pasa al plano siguiente. Sin el cuadro (la cámara aún no está montada): se juzga sin `en`.
  const ajuste = ajustarLectura({...p, elementos: elementos.map((e) => ({...e, en: undefined}))});
  ajuste.elementos.forEach((x, i) => {
    Object.assign(elementos[i], {desde: x.desde, hasta: x.hasta});
    if (x.cruza) elementos[i].cruza = true;
  });
  // La llamada sigue hasta el último fotograma (el vídeo no acaba mudo), también tras encadenarla con la frase de cierre.
  for (const e of elementos) if (e.lectura === 'cta' && e.texto === [pasos.cierre].flat().at(-1)?.cta) e.hasta = duracion;
  const revision = [...revisarLectura(p), ...revisarPlanosTexto(p), ...revisarSolapesPantalla(p)].map((x) => x.mensaje);
  // Tope de textos de mapa a la vez (ESPEC: máx. 4).
  for (const x of planos) {
    const t = x.desde + x.duracion / 2;
    const n = elementos.filter((e) => e.tipo === 'texto' && e.desde <= t && e.hasta > t).length;
    if (n > TOPES.textosMapa) revision.push(`Plano ${x.n} (${x.desde} s): ${n} textos de mapa a la vez; ${TOPES.textosMapa} como mucho.`);
  }
  // Acabado del guion ('hiperreal'): el reel sale en el estilo Hiperreal (textura, agua viva y luz) (docs/MAPA-HIPERREAL.md).
  const acabado = guion.acabado === 'hiperreal' ? {estilo: 'hiperreal', opciones: {acabado: 'hiperreal'}} : {};
  return {duracion, planos, elementos, tramos, narracion, fuentes: [...fuentes], guion: lineas, avisos: [...new Set(avisos)], revision,
    ...acabado};
};

/** Descripción corta de la estructura para el chat, el conector y el editor. */
export const resumenPlantilla = (duracion = 90) => bloquesPara(duracion).map((b) =>
  `${b.nombre} ${b.desde}–${b.hasta} s (${b.planos.length} planos: ${b.planos.join(', ')}): ${b.que}`).join('\n');
