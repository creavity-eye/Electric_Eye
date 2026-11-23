// Render fiable (13-11; queja del usuario: «renders de 4 horas, 5 horas, que no funcionan nada y que yo no tengo ni idea de
// qué pasa»). En el PC del usuario un render se colgó en 1091/1980, otro se quedó parado en 1398/1980 con «quedan ~0:00»
// y otro tumbó el servidor por falta de memoria. Aquí está lo que no depende del navegador (scripts/prueba-render-fiable.mjs):
//   · AlmacenPiezas: las piezas terminadas se guardan en disco con su resultado; si se reinicia el trabajo o el servidor,
//     el render sigue donde iba y no repite piezas (la clave es el proyecto + los ajustes + la versión de la página).
//   · RitmoRender: fotogramas por segundo REALES en una ventana deslizante (cuenta también lo que se rehace) y lo que queda
//     con los fotogramas que de verdad faltan; sin fotogramas nuevos, no hay «quedan ~0:00» sino «sin avance desde hace…».
//   · textoEstado: el estado en español claro para salidas/estado-render.txt (lo lee y sube scripts/pc/render-revision.ps1).
//   · decidirEscalado + ritmoCoste: si una página más no da al menos un 10 % más de COSTE dibujado por segundo, se retira.
//   · esFalloTarjeta + MemoriaPaginas: una página caída por la tarjeta deja el render en una página (y la tarjeta lo recuerda).
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';

