#!/usr/bin/env node
// Genera public/datos/espacio/infraestructura.json: puertos espaciales y plataformas activas de todas las naciones
// (Launch Library 2), cohetes con medidas y fuente, e infraestructura de la Guerra Fría (servidor/espacio-infra-datos.mjs).
// Uso: node scripts/espacio/generar-infra.mjs            (desde la instantánea scripts/espacio/ll2-instantanea.json)
//      node scripts/espacio/generar-infra.mjs --actualizar  (vuelve a consultar Launch Library 2; 12 consultas, límite 15/h)
// Docs: docs/INFRAESTRUCTURA-ESPACIAL.md.
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {claveCohete, COHETES, ESTADOS, EXTRA, FUENTE_LL2, GUERRA_FRIA, LUGARES, MOTIVOS_SIN_MODELO, NACIONES, nombrePlataformaEs,
  NOMBRES_PLATAFORMA, TIPOS_SITIO, VERIFICACION_GF} from '../../servidor/espacio-infra-datos.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const INSTANTANEA = join(RAIZ, 'scripts', 'espacio', 'll2-instantanea.json');
const SALIDA = join(RAIZ, 'public', 'datos', 'espacio', 'infraestructura.json');

const actualizar = async () => {
  const API = 'https://ll.thespacedevs.com/2.2.0';
  const traer = async (ruta) => {
    const r = await fetch(`${API}${ruta}`, {headers: {'User-Agent': `ElectricEye (${process.env.EE_CONTACTO || 'https://github.com/creavity-eye/Electric_Eye'})`}});
    if (!r.ok) throw new Error(`LL2 ${r.status} en ${ruta}`);
    return r.json();
  };
  const todos = async (ruta) => {
    const out = [];
    for (let o = 0; ; o += 100) {
      const d = await traer(`${ruta}${ruta.includes('?') ? '&' : '?'}limit=100&offset=${o}`);
      out.push(...d.results);
      if (!d.next) return out;
    }
  };
  const hoy = new Date().toISOString().slice(0, 10);
  const pads = await todos('/pad/');
  const lanz = await todos(`/launch/?net__gte=2025-01-01&net__lte=${hoy}&mode=list&ordering=net`);
  const prox = (await traer('/launch/upcoming/?limit=100&mode=list')).results;
  const json = {fuente: 'The Space Devs, Launch Library 2 (API 2.2.0)', consulta: hoy, licencia: 'Launch Library 2 (The Space Devs), uso libre con atribución',
    plataformas: pads.map((p) => ({id: p.id, nombre: p.name, lugar: p.location.name, pais: p.country_code, lat: p.latitude ? Number(p.latitude) : null,
      lon: p.longitude ? Number(p.longitude) : null, orbitales: p.orbital_launch_attempt_count, total: p.total_launch_count, wiki: p.wiki_url})),
    lanzamientos: lanz.map((l) => ({n: l.name.split(' | ')[0], f: l.net.slice(0, 10), p: l.pad, l: l.location, e: l.status.abbrev})),
    proximos: prox.map((l) => ({n: l.name.split(' | ')[0], f: l.net.slice(0, 10), p: l.pad, l: l.location}))};
  writeFileSync(INSTANTANEA, JSON.stringify(json));
  return json;
};

const r5 = (x) => Math.round(x * 1e5) / 1e5;
// Lanzamiento marino o aéreo sobre el mar (plataformas flotantes del mar Amarillo y de la China Meridional, Pegasus XL
// desde el L-1011 frente a Kwajalein, plataforma marina de la ADD coreana): su posición LL2 está en el agua de verdad;
// la prueba de tierra firme (scripts/prueba-sitios-tierra.mjs) las excluye.
const MARINAS = new Set([59, 89, 216, 221, 251, 255]);

