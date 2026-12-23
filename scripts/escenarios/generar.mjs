// Generador de los escenarios de la galería (npm run escenarios). Lee los guiones de escenarios.mjs, valida la cámara
// con las reglas del director (servidor/direccion.mjs: 0 avisos o falla), comprueba que las rutas por mar no pisen
// tierra, que los nombres de cada época existan en public/data/historico y que la línea de fuente quepa, y escribe:
//   public/escenarios/<id>.16x9.json  y  <id>.9x16.json   proyectos completos de Electric Eye
//   public/escenarios/indice.json                          índice de la galería (src/galeria.ts)
//   scripts/escenarios/guiones/NN-id.json                   guion editorial: planos, locución, elementos, dudas y fuentes
// Las miniaturas se hacen después con scripts/miniaturas-escenarios.mjs.
//
// Uso: node scripts/escenarios/generar.mjs [--comprobar]   (--comprobar: no escribe nada, solo valida)
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {BANDOS, CAMARA, avisosCamara, colorDe, hileraDeFichas, montarPlanos, planosDe, vistaAprox} from '../../servidor/direccion.mjs';
import {avisoPais, exigirModelo} from '../../servidor/catalogo3d.mjs';
import {ESCENARIOS} from './escenarios.mjs';
import {asignarBandos} from '../../servidor/bandos-leyenda.mjs';
import {reencuadrar} from '../../servidor/reencuadre.mjs';
import {adaptarCamaraReel, avisosReel} from '../../servidor/planos-cine.mjs';
import {conZonaEpoca} from '../../servidor/zona-epoca.mjs';
import {duracionPropuesta, revisarPlanosTexto, textoDeLectura} from '../../servidor/lectura.mjs';
import {normalizar, recortarVidas} from '../../servidor/vida-guion.mjs';
import {ajustarLectura, sinFallosNuevos} from '../../servidor/legibilidad.mjs';
import {rellenosConElCorte} from '../../servidor/rellenos-corte.mjs';
const {revisarProyecto} = await import('../../servidor/mcp.mjs');

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SALIDA = join(RAIZ, 'public', 'escenarios');
const GUIONES = join(RAIZ, 'scripts', 'escenarios', 'guiones');
const soloComprobar = process.argv.includes('--comprobar');
const leer = (...r) => JSON.parse(readFileSync(join(RAIZ, ...r), 'utf8'));

// ── Datos del motor ─────────────────────────────────────────────────────────────────────────────────────────
const POLIS = new Map(); // iso → MultiPolygon (1:50m, las mismas que usa el barrido territorial del editor)
for (const f of leer('public', 'data', 'paises-50m.geojson').features) {
  const iso = f.properties?.iso;
  if (iso && f.geometry) POLIS.set(iso, f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates);
}
const NOMBRES = new Map(leer('public', 'data', 'paises-etiquetas.geojson').features.map((f) => [f.properties.iso, f.properties.nombre]));
const PUNTO_PAIS = new Map(leer('public', 'data', 'paises-etiquetas.geojson').features.map((f) => [f.properties.iso, f.geometry.coordinates]));
// Punto del país de hoy y, para la regla 12, la forma de las zonas de época (servidor/zona-epoca.mjs).
const lugar = conZonaEpoca((iso) => PUNTO_PAIS.get(iso));
const CATALOGO = leer('public', 'data', 'tematicas', 'catalogo.json');
const HISTORICO = leer('public', 'data', 'historico', 'indice.json');
const ANIOS = HISTORICO.anios;
const anioConDatos = (a) => ANIOS.filter((x) => x <= a).pop() ?? ANIOS[0];
const SERIES = Object.fromEntries(['ocupado-serie', 'ocupado-oficial'].map((n) => [n, leer('public', 'data', 'historico', `${n}.geojson`).features.map((f) => f.properties.fecha).sort()]));

// Geometrías de las entidades de cada época (para los barridos con época).
const ENTIDADES = new Map(); // `${año}|${nombre}` → MultiPolygon
const entidad = (anio, nombre) => {
  const a = anioConDatos(anio);
  if (!ENTIDADES.has(`${a}|`)) {
    for (const f of leer('public', 'data', 'historico', `mundo_${a}.geojson`).features) {
      const q = f.properties ?? {};
      if (q.tipo || !f.geometry) continue;
      const mp = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      for (const k of [q.es, q.grupo].filter(Boolean)) ENTIDADES.set(`${a}|${k}`, [...(ENTIDADES.get(`${a}|${k}`) ?? []), ...mp]);
    }
    ENTIDADES.set(`${a}|`, []);
  }
  return ENTIDADES.get(`${a}|${nombre}`) ?? null;
};

const dentroAnillo = ([x, y], anillo) => {
  let d = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i];
    const [xj, yj] = anillo[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
};
const dentroPoli = (p, poli) => dentroAnillo(p, poli[0]) && !poli.slice(1).some((h) => dentroAnillo(p, h));
const paisEn = (p) => {
  for (const [iso, mp] of POLIS) if (mp.some((poli) => dentroPoli(p, poli))) return iso;
  return null;
};
const R = Math.PI / 180;
const km = (a, b) => 6371 * Math.acos(Math.min(1, Math.sin(a[1] * R) * Math.sin(b[1] * R) + Math.cos(a[1] * R) * Math.cos(b[1] * R) * Math.cos((b[0] - a[0]) * R)));

/** Igual que barrido() de src/capas.ts: fracción del país que deja detrás un frente recto que pasa por `punto`. */
const fraccionFrente = (mp, direccion, punto) => {
  const pts = mp.flatMap((pol) => pol[0]);
  const lon0 = (Math.min(...pts.map((q) => q[0])) + Math.max(...pts.map((q) => q[0]))) / 2;
  const lat0 = (Math.min(...pts.map((q) => q[1])) + Math.max(...pts.map((q) => q[1]))) / 2;
  const k = Math.cos(lat0 * R);
  const ux = Math.sin(direccion * R);
  const uy = Math.cos(direccion * R);
  const proy = (q) => (q[0] - lon0) * k * ux + (q[1] - lat0) * uy;
  const vals = pts.map(proy);
  const [min, max] = [Math.min(...vals), Math.max(...vals)];
  return Math.round(((proy(punto) - min) / (max - min)) * 1000) / 1000;
};

