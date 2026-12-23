#!/usr/bin/env node
// Conector MCP de Electric Eye: le da a Claude (app de escritorio o Claude Code) las
// herramientas para dirigir el editor. Habla con la pestaña abierta a través del puente
// local (puente.mjs). Si el puente no está en marcha, lo arranca aquí mismo.
import {esDe, zonaResaltada} from './zona-epoca.mjs';
import {request as httpRequest} from 'node:http';
import {asignarBandos} from './bandos-leyenda.mjs';
import {aplicarEstiloPedido} from './estilo-pedido.mjs';
import {tomasDeEstilo} from './videojuego.mjs';
import {existsSync, readdirSync, readFileSync, statSync, writeFileSync, mkdirSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {z} from 'zod';
import {desfaseOptico, esFormatoReel, fueraDeZona, puntosDe, reencuadrar} from './reencuadre.mjs';
import {acercarRegiones, adaptarCamaraReel, avisosReel, PLANOS_CINE, REEL, TIPOS_CINE} from './planos-cine.mjs';
import {plantillaReel} from './plantilla-reel.mjs';
import {proyectoEnIngles, textoEnIngles} from './textos-en.mjs';
import {destinoGC, elegirRumbo} from './rumbo-lanzamiento.mjs';
import {ascensoVisible, FASES_MISION, planMision, regresoPropulsorVisible} from './regreso-propulsor.mjs';
import {ajustarSitio, prepararCotas} from './sitio-tierra.mjs';
import {buscarPersonajes, datosTarjeta, nombreEnIngles, urlRetrato} from './personajes.mjs';
import {imagenComoDataUrl as fotoCommonsDataUrl} from './retratos.mjs';
import {elementosPersistentes, normalizar as normalizarNombre, objetosDeTexto, recortarVidas} from './vida-guion.mjs';
import {ajustarLectura, revisarLegibilidad, revisarSolapesPantalla, revisarSolapesTitulo, sinFallosNuevos} from './legibilidad.mjs';
import {duracionPropuesta, LECTURA, lecturaDe, revisarLectura, revisarPlanosTexto, textoDeLectura, TIPOS_LECTURA, tramosDePlanos} from './lectura.mjs';
import {cifrasSinFuente, datoConFuente, FUENTES_DATOS} from './datos/conectores.mjs';
import {ajustarCables, AVISO_NC, buscarCables, CREDITO_CABLES, REGIONES as REGIONES_CABLES} from './cables-submarinos.mjs';
import {encolarLote, generarLote, leerLote, plantillasDisponibles} from './lotes.mjs';
import {limiteAdaptativo, mensajeVistaCortada} from './limite-vista.mjs';
import {esPestanaOculta, vistaEnNavegadorOculto} from './vista-oculta.mjs';
import {carpetaRevision, iniciarPuente, nombreValido, puenteActivo, PUERTO, PUERTO_WEB, rutaSalidas} from './puente.mjs';
import {subtitularProyecto} from './subtitulos.mjs';
import {arsenalDePais, paisesConArsenal} from './arsenales.mjs';
import {aplicarLugar, buscarBatalla, formacionEjercito, leerBatallas, montarBatalla, revisarBatalla, rumboHacia, verticalBatalla} from './batallas.mjs';
import {mensajesEnIngles} from './mensajes-en.mjs';
import {cadenaAProyecto, ETAPAS, fuentesDe, validarCadena, VEHICULOS} from './cadenas.mjs';
import {IDS_ESTILO} from './catalogo-estilos.mjs';
import {registrarEspacio} from './espacio.mjs';
import {plataformaCercana, registrarInfraEspacial, resolverVehiculo} from './espacio-infra.mjs';
import {coleccion as coleccionDatos, COLECCIONES, pedidoDeCapa, resumenPedido} from './capas-datos.mjs';
import {avisoPais, buscarModelos, exigirModelo, fichaCorta, parecidasA, PIEZAS, resolverModelo, resolverPaisCatalogo, resumenCatalogo} from './catalogo3d.mjs';
import {anchoFichaPx, avisosCamara, BANDOS, CAMARA, colorDe, ESCALA_FICHA_GRANDE, hileraDeFichas, ICONOS_EMBLEMA, montarPlanos,
  planosDe, repartir, rotuloDe, sitioLider, vistaAprox} from './direccion.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GUIA = readFileSync(join(RAIZ, 'servidor', 'guia-de-direccion.md'), 'utf8');

// ── Puente ───────────────────────────────────────────────────────────────────────
if (!(await puenteActivo())) {
  try {
    await iniciarPuente();
  } catch {
    /* otro proceso lo abrió a la vez: se usa ese */
  }
}

const saludPuente = async () => (await fetch(`http://127.0.0.1:${PUERTO}/salud`)).json();
const salidasActuales = async () => (await saludPuente()).salidas;

// Si el puente se cayó (por ejemplo, se reinició el editor), este conector lo vuelve a levantar.
const asegurarPuente = async () => {
  if (await puenteActivo()) return;
  try {
    await iniciarPuente();
  } catch {
    /* otro proceso lo abrió a la vez */
  }
};

const mensajesEncargo = () => {
  try {
    return JSON.parse(readFileSync(join(tmpdir(), 'electric-eye', 'encargo.json'), 'utf8')).mensajes ?? [];
  } catch {
    return [];
  }
};
const orden = async (accion, datos = {}, limiteMs = Number(process.env.EE_LIMITE_MS) || 120000) => {
  await asegurarPuente();
  // Cada elemento de un bando de la leyenda lo declara (`bando`): la leyenda viva lo usa por identidad (bandos-leyenda.mjs).
  if (accion === 'cargar' && datos?.proyecto) asignarBandos(datos.proyecto);
  // «Estilo: <nombre>» en el encargo manda sobre el de la plantilla, el escenario o el que se elija (estilo-pedido.mjs).
  if (accion === 'cargar' && datos?.proyecto && aplicarEstiloPedido(datos.proyecto, mensajesEncargo())) datos.estiloNuevo = true;
  // node:http y no fetch: fetch (undici) corta a los 300 s sin cabeceras («fetch failed») y una hoja de contactos sin
  // tarjeta gráfica tarda más; aquí manda el límite de cada orden (limiteMs) y un minuto de margen.
  const cuerpo = JSON.stringify({accion, datos, limiteMs});
  const j = await new Promise((ok, mal) => {
    const q = httpRequest({host: '127.0.0.1', port: PUERTO, path: '/rpc', method: 'POST',
      headers: {'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(cuerpo)}}, (res) => {
      const trozos = [];
      res.on('data', (c) => trozos.push(c));
      res.on('end', () => {
        try {
          ok(JSON.parse(Buffer.concat(trozos).toString('utf8')));
        } catch (e) {
          mal(e);
        }
      });
      res.on('error', mal);
    });
    q.setTimeout(limiteMs + 60000, () => q.destroy(new Error(`El editor no respondió en ${Math.round(limiteMs / 1000) + 60} s`)));
    q.on('error', mal);
    q.end(cuerpo);
  });
  if (!j.ok) throw new Error(j.error ?? 'Error del editor');
  return j.resultado;
};

// ── Índice de lugares (Natural Earth, sin conexión) ─────────────────────────────────
const leer = (f) => JSON.parse(readFileSync(join(RAIZ, 'public', 'data', f), 'utf8'));
const limpiar = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const LUGARES = [];
for (const f of leer('paises-etiquetas.geojson').features) {
  const p = f.properties;
  for (const n of new Set([p.nombre, p.nombre_en].filter(Boolean))) {
    LUGARES.push({clave: limpiar(n), nombre: p.nombre, tipo: 'pais', iso: p.iso, centro: f.geometry.coordinates,
      zoom: p.rank <= 2 ? 3.6 : p.rank <= 4 ? 4.6 : 5.6, peso: 0});
  }
}
for (const f of leer('ciudades.geojson').features) {
  const p = f.properties;
  for (const n of new Set([p.nombre, p.nombre_en, p.nombre_local].filter(Boolean))) {
    LUGARES.push({clave: limpiar(n), nombre: p.nombre ?? p.nombre_en, tipo: 'ciudad', pais: p.pais, centro: f.geometry.coordinates,
      zoom: 7, capital: Boolean(p.capital), peso: 1 + (p.rank ?? 10) / 20});
  }
}
for (const f of leer('mares-etiquetas.geojson').features) {
  const p = f.properties;
  for (const n of new Set([p.nombre, p.nombre_en].filter(Boolean))) {
    LUGARES.push({clave: limpiar(n), nombre: p.nombre ?? p.nombre_en, tipo: 'mar', centro: f.geometry.coordinates, zoom: 5, peso: 1.2});
  }
}
// Estrechos, regiones y zonas en disputa que Natural Earth no trae como punto (Ormuz, Donbás, Gaza…).
for (const f of leer('lugares-extra.geojson').features) {
  const p = f.properties;
  for (const n of new Set([p.nombre, p.nombre_en].filter(Boolean))) {
    LUGARES.push({clave: limpiar(n), nombre: p.nombre, tipo: 'region', centro: f.geometry.coordinates, zoom: p.zoom ?? 6, peso: 0.5});
  }
}
// Regiones de primer nivel (estados, provincias, departamentos) de Natural Earth: Zulia, Apure, Donetsk, Sinaloa…
// También como "Amazonas, Venezuela" para distinguir las que se llaman igual en varios países.
for (const f of leer('regiones.geojson').features) {
  const p = f.properties;
  for (const n of new Set([p.nombre, p.nombre_en, p.nombre_local].filter(Boolean))) {
    for (const clave of [n, `${n} ${p.pais ?? ''}`, `${n}, ${p.pais ?? ''}`]) {
      LUGARES.push({clave: limpiar(clave), nombre: `${p.nombre} (${p.pais})`, tipo: 'region', pais: p.pais, iso: p.iso,
        centro: f.geometry.coordinates, zoom: p.zoom ?? 6, peso: 0.8});
    }
  }
}
// Sin artículo ni "estrecho de": "Ormuz" encuentra "Estrecho de Ormuz".
const buscar = (q, max = 6) => {
  const c = limpiar(q);
  return LUGARES
    .map((l) => ({l, s: l.clave === c ? 0 : l.clave.startsWith(c) ? 1 : l.clave.includes(c) ? 2 : 99}))
    .filter((x) => x.s < 99)
    .sort((a, b) => a.s + a.l.peso - (b.s + b.l.peso))
    .slice(0, max)
    .map(({l}) => ({nombre: l.nombre, tipo: l.tipo, iso: l.iso, pais: l.pais, centro: l.centro, zoom: l.zoom}));
};
const resolverLugar = (lugar) => {
  const r = buscar(lugar, 1)[0];
  if (!r) throw new Error(`No encuentro el lugar "${lugar}". Usa buscar_lugar o pasa coordenadas [lon, lat].`);
  return r;
};
const resolverIso = (pais) => {
  if (/^[A-Z]{3}$/.test(pais)) return {iso: pais, nombre: pais};
  const r = buscar(pais, 8).find((x) => x.tipo === 'pais');
  if (!r) throw new Error(`No encuentro el país "${pais}".`);
  return r;
};
/** ISO-3 de un país por código o nombre (catálogo 3D primero: «Irán», «Israel», «EE. UU.»). */
const isoDe = (pais) => resolverPaisCatalogo(pais) ?? resolverIso(String(pais)).iso;
/**
 * Pieza 3D de un elemento (ficha unidad, ruta con móvil, tráfico, ataque): valida el nombre (error claro si no existe),
 * fija el país de la pintura (el dado, el de la bandera o el de origen) y avisa si ese país no la usa.
 */
const piezaDe = (nombre, pais, ctx, campo) => {
  const pz = exigirModelo(nombre, campo);
  const iso = pais ? isoDe(pais) : null;
  const aviso = avisoPais(pz, iso);
  if (aviso) ctx.avisos.push(aviso);
  return {pz, pais: pz.pintura ? (iso ?? pz.origen) : undefined};
};

const coords = (e, campo = 'en') => {
  if (Array.isArray(e[campo])) return e[campo];
  if (e.lugar) return resolverLugar(e.lugar).centro;
  throw new Error(`Falta "${campo}" ([lon, lat]) o "lugar" en ${e.tipo}.`);
};

// ── Elementos: valores por defecto del estilo Atlas ────────────────────────────────
// Bandos medidos en la referencia (servidor/direccion.mjs): adversario, aliado, bloque, neutro (alias tercero) y
// neutral (alias neutral_claro), y para comunistas frente a Occidente comunista, comunista_aliado, comunista_esfera,
// occidente, occidente_aliado y occidente_esfera; sin distinguir mayúsculas.
const color = colorDe;
// Papel de las fichas de líder y de emblema (#FCFEF5, medido en f_0143 y f_0158).
const PAPEL_FICHA = '#FCFEF5';

/** Imagen para un recorte: ruta local, URL o data URL → data URL (el lienzo del vídeo no admite imágenes de otro origen). */
const TIPOS_IMG = {png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif'};
const imagenComoDataUrl = async (e) => {
  const fuente = e.imagen ?? e.ruta ?? e.url;
  if (!fuente) throw new Error('Un recorte necesita "ruta" (archivo de imagen) o "url".');
  if (String(fuente).startsWith('data:')) return fuente;
  if (/^https?:\/\//.test(fuente)) {
    const r = await fetch(fuente);
    if (!r.ok) throw new Error(`No pude descargar la imagen (${r.status}).`);
    const tipo = r.headers.get('content-type') ?? 'image/jpeg';
    return `data:${tipo};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
  }
  const ext = String(fuente).split('.').pop().toLowerCase();
  return `data:${TIPOS_IMG[ext] ?? 'image/jpeg'};base64,${readFileSync(fuente).toString('base64')}`;
};

// ── Líderes: retrato del puente (servidor/retratos.mjs: Wikidata + Commons con licencia) ─────────────────────
// Se pide al puente y no aquí: así todas las peticiones a Wikimedia salen de un solo proceso, de una en una.
const pedirRetrato = async (q) => {
  await asegurarPuente();
  const params = new URLSearchParams(Object.entries(q).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, String(v)]));
  const r = await fetch(`http://127.0.0.1:${PUERTO}/retrato?${params}`);
  return r.json().catch(() => ({ok: false, error: `respuesta no válida del puente (${r.status})`}));
};
const CARGO = {'jefe-estado': 'jefe de Estado', 'jefe-gobierno': 'jefe de Gobierno'};
/** Crédito corto para la línea de fuente: solo cuando la licencia pide atribución (CC BY, CC BY-SA). */
const creditoRetrato = (r) => (['cc-by', 'cc-by-sa'].includes(r.clase) || r.atribucionObligatoria
  ? `Retrato de ${r.nombre}: ${r.autor || 'autor en Wikimedia Commons'} (${r.licencia})` : '');
/**
 * Las fichas de líder y de emblema miden 12–15 fichas de soldado del plano en que entran: en el plano siguiente (otra
 * escala) saldrían gigantes o diminutas. Por defecto duran hasta el corte siguiente; con hasta: null, toda la pieza.
 */
const finDelPlano = (camara, t) => planosDe(camara ?? []).slice(1).map((pl) => pl[0].t).find((c) => c > t + 1e-6) ?? null;
const hastaFichaGrande = (e, ctx, desde) => {
  if (e.hasta !== undefined) return e.hasta;
  const fin = finDelPlano(ctx.p.camara, desde);
  if (fin != null) ctx.notas.push(`"${e.rotulo ?? e.nombre ?? e.tipo}" sale hasta el corte de ${fin} s (su tamaño es el de ese plano); con hasta: null se queda.`);
  return fin;
};
/** Añade créditos a la línea de fuente sin repetirlos (un trozo que ya está cubre a los que empiezan igual). */
const anadirCreditos = (p, creditos) => {
  for (const c of creditos) {
    const trozos = String(p.fuente ?? '').split(' · ').map((x) => x.trim()).filter(Boolean);
    if (!c || trozos.some((x) => x.toLowerCase() === c.toLowerCase() || c.toLowerCase().startsWith(x.toLowerCase()))) continue;
    p.fuente = [...trozos, c].join(' · ');
  }
};

// ── Capas temáticas (public/data/tematicas/catalogo.json) ─────────────────────────────
// Se lee en cada llamada: el catálogo puede crecer con el editor abierto.
const catalogoCapas = () => {
  try {
    return JSON.parse(readFileSync(join(RAIZ, 'public', 'data', 'tematicas', 'catalogo.json'), 'utf8'));
  } catch {
    return [];
  }
};
const FORMAS_CAPA = ['lineas', 'areas', 'puntos', 'flujos', 'calor'];
/** Crédito corto para la línea de fuente: el literal de las notas («…») o la fuente con su licencia (como src/tematicas.ts). */
const creditoCapa = (c) => {
  const literal = /(?:Crédito|Atribución):\s*«([^»]+)»/.exec(c.notas ?? '')?.[1];
  const libre = /dominio público|cc0|public domain/i.test(c.licencia ?? '');
  // El crédito literal lleva la licencia si no la nombra ya (CC BY pide citarla).
  if (literal) return libre || /\bCC\b|licen/i.test(literal) ? literal.trim() : `${literal.trim()}, ${c.licencia}`;
  const fuente = String(c.fuente ?? c.id).replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  return libre ? fuente : `${fuente}, ${c.licencia}`;
};
/** Licencias que no se activan sin avisar: no comerciales, sin derivadas o con copyleft. */
const avisoLicencia = (c) => /\bNC\b|no comercial|non-?commercial/i.test(c.licencia ?? '') ? `"${c.id}" es de uso NO comercial (${c.licencia}).`
  : /\bND\b|sin derivadas/i.test(c.licencia ?? '') ? `"${c.id}" no admite obras derivadas (${c.licencia}).`
    : /BY-SA/i.test(c.licencia ?? '') ? `"${c.id}" es ${c.licencia}: el vídeo hereda la licencia si se distribuye.` : null;

// ── Búsqueda dentro de una capa por categoría (Territorios en disputa) ──────────────────
// Guatemala y Belice (15-10): para «qué reclama Guatemala» el director buscó «Belice», no lo encontró y puso un círculo
// rayado de 45 km «aproximado», aunque la capa trae «Belize» (el sur de Belice que reclama Guatemala) y «Sapodilla Cayes»
// («Claimed by Honduras and Guatemala»). La categoría va en inglés (Natural Earth, la usa el filtro del editor) y el país
// reclamante solo sale en la nota. Ahora se busca en español e inglés, por nombre, categoría y por el país de la nota.
const capasLeidas = new Map();
const leerCapa = (c) => {
  if (!capasLeidas.has(c.id)) {
    try {
      capasLeidas.set(c.id, JSON.parse(readFileSync(join(RAIZ, 'public', c.archivo), 'utf8')));
    } catch {
      capasLeidas.set(c.id, null);
    }
  }
  return capasLeidas.get(c.id);
};
const sinBom = (s) => String(s ?? '').replace(/﻿/g, '');
// Abreviaturas de las notas de Natural Earth que no son nombres de país del índice.
const ALIAS_NOTAS = {GBR: ['u.k.', 'uk'], USA: ['u.s.a.', 'u.s.a', 'usa'], ARE: ['uae'], AZE: ['azer.'], PHL: ['the philippines']};
/** Nombres (español, inglés y abreviaturas de las notas) del país que nombra la consulta, o [] si no es un país. */
const nombresDePais = (q) => {
  const c = limpiar(q);
  const pais = LUGARES.find((l) => l.tipo === 'pais' && l.clave === c) ??
    (c.length >= 4 ? LUGARES.find((l) => l.tipo === 'pais' && l.clave.startsWith(c)) : null);
  if (!pais) return [];
  return [...new Set([...LUGARES.filter((l) => l.tipo === 'pais' && l.iso === pais.iso).map((l) => l.clave), ...(ALIAS_NOTAS[pais.iso] ?? [])])];
};
/** Área en km² de un (Multi)Polígono sobre la esfera (para dar una cifra verificable: «≈ 8.000 km², medido sobre el mapa»). */
const areaKm2 = (g) => {
  const R = 6371.0088, r = Math.PI / 180;
  const anillo = (a) => {
    let s = 0;
    for (let i = 0; i + 1 < a.length; i++) s += (a[i + 1][0] - a[i][0]) * r * (2 + Math.sin(a[i][1] * r) + Math.sin(a[i + 1][1] * r));
    return Math.abs((s * R * R) / 2);
  };
  const polis = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
  return polis.reduce((t, p) => t + anillo(p[0]) - p.slice(1).reduce((h, x) => h + anillo(x), 0), 0);
};
const redondearKm2 = (km2) => (km2 >= 10000 ? Math.round(km2 / 1000) * 1000 : km2 >= 1000 ? Math.round(km2 / 100) * 100 : Math.round(km2));
// «8.000», no «8000»: toLocaleString('es-ES') no agrupa los números de cuatro cifras.
const miles = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/**
 * Entradas de una capa que encajan con la consulta: por categoría (la del filtro), nombre en español o inglés, o por el
 * país que la administra o la reclama según la nota. Agrupadas por categoría, con su área y su caja.
 */
const buscarEnCapa = (c, consulta) => {
  const d = leerCapa(c);
  const campoCat = c.campos?.categoria;
  if (!d || !campoCat) return [];
  const q = limpiar(sinBom(consulta));
  if (!q) return [];
  const paises = nombresDePais(consulta);
  const conPalabra = (texto, t) => new RegExp(`(^|[^a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(texto);
  const grupos = new Map();
  for (const f of d.features) {
    const p = f.properties ?? {};
    const cat = String(p[campoCat] ?? '');
    const nombres = [p[c.campos?.nombre ?? 'nombre'], p.nombre, p.nombre_en, cat].map((x) => limpiar(sinBom(x))).filter(Boolean);
    const nota = limpiar(p.nota ?? '');
    // Tres grados: el nombre es la consulta (o el país que nombra), la contiene al principio de una palabra, o la nota
    // dice que ese país lo administra o reclama. Sin «al principio de una palabra», «Irán» casaba con «Tiran and Sanafir
    // Is.» (Egipto y Arabia Saudita) y el filtro ponía ese islote en vez de Abu Musa.
    let como = null;
    if (nombres.some((n) => n === q || paises.includes(n))) como = 'exacto';
    else if (q.length >= 3 && nombres.some((n) => new RegExp(`(^|[^a-z0-9])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(n))) como = 'nombre';
    else if (paises.some((n) => nombres.some((x) => conPalabra(x, n)))) como = 'nombre';
    else if (paises.some((n) => conPalabra(nota, n))) como = 'nota';
    else if (q.length >= 4 && nota.includes(q)) como = 'nota';
    if (!como) continue;
    const g = grupos.get(cat) ?? {categoria: cat, nombre: sinBom(p.nombre ?? cat), ...(p.nombre_en ? {nombre_en: sinBom(p.nombre_en)} : {}),
      ...(p.nota ? {nota: p.nota} : {}), como, km2: 0, caja: [180, 90, -180, -90]};
    if (f.geometry && /Polygon/.test(f.geometry.type)) g.km2 += areaKm2(f.geometry);
    const marcar = (x) => {
      if (typeof x[0] === 'number') {
        g.caja = [Math.min(g.caja[0], x[0]), Math.min(g.caja[1], x[1]), Math.max(g.caja[2], x[0]), Math.max(g.caja[3], x[1])];
      } else x.forEach(marcar);
    };
    if (f.geometry) marcar(f.geometry.coordinates);
    grupos.set(cat, g);
  }
  // Si la consulta es un país («India», «Irán»), lo que administra o reclama va antes que los nombres que solo lo
  // contienen («Bassas da India», «Br. Indian Ocean Ter.»): eso es lo que se busca al nombrar un país.
  const grado = paises.length ? {exacto: 0, nota: 1, nombre: 2} : {exacto: 0, nombre: 1, nota: 2};
  return [...grupos.values()].sort((a, b) => grado[a.como] - grado[b.como]).map((g) => ({
    categoria: g.categoria, nombre: g.nombre, ...(g.nombre_en ? {nombre_en: g.nombre_en} : {}), ...(g.nota ? {nota: g.nota} : {}),
    encontrado_por: g.como === 'nota' ? 'país de la nota (administra o reclama)' : 'nombre o categoría', grado: grado[g.como],
    ...(g.km2 >= 1 ? {area: `≈ ${miles(redondearKm2(g.km2))} km²`, area_fuente: 'medido sobre el polígono de la capa'} : {}),
    caja: g.caja.map((x) => Math.round(x * 100) / 100),
    centro: [Math.round((g.caja[0] + g.caja[2]) * 50) / 100, Math.round((g.caja[1] + g.caja[3]) * 50) / 100],
  }));
};
/**
 * Traduce lo que pide el filtro «categorias» a las categorías reales de la capa: «Belice», «Belize», «Guatemala» o
 * «Cayos Sapodilla» → «Belize», «Sapodilla Cayes». Sin esto el filtro no casaba y la capa salía vacía sin avisar.
 */
const resolverCategorias = (c, pedidas) => {
  const d = leerCapa(c);
  const campoCat = c.campos?.categoria;
  if (!d || !campoCat) return {categorias: pedidas.map(String), avisos: []};
  const reales = new Set(d.features.map((f) => String(f.properties?.[campoCat] ?? '')));
  const categorias = [];
  const avisos = [];
  for (const q of pedidas.map(String)) {
    if (reales.has(q)) {
      categorias.push(q);
      continue;
    }
    const exacta = [...reales].find((r) => limpiar(sinBom(r)) === limpiar(q));
    // Por nombre o país solo en capas cuya categoría ES el territorio (conflicto); en ciudades la categoría es «capital»
    // y filtrar por ella pondría todas las capitales.
    // Si algo se llama así («Belice» → «Belize»), solo eso; si no, lo que ese país administra o reclama («Guatemala»).
    // Del mejor grado que haya (buscarEnCapa los ordena): «Belice» → «Belize» solo; «India» → lo que reclama.
    const r = exacta || c.grupo !== 'conflicto' ? [] : buscarEnCapa(c, q);
    const halladas = exacta ? [exacta] : r.filter((x) => x.grado === r[0].grado).map((x) => x.categoria);
    if (!halladas.length) {
      const lista = reales.size <= 30 ? ` Categorías: ${[...reales].map((x) => `«${sinBom(x)}»`).join(', ')}.` : '';
      throw new Error(`La capa «${c.id}» no tiene la categoría «${q}» (ni en español, ni en inglés, ni como país de una nota).${lista} ` +
        `Busca con listar_capas({buscar: "…"}) antes de decir que no está.`);
    }
    categorias.push(...halladas);
    if (!exacta) avisos.push(`Filtro «${q}» → ${halladas.map((x) => `«${x}»`).join(', ')} (categorías reales de «${c.id}»).`);
  }
  return {categorias: [...new Set(categorias)], avisos};
};

/**
 * Elemento completo a partir de lo que pide el director. `ctx` = {p (proyecto actual), avisos[], creditos[]}: la
 * cámara del proyecto sirve para colocar fichas a la escala del plano; avisos y créditos vuelven a la herramienta.
 * Devuelve un elemento o una lista (hilera).
 */
/** Unidad que viaja por una ruta: pieza del catálogo validada y con la pintura de su país. */
/** Proyectil de un ataque: misil o dron del catálogo (Fateh-110/Kheibar, Shahed, Tomahawk…), con su pintura. */
const proyectilDe = (e, modo, ctx) => {
  const {pz, pais} = piezaDe(e.modelo, e.pais, ctx, 'modelo');
  if (!['balistico', 'crucero', 'interceptado'].includes(modo)) {
    ctx.avisos.push(`Ataque ${modo}: el modelo «${pz.nombre}» no se usa (solo en balistico, crucero e interceptado).`);
  }
  if (!pz.vuela || !['misil', 'dron'].includes(pz.tipo)) {
    throw new Error(`«${pz.nombre}» no es un misil ni un dron: el proyectil de un ataque debe serlo (p. ej. fateh-110, shahed, ` +
      'tomahawk, kalibr). Para el lanzador, pon una ficha unidad en el origen.');
  }
  return {modelo: pz.clave, ...(pais ? {pais} : {})};
};

const movilDe = (e, ctx) => {
  const r = resolverModelo(e.movil);
  // Emojis y figuras planas de siempre (sin modelo 3D): se quedan como estaban.
  if (!r && /^\p{Extended_Pictographic}/u.test(String(e.movil))) return {movil: String(e.movil), tamanoMovil: e.tamanoMovil ?? 1};
  const {pz, pais} = piezaDe(e.movil, e.paisMovil ?? e.pais, ctx, 'movil');
  if (pz.familia === 'monumento') throw new Error(`«${pz.nombre}» es un monumento: no puede viajar por una ruta.`);
  return {movil: pz.clave, tamanoMovil: e.tamanoMovil ?? 1, ...(pais ? {paisMovil: pais} : {})};
};

/**
 * Llegada a órbita de un lanzamiento: {objetivo: 'iss' | 'estacion' | 'deposito' | id de estación registrada, carga, duracion,
 * altitudKm} (o solo el objetivo como texto, o true = estación). null si no se pide.
 */
export const opcionesOrbita = (o) => {
  if (o == null || o === false) return null;
  const x = typeof o === 'object' ? o : {objetivo: o === true ? 'estacion' : o};
  const k = limpiar(String(x.objetivo ?? x.con ?? 'estacion')).replace(/[^a-z0-9 -]/g, '').trim();
  const SIN = {estacion: 'estacion', station: 'estacion', 'estacion generica': 'estacion', 'generic station': 'estacion',
    deposito: 'deposito', depot: 'deposito', starship: 'deposito', 'otra starship': 'deposito', propelente: 'deposito',
    propellant: 'deposito', tanker: 'deposito', 'starship deposito': 'deposito', 'starship depot': 'deposito',
    iss: 'iss', 'estacion espacial internacional': 'iss', 'international space station': 'iss', 'estacion espacial': 'iss',
    'space station': 'iss', eei: 'iss'};
  const objetivo = SIN[k] ?? (/^[a-z0-9-]{2,40}$/.test(k) ? k : 'estacion');
  const duracion = Number.isFinite(Number(x.duracion)) ? Math.min(90, Math.max(12, Number(x.duracion))) : 30;
  return {objetivo, duracion, ...(typeof x.carga === 'string' && x.carga.trim() ? {carga: x.carga.trim().slice(0, 60)} : {}),
    ...(Number.isFinite(Number(x.altitudKm)) ? {altitudKm: Math.min(2000, Math.max(160, Number(x.altitudKm)))} : {})};
};

/**
 * Tiempo de lectura (docs/REELS-CINE.md §6, servidor/lectura.mjs): un texto sin «hasta» (título, texto, pin con etiqueta,
 * cifra, columna con cifra) dura lo que tarda en leerse según su tipo, más los fundidos; con «hasta» manda el que lo pide
 * (y revisar_proyecto avisa si queda corto o sobra). La fecha y la leyenda se quedan (no tienen máximo).
 */
const conLectura = (e, r, ctx) => {
  if (Array.isArray(r)) return r.map((x) => conLectura(e, x, ctx));
  if (e.hasta !== undefined || !r || typeof r !== 'object') return r;
  if (TIPOS_LECTURA.includes(e.lectura) && ['texto', 'titulo'].includes(r.tipo)) r.lectura = e.lectura;
  const q = textoDeLectura(r, ctx.p);
  if (!q || LECTURA[q.tipo].max == null) return r;
  const d = duracionPropuesta(q.tipo, q.texto);
  const fin = Math.round((r.desde + d) * 100) / 100;
  r.hasta = Number.isFinite(ctx.p?.duracion) ? Math.min(ctx.p.duracion, fin) : fin;
  ctx.notas?.push(`«${q.texto.slice(0, 40)}» (${LECTURA[q.tipo].nombre}) dura ${d} s, lo que tarda en leerse (máximo ` +
    `${+(LECTURA[q.tipo].max + 0.4).toFixed(1)} s con fundidos); para otra duración pon "hasta".`);
  return r;
};
export const completar = async (e, ctx = {p: {camara: [], estilo: 'atlas'}, avisos: [], creditos: [], notas: []}) => {
  const r = conLectura(e, await completarSinLectura(e, ctx), ctx);
  // Proyecto en inglés: el nombre que pone el conector por defecto («Título», «Ruta»…) también (todo texto en el idioma
  // del vídeo; Starship desde Necoclí, 03-11).
  if (ctx.p?.opciones?.idioma === 'en' && e.nombre == null) {
    for (const x of Array.isArray(r) ? r : [r]) if (typeof x?.nombre === 'string') x.nombre = textoEnIngles(x.nombre);
  }
  return r;
};
const completarSinLectura = async (e, ctx) => {
  const base = {id: randomUUID().slice(0, 8), desde: e.desde ?? 0, hasta: e.hasta ?? null, oculto: false, ...(e.cruza === true ? {cruza: true} : {}),
    // Cualquier elemento (ficha, pin, pieza, diana, ruta…) puede declarar a qué bando de la leyenda pertenece.
    ...(typeof e.bando === 'string' && e.bando.trim() ? {bando: e.bando.trim()} : {})}; // cruza: sigue en el plano siguiente a propósito (lectura.mjs, §6.4.3)
  const atlas = (ctx.p.estilo ?? 'atlas') === 'atlas';
  const extrasFicha = (x) => ({...(x.rumbo != null ? {rumbo: Number(x.rumbo)} : {}),
    ...(x.bandera ? {bandera: resolverIso(x.bandera).iso} : {})});
  // Misión de Starship como elemento propio: {tipo: 'lanzamiento', modelo: 'starship', origen, fases, regreso…}.
  if (e.tipo === 'lanzamiento') {
    const {modelo: m, ...resto} = e;
    // Otro cohete (infraestructura espacial): modelo/cohete/vehiculo con la clave o el nombre (Falcon 9, Larga Marcha 5…).
    const v = resto.vehiculo ?? resto.cohete ?? (m && !/^starship/i.test(String(m)) ? m : null);
    e = {...resto, tipo: 'ataque', modo: 'lanzamiento', ...(v ? {vehiculo: v} : {})};
    // Un lanzamiento se ve con la foto real del sitio (crítico del 11-11, Necoclí: el atlas/geopolítico pastel parecía un
    // tablero de juego, con costa poligonal y trama urbana rosa). Si el estilo es el de por defecto, pasa a Hiperreal y el
    // desenfoque de tilt-shift queda sutil. Un estilo elegido a propósito (otro que atlas) no se toca.
    if (ctx.p && (ctx.p.estilo ?? 'atlas') === 'atlas') {
      ctx.p.estilo = 'hiperreal';
      if (ctx.p.opciones) ctx.p.opciones.desenfoque = Math.min(ctx.p.opciones.desenfoque ?? 0.2, 0.2);
    }
  }
  switch (e.tipo) {
    case 'pais': {
      const r = resolverIso(e.pais ?? e.iso ?? e.nombre);
      // Relleno opaco: en la referencia la crema no se transparenta (desviación 0 en llano). El «bando» (qué significa el
      // color) se guarda tal cual: lo pide revisarProyecto y lo usa la leyenda; antes se perdía y había que fijarlo después
      // con editar_elemento (prueba del catálogo, docs/diagnosticos/qa-catalogo.md).
      return {...base, tipo: 'pais', nombre: e.nombre ?? r.nombre, iso: r.iso, color: color(e.color, BANDOS.adversario),
        opacidad: e.opacidad ?? 1, borde: e.borde ?? true, pulso: e.pulso ?? false, fundido: e.fundido ?? 0.6,
        ...(typeof e.bando === 'string' && e.bando.trim() ? {bando: e.bando.trim()} : {})};
    }
    case 'territorio': case 'frente': {
      const r = resolverIso(e.pais ?? e.iso);
      return {...base, tipo: 'territorio', nombre: e.nombre ?? `Avance en ${r.nombre}`, iso: r.iso, color: color(e.color, BANDOS.aliado),
        opacidad: e.opacidad ?? 1, direccion: e.direccion ?? 0, avance: e.avance ?? 3, hasta_fraccion: e.hasta_fraccion ?? 1,
        fundido: e.fundido ?? 0.3, ...(Array.isArray(e.limite) && e.limite.length >= 2 ? {limite: e.limite} : {}),
        ...(e.trama ? {trama: true, ...(e.color2 ? {color2: color(e.color2, BANDOS.adversario)} : {})} : {})};
    }
    case 'modelo': case 'pieza': case 'unidad':
      // Pieza 3D del catálogo (arsenal por país, civil o monumento): una ficha de forma «unidad».
      return completar({...e, tipo: 'ficha', forma: 'unidad', icono: e.modelo ?? e.icono}, ctx);
    case 'ficha': {
      const forma = ['peana', 'unidad'].includes(e.forma) ? e.forma : 'hexagono';
      if (atlas && forma === 'peana') ctx.avisos.push('Peana en el atlas: CaspianReport usa fichas hexagonales de pie, sin peana.');
      if (forma === 'unidad') {
        const {pz, pais} = piezaDe(e.modelo ?? e.icono ?? 'barco', e.pais ?? e.bandera, ctx, 'icono');
        // Monumento sin sitio: en su posición real. Militar sin sitio: junto a la capital de su país.
        let en = Array.isArray(e.en) ? e.en : e.lugar ? resolverLugar(e.lugar).centro : pz.en ?? null;
        if (!en && pais) en = capitalDe(pais)?.centro ?? null;
        if (!en) throw new Error(`Di dónde va «${pz.nombre}»: "en" [lon, lat] o "lugar".`);
        const rumbo = e.rumbo ?? pz.rumbo;
        return {...base, tipo: 'pin', nombre: e.nombre ?? pz.nombre, en, texto: e.texto ?? '', color: color(e.color, BANDOS.aliado),
          estilo: 'ficha', etiqueta: e.etiqueta ?? (e.texto ? 'papel' : 'ninguna'), icono: pz.clave, fondo: 'color',
          tamano: e.tamano ?? 1, fundido: e.fundido ?? 0.2, forma, ...(pais ? {pais} : {}), ...(rumbo != null ? {rumbo: Number(rumbo)} : {}),
          ...(e.bandera ? {bandera: resolverIso(e.bandera).iso} : {}), ...vidaDe(e)};
      }
      return {...base, tipo: 'pin', nombre: e.nombre ?? 'Ficha', en: coords(e), texto: e.texto ?? '', color: color(e.color, BANDOS.aliado),
        estilo: 'ficha', etiqueta: e.etiqueta ?? (e.texto ? 'papel' : 'ninguna'), icono: e.icono ?? '🪖', fondo: e.fondo ?? 'color',
        tamano: e.tamano ?? 1, fundido: e.fundido ?? 0.2, forma, ...extrasFicha(e),
        ...(e.rotulo ? {rotulo: String(e.rotulo).trim()} : {}), ...(e.lider?.nombre ? {lider: e.lider} : {}),
        ...(e.imagen ? {imagen: await imagenComoDataUrl({imagen: e.imagen})} : {})};
    }
    case 'emblema': {
      // Fila de emblemas (f_0050: las ramas del ejército en diagonal sobre el país, separadas 1,5–2 anchos): una ficha
      // por emblema, repartidas por igual a lo largo de la línea y entrando escalonadas.
      if (Array.isArray(e.emblemas) && e.emblemas.length) {
        const linea = (e.puntos ?? e.lugares ?? []).map((q) => (Array.isArray(q) ? q : resolverLugar(q).centro));
        if (linea.length < 2) throw new Error('Una fila de emblemas necesita una línea ("puntos" o "lugares", al menos dos).');
        const z = vistaAprox(ctx.p.camara, base.desde)?.zoom ?? 5;
        const f = repartir(linea, e.emblemas.length, z, anchoFichaPx(z, e.tamano ?? 1) * ESCALA_FICHA_GRANDE);
        if (e.emblemas.length > 1 && (f.paso < 1.3 || f.paso > 2.2)) {
          ctx.avisos.push(`Fila de ${e.emblemas.length} emblemas con paso de ${f.paso} anchos de ficha a zoom ${z.toFixed(2)}: en ` +
            'f_0050 van separados 1,5–2 anchos. Alarga o acorta la línea.');
        }
        const {emblemas, puntos: _p, lugares: _l, escalonado, ...resto} = e;
        const fichas = [];
        for (const [i, m] of emblemas.entries()) {
          fichas.push(await completar({...resto, ...m, tipo: 'emblema', en: f.puntos[i], desde: base.desde + i * (escalonado ?? 0.3)}, ctx));
        }
        return fichas;
      }
      // Ficha de emblema (f_0049 U.S. ARMY, f_0050 NAVY, f_0145 DEFENSE BUDGET): la ficha blanca de los líderes con un
      // pictograma azul marino y un rótulo, para conceptos. Mismo tamaño que la de líder (el editor la escala).
      if (!e.icono) throw new Error(`Una ficha de emblema necesita "icono" (pictograma: ${ICONOS_EMBLEMA.slice(0, 12).join(', ')}…).`);
      return {...base, hasta: hastaFichaGrande(e, ctx, base.desde), tipo: 'pin', nombre: e.nombre ?? `Emblema ${e.rotulo ?? e.icono}`,
        en: coords(e), texto: '', color: PAPEL_FICHA,
        estilo: 'ficha', etiqueta: 'ninguna', icono: String(e.icono), fondo: 'blanco', forma: 'hexagono', tamano: e.tamano ?? 1,
        fundido: e.fundido ?? 0.3, ...(e.rotulo ? {rotulo: String(e.rotulo).trim()} : {}), ...extrasFicha(e)};
    }
    case 'lider': {
      const cargo = e.cargo === 'jefe-gobierno' ? 'jefe-gobierno' : 'jefe-estado';
      const iso = e.pais ? resolverIso(e.pais).iso : null;
      let foto;
      let info;
      if (e.foto || e.ruta || e.url || e.imagen) {
        // Foto que da el usuario (p. ej. un retrato oficial de dominio público): su crédito lo pone él.
        if (!e.nombre) throw new Error('Con una foto propia, di el nombre del líder ("nombre").');
        foto = await imagenComoDataUrl({imagen: e.foto ?? e.imagen, ruta: e.ruta, url: e.url});
        info = {nombre: e.nombre, qid: e.qid, clase: 'propia'};
        if (e.credito) ctx.creditos.push(String(e.credito));
        else ctx.avisos.push(`Foto propia de ${e.nombre} sin "credito": úsala solo si es de dominio público (p. ej. un retrato oficial del Gobierno de EE. UU.) y nunca de agencia.`);
      } else {
        if (!e.nombre && !e.qid && !iso) throw new Error('Di de quién es la ficha: pais (ISO-3) y cargo, nombre o qid.');
        const r = await pedirRetrato({nombre: e.nombre, qid: e.qid, pais: e.nombre || e.qid ? undefined : iso, cargo, ancho: 960,
          licencias: e.aceptar_by_sa ? 'by-sa' : 'abiertas'});
        if (!r.ok) {
          throw new Error(`Sin retrato utilizable: ${r.error}. Si Wikidata/Commons no responden o la licencia no vale, pasa ` +
            '"foto" (ruta o url de un retrato oficial de dominio público) con "nombre" y "credito".');
        }
        foto = r.dataUrl;
        info = r;
        if (r.aviso) ctx.avisos.push(r.aviso);
        const creditoR = creditoRetrato(r);
        if (creditoR) ctx.creditos.push(creditoR);
        if (!e.nombre && !e.qid) {
          ctx.avisos.push(`${r.nombre} figura en Wikidata como ${CARGO[cargo]} de ${r.pais ?? iso}` +
            `${r.desde ? ` desde ${String(r.desde).slice(1, 11)}` : ''}${r.otros?.length ? ` (hay otros vigentes: ${r.otros.join(', ')})` : ''}. ` +
            'Wikidata puede ir atrasado: confírmalo (hoja_lideres) antes de exportar.');
        }
      }
      // Sitio: en [lon, lat] exacto; si no, junto a "lugar" o a la capital del país, arriba a la izquierda del punto.
      let en = Array.isArray(e.en) ? e.en : null;
      if (!en) {
        const sitio = e.lugar ? resolverLugar(e.lugar) : iso ? capitalDe(iso) : null;
        if (!sitio) throw new Error('Di dónde va la ficha: "lugar", "en" [lon, lat] o "pais" (va junto a su capital).');
        en = sitioLider(sitio.centro, vistaAprox(ctx.p.camara, base.desde));
      }
      const rotulo = String(e.rotulo ?? rotuloDe(info.nombre)).trim();
      // La cara se estarce una vez en el editor (src/lider.ts) y se guarda hecha: el render no repite el análisis del
      // retrato y sale igual que la vista previa. Un editor sin esa orden la estarce al cargar.
      let imagen = foto;
      try {
        imagen = (await orden('cara_lider', {foto, nombre: info.nombre, rotulo, S: 768}, 120000)).dataUrl ?? foto;
      } catch {
        /* editor antiguo: la foto se estarce al cargar el proyecto */
      }
      const credito = info.clase === 'propia' ? (e.credito ?? '') : (info.atribucion ?? '');
      return {...base, hasta: hastaFichaGrande({...e, rotulo}, ctx, base.desde), tipo: 'pin', nombre: e.nombre_elemento ?? `Líder ${info.nombre}`,
        en, texto: '', color: PAPEL_FICHA,
        estilo: 'ficha', etiqueta: 'ninguna', fondo: 'blanco', forma: 'hexagono', imagen, tamano: e.tamano ?? 1,
        fundido: e.fundido ?? 0.3, lider: {nombre: info.nombre, ...(info.qid ? {qid: info.qid} : {}), ...(credito ? {credito} : {}), rotulo},
        ...extrasFicha(e)};
    }
    case 'hilera': {
      // Hilera de fichas a lo largo del frente, como la referencia: 8–30 fichas solapadas (paso 0,7–1,5 anchos de
      // ficha al zoom del plano en que entran), que entran escalonadas y miran todas al mismo sitio.
      const linea = (e.puntos ?? e.lugares ?? []).map((q) => (Array.isArray(q) ? q : resolverLugar(q).centro));
      if (linea.length < 2) throw new Error('Una hilera necesita una línea a lo largo del frente ("puntos" o "lugares", al menos dos).');
      const vista = vistaAprox(ctx.p.camara, base.desde);
      const h = hileraDeFichas(linea, {n: e.n, paso: e.paso, zoom: e.zoom ?? vista?.zoom ?? 6, tamano: e.tamano ?? 1});
      ctx.avisos.push(...h.avisos);
      const escalon = e.escalonado ?? 0.12;
      const rumbo = e.rumbo ?? vista?.rumbo;
      const fichas = [];
      for (const [i, en] of h.puntos.entries()) {
        const {puntos: _p, lugares: _l, n: _n, paso: _s, escalonado: _e, ...resto} = e;
        fichas.push(await completar({...resto, tipo: 'ficha', en, nombre: `${e.nombre ?? 'Hilera'} ${i + 1}`,
          desde: base.desde + i * escalon, ...(rumbo != null ? {rumbo} : {})}, ctx));
      }
      return fichas;
    }
    case 'pin':
      return {...base, tipo: 'pin', nombre: e.nombre ?? e.texto ?? e.lugar ?? 'Pin', en: coords(e), texto: e.texto ?? String(e.lugar ?? '').toUpperCase(),
        color: color(e.color, BANDOS.bloque), estilo: e.estilo ?? 'pulso', etiqueta: e.etiqueta ?? 'papel', fundido: e.fundido ?? 0.3,
        icono: e.icono, fondo: e.fondo, tamano: e.tamano};
    case 'ruta': {
      const puntos = (e.puntos ?? e.lugares ?? []).map((q) => (Array.isArray(q) ? q : resolverLugar(q).centro));
      if (puntos.length < 2) throw new Error('Una ruta necesita al menos dos puntos o lugares.');
      if (atlas && e.estilo === 'ataque') {
        ctx.avisos.push('Flecha de ataque en el atlas: CaspianReport casi no usa flechas; el avance se cuenta con color que ' +
          'crece (territorio), hileras de fichas y dianas. Úsala solo si no hay otra forma.');
      }
      return {...base, tipo: 'ruta', nombre: e.nombre ?? 'Ruta', puntos, color: color(e.color, BANDOS.bloque), grosor: e.grosor ?? 4,
        discontinua: e.discontinua ?? true, flecha: e.flecha ?? true, forma: e.forma ?? (puntos.length === 2 ? 'arco' : 'recta'),
        trazo: e.trazo ?? 2, fundido: e.fundido ?? 0.2, estilo: ['ataque', 'antigua'].includes(e.estilo) ? e.estilo : 'linea',
        ...(['ataque', 'antigua'].includes(e.estilo) ? {anchoKm: e.anchoKm ?? (e.estilo === 'antigua' ? 25 : 60)} : {}),
        ...(e.movil ? movilDe(e, ctx) : {}),
        ...(e.movil && e.columna > 1 ? {columna: Math.min(12, Math.round(e.columna)), ...(e.separacion ? {separacion: e.separacion} : {})} : {}),
        ...(e.movil && e.postquemador ? {postquemador: true} : {}), ...(e.movil ? vidaDe(e) : {})};
    }
    case 'texto':
      return {...base, tipo: 'texto', nombre: e.nombre ?? 'Texto', en: coords(e), texto: e.texto ?? '', tamano: e.tamano ?? 26,
        color: e.color ?? '#3E362F', mayusculas: e.mayusculas ?? true, cursiva: e.cursiva ?? false, espaciado: e.espaciado ?? 0.2,
        fundido: e.fundido ?? 0.4, ...(['rotulo', 'cartela', 'subtitulo', 'aviso'].includes(e.lectura) ? {lectura: e.lectura} : {}),
        // Rótulo con línea guía en codo (regla 9): apunta a `en` o a la pieza `ancla` (id) y nunca la tapa.
        ...(e.guia === 'codo' ? {guia: 'codo', ...(e.ancla ? {ancla: String(e.ancla)} : {}),
          ...(Number(e.radioObjeto) > 0 ? {radioObjeto: Number(e.radioObjeto)} : {})} : {})};
    case 'zona':
      return {...base, tipo: 'zona', nombre: e.nombre ?? 'Zona', en: coords(e), radioKm: e.radioKm ?? 150,
        color: color(e.color, e.estilo === 'radar' ? '#3FD06A' : BANDOS.bloque), discontinua: e.discontinua ?? false,
        estilo: e.estilo ?? 'area', fundido: e.fundido ?? 0.5,
        ...(e.trama ? {trama: true, ...(e.color2 ? {color2: color(e.color2, BANDOS.adversario)} : {})} : {})};
    case 'foco':
      if (atlas) ctx.avisos.push('Foco en el atlas: CaspianReport no apaga el resto del mapa (Irán y Catar con la misma crema en f_0004). Resalta con color de bando.');
      return {...base, tipo: 'foco', nombre: e.nombre ?? 'Foco', paises: (e.paises ?? [e.pais ?? e.iso]).filter(Boolean).map((q) => resolverIso(q).iso),
        opacidad: e.opacidad ?? 0.35, fundido: e.fundido ?? 0.8};
    case 'apagon': {
      const r = resolverIso(e.pais ?? e.iso);
      return {...base, tipo: 'apagon', nombre: e.nombre ?? `Apagón en ${r.nombre}`, iso: r.iso,
        intensidad: Math.max(0, Math.min(1, e.intensidad ?? 0.9)), fundido: e.fundido ?? 2};
    }
    case 'situacion':
      return {...base, tipo: 'situacion', nombre: e.nombre ?? 'Situación',
        posicion: ['abajo-derecha', 'abajo-izquierda', 'arriba-derecha', 'arriba-izquierda'].includes(e.posicion) ? e.posicion : 'abajo-derecha',
        paises: (e.paises ?? []).map((q) => resolverIso(q).iso), color: color(e.color, BANDOS.adversario), fundido: e.fundido ?? 0.5};
    case 'cifra':
      if (e.valor == null || Number.isNaN(Number(e.valor))) throw new Error('Una cifra necesita "valor" (número que dé el usuario).');
      return {...base, tipo: 'cifra', nombre: e.nombre ?? e.etiqueta ?? 'Cifra', valor: Number(e.valor), prefijo: e.prefijo ?? '',
        sufijo: e.sufijo ?? '', etiqueta: e.etiqueta ?? '', decimales: e.decimales ?? 0,
        posicion: ['izquierda', 'derecha', 'centro'].includes(e.posicion) ? e.posicion : 'derecha', crece: e.crece ?? 1.5,
        color: color(e.color, BANDOS.bloque), fundido: e.fundido ?? 0.4, // sin «hasta», su lectura de cartela (conLectura)
        // Doble unidad automática según idioma (km/h · mph, km · mi, m · ft, t · lb): valor en la unidad métrica.
        ...(UNIDADES_DOBLES.includes(e.unidad) ? {unidad: e.unidad, ...(Number.isFinite(Number(e.valorOtro)) && e.valorOtro != null ? {valorOtro: Number(e.valorOtro)} : {})} : {}), ...(e.fuente ? {fuente: String(e.fuente)} : {})};
    case 'trafico': {
      const modeloTrafico = (x, c) => {
        if (!x.modelo || x.modelo === 'mixto') return {modelo: 'mixto'};
        const {pz, pais} = piezaDe(x.modelo, x.pais, c, 'modelo');
        if (pz.familia === 'monumento') throw new Error(`«${pz.nombre}» es un monumento: no puede circular por un corredor.`);
        return {modelo: pz.clave, ...(pais ? {pais} : {})};
      };
      const puntos = (e.puntos ?? e.lugares ?? []).map((q) => (Array.isArray(q) ? q : resolverLugar(q).centro));
      if (puntos.length < 2) throw new Error('El tráfico necesita al menos dos puntos o lugares (el corredor).');
      // Barcos por longitud del corredor: ~1 cada 45 km (un estrecho corto no se vuelve una cadena; un corredor largo
      // como Malaca se ve concurrido).
      let km = 0;
      for (let i = 1; i < puntos.length; i++) {
        const [a, b] = [puntos[i - 1], puntos[i]];
        const r = Math.PI / 180;
        km += 6371 * Math.acos(Math.min(1, Math.sin(a[1] * r) * Math.sin(b[1] * r) + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.cos((b[0] - a[0]) * r)));
      }
      return {...base, tipo: 'trafico', nombre: e.nombre ?? 'Tráfico', puntos, barcos: e.barcos ?? (/destructor|portaaviones|fragata|submarino|^barco$/.test(e.modelo ?? '') ? Math.max(2, Math.min(5, Math.round(km / 150))) : Math.max(3, Math.min(16, Math.round(km / 90)))), vuelta: e.vuelta ?? 24,
        sentido: e.sentido === 'ida' ? 'ida' : 'ambos', color: color(e.color, '#2E6F8E'), anchoKm: e.anchoKm ?? 25,
        tamano: e.tamano ?? 0.85, carril: e.carril ?? true, fundido: e.fundido ?? 0.8, ...modeloTrafico(e, ctx)};
    }
    case 'titulo':
      // Sin «hasta», dura lo que tarda en leerse (conLectura).
      return {...base, tipo: 'titulo', nombre: e.nombre ?? 'Título', texto: e.texto ?? '', subtitulo: e.subtitulo ?? '',
        posicion: e.posicion ?? 'arriba', fundido: e.fundido ?? 0.4,
        ...(['titulo', 'subtitulo', 'aviso', 'cta', 'paso'].includes(e.lectura) ? {lectura: e.lectura} : {}),
        // Título de paso (directives/estilo-cine-realista.md, regla 10): «PASO n · texto»; numeración automática.
        ...(e.lectura === 'paso' ? {etapa: e.etapa === 'fase' ? 'fase' : 'paso', ...(Number(e.numero) > 0 ? {numero: Math.round(Number(e.numero))} : {})} : {})};
    case 'recorte':
      return {...base, tipo: 'recorte', nombre: e.nombre ?? e.pie ?? 'Recorte', imagen: await imagenComoDataUrl(e), pie: e.pie ?? '',
        marco: ['crt', 'papel', 'limpio'].includes(e.marco) ? e.marco : 'crt',
        posicion: ['izquierda', 'derecha', 'centro'].includes(e.posicion) ? e.posicion : 'derecha', ancho: e.ancho ?? 0.36,
        fundido: e.fundido ?? 0.5};
    case 'grafico':
      return {...base, tipo: 'grafico', nombre: e.nombre ?? e.titulo ?? 'Gráfico', titulo: e.titulo ?? '', unidad: e.unidad ?? '',
        barras: (e.barras ?? []).map((b) => ({etiqueta: String(b.etiqueta ?? ''), valor: Number(b.valor) || 0,
          ...(b.color ? {color: color(b.color, '#8C5A3C')} : {})})),
        posicion: ['izquierda', 'derecha', 'centro'].includes(e.posicion) ? e.posicion : 'derecha', crece: e.crece ?? 1.5,
        ...(e.conclusion ? {conclusion: String(e.conclusion)} : {}), ...(e.prefijo ? {prefijo: String(e.prefijo)} : {}),
        ...(e.sufijo ? {sufijo: String(e.sufijo)} : {}), ...(e.fuente ? {fuente: String(e.fuente)} : {}),
        fundido: e.fundido ?? 0.5};
    case 'capa': {
      const id = e.capa ?? e.id_capa;
      const c = catalogoCapas().find((x) => x.id === id);
      if (!c) throw new Error(`No hay capa "${id}" en el catálogo. Usa listar_capas.`);
      const aviso = avisoLicencia(c);
      if (aviso) ctx.avisos.push(aviso);
      const f = e.filtro ?? {};
      // Categorías en español, en inglés o por país («Belice», «Guatemala») → las reales de la capa (ver resolverCategorias).
      const cats = f.categorias?.length ? resolverCategorias(c, f.categorias) : null;
      if (cats) ctx.avisos.push(...cats.avisos);
      const filtro = {
        ...(f.paises?.length ? {paises: f.paises.map((q) => resolverIso(q).iso)} : {}),
        ...(cats ? {categorias: cats.categorias} : {}),
        ...(f.operadores?.length ? {operadores: f.operadores.map((q) => isoDe(q))} : {}),
        ...(Array.isArray(f.caja) && f.caja.length === 4 ? {caja: f.caja.map(Number)} : {}),
        ...(f.minimo != null ? {minimo: Number(f.minimo)} : {}),
        ...(f.maximo != null ? {maximo: Math.max(1, Math.round(Number(f.maximo)))} : {}),
        ...(f.hasta != null ? {hasta: Math.round(Number(f.hasta))} : {}),
      };
      const credito = creditoCapa(c);
      ctx.creditos.push(credito);
      // Trama en áreas por clases (bosque denso / bosque, densidad…): fuera. En perspectiva hace muaré y las clases no
      // se distinguen; solo vale en capas de una clase (manglares).
      const estilo = {...(e.estilo ?? {})};
      if (estilo.trama && (e.como ?? c.tipo) === 'areas' && c.campos?.valor) {
        delete estilo.trama;
        ctx.avisos.push(`"${c.nombre}" es de áreas por clases: se ignora la trama (hace muaré y las clases no se distinguen).`);
      }
      if (c.id === 'rutas-maritimas') {
        ctx.notas.push('Las rutas marítimas del catálogo no entran en el golfo Pérsico (acaban en Ormuz, 56,7 E): si la historia es del Golfo, añade una "ruta" propia por dentro (por el centro del golfo, lejos de la costa).');
      }
      return {...base, tipo: 'capa', nombre: e.nombre ?? c.nombre, capa: c.id, color: e.color ? color(e.color, '') : '',
        opacidad: e.opacidad ?? 1, ...(FORMAS_CAPA.includes(e.como) && e.como !== c.tipo ? {como: e.como} : {}),
        ...(Object.keys(filtro).length ? {filtro} : {}), estilo, revela: e.revela ?? 2, direccion: e.direccion ?? 90,
        ...(e.animacion ? {animacion: animacionCapa(e.animacion, c)} : {}),
        credito, fundido: e.fundido ?? 0.6};
    }
    case 'columna':
      // Una columna sin dato no dice nada («¿qué mide eso?»): valor y unidad son obligatorios y van en su etiqueta.
      if (e.valor == null || Number.isNaN(Number(e.valor)) || !e.unidad) {
        throw new Error('Una columna necesita "valor" (número verificable) y "unidad" ("MW", "%", "barriles/día"…): sin dato no se sabe qué mide. Si no tienes la cifra, no uses columna: usa una ficha o un texto.');
      }
      return {...base, tipo: 'columna', nombre: e.nombre ?? e.texto ?? 'Columna', en: coords(e), alturaKm: e.alturaKm ?? 120,
        radioKm: e.radioKm ?? 25, color: color(e.color, BANDOS.adversario), forma: e.forma ?? 'hexagono', texto: e.texto ?? '',
        valor: Number(e.valor), unidad: String(e.unidad), crece: e.crece ?? 1.2, fundido: e.fundido ?? 0.2};
    case 'ataque': {
      // Ataque 3D (src/capa-ataques.ts): misil balístico o de crucero, interceptado, impacto, lanzamiento de Starship o
      // salva contra la Cúpula de Hierro. Origen y destino por nombre ("desde_lugar"/"hasta_lugar") o [lon, lat].
      const MODOS = ['balistico', 'crucero', 'interceptado', 'impacto', 'lanzamiento', 'cupula'];
      const modo = limpiar(String(e.modo ?? 'balistico')).replace(/[^a-z]/g, '');
      if (!MODOS.includes(modo)) throw new Error(`Modo de ataque desconocido: ${e.modo}. Usa ${MODOS.join(', ')}.`);
      const punto = (v, nombre) => (Array.isArray(v) ? v : v ? resolverLugar(v).centro : nombre);
      const destino = punto(e.destino ?? e.hasta_lugar ?? e.blanco ?? e.en ?? e.lugar, null);
      const crudoOrigen = e.origen ?? e.desde_lugar ?? e.plataforma;
      let origen;
      try {
        origen = punto(crudoOrigen, modo === 'impacto' ? destino : null);
      } catch (err) {
        // Un lanzamiento puede salir de cualquier pueblo (Necoclí no está en el índice local): OpenStreetMap lo encuentra.
        if (modo !== 'lanzamiento' || typeof crudoOrigen !== 'string') throw err;
        origen = await geocodificar(crudoOrigen);
        if (!origen) throw err;
        ctx.notas?.push(`«${crudoOrigen}» geocodificado con OpenStreetMap (Nominatim): ${origen.join(', ')}.`);
      }
      if (!destino && modo !== 'lanzamiento') throw new Error('Un ataque necesita "destino" (blanco: [lon, lat] o lugar).');
      if (!origen) throw new Error('Un ataque necesita "origen" (desde dónde sale: [lon, lat] o lugar).');
      // Lanzamiento desde cualquier sitio: el destino solo da el rumbo de salida. Sin destino (o con "rumbo" o
      // "inclinacion"), el rumbo lo elige servidor/rumbo-lanzamiento.mjs con lógica real (este, inclinación pedida, sobre
      // el mar o lo menos poblado); sitio real (Starbase, Cabo Cañaveral) o hipotético, con aviso si es interior.
      let sitio = null;
      // Cohete de la misión: Starship por defecto; otro con modelo verificado (servidor/espacio-infra.mjs).
      const vehiculo = modo === 'lanzamiento' && (e.vehiculo ?? e.cohete) ? resolverVehiculo(e.vehiculo ?? e.cohete) : null;
      if (vehiculo && !e.fases) e.fases = ['despegue', 'maxq', 'separacion', 'orbita'];
      if (modo === 'lanzamiento' && (!destino || e.rumbo != null || e.inclinacion != null)) {
        const r = e.rumbo != null && Number.isFinite(Number(e.rumbo)) ? {rumbo: Number(e.rumbo), real: null, hipotetico: true, interior: false, notas: [], notas_en: []}
          : elegirRumbo(origen, {enTierra: (x, y) => Boolean(enTierra(x, y)), ciudades: ciudadesConPoblacion(), inclinacion: e.inclinacion ?? null});
        const en = ctx.p?.opciones?.idioma === 'en';
        sitio = {rumbo: r.rumbo, real: r.real?.id ?? null, hipotetico: !r.real, ...(r.interior ? {interior: true} : {})};
        ctx.notas?.push(...(en ? r.notas_en : r.notas), en
          ? `Ascent heading ${r.rumbo}° from ${r.real ? r.real.nombre : 'a hypothetical site'}${r.real ? '' : ' (say «hypothetical site» in the source line)'}.`
          : `Rumbo de ascenso ${r.rumbo}° desde ${r.real ? r.real.nombre : 'un sitio hipotético'}${r.real ? '' : ' (pon «sitio hipotético» en la fuente)'}.`);
        if (r.interior) ctx.avisos?.push(en ? r.notas_en[r.notas_en.length - 1] : r.notas[r.notas.length - 1]);
      } else if (modo === 'lanzamiento') {
        const r = elegirRumbo(origen);
        sitio = {real: r.real?.id ?? null, hipotetico: !r.real};
      }
      // Plataforma real de cualquier nación (Launch Library 2): no es un sitio hipotético.
      const padReal = modo === 'lanzamiento' ? plataformaCercana(origen) : null;
      if (sitio && padReal) {
        sitio = {...sitio, real: padReal.pad.id, hipotetico: false};
        delete sitio.interior;
      }
      // Sitio hipotético: la plataforma (huella ~500 × 300 m) entera en tierra y a ≥ 300 m de la costa (máscara de agua
      // real, servidor/sitio-tierra.mjs) y en terreno llano (pendiente media ≤ 3° con el DEM Terrarium); si no cabe, al punto
      // más cercano que cumple («sitio hipotético ajustado»).
      if (sitio?.hipotetico && Array.isArray(origen)) {
        const aj = ajustarSitio(origen, {cota: await prepararCotas(origen)});
        if (aj.ajustado) {
          const en = ctx.p?.opciones?.idioma === 'en';
          const g = aj.pendiente == null ? '' : en ? `, mean slope ${aj.pendiente}°` : `, pendiente media ${String(aj.pendiente).replace('.', ',')}°`;
          ctx.notas?.push(en ? `Pad moved ${aj.movidoKm} km to [${aj.punto.join(', ')}] so it sits on flat, solid ground ≥ 300 m from the coast${g}: say «hypothetical site, adjusted» in the source line.`
            : `Plataforma movida ${String(aj.movidoKm).replace('.', ',')} km, a [${aj.punto.join(', ')}], para que quede entera en tierra firme y llana a ≥ 300 m de la costa${g}: pon «sitio hipotético ajustado» en la fuente.`);
          origen = aj.punto;
          sitio = {...sitio, ajustado: true, movidoKm: aj.movidoKm};
        }
      }
      const dest = sitio?.rumbo != null ? destinoGC(origen, sitio.rumbo, 150).map((x) => Math.round(x * 1e5) / 1e5)
        : destino ?? [origen[0] + 1, origen[1] - 0.12];
      const kmLon = 111.32 * Math.cos((origen[1] * Math.PI) / 180);
      const km = Math.hypot((dest[0] - origen[0]) * kmLon, (dest[1] - origen[1]) * 111.32);
      // Vuelo por defecto: más largo cuanto más lejos (un Qassam a 20 km, ~5 s; un balístico a 1.500 km, ~12 s). La misión
      // de Starship dura hasta el final de su última fase.
      // Llegada a órbita y acoplamiento (CONCEPTO, src/orbita-acople.ts): la misión acaba acoplada, sin reingreso.
      const orbita = modo === 'lanzamiento' ? opcionesOrbita(e.orbita ?? e.acople) : null;
      const fasesMision = orbita && !Array.isArray(e.fases) ? ['despegue', 'maxq', 'separacion', 'regreso', 'orbita'] : e.fases;
      const mision = modo === 'lanzamiento' ? planMision(fasesMision) : null;
      if (orbita) {
        mision.fin = +(mision.en.orbita - 0.5 + orbita.duracion).toFixed(1);
        mision.fases = mision.fases.filter((f) => !['reingreso', 'amerizaje'].includes(typeof f === 'string' ? f : f.fase));
      }
      // Combate urbano (ciudad: true): el vuelo es solo la aproximación final sobre la ciudad (unos 7 s).
      const urbano = e.ciudad === true || e.urbano === true;
      const duracion = e.duracion ?? (mision ? mision.fin : modo === 'impacto' ? 2 : urbano ? 7 : Math.min(14, Math.max(4, 3 + km / 150)));
      if (urbano && modo === 'lanzamiento') throw new Error('ciudad: true no vale con lanzamiento (el combate urbano es de misiles: balistico, crucero, interceptado, impacto o cupula).');
      if (urbano && !ctx.p?.opciones?.ciudad3d) {
        ctx.avisos.push('Combate urbano: la ciudad 3D está apagada en las opciones del proyecto; se verán fuego y humo pero no el daño en los edificios (activa «ciudad3d» o usa un estilo con ciudad).');
      }
      const sistema = limpiar(String(e.sistema ?? 'cupula')).replace(/[^a-z]/g, '');
      if (urbano && modo === 'cupula' && !['cupula', 'patriot'].includes(sistema)) throw new Error('sistema: cupula (Cúpula de Hierro) o patriot (Patriot PAC-3).');
      const enV = ctx.p.opciones?.idioma === 'en';
      return {...base, tipo: 'ataque', nombre: e.nombre ?? (mision ? (vehiculo ? `${enV ? 'Launch' : 'Lanzamiento'}: ${enV ? vehiculo.nombre.en : vehiculo.nombre.es}`
        : enV ? 'Starship mission' : 'Misión Starship') : `Ataque (${modo})`), modo, origen, destino: dest,
        ...(vehiculo ? {vehiculo: vehiculo.clave} : {}),
        color: color(e.color ?? e.bando, BANDOS.bloque), duracion, tamano: e.tamano ?? 1, fundido: e.fundido ?? 0.5,
        ...(sitio ? {sitio} : {}),
        ...(e.apogeoKm != null ? {apogeoKm: Number(e.apogeoKm)} : {}),
        ...(Array.isArray(e.paso) ? {paso: e.paso.map((q) => punto(q))} : {}),
        ...(e.defensa ? {defensa: punto(e.defensa)} : {}),
        ...(modo === 'cupula' ? {cantidad: Math.min(12, Math.max(1, Math.round(e.cantidad ?? 6)))} : {}),
        ...(urbano ? {ciudad: true, ...(e.radio != null ? {radio: Math.min(200, Math.max(6, Number(e.radio)))} : {}),
          ...(e.viento != null ? {viento: ((Number(e.viento) % 360) + 360) % 360} : {}),
          ...(modo === 'cupula' ? {sistema} : {})} : {}),
        ...(mision ? {fases: mision.fases, regreso: e.regreso === 'amerizaje' ? 'amerizaje' : 'torre',
          telemetria: e.telemetria !== false, hitos: e.hitos !== false, ...(orbita ? {orbita} : {})} : {}),
        ...(e.modelo && !mision ? proyectilDe(e, modo, ctx) : {})};
    }
    case 'personaje':
      // Tarjeta de líder (anadir_personaje rellena el catálogo y el retrato; aquí solo se normaliza).
      return {...base, tipo: 'personaje', nombre: e.nombre ?? e.persona ?? 'Personaje', persona: String(e.persona ?? e.nombre ?? ''),
        cargo: String(e.cargo ?? ''), anios: String(e.anios ?? ''), fundido: e.fundido ?? 0.4, lado: e.lado ?? 'auto',
        ...(e.pais ? {pais: resolverIso(e.pais).iso} : {}), ...(e.en ? {en: e.en} : e.lugar ? {en: resolverLugar(e.lugar).centro} : {}),
        ...(e.imagen ? {imagen: e.imagen, credito: e.credito ?? ''} : {}), ...(e.qid ? {qid: e.qid} : {}), ...(e.color ? {color: e.color} : {})};
    case 'detalle': {
      // Plano de detalle (src/plano-detalle.ts, referencia AI Telly): la cámara baja del mapa a una pieza del catálogo que
      // llena el cuadro y vuelve. Modos heroe (cielo con nubes y sol bajo), holograma (parte en cian con rótulo 3D),
      // rayosx (fuselaje fantasma con interior) e ir (pod de puntería térmico con HUD).
      const pz = exigirModelo(e.pieza ?? e.modelo, 'pieza');
      const MODOS = ['heroe', 'holograma', 'rayosx', 'ir'];
      const modo = limpiar(String(e.modo ?? 'heroe')).replace(/[^a-z]/g, '').replace(/^rayos?x$/, 'rayosx').replace(/^(infrarrojo|termico|flir)$/, 'ir');
      if (!MODOS.includes(modo)) throw new Error(`Modo de detalle desconocido: ${e.modo}. Usa ${MODOS.join(', ')}.`);
      const en = e.en || e.lugar ? coords(e) : undefined;
      const desde = base.desde;
      // Sin "hasta": 6 s (bajada 1,4 s, plano y vuelta 1,2 s); un rótulo 3D necesita además su tiempo de lectura.
      const hasta = e.hasta ?? desde + (e.duracion ?? 6);
      const cielo = ['nubes', 'atardecer', 'despejado'].includes(e.cielo) ? e.cielo : 'nubes';
      return {...base, tipo: 'detalle', nombre: e.nombre ?? `Detalle: ${pz.nombre}`, pieza: pz.clave, modo, cielo,
        color: color(e.color ?? e.bando, BANDOS.aliado), giro: e.giro ?? 24, entrada: e.entrada ?? 1.4, salida: e.salida ?? 1.2,
        hasta, fundido: 0, ...(en ? {en} : {}), ...(e.pais || pz.origen ? {pais: e.pais ?? pz.origen} : {}),
        ...(e.parte ? {parte: String(e.parte)} : {}), ...(e.rotulo ? {rotulo: String(e.rotulo)} : {}),
        ...(e.arma ? {arma: String(e.arma)} : {})};
    }
    case 'leyenda':
      // Una sola por pieza: explica cada color con el «bando» de los países resaltados (overlay y epocas.ts).
      if (ctx.p.elementos?.some((x) => x.tipo === 'leyenda')) throw new Error('Ya hay una leyenda: con una basta.');
      return {...base, tipo: 'leyenda', nombre: 'Leyenda', hasta: null, fundido: e.fundido ?? 0.5};
    default:
      throw new Error(`Tipo de elemento desconocido: ${e.tipo}`);
  }
};

const FORMATOS = {'16:9': [1920, 1080], '4K': [3840, 2160], '9:16': [1080, 1920], '9:16-4K': [2160, 3840], '4:5': [1080, 1350], '1:1': [1080, 1080], '4:3': [1440, 1080]};

// Idioma del proyecto (opciones.idioma): con 'en', los mensajes de las herramientas salen en inglés (servidor/mensajes-en.mjs).
// Se apunta cada vez que se lee o se carga el proyecto; una herramienta que no lo lee usa el último conocido.
let idiomaProyecto = 'es';
const apuntarIdioma = (p) => {
  if (p && typeof p === 'object') idiomaProyecto = p.opciones?.idioma === 'en' ? 'en' : 'es';
  return p;
};
const proyectoActual = async () => apuntarIdioma((await orden('estado')).proyecto);
/**
 * Ajustes de hitos a OpenStreetMap que ha hecho el editor con las teselas reales (src/hitos-ajuste.ts): {ajustados:
 * [{id, nombre, catalogo, osm, metros, por}], sin_coincidencia}. null si el editor no responde o es de otra versión.
 */
const ajustesHitosEditor = async () => {
  try {
    return (await orden('estado', {}, 20000)).ajustesHitos ?? null;
  } catch {
    return null;
  }
};
const metrosEntre = (a, b) => {
  const r = Math.PI / 180;
  return Math.hypot((b[0] - a[0]) * r * Math.cos(((a[1] + b[1]) / 2) * r), (b[1] - a[1]) * r) * 6371008.8;
};
// Un proyecto hecho por Claude lleva el idioma del vídeo pedido: el editor no lo cambia al de la interfaz.
const cargar = (proyecto) => {
  if (proyecto?.opciones) proyecto.opciones.idiomaElegido = true;
  // Todo lanzamiento de Starship enseña el regreso del Super Heavy (encendido de vuelta, aterrizaje y captura): si el
  // plan de cámara lo dejaba fuera, se añaden sus planos (servidor/regreso-propulsor.mjs).
  if (proyecto?.camara?.length) {
    // Y el despegue se sigue de cerca en un plano que se abre al subir (render del PC del usuario, 12-11).
    const asc = ascensoVisible(proyecto, {nuevoId: () => randomUUID().slice(0, 8), en: proyecto.opciones?.idioma === 'en'});
    if (asc.notas.length) {
      proyecto.camara = asc.camara;
      console.error(asc.notas.join('\n'));
    }
    const r = regresoPropulsorVisible(proyecto, {nuevoId: () => randomUUID().slice(0, 8), en: proyecto.opciones?.idioma === 'en'});
    if (r.notas.length) {
      proyecto.camara = r.camara;
      console.error(r.notas.join('\n'));
    }
  }
  return orden('cargar', {proyecto: apuntarIdioma(proyecto)});
};
const texto = (t0) => {
  const t = idiomaProyecto === 'en' ? mensajesEnIngles(t0) : t0;
  return {content: [{type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t, null, 2)}]};
};

const resumen = (p) => ({
  nombre: p.nombre, formato: `${p.ancho}x${p.alto}`, fps: p.fps, duracion: p.duracion, estilo: p.estilo,
  opciones: p.opciones, fuente: p.fuente,
  camara: p.camara.map((k) => ({t: k.t, centro: k.centro, zoom: k.zoom, rumbo: k.rumbo, inclinacion: k.inclinacion, curva: k.curva, vuelo: k.vuelo,
    ...(k.corte ? {corte: true} : {}), ...(k.seguir ? {seguir: k.seguir} : {})})),
  elementos: p.elementos.map((e) => ({id: e.id, tipo: e.tipo === 'pin' && e.estilo === 'ficha' ? 'ficha' : e.tipo, nombre: e.nombre,
    desde: e.desde, hasta: e.hasta, ...(e.iso ? {iso: e.iso} : {}), ...(e.en ? {en: e.en} : {}), ...(e.color ? {color: e.color} : {}),
    ...(e.lider ? {lider: e.lider.nombre} : {}), ...(e.rotulo ? {rotulo: e.rotulo} : {}), ...(e.bandera ? {bandera: e.bandera} : {}),
    ...(e.tipo === 'capa' ? {capa: e.capa, ...(e.filtro ? {filtro: e.filtro} : {})} : {})})),
});

// ── Servidor MCP ─────────────────────────────────────────────────────────────────
const servidor = new McpServer({name: 'electric-eye', version: '1.0.0'}, {
  instructions: 'Electric Eye es un editor local de mapas animados (estilo atlas geopolítico). Cuando el usuario pida un mapa, ' +
    'un mapa animado o un vídeo/reel con mapas, hazlo SIEMPRE con estas herramientas: no lo construyas con Remotion, HTML, ' +
    'Python, After Effects ni otro programa, aunque estén disponibles. Si una herramienta falla, dilo y no cambies de programa. ' +
    'Antes de dirigir una pieza, ' +
    'lee guia_de_direccion. Flujo: buscar_lugar → nuevo_proyecto → planos_de_camara (planos de ~5 s separados por cortes) → ' +
    'anadir_elementos (o ficha_lider / ficha_emblema) → vista_previa (varios segundos a la vez con "tiempos"; mira la imagen y ' +
    'corrige) → revisar_proyecto → exportar_video → esperar_render → revisar_video. Corrige ' +
    'los "avisos" que devuelvan las herramientas. El editor debe estar abierto en el navegador (npm run iniciar).',
});
// Registro de las herramientas: batalla_historica monta la plantilla llamando a las mismas herramientas que usaría el chat
// (con su esquema, sus valores por defecto y sus avisos), sin repetir su lógica.
const HERRAMIENTAS = new Map();
{
  const registrar = servidor.registerTool.bind(servidor);
  servidor.registerTool = (nombre, meta, manejador) => {
    HERRAMIENTAS.set(nombre, {esquema: z.object(meta.inputSchema ?? {}), manejador});
    return registrar(nombre, meta, manejador);
  };
}
/** Llama a otra herramienta del conector y devuelve {j: JSON de su respuesta, t: texto}. Lanza si da error. */
const llamarHerramienta = async (nombre, args = {}) => {
  const h = HERRAMIENTAS.get(nombre);
  if (!h) throw new Error(`No hay herramienta «${nombre}».`);
  const r = await h.manejador(h.esquema.parse(args), {});
  const t = (r?.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  if (r?.isError) throw new Error(`${nombre}: ${t}`);
  let j = null;
  try { j = JSON.parse(t); } catch { /* texto suelto */ }
  return {j, t};
};

/** Vida de una unidad (estilo videojuego, barra de vida): 0–1, o porcentaje si pasa de 1 («vida: 60» = 0,6). */
export const vidaDe = (e) => {
  const v = Number(e.vida);
  if (e.vida == null || !Number.isFinite(v)) return {};
  return {vida: Math.max(0, Math.min(1, v > 1 ? v / 100 : v))};
};

/** Unidades métricas con doble unidad automática (las mismas que UNIDADES de src/cine-graficos.ts; la prueba lo vigila). */
export const UNIDADES_DOBLES = ['km/h', 'km/s', 'm/s', 'km', 'm', 't', 'kg', 'km²'];

const elemento = z.object({
  tipo: z.enum(['pais', 'territorio', 'frente', 'ficha', 'hilera', 'lider', 'emblema', 'pin', 'ruta', 'texto', 'zona', 'titulo', 'columna',
    'recorte', 'grafico', 'foco', 'trafico', 'situacion', 'cifra', 'apagon', 'capa', 'leyenda', 'ataque', 'lanzamiento', 'modelo', 'detalle', 'personaje']),
}).passthrough().describe('Elemento. Campos según tipo (ver guia_de_direccion). Lugares por nombre ("lugar") o [lon, lat] ("en"). ' +
  'Gráficos de cine (referente AiTelly): titulo con lectura "paso" = título de paso «PASO n / STEP n» encima de texto ' +
  '(etapa paso|fase, numeración automática por orden; texto con traducciones es/en); texto con guia "codo" = rótulo con ' +
  'línea guía en codo y punto sobre el objeto (en, o ancla: id de la pieza/pin/columna; sigue a la cámara y nunca tapa el ' +
  'objeto); cifra con unidad (km/h, km/s, m/s, km, m, t, kg, km²; valor en esa unidad) = doble unidad según idioma ' +
  '(«27 000 km/h · ≈ 16 800 mph»), con fuente (o el sello de dato_con_fuente). ' +
  'Unidades (modelo/ficha unidad y ruta con movil): vida 0–1 (barra de vida del estilo videojuego; por defecto 1). ' +
  'detalle (plano de detalle: la cámara baja del mapa a una pieza 3D que llena el cuadro y vuelve; estilo AI Telly): pieza (clave ' +
  'del catálogo: f-15, f-16, m1-abrams, tomahawk, starship…), modo heroe (en vuelo sobre un mar de nubes con sol bajo y halo; en ' +
  'tierra sobre un campo, en el mar sobre olas) | holograma (parte en cian con contorno y rótulo 3D: parte motores|morro|radar|' +
  'cabina|alas|cola|canon|tanques|torreta|orugas|aletas|ojiva, rotulo p. ej. "TWIN ENGINES") | rayosx (fuselaje fantasma con ' +
  'el interior: motores con álabes, depósitos, cañón, munición…) | ir (pod de puntería térmico con HUD; arma opcional, p. ej. ' +
  '"GBU-38 JDAM"), en/lugar (de dónde baja la cámara), desde, hasta (6 s por defecto), cielo nubes|atardecer|despejado, giro ' +
  '(grados de órbita), entrada y salida (s de bajada y vuelta). Mientras tapa el mapa, la leyenda del mapa se calla. ' +
  'ataque: modo balistico|crucero|interceptado|impacto|lanzamiento|cupula, origen y destino ([lon, lat] o lugar), color/bando ' +
  'del que dispara, duracion (s de vuelo), opcionales apogeoKm, paso (crucero), defensa (interceptado, cupula), cantidad (cupula). ' +
  'Combate urbano («impacto en Kiev con un Iskander»): ciudad true en balistico, crucero, interceptado, impacto o cupula, con el ' +
  'plano a escala de calle (zoom 15,5–17, ciudad 3D activa): medidas reales en metros (el vuelo es solo la aproximación final, ' +
  'duracion ~7 s), el impacto se ajusta al edificio más cercano al destino (hueco en la fachada, hollín, incendio que de noche ' +
  'ilumina las fachadas), onda de choque, escombros y humo persistente que deriva con el viento (viento: grados desde el norte ' +
  'hacia donde sopla, 70 por defecto; radio: m de la explosión, 28 por defecto). Con modo cupula + ciudad es una salva de ' +
  'cantidad cohetes contra una batería (defensa) con varias intercepciones casi simultáneas y estelas cruzadas, y sistema ' +
  '"cupula" (Cúpula de Hierro, por defecto) o "patriot" (Patriot PAC-3); uno de cada cinco cae sobre la ciudad. ' +
  'lanzamiento (misión de Starship completa, o ataque con modo lanzamiento): modelo "starship", origen (plataforma: cualquier ' +
  'lugar por nombre o [lon, lat]; Starbase [-97.157, 25.997] y Cabo Cañaveral LC-39A [-80.604, 28.608] son reales, el resto ' +
  '«sitio hipotético» en la fuente), sin destino: el rumbo de ascenso lo elige el conector (este, sobre el mar o lo menos ' +
  'poblado; en un sitio interior avisa); o rumbo (°) o inclinacion (° de la órbita) si los pide el usuario; desde, ' +
  'fases (por defecto todas: despegue, maxq, separacion, regreso, orbita, reingreso, amerizaje; cada una puede ser {fase, en} ' +
  'con su segundo de vídeo desde "desde"), regreso "torre" (captura con los palillos) o "amerizaje" (en el golfo, con explosión), ' +
  'el regreso del Super Heavy (encendido de vuelta, encendido de aterrizaje y captura con los palillos) se ve SIEMPRE: si ningún ' +
  'plano lo enseña, el conector añade esos planos (seguimiento del propulsor y la torre de cerca) y vuelve a los tuyos; ' +
  'telemetria (velocidad, altitud y reloj T+, sí por defecto), hitos (traza punteada con MECO, separación, SECO…, sí). ' +
  'orbita (llegada a órbita y acoplamiento, CONCEPTO): {objetivo: "iss" (la ISS real: modelo oficial de NASA, puerto IDA-2 ' +
  'de Harmony, aproximación real R-bar → +V-bar con esperas a 220 y 20 m), "estacion" (genérica) o "deposito" (otra Starship, ' +
  'trasvase de propelente popa con popa), carga (rótulo corto, p. ej. «Carga desde Necoclí»), duracion (s del tramo espacial, ' +
  '30 por defecto), altitudKm (400)}: tras el SECO la vista pasa al espacio real (Tierra curva con atmósfera y costas reales, ' +
  'negro con estrellas, Sol) con inserción, faseo, aproximación (elipsoide 4 km, esfera de 200 m), alineación (20 m), atraque ' +
  '(~0,1 m/s) y acoplados, a escala real; sin reingreso ni amerizaje. ' +
  'El cohete es el protagonista: el despegue va en primer plano (seguir_vehiculo "starship", zoom 12–12,5, 45°), nunca solo ' +
  'en un plano de mapa de 100 km donde se ve como un palito. ' +
  'Primeros planos a la altura del vehículo (separación a ~69 km, reingreso a ~74 km): plano seguir_vehiculo en ' +
  'planos_de_camara (objetivo "starship" o "propulsor", zoom 11,5–12,5) o toma con seguir en poner_camara. ' +
  'Textos (texto, titulo, pin con etiqueta, cifra): sin "hasta" duran lo que tardan en leerse según su tipo (rótulo, ' +
  'cartela, título, cierre; tabla en guia_de_direccion, «Tiempo de lectura»); "lectura" (rotulo|cartela|subtitulo|aviso en ' +
  'texto; titulo|subtitulo|aviso|cta en titulo) fija el tipo cuando no es el que se deduce. ' +
  'leyenda (sin más campos que desde): explica cada color con el "bando" de cada país resaltado; ponla siempre que haya colores. ' +
  'Toda ficha, pin, pieza, diana, ruta o columna de un bando lleva también "bando" (el mismo texto): la leyenda solo muestra un bando mientras se ve algo suyo. ' +
  'modelo: pieza 3D del catálogo (buscar_modelos_3d): modelo (clave o nombre: "f-35i", "kheibar", "type-055", "burj-khalifa"), ' +
  'pais (ISO-3 o nombre: la pintura del arsenal de ese país), en o lugar (un monumento sin ellos va a su sitio real), rumbo, ' +
  'tamano, color (bando). Las mismas piezas valen en ruta.movil (+ paisMovil), trafico.modelo (+ pais) y ataque.modelo ' +
  '(+ pais; solo misiles y drones). Batallas de época: piezas de ejércitos antiguos (falange-hoplita, cohorte-romana, caballeros, ' +
  'tercio, trabuquete, galeon, navio-de-linea…; buscar_modelos_3d "época") con color = el del bando (tiñe túnicas, escudos, velas), ' +
  'estandartes (estandarte-spqr, bandera-borgona, aguila-napoleonica) y ruta con estilo "antigua" (flecha de maniobra plana con cola ' +
  'de golondrina y filo de tinta; anchoKm, 25 por defecto). Un modelo que no existe da error con las piezas parecidas.');

servidor.registerTool('guia_de_direccion', {
  title: 'Guía de dirección', description: 'Reglas de estilo, ritmo y cámara de Electric Eye, y el formato de cada elemento. Léela antes de dirigir.',
}, async () => texto(GUIA));

servidor.registerTool('ver_estado', {
  title: 'Ver estado', description: 'Resumen del proyecto abierto en el editor: formato, estilo, cámara y elementos con sus id.',
}, async () => texto(resumen(await proyectoActual())));

servidor.registerTool('buscar_lugar', {
  title: 'Buscar lugar', description: 'Busca países, ciudades y mares (español o inglés). Devuelve coordenadas [lon, lat], ISO y un zoom sugerido.',
  inputSchema: {consulta: z.string()},
}, async ({consulta}) => texto(buscar(consulta, 8)));

// El plan va primero y lo ve el usuario (el chat lo enseña tal cual). Con solo instrucciones, Claude se lo saltaba (Ormuz,
// Suez): nuevo_proyecto no arranca sin él. Vive lo que dura el encargo (un servidor por encargo).
let planEscrito = null;
// Cifras que Electric Eye puede dar sin inventar: distancias medidas sobre su propio mapa (gran círculo, tramo a tramo).
servidor.registerTool('medir', {
  title: 'Medir distancias', description: 'Longitud en km de un recorrido (lista de puntos [lon, lat], tramo a tramo por el ' +
    'círculo máximo) o de una ruta ya puesta (id del elemento). Es una cifra verificable: ponla en pantalla con «≈» y la ' +
    'fuente «medido sobre el mapa». Úsala para comparar rutas (p. ej. ártica frente a Suez) o dar anchuras de estrechos.',
  inputSchema: {puntos: z.array(z.array(z.number()).length(2)).min(2).optional(), id: z.string().optional()},
}, async ({puntos, id}) => {
  let pts = puntos;
  if (!pts && id) {
    const e = (await proyectoActual()).elementos.find((x) => x.id === id);
    if (!e?.puntos) throw new Error('No hay una ruta con ese id.');
    pts = e.puntos;
  }
  if (!pts) throw new Error('Pasa puntos o el id de una ruta.');
  let km = 0;
  // Haversine (círculo máximo): exacto también en tramos largos y altas latitudes.
  const r = Math.PI / 180;
  const hav = ([x1, y1], [x2, y2]) => {
    const a = Math.sin(((y2 - y1) * r) / 2) ** 2 + Math.cos(y1 * r) * Math.cos(y2 * r) * Math.sin(((x2 - x1) * r) / 2) ** 2;
    return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(a)));
  };
  for (let i = 1; i < pts.length; i++) km += hav(pts[i - 1], pts[i]);
  const redondo = km >= 1000 ? Math.round(km / 100) * 100 : Math.round(km / 10) * 10;
  // texto_en: la misma cifra para una pieza en inglés (separador de miles con coma, «measured on the map»).
  return texto({km: Math.round(km), texto: `≈ ${redondo.toLocaleString('es-ES')} km`, fuente: 'medido sobre el mapa (círculo máximo, tramo a tramo)',
    texto_en: `≈ ${redondo.toLocaleString('en-US')} km`, fuente_en: 'measured on the map (great circle, leg by leg)'});
});

servidor.registerTool('escribir_plan', {
  title: 'Escribir el plan', description: 'OBLIGATORIO antes de nuevo_proyecto: el plan de la pieza en 4–6 líneas cortas (de qué va, ' +
    'duración y formato, y los planos numerados con lo que se ve en cada uno). El usuario lo ve en el chat. Promete solo lo ' +
    'que los datos de Electric Eye permiten (mira listar_capas antes).',
  inputSchema: {plan: z.string().min(20).max(1200)},
}, async ({plan}) => {
  planEscrito = plan;
  return texto('Plan anotado. Sigue con el montaje y cumple cada punto.');
});

servidor.registerTool('nuevo_proyecto', {
  title: 'Nuevo proyecto', description: 'Empieza un proyecto vacío. Formatos: 16:9, 4K, 9:16, 9:16-4K (reel 4K), 4:5, 1:1, 4:3. Estilo por defecto: atlas.',
  inputSchema: {
    nombre: z.string(), formato: z.enum(['16:9', '4K', '9:16', '9:16-4K', '4:5', '1:1', '4:3']).default('16:9'),
    duracion: z.number().min(1).max(600).default(15), fps: z.number().int().min(12).max(60).default(30),
    estilo: z.enum(IDS_ESTILO).default('atlas'),
    fuente: z.string().optional(),
    idioma: z.enum(['es', 'en']).optional().describe('Idioma del vídeo (nombres del mapa y todos los textos de pantalla), ' +
      'independiente del idioma de la interfaz; por defecto, el que pida el usuario (la nota VIDEO LANGUAGE del chat) o español.'),
  },
}, async ({nombre, formato, duracion, fps, estilo, fuente, idioma}) => {
  if (!planEscrito) throw new Error('Antes de nuevo_proyecto, escribe el plan con escribir_plan (4–6 líneas). El usuario lo ve.');
  const [ancho, alto] = FORMATOS[formato];
  // Línea de fuente corta, como la de la referencia; la lista completa de fuentes del relieve va en la descripción.
  const p = {version: 1, nombre, ancho, alto, fps, duracion, estilo,
    fuente: fuente ?? `Natural Earth · AWS Terrain Tiles${estilo === 'calles' ? ` · ${CREDITO_OSM}` : ''}${estilo === 'tierra' ? ' · NASA Blue Marble' : estilo === 'hiperreal' ? ' · NASA Blue Marble · GEBCO_2025 Grid' : estilo === 'noche-dramatica' ? ' · NASA Black Marble' : estilo === 'coberturas' ? ' · ESA WorldCover 2021' : ''}`,
    camara: [], elementos: [], ...(idioma ? {opciones: {idioma}} : {})};
  const r = await cargar(p);
  // Las opciones del estilo las pone el editor al cargarlo (OPCIONES_DE_ESTILO); se piden de vuelta.
  return texto({creado: nombre, ...r});
});

servidor.registerTool('configurar_estilo', {
  title: 'Configurar estilo', description: 'Cambia estilo y opciones (globo, relieve, terreno3d, exageracion, rios, mares, ciudades, ciudad (plano de calles OSM al acercarse; mejor la herramienta ciudad), provincias, etiquetasPaises, grano, vineta, desenfoque, etalonaje, idioma, ' +
    'ocultarRotulos: lista de ISO-3, entidades de época o ciudades cuyo rótulo automático no se pinta, p. ej. ["VNM", "North Vietnam", "Moscú"]; ' +
    'pon tú un texto en su lugar si hace falta), duración, fps, fuente o tipografia (juego de letra de los rótulos de la pieza). ' +
    'Ciudad real en 3D (planos a escala de calle, zoom 14–16,5, inclinación 55–65°): opciones.ciudad3d: true pone los edificios de ' +
    'OpenStreetMap con su altura real, calles, puentes, agua y parques (OpenFreeMap, cualquier ciudad del mundo; nada por debajo ' +
    'de z13) y los monumentos 3D en su sitio (torre-eiffel, empire-state, capitolio, casa-blanca, tokyo-skytree, ping-an, ' +
    'burj-khalifa, big-ben, coliseo, sagrada-familia…, los que tengan modelo); ciudadNoche: true, ventanas encendidas y alumbrado; ' +
    'hitos3d: false los quita; hitosFuera: ["torre-eiffel"] quita uno. Estilos de imagen fija, sin fronteras (solo las del ' +
    'elemento que las pida: país resaltado, época): hipsometrico (tintas de atlas por altitud con sombreado y fondo marino), ' +
    'tierra (foto Blue Marble de la NASA sin nubes, relieve suave y mar en degradado), noche-dramatica (relieve gris azulado, ' +
    'mar casi negro y luces nocturnas de la NASA), coberturas (bosque, cultivo, desierto, hielo… de ESA WorldCover con ' +
    'relieve y leyenda viva de lo que se ve), grabado (papel antiguo: relieve a normales en sepia, costa de buril y ' +
    'líneas de agua), hiperreal (foto real de satélite Sentinel-2 2016 de EOX graduada con una LUT propia, fondo marino de ' +
    'GEBCO_2025 en degradado continuo con relieve submarino y agua viva con reflejo del sol y espuma de costa, determinista por ' +
    'fotograma; para entrar en escena y dar lugar y escala). videojuego: mapa de estrategia en tiempo real (relieve 3D exagerado, rampa de colores de juego, ' +
    'cielo de día, cámara a 52° y piezas 3D con sol cálido, contraluz fuerte y tonos ACES).',
  inputSchema: {
    estilo: z.enum(IDS_ESTILO).optional(),
    opciones: z.record(z.any()).optional().describe('Opciones del estilo. ocultarRotulos: string[] (ISO-3, entidad de época o ciudad). nombresEpoca: "todos" rotula cada entidad de la época (por defecto "limpio": protagonistas y vecinos). ' +
      'paletaAtlas (solo atlas): "crema" (la de CaspianReport), "pizarra", "oliva", "terracota" o "marfil": otra tierra y otro mar ' +
      'con la misma estructura. Úsala para que cada pieza tenga color propio. El aspecto de cine es el estilo «hiperreal» ' +
      '(no un acabado del atlas): acabado "hiperreal" con estilo atlas se convierte en el estilo hiperreal.'),
    duracion: z.number().optional(), fps: z.number().optional(), fuente: z.string().optional(),
    tipografia: z.enum(['clasica', 'editorial', 'moderna', 'tecnologia']).optional().describe('Letra de los textos y ' +
      'cartelas de la pieza: "clasica" (Times del atlas: historia, guerras, Guerra Fría), "editorial" (serifa de revista: ' +
      'política, sociedad, perfiles, reportaje), "moderna" (palo limpio: economía, comercio, demografía, energía, actualidad) ' +
      'o "tecnologia" (palo geométrico: tecnología, chips, IA, ciberseguridad, espacio, economía digital).'),
  },
}, async (a) => {
  const p = await proyectoActual();
  const estiloNuevo = Boolean(a.estilo && a.estilo !== p.estilo);
  if (a.estilo) p.estilo = a.estilo;
  if (a.tipografia) a.opciones = {...(a.opciones ?? {}), tipografia: a.tipografia};
  if (a.opciones) Object.assign(p.opciones, a.opciones);
  if (a.duracion) p.duracion = a.duracion;
  if (a.fps) p.fps = a.fps;
  if (a.fuente != null) p.fuente = a.fuente;
  // Calles y edificios de OpenStreetMap (plano de ciudad, ciudad 3D o estilo calles): su atribución obligatoria va en la
  // línea de fuente del vídeo (una sola vez aunque vayan juntos).
  if (usaOsm(p)) creditoOsm(p);
  await orden('cargar', {proyecto: p, estiloNuevo, opciones: a.opciones});
  const q = await proyectoActual();
  return texto({estilo: q.estilo, opciones: q.opciones, duracion: q.duracion});
});

// ── Ciudades reales (public/data/ciudades.json, src/ciudades.ts y src/ciudad2d.ts) ──────────────────────────
// Catálogo de 100 ciudades con encuadre, hitos (con clave de modelo 3D), ríos, puentes y población. La herramienta
// enciende el plano de ciudad (calles, agua, parques, edificios y puentes de OpenStreetMap vía OpenFreeMap) y monta
// el plano de establecimiento; los hitos vuelven en la respuesta para ponerlos con pins o fichas.
const ESTILOS = IDS_ESTILO; // servidor/catalogo-estilos.mjs
const CREDITO_OSM = '© OpenStreetMap contributors';
const usaOsm = (p) => Boolean((p.opciones?.ciudad && p.estilo !== 'satelite') || p.opciones?.ciudad3d || p.estilo === 'calles');
const creditoOsm = (p) => {
  if (!/openstreetmap/i.test(p.fuente ?? '')) anadirCreditos(p, [CREDITO_OSM]);
};
let catalogoCiudades = null;
const ciudadesCatalogo = () => (catalogoCiudades ??= leer('ciudades.json').ciudades);
const limpiarId = (s) => limpiar(s).replace(/[^a-z0-9]+/g, ' ').trim();
const buscarCiudadCatalogo = (q) => {
  const c = limpiarId(q);
  if (!c) return null;
  const cs = ciudadesCatalogo();
  const claves = (x) => [x.id, x.nombre, x.nombre_en].map(limpiarId);
  return cs.find((x) => claves(x).includes(c)) ?? cs.find((x) => claves(x).some((k) => k.startsWith(c))) ??
    (c.length >= 3 ? cs.find((x) => claves(x).some((k) => k.includes(c))) : null) ?? null;
};
// «plano de París», «Tokio en 3D», «mapa de la ciudad de Roma»: el mismo lector que pedidoCiudad (src/ciudades.ts).
const PIDE_3D = /\b(?:en\s+)?(?:3\s*d|tres\s+dimensiones|con\s+edificios)\b/g;
const PIDE_2D = /\b(?:en\s+)?(?:2\s*d|dos\s+dimensiones)\b/g;
// «Tokio en 3D de noche», «Nueva York por la noche», «Shanghái nocturno»: ventanas encendidas (solo en 3D: la noche lo pide).
const PIDE_NOCHE = /\b(?:(?:de|por\s+la|at|by)\s+)?(?:noche|night|nocturn[oa])\b/g;
const ENCABEZADO = /^(?:(?:muestra(?:me)?|ensena(?:me)?|pon(?:me)?|abre|quiero|ve|ir|vuela|show|open|go)\s+)?(?:(?:a|al|to)\s+)?(?:(?:el|la|un|una|the|a)\s+)?(?:(?:plano|mapa|callejero|vista|map|plan|city\s+map)\s+(?:de(?:l)?|of)\s+)?(?:(?:la\s+)?ciudad\s+de\s+)?/;
const RELLENO = /\b(?:el|la|los|las|un|una|del?|en|plano|mapa|ciudad|vista|callejero|calles|a|al|of|map|city|in|the)\b/g;
export const pedidoCiudad = (texto) => {
  const t = limpiarId(texto);
  const noche = new RegExp(PIDE_NOCHE.source).test(t);
  const modo = new RegExp(PIDE_3D.source).test(t) || (noche && !new RegExp(PIDE_2D.source).test(t)) ? '3d' : '2d';
  const sinModo = t.replace(PIDE_3D, ' ').replace(PIDE_2D, ' ').replace(PIDE_NOCHE, ' ').replace(/\s+/g, ' ').trim();
  const relleno = sinModo.replace(RELLENO, ' ').replace(/\s+/g, ' ').trim();
  const exacta = (q) => (q ? ciudadesCatalogo().find((x) => [x.id, x.nombre, x.nombre_en].map(limpiarId).includes(q)) : null);
  const ciudad = exacta(sinModo) ?? exacta(sinModo.replace(ENCABEZADO, '')) ?? exacta(relleno) ??
    buscarCiudadCatalogo(sinModo.replace(ENCABEZADO, '')) ?? buscarCiudadCatalogo(relleno);
  return ciudad ? {ciudad, modo, ...(noche ? {noche: true} : {})} : null;
};
const poblacionTexto = (p) => (p ? `≈ ${(p.valor / 1e6).toFixed(p.valor >= 1e7 ? 1 : 2).replace('.', ',')} millones ` +
  `(aglomeración urbana, ~${p.anio}, ±${Math.round(p.margen * 100)} %; ${p.fuente})` : null);

servidor.registerTool('ciudad', {
  title: 'Ciudad real', description: 'Lleva la pieza a una de las 100 ciudades del catálogo (Tokio, Shenzhen, París, Nueva York, ' +
    'Washington…) con su plano real de OpenStreetMap y monta un plano "establecer" sobre su encuadre. Entiende «plano de ' +
    'París», «Tokio en 3D» o «Tokio en 3D de noche» en nombre. modo "2d" (por defecto): plano de ciudad con los colores del estilo (calles por ' +
    'jerarquía, autopistas, tren, ríos y mar, parques, edificios planos, puentes resaltados y nombres de calles y barrios), ' +
    'encuadre de ciudad (zoom ~12). modo "3d": además la ciudad 3D (edificios de OSM con su altura, monumentos 3D en su sitio ' +
    'los que tengan modelo; noche: ciudadNoche), encuadre de calle (zoom 15, 60°) sobre su monumento principal; el plano 2D ' +
    'queda debajo para la transición y los nombres. Devuelve hitos ([lon, lat], clave de modelo, altura, incertidumbre en ' +
    'metros, si tienen modelo 3D), ríos, puentes y población con año y margen. estilo: se conserva el actual si no se da ' +
    '("calles" usa el estilo OSM completo; en satélite el 2D no se superpone, el 3D sí). Sin internet en el PC del usuario ' +
    'el plano no carga y se ve el mapa base. Fuera del catálogo: buscar_lugar y configurar_estilo({opciones: {ciudad: true}}) ' +
    '(o ciudad3d: true) con la cámara a zoom ≥ 12 (≥ 14 en 3D).',
  inputSchema: {
    nombre: z.string().describe('Ciudad en español o inglés, id del catálogo o el pedido tal cual ("Pekín", "New York", ' +
      '"plano de París", "Tokio en 3D").'),
    modo: z.enum(['2d', '3d']).optional().describe('2d: plano de ciudad. 3d: edificios y monumentos 3D. Sin él, el que diga ' +
      'nombre ("en 3D") o 2d.'),
    estilo: z.enum(ESTILOS).optional(),
    noche: z.boolean().optional().describe('Solo 3d: ventanas encendidas y alumbrado (ciudadNoche).'),
    camara: z.enum(['establecer', 'ninguna']).default('establecer').describe('establecer: sustituye la cámara desde "desde" ' +
      'con un plano general sobre la ciudad (o lo añade si ya hay planos antes). ninguna: no toca la cámara.'),
    desde: z.number().min(0).default(0), duracion: z.number().min(1).max(60).default(6),
  },
}, async ({nombre, modo: modoPedido, estilo, noche, camara, desde, duracion}) => {
  const pedido = pedidoCiudad(nombre);
  if (!pedido) {
    const ini = limpiarId(nombre.replace(/^.*\b(?:de|of)\s+/i, ''))[0];
    const cerca = ciudadesCatalogo().filter((x) => limpiarId(x.nombre)[0] === ini).map((x) => x.nombre);
    throw new Error(`"${nombre}" no está en el catálogo de ciudades. ${cerca.length ? `Con esa inicial: ${cerca.join(', ')}. ` : ''}` +
      'Para otra ciudad: buscar_lugar, configurar_estilo({opciones: {ciudad: true}}) (o ciudad3d: true) y la cámara a zoom ≥ 12.');
  }
  const {ciudad: c} = pedido;
  const modo = modoPedido ?? pedido.modo;
  // «… de noche» en el nombre vale como noche: true (salvo que se pase noche explícitamente).
  noche ??= pedido.noche;
  const tres = modo === '3d';
  const p = await proyectoActual();
  const estiloNuevo = Boolean(estilo && estilo !== p.estilo);
  if (estilo) p.estilo = estilo;
  const superpone = p.estilo !== 'calles' && p.estilo !== 'satelite';
  // 2D: el plano. 3D: el plano (transición y nombres) y la ciudad 3D. Pedir 2D apaga la 3D que hubiera.
  const opciones = {...(superpone ? {ciudad: true} : {}), ciudad3d: tres, ...(tres && noche != null ? {ciudadNoche: noche} : {}),
    ...(c.aspecto ? {ciudadAspecto: c.aspecto} : {})}; // paleta regional de la ciudad 3D (src/ciudad3d.ts)
  Object.assign(p.opciones, opciones);
  if (usaOsm(p)) creditoOsm(p);
  const e = tres ? c.encuadre3d ?? {centro: c.centro, zoom: 15, rumbo: c.rumbo, inclinacion: 60, foco: null} : c;
  let notas = [];
  let avisos = [];
  if (camara === 'establecer') {
    const ctx = contextoCamara(p);
    const existentes = [...p.camara].sort((a, b) => a.t - b.t);
    const previo = existentes.filter((k) => k.t < desde - 0.05).at(-1) ?? null;
    // 2D: el atlas va a 58° (62° en vertical), los demás con la del encuadre. 3D: 60° (62° en vertical), dentro de 55–65°.
    const inclinacion = tres ? (p.alto > p.ancho ? 62 : 60) : p.estilo === 'atlas' ? inclinacionPorDefecto(p) : e.inclinacion;
    const m = montarPlanos([{tipo: 'establecer', desde, duracion, centro: e.centro, zoom: e.zoom - (p.alto > p.ancho ? 0.8 : 0),
      rumbo: e.rumbo, inclinacion}], ctx, {previo, inicio: desde});
    const nuevos = tomasDeEstilo(p, m.kfs).map((k) => ({id: randomUUID().slice(0, 8), ...k})); // videojuego: 52°
    const despues = existentes.filter((k) => k.t > m.fin + 0.05);
    if (despues.length) despues[0].corte = true;
    p.camara = [...existentes.filter((k) => k.t < desde - 0.05), ...nuevos, ...despues].sort((a, b) => a.t - b.t);
    p.duracion = Math.max(p.duracion, m.fin);
    notas = m.notas;
    avisos = avisosCamara(p.camara, {...ctx, exentos: m.exentos});
  }
  // `ciudad`: el editor pone su selector de ciudad en esta (y el modo) aunque el cambio venga del chat.
  await orden('cargar', {proyecto: p, estiloNuevo, opciones, ciudad: {id: c.id, modo}});
  return texto({
    ciudad: c.nombre, nombre_en: c.nombre_en, pais: c.pais, centro: c.centro, modo,
    encuadre: {centro: e.centro, zoom: e.zoom, rumbo: e.rumbo, inclinacion: e.inclinacion, ...(tres && e.foco ? {sobre: e.foco} : {})},
    estilo: p.estilo,
    plano_de_ciudad: superpone ? 'encendido (aparece a partir de zoom ~10,5, entero a 11)' : p.estilo === 'calles'
      ? 'el estilo calles ya es el plano OSM completo' : 'en satélite no se superpone',
    ...(tres ? {ciudad_3d: 'encendida: edificios de OSM a partir de z13 (enteros a ~z14); monumentos con modelo en su sitio' +
      (p.opciones.ciudadNoche ? '; de noche' : '')} : {}),
    poblacion: poblacionTexto(c.poblacion),
    hitos: c.hitos.map((h) => ({nombre: h.nombre, en: h.en, modelo: h.modelo, ...(h.altura_m ? {altura_m: h.altura_m} : {}),
      incertidumbre_m: h.inc_m, ...(h.clave3d ? {registro_3d: h.clave3d} : {}),
      ...(h.verificacion ? {verificado: `${h.verificacion.estado}: ${h.verificacion.fuente}`} : {})})),
    rios: c.rios.map((r) => ({nombre: r.nombre, en: r.en})),
    puentes: c.puentes.map((b) => ({nombre: b.nombre, en: b.en, incertidumbre_m: b.inc_m})),
    ...(c.aviso_coordenadas ? {aviso_coordenadas: c.aviso_coordenadas} : {}),
    fuente: p.fuente,
    ...(camara === 'establecer' ? {planos: resumenPlanos(p.camara)} : {}),
    ...(notas.length ? {notas} : {}), ...(avisos.length ? {avisos} : {}),
    recuerda: 'Calles, ríos y edificios salen solos con sus nombres: no los repitas con textos. Los hitos que cuente la ' +
      'historia, con pin en su [lon, lat] (con registro_3d, en 3D ya sale el monumento: no le pongas otro modelo). ' +
      'La población solo con su año y margen. Las coordenadas son de referencia, con su incertidumbre en metros; con las ' +
      'teselas reales el editor ajusta cada hito a su sitio de OSM y revisar_proyecto dice cuáles movió y cuánto.',
  });
});

// Misma regla que deltaZoomFormato (src/formatos.ts); scripts/prueba-formatos.mjs comprueba que dan lo mismo.
const deltaZoomFormato = (a, h, a2, h2) => {
  if (Math.abs(a / h - a2 / h2) < 0.005) return 0;
  const par = (x, y, x2, y2) => Math.abs(x / y - 16 / 9) < 0.01 && Math.abs(x2 / y2 - 9 / 16) < 0.01;
  if (par(a, h, a2, h2)) return -0.8;
  if (par(a2, h2, a, h)) return 0.8;
  return +(0.5 * Math.log2((a2 / h2) / (a / h))).toFixed(2);
};
const ZONAS_SEGURAS_IDS = ['estandar', 'meta-reels', 'universal'];
// Márgenes de cada zona segura (px sobre 1080 de ancho): copia de ZONAS_SEGURAS (src/formatos.ts); prueba-formatos.mjs
// comprueba que coinciden.
const ZONAS_SEGURAS_MARGENES = {estandar: {arriba: 220, abajo: 380, derecha: 140, izquierda: 40},
  'meta-reels': {arriba: 269, abajo: 672, derecha: 65, izquierda: 65}, universal: {arriba: 269, abajo: 672, derecha: 242, izquierda: 122}};
const zonaSeguraDeId = (id) => ZONAS_SEGURAS_MARGENES[id] ?? ZONAS_SEGURAS_MARGENES.estandar;
/** Punto del nombre de un país (paises-etiquetas), para el reencuadre. */
export const puntoPais = (iso) => LUGARES.find((l) => l.tipo === 'pais' && l.iso === iso)?.centro ?? null;
// Regla 12 con la forma de las zonas resaltadas, de una época o países de hoy (servidor/zona-epoca.mjs).
puntoPais.zona = zonaResaltada;

servidor.registerTool('cambiar_formato', {
  title: 'Cambiar formato', description: 'Pasa la pieza a otro formato: 16:9 (horizontal, YouTube), 4K (3840×2160), 9:16 (Reel/TikTok/Shorts, 1080×1920), 9:16-4K (Reel 4K, 2160×3840), 4:5, 1:1 o 4:3. Reencuadra cada plano con su foco: los pins, zonas, textos, rutas y nombres de país resaltados que se veían en el formato de antes quedan dentro de la zona útil del nuevo (en vertical, la zona segura de la app), con centro y zoom recalculados; los planos sin piezas, ∓0,8 de zoom entre 16:9 y 9:16, la mitad del cambio de ancho en los demás pares y nada entre 1080p y 4K (misma proporción); al cambiar de orientación en el atlas, inclinación +4° en vertical (entre 60 y 65°) y −4° al volver. También fija fps (hasta 60; 4K/60 es ≈ 8 veces más lento que 1080p/30: usa estimar_render) y la zona segura vertical (estandar, meta-reels, universal; ninguna cifra es oficial verificada, ver src/formatos.ts). Después revisa con vista_previa: títulos y fichas deben quedar dentro de la zona segura.',
  inputSchema: {formato: z.enum(['16:9', '4K', '9:16', '9:16-4K', '4:5', '1:1', '4:3']), adaptarCamara: z.boolean().default(true),
    fps: z.number().int().min(12).max(60).optional(), zonaSegura: z.enum(ZONAS_SEGURAS_IDS).optional()},
}, async ({formato, adaptarCamara, fps, zonaSegura}) => {
  const p = await proyectoActual();
  const [ancho, alto] = FORMATOS[formato];
  // Misma regla que cambiarFormato (src/proyecto.ts), la de los botones ▭ Horizontal / ▯ Reel del editor: cada plano se
  // reencuadra con su foco (servidor/reencuadre.mjs, la misma copia para los dos).
  const antesVertical = p.alto > p.ancho;
  const ahoraVertical = alto > ancho;
  const delta = adaptarCamara ? deltaZoomFormato(p.ancho, p.alto, ancho, alto) : 0;
  // En vertical el encuadre estrecho pide más inclinación (60–65°): el horizonte del mapa arriba da profundidad.
  const inclinacion = adaptarCamara && antesVertical !== ahoraVertical && p.estilo === 'atlas' ? (ahoraVertical ? 4 : -4) : 0;
  let planosConFoco = 0;
  let notasReel = [];
  const reel = esFormatoReel(ancho, alto);
  if ((delta || inclinacion || (reel && adaptarCamara)) && (p.camara ?? []).length) {
    // Reel: inclinación entre 50 y 55° (§7.9 de docs/REELS-ESPECIFICACION.md); los demás verticales, 60–65°.
    const r = reencuadrar(p, ancho, alto, {zona: zonaSeguraDeId(zonaSegura ?? p.zonaSegura), deltaSinFoco: delta, lugarPais: puntoPais,
      inclinacion: (k) => reel && p.estilo === 'atlas' ? Math.min(REEL.inclinacionMax, Math.max(REEL.inclinacionMinAtlas, k.inclinacion))
        : !inclinacion ? k.inclinacion : ahoraVertical ? Math.min(65, Math.max(60, k.inclinacion + 4)) : Math.min(60, Math.max(52, k.inclinacion - 4))});
    if (reel) {
      // Reglas de cámara del reel (servidor/planos-cine.mjs): planos de 2,5–4 s, un movimiento por plano con ease-in-out,
      // velocidades máximas y el sujeto de cada plano centrado en x 540, y 760.
      const a = adaptarCamaraReel(p, r.camara, {ancho, alto, lugarPais: puntoPais, duracion: p.duracion});
      const vistos = new Set();
      p.camara = a.camara.map((k) => {
        const id = k.id && !vistos.has(k.id) ? k.id : randomUUID().slice(0, 8);
        vistos.add(id);
        return {...k, id};
      });
      notasReel = a.notas;
    } else {
      const porId = new Map(r.camara.map((k) => [k.id, k]));
      for (const k of p.camara) {
        const n = porId.get(k.id);
        if (n) Object.assign(k, {centro: n.centro, zoom: n.zoom, inclinacion: n.inclinacion});
      }
    }
    planosConFoco = r.planos.filter((x) => x.puntos > 0).length;
  }
  p.ancho = ancho;
  p.alto = alto;
  if (fps) p.fps = fps;
  if (zonaSegura) p.zonaSegura = zonaSegura;
  await cargar(p);
  return texto({formato: `${ancho}x${alto}`, fps: p.fps, zonaSegura: p.zonaSegura ?? 'estandar', zoomAdaptado: delta, planosReencuadrados: planosConFoco,
    ...(inclinacion ? {inclinacionAdaptada: inclinacion} : {}), ...(notasReel.length ? {notas: notasReel} : {}),
    ...(ancho * alto > 1920 * 1080 || p.fps > 30 ? {aviso: 'Resolución o fps altos: llama a estimar_render antes de exportar (4K/60 tarda ≈ 8× 1080p/30 y usa mucha memoria).'} : {})});
});


// ── Comprobación de rutas marítimas: ¿cruzan tierra? ────────────────────────────────
// Un barco o un tráfico que pasa por encima de la costa delata un mapa hecho deprisa. Se muestrea la línea cada ~5 km
// contra los países (1:50m) y se avisa del primer punto en tierra, para que Claude lo corrija antes de exportar.
let poligonosTierra = null;
const tierra = () => {
  if (poligonosTierra) return poligonosTierra;
  poligonosTierra = [];
  for (const f of leer('paises-50m.geojson').features) {
    const g = f.geometry;
    if (!g) continue;
    const polis = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const pol of polis) {
      const anillo = pol[0];
      let [x0, y0, x1, y1] = [180, 90, -180, -90];
      for (const [x, y] of anillo) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
      poligonosTierra.push({anillo, caja: [x0, y0, x1, y1], pais: f.properties?.nombre ?? f.properties?.iso, iso: f.properties?.iso});
    }
  }
  return poligonosTierra;
};
const dentro = (x, y, anillo) => {
  let d = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i];
    const [xj, yj] = anillo[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
};
const enTierra = (x, y) => tierra().find((t) => x >= t.caja[0] && x <= t.caja[2] && y >= t.caja[1] && y <= t.caja[3] && dentro(x, y, t.anillo));
const geocodificados = new Map();
/** Lugar por nombre en OpenStreetMap (Nominatim, 1 petición, 6 s): [lon, lat] o null. Solo lo que el índice local no tiene. */
const geocodificar = async (q) => {
  if (geocodificados.has(q)) return geocodificados.get(q);
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
      {headers: {'User-Agent': `ElectricEye/1.0 (editor local de mapas; ${process.env.EE_CONTACTO || 'https://github.com/creavity-eye/Electric_Eye'})`}, signal: AbortSignal.timeout(6000)});
    const j = r.ok ? await r.json() : [];
    const c = j[0] ? [Math.round(Number(j[0].lon) * 1e5) / 1e5, Math.round(Number(j[0].lat) * 1e5) / 1e5] : null;
    geocodificados.set(q, c);
    return c;
  } catch {
    return null;
  }
};
let ciudadesPob = null;
/** Ciudades de Natural Earth con población: [[lon, lat, población]…] (rumbo de lanzamiento, servidor/rumbo-lanzamiento.mjs). */
const ciudadesConPoblacion = () => (ciudadesPob ??= leer('ciudades.geojson').features
  .filter((f) => f.geometry?.type === 'Point' && Number(f.properties?.pob) > 0)
  .map((f) => [...f.geometry.coordinates, Number(f.properties.pob)]));

// Capitales de Natural Earth por ISO-3 (para colocar la ficha de un líder). Las ciudades traen el país por su nombre
// en inglés; si no casa, se busca en qué país cae el punto. Con varias capitales (Sudáfrica, Bolivia), la más poblada:
// para otra, pasa "lugar".
let capitales = null;
const capitalDe = (iso) => {
  if (!capitales) {
    capitales = new Map();
    const porNombre = new Map();
    for (const f of leer('paises-etiquetas.geojson').features) {
      for (const n of [f.properties.nombre, f.properties.nombre_en]) if (n) porNombre.set(limpiar(n), f.properties.iso);
    }
    for (const f of leer('ciudades.geojson').features) {
      const c = f.properties;
      if (!c.capital) continue;
      const [x, y] = f.geometry.coordinates;
      const clave = porNombre.get(limpiar(c.pais)) ?? enTierra(x, y)?.iso;
      if (!clave) continue;
      const antes = capitales.get(clave);
      if (!antes || (c.pob ?? 0) > antes.pob) capitales.set(clave, {nombre: c.nombre, centro: [x, y], pob: c.pob ?? 0});
    }
  }
  return capitales.get(iso) ?? null;
};
const BUQUES = /barco|buque|destructor|portaaviones|petrolero|portacontenedores|granelero|submarino|carguero|mercante|🚢|⛴|🛳/i;
/** Primer tramo en tierra de una línea marítima (sin contar el 4 % de cada extremo: los puertos están en la costa). */
const cruceTierra = (puntos, lateralKm = 0) => {
  const muestras = [];
  for (let i = 0; i < puntos.length - 1; i++) {
    const [a, b] = [puntos[i], puntos[i + 1]];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05));
    // Bordes del carril: los barcos del tráfico se reparten a lo ancho y los de fuera no deben pisar la costa.
    const largo = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const lados = lateralKm ? [-1, 0, 1] : [0];
    for (const lado of lados) {
      const kmLat = 111;
      const kmLon = 111 * Math.cos(((a[1] + b[1]) / 2) * Math.PI / 180);
      const dx = ((b[1] - a[1]) / largo) * lado * lateralKm / kmLon;
      const dy = (-(b[0] - a[0]) / largo) * lado * lateralKm / kmLat;
      for (let k = 0; k < n; k++) muestras.push([a[0] + ((b[0] - a[0]) * k) / n + dx, a[1] + ((b[1] - a[1]) * k) / n + dy]);
    }
  }
  const m = Math.floor(muestras.length * 0.04);
  for (const [x, y] of muestras.slice(m, muestras.length - m)) {
    const t = enTierra(x, y);
    if (t) return {en: [+x.toFixed(2), +y.toFixed(2)], pais: t.pais};
  }
  return null;
};
const avisosMar = (elementos) => elementos.flatMap((e) => {
  const maritimo = e.tipo === 'trafico' || (e.tipo === 'ruta' && e.movil && (BUQUES.test(e.movil) || resolverModelo(e.movil)?.pieza?.naval));
  if (!maritimo) return [];
  const c = cruceTierra(e.puntos, e.tipo === 'trafico' ? (e.anchoKm ?? 25) * 0.5 : 0);
  return c ? [`"${e.nombre}" (${e.id}) cruza tierra en [${c.en.join(', ')}] (${c.pais}). Añade puntos intermedios por el mar ` +
    'para rodear la costa (mira la carta con vista_previa) y vuelve a comprobarlo.'] : [];
});

// ── Planos de cámara ──────────────────────────────────────────────────────────────
// La lógica (velocidades, cortes y avisos medidos en CaspianReport) está en direccion.mjs; aquí solo el contexto del
// proyecto: estilo, orientación y ancho del encuadre de referencia (540 px de alto).
const contextoCamara = (p) => ({resolverLugar, atlas: p.estilo === 'atlas', vertical: p.alto > p.ancho,
  anchoRef: (540 * p.ancho) / p.alto, ancho: p.ancho, alto: p.alto});
const inclinacionPorDefecto = (p) => (p.alto > p.ancho ? CAMARA.inclinacionVertical : CAMARA.inclinacion);
/** Planos de la cámara en una línea por plano: lo que el director necesita para revisar el montaje. */
const resumenPlanos = (camara) => planosDe(camara).map((pl) => {
  const [a, b] = [pl[0], pl[pl.length - 1]];
  return {desde: a.t, hasta: b.t, tomas: pl.length, zoom: a.zoom === b.zoom ? a.zoom : [a.zoom, b.zoom],
    rumbo: a.rumbo === b.rumbo ? a.rumbo : [a.rumbo, b.rumbo], inclinacion: a.inclinacion === b.inclinacion ? a.inclinacion : [a.inclinacion, b.inclinacion]};
});

servidor.registerTool('poner_camara', {
  title: 'Poner cámara', description: 'Sustituye los keyframes de cámara (mejor planos_de_camara). Cada toma: t (s), lugar (nombre) o ' +
    'centro [lon, lat], zoom, rumbo (°, ±60 en el atlas), inclinacion (58° por defecto, 55° en un reel 9:16; 50–68°), curva ' +
    '(suave|lineal|crucero|entrada|salida), vuelo (bool) y corte (bool: la toma empieza un plano nuevo y la cámara salta a ' +
    'ella sin moverse desde la anterior, como un corte de montaje). seguir ("starship" o "propulsor"; con elemento, el id ' +
    'del lanzamiento): cámara de seguimiento; si la primera toma de un plano lo lleva, todo el plano mira al vehículo a su ' +
    'altitud (sin centro ni lugar; zoom 11,5–12,5). foco (0–1, fracción del alto donde cae la franja nítida) y apertura (1–4): ' +
    'profundidad de campo de la toma (cambio de foco). En un reel 9:16 el centro de la toma se pinta en y = 760 de 1920.',
  inputSchema: {tomas: z.array(z.object({
    t: z.number(), lugar: z.string().optional(), centro: z.array(z.number()).length(2).optional(), zoom: z.number().optional(),
    rumbo: z.number().default(0), inclinacion: z.number().min(0).max(80).optional(),
    curva: z.enum(['suave', 'lineal', 'crucero', 'entrada', 'salida']).default('suave'), vuelo: z.boolean().default(false),
    corte: z.boolean().default(false), seguir: z.enum(['starship', 'propulsor']).optional(), elemento: z.string().optional(),
    foco: z.number().min(0).max(1).optional(), apertura: z.number().min(1).max(4).optional(),
    // Metadatos que pone el reencuadre del reel (cambiar_formato): se conservan al reescribir las tomas.
    plano: z.string().optional(), ritmo: z.boolean().optional(),
  })).min(1)},
}, async ({tomas}) => {
  const p = await proyectoActual();
  p.camara = tomas.map((k) => {
    // Cámara de seguimiento: el centro sale del vehículo (src/camara.ts); se guarda uno de relleno.
    const l = k.centro ? null : k.seguir && !k.lugar ? {centro: [0, 0], zoom: 11.8} : resolverLugar(k.lugar ?? '');
    return {id: randomUUID().slice(0, 8), t: k.t, centro: k.centro ?? l.centro, zoom: k.zoom ?? l.zoom, rumbo: k.rumbo,
      inclinacion: k.inclinacion ?? inclinacionPorDefecto(p), curva: k.curva, vuelo: k.vuelo, ...(k.corte ? {corte: true} : {}),
      ...(k.seguir ? {seguir: k.seguir} : {}), ...(k.elemento ? {elemento: k.elemento} : {}),
      ...(k.foco != null ? {foco: k.foco} : {}), ...(k.apertura != null ? {apertura: k.apertura} : {}),
      ...(k.plano ? {plano: k.plano} : {}), ...(k.ritmo ? {ritmo: true} : {})};
  });
  p.duracion = Math.max(p.duracion, ...p.camara.map((k) => k.t));
  await cargar(p);
  const ctx = contextoCamara(p);
  const avisos = [...avisosCamara(p.camara, ctx), ...avisosReel(p, {lugarPais: puntoPais})];
  return texto({keyframes: p.camara.length, duracion: p.duracion, planos: resumenPlanos(p.camara), ...(avisos.length ? {avisos} : {})});
});

servidor.registerTool('planos_de_camara', {
  title: 'Planos de cámara', description: 'Monta la cámara con planos de documental, como CaspianReport: cada plano a velocidad ' +
    'constante (giro ~0,75°/s, zoom 0,03–0,06 niveles/s, deriva ~0,04 anchos de pantalla/s), inclinación fija (58°; 55° en un reel ' +
    '9:16) y un CORTE al empezar cada plano (la cámara salta al encuadre nuevo), salvo encadenar: true. Planos de ~5 s. Si ' +
    'tras un corte no das rumbo o zoom, cambian solos (±25°, ±0,8) para que el corte se lea. Tipos: establecer (plano que ' +
    'respira: acerca y gira despacio), acercar / alejar (espiral lenta hacia hasta_lugar; un cambio grande de zoom se ' +
    'convierte en corte al detalle), orbita (giro de 0,5–1,5°/s, velocidad con signo), deriva (desplazamiento lateral; ' +
    'direccion en grados del mapa), seguir_ruta (acompaña la punta de una ruta: misma desde y duración que su trazo), ' +
    'seguir_vehiculo (cámara de seguimiento de un lanzamiento: objetivo "starship" o "propulsor", a su altitud; zoom ' +
    '11,5–12,5, giro °/s; sin lugar: el centro lo pone el vehículo; para la separación y el reingreso), ' +
    'orbita_choque (cámara de juego del choque, para el estilo videojuego; en inglés «clash orbit»: órbita baja a 68° (el máximo del render) de ' +
    'grados, 60 por defecto, alrededor de las formaciones que chocan; con sujeto, puntos o lugares el centro y el zoom salen de ' +
    'su extensión y del formato, de modo que en 9:16 los dos bandos quedan dentro en todo el giro; o lugar/centro y zoom). ' +
    'Campos: tipo, desde (s), duracion (s, 5 por defecto), lugar o centro, zoom, rumbo (±60°), inclinacion, encadenar; ' +
    'según el tipo hasta_lugar/hasta_centro, zoom_final, rumbo_final, velocidad (orbita °/s; deriva anchos/s), giro ' +
    '(establecer °/s), direccion (deriva), puntos/lugares y girar (seguir_ruta), vuelo (salto largo sin corte). ' +
    'modo: reemplazar (por defecto) o anadir (sustituye solo el tramo de tiempo de los planos). ' +
    'PLANOS DE CINE CON NOMBRE (servidor/planos-cine.mjs), un solo movimiento con ease-in-out cada uno: ' +
    TIPOS_CINE.map((x) => `${x} (${PLANOS_CINE[x].que.replace(/\.$/, '')})`).join('; ') + '. Campos extra: sujeto (lista de ' +
    'lugares o [lon, lat]: centra y encuadra el plano para que ocupen ~70 % del ancho útil; ocupa 0,55–0,85), zoom_final o factor ' +
    '(zoom_in/zoom_out, ×1,5 por segundo como mucho), velocidad (orbita °/s; plano_medio px/s de 1080, ≤ 180), direccion ' +
    '(plano_medio), movimiento "giro" (cenital), foco_inicio / foco_final ("fondo", "sujeto", "primer_plano" o 0–1) y ' +
    'apertura (1–4, rack_focus). En un REEL 9:16 la cámara cumple sola las reglas de docs/REELS-ESPECIFICACION.md §7: el ' +
    'centro de cada plano (su sujeto) se pinta en y = 760 de 1920, planos de 2,5–4 s (los largos se parten con un corte), un ' +
    'movimiento por plano, zoom ≤ 1,5×/s, paneo ≤ 270 px/s, inclinación ≤ 55°; las notas dicen qué se ajustó.',
  inputSchema: {planos: z.array(z.object({tipo: z.enum(['establecer', 'acercar', 'alejar', 'orbita', 'deriva', 'seguir_ruta', 'seguir_vehiculo', 'orbita_choque',
    ...TIPOS_CINE.filter((x) => x !== 'orbita')])}).passthrough()).min(1),
    modo: z.enum(['reemplazar', 'anadir']).default('reemplazar')},
}, async ({planos, modo}) => {
  const p = await proyectoActual();
  const ctx = contextoCamara(p);
  const inicio = planos[0].desde ?? 0;
  const existentes = [...p.camara].sort((a, b) => a.t - b.t);
  // En modo anadir, el plano nuevo corta desde la toma anterior que ya había (o se encadena con ella).
  const previo = modo === 'anadir' ? existentes.filter((k) => k.t < inicio - 0.05).at(-1) ?? null : null;
  const m = montarPlanos(planos, ctx, {previo, inicio});
  const nuevos = tomasDeEstilo(p, m.kfs).map((k) => ({id: randomUUID().slice(0, 8), ...k})); // videojuego: 52°
  const ini = Math.min(...nuevos.map((k) => k.t));
  const fin = m.fin;
  if (modo === 'anadir') {
    const despues = existentes.filter((k) => k.t > fin + 0.05);
    // Lo que venía después es otro plano: empieza con corte.
    if (despues.length) despues[0].corte = true;
    p.camara = [...existentes.filter((k) => k.t < ini - 0.05), ...nuevos, ...despues];
  } else {
    p.camara = nuevos;
  }
  p.camara.sort((a, b) => a.t - b.t);
  p.duracion = Math.max(p.duracion, fin);
  const notas = [...m.notas];
  if (esFormatoReel(p.ancho, p.alto)) {
    // Reel: reglas de cámara de la especificación (§7), las mismas que cambiar_formato y la galería.
    const a = adaptarCamaraReel(p, p.camara, {ancho: p.ancho, alto: p.alto, lugarPais: puntoPais, duracion: p.duracion});
    const vistos = new Set();
    p.camara = a.camara.map((k) => {
      const id = k.id && !vistos.has(k.id) ? k.id : randomUUID().slice(0, 8);
      vistos.add(id);
      return {...k, id};
    });
    notas.push(...a.notas);
  }
  await cargar(p);
  const avisos = [...avisosCamara(p.camara, {...ctx, exentos: m.exentos}), ...avisosReel(p, {lugarPais: puntoPais})];
  return texto({keyframes: p.camara.length, planos: resumenPlanos(p.camara), cortes: p.camara.filter((k) => k.corte).length,
    hasta: fin, duracion: p.duracion, ...(notas.length ? {notas} : {}), ...(avisos.length ? {avisos} : {})});
});

/** Completa y añade elementos al proyecto: fichas de hilera desplegadas, créditos de retratos a la línea de fuente. */
const anadir = async (p, elementos) => {
  const ctx = {p, avisos: [], creditos: [], notas: []};
  const nuevos = [];
  // De uno en uno: los retratos se piden en serie y los créditos quedan en el orden en que se pidieron.
  for (const e of elementos) nuevos.push(...[await completar(e, ctx)].flat());
  p.elementos.push(...nuevos);
  // Reel: los países se suelen añadir después de la cámara (planos_de_camara ya encuadró sin ellos). Con zonas nuevas se
  // vuelve a aplicar la regla 12 (zona centrada por su centroide de área), como cambiar_formato: antes la hoja 9:16 de
  // energía y ranking fallaba en revisar_proyecto y el chat tenía que mover la cámara a mano (pulido 9:16).
  if (esFormatoReel(p.ancho, p.alto) && p.camara?.length && nuevos.some((e) => e.tipo === 'pais')) {
    const camara = structuredClone(p.camara);
    const n = acercarRegiones({...p, camara}, puntoPais);
    if (n) {
      p.camara = camara;
      ctx.notas.push(`Regla 12: ${n} plano${n === 1 ? '' : 's'} reencuadrado${n === 1 ? '' : 's'} para centrar la zona resaltada.`);
    }
  }
  anadirCreditos(p, ctx.creditos);
  await cargar(p);
  return {nuevos, avisos: [...new Set([...ctx.avisos, ...avisosMar(nuevos)])], creditos: ctx.creditos, notas: ctx.notas};
};
const respuestaElementos = ({nuevos, avisos, creditos, notas}, p) => texto({
  elementos: nuevos.map((e) => ({id: e.id, tipo: e.tipo === 'pin' && e.estilo === 'ficha' ? 'ficha' : e.tipo, nombre: e.nombre,
    ...(e.en ? {en: e.en} : {}), ...(e.lider ? {lider: e.lider.nombre, rotulo: e.lider.rotulo} : {})})),
  ...(creditos.length ? {fuente: p.fuente} : {}), ...(notas.length ? {notas} : {}), ...(avisos.length ? {avisos} : {}),
});

servidor.registerTool('anadir_elementos', {
  title: 'Añadir elementos', description: 'Añade países, frentes (territorio, con trama para control disputado), fichas 3D ' +
    '(hexagono|unidad; con bandera ISO-3), hileras de fichas a lo largo de un frente (hilera: 8–30 fichas solapadas), fichas ' +
    'de líder (lider: pais + cargo, o nombre) y de emblema (emblema: icono + rotulo), pines, rutas (con movil 3D), textos, ' +
    'zonas (area|objetivo = diana|radar, trama para guerrilla o presencia; un territorio reclamado NO es un círculo: capa ' +
    '«disputados» o territorio del país entero con trama), títulos, columnas 3D, foco (no en el atlas), ' +
    'trafico (muchos barcos 3D por un corredor), situacion (globo pequeño en una esquina), apagon (estilo luces), cifra ' +
    '(solo con cifras del usuario), recortes de archivo (foto en marco: ruta o url), gráficos de barras y capas temáticas ' +
    '(capa: id del catálogo, como en anadir_capa), ataques 3D (ataque: misil balístico o de crucero con estela, interceptado, ' +
    'impacto, salva contra la Cúpula de Hierro) y misiones de Starship (lanzamiento: despegue, Max-Q, separación, regreso del ' +
    'propulsor, órbita, reingreso y amerizaje en el Índico, con fases y tiempos configurables). Colores: hex o ' +
    'bando (adversario, aliado, bloque, neutro, neutral). Devuelve los id.',
  inputSchema: {elementos: z.array(elemento).min(1)},
}, async ({elementos}) => {
  const p = await proyectoActual();
  return respuestaElementos(await anadir(p, elementos), p);
});

// Plantillas de pedido (public/plantillas-chat.json): las mismas recetas que el chat recibe en sus instrucciones, para
// cualquier cliente del conector (Claude Desktop, Claude Code): campos que se rellenan, planos con nombre y la versión
// de cada formato (16:9 y 9:16).
servidor.registerTool('plantillas_de_pedido', {
  title: 'Plantillas de pedido', description: 'Recetas probadas de Electric Eye para pedidos que se repiten (ataque, despliegue ' +
    'naval, frente, ciudad, Starship, ruta comercial / cuello de botella, antes / después, ranking de países, crisis ' +
    'humanitaria / desplazamiento, recursos y energía…). Sin id: la lista con lo que reconoce cada una. Con id: la receta ' +
    'entera (campos que rellenar, planos de cine con nombre, la versión 16:9 y la 9:16, pasos y un pedido de ejemplo). Si el ' +
    'pedido encaja con una, síguela sin salirte de ella; el resto del flujo (plan, revisión, render) es el de siempre.',
  inputSchema: {id: z.string().optional(), formato: z.enum(['16:9', '9:16']).optional().describe('solo la versión de ese formato')},
}, async ({id, formato}) => {
  let lista = [];
  try {
    lista = JSON.parse(readFileSync(join(RAIZ, 'public', 'plantillas-chat.json'), 'utf8'));
  } catch {
    return texto('No hay plantillas (public/plantillas-chat.json).');
  }
  if (!id) return texto(lista.map((t) => ({id: t.id, titulo: t.titulo, reconoce: t.reconoce})));
  const t = lista.find((x) => x.id === id || limpiar(x.titulo) === limpiar(id));
  if (!t) return texto(`No hay plantilla «${id}». Hay: ${lista.map((x) => x.id).join(', ')}.`);
  const formatos = t.formatos && formato ? {[formato]: t.formatos[formato]} : t.formatos;
  return texto({...t, ...(formatos ? {formatos} : {})});
});

servidor.registerTool('plantilla_reel', {
  title: 'Plantilla de reel de 90 s', description: 'Guion de planos de un reel narrativo de 90 s (docs/REELS-CINE.md §4): ' +
    'gancho 0–3 s, contexto 3–18, desarrollo 18–58, giro 58–72, consecuencia 72–82 y cierre 82–90, con 27 planos de cine ' +
    '(zoom_in, plano_general, plano_medio, cenital, detalle, una orbita, zoom_out, rack_focus) de 3–4 s y los textos con la ' +
    'duración que tardan en leerse, ya revisados (lectura, textos que cruzan de plano, 3 palabras de pantalla por segundo, ' +
    'nada nuevo en los últimos 0,8 s, máx. 4 textos de mapa). pasos: {gancho, contexto, desarrollo, giro, consecuencia, ' +
    'cierre}, cada uno un paso o una lista; paso: {lugar | sujeto (lista de lugares) | centro, plano? (tipo de cine), ' +
    'titulo? (≤ 8 palabras), subtitulo?, rotulos? [{texto, lugar}] (≤ 3), cartela? {texto, fuente} (cifra del usuario con ' +
    'su fuente), aviso? {texto, fuente}, fecha?, cierre? (≤ 8 palabras), cta? (≤ 6 palabras), locucion? (lo que dice la voz), ' +
    'trata? (nombres de lo que enseña sin rótulo; con locucion forman la narración que da vida a cada país o ruta) y campos del plano (zoom, ' +
    'rumbo, factor, direccion, foco_inicio, foco_final)}. Los planos de un bloque se reparten entre sus pasos. aplicar: true ' +
    'monta la cámara con planos_de_camara y añade los textos; si no, devuelve el guion para revisarlo. duracion: 30–120 s ' +
    '(90 por defecto; gancho y cierre fijos).',
  inputSchema: {pasos: z.record(z.string(), z.any()), duracion: z.number().min(30).max(120).default(90), aplicar: z.boolean().default(false),
    acabado: z.enum(['atlas', 'hiperreal']).optional().describe('"hiperreal" (hyperreal): el reel sale en el estilo Hiperreal (textura real, agua viva y luz de cine).')},
}, async ({pasos, duracion, aplicar, acabado}) => {
  const r = plantillaReel({pasos, duracion, acabado});
  if (!aplicar) {
    return texto({guion: r.guion, planos: r.planos, elementos: r.elementos, ...(r.avisos.length ? {avisos: r.avisos} : {}),
      ...(r.revision.length ? {revision: r.revision} : {}), siguiente: 'planos_de_camara({planos}) y anadir_elementos({elementos}), ' +
        'o repite con aplicar: true.'});
  }
  const p = await proyectoActual();
  if (r.opciones) Object.assign(p, {estilo: r.estilo, opciones: {...p.opciones, ...r.opciones}});
  const m = montarPlanos(r.planos.map(({n: _n, bloque: _b, ...x}) => x), contextoCamara(p), {inicio: 0});
  p.camara = tomasDeEstilo(p, m.kfs).map((k) => ({id: randomUUID().slice(0, 8), ...k})).sort((a, b) => a.t - b.t);
  p.duracion = r.duracion;
  // La fecha de la esquina no pasa por completar: se añade tal cual (como la de epoca).
  p.elementos = p.elementos.filter((e) => e.tipo !== 'fecha' || !r.elementos.some((x) => x.tipo === 'fecha'));
  p.elementos.push(...r.elementos.filter((e) => e.tipo === 'fecha').map((e) => ({id: randomUUID().slice(0, 8), nombre: 'Fecha',
    fundido: 0.4, oculto: false, ...e})));
  const hecho = await anadir(p, r.elementos.filter((e) => e.tipo !== 'fecha'));
  // Vida por guion: la narración de los pasos va al proyecto y lo que ya había (países, rutas, capas puestas antes) vive solo
  // en los pasos que lo nombran; los textos, con su tiempo de lectura real con los cortes de esta cámara.
  p.narracion = r.narracion;
  const vidas = corregirVidas(p);
  await cargar(p);
  return texto({guion: r.guion, keyframes: p.camara.length, textos: hecho.nuevos.length, ...(m.notas.length ? {notas: m.notas} : {}),
    ...(vidas.length ? {vidas_ajustadas: vidas} : {}),
    ...([...r.avisos, ...hecho.avisos].length ? {avisos: [...r.avisos, ...hecho.avisos]} : {}),
    ...(r.revision.length ? {revision: r.revision} : {})});
});

servidor.registerTool('buscar_modelos_3d', {
  title: 'Buscar modelos 3D', description: `Catálogo de piezas 3D que el mapa sabe construir (${resumenCatalogo()}). ` +
    'Busca por texto libre (nombre, sinónimo en español o inglés, tipo o país: «F-35», «Kheibar», «misil iraní», ' +
    '«portaaviones chino», «Cúpula de Hierro», «Burj Khalifa»), por país (ISO-3 o nombre: lo que usa o fabrica), por tipo ' +
    '(avion, helicoptero, dron, blindado, buque, submarino, misil, defensa, lanzador, monumento, energia, transporte, ciudad) ' +
    'y por familia (militar, civil, monumento). Devuelve la clave (para anadir_elementos: tipo modelo, ficha unidad.icono, ' +
    'ruta.movil, trafico.modelo, ataque.modelo), el nombre, origen y usuarios, medidas reales (m), tamaño en el mapa (tam), ' +
    'si vuela o es naval, si lleva la pintura del país y, en los monumentos, su posición real. Sin argumentos, el resumen por ' +
    'familia y tipo.',
  inputSchema: {texto: z.string().optional(), pais: z.string().optional(), tipo: z.string().optional(),
    familia: z.enum(['militar', 'civil', 'monumento']).optional(), max: z.number().optional()},
}, async ({texto: q, pais, tipo, familia, max}) => {
  if (!q && !pais && !tipo && !familia) {
    const grupos = {};
    for (const p of PIEZAS) (grupos[`${p.familia} · ${p.grupo}`] ??= []).push(p.clave);
    return texto({resumen: resumenCatalogo(), grupos});
  }
  const lista = buscarModelos({texto: q, pais, tipo, familia});
  const tope = Math.max(1, Math.min(80, max ?? 25));
  return texto({total: lista.length, piezas: lista.slice(0, tope).map(fichaCorta),
    ...(lista.length > tope ? {nota: `Hay ${lista.length - tope} más: afina la búsqueda o sube "max".`} : {}),
    ...(!lista.length ? {aviso: 'Nada con esos criterios. Prueba con menos palabras, en inglés, o solo por país o tipo.'} : {})});
});

servidor.registerTool('arsenal_de_pais', {
  title: 'Arsenal de un país', description: 'Equipo principal ACTUAL de un país por categoría (caza, carro, buque, misil, defensa; y si los tiene helicoptero, submarino, dron, bombardero) ' +
    'con la pieza 3D del catálogo para colocar (elemento: {tipo:"modelo", modelo, pais}; añade en/lugar y rumbo y pásalo a ' +
    'anadir_elementos). «aprox» = pieza parecida porque el modelo real falta; «verificado: false» = sin fuente primaria. ' +
    `Países: ${paisesConArsenal().join(', ')}.`,
  inputSchema: {pais: z.string(), categorias: z.array(z.enum(['caza', 'carro', 'buque', 'misil', 'defensa', 'helicoptero', 'submarino', 'dron', 'bombardero'])).optional()},
}, async ({pais, categorias}) => {
  const r = arsenalDePais(pais, categorias);
  return texto(r ?? {aviso: `Sin arsenal indexado para «${pais}». Hay: ${paisesConArsenal().join(', ')}. Usa buscar_modelos_3d({pais}).`});
});

servidor.registerTool('listar_capas', {
  title: 'Listar capas temáticas', description: 'Catálogo de capas temáticas con datos reales (ríos, población, comercio marítimo, ' +
    'bosques, clima, infraestructura…), por grupos: id, nombre, tipo (lineas|areas|puntos|flujos|calor), campos (valor, nombre, ' +
    'categoria), fuente, licencia y notas. Úsalo antes de anadir_capa. Con "buscar" (español o inglés: un territorio, ' +
    '«Belice», «Cachemira», o un país que lo reclame o administre, «Guatemala») busca DENTRO de las capas con categorías ' +
    'del grupo conflicto («disputados») y devuelve la categoría exacta para el filtro, la nota (quién administra y quién reclama), ' +
    'el área en km² medida sobre el polígono (cifra verificable) y su caja. Búscalo SIEMPRE antes de decir que un ' +
    'territorio en disputa no está.',
  inputSchema: {grupo: z.enum(['agua', 'poblacion', 'economia', 'naturaleza', 'clima', 'conflicto', 'infraestructura', 'defensa']).optional(),
    buscar: z.string().optional().describe('territorio o país (español o inglés) que buscar dentro de las capas')},
}, async ({grupo, buscar: consulta}) => {
  const cat = catalogoCapas().filter((c) => !grupo || c.grupo === grupo);
  if (!cat.length) return texto('No hay capas en el catálogo (public/data/tematicas/catalogo.json).');
  if (consulta) {
    // Solo capas de conflicto (su categoría es el territorio: sirve de filtro) y que no pesen demasiado.
    const conCat = cat.filter((c) => c.grupo === 'conflicto' && c.campos?.categoria && c.campos?.nombre && c.archivo && (() => {
      try {
        return statSync(join(RAIZ, 'public', c.archivo)).size < 8e6;
      } catch {
        return false;
      }
    })());
    const hallado = conCat.map((c) => ({capa: c.id, nombre: c.nombre, coincidencias: buscarEnCapa(c, consulta).slice(0, 10)}))
      .filter((x) => x.coincidencias.length);
    if (!hallado.length) return texto(`Nada que encaje con «${consulta}» en las capas con categorías (${conCat.map((c) => c.id).join(', ')}). ` +
      'Prueba el nombre en inglés o el país que lo reclama; si tampoco, dilo en una línea y sigue sin ese dato.');
    return texto({buscar: consulta, hallado, como_usarlo: 'anadir_capa({capa, filtro: {categorias: [categoria]}, estilo: {trama: true}}). ' +
      'El área es una cifra propia verificable: en pantalla con «≈» y «medido sobre el mapa (Natural Earth)».'});
  }
  return texto(cat.map((c) => ({id: c.id, nombre: c.nombre, grupo: c.grupo, tipo: c.tipo, campos: c.campos, fuente: c.fuente,
    licencia: c.licencia, ...(c.notas ? {notas: c.notas} : {}), credito: creditoCapa(c), ...(avisoLicencia(c) ? {aviso: avisoLicencia(c)} : {})})));
});


/** Caja [oeste, sur, este, norte] que recorre la cámara de la pieza (con el margen de lo que se ve a cada zoom). */
const cajaDeCamara = (p) => {
  const k = p.camara ?? [];
  if (!k.length) return null;
  let [o, s, e, n] = [180, 90, -180, -90];
  for (const c of k) {
    const m = 360 / 2 ** (c.zoom ?? 4) * 1.2;
    [o, s, e, n] = [Math.min(o, c.centro[0] - m), Math.min(s, c.centro[1] - m * 0.7), Math.max(e, c.centro[0] + m), Math.max(n, c.centro[1] + m * 0.7)];
  }
  return [o, s, e, n];
};
/** Cuántos elementos de una capa del catálogo tocan la caja (null si no se puede saber). */
const datosEnZona = (capa, caja) => {
  try {
    if (!caja) return null;
    const cat = JSON.parse(readFileSync(join(RAIZ, 'public', 'data', 'tematicas', 'catalogo.json'), 'utf8')).find((c) => c.id === capa);
    if (!cat?.archivo) return null;
    const d = JSON.parse(readFileSync(join(RAIZ, 'public', cat.archivo), 'utf8'));
    const [o, s, e, n] = caja;
    const dentro = (c) => typeof c[0] === 'number' ? c[0] >= o && c[0] <= e && c[1] >= s && c[1] <= n : c.some(dentro);
    return d.features.filter((f) => f.geometry && dentro(f.geometry.coordinates)).length;
  } catch {
    return null;
  }
};

// ── Capas animadas (src/anim-capas.ts; copia JS de los presets, la prueba exige que coincidan) ─────────────────────────
export const PRESETS_ANIM_CAPA = {
  trazo: {duracion: 3, curva: 'suave', orden: 'trazado', escalonado: 0, brillo: false},
  crecimiento: {duracion: 8, curva: 'lineal', orden: 'anio', escalonado: 0.9, brillo: true},
  encendido: {duracion: 4, curva: 'salida', orden: 'largo', escalonado: 0.6, brillo: true},
  pulso: {duracion: 3, curva: 'salida', orden: 'barrido', escalonado: 0.8, brillo: true},
};
const ANIM_CAPA = z.object({
  preset: z.enum(['trazo', 'crecimiento', 'encendido', 'pulso']).describe('trazo: cada línea se dibuja de origen a destino; ' +
    'crecimiento: la red crece por año de apertura (ferrocarriles, cables, ARPANET) con encendido; encendido: los ejes largos ' +
    'primero, con halo que se asienta; pulso: puntos (estaciones, amarres, nodos) que aparecen con salto y onda'),
  inicio: z.number().min(0).optional().describe('segundos tras «desde» en que empieza (por defecto 0)'),
  duracion: z.number().positive().optional(), curva: z.enum(['lineal', 'suave', 'entrada', 'salida']).optional(),
  orden: z.enum(['anio', 'largo', 'trazado', 'barrido']).optional().describe('anio (año de apertura), largo, trazado (todo a la vez, cada uno de su origen a su destino), barrido (según «direccion»)'),
  escalonado: z.number().min(0).max(1).optional().describe('0 = todas a la vez; 1 = una tras otra'),
  brillo: z.boolean().optional().describe('halo y tinta clara mientras se dibuja'), colorBrillo: z.string().optional(),
  anioDesde: z.number().int().optional(), anioHasta: z.number().int().optional(),
});
/** Animación completa (preset + lo que se pida); sin año en la capa, el orden por año pasa a largo. */
const animacionCapa = (a, c) => {
  const base = PRESETS_ANIM_CAPA[a.preset] ?? PRESETS_ANIM_CAPA.trazo;
  const r = {preset: a.preset in PRESETS_ANIM_CAPA ? a.preset : 'trazo', inicio: Math.max(0, a.inicio ?? 0), ...base};
  for (const k of ['duracion', 'curva', 'orden', 'escalonado', 'brillo', 'anioDesde', 'anioHasta']) if (a[k] != null) r[k] = a[k];
  if (a.colorBrillo) r.colorBrillo = color(a.colorBrillo, '#FFB547');
  if (r.orden === 'anio' && c && !c.campos?.anio) r.orden = 'largo';
  return r;
};

servidor.registerTool('animar_capa', {
  title: 'Animar capa temática', description: 'Pone (o quita con preset null) la animación de entrada de una capa de líneas, ' +
    'flujos o puntos ya añadida, al estilo de los mapas de Johnny Harris o Caspian Report: el trazo se dibuja de origen a destino, ' +
    'la red crece por año (o por largo, o barriendo el mapa), cada línea se enciende al dibujarse y se asienta en su color, y los ' +
    'puntos entran con salto y onda. Presets: «trazo» (rutas, un cable), «crecimiento» (ferrocarriles 1830–1914, cables por ' +
    'año, ARPANET; anioDesde/anioHasta), «encendido» (ejes largos primero con halo), «pulso» (nodos, estaciones, amarres). ' +
    'Determinista: el mismo segundo sale igual en el editor y en el vídeo, 16:9 y 9:16. Se guarda en el proyecto. ' +
    'id: el de la capa (o su id de catálogo, p. ej. "inet-fibra", y se animan todas las que lo usen).',
  inputSchema: {id: z.string(), animacion: ANIM_CAPA.nullable()},
}, async ({id, animacion}) => {
  const p = await proyectoActual();
  const capas = p.elementos.filter((e) => e.tipo === 'capa' && (e.id === id || e.capa === id));
  if (!capas.length) throw new Error(`No hay ninguna capa con id o capa «${id}». Añádela antes con anadir_capa.`);
  const avisos = [];
  for (const e of capas) {
    const c = catalogoCapas().find((x) => x.id === e.capa);
    const forma = e.como ?? c?.tipo;
    if (animacion && !['lineas', 'flujos', 'puntos'].includes(forma)) {
      avisos.push(`«${e.nombre}» es de ${forma}: la animación solo vale para líneas, flujos y puntos (usa «revela» para el barrido).`);
      continue;
    }
    if (animacion) e.animacion = animacionCapa(animacion, c);
    else delete e.animacion;
  }
  await cargar(p);
  return texto({hecho: capas.map((e) => ({id: e.id, capa: e.capa, animacion: e.animacion ?? null})), ...(avisos.length ? {avisos} : {})});
});

servidor.registerTool('anadir_capa', {
  title: 'Añadir capa temática', description: 'Pone una capa del catálogo (listar_capas) en la pieza, con revelado progresivo ' +
    '(barrido en áreas, burbujas y calor; trazo que crece en líneas y flujos) y animada con el tiempo del vídeo. Su fuente y ' +
    'licencia se añaden a la línea de fuente. Filtra para que cuente la historia: países (ISO o nombre), categorías del catálogo, ' +
    'caja [oeste, sur, este, norte], valor mínimo o las N mayores (maximo). Estilo según tipo: lineas {grosor, fluir}, flujos {grosor, fluir (guiones, ' +
    'por defecto sí), animacion: guiones|particulas, flechas, ritmo}, areas {trama, borde}, puntos {radio, pulso, rotulos: N}, ' +
    'calor {rampa: ambar|arena|azul|verde|granate|termica|lluvia, alcance}; areas también {rampa, leyenda}. Las áreas por clases ' +
    '(temperatura, lluvia, densidad) salen en rampa con leyenda, recortadas al mar. Pulso: no más de 10 puntos. ' +
    'Trama: solo en capas de una clase (manglares); en las de clases se ignora (muaré en perspectiva). Rutas marítimas: ' +
    'ninguna entra en el golfo Pérsico (acaban en el estrecho de Ormuz); para una historia del Golfo añade un elemento ruta propio dentro. Filtro por países: los territorios cuentan aparte; en la Amazonia ' +
    'incluye GUF (Guayana Francesa, de Francia) o quedará un hueco. ' +
    'Territorios en disputa (capa «disputados»): filtro categorias acepta la categoría, el nombre en español o inglés o el ' +
    'país que lo reclama o administra («Belice», «Guatemala» → «Belize», «Sapodilla Cayes»); con estilo {trama: true}. Para ' +
    'un reclamo es esto (o el país entero con trama), nunca una zona circular. ' +
    'Bases militares (capa «bases-militares», Wikidata CC0): zona o filtro.caja, filtro.operadores ["EE. UU."], categorias ' +
    '(aerea|naval|misiles|terrestre|general); icono por tipo y bandera del operador; antes busca con buscar_bases. ' +
    'Cables submarinos, oleoductos, gasoductos y estrechos (infraestructura): usa «zona» (p. ej. "mar rojo") o filtro.caja; los ductos ' +
    'enseñan solo los «principal» salvo que pidas categorias ["red"]; los cables son de OpenStreetMap (ODbL) y su cobertura es parcial. ' +
    'Color: hex o bando; vacío = el sobrio de su tipo.',
  inputSchema: {
    capa: z.string().describe('id del catálogo'), nombre: z.string().optional(), color: z.string().optional(),
    zona: z.string().optional().describe('atajo de filtro.caja con una zona por nombre: «mar rojo», «golfo pérsico», «mediterráneo», «mar de china meridional»… (buscar_infraestructura({tipo, zona: "lista"}) las da todas)'),
    opacidad: z.number().min(0).max(1).optional(), como: z.enum(['lineas', 'areas', 'puntos', 'flujos', 'calor']).optional(),
    filtro: z.object({paises: z.array(z.string()).optional(), categorias: z.array(z.string()).optional(),
      operadores: z.array(z.string()).optional().describe('bases militares: países que las operan («EE. UU.», «Rusia»)'),
      caja: z.array(z.number()).length(4).optional(), minimo: z.number().optional(),
      maximo: z.number().int().optional().describe('solo las N de mayor valor (burbujas: 150 por defecto)'),
      hasta: z.number().int().optional().describe('capas con año (ferrocarriles históricos): solo lo abierto hasta ese año'),
      amarres: z.array(z.string()).optional().describe('cables-tg: países ISO-3 o regiones donde amarra el cable')}).optional(),
    estilo: z.object({grosor: z.number().optional(), fluir: z.boolean().optional(), animacion: z.enum(['guiones', 'particulas']).optional(),
      flechas: z.boolean().optional(), ritmo: z.number().optional(), trama: z.boolean().optional(), borde: z.boolean().optional(),
      radio: z.number().optional(), pulso: z.boolean().optional(), rotulos: z.number().int().optional(),
      rampa: z.enum(['ambar', 'arena', 'azul', 'verde', 'granate', 'termica', 'lluvia']).optional(), leyenda: z.boolean().optional(),
      alcance: z.number().optional(), colorPor: z.enum(['cable', 'anio', 'propietario']).optional().describe('cables-tg: color por cable, año o propietario'),
      resaltar: z.array(z.string()).optional().describe('cables-tg: nombres de cable a resaltar')}).optional(),
    desde: z.number().default(0), hasta: z.number().nullable().optional(), fundido: z.number().optional(),
    revela: z.number().min(0).optional().describe('segundos del revelado (por defecto 2; 0 = de golpe)'),
    animacion: ANIM_CAPA.optional().describe('animación de entrada (líneas, flujos, puntos); ver animar_capa'),
    direccion: z.number().optional().describe('hacia dónde avanza el barrido, grados (0 = norte, 90 = este)'),
  },
}, async ({zona, ...a}) => {
  const p = await proyectoActual();
  // «zona» es un atajo de filtro.caja (la caja explícita manda).
  if (zona && !a.filtro?.caja) a = {...a, filtro: {...(a.filtro ?? {}), caja: zonaInfra(zona).caja}};
  const r = respuestaElementos(await anadir(p, [{...a, tipo: 'capa'}]), p);
  // ¿Hay datos de esta capa donde mira la pieza? Sin esto, Claude buscaba rutas junto a Córcega durante minutos (no hay).
  const n = datosEnZona(a.capa, a.filtro?.caja ?? cajaDeCamara(p));
  if (n === 0) r.content.unshift({type: 'text', text: `AVISO: la capa «${a.capa}» no tiene NINGÚN dato en la zona de la pieza ` +
    '(ni ampliando categorías). No se verá nada: quítala con borrar_elementos y no la busques más. Si la historia lo necesita, ' +
    'dibuja tú una ruta o un texto marcado como esquema («trazado aproximado») o di al usuario que ese dato no está disponible.'});
  return r;
});


// ── Capas de datos (servidor/capas-datos.mjs): una colección entera de un golpe, con su año ──────────────────────────────
/**
 * Pone (o quita) en `p` una colección de «Capas de datos» — todas las capas de su grupo del catálogo, visibles desde el
 * segundo 0 (el año es lo que las revela) — y fija su año (`anioFerro`, `anioInternet`), fijo o avanzando en el vídeo.
 * Igual que el botón «Añadir» de la barra izquierda del editor. Pura (no toca el editor): la prueba la llama sin puente.
 */
export const aplicarColeccion = async (p, {coleccion: id, anio, fin, quitar = false}) => {
  const col = coleccionDatos(id);
  if (!col) throw new Error(`No hay colección «${id}». Hay: ${COLECCIONES.map((c) => c.id).join(', ')}.`);
  const cat = catalogoCapas();
  const ids = col.grupo ? cat.filter((c) => c.grupo === col.grupo).map((c) => c.id) : (col.capas ?? []);
  if (quitar) {
    const fuera = p.elementos.filter((e) => e.tipo === 'capa' && ids.includes(e.capa));
    p.elementos = p.elementos.filter((e) => !(e.tipo === 'capa' && ids.includes(e.capa)));
    for (const e of fuera) {
      if (!e.credito || p.elementos.some((x) => x.tipo === 'capa' && x.credito === e.credito)) continue;
      // Un crédito puede llevar « · » dentro: se quita la secuencia entera de trozos (como restarCredito del editor).
      const trozos = String(p.fuente ?? '').split(' · ').map((x) => x.trim()).filter(Boolean);
      const pz = e.credito.split(' · ').map((x) => x.trim()).filter(Boolean);
      const i = trozos.findIndex((_, j) => pz.length && pz.every((x, k) => trozos[j + k] === x));
      if (i >= 0) trozos.splice(i, pz.length);
      p.fuente = trozos.join(' · ');
    }
    if (col.campo) delete p[col.campo];
    return {coleccion: col.id, quitadas: fuera.map((e) => e.capa)};
  }
  const en = p.opciones?.idioma === 'en';
  const faltan = ids.filter((c) => !p.elementos.some((e) => e.tipo === 'capa' && e.capa === c));
  const ctx = {p, avisos: [], creditos: [], notas: []};
  for (const c of faltan) {
    const e = cat.find((x) => x.id === c);
    const extra = col.id === 'rutas-comerciales' ? {filtro: {categorias: ['principal', 'media']}, estilo: {flechas: true}} : structuredClone(col.extra?.[c] ?? {});
    p.elementos.push(await completar({tipo: 'capa', capa: c, nombre: en ? e.nombre_en ?? e.nombre : e.nombre, desde: 0, revela: 0, fundido: 0, ...extra}, ctx));
  }
  anadirCreditos(p, ctx.creditos);
  let r = {coleccion: col.id, anadidas: faltan, total: ids.length};
  if (col.campo) {
    const dentro = (a) => Math.min(col.max, Math.max(col.min, Math.round(a)));
    const a0 = dentro(anio ?? p[col.campo]?.anio ?? col.anioInicial ?? col.max);
    p[col.campo] = fin != null ? {anio: a0, fin: dentro(fin), t0: 0, t1: p.duracion} : {anio: a0};
    r = {...r, anio: a0, ...(fin != null ? {fin: dentro(fin)} : {})};
    // Los puntos de las ciudades de hoy se confundían con estaciones en un mapa de 1900 (como «Añadir las capas» del editor).
    if (col.id === 'ferrocarriles' && p.opciones) p.opciones.ciudades = false;
    }
    if (col.id === 'cables-submarinos' && p.opciones) {
      p.opciones.ciudades = false;
  }
  return {...r, avisos: ctx.avisos};
};

servidor.registerTool('anadir_capas_de_datos', {
  title: 'Añadir capas de datos (colección con año)', description: 'Pone en la pieza una colección entera de «Capas de datos» de un ' +
    'golpe, como el botón «Añadir» de la barra izquierda del editor: cables-submarinos (TeleGeography, hoy; ver cables_submarinos), ferrocarriles (12 capas, 1800–2000: GB, EE. UU., Canadá, ' +
    'Europa, Japón, Transiberiano…), internet (telégrafo, ARPANET y fibra submarina 1850–2026) o rutas-comerciales (rutas ' +
    'marítimas con flechas). anio = solo lo que estaba en servicio ese año; fin = el año avanza de anio a fin a lo largo del ' +
    'vídeo. También acepta el pedido en palabras («añade los ferrocarriles de 1900», «railways 1870 to 1914»). quitar: true la ' +
    'quita. Para capas sueltas o filtros, anadir_capa.',
  inputSchema: {coleccion: z.enum(COLECCIONES.map((c) => c.id)).optional(), pedido: z.string().optional(),
    anio: z.number().int().optional(), fin: z.number().int().optional(), quitar: z.boolean().optional()},
}, async ({coleccion: id, pedido, anio, fin, quitar}) => {
  const leido = pedido ? pedidoDeCapa(/^(?:anade|añade|add|quita|remove)\b/i.test(pedido) ? pedido : `añade ${pedido}`) : null;
  const args = {coleccion: id ?? leido?.coleccion, anio: anio ?? leido?.anio, fin: fin ?? leido?.fin, quitar: quitar ?? leido?.accion === 'quitar'};
  if (!args.coleccion) throw new Error(`No reconozco la colección en «${pedido ?? ''}». Hay: ${COLECCIONES.map((c) => c.id).join(', ')}.`);
  const p = await proyectoActual();
  const r = await aplicarColeccion(p, args);
  await cargar(p);
  const n = r.quitadas ? r.quitadas.length : r.total;
  return texto({...r, hecho: resumenPedido({accion: r.quitadas ? 'quitar' : 'anadir', coleccion: r.coleccion, anio: r.anio, fin: r.fin}, n,
    p.opciones?.idioma === 'en' ? 'en' : 'es').replace(/\*\*/g, ''), fuente: p.fuente});
});

// ── Cables submarinos (TeleGeography, CC BY-NC-SA 3.0, uso NO comercial aprobado por el usuario el 08-11-2026) ─────────────
servidor.registerTool('cables_submarinos', {
  title: 'Cables submarinos (TeleGeography)', description: 'Pone, ajusta o quita la capa «Cables submarinos» (Submarine Cable Map ' +
    'de TeleGeography: 694 sistemas en servicio o planificados, con año de entrada en servicio 1989–2030, propietarios y 1899 ' +
    'puntos de amarre). anio = solo los cables en servicio ese año; amarres = países ISO-3 o regiones (' +
    Object.keys(REGIONES_CABLES).join(', ') + ') donde amarran; colorPor = cable (el color de TeleGeography), anio (rampa por año, ' +
    'gris lo planificado) o propietario; resaltar = nombres de cable (los demás se apagan); puntos: false quita los amarres. ' +
    'buscar = solo lista cables (nombre, propietario, país) sin tocar la pieza. Datos con licencia NO comercial: la atribución ' +
    '«© TeleGeography — submarinecablemap.com» va sola a la línea de fuente; avisa al usuario de que el vídeo no puede usarse ' +
    'con fines comerciales. Los cables retirados no están (para la historia 1850–2026 usa la colección internet).',
  inputSchema: {
    buscar: z.string().optional().describe('texto a buscar en nombre, propietarios o proveedores («Google», «2Africa», «MAREA»); no cambia la pieza'),
    anio: z.number().int().min(1989).max(2030).nullable().optional().describe('solo los cables en servicio ese año (null = todos)'),
    amarres: z.array(z.string()).optional().describe('países ISO-3 («ESP», «EGY») o regiones («europa», «Africa»…) donde amarra el cable'),
    colorPor: z.enum(['cable', 'anio', 'propietario']).optional(),
    resaltar: z.array(z.string()).optional().describe('nombres o id de cables a resaltar ([] = ninguno)'),
    puntos: z.boolean().optional().describe('false: sin los puntos de amarre'),
    quitar: z.boolean().optional(),
  },
}, async ({buscar, quitar, ...a}) => {
  if (buscar != null) return texto(buscarCables({texto: buscar, amarres: a.amarres, hasta: a.anio ?? undefined}));
  const p = await proyectoActual();
  if (quitar) {
    const r = await aplicarColeccion(p, {coleccion: 'cables-submarinos', quitar: true});
    await cargar(p);
    return texto(r);
  }
  const r0 = await aplicarColeccion(p, {coleccion: 'cables-submarinos'});
  const r = ajustarCables(p, a);
  await cargar(p);
  const en = p.opciones?.idioma === 'en';
  return texto({...r0, ...r, credito: CREDITO_CABLES, licencia: en ? AVISO_NC.en : AVISO_NC.es, fuente: p.fuente});
});

// ── Rutas e infraestructura: zonas del mundo, cables submarinos, oleoductos, gasoductos y estrechos ─────────────────────
/** Zonas marítimas y regiones de uso común, como caja [oeste, sur, este, norte] (para filtro.caja o la palabra «zona»). */
const ZONAS_INFRA = {
  'mar rojo': [32, 11, 45, 30], 'golfo persico': [47, 23, 58, 31], 'estrecho de ormuz': [54, 24, 58.5, 28], 'golfo de oman': [56, 22, 62, 27],
  'golfo de aden': [42, 10, 52, 15], 'mediterraneo': [-6, 30, 36, 46], 'mediterraneo oriental': [20, 30, 36, 38], 'mar negro': [27, 40, 42, 47.5],
  'mar baltico': [9, 53, 30, 66], 'mar del norte': [-4, 51, 9, 62], 'canal de la mancha': [-6, 48, 3, 52], 'atlantico norte': [-60, 35, 0, 62],
  'mar de china meridional': [105, 1, 122, 24], 'estrecho de malaca': [95, -1, 106, 8], 'estrecho de taiwan': [117, 21, 123, 27],
  'mar de japon': [127, 33, 142, 52], 'mar caspio': [46, 36, 55, 48], 'caribe': [-90, 8, -58, 26], 'golfo de mexico': [-98, 18, -80, 31],
  'canal de panama': [-82, 7, -77, 10.5], 'golfo de guinea': [-10, -5, 12, 8], 'oceano indico': [30, -40, 110, 25], 'africa oriental': [30, -27, 52, 14],
  'europa del este': [14, 43, 45, 60], 'siria': [35.5, 32, 42.5, 37.5], 'peninsula coreana': [124, 33, 131.5, 43.5], 'mar de china oriental': [119, 24, 132, 35],
  'europa': [-12, 35, 40, 70], 'oriente medio': [30, 12, 65, 42], 'asia central': [46, 35, 90, 56],
};
const zonaInfra = (q) => {
  const c = limpiar(q).replace(/^(el|la|los|las)\s+/, '').replace(/^(mar|golfo|estrecho|canal)\s+de\s+(el|la)\s+/, '$1 de ');
  const clave = Object.keys(ZONAS_INFRA).find((k) => k === c) ?? Object.keys(ZONAS_INFRA).find((k) => k.includes(c) || (c.length >= 5 && c.includes(k)));
  if (!clave) throw new Error(`Zona desconocida: «${q}». Zonas: ${Object.keys(ZONAS_INFRA).join(', ')}. O pasa filtro.caja [oeste, sur, este, norte].`);
  return {nombre: clave, caja: ZONAS_INFRA[clave]};
};
const TIPOS_INFRA = {cables: 'cables-submarinos', gasoductos: 'gasoductos', oleoductos: 'oleoductos', estrechos: 'estrechos'};
/** ¿Pasa la geometría (puntos o líneas, muestreadas cada ≤ 0,5°) por dentro de la caja [oeste, sur, este, norte]? (La caja de un cable que cruza el Pacífico lo abarca todo.) */
const geometriaToca = (g, [o, s, e, n]) => {
  const dentro = (x, y) => x >= o && x <= e && y >= s && y <= n;
  const linea = (l) => {
    for (let i = 0; i < l.length; i++) {
      if (dentro(l[i][0], l[i][1])) return true;
      const b = l[i + 1];
      if (!b) break;
      const pasos = Math.ceil(Math.max(Math.abs(b[0] - l[i][0]), Math.abs(b[1] - l[i][1])) / 0.5);
      for (let k = 1; k < pasos; k++) if (dentro(l[i][0] + ((b[0] - l[i][0]) * k) / pasos, l[i][1] + ((b[1] - l[i][1]) * k) / pasos)) return true;
    }
    return false;
  };
  if (g?.type === 'Point') return dentro(g.coordinates[0], g.coordinates[1]);
  if (g?.type === 'LineString') return linea(g.coordinates);
  if (g?.type === 'MultiLineString') return g.coordinates.some(linea);
  return false;
};

servidor.registerTool('buscar_infraestructura', {
  title: 'Buscar cables, oleoductos, gasoductos y estrechos',
  description: 'Busca en los datos reales de infraestructura de Electric Eye y devuelve nombres y cifras verificables: cables ' +
    'submarinos (OpenStreetMap: nombre y longitud medida; sin propietarios ni año; cobertura parcial), oleoductos y ' +
    'gasoductos (Global Energy Monitor: nombre, km medidos sobre el trazado, ID de proyecto) y estrechos y canales clave ' +
    '(ancho o largo). «cables submarinos del Mar Rojo» → buscar_infraestructura({tipo: "cables", zona: "mar rojo"}) y luego ' +
    'anadir_capa({capa: "cables-submarinos", zona: "mar rojo"}). Con zona (nombre o caja) da lo que cruza esa zona; con ' +
    'buscar, por nombre o país («Egipto», «Nord Stream»). Úsalo para dar cifras en pantalla («≈ 1 200 km de trazado») ' +
    'con su fuente. Los cables son de OpenStreetMap (ODbL) y están incompletos: no los cuentes como censo; los ductos no traen ' +
    'estado (operativo, cancelado…) ni capacidad: no los des por operativos sin otra fuente.',
  inputSchema: {
    tipo: z.enum(['cables', 'gasoductos', 'oleoductos', 'estrechos']),
    zona: z.string().optional().describe(`nombre de una zona (${Object.keys(ZONAS_INFRA).slice(0, 8).join(', ')}…) o «lista» para verlas todas`),
    caja: z.array(z.number()).length(4).optional().describe('[oeste, sur, este, norte]'),
    buscar: z.string().optional().describe('nombre, propietario o país (español o inglés)'),
    categoria: z.string().optional().describe('ductos: principal | red · estrechos: estrecho | canal (los cables no tienen categoría)'),
    limite: z.number().int().min(1).max(100).default(30),
  },
}, async ({tipo, zona, caja, buscar: consulta, categoria, limite}) => {
  if (zona && limpiar(zona) === 'lista') return texto({zonas: Object.fromEntries(Object.entries(ZONAS_INFRA).map(([k, v]) => [k, v]))});
  const id = TIPOS_INFRA[tipo];
  const c = catalogoCapas().find((x) => x.id === id);
  if (!c) throw new Error(`La capa "${id}" no está en el catálogo (node scripts/preparar-tematicas.mjs ${id}).`);
  const d = leerCapa(c);
  if (!d) throw new Error(`No se pudo leer ${c.archivo}.`);
  const z = zona ? zonaInfra(zona) : null;
  const cajaBuscada = caja ?? z?.caja ?? null;
  const nombresPais = consulta ? nombresDePais(consulta) : [];
  const q = consulta ? limpiar(consulta) : '';
  const hay = (txt) => limpiar(txt).includes(q) || nombresPais.some((n) => limpiar(txt).includes(n));
  let lista = d.features.filter((f) => f.geometry && (!cajaBuscada || geometriaToca(f.geometry, cajaBuscada)));
  if (categoria) lista = lista.filter((f) => f.properties.categoria === categoria);
  // Sin categoría, los ductos se limitan a los principales (la «red» son miles de tramos).
  else if (tipo === 'gasoductos' || tipo === 'oleoductos') lista = lista.filter((f) => f.properties.categoria === 'principal');
  if (consulta) lista = lista.filter((f) => hay(`${f.properties.nombre ?? ''} ${f.properties.owners ?? ''} ${f.properties.paises ?? ''} ${f.properties.proyecto ?? ''} ${f.properties.nota ?? ''}`));
  lista.sort((a, b) => (b.properties.importancia ?? 0) - (a.properties.importancia ?? 0) || (b.properties.km ?? 0) - (a.properties.km ?? 0));
  const salida = lista.slice(0, limite).map((f) => {
    const p = f.properties;
    return {nombre: p.nombre ?? '(sin nombre en los datos)', ...(p.km != null ? {km: p.km} : {}), ...(p.listo ? {en_servicio: p.listo} : {}),
      ...(p.categoria ? {categoria: p.categoria} : {}), ...(p.paises ? {paises: p.paises} : {}), ...(p.owners ? {propietarios: p.owners} : {}),
      ...(p.proyecto ? {proyecto_gem: p.proyecto} : {}), ...(p.nota ? {nota: p.nota} : {}), ...(p.fuente_cifra ? {fuente_cifra: p.fuente_cifra} : {}),
      ...(p.osm ? {osm: p.osm} : {})};
  });
  const aviso = avisoLicencia(c);
  return texto({
    capa: id, ...(z ? {zona: z.nombre} : {}), ...(cajaBuscada ? {caja: cajaBuscada} : {}), encontrados: lista.length, mostrados: salida.length, resultados: salida,
    fuente: creditoCapa(c), ...(aviso ? {aviso} : {}),
    ...(tipo === 'cables' ? {nota: 'Datos de OpenStreetMap (ODbL): solo los cables que alguien ha trazado y nombrado, así que faltan; no sirve para contar cuántos cruzan una zona. Los trazados son aproximados y un cable que cruza la zona se dibuja entero.'} : {}),
    ...(tipo === 'gasoductos' || tipo === 'oleoductos' ? {nota: 'Global Energy Monitor: trazados sin estado ni capacidad (incluyen tramos operativos, en construcción, propuestos o cancelados). Con categoria "red" salen también los tramos sin nombre ≥ 150 km.'} : {}),
    como_usarlo: `anadir_capa({capa: "${id}"${z ? `, zona: "${z.nombre}"` : cajaBuscada ? `, filtro: {caja: [${cajaBuscada.join(', ')}]}` : ''}})`,
  });
});


// ── Bases militares (capa «bases-militares»: Wikidata, CC0) ─────────────────────────────────────────────────────────────
const TIPOS_BASE = {aerea: 'base aérea', naval: 'base naval', misiles: 'base de misiles', terrestre: 'base terrestre', general: 'base militar (Wikidata no precisa el tipo)'};
servidor.registerTool('buscar_bases', {
  title: 'Buscar bases militares',
  description: 'Busca en el catálogo de bases militares (Wikidata, CC0: coordenadas, país, tipo y operador tal como los declara Wikidata; ' +
    'cada base trae el enlace a su ficha). «Bases de EE. UU. en el Golfo» → buscar_bases({operador: "EE. UU.", zona: "golfo persico"}); «bases rusas en Siria» → ' +
    'buscar_bases({operador: "Rusia", pais: "Siria"}); «bases extranjeras en Japón» → buscar_bases({pais: "Japón", solo_extranjeras: true}). ' +
    'Luego anadir_capa({capa: "bases-militares", zona, filtro: {operadores: ["EE. UU."]}}) las dibuja con un icono por tipo y la bandera del operador. ' +
    'INCERTIDUMBRE que debes decir: es una selección por relevancia (bases con páginas de Wikipedia), NO un censo; el operador solo consta si Wikidata lo declara ' +
    '(si falta, la base no sale al filtrar por operador); «en servicio» solo significa que Wikidata no la da por cerrada; la posición es la de Wikidata (aprox.). ' +
    'No des cifras de tropas ni aviones: el catálogo no las trae.',
  inputSchema: {
    zona: z.string().optional().describe('zona por nombre («golfo persico», «mar de china meridional», «europa del este»…; «lista» las da todas)'),
    caja: z.array(z.number()).length(4).optional().describe('[oeste, sur, este, norte]'),
    pais: z.string().optional().describe('país donde está la base («Siria», «Japón»)'),
    operador: z.string().optional().describe('país que la opera («EE. UU.», «Rusia», «China»)'),
    tipo: z.enum(['aerea', 'naval', 'misiles', 'terrestre', 'general']).optional(),
    buscar: z.string().optional().describe('parte del nombre («Ramstein», «Tartus»)'),
    solo_extranjeras: z.boolean().optional().describe('solo las operadas por un país distinto del que las aloja'),
    limite: z.number().int().min(1).max(100).default(30),
  },
}, async ({zona, caja, pais, operador, tipo, buscar: consulta, solo_extranjeras, limite}) => {
  if (zona && limpiar(zona) === 'lista') return texto({zonas: ZONAS_INFRA});
  const c = catalogoCapas().find((x) => x.id === 'bases-militares');
  const d = c && leerCapa(c);
  if (!d) throw new Error('La capa "bases-militares" no está (node scripts/bases-militares/preparar.mjs).');
  const z = zona ? zonaInfra(zona) : null;
  const cajaB = caja ?? z?.caja ?? null;
  const isoPais = pais ? isoDe(pais) : null;
  const isoOp = operador ? isoDe(operador) : null;
  const q = consulta ? limpiar(consulta) : '';
  let lista = d.features.filter((f) => {
    const p = f.properties, [x, y] = f.geometry.coordinates;
    return (!cajaB || (x >= cajaB[0] && x <= cajaB[2] && y >= cajaB[1] && y <= cajaB[3])) && (!isoPais || p.pais === isoPais)
      && (!isoOp || (p.operadores ?? '').split(', ').includes(isoOp) || p.operador === isoOp) && (!tipo || p.categoria === tipo)
      && (!solo_extranjeras || p.extranjera) && (!q || limpiar(p.nombre).includes(q));
  });
  lista.sort((a, b) => b.properties.enlaces - a.properties.enlaces);
  const salida = lista.slice(0, limite).map((f) => {
    const p = f.properties;
    return {nombre: p.nombre, tipo: TIPOS_BASE[p.categoria], pais: p.pais, ...(p.operadores ? {operadores: p.operadores} : {operador: 'no consta en Wikidata'}),
      ...(p.extranjera ? {extranjera: true} : {}), ...(p.desde ? {desde: p.desde} : {}), coordenadas: f.geometry.coordinates, fuente: p.url};
  });
  return texto({capa: 'bases-militares', ...(z ? {zona: z.nombre} : {}), encontradas: lista.length, mostradas: salida.length, resultados: salida,
    fuente: creditoCapa(c),
    aviso: 'Selección por relevancia, no un censo; operador y tipo según Wikidata (puede faltar o estar desfasado); sin cifras de efectivos.',
    como_usarlo: `anadir_capa({capa: "bases-militares"${z ? `, zona: "${z.nombre}"` : ''}${cajaB || isoOp ? `, filtro: {${[!z && cajaB ? `caja: [${cajaB.join(', ')}]` : '', isoOp ? `operadores: ["${isoOp}"]` : ''].filter(Boolean).join(', ')}}` : ''}})`});
});

// ── Épocas y frentes con datos (src/epocas.ts, public/data/historico) ─────────────────────
const cacheHistorico = new Map();
const leerHistorico = (archivo) => {
  if (!cacheHistorico.has(archivo)) cacheHistorico.set(archivo, JSON.parse(readFileSync(join(RAIZ, 'public', 'data', 'historico', archivo), 'utf8')));
  return cacheHistorico.get(archivo);
};
// Años con fronteras (los a. C. en negativo), de indice.json: el mismo criterio que src/epocas.ts (el más cercano; a igual
// distancia, el anterior: 117 → 100, 1939 → 1938).
const ANIOS_EPOCA = leerHistorico('indice.json').anios;
const anioConDatos = (a) => ANIOS_EPOCA.reduce((m, x) => (Math.abs(x - a) < Math.abs(m - a) ? x : m), ANIOS_EPOCA[0]);
const textoAnio = (a) => (a < 0 ? `${-a} a. C.` : a < 1000 ? `${a} d. C.` : String(a));
/** Nombres que entiende una época: los de cada entidad (español e inglés), sus grupos y los ISO-3 actuales. */
const nombresEpoca = (anio) => {
  const fc = leerHistorico(`mundo_${anioConDatos(anio)}.geojson`);
  const n = new Map();
  for (const f of fc.features) {
    const q = f.properties ?? {};
    if (q.tipo) continue;
    for (const k of [q.es, q.en, q.grupo]) if (k) n.set(limpiar(k), q.grupo && k === q.grupo ? q.grupo : q.es);
  }
  return n;
};

servidor.registerTool('epoca', {
  title: 'Época (fronteras de otro año)', description: 'Pinta y rotula el mapa con las fronteras de un año, de 3000 a. C. a 1994 ' +
    '(años a. C. en negativo: -500 = 500 a. C.). Hay instantáneas de 3000, 2000, 1500, 1000, 700, 500, 400, 323, 300, 200, 100 ' +
    'y 1 a. C.; 100–1400 cada siglo, 1279, 1492, 1500, 1530, 1600, 1650, 1700, 1715, 1783, 1800, 1815, 1880, 1900, 1914, 1920, ' +
    '1878, 1930, 1938, 1945, 1956, 1960, 1994, 2000, 2008, 2011, 2014 y 2026 (y 5000 y 4000 a. C., culturas neolíticas); otro año usa la más cercana (Roma en 117 → 100; 1939 → 1938). Nombres en español (Imperio ' +
    'romano, Imperio bizantino, Califato omeya, Sacro Imperio Romano Germánico, Imperio mongol, Imperio otomano, Imperio alemán, Austria-Hungría, ' +
    'Imperio otomano, Imperio ruso, URSS, RSS de Ucrania (1945), Zona soviética/británica/estadounidense/francesa o "Alemania ' +
    '(zonas de ocupación)" (1945), RDA, RFA, Vietnam del Norte/Sur (1956), Indochina francesa…). Varias llamadas seguidas con ' +
    'desde/hasta encadenan épocas: la nueva se funde sobre la anterior en "fundido" segundos (transición 1938 → 1945). ' +
    'Añade un rótulo de fecha con el año (fecha: false para no), la leyenda de bandos si los países llevan bando, el ' +
    'etalonaje de archivo (archivo 0–1, sepia suave) y el crédito de historical-basemaps (GPL-3.0) a la línea de fuente. ' +
    'Datos de escala mundial: bordes aproximados.',
  inputSchema: {
    anio: z.number().int().min(-5000).max(2030).describe('año; a. C. en negativo (-500 = 500 a. C.)'),
    fronteras: z.number().int().min(-5000).max(2030).optional().describe('año de las fronteras si la instantánea más ' +
      'cercana no vale (posterior a un cambio decisivo: Gaugamela, -331, con la de -323 ya es el imperio de Alejandro → ' +
      'fronteras -400). La esquina sigue diciendo anio; la fuente aclara de cuándo son las fronteras'),
    desde: z.number().default(0), hasta: z.number().nullable().optional(), fundido: z.number().min(0).optional()
      .describe('segundos de la transición desde la época anterior (por defecto 1,5)'),
    paises: z.array(z.object({nombre: z.string().describe('nombre de la época (Imperio alemán) o ISO-3 actual (FRA)'),
      color: z.string().optional(), bando: z.string().optional(), opacidad: z.number().min(0).max(1).optional()})).optional()
      .describe('entidades que se pintan con las fronteras de ese año'),
    rotulos: z.boolean().optional().describe('rotular las entidades del año (por defecto sí)'),
    fecha: z.boolean().optional().describe('rótulo con el año, arriba a la izquierda (por defecto sí)'),
    leyenda: z.boolean().optional().describe('leyenda de bandos abajo a la izquierda (por defecto sí si hay bandos)'),
    archivo: z.number().min(0).max(1).optional().describe('etalonaje de archivo: sepia suave y grano mínimo (0,4–0,6 para 1914–1945)'),
    estilo_antiguo: z.boolean().optional().describe('true: pasar al estilo grabado (papel antiguo). Por defecto la época ' +
      'no cambia el estilo (el atlas habitual u otro elegido sirve para cualquier año)'),
  },
}, async (a) => {
  const p = await proyectoActual();
  const anio = anioConDatos(a.fronteras ?? a.anio);
  const nombres = nombresEpoca(anio);
  const avisos = [];
  if (anio !== a.anio && a.fronteras == null) avisos.push(`No hay fronteras de ${textoAnio(a.anio)}: se usan las de ${textoAnio(anio)} (las más cercanas).`);
  const fundido = a.fundido ?? 1.5;
  const nuevos = [];
  // La época no impone estilo (petición del 20-10, como el selector «Época» del editor): grabado solo si se pide.
  let estiloNuevo = false;
  if (a.estilo_antiguo === true && p.estilo !== 'grabado') {
    avisos.push(`Estilo ${p.estilo} → grabado (mapa antiguo, pedido con estilo_antiguo).`);
    p.estilo = 'grabado';
    estiloNuevo = true;
  }
  nuevos.push({id: randomUUID().slice(0, 8), tipo: 'epoca', nombre: `Época ${textoAnio(a.anio)}`, anio: a.anio,
    ...(a.fronteras != null ? {fronteras: anio} : {}), desde: a.desde, hasta: a.hasta ?? null,
    fundido, oculto: false, ...(a.rotulos === false ? {rotulos: false} : {})});
  for (const q of a.paises ?? []) {
    const iso = /^[A-Z]{3}$/.test(q.nombre);
    const k = nombres.get(limpiar(q.nombre));
    if (!k && !iso) {
      const parecidos = [...new Set([...nombres.values()])].filter((x) => limpiar(x).includes(limpiar(q.nombre).slice(0, 4))).slice(0, 8);
      avisos.push(`"${q.nombre}" no está en ${anio}${parecidos.length ? ` (¿${parecidos.join(', ')}?)` : ''}: no se pinta.`);
      continue;
    }
    nuevos.push({id: randomUUID().slice(0, 8), tipo: 'pais', nombre: k ?? q.nombre, iso: k ?? q.nombre, epoca: a.fronteras != null ? anio : a.anio,
      color: color(q.color, BANDOS.adversario), opacidad: q.opacidad ?? 1, borde: true, pulso: false, desde: a.desde,
      hasta: a.hasta ?? null, fundido, oculto: false, ...(q.bando ? {bando: q.bando} : {})});
  }
  // Un solo rótulo de fecha y una sola leyenda para toda la pieza (el texto vacío sigue a la época que se vea).
  if (a.fecha !== false && !p.elementos.some((e) => e.tipo === 'fecha')) {
    nuevos.push({id: randomUUID().slice(0, 8), tipo: 'fecha', nombre: 'Fecha', texto: '', desde: 0, hasta: null, fundido: 0.4, oculto: false});
  }
  const hayBandos = (a.paises ?? []).some((q) => q.bando);
  if ((a.leyenda ?? hayBandos) && !p.elementos.some((e) => e.tipo === 'leyenda')) {
    nuevos.push({id: randomUUID().slice(0, 8), tipo: 'leyenda', nombre: 'Leyenda', desde: a.desde, hasta: null, fundido: 0.5, oculto: false});
  }
  p.elementos.push(...nuevos);
  if (a.archivo != null) p.opciones = {...p.opciones, archivo: a.archivo};
  p.fuente = String(p.fuente ?? '').replace(/Fronteras:\s*historical-basemaps/i, 'Fronteras aproximadas: historical-basemaps');
  if (!/historical-basemaps/i.test(p.fuente)) anadirCreditos(p, ['Fronteras aproximadas: historical-basemaps (GPL-3.0)']);
  // Año del hecho ≠ año del mapa (Cannas, 216 a. C., con fronteras de 200 a. C.): la esquina dice el año del hecho
  // (anio) y la fuente aclara de cuándo son las fronteras. Vale para cualquier batalla o época (pulido 21-10).
  const aclaracion = `fronteras de ≈ ${textoAnio(anio)}`;
  if (anio !== a.anio && !String(p.fuente).toLowerCase().includes(aclaracion.toLowerCase())) anadirCreditos(p, [aclaracion]);
  if (estiloNuevo) await orden('cargar', {proyecto: p, estiloNuevo});
  else await cargar(p);
  return texto({elementos: nuevos.map((e) => ({id: e.id, tipo: e.tipo, nombre: e.nombre})), fronteras: textoAnio(anio), fuente: p.fuente,
    ...(avisos.length ? {avisos} : {})});
});

// Batallas históricas por prompt (servidor/batallas.mjs, public/batallas/batallas.json): «crea la batalla de Zama», o una
// nueva con sus datos («crea la batalla de Stalingrado»: el chat busca las cifras y las posiciones y las pasa en datos).
// Textos de pantalla al inglés con public/escenarios/textos-en.json (servidor/textos-en.mjs, la misma regla que src/textos-video.ts
// más la traducción por trozos: fuentes «A · B», notas entre paréntesis). Aquí no se tocan las opciones.
const textosEnInglesProyecto = (p) => {
  const opciones = p.opciones;
  proyectoEnIngles(p);
  if (opciones === undefined) delete p.opciones; else p.opciones = opciones;
  return p;
};

servidor.registerTool('batalla_historica', {
  title: 'Batalla histórica', description: 'Monta una batalla histórica completa de 28 s con la plantilla «Batalla histórica»: ' +
    'gancho con el mapa de la época y los bandos, contexto con la distancia desde una capital, despliegue con piezas 3D de ' +
    'época en formación, maniobra con flechas antiguas, desenlace con las cifras de las fuentes y cierre. Sin argumentos: la ' +
    'lista de batallas listas (id, nombre, año). Con id (o nombre en español o inglés: «Zama», «Agincourt»): esa batalla. ' +
    'Una batalla nueva («crea la batalla de Stalingrado»): pasa datos con el mismo formato que las de la lista (pide una con ' +
    'id para ver un ejemplo con ejemplo: true): nombre, anio (a. C. en negativo), fronteras? (año del mapa), subtitulo (fecha), ' +
    'campo [lon, lat] (de buscar_lugar o de una fuente), capital {nombre, en}, gancho/contexto/cierre {centro, zoom}, ' +
    'contexto.rotulo, bandos (entidades de la época, como en epoca, con color y bando), A y B {color, bando} (A: el ejército ' +
    'del norte del esquema, mira al sur), piezas [{modelo (pieza de época de buscar_modelos_3d «época»), en: [dx, dy] en ' +
    'grados desde el campo (filas a ≈ 0,012° = 1 km; A con dy > 0, B con dy < 0), lado, rumbo, desde, tamano}], efectivos y ' +
    'bajas {valor, prefijo, sufijo, etiqueta} con cifras de fuentes (nunca inventadas), maniobra {rutas, texto}, notaBajas, ' +
    'final {texto, subtitulo}, fuente. formato 9:16 adapta el reel. idioma "en": proyecto en inglés (escribe entonces los ' +
    'textos de datos en inglés).',
  inputSchema: {id: z.string().optional(), datos: z.record(z.any()).optional(), formato: z.enum(['16:9', '9:16']).default('16:9'),
    idioma: z.enum(['es', 'en']).optional(), ejemplo: z.boolean().optional()},
}, async ({id, datos, formato, idioma, ejemplo}) => {
  const lista = leerBatallas();
  if (!id && !datos) {
    return texto({batallas: lista.map((b) => ({id: b.id, nombre: b.nombre, nombre_en: b.ficha?.en?.nombre, anio: b.anioTexto, bandos: b.ficha?.es?.bandos})),
      siguiente: 'batalla_historica({id}) la monta; para una nueva, batalla_historica({datos}) (ejemplo: batalla_historica({id, ejemplo: true})).'});
  }
  const b = datos ?? buscarBatalla(id);
  if (!b) return texto({aviso: `No hay batalla «${id}». Hay: ${lista.map((x) => x.nombre).join(', ')}. Para otra, pásala en datos.`});
  if (ejemplo) return texto(b);
  const mal = revisarBatalla(b);
  if (mal.length) return texto({aviso: 'Datos de la batalla incompletos: no se monta.', problemas: mal});
  for (const p of b.piezas) exigirModelo(p.modelo);
  const avisos = [];
  const llamar = async (n, a) => {
    const r = await llamarHerramienta(n, a);
    if (r.j?.avisos?.length) avisos.push(...r.j.avisos.map((x) => `${n}: ${x}`));
    return r;
  };
  await montarBatalla(b, llamar);
  await llamar('recortar_vidas', {protagonistas: b.bandos.map((x) => x.bando)});
  if (formato === '9:16') {
    await llamar('cambiar_formato', {formato: '9:16'});
    await verticalBatalla(b, llamar, proyectoActual);
  }
  // Lugar reconocible (b.lugar): suelo real, ríos, pueblos y colinas con nombre, plano de situación y globo.
  if (b.lugar) await cargar(aplicarLugar(await proyectoActual(), b, revisarProyecto));
  if (idioma) {
    const p = await proyectoActual();
    p.opciones = {...p.opciones, idioma};
    // En inglés, los textos de pantalla por la tabla de escenarios, como al abrirla desde la pestaña Historia
    // (src/textos-video.ts proyectoEnIngles). Antes solo cambiaba el mapa y el vídeo salía con «Victoria inglesa» (qa-fase1).
    if (idioma === 'en') textosEnInglesProyecto(p);
    await cargar(p);
  }
  const p = await proyectoActual();
  return texto({batalla: b.nombre, formato, elementos: p.elementos.length, duracion: p.duracion,
    ...(avisos.length ? {avisos} : {}), siguiente: 'vista_previa en 11,5 y 16,5 s para ver el despliegue y la maniobra; luego revisar_proyecto.'});
});

// Cadenas de valor (servidor/cadenas.mjs, public/cadenas/): abrir una existente o montar una nueva desde datos con fuentes.
// Lo que no tiene fuente no se pinta y se dice en «sin_pintar».
const leerCadenas = () => JSON.parse(readFileSync(join(RAIZ, 'public', 'cadenas', 'indice.json'), 'utf8')).cadenas
  .map((id) => JSON.parse(readFileSync(join(RAIZ, 'public', 'cadenas', `${id}.json`), 'utf8')));
servidor.registerTool('cadena_de_valor', {
  title: 'Cadena de valor', description: 'Monta una cadena de valor (supply chain) animada: mapa del mundo con los eslabones por ' +
    'etapas (materias primas, equipos, diseño, fabricación, montaje, logística, clientes…), pieza 3D por nodo, países de cada ' +
    'etapa, flechas en arco con el vehículo que recorre la ruta (barco, avión, tren, camión; cable sin vehículo), leyenda de ' +
    'etapas, cartela de cifra con su fuente y créditos. Sin argumentos: la lista de cadenas listas. Con id: esa cadena ' +
    '(semiconductores, iphone, cafe…). modo "esquema": el diagrama de flujo sin mapa de la cadena (p. ej. cómo se hace un chip). ' +
    'Cadena nueva: pasa datos con el formato de public/cadenas/<id>.json (pide una con ejemplo: true): id, titulo {es,en}, ' +
    'subtitulo {es,en}, etapas (ids de ETAPAS o {id, nombre {es,en}, color}), nodos [{id, etapa, empresa, pais {iso, es, en}, ' +
    'lugar [lon, lat], qid?, pieza? (catálogo 3D: fabrica-chips, gigafabrica, centro-datos, mina, refineria, ' +
    'terminal-contenedores…), papel {es,en}, cifra? {valor, sufijo {es,en}, etiqueta {es,en}, estimado?, fuente}, ' +
    'fuente {url, titulo, fecha}}], flujos [{desde, hasta, tipo: barco|avion|tren|camion|cable, que {es,en}, fuente}]. ' +
    'REGLA: sin fuente oficial o primaria (informe anual, web corporativa, USGS, ICO, USDA…) no hay nodo, flujo ni cifra; no ' +
    'inventes; marca estimado si la fuente lo es. Lo que falta no se pinta y se devuelve en sin_pintar.',
  inputSchema: {id: z.string().optional(), datos: z.record(z.any()).optional(), formato: z.enum(['16:9', '9:16']).default('16:9'),
    idioma: z.enum(['es', 'en']).default('es'), modo: z.enum(['mapa', 'esquema']).default('mapa'), ejemplo: z.boolean().optional()},
}, async ({id, datos, formato, idioma, modo, ejemplo}) => {
  const lista = leerCadenas();
  if (!id && !datos) {
    return texto({cadenas: lista.map((c) => ({id: c.id, titulo: c.titulo, esquema: Boolean(c.esquema), nodos: c.nodos.length})),
      etapas: Object.keys(ETAPAS), flujos: Object.keys(VEHICULOS),
      siguiente: 'cadena_de_valor({id}) la monta; una nueva, cadena_de_valor({datos}) (ejemplo: cadena_de_valor({id, ejemplo: true})).'});
  }
  const c = datos ?? lista.find((x) => x.id === id || x.titulo?.es?.toLowerCase().includes(String(id).toLowerCase()) ||
    x.titulo?.en?.toLowerCase().includes(String(id).toLowerCase()));
  if (!c) return texto({aviso: `No hay cadena «${id}». Hay: ${lista.map((x) => x.id).join(', ')}. Para otra, pásala en datos.`});
  if (ejemplo) return texto(c);
  const v = validarCadena(c);
  const sinPintar = v.problemas.map((p) => (idioma === 'en' ? p.en : p.es));
  if (!v.nodos.length) return texto({aviso: 'Ningún nodo tiene fuente: no se monta nada.', sin_pintar: sinPintar});
  const {proyecto} = cadenaAProyecto(c, {formato, idioma, modo});
  if (!proyecto) return texto({aviso: 'No se pudo montar (¿esquema sin fuente?).', sin_pintar: sinPintar});
  await cargar(proyecto);
  return texto({cadena: c.id, formato, idioma, modo, nodos: v.nodos.length, flujos: v.flujos.length, duracion: proyecto.duracion,
    fuentes: fuentesDe(c).map((f) => `${f.titulo} (${f.fecha}) ${f.url}`),
    ...(sinPintar.length ? {sin_pintar: sinPintar, aviso: 'Hay datos sin fuente: no se pintan (ver sin_pintar).'} : {}),
    siguiente: 'vista_previa en 7,5 s y al final para ver la cadena; revisar_proyecto.'});
});

// Ejércitos de época en formación (servidor/batallas.mjs): «pon a Roma con 3 legiones al oeste de Cannas y a Cartago con
// caballería en los flancos». Nunca piezas apiladas en un punto.
servidor.registerTool('ejercito_de_epoca', {
  title: 'Ejército de época en formación', description: 'Coloca un ejército de piezas 3D de época (falange-hoplita, ' +
    'cohorte-romana, caballeria-antigua, arqueros-antiguos, elefante-de-guerra, caballeros, arqueros-largos, piqueros, tercio, ' +
    'mosqueteros, infanteria-napoleonica, coraceros, canon-de-campana, estandartes…; buscar_modelos_3d «época») en formación ' +
    'real: centro en línea, alas a los lados, vanguardia delante y reserva detrás, con separación entre bloques ' +
    '(separacionKm, 1 km por defecto: a zoom 12–12,6 los bloques no se tocan) y todos mirando al enemigo. Posición: centro ' +
    '[lon, lat] o lugar (buscar_lugar), con desplazamiento opcional (oeste_km, norte_km: «3 km al oeste de Cannas» = lugar ' +
    'Cannas, oeste_km 3). Orientación: hacia (punto [lon, lat] del enemigo, o el centro de su ejército) o rumbo. unidades: ' +
    '[{modelo, cantidad (1–12), posicion: centro|ala_izquierda|ala_derecha|vanguardia|retaguardia, tamano, lineas, rotulo}]; lineas 3 = triplex acies (legión ' +
    'manipular: hastati, principes y triarii en quincunce, un bloque por legión); rotulo: cartela pegada a cada bloque (con ' +
    'cantidad > 1 se numera: «Legión I, II, III»). color y bando ' +
    'del ejército (tiñen túnicas, escudos y velas; la leyenda los usa). Pon cámara de detalle (zoom 12–12,6) sobre el campo.',
  inputSchema: {centro: z.array(z.number()).length(2).optional(), lugar: z.string().optional(), oeste_km: z.number().optional(),
    norte_km: z.number().optional(), hacia: z.array(z.number()).length(2).optional(), rumbo: z.number().optional(),
    unidades: z.array(z.object({modelo: z.string(), cantidad: z.number().int().min(1).max(12).optional(),
      posicion: z.enum(['centro', 'ala_izquierda', 'ala_derecha', 'vanguardia', 'retaguardia']).optional(), tamano: z.number().optional(),
      lineas: z.union([z.literal(1), z.literal(3)]).optional(), rotulo: z.string().optional()})).min(1),
    separacionKm: z.number().min(0.3).max(5).optional(), color: z.string().optional(), bando: z.string().optional(),
    desde: z.number().default(0), hasta: z.number().nullable().optional()},
}, async (a) => {
  let c = a.centro;
  if (!c && a.lugar) {
    const l = buscar(a.lugar, 1)[0];
    if (!l) return texto({aviso: `No encuentro «${a.lugar}»: usa buscar_lugar o pasa centro.`});
    c = l.centro;
  }
  if (!c) return texto({aviso: 'Pasa centro [lon, lat] o lugar.'});
  if (a.oeste_km || a.norte_km) c = [+(c[0] - (a.oeste_km ?? 0) / (111.32 * Math.cos((c[1] * Math.PI) / 180))).toFixed(5), +(c[1] + (a.norte_km ?? 0) / 110.57).toFixed(5)];
  const rumbo = a.hacia ? rumboHacia(c, a.hacia) : a.rumbo;
  if (rumbo == null) return texto({aviso: 'Pasa hacia (dónde está el enemigo) o rumbo: el ejército tiene que mirar a alguien.'});
  for (const u of a.unidades) exigirModelo(u.modelo);
  const elementos = formacionEjercito({centro: c, rumbo, unidades: a.unidades, separacionKm: a.separacionKm, color: a.color,
    bando: a.bando, desde: a.desde, hasta: a.hasta ?? null});
  const p = await proyectoActual();
  const r = await anadir(p, elementos);
  return respuestaElementos(r, p);
});

// ── Capa histórica (src/capa-historica.ts): el mapa político de un año como capa del proyecto ──────────────────────────
// Mismas reglas que el panel del editor: cualquier año usa la instantánea más cercana y se dice cuál; épocas por nombre;
// Paleolítico = Último Máximo Glacial (costa a −120 m y hielo, sin estados); cambios de año por plano con fundido.
const PERIODOS_CAPA = [
  [/paleol|palaeol|glacial|edad de hielo|ice age|lgm/, 'lgm'], [/neol/, -5000], [/bronce|bronze/, -2000],
  [/antig|antiq|clasic|classic|alejandr|alexand/, -323], [/roma|roman/, 100], [/media|medieval|middle age/, 1200],
  [/descubr|discover|colon/, 1492], [/viena|vienna|napole/, 1815], [/primera guerra|gran guerra|first world|world war i\b|wwi\b/, 1914],
  [/entreguerr|interwar/, 1930], [/segunda guerra|second world|world war ii|wwii/, 1945], [/guerra fria|cold war/, 1960],
  [/hoy|today|actual/, 2026]];
const anioCapa = (x) => {
  if (typeof x === 'number') return x;
  const n = limpiar(String(x));
  const m = n.match(/^(-?\d{1,5})\s*(a\.?\s*c\.?|bc|bce)?$/);
  if (m) return m[2] ? -Math.abs(Number(m[1])) : Number(m[1]);
  for (const [re, a] of PERIODOS_CAPA) if (re.test(n)) return a;
  return null;
};
const CREDITO_PALEO = 'Costa a −120 m: NOAA ETOPO 2022; hielo: Gowan et al. 2021, PaleoMIST (CC BY 4.0)';

servidor.registerTool('capa_historica', {
  title: 'Capa histórica (mapa de un año o una época)', description: 'Pone el mapa de un año o época como capa del proyecto, ' +
    'en globo o plano, 16:9 o 9:16: estados del año en color con su nombre, lo ocupado rayado y la leyenda «Fronteras de <año>» ' +
    '(«pon el mapa de 1815»). anio: un año (−500 = 500 a. C.) o una época por nombre (Paleolítico, Neolítico, Antigüedad, ' +
    'Imperio romano, Edad Media, 1750, 1800, Primera/Segunda Guerra Mundial, Guerra Fría, hoy). Hay instantáneas de 5000 a. C. ' +
    'a 2026; un año sin instantánea usa la más cercana y la respuesta dice cuál (1750 → 1783): dilo siempre al usuario. ' +
    'Paleolítico = Último Máximo Glacial (hace ~20 000 años): sin estados; costa con el mar a −120 m (NOAA ETOPO 2022) y mantos ' +
    'de hielo (Gowan et al. 2021, CC BY 4.0). cambios: para vídeos de evolución («Europa de 1914 a 1945»), cada {anio, desde} ' +
    'funde a ese año en ese segundo (fundido 1 s por defecto). estilo: politico (por defecto), fronteras (solo las líneas del año) ' +
    'o superpuesta (estados translúcidos sobre el mapa actual, con opacidad). No cambia el estilo del mapa ni la cámara: encuadra ' +
    'después con camara si hace falta.',
  inputSchema: {
    anio: z.union([z.number().int().min(-5000).max(2030), z.string()]).describe('año o época por nombre'),
    estilo: z.enum(['politico', 'fronteras', 'superpuesta']).optional(),
    opacidad: z.number().min(0.15).max(1).optional().describe('estilo superpuesta: opacidad de los estados (por defecto 0,6)'),
    nombres: z.boolean().optional().describe('nombres de los estados (por defecto sí)'),
    ocupados: z.boolean().optional().describe('lo ocupado o disputado rayado (por defecto sí)'),
    cambios: z.array(z.object({anio: z.union([z.number().int(), z.string()]), desde: z.number().min(0),
      fundido: z.number().min(0.2).max(5).optional()})).optional().describe('cambios de año a lo largo del vídeo'),
    quitar: z.boolean().optional().describe('true: quita la capa histórica (y sus cambios de año)'),
  },
}, async (a) => {
  const p = await proyectoActual();
  const avisos = [];
  p.opciones = {...(p.opciones ?? {})};
  if (a.quitar) {
    delete p.opciones.capaHistorica;
    delete p.opciones.politicaEpoca;
    p.epoca = null;
    p.elementos = p.elementos.filter((e) => e.tipo !== 'epoca');
    p.fuente = String(p.fuente ?? '').split(' · ').filter((x) => x !== CREDITO_PALEO).join(' · ');
    await cargar(p);
    return texto({capa: 'quitada'});
  }
  const pedido = anioCapa(a.anio);
  if (pedido == null) return texto({error: `No entiendo la época «${a.anio}». Usa un año (−500 = 500 a. C.) o: Paleolítico, Neolítico, Antigüedad, Imperio romano, Edad Media, 1750, 1800, Primera/Segunda Guerra Mundial, Guerra Fría, hoy.`});
  const capa = {estilo: a.estilo ?? p.opciones.capaHistorica?.estilo ?? 'politico', opacidad: a.opacidad ?? p.opciones.capaHistorica?.opacidad ?? 0.6,
    nombres: a.nombres ?? true, ocupados: a.ocupados ?? true};
  p.elementos = p.elementos.filter((e) => e.tipo !== 'epoca');
  if (pedido === 'lgm') {
    p.opciones.capaHistorica = {...capa, periodo: 'lgm'};
    delete p.opciones.politicaEpoca;
    p.epoca = null;
    if (!String(p.fuente ?? '').includes(CREDITO_PALEO)) anadirCreditos(p, [CREDITO_PALEO]);
    if (a.cambios?.length) avisos.push('El Paleolítico no admite cambios de año (no hay estados que fundir): se ignoran.');
    await cargar(p);
    return texto({capa: 'Paleolítico (Último Máximo Glacial, hace ~20 000 años)', se_ve: 'costa con el mar a −120 m y mantos de hielo, sin estados',
      fuente: p.fuente, ...(avisos.length ? {avisos} : {})});
  }
  p.opciones.capaHistorica = capa;
  p.opciones.politicaEpoca = capa.estilo !== 'fronteras' ? true : undefined;
  p.fuente = String(p.fuente ?? '').split(' · ').filter((x) => x !== CREDITO_PALEO).join(' · ');
  const datos = anioConDatos(pedido);
  if (datos !== pedido) avisos.push(`No hay fronteras de ${textoAnio(pedido)}: se muestra ${textoAnio(datos)}, la instantánea más cercana.`);
  p.epoca = datos;
  const tramos = [];
  const cambios = [...(a.cambios ?? [])].map((c) => ({...c, anio: anioCapa(c.anio)})).filter((c) => typeof c.anio === 'number').sort((x, y) => x.desde - y.desde);
  cambios.forEach((c, i) => {
    const d = anioConDatos(c.anio);
    if (d !== c.anio) avisos.push(`${textoAnio(c.anio)} → se muestra ${textoAnio(d)} (instantánea más cercana).`);
    if (c.desde <= 0.05) { p.epoca = d; return; }
    const e = {id: randomUUID().slice(0, 8), tipo: 'epoca', nombre: textoAnio(d), anio: d, desde: c.desde,
      hasta: cambios[i + 1]?.desde ?? null, fundido: c.fundido ?? 1, oculto: false};
    p.elementos.push(e);
    tramos.push(`${c.desde} s: ${textoAnio(d)}`);
  });
  if (!/historical-basemaps/i.test(String(p.fuente ?? ''))) anadirCreditos(p, ['Fronteras aproximadas: historical-basemaps (GPL-3.0) y Natural Earth']);
  await cargar(p);
  return texto({capa: `fronteras de ${textoAnio(p.epoca)}`, estilo: capa.estilo, ...(tramos.length ? {cambios: [`0 s: ${textoAnio(p.epoca)}`, ...tramos]} : {}),
    fuente: p.fuente, ...(avisos.length ? {avisos} : {})});
});

servidor.registerTool('frente_con_datos', {
  title: 'Frente con datos (territorio ocupado por fechas)', description: 'Territorio ocupado con datos reales que avanza de ' +
    'una fecha a otra (lo que no cambia se queda quieto; lo ganado o perdido se funde) y su línea de frente, fina y oscura, ' +
    'con dentado sutil hacia el otro bando. Series disponibles: "ocupado-serie" (Ucrania: 2024-07-08, 2025-01-02, 2026-01-01 ' +
    'y 2026-10-17, de DeepStateMap; la línea del 2026-10-17 es la publicada, las demás salen del borde del territorio) y ' +
    '"ocupado-oficial" (fuente libre: Perelik oficial de Ucrania + OCHA, localidad a localidad, mismas fechas pero la última es el ' +
    '2026-07-16; más basta y con retraso: sirve de contraste o cuando no se quiera DeepStateMap). ' +
    'Por defecto pinta Ucrania con Crimea (fronteras reconocidas), añade el rótulo con la fecha que se ve, la leyenda y el ' +
    'crédito de DeepStateMap a la línea de fuente. Uso por decisión del usuario (17-10-2026), con la atribución visible; términos: deepstatemap.live/license-en.html.',
  inputSchema: {
    datos: z.string().default('ocupado-serie'),
    fechas: z.array(z.string()).optional().describe('fechas AAAA-MM-DD a recorrer, en orden (por defecto, todas)'),
    avance: z.number().min(0).default(6).describe('segundos para pasar de la primera fecha a la última'),
    desde: z.number().default(0), hasta: z.number().nullable().optional(), fundido: z.number().min(0).optional(),
    color: z.string().optional().describe('color del territorio ocupado (hex o bando; por defecto adversario)'),
    opacidad: z.number().min(0).max(1).optional(),
    linea: z.boolean().optional(), dentado: z.boolean().optional(),
    bando: z.string().optional().describe('texto de la leyenda (por defecto "Ocupado por Rusia")'),
    rotuloFecha: z.boolean().optional(),
    pais: z.string().optional().describe('ISO-3 del país del frente (por defecto UKR)'),
    pintarPais: z.boolean().optional().describe('pintar el país entero debajo (Ucrania con Crimea; por defecto sí)'),
    colorPais: z.string().optional(), bandoPais: z.string().optional(),
  },
}, async (a) => {
  const p = await proyectoActual();
  let serie;
  try {
    serie = leerHistorico(`${a.datos}.geojson`);
  } catch {
    throw new Error(`No hay datos "${a.datos}" en public/data/historico (hay: ocupado-serie, ocupado-oficial).`);
  }
  const disponibles = serie.features.map((f) => f.properties?.fecha).filter(Boolean).sort();
  const fechas = (a.fechas ?? []).filter((f) => disponibles.includes(f));
  const avisos = (a.fechas ?? []).filter((f) => !disponibles.includes(f)).map((f) => `No hay datos del ${f} (hay ${disponibles.join(', ')}).`);
  const pais = a.pais ?? 'UKR';
  const nuevos = [];
  if (a.pintarPais !== false) {
    nuevos.push({id: randomUUID().slice(0, 8), tipo: 'pais', nombre: pais === 'UKR' ? 'Ucrania (con Crimea)' : pais, iso: pais,
      color: color(a.colorPais, BANDOS.aliado), opacidad: 1, borde: true, pulso: false, desde: a.desde, hasta: a.hasta ?? null,
      fundido: a.fundido ?? 0.6, oculto: false, ...(pais === 'UKR' ? {dejure: true} : {}), bando: a.bandoPais ?? (pais === 'UKR' ? 'Ucrania' : undefined)});
  }
  nuevos.push({id: randomUUID().slice(0, 8), tipo: 'frente', nombre: `Frente (${a.datos})`, datos: a.datos,
    ...(fechas.length ? {fechas} : {}), avance: a.avance, color: color(a.color, BANDOS.adversario), opacidad: a.opacidad ?? 1,
    linea: a.linea !== false, dentado: a.dentado !== false, pais, bando: a.bando ?? 'Ocupado por Rusia',
    rotuloFecha: a.rotuloFecha !== false, desde: a.desde, hasta: a.hasta ?? null, fundido: a.fundido ?? 0.6, oculto: false});
  if (!p.elementos.some((e) => e.tipo === 'leyenda')) {
    nuevos.push({id: randomUUID().slice(0, 8), tipo: 'leyenda', nombre: 'Leyenda', desde: a.desde, hasta: null, fundido: 0.5, oculto: false});
  }
  p.elementos.push(...nuevos);
  const ultima = (fechas.at(-1) ?? disponibles.at(-1) ?? '').split('-').reverse().join('-');
  anadirCreditos(p, [/oficial/.test(a.datos) ? `Frente: Min. Desarrollo de Ucrania (Perelik) y OCHA CC BY-IGO (${ultima})` : /ocupado|frente/.test(a.datos) ? `Frente: DeepStateMap (${ultima})` : '']);
  await cargar(p);
  return texto({elementos: nuevos.map((e) => ({id: e.id, tipo: e.tipo, nombre: e.nombre})), fechas: fechas.length ? fechas : disponibles,
    fuente: p.fuente, ...(avisos.length ? {avisos} : {})});
});

servidor.registerTool('ficha_lider', {
  title: 'Ficha de líder', description: 'Ficha blanca de un líder como CaspianReport: retrato estarcido en azul marino y rótulo ' +
    '(cargo, "US PRESIDENT", o apellido, "SADDAM"), de pie junto a la capital sin tapar su punto ni su nombre. El retrato sale ' +
    'de Wikidata/Wikimedia Commons con su licencia: por defecto solo dominio público, CC0 o CC BY (el crédito se añade a la ' +
    'línea de fuente); CC BY-SA solo con aceptar_by_sa; nunca GFDL ni fotos de agencia. Con "foto" (ruta o url de un retrato ' +
    'oficial de dominio público) + "nombre" + "credito" no se consulta Wikimedia. Mide 12–15 fichas de soldado: para planos ' +
    'de país o región (zoom 4–6); dura hasta el corte siguiente (hasta: null, toda la pieza). Revisa antes con hoja_lideres ' +
    'que el titular sea el actual.',
  inputSchema: {
    pais: z.string().optional().describe('ISO-3 o nombre del país: busca el titular vigente y coloca la ficha junto a su capital'),
    cargo: z.enum(['jefe-estado', 'jefe-gobierno']).default('jefe-estado'),
    nombre: z.string().optional(), qid: z.string().optional(), rotulo: z.string().optional(),
    lugar: z.string().optional(), en: z.array(z.number()).length(2).optional(),
    desde: z.number().default(0), hasta: z.number().nullable().optional(), fundido: z.number().optional(),
    tamano: z.number().min(0.2).max(3).default(1), bandera: z.string().optional(),
    foto: z.string().optional(), credito: z.string().optional(), aceptar_by_sa: z.boolean().default(false),
  },
}, async (a) => {
  const p = await proyectoActual();
  return respuestaElementos(await anadir(p, [{...a, tipo: 'lider'}]), p);
});

servidor.registerTool('ficha_emblema', {
  title: 'Ficha de emblema', description: 'Ficha blanca con un pictograma azul marino y un rótulo, para conceptos ("U.S. ARMY", ' +
    '"NAVY", "AIR FORCE", "DEFENSE BUDGET", "ELECTIONS"), como en CaspianReport. Pictogramas abiertos (nunca sellos oficiales): ' +
    `${ICONOS_EMBLEMA.join(', ')}. Del tamaño de una ficha de líder (dura hasta el corte siguiente). Una: icono + rotulo + ` +
    'lugar o en. Una fila (las ramas de un ejército, f_0050): emblemas [{icono, rotulo}…] + puntos o lugares (la línea en ' +
    'diagonal por la que se reparten, separadas 1,5–2 anchos; avisa si no).',
  inputSchema: {icono: z.string().optional(), rotulo: z.string().optional(), lugar: z.string().optional(),
    en: z.array(z.number()).length(2).optional(),
    emblemas: z.array(z.object({icono: z.string(), rotulo: z.string()})).optional(),
    puntos: z.array(z.array(z.number()).length(2)).optional(), lugares: z.array(z.string()).optional(),
    desde: z.number().default(0), hasta: z.number().nullable().optional(), tamano: z.number().min(0.2).max(3).default(1),
    bandera: z.string().optional(), rumbo: z.number().optional()},
}, async (a) => {
  const p = await proyectoActual();
  return respuestaElementos(await anadir(p, [{...a, tipo: 'emblema'}]), p);
});

servidor.registerTool('hoja_lideres', {
  title: 'Hoja de líderes', description: 'Revisa a mano quién manda hoy en varios países antes de poner fichas de líder: para cada ' +
    'país y cargo, el titular vigente según Wikidata (con fecha de inicio y otros vigentes), su retrato, la licencia y si se ' +
    'puede usar. Wikidata puede ir atrasado: lo que no cuadre con la actualidad, confírmalo con el usuario.',
  inputSchema: {paises: z.array(z.string()).min(1).max(12), cargo: z.enum(['jefe-estado', 'jefe-gobierno', 'ambos']).default('ambos')},
}, async ({paises, cargo}) => {
  const cargos = cargo === 'ambos' ? ['jefe-estado', 'jefe-gobierno'] : [cargo];
  const filas = [];
  const imagenes = [];
  for (const q of paises) {
    let iso;
    try {
      iso = resolverIso(q).iso;
    } catch (e) {
      filas.push(`| ${q} | — | ${e.message} | | | |`);
      continue;
    }
    let anterior = null;
    for (const c of cargos) {
      const r = await pedirRetrato({pais: iso, cargo: c, ancho: 250, licencias: 'todas'});
      if (!r.ok) {
        filas.push(`| ${iso} | ${CARGO[c]} | ${r.error} | | | |`);
        continue;
      }
      // Donde el jefe de Estado es también el de Gobierno (EE. UU.), una sola fila.
      if (anterior === r.qid) {
        filas[filas.length - 1] = filas[filas.length - 1].replace(/^\| (\w+) \| ([^|]+) \|/, `| $1 | $2 y ${CARGO[c]} |`);
        continue;
      }
      anterior = r.qid;
      const uso = r.permitida ? 'sí' : `no (${r.clase})`;
      filas.push(`| ${iso} | ${CARGO[c]} | ${r.nombre} (${r.qid})${r.desde ? ` desde ${String(r.desde).slice(1, 11)}` : ''}` +
        `${r.otros?.length ? `; otros vigentes: ${r.otros.join(', ')}` : ''} | ${r.licencia} | ${uso} | ${r.fuente ?? ''} |`);
      const [cab, datos] = String(r.dataUrl ?? '').split(',');
      if (datos) {
        imagenes.push({type: 'image', data: datos, mimeType: cab.slice(5, cab.indexOf(';')) || 'image/jpeg'},
          {type: 'text', text: `↑ ${iso} · ${CARGO[c]}: ${r.nombre} · ${r.licencia}${r.autor ? ` · ${r.autor}` : ''}`});
      }
    }
  }
  const tabla = ['| País | Cargo | Titular (Wikidata) | Licencia del retrato | ¿Se puede usar? | Archivo |', '|---|---|---|---|---|---|', ...filas]
    .join('\n');
  return {content: [{type: 'text', text: `${tabla}\n\nRevisa cada titular contra la actualidad: Wikidata puede ir atrasado.`}, ...imagenes]};
});

// ── Personajes (public/data/personajes.json, scripts/personajes/catalogo.mjs) ─────────────────────────────
// Líderes de 1900 a hoy de Wikidata (CC0) con retratos de Wikimedia Commons de licencia libre comprobada uno a uno.
let catalogoPersonajes = null;
const personajes = () => (catalogoPersonajes ??= JSON.parse(readFileSync(join(RAIZ, 'public', 'data', 'personajes.json'), 'utf8')));
const resumenPersonaje = (x) => {
  const d = datosTarjeta(x);
  return {qid: x.qid, nombre: x.nombre, cargo: d.cargo, anios: d.anios, pais: d.pais,
    retrato: d.retrato ? {licencia: d.retrato.licencia, autor: d.retrato.autor, pagina: d.retrato.pagina} : 'silueta (sin foto libre)'};
};

servidor.registerTool('buscar_personaje', {
  title: 'Buscar personaje', description: 'Busca líderes (jefes de Estado y de Gobierno de los países principales, 1900–hoy) en el ' +
    'catálogo de Wikidata: nombre, cargo, años, país (ISO-3), Q-id y el retrato de Wikimedia Commons con su licencia libre (o ' +
    'silueta si no la hay). Con anio, el mandato de ese año; con pais, solo de ese país.',
  inputSchema: {consulta: z.string().min(2), pais: z.string().optional(), anio: z.number().int().optional(),
    limite: z.number().int().min(1).max(30).default(8)},
}, async ({consulta, pais, anio, limite}) => {
  const r = buscarPersonajes(personajes().personas, consulta, {pais: pais ?? null, anio: anio ?? null, limite});
  return texto(r.length ? r.map(resumenPersonaje) : `Nadie con «${consulta}» en el catálogo.`);
});

servidor.registerTool('anadir_personaje', {
  title: 'Añadir personaje', description: 'Pone la tarjeta animada de un líder del catálogo (retrato libre de Commons o silueta, ' +
    'nombre, cargo, años y bandera), anclada a su capital, a un lugar o a unas coordenadas, con entrada y salida dinámicas. ' +
    'Vive solo en los tramos del guion que lo tratan (desde/hasta; por defecto, hasta el corte siguiente). El crédito de la foto ' +
    'va a la línea de fuente. Nunca se usa una foto sin licencia libre ni generada.',
  inputSchema: {consulta: z.string().optional().describe('Nombre («Churchill») o Q-id'), qid: z.string().optional(),
    anio: z.number().int().optional(), pais: z.string().optional().describe('ISO-3 del mandato y la bandera'),
    cargo: z.string().optional(), anios: z.string().optional(), lugar: z.string().optional(), en: z.array(z.number()).length(2).optional(),
    lado: z.enum(['auto', 'izquierda', 'derecha']).default('auto'), desde: z.number().default(0), hasta: z.number().nullable().optional(),
    color: z.string().optional()},
}, async (a) => {
  const cat = personajes();
  const x = a.qid ? cat.personas.find((q) => q.qid === a.qid)
    : buscarPersonajes(cat.personas, a.consulta ?? '', {pais: a.pais ?? null, anio: a.anio ?? null, limite: 1})[0];
  if (!x) return texto(`No encuentro «${a.qid ?? a.consulta}» en el catálogo de personajes (buscar_personaje).`);
  const d = datosTarjeta(x, {pais: a.pais ?? null, cargo: a.cargo ?? null, anios: a.anios ?? null, anio: a.anio ?? null});
  const p = await proyectoActual();
  let en = a.en;
  if (!en && a.lugar) en = resolverLugar(a.lugar).centro;
  if (!en && d.pais && cat.capitales?.[d.pais]) en = cat.capitales[d.pais].en;
  let imagen;
  const avisos = [];
  const url = urlRetrato(x, 500);
  if (url) {
    try {
      imagen = await fotoCommonsDataUrl(url);
    } catch (err) {
      avisos.push(`No se pudo bajar el retrato (${err.message}): sale la silueta neutra.`);
    }
  } else avisos.push(`${x.nombre} no tiene retrato con licencia libre en Commons: sale la silueta neutra.`);
  const e = {tipo: 'personaje', nombre: x.nombre, persona: d.persona, personaEn: nombreEnIngles(x), cargo: d.cargo, anios: d.anios, pais: d.pais ?? undefined,
    qid: x.qid, lado: a.lado, desde: a.desde, ...(a.hasta !== undefined ? {hasta: a.hasta} : {hasta: finDelPlano(p.camara, a.desde) ?? null}),
    ...(en ? {en} : {}), ...(imagen ? {imagen, credito: d.credito} : {}), ...(a.color ? {color: a.color} : {})};
  const r = await anadir(p, [e]);
  if (imagen) anadirCreditos(p, [d.credito]);
  await cargar(p);
  r.avisos.push(...avisos);
  if (imagen) r.creditos.push(d.credito);
  return respuestaElementos(r, p);
});

servidor.registerTool('editar_elemento', {
  title: 'Editar elemento', description: 'Cambia campos de un elemento por id (por ejemplo color, desde, hasta, texto, direccion, alturaKm).',
  inputSchema: {id: z.string(), cambios: z.record(z.any())},
}, async ({id, cambios}) => {
  const p = await proyectoActual();
  const e = p.elementos.find((x) => x.id === id);
  if (!e) throw new Error(`No hay elemento con id ${id}`);
  if (cambios.color) cambios.color = color(cambios.color, e.color);
  // Lugares por nombre también al editar (puntos o lugares de una ruta o tráfico).
  if (Array.isArray(cambios.lugares)) {
    cambios.puntos = cambios.lugares.map((q) => (Array.isArray(q) ? q : resolverLugar(q).centro));
    delete cambios.lugares;
  }
  Object.assign(e, cambios);
  await cargar(p);
  const avisos = avisosMar([e]);
  return texto(avisos.length ? {...e, avisos} : e);
});

/**
 * Corrección automática de la vida por guion y de la lectura real (servidor/vida-guion.mjs y servidor/legibilidad.mjs):
 * recorta a los planos que los nombran los elementos persistentes sin motivo y ajusta los textos que no se dejan leer.
 * Cambia p.elementos y devuelve las líneas de lo hecho.
 */
const corregirVidas = (p) => {
  const v = recortarVidas(p, {nuevoId: () => randomUUID().slice(0, 8)});
  p.elementos = v.elementos;
  const l = ajustarLectura(p, {aceptar: sinFallosNuevos(revisarProyecto, p)});
  p.elementos = l.elementos;
  // Reel: al recortar vidas cambia lo resaltado en cada plano; se vuelve a encuadrar la zona (regla 12, por su centroide
  // de área), como los reels de 90 s (pulido 9:16: la plantilla reel-90 fallaba en la galería tras recortar_vidas).
  let encuadres = 0;
  if (esFormatoReel(p.ancho, p.alto) && p.camara?.length) {
    const camara = structuredClone(p.camara);
    encuadres = acercarRegiones({...p, camara}, puntoPais);
    if (encuadres) p.camara = camara;
  }
  const tramo = ([a, b]) => `${a}–${b ?? 'fin'} s`;
  return [...(encuadres ? [`Regla 12: ${encuadres} plano(s) reencuadrado(s) para centrar la zona resaltada`] : []), ...v.cambios.map((c) => `«${c.nombre}»: ${tramo(c.antes)} → ${c.despues.map(tramo).join(' y ')} (los planos que lo nombran)`),
    // Un texto que no se deja leer en ningún sitio se retira (despues null, legibilidad.mjs): se dice, no se rompe la lista.
    ...l.cambios.map((c) => c.despues == null ? `«${c.texto}»: ${tramo(c.antes)} → retirado (no se deja leer 3 s sin pisar otro texto)`
      : `«${c.texto}»: ${tramo(c.antes)} → ${tramo(c.despues)} (para que dé tiempo a leerlo)`)];
};

servidor.registerTool('recortar_vidas', {
  title: 'Vida por guion', description: 'Corrección automática del paso de revisión (úsala cuando revisar_proyecto dé «Vida:» o ' +
    '«se lee … de los … s»): cada país, rótulo, ruta, zona, ficha, pin o capa que se queda todo el vídeo (o > 60 %) sin que la ' +
    'narración de esos planos lo nombre se recorta a los planos que lo nombran (+ su tiempo de lectura), y cada texto que los ' +
    'cortes o el cuadro dejan sin leer se alarga hasta el corte siguiente, se adelanta al inicio de su plano o pasa al plano ' +
    'donde se ve. narracion: [{desde, hasta, texto}] (la locución o lo que cuenta cada tramo) se guarda en el proyecto y es lo ' +
    'que manda. protagonistas: ids o nombres de lo que el guion declara protagonista de toda la pieza (se queda entero, "fijo").',
  inputSchema: {narracion: z.array(z.object({desde: z.number(), hasta: z.number(), texto: z.string()})).optional(),
    protagonistas: z.array(z.string()).default([])},
}, async ({narracion, protagonistas}) => {
  const p = await proyectoActual();
  if (narracion?.length) p.narracion = narracion;
  const prot = new Set(protagonistas.map(normalizarNombre));
  for (const e of p.elementos) if ([e.id, e.iso, e.nombre, e.texto].some((k) => k && prot.has(normalizarNombre(k)))) e.fijo = true;
  const hecho = corregirVidas(p);
  await cargar(p);
  const quedan = [...elementosPersistentes(p).map((x) => x.mensaje), ...revisarLegibilidad(p).map((x) => x.mensaje)];
  return texto({cambios: hecho.length ? hecho : ['Nada que recortar.'], ...(quedan.length ? {quedan} : {})});
});

servidor.registerTool('subtitulos', {
  title: 'Subtítulos', description: 'Subtítulos .srt y .vtt del proyecto abierto, sincronizados con los planos: salen de la ' +
    'narración del guion (narracion [{desde, hasta, texto}], la de recortar_vidas o la plantilla de reel) o, sin ella, de los ' +
    'títulos y cartelas con sus tiempos. Reglas: líneas ≤ 42 caracteres, ≤ 2 líneas, ≥ 1 s, sin solapes; un borde a < 0,3 s de ' +
    'un corte se lleva al corte. En el idioma del proyecto (opciones.idioma; si es inglés, el .vtt va con Language: en). ' +
    'quemar=true los deja en el proyecto y el próximo exportar_video los pinta en el vídeo (placa negra legible; en 9:16 en la ' +
    'franja libre bajo la leyenda y por encima de la interfaz de la app; en 16:9 abajo en el centro, sin tapar leyendas ni ' +
    'fuente; si hay un título abajo, suben). quemar=false los quita del vídeo. Los archivos van a la carpeta de salidas ' +
    '(Subtítulos/<nombre>.srt y .vtt) o junto a `video` si se da la ruta de un .mp4 ya exportado.',
  inputSchema: {quemar: z.boolean().default(false), video: z.string().optional().describe('ruta de un .mp4 exportado: los ' +
    'archivos se guardan a su lado con su mismo nombre (como los recoge un reproductor)')},
}, async ({quemar, video}) => {
  const p = await proyectoActual();
  const r = subtitularProyecto(p, {quemar});
  if (!r.cues.length) return texto({hecho: false, que_hacer: r.idioma === 'en' ? 'The project has no narration or on-screen ' +
    'text: add narracion (recortar_vidas) first.' : 'El proyecto no tiene narración ni textos: pon antes la narración (recortar_vidas).'});
  const base = video ? join(dirname(resolve(video)), basename(video).replace(/\.[^.]+$/, ''))
    : join(rutaSalidas(), 'Subtítulos', nombreValido(p.nombre));
  mkdirSync(dirname(base), {recursive: true});
  writeFileSync(base + '.srt', r.srt);
  writeFileSync(base + '.vtt', r.vtt);
  if (quemar || p.subtitulos) await cargar(r.proyecto);
  return texto({hecho: true, idioma: r.idioma, subtitulos: r.cues.length, srt: base + '.srt', vtt: base + '.vtt',
    quemados: Boolean(r.proyecto.subtitulos), ...(r.avisos.length ? {avisos: r.avisos} : {}),
    muestra: r.cues.slice(0, 3).map((c) => `${c.desde}–${c.hasta} s: ${c.lineas.join(' / ')}`)});
});

servidor.registerTool('borrar_elementos', {
  title: 'Borrar elementos', description: 'Borra elementos por id. Con todos=true vacía el proyecto (la cámara se conserva).',
  inputSchema: {ids: z.array(z.string()).default([]), todos: z.boolean().default(false)},
}, async ({ids, todos}) => {
  const p = await proyectoActual();
  p.elementos = todos ? [] : p.elementos.filter((e) => !ids.includes(e.id));
  await cargar(p);
  return texto({quedan: p.elementos.length});
});

// Tope de revisiones antes de exportar: cada fotograma suelto cuesta tiempo y el equipo (director, verificador, control
// de calidad) los repetía: 16 min de edición en Colombia. La revisión de verdad es revisar_video sobre el vídeo entero.
// Este servidor vive lo que dura un encargo del chat, así que el contador es por encargo; exportar lo pone a cero.
// Modo rápido (el usuario lo pide en el chat: «rápido», «borrador»…): el chat arranca este conector con EE_MODO_RAPIDO=1.
// Una sola versión y menos fotogramas sueltos; la revisión del proyecto y la del vídeo entero siguen siendo obligatorias.
const RAPIDO = process.env.EE_MODO_RAPIDO === '1';
// En modo rápido, una 2.ª versión solo si la revisión ve un defecto visible (Bab el-Mandeb, 16-10: con una sola versión
// se entregó un título tapado y dos rótulos cortados que el propio chat había visto).
const MAX_VERSIONES = Number(process.env.EE_MAX_VERSIONES) || (RAPIDO ? 2 : 3);
// Una versión que ya cumple no se repite (Guatemala y Belice, 15-10: la versión 2 salió limpia en el control automático
// y aun así se hizo una 3.ª por dos encuadres mejorables: 20 min de render para un retoque). Desde la 2.ª, con nota de
// dirección ≥ NOTA_ENTREGA, sin fallos automáticos y sin defectos visibles (gravedad 3) del director, se entrega.
const NOTA_ENTREGA = Number(process.env.EE_NOTA_ENTREGA) || 8;
let cumple = null; // {version, total} cuando la última versión revisada ya se puede entregar
let versiones = 0;
let revisada = new Set(); // páginas de revisar_video vistas de la última versión
// Ciclo de versiones (Guatemala y Belice, 15-10: tres versiones que apenas mejoraban). Al terminar de revisar una versión,
// revisar_video fija sus 3 problemas de dirección más graves (los del director, que ve los fotogramas, y los de
// evaluarDireccion) como «deberes» de la siguiente; exportar_video no lanza la siguiente sin haber mirado con vista_previa
// el segundo exacto de cada uno y sin que los automáticos hayan bajado (o una justificación que irá al informe).
const direccionPorVersion = []; // [{version, total, puntuacion, deberes}]
let deberes = []; // los 3 problemas a resolver en la próxima versión
let problemasDirector = null; // los que el director da en revisar_video({problemas}) para la versión revisada
let vistasDesdeExport = []; // segundos mirados con vista_previa desde la última exportación
let revisionCompleta = false; // ¿se vieron todas las páginas de revisar_video de la última versión?
const justificaciones = []; // deberes que el director decidió no corregir, con su motivo (para el informe)
let antesDeExportar = null; // estado de la revisión antes del último exportar_video (si su render falla, se recupera)
/** Estado de cada deber de la versión anterior frente a la evaluación actual. */
const estadoDeberes = (previos, ev) => previos.map((d) => {
  if (d.director) return {...d, estado: 'compruébalo en el fotograma de ese segundo de la versión nueva'};
  const ahora = ev.problemas.find((x) => x.clave === d.clave);
  return {...d, estado: !ahora ? 'resuelto' : ahora.n < d.n ? `mejorado (${d.n} → ${ahora.n})` : 'SIN CORREGIR'};
});
const TOPE = {vista: Number(process.env.EE_TOPE_VISTAS) || (RAPIDO ? 3 : 6), hoja: Number(process.env.EE_TOPE_HOJAS) || (RAPIDO ? 1 : 2)};
const usadas = {vista: 0, hoja: 0};
const topeAlcanzado = (tipo) => {
  if (usadas[tipo] >= TOPE[tipo]) return texto(`Tope alcanzado: ya hay ${TOPE[tipo]} ${tipo === 'vista' ? 'vistas previas' : 'hojas de contactos'} ` +
    'antes de exportar. No revises más fotogramas sueltos: llama a revisar_proyecto, exporta con exportar_video y revisa el vídeo ' +
    'entero con revisar_video (todos los fotogramas). Ahí corriges lo que falle.');
  usadas[tipo]++;
  return null;
};

// Cada vista_previa monta un mapa entero (estilo, relieve, teselas) para un solo fotograma: ~60 s sin tarjeta gráfica
// (Guatemala, Suez, Ormuz: dos vistas seguidas, 2 min, porque el editor las hace de una en una). Con «tiempos» se miran
// varios segundos con UN solo mapa (la hoja de contactos del editor, en celdas grandes): montar el mapa se paga una vez.
const esDeber = (t) => deberes.some((d) => d.segundo != null && Math.abs(d.segundo - t) <= 1);
// Límite adaptativo (QA 11-2026: una vista_previa se cortó a los 180 s porque en la misma máquina había otro render que
// se llevaba la CPU). Antes de pedir el fotograma se mira si hay un render en marcha o en cola y si hay tarjeta gráfica:
// con render ×4, sin tarjeta ×2 (tope 25 min, bajo MCP_TOOL_TIMEOUT del chat). Si aun así se pasa, el error dice qué
// pasa y qué hacer, en el idioma del proyecto. EE_LIMITE_VISTA_MS fija la base (pruebas).
const FASES_OCUPADO = new Set(['renderizando', 'preparando', 'reintentando', 'en cola']);
const cargaDelRender = async () => {
  const leer = (ruta) => fetch(`http://127.0.0.1:${PUERTO_WEB}${ruta}`, {cache: 'no-store', signal: AbortSignal.timeout(5000)})
    .then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [c, tj] = await Promise.all([leer('/api/render/cola'), leer('/api/render/tarjeta')]);
  const enMarcha = c?.enMarcha && FASES_OCUPADO.has(c.enMarcha.fase) ? c.enMarcha : null;
  return {ocupado: Boolean(enMarcha || c?.cola?.length), render: enMarcha?.titulo ?? enMarcha?.nombre ?? null,
    hecho: enMarcha?.hecho ?? null, total: enMarcha?.total ?? null, gpu: tj?.gpu ?? null};
};
const ordenVista = async (accion, datos, base) => {
  const carga = await cargaDelRender();
  const limite = limiteAdaptativo(Number(process.env.EE_LIMITE_VISTA_MS) || base, carga);
  try {
    return {r: await orden(accion, datos, limite), carga, limite};
  } catch (e) {
    // Pestaña del editor oculta, minimizada o con la pantalla bloqueada (servidor/vista-oculta.mjs): el navegador no
    // dibuja ahí. Los mismos fotogramas se dibujan en el navegador oculto del render, que no depende de la pestaña.
    if (esPestanaOculta(e)) {
      if (datos?.guardar) {
        throw new Error(idiomaProyecto === 'en'
          ? 'The Electric Eye tab is hidden or minimised, so the browser does not draw there. Use vista_previa to look, or exportar_video for the final file.'
          : 'La pestaña de Electric Eye está oculta o minimizada y el navegador no dibuja ahí. Para mirar usa vista_previa; para el archivo final, exportar_video.');
      }
      const estado = await orden('estado', {}, 20000);
      const r = await vistaEnNavegadorOculto({puertoWeb: PUERTO_WEB, accion, datos, estado, limiteMs: limite});
      return {r, carga, limite};
    }
    if (!/no respondió/.test(String(e?.message))) throw e;
    throw new Error(mensajeVistaCortada(limite, carga, idiomaProyecto));
  }
};
/** Bloques de imagen de la respuesta de una vista: una hoja del editor o varios fotogramas del navegador oculto. */
const imagenesVista = (r) => (r.imagenes?.length ? r.imagenes : [r.imagen]).map((url) => {
  const [cabecera, datos] = String(url).split(',');
  return {type: 'image', data: datos, mimeType: cabecera.includes('png') ? 'image/png' : 'image/jpeg'};
});
const notaOculta = (r) => (!r.oculto ? null : idiomaProyecto === 'en'
  ? 'Drawn in the hidden render browser because the editor tab is hidden or minimised (one image per second, in order).'
  : 'Dibujado en el navegador oculto del render porque la pestaña del editor está oculta o minimizada (una imagen por segundo, en orden).');
/** Nota para el que dirige cuando la vista salió con el ordenador cargado (tardó más de lo normal, y por qué). */
const notaCarga = (carga) => (!carga?.ocupado ? null : idiomaProyecto === 'en'
  ? 'Another render is running on this computer: previews are slower (the limit was extended so they do not cut off).'
  : 'Hay otro render en marcha en este ordenador: las vistas van más lentas (el límite se alarga para que no se corten).');
servidor.registerTool('vista_previa', {
  title: 'Vista previa', description: 'Renderiza el fotograma del segundo t con la calidad final y te devuelve la imagen para revisarla. ' +
    'Para mirar VARIOS segundos (p. ej. los de los deberes de revisar_video) pásalos juntos en "tiempos" (2 a 4): una sola ' +
    'llamada y un solo mapa, mucho más rápido que una vista por segundo. No lances varias vista_previa a la vez: van en fila.',
  inputSchema: {t: z.number().optional(), maxAncho: z.number().default(1280),
    tiempos: z.array(z.number()).min(2).max(4).optional().describe('varios segundos en una sola imagen (cuenta como una vista)')},
}, async ({t, maxAncho, tiempos}) => {
  if (tiempos?.length) {
    // Lote: cuenta como UNA vista; si todos sus segundos son de deberes, no gasta del tope.
    const tope = tiempos.every(esDeber) ? null : topeAlcanzado('vista');
    if (tope) return tope;
    const {r, carga} = await ordenVista('hoja', {tiempos, anchoCelda: Math.max(480, Math.min(960, Math.round(maxAncho * 0.75)))}, 600000);
    vistasDesdeExport.push(...(r.tiempos ?? tiempos).map(Number));
    const nota = [notaCarga(carga), notaOculta(r)].filter(Boolean).join('\n');
    return {content: [
      ...imagenesVista(r),
      {type: 'text', text: `Fotogramas t=${(r.tiempos ?? tiempos).map((x) => `${x}s`).join(', ')}${r.oculto ? '' : ' (por filas, de izquierda a derecha)'}${nota ? `\n${nota}` : ''}`},
    ]};
  }
  // Mirar el segundo de un deber de la versión anterior es obligatorio (exportar_video lo exige): no gasta del tope.
  const obligada = t != null && esDeber(t);
  const tope = obligada ? null : topeAlcanzado('vista');
  if (tope) return tope;
  const {r, carga} = await ordenVista('capturar', {t, maxAncho}, 180000);
  const tVisto = r.t ?? r.tiempos?.[0] ?? t;
  vistasDesdeExport.push(Number(tVisto));
  const nota = [notaCarga(carga), notaOculta(r)].filter(Boolean).join('\n');
  return {content: [
    ...imagenesVista(r),
    {type: 'text', text: `Fotograma t=${tVisto}s${nota ? `\n${nota}` : ''}`},
  ]};
});

servidor.registerTool('ver_encargo', {
  title: 'Ver encargo', description: 'Devuelve, palabra por palabra, lo que pidió el usuario en el chat (todos sus mensajes de esta ' +
    'conversación, con fecha). El verificador y el control de calidad lo usan para comprobar que la pieza resuelve el encargo.',
}, async () => {
  try {
    return texto(JSON.parse(readFileSync(join(tmpdir(), 'electric-eye', 'encargo.json'), 'utf8')));
  } catch {
    return texto('No hay encargo guardado: el usuario no ha escrito en el chat de Electric Eye en esta sesión.');
  }
});

servidor.registerTool('hoja_de_contactos', {
  title: 'Hoja de contactos', description: 'Renderiza varios fotogramas repartidos por la pieza (o los segundos que pidas) en una ' +
    'sola imagen, con el segundo de cada uno. Es la herramienta del control de calidad: ver la pieza entera de un vistazo. ' +
    'Antes de la primera exportación, UNA hoja (un fotograma por plano) cuesta lo que una o dos vistas sueltas y enseña todo.',
  inputSchema: {n: z.number().int().min(2).max(9).default(6), tiempos: z.array(z.number()).optional()},
}, async ({n, tiempos}) => {
  const tope = topeAlcanzado('hoja');
  if (tope) return tope;
  const {r} = await ordenVista('hoja', {n, tiempos, anchoCelda: 560}, 1200000);
  const nota = notaOculta(r);
  return {content: [
    ...imagenesVista(r),
    {type: 'text', text: `Hoja de contactos: ${r.tiempos.map((x) => `${x} s`).join(', ')}${nota ? `\n${nota}` : ''}`},
  ]};
});

servidor.registerTool('exportar_png', {
  title: 'Exportar PNG', description: 'Guarda en disco el fotograma del segundo t a resolución final.',
  inputSchema: {t: z.number().optional()},
}, async ({t}) => {
  const {r} = await ordenVista('capturar', {t, guardar: true, maxAncho: 640}, 180000);
  return texto({ruta: r.ruta});
});

servidor.registerTool('exportar_video', {
  title: 'Exportar vídeo', description: 'Lanza el render del vídeo completo en segundo plano (navegador oculto: el usuario puede cerrar la pestaña) y responde al momento, con el tiempo estimado (estimado.texto). Llama antes a revisar_proyecto (sin fallos) y a estimar_render. Después, esperar_render: vuelve sola cuando el vídeo está listo (con su ruta). Versión 2 y 3: solo se lanza si atacas los 3 problemas que dejó revisar_video (deberes) y miraste antes su segundo con vista_previa; si uno no tiene arreglo, pasa "justificacion".',
  inputSchema: {justificacion: z.string().optional().describe('solo versión 2 o 3: por qué un problema de los "deberes" no se ' +
    'corrige (p. ej. «no hay dato con fuente del área»); va al informe del usuario'),
  borrador: z.boolean().optional().describe('true: borrador rápido para revisar (720p, ≤ 30 fps, sin desenfoque de movimiento ni ' +
    'supermuestreo; varias veces más rápido). No cuenta como versión. Solo si el usuario lo pide o estimar_render lo sugiere.')},
}, async ({justificacion, borrador} = {}) => {
  // Borrador rápido: no es una versión entregable (no cuenta para el máximo ni pide revisión), solo una vista del ritmo.
  // Sin tarjeta gráfica el aviso va arriba en la respuesta (no solo dentro de estimado): la cifra de horas no se pierde.
  const conAvisoGpu = (r) => (r?.estimado?.aviso_gpu ? {aviso_gpu: r.estimado.aviso_gpu, tiempo_estimado: r.estimado.texto} : {});
  if (borrador) {
    const rb = await orden('exportar_video', {borrador: true});
    return texto({...rb, ...conAvisoGpu(rb), borrador: true,
      nota: 'Borrador rápido (720p, sin desenfoque ni supermuestreo): sirve para revisar; el vídeo final se exporta aparte.'});
  }
  // Máximo 3 versiones por encargo: la 1.ª y hasta 2 corregidas tras revisar sus fotogramas. Ni bucles eternos ni
  // entregas sin revisar.
  // Un render que falló (o se canceló) no es una versión: no hay vídeo que revisar, y revisar_video decía «exporta
  // primero» mientras esto exigía revisarlo: el chat se quedaba sin salida. Se devuelve la versión y el estado de antes.
  if (versiones > 0 && !revisionCompleta) {
    const est = await orden('estado_exportacion').catch(() => null);
    if (est?.fase === 'renderizando') {
      return texto({exportado: false, version: `${versiones} de ${MAX_VERSIONES} (aún renderizándose)`, que_hacer: 'Espera: consulta ' +
        'esperar_render hasta la fase "listo" y revísala con revisar_video antes de exportar otra.'});
    }
    // Solo si lo que falló es esa versión: un borrador rápido lanzado después (exportar_video({borrador})) es el último
    // trabajo y su error no deshace la versión, que sí tiene vídeo.
    if (est?.fase === 'error' && !est.borrador && antesDeExportar) {
      versiones--;
      ({revisionCompleta, problemasDirector, vistasDesdeExport} = antesDeExportar);
      antesDeExportar = null;
    }
  }
  if (versiones >= MAX_VERSIONES) return texto(`Ya hay ${MAX_VERSIONES} ${MAX_VERSIONES === 1 ? 'versión' : 'versiones'} de esta pieza${RAPIDO ? ' (modo rápido)' : ''}: no exportes más. Entrega la ` +
    'mejor al usuario y dile en el informe qué queda sin corregir.');
  // La última versión revisada ya cumple (nota ≥ NOTA_ENTREGA, sin fallos automáticos ni defectos visibles): otra versión
  // solo retocaría detalles a costa de un render entero. Si de verdad viste un defecto, va como problema de gravedad 3.
  if (cumple && cumple.version === versiones && revisionCompleta) {
    return texto({exportado: false, version: `${versiones + 1} de ${MAX_VERSIONES} (no lanzada)`, que_hacer: `La versión ${versiones} ` +
      `ya cumple (dirección ${cumple.total}/10, sin fallos automáticos ni defectos visibles): entrégala con el informe. Si viste un ` +
      'defecto visible (rótulo cortado o pisado, texto ilegible, dato erróneo, encuadre vacío, salto), llama a revisar_video({problemas}) ' +
      'con él en gravedad 3 y entonces exporta la corrección.'});
  }
  // Versión 2 o 3: tiene que atacar los 3 problemas que dejó la revisión de la anterior (Guatemala y Belice: tres versiones
  // casi iguales, cada una retocando detalles). Se exige mirar su segundo exacto y que los automáticos hayan bajado.
  if (versiones > 0 && (!revisionCompleta || problemasDirector === null) && !justificacion) {
    return texto({exportado: false, version: `${versiones + 1} de ${MAX_VERSIONES} (no lanzada)`, que_hacer: `Revisa entera la versión ` +
      `${versiones} con revisar_video (todas las páginas y luego {problemas}) antes de exportar otra: la nueva tiene que corregir lo que veas.`});
  }
  if (versiones > 0 && deberes.length) {
    const sinMirar = [...new Set(deberes.filter((d) => d.segundo != null && !vistasDesdeExport.some((t) => Math.abs(t - d.segundo) <= 1))
      .map((d) => d.segundo))];
    // Sin el render nuevo no hay medida de rótulos tapados: la legibilidad aquí solo cuenta lo que ve revisar_proyecto.
    const ev = evaluarDireccion(await proyectoActual(), {plan: planEscrito});
    const igual = estadoDeberes(deberes.filter((d) => !d.director), ev).filter((d) => d.estado === 'SIN CORREGIR');
    if (sinMirar.length || (igual.length && !justificacion)) {
      return texto({exportado: false, version: `${versiones + 1} de ${MAX_VERSIONES} (no lanzada)`,
        ...(sinMirar.length ? {mira_antes: `vista_previa en los segundos ${sinMirar.join(', ')}: comprueba en el fotograma que el ` +
          'problema de ese segundo ya no está.'} : {}),
        ...(igual.length ? {sin_corregir: igual.map((d) => `${d.problema} → ${d.cambio}`),
          que_hacer: 'Corrígelos en el proyecto (revisar_proyecto te da la puntuación) o, si de verdad no se puede (falta un dato ' +
            'con fuente), vuelve a llamar a exportar_video con "justificacion".'} : {}),
        puntuacion_ahora: ev.total, antes: direccionPorVersion.find((x) => x.version === versiones)?.total ?? null});
    }
    if (justificacion && igual.length) justificaciones.push(`v${versiones + 1}: ${igual.map((d) => d.problema).join('; ')} — ${justificacion}`);
  }
  const r = await orden('exportar_video');
  // El editor no lanza otro render si ya hay uno en marcha: devuelve ese. Si es un borrador, la versión no se ha lanzado
  // (contarla dejaba revisar_video revisando el borrador como si fuera la versión y gastaba una de las 3).
  if (r?.borrador) {
    return texto({exportado: false, version: `${versiones + 1} de ${MAX_VERSIONES} (no lanzada)`, que_hacer: 'Hay un borrador ' +
      'renderizándose: espera con esperar_render a que termine y vuelve a llamar a exportar_video.'});
  }
  antesDeExportar = {revisionCompleta, problemasDirector, vistasDesdeExport};
  versiones++;
  revisada = new Set();
  problemasDirector = null;
  vistasDesdeExport = [];
  revisionCompleta = false;
  usadas.vista = 0; // tras exportar, unas pocas vistas para comprobar las correcciones
  usadas.hoja = 0;
  return texto({...r, ...conAvisoGpu(r), version: `${versiones} de ${MAX_VERSIONES}`, despues: 'Llama a esperar_render (vuelve sola al terminar) y ' +
    'después revisar_video página a página (todas). Si ves fallos y quedan versiones, corrige y exporta otra; si no, entrega.'});
});

servidor.registerTool('estimar_render', {
  title: 'Estimar tiempo de render', description: 'ANTES de exportar_video: cuánto tardará el vídeo en este ordenador (medido en renders anteriores, y sabiendo ya si hay tarjeta gráfica: gpu false = por software, horas; aviso_gpu lo explica) y, si pasa de 15 min, qué cambiar para abaratarlo (fps, resolución, supermuestreo). Si es largo, aplica esas sugerencias y lanza igualmente: nunca esperes confirmación del usuario.',
}, async () => {
  const p = await proyectoActual();
  const r = await fetch(`http://127.0.0.1:${PUERTO_WEB}/api/render/estimar`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({proyecto: p})});
  return texto(await r.json());
});

// Revisión del proyecto ANTES de exportar: fallos de claridad que se ven sin renderizar (datos sin unidad, piezas que se
// pisan, rótulos que se tapan). El chat los corrige solo; el usuario no debería verlos nunca.
const distKm = (a, b) => {
  const r = Math.PI / 180;
  const x = (b[0] - a[0]) * r * Math.cos(((a[1] + b[1]) / 2) * r);
  const y = (b[1] - a[1]) * r;
  return 6371 * Math.hypot(x, y);
};
const coinciden = (a, b) => (a.desde ?? 0) < (b.hasta ?? Infinity) && (b.desde ?? 0) < (a.hasta ?? Infinity);

/** Zoom de la cámara en el segundo t (interpolación lineal entre keyframes). */
const zoomEn = (p, t) => {
  const k = [...(p.camara ?? [])].sort((x, y) => x.t - y.t);
  if (!k.length) return 5;
  if (t <= k[0].t) return k[0].zoom;
  for (let i = 1; i < k.length; i++) {
    if (t <= k[i].t) {
      const f = (t - k[i - 1].t) / Math.max(1e-6, k[i].t - k[i - 1].t);
      return k[i - 1].zoom + (k[i].zoom - k[i - 1].zoom) * f;
    }
  }
  return k[k.length - 1].zoom;
};
/** Caja aproximada de un rótulo en px CSS (ancho, alto). Pin: etiqueta encima del punto. */
const cajaRotulo = (e) => {
  const txt = String(e.texto ?? e.nombre ?? '');
  const tam = e.tipo === 'texto' ? Math.max(16, e.tamano ?? 18) : 15;
  // Anchura en em con el espaciado entre letras; el texto parte líneas a 14 em (text-max-width de mm-textos).
  const emLetra = (e.tipo === 'texto' ? 0.66 : 0.62) + (e.tipo === 'texto' ? (e.espaciado ?? 0.06) : 0);
  const lineas = txt.split('\n').flatMap((l) => {
    const em = l.length * emLetra;
    if (e.tipo !== 'texto' || em <= 14) return [em];
    const n = Math.ceil(em / 14);
    return Array(n).fill(em / n);
  });
  const em = Math.max(...lineas, 1);
  return {ancho: em * tam + 12, alto: lineas.length * tam * 1.25 + 8, subir: e.tipo === 'pin' ? tam * 1.6 : 0};
};
/** Punto y nombre del rótulo automático de una entidad de época (el primero, si tiene dos), o null. */
const rotuloEpoca = (id, anio) => {
  try {
    const fc = leerHistorico(`mundo_${anioConDatos(anio)}.geojson`);
    const ids = new Set(fc.features.filter((x) => !x.properties?.tipo && esDe(x.properties, id)).map((x) => x.properties.id));
    const f = fc.features.find((x) => x.properties?.tipo === 'rotulo' && ids.has(x.properties.id));
    const claves = fc.features.filter((x) => !x.properties?.tipo && ids.has(x.properties.id)).flatMap((x) => [x.properties.id, x.properties.es, x.properties.en]);
    return f ? {nombre: f.properties.nombre, en: f.geometry.coordinates, zoomMin: f.properties.min_label ?? 0, claves} : null;
  } catch {
    return null;
  }
};
/** ¿Se pisan dos rótulos en algún momento en que coinciden? Devuelve el primero (con el zoom), o null. */
const rotulosChocan = (p, a, b, zoomMin = -Infinity, holgura = [0.9, 0.75]) => {
  const desde = Math.max(a.desde ?? 0, b.desde ?? 0);
  const hasta = Math.min(a.hasta ?? p.duracion ?? 60, b.hasta ?? p.duracion ?? 60);
  const [ca, cb] = [cajaRotulo(a), cajaRotulo(b)];
  const lat = (a.en[1] + b.en[1]) / 2;
  for (let t = desde; t <= hasta + 1e-6; t += 0.5) {
    const z = zoomEn(p, t);
    if (z < zoomMin) continue; // el rótulo aún no sale a ese zoom (min_label)
    // km por px CSS en el lienzo de referencia (teselas de 512 px).
    const kmPx = (40075 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** z);
    const dx = Math.abs(a.en[0] - b.en[0]) * 111.32 * Math.cos((lat * Math.PI) / 180) / kmPx;
    // Con la cámara inclinada (~55°) lo vertical se acorta: ×0,6.
    // y de pantalla hacia abajo; la etiqueta del pin va «subir» px por encima de su punto.
    const dy = Math.abs(-(a.en[1] - b.en[1]) * 111.32 / kmPx * 0.6 - ca.subir + cb.subir);
    // Margen: solo solapes claros (cajas aproximadas; mejor callar un roce que mandar a corregir lo que se lee).
    if (dx < holgura[0] * (ca.ancho + cb.ancho) / 2 && dy < holgura[1] * (ca.alto + cb.alto) / 2) {
      const mover = Math.round(((ca.alto + cb.alto) / 2 / 0.6) * kmPx + 20);
      return {t: Math.round(t * 10) / 10, zoom: Math.round(z * 10) / 10, mover};
    }
  }
  return null;
};

/**
 * Nota (no bloquea): un texto de la pieza encima del nombre automático de una entidad de época que la pieza resalta.
 * El editor apaga ese nombre mientras el texto lo pisa (capas.ts, rotulosAlBorde): no se pisan, pero la entidad se queda
 * sin nombre ese rato. revisar_proyecto lo da aparte («rotulos») para que se decida si mover el texto.
 */
export const rotulosEpocaTapados = (p) => {
  const notas = [];
  const els = (p.elementos ?? []).filter((e) => !e.oculto);
  // Un texto de la pieza encima del nombre automático de una entidad de época que la pieza resalta («CONGRESO DE VIENA»
  // sobre REINO DE LAS DOS SICILIAS, «TRAJANO» sobre ITALIA; épocas, 20-10): el editor apaga ese nombre mientras el
  // texto lo pisa y la entidad se queda sin nombre. Se mide igual que dos rótulos (rotulosChocan), con el punto de rótulo
  // de la época (public/data/historico) y la letra del atlas.
  const ocultos = new Set((p.opciones?.ocultarRotulos ?? []).map(String));
  for (const e of els.filter((x) => x.tipo === 'pais' && x.epoca != null && !ocultos.has(x.iso))) {
    const r = rotuloEpoca(e.iso, e.epoca);
    if (!r || r.claves.some((k) => ocultos.has(k))) continue;
    const nombre = {tipo: 'texto', texto: String(r.nombre).toUpperCase(), tamano: 20, espaciado: 0.15, en: r.en, desde: e.desde, hasta: e.hasta};
    const sinAcento = (t) => limpiar(t).replace(/\s+/g, ' ');
    for (const x of els.filter((q) => q.tipo === 'texto' && Array.isArray(q.en) && String(q.texto ?? '').trim() && coinciden(q, e))) {
      // Un texto que nombra a la propia entidad («Polonia renace» sobre POLONIA) ocupa su lugar a propósito.
      if ([r.nombre, ...r.claves].some((k) => k && sinAcento(x.texto).includes(sinAcento(k)))) continue;
      // Hasta 0,1 s antes de que acabe: en su último instante ya ha cortado el plano (otro zoom) y el texto se ha ido.
      // Solo choques francos (centros a menos de la mitad de las cajas): un roce lo resuelve el editor apagando el nombre.
      const choque = rotulosChocan(p, {...x, hasta: (x.hasta ?? p.duracion ?? 60) - 0.1}, nombre, r.zoomMin, [0.5, 0.5]);
      if (choque) {
        notas.push(`«${x.texto}» tapa el nombre de «${r.nombre}» hacia el segundo ${choque.t} (zoom ${choque.zoom}): el nombre se ` +
          `apaga mientras dure el texto. Mueve el texto (≈ ${choque.mover} km) o que no coincidan en el tiempo.`);
      }
    }
  }
  return notas;
};

export const revisarProyecto = (p, ajustesHitos = null) => {
  const fallos = [];
  const els = (p.elementos ?? []).filter((e) => !e.oculto);
  // Hitos que el editor ha encontrado en OSM en otro sitio (src/hitos-ajuste.ts): un pin que sigue en el punto del
  // catálogo cae fuera del edificio.
  for (const a of ajustesHitos?.ajustados ?? []) {
    if (!(a.metros >= 40)) continue;
    for (const e of els) {
      if (e.tipo !== 'pin' || !Array.isArray(e.en)) continue;
      if (metrosEntre(e.en, a.catalogo) < 40 && metrosEntre(e.en, a.osm) > 40) {
        fallos.push(`«${e.nombre ?? e.texto ?? 'pin'}»: está en el punto del catálogo de ${a.nombre}, pero en OpenStreetMap ` +
          `está a ${a.metros} m (${a.por}): muévelo a [${a.osm.map((x) => +x.toFixed(6)).join(', ')}] con editar_elemento.`);
      }
    }
  }
  // Plano de detalle (src/plano-detalle.ts): el rótulo 3D del holograma se ve desde que acaba la bajada (+0,5 s de
  // encendido) hasta que empieza la vuelta; ese tramo debe dar su tiempo de lectura (docs/APRENDIZAJES.md, regla 3).
  for (const e of els) {
    if (e.tipo !== 'detalle' || !(e.modo === 'holograma' || ((e.modo === 'rayosx') && e.parte))) continue;
    const texto = e.rotulo || e.parte || 'motores';
    const fin = e.hasta ?? p.duracion ?? 0;
    const vuelve = e.hasta != null && e.hasta < (p.duracion ?? Infinity) - 0.05;
    const visible = fin - (vuelve ? e.salida ?? 1.2 : 0) - (e.desde + (e.entrada ?? 1.4) + 0.5);
    const {min} = lecturaDe('rotulo', texto);
    if (visible < min) {
      fallos.push(`Lectura: el rótulo 3D «${texto}» del plano de detalle se lee ${Math.max(0, visible).toFixed(1)} s y necesita ${min} s: ` +
        `alarga el plano hasta el segundo ${+(fin + min - visible).toFixed(1)} (hasta).`);
    }
  }
  // Plano de ciudad, ciudad 3D o estilo calles: datos de OpenStreetMap (ODbL), que piden atribución en la imagen.
  if (usaOsm(p)) {
    if (!/openstreetmap/i.test(p.fuente ?? '')) fallos.push('El mapa usa calles de OpenStreetMap: añade «© OpenStreetMap contributors» a la línea de fuente (configurar_estilo({fuente})).');
  }
  // Cámara de seguimiento sin vehículo al que seguir: el plano se queda en el centro de relleno (0, 0), en el mar.
  const seguidas = (p.camara ?? []).filter((k) => k.seguir);
  if (seguidas.length && !els.some((e) => ((e.tipo === 'ataque' && e.modo === 'lanzamiento') || e.tipo === 'lanzamiento') &&
    seguidas.every((k) => !k.elemento || k.elemento === e.id))) {
    fallos.push(`La cámara sigue a un vehículo (${[...new Set(seguidas.map((k) => k.seguir))].join(', ')}) en ${seguidas.map((k) => k.t).join(', ')} s, ` +
      'pero no hay ningún lanzamiento (o el "elemento" no existe): añade el lanzamiento o quita "seguir".');
  }
  for (const e of els) {
    const n = `«${e.nombre ?? e.texto ?? e.tipo}»`;
    if (e.tipo === 'columna' && (e.valor == null || !e.unidad)) fallos.push(`${n}: columna sin valor y unidad: no se sabe qué mide.`);
    if (e.tipo === 'grafico') {
      const unidad = /\(([^)]*)\)\s*$/.test(e.titulo ?? '') || e.unidad || e.sufijo;
      if (!unidad) fallos.push(`${n}: gráfico sin unidad (pon "unidad" o la unidad entre paréntesis en el título, y "sufijo" para las cifras).`);
      if (!e.conclusion) fallos.push(`${n}: gráfico sin "conclusion" (el titular debe decir qué concluir, p. ej. «La luz de Colombia es 70 % agua»).`);
      if (!e.fuente) fallos.push(`${n}: gráfico sin "fuente".`);
    }
    if (e.tipo === 'cifra' && !e.sufijo && !e.unidad && !e.etiqueta) fallos.push(`${n}: cifra sin unidad ni etiqueta.`);
    if (e.tipo === 'ataque') {
      // Un ataque se cuenta en su segundo: si el vuelo se sale de la pieza no se ve llegar.
      const fin = (e.desde ?? 0) + (e.duracion ?? 0) + (e.modo === 'lanzamiento' ? 0 : 1);
      if (e.modo === 'lanzamiento' && (e.fases?.length ? e.fases : FASES_MISION).some((f) => ['reingreso', 'amerizaje'].includes(typeof f === 'string' ? f : f?.fase)) &&
        !(p.camara ?? []).some((k) => (k.centro && !k.seguir && Math.abs(k.centro[0] - e.origen[0]) > 40) ||
          // Una cámara de seguimiento a la nave durante el reingreso también lo enseña.
          (k.seguir === 'starship' && k.t >= (e.desde ?? 0) + planMision(e.fases).en.reingreso - 3))) {
        fallos.push(`${n}: la misión llega al reingreso y al amerizaje (en el Índico si sale de Starbase) pero ningún plano va allí: pon un corte de cámara sobre el amerizaje o quita esas fases.`);
      }
      // Sitio que no es una plataforma real: la fuente lo dice (los datos del vehículo son reales; el sitio, no).
      if (e.modo === 'lanzamiento' && e.sitio?.ajustado && !/ajustad|adjusted/i.test(p.fuente ?? '')) {
        fallos.push(`${n}: la plataforma hipotética se movió ${e.sitio.movidoKm} km para quedar en tierra firme: pon «sitio hipotético ajustado» en la línea de fuente.`);
      }
      if (e.modo === 'lanzamiento' && e.sitio?.hipotetico && !/hipot[eé]tic|hypothetical/i.test(p.fuente ?? '')) {
        fallos.push(`${n}: sale de un sitio que no es una plataforma real de Starship: añade «sitio hipotético» a la línea de fuente (configurar_estilo({fuente})).`);
      }
      // El cohete es el protagonista: el despegue va en primer plano (cámara de seguimiento o zoom ≥ 11 sobre la
      // plataforma). En un plano de mapa de 100 km el cohete de 121 m (×35) es un palito gris (Starship desde Necoclí, 03-11).
      if (e.modo === 'lanzamiento' && Array.isArray(e.origen)) {
        const tDesp = (e.desde ?? 0) + planMision(e.fases).en.despegue + 1;
        const plano = planosDe(p.camara ?? []).find((pl, i, a) => pl[0].t <= tDesp && (a[i + 1]?.[0].t ?? Infinity) > tDesp);
        const cerca = plano && (plano[0].seguir === 'starship' || plano.some((k) => !k.seguir && k.zoom >= 11 &&
          Math.hypot(k.centro[0] - e.origen[0], k.centro[1] - e.origen[1]) < 0.05));
        if (p.camara?.length && !cerca) {
          fallos.push(`${n}: el cohete es el protagonista y en el despegue (segundo ${Math.round(tDesp * 10) / 10}) se ve de lejos, como un palito: pon ` +
            'ese plano en primer plano con planos_de_camara seguir_vehiculo (objetivo "starship", zoom 12–12,5, inclinación 45°).');
        }
      }
      if (Number.isFinite(p.duracion) && fin > p.duracion) {
        fallos.push(`${n}: el ataque termina en ${fin.toFixed(1)} s y la pieza dura ${p.duracion} s: no se ve llegar (adelanta "desde" o acorta "duracion").`);
      }
      if (p.opciones?.modelos3d === false) fallos.push(`${n}: los modelos 3D están apagados en Opciones: el ataque no se pinta.`);
      if (e.ciudad && !p.opciones?.ciudad3d) fallos.push(`${n}: combate urbano con la ciudad 3D apagada en Opciones: no se verá el daño en los edificios.`);
    }
    // Piezas 3D: un nombre que no está en el catálogo se ve como figura plana o no se ve (src/modelos3d.ts).
    const modelos = [
      ...(e.tipo === 'pin' && e.estilo === 'ficha' && e.forma === 'unidad' ? [['icono', e.icono ?? 'barco', e.pais]] : []),
      ...(e.tipo === 'ruta' && e.movil && !/^\p{Extended_Pictographic}/u.test(e.movil) ? [['movil', e.movil, e.paisMovil]] : []),
      ...(e.tipo === 'trafico' && e.modelo && e.modelo !== 'mixto' ? [['modelo', e.modelo, e.pais]] : []),
      ...(e.tipo === 'ataque' && e.modelo ? [['modelo', e.modelo, e.pais]] : []),
    ];
    for (const [campo, nombre, pais] of modelos) {
      const r = resolverModelo(nombre);
      if (!r?.pieza) {
        const parecidas = parecidasA(nombre, 4).map((x) => x.clave);
        fallos.push(`${n}: el modelo 3D "${nombre}" (${campo}) no existe en el catálogo: no se verá en 3D.` +
          (parecidas.length ? ` ¿Querías ${parecidas.join(', ')}?` : ' Búscalo con buscar_modelos_3d.'));
      } else if (pais && !/^[A-Z]{3}$/.test(pais)) {
        fallos.push(`${n}: país de la pintura "${pais}" no es un código ISO-3 (IRN, ISR, USA…).`);
      }
    }
    if (e.tipo === 'texto' && (e.texto ?? '').length > 28) fallos.push(`${n}: rótulo largo (${e.texto.length} letras): sobre el mapa no se lee; acórtalo a 2–4 palabras.`);
  }
  // Piezas con posición que coinciden en tiempo y casi en el mismo sitio: se tapan.
  // Las fichas (pins sin texto, hileras) van solapadas a propósito, como en CaspianReport: no cuentan.
  const conPos = els.filter((e) => Array.isArray(e.en) && ['columna', 'texto', 'pin', 'zona'].includes(e.tipo) &&
    !(e.tipo === 'pin' && !String(e.texto ?? '').trim()));
  for (let i = 0; i < conPos.length; i++) {
    for (let j = i + 1; j < conPos.length; j++) {
      const [a, b] = [conPos[i], conPos[j]];
      if (!coinciden(a, b)) continue;
      if (a.texto && a.texto === b.texto) continue; // un pin y su propia etiqueta
      const d = distKm(a.en, b.en);
      const lim = a.tipo === 'columna' && b.tipo === 'columna' ? Math.max(160, 2.5 * Math.max(a.radioKm ?? 25, b.radioKm ?? 25)) : a.tipo === 'zona' || b.tipo === 'zona' ? 0 : 35;
      // Rótulos y etiquetas de pin: se mide en pantalla con el zoom de la cámara en ese momento (un rótulo de 20
      // letras a zoom 6 ocupa ~350 km de ancho; los 35 km de antes no lo cazaban: «Viento y sol» sobre «Guajira I»).
      if (['texto', 'pin'].includes(a.tipo) && ['texto', 'pin'].includes(b.tipo) && String(a.texto ?? '').trim() && String(b.texto ?? '').trim()) {
        const choque = rotulosChocan(p, a, b);
        if (choque) {
          fallos.push(`«${a.texto ?? a.nombre ?? a.tipo}» y «${b.texto ?? b.nombre ?? b.tipo}» se pisan en pantalla hacia el segundo ${choque.t} ` +
            `(zoom ${choque.zoom}). Mueve uno (≈ ${choque.mover} km) o haz que no coincidan en el tiempo.`);
        }
        // Medidos en pantalla: manda esa medida. Los 35 km fijos daban por tapados a zoom 11 dos rótulos a 400 px
        // (Waterloo: el pin y «≈ 20 km» junto a Bruselas, 24-10).
        continue;
      }
      if (d < lim) fallos.push(`«${a.nombre ?? a.texto ?? a.tipo}» y «${b.nombre ?? b.texto ?? b.tipo}» están a ${Math.round(d)} km y a la vez: se tapan. Sepáralos o haz que aparezcan en momentos distintos.`);
    }
  }
  // Rótulos de agua (mares, estrechos, golfos, canales) que caen en buena parte sobre tierra: cruzan la costa y no se
  // leen («ESTRECHO DE BONIFACIO» encima de Córcega). Se miden con el zoom más abierto de su vida en pantalla.
  const AGUA = /^(mar|estrecho|golfo|oc[eé]ano|bah[ií]a|paso|mer|sea|strait|gulf)\b/i; // un canal va por tierra
  for (const e of els.filter((x) => x.tipo === 'texto' && AGUA.test(String(x.texto ?? '').trim()) && Array.isArray(x.en))) {
    const enTierra = fraccionEnTierra(p, e);
    // Medido en la galería: los bien puestos dan ≤ 4 %; Bonifacio sobre Córcega, 19 %; Liguria, 52 %.
    if (enTierra > 0.15) fallos.push(`«${e.texto}» es un rótulo de agua pero el ${Math.round(enTierra * 100)} % cae sobre tierra: ` +
      'muévelo a mar abierto (con una línea fina hasta el lugar si hace falta), acórtalo o pártelo en dos líneas.');
  }
  // Textos que nunca se ven: su punto cae fuera del encuadre en TODOS los planos de su vida (el «Cabo de Buena
  // Esperanza» del reel de Suez, con la cámara en el centro de África). Un texto que solo sale de cuadro en algún plano
  // es normal (la cámara va a otra parte); uno que no se ve nunca, no.
  const W = p.alto > p.ancho ? (540 * p.ancho) / p.alto : 960, H = 540;
  const cam = [...(p.camara ?? [])].sort((a, b) => a.t - b.t);
  const cortes = [0, ...cam.filter((k) => k.corte).map((k) => k.t), p.duracion ?? 60];
  const merc = (lon, lat, z) => {
    const k = (512 * 2 ** z) / 360;
    return [lon * k, (-Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI * k];
  };
  // Proyección de MapLibre con perspectiva (campo vertical de 32,4°, src/camara.ts): lo de abajo sale más grande y
  // más abierto que lo de arriba. Sin ella, en un reel inclinado se daba por visible un rótulo que salía cortado.
  const D = (0.5 * H) / Math.tan((32.4 * Math.PI) / 360);
  // Centro óptico: en el reel el centro de la cámara se pinta en y = 760 de 1920, no en el centro (src/camara.ts).
  const dyOptico = desfaseOptico(p.ancho, p.alto);
  /** Dónde cae 'en' en el segundo t: px desde el centro del cuadro y escala de la perspectiva (null: detrás). */
  const enPantalla = (en, t) => {
    const v = vistaCamaraEn(cam, t);
    if (!v) return null;
    const [x0, y0] = merc(v.centro[0], v.centro[1], v.zoom);
    const [x1r, y1] = merc(en[0], en[1], v.zoom);
    // El mundo se repite a lo ancho: la copia más cercana al centro (vistas centradas en el Pacífico).
    const x1 = x1r - Math.round((x1r - x0) / (512 * 2 ** v.zoom)) * 512 * 2 ** v.zoom;
    const r = (-(v.rumbo ?? 0) * Math.PI) / 180;
    const gx = (x1 - x0) * Math.cos(r) - (y1 - y0) * Math.sin(r);
    const gy = (x1 - x0) * Math.sin(r) + (y1 - y0) * Math.cos(r);
    const inc = ((v.inclinacion ?? 55) * Math.PI) / 180;
    const fondo = D - gy * Math.sin(inc);
    if (fondo <= 0.2 * D) return null;
    const k = D / fondo;
    return {x: gx * k, y: gy * Math.cos(inc) * k + dyOptico, k};
  };
  const seVe = (en, t, medio = 0) => {
    const v = vistaCamaraEn(cam, t);
    if (!v) return true;
    const [x0, y0] = merc(v.centro[0], v.centro[1], v.zoom);
    const [x1r, y1] = merc(en[0], en[1], v.zoom);
    // El mundo se repite a lo ancho: la copia más cercana al centro (vistas centradas en el Pacífico).
    const x1 = x1r - Math.round((x1r - x0) / (512 * 2 ** v.zoom)) * 512 * 2 ** v.zoom;
    const r = (-(v.rumbo ?? 0) * Math.PI) / 180;
    const gx = (x1 - x0) * Math.cos(r) - (y1 - y0) * Math.sin(r);
    const gy = (x1 - x0) * Math.sin(r) + (y1 - y0) * Math.cos(r);
    const inc = ((v.inclinacion ?? 55) * Math.PI) / 180;
    const fondo = D - gy * Math.sin(inc);
    if (fondo <= 0.2 * D) return false;
    const k = D / fondo;
    const x = gx * k, y = gy * Math.cos(inc) * k + dyOptico;
    return Math.abs(x) + medio * k <= 0.5 * W && Math.abs(y) <= 0.5 * H;
  };
  for (const e of els.filter((x) => x.tipo === 'texto' && Array.isArray(x.en) && String(x.texto ?? '').trim())) {
    const desde = e.desde ?? 0, hasta = e.hasta ?? p.duracion ?? 60;
    const momentos = [];
    for (let i = 0; i + 1 < cortes.length; i++) {
      const a = Math.max(desde, cortes[i]), b = Math.min(hasta, cortes[i + 1]);
      if (b > a) momentos.push(a + 0.25 * (b - a), (a + b) / 2, a + 0.75 * (b - a));
    }
    // Un texto que repite el nombre de un país de hoy resaltado a la vez («TAIWÁN» dos veces en el mismo cuadro). Las
    // entidades de una época no cuentan: su rótulo no siempre sale (las zonas de Alemania se rotulan con texto).
    const norm = (x) => String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const ocultos = new Set(p.opciones?.ocultarRotulos ?? []);
    const gemelo = els.find((x) => x.tipo === 'pais' && !x.oculto && x.epoca == null && !ocultos.has(x.iso) && [x.nombre, x.pais, LUGARES.find((l) => l.tipo === 'pais' && l.iso === (x.iso ?? x.pais))?.nombre].some((n) => norm(n) === norm(e.texto)) &&
      (x.desde ?? 0) < hasta && (x.hasta ?? p.duracion ?? 60) > desde);
    if (gemelo) fallos.push(`El texto «${e.texto}» repite el nombre del país resaltado a la vez: el mapa ya lo rotula; quítalo o di otra cosa.`);
    const nunca = momentos.length && !momentos.some((t) => seVe(e.en, t));
    if (nunca) {
      fallos.push(`El texto «${e.texto}» no se ve en ningún momento (queda fuera de cuadro toda su vida): abre o mueve la cámara ` +
        'de su plano para que entre, o quítalo.');
    }
    // Reel con leyenda: abajo a la izquierda (≈ 70–76 % del alto, un tercio del ancho; overlay.ts). Un texto que pasa
    // ahí la mayor parte de su vida queda tapado («VIETNAM · 1955–1975» bajo la leyenda de bandos).
    const bajoLeyenda = (t) => {
      const q = enPantalla(e.en, t);
      if (!q) return false;
      const c = cajaRotulo(e);
      const [x0, x1, y0, y1] = [q.x - (c.ancho / 2) * q.k, q.x + (c.ancho / 2) * q.k, q.y - (c.alto / 2) * q.k, q.y + (c.alto / 2) * q.k];
      // Reel: el motor de rótulos (src/capas.ts, encajarRotulos) mete cada rótulo en la franja del mapa (y 470–1050) y
      // lo aparta de la leyenda viva (franja C, y 1054–1236) moviéndolo hasta 120 px desde su punto (§5 de docs/REELS-ESPECIFICACION.md); lo que
      // no llega se descarta. Queda tapado (perdido) solo si su caja, subida 120 px, aún pisa la leyenda (y ≥ 1050).
      if (esFormatoReel(p.ancho, p.alto)) {
        const u = W / 1080;
        return x0 < (880 - 540) * u && x1 > (120 - 540) * u && y1 - 120 * u > (1050 - 960) * u && y0 < (1200 - 960) * u;
      }
      return x0 < -W / 2 + 0.37 * W && x1 > -W / 2 && y1 > 0.19 * H && y0 < 0.26 * H;
    };
    if (p.alto > p.ancho && els.some((x) => x.tipo === 'leyenda' && !x.oculto) && momentos.length && hasta - desde <= 12 &&
      momentos.filter(bajoLeyenda).length >= momentos.length / 2) {
      fallos.push(`El texto «${e.texto}» queda bajo la leyenda (abajo a la izquierda del reel) la mayor parte de su vida: súbelo, ` +
        'llévalo a la derecha o mueve la cámara.');
    }
    // Lente del atlas (overlay.ts, LENTE_ATLAS): enfoca la franja del 30 al 62 % del alto; por debajo del ~84 % (abajo la perspectiva agranda la letra y compensa) y por
    // encima del ~20 % el texto ya sale borroso («POR SUEZ» ilegible en un plano general inclinado).
    if (!nunca && momentos.length && p.estilo === 'atlas' && (p.opciones?.desenfoque ?? 0.6) > 0.2) {
      const borroso = (t) => {
        const q = enPantalla(e.en, t);
        // La franja nítida sigue al centro óptico (en el reel, y = 760 de 1920; overlay.ts, desplazarParadas).
        return q && (q.y - dyOptico > 0.34 * H || q.y - dyOptico < -0.3 * H);
      };
      if (momentos.filter(borroso).length >= momentos.length / 2) {
        fallos.push(`El texto «${e.texto}» cae en la franja desenfocada (muy arriba o muy abajo del cuadro) la mayor parte de su ` +
          'vida: no se lee. Llévalo hacia el centro del cuadro o mueve la cámara.');
      }
    }
    // Una cifra («POR SUEZ ≈ 6.000 KM») suelta en mitad de un país lejano se lee como un nombre más del mapa: va junto
    // a lo que mide (su ruta, su pin, su zona) o en el panel de cifra.
    if (/\d/.test(String(e.texto)) && /\b(km|kil[oó]metros|%|d[ií]as|millones|mil|t|mw|gw|barriles|bpd)\b/i.test(String(e.texto))) {
      // De una ruta cuentan también los puntos intermedios de cada tramo: «≈ 2000 km» en mitad de una ruta de dos puntos
      // está junto a lo que mide aunque quede lejos de sus extremos.
      const tramos = (ps) => ps.flatMap((q, i) => (i ? Array.from({length: 8}, (_, k) => [ps[i - 1][0] + ((q[0] - ps[i - 1][0]) * (k + 1)) / 8,
        ps[i - 1][1] + ((q[1] - ps[i - 1][1]) * (k + 1)) / 8]) : [q]));
      const puntos = els.flatMap((x) => (Array.isArray(x.puntos) ? tramos(x.puntos) : Array.isArray(x.en) && x !== e && x.tipo !== 'texto' ? [x.en] : []));
      const cerca = puntos.length ? Math.min(...puntos.map((q) => distKm(e.en, q))) : 0;
      if (puntos.length && cerca > 500) {
        fallos.push(`La cifra «${e.texto}» queda a ${Math.round(cerca)} km de lo que mide: sobre el mapa se lee como un nombre más. ` +
          'Ponla junto a su ruta o elemento, o usa el panel de cifra (tipo cifra).');
      }
    }
    // Sobre el nombre de un país resaltado a la vez («MÁS DÍAS Y MÁS COSTE» encima de YEMEN: se leía «MÁS DYEMEN»). El
    // nombre del país va centrado en su punto de rótulo, en mayúsculas y a un tamaño que crece con el zoom (estilos.ts).
    if (!nunca && momentos.length) {
      const c = cajaRotulo(e);
      for (const x of els) {
        if (x.tipo !== 'pais' || x.oculto || x.epoca != null || ocultos.has(x.iso)) continue;
        if (!((x.desde ?? 0) < hasta && (x.hasta ?? p.duracion ?? 60) > desde)) continue;
        const lugar = LUGARES.find((l) => l.tipo === 'pais' && l.iso === (x.iso ?? x.pais));
        if (!lugar) continue;
        const nombre = String(lugar.nombre);
        const pisa = (t) => {
          const a = enPantalla(e.en, t), b = enPantalla(lugar.centro, t);
          if (!a || !b) return false;
          const z = Math.min(8, Math.max(4, vistaCamaraEn(cam, t)?.zoom ?? 5));
          const tam = 0.8 * (25.5 + 66.5 * ((1.37 ** (z - 4) - 1) / (1.37 ** 4 - 1)));
          const [aw, ah] = [(c.ancho / 2) * a.k, (c.alto / 2) * a.k];
          const [bw, bh] = [(nombre.length * tam * 0.84 / 2) * b.k, tam * 0.45 * b.k];
          const ix = Math.max(0, Math.min(a.x + aw, b.x + bw) - Math.max(a.x - aw, b.x - bw));
          const iy = Math.max(0, Math.min(a.y + ah, b.y + bh) - Math.max(a.y - ah, b.y - bh));
          return ix * iy > 0.15 * (4 * aw * ah) && Math.abs(b.x) < W / 2 && Math.abs(b.y) < H / 2;
        };
        if (momentos.filter(pisa).length >= momentos.length / 2) {
          fallos.push(`El texto «${e.texto}» pisa el nombre de ${nombre.toUpperCase()} (país resaltado) la mayor parte de su vida: ` +
            'muévelo a un lado del nombre o al mar.');
          break;
        }
      }
    }
    // El punto entra pero el rótulo no cabe entero la mayor parte del tiempo («ESTRECHO DE TAIW» al borde de un reel).
    // Solo cuentan los momentos en que su punto está en cuadro: un rótulo largo (> 12 s) que la cámara deja atrás a
    // propósito no es un corte, pero en los planos donde sí sale tiene que caber (galería 16-10: «RDA», «V Flota» y
    // otros cortados que el revisor no veía porque duraban más de 12 s o salían cortados solo en parte del vídeo).
    // Se mide la caja del rótulo, no su punto: con el punto justo en el borde («≈ 40 km» en un reel, 16-10) el punto
    // entraba y salía y el rótulo, cortado, no contaba.
    // Desde el 18-10 el motor mete en el cuadro (y en la zona segura) todo rótulo cuyo punto está en cuadro: lo parte en
    // líneas, lo encoge hasta el mínimo legible o lo corre hacia dentro (capas.ts, encajarRotulos). Ya no sale cortado;
    // lo que sigue fallando es un punto fuera del cuadro con el rótulo asomando: el motor lo funde y no se lee.
    const asoma = (t) => {
      const q = enPantalla(e.en, t);
      if (!q || Math.abs(q.y) > 0.5 * H) return null;
      const m = (cajaRotulo(e).ancho / 2) * q.k;
      if (Math.abs(q.x) - m >= 0.5 * W) return null; // del todo fuera: no se ve, no está cortado
      return Math.abs(q.x) > 0.5 * W ? 'cortado' : 'entero';
    };
    const vistos = momentos.map(asoma).filter(Boolean);
    if (vistos.length >= 2 && vistos.filter((x) => x === 'cortado').length > 0.25 * vistos.length) {
      fallos.push(`El texto «${e.texto}» tiene su punto fuera del cuadro la mayor parte de su vida y asoma por el borde (el motor lo ` +
        'funde): acércalo al centro o mueve la cámara.');
    }
  }
  // Rótulo de un objeto o unidad («Petroleros», «Shahed-136», «Portaaviones») sin ese objeto a la vista mientras se lee:
  // el explicador de Ormuz rotulaba «Petroleros» sobre mar vacío (el tráfico ya se había ido, 20-10). Cuenta la pieza 3D
  // (modelo de un tráfico, un modelo, un ataque o el móvil de una ruta) y el nombre de un tráfico o modelo; tiene que estar
  // activa al menos la mitad de la vida del rótulo y en cuadro en algún momento de ella.
  {
    const durP = p.duracion ?? 60;
    for (const e of els.filter((x) => x.tipo === 'texto' && String(x.texto ?? '').trim())) {
      const suyos = objetosDeTexto(e.texto, els).map((x) => ({x}));
      if (!suyos.length) continue;
      const d0 = e.desde ?? 0, d1 = e.hasta ?? durP;
      const aLaVista = suyos.some(({x}) => {
        const a = Math.max(d0, x.desde ?? 0), b = Math.min(d1, x.hasta ?? durP);
        if (b - a < 0.5 * (d1 - d0)) return false;
        const pts = puntosDe(x);
        return !pts.length || [0.25, 0.5, 0.75].some((f) => pts.some((q) => seVe(q, a + f * (b - a))));
      });
      if (!aLaVista) {
        fallos.push(`El rótulo «${e.texto}» nombra ${suyos.map(({x}) => `«${x.nombre && x.nombre !== 'Tráfico' ? x.nombre : x.modelo ?? x.movil ?? x.tipo}»`).join(', ')}, pero no está ` +
          `a la vista mientras se lee (${d0}–${d1} s): alarga la vida de la pieza a ese plano o pon el rótulo donde se ve.`);
      }
    }
  }
  // Una medida («≈ 480 km») va en el plano de lo que mide: el despliegue naval 9:16 la llevaba al último plano (el ajuste
  // de lectura la pasó allí) y se leía como el largo de la ruta de los aviones que estrenaba ese plano. Lo medido es la
  // pieza con punto (pin, ficha, zona, columna, modelo) más cercana al rótulo (≤ 150 km): si entró en un plano anterior
  // al del rótulo, el rótulo llega tarde.
  {
    const tramosP = tramosDePlanos(p);
    const planoEn = (t) => tramosP.findIndex((x) => t >= x.desde - 1e-6 && t < x.hasta);
    const MEDIDA = /\d[\d.,]*\s*(km|kil[oó]metros|millas|mn|m|metros)\b/i;
    // También una línea de medida (ruta sin flecha, «Puerto Rico–costa»): su punto más cercano al rótulo.
    const piezasP = els.filter((x) => ['pin', 'zona', 'columna', 'modelo'].includes(x.tipo) && Array.isArray(x.en)).map((x) => ({x, pts: [x.en]}))
      .concat(els.filter((x) => x.tipo === 'ruta' && x.flecha === false && (x.puntos ?? []).length >= 2).map((x) => ({x,
        pts: x.puntos.slice(1).flatMap((b, i) => Array.from({length: 21}, (_, k) => [x.puntos[i][0] + ((b[0] - x.puntos[i][0]) * k) / 20,
          x.puntos[i][1] + ((b[1] - x.puntos[i][1]) * k) / 20]))})));
    // Solo la medida suelta («≈ 480 km», «≈ 40 km de anchura»): si el rótulo nombra un lugar («Yonaguni · ≈ 110 km»), mide eso.
    const suelta = (t) => MEDIDA.test(t) && !/\p{Lu}/u.test(t.replace(MEDIDA, ''));
    for (const e of els.filter((x) => x.tipo === 'texto' && Array.isArray(x.en) && suelta(String(x.texto ?? '')))) {
      const cerca = piezasP.map(({x, pts}) => ({x, d: Math.min(...pts.map((q) => distKm(e.en, q)))})).filter((c) => c.d <= 150).sort((a, b) => a.d - b.d)[0];
      if (!cerca) continue;
      const pr = planoEn(((e.desde ?? 0) + (e.hasta ?? p.duracion ?? 60)) / 2), pm = planoEn(cerca.x.desde ?? 0);
      if (pr < 0 || pm < 0 || pr <= pm) continue;
      // En el plano siguiente vale si lo medido sigue a la vista (la línea de Taiwán–Pingtan que cruza el corte).
      const d0 = e.desde ?? 0, d1 = e.hasta ?? p.duracion ?? 60;
      const vive = Math.min(d1, cerca.x.hasta ?? p.duracion ?? 60) - Math.max(d0, cerca.x.desde ?? 0) >= 0.5 * (d1 - d0);
      if (pr === pm + 1 && vive) continue;
      fallos.push(`La medida «${e.texto}» sale en el plano ${pr + 1}, pero lo que mide («${cerca.x.nombre ?? cerca.x.texto ?? cerca.x.tipo}», ` +
        `a ${Math.round(cerca.d)} km) entra en el plano ${pm + 1}: ponla en ese plano (alárgalo si hace falta para leerla).`);
    }
  }
  // Piezas (pins, fichas, zonas, columnas) fuera del cuadro útil en su plano: cortadas por el borde o, en vertical, bajo
  // la interfaz de la app (cabecera, pie de texto, columna de botones). Las que estrena el plano tienen que verse; las
  // que vienen de antes solo cuentan si asoman (reel de Irán 9:16, 18-10: el portaaviones fuera y las dianas bajo los
  // botones). Los rótulos ya los mete en cuadro el motor (capas.ts, encajarRotulos); las piezas no se pueden mover solas.
  // Reel: reglas de cámara de la especificación (§7 y §8 #10–#14): duración de plano, un movimiento por plano, curva
  // ease-in-out, velocidades máximas, inclinación ≤ 55°, sujeto centrado en x 540, y 760 y gancho (servidor/planos-cine.mjs).
  fallos.push(...avisosReel(p, {lugarPais: puntoPais}));
  for (const x of fueraDeZona(p, zonaSeguraDeId(p.zonaSegura))) {
    fallos.push(`«${x.nombre}» queda ${x.donde} en el segundo ${x.t}: abre o mueve la cámara de ese plano para que entre en la ` +
      `zona útil${p.alto > p.ancho ? ' (cambiar_formato reencuadra solo cada plano con su foco)' : ''}, o mueve la pieza.`);
  }
  // Rutas con el origen y el destino fuera de cuadro toda su vida: se ve una línea que entra y sale sin saber de dónde a
  // dónde (Nuuk → Nueva York sin Nueva York, en Groenlandia). Al menos un extremo, y a ser posible los dos, en cuadro.
  // Las líneas sin flecha (frentes, fronteras, demarcaciones) no son trayectos: no cuentan.
  for (const r of els.filter((x) => x.tipo === 'ruta' && Array.isArray(x.puntos) && x.puntos.length >= 2 && x.flecha !== false)) {
    const desde = r.desde ?? 0, hasta = r.hasta ?? p.duracion ?? 60;
    const ts = [];
    for (let i = 0; i + 1 < cortes.length; i++) {
      const a = Math.max(desde, cortes[i]), b = Math.min(hasta, cortes[i + 1]);
      if (b > a) ts.push((a + b) / 2, a + 0.8 * (b - a));
    }
    if (!ts.length) continue;
    const [ini, fin] = [r.puntos[0], r.puntos[r.puntos.length - 1]];
    if (!ts.some((t) => seVe(fin, t))) {
      fallos.push(`La ruta «${r.nombre ?? 'ruta'}» no enseña su destino en ningún momento: abre la cámara para ` +
        'que se vea dónde llega (rotulado) o acórtala a lo que cabe.');
    }
  }
  // Planos que no estrenan nada en su primer segundo: tras el corte, un mapa quieto sin protagonista (Sahel, 6 y 21 s).
  // Un corte en el último instante (o pegado al primero) no abre ningún plano que se vea: no cuenta, como en evaluarDireccion.
  for (const c of cortes.slice(1, -1).filter((x) => x > 0.2 && x < (p.duracion ?? 60) - 0.2)) {
    // Una cámara de seguimiento estrena su protagonista con el corte: el vehículo al que sigue, a su altitud.
    const sigue = (p.camara ?? []).some((k) => k.seguir && Math.abs(k.t - c) < 0.05);
    // Reel: un corte de ritmo (servidor/planos-cine.mjs) parte un plano largo en trozos de 2,5–4 s (§7.6 de
    // docs/REELS-ESPECIFICACION.md) con el mismo sujeto ya en cuadro y la cámara en marcha: no es un mapa quieto.
    const ritmo = esFormatoReel(p.ancho, p.alto) && (p.camara ?? []).some((k) => k.ritmo && Math.abs(k.t - c) < 0.05);
    const estrena = sigue || ritmo || els.some((x) => !['leyenda', 'epoca'].includes(x.tipo) && (x.desde ?? 0) >= c - 0.3 && (x.desde ?? 0) <= c + 1.2);
    if (!estrena) {
      fallos.push(`El plano que empieza en el segundo ${+c.toFixed(1)} no estrena nada en su primer segundo (ni texto, ni país, ni ` +
        'ruta, ni pieza): el corte enseña un mapa quieto sin protagonista. Haz que algo entre con el corte.');
    }
  }
  // Rutas que tachan el nombre de un país resaltado (la ruta Bamako–Niamey cruzando BURKINA FASO): por debajo o desviada.
  for (const r of els.filter((x) => x.tipo === 'ruta' && Array.isArray(x.puntos) && x.puntos.length >= 2 && x.flecha !== false)) {
    const rd = r.desde ?? 0, rh = r.hasta ?? p.duracion ?? 60;
    const t = (rd + Math.min(rh, rd + 6)) / 2;
    for (const x of els) {
      if (x.tipo !== 'pais' || x.oculto || x.epoca != null || !coinciden(x, r)) continue;
      // Sin rótulo automático (ocultarRotulos o etiquetasPaises apagado) no hay nombre que tachar.
      if (p.opciones?.etiquetasPaises === false || (p.opciones?.ocultarRotulos ?? []).includes(x.iso ?? x.pais)) continue;
      const lugar = LUGARES.find((l) => l.tipo === 'pais' && l.iso === (x.iso ?? x.pais));
      const b = lugar && enPantalla(lugar.centro, t);
      if (!b) continue;
      const z = Math.min(8, Math.max(4, vistaCamaraEn(cam, t)?.zoom ?? 5));
      const tam = 0.8 * (25.5 + 66.5 * ((1.37 ** (z - 4) - 1) / (1.37 ** 4 - 1)));
      const [bw, bh] = [(String(lugar.nombre).length * tam * 0.84 / 2) * b.k, tam * 0.45 * b.k];
      // La ruta, densificada (unos 30 puntos), proyectada en el mismo segundo.
      const pts = [];
      for (let i = 0; i + 1 < r.puntos.length; i++) {
        for (let j = 0; j < 10; j++) {
          const f = j / 10;
          pts.push([r.puntos[i][0] + (r.puntos[i + 1][0] - r.puntos[i][0]) * f, r.puntos[i][1] + (r.puntos[i + 1][1] - r.puntos[i][1]) * f]);
        }
      }
      const cruza = pts.some((q) => {
        const a = enPantalla(q, t);
        return a && Math.abs(a.x - b.x) < bw * 0.8 && Math.abs(a.y - b.y) < bh;
      });
      if (cruza && Math.abs(b.x) < W / 2 && Math.abs(b.y) < H / 2) {
        fallos.push(`La ruta «${r.nombre ?? 'ruta'}» tacha el nombre de ${String(lugar.nombre).toUpperCase()}: desvíala un poco o ` +
          'mueve la cámara para que no cruce el rótulo.');
        break;
      }
    }
  }
  // Una frontera o línea de control dibujada como ruta con flecha: las fronteras no tienen dirección, y trazadas a mano
  // se inventan la geografía (la LAC del Himalaya por mitad de Arunachal y por la frontera de Bután).
  for (const r of els.filter((x) => x.tipo === 'ruta' && x.flecha !== false &&
    /(frontera|l[ií]nea|lac\b|loc\b|frente|demarcaci|limite|límite|paralelo)/i.test(`${x.nombre ?? ''} ${x.texto ?? ''}`))) {
    fallos.push(`«${r.nombre}» parece una frontera o línea de control dibujada como ruta con flecha: una frontera no tiene ` +
      'dirección y a mano se inventa el trazado. Usa una época o capa con el trazado real (la de territorios en disputa: ' +
      'listar_capas({buscar}) en español o inglés); si no está, el territorio del país entero con trama (con bando) y quita la línea.');
  }
  // Cierre mudo: los últimos 2 s sin ningún texto, título ni cifra en pantalla (el mapa se queda callado al final).
  const durTotal = p.duracion ?? 0;
  // Un esquema (diagrama sin mapa de las cadenas de valor) es texto en pantalla: título y pasos rotulados.
  if (durTotal > 6 && !els.some((x) => ['texto', 'titulo', 'cifra', 'pin', 'grafico', 'esquema'].includes(x.tipo) && (x.desde ?? 0) < durTotal - 0.5 &&
    (x.hasta == null || x.hasta >= durTotal - 2))) {
    fallos.push('El cierre queda mudo: en los 2 últimos segundos no hay ningún texto, título, cifra ni gráfico. Termina con la conclusión ' +
      '(un título o texto con el dato clave) hasta el último fotograma.');
  }
  // Una capa de datos encima de un país relleno de color: los dos colores se mezclan y la leyenda de la capa miente
  // (el casquete de Groenlandia, naranja + azul de la capa, salía en el tono de «15–20 °C»).
  const tipoCapa = (c) => {
    try {
      return c.como ?? JSON.parse(readFileSync(join(RAIZ, 'public', 'data', 'tematicas', 'catalogo.json'), 'utf8')).find((x) => x.id === c.capa)?.tipo;
    } catch {
      return null;
    }
  };
  // Los territorios en disputa no tienen clases ni leyenda propia: van encima del país a propósito (rayado = reclamo).
  for (const c of els.filter((x) => x.tipo === 'capa' && x.capa !== 'disputados' && tipoCapa(x) === 'areas')) {
    const pais = els.find((x) => x.tipo === 'pais' && (x.opacidad ?? 1) > 0.3 && coinciden(x, c));
    if (pais) {
      fallos.push(`La capa «${c.nombre ?? c.capa ?? c.id}» coincide en el tiempo con el país «${pais.nombre ?? pais.iso}» relleno de color: ` +
        'los colores se mezclan y la leyenda de la capa deja de valer. Termina el resaltado del país antes de que entre la capa ' +
        '(o baja su opacidad a 0,2).');
    }
  }
  // Sin ninguna cifra en todo el vídeo: un mapa geopolítico sin un dato (%, km, millones) no argumenta nada (Ormuz, v1).
  const conCifra = els.some((x) => /\d/.test(`${x.texto ?? ''} ${x.subtitulo ?? ''} ${x.etiqueta ?? ''}`) && x.tipo !== 'fecha') ||
    els.some((x) => ['cifra', 'grafico', 'columna'].includes(x.tipo));
  // Un esquema de proceso («cómo se hace un chip») explica pasos, no cifras: no se le pide un dato.
  if ((p.duracion ?? 0) >= 15 && !conCifra && !els.some((x) => x.tipo === 'esquema')) {
    fallos.push('El vídeo no da ni una cifra: añade 2 o 3 datos con unidad y fuente (panel de cifra, gráfico o texto junto a lo ' +
      'que miden). Sin datos el mapa no argumenta.');
  }
  // Países en color sin bando: la leyenda dice qué países son pero no qué significa su color («Irán / Arabia Saudita… y 4 más»).
  const sinBando = els.filter((x) => x.tipo === 'pais' && x.color && !x.bando);
  if (sinBando.length >= 2) {
    fallos.push(`${sinBando.length} países en color sin «bando»: ponles bando (qué significa ese color, p. ej. «Irán y sus aliados», ` +
      '«Monarquías del Golfo») para que la leyenda lo explique.');
  }
  // Un reclamo territorial dibujado como círculo: Guatemala y Belice (15-10) puso para «qué reclama Guatemala» una zona
  // circular rayada de 45 km junto a Punta Gorda con el título «ZONA RECLAMADA (APROX.)», cuando la capa «disputados» trae
  // el polígono real («Belize», ≈ 8.000 km²). Un círculo no tiene la forma ni el tamaño del territorio: es contenido falso.
  // Se mira el texto de la zona, los títulos y textos que coinciden con ella (o empiezan a ±1,5 s) y el bando de la
  // leyenda de su color.
  const RECLAMO = /reclam|disput|litigi|contencios|soberan|anex|ocupad|claim|territorio en juego/i;
  for (const z of els.filter((x) => x.tipo === 'zona' && (x.estilo === 'area' || x.trama) && x.estilo !== 'radar' && x.estilo !== 'objetivo')) {
    const propio = [z.nombre, z.texto, z.etiqueta, z.bando].filter(Boolean).join(' ');
    const cerca = els.filter((x) => ['titulo', 'texto', 'cifra', 'pin'].includes(x.tipo) &&
      (coinciden(x, z) || Math.abs((x.desde ?? 0) - (z.desde ?? 0)) <= 1.5))
      .map((x) => [x.texto, x.subtitulo, x.etiqueta].filter(Boolean).join(' — '));
    const colores = [z.color, z.color2].filter(Boolean).map((c) => String(c).toLowerCase());
    const leyenda = els.some((x) => x.tipo === 'leyenda')
      ? els.filter((x) => ['pais', 'territorio'].includes(x.tipo) && x.bando && colores.includes(String(x.color ?? '').toLowerCase()))
        .map((x) => x.bando)
      : [];
    const motivo = [propio, ...cerca, ...leyenda].find((t) => RECLAMO.test(t));
    if (motivo) {
      fallos.push(`«${z.nombre ?? 'Zona'}» (círculo de ${z.radioKm ?? '?'} km, ${z.desde ?? 0}–${z.hasta ?? 'fin'} s) representa un ` +
        `reclamo o disputa («${String(motivo).slice(0, 70)}»): un círculo no es el territorio reclamado. Usa la capa de territorios ` +
        'en disputa (listar_capas({buscar: "<territorio o país>"}) en español o inglés → anadir_capa «disputados» con su categoría ' +
        'y trama; da su área en km² con «≈») o el país entero con trama (territorio con trama y bando), no un círculo.');
    }
  }
  // Tiempos de lectura (docs/REELS-CINE.md §6.4, puntos 1 y 2; servidor/lectura.mjs): cada texto dura al menos lo que
  // tarda en leerse según su tipo (título, rótulo, cartela, subtítulo, aviso, cierre, fecha, leyenda) y no más del
  // máximo de su tipo; un texto que no se lee ni en ese máximo hay que recortarlo o dividirlo.
  for (const x of revisarLectura(p)) fallos.push(`Lectura: ${x.mensaje}`);
  // Textos y planos (§6.4, puntos 3 a 5): ningún texto de pantalla cruza de plano sin motivo, cada plano lleva como mucho
  // 3 palabras de pantalla por segundo y nada nuevo entra en los últimos 0,8 s de un plano.
  for (const x of revisarPlanosTexto(p)) fallos.push(`Lectura: ${x.mensaje}`);
  // Lectura real (docs/APRENDIZAJES.md, regla 3): con los cortes de cámara (el motor recorta la vida al corte) y el cuadro,
  // ningún texto se lee menos que su tiempo de lectura (caso T-90M en frente-ucrania 9:16).
  for (const x of revisarLegibilidad(p)) fallos.push(`Lectura: ${x.mensaje}`);
  // Dos títulos o cifras en el mismo hueco a la vez se pisan (cierre del reel del Ártico, 19-10).
  for (const x of revisarSolapesPantalla(p)) fallos.push(`Lectura: ${x.mensaje}`);
  // Un título de pantalla encima de un rótulo del mapa: se pisan (cadena del iPhone en inglés, 27-10). Fallo duro.
  for (const x of revisarSolapesTitulo(p)) fallos.push(`Solape: ${x.mensaje.charAt(0).toUpperCase()}${x.mensaje.slice(1)}`);
  // Vida por guion (regla 1): nada se queda todo el vídeo sin motivo; un país, ruta, zona, rótulo o capa vive en los planos
  // cuya narración lo nombra (caso «Rusia» en «La ruta que abre el hielo»). recortar_vidas lo corrige.
  for (const x of elementosPersistentes(p)) fallos.push(`Vida: ${x.mensaje}`);
  // Colores sin leyenda: el espectador no sabe qué significa el naranja de Yemen.
  const coloreados = els.filter((x) => ['pais', 'territorio', 'zona'].includes(x.tipo) && x.color && (x.tipo !== 'zona' || x.estilo === 'area'));
  if (coloreados.length && !els.some((x) => x.tipo === 'leyenda')) {
    fallos.push(`Hay ${coloreados.length} país(es) o zona(s) en color y ninguna leyenda: añade un elemento leyenda (con el bando de ` +
      'cada color) para que se sepa qué significa cada color.');
  }
  // Datos con fuente automática (regla 19): toda cifra en pantalla tiene fuente (conector o registro de cifras verificadas).
  fallos.push(...cifrasSinFuente(p));
  return fallos;
};

// ── Lo prometido en el plan ───────────────────────────────────────────────────────────
// Guatemala y Belice (15-10): el plan prometía los km² que reclama Guatemala y el vídeo no dio ninguna cifra de área; nadie
// lo notó porque el revisor no veía el plan. Cada cifra del plan (número o unidad prometida, «km²», «%», «millones»…)
// tiene que estar en pantalla o salir del plan (escribir_plan otra vez, y el informe dice por qué).
const UNIDADES_PLAN = [
  [/km²|km2|kilometros cuadrados/, 'km²'], [/%|por ciento/, '%'], [/\bmillones\b/, 'millones'],
  [/\bhabitantes\b/, 'habitantes'], [/\btoneladas\b/, 'toneladas'], [/\bbarriles\b/, 'barriles'], [/\bmw\b|megavatios/, 'MW'],
  [/\bdolares\b|us\$/, 'dólares'], [/\bkm\b(?!²)|kilometros(?! cuadrados)/, 'km'],
];
const normalizarCifras = (s) => limpiar(s).replace(/km2\b/g, 'km²').replace(/(\d)[.\s  ](?=\d{3}\b)/g, '$1');
export const revisarPlan = (plan, p) => {
  if (!plan) return [];
  const els = (p.elementos ?? []).filter((e) => !e.oculto);
  // El rótulo 3D del plano de detalle («M61A1 · 20 MM») también está en pantalla.
  const montaje = normalizarCifras([p.fuente, ...els.flatMap((e) => [e.texto, e.subtitulo, e.etiqueta, e.nombre, e.pie, e.titulo, e.rotulo,
    e.conclusion, e.unidad, e.sufijo, e.prefijo, e.valor != null ? String(e.valor) : '',
    ...(e.barras ?? []).flatMap((b) => [b.etiqueta, String(b.valor)])])].filter(Boolean).join(' | '));
  const fallos = [];
  const lineas = String(plan).split(/\n+/).map((l) => l.trim()).filter(Boolean);
  for (const original of lineas) {
    // Fuera lo que es del montaje y no del contenido: numeración del plano, segundos, formato (16:9) y duración.
    const l = normalizarCifras(original.replace(/^\s*\d+\s*[.)-]\s*/, ''))
      .replace(/\b\d{1,2}:\d{1,2}\b/g, ' ')
      .replace(/\d+(?:[.,]\d+)?\s*[–-]\s*\d+(?:[.,]\d+)?\s*(?:s|seg|segundos)\b/g, ' ')
      .replace(/\d+(?:[.,]\d+)?\s*(?:s|seg|segundos|planos?|lineas|fps|px|versiones)\b/g, ' ');
    const corta = original.length > 90 ? `${original.slice(0, 87)}…` : original;
    const faltan = [];
    for (const m of l.matchAll(/\d+(?:[.,]\d+)?/g)) {
      const n = m[0];
      if (n.length < 2) continue; // «2 países», «3 bandos»: demasiado ambiguo para exigirlo
      if (!new RegExp(`(^|[^0-9])${n.replace(/[.,]/g, '[.,]')}($|[^0-9])`).test(montaje)) faltan.push(n);
    }
    // Unidades prometidas sin cifra («cuántos km² reclama»): en pantalla debe haber un número con esa unidad.
    for (const [re, nombre] of UNIDADES_PLAN) {
      if (!re.test(l)) continue;
      if (new RegExp(`\\d\\s*(?:${re.source})`).test(l)) continue; // ese número ya se exige arriba
      if (!new RegExp(`\\d[\\d.,]*\\s*(?:${re.source})`).test(montaje)) faltan.push(nombre);
    }
    if (faltan.length) {
      fallos.push(`El plan prometía ${[...new Set(faltan)].map((x) => `«${x}»`).join(', ')} («${corta}») y no está en pantalla: ` +
        'ponlo con su fuente (listar_capas({buscar}) da áreas en km², medir da distancias) o, si no hay dato fiable, reescribe el ' +
        'plan con escribir_plan sin esa promesa y di en el informe por qué no está.');
    }
  }
  return fallos;
};

// ── Dirección: puntuación por criterios y los 3 problemas más graves ────────────────────
// Guatemala y Belice (15-10): tres versiones, 3–5/10 para un revisor independiente, y cada versión corregía detalles
// (un rótulo que pisaba) sin tocar lo que hundía la pieza: un círculo «aproximado» en vez del territorio, ninguna cifra con
// unidad, planos de 8 s con solo un título abajo. Esto puntúa la pieza en cinco criterios (foco, contenido, legibilidad,
// ritmo, cierre) y ordena sus problemas por gravedad, con qué cambiar y en qué segundo comprobarlo. revisar_video los
// devuelve y la versión siguiente no se exporta sin atacarlos (ver exportar_video).
const CRITERIOS = ['foco', 'contenido', 'legibilidad', 'ritmo', 'cierre'];
export const evaluarDireccion = (p, {plan = null, fallos = null, calidad = null} = {}) => {
  const els = (p.elementos ?? []).filter((e) => !e.oculto);
  const dur = p.duracion ?? 0;
  const problemas = [];
  const anotar = (x) => problemas.push({n: 1, ...x});
  // Planos: entre cortes de cámara.
  const cortes = [...new Set((p.camara ?? []).filter((k) => k.corte && k.t > 0.2 && k.t < dur - 0.2).map((k) => +k.t.toFixed(2)))]
    .sort((a, b) => a - b);
  const bordes = [0, ...cortes, dur];
  const planos = bordes.slice(1).map((b, i) => ({a: bordes[i], b})).filter((x) => x.b - x.a > 0.3);
  const tramo = (x) => `${+x.a.toFixed(1)}–${+x.b.toFixed(1)} s`;
  const medio = (x) => +((x.a + x.b) / 2).toFixed(1);
  // Ritmo: CaspianReport corta cada 4–6 s; un plano de 8 s es un plano muerto.
  const largos = planos.filter((x) => x.b - x.a > 7.5);
  if (largos.length) {
    anotar({clave: 'ritmo-planos-largos', criterio: 'ritmo', gravedad: largos.length >= 3 ? 2 : 1, n: largos.length,
      peso: Math.min(5, 1.5 * largos.length), segundo: medio(largos[0]),
      problema: `${largos.length} plano(s) de más de 7,5 s (${largos.map(tramo).join(', ')})`,
      cambio: 'Pártelos con planos_de_camara en planos de 4–6 s: cada corte cambia rumbo 15–45° y escala, y estrena una pieza.'});
  }
  const cortos = planos.filter((x) => x.b - x.a < 2.5 && x.b < dur);
  if (cortos.length) {
    anotar({clave: 'ritmo-planos-cortos', criterio: 'ritmo', gravedad: 1, n: cortos.length, peso: cortos.length,
      segundo: +cortos[0].a.toFixed(1), problema: `${cortos.length} plano(s) de menos de 2,5 s: no da tiempo a leerlos`,
      cambio: 'Únelos al plano vecino (encadenar) o dales 4 s.'});
  }
  // Foco: un plano que solo estrena un título no enseña nada en el mapa.
  const soloTitulo = planos.filter((x) => {
    const nuevas = els.filter((e) => (e.desde ?? 0) >= x.a - 0.5 && (e.desde ?? 0) < x.b - 0.5 && e.tipo !== 'leyenda');
    return nuevas.length && nuevas.every((e) => e.tipo === 'titulo');
  });
  if (soloTitulo.length) {
    anotar({clave: 'foco-plano-solo-titulo', criterio: 'foco', gravedad: soloTitulo.length >= 2 ? 3 : 2, n: soloTitulo.length,
      peso: Math.min(6, 2 * soloTitulo.length), segundo: medio(soloTitulo[0]),
      problema: `${soloTitulo.length} plano(s) donde solo entra un título (${soloTitulo.map(tramo).join(', ')}): el mapa no enseña nada nuevo`,
      cambio: 'Que cada plano estrene algo EN el mapa que pruebe lo que dice el título: el territorio (capa o país con trama), ' +
        'un pin del lugar nombrado, una ruta o una cifra pegada a lo que mide.'});
  }
  const titulosMedio = els.filter((e) => e.tipo === 'titulo' && (e.desde ?? 0) > 6 && (e.desde ?? 0) < dur - 8);
  if (titulosMedio.length >= 2) {
    anotar({clave: 'foco-titulos-como-subtitulos', criterio: 'foco', gravedad: 2, n: titulosMedio.length,
      peso: Math.min(4, titulosMedio.length), segundo: +((titulosMedio[0].desde ?? 0) + 1).toFixed(1),
      problema: `${titulosMedio.length} títulos a mitad de vídeo usados como subtítulos: el ojo lee abajo y no mira el mapa`,
      cambio: 'Título solo de gancho (0–3,5 s) y de cierre; en medio, textos cortos (2–4 palabras) o cifras junto a lo que explican.'});
  }
  // Fondo que no compite por la mirada: países, fichas y pines, la fecha, la época, la leyenda y el globo de situación.
  const recargados = planos.filter((x) => els.filter((e) => !['leyenda', 'pais', 'pin', 'fecha', 'epoca', 'situacion'].includes(e.tipo) &&
    Math.min(x.b, e.hasta ?? dur) - Math.max(x.a, e.desde ?? 0) >= 0.5).length > 5);
  if (recargados.length) {
    anotar({clave: 'foco-plano-recargado', criterio: 'foco', gravedad: 2, n: recargados.length, peso: Math.min(4, 2 * recargados.length),
      segundo: medio(recargados[0]), problema: `${recargados.length} plano(s) con más de 5 piezas a la vez (${recargados.map(tramo).join(', ')})`,
      cambio: 'Deja 2–4 piezas por plano: un protagonista; lo demás, fuera o en otro plano.'});
  }
  // Contenido: cifras con unidad (las fechas no cuentan), territorio real, lo prometido y la fuente.
  const CIFRA = /\d[\d.,]*\s*(km²|km2|km\b|%|millones|mil\b|habitantes|kil[oó]metros|toneladas|barriles|mw\b|us\$|\$|€|d[oó]lares|soldados|muertos|desplazados|mm\b|kg\b|km\/h|nudos|proyectiles|motores)/i;
  const conUnidad = els.filter((e) => ['cifra', 'grafico', 'columna'].includes(e.tipo) ||
    CIFRA.test(`${e.texto ?? ''} ${e.subtitulo ?? ''} ${e.etiqueta ?? ''} ${e.rotulo ?? ''}`));
  if (conUnidad.length < 2 && dur >= 15) {
    anotar({clave: 'contenido-sin-cifras', criterio: 'contenido', gravedad: conUnidad.length ? 2 : 3, n: 2 - conUnidad.length,
      peso: conUnidad.length ? 2 : 4, segundo: null,
      problema: conUnidad.length ? 'Solo una cifra con unidad en todo el vídeo' : 'Ninguna cifra con unidad en todo el vídeo (las fechas no argumentan)',
      cambio: 'Da 2–3 datos con unidad y fuente: el área del territorio (listar_capas({buscar}) → «≈ X km²»), una distancia ' +
        '(medir) o una cifra del usuario, pegados a lo que miden.'});
  }
  const fallosP = fallos ?? revisarProyecto(p);
  const reclamos = fallosP.filter((f) => /representa un reclamo o disputa/.test(f));
  if (reclamos.length) {
    const z = els.find((e) => e.tipo === 'zona' && (e.estilo === 'area' || e.trama));
    anotar({clave: 'contenido-reclamo-circular', criterio: 'contenido', gravedad: 3, n: reclamos.length, peso: 4,
      segundo: z ? +((z.desde ?? 0) + 1.5).toFixed(1) : null, problema: 'El territorio reclamado es un círculo inventado, no el real',
      cambio: 'listar_capas({buscar: "<territorio o país>"}) y anadir_capa «disputados» con esa categoría y trama (o el país ' +
        'entero con trama); borra la zona circular y pon su área en km² con «≈».'});
  }
  const fallosPlan = revisarPlan(plan, p);
  if (fallosPlan.length) {
    anotar({clave: 'contenido-plan-incumplido', criterio: 'contenido', gravedad: 3, n: fallosPlan.length,
      peso: Math.min(4, 2 * fallosPlan.length), segundo: null,
      problema: `${fallosPlan.length} promesa(s) del plan sin montar: ${fallosPlan.map((f) => /prometía (.*?) \(«/.exec(f)?.[1] ?? '?').join('; ')}`,
      cambio: 'Monta cada cifra prometida o reescribe el plan sin ella (escribir_plan) y dilo en el informe.'});
  }
  if (conUnidad.length && !/·|,|cij|onu|banco|fmi|sipri|acled|censo|instituto|ministerio|gobierno|medido/i.test(p.fuente ?? '')) {
    anotar({clave: 'contenido-sin-fuente', criterio: 'contenido', gravedad: 2, n: 1, peso: 2, segundo: null,
      problema: 'Hay cifras y la línea de fuente no dice de dónde salen', cambio: 'configurar_estilo({fuente}) con la fuente de cada cifra.'});
  }
  // Legibilidad: lo que el revisor del proyecto ya ve (rótulos que se pisan, cortados, tapados) y lo que midió el render.
  const deLectura = fallosP.filter((f) => /pisa|se tapan|tapa |cortado|tacha|rótulo largo|no se ve|franja desenfocada|bajo la leyenda/i.test(f));
  const delRender = [...(calidad?.rotulosBajoPanel ?? []), ...(calidad?.ciudadesTapadas ?? []).filter((c) => (c.hasta ?? 0) - (c.desde ?? 0) >= 0.5)];
  const nLectura = deLectura.length + delRender.length;
  if (nLectura) {
    const t = /segundo (\d+(?:[.,]\d+)?)/.exec(deLectura[0] ?? '')?.[1] ?? delRender[0]?.desde;
    anotar({clave: 'legibilidad-rotulos', criterio: 'legibilidad', gravedad: nLectura >= 3 ? 2 : 1, n: nLectura,
      peso: Math.min(6, 1.5 * nLectura), segundo: t != null ? Number(String(t).replace(',', '.')) : null,
      problema: `${nLectura} rótulo(s) que no se leen bien: ${[...deLectura.map((f) => f.slice(0, 60)),
        ...delRender.map((r) => `«${r.rotulo}»`)].slice(0, 3).join(' · ')}`,
      cambio: 'Mueve, acorta o cambia de tiempo cada rótulo hasta que revisar_proyecto no lo marque.'});
  }
  // Cierre: la conclusión en pantalla hasta el último fotograma, y que no repita el título del principio.
  // Mismos tipos que la regla del cierre mudo de revisarProyecto, para que las dos no se contradigan.
  const finales = els.filter((e) => ['texto', 'titulo', 'cifra', 'grafico', 'pin'].includes(e.tipo) && (e.desde ?? 0) < dur - 0.5 &&
    (e.hasta == null || e.hasta >= dur - 2));
  const primero = els.filter((e) => e.tipo === 'titulo').sort((a, b) => (a.desde ?? 0) - (b.desde ?? 0))[0];
  if (dur > 6 && !finales.length) {
    anotar({clave: 'cierre-mudo', criterio: 'cierre', gravedad: 3, n: 1, peso: 5, segundo: +(dur - 1).toFixed(1),
      problema: 'El final no dice nada: no hay conclusión en pantalla en los 2 últimos segundos',
      cambio: 'Cierra con un título o texto que diga qué está en juego (el hecho clave), hasta el último fotograma.'});
  } else if (primero && finales.some((e) => e !== primero && limpiar(e.texto) === limpiar(primero.texto))) {
    anotar({clave: 'cierre-repite', criterio: 'cierre', gravedad: 2, n: 1, peso: 3, segundo: +(dur - 1).toFixed(1),
      problema: 'El cierre repite el título del principio', cambio: 'Cierra con la conclusión (qué está en juego), no con el título.'});
  }
  const puntuacion = Object.fromEntries(CRITERIOS.map((c) => [c,
    Math.max(0, +(10 - problemas.filter((x) => x.criterio === c).reduce((s, x) => s + x.peso, 0)).toFixed(1))]));
  const total = +(CRITERIOS.reduce((s, c) => s + puntuacion[c], 0) / CRITERIOS.length).toFixed(1);
  problemas.sort((a, b) => b.gravedad - a.gravedad || b.peso - a.peso);
  return {puntuacion, total, problemas: problemas.map(({peso, ...x}) => x)};
};

/** Centro, zoom, rumbo e inclinación de la cámara en el segundo t (interpolación lineal entre keyframes). */
const vistaCamaraEn = (cam, t) => {
  if (!cam.length) return null;
  let a = cam[0], b = cam[0];
  for (const k of cam) {
    if (k.t <= t) a = k;
    if (k.t >= t) { b = k; break; }
  }
  const f = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
  const mez = (x, y) => x + (y - x) * f;
  return {centro: [mez(a.centro[0], b.centro[0]), mez(a.centro[1], b.centro[1])], zoom: mez(a.zoom, b.zoom),
    rumbo: mez(a.rumbo ?? 0, b.rumbo ?? 0), inclinacion: mez(a.inclinacion ?? 55, b.inclinacion ?? 55)};
};

/** Fracción de la caja de un texto que cae sobre tierra (rejilla de 9×3 puntos), con el zoom más abierto de su vida. */
const fraccionEnTierra = (p, e) => {
  const desde = e.desde ?? 0, hasta = e.hasta ?? p.duracion ?? 60;
  let z = Infinity;
  for (let t = desde; t <= hasta; t += 0.5) z = Math.min(z, zoomEn(p, t));
  const lat = e.en[1];
  const kmPx = (40075 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** z);
  const c = cajaRotulo(e);
  const mx = (c.ancho / 2) * kmPx / (111.32 * Math.cos((lat * Math.PI) / 180));
  const my = (c.alto / 2) * kmPx / 0.6 / 111.32;
  let n = 0, si = 0;
  for (let i = 0; i < 9; i++) {
    for (let j = 0; j < 3; j++) {
      n++;
      if (enTierra(e.en[0] + mx * (i / 4 - 1), e.en[1] + my * (j - 1))) si++;
    }
  }
  return si / n;
};

servidor.registerTool('dato_con_fuente', {
  title: 'Cifra con su fuente (APIs abiertas)',
  description: 'OBLIGATORIO para cualquier cifra que vaya a salir en pantalla (cifra, columna, gráfico): no escribas cifras de memoria. ' +
    'Consulta una API abierta con licencia libre y devuelve valor, unidad, fecha del dato, fuente, URL y fecha de consulta (caché ' +
    'en disco 30 días). Fuentes: banco-mundial {indicador: "SP.POP.TOTL", pais: "CL", anio?} · wikidata {qid: "Q298", propiedad: ' +
    '"P1082"} · eia {ruta: "international/data", facetas: {activityId: 1, productId: 57, countryRegionId: "SAU", unit: "TBPD"}} · ' +
    'r4v {pais?} (refugiados y migrantes de Venezuela) · acnur {origen: "VEN", asilo?: "COL", anio, campo?}. Con aplicar_a (id de ' +
    'un elemento cifra, columna o gráfico) le pone el valor (si no es gráfico) y el sello fuenteDato que revisar_proyecto exige; cita ' +
    'la fuente en la etiqueta o en «fuente».',
  inputSchema: {fuente: z.enum(FUENTES_DATOS), parametros: z.record(z.any()).default({}), aplicar_a: z.string().optional()},
}, async ({fuente, parametros, aplicar_a}) => {
  const d = await datoConFuente({fuente, ...parametros});
  if (aplicar_a) {
    const p = await proyectoActual();
    const e = p.elementos.find((x) => x.id === aplicar_a);
    if (!e) throw new Error(`No hay elemento con id ${aplicar_a}`);
    const previo = e.fuenteDato?.fuente === d.fuente ? e.fuenteDato.valores ?? [] : [];
    e.fuenteDato = {fuente: d.fuente, url: d.url, consultado: d.consultado, valor: d.valor, valores: [...previo, d.valor]};
    if (e.tipo !== 'grafico') e.valor = d.valor;
    await cargar(p);
  }
  return texto(d);
});

servidor.registerTool('revisar_proyecto', {
  title: 'Revisar el proyecto antes de exportar',
  description: 'OBLIGATORIO antes de exportar_video. Lista los fallos de claridad del proyecto: columnas sin dato, gráficos sin unidad, ' +
    'conclusión o fuente, cifras sin unidad, rótulos demasiado largos, piezas que se tapan, territorios reclamados dibujados ' +
    'como círculo y promesas del plan (cifras) que no están en pantalla. Corrige TODOS y vuelve a llamarla hasta que diga ' +
    '"Sin fallos". Devuelve también la puntuación de dirección (foco, contenido, legibilidad, ritmo, cierre) y lo que más la ' +
    'baja. El usuario no debe ver ningún fallo.',
}, async () => {
  const p = await proyectoActual();
  const ajustes = await ajustesHitosEditor();
  const fallos = [...revisarProyecto(p, ajustes), ...revisarPlan(planEscrito, p)];
  const ev = evaluarDireccion(p, {plan: planEscrito, fallos});
  const direccion = {total: ev.total, puntuacion: ev.puntuacion, lo_que_mas_baja: ev.problemas.slice(0, 3)
    .map((x) => `[${x.criterio}] ${x.problema} → ${x.cambio}`)};
  // Informativo (no es un fallo): hitos y monumentos colocados en su sitio de OSM por el auto-ajuste, y cuánto se movieron.
  const hitos = ajustes?.ajustados?.length ? {hitos_ajustados_osm: ajustes.ajustados.map((a) =>
    `${a.nombre}: ${a.metros} m (${a.por}${a.origen === 'cache' ? ', de la caché' : ''})`)} : {};
  // Nombres de época que un texto tapa (y el editor apaga): aviso aparte, no es un fallo.
  const rot = rotulosEpocaTapados(p);
  const extra = rot.length ? {rotulos: rot} : {};
  return texto(fallos.length ? {fallos, que_hacer: 'Corrige cada uno (editar_elemento / borrar_elementos) y vuelve a revisar.', direccion, ...hitos, ...extra}
    : {resultado: 'Sin fallos.', direccion, ...hitos, ...extra});
});

servidor.registerTool('revisar_video', {
  title: 'Revisar el vídeo entero',
  description: 'OBLIGATORIO antes de entregar un vídeo. Devuelve el control de calidad del render (saltos, hervor, reflejo) y TODOS ' +
    'sus fotogramas en hojas de contacto (2 s por hoja, cada miniatura con su número y su segundo), por páginas de 6 hojas. ' +
    'Pide todas las páginas (pagina 0, 1, 2…) hasta que "quedan" sea 0 y míralas todas. Busca: rótulos cortados o que se ' +
    'pisan, textos ilegibles, cifras sin unidad, gráficos que tapan lo importante, buques/fichas apilados, parpadeos, saltos, ' +
    'reflejos, encuadres vacíos, colores que no se distinguen, planos donde el mapa no enseña lo que dice el texto. Al ver la ' +
    'última página devuelve la puntuación de dirección (foco, contenido, legibilidad, ritmo, cierre; comparada con la versión ' +
    'anterior). Después llama UNA vez más con "problemas": los 3 problemas de dirección más graves que viste tú (segundo, qué ' +
    'cambiar): con los automáticos forman los 3 deberes de la versión siguiente, que exportar_video exige atacar y mirar antes ' +
    'con vista_previa en su segundo exacto. Para mirar un instante en grande usa vista_previa en ese segundo.',
  inputSchema: {pagina: z.number().int().min(0).optional(), ruta: z.string().optional(),
    fotogramas: z.array(z.number().int().min(1)).max(6).optional().describe('números de fotograma (los de las hojas) para verlos ' +
      'en grande, sacados del vídeo real (carpeta Fotogramas); máx. 6 por llamada'),
    problemas: z.array(z.object({problema: z.string(), segundo: z.number().nullable().optional(), cambio: z.string(),
      criterio: z.enum(['foco', 'contenido', 'legibilidad', 'ritmo', 'cierre']).optional(),
      gravedad: z.number().int().min(1).max(3).optional().describe('3 = defecto visible (rótulo cortado o pisado, texto ilegible, ' +
        'dato erróneo, encuadre vacío, salto); 2 = mejora de dirección clara (por defecto); 1 = detalle')}))
      .max(3).optional().describe('tras ver todas las páginas: los 3 problemas de dirección más graves que viste (lista vacía si no hay ' +
        'ninguno), con el segundo donde se ve y qué cambiar')},
}, async ({pagina = 0, ruta, fotogramas, problemas}) => {
  const estado = ruta ? null : await orden('estado_exportacion');
  const video = ruta ?? estado?.ruta;
  if (!video && estado?.fase === 'error') {
    throw new Error(`El render falló (${estado.error ?? 'sin detalle'}): no hay vídeo que revisar. Vuelve a llamar a exportar_video ` +
      '(la versión fallida no cuenta).');
  }
  if (!video) throw new Error('No hay ningún vídeo terminado. Exporta primero (exportar_video) y espera a la fase "listo".');
  const dir = carpetaRevision(video);
  if (!existsSync(dir)) throw new Error(`Este vídeo no tiene revisión guardada (${dir}). Vuelve a exportarlo con esta versión.`);
  if (fotogramas?.length) {
    const fdir = join(dir, 'Fotogramas');
    const todos = existsSync(fdir) ? readdirSync(fdir) : [];
    const elegidos = fotogramas.map((n) => todos.find((f) => f.startsWith(`f_${String(n).padStart(4, '0')} `))).filter(Boolean);
    if (!elegidos.length) throw new Error('Esos fotogramas no están (vídeo exportado con una versión anterior: usa vista_previa).');
    return {content: [{type: 'text', text: `Fotogramas en grande: ${elegidos.join(', ')}`},
      ...elegidos.map((f) => ({type: 'image', data: readFileSync(join(fdir, f)).toString('base64'), mimeType: 'image/jpeg'}))]};
  }
  const informe = existsSync(join(dir, 'informe.json')) ? JSON.parse(readFileSync(join(dir, 'informe.json'), 'utf8')) : {};
  const hojas = readdirSync(dir).filter((f) => /^hoja \d+\.jpg$/.test(f)).sort();
  const porPagina = 6;
  const paginas = Math.ceil(hojas.length / porPagina);
  if (problemas) {
    // Solo los problemas del director: no se vuelven a mandar las hojas.
    problemasDirector = problemas.map((x) => ({clave: `director:${limpiar(x.problema).slice(0, 50)}`, criterio: x.criterio ?? 'foco',
      gravedad: x.gravedad ?? 2, n: 1, segundo: x.segundo ?? null, problema: x.problema, cambio: x.cambio, director: true}));
  } else revisada.add(pagina);
  const trozo = problemas ? [] : hojas.slice(pagina * porPagina, (pagina + 1) * porPagina);
  const quedan = problemas ? 0 : Math.max(0, paginas - pagina - 1);
  const faltan = [...Array(paginas).keys()].filter((i) => !revisada.has(i));
  // La decisión de entregar no depende solo de lo que el director crea ver en miniaturas (en la noche del 15-10 entregó
  // «sin fallos graves» un vídeo con 7 de 10 fallos del revisor independiente): el control automático del render y la
  // revisión del proyecto también votan. Con fallos y versiones por delante, no se entrega.
  let pendientes = [];
  let direccion = null;
  if (!faltan.length) {
    revisionCompleta = true;
    cumple = null;
    const cal = informe.calidad ?? {};
    pendientes = [
      ...(cal.rotulosBajoPanel ?? []).map((r) => `«${r.rotulo}» bajo ${r.panel} (${r.desde}–${r.hasta} s)`),
      ...(cal.ciudadesTapadas ?? []).filter((c) => c.hasta - c.desde >= 0.5)
        .map((c) => `«${c.rotulo}» tapa la ciudad ${c.ciudad} (${c.desde}–${c.hasta} s)`),
      ...(cal.saltos ?? []).map((x) => `salto de imagen hacia el segundo ${x.t ?? x}`),
    ];
    try {
      const p = await proyectoActual();
      const fallosP = revisarProyecto(p, await ajustesHitosEditor());
      pendientes.push(...fallosP, ...revisarPlan(planEscrito, p));
      const ev = evaluarDireccion(p, {plan: planEscrito, fallos: fallosP, calidad: cal});
      // Los 3 más graves: los del director (ve lo que el código no) por delante a igual gravedad.
      const top = [...(problemasDirector ?? []), ...ev.problemas]
        .sort((a, b) => b.gravedad - a.gravedad || (b.director ? 1 : 0) - (a.director ? 1 : 0)).slice(0, 3);
      const previa = direccionPorVersion.find((x) => x.version === versiones - 1);
      direccionPorVersion[Math.max(0, versiones - 1)] = {version: versiones, total: ev.total, puntuacion: ev.puntuacion, deberes: top};
      deberes = top;
      // ¿Se puede entregar ya? Desde la 2.ª versión: nota ≥ NOTA_ENTREGA, sin fallos automáticos (render, proyecto, plan) y
      // sin problemas de gravedad 3 (los automáticos graves o un defecto visible que dé el director). La 1.ª sigue la regla
      // de siempre: cualquier problema de gravedad ≥ 2 pide otra versión.
      const sinFallos = !pendientes.length && !ev.problemas.some((x) => x.gravedad >= 3) &&
        !(problemasDirector ?? []).some((x) => x.gravedad >= 3);
      // Modo rápido: la 1.ª ya se entrega si no hay fallos ni defectos visibles, sea cual sea la nota.
      cumple = problemasDirector && (RAPIDO || (versiones >= 2 && ev.total >= NOTA_ENTREGA)) && sinFallos ? {version: versiones, total: ev.total} : null;
      direccion = {version: versiones, total: ev.total, puntuacion: ev.puntuacion,
        ...(previa ? {antes: {total: previa.total, puntuacion: previa.puntuacion},
          cambio: ev.total > previa.total ? `mejora ${previa.total} → ${ev.total}` : `NO MEJORA (${previa.total} → ${ev.total})`,
          deberes_de_la_version_anterior: estadoDeberes(previa.deberes, ev).map((d) => `${d.problema}: ${d.estado}`)} : {}),
        tres_problemas_mas_graves: top.map((x) => ({criterio: x.criterio, gravedad: x.gravedad, segundo: x.segundo, problema: x.problema,
          cambio: x.cambio, ...(x.director ? {de: 'director'} : {})})),
        ...(problemasDirector ? {} : {falta: 'Llama a revisar_video({problemas: [...]}) con los 3 problemas de dirección más graves que ' +
          'viste tú en las hojas (segundo y qué cambiar; [] si ninguno).'})};
    } catch {
      /* sin editor: solo cuenta el informe */
    }
    pendientes = [...new Set(pendientes)].slice(0, 15);
  }
  const graves = deberes.filter((x) => x.gravedad >= 2);
  const comprobar = [...new Set(deberes.filter((x) => x.segundo != null).map((x) => x.segundo))];
  const siguiente = faltan.length ? `Faltan las páginas ${faltan.join(', ')}: míralas antes de decidir.`
    : versiones < MAX_VERSIONES && !problemasDirector
      ? 'Vídeo entero visto. Antes de decidir, llama a revisar_video({problemas}) con los 3 problemas de dirección más graves que ' +
        'viste (segundo, qué cambiar; [] si no viste ninguno).'
      : cumple
        ? `Vídeo entero revisado: la versión ${versiones} CUMPLE (dirección ${cumple.total}/10, sin fallos automáticos ni defectos ` +
          'visibles). ENTRÉGALA ya: otra versión solo retocaría detalles a costa de un render entero. En el informe di su nota y, ' +
          'en una línea, qué mejorarías si el usuario pide otra.'
      : versiones < MAX_VERSIONES && (pendientes.length || graves.length)
        ? `NO ENTREGUES todavía. La versión ${versiones + 1} tiene que atacar ESTOS 3 problemas (en "direccion"), no detalles: ` +
          `${deberes.map((x, i) => `${i + 1}) ${x.problema} → ${x.cambio}`).join(' ')} ` +
          (pendientes.length ? `Además corrige los ${pendientes.length} fallo(s) de "pendientes" (revisar_proyecto hasta "Sin fallos"). ` : '') +
          (comprobar.length ? `Antes de exportar, mira con vista_previa los segundos ${comprobar.join(', ')} y comprueba que el cambio se ve. ` : '') +
          `exportar_video lo comprueba: sin esas vistas o con los problemas automáticos igual, no exporta la versión ${versiones + 1}.`
        : versiones < MAX_VERSIONES
          ? `Vídeo entero revisado (versión ${versiones} de ${MAX_VERSIONES}, dirección ${direccion?.total ?? '?'}/10) sin problemas graves: entrega.`
          : `Vídeo entero revisado. Era la última versión (${MAX_VERSIONES}): entrégala y di en el informe su puntuación por ` +
            'criterios y qué queda sin corregir' + (deberes.length || pendientes.length
              ? ` (al menos: ${[...deberes.map((x) => x.problema), ...pendientes].slice(0, 6).join('; ')}).` : '.') +
            (justificaciones.length ? ` Y lo que decidiste no corregir: ${justificaciones.join(' · ')}.` : '');
  const resumen = {video, pagina, paginas, quedan, siguiente, ...(direccion ? {direccion} : {}), ...(pendientes.length ? {pendientes} : {}),
    hojas: trozo, carpeta: dir,
    ...(pagina === 0 && !problemas ? {calidad: informe.calidad, formato: informe.formato, duracion: informe.duracion, tarjeta: informe.tarjeta,
      leer: 'calidad.saltos = cambios bruscos (fuera de cortes); calidad.hervor.mediana ≲ 2 es estable; calidad.reflejo debe estar vacío; ' +
        'calidad.ciudadesTapadas = ciudades que un rótulo tuyo dejó sin nombre: mueve ese rótulo lejos de la ciudad en la siguiente versión; ' +
        'calidad.rotulosBajoPanel = rótulos tuyos tapados por la leyenda o el título, o cortados por el borde del cuadro: muévelos o cambia sus tiempos.'} : {})};
  return {content: [{type: 'text', text: JSON.stringify(resumen, null, 1)},
    ...trozo.map((f) => ({type: 'image', data: readFileSync(join(dir, f)).toString('base64'), mimeType: 'image/jpeg'}))]};
});

servidor.registerTool('estado_exportacion', {
  title: 'Estado de la exportación', description: 'Fase (renderizando, listo, error), fotogramas hechos/total y, al terminar, la ruta ' +
    'del vídeo en disco. Para esperar a que acabe NO la consultes una y otra vez: usa esperar_render.',
}, async () => texto(await orden('estado_exportacion')));

// Espera al render con UNA llamada que vuelve justo al terminar. Antes el director consultaba estado_exportacion y se
// «volvía a mirar en 2 min»: en Guatemala, Sahel y Malvinas el vídeo llevaba 1–2 min listo cuando volvía (≈ 90 s perdidos
// por versión, y un turno del modelo por consulta). Se pregunta al servidor de render (no hace falta la pestaña abierta);
// si no contesta, al editor. El límite queda por debajo del tiempo máximo de una herramienta en el chat (MCP_TOOL_TIMEOUT).
const ESPERA_MAX_MIN = Number(process.env.EE_ESPERA_MAX_MIN) || 25;
// 'sin trabajo' es la fase del editor cuando no ha exportado nada: sin esto contaba como «renderizando» y esperar_render
// volvía al momento diciendo «Aún renderizando: vuelve a llamar» una y otra vez (servidor de render sin trabajos).
const FASE_RENDER = (f) => (f === 'listo' ? 'listo' : f === 'error' || f === 'cancelado' ? 'error'
  : f === 'ninguno' || f === 'sin trabajo' ? 'ninguno' : 'renderizando');
const estadoRenderAhora = async () => {
  try {
    const r = await fetch(`http://127.0.0.1:${PUERTO_WEB}/api/render/estado`, {cache: 'no-store', signal: AbortSignal.timeout(10000)});
    if (r.ok) {
      const t = await r.json();
      if (t.fase !== 'ninguno') return {...t, fase: FASE_RENDER(t.fase)};
    }
  } catch {
    /* servidor de render sin contestar: se pregunta al editor */
  }
  const t = await orden('estado_exportacion', {}, 20000);
  return t ? {...t, fase: FASE_RENDER(t.fase)} : t;
};
servidor.registerTool('esperar_render', {
  title: 'Esperar al render', description: 'Tras exportar_video: espera (sin gastar turnos) hasta que el render termine y devuelve ' +
    'su estado final con la ruta del vídeo; entonces sigue con revisar_video. Si pasan maxMin minutos (máx. ' +
    `${ESPERA_MAX_MIN}) y aún no ha terminado, devuelve el avance: vuelve a llamarla. No hace falta estado_exportacion.`,
  inputSchema: {maxMin: z.number().min(0.1).max(ESPERA_MAX_MIN).optional()},
}, async ({maxMin} = {}) => {
  const inicio = Date.now();
  const fin = inicio + (maxMin ?? ESPERA_MAX_MIN) * 60000;
  const pausa = Number(process.env.EE_ESPERA_PAUSA_MS) || 5000;
  let est = null;
  let fallos = 0;
  for (;;) {
    try {
      est = await estadoRenderAhora();
      fallos = 0;
    } catch (e) {
      // Un corte suelto del puente no corta la espera; seis seguidos (≈ 30 s) sí.
      if (++fallos >= 6) throw new Error(`No puedo leer el estado del render: ${e.message}`);
    }
    if (est && est.fase !== 'renderizando') break;
    if (Date.now() + pausa > fin) break;
    await new Promise((ok) => setTimeout(ok, pausa));
  }
  const esperado = Math.round((Date.now() - inicio) / 1000);
  const siguiente = est?.fase === 'listo' ? 'Render terminado: revisar_video página a página (todas) y luego {problemas}.'
    : est?.fase === 'error' ? 'El render falló: corrige si hace falta y vuelve a llamar a exportar_video (la versión fallida no cuenta).'
      : est?.fase === 'ninguno' ? 'No hay ningún render en marcha: lánzalo con exportar_video.'
        : 'Aún renderizando: vuelve a llamar a esperar_render (no hagas nada más mientras tanto).';
  // Al terminar se dice siempre dónde quedó guardado (D o, si D no estaba, la carpeta local de C).
  let guardado_en = null;
  if (est?.fase === 'listo') {
    try {
      guardado_en = (await saludPuente()).estado?.texto ?? null;
    } catch {
      /* puente caído: la ruta del vídeo ya lo dice */
    }
  }
  const avisoGpu = est?.fase === 'renderizando' && est?.estimado?.aviso_gpu ? {aviso_gpu: est.estimado.aviso_gpu} : {};
  return texto({...est, ...avisoGpu, esperado_s: esperado, ...(guardado_en ? {guardado_en} : {}), siguiente: guardado_en ? `${guardado_en}. ${siguiente}` : siguiente});
});

servidor.registerTool('cola_de_render', {
  title: 'Cola de render', description: 'Todos los vídeos encargados: el que se está haciendo, los que esperan (con cuándo empiezan y cuánto tardarán) y los últimos terminados (con su ruta o su error).',
}, async () => {
  const r = await fetch(`http://127.0.0.1:${PUERTO_WEB}/api/render/cola`, {signal: AbortSignal.timeout(10000)});
  const c = await r.json();
  return texto({enMarcha: c.enMarcha, cola: c.cola, terminados: c.terminados.slice(0, 10), restanteTotal: c.restanteTotal});
});

servidor.registerTool('generar_lote', {
  title: 'Generar un lote de proyectos',
  description: 'Producción por lotes: de un CSV/JSON (ruta) o de una lista de filas a N proyectos listos para render, uno por ' +
    'fila, a partir de las plantillas probadas. Fila: tema, plantilla, formato (16:9|9:16), idioma, titulo?, datos? (JSON: ' +
    '{fuente, parametros, aplicar_a} pide la cifra a dato_con_fuente; {aplicar_a, texto} cambia un texto). Cada proyecto pasa ' +
    'revisar_proyecto; los que no pasan quedan marcados con sus avisos en el informe (informe.md/csv). Con encolar, los que ' +
    'pasan van a la cola de render. Ejemplo: scripts/lotes/ejemplo.csv. Plantillas: ' + plantillasDisponibles().join(', ') + '.',
  inputSchema: {ruta: z.string().optional().describe('CSV o JSON con las filas'), filas: z.array(z.record(z.any())).optional(),
    salida: z.string().optional().describe('carpeta de salida (por defecto, Lotes/<fecha> en la carpeta de salidas)'),
    encolar: z.boolean().default(false)},
}, async ({ruta, filas, salida, encolar}) => {
  const lista = filas ?? (ruta ? leerLote(resolve(ruta)) : null);
  if (!lista?.length) throw new Error('Pasa "ruta" (CSV/JSON) o "filas".');
  const dir = salida ? resolve(salida) : join(await salidasActuales(), 'Lotes', new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-'));
  const lote = await generarLote(lista, {salida: dir, revisar: (p) => revisarProyecto(p), evaluar: evaluarDireccion});
  const cola = encolar ? await encolarLote(lote, PUERTO_WEB) : null;
  return texto({carpeta: dir, informe: join(dir, 'informe.md'), filas: lote.resultados.map((r) =>
    ({n: r.n, tema: r.tema, estado: r.estado, nota: r.nota, archivo: r.archivo, avisos: r.avisos})), ...(cola ? {cola} : {})});
});

servidor.registerTool('carpeta_de_salida', {
  title: 'Carpeta de salida', description: 'Sin ruta: dice dónde se guardan vídeos, PNG y proyectos. Con ruta (por ejemplo "D:\\Electric Eye (Carpeta Madre)\\Salidas"): la cambia y la recuerda.',
  inputSchema: {ruta: z.string().optional()},
}, async ({ruta}) => {
  if (!ruta) {
    // Si D: falla, el puente guarda en la carpeta local y lo dice en "aviso": díselo al usuario.
    const {salidas, aviso} = await saludPuente();
    return texto(aviso ? {salidas, aviso: aviso.texto} : {salidas});
  }
  const r = await fetch(`http://127.0.0.1:${PUERTO}/config`, {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({salidas: ruta}),
  });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error);
  return texto({salidas: j.salidas});
});

servidor.registerTool('guardar_proyecto', {
  title: 'Guardar proyecto', description: 'Guarda el proyecto en su carpeta de Salidas ("Proyecto (abrir en Electric Eye).mapa.json"), junto a sus vídeos.',
}, async () => {
  const p = asignarBandos(await proyectoActual());
  if (p.id) {
    const r = await fetch(`http://127.0.0.1:${PUERTO}/trabajos`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(p)});
    if (r.ok) {
      const j = await r.json();
      return texto(j.aviso ? {carpeta: j.carpeta, aviso: j.aviso.texto} : {carpeta: j.carpeta});
    }
  }
  const dir = await salidasActuales();
  mkdirSync(dir, {recursive: true});
  const ruta = join(dir, `${limpiar(p.nombre).replace(/[^a-z0-9]+/g, '-') || 'mapa'}.mapa.json`);
  writeFileSync(ruta, JSON.stringify(p, null, 2));
  return texto({ruta});
});

// Escenarios de la galería (public/escenarios): la lista va en la descripción de abrir_proyecto para que el director
// elija sin abrirlos uno a uno ni adivinar rutas. Partir de uno que encaje ahorra el montaje entero (cámara, colores,
// leyenda, fuentes ya revisados); con «nombre» queda como pieza nueva y el escenario no se toca.
const ESCENARIOS = (() => {
  try {
    return JSON.parse(readFileSync(join(RAIZ, 'public', 'escenarios', 'indice.json'), 'utf8'));
  } catch {
    return [];
  }
})();
const listaEscenarios = ESCENARIOS.map((e) => `${e.id} (${e.titulo}, ${e.duracion} s: ${String(e.tesis ?? '').split(/[;:.]/)[0].slice(0, 80)})`)
  .join(' · ');
servidor.registerTool('abrir_proyecto', {
  title: 'Abrir proyecto', description: 'Carga en el editor un .mapa.json del disco (ruta) o un escenario de la galería (escenario + ' +
    'formato). Si el encargo trata lo mismo que un escenario, ábrelo con "nombre" (escribir_plan antes): queda como pieza nueva ' +
    'lista para adaptar (textos, planos, cifras) en vez de montarla desde cero.' +
    (listaEscenarios ? ` Escenarios: ${listaEscenarios}.` : ''),
  inputSchema: {ruta: z.string().optional(), escenario: z.string().optional().describe('id del escenario de la galería'),
    formato: z.enum(['16:9', '9:16']).default('16:9'),
    nombre: z.string().optional().describe('nombre de la pieza nueva que parte de este proyecto (no sobrescribe el original)')},
}, async ({ruta, escenario, formato, nombre}) => {
  let archivo = ruta;
  if (!archivo && escenario) {
    const e = ESCENARIOS.find((x) => x.id === escenario || limpiar(x.titulo) === limpiar(escenario));
    if (!e) throw new Error(`No hay ningún escenario «${escenario}». Hay: ${ESCENARIOS.map((x) => x.id).join(', ')}.`);
    archivo = join(RAIZ, 'public', e.proyectos[formato === '9:16' ? 'v' : 'h']);
  }
  if (!archivo) throw new Error('Pasa "ruta" (un .mapa.json) o "escenario" (id de la galería).');
  const p = JSON.parse(readFileSync(archivo, 'utf8'));
  if (nombre) {
    if (!planEscrito) throw new Error('Antes de partir de un proyecto, escribe el plan con escribir_plan (4–6 líneas). El usuario lo ve.');
    // Pieza nueva: otro nombre y sin id, para que guardar y exportar vayan a su propia carpeta.
    p.nombre = nombre;
    delete p.id;
  }
  const r = await cargar(p);
  return texto(nombre ? {...r, ...resumen(p), siguiente: 'Adapta la pieza al plan: cambia textos, cifras y planos que no encajen y ' +
    'borra lo que sobre (borrar_elementos); después revisar_proyecto.'} : r);
});

// Viaje al espacio (servidor/espacio.mjs, docs/ESPACIO.md): viaje_al_espacio, posicion_orbital, efemerides_espacio.
registrarEspacio(servidor, {z, proyectoActual, cargar, texto, anadirCreditos});
// Infraestructura espacial (servidor/espacio-infra.mjs, docs/INFRAESTRUCTURA-ESPACIAL.md): infraestructura_espacial,
// ver_infraestructura, simular_lanzamiento_desde.
registrarInfraEspacial(servidor, {z, proyectoActual, cargar, texto, anadirCreditos});

await servidor.connect(new StdioServerTransport());
