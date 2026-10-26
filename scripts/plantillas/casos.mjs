// Casos concretos de cada plantilla (public/plantillas-chat.json), con datos reales y su fuente, tal como los montaría el
// chat siguiendo la receta. Los usa scripts/plantillas/prueba.mjs (16:9 y luego 9:16).
// Fuentes de las cifras: en cada caso, junto al dato.

import {bloquesPara} from '../../servidor/plantilla-reel.mjs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ_REPO = join(dirname(fileURLToPath(import.meta.url)), '../..');

const plan = (llamar, texto) => llamar('escribir_plan', {plan: texto});

/**
 * 9:16 de una batalla: el reencuadre deja el campo tan lejos que las piezas se funden en un bloque bajo las cifras. Sobre la
 * cámara ya reencuadrada por cambiar_formato (mismos planos, cortes y curvas): más cenital de 9 a 24 s (38° en vez de 55°)
 * para que las filas no se tapen unas a otras, y en el desenlace el ejército un poco más abajo para que la cifra no lo tape.
 */
async function verticalBatalla({llamar, pagina}, sube = 1, maniobra = 0, b = null) {
  const camara = await pagina.evaluate(() => window.mm.p.camara);
  // Gancho (0–5 s): en vertical cabe menos de ancho y el reencuadre centraba un solo bando (Gaugamela: Grecia quedaba en el
  // borde y la leyenda solo decía «Persia»). Con gancho9x16, la longitud que enseña los dos bandos
  // (la latitud, la del reencuadre: la zona sigue centrada en y 760).
  const gancho = (k) => k.t < 5 && b?.gancho9x16;
  // Contexto (5–9 s) con contexto9x16: el reencuadre giraba y desplazaba el plano y la ruta desde la capital apenas
  // entraba. En vertical va sin giro ni desplazamiento (la ruta norte–sur cabe a lo alto) y un poco más abierto.
  const contexto = (k) => k.t >= 5 && k.t < 9 && b?.contexto9x16;
  const contexto0 = camara.find((k) => k.t >= 5 && k.t < 9);
  const campo = (k) => k.t >= 9 && k.t < 24;
  // maniobra: grados que la cámara de 14–19 s baja al sur (las piezas suben) cuando el reencuadre deja un ala bajo la franja.
  const escala = (lat) => Math.cos((lat * Math.PI) / 180) / Math.cos((41.296 * Math.PI) / 180);
  await llamar('poner_camara', {tomas: camara.map((k) => ({t: k.t, rumbo: k.rumbo ?? 0,
    // 0,012° a 41° N (Cannas); más al norte un grado de latitud ocupa más en pantalla: se escala con cos(lat).
    centro: k.t >= 19 && k.t < 24 ? [k.centro[0], +(k.centro[1] + (b?.desenlace9x16?.sube ?? 0) + sube * 0.012 * Math.cos((k.centro[1] * Math.PI) / 180) /
      Math.cos((41.296 * Math.PI) / 180)).toFixed(5)]
      : k.t >= 14 && k.t < 19 && maniobra ? [k.centro[0], +(k.centro[1] - maniobra * escala(k.centro[1])).toFixed(5)]
      : gancho(k) ? [b.gancho9x16.lon, k.centro[1]]
      : contexto(k) ? [+((b.capital.en[0] + b.campo[0]) / 2).toFixed(5), b.contexto9x16.lat ?? contexto0.centro[1]] : k.centro,
    zoom: gancho(k) && b.gancho9x16.zoom != null ? +(k.zoom + b.gancho9x16.zoom).toFixed(3)
      : contexto(k) ? +(contexto0.zoom + b.contexto9x16.zoom).toFixed(3)
      // Desenlace (19–24 s) con desenlace9x16: más cerca (zoom) y un poco más al norte (sube, grados) para que los ejércitos
      // no se lean como un bloque pegado a la cifra.
      : k.t >= 19 && k.t < 24 && b?.desenlace9x16?.zoom ? +(k.zoom + b.desenlace9x16.zoom).toFixed(3) : k.zoom,
    ...(contexto(k) ? {rumbo: 0} : {}), inclinacion: campo(k) ? 38 : k.inclinacion, curva: k.curva ?? 'suave',
    vuelo: Boolean(k.vuelo), corte: Boolean(k.corte), ...(k.foco != null ? {foco: k.foco} : {}),
    ...(k.apertura != null ? {apertura: k.apertura} : {}), ...(k.plano ? {plano: k.plano} : {}),
    ...(k.ritmo ? {ritmo: true} : {})}))});
  if (!b) return;
  // Desenlace con desenlace9x16.notaEnCifra: en vertical no caben a lo alto la tarjeta de la cifra, los dos ejércitos y la
  // nota de bajas (que, como sujeto del plano, tiene que ir en y ≈ 760 y dejaba las piezas en un bloque bajo la tarjeta):
  // la nota, corta (el texto de notaEnCifra), pasa a la etiqueta de la cifra, que dura hasta el corte del cierre.
  if (b.desenlace9x16?.notaEnCifra) {
    const els = await pagina.evaluate(() => window.mm.p.elementos);
    const nota = els.find((e) => e.tipo === 'texto' && e.desde === 19.6);
    const cifra = els.find((e) => e.tipo === 'cifra' && e.desde === 19.2);
    if (nota && cifra) {
      await llamar('editar_elemento', {id: cifra.id, cambios: {etiqueta: `${cifra.etiqueta} · ${b.desenlace9x16.notaEnCifra}`, hasta: 24}});
      await llamar('borrar_elementos', {ids: [nota.id]});
    }
  }
  // Contexto (5–9 s): con rotulo9x16, la distancia va al otro lado de la ruta (la leyenda viva ocupa abajo a la izquierda).
  if (b.contexto?.rotulo9x16) {
    const els0 = await pagina.evaluate(() => window.mm.p.elementos);
    const r = els0.find((e) => e.tipo === 'texto' && e.en?.[0] === b.contexto.rotulo[0] && e.en?.[1] === b.contexto.rotulo[1]);
    if (r) await llamar('editar_elemento', {id: r.id, cambios: {en: b.contexto.rotulo9x16}});
  }
  // Contexto con contexto9x16.trazo: la ruta desde la capital se dibuja antes, para que en el plano (≈ 6,5 s) se vea entera.
  if (b.contexto9x16?.trazo != null) {
    const els0 = await pagina.evaluate(() => window.mm.p.elementos);
    const r = els0.find((e) => e.tipo === 'ruta' && e.nombre === `De ${b.capital.nombre} a ${b.nombre}`);
    if (r) await llamar('editar_elemento', {id: r.id, cambios: {trazo: b.contexto9x16.trazo}});
  }
  // Formación legible en vertical: las piezas del campo (9–24 s) se funden en un bloque porque el cuadro es estrecho y las
  // filas se tapan a lo hondo. Se abre la formación a lo alto (norte–sur, la profundidad del cuadro): cada fila queda
  // separada de la siguiente (Gaugamela y Cannas 9:16, pulido 9:16). Los textos no se mueven: son el sujeto de su plano y
  // la cámara ya los centra en y 760; a lo ancho tampoco (las flechas de la maniobra descentraban el plano).
  const [fx, fy] = b.formacion9x16 ?? [1, 1.4];
  const C = b.campo;
  const mover = (q) => [+(C[0] + (q[0] - C[0]) * fx).toFixed(5), +(C[1] + (q[1] - C[1]) * fy).toFixed(5)];
  const cerca = (q) => Array.isArray(q) && Math.abs(q[0] - C[0]) < 0.1 && Math.abs(q[1] - C[1]) < 0.1;
  const els = await pagina.evaluate(() => window.mm.p.elementos);
  for (const e of els) {
    if (!((e.desde ?? 0) >= 9 && (e.desde ?? 0) < 24)) continue;
    // Las piezas 3D quedan como fichas (pin, estilo ficha) al completarse.
    if ((e.tipo === 'modelo' || (e.tipo === 'pin' && e.estilo === 'ficha')) && cerca(e.en)) await llamar('editar_elemento', {id: e.id, cambios: {en: mover(e.en)}});
    else if (e.tipo === 'ruta' && e.puntos?.every(cerca)) await llamar('editar_elemento', {id: e.id, cambios: {puntos: e.puntos.map(mover)}});
  }
}

/**
 * Otra batalla con la plantilla «Batalla histórica» (la de Cannas): los mismos seis planos de 28 s, con sus datos.
 * b: {id, nombre, subtitulo, anio, fronteras?, campo [lon, lat], capital {nombre, en}, gancho {centro, zoom},
 *     contexto {centro, zoom, rotulo [lon, lat]}, cierre {centro, zoom}, bandos [{nombre, color, bando}], A y B (bando del norte
 *     y del sur del esquema: {color, bando}), piezas(d, A, B, pieza), maniobra(d, A, B), efectivos, bajas, notaBajas, final,
 *     fuente, plan}. Los planos del campo y la cámara del 9:16 son los de Cannas (nota 10).
 */
function batallaHistorica(b) {
  return {
    id: `batalla-historica-${b.id}`, protagonistas: b.bandos.map((x) => x.bando), pedido: `Batalla histórica: ${b.nombre}, ${b.anioTexto}`,
    hoja: [2, 6.5, 11.5, 16.5, 21.5, 26.5],
    // sube: cuánto se baja el ejército en el desenlace (1 = como Cannas); Hastings, con el campo más corto, menos.
    vertical: (ctx) => verticalBatalla(ctx, b.sube ?? 1, b.maniobra9x16 ?? 0, b),
    async montar({llamar}) {
      await plan(llamar, b.plan);
      await llamar('nuevo_proyecto', {nombre: b.nombre, duracion: 28, fuente: b.fuente});
      const C = b.campo;
      const {j: km} = await llamar('medir', {puntos: [b.capital.en, C]});
      // El esquema se dibuja como el de Cannas (41,3° N) a la misma escala de pantalla: en Mercator un grado de latitud ocupa
      // más cuanto más al norte, así que los desplazamientos norte–sur se encogen con cos(lat) (Hastings y Waterloo, 51° N:
      // sin esto el pendón y los caballeros normandos se salían por abajo).
      const k = Math.cos((C[1] * Math.PI) / 180) / Math.cos((41.296 * Math.PI) / 180);
      const d = (dx, dy) => [+(C[0] + dx).toFixed(4), +(C[1] + dy * k).toFixed(4)];
      await llamar('planos_de_camara', {planos: [
        {tipo: 'zoom_in', desde: 0, duracion: 5, centro: b.gancho.centro, zoom: b.gancho.zoom},
        {tipo: 'plano_medio', desde: 5, duracion: 4, centro: b.contexto.centro, zoom: b.contexto.zoom},
        {tipo: 'detalle', desde: 9, duracion: 5, centro: d(0, 0.004), zoom: 12.6},
        {tipo: 'detalle', desde: 14, duracion: 5, centro: d(0, 0.006), zoom: 12.4},
        {tipo: 'plano_medio', desde: 19, duracion: 5, centro: d(0, 0.004), zoom: 11.6},
        {tipo: 'zoom_out', desde: 24, duracion: 4, centro: b.cierre.centro, zoom: b.cierre.zoom},
      ]});
      const fr = b.fronteras != null ? {fronteras: b.fronteras} : {};
      await llamar('epoca', {anio: b.anio, ...fr, desde: 0, hasta: 9.2, paises: b.bandos});
      await llamar('epoca', {anio: b.anio, ...fr, desde: 9, hasta: 24.2, fundido: 0.4, paises: [], fecha: false});
      await llamar('epoca', {anio: b.anio, ...fr, desde: 24, hasta: null, fundido: 0.4, paises: b.bandos, fecha: false});
      const {A, B} = b;
      const pieza = (modelo, en, x, rumbo, desde, tamano = 1.4, hasta = 24) => ({tipo: 'modelo', modelo, en, ...x, rumbo, tamano, desde, hasta});
      const ruta = (x, nombre, puntos, desde) => ({tipo: 'ruta', estilo: 'antigua', anchoKm: 0.12, ...x, nombre, trazo: 3, puntos, desde, hasta: 24});
      await llamar('anadir_elementos', {elementos: [
        {tipo: 'titulo', texto: b.nombre, subtitulo: b.subtitulo, desde: 0, hasta: 4.9, lectura: 'titulo', cruza: true},
        {tipo: 'pin', en: C, texto: b.nombre.toUpperCase(), ...b.pin, desde: 5.05, hasta: 9},
        {tipo: 'ruta', puntos: [b.capital.en, C], color: '#F7F1E3', trazo: 5, nombre: `De ${b.capital.nombre} a ${b.nombre}`, desde: 5.05, hasta: 9},
        {tipo: 'texto', en: b.contexto.rotulo, texto: km.texto, desde: 5.3, hasta: 9},
        ...b.piezas(d, A, B, pieza),
        {tipo: 'cifra', ...b.efectivos, desde: 9.4, hasta: 13.8, cruza: true},
        ...b.maniobra(d, A, B, ruta),
        {tipo: 'cifra', ...b.bajas, desde: 19.2, hasta: 23.6, cruza: true},
        {tipo: 'texto', texto: b.notaBajas, en: d(0, -0.02), desde: 19.6, hasta: 23.6},
        {tipo: 'zona', en: C, estilo: 'objetivo', radioKm: 10, ...b.pin, nombre: `Campo de ${b.nombre}`, desde: 24.05, hasta: 28},
        {tipo: 'titulo', ...b.final, desde: 24.2, hasta: 28, lectura: 'cta'},
      ]});
    },
  };
}