/** Puntos de una ruta marítima que caen en tierra (se ignoran los 12 km de cada extremo: puertos). */
const tramosEnTierra = (puntos) => {
  const porTramo = new Map();
  const total = puntos.slice(1).reduce((s, p, i) => s + km(puntos[i], p), 0);
  let rec = 0;
  for (let i = 1; i < puntos.length; i++) {
    const [a, b] = [puntos[i - 1], puntos[i]];
    const L = km(a, b);
    const n = Math.max(2, Math.ceil(L / 4));
    for (let s = 0; s <= n; s++) {
      const q = [a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n];
      const d = rec + (L * s) / n;
      if (d < 12 || d > total - 12 || porTramo.has(i)) continue;
      const iso = paisEn(q);
      if (iso) porTramo.set(i, {en: q.map((v) => Math.round(v * 100) / 100), pais: iso, tramo: i});
    }
    rec += L;
  }
  return [...porTramo.values()];
};

// ── Elementos: como completar() de servidor/mcp.mjs (sin retratos ni imágenes) ──────────────────────────────
let nId = 0;
const nuevoId = () => `e${(nId++).toString(36).padStart(4, '0')}`;
const PAPEL_FICHA = '#FCFEF5';
const creditoCapa = (c) => {
  const literal = /(?:Crédito|Atribución):\s*«([^»]+)»/.exec(c.notas ?? '')?.[1];
  const libre = /dominio público|cc0|public domain/i.test(c.licencia ?? '');
  if (literal) return libre || /\bCC\b|licen/i.test(literal) ? literal.trim() : `${literal.trim()}, ${c.licencia}`;
  const fuente = String(c.fuente ?? c.id).replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  return libre ? fuente : `${fuente}, ${c.licencia}`;
};
// Créditos cortos (la atribución completa está en public/ATRIBUCIONES.md).
const CREDITO_CORTO = {'rutas-maritimas': 'Rutas: P. Benden (CC BY 4.0)', densidad: 'Población: GHS-POP 2025 (JRC, CC BY 4.0)'};
const finDelPlano = (camara, t) => planosDe(camara ?? []).slice(1).map((pl) => pl[0].t).find((c) => c > t + 1e-6) ?? null;