export const generarInfra = (ll2) => {
  const anioConsulta = Number(ll2.consulta.slice(0, 4));
  const uso = new Map();
  const clavePad = (p, l) => `${p}|${l}`;
  for (const l of ll2.lanzamientos) {
    const k = clavePad(l.p, l.l);
    const u = uso.get(k) ?? {anios: {}, cohetes: new Set(), ultimo: null, proximos: 0};
    const a = l.f.slice(0, 4);
    u.anios[a] = (u.anios[a] ?? 0) + 1;
    const c = claveCohete(l.n);
    if (c) u.cohetes.add(c);
    if (!u.ultimo || l.f > u.ultimo) u.ultimo = l.f;
    uso.set(k, u);
  }
  for (const l of ll2.proximos) {
    const k = clavePad(l.p, l.l);
    const u = uso.get(k) ?? {anios: {}, cohetes: new Set(), ultimo: null, proximos: 0};
    u.proximos++;
    const c = claveCohete(l.n);
    if (c) u.cohetes.add(c);
    u.siguiente = !u.siguiente || l.f < u.siguiente ? l.f : u.siguiente;
    uso.set(k, u);
  }
  // Coordenadas repetidas: precisión de complejo, no de plataforma.
  const repetidas = new Map();
  for (const p of ll2.plataformas) if (p.lat != null) repetidas.set(`${p.lat},${p.lon}`, (repetidas.get(`${p.lat},${p.lon}`) ?? 0) + 1);

  const puertos = new Map();
  const sinLugar = new Set();
  for (const p of ll2.plataformas) {
    if (/^Unknown/i.test(p.nombre) || p.lat == null) continue;
    const u = uso.get(clavePad(p.nombre, p.lugar));
    const extra = EXTRA[p.id];
    if (!u && !extra) continue;
    const lugar = LUGARES[p.lugar];
    if (!lugar) {
      sinLugar.add(p.lugar);
      continue;
    }
    const anios = u?.anios ?? {};
    const n26 = anios[anioConsulta] ?? 0;
    const n25 = anios[anioConsulta - 1] ?? 0;
    const estado = n26 ? 'activa' : n25 ? 'activa-2025' : u?.proximos ? 'preparacion' : extra.estado;
    const nombre = NOMBRES_PLATAFORMA[p.id] ?? {es: nombrePlataformaEs(p.nombre), en: p.nombre};
    const pad = {
      id: `ll2-${p.id}`, ll2: p.id, nombre, en: [r5(p.lon), r5(p.lat)],
      precision: repetidas.get(`${p.lat},${p.lon}`) > 1 ? 'complejo' : 'plataforma',
      ...(MARINAS.has(p.id) ? {marina: true} : {}),
      estado, confirmado: n25 + n26 > 0 || (u?.proximos ?? 0) > 0 ? true : extra?.confirmado ?? false,
      lanzamientos: {[anioConsulta - 1]: n25, [anioConsulta]: n26}, ultimo: u?.ultimo ?? null, proximos: u?.proximos ?? 0, siguiente: u?.siguiente ?? null,
      historico: {orbitales: p.orbitales, total: p.total},
      cohetes: [...(u?.cohetes ?? [])].sort(),
      ...(extra?.nota ? {nota: extra.nota} : {}),
      ...(p.wiki ? {wiki: p.wiki} : {}),
    };
    const puerto = puertos.get(lugar.id) ?? {id: lugar.id, nombre: {es: lugar.es, en: lugar.en}, pais: lugar.pais, operador: lugar.op,
      ...(lugar.territorio ? {territorio: lugar.territorio} : {}), epocas: ['actual'], plataformas: []};
    puerto.plataformas.push(pad);
    puertos.set(lugar.id, puerto);
  }
  if (sinLugar.size) throw new Error(`Lugares de LL2 sin ficha en LUGARES: ${[...sinLugar].join(' · ')}`);
  const orden = {activa: 0, 'activa-2025': 1, preparacion: 2, construccion: 3, espera: 4, inactiva: 5};
  const lista = [...puertos.values()].map((pu) => {
    pu.plataformas.sort((a, b) => orden[a.estado] - orden[b.estado] || (b.lanzamientos[anioConsulta] - a.lanzamientos[anioConsulta]));
    const n = (a) => pu.plataformas.reduce((s, x) => s + (x.lanzamientos[a] ?? 0), 0);
    const lon = pu.plataformas.reduce((s, x) => s + x.en[0], 0) / pu.plataformas.length;
    const lat = pu.plataformas.reduce((s, x) => s + x.en[1], 0) / pu.plataformas.length;
    return {...pu, en: [r5(lon), r5(lat)], estado: pu.plataformas[0].estado,
      lanzamientos: {[anioConsulta - 1]: n(anioConsulta - 1), [anioConsulta]: n(anioConsulta)},
      proximos: pu.plataformas.reduce((s, x) => s + x.proximos, 0),
      cohetes: [...new Set(pu.plataformas.flatMap((x) => x.cohetes))].sort(),
      fuente: FUENTE_LL2};
  }).sort((a, b) => (b.lanzamientos[anioConsulta] + b.lanzamientos[anioConsulta - 1]) - (a.lanzamientos[anioConsulta] + a.lanzamientos[anioConsulta - 1]));

  const usoCohete = new Map();
  for (const l of ll2.lanzamientos) {
    const c = claveCohete(l.n);
    if (!c) continue;
    const u = usoCohete.get(c) ?? {};
    u[l.f.slice(0, 4)] = (u[l.f.slice(0, 4)] ?? 0) + 1;
    usoCohete.set(c, u);
  }
  const cohetes = COHETES.map(({forma, ...c}) => ({
    ...c, nombre: {es: c.es, en: c.en}, lanzamientos: usoCohete.get(c.clave) ?? {},
    pieza: c.modelo ? c.pieza ?? `cohete-${c.clave}` : null,
    ...(c.modelo ? {} : {motivo: MOTIVOS_SIN_MODELO[c.motivo]}),
    ...(forma?.acel ? {aceleradores: forma.acel.n} : {}),
  })).map(({es: _e, en: _n, ...c}) => c);

  const guerraFria = GUERRA_FRIA.map(({en_, es, en, wd, ll2: idLl2, ...s}) => ({...s, nombre: {es, en}, en: en_, tipoNombre: TIPOS_SITIO[s.tipo],
    fuente: wd ? {es: `Coordenadas: Wikidata ${wd} (CC0). Años: ver verificación.`, en: `Coordinates: Wikidata ${wd} (CC0). Years: see verification.`}
      : {es: `Coordenadas: Launch Library 2 (plataforma ${idLl2}). Años: ver verificación.`, en: `Coordinates: Launch Library 2 (pad ${idLl2}). Years: see verification.`},
    ...(wd ? {wikidata: wd} : {}),
    verificacion: (([estado, url, es, en]) => ({estado, url, nota: {es, en}}))(VERIFICACION_GF[s.id] ?? ['sin-verificar', null, 'sin fuente consultada', 'no source checked'])}));

  return {
    aviso: 'Generado por scripts/espacio/generar-infra.mjs (no editar a mano). Docs: docs/INFRAESTRUCTURA-ESPACIAL.md.',
    consulta: ll2.consulta, anio: anioConsulta,
    fuentes: {
      ll2: {es: `${FUENTE_LL2.es}. Plataformas, coordenadas y lanzamientos de ${anioConsulta - 1}–${anioConsulta}.`, en: `${FUENTE_LL2.en}. Pads, coordinates and ${anioConsulta - 1}–${anioConsulta} launches.`},
      wikidata: {es: 'Wikidata (CC0): coordenadas de la Guerra Fría y medidas de cohetes.', en: 'Wikidata (CC0): Cold War coordinates and rocket dimensions.'},
    },
    naciones: NACIONES, estados: ESTADOS, tipos: TIPOS_SITIO,
    puertos: lista, cohetes, guerraFria,
  };
};