export const CASOS = [

  // ── Personajes (servidor/personajes.mjs, anadir_personaje): tarjeta de líder con retrato libre de Commons ──────────
  {
    // Perfil de líder: Lula. Datos de la tarjeta del catálogo de Wikidata (P39, mandatos 2003–2011 y desde 2023).
    // Nacimiento en Caetés (Pernambuco) en 1945 y obrero metalúrgico en São Bernardo do Campo (Wikidata Q37181: P19, P106).
    id: 'perfil-lider', protagonistas: ['Brasil'], pedido: 'Perfil de líder: Lula da Silva',
    async montar({llamar}) {
      await plan(llamar, 'Perfil de Lula (24 s): gancho sobre Brasil con el título; su tarjeta en Brasilia; de dónde viene ' +
        '(Caetés, 1945); el viaje al sur hasta São Bernardo do Campo (la distancia medida); cierre con sus mandatos.');
      await llamar('nuevo_proyecto', {nombre: 'Lula', duracion: 24});
      await llamar('planos_de_camara', {planos: [
        {tipo: 'zoom_in', desde: 0, duracion: 4, centro: [-50.5, -14.0], zoom: 3.4},
        {tipo: 'plano_medio', desde: 4, duracion: 6, centro: [-47.9, -15.8], zoom: 5.0},
        {tipo: 'detalle', desde: 10, duracion: 4, centro: [-36.6, -8.9], zoom: 6.4},
        {tipo: 'plano_general', desde: 14, duracion: 5, centro: [-41.6, -17.0], zoom: 4.1},
        {tipo: 'zoom_out', desde: 19, duracion: 5, centro: [-50.5, -14.0], zoom: 3.6},
      ]});
      const {j: km} = await llamar('medir', {puntos: [[-36.63, -8.9], [-46.55, -23.69]]});
      await llamar('anadir_elementos', {elementos: [
        {tipo: 'pais', pais: 'Brasil', color: 'aliado', bando: 'Brasil', desde: 0, fijo: true},
        {tipo: 'leyenda', desde: 0.4},
        {tipo: 'titulo', texto: 'Lula', subtitulo: 'Del torno a la presidencia', desde: 0.2, hasta: 4, lectura: 'titulo'},
        {tipo: 'pin', en: [-36.63, -8.9], texto: 'CAETÉS · 1945', color: 'aliado', bando: 'Brasil', desde: 10.05, hasta: 14},
        {tipo: 'ruta', puntos: [[-36.63, -8.9], [-46.55, -23.69]], color: 'aliado', bando: 'Brasil', trazo: 4, nombre: 'De Caetés a São Bernardo',
          desde: 14.05, hasta: 19},
        {tipo: 'pin', en: [-46.55, -23.69], texto: 'SÃO BERNARDO', color: 'aliado', bando: 'Brasil', desde: 14.3, hasta: 18.6},
        {tipo: 'texto', en: [-41.0, -16.6], texto: km.texto, desde: 14.5, hasta: 19, cruza: true},
        {tipo: 'pin', en: [-47.93, -15.78], texto: 'BRASILIA', color: 'aliado', bando: 'Brasil', desde: 19.05, hasta: 23},
        {tipo: 'titulo', texto: 'Tres mandatos', subtitulo: 'Presidente 2003–2011 y desde 2023', desde: 19.3, hasta: 24, lectura: 'titulo'},
      ]});
      await llamar('anadir_personaje', {consulta: 'Lula', desde: 4.05, hasta: 10});
    },
  },
  {
    // Cinco líderes, uno por plano, cada tarjeta junto a su capital (prueba de la herramienta: docs/img/personaje-*.jpg).
    id: 'personajes-cinco', protagonistas: [], pedido: 'Cinco líderes: Churchill, Roosevelt, Mao, Trump y Lula',
    hoja: [3, 9, 15, 21, 27],
    async montar({llamar}) {
      await plan(llamar, 'Cinco líderes (30 s), uno por plano de 6 s con su país resaltado y su tarjeta junto a la capital.');
      await llamar('nuevo_proyecto', {nombre: 'Cinco líderes', duracion: 30});
      const L = [
        ['Churchill', 'Reino Unido', [-2.5, 53.0], 5.0],
        ['Franklin Roosevelt', 'Estados Unidos', [-90, 39], 3.4],
        ['Mao', 'China', [106, 35], 3.5],
        ['Donald Trump', 'Estados Unidos', [-84, 38.5], 4.0],
        ['Lula', 'Brasil', [-50.5, -14.0], 3.6],
      ];
      await llamar('planos_de_camara', {planos: L.map(([, , c, z], i) => ({tipo: i % 2 ? 'plano_medio' : 'plano_general', desde: i * 6, duracion: 6, centro: c, zoom: z}))});
      await llamar('anadir_elementos', {elementos: [...L.map(([, pais], i) => ({tipo: 'pais', pais, color: 'aliado', bando: pais, desde: i * 6, hasta: i * 6 + 6})), {tipo: 'leyenda', desde: 0.4}]});
      for (const [i, [q]] of L.entries()) await llamar('anadir_personaje', {consulta: q, desde: i * 6 + 0.05, hasta: i * 6 + 6});
    },
  },

  // ── Refinadas (las 6 de siempre): gancho con título en t = 0,2 s sobre un zoom_in, planos de cine de 3–4 s ─────────
  {
    id: 'ataque', pedido: 'Ataque de Irán a Israel',
    async montar({llamar}) {
      await plan(llamar, 'La salva (15 s): gancho sobre la región con el título; la distancia; los misiles salen de Irán; la ' +
        'Cúpula de Hierro intercepta; órbita sobre Tel Aviv.');
      await llamar('nuevo_proyecto', {nombre: 'La salva', duracion: 15});
      await llamar('planos_de_camara', {planos: [
        {tipo: 'zoom_in', desde: 0, duracion: 3.5, centro: [41.3, 32.6], zoom: 4.6},
        {tipo: 'plano_general', desde: 3.5, duracion: 3, centro: [41.3, 33.0], zoom: 4.8},
        {tipo: 'plano_medio', desde: 6.5, duracion: 2.5, centro: [46.5, 34.0], zoom: 6.0},
        {tipo: 'detalle', desde: 9, duracion: 2.5, centro: [34.9, 31.95], zoom: 7.0},
        {tipo: 'orbita', desde: 11.5, duracion: 3.5, centro: [35.2, 32.0], zoom: 6.3, rumbo: 35, velocidad: 0.8},
      ]});
      const {j: km} = await llamar('medir', {puntos: [[47.07, 34.31], [34.78, 32.08]]});
      await llamar('anadir_elementos', {elementos: [
        {tipo: 'pais', pais: 'Irán', color: 'adversario', bando: 'Irán', desde: 0},
        {tipo: 'pais', pais: 'Israel', color: 'aliado', bando: 'Israel', desde: 0},
        {tipo: 'leyenda', desde: 0.4},
        {tipo: 'titulo', texto: 'La salva', subtitulo: 'Irán contra Israel', desde: 0.2, hasta: 3.5, lectura: 'titulo'},
        {tipo: 'texto', en: [41.2, 34.6], texto: km.texto, desde: 3.55, hasta: 6.5},
        {tipo: 'ataque', modo: 'balistico', origen: [47.07, 34.31], destino: [34.78, 32.08], modelo: 'Kheibar', pais: 'Irán',
          color: 'adversario', bando: 'Irán', desde: 0.4, duracion: 9, nombre: 'Kheibar Shekan'},
        {tipo: 'ruta', puntos: [[47.07, 34.31], [41.0, 33.0], [35.3, 31.9]], movil: 'Shahed', paisMovil: 'Irán', color: 'adversario',
          bando: 'Irán', trazo: 6, desde: 6.5, hasta: 11.5, nombre: 'Shahed-136'},
        {tipo: 'texto', en: [47.07, 34.9], texto: 'Shahed-136', desde: 6.55, hasta: 9},
        {tipo: 'ataque', modo: 'cupula', origen: [35.6, 31.4], destino: [34.78, 32.08], defensa: [34.7, 31.85], cantidad: 4,
          color: 'adversario', bando: 'Irán', desde: 9, duracion: 4, nombre: 'Salva contra la Cúpula'},
        {tipo: 'modelo', modelo: 'Cúpula de Hierro', pais: 'Israel', bando: 'Israel', en: [34.66, 31.82], rumbo: 60, desde: 9.05, hasta: 15},
        {tipo: 'modelo', modelo: 'radar Cúpula', pais: 'Israel', bando: 'Israel', en: [34.83, 31.7], rumbo: 60, desde: 9.1, hasta: 15},
        {tipo: 'texto', en: [35.3, 31.35], texto: 'Cúpula de Hierro', desde: 9.15, hasta: 11.5},
        {tipo: 'modelo', modelo: 'arrow-3', pais: 'Israel', bando: 'Israel', en: [34.95, 31.55], rumbo: 60, desde: 11.55, hasta: 15},
        // Alcance ≈ 4–70 km: Britannica («Iron Dome») y la prensa desde 2009; Rafael no publica la ficha en línea (≈).
        {tipo: 'titulo', texto: 'Alcance: ≈ 4–70 km', desde: 11.6, hasta: 15, lectura: 'cta'},
      ]});
    },
  },
  {
    id: 'naval', pedido: 'Despliegue naval de EE. UU. en el Caribe', hoja: [1.5, 5.5, 8.8, 11.8, 13.8, 15.5],
    async montar({llamar}) {
      await plan(llamar, 'El asedio (16 s): gancho sobre el Caribe; distancia de Puerto Rico a la costa; la flota en cuña; ' +
        'órbita sobre la formación; aviones desde Puerto Rico y cierre alejando.');
      await llamar('nuevo_proyecto', {nombre: 'El asedio', duracion: 16});
      await llamar('planos_de_camara', {planos: [
        {tipo: 'zoom_in', desde: 0, duracion: 4, centro: [-67, 14], zoom: 4.6},
        {tipo: 'plano_general', desde: 4, duracion: 3, centro: [-66.5, 14.5], zoom: 5.0},
        // Planos de la medida y de la flota de 3–3,5 s: su medida («≈ 480 km» hasta la costa) se lee en él (antes el ajuste de lectura la
        // llevaba al último plano, donde parecía el largo de la ruta de los aviones).
        {tipo: 'detalle', desde: 7, duracion: 3.5, centro: [-66.6, 14.2], zoom: 6.0},
        {tipo: 'orbita', desde: 10.5, duracion: 2.5, centro: [-66.6, 14.7], zoom: 6.8, rumbo: 20, velocidad: 0.8},
        {tipo: 'zoom_out', desde: 13, duracion: 3, centro: [-66.5, 14.0], zoom: 5.4},
      ]});
      const {j: km} = await llamar('medir', {puntos: [[-66.1, 18.4], [-66.9, 10.5]]});
      const {j: km2} = await llamar('medir', {puntos: [[-66.6, 14.9], [-66.6, 10.6]]});
      await llamar('anadir_elementos', {elementos: [
        {tipo: 'pais', pais: 'Venezuela', color: 'adversario', bando: 'Venezuela', desde: 0},
        {tipo: 'pais', pais: 'Estados Unidos', color: 'aliado', bando: 'EE. UU.', desde: 0},
        {tipo: 'leyenda', desde: 0.4},
        {tipo: 'titulo', texto: 'El asedio', subtitulo: 'EE. UU. frente a Venezuela', desde: 0.2, hasta: 4, lectura: 'titulo'},
        // Cada medida con la línea que mide (sin flecha: no es un trayecto).
        {tipo: 'ruta', puntos: [[-66.1, 18.4], [-66.9, 10.5]], color: 'neutro', discontinua: true, flecha: false, trazo: 2,
          nombre: 'Puerto Rico–costa', desde: 4.05, hasta: 7},
        {tipo: 'texto', en: [-65.6, 15.6], texto: km.texto, desde: 4.1, hasta: 7},
        {tipo: 'modelo', modelo: 'portaaviones', pais: 'Estados Unidos', bando: 'EE. UU.', en: [-66.6, 14.9], rumbo: 190, desde: 7, hasta: 16},
        {tipo: 'modelo', modelo: 'destructor', pais: 'Estados Unidos', bando: 'EE. UU.', en: [-66.9, 15.15], rumbo: 190, desde: 7.1, hasta: 16},
        {tipo: 'modelo', modelo: 'destructor', pais: 'Estados Unidos', bando: 'EE. UU.', en: [-66.3, 15.15], rumbo: 190, desde: 7.2, hasta: 16},
        {tipo: 'ruta', puntos: [[-66.6, 14.75], [-66.6, 10.6]], color: 'neutro', discontinua: true, flecha: false, trazo: 2,
          nombre: 'Flota–costa', desde: 7.05, hasta: 10.5},
        {tipo: 'texto', en: [-66.1, 12.7], texto: km2.texto, desde: 7.1, hasta: 10.5},
        {tipo: 'texto', en: [-66.6, 14.45], texto: 'Formación en cuña', desde: 10.6, hasta: 13},
        {tipo: 'ruta', puntos: [[-66.1, 18.4], [-66.5, 14.5], [-66.9, 10.8]], movil: 'avion', paisMovil: 'Estados Unidos', color: 'aliado',
          bando: 'EE. UU.', trazo: 5, desde: 13, hasta: 16, nombre: 'Aviones desde Puerto Rico'},
        {tipo: 'titulo', texto: 'Venezuela, a tiro', desde: 13.1, hasta: 16, lectura: 'cta'},
      ]});
    },
  },
  {
    id: 'frente', pedido: 'Frente en Ucrania',
    async montar({llamar}) {
      await plan(llamar, 'El frente (20 s): gancho sobre Ucrania con el título; el frente avanza con fechas reales (DeepStateMap); ' +
        'Donbás en cenital; distancia Járkov–Donetsk; órbita sobre la línea; cierre con el balance.');
      await llamar('nuevo_proyecto', {nombre: 'El frente', duracion: 20});
      await llamar('planos_de_camara', {planos: [
        {tipo: 'zoom_in', desde: 0, duracion: 3.5, centro: [33, 48.5], zoom: 5.0},
        {tipo: 'plano_general', desde: 3.5, duracion: 3.5, centro: [34, 48.5], zoom: 5.2},
        {tipo: 'cenital', desde: 7, duracion: 3.5, centro: [37.8, 48.4], zoom: 6.4},
        {tipo: 'plano_medio', desde: 10.5, duracion: 3.5, centro: [37, 49], zoom: 6.2},
        {tipo: 'orbita', desde: 14, duracion: 2.5, centro: [37, 48], zoom: 6.6, rumbo: 20, velocidad: 0.8},
        {tipo: 'zoom_out', desde: 16.5, duracion: 3.5, centro: [34, 48.5], zoom: 5.4},
      ]});
      const {j: km} = await llamar('medir', {puntos: [[36.23, 49.99], [37.8, 48.0]]});
      const {j} = await llamar('frente_con_datos', {datos: 'ocupado-serie', desde: 0.3, avance: 8});
      if (!(j?.fechas?.length >= 2)) throw new Error('sin fechas del frente');
      await llamar('anadir_elementos', {elementos: [
        // Rusia entera entra después del gancho: en 9:16 el reencuadre por foco la tomaba como sujeto y el gancho salía naranja.
        {tipo: 'pais', pais: 'Rusia', color: 'adversario', bando: 'Rusia', desde: 7},
        {tipo: 'titulo', texto: 'El frente', subtitulo: 'Fechas reales de DeepStateMap', desde: 0.2, hasta: 3.5, lectura: 'titulo'},
        {tipo: 'texto', en: [36.23, 49.99], texto: 'Járkov', desde: 3.6, hasta: 7},
        {tipo: 'texto', en: [37.8, 48.9], texto: 'Donbás', desde: 7.1, hasta: 10.5},
        {tipo: 'texto', en: [37.3, 49.5], texto: `${km.texto}: Járkov–Donetsk`, desde: 10.6, hasta: 14},
        {tipo: 'texto', en: [37.3, 47.4], texto: 'Línea casi quieta', desde: 14.05, hasta: 16.5},
        {tipo: 'titulo', texto: '≈ 19 % ocupado', subtitulo: 'DeepStateMap', desde: 16.6, hasta: 20, lectura: 'cta'},
      ]});
    },
  },
  {
    id: 'ciudad', pedido: 'Tokio en 3D de noche', hoja: [0.5, 2, 3.5, 5, 6.5, 7.8],
    async montar({llamar, pagina}) {
      await plan(llamar, 'Tokio de noche (8 s): el gancho es la Torre de Tokio encendida con el título en 0,2 s; acercar y ' +
        'órbita lenta con los edificios de OpenStreetMap.');
      await llamar('nuevo_proyecto', {nombre: 'Tokio de noche', duracion: 8});
      const {j} = await llamar('ciudad', {nombre: 'Tokio en 3D de noche', duracion: 8});
      await llamar('anadir_elementos', {elementos: [
        {tipo: 'titulo', texto: 'Tokio de noche', subtitulo: 'Edificios de OpenStreetMap', desde: 0.2, hasta: 3.9},
        // Altura oficial de la Torre de Tokio: 333 m (Tokyo Tower).
        {tipo: 'texto', en: [139.7454, 35.6555], texto: 'Torre de Tokio · 333 m', desde: 4.05, hasta: 8}]});
      await pagina.waitForTimeout(15000);
    },
  },
  {
    id: 'starship', pedido: 'Lanzamiento de Starship con reingreso', hoja: [1.5, 10, 26, 33, 50.5, 61],
    async montar({llamar, pagina}) {
      await plan(llamar, 'Starship (66 s): gancho en la plataforma con el título en 0,2 s; Max-Q, separación, regreso a la ' +
        'torre, órbita, reingreso y amerizaje, cada fase con su rótulo.');
      await llamar('nuevo_proyecto', {nombre: 'Starship: lanzamiento y reingreso', duracion: 66});
      await llamar('anadir_elementos', {elementos: [// Sin la traza de hitos (MECO, separación…): sus etiquetas repetían los rótulos de fase y en 9:16 se apilaban.
        {tipo: 'lanzamiento', modelo: 'starship', origen: [-97.157, 25.997], desde: 0.5, regreso: 'torre', hitos: false}]});
      const pos = await pagina.evaluate(async () => {
        const m = await import('/src/mision-starship.ts');
        const o = [-97.157, 25.997];
        const en = (s, q) => m.posicionMision(o, 97.6, s - 0.5)[q].slice(0, 2).map((v) => +v.toFixed(3));
        return {maxq: en(10.1, 'nave'), regreso: en(25, 'propulsor'), orbita: en(37.1, 'nave'), reingreso: en(50.5, 'nave'),
          reingreso2: en(54.5, 'nave'), amerizaje: en(60.2, 'nave')};
      });
      const S = [-97.157, 25.997];
      await llamar('planos_de_camara', {planos: [
        {tipo: 'establecer', desde: 0, duracion: 5, centro: S, zoom: 9, rumbo: -8, inclinacion: 55},
        {tipo: 'establecer', desde: 5, duracion: 4.5, centro: S, zoom: 8.6, rumbo: 12, inclinacion: 55},
        {tipo: 'establecer', desde: 9.5, duracion: 4, centro: pos.maxq, zoom: 8.4, rumbo: -10, inclinacion: 55},
        {tipo: 'establecer', desde: 13.5, duracion: 4, centro: pos.maxq, zoom: 7.9, rumbo: 14, inclinacion: 50},
        {tipo: 'establecer', desde: 17.5, duracion: 4.5, centro: pos.regreso, zoom: 7.6, rumbo: -12, inclinacion: 45},
        {tipo: 'establecer', desde: 22, duracion: 4.5, centro: pos.regreso, zoom: 7.9, rumbo: 10, inclinacion: 45},
        {tipo: 'establecer', desde: 26.5, duracion: 4.5, centro: pos.regreso, zoom: 7.5, rumbo: -20, inclinacion: 45},
        {tipo: 'establecer', desde: 31, duracion: 5.5, centro: S, zoom: 9, rumbo: -8, inclinacion: 55},
        {tipo: 'establecer', desde: 36.5, duracion: 5, centro: pos.orbita, zoom: 6.6, rumbo: -6, inclinacion: 35},
        {tipo: 'establecer', desde: 41.5, duracion: 5.5, centro: pos.orbita, zoom: 6.3, rumbo: 14, inclinacion: 35},
        {tipo: 'establecer', desde: 47, duracion: 5, centro: pos.reingreso, zoom: 6.6, rumbo: 0, inclinacion: 25},
        {tipo: 'establecer', desde: 52, duracion: 5, centro: pos.reingreso2, zoom: 6.9, rumbo: 18, inclinacion: 25},
        {tipo: 'establecer', desde: 57, duracion: 4.5, centro: pos.amerizaje, zoom: 8.6, rumbo: 0, inclinacion: 50},
        {tipo: 'establecer', desde: 61.5, duracion: 4.5, centro: pos.amerizaje, zoom: 8.2, rumbo: 16, inclinacion: 50},
      ]});
      await llamar('anadir_elementos', {elementos: [
        {tipo: 'titulo', texto: 'Starship', subtitulo: '≈ 121 m y 33 motores Raptor (SpaceX)', desde: 0.2, hasta: 5, lectura: 'titulo', cruza: true},
        {tipo: 'texto', en: [-97.157, 25.93], texto: 'Despegue', desde: 5.1, hasta: 9.0},
        {tipo: 'texto', en: [pos.maxq[0], pos.maxq[1] - 0.12], texto: 'Max-Q', desde: 9.6, hasta: 13.4},
        {tipo: 'texto', en: [pos.maxq[0], pos.maxq[1] + 0.12], texto: 'Separación en caliente', desde: 13.6, hasta: 17.4},
        {tipo: 'texto', en: [pos.regreso[0], pos.regreso[1] - 0.2], texto: 'Super Heavy regresa', desde: 17.6, hasta: 21.5},
        {tipo: 'texto', en: [pos.regreso[0], pos.regreso[1] + 0.2], texto: 'Encendido de regreso', desde: 22.1, hasta: 26.0},
        {tipo: 'texto', en: [pos.regreso[0] + 0.3, pos.regreso[1]], texto: 'Rumbo a Starbase', desde: 26.6, hasta: 30.5},
        {tipo: 'texto', en: [-97.157, 25.9], texto: 'Captura en la torre', desde: 31.1, hasta: 35.0},
        {tipo: 'texto', en: [pos.orbita[0], pos.orbita[1] - 0.5], texto: 'Rumbo al Índico', desde: 36.6, hasta: 40.5},
        {tipo: 'texto', en: [pos.orbita[0], pos.orbita[1] + 0.5], texto: 'Fin de motores (SECO)', desde: 41.6, hasta: 45.5},
        // La velocidad ya la da la telemetría de la nave (arriba): un rótulo bajo la nave, sin otra caja de pantalla encima.
        {tipo: 'texto', en: [pos.reingreso[0], pos.reingreso[1] - 0.6], texto: 'Plasma del reingreso', desde: 47.1, hasta: 51},
        {tipo: 'texto', en: [pos.reingreso2[0], pos.reingreso2[1] + 0.5], texto: 'Escudo térmico', desde: 52.1, hasta: 56.0},
        {tipo: 'zona', en: pos.amerizaje, estilo: 'objetivo', radioKm: 15, color: '#E08A2E', nombre: 'Zona de amerizaje', desde: 57.05, hasta: 60.9},
        {tipo: 'titulo', texto: 'Amerizaje en el Índico', subtitulo: '≈ 65 min tras el despegue', desde: 57.2, hasta: 61.4, lectura: 'subtitulo'},
        {tipo: 'texto', en: [pos.amerizaje[0], pos.amerizaje[1] - 0.15], texto: 'Salpicadura', desde: 61.6, hasta: 65.5},
      ]});
    },
  },
  {
    id: 'reel-90', pedido: 'Reel narrativo de 90 s: Taiwán (plantilla_reel)', hoja: [1.5, 10, 25, 40, 55, 64, 76, 86, 89], empiezaVertical: true,
    // El reel de muestra hecho con la plantilla (scripts/reel-maestro/reels.mjs, guion y fuentes en guiones.mjs): se abre
    // tal cual en 9:16 y se pasa a 16:9 con cambiar_formato.
    async montar({llamar}) {
      await plan(llamar, 'Reel de 90 s sobre Taiwán con la plantilla: gancho, contexto, desarrollo, giro, consecuencia y cierre; ' +
        'cifras con fuente (Ministerio del Interior, BCG/SIA, EPL, Administración de Energía).');
      await llamar('abrir_proyecto', {ruta: join(RAIZ_REPO, 'scripts/reel-maestro/proyectos/taiwan.9x16.json'), nombre: 'Taiwán en 90 s'});
    },
  },
  // ── Nuevas ────────────────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'explicador', pedido: 'Explicador de 30 s: por qué importa el estrecho de Ormuz',
    // EIA (World Oil Transit Chokepoints, 2024): 20,9 millones de barriles diarios en 2023, ≈ 20 % del consumo mundial
    // de líquidos del petróleo; 21 millas (≈ 34 km) en su paso más estrecho (la misma cifra que el reel de Irán).
    async montar({llamar}) {
      await plan(llamar, 'Explicador de 30 s: Ormuz. Una idea (el cuello de botella del petróleo), un mapa (el Golfo) y una ' +
        'cifra (≈ 20 % del petróleo mundial, EIA).');
      await llamar('nuevo_proyecto', {nombre: 'Ormuz en 30 s', duracion: 30});
      const km = {texto: '≈ 34 km'}; // EIA, paso más estrecho (antes «≈ 50 km» medido entre puntos mal elegidos)
      await llamar('anadir_elementos', {elementos: [
        {tipo: 'pais', pais: 'Irán', color: 'adversario', bando: 'Irán', desde: 0},
        {tipo: 'pais', pais: 'Omán', color: 'aliado', bando: 'Omán', desde: 7},
        {tipo: 'leyenda', desde: 0.5},
        {tipo: 'trafico', modelo: 'petrolero', puntos: [[50.8, 27.4], [53.4, 26.1], [55.8, 26.4], [56.45, 26.62], [56.75, 26.25], [56.9, 25.6], [57.8, 24.9], [58.8, 24.5]],
          n: 16, desde: 0},
      ]});
      await llamar('plantilla_reel', {duracion: 30, aplicar: true, pasos: {
        gancho: {lugar: 'Estrecho de Ormuz', zoom: 5.4, titulo: 'Un estrecho que mueve el mundo', trata: ['Irán', 'petroleros']},
        contexto: {lugar: 'Golfo Pérsico', zoom: 5.2, rotulos: [{texto: 'Ras Tanura', en: [50.16, 26.64]}],
          locucion: 'Todo el petróleo del Golfo sale por aquí, entre Irán y Omán.', trata: ['petroleros']},
        desarrollo: [
          {lugar: 'Estrecho de Ormuz', zoom: 7.2, rotulos: [{texto: `${km.texto} (EIA)`, en: [56.9, 26.65]}],
            locucion: 'En su punto más estrecho, Irán y Omán casi se tocan.', trata: ['Irán', 'Omán']},
          {centro: [56.45, 26.6], zoom: 6.8, rotulos: [{texto: 'Petroleros', en: [57.3, 25.4]}], trata: ['petroleros']},
          {lugar: 'Estrecho de Ormuz', zoom: 6.4, cartela: {texto: '≈ 20 % del petróleo mundial', fuente: 'EIA, 2024'},
            locucion: 'Por él pasan cada día unos 20 millones de barriles.', trata: ['petroleros']},
        ],
        giro: {lugar: 'Fujairah', zoom: 6.0, aviso: {texto: 'Apenas hay rutas alternativas', fuente: 'EIA, 2024'},
          locucion: 'El oleoducto a Fujairah solo desvía una parte.'},
        consecuencia: {lugar: 'Golfo de Omán', zoom: 5.6, rotulos: [{texto: 'Bandar Abbas', en: [56.27, 27.18]}],
          locucion: 'Un cierre dispararía el precio del crudo.', trata: ['Irán', 'petroleros']},
        cierre: {lugar: 'Estrecho de Ormuz', zoom: 5.4, cierre: `El mundo pende de ${km.texto}`, cta: 'Sigue para más mapas'},
      }});
      // Lo que el giro enseña en el mapa: el oleoducto Habshan–Fujairah (EIA: ≈ 1,5 millones de barriles diarios).
      const giro = bloquesPara(30).find((b) => b.id === 'giro').desde;
      const des = bloquesPara(30).find((b) => b.id === 'desarrollo');
      const tercero = des.desde + (2 * (des.hasta - des.desde)) / 3;
      await llamar('anadir_elementos', {elementos: [
        // El plano de la cifra estrena la marca del estrecho (en 9:16 la cifra entra antes, para no pisar el aviso).
        {tipo: 'zona', en: [56.45, 26.62], estilo: 'objetivo', radioKm: 25, color: 'neutro', nombre: 'Paso de Ormuz',
          desde: tercero + 0.05, hasta: giro},
        {tipo: 'ruta', puntos: [[54.0, 23.8], [56.33, 25.12]], color: 'aliado', bando: 'Omán', nombre: 'Oleoducto a Fujairah', trazo: 2,
          desde: giro + 0.1, hasta: giro + 3.6},
        {tipo: 'zona', en: [56.45, 26.55], estilo: 'objetivo', radioKm: 30, color: 'adversario', bando: 'Irán', nombre: 'Estrecho de Ormuz',
          desde: giro + 3.75, hasta: giro + 6.3},
        // El cierre vuelve al encuadre del gancho y cada corte estrena algo: la ruta de los petroleros y la marca del estrecho.
        {tipo: 'ruta', puntos: [[52.0, 26.8], [56.45, 26.62], [58.8, 24.5]], color: 'neutro', nombre: 'Ruta de los petroleros', trazo: 2,
          desde: 24.05, hasta: 30},
        {tipo: 'pin', en: [56.45, 26.62], texto: 'ORMUZ', color: 'neutro', desde: 27.05, hasta: 30},
      ]});
    },
  },
  {
    id: 'linea-tiempo', pedido: 'Línea de tiempo histórica: Europa, de 1914 a 1994',
    // Fronteras: historical-basemaps (GPL-3.0) con la herramienta epoca; fechas de los hitos: hechos de manual.
    async montar({llamar}) {
      await plan(llamar, 'Línea de tiempo de 40 s: Europa 1914 → 1920 → 1938 → 1945 → 1994. Cada época con su año, un hito y ' +
        'el cambio de fronteras; cierre con la pregunta del presente.');
      await llamar('nuevo_proyecto', {nombre: 'Un siglo de fronteras', duracion: 40});
      await llamar('planos_de_camara', {planos: [
        {tipo: 'zoom_in', desde: 0, duracion: 4, centro: [15, 50], zoom: 3.4},
        {tipo: 'plano_general', desde: 4, duracion: 4, centro: [16, 49], zoom: 3.6},
        {tipo: 'plano_medio', desde: 8, duracion: 4, centro: [18, 48], zoom: 4.0},
        {tipo: 'cenital', desde: 12, duracion: 4, centro: [15, 48], zoom: 3.7},
        {tipo: 'detalle', desde: 16, duracion: 4, centro: [14, 49.5], zoom: 4.4},
        {tipo: 'plano_general', desde: 20, duracion: 4, centro: [16, 50], zoom: 3.6},
        {tipo: 'plano_medio', desde: 24, duracion: 4, centro: [14, 51], zoom: 4.0},
        {tipo: 'zoom_out', desde: 28, duracion: 4, centro: [22, 50], zoom: 3.6},
        {tipo: 'cenital', desde: 32, duracion: 4, centro: [20, 50], zoom: 3.4},
        {tipo: 'plano_general', desde: 36, duracion: 4, centro: [15, 50], zoom: 3.4},
      ]});
      const {j: km} = await llamar('medir', {puntos: [[14.55, 53.43], [13.77, 45.65]]});
      await llamar('epoca', {anio: 1914, desde: 0, hasta: 8.2, archivo: 0.5, paises: [
        {nombre: 'Imperio alemán', color: '#B5653A', bando: 'Imperios centrales'},
        {nombre: 'Austria-Hungría', color: '#B5653A', bando: 'Imperios centrales'},
        {nombre: 'Imperio ruso', color: '#5E7F94', bando: 'Entente'},
        {nombre: 'Francia', color: '#5E7F94', bando: 'Entente'}]});
      await llamar('epoca', {anio: 1920, desde: 8, hasta: 16.2, paises: [{nombre: 'Polonia', color: '#7C8F5A', bando: 'Estados nuevos'},
        {nombre: 'Checoslovaquia', color: '#7C8F5A', bando: 'Estados nuevos'}, {nombre: 'Yugoslavia', color: '#7C8F5A', bando: 'Estados nuevos'}]});
      await llamar('epoca', {anio: 1938, desde: 16, hasta: 24.2, paises: [{nombre: 'Alemania', color: '#B5653A', bando: 'Eje'},
        {nombre: 'Italia', color: '#B5653A', bando: 'Eje'}]});
      await llamar('epoca', {anio: 1945, desde: 24, hasta: 32.2, paises: [{nombre: 'URSS', color: '#A04848', bando: 'Bloque soviético'}]});
      await llamar('epoca', {anio: 1994, desde: 32, hasta: null, paises: [{nombre: 'Rusia', color: '#A04848', bando: 'Rusia'},
        {nombre: 'Ucrania', color: '#5E7F94', bando: 'Ucrania'}]});
      await llamar('anadir_elementos', {elementos: [
        {tipo: 'titulo', texto: 'Un siglo de fronteras', subtitulo: 'Europa, 1914–1994', desde: 0.2, hasta: 3.8, lectura: 'titulo'},
        {tipo: 'texto', texto: 'Sarajevo, 1914', en: [18.41, 43.86], desde: 4.3, hasta: 8},
        {tipo: 'texto', texto: 'Caen cuatro imperios', en: [24.0, 47.0], desde: 8.3, hasta: 12},
        {tipo: 'texto', texto: 'Polonia renace', en: [19.5, 52.2], desde: 12.3, hasta: 16},
        {tipo: 'texto', texto: 'Anexión de Austria', en: [16.37, 48.2], desde: 16.3, hasta: 20},
        {tipo: 'texto', texto: 'Múnich, 1938', en: [11.58, 48.14], desde: 20.3, hasta: 24},
        // Churchill, 1946: «de Stettin, en el Báltico, a Trieste, en el Adriático»; distancia con medir.
        {tipo: 'ruta', puntos: [[14.55, 53.43], [13.77, 45.65]], color: '#A04848', bando: 'Bloque soviético', flecha: false, trazo: 2,
          nombre: 'Telón de acero', desde: 24.05, hasta: 28},
        {tipo: 'texto', texto: `Telón de acero · ${km.texto}`, en: [16.2, 49.6], desde: 24.3, hasta: 28},
        {tipo: 'texto', texto: 'Berlín dividido', en: [13.4, 52.52], desde: 28.3, hasta: 32},
        {tipo: 'texto', texto: '15 repúblicas nuevas', en: [33.0, 54.5], desde: 32.3, hasta: 36},
        {tipo: 'texto', texto: 'Kiev, 1991', en: [30.52, 50.45], desde: 36.05, hasta: 40},
        {tipo: 'titulo', texto: '¿Cuál será el próximo mapa?', desde: 36.3, hasta: 40, lectura: 'cta'},
      ]});
    },
  },
  {
    id: 'imperio-crece', protagonistas: ['Roma'], pedido: 'Imperio que crece: Roma, de 500 a. C. a 100 d. C.',
    hoja: [2, 7.5, 12.5, 17.5, 22.5, 28],
    // Fronteras: historical-basemaps (GPL-3.0), solo años con instantánea (el año de la esquina es el de los datos). Hechos
    // de manual: República (509 a. C., fecha tradicional), guerras samnitas (343–290 a. C.), Zama (202 a. C.), destrucción
    // de Cartago (146 a. C.), Augusto princeps (27 a. C.), Trajano emperador (98 d. C.).
    async montar({llamar}) {
      await plan(llamar, 'Imperio que crece (30 s): Roma de 500 a. C. a 100 d. C. en seis épocas encadenadas, de la ciudad al ' +
        'Mediterráneo entero; un hecho por paso, Cartago como rival en 200 a. C.; cierre con la pregunta.');
      await llamar('nuevo_proyecto', {nombre: 'De ciudad a imperio', duracion: 30});
      await llamar('planos_de_camara', {planos: [
        {tipo: 'zoom_in', desde: 0, duracion: 5, centro: [12.6, 41.9], zoom: 5.4},
        {tipo: 'plano_medio', desde: 5, duracion: 5, centro: [13.5, 41.4], zoom: 5.0},
        {tipo: 'plano_general', desde: 10, duracion: 5, centro: [11.5, 39.4], zoom: 4.3},
        {tipo: 'plano_general', desde: 15, duracion: 5, centro: [11.5, 39.5], zoom: 3.8},
        {tipo: 'zoom_out', desde: 20, duracion: 5, centro: [14, 40.5], zoom: 3.3},
        {tipo: 'plano_general', desde: 25, duracion: 5, centro: [15, 41], zoom: 3.1},
      ]});
      const roma = {color: '#A0452E', bando: 'Roma'};
      const pasos = [[-500, 'Roma'], [-300, 'República romana'], [-200, 'Roma'], [-100, 'República romana'], [-1, 'Imperio romano'],
        [100, 'Imperio romano']];
      for (const [i, [anio, nombre]] of pasos.entries()) {
        await llamar('epoca', {anio, desde: i * 5, hasta: i < pasos.length - 1 ? (i + 1) * 5 + 0.2 : null, ...(i ? {} : {archivo: 0.4}),
          paises: [{nombre, ...roma}, ...(anio === -200 ? [{nombre: 'Cartago', color: '#5E7F94', bando: 'Cartago'}] : [])]});
      }
      await llamar('anadir_elementos', {elementos: [
        {tipo: 'titulo', texto: 'De ciudad a imperio', desde: 0.2, hasta: 4.8, lectura: 'titulo', cruza: true},
        {tipo: 'pin', en: [12.5, 41.9], texto: 'Roma', color: '#A0452E', bando: 'Roma', desde: 0.6, hasta: 4.6},
        {tipo: 'texto', texto: 'Guerras samnitas', en: [14.8, 41.3], desde: 5.3, hasta: 9.3},
        {tipo: 'texto', texto: 'Zama, 202 a. C.', en: [9.4, 36.2], desde: 10.3, hasta: 14.3},
        // Áreas medidas sobre el polígono de historical-basemaps recortado a la tierra (campo «area», km²): Roma en
        // 200 a. C. 512 676 km²; Imperio romano en 100 d. C. 4 615 516 km². Fronteras aproximadas: se dan con «≈».
        {tipo: 'texto', texto: '≈ 510 000 km²', en: [13.5, 43.2], desde: 10.6, hasta: 14.6, cruza: true},
        {tipo: 'texto', texto: 'Cartago cae, 146 a. C.', en: [10.3, 36.85], desde: 15.3, hasta: 19.3},
        {tipo: 'texto', texto: 'Augusto, 27 a. C.', en: [12.5, 41.9], desde: 20.3, hasta: 24.3},
        {tipo: 'texto', texto: 'Trajano: ≈ 4,6 M km²', en: [12.5, 41.9], desde: 25.3, hasta: 29.3},
        {tipo: 'titulo', texto: '¿Por qué cayó?', desde: 27.6, hasta: 30, lectura: 'cta'},
      ]});
    },
  },
  {
    id: 'perfil-pais', protagonistas: ['Chile'], pedido: 'Perfil de país en 60 s: Chile',
    // Longitud medida con medir (Arica–cabo de Hornos). Ojos del Salado 6893 m (Instituto Geográfico Militar de Chile).
    // Población: 18 480 432 habitantes (INE, Censo 2024). Atacama, el desierto no polar más seco (NASA).
    async montar({llamar}) {
      await plan(llamar, 'Perfil de Chile en 60 s: ubicación, vecinos, relieve, ciudades, cifra clave y dato curioso.');
      await llamar('nuevo_proyecto', {nombre: 'Chile en 60 s', duracion: 60});
      const {j: km} = await llamar('medir', {puntos: [[-70.31, -18.48], [-67.27, -55.98]]});
      await llamar('anadir_elementos', {elementos: [
        {tipo: 'pais', pais: 'Chile', color: 'aliado', bando: 'Chile', desde: 0, fijo: true},
        {tipo: 'pais', pais: 'Argentina', color: 'neutro', bando: 'Vecinos', desde: 6},
        {tipo: 'pais', pais: 'Perú', color: 'neutro', bando: 'Vecinos', desde: 6},
        {tipo: 'pais', pais: 'Bolivia', color: 'neutro', bando: 'Vecinos', desde: 6},
        {tipo: 'leyenda', desde: 0.5},
        {tipo: 'situacion', desde: 3},
      ]});
      await llamar('plantilla_reel', {duracion: 60, aplicar: true, pasos: {
        gancho: {lugar: 'Chile', zoom: 3.2, titulo: `Un país de ${km.texto}`, subtitulo: 'Chile en 60 segundos'},
        // Un paso por plano (18 en 60 s): cada corte estrena un rótulo o una cartela.
        contexto: [
          {centro: [-70.5, -33.0], zoom: 3.4, rotulos: [{texto: 'Cordillera de los Andes', en: [-70.5, -33.0]}], locucion: 'Entre los Andes y el Pacífico, en el borde de Sudamérica.'},
          {centro: [-70.31, -18.48], zoom: 5.0, rotulos: [{texto: 'Arica', en: [-70.31, -18.48]}], locucion: 'Al norte, Perú y Bolivia.', trata: ['Perú', 'Bolivia']},
          {centro: [-70.07, -32.82], zoom: 6.0, rotulos: [{texto: 'Cristo Redentor', en: [-70.07, -32.82]}], locucion: 'Al este, Argentina.', trata: ['Argentina']},
        ],
        desarrollo: [
          {centro: [-68.54, -27.11], zoom: 7, rotulos: [{texto: 'Ojos del Salado · 6893 m', en: [-68.54, -27.11]}], locucion: 'El volcán activo más alto del mundo.'},
          {centro: [-70.65, -33.45], zoom: 7.5, rotulos: [{texto: 'Santiago', en: [-70.65, -33.45]}]},
          {centro: [-70.65, -33.45], zoom: 7, cartela: {texto: '18480432 habitantes', fuente: 'INE, Censo 2024'}},
          {centro: [-71.62, -33.05], zoom: 7.5, rotulos: [{texto: 'Valparaíso', en: [-71.62, -33.05]}]},
          {centro: [-70.4, -23.65], zoom: 6.5, rotulos: [{texto: 'Antofagasta', en: [-70.4, -23.65]}], locucion: 'El norte minero del cobre.'},
          {centro: [-68.9, -22.29], zoom: 7, rotulos: [{texto: 'Chuquicamata', en: [-68.9, -22.29]}]},
          {centro: [-72.94, -41.47], zoom: 6.5, rotulos: [{texto: 'Puerto Montt', en: [-72.94, -41.47]}], locucion: 'El sur de lagos y fiordos.'},
          {centro: [-73.9, -42.6], zoom: 6.5, rotulos: [{texto: 'Chiloé', en: [-73.9, -42.6]}]},
        ],
        giro: [
          {centro: [-69.4, -23.8], zoom: 6, rotulos: [{texto: 'Desierto de Atacama', en: [-69.4, -23.8]}]},
          {centro: [-69.4, -23.8], zoom: 6.2, aviso: {texto: 'El desierto no polar más seco', fuente: 'NASA'}},
          {centro: [-68.2, -22.91], zoom: 7, rotulos: [{texto: 'San Pedro de Atacama', en: [-68.2, -22.91]}]},
        ],
        consecuencia: [
          {centro: [-70.9, -53.16], zoom: 5.5, rotulos: [{texto: 'Punta Arenas', en: [-70.9, -53.16]}], locucion: 'Y al final, la Patagonia.'},
          {centro: [-67.27, -55.98], zoom: 6, rotulos: [{texto: 'Cabo de Hornos', en: [-67.27, -55.98]}]},
        ],
        cierre: {lugar: 'Chile', zoom: 3.2, cierre: 'Del desierto al hielo', cta: 'Sigue para más países'},
      }});
      // Lo que estrena el mapa en los planos sin rótulo: el desierto (giro) y, en el cierre, la capital y la longitud medida.
      const B = Object.fromEntries(bloquesPara(60).map((b) => [b.id, b]));
      const g2 = B.giro.desde + (B.giro.hasta - B.giro.desde) / 3;
      const c2 = (B.cierre.desde + B.cierre.hasta) / 2;
      await llamar('anadir_elementos', {elementos: [
        {tipo: 'zona', en: [-69.4, -23.8], estilo: 'area', radioKm: 250, color: 'neutro', nombre: 'Desierto de Atacama', desde: g2 + 0.05, hasta: g2 + 3},
        {tipo: 'pin', en: [-70.65, -33.45], texto: 'SANTIAGO', color: 'aliado', bando: 'Chile', desde: B.cierre.desde + 0.05, hasta: c2},
        {tipo: 'ruta', puntos: [[-70.31, -18.48], [-67.27, -55.98]], color: 'aliado', bando: 'Chile', flecha: false, trazo: 2,
          nombre: 'De Arica al cabo de Hornos', desde: c2 + 0.05, hasta: 60},
      ]});
    },
  },
  {
    // Mapa electoral: todos los países son el tema de la pieza (protagonistas: no se recortan a los planos que los nombran).
    id: 'elecciones', protagonistas: ['Alemania', 'España', 'Polonia', 'Francia', 'Hungría', 'Austria', 'Italia', 'Portugal'], pedido: 'Elecciones europeas de 2024: quién ganó en cada país',
    // En 9:16 el encuadre es más abierto y los nombres de país crecen: los dos rótulos del primer plano, lejos del nombre.
    async vertical({llamar, pagina}) {
      const p = await pagina.evaluate(() => window.mm.p);
      // Un solo rótulo en el primer plano (en 9:16 los dos no caben sin pisar los nombres): en el centro del plano (Lorena), entre los dos nombres.
      for (const e of p.elementos.filter((x) => x.texto === 'CDU/CSU 30 %')) await llamar('borrar_elementos', {ids: [e.id]});
      for (const e of p.elementos.filter((x) => x.texto === 'RN 31,4 %')) {
        await llamar('editar_elemento', {id: e.id, cambios: {en: [7.6, 48.5], hasta: 7.4}});
      }
    },
    // Parlamento Europeo (results.elections.europa.eu, sesión constitutiva de julio de 2024): PPE 188, S&D 136, PfE 84,
    // ECR 78, Renew 77, Verdes 53, Izquierda 46, ESN 25, no inscritos 33 (720). Primer partido por país (mismo sitio):
    // Alemania CDU/CSU 30,0 %, Francia RN 31,4 %, Italia FdI 28,8 %, España PP 34,2 %, Polonia KO 37,1 %, Hungría
    // Fidesz 44,8 %, Austria FPÖ 25,4 %, Portugal PS 32,1 %.
    async montar({llamar}) {
      const F = 'Parlamento Europeo, 2024';
      const PPE = '#3E6FA8', PFE = '#3A2F5E', ECR = '#4B8FBF', SD = '#C2453D';
      await plan(llamar, 'Elecciones europeas 2024 en 30 s: cada país del color del grupo del partido ganador, las cifras con ' +
        'fuente y el ganador del Parlamento (PPE, 188 escaños).');
      await llamar('nuevo_proyecto', {nombre: 'Europa vota', duracion: 30});
      await llamar('planos_de_camara', {planos: [
        {tipo: 'zoom_in', desde: 0, duracion: 3.5, centro: [10, 48], zoom: 3.9},
        {tipo: 'plano_medio', desde: 3.5, duracion: 4, centro: [6, 48.5], zoom: 4.6},
        // Italia en planta (cenital): en 9:16 un plano inclinado enseñaba Europa arriba y media pantalla de norte de África.
        {tipo: 'cenital', desde: 7.5, duracion: 4, centro: [12.5, 42.5], zoom: 5.0},
        {tipo: 'plano_medio', desde: 11.5, duracion: 4, centro: [-4, 41], zoom: 4.6},
        {tipo: 'detalle', desde: 15.5, duracion: 4, centro: [18, 49.5], zoom: 4.8},
        {tipo: 'zoom_out', desde: 19.5, duracion: 4, centro: [12, 50], zoom: 3.6},
        {tipo: 'plano_general', desde: 23.5, duracion: 3, centro: [12, 49], zoom: 3.9},
        {tipo: 'plano_general', desde: 26.5, duracion: 3.5, centro: [10, 50], zoom: 3.4},
      ]});
      await llamar('anadir_elementos', {elementos: [
        {tipo: 'pais', pais: 'Alemania', color: PPE, bando: 'PPE', desde: 0},
        {tipo: 'pais', pais: 'España', color: PPE, bando: 'PPE', desde: 0},
        {tipo: 'pais', pais: 'Polonia', color: PPE, bando: 'PPE', desde: 0},
        {tipo: 'pais', pais: 'Francia', color: PFE, bando: 'Patriotas', desde: 0},
        {tipo: 'pais', pais: 'Hungría', color: PFE, bando: 'Patriotas', desde: 0},
        {tipo: 'pais', pais: 'Austria', color: PFE, bando: 'Patriotas', desde: 0},
        {tipo: 'pais', pais: 'Italia', color: ECR, bando: 'ECR', desde: 0},
        {tipo: 'pais', pais: 'Portugal', color: SD, bando: 'S&D', desde: 0},
        {tipo: 'leyenda', desde: 0.5},
        {tipo: 'titulo', texto: 'Europa vota: quién ganó dónde', subtitulo: 'Elecciones europeas, junio de 2024', desde: 0.2, hasta: 3.4, lectura: 'titulo'},
        // Un rótulo a la vez, al lado del nombre del país (no encima) y lejos del siguiente.
        {tipo: 'texto', texto: 'RN 31,4 %', en: [4.6, 44.6], desde: 3.6, hasta: 5.5},
        {tipo: 'texto', texto: 'CDU/CSU 30 %', en: [13.6, 53.9], desde: 5.6, hasta: 7.5},
        {tipo: 'texto', texto: 'FdI 28,8 %', en: [15.6, 40.7], desde: 7.6, hasta: 11.5},
        {tipo: 'texto', texto: 'PP 34,2 %', en: [-4.6, 37.5], desde: 11.6, hasta: 15.5},
        {tipo: 'texto', texto: 'KO 37,1 %', en: [21.8, 53.7], desde: 15.6, hasta: 17.5},
        {tipo: 'texto', texto: 'Fidesz 44,8 %', en: [20.8, 46.3], desde: 17.6, hasta: 19.5},
        {tipo: 'grafico', titulo: 'Escaños del Parlamento Europeo', unidad: 'escaños', fuente: F, desde: 19.8, hasta: 26.4,
          conclusion: 'El PPE vuelve a ser el primero', barras: [{etiqueta: 'PPE', valor: 188, color: PPE},
            {etiqueta: 'S&D', valor: 136, color: SD}, {etiqueta: 'Patriotas', valor: 84, color: PFE}, {etiqueta: 'ECR', valor: 78, color: ECR}]},
        {tipo: 'texto', texto: 'PPE + S&D + Renew: 401', en: [-6.0, 46.0], desde: 23.55, hasta: 26.4},
        {tipo: 'pin', en: [4.35, 50.85], texto: 'BRUSELAS', color: PPE, bando: 'PPE', desde: 26.55, hasta: 30},
        {tipo: 'titulo', texto: 'Gana el PPE', desde: 26.6, hasta: 30, lectura: 'cta'},
      ]});
    },
  },
  {
    id: 'catastrofe', pedido: 'Catástrofe natural: el terremoto de Turquía y Siria de 2023',
    // USGS: Mw 7,8 el 6-2-2023 a las 04:17, epicentro 37,226 N 37,014 E (Pazarcık); Mw 7,5 nueve horas después, 38,011 N
    // 37,196 E (Elbistan). AFAD: once provincias declaradas zona de desastre; 53 537 muertos en Turquía (Ministerio del
    // Interior, 5-2-2024). Registro con URL y fecha: servidor/datos/cifras-verificadas.json.
    async montar({llamar}) {
      const EPI = [37.014, 37.226], EPI2 = [37.196, 38.011];
      await plan(llamar, 'Terremoto de Turquía y Siria (6-2-2023) en 30 s: epicentro, réplica, radio, zona afectada y cifras oficiales.');
      await llamar('nuevo_proyecto', {nombre: 'El terremoto', duracion: 30});
      await llamar('planos_de_camara', {planos: [
        {tipo: 'zoom_in', desde: 0, duracion: 3.5, centro: EPI, zoom: 6.0},
        {tipo: 'plano_general', desde: 3.5, duracion: 4, centro: [36.5, 37.5], zoom: 5.0},
        {tipo: 'detalle', desde: 7.5, duracion: 4, centro: EPI, zoom: 7.0},
        {tipo: 'plano_medio', desde: 11.5, duracion: 4, centro: EPI2, zoom: 6.6},
        {tipo: 'cenital', desde: 15.5, duracion: 4, centro: [37.2, 37.4], zoom: 5.8},
        {tipo: 'zoom_out', desde: 19.5, duracion: 4, centro: [37, 37.3], zoom: 5.2},
        {tipo: 'plano_general', desde: 23.5, duracion: 3.5, centro: [36.8, 37.6], zoom: 5.0},
        {tipo: 'plano_general', desde: 27, duracion: 3, centro: EPI, zoom: 6.0},
      ]});
      await llamar('anadir_elementos', {elementos: [
        {tipo: 'pais', pais: 'Turquía', color: 'adversario', bando: 'Turquía', desde: 3.5, hasta: 27},
        {tipo: 'pais', pais: 'Siria', color: 'neutro', bando: 'Siria', desde: 3.5, hasta: 27},
        {tipo: 'leyenda', desde: 3.8, hasta: 27},
        {tipo: 'zona', en: EPI, estilo: 'objetivo', radioKm: 25, color: '#D0402F', desde: 0.3, hasta: 23.5, nombre: 'Epicentro'},
        {tipo: 'zona', en: EPI, estilo: 'area', radioKm: 200, color: '#D0402F', discontinua: true, desde: 15.5, hasta: 27, nombre: 'Zona afectada'},
        {tipo: 'zona', en: EPI2, estilo: 'objetivo', radioKm: 20, color: '#E08A2E', desde: 11.5, hasta: 19.5, nombre: 'Réplica'},
        {tipo: 'titulo', texto: '04:17: la tierra se abre', subtitulo: '6 de febrero de 2023', desde: 0.2, hasta: 3.5, lectura: 'titulo'},
        {tipo: 'texto', texto: 'Gaziantep', en: [37.38, 37.07], desde: 3.6, hasta: 5.5},
        {tipo: 'texto', texto: 'Malatya', en: [38.31, 38.35], desde: 5.6, hasta: 7.5},
        {tipo: 'pin', en: EPI, texto: 'PAZARCIK', color: '#D0402F', desde: 0.4, hasta: 3.5},
        {tipo: 'cifra', valor: 7.8, decimales: 1, prefijo: 'M ', etiqueta: 'Epicentro en Pazarcık (USGS)', desde: 7.8, hasta: 11.4},
        {tipo: 'cifra', valor: 7.5, decimales: 1, prefijo: 'M ', etiqueta: 'Nueve horas después, Elbistan (USGS)', desde: 11.8, hasta: 15.4},
        {tipo: 'texto', texto: '11 provincias (AFAD)', en: [38.6, 38.4], desde: 15.8, hasta: 19.4},
        {tipo: 'cifra', valor: 50000, prefijo: '+ ', etiqueta: 'muertos en Turquía (AFAD)', desde: 19.8, hasta: 23.4},
        // Traza aproximada de la falla de Anatolia Oriental (tramo roto el 6-2-2023, ≈ 350 km según el USGS): ilustrativa.
        {tipo: 'ruta', puntos: [[36.15, 36.25], [36.6, 36.9], [37.0, 37.2], [37.7, 37.8], [38.6, 38.3]], color: '#D0402F', discontinua: true,
          flecha: false, trazo: 2, nombre: 'Falla de Anatolia Oriental', desde: 23.55, hasta: 30},
        {tipo: 'pin', en: EPI, texto: 'PAZARCIK', color: '#D0402F', desde: 27.05, hasta: 30},
        {tipo: 'titulo', texto: 'Dos sismos en nueve horas', desde: 27.2, hasta: 30, lectura: 'cta'},
      ]});
    },
  },
  {
    // Ficha técnica (plano de detalle, referencia AI Telly): F-15E Strike Eagle del 48.º Ala en RAF Lakenheath.
    // Cifras de la ficha oficial de la USAF (af.mil, «F-15E Strike Eagle» fact sheet): dos turbofanes Pratt & Whitney F100,
    // cañón M61A1 de 20 mm con 500 proyectiles, Mach 2,5. Lakenheath: pista principal según OpenStreetMap (~100 m).
    id: 'ficha-tecnica', protagonistas: ['Reino Unido'], pedido: 'Ficha técnica: F-15E Strike Eagle', hoja: [2, 6.3, 10.8, 15.3, 19.5, 24],
    async montar({llamar}) {
      await plan(llamar, 'Strike Eagle (25,5 s): gancho sobre Lakenheath con el título; héroe en el cielo; holograma de los dos ' +
        'motores F100; rayos X del cañón M61A1; vista infrarroja del pod; vuelta al mapa con la cifra de cierre.');
      await llamar('nuevo_proyecto', {nombre: 'Strike Eagle', duracion: 25.5, fuente: 'USAF (ficha F-15E) · Natural Earth · AWS Terrain Tiles'});
      const BASE = [0.556, 52.409];
      await llamar('planos_de_camara', {planos: [
        {tipo: 'zoom_in', desde: 0, duracion: 4, centro: [-1.6, 53.2], zoom: 5.6},
        // Un plano por modo del detalle (4,5 s: cabe en el reel sin partir).
        ...[4, 8.5, 13, 17.5].map((desde) => ({tipo: 'detalle', desde, duracion: 4.5, centro: BASE, zoom: 10})),
        {tipo: 'zoom_out', desde: 21.5, duracion: 4, centro: [-1.6, 53.2], zoom: 5.4},
      ]});
      const D = {tipo: 'detalle', pieza: 'F-15E', pais: 'Estados Unidos', color: 'aliado', bando: 'Estados Unidos', en: BASE};
      await llamar('anadir_elementos', {elementos: [
        {tipo: 'pais', pais: 'Reino Unido', color: 'aliado', bando: 'Reino Unido', desde: 0, hasta: 4},
        {tipo: 'leyenda', desde: 0.4},
        {tipo: 'titulo', texto: 'Strike Eagle', subtitulo: 'F-15E · RAF Lakenheath', desde: 0.2, hasta: 4, lectura: 'titulo'},
        {tipo: 'pin', en: BASE, texto: 'LAKENHEATH', color: 'aliado', bando: 'Estados Unidos', desde: 0.3, hasta: 4},
        {...D, modo: 'heroe', cielo: 'nubes', desde: 4, hasta: 8.5, salida: 0},
        {...D, modo: 'holograma', parte: 'motores', rotulo: '2 × F100', desde: 8.5, hasta: 13, entrada: 0, salida: 0},
        {...D, modo: 'rayosx', parte: 'canon', rotulo: 'M61A1 · 20 MM', desde: 13, hasta: 17.5, entrada: 0, salida: 0},
        {...D, modo: 'ir', desde: 17.5, hasta: 21.5, entrada: 0},
        {tipo: 'pin', en: BASE, texto: 'LAKENHEATH', color: 'aliado', bando: 'Estados Unidos', desde: 21.5, hasta: 25.5},
        {tipo: 'titulo', texto: 'Mach 2,5', subtitulo: '500 proyectiles de 20 mm', desde: 21.6, hasta: 25.5, lectura: 'cta'},
      ]});
    },
  },
  {
    // Batalla histórica: Cannas, 2 de agosto de 216 a. C. (Polibio III 107–117; Livio XXII 44–52). Ejércitos: Polibio da
    // ≈ 80 000 infantes y 6 000 jinetes romanos (≈ 86 000) frente a ≈ 40 000 infantes y 10 000 jinetes de Aníbal (≈ 50 000).
    // Muertos romanos: Livio ≈ 48 200, Polibio ≈ 70 000 (Britannica, «Battle of Cannae», da 55 000–70 000; los modernos
    // discuten ambas). Bajas de Aníbal: Polibio ≈ 5 700 (Livio, 8 000). Canne della Battaglia (BT): 41,296 N 16,153 E
    // (41°17'44,7" N 16°09'11,9" E, italia-italy.org; comprobado en línea el 21-10, como Polibio III 113 y 117 en LacusCurtius); el sitio exacto del choque, junto al Aufidus (Ofanto), se discute. Posiciones de las piezas:
    // esquemáticas (no un despliegue medido). Sin tarjeta de Aníbal: no hay retrato libre fiable (el busto de Capua es
    // de atribución dudosa) y el catálogo de personajes empieza en 1900; su nombre va en el despliegue.
    id: 'batalla-historica', protagonistas: ['Roma', 'Cartago'], pedido: 'Batalla histórica: Cannas, 216 a. C.',
    hoja: [2, 6.5, 11.5, 16.5, 21.5, 26.5],
    // 9:16: el reencuadre deja el campo de batalla tan lejos que las piezas se funden en un bloque bajo las cifras. Sobre la
    // cámara ya reencuadrada por cambiar_formato (mismos planos, cortes y curvas): más cenital de 9 a 24 s (38° en vez de 55°)
    // para que las filas no se tapen unas a otras, y en el desenlace el ejército un poco más abajo para que «≈ 70 000» no lo tape.
    // También la formación abierta a lo alto (verticalBatalla con el campo): a 21,5 s los dos ejércitos eran un bloque.
    vertical: (ctx) => verticalBatalla(ctx, 1, 0.006, {campo: [16.153, 41.296]}),
    async montar({llamar}) {
      await plan(llamar, 'Cannas (28 s): gancho sobre el Mediterráneo de 216 a. C. con Roma y Cartago y el título; contexto: ' +
        'Aníbal en Italia y el lugar; despliegue de los dos ejércitos con piezas de época; el envolvimiento con flechas antiguas; ' +
        'desenlace con las cifras de Polibio y Livio; cierre.');
      await llamar('nuevo_proyecto', {nombre: 'Cannas', duracion: 28,
        fuente: 'Polibio III · Livio XXII · historical-basemaps · posiciones esquemáticas'});
      const C = [16.153, 41.296];
      const {j: km} = await llamar('medir', {puntos: [[12.48, 41.89], C]});
      const d = (dx, dy) => [+(C[0] + dx).toFixed(4), +(C[1] + dy).toFixed(4)];
      await llamar('planos_de_camara', {planos: [
        {tipo: 'zoom_in', desde: 0, duracion: 5, centro: [12.5, 39.0], zoom: 4.3},
        {tipo: 'plano_medio', desde: 5, duracion: 4, centro: [15.4, 41.0], zoom: 6.2},
        {tipo: 'detalle', desde: 9, duracion: 5, centro: d(0, 0.004), zoom: 12.6},
        {tipo: 'detalle', desde: 14, duracion: 5, centro: d(0, 0.006), zoom: 12.4},
        {tipo: 'plano_medio', desde: 19, duracion: 5, centro: d(0, 0.004), zoom: 11.6},
        {tipo: 'zoom_out', desde: 24, duracion: 4, centro: [14.5, 40.6], zoom: 5.4},
      ]});
      // Época: Roma y Cartago pintados en los planos de contexto; en el campo de batalla, el mapa del año sin relleno (las
      // piezas de cada bando, sobre un fondo rojo, no se verían).
      const bandos = [{nombre: 'Roma', color: '#B3362B', bando: 'Roma'}, {nombre: 'Cartago', color: '#2E5E9E', bando: 'Cartago'}];
      await llamar('epoca', {anio: -216, desde: 0, hasta: 9.2, paises: bandos});
      await llamar('epoca', {anio: -216, desde: 9, hasta: 24.2, fundido: 0.4, paises: [], fecha: false});
      await llamar('epoca', {anio: -216, desde: 24, hasta: null, fundido: 0.4, paises: bandos, fecha: false});
      const ROMA = {color: '#B3362B', bando: 'Roma'}, CAR = {color: '#2E5E9E', bando: 'Cartago'};
      const pieza = (modelo, en, b, rumbo, desde, tamano = 1.4) => ({tipo: 'modelo', modelo, en, ...b, rumbo, tamano, desde, hasta: 24});
      await llamar('anadir_elementos', {elementos: [
        {tipo: 'titulo', texto: 'Cannas', subtitulo: 'Agosto de 216 a. C.', desde: 0, hasta: 4.9, lectura: 'titulo', cruza: true},
        {tipo: 'pin', en: C, texto: 'CANNAS', color: '#B3362B', bando: 'Roma', desde: 5.05, hasta: 9},
        {tipo: 'ruta', puntos: [[12.48, 41.89], C], color: '#F7F1E3', trazo: 5, nombre: 'De Roma a Cannas', desde: 5.05, hasta: 9},
        {tipo: 'texto', en: [14.3, 39.9], texto: km.texto, desde: 5.3, hasta: 9},
        // Despliegue (esquema): legiones en el centro, caballería en las alas; Aníbal con la línea en media luna.
        ...[-0.012, 0, 0.012].map((x) => pieza('cohorte-romana', d(x, 0.006), ROMA, 180, 9.1)),
        pieza('estandarte-spqr', d(0, 0.014), ROMA, 180, 9.1, 0.9),
        pieza('caballeria-antigua', d(-0.026, 0.006), ROMA, 180, 9.1, 1.2),
        ...[-0.019, 0.019].map((x) => pieza('falange-hoplita', d(x, -0.008), CAR, 0, 9.3)),
        pieza('caballeria-antigua', d(0.028, -0.006), CAR, 0, 9.3, 1.2),
        pieza('caballeria-antigua', d(-0.03, -0.008), CAR, 0, 9.3, 1.2),
        {tipo: 'cifra', valor: 86000, prefijo: '≈ ', etiqueta: 'romanos contra ≈ 50 000 (Polibio)', desde: 9.4, hasta: 13.8, cruza: true},
        // Maniobra: las alas cierran por los flancos y la caballería por la retaguardia.
        {tipo: 'ruta', estilo: 'antigua', anchoKm: 0.12, ...CAR, nombre: 'Envolvimiento por la derecha', trazo: 3,
          puntos: [d(0.028, -0.004), d(0.034, 0.012), d(0.015, 0.024)], desde: 14.1, hasta: 24},
        {tipo: 'ruta', estilo: 'antigua', anchoKm: 0.12, ...CAR, nombre: 'Envolvimiento por la izquierda', trazo: 3,
          puntos: [d(-0.03, -0.006), d(-0.036, 0.01), d(-0.016, 0.024)], desde: 14.3, hasta: 24},
        {tipo: 'texto', texto: 'Envolvimiento', en: d(0, 0.026), desde: 14.4, hasta: 18.8},
        {tipo: 'cifra', valor: 70000, prefijo: '≈ ', etiqueta: 'muertos romanos · Livio: 48 000', desde: 19.2, hasta: 23.6, cruza: true},
        {tipo: 'texto', texto: '≈ 5 700 de Aníbal', en: d(0, -0.02), desde: 19.6, hasta: 23.6},
        {tipo: 'zona', en: C, estilo: 'objetivo', radioKm: 10, color: '#B3362B', bando: 'Roma', nombre: 'Campo de Cannas', desde: 24.05, hasta: 28},
        {tipo: 'titulo', texto: 'Un ejército, rodeado', subtitulo: 'En un solo día', desde: 24.2, hasta: 28, lectura: 'cta'},
      ]});
    },
  },
  // ── Batalla histórica, parte 2: Gaugamela, Hastings y Waterloo con la plantilla de Cannas ──────────────────────────
  // Gaugamela, 1 de octubre de 331 a. C. Arriano, Anábasis III 8 y 12 (trad. Chinnock, 1893; Proyecto Gutenberg 46976,
  // leído el 24-10-2026): Darío, «40,000 cavalry, 1,000,000 infantry, and 200 scythe-bearing chariots»; Alejandro, «7,000
  // cavalry and about 40,000 infantry» (≈ 47 000). Los modernos dan a Persia ≈ 50 000–250 000 (Wikipedia, «Battle of
  // Gaugamela», que cita a Clark y Turner, Brill, 2017). Muertos persas: Curcio 40 000, Diodoro 90 000, Arriano 300 000
  // («said to have been»); de Alejandro, «about 100» (Arriano III 15). Lugar: Tel Gomel, al norte de Erbil, 36,56 N 43,44 E
  // (Wikipedia; se discute: Marciak y otros, «Iraq» 83, 2021). Fronteras: las de 400 a. C. (la instantánea de 323 ya es el
  // imperio de Alejandro): Persia entera y Grecia, como al empezar la campaña (334). Darío salió de Babilonia (Arriano III 7).
  // Piezas: carros falcados (pieza propia, src/ejercitos-antiguos.ts), elefantes (Arriano III 8: 15), caballería
  // en las alas; Alejandro con los Compañeros a la derecha, falange en el centro. Posiciones esquemáticas.
  batallaHistorica({
    id: 'gaugamela', nombre: 'Gaugamela', anioTexto: '331 a. C.', subtitulo: 'Octubre de 331 a. C.', anio: -331, fronteras: -400, sube: 0.5, maniobra9x16: 0.008,
    // 9:16, desenlace (21,5 s): los ejércitos salían en un bloque prieto entre la cifra y la nota; formación más abierta
    // a lo alto, cámara más cerca y más al norte, y la nota de bajas dentro de la etiqueta de la cifra.
    formacion9x16: [1, 1.55], desenlace9x16: {zoom: 0.2, sube: 0.03, notaEnCifra: 'Alejandro ≈ 100'},
    campo: [43.44, 36.56], capital: {nombre: 'Babilonia', en: [44.4209, 32.5422]},
    gancho: {centro: [31.5, 37.0], zoom: 4.0}, contexto: {centro: [43.9, 34.6], zoom: 5.0, rotulo: [42.4, 34.4], rotulo9x16: [44.75, 34.3]},
    // 9:16: el gancho más al oeste, para que Grecia (Macedonia) entre entera junto a Persia y la leyenda diga los dos.
    gancho9x16: {lon: 27.5, zoom: 0.2},
    // 9:16, contexto: más cerca y centrado en la mitad de la ruta, para que se vea entera de Babilonia a Gaugamela.
    contexto9x16: {zoom: 1.1, lat: 34.6, trazo: 1.2},
    cierre: {centro: [41.5, 35.0], zoom: 5.0},
    bandos: [{nombre: 'Imperio aqueménida', color: '#B3362B', bando: 'Persia'}, {nombre: 'Ciudades griegas', color: '#2E5E9E', bando: 'Macedonia'}],
    A: {color: '#B3362B', bando: 'Persia'}, B: {color: '#2E5E9E', bando: 'Macedonia'}, pin: {color: '#B3362B', bando: 'Persia'},
    plan: 'Gaugamela (28 s): gancho sobre Persia y Grecia (fronteras de 400 a. C.) con el título; contexto: el lugar y la ' +
      'distancia desde Babilonia; despliegue: carros, elefantes y caballería persas frente a la falange y los Compañeros; la ' +
      'cuña de Alejandro con flechas antiguas; desenlace con las cifras de Arriano, Diodoro y Curcio; cierre.',
    fuente: 'Arriano III · Diodoro XVII · Curcio IV · historical-basemaps · posiciones esquemáticas',
    piezas: (d, A, B, pieza) => [
      ...[-0.012, 0.012].map((x) => pieza('carro-falcado', d(x, 0.002), A, 180, 9.1, 1.2)),
      pieza('elefante-de-guerra', d(0, 0.006), A, 180, 9.1, 1.2),
      ...[-0.012, 0.012].map((x) => pieza('arqueros-antiguos', d(x, 0.012), A, 180, 9.1)),
      ...[-0.024, 0.024].map((x) => pieza('caballeria-antigua', d(x, 0.006), A, 180, 9.1, 1.2)),
      ...[-0.01, 0.01].map((x) => pieza('falange-hoplita', d(x, -0.008), B, 0, 9.3)),
      pieza('caballeria-antigua', d(0.024, -0.006), B, 0, 9.3, 1.2),
      pieza('caballeria-antigua', d(-0.022, -0.006), B, 0, 9.3, 1.2),
    ],
    efectivos: {valor: 47000, prefijo: '≈ ', etiqueta: 'macedonios · persas: 50 000–250 000'},
    // Alejandro abre a la derecha, los persas lo siguen y se abre un hueco en su centro: la cuña entra hacia Darío.
    maniobra: (d, A, B, ruta) => [
      ruta(B, 'Alejandro, a la derecha', [d(0.024, -0.004), d(0.032, 0.0), d(0.028, 0.006)], 14.1),
      ruta(B, 'La cuña, hacia Darío', [d(0.028, 0.006), d(0.016, 0.004), d(0.002, 0.012)], 14.3),
      {tipo: 'texto', texto: 'La cuña', en: d(0, 0.026), desde: 14.4, hasta: 18.8},
    ],
    bajas: {valor: 90000, prefijo: '≈ ', etiqueta: 'persas (Diodoro) · Curcio: 40 000'},
    notaBajas: '≈ 100 de Alejandro',
    final: {texto: 'Darío huye', subtitulo: 'El Imperio persa, vencido'},
  }),
  // Hastings, 14 de octubre de 1066 (Crónica anglosajona; Tapiz de Bayeux). Efectivos: no hay cifras de la época que
  // sirvan; estimaciones modernas de 7 000–12 000 normandos y 5 000–13 000 ingleses (Wikipedia, «Battle of Hastings», con
  // Gravett, Lawson y Marren). Combate de las 9 h al anochecer (≈ 9 h); Haroldo II muere. Lugar: la abadía de Battle, cuyo
  // altar marca según la tradición dónde murió Haroldo: 50,915 N 0,486 E (OpenStreetMap, Nominatim, 24-10-2026); el sitio
  // exacto se discute (Caldbec Hill). Fronteras: las de 1000 (antes de la conquista; la de 1100 ya es anglonormanda): se
  // pinta el reino de Francia como bando normando porque Normandía era un ducado suyo y la fuente no la separa. Piezas: el
  // muro de escudos anglosajón (pieza propia, con huscarles y hachas danesas), arqueros y caballeros
  // normandos; la maniobra son las huidas fingidas (Guillermo de Poitiers). Guillermo fue coronado el 25-12-1066.
  batallaHistorica({
    id: 'hastings', nombre: 'Hastings', anioTexto: '1066', subtitulo: '14 de octubre de 1066', anio: 1066, fronteras: 1000, sube: 0.5,
    campo: [0.486, 50.915], capital: {nombre: 'Londres', en: [-0.1276, 51.5072]},
    gancho: {centro: [0.5, 50.2], zoom: 4.9}, contexto: {centro: [0.2, 51.2], zoom: 8.1, rotulo: [-0.12, 51.36]},
    cierre: {centro: [0.6, 50.6], zoom: 6.2},
    bandos: [{nombre: 'Inglaterra', color: '#B3362B', bando: 'Inglaterra'}, {nombre: 'Reino de Francia', color: '#2E5E9E', bando: 'Normandos'}],
    A: {color: '#B3362B', bando: 'Inglaterra'}, B: {color: '#2E5E9E', bando: 'Normandos'}, pin: {color: '#B3362B', bando: 'Inglaterra'},
    plan: 'Hastings (28 s): gancho sobre Inglaterra y Francia (fronteras de 1000) con el título; contexto: el lugar y la ' +
      'distancia desde Londres; despliegue: el muro de escudos de Haroldo en la loma frente a arqueros y caballeros ' +
      'normandos; las huidas fingidas con flechas antiguas; desenlace con las horas de combate y la muerte de Haroldo; cierre.',
    fuente: 'Crónica anglosajona · Tapiz de Bayeux · efectivos: estimaciones modernas · historical-basemaps · posiciones esquemáticas',
    piezas: (d, A, B, pieza) => [
      ...[-0.014, 0, 0.014].map((x) => pieza('muro-de-escudos', d(x, 0.006), A, 180, 9.1)),
      ...[-0.012, 0.012].map((x) => pieza('arqueros-antiguos', d(x, -0.006), B, 0, 9.3)),
      ...[-0.026, 0, 0.026].map((x) => pieza('caballeros', d(x, -0.012), B, 0, 9.3, 1.2)),
      pieza('pendon-medieval', d(0.013, -0.013), B, 0, 9.3, 0.9),
    ],
    efectivos: {valor: 12000, prefijo: '7.000–', etiqueta: 'normandos · ingleses: 5 000–13 000'},
    // Huidas fingidas: la caballería normanda sube, se retira y arrastra a parte del muro inglés fuera de la loma.
    maniobra: (d, A, B, ruta) => [
      ruta(B, 'Huida fingida por la izquierda', [d(-0.026, -0.01), d(-0.02, 0.002), d(-0.034, -0.008)], 14.1),
      ruta(B, 'Huida fingida por la derecha', [d(0.026, -0.01), d(0.02, 0.002), d(0.034, -0.008)], 14.3),
      {tipo: 'texto', texto: 'Huida fingida', en: d(0, 0.026), desde: 14.4, hasta: 18.8},
    ],
    bajas: {valor: 9, prefijo: '≈ ', sufijo: ' horas', etiqueta: 'de combate · muere Haroldo II'},
    notaBajas: 'Bajas: sin cifras fiables',
    final: {texto: 'Inglaterra, normanda', subtitulo: 'Guillermo I, rey'},
  }),
  // Waterloo, 18 de junio de 1815. Efectivos y bajas (Wikipedia, «Battle of Waterloo», con Clodfelter 2017, Barbero 2005 y
  // Hofschröer 1999): Napoleón 72 000–73 000; Wellington ≈ 68 000; prusianos de Blücher ≈ 50 000 en combate; bajas
  // francesas 24 000–26 000 más ≈ 8 000 prisioneros; de la coalición ≈ 24 000 (Wellington 17 000, Prusia 7 000). Lugar: la
  // Butte du Lion, 50,678 N 4,405 E (OpenStreetMap, Nominatim, 24-10-2026). Fronteras de 1815 con la corrección de
  // scripts/epocas_antiguas.py (Bélgica en el Reino Unido de los Países Bajos, no en Austria). Piezas: líneas británicas
  // (infantería de línea a dos filas, casacas rojas) en la loma de Mont-Saint-Jean, columnas y artillería francesas al sur; la maniobra es la
  // llegada de los prusianos por el este (Plancenoit) y el último ataque de la Guardia. Napoleón abdicó el 22-6-1815.
  batallaHistorica({
    id: 'waterloo', nombre: 'Waterloo', anioTexto: '1815', subtitulo: '18 de junio de 1815', anio: 1815, maniobra9x16: 0.008,
    // Waterloo ya tiene filas hondas (coraceros abajo): en 9:16 la formación no se abre (se saldría por abajo).
    formacion9x16: [1, 1],
    campo: [4.4048, 50.6784], capital: {nombre: 'Bruselas', en: [4.3517, 50.8467]},
    gancho: {centro: [4.0, 49.6], zoom: 4.9}, contexto: {centro: [4.37, 50.75], zoom: 10.8, rotulo: [4.31, 50.81]},
    cierre: {centro: [4.2, 50.3], zoom: 6.4},
    bandos: [{nombre: 'Francia', color: '#2E5E9E', bando: 'Francia'},
      ...['Reino Unido', 'Reino Unido de los Países Bajos', 'Prusia'].map((nombre) => ({nombre, color: '#B3362B', bando: 'Coalición'}))],
    A: {color: '#B3362B', bando: 'Coalición'}, B: {color: '#2E5E9E', bando: 'Francia'}, pin: {color: '#2E5E9E', bando: 'Francia'},
    plan: 'Waterloo (28 s): gancho sobre Europa en 1815 con Francia y la coalición y el título; contexto: el lugar y la ' +
      'distancia desde Bruselas; despliegue: las líneas de Wellington en la loma frente a las columnas y cañones de ' +
      'Napoleón; la llegada de los prusianos y el ataque de la Guardia con flechas antiguas; desenlace con las bajas; cierre.',
    fuente: 'Clodfelter (2017) · Barbero (2005) · historical-basemaps (corregido) · posiciones esquemáticas',
    piezas: (d, A, B, pieza) => [
      ...[-0.014, 0, 0.014].map((x) => pieza('infanteria-de-linea', d(x, 0.006), A, 180, 9.1)),
      ...[-0.01, 0.01].map((x) => pieza('infanteria-napoleonica', d(x, -0.008), B, 0, 9.3)),
      // Las cargas de coraceros de Ney contra los cuadros de Wellington (tarde del 18 de junio).
      pieza('coraceros', d(-0.026, -0.006), B, 0, 9.3, 1.2),
      ...[-0.018, 0.018].map((x) => pieza('canon-de-campana', d(x, -0.002), B, 0, 9.3, 1.2)),
      pieza('aguila-napoleonica', d(0.013, -0.013), B, 0, 9.3, 0.9),
      pieza('infanteria-de-linea', d(0.04, -0.002), A, 270, 14.1),
    ],
    efectivos: {valor: 73000, prefijo: '≈ ', etiqueta: 'franceses · Wellington: ≈ 68 000'},
    maniobra: (d, A, B, ruta) => [
      ruta(A, 'Llegan los prusianos', [d(0.052, 0.012), d(0.044, 0.002), d(0.03, -0.008)], 14.1),
      ruta(B, 'Ataque de la Guardia', [d(0, -0.004), d(-0.004, 0.0), d(-0.002, 0.004)], 14.3),
      {tipo: 'texto', texto: 'Llega Blücher', en: d(0, 0.026), desde: 14.4, hasta: 18.8},
    ],
    bajas: {valor: 25000, prefijo: '≈ ', etiqueta: 'bajas francesas · aliadas: ≈ 24 000'},
    notaBajas: '+ ≈ 8 000 prisioneros',
    final: {texto: 'Napoleón, vencido', subtitulo: 'Abdica el 22 de junio'},
  }),
];