/** Sin «hasta», un título o una cifra duran lo que tardan en leerse (servidor/lectura.mjs, como completar() del conector). */
const hastaLectura = (e, desde) => {
  const q = textoDeLectura({...e, desde});
  return q ? Math.round((desde + duracionPropuesta(q.tipo, q.texto)) * 100) / 100 : desde + 4;
};
const completar = (e, p, avisos) => {
  const base = {id: nuevoId(), desde: e.desde ?? 0, hasta: e.hasta ?? null, oculto: false};
  const color = colorDe;
  const bando = e.bando ? {bando: e.bando} : {};
  const epoca = e.epoca ? {epoca: e.epoca} : {};
  const ficha = (x) => ({...base, tipo: 'pin', nombre: x.nombre ?? 'Ficha', en: x.en, texto: x.texto ?? '', color: color(x.color, BANDOS.aliado),
    estilo: 'ficha', etiqueta: x.etiqueta ?? (x.texto ? 'papel' : 'ninguna'), icono: x.icono ?? '🪖', fondo: x.fondo ?? 'color',
    tamano: x.tamano ?? 1, fundido: x.fundido ?? 0.2, forma: ['peana', 'unidad'].includes(x.forma) ? x.forma : 'hexagono',
    ...(x.rumbo != null ? {rumbo: Number(x.rumbo)} : {}), ...(x.bandera ? {bandera: x.bandera} : {}), ...(x.rotulo ? {rotulo: x.rotulo} : {}),
    ...(x.pais ? {pais: x.pais} : {})});
  // Pieza 3D del catálogo (servidor/catalogo3d.json): existe, y lleva la pintura del país si la pieza la admite.
  const pieza = (nombre, pais) => {
    const pz = exigirModelo(nombre, 'modelo');
    const aviso = avisoPais(pz, pais);
    if (aviso) avisos.push(aviso);
    return {pz, pais: pz.pintura ? (pais ?? pz.origen) : undefined};
  };
  switch (e.tipo) {
    case 'pais':
      return {...base, tipo: 'pais', nombre: e.nombre ?? NOMBRES.get(e.pais) ?? e.pais, iso: e.pais, color: color(e.color, BANDOS.adversario),
        opacidad: e.opacidad ?? 1, borde: e.borde ?? true, pulso: e.pulso ?? false, fundido: e.fundido ?? 0.6, ...epoca, ...bando,
        ...(e.dejure ? {dejure: true} : {})};
    case 'territorio':
      return {...base, tipo: 'territorio', nombre: e.nombre ?? `Avance en ${NOMBRES.get(e.pais) ?? e.pais}`, iso: e.pais, color: color(e.color, BANDOS.aliado),
        opacidad: e.opacidad ?? 1, direccion: e.direccion ?? 0, avance: e.avance ?? 3, hasta_fraccion: e.hasta_fraccion ?? 1,
        fundido: e.fundido ?? 0.3, ...epoca, ...bando, ...(e.limite ? {limite: e.limite} : {}), ...(e.trama ? {trama: true, ...(e.color2 ? {color2: color(e.color2, BANDOS.adversario)} : {})} : {})};
    case 'epoca':
      return {...base, tipo: 'epoca', nombre: `Época ${e.anio}`, anio: e.anio, fundido: e.fundido ?? 1.5, ...(e.rotulos === false ? {rotulos: false} : {}),
        ...(e.fronteras != null ? {fronteras: e.fronteras} : {})};
    case 'frente':
      return {...base, tipo: 'frente', nombre: `Frente (${e.datos})`, datos: e.datos, ...(e.fechas ? {fechas: e.fechas} : {}), avance: e.avance ?? 6,
        color: color(e.color, BANDOS.adversario), opacidad: e.opacidad ?? 1, linea: e.linea !== false, dentado: e.dentado !== false, pais: e.pais ?? 'UKR',
        bando: e.bando ?? 'Ocupado por Rusia', rotuloFecha: e.rotuloFecha !== false, fundido: e.fundido ?? 0.6};
    case 'fecha':
      return {...base, tipo: 'fecha', nombre: e.texto ? `Fecha ${e.texto}` : 'Fecha', texto: e.texto ?? '', fundido: e.fundido ?? 0.4,
        ...(e.posicion ? {posicion: e.posicion} : {})};
    case 'leyenda':
      return {...base, tipo: 'leyenda', nombre: 'Leyenda', fundido: e.fundido ?? 0.5,
        ...(e.entradas ? {entradas: e.entradas.map((x) => ({color: color(x.color, BANDOS.adversario), texto: x.texto}))} : {})};
    case 'ficha':
      return ficha(e);
    case 'unidad':
      return {...ficha({...e, forma: 'unidad'}), nombre: e.nombre ?? `${e.icono} (${e.bandera ?? ''})`};
    case 'modelo': {
      // {tipo: 'modelo', modelo: 'type-055', pais: 'CHN', en, rumbo}: pieza del catálogo con la pintura de su país.
      const {pz, pais} = pieza(e.modelo, e.pais);
      return {...ficha({...e, forma: 'unidad', icono: pz.clave, pais, bandera: e.bandera ?? e.pais}), nombre: e.nombre ?? pz.nombre};
    }
    case 'emblema':
    case 'lider':
      // Sin retrato de dominio público disponible sin conexión, el líder sale como ficha de emblema con su apellido.
      return {...ficha({...e, icono: e.icono ?? 'mando', color: PAPEL_FICHA, fondo: 'blanco', forma: 'hexagono'}),
        hasta: e.hasta !== undefined ? e.hasta : finDelPlano(p.camara, base.desde), nombre: e.nombre ?? `Emblema ${e.rotulo ?? e.icono}`, etiqueta: 'ninguna',
        icono: String(e.icono ?? 'mando')};
    case 'hilera': {
      const vista = vistaAprox(p.camara, base.desde);
      const h = hileraDeFichas(e.puntos, {n: e.n, paso: e.paso, zoom: e.zoom ?? vista?.zoom ?? 6, tamano: e.tamano ?? 1});
      avisos.push(...h.avisos.map((a) => `${e.nombre ?? 'Hilera'} (${base.desde} s): ${a}`));
      const rumbo = e.rumbo ?? vista?.rumbo;
      return h.puntos.map((en, i) => ({...ficha({...e, en, nombre: `${e.nombre ?? 'Hilera'} ${i + 1}`, ...(rumbo != null ? {rumbo} : {})}),
        desde: +(base.desde + i * (e.escalonado ?? 0.12)).toFixed(2)}));
    }
    case 'pin':
      return {...base, tipo: 'pin', nombre: e.nombre ?? e.texto ?? 'Pin', en: e.en, texto: e.texto ?? '', color: color(e.color, BANDOS.bloque),
        estilo: e.estilo ?? 'pulso', etiqueta: e.etiqueta ?? 'papel', fundido: e.fundido ?? 0.3};
    case 'ruta':
      return {...base, tipo: 'ruta', nombre: e.nombre ?? 'Ruta', puntos: e.puntos, color: color(e.color, BANDOS.bloque), grosor: e.grosor ?? 4,
        discontinua: e.discontinua ?? true, flecha: e.flecha ?? true, forma: e.forma ?? (e.puntos.length === 2 ? 'arco' : 'recta'),
        trazo: e.trazo ?? 2, fundido: e.fundido ?? 0.2, estilo: e.estilo === 'ataque' ? 'ataque' : 'linea',
        ...(e.estilo === 'ataque' ? {anchoKm: e.anchoKm ?? 60} : {}),
        ...(e.movil ? (/^[a-z0-9-]+$/.test(e.movil) && e.paisMovil !== undefined ? (({pz, pais}) => ({movil: pz.clave, tamanoMovil: e.tamanoMovil ?? 1, ...(pais ? {paisMovil: pais} : {})}))(pieza(e.movil, e.paisMovil))
          : {movil: String(e.movil), tamanoMovil: e.tamanoMovil ?? 1}) : {})};
    case 'texto':
      return {...base, tipo: 'texto', nombre: e.nombre ?? e.texto ?? 'Texto', en: e.en, texto: e.texto ?? '', tamano: e.tamano ?? 26,
        color: e.color ?? '#3E362F', mayusculas: e.mayusculas ?? true, cursiva: e.cursiva ?? false, espaciado: e.espaciado ?? 0.2, fundido: e.fundido ?? 0.4};
    case 'zona':
      return {...base, tipo: 'zona', nombre: e.nombre ?? 'Zona', en: e.en, radioKm: e.radioKm ?? 150,
        color: color(e.color, e.estilo === 'radar' ? '#3FD06A' : BANDOS.bloque), discontinua: e.discontinua ?? false, estilo: e.estilo ?? 'area',
        fundido: e.fundido ?? 0.5, ...(e.trama ? {trama: true, ...(e.color2 ? {color2: color(e.color2, BANDOS.adversario)} : {})} : {})};
    case 'situacion':
      return {...base, tipo: 'situacion', nombre: 'Situación', posicion: e.posicion ?? 'abajo-derecha', paises: e.paises, color: color(e.color, BANDOS.adversario),
        fundido: e.fundido ?? 0.5};
    case 'cifra':
      return {...base, tipo: 'cifra', nombre: e.etiqueta ?? 'Cifra', valor: Number(e.valor), prefijo: e.prefijo ?? '', sufijo: e.sufijo ?? '',
        etiqueta: e.etiqueta ?? '', decimales: e.decimales ?? 0, posicion: e.posicion ?? 'derecha', crece: e.crece ?? 1.5,
        color: color(e.color, BANDOS.bloque), hasta: e.hasta ?? hastaLectura(e, base.desde), fundido: e.fundido ?? 0.4};
    case 'trafico': {
      let L = 0;
      for (let i = 1; i < e.puntos.length; i++) L += km(e.puntos[i - 1], e.puntos[i]);
      return {...base, tipo: 'trafico', nombre: e.nombre ?? 'Tráfico', puntos: e.puntos, barcos: e.barcos ?? Math.max(8, Math.min(30, Math.round(L / 45))),
        vuelta: e.vuelta ?? 24, sentido: e.sentido === 'ida' ? 'ida' : 'ambos', color: color(e.color, '#2E6F8E'), anchoKm: e.anchoKm ?? 25,
        modelo: e.modelo ?? 'mixto', tamano: e.tamano ?? 0.85, carril: e.carril ?? true, fundido: e.fundido ?? 0.8};
    }
    case 'titulo':
      return {...base, tipo: 'titulo', nombre: 'Título', texto: e.texto ?? '', subtitulo: e.subtitulo ?? '', posicion: e.posicion ?? 'arriba',
        hasta: e.hasta ?? hastaLectura({...e, tipo: 'titulo', subtitulo: e.subtitulo ?? ''}, base.desde), fundido: e.fundido ?? 0.4};
    case 'grafico':
      return {...base, tipo: 'grafico', nombre: e.titulo ?? 'Gráfico', titulo: e.titulo ?? '', unidad: e.unidad ?? '',
        barras: e.barras.map((b) => ({etiqueta: b.etiqueta, valor: b.valor, ...(b.color ? {color: color(b.color, '#8C5A3C')} : {})})),
        posicion: e.posicion ?? 'derecha', crece: e.crece ?? 1.5, fundido: e.fundido ?? 0.5,
        ...Object.fromEntries(['conclusion', 'prefijo', 'sufijo', 'fuente'].filter((k) => e[k]).map((k) => [k, e[k]]))};
    case 'capa': {
      const c = CATALOGO.find((x) => x.id === e.capa);
      if (!c) throw new Error(`Capa desconocida ${e.capa}`);
      return {...base, tipo: 'capa', nombre: c.nombre, capa: c.id, color: e.color ? color(e.color, '') : '', opacidad: e.opacidad ?? 1,
        ...(e.filtro ? {filtro: e.filtro} : {}), ...(e.como ? {como: e.como} : {}), estilo: e.estilo ?? {}, revela: e.revela ?? 2, direccion: e.direccion ?? 90,
        credito: CREDITO_CORTO[c.id] ?? creditoCapa(c), fundido: e.fundido ?? 0.6};
    }
    default:
      throw new Error(`Tipo sin conversión: ${e.tipo}`);
  }
};

