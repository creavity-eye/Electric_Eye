// Producción por lotes (Fase 2, encargo K de docs/ROADMAP.md). De un CSV/JSON con N filas a N proyectos listos para
// render, a partir de las plantillas ya probadas (scripts/plantillas/proyectos/<plantilla>.<16x9|9x16>.json).
// Cada fila: tema, plantilla, formato (16:9 | 9:16), idioma, y opcionales titulo y datos. «datos» es JSON (objeto o
// lista): {fuente, parametros, aplicar_a} pide la cifra a dato_con_fuente y le pone valor + sello fuenteDato al
// elemento; {aplicar_a, texto} cambia un texto. Cada proyecto pasa revisarProyecto: los que no pasan se escriben igual,
// marcados con sus avisos en el informe (nunca se descartan en silencio).
// La revisión y la nota se inyectan (revisar, evaluar) para no importar servidor/mcp.mjs desde aquí.
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {datoConFuente} from './datos/conectores.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DIR_PLANTILLAS = join(RAIZ, 'scripts', 'plantillas', 'proyectos');
const SUFIJO = {'16:9': '16x9', '9:16': '9x16'};

export const plantillasDisponibles = () => [...new Set(readdirSync(DIR_PLANTILLAS)
  .filter((f) => /\.(16x9|9x16)\.json$/.test(f)).map((f) => f.replace(/\.(16x9|9x16)\.json$/, '')))].sort();

// CSV con comillas ("a, b" y "" dentro), separador , o ; (el de la cabecera).
export const leerCsv = (txt) => {
  txt = txt.replace(/^﻿/, '');
  const sep = (txt.split('\n')[0].match(/;/g)?.length ?? 0) > (txt.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const filas = [];
  let fila = [], campo = '', comillas = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (comillas) {
      if (c === '"' && txt[i + 1] === '"') { campo += '"'; i++; } else if (c === '"') comillas = false; else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) { fila.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && txt[i + 1] === '\n') i++;
      fila.push(campo); campo = '';
      if (fila.some((x) => x.trim())) filas.push(fila);
      fila = [];
    } else campo += c;
  }
  fila.push(campo);
  if (fila.some((x) => x.trim())) filas.push(fila);
  const [cab, ...resto] = filas;
  const claves = cab.map((k) => k.trim().toLowerCase());
  return resto.map((f) => Object.fromEntries(claves.map((k, i) => [k, (f[i] ?? '').trim()])));
};

export const leerLote = (ruta) => {
  const txt = readFileSync(ruta, 'utf8');
  if (/\.json$/i.test(ruta)) {
    const j = JSON.parse(txt);
    return Array.isArray(j) ? j : j.filas ?? [];
  }
  return leerCsv(txt);
};