/** JSON con las claves ordenadas: el mismo proyecto da siempre la misma clave. */
export const jsonEstable = (v) => {
  if (v === undefined) return 'null';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(jsonEstable).join(',')}]`;
  return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${jsonEstable(v[k])}`).join(',')}}`;
};

/** Clave de un trabajo: proyecto + ajustes que cambian la imagen (borrador, ancho, vista, supermuestreo, versión de la página). */
export const claveTrabajo = (datos) => createHash('sha1').update(jsonEstable(datos)).digest('hex').slice(0, 16);

/** Escribe un archivo de una vez (temporal + renombrar): un corte a mitad nunca deja un JSON a medias. */
export const escribirAtomico = (ruta, contenido) => {
  const tmp = `${ruta}.${process.pid}.tmp`;
  writeFileSync(tmp, contenido);
  renameSync(tmp, ruta);
};

const leerJson = (ruta) => {
  try {
    return JSON.parse(readFileSync(ruta, 'utf8'));
  } catch {
    return null;
  }
};

const n3 = (k) => String(k).padStart(3, '0');

/**
 * Piezas de un trabajo en disco: <base>/<clave>/trabajo.json (encargo, reparto de piezas, id) y, por cada pieza
 * terminada, pieza-007.mp4 + pieza-007.json (su resultado: calidad, hojas, códec), hoja-007-N.jpg y fotogramas/.
 * El .json de la pieza se escribe el ÚLTIMO: si existe, la pieza está entera.
 * Cada intento escribe con el sufijo de su página (pieza-007.p2.mp4) y solo el que termina primero se renombra: dos
 * páginas con la misma pieza (la de una página lenta, duplicada) nunca se pisan.
 */
export class AlmacenPiezas {
  constructor(base, clave) {
    this.base = base;
    this.clave = clave;
    this.dir = join(base, clave);
  }
  get manifiesto() {
    return join(this.dir, 'trabajo.json');
  }
  /** Lo guardado de un intento anterior: {id, piezas, n, encargo, creado} o null. */
  leer() {
    const m = leerJson(this.manifiesto);
    return m && Array.isArray(m.piezas) && m.piezas.length ? m : null;
  }
  /** Guarda (o actualiza) el manifiesto. */
  guardar(datos) {
    mkdirSync(this.dir, {recursive: true});
    const previo = leerJson(this.manifiesto) ?? {};
    escribirAtomico(this.manifiesto, JSON.stringify({...previo, ...datos, clave: this.clave, actualizado: new Date().toISOString()}));
  }
  /** Lo que mostraba la barra (para que tras un reinicio no vuelva atrás): un archivo pequeño aparte del manifiesto. */
  guardarProgreso(mostrado) {
    if (!existsSync(this.dir)) return;
    escribirAtomico(join(this.dir, 'progreso.json'), JSON.stringify({mostrado}));
  }
  leerProgreso() {
    return Number(leerJson(join(this.dir, 'progreso.json'))?.mostrado) || 0;
  }
  rutaIntento(k, w, extension = 'mp4') {
    return join(this.dir, `pieza-${n3(k)}.p${w}.${extension}`);
  }
  rutaHojaIntento(k, w, j) {
    return join(this.dir, `hoja-${n3(k)}-${j}.p${w}.jpg`);
  }
  rutaFotograma(nombre) {
    mkdirSync(join(this.dir, 'fotogramas'), {recursive: true});
    return join(this.dir, 'fotogramas', nombre);
  }
  /**
   * La pieza k terminó en la página w: su vídeo y sus hojas pasan a definitivos y se escribe su resultado (lo último).
   * Devuelve {archivo, hojas: Map(j → ruta)}.
   */
  confirmar(k, w, resultado, archivoIntento) {
    const ext = /\.webm$/.test(archivoIntento ?? '') ? 'webm' : 'mp4';
    const archivo = join(this.dir, `pieza-${n3(k)}.${ext}`);
    if (archivoIntento && existsSync(archivoIntento)) renameSync(archivoIntento, archivo);
    const hojas = new Map();
    for (const f of readdirSync(this.dir)) {
      const m = f.match(/^hoja-(\d{3})-(\d+)\.p(\d+)\.jpg$/);
      if (!m || Number(m[1]) !== k) continue;
      if (Number(m[3]) === w) {
        const def = join(this.dir, `hoja-${n3(k)}-${m[2]}.jpg`);
        renameSync(join(this.dir, f), def);
        hojas.set(Number(m[2]), def);
      }
    }
    escribirAtomico(join(this.dir, `pieza-${n3(k)}.json`), JSON.stringify({k, resultado, archivo, terminada: new Date().toISOString()}));
    return {archivo, hojas};
  }
  /** Borra lo que dejó un intento que no terminó (o que perdió frente a su duplicado). */
  descartar(k, w) {
    for (const f of existsSync(this.dir) ? readdirSync(this.dir) : []) {
      if (new RegExp(`^(pieza-${n3(k)}|hoja-${n3(k)}-\\d+)\\.p${w}\\.`).test(f)) rmSync(join(this.dir, f), {force: true});
    }
  }
  /** Piezas terminadas en disco: Map(k → {resultado, archivo, hojas: Map(j → ruta)}). Solo las que están enteras. */
  terminadas() {
    const r = new Map();
    if (!existsSync(this.dir)) return r;
    const archivos = readdirSync(this.dir);
    for (const f of archivos) {
      const m = f.match(/^pieza-(\d{3})\.json$/);
      if (!m) continue;
      const d = leerJson(join(this.dir, f));
      const k = Number(m[1]);
      if (!d?.resultado) continue;
      // El vídeo tiene que estar y no vacío (en las pruebas sin navegador no hay vídeo: archivo null).
      if (d.archivo != null) {
        const ruta = join(this.dir, `pieza-${n3(k)}.${/\.webm$/.test(d.archivo) ? 'webm' : 'mp4'}`);
        if (!existsSync(ruta) || statSync(ruta).size === 0) continue;
        d.archivo = ruta;
      }
      const hojas = new Map();
      for (const h of archivos) {
        const mh = h.match(/^hoja-(\d{3})-(\d+)\.jpg$/);
        if (mh && Number(mh[1]) === k) hojas.set(Number(mh[2]), join(this.dir, h));
      }
      r.set(k, {resultado: d.resultado, archivo: d.archivo, hojas});
    }
    return r;
  }
  /** Fotogramas de revisión guardados: Map(nombre → ruta). */
  fotogramas() {
    const d = join(this.dir, 'fotogramas');
    return new Map(existsSync(d) ? readdirSync(d).map((f) => [f, join(d, f)]) : []);
  }
  borrar() {
    rmSync(this.dir, {recursive: true, force: true});
  }
}

/**
 * Trabajos sin terminar en `base` para reanudarlos al arrancar el servidor: los que tuvieron actividad (manifiesto o
 * progreso) hace menos de `maxHoras` (por defecto 2 h: un servidor caído o un PC reiniciado; uno de ayer no se cuela
 * delante del vídeo que el usuario pide hoy, aunque sus piezas siguen en disco y se usan si lo vuelve a pedir).
 * Las carpetas sin actividad en `borrarHoras` (3 días) se borran: el disco no se llena de piezas olvidadas.
 */
export const trabajosPendientes = (base, maxHoras = 2, borrarHoras = 72) => {
  const r = [];
  if (!existsSync(base)) return r;
  for (const clave of readdirSync(base)) {
    const dir = join(base, clave);
    let actividad = 0;
    try {
      actividad = statSync(dir).mtimeMs;
      for (const f of ['trabajo.json', 'progreso.json']) if (existsSync(join(dir, f))) actividad = Math.max(actividad, statSync(join(dir, f)).mtimeMs);
    } catch {
      continue;
    }
    const m = leerJson(join(dir, 'trabajo.json'));
    if (m?.actualizado) actividad = Math.max(actividad, Date.parse(m.actualizado) || 0);
    const edadH = (Date.now() - actividad) / 3600e3;
    if (edadH > borrarHoras) {
      rmSync(dir, {recursive: true, force: true});
      continue;
    }
    if (m?.encargo?.proyecto && !m.terminado && edadH < maxHoras) r.push({clave, ...m});
  }
  return r.sort((a, b) => String(a.creado).localeCompare(String(b.creado)));
};

/**
 * Ritmo real del render: cada fotograma dibujado (también los que se rehacen) suma; los fotogramas por segundo son los de
 * los últimos `ventanaS` segundos. Lo que queda se calcula con los fotogramas que de verdad faltan (no con la barra, que
 * nunca baja): así, tras una pieza repetida o una página muerta, la estimación crece en vez de quedarse en «~0:00».
 * Hasta tener `minS` segundos de medida (calentamiento) no hay estimación: «calculando».
 */
export class RitmoRender {
  constructor({ventanaS = 120, minS = 20, minFotogramas = 3, ahora = Date.now} = {}) {
    Object.assign(this, {ventanaS, minS, minFotogramas, ahora});
    this.muestras = []; // [ms, cuenta acumulada]
    this.cuenta = 0;
    this.primero = null;
    this.ultimoFotograma = null;
  }
  /** Se dibujaron `n` fotogramas más (en cualquier página). */
  contar(n = 1) {
    if (n <= 0) return;
    const t = this.ahora();
    if (this.primero == null) this.primero = t;
    this.cuenta += n;
    this.ultimoFotograma = t;
    this.muestras.push([t, this.cuenta]);
    const corte = t - this.ventanaS * 1000;
    // Se deja una muestra anterior a la ventana como ancla (la ventana entera tiene medida).
    while (this.muestras.length > 2 && this.muestras[1][0] < corte) this.muestras.shift();
  }
  /** Fotogramas por segundo medidos en la ventana (null si aún no hay medida suficiente). */
  fps() {
    const t = this.ahora();
    if (this.primero == null || t - this.primero < this.minS * 1000 || this.cuenta < this.minFotogramas) return null;
    const ws = Math.max(this.primero, t - this.ventanaS * 1000);
    // Cuenta al empezar la ventana: la de la última muestra que no pasa de ella (el primer fotograma marca el inicio).
    let c0 = 0;
    for (const [tm, c] of this.muestras) {
      if (tm > ws) break;
      c0 = c;
    }
    const dt = (t - ws) / 1000;
    return dt > 0 ? (this.cuenta - c0) / dt : null;
  }
  /** Segundos sin ningún fotograma nuevo. */
  sinFotogramasS() {
    return this.ultimoFotograma == null ? null : (this.ahora() - this.ultimoFotograma) / 1000;
  }
  /** Segundos que faltan para `restantes` fotogramas (+ `extraS` de cierre), o null si no se puede medir. */
  eta(restantes, extraS = 0) {
    const f = this.fps();
    if (!f || f <= 0) return null;
    return Math.max(1, Math.round(restantes / f + extraS));
  }
}

/**
 * Escalado medido (el «banco»): con `previo` fotogramas/s antes de abrir la última página y `ahora` después, ¿se queda?
 * Una página más que no sube el ritmo al menos un `ganancia` (10 %) solo gasta memoria y GPU: se retira y no se abren más.
 */
export const decidirEscalado = (previo, ahora, ganancia = 0.1) => {
  if (!(previo > 0) || !(ahora > 0)) return 'seguir';
  return ahora >= previo * (1 + ganancia) ? 'seguir' : 'retirar';
};

/**
 * Ritmo del banco por COSTE, no por fotogramas (22-11, render del PC 20:47: la página 1 dibujaba el relevo mapa → órbita,
 * 0,12 fotogramas/s, y la 2.ª abrió en la órbita, ~4 veces más barata: el total pasó a 0,44 fotogramas/s, el banco dio la
 * 2.ª página por buena y la tarjeta de 6 GB se cayó con las dos). Cada fotograma pesa lo que cuesta (pesosFotogramas de
 * servidor/tramos.mjs: 1 con mapa, 0,25 con el mapa tapado por la órbita): `marcas` = [[ms, peso]] y el ritmo es el coste
 * dibujado por segundo en los últimos `s` segundos.
 */
export const ritmoCoste = (marcas, s, ahora = Date.now()) => {
  const desde = ahora - s * 1000;
  let suma = 0;
  for (let i = marcas.length - 1; i >= 0 && marcas[i][0] >= desde; i--) suma += marcas[i][1];
  return suma / s;
};

/**
 * ¿El fallo de una página es de la tarjeta gráfica? (proceso de la página caído por memoria, contexto WebGL perdido,
 * navegador que ya no da WebGL2 tras varios fallos del proceso de la GPU). Con dos páginas en una tarjeta de portátil
 * (RTX 4050, 6 GB) es la memoria de vídeo: el render sigue con UNA página y un navegador nuevo.
 */
export const esFalloTarjeta = (motivo) =>
  /se cay[óo]|crash|contexto webgl|context.?lost|webgl2? is required|GPUInitializationError|sin webgl|out of memory|VALIDATE_STATUS/i.test(String(motivo ?? ''));

/**
 * Páginas que caben en cada tarjeta gráfica, aprendidas de renders anteriores: si con dos páginas la tarjeta se cayó (o
 * una más no sumaba velocidad), el siguiente render en esa tarjeta (o el reintento del mismo) abre solo las que caben, sin
 * volver a probar a costa de otra caída. Caduca a los `dias` días (controladores nuevos, otra carga del PC).
 */
export class MemoriaPaginas {
  constructor(ruta, {dias = 3, ahora = Date.now} = {}) {
    Object.assign(this, {ruta, dias, ahora});
  }
  leerTodo() {
    return leerJson(this.ruta) ?? {};
  }
  /** {max, motivo, fecha} de la tarjeta o null (sin medida o caducada). */
  de(tarjeta) {
    const m = this.leerTodo()[String(tarjeta ?? '')];
    if (!m || !(m.max >= 1)) return null;
    return this.ahora() - Date.parse(m.fecha) < this.dias * 86400e3 ? m : null;
  }
  /** Anota que en `tarjeta` caben como mucho `max` páginas (solo baja, nunca sube por sí sola). */
  anotar(tarjeta, max, motivo) {
    if (!tarjeta) return;
    const todo = this.leerTodo();
    const previo = this.de(tarjeta);
    todo[String(tarjeta)] = {max: Math.max(1, Math.min(max, previo?.max ?? Infinity)), motivo, fecha: new Date(this.ahora()).toISOString()};
    try {
      mkdirSync(dirname(this.ruta), {recursive: true});
      escribirAtomico(this.ruta, JSON.stringify(todo, null, 1));
    } catch {
      /* sin disco: vale para este render (el trabajo también lo guarda) */
    }
  }
}

const dos = (x) => String(x).padStart(2, '0');
export const hora = (ms) => {
  const d = new Date(ms);
  return `${dos(d.getHours())}:${dos(d.getMinutes())}`;
};
/** 75 → «1 min 15 s»; 4000 → «1 h 07 min». */
export const duracionTexto = (s) => {
  if (s == null || !Number.isFinite(s)) return '?';
  s = Math.max(0, Math.round(s));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min${s % 60 ? ` ${dos(s % 60)} s` : ''}`;
  return `${Math.floor(s / 3600)} h ${dos(Math.floor((s % 3600) / 60))} min`;
};
const coma = (x, d = 2) => (x == null ? '?' : x.toFixed(d).replace('.', ','));