// ── Comprobaciones de época, frente y fuente ────────────────────────────────────────────────────────────────
const entidadesDe = (anio) => new Set(HISTORICO.entidades[String(anioConDatos(anio))] ?? []);
/** Grupos de una época (Alemania (zonas de ocupación), Vietnam…), que el motor también entiende. */
const GRUPOS = new Map();
const gruposDe = (anio) => {
  const a = anioConDatos(anio);
  if (!GRUPOS.has(a)) {
    const s = new Set();
    for (const f of leer('public', 'data', 'historico', `mundo_${a}.geojson`).features) if (f.properties?.grupo) s.add(f.properties.grupo);
    GRUPOS.set(a, s);
  }
  return GRUPOS.get(a);
};
const comprobarEpoca = (e, avisos) => {
  if (e.tipo === 'epoca' && e.fronteras == null && !ANIOS.includes(e.anio)) avisos.push(`Época ${e.anio}: no hay fronteras de ese año, se usan las de ${anioConDatos(e.anio)}.`);
  if ((e.tipo === 'pais' || e.tipo === 'territorio') && e.epoca && !/^[A-Z]{3}$/.test(e.pais) &&
    !entidadesDe(e.epoca).has(e.pais) && !gruposDe(e.epoca).has(e.pais)) {
    throw new Error(`«${e.pais}» no existe en las fronteras de ${anioConDatos(e.epoca)} (public/data/historico/indice.json).`);
  }
  if (e.tipo === 'frente') {
    const hay = SERIES[e.datos];
    if (!hay) throw new Error(`No hay serie de frente «${e.datos}».`);
    for (const f of e.fechas ?? []) if (!hay.includes(f)) throw new Error(`La serie ${e.datos} no tiene el ${f} (hay ${hay.join(', ')}).`);
  }
};
/** La línea de fuente tal y como la pinta el editor (conCreditosEpocas de src/epocas.ts añade los créditos de épocas y frentes). */
const fuenteFinal = (p) => {
  const creditos = [];
  const usaEpoca = p.elementos.some((e) => e.tipo === 'epoca' || ((e.tipo === 'pais' || e.tipo === 'territorio') && e.epoca));
  if (usaEpoca && !/historical-basemaps/i.test(p.fuente)) creditos.push('Fronteras aproximadas: historical-basemaps (GPL-3.0)');
  if (p.elementos.some((e) => e.tipo === 'frente' && !/oficial/.test(e.datos)) && !/deepstate/i.test(p.fuente)) creditos.push('Frente: DeepStateMap (17-10-2026)');
  return [p.fuente, ...creditos].filter(Boolean).join(' · ');
};
// Caracteres que caben en la línea de fuente (cursiva de 32 px a 1080 de lado corto). src/overlay.ts la encoge hasta el
// 78 % y, si aún no cabe, la parte en dos líneas: más de dos líneas ya no se lee bien.
const CABEN = {h: 118, v: 60};

// ── Montaje por escenario y formato ─────────────────────────────────────────────────────────────────────────
const OPC_ATLAS = {relieve: true, terreno3d: false, exageracion: 1.4, globo: false, etiquetasPaises: true, soloHistoria: true, modelos3d: true,
  ciudades: true, rios: false, provincias: false, mares: true, colorearPaises: false, grano: 0, vineta: 0.45, desenfoque: 0.6, etalonaje: 0, idioma: 'es'};
const AUXILIARES = ['v', 'solo', 'frente', 'mar', 'cuenta', 'locucion', 'dur', 'requiere'];
const limpio = (o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== undefined && !AUXILIARES.includes(k)));
const r2 = (v) => Math.round(v * 100) / 100;

const resumen = [];
const indice = [];
let errores = 0;
if (!soloComprobar) for (const d of [SALIDA, GUIONES]) mkdirSync(d, {recursive: true});