/**
 * Silueta del mundo para el mapa del panel (SVG equirectangular, viewBox 0 0 360 150: de 90° N a 60° S): Natural Earth
 * 1:50m (public/data/paises-50m.geojson, dominio público), simplificada a una rejilla de 0,5°.
 */
export const generarMundo = () => {
  const g = JSON.parse(readFileSync(join(RAIZ, 'public', 'data', 'paises-50m.geojson'), 'utf8'));
  const partes = [];
  const anillo = (r) => {
    const pts = [];
    for (const [lon, lat] of r) {
      const x = Math.round((lon + 180) * 2) / 2;
      const y = Math.round((90 - Math.max(-60, lat)) * 2) / 2;
      const u = pts[pts.length - 1];
      if (!u || u[0] !== x || u[1] !== y) pts.push([x, y]);
    }
    if (pts.length < 5) return;
    partes.push(`M${pts.map(([x, y]) => `${+x.toFixed(2)} ${+y.toFixed(2)}`).join('L')}Z`);
  };
  for (const f of g.features) {
    const geo = f.geometry;
    if (!geo) continue;
    const polis = geo.type === 'Polygon' ? [geo.coordinates] : geo.type === 'MultiPolygon' ? geo.coordinates : [];
    for (const poli of polis) anillo(poli[0]);
  }
  return {aviso: 'Generado por scripts/espacio/generar-infra.mjs.', fuente: 'Natural Earth 1:50m (dominio público)', viewBox: '0 0 360 150', d: partes.join('')};
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(join(dirname(SALIDA), 'mundo.json'), JSON.stringify(generarMundo()));
  const ll2 = process.argv.includes('--actualizar') ? await actualizar() : JSON.parse(readFileSync(INSTANTANEA, 'utf8'));
  const datos = generarInfra(ll2);
  mkdirSync(dirname(SALIDA), {recursive: true});
  writeFileSync(SALIDA, `${JSON.stringify(datos, null, 1)}\n`);
  const pads = datos.puertos.reduce((s, p) => s + p.plataformas.length, 0);
  console.log(`infraestructura.json: ${datos.puertos.length} puertos, ${pads} plataformas, ${datos.cohetes.length} cohetes, ${datos.guerraFria.length} sitios de la Guerra Fría.`);
}