const slug = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '').slice(0, 50) || 'pieza';
const csvCampo = (v) => /[",;\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);

const normalizarFormato = (f) => {
  const s = String(f ?? '16:9').replace(/\s/g, '').replace(/[x×]/i, ':').toLowerCase();
  return s === '9:16' || s === 'vertical' ? '9:16' : s === '16:9' || s === 'horizontal' || s === '' ? '16:9' : null;
};

// Una fila → {proyecto, avisos[]}. Los errores de la fila (plantilla que no existe…) van como avisos y proyecto null.
const proyectoDeFila = async (fila, consultar) => {
  const avisos = [];
  const formato = normalizarFormato(fila.formato);
  if (!formato) return {proyecto: null, avisos: [`formato «${fila.formato}» no válido (16:9 o 9:16)`]};
  const plantilla = String(fila.plantilla ?? '').trim();
  const archivo = join(DIR_PLANTILLAS, `${plantilla}.${SUFIJO[formato]}.json`);
  if (!plantilla || !existsSync(archivo)) {
    return {proyecto: null, avisos: [`plantilla «${plantilla}» sin versión ${formato}. Hay: ${plantillasDisponibles().join(', ')}`]};
  }
  const p = JSON.parse(readFileSync(archivo, 'utf8'));
  p.id = randomUUID();
  p.creado = new Date().toISOString();
  const tema = String(fila.tema ?? '').trim();
  if (!tema) avisos.push('fila sin tema');
  p.nombre = `${tema || plantilla} (${formato})`;
  const idioma = String(fila.idioma || 'es').trim().toLowerCase();
  p.idioma = idioma;
  if (idioma !== 'es') avisos.push(`idioma «${idioma}»: los textos de la plantilla están en español; tradúcelos antes de render`);
  if (fila.titulo) {
    const t = (p.elementos ?? []).find((e) => e.tipo === 'titulo');
    if (t) t.texto = String(fila.titulo); else avisos.push('la plantilla no tiene título que cambiar');
  }
  let datos = fila.datos ?? [];
  if (typeof datos === 'string') {
    try { datos = datos.trim() ? JSON.parse(datos) : []; } catch (e) { avisos.push(`«datos» no es JSON válido (${e.message})`); datos = []; }
  }
  for (const d of Array.isArray(datos) ? datos : [datos]) {
    const e = (p.elementos ?? []).find((x) => x.id === d.aplicar_a);
    if (!e) { avisos.push(`no hay elemento con id «${d.aplicar_a}» en ${plantilla}`); continue; }
    if (d.texto != null) e.texto = String(d.texto);
    if (!d.fuente) continue;
    try {
      const r = await consultar({fuente: d.fuente, ...(d.parametros ?? {})});
      const previo = e.fuenteDato?.fuente === r.fuente ? e.fuenteDato.valores ?? [] : [];
      e.fuenteDato = {fuente: r.fuente, url: r.url, consultado: r.consultado, valor: r.valor, valores: [...previo, r.valor]};
      if (e.tipo !== 'grafico') e.valor = r.valor;
      if (r.aviso) avisos.push(r.aviso);
    } catch (err) {
      avisos.push(`dato_con_fuente ${d.fuente} para «${e.nombre ?? d.aplicar_a}» falló: ${err.message}`);
    }
  }
  return {proyecto: p, avisos};
};

// filas → carpeta con NN-tema.<16x9|9x16>.json (el formato que entiende scripts/encargar-lote.mjs) + informe.csv/md.
export const generarLote = async (filas, {salida, revisar, evaluar = null, consultar = datoConFuente} = {}) => {
  mkdirSync(salida, {recursive: true});
  const resultados = [];
  for (const [i, fila] of filas.entries()) {
    const n = String(i + 1).padStart(2, '0');
    const {proyecto, avisos} = await proyectoDeFila(fila, consultar);
    const r = {n, tema: fila.tema ?? '', plantilla: fila.plantilla ?? '', formato: normalizarFormato(fila.formato) ?? fila.formato ?? '',
      idioma: fila.idioma || 'es', archivo: null, nota: null, estado: 'error', avisos};
    if (proyecto) {
      const fallos = revisar(proyecto).filter((x) => /./.test(x));
      r.avisos.push(...fallos);
      r.nota = evaluar ? evaluar(proyecto, {fallos})?.total ?? null : null;
      // Cualquier aviso (revisión, dato que no llegó, idioma sin traducir) la deja fuera de «listo» y del encolado.
      r.estado = r.avisos.length ? 'con avisos' : 'listo';
      r.archivo = `${n}-${slug(fila.tema || fila.plantilla)}.${SUFIJO[r.formato]}.json`;
      writeFileSync(join(salida, r.archivo), JSON.stringify(proyecto, null, 2));
    }
    resultados.push(r);
  }
  const cab = ['n', 'tema', 'plantilla', 'formato', 'idioma', 'estado', 'nota', 'archivo', 'avisos'];
  writeFileSync(join(salida, 'informe.csv'), [cab.join(','), ...resultados.map((r) =>
    cab.map((k) => csvCampo(k === 'avisos' ? r.avisos.join(' | ') : r[k] ?? '')).join(','))].join('\n') + '\n');
  const listos = resultados.filter((r) => r.estado === 'listo').length;
  const md = [`# Informe del lote`, '', `${resultados.length} filas · ${listos} listas para render · ` +
    `${resultados.filter((r) => r.estado === 'con avisos').length} con avisos · ${resultados.filter((r) => r.estado === 'error').length} con error`, '',
  '| # | Tema | Plantilla | Formato | Idioma | Estado | Nota | Avisos |', '|---|---|---|---|---|---|---|---|',
  ...resultados.map((r) => `| ${r.n} | ${r.tema} | ${r.plantilla} | ${r.formato} | ${r.idioma} | ${r.estado} | ${r.nota ?? '—'} | ` +
    `${r.avisos.map((a) => a.replace(/\|/g, '/').replace(/\n/g, ' ')).join('<br>') || '—'} |`)];
  writeFileSync(join(salida, 'informe.md'), md.join('\n') + '\n');
  return {salida, resultados};
};

// Encola en la cola de render de Electric Eye (servidor/render.mjs vía /api/render/lote) los proyectos que han pasado.
// Si Electric Eye no está abierto no falla: lo dice y el usuario encola luego con scripts/encargar-lote.mjs <carpeta>.
export const encolarLote = async ({salida, resultados}, puerto = Number(process.env.EE_PUERTO_WEB ?? 5174)) => {
  const proyectos = resultados.filter((r) => r.estado === 'listo').map((r) => {
    const p = JSON.parse(readFileSync(join(salida, r.archivo), 'utf8'));
    return {proyecto: p, anchoCss: p.alto > p.ancho ? 303.75 : 960, escenario: {n: r.n, titulo: String(r.tema || p.nombre)}};
  });
  if (!proyectos.length) return {encolados: 0, mensaje: 'Ningún proyecto listo que encolar.'};
  try {
    const r = await fetch(`http://127.0.0.1:${puerto}/api/render/lote`, {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({proyectos})});
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const {trabajos} = await r.json();
    return {encolados: trabajos.filter((t) => t.fase !== 'rechazado').length, mensaje: 'Encolados en la cola de render.'};
  } catch (e) {
    return {encolados: 0, mensaje: `No pude encolar (${e.message}); abre Electric Eye y usa node scripts/encargar-lote.mjs ${salida}`};
  }
};