for (const esc of ESCENARIOS) {
  const nn = String(esc.numero).padStart(2, '0');
  const guion = {id: esc.id, numero: esc.numero, titulo: esc.titulo, subtitulo: esc.subtitulo, tesis: esc.tesis, paleta: esc.paleta,
    colores: Object.fromEntries(Object.keys(esc.paleta).map((b) => [b, BANDOS[b]])), fuente: esc.fuente};
  const avisosComunes = [];

  // Elementos con los cálculos hechos (frentes rectos, rutas por mar) y los nombres de época comprobados.
  const elementos = esc.elementos.map((e0) => {
    const e = {...e0};
    comprobarEpoca(e, avisosComunes);
    if (e.tipo === 'territorio' && e.frente) {
      const mp = e.epoca ? entidad(e.epoca, e.pais) : POLIS.get(e.pais);
      if (!mp) throw new Error(`Sin geometría para el barrido de ${e.pais}${e.epoca ? ` (${e.epoca})` : ''}.`);
      e.hasta_fraccion = fraccionFrente(mp, e.direccion ?? 0, e.frente);
    }
    if ((e.tipo === 'trafico' || (e.tipo === 'ruta' && e.mar)) && Array.isArray(e.puntos)) {
      const t = tramosEnTierra(e.puntos);
      if (t.length) avisosComunes.push(`${e.tipo} ${e.nombre ?? ''} (${e.desde} s) pisa tierra: ${t.map((m) => `tramo ${m.tramo} en ${m.pais} [${m.en}]`).join('; ')}`);
    }
    return e;
  });

  const proyectos = {};
  for (const formato of ['16x9', '9x16']) {
    const vertical = formato === '9x16';
    const [ancho, alto] = vertical ? [1080, 1920] : [1920, 1080];
    const anchoRef = (540 * ancho) / alto;
    const incBase = vertical ? (esc.inclinacionV ?? CAMARA.inclinacionVertical) : (esc.inclinacionH ?? CAMARA.inclinacion);
    let t = 0;
    const planos = esc.planos.map((pl) => {
      const v = vertical ? (pl.v ?? {}) : {};
      const inc = vertical && esc.inclinacionV != null ? Math.min(esc.inclinacionV, pl.inclinacion != null ? pl.inclinacion + 4 : 99)
        : pl.inclinacion != null ? (vertical ? Math.min(68, pl.inclinacion + 4) : pl.inclinacion) : incBase;
      const q = {...limpio(pl), ...limpio(v), desde: t, duracion: pl.dur, inclinacion: v.inclinacion ?? inc};
      const dzV = esc.deltaZoomV ?? -0.8;
      if (vertical && v.zoom == null) q.zoom = r2(pl.zoom + dzV);
      if (vertical && pl.zoom_final != null && v.zoom_final == null) q.zoom_final = r2(pl.zoom_final + dzV);
      t += pl.dur;
      return q;
    });
    const ctx = {resolverLugar: () => { throw new Error('usar centro'); }, atlas: true, vertical, anchoRef};
    const m = montarPlanos(planos, ctx);
    const camara = m.kfs.map((k, i) => ({id: `k${i}`, ...k}));
    const avisosCam = avisosCamara(camara, {...ctx, exentos: m.exentos});
    const duracion = Math.ceil(Math.max(m.fin, ...elementos.map((e) => (typeof e.hasta === 'number' ? e.hasta : e.desde + 1))) + 0.5);

    const p = {version: 1, esquema: 2, id: `esc-${esc.id}-${formato}`.slice(0, 40), creado: '2026-10-14T03:00:00.000Z',
      nombre: `${esc.titulo} · ${vertical ? 'Vertical' : 'Horizontal'}`, ancho, alto, fps: 30, duracion, estilo: 'atlas', opciones: {...OPC_ATLAS, ...(esc.opciones ?? {}), ...(vertical ? esc.opcionesV ?? {} : {})},
      fuente: vertical && esc.fuenteV ? esc.fuenteV : esc.fuente, preset: null, marca: null, camara, elementos: []};
    const avisos = [...avisosComunes];
    for (const e0 of elementos) {
      if (e0.solo && e0.solo !== (vertical ? 'v' : 'h')) continue;
      const e = vertical && e0.v ? {...e0, ...e0.v} : e0;
      // 9:16: la etiqueta de papel de un pin mide lo mismo en px CSS con 303,75 de ancho → tapa medio plano. Se pinta el
      // punto sin etiqueta y un texto de 12 px debajo.
      if (vertical && e.tipo === 'pin' && e.texto && (e.estilo === 'punto' || e.estilo === 'pulso')) {
        const punto = {...e, etiqueta: 'ninguna'};
        // Bajada del rótulo: unos 14 px CSS en pantalla según el zoom, la latitud y la inclinación del plano (mínimo 0,09°).
        // Una bajada fija de 0,09° valía de cerca, pero a zoom 3,7 el texto caía encima del punto (Moscú en guerra-fria-1991
        // y urss-1991) y a 5,9 lo cruzaba (Matsu en taiwan).
        const vista = vistaAprox(p.camara, e.desde);
        const z = vista?.zoom ?? 6.3;
        const pxGrado = ((512 * 2 ** z) / 360 / Math.cos(e.en[1] * Math.PI / 180)) * Math.cos((vista?.inclinacion ?? 60) * Math.PI / 180);
        const baja = +Math.max(0.09, 14 / pxGrado).toFixed(3);
        const rotulo = {tipo: 'texto', en: [e.en[0], +(e.en[1] - baja).toFixed(3)], texto: e.texto, tamano: 12, desde: e.desde, hasta: e.hasta ?? null};
        for (const x of [punto, rotulo]) p.elementos.push(...[completar(limpio(x), p, avisos)].flat());
        continue;
      }
      p.elementos.push(...[completar(limpio(e), p, avisos)].flat());
    }
    // 9:16: la cifra en el centro y el título de arriba ocupan la misma franja (Corea 9:16, 18-10: «COREA» encima de
    // «≈ 38 km»). La cifra entra cuando se va el título, con el mismo tiempo en pantalla (el de lectura).
    if (vertical) {
      for (const c of p.elementos.filter((x) => x.tipo === 'cifra' && x.posicion === 'centro')) {
        const t = p.elementos.find((x) => x.tipo === 'titulo' && x.posicion !== 'abajo' && c.desde < (x.hasta ?? duracion) && (c.hasta ?? duracion) > x.desde);
        if (!t) continue;
        const dura = c.hasta != null ? c.hasta - c.desde : null;
        c.desde = t.hasta;
        if (dura != null) c.hasta = +(c.desde + dura).toFixed(2); // mismo tiempo de lectura
      }
    }
    // 9:16: el rótulo de una ficha (HIMARS, TOS-1A, Bradley…) va JUSTO debajo de su pieza. Juez de calidad (19-10,
    // docs/diagnosticos/juez-reels.md): colocados a mano a 0,3–0,5° de la ficha, en vertical quedaban a 150–230 px de
    // ella, o con el punto fuera del cuadro y el rótulo fundiéndose en el borde (HIMARS en Frente de Ucrania). Se empareja
    // por nombre (el rótulo está contenido en el nombre de la ficha) y por tiempo (entran con menos de 1,5 s de diferencia).
    if (vertical) {
      const sin = (x) => String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const fichas = p.elementos.filter((x) => x.tipo === 'pin' && x.estilo === 'ficha' && x.nombre);
      // `v: {junto: false}` en el guion: se queda donde se puso (bajo la ficha chocaba con otra pieza y se descartaba).
      const sueltos = new Set(esc.elementos.filter((x) => x.tipo === 'texto' && x.v?.junto === false).map((x) => x.v?.texto ?? x.texto));
      for (const r of p.elementos.filter((x) => x.tipo === 'texto' && Array.isArray(x.en) && String(x.texto ?? '').length >= 3)) {
        if (sueltos.has(r.texto)) continue;
        const f = fichas.find((x) => sin(x.nombre).includes(sin(r.texto)) && Math.abs((x.desde ?? 0) - (r.desde ?? 0)) <= 1.5);
        if (!f) continue;
        const vista = vistaAprox(p.camara, r.desde + 0.5);
        const z = vista?.zoom ?? 6.3;
        const pxGrado = ((512 * 2 ** z) / 360 / Math.cos(f.en[1] * Math.PI / 180)) * Math.cos((vista?.inclinacion ?? 55) * Math.PI / 180);
        r.en = [f.en[0], +(f.en[1] - Math.max(0.02, 16 / pxGrado)).toFixed(3)];
      }
    }
    // 9:16: el título de cierre (arriba en el reel) y una cifra central se pisaban (Frente de Ucrania 9:16, 30,6–33,8 s:
    // «KILÓMETRO A KILÓMETRO» encima de «≈ 117 mil km²»). Primero la cifra, con su tiempo de lectura; luego el título.
    if (vertical) {
      for (const tt of p.elementos.filter((x) => x.tipo === 'titulo' && x.posicion === 'abajo')) {
        for (const c of p.elementos.filter((x) => x.tipo === 'cifra' && x.posicion === 'centro' && x.desde < (tt.hasta ?? duracion) && (x.hasta ?? duracion) > tt.desde)) {
          const lc = textoDeLectura(c, {duracion});
          c.hasta = +Math.max(Math.min(c.hasta ?? duracion, tt.desde), c.desde + (lc ? duracionPropuesta(lc.tipo, lc.texto) : 2.4)).toFixed(2);
          const lt = textoDeLectura(tt, {duracion});
          const dura = Math.max((tt.hasta ?? duracion) - tt.desde, lt ? duracionPropuesta(lt.tipo, lt.texto) : 2.4);
          tt.desde = c.hasta;
          tt.hasta = +Math.min(duracion, tt.desde + dura).toFixed(2);
        }
      }
    }
    // 9:16: el título de cierre (abajo) cae donde va la leyenda; la leyenda se va al entrar el título.
    const cierre = vertical ? p.elementos.filter((x) => x.tipo === 'titulo' && x.posicion === 'abajo').map((x) => x.desde) : [];
    if (cierre.length) for (const x of p.elementos) if (x.tipo === 'leyenda' && x.hasta == null) x.hasta = Math.min(...cierre);
    // Créditos de capas a la línea de fuente (como anadirCreditos de servidor/mcp.mjs).
    for (const c of [...new Set(p.elementos.filter((x) => x.tipo === 'capa').map((x) => x.credito))]) {
      const trozos = p.fuente.split(' · ');
      if (!trozos.some((x) => x.toLowerCase() === c.toLowerCase())) p.fuente = [...trozos, c].join(' · ');
    }
    const fuente = fuenteFinal(p);
    const caben = CABEN[vertical ? 'v' : 'h'];
    if (fuente.length > (caben / 0.78) * 2) avisos.push(`Línea de fuente de ${fuente.length} caracteres: no se lee en ${formato} («${fuente}»).`);
    else if (fuente.length > caben / 0.78) m.notas.push(`Línea de fuente de ${fuente.length} caracteres: va en dos líneas.`);
    // Comprobaciones de montaje: título, fecha, leyenda y fuente en cada pieza; ≤ 6 unidades 3D a la vez.
    for (const [tipo, que] of [['titulo', 'título'], ['fecha', 'rótulo de fecha'], ['leyenda', 'leyenda']]) {
      if (!p.elementos.some((x) => x.tipo === tipo) && !(tipo === 'fecha' && p.elementos.some((x) => x.tipo === 'frente' && x.rotuloFecha))) {
        avisos.push(`Falta ${que}.`);
      }
    }
    const unidades = p.elementos.filter((x) => x.tipo === 'pin' && x.estilo === 'ficha' && x.forma === 'unidad');
    for (let s = 0; s < duracion; s += 0.5) {
      const n = unidades.filter((u) => u.desde <= s && (u.hasta == null || u.hasta > s)).length;
      if (n > 6) { avisos.push(`Más de 6 unidades 3D a la vez en ${s} s (${n}).`); break; }
    }
    // Vida por guion (docs/APRENDIZAJES.md, regla 1): la narración de cada plano (lo que cuenta y su locución) va al
    // proyecto, y cada país, ruta, zona, capa o pieza vive solo en los planos que la nombran (servidor/vida-guion.mjs).
    // Solo se queda toda la pieza lo que el escenario declara protagonista (`protagonistas`: nombre → motivo).
    p.narracion = planos.map((q, i) => ({desde: r2(q.desde), hasta: r2(q.desde + q.duracion),
      texto: [esc.planos[i].cuenta, esc.planos[i].locucion].filter(Boolean).join(' ')})).filter((x) => x.texto);
    const prot = new Set(Object.keys(esc.protagonistas ?? {}).map(normalizar));
    for (const x of p.elementos) if ([x.iso, x.pais, x.nombre].some((k) => k && prot.has(normalizar(k)))) x.fijo = true;
    p.elementos = recortarVidas(p).elementos;
    // 9:16: los planos cuyo foco (lo que el 16:9 enseña: pins, zonas, textos, rutas, nombres de los países resaltados) no
    // cabe en la zona útil del vertical se reencuadran (servidor/reencuadre.mjs, el mismo motor que cambiar_formato);
    // los que ya caben se quedan como están (con su rumbo y zoom de vertical). Encargo del 18-10.
    if (vertical && proyectos['16x9']) {
      const r = reencuadrar(proyectos['16x9'], ancho, alto, {base: camara, soloSiHaceFalta: true, lugarPais: lugar});
      const cambiados = r.planos.filter((x) => x.dz || x.movido);
      if (cambiados.length) {
        p.camara = r.camara;
        m.notas.push(`Reencuadre 9:16 de ${cambiados.length} plano(s): ${cambiados.map((x) => `${x.t0} s (zoom ${x.dz}, ${x.movido} px)`).join(', ')}.`);
        avisosCam.splice(0, avisosCam.length, ...avisosCamara(p.camara, {...ctx, exentos: m.exentos}));
      }
      for (const x of r.planos.filter((q) => !q.cabe)) avisos.push(`9:16: el foco del plano de ${x.t0} s no cabe en la zona útil ni abriendo ${-x.dz} niveles.`);
      // Reglas de cámara del reel (docs/REELS-ESPECIFICACION.md §7; servidor/planos-cine.mjs, el mismo motor que
      // cambiar_formato y planos_de_camara): planos de 2,5–4 s, un movimiento por plano con ease-in-out, velocidades
      // máximas, inclinación ≤ 55° y el sujeto de cada plano (lo que estrena) centrado en x 540, y 760.
      const a = adaptarCamaraReel(proyectos['16x9'], p.camara, {ancho, alto, lugarPais: lugar, duracion,
        elementos: p.elementos, estilo: p.estilo, opciones: p.opciones});
      p.camara = a.camara.map((k, i) => ({...k, id: `k${i}`}));
      m.notas.push(...a.notas);
      // Vida por guion con los planos del reel (más cortos que los del 16:9): lo que ya no nombran se recorta y la cámara
      // se vuelve a centrar en lo que estrena cada plano.
      const v2 = recortarVidas(p);
      if (v2.cambios.length) {
        p.elementos = v2.elementos;
        const a2 = adaptarCamaraReel(proyectos['16x9'], p.camara, {ancho, alto, lugarPais: lugar, duracion,
          elementos: p.elementos, estilo: p.estilo, opciones: p.opciones});
        p.camara = a2.camara.map((k, i) => ({...k, id: `k${i}`}));
      }
      // Rellenos que entran en los últimos 1,6 s de un plano: entran con el corte (servidor/rellenos-corte.mjs), salvo si
      // eso trae avisos de cámara nuevos.
      p.elementos = rellenosConElCorte(p, {avisos: (q) => avisosReel(q, {lugarPais: lugar})}).elementos;
      // Rótulos y cortes: el pintor recorta la vida de un elemento al corte si acaba menos de 1 s después de él, y retrasa
      // su entrada al corte si entra menos de 1 s antes (src/geo.ts, vidaEnPlanos). Con los cortes del reel eso dejaba
      // rótulos con menos tiempo del que tardan en leerse (juez de calidad, 19-10: HIMARS en Frente de Ucrania 9:16 se veía
      // ~1 s de sus 2,1). Si el recorte lo deja corto, el rótulo se alarga hasta el corte siguiente (sale con él).
      const cortesR = planosDe(p.camara).slice(1).map((pl) => pl[0].t);
      const vidaR = (e) => {
        let {desde, hasta} = e;
        const f = Math.max(0.0001, e.fundido ?? 0.4);
        for (const c of cortesR) {
          if (hasta != null && desde < c - f && hasta + f > c && hasta - c <= 1) hasta = c - f;
          if (desde < c && c - desde <= 1 && (hasta == null || hasta > c + 1)) desde = c;
        }
        return [desde, hasta];
      };
      for (const e of p.elementos.filter((x) => x.tipo === 'texto' && x.hasta != null)) {
        const lr = textoDeLectura(e, {duracion});
        if (!lr) continue;
        const necesita = duracionPropuesta(lr.tipo, lr.texto);
        for (let i = 0; i < 3; i++) {
          const [d0, h0] = vidaR(e);
          if (h0 - d0 >= necesita - 1e-6) break;
          const f = e.fundido ?? 0.4;
          // Primero, adelantar la entrada dentro de su plano (no cambia con quién coincide al final: HIMARS y Bohdana
          // siguen uno tras otro); si no cabe, alargar hasta el corte siguiente.
          const previo = [...cortesR].reverse().find((c) => c <= e.desde + 1e-6) ?? 0;
          if (h0 - previo >= necesita + 0.05) {
            e.desde = +Math.max(previo + 0.05, h0 - necesita - 0.05).toFixed(2);
            continue;
          }
          const sig = cortesR.find((c) => c > h0 + f + 0.05 && c - d0 >= necesita);
          if (sig == null || sig - f - e.desde > necesita + 2.5) break;
          e.hasta = +(sig - f).toFixed(2);
        }
      }
      const reel = avisosReel(p, {lugarPais: lugar});
      avisosCam.splice(0, avisosCam.length, ...avisosCamara(p.camara, {...ctx, exentos: m.exentos}), ...reel);
    }
    avisos.push(...avisosCam.map((a) => `Cámara: ${a}`));
    if (avisosCam.length) errores++;
    proyectos[formato] = p;
    // Lectura real (regla 3): ningún texto se lee menos que su tiempo de lectura con los cortes y el cuadro de la cámara.
    p.elementos = ajustarLectura(p, {aceptar: sinFallosNuevos(revisarProyecto, p)}).elementos;
    // Títulos y cartelas de la galería que siguen tras un corte (REELS-CINE §6.4.3): el título de apertura y la cifra de
    // la esquina siguen con la misma función en el plano siguiente; se marcan como cruce a propósito («cruza»).
    for (const x of revisarPlanosTexto(p)) if (x.problema === 'cruza') p.elementos.find((e) => e.id === x.elemento).cruza = true;
    asignarBandos(p); // bando de cada ficha/pieza/diana de la leyenda (servidor/bandos-leyenda.mjs)
    if (!soloComprobar) writeFileSync(join(SALIDA, `${esc.id}.${formato}.json`), `${JSON.stringify(p, null, 1)}\n`);

    guion[vertical ? 'vertical' : 'horizontal'] = {
      formato: `${ancho}x${alto}`, duracion, inclinacion: incBase, fuente,
      planos: planosDe(camara).map((pl, i) => {
        const def = esc.planos[i];
        const [a, b] = [pl[0], pl[pl.length - 1]];
        const fin = i + 1 < esc.planos.length ? planosDe(camara)[i + 1][0].t : duracion;
        const elems = elementos.filter((e) => e.desde >= a.t - 0.01 && e.desde < fin - 0.01 && !(e.solo && e.solo !== (vertical ? 'v' : 'h')))
          .map((e0) => {
            const e = vertical && e0.v ? {...e0, ...e0.v} : e0;
            const quien = e.tipo === 'pais' ? (NOMBRES.get(e.pais) ?? e.pais) : e.texto ?? e.capa ?? e.rotulo ?? e.icono ?? e.datos ?? e.anio ?? e.nombre ?? '';
            return `${e.desde.toFixed(1)} s · ${e.tipo}${e.color ? ` (${e.color})` : ''}: ${quien}${e.bandera ? ` [${e.bandera}]` : ''}${e.bando ? ` — ${e.bando}` : ''}`;
          });
        return {n: i + 1, desde: r2(a.t), hasta: r2(fin), tipo: def.tipo, cuenta: def.cuenta, locucion: def.locucion,
          camara: {centro: a.centro.map((x) => r2(x)), zoom: [a.zoom, b.zoom], rumbo: [a.rumbo, b.rumbo], inclinacion: a.inclinacion, corte: Boolean(a.corte)},
          elementos: elems};
      }),
      ...(m.notas.length ? {notas_camara: m.notas} : {}),
      avisos,
    };
    resumen.push({escenario: esc.id, formato, avisos});
  }
  guion.diferencias_9x16 = esc.vertical;
  guion.hechos_inciertos = esc.inciertos;
  guion.datos_que_faltan = esc.datos;
  guion.verificacion = esc.verificacion;
  if (!soloComprobar) writeFileSync(join(GUIONES, `${nn}-${esc.id}.json`), `${JSON.stringify(guion, null, 1)}\n`);
  const h = proyectos['16x9'];
  indice.push({id: esc.id, numero: esc.numero, titulo: esc.titulo, subtitulo: esc.subtitulo, tesis: esc.tesis, duracion: h.duracion,
    miniatura: {h: `escenarios/mini/${esc.id}-h.jpg`, v: `escenarios/mini/${esc.id}-v.jpg`},
    proyectos: {h: `escenarios/${esc.id}.16x9.json`, v: `escenarios/${esc.id}.9x16.json`},
    momento: esc.momento ?? Math.round(h.duracion * 0.4),
    fuentes: [guion.horizontal.fuente, ...esc.verificacion.map((x) => `${x.dato}: ${x.fuente}`)].join(' · '),
    avisos: esc.inciertos.join(' · ')});
}
// Textos en inglés del índice (titulo_en, tesis_en, fuentes_en, avisos_en…: encargo F) se escriben a mano y se conservan;
// las fuentes y avisos en inglés se descartan si su original en español ha cambiado (hay que volver a traducirlos).
{
  let previo = [];
  try { previo = JSON.parse(readFileSync(join(SALIDA, 'indice.json'), 'utf8')); } catch { /* sin índice previo */ }
  for (const e of indice) {
    const v = previo.find((x) => x.id === e.id);
    if (!v) continue;
    for (const [k, x] of Object.entries(v)) {
      // Catálogo de la galería (src/galeria-catalogo.ts): tema, época y lugar también se escriben a mano.
      if (['tema', 'era', 'lugar'].includes(k)) { e[k] = x; continue; }
      if (!k.endsWith('_en')) continue;
      const original = k.slice(0, -3);
      if (['fuentes', 'avisos'].includes(original) && v[original] !== e[original]) {
        console.warn(`«${e.id}»: ${original} ha cambiado; vuelve a traducir ${k} en public/escenarios/indice.json.`);
        continue;
      }
      e[k] = x;
    }
  }
}
if (!soloComprobar) writeFileSync(join(SALIDA, 'indice.json'), `${JSON.stringify(indice, null, 1)}\n`);

console.table(indice.map((e) => ({n: e.numero, id: e.id, duracion: e.duracion,
  avisosH: resumen.find((r) => r.escenario === e.id && r.formato === '16x9').avisos.length,
  avisosV: resumen.find((r) => r.escenario === e.id && r.formato === '9x16').avisos.length})));
for (const r of resumen) if (r.avisos.length) console.log(`\n${r.escenario} ${r.formato}:\n  - ${r.avisos.join('\n  - ')}`);
if (!existsSync(join(SALIDA, 'mini'))) console.log('\nFaltan las miniaturas: node scripts/miniaturas-escenarios.mjs');
if (errores) {
  console.log(`\n${errores} montajes con avisos de cámara: corrígelos en scripts/escenarios/escenarios.mjs.`);
  process.exit(1);
}
console.log(soloComprobar ? '\nTodo comprobado (no se ha escrito nada).' : `\nEscritos ${indice.length * 2} proyectos en public/escenarios/ y sus guiones.`);
// El conector (servidor/mcp.mjs, que da revisarProyecto) deja abierta la entrada estándar: se sale a mano.
process.exit(0);