/**
 * Estado del render en texto plano y español claro (salidas/estado-render.txt). `e` = {fase, titulo, formato, hecho,
 * total, piezas: {total, hechas, repetidas, reanudadas, duplicadas}, paginas: [{n, texto}], fps, libreGB, tarjeta, gpu,
 * transcurridoS, restanteS, sinAvanceS, prevision, aviso, error, ruta, fin}.
 */
export const textoEstado = (e, ahora = Date.now()) => {
  const L = [];
  const fases = {
    'en cola': 'EN COLA', preparando: 'PREPARANDO (abriendo el navegador y cargando el mapa)', renderizando: 'RENDERIZANDO',
    cerrando: 'UNIENDO LAS PIEZAS Y GUARDANDO', listo: 'LISTO', error: 'FALLÓ', cancelado: 'CANCELADO', reintentando: 'REINTENTANDO',
  };
  L.push('ELECTRIC EYE · ESTADO DEL RENDER');
  L.push(`Actualizado: ${new Date(ahora).toLocaleString('es-CO', {hour12: false})}`);
  if (e.titulo || e.formato) L.push(`Vídeo: ${[e.titulo, e.formato].filter(Boolean).join(' · ')}`);
  L.push(`Fase: ${fases[e.fase] ?? String(e.fase).toUpperCase()}`);
  if (e.total) {
    const pct = Math.floor((100 * (e.hecho ?? 0)) / e.total);
    const pz = e.piezas;
    L.push(`Avance: ${e.hecho ?? 0} de ${e.total} fotogramas (${pct} %)` + (pz ? ` · piezas ${pz.hechas} de ${pz.total} terminadas` +
      [pz.reanudadas ? `${pz.reanudadas} recuperadas del disco` : '', pz.repetidas ? `${pz.repetidas} repetidas` : '',
        pz.duplicadas ? `${pz.duplicadas} duplicadas en otra página por lentas` : ''].filter(Boolean).map((x) => `, ${x}`).join('') : ''));
  }
  if (e.paginas?.length) L.push(`Páginas (${e.paginas.length}): ${e.paginas.map((p) => `p${p.n} ${p.texto}`).join(' · ')}`);
  if (e.tarjeta) L.push(`Tarjeta gráfica: ${e.tarjeta}${e.gpu === false ? '  <<< ¡SIN TARJETA! dibujo por software, MUY lento' : ''}`);
  if (e.fps != null) L.push(`Velocidad: ${coma(e.fps)} fotogramas/s (medida en los últimos 2 min)`);
  if (e.libreGB != null) L.push(`Memoria libre: ${coma(e.libreGB, 1)} GB`);
  const t = [];
  if (e.transcurridoS != null) t.push(`${duracionTexto(e.transcurridoS)} transcurridos`);
  if (['listo', 'error', 'cancelado'].includes(e.fase)) { /* sin «quedan» */ } else if (e.restanteS != null) {
    t.push(`quedan ~${duracionTexto(e.restanteS)} (medido) · fin previsto ${hora(ahora + e.restanteS * 1000)}`);
  } else if (e.fase === 'renderizando' || e.fase === 'preparando') t.push('quedan: calculando (hace falta ~20 s de fotogramas para medirlo)');
  if (t.length) L.push(`Tiempo: ${t.join(' · ')}`);
  if (e.prevision) L.push(`Previsión: ${e.prevision}`);
  if (e.perfil) L.push(`Coste medido (página 1): ${e.perfil}`);
  if (e.sinAvanceS != null && e.sinAvanceS >= 60 && !['listo', 'error', 'cancelado'].includes(e.fase)) {
    L.push(`ATENCIÓN: sin fotogramas nuevos desde hace ${duracionTexto(e.sinAvanceS)}${e.limiteSinAvanceS ? ` (a los ${duracionTexto(e.limiteSinAvanceS)} se corta y se reintenta desde lo guardado)` : ''}`);
  }
  if (e.aviso) L.push(`Último aviso: ${e.aviso}`);
  L.push(`Último error: ${e.error || 'ninguno'}`);
  L.push('');
  if (e.fase === 'listo') L.push(`LISTO en ${duracionTexto(e.transcurridoS)} → ${e.ruta ?? '(ruta desconocida)'}`);
  else if (e.fase === 'error') L.push(`FALLÓ: ${e.error ?? 'sin detalle'} → ${e.queHacer ?? 'vuelve a lanzarlo: sigue desde las piezas guardadas, no empieza de cero.'}`);
  else if (e.fase === 'cancelado') L.push('CANCELADO por el usuario.');
  else L.push(`Qué hacer: ${e.queHacer ?? 'nada, va bien. Puedes seguir usando el PC; no cierres la ventana negra del servidor.'}`);
  return `${L.join('\n')}\n`;
};
