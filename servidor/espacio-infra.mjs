// Herramientas MCP de la infraestructura espacial (docs/INFRAESTRUCTURA-ESPACIAL.md): consultar puertos espaciales,
// plataformas, cohetes y sitios de la Guerra Fría con fuente (`infraestructura_espacial`), abrir uno en el mapa
// (`ver_infraestructura`) y simular un lanzamiento desde cualquier plataforma real con su cohete
// (`simular_lanzamiento_desde`, que usa la misión de Starship existente). Los datos: public/datos/espacio/infraestructura.json.
import {readFileSync, statSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {proyectoLanzamiento, proyectoPuerto, proyectoSitioGuerraFria} from './espacio-infra-proyecto.mjs';

const RUTA = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'public', 'datos', 'espacio', 'infraestructura.json');
let cache = null;
let fecha = 0;
export const datosInfra = () => {
  const m = statSync(RUTA).mtimeMs;
  if (!cache || m !== fecha) {
    cache = JSON.parse(readFileSync(RUTA, 'utf8'));
    fecha = m;
  }
  return cache;
};

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const coincide = (q, ...textos) => {
  const n = norm(q);
  return !n || textos.some((t) => norm(t).includes(n));
};
const kmEntre = (a, b) => {
  const r = Math.PI / 180;
  const h = Math.sin(((b[1] - a[1]) * r) / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(((b[0] - a[0]) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};

/** Plataforma real a menos de `km` del punto (o null): {puerto, pad}. */
export const plataformaCercana = (en, km = 3) => {
  if (!Array.isArray(en)) return null;
  let mejor = null;
  for (const puerto of datosInfra().puertos) for (const pad of puerto.plataformas) {
    const d = kmEntre(en, pad.en);
    if (d < km && (!mejor || d < mejor.d)) mejor = {puerto, pad, d};
  }
  return mejor;
};

/** Cohete con modelo 3D por clave o nombre (Falcon 9, Larga Marcha 5, cz-5…). Lanza un error claro si no lo tiene. */
export const resolverVehiculo = (q) => {
  const {cohetes} = datosInfra();
  const n = norm(q);
  const c = cohetes.find((x) => norm(x.clave) === n || norm(x.pieza) === n || norm(x.nombre.es) === n || norm(x.nombre.en) === n)
    ?? cohetes.find((x) => coincide(q, x.clave, x.nombre.es, x.nombre.en));
  if (!c) throw new Error(`Cohete desconocido: «${q}». Con modelo 3D: ${cohetes.filter((x) => x.modelo).map((x) => x.clave).join(', ')}.`);
  if (!c.modelo) throw new Error(`«${c.nombre.es}» no tiene modelo 3D verificado (${c.motivo?.es ?? 'sin medidas'}). Con modelo: ${cohetes.filter((x) => x.modelo).map((x) => x.clave).join(', ')}.`);
  return c;
};

/** Busca un puerto o una plataforma por id o nombre. */
export const buscarSitio = (q) => {
  const d = datosInfra();
  const n = norm(q);
  for (const puerto of d.puertos) {
    if (norm(puerto.id) === n) return {puerto, pad: puerto.plataformas[0]};
    for (const pad of puerto.plataformas) if (norm(pad.id) === n || String(pad.ll2) === String(q)) return {puerto, pad};
  }
  for (const s of d.guerraFria) if (norm(s.id) === n) return {sitio: s};
  for (const puerto of d.puertos) {
    const pad = puerto.plataformas.find((p) => coincide(q, p.nombre.es, p.nombre.en));
    if (pad) return {puerto, pad};
    if (coincide(q, puerto.nombre.es, puerto.nombre.en, puerto.id)) return {puerto, pad: puerto.plataformas[0]};
  }
  const s = d.guerraFria.find((x) => coincide(q, x.nombre.es, x.nombre.en, x.id));
  return s ? {sitio: s} : null;
};

/** Consulta con filtros (la misma lógica que el panel). */
export const consultarInfra = ({texto = '', pais = null, epoca = 'actual', estado = null, que = 'puertos', limite = 40} = {}) => {
  const d = datosInfra();
  const paisOk = (p) => !pais || norm(p) === norm(pais) || coincide(pais, d.naciones[p]?.es, d.naciones[p]?.en);
  if (que === 'cohetes') {
    return d.cohetes.filter((c) => c.epocas.includes(epoca === 'guerra-fria' ? 'guerra-fria' : 'actual') || epoca === 'todas')
      .filter((c) => paisOk(c.pais) && (!estado || c.estado === estado) && coincide(texto, c.clave, c.nombre.es, c.nombre.en, c.fabricante))
      .slice(0, limite).map((c) => ({clave: c.clave, nombre: c.nombre, pais: c.pais, estado: c.estado, alto_m: c.alto, diametro_m: c.diametro,
        pieza3d: c.pieza, ...(c.modelo ? {} : {sin_modelo: c.motivo}), fuentes: c.fuentes, lanzamientos: c.lanzamientos, ...(c.nota ? {nota: c.nota} : {})}));
  }
  if (epoca === 'guerra-fria') {
    return d.guerraFria.filter((s) => paisOk(s.pais) && coincide(texto, s.id, s.nombre.es, s.nombre.en, s.tipo))
      .slice(0, limite).map((s) => ({id: s.id, nombre: s.nombre, pais: s.pais, tipo: s.tipoNombre, en: s.en, precision: s.precision, anos: s.anos,
        cohetes: s.cohetes, hecho: s.hecho, fuente: s.fuente}));
  }
  return d.puertos.filter((p) => paisOk(p.pais) && (!estado || p.plataformas.some((x) => x.estado === estado))
    && coincide(texto, p.id, p.nombre.es, p.nombre.en, ...p.plataformas.flatMap((x) => [x.nombre.es, x.nombre.en]), ...p.cohetes))
    .slice(0, limite).map((p) => ({id: p.id, nombre: p.nombre, pais: p.pais, operador: p.operador, ...(p.territorio ? {territorio: p.territorio} : {}),
      lanzamientos: p.lanzamientos, proximos: p.proximos, cohetes: p.cohetes,
      plataformas: p.plataformas.filter((x) => !estado || x.estado === estado).map((x) => ({id: x.id, nombre: x.nombre, en: x.en, precision: x.precision,
        estado: x.estado, confirmado: x.confirmado, lanzamientos: x.lanzamientos, ultimo: x.ultimo, siguiente: x.siguiente, cohetes: x.cohetes,
        ...(x.nota ? {nota: x.nota} : {})})),
      fuente: p.fuente}));
};

/** Registra las herramientas en el servidor MCP (servidor/mcp.mjs). */
export const registrarInfraEspacial = (servidor, {z, proyectoActual, cargar, texto, anadirCreditos}) => {
  servidor.registerTool('infraestructura_espacial', {
    title: 'Infraestructura espacial',
    description: 'Puertos espaciales y plataformas de lanzamiento de todas las naciones (EE. UU., China, Rusia, Japón, Corea del Sur y ' +
      'del Norte, Europa/Kourou, India, Irán, Israel, Nueva Zelanda/Rocket Lab…) con coordenadas reales, operador, estado en 2026 ' +
      'y lanzamientos 2025–2026 (Launch Library 2); cohetes por país (en servicio, en desarrollo, retirados) con alto, diámetro, ' +
      'fuentes y pieza 3D a escala si es verificable; infraestructura de la Guerra Fría de la URSS y EE. UU. (Baikonur, Plesetsk, ' +
      'Kapustin Yar, silos de R-36M y Minuteman, Cabo Cañaveral, Vandenberg, White Sands…) con años y fuente. Nunca inventes una ' +
      'plataforma ni una medida: usa esta herramienta. que: puertos | cohetes; epoca: actual | guerra-fria | todas.',
    inputSchema: {
      texto: z.string().optional().describe('Nombre, plataforma o cohete (Baikonur, SLC-40, Falcon 9…).'),
      pais: z.string().optional().describe('Nación: USA, CHN, RUS, JPN, KOR, PRK, EUR, IND, IRN, ISR, NZL, SUN (URSS)… o su nombre.'),
      epoca: z.enum(['actual', 'guerra-fria', 'todas']).optional(),
      estado: z.string().optional().describe('Plataformas: activa, activa-2025, preparacion, construccion, espera, inactiva. Cohetes: servicio, desarrollo, retirado.'),
      que: z.enum(['puertos', 'cohetes']).optional(),
      limite: z.number().int().min(1).max(100).optional(),
    },
  }, async (a) => {
    const d = datosInfra();
    const r = consultarInfra({...a, epoca: a.epoca ?? 'actual', que: a.que ?? 'puertos', limite: a.limite ?? 40});
    return texto({consulta: d.consulta, resultados: r.length, datos: r, fuentes: d.fuentes,
      nota: 'Abre uno con ver_infraestructura({id}) o simula un lanzamiento con simular_lanzamiento_desde({plataforma, cohete}).'});
  });

  servidor.registerTool('ver_infraestructura', {
    title: 'Ver infraestructura en el mapa',
    description: 'Abre en el editor un puerto espacial (sus plataformas con la plataforma genérica y el cohete que más lanza, de pie y a ' +
      'escala real) o un sitio de la Guerra Fría (ficha con años y hecho). Sustituye el proyecto actual.',
    inputSchema: {id: z.string().describe('id o nombre del puerto o del sitio (kourou, baikonur, gf-lc-39a, «Plesetsk»…).'),
      formato: z.enum(['16:9', '9:16']).optional(), idioma: z.enum(['es', 'en']).optional()},
  }, async ({id, formato = '16:9', idioma}) => {
    const s = buscarSitio(id);
    if (!s) throw new Error(`No encuentro «${id}». Usa infraestructura_espacial para ver los ids.`);
    const actual = await proyectoActual().catch(() => null);
    const idi = idioma ?? (actual?.opciones?.idioma === 'en' ? 'en' : 'es');
    const {proyecto} = s.sitio ? proyectoSitioGuerraFria(datosInfra(), s.sitio, {idioma: idi, formato}) : proyectoPuerto(datosInfra(), s.puerto, {idioma: idi, formato});
    await cargar(proyecto);
    return texto({abierto: proyecto.nombre, duracion: proyecto.duracion, fuente: proyecto.fuente, siguiente: 'vista_previa({tiempos: [1, 6]})'});
  });

  servidor.registerTool('simular_lanzamiento_desde', {
    title: 'Simular lanzamiento desde una plataforma real',
    description: 'Monta un lanzamiento desde una plataforma real de cualquier nación con su cohete a escala real (o el que se pida, si ' +
      'tiene modelo 3D verificado): la misión de Starship existente (despegue, Max-Q, separación de etapas, órbita, telemetría y traza ' +
      'en la Tierra real) con ese vehículo, la plataforma y la torre de servicio genéricas, cámara de seguimiento y fuentes. Rumbo: el ' +
      'típico del puerto si tiene fuente (Vandenberg 180°, Cabo 90°…) o el este ilustrativo; se puede pedir otro. Sustituye el proyecto.',
    inputSchema: {
      plataforma: z.string().describe('id (ll2-80), nombre (SLC-40, LC-39A, sitio 31/6) o puerto (kourou: su plataforma más activa).'),
      cohete: z.string().optional().describe('Clave o nombre (falcon-9, «Larga Marcha 5», soyuz-2, ariane-6…). Por defecto, el de la plataforma.'),
      rumbo: z.number().min(0).max(360).optional(), formato: z.enum(['16:9', '9:16']).optional(), idioma: z.enum(['es', 'en']).optional(),
    },
  }, async ({plataforma, cohete, rumbo, formato = '16:9', idioma}) => {
    const s = buscarSitio(plataforma);
    if (!s?.pad) throw new Error(`No encuentro la plataforma «${plataforma}». Usa infraestructura_espacial({texto}) para ver las plataformas.`);
    if (cohete) resolverVehiculo(cohete);
    const actual = await proyectoActual().catch(() => null);
    const idi = idioma ?? (actual?.opciones?.idioma === 'en' ? 'en' : 'es');
    const r = proyectoLanzamiento(datosInfra(), s.puerto, s.pad, {cohete: cohete ? resolverVehiculo(cohete).clave : null, rumbo, idioma: idi, formato});
    await cargar(r.proyecto);
    const en = idi === 'en';
    return texto({abierto: r.proyecto.nombre, plataforma: s.pad.nombre, coordenadas: s.pad.en, cohete: r.cohete.nombre, rumbo: r.rumbo.rumbo,
      ...(r.sustituto ? {aviso: en ? `${r.sustituto.nombre.en} has no verified 3D model: ${r.cohete.nombre.en} is used instead (say so in the video).`
        : `${r.sustituto.nombre.es} no tiene modelo 3D verificado: se usa ${r.cohete.nombre.es} (dilo en el vídeo).`} : {}),
      fuente: r.proyecto.fuente, siguiente: 'vista_previa({tiempos: [2, 10, 20, 34]})'});
  });
  void anadirCreditos;
};
